/* ============================================================
   v3.4 — 메뉴 오프닝 「가족 기차여행」 4막 시네마틱 컷신
   · 실제 게임의 Three.js 3D 빌더 재사용:
       물금역(csClean) · KTX-산천 · EL8200 무궁화호 · 7300 컨테이너 화물열차 · 승용차
   · 얼굴 없는 3D 가족 4명 (아빠 · 엄마 · 아이 2명)
   · Scene 1 예매 → Scene 2 자동차 → Scene 3 승강장·열차 구경 → Scene 4 KTX 탑승
   · 모든 연출은 시간 t의 순수 함수 → 검증/검수샷에서 t를 고정(freeze)할 수 있음
   ============================================================ */
'use strict';

const CS_SCENES = [
  { id:'ticket',  badge:'1 / 4', name:'집에서 — 기차 타자!',     dur:5.2 },
  { id:'car',     badge:'2 / 4', name:'자동차 타고 물금역 도착', dur:6.9 },
  { id:'passing', badge:'3 / 4', name:'승강장 — 지나가는 열차',  dur:8.2 },
  { id:'board',   badge:'4 / 4', name:'ZZX-01 진입 · 탑승',    dur:7.5 }
];
const CS_SUBS = {
  ticket: [
    { t0:0.15, t1:2.15, text:'이번 주말엔 기차 여행 가자!' },
    { t0:2.15, t1:5.10, text:'물금 → 동대구 예매 완료! 🎫' }
  ],
  car: [
    { t0:0.10, t1:2.80, text:'붕붕~ 자동차 타고 물금역으로 출발!' },
    { t0:2.80, t1:6.80, text:'물금역 도착! 기차 타러 가자~' }
  ],
  passing: [
    { t0:0.10, t1:1.80, text:'출발까지 조금 남았어요. 승강장에서 기다려요' },
    { t0:1.80, t1:3.95, text:'무궁화호가 쌩쌩 지나가요!' },
    { t0:3.95, t1:6.00, text:'화물열차도 덜컹덜컹~' },
    { t0:6.00, t1:8.10, text:'곧 타실 ZZX-01이 들어옵니다' }
  ],
  board: [
    { t0:0.10, t1:3.35, text:'ZZX-01이 승강장으로 들어와요!' },
    { t0:3.35, t1:5.40, text:'문이 열려요 — 가족 모두 탑승!' },
    { t0:5.40, t1:7.40, text:'문이 닫히고, 이제 출발!' }
  ]
};

/* ---- 무대 좌표 (게임 물금역 건축 좌표와 동일) ---- */
const CS_ROOM_X = 500;                        // 거실 세트(스테이지 1) 위치
const CS_ST_Z0 = -92, CS_ST_Z1 = 20;          // 물금역 승강장 범위
const CS_PLAT_Y = 1.0, CS_PLAT_X = 2.95;      // 승강장 상면 · 노란 안전선 뒤
const CS_PLAT_CZ = -30.62;                    // 가족 4명 중심 z
const CS_ROAD_X = 40.2, CS_ROAD_Y = -0.27;    // 역사 광장 앞 도로
const CS_CAR_Z0 = -66, CS_CAR_Z1 = -39.0, CS_CAR_STOP_T = 2.6;
const CS_KTX_START = -96, CS_KTX_STOP = -28.6, CS_KTX_ARRIVE_T = 3.3;
const CS_DOOR_OPEN_T0 = 3.35, CS_DOOR_CLOSE_T0 = 6.5;
const CS_KTX_DOOR_LOCAL_Z = -1.38;            // 동력차 1호 출입문 (group local z)

const CS = {
  active:false, built:false, idx:0, t:0, tGlobal:0, ended:false, frozen:false, fadeT:0,
  scene3d:null, cam:null, sky:null, hemi:null, sun:null, roomLight:null, lampLight:null,
  g1:null, g2:null, card:null, cardGlow:null, cardTex:null, ticketTex:null, viewTex:null,
  fam1:[], fam2:[], fam34:[],
  car:null, ktx:null, mug:null, freight:null, ktxDoorLeaves:[], ktxSpot:null, ktxHalo:[], ktxVestibule:null,
  tex:[], fired:{}, aHum:null, doorOpen:0,
  _lastSub:null, _lastBadge:null, _lastName:null, _fadeEl:null, _subEl:null, _badgeEl:null, _chapEl:null,
  _endEl:null, _nextEl:null
};

function csClamp(v, a, b){ return v < a ? a : (v > b ? b : v); }
function csSmooth(u){ u = csClamp(u, 0, 1); return u * u * (3 - 2 * u); }
function csEaseOut(u){ u = csClamp(u, 0, 1); return 1 - Math.pow(1 - u, 3); }
function csEaseBack(u){ u = csClamp(u, 0, 1); const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2); }
function csLerp(a, b, u){ return a + (b - a) * u; }
function csOnce(key, cond, fn){ if (!cond) return; if (CS.fired[key]) return; CS.fired[key] = 1; try { fn(); } catch(e){ window.__csAudErr = String(e); } }

/* ============================================================
   가족 캐릭터 (얼굴 없는 3D 인물 4명 — 아빠·엄마·아이 2명)
   ============================================================ */
const CS_FAM = {
  dad:  { scale:1.04, skin:0xe7bf9d, jacket:0x2e4a6b, pants:0x2a3140, hair:0x22252a, hairStyle:'short', bag:false, cap:false },
  mom:  { scale:0.97, skin:0xf0d0b5, jacket:0xd0687e, pants:0x3a3f48, hair:0x3a2c22, hairStyle:'long',  bag:false, cap:false },
  kid1: { scale:0.73, skin:0xf1d5ba, jacket:0xf0a93a, pants:0x35506b, hair:0x22252a, hairStyle:'short', bag:true,  cap:false },
  kid2: { scale:0.585,skin:0xf1d5ba, jacket:0x4ba3dc, pants:0x3b3f4a, hair:0x2c2620, hairStyle:'short', bag:false, cap:true }
};
function csBuildFamily(role){
  const sp = CS_FAM[role] || CS_FAM.dad;
  const g = new THREE.Group();
  const body = new THREE.Group(); g.add(body);

  const mg = new Merger();
  // 몸통 (재킷) — 부드러운 캡슐 체형 + 어깨
  const torso = new THREE.CapsuleGeometry(0.235, 0.34, 2, 8);
  mg.put(torso, 'matte', sp.jacket, 0, 1.25, 0, 1.06, 1.0, 0.72); torso.dispose();
  mg.box('matte', sp.jacket, 0.5, 0.1, 0.26, 0, 1.47, 0);
  // 목도리/칼라 포인트
  mg.cyl('matte', sp.hairStyle === 'long' ? 0xf2d7a8 : 0xdfe8ee, 0.15, 0.17, 0.07, 10, 0, 1.55, 0);
  // 목
  mg.cyl('matte', sp.skin, 0.062, 0.07, 0.14, 8, 0, 1.585, 0);
  // 아이 여행 가방
  if (sp.bag){
    const bag = new THREE.CapsuleGeometry(0.15, 0.16, 2, 6);
    mg.put(bag, 'matte', 0xb5483a, 0, 1.26, -0.22, 1.1, 1.05, 0.62); bag.dispose();
    mg.box('matte', 0x15181c, 0.34, 0.045, 0.12, 0, 1.45, -0.2);
  }
  mg.build(body);

  // 머리 (따로 분리 — 끄덕임 애니메이션용)
  const head = new THREE.Group(); head.position.set(0, 1.62, 0); body.add(head);
  const hm = new Merger();
  hm.add(G_SPH_LOW, 'matte', sp.skin, new THREE.Matrix4().compose(new THREE.Vector3(0, 0.10, 0), new THREE.Quaternion(), new THREE.Vector3(0.165, 0.19, 0.17)));
  if (sp.cap){
    hm.add(G_CYL, 'matte', 0xf2c21b, new THREE.Matrix4().compose(new THREE.Vector3(0, 0.245, 0), new THREE.Quaternion(), new THREE.Vector3(0.178, 0.09, 0.178)));
    hm.box('matte', 0xf2c21b, 0.25, 0.026, 0.17, 0, 0.225, 0.2);
  } else {
    hm.add(G_SPH_LOW, 'matte', sp.hair, new THREE.Matrix4().compose(new THREE.Vector3(0, 0.145, -0.02), new THREE.Quaternion(), new THREE.Vector3(0.175, 0.14, 0.178)));
    if (sp.hairStyle === 'long'){
      hm.box('matte', sp.hair, 0.31, 0.44, 0.12, 0, -0.13, -0.115);
      hm.box('matte', sp.hair, 0.078, 0.38, 0.17, 0.158, -0.08, -0.01);
      hm.box('matte', sp.hair, 0.078, 0.38, 0.17, -0.158, -0.08, -0.01);
    }
  }
  hm.build(head);

  const legL = new THREE.Mesh(limbGeo('leg', sp.pants), BUCKET_MATS.matte);
  const legR = new THREE.Mesh(limbGeo('leg', sp.pants), BUCKET_MATS.matte);
  legL.position.set(0.115, 0.87, 0); legR.position.set(-0.115, 0.87, 0);
  const armL = new THREE.Mesh(limbGeo('arm', sp.jacket), BUCKET_MATS.matte);
  const armR = new THREE.Mesh(limbGeo('arm', sp.jacket), BUCKET_MATS.matte);
  armL.position.set(0.315, 1.47, 0); armR.position.set(-0.315, 1.47, 0);
  g.add(legL, legR, armL, armR);

  const sh = new THREE.Mesh(G_PLANE, TEX.shadowMat);
  sh.rotation.x = -Math.PI / 2; sh.scale.set(0.72, 0.5, 1); sh.position.y = 0.025; sh.renderOrder = 2;
  g.add(sh);

  g.scale.setScalar(sp.scale);
  g.userData = { legL, legR, armL, armR, body, head, phase:0, moving:false, speed:1, role };
  return g;
}
function csPlaceFamily(list, xs, y, z, yaw){
  for (let i = 0; i < list.length; i++){
    const p = list[i], ud = p.userData;
    p.visible = true; p.position.set(xs[i], y, z + (i - 1.5) * -0.02);
    p.rotation.set(0, yaw || 0, 0);
    ud.body.rotation.set(0, 0, 0); ud.body.position.y = 0;
    ud.head.rotation.set(0, 0, 0);
    ud.legL.rotation.x = 0; ud.legR.rotation.x = 0; ud.armL.rotation.x = 0; ud.armR.rotation.x = 0;
  }
}

/* ============================================================
   캔버스 텍스처 — 예매 카드 · 창밖 풍경
   ============================================================ */
function csTicketTexture(){
  return cvsTex(512, 1024, (g, w, h) => {
    const rr = (x, y, ww, hh, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + ww, y, x + ww, y + hh, r); g.arcTo(x + ww, y + hh, x, y + hh, r); g.arcTo(x, y + hh, x, y, r); g.arcTo(x, y, x + ww, y, r); g.closePath(); };
    const F = (px, wt) => wt + ' ' + px + "px Pretendard, 'Noto Sans CJK KR', sans-serif";
    g.fillStyle = '#0b1622'; g.fillRect(0, 0, w, h);
    g.save(); rr(10, 10, w - 20, h - 20, 46); g.clip();
    g.fillStyle = '#f6f9fc'; g.fillRect(0, 0, w, h);
    // 헤더
    const hd = g.createLinearGradient(0, 0, 0, 200); hd.addColorStop(0, '#2577e0'); hd.addColorStop(1, '#114a9d');
    g.fillStyle = hd; g.fillRect(0, 0, w, 200);
    g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillStyle = '#ffffff';
    g.fillStyle = '#1e2438'; g.font = "900 58px 'Barlow Condensed', Pretendard, sans-serif"; g.fillText('ZZX', 44, 78);
    g.fillStyle = '#e84d8a'; g.fillRect(168, 58, 92, 8);
    g.font = F(29, '800'); g.fillStyle = 'rgba(255,255,255,.92)'; g.fillText('ZZINDO EXPRESS · 모바일 승차권', 44, 152);
    // 구간
    g.textAlign = 'center';
    g.fillStyle = '#5f768c'; g.font = F(29, '800'); g.fillText('예매한 열차', 256, 262);
    g.fillStyle = '#0e2338'; g.font = F(66, '900'); g.fillText('물금 → 동대구', 256, 348);
    g.fillStyle = '#1b7a3e'; g.font = F(38, '900'); g.fillText('ZZX-01 · 가족 4인', 256, 432);
    // 점선
    g.strokeStyle = '#c6d3de'; g.lineWidth = 5; g.setLineDash([14, 12]);
    g.beginPath(); g.moveTo(46, 496); g.lineTo(w - 46, 496); g.stroke(); g.setLineDash([]);
    // 정보
    g.textAlign = 'left'; g.fillStyle = '#6b8199'; g.font = F(26, '700');
    g.fillText('가는 날', 56, 552); g.fillText('출발', 56, 674); g.fillText('좌석', 290, 674);
    g.fillStyle = '#10263c'; g.font = F(36, '900');
    g.fillText('12.26 (토)', 56, 592); g.fillText('09:40', 56, 714); g.fillText('3호차 5A~8D', 290, 714);
    // 예매 완료 배지
    g.fillStyle = '#1c9c4c'; rr(50, 760, w - 100, 150, 30); g.fill();
    g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.font = F(64, '900'); g.fillText('예매 완료!', 256, 822);
    g.font = F(29, '800'); g.fillStyle = 'rgba(255,255,255,.92)'; g.fillText('E-TICKET · 결제 완료', 256, 878);
    // QR 패턴
    g.fillStyle = '#ffffff'; g.fillRect(166, 922, 180, 86);
    g.fillStyle = '#0e1c2a';
    for (let j = 0; j < 7; j++) for (let i = 0; i < 14; i++){
      if (((i * 7 + j * 13 + i * j * 3 + (i >> 1)) % 5) < 2) g.fillRect(172 + i * 12, 928 + j * 11, 10, 9);
    }
    g.restore();
    // 둥근 모서리 테두리
    g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 6; rr(12, 12, w - 24, h - 24, 44); g.stroke();
  });
}
function csWindowViewTexture(){
  return cvsTex(768, 512, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#57a8e8'); sky.addColorStop(0.5, '#b7dff5'); sky.addColorStop(0.68, '#ffe7c0'); sky.addColorStop(1, '#e3eccb');
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    // 해
    const sg = g.createRadialGradient(590, 120, 10, 590, 120, 150);
    sg.addColorStop(0, 'rgba(255,248,220,.95)'); sg.addColorStop(0.28, 'rgba(255,236,170,.55)'); sg.addColorStop(1, 'rgba(255,236,170,0)');
    g.fillStyle = sg; g.fillRect(400, 0, 368, 300);
    g.fillStyle = '#fff7dc'; g.beginPath(); g.arc(590, 120, 36, 0, 6.283); g.fill();
    // 구름
    const cloud = (x, y, s) => { g.fillStyle = 'rgba(255,255,255,.88)'; for (const c of [[0,0,1],[0.55,-0.12,0.8],[-0.6,0.06,0.75],[0.25,0.18,0.7]]){ g.beginPath(); g.ellipse(x + c[0] * 70 * s, y + c[1] * 60 * s, 46 * s * c[2], 26 * s * c[2], 0, 0, 6.283); g.fill(); } };
    cloud(160, 96, 1.1); cloud(420, 60, 0.8); cloud(690, 190, 0.7); cloud(60, 190, 0.75);
    // 먼 산
    g.fillStyle = '#93b8a6'; g.beginPath(); g.moveTo(0, 330);
    g.quadraticCurveTo(120, 250, 250, 318); g.quadraticCurveTo(380, 232, 520, 322); g.quadraticCurveTo(650, 262, 768, 318); g.lineTo(768, 512); g.lineTo(0, 512); g.closePath(); g.fill();
    // 가까운 언덕 · 들판
    g.fillStyle = '#79ad62'; g.beginPath(); g.moveTo(0, 372);
    g.quadraticCurveTo(200, 326, 420, 372); g.quadraticCurveTo(600, 342, 768, 366); g.lineTo(768, 512); g.lineTo(0, 512); g.closePath(); g.fill();
    g.fillStyle = '#8fbe6c'; g.beginPath(); g.moveTo(0, 430); g.quadraticCurveTo(260, 396, 520, 432); g.quadraticCurveTo(660, 418, 768, 430); g.lineTo(768, 512); g.lineTo(0, 512); g.closePath(); g.fill();
    // 집 · 나무
    for (const hx of [130, 320, 612]){
      g.fillStyle = '#f1e7d2'; g.fillRect(hx, 372, 46, 30);
      g.fillStyle = '#b55a44'; g.beginPath(); g.moveTo(hx - 6, 372); g.lineTo(hx + 23, 350); g.lineTo(hx + 52, 372); g.closePath(); g.fill();
    }
    for (const tx of [90, 220, 280, 420, 470, 560, 700]){ g.fillStyle = '#5c8a4c'; g.beginPath(); g.arc(tx, 392, 17, 0, 6.283); g.fill(); g.fillStyle = '#6d5236'; g.fillRect(tx - 2, 400, 4, 14); }
  });
}

/* ============================================================
   Stage 1 — 따뜻한 거실 + 창가 + 예매 카드
   ============================================================ */
function csBuildRoom(){
  const g = new THREE.Group(); g.position.set(CS_ROOM_X, 0, 0);
  const M = new Merger();
  const wallCol = 0xe9d7b8;
  // 바닥 · 천장 · 벽
  const floor = new THREE.Mesh(new THREE.BoxGeometry(13, 0.2, 16), new THREE.MeshStandardMaterial({ color:0xa9743f, roughness:0.72, metalness:0.02 }));
  floor.position.set(0, -0.1, 4); g.add(floor);
  const ceil = new THREE.Mesh(new THREE.BoxGeometry(13, 0.16, 16), new THREE.MeshStandardMaterial({ color:0xf2e6cf, roughness:0.95 }));
  ceil.position.set(0, 4.5, 4); g.add(ceil);
  const wallM = new THREE.MeshStandardMaterial({ color: wallCol, roughness:0.92 });
  const wz = -4, wt = 0.24, wY0 = 1.0, wY1 = 2.85, wX = 2.4, RH = 4.5;
  const addW = (w, h, x, y) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, wt), wallM); m.position.set(x, y, wz - wt / 2); g.add(m); };
  addW(13, wY0, 0, wY0 / 2);
  addW(13, RH - wY1, 0, (RH + wY1) / 2);
  addW(6.5 - wX, wY1 - wY0, -(wX + (6.5 - wX) / 2), (wY0 + wY1) / 2);
  addW(6.5 - wX, wY1 - wY0, (wX + (6.5 - wX) / 2), (wY0 + wY1) / 2);
  for (const sx of [-6.5, 6.5]){
    const sw = new THREE.Mesh(new THREE.BoxGeometry(wt, RH, 16), wallM); sw.position.set(sx, RH / 2, 4); g.add(sw);
  }
  // 창틀 (화이트 글로시) + 커튼
  M.box('gloss', 0xffffff, 0.16, wY1 - wY0 + 0.24, 0.34, -wX - 0.08, (wY0 + wY1) / 2, wz);
  M.box('gloss', 0xffffff, 0.16, wY1 - wY0 + 0.24, 0.34, wX + 0.08, (wY0 + wY1) / 2, wz);
  M.box('gloss', 0xffffff, wX * 2 + 0.32, 0.16, 0.34, 0, wY1 + 0.08, wz);
  M.box('gloss', 0xffffff, wX * 2 + 0.5, 0.12, 0.46, 0, wY0 - 0.06, wz + 0.04);
  M.box('gloss', 0xffffff, 0.09, wY1 - wY0, 0.16, 0, (wY0 + wY1) / 2, wz);
  M.box('gloss', 0xffffff, wX * 2, 0.07, 0.12, 0, wY0 + (wY1 - wY0) * 0.58, wz);
  // 커튼 · 커튼봉
  for (const sx of [-1, 1]){
    M.box('matte', 0xe0a874, 0.9, 2.5, 0.1, sx * (wX + 0.62), 2.12, -3.8);
    M.box('matte', 0xd2955f, 0.14, 2.5, 0.12, sx * (wX + 1.1), 2.12, -3.79);
    M.box('matte', 0xd2955f, 0.1, 2.5, 0.12, sx * (wX + 0.42), 2.12, -3.79);
  }
  M.cyl('metal', 0x8d8f92, 0.035, 0.035, 7.6, 8, 0, 3.42, -3.78, 0, 0, Math.PI / 2);
  // 러그
  const rug = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.04, 3.8), new THREE.MeshStandardMaterial({ color:0xd7bf93, roughness:0.96 }));
  rug.position.set(0, 0.02, 0.22); g.add(rug);
  // 소파 (왼쪽)
  M.box('matte', 0x6f93a8, 1.25, 0.42, 3.0, -4.55, 0.34, 0.1);
  for (const cz of [-0.68, 0.68]) M.box('matte', 0x7fa4b8, 1.1, 0.18, 1.24, -4.45, 0.62, 0.1 + cz);
  M.box('matte', 0x5d8196, 0.34, 1.0, 3.0, -5.12, 0.86, 0.1);
  for (const az of [-1.48, 1.68]) M.box('matte', 0x5d8196, 1.25, 0.62, 0.26, -4.55, 0.66, az);
  M.box('matte', 0xf0b24c, 0.5, 0.5, 0.12, -4.9, 1.0, -0.62);   // 쿠션
  // 커피 테이블 + 머그컵
  M.box('gloss', 0xb07a46, 1.1, 0.09, 1.8, -2.8, 0.47, 0.35);
  for (const lx of [-3.24, -2.36]) for (const lz of [-0.36, 1.06]) M.box('matte', 0x8a5c33, 0.08, 0.44, 0.08, lx, 0.22, lz);
  M.cyl('matte', 0xf2f2ee, 0.07, 0.07, 0.13, 10, -2.62, 0.58, 0.15);
  M.cyl('matte', 0x39424a, 0.16, 0.16, 0.02, 10, -2.62, 0.51, 0.15);
  // 플로어 램프 (오른쪽)
  M.cyl('metal', 0x4c4f55, 0.04, 0.04, 2.3, 8, 4.9, 1.15, -0.9);
  M.cyl('matte', 0x3a3d42, 0.3, 0.3, 0.05, 12, 4.9, 0.03, -0.9);
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.42, 0.5, 14, 1, true), new THREE.MeshStandardMaterial({ color:0xffe8bd, emissive:0xffb85a, emissiveIntensity:0.9, roughness:0.8, side:THREE.DoubleSide }));
  shade.position.set(4.9, 2.42, -0.9); g.add(shade);
  // 화분 (오른쪽 구석)
  M.cyl('matte', 0xc0623a, 0.3, 0.3, 0.55, 10, 5.5, 0.28, -2.7);
  for (const lf of [[0, 1.0, 0, 0.5], [0.35, 0.82, 0.1, 0.42], [-0.34, 0.86, -0.1, 0.42], [0.05, 1.32, -0.05, 0.36]]){
    M.put(G_SPH_LOW, 'matte', 0x3f8a4c, 5.5 + lf[0], lf[1], -2.7 + lf[2], lf[3], lf[3] * 1.15, lf[3]);
  }
  // 액자 3개 (오른쪽 벽)
  for (const fr of [[3.5, 2.05, 0.9], [4.45, 1.95, 0.7], [5.25, 2.1, 0.6]]){
    M.box('gloss', 0xffffff, fr[2] + 0.12, fr[2] + 0.12, 0.06, fr[0], fr[1], -4.03);
    M.box('matte', [0x7fb1d8, 0xf0b24c, 0x8ac48a][fr[0] < 4 ? 0 : (fr[0] < 5 ? 1 : 2)], fr[2], fr[2], 0.07, fr[0], fr[1], -4.02);
  }
  // 천장 조명
  M.cyl('matte', 0xf2e9d6, 0.38, 0.38, 0.12, 14, 0, 4.3, 2.4);
  M.cyl('emit', 0xfff3d2, 0.3, 0.3, 0.05, 14, 0, 4.22, 2.4);
  // 여행 가방 (오른쪽 바닥)
  M.box('gloss', 0xd97a3a, 0.8, 0.62, 0.36, 2.45, 0.31, -2.6);
  M.box('matte', 0x8a4a1e, 0.84, 0.07, 0.38, 2.45, 0.66, -2.6);
  M.box('metal', 0xc9ccd0, 0.3, 0.05, 0.05, 2.45, 0.88, -2.6);
  M.strut('metal', 0xc9ccd0, 2.28, 0.78, -2.6, 2.28, 0.88, -2.6, 0.03, 0.03);
  M.strut('metal', 0xc9ccd0, 2.62, 0.78, -2.6, 2.62, 0.88, -2.6, 0.03, 0.03);
  M.build(g);

  // 창밖 풍경 (카메라 쪽으로 보이는 평면)
  CS.viewTex = csWindowViewTexture();
  const view = new THREE.Mesh(new THREE.PlaneGeometry(14, 9), new THREE.MeshBasicMaterial({ map: CS.viewTex, toneMapped:false, fog:false, depthWrite:false }));
  view.position.set(0.4, 2.4, -6.6); g.add(view);

  // 조명
  const pl = new THREE.PointLight(0xffd9a8, 30, 22, 1.5); pl.position.set(0, 3.6, 2.6); g.add(pl); CS.roomLight = pl;
  const ll = new THREE.PointLight(0xffc27a, 12, 9, 1.8); ll.position.set(4.6, 2.5, -0.6); g.add(ll); CS.lampLight = ll;
  return g;
}
function csBuildTicketCard(){
  const grp = new THREE.Group();
  CS.ticketTex = csTicketTexture();
  const plate = new THREE.Mesh(new THREE.BoxGeometry(1.36, 2.72, 0.07), new THREE.MeshStandardMaterial({ color:0x14202c, roughness:0.35, metalness:0.55 }));
  grp.add(plate);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 2.6), new THREE.MeshBasicMaterial({ map: CS.ticketTex, toneMapped:false }));
  face.position.z = 0.041; grp.add(face);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 5.0), new THREE.MeshBasicMaterial({ map: TEX.glow, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, color:0x9fe0ff, opacity:0.3 }));
  glow.position.z = -0.06; grp.add(glow); CS.cardGlow = glow;
  grp.position.set(0.30, 3.46, 3.6);
  return grp;
}

/* ============================================================
   Stage 2/3/4 — 물금역(csClean) + 도로 + 자동차 + 열차 3종
   ============================================================ */
function csBuildStation(g2){
  const saveTmp = WORLD.tempTextures.length, saveWait = WORLD.waiters.length, saveFeat = WORLD.feat;
  try {
    buildMulgeumStation(g2, { ko:'물금', en:'Mulgeum' }, CS_ST_Z0, CS_ST_Z1, 0, 'ktx', { csClean:true, isDeparture:true });
  } catch(e){ window.__csStErr = String((e && e.stack) || e); }
  for (let i = saveTmp; i < WORLD.tempTextures.length; i++) CS.tex.push(WORLD.tempTextures[i]);
  WORLD.tempTextures.length = saveTmp;
  WORLD.waiters.length = saveWait;
  WORLD.feat = saveFeat;

  // 본선 궤도 · 침목 · 도상 (게임의 country/ktxway 구간과 동일한 빌더)
  // v3.7: 12량 ZZX-01 뒷꼬리(-250.8m)와 5량 무궁화호 전체가 선로 위에 있도록 충분히 연장
  const tz0 = -345, tz1 = 78;
  const m = new Merger();
  addTracksToMerger(m, tz0, tz1);
  // 도로 옆 연석 · 가로등
  m.box('matte', 0x9aa2a6, 0.6, 0.22, 94, CS_ROAD_X - 3.6, CS_ROAD_Y + 0.02, -46);
  for (const lz of [-70, -52, -30, -12]){
    m.cyl('metal', 0x545c62, 0.09, 0.09, 5.6, 8, CS_ROAD_X + 3.9, CS_ROAD_Y + 2.8, lz);
    m.box('metal', 0x545c62, 1.3, 0.1, 0.12, CS_ROAD_X + 3.3, CS_ROAD_Y + 5.55, lz);
    m.box('emit', 0xfff2cc, 0.5, 0.1, 0.26, CS_ROAD_X + 2.75, CS_ROAD_Y + 5.46, lz);
  }
  m.build(g2);
  addBallast(g2, tz0, tz1, 0);
  addSleepers(g2, tz0, tz1, 0);

  // 들판 지면
  const ground = new THREE.Mesh(new THREE.BoxGeometry(640, 0.4, 780), repMat('grass', 48, 58));
  ground.position.set(0, -0.7, -112); ground.userData.disposable = true; g2.add(ground);
  // 먼 산 능선
  const hm = new Merger(); const rnd = _rng(9142);
  for (let i = 0; i < 8; i++){
    const side = i % 2 ? 1 : -1;
    const sx = 150 + rnd() * 90, sy = 62 + rnd() * 54, sz = 150 + rnd() * 80;
    hm.put(G_CONE, 'matte', [0x5f8272, 0x6b8e7e, 0x567a6c][i % 3], side * (235 + rnd() * 130), sy / 2 - 1, -150 + (i >> 1) * 78 + (rnd() - 0.5) * 40, sx, sy, sz);
  }
  hm.build(g2);

  // ---- (컷신 전용) 역사 광장 쪽 정면 유리 커튼월 + 중앙 출입문 — 따뜻한 불빛 ----
  {
    const fm = new Merger();
    const fx2 = 30.74, bz = -36;
    const y0 = 0.9, y1 = 9.7, z0 = bz - 6.4, z1 = bz + 6.4;
    fm.box('matte', 0x2a3442, 0.06, y1 - y0 + 0.5, z1 - z0 + 0.7, fx2 - 0.03, (y0 + y1) / 2, bz);
    const rows = 4, cols = 8, cw = (z1 - z0) / cols, ch = (y1 - y0) / rows;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++){
      if (r === 0 && (c === 3 || c === 4)) continue;   // 중앙 출입문 자리
      const warm = [0xffe7b4, 0xffdf9e, 0xfff0cc, 0xffd893][(r * 3 + c * 5) % 4];
      fm.box('emit', warm, 0.04, ch - 0.16, cw - 0.16, fx2 + 0.02, y0 + ch * (r + 0.5), z0 + cw * (c + 0.5));
    }
    for (let c = 0; c <= cols; c++) fm.box('metal', 0x3a4350, 0.13, y1 - y0 + 0.34, 0.14, fx2 + 0.05, (y0 + y1) / 2, z0 + cw * c);
    for (let r = 0; r <= rows; r++) fm.box('metal', 0x3a4350, 0.13, 0.14, z1 - z0 + 0.34, fx2 + 0.05, y0 + ch * r, bz);
    fm.box('matte', 0x123b7a, 0.2, 0.55, z1 - z0 + 1.0, fx2 + 0.07, y1 + 0.45, bz);
    fm.box('gloss', 0xd9b98a, 0.06, 0.07, z1 - z0 + 1.0, fx2 + 0.19, y1 + 0.18, bz);
    // 중앙 출입문 (밝은 유리문 2짝)
    for (const dz of [-1.0, 1.0]) fm.box('emit', 0xfff4d2, 0.05, 2.7, 1.85, fx2 + 0.03, y0 + 1.42, bz + dz);
    fm.box('metal', 0x3a4350, 0.14, 2.95, 0.16, fx2 + 0.06, y0 + 1.45, bz);
    fm.box('metal', 0x3a4350, 0.14, 2.95, 0.14, fx2 + 0.06, y0 + 1.45, bz - 2.08);
    fm.box('metal', 0x3a4350, 0.14, 2.95, 0.14, fx2 + 0.06, y0 + 1.45, bz + 2.08);
    fm.box('metal', 0x3a4350, 0.14, 0.16, 4.3, fx2 + 0.06, y0 + 2.87, bz);
    fm.build(g2);
    // 광장 쪽 정면 대형 역명 간판 ("KORAIL 물금역 Mulgeum") — 텍스트가 정면 중앙에 또렷하게 보이도록 전용으로 그린다
    try {
      const sTex2 = cvsTex(1024, 160, (g, w, h) => {
        g.fillStyle = '#0b2c66'; g.fillRect(0, 0, w, h);
        const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,0.22)'); gr.addColorStop(0.5, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.25)');
        g.fillStyle = gr; g.fillRect(0, 0, w, h);
        g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 8; g.strokeRect(6, 6, w - 12, h - 12);
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillStyle = '#ffffff'; g.font = "900 104px Pretendard, 'Noto Sans CJK KR', sans-serif";
        g.fillText('KORAIL  물금역', w / 2, 72);
        g.fillStyle = 'rgba(255,255,255,0.88)'; g.font = "800 40px 'Barlow Condensed', Pretendard, sans-serif";
        g.fillText('M U L G E U M   S T A T I O N', w / 2, 134);
      });
      CS.tex.push(sTex2);
      const sMat2 = new THREE.MeshBasicMaterial({ map: sTex2, toneMapped:false });
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.5, 13.6), new THREE.MeshStandardMaterial({ color:0x0a1f3f, roughness:0.6, metalness:0.3 }));
      back.position.set(fx2 + 0.02, 12.9, bz - 1.4); g2.add(back);
      const sg = new THREE.Mesh(new THREE.PlaneGeometry(13.1, 2.05), sMat2);
      sg.position.set(fx2 + 0.15, 12.9, bz - 1.4); sg.rotation.y = Math.PI / 2; g2.add(sg);
    } catch(e){ window.__csSignErr = String(e); }
  }

  // 도로 (광장 위 아스팔트 + 차선)
  const road = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.06, 96), repMat('road', 2.2, 27));
  road.position.set(CS_ROAD_X, CS_ROAD_Y - 0.03, -46); road.userData.disposable = true; g2.add(road);
  const rm = new Merger();
  rm.box('matte', 0xf2f2ea, 0.14, 0.012, 2.3, CS_ROAD_X, CS_ROAD_Y + 0.008, 0);
  for (let z = -96; z < 0; z += 5) rm.box('matte', 0xf2f2ea, 0.14, 0.012, 2.3, CS_ROAD_X, CS_ROAD_Y + 0.008, z + 1.2);
  for (const sx of [-3.02, 3.02]) rm.box('matte', 0xf2f2ea, 0.12, 0.012, 94, CS_ROAD_X + sx, CS_ROAD_Y + 0.008, -46);
  // 정차선 (횡단보도 느낌의 흰 줄무늬 — 차가 서는 자리)
  for (let k = 0; k < 5; k++) rm.box('matte', 0xf4f4ee, 1.05, 0.012, 0.42, CS_ROAD_X - 2.2 + k * 1.1, CS_ROAD_Y + 0.009, CS_CAR_Z1 + 3.3);
  // 보도 블록 (역 입구 쪽)
  rm.box('matte', 0xb9bfc2, 2.6, 0.06, 44, 35.6, CS_ROAD_Y - 0.02, -38);
  rm.build(g2);

  // 자동차 (가족 승용차)
  CS.car = buildCarModel('sedan', 0x2c6fc4);
  CS.car.scale.setScalar(1.18);
  g2.add(CS.car);
  // 지붕 여행 짐 (작은 캐리어)
  const lug = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.26, 1.15), new THREE.MeshStandardMaterial({ color:0xd97a3a, roughness:0.55 }));
  lug.position.set(0, 1.78, -0.25); CS.car.add(lug);

  // 열차 3종 (게임과 동일한 빌더 · v3.7 무궁화호 5량 / ZZX-01 12량 · 꾸미기는 기본값)
  CS.mug = buildTrainModel('mug', { dest:'동대구', cars:5, noCos:true });
  CS.mug.group.visible = false; g2.add(CS.mug.group);
  CS.freight = buildTrainModel('freight', { dest:'부산', cars:5, noCos:true });
  CS.freight.group.visible = false; g2.add(CS.freight.group);
  CS.ktx = buildTrainModel('ktx', { dest:'동대구', cars:12, noCos:true });
  CS.ktx.group.visible = false; g2.add(CS.ktx.group);

  // KTX 출입문 (동력차 +x 측 1호 문) 문짝 레퍼런스 + 전조등 스포트라이트
  for (const d of CS.ktx.doors || []){
    if (d.car && Math.abs(d.car.position.z + 9) < 0.01 && d.x > 0 && Math.abs(d.baseZ - 7.62) < 0.05) CS.ktxDoorLeaves.push(d);
  }
  const spot = new THREE.SpotLight(0xfff4d6, IS_SOFTWARE ? 45 : 120, 85, 0.5, 0.6, 1.2);
  spot.position.set(0, 2.4, 4.4); spot.target.position.set(0, 0.6, 44);
  CS.ktx.group.add(spot); CS.ktx.group.add(spot.target); CS.ktxSpot = spot;
  const haloMat = new THREE.MeshBasicMaterial({ map: TEX.glow, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, color:0xeaf6ff, opacity:0.9 });
  for (const sx of [-0.655, 0.655]){
    const gl = new THREE.Mesh(G_PLANE, haloMat); gl.scale.set(1.7, 1.7, 1); gl.position.set(sx, 1.475, 5.24);
    CS.ktx.group.add(gl); CS.ktxHalo.push(gl);
  }
  // 출입문 안쪽 현관(따뜻한 실내 바닥·벽·좌석) — 문이 열렸을 때 빈 구멍이 보이지 않게
  {
    const vg = new THREE.Group(); vg.position.z = -9;   // 동력차 로컬 좌표계
    const vm = new Merger();
    vm.box('cabin', 0x6f767c, 1.9, 0.05, 1.3, 0.35, 1.02, 7.5);                 // 발판 바닥
    vm.box('cabin', 0x343b4a, 0.06, 2.3, 1.3, -0.95, 2.1, 7.5);                 // 안쪽 벽
    vm.box('gloss', 0xe84d8a, 0.07, 2.3, 0.10, -0.93, 2.1, 7.16);               // 로즈 포인트
    vm.box('cabin', 0xd8dee4, 1.9, 2.3, 0.05, 0.2, 2.1, 6.86);                  // 승객실 쪽 벽
    vm.box('cabin', 0xd8dee4, 1.9, 2.3, 0.05, 0.2, 2.1, 8.14);                  // 앞쪽 벽
    vm.box('cabin', 0xe9edf1, 1.9, 0.05, 1.3, 0.2, 3.3, 7.5);                   // 천장
    vm.box('emit', 0xfff2d6, 0.5, 0.05, 0.34, 0.2, 3.25, 7.5);                  // 실내등
    vm.box('cabin', 0x36406a, 0.7, 0.16, 0.55, -0.35, 1.42, 7.5);               // 좌석
    vm.box('cabin', 0x1e2438, 0.14, 0.5, 0.55, -0.66, 1.7, 7.5);                // 좌석 등받이
    vm.build(vg); CS.ktx.group.add(vg); CS.ktxVestibule = vg;
  }
}

/* ============================================================
   KTX 문짝 열림/닫힘
   ============================================================ */
const _csM4 = new THREE.Matrix4(), _csQ0 = new THREE.Quaternion(), _csV3 = new THREE.Vector3(), _csS3 = new THREE.Vector3();
function csKtxDoors(open){
  CS.doorOpen = open;
  const arr = CS.ktxDoorLeaves || [];
  for (let i = 0; i < arr.length; i++){
    const d = arr[i];
    const z = d.baseZ + d.dir * 0.70 * open;
    if (d.inst){
      _csV3.set(d.x, d.y, z); _csS3.set(d.w, d.h, d.d); _csM4.compose(_csV3, _csQ0, _csS3);
      d.inst.setMatrixAt(d.idx, _csM4); d.inst.instanceMatrix.needsUpdate = true;
    } else if (d.mesh) d.mesh.position.z = z;
  }
}

/* ============================================================
   빌드
   ============================================================ */
CS.build = function(){
  if (CS.built) return;
  const s = new THREE.Scene();
  CS.scene3d = s;
  s.background = new THREE.Color(0xcfe6f2);
  s.fog = new THREE.FogExp2(0xcfe6f2, 0.0036);
  s.environment = scene.environment;

  CS.hemi = new THREE.HemisphereLight(0xeaf4ff, 0x6d7a70, 1.3); s.add(CS.hemi);
  CS.sun = new THREE.DirectionalLight(0xfff1d8, 2.7); CS.sun.position.set(60, 95, 30); s.add(CS.sun); s.add(CS.sun.target);
  CS.cam = new THREE.PerspectiveCamera(50, 0.46, 0.08, 900);

  const sky = new THREE.Mesh(new THREE.SphereGeometry(420, 24, 12), TEX.skyMat);
  sky.renderOrder = -10; sky.frustumCulled = false; s.add(sky); CS.sky = sky;

  // Stage 1 — 거실
  CS.g1 = csBuildRoom(); s.add(CS.g1);
  CS.card = csBuildTicketCard(); CS.g1.add(CS.card);
  CS.fam1 = ['dad', 'mom', 'kid1', 'kid2'].map(csBuildFamily);
  const rx = [-1.25, -0.42, 0.42, 1.22];
  for (let i = 0; i < 4; i++){ const p = CS.fam1[i]; p.position.set(rx[i], 0, -0.9); CS.g1.add(p); }

  // Stage 2/3/4 — 물금역
  CS.g2 = new THREE.Group(); s.add(CS.g2);
  csBuildStation(CS.g2);
  CS.fam2 = ['dad', 'mom', 'kid1', 'kid2'].map(csBuildFamily);
  for (const p of CS.fam2){ p.visible = false; CS.g2.add(p); }
  CS.fam34 = ['dad', 'mom', 'kid1', 'kid2'].map(csBuildFamily);
  for (const p of CS.fam34){ p.visible = false; CS.g2.add(p); }

  CS.built = true;
  CS.builtAt = Date.now();
};

/* ============================================================
   환경(실외) / 실내
   ============================================================ */
function csEnvOutdoor(){
  const s = CS.scene3d;
  s.background.setHex(0xcfe6f2);
  s.fog.color.setHex(0xcfe6f2); s.fog.density = 0.0036;
  CS.sky.visible = true; CS.sky.position.copy(CS.cam.position);
  const su = TEX.skyUniforms;
  if (su){
    su.uTime.value = CS.tGlobal || 0; su.uNight.value = 0;
    su.cTop.value.setHex(0x2a67b2); su.cMid.value.setHex(0x76b6e0); su.cHor.value.setHex(0xd9e6ee);
    su.cLow.value.setHex(0x93a89c); su.sunCol.value.setHex(0xfff2d0); su.sunDir.value.set(0.48, 0.78, 0.24).normalize();
  }
  CS.hemi.color.setHex(0xeaf4ff); CS.hemi.groundColor.setHex(0x6d7a70); CS.hemi.intensity = 1.3;
  CS.sun.intensity = 2.7; CS.sun.position.set(60, 95, 30); CS.sun.target.position.set(0, 0, -30); CS.sun.target.updateMatrixWorld();
}

/* ============================================================
   Scene 1 — 집에서 "기차 타자!" & 예매
   ============================================================ */
function csApplyScene1(t){
  const s = CS.scene3d;
  s.background.setHex(0x2b1c12); s.fog.density = 0.0;
  CS.sky.visible = false;
  CS.g1.visible = true; CS.g2.visible = false;
  CS.hemi.color.setHex(0xfff0dc); CS.hemi.groundColor.setHex(0x8a6a4a); CS.hemi.intensity = 0.36;
  CS.sun.intensity = 0.32; CS.sun.position.set(CS_ROOM_X + 10, 12, 12); CS.sun.target.position.set(CS_ROOM_X, 1.4, 0); CS.sun.target.updateMatrixWorld();

  const dur = CS_SCENES[0].dur;
  const u = csClamp(t / dur, 0, 1);
  const cam = CS.cam;
  cam.fov = 50; cam.near = 0.08; cam.far = 900;
  cam.position.set(CS_ROOM_X + 0.30 + 0.10 * Math.sin(t * 0.45), 2.46 - 0.10 * csSmooth(u), 10.3 - 1.5 * csSmooth(u));
  cam.lookAt(CS_ROOM_X + 0.12, 2.46, -0.6);
  cam.updateProjectionMatrix();

  // 가족: 끄덕끄덕 + 아이들 폴짝
  const fam = CS.fam1;
  for (let i = 0; i < fam.length; i++){
    const p = fam[i], ud = p.userData;
    animatePerson(p, 0.016, false, 0);
    ud.body.rotation.z = Math.sin(t * 1.7 + i * 0.8) * 0.02;
    if (t > 2.05){
      ud.head.rotation.x = Math.max(0, Math.sin((t - 2.05) * 7.2 - i * 0.75)) * 0.40;
    } else {
      ud.head.rotation.x = Math.sin(t * 1.4 + i) * 0.07;
    }
    const kid = (i >= 2);
    p.position.y = (t > 2.25 && kid) ? Math.max(0, Math.sin((t - 2.25) * 7.0 + i * 1.3)) * 0.13 : 0;
    if (i === 3 && t > 2.30) ud.armR.rotation.x = -2.45 + Math.sin(t * 10) * 0.28;
    if (i === 2 && t > 2.65) ud.armL.rotation.x = -2.35 + Math.sin(t * 9 + 1) * 0.25;
  }
  // 예매 카드 팝
  const c = CS.card;
  const k = csClamp((t - 1.75) / 0.55, 0, 1);
  const sc = (k <= 0) ? 0.0001 : csEaseBack(k);
  const punch = (t > 2.55) ? 1 + 0.06 * Math.max(0, Math.sin((t - 2.55) * 6.4)) * Math.exp(-(t - 2.55) * 1.3) : 1;
  c.visible = k > 0;
  c.scale.setScalar(0.68 * sc * punch);
  c.position.set(0.30, 3.46 + Math.sin(t * 1.9) * 0.035, 3.6);
  c.rotation.set(-0.05 + Math.sin(t * 1.1) * 0.02, Math.sin(t * 1.5) * 0.10, 0);
  if (CS.cardGlow) CS.cardGlow.material.opacity = 0.24 + 0.10 * Math.sin(t * 3.1);
  if (CS.roomLight) CS.roomLight.intensity = 16 + 2 * Math.sin(t * 2.3);
  if (CS.lampLight) CS.lampLight.intensity = 22;

  // 사운드
  csOnce('s1:pop', t >= 1.78, () => { Sound.blip(880, 0.12, 'triangle', 0.16); });
  csOnce('s1:ok', t >= 2.20, () => { Sound.chime(false); });
  csOnce('s1:hop', t >= 2.30, () => { Sound.blip(1046, 0.12, 'sine', 0.12, 0.25); });
}

/* ============================================================
   Scene 2 — 자동차 타고 물금역 도착
   ============================================================ */
function csApplyScene2(t){
  csEnvOutdoor();
  CS.g1.visible = false; CS.g2.visible = true;
  CS.mug.group.visible = false; CS.freight.group.visible = false; CS.ktx.group.visible = false;

  const u = csClamp(t / CS_CAR_STOP_T, 0, 1);
  const carZ = CS_CAR_Z0 + (CS_CAR_Z1 - CS_CAR_Z0) * (1 - Math.pow(1 - u, 2));
  CS.car.visible = true;
  CS.car.position.set(CS_ROAD_X, CS_ROAD_Y, carZ);
  CS.car.rotation.set((u < 1) ? Math.sin(t * 24) * 0.004 : 0, 0, 0);

  // 자동차 주행 험 (WebAudio)
  const spd = (u < 1) ? (1 - u) : 0;
  csHumSet((t < CS_CAR_STOP_T - 0.05) ? 0.075 + 0.05 * spd : 0, spd);

  // 가족 4명: 차(+x 쪽 문)에서 내려 → 차 앞쪽을 돌아 → 역사 입구로
  for (let i = 0; i < 4; i++){
    const p = CS.fam2[i], ud = p.userData;
    const t0 = CS_CAR_STOP_T + 0.06 + i * 0.15;
    const sx = CS_ROAD_X + 1.55, sz = CS_CAR_Z1 + (i - 1.5) * 0.46;
    const wx = CS_ROAD_X + 1.30, wz = -35.75;                     // 차 앞 코너
    const ex = 35.6, ez = -36.0 + (i - 1.5) * 0.5;
    const tt = t - t0;
    if (tt < 0){ p.visible = false; continue; }
    p.visible = true;
    const d1 = Math.hypot(wx - sx, wz - sz), d2 = Math.hypot(ex - wx, ez - wz);
    const spdW = 2.5, s = tt * spdW;
    let px, pz, yaw;
    if (s < d1){
      const w = s / d1; px = csLerp(sx, wx, w); pz = csLerp(sz, wz, w);
      yaw = Math.atan2(wx - sx, wz - sz);
    } else if (s < d1 + d2){
      const w = (s - d1) / d2; px = csLerp(wx, ex, w); pz = csLerp(wz, ez, w);
      yaw = Math.atan2(ex - wx, ez - wz);
    } else {
      px = ex; pz = ez; yaw = -Math.PI / 2;               // 입구 앞에서 역사 쪽(-x)을 바라봄
    }
    const gy = CS_ROAD_Y - 0.07 * csClamp((CS_ROAD_X + 1.6 - px) / 3.2, 0, 1);
    p.position.set(px, gy, pz);
    p.rotation.set(0, yaw, 0);
    animatePerson(p, 0.016, s < d1 + d2, 1.55);
    ud.head.rotation.x = (s >= d1 + d2) ? Math.sin(t * 2 + i) * 0.06 : -0.08;
  }

  const cam = CS.cam;
  if (t < CS_CAR_STOP_T){
    // 차 뒤 3/4 각도에서 따라가는 드라이빙 샷 (도로 · 가로등 · 벚꽃 · 하늘)
    cam.fov = 50;
    cam.position.set(CS_ROAD_X + 3.1 + 0.25 * Math.sin(t * 1.3), 3.35 + 0.06 * Math.sin(t * 2.3), carZ - 12.5);
    cam.lookAt(CS_ROAD_X - 1.5, 1.65, carZ + 6.5);
  } else if (t < 4.4){
    // 차 옆에서 가족이 내려 역사로 걸어가는 샷
    const u2 = csSmooth((t - CS_CAR_STOP_T) / (4.4 - CS_CAR_STOP_T));
    cam.fov = 52;
    cam.position.set(51.0 - 0.6 * u2, 2.6 + 0.06 * u2, -46.2 + 0.4 * u2);
    cam.lookAt(37.5 - 1.2 * u2, 1.6, -37.2);
  } else {
    // 허키샷: KORAIL 물금역 아치 역사 정면 + 걸어 들어가는 가족
    const u3 = csSmooth((t - 4.4) / (CS_SCENES[1].dur - 4.4));
    cam.fov = 56;
    cam.position.set(50.0 - 0.6 * u3, 4.2 - 0.1 * u3, -38.6 + 0.2 * u3);
    cam.lookAt(32.0, 5.35 + 0.1 * u3, -36.6);
  }
  cam.updateProjectionMatrix();

  csOnce('s2:brake', t >= CS_CAR_STOP_T - 0.15, () => { Sound.noiseBurst('lowpass', 900, 260, 0.5, 0.12); });
  csOnce('s2:stop', t >= CS_CAR_STOP_T, () => { Sound.blip(660, 0.07, 'sine', 0.12); Sound.blip(660, 0.07, 'sine', 0.12, 0.12); Sound.noiseBurst('bandpass', 500, 300, 0.14, 0.16); });
  csOnce('s2:door', t >= CS_CAR_STOP_T + 0.06, () => { Sound.doorSlide(true); });
}

/* ============================================================
   Scene 3 — 승강장 대기 & 열차 여러 대 통과 구경
   ============================================================ */
function csApplyScene3(t){
  csEnvOutdoor();
  CS.g1.visible = false; CS.g2.visible = true;
  CS.car.visible = false;

  // KTX: 마지막 2초에 먼 곳에서 전조등만 보이며 접근
  if (t >= 6.0){
    const u = csClamp((t - 6.0) / (CS_SCENES[2].dur - 6.0), 0, 1);
    CS.ktx.group.visible = true;
    CS.ktx.group.position.set(0, 0, -112 + u * 30);
  } else CS.ktx.group.visible = false;
  csKtxDoors(0);

  // EL8200 무궁화호 — 본선(x=0) +z 방향 통과 (1.7 ~ 4.0s)
  {
    const u = csClamp((t - 1.7) / 2.3, 0, 1);
    const vis = (t >= 1.66 && t <= 4.06);
    CS.mug.group.visible = vis;
    CS.mug.group.position.set(0, 0, -124 + u * 152);
  }
  // 7300 컨테이너 화물열차 — 추가본선(x=9.0) +z 방향 통과 (4.0 ~ 6.1s)
  {
    const u = csClamp((t - 4.0) / 2.1, 0, 1);
    const vis = (t >= 3.96 && t <= 6.12);
    CS.freight.group.visible = vis;
    CS.freight.group.position.set(9.0, 0, -130 + u * 154);
  }

  // 가족 4명 — 노란 안전선 뒤 나란히 (화물열차 지나갈 땐 반대편을 바라봄)
  const zs = [-31.37, -30.62, -29.96, -29.30];
  const turnToFreight = csSmooth((t - 3.82) / 0.34) * (1 - csSmooth((t - 5.96) / 0.32));
  const yaw = -Math.PI / 2 + Math.PI * turnToFreight;
  for (let i = 0; i < 4; i++){
    const p = CS.fam34[i], ud = p.userData;
    p.visible = true;
    p.position.set(CS_PLAT_X, CS_PLAT_Y + 0.03, zs[i]);
    p.rotation.set(0, yaw, 0);
    animatePerson(p, 0.016, false, 0);
    ud.body.rotation.z = Math.sin(t * 1.9 + i * 0.7) * 0.02;
    // 무궁화호 지나갈 때 손 흔들기
    const wave = (t > 1.7 && t < 4.0) ? Math.max(0, Math.sin((t - 1.7) * 2.6)) : 0;
    if (wave > 0){
      ud.armR.rotation.x = -2.5 * wave + Math.sin(t * 12 + i) * 0.25 * wave;
      ud.head.rotation.x = -0.08 * wave;
      if (i === 3) ud.armL.rotation.x = -2.4 * wave + Math.sin(t * 11 + 1) * 0.25 * wave;
    }
    // 아이들은 화물열차 지나갈 때 폴짝폴짝
    const hop = (t > 4.1 && t < 5.95 && i >= 2) ? Math.abs(Math.sin(t * 7.0 + i * 1.2)) * 0.15 : 0;
    p.position.y = CS_PLAT_Y + 0.03 + hop;
  }

  const cam = CS.cam;
  if (t < 1.7){
    const u = csSmooth(t / 1.7);
    cam.fov = 50;
    cam.position.set(4.55 - 0.1 * u, 2.30 - 0.04 * u, -18.5 + 0.7 * u);
    cam.lookAt(2.9, 1.82, -30.6);
  } else if (t < 4.0){
    const u = csSmooth((t - 1.7) / 2.3);
    cam.fov = 53;
    cam.position.set(4.30, 2.38, -15.5 + 0.7 * u);
    cam.lookAt(0.9, 2.25, -31.0);
  } else if (t < 6.1){
    const u = csSmooth((t - 4.0) / 2.1);
    cam.fov = 56;
    cam.position.set(4.40, 2.38, -16.5 + 0.7 * u);
    cam.lookAt(7.4, 2.35, -32.0);
  } else {
    const u = csSmooth((t - 6.1) / (CS_SCENES[2].dur - 6.1));
    cam.fov = 50;
    cam.position.set(4.35, 2.42, -15.0 + 0.5 * u);
    cam.lookAt(1.2, 2.32, -31.0);
  }
  cam.updateProjectionMatrix();

  // 사운드
  csOnce('s3:horn1', t >= 1.52, () => { Sound.horn(0.5); });
  csOnce('s3:whoosh1', t >= 1.74, () => { Sound.whoosh(); });
  csOnce('s3:clack1a', t >= 1.95, () => { Sound.joint(0.95, true); });
  csOnce('s3:clack1b', t >= 2.25, () => { Sound.joint(0.95, true); });
  csOnce('s3:clack1c', t >= 2.55, () => { Sound.joint(0.9, true); });
  csOnce('s3:clack1d', t >= 2.85, () => { Sound.joint(0.85, true); });
  csOnce('s3:whoosh2', t >= 3.98, () => { Sound.whoosh(); });
  csOnce('s3:rumble2', t >= 4.05, () => { Sound.noiseBurst('lowpass', 170, 95, 1.3, 0.3); });
  csOnce('s3:clack2a', t >= 4.12, () => { Sound.joint(0.95, true); });
  csOnce('s3:clack2b', t >= 4.42, () => { Sound.joint(0.95, true); });
  csOnce('s3:clack2c', t >= 4.72, () => { Sound.joint(0.9, true); });
  csOnce('s3:clack2d', t >= 5.02, () => { Sound.joint(0.85, true); });
  csOnce('s3:chime', t >= 6.05, () => { Sound.announceChime(); });
}

/* ============================================================
   Scene 4 — 가족이 탈 KTX-산천 진입 · 탑승 완료
   ============================================================ */
const CS_BOARD = [
  { i:1, sz:-30.02, t0:3.70 },   // 엄마
  { i:2, sz:-30.78, t0:3.98 },   // 아이 1
  { i:0, sz:-29.26, t0:4.26 },   // 아빠
  { i:3, sz:-31.42, t0:4.54 }    // 아이 2
];
function csApplyScene4(t){
  csEnvOutdoor();
  CS.g1.visible = false; CS.g2.visible = true;
  CS.car.visible = false;
  CS.mug.group.visible = false; CS.freight.group.visible = false;

  // KTX-산천 진입 → 감속 정차
  const u = csClamp(t / CS_KTX_ARRIVE_T, 0, 1);
  const kz = CS_KTX_START + (CS_KTX_STOP - CS_KTX_START) * (1 - Math.pow(1 - u, 2.1));
  CS.ktx.group.visible = true;
  CS.ktx.group.position.set(0, 0, kz);
  CS.ktx.group.rotation.set(0, 0, 0);
  CS.ktxSpot.visible = true;

  // 출입문 열림 → 닫힘
  const openAmt = csSmooth((t - CS_DOOR_OPEN_T0) / 0.6) * (1 - csSmooth((t - CS_DOOR_CLOSE_T0) / 0.6));
  csKtxDoors(openAmt);

  // 가족: 문 앞으로 걸어가 탑승 (한 명씩)
  const doorZ = CS_KTX_STOP + CS_KTX_DOOR_LOCAL_Z;
  for (let i = 0; i < 4; i++){
    const p = CS.fam34[i], ud = p.userData;
    let b = null; for (const e of CS_BOARD) if (e.i === i) b = e;
    const sx = CS_PLAT_X, sz = b.sz;
    const wx = 2.26, wz = doorZ;          // 문 앞 경유지
    const ex = 1.55;                       // 문 안으로 들어가면 사라짐
    const d1 = Math.hypot(wx - sx, wz - sz), d2 = wx - ex;
    const spdW = 1.45;
    const tt = t - b.t0;
    if (tt <= 0){
      p.visible = true; p.position.set(sx, CS_PLAT_Y + 0.03, sz); p.rotation.set(0, -Math.PI / 2, 0);
      animatePerson(p, 0.016, false, 0);
      ud.head.rotation.x = 0.04 * Math.sin(t * 2 + i);
      continue;
    }
    const s = tt * spdW;
    if (s >= d1 + d2){ p.visible = false; continue; }
    p.visible = true;
    if (s < d1){
      const w = s / d1;
      const px = csLerp(sx, wx, w), pz = csLerp(sz, wz, w);
      p.position.set(px, CS_PLAT_Y + 0.03, pz);
      p.rotation.set(0, Math.atan2(wx - sx, wz - sz), 0);
    } else {
      const w = (s - d1) / d2;
      p.position.set(csLerp(wx, ex, w), CS_PLAT_Y + 0.03 + 0.05 * csSmooth(w), wz);
      p.rotation.set(0, -Math.PI / 2, 0);
    }
    animatePerson(p, 0.016, true, 1.35);
    ud.head.rotation.x = 0.05;
  }

  const cam = CS.cam;
  if (t < CS_KTX_ARRIVE_T){
    const u1 = csSmooth(t / CS_KTX_ARRIVE_T);
    cam.fov = 52;
    cam.position.set(4.50, 2.50 - 0.04 * u1, -16.5 + 0.6 * u1);
    cam.lookAt(1.5, 2.25, -31.0);
  } else {
    const u2 = csSmooth((t - CS_KTX_ARRIVE_T) / (CS_SCENES[3].dur - CS_KTX_ARRIVE_T));
    cam.fov = 50;
    cam.position.set(4.60 - 0.28 * u2, 2.30 - 0.05 * u2, -24.5 + 0.95 * u2);
    cam.lookAt(1.8 - 0.10 * u2, 2.10, -30.5);
  }
  cam.updateProjectionMatrix();

  // 사운드
  csOnce('s4:whoosh', t >= 1.4, () => { Sound.whoosh(); });
  csOnce('s4:clackA', t >= 2.2, () => { Sound.joint(0.7, false); });
  csOnce('s4:clackB', t >= 2.75, () => { Sound.joint(0.6, false); });
  csOnce('s4:brake', t >= 2.6, () => { Sound.noiseBurst('bandpass', 1400, 420, 0.8, 0.12, 0, 3.2); });
  csOnce('s4:chimeOpen', t >= CS_DOOR_OPEN_T0, () => { Sound.doorChime(false); });
  csOnce('s4:slideOpen', t >= CS_DOOR_OPEN_T0 + 0.04, () => { Sound.doorSlide(true); });
  csOnce('s4:chimeClose', t >= CS_DOOR_CLOSE_T0, () => { Sound.doorChime(true); });
  csOnce('s4:slideClose', t >= CS_DOOR_CLOSE_T0 + 0.04, () => { Sound.doorSlide(false); });
  csOnce('s4:horn', t >= CS_DOOR_CLOSE_T0 + 0.55, () => { Sound.horn(0.9); });
}

/* ============================================================
   프레임 (타이틀 화면 루프에서 호출)
   ============================================================ */
function csApply(idx, t, dt){
  if (idx === 0) csApplyScene1(t);
  else if (idx === 1) csApplyScene2(t);
  else if (idx === 2) csApplyScene3(t);
  else csApplyScene4(t);
}

CS.frame = function(dt){
  if (!CS.active || !CS.built) return;
  const sc = CS_SCENES[CS.idx];
  if (!CS.frozen && !CS.ended){
    CS.t += dt;
    if (CS.t >= sc.dur){
      if (CS.idx < CS_SCENES.length - 1){ CS.goScene(CS.idx + 1); }
      else { CS.t = sc.dur; CS.ended = true; CS.showEnd(true); csHumSet(0); }
    }
  }
  const cur = CS_SCENES[CS.idx];
  const t = csClamp(CS.t, 0, cur.dur);
  CS.tGlobal = (CS.tGlobal || 0) + dt;

  csApply(CS.idx, t, dt);
  if (CS.idx !== 1) csHumSet(0, 0);   // 씬2에서만 차 험 사용

  // 페이드
  if (CS.fadeT > 0) CS.fadeT = Math.max(0, CS.fadeT - dt);
  if (CS._fadeEl) CS._fadeEl.style.opacity = CS.fadeT > 0 ? Math.min(1, CS.fadeT / 0.36).toFixed(3) : '0';

  // 오버레이 (장면 번호 · 자막)
  const badge = '🎬 ' + cur.badge;
  if (CS._badgeEl && CS._lastBadge !== badge){ CS._badgeEl.textContent = badge; CS._lastBadge = badge; }
  if (CS._chapEl && CS._lastName !== cur.name){ CS._chapEl.textContent = cur.name; CS._lastName = cur.name; }
  let sub = '';
  const subs = CS_SUBS[cur.id] || [];
  for (let i = 0; i < subs.length; i++) if (t >= subs[i].t0 && t < subs[i].t1){ sub = subs[i].text; break; }
  if (CS._subEl && CS._lastSub !== sub){
    CS._lastSub = sub;
    if (sub){ CS._subEl.textContent = sub; CS._subEl.classList.remove('off'); }
    else { CS._subEl.classList.add('off'); }
  }

  // 카메라 종횡비
  const w = renderer.domElement.width, h = renderer.domElement.height;
  if (w && h && Math.abs(CS.cam.aspect - w / h) > 1e-4){ CS.cam.aspect = w / h; CS.cam.updateProjectionMatrix(); }
  renderer.render(CS.scene3d, CS.cam);
};

/* ============================================================
   컨트롤
   ============================================================ */
CS.showEnd = function(v){
  if (CS._endEl) CS._endEl.classList.toggle('hide', !v);
};
CS.goScene = function(idx, noFade){
  idx = csClamp(idx | 0, 0, CS_SCENES.length - 1);
  CS.idx = idx; CS.t = 0; CS.fired = {}; CS.ended = false; CS.frozen = false;
  CS.showEnd(false);
  if (!noFade) CS.fadeT = 0.42; else CS.fadeT = 0;
  CS._lastSub = null; CS._lastBadge = null; CS._lastName = null;
};
CS.next = function(){
  if (!CS.active) return;
  if (CS.idx < CS_SCENES.length - 1) CS.goScene(CS.idx + 1);
  else { CS.t = CS_SCENES[3].dur; CS.ended = true; CS.frozen = false; CS.showEnd(true); csHumSet(0); }
  CS.renderNow();
};
CS.renderNow = function(){ try { if (CS.active && CS.built) CS.frame(0); } catch(e){ window.__csErr = String((e && e.stack) || e); } };
CS.jump = function(idx, t, freeze){
  if (!CS.active) return;
  CS.goScene(idx, true);
  const sc = CS_SCENES[CS.idx];
  CS.t = csClamp(+t || 0, 0, sc.dur);
  CS.frozen = !!freeze;
  if (CS.idx === 3 && CS.t >= sc.dur){ CS.ended = true; CS.showEnd(true); }
  CS.renderNow();
};
CS.start = function(){
  if (CS.active) return;
  if (!renderer || !scene) return;
  if (typeof camHoldRelease === 'function') camHoldRelease();   // v3.5 컷신 시작 시 고정 카메라 자동 해제
  try { Sound.init(); Sound.resume(); } catch(e){}
  CS.build();
  CS.active = true; CS.frozen = false; CS.ended = false; CS.tGlobal = 0;
  csAudioInit();
  csHumSet(0, 0);
  const layer = $('cuLayer'); if (layer) layer.classList.remove('hide');
  const tt = $('scrTitle'); if (tt) tt.classList.add('hide');
  if (CS._fadeEl) CS._fadeEl.style.opacity = '1';
  CS.goScene(0);
  CS.fadeT = 0.5;
};
CS.stop = function(){
  if (!CS.active) return;
  CS.active = false; CS.frozen = false; CS.ended = false;
  csHumSet(0, 0);
  CS.showEnd(false);
  const layer = $('cuLayer'); if (layer) layer.classList.add('hide');
  if (CS._fadeEl) CS._fadeEl.style.opacity = '0';
  setScreen(S.screen === 'title' ? 'title' : S.screen);
};
CS.state = function(){
  const sc = CS_SCENES[CS.idx] || CS_SCENES[0];
  const t = csClamp(CS.t, 0, sc.dur);
  let sub = '';
  const subs = CS_SUBS[sc.id] || [];
  for (let i = 0; i < subs.length; i++) if (t >= subs[i].t0 && t < subs[i].t1){ sub = subs[i].text; break; }
  return {
    active: CS.active, built: CS.built, idx: CS.idx, id: sc.id, badge: sc.badge, name: sc.name, dur: sc.dur,
    t: Math.round(t * 100) / 100, ended: CS.ended, frozen: CS.frozen, sub: sub,
    cam: CS.cam ? [Math.round(CS.cam.position.x * 100) / 100, Math.round(CS.cam.position.y * 100) / 100, Math.round(CS.cam.position.z * 100) / 100] : null,
    camFov: CS.cam ? CS.cam.fov : 0,
    cardVisible: !!(CS.card && CS.card.visible), cardScale: CS.card ? Math.round(CS.card.scale.x * 100) / 100 : 0,
    carZ: CS.car ? Math.round(CS.car.position.z * 100) / 100 : 0, carVisible: !!(CS.car && CS.car.visible),
    fam2Visible: CS.fam2.filter(p => p.visible).length, fam34Visible: CS.fam34.filter(p => p.visible).length,
    fam1Visible: CS.fam1.filter(p => p.visible).length,
    mugVisible: !!(CS.mug && CS.mug.group.visible), mugZ: CS.mug ? Math.round(CS.mug.group.position.z * 10) / 10 : 0,
    freightVisible: !!(CS.freight && CS.freight.group.visible), freightZ: CS.freight ? Math.round(CS.freight.group.position.z * 10) / 10 : 0,
    ktxVisible: !!(CS.ktx && CS.ktx.group.visible), ktxZ: CS.ktx ? Math.round(CS.ktx.group.position.z * 100) / 100 : 0,
    doorOpen: Math.round(CS.doorOpen * 100) / 100, doorLeaves: CS.ktxDoorLeaves.length,
    fam34Z: CS.fam34.map(p => p.visible ? Math.round(p.position.z * 100) / 100 : null),
    family32: CS.fam34.slice(0, 4).map(p => ({ vis: p.visible, x: Math.round(p.position.x * 100) / 100, z: Math.round(p.position.z * 100) / 100 })),
    audErr: window.__csAudErr || null, stErr: window.__csStErr || null, err: window.__csErr || null
  };
};

/* ============================================================
   WebAudio — 자동차 주행 험 (Sound.master 경유 → 음소거 존중)
   ============================================================ */
function csAudioInit(){
  try {
    if (!Sound.ready) Sound.init();
    if (!Sound.ready || !Sound.ctx) return;
    if (CS.aHum) return;
    const c = Sound.ctx;
    const g = c.createGain(); g.gain.value = 0; g.connect(Sound.master);
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 300; f.Q.value = 0.7; f.connect(g);
    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 58;
    const og = c.createGain(); og.gain.value = 0.5; o.connect(og); og.connect(f); o.start();
    const ns = c.createBufferSource(); ns.buffer = Sound.noise; ns.loop = true;
    const nf = c.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 360; nf.Q.value = 0.8;
    const ng = c.createGain(); ng.gain.value = 0.65; ns.connect(nf); nf.connect(ng); ng.connect(g); ns.start();
    CS.aHum = { g, f, o };
  } catch(e){ window.__csAudErr = String(e); }
}
function csHumSet(level, speed){
  const h = CS.aHum; if (!h || !Sound.ctx) return;
  try {
    const t = Sound.ctx.currentTime;
    h.g.gain.setTargetAtTime(level, t, 0.12);
    h.o.frequency.setTargetAtTime(55 + (speed || 0) * 40, t, 0.15);
    h.f.frequency.setTargetAtTime(260 + (speed || 0) * 340, t, 0.15);
  } catch(e){}
}

/* ============================================================
   UI 바인딩
   ============================================================ */
CS.bindUI = function(){
  CS._fadeEl = $('cuFade'); CS._subEl = $('cuSubTxt'); CS._badgeEl = $('cuBadge'); CS._chapEl = $('cuChap');
  CS._endEl = $('cuEnd'); CS._nextEl = $('cuNext');
  const on = (id, fn) => { const el = $(id); if (el) el.addEventListener('click', fn); };
  on('btnCutscene', () => { try { Sound.init(); Sound.resume(); } catch(e){} CS.start(); });
  on('cuSkip', () => { CS.stop(); });
  on('cuNext', () => { CS.next(); });
  on('cuEndMenu', () => { CS.stop(); });
  on('cuEndGo', () => {
    CS.stop();
    const b = $('btnStart');
    if (b && !b.disabled){ try { b.click(); } catch(e){} }
    else { setScreen('routes'); }
  });
};
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', CS.bindUI);
else CS.bindUI();
