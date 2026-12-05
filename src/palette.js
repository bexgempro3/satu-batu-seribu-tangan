import * as THREE from "three";
import { clamp, lerp } from "./utils.js";

/**
 * Refined cinematic color script across 1 symbolic day of ancient Egypt.
 * Natural warm-to-cool contrast with painterly restraint (never oversaturated neon orange).
 */
export const PALETTE = {
  limestoneLight: "#EFE4CC",
  limestoneMid: "#D8C5A0",
  limestoneShadow: "#8E7B62",
  redOchre: "#9B2F1D",
  redOchreDark: "#6E1D11",
  sandDry: "#D9B37C",
  sandWet: "#6B4C2C",
  cedarWood: "#7B4F2E",
  acaciaDark: "#4B2E1A",
  linenLight: "#F1E7D2",
  linenShade: "#B39F82",
  skinWarm: "#8B5334",
  skinMid: "#724026",
  skinShadow: "#4A2717",
  skinRim: "#F6C282",
  inkUmber: "#241812",
  electrumGold: "#F5CA66",
};

const MOODS = [
  // 0: Cool Dawn Quarry (t = 0..11.5)
  {
    zenith: new THREE.Color("#243A59"),
    midSky: new THREE.Color("#697B94"),
    horizon: new THREE.Color("#E8B48A"),
    sunColor: new THREE.Color("#FFD7A8"),
    sunIntensity: 2.45,
    sunDir: new THREE.Vector3(0.74, 0.36, 0.56).normalize(),
    hemiSky: new THREE.Color("#88A4C8"),
    hemiGround: new THREE.Color("#6A533F"),
    hemiIntensity: 0.76,
    fogColor: new THREE.Color("#C7A58C"),
    fogDensity: 0.011,
    starAlpha: 0.0,
    rimColor: [255, 212, 160],
    shadowTint: [40, 48, 66],
    exposure: 1.06,
  },
  // 1: Bright Morning Nile (t = 11.5..23.5)
  {
    zenith: new THREE.Color("#3672A1"),
    midSky: new THREE.Color("#85B5CE"),
    horizon: new THREE.Color("#F3DEC2"),
    sunColor: new THREE.Color("#FFF2D2"),
    sunIntensity: 2.85,
    sunDir: new THREE.Vector3(0.55, 0.52, 0.65).normalize(),
    hemiSky: new THREE.Color("#A8CFE5"),
    hemiGround: new THREE.Color("#7B7359"),
    hemiIntensity: 0.90,
    fogColor: new THREE.Color("#E4D4BA"),
    fogDensity: 0.0058,
    starAlpha: 0.0,
    rimColor: [255, 238, 196],
    shadowTint: [40, 58, 70],
    exposure: 1.10,
  },
  // 2: Blazing Midday Ramp (t = 23.5..37.5)
  {
    zenith: new THREE.Color("#4B7DA6"),
    midSky: new THREE.Color("#AEC3CE"),
    horizon: new THREE.Color("#F1D8AC"),
    sunColor: new THREE.Color("#FFF4D8"),
    sunIntensity: 3.15,
    sunDir: new THREE.Vector3(0.28, 0.80, 0.52).normalize(),
    hemiSky: new THREE.Color("#D4DFE2"),
    hemiGround: new THREE.Color("#B98B56"),
    hemiIntensity: 0.92,
    fogColor: new THREE.Color("#E6CFA8"),
    fogDensity: 0.0068,
    starAlpha: 0.0,
    rimColor: [255, 240, 200],
    shadowTint: [72, 52, 34],
    exposure: 1.08,
  },
  // 3: Warming Afternoon Pyramid (t = 37.5..48.5)
  {
    zenith: new THREE.Color("#2D5682"),
    midSky: new THREE.Color("#8D95A2"),
    horizon: new THREE.Color("#E9B27A"),
    sunColor: new THREE.Color("#FFD292"),
    sunIntensity: 3.05,
    sunDir: new THREE.Vector3(-0.55, 0.44, 0.70).normalize(),
    hemiSky: new THREE.Color("#A6B4C8"),
    hemiGround: new THREE.Color("#9B6E42"),
    hemiIntensity: 0.82,
    fogColor: new THREE.Color("#DCB082"),
    fogDensity: 0.0038,
    starAlpha: 0.0,
    rimColor: [255, 208, 140],
    shadowTint: [60, 46, 44],
    exposure: 1.08,
  },
  // 4: Golden Late Afternoon Terrace (t = 48.5..59.0)
  {
    zenith: new THREE.Color("#263F6B"),
    midSky: new THREE.Color("#847586"),
    horizon: new THREE.Color("#E89F62"),
    sunColor: new THREE.Color("#FFBA72"),
    sunIntensity: 3.10,
    sunDir: new THREE.Vector3(-0.74, 0.28, 0.61).normalize(),
    hemiSky: new THREE.Color("#8E88AC"),
    hemiGround: new THREE.Color("#8A5938"),
    hemiIntensity: 0.76,
    fogColor: new THREE.Color("#D69B6C"),
    fogDensity: 0.0044,
    starAlpha: 0.02,
    rimColor: [255, 192, 110],
    shadowTint: [48, 38, 52],
    exposure: 1.08,
  },
  // 5: Velvety Dusk Twilight Reveal (t = 59.0..72.0 end)
  {
    zenith: new THREE.Color("#0B142C"),
    midSky: new THREE.Color("#2C264A"),
    horizon: new THREE.Color("#B86245"),
    sunColor: new THREE.Color("#FF924A"),
    sunIntensity: 2.35,
    sunDir: new THREE.Vector3(-0.90, 0.14, 0.41).normalize(),
    hemiSky: new THREE.Color("#484878"),
    hemiGround: new THREE.Color("#362624"),
    hemiIntensity: 0.56,
    fogColor: new THREE.Color("#6B464E"),
    fogDensity: 0.0020,
    starAlpha: 0.96,
    rimColor: [255, 162, 92],
    shadowTint: [22, 20, 38],
    exposure: 1.06,
  },
];

const _out = {
  zenith: new THREE.Color(),
  midSky: new THREE.Color(),
  horizon: new THREE.Color(),
  sunColor: new THREE.Color(),
  sunIntensity: 2.5,
  sunDir: new THREE.Vector3(),
  hemiSky: new THREE.Color(),
  hemiGround: new THREE.Color(),
  hemiIntensity: 0.8,
  fogColor: new THREE.Color(),
  fogDensity: 0.005,
  starAlpha: 0,
  rimColor: [255, 210, 150],
  shadowTint: [50, 45, 55],
  exposure: 1.08,
};

function blendMoods(a, b, k) {
  const t = clamp(k);
  _out.zenith.copy(a.zenith).lerp(b.zenith, t);
  _out.midSky.copy(a.midSky).lerp(b.midSky, t);
  _out.horizon.copy(a.horizon).lerp(b.horizon, t);
  _out.sunColor.copy(a.sunColor).lerp(b.sunColor, t);
  _out.sunIntensity = lerp(a.sunIntensity, b.sunIntensity, t);
  _out.sunDir.copy(a.sunDir).lerp(b.sunDir, t).normalize();
  _out.hemiSky.copy(a.hemiSky).lerp(b.hemiSky, t);
  _out.hemiGround.copy(a.hemiGround).lerp(b.hemiGround, t);
  _out.hemiIntensity = lerp(a.hemiIntensity, b.hemiIntensity, t);
  _out.fogColor.copy(a.fogColor).lerp(b.fogColor, t);
  _out.fogDensity = lerp(a.fogDensity, b.fogDensity, t);
  _out.starAlpha = lerp(a.starAlpha, b.starAlpha, t);
  _out.exposure = lerp(a.exposure, b.exposure, t);
  for (let i = 0; i < 3; i++) {
    _out.rimColor[i] = lerp(a.rimColor[i], b.rimColor[i], t);
    _out.shadowTint[i] = lerp(a.shadowTint[i], b.shadowTint[i], t);
  }
  return _out;
}

export function getMoodAt(t) {
  if (t < 17.6) return blendMoods(MOODS[0], MOODS[1], clamp(t / 17.6) * 0.18);
  if (t < 30.2) return blendMoods(MOODS[1], MOODS[2], clamp((t - 17.6) / 12.6) * 0.16);
  if (t < 45.4) return blendMoods(MOODS[2], MOODS[3], clamp((t - 30.2) / 15.2) * 0.16);
  if (t < 59.1) return blendMoods(MOODS[3], MOODS[4], clamp((t - 45.4) / 13.7) * 0.55);
  if (t < 71.75) return blendMoods(MOODS[4], MOODS[5], clamp((t - 59.1) / 12.65) * 0.14);
  const duskU = clamp((t - 71.75) / 20.25);
  const k = 0.14 + 0.86 * Math.pow(duskU, 0.82);
  return blendMoods(MOODS[4], MOODS[5], k);
}
