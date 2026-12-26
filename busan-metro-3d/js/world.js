/* ============================================================
   WORLD — 3D 월드 빌더 (터널·승강장·도심/거리·교량·시골·KTX)
           + 교통/보행자 · 승하차 에이전트 · 3D 카메라 · 조명/안개
   ============================================================ */
'use strict';

const WORLD = {
  group: null, train: null, cab: null, agents: [], psdDoors: [], zones: [], traffic: [], peds: [], waiters: [],
  enclosed: false, kind: 'tunnel', nearStation: false, L: 0, stopAt: 0, stationPlat: 'plat_under', station: null,
  headlight: null, pass: null, passKey: '', tempTextures: [], waterTex: [], extLight: null,
  signals: [], crossings: [], stopMarkers: [], ledScroll: null, sparks: null,
  camPos: new THREE.Vector3(0, 3, 0), camTarget: new THREE.Vector3(0, 2, 40), camSnap: true, camMode: ''
};
const PS = { SIDE: 58 }; // (reserved)

/* 반복 텍스처 재질 캐시 */
const _repMatCache = {};
function repMat(key, rx, ry, extra){
  const k = key + '|' + rx.toFixed(2) + '|' + ry.toFixed(2) + '|' + (extra ? JSON.stringify(extra) : '');
  if (_repMatCache[k]) return _repMatCache[k];
  const base = TEX.mat[key];
  if (!base) return stdMat(0x8a9298, 0.8, 0);
  if (base._nomap){
    const m = base.clone();
    if (extra && typeof extra.color === 'number') m.color.setHex(extra.color);
    _repMatCache[k] = m; return m;
  }
  const t = base.map.clone(); t.needsUpdate = true; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry);
  const m = base.clone(); m.map = t;
  if (TEX.nightTex && TEX.nightTex[key]){
    const nt = TEX.nightTex[key].clone(); nt.needsUpdate = true; nt.wrapS = nt.wrapT = THREE.RepeatWrapping; nt.repeat.copy(t.repeat);
    m.userData.dayMap = t; m.userData.nightMap = nt;
    m.emissiveMap = nt; m.emissive = new THREE.Color(0x000000);
  }
  if (base.bumpMap){
    const bt = base.bumpMap.clone(); bt.needsUpdate = true; bt.wrapS = bt.wrapT = THREE.RepeatWrapping; bt.repeat.set(rx, ry);
    m.bumpMap = bt;
  }
  if (extra){
    for (const k2 in extra){
      if (k2 === 'color' && typeof extra.color === 'number') m.color.setHex(extra.color);
      else m[k2] = extra[k2];
    }
  }
  _repMatCache[k] = m;
  if (key === 'water') WORLD.waterTex.push(t);
  return m;
}
const ROOF_MAT = new THREE.MeshStandardMaterial({ color:0x3c4449, roughness:0.85, metalness:0.1 });
const SLEEPER_MAT = new THREE.MeshStandardMaterial({ color:0x6c6053, roughness:0.95, metalness:0.0 });
const PSD_GLASS_MAT = new THREE.MeshStandardMaterial({ color:0xc4e8f2, roughness:0.06, metalness:0.3, transparent:true, opacity:0.22, side:THREE.DoubleSide, depthWrite:false });
const PSD_DOOR_MAT = new THREE.MeshStandardMaterial({ color:0xcff0f8, roughness:0.06, metalness:0.3, transparent:true, opacity:0.34, side:THREE.DoubleSide, depthWrite:false });

/* ============================================================
   자동 폐색 3색 신호기 (v3.1 — 실제 연동: 정차선 거리에 따라 녹/황/적)
   ============================================================ */
const SIG_MAT = {
  body: new THREE.MeshLambertMaterial({ color: 0x15181a }),
  off: new THREE.MeshBasicMaterial({ color: 0x1c2428 }),
  g: new THREE.MeshBasicMaterial({ color: 0x37ff6a, toneMapped: false }),
  y: new THREE.MeshBasicMaterial({ color: 0xffc23a, toneMapped: false }),
  r: new THREE.MeshBasicMaterial({ color: 0xff4a3a, toneMapped: false })
};
let _sigGlowMats = null;
function sigGlowMats(){
  if (_sigGlowMats) return _sigGlowMats;
  const mk = c => new THREE.MeshBasicMaterial({ map: TEX.glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: c, opacity: 0.85 });
  _sigGlowMats = { g: mk(0x37ff6a), y: mk(0xffc23a), r: mk(0xff4a3a) };
  return _sigGlowMats;
}
const _SIG_HOUSING_GEO = new THREE.BoxGeometry(0.42, 1.06, 0.36);
const _SIG_HOOD_GEO = new THREE.BoxGeometry(0.54, 0.06, 0.5);
const _SIG_LENS_GEO = new THREE.CylinderGeometry(0.085, 0.085, 0.05, 12);
function addSignalHead(group, x, headY, z, opt){
  opt = opt || {};
  const g = new THREE.Group(); g.position.set(x, headY, z);
  const housing = new THREE.Mesh(_SIG_HOUSING_GEO, SIG_MAT.body); g.add(housing);
  const hood = new THREE.Mesh(_SIG_HOOD_GEO, SIG_MAT.body); hood.position.set(0, 0.56, 0.08); g.add(hood);
  const lensY = [0.30, 0, -0.30];             // 위: 녹색, 가운데: 황색, 아래: 적색
  const keys = ['g', 'y', 'r'];
  const lenses = [], glows = [];
  const gm = sigGlowMats();
  for (let k = 0; k < 3; k++){
    const lens = new THREE.Mesh(_SIG_LENS_GEO, SIG_MAT.off);
    lens.rotation.x = Math.PI / 2; lens.position.set(0, lensY[k], 0.19); g.add(lens); lenses.push(lens);
    const gl = new THREE.Mesh(G_PLANE, gm[keys[k]]);
    gl.scale.set(1.05, 1.05, 1); gl.position.set(0, lensY[k], 0.31); gl.visible = false; gl.userData.disposable = true; g.add(gl); glows.push(gl);
  }
  if (opt.post){
    const baseY = opt.baseY === undefined ? 0 : opt.baseY;
    const ph = headY - baseY - 0.4;
    const post = new THREE.Mesh(G_BOX, SIG_MAT.body); post.scale.set(0.14, ph, 0.14); post.position.set(0, -0.4 - ph / 2, 0); g.add(post);
    const base = new THREE.Mesh(G_BOX, SIG_MAT.body); base.scale.set(0.42, 0.22, 0.42); base.position.set(0, -headY + baseY + 0.11, 0); g.add(base);
  }
  if (opt.rod){
    const rod = new THREE.Mesh(G_BOX, SIG_MAT.body); rod.scale.set(0.09, opt.rod, 0.09); rod.position.set(0, 0.55 + opt.rod / 2, 0); g.add(rod);
  }
  group.add(g);
  const sig = { z, x, y: headY, group: g, lenses, glows, aspect: 'g', passed: false, keys };
  WORLD.signals.push(sig);
  return sig;
}
function setSignalAspect(sig, asp){
  if (sig.aspect === asp) return;
  sig.aspect = asp;
  for (let k = 0; k < 3; k++){
    const on = sig.keys[k] === asp;
    sig.lenses[k].material = on ? SIG_MAT[asp] : SIG_MAT.off;
    sig.glows[k].visible = on;
  }
}
function signalAspectAt(z){
  const stopAt = G.stopAt;
  if (z >= stopAt + 10) return 'r';       // 정지선 직후 홈 시그널 = 적신호 (정지선 초과 통과 금지)
  if (z >= stopAt - 150) return 'y';      // 접근 경계 = 황색
  return 'g';
}
function updateSignals(dt){
  if (!WORLD.signals.length) return;
  for (let i = 0; i < WORLD.signals.length; i++){
    const s = WORLD.signals[i];
    const asp = signalAspectAt(s.z);
    setSignalAspect(s, asp);
    if (asp === 'r' && !s.passed && G.vel > 0.5 && G.pos > s.z + 1.2){
      s.passed = true;
      if (typeof onRedSignalPass === 'function') onRedSignalPass(s);
    }
  }
}
function nextSignalInfo(){
  let best = null;
  for (let i = 0; i < WORLD.signals.length; i++){
    const s = WORLD.signals[i];
    if (s.z > G.pos + 0.5 && (!best || s.z < best.z)) best = s;
  }
  if (!best) return null;
  return { z: best.z, dist: best.z - G.pos, aspect: best.aspect };
}

function stdMat(color, rough, metal){
  return new THREE.MeshStandardMaterial({ color, roughness: rough === undefined ? 0.8 : rough, metalness: metal || 0 });
}

/* ============================================================
   공통: 궤도(레일 복부+반짝이는 두부) · 침목 · 도상 · 건물
   ============================================================ */
function addTracksToMerger(m, z0, z1){
  const L = z1 - z0, zc = (z0 + z1) / 2;
  for (const tx of [0, -3.8]) for (const sx of [-0.72, 0.72]){
    const rx = tx + sx;
    m.box('matte', 0x1e2327, 0.16, 0.03, L, rx, -0.075, zc);     // 레일 받침 플레이트
    m.box('metal', 0x2a3035, 0.06, 0.10, L, rx, -0.075, zc);     // 레일 복부(어두운 강철)
    m.box('gloss', 0xd2d9df, 0.098, 0.05, L, rx, -0.025, zc);    // 레일 두부(반짝이는 상단 러닝면, 상단 y=0)
  }
}
const CLIP_MAT = new THREE.MeshStandardMaterial({ color:0x3a4046, roughness:0.55, metalness:0.6 });
function addSleepers(group, z0, z1, yBase, clips){
  // 0.8m 간격 반복 침목 — 64m 청크로 나눠 인스턴싱(프러스텀 컬링으로 부담 감소)
  const step = 0.8, chunkLen = 64;
  for (let cz0 = z0; cz0 < z1; cz0 += chunkLen){
    const cz1 = Math.min(z1, cz0 + chunkLen);
    const n = Math.max(1, Math.floor((cz1 - cz0) / step));
    const inst = new THREE.InstancedMesh(G_BOX, SLEEPER_MAT, (n + 1) * 2);
    const clipInst = clips ? new THREE.InstancedMesh(G_BOX, CLIP_MAT, (n + 1) * 8) : null;
    const mat = new THREE.Matrix4(); let idx = 0, cidx = 0;
    for (const tx of [0, -3.8]){
      for (let i = 0; i < n + 1; i++){
        const z = cz0 + i * step + 0.3;
        mat.compose(new THREE.Vector3(tx, (yBase || 0) - 0.16, z), new THREE.Quaternion(), new THREE.Vector3(2.5, 0.14, 0.26));
        inst.setMatrixAt(idx++, mat);
        if (clipInst){
          for (const sx of [-0.72, 0.72]){
            mat.compose(new THREE.Vector3(tx + sx, (yBase || 0) - 0.075, z), new THREE.Quaternion(), new THREE.Vector3(0.30, 0.055, 0.20));
            clipInst.setMatrixAt(cidx++, mat);
            mat.compose(new THREE.Vector3(tx + sx + (sx > 0 ? 0.17 : -0.17), (yBase || 0) - 0.055, z), new THREE.Quaternion(), new THREE.Vector3(0.06, 0.06, 0.10));
            clipInst.setMatrixAt(cidx++, mat);
          }
        }
      }
    }
    inst.count = idx; inst.instanceMatrix.needsUpdate = true;
    if (inst.computeBoundingSphere) inst.computeBoundingSphere();
    group.add(inst);
    if (clipInst){
      clipInst.count = cidx; clipInst.instanceMatrix.needsUpdate = true;
      if (clipInst.computeBoundingSphere) clipInst.computeBoundingSphere();
      group.add(clipInst);
    }
  }
}
function addBallast(group, z0, z1, yBase){
  const L = z1 - z0, zc = (z0 + z1) / 2;
  for (const tx of [0, -3.8]){
    const geo = new THREE.BoxGeometry(3.4, 0.36, L);
    const mesh = new THREE.Mesh(geo, repMat('ballast', 1.3, L / 2.2, { color: 0xa39a90 }));
    mesh.position.set(tx, (yBase || 0) - 0.40, zc); mesh.userData.disposable = true; group.add(mesh);
  }
}
/* 지상·고가·교량 공용: 전차선 포털 기둥 + 가공전차선(전차선·조가선·드로퍼) */
function addCatenary(m, z0, z1, opts){
  opts = opts || {};
  const baseY = opts.baseY === undefined ? -0.42 : opts.baseY;
  const wireY = opts.wireY === undefined ? 5.92 : opts.wireY;
  const msgY = wireY + 0.42, topY = msgY + 0.34;
  const pxL = opts.pxL === undefined ? -5.05 : opts.pxL;
  const pxR = opts.pxR === undefined ? 4.95 : opts.pxR;
  const mz0 = opts.mz0 === undefined ? z0 : opts.mz0;
  const mz1 = opts.mz1 === undefined ? z1 : opts.mz1;
  const step = opts.step || 44;
  const col = 0x8f979c, poleH = topY - baseY;
  for (let z = mz0 + 6; z <= mz1 - 4; z += step){
    m.box('matte', col, 0.24, poleH, 0.24, pxL, baseY + poleH / 2, z);
    m.box('matte', col, 0.24, poleH, 0.24, pxR, baseY + poleH / 2, z);
    m.box('matte', col, 0.56, 0.3, 0.56, pxL, baseY + 0.15, z);
    m.box('matte', col, 0.56, 0.3, 0.56, pxR, baseY + 0.15, z);
    m.box('metal', col, (pxR - pxL) + 0.34, 0.22, 0.22, (pxL + pxR) / 2, topY, z);  // 포털 상부 가로빔
    for (const tx of [0, -3.8]){
      m.box('metal', col, 0.07, topY - msgY + 0.12, 0.07, tx, (topY + msgY) / 2, z);  // 브래킷 행어
      m.box('metal', col, 0.5, 0.06, 0.06, tx, msgY + 0.06, z);
    }
  }
  const L = z1 - z0, zc = (z0 + z1) / 2;
  for (const tx of [0, -3.8]){
    m.box('metal', 0x262b2f, 0.05, 0.055, L, tx, wireY, zc);        // 전차선
    m.box('metal', 0x33393e, 0.035, 0.04, L, tx, msgY, zc);         // 조가선
    for (let z = z0 + 5; z < z1; z += 9){
      m.box('metal', 0x33393e, 0.028, msgY - wireY, 0.028, tx, (wireY + msgY) / 2, z);  // 드로퍼
    }
  }
}
function addBuilding(group, x, z, w, h, d, texKey, roofColor){
  const rx = Math.max(1, Math.round(w / 4.2)), ry = Math.max(1, Math.round(h / 4.2));
  const side = repMat(texKey, rx, ry);
  const mesh = new THREE.Mesh(G_BOX, [side, side, ROOF_MAT, ROOF_MAT, side, side]);
  mesh.scale.set(w, h, d); mesh.position.set(x, -7 + h / 2, z);
  group.add(mesh);
  return mesh;
}

/* ============================================================
   터널 구간 (v3.0: 곡면 아치 세그먼트 + 대피 통로/난간 + 케이블 트레이 + 형광등 + 3색 신호기)
   ============================================================ */
function tunnelArchPts(){
  const pts = [[7.1, -0.55], [7.1, 0.9], [7.1, 2.0]];
  const cx = 0.5, cy = 2.0, rx = 6.6, ry = 4.85;
  for (let i = 1; i <= 16; i++){ const a = Math.PI * i / 16; pts.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]); }
  pts.push([-6.1, 2.0], [-6.1, 0.9], [-6.1, -0.55]);
  return pts;
}
function addTunnelTube(group, z0, z1, pts){
  const tubeRaw = ribbonGeometry(pts, z0, z1, 5.2, 4.2);
  const tube = new THREE.Mesh(tubeRaw, repMat('wall', 1, 1));
  tube.userData.disposable = true; group.add(tube);
}
function buildTunnelZone(group, z0, z1, opts){
  opts = opts || {};
  const L = z1 - z0, zc = (z0 + z1) / 2;
  if (L < 4) return;
  const pts = tunnelArchPts();
  addTunnelTube(group, z0, z1, pts);

  const m = new Merger();
  // 바닥 · 중앙 배수로(그레이팅)
  m.box('matte', 0x3d464c, 13.2, 0.2, L, 0.5, -0.66, zc);
  m.box('matte', 0x1c2226, 0.46, 0.1, L, 0.5, -0.55, zc);
  for (let z = z0 + 1.5; z < z1; z += 3.0) m.box('metal', 0x4d555b, 0.42, 0.03, 0.1, 0.5, -0.49, z);
  addTracksToMerger(m, z0, z1);
  // 양측 비상 대피 통로 + 금속 난간
  for (const sde of [-1, 1]){
    const wx = sde > 0 ? 6.42 : -5.42;
    m.box('matte', 0x555f66, 1.3, 0.24, L, wx, -0.5, zc);
    m.box('metal', 0x8a9298, 0.05, 0.04, L, wx - sde * 0.62, -0.36, zc);         // 미끄럼 방지 엣지
    const rx = wx - sde * 0.6;
    m.box('metal', 0x9aa2a8, 0.055, 0.055, L, rx, 0.52, zc);                      // 상부 난간
    m.box('metal', 0x7a8288, 0.045, 0.045, L, rx, 0.05, zc);                      // 중간 난간
    for (let z = z0 + 1.5; z < z1; z += 3.4) m.box('metal', 0x7a8288, 0.06, 0.98, 0.06, rx, 0.03, z);
  }
  // 아치 세그먼트 링 (콘크리트 리브 — 8m 간격)
  for (let z = z0 + 4; z < z1; z += 8){
    for (let i = 0; i < 8; i++){
      const a0 = Math.PI * 2 * i / 16, a1 = Math.PI * 2 * (i + 1) / 16;
      const p0 = [0.5 + 6.52 * Math.cos(a0), 2.0 + 4.8 * Math.sin(a0)];
      const p1 = [0.5 + 6.52 * Math.cos(a1), 2.0 + 4.8 * Math.sin(a1)];
      m.strut('matte', 0x66727a, p0[0], p0[1], z, p1[0], p1[1], z, 0.16, 0.14);
    }
  }
  // 벽면 고압 케이블 트레이 3단 + 케이블 다발 (우측 벽) + 배관 (좌측 벽)
  for (const ty of [2.5, 2.9, 3.3]){
    m.box('metal', 0x8a939a, 0.34, 0.05, L, 6.86, ty, zc);
    m.box('metal', 0x8a939a, 0.04, 0.14, L, 6.7, ty + 0.05, zc);
    const cc = [0x39434b, 0x55606a, 0x6a5140];
    for (let k = 0; k < 3; k++) m.box('matte', cc[k], 0.16, 0.075, L, 6.86, ty + 0.08 + k * 0.1, zc);
  }
  for (let z = z0 + 4; z < z1; z += 6){
    m.box('metal', 0x4d555b, 0.62, 0.06, 0.07, 6.82, 2.44, z);
    m.box('metal', 0x4d555b, 0.62, 0.06, 0.07, 6.82, 3.66, z);
  }
  for (const py of [2.0, 2.36, 2.72]){
    addCylTo(m, 'metal', 0x5d6a72, 0.085, L, 10, -5.85, py, zc, Math.PI / 2, 0, 0);
  }
  for (let z = z0 + 6; z < z1; z += 9) m.box('metal', 0x4d555b, 0.5, 1.0, 0.08, -5.9, 2.38, z);

  // 천장 형광등 기구 (아치 정점을 따라 9m 간격 — 케이싱 + 발광 튜브 + 반사 후광)
  let li = 0;
  for (let z = z0 + 5; z < z1; z += 9){
    const fx = 0.5;
    m.box('matte', 0x2a3136, 0.9, 0.12, 3.2, fx, 6.62, z);
    m.box('metal', 0x59636b, 1.0, 0.06, 3.4, fx, 6.7, z);
    m.box('emit', 0xfff6d8, 0.38, 0.07, 2.9, fx, 6.55, z);
    m.box('emit', 0xffedb8, 0.12, 0.05, 2.8, fx - 0.26, 6.56, z);
    m.box('emit', 0xffedb8, 0.12, 0.05, 2.8, fx + 0.26, 6.56, z);
    const gp = new THREE.PlaneGeometry(2.8, 4.4);
    m.put(gp, 'lamp', null, fx, 6.46, z, 1, 1, 1, Math.PI / 2, 0, 0);
    gp.dispose();
    li++;
  }
  // 자동 폐색 신호기 (v3.1 — 실제 3색 연동: addSignalHead로 동적 생성) · 90m 간격
  let sig = 0;
  for (let z = z0 + 42; z < z1 && !opts.noSignals; z += 90){
    const sx = -2.2 + (sig % 2 ? 2.6 : -0.5);
    addSignalHead(group, sx, 4.95, z, { rod: 1.1 });
    sig++;
  }
  // 소화전 · 비상전화 박스 (양쪽 벽 교대)
  let hi = 0;
  for (let z = z0 + 80; z < z1; z += 120){
    const side = hi % 2 ? 1 : -1;
    const hx = side > 0 ? 6.95 : -5.95;
    m.box('matte', 0xb8322b, 0.26, 0.72, 0.6, hx, 1.5, z);
    m.box('metal', 0xd8dee2, 0.05, 0.5, 0.5, hx - side * 0.14, 1.5, z);
    m.box('emit', 0xff4030, 0.06, 0.06, 0.12, hx - side * 0.16, 1.92, z);
    // 비상전화 박스
    m.box('matte', 0xe6b93a, 0.24, 0.66, 0.5, hx, 1.5, z + 6);
    m.box('emit', 0x53e07a, 0.05, 0.08, 0.16, hx - side * 0.13, 1.86, z + 6);
    m.box('matte', 0x1c2226, 0.06, 0.38, 0.3, hx - side * 0.135, 1.46, z + 6);
    hi++;
  }
  m.build(group, { lamp: TEX.lampGlowMat });
  addBallast(group, z0, z1, 0);
  addSleepers(group, z0, z1, 0, !opts.noClips);

  // 거리 표지판 (별도 캔버스 텍스처 — '1.2', '0.8', '0.4' …)
  const dtexts = ['1.2', '0.8', '0.4', '0.0'];
  let di = 0;
  for (let z = z0 + 70; z < z1 - 20; z += 120){
    const signTex = makeDistanceSign(dtexts[di % dtexts.length]);
    WORLD.tempTextures.push(signTex);
    const sm = new THREE.MeshBasicMaterial({ map: signTex, toneMapped: false });
    const sp = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.36), sm);
    sp.position.set(6.98, 2.05, z); sp.rotation.y = -Math.PI / 2; sp.userData.disposable = true; group.add(sp);
    const sp2 = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.36), sm);
    sp2.position.set(-5.98, 2.05, z + 8); sp2.rotation.y = Math.PI / 2; sp2.userData.disposable = true; group.add(sp2);
    di++;
  }
}

/* ============================================================
   지상 철교 (수영강 / 낙동강) · 트러스 아치 · 교각 · 강물
   ============================================================ */
function buildBridgeZone(group, z0, z1, opts){
  opts = opts || {};
  const L = z1 - z0, zc = (z0 + z1) / 2;
  const steel = opts.steel || 0x2f8a5f;
  const riverY = opts.riverY === undefined ? -9.5 : opts.riverY;
  const span = opts.span || 36, archH = opts.archH || 10.5;
  const baseH = opts.baseH || 3.0;

  // 물 (흐르는 물결 텍스처)
  const water = new THREE.Mesh(new THREE.BoxGeometry(900, 0.12, L + 600), repMat('water', 22, (L + 600) / 46));
  water.position.set(20, riverY, zc); water.userData.disposable = true; group.add(water);

  const m = new Merger();
  // 강변 제방 (양쪽 호안) + 둔치 도로 · 가로수
  for (const bx of [-62, 78]){
    m.box('matte', 0x98a2a6, 2.4, 2.8, L + 600, bx, riverY + 1.2, zc);          // 제방 벽
    m.box('matte', 0x8a9488, 46, 0.3, L + 600, bx + (bx > 0 ? 24 : -24), riverY + 2.6, zc);   // 제방 상단 둔치
    m.box('matte', 0x7e878a, 0.24, 0.3, L + 600, bx + (bx > 0 ? -1.2 : 1.2), riverY + 2.62, zc); // 난간 커프
    for (let z = z0 - 60; z < z1 + 60; z += 22){
      const tx = bx + (bx > 0 ? 12 : -12) + ((z * 7) % 5) - 2;
      m.cyl('matte', 0x5a4632, 0.2, 0.26, 3.2, 6, tx, riverY + 4.4, z);
      m.put(G_SPH_LOW, 'matte', 0x2f6b3a, tx, riverY + 6.9, z, 2.2, 2.0, 2.2);
      m.put(G_SPH_LOW, 'matte', 0x3a7d45, tx + 0.8, riverY + 8.0, z + 0.6, 1.5, 1.3, 1.5);
    }
  }
  // 수면 반사 하이라이트 띠
  for (let i = 0; i < 12; i++){
    m.box('emitSoft', 0xbfe6ff, 6 + (i % 4) * 4, 0.03, 24 + (i % 3) * 12, -40 + i * 16, riverY + 0.09, zc + (i % 5 - 2) * 60);
  }
  // 교량 상판 (도상이 드러나도록 낮춤) · 측면 거더 · 점검 통로
  m.box('matte', 0x8f979b, 10.2, 0.95, L, -0.4, -0.90, zc);
  m.box('matte', 0x7d858a, 0.2, 0.55, L, 4.62, -0.68, zc);
  m.box('matte', 0x7d858a, 0.2, 0.55, L, -5.42, -0.68, zc);
  m.box('matte', 0xb0b7bb, 2.6, 0.1, L, 3.15, -0.38, zc);         // 우측 점검 통로
  // 난간 (양쪽)
  for (const rx of [-5.35, 4.55]){
    m.box('metal', 0x8f979c, 0.14, 0.1, L, rx, 0.92, zc);
    for (let z = z0; z <= z1; z += 3){ m.box('metal', 0x7a8288, 0.1, 0.86, 0.12, rx, 0.48, z); }
  }
  addTracksToMerger(m, z0, z1);
  addCatenary(m, z0, z1, { pxL: -5.28, pxR: 4.5, step: 44 });
  // 하부 거더
  m.box('matte', 0x7d858a, 8.6, 0.5, L, -0.4, -1.35, zc);

  // 교각 (원형 코 + 수위선 오염띠 + 캡빔)
  for (let z = z0 + 12; z < z1; z += 38){
    for (const px of [-3.2, 2.4]){
      m.box('matte', 0x8e979b, 1.7, (-1.45) - riverY, 2.3, px, (riverY - 1.45) / 2, z);
      m.cyl('matte', 0x8e979b, 0.86, 0.86, 2.3, 12, px, (riverY - 1.45) / 2, z, 0, 0, 0);
      m.cyl('matte', 0x8e979b, 0.86, 0.86, (-1.45) - riverY, 12, px, (riverY - 1.45) / 2, z);
      m.box('matte', 0x55605f, 1.9, 0.55, 2.5, px, riverY + 0.55, z);        // 수위선 오염띠
      m.box('matte', 0x9aa3a7, 2.05, 0.42, 2.65, px, -1.72, z);              // 캡빔
    }
    m.box('matte', 0x7e868a, 9.4, 0.95, 2.8, -0.4, -1.55, z);
    m.box('matte', 0x6f777b, 4.2, 0.7, 3.8, -0.4, riverY + 0.35, z);
  }

  // 강철 트러스 아치 (양측) — 새 상판 높이에 맞춰 하현·수직재 기준 높이 조정
  const tBase = -0.40;
  for (const tx of [-5.1, 4.3]){
    let z = z0;
    while (z < z1 - 1){
      const ze = Math.min(z1, z + span); const sp = ze - z;
      const nSeg = Math.max(3, Math.round(sp / 6));
      const hAt = u => baseH + archH * Math.sin(Math.PI * u);
      // 상현재 (아치)
      for (let i = 0; i < nSeg; i++){
        const u1 = i / nSeg, u2 = (i + 1) / nSeg;
        m.member('metal', steel, tx, hAt(u1), z + u1 * sp, hAt(u2), z + u2 * sp, 0.26, 0.3);
      }
      // 수직재 + 사재 + 절점 거셋 플레이트
      for (let i = 0; i <= nSeg; i++){
        const u = i / nSeg, zz = z + u * sp, hh = hAt(u);
        m.box('metal', steel, 0.16, hh - tBase, 0.16, tx, (hh + tBase) / 2, zz);
        m.box('metal', 0x3c6b58, 0.30, 0.52, 0.44, tx, tBase + 0.3, zz);
        m.box('metal', 0x3c6b58, 0.30, 0.44, 0.40, tx, hh - 0.18, zz);
        for (const ry of [tBase + 0.16, tBase + 0.44, hh - 0.3]) for (const rz2 of [-0.14, 0.14]) m.cyl('metal', 0x9aa2a8, 0.03, 0.03, 0.34, 6, tx, ry, zz + rz2, 0, 0, Math.PI / 2);
        if (i < nSeg){
          const u2 = (i + 1) / nSeg, z2 = z + u2 * sp, h2 = hAt(u2);
          if ((i + (Math.round(z / span) % 2)) % 2 === 0) m.strut('metal', steel, tx, tBase + 0.15, zz, h2, z2, 0.13, 0.16);
          else m.strut('metal', steel, tx, hh, zz, tBase + 0.15, z2, 0.13, 0.16);
        }
      }
      // 하현재 (보강)
      m.box('metal', steel, 0.2, 0.22, sp, tx, tBase + 0.11, z + sp / 2);
      z = ze;
    }
  }
  // 상부 가로보 (아치 위)
  for (let z = z0 + span / 2; z < z1; z += span){
    const uMid = 0.5; const hTop = baseH + archH;
    m.box('metal', steel, 9.6, 0.16, 0.18, -0.4, hTop, z);
  }

  // 교량 위 가로등
  for (let z = z0 + 10; z < z1; z += 30){
    m.box('metal', 0x5f676d, 0.14, 5.4, 0.14, 4.2, 2.7, z);
    m.box('metal', 0x5f676d, 1.5, 0.1, 0.1, 3.5, 5.35, z);
    m.box('emit', 0xfff0c0, 0.5, 0.12, 0.26, 2.8, 5.28, z);
  }
  // 자동 폐색 신호기 (철교 위)
  addSignalHead(group, -2.1, 3.9, z0 + Math.min(70, L * 0.2), { post: true, baseY: -0.4 });
  addSignalHead(group, -2.1, 3.9, z1 - Math.min(50, L * 0.14), { post: true, baseY: -0.4 });

  // 양쪽 끝 터널 포털 (콘크리트 입구)
  if (!opts.noPortals){
    for (let pi = 0; pi < 2; pi++){
      if (pi === 0 && opts.noPortal0) continue;
      if (pi === 1 && opts.noPortal1) continue;
      const pz = pi === 0 ? z0 - 0.6 : z1 + 0.6;
      m.box('matte', 0x6c757a, 12.4, 8.4, 1.6, 0.5, 3.9, pz + (pz < zc ? -1.2 : 1.2));
      m.box('matte', 0x2b3236, 10.4, 5.6, 1.4, 0.5, 2.6, pz + (pz < zc ? 0.2 : -0.2));
    }
  }

  // 먼 스카이라인 · 산
  const rnd = (() => { let s = 4211; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; })();
  for (let i = 0; i < 9; i++){
    const bx = -150 + i * 38 + rnd() * 16, bh = 26 + rnd() * 52, bz = zc + (i % 2 ? 1 : -1) * (160 + rnd() * 110);
    m.box('matte', [0x6f8592, 0x7d93a0, 0x62798a][i % 3], 22 + rnd() * 12, bh, 20 + rnd() * 10, bx, riverY + bh / 2, bz);
  }
  for (let i = 0; i < 6; i++){
    const sx = (i % 2 ? 1 : -1) * (170 + rnd() * 120), sh = 55 + rnd() * 65, sz = zc + (rnd() - 0.5) * (L + 300);
    m.add(G_CONE, 'matte', 0x5f8272, new THREE.Matrix4().compose(new THREE.Vector3(sx, riverY + sh / 2, sz), new THREE.Quaternion(), new THREE.Vector3(150 + rnd() * 80, sh, 150 + rnd() * 80)));
  }
  m.build(group);
  addBallast(group, z0, z1, 0);
  addSleepers(group, z0, z1, 0);
}

/* ============================================================
   도심 / 지상 거리 (해운대·광안 / 동대구 시내) — v3.0 커튼월 타워 · 거리 시설 · 고가 선로
   ============================================================ */
const STREET_Y = -7;
let _towerGlassMats = {};
function addTowerMesh(group, x, z, w, h, d, texKey, cell){
  const GY = STREET_Y;
  const rx = Math.max(1, Math.round(w / (cell || 4.4))), ry = Math.max(1, Math.round(h / (cell || 4.4)));
  const side = repMat(texKey, rx, ry);
  const mesh = new THREE.Mesh(G_BOX, [side, side, ROOF_MAT, ROOF_MAT, side, side]);
  mesh.scale.set(w, h, d); mesh.position.set(x, GY + h / 2, z);
  group.add(mesh);
  return mesh;
}
/* 세련된 커튼월 타워: 포디움 + 수직 핀 + 옥상 설비 + 발광 간판 */
function addCurtainTower(group, m, x, z, w, h, d, texKey, opts){
  opts = opts || {};
  const GY = STREET_Y;
  const rnd = opts.rnd || (() => 0.5);
  // 포디움 (저층부 상가)
  const pd = 3.6;
  if (opts.podium !== false){
    addTowerMesh(group, x, z, w + 3.2, pd, d + 3.2, 'store', 4.6);
    // 발광 간판 띠
    const signCols = [0xe0524a, 0xf0b93c, 0x3fa5e0, 0x46bf7a, 0xffffff];
    const nSign = 3;
    for (let i = 0; i < nSign; i++){
      const sz = z - d / 2 - 1.0 + (i + 0.5) * ((d + 2.0) / nSign);
      const col = signCols[(rnd() * signCols.length) | 0];
      m.box('emit', col, 0.12, 0.44, 1.8, x - w / 2 - 1.56, GY + pd + 0.5, sz);
    }
  }
  // 타워 본체
  addTowerMesh(group, x, z, w, h, d, texKey, opts.cell || 4.2);
  // 수직 핀 (코너 + 전면) — 하늘을 찌르는 느낌
  for (const sxs of [-1, 1]) for (const szs of [-1, 1]){
    m.box('metal', opts.finCol || 0x5f7c8e, 0.32, h, 0.32, x + sxs * (w / 2 - 0.1), GY + h / 2, z + szs * (d / 2 - 0.1));
  }
  // 전면(도로 쪽) 세로 핀
  const nFin = Math.max(2, Math.round(d / 5));
  for (let i = 0; i < nFin; i++){
    const fz = z - d / 2 + (i + 0.5) * (d / nFin);
    m.box('metal', opts.finCol || 0x5f7c8e, 0.14, h - 0.4, 0.14, x - w / 2 - 0.08, GY + h / 2, fz);
  }
  // 옥상 파라펫 + 설비 + 안테나 + 항공장애등
  m.box('matte', 0x8e979e, w + 0.3, 0.6, d + 0.3, x, GY + h + 0.3, z);
  m.box('matte', 0x7b858c, w * 0.5, 2.4, d * 0.45, x, GY + h + 1.8, z - d * 0.05);
  m.box('metal', 0x6a737a, w * 0.28, 1.2, d * 0.25, x, GY + h + 3.2, z + d * 0.12);
  m.cyl('metal', 0x9aa2a8, 0.08, 0.08, 7.0, 6, x, GY + h + 5.6, z);
  m.sph('emit', 0xff3a2a, 0.22, x, GY + h + 9.2, z);
  return GY + h;
}
/* 다층 가로수 */
function addTree(m, x, z, GY, scale, rnd, simple){
  scale = scale || 1;
  const th = (2.2 + rnd() * 1.2) * scale;
  m.cyl('matte', 0x4d3b2a, 0.15 * scale, 0.21 * scale, th, 6, x, GY + th / 2, z);
  // v3.3: 올리브·딥그린 다층 수관 (렌덤 색·스케일·기울기로 자연스럽게)
  const pal = [[0x35552f, 0x42663a, 0x507448], [0x3d5a35, 0x4a6a3c, 0x5a7a48], [0x33502f, 0x3f5e38, 0x4b6c42]][(rnd() * 3) | 0];
  m.put(G_SPH_LOW, 'matte', pal[0], x, GY + th + 1.25 * scale, z, (1.55 + rnd() * 0.55) * scale, (1.3 + rnd() * 0.35) * scale, (1.55 + rnd() * 0.55) * scale);
  m.put(G_SPH_LOW, 'matte', pal[1], x + (rnd() - 0.5) * 1.0 * scale, GY + th + 2.3 * scale, z + (rnd() - 0.5) * 1.0 * scale, (1.2 + rnd() * 0.35) * scale, 1.1 * scale, (1.2 + rnd() * 0.35) * scale);
  m.put(G_SPH_LOW, 'matte', pal[2], x - (rnd() - 0.5) * 0.9 * scale, GY + th + 3.15 * scale, z - (rnd() - 0.5) * 0.9 * scale, (0.85 + rnd() * 0.3) * scale, 0.8 * scale, (0.85 + rnd() * 0.3) * scale);
  if (!simple) m.put(G_SPH_LOW, 'matte', pal[1], x + (rnd() - 0.5) * 1.2 * scale, GY + th + 1.8 * scale, z + (rnd() - 0.5) * 1.2 * scale, 0.85 * scale, 0.8 * scale, 0.85 * scale);
}
function buildCityZone(group, z0, z1, opts){
  opts = opts || {};
  const haeundae = !!opts.haeundae;
  const L = z1 - z0, zc = (z0 + z1) / 2;
  const GY = STREET_Y;
  const rnd = _rng(haeundae ? 9137 : 5521);
  /* v3.2: backward extension (backfill) + station blank/rail-skip ranges */
  const backfill = !!opts.backfill;
  const blankZ = opts.blankZ || [];
  const inBlank = z => { for (let i = 0; i < blankZ.length; i++) if (z >= blankZ[i][0] && z <= blankZ[i][1]) return true; return false; };
  const skipRailZ = opts.skipRailZ || [];
  const subtractRail = (a, b) => { let segs = [[a, b]]; for (const sk of skipRailZ){ segs = segs.flatMap(([p, q]) => (sk[1] > p + 0.5 && sk[0] < q - 0.5) ? [[p, Math.max(p, sk[0])], [Math.min(q, sk[1]), q]].filter(([u, v]) => v - u > 0.5) : [[p, q]]); } return segs; };
  const padZ = opts.padZ !== undefined ? opts.padZ : (backfill ? 30 : 420);
  const dropY = backfill ? 0.07 : 0;

  // 지면
  const ground = new THREE.Mesh(new THREE.BoxGeometry(560, 0.4, L + padZ), repMat('grass', 1.5, 1.2, { color:0x8a948c }));
  ground.material.map.repeat.set(60, (L + padZ) / 10);
  ground.position.set(0, GY - 0.2 - dropY, zc); ground.userData.disposable = true; group.add(ground);

  // 도로 (편도 2차선 × 양방향 = 4차선, x 6.2 .. 20.2)
  const road = new THREE.Mesh(new THREE.BoxGeometry(14, 0.08, L), repMat('road', 1, L / 14));
  road.position.set(13.2, GY + 0.045, zc); road.userData.disposable = true; group.add(road);
  // 인도 + 경계석 + 건물 앞 보도
  const m = new Merger();
  m.box('matte', 0x8f979a, 6.0, 0.16, L, 23.2, GY + 0.08, zc);
  m.box('matte', 0x7e878a, 0.24, 0.22, L, 20.2, GY + 0.11, zc);
  m.box('matte', 0x8f979a, 7.0, 0.16, L, -11.5, GY + 0.08, zc);
  m.box('matte', 0x7e878a, 0.24, 0.22, L, -8.0, GY + 0.11, zc);
  m.box('matte', 0xa4abae, 1.6, 0.2, L, 27.0, GY + 0.1, zc);
  m.box('matte', 0x9aa2a6, 1.8, 0.2, L, -20.0, GY + 0.1, zc);

  // 횡단보도 + 정지선 + 신호등 + 표지판
  for (let z = z0 + 40; z < z1; z += 76){
    for (let i = 0; i < 10; i++) m.box('matte', 0xe6eaea, 0.55, 0.02, 3.4, 7.2 + i * 1.42, GY + 0.092, z);
    m.box('matte', 0xe6eaea, 6.2, 0.02, 0.4, 10.4, GY + 0.092, z - 3.4);
    // 신호등 (오른쪽 인도 → 도로 쪽 캔틸레버 암)
    m.cyl('matte', 0x4d555b, 0.11, 0.13, 5.4, 8, 20.8, GY + 2.7, z + 3.8);
    m.box('metal', 0x4d555b, 6.4, 0.15, 0.15, 17.8, GY + 5.35, z + 3.8);
    m.box('matte', 0x14181b, 0.4, 1.05, 0.34, 14.8, GY + 5.05, z + 3.8);
    for (let k = 0; k < 3; k++) m.cyl(k === 0 ? 'emit' : 'matte', k === 0 ? 0xff3a2a : 0x1c2428, 0.125, 0.125, 0.05, 12, 14.8, GY + 5.4 - k * 0.32, z + 3.98, Math.PI / 2, 0, 0);
    // 보행자 신호등
    m.box('matte', 0x14181b, 0.3, 0.62, 0.26, 20.8, GY + 2.4, z + 3.7);
    m.cyl('emit', 0x37e56a, 0.09, 0.09, 0.04, 10, 20.8, GY + 2.52, z + 3.85, Math.PI / 2, 0, 0);
    // 도로명 표지판
    m.cyl('metal', 0x7a8288, 0.05, 0.05, 3.2, 6, 20.4, GY + 1.6, z - 5);
    m.box('emit', 0x1e63c7, 0.06, 0.42, 1.5, 20.4, GY + 3.35, z - 5);
    m.box('emit', 0xffffff, 0.065, 0.1, 1.1, 20.4, GY + 3.35, z - 5);
  }
  // 가로수 (인도) — 다층
  for (let z = z0 + 8; z < z1; z += 22){
    addTree(m, 25.0 + (rnd() - 0.5) * 0.6, z + rnd() * 2, GY + 0.14, 1.0 + rnd() * 0.15, rnd, true);
  }
  for (let z = z0 + 15; z < z1; z += 28){
    addTree(m, -13.6, z, GY + 0.14, 0.95 + rnd() * 0.15, rnd, true);
  }
  // 가로등 (도로변 — 양방향)
  for (let z = z0 + 20; z < z1; z += 30){
    m.cyl('metal', 0x5f676d, 0.08, 0.11, 7.4, 8, 21.0, GY + 3.8, z);
    m.box('metal', 0x5f676d, 2.8, 0.1, 0.1, 19.75, GY + 7.45, z);
    m.box('metal', 0x4d555b, 0.72, 0.1, 0.3, 18.6, GY + 7.4, z);
    m.box('emit', 0xfff2c8, 0.62, 0.07, 0.24, 18.6, GY + 7.34, z);
    m.cyl('metal', 0x5f676d, 0.08, 0.1, 6.8, 8, -8.4, GY + 3.5, z + 14);
    m.box('metal', 0x5f676d, 2.2, 0.09, 0.09, -7.4, GY + 6.85, z + 14);
    m.box('emit', 0xfff2c8, 0.55, 0.07, 0.22, -6.4, GY + 6.8, z + 14);
  }
  // 버스 정류장 쉘터 (인도, 해운대/도심 공통 2개소)
  for (let k = 0; k < 2; k++){
    const sz = z0 + 90 + k * 210;
    if (sz > z1 - 30) break;
    m.box('metal', 0x59636b, 0.1, 2.5, 5.4, 24.4, GY + 1.4, sz);
    m.box('metal', 0x59636b, 2.0, 0.12, 5.8, 23.6, GY + 2.72, sz);
    m.box('psdglass', 0xffffff, 0.05, 1.9, 5.0, 24.35, GY + 1.55, sz);
    m.box('matte', 0x8a6a42, 0.5, 0.08, 4.2, 24.0, GY + 0.65, sz);
    m.box('metal', 0x7d858a, 0.1, 0.5, 0.12, 24.0, GY + 0.4, sz - 1.7);
    m.box('metal', 0x7d858a, 0.1, 0.5, 0.12, 24.0, GY + 0.4, sz + 1.7);
    m.box('emit', 0x2f7fd6, 0.06, 0.5, 0.5, 25.2, GY + 2.1, sz - 2.6);
    m.box('emit', 0xf2f8ff, 1.4, 0.05, 0.3, 23.6, GY + 2.66, sz);
  }

  // ---- 고가 구조물 (선로 + 승강장 구간은 넓게) ----
  const wideZ0 = opts.wideFrom === undefined ? z1 + 1 : opts.wideFrom;
  m.box('matte', 0x8f979b, 10.8, 0.56, L, 0, -0.70, zc);
  m.box('matte', 0x7c8489, 0.18, 0.62, L, 5.45, -0.72, zc);
  m.box('matte', 0x7c8489, 0.18, 0.62, L, -5.45, -0.72, zc);
  if (wideZ0 < z1){
    const wl = z1 - wideZ0;
    m.box('matte', 0x8a9296, 6.0, 1.5, wl, 8.2, -0.25, wideZ0 + wl / 2);
  }
  // 난간
  for (const [a, b] of subtractRail(z0, z1)){
    const l = b - a, c = (a + b) / 2;
    m.box('metal', 0x8f979c, 0.14, 0.1, l, -5.3, 0.75, c);
    m.box('metal', 0x8f979c, 0.08, 0.08, l, -5.3, 0.28, c);
    for (let z = a; z <= b; z += 3) m.box('metal', 0x7a8288, 0.1, 0.8, 0.12, -5.3, 0.35, z);
  }
  if (wideZ0 > z0 + 2){
    for (const [a, b] of subtractRail(z0, wideZ0)){
      const l = b - a, c = (a + b) / 2;
      m.box('metal', 0x8f979c, 0.14, 0.1, l, 5.3, 0.75, c);
      m.box('metal', 0x8f979c, 0.08, 0.08, l, 5.3, 0.28, c);
      for (let z = a; z < b; z += 3) m.box('metal', 0x7a8288, 0.1, 0.8, 0.12, 5.3, 0.35, z);
    }
  }
  // 교각 (원형 캡 + 26m 간격)
  for (let z = z0 + 10; z < z1; z += 26){
    for (const px of [-2.4, 2.6]){
      m.box('matte', 0x8e969a, 1.4, 6.6, 1.9, px, GY + 3.3, z);
      m.box('matte', 0x7c858a, 1.7, 0.5, 2.2, px, GY + 0.3, z);
      m.cyl('matte', 0x8a9296, 0.85, 0.85, 1.9, 10, px, -1.35, z, Math.PI / 2, 0, 0);
    }
    m.box('matte', 0x7e868a, 9.6, 0.72, 1.8, 0, -0.9, z);
  }

  addTracksToMerger(m, z0, z1);
  const catMZ1 = (wideZ0 < z1) ? Math.min(z1, wideZ0 - 8) : z1;
  addCatenary(m, z0, z1, { pxL: -5.05, pxR: 4.95, mz0: z0, mz1: catMZ1, step: 44 });
  m.build(group, { psdglass: PSD_GLASS_MAT });
  addBallast(group, z0, z1, 0);
  addSleepers(group, z0, z1, 0, false);

  // ---- 건물: 오른쪽 (해운대=커튼월 호텔 타워 / 도심=오피스 타워 + 상가) ----
  const mb = new Merger();
  const bTypes = haeundae ? ['winD', 'winE', 'winF', 'winD'] : ['winA', 'winF', 'winC', 'winA', 'winB'];
  if (backfill){
    // 연장 구간: 먼 배경의 단순 건물 몇 동만 (성능 보존)
    for (let i = 0; i < 4; i++){
      addTowerMesh(group, 34 + i * 14, z0 + 30 + i * 55, 16 + (i % 2) * 6, 18 + (i % 3) * 12, 18, bTypes[i % bTypes.length]);
    }
    addTowerMesh(group, -34, z0 + 70, 18, 22, 20, 'winB');
    addTowerMesh(group, -38, z0 + 165, 16, 30, 18, 'winC');
  }
  let z = z0 + 8;
  while (!backfill && z < z1 + 30){
    const wz = 15 + rnd() * 12;
    if (inBlank(z + wz / 2)){ z += wz + 6; continue; }
    if (haeundae && rnd() < 0.28){ z += wz + 12; continue; }
    const dep = 16 + rnd() * 12;
    const h = haeundae ? (44 + rnd() * 66) : (16 + rnd() * 42);
    const bx = haeundae ? (64 + dep / 2 + rnd() * 8) : (29.5 + dep / 2 + rnd() * 3);
    const texKey = bTypes[(rnd() * bTypes.length) | 0];
    addCurtainTower(group, mb, bx, z + wz / 2, dep, h, wz, texKey, { rnd, finCol: haeundae ? 0x5a7c90 : 0x6a7680, podium: true });
    z += wz + 4 + rnd() * 8;
  }
  // 해운대: 파라다이스/LCT 느낌 초고층 랜드마크 2기
  if (haeundae && !backfill){
    addCurtainTower(group, mb, 88, zc - L * 0.18, 22, 118, 20, 'winE', { rnd, finCol: 0x3f6272, cell: 3.2 });
    addCurtainTower(group, mb, 82, zc + L * 0.2, 18, 96, 18, 'winD', { rnd, finCol: 0x4a6c80, cell: 3.2 });
  }
  // 왼쪽 건물
  z = z0 + 12;
  while (!backfill && z < z1 + 20){
    const wz = 15 + rnd() * 14, dep = 14 + rnd() * 10, h = 12 + rnd() * 36;
    if (inBlank(z + wz / 2)){ z += wz + 8; continue; }
    const texKey = ['winA', 'winB', 'winF', 'winC'][(rnd() * 4) | 0];
    const bx = -(22 + dep / 2 + rnd() * 4);
    if (rnd() < 0.45) addCurtainTower(group, mb, bx, z + wz / 2, dep, h, wz, texKey, { rnd, finCol: 0x6a7680, podium: true });
    else addBuilding(group, bx, z + wz / 2, dep, h, wz, texKey);
    z += wz + 6 + rnd() * 10;
  }
  mb.build(group);
  // 해운대: 바다 · 모래사장 · 산책로
  if (haeundae && !backfill){
    const sea = new THREE.Mesh(new THREE.BoxGeometry(470, 0.14, L + 600), repMat('water', 10, (L + 600) / 60, { color:0xcfe9f5 }));
    sea.position.set(315, GY + 0.2, zc); sea.userData.disposable = true; group.add(sea);
    const beach = new THREE.Mesh(new THREE.BoxGeometry(12, 0.16, L + 100), stdMat(0xe6d7ab, 0.95, 0));
    beach.position.set(73, GY + 0.12, zc); beach.userData.disposable = true; group.add(beach);
    const plaza = new THREE.Mesh(new THREE.BoxGeometry(34, 0.14, L), repMat('plat', 6.2, L / 6));
    plaza.position.set(44, GY + 0.12, zc); plaza.userData.disposable = true; group.add(plaza);
    // 해변 산책로 가로수 + 파라솔 + 벤치
    const m2 = new Merger();
    for (let zz = z0 + 6; zz < z1; zz += 20){
      for (const tx of [30.5, 36.0]) addTree(m2, tx + (rnd() - 0.5) * 0.8, zz + (rnd() - 0.5) * 2, GY + 0.16, 1.0 + rnd() * 0.2, rnd, true);
    }
    for (let zz = z0 + 18; zz < z1; zz += 30){
      // 파라솔 (기둥 + 원뿔 + 의자)
      m2.cyl('matte', 0x8a8f94, 0.045, 0.045, 2.3, 6, 40, GY + 1.25, zz);
      m2.put(G_CONE, 'matte', [0xe0524a, 0xf0b93c, 0x3fa5e0, 0xffffff][(zz | 0) % 4], 40, GY + 2.5, zz, 1.5, 0.6, 1.5);
      m2.box('matte', 0xf0ede6, 1.6, 0.08, 0.5, 40, GY + 0.55, zz + 1.4);
      m2.box('matte', 0x4a5157, 0.1, 0.42, 0.1, 40, GY + 0.35, zz + 1.2);
      m2.box('matte', 0x4a5157, 0.1, 0.42, 0.1, 40, GY + 0.35, zz + 1.6);
      // 벤치
      m2.box('matte', 0xd8d2c4, 0.9, 0.1, 2.2, 34, GY + 0.55, zz + 8);
      m2.box('matte', 0x4a5157, 0.3, 0.4, 0.3, 34, GY + 0.35, zz + 8 - 0.8);
      m2.box('matte', 0x4a5157, 0.3, 0.4, 0.3, 34, GY + 0.35, zz + 8 + 0.8);
    }
    // 방호벽 (바다 쪽) + 난간
    m2.box('matte', 0xc9cdc9, 0.5, 0.9, L + 40, 48.5, GY + 0.45, zc);
    m2.box('metal', 0x8f979c, 0.08, 0.08, L + 40, 48.5, GY + 1.3, zc);
    for (let zz = z0; zz < z1; zz += 6) m2.box('metal', 0x8f979c, 0.08, 0.5, 0.08, 48.5, GY + 1.05, zz);
    m2.build(group);
  }
  // 먼 산 (왼쪽 배경) — v3.3: 숲 수관·바위 능선 텍스처 + 원경 대기 톤의 다층 능선
  for (let i = 0; i < 7; i++){
    const sh = 42 + rnd() * 70;
    const far = i >= 4;
    const cone = new THREE.Mesh(G_CONE, repMat('hill', 3 + (i % 3), 1.6, { color: far ? 0xb4c0b8 : 0x93a290 }));
    cone.scale.set(115 + rnd() * 75, sh, 115 + rnd() * 75);
    cone.rotation.y = rnd() * 3.14;
    cone.position.set((far ? -350 : -255) - rnd() * 70, GY + sh / 2 - 2.5, zc + (i - 3) * (L / 3.0) + (rnd() - 0.5) * 60);
    group.add(cone);
  }
}

/* ============================================================
   철도 건널목 (지상·경부선) — 차단기 · 적등 교대 점멸 · 경종 · 대기 자동차
   ============================================================ */
const XR_MATS = {
  on: new THREE.MeshBasicMaterial({ color: 0xff2a1e, toneMapped: false }),
  off: new THREE.MeshBasicMaterial({ color: 0x2a1212 })
};
function makeStripedBarMerger(len, thick){
  const m = new Merger();
  const seg = 0.62, n = Math.ceil(len / seg);
  for (let i = 0; i < n; i++){
    const l = Math.min(seg, len - i * seg);
    m.box('matte', i % 2 ? 0x16181a : 0xf2c21b, thick, thick * 1.4, l, 0, 0, i * seg + l / 2);
  }
  m.box('metal', 0x8f979c, thick * 1.5, thick * 1.7, 0.34, 0, 0, 0.1);
  return m;
}
function buildLevelCrossing(group, cz, GY, seed){
  const W = 7.4;
  const m = new Merger();
  // 도로 (x축 방향으로 선로를 가로지름)
  m.box('matte', 0x3a4046, 66, 0.08, W, 0, GY + 0.045, cz - 0.01);
  for (const sx of [-1, 1]){
    for (let k = 0; k < 6; k++) m.box('matte', 0xe6eaea, 1.1, 0.02, 0.14, sx * (7.8 + k * 2.4), GY + 0.095, cz);
    m.box('matte', 0xe6eaea, 0.3, 0.02, W * 0.46, sx * 6.1, GY + 0.095, cz - W * 0.24);
    m.box('matte', 0xe6eaea, 0.3, 0.02, W * 0.46, sx * 6.1, GY + 0.095, cz + W * 0.24);
  }
  // 건널목 데크 (목재·고무 패널)
  m.box('matte', 0x4a4038, 5.2, 0.05, W, 0, GY + 0.10, cz);
  for (let i = 0; i < 16; i++) m.box('matte', 0x6a5a4a, 0.16, 0.02, W - 0.3, -2.4 + i * 0.32, GY + 0.13, cz);
  // 차단기 함 + 신호기주 2기
  for (const sx of [-1, 1]){
    m.box('matte', 0xe9c522, 0.5, 1.05, 0.42, sx * 6.3, GY + 0.6, cz - W / 2 - 0.35);
    m.box('matte', 0x16181a, 0.54, 0.2, 0.46, sx * 6.3, GY + 1.06, cz - W / 2 - 0.35);
    const px = sx * 6.3, pz = cz + W / 2 + 0.55;
    m.box('matte', 0x2a3035, 0.16, 4.1, 0.16, px, GY + 2.05, pz);
    for (let k = 0; k < 7; k++) m.box('matte', k % 2 ? 0x16181a : 0xf2c21b, 0.17, 0.32, 0.17, px, GY + 0.4 + k * 0.55, pz);
    m.box('matte', 0x2a3035, 0.98, 0.52, 0.28, px, GY + 3.92, pz);      // 등기구 박스 (적등 2기)
    // 십자 X 표지
    for (const sgn of [-1, 1]){
      m.box('matte', 0xd7352e, 0.07, 0.09, 1.5, px + sgn * 0.10, GY + 3.2, pz, 0.75 * sgn, 0, 0);
      m.box('matte', 0xd7352e, 0.07, 0.09, 1.5, px + sgn * 0.10, GY + 3.2, pz, -0.75 * sgn, 0, 0);
    }
  }
  m.build(group);

  // 안내 표지판 ('철길 건널목')
  const signMat = new THREE.MeshBasicMaterial({ map: makeCrossingSignTexture(), toneMapped: false, side: THREE.DoubleSide });
  for (const sx of [-1, 1]){
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.86), signMat);
    p.position.set(sx * 6.3, GY + 4.65, cz + W / 2 + 0.64); p.rotation.y = sx > 0 ? Math.PI : 0; p.userData.disposable = true; group.add(p);
  }

  // 차단기 암 (동적 — 피벗에서 회전) + 적등 2기
  const armLen = W + 0.5;
  const arms = [], lamps = [];
  for (const sx of [-1, 1]){
    const am = makeStripedBarMerger(armLen, 0.10).build(group);
    am.position.set(sx * 6.3, GY + 1.12, cz - W / 2 - 0.15);
    am.rotation.x = -1.18;
    arms.push(am);
    for (let k = 0; k < 2; k++){
      const lx = sx * (6.3 + (k === 0 ? -0.24 : 0.24));
      const lamp = new THREE.Mesh(G_SPH_LOW, XR_MATS.off);
      lamp.scale.set(0.17, 0.17, 0.17); lamp.position.set(lx, GY + 3.92, cz + W / 2 + 0.72);
      lamp.userData.disposable = false; group.add(lamp);
      const gl = new THREE.Mesh(G_PLANE, new THREE.MeshBasicMaterial({ map: TEX.glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xff3a2a, opacity: 0.0 }));
      gl.scale.set(1.2, 1.2, 1); gl.position.set(lx, GY + 3.92, cz + W / 2 + 0.80); gl.userData.disposable = true; group.add(gl);
      lamps.push({ mesh: lamp, glow: gl, side: k });
    }
  }
  // 건널목 앞 정차한 3D 자동차 (활성 시 대기)
  const cars = [];
  const carDefs = [
    { type: 'sedan', color: 0xe8ebee, x: -8.7, z: cz - 1.8, ry: Math.PI / 2 },
    { type: 'taxi',  color: 0xf39c12, x: -8.9, z: cz + 1.8, ry: Math.PI / 2 },
    { type: 'sedan', color: 0xd8dde2, x: 9.0,  z: cz + 1.8, ry: -Math.PI / 2 },
    { type: 'taxi',  color: 0x2f66b8, x: 8.8,  z: cz - 1.8, ry: -Math.PI / 2 }
  ];
  for (const cd of carDefs){
    const car = buildCarModel(cd.type, cd.color);
    car.traverse(o => { if (o.isMesh) o.userData.disposable = true; });
    car.position.set(cd.x, GY + 0.11, cd.z); car.rotation.y = cd.ry; car.visible = false;
    group.add(car); cars.push(car);
  }
  const cr = { z: cz, arms, lamps, cars, active: false, phase: 0, bellT: 0 };
  WORLD.crossings.push(cr);
  return cr;
}
function updateCrossings(dt){
  if (!WORLD.crossings.length) return;
  for (const c of WORLD.crossings){
    const dist = c.z - G.pos;
    const active = dist > -30 && dist < 240;
    if (active !== c.active){ c.active = active; for (const car of c.cars) car.visible = active; }
    const target = c.active ? 0 : -1.18;
    for (const a of c.arms){
      const rx = a.rotation.x; if (Math.abs(rx - target) > 0.002){ a.rotation.x = rx + Math.sign(target - rx) * Math.min(Math.abs(target - rx), dt * 2.3); }
    }
    if (c.active){
      c.phase += dt;
      const onSide = Math.floor(c.phase / 0.42) % 2;
      for (const L of c.lamps){
        const on = L.side === onSide;
        L.mesh.material = on ? XR_MATS.on : XR_MATS.off;
        L.glow.material.opacity = on ? 0.9 : 0.0;
      }
      c.bellT -= dt;
      if (c.bellT <= 0 && Math.abs(dist) < 200 && S.screen === 'game' && !G.paused && typeof Sound !== 'undefined' && Sound.ready){
        c.bellT = 0.52; Sound.crossBell();
      }
    } else {
      for (const L of c.lamps){ L.mesh.material = XR_MATS.off; L.glow.material.opacity = 0.0; }
    }
  }
}

/* ============================================================
   시골 · 경부선 · KTX 고속선
   ============================================================ */
function buildCountryZone(group, z0, z1, opts){
  opts = opts || {};
  const ktx = !!opts.ktx;
  const L = z1 - z0, zc = (z0 + z1) / 2;
  const GY = -0.5;
  /* v3.2: 역 승강장·역사 구간(skipZ)에서 전차선 전주·울타리·방음벽을 비워 실제 역 구조물과 겹치지 않게 한다 */
  const skipZ = opts.skipZ || [];
  const inSkip = z => { for (let i = 0; i < skipZ.length; i++) if (z >= skipZ[i][0] && z <= skipZ[i][1]) return true; return false; };
  const subtractSkip = (a, b) => { let segs = [[a, b]]; for (const sk of skipZ){ segs = segs.flatMap(([p, q]) => (sk[1] > p + 0.5 && sk[0] < q - 0.5) ? [[p, Math.max(p, sk[0])], [Math.min(q, sk[1]), q]].filter(([u, v]) => v - u > 0.5) : [[p, q]]); } return segs; };
  const padZ = opts.padZ === undefined ? 420 : opts.padZ;
  const dropY = opts.dropY || 0;
  const rnd = (() => { let s = ktx ? 7717 : (opts.seed || 3301); return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; })();

  // 들판
  const ground = new THREE.Mesh(new THREE.BoxGeometry(640, 0.4, L + padZ), repMat('grass', 60, (L + padZ) / 11));
  ground.position.set(0, GY - 0.2 - dropY, zc); ground.userData.disposable = true; group.add(ground);

  const m = new Merger();
  const fieldCols = [0x8fb650, 0xd6c45c, 0x9cbf5e, 0x7aa348, 0xb89c5c, 0x6d9642, 0xc9b850];
  // 논밭 패치 (양옆)
  for (let side of [-1, 1]){
    let z = z0 - 40;
    while (z < z1 + 40){
      const len = 55 + rnd() * 70, w = 26 + rnd() * 44;
      const cx = side * (10 + w / 2 + rnd() * 45);
      m.box('matte', fieldCols[(rnd() * fieldCols.length) | 0], w, 0.06, len, cx, GY + 0.03, z + len / 2);
      z += len + 3 + rnd() * 14;
    }
    // 먼 들판 띠
    m.box('matte', 0x7fa651, 150, 0.05, L + padZ, side * 190, GY + 0.02 - dropY, zc);
  }

  addTracksToMerger(m, z0, z1);

  // 전차선 (카테너리 전주 + 전선)
  for (let z = z0 + 8; z < z1 + 10; z += 46){
    if (inSkip(z)) continue;
    for (const side of [-1, 1]){
      const px = side * 2.95;
      m.box('matte', 0x8f979c, 0.22, 7.6, 0.22, px, GY + 3.8, z);
      m.box('matte', 0x8f979c, 2.7, 0.09, 0.09, px - side * 1.4, GY + 6.55, z);
      m.strut('metal', 0x8f979c, px - side * 2.65, GY + 6.5, z, px - side * 0.25, GY + 7.25, z, 0.06, 0.06);
    }
    m.box('metal', 0x8f979c, 6.2, 0.09, 0.09, 0, GY + 7.3, z);  // 가로 지지대
  }
  // 전선 (궤도 양쪽 위) — 팬터그래프 접촉판 높이(5.92m)와 맞춤
  for (const tx of [0, -3.8]){
    m.box('metal', 0x262b2f, 0.05, 0.055, L, tx, GY + 6.42, zc);      // 전차선
    m.box('metal', 0x33393e, 0.035, 0.04, L, tx, GY + 7.25, zc);       // 조가선
    for (let z = z0 + 8; z < z1; z += 46){
      m.box('metal', 0x33393e, 0.028, 0.83, 0.028, tx, GY + 6.835, z); // 드로퍼
    }
  }

  // 나무들 (다층 활엽수 / 겹층 침엽수)
  const nTrees = Math.floor(L / 30);
  for (let i = 0; i < nTrees; i++){
    const side = rnd() < 0.5 ? -1 : 1, tx = side * (8 + rnd() * 40), tz = z0 + rnd() * L;
    const th = 2.2 + rnd() * 1.4, fr = 1.4 + rnd() * 1.1;
    m.cyl('matte', 0x5a4632, 0.16, 0.24, th, 8, tx, GY + th / 2, tz);
    if (rnd() < 0.55){
      m.put(G_SPH_LOW, 'matte', 0x2f6b3a, tx, GY + th + fr * 0.8, tz, fr * 1.15, fr * 1.05, fr * 1.15);
      m.put(G_SPH_LOW, 'matte', 0x3a7d45, tx + (rnd() - 0.5) * fr, GY + th + fr * 1.7, tz + (rnd() - 0.5) * fr, fr * 0.82, fr * 0.72, fr * 0.82);
    } else {
      m.put(G_CONE, 'matte', 0x2c6437, tx, GY + th + fr * 1.0, tz, fr * 1.2, fr * 1.9, fr * 1.2);
      m.put(G_CONE, 'matte', 0x357244, tx, GY + th + fr * 2.1, tz, fr * 0.9, fr * 1.7, fr * 0.9);
      m.put(G_CONE, 'matte', 0x3f7f4c, tx, GY + th + fr * 3.0, tz, fr * 0.55, fr * 1.3, fr * 0.55);
    }
  }
  // 철길 가드레일/울타리 (시골) — 건널목 구간은 끊어서
  if (!ktx){
    const crossZ = (L > 420) ? [z0 + L * 0.44] : [];
    for (const side of [-1, 1]){
      const fx = side * 5.6;
      let segs = [[z0, z1]];
      for (const cz of crossZ){ segs = segs.flatMap(([a, b]) => (cz > a + 8 && cz < b - 8) ? [[a, cz - 4.6], [cz + 4.6, b]] : [[a, b]]); }
      for (const sg of segs){
        for (const [a, b] of subtractSkip(sg[0], sg[1])){
        const l = b - a; if (l < 2) continue; const c = (a + b) / 2;
        m.box('metal', 0x8d959b, 0.06, 0.07, l, fx, GY + 1.05, c);
        m.box('metal', 0x8d959b, 0.06, 0.07, l, fx, GY + 0.72, c);
        for (let z = a + 2; z < b; z += 4) m.box('matte', 0x6a7278, 0.1, 1.2, 0.1, fx, GY + 0.6, z);
        }
      }
    }
  }
  // 집들 (시골)
  if (!ktx){
    const nH = Math.max(3, Math.floor(L / 210));
    for (let i = 0; i < nH; i++){
      const side = rnd() < 0.5 ? -1 : 1, hx = side * (24 + rnd() * 36), hz = z0 + 40 + i * (L / nH) + rnd() * 40;
      const hw = 6 + rnd() * 2.5, hd = 8 + rnd() * 3, hh = 3.1 + rnd() * 0.8;
      m.box('matte', [0xe6e0d2, 0xd8cfc0, 0xcfd4d8][i % 3], hw, hh, hd, hx, GY + hh / 2, hz);
      m.add(new THREE.ConeGeometry(1,1,4), 'matte', [0x8a3b2e, 0x2f5a8a, 0x54595e][i % 3], new THREE.Matrix4().compose(new THREE.Vector3(hx, GY + hh + 0.9, hz), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 4, 0)), new THREE.Vector3(hw * 0.78, 1.9, hd * 0.78)));
    }
  }
  // 산 능선
  for (let i = 0; i < 9; i++){
    const side = i % 2 ? 1 : -1;
    const mx = side * (230 + rnd() * 180), sh = 60 + rnd() * 90, mz = zc + (rnd() - 0.5) * (L + 500);
    m.add(G_CONE, 'matte', [0x5f8272, 0x6b8e7e, 0x567a6c][i % 3], new THREE.Matrix4().compose(new THREE.Vector3(mx, GY + sh / 2, mz), new THREE.Quaternion(), new THREE.Vector3(180 + rnd() * 110, sh, 180 + rnd() * 110)));
  }
  // KTX: 방음벽 (양쪽)
  if (ktx){
    for (const side of [-1, 1]){
      const bx = side * 5.1;
      for (const [sa, sb] of subtractSkip(z0, z1)){
        for (let z = sa; z < sb - 0.5; z += 8){
          const bl = Math.min(7.8, sb - z);
          m.box('matte', (Math.floor(z / 8) % 2) ? 0x9fb4c4 : 0x86a9c2, 0.12, 3.1, bl, bx, GY + 1.55, z + bl / 2);
          m.box('metal', 0x6f7a82, 0.2, 3.3, 0.2, bx, GY + 1.65, z);
        }
        m.box('metal', 0x5c6770, 0.3, 0.14, sb - sa, bx, GY + 3.16, (sa + sb) / 2);       // 방음벽 상단 캡
        m.box('metal', 0x5c6770, 0.08, 0.08, sb - sa, bx - side * 0.12, GY + 1.2, (sa + sb) / 2);
      }
    }
  } else if (opts.barrier){
    // 시골 구간에도 가끔 짧은 방음벽
    for (let z = z0 + 30; z < z1 - 60; z += 380){
      const bl = 120;
      for (let k = 0; k < bl; k += 8){
        if (inSkip(z + k + 3.9)) continue;
        m.box('matte', 0x9fb4c4, 0.12, 2.6, 7.8, 5.1, GY + 1.3, z + k + 3.9);
        m.box('metal', 0x6f7a82, 0.2, 2.8, 0.2, 5.1, GY + 1.4, z + k);
      }
    }
  }
  // 자동 폐색 신호기 (지상 기둥식 · 3색 연동)
  for (let z = z0 + 70; z < z1 - 20; z += 150){
    addSignalHead(group, -2.1, 3.9, z, { post: true, baseY: GY });
  }
  m.build(group);
  addBallast(group, z0, z1, 0);
  addSleepers(group, z0, z1, 0);
  // 철도 건널목 (지상 경부선 구간)
  if (!ktx && L > 420){
    buildLevelCrossing(group, z0 + L * 0.44, GY, opts.seed || 3301);
  }
}
const DOOR_OFFSETS = [4.5, 13.5, 22.5, 31.5, 40.5, 49.5, 58.5, 67.5];

function buildStation(group, stInfo, stZ0, stZ1, stopAt, platType, lineKind, opts){
  opts = opts || {};
  /* v3.2: 역별 실제 건축 — 물금·동대구는 전용 대규모 역사, 시골 간이역은 테마 빌더로 일원화 */
  if (stInfo.ko === '물금' && typeof buildMulgeumStation === 'function'){ buildMulgeumStation(group, stInfo, stZ0, stZ1, stopAt, lineKind, opts); return; }
  if (stInfo.ko === '동대구' && typeof buildDongdaeguStation === 'function'){ buildDongdaeguStation(group, stInfo, stZ0, stZ1, stopAt, lineKind, opts); return; }
  const under = platType === 'plat_under', over = platType === 'plat_over';
  if (!under && !over && typeof buildCountryStationArch === 'function'){ buildCountryStationArch(group, stInfo, stZ0, stZ1, stopAt, lineKind, opts); return; }
  const L = stZ1 - stZ0, zc = (stZ0 + stZ1) / 2;
  const isDep = !!opts.isDeparture;
  WORLD.theme = stInfo.ko;
  const m = new Merger();
  const signKind = (lineKind === 'mug' || lineKind === 'ktx') ? 'country' : 'metro';
  const signTex = makeSignTexture(stInfo.ko, stInfo.en, signKind);
  WORLD.tempTextures.push(signTex);
  const signMat = new THREE.MeshBasicMaterial({ map: signTex, toneMapped: false, side: THREE.DoubleSide });

  const doorZs = DOOR_OFFSETS.map(d => stopAt - d);   // 내림차순 → 오름차순 정렬
  const doorsSorted = doorZs.slice().sort((a, b) => a - b);
  const hasPSD = under || over;
  const STH = (under && typeof ST_THEME !== 'undefined') ? ST_THEME[stInfo.ko] : null;
  const platformBackX = under ? ((STH && STH.backX) || 11.0) : over ? 10.4 : 6.9;
  const bandCol = (STH && STH.band) || 0x3cb44a;
  const bandCol2 = (STH && STH.band2) || 0x2a9a3c;
  const wallTint = STH && STH.wallTint;
  const ceilY = (STH && STH.ceilY) || 7.12;

  // ---------- 승강장 바닥 ----------
  const platW = platformBackX - 1.95;
  const slab = new THREE.Mesh(new THREE.BoxGeometry(platW, 0.45, L), repMat('plat', platW / 5.5, L / 5.5));
  slab.position.set(1.95 + platW / 2, 0.775, zc); slab.userData.disposable = true; group.add(slab);
  // 승강장 앞면 (고가역은 하부까지 길게 내려 도상·상판 틈새를 가린다)
  m.box('matte', 0x4a5359, 0.22, over ? 1.7 : 1.12, L, 1.84, over ? -0.27 : 0.0, zc);
  // 안전선 · 점자블록
  m.box('matte', 0xe8ecec, 0.12, 0.012, L, 2.12, 1.008, zc);
  const tactile = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.02, L), repMat('tactile', 1, L / 0.65));
  tactile.position.set(2.42, 1.012, zc); tactile.userData.disposable = true; group.add(tactile);

  // ---------- 스크린도어 (PSD) ----------
  if (hasPSD){
    const px = 2.10;
    // 상단 초록 밴드
    m.box('metal', 0x189a4c, 0.14, 0.36, L - 1.6, px, 3.3, zc);
    // 상·하단 레일
    m.box('metal', 0x5f676d, 0.12, 0.12, L - 2, px, 3.1, zc);
    m.box('metal', 0x5f676d, 0.1, 0.1, L - 2, px, 1.03, zc);
    // 고정 유리 패널 (문 모듈 사이)
    let cursor = stZ0 + 1.2;
    for (const dz of doorsSorted){
      const segEnd = dz - 0.8;
      if (segEnd - cursor > 0.2){
        m.box('psdglass', 0xffffff, 0.04, 2.0, segEnd - cursor, px, 2.06, (cursor + segEnd) / 2);
      }
      cursor = dz + 0.8;
    }
    if (stZ1 - 1.2 - cursor > 0.2) m.box('psdglass', 0xffffff, 0.04, 2.0, (stZ1 - 1.2) - cursor, px, 2.06, (cursor + stZ1 - 1.2) / 2);
    // 기둥 (고정 패널 분할)
    for (let z = stZ0 + 1.2; z <= stZ1 - 1.2; z += 4.5){
      const nearDoor = doorsSorted.some(dz => Math.abs(z - dz) < 1.1);
      if (!nearDoor) m.box('metal', 0x6a7278, 0.1, 2.08, 0.1, px, 2.06, z);
    }
    // 문 모듈 프레임
    for (const dz of doorsSorted){
      for (const k of [-1, 1]){
        m.box('metal', 0x6a7278, 0.12, 2.1, 0.12, px, 2.06, dz + k * 0.8);
      }
      m.box('metal', 0x6a7278, 0.12, 0.14, 1.72, px, 3.06, dz);
      // PSD 슬라이딩 문짝 (동적) — 문 프레임은 그대로
      for (const k of [-1, 1]){
        const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.045, 1.98, 0.74), PSD_DOOR_MAT);
        leaf.position.set(px, 2.05, dz + k * 0.37);
        group.add(leaf);
        WORLD.psdDoors.push({ mesh: leaf, baseZ: dz + k * 0.37, dir: k });
      }
    }
    // PSD 상단 초록 노선도 스트립 (반복 텍스처)
    {
      const stripTex = makePsdStripTexture(stInfo.ko).clone(); stripTex.needsUpdate = true;
      stripTex.wrapS = THREE.RepeatWrapping; stripTex.repeat.set(Math.max(1, Math.round((L - 1.8) / 13)), 1);
      WORLD.tempTextures.push(stripTex);
      const stripMat = new THREE.MeshBasicMaterial({ map: stripTex, toneMapped: false });
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(L - 1.8, 0.34), stripMat);
      strip.position.set(px + 0.076, 3.3, zc); strip.rotation.y = Math.PI / 2; strip.userData.disposable = true; group.add(strip);
      const stripB = new THREE.Mesh(new THREE.PlaneGeometry(L - 1.8, 0.34), stripMat);
      stripB.position.set(px - 0.076, 3.3, zc); stripB.rotation.y = -Math.PI / 2; stripB.userData.disposable = true; group.add(stripB);
    }
    // PSD 상단 스크롤 LED 전광판 ('곧 열차가 들어옵니다' — 깜빡이며 좌우 스크롤)
    if (under){
      const ledTex = makeScrollLedTexture();
      const reps = Math.max(1, Math.round((L - 3) / 14));
      ledTex.repeat.set(reps, 1);
      WORLD.tempTextures.push(ledTex);
      const ledMat = new THREE.MeshBasicMaterial({ map: ledTex, toneMapped: false, transparent: true });
      WORLD.ledScroll = { tex: ledTex, mat: ledMat };
      m.box('matte', 0x0c1013, 0.18, 0.38, L - 2.2, 2.10, 3.76, zc);
      for (const sgn of [1, -1]){
        const lp = new THREE.Mesh(new THREE.PlaneGeometry(L - 2.6, 0.28), ledMat);
        lp.position.set(2.10 + sgn * 0.095, 3.76, zc); lp.rotation.y = sgn > 0 ? Math.PI / 2 : -Math.PI / 2; lp.userData.disposable = true; group.add(lp);
      }
    }
  }

  // ---------- 역명판 ----------
  function addSignPlane(w, h, x, y, z, ry){
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), signMat);
    p.position.set(x, y, z); p.rotation.y = ry; group.add(p);
    return p;
  }
  if (under){
    // ---- 뒷벽: 고해상도 타일 + 노선 리본 띠 (기본 3CB44A / 테마별 색) ----
    const wallMat = wallTint ? repMat('tile', L / 3.2, 7.4 / 2.6, { color: wallTint }) : repMat('tile', L / 3.2, 7.4 / 2.6);
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(L, 7.4), wallMat);
    wall.position.set(platformBackX, 4.2, zc); wall.rotation.y = -Math.PI / 2; wall.userData.disposable = true; group.add(wall);
    m.box('matte', bandCol, 0.07, 0.46, L, platformBackX - 0.045, 2.72, zc);
    m.box('gloss', 0xffffff, 0.075, 0.045, L, platformBackX - 0.05, 2.99, zc);
    m.box('matte', bandCol2, 0.065, 0.1, L, platformBackX - 0.05, 3.08, zc);
    m.box('matte', 0x37424a, 0.08, 0.95, L, platformBackX - 0.05, 1.42, zc);
    m.box('metal', 0xb9c0c5, 0.1, 0.07, L, platformBackX - 0.06, 0.96, zc);      // 걸레받이
    // 역명판 2개 (뒷벽)
    for (const sz of [stopAt - 18, stopAt - 58]){
      m.box('matte', 0x123a24, 0.1, 1.96, 7.7, platformBackX - 0.1, 4.1, sz);
      addSignPlane(7.6, 1.9, platformBackX - 0.16, 4.1, sz, -Math.PI / 2);
      m.box('emit', 0x9fe7b0, 0.06, 0.06, 7.4, platformBackX - 0.14, 5.12, sz);
    }
    // 광고 라이트박스 (뒷벽 — 3개)
    const adCols = [0x2e6fd8, 0xd86a2e, 0x2ea86a, 0xc23a6a];
    let adi = 0;
    for (let z = stZ0 + 24; z < stZ1 - 12; z += 34){
      const ac = adCols[adi % adCols.length];
      m.box('matte', 0x1c2226, 0.12, 1.5, 2.5, platformBackX - 0.12, 4.2, z);
      m.box('emit', ac, 0.05, 1.32, 2.32, platformBackX - 0.19, 4.2, z);
      m.box('emit', 0xf4f7fa, 0.055, 0.34, 2.0, platformBackX - 0.195, 4.62, z);
      m.box('emit', 0xffe27a, 0.055, 0.16, 1.2, platformBackX - 0.195, 3.98, z);
      adi++;
    }
    // ---- 천장: 루버/배플 + 매립 LED 조명열 + 후광 ----
    const ceilW = platformBackX + 6.8, ceilX = (platformBackX - 6.8) / 2;
    m.box('matte', 0x394147, ceilW, 0.25, L + 2, ceilX, ceilY, zc);
    for (let z = stZ0 + 0.8; z < stZ1; z += 1.6){
      m.box('matte', 0x4d5861, ceilW - 1.4, 0.22, 0.1, ceilX, ceilY - 0.2, z);
    }
    for (let z = stZ0 + 4.5; z < stZ1; z += 6){
      for (const lx of (STH && STH.lamps) || [4.6, 7.6, 10.0]){
        if (lx > platformBackX - 1.2) continue;
        m.box('matte', 0x2c343a, 2.1, 0.1, 0.5, lx, ceilY - 0.28, z);
        m.box('emit', 0xf2f8ff, 1.9, 0.06, 0.34, lx, ceilY - 0.335, z);
        const gp = new THREE.PlaneGeometry(2.6, 1.5);
        m.put(gp, 'lamp', null, lx, ceilY - 0.35, z, 1, 1, 1, Math.PI / 2, 0, 0); gp.dispose();
      }
    }
    // ---- 기둥: 원형 느낌 베벨 기둥 + 초록 띠 + 한글 역명판 ----
    const colSignTex = makeColumnSignTexture(stInfo.ko, stInfo.en); WORLD.tempTextures.push(colSignTex);
    const colSignMat = new THREE.MeshBasicMaterial({ map: colSignTex, toneMapped: false });
    for (let z = stZ0 + 9; z < stZ1; z += 18){
      m.box('matte', 0xe2e8e3, 0.8, 5.9, 0.8, 7.6, 3.95, z);
      m.box('gloss', 0xc9d2cb, 0.86, 0.16, 0.86, 7.6, 6.85, z);
      m.box('matte', bandCol, 0.86, 0.5, 0.86, 7.6, 2.72, z);
      m.box('matte', bandCol2, 0.84, 0.1, 0.84, 7.6, 3.04, z);
      for (const sgn of [-1, 1]){
        const cs = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 1.32), colSignMat);
        cs.position.set(7.6 + sgn * 0.405, 4.35, z); cs.rotation.y = sgn > 0 ? Math.PI / 2 : -Math.PI / 2; cs.userData.disposable = true; group.add(cs);
      }
      // 쓰레기통 (기둥 옆)
      m.box('metal', 0x59636b, 0.44, 0.72, 0.44, 8.3, 1.42, z + 2.2);
      m.box('matte', 0x1c2226, 0.46, 0.06, 0.46, 8.3, 1.79, z + 2.2);
      m.box('emit', 0x53e07a, 0.1, 0.05, 0.1, 8.3, 1.83, z + 2.2);
    }
    // ---- 안내 사인 (천장 매다는 방향 표지) ----
    for (let z = stZ0 + 20; z < stZ1 - 10; z += 40){
      m.box('matte', 0x1a2025, 0.08, 0.36, 2.2, 5.2, 5.95, z);
      m.box('emit', 0x3cb44a, 0.085, 0.3, 0.5, 5.2, 5.95, z - 0.8);
      m.box('emit', 0xeef6ff, 0.085, 0.12, 1.0, 5.2, 5.95, z + 0.4);
      for (const hz of [-0.9, 0.9]) m.cyl('metal', 0x8b939a, 0.025, 0.025, 0.9, 6, 5.2, 6.5, z + hz);
    }
    // ---- 벤치 (스테인리스 + 목재 느낌 상판) ----
    for (let z = stZ0 + 18; z < stZ1 - 6; z += 18){
      m.box('matte', 0x8a6a42, 0.56, 0.09, 2.6, 10.2, 1.5, z);
      for (let k = -1; k <= 1; k++) m.box('matte', 0x9c7a4e, 0.56, 0.05, 0.7, 10.2, 1.56, z + k * 0.86);
      m.box('metal', 0x8f979c, 0.1, 0.5, 2.4, 10.48, 1.72, z);
      m.box('metal', 0x7d858a, 0.5, 0.45, 0.14, 10.2, 1.26, z - 1.0);
      m.box('metal', 0x7d858a, 0.5, 0.45, 0.14, 10.2, 1.26, z + 1.0);
    }
    // ---- 다음 열차 LED 전광판 (PSD 상단 위 매다는 양면 LED) ----
    const nDest = (G.route ? G.route.stations[G.route.stations.length - 1].ko : '해운대');
    const ledTex = makeNextTrainLed(nDest); WORLD.tempTextures.push(ledTex);
    const ledMat = new THREE.MeshBasicMaterial({ map: ledTex, toneMapped: false });
    for (const lz of [stopAt - 26, stopAt - 64]){
      m.box('matte', 0x101316, 0.14, 0.5, 1.7, 3.6, 4.55, lz);
      for (const sgn of [-1, 1]){
        const lp = new THREE.Mesh(new THREE.PlaneGeometry(1.56, 0.4), ledMat);
        lp.position.set(3.6 + sgn * 0.075, 4.55, lz); lp.rotation.y = sgn > 0 ? Math.PI / 2 : -Math.PI / 2; lp.userData.disposable = true; group.add(lp);
      }
      for (const hz of [-0.7, 0.7]) m.cyl('metal', 0x8b939a, 0.025, 0.025, 2.0, 6, 3.6, 5.8, lz + hz);
    }
    // ---- 왼쪽 벽 ----
    const lw = new THREE.Mesh(new THREE.PlaneGeometry(L, 7.4), wallTint ? repMat('tile', L / 3.2, 7.4 / 2.6, { color:0xaab4ba }) : repMat('tile', L / 3.2, 7.4 / 2.6, { color:0xaab4ba }));
    lw.position.set(-6.25, 4.2, zc); lw.rotation.y = Math.PI / 2; lw.userData.disposable = true; group.add(lw);
    // 승강장 끝 — 선로를 막는 벽 대신 '열린 터널 포털': 선로가 앞뒤로 뚫려 있어 통과·오버런 가능
    {
      const pH = 7.4, pY = 3.7;
      m.box('matte', 0x8b979c, 0.85, pH, 0.5, -5.82, pY, stZ1);
      m.box('matte', 0x8b979c, 3.7, pH, 0.5, 9.1, pY, stZ1);
      m.box('matte', 0x8b979c, 12.0, 2.0, 0.5, 2.3, 6.42, stZ1);
      m.box('matte', bandCol, 12.0, 0.34, 0.08, 2.3, 5.34, stZ1 - 0.3);
      m.box('matte', 0x2f363b, 0.24, 5.4, 0.62, -5.4, 2.7, stZ1);
      m.box('matte', 0x2f363b, 0.24, 5.4, 0.62, 7.2, 2.7, stZ1);
      for (const lx of [0.5]) m.box('emit', 0xfff2c8, 0.9, 0.08, 0.12, lx, 5.36, stZ1 - 0.34);
    }
    /* v3.2: 지하역 테마 데코 (서면 환승역·전포·수영) */
    if (STH && typeof buildUnderStationDecor === 'function') buildUnderStationDecor(m, group, stInfo, STH, { stZ0, stZ1, stopAt, zc, L, platformBackX, doorsSorted });
  } else if (over){
    // 안전 펜스 (뒤쪽 유리 난간)
    m.box('psdglass', 0xffffff, 0.04, 1.15, L, platformBackX, 1.6, zc);
    for (let z = stZ0 + 1; z <= stZ1; z += 3) m.box('metal', 0x79828a, 0.09, 1.25, 0.09, platformBackX, 1.62, z);
    m.box('metal', 0x8f979c, 0.1, 0.08, L, platformBackX, 2.24, zc);
    // 캐노피 기둥 + 지붕
    for (let z = stZ0 + 8; z < stZ1; z += 15){
      m.box('metal', (STH && STH.col) || 0xb4bcc1, 0.34, 3.3, 0.34, 8.9, 2.65, z);
    }
    m.box('metal', (STH && STH.roof) || 0xd0d5d8, 9.0, 0.18, L + 2, 6.4, 4.4, zc);
    m.box('metal', (STH && STH.band) || 0x189a4c, 0.14, 0.4, L, 2.06, 4.18, zc);   // 앞면 파시아(노선·역 테마 색)
    // 캐노피 조명
    for (let z = stZ0 + 6; z < stZ1; z += 9){
      m.box('emit', 0xf2f8ff, 0.55, 0.06, 1.6, 5.6, 4.29, z);
      m.box('matte', 0x9aa2a8, 0.7, 0.05, 1.9, 5.6, 4.31, z);
    }
    // 역명판: 파시아에 매달기 (양면)
    for (const sz of [stopAt - 16, stopAt - 56]){
      addSignPlane(6.2, 1.32, 2.16, 4.66, sz, -Math.PI / 2);
      const p2 = addSignPlane(6.2, 1.32, 2.16, 4.66, sz, Math.PI / 2); p2.position.x = 2.14;
    }
    // 벤치
    for (let z = stZ0 + 20; z < stZ1 - 8; z += 24){
      m.box('metal', 0x8f979c, 0.5, 0.1, 2.4, 9.7, 1.5, z);
      m.box('matte', 0x4a5157, 0.46, 0.44, 0.16, 9.7, 1.26, z - 0.9);
      m.box('matte', 0x4a5157, 0.46, 0.44, 0.16, 9.7, 1.26, z + 0.9);
    }
    /* v3.2: 고가역 테마 데코 (광안 민트 해변 톤 · 해운대 유리 아치 캐노피) */
    if (typeof buildOverStationDecor === 'function' && ST_THEME[stInfo.ko]) buildOverStationDecor(m, group, stInfo, ST_THEME[stInfo.ko], { stZ0, stZ1, stopAt, zc, L, platformBackX, doorsSorted });
  } else {
    // 시골 간이 승강장
    m.box('matte', 0x1c1c1c, 0.08, 0.02, L, 2.06, 1.01, zc);
    // 역명판 자립 보드 2개
    for (const sz of [stopAt - 14, stopAt - 52]){
      m.box('metal', 0x6f777d, 0.12, 2.9, 0.12, 5.9, 1.45, sz - 2.2);
      m.box('metal', 0x6f777d, 0.12, 2.9, 0.12, 5.9, 1.45, sz + 2.2);
      m.box('matte', 0x12326e, 0.1, 1.4, 5.0, 6.06, 2.55, sz);
      addSignPlane(4.9, 1.24, 5.98, 2.55, sz, -Math.PI / 2);
    }
    // 쉘터
    const shZ = stopAt - 32;
    m.box('matte', 0xd8d2c2, 0.16, 2.5, 6.2, 6.5, 2.25, shZ);            // 뒤 벽
    m.box('matte', 0xd8d2c2, 2.6, 2.5, 0.16, 5.3, 2.25, shZ - 3.1);
    m.box('matte', 0xd8d2c2, 2.6, 2.5, 0.16, 5.3, 2.25, shZ + 3.1);
    m.box('metal', 0x2a5aa8, 3.4, 0.18, 7.0, 5.2, 3.58, shZ);             // 지붕
    m.box('emit', 0xf2f8ff, 0.3, 0.06, 3.2, 4.6, 3.46, shZ);
    m.box('metal', 0x8f979c, 0.5, 0.1, 2.8, 6.05, 1.5, shZ);
    m.box('matte', 0x4a5157, 0.46, 0.44, 0.16, 6.05, 1.26, shZ - 1.0);
    m.box('matte', 0x4a5157, 0.46, 0.44, 0.16, 6.05, 1.26, shZ + 1.0);
    // 가로등
    for (let z = stZ0 + 10; z < stZ1; z += 24){
      m.box('metal', 0x5f676d, 0.12, 4.2, 0.12, 4.2, 3.1, z);
      m.box('metal', 0x5f676d, 1.2, 0.08, 0.08, 3.7, 5.15, z);
      m.box('emit', 0xfff2cc, 0.55, 0.12, 0.26, 3.2, 5.1, z);
    }
    // 뒤쪽 울타리
    for (let z = stZ0 + 1; z <= stZ1; z += 2.6){
      m.box('metal', 0x7f8a90, 0.1, 1.3, 0.1, platformBackX, 1.65, z);
    }
    m.box('metal', 0x7f8a90, 0.07, 0.07, L, platformBackX, 2.2, zc);
    m.box('metal', 0x7f8a90, 0.07, 0.07, L, platformBackX, 1.75, zc);
  }

  const mats = { psdglass: PSD_GLASS_MAT, lamp: TEX.lampGlowMat };
  if (under){
    // 지하 승강장 구간 궤도·바닥 (터널 튜브는 승강장 앞에서 끝나므로 여기서 보강)
    m.box('matte', 0x434c52, 8.2, 0.2, L, -2.15, -0.65, zc);
    addTracksToMerger(m, stZ0, stZ1);
  }
  m.build(group, mats);
  if (under){
    addBallast(group, stZ0, stZ1, 0);
    addSleepers(group, stZ0, stZ1, 0, true);
  }
  // 지하역 뒤쪽으로 터널·선로를 섹션 끝까지 이어 준다 (역 뒤가 벽으로 끊기지 않음)
  const secLen = (G.route && G.route.sections[G.secIdx]) ? G.route.sections[G.secIdx].len : stZ1;
  if (under && secLen - stZ1 > 4){
    buildTunnelZone(group, stZ1 + 0.25, secLen);
  }
  // 종점 차막이 버퍼 (섹션 끝 — 실제 차막이 표지); 일반 역은 막지 않음
  if (G.route && G.secIdx === G.route.sections.length - 1 && stZ1 >= secLen - 12){
    const bm = new Merger();
    const bz = secLen - 0.9;
    for (const sx of [-1, 1]){
      bm.box('matte', 0x2b3136, 0.26, 1.25, 0.26, sx * 1.1, 0.6, bz);
      bm.box('emit', 0xff3a2a, 0.2, 0.2, 0.1, sx * 1.1, 1.32, bz + 0.1);
    }
    bm.box('matte', 0xd7352e, 2.9, 0.34, 0.22, 0, 0.95, bz);
    bm.box('matte', 0xf4f6f8, 2.9, 0.16, 0.23, 0, 0.95, bz);
    for (let k = 0; k < 6; k++) bm.box('matte', 0x16181a, 0.2, 0.18, 0.24, -1.05 + k * 0.42, 0.95, bz);
    bm.build(group);
  }

  // ---------- 정차 위치 목표판 (4량 / 6량 / 8량 / 정지) — 한국 철도식 3D 표지 (출발역은 제외) ----------
  if (!isDep) {
    const marks = [['정지', stopAt - 1.5], ['4량', stopAt - 20], ['6량', stopAt - 42], ['8량', stopAt - 64]];
    const mx = under ? 3.15 : (over ? 3.0 : 2.95);
    const baseY = 1.0;
    for (const mk of marks){
      const label = mk[0], mz = mk[1];
      if (mz < stZ0 + 2 || mz > stZ1 - 1.5) continue;
      const tex = makeStopMarkerTexture(label);
      const mm = new Merger();
      mm.cyl('metal', 0xb4bcc2, 0.035, 0.035, 1.62, 8, mx, baseY + 0.81, mz);
      mm.box('matte', 0x20262b, 0.66, 0.84, 0.05, mx, baseY + 1.95, mz);
      mm.box('matte', 0xf2c21b, 0.10, 1.25, 0.062, mx, baseY + 0.62, mz);
      for (let k = 0; k < 4; k++) mm.box('matte', 0x16181a, 0.108, 0.12, 0.066, mx, baseY + 0.12 + k * 0.3, mz);
      mm.build(group);
      const pmat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, side: THREE.DoubleSide });
      const p1 = new THREE.Mesh(new THREE.PlaneGeometry(0.60, 0.75), pmat);
      p1.position.set(mx + 0.031, baseY + 1.95, mz); p1.rotation.y = Math.PI / 2; p1.userData.disposable = true; group.add(p1);
      const p2 = new THREE.Mesh(new THREE.PlaneGeometry(0.60, 0.75), pmat);
      p2.position.set(mx - 0.031, baseY + 1.95, mz); p2.rotation.y = -Math.PI / 2; p2.userData.disposable = true; group.add(p2);
      WORLD.stopMarkers.push({ label, z: mz });
    }
  }
  // ---------- 홈 시그널 (정지선 직후 적신호 — 초과 통과 시 비상제동) — 출발역은 제외 ----------
  if (!isDep) {
    const hz = Math.min(stZ1 - 2, stopAt + 13);
    if (under) addSignalHead(group, -2.1, 4.95, hz, { rod: 1.1 });
    else addSignalHead(group, -2.35, 4.0, hz, { post: true, baseY: over ? STREET_Y : -0.5 });
  }

  // 승강장 대기 시민 (얼굴 없는 3D 사람)
  const nWait = under || over ? 5 : 4;
  for (let i = 0; i < nWait; i++){
    const p = buildPerson();
    const dz = doorsSorted[(i * 3 + 1) % doorsSorted.length];
    p.position.set(2.9 + ((i * 37) % 10) / 10 * 3.6, 1.0, dz + (((i * 53) % 10) / 10 - 0.5) * 5);
    p.rotation.y = -Math.PI / 2 + (((i * 29) % 10) / 10 - 0.5) * 0.7;
    group.add(p);
    WORLD.waiters.push(p);
  }
}

/* ============================================================
   월드 전체 재구축 (섹션 시작 / 점프 시)
   ============================================================ */
function disposeObject(obj){
  if (!obj) return;
  obj.traverse(o => {
    if (o.isInstancedMesh){ try { o.dispose(); } catch(e){} }
    if (o.geometry && o.userData && o.userData.disposable && o.geometry !== G_BOX && o.geometry !== G_CYL && o.geometry !== G_SPH && o.geometry !== G_PLANE && o.geometry !== G_CONE){ try { o.geometry.dispose(); } catch(e){} }
  });
}
function disposeWorld(){
  for (const t of WORLD.tempTextures){ try { t.dispose(); } catch(e){} }
  WORLD.tempTextures = [];
  WORLD.psdDoors = []; WORLD.traffic = []; WORLD.peds = []; WORLD.waiters = []; WORLD.agents = []; WORLD.zones = []; WORLD.waterTex = [];
  WORLD.signals = []; WORLD.crossings = []; WORLD.stopMarkers = []; WORLD.ledScroll = null; WORLD.sparks = null;
  WORLD.theme = ''; WORLD.depKo = ''; WORLD.feat = {}; WORLD.trackMinZ = 0; WORLD.trackMaxZ = 0; WORLD.trainBack = 0;
  if (WORLD.headlight){ try { scene.remove(WORLD.headlight); scene.remove(WORLD.headlight.target); } catch(e){} WORLD.headlight = null; }
  if (WORLD.pass){ try { scene.remove(WORLD.pass.spot); scene.remove(WORLD.pass.spot.target); } catch(e){} }
  WORLD.pass = null; WORLD.passKey = '';
  if (WORLD.group){
    if (WORLD.group.parent) WORLD.group.parent.remove(WORLD.group);
    disposeObject(WORLD.group);
  }
  WORLD.train = null; WORLD.cab = null; WORLD.station = null;
  WORLD._envMode = null;
}

function rebuildWorld(route, secIdx){
  if (typeof camHoldRelease === 'function') camHoldRelease();   // v3.5 노선·구간 전환 시 고정 자동 해제
  disposeWorld();
  const sec = route.sections[secIdx];
  const L = sec.len, stopAt = Math.max(20, L - 30);
  const trainKey = route.trainKey || M.active;
  const dest = route.stations[route.stations.length - 1].ko;
  const stInfo = route.stations[Math.min(secIdx + 1, route.stations.length - 1)];
  const depInfo = (secIdx === 0) ? route.stations[0] : null;   // v3.2: 출발역(구간 시작 z=0)
  const BACK_EXT = (typeof BACK_EXT_V32 !== 'undefined') ? BACK_EXT_V32 : 220;
  WORLD.trainBack = BACK_EXT; WORLD.trackMinZ = -BACK_EXT; WORLD.trackMaxZ = L;
  WORLD.depKo = depInfo ? depInfo.ko : '';
  const lineKind = trainKey === 'mug' ? 'mug' : (trainKey === 'ktx' ? 'ktx' : 'line2');

  WORLD.L = L; WORLD.stopAt = stopAt; WORLD.stationPlat = stInfo.plat; WORLD.station = stInfo;
  const grp = new THREE.Group(); WHOLE_GROUP_REF();
  WORLD.group = grp; scene.add(grp);

  // ---- 열차 ----
  const model = buildTrainModel(trainKey, { dest, cars: consistCars(trainKey) });
  model.group.position.set(0, 0, G.pos);
  grp.add(model.group);
  WORLD.train = model;
  WORLD.trainLen = model.length; WORLD.nCars = model.nCars;
  // v3.3: 창문 시점(객실 창가) — 열차 종류별 승객창 중앙 위치 + 실내 인테리어 리그(카메라 부착)
  {
    const stl = model.style || 'metro';
    WORLD.winZ = stl === 'ktx' ? (-27 - 1.076) : (stl === 'mug' ? (-27 + 1.25) : -27);
    WORLD.winYaw = 0.20; WORLD.winPitch = -0.04;
    if (WORLD.winRig && WORLD.winStyle !== stl){
      try { if (WORLD.winRig.parent) WORLD.winRig.parent.remove(WORLD.winRig); disposeObject(WORLD.winRig); } catch(e){}
      WORLD.winRig = null;
    }
    if (!WORLD.winRig && typeof buildWindowRig === 'function'){
      try { WORLD.winRig = buildWindowRig(stl); WORLD.winRig.visible = false; scene.add(WORLD.winRig); WORLD.winStyle = stl; } catch(e){ window.__winRigErr = String(e); }
    }
  }
  if (model.frontDetails) model.frontDetails.visible = !(S.screen === 'game' && G.cam === 'cab');
  if (model.textures) for (const t of model.textures) WORLD.tempTextures.push(t);
  WORLD.sparks = null;
  if (model.style === 'ktx'){
    // KTX-산천 팬터그래프 스파크 (고속 주행 중 가선 접촉점)
    const sp = new THREE.Group(); sp.position.set(0, 5.86, -16.2);
    model.group.add(sp);
    const sprites = [];
    for (let i = 0; i < 8; i++){
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: 0xbfe4ff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.95 }));
      s.visible = false; s.scale.set(0.5, 0.5, 1); sp.add(s);
      sprites.push({ sprite: s, life: 0, maxLife: 0.2, vx: 0, vy: 0, vz: 0, x: 0, y: 0, z: 0 });
    }
    const core = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: 0xaad4ff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.85 }));
    core.scale.set(1.15, 1.15, 1); sp.add(core);
    WORLD.sparks = { group: sp, sprites, core, nextT: 0.2, alive: 0 };
  }

  // ---- 운전실 내부 ----
  const cab = buildCabInterior(dest, TRAINS[trainKey].color);
  model.group.add(cab.group);
  WORLD.cab = cab;

  // ---- 구간 구역들 ----
  const mix = sec.mix || [[0, 1, sec.scene]];
  const under = stInfo.plat === 'plat_under';
  const zones = [];
  for (let i = 0; i < mix.length; i++){
    zones.push({ z0: mix[i][0] * L, z1: mix[i][1] * L, kind: mix[i][2], last: i === mix.length - 1 });
  }

  // 승강장 영역
  const stZ0 = Math.max(0, stopAt - 92), stZ1 = Math.min(L, stopAt + 20);
  // v3.2: 출발역은 구간 시작 z=0(열차 출발 위치)에 실제 건축 — 뒤쪽 -92m 까지 승강장·역사
  const firstKind = mix[0][2];
  const depOK = !!depInfo && firstKind !== 'bridge' && firstKind !== 'bridge_river' && firstKind !== 'bridge_river';
  const depZ0 = -92, depZ1 = 20;
  const skipZ = [];
  if (depOK) skipZ.push([-BACK_EXT, depZ1]);
  skipZ.push([stZ0 - 4, stZ1]);
  let wideFrom = stZ1 + 1;
  for (let zi = 0; zi < zones.length; zi++){
    const z = zones[zi];
    let z0 = z.z0, z1 = z.z1;
    if (zi === 0 && depOK && depInfo.plat === 'plat_under') z0 = Math.max(z0, depZ1);   // 지하 출발역 앞에서 터널 시작
    if (z.last && under){ z1 = Math.min(z1, stZ0); }    // 지하 승강장 앞에서 터널 종료
    let wf;
    if (z.kind === 'tunnel') buildTunnelZone(grp, z0, Math.max(z0, z1));
    else if (z.kind === 'bridge_river') buildBridgeZone(grp, z0, z1, { steel: 0x2f8a5f, riverY: -9.5, span: 36, archH: 10.5, noPortal0: (zi === 0 && (firstKind === 'bridge_river' || firstKind === 'bridge')) });
    else if (z.kind === 'bridge') buildBridgeZone(grp, z0, z1, { steel: 0x4f7a68, riverY: -11, span: 44, archH: 13, noPortal0: (zi === 0 && (firstKind === 'bridge_river' || firstKind === 'bridge')) });
    else if (z.kind === 'street' || z.kind === 'city'){
      const wideSt = (stInfo.plat === 'plat_over') || stInfo.ko === '동대구';
      wf = (z.last && wideSt) ? stZ0 - 4 : z.z1 + 1;
      wideFrom = wf;
      buildCityZone(grp, z0, z1, { haeundae: z.kind === 'street', wideFrom: wf, skipRailZ: skipZ, padZ: zi === 0 ? 420 : 24, blankZ: stInfo.ko === '동대구' ? [[stZ0 - 110, z1 + 1]] : [] });
    }
    else if (z.kind === 'ktxway') buildCountryZone(grp, z0, z1, { ktx: true, skipZ: skipZ });
    else if (z.kind === 'country') buildCountryZone(grp, z0, z1, { ktx: false, seed: 3301 + zi * 77, barrier: true, skipZ: skipZ });
  }
  // v3.2: 구간 시작 z=0 뒤쪽으로 선로·도상·침목·전차선을 끊김 없이 연속 연장 (열차가 선로 밖 잔디밭에 뜨지 않도록)
  {
    const bz1 = (depOK && depInfo.plat === 'plat_under') ? depZ0 : 0;
    if (firstKind === 'tunnel') buildTunnelZone(grp, -BACK_EXT, bz1, { noClips: true, noSignals: true });
    else if (firstKind === 'bridge_river') buildBridgeZone(grp, -BACK_EXT, bz1, { steel: 0x2f8a5f, riverY: -9.5, span: 36, archH: 10.5, noPortals: true });
    else if (firstKind === 'bridge') buildBridgeZone(grp, -BACK_EXT, bz1, { steel: 0x4f7a68, riverY: -11, span: 44, archH: 13, noPortals: true });
    else if (firstKind === 'street' || firstKind === 'city') buildCityZone(grp, -BACK_EXT, bz1, { haeundae: firstKind === 'street', wideFrom: bz1 + 1, backfill: true });
    else if (firstKind === 'ktxway') buildCountryZone(grp, -BACK_EXT, bz1, { ktx: true, padZ: 20, dropY: 0.07, skipZ });
    else buildCountryZone(grp, -BACK_EXT, bz1, { ktx: false, seed: 3301 + 77, barrier: true, padZ: 20, dropY: 0.07, skipZ });
  }
  // 승강장 구조물 (출발역 + 도착역)
  if (depOK) buildStation(grp, depInfo, depZ0, depZ1, 0, depInfo.plat, lineKind, { isDeparture: true });
  buildStation(grp, stInfo, stZ0, stZ1, stopAt, stInfo.plat, lineKind, {});

  // ---- 열차 전조등 SpotLight ----
  const hl = new THREE.SpotLight(0xfff4d6, IS_SOFTWARE ? 30 : 90, 90, 0.46, 0.6, 1.3);
  hl.position.set(0, 2.4, 0.4); hl.target.position.set(0, 0.8, 42);
  model.group.add(hl); model.group.add(hl.target);
  WORLD.headlight = hl;

  // ---- 거리 교통 · 보행자 ----
  spawnStreetLife(zones);

  // 카메라 스냅
  WORLD.camSnap = true;
  updateDoorsVisual();
}

function WHOLE_GROUP_REF(){ /* placeholder for minifier-free structure */ }

/* ============================================================
   거리 교통(3D 자동차) · 보행자
   ============================================================ */
const CAR_COLORS = [0xe8ebee, 0xb9c0c6, 0x22262b, 0xc0392b, 0x2f66b8, 0x5a7a4a, 0x8a8f94, 0xf0f2f4];
function spawnStreetLife(zones){
  WORLD.traffic = []; WORLD.peds = [];
  const streetZones = zones.filter(z => z.kind === 'street' || z.kind === 'city');
  if (!streetZones.length) return;
  const GY = STREET_Y;
  for (const zn of streetZones){
    const zone = { z0: zn.z0, z1: zn.z1 };
    // 자동차 10대
    const lanes = [
      { x: 8.7,  dir: 1,  speed: 11.5 }, { x: 11.8, dir: 1, speed: 9.2 },
      { x: 14.8, dir: -1, speed: 10.5 }, { x: 17.8, dir: -1, speed: 12.5 }
    ];
    const types = ['sedan','sedan','taxi','sedan','bus','sedan','taxi','sedan','bus','sedan','taxi','sedan'];
    for (let i = 0; i < 12; i++){
      const ln = lanes[i % 4];
      const type = types[i];
      const color = type === 'taxi' ? 0xf39c12 : (type === 'bus' ? 0x2f7fd6 : CAR_COLORS[i % CAR_COLORS.length]);
      const car = buildCarModel(type, color);
      car.traverse(o => { if (o.isMesh) o.userData.disposable = true; });
      car.position.set(ln.x + (type === 'bus' ? 0.15 : 0), GY + 0.09, 0);
      car.rotation.y = ln.dir > 0 ? 0 : Math.PI;
      WORLD.group.add(car);
      WORLD.traffic.push({ group: car, x: ln.x + (type === 'bus' ? 0.15 : 0), zRel: -48 + i * 8 + (i % 3), speed: ln.speed * (0.82 + (i % 3) * 0.13), dir: ln.dir, zone, kind: type });
    }
    // 보행자 10명 (인도 양방향 — 해운대는 산책로 쪽에도)
    const nPed = zn.kind === 'street' ? 10 : 8;
    for (let i = 0; i < nPed; i++){
      const p = buildPerson();
      const px = (zn.kind === 'street' && i >= 6) ? (31 + (i - 6) * 3.2) : (22.3 + (i % 2) * 1.4);
      p.position.set(px, GY + 0.18, 0);
      WORLD.group.add(p);
      WORLD.peds.push({ person: p, x: px, zRel: -38 + i * 8.2, speed: 1.15 + (i % 4) * 0.14, dir: (i % 2 === 0 ? 1 : -1), zone });
    }
  }
}

/* ============================================================
   승하차 에이전트 (3D 사람이 실제로 걸어 내리고/타고)
   ============================================================ */
function clearAgents(){
  for (const a of WORLD.agents){ if (a.person){ disposeObject(a.person); if (a.person.parent) a.person.parent.remove(a.person); } }
  WORLD.agents = []; G.agents = WORLD.agents; G.paxClock = 0;
}
function spawnAgents3D(){
  clearAgents();
  const stopAt = G.stopAt;
  const A = G.aTotal, B = G.bTotal;
  const MAX_A = 8, MAX_B = 8;
  const sxMax = WORLD.stationPlat === 'plat_country' ? 5.1 : 6.3;
  const exMax = WORLD.stationPlat === 'plat_country' ? 5.4 : 6.6;
  const aVis = Math.min(A, MAX_A), bVis = Math.min(B, MAX_B);
  // 실제 편성의 문 위치 사용 (지하철=차량당 4도어 / 무궁화·KTX=차량 양끝 1도어)
  // v3.7: 12량 ZZX-01처럼 승강장(정지점 -90m ~ +19m) 밖의 문은 승하차에서 제외
  const offs = [];
  const rawOffs = (WORLD.train && WORLD.train.doorOffsets && WORLD.train.doorOffsets.length) ? WORLD.train.doorOffsets : DOOR_OFFSETS;
  const secLen = (G.route && G.route.sections[G.secIdx]) ? G.route.sections[G.secIdx].len : stopAt + 30;
  const platZ0 = Math.max(0, stopAt - 90), platZ1 = Math.min(secLen, stopAt + 19);
  let doorPool = rawOffs.filter(o => (stopAt - o) >= platZ0 && (stopAt - o) <= platZ1);
  if (!doorPool.length) doorPool = rawOffs;
  for (const o of doorPool){ if (!offs.some(x => Math.abs(x - o) < 0.2)) offs.push(o); }
  offs.sort((a, b) => a - b);
  const ND = offs.length;
  for (let i = 0; i < A; i++){
    const dz = offs[(i + ((Math.random() * ND) | 0)) % ND];
    const zDoor = stopAt - dz;
    if (i < aVis){
      const p = buildPerson(); p.position.set(0.55, 1.055, zDoor + (Math.random() - 0.5) * 0.5);
      p.rotation.y = Math.PI / 2;
      WORLD.group.add(p);
      const sideDir = Math.random() < 0.5 ? -1 : 1;
      const ex = 3.1 + Math.random() * (exMax - 3.1), ez = zDoor + sideDir * (1.6 + Math.random() * 6.5);
      const pts = [[1.25, 1.055, zDoor], [2.28, 1.0, zDoor], [ex, 1.0, ez]];
      WORLD.agents.push({ type: 'alight', person: p, pts, seg: 0, t: 0, delay: i * 0.3 + Math.random() * 0.16, speed: 2.15 + Math.random() * 0.45, done: false, vis: true });
    } else {
      WORLD.agents.push({ type: 'alight', vis: false, delay: i * 0.3, done: false, t: 0, dur: 1.3 });
    }
  }
  const aEnd = aVis ? (aVis - 1) * 0.3 + 2.0 : 0;
  for (let i = 0; i < B; i++){
    const dz = offs[(i + ((Math.random() * ND) | 0)) % ND];
    const zDoor = stopAt - dz;
    if (i < bVis){
      const sx = 3.0 + Math.random() * (sxMax - 3.0), sz = zDoor + (Math.random() - 0.5) * 6;
      const p = buildPerson(); p.position.set(sx, 1.0, sz);
      p.rotation.y = Math.atan2(2.3 - sx, zDoor - sz);
      WORLD.group.add(p);
      const pts = [[2.42, 1.0, zDoor], [1.3, 1.055, zDoor], [0.35, 1.055, zDoor + (Math.random() - 0.5) * 1.3]];
      WORLD.agents.push({ type: 'board', person: p, pts, seg: 0, t: 0, delay: aEnd * 0.55 + i * 0.28 + Math.random() * 0.16, speed: 2.25 + Math.random() * 0.4, done: false, vis: true });
    } else {
      WORLD.agents.push({ type: 'board', vis: false, delay: aEnd * 0.55 + i * 0.28, done: false, t: 0, dur: 1.2 });
    }
  }
  G.agents = WORLD.agents;
}

function updateAgents3D(dt){
  const arr = WORLD.agents; if (!arr.length) return;
  G.paxClock += dt;
  for (let i = 0; i < arr.length; i++){
    const a = arr[i]; if (a.done) continue;
    if (G.paxClock < a.delay) continue;
    if (!a.vis){
      a.t += dt / (a.dur || 1.3);
      if (a.t >= 1){ a.done = true; onAgentDone(a); }
      continue;
    }
    const p = a.person;
    let remain = a.speed * dt;
    let moved = false;
    while (remain > 0 && a.seg < a.pts.length){
      const tp = a.pts[a.seg];
      const dx = tp[0] - p.position.x, dy = tp[1] - p.position.y, dz = tp[2] - p.position.z;
      const d = Math.hypot(dx, dy, dz);
      if (d < 0.015){ a.seg++; continue; }
      const step = Math.min(d, remain);
      p.position.x += dx / d * step; p.position.y += dy / d * step; p.position.z += dz / d * step;
      p.rotation.y = Math.atan2(dx, dz);
      remain -= step; moved = true;
      if (step >= d - 0.001) a.seg++;
    }
    if (a.seg >= a.pts.length){
      a.done = true; animatePerson(p, dt, false, 0);
      if (a.type === 'alight'){ p.rotation.y = 0.8 + Math.random() * 4.8; }
      else { p.visible = false; }
      onAgentDone(a);
    } else if (moved){
      animatePerson(p, dt, true, a.speed);
    }
  }
}

/* ============================================================
   문 · PSD · 교통 · 물결 · 통과열차 시각 업데이트
   ============================================================ */
const _dm4 = new THREE.Matrix4(), _dq0 = new THREE.Quaternion(), _dv3p = new THREE.Vector3(), _dv3s = new THREE.Vector3();
function updateDoorsVisual(){
  const open = clamp(G.doorT, 0, 1);
  if (WORLD.train && WORLD.train.doors){
    for (const d of WORLD.train.doors){
      const z = d.baseZ + d.dir * 0.70 * open;
      if (d.inst){
        _dv3p.set(d.x, d.y, z); _dv3s.set(d.w, d.h, d.d); _dm4.compose(_dv3p, _dq0, _dv3s);
        d.inst.setMatrixAt(d.idx, _dm4); d.inst.instanceMatrix.needsUpdate = true;
      } else if (d.mesh) d.mesh.position.z = z;
    }
  }
  for (const d of WORLD.psdDoors) d.mesh.position.z = d.baseZ + d.dir * 0.70 * open;
  // 운전실 시점: 열차 외부 앞면 디테일 숨김 / 다른 시점(외부·출입문·자유·타이틀): 항상 표시
  const cabView = (S.screen === 'game' && G.cam === 'cab');
  if (WORLD.train && WORLD.train.frontDetails) WORLD.train.frontDetails.visible = !cabView;
  if (WORLD.cab) WORLD.cab.group.visible = true;
}

let _trafficT = 0;
function updateStreetLife(dt){
  const trainZ = G.pos;
  for (let i = 0; i < WORLD.traffic.length; i++){
    const c = WORLD.traffic[i];
    c.zRel += c.dir * c.speed * dt;
    if (c.zRel > 52) c.zRel -= 104; else if (c.zRel < -52) c.zRel += 104;
    const wz = trainZ + c.zRel;
    c.group.position.z = wz;
    c.group.visible = (wz > c.zone.z0 - 12 && wz < c.zone.z1 + 12);
  }
  for (let i = 0; i < WORLD.peds.length; i++){
    const q = WORLD.peds[i];
    q.zRel += q.dir * q.speed * dt;
    if (q.zRel > 42) q.zRel -= 84; else if (q.zRel < -42) q.zRel += 84;
    const wz = trainZ + q.zRel;
    q.person.position.z = wz;
    q.person.rotation.y = q.dir > 0 ? 0 : Math.PI;
    q.person.visible = (wz > q.zone.z0 - 12 && wz < q.zone.z1 + 12);
    animatePerson(q.person, dt, true, q.speed);
  }
  // 물결 흐름
  for (const t of WORLD.waterTex){ t.offset.y = (t.offset.y + dt * 0.035) % 1; t.offset.x = Math.sin(G.time * 0.25) * 0.02; }
}
function updateWaiters(dt){
  for (const p of WORLD.waiters) animatePerson(p, dt, false, 0);
}
/* PSD 상단 스크롤 LED ('곧 열차가 들어옵니다') + 팬터그래프 스파크 */
function updateStationLed(dt){
  const ls = WORLD.ledScroll; if (!ls) return;
  ls.tex.offset.x = (ls.tex.offset.x + dt * 0.17) % 1;
  const b = (Math.sin(G.time * 4.4) > -0.35) ? 1 : 0.3;
  ls.mat.color.setRGB(b, b, b);
}
function updateSparks(dt){
  const sp = WORLD.sparks; if (!sp) return;
  const kmh = Math.abs(G.vel) * 3.6;
  const fast = kmh > 90 && !G.paused && S.screen === 'game';
  sp.core.visible = fast;
  if (fast) sp.core.material.opacity = 0.4 + 0.55 * Math.abs(Math.sin(G.time * 33) * Math.sin(G.time * 11));
  sp.nextT -= dt;
  if (fast && sp.nextT <= 0){
    sp.nextT = 0.06 + Math.random() * 0.2 + (kmh > 250 ? 0 : 0.1);
    for (const p of sp.sprites){
      if (p.life > 0) continue;
      p.life = 0.15 + Math.random() * 0.22; p.maxLife = p.life;
      p.x = (Math.random() - 0.5) * 0.5; p.y = 0; p.z = (Math.random() - 0.5) * 0.5;
      p.vx = (Math.random() - 0.5) * 3.6; p.vy = 0.5 + Math.random() * 2.4; p.vz = -2.0 - Math.random() * 3.6;
      p.sprite.visible = true; p.sprite.scale.setScalar(0.45 + Math.random() * 0.6);
      if (Sound.ready && Math.random() < 0.4) Sound.spark();
      break;
    }
  }
  let alive = 0;
  for (const p of sp.sprites){
    if (p.life <= 0){ p.sprite.visible = false; continue; }
    p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vy -= 9 * dt;
    const k = Math.max(0, p.life / (p.maxLife || 0.2));
    p.sprite.position.set(p.x, p.y, p.z);
    p.sprite.material.opacity = k * 0.95;
    p.sprite.scale.setScalar(0.35 + (1 - k) * 0.75);
    alive++;
  }
  sp.alive = alive;
}
/* 주/야간 건물 창문 발광 머티리얼 전환 (추） 생성 시 emissiveMap을 미리 물려 재컴파일 없이 전환) */
function applyNightMaterials(night){
  if (!scene) return;
  scene.traverse(o => {
    if (!o.material) return;
    const ms = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of ms){
      if (m.userData && m.userData.nightMap){
        m.map = night ? m.userData.nightMap : m.userData.dayMap;
        if (m.emissive) m.emissive.setScalar(night ? 0.8 : 0.0);
      }
    }
  });
}

/* ============================================================
   통과 열차 (반대편 복선) — 일정 확률로 7300/7400 디젤 + 컨테이너 화차 편성
   ============================================================ */
function ensurePassTrain(){
  const route = G.route; if (!route) return;
  const key = route.trainKey || M.active;
  const isRail = (key === 'mug' || key === 'ktx');
  const chance = isRail ? G.freightChance : G.freightChance * 0.25;
  let useKey = key;
  if (G.freightForce === 'freight') useKey = 'freight';
  else if (G.freightForce === 'train') useKey = key;
  else if (Math.random() < chance) useKey = 'freight';
  if (WORLD.pass && WORLD.passKey === useKey && !WORLD.pass.active) return;
  if (WORLD.pass){ disposeObject(WORLD.pass.group); WORLD.group.remove(WORLD.pass.group); try { scene.remove(WORLD.pass.spot); scene.remove(WORLD.pass.spot.target); } catch(e){} }
  const model = buildTrainModel(useKey, { dest: route.stations[route.stations.length - 1].ko, cars: consistCars(useKey), noCos: true });
  model.group.position.set(-3.8, 0, -999);
  model.group.rotation.y = Math.PI;          // 반대 방향 진행 (코 앞이 -z)
  model.group.visible = false;
  WORLD.group.add(model.group);
  // 큰 전조등 글로우 (다가오는 방향)
  const glowMat = new THREE.MeshBasicMaterial({ map: TEX.glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xfff6d0, opacity: 0.72 });
  const gy = useKey === 'freight' ? 2.35 : 1.85;
  const gx = useKey === 'freight' ? 0.86 : 0.89;
  for (const sx of [-gx, gx]){
    const gl = new THREE.Mesh(G_PLANE, glowMat); gl.scale.set(2.3, 2.3, 1);
    gl.position.set(sx, gy, 0.9); model.group.add(gl);
  }
  const spot = new THREE.SpotLight(0xfff4d0, IS_SOFTWARE ? 40 : 140, 70, 0.5, 0.6, 1.2);
  spot.position.set(0, 2.4, 0); spot.target.position.set(0, 0.5, 30);
  scene.add(spot); scene.add(spot.target);
  spot.visible = false;
  WORLD.passKey = useKey;
  WORLD.pass = { model, group: model.group, spot, rel: 0, active: false, kind: useKey === 'freight' ? 'freight' : 'train', key: useKey };
}
function startPassing3D(){
  ensurePassTrain();
  const p = WORLD.pass; if (!p) return;
  p.active = true; p.rel = 46; p.model.group.visible = true; p.spot.visible = true;
}
function updatePassing3D(dt){
  const p = WORLD.pass; if (!p) return;
  if (G.passing && p.active){
    const prog = clamp(G.passing.t / G.passing.dur, 0, 1);
    // v3.7: 편성 길이(무궁화 5량·ZZX-01 12량)에 관계없이 앞뒤로 완전히 지나가도록 이동 거리를 편성 길이에 맞춘다
    const trainSpan = (p.model && p.model.length ? p.model.length : 54) + (p.model && p.model.style === 'ktx' ? 12.4 : 1.8);
    const startRel = 42, endRel = -(trainSpan + 64);
    const easeP = prog * prog * (3 - 2 * prog);
    p.rel = startRel - easeP * (startRel - endRel);
    p.group.position.set(-3.8, 0, G.pos + p.rel);
    p.spot.position.set(-3.8, 2.4, G.pos + p.rel);
    p.spot.target.position.set(-3.8, 0.6, G.pos + p.rel - 30);
  } else if (p.active){
    p.active = false; p.group.visible = false; p.spot.visible = false;
  }
}

/* ============================================================
   3D 카메라 (운전실 · 외부 · 출입문 · 자유시점[앞/옆/뒤 + 360° 드래그 + 줌])
   ============================================================ */
const FREE = { preset: 'front', az: 0.6, el: 0.16, r: 22, targetY: 2.0, targetZOff: 22 };
/* v3.5 고정(통과 / Pass-by) 카메라 — 누른 순간의 카메라 월드 좌표·시선을 그대로 세워 두고,
   기차만 계속 달려 카메라 앞을 쌩 지나가는 삼각대 촬영 샷. 다시 누르거나 다른 시점을 고르면 해제. */
const CAMHOLD = { on: false, pos: new THREE.Vector3(), target: new THREE.Vector3(), fov: 60, baseCam: '', t0: 0, pos0: 0 };
function camHoldToggle(force){
  const want = (force === undefined) ? !CAMHOLD.on : !!force;
  if (want === CAMHOLD.on) return CAMHOLD.on;
  if (want){
    if (!camera || S.screen !== 'game' || !G.route) return false;
    if (G.cam === 'cab' || G.cam === 'window') setCam('external');   // 차내(운전실·창문)에서는 외부 추격 시점을 그 자리에 세움
    WORLD.camSnap = true; updateCamera3D(0);                          // 지금 보이는 시점 그대로 스냅
    CAMHOLD.on = true; CAMHOLD.baseCam = G.cam;
    CAMHOLD.pos.copy(WORLD.camPos); CAMHOLD.target.copy(WORLD.camTarget); CAMHOLD.fov = camera.fov;
    CAMHOLD.t0 = G.time; CAMHOLD.pos0 = G.pos;
  } else {
    CAMHOLD.on = false; WORLD.camSnap = true;
  }
  if (typeof updateViewSeg === 'function') updateViewSeg();
  if (typeof updateFreeBar === 'function') updateFreeBar();
  if (typeof updateHoldUI === 'function') updateHoldUI();
  if (typeof Sound !== 'undefined' && Sound.blip) Sound.blip(CAMHOLD.on ? 880 : 520, 0.08, 'triangle', 0.1);
  return CAMHOLD.on;
}
function camHoldRelease(){ if (CAMHOLD.on) camHoldToggle(false); }

/* v3.7 편성 길이 기반 자유 시점 파라미터 — 무궁화 5량(90m) · ZZX-01 12량(216m+)도 전체가 화면에 들어오게 */
function freeTrainSpan(){
  const tr = WORLD.train;
  const n = (tr && tr.nCars) || 4;
  const len = (tr && tr.length) || n * 18.0;
  const style = (tr && tr.style) || 'metro';
  const nose = (style === 'ktx') ? ((typeof ZZX_NOSE !== 'undefined' ? ZZX_NOSE.len : 6.2) + 0.35) : 0.9;
  const front = nose, tail = nose;
  const total = len + front + tail;
  const center = front - total / 2;   // 코 앞(0) 기준 열차 중앙 z (음수)
  return { n, len, front, tail, total, center };
}
function freeFitR(halfLen, over, fovDeg){
  const aspect = (camera && camera.aspect) ? camera.aspect : 0.5;
  const vfov = THREE.MathUtils.degToRad(fovDeg || (WORLD.enclosed ? 73 : 60));
  const hfov = 2 * Math.atan(Math.tan(vfov / 2) * aspect);
  const r = (halfLen / Math.max(0.05, Math.tan(hfov / 2))) * 1.05 + (over === undefined ? 8 : over);
  return Math.min(520, Math.max(18, r));
}
/* v3.7 5량·12량 같은 긴 편성을 화면 대각선으로 한 장에 담기 위한 사선 거리 */
function freeLongSideR(sp){
  const aspect = (camera && camera.aspect) ? camera.aspect : 0.5;
  const tanH = Math.tan(THREE.MathUtils.degToRad(60) / 2) * aspect;
  const r = (sp.total * Math.abs(Math.sin(1.12)) * 0.5) / Math.max(0.05, tanH) * 1.02 + 16;
  return Math.min(500, Math.max(40, r));
}
function freePresetParams(preset){
  const enclosed = WORLD.enclosed, nearSt = WORLD.nearStation;
  const kind = WORLD.kind;
  const sp = freeTrainSpan();
  const isLong = sp.n > 4;
  if (enclosed){
    // v3.3: 터널·지하역 안에서는 벽에 끼지 않고 터널 축 방향 대각 구도로 시원하게
    if (preset === 'front') return { az: 0.50, el: 0.10, r: 16, tz: -9, ty: 2.3 };
    if (preset === 'side'){
      if (nearSt) return { az: 1.02, el: 0.26, r: 15, tz: 18, ty: 2.1 };
      return { az: 1.05, el: 0.30, r: 17, tz: 24, ty: 2.1 };
    }
    return { az: Math.PI - 0.35, el: 0.16, r: 16, tz: 50, ty: 2.2 };
  }
  if (preset === 'front'){
    if (isLong) return { az: 0.62, el: 0.13, r: 22, tz: 3, ty: 2.2 };
    return { az: 0.62, el: 0.13, r: 17, tz: 2, ty: 2.2 };
  }
  if (preset === 'side'){
    if (isLong) return { az: 1.12, el: 0.32, r: freeLongSideR(sp) * 0.55, tz: -sp.center, ty: 2.0 };
    if (nearSt) return { az: Math.PI / 2, el: 0.11, r: 20, tz: 22, ty: 2.1 };
    if (kind === 'street') return { az: Math.PI / 2, el: 0.46, r: 52, tz: 22, ty: 1.0 };
    if (kind === 'city') return { az: Math.PI / 2, el: 0.12, r: 24, tz: 22, ty: 2.0 };
    return { az: Math.PI / 2, el: 0.28, r: 34, tz: 22, ty: 2.0 };
  }
  // rear
  if (isLong) return { az: Math.PI - 0.30, el: 0.20, r: 34, tz: sp.len + sp.tail - 4, ty: 2.2 };
  if (nearSt && WORLD.stationPlat !== 'plat_under') return { az: Math.PI + 0.10, el: 0.24, r: 30, tz: 56, ty: 2.2 };
  return { az: Math.PI - 0.38, el: 0.17, r: 24, tz: 56, ty: 2.2 };
}
function setFreePreset(preset){
  computeEnvState();
  const p = freePresetParams(preset);
  FREE.preset = preset; FREE.az = p.az; FREE.el = p.el; FREE.r = p.r; FREE.targetZOff = p.tz; FREE.targetY = p.ty;
}
function freeOrbit(dAz, dEl){
  FREE.az += dAz; FREE.el = clamp(FREE.el + dEl, 0.02, 1.35);
}
function freeZoom(f){
  const maxR = Math.max(78, (WORLD.train ? WORLD.train.length : 72) * 2.6);
  FREE.r = clamp(FREE.r * f, 5, maxR);
}

function computeEnvState(){
  const tr = G.route; if (!tr) return;
  const sec = tr.sections[G.secIdx]; const L = sec.len || 1;
  const frac = clamp(G.pos / L, 0, 1);
  const kind = currentSceneKey(sec, frac);
  const nearSt = (G.pos > L - 140) || G.atStation || G.door !== 'closed';
  const plat = tr.stations[Math.min(G.secIdx + 1, tr.stations.length - 1)].plat;
  const enclosed = (kind === 'tunnel') || (nearSt && plat === 'plat_under' && kind !== 'bridge_river');
  WORLD.kind = kind; WORLD.nearStation = nearSt; WORLD.enclosed = enclosed;
}

const _camDesired = new THREE.Vector3(), _tgtDesired = new THREE.Vector3();
function updateCamera3D(dt){
  if (!camera || !renderer) return;
  computeEnvState();
  const t = G.time;
  const tr = activeTrain();
  const sr = clamp(Math.abs(G.vel) / (tr.maxKmh / 3.6), 0, 1);
  const kind = WORLD.kind, enclosed = WORLD.enclosed, nearSt = WORLD.nearStation;
  let fov = 68;
  const p = G.pos;
  // ---- v3.5 고정(통과) 카메라: 세워 둔 월드 좌표·시선 그대로 — 기차만 지나간다 ----
  if (CAMHOLD.on){
    camera.fov = CAMHOLD.fov; camera.near = 0.05; camera.far = 950;
    camera.position.copy(CAMHOLD.pos); camera.lookAt(CAMHOLD.target); camera.updateProjectionMatrix();
    WORLD.camPos.copy(CAMHOLD.pos); WORLD.camTarget.copy(CAMHOLD.target);
    if (WORLD.winRig && WORLD.winRig.visible) WORLD.winRig.visible = false;
    return;
  }

  if (G.cam === 'cab'){
    fov = 72;
    const bob = Math.sin(t * 9.5) * 0.006 * sr + Math.cos(t * 13) * 0.004 * sr;
    const shakeX = (Math.sin(t * 47) + Math.sin(t * 31)) * 0.004 * sr + (G.shake > 0 ? Math.sin(t * 90) * 0.035 * G.shake : 0);
    const shakeY = (Math.cos(t * 39)) * 0.004 * sr + (G.shake > 0 ? Math.cos(t * 80) * 0.045 * G.shake : 0);
    _camDesired.set(shakeX, 2.6 + bob + shakeY, p - 1.5);
    _tgtDesired.set(shakeX * 0.5, 2.5 + bob * 0.4, p + 50);
    WORLD.camSnap = true;
  } else if (G.cam === 'external'){
    fov = 62;
    if (nearSt){
      if (enclosed){ _camDesired.set(5.6, 3.2, p + 7); _tgtDesired.set(0, 2.25, p - 22); }
      else { _camDesired.set(6.0, 3.0, p + 7); _tgtDesired.set(0, 2.25, p - 22); }
    } else if (enclosed){
      _camDesired.set(5.6, 4.0, p + 2); _tgtDesired.set(0, 2.2, p - 24);
    } else {
      _camDesired.set(10.5, 6.0, p + 8); _tgtDesired.set(0, 2.2, p - 24);
    }
  } else if (G.cam === 'door'){
    fov = 58;
    if (nearSt){
      // 승강장에서 기차 출입문·사람들을 비스듬히 내려다보는 구도 (기둥을 피해 승강장 안쪽에서)
      const dx = WORLD.stationPlat === 'plat_under' ? 5.9 : (WORLD.stationPlat === 'plat_over' ? 5.0 : 4.8);
      _camDesired.set(dx, 2.7, p - 36); _tgtDesired.set(1.2, 1.8, p - 9);
    } else if (enclosed){
      _camDesired.set(4.6, 2.9, p - 20); _tgtDesired.set(0, 2.1, p - 20);
    } else {
      _camDesired.set(8.4, 3.1, p - 20); _tgtDesired.set(0, 2.1, p - 20);
    }
  } else if (G.cam !== 'window'){
    // ---- 자유 시점 ----
    // v3.3: 지하(터널·지하 승강장)에서는 FOV를 넓혀 답답하지 않게 (지상은 60°)
    fov = enclosed ? 73 : 60;
    const tz = p - FREE.targetZOff;
    _tgtDesired.set(0, FREE.targetY, tz);
    const ce = Math.cos(FREE.el), se = Math.sin(FREE.el);
    let cx = Math.sin(FREE.az) * ce * FREE.r;
    let cy = FREE.targetY + se * FREE.r;
    let cz = tz + Math.cos(FREE.az) * ce * FREE.r;
    if (enclosed){
      // 실내(터널·지하 승강장)에서는 카메라가 터널 벽·천장 밖으로 파고들지 않게 클램프
      const maxX = nearSt ? 9.0 : 4.3, minX = nearSt ? -7.6 : -4.6;
      const maxY = nearSt ? 6.0 : 4.6;
      if (cx > maxX) cx = maxX; if (cx < minX) cx = minX;
      if (cy > maxY) cy = maxY; if (cy < 1.1) cy = 1.1;
    } else {
      if (cy < 0.9) cy = 0.9;
    }
    _camDesired.set(cx, cy, cz);
  } else {
    // ---- v3.4: 창문 시점 (객실 창가 — 화면 전체에 시원하게 열린 둥근 고속열차 창문 너머로 바깥 풍경만) ----
    //   카메라를 유리 바로 안쪽(x=1.18 · 외벽 안쪽면 1.29보다 앞)에 두어 벽·기둥·방음벽 상단이 앞을 가리지 않게
    fov = 76;
    const wz = (WORLD.winZ !== undefined ? WORLD.winZ : -28);
    const yaw = (WORLD.winYaw || 0), pit = (WORLD.winPitch || 0);
    const eyeX = 1.18, eyeY = 2.72;
    _camDesired.set(eyeX, eyeY, p + wz);
    const dx = Math.cos(yaw) * Math.cos(pit), dz = Math.sin(yaw) * Math.cos(pit), dy = Math.sin(pit);
    _tgtDesired.set(eyeX + dx * 6, eyeY + dy * 6, p + wz + dz * 6);
    WORLD.camSnap = true;
  }

  camera.fov = fov; camera.near = 0.05; camera.far = 950;
  if (G.cam === 'cab' || G.cam === 'window' || WORLD.camSnap || WORLD.camMode !== G.cam){
    WORLD.camPos.copy(_camDesired); WORLD.camTarget.copy(_tgtDesired); WORLD.camSnap = false; WORLD.camMode = G.cam;
  } else {
    const k = 1 - Math.exp(-dt * 7);
    WORLD.camPos.lerp(_camDesired, k); WORLD.camTarget.lerp(_tgtDesired, k);
  }
  camera.position.copy(WORLD.camPos);
  camera.lookAt(WORLD.camTarget);
  camera.updateProjectionMatrix();
  // 창문 시점: 카메라 부착 실내 인테리어 리그(창틀·커튼·좌석·선반) 위치 동기화
  if (WORLD.winRig){
    const on = (G.cam === 'window');
    if (WORLD.winRig.visible !== on) WORLD.winRig.visible = on;
    if (on){
      WORLD.winRig.position.copy(camera.position); WORLD.winRig.quaternion.copy(camera.quaternion);
      const mk = WORLD.winRig.userData && WORLD.winRig.userData.mask;
      if (mk){
        const D = -mk.position.z;
        const hh = 2 * D * Math.tan((camera.fov * Math.PI / 180) / 2) * 1.03;
        mk.scale.set(hh * camera.aspect, hh, 1);
      }
    }
  }
}

/* ============================================================
   동적 조명 · 안개 · 하늘 · 차량/터널 라이트
   ============================================================ */
const _colOut = new THREE.Color(0xd6ebf7), _colTun = new THREE.Color(0x1a2429), _colSta = new THREE.Color(0x1c2a30);
const _hemiOut = new THREE.Color(0xe8f2ff), _hemiTun = new THREE.Color(0xc9d8e4), _hemiSta = new THREE.Color(0xfff6e8);
const _colOutN = new THREE.Color(0x0a132c), _hemiOutN = new THREE.Color(0x33477a), _sunDay = new THREE.Color(0xfff1d8), _sunNight = new THREE.Color(0x9fb6ee);
const _tmpC1 = new THREE.Color(), _tmpC2 = new THREE.Color(), _tmpC3 = new THREE.Color();
function updateEnvironmentLighting(dt){
  if (!scene || !LIGHTS.hemi) return;
  const p = G.pos, t = G.time;
  const k = 1 - Math.exp(-(dt || 0.016) * 9);
  const enclosed = WORLD.enclosed, nearSt = WORLD.nearStation;
  G.nightF = lerp(G.nightF, G.night ? 1 : 0, k);
  const nf = G.nightF;
  // 태양/달 방향광 — 열차 위치 기준으로 따라감
  LIGHTS.sun.position.set(70, 115, p + 35);
  LIGHTS.sun.target.position.set(0, 0, p + 6);
  LIGHTS.sun.target.updateMatrixWorld();
  if (enclosed){
    const st = nearSt ? _colSta : _colTun;
    scene.fog.color.lerp(st, k);
    scene.fog.density = lerp(scene.fog.density, nearSt ? 0.0052 : 0.0058, k);
    scene.background.lerp(st, k);
    LIGHTS.hemi.intensity = lerp(LIGHTS.hemi.intensity, nearSt ? (1.4 + nf * 0.2) : 3.3, k);
    LIGHTS.hemi.color.lerp(nearSt ? _hemiSta : _hemiTun, k);
    LIGHTS.sun.intensity = lerp(LIGHTS.sun.intensity, nearSt ? 0.7 : 0.24, k);
    LIGHTS.sun.color.lerp(_sunDay, k);
  } else {
    _tmpC1.copy(_colOut).lerp(_colOutN, nf);
    scene.fog.color.lerp(_tmpC1, k);
    let fogD = 0.0011 + nf * 0.0011;
    // v3.7: 긴 편성 전체를 멀리서 보는 자유 시점에서는 안개를 걷어 선명하게
    if (G.cam === 'free' && !CAMHOLD.on && FREE.r > 120) fogD *= clamp(120 / FREE.r, 0.22, 1);
    scene.fog.density = lerp(scene.fog.density, fogD, k);
    scene.background.lerp(_tmpC1, k);
    LIGHTS.hemi.intensity = lerp(LIGHTS.hemi.intensity, lerp(1.35, 0.62, nf), k);
    _tmpC2.copy(_hemiOut).lerp(_hemiOutN, nf);
    LIGHTS.hemi.color.lerp(_tmpC2, k);
    LIGHTS.sun.intensity = lerp(LIGHTS.sun.intensity, lerp(2.85, 0.55, nf), k);
    _tmpC3.copy(_sunDay).lerp(_sunNight, nf);
    LIGHTS.sun.color.lerp(_tmpC3, k);
  }
  // 실내에서는 환경반사(PMREM)를 크게 낮춰 터널이 하늘색으로 뜨지 않게 함 (야외는 반사 선명하게)
  if (WORLD._envMode !== enclosed){
    WORLD._envMode = enclosed;
    const ei = enclosed ? 0.07 : 1.0;
    scene.traverse(o => {
      if (!o.material) return;
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of ms){ if (m.isMeshStandardMaterial && !m.userData._fixedEnv) m.envMapIntensity = ei; }
    });
  }
  // 하늘 셰이더 (구름 흐름 + 주/야간 팔레트·별·달)
  const su = TEX.skyUniforms;
  if (su){
    su.uTime.value = t; su.uNight.value = nf;
    su.cTop.value.setHex(0x2a67b2).lerp(_tmpC1.setHex(0x030716), nf);
    su.cMid.value.setHex(0x76b6e0).lerp(_tmpC1.setHex(0x0a1636), nf);
    su.cHor.value.setHex(0xd9e6ee).lerp(_tmpC1.setHex(0x1b2c55), nf);
    su.cLow.value.setHex(0x93a89c).lerp(_tmpC1.setHex(0x0a1220), nf);
    su.sunCol.value.setHex(0xfff2d0).lerp(_tmpC1.setHex(0xc6d8ff), nf);
    su.sunDir.value.set(lerp(0.48, -0.32, nf), lerp(0.78, 0.58, nf), lerp(0.24, 0.36, nf)).normalize();
  }
  // 하늘 돔을 카메라 위치로
  const sky = scene.getObjectByName('skydome');
  if (sky){ sky.position.set(camera.position.x, 0, camera.position.z); sky.visible = !enclosed; }
  // 열차 전조등 — 야간에는 밝고 강하게
  if (WORLD.headlight) WORLD.headlight.intensity = (IS_SOFTWARE ? 30 : 90) * (enclosed ? 1 : (1 + nf * 1.7));
  const lg = WORLD.train && WORLD.train.lightGlows;
  if (lg) for (const gl of lg) gl.material.opacity = 0.55 + nf * 0.45;
  // 터널/승강장 포인트 라이트 (열차 앞쪽 천장등 위치에 배치 — 터널은 좌우 천장등 열에 맞춰 번갈아)
  if (enclosed){
    const spacing = nearSt ? 22 : 12;
    const kz = Math.round((p + 8) / spacing);
    for (let i = 0; i < LIGHTS.points.length; i++){
      const lt = LIGHTS.points[i];
      const z = (kz + i) * spacing;
      if (nearSt){ lt.position.set(5.0, 5.8, z); lt.intensity = 22 * (0.94 + 0.06 * Math.sin(t * 5 + i)); lt.distance = 40; }
      else {
        lt.position.set(0.5, 6.0, z);
        lt.intensity = 88 * (0.94 + 0.06 * Math.sin(t * 5 + i)); lt.distance = 62;
      }
      lt.color.setHex(0xfff0c8);
    }
  } else {
    for (const lt of LIGHTS.points) lt.intensity = 0;
  }
}

/* ============================================================
   운전실 3D 모니터 · 게이지 · 레버 · 와이퍼 업데이트
   ============================================================ */
let _monT = 0;
function updateCab3D(dt){
  const cab = WORLD.cab; if (!cab) return;
  // 마스콘 레버 회전 (-0.8 .. +0.8)
  const targetAngle = -0.82 + (G.lever / 9) * 1.64;
  cab.lever.rotation.x += (targetAngle - cab.lever.rotation.x) * Math.min(1, dt * 10);
  // 와이퍼 (주행 중 빗질 스윕 — 앞유리를 좌우로 쓸어내림)
  const moving = Math.abs(G.vel) > 0.8;
  const sweep = moving ? (0.55 + Math.sin(G.time * 5.4) * 0.48) : 0.55;
  cab.wiper.rotation.z = sweep;
  if (cab.wiper2) cab.wiper2.rotation.z = -sweep;
  // 게이지 바늘
  const sr = clamp(Math.abs(G.vel) / (activeTrain().maxKmh / 3.6), 0, 1);
  if (cab.gauges.length >= 2){
    cab.gauges[0].rotation.z = lerp(2.2, -2.2, sr);
    const brake = G.lever <= 4 ? [1, 0.85, 0.65, 0.45, 0.25][G.lever] : (G.lever === 5 ? 0.05 : 0);
    cab.gauges[1].rotation.z = lerp(2.2, -2.2, brake);
  }
  // 계기판 캔버스 (10Hz)
  _monT += dt;
  if (_monT > 0.1){ _monT = 0; drawCabMonitor(cab); }
  // 운전실 시점일 때만 캔버스 갱신하면 충분하지만 문열림 등으로 항상 갱신
}
function drawCabMonitor(cab){
  const cv = cab.monCv, g = cv.getContext('2d'), W = cv.width, H = cv.height; // 640 x 400
  const tr = activeTrain(); const route = G.route; if (!route) return;
  const sec = route.sections[G.secIdx];
  const kmh = Math.round(Math.abs(G.vel) * 3.6);
  const over = kmh > sec.limit + 4;
  const stIdx = Math.min(G.secIdx + 1, route.stations.length - 1);
  const st = route.stations[stIdx];
  const dist = Math.max(0, Math.round(G.stopAt - G.pos));
  const LEVERS_TXT = ['EB','B4','B3','B2','B1','N','P1','P2','P3','P4'];
  // ---- 배경 + 그리드 ----
  g.fillStyle = '#06110d'; g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(90,190,125,0.10)'; g.lineWidth = 1;
  for (let x = 0; x < W; x += 32){ g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
  for (let y = 0; y < H; y += 32){ g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  g.strokeStyle = '#2f7a4b'; g.lineWidth = 8; g.strokeRect(4, 4, W - 8, H - 8);
  // ---- 상단 바 ----
  g.fillStyle = '#0f2a1c'; g.fillRect(14, 16, W - 28, 58);
  g.fillStyle = '#8df5a2'; g.font = "700 28px Pretendard, 'Noto Sans CJK KR', sans-serif"; g.textAlign = 'left'; g.textBaseline = 'middle';
  g.fillText('열차제어 모니터 · TCMS', 30, 46);
  g.textAlign = 'right'; g.fillStyle = '#d8ffe3';
  g.fillText(route.name + ' · ' + tr.short, W - 30, 46);

  // ---- 속도 (좌측 대형) ----
  g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  g.fillStyle = over ? '#ff6b5c' : '#7dff9a';
  g.font = "700 172px 'Barlow Condensed', Pretendard, sans-serif";
  g.fillText(String(kmh), 26, 244);
  const sw = g.measureText(String(kmh)).width;
  g.fillStyle = '#a9d7b8'; g.font = "700 38px 'Barlow Condensed', sans-serif";
  g.fillText('km/h', 34 + sw, 244);
  g.fillStyle = over ? '#ff8d80' : '#8fb69b'; g.font = "700 24px Pretendard, 'Noto Sans CJK KR', sans-serif";
  g.fillText('제한 ' + sec.limit + ' km/h', 30, 284);
  // 속도 게이지 바
  const bx = 30, bw = 280, by = 304, bh = 18;
  g.fillStyle = '#0c1c14'; g.fillRect(bx, by, bw, bh);
  const frac = clamp(kmh / Math.max(1, sec.limit * 1.3), 0, 1);
  g.fillStyle = over ? '#ff5a4d' : (kmh > sec.limit * 0.95 ? '#ffc24d' : '#37e56a');
  g.fillRect(bx + 3, by + 3, (bw - 6) * frac, bh - 6);
  g.strokeStyle = '#2c5a3c'; g.lineWidth = 2; g.strokeRect(bx, by, bw, bh);
  // 제한선 마커
  const limX = bx + 3 + (bw - 6) * clamp(sec.limit / Math.max(1, sec.limit * 1.3), 0, 1);
  g.fillStyle = '#ffffff'; g.fillRect(limX - 1.5, by - 6, 3, bh + 12);

  // ---- 다음 역 패널 (우측) ----
  g.fillStyle = '#0f2a1c'; g.fillRect(340, 86, 274, 164);
  g.strokeStyle = '#2c5a3c'; g.lineWidth = 2; g.strokeRect(340, 86, 274, 164);
  g.fillStyle = '#8fb69b'; g.font = "700 22px Pretendard, 'Noto Sans CJK KR', sans-serif"; g.textAlign = 'left'; g.textBaseline = 'middle';
  g.fillText(stIdx === route.stations.length - 1 ? '종착역' : '다음 역', 358, 112);
  g.fillStyle = '#ffffff'; g.font = "900 70px Pretendard, 'Noto Sans CJK KR', sans-serif";
  g.fillText(st.ko, 356, 166);
  g.fillStyle = '#8df5a2'; g.font = "700 30px 'JetBrains Mono', monospace";
  g.fillText(dist + ' m', 358, 222);

  // ---- 하단 4패널: 신호 · 마스콘 · 출입문 · 차호 ----
  const rowY = 268, rowH = 108;
  const panel = (x, w) => { g.fillStyle = '#0c1c14'; g.fillRect(x, rowY, w, rowH); g.strokeStyle = '#224a33'; g.lineWidth = 2; g.strokeRect(x, rowY, w, rowH); };
  // 신호 (v3.1 — 전방 자동 폐색 신호기 실제 연동)
  const nsig = (typeof nextSignalInfo === 'function') ? nextSignalInfo() : null;
  const sigAsp = nsig ? nsig.aspect : (over ? 'r' : 'g');
  const sigCol = sigAsp === 'r' ? '#ff5a4d' : (sigAsp === 'y' ? '#ffc24a' : '#37e56a');
  panel(22, 180);
  g.fillStyle = sigCol; g.beginPath(); g.arc(64, rowY + 48, 22, 0, 6.283); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.arc(58, rowY + 42, 7, 0, 6.283); g.fill();
  g.fillStyle = '#8fb69b'; g.font = "700 18px Pretendard, 'Noto Sans CJK KR', sans-serif"; g.textAlign = 'left'; g.textBaseline = 'middle';
  g.fillText('신호', 36, rowY + 86);
  g.fillStyle = '#d8ffe3'; g.font = "700 26px Pretendard, 'Noto Sans CJK KR', sans-serif";
  g.fillText((sigAsp === 'r' ? '적색' : sigAsp === 'y' ? '황색' : '녹색') + (nsig ? ' ' + Math.max(0, Math.round(nsig.dist)) + 'm' : ''), 98, rowY + 46);
  if (over){ g.fillStyle = '#ff6b5c'; g.font = "700 20px Pretendard, 'Noto Sans CJK KR', sans-serif"; g.fillText('과속!', 98, rowY + 76); }
  // 마스콘
  panel(212, 170);
  g.fillStyle = '#8fb69b'; g.font = "700 20px Pretendard, 'Noto Sans CJK KR', sans-serif"; g.textAlign = 'left';
  g.fillText('마스콘', 228, rowY + 24);
  g.fillStyle = G.lever >= 6 ? '#7dff9a' : (G.lever <= 4 ? '#ffb347' : '#e8f4ea');
  g.font = "700 58px 'Barlow Condensed', sans-serif"; g.fillText(LEVERS_TXT[G.lever], 228, rowY + 68);
  // 출입문
  panel(392, 150);
  g.fillStyle = '#8fb69b'; g.font = "700 20px Pretendard, 'Noto Sans CJK KR', sans-serif";
  g.fillText('출입문', 408, rowY + 24);
  g.fillStyle = G.door === 'closed' ? '#7dff9a' : '#ffd45c'; g.font = "700 36px Pretendard, 'Noto Sans CJK KR', sans-serif";
  g.fillText(G.door === 'closed' ? '잠김' : (G.door === 'open' ? '열림' : '동작'), 408, rowY + 68);
  // 차호 · 날씨/시각
  panel(552, 66);
  g.fillStyle = '#8fb69b'; g.font = "700 16px Pretendard, 'Noto Sans CJK KR', sans-serif"; g.textAlign = 'center';
  g.fillText('차호', 585, rowY + 24);
  g.fillStyle = '#d8ffe3'; g.font = "700 26px 'Barlow Condensed', sans-serif";
  g.fillText(String(tr.short || ''), 585, rowY + 64);
  cab.monTex.needsUpdate = true;
}
