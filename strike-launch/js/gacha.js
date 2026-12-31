/* 스타이크:출시 — 사출 게이트 시네마틱 3D 뽑기(가챠) 연출 */
(function () {
  'use strict';
  var SL = window.SL = window.SL || {};
  var T = SL.Textures, G = SL.Geo;

  var TL = { charge: 1.05, launch: 1.8, descent: 2.6, end: 4.5 };
  var RC = {
    R:   { beam: 0x3f9bff, glow: 0x5fb4ff, cutinMain: 'LAUNCH!', cutinSub: 'STANDARD FRAME', aura: false, lightning: null, slow: false, shake: 0.18, flash: 0.32, rings: 1, rainbow: false, panels: false, burst: 90 },
    SR:  { beam: 0xa45cff, glow: 0xd39bff, cutinMain: 'HIGH SPEC DETECTED', cutinSub: 'ELITE FRAME — SR', aura: true, lightning: null, slow: false, shake: 0.42, flash: 0.5, rings: 2, rainbow: false, panels: false, burst: 150, second: 0xffc04a },
    SSR: { beam: 0xffd24a, glow: 0xffe58a, cutinMain: 'TARGET LOCK!', cutinSub: 'NEWTYPE AWAKENING — SSR', aura: true, lightning: [0x6dffb0, 0xffd24a], slow: true, shake: 0.75, flash: 0.72, rings: 3, rainbow: false, panels: false, burst: 230, second: 0x6dffb0 },
    UR:  { beam: 0xff4a6a, glow: 0xffd0ff, cutinMain: 'LIMIT BREAK!!', cutinSub: 'ULTIMATE RARE — STRIKE ZERO', aura: true, lightning: [0xff4a6a, 0xffd24a, 0x6dffb0, 0x6fa8ff], slow: true, shake: 1.0, flash: 0.95, rings: 4, rainbow: true, panels: true, burst: 320, second: 0xffd24a }
  };
  var RAINBOW = [0xff3355, 0xff9a2a, 0xffe23a, 0x46e08a, 0x3fb8ff, 0x8a5cff];

  function basic(color, opacity, additive) {
    return new THREE.MeshBasicMaterial({ color: color, transparent: opacity < 1, opacity: opacity == null ? 1 : opacity, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
  }
  function std(color, o) { return new THREE.MeshStandardMaterial(Object.assign({ color: color, metalness: 0.6, roughness: 0.42 }, o || {})); }
  function mesh(geo, m, x, y, z, parent, rx, ry, rz) {
    var o = new THREE.Mesh(geo, m);
    o.position.set(x || 0, y || 0, z || 0);
    if (rx) o.rotation.x = rx; if (ry) o.rotation.y = ry; if (rz) o.rotation.z = rz;
    if (parent) parent.add(o);
    return o;
  }

  var GA = SL.Gacha = {
    scene: null, camera: null, phase: 'idle', sub: 'idle', t: 0, ts: 0,
    rarity: 'R', featured: null, mode: 'single', results: [], hero: null, heroUnit: null,
    onEvent: null, flags: {}, slowT: 0, shake: 0, revealSpin: 0, detailUnit: null
  };

  /* ------------------------------------------------------------------ */
  SL.Gacha.RC = RC;
  GA.init = function () {
    var scene = new THREE.Scene();
    scene.background = new THREE.Color(0x03050d);
    scene.fog = new THREE.FogExp2(0x070a1c, 0.0045);
    GA.scene = scene;
    GA.camera = new THREE.PerspectiveCamera(52, 16 / 9, 0.1, 1200);
    GA.camera.position.set(0, 5.4, 19);
    GA.camBase = new THREE.Vector3(0, 5.4, 19);
    GA.camLook = new THREE.Vector3(0, 5, -13);

    SL.addSpaceBackdrop(scene, { seed: 1337, stars: 2000 });
    /* 조명 */
    var hemi = new THREE.HemisphereLight(0x88b8ff, 0x241634, 0.85); scene.add(hemi);
    var key = new THREE.DirectionalLight(0xfff2e0, 3.0); key.position.set(9, 18, 18); key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024); key.shadow.camera.left = -16; key.shadow.camera.right = 16; key.shadow.camera.top = 20; key.shadow.camera.bottom = -6; key.shadow.camera.near = 1; key.shadow.camera.far = 80; key.shadow.bias = -0.0005;
    scene.add(key); scene.add(key.target); key.target.position.set(0, 2, 4);
    var rim = new THREE.DirectionalLight(0x5fb8ff, 1.1); rim.position.set(-14, 8, -18); scene.add(rim);
    var fill = new THREE.DirectionalLight(0xcfe8ff, 1.9); fill.position.set(-9, 9, 26); scene.add(fill); fill.target.position.set(0, 2, 6); scene.add(fill.target);
    GA.flashLight = new THREE.PointLight(0xffffff, 0, 120, 2); GA.flashLight.position.set(0, 6, -6); scene.add(GA.flashLight);
    GA.padLight = new THREE.PointLight(0xffd24a, 380, 42, 2); GA.padLight.position.set(0, 5.5, 10.5); scene.add(GA.padLight);

    /* ---------- 사출 게이트/캐터펄트 스테이지 ---------- */
    var stage = new THREE.Group(); scene.add(stage); GA.stage = stage;

    /* 활주로 데크 */
    var deckTex = T.makeDeck(); deckTex.repeat.set(2, 9);
    var runwayMat = new THREE.MeshStandardMaterial({ map: deckTex, color: 0xa8b6d0, metalness: 0.55, roughness: 0.55 });
    var runway = mesh(G.box(12, 0.8, 50), runwayMat, 0, -0.42, -8, stage);
    runway.receiveShadow = true;
    /* 측면 레일 + 발광 스트립 */
    var railMat = std('#3a4560', { metalness: 0.75, roughness: 0.38 });
    [-1, 1].forEach(function (s) {
      var rail = mesh(G.box(1.0, 1.1, 50), railMat, s * 6.2, 0.55, -8, stage); rail.castShadow = true;
      mesh(G.box(0.22, 0.12, 48), basic(0x4fd8ff, 0.95), s * 5.55, 0.12, -8, stage);
      mesh(G.box(1.02, 0.36, 49), new THREE.MeshStandardMaterial({ map: T.makeHazard(), metalness: 0.3, roughness: 0.6 }), s * 6.2, 0.4, -8, stage);
      /* 레일 위 경광등 */
      for (var li = 0; li < 7; li++) {
        var lm = mesh(G.box(0.5, 0.28, 0.5), basic(li % 2 ? 0xffb040 : 0x4fd8ff, 0.95), s * 6.2, 1.25, -26 + li * 6.5, stage);
        lm.userData.blink = li + (s > 0 ? 3 : 0);
      }
    });
    /* 중앙 캐터펄트 슈트 (발광 레일) */
    mesh(G.box(0.36, 0.08, 42), basic(0xffb040, 0.75), -1.4, 0.05, -6, stage);
    mesh(G.box(0.36, 0.08, 42), basic(0xffb040, 0.75), 1.4, 0.05, -6, stage);
    for (var ci = 0; ci < 10; ci++) mesh(G.box(3.0, 0.06, 0.28), basic(0x4fd8ff, 0.55), 0, 0.05, -24 + ci * 4.2, stage);

    /* 게이트 프레임 */
    var gateZ = -22;
    var frameMat = std('#4a5674', { metalness: 0.72, roughness: 0.4 });
    [-1, 1].forEach(function (s) {
      var pil = mesh(G.box(2.6, 12.5, 2.6), frameMat, s * 5.9, 6.25, gateZ, stage); pil.castShadow = true;
      mesh(G.box(2.7, 5.5, 2.7), new THREE.MeshStandardMaterial({ map: T.makeHazard(), metalness: 0.3, roughness: 0.55 }), s * 5.9, 1.4, gateZ, stage);
      mesh(G.box(0.3, 9.5, 0.5), basic(0x4fd8ff, 0.95), s * 4.55, 6.1, gateZ + 1.32, stage);
      mesh(G.box(1.8, 0.34, 0.4), basic(0xffb040, 0.95), s * 5.9, 10.6, gateZ + 1.35, stage);
      var gl = SL.makeGlowSprite(0x59c8ff, 9, 0.55); gl.position.set(s * 4.9, 6, gateZ + 1.6); stage.add(gl);
    });
    var lintel = mesh(G.box(15.2, 2.4, 2.9), frameMat, 0, 12.7, gateZ, stage); lintel.castShadow = true;
    mesh(G.box(12.5, 0.5, 0.35), basic(0xffb040, 0.95), 0, 12.1, gateZ + 1.55, stage);
    /* 게이트 상단 "CATAPULT 01" 표지판 */
    var signC = document.createElement('canvas'); signC.width = 512; signC.height = 96;
    var sx = signC.getContext('2d');
    sx.fillStyle = 'rgba(8,14,28,0.9)'; sx.fillRect(0, 0, 512, 96);
    sx.strokeStyle = '#4fd8ff'; sx.lineWidth = 4; sx.strokeRect(4, 4, 504, 88);
    sx.fillStyle = '#c8f2ff'; sx.font = 'bold 52px sans-serif'; sx.textAlign = 'center'; sx.textBaseline = 'middle';
    sx.fillText('CATAPULT // 01', 256, 50);
    var signTex = new THREE.CanvasTexture(signC); signTex.colorSpace = THREE.SRGBColorSpace;
    mesh(new THREE.PlaneGeometry(10.4, 1.9), new THREE.MeshBasicMaterial({ map: signTex, toneMapped: false }), 0, 16.1, gateZ + 1.5, stage);

    /* 내부 게이트 코어(발광 디스크) */
    var coreMat = new THREE.MeshBasicMaterial({ color: 0x4fb8ff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, map: T.makeGlow() });
    GA.core = mesh(new THREE.CircleGeometry(4.6, 40), coreMat, 0, 6.2, gateZ, stage);
    GA.coreRing = new THREE.Mesh(new THREE.TorusGeometry(4.7, 0.28, 10, 48), basic(0x4fd8ff, 0.95));
    GA.coreRing.position.set(0, 6.2, gateZ + 0.15); stage.add(GA.coreRing);

    /* 게이트 도어 패널 (닫힘 → 좌우로 열림) */
    GA.doorL = new THREE.Group(); GA.doorR = new THREE.Group();
    [-1, 1].forEach(function (s) {
      var dg = s < 0 ? GA.doorL : GA.doorR;
      dg.position.set(s * 2.3, 6.15, gateZ + 0.7); stage.add(dg);
      var p = mesh(G.box(4.4, 9.6, 0.6), std('#2b3550', { metalness: 0.7, roughness: 0.38 }), 0, 0, 0, dg); p.castShadow = true;
      mesh(G.box(4.42, 1.2, 0.64), new THREE.MeshStandardMaterial({ map: T.makeHazard(), metalness: 0.3, roughness: 0.6 }), 0, 3.9, 0, dg);
      mesh(G.box(4.42, 0.5, 0.64), basic(0x4fd8ff, 0.85), 0, -3.6, 0, dg);
      mesh(G.box(0.26, 7.6, 0.66), basic(s < 0 ? 0x4fd8ff : 0xffb040, 0.8), s * -2.0, -0.4, 0, dg);
      dg.userData.homeX = s * 2.3; dg.userData.side = s;
    });

    /* 오버헤드 갠트리 아치 3개 */
    for (var gi = 0; gi < 3; gi++) {
      var gz = -14 + gi * 9;
      [-1, 1].forEach(function (s) {
        var post = mesh(G.box(1.0, 9.5, 1.0), frameMat, s * 7.1, 4.75, gz, stage); post.castShadow = true;
        mesh(G.box(0.16, 7.2, 0.2), basic(0x4fd8ff, 0.85), s * 6.55, 4.4, gz + 0.52, stage);
      });
      mesh(G.box(15.2, 0.9, 1.1), frameMat, 0, 9.9, gz, stage);
      mesh(G.box(10, 0.22, 0.2), basic(0xffb040, 0.9), 0, 9.4, gz + 0.58, stage);
      /* 매달린 사출 암 */
      mesh(G.box(0.4, 2.0, 0.4), frameMat, 0, 8.4, gz, stage);
      var lgp = SL.makeGlowSprite(0x9fe8ff, 5.5, 0.75); lgp.position.set(0, 7.1, gz + 0.3); stage.add(lgp);
    }

    /* 측면 설비: 컨테이너, 크레인, 연료 탱크 */
    var crateMat = std('#46557a', { metalness: 0.5, roughness: 0.5 });
    var crateMat2 = std('#8a5a3a', { metalness: 0.45, roughness: 0.55 });
    [[-10.5, 1.6, 2, 3.2, 3.2, 4.4, 0], [-11, 2.2, -8, 3.4, 4.4, 3.0, 1], [10.6, 1.8, -3, 3.6, 3.6, 4.2, 1], [11, 2.4, 7, 3.2, 4.8, 3.2, 0], [-10.8, 1.4, 11, 3.4, 2.8, 3.4, 0], [10.4, 1.4, 14, 3.0, 2.8, 4.0, 1]].forEach(function (c) {
      var cr = mesh(G.box(c[3], c[4], c[5]), c[6] ? crateMat2 : crateMat, c[0], c[1], c[2], stage);
      cr.castShadow = true;
      mesh(G.box(c[3] + 0.06, c[4] + 0.06, c[5] * 0.2), new THREE.MeshStandardMaterial({ map: T.makeHazard(), metalness: 0.3, roughness: 0.6 }), c[0], c[1], c[2], stage);
    });
    for (var ti = 0; ti < 2; ti++) {
      var tank = mesh(G.cyl(2.0, 2.0, 6.5, 16), std('#7b8aa5', { metalness: 0.72, roughness: 0.33 }), ti ? 14.5 : -14.5, 3.25, -16, stage);
      tank.castShadow = true;
      mesh(G.cyl(2.06, 2.06, 0.5, 16), new THREE.MeshStandardMaterial({ map: T.makeHazard(), metalness: 0.3, roughness: 0.6 }), ti ? 14.5 : -14.5, 4.6, -16, stage);
      var tg = SL.makeGlowSprite(0xff5b3c, 3, 0.6); tg.position.set(ti ? 14.5 : -14.5, 7.2, -16); stage.add(tg);
    }

    /* ---------- 리빌 패드 (기체 등장 지점) ---------- */
    var padZ = 6;
    var pad = mesh(G.cyl(5.0, 5.5, 0.6, 40), std('#2e3a55', { metalness: 0.7, roughness: 0.4 }), 0, 0.3, padZ, stage);
    pad.receiveShadow = true;
    GA.padRingMat = new THREE.MeshBasicMaterial({ color: 0x4fd8ff, toneMapped: false });
    GA.padRing = mesh(new THREE.TorusGeometry(4.6, 0.12, 8, 64), GA.padRingMat, 0, 0.64, padZ, stage, Math.PI / 2);
    GA.padRing2 = mesh(new THREE.TorusGeometry(3.6, 0.07, 8, 64), GA.padRingMat, 0, 0.65, padZ, stage, Math.PI / 2);
    var padHazard = mesh(new THREE.RingGeometry(4.8, 5.4, 48), new THREE.MeshStandardMaterial({ map: T.makeHazard(), metalness: 0.3, roughness: 0.6, side: THREE.DoubleSide }), 0, 0.62, padZ, stage, -Math.PI / 2);
    GA.padZ = padZ;

    /* ---------- 빔 기둥 (등급 색상) ---------- */
    GA.beamG = new THREE.Group(); GA.beamG.position.set(0, 0, padZ); stage.add(GA.beamG);
    GA.beamOuter = mesh(G.cyl(2.3, 1.3, 30, 24, 1, true), basic(0x4fa8ff, 0.35, true), 0, 15, 0, GA.beamG);
    GA.beamInner = mesh(G.cyl(0.9, 0.5, 30, 16, 1, true), basic(0xffffff, 0.75, true), 0, 15, 0, GA.beamG);
    GA.beamG.visible = false;

    /* 게이트로부터 나오는 수평 빔/궤적 */
    GA.trailG = new THREE.Group(); stage.add(GA.trailG);
    GA.trail = mesh(G.cyl(0.6, 0.9, 28, 12, 1, true), basic(0x4fa8ff, 0.6, true), 0, 6.0, -8, GA.trailG, Math.PI / 2);
    GA.trailG.visible = false;

    /* ---------- UR 컨테이너 + 위성 실드 패널 ---------- */
    GA.panels = [];
    GA.container = new THREE.Group(); GA.container.position.set(0, 16, padZ); stage.add(GA.container);
    for (var pi = 0; pi < 4; pi++) {
      var pg = new THREE.Group();
      var ang = pi / 4 * Math.PI * 2 + Math.PI / 4;
      pg.position.set(Math.sin(ang) * 2.05, 0, Math.cos(ang) * 2.05);
      pg.rotation.y = ang;
      GA.container.add(pg);
      var pn = mesh(G.box(2.7, 6.4, 0.3), std(pi % 2 ? '#c9d4ea' : '#9fb0cc', { metalness: 0.75, roughness: 0.3 }), 0, 2.9, 0, pg); pn.castShadow = true;
      mesh(G.box(2.74, 0.62, 0.34), new THREE.MeshStandardMaterial({ map: T.makeHazard(), metalness: 0.3, roughness: 0.55 }), 0, 4.75, 0, pg);
      mesh(G.box(0.2, 4.4, 0.36), basic(0xffd24a, 0.95), 0, 2.8, 0.02, pg);
      mesh(G.box(2.7, 0.18, 0.38), basic(0x4fd8ff, 0.9), 0, 1.0, 0.02, pg);
      GA.panels.push(pg);
      pg.userData.ang = ang;
    }
    /* 위성 링 (열리며 상승) */
    GA.satRing = new THREE.Group(); GA.satRing.position.set(0, 3.2, padZ); stage.add(GA.satRing);
    var satT = mesh(new THREE.TorusGeometry(4.2, 0.16, 8, 48), std('#d8b04a', { metalness: 0.85, roughness: 0.25 }), 0, 0, 0, GA.satRing, Math.PI / 2);
    for (var si = 0; si < 4; si++) {
      var sa = si / 4 * Math.PI * 2;
      var satPod = mesh(G.box(1.1, 0.5, 1.8), std('#c8d4ec', { metalness: 0.7, roughness: 0.3 }), Math.cos(sa) * 4.2, 0, Math.sin(sa) * 4.2, GA.satRing, 0, -sa);
      mesh(G.box(0.5, 0.16, 0.6), basic(0x6dffb0, 0.95), 0, 0.32, 0, satPod);
    }
    GA.satRing.visible = false;
    GA.satT = satT;
    GA.panelFly = [];

    /* ---------- 레인보우 빔 (UR) ---------- */
    GA.rainbowG = new THREE.Group(); GA.rainbowG.position.set(0, 0, padZ - 6.5); stage.add(GA.rainbowG);
    for (var ri = 0; ri < RAINBOW.length; ri++) {
      var rb = mesh(G.cyl(0.3, 0.3, 22, 10, 1, true), basic(RAINBOW[ri], 0.4, true), (ri - 2.5) * 2.35, 11, 0, GA.rainbowG);
      rb.userData.phase = ri * 0.9;
      var rbGlow = SL.makeGlowSprite(RAINBOW[ri], 5.5, 0.45); rbGlow.position.set(0, 0, 0); rb.add(rbGlow);
      var rbGlow2 = SL.makeGlowSprite(RAINBOW[ri], 7, 0.4); rbGlow2.position.set(0, -10, 0); rb.add(rbGlow2);
    }
    GA.rainbowG.visible = false;

    /* ---------- 충격파 링 풀 ---------- */
    GA.rings = [];
    for (var qi = 0; qi < 5; qi++) {
      var rm = new THREE.Mesh(new THREE.RingGeometry(0.86, 1.0, 64), basic(0xffffff, 0.8, true));
      rm.rotation.x = -Math.PI / 2; rm.visible = false; scene.add(rm);
      GA.rings.push({ mesh: rm, t: 0, dur: 0.6, active: false, max: 10, y: 0.7 });
    }

    /* ---------- 번개 (SSR/UR 뉴타입 오라) ---------- */
    GA.bolts = [];
    for (var bi = 0; bi < 4; bi++) {
      var bg = new THREE.BufferGeometry();
      var pts = new Float32Array(40 * 3);
      bg.setAttribute('position', new THREE.BufferAttribute(pts, 3));
      var line = new THREE.LineSegments(bg, new THREE.LineBasicMaterial({ color: 0xffd24a, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
      line.frustumCulled = false; line.visible = false; scene.add(line);
      GA.bolts.push({ line: line, active: false, phase: bi });
    }
    GA.boltTimer = 0;

    /* ---------- 분열 빛살 (REVEAL) ---------- */
    GA.rays = new THREE.Group(); GA.rays.position.set(0, 2.2, padZ); stage.add(GA.rays);
    for (var yi = 0; yi < 9; yi++) {
      var rayMat = basic(yi < RAINBOW.length && false ? RAINBOW[yi] : 0xffffff, 0.0, true);
      var ray = mesh(G.box(0.5, 0.14, 15), rayMat, 0, (yi - 4) * 0.55, 0, GA.rays);
      ray.rotation.y = yi / 9 * Math.PI * 2;
      ray.position.x = Math.sin(ray.rotation.y) * 8.5; ray.position.z = Math.cos(ray.rotation.y) * 8.5;
      ray.userData.ang = ray.rotation.y;
    }
    GA.rays.visible = false;

    /* ---------- 오라 스프라이트 ---------- */
    GA.aura = SL.makeGlowSprite(0xffd24a, 13, 0); GA.aura.position.set(0, 2.4, padZ); stage.add(GA.aura);
    GA.aura2 = SL.makeGlowSprite(0xffffff, 5, 0); GA.aura2.position.set(0, 2.2, padZ); stage.add(GA.aura2);

    /* ---------- 스파크 파티클 ---------- */
    var NP = 340;
    GA.pN = NP;
    var pPos = new Float32Array(NP * 3), pCol = new Float32Array(NP * 3);
    for (var i = 0; i < NP; i++) { pPos[i * 3 + 1] = -999; }
    var pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
    var pMat = new THREE.PointsMaterial({ size: 0.55, map: T.makeGlow(), vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
    GA.pPts = new THREE.Points(pGeo, pMat); GA.pPts.frustumCulled = false; scene.add(GA.pPts);
    GA.pPos = pPos; GA.pCol = pCol;
    GA.parts = [];
    for (var j = 0; j < NP; j++) GA.parts.push({ life: 0, max: 1, x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0, r: 1, g: 1, b: 1 });

    for (var di = 0; di < 4; di++) GA.rings[di].mesh.material.side = THREE.DoubleSide;
  };

  GA.colorVec = function (hex) { var c = new THREE.Color(hex); return [c.r, c.g, c.b]; };

  GA.spawnBurst = function (center, count, speed, colorHex, upBias, spread) {
    var c = GA.colorVec(colorHex);
    var n = 0;
    spread = spread == null ? 1.2 : spread;
    for (var i = 0; i < GA.pN && n < count; i++) {
      var p = GA.parts[i];
      if (p.life > 0) continue;
      p.max = p.life = 0.5 + Math.random() * 0.9;
      p.x = center.x + (Math.random() - 0.5) * spread;
      p.y = center.y + (Math.random() - 0.5) * spread;
      p.z = center.z + (Math.random() - 0.5) * spread;
      var th = Math.random() * 6.28, sp = speed * (0.3 + Math.random() * 0.9);
      p.vx = Math.cos(th) * sp * 0.6;
      p.vz = Math.sin(th) * sp * 0.6;
      p.vy = (0.2 + Math.random() * 0.9) * speed * upBias;
      p.r = c[0]; p.g = c[1]; p.b = c[2];
      n++;
    }
  };

  GA.spawnRing = function (pos, colorHex, max, dur, y) {
    for (var i = 0; i < GA.rings.length; i++) {
      var r = GA.rings[i];
      if (!r.active) {
        r.active = true; r.t = 0; r.dur = dur; r.max = max;
        r.mesh.position.set(pos.x, y == null ? 0.8 : y, pos.z);
        r.mesh.material.color.setHex(colorHex);
        r.mesh.visible = true; r.mesh.scale.setScalar(0.5);
        return;
      }
    }
  };

  GA.setupRarity = function (rarity) {
    var rc = RC[rarity] || RC.R;
    GA.rc = rc;
    GA.beamOuter.material.color.setHex(rc.beam);
    GA.beamInner.material.color.setHex(rc.glow);
    GA.trail.material.color.setHex(rc.beam);
    GA.padRingMat.color.setHex(rc.glow);
    GA.core.material.color.setHex(rc.beam);
    GA.coreRing.material.color.setHex(rc.beam);
    GA.aura.material.color.setHex(rc.glow);
    GA.padLight.color.setHex(rc.glow);
    GA.flashLight.color.setHex(rc.glow);
    for (var i = 0; i < GA.rayColorIdx(); i++) {}
    var rayMats = GA.rays.children;
    for (var k = 0; k < rayMats.length; k++) {
      rayMats[k].material.color.setHex(rc.rainbow ? RAINBOW[k % RAINBOW.length] : rc.beam);
    }
  };
  GA.rayColorIdx = function () { return 0; };

  GA.setHero = function (unit) {
    if (GA.hero) { SL.disposeMech(GA.hero); GA.hero = null; }
    GA.heroUnit = unit;
    var mch = SL.buildMech(unit, { scale: 1.22 });
    mch.position.set(0, 0.62, GA.padZ);
    mch.rotation.y = 0.55;
    mch.visible = false;
    GA.scene.add(mch);
    GA.hero = mch;
    /* 장비 포즈: 오른팔 무장 들고 서 있기 */
  };

  /* ---------- 뽑기 시작 ---------- */
  GA.start = function (results, mode) {
    GA.results = results;
    GA.mode = mode;
    var best = results[0];
    for (var i = 0; i < results.length; i++) {
      if (SL.RARITY_ORDER.indexOf(results[i].rarity) > SL.RARITY_ORDER.indexOf(best.rarity)) best = results[i];
    }
    GA.featured = best;
    GA.rarity = best.rarity;
    GA.setupRarity(best.rarity);
    GA.setHero(best.unit);
    GA.phase = 'cine'; GA.sub = 'charge'; GA.t = 0; GA.ts = 0; GA.slowT = 0; GA.shake = 0;
    GA.revealSpin = 0;
    GA.flags = {};
    GA.container.visible = GA.rc.panels;
    GA.satRing.visible = false;
    GA.rainbowG.visible = false;
    GA.boltTimer = 0;
    for (var b = 0; b < GA.bolts.length; b++) { GA.bolts[b].active = false; GA.bolts[b].line.visible = false; }
    for (var r = 0; r < GA.rings.length; r++) { GA.rings[r].active = false; GA.rings[r].mesh.visible = false; }
    GA.beamG.visible = false; GA.trailG.visible = false; GA.rays.visible = false;
    GA.aura.material.opacity = 0; GA.aura2.material.opacity = 0;
  };

  GA.beginReveal = function () {
    GA.phase = 'reveal'; GA.sub = 'reveal'; GA.t = TL.end; GA.ts = TL.end;
    if (GA.hero) GA.hero.visible = true;
    GA.beamG.visible = false; GA.trailG.visible = false;
    GA.container.visible = false;
    GA.hero.position.y = 0.62;
    GA.rainbowG.visible = !!GA.rc.rainbow;
    GA.rays.visible = true;
    GA.aura.material.opacity = 0.15;
    GA.padLight.intensity = 480;
    if (!GA.flags.revealSound) { GA.flags.revealSound = true; SL.Audio.play('gachaReveal', GA.rarity); }
    if (!GA.flags.revealEvent) { GA.flags.revealEvent = true; GA.emit('reveal'); }
  };

  GA.skip = function () {
    if (GA.phase === 'cine') {
      if (!GA.flags.launchSound) { GA.flags.launchSound = true; SL.Audio.play('gachaLaunch', GA.rarity); }
      GA.hero.visible = true;
      GA.beginReveal();
      GA.emit('done');
    }
  };

  GA.emit = function (name, data) { if (GA.onEvent) { try { GA.onEvent(name, data); } catch (e) {} } };

  GA.resetIdle = function () {
    GA.phase = 'idle'; GA.sub = 'idle'; GA.t = 0; GA.ts = 0;
    if (GA.hero) GA.hero.visible = false;
    GA.beamG.visible = false; GA.trailG.visible = false; GA.rays.visible = false; GA.rainbowG.visible = false;
    GA.container.visible = false; GA.satRing.visible = false;
    GA.aura.material.opacity = 0; GA.aura2.material.opacity = 0;
    GA.flashLight.intensity = 0;
    for (var b = 0; b < GA.bolts.length; b++) { GA.bolts[b].active = false; GA.bolts[b].line.visible = false; }
    for (var r = 0; r < GA.rings.length; r++) { GA.rings[r].active = false; GA.rings[r].mesh.visible = false; }
    GA.doorL.position.x = GA.doorL.userData.homeX; GA.doorR.position.x = GA.doorR.userData.homeX;
  };

  /* 결과 그리드에서 기체 상세 보기 */
  GA.showDetail = function (unit) {
    GA.detailUnit = unit;
    GA.rarity = unit.rarity;
    var rc = RC[unit.rarity] || RC.R;
    GA.rc = rc;
    GA.setupRarity(unit.rarity);
    GA.setHero(unit);
    GA.phase = 'detail'; GA.t = TL.end; GA.ts = 0;
    if (GA.hero) { GA.hero.visible = true; GA.hero.position.set(0, 0.62, GA.padZ); GA.hero.rotation.y = 0.6; }
    GA.beamG.visible = false; GA.trailG.visible = false; GA.container.visible = false; GA.rainbowG.visible = !!rc.rainbow;
    GA.rays.visible = true; GA.aura.material.opacity = 0.15; GA.padLight.intensity = 220;
    GA.doorL.position.x = GA.doorL.userData.homeX - 2.45; GA.doorR.position.x = GA.doorR.userData.homeX + 2.45;
  };

  GA.resize = function (w, h) {
    if (!GA.camera) return;
    GA.camera.aspect = w / Math.max(1, h);
    GA.camera.updateProjectionMatrix();
  };

  /* ---------- 매 프레임 업데이트 ---------- */
  var tmpV = new THREE.Vector3();
  GA.update = function (dt, time) {
    if (!GA.scene) return;
    GA.ts += dt;
    var rc = GA.rc || RC.R;
    var rar = GA.rarity;

    /* 대기 상태: 게이트 은은한 발광 + 카메라 천천히 */
    if (GA.phase === 'idle') {
      GA.core.material.opacity = 0.25 + Math.sin(time * 1.4) * 0.08;
      GA.coreRing.rotation.z += dt * 0.35;
      GA.doorL.position.x += (GA.doorL.userData.homeX - GA.doorL.position.x) * Math.min(1, dt * 3);
      GA.doorR.position.x += (GA.doorR.userData.homeX - GA.doorR.position.x) * Math.min(1, dt * 3);
      GA.beamG.visible = false; GA.trailG.visible = false; GA.rays.visible = false;
      GA.aura.material.opacity = Math.max(0, GA.aura.material.opacity - dt);
      GA.flashLight.intensity = Math.max(0, GA.flashLight.intensity - dt * 900);
      GA.camera.position.set(Math.sin(time * 0.22) * 2.6, 5.6 + Math.sin(time * 0.4) * 0.3, 19.5);
      GA.camera.lookAt(0, 5.6, -12);
      GA.camera.fov = 52; GA.camera.updateProjectionMatrix();
      GA.padRing.rotation.z += dt * 0.4;
      updateParticles(dt); updateRings(dt); updateBolts(dt);
      return;
    }

    if (GA.phase === 'cine') {
      var slow = 1;
      if (rc.slow && GA.t < TL.launch + 0.55) slow = 0.45;
      if (rar === 'UR' && GA.t > TL.charge && GA.t < TL.launch + 0.7) slow = 0.35;
      GA.t += dt * slow;
      var t = GA.t;

      /* 사운드·이벤트 트리거 */
      if (!GA.flags.chargeSound) { GA.flags.chargeSound = true; SL.Audio.play('gachaCharge', 1.05); }
      if (!GA.flags.launchSound && t >= TL.charge) {
        GA.flags.launchSound = true; SL.Audio.play('gachaLaunch', rar); GA.shake = rc.shake;
        GA.spawnBurst({ x: 0, y: 6, z: GA.padZ - 22 }, rc.burst, 16, rc.beam, 1.2, 3.5);
        if (rc.second) GA.spawnBurst({ x: 0, y: 6, z: GA.padZ - 22 }, Math.floor(rc.burst * 0.5), 13, rc.second, 1.0, 3);
        GA.spawnRing({ x: 0, y: 6.2, z: GA.padZ - 21 }, rc.beam, 16, 0.7, 0.8);
        GA.emit('launch', { rarity: rar });
      }
      if (t >= TL.descent && !GA.flags.descent) {
        GA.flags.descent = true;
        GA.spawnBurst({ x: 0, y: 1.5, z: GA.padZ }, rc.burst, 11, rc.glow, 1.4, 2.2);
        GA.emit('descent', { rarity: rar });
      }

      /* --- 게이트 개방 + 카메라 급줌 --- */
      var open = Math.min(1, t / 0.85);
      var easeOpen = open * open * (3 - 2 * open);
      GA.doorL.position.x = GA.doorL.userData.homeX - easeOpen * 2.55;
      GA.doorR.position.x = GA.doorR.userData.homeX + easeOpen * 2.55;
      GA.core.material.opacity = 0.3 + easeOpen * 0.65 + Math.sin(time * 22) * 0.06 * easeOpen;
      GA.coreRing.rotation.z += dt * (1 + easeOpen * 8);
      var zoomCore = 1 + easeOpen * 0.35 + (t > TL.charge ? Math.max(0, 1 - (t - TL.charge) * 3) * 0.8 : 0);
      GA.core.scale.setScalar(zoomCore);

      /* 카메라: 대기 → 게이트로 급줌 → 발사 순간 패드로 팬(원경) → 컨테이너 강하 추적 → 리빌 오비트 진입 */
      if (t < TL.charge) {
        var u1 = t / TL.charge; var e1 = u1 * u1;
        GA.camera.position.set(0 + Math.sin(time * 20) * 0.02, 5.4 - e1 * 0.9, 19 - e1 * 11);
        GA.camLook.set(0, 5.8, -20);
        GA.camera.fov = 52 + e1 * 10;
      } else if (t < TL.launch) {
        var u2 = (t - TL.charge) / (TL.launch - TL.charge);
        var e2 = u2 * u2 * (3 - 2 * u2);
        GA.camera.position.set(0, 4.5 + e2 * 2.8 + Math.sin(time * 38) * 0.04, 8 + e2 * 14.5);
        GA.camLook.set(0, 6.0 - e2 * 1.0, -20 + e2 * 24);
        GA.camera.fov = 62 - e2 * 10;
      } else if (t < TL.descent) {
        var u3 = (t - TL.launch) / (TL.descent - TL.launch);
        var e3 = u3 * u3 * (3 - 2 * u3);
        GA.camera.position.set(0, 7.4 - e3 * 2.2, 23.5 - e3 * 4.2);
        GA.camLook.set(0, 5.0 - e3 * 2.0, 4 + e3 * 2);
        GA.camera.fov = 52 - e3 * 7;
      } else {
        var u4 = Math.min(1, (t - TL.descent) / 0.65);
        var e4 = u4 * u4 * (3 - 2 * u4);
        var dd = 10.4 + (1 - e4) * 8.2;
        GA.camera.position.set(Math.sin(0.42) * dd, 2.85 + (1 - e4) * 3.4, GA.padZ + Math.cos(0.42) * dd);
        GA.camLook.set(1.15, 2.25 + (1 - e4) * 2.0, GA.padZ);
        GA.camera.fov = 44 + (1 - e4) * 10;
      }
      GA.camera.lookAt(GA.camLook);
      GA.camera.updateProjectionMatrix();

      /* 빔 기둥: 발사 순간부터 */
      if (t >= TL.charge) {
        GA.beamG.visible = true;
        var bt = t - TL.charge;
        var grow = Math.min(1, bt / 0.18);
        var fade = t < TL.launch + 0.25 ? 1 : Math.max(0, 1 - (t - TL.launch - 0.25) / 0.5);
        GA.beamOuter.material.opacity = 0.27 * fade; GA.beamInner.material.opacity = 0.58 * fade;
        GA.beamOuter.scale.set(0.5 + grow * 0.9, 1, 0.5 + grow * 0.9);
        GA.beamInner.scale.set(1, 1, 1);
        GA.beamG.rotation.y += dt * 2.4;
        GA.trailG.visible = bt < 0.5;
        GA.trail.material.opacity = Math.max(0, 0.5 - bt * 1.2);
        GA.trail.scale.set(1 + Math.sin(time * 50) * 0.2, 1, 1 + Math.sin(time * 50) * 0.2);
      }
      /* 게이트 코어 발사 플래시 */
      if (t >= TL.charge && t < TL.launch + 0.4) {
        var fl = Math.max(0, 1 - (t - TL.charge) / 0.5);
        GA.flashLight.intensity = 1400 * fl;
      } else GA.flashLight.intensity = Math.max(0, GA.flashLight.intensity - dt * 1600);

      /* UR 컨테이너 강하 → 개방 */
      if (rc.panels) {
        GA.container.visible = true;
        var dropT = Math.max(0, t - TL.launch);
        var dropP = Math.min(1, dropT / 0.62);
        var dropE = 1 - Math.pow(1 - dropP, 3);
        GA.container.position.y = 23 - dropE * 22.4;
        if (t >= TL.descent) {
          var op = (t - TL.descent) / 0.55;
          for (var pi = 0; pi < GA.panels.length; pi++) {
            var pg = GA.panels[pi];
            var ang = pg.userData.ang;
            pg.position.set(Math.sin(ang) * (2.05 + op * 5.6), op * 0.8, Math.cos(ang) * (2.05 + op * 5.6));
            pg.rotation.x = op * 0.7 * Math.cos(ang);
            pg.rotation.z = -op * 0.7 * Math.sin(ang);
            pg.visible = op < 1.4;
          }
          GA.container.rotation.y = op * 1.4;
          GA.satRing.visible = op > 0.05;
          GA.satRing.position.y = 2.6 + Math.min(1, op) * 2.4 + Math.sin(time * 2) * 0.15;
          GA.satRing.rotation.y += dt * 1.6;
          GA.rainbowG.visible = op > 0.2;
          if (op > 0.2) pulseRainbow(time);
        } else {
          GA.container.rotation.y += dt * 0.5;
          GA.panels.forEach(function (pg) { pg.visible = true; var a = pg.userData.ang; pg.position.set(Math.sin(a) * 2.05, 0, Math.cos(a) * 2.05); pg.rotation.set(0, a, 0); });
        }
      }

      /* 뉴타입 번개 오라 (SSR/UR) */
      if (rc.aura && t >= TL.charge - 0.15) {
        GA.aura.material.opacity = 0.16 + Math.sin(time * 18) * 0.08;
        GA.aura.scale.setScalar(8.5 + Math.sin(time * 9) * 1.2);
        GA.aura2.material.opacity = 0.12 + Math.sin(time * 24) * 0.08;
        for (var b = 0; b < GA.bolts.length; b++) {
          var bolt = GA.bolts[b];
          bolt.active = rc.lightning && (b < rc.lightning.length || b % 2 === 0);
          if (bolt.active) {
            bolt.line.material.color.setHex(rc.lightning[b % rc.lightning.length]);
            bolt.line.visible = t < TL.reveal || Math.random() > 0.25;
          }
        }
      }
      /* 충격파 링 (런치/디센트/리빌) */
      if (GA.flags.launchSound && !GA.flags.ring1 && t >= TL.charge + 0.05) {
        GA.flags.ring1 = true;
        for (var ri2 = 0; ri2 < rc.rings; ri2++) GA.spawnRing({ x: 0, y: 0, z: GA.padZ }, ri2 % 2 ? rc.glow : rc.beam, 12 + ri2 * 5, 0.8 + ri2 * 0.12, 0.8);
      }
      if (t >= TL.descent && !GA.flags.ring2) {
        GA.flags.ring2 = true;
        GA.spawnRing({ x: 0, y: 0, z: GA.padZ }, rc.glow, 14, 0.65, 0.7);
        if (rc.rainbow) for (var ri3 = 0; ri3 < 3; ri3++) GA.spawnRing({ x: 0, y: 0, z: GA.padZ }, RAINBOW[ri3], 18 + ri3 * 4, 0.8 + ri3 * 0.1, 1.1 + ri3 * 1.5);
      }
      /* 슬로우모션 중 카메라 떨림 */
      if (GA.shake > 0.01) GA.shake *= Math.pow(0.02, dt);
      if (t < TL.descent) {
        GA.camera.position.x += (Math.random() - 0.5) * GA.shake * 0.5;
        GA.camera.position.y += (Math.random() - 0.5) * GA.shake * 0.5;
      }

      /* 디센트→리빌 전환 */
      if (t >= TL.descent) {
        GA.hero.visible = true;
        var ht = t - TL.descent;
        var dropY = Math.max(0, 1 - ht / 0.5);
        GA.hero.position.y = 0.62 + dropY * 16;
        GA.hero.rotation.y = 0.55 + ht * 1.1;
        /* 빛 분열 시작 */
        GA.rays.visible = true;
        var ra = Math.min(1, ht / 0.5);
        for (var ry = 0; ry < GA.rays.children.length; ry++) {
          var ray = GA.rays.children[ry];
          ray.material.opacity = (1 - ra) * 0.8;
          var rad = 1.5 + ra * 11;
          ray.position.x = Math.sin(ray.userData.ang) * rad;
          ray.position.z = Math.cos(ray.userData.ang) * rad;
        }
      }
      if (t >= TL.end) {
        GA.beginReveal();
        GA.emit('done');
      }
      updateParticles(dt); updateRings(dt); updateBolts(dt);
      return;
    }

    /* ----- reveal / detail : 기체 회전·포즈 유지 ----- */
    GA.beamG.visible = false; GA.trailG.visible = false;
    if (GA.hero) {
      GA.hero.visible = true;
      GA.hero.position.y = 0.62 + Math.sin((GA.ts - TL.end) * 1.6) * 0.04;
      GA.hero.rotation.y += dt * (GA.phase === 'reveal' ? 0.5 : 0.75);
      var P = GA.hero.userData.parts;
      /* 영웅 포즈: 한 손 무장, 빔 사벨 점등 */
      SL.animateMech(GA.hero, dt, { speed: 0, time: time, aim: false });
      if (P.blade) P.blade.visible = true;
      P.armR.rotation.x = -0.7 + Math.sin(time * 1.2) * 0.05;
      P.armR.rotation.z = -0.62;
      P.elbowR.rotation.x = -0.18;
      P.armL.rotation.x = 0.22;
      P.armL.rotation.z = 0.3 + Math.sin(time * 0.9) * 0.05;
      P.elbowL.rotation.x = -0.42;
      P.torso.rotation.y = Math.sin(time * 0.6) * 0.14;
      P.head.rotation.y = Math.sin(time * 0.5) * 0.2;
      var fl = P.flames; for (var f = 0; f < fl.length; f++) { fl[f].visible = false; }
      if (P.exhaust) P.exhaust.visible = false;
    }
    /* 분열 빛살 서서히 사라짐 */
    if (GA.rays.visible) {
      var ro = 0;
      for (var rk = 0; rk < GA.rays.children.length; rk++) ro = GA.rays.children[rk].material.opacity;
      ro = Math.max(0.0, ro - dt * 1.1);
      for (var rj = 0; rj < GA.rays.children.length; rj++) GA.rays.children[rj].material.opacity = ro;
      if (ro <= 0.01) GA.rays.visible = false;
    }
    if (GA.rainbowG.visible) pulseRainbow(time);
    if (GA.satRing.visible) { GA.satRing.rotation.y += dt * 1.3; GA.satRing.position.y = 5.2 + Math.sin(time * 1.8) * 0.2; }
    GA.aura.material.opacity = 0.15 + Math.sin(time * 6) * 0.05;
    GA.aura.scale.setScalar(8.5 + Math.sin(time * 5) * 1.0);
    GA.aura2.material.opacity = 0.1 + Math.sin(time * 9) * 0.05;
    GA.core.material.opacity = 0.3;
    GA.flashLight.intensity = Math.max(0, GA.flashLight.intensity - dt * 1200);

    /* 카메라: 패드 주위 오비트 */
    var rt = Math.max(0, GA.ts - TL.end);
    var orb = 0.42 + Math.sin(rt * 0.24) * 0.34;
    var dist = 10.4;
    GA.camera.position.set(Math.sin(orb) * dist, 2.85 + Math.sin(rt * 0.5) * 0.18, GA.padZ + Math.cos(orb) * dist);
    GA.camLook.set(1.15, 2.25, GA.padZ);
    var shake2 = (GA.shake > 0.02 ? GA.shake : 0);
    GA.camera.position.x += (Math.random() - 0.5) * shake2 * 0.4;
    GA.camera.position.y += (Math.random() - 0.5) * shake2 * 0.4;
    if (GA.shake > 0.01) GA.shake *= Math.pow(0.02, dt);
    GA.camera.fov = 44; GA.camera.updateProjectionMatrix();
    GA.camera.lookAt(GA.camLook);
    GA.padRing.rotation.z += dt * 0.4;
    GA.padRing2.rotation.z -= dt * 0.6;
    updateParticles(dt); updateRings(dt); updateBolts(dt);
  };

  function updateParticles(dt) {
    var pos = GA.pPos, col = GA.pCol;
    for (var i = 0; i < GA.pN; i++) {
      var p = GA.parts[i];
      if (p.life > 0) {
        p.life -= dt;
        p.vy -= 5.5 * dt;
        p.vx *= (1 - 0.9 * dt); p.vz *= (1 - 0.9 * dt);
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        if (p.y < 0.1) { p.y = 0.1; p.vy = Math.abs(p.vy) * 0.4; }
        var f = Math.max(0, Math.min(1, p.life / p.max));
        pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z;
        col[i * 3] = p.r * f; col[i * 3 + 1] = p.g * f; col[i * 3 + 2] = p.b * f;
        if (p.life <= 0) { pos[i * 3 + 1] = -999; }
      } else if (pos[i * 3 + 1] !== -999) { pos[i * 3 + 1] = -999; }
    }
    GA.pPts.geometry.attributes.position.needsUpdate = true;
    GA.pPts.geometry.attributes.color.needsUpdate = true;
  }

  function updateRings(dt) {
    for (var i = 0; i < GA.rings.length; i++) {
      var r = GA.rings[i];
      if (!r.active) continue;
      r.t += dt;
      var u = r.t / r.dur;
      if (u >= 1) { r.active = false; r.mesh.visible = false; continue; }
      var sc = 0.6 + u * r.max;
      r.mesh.scale.set(sc, sc, 1);
      r.mesh.material.opacity = (1 - u) * 0.8;
    }
  }

  function pulseRainbow(time) {
    for (var i = 0; i < GA.rainbowG.children.length; i++) {
      var c = GA.rainbowG.children[i];
      if (!c.material) continue;
      c.scale.y = 0.85 + Math.sin(time * 2.6 + c.userData.phase) * 0.15;
      c.material.opacity = 0.28 + 0.16 * Math.sin(time * 3.1 + c.userData.phase);
    }
  }
  var boltTmp = new THREE.Vector3();
  function updateBolts(dt) {
    GA.boltTimer -= dt;
    var regen = GA.boltTimer <= 0;
    if (regen) GA.boltTimer = 0.045;
    for (var b = 0; b < GA.bolts.length; b++) {
      var bolt = GA.bolts[b];
      if (!bolt.active) { bolt.line.visible = false; continue; }
      bolt.line.visible = true;
      if (!regen) continue;
      var arr = bolt.line.geometry.attributes.position.array;
      var N = 20;
      var baseAng = Math.random() * 6.28;
      for (var i = 0; i < N; i++) {
        var u = i / (N - 1);
        var y = 0.4 + u * 7.6;
        var rad = 1.5 + Math.sin(u * Math.PI) * 1.4 + (Math.random() - 0.5) * 0.8;
        var a = baseAng + u * 4.5 + (Math.random() - 0.5) * 0.5 + bolt.phase;
        var x = Math.cos(a) * rad;
        var z = GA.padZ + Math.sin(a) * rad;
        if (i === 0) { arr[0] = x; arr[1] = y; arr[2] = z; }
        var x2 = x + (Math.random() - 0.5) * 1.1, z2 = z + (Math.random() - 0.5) * 1.1, y2 = y + 0.4 + Math.random() * 0.2;
        arr[i * 3] = x; arr[i * 3 + 1] = y; arr[i * 3 + 2] = z;
        /* LineSegments: 각 정점 쌍이 선분 → 정점 i와 j를 번갈아 zigzag로 */
      }
      /* LineSegments용 재구성: (p0,p1),(p1,p2)... */
      var seq = [];
      for (var k = 0; k < N; k++) {
        var u2 = k / (N - 1);
        var yy = 0.4 + u2 * 8.0;
        var rr = 1.6 + Math.sin(u2 * Math.PI) * 1.5 + (Math.random() - 0.5) * 0.7;
        var aa = baseAng + u2 * 5.0 + bolt.phase;
        seq.push([Math.cos(aa) * rr, yy, GA.padZ + Math.sin(aa) * rr]);
      }
      for (var s = 0; s < N - 1 && (s * 2 + 1) < arr.length / 3; s++) {
        arr[s * 6] = seq[s][0]; arr[s * 6 + 1] = seq[s][1]; arr[s * 6 + 2] = seq[s][2];
        arr[s * 6 + 3] = seq[s + 1][0]; arr[s * 6 + 4] = seq[s + 1][1]; arr[s * 6 + 5] = seq[s + 1][2];
      }
      bolt.line.geometry.attributes.position.needsUpdate = true;
    }
  }
})();
