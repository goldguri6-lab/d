/* ============================================================
   MODELS — 얼굴 없는 3D 사람 · 3D 자동차 · 3D 열차 · 3D 운전실 · 타이틀 쇼케이스
   (모두 순수 지오메트리 + PBR + 절차적 텍스처)
   ============================================================ */
'use strict';

function coloredGeo(geo, color){
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  const n = g.attributes.position.count; const c = new THREE.Color(color); const arr = new Float32Array(n*3);
  for (let i=0;i<n;i++){ arr[i*3]=c.r; arr[i*3+1]=c.g; arr[i*3+2]=c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(arr,3));
  return g;
}

/* ============================================================
   얼굴 없는 3D 사람 (승객 · 보행자)
   ============================================================ */
const SKINS  = [0xe9c5a4, 0xd9ad86, 0xf0d3b6, 0xcbd0d6, 0xe2b996, 0xd4c3b4];
const JACKETS = [0x2f4a6b, 0xb5483a, 0xd8a23c, 0x3f7d5a, 0x6b4a8a, 0xd9d9d9, 0x2b2b33, 0x4a8fc4, 0xc46a8a, 0x8a6a4a, 0x2e6f77, 0xe07a3a];
const PANTS  = [0x2a3140, 0x3a3f48, 0x4a4038, 0x1f2733, 0x565b63, 0x3d4a5c];
const HAIRS  = [0x22252a, 0x3a2c22, 0x4a3b2e, 0x1b1d22, 0x6a5a4a, 0x2c2620];
const CAPS   = [0xc0392b, 0x1f4fa8, 0x2b2b33, 0x2f7d4a, 0xe0e0e0, 0xd8a23c];

const _limbCache = {};
function limbGeo(part, color){
  const key = part + '_' + color;
  if (_limbCache[key]) return _limbCache[key];
  let g;
  if (part === 'leg'){
    const a = new THREE.BoxGeometry(0.145, 0.78, 0.18); a.translate(0, -0.39, 0);
    const b = new THREE.BoxGeometry(0.155, 0.09, 0.27); b.translate(0, -0.78, 0.045);
    const mg = new Merger(); mg.add(a, 'x', color); mg.add(b, 'x', 0x1c1e22);
    g = mergedBucketGeo(mg, 'x'); a.dispose(); b.dispose();
  } else {
    const a = new THREE.BoxGeometry(0.115, 0.56, 0.135); a.translate(0, -0.28, 0);
    g = coloredGeo(a, color); a.dispose();
  }
  _limbCache[key] = g;
  return g;
}
function mergedBucketGeo(merger, bucketKey){
  const arr = merger.b[bucketKey]; let total = 0;
  for (const g of arr) total += g.attributes.position.count;
  const pos = new Float32Array(total*3), nor = new Float32Array(total*3), col = new Float32Array(total*3);
  let o = 0;
  for (const g of arr){
    const n = g.attributes.position.count;
    pos.set(g.attributes.position.array, o*3);
    if (g.attributes.normal) nor.set(g.attributes.normal.array, o*3);
    if (g.attributes.color) col.set(g.attributes.color.array, o*3); else col.fill(1, o*3, (o+n)*3);
    o += n; g.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos,3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor,3));
  geo.setAttribute('color', new THREE.BufferAttribute(col,3));
  geo.computeBoundingSphere();
  return geo;
}

let _personSeed = 1;
function buildPerson(seedIn){
  const rnd = (() => { let s = (seedIn || (_personSeed++ * 7919)) % 2147483647; if (s <= 0) s += 2147483646; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; })();
  const pick = a => a[(rnd() * a.length) | 0];
  const skin = pick(SKINS), jacket = pick(JACKETS), pants = pick(PANTS), hair = pick(HAIRS);
  const scale = 0.9 + rnd() * 0.16;
  const hasCap = rnd() < 0.3, hasBag = rnd() < 0.32;

  const group = new THREE.Group();
  const body = new THREE.Group(); // bobs slightly when walking
  group.add(body);

  const mg = new Merger();
  // torso (jacket) + shoulders
  mg.box('matte', jacket, 0.5, 0.62, 0.3, 0, 1.22, 0);
  mg.box('matte', jacket, 0.56, 0.14, 0.32, 0, 1.47, 0);
  // neck (skin)
  mg.box('matte', skin, 0.14, 0.12, 0.14, 0, 1.58, 0);
  // smooth featureless head — NO eyes/nose/mouth
  mg.add(G_SPH, 'matte', skin, new THREE.Matrix4().compose(new THREE.Vector3(0, 1.72, 0), new THREE.Quaternion(), new THREE.Vector3(0.165, 0.185, 0.165)));
  // hair / cap
  if (hasCap){
    mg.add(G_CYL, 'matte', pick(CAPS), new THREE.Matrix4().compose(new THREE.Vector3(0, 1.855, 0), new THREE.Quaternion(), new THREE.Vector3(0.175, 0.09, 0.175)));
    mg.box('matte', pick(CAPS), 0.24, 0.025, 0.16, 0, 1.83, 0.2);
  } else {
    mg.add(G_SPH, 'matte', hair, new THREE.Matrix4().compose(new THREE.Vector3(0, 1.765, -0.018), new THREE.Quaternion(), new THREE.Vector3(0.174, 0.135, 0.174)));
  }
  // backpack / shoulder bag
  if (hasBag){
    mg.box('matte', pick([0x1f2733, 0x5a3b2a, 0x3a4a5a, 0x7a2e2e]), 0.36, 0.42, 0.17, 0, 1.26, -0.235);
    mg.box('matte', 0x15181c, 0.38, 0.05, 0.19, 0, 1.44, -0.235);
  }
  const bodyMesh = mg.build(body);

  const legL = new THREE.Mesh(limbGeo('leg', pants), BUCKET_MATS.matte);
  const legR = new THREE.Mesh(limbGeo('leg', pants), BUCKET_MATS.matte);
  legL.position.set(0.12, 0.87, 0); legR.position.set(-0.12, 0.87, 0);
  const armL = new THREE.Mesh(limbGeo('arm', jacket), BUCKET_MATS.matte);
  const armR = new THREE.Mesh(limbGeo('arm', jacket), BUCKET_MATS.matte);
  armL.position.set(0.325, 1.48, 0); armR.position.set(-0.325, 1.48, 0);
  group.add(legL, legR, armL, armR);

  // 접지 그림자
  const sh = new THREE.Mesh(G_PLANE, TEX.shadowMat || new THREE.MeshBasicMaterial({ transparent:true, opacity:0.4, color:0x000000, depthWrite:false }));
  sh.rotation.x = -Math.PI / 2; sh.scale.set(0.72, 0.5, 1); sh.position.y = 0.025; sh.renderOrder = 2;
  group.add(sh);

  group.scale.setScalar(scale);
  group.userData = { legL, legR, armL, armR, body, phase: rnd() * 6.28, seed: rnd() * 6.28, moving: false, speed: 1 };
  group.traverse(o => { if (o.isMesh && renderer && renderer.shadowMap.enabled && o !== sh){ o.castShadow = true; } });
  return group;
}
function animatePerson(p, dt, moving, speed){
  const u = p.userData;
  if (moving){ u.phase += dt * (4.6 + (speed || 1.3) * 1.9); }
  const amp = moving ? clamp((speed || 1.3) / 2.2, 0.45, 1.0) * 0.68 : 0.02;
  const sw = Math.sin(u.phase) * amp;
  u.legL.rotation.x = sw; u.legR.rotation.x = -sw;
  u.armL.rotation.x = -sw * 0.82; u.armR.rotation.x = sw * 0.82;
  u.body.position.y = moving ? Math.abs(Math.sin(u.phase)) * 0.045 : 0;
  u.moving = moving;
}

/* ============================================================
   3D 자동차 (승용차 · 택시 · 부산 버스)
   ============================================================ */
function buildCarModel(type, color){
  const g = new THREE.Group();
  const m = new Merger();
  const dark = 0x1b1d21, glass = 0x16242f;
  if (type === 'bus'){
    const body = color || 0x2f7fd6;
    m.box('gloss', body, 2.5, 2.55, 10.6, 0, 1.85, 0);
    m.box('gloss', 0xf1f3f5, 2.52, 0.55, 10.62, 0, 1.12, 0);           // white band
    m.box('gloss', body, 2.52, 0.28, 10.62, 0, 2.95, 0);                // roof trim
    m.box('gloss', glass, 2.54, 0.85, 9.0, 0, 2.32, -0.2);              // side windows
    m.box('gloss', glass, 2.25, 1.0, 0.08, 0, 2.3, 5.31);               // front window
    m.box('gloss', glass, 2.25, 0.8, 0.08, 0, 2.35, -5.3);              // rear window
    m.box('matte', dark, 2.56, 0.32, 10.64, 0, 0.62, 0);                // skirt
    m.box('emit', 0xffb32a, 1.35, 0.24, 0.06, 0, 3.0, 5.33);            // front route LED
    m.box('emit', 0xfff4cc, 0.34, 0.16, 0.06, 0.85, 0.95, 5.33);
    m.box('emit', 0xfff4cc, 0.34, 0.16, 0.06, -0.85, 0.95, 5.33);
    m.box('emit', 0xff2a22, 0.34, 0.2, 0.06, 0.9, 1.25, -5.32);
    m.box('emit', 0xff2a22, 0.34, 0.2, 0.06, -0.9, 1.25, -5.32);
    for (const z of [3.4, -3.2]) for (const x of [-1.08, 1.08]){
      const wg = new THREE.CylinderGeometry(0.5, 0.5, 0.28, 12); wg.rotateZ(Math.PI/2);
      m.add(wg, 'matte', 0x111214, new THREE.Matrix4().compose(new THREE.Vector3(x, 0.5, z), new THREE.Quaternion(), new THREE.Vector3(1,1,1))); wg.dispose();
    }
    m.box('matte', 0x9aa2a8, 1.8, 0.22, 3.2, 0, 3.2, -1.5);            // roof AC
    m.build(g);
    g.userData = { halfLen: 5.4, type };
    return g;
  }
  // sedan / taxi
  const body = color || 0xdfe3e6;
  m.box('gloss', body, 1.82, 0.56, 4.35, 0, 0.63, 0);
  m.box('gloss', body, 1.66, 0.14, 2.25, 0, 1.36, -0.18);             // roof
  m.box('gloss', glass, 1.6, 0.5, 2.12, 0, 1.1, -0.18);               // window band
  m.box('gloss', glass, 1.55, 0.42, 0.06, 0, 1.1, 0.98);              // windshield
  m.box('gloss', glass, 1.55, 0.4, 0.06, 0, 1.1, -1.32);              // rear glass
  m.box('matte', dark, 1.86, 0.2, 4.42, 0, 0.34, 0);                  // lower skirt/bumper
  m.box('matte', dark, 1.78, 0.08, 4.3, 0, 0.92, 0);                  // belt trim
  m.box('emit', 0xfff4cc, 0.38, 0.15, 0.06, 0.6, 0.68, 2.17);
  m.box('emit', 0xfff4cc, 0.38, 0.15, 0.06, -0.6, 0.68, 2.17);
  m.box('emit', 0xff2a22, 0.4, 0.14, 0.06, 0.6, 0.72, -2.17);
  m.box('emit', 0xff2a22, 0.4, 0.14, 0.06, -0.6, 0.72, -2.17);
  for (const z of [1.38, -1.36]) for (const x of [-0.86, 0.86]){
    const wg = new THREE.CylinderGeometry(0.33, 0.33, 0.22, 12); wg.rotateZ(Math.PI/2);
    m.add(wg, 'matte', 0x121315, new THREE.Matrix4().compose(new THREE.Vector3(x, 0.33, z), new THREE.Quaternion(), new THREE.Vector3(1,1,1))); wg.dispose();
  }
  let halfLen = 2.2;
  if (type === 'taxi'){
    m.box('emit', 0xfff0a0, 0.52, 0.17, 0.24, 0, 1.6, -0.15);         // roof sign
    m.box('matte', 0x1c1c1c, 1.84, 0.2, 1.4, 0, 0.66, -0.2);          // taxi stripe band
    halfLen = 2.2;
  }
  m.build(g);
  g.userData = { halfLen, type };
  return g;
}

/* ============================================================
   3D 열차 모델 (4량 편성 · v2.1 디테일 업그레이드)
   - 곡면 지붕/에어컨 루버/HVAC 팬 그릴/안테나/고압 애자/싱글암 팬터그래프
   - 스테인리스 코러게이션/패널 이음매/차호판/창틀 몰딩/반투명 유리+객실
   - 문 포켓/고무 패킹/손잡이/발판/자바라 연결부/대차(플랜지·스프링·저널박스)
   - 언더프레임 장비 상자/연결기·공기호스/배장기/와이퍼/그래브 레일
   ============================================================ */
const TRAIN_STYLE = {
  t2000:    { body:0xc7ccd1, rib:0xa9b0b6, stripe1:0x9fe04c, stripe2:0x1f9a4a, glass:0x16232e, seat:0x2f6a9a, roof:0xa7adb2, doorBody:'#c7ccd1', doorGlass:'#16232e', ledColor:'#ffb32a', kind:'metro', num:'2917' },
  vexpress: { body:0xe9edf1, rib:0xc3c9ce, stripe1:0x2fe0b8, stripe2:0x0e8f77, glass:0x12242c, seat:0x1f7a6a, roof:0xb4bcc2, doorBody:'#e9edf1', doorGlass:'#12242c', ledColor:'#4dffd2', kind:'metro', num:'2900' },
  brakepro: { body:0xdde2e8, rib:0xb9c0c6, stripe1:0x4d8dff, stripe2:0x1b3f7a, glass:0x14202e, seat:0x2f4a8a, roof:0xaeb6bd, doorBody:'#dde2e8', doorGlass:'#14202e', ledColor:'#7ab8ff', kind:'metro', num:'B2' },
  hyper:    { body:0xececef, rib:0xc6c6ca, stripe1:0xf0be3a, stripe2:0x2a2a30, glass:0x18222a, seat:0x8a6a2a, roof:0xb8b8bc, doorBody:'#ececef', doorGlass:'#18222a', ledColor:'#ffd45c', kind:'metro', num:'H2' },
  mug:      { body:0xe4e8ec, rib:0xbcc3c8, stripe1:0x1f4fa8, stripe2:0xd7352e, glass:0x16232e, seat:0x3a6b52, roof:0xb7bcc0, doorBody:'#e4e8ec', doorGlass:'#16232e', ledColor:'#ffd76a', kind:'mug', num:'1201' },
  ktx:      { body:0xf2f5f8, rib:0xd5d9dd, stripe1:0x2c6fc0, stripe2:0x16305e, glass:0x102030, seat:0x3d4f6b, roof:0xc3c9ce, doorBody:'#f2f5f8', doorGlass:'#122030', ledColor:'#7fd0ff', kind:'ktx', num:'1001' }
};

const TRAIN_CAR_LEN = 18.0, TRAIN_CAR_BODY = 17.6;

function buildTrainModel(kindKey, opts){
  opts = opts || {};
  const st = TRAIN_STYLE[kindKey] || TRAIN_STYLE.t2000;
  const nCars = opts.cars || 4;
  const dest = opts.dest || (st.kind === 'mug' ? '동대구' : st.kind === 'ktx' ? '부산' : '해운대');
  const group = new THREE.Group();
  const frontDetails = new THREE.Group();
  const doors = [];
  const isKtx = st.kind === 'ktx', isMug = st.kind === 'mug';
  const stripeHex1 = '#' + new THREE.Color(st.stripe1).getHexString();
  const stripeHex2 = '#' + new THREE.Color(st.stripe2).getHexString();
  const doorMat = new THREE.MeshPhongMaterial({ map: makeDoorLeafTexture(st.doorBody, stripeHex1, stripeHex2, st.doorGlass), shininess: 70, specular: 0x9fb0c0, color: 0xffffff });
  const doorGeo = new THREE.BoxGeometry(0.05, 2.0, 0.74);
  const glassMat = new THREE.MeshPhongMaterial({ color: st.glass, transparent: true, opacity: 0.58, shininess: 140, specular: 0xaecbdd, depthWrite: false });
  const hvacMat = new THREE.MeshLambertMaterial({ map: hvacTexture() });
  const numMat = new THREE.MeshLambertMaterial({ map: trainNumberTexture(st.num || '2917') });
  const ledTex = makeLedTexture(dest, st.ledColor);
  const ledMat = new THREE.MeshBasicMaterial({ map: ledTex, toneMapped: false });
  const frontLedTex = makeLedTexture(st.kind === 'ktx' ? 'KTX ' + dest : dest, st.ledColor);
  const frontLedMat = new THREE.MeshBasicMaterial({ map: frontLedTex, toneMapped: false });
  const glowMat = new THREE.MeshBasicMaterial({ map: TEX.glow, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, color:0xfff3c8, opacity:0.95 });
  const mats = { glass: glassMat };

  const L = TRAIN_CAR_BODY / 2; // 8.8
  const W = 1.38, doorZ = 4.5, doorHalf = 0.76, doorTop = 3.08, floorY = 1.06, topY = 4.15;
  const roofTop = isKtx ? 4.36 : 4.40;   // 평평한 루프 크라운 높이
  const winW = isKtx ? 1.9 : (isMug ? 1.22 : 1.72);
  const winZs = isKtx ? [-2.6, 0, 2.6] : (isMug ? [-3.0, -1.5, 0, 1.5, 3.0] : [-2.4, 0, 2.4]);

  // 작은 원기둥을 병합 지오메트리로 추가하는 헬퍼 (병합 후 임시 지오메트리는 즉시 dispose)
  function addCylTo(m, bucket, color, r, h, seg, x, y, z, rx, ry, rz){
    const g = new THREE.CylinderGeometry(1, 1, 1, seg);
    _me.set(rx || 0, ry || 0, rz || 0); _mq.setFromEuler(_me); _mv.set(x, y, z); _ms.set(r, h, r);
    _mm.compose(_mv, _mq, _ms);
    m.add(g, bucket, color, _mm);
    g.dispose();
  }

  for (let ci = 0; ci < nCars; ci++){
    const car = new THREE.Group();
    car.position.z = -(ci + 0.5) * TRAIN_CAR_LEN;
    group.add(car);
    const m = new Merger();
    const isFront = ci === 0, isRear = ci === nCars - 1;

    // ---------- 측면 벽 (문 개구부 제외) ----------
    for (const s of [-1, 1]){
      const wx = s * (W - 0.04);
      m.box('metal', st.body, 0.08, topY - floorY, 7.48, wx, (topY + floorY) / 2, 0);          // 문 사이
      m.box('metal', st.body, 0.08, topY - floorY, 3.54, wx, (topY + floorY) / 2, -7.03);      // 뒤쪽 끝
      m.box('metal', st.body, 0.08, topY - floorY, 3.54, wx, (topY + floorY) / 2, 7.03);       // 앞쪽 끝
      m.box('metal', st.body, 0.08, topY - doorTop, 1.52, wx, (topY + doorTop) / 2, -doorZ);   // 문 위
      m.box('metal', st.body, 0.08, topY - doorTop, 1.52, wx, (topY + doorTop) / 2, doorZ);
      // 문틀 · 도어 포켓 · 표시등 · 발판 스텝
      for (const dz of [-doorZ, doorZ]){
        m.box('metal', st.body, 0.1, 2.5, 0.14, s * (W - 0.035), 2.04, dz - doorHalf - 0.11);   // 도어 포켓 기둥
        m.box('metal', st.body, 0.1, 2.5, 0.14, s * (W - 0.035), 2.04, dz + doorHalf + 0.11);
        m.box('matte', 0x23282d, 0.1, 2.06, 0.07, s * (W - 0.01), 2.07, dz - doorHalf);         // 문틀
        m.box('matte', 0x23282d, 0.1, 2.06, 0.07, s * (W - 0.01), 2.07, dz + doorHalf);
        m.box('matte', 0x23282d, 0.1, 0.08, 1.52, s * (W - 0.01), doorTop, dz);
        m.box('emit', 0x53e07a, 0.05, 0.06, 0.28, s * (W - 0.005), 3.17, dz);                  // 도어 표시등
        m.box('matte', 0x1d2226, 0.022, 2.12, 1.5, s * (W + 0.012), 2.07, dz + 1.04);           // 도어 슬라이드 포켓 홈
        m.box('matte', 0x1d2226, 0.022, 2.12, 1.5, s * (W + 0.012), 2.07, dz - 1.04);
        m.box('metal', 0x929aa0, 0.26, 0.055, 1.42, s * (W + 0.09), 0.99, dz);                  // 발판 스텝
        m.box('matte', 0x181c1f, 0.2, 0.03, 1.36, s * (W + 0.02), 1.05, dz);
      }
      // 측면 창문 (알루미늄 프레임/고무 몰딩 + 반투명 유리)
      const gx = s * (W + 0.015);
      const addWin = (wz, ww) => {
        m.box('glass', 0xffffff, 0.035, 0.86, ww, gx, 2.6, wz);
        m.box('matte', 0x1b2125, 0.05, 0.08, ww + 0.18, gx, 2.13, wz);
        m.box('matte', 0x1b2125, 0.05, 0.08, ww + 0.18, gx, 3.07, wz);
        m.box('matte', 0x1b2125, 0.052, 1.02, 0.08, gx, 2.6, wz - ww / 2 - 0.05);
        m.box('matte', 0x1b2125, 0.052, 1.02, 0.08, gx, 2.6, wz + ww / 2 + 0.05);
        m.box('metal', 0xc6ccd1, 0.058, 0.035, ww + 0.16, gx, 2.075, wz);                       // 알루미늄 창턱
      };
      for (const wz of winZs) addWin(wz, winW);
      addWin(-6.95, isKtx ? 1.5 : 1.72);
      addWin(isFront && ci === 0 ? 7.5 : 6.95, isKtx ? 1.5 : 1.72);
      // 2줄 띠 (리버리)
      const sx = s * (W + 0.022);
      for (const seg of [[-8.8, -5.26], [-3.74, 3.74], [5.26, 8.8]]){
        const len = seg[1] - seg[0], cz = (seg[1] + seg[0]) / 2;
        m.box('metal', st.stripe1, 0.045, 0.14, len, sx, 1.62, cz);
        m.box('metal', st.stripe2, 0.045, 0.18, len, sx, 1.84, cz);
      }
      // 스테인리스 코러게이션(가로 주름) — KTX는 매끈한 유선형이라 생략
      if (!isKtx){
        const rx2 = s * (W + 0.030);
        for (const seg of [[-8.8, -5.26], [-3.74, 3.74], [5.26, 8.8]]){
          const len = seg[1] - seg[0], cz = (seg[1] + seg[0]) / 2;
          for (const ry of [1.16, 1.33, 1.48, 3.15, 3.33, 3.51, 3.71, 3.91, 4.07]){
            m.box('metal', st.rib, 0.024, 0.022, len, rx2, ry, cz);
          }
        }
      }
      // 패널 이음매
      const sx3 = s * (W + 0.012);
      for (const szz of [-5.9, -3.68, 3.68, 5.9]){
        m.box('matte', 0x868d93, 0.022, topY - floorY - 0.12, 0.028, sx3, (topY + floorY) / 2, szz);
      }
      // 실내 내장 라이닝(어두운 객실 배경 — 유리 너머 깊이감)
      m.box('matte', 0x3d454c, 0.03, topY - floorY - 0.02, 17.2, s * (W - 0.095), (topY + floorY) / 2, 0);
      // 하부 스커트
      m.box('metal', 0x80878d, 0.1, 0.3, 17.2, s * (W - 0.18), 0.78, 0);
    }

    // ---------- 바닥 · 곡면 지붕 · 내부 ----------
    m.box('matte', 0x8f979c, 2.5, 0.07, 17.2, 0, 1.05, 0);                     // 바닥
    m.box('matte', 0x2c3237, 2.5, 0.12, 17.3, 0, 0.9, 0);                     // 하부 프레임
    // 곡면 지붕 숄더 (낮은 타원 기둥)
    {
      const roofG = new THREE.CylinderGeometry(1, 1, 1, 16, 1, false);
      roofG.rotateX(Math.PI / 2);
      _me.set(0, 0, 0); _mq.setFromEuler(_me); _mv.set(0, 4.16, 0); _ms.set(1.31, isKtx ? 0.15 : 0.22, 17.55);
      _mm.compose(_mv, _mq, _ms);
      m.add(roofG, 'metal', st.roof, _mm);
      roofG.dispose();
    }
    m.box('metal', st.roof, 2.02, 0.08, 17.56, 0, roofTop, 0);                // 루프 크라운 패널
    for (const rx of [-0.55, 0.55]) m.box('metal', st.rib, 0.05, 0.025, 17.5, rx, roofTop + 0.05, 0);
    // HVAC 에어컨 유닛 2기 (본체 + 측면 루버 + 상면 팬 그릴 텍스처)
    for (const hz of [3.2, -3.2]){
      m.box('metal', 0x8e959a, 1.5, 0.26, 3.0, 0, roofTop + 0.16, hz);
      m.box('matte', 0x666d72, 1.58, 0.07, 3.08, 0, roofTop + 0.035, hz);
      for (const sy of [-1, 1]){
        for (let k = 0; k < 3; k++) m.box('matte', 0x5d6469, 0.03, 0.035, 2.86, sy * 0.765, roofTop + 0.09 + k * 0.075, hz);
      }
      const top = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 2.9), hvacMat);
      top.rotation.x = -Math.PI / 2; top.position.set(0, roofTop + 0.295, hz); top.userData.disposable = true; car.add(top);
    }
    // 통신 안테나
    m.cyl('matte', 0x7f868c, 0.09, 0.09, 0.14, 8, -0.8, roofTop + 0.07, -7.3);
    m.cyl('metal', 0x9aa1a6, 0.022, 0.022, 0.95, 6, -0.8, roofTop + 0.6, -7.3);
    m.sph('matte', 0x30363b, 0.05, -0.8, roofTop + 1.1, -7.3);
    // 고압 애자 · 싱글암 팬터그래프 (2번째 칸)
    if (ci === 1){
      for (const ix of [-0.45, 0.45]){
        m.box('matte', 0x4a4038, 0.24, 0.06, 0.24, ix, roofTop + 0.03, 5.0);
        for (let k = 0; k < 4; k++) m.cyl('matte', 0x7a5642, 0.105 - k * 0.006, 0.105, 0.045, 8, ix, roofTop + 0.11 + k * 0.07, 5.0);
        m.cyl('metal', 0x9aa1a6, 0.028, 0.028, 0.16, 6, ix, roofTop + 0.38, 5.0);
      }
      m.box('matte', 0x33383c, 1.15, 0.08, 1.05, 0, roofTop + 0.07, 1.8);
      m.box('matte', 0x282d31, 0.56, 0.1, 0.42, 0, roofTop + 0.13, 1.35);
      for (const ax of [-0.17, 0.17]){
        m.strut('metal', 0x5a6167, ax, roofTop + 0.16, 1.2, ax, roofTop + 0.86, 2.75, 0.055, 0.065);
        m.strut('metal', 0x5a6167, ax, roofTop + 0.86, 2.75, ax * 0.5, 5.84, 1.5, 0.04, 0.05);
      }
      m.strut('metal', 0x5a6167, 0, roofTop + 0.16, 1.2, 0, roofTop + 0.55, 0.6, 0.04, 0.04);
      m.box('metal', 0x6a7177, 1.42, 0.045, 0.10, 0, 5.86, 1.5);
      m.box('matte', 0x1b1e21, 1.34, 0.03, 0.075, 0, 5.905, 1.43);
      m.box('matte', 0x1b1e21, 1.34, 0.03, 0.075, 0, 5.905, 1.57);
    }
    // 내부: 좌석 · 손잡이 · 스트랩 · 천장등 (반투명 유리 너머로 보이는 객실 실루엣)
    for (const s of [-1, 1]){
      m.box('matte', st.seat, 0.5, 0.16, 5.6, s * 1.04, 1.42, 0);
      m.box('matte', st.seat, 0.12, 0.42, 5.6, s * 1.28, 1.62, 0);
      m.box('matte', st.seat, 0.5, 0.16, 2.4, s * 1.04, 1.42, -7.1);
      m.box('matte', st.seat, 0.5, 0.16, 2.0, s * 1.04, 1.42, 7.1);
      for (const pz of [-3.68, -5.3, 3.68, 5.3]){
        m.cyl('metal', 0xb9c0c5, 0.03, 0.03, 1.95, 8, s * 0.62, 2.05, pz);
      }
      m.box('metal', 0xc3c9ce, 0.045, 0.045, 7.0, s * 0.95, 2.92, 0);
      for (let sz = -3.2; sz <= 3.21; sz += 0.8){
        m.box('matte', 0x1e2327, 0.02, 0.2, 0.02, s * 0.95, 2.80, sz);
        m.box('matte', 0xe6eaec, 0.035, 0.14, 0.12, s * 0.95, 2.64, sz);
      }
    }
    m.box('emit', 0xfff8de, 0.24, 0.04, 14.6, 0, 3.93, 0);

    // ---------- 대차 · 바퀴 (2축 보기 · 플랜지 · 코일 스프링 · 저널박스) ----------
    for (const bz of [6.1, -6.1]){
      m.box('matte', 0x24282c, 2.0, 0.36, 2.7, 0, 0.62, bz);
      m.box('matte', 0x2f3438, 1.9, 0.2, 0.5, 0, 0.8, bz + 0.9);
      m.box('matte', 0x2f3438, 1.9, 0.2, 0.5, 0, 0.8, bz - 0.9);
      for (const wx of [-0.92, 0.92]){
        m.box('metal', 0x2c3136, 0.14, 0.26, 2.62, wx + Math.sign(wx) * 0.1, 0.5, bz);
        for (const dz of [bz + 0.85, bz - 0.85]){
          const wg = new THREE.CylinderGeometry(0.42, 0.42, 0.14, 16); wg.rotateZ(Math.PI / 2);
          m.add(wg, 'metal', 0x40474c, new THREE.Matrix4().compose(new THREE.Vector3(wx, 0.42, dz), new THREE.Quaternion(), new THREE.Vector3(1, 1, 1)));
          wg.dispose();
          const fg = new THREE.CylinderGeometry(0.475, 0.475, 0.035, 16); fg.rotateZ(Math.PI / 2);
          m.add(fg, 'metal', 0x33393e, new THREE.Matrix4().compose(new THREE.Vector3(wx - Math.sign(wx) * 0.075, 0.42, dz), new THREE.Quaternion(), new THREE.Vector3(1, 1, 1)));
          fg.dispose();
          m.box('matte', 0x33383d, 0.2, 0.22, 0.24, Math.sign(wx) * 1.06, 0.44, dz);
        }
      }
      for (const sx of [-0.74, 0.74]) for (const sz of [bz - 1.05, bz + 1.05]){
        for (let k = 0; k < 3; k++) m.cyl('metal', 0x5e666c, 0.075, 0.075, 0.035, 8, sx, 0.66 + k * 0.055, sz);
      }
      addCylTo(m, 'metal', 0x4a5157, 0.11, 0.72, 10, 0.45, 0.5, bz + 0.2, Math.PI / 2, 0, 0);
    }
    // ---------- 언더프레임 장비 상자 (차체 하부) ----------
    m.box('matte', 0x2a2f33, 2.0, 0.42, 2.2, 0, 0.62, -1.9);
    m.box('matte', 0x2e3438, 2.0, 0.42, 2.2, 0, 0.62, 1.9);
    for (const ux of [-1.02, 1.02]){
      for (let k = 0; k < 5; k++) m.box('metal', 0x454c52, 0.03, 0.34, 0.1, ux, 0.62, -2.9 + k * 0.5);
      for (let k = 0; k < 5; k++) m.box('metal', 0x454c52, 0.03, 0.34, 0.1, ux, 0.62, 0.9 + k * 0.5);
    }
    m.box('matte', 0x333a3f, 1.3, 0.36, 1.0, 0.3, 0.64, 4.35);
    m.box('matte', 0x333a3f, 1.1, 0.3, 0.7, -0.4, 0.67, -4.5);
    addCylTo(m, 'metal', 0x6a7278, 0.125, 1.3, 10, 0.55, 0.52, -4.2, Math.PI / 2, 0, 0);
    addCylTo(m, 'metal', 0x6a7278, 0.10, 0.9, 10, -0.5, 0.54, 4.45, Math.PI / 2, 0, 0);

    // ---------- 앞/뒤 끝 면 ----------
    if (isFront){
      m.box('metal', st.body, 0.28, 3.2, 0.14, -1.21, 2.55, L + 0.02);
      m.box('metal', st.body, 0.28, 3.2, 0.14,  1.21, 2.55, L + 0.02);
      m.box('metal', st.body, 2.14, 1.32, 0.14, 0, 1.61, L + 0.02);
      m.box('metal', st.body, 2.14, 0.94, 0.14, 0, 3.68, L + 0.02);
    }
    if (isRear){
      m.box('metal', st.body, 2.7, 3.2, 0.14, 0, 2.6, -L - 0.02);
    }

    // ---------- 도어 문짝 ----------
    for (const s of [-1, 1]) for (const dz of [-doorZ, doorZ]){
      for (const k of [-1, 1]){
        const leaf = new THREE.Mesh(doorGeo, doorMat);
        leaf.position.set(s * (W + 0.055), 2.07, dz + k * 0.37); leaf.userData.disposable = true;
        car.add(leaf);
        doors.push({ mesh: leaf, baseZ: dz + k * 0.37, dir: k, side: s });
      }
    }

    // 차호판 (양측면)
    for (const s of [-1, 1]){
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.25), numMat);
      plate.position.set(s * (W + 0.05), 3.5, 0.0);
      plate.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2; plate.userData.disposable = true;
      car.add(plate);
    }

    m.build(car, mats);
  }

  // ---------- 차량 간 연결부 (자바라 · 커플러) ----------
  {
    const gm = new Merger();
    for (let ci = 0; ci < nCars - 1; ci++){
      const bz = -(ci + 1) * TRAIN_CAR_LEN;
      for (let k = 0; k < 5; k++){
        gm.box('matte', k % 2 ? 0x1d2125 : 0x2c3135, 2.72, 3.12, 0.075, 0, 2.6, bz - 0.16 + k * 0.08);
      }
      gm.box('matte', 0x14181b, 2.74, 0.1, 0.44, 0, 4.19, bz);           // 상부 커버
      gm.box('matte', 0x1c2024, 0.42, 0.3, 0.62, 0, 0.86, bz);           // 차량 간 커플러
    }
    gm.build(group);
  }

  // ---------- 앞/뒤 끝면 디테일 (운전실 시점에서는 숨김) ----------
  const frontGrp = new THREE.Group(); frontGrp.position.z = -(0 + 0.5) * TRAIN_CAR_LEN;
  const rearGrp = new THREE.Group(); rearGrp.position.z = -(nCars - 0.5) * TRAIN_CAR_LEN;
  frontDetails.add(frontGrp); frontDetails.add(rearGrp);
  group.add(frontDetails);

  const fdF = new Merger();
  if (isKtx){
    // KTX-산천: 유선형 노즈 콘(차체 폭·높이에서 앞끝으로 급격히 가늘어짐) + 파란/회색 띠 + 경사 윈드스크린 + 노즈 램프
    const noseG = new THREE.CylinderGeometry(0.12, 1.10, 5.6, 18, 1);
    noseG.rotateX(Math.PI / 2);
    fdF.add(noseG, 'gloss', st.body, new THREE.Matrix4().compose(new THREE.Vector3(0, 2.35, L + 2.82), new THREE.Quaternion(), new THREE.Vector3(1.24, 1.05, 1)));
    noseG.dispose();
    const bandG = new THREE.CylinderGeometry(0.88, 1.10, 1.25, 18, 1, true);
    bandG.rotateX(Math.PI / 2);
    fdF.add(bandG, 'gloss', st.stripe1, new THREE.Matrix4().compose(new THREE.Vector3(0, 2.35, L + 0.75), new THREE.Quaternion(), new THREE.Vector3(1.26, 1.07, 1)));
    bandG.dispose();
    const bandG2 = new THREE.CylinderGeometry(0.73, 0.86, 0.75, 18, 1, true);
    bandG2.rotateX(Math.PI / 2);
    fdF.add(bandG2, 'gloss', 0x8f99a2, new THREE.Matrix4().compose(new THREE.Vector3(0, 2.35, L + 1.82), new THREE.Quaternion(), new THREE.Vector3(1.25, 1.06, 1)));
    bandG2.dispose();
    fdF.box('gloss', st.glass, 1.34, 0.08, 1.05, 0, 3.37, L + 1.05, -0.185, 0, 0);      // 경사 윈드스크린(노즈 표면에 살짝 얹힘)
    fdF.box('matte', 0x14181c, 1.42, 0.06, 1.12, 0, 3.335, L + 1.05, -0.185, 0, 0);   // 윈드스크린 몰딩
    fdF.box('matte', 0x2f353a, 0.5, 0.14, 1.3, 0, 1.08, L + 0.5, 0.2, 0, 0);          // 하부 커플러 커버
    for (const k of [-1, 1]){
      fdF.cyl('matte', 0x2a3035, 0.105, 0.105, 0.08, 10, k * 0.64, 1.56, L + 1.70, Math.PI / 2 - 0.16, 0, 0);
      fdF.cyl('emit', 0xfff3c6, 0.082, 0.082, 0.04, 10, k * 0.64, 1.555, L + 1.745, Math.PI / 2 - 0.16, 0, 0);
    }
    fdF.box('matte', 0x0f1316, 1.46, 0.42, 0.06, 0, 3.82, L + 0.1);
  } else {
    fdF.box('metal', st.stripe1, 2.6, 0.14, 0.05, 0, 1.62, L + 0.11);
    fdF.box('metal', st.stripe2, 2.6, 0.18, 0.05, 0, 1.84, L + 0.11);
    fdF.box('matte', 0x15191c, 2.34, 1.12, 0.05, 0, 2.74, L + 0.105);                 // 앞유리 베젤
    fdF.box('gloss', st.glass, 2.14, 0.94, 0.04, 0, 2.74, L + 0.13);                  // 앞유리
    fdF.box('metal', st.body, 2.5, 0.24, 0.34, 0, 3.86, L + 0.02, -0.45, 0, 0);      // 상부 경사 비스
    fdF.box('metal', st.body, 2.56, 0.26, 0.24, 0, 1.12, L + 0.09, 0.55, 0, 0);      // 하부 노즈 경사 패널
    fdF.box('matte', 0x0f1316, 1.46, 0.44, 0.06, 0, 3.46, L + 0.10);                 // LED 행선지 베젤
    // 원형 헤드라이트 하우징 2구 × 좌우
    for (const x of [-0.78, -1.04, 0.78, 1.04]){
      fdF.cyl('matte', 0x30363b, 0.115, 0.115, 0.07, 10, x, 1.80, L + 0.13, Math.PI / 2, 0, 0);
      fdF.cyl('emit', 0xfff3c6, 0.092, 0.092, 0.03, 10, x, 1.80, L + 0.165, Math.PI / 2, 0, 0);
    }
    for (const x of [-1.04, 1.04]) fdF.box('emit', 0xff7a2a, 0.09, 0.09, 0.05, x, 1.56, L + 0.13);  // 표지등
    // 와이퍼 2개 (암 + 블레이드)
    for (const k of [-1, 1]){
      fdF.box('matte', 0x111417, 0.045, 0.7, 0.03, k * 0.5, 2.44, L + 0.17, 0, 0, k * 0.52);
      fdF.box('matte', 0x1b1f22, 0.045, 0.16, 0.05, k * 0.72, 2.16, L + 0.175, 0, 0, k * 0.52);
    }
    // 그래브 레일(손잡이) 좌우
    for (const k of [-1, 1]){
      fdF.cyl('metal', 0xd0d5d8, 0.026, 0.026, 1.05, 8, k * 1.14, 2.55, L + 0.19);
      fdF.box('matte', 0x2a2f33, 0.24, 0.05, 0.06, k * 1.04, 3.06, L + 0.18);
      fdF.box('matte', 0x2a2f33, 0.24, 0.05, 0.06, k * 1.04, 2.04, L + 0.18);
    }
    // 스커트(배장기) + 범퍼 + 하단 경사판
    fdF.box('matte', 0x8b9298, 2.56, 0.5, 0.16, 0, 0.72, L + 0.09);
    fdF.box('metal', 0xb2b9bd, 2.62, 0.08, 0.2, 0, 0.97, L + 0.1);
    fdF.box('matte', 0x7f868c, 2.3, 0.09, 0.72, 0, 0.46, L + 0.28, 0.42, 0, 0);
    // 3D 연결기(커플러) + 너클 + 공기호스 2본
    fdF.box('matte', 0x2b3034, 0.26, 0.24, 0.55, 0, 0.63, L + 0.42);
    fdF.box('matte', 0x3a4045, 0.44, 0.3, 0.22, 0, 0.63, L + 0.78);
    fdF.cyl('metal', 0x6b7379, 0.075, 0.075, 0.34, 8, 0, 0.63, L + 0.8, 0, 0, Math.PI / 2);
    for (const k of [-1, 1]){
      fdF.strut('matte', 0x191c1f, k * 0.2, 0.9, L + 0.12, k * 0.34, 0.34, L + 0.52, 0.045, 0.045);
      fdF.box('metal', 0x8b9298, 0.08, 0.08, 0.08, k * 0.34, 0.33, L + 0.53);
    }
    // 측면 코너 베벨 패널
    for (const k of [-1, 1]) fdF.box('metal', st.body, 0.06, 3.2, 0.5, k * 1.3, 2.55, L - 0.22, 0, k * 0.42, 0);
  }
  fdF.build(frontGrp, mats);

  // LED 행선지 (발광 캔버스 텍스처)
  const led = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 0.3), frontLedMat);
  led.position.set(0, isKtx ? 3.82 : 3.46, L + (isKtx ? 0.14 : 0.135)); led.userData.disposable = true; frontGrp.add(led);
  // 작은 로고
  if (!isKtx){
    const logo = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.26), TEX.logoMat);
    logo.position.set(0, 2.06, L + 0.14); logo.userData.disposable = true; frontGrp.add(logo);
  }
  // 헤드라이트 글로우
  if (isKtx){
    for (const x of [-0.64, 0.64]){
      const gl = new THREE.Mesh(G_PLANE, glowMat); gl.scale.set(0.95, 0.95, 1); gl.position.set(x, 1.56, L + 1.82); frontGrp.add(gl);
    }
  } else {
    for (const x of [-0.89, 0.89]){
      const gl = new THREE.Mesh(G_PLANE, glowMat); gl.scale.set(1.15, 1.15, 1); gl.position.set(x, 1.8, L + 0.2); frontGrp.add(gl);
    }
  }

  // 뒷면 (후미등 하우징 + 뒷유리 + 스커트 + 커플러)
  const fdR = new Merger();
  fdR.box('matte', 0x14181b, 2.34, 1.04, 0.05, 0, 2.74, -L - 0.11);
  fdR.box('gloss', st.glass, 2.12, 0.86, 0.04, 0, 2.74, -L - 0.13);
  for (const x of [-0.86, 0.86]){
    fdR.cyl('matte', 0x30363b, 0.11, 0.11, 0.06, 10, x, 1.86, -L - 0.125, Math.PI / 2, 0, 0);
    fdR.cyl('emit', 0xff2a22, 0.085, 0.085, 0.03, 10, x, 1.86, -L - 0.155, Math.PI / 2, 0, 0);
  }
  fdR.box('metal', st.stripe1, 2.6, 0.14, 0.05, 0, 1.62, -L - 0.11);
  fdR.box('metal', st.stripe2, 2.6, 0.18, 0.05, 0, 1.84, -L - 0.11);
  fdR.box('matte', 0x8b9298, 2.56, 0.42, 0.16, 0, 0.75, -L - 0.06);
  fdR.box('matte', 0x2b3034, 0.26, 0.24, 0.5, 0, 0.63, -L - 0.34);
  fdR.box('matte', 0x3a4045, 0.42, 0.28, 0.2, 0, 0.63, -L - 0.66);
  for (const k of [-1, 1]) fdR.strut('matte', 0x191c1f, k * 0.2, 0.9, -L - 0.1, k * 0.3, 0.36, -L - 0.44, 0.045, 0.045);
  fdR.build(rearGrp, mats);

  // ---------- 측면 LED (각 칸 옆 창 위) ----------
  for (let ci = 0; ci < nCars; ci++){
    for (const s of [-1, 1]){
      const sideLed = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.2), ledMat);
      sideLed.position.set(s * (W + 0.03), 3.62, -(ci + 0.5) * TRAIN_CAR_LEN + (s > 0 ? 2.2 : -2.2));
      sideLed.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2; sideLed.userData.disposable = true;
      group.add(sideLed);
    }
  }

  // 접지 그림자
  const shMat = TEX.shadowMat || new THREE.MeshBasicMaterial({ transparent:true, opacity:0.5, color:0x000000, depthWrite:false });
  for (let ci = 0; ci < nCars; ci++){
    const sh = new THREE.Mesh(G_PLANE, shMat);
    sh.rotation.x = -Math.PI / 2; sh.scale.set(4.6, 20.5, 1); sh.position.set(0, 0.06, -(ci + 0.5) * TRAIN_CAR_LEN); sh.renderOrder = 1;
    group.add(sh);
  }

  return { group, frontDetails, doors, doorMat, length: nCars * TRAIN_CAR_LEN, kind: kindKey, nCars, textures: [ledTex, frontLedTex] };
}

/* ============================================================
   3D 운전실 내부 (1인칭 Cab View — 사진 0%)
   ============================================================ */
function buildCabInterior(dest, trainColorHex){
  const g = new THREE.Group();
  const m = new Merger();
  const dark = 0x24282c, panel = 0x363d43, light = 0xb9bfc4;
  // 계기판 콘솔 (카메라 앞 낮게 깔림 — 세로 화면에서도 보이도록 중앙 집중 배치)
  m.box('matte', panel, 2.56, 0.5, 0.95, 0, 1.78, -0.92, -0.18, 0, 0);       // 콘솔 본체
  m.box('matte', dark, 2.56, 0.12, 0.62, 0, 2.02, -0.68, -0.32, 0, 0);       // 상판 경사 패널
  m.box('matte', 0x565e65, 2.5, 0.05, 0.16, 0, 2.07, -0.5, -0.3, 0, 0);     // 대시보드 상단 트림
  m.box('matte', 0x1c2024, 2.56, 0.05, 0.2, 0, 2.075, -0.56, -0.32, 0, 0);  // 후드

  // 앞유리 프레임 (A필러 · 헤더 · 루프)
  for (const s of [-1, 1]){
    m.box('matte', light, 0.15, 1.3, 0.2, s * 1.14, 2.7, -0.36, 0, 0, s * 0.04);
    m.box('matte', panel, 0.06, 1.25, 0.1, s * 1.05, 2.7, -0.3);
    // 운전실 측면 내벽
    m.box('matte', 0x8f979d, 0.08, 2.3, 2.4, s * 1.28, 2.35, -1.6);
    m.box('matte', panel, 0.05, 0.55, 1.0, s * 1.24, 2.6, -1.1);            // 측면 패널
  }
  m.box('matte', light, 2.4, 0.22, 0.26, 0, 3.33, -0.36);                   // 헤더 (시야 상단에 보이게 낮춤)
  m.box('matte', panel, 2.5, 0.34, 0.26, 0, 2.15, -0.4);                    // 앞유리 아래 대시보드 카울
  m.box('matte', 0x1c2024, 2.46, 0.05, 0.3, 0, 2.33, -0.41);                // 카울 상단 트림
  m.box('matte', 0xaab1b6, 2.56, 0.1, 2.9, 0, 3.46, -1.7);                  // 루프
  m.box('matte', dark, 1.8, 0.05, 0.08, 0, 3.24, -0.44);                    // 선바이저

  // 마스콘 레버 슬롯
  m.box('matte', 0x15181b, 0.1, 0.03, 0.62, 0.30, 2.075, -0.72, -0.32, 0, 0);
  for (let i = 0; i < 10; i++){
    const t = i / 9;
    m.box('emit', 0x7b838a, 0.025, 0.015, 0.025, 0.36, 2.08 + t * 0.28, -0.46 - t * 0.56);
  }
  // 스위치 버튼들
  for (let i = 0; i < 5; i++) m.box('matte', i === 0 ? 0xc23a2c : (i === 1 ? 0xd8a23c : 0x4a5157), 0.05, 0.035, 0.05, -0.34 + i * 0.075, 2.095, -0.56, -0.32, 0, 0);
  // 도어 개폐 버튼 (녹색/황색)
  m.box('emit', 0x53e07a, 0.06, 0.03, 0.05, 0.14, 2.08, -0.62, -0.3, 0, 0);
  m.box('emit', 0xffc24d, 0.06, 0.03, 0.05, 0.21, 2.08, -0.62, -0.3, 0, 0);
  m.build(g);

  // 3D 모니터 (속도·신호·역명 — CanvasTexture, 중앙 대시보드)
  const monCv = document.createElement('canvas'); monCv.width = 512; monCv.height = 320;
  const monTex = new THREE.CanvasTexture(monCv); monTex.colorSpace = THREE.SRGBColorSpace;
  const monMat = new THREE.MeshBasicMaterial({ map: monTex, toneMapped: false });
  const monGrp = new THREE.Group();
  const monFrame = new THREE.Mesh(G_BOX, new THREE.MeshStandardMaterial({ color:0x14171a, roughness:0.5, metalness:0.4 }));
  monFrame.scale.set(0.25, 0.17, 0.045); monGrp.add(monFrame);
  const mon = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.14), monMat);
  mon.position.z = 0.025; monGrp.add(mon);
  monGrp.position.set(0.0, 2.33, -0.74); monGrp.rotation.set(-0.3, Math.PI, 0);
  g.add(monGrp);

  // 3D 아날로그 속도계 · 제동압 게이지 (원형 + 바늘)
  const gaugeCv = document.createElement('canvas'); gaugeCv.width = 128; gaugeCv.height = 128;
  const gaugeTex = new THREE.CanvasTexture(gaugeCv); gaugeTex.colorSpace = THREE.SRGBColorSpace;
  (function(g2, w, h){
    g2.fillStyle = '#0c1410'; g2.fillRect(0,0,w,h);
    g2.strokeStyle = '#7dff9a'; g2.lineWidth = 4; g2.beginPath(); g2.arc(64,64,56,0,6.283); g2.stroke();
    for (let i=0;i<11;i++){ const a = Math.PI*0.75 + i/10*Math.PI*1.5; g2.strokeStyle='#cfe9d7'; g2.lineWidth= (i%2===0)?5:2;
      g2.beginPath(); g2.moveTo(64+Math.cos(a)*46,64+Math.sin(a)*46); g2.lineTo(64+Math.cos(a)*54,64+Math.sin(a)*54); g2.stroke(); }
  })(gaugeCv.getContext('2d'), 128, 128);
  const gaugeMat = new THREE.MeshBasicMaterial({ map: gaugeTex, toneMapped:false });
  const needleMat = new THREE.MeshBasicMaterial({ color:0xff5a3c, toneMapped:false });
  const gauges = [];
  for (const gx of [-0.15, -0.085]){
    const dial = new THREE.Mesh(new THREE.CircleGeometry(0.045, 20), gaugeMat);
    dial.position.set(gx, 2.23, -0.76); dial.rotation.x = -0.3; dial.rotation.y = Math.PI; g.add(dial);
    const nd = new THREE.Mesh(G_BOX, needleMat); nd.scale.set(0.006, 0.038, 0.004);
    const piv = new THREE.Group(); piv.position.set(gx, 2.23, -0.752); piv.rotation.x = -0.3; nd.position.y = 0.016; piv.add(nd); g.add(piv);
    gauges.push(piv);
  }
  // 3D 마스콘 레버 (노치에 따라 움직임)
  const lever = new THREE.Group();
  const lvMat = new THREE.MeshStandardMaterial({ color:0x2a2f34, roughness:0.45, metalness:0.5 });
  const lvRod = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.24, 10), lvMat); lvRod.position.y = 0.12; lever.add(lvRod);
  const lvKnob = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), new THREE.MeshStandardMaterial({ color: trainColorHex || 0x3cb44a, roughness:0.3, metalness:0.2, emissive: trainColorHex || 0x3cb44a, emissiveIntensity:0.25 }));
  lvKnob.position.y = 0.25; lever.add(lvKnob);
  lever.position.set(0.175, 2.07, -0.62); lever.rotation.x = 0; g.add(lever);
  // 와이퍼 (앞유리 바깥쪽에 걸친 3D 암 — 운전실 시점에서 보임)
  const wiper = new THREE.Group();
  const wMat = new THREE.MeshStandardMaterial({ color:0x17191c, roughness:0.6, metalness:0.3 });
  const wArm = new THREE.Mesh(G_BOX, wMat); wArm.scale.set(0.03, 0.56, 0.025); wArm.position.y = 0.28; wiper.add(wArm);
  const wBlade = new THREE.Mesh(G_BOX, wMat); wBlade.scale.set(0.025, 0.44, 0.04); wBlade.position.set(0.018, 0.54, 0.015); wiper.add(wBlade);
  wiper.position.set(-0.3, 2.07, -0.3); wiper.rotation.z = 0.55; g.add(wiper);

  // 실내 조명 (운전실 은은한 초록 조명)
  const cabLight = new THREE.PointLight(0x9fe8b0, 1.6, 4.5, 1.6);
  cabLight.position.set(0, 3.1, -1.4); g.add(cabLight);

  return { group: g, monCv, monTex, gaugeCv, gaugeTex, needleMat, gauges, lever, wiper, dest };
}

/* ============================================================
   타이틀 쇼케이스 (3D 전시장 — 사진 배경 없음)
   ============================================================ */
let showTrainKey = null, showGroup = null;
function buildShowScene(){
  showScene = new THREE.Scene();
  showScene.background = new THREE.Color(0x07120d);
  showScene.fog = new THREE.FogExp2(0x07120d, 0.011);
  showCamera = new THREE.PerspectiveCamera(46, 0.5, 0.1, 400);
  const hemi = new THREE.HemisphereLight(0xdff5ea, 0x16261f, 1.15); showScene.add(hemi);
  const key = new THREE.SpotLight(0xffffff, 900, 120, 0.55, 0.5, 1.5); key.position.set(18, 26, 24); key.target.position.set(0, 2, 0); showScene.add(key); showScene.add(key.target);
  const rim = new THREE.SpotLight(0x51ff9a, 700, 120, 0.6, 0.6, 1.5); rim.position.set(-22, 14, -18); rim.target.position.set(0, 2, 0); showScene.add(rim); showScene.add(rim.target);
  const warm = new THREE.PointLight(0xffb54a, 40, 40, 1.8); warm.position.set(10, 5, 12); showScene.add(warm);
  showScene.environment = scene.environment;

  // 전시 무대: 짙은 메탈 원형 플랫폼 + 초록 링 + 레일
  const stageM = new THREE.MeshStandardMaterial({ color:0x18231d, roughness:0.32, metalness:0.7 });
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(19, 19.6, 0.5, 48), stageM); disc.position.y = -0.45; showScene.add(disc);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(14.2, 0.09, 8, 64), new THREE.MeshBasicMaterial({ color:0x4dff8e }));
  ring.rotation.x = Math.PI / 2; ring.position.y = -0.05; showScene.add(ring);
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(17.6, 0.05, 8, 64), new THREE.MeshBasicMaterial({ color:0x2a8f55 }));
  ring2.rotation.x = Math.PI / 2; ring2.position.y = -0.05; showScene.add(ring2);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(60, 40), new THREE.MeshStandardMaterial({ color:0x0b1512, roughness:0.5, metalness:0.4 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -0.72; showScene.add(floor);

  showGroup = new THREE.Group(); showScene.add(showGroup);

  // 뒤쪽 역명판 (해운대)
  const signMat = new THREE.MeshBasicMaterial({ map: makeSignTexture('해운대', 'Haeundae', 'metro'), toneMapped: false });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(15, 3.75), signMat);
  sign.position.set(0, 7.2, -44); showScene.add(sign);
  const signBack = new THREE.Mesh(G_BOX, new THREE.MeshStandardMaterial({ color:0x0d1a14, roughness:0.6, metalness:0.4 }));
  signBack.scale.set(15.6, 4.3, 0.3); signBack.position.set(0, 7.2, -44.25); showScene.add(signBack);
  // 레일 두 줄
  const railMat = new THREE.MeshStandardMaterial({ color:0x8a9298, roughness:0.3, metalness:0.85 });
  for (const x of [-0.72, 0.72]){ const r = new THREE.Mesh(G_BOX, railMat); r.scale.set(0.09, 0.12, 26); r.position.set(x, 0.06, 0); showScene.add(r); }
}
function refreshShowTrain(){
  if (!showScene || !showGroup) return;
  const key = (M.active || 't2000') + '|' + M.tier;
  if (showTrainKey === key) return;
  showTrainKey = key;
  while (showGroup.children.length) { const c = showGroup.children.pop(); c.traverse(o => { if (o.geometry && o.geometry !== G_BOX && o.geometry !== G_PLANE && o.geometry !== G_CYL && o.geometry !== G_SPH) o.geometry.dispose(); }); }
  const model = buildTrainModel(M.active || 't2000', { dest: '해운대', cars: 4 });
  model.group.position.set(0, 0, 36);       // 차량 중심이 원점 근처에 오도록
  showGroup.add(model.group);
  // 발광 헤드라이트 글로우 스프라이트(빌보드)
  showGroup.rotation.y = 0;
}
function renderShowcase(dt, t){
  if (!showScene) return;
  refreshShowTrain();
  const az = 0.68 + Math.sin(t * 0.14) * 0.42;
  const r = 40;
  showCamera.position.set(Math.sin(az) * r, 9.0 + Math.sin(t * 0.21) * 0.7, 12 + Math.cos(az) * r);
  showCamera.lookAt(0, 3.6, 2);
  renderer.render(showScene, showCamera);
}
