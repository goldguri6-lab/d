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
  ktx:      { body:0xf2f5f8, rib:0xd5d9dd, stripe1:0x1e5fae, stripe2:0x12305e, glass:0x102030, seat:0x3d4f6b, roof:0xc3c9ce, doorBody:'#f0f3f6', doorGlass:'#122030', ledColor:'#7fd0ff', kind:'ktx', num:'1001' },
  freight:  { body:0xe2761c, rib:0xc26716, stripe1:0xf2a93a, stripe2:0x12305e, glass:0x0e1319, seat:0x3a3028, roof:0x2e3338, doorBody:'#e2761c', doorGlass:'#0e1319', ledColor:'#ffd76a', kind:'freight', num:'7301' }
};
const TRAIN_CAR_LEN = 18.0, TRAIN_CAR_BODY = 17.6;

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
  const doorMat = new THREE.MeshPhongMaterial({ map: makeDoorLeafTexture(st.doorBody, stripeHex1, stripeHex2, st.doorGlass), shininess: 80, specular: 0xa8b8c8, color: 0xffffff });
  const glassMat = new THREE.MeshPhongMaterial({ color: st.glass, transparent: true, opacity: 0.32, shininess: 180, specular: 0xbcd6e8, depthWrite: false });
  const hvacMat = new THREE.MeshLambertMaterial({ map: hvacTexture() });
  const numMat = new THREE.MeshLambertMaterial({ map: trainNumberTexture(st.num || '2917') });
  const ledTex = makeLedTexture(dest, st.ledColor);
  const ledMat = new THREE.MeshBasicMaterial({ map: ledTex, toneMapped: false });
  const frontLedTex = makeLedTexture(isKtx ? 'KTX ' + dest : (st.kind === 'mug' ? dest : dest), st.ledColor);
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
  const nCars = opts.cars || 4;
  const dest = opts.dest || '해운대';
  const group = new THREE.Group();
  const frontDetails = new THREE.Group();
  const doors = [];
  const doorOffsets = [];
  const T = makeTrainMaterials(kindKey, st, dest);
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
      m.skinBox('skin', st.body, 0.08, topY - floorY, 7.48, wx, (topY + floorY) / 2, 0, 0,0,0, 0.5);
      m.skinBox('skin', st.body, 0.08, topY - floorY, 3.54, wx, (topY + floorY) / 2, -7.03, 0,0,0, 0.5);
      m.skinBox('skin', st.body, 0.08, topY - floorY, 3.54, wx, (topY + floorY) / 2, 7.03, 0,0,0, 0.5);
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
      // 측면 창문 (알루미늄 프레임/고무 몰딩 + 반투명 유리)
      const gx = s * (W + 0.015);
      const addWin = (wz, ww, hh, wy) => {
        hh = hh || 0.86; wy = wy || 2.58;
        m.box('glass', 0xffffff, 0.035, hh, ww, gx, wy, wz);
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
      m.box('cabin', 0x77828a, 2.5, 0.05, iLen, 0, 1.09, iCz);                       // 객실 바닥
      m.box('cabin', 0xe2e9ee, 2.5, 0.05, iLen, 0, 3.88, iCz);                       // 천장
      for (const s of [-1, 1]){
        m.box('cabin', 0xd6dde2, 0.03, 1.0, iLen - 0.05, s * (W - 0.10), 1.60, iCz);  // 창 아래 내벽
        m.box('cabin', 0xd6dde2, 0.03, 0.78, iLen - 0.05, s * (W - 0.10), 3.47, iCz); // 창 위 내벽
      }
      // 천장 형광등 스트립 (양쪽 + 중앙)
      for (const lx of [-0.62, 0.62]) m.box('emit', 0xfffbe8, 0.22, 0.04, iLen - 2.2, lx, 3.84, iCz);
      m.box('emit', 0xfff4d8, 0.14, 0.03, iLen - 2.2, 0, 3.85, iCz);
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
          m.box('cabin', st.seat, 0.50, 0.14, len, s * 1.02, 1.42, cz);
          m.box('cabin', 0x3b7fb5, 0.46, 0.05, len, s * 1.02, 1.51, cz);
          m.box('cabin', st.seat, 0.12, 0.44, len, s * 1.27, 1.64, cz);
          for (let k = -Math.floor(len/0.8); k <= Math.floor(len/0.8); k++) m.box('cabin', 0x2d5d82, 0.44, 0.04, 0.05, s * 1.02, 1.53, cz + k * 0.8);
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
  const nCars = opts.cars || 4;
  const dest = opts.dest || '동대구';
  const group = new THREE.Group();
  const frontDetails = new THREE.Group();
  const doors = [];
  const doorOffsets = [];
  const T = makeTrainMaterials(kindKey, st, dest);
  const { doorMat, glassMat, hvacMat, numMat, ledMat, glowMat, mats } = T;
  const BLUE = 0x0054a6, RED = 0xd62631, DARK = 0x2b3136, ROOFG = 0x9aa2a8;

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
      m.skinBox('skin', st.body, 0.09, topY - floorY, (endZ - doorW/2) * 2, wx, (topY + floorY) / 2, 0, 0,0,0, 0.5);
      for (const ez of [-endZ, endZ]){
        m.skinBox('skin', st.body, 0.09, topY - 3.0, doorW + 0.04, wx, (topY + 3.0) / 2, ez, 0,0,0, 0.5);
        m.skinBox('skin', st.body, 0.09, 0.34, doorW + 0.04, wx, floorY + 0.17, ez, 0,0,0, 0.5);
        const outer = L - (endZ + doorW/2);
        if (outer > 0.05) m.skinBox('skin', st.body, 0.09, topY - floorY, outer, wx, (topY + floorY) / 2, s0sign(ez, endZ + doorW/2 + outer/2), 0,0,0, 0.5);
      }
      const sx = s * (W + 0.024);
      // 리버리: 창 아래 네이비 블루 + 선명한 코레일 레드 띠 + 하단 얇은 블루
      m.box('gloss', 0x004ea2, 0.05, 0.17, L * 2 - 0.1, sx, 2.06, 0);
      m.box('gloss', 0xd62631, 0.055, 0.2, L * 2 - 0.1, sx, 2.245, 0);
      m.box('gloss', 0xf7f9fa, 0.056, 0.045, L * 2 - 0.1, sx, 2.165, 0);
      m.box('gloss', 0x004ea2, 0.05, 0.1, L * 2 - 0.1, sx, 1.02, 0);
      m.box('matte', DARK, 0.1, 0.3, L * 2 - 0.1, s * (W - 0.16), 0.62, 0);
      // 여객용 창문 6개
      const wZs = [-6.05, -3.65, -1.25, 1.25, 3.65, 6.05];
      for (const wz of wZs){
        m.box('glass', 0xffffff, 0.035, 0.8, 1.6, s * (W + 0.028), 2.9, wz);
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
    m.box('cabin', 0x77828a, 2.56, 0.05, L * 2 - 0.2, 0, floorY + 0.03, 0);
    m.box('cabin', 0xe6ecf0, 2.56, 0.05, L * 2 - 0.2, 0, topY - 0.14, 0);
    for (const s of [-1, 1]){
      m.box('cabin', 0xd9dfe3, 0.03, 0.78, L * 2 - 0.2, s * (W - 0.11), 1.42, 0);
      m.box('cabin', 0xd9dfe3, 0.03, 0.55, L * 2 - 0.2, s * (W - 0.11), 3.52, 0);
    }
    for (const lx of [-0.55, 0.55]) m.box('emit', 0xfffbe8, 0.2, 0.04, L * 1.7, lx, topY - 0.18, 0);
    for (let row = -3; row <= 3; row++){
      const rz = row * 1.95;
      if (Math.abs(rz) > 6.4) continue;
      for (const s of [-1, 1]){
        for (const d of [-0.34, 0.34]){
          m.box('cabin', 0x2e6b57, 0.62, 0.13, 0.56, s * 0.78, 1.42, rz + d);
          m.box('cabin', 0x3a8770, 0.6, 0.05, 0.52, s * 0.78, 1.50, rz + d);
          m.box('cabin', 0x2e6b57, 0.62, 0.5, 0.1, s * 0.78, 1.7, rz + d + (d > 0 ? 0.29 : -0.29));
          m.box('cabin', 0xe4e8ea, 0.5, 0.18, 0.03, s * 0.78, 1.86, rz + d + (d > 0 ? 0.34 : -0.34));
        }
      }
      m.box('cabin', 0x6d777d, 0.36, 0.06, 0.9, 0, 1.1, rz);
    }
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
   ③ KTX-산천 (110000/140000호대) — 실제 산천어 머리형 유선 노즈콘 파워카 + 고속 객차
      납작·광폭·장축 노즈 / 랩어라운드 블랙 바이저 / 매립형 LED 헤드라이트 /
      코레일 블루+네이비 사선 띠 / 히든 커플러 커버
   ============================================================ */
const KTX_NOSE_LEN = 6.4;
const _ktxNoseTexCache = {};
function ktxNoseProfile(t){
  const sm = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  const st = sm(t);
  const top = 4.18 - (4.18 - 1.66) * Math.pow(st, 1.18);       // 지붕선: 4.18 → 1.66 (길게 흘러내리는 유선형)
  const bot = 0.64 + 0.24 * Math.pow(t, 1.7);                  // 밑면: 0.64 → 0.88 (살짝 들림)
  const sy  = 3.84 - (3.84 - 1.24) * Math.pow(st, 0.88);       // 최대 폭(숄더) 높이
  const rx  = Math.max(0.012, 1.385 * (1 - 0.62 * Math.pow(t, 2.1)) * Math.sqrt(Math.max(0, 1 - Math.pow(t, 14))));
  return { z: 8.8 + t * KTX_NOSE_LEN, yc: sy, rx, ryTop: Math.max(0.02, top - sy), ryBot: Math.max(0.02, sy - bot),
           pTop: 3.8 - 1.8 * st, pBot: 4.4 - 2.25 * st, p: 2.5, v: t };
}
function makeKtxNoseTexture(variant){
  const vkey = variant || 'front';
  if (_ktxNoseTexCache[vkey]) return _ktxNoseTexCache[vkey];
  const tex = cvsTex(1024, 512, (g,w,h) => {
    // u: 0..1 = 단면 둘레 (uShift 0.5 → 바닥 중앙 u=0/1, 옆면 0.25/0.75, 천장 0.5)
    // canvas y: 위(t=1, 노즈 끝) → 아래(t=0, 차체 쪽)
    const Y = t => (1 - t) * h;
    g.fillStyle = '#f5f7fa'; g.fillRect(0, 0, w, h);
    const sg = g.createLinearGradient(0, 0, 0, h);
    sg.addColorStop(0, 'rgba(255,255,255,0.42)'); sg.addColorStop(0.5, 'rgba(232,238,245,0.15)'); sg.addColorStop(1, 'rgba(176,190,204,0.42)');
    g.fillStyle = sg; g.fillRect(0, 0, w, h);
    // 패널 이음매
    g.strokeStyle = 'rgba(118,132,148,0.34)'; g.lineWidth = 2;
    for (const tt of [0.08, 0.26, 0.45, 0.64, 0.82]){ g.beginPath(); g.moveTo(0, Y(tt)); g.lineTo(w, Y(tt)); g.stroke(); }
    // 띠 헬퍼: a(0=바닥 중앙, 0.25=옆, 0.5=천장) 구간을 양쪽 대칭으로
    const bandRow = (y0, y1, color, a0, a1) => {
      const xw = Math.max(1, (a1 - a0) * w);
      g.fillStyle = color;
      g.fillRect(a0 * w, y0, xw, y1 - y0);
      g.fillRect((1 - a1) * w, y0, xw, y1 - y0);
    };
    const N = 120;
    for (let i = 0; i < N; i++){
      const t0 = i / N, t1 = (i + 1) / N, tm = (t0 + t1) / 2;
      const y0 = Math.min(Y(t0), Y(t1)), y1 = Math.max(Y(t0), Y(t1)) + 1;
      // 차체 옆면 블루 밴드(y≈2.08~2.19, a≈0.185)에서 노즈 아래로 흘러내리는 사선 띠
      const cy = 0.188 * Math.pow(1 - tm, 1.45) + 0.032;
      const hw = 0.03 + 0.026 * (1 - tm);
      bandRow(y0, y1, '#12305e', cy + hw, cy + hw + 0.017);       // 네이비 상단 라인
      bandRow(y0, y1, '#1e5fae', cy - hw, cy + hw);               // 코레일 블루 본띠
      bandRow(y0, y1, '#5aa6e8', cy + hw + 0.026, cy + hw + 0.037); // 하늘색 핀스트라이프
      // 하단 스커트(짙은 회색)
      bandRow(y0, y1, '#39424b', 0, 0.03 + 0.055 * tm);
    }
    // KTX · KORAIL 워드마크 (양옆)
    g.fillStyle = '#0b3f80'; g.font = "900 60px 'Barlow Condensed', Pretendard, sans-serif"; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const uc of [0.33, 0.67]) g.fillText('KTX', uc * w, Y(0.21));
    g.fillStyle = '#1e5fae'; g.font = "700 22px 'Barlow Condensed', sans-serif";
    for (const uc of [0.33, 0.67]) g.fillText('KORAIL', uc * w, Y(0.265));
    // 노즈 끝단 표식 (전면=블루 / 후면=레드)
    g.fillStyle = vkey === 'front' ? '#1e5fae' : '#d62631';
    g.fillRect(0.34 * w, Y(0.965), 0.32 * w, 0.03 * h);
    // 미세 먼지·브러시 디테일
    const rg = _rng(4123);
    for (let i = 0; i < 110; i++){ g.fillStyle = 'rgba(110,124,138,' + (0.03 + rg() * 0.05).toFixed(2) + ')'; g.fillRect(rg() * w, rg() * h, 16 + rg() * 70, 1.4); }
  });
  tex.wrapS = THREE.RepeatWrapping;
  _ktxNoseTexCache[vkey] = tex;
  return tex;
}

function buildKtxConsist(kindKey, st, opts){
  const nCars = opts.cars || 4;
  const dest = opts.dest || '부산';
  const group = new THREE.Group();
  const frontDetails = new THREE.Group();
  const doors = [];
  const doorOffsets = [];
  const lightGlows = [];
  const T = makeTrainMaterials(kindKey, st, dest);
  const { doorMat, glassMat, hvacMat, numMat, ledMat, glowMat, mats } = T;
  const low = !!window.__LOWGFX;
  const noseMatF = low ? new THREE.MeshLambertMaterial({ map: makeKtxNoseTexture('front'), color: 0xffffff })
    : new THREE.MeshStandardMaterial({ map: makeKtxNoseTexture('front'), metalness: 0.42, roughness: 0.24, envMapIntensity: 1.15, color: 0xffffff });
  const noseMatR = low ? new THREE.MeshLambertMaterial({ map: makeKtxNoseTexture('tail'), color: 0xffffff })
    : new THREE.MeshStandardMaterial({ map: makeKtxNoseTexture('tail'), metalness: 0.42, roughness: 0.24, envMapIntensity: 1.15, color: 0xffffff });
  const visorMat = low ? new THREE.MeshPhongMaterial({ color: 0x0a1016, shininess: 120, specular: 0x9fb8d8 })
    : new THREE.MeshStandardMaterial({ color: 0x0a1118, roughness: 0.07, metalness: 0.4, envMapIntensity: 1.45 });
  const trimDark = new THREE.MeshLambertMaterial({ color: 0x0b0e11 });
  const W = 1.38, floorY = 0.98, topY = 3.86, roofY0 = 3.84, roofRise = 0.34, roofTop = roofY0 + roofRise;

  /* ---------- KTX-산천 노즈콘 빌더 (전면·후면 공통) ---------- */
  const buildNose = (parent, baseZ, isTail) => {
    const grp = new THREE.Group(); grp.position.z = baseZ; parent.add(grp);
    const NF = 24, frames = [];
    for (let i = 0; i <= NF; i++) frames.push(ktxNoseProfile(i / NF));
    // 1) 노즈 껍질 (납작·광폭 초타원 로프트 + 사선 리버리 텍스처)
    const nm = new Merger();
    const shell = loftGeometry(frames, 28, { uShift: 0.5 });
    nm.add(shell, 'nose', 0xffffff, new THREE.Matrix4()); shell.dispose();
    nm.build(grp, { nose: isTail ? noseMatR : noseMatF });
    // 2) 랩어라운드 블랙 바이저 운전실 전면 유리 + 고무 몰딩 + 와이퍼
    {
      const vf = [];
      for (let i = 0; i <= 14; i++){ const t = 0.255 + (0.715 - 0.255) * (i / 14); vf.push(ktxNoseProfile(t)); }
      const rim = loftGeometry(vf, 22, { a0: -1.13, a1: 1.13, uShift: 0.5, offset: 0.010 });
      const gls = loftGeometry(vf, 22, { a0: -1.03, a1: 1.03, uShift: 0.5, offset: 0.024 });
      const vm = new Merger();
      vm.add(rim, 'rim', 0x000000, new THREE.Matrix4());
      vm.add(gls, 'gls', 0x000000, new THREE.Matrix4());
      rim.dispose(); gls.dispose();
      vm.build(grp, { rim: trimDark, gls: visorMat });
      const wm = new Merger();
      for (const sx of [-1, 1]){
        const p0 = ktxNoseProfile(0.60), p1 = ktxNoseProfile(0.50);
        wm.strut('matte', 0x0c0f12, sx * 0.12, p0.yc + p0.ryTop * 0.985, p0.z + 0.03, sx * 0.52, p1.yc + p1.ryTop * 0.93, p1.z + 0.03, 0.035, 0.03);
      }
      wm.build(grp);
    }
    // 3) 매립형 LED 헤드라이트 포드 (노즈 좌우 · 날카로운 스트립) — 전조등(백색) / 후미등(적색)
    {
      const ledCol = isTail ? 0xff2a20 : 0xfff6dc;
      const ledMatL = new THREE.MeshBasicMaterial({ color: ledCol, toneMapped: false });
      const glowMatL = new THREE.MeshBasicMaterial({ map: TEX.glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: ledCol, opacity: 0.7 });
      const pp = ktxNoseProfile(0.845);
      const pAng = pp.pTop;
      const bx = pp.rx * Math.pow(Math.sin(1.0), 2 / pAng);
      const by = pp.yc + pp.ryTop * Math.pow(Math.cos(1.0), 2 / pAng);
      const bz = pp.z - 0.10;
      for (const sx of [-1, 1]){
        const bez = new THREE.Mesh(G_BOX, trimDark);
        bez.scale.set(0.60, 0.18, 0.10); bez.position.set(sx * bx * 0.94, by - 0.02, bz);
        bez.rotation.set(-0.42, sx * -0.48, sx * 0.20);
        grp.add(bez);
        const led = new THREE.Mesh(G_BOX, ledMatL);
        led.scale.set(0.46, 0.085, 0.05); led.position.set(sx * (bx * 0.94 + 0.035), by + 0.005, bz + 0.045);
        led.rotation.set(-0.42, sx * -0.48, sx * 0.20);
        grp.add(led);
        const drl = new THREE.Mesh(G_BOX, ledMatL);
        drl.scale.set(0.34, 0.028, 0.03); drl.position.set(sx * (bx * 0.94 - 0.02), by + 0.12, bz + 0.005);
        drl.rotation.set(-0.42, sx * -0.48, sx * 0.20 - sx * 0.32);
        grp.add(drl);
        const gl = new THREE.Mesh(G_PLANE, glowMatL);
        gl.scale.set(0.95, 0.72, 1); gl.position.set(sx * (bx * 0.94 + 0.09), by + 0.02, bz + 0.18);
        gl.rotation.set(-0.35, sx * -0.32, 0);
        gl.userData.disposable = true;
        grp.add(gl); lightGlows.push(gl);
      }
    }
    // 4) 히든 커플러 커버 (노즈 끝 아래 매립 해치) + 스커트
    {
      const cm = new Merger();
      cm.box('matte', 0x1c2228, 0.56, 0.30, 0.52, 0, 1.00, 8.8 + KTX_NOSE_LEN - 0.36, -0.20, 0, 0);
      cm.box('gloss', 0xb9c2ca, 0.50, 0.22, 0.44, 0, 1.01, 8.8 + KTX_NOSE_LEN - 0.33, -0.20, 0, 0);
      cm.box('gloss', 0x9aa5ae, 0.44, 0.05, 0.10, 0, 1.11, 8.8 + KTX_NOSE_LEN - 0.18, -0.20, 0, 0);
      cm.box('matte', 0x2a3035, 0.92, 0.12, 1.5, 0, 0.70, 8.8 + 2.2);
      cm.box('matte', 0x2a3035, 0.62, 0.12, 1.4, 0, 0.70, 8.8 + 4.0);
      cm.build(grp);
    }
    return grp;
  };

  /* ---------- 파워카 (0번 칸): 차체 + 유선형 노즈콘 ---------- */
  {
    const car = new THREE.Group();
    car.position.z = -0.5 * TRAIN_CAR_LEN;
    group.add(car);
    const m = new Merger();
    const L = 8.8, endZ = L - 1.0, doorW = 0.7;

    for (const s of [-1, 1]){
      const wx = s * (W - 0.045);
      // 측면: 양끝 출입문 제외한 매끈한 차체 (앞쪽은 노즈콘이 이어짐)
      m.skinBox('skin', st.body, 0.09, topY - floorY, 13.6, wx, (topY + floorY) / 2, -1.0, 0,0,0, 0.5);
      m.skinBox('skin', st.body, 0.09, topY - 2.9, doorW + 0.04, wx, (topY + 2.9) / 2, endZ, 0,0,0, 0.5);
      m.skinBox('skin', st.body, 0.09, 0.34, doorW + 0.04, wx, floorY + 0.17, endZ, 0,0,0, 0.5);
      m.skinBox('skin', st.body, 0.09, topY - floorY, 0.52, wx, (topY + floorY) / 2, L - 0.26, 0,0,0, 0.5);   // 노즈 연결 숄더 패널 (끊김 없음)
      // 측면 숄더 윙 (노즈 시작부까지 매끈하게 덮는 곡면)
      m.box('gloss', st.body, 0.05, 1.02, 1.5, s * (W - 0.02), 3.33, L - 0.62);
      const sx = s * (W + 0.024);
      // 짙은 창밴드 (연속) + 작은 고속열차 창문 5개
      m.box('gloss', 0x1a232c, 0.045, 0.48, 12.6, sx, 2.7, -1.2);
      for (const wz of [-6.2, -3.4, -0.6, 2.2, 5.0]){
        m.box('glass', 0xffffff, 0.032, 0.36, 0.92, s * (W + 0.03), 2.7, wz);
        m.box('gloss', 0x0e151b, 0.05, 0.04, 1.0, sx, 2.93, wz);
        m.box('gloss', 0x0e151b, 0.05, 0.04, 1.0, sx, 2.47, wz);
      }
      // 블루 밴드 · 실버 하단 · 스커트
      m.box('gloss', 0x1e5fae, 0.05, 0.18, 13.4, sx, 2.08, -0.9);
      m.box('gloss', 0x12305e, 0.052, 0.06, 13.4, sx, 2.19, -0.9);
      m.box('gloss', 0x5aa6e8, 0.052, 0.025, 13.4, sx, 2.24, -0.9);
      m.box('gloss', 0x8f979e, 0.05, 0.16, 13.4, sx, 1.18, -0.9);
      m.box('matte', 0x2a3035, 0.1, 0.3, 13.6, s * (W - 0.15), 0.7, -0.9);
      // 출입문 프레임
      m.box('matte', 0x1b2228, 0.1, 2.3, 0.06, sx, 1.98, endZ - doorW/2 - 0.03);
      m.box('matte', 0x1b2228, 0.1, 2.3, 0.06, sx, 1.98, endZ + doorW/2 + 0.03);
      m.box('matte', 0x1b2228, 0.1, 0.07, doorW + 0.12, sx, 2.94, endZ);
      m.box('metal', 0x8b9398, 0.3, 0.06, doorW + 0.1, s * (W + 0.08), 0.82, endZ);
      m.cyl('metal', 0xd2d8dc, 0.024, 0.024, 1.0, 8, s * (W + 0.16), 2.0, endZ + doorW/2 + 0.13);
    }
    // 바닥 · 지붕 (노즈 시작부까지 연장해 이음매 없음)
    m.box('matte', 0x8f979c, 2.5, 0.07, 16.0, 0, floorY - 0.02, -0.85);
    m.box('matte', 0x2b3034, 2.5, 0.12, 16.1, 0, 0.65, -0.85);
    {
      const roof = roofArchGeometry(W + 0.015, roofY0, roofRise, -8.75, 8.8, 12, 0.5, 0.5);
      m.add(roof, 'roofskin', st.roof, new THREE.Matrix4()); roof.dispose();
    }
    // 지붕 장비: HVAC 1기 + 덕트 + 팬터그래프(파워카 후미) + 안테나
    addHvac(m, roofTop - 0.08, -4.4, 3.2, 1.3);
    m.box('metal', 0x9aa2a8, 0.2, 0.07, 15.4, 0, roofTop - 0.03, -0.9);
    for (const ix of [-0.45, 0.45]) for (let k = 0; k < 4; k++) m.cyl('matte', 0x7a5642, 0.09, 0.09, 0.05, 8, ix, roofTop + 0.15 + k * 0.07, -6.8);
    addPantograph(m, 0, roofTop + 0.0, -7.2);
    m.cyl('metal', 0x9aa1a6, 0.022, 0.022, 0.9, 6, 0.8, roofTop + 0.4, -1.0); m.sph('matte', 0x30363b, 0.05, 0.8, roofTop + 0.86, -1.0);

    // 내부 (운전실 뒤 승객실 — 앞쪽 운전실 공간은 비움)
    m.box('cabin', 0xe2e9ee, 2.5, 0.05, 5.6, 0, 3.62, -5.7);
    for (const lx of [-0.5, 0.5]) m.box('emit', 0xfffbe8, 0.2, 0.04, 4.6, lx, 3.58, -5.7);
    m.box('cabin', 0xdfe5e9, 2.5, 2.6, 0.08, 0, 2.3, -2.72);
    m.box('cabin', 0x8d979d, 0.75, 1.9, 0.05, 0, 1.95, -2.67);
    for (const s of [-1, 1]){
      for (const wz of [-6.2, -3.4]){
        m.box('cabin', 0x3d4f6b, 0.62, 0.14, 0.5, s * 0.74, 1.34, wz - 0.3);
        m.box('cabin', 0x3d4f6b, 0.62, 0.52, 0.1, s * 0.74, 1.6, wz - 0.56);
        m.box('cabin', 0x3d4f6b, 0.62, 0.14, 0.5, s * 0.74, 1.34, wz + 0.3);
        m.box('cabin', 0x3d4f6b, 0.62, 0.52, 0.1, s * 0.74, 1.6, wz + 0.56);
      }
    }
    // 대차 2기 (파워카는 동력 대차)
    for (const bz of [6.0, -4.4]) addBogie(m, { bz, axles: [bz - 1.05, bz + 1.05], r: 0.43, frameCol: 0x24292d });
    // 언더프레임
    m.box('matte', 0x2c3237, 1.9, 0.42, 2.4, 0, 0.62, 0.8);
    for (const ux of [-0.98, 0.98]) for (let k = 0; k < 6; k++) m.box('metal', 0x4b535a, 0.03, 0.36, 0.1, ux, 0.62, -0.2 + k * 0.4);
    addCylTo(m, 'metal', 0x6a7278, 0.12, 1.5, 10, 0.5, 0.5, 2.4, Math.PI / 2, 0, 0);

    m.build(car, mats);
    // 파워카 차호판
    for (const s of [-1, 1]){
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.18), numMat);
      plate.position.set(s * (W + 0.058), 3.42, s > 0 ? -6.8 : 4.2);
      plate.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2; plate.userData.disposable = true; car.add(plate);
    }
    // 파워카 출입문 (인스턴스)
    {
      const leaves = [];
      for (const s of [-1, 1]) leaves.push({ x: s * (W + 0.02), y: 1.97, z: endZ, baseZ: endZ, w: 0.06, h: 2.24, d: doorW, dir: 1, side: s });
      const instArr = makeDoorInstances(car, doorMat, leaves);
      for (const d of instArr) doors.push(d);
      doorOffsets.push(0.5 * TRAIN_CAR_LEN - endZ);
    }
    // ---------- 유선형 노즈콘 (frontDetails에 추가: 운전실 시점에서 숨김) ----------
    buildNose(frontDetails, -0.5 * TRAIN_CAR_LEN, false);
  }

  /* ---------- 1..n-1번 칸: 고속 객차 (양끝 출입문 · 작은 창) ---------- */
  for (let ci = 1; ci < nCars; ci++){
    const car = new THREE.Group();
    car.position.z = -(ci + 0.5) * TRAIN_CAR_LEN;
    group.add(car);
    const m = new Merger();
    const L = 8.8, endZ = L - 1.0, doorW = 0.7;
    for (const s of [-1, 1]){
      const wx = s * (W - 0.045);
      m.skinBox('skin', st.body, 0.09, topY - floorY, (endZ - doorW/2) * 2, wx, (topY + floorY) / 2, 0, 0,0,0, 0.5);
      for (const ez of [-endZ, endZ]){
        m.skinBox('skin', st.body, 0.09, topY - 2.9, doorW + 0.04, wx, (topY + 2.9) / 2, ez, 0,0,0, 0.5);
        m.skinBox('skin', st.body, 0.09, 0.34, doorW + 0.04, wx, floorY + 0.17, ez, 0,0,0, 0.5);
        const outer = L - (endZ + doorW/2);
        if (outer > 0.05) m.skinBox('skin', st.body, 0.09, topY - floorY, outer, wx, (topY + floorY) / 2, s0sign(ez, endZ + doorW/2 + outer/2), 0,0,0, 0.5);
      }
      const sx = s * (W + 0.024);
      m.box('gloss', 0x1a232c, 0.045, 0.48, 12.4, sx, 2.7, 0);
      for (const wz of [-5.4, -2.7, 0, 2.7, 5.4]){
        m.box('glass', 0xffffff, 0.032, 0.36, 0.92, s * (W + 0.03), 2.7, wz);
        m.box('gloss', 0x0e151b, 0.05, 0.04, 1.0, sx, 2.93, wz);
        m.box('gloss', 0x0e151b, 0.05, 0.04, 1.0, sx, 2.47, wz);
      }
      m.box('gloss', 0x1e5fae, 0.05, 0.18, L * 2 - 0.1, sx, 2.08, 0);
      m.box('gloss', 0x12305e, 0.052, 0.06, L * 2 - 0.1, sx, 2.19, 0);
      m.box('gloss', 0x5aa6e8, 0.052, 0.025, L * 2 - 0.1, sx, 2.24, 0);
      m.box('gloss', 0x8f979e, 0.05, 0.16, L * 2 - 0.1, sx, 1.18, 0);
      m.box('matte', 0x2a3035, 0.1, 0.3, L * 2 - 0.16, s * (W - 0.15), 0.7, 0);
      for (const ez of [-endZ, endZ]){
        m.box('matte', 0x1b2228, 0.1, 2.3, 0.06, sx, 1.98, ez - doorW/2 - 0.03);
        m.box('matte', 0x1b2228, 0.1, 2.3, 0.06, sx, 1.98, ez + doorW/2 + 0.03);
        m.box('matte', 0x1b2228, 0.1, 0.07, doorW + 0.12, sx, 2.94, ez);
        m.box('metal', 0x8b9398, 0.3, 0.06, doorW + 0.1, s * (W + 0.08), 0.82, ez);
        m.cyl('metal', 0xd2d8dc, 0.024, 0.024, 1.0, 8, s * (W + 0.16), 2.0, ez + doorW/2 + 0.13);
      }
    }
    m.box('matte', 0x8f979c, 2.5, 0.07, L * 2 - 0.14, 0, floorY - 0.02, 0);
    m.box('matte', 0x2b3034, 2.5, 0.12, L * 2 - 0.14, 0, 0.65, 0);
    {
      const roof = roofArchGeometry(W + 0.015, roofY0, roofRise, -L + 0.05, L - 0.05, 12, 0.5, 0.5);
      m.add(roof, 'roofskin', st.roof, new THREE.Matrix4()); roof.dispose();
    }
    for (const hz of [3.6, -3.6]) addHvac(m, roofTop - 0.08, hz, 2.8, 1.3);
    m.box('metal', 0x9aa2a8, 0.2, 0.07, L * 2 - 0.5, 0, roofTop - 0.03, 0);
    // 내부
    m.box('cabin', 0xe2e9ee, 2.5, 0.05, L * 2 - 0.3, 0, 3.62, 0);
    for (const lx of [-0.5, 0.5]) m.box('emit', 0xfffbe8, 0.2, 0.04, L * 1.7, lx, 3.58, 0);
    for (const s of [-1, 1]) for (const wz of [-5.4, -2.7, 0, 2.7, 5.4]){
      m.box('cabin', 0x3d4f6b, 0.62, 0.14, 0.5, s * 0.74, 1.34, wz - 0.3);
      m.box('cabin', 0x3d4f6b, 0.62, 0.52, 0.1, s * 0.74, 1.6, wz - 0.56);
      m.box('cabin', 0x3d4f6b, 0.62, 0.14, 0.5, s * 0.74, 1.34, wz + 0.3);
      m.box('cabin', 0x3d4f6b, 0.62, 0.52, 0.1, s * 0.74, 1.6, wz + 0.56);
    }
    for (const bz of [6.0, -6.0]) addBogie(m, { bz, axles: [bz - 1.05, bz + 1.05], r: 0.43, frameCol: 0x24292d });
    m.box('matte', 0x2c3237, 1.9, 0.42, 2.4, 0, 0.62, 0);
    for (const ux of [-0.98, 0.98]) for (let k = 0; k < 5; k++) m.box('metal', 0x4b535a, 0.03, 0.36, 0.1, ux, 0.62, -1.0 + k * 0.5);
    addCylTo(m, 'metal', 0x6a7278, 0.12, 1.4, 10, 0.5, 0.5, -2.4, Math.PI / 2, 0, 0);

    m.build(car, mats);
    {
      const leaves = [];
      for (const s of [-1, 1]) for (const ez of [-endZ, endZ]) leaves.push({ x: s * (W + 0.02), y: 1.97, z: ez, baseZ: ez, w: 0.06, h: 2.24, d: doorW, dir: ez > 0 ? 1 : -1, side: s });
      const instArr = makeDoorInstances(car, doorMat, leaves);
      for (const d of instArr) doors.push(d);
      for (const ez of [-endZ, endZ]){ doorOffsets.push((ci + 0.5) * TRAIN_CAR_LEN - ez); doorOffsets.push((ci + 0.5) * TRAIN_CAR_LEN + ez); }
    }
    for (const s of [-1, 1]){
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.18), numMat);
      plate.position.set(s * (W + 0.058), 3.42, s > 0 ? 6.6 : -6.6);
      plate.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2; plate.userData.disposable = true; car.add(plate);
    }
    // 맨 뒤 칸: 유선형 테일 노즈 (뒤쪽 -z 방향)
    if (ci === nCars - 1){
      const tailGrp = new THREE.Group();
      tailGrp.position.z = car.position.z; tailGrp.rotation.y = Math.PI;
      frontDetails.add(tailGrp);
      buildNose(tailGrp, 0, true);
    }
  }

  // 차량 간 자바라
  {
    const gm = new Merger();
    for (let ci = 0; ci < nCars - 1; ci++){
      const bz = -(ci + 1) * TRAIN_CAR_LEN;
      for (let k = 0; k < 8; k++) gm.box('matte', k % 2 ? 0x181c20 : 0x262c31, k % 2 ? 2.74 : 2.6, 3.08, 0.06, 0, 2.42, bz - 0.21 + k * 0.06);
      gm.box('matte', 0x14181b, 2.76, 0.1, 0.5, 0, 4.08, bz);
      gm.box('matte', 0x1c2024, 0.42, 0.28, 0.62, 0, 0.84, bz);
    }
    gm.build(group);
  }
  addTrainShadows(group, nCars, 4.5, 19.5);
  group.add(frontDetails);
  return { group, frontDetails, doors, doorMat, length: nCars * TRAIN_CAR_LEN, kind: kindKey, nCars, textures: [T.ledTex, T.frontLedTex], doorOffsets, style: 'ktx', lightGlows };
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
  const key = (M.active || 't2000') + '|' + M.tier + '|v3';
  if (showTrainKey === key) return;
  showTrainKey = key;
  while (showGroup.children.length) { const c = showGroup.children.pop(); c.traverse(o => { if (o.geometry && o.geometry !== G_BOX && o.geometry !== G_PLANE && o.geometry !== G_CYL && o.geometry !== G_SPH) o.geometry.dispose(); }); }
  const model = buildTrainModel(M.active || 't2000', { dest: '해운대', cars: 4 });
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
