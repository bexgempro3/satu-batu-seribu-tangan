import * as THREE from "three";

export const WIDTH = 1280;
export const HEIGHT = 720;
export const DUR = 92.0;

/** Deterministic PRNG (Mulberry32) */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(x, lo = 0, hi = 1) {
  return x < lo ? lo : x > hi ? hi : x;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function invLerp(a, b, v) {
  return clamp((v - a) / (b - a), 0, 1);
}

export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function smootherstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
}

export function easeOutCubic(t) {
  const u = 1 - clamp(t);
  return 1 - u * u * u;
}

export function easeInOutCubic(t) {
  const x = clamp(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function easeOutQuart(t) {
  const u = 1 - clamp(t);
  return 1 - u * u * u * u;
}

export function easeInQuad(t) {
  const x = clamp(t);
  return x * x;
}

/** Damped spring impulse starting at t0 (returns 0 before t0) */
export function dampedImpulse(t, t0, freq = 18, decay = 7) {
  const dt = t - t0;
  if (dt <= 0) return 0;
  return Math.sin(dt * freq) * Math.exp(-dt * decay);
}

/** Smooth bell pulse peaking at 1 inside [tStart, tEnd] */
export function bellPulse(t, tStart, tPeak, tEnd) {
  if (t <= tStart || t >= tEnd) return 0;
  if (t <= tPeak) return smoothstep(tStart, tPeak, t);
  return 1 - smoothstep(tPeak, tEnd, t);
}

/**
 * Compute cumulative heavy-heave displacement across discrete pull cycles.
 * Each cycle has anticipation, heave surge (fast break of static friction -> smooth glide), and recovery pause.
 */
export function heaveProgress(t, cycles) {
  let total = 0;
  let strain = 0;
  for (const c of cycles) {
    const { start, peak, end, dist } = c;
    if (t >= end) {
      total += dist;
    } else if (t > start) {
      const u = clamp((t - start) / (end - start));
      // Slow break of static friction, then strong surge, then heavy settle
      const move = Math.pow(smoothstep(0.12, 0.88, u), 1.15);
      total += dist * move;
      strain = Math.max(strain, bellPulse(t, start - 0.15, peak, end + 0.1));
    }
  }
  return { total, strain };
}

/** Scratch vectors for zero-allocation 3D -> 2D projection */
const _projVec = new THREE.Vector3();
const _camForward = new THREE.Vector3();
const _toPoint = new THREE.Vector3();

/**
 * Project a 3D world point (x, y, z) to 2D canvas screen pixels (sx, sy),
 * plus perspective pixel scale (`pxPerMeter`) and visibility flag (`visible`).
 */
export function project3D(camera, x, y, z, out = {}) {
  _projVec.set(x, y, z);
  _toPoint.copy(_projVec).sub(camera.position);
  camera.getWorldDirection(_camForward);
  const depth = _toPoint.dot(_camForward);
  _projVec.project(camera);

  const fovRad = THREE.MathUtils.degToRad(camera.fov);
  const focalPx = (HEIGHT * 0.5) / Math.tan(fovRad * 0.5);
  const pxPerMeter = depth > 0.1 ? focalPx / depth : 0;

  out.x = (_projVec.x * 0.5 + 0.5) * WIDTH;
  out.y = (-_projVec.y * 0.5 + 0.5) * HEIGHT;
  out.depth = depth;
  out.scale = pxPerMeter;
  out.visible = depth > 0.15 && _projVec.z <= 1.02;
  return out;
}

/** Blend two hex colors [r,g,b] into CSS rgba string */
export function rgbaStr(rgb, a = 1) {
  return `rgba(${Math.round(rgb[0])},${Math.round(rgb[1])},${Math.round(rgb[2])},${clamp(a).toFixed(3)})`;
}

export function lerpRGB(a, b, t) {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}
