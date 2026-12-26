/* ============================================================
   MODELS (v3.0) — 얼굴 없는 3D 사람 · 3D 자동차 · 3D 열차 3계열
   - 지하철 전동차(2000호대 2917호 / V-EXPRESS / BRAKE-PRO / HYPER-2)
   - 코레일 무궁화호: 8200호대 전기기관차 + 객차(양끝 출입문만) 편성
   - KTX-산천: 유선형 노즈콘 파워카 + 고속 객차(양끝 출입문)
   - 3D 운전실(TCMS·아날로그 게이지·마스콘) · 타이틀 쇼케이스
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

/* 둥근 모서리 사각형 Shape */
function roundedRectShape(w, h, r){
  r = Math.min(r, w/2, h/2);
  const s = new THREE.Shape(); const x = -w/2, y = -h/2;
  s.moveTo(x+r, y); s.lineTo(x+w-r, y); s.quadraticCurveTo(x+w, y, x+w, y+r);
  s.lineTo(x+w, y+h-r); s.quadraticCurveTo(x+w, y+h, x+w-r, y+h);
  s.lineTo(x+r, y+h); s.quadraticCurveTo(x, y+h, x, y+h-r);
  s.lineTo(x, y+r); s.quadraticCurveTo(x, y, x+r, y); return s;
}
/* 둥근 사각형 단면을 앞쪽(+z)으로 압출 (±z 두께 0.03 베벨) */
function extrudePanel(w, h, r, depth, bevel){
  const geo = new THREE.ExtrudeGeometry(roundedRectShape(w, h, r), { depth: depth, bevelEnabled: true, bevelThickness: (bevel===undefined?0.03:bevel), bevelSize: (bevel===undefined?0.03:bevel), bevelSegments: 2, curveSegments: 6, steps: 1 });
  return geo;
}
/* 로프트: 프레임(z, yc, rx, ry, p) 배열을 따라 단면을 이어 붙임 (θ: 0=위 → +x → 아래 → -x) */
function loftGeometry(frames, radialSegs, opts){
  opts = opts || {};
  const a0 = opts.a0 === undefined ? 0 : opts.a0, a1 = opts.a1 === undefined ? Math.PI*2 : opts.a1;
  const uShift = opts.uShift || 0;
  const off = opts.offset || 0;
  const rows = frames.length, cols = radialSegs + 1;
  const pos = new Float32Array(rows*cols*3), uv = new Float32Array(rows*cols*2), idx = [];
  for (let i=0;i<rows;i++){
    const f = frames[i]; const pDef = f.p || 2.4;
    for (let j=0;j<cols;j++){
      const th = a0 + (a1 - a0) * j / radialSegs;
      const s = Math.sin(th), c = Math.cos(th);
      const up = c >= 0;
      const p = up ? (f.pTop || pDef) : (f.pBot || pDef);
      const ry = up ? (f.ryTop !== undefined ? f.ryTop : (f.ry || 0)) : (f.ryBot !== undefined ? f.ryBot : (f.ry || 0));
      const rx = (f.rx || 0) + off, ryy = ry + off;
      const x = rx * Math.sign(s) * Math.pow(Math.abs(s), 2/p);
      const y = (f.yc || 0) + ryy * Math.sign(c) * Math.pow(Math.abs(c), 2/p);
      const o = (i*cols + j)*3; pos[o] = x + (f.x || 0); pos[o+1] = y; pos[o+2] = f.z;
      const u = ((j/radialSegs) + uShift) % 1, v = f.v === undefined ? i/(rows-1) : f.v;
      uv[(i*cols+j)*2] = u; uv[(i*cols+j)*2+1] = v;
    }
  }
  for (let i=0;i<rows-1;i++) for (let j=0;j<cols-1;j++){
    const a = i*cols + j, b = i*cols + j + 1, c = (i+1)*cols + j, d = (i+1)*cols + j + 1;
    idx.push(a, c, b, b, c, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos,3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv,2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}
/* 지붕 아치 스윕 (좌→상단→우, 외부 법선) */
function roofArchGeometry(halfW, y0, rise, z0, z1, segs, uScale, vScale){
  const pts = [];
  segs = segs || 10;
  for (let i=0;i<=segs;i++){
    const t = i/segs, a = Math.PI * (1 - t); // π→0 : left → top → right
    const x = halfW * Math.cos(a);
    const y = y0 + rise * Math.pow(Math.sin(a), 0.72);
    pts.push([x, y]);
  }
  return sweepGeometry(pts, z0, z1, { uScale: uScale || 0.5, vScale: vScale || 0.5, swapUV: true });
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
function limbGeo(part, color, scale){
  const key = part + '_' + color + '_' + (scale || 1);
  if (_limbCache[key]) return _limbCache[key];
  let g;
  if (part === 'leg'){
    const a = new THREE.CapsuleGeometry(0.078, 0.62, 2, 6); a.translate(0, -0.39, 0);
    const b = new THREE.BoxGeometry(0.155, 0.085, 0.27); b.translate(0, -0.775, 0.045);
    const mg = new Merger(); mg.add(a, 'x', color); mg.add(b, 'x', 0x1c1e22);
    g = mergedBucketGeo(mg, 'x'); a.dispose(); b.dispose();
  } else {
    const a = new THREE.CapsuleGeometry(0.062, 0.44, 2, 6); a.translate(0, -0.28, 0);
    const b = new THREE.SphereGeometry(0.066, 6, 4); b.translate(0, -0.52, 0);
    const mg = new Merger(); mg.add(a, 'x', color); mg.add(b, 'x', color);
    g = mergedBucketGeo(mg, 'x'); a.dispose(); b.dispose();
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
  const hoodie = rnd() < 0.35;
  const hasCap = rnd() < 0.3, hasBag = rnd() < 0.34;

  const group = new THREE.Group();
  const body = new THREE.Group(); // bobs slightly when walking
  group.add(body);

  const mg = new Merger();
  // torso (jacket) — 부드러운 캡슐 체형 + 어깨
  mg.put(new THREE.CapsuleGeometry(0.235, 0.34, 2, 8), 'matte', jacket, 0, 1.25, 0, 1.06, 1.0, 0.72);
  mg.box('matte', jacket, 0.5, 0.1, 0.26, 0, 1.47, 0);
  // 후드/칼라
  if (hoodie) mg.add(G_SPH_LOW, 'matte', jacket, new THREE.Matrix4().compose(new THREE.Vector3(0, 1.56, -0.07), new THREE.Quaternion(), new THREE.Vector3(0.17, 0.1, 0.12)));
  // neck (skin)
  mg.cyl('matte', skin, 0.062, 0.07, 0.14, 8, 0, 1.585, 0);
  // smooth featureless head — NO eyes/nose/mouth
  mg.add(G_SPH_LOW, 'matte', skin, new THREE.Matrix4().compose(new THREE.Vector3(0, 1.72, 0), new THREE.Quaternion(), new THREE.Vector3(0.16, 0.185, 0.165)));
  // hair / cap
  if (hasCap){
    const capC = pick(CAPS);
    mg.add(G_CYL, 'matte', capC, new THREE.Matrix4().compose(new THREE.Vector3(0, 1.855, 0), new THREE.Quaternion(), new THREE.Vector3(0.175, 0.09, 0.175)));
    mg.box('matte', capC, 0.24, 0.025, 0.16, 0, 1.83, 0.2);
  } else {
    mg.add(G_SPH_LOW, 'matte', hair, new THREE.Matrix4().compose(new THREE.Vector3(0, 1.766, -0.02), new THREE.Quaternion(), new THREE.Vector3(0.17, 0.135, 0.172)));
  }
  // backpack / shoulder bag
  if (hasBag){
    const bagC = pick([0x1f2733, 0x5a3b2a, 0x3a4a5a, 0x7a2e2e]);
    mg.put(new THREE.CapsuleGeometry(0.15, 0.16, 2, 6), 'matte', bagC, 0, 1.26, -0.22, 1.1, 1.05, 0.62);
    mg.box('matte', 0x15181c, 0.34, 0.045, 0.12, 0, 1.45, -0.2);
  }
  mg.build(body);

  const legL = new THREE.Mesh(limbGeo('leg', pants), BUCKET_MATS.matte);
  const legR = new THREE.Mesh(limbGeo('leg', pants), BUCKET_MATS.matte);
  legL.position.set(0.115, 0.87, 0); legR.position.set(-0.115, 0.87, 0);
  const armL = new THREE.Mesh(limbGeo('arm', jacket), BUCKET_MATS.matte);
  const armR = new THREE.Mesh(limbGeo('arm', jacket), BUCKET_MATS.matte);
  armL.position.set(0.315, 1.47, 0); armR.position.set(-0.315, 1.47, 0);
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
  u.body.rotation.z = moving ? Math.sin(u.phase) * 0.03 : 0;
  u.moving = moving;
}

/* ============================================================
   3D 자동차 (승용차 · 택시 · 부산 버스) — 압출 실루엣 + 휠캡 + 라이트
   ============================================================ */
function _carWheel(m, x, z, r, w){
  const tire = new THREE.CylinderGeometry(r, r, w, 16); tire.rotateZ(Math.PI/2);
  m.add(tire, 'matte', 0x141517, new THREE.Matrix4().compose(new THREE.Vector3(x, r, z), new THREE.Quaternion(), new THREE.Vector3(1,1,1))); tire.dispose();
  const rim = new THREE.CylinderGeometry(r*0.62, r*0.62, w + 0.02, 12); rim.rotateZ(Math.PI/2);
  m.add(rim, 'metal', 0xb9c0c6, new THREE.Matrix4().compose(new THREE.Vector3(x, r, z), new THREE.Quaternion(), new THREE.Vector3(1,1,1))); rim.dispose();
  const hub = new THREE.CylinderGeometry(r*0.22, r*0.22, w + 0.05, 8); hub.rotateZ(Math.PI/2);
  m.add(hub, 'metal', 0xe6ebee, new THREE.Matrix4().compose(new THREE.Vector3(x, r, z), new THREE.Quaternion(), new THREE.Vector3(1,1,1))); hub.dispose();
}
function buildCarModel(type, color){
  const g = new THREE.Group();
  const m = new Merger();
  const dark = 0x1b1d21, glass = 0x16242f;
  if (type === 'bus'){
    const body = color || 0x2f7fd6;
    // 버스 차체: 측면 실루엣 압출 (x 폭 2.5)
    const shape = new THREE.Shape();
    const W = 1.25, Lb = 5.3, R0 = 0.55; // 반폭, 반장
    shape.moveTo(-Lb, 0.45); shape.lineTo(Lb, 0.45); shape.lineTo(Lb, 2.55);
    shape.quadraticCurveTo(Lb, 3.05, Lb - 0.35, 3.1);
    shape.lineTo(-Lb + 0.35, 3.1); shape.quadraticCurveTo(-Lb, 3.05, -Lb, 2.55); shape.closePath();
    const bg = new THREE.ExtrudeGeometry(shape, { depth: W*2, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 2, curveSegments: 6 });
    bg.rotateY(Math.PI/2); bg.translate(-W, 0, 0); // extrude z→x
    m.add(bg, 'gloss', body, new THREE.Matrix4()); bg.dispose();
    // 하단 흰 띠 · 루프 트림 · 유리 밴드 · 스커트
    m.box('gloss', 0xf1f3f5, 2.52, 0.5, 10.5, 0, 1.05, 0);
    m.box('gloss', body, 2.4, 0.2, 10.3, 0, 3.16, 0);
    m.box('gloss', glass, 2.54, 0.86, 9.0, 0, 2.32, -0.2);
    m.box('gloss', glass, 2.22, 1.0, 0.08, 0, 2.25, 5.34);
    m.box('gloss', glass, 2.22, 0.78, 0.08, 0, 2.3, -5.34);
    m.box('gloss', 0x1f2a33, 2.56, 0.14, 9.05, 0, 2.78, -0.15);
    m.box('matte', dark, 2.56, 0.3, 10.6, 0, 0.55, 0);
    m.box('matte', 0x2f353a, 2.52, 0.22, 0.12, 0, 0.68, 5.33);
    // 루트 LED · 헤드라이트 · 테일램프
    m.box('emit', 0xffb32a, 1.35, 0.22, 0.06, 0, 2.95, 5.36);
    for (const sx of [-0.85, 0.85]){
      m.box('emit', 0xfff4cc, 0.36, 0.16, 0.06, sx, 0.92, 5.35);
      m.box('emit', 0xff2a22, 0.34, 0.2, 0.06, sx, 1.2, -5.35);
      // 사이드 미러
      m.box('matte', 0x22282d, 0.08, 0.2, 0.12, sx > 0 ? 1.36 : -1.36, 2.62, 4.9);
      m.box('matte', 0x22282d, 0.16, 0.05, 0.08, sx > 0 ? 1.3 : -1.3, 2.72, 4.9);
    }
    _carWheel(m, 1.12, 3.3, 0.52, 0.28); _carWheel(m, -1.12, 3.3, 0.52, 0.28);
    _carWheel(m, 1.12, -3.0, 0.52, 0.28); _carWheel(m, -1.12, -3.0, 0.52, 0.28);
    m.box('matte', 0x9aa2a8, 1.8, 0.22, 3.2, 0, 3.24, -1.5);            // roof AC
    m.box('emit', 0xfff1c8, 0.5, 0.12, 0.3, 0, 0.86, 5.36);             // front plate
    m.build(g);
    g.userData = { halfLen: 5.4, type };
    return g;
  }
  // sedan / taxi — 측면 실루엣 압출
  const body = color || 0xdfe3e6;
  const sh = new THREE.Shape();
  const Lh = 2.18, Wb = 0.9;
  sh.moveTo(-Lh, 0.36); sh.lineTo(Lh, 0.36); sh.lineTo(Lh, 0.78);
  sh.quadraticCurveTo(Lh, 0.92, Lh - 0.16, 0.95);
  sh.lineTo(1.02, 1.02); sh.quadraticCurveTo(0.7, 1.42, -0.55, 1.44);
  sh.lineTo(-1.35, 1.42); sh.quadraticCurveTo(-1.7, 1.36, -1.95, 0.98);
  sh.quadraticCurveTo(-Lh, 0.96, -Lh, 0.78); sh.closePath();
  const bg = new THREE.ExtrudeGeometry(sh, { depth: Wb*2, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.07, bevelSegments: 2, curveSegments: 6 });
  bg.rotateY(Math.PI/2); bg.translate(-Wb, 0, 0);
  m.add(bg, 'gloss', body, new THREE.Matrix4()); bg.dispose();
  // 창문 (측면 밴드 · 앞·뒤 유리)
  m.box('gloss', glass, 1.62, 0.42, 1.95, 0, 1.18, -0.2);
  m.box('gloss', glass, 1.52, 0.42, 0.06, 0, 1.16, 0.98, -0.5, 0, 0);
  m.box('gloss', glass, 1.5, 0.4, 0.06, 0, 1.16, -1.42, 0.5, 0, 0);
  m.box('matte', dark, 1.84, 0.16, 4.34, 0, 0.34, 0);                 // lower skirt
  m.box('matte', dark, 1.8, 0.06, 1.2, 0, 0.44, 1.9);                 // front grille
  // 라이트
  for (const sx of [-0.6, 0.6]){
    m.box('emit', 0xfff4cc, 0.4, 0.13, 0.06, sx, 0.72, 2.16);
    m.box('emit', 0xff2a22, 0.42, 0.13, 0.06, sx, 0.8, -2.17);
    m.box('matte', 0x23272b, 0.1, 0.08, 0.14, sx > 0 ? 0.94 : -0.94, 1.02, 0.72);
  }
  _carWheel(m, 0.86, 1.36, 0.33, 0.22); _carWheel(m, -0.86, 1.36, 0.33, 0.22);
  _carWheel(m, 0.86, -1.36, 0.33, 0.22); _carWheel(m, -0.86, -1.36, 0.33, 0.22);
  if (type === 'taxi'){
    m.box('emit', 0xfff0a0, 0.52, 0.16, 0.24, 0, 1.56, -0.1);         // roof sign
    m.box('matte', 0x1c1c1c, 1.84, 0.18, 1.3, 0, 0.62, -0.2);
  }
  m.build(g);
  g.userData = { halfLen: 2.2, type };
  return g;
}

/* ============================================================
   열차 공통 스타일 · 재질 · 부품 (대차 · 팬터그래프 · HVAC)
   ============================================================ */
const TRAIN_STYLE = {
  t2000:    { body:0xc7ccd1, rib:0xa9b0b6, stripe1:0x9fe04c, stripe2:0x1f9a4a, glass:0x16232e, seat:0x2f6a9a, roof:0xa7adb2, doorBody:'#c7ccd1', doorGlass:'#16232e', ledColor:'#ffb32a', kind:'metro', num:'2917' },
  vexpress: { body:0xe9edf1, rib:0xc3c9ce, stripe1:0x2fe0b8, stripe2:0x0e8f77, glass:0x12242c, seat:0x1f7a6a, roof:0xb4bcc2, doorBody:'#e9edf1', doorGlass:'#12242c', ledColor:'#4dffd2', kind:'metro', num:'2900' },
  brakepro: { body:0xdde2e8, rib:0xb9c0c6, stripe1:0x4d8dff, stripe2:0x1b3f7a, glass:0x14202e, seat:0x2f4a8a, roof:0xaeb6bd, doorBody:'#dde2e8', doorGlass:'#14202e', ledColor:'#7ab8ff', kind:'metro', num:'B2' },
  hyper:    { body:0xececef, rib:0xc6c6ca, stripe1:0xf0be3a, stripe2:0x2a2a30, glass:0x18222a, seat:0x8a6a2a, roof:0xb8b8bc, doorBody:'#ececef', doorGlass:'#18222a', ledColor:'#ffd45c', kind:'metro', num:'H2' },
  mug:      { body:0xeef1f4, rib:0xc9d0d5, stripe1:0x004ea2, stripe2:0xd62631, glass:0x16232e, seat:0x2e6b57, roof:0x9aa3a9, doorBody:'#e9edf0', doorGlass:'#16232e', ledColor:'#ffd76a', kind:'mug', num:'8200' },
  ktx:      { body:0xf4f5f8, rib:0xd5d9dd, stripe1:0xe84d8a, stripe2:0x1e2438, glass:0x102030, seat:0x3d4f6b, roof:0xc9ced6, doorBody:'#f4f5f8', doorGlass:'#122030', ledColor:'#ff9ec4', kind:'ktx', num:'01' },
  freight:  { body:0xe2761c, rib:0xc26716, stripe1:0xf2a93a, stripe2:0x12305e, glass:0x0e1319, seat:0x3a3028, roof:0x2e3338, doorBody:'#e2761c', doorGlass:'#0e1319', ledColor:'#ffd76a', kind:'freight', num:'7301' }
};
const TRAIN_CAR_LEN = 18.0, TRAIN_CAR_BODY = 17.6;

/* ============================================================
   v3.7 꾸미기(코스메틱) — 외관 도색 · 포인트 장식 · 실내 좌석/조명/소품
   코인으로 구매한 꾸미기를 실제 3D 열차 메시(버텍스 컬러 · 추가 메시)에 반영한다.
   ============================================================ */
const COS_DEFAULT = { livery:'default', trim:'none', seat:'default', light:'default', prop:'none' };
const LIVERY_THEMES = {
  gold:     { body:0xe7c775, roof:0xb89448, rib:0xa8873f, stripe:0xb8862b, stripe2:0x6e4b12, accent:0xffd76a,
              dark:0x2a2318, gold:0xffe6a8, goldHi:0xfff3cf, hexBody:'#e7c775',
              ktxBodyLo:[205,176,105], ktxBodyHi:[246,224,160], ktxBodyMid:[232,203,128] },
  neonblue: { body:0xdcefff, roof:0x1c2b4d, rib:0xb9cbe2, stripe:0x17c8ff, stripe2:0x1352ff, accent:0x35d8ff,
              dark:0x101c36, gold:0x8be9ff, goldHi:0xc8f4ff, hexBody:'#dcefff',
              ktxBodyLo:[178,214,242], ktxBodyHi:[232,246,255], ktxBodyMid:[205,230,248] },
  emerald:  { body:0xdff5e8, roof:0x1e3a30, rib:0xa9c8b7, stripe:0x11c27a, stripe2:0x0b6b4a, accent:0x2fe09a,
              dark:0x12261f, gold:0xbfe8c9, goldHi:0xe6f8ec, hexBody:'#dff5e8',
              ktxBodyLo:[170,214,188], ktxBodyHi:[226,247,233], ktxBodyMid:[198,232,212] },
  midnight: { body:0x242832, roof:0x14171d, rib:0x3c4250, stripe:0xd4af37, stripe2:0xf2dc8f, accent:0xffd45c,
              dark:0x0e1015, gold:0xf5dfa0, goldHi:0xfff1c6, hexBody:'#2a2f3b',
              ktxBodyLo:[28,32,42], ktxBodyHi:[52,58,72], ktxBodyMid:[40,45,57] }
};
const SEAT_THEMES = {
  vip:      { base:0x7e1420, cushion:0xc8202f, divider:0x560c14, head:0xf0d9b5 },
  recliner: { base:0x0f6b4a, cushion:0x18a874, divider:0x0a4a33, head:0xd8f3e3 },
  first:    { base:0x9c7a35, cushion:0xd8b967, divider:0x6f5623, head:0xfff3d0 }
};
const LIGHT_THEMES = {
  amber:  { emitA:0xffc36b, emitB:0xffd9a0, ceil:0xf7e2bc, wall:0xf0d49a, floor:0x8a8177, glass:0xffcf85, glassOp:0.30 },
  cyan:   { emitA:0x74e4ff, emitB:0xa8f0ff, ceil:0xd2ecf7, wall:0xaee0f5, floor:0x76848c, glass:0x8fe2ff, glassOp:0.30 },
  sakura: { emitA:0xff9ecb, emitB:0xffc4de, ceil:0xf9dbe8, wall:0xf6c8dc, floor:0x8a7c84, glass:0xffb6d6, glassOp:0.30 }
};
const COS_PROP_COL = { table:0xd9c7a3, cup:0xf8f6ef, coffee:0x6b3f22, pot:0x9c5a3c, leaf:0x3f9458, leaf2:0x2f7a46, curtain:0xf3e9d2, mood:0x9fe8ff };
function cosHex(n){ return '#' + ('000000' + ((n >>> 0) & 0xffffff).toString(16)).slice(-6); }
function cosFor(opts){
  if (opts && opts.noCos) return COS_DEFAULT;
  if (opts && opts.cos) return Object.assign({}, COS_DEFAULT, opts.cos);
  try { if (typeof M !== 'undefined' && M && M.cos && M.cos.equip) return Object.assign({}, COS_DEFAULT, M.cos.equip); } catch(e){}
  return COS_DEFAULT;
}
/* v3.7 실내 조명 테마 — 유리도 은은하게 같은 색으로 물들여 밖에서 창문 색으로 바로 느껴지게 */
function tintGlassForTheme(T, lightId){
  const L = LIGHT_THEMES[lightId]; if (!L || !T || !T.glassMat) return;
  T.glassMat.color.setHex(L.glass);
  T.glassMat.opacity = L.glassOp;
  T.glassMat.needsUpdate = true;
}
function themedStyle(st, liveryId){
  const th = LIVERY_THEMES[liveryId]; if (!th) return st;
  const o = Object.assign({}, st);
  o.body = (st.kind === 'ktx') ? (((th.ktxBodyHi[0] << 16) | (th.ktxBodyHi[1] << 8) | th.ktxBodyHi[2]) >>> 0) : th.body;
  o.roof = th.roof; o.rib = th.rib; o.stripe1 = th.stripe; o.stripe2 = th.stripe2; o.doorBody = cosHex(o.body);
  return o;
}
/* 꾸미기 전용 공유 재질 (페이지당 1회 생성 — 재구축해도 누수 없음) */
const _cosMats = {};
function cosMat(kind){
  if (_cosMats[kind]) return _cosMats[kind];
  let m;
  if (kind === 'glow') m = new THREE.MeshBasicMaterial({ map: TEX.glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true, toneMapped: false, opacity: 0.72, side: THREE.DoubleSide });
  else if (kind === 'emit') m = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  else if (kind === 'gold') m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.20, metalness: 0.9, envMapIntensity: 1.15 });
  else m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.55, envMapIntensity: 1.0 });
  _cosMats[kind] = m; return m;
}
/* v3.7 외관 포인트 장식 — 차량별 추가 메시 그룹(cosTrim 태그) */
function addCarTrim(car, COS, cfg){
  const trim = COS.trim; if (!trim || trim === 'none') return;
  if (trim === 'spoiler' && (cfg.spoilerZ === undefined || cfg.spoilerZ === null)) return;
  const th = LIVERY_THEMES[COS.livery];
  const accent = th ? th.accent : (cfg.kind === 'ktx' ? 0x9fe8ff : 0x35e0ff);
  const W = cfg.W, L = cfg.L, roofTop = cfg.roofTop, floorY = cfg.floorY;
  const m = new Merger();
  if (trim === 'led'){
    for (const s of [-1, 1]){
      m.box('emit', accent, 0.045, 0.06, L * 2 - 0.7, s * (W + 0.032), floorY - 0.045, 0);              // 측면 하단 LED 라인
      m.box('emit', 0xffffff, 0.028, 0.028, L * 2 - 1.0, s * (W + 0.034), floorY - 0.045, 0);           // 화이트 코어 라인
      for (let k = -3; k <= 3; k++) m.box('emit', 0xffffff, 0.04, 0.04, 0.2, s * (W + 0.034), floorY + 0.06, k * (L * 0.26));   // 포인트 도트
    }
    for (const sx of [-0.45, 0.45]) m.box('emit', accent, 0.05, 0.035, L * 2 - 2.0, sx, roofTop + 0.02, 0);   // 지붕 LED 라인
    m.put(G_PLANE, 'glow', accent, 0, 0.10, 0, 2.6, L * 2 - 1.4, 1, -Math.PI / 2, 0, 0);                 // 하부 언더글로우
    for (const s of [-1, 1]) m.put(G_PLANE, 'glow', accent, s * (W + 0.05), floorY - 0.03, 0, 0.5, L * 2 - 1.2, 1, 0, s * Math.PI / 2, 0);   // 측면 글로우
  } else if (trim === 'goldstripe'){
    for (const s of [-1, 1]){
      m.box('gold', accent, 0.035, 0.065, L * 2 - 0.9, s * (W + 0.03), floorY + 0.78, 0);
      m.box('gold', 0xfff0b8, 0.03, 0.03, L * 2 - 0.9, s * (W + 0.032), floorY + 0.87, 0);
      for (const ez of [-(L - 2.1), (L - 2.1)]){
        m.box('gold', accent, 0.04, 0.46, 0.46, s * (W + 0.032), floorY + 0.82, ez, Math.PI / 4, 0, 0);   // 다이아몬드 엠블럼
        m.box('gold', 0xfff0b8, 0.05, 0.16, 0.16, s * (W + 0.034), floorY + 0.82, ez, Math.PI / 4, 0, 0);
      }
    }
    m.box('gold', accent, 0.26, 0.03, L * 2 - 1.6, 0, roofTop + 0.02, 0);                                // 지붕 골드 센터 스트립
  } else if (trim === 'spoiler'){
    const sz = cfg.spoilerZ, by = roofTop;
    m.box('gloss', 0x1c2027, 2.46, 0.06, 0.58, 0, by + 0.60, sz, 0.17, 0, 0);                            // 윙
    m.box('gold', accent, 2.46, 0.04, 0.13, 0, by + 0.635, sz - 0.25, 0.17, 0, 0);                       // 포인트 트레일링 엣지
    for (const sx of [-1.31, 1.31]) m.box('gloss', 0x1c2027, 0.055, 0.34, 0.64, sx, by + 0.50, sz);       // 엔드 플레이트
    for (const sx of [-0.85, 0.85]) m.strut('gloss', 0x2a2f37, sx, by + 0.02, sz + 0.06, sx, by + 0.58, sz, 0.075, 0.045);   // 스트럿
  } else return;
  const grp = new THREE.Group(); grp.name = 'cosTrim_' + trim; grp.userData.cosTrim = trim;
  const built = m.build(grp, { emit: cosMat('emit'), glow: cosMat('glow'), gold: cosMat('gold'), gloss: cosMat('gloss'), matte: cosMat('gloss') });
  built.children.forEach(o => { o.userData.cosTrim = trim; });
  car.add(grp);
}
/* v3.7 객실 소품 — 병합 버킷(cabin/emit)에 추가 */
function addCabinPropsToMerger(m, COS, cfg){
  const LITC = LIGHT_THEMES[COS.light] || null;
  const L = cfg.L, floorY = cfg.floorY, topY = cfg.topY, W = cfg.W;
  // v3.7 실내 조명 테마 — 창문 바로 안쪽 상단에 색 조명 코브 스트립(발광) + 색 밴드: 밖에서 창문 너머로 바로 보인다
  if (LITC){
    const wy1 = (cfg.winY || 2.7) + (cfg.winH || 0.8) / 2;
    const zb = cfg.cabinZ || [-L + 0.5, L - 0.5];
    const zLen = zb[1] - zb[0], zCz = (zb[0] + zb[1]) / 2;
    for (const s of [-1, 1]){
      m.box('emit', LITC.emitA, 0.04, 0.08, zLen, s * (W - 0.125), wy1 - 0.055, zCz);
      m.box('cabin', LITC.wall, 0.035, 0.16, zLen, s * (W - 0.10), wy1 - 0.17, zCz);
      m.box('cabin', LITC.ceil, 0.10, 0.05, zLen, s * (W - 0.35), topY - 0.115, zCz);
    }
  }
  const prop = COS.prop; if (!prop || prop === 'none') return;
  if (prop === 'cafe'){
    for (const s of [-1, 1]){
      for (let z = -L + 2.2; z <= L - 2.2; z += 2.6){
        const tx = s * 0.40;
        m.box('cabin', COS_PROP_COL.table, 0.40, 0.05, 0.46, tx, floorY + 0.60, z);
        m.box('cabin', 0x7b6a52, 0.07, 0.58, 0.07, tx, floorY + 0.30, z);
        m.cyl('cabin', COS_PROP_COL.cup, 0.048, 0.048, 0.10, 8, tx + s * 0.03, floorY + 0.69, z + 0.08);
        m.box('cabin', COS_PROP_COL.coffee, 0.07, 0.012, 0.07, tx + s * 0.03, floorY + 0.745, z + 0.08);
      }
    }
  } else if (prop === 'moodled'){
    const moodCol = LITC ? LITC.emitB : COS_PROP_COL.mood;
    m.box('emit', moodCol, 0.16, 0.04, L * 1.8, 0, topY - 0.20, 0);
    for (let z = -L + 1.2; z <= L - 1.2; z += 1.2) for (const s of [-1, 1]) m.box('emit', moodCol, 0.07, 0.03, 0.07, s * 0.86, topY - 0.16, z);
  } else if (prop === 'garden'){
    const wy = cfg.winY || 2.7, wh = cfg.winH || 0.8;
    for (const s of [-1, 1]){
      for (const ez of [-L + 1.9, L - 1.9]){
        m.cyl('cabin', COS_PROP_COL.pot, 0.13, 0.10, 0.24, 8, s * 0.98, floorY + 0.12, ez);
        m.sph('cabin', COS_PROP_COL.leaf, 0.20, s * 0.98, floorY + 0.46, ez, 1, 1.15, 1);
        m.sph('cabin', COS_PROP_COL.leaf2, 0.13, s * 1.06, floorY + 0.62, ez + 0.06);
      }
      for (const wz of (cfg.winZs || [])){
        for (const d of [-1, 1]) m.box('cabin', COS_PROP_COL.curtain, 0.035, wh + 0.04, 0.18, s * (cfg.W - 0.115), wy, wz + d * 0.80);
      }
    }
  }
}
/* v3.7 객실 소품 중 별도 메시가 필요한 것(행선지 전광판) */
function addCabinPropMeshes(car, COS, cfg, ledMat){
  if (COS.prop !== 'moodled') return;
  if (!ledMat || !cfg.boardZs) return;
  for (const bz of cfg.boardZs){
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.20), ledMat);
    pl.position.set(0, cfg.topY - 0.62, bz[0]); pl.rotation.y = bz[1];
    pl.userData.disposable = true; pl.userData.cosProp = 'moodled';
    car.add(pl);
  }
}
/* v3.7 꾸미기 검증용 — 실제 열차 씬 그래프의 버킷별 꼭짓점 수·평균색과 꾸미기 메시 태그 집계 */
function cosModelInfo(model){
  if (!model || !model.group) return null;
  const out = { trim: {}, prop: {}, bucketVerts: {}, bucketAvg: {}, trimMeshes: 0, trimVerts: 0, propMeshes: 0, propVerts: 0 };
  const acc = {};
  model.group.traverse(o => {
    if (!o.isMesh) return;
    const b = o.userData.bucket, g = o.geometry;
    if (g && g.attributes && g.attributes.color && b){
      const col = g.attributes.color.array, n = g.attributes.position.count;
      const a = acc[b] || (acc[b] = [0, 0, 0, 0]);
      for (let i = 0; i < n; i++){ a[0] += col[i*3]; a[1] += col[i*3+1]; a[2] += col[i*3+2]; }
      a[3] += n;
    }
    const v = (g && g.attributes && g.attributes.position) ? g.attributes.position.count : 0;
    if (o.userData.cosTrim){ out.trimMeshes++; out.trimVerts += v; out.trim[o.userData.cosTrim] = (out.trim[o.userData.cosTrim] || 0) + v; }
    if (o.userData.cosProp){ out.propMeshes++; out.propVerts += v; out.prop[o.userData.cosProp] = (out.prop[o.userData.cosProp] || 0) + 1; }
  });
  for (const b in acc){ const a = acc[b]; out.bucketVerts[b] = a[3]; out.bucketAvg[b] = [a[0]/a[3], a[1]/a[3], a[2]/a[3]].map(x => Math.round(x*1000)/1000); }
  return out;
}

function addCylTo(m, bucket, color, r, h, seg, x, y, z, rx, ry, rz){
  const g = new THREE.CylinderGeometry(1, 1, 1, seg);
  _me.set(rx || 0, ry || 0, rz || 0); _mq.setFromEuler(_me); _mv.set(x, y, z); _ms.set(r, h, r);
  _mm.compose(_mv, _mq, _ms);
  m.add(g, bucket, color, _mm);
  g.dispose();
}

/* 공 통 마 테 리 얼 세 트 */
function makeTrainMaterials(kindKey, st, dest){
  const isKtx = st.kind === 'ktx', isMug = st.kind === 'mug';
  const skin = getTrainSkin(isKtx ? 'smooth' : 'rib');
  const low = !!window.__LOWGFX;
  const bodyMat = low ? new THREE.MeshLambertMaterial({ map: skin.map, color: st.body })
    : new THREE.MeshStandardMaterial({ map: skin.map, bumpMap: skin.bump, bumpScale: 0.35, color: st.body, metalness: isKtx ? 0.42 : (isMug ? 0.26 : 0.80), roughness: isKtx ? 0.24 : (isMug ? 0.44 : 0.30), envMapIntensity: isMug ? 0.75 : 1.0 });
  const roofMat = low ? new THREE.MeshLambertMaterial({ map: skin.map, color: st.roof })
    : new THREE.MeshStandardMaterial({ map: skin.map, bumpMap: skin.bump, bumpScale: 0.25, color: st.roof, metalness: isMug ? 0.38 : 0.72, roughness: isMug ? 0.5 : 0.34, envMapIntensity: 0.9 });
  const stripeHex1 = '#' + new THREE.Color(st.stripe1).getHexString();
  const stripeHex2 = '#' + new THREE.Color(st.stripe2).getHexString();
  const doorMat = new THREE.MeshPhongMaterial({ map: makeDoorLeafTexture(st.doorBody, stripeHex1, stripeHex2, st.doorGlass, st.kind), shininess: 80, specular: 0xa8b8c8, color: 0xffffff });
  const glassMat = new THREE.MeshPhongMaterial({ color: 0x9fc6e0, transparent: true, opacity: 0.20, shininess: 200, specular: 0xcfe4f2, depthWrite: false });
  const hvacMat = new THREE.MeshLambertMaterial({ map: hvacTexture() });
  const numMat = isKtx ? new THREE.MeshBasicMaterial({ map: trainNumberTexture(st.num || '01', 'zzx'), transparent:true, alphaTest:0.08, toneMapped:false })
                       : new THREE.MeshLambertMaterial({ map: trainNumberTexture(st.num || '2917') });
  const ledTex = makeLedTexture(dest, st.ledColor);
  const ledMat = new THREE.MeshBasicMaterial({ map: ledTex, toneMapped: false });
  const frontLedTex = makeLedTexture(isKtx ? 'ZZX-01 ' + dest : (st.kind === 'mug' ? dest : dest), st.ledColor);
  const frontLedMat = new THREE.MeshBasicMaterial({ map: frontLedTex, toneMapped: false });
  const glowMat = new THREE.MeshBasicMaterial({ map: TEX.glow, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, color:0xfff3c8, opacity:0.95 });
  const mats = { glass: glassMat, skin: bodyMat, roofskin: roofMat, hvac: hvacMat };
  return { bodyMat, roofMat, doorMat, glassMat, hvacMat, numMat, ledMat, frontLedMat, glowMat, mats, ledTex, frontLedTex };
}

/* 상세 대차: 플랜지 휠 · 브레이크 디스크/캘리퍼 · 1·2차 스프링 · 대차 프레임 리브 · 모터 */
function addBogie(m, o){
  const bz = o.bz, axles = o.axles, r = o.r || 0.42, colF = o.frameCol || 0x262b2f, colW = o.wheelCol || 0x3c4348;
  const halfLen = axles.length > 2 ? Math.max(...axles.map(a => Math.abs(a - bz))) + 0.55 : Math.abs(axles[0] - bz) + 0.6;
  // 대차 프레임 측면 빔 (리브 요철)
  for (const sx of [-1, 1]){
    m.box('matte', colF, 0.16, 0.24, halfLen * 2, sx * 0.98, 0.66, bz);
    m.box('metal', 0x4d555b, 0.19, 0.06, halfLen * 2, sx * 0.98, 0.80, bz);
    m.box('metal', 0x4d555b, 0.19, 0.06, halfLen * 2, sx * 0.98, 0.52, bz);
    for (let k = -1; k <= 1; k++) m.box('matte', 0x1e2226, 0.2, 0.32, 0.12, sx * 0.98, 0.66, bz + k * (halfLen * 0.6));
  }
  // 크로스 빔
  m.box('matte', colF, 2.0, 0.2, 0.5, 0, 0.72, bz);
  m.box('matte', colF, 1.8, 0.16, 0.36, 0, 0.74, bz + (axles.length > 2 ? 1.6 : 0.5));
  // 에어 스프링(2차 현수) 2기
  for (const sx of [-0.72, 0.72]){
    m.cyl('matte', 0x1c1f22, 0.17, 0.17, 0.14, 12, sx, 0.90, bz);
    m.cyl('metal', 0x5a636a, 0.15, 0.15, 0.05, 12, sx, 0.965, bz);
  }
  for (const dz of axles){
    // 차축 + 휠 + 플랜지 + 브레이크 디스크
    addCylTo(m, 'metal', 0x5c646a, 0.06, 1.36, 10, 0, r, dz, 0, 0, Math.PI / 2);
    for (const sx of [-1, 1]){
      const wx = sx * 0.72;
      addCylTo(m, 'metal', colW, r, 0.12, 18, wx, r, dz, 0, 0, Math.PI / 2);
      addCylTo(m, 'metal', 0x33393e, r + 0.055, 0.03, 18, wx - sx * 0.07, r, dz, 0, 0, Math.PI / 2);   // 플랜지
      addCylTo(m, 'metal', 0x9aa2a8, 0.09, 0.14, 12, wx + sx * 0.07, r, dz, 0, 0, Math.PI / 2);          // 휠 허브캡
      addCylTo(m, 'metal', 0x4a5157, 0.30, 0.03, 16, sx * 0.56, r, dz, 0, 0, Math.PI / 2);               // 브레이크 디스크
      m.box('matte', 0x25292c, 0.10, 0.22, 0.16, sx * 0.56, r + 0.22, dz + 0.1);                           // 캘리퍼
      // 축상자 + 1차 코일 스프링
      m.box('matte', 0x2c3136, 0.22, 0.24, 0.26, sx * 1.02, r + 0.05, dz);
      for (let k = 0; k < 3; k++) m.cyl('metal', 0x6a727a, 0.075, 0.075, 0.045, 10, sx * 0.98, 0.60 + k * 0.06, dz);
    }
  }
  // 견인전동기 (차축 사이)
  if (axles.length >= 2){
    const mz = (axles[0] + axles[axles.length - 1]) / 2;
    for (const sx of [-0.38, 0.38]) addCylTo(m, 'metal', 0x4a5157, 0.17, Math.abs(axles[axles.length-1] - axles[0]) - 0.3, 12, sx, 0.62, mz, Math.PI / 2, 0, 0);
  }
  // 제동 실린더
  m.box('matte', 0x24282c, 0.3, 0.18, 0.5, 0, 0.86, bz - 0.9);
}

/* 싱글암 팬터그래프 (애자 · 스프링 · 탄소판) */
function addPantograph(m, x, y0, z, baseCol){
  baseCol = baseCol || 0x3a4045;
  for (const ix of [-0.42, 0.42]){
    m.box('matte', 0x4a4038, 0.24, 0.06, 0.24, x + ix, y0 + 0.03, z);
    for (let k = 0; k < 4; k++) m.cyl('matte', 0x7a5642, 0.105 - k * 0.008, 0.105, 0.05, 8, x + ix, y0 + 0.11 + k * 0.07, z);
    m.cyl('metal', 0x9aa1a6, 0.028, 0.028, 0.18, 6, x + ix, y0 + 0.42, z);
  }
  m.box('matte', baseCol, 1.1, 0.08, 0.9, x, y0 + 0.07, z - 0.5);
  m.box('matte', 0x7c848a, 0.5, 0.1, 0.36, x, y0 + 0.13, z - 0.72);
  for (const ax of [-0.16, 0.16]){
    m.strut('metal', 0x8b939a, x + ax, y0 + 0.16, z - 0.82, x + ax, y0 + 0.9, z + 0.35, 0.055, 0.065);
    m.strut('metal', 0x8b939a, x + ax, y0 + 0.9, z + 0.35, x + ax * 0.5, y0 + 1.42, z - 0.55, 0.04, 0.05);
  }
  m.strut('metal', 0x646c73, x, y0 + 0.16, z - 0.82, x, y0 + 0.55, z - 1.15, 0.04, 0.04);
  // 스프링 + 탄소판 접촉 스트립
  for (const ax of [-0.16, 0.16]) m.cyl('metal', 0x8a9298, 0.05, 0.05, 0.16, 8, x + ax, y0 + 0.72, z - 0.5, 0, 0, 0.5);
  m.box('metal', 0x6a7177, 1.46, 0.045, 0.10, x, y0 + 1.44, z - 0.55);
  m.box('matte', 0x15181b, 1.36, 0.035, 0.08, x, y0 + 1.475, z - 0.63);
  m.box('matte', 0x15181b, 1.36, 0.035, 0.08, x, y0 + 1.475, z - 0.47);
  // 스파크 팁(구리빛)
  for (const hx of [-0.64, 0.64]) m.box('metal', 0xb8763a, 0.1, 0.05, 0.1, x + hx, y0 + 1.49, z - 0.55);
}

/* 지붕 HVAC 유닛 (본체 + 루버 + 팬 그릴 상판 — 상판은 'hvac' 버킷으로 병합) */
function addHvac(m, y, z, len, w){
  len = len || 3.0; w = w || 1.45;
  m.box('metal', 0x8e959a, w, 0.24, len, 0, y + 0.17, z);
  m.box('matte', 0x666d72, w + 0.08, 0.07, len + 0.08, 0, y + 0.04, z);
  for (const sy of [-1, 1]){
    for (let k = 0; k < 3; k++) m.box('matte', 0x5d6469, 0.03, 0.035, len - 0.14, sy * (w/2 + 0.015), y + 0.10 + k * 0.075, z);
  }
  const pg = new THREE.PlaneGeometry(w - 0.08, len - 0.1);
  m.put(pg, 'hvac', null, 0, y + 0.30, z, 1, 1, 1, -Math.PI / 2, 0, 0);
  pg.dispose();
}
/* 전 차량 접지 그림자 병합 */
function addTrainShadows(group, nCars, sw, sl){
  const shMat = TEX.shadowMat || new THREE.MeshBasicMaterial({ transparent:true, opacity:0.5, color:0x000000, depthWrite:false });
  const mg = new Merger();
  for (let ci = 0; ci < nCars; ci++){
    mg.put(G_PLANE, 'shadow', null, 0, 0.06, -(ci + 0.5) * TRAIN_CAR_LEN, sw, sl, 1, -Math.PI / 2, 0, 0);
  }
  const g = mg.build(group, { shadow: shMat });
  g.children.forEach(c => { c.renderOrder = 1; c.frustumCulled = false; });
}
/* 도어 문짝 인스턴싱 (차량당 1 드로우콜) — updateDoorsVisual이 인스턴스 행렬을 갱신 */
function makeDoorInstances(car, doorMat, leaves){
  const inst = new THREE.InstancedMesh(G_BOX, doorMat, leaves.length);
  inst.userData.disposable = true; inst.frustumCulled = false;
  const mm = new THREE.Matrix4(); const arr = [];
  for (let i = 0; i < leaves.length; i++){
    const L = leaves[i];
    mm.compose(new THREE.Vector3(L.x, L.y, L.z), new THREE.Quaternion(), new THREE.Vector3(L.w, L.h, L.d));
    inst.setMatrixAt(i, mm);
    arr.push({ inst, idx: i, baseZ: L.baseZ !== undefined ? L.baseZ : L.z, dir: L.dir, x: L.x, y: L.y, w: L.w, h: L.h, d: L.d, car });
  }
  inst.instanceMatrix.needsUpdate = true; inst.computeBoundingSphere();
  car.add(inst);
  return arr;
}

/* ============================================================
   ① 지하철 전동차 (부산 2호선 · 4량) — v3.0 초고퀄
   ============================================================ */
function buildMetroConsist(kindKey, st, opts){
  opts = opts || {};
  const nCars = opts.cars || consistCars(kindKey);
  const dest = opts.dest || '해운대';
  const COS = cosFor(opts);
  st = themedStyle(st, COS.livery);
  const SEATC = SEAT_THEMES[COS.seat] || null;
  const LITC = LIGHT_THEMES[COS.light] || null;
  const group = new THREE.Group();
  const frontDetails = new THREE.Group();
  const doors = [];
  const doorOffsets = [];
  const T = makeTrainMaterials(kindKey, st, dest);
  tintGlassForTheme(T, COS.light);
  const { doorMat, glassMat, hvacMat, numMat, ledMat, frontLedMat, glowMat, mats } = T;

  const L = TRAIN_CAR_BODY / 2; // 8.8
  const W = 1.38, doorZ = 4.5, doorHalf = 0.76, doorTop = 3.08, floorY = 1.06, topY = 4.06;
  const roofY0 = 4.04, roofRise = 0.40, roofTop = roofY0 + roofRise;   // 4.44
  const winW = 1.72;
  const winZs = [-2.4, 0, 2.4];
  const doorGeo = new THREE.BoxGeometry(0.05, 2.0, 0.74);

  for (let ci = 0; ci < nCars; ci++){
    const car = new THREE.Group();
    car.position.z = -(ci + 0.5) * TRAIN_CAR_LEN;
    group.add(car);
    const m = new Merger();
    const isFront = ci === 0, isRear = ci === nCars - 1;

    // ---------- 측면 벽 (스킨 텍스처 + 문 개구부) ----------
    for (const s of [-1, 1]){
      const wx = s * (W - 0.04);
      // v3.3: 창 개구부를 진짜로 뚫어(아래·위 띠 + 기둥) 유리 너머로 객실 내부가 보이게
      const WY0 = 2.15, WY1 = 3.01;
      for (const seg of [[-3.74, 3.74], [-8.8, -5.26], [5.26, 8.8]]){
        m.skinBox('skin', st.body, 0.08, WY0 - floorY, seg[1] - seg[0], wx, (WY0 + floorY) / 2, (seg[0] + seg[1]) / 2, 0,0,0, 0.5);
        m.skinBox('skin', st.body, 0.08, topY - WY1, seg[1] - seg[0], wx, (WY1 + topY) / 2, (seg[0] + seg[1]) / 2, 0,0,0, 0.5);
      }
      for (const pl of [[-3.74, -3.26], [-1.54, -0.86], [0.86, 1.54], [3.26, 3.74], [-8.8, -7.81], [-6.09, -5.26], [5.26, 6.09], [7.81, 8.8]]){
        m.skinBox('skin', st.body, 0.08, WY1 - WY0, pl[1] - pl[0], wx, 2.58, (pl[0] + pl[1]) / 2, 0,0,0, 0.5);
      }
      m.skinBox('skin', st.body, 0.08, topY - doorTop, 1.52, wx, (topY + doorTop) / 2, -doorZ, 0,0,0, 0.5);
      m.skinBox('skin', st.body, 0.08, topY - doorTop, 1.52, wx, (topY + doorTop) / 2, doorZ, 0,0,0, 0.5);
      // 문틀 · 도어 포켓 · 표시등 · 발판 스텝
      for (const dz of [-doorZ, doorZ]){
        m.box('metal', st.body, 0.1, 2.5, 0.14, s * (W - 0.035), 2.04, dz - doorHalf - 0.11);
        m.box('metal', st.body, 0.1, 2.5, 0.14, s * (W - 0.035), 2.04, dz + doorHalf + 0.11);
        m.box('matte', 0x23282d, 0.1, 2.06, 0.07, s * (W - 0.01), 2.07, dz - doorHalf);
        m.box('matte', 0x23282d, 0.1, 2.06, 0.07, s * (W - 0.01), 2.07, dz + doorHalf);
        m.box('matte', 0x23282d, 0.1, 0.08, 1.52, s * (W - 0.01), doorTop, dz);
        m.box('emit', 0x53e07a, 0.05, 0.06, 0.28, s * (W - 0.005), 3.17, dz);
        m.box('matte', 0x1d2226, 0.022, 2.12, 1.5, s * (W + 0.012), 2.07, dz + 1.04);
        m.box('matte', 0x1d2226, 0.022, 2.12, 1.5, s * (W + 0.012), 2.07, dz - 1.04);
        m.box('metal', 0x929aa0, 0.26, 0.055, 1.42, s * (W + 0.09), 0.99, dz);
        m.box('matte', 0x181c1f, 0.2, 0.03, 1.36, s * (W + 0.02), 1.05, dz);
        // 문 상단 LED 표시 (작은 점)
        m.box('emit', 0x2fe07a, 0.03, 0.05, 0.05, s * (W + 0.03), 3.42, dz);
      }
      // 측면 창문 (알루미늄 프레임/고무 몰딩 + 투시 유리 — 내부가 보임)
      const gx = s * (W + 0.012);
      const addWin = (wz, ww, hh, wy) => {
        hh = hh || 0.86; wy = wy || 2.58;
        m.box('glass', 0xffffff, 0.02, hh, ww, s * (W - 0.01), wy, wz);
        m.box('matte', 0x1b2125, 0.05, 0.085, ww + 0.18, gx, wy - hh/2 - 0.05, wz);
        m.box('matte', 0x1b2125, 0.05, 0.085, ww + 0.18, gx, wy + hh/2 + 0.05, wz);
        m.box('matte', 0x1b2125, 0.052, hh + 0.16, 0.085, gx, wy, wz - ww/2 - 0.045);
        m.box('matte', 0x1b2125, 0.052, hh + 0.16, 0.085, gx, wy, wz + ww/2 + 0.045);
        m.box('metal', 0xc6ccd1, 0.062, 0.04, ww + 0.16, gx, wy - hh/2 - 0.085, wz);
        m.box('gloss', 0x20262b, 0.02, 0.03, ww * 0.5, gx + s * 0.01, wy + 0.2, wz);   // 상부 환기창 프레임
      };
      for (const wz of winZs) addWin(wz, winW);
      addWin(-6.95, 1.72); addWin(6.95, 1.72);
      // 2줄 띠 (리버리)
      const sx = s * (W + 0.026);
      for (const seg of [[-8.8, -5.26], [-3.74, 3.74], [5.26, 8.8]]){
        const len = seg[1] - seg[0], cz = (seg[1] + seg[0]) / 2;
        m.box('metal', st.stripe1, 0.05, 0.13, len, sx, 1.62, cz);
        m.box('metal', st.stripe2, 0.05, 0.19, len, sx, 1.84, cz);
        m.box('gloss', 0xf4f7f8, 0.045, 0.035, len, sx, 1.70, cz);   // 흰 구분선
      }
      // 패널 이음매 (가는 홈)
      const sx3 = s * (W + 0.018);
      for (const szz of [-5.9, -3.68, 3.68, 5.9]) m.box('matte', 0x8c9499, 0.02, topY - floorY - 0.14, 0.03, sx3, (topY + floorY) / 2, szz);
      // 하부 스커트
      m.box('metal', 0x7e868c, 0.1, 0.3, 17.2, s * (W - 0.2), 0.76, 0);
    }

    // ---------- 바닥 · 곡면 지붕 (아치 로프트) ----------
    m.box('matte', 0x8f979c, 2.5, 0.07, 17.2, 0, 1.03, 0);
    m.box('matte', 0x2c3237, 2.5, 0.12, 17.3, 0, 0.88, 0);
    {
      const roof = roofArchGeometry(W + 0.015, roofY0, roofRise, -8.78, 8.78, 12, 0.5, 0.5);
      m.add(roof, 'roofskin', st.roof, new THREE.Matrix4()); roof.dispose();
    }
    for (const rx of [-0.62, 0.62]) m.box('metal', st.rib, 0.045, 0.025, 17.4, rx, roofTop + 0.01 + 0.05, 0);
    // HVAC 에어컨 유닛 2기
    for (const hz of [3.2, -3.2]) addHvac(m, roofTop - 0.06, hz, 3.0, 1.5);
    // 지붕 덕트 · 케이블
    m.box('metal', 0x8d949a, 0.18, 0.08, 17.0, 0, roofTop - 0.02, 0);
    // 통신 안테나
    m.cyl('matte', 0x7f868c, 0.09, 0.09, 0.14, 8, -0.8, roofTop + 0.07, -7.3);
    m.cyl('metal', 0x9aa1a6, 0.022, 0.022, 0.95, 6, -0.8, roofTop + 0.6, -7.3);
    m.sph('matte', 0x30363b, 0.05, -0.8, roofTop + 1.1, -7.3);
    // 싱글암 팬터그래프 (2번째 칸)
    if (ci === 1) addPantograph(m, 0, roofTop - 0.02, 1.5);

    // ---------- 실내 객실 (유리 너머로 보이는 밝게 켜진 내부) ----------
    {
      const iFront = isFront;
      const iCz = iFront ? -5.6 : 0, iLen = iFront ? 5.8 : 17.2;
      m.box('cabin', LITC ? LITC.floor : 0x77828a, 2.5, 0.05, iLen, 0, 1.09, iCz);                       // 객실 바닥
      m.box('cabin', LITC ? LITC.ceil : 0xe2e9ee, 2.5, 0.05, iLen, 0, 3.88, iCz);                       // 천장
      for (const s of [-1, 1]){
        m.box('cabin', LITC ? LITC.wall : 0xd6dde2, 0.03, 1.0, iLen - 0.05, s * (W - 0.10), 1.60, iCz);  // 창 아래 내벽
        m.box('cabin', LITC ? LITC.wall : 0xd6dde2, 0.03, 0.78, iLen - 0.05, s * (W - 0.10), 3.47, iCz); // 창 위 내벽
      }
      // 천장 형광등 스트립 (양쪽 + 중앙)
      for (const lx of [-0.62, 0.62]) m.box('emit', LITC ? LITC.emitA : 0xfffbe8, 0.22, 0.04, iLen - 2.2, lx, 3.84, iCz);
      m.box('emit', LITC ? LITC.emitB : 0xfff4d8, 0.14, 0.03, iLen - 2.2, 0, 3.85, iCz);
      if (iFront){
        // 운전실 뒤 격벽 (통로문)
        m.box('cabin', 0xdfe5e9, 2.5, 2.8, 0.08, 0, 2.5, -2.72);
        m.box('cabin', 0x8d979d, 0.8, 1.95, 0.05, 0, 2.05, -2.67);
        m.box('matte', 0x1c2226, 0.92, 0.08, 0.1, 0, 3.03, -2.67);
      }
      // 롱시트 (양쪽, 문 앞 공간 비움)
      for (const s of [-1, 1]){
        const segs = iFront ? [[-7.3, -3.5]] : [[-2.95, 2.95], [-7.0, -5.9], [5.9, 7.0]];
        for (const seg of segs){
          const len = seg[1] - seg[0], cz = (seg[1] + seg[0]) / 2;
          m.box('cabin', SEATC ? SEATC.base : st.seat, 0.50, 0.14, len, s * 1.02, 1.42, cz);
          m.box('cabin', SEATC ? SEATC.cushion : 0x3b7fb5, 0.46, 0.05, len, s * 1.02, 1.51, cz);
          m.box('cabin', SEATC ? SEATC.base : st.seat, 0.12, 0.44, len, s * 1.27, 1.64, cz);
          if (SEATC) m.box('cabin', SEATC.head, 0.135, 0.52, len * 0.94, s * 1.27, 2.07, cz);
          for (let k = -Math.floor(len/0.8); k <= Math.floor(len/0.8); k++) m.box('cabin', SEATC ? SEATC.divider : 0x2d5d82, 0.44, 0.04, 0.05, s * 1.02, 1.53, cz + k * 0.8);
        }
        // 스테인리스 입석 봉 · 손잡이 레일 · 스트랩
        for (const pz of (iFront ? [-3.66, -5.2] : [-3.62, -5.3, 3.62, 5.3])){
          m.cyl('metal', 0xd2d8dc, 0.028, 0.028, 2.72, 8, s * 0.60, 2.46, pz);
        }
        const rLen = iFront ? 4.4 : 7.2, rCz = iFront ? -5.6 : 0;
        m.box('metal', 0xd2d8dc, 0.04, 0.04, rLen, s * 0.94, 2.98, rCz);
        for (let k = 0; k * 0.8 <= rLen - 0.4; k++){
          const sz = rCz - rLen / 2 + 0.4 + k * 0.8;
          m.box('matte', 0x1e2327, 0.02, 0.2, 0.02, s * 0.94, 2.86, sz);
          m.box('cabin', 0xe6eaec, 0.035, 0.15, 0.13, s * 0.94, 2.69, sz);
        }
      }
      // 단말기/손잡이 기둥
      for (const pz of (iFront ? [-6.1] : [-6.1, 6.1])) m.cyl('metal', 0xd2d8dc, 0.028, 0.028, 2.72, 8, 0, 2.46, pz);
      // v3.7 객실 소품 (미니 테이블·카페 컵 / 천장 LED 무드등 / 화분·커튼)
      addCabinPropsToMerger(m, COS, { kind:'metro', W, L, floorY, topY, winZs: winZs.concat([-6.95, 6.95]), winY: 2.58, winH: 0.86, cabinZ: iFront ? [-8.35, -2.95] : [-8.35, 8.35], ci, nCars });
    }

    // ---------- 대차 · 바퀴 ----------
    for (const bz of [6.1, -6.1]) addBogie(m, { bz, axles: [bz - 0.85, bz + 0.85], r: 0.42, frameCol: 0x262b2f });

    // ---------- 언더프레임 장비 ----------
    m.box('matte', 0x2a2f33, 2.0, 0.42, 2.2, 0, 0.62, -1.9);
    m.box('matte', 0x2e3438, 2.0, 0.42, 2.2, 0, 0.62, 1.9);
    for (const ux of [-1.02, 1.02]){
      for (let k = 0; k < 6; k++) m.box('metal', 0x454c52, 0.03, 0.34, 0.1, ux, 0.62, -2.9 + k * 0.42);
      for (let k = 0; k < 6; k++) m.box('metal', 0x454c52, 0.03, 0.34, 0.1, ux, 0.62, 0.9 + k * 0.42);
    }
    m.box('matte', 0x333a3f, 1.3, 0.36, 1.0, 0.3, 0.64, 4.35);
    m.box('matte', 0x333a3f, 1.1, 0.3, 0.7, -0.4, 0.67, -4.5);
    addCylTo(m, 'metal', 0x6a7278, 0.125, 1.3, 10, 0.55, 0.52, -4.2, Math.PI / 2, 0, 0);   // 에어탱크
    addCylTo(m, 'metal', 0x6a7278, 0.10, 0.9, 10, -0.5, 0.54, 4.45, Math.PI / 2, 0, 0);
    // 케이블 배관 (길이 방향)
    for (const cx of [-0.35, 0.1, 0.55]) addCylTo(m, 'matte', 0x1b1e21, 0.035, 11.0, 6, cx, 0.44, 0, Math.PI / 2, 0, 0);
    // 배터리 박스
    m.box('matte', 0x383f44, 0.85, 0.34, 1.6, -0.55, 0.62, 2.9);

    // ---------- 도어 문짝 (인스턴스 1 드로우콜) ----------
    {
      const leaves = [];
      for (const s of [-1, 1]) for (const dz of [-doorZ, doorZ]) for (const k of [-1, 1]){
        leaves.push({ x: s * (W + 0.055), y: 2.07, z: dz + k * 0.37, baseZ: dz + k * 0.37, w: 0.05, h: 2.0, d: 0.74, dir: k, side: s });
      }
      const instArr = makeDoorInstances(car, doorMat, leaves);
      for (const d of instArr) doors.push(d);
      for (const dz of [-doorZ, doorZ]){ doorOffsets.push((ci + 0.5) * TRAIN_CAR_LEN - dz); doorOffsets.push((ci + 0.5) * TRAIN_CAR_LEN + dz); }
    }
    // 차호판 (양측면)
    for (const s of [-1, 1]){
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.23), numMat);
      plate.position.set(s * (W + 0.055), 3.52, 0.0);
      plate.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2; plate.userData.disposable = true;
      car.add(plate);
    }
    // 측면 로고 (부산교통공사) — 첫 칸에만
    for (const s of (isFront ? [-1, 1] : [])){
      const logo = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.14), TEX.btcMat);
      logo.position.set(s * (W + 0.056), 3.52, s > 0 ? 1.6 : -1.6);
      logo.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2; logo.userData.disposable = true;
      car.add(logo);
      const emblem = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.2), TEX.logoMat);
      emblem.position.set(s * (W + 0.056), 3.45, s > 0 ? 7.6 : -7.6);
      emblem.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2; emblem.userData.disposable = true;
      car.add(emblem);
    }

    // ---------- 앞/뒤 끝 면 (차체 마감) ----------
    // ※ 앞면은 운전실 카메라가 앞유리 구멍으로 밖을 보므로 가운데(유리 영역)는 열어 두고,
    //    외부·자유·출입문 시점에서는 frontDetails(전면 마스크)가 이 구멍을 완전히 덮는다.
    if (isFront){
      m.box('metal', st.body, 0.28, 3.05, 0.14, -1.21, 2.55, L + 0.02);
      m.box('metal', st.body, 0.28, 3.05, 0.14,  1.21, 2.55, L + 0.02);
      m.box('metal', st.body, 2.14, 1.15, 0.14, 0, 1.65, L + 0.02);
      m.box('metal', st.body, 2.2, 0.36, 0.14, 0, 3.92, L + 0.0);
    }
    if (isRear){
      m.box('metal', st.body, 2.7, 3.05, 0.14, 0, 2.56, -L - 0.02);
    }
    m.build(car, mats);
    // v3.7 꾸미기: 객실 소품 메시(행선지 전광판) + 외관 포인트 장식
    addCabinPropMeshes(car, COS, { topY, L, boardZs: isFront ? [[-2.78, Math.PI], [-8.42, 0]] : [[-8.42, 0], [8.42, Math.PI]] }, ledMat);
    addCarTrim(car, COS, { kind:'metro', W, L, roofTop, topY, floorY, ci, nCars, spoilerZ: isFront ? 4.3 : null });
  }

  // ---------- 차량 간 연결부 (자바라 아코디언 · 커플러) ----------
  {
    const gm = new Merger();
    for (let ci = 0; ci < nCars - 1; ci++){
      const bz = -(ci + 1) * TRAIN_CAR_LEN;
      for (let k = 0; k < 7; k++){
        const w2 = k % 2 ? 2.74 : 2.60;
        gm.box('matte', k % 2 ? 0x1c2024 : 0x2e3338, w2, 3.06 - (k % 2) * 0.05, 0.07, 0, 2.58, bz - 0.19 + k * 0.065);
      }
      gm.box('matte', 0x14181b, 2.76, 0.1, 0.5, 0, 4.14, bz);
      gm.box('matte', 0x1c2024, 0.42, 0.3, 0.62, 0, 0.86, bz);
      gm.box('metal', 0x4a5157, 0.26, 0.12, 0.3, 0, 0.86, bz);
    }
    gm.build(group);
  }

  // ---------- 앞/뒤 끝면 디테일 (운전실 시점에서는 숨김) ----------
  const frontGrp = new THREE.Group(); frontGrp.position.z = -0.5 * TRAIN_CAR_LEN;
  const rearGrp = new THREE.Group(); rearGrp.position.z = -(nCars - 0.5) * TRAIN_CAR_LEN;
  frontDetails.add(frontGrp); frontDetails.add(rearGrp);
  group.add(frontDetails);

  const fdF = new Merger();
  // 둥근 모서리 전면 마스크 (압출)
  {
    const mask = extrudePanel(2.80, 3.14, 0.34, 0.12, 0.035);
    fdF.put(mask, 'metal', st.body, 0, 2.58, L - 0.02);
    mask.dispose();
  }
  fdF.box('metal', st.stripe1, 2.64, 0.13, 0.05, 0, 1.62, L + 0.165);
  fdF.box('metal', st.stripe2, 2.64, 0.19, 0.05, 0, 1.84, L + 0.165);
  // 앞유리 베젤 + 유리
  fdF.box('matte', 0x12171b, 2.34, 1.12, 0.06, 0, 2.82, L + 0.155, -0.05, 0, 0);
  fdF.box('gloss', 0x18242e, 2.14, 0.94, 0.04, 0, 2.82, L + 0.19, -0.05, 0, 0);
  // 상부 LED 행선지 베젤 · 행선지 (별도 메시)
  fdF.box('matte', 0x0d1114, 1.34, 0.34, 0.06, 0, 3.62, L + 0.15);
  // 원형 헤드라이트 2구 × 좌우 (베젤 + 렌즈)
  for (const x of [-0.78, -1.04, 0.78, 1.04]){
    fdF.cyl('matte', 0x2b3136, 0.115, 0.115, 0.08, 12, x, 1.66, L + 0.14, Math.PI / 2, 0, 0);
    fdF.cyl('metal', 0xcfd6da, 0.10, 0.10, 0.03, 12, x, 1.66, L + 0.18, Math.PI / 2, 0, 0);
    fdF.cyl('emit', 0xfff3c6, 0.082, 0.082, 0.03, 12, x, 1.66, L + 0.195, Math.PI / 2, 0, 0);
  }
  for (const x of [-1.08, 1.08]) fdF.box('emit', 0xff7a2a, 0.085, 0.085, 0.05, x, 1.42, L + 0.17);   // 표지등
  // 입체 와이퍼 2개 (암 + 블레이드 + 피벗)
  for (const k of [-1, 1]){
    fdF.cyl('matte', 0x111417, 0.04, 0.04, 0.06, 8, k * 0.42, 2.52, L + 0.21, Math.PI / 2, 0, 0);
    fdF.box('matte', 0x14181b, 0.045, 0.66, 0.03, k * 0.56, 2.70, L + 0.225, 0, 0, k * 0.62);
    fdF.box('matte', 0x0f1215, 0.05, 0.5, 0.035, k * 0.76, 2.86, L + 0.235, 0, 0, k * 0.62);
    fdF.box('metal', 0x8b9398, 0.05, 0.1, 0.05, k * 0.70, 2.80, L + 0.24, 0, 0, k * 0.62);
  }
  // 사이드 미러 (암 + 하우징 + 거울)
  for (const k of [-1, 1]){
    fdF.box('matte', 0x24292e, 0.16, 0.05, 0.05, k * 1.42, 3.0, L + 0.14);
    fdF.box('metal', st.body, 0.1, 0.3, 0.18, k * 1.52, 2.95, L + 0.22);
    fdF.box('gloss', 0x9fc4dc, 0.02, 0.24, 0.14, k * 1.50, 2.95, L + 0.225);
  }
  // 그래브 레일(손잡이) 좌우
  for (const k of [-1, 1]){
    fdF.cyl('metal', 0xd0d5d8, 0.026, 0.026, 1.15, 8, k * 1.17, 2.5, L + 0.21);
    fdF.box('matte', 0x2a2f33, 0.22, 0.05, 0.06, k * 1.08, 3.08, L + 0.2);
    fdF.box('matte', 0x2a2f33, 0.22, 0.05, 0.06, k * 1.08, 1.92, L + 0.2);
  }
  // 스커트(배장기) + 범퍼 + 하단 경사판 + 커플러
  fdF.box('matte', 0x2a3035, 2.6, 0.52, 0.18, 0, 0.72, L + 0.12);
  fdF.box('metal', 0xb2b9bd, 2.66, 0.08, 0.22, 0, 1.0, L + 0.13);
  fdF.box('matte', 0x40474d, 2.36, 0.09, 0.78, 0, 0.44, L + 0.3, 0.42, 0, 0);
  fdF.box('matte', 0x2b3034, 0.26, 0.24, 0.55, 0, 0.63, L + 0.42);
  fdF.box('matte', 0x3a4045, 0.44, 0.3, 0.22, 0, 0.63, L + 0.78);
  fdF.cyl('metal', 0x6b7379, 0.075, 0.075, 0.34, 8, 0, 0.63, L + 0.8, 0, 0, Math.PI / 2);
  for (const k of [-1, 1]){
    fdF.strut('matte', 0x191c1f, k * 0.2, 0.9, L + 0.14, k * 0.34, 0.34, L + 0.52, 0.045, 0.045);
    fdF.box('metal', 0x8b9298, 0.08, 0.08, 0.08, k * 0.34, 0.33, L + 0.53);
  }
  fdF.build(frontGrp, mats);

  // LED 행선지 발광
  const led = new THREE.Mesh(new THREE.PlaneGeometry(1.22, 0.28), frontLedMat);
  led.position.set(0, 3.62, L + 0.185); led.userData.disposable = true; frontGrp.add(led);
  // 전면 부산 도시철도 로고
  const logo = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.26), TEX.logoMat);
  logo.position.set(0, 2.06, L + 0.185); logo.userData.disposable = true; frontGrp.add(logo);
  const btcF = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.155), TEX.btcMat);
  btcF.position.set(0, 3.28, L + 0.185); btcF.userData.disposable = true; frontGrp.add(btcF);
  // 헤드라이트 글로우
  for (const x of [-0.91, 0.91]){
    const gl = new THREE.Mesh(G_PLANE, glowMat); gl.scale.set(1.2, 1.2, 1); gl.position.set(x, 1.66, L + 0.24); frontGrp.add(gl);
  }

  // 뒷면 (후미등 하우징 + 뒷유리 + 스커트 + 커플러)
  const fdR = new Merger();
  fdR.box('matte', 0x14181b, 2.34, 1.04, 0.05, 0, 2.78, -L - 0.13);
  fdR.box('gloss', 0x18242e, 2.12, 0.86, 0.04, 0, 2.78, -L - 0.15);
  for (const x of [-0.86, 0.86]){
    fdR.cyl('matte', 0x30363b, 0.11, 0.11, 0.06, 10, x, 1.8, -L - 0.145, Math.PI / 2, 0, 0);
    fdR.cyl('emit', 0xff2a22, 0.085, 0.085, 0.03, 10, x, 1.8, -L - 0.175, Math.PI / 2, 0, 0);
  }
  fdR.box('metal', st.stripe1, 2.6, 0.13, 0.05, 0, 1.62, -L - 0.13);
  fdR.box('metal', st.stripe2, 2.6, 0.19, 0.05, 0, 1.84, -L - 0.13);
  fdR.box('matte', 0x2a3035, 2.56, 0.46, 0.16, 0, 0.73, -L - 0.08);
  fdR.box('matte', 0x2b3034, 0.26, 0.24, 0.5, 0, 0.63, -L - 0.34);
  fdR.box('matte', 0x3a4045, 0.42, 0.28, 0.2, 0, 0.63, -L - 0.66);
  for (const k of [-1, 1]) fdR.strut('matte', 0x191c1f, k * 0.2, 0.9, -L - 0.12, k * 0.3, 0.36, -L - 0.44, 0.045, 0.045);
  fdR.build(rearGrp, mats);

  // 접지 그림자 (전 차량 병합 1 드로우콜)
  addTrainShadows(group, nCars, 4.6, 20.5);

  return { group, frontDetails, doors, doorMat, length: nCars * TRAIN_CAR_LEN, kind: kindKey, nCars, textures: [T.ledTex, T.frontLedTex], doorOffsets, style: 'metro' };
}

/* ============================================================
   ② 무궁화호 — 코레일 8200호대 전기기관차 + 객차 편성 (지하철과 완전 별개)
   ============================================================ */
function _brandTex(w, h, draw){ return cvsTex(w, h, draw); }
function makeKorailSideTex(num){
  return _brandTex(1024, 256, (g,w,h) => {
    g.clearRect(0,0,w,h);
    // KORAIL 워드마크 (파랑 + 빨강 스윕)
    g.fillStyle = '#0054A6'; g.font = "900 150px 'Barlow Condensed', Pretendard, sans-serif"; g.textAlign='left'; g.textBaseline='middle';
    g.fillText('KORAIL', 20, 96);
    g.fillStyle = '#D62631'; g.fillRect(26, 176, 330, 16);
    g.fillStyle = '#0054A6'; g.fillRect(26, 200, 230, 10);
    // 차호
    g.fillStyle = '#123c6a'; g.font = "900 170px 'Barlow Condensed', Pretendard, sans-serif"; g.textAlign='right';
    g.fillText(String(num), w - 30, 110);
    g.fillStyle = '#0054A6'; g.font = "700 44px Pretendard, 'Noto Sans CJK KR', sans-serif"; g.textAlign='right';
    g.fillText('전기기관차', w - 30, 208);
  });
}
function makeKtxSideTex(text){
  return _brandTex(512, 128, (g,w,h) => {
    g.clearRect(0,0,w,h);
    g.fillStyle = '#0b3f80'; g.font = "900 110px 'Barlow Condensed', Pretendard, sans-serif"; g.textAlign='left'; g.textBaseline='middle';
    g.fillText(text, 10, 66);
    g.fillStyle = '#c8102e'; g.fillRect(12, 110, 150, 10);
  });
}

function buildMugConsist(kindKey, st, opts){
  opts = opts || {};
  const nCars = opts.cars || consistCars(kindKey);
  const dest = opts.dest || '동대구';
  const COS = cosFor(opts);
  st = themedStyle(st, COS.livery);
  const SEATC = SEAT_THEMES[COS.seat] || null;
  const LITC = LIGHT_THEMES[COS.light] || null;
  const group = new THREE.Group();
  const frontDetails = new THREE.Group();
  const doors = [];
  const doorOffsets = [];
  const T = makeTrainMaterials(kindKey, st, dest);
  tintGlassForTheme(T, COS.light);
  const { doorMat, glassMat, hvacMat, numMat, ledMat, glowMat, mats } = T;
  const TH = LIVERY_THEMES[COS.livery];
  const BLUE = TH ? TH.stripe : 0x0054a6, RED = TH ? TH.stripe2 : 0xd62631, DARK = 0x2b3136, ROOFG = 0x9aa2a8;

  /* ---------- 0번 칸: EL8200 전기기관차 (지멘스 유로스프린터 ES64F · Bo'Bo' · 흰색/코레일 블루+레드) ---------- */
  {
    const car = new THREE.Group();
    car.position.z = -0.5 * TRAIN_CAR_LEN;
    group.add(car);
    const m = new Merger();
    const Lb = 8.8, W = 1.47, floorY = 0.78, topY = 3.62, roofY0 = 3.60, roofRise = 0.30, roofTop = roofY0 + roofRise; // roofTop 3.90
    const bottomY = 0.55;

    // ---- 측면 차체 (매끈한 도장면 스킨) ----
    for (const s of [-1, 1]){
      const wx = s * (W - 0.045);
      m.skinBox('skin', st.body, 0.09, topY - floorY, Lb * 2 - 0.1, wx, (topY + floorY) / 2, 0, 0,0,0, 0.5);
      const sx = s * (W + 0.012);
      // 하단부: 코레일 블루 밴드 → 흰 구분선 → 레드 스트라이프 → 얇은 블루 라인
      m.box('gloss', BLUE, 0.05, 0.55, Lb * 2 - 0.16, sx, 1.225, 0);
      m.box('gloss', 0xf6f8fa, 0.052, 0.055, Lb * 2 - 0.16, sx, 1.53, 0);
      m.box('gloss', RED, 0.054, 0.18, Lb * 2 - 0.16, sx, 1.65, 0);
      m.box('gloss', BLUE, 0.052, 0.055, Lb * 2 - 0.16, sx, 1.77, 0);
      // 하부 스커트
      m.box('matte', DARK, 0.12, 0.34, Lb * 2 - 0.12, s * (W - 0.16), 0.58, 0);
      m.box('metal', 0x7f878d, 0.1, 0.07, Lb * 2 - 0.12, s * (W - 0.06), 0.81, 0);
      // 기계실 방열 루버 3기 (짙은 그릴 + 수평 슬랫 + 상하 프레임)
      for (const gz of [-5.8, -2.2, 1.4]){
        m.box('matte', 0x1a2025, 0.05, 1.18, 2.56, sx, 2.72, gz);
        for (let k = 0; k < 7; k++) m.box('metal', 0x59626a, 0.065, 0.055, 2.44, sx + s * 0.004, 2.22 + k * 0.165, gz);
        m.box('metal', 0x9aa2a8, 0.07, 0.06, 2.64, sx + s * 0.002, 3.35, gz);
        m.box('metal', 0x9aa2a8, 0.07, 0.06, 2.64, sx + s * 0.002, 2.09, gz);
      }
      // 기계실 작은 점검창 (루버 사이)
      for (const gz of [-4.0]){
        m.box('gloss', 0x16222c, 0.045, 0.5, 0.7, sx, 3.0, gz);
        m.box('metal', 0xb9c0c5, 0.055, 0.05, 0.78, sx, 3.27, gz);
        m.box('metal', 0xb9c0c5, 0.055, 0.05, 0.78, sx, 2.73, gz);
      }
      // 운전실 측면 창 (2개) + 몰딩
      for (const wz of [6.55, 7.75]){
        const ww = wz > 7 ? 0.72 : 1.0;
        m.box('glass', 0xffffff, 0.036, 0.72, ww, s * (W + 0.012), 3.0, wz);
        m.box('matte', 0x141a1f, 0.05, 0.06, ww + 0.12, s * (W + 0.016), 3.39, wz);
        m.box('matte', 0x141a1f, 0.05, 0.06, ww + 0.12, s * (W + 0.016), 2.61, wz);
        m.box('matte', 0x141a1f, 0.05, 0.84, 0.06, s * (W + 0.016), 3.0, wz - ww / 2 - 0.055);
        m.box('matte', 0x141a1f, 0.05, 0.84, 0.06, s * (W + 0.016), 3.0, wz + ww / 2 + 0.055);
      }
      // 기관사 승강문 (운전실 뒤 z=4.6)
      m.box('metal', 0xe4e9ed, 0.05, 2.3, 0.88, s * (W + 0.008), 1.98, 4.6);
      m.box('glass', 0xffffff, 0.03, 0.6, 0.52, s * (W + 0.03), 2.86, 4.6);
      m.box('matte', 0x141a1f, 0.05, 0.06, 0.62, s * (W + 0.032), 3.21, 4.6);
      m.box('matte', 0x141a1f, 0.05, 0.06, 0.62, s * (W + 0.032), 2.51, 4.6);
      m.box('matte', 0x141a1f, 0.05, 2.34, 0.05, s * (W + 0.032), 1.98, 4.14);
      m.box('matte', 0x141a1f, 0.05, 2.34, 0.05, s * (W + 0.032), 1.98, 5.06);
      m.cyl('metal', 0xd2d8dc, 0.024, 0.024, 1.5, 8, s * (W + 0.075), 2.0, 4.9);
      for (const hz of [4.26, 4.94]){ m.box('metal', 0xd2d8dc, 0.09, 0.04, 0.045, s * (W + 0.062), 2.72, hz); m.box('metal', 0xd2d8dc, 0.09, 0.04, 0.045, s * (W + 0.062), 1.28, hz); }
      // 승강 발판
      m.box('metal', 0x929aa0, 0.2, 0.05, 0.95, s * (W + 0.07), 0.86, 4.6);
      for (const hz of [4.14, 5.06]) m.box('metal', 0xd2d8dc, 0.06, 0.24, 0.05, s * (W + 0.11), 0.66, hz);
    }

    // ---- 바닥 · 지붕 (곡면 숄더 아치) ----
    m.box('matte', 0x8f979c, 2.62, 0.08, Lb * 2 - 0.1, 0, floorY - 0.03, 0);
    m.box('matte', 0x2a2f33, 2.6, 0.16, Lb * 2 - 0.1, 0, 0.62, 0);
    {
      const roof = roofArchGeometry(W + 0.015, roofY0, roofRise, -Lb + 0.02, Lb - 0.02, 12, 0.5, 0.5);
      m.add(roof, 'roofskin', st.roof, new THREE.Matrix4()); roof.dispose();
    }
    // 지붕 장비: 저상 덕트 2열 + 팬터그래프 2기 + 절연 애자 + 경적 + 안테나
    m.box('matte', 0xaeb5bb, 1.15, 0.14, 8.4, 0, roofTop + 0.05, -2.6);
    for (let k = 0; k < 9; k++) m.box('matte', 0x6c757c, 1.19, 0.03, 0.12, 0, roofTop + 0.125, -6.6 + k * 0.95);
    addPantograph(m, 0, roofTop + 0.04, 0.9, 0x9aa2a8);
    addPantograph(m, 0, roofTop + 0.04, -5.6, 0x9aa2a8);
    for (const pz of [0.9, -5.6]) for (const ix of [-0.52, 0.52]) for (let k = 0; k < 3; k++) m.cyl('matte', 0x7a5642, 0.095, 0.105, 0.06, 8, ix, roofTop + 0.16 + k * 0.075, pz + 0.8);
    // (운전실 지붕 앞 경적은 납짝한 소형 하우징으로 대체 — 크기/대비 최소화)
    m.box('matte', 0x9aa2a8, 0.5, 0.07, 0.22, 0, roofTop + 0.06, 7.95);
    m.cyl('metal', 0x9aa1a6, 0.022, 0.022, 1.05, 6, -0.9, roofTop + 0.5, -7.4); m.sph('matte', 0x30363b, 0.05, -0.9, roofTop + 1.02, -7.4);
    m.cyl('metal', 0x9aa1a6, 0.022, 0.022, 0.85, 6, 0.85, roofTop + 0.4, 2.6);

    // ---- 대차 2기 (Bo'Bo' 2축) + 언더프레임 ----
    for (const bz of [4.9, -4.9]) addBogie(m, { bz, axles: [bz - 1.35, bz + 1.35], r: 0.55, frameCol: 0x22272b, wheelCol: 0x434a50 });
    m.box('matte', 0x2c3237, 2.1, 0.46, 2.8, 0, 0.6, -0.6);                 // 주변압기
    for (const ux of [-1.05, 1.05]) for (let k = 0; k < 5; k++) m.box('metal', 0x4b535a, 0.035, 0.36, 0.1, ux, 0.6, -1.8 + k * 0.5);
    addCylTo(m, 'metal', 0x6a7278, 0.14, 1.6, 10, 0.55, 0.42, 2.0, Math.PI / 2, 0, 0);   // 공기탱크
    addCylTo(m, 'metal', 0x6a7278, 0.12, 1.2, 10, -0.55, 0.42, 2.0, Math.PI / 2, 0, 0);
    m.box('matte', 0x363d42, 0.95, 0.34, 1.5, -0.5, 0.56, -2.6);            // 배터리함
    m.box('matte', 0x333a3f, 1.3, 0.3, 1.0, 0.4, 0.6, 2.9);
    for (const cx of [-0.3, 0.25]) addCylTo(m, 'matte', 0x1b1e21, 0.035, 7.4, 6, cx, 0.36, 0, Math.PI / 2, 0, 0);

    // ---- 기관차 끝 마감 (뒤쪽 끝벽 + 가운데 통로문) ----
    m.box('metal', st.body, 2.86, topY - floorY + 0.1, 0.14, 0, (topY + floorY) / 2, -Lb + 0.08);
    m.box('matte', 0x2a3035, 0.92, 2.0, 0.1, 0, 1.95, -Lb + 0.01);
    m.box('matte', 0x1c2125, 2.5, 0.32, 0.1, 0, 0.72, -Lb + 0.1);

    m.build(car, mats);
    // v3.7 꾸미기: EL8200 기관차 외관 포인트 장식 (스포일러는 기관차 지붕에)
    addCarTrim(car, COS, { kind:'mug', W, L: Lb, roofTop, topY, floorY: 0.78, ci: 0, nCars, spoilerZ: 5.9 });

    // ---- 측면 차호판 · KORAIL 브랜드 (별도 메시) ----
    const brandTex = makeKorailSideTex('8200'); T._extra = T._extra || []; T._extra.push(brandTex);
    const brandMat = new THREE.MeshBasicMaterial({ map: brandTex, transparent: true });
    for (const s of [-1, 1]){
      const b = new THREE.Mesh(new THREE.PlaneGeometry(1.32, 0.33), brandMat);
      b.position.set(s * (W + 0.066), 3.02, 3.42);
      b.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2; b.userData.disposable = true; car.add(b);
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.16), numMat);
      plate.position.set(s * (W + 0.07), 1.92, 6.55);
      plate.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2; plate.userData.disposable = true; car.add(plate);
    }

    // ---- 8200 전면 (운전실 마스크 · 2분할 전면 유리 · 상부 전조등 + 하부 쌍등 · 배장기/커플러) ----
    const fz = Lb;
    const mf = new Merger();
    const frontGrp = new THREE.Group(); frontGrp.position.z = -0.5 * TRAIN_CAR_LEN; frontDetails.add(frontGrp);
    // 차체 전면 백업 벽 (어떤 각도에서도 뚫림 없음)
    mf.box('metal', st.body, 2.9, topY - 0.5, 0.18, 0, (topY + 0.55) / 2, fz - 0.10);
    // 하부 블루 밴드 + 레드 스트라이프 (전면)
    mf.box('gloss', BLUE, 2.9, 0.55, 0.06, 0, 1.225, fz - 0.005);
    mf.box('gloss', 0xf6f8fa, 2.9, 0.055, 0.062, 0, 1.53, fz - 0.004);
    mf.box('gloss', RED, 2.9, 0.18, 0.064, 0, 1.65, fz - 0.003);
    mf.box('gloss', BLUE, 2.9, 0.055, 0.062, 0, 1.77, fz - 0.004);
    // 상부 경사 전면 (기울기 -0.14) : 어두운 마스크 + 2분할 전면 유리
    mf.box('gloss', 0x1a2531, 2.5, 1.2, 0.07, 0, 2.95, fz - 0.10, -0.14, 0, 0);
    for (const s of [-1, 1]){
      mf.box('glass', 0xffffff, 1.04, 0.88, 0.05, s * 0.56, 2.97, fz - 0.035, -0.14, 0, 0);
      mf.box('matte', 0x0d1114, 1.1, 0.07, 0.06, s * 0.56, 3.42, fz - 0.055, -0.14, 0, 0);
      mf.box('matte', 0x0d1114, 1.1, 0.07, 0.06, s * 0.56, 2.52, fz - 0.055, -0.14, 0, 0);
      mf.box('matte', 0x0d1114, 0.07, 0.96, 0.06, s * 1.12, 2.97, fz - 0.055, -0.14, 0, 0);
    }
    mf.box('metal', st.body, 0.14, 0.96, 0.075, 0, 2.97, fz - 0.05, -0.14, 0, 0);   // 중앙 기둥
    // 운전실 지붕 앞 슬로프 카울
    mf.box('metal', st.body, 2.86, 0.2, 1.0, 0, 3.68, fz - 0.45, 0.18, 0, 0);
    mf.box('metal', st.body, 2.8, 0.16, 0.5, 0, 3.63, fz - 0.06, 0.18, 0, 0);
    // 와이퍼 2기
    for (const s of [-1, 1]){
      mf.box('matte', 0x14181b, 0.045, 0.58, 0.03, s * 0.44, 2.96, fz + 0.005, -0.14, 0, s * 0.58);
      mf.box('matte', 0x0d1013, 0.05, 0.42, 0.034, s * 0.58, 3.08, fz + 0.012, -0.14, 0, s * 0.58);
    }
    // 상부 전조등 1구 (지붕 앞 중앙 하우징 + 렌즈)
    mf.box('metal', st.body, 0.62, 0.28, 0.5, 0, 3.96, fz - 0.62);
    mf.box('matte', 0x20262b, 0.4, 0.24, 0.06, 0, 3.96, fz - 0.36);
    mf.cyl('metal', 0xcfd6da, 0.11, 0.11, 0.04, 12, 0, 3.96, fz - 0.325, Math.PI / 2, 0, 0);
    mf.cyl('emit', 0xfff5cc, 0.09, 0.09, 0.035, 12, 0, 3.96, fz - 0.305, Math.PI / 2, 0, 0);
    // 하부 좌우 쌍등 전조등 (2구 × 양측) + 적색 표지등
    for (const s of [-1, 1]){
      for (const dx of [0.82, 1.1]){
        mf.box('matte', 0x20262b, 0.3, 0.27, 0.06, s * dx, 2.08, fz - 0.005);
        mf.cyl('metal', 0xcfd6da, 0.108, 0.108, 0.04, 12, s * dx, 2.08, fz + 0.03, Math.PI / 2, 0, 0);
        mf.cyl('emit', 0xfff3c6, 0.09, 0.09, 0.035, 12, s * dx, 2.08, fz + 0.05, Math.PI / 2, 0, 0);
      }
      mf.box('emit', 0xff5a3a, 0.11, 0.11, 0.05, s * 1.33, 2.08, fz + 0.01);
      // 크롬 핸드레일
      mf.cyl('metal', 0xd2d8dc, 0.026, 0.026, 1.55, 8, s * 1.38, 2.35, fz + 0.075);
      mf.box('metal', 0xd2d8dc, 0.1, 0.04, 0.07, s * 1.34, 3.1, fz + 0.06);
      mf.box('metal', 0xd2d8dc, 0.1, 0.04, 0.07, s * 1.34, 1.6, fz + 0.06);
    }
    // 전면 차호판 (8200)
    {
      const fp = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.24), numMat);
      fp.position.set(0, 2.36, fz + 0.033); fp.rotation.x = -0.14; fp.userData.disposable = true; frontGrp.add(fp);
    }
    // 안티클라임 + 대형 스커트(배장기) + 경사판 + 커플러 + 공기호스
    mf.box('matte', DARK, 2.94, 0.62, 0.28, 0, 0.52, fz - 0.04);
    mf.box('metal', 0x8f979c, 2.94, 0.09, 0.3, 0, 0.86, fz - 0.03);
    mf.box('matte', 0x3a4147, 2.55, 0.09, 1.0, 0, 0.24, fz + 0.28, 0.36, 0, 0);
    for (const s of [-1, 1]) mf.box('matte', 0x343b41, 0.22, 0.7, 0.4, s * 1.3, 0.52, fz + 0.02);
    mf.box('matte', 0x24292d, 0.3, 0.28, 0.62, 0, 0.56, fz + 0.32);
    mf.box('matte', 0x3a4045, 0.52, 0.36, 0.26, 0, 0.56, fz + 0.72);
    mf.cyl('metal', 0x6b7379, 0.085, 0.085, 0.32, 8, 0, 0.56, fz + 0.74, 0, 0, Math.PI / 2);
    for (const s of [-1, 1]){
      mf.strut('matte', 0x191c1f, s * 0.5, 0.62, fz + 0.3, s * 0.62, 0.34, fz + 0.5, 0.05, 0.05);
      mf.cyl('matte', 0x14181b, 0.035, 0.035, 0.72, 6, s * 0.24, 0.68, fz + 0.36, 0.35, 0, s * 0.18);
      mf.cyl('metal', 0xb9c0c5, 0.045, 0.045, 0.12, 6, s * 0.24, 0.38, fz + 0.47);
    }
    mf.build(frontGrp, mats);

    // 헤드라이트 글로우 (전면)
    for (const s of [-1, 1]){
      const gl = new THREE.Mesh(G_PLANE, glowMat); gl.scale.set(0.62, 0.46, 1); gl.position.set(s * 0.96, 2.08, fz + 0.09); frontGrp.add(gl);
    }
    { const gl2 = new THREE.Mesh(G_PLANE, glowMat); gl2.scale.set(0.34, 0.34, 1); gl2.position.set(0, 3.96, fz - 0.27); frontGrp.add(gl2); }
  }

  /* ---------- 1..n-1번 칸: 무궁화호 객차 (양끝에만 출입문 · 6창 · 파랑/빨강 리버리) ---------- */
  for (let ci = 1; ci < nCars; ci++){
    const car = new THREE.Group();
    car.position.z = -(ci + 0.5) * TRAIN_CAR_LEN;
    group.add(car);
    const m = new Merger();
    const L = 8.8, W = 1.45, floorY = 0.86, topY = 3.72, roofY0 = 3.70, roofRise = 0.34, roofTop = roofY0 + roofRise;
    const endZ = L - 1.15;            // 양끝 출입문 중심
    const doorW = 0.76;

    for (const s of [-1, 1]){
      const wx = s * (W - 0.045);
      // v3.3: 창 개구부를 진짜로 뚫어(아래·위 띠 + 기둥) 유리 너머로 객실 내부가 보이게
      const WY0 = 2.5, WY1 = 3.3, zHalf = endZ - doorW / 2;
      m.skinBox('skin', st.body, 0.09, WY0 - floorY, zHalf * 2, wx, (WY0 + floorY) / 2, 0, 0,0,0, 0.5);
      m.skinBox('skin', st.body, 0.09, topY - WY1, zHalf * 2, wx, (WY1 + topY) / 2, 0, 0,0,0, 0.5);
      for (const pl of [[-7.27, -6.85], [-5.25, -4.45], [-2.85, -2.05], [-0.45, 0.45], [2.05, 2.85], [4.45, 5.25], [6.85, 7.27]]){
        m.skinBox('skin', st.body, 0.09, WY1 - WY0, pl[1] - pl[0], wx, 2.9, (pl[0] + pl[1]) / 2, 0,0,0, 0.5);
      }
      for (const ez of [-endZ, endZ]){
        m.skinBox('skin', st.body, 0.09, topY - 3.0, doorW + 0.04, wx, (topY + 3.0) / 2, ez, 0,0,0, 0.5);
        m.skinBox('skin', st.body, 0.09, 0.34, doorW + 0.04, wx, floorY + 0.17, ez, 0,0,0, 0.5);
        const outer = L - (endZ + doorW/2);
        if (outer > 0.05) m.skinBox('skin', st.body, 0.09, topY - floorY, outer, wx, (topY + floorY) / 2, s0sign(ez, endZ + doorW/2 + outer/2), 0,0,0, 0.5);
      }
      const sx = s * (W + 0.024);
      // 리버리: 창 아래 네이비 블루 + 선명한 코레일 레드 띠 + 하단 얇은 블루
      m.box('gloss', BLUE, 0.05, 0.17, L * 2 - 0.1, sx, 2.06, 0);
      m.box('gloss', RED, 0.055, 0.2, L * 2 - 0.1, sx, 2.245, 0);
      m.box('gloss', 0xf7f9fa, 0.056, 0.045, L * 2 - 0.1, sx, 2.165, 0);
      m.box('gloss', BLUE, 0.05, 0.1, L * 2 - 0.1, sx, 1.02, 0);
      m.box('matte', DARK, 0.1, 0.3, L * 2 - 0.1, s * (W - 0.16), 0.62, 0);
      // 여객용 창문 6개 (투시 유리 — 내부가 보임)
      const wZs = [-6.05, -3.65, -1.25, 1.25, 3.65, 6.05];
      for (const wz of wZs){
        m.box('glass', 0xffffff, 0.02, 0.8, 1.6, s * (W - 0.008), 2.9, wz);
        m.box('matte', 0x182026, 0.055, 0.1, 1.8, sx, 2.46, wz);
        m.box('matte', 0x182026, 0.055, 0.1, 1.8, sx, 3.34, wz);
        m.box('matte', 0x182026, 0.056, 0.98, 0.1, sx, 2.9, wz - 0.85);
        m.box('matte', 0x182026, 0.056, 0.98, 0.1, sx, 2.9, wz + 0.85);
        m.box('metal', 0xc9d0d5, 0.062, 0.045, 1.82, sx, 2.4, wz);
        m.box('gloss', 0x27333d, 0.03, 0.11, 0.9, sx + s * 0.006, 3.27, wz);
      }
      // 양끝 출입문 프레임 · 계단 · 손잡이
      for (const ez of [-endZ, endZ]){
        m.box('matte', 0x1b2228, 0.1, 2.3, 0.07, sx, 2.0, ez - doorW/2 - 0.03);
        m.box('matte', 0x1b2228, 0.1, 2.3, 0.07, sx, 2.0, ez + doorW/2 + 0.03);
        m.box('matte', 0x1b2228, 0.1, 0.08, doorW + 0.12, sx, 3.13, ez);
        m.box('metal', 0x8b9398, 0.34, 0.06, doorW + 0.16, s * (W + 0.1), 0.72, ez);
        m.box('matte', 0xe6b93a, 0.34, 0.02, 0.07, s * (W + 0.1), 0.755, ez - doorW/2 - 0.04);
        m.box('metal', 0x8b9398, 0.26, 0.06, doorW + 0.06, s * (W + 0.21), 0.44, ez);
        m.cyl('metal', 0xd2d8dc, 0.024, 0.024, 1.05, 8, s * (W + 0.19), 2.05, ez + doorW/2 + 0.14);
        m.box('metal', 0xd2d8dc, 0.12, 0.035, 0.04, s * (W + 0.13), 2.58, ez + doorW/2 + 0.14);
        m.box('metal', 0xd2d8dc, 0.12, 0.035, 0.04, s * (W + 0.13), 1.52, ez + doorW/2 + 0.14);
        m.box('metal', 0x123c6a, 0.05, 0.16, 0.5, sx, 3.27, ez);
        m.box('emit', 0x53e07a, 0.04, 0.05, 0.16, sx + s * 0.01, 3.46, ez);
      }
    }
    // 바닥 · 지붕
    m.box('matte', 0x8f979c, 2.6, 0.07, L * 2 - 0.1, 0, floorY - 0.02, 0);
    m.box('matte', 0x2b3034, 2.6, 0.12, L * 2 - 0.1, 0, 0.54, 0);
    {
      const roof = roofArchGeometry(W + 0.02, roofY0, roofRise, -L + 0.03, L - 0.03, 12, 0.5, 0.5);
      m.add(roof, 'roofskin', st.roof, new THREE.Matrix4()); roof.dispose();
    }
    for (const rx of [-0.7, 0.7]) m.box('metal', st.rib, 0.045, 0.025, L * 2 - 0.3, rx, roofTop + 0.03, 0);
    for (const hz of [3.6, -3.6]) addHvac(m, roofTop - 0.07, hz, 2.6, 1.3);
    m.box('metal', 0x8d949a, 0.18, 0.07, L * 2 - 0.4, 0, roofTop - 0.02, 0);
    for (const vz of [-6.2, -2.4, 2.4, 6.2]){ m.cyl('metal', 0x8f979c, 0.18, 0.2, 0.14, 10, 0, roofTop + 0.02, vz); m.sph('metal', 0x8f979c, 0.18, 0, roofTop + 0.1, vz, 1, 0.6, 1); }

    // ---------- 객실 내부 ----------
    m.box('cabin', LITC ? LITC.floor : 0x77828a, 2.56, 0.05, L * 2 - 0.2, 0, floorY + 0.03, 0);
    m.box('cabin', LITC ? LITC.ceil : 0xe6ecf0, 2.56, 0.05, L * 2 - 0.2, 0, topY - 0.14, 0);
    for (const s of [-1, 1]){
      m.box('cabin', LITC ? LITC.wall : 0xd9dfe3, 0.03, 0.78, L * 2 - 0.2, s * (W - 0.11), 1.42, 0);
      m.box('cabin', LITC ? LITC.wall : 0xd9dfe3, 0.03, 0.55, L * 2 - 0.2, s * (W - 0.11), 3.52, 0);
    }
    for (const lx of [-0.55, 0.55]) m.box('emit', LITC ? LITC.emitA : 0xfffbe8, 0.2, 0.04, L * 1.7, lx, topY - 0.18, 0);
    for (let row = -3; row <= 3; row++){
      const rz = row * 1.95;
      if (Math.abs(rz) > 6.4) continue;
      for (const s of [-1, 1]){
        for (const d of [-0.34, 0.34]){
          m.box('cabin', SEATC ? SEATC.base : 0x2e6b57, 0.62, 0.13, 0.56, s * 0.78, 1.42, rz + d);
          m.box('cabin', SEATC ? SEATC.cushion : 0x3a8770, 0.6, 0.05, 0.52, s * 0.78, 1.50, rz + d);
          m.box('cabin', SEATC ? SEATC.base : 0x2e6b57, 0.62, 0.5, 0.1, s * 0.78, 1.7, rz + d + (d > 0 ? 0.29 : -0.29));
          m.box('cabin', SEATC ? SEATC.head : 0xe4e8ea, 0.5, 0.18, 0.03, s * 0.78, 1.86, rz + d + (d > 0 ? 0.34 : -0.34));
          if (SEATC) m.box('cabin', SEATC.head, 0.5, 0.78, 0.06, s * 0.78, 2.35, rz + d + (d > 0 ? 0.36 : -0.36));
        }
      }
      m.box('cabin', 0x6d777d, 0.36, 0.06, 0.9, 0, 1.1, rz);
    }
    // v3.7 객실 소품
    addCabinPropsToMerger(m, COS, { kind:'mug', W, L, floorY, topY, winZs: [-6.05, -3.65, -1.25, 1.25, 3.65, 6.05], winY: 2.9, winH: 0.8, cabinZ: [-8.3, 8.3], ci, nCars });
    for (const ez of [-7.4, 7.4]){
      m.box('cabin', 0xb9c3c9, 0.9, 2.4, 0.08, 0, 2.1, ez - Math.sign(ez) * 0.4);
      m.box('cabin', 0x5c666c, 0.62, 1.95, 0.04, 0, 2.05, ez - Math.sign(ez) * 0.34);
    }
    for (const pz of [-6.6, 6.6]) m.cyl('metal', 0xd2d8dc, 0.026, 0.026, 2.7, 8, 0, 2.48, pz);

    // ---------- 객차 양끝 끝벽 (속이 비쳐 보이는 구멍 0 — 가운데 통로문) ----------
    for (const ez of [-L + 0.06, L - 0.06]){
      const sgn = Math.sign(ez);
      m.box('metal', st.body, 1.02, topY - floorY, 0.12, -0.92, (topY + floorY) / 2, ez);
      m.box('metal', st.body, 1.02, topY - floorY, 0.12, 0.92, (topY + floorY) / 2, ez);
      m.box('metal', st.body, 0.84, topY - 2.96, 0.12, 0, (topY + 2.96) / 2, ez);
      m.box('metal', st.body, 2.86, 0.22, 0.12, 0, floorY + 0.1, ez);
      m.box('matte', 0x2a3035, 0.84, 2.08, 0.09, 0, 1.95, ez + sgn * 0.03);
      m.box('glass', 0xffffff, 0.5, 0.5, 0.04, 0, 2.4, ez + sgn * 0.085);
      m.box('matte', 0x1c2125, 2.5, 0.32, 0.1, 0, 0.72, ez);
    }

    // ---------- 대차 · 언더프레임 ----------
    for (const bz of [5.9, -5.9]) addBogie(m, { bz, axles: [bz - 1.0, bz + 1.0], r: 0.45, frameCol: 0x262b2f });
    m.box('matte', 0x2c3237, 1.9, 0.4, 2.2, 0, 0.62, 0);
    addCylTo(m, 'metal', 0x6a7278, 0.12, 1.4, 10, 0.5, 0.5, 2.6, Math.PI / 2, 0, 0);

    // ---------- 양끝 출입문 문짝 (인스턴스 1 드로우콜) ----------
    {
      const leaves = [];
      for (const s of [-1, 1]) for (const ez of [-endZ, endZ]){
        leaves.push({ x: s * (W + 0.02), y: 2.0, z: ez, baseZ: ez, w: 0.06, h: 2.26, d: doorW, dir: ez > 0 ? 1 : -1, side: s });
      }
      const instArr = makeDoorInstances(car, doorMat, leaves);
      for (const d of instArr) doors.push(d);
      for (const ez of [-endZ, endZ]){ doorOffsets.push((ci + 0.5) * TRAIN_CAR_LEN - ez); doorOffsets.push((ci + 0.5) * TRAIN_CAR_LEN + ez); }
    }
    // 객차 차호판
    for (const s of [-1, 1]){
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.19), numMat);
      plate.position.set(s * (W + 0.062), 3.55, s > 0 ? 6.4 : -6.4);
      plate.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2; plate.userData.disposable = true;
      car.add(plate);
    }
    m.build(car, mats);
    // v3.7 꾸미기: 객실 소품 메시 + 외관 포인트 장식 (스포일러는 EL8200 기관차에만)
    addCabinPropMeshes(car, COS, { topY, L, boardZs: [[-8.42, 0], [8.42, Math.PI]] }, ledMat);
    addCarTrim(car, COS, { kind:'mug', W, L, roofTop, topY, floorY, ci, nCars, spoilerZ: null });
  }

  // 차량 간 자바라 (검정 박스가 아닌 밝은 고무 주름 아코디언) — 기관차-객차 포함
  {
    const gm = new Merger();
    for (let ci = 0; ci < nCars - 1; ci++){
      const bz = -(ci + 1) * TRAIN_CAR_LEN;
      for (let k = 0; k < 7; k++){
        const w2 = k % 2 ? 2.72 : 2.56;
        gm.box('matte', k % 2 ? 0x4a5258 : 0x363d43, w2, 2.72, 0.06, 0, 2.44, bz - 0.19 + k * 0.063);
      }
      gm.box('metal', 0x8f979c, 2.76, 0.09, 0.48, 0, 3.84, bz);
      gm.box('metal', 0x9aa2a8, 2.62, 0.1, 0.48, 0, 1.04, bz);
      gm.box('matte', 0x2a3035, 0.42, 0.3, 0.62, 0, 0.8, bz);
      gm.box('metal', 0x5a6268, 0.24, 0.16, 0.42, 0, 0.8, bz);
    }
    gm.build(group);
  }

  addTrainShadows(group, nCars, 4.7, 20.2);
  group.add(frontDetails);
  return { group, frontDetails, doors, doorMat, length: nCars * TRAIN_CAR_LEN, kind: kindKey, nCars, textures: [T.ledTex, T.frontLedTex].concat(T._extra || []), doorOffsets, style: 'mug' };
}
/* 작은 헬퍼: 부호에 따라 위치 보정 (문 바깥 패널 중심) */
function s0sign(ez, v){ return ez > 0 ? v : -v; }


/* ============================================================
   ③ KTX-산천 (110000호대) — v3.3 실물 사진(1000007666) 그대로 재조형
      · 짧고 둥글고 도톰한 뭉툭한 노즈 + 별도 정면 페이스 패치(투시 인테리어용 창 개구부 포함)
      · 실버그레이 이마 + 정중앙 둥근 상부 전조등 1개
      · 밝은 틴트 앞유리 + 로얄블루(#2F52C8) 헬멧 프레임(A필러·턱) + 대각선 와이퍼 1개
      · 흰색 얼굴: 좌우 검은 역삼각 베젤 + 세로 2구 LED(쌍구) + 좌우 대칭 도트 그릴
      · 둥글고 뭉툭한 연회색 커플러 노즈캡(파팅라인)
      · 측면: 흰 몸체 · 파란 운전실 문 프레임 · KTX 산천 로고 · 지붕 검은 라디에이터 루버 · 뒤쪽 진한 파란 수직 블록
      · 객차: 흰 몸체 + 어두운 창문 띠 + 문/연결부마다 넓은 파란 수직 띠
   ============================================================ */
const KTX_NOSE_LEN = 5.0, KTX_FACE_BULGE = 0.42, KTX_NOSE_BASE = 8.8;
/* v3.4 ZZX-01 (Zzindo) 오리지널 고속열차 리버리 — 펄 화이트 + 딥 미드나잇 차콜 + 로즈/코랄 핑크 + 샴페인 골드 */
const ZZX_BODY_HEX = '#f4f5f8', ZZX_DARK_HEX = '#1e2438', ZZX_ROSE_HEX = '#e84d8a', ZZX_GOLD_HEX = '#d9b98a';
const ZZX_ROSE = 0xe84d8a, ZZX_GOLD = 0xd0b188, ZZX_DARK = 0x1e2438, ZZX_DARK2 = 0x161a28;
/* (기존 코드 호환 별칭 — 이제 '파란색'이 아니라 미드나잇 차콜 + 로즈 핑크 투톤을 가리킨다) */
const KTX_BLUE = ZZX_DARK, KTX_BLUE_D = ZZX_DARK2, KTX_BLUE_HEX = ZZX_DARK_HEX;
const _ktxNoseTexCache = {}; let _ktxDecalTex = null, _ktxSanchTex = null;
/* v3.7 ZZX-01 — 물방울형 연속 곡면 노즈 (TGV / KTX-산천 비례)
   · 지붕(4.18m)에서 코끝(1.16m)까지 단 하나의 매끈한 S자/물방울 곡선으로 내려오는 단일 껍질
     (별도 돔 캡 · 각진 레이크 없이 로프트 행 자체가 앞끝으로 모이며 둥글게 닫힌다 — 각도/단차 0)
   · 앞 대차를 노즈 아래(차체 중심 +9.8m)까지 당겨 앞코가 허공에 뜨지 않는다 */
const ZZX_NOSE = {
  base: KTX_NOSE_BASE, len: 6.2, tipY: 1.16,
  topY: 4.18, botY: 0.68, chinY: 0.95, rx: 1.38,
  rake: 0.16, rakeRef: 2.30,
  ycF0: 0.909, ycF1: 0.50, pTop0: 4.0, pTop1: 2.0, pBot0: 11.0, pBot1: 2.0,
  rxPow: 2.2,
  domeD: 0, domeStart: 1, loftTop: 4.18,
  joinTop: 4.18, joinBot: 0.68, joinRx: 1.38, joinYc: 3.8618
};
function ktxSmooth(t){ t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
function ktxNoseRakeW(s){ return ktxSmooth(clamp(s / 0.7, 0, 1)); }
/* v3.7 — 하나의 연속된 S자/물방울 프로파일 (s=0 차체 연결부 → s=1 코끝) */
function ktxNoseProfile(s){
  s = clamp(s, 0, 1);
  const sm = s * s * (3 - 2 * s);                                          // 위쪽 지붕선: 시작·끝 기울기 0인 S 곡선
  const top = ZZX_NOSE.tipY + (ZZX_NOSE.topY - ZZX_NOSE.tipY) * (1 - sm);
  const chin = ZZX_NOSE.chinY + (ZZX_NOSE.tipY - ZZX_NOSE.chinY) * s * s; // 턱(하부) — 앞 대차 위로 살짝 들린 뒤 코끝으로
  const rise = ktxSmooth(clamp(s / 0.20, 0, 1));
  const bot = ZZX_NOSE.botY + (chin - ZZX_NOSE.botY) * rise;
  const rx = ZZX_NOSE.rx * Math.sqrt(Math.max(0, 1 - Math.pow(s, ZZX_NOSE.rxPow)));
  const ycF = lerp(ZZX_NOSE.ycF0, ZZX_NOSE.ycF1, Math.pow(s, 1.30));
  const yc = bot + (top - bot) * ycF;
  const pTop = lerp(ZZX_NOSE.pTop0, ZZX_NOSE.pTop1, Math.pow(s, 1.30));
  const pBot = lerp(ZZX_NOSE.pBot0, ZZX_NOSE.pBot1, Math.pow(s, 1.30));
  const z = ZZX_NOSE.base + s * ZZX_NOSE.len;
  return { z, yc, rx, ryTop: Math.max(0.0001, top - yc), ryBot: Math.max(0.0001, yc - bot), pTop, pBot, p: 2.6, v: s, top, bot };
}
/* 노즈 표면 파라미터(θ, vTex) → 3D 점. vTex 0=차체 연결부 … 1=코끝 */
function ktxNoseSurface(th, vTex){
  vTex = clamp(vTex, 0, 1);
  const f = ktxNoseProfile(vTex);
  const s = Math.sin(th), c = Math.cos(th), up = c >= 0;
  const p = up ? f.pTop : f.pBot, ry = up ? f.ryTop : f.ryBot;
  const x = f.rx * Math.sign(s) * Math.pow(Math.abs(s), 2 / p);
  const y = f.yc + ry * Math.sign(c) * Math.pow(Math.abs(c), 2 / p);
  const z = f.z - ZZX_NOSE.rake * (y - ZZX_NOSE.rakeRef) * ktxNoseRakeW(vTex);
  return [x, y, z];
}
function ktxNoseFrames(t0, t1, n){
  const out = []; for (let i = 0; i <= n; i++) out.push(ktxNoseProfile(t0 + (t1 - t0) * i / n)); return out;
}
const KTX_FACE = (() => { const f = ktxNoseProfile(1); const tipZ = f.z - ZZX_NOSE.rake * (ZZX_NOSE.tipY - ZZX_NOSE.rakeRef);
  return { rx: f.rx, ryT: f.ryTop, ryB: f.ryBot, yc: f.yc, pT: f.pTop, pB: f.pBot, top: f.top, bot: f.bot, z: f.z,
    domeD: 0, tipY: ZZX_NOSE.tipY, tipZ }; })();
/* TGV 앞유리·마스크·헤드라이트 배치 (정면 투영 좌표 x,y · 텍스처·검증 공용) */
const KTX_TGV = {
  proj: { rx: 1.38, yc: 2.44, ry: 1.80 },            // 정면 데칼 좌표계: x∈[-1.38,1.38], y∈[0.64,4.24]
  windshield: { yBot: 2.52, yTop: 3.56, halfWB: 0.98, halfWT: 0.875 },
  mask: { yBot: 2.44, yTop: 3.64, halfWB: 1.06, halfWT: 0.955 },
  headlights: [{ x0: 0.60, y0: 1.56, x1: 1.045, y1: 1.80 }],
  ledCenter: { x: 0.80, y: 1.685 },
  number01: { y: 1.97 },
  couplerHatch: { yBot: 1.02, yTop: 1.38, halfWB: 0.42, halfWT: 0.32 },
  wipers: 2, dome: 0, tipY: ZZX_NOSE.tipY, len: ZZX_NOSE.len,
  rakeTop: -ZZX_NOSE.rake * (ZZX_NOSE.topY - ZZX_NOSE.rakeRef), rakeBot: ZZX_NOSE.rake * (ZZX_NOSE.rakeRef - ZZX_NOSE.botY),
  bulge: 0
};
/* 표면 조회용 샘플 표 (ktxFaceZ — 전조등 글로우 위치 등) */
let _ktxSurfTab = null, _ktxNoseMeshInfo = null;
function ktxNoseSurfaceTable(){
  if (_ktxSurfTab) return _ktxSurfTab;
  const tab = []; const NV = 140, NT = 120;
  for (let i = 0; i <= NV; i++){ const v = i / NV; for (let j = 0; j < NT; j++){ tab.push(ktxNoseSurface(Math.PI * 2 * j / NT, v)); } }
  _ktxSurfTab = tab; return tab;
}
function ktxFaceZ(x, y){
  const tab = ktxNoseSurfaceTable(); let best = -1e9, bd = 1e9;
  for (let i = 0; i < tab.length; i++){
    const p = tab[i]; const d = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y);
    if (d < bd){ bd = d; best = p[2]; }
  }
  return best;
}
/* v3.7 통합 노즈 메시: 단일 로프트(42행 × 41열) — 코끝 쪽에 촘촘한 행 배치
   (uShift 0.5 규약 유지: u 0.5=천장 중앙, 0.75=+x 측면, 0/1=바닥 중앙) */
function buildKtxNoseGeometry(loftRows, domeRows, radialSegs){
  loftRows = loftRows || 26; domeRows = domeRows || 16; radialSegs = radialSegs || 40;
  const rows = loftRows + domeRows;
  const cols = radialSegs + 1;
  const pos = new Float32Array(rows * cols * 3), uv = new Float32Array(rows * cols * 2), idx = [];
  for (let i = 0; i < rows; i++){
    const v = Math.sin((i / (rows - 1)) * Math.PI * 0.5);   // 코끝 쪽으로 갈수록 촘촘
    for (let j = 0; j < cols; j++){
      const th = Math.PI * 2 * j / radialSegs;
      const p = ktxNoseSurface(th, v);
      const o = (i * cols + j) * 3; pos[o] = p[0]; pos[o + 1] = p[1]; pos[o + 2] = p[2];
      const u = ((j / radialSegs) + 0.5) % 1, vv = (i * cols + j) * 2;
      uv[vv] = u; uv[vv + 1] = v;
    }
  }
  for (let i = 0; i < rows - 1; i++) for (let j = 0; j < cols - 1; j++){
    const a = i * cols + j, b = i * cols + j + 1, c2 = (i + 1) * cols + j, d = (i + 1) * cols + j + 1;
    idx.push(a, c2, b, b, c2, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  _ktxNoseMeshInfo = { rows, cols, verts: rows * cols, loftRows, domeRows };
  return g;
}
/* 노즈 껍질 리버리 색 (y 높이 기준 밴드 — 옛 프로파일 호환용) */
function _zzxMix3(a, b, t){ return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
const ZZX_COL = {
  bodyHi: [246, 248, 250], bodyLo: [203, 209, 217], bodyMid: [226, 231, 236],
  dark: [30, 36, 56], rose: [232, 77, 138], gold: [217, 185, 138], goldHi: [240, 222, 186],
  skirtHi: [66, 75, 86], skirtLo: [34, 40, 47]
};
function hexRgb(n){ return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function zzxThemeRgb(liveryId){
  const th = (typeof LIVERY_THEMES !== 'undefined') ? LIVERY_THEMES[liveryId] : null;
  if (th) return { bodyLo: th.ktxBodyLo, bodyMid: th.ktxBodyMid, bodyHi: th.ktxBodyHi, rose: hexRgb(th.stripe), gold: hexRgb(th.gold), goldHi: hexRgb(th.goldHi), skirtLo: ZZX_COL.skirtLo, skirtHi: ZZX_COL.skirtHi, dark: hexRgb(th.dark) };
  return { bodyLo: ZZX_COL.bodyLo, bodyMid: ZZX_COL.bodyMid, bodyHi: ZZX_COL.bodyHi, rose: ZZX_COL.rose, gold: ZZX_COL.gold, goldHi: ZZX_COL.goldHi, skirtLo: ZZX_COL.skirtLo, skirtHi: ZZX_COL.skirtHi, dark: ZZX_COL.dark };
}
/* v3.7 ZZX-01 노즈 텍스처 — 단일 1024×1024 아틀라스 (곡면 리버리 + 정면 데칼 투영 합성)
   liveryId 를 주면 도색 테마(골드/네온 블루/에메랄드/미드나잇) 팔레트로 다시 그린다 */
function makeKtxNoseTexture(variant, liveryId){
  const v0 = variant || 'front';
  const themed = (liveryId && liveryId !== 'default') ? ('|' + liveryId) : '';
  const vkey = v0 + themed;
  if (_ktxNoseTexCache[vkey]) return _ktxNoseTexCache[vkey];
  if (!themed && v0 === 'tail' && _ktxNoseTexCache.front) { _ktxNoseTexCache.tail = _ktxNoseTexCache.front; return _ktxNoseTexCache.tail; }
  const FW = 1024, FH = 1024;
  const fdat = makeKtxFaceData();
  const PR = KTX_TGV.proj, tau = Math.PI * 2;
  const TH = zzxThemeRgb(liveryId);
  const dTheta = tau / FW;
  const tex = cvsTex(1024, 1024, (g, W, H) => {
    const img = g.createImageData(W, H); const d = img.data;
    for (let py = 0; py < H; py++){
      const v = 1 - (py + 0.5) / H;
      const rowOff = py * W * 4;
      const beltFade = v > 0.68 ? 1 - ktxSmooth((v - 0.68) / 0.18) : 1;   // 벨트라인·스트라이프는 앞둥근 부분에서 부드럽게 사라짐
      const fadeV = (v > 0.50 && v < 0.74) ? 1 - ktxSmooth((v - 0.50) / 0.24) : (v >= 0.74 ? 0 : 1);   // 속도선은 더 앞에서 페이드
      for (let px = 0; px < W; px++){
        const th = ((px + 0.5) / W - 0.5) * tau;
        const pC = ktxNoseSurface(th, v);
        const x = pC[0], y = pC[1];
        // 밴드 가장자리 안티에일리어싱: θ 방향 1텍셀에 해당하는 y 변화폭
        const pA = ktxNoseSurface(th - dTheta * 0.5, v), pB = ktxNoseSurface(th + dTheta * 0.5, v);
        const eps = Math.min(0.09, Math.max(0.0012, Math.abs(pB[1] - pA[1]) * 0.85));
        const cov = (lo, hi) => Math.min(1, Math.max(0, (y - lo + eps) / (2 * eps))) - Math.min(1, Math.max(0, (y - hi + eps) / (2 * eps)));
        let r, gg, b;
        if (y < 0.90 + eps){ const k = clamp(y / 0.90, 0, 1); r = TH.skirtLo[0] + (TH.skirtHi[0] - TH.skirtLo[0]) * k; gg = TH.skirtLo[1] + (TH.skirtHi[1] - TH.skirtLo[1]) * k; b = TH.skirtLo[2] + (TH.skirtHi[2] - TH.skirtLo[2]) * k; }
        else {
          const kk = clamp((y - 0.935) / 2.65, 0, 1);
          r = TH.bodyLo[0] + (TH.bodyHi[0] - TH.bodyLo[0]) * kk; gg = TH.bodyLo[1] + (TH.bodyHi[1] - TH.bodyLo[1]) * kk; b = TH.bodyLo[2] + (TH.bodyHi[2] - TH.bodyLo[2]) * kk;
          r += (TH.bodyMid[0] - r) * 0.16; gg += (TH.bodyMid[1] - gg) * 0.16; b += (TH.bodyMid[2] - b) * 0.16;
        }
        const blend = (lo, hi, R, G, B, f) => { const cvg = cov(lo, hi) * (f === undefined ? 1 : f); if (cvg > 0.001){ r += (R - r) * cvg; gg += (G - gg) * cvg; b += (B - b) * cvg; } };
        if (y < 1.0) blend(0.905, 0.935, TH.rose[0], TH.rose[1], TH.rose[2], beltFade);
        if (beltFade > 0.001 && y > 1.02 && y < 1.34){ blend(1.10, 1.26, TH.gold[0], TH.gold[1], TH.gold[2], beltFade); blend(1.225, 1.245, TH.goldHi[0], TH.goldHi[1], TH.goldHi[2], beltFade); blend(1.287, 1.323, TH.rose[0], TH.rose[1], TH.rose[2], beltFade); }
        if (fadeV > 0.001 && y > 1.98 && y < 2.24){
          blend(2.100, 2.165, TH.rose[0], TH.rose[1], TH.rose[2], fadeV);
          blend(2.045, 2.073, TH.gold[0], TH.gold[1], TH.gold[2], fadeV);
        }
        // 정면 데칼 투영 (x,y)
        const fx = ((0.5 + 0.5 * x / PR.rx) * FW) | 0;
        const fy = ((0.5 - (y - PR.yc) / (2 * PR.ry)) * FH) | 0;
        if (fx >= 0 && fx < FW && fy >= 0 && fy < FH){
          const k4 = (fy * FW + fx) * 4; const a = fdat[k4 + 3];
          if (a > 2){ const al = a / 255; r += (fdat[k4] - r) * al; gg += (fdat[k4 + 1] - gg) * al; b += (fdat[k4 + 2] - b) * al; }
        }
        const nz = ((((px * 73856093) ^ (py * 19349663)) & 15) - 7.5) * 0.5;
        const o = rowOff + px * 4;
        d[o] = clamp(r + nz, 0, 255); d[o + 1] = clamp(gg + nz, 0, 255); d[o + 2] = clamp(b + nz, 0, 255); d[o + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
  }, { aniso: 8 });
  tex.wrapS = THREE.RepeatWrapping;
  _ktxNoseTexCache[vkey] = tex;
  return tex;
}
/* v3.6 ZZX-01 정면 데칼 (1024×1024 투명 캔버스 → 노즈 표면에 정면 투영)
   좌표계: x∈[-1.38,1.38], y∈[0.64,4.24]. 그려진 부분만 노즈 껍질 위에 얹힌다.
   · 얇고 매립된 차콜 앞유리 베젤 + 파노라마 글래스(반사·대시보드·와이퍼)
   · 표면에 파고든 슬림 LED 헤드라이트 2등 + 작은 '01' 차번 + 패널 셧라인 + 커플러 덮개 */
let _ktxFaceDataCache = null;
/* v3.6 정면 데칼 그리기 (1024×1024 투명 캔버스). willReadFrequently 소프트웨어 캔버스에서 그려
   GPU 컨텍스트 리셋·캔버스 절전에도 내용이 유지되게 한다. */
function drawKtxFaceDecal(g, W, H){
    g.clearRect(0, 0, W, H);
    const PR = KTX_TGV.proj;
    const PX = (x, y) => [ (0.5 + 0.5 * x / PR.rx) * W, (0.5 - (y - PR.yc) / (2 * PR.ry)) * H ];
    const RX = W / (2 * PR.rx), RY = H / (2 * PR.ry);
    const pathPts = (pts) => { g.beginPath(); pts.forEach((p, i) => { const q = PX(p[0], p[1]); if (i === 0) g.moveTo(q[0], q[1]); else g.lineTo(q[0], q[1]); }); g.closePath(); };
    const rp = (pts, rpx) => {
      const P = pts.map(p => PX(p[0], p[1])); const n = P.length;
      g.beginPath();
      for (let i = 0; i < n; i++){
        const p0 = P[(i + n - 1) % n], p1 = P[i], p2 = P[(i + 1) % n];
        const v1 = [p0[0] - p1[0], p0[1] - p1[1]], v2 = [p2[0] - p1[0], p2[1] - p1[1]];
        const l1 = Math.hypot(v1[0], v1[1]) || 1, l2 = Math.hypot(v2[0], v2[1]) || 1;
        const rr = Math.min(rpx, l1 / 2, l2 / 2);
        const a = [p1[0] + v1[0] / l1 * rr, p1[1] + v1[1] / l1 * rr], b = [p1[0] + v2[0] / l2 * rr, p1[1] + v2[1] / l2 * rr];
        if (i === 0) g.moveTo(a[0], a[1]); else g.lineTo(a[0], a[1]);
        g.quadraticCurveTo(p1[0], p1[1], b[0], b[1]);
      }
      g.closePath();
    };
    const circ = (x, y, r) => { const q = PX(x, y); g.beginPath(); g.ellipse(q[0], q[1], r * RX, r * RY, 0, 0, 6.283); };

    // 0) 운전실 사이드 글라스 (마스크 양옆으로 감싸는 랩어라운드) — 차콜 + 유리 반사
    for (const s of [-1, 1]){
      const q = (pts) => pts.map(p => [s * p[0], p[1]]);
      g.save(); g.shadowColor = 'rgba(24,30,46,0.72)'; g.shadowBlur = 5;
      rp(q([[0.965, 2.96], [1.21, 3.04], [1.165, 3.34], [0.95, 3.56]]), 26); g.fillStyle = ZZX_DARK_HEX; g.fill(); g.restore();
      rp(q([[1.005, 3.01], [1.16, 3.07], [1.135, 3.31], [0.99, 3.48]]), 18);
      const wg = g.createLinearGradient(PX(s * 1.18, 3.05)[0], PX(s * 1.18, 3.05)[1], PX(s * 1.0, 3.5)[0], PX(s * 1.0, 3.5)[1]);
      wg.addColorStop(0, '#16222f'); wg.addColorStop(0.6, '#243447'); wg.addColorStop(1, '#31465c');
      g.fillStyle = wg; g.fill();
      g.fillStyle = 'rgba(208,226,244,0.14)'; pathPts(q([[1.06, 3.03], [1.13, 3.05], [1.10, 3.34], [1.035, 3.50]])); g.fill();
    }

    // 1) 앞유리 마스크 베젤 — 얇고 매끈한 딥 미드나잇 차콜 (페더 경계로 스티커 느낌 제거)
    { const m = KTX_TGV.mask;
      g.save(); g.shadowColor = 'rgba(24,30,46,0.82)'; g.shadowBlur = 6;
      rp([[-m.halfWB, m.yBot], [m.halfWB, m.yBot], [m.halfWT, m.yTop], [-m.halfWT, m.yTop]], 48);
      g.fillStyle = ZZX_DARK_HEX; g.fill(); g.restore();
      const bg = g.createLinearGradient(0, PX(0, m.yTop)[1], 0, PX(0, m.yBot)[1]);
      bg.addColorStop(0, 'rgba(150,170,205,0.24)'); bg.addColorStop(0.32, 'rgba(70,84,110,0.08)'); bg.addColorStop(1, 'rgba(0,0,0,0)');
      rp([[-m.halfWB, m.yBot], [m.halfWB, m.yBot], [m.halfWT, m.yTop], [-m.halfWT, m.yTop]], 48); g.fillStyle = bg; g.fill(); }

    // 2) 파노라마 앞유리 글래스
    { const w = KTX_TGV.windshield;
      rp([[-w.halfWB - 0.014, w.yBot - 0.014], [w.halfWB + 0.014, w.yBot - 0.014], [w.halfWT + 0.014, w.yTop + 0.014], [-w.halfWT - 0.014, w.yTop + 0.014]], 37);
      g.fillStyle = '#05080d'; g.fill();                                    // 고무 씰 (얇게)
      rp([[-w.halfWB, w.yBot], [w.halfWB, w.yBot], [w.halfWT, w.yTop], [-w.halfWT, w.yTop]], 33);
      const gg = g.createLinearGradient(PX(-0.95, 3.56)[0], PX(-0.95, 3.56)[1], PX(0.90, 2.52)[0], PX(0.90, 2.52)[1]);
      gg.addColorStop(0, '#0b1119'); gg.addColorStop(0.28, '#131e2a'); gg.addColorStop(0.58, '#1b2a39'); gg.addColorStop(0.84, '#223547'); gg.addColorStop(1, '#2a4157');
      g.fillStyle = gg; g.fill();
      g.save(); rp([[-w.halfWB, w.yBot], [w.halfWB, w.yBot], [w.halfWT, w.yTop], [-w.halfWT, w.yTop]], 33); g.clip();
      // 하늘 반사 (부드러운 사선 밴드 — 낮은 대비)
      g.fillStyle = 'rgba(214,230,246,0.15)'; pathPts([[-0.99, 2.50], [-0.52, 3.60], [-0.33, 3.60], [-0.80, 2.50]]); g.fill();
      g.fillStyle = 'rgba(214,230,246,0.075)'; pathPts([[-0.44, 2.50], [0.03, 3.60], [0.19, 3.60], [-0.28, 2.50]]); g.fill();
      // 선바이저 띠 (얇게)
      g.fillStyle = 'rgba(6,10,16,0.40)'; g.fillRect(0, PX(0, 3.60)[1], W, PX(0, 3.50)[1] - PX(0, 3.60)[1]);
      // 대시보드 실루엣
      g.fillStyle = 'rgba(8,12,18,0.52)';
      g.beginPath(); g.moveTo(PX(-1.0, 2.52)[0], PX(0, 2.52)[1]);
      for (let i = 0; i <= 30; i++){ const x = -1.0 + 2.0 * i / 30; const y = 2.86 + 0.06 * Math.cos(x * 1.3); const q = PX(x, y); g.lineTo(q[0], q[1]); }
      g.lineTo(PX(1.0, 2.52)[0], PX(0, 2.52)[1]); g.closePath(); g.fill();
      // TCMS 잔광 · 스티어링 · 운전사 실루엣 (저채도·저대비)
      g.fillStyle = 'rgba(120,190,225,0.25)'; rp([[0.22, 2.70], [0.46, 2.70], [0.46, 2.79], [0.22, 2.79]], 5); g.fill();
      g.strokeStyle = 'rgba(6,9,14,0.62)'; g.lineWidth = 0.026 * RX; circ(-0.44, 2.78, 0.125); g.stroke();
      g.fillStyle = 'rgba(6,9,14,0.68)'; circ(-0.44, 2.80, 0.085); g.fill();
      g.beginPath(); { const q = PX(-0.44, 2.70); g.ellipse(q[0], q[1], 0.19 * RX, 0.16 * RY, 0, Math.PI, 0); } g.fill();
      g.fillStyle = 'rgba(8,12,18,0.30)'; rp([[0.34, 3.08], [0.56, 3.08], [0.56, 3.20], [0.34, 3.20]], 9); g.fill();
      g.fillStyle = 'rgba(8,12,18,0.22)'; rp([[0.30, 2.80], [0.60, 2.80], [0.60, 3.04], [0.30, 3.04]], 11); g.fill();
      // 유리 상단 곡선 하이라이트
      g.strokeStyle = 'rgba(210,226,242,0.15)'; g.lineWidth = 2; g.beginPath();
      for (let i = 0; i <= 30; i++){ const x = -0.92 + 1.84 * i / 30; const y = 3.50 - 0.05 * Math.pow(x / 0.92, 2); const q = PX(x, y); if (i === 0) g.moveTo(q[0], q[1]); else g.lineTo(q[0], q[1]); } g.stroke();
      // 파킹 와이퍼 2개 (하단에 비스듬히 눕도록)
      for (const s of [-1, 1]){
        const a = PX(s * 0.88, 2.545), b = PX(s * 0.10, 2.72);
        const dx = b[0] - a[0], dy = b[1] - a[1];
        g.lineCap = 'round';
        g.strokeStyle = 'rgba(5,8,12,0.84)'; g.lineWidth = 0.018 * RX; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
        g.strokeStyle = 'rgba(150,166,184,0.22)'; g.lineWidth = 0.005 * RX; g.beginPath(); g.moveTo(a[0] + dx * 0.28, a[1] + dy * 0.28 - 2); g.lineTo(b[0], b[1] - 2); g.stroke();
        g.fillStyle = 'rgba(5,8,12,0.9)'; circ(s * 0.88, 2.545, 0.03); g.fill();
      }
      g.restore();
      // 유리 테두리 반사 (얇게)
      g.strokeStyle = 'rgba(222,234,246,0.24)'; g.lineWidth = 1.6;
      rp([[-w.halfWB + 0.008, w.yBot + 0.008], [w.halfWB - 0.008, w.yBot + 0.008], [w.halfWT - 0.008, w.yTop - 0.008], [-w.halfWT + 0.008, w.yTop - 0.008]], 32); g.stroke();
    }

    // 3) 헤드라이트 — 차체 표면에 파고든 슬림 일체형 LED 하우징 2등
    for (const s of [-1, 1]){
      const q = (pts) => pts.map(p => [s * p[0], p[1]]);
      g.save(); g.shadowColor = 'rgba(10,14,22,0.72)'; g.shadowBlur = 5;
      rp(q([[0.585, 1.545], [0.600, 1.665], [1.055, 1.805], [1.040, 1.685]]), 11); g.fillStyle = '#131926'; g.fill(); g.restore();
      const lg = g.createLinearGradient(PX(s * 0.63, 1.62)[0], PX(s * 0.63, 1.62)[1], PX(s * 1.02, 1.75)[0], PX(s * 1.02, 1.75)[1]);
      lg.addColorStop(0, '#ffffff'); lg.addColorStop(0.5, '#e6f5ff'); lg.addColorStop(1, '#a6d7ee');
      rp(q([[0.625, 1.585], [0.633, 1.648], [1.018, 1.768], [1.010, 1.705]]), 8); g.fillStyle = lg; g.fill();
      const lx = s * 0.885, ly = 1.70;
      const pg = g.createRadialGradient(PX(lx - 0.01, ly + 0.015)[0], PX(lx, ly)[1], 1, PX(lx, ly)[0], PX(lx, ly)[1], 0.045 * RX);
      pg.addColorStop(0, '#ffffff'); pg.addColorStop(0.55, '#d4eefc'); pg.addColorStop(1, '#6fa8c6');
      g.fillStyle = pg; circ(lx, ly, 0.040); g.fill();
      g.strokeStyle = ZZX_ROSE_HEX; g.lineWidth = 2.4; g.beginPath(); { const a = PX(s * 0.63, 1.560), b = PX(s * 1.045, 1.690); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); } g.stroke();
    }

    // 4) 차번 '01' — 작고 절제된 차콜 레터링 + 골드 언더라인
    { const qN = PX(0, KTX_TGV.number01.y); g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = ZZX_DARK_HEX; g.font = "700 " + Math.round(0.185 * RY) + "px 'Barlow Condensed', Pretendard, sans-serif";
      g.fillText('01', qN[0], qN[1]);
      g.fillStyle = ZZX_GOLD_HEX; g.fillRect(qN[0] - 0.10 * RX, qN[1] + 0.105 * RY, 0.20 * RX, 2); }

    // 5) 후드 패널 셧라인 (앞유리 아래 → 친까지 흐르는 얇은 이음매)
    for (const s of [-1, 1]){
      g.strokeStyle = 'rgba(86,98,114,0.40)'; g.lineWidth = 2; g.lineCap = 'round';
      g.beginPath(); { const a = PX(s * 0.99, 2.40); const c1 = PX(s * 0.80, 1.86); const b = PX(s * 0.44, 1.40); g.moveTo(a[0], a[1]); g.quadraticCurveTo(c1[0], c1[1], b[0], b[1]); } g.stroke();
    }

    // 5.5) 친(턱) 하부는 별도 패널 없이 밝은 차체색 그대로 — 커플러 덮개(6)만 자리한다

    // 6) 커플러 개폐 덮개 (친 중앙 — 부드러운 패널 + 파팅라인)
    { const h = KTX_TGV.couplerHatch;
      rp([[-h.halfWB, h.yBot], [h.halfWB, h.yBot], [h.halfWT, h.yTop], [-h.halfWT, h.yTop]], 16);
      const cg = g.createLinearGradient(0, PX(0, h.yTop)[1], 0, PX(0, h.yBot)[1]);
      cg.addColorStop(0, 'rgba(212,218,224,0.92)'); cg.addColorStop(0.45, 'rgba(176,183,191,0.92)'); cg.addColorStop(1, 'rgba(128,136,145,0.92)');
      g.fillStyle = cg; g.fill();
      g.strokeStyle = 'rgba(40,48,58,0.60)'; g.lineWidth = 2.4; rp([[-h.halfWB, h.yBot], [h.halfWB, h.yBot], [h.halfWT, h.yTop], [-h.halfWT, h.yTop]], 16); g.stroke();
      g.strokeStyle = 'rgba(52,60,70,0.52)'; g.lineWidth = 2;
      g.beginPath(); { const a = PX(-h.halfWB * 0.96, 1.21), b = PX(h.halfWB * 0.96, 1.21); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); } g.stroke();
      g.fillStyle = 'rgba(46,54,62,0.72)'; rp([[-0.07, 1.06], [0.07, 1.06], [0.07, 1.105], [-0.07, 1.105]], 5); g.fill();
    }
}
function makeKtxFaceData(){
  if (_ktxFaceDataCache) return _ktxFaceDataCache;
  for (let attempt = 0; attempt < 2; attempt++){
    const c = document.createElement('canvas'); c.width = 1024; c.height = 1024;
    const g = c.getContext('2d', { willReadFrequently: true });
    drawKtxFaceDecal(g, 1024, 1024);
    const d = g.getImageData(0, 0, 1024, 1024).data;
    let hits = 0; for (let i = 3; i < d.length; i += 4096) if (d[i] > 20) hits++;
    if (hits > 0 || attempt === 1){ _ktxFaceDataCache = d; return _ktxFaceDataCache; }
  }
}
function makeKtxFaceTexture(variant){
  const vkey = 'face_' + (variant || 'front');
  if (_ktxNoseTexCache[vkey]) return _ktxNoseTexCache[vkey];
  const c = document.createElement('canvas'); c.width = 1024; c.height = 1024;
  const g = c.getContext('2d', { willReadFrequently: true });
  drawKtxFaceDecal(g, 1024, 1024);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  _ktxNoseTexCache[vkey] = tex;
  return tex;
}
/* v3.4 ZZX-01 (Zzindo) 오리지널 사이드 엠블럼 텍스처 (동력차 측면) — ㅈ 핑크 배지 + ZZX-01 / ZZINDO */
function makeKtxSancheonLogoTex(){
  if (_ktxSanchTex) return _ktxSanchTex;
  _ktxSanchTex = cvsTex(640, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.textBaseline = 'middle'; g.textAlign = 'left';
    // ㅈ 핑크 원형 엠블럼 (Zzindo 시그니처)
    const cx = 84, cy = 104, r = 62;
    const rg = g.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    rg.addColorStop(0, '#ff6fa8'); rg.addColorStop(1, '#d63a78');
    g.fillStyle = rg; g.beginPath(); g.arc(cx, cy, r, 0, 6.283); g.fill();
    g.strokeStyle = '#d9b98a'; g.lineWidth = 5; g.beginPath(); g.arc(cx, cy, r - 5, 0, 6.283); g.stroke();
    g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.font = "900 80px Pretendard, 'Noto Sans CJK KR', sans-serif";
    g.fillText('ㅈ', cx, cy + 4);
    // ZZX-01 (미드나잇 차콜)
    g.textAlign = 'left'; g.fillStyle = ZZX_DARK_HEX; g.font = "900 138px 'Barlow Condensed', Pretendard, sans-serif";
    g.fillText('ZZX-01', 162, 100);
    // ZZINDO + 샴페인 골드 라인
    g.fillStyle = ZZX_ROSE_HEX; g.font = "800 40px 'Barlow Condensed', Pretendard, sans-serif";
    g.fillText('Z Z I N D O   E X P R E S S', 166, 196);
    g.fillStyle = ZZX_GOLD_HEX; g.fillRect(166, 222, 420, 6);
    g.fillStyle = ZZX_DARK_HEX; g.fillRect(166, 232, 250, 4);
  });
  return _ktxSanchTex;
}

function buildKtxConsist(kindKey, st, opts){
  opts = opts || {};
  const nCars = opts.cars || consistCars(kindKey);
  const dest = opts.dest || '부산';
  const COS = cosFor(opts);
  st = themedStyle(st, COS.livery);
  const SEATC = SEAT_THEMES[COS.seat] || null;
  const LITC = LIGHT_THEMES[COS.light] || null;
  const TH = LIVERY_THEMES[COS.livery];
  const group = new THREE.Group();
  const frontDetails = new THREE.Group();
  const doors = [];
  const doorOffsets = [];
  const lightGlows = [];
  const T = makeTrainMaterials(kindKey, st, dest);
  tintGlassForTheme(T, COS.light);
  const { doorMat, glassMat, hvacMat, numMat, ledMat, glowMat, mats } = T;
  const low = !!window.__LOWGFX;
  const noseTexF = makeKtxNoseTexture('front', COS.livery), noseTexR = makeKtxNoseTexture('tail', COS.livery);
  const noseMatF = low ? new THREE.MeshLambertMaterial({ map: noseTexF, color: 0xffffff })
    : new THREE.MeshStandardMaterial({ map: noseTexF, metalness: 0.36, roughness: 0.28, envMapIntensity: 1.1, color: 0xffffff });
  const noseMatR = low ? new THREE.MeshLambertMaterial({ map: noseTexR, color: 0xffffff })
    : new THREE.MeshStandardMaterial({ map: noseTexR, metalness: 0.36, roughness: 0.28, envMapIntensity: 1.1, color: 0xffffff });
  const faceMatF = low ? new THREE.MeshLambertMaterial({ map: makeKtxFaceTexture('front'), color: 0xffffff })
    : new THREE.MeshStandardMaterial({ map: makeKtxFaceTexture('front'), metalness: 0.30, roughness: 0.30, envMapIntensity: 1.1, color: 0xffffff });
  const faceMatR = low ? new THREE.MeshLambertMaterial({ map: makeKtxFaceTexture('tail'), color: 0xffffff })
    : new THREE.MeshStandardMaterial({ map: makeKtxFaceTexture('tail'), metalness: 0.30, roughness: 0.30, envMapIntensity: 1.1, color: 0xffffff });
  const trimDark = new THREE.MeshLambertMaterial({ color: 0x0f1317 });
  const W = 1.38, floorY = 0.98, topY = 3.86, roofY0 = 3.84, roofRise = 0.34, roofTop = roofY0 + roofRise;
  const L = 8.8, endZ = 7.62, doorW = 0.80, doorTop = 3.12, doorH = 2.12, doorY = 2.055;
  const FRAME_BLUE = TH ? TH.dark : KTX_BLUE, PACK = 0x141a1f;
  const KROSE = TH ? TH.stripe : ZZX_ROSE, KGOLD = TH ? TH.gold : ZZX_GOLD, KDARK2 = TH ? TH.dark : KTX_BLUE_D, KGOLDH = TH ? TH.goldHi : 0xf0deba;
  const GW = { halfWide: 1.15, halfCore: 1.08, ribs: 7 };
  const WIN = { y0: 2.40, y1: 3.00 };

  /* ---------- KTX 출입문 키트 (파란 문틀 + 고무 패킹 + 스텝 + 표시등) ---------- */
  const addDoorKit = (m, s, ez) => {
    m.box('gloss', FRAME_BLUE, 0.075, 2.16, 0.075, s * (W + 0.035), 2.045, ez - doorW / 2 - 0.0375);
    m.box('gloss', FRAME_BLUE, 0.075, 2.16, 0.075, s * (W + 0.035), 2.045, ez + doorW / 2 + 0.0375);
    m.box('gloss', FRAME_BLUE, 0.075, 0.085, doorW + 0.225, s * (W + 0.035), 3.16, ez);
    m.box('matte', PACK, 0.05, doorH + 0.02, 0.026, s * (W + 0.05), doorY, ez - doorW / 2 + 0.013);
    m.box('matte', PACK, 0.05, doorH + 0.02, 0.026, s * (W + 0.05), doorY, ez + doorW / 2 - 0.013);
    m.box('matte', PACK, 0.05, 0.028, doorW - 0.03, s * (W + 0.05), 3.104, ez);
    m.box('matte', PACK, 0.05, 0.028, doorW - 0.03, s * (W + 0.05), 1.006, ez);
    m.box('metal', 0x8b9398, 0.24, 0.055, doorW + 0.10, s * (W + 0.07), 0.905, ez);
    m.box('matte', 0xe6b93a, 0.022, 0.022, doorW + 0.02, s * (W + 0.19), 0.935, ez);
    m.box('emit', 0x53e07a, 0.035, 0.05, 0.20, s * (W + 0.03), 3.32, ez);
  };
  /* ---------- 차량 끝벽 ---------- */
  const addEndWall = (m, z, sgn) => {
    m.box('metal', st.body, 2.71, topY - floorY, 0.12, 0, (topY + floorY) / 2, z);
    m.box('matte', 0x2b3237, 0.92, 2.10, 0.06, 0, 2.06, z + sgn * 0.072);
    m.box('cabin', 0xbfc8cf, 0.46, 0.50, 0.03, 0, 2.55, z + sgn * 0.105);
    m.box('matte', 0x1a1f23, 2.46, 0.30, 0.10, 0, 0.80, z + sgn * 0.02);
  };
  /* ---------- 측면 창문 있는 벽: 창 개구부(진짜 구멍) + 유리 + 검은 고무 몰딩 ---------- */
  const addWindowedWall = (m, s, zoneA, zoneB, winCenters, winW) => {
    const wx = s * (W - 0.045);
    const len = zoneB - zoneA, cz = (zoneA + zoneB) / 2;
    // 창 아래 벽 · 창 위 벽
    m.skinBox('skin', st.body, 0.09, WIN.y0 - floorY, len, wx, (WIN.y0 + floorY) / 2, cz, 0,0,0, 0.5);
    m.skinBox('skin', st.body, 0.09, topY - WIN.y1, len, wx, (WIN.y1 + topY) / 2, cz, 0,0,0, 0.5);
    // 기둥 (창과 창 사이)
    let cursor = zoneA;
    for (const wc of winCenters){
      const a = wc - winW / 2, b = wc + winW / 2;
      if (a - cursor > 0.04) m.skinBox('skin', st.body, 0.09, WIN.y1 - WIN.y0, a - cursor, wx, (WIN.y0 + WIN.y1) / 2, (cursor + a) / 2, 0,0,0, 0.5);
      // 고무 몰딩 프레임 (사방)
      const fx = s * (W - 0.004);
      m.box('matte', 0x14191d, 0.035, WIN.y1 - WIN.y0, 0.045, fx, (WIN.y0 + WIN.y1) / 2, a - 0.022);
      m.box('matte', 0x14191d, 0.035, WIN.y1 - WIN.y0, 0.045, fx, (WIN.y0 + WIN.y1) / 2, b + 0.022);
      m.box('matte', 0x14191d, 0.035, 0.045, winW + 0.09, fx, WIN.y1 + 0.022, wc);
      m.box('matte', 0x14191d, 0.035, 0.045, winW + 0.09, fx, WIN.y0 - 0.022, wc);
      m.box('metal', 0xb3bac0, 0.03, 0.02, winW + 0.09, fx, WIN.y1 + 0.048, wc);     // 은색 상단 트림
      // 유리 (투명 — 내부가 보임)
      m.box('glass', 0xffffff, 0.014, WIN.y1 - WIN.y0, winW, s * (W - 0.012), (WIN.y0 + WIN.y1) / 2, wc);
      cursor = b;
    }
    if (zoneB - cursor > 0.04) m.skinBox('skin', st.body, 0.09, WIN.y1 - WIN.y0, zoneB - cursor, wx, (WIN.y0 + WIN.y1) / 2, (cursor + zoneB) / 2, 0,0,0, 0.5);
  };
  const winCentersIn = (zA, zB, n, winW) => {
    const gap = (zB - zA - n * winW) / (n + 1);
    const out = []; for (let i = 0; i < n; i++) out.push(zA + gap + winW / 2 + i * (winW + gap));
    return out;
  };

  /* ---------- v3.6 ZZX-01 유선형 일체형 TGV 노즈 빌더 (전면·후면 공통) ----------
     단일 껍질(로프트 + 둥근 앞단 돔) 하나에 리버리·앞유리·헤드라이트가 모두 담긴 텍스처 1장 — 별도 페이스 캡/레이크 꺾쇠 없음 */
  const buildNose = (parent, baseZ, isTail) => {
    const grp = new THREE.Group(); grp.position.z = baseZ; parent.add(grp);
    const shell = buildKtxNoseGeometry(26, 16, 40);
    const nm = new Merger();
    nm.add(shell, 'nose', 0xffffff, new THREE.Matrix4()); shell.dispose();
    nm.build(grp, { nose: isTail ? noseMatR : noseMatF });
    // v3.6 전조등 글로우 — 슬림 LED 2등 (표면 z 는 ktxFaceZ 로 표면 조회)
    const ledCol = isTail ? 0xff2a20 : 0xeaf6ff;
    const glowMatL = new THREE.MeshBasicMaterial({ map: TEX.glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: ledCol, opacity: 0.62 });
    const lc = KTX_TGV.ledCenter;
    for (const s of [-1, 1]){
      const gl = new THREE.Mesh(G_PLANE, glowMatL);
      gl.scale.set(0.50, 0.22, 1); gl.position.set(s * lc.x, lc.y, ktxFaceZ(s * lc.x, lc.y) + 0.05);
      gl.userData.disposable = true; grp.add(gl); lightGlows.push(gl);
    }
    return grp;
  };

  /* ---------- 0번 칸: 파워카 (운전실·동력차) ---------- */
  {
    const car = new THREE.Group();
    car.position.z = -0.5 * TRAIN_CAR_LEN;
    group.add(car);
    const m = new Merger();
    for (const s of [-1, 1]){
      const sx = s * (W + 0.024);
      // 흰색 중앙 벽 (창문 개구부 포함): z -7.45 .. 6.82
      const wins = winCentersIn(-7.45, 6.82, 6, 1.42);
      addWindowedWall(m, s, -7.45, 6.82, wins, 1.42);
      // 출입문 앞 패널(8.02~8.8) 흰 스킨 + 문 위(3.12~3.86)
      m.skinBox('skin', st.body, 0.09, topY - doorTop, doorW + 0.04, s * (W - 0.045), (topY + doorTop) / 2, endZ, 0,0,0, 0.5);
      m.skinBox('skin', st.body, 0.09, topY - floorY, L - (endZ + doorW / 2), s * (W - 0.045), (topY + floorY) / 2, (endZ + doorW / 2 + L) / 2, 0,0,0, 0.5);
      // v3.4 ZZX-01: 미드나잇 차콜 운전실 출입문 프레임 밴드 + 로즈 핑크 포인트
      m.box('gloss', FRAME_BLUE, 0.05, topY - floorY, 0.42, sx, (topY + floorY) / 2, 6.99 - 0.21 + 0.0);
      m.box('gloss', KROSE, 0.054, topY - floorY, 0.13, sx, (topY + floorY) / 2, 6.64);
      m.box('gloss', FRAME_BLUE, 0.05, topY - floorY, 0.70, sx, (topY + floorY) / 2, 8.42);
      m.box('gloss', KROSE, 0.054, topY - floorY, 0.24, sx, (topY + floorY) / 2, 8.19);
      m.box('gloss', FRAME_BLUE, 0.05, topY - 3.12, doorW + 0.04, sx, (topY + 3.12) / 2, endZ);
      m.box('gloss', FRAME_BLUE, 0.05, 0.16, doorW + 0.04, sx, 1.06, endZ);
      // 동력차 뒤쪽 미드나잇 차콜 수직 블록 (자바라 앞) + 로즈 핑크 수직 스트라이프
      m.box('gloss', KDARK2, 0.056, topY - floorY, 1.32, sx, (topY + floorY) / 2, -8.12);
      m.box('gloss', KROSE, 0.06, topY - floorY, 0.26, sx, (topY + floorY) / 2, -7.60);
      // 지붕 어깨 검은 라디에이터 루버 (길게)
      m.box('matte', 0x1a1f24, 0.07, 0.30, 10.4, s * (W - 0.052), 3.56, -1.4);
      for (let k = 0; k < 22; k++) m.box('metal', 0x4d565d, 0.075, 0.035, 0.24, s * (W - 0.050), 3.45 + (k % 2) * 0.10, -6.45 + k * 0.48);
      // 하부 스커트 · 샴페인 골드 벨트라인 · 로즈 핑크 핀스트라이프
      m.box('matte', 0x39424b, 0.10, 0.26, L * 2 - 0.12, s * (W - 0.05), 0.80, 0);
      m.box('gloss', KGOLD, 0.05, 0.16, L * 2 - 0.30, sx, 1.18, 0.12);
      m.box('gloss', KROSE, 0.053, 0.036, L * 2 - 0.34, sx, 1.305, 0.12);
      // 패널 이음매
      for (const szz of [-7.45, -6.2, 0.2, 6.82]) m.box('matte', 0x8b9399, 0.02, topY - floorY - 0.2, 0.03, s * (W + 0.018), 2.42, szz);
      addDoorKit(m, s, endZ);
    }
    // 바닥 · 지붕 (노즈 시작부 z=8.8까지)
    m.box('matte', 0x8f979c, 2.50, 0.07, 16.0, 0, floorY - 0.02, -0.75);
    m.box('matte', 0x2b3034, 2.46, 0.12, 16.1, 0, 0.66, -0.75);
    { const roof = roofArchGeometry(W + 0.015, roofY0, roofRise, -8.75, 8.8, 14, 0.5, 0.5); m.add(roof, 'roofskin', st.roof, new THREE.Matrix4()); roof.dispose(); }
    addHvac(m, roofTop - 0.08, -4.4, 3.2, 1.3);
    m.box('metal', 0x9aa2a8, 0.2, 0.07, 15.4, 0, roofTop - 0.03, -0.9);
    for (const ix of [-0.45, 0.45]) for (let k = 0; k < 4; k++) m.cyl('matte', 0x7a5642, 0.09, 0.09, 0.05, 8, ix, roofTop + 0.15 + k * 0.07, -6.8);
    addPantograph(m, 0, roofTop + 0.0, -7.2);
    m.cyl('metal', 0x9aa1a6, 0.022, 0.022, 0.9, 6, 0.8, roofTop + 0.4, -1.0); m.sph('matte', 0x30363b, 0.05, 0.8, roofTop + 0.86, -1.0);
    // 내부 (운전실 뒤 승객실 — 밝은 객실: 벽·천장·LED등·시트·손님 실루엣)
    m.box('cabin', LITC ? LITC.floor : 0x8a9299, 2.5, 0.05, 15.4, 0, 1.02, -0.9);                           // 객실 바닥
    m.box('cabin', LITC ? LITC.ceil : 0xe8edf1, 2.5, 0.05, 15.4, 0, 3.62, -0.9);                           // 천장
    for (const lx of [-0.55, 0.55]) m.box('emit', LITC ? LITC.emitA : 0xfff4dc, 0.22, 0.04, 13.8, lx, 3.57, -1.1);
    for (const s of [-1, 1]){
      // 창 아래·위 내벽
      m.box('cabin', LITC ? LITC.wall : 0xdde3e8, 0.04, WIN.y0 - 1.02, 15.0, s * (W - 0.14), (WIN.y0 + 1.02) / 2, -0.9);
      m.box('cabin', LITC ? LITC.wall : 0xdde3e8, 0.04, 3.58 - WIN.y1, 15.0, s * (W - 0.14), (WIN.y1 + 3.58) / 2, -0.9);
      // 시트 (기본 블루/우드 톤 · v3.7 좌석 테마 반영) — 창밖에서도 보이도록
      for (let k = 0; k < 9; k++){
        const wz = -7.0 + k * 1.60;
        if (wz > 6.4) break;
        m.box('cabin', SEATC ? SEATC.cushion : 0x2d4a86, 0.56, 0.13, 0.56, s * 0.80, 1.36, wz);          // 좌판
        m.box('cabin', SEATC ? SEATC.base : 0x22386b, 0.56, 0.60, 0.12, s * 0.80, 1.72, wz - 0.30);    // 등받이
        m.box('cabin', SEATC ? SEATC.head : 0x8a6a48, 0.40, 0.10, 0.10, s * 0.80, 2.06, wz - 0.30);    // 헤드레스트
        if (SEATC) m.box('cabin', SEATC.head, 0.44, 0.66, 0.08, s * 0.80, 2.30, wz - 0.33);           // 하이백 셸(창문 너머로 보임)
      }
      // 손님 실루엣 몇 명 (머리 + 어깨)
      const paxCols = [0x4a5a70, 0x7a5a4a, 0x3d6a5a, 0x6a5a7a], paxZ = [-5.0, -2.1, 1.0, 3.9];
      for (let pi = 0; pi < 4; pi++){
        m.box('cabin', paxCols[pi], 0.42, 0.52, 0.30, s * 0.80, 1.72, paxZ[pi]);
        m.sph('cabin', 0x2b2f36, 0.115, s * 0.80, 2.06, paxZ[pi]);
      }
    }
    m.box('cabin', LITC ? LITC.wall : 0xdfe5e9, 2.5, 2.6, 0.08, 0, 2.3, -2.72);
    m.box('cabin', 0x8d979d, 0.75, 1.9, 0.05, 0, 1.95, -2.67);
    m.box('cabin', LITC ? LITC.wall : 0xdfe5e9, 2.5, 2.9, 0.08, 0, 2.3, 8.2);
    // v3.7 앞 대차를 노즈 아래(차체 중심 +9.8m)로 전진 — 뒤 대차는 동력차 뒤끝(-6.0)으로
    for (const bz of [10.2, -6.0]) addBogie(m, { bz, axles: [bz - 1.05, bz + 1.05], r: 0.43, frameCol: 0x24292d });
    m.box('matte', 0x2c3237, 1.9, 0.42, 2.4, 0, 0.62, 0.8);
    for (const ux of [-0.98, 0.98]) for (let k = 0; k < 6; k++) m.box('metal', 0x4b535a, 0.03, 0.36, 0.1, ux, 0.62, -0.2 + k * 0.4);
    addCylTo(m, 'metal', 0x6a7278, 0.12, 1.5, 10, 0.5, 0.5, 2.4, Math.PI / 2, 0, 0);
    addEndWall(m, -L + 0.06, -1);
    // v3.7 객실 소품 (동력차 승객실)
    addCabinPropsToMerger(m, COS, { kind:'ktx', W, L, floorY, topY, winZs: winCentersIn(-7.45, 6.82, 6, 1.42), winY: 2.70, winH: 0.60, cabinZ: [-8.3, 6.6], ci: 0, nCars });

    m.build(car, mats);
    // v3.7 꾸미기: 객실 소품 메시 + 외관 포인트 장식 (스포일러는 동력차 지붕 z=+3.9)
    addCabinPropMeshes(car, COS, { topY, L, boardZs: [[-2.80, Math.PI], [-8.30, 0]] }, ledMat);
    addCarTrim(car, COS, { kind:'ktx', W, L, roofTop, topY, floorY, ci: 0, nCars, spoilerZ: 3.9 });
    // 동력차 측면 KTX 산천 로고 (양 옆)
    {
      const logoMat = new THREE.MeshBasicMaterial({ map: makeKtxSancheonLogoTex(), transparent: true, alphaTest: 0.05, toneMapped: false });
      for (const s of [-1, 1]){
        const logo = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 0.57), logoMat);
        logo.position.set(s * (W + 0.022), 2.16, 4.45); logo.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2; logo.userData.disposable = true; car.add(logo);
        const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.18), numMat);
        plate.position.set(s * (W + 0.02), 3.30, s > 0 ? 1.0 : -1.0);
        plate.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2; plate.userData.disposable = true; car.add(plate);
      }
    }
    // 파워카 출입문 (인스턴스)
    {
      const leaves = [];
      for (const s of [-1, 1]) leaves.push({ x: s * (W + 0.045), y: doorY, z: endZ, baseZ: endZ, w: 0.05, h: doorH, d: doorW - 0.02, dir: 1, side: s });
      const instArr = makeDoorInstances(car, doorMat, leaves);
      for (const d of instArr) doors.push(d);
      doorOffsets.push(0.5 * TRAIN_CAR_LEN - endZ);
    }
    buildNose(frontDetails, -0.5 * TRAIN_CAR_LEN, false);
  }

  /* ---------- 1..n-1번 칸: 고속 객차 (흰 몸체 + 창문 띠 + 양끝 파란 수직 띠) ---------- */
  for (let ci = 1; ci < nCars; ci++){
    const car = new THREE.Group();
    car.position.z = -(ci + 0.5) * TRAIN_CAR_LEN;
    group.add(car);
    const m = new Merger();
    const isLast = ci === nCars - 1;
    for (const s of [-1, 1]){
      const sx = s * (W + 0.024);
      // 흰색 중앙 벽 (창문 개구부): z -6.82 .. 6.82
      const wins = winCentersIn(-6.82, 6.82, 6, 1.42);
      addWindowedWall(m, s, -6.82, 6.82, wins, 1.42);
      // 양끝: 문 위/뒤 흰 스킨 + 미드나잇 차콜 & 로즈 핑크 투톤 수직 도어 밴드 (문 + 차량 끝까지)
      for (const ez of [-endZ, endZ]){
        m.skinBox('skin', st.body, 0.09, topY - doorTop, doorW + 0.04, s * (W - 0.045), (topY + doorTop) / 2, ez, 0,0,0, 0.5);
        const outer = L - (endZ + doorW / 2);
        m.skinBox('skin', st.body, 0.09, topY - floorY, outer, s * (W - 0.045), (topY + floorY) / 2, s0sign(ez, (endZ + doorW / 2 + L) / 2), 0,0,0, 0.5);
        const bz0 = ez > 0 ? ez - 0.80 : -L, bz1 = ez > 0 ? L : ez + 0.80;
        m.box('gloss', FRAME_BLUE, 0.05, topY - floorY, bz1 - bz0, sx, (topY + floorY) / 2, (bz0 + bz1) / 2);
        m.box('gloss', KROSE, 0.054, topY - floorY, 0.34, sx, (topY + floorY) / 2, ez > 0 ? (L - 0.19) : (-L + 0.19));
        addDoorKit(m, s, ez);
      }
      // 하부 스커트 · 샴페인 골드 벨트라인 · 로즈 핑크 핀스트라이프
      m.box('matte', 0x39424b, 0.10, 0.26, L * 2 - 0.12, s * (W - 0.05), 0.80, 0);
      m.box('gloss', KGOLD, 0.05, 0.16, 13.2, sx, 1.18, 0);
      m.box('gloss', KROSE, 0.053, 0.036, 13.0, sx, 1.305, 0);
      for (const szz of [-6.82, -3.4, 0, 3.4, 6.82]) m.box('matte', 0x8b9399, 0.02, topY - floorY - 0.2, 0.03, s * (W + 0.018), 2.42, szz);
    }
    m.box('matte', 0x8f979c, 2.50, 0.07, L * 2 - 0.14, 0, floorY - 0.02, 0);
    m.box('matte', 0x2b3034, 2.46, 0.12, L * 2 - 0.14, 0, 0.66, 0);
    { const roof = roofArchGeometry(W + 0.015, roofY0, roofRise, -8.8, 8.8, 14, 0.5, 0.5); m.add(roof, 'roofskin', st.roof, new THREE.Matrix4()); roof.dispose(); }
    for (const hz of [3.6, -3.6]) addHvac(m, roofTop - 0.08, hz, 2.8, 1.3);
    m.box('metal', 0x9aa2a8, 0.2, 0.07, L * 2 - 0.5, 0, roofTop - 0.03, 0);
    // 내부 (밝은 객실)
    m.box('cabin', LITC ? LITC.floor : 0x8a9299, 2.5, 0.05, L * 2 - 0.3, 0, 1.02, 0);
    m.box('cabin', LITC ? LITC.ceil : 0xe8edf1, 2.5, 0.05, L * 2 - 0.3, 0, 3.62, 0);
    for (const lx of [-0.55, 0.55]) m.box('emit', LITC ? LITC.emitA : 0xfff4dc, 0.22, 0.04, L * 1.75, lx, 3.57, 0);
    const wins = winCentersIn(-6.82, 6.82, 6, 1.42);
    for (const s of [-1, 1]){
      m.box('cabin', LITC ? LITC.wall : 0xdde3e8, 0.04, WIN.y0 - 1.02, L * 2 - 0.4, s * (W - 0.14), (WIN.y0 + 1.02) / 2, 0);
      m.box('cabin', LITC ? LITC.wall : 0xdde3e8, 0.04, 3.58 - WIN.y1, L * 2 - 0.4, s * (W - 0.14), (WIN.y1 + 3.58) / 2, 0);
      for (let k = 0; k < 9; k++){
        const wz = -6.6 + k * 1.64;
        if (wz > 6.6) break;
        m.box('cabin', SEATC ? SEATC.cushion : 0x36406a, 0.56, 0.13, 0.56, s * 0.80, 1.36, wz);
        m.box('cabin', SEATC ? SEATC.base : 0x1e2438, 0.56, 0.60, 0.12, s * 0.80, 1.72, wz - 0.30);
        m.box('cabin', SEATC ? SEATC.head : 0x8a6a48, 0.40, 0.10, 0.10, s * 0.80, 2.06, wz - 0.30);
        if (SEATC) m.box('cabin', SEATC.head, 0.44, 0.66, 0.08, s * 0.80, 2.30, wz - 0.33);
      }
      for (const [pz, cs] of [[-4.2, 0x4a5a70], [-0.9, 0x7a5a4a], [2.6, 0x3d6a5a], [5.4, 0x6a5a7a]]){
        m.box('cabin', cs, 0.42, 0.52, 0.30, s * 0.80, 1.72, pz);
        m.sph('cabin', 0x2b2f36, 0.115, s * 0.80, 2.06, pz);
      }
    }
    // v3.7 뒤 동력차(마지막 칸)는 앞 동력차와 대칭: 뒤쪽 대차를 노즈 아래(-9.8)로 전진
    const bogZs = isLast ? [-10.2, 6.0] : [6.0, -6.0];
    for (const bz of bogZs) addBogie(m, { bz, axles: [bz - 1.05, bz + 1.05], r: 0.43, frameCol: 0x24292d });
    m.box('matte', 0x2c3237, 1.9, 0.42, 2.4, 0, 0.62, 0);
    for (const ux of [-0.98, 0.98]) for (let k = 0; k < 5; k++) m.box('metal', 0x4b535a, 0.03, 0.36, 0.1, ux, 0.62, -1.0 + k * 0.5);
    addCylTo(m, 'metal', 0x6a7278, 0.12, 1.4, 10, 0.5, 0.5, -2.4, Math.PI / 2, 0, 0);
    if (!isLast) addEndWall(m, -L + 0.06, -1);
    addEndWall(m, L - 0.06, 1);
    // v3.7 객실 소품 (객차)
    addCabinPropsToMerger(m, COS, { kind:'ktx', W, L, floorY, topY, winZs: wins, winY: 2.70, winH: 0.60, cabinZ: [-8.3, 8.3], ci, nCars });

    m.build(car, mats);
    // v3.7 꾸미기: 객실 소품 메시 + 외관 포인트 장식 (뒤 동력차에도 스포일러 대칭)
    addCabinPropMeshes(car, COS, { topY, L, boardZs: [[-8.42, 0], [8.42, Math.PI]] }, ledMat);
    addCarTrim(car, COS, { kind:'ktx', W, L, roofTop, topY, floorY, ci, nCars, spoilerZ: isLast ? -3.9 : null });
    {
      const leaves = [];
      for (const s of [-1, 1]) for (const ez of [-endZ, endZ]) leaves.push({ x: s * (W + 0.045), y: doorY, z: ez, baseZ: ez, w: 0.05, h: doorH, d: doorW - 0.02, dir: ez > 0 ? 1 : -1, side: s });
      const instArr = makeDoorInstances(car, doorMat, leaves);
      for (const d of instArr) doors.push(d);
      for (const ez of [-endZ, endZ]){ doorOffsets.push((ci + 0.5) * TRAIN_CAR_LEN - ez); doorOffsets.push((ci + 0.5) * TRAIN_CAR_LEN + ez); }
    }
    for (const s of [-1, 1]){
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.18), numMat);
      plate.position.set(s * (W + 0.02), 3.30, s > 0 ? 0.0 : 0.0);
      plate.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2; plate.userData.disposable = true; car.add(plate);
    }
    if (isLast){
      const tailGrp = new THREE.Group();
      tailGrp.position.z = car.position.z; tailGrp.rotation.y = Math.PI;
      frontDetails.add(tailGrp);
      buildNose(tailGrp, 0, true);
    }
  }

  // 차량 간 자바라 — 매끈한 연회색/다크 실버 주름 아코디언
  {
    const gm = new Merger();
    for (let ci = 0; ci < nCars - 1; ci++){
      const bz = -(ci + 1) * TRAIN_CAR_LEN;
      gm.box('matte', 0x5b636a, 2.16, 2.62, 0.46, 0, 2.30, bz);
      for (let k = 0; k < GW.ribs; k++){
        const zz = bz - 0.24 + k * 0.08, wide = (k % 2 === 0) ? 2.30 : 2.20;
        gm.box('matte', k % 2 ? 0x707980 : 0x939ba2, wide, 2.72, 0.075, 0, 2.34, zz);
      }
      gm.box('metal', 0xa4abb1, 2.34, 0.10, 0.52, 0, 3.76, bz);
      gm.box('matte', 0x3a4147, 2.30, 0.14, 0.50, 0, 0.95, bz);
      gm.box('matte', 0x262c31, 0.42, 0.28, 0.62, 0, 0.72, bz);
      gm.box('metal', 0x5a6268, 0.24, 0.16, 0.44, 0, 0.72, bz);
    }
    gm.build(group);
  }
  addTrainShadows(group, nCars, 4.5, 19.5);
  group.add(frontDetails);
  const v33 = {
    nose: 'sancheon-photo-v33', photoRef: '1000007666', tipZ: KTX_NOSE_BASE + KTX_NOSE_LEN + KTX_FACE_BULGE,
    eyebrow: false, topLight: true, blueHelmet: true, twinLamps: 2, dots: true, muzzle: true,
    roofLouver: true, blueBands: true, ktxLogo: true, sideWindows: true, doorW: doorW, endZ: endZ,
    brand: 'ZZX-01', livery: 'zzx-rose-charcoal', frontNum: '01', origLogo: 'ZZX-01 / ZZINDO',
    doorLeaves: doors.length, endWalls: nCars * 2 - 2, gangwayRibs: GW.ribs * (nCars - 1), gangwayHalf: GW.halfWide, gangwayColor: 0x939ba2, faceBulge: KTX_FACE_BULGE
  };
  const v35 = {
    nose: 'tgv-smooth-v36', style: 'TGV 유선형 일체형 노즈 (단일 껍질 + 둥근 앞단 돔)',
    faceW: +(2 * KTX_FACE.rx).toFixed(2), faceH: +(KTX_FACE.ryT + KTX_FACE.ryB).toFixed(2), faceTop: KTX_FACE.top, faceBot: KTX_FACE.bot, faceYc: KTX_FACE.yc,
    roofLine: +ktxNoseProfile(1).top.toFixed(2), rakeTop: KTX_TGV.rakeTop, rakeBot: KTX_TGV.rakeBot,
    windshield: KTX_TGV.windshield, mask: KTX_TGV.mask,
    headlights: 2, wipers: KTX_TGV.wipers, couplerHatch: true,
    livery: 'zzx-rose-charcoal', brand: 'ZZX-01', frontNum: '01'
  };
  const v36 = {
    nose: 'tgv-smooth-v36', style: 'TGV 유선형 일체형 노즈 (단일 껍질 + 둥근 앞단 돔)',
    singleShell: true, faceCap: false, domeD: ZZX_NOSE.domeD, len: ZZX_NOSE.len, totalLen: +(ZZX_NOSE.len + ZZX_NOSE.domeD).toFixed(2),
    tipY: ZZX_NOSE.tipY, tipZ: +(KTX_FACE.tipZ - ZZX_NOSE.base).toFixed(3), roofTop: ZZX_NOSE.loftTop,
    joinTop: +KTX_FACE.top.toFixed(2), joinBot: +KTX_FACE.bot.toFixed(2), joinRx: +KTX_FACE.rx.toFixed(2), joinYc: +KTX_FACE.yc.toFixed(3),
    rake: ZZX_NOSE.rake, domeStart: ZZX_NOSE.domeStart, proj: KTX_TGV.proj,
    windshield: KTX_TGV.windshield, mask: KTX_TGV.mask, ledCenter: KTX_TGV.ledCenter, number01: KTX_TGV.number01,
    mesh: _ktxNoseMeshInfo, texSize: 1024, headlights: 2, wipers: KTX_TGV.wipers, couplerHatch: true,
    livery: 'zzx-rose-charcoal', brand: 'ZZX-01', frontNum: '01'
  };
  const v37 = {
    nose: 'tgv-droplet-v37', style: 'TGV 물방울형 연속 곡면 노즈 (단일 껍질 · 각도 0 · 지붕→코끝 S자 곡선)',
    singleShell: true, faceCap: false, len: ZZX_NOSE.len, tipY: ZZX_NOSE.tipY, tipZ: +(KTX_FACE.tipZ - ZZX_NOSE.base).toFixed(3),
    topY: ZZX_NOSE.topY, botY: ZZX_NOSE.botY, chinY: ZZX_NOSE.chinY, rx: ZZX_NOSE.rx, rake: ZZX_NOSE.rake,
    mesh: _ktxNoseMeshInfo, texSize: 1024, headlights: 2, wipers: KTX_TGV.wipers,
    frontBogieZ: 10.2, rearBogieZ: -6.0, tailBogieZ: -10.2, tailBogieXtra: 6.0,
    nCars: nCars, doorLeaves: doors.length, gangwayRibs: GW.ribs * (nCars - 1),
    livery: 'zzx-rose-charcoal', brand: 'ZZX-01', frontNum: '01'
  };
  return { group, frontDetails, doors, doorMat, length: nCars * TRAIN_CAR_LEN, kind: kindKey, nCars, textures: [T.ledTex, T.frontLedTex], doorOffsets, style: 'ktx', lightGlows, v33, v35, v37 };
}

/* ============================================================
   ④ 컨테이너 화물열차 — 7300/7400호대 디젤기관차 + 컬러 컨테이너 화차 (교행 전용)
   ============================================================ */
const _contTexCache = {};
function makeContainerTexture(name, color){
  const key = name + color;
  if (_contTexCache[key]) return _contTexCache[key];
  const t = cvsTex(512, 256, (g,w,h) => {
    g.fillStyle = color; g.fillRect(0,0,w,h);
    for (let x = 0; x < w; x += 16){
      g.fillStyle = 'rgba(0,0,0,0.20)'; g.fillRect(x, 0, 4, h);
      g.fillStyle = 'rgba(255,255,255,0.16)'; g.fillRect(x + 4, 0, 3, h);
    }
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, 0, w, 14); g.fillRect(0, h - 16, w, 16);
    g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(0, 14, w, 3);
    g.fillStyle = '#ffffff'; g.font = "900 74px 'Barlow Condensed', Pretendard, sans-serif"; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(name, w/2, h*0.52);
    g.font = "700 26px 'Barlow Condensed', sans-serif"; g.fillStyle = 'rgba(255,255,255,0.85)';
    g.fillText('KORAIL CARGO  ' + (40 + (name.length * 7) % 50) + '  ' + ('' + (1000 + name.length * 113 % 8999)), w/2, h*0.80);
    const rg = _rng(name.length * 977 + 13);
    for (let i = 0; i < 50; i++){ g.fillStyle = 'rgba(0,0,0,' + (0.04 + rg()*0.08).toFixed(2) + ')'; g.fillRect(rg()*w, rg()*h, 20 + rg()*80, 2 + rg()*3); }
  }, { wrap:true });
  _contTexCache[key] = t;
  return t;
}
function buildFreightConsist(kindKey, st, opts){
  const nCars = opts.cars || 5;
  const group = new THREE.Group();
  const frontDetails = new THREE.Group();
  const T = makeTrainMaterials('freight', st, opts.dest || '부산');
  const { hvacMat, numMat, mats } = T;
  const low = !!window.__LOWGFX;

  /* ---------- 0번 칸: 7300/7400호대 디젤기관차 (오렌지·옐로 리버리) ---------- */
  {
    const car = new THREE.Group(); car.position.z = -0.5 * TRAIN_CAR_LEN; group.add(car);
    const m = new Merger();
    // 긴 엔진 후드
    m.box('gloss', 0xe2761c, 2.1, 1.95, 11.8, 0, 2.02, -2.3);
    m.box('gloss', 0xf2a93a, 2.14, 0.28, 11.8, 0, 2.86, -2.3);
    m.box('gloss', 0x12305e, 2.16, 0.12, 11.8, 0, 2.66, -2.3);
    m.box('matte', 0x2e3338, 2.0, 0.14, 11.6, 0, 3.06, -2.3);
    for (const s of [-1, 1]) for (let k = 0; k < 8; k++){
      m.box('matte', 0x1c2125, 0.05, 0.9, 0.86, s * 1.07, 2.2, -7.4 + k * 1.35);
      for (let j = 0; j < 5; j++) m.box('metal', 0x4d555b, 0.06, 0.05, 0.82, s * 1.09, 1.86 + j * 0.17, -7.4 + k * 1.35);
    }
    m.box('gloss', 0xd9691a, 1.5, 0.42, 2.4, 0, 3.28, -0.4);
    m.box('matte', 0x2e3338, 1.2, 0.1, 2.0, 0, 3.52, -0.4);
    // 운전실 캡
    m.box('gloss', 0xe2761c, 2.74, 2.5, 2.9, 0, 2.32, 5.4);
    m.box('gloss', 0xf2a93a, 2.78, 0.3, 2.9, 0, 3.2, 5.4);
    m.box('gloss', 0x12305e, 2.8, 0.12, 2.9, 0, 2.98, 5.4);
    m.box('matte', 0x2e3338, 2.78, 0.22, 3.0, 0, 3.66, 5.4);
    for (const s of [-1, 1]){
      m.box('glass', 0xffffff, 0.05, 0.82, 1.0, s * 1.40, 3.24, 5.55);
      m.box('gloss', 0x0e151b, 0.07, 0.06, 1.06, s * 1.41, 3.67, 5.55);
      m.box('gloss', 0x0e151b, 0.07, 0.06, 1.06, s * 1.41, 2.81, 5.55);
      m.box('matte', 0x1c2125, 0.16, 2.5, 0.1, s * 1.44, 2.4, 4.02);
    }
    // 전면 마스크 (2분할 전면 유리 + 쌍등 + 상부 전조등 + 배장기)
    m.box('gloss', 0xe2761c, 2.5, 1.3, 0.5, 0, 2.35, 6.95);
    m.box('gloss', 0x0e1319, 2.1, 0.92, 0.08, 0, 3.28, 7.06, -0.22, 0, 0);
    m.box('gloss', 0x0e1319, 0.12, 0.98, 0.1, 0, 3.28, 7.09, -0.22, 0, 0);
    m.box('matte', 0x1c2125, 2.3, 0.16, 0.18, 0, 3.82, 6.98);
    for (const s of [-1, 1]){
      m.box('matte', 0x15191c, 0.36, 0.36, 0.1, s * 0.86, 2.32, 7.17);
      m.cyl('emit', 0xfff4c8, 0.13, 0.13, 0.08, 12, s * 0.86, 2.32, 7.23, Math.PI/2, 0, 0);
      m.box('emit', 0xff5a3a, 0.16, 0.08, 0.06, s * 1.16, 2.32, 7.3);
    }
    m.box('emit', 0xfff4c8, 0.24, 0.16, 0.08, 0, 3.86, 7.08, -0.1, 0, 0);
    m.box('matte', 0x2a3035, 2.7, 0.5, 0.5, 0, 1.06, 7.14, 0.25, 0, 0);
    m.box('metal', 0x5c646a, 2.2, 0.16, 0.7, 0, 1.06, 7.42);
    // 지붕 장비
    m.box('matte', 0x3a4046, 1.3, 0.3, 2.6, 0, 3.9, 1.6);
    m.cyl('matte', 0x262b2f, 0.42, 0.42, 0.22, 12, 0, 4.06, 3.4);
    for (const s of [-1, 1]) m.cyl('metal', 0xb0b6bb, 0.05, 0.16, 0.4, 8, s * 0.6, 3.98, 6.2);
    // 보행 발판 + 난간
    for (const s of [-1, 1]){
      m.box('metal', 0x4d555b, 0.36, 0.05, 15.2, s * 1.48, 1.16, -1.0);
      m.box('metal', 0xb0b6bb, 0.05, 0.05, 15.2, s * 1.56, 2.42, -1.0);
      for (let z = -8.2; z <= 6.4; z += 1.8) m.box('metal', 0xb0b6bb, 0.05, 1.24, 0.05, s * 1.56, 1.82, z);
    }
    // 언더프레임 · 연료탱크 · 에어탱크
    m.box('matte', 0x2c3237, 2.5, 0.5, 15.6, 0, 0.82, -0.6);
    m.box('metal', 0x3a4046, 1.2, 0.95, 3.6, 0, 0.62, -0.4);
    for (const s of [-1, 1]) addCylTo(m, 'metal', 0x5c646a, 0.26, 2.2, 10, s * 0.85, 0.5, 2.6, Math.PI/2, 0, 0);
    // 3축 대차 2기 (Co-Co)
    for (const bz of [5.4, -5.4]) addBogie(m, { bz, axles: [bz - 1.55, bz, bz + 1.55], r: 0.5, frameCol: 0x24292d });
    m.build(car, mats);
    for (const s of [-1, 1]){
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.32), trainNumberTexture('7301'));
      plate.position.set(s * 1.39, 2.34, 6.2); plate.rotation.y = s > 0 ? Math.PI/2 : -Math.PI/2; plate.userData.disposable = true; car.add(plate);
    }
  }

  /* ---------- 1..n-1번 칸: 컨테이너 화차 (평판차 + 컬러 컨테이너 2개) ---------- */
  const CONT = [ ['HMM', '#c0392b'], ['MAERSK', '#2f7fd6'], ['EVERGREEN', '#2f8f5a'], ['ONE', '#d86aa8'], ['SINOKOR', '#e07a1f'], ['KORAIL', '#1e5fae'], ['HAPAG', '#4a5560'], ['KMTC', '#2ea86a'] ];
  let cIdx = 0;
  for (let ci = 1; ci < nCars; ci++){
    const car = new THREE.Group(); car.position.z = -(ci + 0.5) * TRAIN_CAR_LEN; group.add(car);
    const m = new Merger();
    m.box('matte', 0x2a3035, 2.6, 0.34, 17.2, 0, 1.12, 0);
    m.box('metal', 0x4d555b, 2.7, 0.08, 17.2, 0, 1.32, 0);
    for (const s of [-1, 1]) m.box('metal', 0x4d555b, 0.08, 0.3, 17.0, s * 1.32, 1.46, 0);
    for (const cz of [-4.3, 4.3]){
      const c = CONT[(cIdx++) % CONT.length];
      const tex = makeContainerTexture(c[0], c[1]);
      const mat = low ? new THREE.MeshLambertMaterial({ map: tex }) : new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, metalness: 0.25 });
      const box = new THREE.Mesh(G_BOX, mat);
      box.scale.set(2.5, 2.62, 5.9); box.position.set(0, 2.72, cz);
      box.userData.disposable = true; car.add(box);
      const roof = new THREE.Mesh(G_BOX, new THREE.MeshLambertMaterial({ color: new THREE.Color(c[1]).multiplyScalar(0.72) }));
      roof.scale.set(2.5, 0.05, 5.9); roof.position.set(0, 4.05, cz); car.add(roof);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box('metal', 0x3a4046, 0.12, 2.62, 0.12, sx * 1.24, 2.72, cz + sz * 2.9);
    }
    for (const bz of [6.0, -6.0]) addBogie(m, { bz, axles: [bz - 1.0, bz + 1.0], r: 0.43, frameCol: 0x24292d });
    m.build(car, mats);
  }
  addTrainShadows(group, nCars, 4.5, 19.5);
  group.add(frontDetails);
  return { group, frontDetails, doors: [], doorMat: null, length: nCars * TRAIN_CAR_LEN, kind: kindKey, nCars, textures: [T.ledTex, T.frontLedTex], doorOffsets: [], style: 'freight' };
}

/* ============================================================
   열차 모델 디스패처
   ============================================================ */
function buildTrainModel(kindKey, opts){
  opts = opts || {};
  const st = TRAIN_STYLE[kindKey] || TRAIN_STYLE.t2000;
  if (st.kind === 'freight') return buildFreightConsist(kindKey, st, opts);
  if (st.kind === 'mug') return buildMugConsist(kindKey, st, opts);
  if (st.kind === 'ktx') return buildKtxConsist(kindKey, st, opts);
  return buildMetroConsist(kindKey, st, opts);
}

/* ============================================================
   3D 운전실 내부 (1인칭 Cab View — v3.0 초고퀄)
   ============================================================ */
function buildCabInterior(dest, trainColorHex){
  const g = new THREE.Group();
  const m = new Merger();
  const dark = 0x22262a, panel = 0x343b42, light = 0xb9bfc4, desk = 0x2b3138;
  const accent = trainColorHex || 0x3cb44a;

  // ---- 입체 콘솔 데스크 (경사 상판 + 단차 + 베벨) ----
  m.box('matte', desk, 2.56, 0.14, 1.05, 0, 1.92, -0.94);                     // 데스크 하부
  m.box('gloss', panel, 2.56, 0.08, 0.96, 0, 2.01, -0.90, -0.22, 0, 0);        // 데스크 상판(반사)
  m.box('matte', 0x4b535a, 2.5, 0.05, 0.2, 0, 2.10, -0.47, -0.3, 0, 0);       // 대시보드 상단 트림
  m.box('matte', 0x171b1f, 2.56, 0.06, 0.24, 0, 2.075, -0.5, -0.32, 0, 0);    // 후드
  m.box('gloss', 0x3d454d, 2.4, 0.04, 0.5, 0, 2.045, -0.72, -0.24, 0, 0);     // 계기판 패널(광택)
  // 계기판 베젤 (두 게이지 주변)
  m.box('matte', 0x12161a, 0.5, 0.03, 0.36, -0.30, 2.09, -0.70, -0.24, 0, 0);

  // ---- A필러 · 헤더 · 루프 · 측벽 ----
  for (const s of [-1, 1]){
    m.box('matte', light, 0.15, 1.3, 0.22, s * 1.15, 2.72, -0.36, 0, 0, s * 0.045);
    m.box('matte', panel, 0.07, 1.25, 0.12, s * 1.05, 2.72, -0.3);
    m.box('matte', 0x8f979d, 0.08, 2.3, 2.4, s * 1.28, 2.35, -1.6);
    m.box('matte', panel, 0.05, 0.55, 1.0, s * 1.24, 2.6, -1.1);
    // A필러 손잡이 (크롬 봉 + 브래킷)
    m.cyl('metal', 0xd2d8dc, 0.024, 0.024, 1.05, 8, s * 1.04, 2.70, -0.52, 0.16, 0, 0);
    m.box('metal', 0x9aa2a8, 0.07, 0.05, 0.07, s * 1.04, 3.18, -0.44);
    m.box('metal', 0x9aa2a8, 0.07, 0.05, 0.07, s * 1.04, 2.22, -0.6);
    // 측면 창문 프레임 내부
    m.box('matte', 0x161b20, 0.05, 0.86, 1.35, s * 1.255, 2.72, -1.25);
  }
  m.box('matte', light, 2.4, 0.22, 0.26, 0, 3.34, -0.36);                    // 헤더
  m.box('matte', panel, 2.5, 0.32, 0.26, 0, 2.16, -0.4);                     // 카울
  m.box('matte', 0x1a1e22, 2.46, 0.05, 0.3, 0, 2.335, -0.41);
  m.box('matte', 0xaab1b6, 2.56, 0.1, 2.9, 0, 3.47, -1.7);                   // 루프
  m.box('matte', dark, 1.8, 0.05, 0.09, 0, 3.24, -0.44);                     // 선바이저
  m.box('emit', 0xfff7e2, 1.3, 0.035, 0.06, 0, 3.40, -1.5);                  // 운전실 등
  // 계기판 좌측 스위치 패널 · 우측 버튼 패널
  m.box('matte', 0x1a1f23, 0.3, 0.02, 0.3, 0.28, 2.085, -0.72, -0.24, 0, 0);
  m.box('gloss', 0x2a3137, 0.26, 0.02, 0.3, -0.34, 2.085, -0.72, -0.24, 0, 0);

  // ---- 마스콘 슬롯 + 노치 홈 + 스위치 ----
  m.box('matte', 0x111518, 0.11, 0.028, 0.66, 0.30, 2.09, -0.74, -0.24, 0, 0);
  for (let i = 0; i < 10; i++){
    const t = i / 9;
    m.box('emit', 0x7b838a, 0.025, 0.016, 0.025, 0.36, 2.115 + t * 0.115, -0.42 - t * 0.52, -0.24, 0, 0);
  }
  for (let i = 0; i < 6; i++) m.box('matte', i === 0 ? 0xc23a2c : (i === 1 ? 0xd8a23c : 0x4a5157), 0.055, 0.035, 0.055, -0.62 + i * 0.07, 2.10, -0.56, -0.24, 0, 0);
  // 도어 개폐 · 경적 · 비상 버튼 (발광)
  m.box('emit', 0x53e07a, 0.07, 0.03, 0.055, 0.10, 2.095, -0.60, -0.24, 0, 0);
  m.box('emit', 0xffc24d, 0.07, 0.03, 0.055, 0.18, 2.095, -0.60, -0.24, 0, 0);
  m.box('emit', 0xff5040, 0.07, 0.035, 0.07, -0.68, 2.10, -0.72, -0.24, 0, 0);
  // 방향전환기 (역전기 핸들)
  m.cyl('matte', 0x15191c, 0.055, 0.055, 0.04, 10, -0.42, 2.09, -0.76, -0.24, 0, 0);
  m.box('metal', 0x8b939a, 0.03, 0.035, 0.16, -0.42, 2.11, -0.76, -0.24, 0.5, 0);
  m.sph('matte', 0x1c2024, 0.035, -0.42 + 0.07, 2.14, -0.69);
  // 경적 버튼
  m.cyl('matte', 0x1c2024, 0.05, 0.05, 0.03, 10, 0.62, 2.10, -0.66, -0.24, 0, 0);
  m.cyl('emit', 0xffe27a, 0.03, 0.03, 0.02, 10, 0.62, 2.115, -0.655, -0.24, 0, 0);
  // 계기판 우측 스위치 열
  for (let i = 0; i < 4; i++) m.box('matte', 0x4a5157, 0.045, 0.03, 0.05, 0.42 + (i % 2) * 0.075, 2.10, -0.80 + ((i / 2) | 0) * 0.1, -0.24, 0, 0);
  m.build(g);

  // ---- TCMS 모니터 (고해상도 CanvasTexture) ----
  const monCv = document.createElement('canvas'); monCv.width = 640; monCv.height = 400;
  const monTex = new THREE.CanvasTexture(monCv); monTex.colorSpace = THREE.SRGBColorSpace;
  const monMat = new THREE.MeshBasicMaterial({ map: monTex, toneMapped: false });
  const monGrp = new THREE.Group();
  const monFrame = new THREE.Mesh(G_BOX, new THREE.MeshStandardMaterial({ color:0x0f1215, roughness:0.42, metalness:0.5 }));
  monFrame.scale.set(0.28, 0.185, 0.045); monGrp.add(monFrame);
  const mon = new THREE.Mesh(new THREE.PlaneGeometry(0.255, 0.165), monMat);
  mon.position.z = 0.026; monGrp.add(mon);
  monGrp.position.set(-0.03, 2.255, -0.80); monGrp.rotation.set(-0.3, Math.PI, 0);
  g.add(monGrp);

  // ---- 아날로그 게이지 2종 (속도계 · 제동압/공기압, 바늘 회전) ----
  const gaugeCv = document.createElement('canvas'); gaugeCv.width = 256; gaugeCv.height = 256;
  const gaugeTex = new THREE.CanvasTexture(gaugeCv); gaugeTex.colorSpace = THREE.SRGBColorSpace;
  (function(g2, w, h){
    g2.fillStyle = '#0a130e'; g2.fillRect(0,0,w,h);
    const rg = g2.createRadialGradient(128,128,10,128,128,124); rg.addColorStop(0,'#12251a'); rg.addColorStop(1,'#060d09');
    g2.fillStyle = rg; g2.fillRect(0,0,w,h);
    g2.strokeStyle = '#8c96a0'; g2.lineWidth = 10; g2.beginPath(); g2.arc(128,128,112,0,6.283); g2.stroke();
    g2.strokeStyle = '#7dff9a'; g2.lineWidth = 4; g2.beginPath(); g2.arc(128,128,100,0,6.283); g2.stroke();
    for (let i=0;i<=20;i++){
      const a = Math.PI*0.75 + i/20*Math.PI*1.5;
      const r0 = i%5===0 ? 78 : 88, r1 = 98;
      g2.strokeStyle = i%5===0 ? '#e8fff0' : '#9fc9ac'; g2.lineWidth = i%5===0 ? 6 : 2.5;
      g2.beginPath(); g2.moveTo(128+Math.cos(a)*r0, 128+Math.sin(a)*r0); g2.lineTo(128+Math.cos(a)*r1, 128+Math.sin(a)*r1); g2.stroke();
    }
    g2.fillStyle = '#cfe9d7'; g2.font = "700 22px 'Barlow Condensed', sans-serif"; g2.textAlign='center'; g2.textBaseline='middle';
    g2.fillText('km/h', 128, 182); g2.fillStyle = '#9fc9ac'; g2.font = "700 18px Pretendard, sans-serif"; g2.fillText('속도', 128, 208);
  })(gaugeCv.getContext('2d'), 256, 256);
  const gaugeMat = new THREE.MeshBasicMaterial({ map: gaugeTex, toneMapped:false });
  // 제동압 게이지 다이얼
  const bpCv = document.createElement('canvas'); bpCv.width = 256; bpCv.height = 256;
  (function(g2, w, h){
    g2.fillStyle = '#0a130e'; g2.fillRect(0,0,w,h);
    g2.strokeStyle = '#8c96a0'; g2.lineWidth = 10; g2.beginPath(); g2.arc(128,128,112,0,6.283); g2.stroke();
    g2.strokeStyle = '#ffb347'; g2.lineWidth = 4; g2.beginPath(); g2.arc(128,128,100,0,6.283); g2.stroke();
    for (let i=0;i<=10;i++){ const a = Math.PI*0.75 + i/10*Math.PI*1.5; g2.strokeStyle = i%5===0 ? '#ffe7c4' : '#c9a570'; g2.lineWidth = i%5===0 ? 5 : 2.5;
      g2.beginPath(); g2.moveTo(128+Math.cos(a)*(i%5===0?80:88), 128+Math.sin(a)*(i%5===0?80:88)); g2.lineTo(128+Math.cos(a)*98, 128+Math.sin(a)*98); g2.stroke(); }
    g2.fillStyle = '#ffd28f'; g2.font = "700 20px 'Barlow Condensed', sans-serif"; g2.textAlign='center'; g2.fillText('kPa', 128, 188);
    g2.fillStyle = '#d8b47a'; g2.font = "700 18px Pretendard, sans-serif"; g2.fillText('제동압', 128, 212);
  })(bpCv.getContext('2d'), 256, 256);
  const bpTex = new THREE.CanvasTexture(bpCv); bpTex.colorSpace = THREE.SRGBColorSpace;
  const bpMat0 = new THREE.MeshBasicMaterial({ map: bpTex, toneMapped:false });
  const needleMat = new THREE.MeshBasicMaterial({ color:0xff5a3c, toneMapped:false });
  const hubMat = new THREE.MeshBasicMaterial({ color:0xd8dee2, toneMapped:false });
  const gauges = [];
  const gaugePos = [[0.25, 2.225, -0.80], [0.155, 2.225, -0.80]];
  for (let gi = 0; gi < 2; gi++){
    const [gx, gy, gz] = gaugePos[gi];
    const dial = new THREE.Mesh(new THREE.CircleGeometry(0.042, 24), gi === 0 ? gaugeMat : bpMat0);
    dial.position.set(gx, gy, gz); dial.rotation.x = -0.24; dial.rotation.y = Math.PI; g.add(dial);
    const piv = new THREE.Group(); piv.position.set(gx, gy, gz + 0.004); piv.rotation.x = -0.24; piv.rotation.y = Math.PI; g.add(piv);
    const nd = new THREE.Mesh(G_BOX, needleMat); nd.scale.set(0.006, 0.042, 0.004); nd.position.y = 0.019; piv.add(nd);
    const hub = new THREE.Mesh(new THREE.CircleGeometry(0.008, 10), hubMat); hub.position.z = 0.004; piv.add(hub);
    gauges.push(piv);
  }
  // ---- 3D 마스콘 레버 (노치에 따라 회전) ----
  const lever = new THREE.Group();
  const lvMat = new THREE.MeshStandardMaterial({ color:0x2a2f34, roughness:0.4, metalness:0.6 });
  const lvRod = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.26, 10), lvMat); lvRod.position.y = 0.13; lever.add(lvRod);
  const lvKnob = new THREE.Mesh(new THREE.SphereGeometry(0.048, 14, 10), new THREE.MeshStandardMaterial({ color: accent, roughness:0.28, metalness:0.25, emissive: accent, emissiveIntensity:0.28 }));
  lvKnob.position.y = 0.27; lever.add(lvKnob);
  const lvCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.035, 10), new THREE.MeshStandardMaterial({ color:0x15191c, roughness:0.5, metalness:0.4 }));
  lever.add(lvCollar);
  lever.position.set(-0.34, 2.09, -0.6); lever.rotation.x = 0.0; g.add(lever);

  // ---- 와이퍼 (앞유리 바깥쪽 3D 암 — 빗질 회전) ----
  const wiper = new THREE.Group();
  const wMat = new THREE.MeshStandardMaterial({ color:0x17191c, roughness:0.55, metalness:0.35 });
  const wPiv = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.05, 8), wMat); wPiv.rotation.x = Math.PI / 2; wiper.add(wPiv);
  const wArm = new THREE.Mesh(G_BOX, wMat); wArm.scale.set(0.022, 0.40, 0.018); wArm.position.y = 0.20; wiper.add(wArm);
  const wBlade = new THREE.Mesh(G_BOX, wMat); wBlade.scale.set(0.018, 0.32, 0.032); wBlade.position.set(0.014, 0.39, 0.014); wiper.add(wBlade);
  wiper.position.set(-0.42, 2.05, -0.36); wiper.rotation.z = 0.62; g.add(wiper);
  // 보조 와이퍼(우측)
  const wiper2 = wiper.clone(); wiper2.position.set(0.34, 2.05, -0.365); wiper2.rotation.z = -0.62; g.add(wiper2);

  // 실내 조명 (운전실 은은한 초록 조명)
  const cabLight = new THREE.PointLight(0xb8efc6, 1.7, 4.8, 1.6);
  cabLight.position.set(0, 3.05, -1.35); g.add(cabLight);

  g.position.z = 0.20;   // 콘솔·계기판을 카메라에서 살짝 앞으로 → 시야 확보
  return { group: g, monCv, monTex, gaugeCv, gaugeTex, needleMat, gauges, lever, wiper, wiper2, dest };
}

/* ============================================================
   타이틀 쇼케이스 (3D 전시장 — 사진 배경 없음)
   ============================================================ */
let showTrainKey = null, showGroup = null;
function buildShowScene(){
  showScene = new THREE.Scene();
  showScene.background = new THREE.Color(0x050d09);
  showScene.fog = new THREE.FogExp2(0x050d09, 0.010);
  showCamera = new THREE.PerspectiveCamera(46, 0.5, 0.1, 400);
  const hemi = new THREE.HemisphereLight(0xdff5ea, 0x16261f, 1.25); showScene.add(hemi);
  const key = new THREE.SpotLight(0xffffff, 1000, 130, 0.55, 0.5, 1.5); key.position.set(18, 26, 24); key.target.position.set(0, 2, 0); showScene.add(key); showScene.add(key.target);
  const rim = new THREE.SpotLight(0x51ff9a, 800, 130, 0.6, 0.6, 1.5); rim.position.set(-22, 14, -18); rim.target.position.set(0, 2, 0); showScene.add(rim); showScene.add(rim.target);
  const warm = new THREE.PointLight(0xffb54a, 45, 42, 1.8); warm.position.set(10, 5, 12); showScene.add(warm);
  const fill = new THREE.PointLight(0x9fd8ff, 30, 40, 1.8); fill.position.set(-12, 6, 14); showScene.add(fill);
  showScene.environment = scene.environment;

  // 전시 무대: 짙은 메탈 원형 플랫폼 + 초록 링 + 레일
  const stageM = new THREE.MeshStandardMaterial({ color:0x16211b, roughness:0.28, metalness:0.75 });
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(19, 19.6, 0.5, 48), stageM); disc.position.y = -0.45; showScene.add(disc);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(14.2, 0.09, 8, 64), new THREE.MeshBasicMaterial({ color:0x4dff8e }));
  ring.rotation.x = Math.PI / 2; ring.position.y = -0.05; showScene.add(ring);
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(17.6, 0.05, 8, 64), new THREE.MeshBasicMaterial({ color:0x2a8f55 }));
  ring2.rotation.x = Math.PI / 2; ring2.position.y = -0.05; showScene.add(ring2);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(60, 40), new THREE.MeshStandardMaterial({ color:0x0a1310, roughness:0.45, metalness:0.45 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -0.72; showScene.add(floor);

  showGroup = new THREE.Group(); showScene.add(showGroup);

  // 뒤쪽 역명판 (해운대)
  const signMat = new THREE.MeshBasicMaterial({ map: makeSignTexture('해운대', 'Haeundae', 'metro'), toneMapped: false });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(15, 3.75), signMat);
  sign.position.set(0, 7.2, -44); showScene.add(sign);
  const signBack = new THREE.Mesh(G_BOX, new THREE.MeshStandardMaterial({ color:0x0d1a14, roughness:0.6, metalness:0.4 }));
  signBack.scale.set(15.6, 4.3, 0.3); signBack.position.set(0, 7.2, -44.25); showScene.add(signBack);
  // 레일 두 줄 + 침목
  const railMat = new THREE.MeshStandardMaterial({ color:0x9aa2a8, roughness:0.25, metalness:0.9 });
  for (const x of [-0.72, 0.72]){ const r = new THREE.Mesh(G_BOX, railMat); r.scale.set(0.09, 0.12, 26); r.position.set(x, 0.06, 0); showScene.add(r); }
  const sleeperM = new THREE.MeshStandardMaterial({ color:0x5a5046, roughness:0.95 });
  for (let i = -8; i <= 8; i++){ const s = new THREE.Mesh(G_BOX, sleeperM); s.scale.set(2.4, 0.12, 0.26); s.position.set(0, 0.0, i * 1.4); showScene.add(s); }
  const ballastM = new THREE.MeshStandardMaterial({ color:0x39332c, roughness:1.0 });
  const bl = new THREE.Mesh(G_BOX, ballastM); bl.scale.set(4.2, 0.14, 27); bl.position.set(0, -0.14, 0); showScene.add(bl);
}
function refreshShowTrain(){
  if (!showScene || !showGroup) return;
  const eq = (M.cos && M.cos.equip) || COS_DEFAULT;
  const key = (M.active || 't2000') + '|' + M.tier + '|v37|' + [eq.livery, eq.trim, eq.seat, eq.light, eq.prop].join(',');
  if (showTrainKey === key) return;
  showTrainKey = key;
  while (showGroup.children.length) { const c = showGroup.children.pop(); c.traverse(o => { if (o.geometry && o.geometry !== G_BOX && o.geometry !== G_PLANE && o.geometry !== G_CYL && o.geometry !== G_SPH) o.geometry.dispose(); }); }
  const model = buildTrainModel(M.active || 't2000', { dest: '해운대', cars: consistCars(M.active || 't2000') });
  model.group.position.set(0, 0, 36);
  showGroup.add(model.group);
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

/* ============================================================
   v3.4 창문 시점(객실 창가) — 화면 전체에 시원하게 열린 고속열차 둥근 창문 마스크
   · 좌석 등받이·천장 봉·두꺼운 사각 테두리 제거
   · 슬림한 다크 알루미늄/차콜 테두리 + 은은한 상단 유리 반사 하이라이트 + 미세한 블라인드 손잡이
   · 창 개구부는 완전 투명 → 창문 하나 너머로 달리는 바깥 풍경만 선명하게
   ============================================================ */
let _winMaskTex = null;
function windowMaskTexture(){
  if (_winMaskTex) return _winMaskTex;
  _winMaskTex = cvsTex(512, 1024, (g, w, h) => {
    const rr = (x, y, ww, hh, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + ww, y, x + ww, y + hh, r); g.arcTo(x + ww, y + hh, x, y + hh, r); g.arcTo(x, y + hh, x, y, r); g.arcTo(x, y, x + ww, y, r); g.closePath(); };
    // 바깥: 차콜 캐빈 트림 (프레임)
    const bg = g.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#252b3b'); bg.addColorStop(0.5, '#171b26'); bg.addColorStop(1, '#0b0e14');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    // 미세 브러시드 알루미늄 결
    const r = _rng(4411);
    for (let i = 0; i < 180; i++){ g.strokeStyle = 'rgba(255,255,255,' + (0.015 + r() * 0.03).toFixed(3) + ')'; g.lineWidth = 1; const y = r() * h; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y + (r() - 0.5) * 3); g.stroke(); }
    // 창 개구부 (둥근 모서리) — 프레임 두께: 좌우 20px, 위 42px, 아래 64px
    const x0 = 20, y0 = 42, x1 = w - 20, y1 = h - 64, R = 62;
    g.save(); g.globalCompositeOperation = 'destination-out';
    rr(x0, y0, x1 - x0, y1 - y0, R); g.fill(); g.restore();
    // 슬림 프레임 립 (알루미늄 하이라이트 + 블랙 가스켓)
    g.lineJoin = 'round';
    g.strokeStyle = '#8791a6'; g.lineWidth = 5; rr(x0 - 3, y0 - 3, x1 - x0 + 6, y1 - y0 + 6, R + 3); g.stroke();
    g.strokeStyle = '#2a3040'; g.lineWidth = 9; rr(x0 + 2, y0 + 2, x1 - x0 - 4, y1 - y0 - 4, R - 2); g.stroke();
    g.strokeStyle = 'rgba(6,8,12,0.92)'; g.lineWidth = 7; rr(x0 + 9, y0 + 9, x1 - x0 - 18, y1 - y0 - 18, R - 8); g.stroke();
    // 상단 유리 반사 하이라이트 (사선 소프트 밴드) + 창틀 안쪽 섀도
    g.save(); rr(x0 + 14, y0 + 14, x1 - x0 - 28, y1 - y0 - 28, R - 12); g.clip();
    const rg = g.createLinearGradient(0, y0, w * 0.9, y0 + 300);
    rg.addColorStop(0, 'rgba(255,255,255,0.26)'); rg.addColorStop(0.35, 'rgba(255,255,255,0.07)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = rg;
    g.beginPath(); g.moveTo(w * 0.50, y0); g.lineTo(w * 0.80, y0); g.lineTo(w * 0.34, y0 + 330); g.lineTo(w * 0.22, y0 + 330); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.12)';
    g.beginPath(); g.moveTo(w * 0.86, y0); g.lineTo(w * 0.93, y0); g.lineTo(w * 0.52, y0 + 280); g.lineTo(w * 0.48, y0 + 280); g.closePath(); g.fill();
    const sh = g.createLinearGradient(0, y0, 0, y0 + 46); sh.addColorStop(0, 'rgba(0,0,0,0.42)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = sh; g.fillRect(x0, y0, x1 - x0, 48);
    const sh2 = g.createLinearGradient(0, y1 - 40, 0, y1); sh2.addColorStop(0, 'rgba(0,0,0,0)'); sh2.addColorStop(1, 'rgba(0,0,0,0.30)');
    g.fillStyle = sh2; g.fillRect(x0, y1 - 40, x1 - x0, 40);
    g.restore();
    // 상단 슬림 블라인드 하우징 + 미세한 손잡이
    g.fillStyle = '#262c3b'; rr(x0 + 26, y0 + 10, x1 - x0 - 52, 26, 13); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.22)'; rr(x0 + 30, y0 + 13, x1 - x0 - 60, 5, 3); g.fill();
    g.fillStyle = '#1b202c'; rr(w / 2 - 15, y0 + 34, 30, 54, 10); g.fill();
    g.fillStyle = '#d9b98a'; rr(w / 2 - 8, y0 + 42, 16, 6, 3); g.fill();
    rr(w / 2 - 7, y0 + 54, 14, 26, 6); g.fill();
    // 하단 프레임 각인 (ZZX-01 · PANORAMA WINDOW) + 로즈 포인트 라인
    g.fillStyle = '#e84d8a'; g.fillRect(x0 + 30, y1 + 26, 64, 4);
    g.fillStyle = '#6d768b'; g.textAlign = 'left'; g.textBaseline = 'middle';
    g.font = "800 18px 'Barlow Condensed', Pretendard, sans-serif"; g.fillText('PANORAMA WINDOW', x0 + 104, y1 + 29);
  }, { aniso: 8 });
  return _winMaskTex;
}
function buildWindowRig(style){
  const g = new THREE.Group(); g.name = 'winRig'; g.visible = false;
  // 화면 전체를 감싸는 창문 마스크 (카메라 로컬 z = -0.09) — 프레임 밖은 불투명, 창 안은 투명
  const mask = new THREE.Mesh(G_PLANE, new THREE.MeshBasicMaterial({ map: windowMaskTexture(), transparent:true, depthTest:false, depthWrite:false, toneMapped:false, side:THREE.DoubleSide }));
  mask.name = 'winMask'; mask.position.set(0, 0, -0.09); mask.renderOrder = 900; mask.frustumCulled = false;
  g.add(mask); g.userData = { mask, style };
  return g;
}
