/* 스타이크:출시 — 전투 엔진: 3인칭 메카 액션, 8초 플라이, 시점 전환, 스킬, 파괴 가능 콜로니 시티 */
(function () {
  'use strict';
  var SL = window.SL = window.SL || {};
  var T = SL.Textures, G = SL.Geo;

  var FLY_MAX = 8.0;
  var VIEW_LABEL = { overhead: '머리 위', shoulder: '어깨 위', cockpit: '조종석' };

  var SKILLS = {
    assault: [
      { name: '빔 사벨 연격', en: 'BEAM SABER COMBO', cost: 20, cd: 5, type: 'combo', hits: 4, dmg: 0.72, range: 15 },
      { name: '하이퍼 빔 캐논', en: 'HYPER BEAM CANNON', cost: 30, cd: 8, type: 'beam', dmg: 3.0, range: 48, width: 2.4 },
      { name: '판넬 일제 발사', en: 'FUNNEL BARRAGE', cost: 35, cd: 12, type: 'barrage', dmg: 0.55, count: 8 }
    ],
    sniper: [
      { name: '레일건 저격', en: 'RAIL SNIPE', cost: 25, cd: 7, type: 'beam', dmg: 3.5, range: 66, width: 1.6 },
      { name: '연속 저격', en: 'RAPID SNIPE', cost: 28, cd: 8, type: 'beam', dmg: 2.4, range: 58, width: 3.0 },
      { name: '미사일 세례', en: 'MISSILE RAIN', cost: 35, cd: 12, type: 'barrage', dmg: 0.6, count: 9 }
    ],
    heavy: [
      { name: '해머 강타', en: 'HAMMER SLAM', cost: 22, cd: 6, type: 'slam', dmg: 2.5, radius: 8.5, lunge: 6 },
      { name: '하이퍼 빔 캐논', en: 'HYPER BEAM CANNON', cost: 30, cd: 8, type: 'beam', dmg: 3.2, range: 48, width: 3.0 },
      { name: '미사일 일제 발사', en: 'MISSILE BARRAGE', cost: 35, cd: 12, type: 'barrage', dmg: 0.58, count: 10 }
    ],
    speed: [
      { name: '소닉 블리츠', en: 'SONIC BLITZ', cost: 20, cd: 5, type: 'combo', hits: 5, dmg: 0.62, range: 16 },
      { name: '하이퍼 빔 캐논', en: 'HYPER BEAM CANNON', cost: 30, cd: 8, type: 'beam', dmg: 2.8, range: 46, width: 2.2 },
      { name: '판넬 일제 발사', en: 'FUNNEL BARRAGE', cost: 35, cd: 12, type: 'barrage', dmg: 0.55, count: 8 }
    ],
    newtype: [
      { name: '사이코 웨이브', en: 'PSYCHO WAVE', cost: 24, cd: 6, type: 'slam', dmg: 2.3, radius: 9.5, lunge: 3 },
      { name: '하이퍼 빔 캐논', en: 'HYPER BEAM CANNON', cost: 30, cd: 8, type: 'beam', dmg: 3.1, range: 50, width: 2.8 },
      { name: '판넬 폭풍', en: 'FUNNEL STORM', cost: 35, cd: 12, type: 'barrage', dmg: 0.56, count: 10 }
    ],
    ace: [
      { name: '익시드 슬래시', en: 'EXCEED SLASH', cost: 20, cd: 5, type: 'combo', hits: 5, dmg: 0.68, range: 16 },
      { name: '하이퍼 빔 캐논', en: 'HYPER BEAM CANNON', cost: 30, cd: 8, type: 'beam', dmg: 3.2, range: 52, width: 2.6 },
      { name: 'EX-BURST', en: 'EX-BURST', cost: 40, cd: 14, type: 'burst', dmg: 0.62, count: 14, radius: 10 }
    ]
  };

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerpAngle(a, b, t) {
    var d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
    return a + d * t;
  }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function v3(x, y, z) { return new THREE.Vector3(x, y, z); }

  var B = SL.Battle = {
    active: false, paused: false, phase: 'idle', time: 0, realTime: 0,
    scene: null, camera: null, renderer: null, world: null, lights: null,
    enemies: [], bullets: [], ebullets: [], homings: [], debris: [], targets: [], smokes: [],
    sparks: [], beams: [], rings: [], slashes: [], flashLights: [],
    queue: [], hitstop: 0, shake: 0, onResult: null,
    view: 'overhead', camYaw: 0, camPitch: 0,
    input: { mx: 0, my: 0, atkHeld: false, guardHeld: false },
    settings: { cockpitEnabled: false, defaultView: 'overhead', sensitivity: 1, shake: true, quality: 'high' },
    FLY_MAX: FLY_MAX, VIEW_LABEL: VIEW_LABEL, SKILLS: SKILLS
  };

  B.emit = function (type, data) { B.queue.push({ type: type, data: data || {} }); };
  B.drainEvents = function () { var q = B.queue; B.queue = []; return q; };

  var scene, camera, world, player, ms, playerState;
  var camPos = new THREE.Vector3(0, 20, 40), camLook = new THREE.Vector3(0, 0, 0), camFov = 55;
  var camSnap = true;
  var heroLight = null;

  /* ==================== 초기화 ==================== */
  B.init = function (renderer) {
    B.renderer = renderer;
    scene = new THREE.Scene();
    B.scene = scene;
    scene.background = new THREE.Color(0x04060f);
    scene.fog = new THREE.FogExp2(0x0a1430, 0.0016);
    camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.1, 1500);
    B.camera = camera;

    SL.addSpaceBackdrop(scene, { seed: 2027, stars: 2300 });
    B.lights = SL.addBattleLights(scene);

    heroLight = new THREE.PointLight(0x8fd8ff, 260, 34, 2);
    scene.add(heroLight);

    /* --- FX 풀 --- */
    buildFX();

    B.world = null;
    B.active = false;
  };

  /* ==================== FX 풀 ==================== */
  var sparkIM, sparkDummy = new THREE.Object3D(), sparkColor = new THREE.Color();
  var smokePool = [], smokeGeo;
  function buildFX() {
    /* 1) 스파크 InstancedMesh */
    var SP = 300;
    var sg = new THREE.BoxGeometry(0.075, 0.075, 0.28);
    var sm = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
    sparkIM = new THREE.InstancedMesh(sg, sm, SP);
    sparkIM.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    sparkIM.frustumCulled = false;
    for (var i = 0; i < SP; i++) {
      sparkDummy.position.set(0, -999, 0); sparkDummy.scale.setScalar(0.001); sparkDummy.updateMatrix();
      sparkIM.setMatrixAt(i, sparkDummy.matrix);
      sparkIM.setColorAt(i, sparkColor.setHex(0xffffff));
      B.sparks.push({ life: 0, max: 1, pos: v3(0, -999, 0), vel: v3(0, 0, 0), color: 0xffffff, size: 1, grav: 1, drag: 1 });
    }
    sparkIM.instanceMatrix.needsUpdate = true;
    if (sparkIM.instanceColor) sparkIM.instanceColor.needsUpdate = true;
    scene.add(sparkIM);

    /* 2) 연기 퍼프 */
    smokeGeo = new THREE.IcosahedronGeometry(1, 1);
    for (var s = 0; s < 26; s++) {
      var m = new THREE.Mesh(smokeGeo, new THREE.MeshBasicMaterial({ color: 0x5a5a66, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
      m.visible = false; scene.add(m);
      B.smokes.push({ mesh: m, life: 0, max: 1, vel: v3(0, 0, 0), s0: 1, s1: 2, dark: 0.5 });
    }

    /* 3) 빔 (실린더 가산) */
    var beamGeo = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true);
    for (var b = 0; b < 10; b++) {
      var bm = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
      var mesh = new THREE.Mesh(beamGeo, bm); mesh.visible = false; scene.add(mesh);
      B.beams.push({ mesh: mesh, life: 0, max: 0.2, w: 0.4 });
    }

    /* 4) 충격파 링 */
    var ringGeo = new THREE.RingGeometry(0.82, 1.0, 48);
    for (var r = 0; r < 8; r++) {
      var rm = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
      var rmesh = new THREE.Mesh(ringGeo, rm); rmesh.visible = false; scene.add(rmesh);
      B.rings.push({ mesh: rmesh, life: 0, max: 0.4, scale: 10 });
    }

    /* 5) 베기 아크 */
    var slashGeo = new THREE.TorusGeometry(1.6, 0.11, 5, 20, 2.1);
    for (var k = 0; k < 8; k++) {
      var smat = new THREE.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
      var smesh = new THREE.Mesh(slashGeo, smat); smesh.visible = false; scene.add(smesh);
      B.slashes.push({ mesh: smesh, life: 0, max: 0.24, spin: 0 });
    }

    /* 6) 플래시 포인트 라이트 */
    for (var f = 0; f < 4; f++) {
      var pl = new THREE.PointLight(0xffaa55, 0, 42, 2);
      scene.add(pl);
      B.flashLights.push({ light: pl, life: 0, max: 0.25, peak: 0 });
    }
  }

  /* ==================== FX 스포너 ==================== */
  function spawnSparks(pos, count, colorHex, speed, size, grav) {
    colorHex = colorHex == null ? 0xffc06a : colorHex;
    for (var i = 0; i < B.sparks.length && count > 0; i++) {
      var p = B.sparks[i];
      if (p.life > 0) continue;
      p.max = p.life = rnd(0.25, 0.65);
      p.pos.copy(pos);
      var th = Math.random() * 6.283, ph = Math.acos(2 * Math.random() - 1);
      var sp = (speed || 8) * rnd(0.3, 1);
      p.vel.set(Math.sin(ph) * Math.cos(th) * sp, Math.abs(Math.cos(ph)) * sp * 0.9 + 1.5, Math.sin(ph) * Math.sin(th) * sp);
      p.color = colorHex; p.size = (size || 1) * rnd(0.6, 1.5); p.grav = grav == null ? 1 : grav; p.drag = 1.6;
      count--;
    }
  }
  function spawnSmoke(pos, scale, dark, count) {
    count = count || 1;
    for (var n = 0; n < count; n++) {
      for (var i = 0; i < B.smokes.length; i++) {
        var p = B.smokes[i];
        if (p.life > 0) continue;
        p.max = p.life = rnd(0.9, 1.9);
        p.mesh.position.copy(pos);
        p.mesh.position.x += rnd(-1, 1) * scale * 0.5; p.mesh.position.y += rnd(-0.3, 0.8) * scale; p.mesh.position.z += rnd(-1, 1) * scale * 0.5;
        p.vel.set(rnd(-1.2, 1.2), rnd(0.8, 2.4), rnd(-1.2, 1.2));
        p.s0 = 0.5 * scale; p.s1 = 1.9 * scale; p.dark = dark == null ? 0.5 : dark;
        p.mesh.material.color.setRGB(0.32 + p.dark * 0.3, 0.32 + p.dark * 0.3, 0.36 + p.dark * 0.3);
        p.mesh.scale.setScalar(p.s0); p.mesh.material.opacity = 0.55; p.mesh.visible = true;
        break;
      }
    }
  }
  function spawnBeamFx(start, end, colorHex, width, dur) {
    for (var i = 0; i < B.beams.length; i++) {
      var b = B.beams[i];
      if (b.life > 0) continue;
      b.life = b.max = dur || 0.22; b.w = width || 0.4;
      b.mesh.material.color.setHex(colorHex == null ? 0x7fd8ff : colorHex);
      b.mesh.position.copy(start).lerp(end, 0.5);
      b.mesh.lookAt(end);
      b.mesh.rotateX(Math.PI / 2);
      var len = start.distanceTo(end);
      b.mesh.scale.set(b.w, len, b.w);
      b.mesh.visible = true; b.mesh.material.opacity = 0.95;
      return;
    }
  }
  function spawnRingFx(pos, colorHex, maxR, dur, normal) {
    for (var i = 0; i < B.rings.length; i++) {
      var r = B.rings[i];
      if (r.life > 0) continue;
      r.life = r.max = dur || 0.4; r.scale = maxR || 10;
      r.mesh.material.color.setHex(colorHex == null ? 0xffd24a : colorHex);
      r.mesh.position.copy(pos);
      if (normal) r.mesh.lookAt(pos.clone().add(normal)); else r.mesh.rotation.set(-Math.PI / 2, 0, 0);
      r.mesh.scale.setScalar(0.5); r.mesh.visible = true; r.mesh.material.opacity = 0.9;
      return;
    }
  }
  function spawnSlashFx(pos, colorHex, size, tilt) {
    for (var i = 0; i < B.slashes.length; i++) {
      var s = B.slashes[i];
      if (s.life > 0) continue;
      s.life = s.max = 0.22; s.spin = rnd(-6, 6);
      s.mesh.material.color.setHex(colorHex == null ? 0x9fe8ff : colorHex);
      s.mesh.position.copy(pos);
      s.mesh.rotation.set(rnd(-1.2, 1.2), rnd(0, 6.28), tilt || rnd(-1.5, 1.5));
      s.mesh.scale.setScalar(size || 1.1);
      s.mesh.visible = true; s.mesh.material.opacity = 0.95;
      return;
    }
  }
  function flash(pos, colorHex, intensity, dur) {
    for (var i = 0; i < B.flashLights.length; i++) {
      var f = B.flashLights[i];
      if (f.life > 0) continue;
      f.life = f.max = dur || 0.25; f.peak = intensity || 900;
      f.light.position.copy(pos); f.light.color.setHex(colorHex == null ? 0xffaa55 : colorHex);
      f.light.intensity = f.peak;
      return;
    }
  }
  function explodeFx(pos, scale, colorHex, sound) {
    scale = scale || 1;
    spawnSparks(pos, Math.floor(14 * scale), colorHex == null ? 0xffb040 : colorHex, 9 * scale, 1.2 * scale);
    spawnSparks(pos, Math.floor(6 * scale), 0xffffff, 5 * scale, 1.0 * scale);
    spawnSmoke(pos, 1.2 * scale, 0.4, Math.min(4, Math.ceil(scale * 1.5)));
    spawnRingFx(pos, colorHex == null ? 0xffa040 : colorHex, 6 * scale, 0.42, v3(0, 1, 0));
    flash(pos, colorHex == null ? 0xff9040 : colorHex, 700 * scale, 0.3);
    if (sound !== false) SL.Audio.play(scale >= 1.6 ? 'bigExplosion' : 'explosion');
    B.shake = Math.min(1.4, B.shake + 0.12 * scale);
  }

  /* ==================== 월드 리셋 ==================== */
  function resetWorld() {
    if (B.world && B.world.root) scene.remove(B.world.root);
    /* 콜로니 시티를 매번 새로 구성 (파괴된 구조물 복원) */
    B.world = SL.buildColonyCity(scene);
    B.world.generators = [];
  }

  /* ==================== 미션 시작 ==================== */
  B.start = function (missionId, settingsOverride) {
    var mission = SL.missionById(missionId);
    if (settingsOverride) Object.assign(B.settings, settingsOverride);
    resetWorld();
    clearEntities();

    ms = {
      mission: mission, time: 0, waveIdx: 0, waveDelay: 0.6, spawned: [], kills: 0,
      totalEnemies: 0, targets: [], ship: null, base: null, ended: false, resultSent: false,
      enemySeq: 0, loseDelay: 0, winDelay: 0, addsSpawned: false
    };
    B.ms = ms;
    B.time = 0; B.phase = 'play'; B.active = true; B.paused = false; B.hitstop = 0; B.shake = 0;
    B.queue.length = 0;
    B.bullets.length = 0; B.ebullets.length = 0; B.homings.length = 0; B.debris.length = 0;
    B.targets.length = 0;

    /* ---- 플레이어 생성 ---- */
    var unit = SL.unitById(SL.State.selectedUnit || 'ST-01');
    var enh = (SL.State.owned && SL.State.owned[unit.id]) || 0;
    var mul = SL.enhanceMul(enh);
    var mech = SL.buildMech(unit, { scale: 1.0 });
    scene.add(mech);
    var spawnPos = v3(0, 0, 22);
    mech.position.copy(spawnPos);
    player = {
      unit: unit, mech: mech, enhance: enh,
      pos: spawnPos.clone(), vel: new THREE.Vector3(), yaw: Math.PI, targetYaw: Math.PI,
      hp: Math.round(unit.hp * mul), maxHp: Math.round(unit.hp * mul),
      atk: Math.round(unit.atk * mul), spd: unit.spd, maxEn: unit.en, en: unit.en,
      alt: 0, targetAlt: 0, altVel: 0,
      flyTime: FLY_MAX, flyActive: false, flyCooldown: 0, flyReady: true,
      dashT: 0, dashCd: 0, dashDir: new THREE.Vector3(0, 0, -1),
      guard: false, iframe: 0, invuln: 1.2, alive: true,
      acting: null, atkCd: 0, atkHeldT: 0, comboIdx: 0, comboT: 0,
      skillCd: [0, 0, 0], swingT: null, aimT: 0, squash: 0, speedCur: 0,
      boostFx: false, slashDone: 0, barrier: null, dmgTaken: 0, flyStartT: 0
    };
    playerState = player;
    B.player = player;
    SL.State.stats.missionsStarted = (SL.State.stats.missionsStarted || 0) + 1;

    /* 실드 배리어 메쉬 */
    var barMat = new THREE.MeshBasicMaterial({ color: 0x6fe8ff, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, map: T.makeHex() });
    var barrier = new THREE.Mesh(new THREE.SphereGeometry(2.7, 20, 14), barMat);
    barrier.visible = false; scene.add(barrier);
    player.barrier = barrier;

    /* ---- 미션별 오브젝트 ---- */
    if (mission.type === 'escort') {
      ms.ship = buildShip();
      ms.ship.hp = ms.ship.maxHp = mission.shipHp || 600;
    }
    if (mission.type === 'survive') {
      ms.base = buildBase();
      ms.base.hp = ms.base.maxHp = mission.baseHp || 700;
    }
    if (mission.type === 'targets') {
      (mission.targets || []).forEach(function (tg) {
        var gen = SL.buildGenerator(tg.x, tg.z, tg.hp);
        scene.add(gen.group);
        ms.targets.push(gen);
        B.targets.push(gen);
      });
    }

    /* ---- 카메라/시점 ---- */
    B.view = B.settings.cockpitEnabled && B.settings.defaultView === 'cockpit' ? 'cockpit' : (B.settings.defaultView === 'shoulder' ? 'shoulder' : 'overhead');
    /* 기본 규칙: 첫 시작은 항상 '머리 위' (요구사항) — 설정 기본값이 어깨 위일 때만 예외 */
    B.camYaw = 0; camSnap = true;
    B.emit('missionStart', { mission: mission });
    emitToast(mission.name, mission.desc);
    SL.Audio.setLoop('jet', false);
  };

  function clearEntities() {
    if (player && player.mech) { scene.remove(player.mech); if (player.barrier) scene.remove(player.barrier); }
    B.enemies.forEach(function (e) { if (e.mech) scene.remove(e.mech); });
    B.enemies.length = 0;
    B.bullets.forEach(function (b) { if (b.mesh) scene.remove(b.mesh); });
    B.bullets.length = 0;
    B.ebullets.forEach(function (b) { if (b.mesh) scene.remove(b.mesh); });
    B.ebullets.length = 0;
    B.homings.forEach(function (h) { if (h.mesh) scene.remove(h.mesh); });
    B.homings.length = 0;
    B.debris.forEach(function (d) { if (d.obj && d.obj.parent) d.obj.parent.remove(d.obj); });
    B.debris.length = 0;
    if (ms && ms.ship && ms.ship.group) scene.remove(ms.ship.group);
    if (ms && ms.base && ms.base.group) scene.remove(ms.base.group);
    if (ms && ms.targets) ms.targets.forEach(function (t) { if (t.group.parent) scene.remove(t.group); });
    if (B.targets) B.targets.forEach(function (t) { if (t.group.parent) scene.remove(t.group); });
    B.sparks.forEach(function (p) { p.life = 0; });
    B.smokes.forEach(function (p) { p.life = 0; p.mesh.visible = false; });
    B.beams.forEach(function (b) { b.life = 0; b.mesh.visible = false; });
    B.rings.forEach(function (r) { r.life = 0; r.mesh.visible = false; });
    B.slashes.forEach(function (s) { s.life = 0; s.mesh.visible = false; });
    B.flashLights.forEach(function (f) { f.life = 0; f.light.intensity = 0; });
  }

  B.stop = function () {
    B.active = false; B.phase = 'idle';
    clearEntities();
    player = null; B.player = null; ms = null; B.ms = null;
    SL.Audio.setLoop('jet', false);
  };

  /* ---- 수송선 ---- */
  function buildShip() {
    var grp = new THREE.Group();
    var hullMat = new THREE.MeshStandardMaterial({ color: '#b8c4d8', map: T.makeArmor(), metalness: 0.55, roughness: 0.4 });
    var subMat = new THREE.MeshStandardMaterial({ color: '#37507e', metalness: 0.65, roughness: 0.4 });
    var glowMat = new THREE.MeshBasicMaterial({ color: 0x6fe8ff, toneMapped: false });
    var hull = new THREE.Mesh(G.box(6, 4.2, 14), hullMat); hull.position.y = 4; hull.castShadow = true; grp.add(hull);
    var nose = new THREE.Mesh(G.box(4, 3, 3.5), subMat); nose.position.set(0, 3.9, 8.4); grp.add(nose);
    var top = new THREE.Mesh(G.box(4, 1.4, 9), subMat); top.position.set(0, 6.8, -0.5); grp.add(top);
    [-1, 1].forEach(function (s) {
      var pod = new THREE.Mesh(G.cyl(1.2, 1.4, 5, 10), subMat); pod.rotation.x = Math.PI / 2; pod.position.set(s * 4.2, 3.4, -2); grp.add(pod);
      var wing = new THREE.Mesh(G.box(4.5, 0.4, 4), subMat); wing.position.set(s * 5.6, 4.6, -3.5); wing.rotation.z = s * -0.12; grp.add(wing);
      var eng = new THREE.Mesh(G.cyl(0.8, 1.0, 1.4, 10), new THREE.MeshStandardMaterial({ color: '#22262f', metalness: 0.8, roughness: 0.3 })); eng.rotation.x = Math.PI / 2; eng.position.set(s * 4.2, 3.4, -5.2); grp.add(eng);
      var fl = SL.makeGlowSprite(0x6fe8ff, 5, 0.85); fl.position.set(s * 4.2, 3.4, -6.2); grp.add(fl);
      var strip = new THREE.Mesh(G.box(0.3, 0.6, 10), glowMat); strip.position.set(s * 3.05, 4.6, 0); grp.add(strip);
    });
    var stripe = new THREE.Mesh(G.box(4.2, 0.5, 12), new THREE.MeshStandardMaterial({ map: T.makeHazard(), metalness: 0.3, roughness: 0.6 })); stripe.position.set(0, 6.1, 0); grp.add(stripe);
    scene.add(grp);
    return { group: grp, hp: 600, maxHp: 600, x: 0, z: 24, angle: Math.PI / 2, radius: 5.2, height: 8 };
  }
  function buildBase() {
    var grp = new THREE.Group();
    grp.position.set(0, 0, -36);
    var baseMat = new THREE.MeshStandardMaterial({ color: '#3c4863', metalness: 0.65, roughness: 0.45 });
    var b1 = new THREE.Mesh(G.box(16, 5, 10), baseMat); b1.position.y = 2.5; b1.castShadow = true; grp.add(b1);
    var b2 = new THREE.Mesh(G.box(11, 3, 8), baseMat); b2.position.y = 6.5; grp.add(b2);
    var shieldMat = new THREE.MeshBasicMaterial({ color: 0x4fd8ff, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, map: T.makeHex() });
    var shield = new THREE.Mesh(new THREE.SphereGeometry(10, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2), shieldMat); shield.position.y = 0.2; grp.add(shield);
    var hz = new THREE.Mesh(G.box(16.1, 0.9, 10.1), new THREE.MeshStandardMaterial({ map: T.makeHazard(), metalness: 0.3, roughness: 0.6 })); hz.position.y = 2.2; grp.add(hz);
    var beacon = SL.makeGlowSprite(0x4fd8ff, 9, 0.7); beacon.position.set(0, 9.5, 0); grp.add(beacon);
    scene.add(grp);
    return { group: grp, hp: 700, maxHp: 700, x: 0, z: -36, radius: 9, height: 9, shield: shield };
  }

  function emitToast(title, sub) { B.emit('toast', { title: title, sub: sub }); }

  /* ==================== 스폰 ==================== */
  function pickUnit(cls, rar) {
    var pool = SL.units.filter(function (u) { return u.cls === cls && u.rarity === rar; });
    if (!pool.length) pool = SL.units.filter(function (u) { return u.cls === cls; });
    return pool[(Math.random() * pool.length) | 0] || SL.units[0];
  }

  B.spawnEnemy = function (spec, posOverride) {
    var mission = ms.mission;
    var unit = spec.u != null ? SL.units[spec.u] : pickUnit(spec.cls, spec.rar);
    var boss = !!spec.boss, elite = !!spec.elite;
    var scale = boss ? (spec.final ? 1.85 : 1.55) : (elite ? 1.18 : 1.0);
    var colors = boss ? SL.enemyColors(true) : SL.enemyColors(false);
    if (spec.final) colors = { main: '#e8ecf5', sub: '#171a26', accent: '#ffcf4a', glow: '#ff3b3b', eye: '#ff2a2a', frame: '#1a1c26' };
    var mech = SL.buildMech(unit, { enemy: true, boss: boss, colors: colors, scale: scale });
    scene.add(mech);

    var levelMul = 1 + mission.level * 0.035;
    var hp = Math.round(unit.hp * mission.hpMul * levelMul * (boss ? (spec.final ? 2.6 : 2.0) : elite ? 1.45 : 1));
    var atk = Math.round(unit.atk * mission.atkMul * levelMul * (boss ? 1.2 : 1));
    var spd = unit.spd * (boss ? 0.78 : 0.94);

    var pos;
    if (posOverride) pos = posOverride.clone();
    else if (boss) {
      var bz = Math.max(-58, Math.min(40, player.pos.z - 30));
      var bx = clamp(rnd(-10, 10), -60, 60);
      pos = v3(bx, 0, bz);
      for (var bt2 = 0; bt2 < 10 && collidesStructure(pos, 3); bt2++) { pos.x = bx + bt2 * 3 * (bt2 % 2 ? 1 : -1); pos.z = bz - (bt2 % 3); }
    }
    else {
      for (var tries = 0; tries < 12; tries++) {
        var a = Math.random() * Math.PI * 2, d = rnd(34, 52);
        pos = v3(player.pos.x + Math.cos(a) * d, 0, player.pos.z + Math.sin(a) * d);
        if (Math.sqrt(pos.x * pos.x + pos.z * pos.z) < 82 && !collidesStructure(pos, 2)) break;
      }
    }
    pos.y = 0;
    var e = {
      id: ++ms.enemySeq, mech: mech, unit: unit, spec: spec, boss: boss, elite: elite, final: !!spec.final,
      name: (boss ? (spec.bossName || unit.name) : unit.name), fullName: (boss ? 'BOSS · ' : '') + unit.code + ' ' + (spec.bossName || unit.name),
      hp: hp, maxHp: hp, atk: atk, spd: spd,
      pos: pos.clone(), yaw: 0, alt: 0, radius: boss ? 2.9 : 1.55 * (elite ? 1.1 : 1), height: 3.15 * unit.model.height * scale,
      alive: true, state: 'approach', stateT: 0, orbitDir: Math.random() < 0.5 ? -1 : 1,
      shootCd: rnd(0.8, 2.0), meleeCd: rnd(0.5, 1.5), dodgeCd: rnd(2, 4),
      action: null, stunT: 0, hitT: 0, knock: new THREE.Vector3(), spawnT: 0,
      pref: unit.cls === 'sniper' ? 25 : unit.cls === 'heavy' ? 9 : unit.cls === 'speed' ? 6.5 : unit.cls === 'newtype' ? 15 : 11,
      phase: 1, burstLeft: 0, burstCd: 0, chargeDir: null, beamT: 0, beamDir: null, hitFlash: 0,
      walkSpeed: 0, scale: scale, swing: null
    };
    B.enemies.push(e);
    ms.totalEnemies++;
    /* 스폰 연출 */
    spawnRingFx(v3(pos.x, 0.3, pos.z), boss ? 0xff4030 : 0xff7040, boss ? 12 : 6, 0.5, v3(0, 1, 0));
    spawnSparks(v3(pos.x, 1.5, pos.z), boss ? 26 : 10, 0xff7040, boss ? 10 : 6, boss ? 1.4 : 1);
    if (boss) { flash(v3(pos.x, 4, pos.z), 0xff4020, 900, 0.4); B.shake = Math.max(B.shake, 0.4); }
    return e;
  };

  function waveEnemies() { return B.enemies.filter(function (e) { return e.alive; }); }

  function spawnWave(wi) {
    var w = ms.mission.waves[wi];
    if (!w) return;
    ms.spawned[wi] = true;
    w.units.forEach(function (u) { B.spawnEnemy(u); });
    if (wi === 0 && ms.mission.waves.length > 1) {
      B.emit('toast', { title: 'WAVE 1 / ' + ms.mission.waves.length, sub: ms.mission.name });
    } else if (wi > 0 && ms.mission.type !== 'escort' && ms.mission.type !== 'survive') {
      B.emit('toast', { title: 'WAVE ' + (wi + 1) + ' / ' + ms.mission.waves.length, sub: '적 증원 접근!' });
    }
  }

  /* ==================== 미션 진행 업데이트 ==================== */
  function updateMission(dt) {
    if (ms.ended) { ms.loseDelay -= dt; ms.winDelay -= dt; if (ms.loseDelay <= 0 || ms.winDelay <= 0) finishMission(); return; }
    ms.time += dt;
    var mission = ms.mission;
    var aliveNow = waveEnemies().length;

    if (mission.type === 'kill' || mission.type === 'targets') {
      if (ms.waveIdx < mission.waves.length) {
        if (aliveNow === 0) {
          ms.waveDelay -= dt;
          if (ms.waveDelay <= 0) { spawnWave(ms.waveIdx); ms.waveIdx++; ms.waveDelay = 1.0; aliveNow = waveEnemies().length; }
        }
      }
      if (mission.type === 'kill') {
        if (ms.waveIdx >= mission.waves.length && aliveNow === 0 && !ms.ended) win();
      } else {
        var tgAlive = ms.targets.filter(function (t) { return t.alive; }).length;
        if (ms.waveIdx >= mission.waves.length && aliveNow === 0 && tgAlive === 0 && !ms.ended) win();
      }
    } else if (mission.type === 'escort' || mission.type === 'survive') {
      mission.waves.forEach(function (w, wi) {
        if (!ms.spawned[wi] && ms.time >= (w.t || 0)) spawnWave(wi);
      });
      if (mission.type === 'escort') {
        var sh = ms.ship;
        sh.angle += dt * 0.14;
        var R = 26;
        var nx = Math.cos(sh.angle) * R, nz = 8 + Math.sin(sh.angle) * R;
        var dx = nx - sh.x, dz = nz - sh.z;
        sh.x = nx; sh.z = nz;
        sh.group.position.set(sh.x, 0, sh.z);
        sh.group.rotation.y = Math.atan2(dx, dz);
        sh.group.position.y = Math.sin(ms.time * 1.5) * 0.4;
        if (sh.hp <= 0 && !ms.ended) lose('수송선이 파괴되었습니다');
        if (ms.time >= mission.duration && sh.hp > 0 && !ms.ended) win();
      } else {
        var b = ms.base;
        if (b.shield) { b.shield.rotation.y += dt * 0.4; b.shield.material.opacity = 0.22 + Math.sin(ms.time * 3) * 0.08; }
        if (b.hp <= 0 && !ms.ended) lose('콜로니 게이트가 파괴되었습니다');
        if (ms.time >= mission.duration && b.hp > 0 && !ms.ended) win();
      }
    } else if (mission.type === 'boss') {
      if (ms.waveIdx === 0) { spawnWave(0); ms.waveIdx = 1; ms.waveDelay = 0; }
      if (mission.id === 10 && !ms.addsSpawned) {
        var b0 = B.enemies[0];
        if (b0 && b0.alive && b0.hp / b0.maxHp <= 0.55) { ms.addsSpawned = true; ms.waveIdx = 2; spawnWave(1); }
      }
      if (ms.waveIdx >= mission.waves.length && waveEnemies().length === 0 && !ms.ended) win();
    }
  }

  function win() {
    ms.ended = true; ms.winDelay = 0.9; B.phase = 'win';
    SL.Audio.play('victory');
    B.emit('resultPending', { win: true });
  }
  function lose(reason) {
    ms.ended = true; ms.loseDelay = 1.1; B.phase = 'lose';
    SL.Audio.play('fail');
    B.emit('resultPending', { win: false, reason: reason || '기체가 격추되었습니다' });
  }
  function finishMission() {
    if (ms.resultSent) return;
    ms.resultSent = true;
    B.active = false;
    var mission = ms.mission;
    var winFlag = B.phase === 'win';
    var result = {
      win: winFlag, missionId: mission.id, missionName: mission.name,
      time: Math.round(ms.time * 10) / 10, reward: winFlag ? mission.reward : 0,
      kills: ms.kills
    };
    if (B.onResult) B.onResult(result);
    B.emit('result', result);
  }

  /* ==================== 충돌 유틸 ==================== */
  function collidesStructure(pos, radius) {
    if (!B.world) return false;
    var sts = B.world.structures;
    for (var i = 0; i < sts.length; i++) {
      var s = sts[i];
      if (!s.alive) continue;
      var dx = pos.x - s.pos.x, dz = pos.z - s.pos.z;
      var rr = s.radius * 0.72 + radius;
      if (dx * dx + dz * dz < rr * rr) return true;
    }
    for (var t = 0; t < ms.targets.length; t++) {
      var g = ms.targets[t];
      if (!g.alive) continue;
      var gx = pos.x - g.pos.x, gz = pos.z - g.pos.z;
      if (gx * gx + gz * gz < (3.4 + radius) * (3.4 + radius)) return true;
    }
    return false;
  }
  function resolveStructure(pos, radius, dmgOnSlam, atk) {
    if (!B.world) return null;
    var hit = null;
    var sts = B.world.structures;
    for (var i = 0; i < sts.length; i++) {
      var s = sts[i];
      if (!s.alive) continue;
      var dx = pos.x - s.pos.x, dz = pos.z - s.pos.z;
      var rr = s.radius * 0.72 + radius;
      var d2 = dx * dx + dz * dz;
      if (d2 < rr * rr) {
        var d = Math.sqrt(d2) || 0.001;
        var nx = dx / d, nz = dz / d;
        pos.x = s.pos.x + nx * rr; pos.z = s.pos.z + nz * rr;
        hit = s;
        if (dmgOnSlam) damageStructure(s, dmgOnSlam, v3(pos.x - nx * radius, 1.5, pos.z - nz * radius), v3(-nx, 0, -nz), atk);
      }
    }
    for (var t = 0; t < ms.targets.length; t++) {
      var g = ms.targets[t];
      if (!g.alive) continue;
      var gx = pos.x - g.pos.x, gz = pos.z - g.pos.z;
      var gr = 3.2 + radius;
      var g2 = gx * gx + gz * gz;
      if (g2 < gr * gr) {
        var gd = Math.sqrt(g2) || 0.001;
        pos.x = g.pos.x + gx / gd * gr; pos.z = g.pos.z + gz / gd * gr;
        hit = g;
        if (dmgOnSlam) damageStructure(g, dmgOnSlam, v3(pos.x, 3, pos.z), v3(-gx / gd, 0, -gz / gd), atk);
      }
    }
    return hit;
  }

  /* ==================== 구조물 파괴 ==================== */
  function damageStructure(st, dmg, hitPoint, dir, atk) {
    if (!st.alive) return;
    if (st.type === 'generator') {
      st.hp -= dmg;
      st.hitFlash = 0.15;
      if (st.coreMat) st.coreMat.emissiveIntensity = 3.5;
      spawnSparks(hitPoint, 5, 0xffa040, 7, 1);
      B.emit('structureHit', { name: st.name });
      if (st.hp <= 0) destroyGenerator(st);
      return;
    }
    st.hp -= dmg;
    st.hitFlash = 0.2;
    var hitPos = hitPoint ? hitPoint.clone() : v3(st.pos.x, st.height * 0.5, st.pos.z);
    var hitWorld = hitPos.clone();
    /* 가장 가까운 블록부터 떨어져 나감 */
    var aliveBlocks = st.blocks.filter(function (b) { return !b.detached; });
    if (!aliveBlocks.length) { st.alive = false; return; }
    var detachCount = clamp(Math.round(dmg / 55), 1, 2);
    if (st.hp <= 0) detachCount = aliveBlocks.length;
    for (var n = 0; n < detachCount; n++) {
      aliveBlocks.sort(function (a, b) {
        var pa = a.obj.getWorldPosition(new THREE.Vector3()), pb = b.obj.getWorldPosition(new THREE.Vector3());
        var da = pa.distanceToSquared(hitPos), db = pb.distanceToSquared(hitPos);
        return (a.core ? 1000 : da) - (b.core ? 1000 : db);
      });
      var blk = aliveBlocks.shift();
      if (!blk) break;
      detachBlock(st, blk, hitPos, dir);
    }
    st.hp = Math.max(0, st.hp);
    if (st.hp <= 0) {
      st.alive = false;
      /* 남은 블록 전부 붕괴 */
      st.blocks.forEach(function (b) { if (!b.detached) detachBlock(st, b, hitPos, dir, true); });
      if (st.group.parent) st.group.parent.remove(st.group);
      explodeFx(v3(st.pos.x, Math.min(6, st.height * 0.5), st.pos.z), st.explosive ? 2.4 : 1.8, 0xffa040);
      spawnSmoke(v3(st.pos.x, 2, st.pos.z), 3, 0.3, 4);
      if (st.extras && st.extras.beacon && st.extras.beacon.parent) st.extras.beacon.parent.remove(st.extras.beacon);
      B.emit('structureDestroyed', { name: st.name, type: st.type });
      if (st.explosive) {
        /* 연료 탱크 폭발: 주변 구조물/적 연쇄 피해 */
        var p = v3(st.pos.x, 2, st.pos.z);
        B.world.structures.forEach(function (o) {
          if (o !== st && o.alive && Math.abs(o.pos.x - st.pos.x) < 12 && Math.abs(o.pos.z - st.pos.z) < 12) damageStructure(o, 150, v3(o.pos.x, 4, o.pos.z), null);
        });
        B.enemies.forEach(function (e) {
          if (e.alive && Math.sqrt(Math.pow(e.pos.x - st.pos.x, 2) + Math.pow(e.pos.z - st.pos.z, 2)) < 11) damageEnemy(e, 110 + (atk || 0) * 0.8, v3(e.pos.x, 1.5, e.pos.z), v3(0, 1, 0));
        });
        if (player && player.alive) {
          var pd = Math.sqrt(Math.pow(player.pos.x - st.pos.x, 2) + Math.pow(player.pos.z - st.pos.z, 2));
          if (pd < 10) damagePlayer(90, v3(st.pos.x, 0, st.pos.z), 8);
        }
      }
    } else {
      explodeFx(hitWorld, 0.55, 0xffc060, true);
      flash(hitWorld, 0xffa040, 420, 0.2);
    }
  }

  function detachBlock(st, blk, hitPos, dir, collapse) {
    if (blk.detached) return;
    blk.detached = true;
    var obj = blk.obj;
    if (!obj.parent) return;
    /* 월드 변환 보존하며 scene으로 이동 */
    obj.updateWorldMatrix(true, false);
    var wp = new THREE.Vector3(), wq = new THREE.Quaternion();
    obj.getWorldPosition(wp); obj.getWorldQuaternion(wq);
    scene.attach(obj);
    wp.x += rnd(-1.2, 1.2); wp.z += rnd(-1.2, 1.2);
    obj.position.copy(wp);
    obj.quaternion.copy(wq);
    var dx = wp.x - hitPos.x, dz = wp.z - hitPos.z;
    var dl = Math.sqrt(dx * dx + dz * dz) || 1;
    var power = collapse ? rnd(5, 11) : rnd(3, 7);
    var vel = new THREE.Vector3(dx / dl * power + rnd(-2, 2), rnd(2.5, 6.5) + (collapse ? 2 : 0), dz / dl * power + rnd(-2, 2));
    if (dir) { vel.x += dir.x * 2.5; vel.z += dir.z * 2.5; }
    B.debris.push({
      obj: obj, vel: vel, angVel: new THREE.Vector3(rnd(-2.5, 2.5), rnd(-2.5, 2.5), rnd(-2.5, 2.5)),
      life: rnd(4.5, 7.5), max: 8, halfH: blk.size[1] * 0.4, size: Math.max(blk.size[0], blk.size[1], blk.size[2]) * 0.5, bounced: 0
    });
    spawnSparks(wp, 5, 0xffb050, 6, 1);
    spawnSmoke(wp, 0.9, 0.4, 1);
  }

  function destroyGenerator(st) {
    st.alive = false;
    if (st.group.parent) st.group.parent.remove(st.group);
    explodeFx(v3(st.pos.x, 6, st.pos.z), 2.6, 0xff8a2a);
    spawnSparks(v3(st.pos.x, 6, st.pos.z), 30, 0xffd070, 14, 1.6);
    spawnSmoke(v3(st.pos.x, 4, st.pos.z), 3.2, 0.3, 5);
    B.emit('structureDestroyed', { name: st.name, type: 'generator' });
  }

  /* ==================== 플레이어 업데이트 ==================== */
  function updatePlayer(dt) {
    var P = player;
    if (!P.alive) { syncPlayerMech(dt); return; }
    P.invuln = Math.max(0, P.invuln - dt);
    P.iframe = Math.max(0, P.iframe - dt);
    P.atkCd = Math.max(0, P.atkCd - dt);
    P.dashCd = Math.max(0, P.dashCd - dt);
    P.comboT = Math.max(0, P.comboT - dt);
    if (P.comboT <= 0) P.comboIdx = 0;
    for (var i = 0; i < 3; i++) P.skillCd[i] = Math.max(0, P.skillCd[i] - dt);

    /* EN 회복 */
    if (!P.guard) P.en = Math.min(P.maxEn, P.en + (P.flyActive ? 7 : 14) * dt);

    /* ---- 이동 입력 ---- */
    var inp = B.input;
    var kx = ((SL.Keys && (SL.Keys.KeyD || SL.Keys.ArrowRight)) ? 1 : 0) - ((SL.Keys && (SL.Keys.KeyA || SL.Keys.ArrowLeft)) ? 1 : 0);
    var ky = ((SL.Keys && (SL.Keys.KeyW || SL.Keys.ArrowUp)) ? 1 : 0) - ((SL.Keys && (SL.Keys.KeyS || SL.Keys.ArrowDown)) ? 1 : 0);
    var mx = clamp((inp.mx || 0) + kx, -1, 1), my = clamp((inp.my || 0) + ky, -1, 1);
    var mag = Math.sqrt(mx * mx + my * my);
    if (mag > 1) { mx /= mag; my /= mag; mag = 1; }
    var cy = B.camYaw;
    var fx = -Math.sin(cy), fz = -Math.cos(cy);
    var rx = Math.cos(cy), rz = -Math.sin(cy);
    var dirX = fx * my + rx * mx, dirZ = fz * my + rz * mx;
    var moving = mag > 0.12;

    /* 실드(가드) */
    var wantGuard = (inp.guardHeld || (SL.Keys && (SL.Keys.KeyF || SL.Keys.ControlLeft || SL.Keys.ControlRight))) && P.en > 0.5 && !P.acting;
    P.guard = !!wantGuard;
    if (P.guard) P.en = Math.max(0, P.en - 9 * dt);

    /* ---- 플라이 8초 ---- */
    if (P.flyActive) {
      P.flyTime -= dt;
      if ((SL.Keys && SL.Keys.KeyQ) || inp.down) P.targetAlt = clamp(P.targetAlt - 7 * dt, 2.5, 13.5);
      if ((SL.Keys && SL.Keys.KeyE) || inp.up) P.targetAlt = clamp(P.targetAlt + 7 * dt, 2.5, 13.5);
      P.alt += (P.targetAlt - P.alt) * Math.min(1, dt * 4.5);
      if (P.flyTime <= 0) {
        P.flyTime = 0; P.flyActive = false; P.flyCooldown = 8.0; P.targetAlt = 0;
        SL.Audio.play('flyEnd');
        B.emit('flyEnd', {});
      }
      SL.Audio.setLoop('jet', true, 0.11);
    } else {
      if (P.flyCooldown > 0) {
        P.flyCooldown -= dt;
        if (P.flyCooldown <= 0) { P.flyCooldown = 0; P.flyTime = FLY_MAX; P.flyReady = true; SL.Audio.play('ui'); }
      }
      if (P.alt > 0.01) {
        P.alt = Math.max(0, P.alt - dt * 13);
        if (P.alt === 0) { P.squash = 1; SL.Audio.play('land'); B.shake = Math.max(B.shake, 0.18); spawnRingFx(v3(P.pos.x, 0.2, P.pos.z), 0x9fe8ff, 5, 0.35, v3(0, 1, 0)); }
      }
      SL.Audio.setLoop('jet', P.boostFx && P.dashT > 0, 0.06);
    }
    P.squash *= Math.pow(0.002, dt);

    /* ---- 속도 ---- */
    var spd = P.spd;
    if (P.guard) spd *= 0.4;
    if (P.flyActive) spd *= 1.45;
    if (P.acting) spd *= 0.25;
    if (P.alt > 0.5 && !P.flyActive) spd *= 0.7;

    var targetVx = moving ? dirX / (mag || 1) * spd * mag : 0;
    var targetVz = moving ? dirZ / (mag || 1) * spd * mag : 0;
    if (P.dashT > 0) {
      P.dashT -= dt;
      targetVx = P.dashDir.x * 32; targetVz = P.dashDir.z * 32;
    }
    var accel = (P.dashT > 0 || P.alt > 0.2) ? 18 : 12;
    P.vel.x += (targetVx - P.vel.x) * Math.min(1, dt * accel);
    P.vel.z += (targetVz - P.vel.z) * Math.min(1, dt * accel);
    P.pos.x += P.vel.x * dt; P.pos.z += P.vel.z * dt;
    P.speedCur = Math.sqrt(P.vel.x * P.vel.x + P.vel.z * P.vel.z);

    /* 회전 */
    if (moving && !P.acting && P.dashT <= 0) P.targetYaw = Math.atan2(dirX, dirZ);
    P.yaw = lerpAngle(P.yaw, P.targetYaw, Math.min(1, dt * 11));

    /* 경계 & 구조물 충돌(몸통 박치기) */
    var rr = Math.sqrt(P.pos.x * P.pos.x + P.pos.z * P.pos.z);
    if (rr > 88) { P.pos.x *= 88 / rr; P.pos.z *= 88 / rr; }
    var slam = 0;
    if (P.dashT > 0) slam = 42 + P.atk * 0.28;
    else if (P.speedCur > P.spd * 0.85) slam = 16 + P.atk * 0.1;
    var hitSt = resolveStructure(P.pos, 1.3, slam, P.atk);
    if (hitSt && slam > 0) {
      if (P.dashT > 0) { B.shake = Math.max(B.shake, 0.25); P.dashT = Math.min(P.dashT, 0.05); }
    }

    /* ---- 기본 공격 ---- */
    var atkWant = inp.atkHeld || (SL.Keys && SL.Keys.KeyJ);
    if (inp.atkHeld) P.atkHeldT += dt; else P.atkHeldT = 0;
    if (atkWant && !P.acting && P.atkCd <= 0 && !P.guard) {
      var near = nearestEnemy(P.pos, 5.8);
      if (near) {
        startMeleeSwing(near);
      } else if (P.atkHeldT > 0.42) {
        fireVulcan();
      } else {
        fireRifle();
      }
    }

    /* ---- 스킬 액팅 업데이트 ---- */
    updateActing(dt);

    /* ---- 배리어 ---- */
    P.barrier.visible = P.guard && P.en > 0.5;
    if (P.barrier.visible) {
      P.barrier.position.set(P.pos.x, P.alt + 1.7, P.pos.z);
      P.barrier.rotation.y += dt * 1.4; P.barrier.rotation.x += dt * 0.5;
      P.barrier.material.opacity = 0.28 + Math.sin(performance.now() / 90) * 0.08;
    }

    syncPlayerMech(dt);
  }

  function syncPlayerMech(dt) {
    var P = player;
    if (!P || !P.mech) return;
    P.mech.position.set(P.pos.x, P.alt, P.pos.z);
    P.mech.rotation.y = P.yaw;
    var st = {
      speed: P.alive ? P.speedCur : 0, maxSpeed: P.spd, flying: P.flyActive || P.alt > 0.4,
      guard: P.guard, squash: P.squash, time: B.realTime,
      aim: P.acting ? false : (B.input.atkHeld && P.atkHeldT < 0.42),
      boost: P.dashT > 0
    };
    if (P.acting) {
      if (P.acting.type === 'combo' || P.acting.type === 'swing') { st.swing = clamp(P.acting.t / P.acting.dur, 0, 1); st.blade = true; }
      else if (P.acting.type === 'slam') { st.slam = clamp(P.acting.t / P.acting.dur, 0, 1); }
      else if (P.acting.type === 'beam' || P.acting.type === 'barrage' || P.acting.type === 'burst') { st.aim = true; }
    }
    if (P.alt > 0.1) st.boost = true;
    SL.animateMech(P.mech, dt, st);
    if (heroLight) { heroLight.position.set(P.pos.x, P.alt + 5, P.pos.z + 2); }
  }

  /* ---- 기본 사격 ---- */
  var _muzzle = new THREE.Vector3(), _dir = new THREE.Vector3();
  function autoAimDir(from, maxRange, cone) {
    var tgt = null;
    for (var i = 0; i < B.enemies.length; i++) {
      var e = B.enemies[i];
      if (!e.alive) continue;
      var dx = e.pos.x - from.x, dz = e.pos.z - from.z;
      var d = Math.sqrt(dx * dx + dz * dz);
      if (d > maxRange) continue;
      if (!tgt || d < tgt.d) tgt = { e: e, d: d, dx: dx, dz: dz };
    }
    if (tgt) {
      var l = Math.sqrt(tgt.dx * tgt.dx + tgt.dz * tgt.dz) || 1;
      _dir.set(tgt.dx / l, 0, tgt.dz / l);
      return tgt.e;
    }
    _dir.set(Math.sin(player.yaw), 0, Math.cos(player.yaw));
    return null;
  }
  function fireRifle() {
    var P = player;
    var e = autoAimDir(P.pos, 42, 0.4);
    P.targetYaw = Math.atan2(_dir.x, _dir.z);
    _muzzle.set(P.pos.x + _dir.x * 1.5, P.alt + 2.05, P.pos.z + _dir.z * 1.5);
    spawnBullet(_muzzle, _dir, P.atk * 0.64, 78, P.unit.colors.glow, true);
    spawnSparks(_muzzle, 2, P.unit.colors.glow, 4, 0.7);
    flash(_muzzle, P.unit.colors.glow, 200, 0.1);
    P.atkCd = 0.26;
    P.aimT = 0.25;
    P.targetYawRot = true;
    SL.Audio.play('rifle');
  }
  function fireVulcan() {
    var P = player;
    autoAimDir(P.pos, 36, 0.4);
    var spread = (Math.random() - 0.5) * 0.09;
    var yaw = P.yaw + spread;
    _dir.set(Math.sin(yaw), 0, Math.cos(yaw));
    _muzzle.set(P.pos.x + _dir.x * 1.7, P.alt + 2.1, P.pos.z + _dir.z * 1.7);
    spawnBullet(_muzzle, _dir, P.atk * 0.16, 95, 0xffe08a, true, 0.55, true);
    spawnSparks(_muzzle, 1, 0xffe08a, 3, 0.5);
    P.atkCd = 0.075;
    P.aimT = 0.2;
    SL.Audio.play('vulcan');
  }

  /* ---- 근접 콤보 베기 ---- */
  function startMeleeSwing(target) {
    var P = player;
    var dx = target.pos.x - P.pos.x, dz = target.pos.z - P.pos.z;
    var d = Math.sqrt(dx * dx + dz * dz) || 1;
    P.targetYaw = Math.atan2(dx, dz);
    var step = P.comboIdx % 3;
    P.comboIdx = step + 1; P.comboT = 1.2;
    var mult = step === 2 ? 1.55 : (step === 1 ? 1.12 : 0.95);
    P.acting = { type: 'swing', t: 0, dur: 0.3, hitDone: false, target: target, dmg: P.atk * mult, step: step, lungeX: dx / d * Math.min(2.4, d), lungeZ: dz / d * Math.min(2.4, d) };
    P.atkCd = 0.34;
    SL.Audio.play('saber');
  }

  function doMeleeHit(target, dmg, big) {
    if (!target || !target.alive) {
      /* 근처 다른 적 */
      target = nearestEnemy(player.pos, 6.5);
      if (!target) return;
    }
    var P = player;
    var hp = v3(target.pos.x, target.alt + 1.9 * target.scale || 1.9, target.pos.z);
    damageEnemy(target, dmg, hp, v3(Math.sin(P.yaw), 0.2, Math.cos(P.yaw)), big ? 7 : 3.5);
    spawnSlashFx(hp, P.unit.colors.glow, big ? 1.7 : 1.25, rnd(-1.4, 1.4));
    spawnSparks(hp, big ? 12 : 7, 0xffffff, big ? 11 : 8, 1.1);
    B.hitstop = Math.max(B.hitstop, big ? 0.07 : 0.04);
    B.shake = Math.min(1.2, B.shake + (big ? 0.22 : 0.1));
    SL.Audio.play('saberHit');
    /* 주변 구조물도 베임 */
    damageStructuresInRadius(hp, 4.2, dmg * 0.7, v3(Math.sin(P.yaw), 0, Math.cos(P.yaw)), P.atk);
  }

  /* ==================== 스킬 ==================== */
  B.useSkill = function (idx) {
    if (!B.active || !player || !player.alive || B.paused) return false;
    var P = player;
    var defs = SKILLS[P.unit.cls] || SKILLS.assault;
    var sk = defs[idx];
    if (!sk) return false;
    if (P.acting) return false;
    if (P.skillCd[idx] > 0) { B.emit('toast', { title: '쿨타임', sub: sk.name + ' ' + P.skillCd[idx].toFixed(1) + 's' }); SL.Audio.play('back'); return false; }
    if (P.en < sk.cost) { B.emit('toast', { title: 'EN 부족', sub: sk.name + ' 필요 EN ' + sk.cost }); SL.Audio.play('back'); return false; }
    P.en -= sk.cost;
    P.skillCd[idx] = sk.cd;
    SL.Audio.play('skill');
    P.atkHeldT = 0;

    if (sk.type === 'combo') {
      var tgt = nearestEnemy(P.pos, sk.range);
      if (tgt) { var dx = tgt.pos.x - P.pos.x, dz = tgt.pos.z - P.pos.z; P.targetYaw = Math.atan2(dx, dz); }
      P.acting = { type: 'combo', skill: sk, idx: idx, t: 0, dur: 0.26 * sk.hits + 0.2, hitT: 0, hitsDone: 0, target: tgt, interval: 0.26 };
      P.iframe = Math.max(P.iframe, 0.35);
    } else if (sk.type === 'beam') {
      fireSkillBeam(sk);
    } else if (sk.type === 'slam') {
      var t2 = nearestEnemy(P.pos, 12);
      var yaw = P.yaw;
      if (t2) { var dx2 = t2.pos.x - P.pos.x, dz2 = t2.pos.z - P.pos.z; yaw = Math.atan2(dx2, dz2); }
      P.targetYaw = yaw;
      P.acting = { type: 'slam', skill: sk, idx: idx, t: 0, dur: 0.42, done: false, yaw: yaw };
      P.iframe = Math.max(P.iframe, 0.3);
    } else if (sk.type === 'barrage' || sk.type === 'burst') {
      P.acting = { type: sk.type, skill: sk, idx: idx, t: 0, dur: sk.type === 'burst' ? 0.65 : 0.5, shots: sk.count, shotT: 0, burstDone: false };
      if (sk.type === 'burst') fireSkillBeam(sk, true);
    }
    B.emit('skill', { idx: idx, name: sk.name, en: sk.en, cls: P.unit.cls });
    return true;
  };

  function fireSkillBeam(sk, quiet) {
    var P = player;
    var tgt = autoAimDir(P.pos, sk.range, 0.5);
    P.targetYaw = Math.atan2(_dir.x, _dir.z);
    var start = v3(P.pos.x + _dir.x * 2.0, P.alt + 2.4, P.pos.z + _dir.z * 2.0);
    var end = v3(start.x + _dir.x * sk.range, P.alt + 2.2, start.z + _dir.z * sk.range);
    var col = P.unit.colors.glow;
    spawnBeamFx(start, end, col, sk.width * 0.5, 0.32);
    spawnBeamFx(start, end, 0xffffff, sk.width * 0.22, 0.26);
    spawnBeamFx(start, v3(start.x + _dir.x * sk.range * 0.4, start.y, start.z + _dir.z * sk.range * 0.4), col, sk.width * 0.9, 0.2);
    flash(start, col, 1200, 0.3);
    B.shake = Math.max(B.shake, 0.55);
    B.hitstop = Math.max(B.hitstop, 0.05);
    SL.Audio.play('beam');
    /* 라인 피격 판정 */
    B.enemies.forEach(function (e) {
      if (!e.alive) return;
      var rx2 = e.pos.x - start.x, rz2 = e.pos.z - start.z;
      var proj = rx2 * _dir.x + rz2 * _dir.z;
      if (proj < -1 || proj > sk.range) return;
      var perp = Math.abs(rx2 * (-_dir.z) + rz2 * _dir.x);
      if (perp < sk.width * 0.6 + e.radius) {
        var hp = v3(e.pos.x, e.alt + 2 * e.scale || 2, e.pos.z);
        damageEnemy(e, P.atk * sk.dmg, hp, _dir, 7);
        spawnSparks(hp, 10, col, 10, 1.2);
      }
    });
    /* 구조물 관통 */
    var steps = Math.ceil(sk.range / 3);
    for (var s = 1; s <= steps; s++) {
      var px = start.x + _dir.x * s * 3, pz = start.z + _dir.z * s * 3;
      if (Math.sqrt(px * px + pz * pz) > 100) break;
      damageStructuresInRadius(v3(px, 4, pz), 3.2, P.atk * sk.dmg * 0.5, _dir, P.atk, sk.width);
      if (s % 2 === 0) spawnSparks(v3(px, rnd(1, 6), pz), 1, col, 5, 1);
    }
  }

  function spawnHoming(from, targetEnemy, dmg, col, speed, targetStructure) {
    var geo = G.sph(0.32, 8);
    var mat = new THREE.MeshBasicMaterial({ color: col, toneMapped: false });
    var m = new THREE.Mesh(geo, mat);
    m.position.copy(from); scene.add(m);
    var glow = SL.makeGlowSprite(col, 2.2, 0.8); m.add(glow);
    var dir = v3(rnd(-1, 1), 1.2, rnd(-1, 1)).normalize();
    B.homings.push({
      mesh: m, pos: from.clone(), vel: dir.multiplyScalar(speed * 0.5), target: targetEnemy || null,
      targetStructure: targetStructure || null, dmg: dmg, speed: speed || 36, life: 3.2, owner: 'player',
      trailT: 0, color: col, splash: 3.0
    });
  }

  function spawnMissileVolley(count) {
    var P = player;
    var col = P.unit.colors.glow;
    for (var i = 0; i < count; i++) {
      (function (i) {
        setTimeout(function () {
          if (!B.active || B.phase !== 'play' || !player || !player.alive) return;
          var tgt = pickTargetEnemy();
          var a = i / count * Math.PI * 2;
          var from = v3(P.pos.x + Math.cos(a) * 1.6, P.alt + 3.2 + Math.sin(a) * 0.8, P.pos.z + Math.sin(a) * 1.6);
          spawnHoming(from, tgt, P.atk * (P.acting && P.acting.skill ? P.acting.skill.dmg : 0.55), col, 38, tgt ? null : pickTargetStructure());
          SL.Audio.play('vulcan');
        }, i * 55);
      })(i);
    }
  }
  B.spawnMissiles = function (count, dmgMul) { /* kept for debug */ };
  function pickTargetEnemy() {
    var best = null, bd = 1e9;
    B.enemies.forEach(function (e) {
      if (!e.alive) return;
      var dx = e.pos.x - player.pos.x, dz = e.pos.z - player.pos.z;
      var d = dx * dx + dz * dz;
      if (d < bd) { bd = d; best = e; }
    });
    return best;
  }
  function pickTargetStructure() {
    if (!B.world) return null;
    var best = null, bd = 1e9;
    B.world.structures.forEach(function (s) {
      if (!s.alive) return;
      var d = Math.pow(s.pos.x - player.pos.x, 2) + Math.pow(s.pos.z - player.pos.z, 2);
      if (d < bd) { bd = d; best = s; }
    });
    return best;
  }
  B._spawnHoming = spawnHoming;

  function doSlam(sk, yaw) {
    var P = player;
    var cx = P.pos.x + Math.sin(yaw) * 3.2, cz = P.pos.z + Math.cos(yaw) * 3.2;
    var col = P.unit.colors.glow;
    spawnRingFx(v3(cx, 0.4, cz), col, sk.radius, 0.5, v3(0, 1, 0));
    spawnRingFx(v3(cx, 0.9, cz), 0xffffff, sk.radius * 0.65, 0.4, v3(0, 1, 0));
    spawnSparks(v3(cx, 1.2, cz), 26, col, 13, 1.4);
    spawnSparks(v3(cx, 0.5, cz), 14, 0xffc060, 9, 1.2);
    flash(v3(cx, 2, cz), col, 1400, 0.35);
    spawnSmoke(v3(cx, 1, cz), 2.6, 0.35, 3);
    B.shake = Math.max(B.shake, 0.85);
    B.hitstop = Math.max(B.hitstop, 0.08);
    SL.Audio.play('explosion'); SL.Audio.play('beam');
    B.enemies.forEach(function (e) {
      if (!e.alive) return;
      var d = Math.sqrt(Math.pow(e.pos.x - cx, 2) + Math.pow(e.pos.z - cz, 2));
      if (d < sk.radius + e.radius) damageEnemy(e, P.atk * sk.dmg * (1 - d / (sk.radius + e.radius) * 0.3), v3(e.pos.x, 1.8, e.pos.z), v3(e.pos.x - cx, 0.4, e.pos.z - cz).normalize(), 9);
    });
    damageStructuresInRadius(v3(cx, 3, cz), sk.radius, P.atk * sk.dmg * 0.85, v3(Math.sin(yaw), 0, Math.cos(yaw)), P.atk);
  }

  function damageStructuresInRadius(pos, radius, dmg, dir, atk, extra) {
    if (!B.world) return;
    var hitAny = false;
    B.world.structures.forEach(function (s) {
      if (!s.alive) return;
      var d = Math.sqrt(Math.pow(s.pos.x - pos.x, 2) + Math.pow(s.pos.z - pos.z, 2));
      if (d < s.radius + radius) {
        damageStructure(s, dmg * (1 - d / (s.radius + radius) * 0.35), v3(pos.x, clamp(pos.y, 1, s.height), pos.z), dir, atk);
        hitAny = true;
      }
    });
    if (ms && ms.targets) ms.targets.forEach(function (g) {
      if (!g.alive) return;
      var d = Math.sqrt(Math.pow(g.pos.x - pos.x, 2) + Math.pow(g.pos.z - pos.z, 2));
      if (d < 4.5 + radius) { damageStructure(g, dmg, v3(pos.x, 4, pos.z), dir, atk); hitAny = true; }
    });
    return hitAny;
  }

  function updateActing(dt) {
    var P = player;
    var A = P.acting;
    if (!A) return;
    A.t += dt;
    var sk = A.skill;
    if (A.type === 'swing') {
      /* 근접 콤보 베기 */
      if (A.lungeX != null) {
        P.pos.x += A.lungeX * Math.min(1, dt * 16); P.pos.z += A.lungeZ * Math.min(1, dt * 16);
        A.lungeX *= Math.max(0, 1 - dt * 16); A.lungeZ *= Math.max(0, 1 - dt * 16);
      }
      if (!A.hitDone && A.t >= 0.11) {
        A.hitDone = true;
        var tgt = A.target && A.target.alive ? A.target : nearestEnemy(P.pos, 6.2);
        doMeleeHit(tgt, A.dmg, A.step === 2);
      }
      if (A.t >= A.dur) P.acting = null;
    } else if (A.type === 'combo') {
      /* 스킬 연격: 대상에게 대시 후 연속 베기 */
      var tg = A.target && A.target.alive ? A.target : nearestEnemy(P.pos, 18);
      if (tg) {
        var dx = tg.pos.x - P.pos.x, dz = tg.pos.z - P.pos.z;
        var d = Math.sqrt(dx * dx + dz * dz) || 1;
        var want = 4.4 + tg.radius;
        if (d > want) {
          var lunge = Math.min(d - want, 34 * dt);
          P.pos.x += dx / d * lunge; P.pos.z += dz / d * lunge;
        }
        P.targetYaw = Math.atan2(dx, dz);
        A.target = tg;
      } else if (P.speedCur < 3) {
        P.pos.x += Math.sin(P.yaw) * 16 * dt; P.pos.z += Math.cos(P.yaw) * 16 * dt;
      }
      A.hitT -= dt;
      if (A.hitT <= 0 && A.hitsDone < sk.hits) {
        A.hitT = A.interval;
        A.hitsDone++;
        var target = (A.target && A.target.alive) ? A.target : nearestEnemy(P.pos, 7.5);
        var last = A.hitsDone >= sk.hits;
        if (target) {
          var hp = v3(target.pos.x, (target.alt || 0) + 1.9 * target.scale, target.pos.z);
          damageEnemy(target, P.atk * sk.dmg * (last ? 1.5 : 1), hp, v3(Math.sin(P.yaw), 0.15, Math.cos(P.yaw)), last ? 8 : 2.5);
          spawnSlashFx(hp, P.unit.colors.glow, last ? 1.9 : 1.35, rnd(-1.5, 1.5));
          spawnSparks(hp, last ? 16 : 8, 0xffffff, last ? 12 : 8, 1.2);
          damageStructuresInRadius(hp, 4.0, P.atk * sk.dmg * 0.5, v3(Math.sin(P.yaw), 0, Math.cos(P.yaw)), P.atk);
        } else {
          var fpos = v3(P.pos.x + Math.sin(P.yaw) * 4, 1.8, P.pos.z + Math.cos(P.yaw) * 4);
          spawnSlashFx(fpos, P.unit.colors.glow, last ? 1.9 : 1.35, rnd(-1.5, 1.5));
          damageStructuresInRadius(fpos, 3.5, P.atk * sk.dmg * 0.6, v3(Math.sin(P.yaw), 0, Math.cos(P.yaw)), P.atk);
        }
        B.hitstop = Math.max(B.hitstop, last ? 0.08 : 0.035);
        B.shake = Math.min(1.2, B.shake + (last ? 0.3 : 0.08));
        SL.Audio.play('saber'); SL.Audio.play('saberHit');
      }
      if (A.t >= A.dur) P.acting = null;
    } else if (A.type === 'slam') {
      if (A.t < 0.2) {
        var sd = (A.skill.lunge || 3) * (dt / 0.2);
        P.pos.x += Math.sin(A.yaw) * sd; P.pos.z += Math.cos(A.yaw) * sd;
      }
      if (!A.done && A.t >= 0.2) {
        A.done = true;
        doSlam(A.skill, A.yaw);
      }
      if (A.t >= A.dur) P.acting = null;
    } else if (A.type === 'barrage') {
      A.shotT -= dt;
      if (A.shotT <= 0 && A.shots > 0) {
        A.shotT = 0.055; A.shots--;
        var tgt = pickTargetEnemy();
        var ang = Math.random() * Math.PI * 2;
        var from = v3(P.pos.x + Math.cos(ang) * 1.8, P.alt + 3.4, P.pos.z + Math.sin(ang) * 1.8);
        spawnHoming(from, tgt, P.atk * A.skill.dmg, P.unit.colors.glow, 38, tgt ? null : pickTargetStructure());
        if (A.shots % 2 === 0) SL.Audio.play('vulcan');
      }
      if (A.t >= A.dur + 0.15) P.acting = null;
    } else if (A.type === 'burst') {
      if (!A.burstDone && A.t >= 0.18) {
        A.burstDone = true;
        doSlam({ dmg: 1.6, radius: A.skill.radius || 10 }, P.yaw);
      }
      A.shotT -= dt;
      if (A.shotT <= 0 && A.shots > 0 && A.t > 0.05) {
        A.shotT = 0.05; A.shots--;
        var tgt2 = pickTargetEnemy();
        var ang2 = Math.random() * Math.PI * 2;
        var from2 = v3(P.pos.x + Math.cos(ang2) * 2, P.alt + 3.2, P.pos.z + Math.sin(ang2) * 2);
        spawnHoming(from2, tgt2, P.atk * A.skill.dmg, P.unit.colors.glow, 42, tgt2 ? null : pickTargetStructure());
      }
      if (A.t >= A.dur + 0.2) P.acting = null;
    }
  }

  /* ==================== 대시 / 플라이 / 시점 / 가드 ==================== */
  B.triggerDash = function () {
    if (!B.active || !player || !player.alive || B.paused) return false;
    var P = player;
    if (P.dashCd > 0 || P.acting || P.en < 5) return false;
    var inp = B.input;
    var kx = ((SL.Keys && (SL.Keys.KeyD || SL.Keys.ArrowRight)) ? 1 : 0) - ((SL.Keys && (SL.Keys.KeyA || SL.Keys.ArrowLeft)) ? 1 : 0);
    var ky = ((SL.Keys && (SL.Keys.KeyW || SL.Keys.ArrowUp)) ? 1 : 0) - ((SL.Keys && (SL.Keys.KeyS || SL.Keys.ArrowDown)) ? 1 : 0);
    var mx = clamp((inp.mx || 0) + kx, -1, 1), my = clamp((inp.my || 0) + ky, -1, 1);
    var cy = B.camYaw;
    var fx = -Math.sin(cy), fz = -Math.cos(cy), rx = Math.cos(cy), rz = -Math.sin(cy);
    var dx = fx * my + rx * mx, dz = fz * my + rz * mx;
    var l = Math.sqrt(dx * dx + dz * dz);
    if (l > 0.15) { P.dashDir.set(dx / l, 0, dz / l); P.targetYaw = Math.atan2(dx, dz); }
    else P.dashDir.set(Math.sin(P.yaw), 0, Math.cos(P.yaw));
    P.dashT = 0.18; P.dashCd = 0.9; P.iframe = Math.max(P.iframe, 0.26); P.en -= 5;
    P.boostFx = true;
    SL.Audio.play('dash');
    spawnRingFx(v3(P.pos.x, P.alt + 0.3, P.pos.z), P.unit.colors.glow, 4.5, 0.3, v3(0, 1, 0));
    spawnSparks(v3(P.pos.x, P.alt + 1.5, P.pos.z), 8, P.unit.colors.glow, 6, 0.9);
    return true;
  };

  B.triggerFly = function () {
    if (!B.active || !player || !player.alive || B.paused) return false;
    var P = player;
    if (P.flyActive) return false;
    if (P.flyCooldown > 0) { B.emit('toast', { title: 'FLY 재충전 중', sub: P.flyCooldown.toFixed(1) + '초 후 사용 가능' }); SL.Audio.play('back'); return false; }
    P.flyActive = true; P.flyTime = FLY_MAX; P.flyReady = false; P.targetAlt = 6.5; P.flyStartT = B.realTime;
    P.squash = 0.6;
    SL.Audio.play('flyStart');
    spawnRingFx(v3(P.pos.x, P.alt + 0.3, P.pos.z), P.unit.colors.glow, 6, 0.45, v3(0, 1, 0));
    spawnSparks(v3(P.pos.x, P.alt + 0.6, P.pos.z), 16, P.unit.colors.glow, 9, 1.2);
    B.emit('flyStart', { time: FLY_MAX });
    return true;
  };

  B.toggleView = function () {
    var order = B.settings.cockpitEnabled ? ['overhead', 'shoulder', 'cockpit'] : ['overhead', 'shoulder'];
    var i = order.indexOf(B.view);
    var next = order[(i + 1) % order.length];
    B.setView(next);
    return next;
  };
  B.setView = function (mode) {
    if (mode === 'cockpit' && !B.settings.cockpitEnabled) mode = 'overhead';
    if (mode !== 'overhead' && mode !== 'shoulder' && mode !== 'cockpit') return;
    if (B.view === mode) return;
    B.view = mode;
    B.camBlend = 0;
    SL.Audio.play('tab');
    B.emit('viewChange', { view: mode, label: VIEW_LABEL[mode] });
  };

  /* ==================== 적 피격/사망 ==================== */
  function damageEnemy(e, dmg, hitPos, dir, knockPower) {
    if (!e.alive) return;
    if (e.stunT > 0.3) dmg *= 1.1;
    if (e.boss) dmg *= 0.88;
    dmg = Math.round(dmg);
    e.hp -= dmg;
    e.hitT = 0.16;
    e.spawnT = Math.max(e.spawnT, 0.001);
    if (knockPower && !e.boss) { e.knock.x += (dir ? dir.x : 0) * knockPower; e.knock.z += (dir ? dir.z : 0) * knockPower; }
    else if (knockPower) { e.knock.x += (dir ? dir.x : 0) * knockPower * 0.25; e.knock.z += (dir ? dir.z : 0) * knockPower * 0.25; }
    B.emit('popup', { pos: hitPos.clone(), text: String(dmg), color: dmg >= 120 ? '#ffe066' : '#ffffff', big: dmg >= 120 });
    B.emit('enemyHit', { id: e.id });
    spawnSparks(hitPos, 4, 0xffd080, 7, 0.9);
    B.hitstop = Math.max(B.hitstop, 0.022);
    if (e.hp <= 0) killEnemy(e, hitPos);
  }

  function killEnemy(e, hitPos) {
    if (!e.alive) return;
    e.alive = false;
    ms.kills++;
    var p = v3(e.pos.x, (e.alt || 0) + 1.8 * e.scale, e.pos.z);
    var size = e.boss ? 2.6 : 1.2;
    explodeFx(p, size, 0xff9a3c);
    spawnSparks(p, e.boss ? 46 : 22, 0xffd070, e.boss ? 16 : 10, e.boss ? 1.8 : 1.2);
    spawnSmoke(p, e.boss ? 3.2 : 1.6, 0.3, e.boss ? 5 : 2);
    if (e.boss) { B.shake = 1.2; SL.Audio.play('bigExplosion'); spawnRingFx(v3(p.x, 0.4, p.z), 0xffa040, 22, 0.7, v3(0, 1, 0)); flash(p, 0xffa050, 2200, 0.5); }
    SL.Audio.play('explosion');
    scene.remove(e.mech);
    /* 남은 적이 없으면 잠시 후 다음 웨이브 */
    ms.waveDelay = Math.min(ms.waveDelay, 1.1);
    if (ms.mission.type === 'targets' || ms.mission.type === 'kill') ms.waveDelay = 1.0;
    B.emit('enemyKilled', { id: e.id, boss: e.boss });
  }

  function nearestEnemy(pos, maxDist) {
    var best = null, bd = maxDist || 1e9;
    for (var i = 0; i < B.enemies.length; i++) {
      var e = B.enemies[i];
      if (!e.alive) continue;
      var d = Math.sqrt(Math.pow(e.pos.x - pos.x, 2) + Math.pow(e.pos.z - pos.z, 2)) - (e.radius || 0) * 0.5;
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  /* ==================== 플레이어 피격 ==================== */
  function damagePlayer(amount, fromPos, knockPower) {
    var P = player;
    if (!P || !P.alive || P.invuln > 0 || P.iframe > 0) return;
    amount = amount * rnd(0.9, 1.1);
    if (P.guard && P.en > 0.5) {
      amount *= 0.14;
      P.en = Math.max(0, P.en - 7);
      SL.Audio.play('guardHit');
      var gp = v3(P.pos.x + Math.sin(P.yaw) * 1.6, P.alt + 2.0, P.pos.z + Math.cos(P.yaw) * 1.6);
      spawnSparks(gp, 8, 0x7fe8ff, 7, 0.9);
      spawnRingFx(gp, 0x6fe8ff, 3.4, 0.25, fromPos ? fromPos.clone().sub(gp).normalize() : null);
      B.shake = Math.max(B.shake, 0.15);
    } else {
      B.shake = Math.max(B.shake, 0.32);
      SL.Audio.play('hit');
      spawnSparks(v3(P.pos.x, P.alt + 1.8, P.pos.z), 8, 0xff7050, 8, 1);
      if (knockPower && fromPos) {
        var kx = P.pos.x - fromPos.x, kz = P.pos.z - fromPos.z;
        var l = Math.sqrt(kx * kx + kz * kz) || 1;
        P.vel.x += kx / l * knockPower * 2.4; P.vel.z += kz / l * knockPower * 2.4;
      }
    }
    amount = Math.max(1, Math.round(amount));
    P.hp -= amount; P.dmgTaken += amount;
    B.emit('popup', { pos: v3(P.pos.x, P.alt + 3.6, P.pos.z), text: '-' + amount, color: P.guard ? '#7fe8ff' : '#ff5a5a', big: amount >= 60 });
    B.emit('playerHit', { amount: amount });
    if (P.hp <= 0) {
      P.hp = 0; P.alive = false;
      explodeFx(v3(P.pos.x, P.alt + 1.8, P.pos.z), 2.2, 0xffa050);
      SL.Audio.play('bigExplosion');
      B.shake = 1.3;
      if (!ms.ended) lose('기체가 격추되었습니다');
    }
  }

  /* ==================== 적 AI ==================== */
  function enemyShoot(e, targetPos, dmgMul, speed, col) {
    var from = v3(e.pos.x, (e.alt || 0) + 2.3 * e.scale, e.pos.z);
    var dist = Math.sqrt(Math.pow(targetPos.x - from.x, 2) + Math.pow(targetPos.z - from.z, 2));
    var lead = 0.35 * (dist / (speed || 32));
    var tx = targetPos.x + (player ? player.vel.x * lead : 0), tz = targetPos.z + (player ? player.vel.z * lead : 0);
    var dx = tx - from.x, dz = tz - from.z;
    var l = Math.sqrt(dx * dx + dz * dz) || 1;
    var dir = v3(dx / l, 0, dz / l);
    spawnEnemyBullet(from, dir, e.atk * (dmgMul || 0.58), speed || 32, col || 0xff5a3c, e, targetPos === player.pos ? null : 'ship');
    SL.Audio.play('enemyShot');
  }

  function updateEnemies(dt) {
    var P = player;
    for (var i = 0; i < B.enemies.length; i++) {
      var e = B.enemies[i];
      if (!e.alive) continue;
      e.hitT = Math.max(0, e.hitT - dt);
      e.stunT = Math.max(0, e.stunT - dt);
      e.alt = Math.max(0, e.alt - dt * 8);
      /* 넉백 */
      if (e.knock.lengthSq() > 0.01) {
        e.pos.x += e.knock.x * dt; e.pos.z += e.knock.z * dt;
        e.knock.multiplyScalar(Math.pow(0.0008, dt));
      } else e.knock.set(0, 0, 0);

      var dx = P.pos.x - e.pos.x, dz = P.pos.z - e.pos.z;
      var dist = Math.sqrt(dx * dx + dz * dz) || 0.001;
      var dirX = dx / dist, dirZ = dz / dist;
      var toYaw = Math.atan2(dx, dz);

      if (e.stunT > 0) {
        e.walkSpeed = 0;
        e.mech.position.set(e.pos.x, e.alt, e.pos.z);
        e.mech.rotation.y = e.yaw;
        SL.animateMech(e.mech, dt, { speed: 0, time: B.realTime, squash: 0.4 });
        continue;
      }

      var moveX = 0, moveZ = 0, moveSpeed = 0;
      e.stateT -= dt; e.shootCd -= dt; e.meleeCd -= dt; e.dodgeCd -= dt;

      /* --- 액션(근접/차지/빔) 처리 --- */
      if (e.action) {
        var A = e.action; A.t += dt;
        if (A.type === 'melee') {
          if (!A.hit && A.t >= 0.45) {
            A.hit = true;
            if (dist < 6.5 + e.radius) damagePlayer(e.atk * 1.05, e.pos, 9);
            var sp = v3(e.pos.x + dirX * 4, e.alt + 1.8, e.pos.z + dirZ * 4);
            spawnSlashFx(sp, 0xff5a3c, e.boss ? 2.2 : 1.4, rnd(-1, 1));
            spawnSparks(sp, 6, 0xff8a50, 7, 1);
            SL.Audio.play('saber');
          }
          if (A.t >= 0.65) e.action = null;
        } else if (A.type === 'charge') {
          var cspeed = e.boss ? 24 : 30;
          e.pos.x += A.dx * cspeed * dt; e.pos.z += A.dz * cspeed * dt;
          e.alt = Math.min(e.alt + dt * 14, 1.6);
          moveSpeed = cspeed;
          if (!A.hit && dist < 3.5 + e.radius) { A.hit = true; damagePlayer(e.atk * 1.3, e.pos, 14); B.shake = Math.max(B.shake, 0.4); }
          if (A.t >= A.dur) { e.action = null; e.alt = 0; }
          e.yaw = Math.atan2(A.dx, A.dz);
        } else if (A.type === 'beamTele') {
          /* 보스 빔 예고: 붉은 레이저 라인 */
          e.yaw = lerpAngle(e.yaw, toYaw, Math.min(1, dt * 4));
          if (A.t >= A.dur) {
            var from = v3(e.pos.x, 2.6 * e.scale, e.pos.z);
            var dirB = v3(Math.sin(e.yaw), 0, Math.cos(e.yaw));
            var endB = v3(from.x + dirB.x * 60, from.y, from.z + dirB.z * 60);
            spawnBeamFx(from, endB, 0xff3a2a, 1.4, 0.35);
            spawnBeamFx(from, endB, 0xffffff, 0.5, 0.3);
            flash(from, 0xff4020, 1400, 0.3);
            B.shake = Math.max(B.shake, 0.5);
            SL.Audio.play('beam');
            var rx = P.pos.x - from.x, rz = P.pos.z - from.z;
            var proj = rx * dirB.x + rz * dirB.z;
            var perp = Math.abs(rx * (-dirB.z) + rz * dirB.x);
            if (proj > 0 && proj < 65 && perp < 2.4) damagePlayer(e.atk * 1.8, e.pos, 8);
            e.action = null;
          }
        } else if (A.type === 'missiles') {
          if (A.t >= A.dur) e.action = null;
        } else if (A.type === 'burst') {
          A.cd -= dt;
          if (A.cd <= 0 && A.left > 0) {
            A.cd = 0.16; A.left--;
            var aimPos = (ms.ship && Math.random() < 0.4) ? v3(ms.ship.x, 4, ms.ship.z) : P.pos;
            enemyShoot(e, aimPos, 0.5, 36, 0xff8a3c);
          }
          if (A.left <= 0 && A.t >= A.dur) e.action = null;
        }
      } else {
        /* --- 상태 머신 --- */
        if (e.boss) {
          /* 보스 AI */
          var ratio = e.hp / e.maxHp;
          if (e.final) e.phase = ratio > 0.62 ? 1 : (ratio > 0.3 ? 2 : 3);
          else e.phase = ratio > 0.5 ? 1 : 2;
          var prefB = e.pref + 2;
          if (dist > prefB + 4) { moveSpeed = e.spd; moveX = dirX; moveZ = dirZ; }
          else if (dist < 7) { moveSpeed = e.spd * 0.8; moveX = -dirX; moveZ = -dirZ; }
          else if (e.stateT <= 0) { e.orbitDir = Math.random() < 0.5 ? -1 : 1; e.stateT = rnd(1.5, 3); }
          else { moveSpeed = e.spd * 0.55; moveX = -dirZ * e.orbitDir; moveZ = dirX * e.orbitDir; }
          e.yaw = lerpAngle(e.yaw, toYaw, Math.min(1, dt * 5));
          if (e.shootCd <= 0) {
            var pick = Math.random();
            if (pick < 0.34 + e.phase * 0.08) {
              e.action = { type: 'burst', t: 0, dur: 0.9, cd: 0, left: 2 + e.phase };
              e.shootCd = rnd(1.7, 2.4) - e.phase * 0.25;
            } else if (pick < 0.55 && dist < 26) {
              e.action = { type: 'charge', t: 0, dur: 0.55, dx: dirX, dz: dirZ, hit: false };
              e.shootCd = rnd(2.2, 3.2); e.meleeCd = 1.5;
            } else if (pick < 0.75) {
              e.action = { type: 'beamTele', t: 0, dur: 0.75 };
              e.shootCd = rnd(2.6, 3.6);
            } else {
              /* 미사일 발사 */
              for (var mi = 0; mi < 2 + e.phase; mi++) {
                (function (mi) {
                  setTimeout(function () {
                    if (!e.alive || !B.active || B.phase !== 'play') return;
                    var from = v3(e.pos.x + rnd(-2, 2), 4 * e.scale, e.pos.z + rnd(-2, 2));
                    var hm = spawnEnemyHoming(from, e.atk * 0.55, 0xff6a3c);
                  }, mi * 110);
                })(mi);
              }
              e.shootCd = rnd(2.8, 3.8);
            }
          }
          if (e.meleeCd <= 0 && dist < 5 + e.radius) { e.action = { type: 'melee', t: 0, hit: false }; e.meleeCd = 2.4; }
        } else {
          /* 일반 AI */
          if (e.stateT <= 0) {
            e.stateT = rnd(2.2, 4.5);
            e.state = (dist > e.pref + 3) ? 'approach' : (dist < 5 ? 'retreat' : (Math.random() < 0.5 ? 'orbit' : 'approach'));
            if (Math.random() < 0.4) e.orbitDir = -e.orbitDir;
          }
          if (dist > e.pref + 3) { e.state = 'approach'; }
          if (e.state === 'approach') {
            moveSpeed = e.spd; moveX = dirX; moveZ = dirZ;
            if (dist < e.pref + 0.5) { e.state = 'orbit'; e.stateT = rnd(1.5, 3); }
          } else if (e.state === 'orbit') {
            moveSpeed = e.spd * 0.75;
            moveX = -dirZ * e.orbitDir + dirX * (dist > e.pref + 5 ? 0.8 : 0) - dirX * (dist < e.pref - 4 ? 0.8 : 0);
            moveZ = dirX * e.orbitDir + dirZ * (dist > e.pref + 5 ? 0.8 : 0) - dirZ * (dist < e.pref - 4 ? 0.8 : 0);
            if (dist > e.pref + 9) e.state = 'approach';
          } else if (e.state === 'retreat') {
            moveSpeed = e.spd; moveX = -dirX; moveZ = -dirZ;
            if (dist > 8) { e.state = 'orbit'; e.stateT = rnd(1.5, 2.5); }
          }
          e.yaw = lerpAngle(e.yaw, toYaw, Math.min(1, dt * 6));
          /* 사격 */
          if (e.shootCd <= 0 && dist < 36) {
            var targetPos = P.pos;
            var aimShip = (ms.ship && Math.random() < 0.5) ? v3(ms.ship.x, 4, ms.ship.z) : (ms.base && Math.random() < 0.45 ? v3(ms.base.x, 4, ms.base.z) : P.pos);
            if (e.unit.cls === 'sniper') {
              enemyShoot(e, aimShip, 0.95, 48, 0xff3c3c);
              e.shootCd = rnd(2.6, 3.6);
            } else if (e.unit.cls === 'heavy') {
              enemyShoot(e, aimShip, 0.75, 27, 0xff7a3c);
              e.shootCd = rnd(2.2, 3.0);
            } else {
              enemyShoot(e, aimShip, 0.55, 34, 0xff5a3c);
              e.shootCd = rnd(1.4, 2.4);
            }
          }
          /* 근접 공격 */
          if (e.meleeCd <= 0 && dist < 5.2 + e.radius) { e.action = { type: 'melee', t: 0, hit: false }; e.meleeCd = rnd(2.2, 3.2); }
          /* 회피 대시 */
          if (e.dodgeCd <= 0) {
            e.dodgeCd = rnd(2.5, 5);
            if (dist < 24 && Math.random() < 0.6) {
              var side = Math.random() < 0.5 ? -1 : 1;
              e.action = { type: 'charge', t: 0, dur: 0.22, dx: -dirZ * side, dz: dirX * side, hit: true };
              e.alt = Math.max(e.alt, 0.8);
            }
          }
        }
      }

      /* 이동 적용 */
      var ml = Math.sqrt(moveX * moveX + moveZ * moveZ) || 1;
      e.walkSpeed = moveSpeed;
      if (moveSpeed > 0) {
        e.pos.x += moveX / ml * moveSpeed * dt;
        e.pos.z += moveZ / ml * moveSpeed * dt;
      }
      /* 경계/구조물/분리 */
      var rr = Math.sqrt(e.pos.x * e.pos.x + e.pos.z * e.pos.z);
      if (rr > 90) { e.pos.x *= 90 / rr; e.pos.z *= 90 / rr; }
      resolveStructure(e.pos, 1.4 * e.scale, 0, 0);
      for (var j = 0; j < B.enemies.length; j++) {
        var o = B.enemies[j];
        if (o === e || !o.alive) continue;
        var ox = e.pos.x - o.pos.x, oz = e.pos.z - o.pos.z;
        var od = Math.sqrt(ox * ox + oz * oz);
        var minD = 2.4 + e.radius + o.radius;
        if (od < minD && od > 0.01) { e.pos.x += ox / od * (minD - od) * 0.5; e.pos.z += oz / od * (minD - od) * 0.5; }
      }
      /* 보스는 플레이어와 겹치지 않게 */
      if (dist < 1.8 + e.radius) { e.pos.x -= dirX * (1.8 + e.radius - dist); e.pos.z -= dirZ * (1.8 + e.radius - dist); }

      /* 메카 동기화 + 애니메이션 */
      e.mech.position.set(e.pos.x, e.alt, e.pos.z);
      e.mech.rotation.y = e.yaw;
      var st = { speed: moveSpeed, maxSpeed: e.spd, time: B.realTime, squash: 0 };
      if (e.action && e.action.type === 'melee') st.swing = clamp(e.action.t / 0.65, 0, 1);
      if (e.action && e.action.type === 'charge') { st.flying = true; st.boost = true; }
      if (e.action && e.action.type === 'burst') st.aim = true;
      if (e.action && e.action.type === 'beamTele') st.aim = true;
      SL.animateMech(e.mech, dt, st);
    }
  }

  /* ==================== 탄환/호밍 ==================== */
  var bulletGeo, bulletMatCache = {};
  function bulletMesh(colorHex, small) {
    if (!bulletGeo) bulletGeo = new THREE.CylinderGeometry(1, 1, 1, 6, 1);
    var key = colorHex + '_' + (small ? 's' : 'n');
    var mat = bulletMatCache[key];
    if (!mat) mat = bulletMatCache[key] = new THREE.MeshBasicMaterial({ color: colorHex, toneMapped: false, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
    var m = new THREE.Mesh(bulletGeo, mat);
    return m;
  }
  function spawnBullet(pos, dir, dmg, speed, colorHex, friendly, widthMul) {
    var m = bulletMesh(colorHex || 0x7fd8ff, widthMul < 1);
    var w = (widthMul || 1) * 0.16;
    m.scale.set(w, 2.0, w);
    m.position.copy(pos);
    m.lookAt(pos.clone().add(dir));
    m.rotateX(Math.PI / 2);
    scene.add(m);
    B.bullets.push({ mesh: m, pos: pos.clone(), dir: dir.clone().normalize(), dmg: dmg, speed: speed || 78, life: 1.3, radius: 0.5, color: colorHex || 0x7fd8ff });
  }
  function spawnEnemyBullet(pos, dir, dmg, speed, colorHex, owner, targetType) {
    var m = bulletMesh(colorHex || 0xff5a3c, false);
    m.scale.set(0.3, 1.7, 0.3);
    m.position.copy(pos);
    m.lookAt(pos.clone().add(dir));
    m.rotateX(Math.PI / 2);
    scene.add(m);
    B.ebullets.push({ mesh: m, pos: pos.clone(), dir: dir.clone().normalize(), dmg: dmg, speed: speed || 32, life: 3.2, radius: 0.55, color: colorHex || 0xff5a3c, targetType: targetType || null });
  }
  function spawnEnemyHoming(pos, dmg, colorHex) {
    var m = new THREE.Mesh(G.sph(0.36, 8), new THREE.MeshBasicMaterial({ color: colorHex || 0xff6a3c, toneMapped: false }));
    m.position.copy(pos); scene.add(m);
    var g = SL.makeGlowSprite(colorHex || 0xff6a3c, 2.4, 0.85); m.add(g);
    B.homings.push({ mesh: m, pos: pos.clone(), vel: v3(rnd(-3, 3), 5, rnd(-3, 3)), target: null, dmg: dmg, speed: 24, life: 4.5, owner: 'enemy', trailT: 0, color: colorHex || 0xff6a3c, splash: 0 });
  }

  function updateBullets(dt) {
    var P = player;
    /* 아군 탄 */
    for (var i = B.bullets.length - 1; i >= 0; i--) {
      var b = B.bullets[i];
      b.life -= dt;
      var step = b.speed * dt;
      b.pos.x += b.dir.x * step; b.pos.z += b.dir.z * step;
      b.mesh.position.set(b.pos.x, b.pos.y, b.pos.z);
      b.mesh.visible = b.mesh.position.distanceToSquared(camera.position) > 12;
      var dead = b.life <= 0 || Math.sqrt(b.pos.x * b.pos.x + b.pos.z * b.pos.z) > 110;
      /* 적 피격 */
      if (!dead) {
        for (var e2 = 0; e2 < B.enemies.length; e2++) {
          var e = B.enemies[e2];
          if (!e.alive) continue;
          var dx = e.pos.x - b.pos.x, dz = e.pos.z - b.pos.z;
          if (dx * dx + dz * dz < (e.radius + 0.7) * (e.radius + 0.7)) {
            var hp = v3(b.pos.x, b.pos.y, b.pos.z);
            damageEnemy(e, b.dmg, hp, b.dir, 1.2);
            spawnSparks(hp, 4, b.color, 6, 0.8);
            dead = true; break;
          }
        }
      }
      /* 구조물 피격 */
      if (!dead && B.world) {
        var sts = B.world.structures;
        for (var s = 0; s < sts.length; s++) {
          var st = sts[s];
          if (!st.alive) continue;
          var sdx = st.pos.x - b.pos.x, sdz = st.pos.z - b.pos.z;
          var sr = st.radius * 0.72 + 0.3;
          if (sdx * sdx + sdz * sdz < sr * sr && b.pos.y < st.height + 1.5) {
            damageStructure(st, b.dmg * 0.9, v3(b.pos.x, b.pos.y, b.pos.z), b.dir, P ? P.atk : 70);
            spawnSparks(v3(b.pos.x, b.pos.y, b.pos.z), 3, b.color, 5, 0.7);
            dead = true; break;
          }
        }
      }
      if (!dead && ms && ms.targets) {
        for (var t = 0; t < ms.targets.length; t++) {
          var g = ms.targets[t];
          if (!g.alive) continue;
          var gx = g.pos.x - b.pos.x, gz = g.pos.z - b.pos.z;
          if (gx * gx + gz * gz < (3.0 + 0.5) * (3.0 + 0.5) && b.pos.y < 11) {
            damageStructure(g, b.dmg * 0.9, v3(b.pos.x, b.pos.y, b.pos.z), b.dir, P ? P.atk : 70);
            spawnSparks(v3(b.pos.x, b.pos.y, b.pos.z), 3, b.color, 5, 0.7);
            dead = true; break;
          }
        }
      }
      if (dead) { scene.remove(b.mesh); B.bullets.splice(i, 1); }
    }
    /* 적 탄 */
    for (var k = B.ebullets.length - 1; k >= 0; k--) {
      var eb = B.ebullets[k];
      eb.life -= dt;
      var st2 = eb.speed * dt;
      eb.pos.x += eb.dir.x * st2; eb.pos.z += eb.dir.z * st2;
      eb.mesh.position.copy(eb.pos);
      eb.mesh.visible = eb.pos.distanceToSquared(camera.position) > 12;
      var dead2 = eb.life <= 0 || Math.sqrt(eb.pos.x * eb.pos.x + eb.pos.z * eb.pos.z) > 115;
      if (!dead2 && P && P.alive) {
        var pdx = P.pos.x - eb.pos.x, pdz = P.pos.z - eb.pos.z;
        var pdy = (P.alt + 1.7) - eb.pos.y;
        if (pdx * pdx + pdz * pdz < 1.9 * 1.9 && Math.abs(pdy) < 2.4) {
          damagePlayer(eb.dmg, v3(eb.pos.x - eb.dir.x * 3, eb.pos.y, eb.pos.z - eb.dir.z * 3), 4);
          spawnSparks(eb.pos, 5, eb.color, 6, 0.8);
          dead2 = true;
        }
      }
      /* 수송선 피격 */
      if (!dead2 && ms && ms.ship) {
        var sh = ms.ship;
        var sdx2 = sh.x - eb.pos.x, sdz2 = sh.z - eb.pos.z;
        if (sdx2 * sdx2 + sdz2 * sdz2 < (sh.radius + 1.2) * (sh.radius + 1.2)) {
          sh.hp -= eb.dmg * 0.85;
          spawnSparks(eb.pos, 5, 0xffa040, 6, 0.8);
          spawnRingFx(eb.pos, 0x6fe8ff, 3, 0.25, null);
          B.emit('shipHit', { hp: Math.max(0, sh.hp), maxHp: sh.maxHp });
          dead2 = true;
        }
      }
      /* 콜로니 게이트 피격 */
      if (!dead2 && ms && ms.base) {
        var bs = ms.base;
        var bdx = bs.x - eb.pos.x, bdz = bs.z - eb.pos.z;
        if (bdx * bdx + bdz * bdz < (bs.radius + 1.0) * (bs.radius + 1.0) && eb.pos.y < 11) {
          bs.hp -= eb.dmg * 0.85;
          spawnSparks(eb.pos, 5, 0x6fe8ff, 6, 0.8);
          B.emit('baseHit', { hp: Math.max(0, bs.hp), maxHp: bs.maxHp });
          dead2 = true;
        }
      }
      if (dead2) { scene.remove(eb.mesh); B.ebullets.splice(k, 1); }
    }

    /* 호밍 미사일 */
    for (var h = B.homings.length - 1; h >= 0; h--) {
      var hm = B.homings[h];
      hm.life -= dt;
      var target = hm.target;
      if (hm.owner === 'player') {
        if (!target || !target.alive) { target = hm.target = (hm.targetStructure && hm.targetStructure.alive) ? null : (pickTargetEnemy() || null); if (!target) hm.targetStructure = hm.targetStructure && hm.targetStructure.alive ? hm.targetStructure : pickTargetStructure(); }
        var tx, ty, tz;
        var usingStructure = false;
        if (target && target.alive) { tx = target.pos.x; ty = (target.alt || 0) + 1.9 * target.scale; tz = target.pos.z; }
        else if (hm.targetStructure && hm.targetStructure.alive) { tx = hm.targetStructure.pos.x; ty = Math.min(6, hm.targetStructure.height * 0.4); tz = hm.targetStructure.pos.z; usingStructure = true; }
        if (tx != null) {
          var ddx = tx - hm.pos.x, ddy = ty - hm.pos.y, ddz = tz - hm.pos.z;
          var dl = Math.sqrt(ddx * ddx + ddy * ddy + ddz * ddz) || 1;
          var desired = v3(ddx / dl * hm.speed, ddy / dl * hm.speed, ddz / dl * hm.speed);
          hm.vel.x += (desired.x - hm.vel.x) * Math.min(1, dt * 5.5);
          hm.vel.y += (desired.y - hm.vel.y) * Math.min(1, dt * 5.5);
          hm.vel.z += (desired.z - hm.vel.z) * Math.min(1, dt * 5.5);
        }
      } else {
        /* 적 미사일은 플레이어 추적 */
        if (P && P.alive) {
          var pdx2 = P.pos.x - hm.pos.x, pdy2 = (P.alt + 1.7) - hm.pos.y, pdz2 = P.pos.z - hm.pos.z;
          var pdl = Math.sqrt(pdx2 * pdx2 + pdy2 * pdy2 + pdz2 * pdz2) || 1;
          hm.vel.x += (pdx2 / pdl * hm.speed - hm.vel.x) * Math.min(1, dt * 2.2);
          hm.vel.y += (pdy2 / pdl * hm.speed - hm.vel.y) * Math.min(1, dt * 2.2);
          hm.vel.z += (pdz2 / pdl * hm.speed - hm.vel.z) * Math.min(1, dt * 2.2);
        }
      }
      hm.pos.x += hm.vel.x * dt; hm.pos.y += hm.vel.y * dt; hm.pos.z += hm.vel.z * dt;
      hm.mesh.position.copy(hm.pos);
      hm.trailT -= dt;
      if (hm.trailT <= 0) { hm.trailT = 0.045; spawnSparks(hm.pos, 1, hm.color, 1.5, 0.5, 0); }
      var boom = hm.life <= 0 || hm.pos.y < 0.15;
      if (hm.owner === 'player') {
        var hitE = null;
        for (var e3 = 0; e3 < B.enemies.length; e3++) {
          var en = B.enemies[e3];
          if (!en.alive) continue;
          var ex = en.pos.x - hm.pos.x, ez = en.pos.z - hm.pos.z;
          if (ex * ex + ez * ez < (en.radius + 1.3) * (en.radius + 1.3)) { hitE = en; break; }
        }
        if (hitE) {
          damageEnemy(hitE, hm.dmg, hm.pos.clone(), hm.vel.clone().normalize(), 2.5);
          damageStructuresInRadius(hm.pos, 2.6, hm.dmg * 0.5, null, P ? P.atk : 70);
          explodeFx(hm.pos.clone(), 0.55, hm.color, false);
          boom = true;
        } else if (B.world) {
          for (var s2 = 0; s2 < B.world.structures.length; s2++) {
            var st3 = B.world.structures[s2];
            if (!st3.alive) continue;
            var sdx3 = st3.pos.x - hm.pos.x, sdz3 = st3.pos.z - hm.pos.z;
            if (sdx3 * sdx3 + sdz3 * sdz3 < (st3.radius * 0.72 + 0.5) * (st3.radius * 0.72 + 0.5) && hm.pos.y < st3.height + 1.5) {
              damageStructure(st3, hm.dmg * 0.8, hm.pos.clone(), null, P ? P.atk : 70);
              explodeFx(hm.pos.clone(), 0.55, hm.color, false);
              boom = true; break;
            }
          }
        }
        if (!boom && ms && ms.targets) {
          for (var t2 = 0; t2 < ms.targets.length; t2++) {
            var g2 = ms.targets[t2];
            if (!g2.alive) continue;
            var gdx = g2.pos.x - hm.pos.x, gdz = g2.pos.z - hm.pos.z;
            if (gdx * gdx + gdz * gdz < (3.2) * (3.2) && hm.pos.y < 11) {
              damageStructure(g2, hm.dmg * 0.8, hm.pos.clone(), null, P ? P.atk : 70);
              explodeFx(hm.pos.clone(), 0.55, hm.color, false);
              boom = true; break;
            }
          }
        }
      } else {
        if (P && P.alive) {
          var pdx3 = P.pos.x - hm.pos.x, pdz3 = P.pos.z - hm.pos.z;
          if (pdx3 * pdx3 + pdz3 * pdz3 < 2.0 * 2.0 && Math.abs((P.alt + 1.7) - hm.pos.y) < 2.2) {
            damagePlayer(hm.dmg, hm.pos.clone(), 6);
            explodeFx(hm.pos.clone(), 0.6, hm.color, false);
            boom = true;
          }
        }
      }
      if (boom) { if (hm.mesh.parent) scene.remove(hm.mesh); B.homings.splice(h, 1); }
    }
  }

  /* ==================== 파편/연기/이펙트 업데이트 ==================== */
  function updateDebris(dt) {
    for (var i = B.debris.length - 1; i >= 0; i--) {
      var d = B.debris[i];
      d.life -= dt;
      d.vel.y -= 5.2 * dt;   /* 콜로니 저중력 */
      var o = d.obj;
      o.position.x += d.vel.x * dt; o.position.y += d.vel.y * dt; o.position.z += d.vel.z * dt;
      o.rotation.x += d.angVel.x * dt; o.rotation.y += d.angVel.y * dt; o.rotation.z += d.angVel.z * dt;
      if (o.position.y < d.halfH) {
        o.position.y = d.halfH;
        if (d.bounced < 2 && Math.abs(d.vel.y) > 2.5) {
          d.bounced++;
          if (Math.abs(d.vel.y) > 5) { spawnSmoke(o.position, 0.7, 0.5, 1); spawnSparks(o.position, 3, 0xffb060, 4, 0.8); }
        }
        d.vel.y = -d.vel.y * 0.28;
        d.vel.x *= 0.62; d.vel.z *= 0.62;
        d.angVel.multiplyScalar(0.55);
      }
      if (d.life < 0.6) { var s = Math.max(0.01, d.life / 0.6); o.scale.setScalar(s); }
      if (d.life <= 0) { if (o.parent) o.parent.remove(o); B.debris.splice(i, 1); }
    }
  }

  function updateFx(dt) {
    /* 스파크 인스턴스 */
    for (var i = 0; i < B.sparks.length; i++) {
      var p = B.sparks[i];
      if (p.life > 0) {
        p.life -= dt;
        p.vel.y -= 9.8 * p.grav * dt;
        p.vel.multiplyScalar(Math.max(0, 1 - p.drag * dt));
        p.pos.x += p.vel.x * dt; p.pos.y += p.vel.y * dt; p.pos.z += p.vel.z * dt;
        var f = Math.max(0, p.life / p.max);
        sparkDummy.position.copy(p.pos);
        sparkDummy.lookAt(p.pos.x + p.vel.x, p.pos.y + p.vel.y, p.pos.z + p.vel.z);
        sparkDummy.scale.set(p.size * (0.5 + f * 0.7), p.size * (0.5 + f * 0.7), p.size * (0.6 + f * 1.8));
        sparkDummy.updateMatrix();
        sparkIM.setMatrixAt(i, sparkDummy.matrix);
        sparkIM.setColorAt(i, sparkColor.setHex(p.color).multiplyScalar(0.3 + f));
        if (p.life <= 0) {
          p.life = 0;
          sparkDummy.position.set(0, -999, 0); sparkDummy.scale.setScalar(0.001); sparkDummy.updateMatrix();
          sparkIM.setMatrixAt(i, sparkDummy.matrix);
        }
      }
    }
    sparkIM.instanceMatrix.needsUpdate = true;
    if (sparkIM.instanceColor) sparkIM.instanceColor.needsUpdate = true;
    /* 연기 */
    for (var s = 0; s < B.smokes.length; s++) {
      var sm = B.smokes[s];
      if (sm.life <= 0) continue;
      sm.life -= dt;
      sm.mesh.position.x += sm.vel.x * dt; sm.mesh.position.y += sm.vel.y * dt; sm.mesh.position.z += sm.vel.z * dt;
      sm.vel.y *= (1 - 0.4 * dt);
      var u = 1 - sm.life / sm.max;
      sm.mesh.scale.setScalar(sm.s0 + (sm.s1 - sm.s0) * u);
      sm.mesh.material.opacity = 0.55 * (1 - u) * (1 - u);
      if (sm.life <= 0) { sm.mesh.visible = false; sm.life = 0; }
    }
    /* 빔 */
    for (var b = 0; b < B.beams.length; b++) {
      var bm = B.beams[b];
      if (bm.life <= 0) continue;
      bm.life -= dt;
      var bu = Math.max(0, bm.life / bm.max);
      bm.mesh.material.opacity = bu * 0.95;
      var w = bm.w * (0.4 + bu * 0.9);
      bm.mesh.scale.x = w; bm.mesh.scale.z = w;
      if (bm.life <= 0) { bm.mesh.visible = false; bm.life = 0; }
    }
    /* 충격파 링 */
    for (var r = 0; r < B.rings.length; r++) {
      var rg = B.rings[r];
      if (rg.life <= 0) continue;
      rg.life -= dt;
      var ru = 1 - Math.max(0, rg.life / rg.max);
      rg.mesh.scale.setScalar(0.5 + ru * rg.scale);
      rg.mesh.material.opacity = (1 - ru) * 0.9;
      if (rg.life <= 0) { rg.mesh.visible = false; rg.life = 0; }
    }
    /* 베기 아크 */
    for (var k = 0; k < B.slashes.length; k++) {
      var sl = B.slashes[k];
      if (sl.life <= 0) continue;
      sl.life -= dt;
      var su = Math.max(0, sl.life / sl.max);
      sl.mesh.material.opacity = su * 0.95;
      sl.mesh.rotation.z += sl.spin * dt;
      sl.mesh.scale.multiplyScalar(1 + dt * 1.6);
      if (sl.life <= 0) { sl.mesh.visible = false; sl.life = 0; }
    }
    /* 플래시 라이트 */
    for (var f = 0; f < B.flashLights.length; f++) {
      var fl = B.flashLights[f];
      if (fl.life <= 0) continue;
      fl.life -= dt;
      fl.light.intensity = fl.peak * Math.max(0, fl.life / fl.max);
      if (fl.life <= 0) { fl.light.intensity = 0; fl.life = 0; }
    }
  }

  /* ==================== 카메라 ==================== */
  var camTargetPos = new THREE.Vector3(), camTargetLook = new THREE.Vector3();
  function updateCamera(dt) {
    var P = player;
    if (!P) return;
    if (typeof B.camYaw !== 'number') B.camYaw = 0;
    var yaw = B.camYaw;
    var fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    var px = P.pos.x, py = P.alt, pz = P.pos.z;
    var fovT = 55;
    if (B.view === 'overhead') {
      camTargetPos.set(px - fx * 9.6, py + 12.6, pz - fz * 9.6);
      camTargetLook.set(px + fx * 5.5, py + 1.2, pz + fz * 5.5);
      fovT = 58;
    } else if (B.view === 'shoulder') {
      var rx = Math.cos(yaw), rz = -Math.sin(yaw);
      camTargetPos.set(px - fx * 5.3 + rx * 1.4, py + 3.15, pz - fz * 5.3 + rz * 1.4);
      camTargetLook.set(px + fx * 14 + rx * 0.6, py + 2.25, pz + fz * 14 + rz * 0.6);
      fovT = 62;
    } else { /* cockpit */
      camTargetPos.set(px + fx * 0.55, py + 2.72, pz + fz * 0.55);
      camTargetLook.set(px + fx * 20, py + 2.5, pz + fz * 20);
      fovT = 72;
    }
    if (camSnap) { camPos.copy(camTargetPos); camLook.copy(camTargetLook); camFov = fovT; camSnap = false; }
    else {
      var k = 1 - Math.exp(-dt * (B.view === 'cockpit' ? 16 : 7.5));
      camPos.lerp(camTargetPos, k);
      camLook.lerp(camTargetLook, k);
      camFov += (fovT - camFov) * Math.min(1, dt * 6);
    }
    /* 컨트롤러(cockpit)일 때 플레이어 기체 숨김 */
    if (P.mech) P.mech.visible = (B.view !== 'cockpit');
    camera.position.copy(camPos);
    if (B.shake > 0.002) {
      var s = B.shake * (B.settings.shake === false ? 0 : 1);
      camera.position.x += (Math.random() - 0.5) * s * 1.5;
      camera.position.y += (Math.random() - 0.5) * s * 1.5;
      camera.position.z += (Math.random() - 0.5) * s * 1.5;
      B.shake *= Math.pow(0.0015, dt);
      if (B.shake < 0.002) B.shake = 0;
    }
    camera.lookAt(camLook);
    if (Math.abs(camera.fov - camFov) > 0.05) { camera.fov = camFov; camera.updateProjectionMatrix(); }
  }

  /* ==================== 메인 업데이트 ==================== */
  B.update = function (dt, realDt, time) {
    if (!B.active) return;
    B.realTime = time;
    if (B.paused) { updateFx(realDt); updateCamera(realDt); if (B.world) B.world.update(0, time); return; }

    /* 히트스톱: 시뮬레이션 일시 정지 */
    var simDt = dt;
    if (B.hitstop > 0) { B.hitstop -= realDt; simDt = 0; }
    updateFx(realDt);
    if (B.world) B.world.update(simDt, time);
    updateDebris(simDt);
    if (simDt > 0) {
      B.time += simDt;
      updatePlayer(simDt);
      updateEnemies(simDt);
      updateBullets(simDt);
      updateMission(simDt);
      /* 구조물 히트 플래시 감쇠 */
      if (B.world) B.world.structures.forEach(function (s) { if (s.hitFlash > 0) s.hitFlash -= simDt; });
    }
    updateCamera(realDt);
  };

  B.resize = function (w, h) {
    if (!camera) return;
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
  };

  /* ==================== 디버그 헬퍼 ==================== */
  B.debugKillAll = function () {
    var n = 0;
    B.enemies.forEach(function (e) { if (e.alive) { killEnemy(e, v3(e.pos.x, 1.8 * e.scale, e.pos.z)); n++; } });
    return n;
  };
  B.debugAdvance = function (sec) {
    var n = Math.ceil(sec / 0.05), tt = B.realTime;
    for (var i = 0; i < n && B.active; i++) { tt += 0.05; B.update(0.05, 0.05, tt); }
    return B.snapshot();
  };
  B.debugSmash = function (count) {
    if (!B.world) return 0;
    var n = 0;
    B.world.structures.forEach(function (st) {
      if (st.alive && n < count) { damageStructure(st, 99999, v3(st.pos.x, Math.min(8, st.height * 0.55), st.pos.z), v3(0, 0, 1), 100); n++; }
    });
    return n;
  };

  /* ==================== 디버그/검증 스냅샷 ==================== */
  B.snapshot = function () {
    var P = player;
    return {
      active: B.active, phase: B.phase, time: B.time, view: B.view, viewLabel: VIEW_LABEL[B.view],
      settings: { cockpitEnabled: B.settings.cockpitEnabled, defaultView: B.settings.defaultView },
      flyTime: P ? P.flyTime : null, flyActive: P ? P.flyActive : null, flyCooldown: P ? P.flyCooldown : null,
      flyMax: FLY_MAX, alt: P ? P.alt : null, guard: P ? P.guard : null,
      hp: P ? P.hp : null, maxHp: P ? P.maxHp : null, en: P ? Math.round(P.en) : null,
      pos: P ? { x: P.pos.x, y: P.alt, z: P.pos.z } : null,
      walkPhase: P && P.mech ? P.mech.userData.walkPhase : null,
      speed: P ? P.speedCur : null,
      skillCd: P ? P.skillCd.slice() : null, acting: P && P.acting ? P.acting.type : null,
      enemies: B.enemies.filter(function (e) { return e.alive; }).map(function (e) { return { id: e.id, name: e.fullName || e.name, shortName: e.name, hp: e.hp, maxHp: e.maxHp, boss: e.boss, elite: e.elite, x: e.pos.x, y: e.alt || 0, z: e.pos.z, h: e.height, r: e.radius, state: e.state, phase: e.phase }; }),
      kills: ms ? ms.kills : 0, waveIdx: ms ? ms.waveIdx : 0, totalEnemies: ms ? ms.totalEnemies : 0,
      mission: ms ? { id: ms.mission.id, name: ms.mission.name, type: ms.mission.type, time: ms.time, duration: ms.mission.duration || null, reward: ms.mission.reward, shipHp: ms.ship ? ms.ship.hp : null, shipMax: ms.ship ? ms.ship.maxHp : null, shipX: ms.ship ? ms.ship.x : null, shipZ: ms.ship ? ms.ship.z : null, baseHp: ms.base ? ms.base.hp : null, baseMax: ms.base ? ms.base.maxHp : null, targetsAlive: ms.targets.filter(function (t) { return t.alive; }).length, targetsTotal: ms.targets.length, wavesTotal: ms.mission.waves.length, boss: (function () { var b = null; for (var bi = 0; bi < B.enemies.length; bi++) { if (B.enemies[bi].boss && B.enemies[bi].alive) { b = B.enemies[bi]; break; } } return b ? { name: b.name, hp: b.hp, maxHp: b.maxHp } : null; })() } : null,
      targets: ms ? ms.targets.filter(function (t) { return t.alive; }).map(function (t) { return { x: t.pos.x, z: t.pos.z }; }) : [],
      structuresAlive: B.world ? B.world.structures.filter(function (s) { return s.alive; }).length : 0,
      debrisCount: B.debris.length, bullets: B.bullets.length, ebullets: B.ebullets.length,
      projectiles: B.bullets.length + B.ebullets.length + B.homings.length
    };
  };
})();
