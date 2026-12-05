import * as THREE from "three";
import { mulberry32, clamp } from "./utils.js";

function makeCanvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

function finalizeTexture(canvas, { repeatX = 1, repeatY = 1, srgb = true } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Paint authentic fine white Tura limestone texture with hand-chisel striations,
 * subtle mineral speckles, beveled dark border weathering, and warm painterly tooth.
 */
function paintLimestoneBase(ctx, w, h, seed = 42, isCasing = true) {
  const rand = mulberry32(seed);
  // Warm cream-ivory limestone base gradient
  const grad = ctx.createLinearGradient(0, 0, w, h);
  if (isCasing) {
    grad.addColorStop(0, "#F1E6CE");
    grad.addColorStop(0.5, "#E5D5B5");
    grad.addColorStop(1, "#D8C49E");
  } else {
    grad.addColorStop(0, "#D9C39D");
    grad.addColorStop(0.5, "#C8AE84");
    grad.addColorStop(1, "#B6996E");
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle horizontal sedimentary strata bands
  for (let i = 0; i < 28; i++) {
    const y = rand() * h;
    const bh = 6 + rand() * 24;
    const bright = rand() > 0.5;
    ctx.fillStyle = bright ? "rgba(255,248,232,0.09)" : "rgba(116,92,62,0.08)";
    ctx.fillRect(0, y, w, bh);
  }

  // Diagonal bronze chisel tool marks across dressed stone face
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 420; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const len = 10 + rand() * 26;
    const ang = -0.58 + (rand() - 0.5) * 0.22;
    ctx.strokeStyle = rand() > 0.45 ? "rgba(110,88,60,0.11)" : "rgba(255,250,238,0.12)";
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }

  // Fine limestone fossil pores & mineral flecks
  for (let i = 0; i < 900; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const r = 0.6 + rand() * 2.1;
    ctx.fillStyle = rand() > 0.35 ? "rgba(95,74,48,0.14)" : "rgba(255,252,240,0.16)";
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle edge AO darkening so beveled stone borders feel sculptural
  const edge = Math.round(w * 0.06);
  const topG = ctx.createLinearGradient(0, 0, 0, edge);
  topG.addColorStop(0, "rgba(68,52,35,0.22)");
  topG.addColorStop(1, "rgba(68,52,35,0)");
  ctx.fillStyle = topG;
  ctx.fillRect(0, 0, w, edge);

  const botG = ctx.createLinearGradient(0, h - edge, 0, h);
  botG.addColorStop(0, "rgba(68,52,35,0)");
  botG.addColorStop(1, "rgba(68,52,35,0.26)");
  ctx.fillStyle = botG;
  ctx.fillRect(0, h - edge, w, edge);

  const leftG = ctx.createLinearGradient(0, 0, edge, 0);
  leftG.addColorStop(0, "rgba(68,52,35,0.20)");
  leftG.addColorStop(1, "rgba(68,52,35,0)");
  ctx.fillStyle = leftG;
  ctx.fillRect(0, 0, edge, h);

  const rightG = ctx.createLinearGradient(w - edge, 0, w, 0);
  rightG.addColorStop(0, "rgba(68,52,35,0)");
  rightG.addColorStop(1, "rgba(68,52,35,0.22)");
  ctx.fillStyle = rightG;
  ctx.fillRect(w - edge, 0, edge, h);
}

/**
 * Paint the ancient Egyptian Red-Ochre Quarry Gang Mark progressively (`progress` in [0, 1])
 * onto the hero block's leading (+X) face canvas:
 *   0.00 -> 0.45: Hand-brushed solar disc / horizon arc (Ra gang emblem)
 *   0.45 -> 0.72: Sweeping horizontal registration line underneath
 *   0.72 -> 1.00: Three crisp vertical tally strokes (course / gang count)
 */
export function drawRedOchreMark(ctx, w, h, progress) {
  const p = clamp(progress);
  if (p <= 0.001) return;

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  const cx = w * 0.50;
  const cy = h * 0.46;
  const rad = w * 0.175;

  // Helper to paint dry-brush iron-oxide pigment with organic bristle texture
  const brushPath = (drawFn, widthPx, alpha = 0.88) => {
    ctx.strokeStyle = `rgba(154, 44, 26, ${alpha})`;
    ctx.lineWidth = widthPx;
    ctx.beginPath();
    drawFn(0, 0);
    ctx.stroke();

    ctx.strokeStyle = `rgba(112, 26, 14, ${alpha * 0.55})`;
    ctx.lineWidth = widthPx * 0.52;
    ctx.beginPath();
    drawFn(2.2, 2.0);
    ctx.stroke();

    // Soft pigment soak halo into porous limestone
    ctx.strokeStyle = `rgba(176, 62, 36, ${alpha * 0.22})`;
    ctx.lineWidth = widthPx * 1.45;
    ctx.beginPath();
    drawFn(-1.0, 1.0);
    ctx.stroke();
  };

  // Stroke 1: Open solar ring + inner center dot (0.0 -> 0.45)
  const s1 = clamp(p / 0.45);
  if (s1 > 0) {
    const startAng = -Math.PI * 0.82;
    const sweep = Math.PI * 1.88 * s1;
    brushPath(
      (ox, oy) => {
        ctx.arc(cx + ox, cy - h * 0.04 + oy, rad, startAng, startAng + sweep);
      },
      w * 0.042
    );
    if (s1 > 0.75) {
      const dotA = clamp((s1 - 0.75) / 0.25);
      ctx.fillStyle = `rgba(148, 39, 23, ${0.88 * dotA})`;
      ctx.beginPath();
      ctx.arc(cx, cy - h * 0.04, w * 0.036 * dotA, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Stroke 2: Bold horizontal horizon bar below ring (0.45 -> 0.72)
  const s2 = clamp((p - 0.45) / 0.27);
  if (s2 > 0) {
    const x0 = cx - rad * 1.35;
    const x1 = x0 + rad * 2.7 * s2;
    const yBar = cy + rad * 1.12;
    brushPath(
      (ox, oy) => {
        ctx.moveTo(x0 + ox, yBar + oy);
        ctx.quadraticCurveTo(cx + ox, yBar + 6 + oy, x1 + ox, yBar - 3 + oy);
      },
      w * 0.038
    );
  }

  // Stroke 3: Three vertical ancient Egyptian tally strokes (0.72 -> 1.0)
  const s3 = clamp((p - 0.72) / 0.28);
  if (s3 > 0) {
    const yTop = cy + rad * 1.42;
    const len = h * 0.135;
    for (let i = 0; i < 3; i++) {
      const k = clamp((s3 - i * 0.28) / 0.42);
      if (k <= 0) continue;
      const x = cx + (i - 1) * (rad * 0.56);
      brushPath(
        (ox, oy) => {
          ctx.moveTo(x + ox, yTop + oy);
          ctx.lineTo(x - 3 + ox, yTop + len * k + oy);
        },
        w * 0.032
      );
    }
  }

  ctx.restore();
}

/** Generate all procedural textures once at init */
export function createTextures() {
  // 1. Clean white Tura limestone (casing & hero side faces)
  const limeCanvas = makeCanvas(512, 512);
  paintLimestoneBase(limeCanvas.getContext("2d"), 512, 512, 101, true);
  const limestoneMap = finalizeTexture(limeCanvas);

  // 2. Hero +X face (cached base + dynamic red-ochre canvas updated cleanly only when markProgress changes)
  const heroBaseCanvas = makeCanvas(512, 512);
  paintLimestoneBase(heroBaseCanvas.getContext("2d"), 512, 512, 202, true);
  const heroMarkCanvas = makeCanvas(512, 512);
  const heroMarkCtx = heroMarkCanvas.getContext("2d");
  heroMarkCtx.drawImage(heroBaseCanvas, 0, 0);
  const heroMarkMap = finalizeTexture(heroMarkCanvas, { repeatX: 1, repeatY: 1, srgb: true });
  heroMarkMap.wrapS = THREE.ClampToEdgeWrapping;
  heroMarkMap.wrapT = THREE.ClampToEdgeWrapping;

  let lastMarkProgress = -1;
  function updateHeroMark(progress) {
    const q = Math.round(clamp(progress) * 200) / 200;
    if (q === lastMarkProgress) return;
    lastMarkProgress = q;
    heroMarkCtx.clearRect(0, 0, 512, 512);
    heroMarkCtx.drawImage(heroBaseCanvas, 0, 0);
    drawRedOchreMark(heroMarkCtx, 512, 512, q);
    heroMarkMap.needsUpdate = true;
  }

  // 3. Rough quarry & core limestone (warmer tan sandstone strata)
  const quarryCanvas = makeCanvas(512, 512);
  paintLimestoneBase(quarryCanvas.getContext("2d"), 512, 512, 303, false);
  {
    const ctx = quarryCanvas.getContext("2d");
    const rand = mulberry32(304);
    for (let i = 0; i < 40; i++) {
      const y = rand() * 512;
      ctx.fillStyle = rand() > 0.5 ? "rgba(74,52,32,0.20)" : "rgba(235,205,158,0.14)";
      ctx.fillRect(0, y, 512, 3 + rand() * 9);
    }
  }
  const quarryMap = finalizeTexture(quarryCanvas, { repeatX: 2, repeatY: 2 });

  // 4. Pyramid outer casing course texture (for the monumental Act 6 smooth/coursed face)
  const courseCanvas = makeCanvas(1024, 1024);
  {
    const ctx = courseCanvas.getContext("2d");
    const rand = mulberry32(404);
    ctx.fillStyle = "#E6D6B7";
    ctx.fillRect(0, 0, 1024, 1024);
    const rows = 44;
    const rowH = 1024 / rows;
    for (let r = 0; r < rows; r++) {
      const y = r * rowH;
      const cols = 16 + Math.floor(rand() * 5);
      const colW = 1024 / cols;
      const shift = (r % 2) * (colW * 0.5);
      for (let c = -1; c <= cols; c++) {
        const x = c * colW + shift;
        const delta = Math.round((rand() - 0.5) * 18);
        const R = clamp(232 + delta, 190, 248);
        const G = clamp(216 + delta, 175, 234);
        const B = clamp(185 + delta, 148, 206);
        ctx.fillStyle = `rgb(${R},${G},${B})`;
        ctx.fillRect(x, y, colW - 1, rowH - 1);
      }
      // Subtle horizontal course shadow seam
      ctx.fillStyle = "rgba(88, 68, 45, 0.24)";
      ctx.fillRect(0, y, 1024, 1.6);
      ctx.fillStyle = "rgba(255, 248, 232, 0.18)";
      ctx.fillRect(0, y + 1.6, 1024, 1.2);
    }
    // Fine weathered limestone grain
    for (let i = 0; i < 2400; i++) {
      ctx.fillStyle = rand() > 0.5 ? "rgba(92,70,45,0.08)" : "rgba(255,250,238,0.08)";
      ctx.fillRect(rand() * 1024, rand() * 1024, 3, 2);
    }
  }
  const pyramidCourseMap = finalizeTexture(courseCanvas, { repeatX: 2.5, repeatY: 2.5 });

  // 5. Desert sand texture (wind ripples & warm ochre grains)
  const sandCanvas = makeCanvas(512, 512);
  {
    const ctx = sandCanvas.getContext("2d");
    const rand = mulberry32(505);
    ctx.fillStyle = "#D8B27A";
    ctx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 6) {
      const wave = Math.sin((y / 512) * Math.PI * 22);
      ctx.fillStyle = wave > 0 ? "rgba(255,232,188,0.16)" : "rgba(132,88,44,0.14)";
      ctx.fillRect(0, y, 512, 3);
    }
    for (let i = 0; i < 3200; i++) {
      const x = rand() * 512;
      const y = rand() * 512;
      ctx.fillStyle = rand() > 0.5 ? "rgba(110,72,34,0.16)" : "rgba(255,238,200,0.16)";
      ctx.fillRect(x, y, 2, 2);
    }
  }
  const sandMap = finalizeTexture(sandCanvas, { repeatX: 8, repeatY: 8 });

  // 6. Dynamic Ramp Sand Texture (Act 3): dry rippled ochre sand + wet dark slick + twin runner ruts
  const rampBaseCanvas = makeCanvas(512, 512);
  {
    const ctx = rampBaseCanvas.getContext("2d");
    ctx.drawImage(sandCanvas, 0, 0);
  }
  const rampCanvas = makeCanvas(512, 512);
  const rampCtx = rampCanvas.getContext("2d");
  rampCtx.drawImage(rampBaseCanvas, 0, 0);
  const rampMap = finalizeTexture(rampCanvas, { repeatX: 1, repeatY: 1 });
  rampMap.wrapS = THREE.ClampToEdgeWrapping;
  rampMap.wrapT = THREE.ClampToEdgeWrapping;

  let lastRampKey = "";
  /**
   * Update Act 3 ramp sand wetness & sledge tracks deterministically.
   * wetFrontU, sledgeFrontU are normalized [0..1] along ramp length (X direction).
   */
  function updateRampSand(wetMinU, wetMaxU, trackEndU, puddleGlow = 0) {
    const key = `${Math.round(wetMinU * 200)}_${Math.round(wetMaxU * 200)}_${Math.round(trackEndU * 200)}_${Math.round(puddleGlow * 20)}`;
    if (key === lastRampKey) return;
    lastRampKey = key;

    rampCtx.clearRect(0, 0, 512, 512);
    rampCtx.drawImage(rampBaseCanvas, 0, 0);

    // Darkened wetted sand zone centered along ramp centerline (V = 0.5)
    if (wetMaxU > wetMinU + 0.005) {
      const x0 = wetMinU * 512;
      const x1 = wetMaxU * 512;
      const grad = rampCtx.createLinearGradient(x0, 256, x1, 256);
      grad.addColorStop(0, "rgba(86, 56, 30, 0.58)");
      grad.addColorStop(0.75, "rgba(74, 46, 24, 0.68)");
      grad.addColorStop(1, "rgba(92, 62, 34, 0.12)");
      rampCtx.fillStyle = grad;
      rampCtx.beginPath();
      rampCtx.roundRect(x0, 200, Math.max(4, x1 - x0), 112, 26);
      rampCtx.fill();

      // Subtle specular wet sheen where water just splashed
      if (puddleGlow > 0.02) {
        rampCtx.fillStyle = `rgba(210, 224, 232, ${0.22 * puddleGlow})`;
        rampCtx.beginPath();
        rampCtx.ellipse(x1 - 24, 256, 26, 22, 0, 0, Math.PI * 2);
        rampCtx.fill();
      }
    }

    // Twin sunken wooden sledge runner tracks trailing from start up to sledge rear/center
    if (trackEndU > 0.02) {
      const xEnd = trackEndU * 512;
      for (const yTrack of [222, 290]) {
        rampCtx.fillStyle = "rgba(62, 40, 22, 0.62)";
        rampCtx.fillRect(0, yTrack - 7, xEnd, 14);
        // Sunlit raised sand berms on track outer edges
        rampCtx.fillStyle = "rgba(244, 214, 162, 0.38)";
        rampCtx.fillRect(0, yTrack - 10, xEnd, 3);
        rampCtx.fillRect(0, yTrack + 7, xEnd, 3);
      }
    }

    rampMap.needsUpdate = true;
  }

  // 7. Weathered Cedar / Acacia Timber
  const woodCanvas = makeCanvas(512, 256);
  {
    const ctx = woodCanvas.getContext("2d");
    const rand = mulberry32(606);
    ctx.fillStyle = "#7D5231";
    ctx.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 160; i++) {
      const y = rand() * 256;
      const h = 1 + rand() * 4;
      ctx.fillStyle = rand() > 0.45 ? "rgba(44,24,12,0.28)" : "rgba(176,126,78,0.18)";
      ctx.fillRect(0, y, 512, h);
    }
    // Plank seam lines
    ctx.fillStyle = "rgba(32,16,8,0.45)";
    for (let p = 64; p < 256; p += 64) {
      ctx.fillRect(0, p, 512, 2);
    }
  }
  const woodMap = finalizeTexture(woodCanvas, { repeatX: 2, repeatY: 1 });

  // 8. Static warm painterly parchment tooth overlay (used on Canvas 2D at very low opacity)
  const grainCanvas = makeCanvas(320, 180);
  {
    const ctx = grainCanvas.getContext("2d");
    const rand = mulberry32(707);
    const img = ctx.createImageData(320, 180);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = 112 + Math.floor((rand() - 0.5) * 46);
      img.data[i] = v + 8;
      img.data[i + 1] = v + 2;
      img.data[i + 2] = v - 6;
      img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }

  return {
    limestoneMap,
    heroMarkMap,
    updateHeroMark,
    quarryMap,
    pyramidCourseMap,
    sandMap,
    rampMap,
    updateRampSand,
    woodMap,
    grainCanvas,
  };
}
