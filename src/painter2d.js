import { WIDTH, HEIGHT, clamp, lerp, smoothstep, project3D, rgbaStr, mulberry32 } from "./utils.js";
import { PALETTE } from "./palette.js";

/** Solve 2-bone 2D IK cleanly from root (sx,sy) to target (tx,ty) */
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

/**
 * Draw a clean, outward-capped tapered capsule limb (ZERO inward arc bite artifacts!).
 */
function drawCapsule(ctx, x1, y1, x2, y2, r1, r2, fillCol, inkCol, rimCol, sunSide = 1) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 0.001;
  const ang = Math.atan2(dy, dx);
  const nx = -dy / len;
  const ny = dx / len;

  ctx.beginPath();
  // Outward semicircle cap around p2, then straight back to outward cap around p1!
  ctx.arc(x2, y2, r2, ang - Math.PI * 0.5, ang + Math.PI * 0.5, false);
  ctx.arc(x1, y1, r1, ang + Math.PI * 0.5, ang - Math.PI * 0.5, false);
  ctx.closePath();

  ctx.fillStyle = fillCol;
  ctx.fill();

  if (rimCol) {
    ctx.strokeStyle = rimCol;
    ctx.lineWidth = Math.max(0.8, r1 * 0.24);
    ctx.beginPath();
    ctx.moveTo(x1 + nx * r1 * 0.72 * sunSide, y1 + ny * r1 * 0.72 * sunSide);
    ctx.lineTo(x2 + nx * r2 * 0.72 * sunSide, y2 + ny * r2 * 0.72 * sunSide);
    ctx.stroke();
  }

  ctx.strokeStyle = inkCol;
  ctx.lineWidth = Math.max(0.75, Math.min(2.0, r1 * 0.22));
  ctx.stroke();
}

/**
 * Draw a continuous 2-segment painted arm or leg with seamless organic joint blending
 * (draws ink outline first as a single connected chain, then solid skin fill on top so
 * knees & elbows NEVER show broken rings or internal cutout seams!).
 */
function drawJointedLimb(ctx, x0, y0, x1, y1, x2, y2, r0, r1, r2, fillCol, inkCol, rimCol, sunSide = 1) {
  const strokeW = Math.max(0.9, Math.min(2.2, r0 * 0.26));

  const traceCapsule = (ax, ay, bx, by, ra, rb) => {
    const ang = Math.atan2(by - ay, bx - ax);
    ctx.beginPath();
    ctx.arc(bx, by, rb, ang - Math.PI * 0.5, ang + Math.PI * 0.5, false);
    ctx.arc(ax, ay, ra, ang + Math.PI * 0.5, ang - Math.PI * 0.5, false);
    ctx.closePath();
  };

  // Pass 1: Expanded dark umber ink silhouette for both segments (unified seam-free outline!)
  ctx.fillStyle = inkCol;
  traceCapsule(x0, y0, x1, y1, r0 + strokeW, r1 + strokeW);
  ctx.fill();
  traceCapsule(x1, y1, x2, y2, r1 + strokeW, r2 + strokeW);
  ctx.fill();

  // Pass 2: Warm matte gouache skin fill (seamlessly merges upper + lower limb at joint!)
  ctx.fillStyle = fillCol;
  traceCapsule(x0, y0, x1, y1, r0, r1);
  ctx.fill();
  traceCapsule(x1, y1, x2, y2, r1, r2);
  ctx.fill();

  // Pass 3: Subtle warm rim highlight on sunward outer edge
  if (rimCol) {
    const drawEdge = (ax, ay, bx, by, ra, rb) => {
      const len = Math.hypot(bx - ax, by - ay) || 1;
      const nx = -(by - ay) / len;
      const ny = (bx - ax) / len;
      ctx.beginPath();
      ctx.moveTo(ax + nx * ra * 0.72 * sunSide, ay + ny * ra * 0.72 * sunSide);
      ctx.lineTo(bx + nx * rb * 0.72 * sunSide, by + ny * rb * 0.72 * sunSide);
      ctx.stroke();
    };
    ctx.strokeStyle = rimCol;
    ctx.lineWidth = Math.max(0.8, r1 * 0.28);
    drawEdge(x0, y0, x1, y1, r0, r1);
    drawEdge(x1, y1, x2, y2, r1, r2);
  }
}

export function createPainter2D(canvas, textures) {
  const ctx = canvas.getContext("2d");

  const dustRand = mulberry32(808);
  const ambientDust = Array.from({ length: 62 }, () => ({
    x0: dustRand() * WIDTH,
    y0: dustRand() * HEIGHT,
    vx: 14 + dustRand() * 34,
    vy: -6 + dustRand() * 12,
    r: 1.0 + dustRand() * 2.5,
    phase: dustRand() * 20,
    alpha: 0.14 + dustRand() * 0.34,
  }));

  const chipRand = mulberry32(909);
  const chipSpecs = Array.from({ length: 24 }, () => ({
    vx: -95 + chipRand() * 240,
    vy: -195 - chipRand() * 145,
    rot: chipRand() * Math.PI * 2,
    vrot: (chipRand() - 0.5) * 14,
    size: 2.5 + chipRand() * 5.0,
    isDust: chipRand() > 0.52,
  }));

  function clear() {
    ctx.clearRect(0, 0, WIDTH, HEIGHT);
  }

  /**
   * Draw an expressive, cohesive hand-painted 2D Ancient Egyptian Worker anchored to a 3D world foot point.
   */
  function drawWorker(camera, mood, opts) {
    const {
      wx, wy, wz,
      facing = 1,
      lean = 0.0,
      crouch = 0.0,
      stride = 0.0,
      seated = false,
      heightM = 1.68,
      handTarget = null,
      armAngle = 0.4,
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

    const H = heightM * p.scale;
    const sx = p.x;
    const sy = p.y;

    ctx.save();
    ctx.globalAlpha = clamp(alpha);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    const distFade = clamp((p.depth - 14) / 85, 0, 0.52);
    const inkCol = rgbaStr([36, 24, 18], 0.88 * (1 - distFade * 0.45));
    const skinLit = distFade > 0.3 ? "#8A6650" : PALETTE.skinWarm;
    const skinMid = distFade > 0.3 ? "#755440" : PALETTE.skinMid;
    const skinDark = distFade > 0.3 ? "#583E30" : PALETTE.skinShadow;
    const linenLit = distFade > 0.3 ? "#D9CBB2" : PALETTE.linenLight;
    const linenDark = distFade > 0.3 ? "#9E8D74" : PALETTE.linenShade;
    const rimCol = rgbaStr(mood.rimColor, 0.62 * (1 - distFade * 0.55));

    // Grounded warm cast shadow ellipse beneath feet
    if (!seated) {
      ctx.fillStyle = rgbaStr(mood.shadowTint, 0.30 * (1 - distFade * 0.4));
      ctx.beginPath();
      ctx.ellipse(sx - sunSide * H * 0.12, sy + H * 0.008, H * 0.23, H * 0.048, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    const thighL = H * 0.25;
    const shinL = H * 0.25;
    const torsoL = H * 0.30;
    const upperArmL = H * 0.185;
    const foreArmL = H * 0.175;
    const headR = H * 0.068;

    const hipDrop = seated ? H * 0.29 : crouch * H * 0.15;
    const hipX = sx + facing * lean * H * 0.07;
    const hipY = sy - (thighL + shinL) * (seated ? 0.45 : 0.94) + hipDrop;

    const fStride = seated ? 0.32 : stride;
    const frontFootX = sx + facing * (seated ? H * 0.24 : H * (0.13 + fStride * 0.12));
    const frontFootY = sy - H * 0.015;
    const backFootX = sx - facing * (seated ? -H * 0.10 : H * (0.14 - fStride * 0.08));
    const backFootY = sy - H * 0.022;

    const kneeBend = -facing;
    const backKnee = solveIK2(hipX, hipY, backFootX, backFootY, thighL, shinL, kneeBend);
    const frontKnee = solveIK2(hipX, hipY, frontFootX, frontFootY, thighL, shinL, kneeBend);

    const torsoAng = -Math.PI * 0.5 + facing * lean;
    const shX = hipX + Math.cos(torsoAng) * torsoL;
    const shY = hipY + Math.sin(torsoAng) * torsoL;
    const neckX = shX + Math.cos(torsoAng) * H * 0.052;
    const neckY = shY + Math.sin(torsoAng) * H * 0.052;
    const headX = neckX + Math.cos(torsoAng + facing * headTilt) * (headR * 1.02);
    const headY = neckY + Math.sin(torsoAng + facing * headTilt) * (headR * 1.02);

    let nearArm, farArm;
    if (handTarget) {
      const armBend = facing;
      nearArm = solveIK2(shX, shY, handTarget.x, handTarget.y, upperArmL, foreArmL, armBend);
      farArm = solveIK2(
        shX + facing * H * 0.025,
        shY - H * 0.008,
        handTarget.x + facing * H * 0.035,
        handTarget.y - H * 0.012,
        upperArmL,
        foreArmL,
        armBend
      );
    } else if (wipeBrow > 0.01) {
      const browX = headX + facing * headR * 0.55;
      const browY = headY - headR * 0.18;
      const restX = shX + facing * H * 0.07;
      const restY = shY + H * 0.24;
      nearArm = solveIK2(shX, shY, lerp(restX, browX, wipeBrow), lerp(restY, browY, wipeBrow), upperArmL, foreArmL, facing);
      farArm = {
        ex: shX - facing * H * 0.04,
        ey: shY + H * 0.14,
        hx: shX - facing * H * 0.01,
        hy: shY + H * 0.27,
      };
    } else {
      const a1 = torsoAng + facing * (Math.PI * 0.5 + armAngle);
      const a2 = a1 + facing * forearmAngle;
      const ex = shX + Math.cos(a1) * upperArmL;
      const ey = shY + Math.sin(a1) * upperArmL;
      nearArm = { ex, ey, hx: ex + Math.cos(a2) * foreArmL, hy: ey + Math.sin(a2) * foreArmL };
      farArm = {
        ex: ex + facing * H * 0.025,
        ey: ey - H * 0.018,
        hx: nearArm.hx + facing * H * 0.035,
        hy: nearArm.hy - H * 0.018,
      };
    }

    // 1. Far Arm (unified joint-blended silhouette!)
    drawJointedLimb(ctx, shX + facing * H * 0.02, shY, farArm.ex, farArm.ey, farArm.hx, farArm.hy, H * 0.033, H * 0.026, H * 0.020, skinDark, inkCol, null);

    // 2. Back Leg + planted foot
    drawJointedLimb(ctx, hipX, hipY, backKnee.ex, backKnee.ey, backFootX, backFootY, H * 0.047, H * 0.035, H * 0.023, skinDark, inkCol, null);
    if (!seated) {
      drawCapsule(ctx, backFootX, backFootY, backFootX + facing * H * 0.068, backFootY + H * 0.012, H * 0.021, H * 0.014, skinDark, inkCol, null);
    }

    // 3. Front Leg + planted foot
    drawJointedLimb(ctx, hipX, hipY, frontKnee.ex, frontKnee.ey, frontFootX, frontFootY, H * 0.050, H * 0.038, H * 0.025, skinLit, inkCol, rimCol, sunSide);
    if (!seated) {
      drawCapsule(ctx, frontFootX, frontFootY, frontFootX + facing * H * 0.072, frontFootY + H * 0.012, H * 0.022, H * 0.015, skinLit, inkCol, null);
    }

    // 4. Sculpted Neck connecting shoulders smoothly to head
    drawCapsule(ctx, shX, shY, headX, headY, H * 0.036, H * 0.032, skinMid, inkCol, null);

    // 5. Sculpted Matte Gouache Torso (warm bronze shading + crisp thin rim stroke — NO plastic metallic gradient!)
    {
      const perpX = -Math.sin(torsoAng);
      const perpY = Math.cos(torsoAng);
      const shW = H * 0.086;
      const waistW = H * 0.055;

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
      tGrad.addColorStop(0.45, skinMid);
      tGrad.addColorStop(1, skinLit);
      ctx.fillStyle = tGrad;
      ctx.fill();

      // Thin sunlit rim stroke strictly along outer sunward torso silhouette
      ctx.strokeStyle = rimCol;
      ctx.lineWidth = Math.max(0.9, H * 0.013);
      ctx.beginPath();
      ctx.moveTo(shX + perpX * shW * 0.92 * sunSide, shY + perpY * shW * 0.92 * sunSide);
      ctx.lineTo(hipX + perpX * waistW * 0.92 * sunSide, hipY + perpY * waistW * 0.92 * sunSide);
      ctx.stroke();

      ctx.strokeStyle = inkCol;
      ctx.lineWidth = Math.max(0.85, Math.min(2.1, H * 0.011));
      ctx.stroke();
    }

    // 6. Ancient Egyptian Wrapped Linen Kilt (shendyt)
    {
      const skirtH = H * 0.19;
      const flutter = Math.sin(wind * 4.5 + wx * 1.7) * H * 0.013;
      const kx1 = hipX - facing * H * 0.068;
      const kx2 = hipX + facing * H * 0.078;
      const botY = hipY + skirtH;
      const frontHemX = facing > 0 ? Math.max(kx2 + H * 0.04, Math.min(kx2 + H * 0.12, frontKnee.ex)) : kx2 - H * 0.08;
      const backHemX = hipX - facing * H * 0.105 + flutter;

      ctx.beginPath();
      ctx.moveTo(kx1, hipY - H * 0.025);
      ctx.lineTo(kx2, hipY - H * 0.025);
      ctx.lineTo(frontHemX, botY);
      ctx.lineTo(backHemX, botY + H * 0.010);
      ctx.closePath();

      const kGrad = ctx.createLinearGradient(kx1, hipY, kx2, botY);
      kGrad.addColorStop(0, linenDark);
      kGrad.addColorStop(0.58, linenLit);
      kGrad.addColorStop(1, linenLit);
      ctx.fillStyle = kGrad;
      ctx.fill();
      ctx.strokeStyle = inkCol;
      ctx.lineWidth = Math.max(0.85, Math.min(2.1, H * 0.011));
      ctx.stroke();

      // Sash waist tie
      ctx.strokeStyle = "#8C6D46";
      ctx.lineWidth = Math.max(1.2, H * 0.022);
      ctx.beginPath();
      ctx.moveTo(kx1, hipY - H * 0.022);
      ctx.lineTo(kx2, hipY - H * 0.022);
      ctx.stroke();
    }

    // 7. Head + Egyptian Profile + Linen Headcloth (khat)
    {
      ctx.beginPath();
      ctx.arc(headX, headY, headR, 0, Math.PI * 2);
      ctx.fillStyle = skinLit;
      ctx.fill();
      ctx.strokeStyle = inkCol;
      ctx.lineWidth = Math.max(0.85, Math.min(2.0, H * 0.010));
      ctx.stroke();

      // Subtle profile brow & nose
      ctx.beginPath();
      ctx.moveTo(headX + facing * headR * 0.78, headY - headR * 0.2);
      ctx.lineTo(headX + facing * headR * 1.14, headY + headR * 0.1);
      ctx.lineTo(headX + facing * headR * 0.78, headY + headR * 0.24);
      ctx.fillStyle = skinLit;
      ctx.fill();

      if (hasHeadcloth) {
        const clothFlap = Math.sin(wind * 5.2 + wz * 2.3) * headR * 0.26;
        ctx.beginPath();
        ctx.moveTo(headX + facing * headR * 0.72, headY - headR * 0.55);
        ctx.quadraticCurveTo(headX - facing * headR * 0.2, headY - headR * 1.24, headX - facing * headR * 1.05, headY - headR * 0.22);
        ctx.quadraticCurveTo(
          headX - facing * headR * 1.55 - clothFlap,
          headY + headR * 0.75,
          headX - facing * headR * 1.20 - clothFlap,
          headY + headR * 1.48
        );
        ctx.lineTo(headX - facing * headR * 0.25, headY + headR * 0.72);
        ctx.quadraticCurveTo(headX + facing * headR * 0.15, headY - headR * 0.2, headX + facing * headR * 0.72, headY - headR * 0.55);
        ctx.closePath();

        ctx.fillStyle = linenLit;
        ctx.fill();
        ctx.strokeStyle = inkCol;
        ctx.lineWidth = Math.max(0.8, Math.min(1.8, H * 0.009));
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(headX - facing * headR * 0.08, headY - headR * 0.14, headR * 0.98, Math.PI * 0.85, Math.PI * 2.15);
        ctx.fillStyle = "#221610";
        ctx.fill();
      }
    }

    // 8. Near Arm (unified joint-blended silhouette!) + gripping fist
    drawJointedLimb(ctx, shX, shY, nearArm.ex, nearArm.ey, nearArm.hx, nearArm.hy, H * 0.036, H * 0.029, H * 0.022, skinLit, inkCol, rimCol, sunSide);
    ctx.beginPath();
    ctx.arc(nearArm.hx, nearArm.hy, H * 0.024, 0, Math.PI * 2);
    ctx.fillStyle = skinLit;
    ctx.fill();
    ctx.strokeStyle = inkCol;
    ctx.lineWidth = Math.max(0.75, H * 0.008);
    ctx.stroke();

    ctx.restore();
    return { hx: nearArm.hx, hy: nearArm.hy, shX, shY, headX, headY, scale: p.scale, H };
  }

  /** Draw Act 1 Bronze Chisel + Swinging Acacia Mallet + Limestone Dust/Chip Bursts */
  function drawQuarryChiselAction(camera, mood, t, chiselWorld, malletSwing, strikeTimes, toolFadeEnd = 9.95) {
    const tip = project3D(camera, chiselWorld.x, chiselWorld.y, chiselWorld.z);
    if (!tip.visible) return;

    ctx.save();
    ctx.lineCap = "round";

    // Show bronze chisel & mallet across all cleaving strikes, then fade out cleanly before foreman enters!
    if (t < toolFadeEnd) {
      const toolAlpha = 1 - smoothstep(toolFadeEnd - 0.5, toolFadeEnd, t);
      ctx.globalAlpha = toolAlpha;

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

      // Swinging acacia bell-mallet
      const pivotX = chTopX - tip.scale * 0.42;
      const pivotY = chTopY + tip.scale * 0.08;
      const hitAng = Math.atan2(chTopY - pivotY, chTopX - pivotX);
      const curAng = hitAng - malletSwing * 1.18;
      const handleLen = tip.scale * 0.42;
      const headX = pivotX + Math.cos(curAng) * handleLen;
      const headY = pivotY + Math.sin(curAng) * handleLen;

      ctx.strokeStyle = "#3B2313";
      ctx.lineWidth = Math.max(4, tip.scale * 0.046);
      ctx.beginPath();
      ctx.moveTo(pivotX - Math.cos(curAng) * tip.scale * 0.14, pivotY - Math.sin(curAng) * tip.scale * 0.14);
      ctx.lineTo(headX, headY);
      ctx.stroke();

      ctx.strokeStyle = "#8C5B34";
      ctx.lineWidth = Math.max(2.5, tip.scale * 0.03);
      ctx.stroke();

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
      ctx.strokeStyle = rgbaStr(mood.rimColor, 0.7);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(mw * 0.35, -mh * 0.4);
      ctx.lineTo(mw * 0.35, mh * 0.4);
      ctx.stroke();
      ctx.restore();
    }

    // Flying limestone chips & chalk dust clouds
    ctx.globalAlpha = 1;
    for (let s = 0; s < strikeTimes.length; s++) {
      const dt = t - strikeTimes[s];
      if (dt < 0 || dt > 1.35) continue;
      const isFinal = s === strikeTimes.length - 1;
      const burstScale = isFinal ? 1.45 : 1.0;

      const puffA = (1 - smoothstep(0.0, 1.1, dt)) * (isFinal ? 0.54 : 0.38);
      const puffR = (14 + dt * 95) * burstScale;
      const pGrad = ctx.createRadialGradient(tip.x, tip.y, 2, tip.x + dt * 18, tip.y - dt * 24, puffR);
      pGrad.addColorStop(0, `rgba(248, 236, 212, ${puffA})`);
      pGrad.addColorStop(0.6, `rgba(232, 206, 170, ${puffA * 0.45})`);
      pGrad.addColorStop(1, "rgba(232, 206, 170, 0)");
      ctx.fillStyle = pGrad;
      ctx.beginPath();
      ctx.arc(tip.x + dt * 18, tip.y - dt * 24, puffR, 0, Math.PI * 2);
      ctx.fill();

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

  /** Draw Foreman's seamless painted forearm & hand stroking red ochre onto +X face */
  function drawForemanBrush(camera, mood, blockPos, HERO_W, HERO_H, HERO_D, progress, enterAlpha) {
    if (enterAlpha <= 0.01) return;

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

    const wx = blockPos.x + HERO_W * 0.5 + 0.03;
    const wy = blockPos.y + (v - 0.5) * HERO_H;
    const wz = blockPos.z + (0.5 - u) * HERO_D;
    const tip = project3D(camera, wx, wy, wz);
    if (!tip.visible) return;

    const offsetOut = (1 - enterAlpha) * 260;
    const tx = tip.x + offsetOut;
    const ty = tip.y + offsetOut * 0.25;

    ctx.save();
    ctx.globalAlpha = clamp(enterAlpha * 1.15);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    const handX = tx + 112;
    const handY = ty + 74;
    const wristX = tx + 195;
    const wristY = ty + 136;
    const elbowX = WIDTH + 70;
    const elbowY = ty + 250;

    // Wet iron-oxide bristle tip
    ctx.fillStyle = PALETTE.redOchre;
    ctx.beginPath();
    ctx.ellipse(tx + 7, ty + 4, 14, 7.5, 0.58, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = PALETTE.redOchreDark;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Bound reed brush shaft
    ctx.strokeStyle = "#3A2312";
    ctx.lineWidth = 13;
    ctx.beginPath();
    ctx.moveTo(tx + 14, ty + 9);
    ctx.lineTo(handX + 35, handY + 24);
    ctx.stroke();
    ctx.strokeStyle = "#A37A48";
    ctx.lineWidth = 9;
    ctx.stroke();

    // Seamless painted forearm & hand (uses unified joint-blended stroke!)
    drawJointedLimb(ctx, elbowX, elbowY, wristX, wristY, handX, handY, 44, 30, 22, PALETTE.skinWarm, PALETTE.inkUmber, rgbaStr(mood.rimColor, 0.65), -1);

    for (let f = 0; f < 3; f++) {
      ctx.fillStyle = f === 0 ? PALETTE.skinWarm : PALETTE.skinMid;
      ctx.strokeStyle = PALETTE.inkUmber;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(handX - 18 + f * 12, handY - 8 + f * 11, 16, 9, -0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  /** Draw heavy acacia wooden pry-lever connecting stone wedge to workers' hands */
  function drawWoodenLever(camera, mood, tipWorld, handScreenX, handScreenY, bendAmount = 0) {
    const tip = project3D(camera, tipWorld.x, tipWorld.y, tipWorld.z);
    if (!tip.visible) return;

    ctx.save();
    ctx.lineCap = "round";
    const mx = lerp(tip.x, handScreenX, 0.5);
    const my = lerp(tip.y, handScreenY, 0.5) - bendAmount * 12;
    const lw = Math.max(4, Math.min(13, tip.scale * 0.048));

    ctx.strokeStyle = "#24160D";
    ctx.lineWidth = lw + 3;
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    ctx.quadraticCurveTo(mx, my, handScreenX, handScreenY);
    ctx.stroke();

    ctx.strokeStyle = "#7D4F2B";
    ctx.lineWidth = lw;
    ctx.stroke();

    ctx.strokeStyle = rgbaStr(mood.rimColor, 0.52);
    ctx.lineWidth = Math.max(1.2, lw * 0.25);
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y - lw * 0.25);
    ctx.quadraticCurveTo(mx, my - lw * 0.25, handScreenX, handScreenY - lw * 0.25);
    ctx.stroke();
    ctx.restore();
  }

  /** Draw Nile Barge Oar dipping into water with concentric ripples & sparkling water splashes */
  function drawNileOar(camera, handX, handY, bladeWorld, splashAge) {
    const blade = project3D(camera, bladeWorld.x, bladeWorld.y, bladeWorld.z);
    if (!blade.visible) return;

    ctx.save();
    ctx.lineCap = "round";

    if (splashAge >= 0 && splashAge < 1.35) {
      const rA = (1 - smoothstep(0, 1.35, splashAge)) * 0.68;
      const rx = 10 + splashAge * 58;
      const ry = 3 + splashAge * 14;
      ctx.strokeStyle = `rgba(248, 242, 224, ${rA})`;
      ctx.lineWidth = 2.0 * (1 - splashAge / 1.4);
      ctx.beginPath();
      ctx.ellipse(blade.x, blade.y + 3, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();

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

    ctx.strokeStyle = "#2A1B11";
    ctx.lineWidth = 6.2;
    ctx.beginPath();
    ctx.moveTo(handX, handY);
    ctx.lineTo(blade.x, blade.y);
    ctx.stroke();

    ctx.strokeStyle = "#91633B";
    ctx.lineWidth = 3.8;
    ctx.stroke();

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

  /** Foreground Swaying Papyrus Silhouettes framed STRICTLY at left/right edges so hero block stays 100% clear! */
  function drawForegroundPapyrus(t, scrollX, mood) {
    ctx.save();
    const stalks = [
      { baseX: 38, h: 325, sway: 1.0, phase: 0.4, side: -1 },
      { baseX: 108, h: 240, sway: 0.85, phase: 1.7, side: -1 },
      { baseX: 162, h: 175, sway: 0.75, phase: 2.8, side: -1 },
      { baseX: 1125, h: 190, sway: 0.8, phase: 1.2, side: 1 },
      { baseX: 1185, h: 270, sway: 0.95, phase: 0.9, side: 1 },
      { baseX: 1246, h: 345, sway: 1.1, phase: 2.1, side: 1 },
    ];

    for (const st of stalks) {
      // Gentle subtle horizontal parallax sway without crossing center frame!
      const x = st.baseX + Math.sin(scrollX * 0.45 + st.phase) * 26;
      const sway = Math.sin(t * 1.45 + st.phase) * 22 * st.sway;
      const topX = x + sway + st.side * 14;
      const topY = HEIGHT - st.h;

      ctx.strokeStyle = "#1D2518";
      ctx.lineWidth = 8.0;
      ctx.beginPath();
      ctx.moveTo(x, HEIGHT + 15);
      ctx.quadraticCurveTo(x + sway * 0.4, HEIGHT - st.h * 0.55, topX, topY);
      ctx.stroke();

      ctx.strokeStyle = rgbaStr(mood.rimColor, 0.30);
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(x + 3, HEIGHT + 10);
      ctx.quadraticCurveTo(x + sway * 0.4 + 3, HEIGHT - st.h * 0.55, topX + 3, topY);
      ctx.stroke();

      ctx.strokeStyle = "#1C2417";
      ctx.lineWidth = 2.0;
      for (let i = -7; i <= 7; i++) {
        const a = -Math.PI * 0.5 + i * 0.165 + sway * 0.005;
        const fl = 40 + (7 - Math.abs(i)) * 3.5;
        ctx.beginPath();
        ctx.moveTo(topX, topY);
        ctx.quadraticCurveTo(
          topX + Math.cos(a) * fl * 0.6,
          topY + Math.sin(a) * fl * 0.75,
          topX + Math.cos(a) * fl,
          topY + Math.sin(a) * fl + 15
        );
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  /** Gracefully flapping Sacred White Ibis & Desert Swallows */
  function drawBirds(t, count, seed, yMin, yMax, dir = 1, isWhiteIbis = true) {
    const rand = mulberry32(seed);
    ctx.save();
    for (let i = 0; i < count; i++) {
      const startX = rand() * WIDTH;
      const speed = (28 + rand() * 32) * dir;
      const bx = ((startX + t * speed) % (WIDTH + 180) + (WIDTH + 180)) % (WIDTH + 180) - 90;
      const by = lerp(yMin, yMax, rand()) + Math.sin(t * (1.2 + rand()) + i * 2.1) * 14;
      const sz = (isWhiteIbis ? 11 : 7) + rand() * (isWhiteIbis ? 10 : 5);
      const flap = Math.sin(t * (5.2 + rand() * 2.5) + i * 3.7);

      ctx.strokeStyle = isWhiteIbis ? "rgba(252, 245, 228, 0.88)" : "rgba(42, 30, 24, 0.62)";
      ctx.lineWidth = isWhiteIbis ? 2.2 : 1.6;
      ctx.beginPath();
      ctx.moveTo(bx - sz, by + flap * sz * 0.48);
      ctx.quadraticCurveTo(bx - sz * 0.4, by - sz * 0.25 - flap * sz * 0.35, bx, by);
      ctx.quadraticCurveTo(bx + sz * 0.4, by - sz * 0.25 - flap * sz * 0.35, bx + sz, by + flap * sz * 0.48);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** Terracotta Water Amphora & Sparkling Parabolic Water Arc onto thirsty sand (Act 3) */
  function drawWaterPour(camera, handX, handY, splashWorld, pourIntensity, t) {
    const splash = project3D(camera, splashWorld.x, splashWorld.y, splashWorld.z);
    if (!splash.visible) return;

    ctx.save();
    const jarAng = lerp(-0.15, 1.05, pourIntensity);
    ctx.save();
    ctx.translate(handX + 8, handY + 2);
    ctx.rotate(jarAng);
    const jScale = clamp(splash.scale * 0.011, 0.5, 1.35);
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
    ctx.fillStyle = "rgba(255, 214, 168, 0.35)";
    ctx.beginPath();
    ctx.ellipse(-6, -2, 5, 13, 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (pourIntensity > 0.05) {
      const mouthX = handX + 18 + Math.sin(jarAng) * 24;
      const mouthY = handY + 4 - Math.cos(jarAng) * 18;
      const midX = lerp(mouthX, splash.x, 0.55);
      const midY = lerp(mouthY, splash.y, 0.24);

      ctx.lineCap = "round";
      ctx.strokeStyle = `rgba(218, 240, 246, ${0.72 * pourIntensity})`;
      ctx.lineWidth = 7.0 * pourIntensity;
      ctx.beginPath();
      ctx.moveTo(mouthX, mouthY);
      ctx.quadraticCurveTo(midX, midY, splash.x, splash.y);
      ctx.stroke();

      ctx.strokeStyle = `rgba(255, 253, 240, ${0.92 * pourIntensity})`;
      ctx.lineWidth = 2.6 * pourIntensity;
      ctx.beginPath();
      ctx.moveTo(mouthX + 1.5, mouthY);
      ctx.quadraticCurveTo(midX + Math.sin(t * 28) * 2.5, midY, splash.x + Math.cos(t * 24) * 3, splash.y);
      ctx.stroke();

      for (let i = 0; i < 12; i++) {
        const phase = (t * 4.5 + i * 0.37) % 1;
        const angle = -Math.PI * (0.18 + (i / 11) * 0.64);
        const spd = 24 + (i % 4) * 14;
        const dx = Math.cos(angle) * spd * phase;
        const dy = Math.sin(angle) * spd * phase + 56 * phase * phase;
        const a = (1 - phase) * pourIntensity;
        ctx.fillStyle = `rgba(242, 250, 255, ${a * 0.88})`;
        ctx.beginPath();
        ctx.arc(splash.x + dx, splash.y + dy, 2.0 + (1 - phase) * 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  /** Braided Hemp Pull-Rope connecting 2D screen anchors */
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
        const sag = (1 - clamp(tension)) * 20;
        const vib = tension > 0.8 ? Math.sin(t * 45 + i * 2) * 1.1 * (tension - 0.8) * 5 : 0;
        const my = (a.y + b.y) * 0.5 + sag + vib;
        ctx.quadraticCurveTo(mx, my, b.x, b.y);
      }
    };

    buildPath();
    ctx.strokeStyle = "#3A2816";
    ctx.lineWidth = thickness + 2.2;
    ctx.stroke();

    buildPath();
    ctx.strokeStyle = "#C5A168";
    ctx.lineWidth = thickness;
    ctx.stroke();

    buildPath();
    ctx.strokeStyle = "rgba(255, 240, 200, 0.45)";
    ctx.lineWidth = Math.max(1, thickness * 0.32);
    ctx.setLineDash([5, 5]);
    ctx.stroke();
    ctx.restore();
  }

  /** Luminous chalk / desert dust puff at a 3D world point */
  function drawDustPuff(camera, wx, wy, wz, age, maxAge = 1.4, spread = 65, color = [245, 232, 204], intensity = 0.55) {
    if (age < 0 || age > maxAge) return;
    const p = project3D(camera, wx, wy, wz);
    if (!p.visible) return;
    const u = age / maxAge;
    const alpha = Math.sin(Math.min(1, u * 4) * Math.PI * 0.5) * (1 - smoothstep(0.15, 1.0, u)) * intensity;
    if (alpha <= 0.01) return;

    ctx.save();
    for (let i = 0; i < 8; i++) {
      const ang = -Math.PI * (0.10 + (i / 7) * 0.80);
      const dist = spread * (0.28 + 0.72 * (i % 3) * 0.35) * Math.pow(u, 0.65);
      const cx = p.x + Math.cos(ang) * dist + u * 24;
      const cy = p.y + Math.sin(ang) * dist * 0.85 - u * 18;
      const rad = (14 + spread * 0.45 * u) * (0.75 + (i % 2) * 0.35);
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

  /** Ultra-soft Gaussian volumetric crepuscular sunbeams (ZERO hard polygon borders!) */
  function drawSunbeams(mood, xStart, yStart, angleRad, count = 3, intensity = 0.16, t = 0) {
    if (intensity <= 0.005) return;
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    for (let i = 0; i < count; i++) {
      const shift = i * 210 + Math.sin(t * 0.32 + i * 1.6) * 22;
      ctx.save();
      ctx.translate(xStart + shift, yStart);
      ctx.rotate(angleRad - Math.PI * 0.5);
      ctx.globalAlpha = intensity * (0.78 + (i % 2) * 0.28);
      ctx.drawImage(textures.beamCanvas, -135, 0, 270, 960);
      ctx.restore();
    }
    ctx.restore();
  }

  function drawAmbientDust(t, mood, density = 1.0, windBoost = 1.0) {
    ctx.save();
    for (let i = 0; i < ambientDust.length; i++) {
      const d = ambientDust[i];
      const px = ((d.x0 + t * d.vx * windBoost) % (WIDTH + 40) + (WIDTH + 40)) % (WIDTH + 40) - 20;
      const py = ((d.y0 + t * d.vy + Math.sin(t * 0.9 + d.phase) * 14) % (HEIGHT + 40) + (HEIGHT + 40)) % (HEIGHT + 40) - 20;
      const a = d.alpha * density * (0.55 + 0.45 * Math.sin(t * 2.1 + d.phase));
      if (a <= 0.02) continue;

      if (windBoost > 1.7 && i % 3 === 0) {
        ctx.strokeStyle = rgbaStr(mood.rimColor, a * 0.52);
        ctx.lineWidth = d.r * 0.65;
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

  /** Flickering amber torches & final golden electrum capstone sheen (Act 6) */
  function drawDuskGlows(camera, t, torchPositions, capstoneWorld, capstoneGlow) {
    ctx.save();
    ctx.globalCompositeOperation = "screen";

    for (const tp of torchPositions) {
      const lit = smoothstep(tp.igniteAt, tp.igniteAt + 1.4, t);
      if (lit <= 0.01) continue;
      const p = project3D(camera, tp.x, tp.y, tp.z);
      if (!p.visible) continue;

      const flicker = 0.84 + 0.16 * Math.sin(t * 11.5 + tp.phase) * Math.cos(t * 6.7 + tp.phase);
      const rad = Math.max(4, Math.min(20, p.scale * 2.0)) * flicker;
      const g = ctx.createRadialGradient(p.x, p.y, 0.5, p.x, p.y, rad);
      g.addColorStop(0, `rgba(255, 224, 146, ${0.95 * lit})`);
      g.addColorStop(0.35, `rgba(255, 148, 56, ${0.52 * lit})`);
      g.addColorStop(1, "rgba(255, 110, 30, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
      ctx.fill();
    }

    if (capstoneGlow > 0.02) {
      const cap = project3D(camera, capstoneWorld.x, capstoneWorld.y, capstoneWorld.z);
      if (cap.visible) {
        const r = Math.max(22, Math.min(68, cap.scale * 7.5));
        const cg = ctx.createRadialGradient(cap.x, cap.y, 2, cap.x, cap.y, r);
        cg.addColorStop(0, `rgba(255, 240, 184, ${0.78 * capstoneGlow})`);
        cg.addColorStop(0.4, `rgba(255, 182, 88, ${0.32 * capstoneGlow})`);
        cg.addColorStop(1, "rgba(255, 140, 50, 0)");
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.arc(cap.x, cap.y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  /** Subtle warm parchment tooth, refined vignette, and clean non-overlapping titles */
  function drawCinematicFinish(t, mood) {
    ctx.save();
    ctx.globalCompositeOperation = "multiply";
    ctx.globalAlpha = 0.05;
    ctx.drawImage(textures.grainCanvas, 0, 0, WIDTH, HEIGHT);

    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    const vig = ctx.createRadialGradient(WIDTH * 0.5, HEIGHT * 0.48, HEIGHT * 0.44, WIDTH * 0.5, HEIGHT * 0.5, WIDTH * 0.74);
    vig.addColorStop(0, "rgba(22, 16, 12, 0)");
    vig.addColorStop(1, "rgba(18, 13, 11, 0.34)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    if (t < 0.42) {
      const fade = 1 - smoothstep(0, 0.42, t);
      ctx.fillStyle = `rgba(26, 20, 18, ${fade * 0.85})`;
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
    }

    // Quiet Opening Title (0.55s -> 4.35s) with crisp legibility
    if (t > 0.55 && t < 4.35) {
      const a = smoothstep(0.55, 1.4, t) * (1 - smoothstep(3.35, 4.35, t));
      ctx.save();
      ctx.globalAlpha = a * 0.96;
      ctx.textAlign = "left";
      ctx.fillStyle = "#FAF0DC";
      ctx.shadowColor = "rgba(16, 12, 10, 0.82)";
      ctx.shadowBlur = 16;
      ctx.font = '600 32px "Cinzel", Georgia, serif';
      ctx.fillText("SATU BATU, SERIBU TANGAN", 64, 92);
      ctx.fillStyle = "rgba(240, 202, 136, 0.90)";
      ctx.fillRect(64, 106, 134 * smoothstep(0.8, 1.8, t), 1.6);
      ctx.restore();
    }

    // Quiet Poetic Closing Title cleanly framed in calm twilight sky well ABOVE the pyramid peak (86.8s -> 92.0s)
    if (t > 86.8) {
      const a = smoothstep(86.8, 88.6, t);
      ctx.save();
      ctx.globalAlpha = a * 0.95;
      ctx.textAlign = "center";
      ctx.fillStyle = "#F7E9CF";
      ctx.shadowColor = "rgba(8, 10, 22, 0.85)";
      ctx.shadowBlur = 18;
      ctx.font = '600 32px "Cinzel", Georgia, serif';
      ctx.fillText("SATU BATU, SERIBU TANGAN", WIDTH * 0.5, 86);
      ctx.fillStyle = "rgba(244, 197, 98, 0.82)";
      const ruleW = 144 * smoothstep(87.2, 89.0, t);
      ctx.fillRect(WIDTH * 0.5 - ruleW * 0.5, 102, ruleW, 1.5);
      ctx.restore();
    }

    ctx.restore();
  }

  /** Draw crisp cinematic burned-in subtitle strictly locked to parsed audio/subtitles.vtt cues */
  function drawSubtitle(t, cues) {
    if (!cues || !cues.length) return;
    let active = null;
    for (let i = 0; i < cues.length; i++) {
      if (t >= cues[i].start && t <= cues[i].end) {
        active = cues[i];
        break;
      }
    }
    if (!active) return;

    const fadeIn = smoothstep(active.start, active.start + 0.12, t);
    const fadeOut = 1 - smoothstep(active.end - 0.12, active.end, t);
    const alpha = clamp(Math.min(fadeIn, fadeOut));
    if (alpha <= 0.01) return;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = '500 23px Georgia, "Times New Roman", serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    const text = active.text;
    const metrics = ctx.measureText(text);
    const padX = 24;
    const boxW = Math.min(WIDTH - 120, metrics.width + padX * 2);
    const boxH = 42;
    const cx = WIDTH * 0.5;
    const cy = HEIGHT - 50;

    // Subtle dark warm umber translucent ribbon for crisp contrast over sand or twilight
    ctx.fillStyle = "rgba(20, 15, 12, 0.56)";
    ctx.beginPath();
    ctx.roundRect(cx - boxW * 0.5, cy - boxH * 0.5, boxW, boxH, 8);
    ctx.fill();

    // Warm ivory subtitle text with soft shadow
    ctx.fillStyle = "#FBF2DF";
    ctx.shadowColor = "rgba(10, 8, 6, 0.85)";
    ctx.shadowBlur = 8;
    ctx.fillText(text, cx, cy + 1);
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
    drawSubtitle,
  };
}
