import { WIDTH, HEIGHT, clamp, lerp, smoothstep, project3D, rgbaStr, mulberry32 } from "./utils.js";
import { PALETTE } from "./palette.js";

/** Solve 2-bone 2D IK cleanly from shoulder (sx,sy) to target (tx,ty) with bone lengths L1, L2 */
function solveIK2(sx, sy, tx, ty, L1, L2, bendSign = 1) {
  const dx = tx - sx;
  const dy = ty - sy;
  const dist = Math.hypot(dx, dy) || 0.0001;
  const maxR = (L1 + L2) * 0.992;
  const minR = Math.abs(L1 - L2) + 0.001;
  const d = clamp(dist, minR, maxR);
  const baseAng = Math.atan2(dy, dx);
  const cosA = clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1);
  const ang1 = baseAng + bendSign * Math.acos(cosA);
  const ex = sx + Math.cos(ang1) * L1;
  const ey = sy + Math.sin(ang1) * L1;
  const hx = sx + (dx / dist) * d;
  const hy = sy + (dy / dist) * d;
  return { ex, ey, hx, hy };
}

/** Draw a tapered painterly limb segment with fill, rim accent, and crisp umber ink contour */
function drawLimb(ctx, x1, y1, x2, y2, r1, r2, fillCol, inkCol, rimCol, sunSide = 1) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 0.001;
  const nx = -dy / len;
  const ny = dx / len;

  ctx.beginPath();
  ctx.moveTo(x1 + nx * r1, y1 + ny * r1);
  ctx.lineTo(x2 + nx * r2, y2 + ny * r2);
  ctx.arc(x2, y2, r2, Math.atan2(ny, nx), Math.atan2(-ny, -nx), false);
  ctx.lineTo(x1 - nx * r1, y1 - ny * r1);
  ctx.arc(x1, y1, r1, Math.atan2(-ny, -nx), Math.atan2(ny, nx), false);
  ctx.closePath();

  ctx.fillStyle = fillCol;
  ctx.fill();

  // Warm rim highlight along sunward edge
  if (rimCol) {
    ctx.strokeStyle = rimCol;
    ctx.lineWidth = Math.max(0.8, r1 * 0.28);
    ctx.beginPath();
    ctx.moveTo(x1 + nx * r1 * 0.72 * sunSide, y1 + ny * r1 * 0.72 * sunSide);
    ctx.lineTo(x2 + nx * r2 * 0.72 * sunSide, y2 + ny * r2 * 0.72 * sunSide);
    ctx.stroke();
  }

  // Subtle dark umber ink outline
  ctx.strokeStyle = inkCol;
  ctx.lineWidth = Math.max(0.8, Math.min(2.2, r1 * 0.24));
  ctx.stroke();
}

export function createPainter2D(canvas, textures) {
  const ctx = canvas.getContext("2d");

  // Pre-seed deterministic particle specs once at init (zero per-frame allocations)
  const dustRand = mulberry32(808);
  const ambientDust = Array.from({ length: 65 }, () => ({
    x0: dustRand() * WIDTH,
    y0: dustRand() * HEIGHT,
    vx: 14 + dustRand() * 34,
    vy: -6 + dustRand() * 12,
    r: 1.1 + dustRand() * 2.8,
    phase: dustRand() * 20,
    alpha: 0.16 + dustRand() * 0.36,
  }));

  const chipRand = mulberry32(909);
  const chipSpecs = Array.from({ length: 24 }, () => ({
    vx: -95 + chipRand() * 240,
    vy: -195 - chipRand() * 145,
    rot: chipRand() * Math.PI * 2,
    vrot: (chipRand() - 0.5) * 14,
    size: 2.5 + chipRand() * 5.2,
    isDust: chipRand() > 0.52,
  }));

  function clear() {
    ctx.clearRect(0, 0, WIDTH, HEIGHT);
  }

  /**
   * Draw an expressive 2D Painterly Ancient Egyptian Worker anchored to 3D world foot position.
   * Returns projected hand screen coordinates so ropes/levers/oars connect cleanly.
   */
  function drawWorker(camera, mood, opts) {
    const {
      wx, wy, wz,
      facing = 1, // +1 faces right, -1 faces left
      lean = 0.0, // forward torso lean in radians (+ leans in facing direction)
      crouch = 0.0, // 0..1 knee bend lowering hips
      stride = 0.0, // -1..1 leg split
      seated = false,
      heightM = 1.68,
      handTarget = null, // optional {x, y} screen target for IK arms
      armAngle = 0.4, // fallback shoulder angle if no handTarget
      forearmAngle = -0.3,
      headTilt = 0.0,
      hasHeadcloth = true,
      wind = 0.0,
      alpha = 1.0,
      sunSide = 1,
      wipeBrow = 0.0,
    } = opts;

    const p = project3D(camera, wx, wy, wz);
    if (!p.visible || p.scale < 5 || alpha <= 0.01) return null;

    const H = heightM * p.scale; // Full pixel height on screen
    const sx = p.x;
    const sy = p.y;

    ctx.save();
    ctx.globalAlpha = clamp(alpha);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // Atmospheric color integration with distance
    const distFade = clamp((p.depth - 14) / 85, 0, 0.52);
    const inkCol = rgbaStr([36, 24, 18], 0.85 * (1 - distFade * 0.5));
    const skinLit = distFade > 0.3 ? "#8A6650" : PALETTE.skinWarm;
    const skinDark = distFade > 0.3 ? "#5D4234" : PALETTE.skinShadow;
    const linenLit = distFade > 0.3 ? "#D9CBB2" : PALETTE.linenLight;
    const linenDark = distFade > 0.3 ? "#9E8D74" : PALETTE.linenShade;
    const rimCol = rgbaStr(mood.rimColor, 0.72 * (1 - distFade * 0.6));

    // Grounded cast shadow ellipse directly on 3D floor beneath feet!
    if (!seated) {
      ctx.fillStyle = rgbaStr(mood.shadowTint, 0.34 * (1 - distFade * 0.4));
      ctx.beginPath();
      ctx.ellipse(sx - sunSide * H * 0.14, sy + H * 0.01, H * 0.24, H * 0.055, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Anatomical proportions relative to screen height H
    const thighL = H * 0.255;
    const shinL = H * 0.255;
    const torsoL = H * 0.30;
    const upperArmL = H * 0.185;
    const foreArmL = H * 0.175;
    const headR = H * 0.068;

    // Hip position
    const hipDrop = seated ? H * 0.30 : crouch * H * 0.16;
    const hipX = sx + facing * lean * H * 0.08;
    const hipY = sy - (thighL + shinL) * (seated ? 0.45 : 0.94) + hipDrop;

    // Foot placements
    const fStride = seated ? 0.35 : stride;
    const frontFootX = sx + facing * (seated ? H * 0.26 : H * (0.14 + fStride * 0.12));
    const frontFootY = sy;
    const backFootX = sx - facing * (seated ? -H * 0.12 : H * (0.14 - fStride * 0.08));
    const backFootY = sy - (seated ? 0 : H * 0.01);

    // Solve knees cleanly via 2-bone IK (knees always bend forward in `facing` direction!)
    const kneeBend = -facing; // screen Y goes down, so forward knee bend is -facing
    const backKnee = solveIK2(hipX, hipY, backFootX, backFootY, thighL, shinL, kneeBend);
    const frontKnee = solveIK2(hipX, hipY, frontFootX, frontFootY, thighL, shinL, kneeBend);

    // Shoulder & Neck from torso lean
    const torsoAng = -Math.PI * 0.5 + facing * lean;
    const shX = hipX + Math.cos(torsoAng) * torsoL;
    const shY = hipY + Math.sin(torsoAng) * torsoL;
    const neckX = shX + Math.cos(torsoAng) * H * 0.045;
    const neckY = shY + Math.sin(torsoAng) * H * 0.045;
    const headX = neckX + Math.cos(torsoAng + facing * headTilt) * (headR * 1.15);
    const headY = neckY + Math.sin(torsoAng + facing * headTilt) * (headR * 1.15);

    // Solve Arms (far arm & near arm)
    let nearArm, farArm;
    if (handTarget) {
      const armBend = facing; // elbow bends backward/downward naturally
      nearArm = solveIK2(shX, shY, handTarget.x, handTarget.y, upperArmL, foreArmL, armBend);
      farArm = solveIK2(
        shX + facing * H * 0.03,
        shY - H * 0.01,
        handTarget.x + facing * H * 0.04,
        handTarget.y - H * 0.015,
        upperArmL,
        foreArmL,
        armBend
      );
    } else if (wipeBrow > 0.01) {
      const browX = headX + facing * headR * 0.55;
      const browY = headY - headR * 0.2;
      const restX = shX + facing * H * 0.07;
      const restY = shY + H * 0.25;
      const tx = lerp(restX, browX, wipeBrow);
      const ty = lerp(restY, browY, wipeBrow);
      nearArm = solveIK2(shX, shY, tx, ty, upperArmL, foreArmL, facing);
      farArm = {
        ex: shX - facing * H * 0.04,
        ey: shY + H * 0.14,
        hx: shX - facing * H * 0.01,
        hy: shY + H * 0.28,
      };
    } else {
      const a1 = torsoAng + facing * (Math.PI * 0.5 + armAngle);
      const a2 = a1 + facing * forearmAngle;
      const ex = shX + Math.cos(a1) * upperArmL;
      const ey = shY + Math.sin(a1) * upperArmL;
      nearArm = { ex, ey, hx: ex + Math.cos(a2) * foreArmL, hy: ey + Math.sin(a2) * foreArmL };
      farArm = {
        ex: ex + facing * H * 0.03,
        ey: ey - H * 0.02,
        hx: nearArm.hx + facing * H * 0.04,
        hy: nearArm.hy - H * 0.02,
      };
    }

    // 1. Far Arm (behind torso)
    drawLimb(ctx, shX + facing * H * 0.02, shY, farArm.ex, farArm.ey, H * 0.034, H * 0.027, skinDark, inkCol, null);
    drawLimb(ctx, farArm.ex, farArm.ey, farArm.hx, farArm.hy, H * 0.026, H * 0.020, skinDark, inkCol, null);

    // 2. Back Leg
    drawLimb(ctx, hipX, hipY, backKnee.ex, backKnee.ey, H * 0.048, H * 0.036, skinDark, inkCol, null);
    drawLimb(ctx, backKnee.ex, backKnee.ey, backFootX, backFootY - H * 0.018, H * 0.035, H * 0.023, skinDark, inkCol, null);

    // 3. Front Leg
    drawLimb(ctx, hipX, hipY, frontKnee.ex, frontKnee.ey, H * 0.052, H * 0.039, skinLit, inkCol, rimCol, sunSide);
    drawLimb(ctx, frontKnee.ex, frontKnee.ey, frontFootX, frontFootY - H * 0.018, H * 0.037, H * 0.025, skinLit, inkCol, rimCol, sunSide);

    // 4. Sculpted Torso (broad shoulder -> tapered waist)
    {
      const perpX = -Math.sin(torsoAng);
      const perpY = Math.cos(torsoAng);
      const shW = H * 0.088;
      const waistW = H * 0.056;

      ctx.beginPath();
      ctx.moveTo(hipX - perpX * waistW, hipY - perpY * waistW);
      ctx.lineTo(shX - perpX * shW, shY - perpY * shW);
      ctx.quadraticCurveTo(shX + Math.cos(torsoAng) * H * 0.035, shY + Math.sin(torsoAng) * H * 0.035, shX + perpX * shW, shY + perpY * shW);
      ctx.lineTo(hipX + perpX * waistW, hipY + perpY * waistW);
      ctx.closePath();

      const tGrad = ctx.createLinearGradient(
        shX - perpX * shW * sunSide,
        shY - perpY * shW * sunSide,
        shX + perpX * shW * sunSide,
        shY + perpY * shW * sunSide
      );
      tGrad.addColorStop(0, skinDark);
      tGrad.addColorStop(0.55, skinLit);
      tGrad.addColorStop(1, rimCol);
      ctx.fillStyle = tGrad;
      ctx.fill();

      ctx.strokeStyle = inkCol;
      ctx.lineWidth = Math.max(0.8, H * 0.011);
      ctx.stroke();
    }

    // 5. Ancient Egyptian Wrapped Linen Kilt (shendyt) with swaying cloth edge
    {
      const skirtH = H * 0.19;
      const flutter = Math.sin(wind * 4.5 + wx * 1.7) * H * 0.014;
      const kx1 = hipX - facing * H * 0.068;
      const kx2 = hipX + facing * H * 0.078;
      const botY = hipY + skirtH;
      const frontHemX = Math.max(frontKnee.ex, hipX + facing * H * 0.08);
      const backHemX = hipX - facing * H * 0.11 + flutter;

      ctx.beginPath();
      ctx.moveTo(kx1, hipY - H * 0.025);
      ctx.lineTo(kx2, hipY - H * 0.025);
      ctx.lineTo(facing > 0 ? Math.min(kx2 + H * 0.12, frontHemX) : kx2 - H * 0.09, botY);
      ctx.lineTo(backHemX, botY + H * 0.012);
      ctx.closePath();

      const kGrad = ctx.createLinearGradient(kx1, hipY, kx2, botY);
      kGrad.addColorStop(0, linenDark);
      kGrad.addColorStop(0.6, linenLit);
      kGrad.addColorStop(1, linenLit);
      ctx.fillStyle = kGrad;
      ctx.fill();
      ctx.strokeStyle = inkCol;
      ctx.lineWidth = Math.max(0.8, H * 0.011);
      ctx.stroke();

      // Sash waist tie
      ctx.strokeStyle = "#8C6F47";
      ctx.lineWidth = Math.max(1.2, H * 0.02);
      ctx.beginPath();
      ctx.moveTo(kx1, hipY - H * 0.022);
      ctx.lineTo(kx2, hipY - H * 0.022);
      ctx.stroke();
    }

    // 6. Head + Egyptian Linen Headcloth (khat) fluttering slightly in desert wind
    {
      ctx.beginPath();
      ctx.arc(headX, headY, headR, 0, Math.PI * 2);
      ctx.fillStyle = skinLit;
      ctx.fill();
      ctx.strokeStyle = inkCol;
      ctx.lineWidth = Math.max(0.8, H * 0.01);
      ctx.stroke();

      // Crisp Egyptian profile nose hint
      ctx.beginPath();
      ctx.moveTo(headX + facing * headR * 0.82, headY - headR * 0.18);
      ctx.lineTo(headX + facing * headR * 1.18, headY + headR * 0.12);
      ctx.lineTo(headX + facing * headR * 0.80, headY + headR * 0.25);
      ctx.fillStyle = skinLit;
      ctx.fill();

      if (hasHeadcloth) {
        const clothFlap = Math.sin(wind * 5.2 + wz * 2.3) * headR * 0.28;
        ctx.beginPath();
        ctx.moveTo(headX + facing * headR * 0.72, headY - headR * 0.55);
        ctx.quadraticCurveTo(headX - facing * headR * 0.2, headY - headR * 1.25, headX - facing * headR * 1.05, headY - headR * 0.25);
        ctx.quadraticCurveTo(
          headX - facing * headR * 1.65 - clothFlap,
          headY + headR * 0.75,
          headX - facing * headR * 1.25 - clothFlap,
          headY + headR * 1.55
        );
        ctx.lineTo(headX - facing * headR * 0.25, headY + headR * 0.75);
        ctx.quadraticCurveTo(headX + facing * headR * 0.15, headY - headR * 0.2, headX + facing * headR * 0.72, headY - headR * 0.55);
        ctx.closePath();

        ctx.fillStyle = linenLit;
        ctx.fill();
        // Rim highlight along headcloth crown
        ctx.strokeStyle = rimCol;
        ctx.lineWidth = Math.max(0.8, headR * 0.18);
        ctx.stroke();
        ctx.strokeStyle = inkCol;
        ctx.lineWidth = Math.max(0.8, H * 0.009);
        ctx.stroke();
      } else {
        // Dark close-cropped ancient Egyptian hair cap
        ctx.beginPath();
        ctx.arc(headX - facing * headR * 0.1, headY - headR * 0.14, headR * 0.98, Math.PI * 0.85, Math.PI * 2.15);
        ctx.fillStyle = "#211610";
        ctx.fill();
      }
    }

    // 7. Near Arm (in front of torso)
    drawLimb(ctx, shX, shY, nearArm.ex, nearArm.ey, H * 0.038, H * 0.030, skinLit, inkCol, rimCol, sunSide);
    drawLimb(ctx, nearArm.ex, nearArm.ey, nearArm.hx, nearArm.hy, H * 0.029, H * 0.022, skinLit, inkCol, rimCol, sunSide);

    ctx.restore();
    return { hx: nearArm.hx, hy: nearArm.hy, shX, shY, headX, headY, scale: p.scale, H };
  }

  /** Draw Act 1 Bronze Chisel + Swinging Acacia Mallet + Limestone Dust/Chip Bursts */
  function drawQuarryChiselAction(camera, mood, t, chiselWorld, malletSwing, strikeTimes) {
    const tip = project3D(camera, chiselWorld.x, chiselWorld.y, chiselWorld.z);
    if (!tip.visible) return;

    ctx.save();
    ctx.lineCap = "round";

    // 1. Bronze Chisel wedged cleanly into the vertical extraction seam
    const chLen = tip.scale * 0.34;
    const chAng = -Math.PI * 0.56;
    const chTopX = tip.x + Math.cos(chAng) * chLen;
    const chTopY = tip.y + Math.sin(chAng) * chLen;

    ctx.strokeStyle = "#2A1D14";
    ctx.lineWidth = Math.max(3, tip.scale * 0.044);
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    ctx.lineTo(chTopX, chTopY);
    ctx.stroke();

    const bronzeGrad = ctx.createLinearGradient(tip.x, tip.y, chTopX, chTopY);
    bronzeGrad.addColorStop(0, "#7C5B35");
    bronzeGrad.addColorStop(0.5, "#C79652");
    bronzeGrad.addColorStop(1, "#E5C07B");
    ctx.strokeStyle = bronzeGrad;
    ctx.lineWidth = Math.max(2, tip.scale * 0.030);
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    ctx.lineTo(chTopX, chTopY);
    ctx.stroke();

    // 2. Acacia Wooden Bell-Mallet swinging down onto the chisel head (`t < 4.5s`)
    if (t < 4.55) {
      const fadeOut = 1 - smoothstep(4.05, 4.55, t);
      ctx.globalAlpha = fadeOut;
      const pivotX = chTopX - tip.scale * 0.42;
      const pivotY = chTopY + tip.scale * 0.08;
      // malletSwing: 0 = struck flush on chisel head, 1 = raised high backswing
      const hitAng = Math.atan2(chTopY - pivotY, chTopX - pivotX);
      const curAng = hitAng - malletSwing * 1.18;
      const handleLen = tip.scale * 0.42;
      const headX = pivotX + Math.cos(curAng) * handleLen;
      const headY = pivotY + Math.sin(curAng) * handleLen;

      // Wooden handle
      ctx.strokeStyle = "#3B2313";
      ctx.lineWidth = Math.max(4, tip.scale * 0.046);
      ctx.beginPath();
      ctx.moveTo(pivotX - Math.cos(curAng) * tip.scale * 0.14, pivotY - Math.sin(curAng) * tip.scale * 0.14);
      ctx.lineTo(headX, headY);
      ctx.stroke();

      ctx.strokeStyle = "#8C5B34";
      ctx.lineWidth = Math.max(2.5, tip.scale * 0.03);
      ctx.stroke();

      // Ancient Egyptian wooden mallet bulbous head
      ctx.save();
      ctx.translate(headX, headY);
      ctx.rotate(curAng + Math.PI * 0.5);
      const mw = tip.scale * 0.12;
      const mh = tip.scale * 0.19;
      ctx.fillStyle = "#7D4E2A";
      ctx.strokeStyle = "#241812";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-mw * 0.5, -mh * 0.5, mw, mh, mw * 0.35);
      ctx.fill();
      ctx.stroke();
      // Sunlit rim edge on mallet
      ctx.strokeStyle = rgbaStr(mood.rimColor, 0.7);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(mw * 0.35, -mh * 0.4);
      ctx.lineTo(mw * 0.35, mh * 0.4);
      ctx.stroke();
      ctx.restore();
    }

    // 3. Limestone splinters & luminous dawn chalk dust bursting from every strike timestamp!
    ctx.globalAlpha = 1;
    for (let s = 0; s < strikeTimes.length; s++) {
      const dt = t - strikeTimes[s];
      if (dt < 0 || dt > 1.35) continue;
      const isFinal = s === strikeTimes.length - 1;
      const burstScale = isFinal ? 1.45 : 1.0;

      // Expanding warm dawn dust puff right at chisel contact
      const puffA = (1 - smoothstep(0.0, 1.1, dt)) * (isFinal ? 0.52 : 0.36);
      const puffR = (14 + dt * 95) * burstScale;
      const pGrad = ctx.createRadialGradient(tip.x, tip.y, 2, tip.x + dt * 18, tip.y - dt * 24, puffR);
      pGrad.addColorStop(0, `rgba(248, 236, 212, ${puffA})`);
      pGrad.addColorStop(0.6, `rgba(232, 206, 170, ${puffA * 0.45})`);
      pGrad.addColorStop(1, "rgba(232, 206, 170, 0)");
      ctx.fillStyle = pGrad;
      ctx.beginPath();
      ctx.arc(tip.x + dt * 18, tip.y - dt * 24, puffR, 0, Math.PI * 2);
      ctx.fill();

      // Flying sharp white limestone chips obeying gravity
      for (let i = 0; i < chipSpecs.length; i++) {
        const sp = chipSpecs[(i + s * 7) % chipSpecs.length];
        const px = tip.x + sp.vx * burstScale * dt;
        const py = tip.y + sp.vy * burstScale * dt + 420 * dt * dt;
        const a = clamp(1 - dt / 0.95);
        if (a <= 0.02) continue;
        if (sp.isDust) {
          ctx.fillStyle = `rgba(244, 232, 208, ${a * 0.42})`;
          ctx.beginPath();
          ctx.arc(px, py, sp.size * (1 + dt * 2.2), 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(sp.rot + sp.vrot * dt);
          ctx.fillStyle = `rgba(244, 235, 216, ${a * 0.95})`;
          ctx.strokeStyle = `rgba(60, 44, 28, ${a * 0.7})`;
          ctx.lineWidth = 1;
          const sz = sp.size * (isFinal ? 1.2 : 1.0);
          ctx.beginPath();
          ctx.moveTo(-sz, -sz * 0.4);
          ctx.lineTo(sz * 0.9, -sz * 0.2);
          ctx.lineTo(sz * 0.4, sz * 0.8);
          ctx.lineTo(-sz * 0.6, sz * 0.5);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    ctx.restore();
  }

  /**
   * Draw the Quarry Foreman's painterly forearm & bound reed brush entering from right
   * and stroking wet Red Ochre onto the Hero Block's +X face in exact sync with markProgress!
   */
  function drawForemanBrush(camera, mood, blockPos, HERO_W, HERO_H, HERO_D, progress, enterAlpha) {
    if (enterAlpha <= 0.01) return;

    // Map progress [0..1] to the exact normalized UV point (u, v) on the +X face!
    let u = 0.5;
    let v = 0.54;
    if (progress <= 0.45) {
      const s1 = clamp(progress / 0.45);
      const ang = -Math.PI * 0.82 + Math.PI * 1.88 * s1;
      u = 0.5 + Math.cos(ang) * 0.175;
      v = 0.54 - Math.sin(ang) * 0.175;
    } else if (progress <= 0.72) {
      const s2 = clamp((progress - 0.45) / 0.27);
      u = 0.5 - 0.236 + 0.472 * s2;
      v = 0.5 - 0.196;
    } else {
      const s3 = clamp((progress - 0.72) / 0.28);
      const idx = Math.min(2, Math.floor(s3 * 3));
      const sub = clamp((s3 - idx / 3) * 3);
      u = 0.5 + (idx - 1) * 0.098;
      v = 0.5 - 0.248 - 0.135 * sub;
    }

    // Convert UV (u in [0..1] along +Z -> -Z, v in [0..1] along -Y -> +Y) to exact 3D world point on +X face
    const wx = blockPos.x + HERO_W * 0.5 + 0.03;
    const wy = blockPos.y + (v - 0.5) * HERO_H;
    const wz = blockPos.z + (0.5 - u) * HERO_D;
    const tip = project3D(camera, wx, wy, wz);
    if (!tip.visible) return;

    // Retract gently off-right when entering/leaving
    const offsetOut = (1 - enterAlpha) * 260;
    const tx = tip.x + offsetOut;
    const ty = tip.y + offsetOut * 0.25;

    ctx.save();
    ctx.globalAlpha = clamp(enterAlpha * 1.15);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // Reed Brush shaft extending down-right from brush tip
    const handX = tx + 115;
    const handY = ty + 78;
    const wristX = tx + 195;
    const wristY = ty + 140;
    const elbowX = WIDTH + 60;
    const elbowY = ty + 255;

    // Wet red-ochre bristle tip
    ctx.fillStyle = PALETTE.redOchre;
    ctx.beginPath();
    ctx.ellipse(tx + 7, ty + 4, 14, 7.5, 0.58, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = PALETTE.redOchreDark;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Bound reed brush handle
    ctx.strokeStyle = "#3A2312";
    ctx.lineWidth = 13;
    ctx.beginPath();
    ctx.moveTo(tx + 14, ty + 9);
    ctx.lineTo(handX + 35, handY + 24);
    ctx.stroke();
    ctx.strokeStyle = "#A37A48";
    ctx.lineWidth = 9;
    ctx.stroke();

    // Painterly Foreman Forearm & Hand gripping the brush!
    drawLimb(ctx, elbowX, elbowY, wristX, wristY, 44, 30, PALETTE.skinWarm, PALETTE.inkUmber, rgbaStr(mood.rimColor, 0.72), -1);
    drawLimb(ctx, wristX, wristY, handX, handY, 27, 22, PALETTE.skinWarm, PALETTE.inkUmber, rgbaStr(mood.rimColor, 0.72), -1);

    // Sculpted thumb & curled fingers wrapping brush shaft
    for (let f = 0; f < 3; f++) {
      ctx.fillStyle = f === 0 ? PALETTE.skinWarm : "#7C482B";
      ctx.strokeStyle = PALETTE.inkUmber;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(handX - 18 + f * 12, handY - 8 + f * 11, 16, 9, -0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  /** Draw heavy acacia wooden pry-lever connecting fulcrum/wedge to worker's hands */
  function drawWoodenLever(camera, mood, tipWorld, handScreenX, handScreenY, bendAmount = 0) {
    const tip = project3D(camera, tipWorld.x, tipWorld.y, tipWorld.z);
    if (!tip.visible) return;

    ctx.save();
    ctx.lineCap = "round";
    const mx = lerp(tip.x, handScreenX, 0.5);
    const my = lerp(tip.y, handScreenY, 0.5) - bendAmount * 14;
    const lw = Math.max(4, tip.scale * 0.055);

    // Dark outline
    ctx.strokeStyle = "#24160D";
    ctx.lineWidth = lw + 3;
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    ctx.quadraticCurveTo(mx, my, handScreenX, handScreenY);
    ctx.stroke();

    // Rich cedar-acacia timber body
    ctx.strokeStyle = "#7D4F2B";
    ctx.lineWidth = lw;
    ctx.stroke();

    // Sunlit top edge highlight
    ctx.strokeStyle = rgbaStr(mood.rimColor, 0.55);
    ctx.lineWidth = Math.max(1.2, lw * 0.28);
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y - lw * 0.25);
    ctx.quadraticCurveTo(mx, my - lw * 0.25, handScreenX, handScreenY - lw * 0.25);
    ctx.stroke();
    ctx.restore();
  }

  /** Draw Nile Barge Oar dipping into water with concentric ripples & sparkling water drips */
  function drawNileOar(camera, handX, handY, bladeWorld, splashAge) {
    const blade = project3D(camera, bladeWorld.x, bladeWorld.y, bladeWorld.z);
    if (!blade.visible) return;

    ctx.save();
    ctx.lineCap = "round";

    // Water ripple ellipse when oar dips (`splashAge` in [0..1.4s])
    if (splashAge >= 0 && splashAge < 1.35) {
      const rA = (1 - smoothstep(0, 1.35, splashAge)) * 0.65;
      const rx = 10 + splashAge * 56;
      const ry = 3 + splashAge * 14;
      ctx.strokeStyle = `rgba(248, 242, 224, ${rA})`;
      ctx.lineWidth = 2.0 * (1 - splashAge / 1.4);
      ctx.beginPath();
      ctx.ellipse(blade.x, blade.y + 3, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Sparkling droplets splashing upward on dip
      if (splashAge < 0.55) {
        const dA = 1 - splashAge / 0.55;
        ctx.fillStyle = `rgba(255, 250, 236, ${dA * 0.85})`;
        for (let k = -2; k <= 2; k++) {
          const dx = k * 14 * splashAge * 2.1;
          const dy = -26 * splashAge + 72 * splashAge * splashAge;
          ctx.beginPath();
          ctx.arc(blade.x + dx, blade.y + dy, 2.2 * dA + 0.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Oar shaft
    ctx.strokeStyle = "#2A1B11";
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.moveTo(handX, handY);
    ctx.lineTo(blade.x, blade.y);
    ctx.stroke();

    ctx.strokeStyle = "#91633B";
    ctx.lineWidth = 4.0;
    ctx.stroke();

    // Paddle blade
    const ang = Math.atan2(blade.y - handY, blade.x - handX);
    ctx.save();
    ctx.translate(blade.x, blade.y);
    ctx.rotate(ang);
    ctx.fillStyle = "#7A4F2B";
    ctx.strokeStyle = "#26180F";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(-6, 0, 16, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  /** Draw Foreground Swaying Papyrus Silhouettes for Act 2 Nile cinematic framing */
  function drawForegroundPapyrus(t, scrollX, mood) {
    ctx.save();
    const stalks = [
      { baseX: 75, h: 310, sway: 1.0, phase: 0.4, side: -1 },
      { baseX: 145, h: 245, sway: 0.8, phase: 1.7, side: -1 },
      { baseX: 25, h: 365, sway: 1.15, phase: 2.8, side: -1 },
      { baseX: 1155, h: 275, sway: 0.9, phase: 0.9, side: 1 },
      { baseX: 1230, h: 345, sway: 1.1, phase: 2.1, side: 1 },
    ];

    for (const st of stalks) {
      const x = ((st.baseX - scrollX * 125) % (WIDTH + 220) + (WIDTH + 220)) % (WIDTH + 220) - 110;
      const sway = Math.sin(t * 1.45 + st.phase) * 24 * st.sway;
      const topX = x + sway + st.side * 16;
      const topY = HEIGHT - st.h;

      // Dark olive-umber backlit stalk
      ctx.strokeStyle = "#1D2418";
      ctx.lineWidth = 8.5;
      ctx.beginPath();
      ctx.moveTo(x, HEIGHT + 15);
      ctx.quadraticCurveTo(x + sway * 0.4, HEIGHT - st.h * 0.55, topX, topY);
      ctx.stroke();

      // Sunlit golden rim on stalk
      ctx.strokeStyle = rgbaStr(mood.rimColor, 0.32);
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(x + 3, HEIGHT + 10);
      ctx.quadraticCurveTo(x + sway * 0.4 + 3, HEIGHT - st.h * 0.55, topX + 3, topY);
      ctx.stroke();

      // Iconic feathery papyrus umbel crown
      ctx.strokeStyle = "#1C2417";
      ctx.lineWidth = 2.2;
      for (let i = -7; i <= 7; i++) {
        const a = -Math.PI * 0.5 + i * 0.165 + sway * 0.005;
        const fl = 44 + (7 - Math.abs(i)) * 4;
        ctx.beginPath();
        ctx.moveTo(topX, topY);
        ctx.quadraticCurveTo(
          topX + Math.cos(a) * fl * 0.6,
          topY + Math.sin(a) * fl * 0.75,
          topX + Math.cos(a) * fl,
          topY + Math.sin(a) * fl + 16
        );
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  /** Draw gracefully flapping Sacred White Ibis / Desert Swallows */
  function drawBirds(t, count, seed, yMin, yMax, dir = 1, isWhiteIbis = true) {
    const rand = mulberry32(seed);
    ctx.save();
    for (let i = 0; i < count; i++) {
      const startX = rand() * WIDTH;
      const speed = (28 + rand() * 34) * dir;
      const bx = ((startX + t * speed) % (WIDTH + 180) + (WIDTH + 180)) % (WIDTH + 180) - 90;
      const by = lerp(yMin, yMax, rand()) + Math.sin(t * (1.2 + rand()) + i * 2.1) * 14;
      const sz = (isWhiteIbis ? 12 : 7) + rand() * (isWhiteIbis ? 11 : 6);
      const flap = Math.sin(t * (5.2 + rand() * 2.5) + i * 3.7);

      ctx.strokeStyle = isWhiteIbis ? "rgba(252, 245, 228, 0.88)" : "rgba(42, 30, 24, 0.65)";
      ctx.lineWidth = isWhiteIbis ? 2.4 : 1.7;
      ctx.beginPath();
      // Left & right sweeping wings
      ctx.moveTo(bx - sz, by + flap * sz * 0.48);
      ctx.quadraticCurveTo(bx - sz * 0.4, by - sz * 0.25 - flap * sz * 0.35, bx, by);
      ctx.quadraticCurveTo(bx + sz * 0.4, by - sz * 0.25 - flap * sz * 0.35, bx + sz, by + flap * sz * 0.48);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** Draw Terracotta Water Amphora & Sparkling Parabolic Water Stream hitting dry desert sand (Act 3) */
  function drawWaterPour(camera, handX, handY, splashWorld, pourIntensity, t) {
    const splash = project3D(camera, splashWorld.x, splashWorld.y, splashWorld.z);
    if (!splash.visible) return;

    ctx.save();
    // Terracotta clay amphora tilted in worker's hands
    const jarAng = lerp(-0.2, 1.05, pourIntensity);
    ctx.save();
    ctx.translate(handX + 8, handY + 2);
    ctx.rotate(jarAng);
    const jScale = clamp(splash.scale * 0.011, 0.45, 1.4);
    ctx.scale(jScale, jScale);
    ctx.fillStyle = "#BA653E";
    ctx.strokeStyle = "#2A1810";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-10, -24);
    ctx.bezierCurveTo(-24, -10, -22, 18, 0, 28);
    ctx.bezierCurveTo(22, 18, 24, -10, 10, -24);
    ctx.lineTo(13, -32);
    ctx.lineTo(-13, -32);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Sunlit terracotta highlight
    ctx.fillStyle = "rgba(255, 214, 168, 0.35)";
    ctx.beginPath();
    ctx.ellipse(-6, -2, 5, 13, 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Sparkling multi-strand parabolic water arc pouring into the sand!
    if (pourIntensity > 0.05) {
      const mouthX = handX + 18 + Math.sin(jarAng) * 24;
      const mouthY = handY + 4 - Math.cos(jarAng) * 18;
      const midX = lerp(mouthX, splash.x, 0.56);
      const midY = lerp(mouthY, splash.y, 0.25);

      ctx.lineCap = "round";
      // Translucent water stream core
      ctx.strokeStyle = `rgba(218, 238, 242, ${0.65 * pourIntensity})`;
      ctx.lineWidth = 6.5 * pourIntensity;
      ctx.beginPath();
      ctx.moveTo(mouthX, mouthY);
      ctx.quadraticCurveTo(midX, midY, splash.x, splash.y);
      ctx.stroke();

      // Sunlit shimmering highlight strand
      ctx.strokeStyle = `rgba(255, 252, 238, ${0.88 * pourIntensity})`;
      ctx.lineWidth = 2.4 * pourIntensity;
      ctx.beginPath();
      ctx.moveTo(mouthX + 1.5, mouthY);
      ctx.quadraticCurveTo(midX + Math.sin(t * 28) * 2.5, midY, splash.x + Math.cos(t * 24) * 3, splash.y);
      ctx.stroke();

      // Dancing water splash droplets at sand impact
      for (let i = 0; i < 11; i++) {
        const phase = ((t * 4.5 + i * 0.37) % 1);
        const angle = -Math.PI * (0.18 + (i / 10) * 0.64);
        const spd = 22 + (i % 4) * 14;
        const dx = Math.cos(angle) * spd * phase;
        const dy = Math.sin(angle) * spd * phase + 56 * phase * phase;
        const a = (1 - phase) * pourIntensity;
        ctx.fillStyle = `rgba(240, 248, 252, ${a * 0.85})`;
        ctx.beginPath();
        ctx.arc(splash.x + dx, splash.y + dy, 1.8 + (1 - phase) * 2.0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  /** Draw a taut braided hemp rope connecting an array of 2D screen points with catenary sag or tension vibration */
  function drawHempRope(points, tension = 1.0, t = 0, thickness = 3.8) {
    if (points.length < 2) return;
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    const buildPath = () => {
      ctx.beginPath();
      ctx.moveTo(points[0].x, points[0].y);
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1];
        const b = points[i];
        const mx = (a.x + b.x) * 0.5;
        const sag = (1 - clamp(tension)) * 22;
        const vib = tension > 0.8 ? Math.sin(t * 45 + i * 2) * 1.1 * (tension - 0.8) * 5 : 0;
        const my = (a.y + b.y) * 0.5 + sag + vib;
        ctx.quadraticCurveTo(mx, my, b.x, b.y);
      }
    };

    // Dark rope outline
    buildPath();
    ctx.strokeStyle = "#3A2816";
    ctx.lineWidth = thickness + 2.2;
    ctx.stroke();

    // Warm braided hemp fiber body
    buildPath();
    ctx.strokeStyle = "#C5A168";
    ctx.lineWidth = thickness;
    ctx.stroke();

    // Fine twisted strand sheen
    buildPath();
    ctx.strokeStyle = "rgba(255, 240, 200, 0.45)";
    ctx.lineWidth = Math.max(1, thickness * 0.32);
    ctx.setLineDash([5, 5]);
    ctx.stroke();
    ctx.restore();
  }

  /** Draw luminous dust plume puff at a 3D world point (for sledge tracks, stone settle, or hero seam click!) */
  function drawDustPuff(camera, wx, wy, wz, age, maxAge = 1.4, spread = 65, color = [245, 232, 204], intensity = 0.55) {
    if (age < 0 || age > maxAge) return;
    const p = project3D(camera, wx, wy, wz);
    if (!p.visible) return;
    const u = age / maxAge;
    const alpha = Math.sin(Math.min(1, u * 4) * Math.PI * 0.5) * (1 - smoothstep(0.15, 1.0, u)) * intensity;
    if (alpha <= 0.01) return;

    ctx.save();
    for (let i = 0; i < 7; i++) {
      const ang = -Math.PI * (0.12 + (i / 6) * 0.76);
      const dist = spread * (0.3 + 0.7 * (i % 3) * 0.35) * Math.pow(u, 0.65);
      const cx = p.x + Math.cos(ang) * dist + u * 26;
      const cy = p.y + Math.sin(ang) * dist * 0.85 - u * 16;
      const rad = (12 + spread * 0.42 * u) * (0.75 + (i % 2) * 0.35);
      const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, rad);
      g.addColorStop(0, rgbaStr(color, alpha));
      g.addColorStop(1, rgbaStr(color, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /** Draw volumetric diagonal crepuscular sunbeams */
  function drawSunbeams(mood, xStart, yStart, angleRad, count = 4, intensity = 0.16, t = 0) {
    if (intensity <= 0.005) return;
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    for (let i = 0; i < count; i++) {
      const shift = i * 165 + Math.sin(t * 0.35 + i) * 18;
      const x0 = xStart + shift;
      const y0 = yStart;
      const len = 980;
      const w0 = 42 + (i % 2) * 28;
      const w1 = 155 + (i % 2) * 55;
      const dx = Math.cos(angleRad);
      const dy = Math.sin(angleRad);
      const nx = -dy;
      const ny = dx;

      const grad = ctx.createLinearGradient(x0, y0, x0 + dx * len, y0 + dy * len);
      grad.addColorStop(0, rgbaStr(mood.rimColor, intensity));
      grad.addColorStop(0.55, rgbaStr(mood.rimColor, intensity * 0.45));
      grad.addColorStop(1, rgbaStr(mood.rimColor, 0));

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(x0 - nx * w0, y0 - ny * w0);
      ctx.lineTo(x0 + nx * w0, y0 + ny * w0);
      ctx.lineTo(x0 + dx * len + nx * w1, y0 + dy * len + ny * w1);
      ctx.lineTo(x0 + dx * len - nx * w1, y0 + dy * len - ny * w1);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  /** Draw ambient drifting desert dust motes & wind streaks */
  function drawAmbientDust(t, mood, density = 1.0, windBoost = 1.0) {
    ctx.save();
    for (let i = 0; i < ambientDust.length; i++) {
      const d = ambientDust[i];
      const px = ((d.x0 + t * d.vx * windBoost) % (WIDTH + 40) + (WIDTH + 40)) % (WIDTH + 40) - 20;
      const py = ((d.y0 + t * d.vy + Math.sin(t * 0.9 + d.phase) * 14) % (HEIGHT + 40) + (HEIGHT + 40)) % (HEIGHT + 40) - 20;
      const a = d.alpha * density * (0.55 + 0.45 * Math.sin(t * 2.1 + d.phase));
      if (a <= 0.02) continue;

      if (windBoost > 1.7 && i % 3 === 0) {
        // Subtle windblown desert sand streak
        ctx.strokeStyle = rgbaStr(mood.rimColor, a * 0.55);
        ctx.lineWidth = d.r * 0.7;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px + 28 * windBoost, py - 4);
        ctx.stroke();
      } else {
        ctx.fillStyle = rgbaStr(mood.rimColor, a);
        ctx.beginPath();
        ctx.arc(px, py, d.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  /** Draw Dusk Village Flickering Warm Amber Torches & Electrum Capstone Glint (Act 6) */
  function drawDuskGlows(camera, t, torchPositions, capstoneWorld, capstoneGlow) {
    ctx.save();
    ctx.globalCompositeOperation = "screen";

    // Flickering amber torches igniting softly in the workers' village below
    for (const tp of torchPositions) {
      const lit = smoothstep(tp.igniteAt, tp.igniteAt + 1.4, t);
      if (lit <= 0.01) continue;
      const p = project3D(camera, tp.x, tp.y, tp.z);
      if (!p.visible) continue;

      const flicker = 0.82 + 0.18 * Math.sin(t * 11.5 + tp.phase) * Math.cos(t * 6.7 + tp.phase);
      const rad = Math.max(4, p.scale * 2.1) * flicker;
      const g = ctx.createRadialGradient(p.x, p.y, 0.5, p.x, p.y, rad);
      g.addColorStop(0, `rgba(255, 224, 146, ${0.95 * lit})`);
      g.addColorStop(0.35, `rgba(255, 148, 56, ${0.55 * lit})`);
      g.addColorStop(1, "rgba(255, 110, 30, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
      ctx.fill();
    }

    // Last golden sunset beam catching the Electrum-Gold Pyramidion Capstone!
    if (capstoneGlow > 0.02) {
      const cap = project3D(camera, capstoneWorld.x, capstoneWorld.y, capstoneWorld.z);
      if (cap.visible) {
        const r = Math.max(24, cap.scale * 7.5);
        const cg = ctx.createRadialGradient(cap.x, cap.y, 2, cap.x, cap.y, r);
        cg.addColorStop(0, `rgba(255, 238, 178, ${0.75 * capstoneGlow})`);
        cg.addColorStop(0.4, `rgba(255, 178, 84, ${0.34 * capstoneGlow})`);
        cg.addColorStop(1, "rgba(255, 140, 50, 0)");
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.arc(cap.x, cap.y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  /** Subtle cohesive painterly finish: static warm paper tooth + cinema vignette + tasteful title */
  function drawCinematicFinish(t, mood) {
    ctx.save();
    // Ultra-subtle static parchment tooth (no noisy per-frame grain)
    ctx.globalCompositeOperation = "multiply";
    ctx.globalAlpha = 0.055;
    ctx.drawImage(textures.grainCanvas, 0, 0, WIDTH, HEIGHT);

    // Warm cinematic edge vignette (gentle, never crushing darks)
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    const vig = ctx.createRadialGradient(WIDTH * 0.5, HEIGHT * 0.48, HEIGHT * 0.42, WIDTH * 0.5, HEIGHT * 0.5, WIDTH * 0.72);
    vig.addColorStop(0, "rgba(22, 16, 12, 0)");
    vig.addColorStop(1, "rgba(18, 13, 11, 0.34)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    // Gentle non-black opening fade from warm dawn umber (0.0 -> 0.42s, strictly < 0.5s!)
    if (t < 0.42) {
      const fade = 1 - smoothstep(0, 0.42, t);
      ctx.fillStyle = `rgba(26, 20, 18, ${fade * 0.85})`;
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
    }

    // Quiet Monumental Title in Dawn Opening (0.7s -> 4.2s)
    if (t > 0.65 && t < 4.25) {
      const a = smoothstep(0.65, 1.55, t) * (1 - smoothstep(3.25, 4.25, t));
      ctx.save();
      ctx.globalAlpha = a * 0.92;
      ctx.textAlign = "left";
      ctx.fillStyle = "#F5EAD4";
      ctx.shadowColor = "rgba(18, 14, 12, 0.65)";
      ctx.shadowBlur = 14;
      ctx.font = '600 32px "Cinzel", Georgia, serif';
      ctx.fillText("SATU BATU, SERIBU TANGAN", 66, 98);
      ctx.fillStyle = "rgba(232, 196, 134, 0.85)";
      ctx.fillRect(66, 112, 128 * smoothstep(0.9, 1.9, t), 1.5);
      ctx.restore();
    }

    // Quiet Poetic Closing Title over Dusk Sky (68.0s -> 71.9s)
    if (t > 68.0) {
      const a = smoothstep(68.0, 69.6, t);
      ctx.save();
      ctx.globalAlpha = a * 0.92;
      ctx.textAlign = "center";
      ctx.fillStyle = "#F6E7CC";
      ctx.shadowColor = "rgba(10, 12, 24, 0.75)";
      ctx.shadowBlur = 18;
      ctx.font = '600 34px "Cinzel", Georgia, serif';
      ctx.fillText("SATU BATU, SERIBU TANGAN", WIDTH * 0.5, 116);
      ctx.fillStyle = "rgba(244, 197, 98, 0.8)";
      const ruleW = 144 * smoothstep(68.4, 70.0, t);
      ctx.fillRect(WIDTH * 0.5 - ruleW * 0.5, 132, ruleW, 1.5);
      ctx.restore();
    }

    ctx.restore();
  }

  return {
    ctx,
    clear,
    drawWorker,
    drawQuarryChiselAction,
    drawForemanBrush,
    drawWoodenLever,
    drawNileOar,
    drawForegroundPapyrus,
    drawBirds,
    drawWaterPour,
    drawHempRope,
    drawDustPuff,
    drawSunbeams,
    drawAmbientDust,
    drawDuskGlows,
    drawCinematicFinish,
  };
}
