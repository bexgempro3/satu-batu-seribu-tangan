import * as THREE from "three";
import { WIDTH, HEIGHT, mulberry32, clamp } from "./utils.js";
import { PALETTE } from "./palette.js";

/**
 * Create a slightly hand-chiseled, softly beveled limestone block geometry
 * so edges catch warm desert light naturally instead of looking like razor-sharp CG boxes.
 */
function createChiseledBlockGeometry(w, h, d, seed = 11, wobble = 0.012) {
  const geo = new THREE.BoxGeometry(w, h, d, 5, 4, 4);
  const pos = geo.attributes.position;
  const rand = mulberry32(seed);
  const hw = w * 0.5;
  const hh = h * 0.5;
  const hd = d * 0.5;
  const bevel = Math.min(w, h, d) * 0.032;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    // Subtle organic corner bevel (pull corner/edge vertices slightly inward)
    const ax = Math.abs(x) / hw;
    const ay = Math.abs(y) / hh;
    const az = Math.abs(z) / hd;
    const edgeScore = (ax > 0.96 ? 1 : 0) + (ay > 0.96 ? 1 : 0) + (az > 0.96 ? 1 : 0);
    if (edgeScore >= 2) {
      const shrink = edgeScore === 3 ? bevel * 1.15 : bevel * 0.72;
      if (ax > 0.96) x -= Math.sign(x) * shrink;
      if (ay > 0.96) y -= Math.sign(y) * shrink;
      if (az > 0.96) z -= Math.sign(z) * shrink;
    }

    // Subtle hand-dressed chisel ripple (never distort +X right seam face past flat tolerance)
    const n = (rand() - 0.5) * 2.0 * wobble;
    if (x < hw * 0.92) x += n * 0.5;
    y += n * 0.45;
    z += n * 0.5;

    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Custom GLSL Atmospheric Sky Dome with sun scattering, drifting desert clouds & twilight stars */
function createSkyDome() {
  const geo = new THREE.SphereGeometry(680, 40, 24);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uZenith: { value: new THREE.Color("#293B57") },
      uMidSky: { value: new THREE.Color("#6D748B") },
      uHorizon: { value: new THREE.Color("#E7A87C") },
      uSunColor: { value: new THREE.Color("#FFD2A0") },
      uSunDir: { value: new THREE.Vector3(0.7, 0.35, 0.6).normalize() },
      uStarAlpha: { value: 0.0 },
      uTime: { value: 0.0 },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uZenith;
      uniform vec3 uMidSky;
      uniform vec3 uHorizon;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      uniform float uStarAlpha;
      uniform float uTime;
      varying vec3 vWorldDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(234.34, 435.345));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      float noise2(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      void main() {
        vec3 d = normalize(vWorldDir);
        float h = clamp(d.y, -0.15, 1.0);

        // Rich 3-band atmospheric sky gradient
        vec3 col = mix(uHorizon, uMidSky, smoothstep(-0.02, 0.24, h));
        col = mix(col, uZenith, smoothstep(0.18, 0.78, h));

        // Warm horizon dust band
        float haze = exp(-abs(d.y) * 9.5);
        col = mix(col, uHorizon * 1.06, haze * 0.35);

        // Sun scattering & glowing solar disc
        float sunCos = max(dot(d, normalize(uSunDir)), 0.0);
        float mie = pow(sunCos, 6.0) * 0.35 + pow(sunCos, 42.0) * 0.55;
        float disc = smoothstep(0.9978, 0.9994, sunCos);
        col += uSunColor * (mie + disc * 1.85);

        // Soft wispy desert cirrus streaks
        if (d.y > 0.03) {
          vec2 uv = d.xz / (d.y + 0.22);
          float c1 = noise2(uv * vec2(1.4, 3.2) + vec2(uTime * 0.008, 0.0));
          float c2 = noise2(uv * vec2(3.1, 6.4) - vec2(uTime * 0.005, 1.7));
          float cloud = smoothstep(0.56, 0.84, c1 * 0.65 + c2 * 0.35) * smoothstep(0.03, 0.22, d.y) * (1.0 - smoothstep(0.45, 0.85, d.y));
          vec3 cloudCol = mix(uHorizon * 1.08, uSunColor, 0.45 * pow(sunCos, 2.0));
          col = mix(col, cloudCol, cloud * 0.26);
        }

        // Crisp twilight stars + subtle Orion's Belt alignment above the monument
        if (uStarAlpha > 0.01 && d.y > 0.08) {
          vec2 starGrid = floor(vec2(atan(d.z, d.x) * 95.0, d.y * 140.0));
          vec2 cellUv = fract(vec2(atan(d.z, d.x) * 95.0, d.y * 140.0)) - 0.5;
          float rnd = hash21(starGrid);
          if (rnd > 0.968) {
            float dist = length(cellUv);
            float twinkle = 0.65 + 0.35 * sin(uTime * (2.2 + rnd * 4.0) + rnd * 40.0);
            float star = smoothstep(0.24, 0.02, dist) * twinkle * smoothstep(0.10, 0.35, d.y);
            col += vec3(0.95, 0.93, 1.0) * star * uStarAlpha * 0.95;
          }
          // Intentional Orion's Belt 3 bright stars over the dusk pyramid (-Z hemisphere)
          vec3 o1 = normalize(vec3(-0.08, 0.34, -0.93));
          vec3 o2 = normalize(vec3(-0.02, 0.365, -0.93));
          vec3 o3 = normalize(vec3(0.045, 0.39, -0.92));
          float ob = smoothstep(0.99965, 0.99996, dot(d, o1))
                   + smoothstep(0.99965, 0.99996, dot(d, o2))
                   + smoothstep(0.99965, 0.99996, dot(d, o3));
          col += vec3(1.0, 0.96, 0.86) * ob * uStarAlpha * 1.45;
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return mesh;
}

/** Custom GLSL Nile River water with ripples, golden morning reflections & moving barge V-wake */
function createNileWater() {
  const geo = new THREE.PlaneGeometry(240, 140, 1, 1);
  geo.rotateX(-Math.PI * 0.5);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uBargeX: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.55, 0.52, 0.65).normalize() },
      uSunColor: { value: new THREE.Color("#FFF0CC") },
      uSkyColor: { value: new THREE.Color("#8AB7CE") },
      uHorizonColor: { value: new THREE.Color("#F4DEC0") },
      uFogColor: { value: new THREE.Color("#E6D4B8") },
      uFogDensity: { value: 0.0065 },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uBargeX;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uSkyColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      varying vec3 vWorldPos;

      void main() {
        vec2 p = vWorldPos.xz;
        float t = uTime;

        // Multi-directional Nile river ripples
        float w1 = sin(p.x * 1.15 - t * 1.8 + sin(p.y * 0.45) * 1.2);
        float w2 = sin(p.y * 2.1 + p.x * 0.55 - t * 2.4);
        float w3 = cos(p.x * 3.4 - p.y * 1.7 + t * 3.1) * 0.5;
        vec3 n = normalize(vec3((w1 * 0.07 + w3 * 0.04), 1.0, (w2 * 0.08 - w3 * 0.03)));

        // V-shaped bow wake behind moving cargo barge
        float dx = (uBargeX + 4.8) - p.x;
        float az = abs(p.y);
        float wakeFoam = 0.0;
        if (dx > 0.0 && dx < 24.0) {
          float arm = abs(az - (0.9 + dx * 0.28));
          float vLine = exp(-arm * 1.8) * exp(-dx * 0.085);
          float innerRip = sin(dx * 3.2 - az * 4.0 - t * 4.5) * 0.5 + 0.5;
          wakeFoam = vLine * (0.45 + 0.55 * innerRip);
          // Subtle hull displacement ripple normal perturbation
          n.z += sign(p.y) * vLine * 0.14;
          n = normalize(n);
        }

        // Shallow turquoise-olive Nile water depth absorption + sky Fresnel reflection
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - max(dot(viewDir, n), 0.0), 3.2);
        vec3 deepWater = vec3(0.11, 0.25, 0.27);
        vec3 shallowWater = vec3(0.19, 0.36, 0.34);
        vec3 waterBase = mix(deepWater, shallowWater, smoothstep(8.0, -32.0, p.y));
        vec3 reflCol = mix(uSkyColor, uHorizonColor, 0.45);
        vec3 col = mix(waterBase, reflCol, clamp(0.22 + fresnel * 0.72, 0.0, 0.92));

        // Sparkling morning sun glints
        vec3 halfV = normalize(normalize(uSunDir) + viewDir);
        float spec = pow(max(dot(n, halfV), 0.0), 96.0) * 1.45 + pow(max(dot(n, halfV), 0.0), 18.0) * 0.22;
        col += uSunColor * spec;

        // Pale foam edge along bow wake
        col = mix(col, vec3(0.95, 0.93, 0.86), clamp(wakeFoam * 0.62, 0.0, 0.75));

        // Exponential distance fog matching Three.js FogExp2
        float dist = length(cameraPosition - vWorldPos);
        float fogF = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
        col = mix(col, uFogColor, clamp(fogF, 0.0, 1.0));

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = false;
  return mesh;
}

/** Build the reusable wooden cedar sledge carrying a block */
function createSledge(woodMat, ropeMat) {
  const g = new THREE.Group();
  // Two curved upturned runners along X (spaced Z = +/- 0.62)
  const runnerShape = new THREE.Shape();
  runnerShape.moveTo(-1.38, 0.0);
  runnerShape.lineTo(1.18, 0.0);
  runnerShape.quadraticCurveTo(1.56, 0.02, 1.72, 0.44);
  runnerShape.lineTo(1.56, 0.48);
  runnerShape.quadraticCurveTo(1.42, 0.16, 1.12, 0.14);
  runnerShape.lineTo(-1.38, 0.14);
  runnerShape.closePath();

  const runnerGeo = new THREE.ExtrudeGeometry(runnerShape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 2,
  });
  runnerGeo.translate(0, 0, -0.07);

  for (const zOff of [-0.62, 0.62]) {
    const r = new THREE.Mesh(runnerGeo, woodMat);
    r.position.z = zOff;
    r.castShadow = true;
    r.receiveShadow = true;
    g.add(r);
  }

  // Four heavy cedar cross-beams
  const crossGeo = new THREE.BoxGeometry(0.24, 0.12, 1.56);
  for (const xOff of [-1.02, -0.34, 0.34, 1.02]) {
    const b = new THREE.Mesh(crossGeo, woodMat);
    b.position.set(xOff, 0.19, 0);
    b.castShadow = true;
    b.receiveShadow = true;
    g.add(b);
  }

  // Front tow-bar crossbar connecting the curved runner tips
  const towBar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.52, 10), woodMat);
  towBar.rotation.x = Math.PI * 0.5;
  towBar.position.set(1.55, 0.35, 0);
  towBar.castShadow = true;
  g.add(towBar);

  // Lashed hemp rope bands wrapping cleanly over the block seat
  const strapGeo = new THREE.TorusGeometry(0.76, 0.028, 8, 24);
  for (const xOff of [-0.46, 0.46]) {
    const strap = new THREE.Mesh(strapGeo, ropeMat);
    strap.rotation.y = Math.PI * 0.5;
    strap.scale.set(0.88, 0.88, 1.0);
    strap.position.set(xOff, 0.80, 0);
    g.add(strap);
  }

  return g;
}

/** Build a stylized 3D Egyptian date palm tree */
function createDatePalm(trunkMat, leafMat, rand) {
  const g = new THREE.Group();
  const h = 5.5 + rand() * 3.5;
  const bend = (rand() - 0.5) * 1.4;
  const curve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(bend * 0.45, h * 0.55, (rand() - 0.5) * 0.6),
    new THREE.Vector3(bend, h, (rand() - 0.5) * 0.8)
  );
  const trunk = new THREE.Mesh(new THREE.TubeGeometry(curve, 8, 0.19, 7, false), trunkMat);
  g.add(trunk);

  const top = curve.getPoint(1);
  const frondGeo = new THREE.ConeGeometry(0.32, 2.8, 4);
  frondGeo.scale(1.0, 1.0, 0.22);
  frondGeo.translate(0, 1.4, 0);
  for (let i = 0; i < 8; i++) {
    const f = new THREE.Mesh(frondGeo, leafMat);
    f.position.copy(top);
    const yaw = (i / 8) * Math.PI * 2 + rand() * 0.3;
    f.rotation.order = "YXZ";
    f.rotation.y = yaw;
    f.rotation.x = 0.85 + rand() * 0.42;
    g.add(f);
  }
  return g;
}

/** Create and initialize the entire persistent Hybrid 3D world */
export function createWorld3D(canvas, textures) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: "high-performance",
    preserveDrawingBuffer: true,
  });
  renderer.setSize(WIDTH, HEIGHT, false);
  renderer.setPixelRatio(1);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const fog = new THREE.FogExp2("#C99E80", 0.012);
  scene.fog = fog;

  const camera = new THREE.PerspectiveCamera(42, WIDTH / HEIGHT, 0.15, 950);

  // Subtle PMREM neutral warm environment for believable stone & electrum gold reflections
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color("#C9A882");
  const envTop = new THREE.Mesh(
    new THREE.SphereGeometry(20, 16, 12),
    new THREE.MeshBasicMaterial({ color: "#88B0D4", side: THREE.BackSide })
  );
  envScene.add(envTop);
  const envSun = new THREE.Mesh(
    new THREE.SphereGeometry(3, 12, 8),
    new THREE.MeshBasicMaterial({ color: "#FFF2CE" })
  );
  envSun.position.set(12, 9, 8);
  envScene.add(envSun);
  scene.environment = pmrem.fromScene(envScene, 0.04).texture;
  pmrem.dispose();

  // Persistent Lights
  const hemiLight = new THREE.HemisphereLight("#88A0C4", "#6A533F", 0.8);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight("#FFD2A0", 2.5);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(1024, 1024);
  sunLight.shadow.bias = -0.0004;
  sunLight.shadow.normalBias = 0.028;
  sunLight.shadow.camera.near = 1;
  sunLight.shadow.camera.far = 260;
  sunLight.shadow.camera.left = -24;
  sunLight.shadow.camera.right = 24;
  sunLight.shadow.camera.top = 24;
  sunLight.shadow.camera.bottom = -24;
  scene.add(sunLight);
  scene.add(sunLight.target);

  // Subtle warm desert bounce fill (no shadows)
  const bounceLight = new THREE.DirectionalLight("#D9A066", 0.38);
  bounceLight.position.set(-10, -4, 12);
  scene.add(bounceLight);

  // Sky dome
  const skyDome = createSkyDome();
  scene.add(skyDome);

  // -------------------------------------------------------------------------
  // SHARED PBR MATERIALS
  // -------------------------------------------------------------------------
  const limestoneMat = new THREE.MeshStandardMaterial({
    map: textures.limestoneMap,
    roughness: 0.84,
    metalness: 0.02,
  });
  const heroMarkMat = new THREE.MeshStandardMaterial({
    map: textures.heroMarkMap,
    roughness: 0.82,
    metalness: 0.02,
  });
  const heroBlockMats = [
    heroMarkMat, // +X (leading right face with Red-Ochre Quarry Mark!)
    limestoneMat,
    limestoneMat,
    limestoneMat,
    limestoneMat,
    limestoneMat,
  ];
  const quarryMat = new THREE.MeshStandardMaterial({
    map: textures.quarryMap,
    roughness: 0.92,
    metalness: 0.0,
  });
  const sandMat = new THREE.MeshStandardMaterial({
    map: textures.sandMap,
    roughness: 0.94,
    metalness: 0.0,
  });
  const rampSandMat = new THREE.MeshStandardMaterial({
    map: textures.rampMap,
    roughness: 0.90,
    metalness: 0.02,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    map: textures.woodMap,
    roughness: 0.85,
    metalness: 0.02,
  });
  const darkWoodMat = new THREE.MeshStandardMaterial({
    map: textures.woodMap,
    color: "#69462C",
    roughness: 0.88,
  });
  const ropeMat = new THREE.MeshStandardMaterial({
    color: "#B4905A",
    roughness: 0.95,
  });
  const mudbrickMat = new THREE.MeshStandardMaterial({
    color: "#B58D62",
    map: textures.quarryMap,
    roughness: 0.94,
  });
  const mortarMat = new THREE.MeshStandardMaterial({
    color: "#EDE5D2",
    roughness: 0.34,
    metalness: 0.04,
  });
  const pyramidFaceMat = new THREE.MeshStandardMaterial({
    map: textures.pyramidCourseMap,
    roughness: 0.78,
    metalness: 0.03,
  });
  const electrumMat = new THREE.MeshStandardMaterial({
    color: "#F3C75D",
    emissive: "#B9721D",
    emissiveIntensity: 0.25,
    roughness: 0.24,
    metalness: 0.82,
  });
  const palmTrunkMat = new THREE.MeshStandardMaterial({ color: "#765336", roughness: 0.95 });
  const palmLeafMat = new THREE.MeshStandardMaterial({ color: "#52693D", roughness: 0.88 });

  // Reusable chiseled hero limestone block geometry (1.72m W x 1.12m H x 1.24m D)
  const HERO_W = 1.72;
  const HERO_H = 1.12;
  const HERO_D = 1.24;
  const heroGeo = createChiseledBlockGeometry(HERO_W, HERO_H, HERO_D, 17, 0.011);

  function makeHeroMesh() {
    const m = new THREE.Mesh(heroGeo, heroBlockMats);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }

  // =========================================================================
  // ACT 1: TURA LIMESTONE QUARRY (0.0 – 11.5s)
  // =========================================================================
  const quarryGroup = new THREE.Group();
  scene.add(quarryGroup);

  // Quarry limestone floor terrace
  const qFloor = new THREE.Mesh(new THREE.BoxGeometry(36, 2, 26), quarryMat);
  qFloor.position.set(0, -1, -2);
  qFloor.receiveShadow = true;
  quarryGroup.add(qFloor);

  // Stepped quarry cliffs behind & left (monumental ancient Tura limestone extraction benches)
  const cliffSpecs = [
    [-4.6, 1.8, -0.1, 6.2, 3.6, 5.2], // Immediate parent rock wall left of hero block (right edge at x = -1.50!)
    [-6.5, 4.4, -3.8, 9.5, 8.8, 6.5],
    [1.8, 3.2, -5.8, 13.0, 6.4, 5.5],
    [10.2, 4.8, -6.2, 8.5, 9.6, 7.0],
    [-1.2, 7.2, -9.8, 22.0, 10.5, 6.0],
    [6.5, 1.1, -2.5, 3.4, 2.2, 2.4], // Stepped dressed bench on right back
  ];
  for (let i = 0; i < cliffSpecs.length; i++) {
    const [cx, cy, cz, sx, sy, sz] = cliffSpecs[i];
    const m = new THREE.Mesh(createChiseledBlockGeometry(sx, sy, sz, 30 + i, 0.045), quarryMat);
    m.position.set(cx, cy, cz);
    m.castShadow = true;
    m.receiveShadow = true;
    quarryGroup.add(m);
  }

  // Dark vertical cleavage seam crack right at x = -1.46 between cliff wall and hero block
  const crackMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 1.16, 1.28),
    new THREE.MeshBasicMaterial({ color: "#1B1510" })
  );
  crackMesh.position.set(-1.46, 0.58, 0);
  quarryGroup.add(crackMesh);

  // Sibling already-cut limestone blocks resting in midground
  const sibling1 = new THREE.Mesh(createChiseledBlockGeometry(1.68, 1.1, 1.22, 44, 0.014), limestoneMat);
  sibling1.position.set(3.4, 0.55, -2.1);
  sibling1.rotation.y = 0.14;
  sibling1.castShadow = true;
  sibling1.receiveShadow = true;
  quarryGroup.add(sibling1);

  const sibling2 = new THREE.Mesh(createChiseledBlockGeometry(1.65, 1.08, 1.2, 45, 0.014), limestoneMat);
  sibling2.position.set(5.3, 0.54, -1.6);
  sibling2.rotation.y = -0.08;
  sibling2.castShadow = true;
  sibling2.receiveShadow = true;
  quarryGroup.add(sibling2);

  // Twin cedar skid beams waiting on quarry floor to receive the cleaved hero block
  for (const zOff of [-0.46, 0.46]) {
    const skid = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.14, 0.18), woodMat);
    skid.position.set(1.05, 0.07, zOff);
    skid.castShadow = true;
    skid.receiveShadow = true;
    quarryGroup.add(skid);
  }
  // Wooden fulcrum roller block on the left
  const qFulcrum = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.1, 10), darkWoodMat);
  qFulcrum.rotation.x = Math.PI * 0.5;
  qFulcrum.position.set(-1.62, 0.11, 0);
  qFulcrum.castShadow = true;
  quarryGroup.add(qFulcrum);

  // Hero Block in Act 1
  const qHeroBlock = makeHeroMesh();
  qHeroBlock.position.set(-0.56, HERO_H * 0.5, 0);
  quarryGroup.add(qHeroBlock);

  // =========================================================================
  // ACT 2: NILE RIVER BARGE CROSSING (11.5 – 23.5s)
  // =========================================================================
  const nileGroup = new THREE.Group();
  scene.add(nileGroup);

  const nileWater = createNileWater();
  nileGroup.add(nileWater);

  // Far Nile alluvial bank + desert ridges + date palms + distant Giza plateau silhouette
  const farBank = new THREE.Mesh(new THREE.BoxGeometry(240, 2.4, 24), sandMat);
  farBank.position.set(10, 0.6, -42);
  nileGroup.add(farBank);

  const bankRand = mulberry32(211);
  for (let i = 0; i < 7; i++) {
    const mesaW = 24 + bankRand() * 28;
    const mesaH = 5 + bankRand() * 9;
    const mesa = new THREE.Mesh(new THREE.ConeGeometry(mesaW * 0.6, mesaH, 5), sandMat);
    mesa.position.set(-70 + i * 26, mesaH * 0.45, -62 - bankRand() * 16);
    mesa.scale.set(1.4, 1.0, 0.7);
    nileGroup.add(mesa);
  }
  // Date palm groves lining the far sunlit shore
  for (let i = 0; i < 16; i++) {
    const palm = createDatePalm(palmTrunkMat, palmLeafMat, bankRand);
    palm.position.set(-55 + i * 7.8 + (bankRand() - 0.5) * 3, 1.2, -33 - bankRand() * 6);
    palm.scale.setScalar(0.8 + bankRand() * 0.45);
    nileGroup.add(palm);
  }
  // Distant misty Giza plateau & half-built pyramid rising on far right horizon!
  const distantPyramid = new THREE.Mesh(
    new THREE.CylinderGeometry(10, 26, 15, 4),
    new THREE.MeshStandardMaterial({ color: "#DFC8A2", roughness: 0.92 })
  );
  distantPyramid.rotation.y = Math.PI * 0.25;
  distantPyramid.position.set(56, 8.2, -76);
  nileGroup.add(distantPyramid);

  // Ancient Egyptian Papyrus-Curve Wooden Cargo Barge
  const bargeRig = new THREE.Group();
  nileGroup.add(bargeRig);

  const hullShape = new THREE.Shape();
  hullShape.moveTo(-4.8, 0.1);
  hullShape.quadraticCurveTo(-5.8, 0.55, -6.3, 1.75);
  hullShape.lineTo(-5.7, 1.85);
  hullShape.quadraticCurveTo(-5.0, 0.95, -4.1, 0.85);
  hullShape.lineTo(4.2, 0.85);
  hullShape.quadraticCurveTo(5.1, 0.95, 5.85, 1.95);
  hullShape.lineTo(6.45, 1.82);
  hullShape.quadraticCurveTo(5.85, 0.52, 4.9, 0.1);
  hullShape.closePath();

  const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 3.1,
    bevelEnabled: true,
    bevelThickness: 0.12,
    bevelSize: 0.08,
    bevelSegments: 2,
  });
  hullGeo.translate(0, -0.35, -1.55);
  const hullMesh = new THREE.Mesh(hullGeo, woodMat);
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  bargeRig.add(hullMesh);

  // Deck planking & timber gunwale rails
  const deckMesh = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.16, 3.0), darkWoodMat);
  deckMesh.position.set(0, 0.52, 0);
  deckMesh.receiveShadow = true;
  bargeRig.add(deckMesh);

  for (const zOff of [-1.52, 1.52]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.22, 0.16), darkWoodMat);
    rail.position.set(0, 0.68, zOff);
    rail.castShadow = true;
    bargeRig.add(rail);
  }

  // Heavy timber cradle supporting our Hero Block forward-midship (so +X red mark gleams proudly!)
  for (const zOff of [-0.52, 0.52]) {
    const cradle = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.2, 0.22), darkWoodMat);
    cradle.position.set(1.15, 0.68, zOff);
    cradle.castShadow = true;
    bargeRig.add(cradle);
  }
  const nileHeroBlock = makeHeroMesh();
  nileHeroBlock.position.set(1.15, 0.78 + HERO_H * 0.5, 0);
  bargeRig.add(nileHeroBlock);

  // Two companion limestone blocks resting aft on deck for authentic heavy cargo balance
  const cargoAft1 = new THREE.Mesh(createChiseledBlockGeometry(1.6, 1.05, 1.18, 61, 0.012), limestoneMat);
  cargoAft1.position.set(-1.35, 0.60 + 0.525, -0.35);
  cargoAft1.castShadow = true;
  cargoAft1.receiveShadow = true;
  bargeRig.add(cargoAft1);

  const cargoAft2 = new THREE.Mesh(createChiseledBlockGeometry(1.5, 0.98, 1.14, 62, 0.012), limestoneMat);
  cargoAft2.position.set(-3.15, 0.60 + 0.49, 0.22);
  cargoAft2.rotation.y = 0.08;
  cargoAft2.castShadow = true;
  cargoAft2.receiveShadow = true;
  bargeRig.add(cargoAft2);

  // Stern steering-oar stanchion post
  const stanchion = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.10, 1.65, 8), darkWoodMat);
  stanchion.position.set(-4.5, 1.4, -0.1);
  stanchion.castShadow = true;
  bargeRig.add(stanchion);

  // =========================================================================
  // ACT 3: WETTED-SAND RAMP FOOT & CEDAR SLEDGE (23.5 – 37.5s)
  // =========================================================================
  const rampFootGroup = new THREE.Group();
  scene.add(rampFootGroup);

  // Surrounding desert plain
  const rfDesert = new THREE.Mesh(new THREE.PlaneGeometry(240, 200), sandMat);
  rfDesert.rotation.x = -Math.PI * 0.5;
  rfDesert.position.set(15, -0.15, -20);
  rfDesert.receiveShadow = true;
  rampFootGroup.add(rfDesert);

  // Tilted 5.5° Earthen Construction Ramp
  const RAMP3_ANGLE = THREE.MathUtils.degToRad(5.5);
  const ramp3Rig = new THREE.Group();
  ramp3Rig.rotation.z = RAMP3_ANGLE;
  rampFootGroup.add(ramp3Rig);

  const RAMP3_LEN = 22;
  const ramp3Deck = new THREE.Mesh(new THREE.BoxGeometry(RAMP3_LEN, 0.5, 6.2), rampSandMat);
  ramp3Deck.position.set(2.0, -0.25, 0);
  ramp3Deck.receiveShadow = true;
  ramp3Rig.add(ramp3Deck);

  // Mudbrick parapet walls lining the earthen ramp
  for (const zWall of [-3.35, 3.35]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(RAMP3_LEN, 1.05, 0.55), mudbrickMat);
    wall.position.set(2.0, 0.25, zWall);
    wall.castShadow = true;
    wall.receiveShadow = true;
    ramp3Rig.add(wall);
  }

  // Stacked spare terracotta water jars along left/back wall for rich period detail
  const jarGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.14, 0.08),
      new THREE.Vector2(0.22, 0.34),
      new THREE.Vector2(0.15, 0.54),
      new THREE.Vector2(0.09, 0.62),
      new THREE.Vector2(0.12, 0.68),
    ],
    12
  );
  const jarMat = new THREE.MeshStandardMaterial({ color: "#B86643", roughness: 0.85 });
  for (const [jx, jz] of [[-2.5, -2.55], [-1.9, -2.42], [2.4, -2.55], [5.8, -2.48]]) {
    const jar = new THREE.Mesh(jarGeo, jarMat);
    jar.position.set(jx, 0.0, jz);
    jar.castShadow = true;
    ramp3Rig.add(jar);
  }

  // Hero Cedar Sledge + Hero Block on Act 3 Ramp
  const rfSledgeRig = new THREE.Group();
  ramp3Rig.add(rfSledgeRig);
  const rfSledge = createSledge(woodMat, ropeMat);
  rfSledgeRig.add(rfSledge);

  const rfHeroBlock = makeHeroMesh();
  rfHeroBlock.position.set(-0.08, 0.25 + HERO_H * 0.5, 0);
  rfSledgeRig.add(rfHeroBlock);

  // Looming stepped Great Pyramid under construction in background haze!
  const bgPyrGroup = new THREE.Group();
  bgPyrGroup.position.set(52, -0.5, -42);
  rampFootGroup.add(bgPyrGroup);
  for (let tier = 0; tier < 14; tier++) {
    const side = 58 - tier * 3.4;
    const h = 2.05;
    const m = new THREE.Mesh(new THREE.BoxGeometry(side, h, side), quarryMat);
    m.position.y = tier * h + h * 0.5;
    bgPyrGroup.add(m);
  }

  // =========================================================================
  // ACT 4: MONUMENTAL INSTANCED RISING PYRAMID & LONG RAMP (37.5 – 48.5s)
  // =========================================================================
  const pyramidRampGroup = new THREE.Group();
  scene.add(pyramidRampGroup);

  const p4Ground = new THREE.Mesh(new THREE.PlaneGeometry(460, 460), sandMat);
  p4Ground.rotation.x = -Math.PI * 0.5;
  p4Ground.receiveShadow = true;
  pyramidRampGroup.add(p4Ground);

  // Distant green Nile valley strip far to the east (+X / -Z)
  const nileStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(400, 18),
    new THREE.MeshStandardMaterial({ color: "#4D7265", roughness: 0.7 })
  );
  nileStrip.rotation.x = -Math.PI * 0.5;
  nileStrip.position.set(40, 0.15, -140);
  pyramidRampGroup.add(nileStrip);

  // Build towering half-built Great Pyramid from ~2,600 InstancedMesh limestone blocks!
  {
    const rand4 = mulberry32(414);
    const tiers = 22;
    const courseH = 1.45;
    const blockW = 2.15;
    const matrices = [];
    const colors = [];
    const dummy = new THREE.Object3D();
    const tmpCol = new THREE.Color();

    for (let tier = 0; tier < tiers; tier++) {
      const halfSpan = 34 - tier * 1.15;
      const y = tier * courseH + courseH * 0.5;
      const countPerSide = Math.max(4, Math.floor((halfSpan * 2) / blockW));
      const step = (halfSpan * 2) / countPerSide;

      // Perimeter courses (plus top solid working deck on tier === tiers - 1)
      for (let i = 0; i < countPerSide; i++) {
        const offset = -halfSpan + step * (i + 0.5);
        const rimPoints = [
          [offset, halfSpan],
          [offset, -halfSpan],
          [halfSpan, offset],
          [-halfSpan, offset],
        ];
        for (const [bx, bz] of rimPoints) {
          // Slight natural masonry variation
          dummy.position.set(bx + (rand4() - 0.5) * 0.06, y, bz + (rand4() - 0.5) * 0.06);
          dummy.scale.set(
            step * 0.48 + (rand4() - 0.5) * 0.04,
            courseH * 0.49,
            step * 0.48 + (rand4() - 0.5) * 0.04
          );
          dummy.rotation.set(0, 0, 0);
          dummy.updateMatrix();
          matrices.push(dummy.matrix.clone());

          // Gleaming pale Tura casing blocks on lowest 5 finished tiers, warmer core limestone above
          if (tier < 5) {
            tmpCol.setRGB(0.92 + (rand4() - 0.5) * 0.06, 0.87 + (rand4() - 0.5) * 0.06, 0.76 + (rand4() - 0.5) * 0.06);
          } else {
            tmpCol.setRGB(0.84 + (rand4() - 0.5) * 0.11, 0.75 + (rand4() - 0.5) * 0.10, 0.60 + (rand4() - 0.5) * 0.09);
          }
          colors.push(tmpCol.clone());
        }
      }
    }

    // Solid inner core fill box so there are zero light leaks between instanced outer masonry blocks
    const corePyr = new THREE.Mesh(new THREE.CylinderGeometry(8.2, 33.4, tiers * courseH - 0.2, 4), quarryMat);
    corePyr.rotation.y = Math.PI * 0.25;
    corePyr.position.set(0, (tiers * courseH) * 0.5 - 0.1, -2);
    corePyr.castShadow = true;
    corePyr.receiveShadow = true;
    pyramidRampGroup.add(corePyr);

    const blockGeo = new THREE.BoxGeometry(2, 2, 2);
    const instMat = new THREE.MeshStandardMaterial({
      map: textures.limestoneMap,
      roughness: 0.86,
      metalness: 0.02,
    });
    const instMesh = new THREE.InstancedMesh(blockGeo, instMat, matrices.length);
    for (let i = 0; i < matrices.length; i++) {
      instMesh.setMatrixAt(i, matrices[i]);
      instMesh.setColorAt(i, colors[i]);
    }
    instMesh.position.set(0, 0, -2);
    instMesh.castShadow = true;
    instMesh.receiveShadow = true;
    instMesh.instanceMatrix.needsUpdate = true;
    if (instMesh.instanceColor) instMesh.instanceColor.needsUpdate = true;
    pyramidRampGroup.add(instMesh);
  }

  // Broad monumental earthen construction Ramp climbing across the front sunlit pyramid flank!
  const RAMP4_ANGLE = THREE.MathUtils.degToRad(11.5);
  const ramp4Rig = new THREE.Group();
  ramp4Rig.position.set(-4, 0, 32.5);
  ramp4Rig.rotation.y = 0.22; // Angles slightly toward the pyramid face as it rises
  pyramidRampGroup.add(ramp4Rig);

  // Sloped triangular earthen embankment supporting the ramp
  const embShape = new THREE.Shape();
  embShape.moveTo(-46, 0);
  embShape.lineTo(36, 0);
  embShape.lineTo(36, 16.8);
  embShape.closePath();
  const embGeo = new THREE.ExtrudeGeometry(embShape, { depth: 7.4, bevelEnabled: false });
  embGeo.translate(0, 0, -3.7);
  const embMesh = new THREE.Mesh(embGeo, mudbrickMat);
  embMesh.castShadow = true;
  embMesh.receiveShadow = true;
  ramp4Rig.add(embMesh);

  // Ramp surface track group tilted to exact ramp slope
  const ramp4Track = new THREE.Group();
  ramp4Track.position.set(-46, 0, 0);
  ramp4Track.rotation.z = RAMP4_ANGLE;
  ramp4Rig.add(ramp4Track);

  const ramp4Surface = new THREE.Mesh(new THREE.BoxGeometry(84, 0.22, 7.2), sandMat);
  ramp4Surface.position.set(42, 0.05, 0);
  ramp4Surface.receiveShadow = true;
  ramp4Track.add(ramp4Surface);

  for (const zP of [-3.65, 3.65]) {
    const parapet = new THREE.Mesh(new THREE.BoxGeometry(84, 0.72, 0.48), mudbrickMat);
    parapet.position.set(42, 0.36, zP);
    parapet.castShadow = true;
    ramp4Track.add(parapet);
  }

  // Hero Sledge + Hero Block climbing mid-ramp
  const ramp4HeroRig = new THREE.Group();
  ramp4Track.add(ramp4HeroRig);
  ramp4HeroRig.add(createSledge(woodMat, ropeMat));
  const p4HeroBlock = makeHeroMesh();
  p4HeroBlock.position.set(-0.08, 0.25 + HERO_H * 0.5, 0);
  ramp4HeroRig.add(p4HeroBlock);

  // 3 Companion Sledges staggered up/down the massive ramp + 1 returning empty sledge
  const ramp4Companions = [];
  for (let i = 0; i < 4; i++) {
    const cRig = new THREE.Group();
    cRig.add(createSledge(woodMat, ropeMat));
    if (i < 3) {
      const blk = new THREE.Mesh(createChiseledBlockGeometry(1.65, 1.08, 1.2, 80 + i, 0.012), limestoneMat);
      blk.position.set(-0.08, 0.25 + 0.54, 0);
      blk.castShadow = true;
      cRig.add(blk);
    }
    ramp4Track.add(cRig);
    ramp4Companions.push(cRig);
  }

  // =========================================================================
  // ACT 5: HIGH-ALTITUDE UPPER TERRACE PLACEMENT (48.5 – 59.0s)
  // =========================================================================
  const terraceGroup = new THREE.Group();
  scene.add(terraceGroup);

  // Stone course deck (local y = 0 is the flat top of the course beneath our hero block!)
  const tDeck = new THREE.Mesh(new THREE.BoxGeometry(28, 3.2, 12), limestoneMat);
  tDeck.position.set(3.5, -1.6, -2.5);
  tDeck.receiveShadow = true;
  terraceGroup.add(tDeck);

  // Lower sloped stepped casing wall dropping dramatically down on foreground/left edge
  for (let s = 1; s <= 5; s++) {
    const stepLedge = new THREE.Mesh(new THREE.BoxGeometry(30, 1.2, 2.2), limestoneMat);
    stepLedge.position.set(3.5, -s * 1.2 - 0.6, 3.5 + s * 0.95);
    stepLedge.receiveShadow = true;
    terraceGroup.add(stepLedge);
  }

  // Backing inner pyramid masonry behind our casing row (-Z)
  for (let i = -4; i <= 5; i++) {
    const backBlk = new THREE.Mesh(createChiseledBlockGeometry(1.85, 1.22, 1.6, 120 + i, 0.018), quarryMat);
    backBlk.position.set(i * 1.88, 0.61, -1.48);
    backBlk.castShadow = true;
    backBlk.receiveShadow = true;
    terraceGroup.add(backBlk);
  }

  // Already-placed gleaming white Tura casing stones on the RIGHT (starting cleanly at x = 0.0!)
  // So our hero block's +X face (width 1.72 -> right face at posX + 0.86) seats flush at posX = -0.86!
  for (let i = 0; i < 6; i++) {
    const cBlk = new THREE.Mesh(createChiseledBlockGeometry(1.72, HERO_H, HERO_D, 140 + i, 0.008), limestoneMat);
    cBlk.position.set(0.86 + i * 1.728, HERO_H * 0.5, 0);
    cBlk.castShadow = true;
    cBlk.receiveShadow = true;
    terraceGroup.add(cBlk);
  }

  // Thin gleaming wet white gypsum mortar bed waiting in the empty slot
  const mortarBed = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.026, 1.22), mortarMat);
  mortarBed.position.set(-1.12, 0.013, 0);
  mortarBed.receiveShadow = true;
  terraceGroup.add(mortarBed);

  // Hero Block in Act 5 (slides rightward from x = -1.55 -> x = -0.86 flush!)
  const tHeroBlock = makeHeroMesh();
  tHeroBlock.position.set(-1.55, HERO_H * 0.5 + 0.02, 0);
  terraceGroup.add(tHeroBlock);

  // Dizzying far-below Giza desert floor & golden Nile valley 48m down on the left/back!
  const farDesertFloor = new THREE.Mesh(new THREE.PlaneGeometry(520, 420), sandMat);
  farDesertFloor.rotation.x = -Math.PI * 0.5;
  farDesertFloor.position.set(-90, -48, -60);
  terraceGroup.add(farDesertFloor);

  const farNileRibbon = new THREE.Mesh(
    new THREE.PlaneGeometry(460, 26),
    new THREE.MeshStandardMaterial({ color: "#B8986E", roughness: 0.45, metalness: 0.15 })
  );
  farNileRibbon.rotation.x = -Math.PI * 0.5;
  farNileRibbon.position.set(-110, -47.7, -95);
  farNileRibbon.rotation.z = 0.28;
  terraceGroup.add(farNileRibbon);

  // =========================================================================
  // ACT 6: COMPLETE MONUMENTAL GREAT PYRAMID DUSK REVEAL (59.0 – 72.0s)
  // =========================================================================
  const duskMonumentGroup = new THREE.Group();
  scene.add(duskMonumentGroup);

  // Sculpted rolling 3D Giza desert dunes receiving the colossal pyramid shadow!
  const duneGeo = new THREE.PlaneGeometry(720, 720, 72, 72);
  duneGeo.rotateX(-Math.PI * 0.5);
  {
    const p = duneGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const z = p.getZ(i);
      const r = Math.hypot(x, z);
      // Keep flat Giza bedrock plateau underneath the pyramid (r < 76), roll dunes gracefully outside
      const duneMask = clamp((r - 72) / 55, 0, 1);
      const h =
        (Math.sin(x * 0.028 + z * 0.015) * 4.5 +
          Math.cos(z * 0.035 - x * 0.012) * 3.2 +
          Math.sin(x * 0.075 + z * 0.06) * 1.1) *
        duneMask;
      p.setY(i, h);
    }
    duneGeo.computeVertexNormals();
  }
  const duskDunes = new THREE.Mesh(duneGeo, sandMat);
  duskDunes.receiveShadow = true;
  duskMonumentGroup.add(duskDunes);

  // THE GREAT PYRAMID OF GIZA (118m square base -> halfBase 59m, height 75m, authentic ~51.8° slope!)
  const PYR_HALF_BASE = 59.0;
  const PYR_HEIGHT = 75.0;
  const PYR_CAP_H = 5.4;

  // Main gleaming white Tura limestone pyramid frustum (from y=0 up to y = PYR_HEIGHT - PYR_CAP_H)
  const mainRadiusBottom = PYR_HALF_BASE * Math.SQRT2;
  const topFrac = PYR_CAP_H / PYR_HEIGHT;
  const mainRadiusTop = mainRadiusBottom * topFrac;
  const mainH = PYR_HEIGHT - PYR_CAP_H;
  const pyrBodyGeo = new THREE.CylinderGeometry(mainRadiusTop, mainRadiusBottom, mainH, 4, 1, false);
  pyrBodyGeo.rotateY(Math.PI * 0.25);
  const pyrBody = new THREE.Mesh(pyrBodyGeo, pyramidFaceMat);
  pyrBody.position.set(0, mainH * 0.5, 0);
  pyrBody.castShadow = true;
  pyrBody.receiveShadow = true;
  duskMonumentGroup.add(pyrBody);

  // Subtle sculptural horizontal casing highlight bands along the pyramid face for architectural scale
  for (let b = 1; b <= 11; b++) {
    const frac = b / 13;
    const yBand = frac * mainH;
    const halfSpan = PYR_HALF_BASE * (1 - frac) + 0.08;
    const band = new THREE.Mesh(new THREE.BoxGeometry(halfSpan * 2, 0.28, halfSpan * 2), limestoneMat);
    band.position.set(0, yBand, 0);
    duskMonumentGroup.add(band);
  }

  // Radiant Brushed Electrum-Gold Pyramidion Capstone crowning the peak!
  const capGeo = new THREE.ConeGeometry(mainRadiusTop * 1.005, PYR_CAP_H, 4);
  capGeo.rotateY(Math.PI * 0.25);
  const pyramidion = new THREE.Mesh(capGeo, electrumMat);
  pyramidion.position.set(0, mainH + PYR_CAP_H * 0.5, 0);
  pyramidion.castShadow = true;
  duskMonumentGroup.add(pyramidion);

  // Hero Course Seam Detail right on the front sunlit slope (y = 44m, z = PYR_HALF_BASE*(1 - 44/75) = 24.39m)
  // So at t = 59.0s, the camera starts tight on our exact gleaming white casing blocks and pulls seamlessly out!
  const HERO_COURSE_Y = 44.0;
  const HERO_COURSE_Z = PYR_HALF_BASE * (1 - HERO_COURSE_Y / PYR_HEIGHT);
  const heroCourseDetail = new THREE.Group();
  heroCourseDetail.position.set(0, HERO_COURSE_Y, HERO_COURSE_Z);
  duskMonumentGroup.add(heroCourseDetail);

  // Narrow temporary scaffolding/working ledge projecting out just beneath our newly placed row
  const dLedge = new THREE.Mesh(new THREE.BoxGeometry(16, 0.6, 2.2), limestoneMat);
  dLedge.position.set(0, -0.86, 0.9);
  dLedge.receiveShadow = true;
  heroCourseDetail.add(dLedge);

  for (let i = -3; i <= 3; i++) {
    const blk = new THREE.Mesh(createChiseledBlockGeometry(1.72, HERO_H, 1.05, 220 + i, 0.008), limestoneMat);
    blk.position.set(i * 1.73, 0, -0.15);
    blk.castShadow = true;
    blk.receiveShadow = true;
    heroCourseDetail.add(blk);
  }

  // Companion distant Queen / Khafre Pyramid on the far left misty horizon for iconic Giza skyline!
  const companionPyr = new THREE.Mesh(new THREE.ConeGeometry(44, 46, 4), pyramidFaceMat);
  companionPyr.rotation.y = Math.PI * 0.25;
  companionPyr.position.set(-148, 22.5, -96);
  companionPyr.castShadow = true;
  duskMonumentGroup.add(companionPyr);

  const smallPyr = new THREE.Mesh(new THREE.ConeGeometry(16, 15, 4), pyramidFaceMat);
  smallPyr.rotation.y = Math.PI * 0.25;
  smallPyr.position.set(82, 7.2, 46);
  smallPyr.castShadow = true;
  duskMonumentGroup.add(smallPyr);

  // Workers' Village mudbrick dwellings at the southern base + torch coordinates for dusk glow!
  const villageRand = mulberry32(616);
  const hutCount = 42;
  const hutGeo = new THREE.BoxGeometry(1, 1, 1);
  const hutMesh = new THREE.InstancedMesh(hutGeo, mudbrickMat, hutCount);
  const hutDummy = new THREE.Object3D();
  const torchPositions = [];

  for (let i = 0; i < hutCount; i++) {
    const row = Math.floor(i / 7);
    const col = i % 7;
    const hx = -58 + col * 11.5 + (villageRand() - 0.5) * 3.8;
    const hz = 76 + row * 7.8 + (villageRand() - 0.5) * 2.6;
    const hw = 3.2 + villageRand() * 2.8;
    const hh = 2.0 + villageRand() * 1.4;
    const hd = 2.8 + villageRand() * 2.4;
    hutDummy.position.set(hx, hh * 0.5, hz);
    hutDummy.scale.set(hw, hh, hd);
    hutDummy.rotation.y = (villageRand() - 0.5) * 0.25;
    hutDummy.updateMatrix();
    hutMesh.setMatrixAt(i, hutDummy.matrix);

    if (i % 3 === 0) {
      torchPositions.push({
        x: hx + hw * 0.55,
        y: 1.5,
        z: hz + hd * 0.55,
        igniteAt: 63.8 + villageRand() * 4.5,
        phase: villageRand() * 20,
      });
    }
  }
  hutMesh.castShadow = true;
  hutMesh.receiveShadow = true;
  hutMesh.instanceMatrix.needsUpdate = true;
  duskMonumentGroup.add(hutMesh);

  // =========================================================================
  // LIGHTING & SHADOW FRUSTUM SYNC HELPER
  // =========================================================================
  function applyMood(mood, t, shadowTarget, shadowSpan = 22) {
    renderer.toneMappingExposure = mood.exposure;
    fog.color.copy(mood.fogColor);
    fog.density = mood.fogDensity;

    hemiLight.color.copy(mood.hemiSky);
    hemiLight.groundColor.copy(mood.hemiGround);
    hemiLight.intensity = mood.hemiIntensity;

    sunLight.color.copy(mood.sunColor);
    sunLight.intensity = mood.sunIntensity;
    sunLight.target.position.copy(shadowTarget);
    sunLight.position.copy(shadowTarget).addScaledVector(mood.sunDir, 95);

    const sc = sunLight.shadow.camera;
    sc.left = -shadowSpan;
    sc.right = shadowSpan;
    sc.top = shadowSpan;
    sc.bottom = -shadowSpan;
    sc.far = 280;
    sc.updateProjectionMatrix();

    skyDome.position.copy(camera.position);
    const u = skyDome.material.uniforms;
    u.uZenith.value.copy(mood.zenith);
    u.uMidSky.value.copy(mood.midSky);
    u.uHorizon.value.copy(mood.horizon);
    u.uSunColor.value.copy(mood.sunColor);
    u.uSunDir.value.copy(mood.sunDir);
    u.uStarAlpha.value = mood.starAlpha;
    u.uTime.value = t;
  }

  return {
    renderer,
    scene,
    camera,
    applyMood,
    groups: {
      quarryGroup,
      nileGroup,
      rampFootGroup,
      pyramidRampGroup,
      terraceGroup,
      duskMonumentGroup,
    },
    props: {
      HERO_W,
      HERO_H,
      HERO_D,
      crackMesh,
      qHeroBlock,
      nileWater,
      bargeRig,
      nileHeroBlock,
      RAMP3_ANGLE,
      RAMP3_LEN,
      ramp3Rig,
      rfSledgeRig,
      rfHeroBlock,
      RAMP4_ANGLE,
      ramp4Rig,
      ramp4Track,
      ramp4HeroRig,
      ramp4Companions,
      tHeroBlock,
      mortarBed,
      pyramidion,
      electrumMat,
      HERO_COURSE_Y,
      HERO_COURSE_Z,
      heroCourseDetail,
      torchPositions,
    },
  };
}
