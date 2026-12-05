import * as THREE from "three";
import { clamp, lerp } from "./utils.js";

/**
 * Curated film color script across 1 symbolic day of ancient Egypt:
 * Act 1 (0–11.5s):   Cool Dawn Quarry (slate blue shadows, rose-gold dawn key)
 * Act 2 (11.5–23.5s): Bright Morning Nile (cerulean-cream sky, turquoise river, golden sun)
 * Act 3 (23.5–37.5s): Blazing Midday Ramp (pale dusty heat zenith, ochre sand, dark wet slick)
 * Act 4 (37.5–48.5s): Warming Afternoon Pyramid (rich amber sun, long geometric shadows)
 * Act 5 (48.5–59.0s): Golden Late Afternoon Terrace (honey-copper low sun, gleaming white limestone)
 * Act 6 (59.0–72.0s): Dusk to Early Night Reveal (burnt copper -> rose-violet -> indigo + stars)
 */
export const PALETTE = {
  limestoneLight: "#EFE4CC",
  limestoneMid: "#D8C5A0",
  limestoneShadow: "#8E7B62",
  redOchre: "#9B2F1D",
  redOchreDark: "#6E1D11",
  sandDry: "#D9B37C",
  sandWet: "#7C5B38",
  cedarWood: "#7B4F2E",
  acaciaDark: "#4B2E1A",
  linenLight: "#F2E9D5",
  linenShade: "#B8A689",
  skinWarm: "#8B5434",
  skinShadow: "#4F2B1A",
  skinRim: "#F6BE7A",
  inkUmber: "#241812",
  electrumGold: "#F4C562",
};

const MOODS = [
  // 0: Cool Dawn Quarry (t = 0..11.5)
  {
    zenith: new THREE.Color("#293B57"),
    midSky: new THREE.Color("#6D748B"),
    horizon: new THREE.Color("#E7A87C"),
    sunColor: new THREE.Color("#FFD2A0"),
    sunIntensity: 2.35,
    sunDir: new THREE.Vector3(0.75, 0.34, 0.56).normalize(),
    hemiSky: new THREE.Color("#88A0C4"),
    hemiGround: new THREE.Color("#6A533F"),
    hemiIntensity: 0.78,
    fogColor: new THREE.Color("#C99E80"),
    fogDensity: 0.015,
    starAlpha: 0.0,
    rimColor: [255, 206, 152],
    shadowTint: [46, 52, 72],
    exposure: 1.08,
  },
  // 1: Bright Morning Nile (t = 11.5..23.5)
  {
    zenith: new THREE.Color("#3D7AA8"),
    midSky: new THREE.Color("#8AB7CE"),
    horizon: new THREE.Color("#F4DEC0"),
    sunColor: new THREE.Color("#FFF0CC"),
    sunIntensity: 2.9,
    sunDir: new THREE.Vector3(0.55, 0.52, 0.65).normalize(),
    hemiSky: new THREE.Color("#A8CFE5"),
    hemiGround: new THREE.Color("#7B7359"),
    hemiIntensity: 0.92,
    fogColor: new THREE.Color("#E6D4B8"),
    fogDensity: 0.0065,
    starAlpha: 0.0,
    rimColor: [255, 236, 190],
    shadowTint: [44, 62, 74],
    exposure: 1.12,
  },
  // 2: Blazing Midday Ramp (t = 23.5..37.5)
  {
    zenith: new THREE.Color("#5682A6"),
    midSky: new THREE.Color("#B8C6CB"),
    horizon: new THREE.Color("#F3D7A8"),
    sunColor: new THREE.Color("#FFF4D8"),
    sunIntensity: 3.35,
    sunDir: new THREE.Vector3(0.32, 0.84, 0.44).normalize(),
    hemiSky: new THREE.Color("#D8DFDF"),
    hemiGround: new THREE.Color("#B98B56"),
    hemiIntensity: 0.95,
    fogColor: new THREE.Color("#E8CFA3"),
    fogDensity: 0.0085,
    starAlpha: 0.0,
    rimColor: [255, 240, 198],
    shadowTint: [78, 56, 36],
    exposure: 1.10,
  },
  // 3: Warming Afternoon Pyramid (t = 37.5..48.5)
  {
    zenith: new THREE.Color("#3A5F8A"),
    midSky: new THREE.Color("#A99D99"),
    horizon: new THREE.Color("#F3B46F"),
    sunColor: new THREE.Color("#FFD18C"),
    sunIntensity: 3.1,
    sunDir: new THREE.Vector3(-0.48, 0.44, 0.76).normalize(),
    hemiSky: new THREE.Color("#B9B0C4"),
    hemiGround: new THREE.Color("#A06E3E"),
    hemiIntensity: 0.85,
    fogColor: new THREE.Color("#DFA872"),
    fogDensity: 0.0042,
    starAlpha: 0.0,
    rimColor: [255, 204, 128],
    shadowTint: [68, 49, 44],
    exposure: 1.10,
  },
  // 4: Golden Late Afternoon Terrace (t = 48.5..59.0)
  {
    zenith: new THREE.Color("#2D426E"),
    midSky: new THREE.Color("#9B7A7C"),
    horizon: new THREE.Color("#F29C52"),
    sunColor: new THREE.Color("#FFB566"),
    sunIntensity: 3.15,
    sunDir: new THREE.Vector3(-0.72, 0.25, 0.65).normalize(),
    hemiSky: new THREE.Color("#9C88AA"),
    hemiGround: new THREE.Color("#8D5632"),
    hemiIntensity: 0.78,
    fogColor: new THREE.Color("#DC9762"),
    fogDensity: 0.0048,
    starAlpha: 0.02,
    rimColor: [255, 184, 96],
    shadowTint: [54, 38, 52],
    exposure: 1.12,
  },
  // 5: Dusk Twilight Reveal (t = 59.0..72.0 end)
  {
    zenith: new THREE.Color("#0E1730"),
    midSky: new THREE.Color("#3A2B4F"),
    horizon: new THREE.Color("#C45D3A"),
    sunColor: new THREE.Color("#FF8840"),
    sunIntensity: 2.2,
    sunDir: new THREE.Vector3(-0.88, 0.075, 0.47).normalize(),
    hemiSky: new THREE.Color("#4B4778"),
    hemiGround: new THREE.Color("#3C2722"),
    hemiIntensity: 0.62,
    fogColor: new THREE.Color("#734549"),
    fogDensity: 0.0022,
    starAlpha: 0.95,
    rimColor: [255, 146, 76],
    shadowTint: [26, 22, 42],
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
  exposure: 1.1,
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

/** Return the exact interpolated lighting/sky mood for time t (seconds) */
export function getMoodAt(t) {
  if (t < 11.5) {
    // Dawn gently warms as sun climbs slightly across quarry
    return blendMoods(MOODS[0], MOODS[1], clamp(t / 11.5) * 0.22);
  }
  if (t < 23.5) {
    // Bright Nile morning
    return blendMoods(MOODS[1], MOODS[2], clamp((t - 11.5) / 12.0) * 0.18);
  }
  if (t < 37.5) {
    // Blazing midday ramp
    return blendMoods(MOODS[2], MOODS[3], clamp((t - 23.5) / 14.0) * 0.2);
  }
  if (t < 48.5) {
    // Afternoon warms noticeably as camera cranes up
    return blendMoods(MOODS[3], MOODS[4], clamp((t - 37.5) / 11.0) * 0.65);
  }
  if (t < 59.0) {
    // Golden late afternoon on the upper terrace
    return blendMoods(MOODS[4], MOODS[5], clamp((t - 48.5) / 10.5) * 0.14);
  }
  // Act 6: Seamless continuation from end of Act 5 -> dramatic dusk twilight reveal!
  const duskU = clamp((t - 59.0) / 13.0);
  const k = 0.14 + 0.86 * Math.pow(duskU, 0.85);
  return blendMoods(MOODS[4], MOODS[5], k);
}
