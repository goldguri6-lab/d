/* ============================================================
   WORLD — 3D 월드 빌더 (터널·승강장·도심/거리·교량·시골·KTX)
           + 교통/보행자 · 승하차 에이전트 · 3D 카메라 · 조명/안개
   ============================================================ */
'use strict';

const WORLD = {
  group: null, train: null, cab: null, agents: [], psdDoors: [], zones: [], traffic: [], peds: [], waiters: [],
  enclosed: false, kind: 'tunnel', nearStation: false, L: 0, stopAt: 0, stationPlat: 'plat_under', station: null,
  headlight: null, pass: null, passKey: '', tempTextures: [], waterTex: [], extLight: null,
  camPos: new THREE.Vector3(0, 3, 0), camTarget: new THREE.Vector3(0, 2, 40), camSnap: true, camMode: ''
};
const PS = { SIDE: 58 }; // (reserved)

/* 반복 텍스처 재질 캐시 */
const _repMatCache = {};
function repMat(key, rx, ry, extra){
  const k = key + '|' + rx.toFixed(2) + '|' + ry.toFixed(2) + '|' + (extra ? JSON.stringify(extra) : '');
  if (_repMatCache[k]) return _repMatCache[k];
  const base = TEX.mat[key];
  const t = base.map.clone(); t.needsUpdate = true; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry);
  const m = base.clone(); m.map = t;
  if (extra){
    for (const k in extra){
      if (k === 'color' && typeof extra.color === 'number') m.color.setHex(extra.color);
      else m[k] = extra[k];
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
function addSleepers(group, z0, z1, yBase){
  // 0.8m 간격 반복 침목 — 64m 청크로 나눠 인스턴싱(프러스텀 컬링으로 부담 감소)
  const step = 0.8, chunkLen = 64;
  for (let cz0 = z0; cz0 < z1; cz0 += chunkLen){
    const cz1 = Math.min(z1, cz0 + chunkLen);
    const n = Math.max(1, Math.floor((cz1 - cz0) / step));
    const inst = new THREE.InstancedMesh(G_BOX, SLEEPER_MAT, (n + 1) * 2);
    const mat = new THREE.Matrix4(); let idx = 0;
    for (const tx of [0, -3.8]){
      for (let i = 0; i < n + 1; i++){
        const z = cz0 + i * step + 0.3;
        mat.compose(new THREE.Vector3(tx, (yBase || 0) - 0.16, z), new THREE.Quaternion(), new THREE.Vector3(2.5, 0.14, 0.26));
        inst.setMatrixAt(idx++, mat);
      }
    }
    inst.count = idx; inst.instanceMatrix.needsUpdate = true;
    if (inst.computeBoundingSphere) inst.computeBoundingSphere();
    group.add(inst);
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
   터널 구간
   ============================================================ */
function buildTunnelZone(group, z0, z1){
  const L = z1 - z0, zc = (z0 + z1) / 2;
  if (L < 4) return;
  // 아치형 터널 튜브 (안쪽 면 렌더 → 밖에서 보면 컷어웨이)
  const arch = [
    [7.2,-0.55],[7.2,2.2],[6.9,3.9],[6.0,5.3],[3.7,6.3],[1.7,6.8],[-0.7,6.8],[-2.7,6.3],[-5.0,5.3],[-5.9,3.9],[-6.2,2.2],[-6.2,-0.55]
  ];
  const tubeRaw = ribbonGeometry(arch, z0, z1, 6, 6);
  const tube = new THREE.Mesh(tubeRaw, TEX.mat.wall);
  tube.userData.disposable = true; group.add(tube);

  const m = new Merger();
  // 바닥
  m.box('matte', 0x434c52, 13.4, 0.2, L, 0.5, -0.65, zc);
  addTracksToMerger(m, z0, z1);
  // 양쪽 배수로/점검 통로
  m.box('matte', 0x353d42, 0.9, 0.22, L, -5.7, -0.5, zc);
  m.box('matte', 0x353d42, 0.9, 0.22, L, 6.7, -0.5, zc);
  // 벽면 케이블 트레이 · 배관
  m.box('matte', 0x1d2327, 0.14, 0.12, L, 7.08, 3.45, zc);
  m.box('matte', 0x1d2327, 0.12, 0.1, L, 7.05, 4.05, zc);
  m.box('metal', 0x5d6a72, 0.16, 0.16, L, -6.02, 1.9, zc);
  m.box('metal', 0x4f5b62, 0.12, 0.12, L, -6.05, 2.33, zc);
  // 천장 형광등 스트립 (12m 간격)
  for (let z = z0 + 6; z < z1; z += 12){
    m.box('matte', 0x2c3338, 0.9, 0.1, 4.0, -1.9, 6.63, z);
    m.box('emit', 0xfff2c2, 0.5, 0.06, 3.5, -1.9, 6.56, z);
    m.box('emit', 0xfff2c2, 0.42, 0.05, 2.6, 0.0, 6.78, z);
  }
  // 신호기 (90m 간격, 좌측 벽)
  let sig = 0;
  for (let z = z0 + 40; z < z1; z += 90){
    m.box('matte', 0x15181a, 0.26, 0.62, 0.4, -5.86, 4.35, z);
    m.cyl('metal', 0x2a2d30, 0.09, 0.09, 0.2, 8, -5.7, 4.45, z, 0, 0, Math.PI / 2);
    m.sph('emit', (sig++ % 3 === 2) ? 0xff4a3a : 0x37ff6a, 0.075, -5.62, 4.5, z);
  }
  // 거리 표지판 (흰 사각 + 숫자 대신 띠)
  for (let z = z0 + 70; z < z1; z += 110){
    m.box('matte', 0xdfe5e2, 0.06, 0.34, 0.7, 7.0, 2.0, z);
    m.box('matte', 0x189a4c, 0.065, 0.1, 0.62, 7.0, 2.1, z);
  }
  m.build(group);
  addBallast(group, z0, z1, 0);
  addSleepers(group, z0, z1, 0);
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

  // 물
  const water = new THREE.Mesh(new THREE.BoxGeometry(900, 0.12, L + 600), repMat('water', 22, (L + 600) / 46));
  water.position.set(20, riverY, zc); group.add(water);

  const m = new Merger();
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

  // 교각
  for (let z = z0 + 12; z < z1; z += 38){
    for (const px of [-3.2, 2.4]){
      m.box('matte', 0x8a9296, 1.7, (-1.45) - riverY, 2.3, px, (riverY - 1.45) / 2, z);
    }
    m.box('matte', 0x7e868a, 9.0, 0.9, 2.6, -0.4, -1.55, z);
    m.box('matte', 0x6f777b, 3.0, 0.6, 3.4, -0.4, riverY + 0.35, z);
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
      // 수직재 + 사재
      for (let i = 0; i <= nSeg; i++){
        const u = i / nSeg, zz = z + u * sp, hh = hAt(u);
        m.box('metal', steel, 0.16, hh - tBase, 0.16, tx, (hh + tBase) / 2, zz);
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

  // 양쪽 끝 터널 포털 (콘크리트 입구)
  for (const pz of [z0 - 0.6, z1 + 0.6]){
    m.box('matte', 0x6c757a, 12.4, 8.4, 1.6, 0.5, 3.9, pz + (pz < zc ? -1.2 : 1.2));
    m.box('matte', 0x2b3236, 10.4, 5.6, 1.4, 0.5, 2.6, pz + (pz < zc ? 0.2 : -0.2));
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
   도심 / 지상 거리 (해운대·광안 / 동대구 시내) — 고가 선로 + 도로 + 자동차 + 보행자
   ============================================================ */
const STREET_Y = -7;
function buildCityZone(group, z0, z1, opts){
  opts = opts || {};
  const haeundae = !!opts.haeundae;
  const L = z1 - z0, zc = (z0 + z1) / 2;
  const GY = STREET_Y;
  const rnd = (() => { let s = haeundae ? 9137 : 5521; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; })();

  // 지면
  const ground = new THREE.Mesh(new THREE.BoxGeometry(560, 0.4, L + 420), repMat('grass', 1.5, 1.2, { color:0x8a948c }));
  ground.material.map.repeat.set(60, (L + 420) / 10);
  ground.position.set(0, GY - 0.2, zc); ground.userData.disposable = true; group.add(ground);

  // 도로 (편도 2차선 × 양방향 = 4차선, x 6.2 .. 20.2)
  const road = new THREE.Mesh(new THREE.BoxGeometry(14, 0.08, L), repMat('road', 1, L / 14));
  road.position.set(13.2, GY + 0.045, zc); road.userData.disposable = true; group.add(road);
  // 인도 (오른쪽 x 20.2..26.2, 왼쪽 x -15..-8)
  const m = new Merger();
  m.box('matte', 0x8f979a, 6.0, 0.16, L, 23.2, GY + 0.08, zc);
  m.box('matte', 0x7e878a, 0.22, 0.2, L, 20.2, GY + 0.1, zc);
  m.box('matte', 0x8f979a, 7.0, 0.16, L, -11.5, GY + 0.08, zc);
  m.box('matte', 0x7e878a, 0.22, 0.2, L, -8.0, GY + 0.1, zc);
  // 좌우 건물 앞 보도 (오른쪽 건물 앞 x 26.2..27.4)
  m.box('matte', 0xa4abae, 1.4, 0.2, L, 26.9, GY + 0.1, zc);

  // 횡단보도
  for (let z = z0 + 40; z < z1; z += 76){
    for (let i = 0; i < 10; i++) m.box('matte', 0xe6eaea, 0.55, 0.02, 3.4, 7.2 + i * 1.42, GY + 0.09, z);
  }
  // 도로 위 차선 화살표/정차선 대신 중앙분리 짧은 표시
  // 가로수 (인도)
  for (let z = z0 + 8; z < z1; z += 16){
    const tx = 25.2 + (rnd() - 0.5) * 0.5;
    m.box('matte', 0x5a4632, 0.26, 3.2, 0.26, tx, GY + 1.7, z + rnd() * 2);
    m.add(G_SPH, 'matte', 0x2f6b3a, new THREE.Matrix4().compose(new THREE.Vector3(tx, GY + 4.3, z), new THREE.Quaternion(), new THREE.Vector3(1.7, 2.1, 1.7)));
  }
  for (let z = z0 + 15; z < z1; z += 19){
    const tx = -13.5;
    m.box('matte', 0x5a4632, 0.26, 3.0, 0.26, tx, GY + 1.6, z);
    m.add(G_SPH, 'matte', 0x35703f, new THREE.Matrix4().compose(new THREE.Vector3(tx, GY + 4.0, z), new THREE.Quaternion(), new THREE.Vector3(1.6, 1.9, 1.6)));
  }
  // 가로등 (도로변)
  for (let z = z0 + 20; z < z1; z += 30){
    m.box('metal', 0x5f676d, 0.14, 7.0, 0.14, 21.0, GY + 3.6, z);
    m.box('metal', 0x5f676d, 2.6, 0.1, 0.1, 19.8, GY + 7.05, z);
    m.box('emit', 0xfff2c8, 0.7, 0.12, 0.3, 18.8, GY + 6.98, z);
  }

  // ---- 고가 구조물 (선로 + 승강장 구간은 넓게) ----
  const wideZ0 = opts.wideFrom === undefined ? z1 + 1 : opts.wideFrom;   // 승강장 구간부터 상판 확장
  // 상판 (기본 폭 x -5.4 .. 5.4) — 도상(자갈·침목·레일)이 위로 보이도록 낮춤 / 승강장 구간 확장 x 5.2 .. 11.2
  m.box('matte', 0x8f979b, 10.8, 0.56, L, 0, -0.70, zc);
  m.box('matte', 0x7c8489, 0.18, 0.62, L, 5.45, -0.72, zc);             // 우측 거더 페이셔
  m.box('matte', 0x7c8489, 0.18, 0.62, L, -5.45, -0.72, zc);            // 좌측 거더 페이셔
  if (wideZ0 < z1){
    const wl = z1 - wideZ0;
    m.box('matte', 0x8a9296, 6.0, 1.5, wl, 8.2, -0.25, wideZ0 + wl / 2);   // 승강장 하부 충전
  }
  // 난간 (왼쪽은 전체, 오른쪽은 승강장 없는 구간만)
  m.box('metal', 0x8f979c, 0.14, 0.1, L, -5.3, 0.75, zc);
  for (let z = z0; z <= z1; z += 3) m.box('metal', 0x7a8288, 0.1, 0.8, 0.12, -5.3, 0.35, z);
  if (wideZ0 > z0 + 2){
    const l0 = wideZ0 - z0;
    m.box('metal', 0x8f979c, 0.14, 0.1, l0, 5.3, 0.75, z0 + l0 / 2);
    for (let z = z0; z < wideZ0; z += 3) m.box('metal', 0x7a8288, 0.1, 0.8, 0.12, 5.3, 0.35, z);
  }
  // 교각 (26m 간격)
  for (let z = z0 + 10; z < z1; z += 26){
    for (const px of [-2.4, 2.6]){
      m.box('matte', 0x8e969a, 1.3, 6.7, 1.8, px, GY + 3.35, z);
    }
    m.box('matte', 0x7e868a, 9.4, 0.7, 1.7, 0, -0.9, z);
  }

  addTracksToMerger(m, z0, z1);
  // 전차선 포털 기둥 + 가공전차선 (승강장 구간 전에는 기둥, 전선은 구간 전체)
  const catMZ1 = (wideZ0 < z1) ? Math.min(z1, wideZ0 - 8) : z1;
  addCatenary(m, z0, z1, { pxL: -5.05, pxR: 4.95, mz0: z0, mz1: catMZ1, step: 44 });
  m.build(group);
  addBallast(group, z0, z1, 0);
  addSleepers(group, z0, z1, 0);

  // ---- 건물 ----
  const bTypes = haeundae ? ['winD', 'winB', 'winA', 'winD'] : ['winA', 'winC', 'winB', 'winA', 'winC'];
  // 오른쪽: 해운대는 해변 산책로 뒤(x 62+)에만 호텔 타워, 도심(city)은 도로변(x 28+)에 밀집
  let z = z0 + 8;
  while (z < z1 + 30){
    const wz = 14 + rnd() * 12;               // z 폭
    const dep = 15 + rnd() * 10;              // x 깊이
    const h = haeundae ? (26 + rnd() * 38) : (11 + rnd() * 34);
    const bx = haeundae ? (62 + dep / 2 + rnd() * 8) : (28.5 + dep / 2 + rnd() * 3);
    if (haeundae && rnd() < 0.35){ z += wz + 14; continue; } // 호텔 사이 간격
    addBuilding(group, bx, z + wz / 2, dep, h, wz, bTypes[(rnd() * bTypes.length) | 0]);
    // 옥상 물탱크
    const tank = new THREE.Mesh(G_BOX, ROOF_MAT); tank.scale.set(3, 1.6, 3); tank.position.set(bx, GY + h + 0.8, z + wz / 2 + rnd() * 4 - 2); group.add(tank);
    z += wz + 4 + rnd() * 8;
    if (!haeundae && z > z1 - 30 && rnd() < 0.3) z += 10;
  }
  // 해운대 산책로(플라자) 포장 · 가로수
  if (haeundae){
    const plaza = new THREE.Mesh(new THREE.BoxGeometry(36, 0.14, L), repMat('plat', 6.5, L / 6));
    plaza.position.set(44, GY + 0.12, zc); plaza.userData.disposable = true; group.add(plaza);
    for (let zz = z0 + 6; zz < z1; zz += 13){
      for (const tx of [30.5, 35.5]){
        const off = ((zz * 7 + tx) % 5) - 2;
        m.box('matte', 0x5a4632, 0.26, 3.0, 0.26, tx + off * 0.3, GY + 1.6, zz + off);
        m.add(G_SPH, 'matte', 0x2f6b3a, new THREE.Matrix4().compose(new THREE.Vector3(tx + off * 0.3, GY + 4.0, zz + off), new THREE.Quaternion(), new THREE.Vector3(1.6, 1.9, 1.6)));
      }
    }
    // 파라솔/벤치 느낌의 작은 포인트
    for (let zz = z0 + 20; zz < z1; zz += 34){
      m.box('matte', 0xd8d2c4, 0.9, 0.1, 2.2, 36, GY + 0.55, zz);
      m.box('matte', 0x4a5157, 0.3, 0.4, 0.3, 36, GY + 0.35, zz - 0.8);
      m.box('matte', 0x4a5157, 0.3, 0.4, 0.3, 36, GY + 0.35, zz + 0.8);
    }
  }
  // 왼쪽
  z = z0 + 12;
  while (z < z1 + 20){
    const wz = 15 + rnd() * 14, dep = 14 + rnd() * 10, h = 10 + rnd() * 32;
    addBuilding(group, -(20 + dep / 2 + rnd() * 4), z + wz / 2, dep, h, wz, bTypes[(rnd() * bTypes.length) | 0]);
    z += wz + 6 + rnd() * 10;
  }
  // 해운대: 바다 · 모래사장 (호텔 타워는 위 루프에서 x 62+로 이동됨)
  if (haeundae){
    const sea = new THREE.Mesh(new THREE.BoxGeometry(470, 0.14, L + 600), repMat('water', 10, (L + 600) / 60, { color:0xcfe9f5 }));
    sea.position.set(315, GY + 0.2, zc); sea.userData.disposable = true; group.add(sea);
    const beach = new THREE.Mesh(new THREE.BoxGeometry(12, 0.16, L + 100), stdMat(0xe6d7ab, 0.95, 0));
    beach.position.set(73, GY + 0.12, zc); beach.userData.disposable = true; group.add(beach);
  }
  // 먼 산 (왼쪽 배경)
  for (let i = 0; i < 4; i++){
    const sh = 45 + rnd() * 40;
    const cone = new THREE.Mesh(G_CONE, stdMat(0x5c8070, 0.95, 0));
    cone.scale.set(150, sh, 150); cone.position.set(-260 - rnd() * 60, GY + sh / 2, zc + (i - 1.5) * (L / 3));
    group.add(cone);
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
  const rnd = (() => { let s = ktx ? 7717 : (opts.seed || 3301); return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; })();

  // 들판
  const ground = new THREE.Mesh(new THREE.BoxGeometry(640, 0.4, L + 420), repMat('grass', 60, (L + 420) / 11));
  ground.position.set(0, GY - 0.2, zc); ground.userData.disposable = true; group.add(ground);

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
    m.box('matte', 0x7fa651, 150, 0.05, L + 420, side * 190, GY + 0.02, zc);
  }

  addTracksToMerger(m, z0, z1);

  // 전차선 (카테너리 전주 + 전선)
  for (let z = z0 + 8; z < z1 + 10; z += 46){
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

  // 나무들
  const nTrees = Math.floor(L / 26);
  for (let i = 0; i < nTrees; i++){
    const side = rnd() < 0.5 ? -1 : 1, tx = side * (7 + rnd() * 36), tz = z0 + rnd() * L;
    const th = 2.2 + rnd() * 1.4, fr = 1.4 + rnd() * 1.1;
    m.box('matte', 0x5a4632, 0.3, th, 0.3, tx, GY + th / 2, tz);
    if (rnd() < 0.5) m.add(G_SPH, 'matte', 0x2f6b3a, new THREE.Matrix4().compose(new THREE.Vector3(tx, GY + th + fr * 0.8, tz), new THREE.Quaternion(), new THREE.Vector3(fr, fr * 1.15, fr)));
    else m.add(G_CONE, 'matte', 0x2c6437, new THREE.Matrix4().compose(new THREE.Vector3(tx, GY + th + fr * 1.5, tz), new THREE.Quaternion(), new THREE.Vector3(fr * 1.15, fr * 3.0, fr * 1.15)));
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
      for (let z = z0; z < z1; z += 8){
        const bl = Math.min(7.8, z1 - z);
        m.box('matte', (Math.floor(z / 8) % 2) ? 0x9fb4c4 : 0x86a9c2, 0.12, 3.1, bl, bx, GY + 1.55, z + bl / 2);
        m.box('metal', 0x6f7a82, 0.2, 3.3, 0.2, bx, GY + 1.65, z);
      }
    }
  } else if (opts.barrier){
    // 시골 구간에도 가끔 짧은 방음벽
    for (let z = z0 + 30; z < z1 - 60; z += 380){
      const bl = 120;
      for (let k = 0; k < bl; k += 8){
        m.box('matte', 0x9fb4c4, 0.12, 2.6, 7.8, 5.1, GY + 1.3, z + k + 3.9);
        m.box('metal', 0x6f7a82, 0.2, 2.8, 0.2, 5.1, GY + 1.4, z + k);
      }
    }
  }
  m.build(group);
  addBallast(group, z0, z1, 0);
  addSleepers(group, z0, z1, 0);
}

/* ============================================================
   승강장 (지하 / 지상 / 시골) — 3D PSD · 역명판 · 조명
   ============================================================ */
const DOOR_OFFSETS = [4.5, 13.5, 22.5, 31.5, 40.5, 49.5, 58.5, 67.5];

function buildStation(group, stInfo, stZ0, stZ1, stopAt, platType, lineKind){
  const L = stZ1 - stZ0, zc = (stZ0 + stZ1) / 2;
  const under = platType === 'plat_under', over = platType === 'plat_over';
  const m = new Merger();
  const signKind = (lineKind === 'mug' || lineKind === 'ktx') ? 'country' : 'metro';
  const signTex = makeSignTexture(stInfo.ko, stInfo.en, signKind);
  WORLD.tempTextures.push(signTex);
  const signMat = new THREE.MeshBasicMaterial({ map: signTex, toneMapped: false, side: THREE.DoubleSide });

  const doorZs = DOOR_OFFSETS.map(d => stopAt - d);   // 내림차순 → 오름차순 정렬
  const doorsSorted = doorZs.slice().sort((a, b) => a - b);
  const hasPSD = under || over;
  const platformBackX = under ? 11.0 : over ? 10.4 : 6.9;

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
  }

  // ---------- 역명판 ----------
  function addSignPlane(w, h, x, y, z, ry){
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), signMat);
    p.position.set(x, y, z); p.rotation.y = ry; group.add(p);
    return p;
  }
  if (under){
    // 뒷벽
    const wallMat = repMat('tile', L / 4, 7 / 3.2);
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(L, 7.4), wallMat);
    wall.position.set(platformBackX, 4.2, zc); wall.rotation.y = -Math.PI / 2; wall.userData.disposable = true; group.add(wall);
    m.box('matte', 0x178a45, 0.06, 0.46, L, platformBackX - 0.04, 2.72, zc);
    m.box('matte', 0x37424a, 0.08, 0.9, L, platformBackX - 0.05, 1.45, zc);
    // 역명판 2개 (뒷벽)
    for (const sz of [stopAt - 18, stopAt - 58]){
      addSignPlane(7.6, 1.9, platformBackX - 0.12, 4.1, sz, -Math.PI / 2);
    }
    // 천장
    m.box('matte', 0x394147, 18.0, 0.25, L + 2, 2.3, 7.05, zc);
    for (let z = stZ0 + 5; z < stZ1; z += 9){
      m.box('matte', 0x2f363b, 17.2, 0.3, 0.45, 2.3, 6.82, z);
      m.box('emit', 0xeef6ff, 2.2, 0.07, 1.0, 6.4, 6.78, z);
      m.box('emit', 0xdcecff, 1.8, 0.07, 0.9, -1.2, 6.78, z);
    }
    // 기둥
    for (let z = stZ0 + 9; z < stZ1; z += 18){
      m.box('matte', 0xdfe5e0, 0.72, 5.9, 0.72, 7.6, 3.95, z);
      m.box('matte', 0x189a4c, 0.76, 0.46, 0.76, 7.6, 2.7, z);
    }
    // 벤치
    for (let z = stZ0 + 18; z < stZ1 - 6; z += 18){
      m.box('metal', 0x8f979c, 0.56, 0.1, 2.6, 10.2, 1.5, z);
      m.box('metal', 0x7d858a, 0.12, 0.5, 2.4, 10.48, 1.72, z);
      m.box('matte', 0x4a5157, 0.5, 0.45, 0.16, 10.2, 1.26, z - 1.0);
      m.box('matte', 0x4a5157, 0.5, 0.45, 0.16, 10.2, 1.26, z + 1.0);
    }
    // 왼쪽 벽
    const lw = new THREE.Mesh(new THREE.PlaneGeometry(L, 7.4), repMat('tile', L / 4, 7 / 3.2, { color:0xaab4ba }));
    lw.position.set(-6.25, 4.2, zc); lw.rotation.y = Math.PI / 2; lw.userData.disposable = true; group.add(lw);
    // 끝 벽 (섹션 끝)
    const ew = new THREE.Mesh(new THREE.PlaneGeometry(17.6, 7.6), stdMat(0x2b3237, 0.9, 0));
    ew.position.set(2.3, 3.8, stZ1); ew.rotation.y = Math.PI; ew.userData.disposable = true; group.add(ew);
  } else if (over){
    // 안전 펜스 (뒤쪽 유리 난간)
    m.box('psdglass', 0xffffff, 0.04, 1.15, L, platformBackX, 1.6, zc);
    for (let z = stZ0 + 1; z <= stZ1; z += 3) m.box('metal', 0x79828a, 0.09, 1.25, 0.09, platformBackX, 1.62, z);
    m.box('metal', 0x8f979c, 0.1, 0.08, L, platformBackX, 2.24, zc);
    // 캐노피 기둥 + 지붕
    for (let z = stZ0 + 8; z < stZ1; z += 15){
      m.box('metal', 0xb4bcc1, 0.34, 3.3, 0.34, 8.9, 2.65, z);
    }
    m.box('metal', 0xd0d5d8, 9.0, 0.18, L + 2, 6.4, 4.4, zc);
    m.box('metal', 0x189a4c, 0.14, 0.4, L, 2.06, 4.18, zc);   // 앞면 초록 파시아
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

  const mats = { psdglass: PSD_GLASS_MAT };
  if (under){
    // 지하 승강장 구간 궤도·바닥 (터널 튜브는 승강장 앞에서 끝나므로 여기서 보강)
    m.box('matte', 0x434c52, 8.2, 0.2, L, -2.15, -0.65, zc);
    addTracksToMerger(m, stZ0, stZ1);
  }
  m.build(group, mats);
  if (under){
    addBallast(group, stZ0, stZ1, 0);
    addSleepers(group, stZ0, stZ1, 0);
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
  disposeWorld();
  const sec = route.sections[secIdx];
  const L = sec.len, stopAt = Math.max(20, L - 30);
  const trainKey = route.trainKey || M.active;
  const dest = route.stations[route.stations.length - 1].ko;
  const stInfo = route.stations[Math.min(secIdx + 1, route.stations.length - 1)];
  const lineKind = trainKey === 'mug' ? 'mug' : (trainKey === 'ktx' ? 'ktx' : 'line2');

  WORLD.L = L; WORLD.stopAt = stopAt; WORLD.stationPlat = stInfo.plat; WORLD.station = stInfo;
  const grp = new THREE.Group(); WHOLE_GROUP_REF();
  WORLD.group = grp; scene.add(grp);

  // ---- 열차 ----
  const model = buildTrainModel(trainKey, { dest, cars: 4 });
  model.group.position.set(0, 0, G.pos);
  grp.add(model.group);
  WORLD.train = model;
  if (model.textures) for (const t of model.textures) WORLD.tempTextures.push(t);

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
  let wideFrom = stZ1 + 1;
  for (let zi = 0; zi < zones.length; zi++){
    const z = zones[zi];
    let z1 = z.z1;
    if (z.last && under){ z1 = Math.min(z1, stZ0); }    // 지하 승강장 앞에서 터널 종료
    let wf;
    if (z.kind === 'tunnel') buildTunnelZone(grp, z.z0, Math.max(z.z0, z1));
    else if (z.kind === 'bridge_river') buildBridgeZone(grp, z.z0, z.z1, { steel: 0x2f8a5f, riverY: -9.5, span: 36, archH: 10.5 });
    else if (z.kind === 'bridge') buildBridgeZone(grp, z.z0, z.z1, { steel: 0x4f7a68, riverY: -11, span: 44, archH: 13 });
    else if (z.kind === 'street' || z.kind === 'city'){
      wf = (z.last && (stInfo.plat === 'plat_over')) ? stZ0 - 4 : z.z1 + 1;
      wideFrom = wf;
      buildCityZone(grp, z.z0, z.z1, { haeundae: z.kind === 'street', wideFrom: wf });
    }
    else if (z.kind === 'ktxway') buildCountryZone(grp, z.z0, z.z1, { ktx: true });
    else if (z.kind === 'country') buildCountryZone(grp, z.z0, z.z1, { ktx: false, seed: 3301 + zi * 77, barrier: true });
  }
  // 승강장 구조물
  buildStation(grp, stInfo, stZ0, stZ1, stopAt, stInfo.plat, lineKind);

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
  for (let i = 0; i < A; i++){
    const dz = DOOR_OFFSETS[(i + ((Math.random() * 8) | 0)) % 8];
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
    const dz = DOOR_OFFSETS[(i + ((Math.random() * 8) | 0)) % 8];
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
function updateDoorsVisual(){
  const open = clamp(G.doorT, 0, 1);
  if (WORLD.train && WORLD.train.doors){
    for (const d of WORLD.train.doors) d.mesh.position.z = d.baseZ + d.dir * 0.70 * open;
  }
  for (const d of WORLD.psdDoors) d.mesh.position.z = d.baseZ + d.dir * 0.70 * open;
  // 운전실 시점: 열차 외부 앞면 디테일 숨김 / 다른 시점: 표시
  const cabView = (G.cam === 'cab');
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

/* ============================================================
   통과 열차 (반대편 복선)
   ============================================================ */
function ensurePassTrain(){
  const route = G.route; if (!route) return;
  const key = route.trainKey || M.active;
  if (WORLD.pass && WORLD.passKey === key) return;
  if (WORLD.pass){ disposeObject(WORLD.pass.group); WORLD.group.remove(WORLD.pass.group); try { scene.remove(WORLD.pass.spot); scene.remove(WORLD.pass.spot.target); } catch(e){} }
  const model = buildTrainModel(key, { dest: route.stations[route.stations.length - 1].ko, cars: 3 });
  model.group.position.set(-3.8, 0, -999);
  model.group.rotation.y = Math.PI;          // 반대 방향 진행 (코 앞이 -z)
  model.group.visible = false;
  WORLD.group.add(model.group);
  // 큰 전조등 글로우 (다가오는 방향)
  const glowMat = new THREE.MeshBasicMaterial({ map: TEX.glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xfff6d0, opacity: 0.72 });
  for (const gx of [-0.89, 0.89]){
    const gl = new THREE.Mesh(G_PLANE, glowMat); gl.scale.set(2.3, 2.3, 1);
    gl.position.set(gx, 1.85, 0.55); model.group.add(gl);
  }
  const spot = new THREE.SpotLight(0xfff4d0, IS_SOFTWARE ? 40 : 140, 70, 0.5, 0.6, 1.2);
  spot.position.set(0, 2.4, 0); spot.target.position.set(0, 0.5, 30);
  scene.add(spot); scene.add(spot.target);
  spot.visible = false;
  WORLD.passKey = key;
  WORLD.pass = { model, group: model.group, spot, rel: 0, active: false };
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
    // 완만하게 가속하며 스쳐 지나감
    const easeP = prog * prog * (3 - 2 * prog);
    p.rel = 46 - easeP * 100;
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

function freePresetParams(preset){
  const enclosed = WORLD.enclosed, nearSt = WORLD.nearStation;
  const kind = WORLD.kind;
  if (preset === 'front'){
    if (enclosed) return { az: 0.58, el: 0.12, r: 14, tz: 2, ty: 2.3 };
    return { az: 0.62, el: 0.13, r: 17, tz: 2, ty: 2.2 };
  }
  if (preset === 'side'){
    if (enclosed) return nearSt ? { az: Math.PI / 2, el: 0.16, r: 14, tz: 22, ty: 2.0 } : { az: Math.PI / 2, el: 0.22, r: 13, tz: 22, ty: 2.1 };
    if (nearSt) return { az: Math.PI / 2, el: 0.11, r: 20, tz: 22, ty: 2.1 };
    if (kind === 'street') return { az: Math.PI / 2, el: 0.46, r: 52, tz: 22, ty: 1.0 };
    if (kind === 'city') return { az: Math.PI / 2, el: 0.12, r: 24, tz: 22, ty: 2.0 };
    return { az: Math.PI / 2, el: 0.28, r: 34, tz: 22, ty: 2.0 };
  }
  // rear
  if (enclosed) return { az: Math.PI - 0.45, el: 0.18, r: 17, tz: 62, ty: 2.2 };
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
  FREE.r = clamp(FREE.r * f, 5, 78);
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
  } else {
    // ---- 자유 시점 ----
    fov = 60;
    const tz = p - FREE.targetZOff;
    _tgtDesired.set(0, FREE.targetY, tz);
    const ce = Math.cos(FREE.el), se = Math.sin(FREE.el);
    let cx = Math.sin(FREE.az) * ce * FREE.r;
    let cy = FREE.targetY + se * FREE.r;
    let cz = tz + Math.cos(FREE.az) * ce * FREE.r;
    if (enclosed){
      // 실내(터널·지하 승강장)에서는 카메라를 벽 안쪽으로 제한
      const maxX = nearSt ? 9.6 : 4.4, minX = -5.2;
      const maxY = nearSt ? 6.2 : 4.5;
      if (cx > maxX) cx = maxX; if (cx < minX) cx = minX;
      if (cy > maxY) cy = maxY; if (cy < 1.0) cy = 1.0;
    } else {
      if (cy < 0.9) cy = 0.9;
    }
    _camDesired.set(cx, cy, cz);
  }

  camera.fov = fov; camera.near = 0.05; camera.far = 950;
  if (G.cam === 'cab' || WORLD.camSnap || WORLD.camMode !== G.cam){
    WORLD.camPos.copy(_camDesired); WORLD.camTarget.copy(_tgtDesired); WORLD.camSnap = false; WORLD.camMode = G.cam;
  } else {
    const k = 1 - Math.exp(-dt * 7);
    WORLD.camPos.lerp(_camDesired, k); WORLD.camTarget.lerp(_tgtDesired, k);
  }
  camera.position.copy(WORLD.camPos);
  camera.lookAt(WORLD.camTarget);
  camera.updateProjectionMatrix();
}

/* ============================================================
   동적 조명 · 안개 · 하늘 · 차량/터널 라이트
   ============================================================ */
const _colOut = new THREE.Color(0xcfe6f2), _colTun = new THREE.Color(0x0a1114), _colSta = new THREE.Color(0x1c2a30);
function updateEnvironmentLighting(dt){
  if (!scene || !LIGHTS.hemi) return;
  const p = G.pos, t = G.time;
  const k = 1 - Math.exp(-(dt || 0.016) * 9);
  const enclosed = WORLD.enclosed, nearSt = WORLD.nearStation, kind = WORLD.kind;
  // 태양/달 방향광 — 열차 위치 기준으로 따라감
  LIGHTS.sun.position.set(70, 115, p + 35);
  LIGHTS.sun.target.position.set(0, 0, p + 6);
  LIGHTS.sun.target.updateMatrixWorld();
  if (enclosed){
    const st = nearSt ? _colSta : _colTun;
    scene.fog.color.lerp(st, k);
    scene.fog.density = lerp(scene.fog.density, nearSt ? 0.0065 : 0.007, k);
    scene.background.lerp(st, k);
    LIGHTS.hemi.intensity = lerp(LIGHTS.hemi.intensity, nearSt ? 1.25 : 2.25, k);
    LIGHTS.hemi.color.lerp(new THREE.Color(nearSt ? 0xfff6e8 : 0xc9d8e4), k);
    LIGHTS.sun.intensity = lerp(LIGHTS.sun.intensity, nearSt ? 0.65 : 0.22, k);
  } else {
    scene.fog.color.lerp(_colOut, k);
    scene.fog.density = lerp(scene.fog.density, 0.0015, k);
    scene.background.lerp(_colOut, k);
    LIGHTS.hemi.intensity = lerp(LIGHTS.hemi.intensity, 1.35, k);
    LIGHTS.hemi.color.lerp(new THREE.Color(0xffffff), k);
    LIGHTS.sun.intensity = lerp(LIGHTS.sun.intensity, 2.7, k);
  }
  // 실내에서는 환경반사(PMREM)를 크게 낮춰 터널이 하늘색으로 뜨지 않게 함
  if (WORLD._envMode !== enclosed){
    WORLD._envMode = enclosed;
    const ei = enclosed ? 0.05 : 0.5;
    scene.traverse(o => {
      if (!o.material) return;
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of ms){ if (m.isMeshStandardMaterial) m.envMapIntensity = ei; }
    });
  }
  // 하늘 돔을 카메라 위치로
  const sky = scene.getObjectByName('skydome');
  if (sky){ sky.position.set(camera.position.x, 0, camera.position.z); sky.visible = !enclosed; }
  // 터널/승강장 포인트 라이트 (열차 앞쪽 천장등 위치에 배치)
  if (enclosed){
    const spacing = nearSt ? 22 : 14;
    for (let i = 0; i < LIGHTS.points.length; i++){
      const lt = LIGHTS.points[i];
      const z = Math.round((p + 8) / spacing) * spacing + i * spacing;
      lt.position.set(nearSt ? 5.0 : -1.6, nearSt ? 5.8 : 5.0, z);
      lt.intensity = (nearSt ? 20 : 24) * (0.94 + 0.06 * Math.sin(t * 5 + i));
      lt.distance = 40; lt.color.setHex(0xfff0c8);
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
  // 와이퍼 (현재는 정적 각도 유지, 미세 흔들림)
  cab.wiper.rotation.z = 1.15 + (G.door !== 'closed' ? Math.sin(G.time * 3) * 0.05 : 0);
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
  const cv = cab.monCv, g = cv.getContext('2d'), W = cv.width, H = cv.height;
  const tr = activeTrain(); const route = G.route; if (!route) return;
  const sec = route.sections[G.secIdx];
  const kmh = Math.round(Math.abs(G.vel) * 3.6);
  const over = kmh > sec.limit + 4;
  const stIdx = Math.min(G.secIdx + 1, route.stations.length - 1);
  const st = route.stations[stIdx];
  const dist = Math.max(0, Math.round(G.stopAt - G.pos));
  const LEVERS_TXT = ['EB','B4','B3','B2','B1','N','P1','P2','P3','P4'];
  // BG
  g.fillStyle = '#06110d'; g.fillRect(0, 0, W, H);
  g.strokeStyle = '#2f7a4b'; g.lineWidth = 6; g.strokeRect(3, 3, W - 6, H - 6);
  // top bar
  g.fillStyle = '#0f2a1c'; g.fillRect(8, 10, W - 16, 44);
  g.fillStyle = '#8df5a2'; g.font = "700 22px Pretendard, 'Noto Sans CJK KR', sans-serif"; g.textAlign = 'left'; g.textBaseline = 'middle';
  g.fillText('열차제어 모니터', 22, 33);
  g.textAlign = 'right'; g.fillStyle = '#d8ffe3';
  g.fillText(route.name, W - 22, 33);
  // speed
  g.textAlign = 'left'; g.fillStyle = over ? '#ff6b5c' : '#7dff9a';
  g.font = "700 118px Barlow Condensed, Pretendard, sans-serif"; g.textBaseline = 'alphabetic';
  g.fillText(String(kmh), 26, 178);
  g.fillStyle = '#a9d7b8'; g.font = "700 28px Barlow Condensed, sans-serif";
  g.fillText('km/h', 178, 178);
  g.fillStyle = '#8fb69b'; g.font = "700 20px Pretendard, 'Noto Sans CJK KR', sans-serif";
  g.fillText('제한 ' + sec.limit + ' km/h', 26, 208);
  // next station
  g.fillStyle = '#0f2a1c'; g.fillRect(278, 70, 220, 128);
  g.fillStyle = '#8fb69b'; g.font = "700 18px Pretendard, 'Noto Sans CJK KR', sans-serif"; g.textAlign = 'left';
  g.fillText('다음 역', 292, 98);
  g.fillStyle = '#ffffff'; g.font = "900 52px Pretendard, 'Noto Sans CJK KR', sans-serif";
  g.fillText(st.ko + (stIdx === route.stations.length - 1 ? '' : ''), 292, 152);
  g.fillStyle = '#8df5a2'; g.font = "700 24px JetBrains Mono, monospace";
  g.fillText(dist + ' m', 292, 186);
  // bottom row: signal lamp + notch + door
  const sigCol = over ? '#ff5a4d' : (Math.abs(G.vel) > 0.4 ? '#37e56a' : (G.atStation ? '#ffc24d' : '#ff4a3a'));
  g.fillStyle = '#0c1c14'; g.fillRect(20, 228, 150, 76);
  g.fillStyle = sigCol; g.beginPath(); g.arc(58, 266, 22, 0, 6.283); g.fill();
  g.fillStyle = '#d8ffe3'; g.font = "700 20px Pretendard, 'Noto Sans CJK KR', sans-serif"; g.textAlign = 'left';
  g.fillText(over ? '과속' : (Math.abs(G.vel) > 0.4 ? '진행' : (G.atStation ? '정차' : '정지')), 90, 274);
  // notch
  g.fillStyle = '#0c1c14'; g.fillRect(184, 228, 150, 76);
  g.fillStyle = '#8fb69b'; g.font = "700 18px Pretendard, 'Noto Sans CJK KR', sans-serif"; g.fillText('마스콘', 196, 250);
  g.fillStyle = G.lever >= 6 ? '#7dff9a' : (G.lever <= 4 ? '#ffb347' : '#e8f4ea');
  g.font = "700 40px Barlow Condensed, sans-serif"; g.fillText(LEVERS_TXT[G.lever], 196, 292);
  // door
  g.fillStyle = '#0c1c14'; g.fillRect(348, 228, 148, 76);
  g.fillStyle = G.door === 'closed' ? '#8fb69b' : '#ffd45c';
  g.font = "700 18px Pretendard, 'Noto Sans CJK KR', sans-serif"; g.fillText('출입문', 360, 250);
  g.fillStyle = G.door === 'closed' ? '#7dff9a' : '#ffd45c'; g.font = "700 30px Pretendard, 'Noto Sans CJK KR', sans-serif";
  g.fillText(G.door === 'closed' ? '잠김' : (G.door === 'open' ? '열림' : '동작'), 360, 290);
  cab.monTex.needsUpdate = true;
}
