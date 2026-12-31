/* 스타이크:출시 — 절차적 3D 건담풍 메카 빌더 + 걷기/비행/방어/공격 애니메이션 */
(function () {
  'use strict';
  var SL = window.SL = window.SL || {};
  var geoCache = {};
  var G = SL.Geo = {
    box: function (w, h, d) {
      var k = 'b' + w.toFixed(2) + '_' + h.toFixed(2) + '_' + d.toFixed(2);
      return geoCache[k] || (geoCache[k] = new THREE.BoxGeometry(w, h, d));
    },
    cyl: function (rt, rb, h, seg) {
      var k = 'c' + rt.toFixed(2) + '_' + rb.toFixed(2) + '_' + h.toFixed(2) + '_' + seg;
      return geoCache[k] || (geoCache[k] = new THREE.CylinderGeometry(rt, rb, h, seg || 10));
    },
    cone: function (r, h, seg) {
      var k = 'k' + r.toFixed(2) + '_' + h.toFixed(2) + '_' + (seg || 8);
      return geoCache[k] || (geoCache[k] = new THREE.ConeGeometry(r, h, seg || 8));
    },
    sph: function (r, seg) {
      var k = 's' + r.toFixed(2) + '_' + (seg || 12);
      return geoCache[k] || (geoCache[k] = new THREE.SphereGeometry(r, seg || 12, Math.max(6, (seg || 12) - 2)));
    }
  };

  function mkMesh(geo, mat, x, y, z, parent, rx, ry, rz, shadow) {
    var m = new THREE.Mesh(geo, mat);
    m.position.set(x || 0, y || 0, z || 0);
    if (rx) m.rotation.x = rx;
    if (ry) m.rotation.y = ry;
    if (rz) m.rotation.z = rz;
    if (shadow !== false) { m.castShadow = true; m.receiveShadow = true; }
    if (parent) parent.add(m);
    return m;
  }

  SL.buildMech = function (unit, opts) {
    opts = opts || {};
    var enemy = !!opts.enemy;
    var colors = opts.colors || (enemy ? SL.enemyColors(opts.boss) : unit.colors);
    var m = unit.model;
    var bulk = m.bulk || 1, H = m.height || 1, legK = m.legs || 1, hs = m.headScale || 1;
    var S = opts.scale || 1;
    var armTex = SL.Textures.makeArmor();

    /* ---- 재질 (PBR 메탈릭 + 패널라인 캔버스 텍스처) ---- */
    var mat = {
      main: new THREE.MeshStandardMaterial({ color: colors.main, map: armTex, metalness: 0.48, roughness: 0.4 }),
      sub: new THREE.MeshStandardMaterial({ color: colors.sub, map: armTex, metalness: 0.62, roughness: 0.36 }),
      accent: new THREE.MeshStandardMaterial({ color: colors.accent, map: armTex, metalness: 0.58, roughness: 0.3 }),
      frame: new THREE.MeshStandardMaterial({ color: colors.frame || '#22262f', metalness: 0.82, roughness: 0.42 }),
      glow: new THREE.MeshStandardMaterial({ color: colors.glow, emissive: colors.glow, emissiveIntensity: 2.4, metalness: 0.1, roughness: 0.3, toneMapped: false }),
      eye: new THREE.MeshStandardMaterial({ color: colors.eye || colors.glow, emissive: colors.eye || colors.glow, emissiveIntensity: 3.2, toneMapped: false }),
      blade: new THREE.MeshBasicMaterial({ color: colors.glow, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
      bladeCore: new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
      flame: new THREE.MeshBasicMaterial({ color: colors.glow, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
      flameCore: new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
      dark: new THREE.MeshStandardMaterial({ color: '#14171f', metalness: 0.7, roughness: 0.5 })
    };
    mat.flame.color = new THREE.Color(colors.glow);

    var mech = new THREE.Group();
    mech.name = 'mech_' + unit.id;
    var rig = new THREE.Group();
    rig.scale.y = H;
    mech.add(rig);

    var B = function (w, h, d, mm, x, y, z, p, rx, ry, rz, sh) { return mkMesh(G.box(w, h, d), mm, x, y, z, p, rx, ry, rz, sh); };
    var C = function (rt, rb, h, seg, mm, x, y, z, p, rx, ry, rz, sh) { return mkMesh(G.cyl(rt, rb, h, seg), mm, x, y, z, p, rx, ry, rz, sh); };

    var hipY = 1.3 * legK;
    var body = new THREE.Group(); body.position.y = hipY; rig.add(body);
    var torso = new THREE.Group(); torso.position.y = 0.2; body.add(torso);

    /* ==================== 다리 ==================== */
    function buildLeg(side) {
      var hip = new THREE.Group();
      hip.position.set(side * 0.25 * bulk, hipY, 0);
      rig.add(hip);
      C(0.15, 0.15, 0.22 * bulk, 12, mat.frame, 0, 0, 0, hip, 0, 0, Math.PI / 2);
      /* 허벅지 */
      B(0.28 * bulk, 0.5 * legK, 0.32 * bulk, mat.main, 0, -0.27 * legK, 0, hip);
      B(0.2 * bulk, 0.28 * legK, 0.06, mat.accent, 0, -0.22 * legK, 0.17 * bulk, hip);
      B(0.3 * bulk, 0.09, 0.34 * bulk, mat.sub, 0, -0.49 * legK, 0, hip);
      B(0.08, 0.2 * legK, 0.04, mat.sub, side * 0.16 * bulk, -0.26 * legK, 0, hip);
      var knee = new THREE.Group();
      knee.position.set(0, -0.56 * legK, 0);
      hip.add(knee);
      C(0.145, 0.145, 0.3 * bulk, 12, mat.frame, 0, 0, 0, knee, 0, 0, Math.PI / 2);
      B(0.22 * bulk, 0.2, 0.14, mat.accent, 0, 0.03, 0.2 * bulk, knee);
      B(0.12, 0.08, 0.05, mat.glow, 0, 0.03, 0.275 * bulk, knee, 0, 0, 0, false);
      /* 정강이 */
      B(0.27 * bulk, 0.52 * legK, 0.3 * bulk, mat.main, 0, -0.28 * legK, 0, knee);
      B(0.2 * bulk, 0.32 * legK, 0.1, mat.sub, 0, -0.3 * legK, -0.18 * bulk, knee);
      B(0.32 * bulk, 0.14, 0.36 * bulk, mat.main, 0, -0.5 * legK, 0.02, knee);
      B(0.08, 0.05, 0.04, mat.glow, 0, -0.44 * legK, -0.235 * bulk, knee, 0, 0, 0, false);
      B(0.34 * bulk, 0.05, 0.3, mat.accent, 0, -0.46 * legK, 0.12, knee);
      var foot = new THREE.Group();
      foot.position.set(0, -0.56 * legK, 0);
      knee.add(foot);
      C(0.11, 0.11, 0.26 * bulk, 10, mat.frame, 0, 0, 0, foot, 0, 0, Math.PI / 2);
      B(0.32 * bulk, 0.16, 0.58, mat.sub, 0, -0.1, 0.1, foot);
      B(0.34 * bulk, 0.09, 0.24, mat.main, 0, -0.13, 0.36, foot);
      B(0.26 * bulk, 0.1, 0.16, mat.accent, 0, -0.11, -0.14, foot);
      return { hip: hip, knee: knee, foot: foot };
    }
    var legL = buildLeg(-1), legR = buildLeg(1);

    /* ==================== 허리·스커트 장갑 ==================== */
    B(0.56 * bulk, 0.26, 0.42 * bulk, mat.sub, 0, 0.02, 0, body);
    B(0.2 * bulk, 0.24, 0.1, mat.accent, 0, -0.04, 0.22 * bulk, body, -0.15);
    B(0.12, 0.12, 0.05, mat.glow, 0, 0.02, 0.28 * bulk, body, 0, 0, 0, false);
    /* 전면 스커트 2겹 */
    [-1, 1].forEach(function (s) {
      B(0.24 * bulk, 0.34, 0.07, mat.main, s * 0.15 * bulk, -0.16, 0.25 * bulk, body, -0.16, 0, s * 0.04);
      B(0.22 * bulk, 0.1, 0.075, mat.accent, s * 0.15 * bulk, -0.31, 0.29 * bulk, body, -0.16, 0, s * 0.04);
      /* 측면 스커트 2겹 */
      B(0.08, 0.38, 0.36 * bulk, mat.main, s * 0.36 * bulk, -0.14, 0, body, 0, 0, s * 0.12);
      B(0.07, 0.26, 0.32 * bulk, mat.sub, s * 0.42 * bulk, -0.27, 0, body, 0, 0, s * 0.24);
      B(0.085, 0.06, 0.34 * bulk, mat.accent, s * 0.37 * bulk, 0.0, 0, body);
    });
    /* 후면 스커트 */
    B(0.46 * bulk, 0.32, 0.07, mat.sub, 0, -0.14, -0.24 * bulk, body, 0.2);
    B(0.3 * bulk, 0.08, 0.075, mat.accent, 0, -0.29, -0.3 * bulk, body, 0.2);
    /* 허리 관절 실린더 */
    C(0.19, 0.21, 0.18, 12, mat.frame, 0, 0.16, 0, body);

    /* ==================== 흉부 ==================== */
    B(0.42 * bulk, 0.22, 0.34 * bulk, mat.frame, 0, 0.08, 0, torso);
    B(0.36 * bulk, 0.05, 0.36 * bulk, mat.accent, 0, 0.02, 0.01, torso);
    B(0.36 * bulk, 0.05, 0.36 * bulk, mat.accent, 0, 0.13, 0.01, torso);
    /* 주 흉갑 */
    B(0.86 * bulk, 0.42, 0.5 * bulk, mat.main, 0, 0.4, 0, torso);
    B(0.9 * bulk, 0.1, 0.46 * bulk, mat.sub, 0, 0.62, -0.01, torso);
    /* 가슴 좌우 장갑 + 흡기구 */
    [-1, 1].forEach(function (s) {
      B(0.3 * bulk, 0.26, 0.12, mat.main, s * 0.23 * bulk, 0.44, 0.28 * bulk, torso);
      B(0.06, 0.24, 0.14, mat.accent, s * 0.38 * bulk, 0.44, 0.27 * bulk, torso);
      B(0.14, 0.3, 0.42 * bulk, mat.sub, s * 0.45 * bulk, 0.38, -0.02, torso);
      for (var i = 0; i < 3; i++) B(0.16 * bulk, 0.03, 0.04, mat.accent, s * 0.22 * bulk, 0.26 + i * 0.06, 0.315 * bulk, torso);
    });
    /* 콕핏 블록 + 코어 글로우 */
    B(0.2, 0.3, 0.12, mat.sub, 0, 0.38, 0.3 * bulk, torso);
    B(0.14, 0.08, 0.05, mat.accent, 0, 0.54, 0.33 * bulk, torso);
    B(0.11, 0.06, 0.04, mat.glow, 0, 0.36, 0.345 * bulk, torso, 0, 0, 0, false);
    B(0.08, 0.12, 0.03, mat.glow, 0, 0.25, 0.33 * bulk, torso, 0, 0, 0, false);
    /* 목·카라 */
    B(0.5 * bulk, 0.1, 0.36 * bulk, mat.sub, 0, 0.67, 0, torso);
    C(0.1, 0.12, 0.14, 10, mat.frame, 0, 0.72, 0, torso);

    /* ==================== 머리 ==================== */
    var head = new THREE.Group(); head.position.set(0, 0.74, 0); torso.add(head);
    B(0.3 * hs, 0.28 * hs, 0.32 * hs, mat.main, 0, 0.14 * hs, 0, head);
    B(0.32 * hs, 0.08 * hs, 0.26 * hs, mat.sub, 0, 0.27 * hs, -0.03, head);
    B(0.24 * hs, 0.18 * hs, 0.1, mat.sub, 0, 0.1 * hs, 0.14 * hs, head);
    B(0.15 * hs, 0.08 * hs, 0.06, mat.accent, 0, 0.045 * hs, 0.2 * hs, head);
    /* 발광 바이저 */
    B(0.2 * hs, 0.055 * hs, 0.035, mat.eye, 0, 0.185 * hs, 0.195 * hs, head, 0, 0, 0, false);
    B(0.045 * hs, 0.07 * hs, 0.03, 0xffffff ? mat.eye : mat.eye, -0.065 * hs, 0.185 * hs, 0.2 * hs, head, 0, 0, 0, false);
    B(0.045 * hs, 0.07 * hs, 0.03, mat.eye, 0.065 * hs, 0.185 * hs, 0.2 * hs, head, 0, 0, 0, false);
    B(0.07 * hs, 0.06 * hs, 0.03, mat.accent, 0, 0.245 * hs, 0.17 * hs, head);
    [-1, 1].forEach(function (s) {
      B(0.05 * hs, 0.2 * hs, 0.22 * hs, mat.main, s * 0.165 * hs, 0.1 * hs, 0.02, head);
      C(0.055, 0.055, 0.05, 10, mat.accent, s * 0.19 * hs, 0.16 * hs, 0.0, head, 0, 0, Math.PI / 2);
      C(0.026, 0.026, 0.16, 8, mat.frame, s * 0.1 * hs, 0.09 * hs, 0.2 * hs, head, Math.PI / 2);
      C(0.02, 0.02, 0.05, 8, mat.accent, s * 0.1 * hs, 0.09 * hs, 0.28 * hs, head, Math.PI / 2);
    });
    /* V-안테나 / 헤드 유형별 */
    var finG = new THREE.Group(); finG.position.set(0, 0.25 * hs, 0.16 * hs); head.add(finG);
    var headType = m.head || 'v';
    function vFin(len, ang, thick, y, z, mm) {
      [-1, 1].forEach(function (s) {
        var b = mkMesh(G.box(len, thick || 0.055, 0.035), mm || mat.accent, s * len * 0.38, y || 0, z || 0, finG, 0, 0, s * ang);
        b.position.y = (y || 0) + Math.sin(ang) * len * 0.38;
        B(0.055, 0.07, 0.045, mat.accent, s * 0.18, 0.015, 0.015, finG);
      });
    }
    if (headType === 'v') {
      vFin(0.46, 0.58, 0.06, 0.02, 0);
      B(0.1, 0.1, 0.05, mat.glow, 0, 0.02, 0.02, finG, 0, 0, 0, false);
    } else if (headType === 'twin') {
      vFin(0.52, 0.46, 0.055, 0.04, 0);
      vFin(0.34, 1.02, 0.05, 0.0, 0.005);
      B(0.09, 0.09, 0.05, mat.glow, 0, 0.03, 0.02, finG, 0, 0, 0, false);
    } else if (headType === 'crest') {
      vFin(0.36, 0.7, 0.05, 0.02, 0);
      B(0.07, 0.34, 0.2, mat.accent, 0, 0.16, -0.02, finG, -0.25);
      B(0.05, 0.2, 0.06, mat.glow, 0, 0.12, 0.05, finG, -0.25, 0, 0, false);
      B(0.09, 0.09, 0.05, mat.glow, 0, 0.02, 0.02, finG, 0, 0, 0, false);
    } else if (headType === 'unicorn') {
      C(0.012, 0.05, 0.66, 8, mat.accent, 0, 0.18, 0.3, finG, -1.05);
      B(0.12, 0.09, 0.08, mat.accent, 0, 0.05, 0.04, finG);
      B(0.08, 0.07, 0.05, mat.glow, 0, 0.05, 0.09, finG, 0, 0, 0, false);
      vFin(0.3, 0.85, 0.045, 0.02, 0);
    } else if (headType === 'commander') {
      vFin(0.64, 0.54, 0.065, 0.05, 0);
      vFin(0.36, 1.05, 0.05, 0.0, 0.005);
      B(0.09, 0.14, 0.2, mat.accent, 0, 0.16, -0.02, finG, -0.2);
      B(0.1, 0.1, 0.05, mat.glow, 0, 0.03, 0.02, finG, 0, 0, 0, false);
    } else if (headType === 'sensor') {
      C(0.075, 0.075, 0.3, 12, mat.sub, 0.08, 0.2, 0.13, finG, Math.PI / 2);
      C(0.06, 0.06, 0.03, 12, mat.eye, 0.08, 0.2, 0.29, finG, Math.PI / 2, 0, 0, false);
      C(0.01, 0.02, 0.5, 6, mat.accent, -0.16, 0.24, -0.02, finG);
      B(0.06, 0.06, 0.04, mat.accent, 0, 0.04, 0.0, finG);
      vFin(0.28, 0.85, 0.045, 0.01, 0);
    } else { /* heavy */
      B(0.38 * hs, 0.1 * hs, 0.4 * hs, mat.main, 0, 0.21 * hs, -0.02, head);
      B(0.26 * hs, 0.06 * hs, 0.05, mat.accent, 0, 0.12 * hs, 0.2 * hs, head);
      vFin(0.34, 0.78, 0.08, 0.02, 0);
      B(0.1, 0.09, 0.05, mat.glow, 0, 0.02, 0.02, finG, 0, 0, 0, false);
    }

    /* ==================== 팔·어깨·실드 ==================== */
    function buildArm(side) {
      var arm = new THREE.Group();
      arm.position.set(side * 0.56 * bulk, 0.52, 0);
      torso.add(arm);
      C(0.16, 0.16, 0.24 * bulk, 12, mat.frame, 0, 0, 0, arm, 0, 0, Math.PI / 2);
      var sx = side;
      var st = m.shoulders || 'box';
      if (st === 'box') {
        B(0.34 * bulk, 0.32, 0.44 * bulk, mat.main, sx * 0.12 * bulk, 0.09, 0, arm);
        B(0.36 * bulk, 0.08, 0.46 * bulk, mat.accent, sx * 0.12 * bulk, 0.23, 0, arm);
        B(0.07, 0.24, 0.32, mat.sub, sx * 0.31 * bulk, 0.08, 0, arm);
        B(0.04, 0.06, 0.24, mat.glow, sx * 0.34 * bulk, 0.08, 0, arm, 0, 0, 0, false);
      } else if (st === 'shield') {
        B(0.14, 0.54, 0.54 * bulk, mat.main, sx * 0.2 * bulk, 0.0, 0.02, arm, 0, 0, sx * 0.12);
        B(0.15, 0.1, 0.56 * bulk, mat.accent, sx * 0.22 * bulk, 0.24, 0.02, arm, 0, 0, sx * 0.12);
        B(0.16, 0.4, 0.07, mat.sub, sx * 0.25 * bulk, 0.0, 0.25 * bulk, arm);
        B(0.04, 0.3, 0.05, mat.glow, sx * 0.3 * bulk, 0.0, 0.18 * bulk, arm, 0, 0, 0, false);
      } else if (st === 'wing') {
        B(0.1, 0.2, 0.54 * bulk, mat.main, sx * 0.2 * bulk, 0.14, -0.03, arm, 0, sx * 0.22, sx * 0.18);
        B(0.08, 0.44, 0.28 * bulk, mat.main, sx * 0.36 * bulk, 0.3, -0.12, arm, 0, sx * 0.2, sx * 0.5);
        B(0.09, 0.1, 0.3 * bulk, mat.accent, sx * 0.42 * bulk, 0.5, -0.16, arm, 0, sx * 0.2, sx * 0.5);
        B(0.04, 0.3, 0.06, mat.glow, sx * 0.38 * bulk, 0.3, 0.0, arm, 0, 0, sx * 0.5, false);
      } else if (st === 'spike') {
        B(0.36 * bulk, 0.3, 0.44 * bulk, mat.main, sx * 0.14 * bulk, 0.08, 0, arm);
        B(0.38 * bulk, 0.08, 0.46 * bulk, mat.accent, sx * 0.14 * bulk, 0.22, 0, arm);
        mkMesh(G.cone(0.09, 0.42, 8), mat.accent, sx * 0.22 * bulk, 0.44, 0.1, arm, 0.15, 0, sx * -0.3);
        mkMesh(G.cone(0.075, 0.34, 8), mat.accent, sx * 0.24 * bulk, 0.4, -0.14, arm, -0.25, 0, sx * -0.35);
        B(0.04, 0.06, 0.24, mat.glow, sx * 0.33 * bulk, 0.08, 0, arm, 0, 0, 0, false);
      } else if (st === 'binder') {
        B(0.3, 0.32, 0.52 * bulk, mat.main, sx * 0.16 * bulk, 0.1, 0, arm, 0, sx * 0.15);
        B(0.32, 0.09, 0.5 * bulk, mat.accent, sx * 0.17 * bulk, 0.26, 0, arm);
        B(0.06, 0.12, 0.26, mat.glow, sx * 0.3 * bulk, 0.1, 0.05, arm, 0, 0, 0, false);
        C(0.06, 0.07, 0.16, 8, mat.frame, sx * 0.2 * bulk, -0.06, -0.24 * bulk, arm, 0.5);
      } else { /* round */
        C(0.26 * bulk, 0.26 * bulk, 0.16, 16, mat.main, sx * 0.17 * bulk, 0.05, 0, arm, 0, 0, Math.PI / 2);
        C(0.15 * bulk, 0.15 * bulk, 0.19, 12, mat.accent, sx * 0.17 * bulk, 0.05, 0, arm, 0, 0, Math.PI / 2);
        C(0.07, 0.07, 0.22, 10, mat.glow, sx * 0.17 * bulk, 0.05, 0, arm, 0, 0, Math.PI / 2, false);
      }
      /* 상박 */
      B(0.2 * bulk, 0.4, 0.22 * bulk, mat.sub, 0, -0.24, 0, arm);
      B(0.23 * bulk, 0.14, 0.25 * bulk, mat.main, 0, -0.1, 0, arm);
      B(0.22 * bulk, 0.06, 0.24 * bulk, mat.accent, 0, -0.38, 0, arm);
      var elbow = new THREE.Group();
      elbow.position.set(0, -0.46, 0);
      arm.add(elbow);
      C(0.125, 0.125, 0.26 * bulk, 10, mat.frame, 0, 0, 0, elbow, 0, 0, Math.PI / 2);
      B(0.24 * bulk, 0.42, 0.27 * bulk, mat.main, 0, -0.24, 0, elbow);
      B(0.2 * bulk, 0.1, 0.29 * bulk, mat.accent, 0, -0.44, 0, elbow);
      B(0.06, 0.2, 0.05, mat.glow, sx * 0.11 * bulk, -0.24, 0.1, elbow, 0, 0, 0, false);
      B(0.14, 0.15, 0.17, mat.sub, 0, -0.54, 0, elbow);
      return { arm: arm, elbow: elbow };
    }
    var armL = buildArm(-1), armR = buildArm(1);

    /* 왼팔 실드 (방어용) */
    var shieldL = new THREE.Group();
    shieldL.position.set(-0.3 * bulk, -0.24, 0.06);
    armL.elbow.add(shieldL);
    B(0.075, 0.78, 0.56, mat.main, -0.06, 0, 0.06, shieldL);
    B(0.09, 0.1, 0.58, mat.accent, -0.07, 0.36, 0.06, shieldL);
    B(0.09, 0.1, 0.58, mat.accent, -0.07, -0.36, 0.06, shieldL);
    B(0.05, 0.42, 0.1, mat.accent, -0.1, 0, 0.06, shieldL);
    B(0.03, 0.22, 0.3, mat.glow, -0.105, 0, 0.06, shieldL, 0, 0, 0, false);
    B(0.08, 0.5, 0.08, mat.sub, -0.02, 0, -0.22, shieldL);

    /* ==================== 무장 (오른손) ==================== */
    var weaponG = new THREE.Group();
    weaponG.position.set(0, -0.54, 0.05);
    armR.elbow.add(weaponG);
    var wt = m.weapon || 'rifle';
    if (wt === 'rifle' || wt === 'blade' || wt === 'funnel') {
      var shortR = wt !== 'rifle';
      B(0.12, 0.16, shortR ? 0.62 : 0.78, mat.sub, 0, 0.06, shortR ? 0.24 : 0.3, weaponG);
      B(0.14, 0.06, shortR ? 0.4 : 0.5, mat.accent, 0, 0.14, shortR ? 0.25 : 0.3, weaponG);
      C(0.045, 0.05, shortR ? 0.42 : 0.66, 10, mat.frame, 0, 0.07, shortR ? 0.72 : 0.98, weaponG, Math.PI / 2);
      C(0.065, 0.065, 0.1, 10, mat.accent, 0, 0.07, shortR ? 0.93 : 1.3, weaponG, Math.PI / 2);
      C(0.03, 0.03, 0.04, 8, mat.glow, 0, 0.07, shortR ? 0.99 : 1.36, weaponG, Math.PI / 2, 0, 0, false);
      B(0.07, 0.09, 0.3, mat.dark, 0, 0.2, 0.26, weaponG);
      B(0.04, 0.05, 0.08, mat.glow, 0, 0.2, 0.42, weaponG, 0, 0, 0, false);
      B(0.08, 0.12, 0.18, mat.glow, 0, -0.02, 0.08, weaponG, 0, 0, 0, false);
      B(0.09, 0.2, 0.12, mat.dark, 0, -0.1, 0.12, weaponG, 0.25);
      B(0.1, 0.1, 0.24, mat.sub, 0, 0.04, -0.2, weaponG);
    } else if (wt === 'long') {
      B(0.1, 0.14, 0.95, mat.sub, 0, 0.05, 0.38, weaponG);
      B(0.12, 0.05, 0.6, mat.accent, 0, 0.13, 0.42, weaponG);
      C(0.04, 0.045, 1.32, 10, mat.frame, 0, 0.06, 1.4, weaponG, Math.PI / 2);
      C(0.075, 0.075, 0.5, 12, mat.dark, 0, 0.22, 0.38, weaponG, Math.PI / 2);
      C(0.06, 0.06, 0.04, 12, mat.eye, 0, 0.22, 0.635, weaponG, Math.PI / 2, 0, 0, false);
      B(0.09, 0.05, 0.24, mat.accent, 0, 0.22, 0.1, weaponG);
      C(0.07, 0.07, 0.16, 10, mat.accent, 0, 0.06, 2.04, weaponG, Math.PI / 2);
      B(0.04, 0.26, 0.05, mat.frame, -0.09, -0.12, 1.72, weaponG, 0.5);
      B(0.04, 0.26, 0.05, mat.frame, 0.09, -0.12, 1.72, weaponG, 0.5);
      B(0.08, 0.12, 0.2, mat.glow, 0, -0.03, 0.12, weaponG, 0, 0, 0, false);
      B(0.1, 0.12, 0.3, mat.sub, 0, 0.04, -0.24, weaponG);
    } else if (wt === 'cannon') {
      B(0.24, 0.26, 1.05, mat.sub, 0, 0.05, 0.42, weaponG);
      B(0.27, 0.07, 0.7, mat.accent, 0, 0.18, 0.45, weaponG);
      C(0.07, 0.075, 0.8, 12, mat.frame, -0.07, 0.07, 1.28, weaponG, Math.PI / 2);
      C(0.07, 0.075, 0.8, 12, mat.frame, 0.07, 0.07, 1.28, weaponG, Math.PI / 2);
      C(0.09, 0.09, 0.12, 12, mat.accent, -0.07, 0.07, 1.68, weaponG, Math.PI / 2);
      C(0.09, 0.09, 0.12, 12, mat.accent, 0.07, 0.07, 1.68, weaponG, Math.PI / 2);
      C(0.05, 0.05, 0.04, 10, mat.glow, -0.07, 0.07, 1.75, weaponG, Math.PI / 2, 0, 0, false);
      C(0.05, 0.05, 0.04, 10, mat.glow, 0.07, 0.07, 1.75, weaponG, Math.PI / 2, 0, 0, false);
      C(0.13, 0.13, 0.3, 12, mat.dark, 0, 0.0, 0.16, weaponG, 0, 0, Math.PI / 2);
      B(0.1, 0.14, 0.18, mat.glow, 0, -0.04, 0.3, weaponG, 0, 0, 0, false);
      B(0.12, 0.14, 0.26, mat.sub, 0, 0.04, -0.2, weaponG);
    } else if (wt === 'hammer') {
      B(0.1, 0.1, 1.1, mat.frame, 0, 0.04, 0.5, weaponG);
      B(0.14, 0.14, 0.3, mat.accent, 0, 0.04, 0.05, weaponG);
      B(0.42, 0.34, 0.34, mat.sub, 0, 0.04, 1.12, weaponG);
      B(0.46, 0.1, 0.38, mat.accent, 0, 0.04, 1.12, weaponG);
      B(0.2, 0.14, 0.08, mat.glow, 0, 0.04, 1.3, weaponG, 0, 0, 0, false);
      B(0.1, 0.1, 0.16, mat.sub, 0, 0.04, 0.0, weaponG);
    }

    /* 빔 사벨 블레이드 (공격/스킬 시 표시) */
    var blade = new THREE.Group();
    blade.position.set(0, -0.54, 0.08);
    armR.elbow.add(blade);
    B(0.08, 0.08, 0.26, mat.accent, 0, 0, 0.1, blade);
    var bladeLen = wt === 'blade' ? 2.1 : 1.65;
    var bl = B(0.1, 0.05, bladeLen, mat.blade, 0, 0, bladeLen / 2 + 0.2, blade, 0, 0, 0, false);
    var bl2 = B(0.05, 0.025, bladeLen + 0.08, mat.bladeCore, 0, 0, bladeLen / 2 + 0.2, blade, 0, 0, 0, false);
    var bl3 = B(0.2, 0.1, bladeLen + 0.15, mat.blade, 0, 0, bladeLen / 2 + 0.2, blade, 0, 0, 0, false);
    bl3.material = mat.flame;
    blade.visible = false;

    /* ==================== 백팩 ==================== */
    var pack = new THREE.Group();
    pack.position.set(0, 0.42, -(0.26 * bulk + 0.1));
    torso.add(pack);
    var flames = [], funnels = [];
    function nozzle(x, y, z, sc) {
      sc = sc || 1;
      C(0.1 * sc, 0.13 * sc, 0.2, 10, mat.frame, x, y, z, pack, 0.45);
      C(0.07 * sc, 0.07 * sc, 0.03, 10, mat.glow, x, y - 0.1 * sc, z - 0.06, pack, 0.45, 0, 0, false);
      var fl = new THREE.Mesh(G.cone(0.15 * sc, 1.5, 8), mat.flame);
      fl.position.set(x, y - 0.8 * sc, z - 0.36 * sc);
      fl.rotation.x = 0.45;
      fl.visible = false;
      pack.add(fl);
      var fc = new THREE.Mesh(G.cone(0.08 * sc, 1.05, 8), mat.flameCore);
      fc.position.copy(fl.position);
      fc.rotation.x = 0.45;
      fc.visible = false;
      pack.add(fc);
      fl.userData.core = fc;
      flames.push(fl, fc);
    }
    var pt = m.pack || 'thruster';
    if (pt === 'thruster') {
      B(0.46 * bulk, 0.4, 0.24, mat.sub, 0, 0.1, 0, pack);
      B(0.5 * bulk, 0.08, 0.26, mat.accent, 0, 0.3, 0, pack);
      B(0.16, 0.2, 0.06, mat.glow, 0, 0.14, -0.13, pack, 0, 0, 0, false);
      nozzle(-0.16 * bulk, -0.12, -0.04, 1);
      nozzle(0.16 * bulk, -0.12, -0.04, 1);
      B(0.07, 0.34, 0.22, mat.main, -0.26 * bulk, 0.3, -0.02, pack, 0, 0, 0.3);
      B(0.07, 0.34, 0.22, mat.main, 0.26 * bulk, 0.3, -0.02, pack, 0, 0, -0.3);
    } else if (pt === 'wing') {
      B(0.42 * bulk, 0.36, 0.22, mat.sub, 0, 0.08, 0, pack);
      [-1, 1].forEach(function (s) {
        B(0.09, 0.92, 0.56, mat.main, s * 0.5 * bulk, 0.36, -0.1, pack, 0.2, s * -0.25, s * 0.42);
        B(0.1, 0.52, 0.34, mat.accent, s * 0.82 * bulk, 0.66, -0.16, pack, 0.2, s * -0.25, s * 0.62);
        B(0.05, 0.68, 0.07, mat.glow, s * 0.55 * bulk, 0.4, -0.34, pack, 0.2, 0, s * 0.42, false);
        C(0.07, 0.05, 0.42, 8, mat.accent, s * 0.56 * bulk, 0.84, -0.2, pack, 0.2, 0, s * 0.62);
      });
      nozzle(-0.15 * bulk, -0.12, -0.04, 0.95);
      nozzle(0.15 * bulk, -0.12, -0.04, 0.95);
      nozzle(0, -0.08, -0.14, 1.15);
    } else if (pt === 'binder') {
      B(0.44 * bulk, 0.38, 0.24, mat.sub, 0, 0.08, 0, pack);
      [-1, 1].forEach(function (s) {
        B(0.24, 0.86, 0.5, mat.main, s * 0.34 * bulk, 0.2, -0.16, pack, 0.15, s * 0.3, s * 0.72);
        B(0.26, 0.12, 0.52, mat.accent, s * 0.56 * bulk, 0.55, -0.18, pack, 0.15, s * 0.3, s * 0.72);
        B(0.05, 0.5, 0.1, mat.glow, s * 0.4 * bulk, 0.2, -0.42, pack, 0.15, 0, s * 0.72, false);
      });
      nozzle(-0.16 * bulk, -0.12, -0.04, 1.05);
      nozzle(0.16 * bulk, -0.12, -0.04, 1.05);
      nozzle(0, -0.1, -0.16, 1.2);
    } else if (pt === 'cannon') {
      B(0.48 * bulk, 0.4, 0.28, mat.sub, 0, 0.08, 0, pack);
      [-1, 1].forEach(function (s) {
        C(0.075, 0.08, 1.4, 10, mat.frame, s * 0.46 * bulk, 0.4, -0.28, pack, Math.PI / 2 - 0.12);
        C(0.1, 0.1, 0.16, 10, mat.accent, s * 0.46 * bulk, 0.48, 0.38, pack, Math.PI / 2 - 0.12);
        C(0.06, 0.06, 0.05, 8, mat.glow, s * 0.46 * bulk, 0.487, 0.47, pack, Math.PI / 2 - 0.12, 0, 0, false);
        B(0.15, 0.2, 0.36, mat.main, s * 0.42 * bulk, 0.34, -0.14, pack);
        B(0.05, 0.16, 0.2, mat.glow, s * 0.505 * bulk, 0.3, -0.1, pack, 0, 0, 0, false);
      });
      nozzle(-0.14 * bulk, -0.14, -0.08, 1.1);
      nozzle(0.14 * bulk, -0.14, -0.08, 1.1);
    } else if (pt === 'ring') {
      B(0.4 * bulk, 0.34, 0.2, mat.sub, 0, 0.06, 0, pack);
      var ring = new THREE.Mesh(new THREE.TorusGeometry(0.48 * bulk, 0.055, 8, 28), mat.glow);
      ring.position.set(0, 0.26, -0.26);
      ring.rotation.x = 0.35;
      pack.add(ring);
      var ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.36 * bulk, 0.04, 8, 24), mat.accent);
      ring2.position.set(0, 0.26, -0.26);
      ring2.rotation.x = 0.35;
      pack.add(ring2);
      C(0.1, 0.12, 0.3, 10, mat.frame, 0, 0.26, -0.2, pack, Math.PI / 2);
      for (var fi = 0; fi < 4; fi++) {
        var ang = fi / 4 * Math.PI * 2 + 0.4;
        var fg = new THREE.Group();
        fg.position.set(Math.cos(ang) * 0.56 * bulk, 0.26 + Math.sin(ang) * 0.3, -0.3);
        pack.add(fg);
        fg.userData.base = fg.position.clone();
        B(0.14, 0.22, 0.42, mat.main, 0, 0, 0, fg);
        B(0.16, 0.06, 0.44, mat.accent, 0, 0.11, 0, fg);
        B(0.06, 0.08, 0.14, mat.glow, 0, 0, 0.24, fg, 0, 0, 0, false);
        funnels.push(fg);
      }
      nozzle(-0.14 * bulk, -0.13, -0.06, 1.0);
      nozzle(0.14 * bulk, -0.13, -0.06, 1.0);
    } else { /* blade pack */
      B(0.42 * bulk, 0.36, 0.22, mat.sub, 0, 0.08, 0, pack);
      B(0.12, 1.15, 0.16, mat.accent, -0.3 * bulk, 0.42, -0.12, pack, 0.1, 0, 0.45);
      B(0.14, 0.24, 0.18, mat.glow, -0.56 * bulk, 0.85, -0.12, pack, 0.1, 0, 0.45, false);
      B(0.07, 0.42, 0.28, mat.main, 0.28 * bulk, 0.3, -0.04, pack, 0, 0, -0.35);
      nozzle(-0.14 * bulk, -0.13, -0.05, 1.0);
      nozzle(0.14 * bulk, -0.13, -0.05, 1.0);
    }

    /* 버니어 후방 발광 (플라이/대시 시) */
    var exhaust = SL.makeGlowSprite(colors.glow, 3.2, 0.85);
    exhaust.position.set(0, -0.08, -0.42);
    exhaust.visible = false;
    pack.add(exhaust);

    mech.userData = {
      kind: 'mech', unit: unit, enemy: enemy,
      parts: {
        rig: rig, body: body, torso: torso, head: head,
        legL: legL.hip, legR: legR.hip, kneeL: legL.knee, kneeR: legR.knee, footL: legL.foot, footR: legR.foot,
        armL: armL.arm, armR: armR.arm, elbowL: armL.elbow, elbowR: armR.elbow,
        shieldL: shieldL, weaponG: weaponG, blade: blade, flames: flames, funnels: funnels, pack: pack,
        exhaust: exhaust, hipY: hipY
      },
      materials: mat,
      anim: { phase: Math.random() * 6, walkAmt: 0 },
      walkPhase: 0,
      height: 3.15 * H * S,
      glowColor: colors.glow
    };
    mech.userData.parts.flames.forEach(function (f) { f.visible = false; });
    return mech;
  };

  /* ==================== 애니메이션 ==================== */
  SL.animateMech = function (mech, dt, st) {
    st = st || {};
    var P = mech.userData.parts, a = mech.userData.anim;
    var t = st.time != null ? st.time : performance.now() / 1000;
    var speed = st.speed || 0, maxSpeed = st.maxSpeed || 10;
    var flying = !!st.flying;
    var targetAmt = (speed > 0.25 && !flying) ? Math.min(1, 0.45 + speed / Math.max(1, maxSpeed) * 0.75) : 0;
    a.walkAmt += (targetAmt - a.walkAmt) * Math.min(1, dt * 9);
    var amt = a.walkAmt;
    var cadence = 5.2 + speed * 0.6;
    a.phase += dt * cadence * (0.12 + amt);
    mech.userData.walkPhase = a.phase;
    var sw = Math.sin(a.phase), cw = Math.cos(a.phase);
    var amp = flying ? 0.2 : 0.68;
    var squash = st.squash || 0;

    P.legL.rotation.x = sw * amp * amt + (flying ? 0.34 : 0) + squash * 0.12;
    P.legR.rotation.x = -sw * amp * amt + (flying ? 0.18 : 0) + squash * 0.12;
    P.kneeL.rotation.x = (0.08 + Math.max(0, -sw) * 0.9) * amt * (flying ? 0.6 : 1) + (flying ? 0.55 : 0) + squash * 0.55;
    P.kneeR.rotation.x = (0.08 + Math.max(0, sw) * 0.9) * amt * (flying ? 0.6 : 1) + (flying ? 0.42 : 0) + squash * 0.55;
    P.footL.rotation.x = -(P.legL.rotation.x + P.kneeL.rotation.x) * 0.55;
    P.footR.rotation.x = -(P.legR.rotation.x + P.kneeR.rotation.x) * 0.55;
    P.legL.rotation.z = 0.02 + (flying ? 0.12 : 0);
    P.legR.rotation.z = -0.02 - (flying ? 0.12 : 0);

    var bob = flying ? Math.sin(t * 3.1) * 0.07 : (-Math.abs(cw) * 0.065 * amt + 0.035 * amt);
    P.body.position.y = P.hipY + bob - squash * 0.17;
    var lean = flying ? 0.28 : (0.04 + amt * 0.07 + Math.min(0.1, speed * 0.004));
    P.body.rotation.x = lean;
    P.body.rotation.z = flying ? Math.sin(t * 2.1) * 0.035 : cw * 0.035 * amt;
    P.torso.rotation.y = sw * 0.13 * amt + Math.sin(t * 0.7) * 0.02;
    P.torso.rotation.x = -lean * 0.4;
    P.torso.rotation.z = -cw * 0.045 * amt;

    var armL = -sw * 0.58 * amt + (flying ? 0.42 : 0);
    var elbowL = -0.32 - Math.max(0, sw) * 0.35 * amt;
    var armR = -0.32 + sw * 0.26 * amt + (flying ? 0.26 : 0);
    var elbowR = -0.72;
    var headRY = 0, headRX = 0;

    if (st.aim) { armR = -1.42 + Math.sin(t * 18) * 0.015; elbowR = -0.12; }
    if (st.guard) {
      armL = -1.3; elbowL = -1.42; armR = -0.15; elbowR = -0.95;
      P.body.rotation.x = lean * 0.35; headRX = 0.05;
    }
    if (st.swing != null) {
      var ph = st.swing;
      var ang = ph < 0.28 ? (-2.35 + ph / 0.28 * 0.55) : (-1.8 + (ph - 0.28) / 0.72 * 2.95);
      armR = ang; elbowR = -0.3;
      P.torso.rotation.y = 0.55 - ph * 1.25;
      armL = 0.45 - ph * 0.3; elbowL = -0.5;
      headRY = -0.25;
    }
    if (st.slam != null) {
      var sp = st.slam;
      armR = sp < 0.4 ? (-2.6 + sp / 0.4 * 0.4) : (-2.2 + (sp - 0.4) / 0.6 * 2.7);
      elbowR = -0.25;
      P.torso.rotation.x = -0.25 + sp * 0.55;
      armL = -1.6 + sp * 1.6;
    }
    P.armL.rotation.x = armL; P.armL.rotation.z = flying ? 0.18 : -0.06;
    P.armR.rotation.x = armR; P.armR.rotation.z = flying ? -0.15 : 0.05;
    P.elbowL.rotation.x = elbowL; P.elbowR.rotation.x = elbowR;
    P.head.rotation.y = headRY; P.head.rotation.x = headRX;
    P.shieldL.rotation.x = st.guard ? 0.2 : 0;

    /* 버니어 화염 */
    var flameOn = flying || !!st.boost;
    for (var i = 0; i < P.flames.length; i++) {
      var f = P.flames[i];
      f.visible = flameOn;
      if (flameOn) {
        var isCore = f.userData.core != null;
        var s = (isCore ? 0.85 : 0.9) + Math.sin(t * 34 + i * 1.9) * 0.16;
        var w = 1 + (st.boost ? 0.45 : 0);
        f.scale.set(w, s * (flying ? 1.75 : 0.8), w);
        f.material.opacity = isCore ? 0.7 : (0.72 + (st.boost ? 0.22 : 0.08));
      }
    }
    if (P.exhaust) {
      P.exhaust.visible = flameOn;
      if (flameOn) {
        var es = (flying ? 1.55 : 1.1) + Math.sin(t * 30) * 0.2 + (st.boost ? 0.5 : 0);
        P.exhaust.scale.set(es, es, 1);
        P.exhaust.material.opacity = flying ? 0.42 : 0.35;
      }
    }
    if (P.blade) P.blade.visible = !!st.blade;
    if (P.funnels && P.funnels.length) {
      for (var k = 0; k < P.funnels.length; k++) {
        var fn = P.funnels[k];
        if (fn.userData.base) {
          fn.position.x = fn.userData.base.x + Math.sin(t * 1.8 + k) * 0.06;
          fn.position.y = fn.userData.base.y + Math.sin(t * 2.4 + k * 1.3) * 0.08;
          fn.rotation.y = Math.sin(t * 1.2 + k) * 0.25;
        }
      }
    }
  };

  /* 메카 폐기 (지오메트리는 공유 캐시라 재질만 해제) */
  SL.disposeMech = function (mech) {
    if (!mech) return;
    if (mech.parent) mech.parent.remove(mech);
    mech.traverse(function (o) {
      if (o.isMesh) {
        if (o.material && o.material.userData && o.material.userData.owned) o.material.dispose();
      }
    });
  };
})();
