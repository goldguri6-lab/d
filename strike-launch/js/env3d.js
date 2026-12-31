/* 스타이크:출시 — 우주 배경, 콜로니 시티 맵(파괴 가능 구조물), 격납고 */
(function () {
  'use strict';
  var SL = window.SL = window.SL || {};
  var T = SL.Textures, G = SL.Geo;

  function mat(color, o) {
    return new THREE.MeshStandardMaterial(Object.assign({ color: color, metalness: 0.45, roughness: 0.45 }, o || {}));
  }
  function sprite(tex, color, opacity, blending) {
    var m = new THREE.SpriteMaterial({ map: tex, color: color == null ? 0xffffff : color, transparent: true, opacity: opacity == null ? 1 : opacity, depthWrite: false, blending: blending === false ? THREE.NormalBlending : THREE.AdditiveBlending, toneMapped: false });
    return new THREE.Sprite(m);
  }
  SL.makeGlowSprite = function (color, scale, opacity) {
    var s = sprite(T.makeGlow(), color, opacity, true);
    s.scale.set(scale, scale, 1);
    return s;
  };

  /* ==================== 우주 배경 (별밭·성운·지구 대기광·태양) ==================== */
  SL.addSpaceBackdrop = function (scene, opts) {
    opts = opts || {};
    var grp = new THREE.Group();
    grp.name = 'spaceBackdrop';
    scene.add(grp);
    var r = T.rng(opts.seed || 99);

    /* 별밭 */
    var n = opts.stars || 2600;
    var pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    for (var i = 0; i < n; i++) {
      var th = r() * Math.PI * 2, ph = Math.acos(2 * r() - 1), rad = 260 + r() * 430;
      pos[i * 3] = Math.sin(ph) * Math.cos(th) * rad;
      pos[i * 3 + 1] = Math.cos(ph) * rad;
      pos[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * rad;
      var t = r();
      var cr = t < 0.6 ? 1 : (t < 0.8 ? 0.72 : 1);
      var cg = t < 0.6 ? 1 : (t < 0.8 ? 0.84 : 0.85);
      var cb = t < 0.6 ? 1 : (t < 0.8 ? 1 : 0.6);
      var br = 0.45 + r() * 0.55;
      col[i * 3] = cr * br; col[i * 3 + 1] = cg * br; col[i * 3 + 2] = cb * br;
    }
    var sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    sg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    var sm = new THREE.PointsMaterial({ size: 2.4, map: T.makeGlow(), vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
    var stars = new THREE.Points(sg, sm);
    stars.frustumCulled = false;
    grp.add(stars);

    /* 성운 (가산 혼합 대형 스프라이트) */
    var nebTints = [[110, 60, 220], [30, 120, 255], [200, 50, 150], [40, 180, 200], [255, 120, 50]];
    for (var k = 0; k < 6; k++) {
      var tex = T.makeNebula(300 + k * 7, nebTints[k % nebTints.length]);
      var sp = sprite(tex, 0xffffff, 0.85, true);
      var a = k / 6 * Math.PI * 2 + 0.5;
      sp.position.set(Math.cos(a) * 420, 80 + r() * 140, Math.sin(a) * 420);
      var sc = 240 + r() * 200;
      sp.scale.set(sc, sc * 0.7, 1);
      sp.material.rotation = r() * 6.28;
      grp.add(sp);
    }

    /* 지구형 행성 + 대기광 */
    var earthTex = T.makeEarth();
    var earthMat = new THREE.MeshStandardMaterial({ map: earthTex, roughness: 0.95, metalness: 0.0, emissive: 0x0a2255, emissiveIntensity: 0.4 });
    var earth = new THREE.Mesh(new THREE.SphereGeometry(118, 48, 32), earthMat);
    earth.position.set(-175, -74, -285);
    earth.rotation.z = 0.32; earth.rotation.y = 1.2;
    grp.add(earth);
    var atmo = sprite(T.makeGlow(), 0x4fa8ff, 0.55, true);
    atmo.position.copy(earth.position);
    atmo.scale.set(360, 360, 1);
    grp.add(atmo);
    var atmo2 = sprite(T.makeGlow(), 0x9fd8ff, 0.35, true);
    atmo2.position.copy(earth.position);
    atmo2.scale.set(260, 260, 1);
    grp.add(atmo2);

    /* 태양 + 플레어 */
    var sun = sprite(T.makeGlow(), 0xfff2cc, 1.0, true);
    sun.position.set(230, 140, -260);
    sun.scale.set(90, 90, 1);
    grp.add(sun);
    var sunHalo = sprite(T.makeGlow(), 0xffc46a, 0.45, true);
    sunHalo.position.copy(sun.position);
    sunHalo.scale.set(260, 260, 1);
    grp.add(sunHalo);

    /* 원경 우주 정거장 실루엣 (링 + 트러스) */
    var farStation = new THREE.Group();
    var fsMat = mat('#39445c', { metalness: 0.7, roughness: 0.5 });
    var ring = new THREE.Mesh(new THREE.TorusGeometry(38, 5, 8, 40), fsMat);
    ring.rotation.x = 1.1; ring.rotation.z = 0.4;
    farStation.add(ring);
    var hub = new THREE.Mesh(new THREE.CylinderGeometry(7, 7, 46, 12), fsMat);
    hub.rotation.z = Math.PI / 2; farStation.add(hub);
    var fLight = sprite(T.makeGlow(), 0x66ccff, 0.8, true); fLight.scale.set(16, 16, 1); farStation.add(fLight);
    farStation.position.set(170, 30, -180);
    farStation.scale.setScalar(1.4);
    grp.add(farStation);

    return { group: grp, earth: earth, stars: stars, sun: sun, farStation: farStation };
  };

  /* 기본 전장 조명 */
  SL.addBattleLights = function (scene) {
    var hemi = new THREE.HemisphereLight(0x8fc4ff, 0x3a2438, 0.64);
    scene.add(hemi);
    var sun = new THREE.DirectionalLight(0xfff2dc, 3.0);
    sun.position.set(48, 82, 40);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -62; sun.shadow.camera.right = 62;
    sun.shadow.camera.top = 62; sun.shadow.camera.bottom = -62;
    sun.shadow.camera.near = 20; sun.shadow.camera.far = 230;
    sun.shadow.bias = -0.0007;
    sun.target.position.set(0, 0, 8);
    sun.shadow.camera.updateProjectionMatrix();
    scene.add(sun);
    scene.add(sun.target);
    /* 지구 반사광 림라이트 (청록) */
    var rim = new THREE.DirectionalLight(0x4fb8ff, 1.0);
    rim.position.set(-70, 30, -80);
    scene.add(rim);
    /* 도시 앰비언트 보조 (주황) */
    var warm = new THREE.DirectionalLight(0xff9a5a, 0.5);
    warm.position.set(20, 18, 80);
    scene.add(warm);
    return { hemi: hemi, sun: sun, rim: rim, warm: warm };
  };

  /* ==================== 파괴 가능 구조물 블록 ==================== */
  var bldMatCache = {};
  function buildingMaterial(variant, w, h) {
    var rx = Math.max(1, Math.round(w / 4.2)), ry = Math.max(1, Math.round(h / 7));
    var key = (variant % 4) + '_' + rx + '_' + ry;
    if (bldMatCache[key]) return bldMatCache[key];
    var bt = T.makeBuilding(variant % 4);
    var map = bt.map.clone(); map.needsUpdate = true;
    var em = bt.emit.clone(); em.needsUpdate = true;
    map.repeat.set(rx, ry); em.repeat.set(rx, ry);
    map.wrapS = map.wrapT = THREE.RepeatWrapping; em.wrapS = em.wrapT = THREE.RepeatWrapping;
    var m = new THREE.MeshStandardMaterial({ map: map, emissiveMap: em, emissive: 0xffffff, emissiveIntensity: 1.25, metalness: 0.32, roughness: 0.62 });
    bldMatCache[key] = m;
    return m;
  }
  var roofMat = mat('#2c3344', { metalness: 0.55, roughness: 0.55 });
  var trimMat = mat('#4b556e', { metalness: 0.6, roughness: 0.42 });
  var hazardMatCache = null;
  function hazardMat() {
    if (!hazardMatCache) hazardMatCache = new THREE.MeshStandardMaterial({ map: T.makeHazard(), metalness: 0.3, roughness: 0.55, emissive: 0x332200, emissiveIntensity: 0.3 });
    return hazardMatCache;
  }
  function mkBlock(obj, w, h, d, radius) {
    obj.castShadow = true; obj.receiveShadow = true;
    return { obj: obj, home: obj.position.clone(), size: [w, h, d], radius: radius || Math.max(w, d) * 0.55, detached: false };
  }
  function mkBlockMesh(geo, m, x, y, z, parent) {
    var mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z);
    mesh.castShadow = true; mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  /* 파괴 가능 빌딩/구조물 생성 */
  SL.buildStructure = function (spec) {
    // spec: {type, x, z, w, d, h, variant, rot}
    var grp = new THREE.Group();
    grp.position.set(spec.x, 0, spec.z);
    if (spec.rot) grp.rotation.y = spec.rot;
    var blocks = [], extras = {}, hp = 260, radius = 6, height = 10, name = '빌딩';
    var variant = spec.variant || 0;
    var type = spec.type || 'tower';

    if (type === 'tower') {
      var w = spec.w || 7, d = spec.d || 7, H = spec.h || 24;
      var segs = [
        { w: w, h: H * 0.34, d: d },
        { w: w * 0.84, h: H * 0.3, d: d * 0.84 },
        { w: w * 0.66, h: H * 0.22, d: d * 0.66 },
        { w: w * 0.42, h: H * 0.14, d: d * 0.42 }
      ];
      var y = 0;
      segs.forEach(function (s, i) {
        var bm = buildingMaterial((variant + i) % 4, s.w, s.h);
        var mesh = mkBlockMesh(G.box(s.w, s.h, s.d), bm, 0, y + s.h / 2, 0, grp);
        blocks.push(mkBlock(mesh, s.w, s.h, s.d, Math.max(s.w, s.d) * 0.62));
        /* 루프 캡 + 네온 띠 */
        var cap = mkBlockMesh(G.box(s.w * 1.04, 0.25, s.d * 1.04), roofMat, 0, y + s.h - 0.1, 0, mesh);
        cap.castShadow = false;
        y += s.h;
      });
      /* 안테나 첨탑 (최상부 블록에 부착) */
      var topBlock = blocks[blocks.length - 1].obj;
      var ant = mkBlockMesh(G.cyl(0.08, 0.14, 4.5, 6), trimMat, 0, 2.2, 0, topBlock);
      ant.castShadow = false;
      var beacon = mkBlockMesh(G.sph(0.32, 8), new THREE.MeshBasicMaterial({ color: 0xff4040, toneMapped: false }), 0, 4.5, 0, topBlock);
      beacon.castShadow = false;
      var bl = SL.makeGlowSprite(0xff4030, 3.2, 0.9); bl.position.set(0, 4.5, 0); topBlock.add(bl);
      extras.beacon = bl;
      /* 하단 위험 표시 띠 */
      var hz = mkBlockMesh(G.box(w * 1.02, 0.48, d * 1.02), hazardMat(), 0, 0.5, 0, blocks[0].obj);
      hz.castShadow = false;
      hp = 240 + (w * d * H) * 0.28;
      radius = Math.max(w, d) * 0.62;
      height = H;
      name = '콜로니 타워';
    } else if (type === 'hangar') {
      var hw = spec.w || 13, hd = spec.d || 10, hh = spec.h || 6;
      var baseMat = buildingMaterial(variant % 4, hw, hh);
      var base = mkBlockMesh(G.box(hw, hh, hd), baseMat, 0, hh / 2, 0, grp);
      blocks.push(mkBlock(base, hw, hh, hd, Math.max(hw, hd) * 0.58));
      var roof = mkBlockMesh(G.box(hw * 1.08, 0.7, hd * 1.08), roofMat, 0, hh + 0.3, 0, grp);
      blocks.push(mkBlock(roof, hw * 1.08, 0.7, hd * 1.08, Math.max(hw, hd) * 0.58));
      var door = mkBlockMesh(G.box(hw * 0.42, hh * 0.62, 0.2), hazardMat(), 0, hh * 0.31, hd / 2 + 0.08, base);
      door.castShadow = false;
      var slit = mkBlockMesh(G.box(hw * 0.5, 0.28, 0.14), new THREE.MeshBasicMaterial({ color: 0x4fd8ff, toneMapped: false }), 0, hh * 0.82, hd / 2 + 0.08, base);
      slit.castShadow = false;
      var gl = SL.makeGlowSprite(0x4fd8ff, hw * 1.2, 0.4); gl.position.set(0, hh * 0.82, hd / 2 + 0.5); base.add(gl);
      hp = 420; radius = Math.max(hw, hd) * 0.58; height = hh + 0.7; name = '격납고';
    } else if (type === 'radar') {
      var rw = spec.w || 4.4;
      var rMat = mat('#566178', { metalness: 0.55, roughness: 0.5 });
      var rbase = mkBlockMesh(G.box(rw, 3, rw), buildingMaterial(variant % 4, rw, 3), 0, 1.5, 0, grp);
      blocks.push(mkBlock(rbase, rw, 3, rw, rw * 0.7));
      var mast = mkBlockMesh(G.cyl(0.28, 0.42, 7, 8), rMat, 0, 6.5, 0, grp);
      blocks.push(mkBlock(mast, 0.8, 7, 0.8, 1.2));
      var dishG = new THREE.Group(); dishG.position.set(0, 10.2, 0); grp.add(dishG);
      var dish = mkBlockMesh(G.cyl(2.6, 0.25, 1.1, 16, undefined), rMat, 0, 0, 0, dishG);
      dish.rotation.x = Math.PI / 2 - 0.5;
      dish.material = rMat;
      var feed = mkBlockMesh(G.cyl(0.1, 0.1, 1.6, 6), trimMat, 0, 0.5, 0.9, dishG); feed.castShadow = false;
      var dl = new THREE.Mesh(G.sph(0.22, 8), new THREE.MeshBasicMaterial({ color: 0xff5b3c, toneMapped: false })); dl.position.set(0, 1.1, 0.9); dishG.add(dl);
      blocks.push(mkBlock(dishG, 5, 3, 5, 3));
      extras.spin = dishG;
      hp = 230; radius = Math.max(3.6, rw * 0.8); height = 11; name = '레이더 기지';
    } else if (type === 'tank') {
      var tr = spec.w || 2.1, th = spec.h || 5;
      var tankMat = mat(spec.color || '#7d8aa0', { metalness: 0.7, roughness: 0.35 });
      var body = new THREE.Group(); body.position.set(0, 0, 0); grp.add(body);
      var cyl = mkBlockMesh(G.cyl(tr, tr, th, 16), tankMat, 0, th / 2 + 0.4, 0, body);
      var capT = mkBlockMesh(G.cyl(tr * 0.5, tr, th * 0.18, 16), trimMat, 0, th + 0.5, 0, body);
      var ring1 = mkBlockMesh(G.cyl(tr * 1.03, tr * 1.03, 0.28, 16), hazardMat(), 0, th * 0.7, 0, body); ring1.castShadow = false;
      var ring2 = mkBlockMesh(G.cyl(tr * 1.03, tr * 1.03, 0.28, 16), hazardMat(), 0, th * 0.3, 0, body); ring2.castShadow = false;
      blocks.push(mkBlock(body, tr * 2, th, tr * 2, tr * 1.25));
      hp = 160; radius = tr * 1.25; height = th + 0.5; name = '연료 탱크'; extras.explosive = true;
    } else if (type === 'pipe') {
      var plen = spec.w || 10;
      var pm = mat('#5f6b80', { metalness: 0.75, roughness: 0.35 });
      var pipe = mkBlockMesh(G.cyl(0.75, 0.75, plen, 10), pm, 0, 1.1, 0, grp);
      pipe.rotation.z = Math.PI / 2;
      var stand1 = mkBlockMesh(G.box(0.6, 1.4, 1.8), trimMat, -plen * 0.3, 0.7, 0, grp);
      var stand2 = mkBlockMesh(G.box(0.6, 1.4, 1.8), trimMat, plen * 0.3, 0.7, 0, grp);
      blocks.push(mkBlock(pipe, plen, 1.6, 1.6, plen * 0.5));
      hp = 120; radius = plen * 0.45; height = 2; name = '파이프라인'; extras.floating = true;
    } else { /* wall */
      var wl = spec.w || 12, wh = spec.h || 3.4;
      var nseg = Math.max(1, Math.round(wl / 6));
      var sw = wl / nseg;
      for (var si = 0; si < nseg; si++) {
        var segM = mkBlockMesh(G.box(sw, wh, 1.6), buildingMaterial(variant % 4, sw, wh), -wl / 2 + sw / 2 + si * sw, wh / 2, 0, grp);
        blocks.push(mkBlock(segM, sw, wh, 1.6, Math.max(sw, wh) * 0.55));
        var hzz = mkBlockMesh(G.box(sw, 0.4, 1.68), hazardMat(), 0, wh / 2 - 0.3, 0, segM); hzz.castShadow = false;
      }
      hp = 170 + wl * 10; radius = wl * 0.5; height = wh; name = '방어벽';
    }

    var s = {
      type: type, group: grp, blocks: blocks, extras: extras,
      hp: hp, maxHp: hp, radius: radius, height: height, name: name,
      alive: true, explosive: !!extras.explosive, pos: new THREE.Vector3(spec.x, 0, spec.z),
      hitFlash: 0
    };
    grp.userData.structure = s;
    return s;
  };

  /* 미션 목표물: 요새 에너지 코어 (파괴 대상) */
  SL.buildGenerator = function (x, z, hp) {
    var grp = new THREE.Group(); grp.position.set(x, 0, z);
    var baseMat = mat('#3a4256', { metalness: 0.65, roughness: 0.45 });
    var base = mkBlockMesh(G.box(7, 1.6, 7), baseMat, 0, 0.8, 0, grp);
    var pillar = mkBlockMesh(G.cyl(1.1, 1.6, 4.6, 12), mat('#4a556e', { metalness: 0.7, roughness: 0.4 }), 0, 3.8, 0, grp);
    var coreMat = new THREE.MeshStandardMaterial({ color: 0xff8a2a, emissive: 0xff6a1a, emissiveIntensity: 2.6, toneMapped: false });
    var core = mkBlockMesh(G.sph(1.35, 16), coreMat, 0, 7.0, 0, grp); core.castShadow = false;
    var ring = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.14, 8, 28), coreMat.clone());
    ring.position.set(0, 7.0, 0); ring.rotation.x = 1.1; grp.add(ring);
    var ring2 = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.1, 8, 28), mat('#566178'));
    ring2.position.set(0, 7.0, 0); ring2.rotation.x = 0.3; grp.add(ring2);
    var glow = SL.makeGlowSprite(0xff7a2a, 11, 0.8); glow.position.set(0, 7.0, 0); grp.add(glow);
    /* 방어 프레임 4기둥 */
    [-1, 1].forEach(function (sx) { [-1, 1].forEach(function (sz) {
      mkBlockMesh(G.box(0.5, 5.2, 0.5), baseMat, sx * 2.8, 3.2, sz * 2.8, grp);
      var tip = mkBlockMesh(G.box(0.6, 0.36, 0.6), new THREE.MeshBasicMaterial({ color: 0xffc04a, toneMapped: false }), sx * 2.8, 5.95, sz * 2.8, grp); tip.castShadow = false;
    }); });
    var hz = mkBlockMesh(G.box(7.1, 0.4, 7.1), hazardMat(), 0, 1.2, 0, grp); hz.castShadow = false;
    grp.traverse(function (o) { if (o.isMesh && o.material !== coreMat) { o.castShadow = true; } });
    return {
      type: 'generator', group: grp, hp: hp || 600, maxHp: hp || 600, radius: 3.6, height: 9,
      alive: true, name: '에너지 코어', pos: new THREE.Vector3(x, 0, z),
      core: core, ring: ring, ring2: ring2, glow: glow, coreMat: coreMat, spin: ring, spin2: ring2
    };
  };

  /* ==================== 우주 콜로니 시티 전장 ==================== */
  SL.buildColonyCity = function (scene) {
    var root = new THREE.Group(); root.name = 'colonyCity';
    scene.add(root);
    var world = { structures: [], generators: [], updatables: [], dynamic: new THREE.Group(), root: root };
    root.add(world.dynamic);

    /* --- 콜로니 메인 갑판 --- */
    var deckTex = T.makeDeck();
    deckTex.repeat.set(12, 12);
    var deckMat = new THREE.MeshStandardMaterial({ map: deckTex, color: 0xb0b6c6, metalness: 0.38, roughness: 0.6 });
    var deck = new THREE.Mesh(new THREE.CircleGeometry(96, 72), deckMat);
    deck.rotation.x = -Math.PI / 2;
    deck.receiveShadow = true;
    root.add(deck);

    /* 갑판 하부 원통 구조 + 림 */
    var under = new THREE.Mesh(new THREE.CylinderGeometry(97, 86, 7, 64, 1, true), mat('#262e40', { metalness: 0.7, roughness: 0.5 }));
    under.position.y = -3.55; root.add(under);
    var underBot = new THREE.Mesh(new THREE.CylinderGeometry(86, 60, 10, 48), mat('#1a2030', { metalness: 0.6, roughness: 0.6 }));
    underBot.position.y = -12; root.add(underBot);
    var rim = new THREE.Mesh(new THREE.TorusGeometry(96.5, 0.55, 8, 96), new THREE.MeshBasicMaterial({ color: 0x39b8ff, toneMapped: false }));
    rim.rotation.x = Math.PI / 2; rim.position.y = 0.1; root.add(rim);
    var rimGlow = SL.makeGlowSprite(0x39b8ff, 26, 0.35); rimGlow.position.set(0, -1, 0); root.add(rimGlow);

    /* 갑판 위 도로/가이드 라인 (발광) */
    var laneMat = new THREE.MeshBasicMaterial({ color: 0x2f9fe0, transparent: true, opacity: 0.22, toneMapped: false, depthWrite: false });
    var ambMat = new THREE.MeshBasicMaterial({ color: 0xffb040, transparent: true, opacity: 0.22, toneMapped: false, depthWrite: false });
    for (var li = 0; li < 4; li++) {
      var lane = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 150), li % 2 ? laneMat : ambMat);
      lane.rotation.x = -Math.PI / 2;
      lane.rotation.z = li * Math.PI / 4 + 0.39;
      lane.position.y = 0.035;
      root.add(lane);
    }
    /* 중앙 착륙장 링 */
    var padRing = new THREE.Mesh(new THREE.RingGeometry(9.2, 9.55, 64), new THREE.MeshBasicMaterial({ color: 0x3fb8e8, transparent: true, opacity: 0.5, side: THREE.DoubleSide, toneMapped: false }));
    padRing.rotation.x = -Math.PI / 2; padRing.position.set(0, 0.06, 22); root.add(padRing);
    var padRing2 = new THREE.Mesh(new THREE.RingGeometry(11.2, 11.45, 64, 1, 0, Math.PI * 1.5), ambMat);
    padRing2.rotation.x = -Math.PI / 2; padRing2.position.set(0, 0.06, 22); root.add(padRing2);
    world.padPos = new THREE.Vector3(0, 0, 18);

    /* --- 파괴 가능 구조물 배치 --- */
    var rng = T.rng(4242);
    var excl = [
      { x: 0, z: 22, r: 12 },   /* 플레이어 스폰 광장 */
      { x: -32, z: -26, r: 6.5 }, { x: 0, z: -38, r: 6.5 }, { x: 32, z: -26, r: 6.5 },
      { x: -40, z: -20, r: 6.5 }, { x: -15, z: -42, r: 6.5 }, { x: 15, z: -42, r: 6.5 }, { x: 40, z: -20, r: 6.5 }
    ];
    var placed = [];
    function canPlace(x, z, rad) {
      if (Math.sqrt(x * x + z * z) > 88 - rad * 0.55) return false;
      for (var i = 0; i < excl.length; i++) { var dx = x - excl[i].x, dz = z - excl[i].z; if (dx * dx + dz * dz < (excl[i].r + rad) * (excl[i].r + rad)) return false; }
      for (var j = 0; j < placed.length; j++) { var ex = x - placed[j].x, ez = z - placed[j].z; if (ex * ex + ez * ez < (placed[j].r + rad + 0.8) * (placed[j].r + rad + 0.8)) return false; }
      return true;
    }
    function tryPlace(makeSpec, attempts) {
      for (var a = 0; a < attempts; a++) {
        var ang = rng() * Math.PI * 2, rr = 18 + rng() * 64;
        var x = Math.cos(ang) * rr, z = Math.sin(ang) * rr;
        var spec = makeSpec(x, z);
        if (spec && canPlace(x, z, spec.rad)) { spec.x = x; spec.z = z; placed.push({ x: x, z: z, r: spec.rad }); return spec; }
      }
      return null;
    }
    var specs = [];
    /* 타워 24기 (도심 고밀도 클러스터) */
    for (var ti = 0; ti < 24; ti++) {
      var sp = tryPlace(function (x, z) {
        var north = z < -4 ? 1.25 : 0.9;
        var h = (13 + rng() * 17) * north;
        var w = 5.2 + rng() * 3.6;
        return { type: 'tower', w: w, d: 5.2 + rng() * 3.6, h: h, variant: (rng() * 4) | 0, rad: w * 0.68 };
      }, 120);
      if (sp) specs.push(sp);
    }
    /* 격납고 4기 */
    for (var hi = 0; hi < 5; hi++) {
      var sp2 = tryPlace(function (x, z) {
        var w = 10 + rng() * 4;
        return { type: 'hangar', w: w, d: 7.5 + rng() * 3, h: 4.6 + rng() * 2, variant: (rng() * 4) | 0, rad: w * 0.58, rot: rng() * 0.8 - 0.4 };
      }, 90);
      if (sp2) specs.push(sp2);
    }
    /* 레이더 3기 */
    for (var ri = 0; ri < 3; ri++) {
      var sp3 = tryPlace(function () { return { type: 'radar', w: 4.6, rad: 4.2, variant: (rng() * 4) | 0 }; }, 90);
      if (sp3) specs.push(sp3);
    }
    /* 연료 탱크 4기 */
    for (var tki = 0; tki < 4; tki++) {
      var sp4 = tryPlace(function () { return { type: 'tank', w: 1.8 + rng() * 0.6, h: 4 + rng() * 2, rad: 3.4, color: rng() > 0.5 ? '#7d8aa0' : '#a07850' }; }, 90);
      if (sp4) specs.push(sp4);
    }
    /* 방어벽 5기 */
    for (var wi = 0; wi < 5; wi++) {
      var sp5 = tryPlace(function () { var wl = 10 + rng() * 3; return { type: 'wall', w: wl, h: 3.4, rad: wl * 0.5, rot: rng() * 3.14 }; }, 90);
      if (sp5) specs.push(sp5);
    }
    /* 파이프 3기 */
    for (var pi = 0; pi < 3; pi++) {
      var sp6 = tryPlace(function () { return { type: 'pipe', w: 9 + rng() * 4, rad: 5, rot: rng() * 3.14 }; }, 90);
      if (sp6) specs.push(sp6);
    }
    specs.forEach(function (spec) {
      var s = SL.buildStructure(spec);
      root.add(s.group);
      world.structures.push(s);
      if (s.extras && s.extras.spin) world.updatables.push(s.extras.spin);
      if (s.extras && s.extras.beacon) world.updatables.push(s.extras.beacon);
    });

    /* --- 가로등 (비파괴 장식, 발광) --- */
    var poleMat = mat('#3a445a', { metalness: 0.7, roughness: 0.4 });
    var lampGlowMat = new THREE.MeshBasicMaterial({ color: 0x9fe8ff, toneMapped: false });
    world.lamps = [];
    for (var lp = 0; lp < 14; lp++) {
      var a = lp / 14 * Math.PI * 2 + 0.22, rL = 55 + (lp % 2) * 14;
      var px = Math.cos(a) * rL, pz = Math.sin(a) * rL;
      var pole = new THREE.Mesh(G.cyl(0.12, 0.18, 6.4, 6), poleMat);
      pole.position.set(px, 3.2, pz); root.add(pole);
      var lamp = new THREE.Mesh(G.box(1.1, 0.16, 0.4), lampGlowMat);
      lamp.position.set(px, 6.5, pz); root.add(lamp);
      var gs = SL.makeGlowSprite(0x7fd8ff, 5.5, 0.7); gs.position.set(px, 6.5, pz); root.add(gs);
      world.lamps.push(lamp);
    }

    /* --- 소행성/우주 잔해 (전장 외곽 + 상공) --- */
    var astMat = new THREE.MeshStandardMaterial({ color: '#6a6570', roughness: 0.95, metalness: 0.08, flatShading: true });
    var astMat2 = new THREE.MeshStandardMaterial({ color: '#4a4650', roughness: 0.9, metalness: 0.2, flatShading: true });
    var rngA = T.rng(777);
    world.asteroids = [];
    for (var ai = 0; ai < 34; ai++) {
      var geo = new THREE.IcosahedronGeometry(1, 1);
      var pa = geo.attributes.position;
      for (var vi = 0; vi < pa.count; vi++) {
        var sc = 0.72 + rngA() * 0.55;
        pa.setXYZ(vi, pa.getX(vi) * sc, pa.getY(vi) * sc * 0.9, pa.getZ(vi) * sc);
      }
      geo.computeVertexNormals();
      var size = ai < 16 ? (2.5 + rngA() * 5) : (3 + rngA() * 8);
      var ast = new THREE.Mesh(geo, ai % 2 ? astMat : astMat2);
      var ang2 = rngA() * Math.PI * 2;
      if (ai < 16) {
        var rr2 = 105 + rngA() * 60;
        ast.position.set(Math.cos(ang2) * rr2, -8 + rngA() * 40, Math.sin(ang2) * rr2);
      } else {
        var rr3 = 40 + rngA() * 130;
        ast.position.set(Math.cos(ang2) * rr3, 38 + rngA() * 45, Math.sin(ang2) * (rr3 + 30) - 30);
      }
      ast.rotation.set(rngA() * 6, rngA() * 6, rngA() * 6);
      ast.scale.setScalar(size);
      ast.castShadow = ai < 16;
      root.add(ast);
      world.asteroids.push({ mesh: ast, rotV: new THREE.Vector3((rngA() - 0.5) * 0.25, (rngA() - 0.5) * 0.3, (rngA() - 0.5) * 0.25), phase: rngA() * 6 });
    }

    /* --- 외곽 우주 정거장 트러스 & 태양광 패널 --- */
    var trussMat = mat('#48536b', { metalness: 0.72, roughness: 0.45 });
    var panelMat = new THREE.MeshStandardMaterial({ color: '#16306e', metalness: 0.5, roughness: 0.28, emissive: 0x081a44, emissiveIntensity: 0.5 });
    var stGrp = new THREE.Group();
    for (var ti2 = 0; ti2 < 3; ti2++) {
      var ta = ti2 * 2.1 + 0.7;
      var sx2 = Math.cos(ta) * 128, sz2 = Math.sin(ta) * 128;
      var tower = new THREE.Group(); tower.position.set(sx2, -6, sz2);
      var beam = new THREE.Mesh(G.box(3, 46, 3), trussMat); beam.position.y = 12; tower.add(beam);
      var arm = new THREE.Mesh(G.box(30, 2, 2.4), trussMat); arm.position.y = 20; tower.add(arm);
      for (var pj = 0; pj < 4; pj++) {
        var pan = new THREE.Mesh(G.box(10, 0.3, 5.5), panelMat);
        pan.position.set(-12 + pj * 8, 20, 3.8); pan.rotation.x = 0.35; tower.add(pan);
        var pan2 = pan.clone(); pan2.position.z = -3.8; pan2.rotation.x = -0.35; tower.add(pan2);
      }
      for (var lj = 0; lj < 3; lj++) { var lg = SL.makeGlowSprite(0x66d8ff, 6, 0.8); lg.position.set(0, 8 + lj * 10, 2); tower.add(lg); }
      tower.rotation.y = ta;
      stGrp.add(tower);
    }
    root.add(stGrp);
    world.stationGrp = stGrp;

    world.update = function (dt, t) {
      for (var i = 0; i < world.updatables.length; i++) {
        var o = world.updatables[i];
        if (o.isSprite) { o.material.opacity = 0.55 + Math.sin(t * 4 + i) * 0.4; }
        else if (o.userData.spinRate != null) o.rotation.y += dt * 0.6;
        else o.rotation.y += dt * 1.1;
      }
      for (var g = 0; g < world.generators.length; g++) { var gen = world.generators[g]; if (gen.spin) { gen.spin.rotation.z += dt * 1.6; gen.spin2.rotation.y += dt * 0.8; gen.core.rotation.y += dt * 2; } }
      for (var a = 0; a < world.asteroids.length; a++) {
        var as = world.asteroids[a];
        as.mesh.rotation.x += as.rotV.x * dt; as.mesh.rotation.y += as.rotV.y * dt; as.mesh.rotation.z += as.rotV.z * dt;
        as.mesh.position.y += Math.sin(t * 0.3 + as.phase) * dt * 0.4;
      }
      if (world.stationGrp) world.stationGrp.rotation.y += dt * 0.012;
      if (world.lamps) {
        for (var l = 0; l < world.lamps.length; l++) {
          var on = (Math.sin(t * 2.6 + l * 1.7) > -0.85);
          world.lamps[l].material.color.setHex(on ? 0x9fe8ff : 0x1a2636);
        }
      }
    };
    return world;
  };

  /* ==================== 격납고 (타이틀/기체 선택 배경) ==================== */
  SL.buildHangar = function (scene) {
    var grp = new THREE.Group();
    scene.add(grp);
    /* 바닥 플랫폼 */
    var tech = T.makeTechPanel(); tech.repeat.set(6, 6);
    var floorMat = new THREE.MeshStandardMaterial({ map: tech, color: 0x7b90b4, metalness: 0.55, roughness: 0.48 });
    var floor = new THREE.Mesh(new THREE.CircleGeometry(11, 48), floorMat);
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; grp.add(floor);
    var ped = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 5.8, 0.5, 40), mat('#2c3548', { metalness: 0.7, roughness: 0.4 }));
    ped.position.y = 0.25; ped.receiveShadow = true; grp.add(ped);
    var ring = new THREE.Mesh(new THREE.TorusGeometry(5.25, 0.1, 8, 64), new THREE.MeshBasicMaterial({ color: 0x4fd8ff, toneMapped: false }));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.52; grp.add(ring);
    var ring2 = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.06, 8, 64), new THREE.MeshBasicMaterial({ color: 0xffb040, toneMapped: false }));
    ring2.rotation.x = Math.PI / 2; ring2.position.y = 0.53; grp.add(ring2);
    /* 격납고 갠트리 프레임 */
    var frameMat = mat('#3e4a63', { metalness: 0.7, roughness: 0.42 });
    [-1, 1].forEach(function (s) {
      var col = new THREE.Mesh(G.box(1.2, 13, 1.2), frameMat); col.position.set(s * 6.8, 6.5, -4.5); col.castShadow = true; grp.add(col);
      var col2 = new THREE.Mesh(G.box(0.8, 13, 0.8), frameMat); col2.position.set(s * 8.6, 6.5, -1.2); col2.castShadow = true; grp.add(col2);
      var beam1 = new THREE.Mesh(G.box(0.6, 0.6, 9), frameMat); beam1.position.set(s * 6.8, 12.2, -2); grp.add(beam1);
      var strip = new THREE.Mesh(G.box(0.16, 8.5, 0.16), new THREE.MeshBasicMaterial({ color: s < 0 ? 0x4fd8ff : 0xffb040, toneMapped: false }));
      strip.position.set(s * 6.2, 6.2, -4.4); grp.add(strip);
      /* 스포트라이트 돔 */
      var lamp = new THREE.Mesh(G.cyl(0.5, 0.75, 0.7, 10), mat('#20263a', { metalness: 0.8, roughness: 0.3 }));
      lamp.position.set(s * 4.5, 12.0, 2.2); lamp.rotation.x = 0.9; grp.add(lamp);
      var lg = SL.makeGlowSprite(s < 0 ? 0x6fe0ff : 0xffc46a, 7, 0.7); lg.position.set(s * 4.5, 11.8, 2.6); grp.add(lg);
    });
    var top = new THREE.Mesh(G.box(14.4, 0.9, 1.3), frameMat); top.position.set(0, 12.6, -4.5); grp.add(top);
    var topStrip = new THREE.Mesh(G.box(10, 0.18, 0.2), new THREE.MeshBasicMaterial({ color: 0x4fd8ff, toneMapped: false })); topStrip.position.set(0, 12.1, -4.4); grp.add(topStrip);
    /* 배경 홀로그램 링 */
    var holo = new THREE.Mesh(new THREE.TorusGeometry(7.5, 0.05, 6, 64), new THREE.MeshBasicMaterial({ color: 0x4fd8ff, transparent: true, opacity: 0.5, toneMapped: false }));
    holo.position.set(0, 5.5, -8.5); grp.add(holo);
    var holo2 = holo.clone(); holo2.scale.setScalar(1.25); holo2.material = holo.material.clone(); holo2.material.color.setHex(0xffb040); holo2.material.opacity = 0.3; grp.add(holo2);
    /* 뒷면 패널 월 */
    var wallMat = new THREE.MeshStandardMaterial({ map: T.makeTechPanel(), color: 0x2c3a58, metalness: 0.45, roughness: 0.6 });
    var wall = new THREE.Mesh(G.box(26, 15, 0.6), wallMat); wall.position.set(0, 7.5, -11); grp.add(wall);
    var wl1 = new THREE.Mesh(G.box(16, 0.25, 0.1), new THREE.MeshBasicMaterial({ color: 0x4fd8ff, toneMapped: false })); wl1.position.set(0, 9.3, -10.6); grp.add(wl1);
    var wl2 = wl1.clone(); wl2.material = wl1.material.clone(); wl2.material.color.setHex(0xffb040); wl2.position.y = 8.6; wl2.scale.x = 0.6; grp.add(wl2);

    /* 조명 */
    var key = new THREE.DirectionalLight(0xfff2e0, 2.8); key.position.set(5, 12, 11); key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -9; key.shadow.camera.right = 9; key.shadow.camera.top = 10; key.shadow.camera.bottom = -4;
    key.shadow.camera.near = 1; key.shadow.camera.far = 40; key.shadow.bias = -0.0005;
    grp.add(key); grp.add(key.target); key.target.position.set(0, 2, 0);
    var rimL = new THREE.PointLight(0x4fd8ff, 130, 26, 2); rimL.position.set(-6.5, 5.5, 0.5); grp.add(rimL);
    var rimR = new THREE.PointLight(0xffa040, 110, 26, 2); rimR.position.set(6.5, 4.5, 2.5); grp.add(rimR);
    var hemi = new THREE.HemisphereLight(0x8fb4ff, 0x1a1830, 0.55); grp.add(hemi);
    var back = new THREE.DirectionalLight(0xffe8d0, 1.5); back.position.set(-9, 7, 9); grp.add(back);
    return { group: grp, key: key, rimL: rimL, rimR: rimR, holo: holo, holo2: holo2, ring: ring, ring2: ring2 };
  };
})();
