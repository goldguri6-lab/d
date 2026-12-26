/* ============================================================
   부산 메트로 3D v3.2 — 역별 실제 건축(STATIONS) + 선로 뒤쪽 연장
   - 물금역: 대규모 2면 4선 쌍섬식 + 아치 유리 2층 신역사 + 구름다리·유리 엘리베이터
             + 물금신도시 아파트 스카이라인 + 낙동강 벚꽃
   - 동대구역: 거대 원호 유리 커튼월 선상 역사(6선) + KORAIL 동대구역 대형 간판
             + 승강장 번호판 1~14 + 신세계백화점 복합환승센터 + 역전 광장·버스 환승장
   - 삼랑진(경부·경전선 분기 철골 박공) · 밀양(회색 메탈·유리 + 물결 캐노피) · 청도(우드·벽돌 소도시 + 산)
   - 지하 2호선: 서면(대형 환승역·노랑/초록) · 전포(아담한 크림 타일+초록 띠) · 수영(기둥 패턴·3호선 블루)
     고가 2호선: 광안(화이트/민트 해변) · 해운대(고가 유리 아치 캐노피 + 야자)
   ============================================================ */
'use strict';
const BACK_EXT_V32 = 250;   // 출발역 뒤쪽 선로 연장 길이(m) — v3.7 12량 ZZX-01 뒷꼬리(-222m)까지 선로 위에

/* 지하 2호선 역 테마 (buildStation 이 읽음) */
const ST_THEME = {
  '서면':   { kind:'under', backX: 14.2, band: 0xf2b400, band2: 0x3cb44a, wallTint: 0xe9edf2, lamps:[4.6, 8.0, 11.2, 13.0] },
  '전포':   { kind:'under', backX: 10.2, band: 0x2e9e4f, band2: 0x1f7a3c, wallTint: 0xf0e3c8, lamps:[4.6, 7.6] },
  '수영':   { kind:'under', backX: 12.4, band: 0x1f7fe0, band2: 0x1559a8, wallTint: 0xe6eef5, lamps:[4.6, 8.0, 10.7] },
  '광안':   { kind:'over',  band: 0x5fd6c4, roof: 0xf3f7f6, col: 0xeef3f2 },
  '해운대': { kind:'over',  band: 0x1f9fd0, roof: 0xf4f8fb, col: 0xe6eef3 }
};

/* ---------- 캔버스 텍스처 헬퍼 ---------- */
function makeKorailSignTexture(ko, en, opts){
  opts = opts || {};
  const w = opts.w || 1024, h = opts.h || 192;
  return cvsTex(w, h, (g) => {
    g.fillStyle = opts.bg || '#0b2c66'; g.fillRect(0, 0, w, h);
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,0.22)'); gr.addColorStop(0.5, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.25)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 8; g.strokeRect(6, 6, w - 12, h - 12);
    // KORAIL 엠블럼(원형 + K)
    const r = h * 0.3, ex = h * 0.52, ey = h / 2;
    g.fillStyle = '#1e7fe0'; g.beginPath(); g.arc(ex, ey, r, 0, 6.283); g.fill();
    g.strokeStyle = '#ffffff'; g.lineWidth = r * 0.2; g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(ex - r * 0.42, ey - r * 0.5); g.lineTo(ex - r * 0.42, ey + r * 0.5); g.stroke();
    g.beginPath(); g.moveTo(ex - r * 0.42, ey); g.lineTo(ex + r * 0.42, ey - r * 0.45); g.moveTo(ex - r * 0.42, ey); g.lineTo(ex + r * 0.42, ey + r * 0.45); g.stroke();
    g.fillStyle = '#e23b3b'; g.fillRect(h * 1.0, h * 0.2, 8, h * 0.6);
    g.textAlign = 'left'; g.textBaseline = 'middle';
    g.fillStyle = '#ffffff';
    g.font = "900 " + Math.round(h * 0.16) + "px 'Barlow Condensed', Pretendard, sans-serif"; g.fillText('KORAIL', h * 1.1, h * 0.24);
    g.font = "900 " + Math.round(h * 0.5) + "px Pretendard, 'Noto Sans CJK KR', sans-serif"; g.fillText(ko, h * 1.08, h * 0.62);
    g.font = "700 " + Math.round(h * 0.19) + "px 'Barlow Condensed', Pretendard, sans-serif"; g.fillStyle = 'rgba(255,255,255,0.86)'; g.textAlign = 'right'; g.fillText(String(en || '').toUpperCase(), w - h * 0.18, h * 0.72);
  });
}
let _platNoCache = {};
function makePlatNoTexture(n){
  if (_platNoCache[n]) return _platNoCache[n];
  _platNoCache[n] = cvsTex(128, 160, (g, w, h) => {
    g.fillStyle = '#12326e'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#ffffff'; g.lineWidth = 6; g.strokeRect(4, 4, w - 8, h - 8);
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(w / 2, 62, 44, 0, 6.283); g.fill();
    g.fillStyle = '#12326e'; g.font = "900 62px 'Barlow Condensed', sans-serif"; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(n), w / 2, 66);
    g.fillStyle = '#ffffff'; g.font = "700 24px Pretendard, 'Noto Sans CJK KR', sans-serif"; g.fillText('승강장', w / 2, 130);
  });
  return _platNoCache[n];
}
/* 환승 안내판 (노선 배지 + 문구) */
function makeTransSignTexture(num, text, color){
  return cvsTex(512, 128, (g, w, h) => {
    g.fillStyle = '#10151a'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 5; g.strokeRect(4, 4, w - 8, h - 8);
    g.fillStyle = color; g.beginPath(); g.arc(70, h / 2, 44, 0, 6.283); g.fill();
    g.fillStyle = '#ffffff'; g.font = "900 58px 'Barlow Condensed', Pretendard, sans-serif"; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(num), 70, h / 2 + 3);
    g.fillStyle = '#ffffff'; g.font = "900 50px Pretendard, 'Noto Sans CJK KR', sans-serif"; g.textAlign = 'left'; g.fillText(text, 136, h / 2 + 2);
  });
}
/* 큰 역명 배너판 (노선 색 배경 + 큰 한글/영문 + 노선 배지들) */
function makeBigBoardTexture(ko, en, bg, badges){
  return cvsTex(1024, 256, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,0.2)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.02)'); gr.addColorStop(1, 'rgba(0,0,0,0.28)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 8; g.strokeRect(10, 10, w - 20, h - 20);
    let bx = 56;
    for (const b of (badges || [])){
      g.fillStyle = b.c; g.beginPath(); g.arc(bx + 34, h / 2, 34, 0, 6.283); g.fill();
      g.fillStyle = '#ffffff'; g.font = "900 44px 'Barlow Condensed', sans-serif"; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(b.n), bx + 34, h / 2 + 3);
      bx += 84;
    }
    g.fillStyle = '#ffffff'; g.textAlign = 'left'; g.textBaseline = 'middle';
    g.font = "900 128px Pretendard, 'Noto Sans CJK KR', sans-serif"; g.fillText(ko, bx + 22, h * 0.43);
    g.font = "700 46px 'Barlow Condensed', Pretendard, sans-serif"; g.fillStyle = 'rgba(255,255,255,0.9)'; g.fillText(String(en || '').toUpperCase(), bx + 28, h * 0.82);
  });
}
/* 물금신도시 아파트 외벽 텍스처 (밝은 크림 석재 + 창문 그리드 + 발코니 난간) */
function makeAptTexture(){
  return cvsTex(256, 256, (g, w, h) => {
    g.fillStyle = '#e9e3d5'; g.fillRect(0, 0, w, h);
    // 층 구분 (4개 층 / 타일)
    for (let f = 0; f < 4; f++){
      const y0 = f * 64;
      // 발코니/층간 띠
      g.fillStyle = 'rgba(170,158,138,0.55)'; g.fillRect(0, y0 + 60, w, 4);
      // 창문 2열
      for (let c = 0; c < 2; c++){
        const x0 = 18 + c * 118;
        const gr = g.createLinearGradient(0, y0 + 12, 0, y0 + 52);
        gr.addColorStop(0, '#8fb6d0'); gr.addColorStop(0.5, '#c9e1ef'); gr.addColorStop(1, '#6f95b0');
        g.fillStyle = gr; g.fillRect(x0, y0 + 12, 102, 38);
        g.strokeStyle = '#f7f4ec'; g.lineWidth = 5; g.strokeRect(x0, y0 + 12, 102, 38);
        g.fillStyle = 'rgba(247,244,236,0.95)'; g.fillRect(x0 + 49, y0 + 12, 4, 38);
        // 난간
        g.fillStyle = 'rgba(250,248,242,0.85)'; g.fillRect(x0 - 4, y0 + 50, 110, 5);
      }
    }
  });
}
function makeShopSignTexture(text, sub, bg, fg){
  return cvsTex(1024, 192, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = "900 112px Pretendard, 'Noto Sans CJK KR', sans-serif"; g.fillText(text, w / 2, h * 0.44);
    g.font = "700 34px 'Barlow Condensed', Pretendard, sans-serif"; g.globalAlpha = 0.85; g.fillText(String(sub || '').toUpperCase(), w / 2, h * 0.84); g.globalAlpha = 1;
  });
}

/* ---------- 공용 건축 헬퍼 ---------- */
/* 텍스처 창문 스킨 블록 (기본 지반 y 지정 가능) */
function addBlock(group, x, z, w, h, d, texKey, baseY, cell){
  const c = cell || 4.2;
  const rx = Math.max(1, Math.round(w / c)), ry = Math.max(1, Math.round(h / c));
  const side = repMat(texKey, rx, ry);
  const mesh = new THREE.Mesh(G_BOX, [side, side, ROOF_MAT, ROOF_MAT, side, side]);
  mesh.scale.set(w, h, d); mesh.position.set(x, (baseY === undefined ? -7 : baseY) + h / 2, z);
  group.add(mesh);
  return mesh;
}
/* 추가 본선(도상·침목·레일) — 2면 4선/6선 확장용. opts.from/opts.turn 으로 진입 분기(turnout)를 매끄럽게 연결 */
function addExtraTrack(group, tx, z0, z1, opts){
  opts = opts || {};
  const L = z1 - z0, zc = (z0 + z1) / 2;
  const ballast = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.36, L), repMat('ballast', 1.3, L / 2.2, { color: 0xa39a90 }));
  ballast.position.set(tx, -0.40, zc); ballast.userData.disposable = true; group.add(ballast);
  const step = 0.8, chunkLen = 64;
  for (let c0 = z0; c0 < z1; c0 += chunkLen){
    const c1 = Math.min(z1, c0 + chunkLen);
    const n = Math.max(1, Math.floor((c1 - c0) / step));
    const inst = new THREE.InstancedMesh(G_BOX, SLEEPER_MAT, n + 1);
    const mat = new THREE.Matrix4();
    for (let i = 0; i <= n; i++){
      mat.compose(new THREE.Vector3(tx, -0.16, c0 + i * step + 0.3), new THREE.Quaternion(), new THREE.Vector3(2.5, 0.14, 0.26));
      inst.setMatrixAt(i, mat);
    }
    inst.count = n + 1; inst.instanceMatrix.needsUpdate = true;
    if (inst.computeBoundingSphere) inst.computeBoundingSphere();
    group.add(inst);
  }
  const m = new Merger();
  for (const sx of [-0.72, 0.72]){
    const rx = tx + sx;
    m.box('matte', 0x1e2327, 0.16, 0.03, L, rx, -0.075, zc);
    m.box('metal', 0x2a3035, 0.06, 0.10, L, rx, -0.075, zc);
    m.box('gloss', 0xd2d9df, 0.098, 0.05, L, rx, -0.025, zc);
  }
  const turns = [];
  if (opts.from !== undefined) turns.push({ fx: opts.from, zMeet: z0, dir: -1, turn: opts.turn || 34 });
  if (opts.from2 !== undefined) turns.push({ fx: opts.from2, zMeet: z1, dir: 1, turn: opts.turn2 || opts.turn || 34 });
  for (const tn of turns){
    const zFar = tn.zMeet + tn.dir * tn.turn;
    m.box('matte', 0x8a8177, Math.abs(tx - tn.fx) + 4.4, 0.3, tn.turn + 2, (tx + tn.fx) / 2, -0.45, (tn.zMeet + zFar) / 2);
    for (const sx of [-0.72, 0.72]){
      m.strut('gloss', 0xd2d9df, tx + sx, -0.025, tn.zMeet, tn.fx + sx, -0.025, zFar, 0.098, 0.05);
      m.strut('metal', 0x2a3035, tx + sx, -0.075, tn.zMeet, tn.fx + sx, -0.075, zFar, 0.06, 0.10);
    }
    const nSl = Math.floor(tn.turn / 1.6);
    for (let i = 1; i < nSl; i++){
      const u = i / nSl, zz = tn.zMeet + (zFar - tn.zMeet) * u, xx = tx + (tn.fx - tx) * u;
      m.box('matte', 0x6c6053, 2.5, 0.14, 0.26, xx, -0.16, zz);
    }
  }
  m.build(group);
}

/* 벚꽃 나무 (연분홍 꽃잎 군집) */
function addCherryTree(m, x, y, z, scale, rnd){
  const th = 1.9 * scale;
  m.cyl('matte', 0x4a3830, 0.13 * scale, 0.2 * scale, th, 6, x, y + th / 2, z);
  m.strut('matte', 0x4a3830, x, y + th * 0.82, z, x + 0.95 * scale, y + th * 1.5, z + 0.35 * scale, 0.1 * scale, 0.1 * scale);
  m.strut('matte', 0x4a3830, x, y + th * 0.88, z, x - 0.85 * scale, y + th * 1.45, z - 0.4 * scale, 0.1 * scale, 0.1 * scale);
  const cols = [0xffc4dc, 0xffb0d0, 0xf9a2c6, 0xffd6e8, 0xffbcd8];
  for (let k = 0; k < 8; k++){
    const a = k * 0.82 + rnd() * 0.8, r = (0.35 + rnd() * 0.95) * scale;
    const bx = x + Math.cos(a) * r, bz = z + Math.sin(a) * r, by = y + th * 1.3 + (rnd() - 0.25) * 0.75 * scale;
    m.put(G_SPH_LOW, 'matte', cols[k % cols.length], bx, by, bz, (0.95 + rnd() * 0.55) * scale, (0.72 + rnd() * 0.4) * scale, (0.95 + rnd() * 0.55) * scale);
  }
  m.put(G_SPH_LOW, 'matte', 0xffe3ef, x, y + th * 1.55, z, 1.55 * scale, 1.15 * scale, 1.55 * scale);
}
/* 야자수 (해운대) */
function addPalmTree(m, x, y, z, h, rnd){
  m.cyl('matte', 0x8a6a42, 0.15, 0.27, h, 6, x, y + h / 2, z);
  for (let k = 0; k < 8; k++){
    const a = k / 8 * Math.PI * 2 + rnd() * 0.3;
    const ex = x + Math.cos(a) * 2.5, ez = z + Math.sin(a) * 2.5;
    m.strut('matte', 0x2f8a4a, x, y + h, z, ex, y + h - 0.55 - (k % 2) * 0.25, ez, 0.55, 0.08);
    m.put(G_SPH_LOW, 'matte', 0x3aa25a, ex, y + h - 0.68 - (k % 2) * 0.25, ez, 0.72, 0.2, 0.72);
  }
  m.put(G_SPH_LOW, 'matte', 0x2f7a44, x, y + h - 0.1, z, 0.38, 0.34, 0.38);
}
/* 정차 위치 목표판 (정지/4량/6량/8량) */
function addStopMarkers(group, stZ0, stZ1, stopAt, mx){
  const marks = [['정지', stopAt - 1.5], ['4량', stopAt - 20], ['6량', stopAt - 42], ['8량', stopAt - 64]];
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
/* 승강장 대기 시민 */
function addStationWaiters(group, stopAt, doorsSorted, n, x0, spreadX){
  for (let i = 0; i < n; i++){
    const p = buildPerson();
    const dz = doorsSorted[(i * 3 + 1) % Math.max(1, doorsSorted.length)];
    p.position.set(x0 + ((i * 37) % 10) / 10 * spreadX, 1.0, dz + (((i * 53) % 10) / 10 - 0.5) * 5);
    p.rotation.y = -Math.PI / 2 + (((i * 29) % 10) / 10 - 0.5) * 0.7;
    group.add(p);
    WORLD.waiters.push(p);
  }
}
/* 승강장 슬래브(섬식/상대식) 공통 */
function addPlatformSlab(group, m, x0, x1, z0, z1, polyEdge){
  const w = x1 - x0, cx = (x0 + x1) / 2, L = z1 - z0, zc = (z0 + z1) / 2;
  const slab = new THREE.Mesh(new THREE.BoxGeometry(w, 0.45, L), repMat('plat', w / 5.5, L / 5.5));
  slab.position.set(cx, 0.775, zc); slab.userData.disposable = true; group.add(slab);
  // 양쪽(또는 한쪽) 모서리 패시아
  for (const e of polyEdge){
    const ex = e === 'l' ? x0 - 0.11 : x1 + 0.11;
    m.box('matte', 0x4a5359, 0.22, 1.12, L, ex, 0.0, zc);
    m.box('matte', 0xffd83a, 0.12, 0.012, L, ex + (e === 'l' ? 0.3 : -0.3), 1.008, zc);   // 안전선
    const tac = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.02, L), repMat('tactile', 1, L / 0.65));
    tac.position.set(ex + (e === 'l' ? 0.62 : -0.62), 1.012, zc); tac.userData.disposable = true; group.add(tac);
  }
  return { w, cx, L, zc };
}

/* ============================================================
   1) 물금역 — 대규모 2면 4선 쌍섬식 + 아치형 유리 2층 신역사
   ============================================================ */
function buildMulgeumStation(group, stInfo, stZ0, stZ1, stopAt, lineKind, opts){
  opts = opts || {};
  const isDep = !!opts.isDeparture;
  WORLD.theme = '물금';
  const L = stZ1 - stZ0, zc = (stZ0 + stZ1) / 2;
  const m = new Merger();
  const rnd = _rng(7701);
  const GY = -0.5;

  if (!opts.csClean) WORLD.feat = Object.assign(WORLD.feat || {}, { mulgeum: true, mulgeumTracks: 4, mulgeumIslands: 2, mulgeumArchStation: true, mulgeumFootbridge: true, mulgeumApts: 7, mulgeumCherry: 18 });

  // ---- 추가 본선 2선 (바깥쪽) : 2면 4선 쌍섬식 — 양끝 분기(turnout)로 본선과 매끄럽게 합류 ----
  const tC = 9.0, tD = -12.8;
  addExtraTrack(group, tC, stZ0 - 55, stZ1 + 55, { from: 0, turn: 42, from2: 0, turn2: 42 });
  addExtraTrack(group, tD, stZ0 - 55, stZ1 + 55, { from: -3.8, turn: 42, from2: -3.8, turn2: 42 });
  // 자갈 도상 마당
  m.box('matte', 0x8a8177, 27.0, 0.28, L + 110, -1.9, -0.47, zc);
  // 추가 본선 전차선
  for (const tx of [tC, tD]){
    m.box('metal', 0x262b2f, 0.05, 0.055, L + 100, tx, 5.92, zc);
    m.box('metal', 0x33393e, 0.035, 0.04, L + 100, tx, 6.34, zc);
    for (let z = stZ0 - 40; z < stZ1 + 40; z += 9) m.box('metal', 0x33393e, 0.028, 0.42, 0.028, tx, 6.13, z);
  }
  // 확장 전차선 포털 (4선 전체를 덮는 대형 포털)
  for (let z = stZ0 - 30; z < stZ1 + 40; z += 36){
    for (const px of [-16.6, 12.8]){
      m.box('matte', 0x8f979c, 0.3, 8.6, 0.3, px, GY + 4.3, z);
      m.box('matte', 0x8f979c, 0.66, 0.34, 0.66, px, GY + 0.2, z);
    }
    m.box('metal', 0x8f979c, 29.7, 0.26, 0.26, -1.9, GY + 8.6, z);
    for (const tx of [0, -3.8, tC, tD]) m.box('metal', 0x8f979c, 0.07, 1.1, 0.07, tx, 6.7, z);
  }

  // ---- 2면 4선 섬식 승강장 2개 ----
  addPlatformSlab(group, m, 1.95, 7.10, stZ0, stZ1, ['l', 'r']);      // 1섬식: 본선(0) ↔ 추가본선(9.0)
  addPlatformSlab(group, m, -10.90, -5.75, stZ0, stZ1, ['l', 'r']);   // 2섬식: 본선(-3.8) ↔ 추가본선(-12.8)

  // ---- 캐노피 (양 섬식 위 긴 지붕 + 네이비 파시아 + 천창) ----
  for (const cx of [4.525, -8.325]){
    for (let z = stZ0 + 6; z < stZ1; z += 12){
      m.box('metal', 0xd3d9dd, 0.34, 3.75, 0.34, cx, 2.85, z);
      m.box('navy', 0x123b7a, 0.38, 0.55, 0.38, cx, 2.05, z);
      // Y자 브래킷
      m.strut('metal', 0xd3d9dd, cx, 4.4, z, cx - 1.95, 4.78, z, 0.12, 0.14);
      m.strut('metal', 0xd3d9dd, cx, 4.4, z, cx + 1.95, 4.78, z, 0.12, 0.14);
    }
    m.box('metal', 0xb6bec4, 5.2, 0.16, L - 1.5, cx, 4.86, zc);              // 지붕 (승강장만 덮고 선로 위는 열어 둔다)
    m.box('matte', 0x123b7a, 0.16, 0.44, L - 1.5, cx - 2.55, 4.62, zc);      // 파시아 (코레일 네이비)
    m.box('matte', 0x123b7a, 0.16, 0.44, L - 1.5, cx + 2.55, 4.62, zc);
    m.box('matte', 0xd7352e, 0.17, 0.10, L - 1.5, cx - 2.55, 4.86, zc);      // 레드 포인트 라인
    m.box('matte', 0xd7352e, 0.17, 0.10, L - 1.5, cx + 2.55, 4.86, zc);
    m.box('psdglass', 0xffffff, 1.5, 0.05, L - 10, cx, 4.96, zc);           // 천창 유리
    for (let z = stZ0 + 5; z < stZ1; z += 6){
      m.box('emit', 0xf4f9ff, 0.35, 0.07, 1.9, cx - 1.35, 4.75, z);
      m.box('emit', 0xf4f9ff, 0.35, 0.07, 1.9, cx + 1.35, 4.75, z);
    }
  }
  // ---- 승강장 대기실(고객대기실, 1섬식) + 벤치 + 역명판 ----
  {
    const wz = stopAt - 46;
    m.box('psdglass', 0xffffff, 3.3, 2.35, 0.08, 4.52, 2.2, wz - 4.2);
    m.box('psdglass', 0xffffff, 3.3, 2.35, 0.08, 4.52, 2.2, wz + 4.2);
    m.box('psdglass', 0xffffff, 0.08, 2.35, 8.4, 2.9, 2.2, wz);
    m.box('psdglass', 0xffffff, 0.08, 2.35, 8.4, 6.14, 2.2, wz);
    m.box('metal', 0xb6bec4, 3.8, 0.14, 9.2, 4.52, 3.42, wz);
    m.box('emit', 0xfff6dd, 1.2, 0.07, 4.2, 4.52, 3.33, wz);
    for (const pz of [wz - 4.2, wz, wz + 4.2]) for (const px of [2.9, 6.14]) m.box('metal', 0x9aa3a8, 0.12, 2.4, 0.12, px, 2.2, pz);
    m.box('matte', 0x8a6a42, 0.5, 0.1, 5.6, 5.7, 1.55, wz);
    m.box('metal', 0x8f979c, 0.1, 0.5, 5.2, 5.94, 1.7, wz);
    m.box('matte', 0xd7352e, 0.36, 0.72, 0.36, 3.1, 1.36, wz - 3.0);   // 소화기
  }
  // 역명판 (양 섬식, 양면)
  {
    const sTex = makeSignTexture('물금', 'Mulgeum', 'country');
    WORLD.tempTextures.push(sTex);
    const sMat = new THREE.MeshBasicMaterial({ map: sTex, toneMapped: false, side: THREE.DoubleSide });
    for (const sz of [stopAt - 18, stopAt - 62]){
      for (const px of [4.52, -8.32]){
        m.box('matte', 0x0e2a55, 0.12, 1.15, 6.4, px - 0.07, 5.9, sz);
        const a = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 1.1), sMat); a.position.set(px - 0.14, 5.9, sz); a.rotation.y = -Math.PI / 2; a.userData.disposable = true; group.add(a);
        const b = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 1.1), sMat); b.position.set(px + 0.02, 5.9, sz); b.rotation.y = Math.PI / 2; b.userData.disposable = true; group.add(b);
        for (const hz of [-2.6, 2.6]) m.cyl('metal', 0x8b939a, 0.03, 0.03, 0.9, 6, px, 6.38, sz + hz);
      }
    }
  }
  // ---- 거대 구름다리(육교) + 유리 엘리베이터 샤프트 ----
  {
    const bz = zc - 8, bx0 = -17.5, bx1 = 14.0, bw = bx1 - bx0, bcx = (bx0 + bx1) / 2;
    m.box('matte', 0xd7dde1, bw, 0.32, 3.6, bcx, 6.0, bz);                            // 바닥
    m.box('metal', 0xc2c9ce, bw, 0.18, 0.16, bcx, 7.95, bz - 1.78);                    // 상부 프레임
    m.box('metal', 0xc2c9ce, bw, 0.18, 0.16, bcx, 7.95, bz + 1.78);
    m.box('psdglass', 0xffffff, bw, 2.0, 0.07, bcx, 7.02, bz - 1.78);                 // 측면 유리
    m.box('psdglass', 0xffffff, bw, 2.0, 0.07, bcx, 7.02, bz + 1.78);
    m.box('metal', 0x9aa3a8, bw + 0.6, 0.2, 4.2, bcx, 8.28, bz);                       // 지붕
    for (let x = bx0; x <= bx1; x += 3.5) for (const dz of [-1.78, 1.78]) m.box('metal', 0xb6bec4, 0.14, 2.1, 0.14, x, 7.0, bz + dz);
    for (let x = bx0 + 4; x < bx1; x += 7) m.box('emit', 0xf6faff, 2.0, 0.06, 0.36, x, 8.16, bz);
    // 유리 엘리베이터 샤프트 3기 (1섬식 · 2섬식 · 역사측)
    for (const ex of [4.525, -8.325, 13.2]){
      const ew = ex === 13.2 ? 3.0 : 2.6, eh = ew / 2;
      m.box('psdglass', 0xffffff, ew, 7.3, 0.07, ex, 4.65, bz - eh);
      m.box('psdglass', 0xffffff, ew, 7.3, 0.07, ex, 4.65, bz + eh);
      m.box('psdglass', 0xffffff, 0.07, 7.3, ew, ex - eh, 4.65, bz);
      m.box('psdglass', 0xffffff, 0.07, 7.3, ew, ex + eh, 4.65, bz);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box('metal', 0x9aa3a8, 0.16, 8.0, 0.16, ex + sx * eh, 4.7, bz + sz * eh);
      m.box('metal', 0x8d969c, ew + 0.3, 0.24, ew + 0.3, ex, 8.36, bz);
      m.box('emit', 0xcfe8ff, ew - 0.9, 1.6, 0.06, ex, 4.6, bz);
      m.box('matte', 0x123b7a, ew + 0.1, 0.5, ew + 0.1, ex, 8.1, bz);                  // 상단 네이비 띠
      m.box('emit', 0x7dff9a, 0.34, 0.14, 0.08, ex, 2.9, bz - eh - 0.05);            // 층 표시등
    }
    // 역사측 계단 (구름다리 → 2층)
    m.box('matte', 0xb9c1c6, 3.0, 0.3, 7.5, 14.8, 5.15, bz + 1.2, -0.62, 0, 0);
    m.box('metal', 0xc2c9ce, 0.08, 1.0, 7.5, 13.5, 5.6, bz + 1.2, -0.62, 0, 0);
    m.box('metal', 0xc2c9ce, 0.08, 1.0, 7.5, 16.1, 5.6, bz + 1.2, -0.62, 0, 0);
  }
  // ---- 대형 아치형 유리 2층 신역사 (트랙 쪽 정면 x=14.4, y -0.5 .. 약 16) ----
  {
    const fx = 14.4, bx = 30.5, cx = (fx + bx) / 2, bw = bx - fx, bz = zc;
    // 앞 광장 포장
    m.box('matte', 0xaab1b5, 5.0, 0.16, L + 30, 12.0, GY + 0.08, zc);
    m.box('matte', 0xb8bfc2, 18.0, 0.16, 52, 39.5, GY + 0.08, bz);
    // 좌우 윙 (2층)
    for (const s of [-1, 1]){
      const wz = bz + s * 14.5;
      m.box('matte', 0xe9edf0, bw - 1.5, 10.5, 16.0, cx + 0.75, GY + 5.25, wz);
      m.box('glassblue', 0xffffff, 0.1, 2.2, 14.0, fx + 0.75, GY + 7.4, wz);
      m.box('glassblue', 0xffffff, 0.1, 2.2, 14.0, fx + 0.75, GY + 4.6, wz);
      m.box('matte', 0xcfd6da, bw - 1.0, 0.5, 16.6, cx + 0.75, GY + 10.75, wz);
      // 수직 리브
      for (let k = -3; k <= 3; k++) m.box('metal', 0xb4bdc3, 0.22, 10.4, 0.22, fx + 0.62, GY + 5.2, wz + k * 2.3);
    }
    // 중앙 홀 (2층 높이 + 아치 크라운)
    m.box('matte', 0xeef1f4, bw, 12.6, 13.0, cx, GY + 6.3, bz);
    // 중앙 정면 아치 유리 커튼월 (z-y 평면, x=fx+0.35)
    //   하부 직사각형 유리 + 상부 반원 아치
    const gx = fx - 0.16, gw = 0.10;
    m.box('psdglass', 0xffffff, gw, 7.6, 9.4, gx, GY + 4.3, bz);
    // 따뜻한 실내 조명 (유리 뒤)
    m.box('emit', 0xf0dcae, 0.06, 7.0, 8.8, gx + 0.08, GY + 4.3, bz);
    m.box('emit', 0xbfd8ea, 0.06, 1.2, 8.8, gx + 0.08, GY + 8.4, bz);
    // 아치 반원 (중심 y = GY+8.1, 반지름 4.7)
    const acy = GY + 8.1, ar = 4.7, nArc = 14;
    for (let i = 0; i < nArc; i++){
      const a0 = Math.PI * i / nArc, a1 = Math.PI * (i + 1) / nArc;
      const z0 = bz + ar * Math.cos(a0), y0 = acy + ar * Math.sin(a0);
      const z1 = bz + ar * Math.cos(a1), y1 = acy + ar * Math.sin(a1);
      m.strut('psdglass', 0xffffff, gx, y0, z0, gx, y1, z1, 0.1, 0.16);                 // 아치 유리
      m.strut('metal', 0xe4e9ec, gx - 0.12, y0, z0, gx - 0.12, y1, z1, 0.22, 0.3);       // 아치 리브
      m.strut('metal', 0xd7dde0, gx + 0.03, y0, z0, gx + 0.03, y1, z1, 0.16, 0.2);       // 안쪽 리브
      m.box('emit', 0xffe9c2, 0.06, 0.16, 0.5, gx + 0.02, acy + (ar - 0.8) * Math.sin((a0 + a1) / 2), bz + (ar - 0.8) * Math.cos((a0 + a1) / 2));
    }
    // 아치 안쪽 부채꼴 멀리언 (중심에서 방사형)
    for (let i = 1; i < 8; i++){
      const a = Math.PI * i / 8;
      m.strut('metal', 0xdde3e6, gx - 0.04, acy, bz, gx - 0.04, acy + ar * Math.sin(a), bz + ar * Math.cos(a), 0.1, 0.12);
    }
    // 상부 아치 지붕 (x-y 곡면, z=bz±6.6)
    const rp = []; const rcx = cx, rcy = GY + 12.6, rrx = bw / 2 + 0.3, rry = 3.4;
    for (let i = 0; i <= 14; i++){ const a = Math.PI * i / 14; rp.push([rcx + rrx * Math.cos(a), rcy + rry * Math.sin(a)]); }
    const roofGeo = ribbonGeometry(rp, bz - 6.7, bz + 6.7, 4, 4);
    const roofMat = new THREE.MeshStandardMaterial({ color: 0xb7c1c7, roughness: 0.4, metalness: 0.45, side: THREE.DoubleSide });
    const roofMesh = new THREE.Mesh(roofGeo, roofMat); roofMesh.userData.disposable = true; group.add(roofMesh);
    // 좌우 윙 지붕
    m.box('matte', 0xcfd6da, bw + 0.8, 0.3, 16.4, cx, GY + 11.05, bz - 14.5);
    m.box('matte', 0xcfd6da, bw + 0.8, 0.3, 16.4, cx, GY + 11.05, bz + 14.5);
    // KORAIL 물금역 대형 간판 (트랙 쪽 + 광장 쪽)
    const kTex = makeKorailSignTexture('물금역', 'Mulgeum', { w: 1024, h: 176 });
    WORLD.tempTextures.push(kTex);
    const kMat = new THREE.MeshBasicMaterial({ map: kTex, toneMapped: false, side: THREE.DoubleSide });
    m.box('matte', 0x081f4a, 0.22, 3.5, 20.6, fx - 0.14, GY + 15.6, bz);
    const k1 = new THREE.Mesh(new THREE.PlaneGeometry(20.2, 3.3), kMat); k1.position.set(fx - 0.28, GY + 15.6, bz); k1.rotation.y = -Math.PI / 2; k1.userData.disposable = true; group.add(k1);
    const k2 = new THREE.Mesh(new THREE.PlaneGeometry(20.2, 3.3), kMat); k2.position.set(bx + 0.1, GY + 15.6, bz); k2.rotation.y = Math.PI / 2; k2.userData.disposable = true; group.add(k2);
    for (const sx of [-7.5, 0, 7.5]) m.box('metal', 0x8d969c, 0.25, 3.2, 0.25, fx - 0.05, GY + 13.5, bz + sx);
    // 광장 쪽 출입구 캐노피 + 회전문 발광
    m.box('metal', 0x9aa3a8, 5.0, 0.34, 11.0, bx + 2.3, GY + 5.4, bz);
    m.box('emit', 0xfff1c8, 0.1, 3.2, 8.6, bx + 0.06, GY + 2.0, bz);
    for (const pz of [bz - 12, bz + 12]) m.box('matte', 0x123b7a, 0.14, 1.0, 4.4, fx - 0.08, GY + 1.9, pz);
  }
  // ---- 물금신도시 고층 아파트 단지 스카이라인 (밝은 크림 판상형 아파트 + 컬러 포인트 띠) ----
  // (v3.4 컷신용 csClean: 역사 정면 광장·도로가 보이도록 아파트 스카이라인은 생략)
  if (!opts.csClean) {
    const aptTex = makeAptTexture();
    const apts = [[40, zc - 62, 17, 46, 26], [42, zc - 30, 17, 54, 26], [44, zc + 4, 18, 58, 26], [43, zc + 38, 17, 50, 26],
                  [42, zc + 72, 17, 44, 26], [62, zc - 44, 18, 60, 26], [64, zc + 20, 18, 52, 26]];
    const aptCols = [0xd97a5a, 0x4f8a5a, 0x3f6fa8, 0xd9a05a, 0x5a7fa8];
    for (let i = 0; i < apts.length; i++){
      const a = apts[i];
      addTexBlock(group, a[0], a[1], a[2], a[3], a[4], aptTex, GY, 9.0, 9.0);
      m.box('matte', aptCols[i % aptCols.length], 0.35, a[3] * 0.86, 3.2, a[0] - a[2] / 2 - 0.12, GY + a[3] * 0.46, a[1]);   // 컬러 포인트 띠
      m.box('matte', 0xe4e8ea, a[2] - 3, 1.6, 3.2, a[0], GY + a[3] + 0.8, a[1]);          // 옥탑
      m.cyl('metal', 0xb4bcc2, 0.1, 0.1, 5.0, 6, a[0], GY + a[3] + 3.6, a[1]);
      m.sph('emit', 0xff3a2a, 0.26, a[0], GY + a[3] + 6.3, a[1]);
    }
    // 왼쪽 먼 스카이라인 (아주 먼 배경)
    for (let i = 0; i < 4; i++) addBlock(group, -108 - i * 11, zc - 70 + i * 48, 14, 18 + (i % 2) * 10, 18, ['winB', 'winA'][i % 2], GY);
  }
  // ---- 낙동강 방향 벚꽃 (연분홍 꽃잎 군집) ----
  {
    for (let z = stZ0 - 6; z < stZ1 + 14; z += 12) addCherryTree(m, -17.2 + (rnd() - 0.5) * 1.2, GY, z, 1.15 + rnd() * 0.35, rnd);
    for (let z = stZ0 + 2; z < stZ1 + 12; z += 16) addCherryTree(m, 34.2 + rnd() * 3, GY, z, 1.0 + rnd() * 0.3, rnd);
    // 꽃잎 카펫 (연분홍 바닥 패치)
    for (let i = 0; i < 14; i++) m.box('matte', [0xf7c6da, 0xf2b5cf, 0xfbd7e6][i % 3], 2.2 + rnd() * 2.4, 0.03, 3.0 + rnd() * 4.0, -14.0 - rnd() * 3.5, GY + 0.03, stZ0 + rnd() * (L + 20));
    // 벤치·가로등
    for (let z = stZ0 + 10; z < stZ1; z += 22){
      m.cyl('metal', 0x5f676d, 0.07, 0.1, 4.6, 8, -14.2, GY + 2.3, z);
      m.box('emit', 0xfff0c8, 0.4, 0.1, 0.5, -13.6, GY + 4.6, z);
    }
  }
  // ---- 역명 자립 간판 + 시계탑 (광장) ----
  {
    const pTex = makeBigBoardTexture('물금', 'Mulgeum', '#123b7a', [{ n: 'K', c: '#1e7fe0' }]);
    WORLD.tempTextures.push(pTex);
    const pMat = new THREE.MeshBasicMaterial({ map: pTex, toneMapped: false, side: THREE.DoubleSide });
    for (const pz of [zc - 21, zc + 21]){
      m.box('metal', 0x9aa3a8, 0.3, 5.4, 0.3, 36.0, GY + 2.7, pz - 4.6); m.box('metal', 0x9aa3a8, 0.3, 5.4, 0.3, 36.0, GY + 2.7, pz + 4.6);
      const p = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 2.15), pMat); p.position.set(35.9, GY + 5.1, pz); p.rotation.y = -Math.PI / 2; p.userData.disposable = true; group.add(p);
    }
  }

  m.build(group, { psdglass: PSD_GLASS_MAT, glassblue: new THREE.MeshStandardMaterial({ color: 0x7fb6dd, roughness: 0.08, metalness: 0.4, transparent: true, opacity: 0.55 }), navy: new THREE.MeshStandardMaterial({ color: 0x123b7a, roughness: 0.5, metalness: 0.3 }) });
  if (!opts.csClean) addStationWaiters(group, stopAt, DOOR_OFFSETS.map(d => stopAt - d).sort((a, b) => a - b), 8, 2.8, 3.0);
  if (!isDep){
    addStopMarkers(group, stZ0, stZ1, stopAt, 2.95);
    addSignalHead(group, -2.1, 3.9, Math.min(stZ1 - 2, stopAt + 13), { post: true, baseY: GY });
  }
}

/* ============================================================
   2) 동대구역 — 실제 동대구역형 선상 복합역사
      · 불투명 화이트/실버 스탠딩시임 메탈 패널 아치 지붕 (닫힌 매스)
      · 앞·뒤 대합실 파사드 = 거대한 부채꼴(원호) 유리 커튼월 (CanvasTexture 알루미늄 멀리언 + 청유리)
      · 두꺼운 석재 선상 대합실 데크 + 어두운 소핏 + 대형 구조 기둥숲 + LED 천장등 열
      · 에스컬레이터·계단 박스·유리 엘리베이터 + 승강장 번호판 1~14 + 6선(분기 매끄럽게 합류)
      · KORAIL 동대구역 / Dongdaegu Station 대형 발광 간판 + 코레일 블루 포인트 라인
      · 신세계백화점 동대구복합환승센터(베이지 석재 + 세로 유리 리브, 선로에서 떨어뜨려 배치) + 역전 광장·버스 환승장
   ============================================================ */
function makeRoofPanelTexture(){
  return cvsTex(512, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, 0);
    gr.addColorStop(0, '#cfd6da'); gr.addColorStop(0.5, '#eef2f4'); gr.addColorStop(1, '#c8d0d5');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 32){
      g.fillStyle = 'rgba(120,132,140,0.55)'; g.fillRect(x, 0, 3, h);
      g.fillStyle = 'rgba(255,255,255,0.75)'; g.fillRect(x + 3, 0, 2, h);
    }
    for (let y = 0; y < h; y += 128){ g.fillStyle = 'rgba(120,132,140,0.35)'; g.fillRect(0, y, w, 3); }
    for (let i = 0; i < 16; i++){
      const x = (i * 32) % w;
      g.fillStyle = i % 2 ? 'rgba(255,255,255,0.10)' : 'rgba(60,80,95,0.06)';
      g.fillRect(x, 0, 32, h);
    }
  });
}
function makeFanFacadeTexture(){
  /* 부채꼴(원호) 유리 커튼월 파사드 — 방사형 스포크 + 동심 원호 알루미늄 멀리언, 청유리, 따뜻한 대합실 불빛 */
  const w = 1024, h = 512;
  return cvsTex(w, h, (g) => {
    g.clearRect(0, 0, w, h);
    g.save();
    g.beginPath(); g.ellipse(w / 2, h - 2, w / 2 - 6, h - 8, 0, Math.PI, 2 * Math.PI, false); g.closePath(); g.clip();
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#bfdcee'); gr.addColorStop(0.45, '#9fc4dd'); gr.addColorStop(0.8, '#7fa9c6'); gr.addColorStop(1, '#5d89a8');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    const rg = g.createRadialGradient(w / 2, h, 40, w / 2, h, w * 0.55);
    rg.addColorStop(0, 'rgba(255,236,196,0.85)'); rg.addColorStop(0.5, 'rgba(255,220,160,0.28)'); rg.addColorStop(1, 'rgba(255,220,160,0)');
    g.fillStyle = rg; g.fillRect(0, 0, w, h);
    const CX = w / 2, CY = h, rnd = _rng(2024), nSect = 44;
    for (let i = 0; i < nSect; i++){
      const a0 = Math.PI + (Math.PI * i) / nSect, a1 = Math.PI + (Math.PI * (i + 1)) / nSect;
      for (let r = 26; r < h * 1.25; r += 46){
        const rr = r + 46;
        g.beginPath(); g.moveTo(CX + Math.cos(a0) * r, CY + Math.sin(a0) * r); g.arc(CX, CY, rr, a0, a1); g.lineTo(CX + Math.cos(a1) * rr, CY + Math.sin(a1) * rr); g.arc(CX, CY, r, a1, a0, true); g.closePath();
        const v = rnd();
        if (v < 0.4){ g.fillStyle = 'rgba(255,255,255,0.10)'; g.fill(); }
        else if (v < 0.75){ g.fillStyle = 'rgba(30,80,120,0.10)'; g.fill(); }
      }
    }
    g.strokeStyle = 'rgba(228,234,238,0.95)'; g.lineWidth = 4;
    for (let r = 46; r < h * 1.2; r += 46){ g.beginPath(); g.arc(CX, CY, r, Math.PI, 2 * Math.PI); g.stroke(); }
    g.lineWidth = 7;
    for (let r = 138; r < h * 1.2; r += 138){ g.beginPath(); g.arc(CX, CY, r, Math.PI, 2 * Math.PI); g.stroke(); }
    g.strokeStyle = 'rgba(232,238,242,0.95)'; g.lineWidth = 3.5;
    for (let i = 0; i <= nSect; i++){
      const a = Math.PI + (Math.PI * i) / nSect;
      g.beginPath(); g.moveTo(CX, CY); g.lineTo(CX + Math.cos(a) * h * 1.3, CY + Math.sin(a) * h * 1.3); g.stroke();
    }
    g.lineWidth = 8;
    for (let i = 0; i <= 11; i++){
      const a = Math.PI + (Math.PI * i) / 11;
      g.beginPath(); g.moveTo(CX, CY); g.lineTo(CX + Math.cos(a) * h * 1.3, CY + Math.sin(a) * h * 1.3); g.stroke();
    }
    // 아래쪽 대합실 창 띠 (유리 + 밝은 내부)
    g.fillStyle = 'rgba(255,246,224,0.92)'; g.fillRect(0, h - 46, w, 46);
    g.strokeStyle = 'rgba(40,60,75,0.75)'; g.lineWidth = 5;
    for (let x = 0; x <= w; x += 64){ g.beginPath(); g.moveTo(x, h - 46); g.lineTo(x, h); g.stroke(); }
    g.strokeRect(0, h - 46, w, 44);
    g.lineWidth = 30; g.strokeStyle = '#dde3e7'; g.beginPath(); g.ellipse(w / 2, h - 2, w / 2 - 12, h - 14, 0, Math.PI, 2 * Math.PI, false); g.stroke();
    g.lineWidth = 9; g.strokeStyle = '#1e6fd0'; g.beginPath(); g.ellipse(w / 2, h - 2, w / 2 - 30, h - 32, 0, Math.PI, 2 * Math.PI, false); g.stroke();
    g.restore();
    g.lineWidth = 14; g.strokeStyle = 'rgba(214,221,225,1)'; g.beginPath(); g.ellipse(w / 2, h - 2, w / 2 - 3, h - 5, 0, Math.PI, 2 * Math.PI, false); g.stroke();
  });
}
function makeShinsegaeTexture(){
  /* 신세계백화점 동대구점 풍: 베이지 석재 + 세로 유리 리브 커튼월 (타일) */
  return cvsTex(256, 256, (g, w, h) => {
    g.fillStyle = '#e9e2d3'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(160,148,128,0.55)'; g.lineWidth = 2;
    for (let y = 0; y < h; y += 32){ g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    for (let r = 0; r < 8; r++) for (let x = (r % 2) * 32; x < w; x += 64){ g.beginPath(); g.moveTo(x, r * 32); g.lineTo(x, r * 32 + 32); g.stroke(); }
    for (const gx of [72, 168]){
      const gr = g.createLinearGradient(gx, 0, gx + 40, 0);
      gr.addColorStop(0, '#8fb8d4'); gr.addColorStop(0.45, '#d8ecf7'); gr.addColorStop(1, '#6f9dbd');
      g.fillStyle = gr; g.fillRect(gx, 0, 40, h);
      g.strokeStyle = 'rgba(245,248,250,0.95)'; g.lineWidth = 4; g.strokeRect(gx, 0, 40, h);
      g.strokeStyle = 'rgba(60,90,110,0.45)'; g.lineWidth = 2;
      for (let y = 0; y < h; y += 32){ g.beginPath(); g.moveTo(gx, y); g.lineTo(gx + 40, y); g.stroke(); }
    }
    g.fillStyle = 'rgba(250,248,242,0.9)'; g.fillRect(0, 0, 6, h); g.fillRect(w - 6, 0, 6, h);
  });
}
function makeStoneTexture(){
  return cvsTex(256, 256, (g, w, h) => {
    g.fillStyle = '#d8cfbd'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(150,138,118,0.5)'; g.lineWidth = 2;
    for (let y = 0; y < h; y += 42){ g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    for (let r = 0; r < 6; r++) for (let x = (r % 2) * 44; x < w; x += 88){ g.beginPath(); g.moveTo(x, r * 42); g.lineTo(x, r * 42 + 42); g.stroke(); }
    for (let i = 0; i < 60; i++){ g.fillStyle = 'rgba(255,255,255,0.10)'; g.fillRect((i * 47) % w, (i * 89) % h, 18, 2); }
  });
}
function addTexBlock(group, x, z, w, h, d, tex, baseY, tileW, tileH){
  const tx = tex.clone(); tx.needsUpdate = true; tx.wrapS = tx.wrapT = THREE.RepeatWrapping;
  tx.repeat.set(Math.max(1, Math.round(d / (tileW || 8))), Math.max(1, Math.round(h / (tileH || 8))));
  const side = new THREE.MeshStandardMaterial({ map: tx, roughness: 0.62, metalness: 0.08 });
  WORLD.tempTextures.push(tx);
  const mesh = new THREE.Mesh(G_BOX, [side, side, ROOF_MAT, ROOF_MAT, side, side]);
  mesh.scale.set(w, h, d); mesh.position.set(x, (baseY === undefined ? -7 : baseY) + h / 2, z);
  group.add(mesh); return mesh;
}
function buildDongdaeguStation(group, stInfo, stZ0, stZ1, stopAt, lineKind, opts){
  opts = opts || {};
  const isDep = !!opts.isDeparture;
  WORLD.theme = '동대구';
  const L = stZ1 - stZ0;
  const zc = (stZ0 + stZ1) / 2;
  const m = new Merger();
  const rnd = _rng(1414);
  const GY = -0.5;
  const GY_ST = STREET_Y;
  const zA = stZ0 + 1.5, zB = stZ1 - 1.0;
  const zC = (zA + zB) / 2, zLen = zB - zA;

  WORLD.feat = Object.assign(WORLD.feat || {}, { dongdaegu: true, dongdaeguTracks: 6, dongdaeguClosedMass: true, dongdaeguFanFacade: true, dongdaeguGlassArc: true, dongdaeguVault: true, dongdaeguShinsegae: true, dongdaeguPlatformNos: 14, dongdaeguDeck: true, dongdaeguRoofPanel: true });

  // ---- 6선: 본선(0,-3.8) + 추가 4선(9.0, 12.8, -12.8, -16.6) — 분기(turnout)로 매끄럽게 합류, 섹션 끝(secL)에서 딱 맞게 종료 ----
  const secL = (G.route && G.route.sections[G.secIdx]) ? G.route.sections[G.secIdx].len : stZ1;
  const trkZ0 = stZ0 - 70, trkZ1 = Math.min(secL, stZ1 + 12);
  addExtraTrack(group, 9.0, trkZ0, trkZ1, { from: 0, turn: 44 });
  addExtraTrack(group, 12.8, trkZ0 + 20, trkZ1, { from: 9.0, turn: 26 });
  addExtraTrack(group, -12.8, trkZ0, trkZ1, { from: -3.8, turn: 44 });
  addExtraTrack(group, -16.6, trkZ0 + 20, trkZ1, { from: -12.8, turn: 26 });
  // 자갈 도상 마당 (역 구간 전체 — 섹션 끝을 넘지 않는다)
  m.box('matte', 0x8a8177, 37.6, 0.28, (trkZ1 - trkZ0 + 12), -2.0, -0.47, (trkZ0 - 12 + trkZ1) / 2);
  for (const tx of [9.0, 12.8, -12.8, -16.6]){
    m.box('metal', 0x262b2f, 0.05, 0.055, trkZ1 - trkZ0, tx, 5.92, (trkZ0 + trkZ1) / 2);
    m.box('metal', 0x33393e, 0.035, 0.04, trkZ1 - trkZ0, tx, 6.34, (trkZ0 + trkZ1) / 2);
  }

  // ---- 2개 섬식 승강장 ----
  addPlatformSlab(group, m, 1.95, 7.10, stZ0, stZ1, ['l', 'r']);
  addPlatformSlab(group, m, -10.90, -5.75, stZ0, stZ1, ['l', 'r']);

  // ---- 승강장 번호판 1 ~ 14 (1~7: 1섬식 / 8~14: 2섬식) ----
  {
    const noMat = [];
    for (let n = 1; n <= 14; n++) noMat.push(new THREE.MeshBasicMaterial({ map: makePlatNoTexture(n), toneMapped: false, side: THREE.DoubleSide }));
    for (let k = 0; k < 7; k++){
      const bz0 = stZ0 + 12 + k * ((L - 24) / 6);
      for (const side of [0, 1]){
        const px = side === 0 ? 4.52 : -8.32, n = side === 0 ? (k + 1) : (k + 8);
        const zz = bz0 + (side === 0 ? -2.2 : 2.2);
        m.box('matte', 0x0e2f66, 0.1, 1.0, 0.82, px, 6.55, zz);
        for (const sgn of [-1, 1]){
          const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.95), noMat[n - 1]);
          pl.position.set(px + sgn * 0.061, 6.55, zz); pl.rotation.y = sgn > 0 ? Math.PI / 2 : -Math.PI / 2; pl.userData.disposable = true; group.add(pl);
        }
        m.cyl('metal', 0x8b939a, 0.03, 0.03, 1.0, 6, px, 7.55, zz);
      }
    }
  }
  // 벤치
  for (const px of [5.9, -7.0]) for (let z = stZ0 + 14; z < stZ1 - 8; z += 24){
    m.box('metal', 0x8f979c, 0.55, 0.1, 3.0, px, 1.52, z);
    m.box('matte', 0x3f464c, 0.5, 0.46, 0.16, px, 1.27, z - 1.1);
    m.box('matte', 0x3f464c, 0.5, 0.46, 0.16, px, 1.27, z + 1.1);
  }

  // ---- 선상 대합실 데크 (두꺼운 석재 바닥 + 어두운 소핏): 선로 6선 위를 통째로 덮는 웅장한 매스 ----
  const DK0 = 8.20, DK1 = 9.65;
  m.box('matte', 0xd9d2c3, 46.4, DK1 - DK0, zLen + 1.2, -2.0, (DK0 + DK1) / 2, zC);
  m.box('matte', 0xe6e0d2, 46.8, 0.28, 0.5, -2.0, DK1 - 0.2, zA - 0.1);
  m.box('matte', 0xe6e0d2, 46.8, 0.28, 0.5, -2.0, DK1 - 0.2, zB + 0.1);
  m.box('matte', 0x1e6fd0, 46.5, 0.3, 0.14, -2.0, DK0 + 0.75, zA - 0.62);
  m.box('matte', 0x1e6fd0, 46.5, 0.3, 0.14, -2.0, DK0 + 0.75, zB + 0.62);
  m.box('matte', 0x232930, 45.0, 0.22, zLen, -2.0, DK0 - 0.06, zC);
  // 데크 하부 대형 구조 기둥 4열 + 횡량
  const colXs = [-19.6, -14.7, 10.95, 15.7];
  for (let z = zA + 4; z <= zB - 2; z += 11.5){
    for (const cx of colXs){
      m.box('matte', 0x454d54, 0.86, 7.4, 0.86, cx, 4.1, z);
      m.box('metal', 0xb9c1c6, 1.5, 0.42, 1.5, cx, 7.55, z);
      m.box('matte', 0x2f363c, 1.25, 0.6, 1.25, cx, 1.28, z);
    }
    m.box('metal', 0x323a41, 42.0, 0.5, 0.62, -1.95, 7.72, z);
  }
  // 천장 LED 조명열 (긴 연속 라인 + 매립등)
  for (const lx of [-17.2, -8.3, 4.5, 13.3]){
    m.box('matte', 0x11161a, 0.9, 0.12, zLen - 10, lx, 7.93, zC);
    for (let z = zA + 6; z < zB - 2; z += 6){
      m.box('emit', 0xf6faff, 0.62, 0.07, 3.4, lx, 7.85, z);
      m.box('emit', 0xdfeeff, 0.2, 0.06, 3.0, lx - 0.34, 7.85, z);
      m.box('emit', 0xdfeeff, 0.2, 0.06, 3.0, lx + 0.34, 7.85, z);
    }
  }
  // ---- 에스컬레이터 · 계단 박스 · 유리 엘리베이터 (승강장 ↔ 대합실) ----
  for (const px of [4.52, -8.32]){
    for (const ez of [stopAt - 44, stopAt - 14]){
      if (ez < stZ0 + 8 || ez > stZ1 - 8) continue;
      m.box('metal', 0x9aa3a8, 2.4, 0.45, 11.0, px, 4.55, ez, -0.64, 0, 0);
      m.box('psdglass', 0xffffff, 0.07, 1.05, 11.0, px - 1.22, 5.15, ez, -0.64, 0, 0);
      m.box('psdglass', 0xffffff, 0.07, 1.05, 11.0, px + 1.22, 5.15, ez, -0.64, 0, 0);
      m.box('metal', 0xb9c1c6, 2.7, 0.4, 2.1, px, 8.05, ez - 4.7);
      m.box('metal', 0xb9c1c6, 2.7, 0.4, 2.1, px, 1.05, ez + 4.7);
      m.box('emit', 0xfff6dd, 2.0, 0.07, 0.3, px, 8.28, ez - 4.7);
    }
    const lz = stopAt - 60;
    if (lz > stZ0 + 6){
      for (const sgn of [-1, 1]){
        m.box('psdglass', 0xffffff, 2.2, 6.4, 0.07, px, 4.6, lz + sgn * 1.1);
        m.box('psdglass', 0xffffff, 0.07, 6.4, 2.2, px + sgn * 1.1, 4.6, lz);
      }
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box('metal', 0x9aa3a8, 0.16, 7.0, 0.16, px + sx * 1.1, 4.55, lz + sz * 1.1);
      m.box('emit', 0xcfe8ff, 1.4, 1.6, 0.06, px, 4.3, lz);
    }
  }

  // ---- 선상 대합실 건물 (닫힌 매스): 불투명 메탈 아치 지붕 + 부채꼴 유리 커튼월 파사드 ----
  {
    const vx0 = -23.0, vx1 = 19.0, vcx = (vx0 + vx1) / 2, vrx = (vx1 - vx0) / 2;
    const springY = DK1, apexY = 29.2, vry = apexY - springY;
    const archPts = [];
    const N = 22;
    for (let i = 0; i <= N; i++){ const a = Math.PI * i / N; archPts.push([vcx + vrx * Math.cos(a), springY + vry * Math.sin(a)]); }
    // 불투명 스탠딩시임 메탈 패널 아치 지붕
    const roofTex = makeRoofPanelTexture();
    roofTex.wrapS = roofTex.wrapT = THREE.RepeatWrapping;
    WORLD.tempTextures.push(roofTex);
    const roofMat = new THREE.MeshStandardMaterial({ map: roofTex, color: 0xffffff, roughness: 0.42, metalness: 0.42, side: THREE.DoubleSide });
    const roofGeo = ribbonGeometry(archPts, zA, zB, 11, 11);
    const roofMesh = new THREE.Mesh(roofGeo, roofMat); roofMesh.userData.disposable = true; group.add(roofMesh);
    // 외부 아치 리브 (실버, 11.5m 간격) + 처마 블루 라인
    for (let z = zA; z <= zB + 0.01; z += 11.5){
      for (let i = 0; i < N; i++){
        const A = archPts[i], B = archPts[i + 1];
        m.strut('metal', 0xd3dade, A[0], A[1] + 0.16, z, B[0], B[1] + 0.16, z, 0.42, 0.46);
      }
    }
    m.box('metal', 0xeef2f4, 0.5, 0.62, zLen + 0.4, vx0 - 0.1, springY + 0.12, zC);
    m.box('metal', 0xeef2f4, 0.5, 0.62, zLen + 0.4, vx1 + 0.1, springY + 0.12, zC);
    m.box('matte', 0x1e6fd0, 0.2, 0.26, zLen + 0.4, vx0 - 0.38, springY + 0.12, zC);
    m.box('matte', 0x1e6fd0, 0.2, 0.26, zLen + 0.4, vx1 + 0.38, springY + 0.12, zC);
    // 부채꼴(원호) 유리 커튼월 파사드 — 앞(도착 방향, -z)과 뒤(+z)
    const fTex = makeFanFacadeTexture();
    WORLD.tempTextures.push(fTex);
    const fMat = new THREE.MeshBasicMaterial({ map: fTex, transparent: false, alphaTest: 0.5, toneMapped: false, side: THREE.DoubleSide });
    const fw = vrx * 2 + 2.2, fh = vry + 0.6;
    for (const fz of [zA, zB]){
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(fw, fh), fMat);
      pl.position.set(vcx, springY + (fh - 0.6) / 2, fz + (fz === zA ? -0.08 : 0.08));
      pl.rotation.y = fz === zA ? Math.PI : 0;
      pl.userData.disposable = true; group.add(pl);
      const dz = fz === zA ? -0.34 : 0.34;
      for (let i = 0; i < N; i++){
        const A = archPts[i], B = archPts[i + 1];
        m.strut('metal', 0xe8edf0, A[0], A[1], fz + dz, B[0], B[1], fz + dz, 0.7, 0.8);
      }
      m.box('matte', 0x1e6fd0, fw, 0.34, 0.2, vcx, springY + 0.5, fz + dz);
    }
    // 대형 발광 간판 — 지붕 위 KORAIL 동대구역 (앞·뒤) + 파사드 하단 '동대구역 Dongdaegu Station'
    const kTex = makeKorailSignTexture('동대구역', 'Dongdaegu Station', { w: 1280, h: 192, bg: '#0a2a63' });
    WORLD.tempTextures.push(kTex);
    const kMat = new THREE.MeshBasicMaterial({ map: kTex, toneMapped: false, side: THREE.DoubleSide });
    for (const fzr of [[zA - 0.75, Math.PI], [zB + 0.75, 0]]){
      const fz = fzr[0], ry = fzr[1];
      m.box('matte', 0x081f4a, 25.0, 3.6, 0.5, vcx, apexY + 2.1, fz);
      const sp = new THREE.Mesh(new THREE.PlaneGeometry(24.4, 3.3), kMat);
      sp.position.set(vcx, apexY + 2.1, fz + (ry === Math.PI ? -0.28 : 0.28)); sp.rotation.y = ry; sp.userData.disposable = true; group.add(sp);
      for (const sx of [-8, 8]) m.box('metal', 0x8d969c, 0.3, 2.2, 0.3, vcx + sx, apexY + 0.2, fz);
    }
    const bTex = makeBigBoardTexture('동대구역', 'Dongdaegu Station', '#0d2f66', [{ n: 'K', c: '#1e7fe0' }]);
    WORLD.tempTextures.push(bTex);
    const bMat = new THREE.MeshBasicMaterial({ map: bTex, toneMapped: false, side: THREE.DoubleSide });
    // 파사드 앞쪽으로 돌前한 대형 간판 (데크 코핑 위, 유리 파사드 앞에 떠 있는 전광판)
    for (const fzr of [[zA - 1.15, Math.PI], [zB + 1.15, 0]]){
      const fz = fzr[0], ry = fzr[1];
      m.box('matte', 0x081f4a, 19.2, 2.7, 0.3, vcx, springY + 1.55, fz);
      m.box('metal', 0xb9c1c6, 19.6, 0.18, 0.42, vcx, springY + 2.85, fz);
      const bp = new THREE.Mesh(new THREE.PlaneGeometry(18.8, 2.5), bMat);
      bp.position.set(vcx, springY + 1.55, fz + (ry === Math.PI ? -0.17 : 0.17)); bp.rotation.y = ry; bp.userData.disposable = true; group.add(bp);
      for (const sx of [-8, 0, 8]) m.box('metal', 0x8d969c, 0.16, 1.4, 0.16, vcx + sx, springY + 0.5, fz);
    }
    // 대합실 내부 매다는 간판 + 천장 조명
    for (const hz of [zA + 14, zB - 14]){
      m.box('matte', 0x0e2a55, 0.2, 2.4, 14.0, vcx, 16.5, hz);
      for (const sgn of [-1, 1]){
        const hp = new THREE.Mesh(new THREE.PlaneGeometry(13.4, 2.2), bMat);
        hp.position.set(vcx, 16.5, hz + sgn * 0.11); hp.rotation.y = sgn > 0 ? 0 : Math.PI; hp.userData.disposable = true; group.add(hp);
      }
      for (const hx of [-7, 7]) m.cyl('metal', 0x8b939a, 0.05, 0.05, 0.9, 6, vcx + hx, 18.1, hz);
    }
    for (let z = zA + 6; z < zB; z += 9) m.box('emit', 0xfff3d8, 26.0, 0.14, 0.5, vcx, 26.6, z);
  }

  // ---- 신세계백화점 동대구복합환승센터 (선로에서 떨어진 오른쪽 x 38..82: 베이지 석재 + 세로 유리 리브) ----
  {
    const sgTex = makeShinsegaeTexture(), stTex = makeStoneTexture();
    const bx = 60, bsgz = zc - 8;
    addTexBlock(group, bx, bsgz, 44, 40, 68, sgTex, GY_ST, 9.0, 9.0);
    addTexBlock(group, bx - 1.5, bsgz, 47, 11, 72, stTex, GY_ST, 9.0, 5.5);
    m.box('matte', 0xe8e2d6, 45, 1.1, 69, bx, GY_ST + 40.6, bsgz);
    for (let z = bsgz - 32; z <= bsgz + 32; z += 4){
      m.box('metal', 0xf0ebe0, 0.35, 38.5, 0.5, bx - 22.1, GY_ST + 20.5, z);
      if (((z - bsgz + 32) % 8) === 0) m.box('glassblue', 0xffffff, 0.12, 36.0, 2.4, bx - 22.05, GY_ST + 20, z + 2);
    }
    m.box('matte', 0x4f8a4a, 34, 0.5, 50, bx, GY_ST + 41.7, bsgz);
    for (let i = 0; i < 8; i++) addTree(m, bx - 14 + (i % 4) * 8, bsgz - 20 + (i >> 2) * 30 + (i % 3) * 4, GY_ST + 42, 1.5, rnd, true);
    const shTex = makeShopSignTexture('SHINSEGAE', '신세계백화점 동대구점 · Dongdaegu Complex Transfer Center', '#f1ece1', '#3d3a36');
    WORLD.tempTextures.push(shTex);
    const shMat = new THREE.MeshBasicMaterial({ map: shTex, toneMapped: false });
    m.box('matte', 0xeae4d6, 0.3, 6.0, 33.0, bx - 22.35, GY_ST + 35.0, bsgz);
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(32.2, 5.6), shMat); sh.position.set(bx - 22.55, GY_ST + 35.0, bsgz); sh.rotation.y = -Math.PI / 2; sh.userData.disposable = true; group.add(sh);
    const ctTex = makeShopSignTexture('동대구복합환승센터', 'BUS · TAXI · METRO', '#12326e', '#ffffff');
    WORLD.tempTextures.push(ctTex);
    const ctMat = new THREE.MeshBasicMaterial({ map: ctTex, toneMapped: false });
    const ct = new THREE.Mesh(new THREE.PlaneGeometry(26, 3.4), ctMat); ct.position.set(bx - 25.1, GY_ST + 8.6, bsgz); ct.rotation.y = -Math.PI / 2; ct.userData.disposable = true; group.add(ct);
    // 역사 대합실 ↔ 백화점 연결 스카이브리지
    m.box('matte', 0xe8edf0, 16.5, 3.0, 4.2, 30.0, 13.4, zc - 18);
    m.box('glassblue', 0xffffff, 16.5, 1.6, 0.1, 30.0, 13.6, zc - 18 - 2.05);
    m.box('glassblue', 0xffffff, 16.5, 1.6, 0.1, 30.0, 13.6, zc - 18 + 2.05);
    m.box('metal', 0xc2c9ce, 17.0, 0.2, 4.6, 30.0, 15.0, zc - 18);
  }
  // ---- 넓은 역전 광장 + 버스 환승장 실루엣 (왼쪽 x -26..-64, 도로면 y=-7) ----
  {
    const pz0 = zc - 150, pz1 = zc + 46, pl = pz1 - pz0, pc = (pz0 + pz1) / 2;
    m.box('matte', 0xb9bfc0, 36, 0.22, pl, -45, GY_ST + 0.12, pc);
    m.box('matte', 0x8e969a, 0.22, 0.32, pl, -27, GY_ST + 0.2, pc);
    for (let z = pz0 + 10; z < pz1; z += 22) addTree(m, -31 - (Math.floor(z / 22) % 3) * 6, z, GY_ST + 0.2, 1.05, rnd, true);
    for (let z = pz0 + 20; z < pz1; z += 44){
      m.cyl('metal', 0x5f676d, 0.1, 0.14, 8.5, 8, -48, GY_ST + 4.25, z);
      m.box('emit', 0xfff3d0, 1.6, 0.14, 0.6, -48, GY_ST + 8.6, z);
    }
    for (let k = 0; k < 5; k++){
      const sz = zc - 30 + k * 15;
      m.box('metal', 0x59636b, 0.1, 2.6, 6.4, -50.5, GY_ST + 1.5, sz);
      m.box('metal', 0x3f4a52, 2.6, 0.14, 6.8, -49.4, GY_ST + 2.85, sz);
      m.box('psdglass', 0xffffff, 0.06, 2.0, 6.0, -50.42, GY_ST + 1.55, sz);
      m.box('emit', 0x2f7fd6, 0.08, 0.5, 6.2, -50.36, GY_ST + 2.95, sz);
      m.box('matte', 0x8a6a42, 0.5, 0.09, 4.4, -49.8, GY_ST + 0.75, sz);
      for (const pz of [sz - 2.8, sz + 2.8]) m.box('metal', 0x7d858a, 0.1, 2.6, 0.1, -50.5, GY_ST + 1.3, pz);
    }
    const busZ = [zc - 22, zc + 2, zc + 24];
    for (let i = 0; i < 3; i++){
      const bus = buildCarModel('bus', i === 1 ? 0x2f7fd6 : (i === 0 ? 0x2fa05a : 0xd7352e));
      bus.position.set(-44.5, GY_ST + 0.1, busZ[i]); bus.rotation.y = Math.PI / 2;
      group.add(bus);
    }
    const taxi = buildCarModel('taxi', 0xf39c12); taxi.position.set(-36.5, GY_ST + 0.1, zc + 34); taxi.rotation.y = Math.PI / 2; group.add(taxi);
    m.box('matte', 0xa9b0b4, 4.6, 8.2, 13.0, -23.5, GY_ST + 4.1, zc + 12);
    m.box('metal', 0xc2c9ce, 5.2, 0.3, 13.6, -23.5, GY_ST + 8.3, zc + 12);
  }

  m.build(group, { psdglass: PSD_GLASS_MAT, glassblue: new THREE.MeshStandardMaterial({ color: 0x7fb6dd, roughness: 0.08, metalness: 0.4, transparent: true, opacity: 0.55 }) });
  addStationWaiters(group, stopAt, DOOR_OFFSETS.map(d => stopAt - d).sort((a, b) => a - b), 10, 2.8, 3.2);
  if (!isDep){
    addStopMarkers(group, stZ0, stZ1, stopAt, 2.95);
    addSignalHead(group, -2.1, 3.9, Math.min(stZ1 - 2, stopAt + 13), { post: true, baseY: GY });
  }
}

/* ============================================================
   3) 시골 지상역 테마 빌더 — 삼랑진(분기 철골 박공) · 밀양(메탈·유리 물결) · 청도(우드·벽돌 + 산)
   ============================================================ */
function buildCountryStationArch(group, stInfo, stZ0, stZ1, stopAt, lineKind, opts){
  opts = opts || {};
  const ko = stInfo.ko;
  const isDep = !!opts.isDeparture;
  WORLD.theme = ko;
  const L = stZ1 - stZ0, zc = (stZ0 + stZ1) / 2;
  const m = new Merger();
  const rnd = _rng(ko === '밀양' ? 6262 : (ko === '청도' ? 3737 : 5151));
  const GY = -0.5;
  const pbx = ko === '밀양' ? 9.8 : (ko === '청도' ? 7.9 : 8.6);
  const signTex = makeSignTexture(ko, stInfo.en, 'country');
  WORLD.tempTextures.push(signTex);
  const signMat = new THREE.MeshBasicMaterial({ map: signTex, toneMapped: false, side: THREE.DoubleSide });
  const doorsSorted = DOOR_OFFSETS.map(d => stopAt - d).sort((a, b) => a - b);

  // 공통: 승강장 슬래브 (1면 상대식)
  addPlatformSlab(group, m, 1.95, pbx, stZ0, stZ1, ['l']);
  // 공통: 후면 울타리(역 테마별 재질)
  const fenceCol = ko === '청도' ? 0x8a5a32 : (ko === '밀양' ? 0x9aa4ab : 0x5f6f7a);
  const fenceH = ko === '청도' ? 1.05 : 1.3;
  for (let z = stZ0 + 1; z <= stZ1; z += 2.8) m.box('matte', fenceCol, 0.1, fenceH, 0.1, pbx, 1.0 + fenceH / 2, z);
  m.box('metal', fenceCol, 0.08, 0.08, L, pbx, 1.0 + fenceH, zc);
  m.box('metal', fenceCol, 0.07, 0.07, L, pbx, 1.0 + fenceH * 0.55, zc);
  // 역명 자립 보드 2개 (양면)
  for (const sz of [stopAt - 14, stopAt - 52]){
    if (sz < stZ0 + 4) continue;
    for (const k of [-2.3, 2.3]) m.box('metal', 0x6f777d, 0.12, 2.9, 0.12, pbx - 0.9, 1.45, sz + k);
    m.box('matte', 0x12326e, 0.1, 1.4, 5.0, pbx - 0.72, 2.55, sz);
    const p1 = new THREE.Mesh(new THREE.PlaneGeometry(4.9, 1.24), signMat); p1.position.set(pbx - 0.8, 2.55, sz); p1.rotation.y = -Math.PI / 2; p1.userData.disposable = true; group.add(p1);
    const p2 = new THREE.Mesh(new THREE.PlaneGeometry(4.9, 1.24), signMat); p2.position.set(pbx - 0.64, 2.55, sz); p2.rotation.y = Math.PI / 2; p2.userData.disposable = true; group.add(p2);
  }
  // 공통: 벤치 2개
  for (const bz of [stopAt - 30, stopAt - 62]){
    if (bz < stZ0 + 5) continue;
    m.box('matte', 0x8a6a42, 0.56, 0.09, 2.6, pbx - 1.4, 1.5, bz);
    for (const k of [-1.0, 1.0]) m.box('metal', 0x7d858a, 0.5, 0.46, 0.14, pbx - 1.4, 1.26, bz + k);
  }
  // 공통: 가로등
  for (let z = stZ0 + 10; z < stZ1; z += 26){
    m.box('metal', 0x5f676d, 0.12, 4.4, 0.12, pbx - 3.4, 3.2, z);
    m.box('metal', 0x5f676d, 1.2, 0.08, 0.08, pbx - 3.9, 5.35, z);
    m.box('emit', 0xfff2cc, 0.55, 0.12, 0.26, pbx - 4.4, 5.3, z);
  }

  if (ko === '삼랑진'){
    /* 경부선 · 경전선 분기역 — 왼쪽에 경전선 추가 선로 + 철골 박공 캐노피 + 분기역사 */
    WORLD.feat.samrangjin = true;
    const secL = (G.route && G.route.sections[G.secIdx]) ? G.route.sections[G.secIdx].len : stZ1;
    const brZ1 = Math.min(stZ1 + 25, secL);
    addExtraTrack(group, -7.6, Math.max(-BACK_EXT_V32 + 10, stZ0 - 45), brZ1, { from: -3.8, turn: 30, from2: -3.8, turn2: 22 });
    m.box('metal', 0x262b2f, 0.05, 0.055, brZ1 - stZ0 + 45, -7.6, 5.92, (stZ0 - 45 + brZ1) / 2);
    m.box('metal', 0x33393e, 0.035, 0.04, brZ1 - stZ0 + 45, -7.6, 6.34, (stZ0 - 45 + brZ1) / 2);
    for (let z = stZ0 - 30; z < stZ1 + 20; z += 24) m.box('metal', 0x8f979c, 0.09, 1.3, 0.09, -7.6, 6.6, z);
    // 분기 선로 표지 (경전선 방향 안내)
    const tTex = makeTransSignTexture('K', '경전선 · 부산 방면', '#2f8a5f');
    WORLD.tempTextures.push(tTex);
    const tMat = new THREE.MeshBasicMaterial({ map: tTex, toneMapped: false, side: THREE.DoubleSide });
    for (const tz of [stopAt - 20, stopAt - 60]){
      if (tz < stZ0 + 6) continue;
      m.box('matte', 0x10151a, 3.9, 0.98, 0.1, 4.2, 5.5, tz);
      for (const sgn of [-1, 1]){
        const tp = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 0.92), tMat); tp.position.set(4.2, 5.5, tz + sgn * 0.07); tp.rotation.y = sgn > 0 ? 0 : Math.PI; tp.userData.disposable = true; group.add(tp);
      }
      for (const hx of [2.4, 6.0]) m.cyl('metal', 0x8b939a, 0.025, 0.025, 0.9, 6, hx, 6.4, tz);
    }
    // 철골 박공(삼각) 캐노피 — 중앙 기둥 x=5.2, 지붕 능선 x=5.2 y=6.3
    const cx = 5.2, eaveY = 4.5, ridgeY = 6.35, half = 3.3, ang = Math.atan2(ridgeY - eaveY, half);
    for (let z = stZ0 + 6; z < stZ1; z += 12){
      m.box('metal', 0x4f6f80, 0.3, 4.6, 0.3, cx, 1.0 + 2.3, z);
      m.strut('metal', 0x4f6f80, cx - 2.9, eaveY, z, cx, ridgeY, z, 0.18, 0.2);
      m.strut('metal', 0x4f6f80, cx, ridgeY, z, cx + 2.9, eaveY, z, 0.18, 0.2);
      m.strut('metal', 0x4f6f80, cx, eaveY + 0.5, z, cx - 1.6, eaveY + 0.5, z, 0.12, 0.14);
      m.strut('metal', 0x4f6f80, cx, eaveY + 0.5, z, cx + 1.6, eaveY + 0.5, z, 0.12, 0.14);
    }
    // 지붕 패널 (양쪽 경사, 주름 철판 느낌 — 슬레이트 그레이/그린)
    for (const s of [-1, 1]){
      m.box('metal', s < 0 ? 0x9fb0b4 : 0x93a6ab, half / Math.cos(ang) + 0.3, 0.14, L + 3, cx + s * half / 2, (eaveY + ridgeY) / 2 + 0.08, zc, 0, 0, s < 0 ? ang : -ang);
    }
    m.box('metal', 0x3c5866, 0.3, 0.22, L + 3.2, cx, ridgeY + 0.2, zc);          // 능선 캡
    for (let z = stZ0 + 4; z < stZ1; z += 6) m.box('emit', 0xf4f9ff, 0.42, 0.07, 1.9, cx, eaveY - 0.05, z);
    // 분기역사 (철골 + 벽돌 저층, ㄱ자)
    const hx = pbx + 4.4;
    m.box('matte', 0xd8cfc0, 7.0, 5.4, 22, hx, GY + 2.7, stopAt - 34);
    m.box('matte', 0x9c5a3c, 0.14, 1.4, 22, hx - 3.55, GY + 0.9, stopAt - 34);        // 벽돌 하단
    m.box('metal', 0x5f6f7a, 8.0, 0.3, 23.4, hx, GY + 5.55, stopAt - 34);              // 지붕
    m.box('glassblue', 0xffffff, 0.1, 1.8, 6.0, hx - 3.5, GY + 3.1, stopAt - 30);
    m.box('glassblue', 0xffffff, 0.1, 1.8, 4.0, hx - 3.5, GY + 3.1, stopAt - 42);
    m.box('emit', 0xfff1c8, 0.1, 2.3, 1.6, hx - 3.52, GY + 1.7, stopAt - 36);
    // 역사 간판
    const bTex = makeBigBoardTexture('삼랑진', 'Samrangjin', '#12326e', [{ n: 'K', c: '#1e7fe0' }, { n: 'K', c: '#2f8a5f' }]);
    WORLD.tempTextures.push(bTex);
    const bMat = new THREE.MeshBasicMaterial({ map: bTex, toneMapped: false });
    m.box('matte', 0x0c2450, 0.2, 1.9, 11.5, hx - 3.56, GY + 4.5, stopAt - 34);
    const bp = new THREE.Mesh(new THREE.PlaneGeometry(11.2, 1.75), bMat); bp.position.set(hx - 3.68, GY + 4.5, stopAt - 34); bp.rotation.y = -Math.PI / 2; bp.userData.disposable = true; group.add(bp);
    // 대기실(쉘터) — 우드 톤
    const shZ = stopAt - 26;
    m.box('matte', 0xd8d2c2, 0.16, 2.4, 6.0, pbx - 0.5, 2.2, shZ);
    m.box('matte', 0xd8d2c2, 2.4, 2.4, 0.16, pbx - 1.7, 2.2, shZ - 2.95);
    m.box('matte', 0xd8d2c2, 2.4, 2.4, 0.16, pbx - 1.7, 2.2, shZ + 2.95);
    m.box('metal', 0x4f6f80, 3.2, 0.18, 6.8, pbx - 1.8, 3.5, shZ);
    m.box('emit', 0xf2f8ff, 0.3, 0.06, 3.0, pbx - 2.3, 3.38, shZ);
    // 나무 몇 그루
    for (let i = 0; i < 6; i++) addTree(m, (i % 2 ? -1 : 1) * (14 + rnd() * 8), stZ0 + 10 + rnd() * (L - 20), GY, 1.1 + rnd() * 0.4, rnd, true);
  } else if (ko === '밀양'){
    /* 세련된 회색 메탈·유리 중형역 + 물결 캐노피 */
    WORLD.feat.miryang = true;
    // 물결 캐노피: 물결 단면(x-y)을 z축으로 스윕
    const pts = [];
    const x0 = 1.9, x1 = pbx - 0.3, W = x1 - x0;
    for (let i = 0; i <= 28; i++){
      const u = i / 28, x = x0 + W * u;
      pts.push([x, 5.15 + 0.62 * Math.sin(u * Math.PI * 3.0) + 0.28 * u]);
    }
    const waveMat = new THREE.MeshStandardMaterial({ color: 0xc3cbd0, roughness: 0.35, metalness: 0.62, side: THREE.DoubleSide });
    const waveGeo = ribbonGeometry(pts, stZ0 + 2, stZ1 - 2, 4, 4);
    const waveMesh = new THREE.Mesh(waveGeo, waveMat); waveMesh.userData.disposable = true; group.add(waveMesh);
    // 물결 지붕 상부 유리 스카이라이트 밴드
    m.box('psdglass', 0xffffff, 2.2, 0.06, L - 12, 5.6, 6.1, zc);
    // 지붕 리브 (물결 단면 리브, 10m 간격)
    for (let z = stZ0 + 4; z < stZ1; z += 10){
      for (let i = 0; i < 28; i += 2){
        const A = pts[i], B = pts[Math.min(28, i + 2)];
        m.strut('metal', 0xdfe5e8, A[0], A[1] + 0.05, z, B[0], B[1] + 0.05, z, 0.14, 0.2);
      }
      // 슬림 기둥 + Y 브래킷
      m.box('metal', 0xd7dde0, 0.28, 4.0, 0.28, 6.2, 3.0, z);
      m.strut('metal', 0xd7dde0, 6.2, 4.9, z, 4.0, 5.2, z, 0.1, 0.12);
      m.strut('metal', 0xd7dde0, 6.2, 4.9, z, 8.4, 5.2, z, 0.1, 0.12);
    }
    // 캐노피 가장자리 파시아 (실버 + 코레일 블루 라인)
    m.box('metal', 0xb6c0c6, 0.2, 0.36, L - 2, 2.0, 5.0, zc);
    m.box('matte', 0x1e6fd0, 0.06, 0.12, L - 2, 1.88, 5.0, zc);
    // 조명
    for (let z = stZ0 + 6; z < stZ1; z += 8) m.box('emit', 0xf4f9ff, 0.55, 0.07, 2.0, 5.6, 5.4, z);
    // 중형 역사 (회색 메탈 + 유리 커튼월 박스)
    const hx = pbx + 5.6, hz = stopAt - 36;
    m.box('metal', 0xb9c2c8, 9.0, 8.2, 26, hx, GY + 4.1, hz);
    m.box('glassblue', 0xffffff, 0.12, 5.4, 18, hx - 4.55, GY + 3.4, hz);
    for (let k = -3; k <= 3; k++) m.box('metal', 0x8f989e, 0.2, 8.0, 0.22, hx - 4.62, GY + 4.0, hz + k * 2.8);
    m.box('metal', 0x8f989e, 9.8, 0.4, 27.4, hx, GY + 8.4, hz);
    m.box('emit', 0xfff1c8, 0.12, 2.8, 4.4, hx - 4.6, GY + 1.9, hz);
    // 유리 엘리베이터 타워 + 역명 수직 간판탑
    m.box('glassblue', 0xffffff, 2.6, 9.5, 2.6, hx - 4.2, GY + 4.75, hz + 15);
    m.box('metal', 0x8f989e, 3.0, 0.3, 3.0, hx - 4.2, GY + 9.6, hz + 15);
    m.box('metal', 0x6f7a82, 1.1, 11.5, 1.1, hx - 5.2, GY + 5.75, hz - 15.5);
    const vTex = makeBigBoardTexture('밀양', 'Miryang', '#1e6fd0', [{ n: 'K', c: '#1e7fe0' }]);
    WORLD.tempTextures.push(vTex);
    const vMat = new THREE.MeshBasicMaterial({ map: vTex, toneMapped: false, side: THREE.DoubleSide });
    m.box('matte', 0x0c2a5c, 0.2, 2.1, 8.6, hx - 4.56, GY + 6.9, hz);
    const vp = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 1.95), vMat); vp.position.set(hx - 4.68, GY + 6.9, hz); vp.rotation.y = -Math.PI / 2; vp.userData.disposable = true; group.add(vp);
    const vp2 = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 7.0), vMat); vp2.position.set(hx - 5.8, GY + 8.0, hz - 15.5); vp2.rotation.y = -Math.PI / 2; vp2.userData.disposable = true; group.add(vp2);
    // 광장 포장 + 조경
    m.box('matte', 0x9fa7ab, 14, 0.16, 40, pbx + 11, GY + 0.08, hz);
    for (let i = 0; i < 6; i++) addTree(m, pbx + 7 + (i % 3) * 4, hz - 16 + (i >> 1) * 16, GY + 0.1, 1.05, rnd, true);
  } else {
    /* 청도: 따뜻한 우드·벽돌 소도시 역 + 뒤쪽 산 풍경 */
    WORLD.feat.cheongdo = true;
    // 우드 캐노피 (목조 기둥 + 목재 루버 지붕)
    const cx = 5.0, eave = 4.35;
    for (let z = stZ0 + 6; z < stZ1; z += 9){
      m.box('matte', 0x8a5a32, 0.26, 3.35, 0.26, cx, 1.0 + 1.675, z);
      m.strut('matte', 0x8a5a32, cx, 4.2, z, cx - 2.7, 4.45, z, 0.14, 0.16);
      m.strut('matte', 0x8a5a32, cx, 4.2, z, cx + 2.2, 4.45, z, 0.14, 0.16);
    }
    // 목재 지붕: 세로 슬랫(지붕 위 루버) + 상부 판
    m.box('matte', 0x9a6a3c, 6.4, 0.14, L - 2, cx - 0.25, 5.06, zc, 0, 0, 0.075);
    m.box('matte', 0x7a4e2a, 0.2, 0.24, L - 2, cx - 3.45, 4.86, zc);
    m.box('matte', 0x7a4e2a, 0.2, 0.24, L - 2, cx + 2.95, 4.86, zc);
    for (let z = stZ0 + 2; z < stZ1 - 1; z += 1.1) m.box('matte', 0xa87844, 6.3, 0.12, 0.18, cx - 0.25, 4.78, z, 0, 0, 0.075);
    for (let z = stZ0 + 4; z < stZ1; z += 8) m.box('emit', 0xffe9b8, 0.4, 0.06, 1.8, cx, 4.62, z);
    // 화분 + 우드 벤치 + 자전거 거치대
    for (let z = stZ0 + 8; z < stZ1 - 4; z += 14){
      m.box('matte', 0x9a6a3c, 0.7, 0.5, 0.7, pbx - 0.9, 1.25, z);
      m.put(G_SPH_LOW, 'matte', 0x3a8a4a, pbx - 0.9, 1.75, z, 0.55, 0.5, 0.55);
      m.put(G_SPH_LOW, 'matte', 0xf2a6c4, pbx - 0.86, 2.05, z + 0.1, 0.28, 0.24, 0.28);
    }
    // 소도시 역사 (벽돌 + 목조 처마 + 기와 느낌 지붕)
    const hx = pbx + 4.0, hz = stopAt - 34;
    m.box('matte', 0x9c5a3c, 7.2, 4.6, 20, hx, GY + 2.3, hz);                       // 벽돌 벽체
    m.box('matte', 0xe9dcc4, 7.3, 1.0, 20.1, hx, GY + 3.7, hz);                     // 상부 회벽 띠
    m.box('matte', 0x5a3320, 8.6, 0.36, 22.0, hx, GY + 4.85, hz);                   // 처마
    for (const s of [-1, 1]) m.box('matte', 0x4a4f55, 4.5, 0.16, 22.4, hx + s * 2.05, GY + 5.35, hz, 0, 0, s < 0 ? -0.33 : 0.33);  // 기와 지붕
    m.box('matte', 0x4a4f55, 0.3, 0.26, 22.6, hx, GY + 6.08, hz);                   // 용마루
    for (const s of [-1, 1]) m.box('matte', 0x3a3f44, 0.5, 0.5, 0.8, hx + s * 2.2, GY + 6.1, hz - 10.6);  // 망와
    m.box('matte', 0x5a3320, 0.14, 2.5, 2.2, hx - 3.62, GY + 1.25, hz + 1.5);     // 나무 출입문
    for (const wz of [hz - 6.5, hz - 3.5, hz + 5.5]) m.box('glassblue', 0xffffff, 0.1, 1.5, 2.0, hx - 3.62, GY + 2.2, wz);
    m.box('emit', 0xffe2a0, 0.1, 1.5, 2.0, hx - 3.58, GY + 2.2, hz - 6.5);
    // 역사 간판 (우드 프레임)
    const bTex = makeBigBoardTexture('청도', 'Cheongdo', '#4a3222', [{ n: 'K', c: '#1e7fe0' }]);
    WORLD.tempTextures.push(bTex);
    const bMat = new THREE.MeshBasicMaterial({ map: bTex, toneMapped: false });
    m.box('matte', 0x3a2718, 0.2, 1.8, 9.4, hx - 3.68, GY + 4.15, hz);
    const bp = new THREE.Mesh(new THREE.PlaneGeometry(9.1, 1.6), bMat); bp.position.set(hx - 3.8, GY + 4.15, hz); bp.rotation.y = -Math.PI / 2; bp.userData.disposable = true; group.add(bp);
    // 대기 의자 (우드) + 소화기함
    m.box('matte', 0x8a5a32, 2.6, 0.12, 0.6, pbx - 1.5, 1.55, hz + 9);
    m.box('matte', 0x8a5a32, 2.6, 0.7, 0.1, pbx - 1.32, 1.95, hz + 9);
    // 뒤쪽 산 풍경 (청도 소백산맥 느낌 — 완만한 능선 + 소나무)
    for (let i = 0; i < 6; i++){
      const sh = 30 + rnd() * 34, sx = -160 - i * 34 - rnd() * 14, szz = zc + (i - 2.5) * 82;
      m.add(G_CONE, 'matte', [0x6b9382, 0x769c8b, 0x618a7a][i % 3], new THREE.Matrix4().compose(new THREE.Vector3(sx, GY + sh / 2, szz), new THREE.Quaternion(), new THREE.Vector3(170 + rnd() * 50, sh, 170 + rnd() * 50)));
    }
    for (let i = 0; i < 10; i++) addTree(m, -16 - rnd() * 22, stZ0 + rnd() * L, GY, 1.2 + rnd() * 0.6, rnd, false);
    for (let i = 0; i < 6; i++) addTree(m, pbx + 8 + rnd() * 10, stZ0 + rnd() * L, GY, 1.0 + rnd() * 0.4, rnd, true);
  }

  m.build(group, { psdglass: PSD_GLASS_MAT, glassblue: new THREE.MeshStandardMaterial({ color: 0x7fb6dd, roughness: 0.08, metalness: 0.4, transparent: true, opacity: 0.55 }) });
  addStationWaiters(group, stopAt, doorsSorted, 5, 2.8, 3.2);
  if (!isDep){
    addStopMarkers(group, stZ0, stZ1, stopAt, 2.95);
    addSignalHead(group, -2.35, 4.0, Math.min(stZ1 - 2, stopAt + 13), { post: true, baseY: GY });
  }
}

/* ============================================================
   4) 지하 2호선 역 테마 데코 — 서면 · 전포 · 수영
   ============================================================ */
function buildUnderStationDecor(m, group, stInfo, th, ctx){
  const { stZ0, stZ1, stopAt, zc, L, platformBackX: pbx, doorsSorted } = ctx;
  const ko = stInfo.ko;
  const ceilW = pbx + 6.8, ceilX = (pbx - 6.8) / 2;

  if (ko === '서면'){
    // 대형 환승역: 노란(1호선) + 초록(2호선) 환승 사인 · 넓어진 승강장 · 노란 천장 트러스
    WORLD.feat.seomyeon = true;
    for (let z = stZ0 + 10; z < stZ1; z += 20) m.box('matte', 0xf2b400, ceilW - 1.0, 0.3, 0.5, ceilX, 6.66, z);
    for (let z = stZ0 + 16; z < stZ1; z += 36){
      m.box('matte', 0xe2e8e3, 0.8, 5.9, 0.8, pbx - 2.4, 3.95, z);
      m.box('gloss', 0xc9d2cb, 0.86, 0.16, 0.86, pbx - 2.4, 6.85, z);
      m.box('matte', 0xf2b400, 0.86, 0.5, 0.86, pbx - 2.4, 2.72, z);
      m.box('matte', 0x3cb44a, 0.86, 0.2, 0.86, pbx - 2.4, 2.3, z);
    }
    // 큰 벽면 역명 배너 (노랑+초록)
    const bTex = makeBigBoardTexture('서면', 'Seomyeon', '#1b6e3a', [{ n: '2', c: '#3cb44a' }, { n: '1', c: '#f2b400' }]);
    WORLD.tempTextures.push(bTex);
    const bMat = new THREE.MeshBasicMaterial({ map: bTex, toneMapped: false });
    for (const bz of [stopAt - 34, stopAt - 78]){
      if (bz < stZ0 + 8) continue;
      m.box('matte', 0x0d3a22, 0.14, 2.5, 10.4, pbx - 0.16, 5.35, bz);
      const bp = new THREE.Mesh(new THREE.PlaneGeometry(10.0, 2.3), bMat); bp.position.set(pbx - 0.25, 5.35, bz); bp.rotation.y = -Math.PI / 2; bp.userData.disposable = true; group.add(bp);
    }
    // 환승 안내 매다는 사인 (1호선 갈아타는 곳)
    const tTex = makeTransSignTexture('1', '1호선 갈아타는 곳 →', '#f2b400');
    const tTex2 = makeTransSignTexture('2', '2호선 승강장', '#3cb44a');
    WORLD.tempTextures.push(tTex, tTex2);
    const tMats = [new THREE.MeshBasicMaterial({ map: tTex, toneMapped: false, side: THREE.DoubleSide }), new THREE.MeshBasicMaterial({ map: tTex2, toneMapped: false, side: THREE.DoubleSide })];
    let ti = 0;
    for (let z = stZ0 + 24; z < stZ1 - 8; z += 52){
      const mat = tMats[ti % 2];
      m.box('matte', 0x10151a, 0.1, 0.82, 3.4, 4.8, 5.55, z);
      const p1 = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 0.78), mat); p1.position.set(4.8, 5.55, z + 0.07); p1.userData.disposable = true; group.add(p1);
      const p2 = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 0.78), mat); p2.position.set(4.8, 5.55, z - 0.07); p2.rotation.y = Math.PI; p2.userData.disposable = true; group.add(p2);
      for (const hx of [3.4, 6.2]) m.cyl('metal', 0x8b939a, 0.025, 0.025, 1.3, 6, hx, 6.4, z);
      ti++;
    }
    // 에스컬레이터 (뒤쪽 승강장 중앙)
    for (const sx of [3.2, 5.2]){
      const ez = stopAt - 64;
      if (ez < stZ0 + 6) continue;
      m.box('metal', 0x9aa3a8, 1.5, 0.42, 9.5, sx, 2.85, ez, -0.42, 0, 0);
      m.box('psdglass', 0xffffff, 0.06, 0.95, 9.5, sx - 0.78, 3.4, ez, -0.42, 0, 0);
      m.box('psdglass', 0xffffff, 0.06, 0.95, 9.5, sx + 0.78, 3.4, ez, -0.42, 0, 0);
      m.box('metal', 0x7d858a, 1.6, 0.1, 1.2, sx, 1.1, ez + 4.3);
      m.box('metal', 0x7d858a, 1.6, 0.1, 1.2, sx, 4.6, ez - 4.3);
    }
    // 안내소 (유리 부스)
    m.box('psdglass', 0xffffff, 1.8, 2.4, 3.2, pbx - 1.6, 2.2, zc);
    m.box('metal', 0x8f979c, 2.0, 0.2, 3.4, pbx - 1.6, 3.45, zc);
    m.box('emit', 0x9fe7b0, 0.08, 0.32, 3.0, pbx - 2.52, 3.45, zc);
  } else if (ko === '전포'){
    // 아담한 카페 골목 느낌: 천장 낮춤(우드 빔) + 크림 타일 + 우드 패널 + 화분
    WORLD.feat.jeonpo = true;
    m.box('matte', 0xd9cdb4, ceilW - 0.6, 0.22, L, ceilX, 6.46, zc);
    for (let z = stZ0 + 1.5; z < stZ1; z += 3.0) m.box('matte', 0x9a7648, ceilW - 0.8, 0.18, 0.16, ceilX, 6.3, z);
    for (let z = stZ0 + 4; z < stZ1; z += 6){
      m.box('emit', 0xfff3d6, 1.4, 0.06, 0.34, 4.6, 6.3, z);
      m.box('emit', 0xfff3d6, 1.4, 0.06, 0.34, 7.8, 6.3, z);
    }
    for (let z = stZ0 + 14; z < stZ1 - 8; z += 32){
      m.box('matte', 0xb08850, 0.08, 1.5, 13, pbx - 0.12, 4.05, z);       // 우드 패널
      m.box('matte', 0x6f5230, 0.1, 0.1, 13, pbx - 0.14, 4.82, z);
      m.box('matte', 0x6f5230, 0.1, 0.1, 13, pbx - 0.14, 3.28, z);
    }
    // 화분 (포토·플랜트) — 기둥 옆
    for (let z = stZ0 + 20; z < stZ1 - 6; z += 36){
      m.box('matte', 0xd8d2c2, 0.6, 0.62, 0.6, pbx - 1.0, 1.31, z);
      m.put(G_SPH_LOW, 'matte', 0x3a8a4a, pbx - 1.0, 1.95, z, 0.52, 0.62, 0.52);
      m.put(G_SPH_LOW, 'matte', 0x4aa05a, pbx - 0.86, 2.35, z + 0.1, 0.3, 0.36, 0.3);
    }
    // 작은 역명 보드 (우드 프레임)
    const bTex = makeBigBoardTexture('전포', 'Jeonpo', '#2e7d46', [{ n: '2', c: '#3cb44a' }]);
    WORLD.tempTextures.push(bTex);
    const bMat = new THREE.MeshBasicMaterial({ map: bTex, toneMapped: false });
    for (const bz of [stopAt - 30, stopAt - 70]){
      if (bz < stZ0 + 8) continue;
      m.box('matte', 0x6f5230, 0.16, 1.55, 7.0, pbx - 0.16, 5.2, bz);
      const bp = new THREE.Mesh(new THREE.PlaneGeometry(6.7, 1.38), bMat); bp.position.set(pbx - 0.26, 5.2, bz); bp.rotation.y = -Math.PI / 2; bp.userData.disposable = true; group.add(bp);
    }
  } else if (ko === '수영'){
    // 기둥 패턴(블루 링) + 3호선 환승 블루 포인트
    WORLD.feat.suyeong = true;
    for (let z = stZ0 + 9; z < stZ1; z += 18){
      m.box('metal', 0x1f7fe0, 0.9, 0.22, 0.9, 7.6, 4.25, z);
      m.box('metal', 0x1f7fe0, 0.9, 0.22, 0.9, 7.6, 5.45, z);
      m.box('gloss', 0xffffff, 0.9, 0.16, 0.9, 7.6, 4.85, z);
    }
    for (let z = stZ0 + 18; z < stZ1; z += 18){
      m.box('matte', 0xdfe9f3, 0.8, 5.9, 0.8, pbx - 2.3, 3.95, z);
      m.box('matte', 0x1f7fe0, 0.86, 0.5, 0.86, pbx - 2.3, 2.72, z);
      m.box('metal', 0x1f7fe0, 0.86, 0.2, 0.86, pbx - 2.3, 4.4, z);
      m.box('metal', 0x1f7fe0, 0.86, 0.2, 0.86, pbx - 2.3, 5.4, z);
    }
    const bTex = makeBigBoardTexture('수영', 'Suyeong', '#1559a8', [{ n: '2', c: '#3cb44a' }, { n: '3', c: '#d97a24' }]);
    WORLD.tempTextures.push(bTex);
    const bMat = new THREE.MeshBasicMaterial({ map: bTex, toneMapped: false });
    for (const bz of [stopAt - 34, stopAt - 78]){
      if (bz < stZ0 + 8) continue;
      m.box('matte', 0x0c2c5c, 0.14, 2.4, 9.6, pbx - 0.16, 5.35, bz);
      const bp = new THREE.Mesh(new THREE.PlaneGeometry(9.2, 2.2), bMat); bp.position.set(pbx - 0.25, 5.35, bz); bp.rotation.y = -Math.PI / 2; bp.userData.disposable = true; group.add(bp);
    }
    const tTex = makeTransSignTexture('3', '3호선 갈아타는 곳 →', '#d97a24');
    WORLD.tempTextures.push(tTex);
    const tMat = new THREE.MeshBasicMaterial({ map: tTex, toneMapped: false, side: THREE.DoubleSide });
    for (let z = stZ0 + 24; z < stZ1 - 8; z += 36){
      m.box('matte', 0x10151a, 0.1, 0.82, 3.5, 4.8, 5.55, z);
      const p1 = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.78), tMat); p1.position.set(4.8, 5.55, z + 0.07); p1.userData.disposable = true; group.add(p1);
      const p2 = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.78), tMat); p2.position.set(4.8, 5.55, z - 0.07); p2.rotation.y = Math.PI; p2.userData.disposable = true; group.add(p2);
      for (const hx of [3.4, 6.2]) m.cyl('metal', 0x8b939a, 0.025, 0.025, 1.3, 6, hx, 6.4, z);
    }
  }
}

/* ============================================================
   5) 고가 2호선 역 테마 데코 — 광안(화이트/민트 해변) · 해운대(유리 아치 캐노피)
   ============================================================ */
function buildOverStationDecor(m, group, stInfo, th, ctx){
  const { stZ0, stZ1, stopAt, zc, L, platformBackX: pbx, doorsSorted } = ctx;
  const ko = stInfo.ko;

  if (ko === '광안'){
    WORLD.feat.gwangan = true;
    // 유리 천창 (캐노피 중앙) + 민트/화이트 교대 파시아 패널
    m.box('psdglass', 0xffffff, 4.0, 0.05, L - 10, 6.4, 4.52, zc);
    m.box('metal', 0xf4f8f7, 4.4, 0.08, 0.2, 6.4, 4.5, zc - (L - 10) / 2);
    let i = 0;
    for (let z = stZ0 + 1.5; z < stZ1 - 1; z += 5.6){
      m.box('matte', (i % 2) ? 0xffffff : 0x5fd6c4, 0.17, 0.44, 4.6, 2.06, 4.18, z + 2.3);
      i++;
    }
    // 흰색 슬림 기둥 (앞 라인) + 민트 벤치 라인
    for (let z = stZ0 + 5; z < stZ1; z += 15) m.box('metal', 0xf4f7f6, 0.18, 3.4, 0.18, 2.35, 2.7, z);
    m.box('matte', 0x5fd6c4, 0.3, 0.1, L - 6, 9.6, 1.02, zc);
    // 해변 파라솔 2개 (승강장 뒤쪽)
    for (const pz of [stopAt - 24, stopAt - 70]){
      if (pz < stZ0 + 5) continue;
      m.cyl('metal', 0xdfe5e6, 0.05, 0.05, 2.4, 6, 9.5, 2.25, pz);
      m.put(G_CONE, 'matte', pz === stopAt - 24 ? 0x5fd6c4 : 0xffd35a, 9.5, 3.65, pz, 1.6, 0.62, 1.6);
    }
    // 밝은 해변 톤 큰 역명 배너 (파시아)
    const bTex = makeBigBoardTexture('광안', 'Gwangan', '#27b3a2', [{ n: '2', c: '#3cb44a' }]);
    WORLD.tempTextures.push(bTex);
    const bMat = new THREE.MeshBasicMaterial({ map: bTex, toneMapped: false, side: THREE.DoubleSide });
    for (const bz of [stopAt - 30, stopAt - 70]){
      if (bz < stZ0 + 8) continue;
      m.box('matte', 0xffffff, 0.16, 1.3, 7.0, 2.1, 5.2, bz);
      const bp = new THREE.Mesh(new THREE.PlaneGeometry(6.8, 1.2), bMat); bp.position.set(2.02, 5.2, bz); bp.rotation.y = -Math.PI / 2; bp.userData.disposable = true; group.add(bp);
      const bp2 = new THREE.Mesh(new THREE.PlaneGeometry(6.8, 1.2), bMat); bp2.position.set(2.18, 5.2, bz); bp2.rotation.y = Math.PI / 2; bp2.userData.disposable = true; group.add(bp2);
    }
  } else if (ko === '해운대'){
    WORLD.feat.haeundae = true;
    // 고가 유리 아치 캐노피 (기존 캐노피 위로 원호 유리 지붕)
    const ax0 = 1.9, ax1 = 10.6, acx = (ax0 + ax1) / 2, arx = (ax1 - ax0) / 2;
    const spY = 4.5, apexY = 8.6, ary = apexY - spY;
    const pts = [];
    for (let i = 0; i <= 14; i++){ const a = Math.PI * i / 14; pts.push([acx + arx * Math.cos(a), spY + ary * Math.sin(a)]); }
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x9fd4e8, roughness: 0.06, metalness: 0.35, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false });
    const gGeo = ribbonGeometry(pts, stZ0 + 1, stZ1 - 1, 6, 6);
    const gMesh = new THREE.Mesh(gGeo, glassMat); gMesh.userData.disposable = true; group.add(gMesh);
    for (let z = stZ0 + 2; z <= stZ1 - 1; z += 10){
      for (let i = 0; i < 14; i++){
        const A = pts[i], B = pts[i + 1];
        m.strut('metal', 0xe8eef2, A[0], A[1], z, B[0], B[1], z, 0.22, 0.28);
      }
    }
    for (let i = 0; i <= 14; i++) m.box('metal', 0xe0e7ea, 0.09, 0.09, L - 2, pts[i][0], pts[i][1] - 0.14, zc);
    // 아치 위 대형 '해운대' 간판 (도착 방향 -z를 바라봄) + 캐노피 매다는 판
    const bTex = makeBigBoardTexture('해운대', 'Haeundae', '#1583b4', [{ n: '2', c: '#3cb44a' }]);
    WORLD.tempTextures.push(bTex);
    const bMat = new THREE.MeshBasicMaterial({ map: bTex, toneMapped: false, side: THREE.DoubleSide });
    m.box('matte', 0x0d3a55, 8.4, 1.75, 0.22, acx, 9.55, stZ0 + 1.0);
    const sp = new THREE.Mesh(new THREE.PlaneGeometry(8.2, 1.65), bMat); sp.position.set(acx, 9.55, stZ0 + 0.86); sp.rotation.y = Math.PI; sp.userData.disposable = true; group.add(sp);
    const sp2 = new THREE.Mesh(new THREE.PlaneGeometry(8.2, 1.65), bMat); sp2.position.set(acx, 9.55, stZ0 + 1.14); sp2.userData.disposable = true; group.add(sp2);
    // 야자수 (승강장 끝·뒤쪽) + 관광 안내소
    addPalmTree(m, 9.9, 1.0, stZ0 + 6, 4.0, _rng(90));
    addPalmTree(m, 9.9, 1.0, stZ1 - 5, 4.2, _rng(91));
    m.box('matte', 0x1583b4, 2.6, 2.5, 3.0, 9.0, 2.25, stopAt - 40);
    m.box('psdglass', 0xffffff, 2.2, 1.2, 0.08, 9.0, 2.7, stopAt - 41.55);
    m.box('emit', 0x9fe0ff, 2.2, 0.4, 0.1, 9.0, 3.25, stopAt - 41.56);
    // 조명 띠 (아치 안쪽)
    for (let z = stZ0 + 5; z < stZ1; z += 9) m.box('emit', 0xf4f9ff, 1.6, 0.06, 0.3, acx, 8.2, z);
  }
}
