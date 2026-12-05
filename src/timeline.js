import * as THREE from "three";
import {
  clamp,
  lerp,
  smoothstep,
  smootherstep,
  easeOutCubic,
  dampedImpulse,
  bellPulse,
  heaveProgress,
  project3D,
} from "./utils.js";
import { getMoodAt } from "./palette.js";

const _target = new THREE.Vector3();
const _wTmp = new THREE.Vector3();

/**
 * Refined 6-act deterministic choreography (0.0s -> 72.0s).
 */
export function createTimeline(world, painter, textures) {
  const { renderer, scene, camera, applyMood, groups, props } = world;
  const { HERO_W, HERO_H, HERO_D } = props;

  function setOnlyGroup(activeGroup) {
    for (const g of Object.values(groups)) {
      g.visible = g === activeGroup;
    }
  }

  // =========================================================================
  // ACT 1: LEPAS DARI TEBING (0.0s – 11.5s) — Open-Air Dawn Quarry
  // =========================================================================
  function renderAct1(t, mood) {
    setOnlyGroup(groups.quarryGroup);

    const strikes = [1.2, 2.45, 3.7];
    let malletSwing = 0.25;
    for (const st of strikes) {
      if (t >= st - 0.65 && t < st) {
        const u = (t - (st - 0.65)) / 0.65;
        malletSwing = u < 0.72 ? smoothstep(0, 0.72, u) : 1 - Math.pow((u - 0.72) / 0.28, 2.2);
      } else if (t >= st && t < st + 0.35) {
        malletSwing = 0.08 * Math.sin(((t - st) / 0.35) * Math.PI);
      }
    }

    const shakeX =
      dampedImpulse(t, 1.2, 36, 12) * 0.018 +
      dampedImpulse(t, 2.45, 38, 12) * 0.024 +
      dampedImpulse(t, 3.7, 34, 10) * 0.045 +
      dampedImpulse(t, 6.8, 22, 8) * 0.055;
    const shakeY =
      Math.abs(dampedImpulse(t, 3.7, 30, 11)) * 0.02 +
      dampedImpulse(t, 6.8, 20, 7) * 0.04;

    const crackScaleX = 0.35 + smoothstep(1.18, 1.35, t) * 0.55 + smoothstep(2.42, 2.6, t) * 0.75 + smoothstep(3.68, 3.9, t) * 1.3;
    props.crackMesh.scale.set(crackScaleX, 1, 1);
    props.crackMesh.visible = t < 4.95;

    const leverU = smootherstep(4.65, 6.8, t);
    const tiltArc = Math.sin(leverU * Math.PI) * -0.075;
    const bx = lerp(-0.56, 0.42, leverU) + dampedImpulse(t, 3.7, 28, 12) * 0.015;
    const by =
      lerp(HERO_H * 0.5, HERO_H * 0.5 + 0.14, easeOutCubic(clamp((leverU - 0.32) / 0.68))) +
      Math.sin(leverU * Math.PI) * 0.08 +
      dampedImpulse(t, 6.8, 24, 9) * 0.02;

    props.qHeroBlock.position.set(bx, by, 0);
    props.qHeroBlock.rotation.set(0, 0, tiltArc);

    const markP = smootherstep(8.05, 10.45, t);
    textures.updateHeroMark(markP);

    const panU = smootherstep(4.3, 8.2, t);
    camera.fov = lerp(40, 36, panU);
    camera.updateProjectionMatrix();
    camera.position.set(
      lerp(1.45, 2.55, panU) + shakeX,
      lerp(1.62, 1.44, panU) + shakeY,
      lerp(4.45, 3.15, panU)
    );
    _target.set(lerp(-0.15, 0.85, panU), lerp(0.88, 0.74, panU), -0.2);
    camera.lookAt(_target);

    applyMood(mood, t, _target, 14);
    renderer.render(scene, camera);

    // 2D Painterly Overlay
    painter.clear();
    painter.drawSunbeams(mood, 820, -40, 2.18, 3, 0.18, t);

    // Distant silhouetted quarry mason on upper right bench
    painter.drawWorker(camera, mood, {
      wx: 4.5,
      wy: 2.7,
      wz: -5.4,
      facing: -1,
      lean: 0.16 + Math.sin(t * 2.8) * 0.12,
      armAngle: 0.6 + Math.sin(t * 2.8) * 0.55,
      forearmAngle: -0.4,
      hasHeadcloth: true,
      wind: t,
      alpha: 0.72,
      sunSide: 1,
    });

    // Quarry Stonecutter working bronze chisel & acacia mallet (0.0 -> 4.65s)
    if (t < 4.7) {
      const aCut = 1 - smoothstep(4.1, 4.65, t);
      const chiselPos = { x: -1.44, y: 1.15, z: 0.16 };
      const chTip = project3D(camera, chiselPos.x, chiselPos.y, chiselPos.z);
      const malletHand = {
        x: chTip.x - chTip.scale * (0.44 + malletSwing * 0.08),
        y: chTip.y - chTip.scale * (0.28 + malletSwing * 0.42),
      };
      painter.drawWorker(camera, mood, {
        wx: -2.25,
        wy: 0.0,
        wz: 0.45,
        facing: 1,
        lean: 0.22 - malletSwing * 0.16,
        crouch: 0.12,
        stride: 0.45,
        handTarget: malletHand,
        hasHeadcloth: true,
        wind: t,
        alpha: aCut,
        sunSide: 1,
      });
    }

    painter.drawQuarryChiselAction(camera, mood, t, { x: -1.44, y: 1.15, z: 0.16 }, malletSwing, strikes);

    // Two Workers Levering Block onto Wooden Skids (4.1 -> 7.9s)
    if (t > 4.0 && t < 7.95) {
      const aLev = smoothstep(4.0, 4.55, t) * (1 - smoothstep(7.2, 7.9, t));
      const pressDown = smoothstep(4.65, 6.7, t);
      const fulcrumWorld = { x: bx - HERO_W * 0.5 + 0.02, y: by - HERO_H * 0.38, z: 0.25 };
      const handWorld = {
        x: lerp(-2.35, -1.85, pressDown),
        y: lerp(1.52, 0.78, pressDown),
        z: 0.45,
      };
      const hp = project3D(camera, handWorld.x, handWorld.y, handWorld.z);

      painter.drawWorker(camera, mood, {
        wx: -2.45 + pressDown * 0.28,
        wy: 0.0,
        wz: -0.35,
        facing: 1,
        lean: 0.18 + pressDown * 0.42,
        crouch: 0.1 + pressDown * 0.25,
        stride: 0.55,
        handTarget: { x: hp.x - 16, y: hp.y - 12 },
        hasHeadcloth: false,
        wind: t,
        alpha: aLev * 0.9,
        sunSide: 1,
      });

      painter.drawWoodenLever(camera, mood, fulcrumWorld, hp.x, hp.y, bellPulse(t, 4.7, 5.7, 6.8) * 0.85);

      painter.drawWorker(camera, mood, {
        wx: -2.18 + pressDown * 0.32,
        wy: 0.0,
        wz: 0.52,
        facing: 1,
        lean: 0.22 + pressDown * 0.46,
        crouch: 0.12 + pressDown * 0.28,
        stride: 0.6,
        handTarget: { x: hp.x, y: hp.y },
        hasHeadcloth: true,
        wind: t,
        alpha: aLev,
        sunSide: 1,
      });
    }

    painter.drawDustPuff(camera, bx + 0.3, 0.15, 0.55, t - 6.8, 1.35, 78, [242, 226, 198], 0.55);

    if (t > 7.45 && t < 11.2) {
      const enterA = smoothstep(7.45, 8.0, t) * (1 - smoothstep(10.55, 11.1, t));
      painter.drawForemanBrush(camera, mood, { x: bx, y: by, z: 0 }, HERO_W, HERO_H, HERO_D, markP, enterA);
    }

    painter.drawAmbientDust(t, mood, 0.85, 0.85);
    painter.drawCinematicFinish(t, mood);
  }

  // =========================================================================
  // ACT 2: MENYEBERANGI NIL (11.5s – 23.5s) — Bright Morning Nile Crossing
  // =========================================================================
  function renderAct2(t, mood) {
    setOnlyGroup(groups.nileGroup);
    textures.updateHeroMark(1.0);

    const lt = t - 11.5;
    const oarTimes = [12.4, 15.2, 18.0, 20.8];
    let surge = 0;
    for (const ot of oarTimes) {
      if (t > ot) surge += 0.35 * smoothstep(0, 1.4, t - ot);
    }
    const bargeX = -7.5 + lt * 1.15 + surge;
    const bobY = Math.sin(t * 1.55) * 0.065;
    const pitchZ = Math.cos(t * 1.55) * 0.015;
    const rollX = Math.sin(t * 1.15 + 0.7) * 0.014;

    props.bargeRig.position.set(bargeX, bobY, 0);
    props.bargeRig.rotation.set(rollX, 0, pitchZ);

    const wu = props.nileWater.material.uniforms;
    wu.uTime.value = t;
    wu.uBargeX.value = bargeX;
    wu.uSunDir.value.copy(mood.sunDir);
    wu.uSunColor.value.copy(mood.sunColor);
    wu.uSkyColor.value.copy(mood.midSky);
    wu.uHorizonColor.value.copy(mood.horizon);
    wu.uFogColor.value.copy(mood.fogColor);
    wu.uFogDensity.value = mood.fogDensity;

    camera.fov = 38;
    camera.updateProjectionMatrix();
    const camTrackX = bargeX + lerp(7.6, 5.8, lt / 12.0);
    camera.position.set(camTrackX, 2.35 + Math.sin(t * 0.8) * 0.08, lerp(8.5, 7.7, lt / 12.0));
    _target.set(bargeX + 0.75, 1.35, -0.4);
    camera.lookAt(_target);

    applyMood(mood, t, _target, 22);
    renderer.render(scene, camera);

    // 2D Painterly Overlay
    painter.clear();
    painter.drawBirds(t, 6, 222, 62, 200, 1, true);

    const cycleDur = 2.8;
    const phase = (((t - 12.4) % cycleDur) + cycleDur) % cycleDur / cycleDur;
    const pullStroke = phase < 0.48 ? smoothstep(0.0, 0.48, phase) : 1 - smoothstep(0.48, 0.96, phase);
    const bladeDip = phase < 0.45 ? 0.0 : Math.sin(((phase - 0.45) / 0.55) * Math.PI) * 0.55;

    let splashAge = -1;
    for (const ot of oarTimes) {
      const dt = t - ot;
      if (dt >= 0 && dt < 1.35) splashAge = dt;
    }

    const helmWorld = { x: bargeX - 4.3, y: 0.65 + bobY, z: 0.0 };
    const helmGrip = project3D(camera, bargeX - 4.7, 1.75 + bobY, 0.25);
    const helmRes = painter.drawWorker(camera, mood, {
      wx: helmWorld.x,
      wy: helmWorld.y,
      wz: helmWorld.z,
      facing: 1,
      lean: 0.08 + Math.sin(t * 0.9) * 0.04,
      stride: 0.35,
      handTarget: { x: helmGrip.x, y: helmGrip.y },
      hasHeadcloth: true,
      wind: t,
      sunSide: 1,
    });
    if (helmRes) {
      painter.drawNileOar(camera, helmRes.hx, helmRes.hy, { x: bargeX - 6.8, y: 0.02, z: 0.65 }, -1);
    }

    const rowerLocalX = [-2.4, -0.65, 2.55, 3.65];
    for (let i = 0; i < rowerLocalX.length; i++) {
      const rx = bargeX + rowerLocalX[i];
      const ry = 0.62 + bobY + rowerLocalX[i] * pitchZ;
      const rz = 1.25;
      const leanBack = lerp(-0.34, 0.30, pullStroke);
      const bladeX = rx + lerp(1.65, -1.25, pullStroke);
      const bladeY = 0.04 + bladeDip;
      const bladeZ = 2.75;

      const oarHandle = project3D(camera, rx + lerp(-0.35, 0.35, pullStroke), ry + 0.92 - bladeDip * 0.25, rz + 0.15);
      const res = painter.drawWorker(camera, mood, {
        wx: rx,
        wy: ry,
        wz: rz,
        facing: -1,
        lean: leanBack,
        seated: true,
        handTarget: { x: oarHandle.x, y: oarHandle.y },
        hasHeadcloth: i % 2 === 0,
        wind: t,
        sunSide: 1,
      });
      if (res) {
        painter.drawNileOar(camera, res.hx, res.hy, { x: bladeX, y: bladeY, z: bladeZ }, splashAge - i * 0.04);
      }
    }

    painter.drawForegroundPapyrus(t, lt, mood);
    painter.drawAmbientDust(t, mood, 0.42, 0.7);
    painter.drawCinematicFinish(t, mood);
  }

  // =========================================================================
  // ACT 3: PASIR BASAH & TALI TEGANG (23.5s – 37.5s) — Blazing Midday Ramp
  // =========================================================================
  function renderAct3(t, mood) {
    setOnlyGroup(groups.rampFootGroup);
    textures.updateHeroMark(1.0);

    // 3 powerful synchronized heave cycles with bold forward travel across the frame!
    const cycles = [
      { start: 27.6, peak: 28.35, end: 30.0, dist: 1.85 },
      { start: 30.55, peak: 31.3, end: 33.15, dist: 2.05 },
      { start: 33.55, peak: 34.4, end: 37.1, dist: 2.25 },
    ];
    const { total: slideDist, strain } = heaveProgress(t, cycles);
    const sledgeLocalX = -4.2 + slideDist;
    const shudder =
      dampedImpulse(t, 27.65, 34, 9) * 0.016 +
      dampedImpulse(t, 30.6, 34, 9) * 0.015 +
      dampedImpulse(t, 33.6, 34, 9) * 0.014;

    props.rfSledgeRig.position.set(sledgeLocalX + shudder, 0.0, 0);

    const toU = (lx) => clamp((lx + 9.0) / props.RAMP3_LEN, 0, 1);
    const pour1 = bellPulse(t, 24.15, 25.3, 27.05);
    const pour2 = bellPulse(t, 30.1, 30.85, 31.85);
    const pourActive = Math.max(pour1, pour2);

    const wetMin = toU(-3.6);
    const wetAdvance1 = smoothstep(24.25, 26.8, t) * 2.9;
    const wetAdvance2 = smoothstep(30.15, 31.85, t) * 3.6;
    const wetMax = toU(-2.3 + wetAdvance1 + wetAdvance2 + slideDist * 0.55);
    const trackEnd = toU(sledgeLocalX + 1.0);
    textures.updateRampSand(wetMin, wetMax, trackEnd, pourActive);

    const cosA = Math.cos(props.RAMP3_ANGLE);
    const sinA = Math.sin(props.RAMP3_ANGLE);
    const rampToWorld = (lx, ly, lz) => ({
      x: lx * cosA - ly * sinA,
      y: lx * sinA + ly * cosA,
      z: lz,
    });

    // Semi-anchored dolly camera (tracks at only ~42% speed!) so the sledge & pullers VISIBLY SURGE forward across screen!
    // Elevated slightly (y + 1.75) so the darkened wet sand, runner ruts, pouring water & distant rising pyramid are ALL crystal clear!
    const anchorLx = lerp(-3.6, -1.0, clamp((t - 23.5) / 14.0)) + slideDist * 0.42;
    const camRef = rampToWorld(anchorLx, 0.85, 0);
    camera.fov = 40;
    camera.updateProjectionMatrix();
    camera.position.set(camRef.x + 7.2, camRef.y + 1.78, 5.15);
    _target.set(camRef.x + 1.0, camRef.y + 0.55, -0.35);
    camera.lookAt(_target);

    applyMood(mood, t, _target, 22);
    renderer.render(scene, camera);

    // 2D Painterly Overlay
    painter.clear();
    painter.drawSunbeams(mood, 640, -40, 1.92, 3, 0.16, t);

    // 1. Two Teams of 3 Articulated Rope-Pullers (back rank first, then water-pourer + front rank!)
    const ropeTension = clamp(smoothstep(27.0, 27.3, t) * (0.58 + 0.42 * strain));
    const backRopePts = [];
    const frontRopePts = [];

    const towBack = rampToWorld(sledgeLocalX + 1.55, 0.36, -0.58);
    const towFront = rampToWorld(sledgeLocalX + 1.55, 0.36, 0.58);
    backRopePts.push(project3D(camera, towBack.x, towBack.y, towBack.z));
    frontRopePts.push(project3D(camera, towFront.x, towFront.y, towFront.z));

    const pullerOffsets = [3.65, 5.2, 6.75];
    for (let i = 0; i < pullerOffsets.length; i++) {
      const px = sledgeLocalX + pullerOffsets[i];
      const pw = rampToWorld(px, 0, -0.85);
      const strideWalk = Math.sin(slideDist * 3.4 + i * 1.2) * 0.72;
      const leanVal = 0.14 + ropeTension * 0.42 + strain * 0.22;
      const hW = rampToWorld(px + 0.15, 0.96 - strain * 0.16, -0.62);
      const hP = project3D(camera, hW.x, hW.y, hW.z);
      const res = painter.drawWorker(camera, mood, {
        wx: pw.x,
        wy: pw.y,
        wz: pw.z,
        facing: 1,
        lean: leanVal,
        crouch: 0.10 + strain * 0.24,
        stride: strideWalk,
        handTarget: { x: hP.x, y: hP.y },
        hasHeadcloth: i !== 1,
        wind: t * 1.4,
        sunSide: 1,
      });
      if (res) backRopePts.push({ x: res.hx, y: res.hy });
    }
    painter.drawHempRope(backRopePts, ropeTension, t, 3.4);

    // 2. Water-Pourer crouched ahead of the curved runners (leaving hero block's red-ochre mark 100% clear!)
    const pourerLx = sledgeLocalX + 2.35;
    const pourerW = rampToWorld(pourerLx, 0.0, 0.68);
    const splashW = rampToWorld(sledgeLocalX + 2.95, 0.04, 0.08);
    const pourHandW = rampToWorld(pourerLx + 0.36, 0.82 - pourActive * 0.10, 0.36);
    const pourHandP = project3D(camera, pourHandW.x, pourHandW.y, pourHandW.z);

    const pourWorker = painter.drawWorker(camera, mood, {
      wx: pourerW.x,
      wy: pourerW.y,
      wz: pourerW.z,
      facing: 1,
      lean: 0.30 + pourActive * 0.24,
      crouch: 0.32,
      stride: 0.32,
      handTarget: { x: pourHandP.x, y: pourHandP.y },
      hasHeadcloth: true,
      wind: t * 1.4,
      sunSide: 1,
    });
    if (pourWorker) {
      painter.drawWaterPour(camera, pourWorker.hx, pourWorker.hy, splashW, pourActive, t);
    }

    // 3. Front Rank Pullers
    for (let i = 0; i < pullerOffsets.length; i++) {
      const px = sledgeLocalX + pullerOffsets[i] - 0.15;
      const pw = rampToWorld(px, 0, 1.05);
      const strideWalk = Math.sin(slideDist * 3.4 + i * 1.2 + 0.9) * 0.72;
      const leanVal = 0.16 + ropeTension * 0.44 + strain * 0.22;
      const hW = rampToWorld(px + 0.15, 0.94 - strain * 0.16, 0.80);
      const hP = project3D(camera, hW.x, hW.y, hW.z);
      const res = painter.drawWorker(camera, mood, {
        wx: pw.x,
        wy: pw.y,
        wz: pw.z,
        facing: 1,
        lean: leanVal,
        crouch: 0.12 + strain * 0.24,
        stride: strideWalk,
        handTarget: { x: hP.x, y: hP.y },
        hasHeadcloth: i % 2 === 0,
        wind: t * 1.4,
        sunSide: 1,
      });
      if (res) frontRopePts.push({ x: res.hx, y: res.hy });
    }
    painter.drawHempRope(frontRopePts, ropeTension, t, 4.2);

    // Kicked-up dry desert dust plumes curling off sledge runners during each heave
    for (const c of cycles) {
      const dAge = t - c.start - 0.12;
      if (dAge > 0 && dAge < 1.9) {
        const dustW = rampToWorld(sledgeLocalX - 0.7, 0.12, 0.55);
        painter.drawDustPuff(camera, dustW.x, dustW.y, dustW.z, dAge, 1.9, 72, [232, 198, 146], 0.45);
      }
    }

    painter.drawAmbientDust(t, mood, 1.15, 2.1);
    painter.drawCinematicFinish(t, mood);
  }

  // =========================================================================
  // ACT 4: MENANJAK DI SISI PIRAMIDA (37.5s – 48.5s) — Warming Afternoon Crane-Up
  // =========================================================================
  function renderAct4(t, mood) {
    setOnlyGroup(groups.pyramidRampGroup);
    textures.updateHeroMark(1.0);

    const lt = t - 37.5;
    const cycles4 = [
      { start: 38.4, peak: 39.2, end: 41.0, dist: 2.3 },
      { start: 41.7, peak: 42.5, end: 44.3, dist: 2.4 },
      { start: 44.9, peak: 45.8, end: 48.2, dist: 2.5 },
    ];
    const { total: climbDist, strain } = heaveProgress(t, cycles4);
    const heroRampX = 33.0 + climbDist;

    props.ramp4HeroRig.position.set(heroRampX, 0.16, 0.85);

    const compSpecs = [
      { x0: 14.0, z: 0.9, speed: 0.65 },
      { x0: 51.0, z: 0.8, speed: 0.62 },
      { x0: 66.5, z: 0.6, speed: 0.55 },
      { x0: 58.0, z: -2.05, speed: -1.45 },
    ];
    for (let i = 0; i < props.ramp4Companions.length; i++) {
      const cs = compSpecs[i];
      props.ramp4Companions[i].position.set(cs.x0 + lt * cs.speed, 0.16, cs.z);
    }

    props.ramp4Rig.updateMatrixWorld(true);
    const trackToWorld = (lx, ly, lz) => {
      _wTmp.set(lx, ly, lz).applyMatrix4(props.ramp4Track.matrixWorld);
      return { x: _wTmp.x, y: _wTmp.y, z: _wTmp.z };
    };

    const heroWorld = trackToWorld(heroRampX, 1.0, 0.85);
    const craneU = smootherstep(0.0, 11.0, lt);
    camera.fov = lerp(38, 44, craneU);
    camera.updateProjectionMatrix();
    camera.position.set(
      lerp(heroWorld.x + 11.5, 22.0, craneU),
      lerp(heroWorld.y + 4.2, 30.5, craneU),
      lerp(heroWorld.z + 13.5, 76.0, craneU)
    );
    _target.set(
      lerp(heroWorld.x + 1.5, 2.0, craneU),
      lerp(heroWorld.y + 1.2, 16.5, craneU),
      lerp(heroWorld.z - 2.0, 4.0, craneU)
    );
    camera.lookAt(_target);

    applyMood(mood, t, _target, 54);
    renderer.render(scene, camera);

    // 2D Painterly Overlay
    painter.clear();
    painter.drawSunbeams(mood, -80, -40, 0.62, 4, 0.16 + craneU * 0.08, t);
    painter.drawBirds(t, 7, 444, 48, 220, -1, false);

    const drawRampTeam = (baseRampX, laneZ, count, teamStrain, isHero) => {
      const ropePts = [];
      const tow = trackToWorld(baseRampX + 1.5, 0.5, laneZ);
      ropePts.push(project3D(camera, tow.x, tow.y, tow.z));
      for (let i = 0; i < count; i++) {
        const px = baseRampX + 2.9 + i * 1.45;
        const pw = trackToWorld(px, 0.16, laneZ + (i % 2 === 0 ? 0.45 : -0.45));
        const hw = trackToWorld(px + 0.15, 0.96, laneZ);
        const hp = project3D(camera, hw.x, hw.y, hw.z);
        const res = painter.drawWorker(camera, mood, {
          wx: pw.x,
          wy: pw.y,
          wz: pw.z,
          facing: 1,
          lean: 0.44 + teamStrain * 0.18,
          crouch: 0.16,
          stride: Math.sin(t * 2.6 + i * 1.1) * 0.6,
          handTarget: { x: hp.x, y: hp.y },
          hasHeadcloth: i % 2 === 0,
          wind: t * 1.3,
          sunSide: -1,
        });
        if (res && i % 2 === 0) ropePts.push({ x: res.hx, y: res.hy });
      }
      painter.drawHempRope(ropePts, 0.92, t, isHero ? 2.6 : 1.7);

      const dustPos = trackToWorld(baseRampX - 1.4, 0.35, laneZ);
      const pulse = (t * 0.7 + baseRampX * 0.1) % 1.4;
      painter.drawDustPuff(camera, dustPos.x, dustPos.y, dustPos.z, pulse, 1.4, isHero ? 55 : 36, [242, 198, 138], 0.36);
    };

    drawRampTeam(heroRampX, 0.85, 6, strain, true);
    drawRampTeam(compSpecs[0].x0 + lt * compSpecs[0].speed, 0.9, 4, 0.5, false);
    drawRampTeam(compSpecs[1].x0 + lt * compSpecs[1].speed, 0.8, 4, 0.6, false);
    drawRampTeam(compSpecs[2].x0 + lt * compSpecs[2].speed, 0.6, 4, 0.5, false);

    for (let m = 0; m < 5; m++) {
      painter.drawWorker(camera, mood, {
        wx: -6 + m * 3.4,
        wy: 22 * 1.45,
        wz: 6.5 - (m % 2) * 2.5,
        facing: m % 2 === 0 ? 1 : -1,
        lean: 0.18 + Math.sin(t * 2.1 + m) * 0.12,
        wind: t,
        sunSide: -1,
      });
    }

    painter.drawAmbientDust(t, mood, 0.9, 1.45);
    painter.drawCinematicFinish(t, mood);
  }

  // =========================================================================
  // ACT 5: DUDUK DI POSISINYA (48.5s – 59.0s) — Golden Late Afternoon Placement
  // =========================================================================
  function renderAct5(t, mood) {
    setOnlyGroup(groups.terraceGroup);
    textures.updateHeroMark(1.0);

    // Two rhythmic lever pushes sliding block across wet gypsum mortar into EXACT flush contact at t = 55.65s!
    const push1 = smootherstep(49.5, 52.0, t) * 0.30;
    const push2 = Math.pow(smoothstep(52.8, 55.65, t), 1.08) * 0.39;
    const blockX = -1.55 + push1 + push2; // Ends at -0.860 -> right face at 0.000!

    const seatShakeX = dampedImpulse(t, 55.65, 34, 11) * 0.024;
    const seatShakeY = dampedImpulse(t, 55.65, 28, 9) * 0.018;
    props.tHeroBlock.position.set(blockX, HERO_H * 0.5 + 0.02, 0);

    // Framed cleanly from front-right peering into the sunlit red-ochre gap while keeping the left masons unobstructed!
    const closeU = smootherstep(48.5, 55.65, t);
    const holdU = smootherstep(56.0, 59.0, t);
    camera.fov = lerp(39, 36, closeU);
    camera.updateProjectionMatrix();
    camera.position.set(
      lerp(1.95, 1.15, closeU) - holdU * 0.35 + seatShakeX,
      lerp(1.48, 1.24, closeU) + holdU * 0.12 + seatShakeY,
      lerp(4.45, 3.85, closeU) + holdU * 0.65
    );
    _target.set(lerp(-0.95, -0.55, closeU), lerp(0.62, 0.58, closeU), 0.0);
    camera.lookAt(_target);

    applyMood(mood, t, _target, 16);
    renderer.render(scene, camera);

    // 2D Painterly Overlay
    painter.clear();
    painter.drawSunbeams(mood, 80, -40, 0.72, 3, 0.16, t);

    const strain1 = bellPulse(t, 49.3, 50.6, 52.1);
    const strain2 = bellPulse(t, 52.6, 54.3, 55.65);
    const activeStrain = Math.max(strain1, strain2);
    const afterSeat = smoothstep(55.7, 57.2, t);

    // Lever wedged cleanly beneath bottom-left heel of hero block, extending UP-AND-LEFT cleanly into masons' outstretched hands!
    const blockLeftX = blockX - HERO_W * 0.5;
    const leverTipWorld = { x: blockLeftX + 0.02, y: 0.10, z: 0.55 };
    const leverHandWorld = {
      x: blockLeftX - 0.66 + activeStrain * 0.16,
      y: 1.12 - activeStrain * 0.24 - afterSeat * 0.36,
      z: 0.64,
    };
    const lhp = project3D(camera, leverHandWorld.x, leverHandWorld.y, leverHandWorld.z);

    // Two distinct masons spaced cleanly on left terrace deck, extending arms forward onto the slanted pry-lever!
    painter.drawWorker(camera, mood, {
      wx: blockLeftX - 1.78 - afterSeat * 0.18,
      wy: 0.0,
      wz: 0.32,
      facing: 1,
      lean: lerp(0.24 + activeStrain * 0.32, 0.04, afterSeat),
      crouch: activeStrain * 0.18,
      stride: 0.45,
      handTarget: afterSeat < 0.5 ? { x: lhp.x - 36, y: lhp.y - 24 } : null,
      wipeBrow: smoothstep(56.6, 58.2, t),
      hasHeadcloth: false,
      wind: t * 1.2,
      sunSide: -1,
    });

    if (afterSeat < 0.88) {
      painter.drawWoodenLever(camera, mood, leverTipWorld, lhp.x, lhp.y, activeStrain * 0.85);
    }

    const touchHandU = bellPulse(t, 56.2, 57.3, 58.9);
    const stoneRestWorld = { x: blockLeftX + 0.18, y: HERO_H + 0.02, z: 0.45 };
    const stoneRestP = project3D(camera, stoneRestWorld.x, stoneRestWorld.y, stoneRestWorld.z);
    const leadHand =
      t < 55.9
        ? { x: lhp.x, y: lhp.y }
        : touchHandU > 0.05
        ? { x: lerp(lhp.x, stoneRestP.x, touchHandU), y: lerp(lhp.y, stoneRestP.y, touchHandU) }
        : null;

    painter.drawWorker(camera, mood, {
      wx: blockLeftX - 1.24 - afterSeat * 0.12,
      wy: 0.0,
      wz: 0.72,
      facing: 1,
      lean: lerp(0.26 + activeStrain * 0.36, 0.12 * touchHandU, afterSeat),
      crouch: activeStrain * 0.20,
      stride: 0.48,
      handTarget: leadHand,
      hasHeadcloth: true,
      wind: t * 1.2,
      sunSide: -1,
    });

    // HERO MOMENT (t = 55.65s): Rich golden chalk dust plume erupting cleanly up the closed hairline seam!
    painter.drawDustPuff(camera, 0.0, 0.92, 0.62, t - 55.65, 1.9, 86, [255, 236, 192], 0.72);
    painter.drawDustPuff(camera, 0.0, 0.48, 0.64, t - 55.68, 1.6, 68, [252, 228, 180], 0.58);
    painter.drawDustPuff(camera, 0.0, 0.14, 0.65, t - 55.70, 1.3, 48, [246, 220, 172], 0.45);

    painter.drawAmbientDust(t, mood, 0.95, 1.15);
    painter.drawCinematicFinish(t, mood);
  }

  // =========================================================================
  // ACT 6: KEABADIAN DI SENJA (59.0s – 72.0s) — Seamless Continuous Dusk Pull-Back
  // =========================================================================
  function renderAct6(t, mood) {
    setOnlyGroup(groups.duskMonumentGroup);

    const lt = clamp(t - 59.0, 0, 13.0);
    const u = lt / 13.0;

    // Smooth continuous logarithmic pull-back from 1 gleaming stone (dist = 4.6m)
    // sweeping outward & gently around to a dramatic 3/4 TWO-FACE view of the Great Pyramid!
    const pullEase = smootherstep(0.04, 0.98, u);
    const dist = 4.6 * Math.pow(242 / 4.6, pullEase);

    const startY = props.HERO_COURSE_Y + 0.55;
    const startZ = props.HERO_COURSE_Z;

    // Retract heroCourseDetail smoothly inward into the pyramid slope as camera clears close range (u = 0.22 -> 0.40)
    // so there is ZERO floating shelf artifact on the pristine distant monument!
    const retractU = smoothstep(0.20, 0.38, u);
    props.heroCourseDetail.position.set(0, props.HERO_COURSE_Y, startZ - retractU * 3.8);
    props.heroCourseDetail.visible = retractU < 0.99;

    // Sweep azimuth gently to ~24° right-front so the pyramid displays BOTH its warm sunlit west flank
    // AND its cool twilight shadowed east flank with crisp monumental 3D ridge contrast!
    const azim = smootherstep(0.14, 0.94, u) * 0.44;
    const targetEase = smootherstep(0.12, 0.92, u);
    const tx = lerp(0.0, -6.0, targetEase);
    const ty = lerp(props.HERO_COURSE_Y, 44.0, targetEase); // Keeps pyramid gracefully framed slightly lower so dusk sky breathes for closing title!
    const tz = lerp(startZ, 0.0, targetEase);

    const camX = tx + Math.sin(azim) * dist;
    const camY = lerp(startY, 26.0, Math.pow(pullEase, 0.72));
    const camZ = tz + Math.cos(azim) * dist;

    camera.fov = lerp(35, 43, pullEase);
    camera.updateProjectionMatrix();
    camera.position.set(camX, camY, camZ);
    _target.set(tx, ty, tz);
    camera.lookAt(_target);

    const capstoneGlow = bellPulse(t, 64.5, 68.8, 72.8);
    props.electrumMat.emissiveIntensity = 0.30 + capstoneGlow * 1.15;

    const shadowSpan = lerp(16, 138, smoothstep(0.15, 0.85, u));
    applyMood(mood, t, _target, shadowSpan);
    renderer.render(scene, camera);

    // 2D Painterly Overlay
    painter.clear();

    const beamIntensity = (1 - smoothstep(67.0, 71.8, t)) * 0.16;
    painter.drawSunbeams(mood, -120, -20, 0.46, 3, beamIntensity, t);

    if (lt < 5.0) {
      const mAlpha = 1 - smoothstep(3.4, 4.9, lt);
      const stepBack = smoothstep(0.0, 2.2, lt);
      painter.drawWorker(camera, mood, {
        wx: -1.6 - stepBack * 0.55,
        wy: props.HERO_COURSE_Y - 0.56,
        wz: startZ + 0.85,
        facing: 1,
        lean: 0.04,
        wipeBrow: bellPulse(lt, 0.3, 1.4, 3.0),
        hasHeadcloth: true,
        wind: t * 1.1,
        alpha: mAlpha,
        sunSide: -1,
      });
      painter.drawWorker(camera, mood, {
        wx: -3.0 - stepBack * 0.35,
        wy: props.HERO_COURSE_Y - 0.56,
        wz: startZ + 0.55,
        facing: 1,
        lean: 0.02,
        hasHeadcloth: false,
        wind: t * 1.1,
        alpha: mAlpha,
        sunSide: -1,
      });
    }

    painter.drawDuskGlows(camera, t, props.torchPositions, { x: 0, y: 73.6, z: 0 }, capstoneGlow);
    painter.drawAmbientDust(t, mood, lerp(0.8, 0.45, u), 1.6);
    painter.drawCinematicFinish(t, mood);
  }

  function renderAt(rawT) {
    const t = clamp(Number(rawT) || 0, 0, 72.0);
    const mood = getMoodAt(t);

    if (t < 11.5) renderAct1(t, mood);
    else if (t < 23.5) renderAct2(t, mood);
    else if (t < 37.5) renderAct3(t, mood);
    else if (t < 48.5) renderAct4(t, mood);
    else if (t < 59.0) renderAct5(t, mood);
    else renderAct6(t, mood);
  }

  return { renderAt };
}
