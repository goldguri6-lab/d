/* =========================================================================
   MONACO F1 — track spline, procedural circuit, tunnel, harbor, city
   ========================================================================= */
(function () {
  const T = THREE;
  const MF = (window.MF = window.MF || {});
  const Y_AXIS = new T.Vector3(0, 1, 0);
  const ROAD_HALF = 7.2;
  const RAIL_LAT = 8.25;
  const SEA_Z = 104;

  function rng(seed) { let s = (seed >>> 0) || 1; return function () { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return (s % 1000003) / 1000003; }; }

  /* ---------- geometry merge helper (position / normal / uv only) -------- */
  MF.mergeParts = function (parts) {
    const list = []; let total = 0;
    for (const p of parts) {
      let g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone();
      if (p.matrix) g.applyMatrix4(p.matrix);
      if (!g.attributes.normal) g.computeVertexNormals();
      list.push(g); total += g.attributes.position.count;
    }
    const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), uv = new Float32Array(total * 2);
    let o = 0;
    for (const g of list) {
      pos.set(g.attributes.position.array, o * 3);
      nor.set(g.attributes.normal.array, o * 3);
      if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2);
      o += g.attributes.position.count; g.dispose();
    }
    const out = new T.BufferGeometry();
    out.setAttribute('position', new T.BufferAttribute(pos, 3));
    out.setAttribute('normal', new T.BufferAttribute(nor, 3));
    out.setAttribute('uv', new T.BufferAttribute(uv, 2));
    return out;
  };
  function mat4(px, py, pz, rx, ry, rz, sx, sy, sz) {
    const m = new T.Matrix4();
    const q = new T.Quaternion().setFromEuler(new T.Euler(rx || 0, ry || 0, rz || 0, 'YXZ'));
    m.compose(new T.Vector3(px || 0, py || 0, pz || 0), q, new T.Vector3(sx === undefined ? 1 : sx, sy === undefined ? 1 : sy, sz === undefined ? 1 : sz));
    return m;
  }
  MF.mat4 = mat4;

  /* ====================================================================== */
  /*  TRACK DATA                                                            */
  /* ====================================================================== */
  const CP0 = [
    [-140, 0], [-70, 0], [0, 0], [70, 0], [140, 0],
    [182, -10], [212, -42], [216, -90], [205, -140],
    [190, -178], [210, -203], [236, -195], [247, -165],
    [251, -120], [250, -75], [247, -30], [238, 5],
    [218, 35], [190, 54], [162, 60], [136, 44], [106, 50], [77, 64],
    [40, 71], [6, 58], [-30, 70], [-66, 67], [-102, 72],
    [-140, 66], [-171, 48], [-181, 22], [-167, 4]
  ];
  const SCALE = 1.3;

  MF.buildTrack = function () {
    const cps = CP0.map(p => new T.Vector3(p[0] * SCALE, 0, p[1] * SCALE));
    const curve = new T.CatmullRomCurve3(cps, true, 'centripetal', 0.5);
    const L = curve.getLength();
    const N = Math.round(L);
    const pts = curve.getSpacedPoints(N);
    const px = new Float32Array(N), pz = new Float32Array(N), tx = new Float32Array(N), tz = new Float32Array(N);
    const lx = new Float32Array(N), lz = new Float32Array(N), curv = new Float32Array(N);
    for (let i = 0; i < N; i++) { px[i] = pts[i].x; pz[i] = pts[i].z; }
    for (let i = 0; i < N; i++) {
      const a = (i - 1 + N) % N, b = (i + 1) % N;
      let dx = px[b] - px[a], dz = pz[b] - pz[a];
      const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      tx[i] = dx; tz[i] = dz; lx[i] = dz; lz[i] = -dx;
    }
    // signed curvature — seam-safe: heading difference between neighbours wrapped per pair.
    // (Accumulating an unwrapped heading over a closed circuit adds a full 2π at the seam,
    //  which used to create a phantom 1 m-radius corner at the start line.)
    const yawA = new Float32Array(N);
    for (let i = 0; i < N; i++) yawA[i] = Math.atan2(tx[i], tz[i]);
    for (let i = 0; i < N; i++) {
      const a = (i - 1 + N) % N, b = (i + 1) % N;
      let d = yawA[b] - yawA[a];
      while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
      curv[i] = d / 2; // rad per meter (signed)
    }
    // smooth curvature slightly
    const curvS = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      let s = 0; for (let k = -3; k <= 3; k++) s += curv[(i + k + N) % N]; curvS[i] = s / 7;
    }
    function nearestIdx(x, z) {
      let best = 0, bd = 1e18;
      for (let i = 0; i < N; i += 1) { const dx = px[i] - x, dz = pz[i] - z, d = dx * dx + dz * dz; if (d < bd) { bd = d; best = i; } }
      return best;
    }
    const startDist = nearestIdx(0, 0);
    const tunStart = nearestIdx(251 * SCALE, -120 * SCALE);
    const tunEnd = nearestIdx(238 * SCALE, 5 * SCALE);
    const hairpinDist = nearestIdx(210 * SCALE, -203 * SCALE);
    const chicaneDist = nearestIdx(162 * SCALE, 60 * SCALE);
    const harborStart = tunEnd;
    const harborEnd = nearestIdx(40 * SCALE, 71 * SCALE);
    const TK = {
      L, N, PX: px, PZ: pz, TX: tx, TZ: tz, LX: lx, LZ: lz, CURV: curvS,
      ROAD_HALF, RAIL_LAT, SEA_Z, startDist, tunStart, tunEnd, hairpinDist, chicaneDist,
      harborStart, harborEnd,
      sections: [
        { name: 'STRAIGHT', a: 0, b: 364, ko: '스타트 직선' },
        { name: 'CASINO', a: 364, b: 640, ko: '카지노 스위프' },
        { name: 'HAIRPIN', a: 640, b: 820, ko: '헤어핀' },
        { name: 'TUNNEL', a: tunStart, b: tunEnd, ko: '터널' },
        { name: 'HARBOR', a: harborStart, b: 1240, ko: '하버 시케인' },
        { name: 'PISCINE', a: 1240, b: 1500, ko: '수영장 구간' },
        { name: 'RASCASSE', a: 1500, b: L, ko: '라스카스' }
      ],
      wrap(d) { d %= L; return d < 0 ? d + L : d; },
      sample(d) {
        d %= L; if (d < 0) d += L;
        const i0 = Math.floor(d), f = d - i0, i1 = (i0 + 1) % N;
        const out = {};
        out.x = px[i0] + (px[i1] - px[i0]) * f;
        out.z = pz[i0] + (pz[i1] - pz[i0]) * f;
        let sx = tx[i0] + (tx[i1] - tx[i0]) * f, sz = tz[i0] + (tz[i1] - tz[i0]) * f;
        const sl = Math.hypot(sx, sz) || 1; sx /= sl; sz /= sl;
        out.tx = sx; out.tz = sz; out.lx = sz; out.lz = -sx;
        out.curv = curvS[i0] + (curvS[i1] - curvS[i0]) * f;
        out.yaw = Math.atan2(sx, sz);
        return out;
      },
      curvAt(d) { d %= L; if (d < 0) d += L; const i0 = Math.floor(d), f = d - i0; return curvS[i0] * (1 - f) + curvS[(i0 + 1) % N] * f; },
      inTunnel(d) { d = this.wrap(d); const a = this.tunStart, b = this.tunEnd; return d >= a && d <= b; },
      inTunnelMeters(d) { d = this.wrap(d); const a = this.tunStart, b = this.tunEnd; return d >= a && d <= b; },
      isSeaSide(d, side) { // side +1 = left of travel
        d = this.wrap(d);
        // along harbor (harborStart .. ~1560) travelling -X-ish, left side faces the sea (+Z)
        if (d > this.harborStart && d < 1560) return side > 0;
        return false;
      }
    };
    // sample point near sea check
    TK.grid = [];
    for (let i = 0; i < 6; i++) {
      const back = 7 + i * 6.2;
      const lat = (i % 2 === 0) ? -2.35 : 2.35;
      TK.grid.push({ dist: startDist - back, lat });
    }
    return TK;
  };

  /* ====================================================================== */
  /*  RIBBON GEOMETRY                                                       */
  /* ====================================================================== */
  function ribbon(TK, iStart, iEnd, profile, vScale, opts) {
    opts = opts || {};
    const N = TK.N;
    const closed = !!opts.closed;
    const rows = closed ? N + 1 : (iEnd - iStart + 1);
    const P = profile.length;
    const pos = new Float32Array(rows * P * 3), uv = new Float32Array(rows * P * 2);
    for (let r = 0; r < rows; r++) {
      let idx = iStart + r;
      if (closed) idx = ((iStart + r) % N + N) % N; else idx = ((idx % N) + N) % N;
      const baseX = TK.PX[idx], baseZ = TK.PZ[idx], lx = TK.LX[idx], lz = TK.LZ[idx];
      for (let k = 0; k < P; k++) {
        const p = profile[k];
        const vi = (r * P + k);
        pos[vi * 3] = baseX + lx * p.lat;
        pos[vi * 3 + 1] = p.y;
        pos[vi * 3 + 2] = baseZ + lz * p.lat;
        uv[vi * 2] = p.u !== undefined ? p.u : k / (P - 1);
        uv[vi * 2 + 1] = (iStart + r) / vScale;
      }
    }
    const idxArr = [];
    for (let r = 0; r < rows - 1; r++) {
      for (let k = 0; k < P - 1; k++) {
        const a = r * P + k, b = a + 1, c = a + P, d = c + 1;
        if (opts.flip) idxArr.push(a, b, c, b, d, c); else idxArr.push(a, c, b, b, c, d);
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3));
    g.setAttribute('uv', new T.BufferAttribute(uv, 2));
    g.setIndex(idxArr);
    g.computeVertexNormals();
    return g;
  }

  /* ====================================================================== */
  /*  WORLD BUILDER                                                         */
  /* ====================================================================== */
  MF.buildWorld = function (scene, TK) {
    const TEX = MF.TEX;
    const reg = MF.matReg = [];       // {mesh, fx, raw}
    const fxOnly = MF.fxOnly = [];    // visible only with FX ON
    const R = MF.world = { yachts: [], lampHeads: [], tunnelStripsMat: null };

    const r = rng(20270101);

    /* ------------------------- ROAD ---------------------------------- */
    const roadProfile = [{ lat: -ROAD_HALF, y: 0, u: 0 }, { lat: 0, y: 0.02, u: 0.5 }, { lat: ROAD_HALF, y: 0, u: 1 }];
    const roadGeo = ribbon(TK, 0, 0, roadProfile, 4.0, { closed: true });
    // overwrite uv.x = u across (0..1)
    {
      const uv = roadGeo.attributes.uv; const P = roadProfile.length;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, roadProfile[i % P].u, uv.getY(i));
    }
    const rm = MF.createRoadMaterials(TK, roadGeo);
    R.roadMatWet = rm.wet; R.roadMatRaw = rm.raw;
    const roadMesh = new T.Mesh(roadGeo, rm.wet);
    roadMesh.renderOrder = 1;
    scene.add(roadMesh);
    R.roadMesh = roadMesh;
    reg.push({ mesh: roadMesh, fx: rm.wet, raw: rm.raw });

    /* ------------------------- CURBS --------------------------------- */
    const curbMatFx = new T.MeshStandardMaterial({ map: TEX.curb, roughness: 0.42, metalness: 0.0, side: T.DoubleSide });
    const curbMatRaw = new T.MeshLambertMaterial({ color: 0xd23a3a, side: T.DoubleSide });
    for (const s of [1, -1]) {
      const prof = [{ lat: s * ROAD_HALF, y: 0.012, u: 0 }, { lat: s * (ROAD_HALF + 0.62), y: 0.075, u: 1 }];
      const g = ribbon(TK, 0, 0, prof, 2.6, { closed: true, flip: s < 0 });
      const m = new T.Mesh(g, curbMatFx); m.layers.enable(1); m.receiveShadow = true;
      scene.add(m); reg.push({ mesh: m, fx: curbMatFx, raw: curbMatRaw });
    }

    /* ------------------------- ARMCO RAILS --------------------------- */
    const railMatFx = new T.MeshStandardMaterial({ map: TEX.rail, roughness: 0.34, metalness: 0.72, side: T.DoubleSide });
    const railMatRaw = new T.MeshLambertMaterial({ color: 0x9aa1ab, side: T.DoubleSide });
    for (const s of [1, -1]) {
      const prof = [{ lat: s * RAIL_LAT, y: 1.02, u: 0 }, { lat: s * RAIL_LAT, y: 0.42, u: 1 }];
      const g = ribbon(TK, 0, 0, prof, 2.4, { closed: true, flip: s < 0 });
      const m = new T.Mesh(g, railMatFx); m.layers.enable(1); scene.add(m);
      reg.push({ mesh: m, fx: railMatFx, raw: railMatRaw });
    }
    // rail posts (instanced)
    {
      const g = new T.BoxGeometry(0.13, 0.78, 0.13);
      const mfx = new T.MeshStandardMaterial({ color: 0x5d646d, roughness: 0.5, metalness: 0.6 });
      const mraw = new T.MeshLambertMaterial({ color: 0x777d85 });
      const step = 4, count = Math.floor(TK.N / step) * 2;
      const im = new T.InstancedMesh(g, mfx, count); im.frustumCulled = false; im.layers.enable(1);
      let c = 0; const dm = new T.Object3D();
      for (let d = 0; d < TK.N; d += step) {
        const s = TK.sample(d);
        for (const sd of [1, -1]) {
          dm.position.set(s.x + s.lx * sd * (RAIL_LAT + 0.14), 0.42, s.z + s.lz * sd * (RAIL_LAT + 0.14));
          dm.rotation.set(0, s.yaw, 0); dm.scale.set(1, 1, 1); dm.updateMatrix();
          im.setMatrixAt(c++, dm.matrix);
        }
      }
      im.count = c; im.instanceMatrix.needsUpdate = true; scene.add(im); reg.push({ mesh: im, fx: mfx, raw: mraw });
    }
    // catch fences on fast sections
    {
      const fenceMatFx = new T.MeshStandardMaterial({ map: TEX.fence, alphaTest: 0.35, transparent: false, side: T.DoubleSide, roughness: 0.5, metalness: 0.5, color: 0xcfd8e2 });
      const fenceMatRaw = new T.MeshLambertMaterial({ color: 0x9aa4b0, side: T.DoubleSide });
      const ranges = [[368, 632], [1030, 1240], [1250, 1495]];
      for (const [a, b] of ranges) {
        for (const s of [1, -1]) {
          // the harbour waterfront (sea side) keeps a low barrier only — no tall catch fence so yachts & sun stay visible
          if (s === 1 && a >= 1000 && a < 1560) continue;
          const prof = [{ lat: s * (RAIL_LAT + 0.05), y: 3.5, u: 0 }, { lat: s * (RAIL_LAT + 0.05), y: 1.04, u: 1 }];
          const g = ribbon(TK, a, b, prof, 3.4, { flip: s < 0 });
          // scale uv.x for mesh density
          const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 5.2);
          const m = new T.Mesh(g, fenceMatFx); m.layers.enable(1); scene.add(m);
          reg.push({ mesh: m, fx: fenceMatFx, raw: fenceMatRaw });
        }
      }
    }

    /* ------------------------- AD BOARDS ----------------------------- */
    {
      const N = TK.N; const posA = [], uvA = [], norA = [], idxA = [];
      let vi = 0; let lastBoard = -100;
      for (let d = 26; d < TK.L - 10; d += 30) {
        if (TK.inTunnel(d - 4) || TK.inTunnel(d + 4)) continue;
        for (const s of [1, -1]) {
          if (r() < 0.18) continue;
          const sm = TK.sample(d);
          const cx = sm.x + sm.lx * s * (RAIL_LAT + 0.22), cz = sm.z + sm.lz * s * (RAIL_LAT + 0.22);
          const yC = 0.9, hw = 2.1, hh = 0.48;
          const ax = sm.tx * hw, az = sm.tz * hw;
          const p1 = [cx - ax, yC - hh, cz - az], p2 = [cx + ax, yC - hh, cz + az], p3 = [cx + ax, yC + hh, cz + az], p4 = [cx - ax, yC + hh, cz - az];
          const ad = Math.floor(r() * TEX.adsCount);
          const u0 = ad / TEX.adsCount, u1 = (ad + 1) / TEX.adsCount;
          const nx = sm.lx * s, nz = sm.lz * s;
          posA.push(...p1, ...p2, ...p3, ...p4);
          for (let k = 0; k < 4; k++) norA.push(nx, 0, nz);
          uvA.push(u0, 0, u1, 0, u1, 1, u0, 1);
          idxA.push(vi, vi + 1, vi + 2, vi, vi + 2, vi + 3); vi += 4;
          lastBoard = d;
        }
      }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(posA, 3));
      g.setAttribute('normal', new T.Float32BufferAttribute(norA, 3));
      g.setAttribute('uv', new T.Float32BufferAttribute(uvA, 2));
      g.setIndex(idxA);
      const fx = new T.MeshStandardMaterial({ map: TEX.ads, side: T.DoubleSide, roughness: 0.5, metalness: 0.0, emissive: 0xffffff, emissiveMap: TEX.ads, emissiveIntensity: 0.28 });
      const raw = new T.MeshLambertMaterial({ color: 0xa8adb6, side: T.DoubleSide });
      const m = new T.Mesh(g, fx); m.layers.enable(1); scene.add(m); reg.push({ mesh: m, fx, raw });
    }

    /* ------------------------- START LINE + GRID --------------------- */
    {
      const g = new T.PlaneGeometry(1.3, ROAD_HALF * 2); g.rotateX(-Math.PI / 2);
      { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * 10); }
      const fx = new T.MeshStandardMaterial({ map: TEX.checker, roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      const raw = new T.MeshLambertMaterial({ color: 0xdddddd, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      const m = new T.Mesh(g, fx); m.position.set(0, 0.045, 0); scene.add(m); reg.push({ mesh: m, fx, raw });
      // grid slot bars
      const barG = new T.PlaneGeometry(2.4, 0.16); barG.rotateX(-Math.PI / 2);
      const bfx = new T.MeshStandardMaterial({ color: 0xe8e8e8, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      const braw = new T.MeshLambertMaterial({ color: 0xe8e8e8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      const bars = [];
      for (const gsl of TK.grid) {
        const sm = TK.sample(gsl.dist + 3.0);
        const bg = new T.Mesh(barG, bfx);
        bg.position.set(sm.x + sm.lx * gsl.lat, 0.045, sm.z + sm.lz * gsl.lat);
        bg.rotation.y = sm.yaw;
        scene.add(bg); reg.push({ mesh: bg, fx: bfx, raw: braw });
      }
    }

    /* ------------------------- STREETLIGHTS -------------------------- */
    {
      const poleParts = [], headParts = [], glowPos = [];
      const poleGeo = new T.CylinderGeometry(0.06, 0.09, 7.4, 6);
      const armGeo = new T.BoxGeometry(0.08, 0.08, 1.9);
      const headGeo = new T.BoxGeometry(0.42, 0.11, 0.8);
      for (let d = 22; d < TK.L; d += 30) {
        if (TK.inTunnel(d - 6) || TK.inTunnel(d + 6)) continue;
        const s = TK.sample(d);
        const side = (Math.floor(d / 30) % 2 === 0) ? 1 : -1;
        // skip if on sea side at harbor? still fine on promenade
        const latP = side * (RAIL_LAT + 2.2);
        const bx = s.x + s.lx * latP, bz = s.z + s.lz * latP;
        const baseM = mat4(bx, 3.7, bz, 0, s.yaw, 0, 1, 1, 1);
        poleParts.push({ geo: poleGeo, matrix: baseM });
        // arm reaching toward road (local -Z is toward road if side +1? local +Z = tangent). left vector is local +X? we use yaw so local +Z=tangent, local +X = ? rotate +X by yaw: (cos yaw, 0, -sin yaw) = (tz? ...) tangent (tx,tz)=(sin yaw, cos yaw). +X rotated = (cos yaw, 0, -sin yaw) = (tz, 0, -tx) = left. So local +X = left. Arm toward road = -side along X.
        const armM = mat4(bx, 7.25, bz, 0, s.yaw, 0, 1, 1, 1).multiply(mat4(-side * 1.0, 0, 0, 0, 0, 0, 1, 1, 1));
        poleParts.push({ geo: armGeo, matrix: armM });
        const headM = mat4(bx, 7.24, bz, 0, s.yaw, 0, 1, 1, 1).multiply(mat4(-side * 2.0, -0.02, 0, 0, 0, 0, 1, 1, 1));
        headParts.push({ geo: headGeo, matrix: headM });
        const hx = bx + s.lx * (-side * 2.0), hz = bz + s.lz * (-side * 2.0);
        glowPos.push(hx, 7.12, hz);
      }
      const poleMatFx = new T.MeshStandardMaterial({ color: 0x2a2f36, roughness: 0.5, metalness: 0.7 });
      const poleMatRaw = new T.MeshLambertMaterial({ color: 0x555b63 });
      const pm = new T.Mesh(MF.mergeParts(poleParts), poleMatFx); pm.layers.enable(1); scene.add(pm); reg.push({ mesh: pm, fx: poleMatFx, raw: poleMatRaw });
      const headMatFx = new T.MeshBasicMaterial({ color: new T.Color(4.5, 2.6, 1.2) });
      const headMatRaw = new T.MeshBasicMaterial({ color: 0xffe0a8 });
      const hm = new T.Mesh(MF.mergeParts(headParts), headMatFx); hm.layers.enable(1); scene.add(hm); reg.push({ mesh: hm, fx: headMatFx, raw: headMatRaw });
      // glow sprites (additive)
      const gg = new T.BufferGeometry(); gg.setAttribute('position', new T.Float32BufferAttribute(glowPos, 3));
      const gp = new T.Points(gg, new T.PointsMaterial({ map: TEX.glow, size: 3.4, sizeAttenuation: true, transparent: true, opacity: 0.45, depthWrite: false, blending: T.AdditiveBlending, color: 0xffb060 }));
      gp.frustumCulled = false; scene.add(gp); fxOnly.push(gp);
    }

    /* ------------------------- TUNNEL --------------------------------- */
    {
      const a = TK.tunStart, b = TK.tunEnd;
      const P = [];
      P.push({ lat: -8.25, y: 0, u: 0 }, { lat: -8.25, y: 2.0, u: 0.12 }, { lat: -8.25, y: 3.7, u: 0.2 });
      const ARCH = 11;
      for (let k = 0; k <= ARCH; k++) {
        const ang = Math.PI - (k / ARCH) * Math.PI;
        P.push({ lat: Math.cos(ang) * 8.25, y: 3.7 + Math.sin(ang) * 3.1, u: 0.2 + (k / ARCH) * 0.6 });
      }
      P.push({ lat: 8.25, y: 3.7, u: 0.8 }, { lat: 8.25, y: 2.0, u: 0.88 }, { lat: 8.25, y: 0, u: 1 });
      const tg = ribbon(TK, a, b, P, 5.5, { flip: false });
      // uv.u spans profile 0..1 already, v along dist; make texture tile reasonable
      { const uv = tg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * 1.0); }
      const tunFx = new T.MeshStandardMaterial({ map: TEX.tunnel, color: 0x9a938a, roughness: 0.62, metalness: 0.05, side: T.DoubleSide, emissive: 0x2a1c10, emissiveIntensity: 0.5 });
      const tunRaw = new T.MeshLambertMaterial({ color: 0x777b82, side: T.DoubleSide });
      const tm = new T.Mesh(tg, tunFx); tm.layers.enable(1); scene.add(tm); reg.push({ mesh: tm, fx: tunFx, raw: tunRaw });

      // ceiling sodium / LED strips
      const stripGeo = new T.BoxGeometry(0.62, 0.1, 3.2);
      const sideStripGeo = new T.BoxGeometry(0.07, 0.16, 2.4);
      const centerParts = [], sideParts = [];
      for (let d = a + 5; d < b - 3; d += 6.5) {
        const s = TK.sample(d);
        centerParts.push({ geo: stripGeo, matrix: mat4(s.x, 6.72, s.z, 0, s.yaw, 0, 1, 1, 1) });
        if (Math.round((d - a) / 6.5) % 2 === 0) {
          for (const sd of [1, -1]) {
            const lat = sd * 8.1;
            sideParts.push({ geo: sideStripGeo, matrix: mat4(s.x + s.lx * lat, 3.25, s.z + s.lz * lat, 0, s.yaw, 0, 1, 1, 1) });
          }
        }
      }
      const stripMatFx = new T.MeshBasicMaterial({ color: new T.Color(3.3, 1.75, 0.72) });
      const stripMatRaw = new T.MeshBasicMaterial({ color: 0xffc070 });
      const sm1 = new T.Mesh(MF.mergeParts(centerParts), stripMatFx); sm1.layers.enable(1); scene.add(sm1); reg.push({ mesh: sm1, fx: stripMatFx, raw: stripMatRaw });
      const sideMatFx = new T.MeshBasicMaterial({ color: new T.Color(3.4, 3.1, 2.5) });
      const sideMatRaw = new T.MeshBasicMaterial({ color: 0xffe8c4 });
      const sm2 = new T.Mesh(MF.mergeParts(sideParts), sideMatFx); sm2.layers.enable(1); scene.add(sm2); reg.push({ mesh: sm2, fx: sideMatFx, raw: sideMatRaw });
      R.tunnelStripsMat = stripMatFx;

      // portal buildings (frame over the entrance & exit)
      const portalFx = new T.MeshStandardMaterial({ map: TEX.tunnel, color: 0xa8a199, roughness: 0.8, side: T.DoubleSide });
      const portalRaw = new T.MeshLambertMaterial({ color: 0x8e8e8e });
      for (const pd of [a, b]) {
        const s = TK.sample(pd);
        const parts = [];
        for (const sd of [1, -1]) parts.push({ geo: new T.BoxGeometry(2.6, 8.6, 3.2), matrix: mat4(s.x + s.lx * sd * 9.55, 4.3, s.z + s.lz * sd * 9.55, 0, s.yaw, 0, 1, 1, 1) });
        parts.push({ geo: new T.BoxGeometry(21.7, 3.0, 3.2), matrix: mat4(s.x, 8.5, s.z, 0, s.yaw, 0, 1, 1, 1) });
        const m = new T.Mesh(MF.mergeParts(parts), portalFx); m.layers.enable(1); scene.add(m); reg.push({ mesh: m, fx: portalFx, raw: portalRaw });
      }
    }

    /* ------------------------- BRAKE BOARDS --------------------------- */
    {
      const mkBoardMat = (tex) => ({ fx: new T.MeshStandardMaterial({ map: tex, roughness: 0.4, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.35, side: T.DoubleSide }), raw: new T.MeshLambertMaterial({ color: 0x2a5fd0, side: T.DoubleSide }) });
      const g = new T.PlaneGeometry(1.25, 1.25);
      const postG = new T.BoxGeometry(0.08, 1.9, 0.08);
      const postFx = new T.MeshStandardMaterial({ color: 0x3b4149, metalness: 0.6, roughness: 0.5 });
      const postRaw = new T.MeshLambertMaterial({ color: 0x555555 });
      const zones = [
        { end: TK.hairpinDist - 18, side: 1 },   // hairpin boards (outside = left)
        { end: TK.chicaneDist - 20, side: -1 },  // harbor chicane
        { end: TK.tunStart - 6, side: 1 }        // tunnel entry
      ];
      const labels = ['150', '100', '50'];
      for (const z of zones) {
        for (let k = 0; k < 3; k++) {
          const d = z.end - (2 - k) * 34;
          const s = TK.sample(d);
          const lat = z.side * (RAIL_LAT + 1.0);
          const m = mkBoardMat(TEX.boards[labels[k]]);
          const b = new T.Mesh(g, m.fx);
          b.position.set(s.x + s.lx * lat, 1.9, s.z + s.lz * lat);
          b.rotation.y = Math.atan2(-s.lx * z.side, -s.lz * z.side) + Math.PI; // face oncoming traffic
          b.rotation.y = s.yaw + Math.PI; // face back along the track
          scene.add(b); reg.push({ mesh: b, fx: m.fx, raw: m.raw });
          const p = new T.Mesh(postG, postFx); p.position.set(b.position.x, 0.95, b.position.z); scene.add(p); reg.push({ mesh: p, fx: postFx, raw: postRaw });
        }
      }
    }

    /* ------------------------- CITY BUILDINGS ------------------------- */
    buildCity(scene, TK, reg, r);

    /* ------------------------- GRANDSTAND + PIT + GANTRY -------------- */
    buildStraightComplex(scene, TK, reg, r);

    /* ------------------------- HARBOR: QUAY, WATER, YACHTS, TREES ----- */
    buildHarbor(scene, TK, reg, r, fxOnly);

    /* ------------------------- HILLS BACKDROP ------------------------- */
    {
      const hillMatFx = new T.MeshStandardMaterial({ color: 0x26333a, roughness: 1.0, metalness: 0 });
      const hillMatRaw = new T.MeshLambertMaterial({ color: 0x3d4a54 });
      const parts = [
        { geo: new T.SphereGeometry(1, 24, 12), matrix: mat4(-520, -40, -260, 0, 0.3, 0, 460, 150, 330) },
        { geo: new T.SphereGeometry(1, 24, 12), matrix: mat4(120, -40, -760, 0, 0.9, 0, 820, 190, 420) },
        { geo: new T.SphereGeometry(1, 24, 12), matrix: mat4(760, -40, -320, 0, -0.4, 0, 430, 150, 420) },
        { geo: new T.SphereGeometry(1, 24, 12), matrix: mat4(-760, -40, -720, 0, 0.6, 0, 520, 145, 380) },
        { geo: new T.SphereGeometry(1, 24, 12), matrix: mat4(20, -40, -480, 0, 0.1, 0, 560, 110, 260) }
      ];
      const hm = new T.Mesh(MF.mergeParts(parts), hillMatFx); scene.add(hm); reg.push({ mesh: hm, fx: hillMatFx, raw: hillMatRaw });
    }

    R.reg = reg; R.fxOnly = fxOnly;
    return R;
  };

  /* ====================================================================== */
  /*  CITY                                                                  */
  /* ====================================================================== */
  function buildCity(scene, TK, reg, r) {
    const TEX = MF.TEX, N = TK.N, L = TK.L;
    const coarse = [];
    for (let i = 0; i < N; i += 3) coarse.push(i);
    const tunSamples = [];
    for (let d = TK.tunStart - 8; d < TK.tunEnd + 8; d += 6) { const s = TK.sample(d); tunSamples.push([s.x, s.z]); }

    function distTrack(x, z) {
      let m = 1e18;
      for (let k = 0; k < coarse.length; k++) { const i = coarse[k]; const dx = TK.PX[i] - x, dz = TK.PZ[i] - z; const d = dx * dx + dz * dz; if (d < m) m = d; }
      return Math.sqrt(m);
    }
    function distTunnel(x, z) {
      let m = 1e18;
      for (const t of tunSamples) { const dx = t[0] - x, dz = t[1] - z, d = dx * dx + dz * dz; if (d < m) m = d; }
      return Math.sqrt(m);
    }
    const placed = [];
    const validators = [];

    function footprint(x, z, w, d, rotY) {
      const c = Math.cos(rotY), s = Math.sin(rotY);
      // local (lx, lz) -> world: x' = lx*cos + lz*sin ; z' = -lx*sin + lz*cos  (three Y-rotation)
      const pts = [];
      for (const fx of [-0.5, 0, 0.5]) for (const fz of [-0.5, 0, 0.5]) {
        const lx = fx * w, lz = fz * d;
        pts.push([x + lx * c + lz * s, z - lx * s + lz * c, Math.abs(fx) + Math.abs(fz)]);
      }
      return pts;
    }
    function canPlace(x, z, w, d, rotY, clearance) {
      const pts = footprint(x, z, w, d, rotY);
      const maxR = Math.hypot(w, d) * 0.5;
      for (const p of pts) {
        const margin = p[2] > 0.6 ? maxR * 0.35 : 0;
        if (distTrack(p[0], p[1]) < (clearance || 9.0) + margin) return false;
        if (p[1] > SEA_Z - 7) return false;
        if (distTunnel(p[0], p[1]) < 13.5) return false;
      }
      for (const q of placed) {
        const dx = q.x - x, dz = q.z - z;
        if (Math.hypot(dx, dz) < q.r + maxR * 0.82 + 1.2) return false;
      }
      return true;
    }
    function place(x, z, w, d, floors, rotY, variant, opt) {
      opt = opt || {};
      if (!canPlace(x, z, w, d, rotY, opt.clearance)) return false;
      placed.push({ x, z, r: Math.hypot(w, d) * 0.5 });
      validators.push(addBuilding(x, z, w, d, floors, rotY, variant, opt));
      return true;
    }

    // ---------------- instanced pools ----------------
    function makePool(geo, fx, raw, max, name) {
      const im = new T.InstancedMesh(geo, fx, max);
      im.count = 0; im.frustumCulled = false; im.layers.enable(1); im.userData.poolName = name;
      scene.add(im); reg.push({ mesh: im, fx, raw });
      return {
        im, n: 0, max,
        add(m, color) {
          if (this.n >= this.max) return;
          this.im.setMatrixAt(this.n, m);
          if (color) this.im.setColorAt(this.n, color);
          this.n++;
        },
        done() { this.im.count = this.n; this.im.instanceMatrix.needsUpdate = true; if (this.im.instanceColor) this.im.instanceColor.needsUpdate = true; }
      };
    }
    const unitBox = new T.BoxGeometry(1, 1, 1);
    const railGeo = new T.PlaneGeometry(1, 1);
    const coneGeo = new T.ConeGeometry(0.7071, 1, 4); coneGeo.rotateY(Math.PI / 4); coneGeo.translate(0, 0.5, 0);
    const antennaGeo = new T.CylinderGeometry(0.03, 0.02, 1, 5); antennaGeo.translate(0, 0.5, 0);
    const plantGeo = new T.IcosahedronGeometry(0.55, 1);

    const matStuccoFx = new T.MeshStandardMaterial({ color: 0xe8decd, roughness: 0.9 });
    const matStuccoRaw = new T.MeshLambertMaterial({ color: 0xd7cec0 });
    const matRailFx = new T.MeshStandardMaterial({ map: TEX.railing, alphaTest: 0.45, side: T.DoubleSide, roughness: 0.5, metalness: 0.55, color: 0xffffff });
    const matRailRaw = new T.MeshLambertMaterial({ color: 0x30343a, side: T.DoubleSide });
    const matAwnFx = new T.MeshStandardMaterial({ map: TEX.awning, roughness: 0.8, side: T.DoubleSide, color: 0xffffff });
    const matAwnRaw = new T.MeshLambertMaterial({ color: 0xcdd0d6, side: T.DoubleSide });
    const matRoofFx = new T.MeshStandardMaterial({ map: TEX.roof, roughness: 0.88, color: 0xffffff });
    const matRoofRaw = new T.MeshLambertMaterial({ color: 0xb0562e });
    const matAntFx = new T.MeshStandardMaterial({ color: 0x4a4f57, metalness: 0.7, roughness: 0.4 });
    const matAntRaw = new T.MeshLambertMaterial({ color: 0x555b63 });
    const matPlantFx = new T.MeshStandardMaterial({ color: 0x2f5a33, roughness: 0.95 });
    const matPlantRaw = new T.MeshLambertMaterial({ color: 0x3c6c3c });

    const poolCornice = makePool(unitBox, matStuccoFx, matStuccoRaw, 360, 'cornice');
    const poolSlab = makePool(unitBox, matStuccoFx, matStuccoRaw, 4200, 'slab');
    const poolRail = makePool(railGeo, matRailFx, matRailRaw, 4200, 'rail');
    const poolAwn = makePool(unitBox, matAwnFx, matAwnRaw, 1400, 'awn');
    const poolRoof = makePool(coneGeo, matRoofFx, matRoofRaw, 300, 'roof');
    const poolTop = makePool(unitBox, matStuccoFx, matStuccoRaw, 360, 'top');
    const poolAnt = makePool(antennaGeo, matAntFx, matAntRaw, 240, 'ant');
    const poolPlant = makePool(plantGeo, matPlantFx, matPlantRaw, 1200, 'plant');

    const facadeFx = TEX.facades.map(f => new T.MeshStandardMaterial({
      map: f.map, emissiveMap: f.emissive, emissive: 0xffb258, emissiveIntensity: 0.92,
      roughness: 0.84, metalness: 0.0, color: 0xffffff
    }));
    const facadeRaw = TEX.facades.map(f => new T.MeshLambertMaterial({ color: f.raw }));
    const awnColors = [0xc83a2e, 0x2f6f8a, 0x3d7a4e, 0xd9a02a, 0xb8b2a6, 0x8a4a68];

    function addBuilding(x, z, w, d, floors, rotY, variant, opt) {
      const h = floors * 3.1;
      const geo = new T.BoxGeometry(w, h, d);
      // per-face UV scaling so windows stay 3m x 3.1m
      const uv = geo.attributes.uv, nor = geo.attributes.normal;
      for (let i = 0; i < uv.count; i++) {
        const nx = Math.abs(nor.getX(i)), ny = Math.abs(nor.getY(i)), nz = Math.abs(nor.getZ(i));
        if (ny > 0.5) { uv.setXY(i, uv.getX(i) * 0.2, uv.getY(i) * 0.2); }
        else if (nz > 0.5) { uv.setXY(i, uv.getX(i) * (w / 12), uv.getY(i) * (h / 12.4)); }
        else { uv.setXY(i, uv.getX(i) * (d / 12), uv.getY(i) * (h / 12.4)); }
      }
      const mesh = new T.Mesh(geo, facadeFx[variant]);
      mesh.position.set(x, h / 2, z); mesh.rotation.y = rotY; mesh.layers.enable(1);
      mesh.receiveShadow = false;
      scene.add(mesh); reg.push({ mesh, fx: facadeFx[variant], raw: facadeRaw[variant] });

      const mB = new T.Matrix4().compose(new T.Vector3(x, 0, z), new T.Quaternion().setFromAxisAngle(Y_AXIS, rotY), new T.Vector3(1, 1, 1));
      function loc(lx, ly, lz, rx, ry, rz, sx, sy, sz) { return mB.clone().multiply(mat4(lx, ly, lz, rx, ry, rz, sx, sy, sz)); }

      // cornice
      poolCornice.add(loc(0, h + 0.22, 0, 0, 0, 0, w + 0.7, 0.46, d + 0.7));
      // roof
      let roofed = false;
      if (h < 30 && r() < 0.42) {
        const rh = 1.6 + r() * 1.4;
        poolRoof.add(loc(0, h + 0.45, 0, 0, 0, 0, w + 0.5, rh, d + 0.5));
        roofed = true;
      } else if (r() < 0.5) {
        const tw = w * (0.28 + r() * 0.16), td = d * (0.3 + r() * 0.16), th = 2.2 + r() * 1.0;
        const ox = (r() - 0.5) * (w - tw) * 0.7, oz = (r() - 0.5) * (d - td) * 0.7;
        poolTop.add(loc(ox, h + 0.45 + th / 2, oz, 0, 0, 0, tw, th, td));
        // plants & terrace bits
        if (r() < 0.6) {
          for (let k = 0; k < 2 + Math.floor(r() * 3); k++) {
            const px = (r() - 0.5) * (w - 1.6), pz = (r() - 0.5) * (d - 1.6);
            const s = 0.8 + r() * 1.1;
            poolPlant.add(loc(px, h + 0.45 + 0.45 * s, pz, 0, 0, 0, s, s * 0.8, s));
          }
        }
      } else {
        for (let k = 0; k < 1 + Math.floor(r() * 3); k++) {
          const px = (r() - 0.5) * (w - 1.6), pz = (r() - 0.5) * (d - 1.6), s = 0.8 + r() * 1.0;
          poolPlant.add(loc(px, h + 0.45 + 0.4 * s, pz, 0, 0, 0, s, s * 0.8, s));
        }
      }
      if (r() < 0.3) {
        const ah = 2.6 + r() * 2.4;
        poolAnt.add(loc((r() - 0.5) * (w - 1), h + 0.45, (r() - 0.5) * (d - 1), 0, 0, 0, 1, ah, 1));
      }

      // front face details: balconies, railings, awnings
      const cols = Math.round(w / 3);
      const frontZ = d / 2;
      for (let f = 1; f < floors; f++) {
        for (let cIdx = 0; cIdx < cols; cIdx++) {
          const wx = (cIdx + 0.5) * 3 - w / 2;
          const roll = r();
          if (roll < 0.4) {
            // balcony
            const bw = 2.05 + r() * 0.35;
            poolSlab.add(loc(wx, f * 3.1 + 0.14, frontZ + 0.46, 0, 0, 0, bw, 0.13, 0.92));
            poolRail.add(loc(wx, f * 3.1 + 0.66, frontZ + 0.90, 0, 0, 0, bw, 0.95, 1));
            // side rails
            poolRail.add(loc(wx - bw / 2, f * 3.1 + 0.66, frontZ + 0.46, 0, Math.PI / 2, 0, 0.9, 0.95, 1));
            poolRail.add(loc(wx + bw / 2, f * 3.1 + 0.66, frontZ + 0.46, 0, Math.PI / 2, 0, 0.9, 0.95, 1));
            if (r() < 0.35) {
              const sc = 0.75 + r() * 0.5;
              poolPlant.add(loc(wx + (r() - 0.5) * 1.2, f * 3.1 + 0.55, frontZ + 0.62, 0, 0, 0, sc, sc * 0.7, sc));
            }
          } else if (roll < 0.62) {
            // canvas awning over the window
            const col = new T.Color(awnColors[Math.floor(r() * awnColors.length)]);
            poolAwn.add(loc(wx, f * 3.1 + 2.62, frontZ + 0.42, 0.62, 0, 0, 2.45, 0.07, 0.95), col);
          }
        }
      }
      return mesh;
    }

    // track-side rows (skip the main straight, handled separately)
    for (let d = 372; d < L - 8; d += 22.5) {
      for (const side of [1, -1]) {
        if (r() < 0.1) continue;
        if (TK.isSeaSide(d, side)) continue;
        const cols = 3 + Math.floor(r() * 4);           // 3..6 -> 9..18m
        const w = cols * 3;
        const dCols = 3 + Math.floor(r() * 2);          // 3..4 -> 9..12m
        const depth = dCols * 3;
        const floors = 4 + Math.floor(r() * 6);         // 4..9
        const sm = TK.sample(d);
        const off = ROAD_HALF + 3.0 + depth / 2 + r() * 1.6;
        const x = sm.x + sm.lx * side * off, z = sm.z + sm.lz * side * off;
        const rotY = Math.atan2(-sm.lx * side, -sm.lz * side);
        const variant = Math.floor(r() * TEX.facades.length);
        place(x, z, w, depth, floors, rotY, variant, { clearance: 9.2 });
      }
    }
    // straight: upper city behind pit (north side) and behind grandstand (south side)
    for (let d = 16; d < 358; d += 25) {
      for (const side of [1, -1]) {
        const cols = 3 + Math.floor(r() * 4), w = cols * 3;
        const depth = 9 + Math.floor(r() * 2) * 3;
        const floors = 5 + Math.floor(r() * 5);
        const sm = TK.sample(d);
        const off = side > 0 ? (ROAD_HALF + 2.4 + 11 + 4.5 + depth / 2) : (ROAD_HALF + 2.4 + 11.5 + 4.5 + depth / 2);
        const x = sm.x + sm.lx * side * off, z = sm.z + sm.lz * side * off;
        const rotY = Math.atan2(-sm.lx * side, -sm.lz * side);
        place(x, z, w, depth, floors, rotY, Math.floor(r() * TEX.facades.length), { clearance: 9.2 });
      }
    }
    // hillside grid (amphitheatre feel)
    for (let gx = -236; gx <= 336; gx += 29) {
      for (let gz = -272; gz <= 96; gz += 29) {
        const x = gx + (r() - 0.5) * 15, z = gz + (r() - 0.5) * 15;
        const inside = (x > -40 && x < 230 && z > -215 && z < 44);
        if (r() > (inside ? 0.80 : 0.34)) continue;
        const cols = 4 + Math.floor(r() * 3), w = cols * 3;      // 12..18
        const depth = 9 + Math.floor(r() * 2) * 3;              // 9..12
        const floors = (inside ? 5 : 4) + Math.floor(r() * 7);  // up to 10 floors
        // face nearest track point
        let bi = 0, bd = 1e18;
        for (const i of coarse) { const dx = TK.PX[i] - x, dz = TK.PZ[i] - z, dd = dx * dx + dz * dz; if (dd < bd) { bd = dd; bi = i; } }
        const fx = TK.PX[bi] - x, fz = TK.PZ[bi] - z; const fl = Math.hypot(fx, fz) || 1;
        const rotY = Math.atan2(fx / fl, fz / fl);
        place(x, z, w, depth, floors, rotY, Math.floor(r() * TEX.facades.length), { clearance: 9.6 });
      }
    }
    poolCornice.done(); poolSlab.done(); poolRail.done(); poolAwn.done(); poolRoof.done(); poolTop.done(); poolAnt.done(); poolPlant.done();
    MF.world.buildingCount = placed.length;
  }

  /* ====================================================================== */
  /*  STRAIGHT COMPLEX: PIT BUILDING, GRANDSTAND, START GANTRY              */
  /* ====================================================================== */
  function buildStraightComplex(scene, TK, reg, r) {
    const TEX = MF.TEX;
    const startD = TK.startDist; // x = 0
    const M = MF.world;

    /* ---- Pit building (north, z negative) ---- */
    {
      const len = 132, h = 9.6, dep = 11;
      const cx = 0, cz = -(ROAD_HALF + 2.4 + dep / 2);
      const geo = new T.BoxGeometry(len, h, dep);
      {
        const uv = geo.attributes.uv, nor = geo.attributes.normal;
        for (let i = 0; i < uv.count; i++) {
          if (Math.abs(nor.getY(i)) > 0.5) { uv.setXY(i, uv.getX(i) * 0.2, uv.getY(i) * 0.2); continue; }
          const along = Math.abs(nor.getZ(i)) > 0.5 ? len : dep;
          uv.setXY(i, uv.getX(i) * (along / 48), uv.getY(i) * (h / 7));
        }
      }
      const fx = new T.MeshStandardMaterial({ map: TEX.pit, roughness: 0.7, metalness: 0.1, emissive: 0xffffff, emissiveMap: TEX.pit, emissiveIntensity: 0.42 });
      const raw = new T.MeshLambertMaterial({ color: 0xd0d2d8 });
      const mesh = new T.Mesh(geo, fx); mesh.position.set(cx, h / 2, cz); mesh.layers.enable(1);
      scene.add(mesh); reg.push({ mesh, fx, raw });
      // canopy roof over pit apron
      const canFx = new T.MeshStandardMaterial({ color: 0x2a2e35, roughness: 0.4, metalness: 0.6 });
      const canRaw = new T.MeshLambertMaterial({ color: 0x4a4f57 });
      const parts = [];
      parts.push({ geo: new T.BoxGeometry(len, 0.28, 5.2), matrix: mat4(cx, 7.4, -(ROAD_HALF + 2.4 + 2.4), 0.06, 0, 0, 1, 1, 1) });
      for (let x = -len / 2 + 6; x <= len / 2 - 6; x += 15) parts.push({ geo: new T.BoxGeometry(0.35, 7.3, 0.35), matrix: mat4(x, 3.65, -(ROAD_HALF + 0.9), 0, 0, 0, 1, 1, 1) });
      parts.push({ geo: new T.BoxGeometry(len, 1.05, 0.12), matrix: mat4(cx, h + 0.95, -(ROAD_HALF + 2.4 + 0.3), 0, 0, 0, 1, 1, 1) });
      const cm = new T.Mesh(MF.mergeParts(parts), canFx); cm.layers.enable(1); scene.add(cm); reg.push({ mesh: cm, fx: canFx, raw: canRaw });
      // pit wall
      const pwFx = new T.MeshStandardMaterial({ color: 0xd9dde2, roughness: 0.6 });
      const pwRaw = new T.MeshLambertMaterial({ color: 0xdddddd });
      const pw = new T.Mesh(new T.BoxGeometry(len, 1.05, 0.3), pwFx); pw.position.set(cx, 0.52, -(ROAD_HALF + 1.6)); pw.layers.enable(1); scene.add(pw); reg.push({ mesh: pw, fx: pwFx, raw: pwRaw });
    }

    /* ---- Grandstand (south, z positive) ---- */
    {
      const len = 152, cx = 2;
      const zFront = ROAD_HALF + 2.7; // 9.9
      // front wall with ad banner strip
      const wallFx = new T.MeshStandardMaterial({ color: 0x1d222b, roughness: 0.6, metalness: 0.2 });
      const wallRaw = new T.MeshLambertMaterial({ color: 0x3a3f48 });
      const wall = new T.Mesh(new T.BoxGeometry(len, 1.4, 0.35), wallFx); wall.position.set(cx, 0.7, zFront); wall.layers.enable(1); scene.add(wall); reg.push({ mesh: wall, fx: wallFx, raw: wallRaw });
      // crowd slope
      const slopeLen = 11.9, slopeAngle = Math.atan2(7.9, 8.8);
      const cg = new T.PlaneGeometry(len, slopeLen);
      { const uv = cg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (len / 30), uv.getY(i) * 1.0); }
      cg.rotateX(slopeAngle);
      const crowdFx = new T.MeshStandardMaterial({ map: TEX.crowd, roughness: 0.85, emissive: 0xffffff, emissiveMap: TEX.crowd, emissiveIntensity: 0.08, side: T.DoubleSide });
      const crowdRaw = new T.MeshLambertMaterial({ color: 0x8a8f98, side: T.DoubleSide });
      const crowd = new T.Mesh(cg, crowdFx);
      crowd.position.set(cx, 1.5 + 7.9 / 2, zFront + 0.3 + 8.8 / 2); crowd.layers.enable(1);
      scene.add(crowd); reg.push({ mesh: crowd, fx: crowdFx, raw: crowdRaw });
      // roof + columns + back wall
      const rfx = new T.MeshStandardMaterial({ color: 0x272c34, roughness: 0.45, metalness: 0.55 });
      const rraw = new T.MeshLambertMaterial({ color: 0x454a52 });
      const parts = [];
      parts.push({ geo: new T.BoxGeometry(len + 2, 0.3, 11.5), matrix: mat4(cx, 11.9, zFront + 5.4, -0.06, 0, 0, 1, 1, 1) });
      parts.push({ geo: new T.BoxGeometry(len + 2, 9.8, 0.4), matrix: mat4(cx, 5.0, zFront + 9.9, 0, 0, 0, 1, 1, 1) });
      for (let x = cx - len / 2 + 4; x <= cx + len / 2 - 4; x += 18) {
        parts.push({ geo: new T.BoxGeometry(0.42, 11.9, 0.42), matrix: mat4(x, 5.95, zFront + 10.4, 0, 0, 0, 1, 1, 1) });
      }
      parts.push({ geo: new T.BoxGeometry(len + 2, 1.0, 0.12), matrix: mat4(cx, 12.6, zFront - 0.25, 0, 0, 0, 1, 1, 1) });
      const rm = new T.Mesh(MF.mergeParts(parts), rfx); rm.layers.enable(1); scene.add(rm); reg.push({ mesh: rm, fx: rfx, raw: rraw });
      // side walls
      const side = new T.Mesh(new T.BoxGeometry(0.4, 10.5, 11), rfx); side.position.set(cx - len / 2, 5.2, zFront + 5.4); side.layers.enable(1); scene.add(side); reg.push({ mesh: side, fx: rfx, raw: rraw });
      const side2 = new T.Mesh(new T.BoxGeometry(0.4, 10.5, 11), rfx); side2.position.set(cx + len / 2, 5.2, zFront + 5.4); side2.layers.enable(1); scene.add(side2); reg.push({ mesh: side2, fx: rfx, raw: rraw });
    }

    /* ---- Start gantry with 5 pairs of starting lights ---- */
    {
      const gfx = new T.MeshStandardMaterial({ color: 0x171a1f, roughness: 0.45, metalness: 0.65 });
      const graw = new T.MeshLambertMaterial({ color: 0x2c3038 });
      const parts = [];
      for (const s of [1, -1]) {
        parts.push({ geo: new T.BoxGeometry(0.55, 7.6, 0.55), matrix: mat4(0, 3.8, s * (RAIL_LAT + 0.9), 0, 0, 0, 1, 1, 1) });
        parts.push({ geo: new T.BoxGeometry(1.4, 0.35, 0.6), matrix: mat4(0, 0.18, s * (RAIL_LAT + 0.9), 0, 0, 0, 1, 1, 1) });
      }
      parts.push({ geo: new T.BoxGeometry(0.75, 0.75, 20.2), matrix: mat4(0, 7.5, 0, 0, 0, 0, 1, 1, 1) });
      // lattice diagonals for truss feel
      for (let z = -8.6; z <= 8.6; z += 2.15) {
        parts.push({ geo: new T.BoxGeometry(0.12, 1.15, 0.12), matrix: mat4(0, 7.5, z, 0.7, 0, 0, 1, 1, 1) });
      }
      const gm = new T.Mesh(MF.mergeParts(parts), gfx); gm.layers.enable(1); scene.add(gm); reg.push({ mesh: gm, fx: gfx, raw: graw });
      // light pods: 5 columns, each with two round lamps facing -X (approaching cars)
      M.startLightMats = [];
      const podGeo = new T.BoxGeometry(0.5, 1.15, 0.62);
      const podParts = [];
      for (let i = 0; i < 5; i++) {
        const z = (i - 2) * 1.35;
        podParts.push({ geo: podGeo, matrix: mat4(-0.55, 6.85, z, 0, 0, 0, 1, 1, 1) });
      }
      const pods = new T.Mesh(MF.mergeParts(podParts), gfx); pods.layers.enable(1); scene.add(pods); reg.push({ mesh: pods, fx: gfx, raw: graw });
      const lampGeo = new T.CircleGeometry(0.19, 20); lampGeo.rotateY(-Math.PI / 2); // faces -X? Circle normal +Z; rotateY(-90) → normal -X
      for (let i = 0; i < 5; i++) {
        const mat = new T.MeshBasicMaterial({ color: 0x260606 });
        M.startLightMats.push(mat);
        for (const dy of [-0.27, 0.27]) {
          const lamp = new T.Mesh(lampGeo, mat);
          lamp.position.set(-0.81, 6.85 + dy, (i - 2) * 1.35);
          lamp.layers.enable(1); scene.add(lamp);
        }
      }
      // sign board "MONACO GP"
      const sc = document.createElement('canvas'); sc.width = 512; sc.height = 64;
      const sg = sc.getContext('2d');
      sg.fillStyle = '#c8101a'; sg.fillRect(0, 0, 512, 64);
      sg.fillStyle = '#ffffff'; sg.font = '900 40px Arial'; sg.textAlign = 'center'; sg.textBaseline = 'middle';
      sg.fillText('MONACO GP  ·  FORMULA 1', 256, 34);
      const st = new T.CanvasTexture(sc); st.colorSpace = T.SRGBColorSpace; st.anisotropy = 4;
      const signFx = new T.MeshStandardMaterial({ map: st, roughness: 0.5, emissive: 0xffffff, emissiveMap: st, emissiveIntensity: 0.5, side: T.DoubleSide });
      const signRaw = new T.MeshLambertMaterial({ color: 0xc8101a, side: T.DoubleSide });
      for (const dir of [1, -1]) {
        const sign = new T.Mesh(new T.PlaneGeometry(9.4, 1.05), signFx);
        sign.position.set(dir * 0.42, 8.45, 0); sign.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
        sign.layers.enable(1); scene.add(sign); reg.push({ mesh: sign, fx: signFx, raw: signRaw });
      }
    }
  }

  /* ====================================================================== */
  /*  HARBOR: WATER, QUAY, YACHTS, TREES, LAMPS                            */
  /* ====================================================================== */
  function buildHarbor(scene, TK, reg, r, fxOnly) {
    const TEX = MF.TEX, M = MF.world;
    const seaTop = TK.SEA_Z + 260, xMin = -640, xMax = 980;
    const waterY = -0.55;

    /* ---- sea plane with animated shader ---- */
    const wg = new T.PlaneGeometry(xMax - xMin, 1600, 1, 1); wg.rotateX(-Math.PI / 2);
    const wm = MF.createWaterMaterials();
    M.waterMatWet = wm.wet; M.waterMatRaw = wm.raw;
    const water = new T.Mesh(wg, wm.wet);
    water.position.set((xMin + xMax) / 2, waterY, TK.SEA_Z + 800);
    scene.add(water); reg.push({ mesh: water, fx: wm.wet, raw: wm.raw });
    M.waterMesh = water;

    /* ---- quay wall along z = SEA_Z ---- */
    {
      const qfx = new T.MeshStandardMaterial({ map: TEX.tunnel, color: 0x8d877c, roughness: 0.9, side: T.DoubleSide });
      const qraw = new T.MeshLambertMaterial({ color: 0x8a8a8a, side: T.DoubleSide });
      const q = new T.Mesh(new T.BoxGeometry(xMax - xMin, 1.9, 1.2), qfx);
      q.position.set((xMin + xMax) / 2, -0.55, TK.SEA_Z + 0.4); q.receiveShadow = false;
      scene.add(q); reg.push({ mesh: q, fx: qfx, raw: qraw });
      // concrete quay walkway right at the water's edge
      const pg = new T.PlaneGeometry(xMax - xMin, 5.5); pg.rotateX(-Math.PI / 2);
      { const uv = pg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 160, uv.getY(i) * 1.5); }
      const pfx = new T.MeshStandardMaterial({ map: TEX.tunnel, color: 0x615c55, roughness: 0.78 });
      const praw = new T.MeshLambertMaterial({ color: 0x6c6c70 });
      const prom = new T.Mesh(pg, pfx); prom.position.set((xMin + xMax) / 2, 0.0, TK.SEA_Z - 2.75);
      scene.add(prom); reg.push({ mesh: prom, fx: pfx, raw: praw });
      // whole town ground (dark wet paving) under the circuit
      const lg = new T.PlaneGeometry(xMax - xMin, 760); lg.rotateX(-Math.PI / 2);
      { const uv = lg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 120, uv.getY(i) * 56); }
      const lfx = new T.MeshStandardMaterial({ map: TEX.asphalt, color: 0x4b4d52, roughness: 0.82 });
      const lraw = new T.MeshLambertMaterial({ color: 0x4c4f55 });
      const land = new T.Mesh(lg, lfx); land.position.set((xMin + xMax) / 2, -0.06, TK.SEA_Z - 380);
      scene.add(land); reg.push({ mesh: land, fx: lfx, raw: lraw });
    }

    /* ---- yachts ---- */
    const yachtDefs = [
      [252, 10, 34, 0.05], [212, 20, 46, -0.03], [170, 9, 28, 0.02], [128, 22, 52, 0.04],
      [82, 10, 32, -0.02], [36, 24, 50, 0.03], [-12, 10, 26, 0.0], [-58, 22, 42, -0.04],
      [-106, 11, 30, 0.02], [-150, 20, 38, 0.0], [-196, 10, 26, 0.02]
    ];
    for (let i = 0; i < yachtDefs.length; i++) {
      const [x, off, len, rot] = yachtDefs[i];
      const y = buildYacht(scene, reg, len, 500 + i * 7, i);
      y.group.position.set(x, waterY + 0.1, TK.SEA_Z + off);
      y.group.rotation.y = rot;
      M.yachts.push({ group: y.group, baseY: waterY + 0.1, phase: i * 1.7, len });
    }

    /* ---- floating pontoon---- */
    {
      const pfx = new T.MeshStandardMaterial({ color: 0x6d6257, roughness: 0.85 });
      const praw = new T.MeshLambertMaterial({ color: 0x8a7a68 });
      const dock = new T.Mesh(new T.BoxGeometry(180, 0.35, 3.0), pfx);
      dock.position.set(40, waterY + 0.15, TK.SEA_Z + 3.4); scene.add(dock); reg.push({ mesh: dock, fx: pfx, raw: praw });
    }

    /* ---- cypress trees along the promenade ---- */
    {
      const cone = new T.ConeGeometry(0.85, 5.6, 7); cone.translate(0, 3.6, 0);
      const trunk = new T.CylinderGeometry(0.09, 0.12, 1.1, 5); trunk.translate(0, 0.55, 0);
      const leafFx = new T.MeshStandardMaterial({ color: 0x21402c, roughness: 0.95 });
      const leafRaw = new T.MeshLambertMaterial({ color: 0x2c5236 });
      const trFx = new T.MeshStandardMaterial({ color: 0x3a2c20, roughness: 0.9 });
      const trRaw = new T.MeshLambertMaterial({ color: 0x4a3a2a });
      const leaf = new T.InstancedMesh(cone, leafFx, 120), tr = new T.InstancedMesh(trunk, trFx, 120);
      leaf.frustumCulled = false; tr.frustumCulled = false; leaf.layers.enable(1); tr.layers.enable(1);
      let n = 0; const dm = new T.Object3D();
      for (let d = TK.harborStart + 10; d < 1560; d += 14) {
        for (const s of [1, -1]) {
          const sm = TK.sample(d);
          const lat = s * (RAIL_LAT + 3.0);
          const x = sm.x + sm.lx * lat, z = sm.z + sm.lz * lat;
          if (z > TK.SEA_Z - 4) continue;
          if (z < 40) continue; // only promenade
          const sc = 0.8 + r() * 0.5;
          dm.position.set(x, 0, z); dm.rotation.set(0, r() * 3, 0); dm.scale.set(sc, sc, sc); dm.updateMatrix();
          leaf.setMatrixAt(n, dm.matrix); tr.setMatrixAt(n, dm.matrix); n++;
          if (n >= 120) break;
        }
        if (n >= 120) break;
      }
      leaf.count = n; tr.count = n; scene.add(leaf); scene.add(tr);
      reg.push({ mesh: leaf, fx: leafFx, raw: leafRaw }); reg.push({ mesh: tr, fx: trFx, raw: trRaw });
    }
  }

  /* ---------------------------------------------------------------------- */
  function buildYacht(scene, reg, L, seed, idx) {
    const r = rng(seed);
    const group = new T.Group();
    scene.add(group);
    const b = L * 0.115;                       // half-beam
    const hullMatFx = new T.MeshPhysicalMaterial({ color: 0xeef2f5, roughness: 0.16, metalness: 0.04, clearcoat: 1.0, clearcoatRoughness: 0.1, envMapIntensity: 1.1 });
    const hullMatRaw = new T.MeshLambertMaterial({ color: 0xe8eaee });
    const bandMatFx = new T.MeshStandardMaterial({ color: 0x0c1a2e, roughness: 0.3, metalness: 0.35 });
    const bandMatRaw = new T.MeshLambertMaterial({ color: 0x1c2c44 });
    const glassFx = new T.MeshStandardMaterial({ color: 0x0a1420, emissive: 0xff9c4a, emissiveIntensity: 0.42, roughness: 0.1, metalness: 0.55, envMapIntensity: 1.3 });
    const glassRaw = new T.MeshLambertMaterial({ color: 0x1a2636 });
    const metalFx = new T.MeshStandardMaterial({ color: 0xc9ced6, roughness: 0.22, metalness: 0.92 });
    const metalRaw = new T.MeshLambertMaterial({ color: 0x9aa0a8 });
    const lampFx = new T.MeshBasicMaterial({ color: new T.Color(3.2, 2.2, 1.1) });
    const lampRaw = new T.MeshBasicMaterial({ color: 0xffe0b0 });

    // ---- plan-view hull shape: sharp bow, transom stern (before rotation the SAME shape is reused for the navy waterline band)
    const makeShape = (beam, len) => {
      const s = new T.Shape();
      s.moveTo(-len * 0.50, -beam);
      s.lineTo(-len * 0.50, beam);
      s.quadraticCurveTo(-len * 0.10, beam * 1.04, len * 0.20, beam * 0.86);
      s.quadraticCurveTo(len * 0.40, beam * 0.55, len * 0.50, 0);
      s.quadraticCurveTo(len * 0.40, -beam * 0.55, len * 0.20, -beam * 0.86);
      s.quadraticCurveTo(-len * 0.10, -beam * 1.04, -len * 0.50, -beam);
      return s;
    };
    const hullGeo = new T.ExtrudeGeometry(makeShape(b, L), { depth: 2.1, bevelEnabled: true, bevelSize: 0.3, bevelThickness: 0.26, bevelSegments: 2, curveSegments: 14 });
    hullGeo.rotateX(-Math.PI / 2); hullGeo.translate(0, 0.15, 0);
    const hull = new T.Mesh(hullGeo, hullMatFx); hull.layers.enable(1);
    group.add(hull); reg.push({ mesh: hull, fx: hullMatFx, raw: hullMatRaw });

    // navy waterline band
    const bandGeo = new T.ExtrudeGeometry(makeShape(b * 1.02, L * 1.004), { depth: 0.42, bevelEnabled: false, curveSegments: 14 });
    bandGeo.rotateX(-Math.PI / 2); bandGeo.translate(0, 0.16, 0);
    const band = new T.Mesh(bandGeo, bandMatFx); band.layers.enable(1);
    group.add(band); reg.push({ mesh: band, fx: bandMatFx, raw: bandMatRaw });
    // navy sheer stripe along the top of the hull
    const sheerGeo = new T.ExtrudeGeometry(makeShape(b * 1.012, L * 1.006), { depth: 0.26, bevelEnabled: false, curveSegments: 14 });
    sheerGeo.rotateX(-Math.PI / 2); sheerGeo.translate(0, 2.08, 0);
    const sheer = new T.Mesh(sheerGeo, bandMatFx); sheer.layers.enable(1);
    group.add(sheer); reg.push({ mesh: sheer, fx: bandMatFx, raw: bandMatRaw });

    // ---- sleek stepped superstructure: box + half-cylinder nose for each deck
    const deckParts = [];
    const decks = [
      { x: -0.08 * L, len: 0.50 * L, w: b * 1.55, y: 2.2, h: 1.45 },
      { x: -0.14 * L, len: 0.36 * L, w: b * 1.24, y: 3.62, h: 1.25 },
      { x: -0.18 * L, len: 0.23 * L, w: b * 0.98, y: 4.84, h: 1.02 }
    ];
    for (const dk of decks) {
      const x0 = dk.x - dk.len * 0.5 + dk.w * 0.5;      // rear of box
      const x1 = dk.x + dk.len * 0.5 - dk.w * 0.5;      // front where the rounded nose starts
      const boxLen = Math.max(0.5, x1 - x0);
      deckParts.push({ geo: new T.BoxGeometry(boxLen, dk.h, dk.w), matrix: mat4((x0 + x1) * 0.5, dk.y, 0, 0, 0, 0, 1, 1, 1) });
      const nose = new T.CylinderGeometry(dk.w * 0.5, dk.w * 0.5, dk.h, 18, 1, false, 0, Math.PI);
      deckParts.push({ geo: nose, matrix: mat4(x1, dk.y, 0, 0, 0, 0, 1.25, 1, 1) });
      // roof slab overhang
      deckParts.push({ geo: new T.BoxGeometry(dk.len * 0.96, 0.14, dk.w * 1.08), matrix: mat4(dk.x - dk.len * 0.02, dk.y + dk.h * 0.5 + 0.07, 0, 0, 0, 0, 1, 1, 1) });
    }
    // stern swim platform & bow pulpit
    deckParts.push({ geo: new T.BoxGeometry(L * 0.07, 0.18, b * 1.7), matrix: mat4(-L * 0.52, 0.72, 0, 0, 0, 0, 1, 1, 1) });
    const decksMesh = new T.Mesh(MF.mergeParts(deckParts), hullMatFx); decksMesh.layers.enable(1);
    group.add(decksMesh); reg.push({ mesh: decksMesh, fx: hullMatFx, raw: hullMatRaw });

    // ---- tinted wrap-around glazing bands + hull portholes
    const glParts = [];
    for (const dk of decks) {
      const gl = dk.len * 0.80, gh = dk.h * 0.46;
      for (const sd of [1, -1]) {
        glParts.push({ geo: new T.BoxGeometry(gl, gh, 0.05), matrix: mat4(dk.x - dk.len * 0.05, dk.y + dk.h * 0.10, sd * (dk.w * 0.5 + 0.02), 0, 0, 0, 1, 1, 1) });
      }
      // slanted windscreen band at the rounded nose
      glParts.push({ geo: new T.BoxGeometry(dk.len * 0.10, gh * 0.95, dk.w * 0.86), matrix: mat4(dk.x + dk.len * 0.40, dk.y + dk.h * 0.12, 0, 0, 0, 0.38, 1, 1, 1) });
    }
    for (let x = -L * 0.44; x < L * 0.22; x += L * 0.058) {
      for (const sd of [1, -1]) glParts.push({ geo: new T.BoxGeometry(L * 0.032, 0.22, 0.05), matrix: mat4(x, 1.72, sd * b * 0.94, 0, 0, 0, 1, 1, 1) });
    }
    const glazing = new T.Mesh(MF.mergeParts(glParts), glassFx); glazing.layers.enable(1);
    group.add(glazing); reg.push({ mesh: glazing, fx: glassFx, raw: glassRaw });

    // ---- mast, radar arch, antennas, rails
    const metalParts = [];
    const mastH = L * 0.24;
    metalParts.push({ geo: new T.CylinderGeometry(0.055, 0.11, mastH, 6), matrix: mat4(-L * 0.15, 5.35 + mastH / 2, 0, 0, 0, 0, 1, 1, 1) });
    metalParts.push({ geo: new T.BoxGeometry(0.14, 0.18, b * 0.85), matrix: mat4(-L * 0.15, 5.55, 0, 0, 0, 0, 1, 1, 1) });
    metalParts.push({ geo: new T.SphereGeometry(0.34, 10, 8), matrix: mat4(-L * 0.13, 6.0, 0, 0, 0, 0, 1, 1, 1) });
    metalParts.push({ geo: new T.CylinderGeometry(0.035, 0.035, L * 0.26, 5), matrix: mat4(-L * 0.15 + L * 0.09, 5.9 + mastH * 0.5, 0, 0, 0, Math.PI / 2 * 0.94, 1, 1, 1) });
    for (const sd of [1, -1]) {
      // bow rails
      metalParts.push({ geo: new T.CylinderGeometry(0.025, 0.025, L * 0.34, 5), matrix: mat4(L * 0.30, 2.45, sd * b * 0.62, 0, sd * 0.25, Math.PI / 2, 1, 1, 1) });
      // deck support stanchions
      for (let x = -L * 0.42; x < L * 0.1; x += L * 0.12) metalParts.push({ geo: new T.CylinderGeometry(0.03, 0.03, 0.55, 5), matrix: mat4(x, 2.5, sd * b * 0.66, 0, 0, 0, 1, 1, 1) });
    }
    const metals = new T.Mesh(MF.mergeParts(metalParts), metalFx); metals.layers.enable(1);
    group.add(metals); reg.push({ mesh: metals, fx: metalFx, raw: metalRaw });

    // ---- deck & masthead lights
    const lampParts = [];
    lampParts.push({ geo: new T.SphereGeometry(0.09, 8, 6), matrix: mat4(-L * 0.15, 5.42 + mastH, 0, 0, 0, 0, 1, 1, 1) });
    for (const dk of decks) {
      for (let k = -2; k <= 2; k++) {
        for (const sd of [1, -1]) lampParts.push({ geo: new T.SphereGeometry(0.055, 6, 5), matrix: mat4(dk.x + k * dk.len * 0.15, dk.y + dk.h * 0.5 + 0.02, sd * dk.w * 0.46, 0, 0, 0, 1, 1, 1) });
      }
    }
    const lamps = new T.Mesh(MF.mergeParts(lampParts), lampFx); lamps.layers.enable(1);
    group.add(lamps); reg.push({ mesh: lamps, fx: lampFx, raw: lampRaw });

    return { group };
  }

  MF.TrackConst = { ROAD_HALF, RAIL_LAT, SEA_Z };
})();
