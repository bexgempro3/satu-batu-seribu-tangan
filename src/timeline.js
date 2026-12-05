import * as THREE from "three";
import {
  DUR,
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
 * Audio-First VTT-Locked 6-Act Master Choreography (0.0s -> 92.0s).
 * Every cut, mallet strike, red-ochre brush stroke, water pour, rope snap, crane-up,
 * final stone seat click, and twilight reveal is locked directly to audio/subtitles.vtt!
 */
export function createTimeline(world, painter, textures, cues = []) {
  const { renderer, scene, camera, applyMood, groups, props } = world;
  const { HERO_W, HERO_H, HERO_D } = props;

  function setOnlyGroup(activeGroup) {
    for (const g of Object.values(groups)) {
      g.visible = g === activeGroup;
    }
  }

  // =========================================================================
  // ACT 1: LEPAS DARI TEBING (0.0s – 17.6s) — Open-Air Dawn Quarry
  // VTT cues:
  //   1.50–8.16s  "Sebelum menjulang... satu celah kecil di tebing kapur."
  //   9.14–11.16s "Satu tebasan pahat,"  -> strike #3 cleavage + lever to skids!
  //   11.16–16.64s "satu goresan merah, tanda para perajin..." -> foreman paints mark!
  // =========================================================================
  function renderAct1(t, mood) {
    setOnlyGroup(groups.quarryGroup);

    const strikes = [5.6, 7.35, 9.15];
    let malletSwing = 0.25;
    for (const st of strikes) {
      if (t >= st - 0.72 && t < st) {
        const u = (t - (st - 0.72)) / 0.72;
        malletSwing = u < 0.72 ? smoothstep(0, 0.72, u) : 1 - Math.pow((u - 0.72) / 0.28, 2.2);
      } else if (t >= st && t < st + 0.35) {
        malletSwing = 0.08 * Math.sin(((t - st) / 0.35) * Math.PI);
      }
    }

    const shakeX =
      dampedImpulse(t, 5.6, 36, 12) * 0.018 +
      dampedImpulse(t, 7.35, 38, 12) * 0.024 +
      dampedImpulse(t, 9.15, 34, 10) * 0.048 +
      dampedImpulse(t, 11.15, 22, 8) * 0.055;
    const shakeY =
      Math.abs(dampedImpulse(t, 9.15, 30, 11)) * 0.02 +
      dampedImpulse(t, 11.15, 20, 7) * 0.04;

    const crackScaleX =
      0.35 +
      smoothstep(5.58, 5.78, t) * 0.55 +
      smoothstep(7.32, 7.52, t) * 0.75 +
      smoothstep(9.12, 9.35, t) * 1.3;
    props.crackMesh.scale.set(crackScaleX, 1, 1);
    props.crackMesh.visible = t < 10.1;

    // Lever block smoothly onto cedar skids (9.55s -> 11.15s) right before "satu goresan merah"
    const leverU = smootherstep(9.55, 11.15, t);
    const tiltArc = Math.sin(leverU * Math.PI) * -0.075;
    const bx = lerp(-0.56, 0.42, leverU) + dampedImpulse(t, 9.15, 28, 12) * 0.015;
    const by =
      lerp(HERO_H * 0.5, HERO_H * 0.5 + 0.14, easeOutCubic(clamp((leverU - 0.32) / 0.68))) +
      Math.sin(leverU * Math.PI) * 0.08 +
      dampedImpulse(t, 11.15, 24, 9) * 0.02;

    props.qHeroBlock.position.set(bx, by, 0);
    props.qHeroBlock.rotation.set(0, 0, tiltArc);

    // Foreman brushes red-ochre quarry mark live across "satu goresan merah, tanda para perajin..." (11.40s -> 15.20s)
    const markP = smootherstep(11.4, 15.2, t);
    textures.updateHeroMark(markP);

    const panU = smootherstep(9.1, 12.6, t);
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

    // Quarry Stonecutter working chisel & mallet (0.0 -> 9.8s)
    if (t < 9.95) {
      const aCut = 1 - smoothstep(9.45, 9.9, t);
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

    // Chisel & Mallet across all 3 VTT-locked strikes (5.6s, 7.35s, 9.15s), fading cleanly out at 9.45..9.95s!
    painter.drawQuarryChiselAction(camera, mood, t, { x: -1.44, y: 1.15, z: 0.16 }, malletSwing, strikes, 9.95);

    // Two Workers Levering Block onto Wooden Skids (9.35s -> 11.95s)
    if (t > 9.35 && t < 12.0) {
      const aLev = smoothstep(9.35, 9.7, t) * (1 - smoothstep(11.35, 11.95, t));
      const pressDown = smoothstep(9.55, 11.1, t);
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

      painter.drawWoodenLever(camera, mood, fulcrumWorld, hp.x, hp.y, bellPulse(t, 9.6, 10.4, 11.15) * 0.85);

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

    painter.drawDustPuff(camera, bx + 0.3, 0.15, 0.55, t - 11.15, 1.35, 78, [242, 226, 198], 0.55);

    // Foreman paints Red-Ochre Mark in exact lockstep with "satu goresan merah, tanda para perajin..."!
    if (t > 10.85 && t < 16.5) {
      const enterA = smoothstep(10.85, 11.4, t) * (1 - smoothstep(15.35, 16.15, t));
      painter.drawForemanBrush(camera, mood, { x: bx, y: by, z: 0 }, HERO_W, HERO_H, HERO_D, markP, enterA);
    }

    painter.drawAmbientDust(t, mood, 0.85, 0.85);
    painter.drawCinematicFinish(t, mood);
    painter.drawSubtitle(t, cues);
  }

  // =========================================================================
  // ACT 2: MENYEBERANGI NIL (17.6s – 30.2s) — Bright Morning Nile Crossing
  // VTT cues:
  //   18.34–22.56s "Dari tebing Tura, batu putih itu menyeberangi Sungai Nil yang tenang."
  //   23.66–29.54s "Di atas arus pagi, beratnya terasa seperti doa..."
  // =========================================================================
  function renderAct2(t, mood) {
    setOnlyGroup(groups.nileGroup);
    textures.updateHeroMark(1.0);

    const lt = t - 17.6; // 0 .. 12.6s
    const oarTimes = [18.8, 21.7, 24.6, 27.5];
    let surge = 0;
    for (const ot of oarTimes) {
      if (t > ot) surge += 0.35 * smoothstep(0, 1.4, t - ot);
    }
    const bargeX = -7.8 + lt * 1.12 + surge;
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
    const camTrackX = bargeX + lerp(7.6, 5.8, clamp(lt / 12.6));
    camera.position.set(camTrackX, 2.35 + Math.sin(t * 0.8) * 0.08, lerp(8.5, 7.7, clamp(lt / 12.6)));
    _target.set(bargeX + 0.75, 1.35, -0.4);
    camera.lookAt(_target);

    applyMood(mood, t, _target, 22);
    renderer.render(scene, camera);

    painter.clear();
    painter.drawBirds(t, 6, 222, 62, 200, 1, true);

    const cycleDur = 2.9;
    const phase = (((t - 18.8) % cycleDur) + cycleDur) % cycleDur / cycleDur;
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
    painter.drawSubtitle(t, cues);
  }

  // =========================================================================
  // ACT 3: PASIR BASAH & TALI TEGANG (30.2s – 45.4s) — Blazing Midday Ramp
  // VTT cues:
  //   30.94–35.36s "Di bawah terik matahari, pasir kering menolak beban,"
  //   35.36–38.24s "namun siraman air mengubah segalanya." -> WATER POUR!
  //   38.84–42.08s "Pasir memadat, tali menegang," -> ROPE SNAP TAUT (39.6s)!
  //   42.08–45.00s "dan seribu langkah bergerak dalam satu napas." -> POWERFUL HEAVES!
  // =========================================================================
  function renderAct3(t, mood) {
    setOnlyGroup(groups.rampFootGroup);
    textures.updateHeroMark(1.0);

    const cycles = [
      { start: 39.85, peak: 40.65, end: 42.3, dist: 2.35 },
      { start: 42.55, peak: 43.35, end: 45.2, dist: 2.65 },
    ];
    const { total: slideDist, strain } = heaveProgress(t, cycles);
    const sledgeLocalX = -4.2 + slideDist;
    const shudder =
      dampedImpulse(t, 39.9, 34, 9) * 0.016 +
      dampedImpulse(t, 42.6, 34, 9) * 0.015;

    props.rfSledgeRig.position.set(sledgeLocalX + shudder, 0.0, 0);

    const toU = (lx) => clamp((lx + 9.0) / props.RAMP3_LEN, 0, 1);
    const pour1 = bellPulse(t, 34.7, 36.4, 38.35);
    const pour2 = bellPulse(t, 42.0, 42.8, 43.8);
    const pourActive = Math.max(pour1, pour2);

    const wetMin = toU(-3.6);
    const wetAdvance1 = smoothstep(34.9, 38.2, t) * 3.1;
    const wetAdvance2 = smoothstep(42.1, 43.8, t) * 3.4;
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

    const anchorLx = lerp(-3.6, -1.2, clamp((t - 30.2) / 15.2)) + slideDist * 0.42;
    const camRef = rampToWorld(anchorLx, 0.85, 0);
    camera.fov = 40;
    camera.updateProjectionMatrix();
    camera.position.set(camRef.x + 7.2, camRef.y + 1.78, 5.15);
    _target.set(camRef.x + 1.0, camRef.y + 0.55, -0.35);
    camera.lookAt(_target);

    applyMood(mood, t, _target, 22);
    renderer.render(scene, camera);

    painter.clear();
    painter.drawSunbeams(mood, 640, -40, 1.92, 3, 0.16, t);

    // Rope snaps taut right on "tali menegang" (39.55s)!
    const ropeTension = clamp(smoothstep(39.35, 39.75, t) * (0.58 + 0.42 * strain));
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
      const leanVal = 0.12 + ropeTension * 0.44 + strain * 0.22;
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

    // Water-Pourer crouched ahead of runners leaving red-ochre mark 100% clear!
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

    for (let i = 0; i < pullerOffsets.length; i++) {
      const px = sledgeLocalX + pullerOffsets[i] - 0.15;
      const pw = rampToWorld(px, 0, 1.05);
      const strideWalk = Math.sin(slideDist * 3.4 + i * 1.2 + 0.9) * 0.72;
      const leanVal = 0.14 + ropeTension * 0.46 + strain * 0.22;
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

    for (const c of cycles) {
      const dAge = t - c.start - 0.12;
      if (dAge > 0 && dAge < 1.9) {
        const dustW = rampToWorld(sledgeLocalX - 0.7, 0.12, 0.55);
        painter.drawDustPuff(camera, dustW.x, dustW.y, dustW.z, dAge, 1.9, 72, [232, 198, 146], 0.45);
      }
    }

    painter.drawAmbientDust(t, mood, 1.15, 2.1);
    painter.drawCinematicFinish(t, mood);
    painter.drawSubtitle(t, cues);
  }

  // =========================================================================
  // ACT 4: MENANJAK DI SISI PIRAMIDA (45.4s – 59.1s) — Warming Afternoon Crane-Up
  // VTT cues:
  //   46.00–50.96s "Langkah demi langkah, batu itu merangkak naik bersama ribuan saudaranya."
  //   52.04–58.46s "Bukan karena keajaiban yang tak masuk akal, melainkan kesabaran manusia..."
  // =========================================================================
  function renderAct4(t, mood) {
    setOnlyGroup(groups.pyramidRampGroup);
    textures.updateHeroMark(1.0);

    const lt = t - 45.4; // 0 .. 13.7s
    const cycles4 = [
      { start: 46.2, peak: 47.0, end: 49.0, dist: 2.3 },
      { start: 49.8, peak: 50.6, end: 52.6, dist: 2.4 },
      { start: 53.4, peak: 54.3, end: 56.2, dist: 2.4 },
      { start: 56.6, peak: 57.4, end: 58.9, dist: 2.0 },
    ];
    const { total: climbDist, strain } = heaveProgress(t, cycles4);
    const heroRampX = 32.0 + climbDist;

    props.ramp4HeroRig.position.set(heroRampX, 0.16, 0.85);

    const compSpecs = [
      { x0: 13.0, z: 0.9, speed: 0.58 },
      { x0: 50.5, z: 0.8, speed: 0.56 },
      { x0: 66.0, z: 0.6, speed: 0.50 },
      { x0: 60.0, z: -2.05, speed: -1.35 },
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
    const craneU = smootherstep(0.0, 13.7, lt);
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
    painter.drawSubtitle(t, cues);
  }

  // =========================================================================
  // ACT 5: DUDUK DI POSISINYA (59.1s – 71.75s) — Golden Late Afternoon Placement
  // VTT cues:
  //   59.78–64.52s "Hingga di ketinggian yang disapu angin gurun, ruang terakhir itu menunggu."
  //   65.12–67.35s "Sedikit lagi..." -> FINAL PUSH!
  //   67.35s       THE CLICK!! -> "tanda merah itu pun hilang di dalam sambungan, terkunci selamanya."
  // =========================================================================
  function renderAct5(t, mood) {
    setOnlyGroup(groups.terraceGroup);
    textures.updateHeroMark(1.0);

    const push1 = smootherstep(61.5, 64.2, t) * 0.30;
    const push2 = Math.pow(smoothstep(65.0, 67.35, t), 1.08) * 0.39;
    const blockX = -1.55 + push1 + push2; // Exact -0.860 flush contact at t = 67.35s!

    const seatShakeX = dampedImpulse(t, 67.35, 34, 11) * 0.024;
    const seatShakeY = dampedImpulse(t, 67.35, 28, 9) * 0.018;
    props.tHeroBlock.position.set(blockX, HERO_H * 0.5 + 0.02, 0);

    const closeU = smootherstep(59.1, 67.35, t);
    const holdU = smootherstep(67.7, 71.75, t);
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

    painter.clear();
    painter.drawSunbeams(mood, 80, -40, 0.72, 3, 0.16, t);

    const strain1 = bellPulse(t, 61.3, 62.7, 64.3);
    const strain2 = bellPulse(t, 64.8, 66.2, 67.35);
    const activeStrain = Math.max(strain1, strain2);
    const afterSeat = smoothstep(67.45, 69.0, t);

    const blockLeftX = blockX - HERO_W * 0.5;
    const leverTipWorld = { x: blockLeftX + 0.02, y: 0.10, z: 0.55 };
    const leverHandWorld = {
      x: blockLeftX - 0.66 + activeStrain * 0.16,
      y: 1.12 - activeStrain * 0.24 - afterSeat * 0.36,
      z: 0.64,
    };
    const lhp = project3D(camera, leverHandWorld.x, leverHandWorld.y, leverHandWorld.z);

    painter.drawWorker(camera, mood, {
      wx: blockLeftX - 1.78 - afterSeat * 0.18,
      wy: 0.0,
      wz: 0.32,
      facing: 1,
      lean: lerp(0.24 + activeStrain * 0.32, 0.04, afterSeat),
      crouch: activeStrain * 0.18,
      stride: 0.45,
      handTarget: afterSeat < 0.5 ? { x: lhp.x - 36, y: lhp.y - 24 } : null,
      wipeBrow: smoothstep(68.8, 70.6, t),
      hasHeadcloth: false,
      wind: t * 1.2,
      sunSide: -1,
    });

    if (afterSeat < 0.88) {
      painter.drawWoodenLever(camera, mood, leverTipWorld, lhp.x, lhp.y, activeStrain * 0.85);
    }

    const touchHandU = bellPulse(t, 68.1, 69.4, 71.5);
    const stoneRestWorld = { x: blockLeftX + 0.18, y: HERO_H + 0.02, z: 0.45 };
    const stoneRestP = project3D(camera, stoneRestWorld.x, stoneRestWorld.y, stoneRestWorld.z);
    const leadHand =
      t < 67.6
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

    // HERO CLICK AT t = 67.35s: Golden chalk dust puff erupts from the sealed seam!
    painter.drawDustPuff(camera, 0.0, 0.92, 0.62, t - 67.35, 2.0, 88, [255, 236, 192], 0.74);
    painter.drawDustPuff(camera, 0.0, 0.48, 0.64, t - 67.38, 1.7, 70, [252, 228, 180], 0.60);
    painter.drawDustPuff(camera, 0.0, 0.14, 0.65, t - 67.40, 1.4, 50, [246, 220, 172], 0.46);

    painter.drawAmbientDust(t, mood, 0.95, 1.15);
    painter.drawCinematicFinish(t, mood);
    painter.drawSubtitle(t, cues);
  }

  // =========================================================================
  // ACT 6: KEABADIAN DI SENJA (71.75s – 92.0s) — Seamless Continuous Dusk Pull-Back
  // VTT cues:
  //   71.98–77.00s "Batu ini hanyalah satu dari dua juta lebih yang berdiri di sana."
  //   78.56–81.58s "Tangan-tangan yang mengangkatnya telah lama tiada."
  //   82.92–87.38s "Namun karya mereka tetap memantulkan cahaya senja."
  //   87.40–92.00s Peaceful closing hold with title & dusk drone!
  // =========================================================================
  function renderAct6(t, mood) {
    setOnlyGroup(groups.duskMonumentGroup);

    const lt = clamp(t - 71.75, 0, 20.25);
    const u = lt / 20.25;

    const pullEase = smootherstep(0.03, 0.94, u);
    const dist = 4.6 * Math.pow(242 / 4.6, pullEase);

    const startY = props.HERO_COURSE_Y + 0.55;
    const startZ = props.HERO_COURSE_Z;

    const retractU = smoothstep(0.18, 0.34, u);
    props.heroCourseDetail.position.set(0, props.HERO_COURSE_Y, startZ - retractU * 3.8);
    props.heroCourseDetail.visible = retractU < 0.99;

    const azim = smootherstep(0.12, 0.90, u) * 0.44;
    const targetEase = smootherstep(0.10, 0.88, u);
    const tx = lerp(0.0, -6.0, targetEase);
    const ty = lerp(props.HERO_COURSE_Y, 44.0, targetEase);
    const tz = lerp(startZ, 0.0, targetEase);

    const camX = tx + Math.sin(azim) * dist;
    const camY = lerp(startY, 26.0, Math.pow(pullEase, 0.72));
    const camZ = tz + Math.cos(azim) * dist;

    camera.fov = lerp(35, 43, pullEase);
    camera.updateProjectionMatrix();
    camera.position.set(camX, camY, camZ);
    _target.set(tx, ty, tz);
    camera.lookAt(_target);

    // Peak golden electrum capstone gleam lands RIGHT on "memantulkan cahaya senja." (84.0s -> 88.5s)!
    const capstoneGlow = bellPulse(t, 81.0, 86.2, 93.0);
    props.electrumMat.emissiveIntensity = 0.30 + capstoneGlow * 1.15;

    const shadowSpan = lerp(16, 138, smoothstep(0.14, 0.82, u));
    applyMood(mood, t, _target, shadowSpan);
    renderer.render(scene, camera);

    painter.clear();

    const beamIntensity = (1 - smoothstep(85.0, 91.5, t)) * 0.16;
    painter.drawSunbeams(mood, -120, -20, 0.46, 3, beamIntensity, t);

    if (lt < 6.5) {
      const mAlpha = 1 - smoothstep(4.6, 6.4, lt);
      const stepBack = smoothstep(0.0, 2.6, lt);
      painter.drawWorker(camera, mood, {
        wx: -1.6 - stepBack * 0.55,
        wy: props.HERO_COURSE_Y - 0.56,
        wz: startZ + 0.85,
        facing: 1,
        lean: 0.04,
        wipeBrow: bellPulse(lt, 0.4, 1.8, 3.6),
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

    // Shift torch ignition seamlessly into the 78.5s -> 85.0s dusk window!
    const shiftedTorches = props.torchPositions.map((tp) => ({
      ...tp,
      igniteAt: tp.igniteAt + 14.5,
    }));
    painter.drawDuskGlows(camera, t, shiftedTorches, { x: 0, y: 73.6, z: 0 }, capstoneGlow);
    painter.drawAmbientDust(t, mood, lerp(0.8, 0.45, u), 1.6);
    painter.drawCinematicFinish(t, mood);
    painter.drawSubtitle(t, cues);
  }

  function renderAt(rawT) {
    const t = clamp(Number(rawT) || 0, 0, DUR);
    const mood = getMoodAt(t);

    if (t < 17.6) renderAct1(t, mood);
    else if (t < 30.2) renderAct2(t, mood);
    else if (t < 45.4) renderAct3(t, mood);
    else if (t < 59.1) renderAct4(t, mood);
    else if (t < 71.75) renderAct5(t, mood);
    else renderAct6(t, mood);
  }

  return { renderAt };
}
