import * as THREE from "three";
import { WIDTH, HEIGHT, mulberry32, clamp } from "./utils.js";

/** Hand-chiseled softly beveled limestone block geometry */
function createChiseledBlockGeometry(w, h, d, seed = 11, wobble = 0.011) {
  const geo = new THREE.BoxGeometry(w, h, d, 5, 4, 4);
  const pos = geo.attributes.position;
  const rand = mulberry32(seed);
  const hw = w * 0.5;
  const hh = h * 0.5;
  const hd = d * 0.5;
  const bevel = Math.min(w, h, d) * 0.030;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const ax = Math.abs(x) / hw;
    const ay = Math.abs(y) / hh;
    const az = Math.abs(z) / hd;
    const edgeScore = (ax > 0.96 ? 1 : 0) + (ay > 0.96 ? 1 : 0) + (az > 0.96 ? 1 : 0);
    if (edgeScore >= 2) {
      const shrink = edgeScore === 3 ? bevel * 1.15 : bevel * 0.7;
      if (ax > 0.96) x -= Math.sign(x) * shrink;
      if (ay > 0.96) y -= Math.sign(y) * shrink;
      if (az > 0.96) z -= Math.sign(z) * shrink;
    }

    const n = (rand() - 0.5) * 2.0 * wobble;
    if (x < hw * 0.92) x += n * 0.48;
    y += n * 0.42;
    z += n * 0.48;

    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Custom GLSL Atmospheric Sky Dome with razor-crisp pinpoint twinkling stars (fixed Orion scale!) */
function createSkyDome() {
  const geo = new THREE.SphereGeometry(680, 40, 24);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uZenith: { value: new THREE.Color("#243A59") },
      uMidSky: { value: new THREE.Color("#697B94") },
      uHorizon: { value: new THREE.Color("#E8B48A") },
      uSunColor: { value: new THREE.Color("#FFD7A8") },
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

        vec3 col = mix(uHorizon, uMidSky, smoothstep(-0.02, 0.23, h));
        col = mix(col, uZenith, smoothstep(0.16, 0.72, h));

        // Soft warm horizon dust veil
        float haze = exp(-abs(d.y) * 10.0);
        col = mix(col, uHorizon * 1.05, haze * 0.32);

        // Sun scattering & subtle disc
        float sunCos = max(dot(d, normalize(uSunDir)), 0.0);
        float mie = pow(sunCos, 6.0) * 0.32 + pow(sunCos, 44.0) * 0.48;
        float disc = smoothstep(0.9982, 0.9995, sunCos);
        col += uSunColor * (mie + disc * 1.65);

        // Soft wispy desert cirrus streaks
        if (d.y > 0.04) {
          vec2 uv = d.xz / (d.y + 0.24);
          float c1 = noise2(uv * vec2(1.5, 3.2) + vec2(uTime * 0.007, 0.0));
          float c2 = noise2(uv * vec2(3.2, 6.4) - vec2(uTime * 0.005, 1.7));
          float cloud = smoothstep(0.57, 0.84, c1 * 0.65 + c2 * 0.35) * smoothstep(0.04, 0.22, d.y) * (1.0 - smoothstep(0.45, 0.85, d.y));
          vec3 cloudCol = mix(uHorizon * 1.06, uSunColor, 0.42 * pow(sunCos, 2.0));
          col = mix(col, cloudCol, cloud * 0.22);
        }

        // Delicate pinpoint twilight stars + crisp subtle Orion's Belt (2-3px pinpoint stars, never big blobs!)
        if (uStarAlpha > 0.01 && d.y > 0.09) {
          vec2 gridCoord = vec2(atan(d.z, d.x) * 115.0, d.y * 165.0);
          vec2 starGrid = floor(gridCoord);
          vec2 cellUv = fract(gridCoord) - 0.5;
          float rnd = hash21(starGrid);
          if (rnd > 0.964) {
            float dist = length(cellUv);
            float twinkle = 0.65 + 0.35 * sin(uTime * (2.2 + rnd * 4.0) + rnd * 40.0);
            float star = smoothstep(0.16, 0.015, dist) * twinkle * smoothstep(0.11, 0.36, d.y);
            col += vec3(0.96, 0.95, 1.0) * star * uStarAlpha * 0.92;
          }
          // Delicate pinpoint Orion's Belt tucked cleanly in upper-right twilight sky well clear of title!
          vec3 o1 = normalize(vec3(0.46, 0.25, -0.85));
          vec3 o2 = normalize(vec3(0.49, 0.268, -0.83));
          vec3 o3 = normalize(vec3(0.52, 0.286, -0.81));
          float ob = smoothstep(0.999993, 0.999999, dot(d, o1))
                   + smoothstep(0.999993, 0.999999, dot(d, o2))
                   + smoothstep(0.999993, 0.999999, dot(d, o3));
          float obGlow = pow(max(dot(d, o1), 0.0), 16000.0)
                       + pow(max(dot(d, o2), 0.0), 16000.0)
                       + pow(max(dot(d, o3), 0.0), 16000.0);
          col += vec3(1.0, 0.96, 0.88) * (ob * 1.05 + obGlow * 0.35) * uStarAlpha;
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return mesh;
}

/** Custom GLSL Nile River water with organic wave ripples, golden morning shimmer & barge V-wake */
function createNileWater() {
  const geo = new THREE.PlaneGeometry(240, 140, 1, 1);
  geo.rotateX(-Math.PI * 0.5);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uBargeX: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.55, 0.52, 0.65).normalize() },
      uSunColor: { value: new THREE.Color("#FFF2D2") },
      uSkyColor: { value: new THREE.Color("#85B5CE") },
      uHorizonColor: { value: new THREE.Color("#F3DEC2") },
      uFogColor: { value: new THREE.Color("#E4D4BA") },
      uFogDensity: { value: 0.0058 },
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

        // Multi-directional organic Nile water chop (avoids regular striped bars)
        float w1 = sin(p.x * 0.85 + p.y * 0.35 - t * 1.7 + sin(p.y * 0.65 - p.x * 0.25) * 1.3);
        float w2 = sin(p.y * 1.9 - p.x * 0.65 - t * 2.2);
        float w3 = cos(p.x * 3.1 + p.y * 2.3 + t * 2.9) * 0.55;
        vec3 n = normalize(vec3((w1 * 0.055 + w3 * 0.038), 1.0, (w2 * 0.068 - w3 * 0.032)));

        // V-shaped bow wake behind moving cargo barge
        float dx = (uBargeX + 4.9) - p.x;
        float az = abs(p.y);
        float wakeFoam = 0.0;
        if (dx > 0.0 && dx < 24.0) {
          float arm = abs(az - (0.95 + dx * 0.26));
          float vLine = exp(-arm * 1.75) * exp(-dx * 0.085);
          float innerRip = sin(dx * 3.2 - az * 4.0 - t * 4.2) * 0.5 + 0.5;
          wakeFoam = vLine * (0.45 + 0.55 * innerRip);
          n.z += sign(p.y) * vLine * 0.12;
          n = normalize(n);
        }

        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - max(dot(viewDir, n), 0.0), 3.0);
        vec3 deepWater = vec3(0.11, 0.26, 0.29);
        vec3 shallowWater = vec3(0.20, 0.38, 0.36);
        vec3 waterBase = mix(deepWater, shallowWater, smoothstep(8.0, -34.0, p.y));
        vec3 reflCol = mix(uSkyColor, uHorizonColor, 0.42);
        vec3 col = mix(waterBase, reflCol, clamp(0.24 + fresnel * 0.70, 0.0, 0.90));

        vec3 halfV = normalize(normalize(uSunDir) + viewDir);
        float spec = pow(max(dot(n, halfV), 0.0), 84.0) * 1.35 + pow(max(dot(n, halfV), 0.0), 16.0) * 0.20;
        col += uSunColor * spec;
        col = mix(col, vec3(0.96, 0.94, 0.88), clamp(wakeFoam * 0.62, 0.0, 0.74));

        float dist = length(cameraPosition - vWorldPos);
        float fogF = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
        col = mix(col, uFogColor, clamp(fogF, 0.0, 1.0));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return new THREE.Mesh(geo, mat);
}

/**
 * Build reusable wooden cedar sledge.
 * `withBlockStraps = true` adds snug rectangular rope lashings hugging the limestone block (NO floating hoops!).
 */
function createSledge(woodMat, ropeMat, withBlockStraps = true) {
  const g = new THREE.Group();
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

  const crossGeo = new THREE.BoxGeometry(0.24, 0.12, 1.56);
  for (const xOff of [-1.02, -0.34, 0.34, 1.02]) {
    const b = new THREE.Mesh(crossGeo, woodMat);
    b.position.set(xOff, 0.19, 0);
    b.castShadow = true;
    b.receiveShadow = true;
    g.add(b);
  }

  const towBar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.52, 10), woodMat);
  towBar.rotation.x = Math.PI * 0.5;
  towBar.position.set(1.55, 0.35, 0);
  towBar.castShadow = true;
  g.add(towBar);

  // Snug rectangular hemp rope lashings hugging the exact 1.72 x 1.12 x 1.24 limestone block!
  if (withBlockStraps) {
    const strapTop = new THREE.BoxGeometry(0.055, 0.04, 1.29);
    const strapSide = new THREE.BoxGeometry(0.055, 1.16, 0.04);
    for (const xOff of [-0.52, 0.36]) {
      const top = new THREE.Mesh(strapTop, ropeMat);
      top.position.set(xOff, 1.39, 0);
      g.add(top);
      for (const zS of [-0.635, 0.635]) {
        const side = new THREE.Mesh(strapSide, ropeMat);
        side.position.set(xOff, 0.81, zS);
        g.add(side);
      }
    }
  }

  return g;
}

/** Graceful drooping Egyptian date palm with arched curved fronds (never spiky cones!) */
function createDatePalm(trunkMat, leafMat, rand) {
  const g = new THREE.Group();
  const h = 5.4 + rand() * 3.4;
  const bend = (rand() - 0.5) * 1.5;
  const curve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(bend * 0.45, h * 0.58, (rand() - 0.5) * 0.6),
    new THREE.Vector3(bend, h, (rand() - 0.5) * 0.7)
  );
  const trunk = new THREE.Mesh(new THREE.TubeGeometry(curve, 8, 0.17, 7, false), trunkMat);
  g.add(trunk);

  const top = curve.getPoint(1);
  // Build arched drooping palm frond geometry using a smooth 3-point bezier ribbon!
  for (let i = 0; i < 9; i++) {
    const yaw = (i / 9) * Math.PI * 2 + rand() * 0.35;
    const len = 2.4 + rand() * 0.9;
    const fCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(len * 0.55, 0.75 + rand() * 0.35, 0),
      new THREE.Vector3(len, -0.55 - rand() * 0.35, 0)
    );
    const fGeo = new THREE.TubeGeometry(fCurve, 6, 0.14, 4, false);
    fGeo.scale(1.0, 0.42, 1.55);
    const fMesh = new THREE.Mesh(fGeo, leafMat);
    fMesh.position.copy(top);
    fMesh.rotation.y = yaw;
    g.add(fMesh);
  }
  return g;
}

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
  renderer.toneMappingExposure = 1.08;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const fog = new THREE.FogExp2("#C7A58C", 0.011);
  scene.fog = fog;

  const camera = new THREE.PerspectiveCamera(42, WIDTH / HEIGHT, 0.15, 950);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color("#C9A882");
  envScene.add(
    new THREE.Mesh(
      new THREE.SphereGeometry(20, 14, 10),
      new THREE.MeshBasicMaterial({ color: "#88B0D4", side: THREE.BackSide })
    )
  );
  const envSun = new THREE.Mesh(
    new THREE.SphereGeometry(3, 10, 8),
    new THREE.MeshBasicMaterial({ color: "#FFF2CE" })
  );
  envSun.position.set(12, 9, 8);
  envScene.add(envSun);
  scene.environment = pmrem.fromScene(envScene, 0.04).texture;
  pmrem.dispose();

  const hemiLight = new THREE.HemisphereLight("#88A4C8", "#6A533F", 0.8);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight("#FFD7A8", 2.5);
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

  const bounceLight = new THREE.DirectionalLight("#D9A066", 0.34);
  bounceLight.position.set(-10, -4, 12);
  scene.add(bounceLight);

  const skyDome = createSkyDome();
  scene.add(skyDome);

  // SHARED PBR MATERIALS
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
  const heroBlockMats = [heroMarkMat, limestoneMat, limestoneMat, limestoneMat, limestoneMat, limestoneMat];
  const quarryMat = new THREE.MeshStandardMaterial({
    map: textures.quarryMap,
    roughness: 0.92,
    metalness: 0.0,
  });
  const earthMat = new THREE.MeshStandardMaterial({
    map: textures.earthMap,
    roughness: 0.94,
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
    color: "#6A462B",
    roughness: 0.88,
  });
  const ropeMat = new THREE.MeshStandardMaterial({ color: "#B8935B", roughness: 0.95 });
  const mudbrickPlasterMat = new THREE.MeshStandardMaterial({
    color: "#C49C70",
    map: textures.sandMap,
    roughness: 0.94,
  });
  const mortarMat = new THREE.MeshStandardMaterial({ color: "#EDE5D2", roughness: 0.34, metalness: 0.04 });
  const pyramidFaceMat = new THREE.MeshStandardMaterial({
    map: textures.pyramidCourseMap,
    roughness: 0.78,
    metalness: 0.03,
  });
  const electrumMat = new THREE.MeshStandardMaterial({
    color: "#F3C75D",
    emissive: "#C47A1E",
    emissiveIntensity: 0.30,
    roughness: 0.24,
    metalness: 0.82,
  });
  const palmTrunkMat = new THREE.MeshStandardMaterial({ color: "#765336", roughness: 0.95 });
  const palmLeafMat = new THREE.MeshStandardMaterial({ color: "#4D693A", roughness: 0.86 });

  const HERO_W = 1.72;
  const HERO_H = 1.12;
  const HERO_D = 1.24;
  const heroGeo = createChiseledBlockGeometry(HERO_W, HERO_H, HERO_D, 17, 0.010);

  function makeHeroMesh() {
    const m = new THREE.Mesh(heroGeo, heroBlockMats);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }

  // =========================================================================
  // ACT 1: OPEN-AIR TURA LIMESTONE QUARRY AT DAWN (0.0 – 11.5s)
  // =========================================================================
  const quarryGroup = new THREE.Group();
  scene.add(quarryGroup);

  const qFloor = new THREE.Mesh(new THREE.BoxGeometry(36, 2, 26), quarryMat);
  qFloor.position.set(0, -1, -2);
  qFloor.receiveShadow = true;
  quarryGroup.add(qFloor);

  // Open-air stepped limestone cliffs on LEFT & BACK-LEFT, opening to rose-amber dawn sky on RIGHT!
  const cliffSpecs = [
    [-4.55, 1.35, -0.1, 6.1, 2.7, 4.6], // Immediate parent limestone wall (right edge x = -1.50)
    [-6.6, 3.6, -3.6, 8.8, 7.2, 6.2],
    [-1.4, 2.35, -5.6, 8.4, 4.7, 4.8], // Mid-back stepped quarry face
    [5.8, 1.35, -6.4, 7.6, 2.7, 4.2], // Lower right bench exposing open dawn sky above!
    [12.5, 2.6, -9.8, 9.5, 5.2, 5.5], // Far distant quarry rim
  ];
  for (let i = 0; i < cliffSpecs.length; i++) {
    const [cx, cy, cz, sx, sy, sz] = cliffSpecs[i];
    const m = new THREE.Mesh(createChiseledBlockGeometry(sx, sy, sz, 30 + i, 0.04), quarryMat);
    m.position.set(cx, cy, cz);
    m.castShadow = true;
    m.receiveShadow = true;
    quarryGroup.add(m);
  }

  // Subtle recessed warm-umber extraction seam crack (never sticking above the block!)
  const crackMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.055, HERO_H * 0.94, HERO_D * 0.98),
    new THREE.MeshStandardMaterial({ color: "#36281E", roughness: 0.98 })
  );
  crackMesh.position.set(-1.46, HERO_H * 0.47, 0);
  quarryGroup.add(crackMesh);

  // Dressed companion blocks resting in midground
  const sibling1 = new THREE.Mesh(createChiseledBlockGeometry(1.68, 1.1, 1.22, 44, 0.014), limestoneMat);
  sibling1.position.set(3.6, 0.55, -2.5);
  sibling1.rotation.y = 0.14;
  sibling1.castShadow = true;
  sibling1.receiveShadow = true;
  quarryGroup.add(sibling1);

  const sibling2 = new THREE.Mesh(createChiseledBlockGeometry(1.65, 1.08, 1.2, 45, 0.014), limestoneMat);
  sibling2.position.set(5.5, 0.54, -2.0);
  sibling2.rotation.y = -0.08;
  sibling2.castShadow = true;
  sibling2.receiveShadow = true;
  quarryGroup.add(sibling2);

  // Twin cedar skid beams waiting on quarry floor
  for (const zOff of [-0.46, 0.46]) {
    const skid = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.14, 0.18), woodMat);
    skid.position.set(1.05, 0.07, zOff);
    skid.castShadow = true;
    skid.receiveShadow = true;
    quarryGroup.add(skid);
  }
  const qFulcrum = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.1, 10), darkWoodMat);
  qFulcrum.rotation.x = Math.PI * 0.5;
  qFulcrum.position.set(-1.62, 0.11, 0);
  qFulcrum.castShadow = true;
  quarryGroup.add(qFulcrum);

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

  // Far Nile alluvial shore + smooth sculpted rolling desert escarpment (NO fake pointy cone pyramids!)
  const farBank = new THREE.Mesh(new THREE.BoxGeometry(260, 2.2, 24), sandMat);
  farBank.position.set(10, 0.5, -42);
  nileGroup.add(farBank);

  const bluffGeo = new THREE.PlaneGeometry(260, 42, 48, 8);
  bluffGeo.rotateX(-Math.PI * 0.5);
  {
    const p = bluffGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const z = p.getZ(i);
      const backMask = clamp((-z + 18) / 36, 0, 1);
      const ridge = (Math.sin(x * 0.045) * 2.8 + Math.cos(x * 0.09 + 1.2) * 1.4 + 4.2) * backMask * backMask;
      p.setY(i, ridge);
    }
    bluffGeo.computeVertexNormals();
  }
  const farBluffs = new THREE.Mesh(bluffGeo, sandMat);
  farBluffs.position.set(10, 1.4, -56);
  nileGroup.add(farBluffs);

  const bankRand = mulberry32(211);
  // Graceful arched Nile date palms along far bank
  for (let i = 0; i < 18; i++) {
    const palm = createDatePalm(palmTrunkMat, palmLeafMat, bankRand);
    palm.position.set(-58 + i * 7.2 + (bankRand() - 0.5) * 2.5, 1.3, -33 - bankRand() * 6);
    palm.scale.setScalar(0.82 + bankRand() * 0.42);
    nileGroup.add(palm);
  }
  // Distant misty Giza plateau & half-built Great Pyramid silhouette far on right horizon
  const distantPyramid = new THREE.Mesh(
    new THREE.CylinderGeometry(8, 22, 13, 4),
    new THREE.MeshStandardMaterial({ color: "#DFC8A2", roughness: 0.92 })
  );
  distantPyramid.rotation.y = Math.PI * 0.25;
  distantPyramid.position.set(66, 7.6, -86);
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

  for (const zOff of [-0.52, 0.52]) {
    const cradle = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.2, 0.22), darkWoodMat);
    cradle.position.set(1.15, 0.68, zOff);
    cradle.castShadow = true;
    bargeRig.add(cradle);
  }
  const nileHeroBlock = makeHeroMesh();
  nileHeroBlock.position.set(1.15, 0.78 + HERO_H * 0.5, 0);
  bargeRig.add(nileHeroBlock);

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

  const stanchion = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.10, 1.65, 8), darkWoodMat);
  stanchion.position.set(-4.5, 1.4, -0.1);
  stanchion.castShadow = true;
  bargeRig.add(stanchion);

  // =========================================================================
  // ACT 3: WETTED-SAND RAMP FOOT & CEDAR SLEDGE (23.5 – 37.5s)
  // =========================================================================
  const rampFootGroup = new THREE.Group();
  scene.add(rampFootGroup);

  const rfDesert = new THREE.Mesh(new THREE.PlaneGeometry(280, 240), sandMat);
  rfDesert.rotation.x = -Math.PI * 0.5;
  rfDesert.position.set(15, -0.15, -35);
  rfDesert.receiveShadow = true;
  rampFootGroup.add(rfDesert);

  const RAMP3_ANGLE = THREE.MathUtils.degToRad(5.2);
  const ramp3Rig = new THREE.Group();
  ramp3Rig.rotation.z = RAMP3_ANGLE;
  rampFootGroup.add(ramp3Rig);

  const RAMP3_LEN = 22;
  const ramp3Deck = new THREE.Mesh(new THREE.BoxGeometry(RAMP3_LEN, 0.5, 6.4), rampSandMat);
  ramp3Deck.position.set(2.0, -0.25, 0);
  ramp3Deck.receiveShadow = true;
  ramp3Rig.add(ramp3Deck);

  // Low sun-baked mudbrick curbs (foreground curb low so wet sand & sledge runners stay 100% visible!)
  const backCurb = new THREE.Mesh(new THREE.BoxGeometry(RAMP3_LEN, 0.85, 0.55), mudbrickPlasterMat);
  backCurb.position.set(2.0, 0.22, -3.45);
  backCurb.castShadow = true;
  backCurb.receiveShadow = true;
  ramp3Rig.add(backCurb);

  const frontCurb = new THREE.Mesh(new THREE.BoxGeometry(RAMP3_LEN, 0.34, 0.45), mudbrickPlasterMat);
  frontCurb.position.set(2.0, 0.02, 3.45);
  frontCurb.receiveShadow = true;
  ramp3Rig.add(frontCurb);

  // Spare terracotta water amphorae along back ramp curb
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
  for (const [jx, jz] of [[-2.5, -2.55], [-1.85, -2.42], [2.4, -2.55], [5.8, -2.48]]) {
    const jar = new THREE.Mesh(jarGeo, jarMat);
    jar.position.set(jx, 0.0, jz);
    jar.castShadow = true;
    ramp3Rig.add(jar);
  }

  // Hero Cedar Sledge + Hero Block on Act 3 Ramp (with snug rectangular lashings!)
  const rfSledgeRig = new THREE.Group();
  ramp3Rig.add(rfSledgeRig);
  rfSledgeRig.add(createSledge(woodMat, ropeMat, true));

  const rfHeroBlock = makeHeroMesh();
  rfHeroBlock.position.set(-0.08, 0.25 + HERO_H * 0.5, 0);
  rfSledgeRig.add(rfHeroBlock);

  // Towering stepped Great Pyramid under construction right in the background sightline!
  const bgPyrGroup = new THREE.Group();
  bgPyrGroup.position.set(-22, -0.5, -56);
  rampFootGroup.add(bgPyrGroup);
  for (let tier = 0; tier < 15; tier++) {
    const side = 62 - tier * 3.5;
    const h = 2.1;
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

  const nileStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(400, 18),
    new THREE.MeshStandardMaterial({ color: "#4D7265", roughness: 0.7 })
  );
  nileStrip.rotation.x = -Math.PI * 0.5;
  nileStrip.position.set(40, 0.15, -140);
  pyramidRampGroup.add(nileStrip);

  // Monumental half-built Great Pyramid built from InstancedMesh limestone blocks (budgeted ~1,450 blocks for fast crisp renders!)
  {
    const rand4 = mulberry32(414);
    const tiers = 22;
    const courseH = 1.45;
    const blockW = 2.85;
    const matrices = [];
    const colors = [];
    const dummy = new THREE.Object3D();
    const tmpCol = new THREE.Color();

    for (let tier = 0; tier < tiers; tier++) {
      const halfSpan = 34 - tier * 1.15;
      const y = tier * courseH + courseH * 0.5;
      const countPerSide = Math.max(4, Math.floor((halfSpan * 2) / blockW));
      const step = (halfSpan * 2) / countPerSide;

      for (let i = 0; i < countPerSide; i++) {
        const offset = -halfSpan + step * (i + 0.5);
        const rimPoints = [
          [offset, halfSpan],
          [offset, -halfSpan],
          [halfSpan, offset],
          [-halfSpan, offset],
        ];
        for (const [bx, bz] of rimPoints) {
          dummy.position.set(bx + (rand4() - 0.5) * 0.06, y, bz + (rand4() - 0.5) * 0.06);
          dummy.scale.set(
            step * 0.485 + (rand4() - 0.5) * 0.04,
            courseH * 0.49,
            step * 0.485 + (rand4() - 0.5) * 0.04
          );
          dummy.rotation.set(0, 0, 0);
          dummy.updateMatrix();
          matrices.push(dummy.matrix.clone());

          if (tier < 5) {
            tmpCol.setRGB(0.92 + (rand4() - 0.5) * 0.06, 0.87 + (rand4() - 0.5) * 0.06, 0.76 + (rand4() - 0.5) * 0.06);
          } else {
            tmpCol.setRGB(0.84 + (rand4() - 0.5) * 0.11, 0.75 + (rand4() - 0.5) * 0.10, 0.60 + (rand4() - 0.5) * 0.09);
          }
          colors.push(tmpCol.clone());
        }
      }
    }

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

  // Broad monumental earthen construction Ramp climbing across the sunlit pyramid flank!
  const RAMP4_ANGLE = THREE.MathUtils.degToRad(11.5);
  const ramp4Rig = new THREE.Group();
  ramp4Rig.position.set(-4, 0, 32.5);
  ramp4Rig.rotation.y = 0.22;
  pyramidRampGroup.add(ramp4Rig);

  const embShape = new THREE.Shape();
  embShape.moveTo(-46, 0);
  embShape.lineTo(36, 0);
  embShape.lineTo(36, 16.8);
  embShape.closePath();
  const embGeo = new THREE.ExtrudeGeometry(embShape, { depth: 7.4, bevelEnabled: false });
  embGeo.translate(0, 0, -3.7);
  // Use packed earth material with clean world-scaled UVs (no vertical wood-stripe distortion!)
  const embMesh = new THREE.Mesh(embGeo, earthMat);
  embMesh.castShadow = true;
  embMesh.receiveShadow = true;
  ramp4Rig.add(embMesh);

  const ramp4Track = new THREE.Group();
  ramp4Track.position.set(-46, 0, 0);
  ramp4Track.rotation.z = RAMP4_ANGLE;
  ramp4Rig.add(ramp4Track);

  const ramp4Surface = new THREE.Mesh(new THREE.BoxGeometry(84, 0.22, 7.2), sandMat);
  ramp4Surface.position.set(42, 0.05, 0);
  ramp4Surface.receiveShadow = true;
  ramp4Track.add(ramp4Surface);

  for (const zP of [-3.65, 3.65]) {
    const parapet = new THREE.Mesh(new THREE.BoxGeometry(84, 0.65, 0.48), mudbrickPlasterMat);
    parapet.position.set(42, 0.34, zP);
    parapet.castShadow = true;
    ramp4Track.add(parapet);
  }

  const ramp4HeroRig = new THREE.Group();
  ramp4Track.add(ramp4HeroRig);
  ramp4HeroRig.add(createSledge(woodMat, ropeMat, true));
  const p4HeroBlock = makeHeroMesh();
  p4HeroBlock.position.set(-0.08, 0.25 + HERO_H * 0.5, 0);
  ramp4HeroRig.add(p4HeroBlock);

  const ramp4Companions = [];
  for (let i = 0; i < 4; i++) {
    const cRig = new THREE.Group();
    const hasCargo = i < 3;
    cRig.add(createSledge(woodMat, ropeMat, hasCargo));
    if (hasCargo) {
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

  const tDeck = new THREE.Mesh(new THREE.BoxGeometry(28, 3.2, 12), limestoneMat);
  tDeck.position.set(3.5, -1.6, -2.5);
  tDeck.receiveShadow = true;
  terraceGroup.add(tDeck);

  for (let s = 1; s <= 5; s++) {
    const stepLedge = new THREE.Mesh(new THREE.BoxGeometry(30, 1.2, 2.2), limestoneMat);
    stepLedge.position.set(3.5, -s * 1.2 - 0.6, 3.5 + s * 0.95);
    stepLedge.receiveShadow = true;
    terraceGroup.add(stepLedge);
  }

  // Backing inner masonry (leaving far left open so golden sky & far-below desert convey dizzying altitude!)
  for (let i = -1; i <= 5; i++) {
    const backBlk = new THREE.Mesh(createChiseledBlockGeometry(1.85, 1.22, 1.6, 120 + i, 0.016), quarryMat);
    backBlk.position.set(i * 1.88, 0.61, -1.48);
    backBlk.castShadow = true;
    backBlk.receiveShadow = true;
    terraceGroup.add(backBlk);
  }

  // Already-placed gleaming white Tura casing stones starting cleanly at x = 0.0!
  for (let i = 0; i < 6; i++) {
    const cBlk = new THREE.Mesh(createChiseledBlockGeometry(1.72, HERO_H, HERO_D, 140 + i, 0.008), limestoneMat);
    cBlk.position.set(0.86 + i * 1.728, HERO_H * 0.5, 0);
    cBlk.castShadow = true;
    cBlk.receiveShadow = true;
    terraceGroup.add(cBlk);
  }

  const mortarBed = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.026, 1.22), mortarMat);
  mortarBed.position.set(-1.12, 0.013, 0);
  mortarBed.receiveShadow = true;
  terraceGroup.add(mortarBed);

  const tHeroBlock = makeHeroMesh();
  tHeroBlock.position.set(-1.55, HERO_H * 0.5 + 0.02, 0);
  terraceGroup.add(tHeroBlock);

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

  const duneGeo = new THREE.PlaneGeometry(760, 760, 72, 72);
  duneGeo.rotateX(-Math.PI * 0.5);
  {
    const p = duneGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const z = p.getZ(i);
      const r = Math.hypot(x, z);
      const duneMask = clamp((r - 72) / 55, 0, 1);
      const h =
        (Math.sin(x * 0.026 + z * 0.014) * 4.8 +
          Math.cos(z * 0.032 - x * 0.014) * 3.4 +
          Math.sin(x * 0.07 + z * 0.055) * 1.1) *
        duneMask;
      p.setY(i, h);
    }
    duneGeo.computeVertexNormals();
  }
  const duskDunes = new THREE.Mesh(duneGeo, sandMat);
  duskDunes.receiveShadow = true;
  duskMonumentGroup.add(duskDunes);

  // GREAT PYRAMID OF GIZA (118m base x 75m height, gleaming white Tura limestone + Electrum Capstone!)
  const PYR_HALF_BASE = 59.0;
  const PYR_HEIGHT = 75.0;
  const PYR_CAP_H = 5.6;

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

  const capGeo = new THREE.ConeGeometry(mainRadiusTop * 1.006, PYR_CAP_H, 4);
  capGeo.rotateY(Math.PI * 0.25);
  const pyramidion = new THREE.Mesh(capGeo, electrumMat);
  pyramidion.position.set(0, mainH + PYR_CAP_H * 0.5, 0);
  pyramidion.castShadow = true;
  duskMonumentGroup.add(pyramidion);

  // Hero Course Detail on front slope — seamlessly retracts inside pyramid body as camera pulls past dist > 26m!
  const HERO_COURSE_Y = 44.0;
  const HERO_COURSE_Z = PYR_HALF_BASE * (1 - HERO_COURSE_Y / PYR_HEIGHT);
  const heroCourseDetail = new THREE.Group();
  heroCourseDetail.position.set(0, HERO_COURSE_Y, HERO_COURSE_Z);
  duskMonumentGroup.add(heroCourseDetail);

  const dLedge = new THREE.Mesh(new THREE.BoxGeometry(16, 0.55, 2.2), limestoneMat);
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

  // Companion Giza Pyramid (Khafre silhouette) gracefully composed on the distant left horizon
  const companionPyr = new THREE.Mesh(new THREE.ConeGeometry(46, 48, 4), pyramidFaceMat);
  companionPyr.rotation.y = Math.PI * 0.25;
  companionPyr.position.set(-142, 23.5, -88);
  companionPyr.castShadow = true;
  duskMonumentGroup.add(companionPyr);

  // Workers' Village mudbrick plaster dwellings tucked organically along lower plateau base
  const villageRand = mulberry32(616);
  const hutCount = 44;
  const hutGeo = new THREE.BoxGeometry(1, 1, 1);
  const hutMesh = new THREE.InstancedMesh(hutGeo, mudbrickPlasterMat, hutCount);
  const hutDummy = new THREE.Object3D();
  const torchPositions = [];

  for (let i = 0; i < hutCount; i++) {
    const row = Math.floor(i / 8);
    const col = i % 8;
    const hx = -82 + col * 10.5 + (villageRand() - 0.5) * 4.2;
    const hz = 76 + row * 7.5 + (villageRand() - 0.5) * 2.8;
    const hw = 2.6 + villageRand() * 2.4;
    const hh = 1.6 + villageRand() * 1.2;
    const hd = 2.4 + villageRand() * 2.2;
    hutDummy.position.set(hx, hh * 0.5, hz);
    hutDummy.scale.set(hw, hh, hd);
    hutDummy.rotation.y = (villageRand() - 0.5) * 0.3;
    hutDummy.updateMatrix();
    hutMesh.setMatrixAt(i, hutDummy.matrix);

    if (i % 3 === 0) {
      torchPositions.push({
        x: hx + hw * 0.55,
        y: 1.35,
        z: hz + hd * 0.55,
        igniteAt: 64.2 + villageRand() * 4.2,
        phase: villageRand() * 20,
      });
    }
  }
  hutMesh.castShadow = true;
  hutMesh.receiveShadow = true;
  hutMesh.instanceMatrix.needsUpdate = true;
  duskMonumentGroup.add(hutMesh);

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
