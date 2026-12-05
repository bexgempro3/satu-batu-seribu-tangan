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

/** Paint authentic dressed white Tura limestone with subtle chisel marks & tactile stone grain */
function paintLimestoneBase(ctx, w, h, seed = 42, isCasing = true) {
  const rand = mulberry32(seed);
  const grad = ctx.createLinearGradient(0, 0, w, h);
  if (isCasing) {
    grad.addColorStop(0, "#F1E6CE");
    grad.addColorStop(0.5, "#E6D6B7");
    grad.addColorStop(1, "#DAC6A0");
  } else {
    grad.addColorStop(0, "#D3BE97");
    grad.addColorStop(0.5, "#C3A97F");
    grad.addColorStop(1, "#B0946A");
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Soft cloudy sedimentary mottling (avoids plywood horizontal stripe look!)
  for (let i = 0; i < 65; i++) {
    const cx = rand() * w;
    const cy = rand() * h;
    const rx = 24 + rand() * 85;
    const ry = 10 + rand() * 32;
    const bright = rand() > 0.5;
    const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, rx);
    g.addColorStop(0, bright ? "rgba(255,248,232,0.11)" : "rgba(105,82,56,0.10)");
    g.addColorStop(1, "rgba(105,82,56,0)");
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Diagonal bronze chisel tool striations
  ctx.lineWidth = 1.3;
  for (let i = 0; i < 420; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const len = 8 + rand() * 20;
    const ang = -0.62 + (rand() - 0.5) * 0.25;
    ctx.strokeStyle = rand() > 0.45 ? "rgba(104,82,56,0.10)" : "rgba(255,250,238,0.11)";
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }

  // Fine limestone fossil pores & mineral flecks
  for (let i = 0; i < 950; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const r = 0.6 + rand() * 1.9;
    ctx.fillStyle = rand() > 0.35 ? "rgba(92,72,48,0.13)" : "rgba(255,252,240,0.15)";
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft edge AO shading for sculptural stone edges
  const edge = Math.round(w * 0.06);
  const shades = [
    [0, 0, 0, edge, 0, 0, w, edge, 0.20],
    [0, h, 0, h - edge, 0, h - edge, w, edge, 0.24],
    [0, 0, edge, 0, 0, 0, edge, h, 0.18],
    [w, 0, w - edge, 0, w - edge, 0, edge, h, 0.20],
  ];
  for (const [x0, y0, x1, y1, rx, ry, rw, rh, alpha] of shades) {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, `rgba(68,52,35,${alpha})`);
    g.addColorStop(1, "rgba(68,52,35,0)");
    ctx.fillStyle = g;
    ctx.fillRect(rx, ry, rw, rh);
  }
}

/** Paint rough fractured Tura limestone quarry rock & chiseled cliff masonry */
function paintQuarryBedrock(ctx, w, h, seed = 303) {
  const rand = mulberry32(seed);
  ctx.fillStyle = "#C7B290";
  ctx.fillRect(0, 0, w, h);

  // Sculptural fractured rock facets (avoids wood-plank banding!)
  for (let i = 0; i < 140; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const rw = 28 + rand() * 96;
    const rh = 14 + rand() * 44;
    const tone = rand();
    ctx.fillStyle =
      tone < 0.33
        ? "rgba(102,82,58,0.16)"
        : tone < 0.66
        ? "rgba(238,220,188,0.15)"
        : "rgba(148,122,90,0.14)";
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + rw, y + (rand() - 0.5) * 10);
    ctx.lineTo(x + rw * 0.92, y + rh);
    ctx.lineTo(x - rw * 0.08, y + rh * 0.9);
    ctx.closePath();
    ctx.fill();
  }

  // Subtle geological bedding fissures & vertical pick-chisel troughs
  for (let i = 0; i < 18; i++) {
    const y = (i / 18) * h + (rand() - 0.5) * 16;
    ctx.strokeStyle = "rgba(74,56,38,0.22)";
    ctx.lineWidth = 1.5 + rand() * 2.0;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(w * 0.33, y + (rand() - 0.5) * 18, w * 0.66, y + (rand() - 0.5) * 18, w, y);
    ctx.stroke();
  }

  // Vertical quarry pick marks
  for (let i = 0; i < 260; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const len = 14 + rand() * 34;
    ctx.strokeStyle = rand() > 0.5 ? "rgba(78,60,42,0.14)" : "rgba(248,236,210,0.12)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rand() - 0.5) * 5, y + len);
    ctx.stroke();
  }
}

/** Paint ancient packed-earth / sun-baked mudbrick ramp embankment (non-streaky organic earthen texture) */
function paintPackedEarth(ctx, w, h, seed = 355) {
  const rand = mulberry32(seed);
  ctx.fillStyle = "#BC9362";
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < 180; i++) {
    const cx = rand() * w;
    const cy = rand() * h;
    const r = 16 + rand() * 58;
    const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, r);
    g.addColorStop(0, rand() > 0.5 ? "rgba(232,196,144,0.14)" : "rgba(110,74,38,0.15)");
    g.addColorStop(1, "rgba(110,74,38,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Subtle mudbrick courses & straw flecks
  for (let i = 0; i < 2000; i++) {
    ctx.fillStyle = rand() > 0.5 ? "rgba(95,62,32,0.14)" : "rgba(244,218,172,0.16)";
    ctx.fillRect(rand() * w, rand() * h, 3, 2);
  }
}

/** Paint the ancient Egyptian Red-Ochre Quarry Gang Mark progressively onto hero +X face */
export function drawRedOchreMark(ctx, w, h, progress) {
  const p = clamp(progress);
  if (p <= 0.001) return;

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  const cx = w * 0.50;
  const cy = h * 0.46;
  const rad = w * 0.175;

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

    ctx.strokeStyle = `rgba(176, 62, 36, ${alpha * 0.22})`;
    ctx.lineWidth = widthPx * 1.45;
    ctx.beginPath();
    drawFn(-1.0, 1.0);
    ctx.stroke();
  };

  // Stroke 1: Solar disc ring + center dot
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

  // Stroke 2: Horizontal registration bar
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

  // Stroke 3: Three ancient Egyptian vertical tally marks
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

export function createTextures() {
  // 1. Dressed white Tura limestone
  const limeCanvas = makeCanvas(512, 512);
  paintLimestoneBase(limeCanvas.getContext("2d"), 512, 512, 101, true);
  const limestoneMap = finalizeTexture(limeCanvas);

  // 2. Hero +X face (cached limestone + progressive red-ochre quarry mark)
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

  // 3. Fractured natural quarry bedrock
  const quarryCanvas = makeCanvas(512, 512);
  paintQuarryBedrock(quarryCanvas.getContext("2d"), 512, 512, 303);
  const quarryMap = finalizeTexture(quarryCanvas, { repeatX: 1.5, repeatY: 1.5 });

  // 4. Packed earth & sun-baked mudbrick ramp embankment
  const earthCanvas = makeCanvas(512, 512);
  paintPackedEarth(earthCanvas.getContext("2d"), 512, 512, 355);
  const earthMap = finalizeTexture(earthCanvas, { repeatX: 0.08, repeatY: 0.08 });

  // 5. Pyramid outer gleaming Tura limestone courses (Act 6)
  const courseCanvas = makeCanvas(1024, 1024);
  {
    const ctx = courseCanvas.getContext("2d");
    const rand = mulberry32(404);
    ctx.fillStyle = "#E6D6B7";
    ctx.fillRect(0, 0, 1024, 1024);
    const rows = 48;
    const rowH = 1024 / rows;
    for (let r = 0; r < rows; r++) {
      const y = r * rowH;
      const cols = 18 + Math.floor(rand() * 4);
      const colW = 1024 / cols;
      const shift = (r % 2) * (colW * 0.5);
      for (let c = -1; c <= cols; c++) {
        const x = c * colW + shift;
        const delta = Math.round((rand() - 0.5) * 16);
        const R = clamp(232 + delta, 195, 248);
        const G = clamp(217 + delta, 180, 236);
        const B = clamp(188 + delta, 152, 208);
        ctx.fillStyle = `rgb(${R},${G},${B})`;
        ctx.fillRect(x, y, colW - 1, rowH - 1);
      }
      ctx.fillStyle = "rgba(88, 68, 45, 0.22)";
      ctx.fillRect(0, y, 1024, 1.5);
      ctx.fillStyle = "rgba(255, 248, 232, 0.16)";
      ctx.fillRect(0, y + 1.5, 1024, 1.1);
    }
    for (let i = 0; i < 2400; i++) {
      ctx.fillStyle = rand() > 0.5 ? "rgba(92,70,45,0.07)" : "rgba(255,250,238,0.08)";
      ctx.fillRect(rand() * 1024, rand() * 1024, 3, 2);
    }
  }
  const pyramidCourseMap = finalizeTexture(courseCanvas, { repeatX: 2.5, repeatY: 2.5 });

  // 6. Desert sand texture (warm wind-rippled ochre sand)
  const sandCanvas = makeCanvas(512, 512);
  {
    const ctx = sandCanvas.getContext("2d");
    const rand = mulberry32(505);
    ctx.fillStyle = "#D8B37C";
    ctx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 7) {
      const wave = Math.sin((y / 512) * Math.PI * 18);
      ctx.fillStyle = wave > 0 ? "rgba(255,232,190,0.14)" : "rgba(136,92,48,0.12)";
      ctx.fillRect(0, y, 512, 3.5);
    }
    for (let i = 0; i < 3000; i++) {
      ctx.fillStyle = rand() > 0.5 ? "rgba(112,74,36,0.15)" : "rgba(255,238,200,0.15)";
      ctx.fillRect(rand() * 512, rand() * 512, 2, 2);
    }
  }
  const sandMap = finalizeTexture(sandCanvas, { repeatX: 8, repeatY: 8 });

  // 7. Dynamic Ramp Sand Texture (Act 3): dry rippled ochre sand + bold wet dark slick + twin runner ruts
  const rampBaseCanvas = makeCanvas(512, 512);
  rampBaseCanvas.getContext("2d").drawImage(sandCanvas, 0, 0);
  const rampCanvas = makeCanvas(512, 512);
  const rampCtx = rampCanvas.getContext("2d");
  rampCtx.drawImage(rampBaseCanvas, 0, 0);
  const rampMap = finalizeTexture(rampCanvas, { repeatX: 1, repeatY: 1 });
  rampMap.wrapS = THREE.ClampToEdgeWrapping;
  rampMap.wrapT = THREE.ClampToEdgeWrapping;

  let lastRampKey = "";
  function updateRampSand(wetMinU, wetMaxU, trackEndU, puddleGlow = 0) {
    const key = `${Math.round(wetMinU * 200)}_${Math.round(wetMaxU * 200)}_${Math.round(trackEndU * 200)}_${Math.round(puddleGlow * 20)}`;
    if (key === lastRampKey) return;
    lastRampKey = key;

    rampCtx.clearRect(0, 0, 512, 512);
    rampCtx.drawImage(rampBaseCanvas, 0, 0);

    // Rich darkened wetted-sand slick along the sledge path!
    if (wetMaxU > wetMinU + 0.005) {
      const x0 = wetMinU * 512;
      const x1 = wetMaxU * 512;
      const grad = rampCtx.createLinearGradient(x0, 256, x1, 256);
      grad.addColorStop(0, "rgba(78, 48, 22, 0.72)");
      grad.addColorStop(0.78, "rgba(66, 38, 16, 0.80)");
      grad.addColorStop(1, "rgba(88, 56, 28, 0.14)");
      rampCtx.fillStyle = grad;
      rampCtx.beginPath();
      rampCtx.roundRect(x0, 186, Math.max(6, x1 - x0), 140, 32);
      rampCtx.fill();

      // Glinting wet surface sheen right where water splashes!
      if (puddleGlow > 0.02) {
        rampCtx.fillStyle = `rgba(218, 234, 240, ${0.32 * puddleGlow})`;
        rampCtx.beginPath();
        rampCtx.ellipse(x1 - 24, 256, 34, 26, 0, 0, Math.PI * 2);
        rampCtx.fill();
      }
    }

    // Twin sunken sledge runner grooves + sunlit displaced sand ridges
    if (trackEndU > 0.02) {
      const xEnd = trackEndU * 512;
      for (const yTrack of [214, 298]) {
        rampCtx.fillStyle = "rgba(54, 34, 18, 0.74)";
        rampCtx.fillRect(0, yTrack - 8, xEnd, 16);
        rampCtx.fillStyle = "rgba(248, 222, 174, 0.44)";
        rampCtx.fillRect(0, yTrack - 12, xEnd, 4);
        rampCtx.fillRect(0, yTrack + 8, xEnd, 4);
      }
    }
    rampMap.needsUpdate = true;
  }

  // 8. Weathered Cedar / Acacia Timber
  const woodCanvas = makeCanvas(512, 256);
  {
    const ctx = woodCanvas.getContext("2d");
    const rand = mulberry32(606);
    ctx.fillStyle = "#7D5231";
    ctx.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 160; i++) {
      const y = rand() * 256;
      ctx.fillStyle = rand() > 0.45 ? "rgba(44,24,12,0.28)" : "rgba(176,126,78,0.18)";
      ctx.fillRect(0, y, 512, 1 + rand() * 4);
    }
    ctx.fillStyle = "rgba(32,16,8,0.42)";
    for (let p = 64; p < 256; p += 64) ctx.fillRect(0, p, 512, 2);
  }
  const woodMap = finalizeTexture(woodCanvas, { repeatX: 2, repeatY: 1 });

  // 9. Static warm parchment tooth overlay
  const grainCanvas = makeCanvas(320, 180);
  {
    const ctx = grainCanvas.getContext("2d");
    const rand = mulberry32(707);
    const img = ctx.createImageData(320, 180);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = 116 + Math.floor((rand() - 0.5) * 42);
      img.data[i] = v + 8;
      img.data[i + 1] = v + 2;
      img.data[i + 2] = v - 6;
      img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }

  // 10. Pre-baked ultra-soft radial Gaussian light beam sprite (zero hard edges!)
  const beamCanvas = makeCanvas(128, 256);
  {
    const ctx = beamCanvas.getContext("2d");
    for (let y = 0; y < 256; y++) {
      const v = y / 255;
      const fadeV = Math.sin(Math.min(1, v * 3.5) * Math.PI * 0.5) * Math.pow(1 - v, 1.35);
      const halfW = 14 + v * 46;
      const g = ctx.createLinearGradient(64 - halfW, y, 64 + halfW, y);
      g.addColorStop(0, "rgba(255, 224, 174, 0)");
      g.addColorStop(0.5, `rgba(255, 224, 174, ${(fadeV * 0.65).toFixed(4)})`);
      g.addColorStop(1, "rgba(255, 224, 174, 0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, y, 128, 1);
    }
  }

  return {
    limestoneMap,
    heroMarkMap,
    updateHeroMark,
    quarryMap,
    earthMap,
    pyramidCourseMap,
    sandMap,
    rampMap,
    updateRampSand,
    woodMap,
    grainCanvas,
    beamCanvas,
  };
}
