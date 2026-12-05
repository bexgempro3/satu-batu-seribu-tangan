import * as THREE from "three";
import {
  clamp,
  lerp,
  smoothstep,
  smootherstep,
  easeOutCubic,
  easeInOutCubic,
  dampedImpulse,
  bellPulse,
  heaveProgress,
  project3D,
} from "./utils.js";
import { getMoodAt } from "./palette.js";

const _target = new THREE.Vector3();
const _wTmp = new THREE.Vector3();

/**
 * Master deterministic choreography for all 6 continuous acts (0.0s -> 72.0s).
 * Computes 100% of 3D world state, camera, textures, and 2D painterly characters purely from `t`.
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
  // ACT 1: LEPAS DARI TEBING (0.0s – 11.5s) — Cool Dawn Quarry
  // =========================================================================
  function renderAct1(t, mood) {
    setOnlyGroup(groups.quarryGroup);

    const strikes = [1.2, 2.45, 3.7];
    // Mallet backswing curve: rises ahead of each strike, drops sharply onto chisel head at exact cue!
    let malletSwing = 0.25;
    for (const st of strikes) {
      if (t >= st - 0.65 && t < st) {
        const u = (t - (st - 0.65)) / 0.65;
        malletSwing = u < 0.72 ? smoothstep(0, 0.72, u) : 1 - Math.pow((u - 0.72) / 0.28, 2.2);
      } else if (t >= st && t < st + 0.35) {
        malletSwing = 0.08 * Math.sin(((t - st) / 0.35) * Math.PI);
      }
    }

    // Strike impulse shake & progressive cleavage crack widening
    const shakeX =
      dampedImpulse(t, 1.2, 36, 12) * 0.018 +
      dampedImpulse(t, 2.45, 38, 12) * 0.024 +
      dampedImpulse(t, 3.7, 34, 10) * 0.045 +
      dampedImpulse(t, 6.8, 22, 8) * 0.055;
    const shakeY =
      Math.abs(dampedImpulse(t, 3.7, 30, 11)) * 0.02 +
      dampedImpulse(t, 6.8, 20, 7) * 0.04;

    const crackScaleX = 0.35 + smoothstep(1.18, 1.35, t) * 0.55 + smoothstep(2.42, 2.6, t) * 0.75 + smoothstep(3.68, 3.9, t) * 1.4;
    props.crackMesh.scale.set(crackScaleX, 1, 1);
    props.crackMesh.visible = t < 5.6;

    // Hero block levering & sliding rightward onto wooden skids (4.6s -> 6.8s)
    const leverU = smootherstep(4.65, 6.8, t);
    const tiltArc = Math.sin(leverU * Math.PI) * -0.075;
    const bx = lerp(-0.56, 0.42, leverU) + dampedImpulse(t, 3.7, 28, 12) * 0.015;
    const by = lerp(HERO_H * 0.5, HERO_H * 0.5 + 0.14, easeOutCubic(clamp((leverU - 0.32) / 0.68))) + Math.sin(leverU * Math.PI) * 0.08 + dampedImpulse(t, 6.8, 24, 9) * 0.02;

    props.qHeroBlock.position.set(bx, by, 0);
    props.qHeroBlock.rotation.set(0, 0, tiltArc);

    // Red-ochre quarry gang mark painted live onto +X face (8.05s -> 10.45s)
    const markP = smootherstep(8.05, 10.45, t);
    textures.updateHeroMark(markP);

    // Motivated camera: starts framed slightly tighter on chisel seam, pans smoothly right as block shifts onto skids & foreman paints mark!
    const panU = smootherstep(4.3, 8.2, t);
    camera.fov = lerp(40, 36, panU);
    camera.updateProjectionMatrix();
    camera.position.set(
      lerp(1.55, 2.55, panU) + shakeX,
      lerp(1.75, 1.48, panU) + shakeY,
      lerp(4.45, 3.15, panU)
    );
    _target.set(lerp(-0.45, 0.85, panU), lerp(0.85, 0.74, panU), 0.0);
    camera.lookAt(_target);

    applyMood(mood, t, _target, 14);
    renderer.render(scene, camera);

    // --- 2D PAINTERLY OVERLAY (ACT 1) ---
    painter.clear();
    painter.drawSunbeams(mood, 380, -40, 2.15, 3, 0.13, t);

    // Distant silhouetted quarry worker chipping upper bench (ambient living world)
    painter.drawWorker(camera, mood, {
      wx: 4.2,
      wy: 2.2,
      wz: -3.2,
      facing: -1,
      lean: 0.18 + Math.sin(t * 2.8) * 0.12,
      armAngle: 0.6 + Math.sin(t * 2.8) * 0.55,
      forearmAngle: -0.4,
      hasHeadcloth: true,
      wind: t,
      alpha: 0.72,
      sunSide: 1,
    });

    // Quarry Stonecutter working chisel & mallet (0.0 -> 4.65s)
    if (t < 4.8) {
      const aCut = 1 - smoothstep(4.15, 4.75, t);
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

    // Chisel & Mallet & Bursting Chalk Dust/Chips
    painter.drawQuarryChiselAction(camera, mood, t, { x: -1.44, y: 1.15, z: 0.16 }, malletSwing, strikes);

    // Two Workers Levering Block onto Wooden Skids (4.1 -> 7.9s)
    if (t > 4.0 && t < 7.95) {
      const aLev = smoothstep(4.0, 4.55, t) * (1 - smoothstep(7.2, 7.9, t));
      const pressDown = smoothstep(4.65, 6.7, t);
      const fulcrumWorld = { x: bx - HERO_W * 0.5 + 0.02, y: by - HERO_H * 0.38, z: 0.25 };
      const handWorld = {
        x: lerp(-2.35, -1.85, pressDown),
        y: lerp(1.52, 0.76, pressDown),
        z: 0.45,
      };
      const hp = project3D(camera, handWorld.x, handWorld.y, handWorld.z);

      // Rear companion lever worker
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

      // Heavy acacia pry-lever bar bending slightly under heavy rock weight
      painter.drawWoodenLever(camera, mood, fulcrumWorld, hp.x, hp.y, bellPulse(t, 4.7, 5.7, 6.8) * 0.85);

      // Foreground lever worker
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

    // Dust puff under block when it thuds onto cedar skids at 6.80s!
    painter.drawDustPuff(camera, bx + 0.3, 0.15, 0.55, t - 6.8, 1.35, 78, [242, 226, 198], 0.55);

    // Foreman's painterly hand & reed brush painting the iconic Red-Ochre Mark onto +X face!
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
    textures.updateHeroMark(1.0); // Red-ochre gang mark permanently dried & visible!

    const lt = t - 11.5; // 0 .. 12.0s
    const oarTimes = [12.4, 15.2, 18.0, 20.8];

    // Rhythmic rowing surge & smooth forward glide across the Nile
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

    // Update Nile GLSL water shader uniforms
    const wu = props.nileWater.material.uniforms;
    wu.uTime.value = t;
    wu.uBargeX.value = bargeX;
    wu.uSunDir.value.copy(mood.sunDir);
    wu.uSunColor.value.copy(mood.sunColor);
    wu.uSkyColor.value.copy(mood.midSky);
    wu.uHorizonColor.value.copy(mood.horizon);
    wu.uFogColor.value.copy(mood.fogColor);
    wu.uFogDensity.value = mood.fogDensity;

    // Low tracking shot from forward-right 3/4 bow angle so Hero Block's +X red mark gleams!
    camera.fov = 38;
    camera.updateProjectionMatrix();
    const camTrackX = bargeX + lerp(7.8, 5.9, lt / 12.0);
    camera.position.set(camTrackX, 2.35 + Math.sin(t * 0.8) * 0.08, lerp(8.4, 7.6, lt / 12.0));
    _target.set(bargeX + 0.7, 1.35, -0.4);
    camera.lookAt(_target);

    applyMood(mood, t, _target, 22);
    renderer.render(scene, camera);

    // --- 2D PAINTERLY OVERLAY (ACT 2) ---
    painter.clear();
    // Sacred White Ibis birds gliding diagonally across bright cerulean-gold sky
    painter.drawBirds(t, 6, 222, 62, 205, 1, true);

    // Compute unified rowing cycle phase synchronized with oarTimes (`12.4, 15.2, 18.0, 20.8`)
    const cycleDur = 2.8;
    const phase = ((t - 12.4) % cycleDur + cycleDur) % cycleDur / cycleDur; // 0 = dip!
    // 0.0 -> 0.45: pull water backward (lean back -0.25 -> +0.28), 0.45 -> 1.0: feather & reach forward
    const pullStroke = phase < 0.48 ? smoothstep(0.0, 0.48, phase) : 1 - smoothstep(0.48, 0.96, phase);
    const bladeDip = phase < 0.45 ? 0.0 : Math.sin(((phase - 0.45) / 0.55) * Math.PI) * 0.55;

    // Find latest splash age for water ripples
    let splashAge = -1;
    for (const ot of oarTimes) {
      const dt = t - ot;
      if (dt >= 0 && dt < 1.35) splashAge = dt;
    }

    // 1. Helmsman standing gracefully at high upturned stern gripping long steering oar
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

    // 2. Four Articulated Painterly Rowers seated along foreground & bow gunwale (anchored to 3D deck!)
    const rowerLocalX = [-2.4, -0.65, 2.55, 3.65];
    for (let i = 0; i < rowerLocalX.length; i++) {
      const rx = bargeX + rowerLocalX[i];
      const ry = 0.62 + bobY + rowerLocalX[i] * pitchZ;
      const rz = 1.25;
      // Rowers face stern (-1) while pulling oars backward, pushing boat forward (+X)!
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

    // Foreground lush dark swaying papyrus stalks creating dramatic cinematic parallax
    painter.drawForegroundPapyrus(t, lt * 0.85, mood);
    painter.drawAmbientDust(t, mood, 0.45, 0.7);
    painter.drawCinematicFinish(t, mood);
  }

  // =========================================================================
  // ACT 3: PASIR BASAH & TALI TEGANG (23.5s – 37.5s) — Blazing Midday Ramp
  // =========================================================================
  function renderAct3(t, mood) {
    setOnlyGroup(groups.rampFootGroup);
    textures.updateHeroMark(1.0);

    // 3 heavy synchronized heave cycles (`27.6s`, `30.5s`, `33.5s`)
    const cycles = [
      { start: 27.65, peak: 28.4, end: 30.1, dist: 1.35 },
      { start: 30.6, peak: 31.35, end: 33.2, dist: 1.55 },
      { start: 33.6, peak: 34.4, end: 37.2, dist: 1.85 },
    ];
    const { total: slideDist, strain } = heaveProgress(t, cycles);
    const sledgeLocalX = -3.8 + slideDist;
    // Static-friction micro-shudder right as heave breaks inertia!
    const shudder =
      dampedImpulse(t, 27.7, 34, 9) * 0.015 +
      dampedImpulse(t, 30.65, 34, 9) * 0.014 +
      dampedImpulse(t, 33.65, 34, 9) * 0.012;

    props.rfSledgeRig.position.set(sledgeLocalX + shudder, 0.0, 0);

    // Dynamic wetted-sand darkening & sunken twin runner tracks on Act 3 Ramp!
    // Ramp spans local X in [-9.0, +13.0] -> u = (localX + 9.0) / 22.0
    const toU = (lx) => clamp((lx + 9.0) / props.RAMP3_LEN, 0, 1);
    const pour1 = bellPulse(t, 24.2, 25.3, 27.0);
    const pour2 = bellPulse(t, 30.15, 30.9, 31.85);
    const pourActive = Math.max(pour1, pour2);

    const wetMin = toU(-3.0);
    const wetAdvance1 = smoothstep(24.3, 26.8, t) * 2.5;
    const wetAdvance2 = smoothstep(30.2, 31.9, t) * 3.2;
    const wetMax = toU(-2.1 + wetAdvance1 + wetAdvance2 + slideDist * 0.45);
    const trackEnd = toU(sledgeLocalX + 1.0);
    textures.updateRampSand(wetMin, wetMax, trackEnd, pourActive);

    // Helper: transform Act 3 ramp-local point (lx, ly, lz) to exact 3D world space!
    const cosA = Math.cos(props.RAMP3_ANGLE);
    const sinA = Math.sin(props.RAMP3_ANGLE);
    const rampToWorld = (lx, ly, lz) => ({
      x: lx * cosA - ly * sinA,
      y: lx * sinA + ly * cosA,
      z: lz,
    });

    // Dramatic low-angle 3/4 camera positioned ahead-right of the sledge, receding gently to preserve heavy weight!
    const sledWorld = rampToWorld(sledgeLocalX, 0.85, 0);
    camera.fov = 40;
    camera.updateProjectionMatrix();
    camera.position.set(sledWorld.x + lerp(6.8, 5.4, clamp((t - 23.5) / 14.0)), sledWorld.y + 0.95, 4.65);
    _target.set(sledWorld.x + 1.35, sledWorld.y + 0.45, -0.15);
    camera.lookAt(_target);

    applyMood(mood, t, _target, 20);
    renderer.render(scene, camera);

    // --- 2D PAINTERLY OVERLAY (ACT 3) ---
    painter.clear();
    painter.drawSunbeams(mood, 650, -50, 1.92, 3, 0.11, t);

    // 1. Water-Pourer Worker crouching near front sledge bow pouring sparkling water onto thirsty sand!
    const pourerLx = sledgeLocalX + 2.05;
    const pourerW = rampToWorld(pourerLx, 0.0, -0.95);
    const splashW = rampToWorld(sledgeLocalX + 2.65, 0.04, 0.05);
    const pourHandW = rampToWorld(pourerLx + 0.35, 0.88 - pourActive * 0.12, -0.45);
    const pourHandP = project3D(camera, pourHandW.x, pourHandW.y, pourHandW.z);

    const pourWorker = painter.drawWorker(camera, mood, {
      wx: pourerW.x,
      wy: pourerW.y,
      wz: pourerW.z,
      facing: 1,
      lean: 0.34 + pourActive * 0.22,
      crouch: 0.38,
      stride: 0.35,
      handTarget: { x: pourHandP.x, y: pourHandP.y },
      hasHeadcloth: true,
      wind: t * 1.4,
      sunSide: 1,
    });
    if (pourWorker) {
      painter.drawWaterPour(camera, pourWorker.hx, pourWorker.hy, splashW, pourActive, t);
    }

    // 2. Two Teams of 3 Articulated Rope-Pullers (6 workers total!) pulling taut braided hemp ropes!
    const ropeTension = clamp(smoothstep(27.05, 27.35, t) * (0.55 + 0.45 * strain));
    const backRopePts = [];
    const frontRopePts = [];

    const towBack = rampToWorld(sledgeLocalX + 1.55, 0.36, -0.58);
    const towFront = rampToWorld(sledgeLocalX + 1.55, 0.36, 0.58);
    backRopePts.push(project3D(camera, towBack.x, towBack.y, towBack.z));
    frontRopePts.push(project3D(camera, towFront.x, towFront.y, towFront.z));

    const pullerOffsets = [3.4, 4.95, 6.5];
    // Back rank (z = -0.78) drawn first for natural painter's depth order
    for (let i = 0; i < pullerOffsets.length; i++) {
      const px = sledgeLocalX + pullerOffsets[i];
      const pw = rampToWorld(px, 0, -0.82);
      const strideWalk = Math.sin(slideDist * 3.8 + i * 1.2) * 0.65;
      const leanVal = 0.16 + ropeTension * 0.44 + strain * 0.18;
      const hW = rampToWorld(px + 0.15, 0.96 - strain * 0.16, -0.62);
      const hP = project3D(camera, hW.x, hW.y, hW.z);
      const res = painter.drawWorker(camera, mood, {
        wx: pw.x,
        wy: pw.y,
        wz: pw.z,
        facing: 1,
        lean: leanVal,
        crouch: 0.12 + strain * 0.22,
        stride: strideWalk,
        handTarget: { x: hP.x, y: hP.y },
        hasHeadcloth: i !== 1,
        wind: t * 1.4,
        sunSide: 1,
      });
      if (res) backRopePts.push({ x: res.hx, y: res.hy });
    }
    painter.drawHempRope(backRopePts, ropeTension, t, 3.4);

    // Front rank (z = +0.88)
    for (let i = 0; i < pullerOffsets.length; i++) {
      const px = sledgeLocalX + pullerOffsets[i] - 0.25;
      const pw = rampToWorld(px, 0, 0.88);
      const strideWalk = Math.sin(slideDist * 3.8 + i * 1.2 + 0.9) * 0.65;
      const leanVal = 0.18 + ropeTension * 0.46 + strain * 0.18;
      const hW = rampToWorld(px + 0.15, 0.94 - strain * 0.16, 0.68);
      const hP = project3D(camera, hW.x, hW.y, hW.z);
      const res = painter.drawWorker(camera, mood, {
        wx: pw.x,
        wy: pw.y,
        wz: pw.z,
        facing: 1,
        lean: leanVal,
        crouch: 0.14 + strain * 0.22,
        stride: strideWalk,
        handTarget: { x: hP.x, y: hP.y },
        hasHeadcloth: i % 2 === 0,
        wind: t * 1.4,
        sunSide: 1,
      });
      if (res) frontRopePts.push({ x: res.hx, y: res.hy });
    }
    painter.drawHempRope(frontRopePts, ropeTension, t, 4.2);

    // Kicked-up dry desert dust plumes curling off sledge runners during each heavy haul
    for (const c of cycles) {
      const dAge = t - c.start - 0.15;
      if (dAge > 0 && dAge < 1.9) {
        const dustW = rampToWorld(sledgeLocalX - 0.8, 0.1, 0.55);
        painter.drawDustPuff(camera, dustW.x, dustW.y, dustW.z, dAge, 1.9, 68, [232, 198, 146], 0.42);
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

    const lt = t - 37.5; // 0 .. 11.0s
    const cycles4 = [
      { start: 38.4, peak: 39.2, end: 41.0, dist: 2.3 },
      { start: 41.7, peak: 42.5, end: 44.3, dist: 2.4 },
      { start: 44.9, peak: 45.8, end: 48.2, dist: 2.5 },
    ];
    const { total: climbDist, strain } = heaveProgress(t, cycles4);
    const heroRampX = 33.0 + climbDist;

    props.ramp4HeroRig.position.set(heroRampX, 0.16, 0.85);

    // Companion sledges staggered along the massive ramp + returning empty sledge descending far lane
    const compSpecs = [
      { x0: 14.0, z: 0.9, speed: 0.65 },
      { x0: 51.0, z: 0.8, speed: 0.62 },
      { x0: 66.5, z: 0.6, speed: 0.55 },
      { x0: 58.0, z: -2.05, speed: -1.45 }, // Empty sledge briskly returning down ramp!
    ];
    for (let i = 0; i < props.ramp4Companions.length; i++) {
      const cs = compSpecs[i];
      props.ramp4Companions[i].position.set(cs.x0 + lt * cs.speed, 0.16, cs.z);
    }

    // Force world matrices updated so we can convert ramp4Track local -> world cleanly!
    props.ramp4Rig.updateMatrixWorld(true);
    const trackToWorld = (lx, ly, lz) => {
      _wTmp.set(lx, ly, lz).applyMatrix4(props.ramp4Track.matrixWorld);
      return { x: _wTmp.x, y: _wTmp.y, z: _wTmp.z };
    };

    const heroWorld = trackToWorld(heroRampX, 1.0, 0.85);

    // Majestic Crane-Up Reveal: starts medium-wide on our hero block, lifts smoothly upward & back to reveal the towering stepped pyramid!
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

    // --- 2D PAINTERLY OVERLAY (ACT 4) ---
    painter.clear();
    painter.drawSunbeams(mood, -60, -40, 0.62, 4, 0.12 + craneU * 0.06, t);
    painter.drawBirds(t, 7, 444, 48, 220, -1, false);

    // Draw Hero Sledge Pulling Team (6 painterly leaning pullers + taut ropes!)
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

      // Trailing warm golden dust plume behind each climbing sledge
      const dustPos = trackToWorld(baseRampX - 1.4, 0.35, laneZ);
      const pulse = (t * 0.7 + baseRampX * 0.1) % 1.4;
      painter.drawDustPuff(camera, dustPos.x, dustPos.y, dustPos.z, pulse, 1.4, isHero ? 55 : 36, [242, 198, 138], 0.36);
    };

    drawRampTeam(heroRampX, 0.85, 6, strain, true);
    drawRampTeam(compSpecs[0].x0 + lt * compSpecs[0].speed, 0.9, 4, 0.5, false);
    drawRampTeam(compSpecs[1].x0 + lt * compSpecs[1].speed, 0.8, 4, 0.6, false);
    drawRampTeam(compSpecs[2].x0 + lt * compSpecs[2].speed, 0.6, 4, 0.5, false);

    // Tiny active silhouette masons up on the sunlit summit plateau of the rising pyramid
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
    textures.updateHeroMark(1.0); // Red-ochre mark shines on +X face right until it closes inside the seam!

    // Two rhythmic lever pushes sliding block across wet gypsum mortar into EXACT flush contact at t = 55.65s!
    // Block width 1.72 -> right face at blockX + 0.86 meets neighbor's left face at x = 0.0 -> target blockX = -0.86!
    const push1 = smootherstep(49.5, 52.0, t) * 0.30;
    const push2 = Math.pow(smoothstep(52.8, 55.65, t), 1.08) * 0.39;
    const blockX = -1.55 + push1 + push2; // Ends at EXACTLY -0.860 at t = 55.65s!

    // Crisp physical seat impact micro-shake at 55.65s
    const seatShakeX = dampedImpulse(t, 55.65, 34, 11) * 0.022;
    const seatShakeY = dampedImpulse(t, 55.65, 28, 9) * 0.018;

    props.tHeroBlock.position.set(blockX, HERO_H * 0.5 + 0.02, 0);

    // Tight intimate 3/4 framing from front-right peering right into the narrowing sunlit gap!
    const closeU = smootherstep(48.5, 55.65, t);
    const holdU = smootherstep(56.0, 59.0, t);
    camera.fov = lerp(36, 33, closeU);
    camera.updateProjectionMatrix();
    camera.position.set(
      lerp(1.75, 1.25, closeU) - holdU * 0.45 + seatShakeX,
      lerp(1.42, 1.18, closeU) + holdU * 0.14 + seatShakeY,
      lerp(3.55, 3.05, closeU) + holdU * 0.55
    );
    _target.set(lerp(-0.42, -0.18, closeU), lerp(0.58, 0.56, closeU), 0.0);
    camera.lookAt(_target);

    applyMood(mood, t, _target, 16);
    renderer.render(scene, camera);

    // --- 2D PAINTERLY OVERLAY (ACT 5) ---
    painter.clear();
    painter.drawSunbeams(mood, 120, -40, 0.72, 3, 0.14, t);

    // Strain pulses for the two lever pushes
    const strain1 = bellPulse(t, 49.3, 50.6, 52.1);
    const strain2 = bellPulse(t, 52.6, 54.3, 55.65);
    const activeStrain = Math.max(strain1, strain2);
    const afterSeat = smoothstep(55.7, 57.2, t);

    // Two Articulated Painterly Masons working heavy acacia pry-levers behind the hero block's left edge!
    const leverTipWorld = { x: blockX - HERO_W * 0.5 + 0.02, y: 0.12, z: 0.22 };
    const leverHandWorld = {
      x: blockX - HERO_W * 0.5 - 0.85 + activeStrain * 0.36,
      y: 1.38 - activeStrain * 0.34 - afterSeat * 0.48,
      z: 0.45,
    };
    const lhp = project3D(camera, leverHandWorld.x, leverHandWorld.y, leverHandWorld.z);

    // Second mason (slightly further back, rests after click)
    painter.drawWorker(camera, mood, {
      wx: blockX - HERO_W * 0.5 - 1.15 - afterSeat * 0.25,
      wy: 0.0,
      wz: -0.45,
      facing: 1,
      lean: lerp(0.18 + activeStrain * 0.40, 0.04, afterSeat),
      crouch: activeStrain * 0.22,
      stride: 0.45,
      handTarget: afterSeat < 0.5 ? { x: lhp.x - 20, y: lhp.y - 10 } : null,
      wipeBrow: smoothstep(56.6, 58.2, t),
      hasHeadcloth: false,
      wind: t * 1.2,
      sunSide: -1,
    });

    // Acacia lever beam (lowers gently after stone seats flush)
    if (afterSeat < 0.88) {
      painter.drawWoodenLever(camera, mood, leverTipWorld, lhp.x, lhp.y, activeStrain * 0.9);
    }

    // Lead foreground mason: pushes lever -> after click rests gentle open hand on the warm smooth white limestone!
    const touchHandU = bellPulse(t, 56.2, 57.3, 58.9);
    const stoneRestWorld = { x: blockX - 0.15, y: HERO_H + 0.02, z: 0.45 };
    const stoneRestP = project3D(camera, stoneRestWorld.x, stoneRestWorld.y, stoneRestWorld.z);
    const leadHand =
      t < 55.9
        ? { x: lhp.x, y: lhp.y }
        : touchHandU > 0.05
        ? { x: lerp(lhp.x, stoneRestP.x, touchHandU), y: lerp(lhp.y, stoneRestP.y, touchHandU) }
        : null;

    painter.drawWorker(camera, mood, {
      wx: blockX - HERO_W * 0.5 - 0.88 - afterSeat * 0.12,
      wy: 0.0,
      wz: 0.55,
      facing: 1,
      lean: lerp(0.22 + activeStrain * 0.46, 0.12 * touchHandU, afterSeat),
      crouch: activeStrain * 0.24,
      stride: 0.5,
      handTarget: leadHand,
      hasHeadcloth: true,
      wind: t * 1.2,
      sunSide: -1,
    });

    // HERO MOMENT (t = 55.65s): Crisp luminous puff of fine golden limestone dust rising from the closed hairline seam!
    painter.drawDustPuff(camera, 0.0, 0.65, 0.58, t - 55.65, 1.85, 76, [255, 232, 186], 0.68);
    painter.drawDustPuff(camera, 0.0, 0.25, 0.62, t - 55.68, 1.4, 52, [250, 224, 174], 0.45);

    painter.drawAmbientDust(t, mood, 0.95, 1.15);
    painter.drawCinematicFinish(t, mood);
  }

  // =========================================================================
  // ACT 6: KEABADIAN DI SENJA (59.0s – 72.0s) — Seamless Continuous Dusk Pull-Back
  // =========================================================================
  function renderAct6(t, mood) {
    setOnlyGroup(groups.duskMonumentGroup);

    const lt = clamp(t - 59.0, 0, 13.0); // 0 .. 13.0s
    const u = lt / 13.0;

    // Silky-smooth logarithmic continuous pull-back from 1 newly placed gleaming stone (dist = 4.6m)
    // all the way out to the colossal Great Pyramid of Giza silhouette at twilight (dist = 245m)!
    const pullEase = smootherstep(0.05, 0.98, u);
    const dist = 4.6 * Math.pow(245 / 4.6, pullEase);

    const startY = props.HERO_COURSE_Y + 0.55;
    const startZ = props.HERO_COURSE_Z;

    // Target glides gently from the single placed hero stone -> geometric heart of the entire Great Pyramid!
    const targetEase = smootherstep(0.12, 0.92, u);
    const tx = lerp(0.0, -8.0, targetEase);
    const ty = lerp(props.HERO_COURSE_Y, 33.0, targetEase);
    const tz = lerp(startZ, 0.0, targetEase);

    // Camera pulls back along sweeping front-right-to-slightly-centered hero monumental axis
    const camX = tx + lerp(1.1, 46.0, pullEase);
    const camY = lerp(startY, 24.0, Math.pow(pullEase, 0.72));
    const camZ = tz + dist;

    camera.fov = lerp(34, 42, pullEase);
    camera.updateProjectionMatrix();
    camera.position.set(camX, camY, camZ);
    _target.set(tx, ty, tz);
    camera.lookAt(_target);

    // Boost electrum-gold pyramidion sunset glint right as the sun dips low (65.5s -> 70.5s)!
    const capstoneGlow = bellPulse(t, 64.5, 68.5, 72.5);
    props.electrumMat.emissiveIntensity = 0.25 + capstoneGlow * 0.95;

    // Expand shadow frustum dynamically as camera reveals the full 118m pyramid & desert dunes!
    const shadowSpan = lerp(16, 135, smoothstep(0.15, 0.85, u));
    applyMood(mood, t, _target, shadowSpan);
    renderer.render(scene, camera);

    // --- 2D PAINTERLY OVERLAY (ACT 6) ---
    painter.clear();

    // Final grazing copper sunset shaft across the upper slope & capstone
    const beamIntensity = (1 - smoothstep(66.5, 71.5, t)) * 0.14;
    painter.drawSunbeams(mood, -120, -20, 0.42, 3, beamIntensity, t);

    // Our two masons on the upper ledge stepping back & gazing quietly outward as they recede naturally into scale!
    if (lt < 5.5) {
      const mAlpha = 1 - smoothstep(3.8, 5.4, lt);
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

    // Flickering warm amber torches igniting across the workers' village + electrum capstone glow!
    painter.drawDuskGlows(
      camera,
      t,
      props.torchPositions,
      { x: 0, y: 73.5, z: 0 },
      capstoneGlow
    );

    // Gentle dusk windblown sand wisps across the desert
    painter.drawAmbientDust(t, mood, lerp(0.8, 0.45, u), 1.6);
    painter.drawCinematicFinish(t, mood);
  }

  // Master pure frame entry point
  function renderAt(rawT) {
    const t = clamp(Number(rawT) || 0, 0, 72.0);
    const mood = getMoodAt(t);

    if (t < 11.5) {
      renderAct1(t, mood);
    } else if (t < 23.5) {
      renderAct2(t, mood);
    } else if (t < 37.5) {
      renderAct3(t, mood);
    } else if (t < 48.5) {
      renderAct4(t, mood);
    } else if (t < 59.0) {
      renderAct5(t, mood);
    } else {
      renderAct6(t, mood);
    }
  }

  return { renderAt };
}
