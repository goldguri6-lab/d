/* =========================================================================
   sukuna.js — 「료멘 스쿠나 해금」 시네마틱 컷신 연출 모듈
   -------------------------------------------------------------------------
   약 22초 단일 컷. 카메라 키프레임(오비트·줌인·저앵글·급강하)과 함께
   하늘/안개가 핏빛으로 물들고, 봉인탑 위로 복마어주자 사당이 솟아오르며,
   거대한 스쿠나 실루엣이 강림한다. 해체·팔 참격, 흑섬 번개, 충격파,
   화염·연기 폭풍을 bfx.js 풀가동으로 겹치고, 마지막에 타이틀을 띄운다.

   createSukunaCutscene(THREE, { scene, camera, BFX, focus, hooks })
     → { start(), update(delta), skip(), isActive(), phase(), dispose() }
   ========================================================================= */

const TAU = Math.PI * 2;

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}
function smoothstep(t) {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
}
function easeInOut(t) {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}
function lerp(a, b, t) {
  return a + (b - a) * t;
}

/* -------------------------------------------------------------- 텍스처 */
function canvas2d(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

function makeRadialTexture(THREE, stops) {
  const c = canvas2d(256, 256);
  const g = c.getContext("2d");
  const grad = g.createRadialGradient(128, 128, 2, 128, 128, 128);
  for (const [pos, color] of stops) grad.addColorStop(pos, color);
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeRiftTexture(THREE) {
  const W = 256;
  const H = 1024;
  const c = canvas2d(W, H);
  const g = c.getContext("2d");
  g.clearRect(0, 0, W, H);
  // 세로로 갈라진 하늘 균열
  const grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, "rgba(255,255,255,0)");
  grad.addColorStop(0.18, "rgba(255,60,60,0.85)");
  grad.addColorStop(0.55, "rgba(255,255,255,0.98)");
  grad.addColorStop(0.9, "rgba(255,40,40,0.7)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(W * 0.5, 0);
  let x = W * 0.5;
  for (let y = 0; y <= H; y += 32) {
    x = W * 0.5 + Math.sin(y * 0.03) * 26 + (Math.random() - 0.5) * 18;
    g.lineTo(x, y);
  }
  for (let y = H; y >= 0; y -= 32) {
    x = W * 0.5 + Math.sin(y * 0.03) * 26 + (Math.random() - 0.5) * 18 + 22;
    g.lineTo(x, y);
  }
  g.closePath();
  g.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSlashTexture(THREE) {
  const W = 256;
  const H = 64;
  const c = canvas2d(W, H);
  const g = c.getContext("2d");
  g.clearRect(0, 0, W, H);
  const grad = g.createLinearGradient(0, 0, W, 0);
  grad.addColorStop(0, "rgba(255,255,255,0)");
  grad.addColorStop(0.35, "rgba(255,220,220,0.9)");
  grad.addColorStop(0.5, "rgba(255,255,255,1)");
  grad.addColorStop(0.65, "rgba(255,180,180,0.9)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, H * 0.3, W, H * 0.4);
  g.fillStyle = "rgba(255,255,255,0.85)";
  g.fillRect(0, H * 0.46, W, H * 0.08);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeGlyphTexture(THREE) {
  const S = 512;
  const c = canvas2d(S, S);
  const g = c.getContext("2d");
  g.clearRect(0, 0, S, S);
  g.strokeStyle = "rgba(255,80,80,0.95)";
  g.lineWidth = 3;
  g.beginPath();
  g.arc(S / 2, S / 2, S * 0.46, 0, TAU);
  g.stroke();
  g.beginPath();
  g.arc(S / 2, S / 2, S * 0.36, 0, TAU);
  g.stroke();
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * TAU;
    const r0 = S * 0.37;
    const r1 = S * (i % 3 === 0 ? 0.46 : 0.42);
    g.beginPath();
    g.moveTo(S / 2 + Math.cos(a) * r0, S / 2 + Math.sin(a) * r0);
    g.lineTo(S / 2 + Math.cos(a) * r1, S / 2 + Math.sin(a) * r1);
    g.stroke();
  }
  g.font = `700 ${S * 0.11}px "Noto Sans JP", serif`;
  g.fillStyle = "rgba(255,120,120,0.9)";
  g.textAlign = "center";
  g.textBaseline = "middle";
  const glyphs = ["解", "体", "捌", "呪", "王", "両", "面", "宿"];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    g.save();
    g.translate(S / 2 + Math.cos(a) * S * 0.27, S / 2 + Math.sin(a) * S * 0.27);
    g.rotate(a + Math.PI / 2);
    g.fillText(glyphs[i], 0, 0);
    g.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeEmberTexture(THREE) {
  return makeRadialTexture(THREE, [
    [0, "rgba(255,255,255,1)"],
    [0.25, "rgba(255,170,90,0.9)"],
    [1, "rgba(120,20,10,0)"]
  ]);
}

/* --------------------------------------------------------------- 본체 */
export function createSukunaCutscene(THREE, options = {}) {
  const scene = options.scene;
  const camera = options.camera;
  const BFX = options.BFX || null;
  const hooks = options.hooks || {};
  const focus = (options.focus || new THREE.Vector3(28, 36, 28)).clone();
  const totalDuration = options.duration || 22.4;

  const root = new THREE.Group();
  root.name = "sukunaCutscene";
  root.visible = false;
  scene.add(root);

  const disposables = [];
  const track = (obj) => {
    disposables.push(obj);
    return obj;
  };

  /* ---------------------------------------------------- 복마어주자 사당 */
  const shrine = new THREE.Group();
  shrine.position.set(focus.x, focus.y - 6, focus.z);

  const shrineWood = new THREE.MeshStandardMaterial({
    color: 0x150606, roughness: 0.5, metalness: 0.25, emissive: 0x4a0404, emissiveIntensity: 1.35
  });
  const shrineBone = new THREE.MeshStandardMaterial({
    color: 0xd9cfbd, roughness: 0.42, metalness: 0.08, emissive: 0x4a1414, emissiveIntensity: 0.75
  });

  // 바닥 단상
  const base = new THREE.Mesh(new THREE.CylinderGeometry(15, 17, 1.6, 24), shrineWood);
  base.position.y = 0.4;
  shrine.add(base);

  // 4개의 거대 기둥
  for (const [ox, oz] of [[-7, -7], [-7, 7], [7, -7], [7, 7]]) {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.0, 16, 10), shrineWood);
    pillar.position.set(ox, 8.6, oz);
    shrine.add(pillar);
  }
  // 지붕(2단 팔작)
  const roofA = new THREE.Mesh(new THREE.ConeGeometry(13.5, 5.5, 4), shrineWood);
  roofA.rotation.y = Math.PI / 4;
  roofA.position.y = 18.4;
  const roofB = new THREE.Mesh(new THREE.ConeGeometry(9.5, 4.5, 4), shrineWood);
  roofB.rotation.y = Math.PI / 4;
  roofB.position.y = 22.2;
  shrine.add(roofA, roofB);

  // 문(토리이) 형태의 이중 문
  for (let i = 0; i < 2; i++) {
    const gate = new THREE.Group();
    for (const ox of [-3.6, 3.6]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.6, 12, 9), shrineWood);
      post.position.set(ox, 6, 0);
      gate.add(post);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.9, 1.1), shrineWood);
    lintel.position.y = 11.6;
    const lintel2 = new THREE.Mesh(new THREE.BoxGeometry(8.0, 0.6, 0.9), shrineWood);
    lintel2.position.y = 10.2;
    gate.add(lintel, lintel2);
    gate.position.set(0, 0.9, 3.5 - i * 7.2);
    shrine.add(gate);
  }

  // 해골 장식
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.62, 10, 8), shrineBone);
    skull.position.set(Math.cos(a) * 12.4, 3.4 + (i % 2) * 3.4, Math.sin(a) * 12.4);
    shrine.add(skull);
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.28, 0.3), shrineBone);
    jaw.position.copy(skull.position).add(new THREE.Vector3(0, -0.56, 0.4));
    shrine.add(jaw);
  }

  // 사당 내부 발광
  const shrineLight = new THREE.PointLight(0xff2418, 0, 90, 2);
  shrineLight.position.set(0, 10, 0);
  shrine.add(shrineLight);
  const shrineHalo = new THREE.Mesh(
    new THREE.PlaneGeometry(46, 46),
    new THREE.MeshBasicMaterial({
      map: makeRadialTexture(THREE, [[0, "rgba(255,60,40,0.55)"], [0.4, "rgba(180,10,10,0.24)"], [1, "rgba(0,0,0,0)"]]),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false
    })
  );
  shrineHalo.position.y = 12;
  shrine.add(shrineHalo);

  root.add(shrine);

  /* ------------------------------------------------------- 스쿠나 실루엣 */
  const sukuna = new THREE.Group();
  const sukunaSkin = new THREE.MeshStandardMaterial({
    color: 0x1a0a0e, roughness: 0.5, metalness: 0.22, emissive: 0x3d0505, emissiveIntensity: 1.2
  });
  const tattooMat = new THREE.MeshStandardMaterial({
    color: 0xff2a2a, emissive: 0xff2010, emissiveIntensity: 2.4, roughness: 0.4, metalness: 0.1
  });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff2b1a, toneMapped: false });

  // 다리
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 0.85, 13, 10), sukunaSkin);
    leg.position.set(side * 1.9, 6.5, 0);
    sukuna.add(leg);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.9, 4.2), sukunaSkin);
    foot.position.set(side * 1.9, 0.45, 0.8);
    sukuna.add(foot);
  }
  // 허리/치마
  const skirt = new THREE.Mesh(new THREE.ConeGeometry(4.6, 5.4, 12, 1, true), sukunaSkin);
  skirt.position.y = 12.4;
  sukuna.add(skirt);
  // 몸통
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 4.2, 8.2, 12), sukunaSkin);
  torso.position.y = 18.2;
  sukuna.add(torso);
  const chest = new THREE.Mesh(new THREE.BoxGeometry(6.6, 5.4, 3.2), sukunaSkin);
  chest.position.y = 22.0;
  sukuna.add(chest);
  // 어깨
  for (const side of [-1, 1]) {
    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(1.8, 12, 10), sukunaSkin);
    shoulder.position.set(side * 3.6, 24.2, 0);
    sukuna.add(shoulder);
  }
  // 네 팔
  const sukunaArms = [];
  for (const [side, y, len] of [[-1, 23.6, 1], [1, 23.6, 1], [-1, 20.6, 0.9], [1, 20.6, 0.9]]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 3.9, y, 0);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.75, 7 * len, 9), sukunaSkin);
    upper.position.y = -3.5 * len;
    const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.55, 6.4 * len, 9), sukunaSkin);
    fore.position.y = -10.0 * len;
    const hand = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.1, 1.2), sukunaSkin);
    hand.position.y = -13.6 * len;
    pivot.add(upper, fore, hand);
    pivot.rotation.z = side * -0.16;
    sukuna.add(pivot);
    sukunaArms.push(pivot);
  }
  // 목 / 머리
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.2, 2.0, 10), sukunaSkin);
  neck.position.y = 26.6;
  sukuna.add(neck);
  const head = new THREE.Mesh(new THREE.BoxGeometry(3.4, 3.9, 3.4), sukunaSkin);
  head.position.y = 29.4;
  sukuna.add(head);
  const jaw = new THREE.Mesh(new THREE.BoxGeometry(3.0, 1.2, 3.0), sukunaSkin);
  jaw.position.y = 27.7;
  sukuna.add(jaw);

  // 얼굴: 네 개의 눈 + 입
  for (let i = 0; i < 4; i++) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), eyeMat);
    eye.position.set((i % 2 === 0 ? -1 : 1) * 0.72, 29.7 - Math.floor(i / 2) * 0.85, 1.72);
    sukuna.add(eye);
  }
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.24, 0.3), tattooMat);
  mouth.position.set(0, 28.35, 1.7);
  sukuna.add(mouth);

  // 뿔
  for (const side of [-1, 1]) {
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.42, 2.6, 7), sukunaSkin);
    horn.position.set(side * 1.25, 31.9, -0.2);
    horn.rotation.z = side * -0.34;
    sukuna.add(horn);
  }

  // 문신(복부/얼굴/팔) — 발광 라인
  const tattooBars = [];
  for (let i = 0; i < 6; i++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 0.34), tattooMat);
    const a = (i / 6) * TAU;
    bar.position.set(Math.cos(a) * 3.5, 19.5 + Math.sin(i) * 1.4, Math.sin(a) * 2.9);
    sukuna.add(bar);
    tattooBars.push(bar);
  }
  for (let i = 0; i < 8; i++) {
    const mark = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.9, 0.18), tattooMat);
    mark.position.set((i % 2 === 0 ? -1 : 1) * (2.3 + Math.floor(i / 4) * 1.1), 25.0 + (i % 4) * 0.5, -0.2);
    sukuna.add(mark);
    tattooBars.push(mark);
  }

  // 실루엣 뒤 광휘
  const silhouetteGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(70, 90),
    new THREE.MeshBasicMaterial({
      map: makeRadialTexture(THREE, [[0, "rgba(255,40,30,0.5)"], [0.45, "rgba(110,0,0,0.28)"], [1, "rgba(0,0,0,0)"]]),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false
    })
  );
  silhouetteGlow.position.set(0, 24, -6);
  sukuna.add(silhouetteGlow);

  const sukunaLight = new THREE.PointLight(0xff2010, 0, 120, 2);
  sukunaLight.position.set(0, 22, 6);
  sukuna.add(sukunaLight);

  sukuna.position.set(focus.x, focus.y - 34, focus.z);
  sukuna.visible = false;
  root.add(sukuna);

  /* --------------------------------------------------------- 봉인 손가락 */
  const fingers = new THREE.Group();
  const fingerMat = new THREE.MeshStandardMaterial({
    color: 0x2a1010, roughness: 0.6, emissive: 0x5c0a0a, emissiveIntensity: 1.1
  });
  const nailMat = new THREE.MeshStandardMaterial({ color: 0xd8c2a8, roughness: 0.35, emissive: 0x2a1010, emissiveIntensity: 0.6 });
  for (let i = 0; i < 10; i++) {
    const finger = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 1.9, 7), fingerMat);
    const nail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.12), nailMat);
    nail.position.y = 0.95;
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.32, 0.04, 6, 16),
      new THREE.MeshBasicMaterial({ color: 0xff3a2a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })
    );
    ring.rotation.x = Math.PI / 2;
    finger.add(shaft, nail, ring);
    finger.userData.ring = ring;
    fingers.add(finger);
  }
  fingers.position.set(focus.x, focus.y + 8, focus.z);
  fingers.visible = false;
  root.add(fingers);

  /* ---------------------------------------------------------- 혈월 / 균열 */
  const bloodMoon = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      map: makeRadialTexture(THREE, [
        [0, "rgba(255,240,220,1)"],
        [0.18, "rgba(255,110,80,0.95)"],
        [0.34, "rgba(190,20,20,0.55)"],
        [1, "rgba(60,0,0,0)"]
      ]),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
      toneMapped: false
    })
  );
  bloodMoon.scale.setScalar(60);
  bloodMoon.position.set(focus.x - 60, focus.y + 110, focus.z - 190);
  bloodMoon.renderOrder = -2;
  bloodMoon.visible = false;
  root.add(bloodMoon);

  const rift = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      map: makeRiftTexture(THREE),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
      toneMapped: false
    })
  );
  rift.position.set(focus.x + 18, focus.y + 120, focus.z - 170);
  rift.renderOrder = -1;
  rift.visible = false;
  root.add(rift);

  /* ------------------------------------------------------------- 문양 링 */
  const glyphRing = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      map: makeGlyphTexture(THREE),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false
    })
  );
  glyphRing.rotation.x = -Math.PI / 2;
  glyphRing.position.set(focus.x, focus.y + 1.2, focus.z);
  glyphRing.visible = false;
  root.add(glyphRing);

  /* ------------------------------------------------------------- 참격 풀 */
  const slashTex = track(makeSlashTexture(THREE));
  const slashes = [];
  for (let i = 0; i < 26; i++) {
    const mat = new THREE.MeshBasicMaterial({
      map: slashTex,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
      side: THREE.DoubleSide
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
    mesh.visible = false;
    mesh.frustumCulled = false;
    root.add(mesh);
    slashes.push({ mesh, mat, life: 0, maxLife: 1, spin: 0, grow: 1 });
  }
  function spawnSlash({ position, length = 26, width = 2.2, rotation = 0, life = 0.42, color = 0xffffff, grow = 1.6 }) {
    const item = slashes.find((s) => s.life <= 0);
    if (!item) return;
    item.mesh.visible = true;
    item.mesh.position.copy(position);
    item.mesh.rotation.set(0, 0, 0);
    item.mesh.quaternion.copy(camera.quaternion);
    item.mesh.rotateZ(rotation);
    item.mesh.scale.set(length * 0.35, width, 1);
    item.mat.color.setHex(color);
    item.mat.opacity = 1;
    item.life = life;
    item.maxLife = life;
    item.length = length;
    item.width = width;
    item.grow = grow;
  }

  /* --------------------------------------------------------- 충격파 링 */
  const shockMat = new THREE.MeshBasicMaterial({
    color: 0xff3a2a,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
    side: THREE.DoubleSide
  });
  const shockRing = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 96), shockMat);
  shockRing.rotation.x = -Math.PI / 2;
  shockRing.position.set(focus.x, focus.y + 1.4, focus.z);
  shockRing.visible = false;
  root.add(shockRing);

  const shock2Mat = shockMat.clone();
  shock2Mat.color.setHex(0xffd0c0);
  const shockRing2 = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 96), shock2Mat);
  shockRing2.rotation.x = -Math.PI / 2;
  shockRing2.position.set(focus.x, focus.y + 1.5, focus.z);
  shockRing2.visible = false;
  root.add(shockRing2);

  /* ------------------------------------------------------------- 불티 */
  const emberCount = 420;
  const emberPos = new Float32Array(emberCount * 3);
  const emberSeed = new Float32Array(emberCount);
  const emberSpeed = new Float32Array(emberCount);
  for (let i = 0; i < emberCount; i++) {
    const a = Math.random() * TAU;
    const r = Math.random() * 26;
    emberPos[i * 3] = focus.x + Math.cos(a) * r;
    emberPos[i * 3 + 1] = focus.y + Math.random() * 34;
    emberPos[i * 3 + 2] = focus.z + Math.sin(a) * r;
    emberSeed[i] = Math.random() * 100;
    emberSpeed[i] = 2.4 + Math.random() * 5.5;
  }
  const emberGeo = new THREE.BufferGeometry();
  emberGeo.setAttribute("position", new THREE.BufferAttribute(emberPos, 3));
  emberGeo.setAttribute("aSeed", new THREE.BufferAttribute(emberSeed, 1));
  const emberMat = new THREE.ShaderMaterial({
    uniforms: {
      uTex: { value: track(makeEmberTexture(THREE)) },
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) }
    },
    vertexShader: `
      attribute float aSeed;
      uniform float uTime;
      uniform float uPixelRatio;
      varying float vFade;
      void main() {
        vFade = 0.4 + 0.6 * abs(sin(uTime * 2.2 + aSeed));
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = (1.6 + sin(aSeed) * 0.8) * uPixelRatio * (120.0 / max(1.0, -mv.z)) * vFade;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform sampler2D uTex;
      uniform float uOpacity;
      varying float vFade;
      void main() {
        vec4 t = texture2D(uTex, gl_PointCoord);
        gl_FragColor = vec4(t.rgb * 1.6, t.a * uOpacity * vFade);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const embers = new THREE.Points(emberGeo, emberMat);
  embers.frustumCulled = false;
  root.add(embers);

  /* ---------------------------------------------------------- 카메라 키 */
  const keys = [
    { t: 0.0, pos: [focus.x + 2, focus.y - 2.4, focus.z + 54], look: [focus.x, focus.y + 3, focus.z], fov: 52 },
    { t: 1.6, pos: [focus.x + 1, focus.y - 1.0, focus.z + 46], look: [focus.x, focus.y + 6, focus.z], fov: 54 },
    { t: 4.4, pos: [focus.x - 34, focus.y + 26, focus.z + 74], look: [focus.x, focus.y + 10, focus.z], fov: 62 },
    { t: 7.4, pos: [focus.x + 22, focus.y + 14, focus.z + 44], look: [focus.x, focus.y + 12, focus.z], fov: 58 },
    { t: 10.2, pos: [focus.x + 16, focus.y + 6, focus.z + 30], look: [focus.x, focus.y + 18, focus.z], fov: 52 },
    { t: 12.6, pos: [focus.x - 20, focus.y + 10, focus.z + 34], look: [focus.x + 2, focus.y + 24, focus.z], fov: 56 },
    { t: 14.6, pos: [focus.x + 6, focus.y + 20, focus.z + 52], look: [focus.x, focus.y + 24, focus.z], fov: 60 },
    { t: 17.0, pos: [focus.x - 12, focus.y + 16, focus.z + 44], look: [focus.x, focus.y + 26, focus.z], fov: 54 },
    { t: 19.6, pos: [focus.x + 14, focus.y + 12, focus.z + 40], look: [focus.x, focus.y + 25, focus.z], fov: 50 },
    { t: 22.4, pos: [focus.x + 3, focus.y + 34, focus.z + 78], look: [focus.x, focus.y + 18, focus.z], fov: 58 }
  ];
  const camPos = new THREE.Vector3();
  const camLook = new THREE.Vector3();
  const desiredPos = new THREE.Vector3();
  const desiredLook = new THREE.Vector3();

  let active = false;
  let time = 0;
  let lastTime = 0;
  let flashTimer = 0;
  let slowTimer = 0;
  let riftOpen = 0;
  let shockWave = -1;
  let shockWave2 = -1;
  let titleFired = false;
  let finaleFired = false;
  let cityTinted = false;

  /* 이벤트 타임라인 */
  const events = [
    { t: 0.05, run: () => {
      if (hooks.onPhase) hooks.onPhase("seal", "봉인이 흔들린다");
      if (BFX) {
        BFX.rune({ position: focus.clone().setY(focus.y + 1), color: 0xff2222, radius0: 2, radius1: 26, life: 7, opacity: 0.55, spin: 0.35 });
      }
      bloodMoon.visible = true;
    } },
    { t: 1.1, run: () => { if (hooks.onSound) hooks.onSound("rumble"); } },
    { t: 2.0, run: () => {
      bloodMoon.visible = true;
      if (hooks.onFog) hooks.onFog(0x2a0a0e, 40, 260);
      if (hooks.onCityTint) hooks.onCityTint(true);
      cityTinted = true;
      if (hooks.onPhase) hooks.onPhase("blood", "도시가 핏빛으로 물든다");
    } },
    { t: 3.2, run: () => {
      if (BFX) {
        const p = focus.clone().add(new THREE.Vector3(0, 0, 0));
        BFX.rune({ position: p, color: 0xff3020, radius0: 4, radius1: 40, life: 6, opacity: 0.7, spin: 0.5 });
        BFX.tintScreen(0xff1a1a, 0.16, 1.2);
        BFX.light({ position: focus.clone().add(new THREE.Vector3(0, 20, 0)), color: 0xff2010, intensity: 30, life: 1.2, distance: 120 });
      }
    } },
    { t: 4.4, run: () => {
      fingers.visible = true;
      if (hooks.onPhase) hooks.onPhase("fingers", "열 개의 손가락이 모인다");
      if (hooks.onSound) hooks.onSound("whisper");
    } },
    { t: 5.6, run: () => { shrine.visible = true; glyphRing.visible = true; } },
    { t: 7.3, run: () => {
      if (hooks.onPhase) hooks.onPhase("shrine", "복마어주자 강림");
      if (BFX) {
        BFX.impact(focus.clone().setY(focus.y + 2), { color: 0xff3020, power: 2.4 });
        BFX.smokePlume(focus.clone().setY(focus.y + 4), { power: 2.2, count: 26, color: 0x2a1010 });
        BFX.debrisBurst(focus.clone().setY(focus.y + 1), { power: 2.0, count: 22, color: 0x5a3a30 });
        BFX.shake(0.35, 0.5);
        BFX.screenFlash(0xff3010, 0.24, 4);
      }
      if (hooks.onSound) hooks.onSound("shrine");
    } },
    { t: 9.0, run: () => {
      sukuna.visible = true;
      if (hooks.onPhase) hooks.onPhase("sukuna", "저주의 왕이 깨어난다");
      if (BFX) {
        BFX.bolt({ from: focus.clone().add(new THREE.Vector3(0, 90, -10)), to: focus.clone().setY(focus.y + 26), color: 0xff2a1a, life: 0.42, segments: 18, amp: 3.4, radius: 0.9, branches: 6 });
        BFX.shake(0.4, 0.6);
      }
      if (hooks.onSound) hooks.onSound("impact");
    } },
    { t: 10.4, run: () => {
      if (BFX) {
        BFX.crack({ position: focus.clone().setY(focus.y + 1.05), color: 0xff3020, radius: 22, life: 6 });
        BFX.ring({ position: focus.clone().setY(focus.y + 1.2), color: 0xff2010, radius0: 1, radius1: 30, life: 1.4, opacity: 0.8, ground: true });
      }
    } },
    { t: 11.6, run: () => { if (hooks.onPhase) hooks.onPhase("dissect", "해체"); if (hooks.onSound) hooks.onSound("slash"); } },
    { t: 12.1, run: () => { slashBurst(4, 0.5); darkArc(3); } },
    { t: 12.55, run: () => { slashBurst(5, 1.1); darkArc(2); if (hooks.onSound) hooks.onSound("slash"); } },
    { t: 13.0, run: () => {
      if (BFX) {
        BFX.blackFlash(focus.clone().add(new THREE.Vector3(0, 18, 6)));
        BFX.bolt({ from: focus.clone().add(new THREE.Vector3(-30, 60, 20)), to: focus.clone().add(new THREE.Vector3(4, 16, 4)), color: 0xff1a1a, life: 0.3, segments: 16, amp: 2.6, radius: 0.5, branches: 4 });
        BFX.bolt({ from: focus.clone().add(new THREE.Vector3(34, 66, 10)), to: focus.clone().add(new THREE.Vector3(-2, 14, 2)), color: 0xffffff, life: 0.26, segments: 14, amp: 2.2, radius: 0.35, branches: 3 });
      }
      slowTimer = 0.5;
      if (hooks.onSound) hooks.onSound("blackflash");
    } },
    { t: 13.5, run: () => { slashBurst(6, 0.2); slashBurst(4, 2.1); darkArc(4); crossSlash(); } },
    { t: 14.0, run: () => {
      if (hooks.onPhase) hooks.onPhase("cleave", "팔");
      shockWave = 0;
      if (BFX) {
        BFX.fireBurst(focus.clone().setY(focus.y + 2), { power: 3.2, count: 90, spread: 6.5, life: 1.8, color: 0xff5a18 });
        BFX.fireBurst(focus.clone().setY(focus.y + 10), { power: 2.4, count: 60, spread: 8, life: 1.6, color: 0xff2a10 });
        BFX.smokePlume(focus.clone().setY(focus.y + 6), { power: 3.0, count: 34, color: 0x220e0a });
        BFX.debrisBurst(focus.clone().setY(focus.y + 2), { power: 2.6, count: 26, color: 0x4a3428 });
        BFX.shake(0.55, 0.6);
        BFX.screenFlash(0xff4a10, 0.3, 5);
      }
      if (hooks.onSound) hooks.onSound("explosion");
    } },
    { t: 15.1, run: () => { rift.visible = true; riftOpen = 0; } },
    { t: 16.35, run: () => {
      // 타이틀
      titleFired = true;
      if (hooks.onTitle) hooks.onTitle("료멘 스쿠나 해금", "저주의 왕");
      if (hooks.onPhase) hooks.onPhase("title", "저주의 왕");
      if (BFX) {
        BFX.screenFlash(0xffffff, 1.0, 2.2);
        BFX.bloomBoost = 1.5;
        window.setTimeout(() => { BFX.bloomBoost = 0.3; }, 480);
        BFX.aberration(0.02);
        BFX.shake(0.5, 0.8);
        BFX.impact(focus.clone().add(new THREE.Vector3(0, 22, 8)), { color: 0xff2a1a, power: 3.4 });
        BFX.streaksBurst(focus.clone().add(new THREE.Vector3(0, 20, 6)), 0xff3a20, 60, 90, 0.7, 1.1);
      }
      if (hooks.onSound) hooks.onSound("title");
      shockWave2 = 0;
    } },
    { t: 16.9, run: () => { slashBurst(7, 0.6); crossSlash(); } },
    { t: 19.8, run: () => { if (hooks.onPhase) hooks.onPhase("finale", "스쿠나 선택 가능"); } },
    { t: 21.4, run: () => {
      finaleFired = true;
      if (BFX) BFX.bloomBoost = 0;
    } }
  ];

  // 검붉은 번개 아크
  function darkArc(count) {
    if (!BFX) return;
    for (let i = 0; i < count; i++) {
      const from = focus.clone().add(new THREE.Vector3((Math.random() - 0.5) * 70, 40 + Math.random() * 40, (Math.random() - 0.5) * 70));
      const to = focus.clone().add(new THREE.Vector3((Math.random() - 0.5) * 26, 4 + Math.random() * 22, (Math.random() - 0.5) * 26));
      BFX.bolt({
        from,
        to,
        color: i % 3 === 0 ? 0xff2a10 : 0x7a0000,
        life: 0.26 + Math.random() * 0.2,
        segments: 14,
        amp: 2.4,
        radius: 0.32,
        branches: 3
      });
    }
  }

  // 교차로를 가로지르는 거대 X 참격
  function crossSlash() {
    const a = Math.random() * Math.PI;
    for (const roll of [a, a + Math.PI / 2]) {
      spawnSlash({
        position: focus.clone().add(new THREE.Vector3(0, 12 + Math.random() * 18, 0)),
        length: 74,
        width: 3.4,
        rotation: roll,
        life: 0.5,
        color: 0xffd9cf,
        grow: 2.4
      });
    }
  }

  function slashBurst(count, rollBase) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU;
      const r = 8 + Math.random() * 14;
      spawnSlash({
        position: focus.clone().add(new THREE.Vector3(Math.cos(a) * r * 0.5, 6 + Math.random() * 26, Math.sin(a) * r * 0.5)),
        length: 26 + Math.random() * 22,
        width: 1.4 + Math.random() * 2.2,
        rotation: rollBase + (Math.random() - 0.5) * 1.2 + (i % 2 ? Math.PI / 2 : 0),
        life: 0.3 + Math.random() * 0.25,
        color: i % 3 === 0 ? 0xffd9d0 : 0xff3020
      });
    }
    if (BFX) {
      BFX.shake(0.24, 0.24);
      BFX.aberration(0.006);
      BFX.hitStop ? BFX.hitStop(0.5, 0.05) : null;
    }
  }

  /* ---------------------------------------------------------- 시작/정지 */
  function reset() {
    time = 0;
    lastTime = 0;
    flashTimer = 0;
    slowTimer = 0;
    riftOpen = 0;
    shockWave = -1;
    shockWave2 = -1;
    titleFired = false;
    finaleFired = false;
    for (const s of slashes) {
      s.life = 0;
      s.mesh.visible = false;
      s.mat.opacity = 0;
    }
    shrine.position.set(focus.x, focus.y - 30, focus.z);
    shrine.visible = true;
    sukuna.position.set(focus.x, focus.y - 34, focus.z);
    sukuna.visible = false;
    sukuna.rotation.set(0, 0, 0);
    fingers.visible = false;
    bloodMoon.visible = false;
    bloodMoon.material.opacity = 0;
    rift.visible = false;
    rift.scale.set(1, 1, 1);
    rift.material.opacity = 0;
    glyphRing.visible = false;
    glyphRing.scale.set(0.1, 0.1, 1);
    shockRing.visible = false;
    shockRing2.visible = false;
    emberMat.uniforms.uOpacity.value = 0;
    bloodMoon.position.set(focus.x - 60, focus.y + 110, focus.z - 190);
    root.visible = true;
    titleFired = false;
  }

  function start() {
    if (active) return;
    reset();
    active = true;
    if (camera) {
      camPos.set(focus.x + 2, focus.y - 2.4, focus.z + 54);
      camLook.copy(focus).setY(focus.y + 3);
      camera.position.copy(camPos);
      camera.lookAt(camLook);
    }
  }

  function skip() {
    if (!active) return;
    active = false;
    if (hooks.onFog) hooks.onFog(0x1a2340, 60, 340);
    if (hooks.onCityTint) hooks.onCityTint(false);
    if (BFX) BFX.bloomBoost = 0;
    root.visible = false;
    if (hooks.onSkip) hooks.onSkip();
  }

  function phaseIndex() {
    if (time < 2.0) return 0;
    if (time < 4.4) return 1;
    if (time < 7.3) return 2;
    if (time < 11.6) return 3;
    if (time < 14.0) return 4;
    if (time < 16.35) return 5;
    if (time < 19.8) return 6;
    return 7;
  }

  function updateCamera(t) {
    let i = 0;
    while (i < keys.length - 2 && keys[i + 1].t < t) i++;
    const a = keys[i];
    const b = keys[i + 1];
    const local = smoothstep((t - a.t) / Math.max(0.001, b.t - a.t));
    desiredPos.set(
      lerp(a.pos[0], b.pos[0], local),
      lerp(a.pos[1], b.pos[1], local),
      lerp(a.pos[2], b.pos[2], local)
    );
    desiredLook.set(
      lerp(a.look[0], b.look[0], local),
      lerp(a.look[1], b.look[1], local),
      lerp(a.look[2], b.look[2], local)
    );
    // 오비트: 후반부에 미세 회전
    if (t > 16.5) {
      const orbit = (t - 16.5) * 0.12;
      const dx = desiredPos.x - focus.x;
      const dz = desiredPos.z - focus.z;
      const cos = Math.cos(orbit);
      const sin = Math.sin(orbit);
      desiredPos.x = focus.x + dx * cos - dz * sin;
      desiredPos.z = focus.z + dx * sin + dz * cos;
    }
    // 핸드헬드 흔들림
    const shakeAmt = 0.06 + (t > 11.6 && t < 16.4 ? 0.12 : 0);
    desiredPos.x += Math.sin(t * 7.3) * shakeAmt;
    desiredPos.y += Math.sin(t * 5.1 + 1.2) * shakeAmt * 0.8;
    desiredPos.z += Math.cos(t * 6.4) * shakeAmt;
    if (!camPos.lengthSq()) camPos.copy(desiredPos);
    const damp = 1 - Math.exp(-12 * 0.016);
    camPos.lerp(desiredPos, Math.min(0.6, damp * 2.2));
    camLook.lerp(desiredLook, Math.min(0.6, damp * 2.6));
    camera.position.copy(camPos);
    camera.lookAt(camLook);
    const fov = lerp(a.fov, b.fov, local);
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
  }

  function update(delta) {
    if (!active) return false;
    const dt = Math.min(delta, 0.05);
    time += dt;
    const t = time;

    // 이벤트
    for (const ev of events) {
      if (ev.t > lastTime && ev.t <= t) ev.run();
    }
    lastTime = t;

    updateCamera(t);

    /* 환경 연출 */
    // 사당 상승
    if (t < 9.5) {
      const rise = smoothstep((t - 5.4) / 2.4);
      shrine.position.y = lerp(focus.y - 30, focus.y - 6, rise);
    }
    shrineLight.intensity = 40 + Math.sin(t * 9) * 20 + Math.max(0, t - 7) * 6;

    // 문양 링 회전/스케일
    if (glyphRing.visible) {
      glyphRing.rotation.z += dt * 0.6;
      const g = smoothstep((t - 6.0) / 3.2);
      glyphRing.scale.set(lerp(0.2, 1.0, g) * 92, lerp(0.2, 1.0, g) * 92, 1);
      glyphRing.material.opacity = 0.35 + 0.35 * Math.sin(t * 3.2) + (t > 10 ? 0.25 : 0);
    }

    // 손가락 수렴
    if (fingers.visible) {
      const close = smoothstep((t - 4.6) / 4.6);
      for (let i = 0; i < fingers.children.length; i++) {
        const child = fingers.children[i];
        const a = (i / 10) * TAU + t * (0.8 + close * 1.6);
        const radius = lerp(22, 2.4 + (i % 2) * 0.5, close);
        child.position.set(Math.cos(a) * radius, lerp(18, 6, close) + Math.sin(t * 3 + i) * 0.6, Math.sin(a) * radius);
        child.rotation.set(t * 1.2 + i, t * 1.6 + i, Math.sin(t * 2 + i) * 0.4);
        child.userData.ring.material.opacity = 0.4 + Math.abs(Math.sin(t * 5 + i)) * 0.6;
      }
      fingers.position.set(focus.x, focus.y + 8, focus.z);
      fingers.rotation.y = t * 0.3;
    }

    // 스쿠나 상승
    if (sukuna.visible) {
      const rise = smoothstep((t - 9.0) / 3.4);
      sukuna.position.y = lerp(focus.y - 34, focus.y - 0.5, rise);
      const breathe = Math.sin(t * 1.4) * 0.4;
      sukuna.position.x = focus.x + Math.sin(t * 0.6) * 0.6;
      sukuna.rotation.y = Math.sin(t * 0.35) * 0.16;
      for (let i = 0; i < sukunaArms.length; i++) {
        const arm = sukunaArms[i];
        const target = i < 2 ? -0.9 - Math.sin(t * 1.2 + i) * 0.25 : 0.5 + Math.sin(t * 0.9 + i) * 0.2;
        arm.rotation.x = lerp(arm.rotation.x, target, Math.min(1, dt * 2.2));
      }
      silhouetteGlow.material.opacity = 0.4 + Math.sin(t * 2.4) * 0.12;
      sukunaLight.intensity = 90 + Math.sin(t * 6) * 40;
      for (let i = 0; i < tattooBars.length; i++) {
        tattooBars[i].material.emissiveIntensity = 2.0 + Math.abs(Math.sin(t * 3 + i)) * 2.2;
      }
      sukuna.position.y += breathe * 0.15;
    }

    // 혈월 / 균열
    if (bloodMoon.visible) {
      const grow = smoothstep((t - 0.2) / 4.5);
      bloodMoon.scale.setScalar(lerp(40, 190, grow));
      bloodMoon.material.opacity = Math.min(1, grow * 1.4);
      bloodMoon.position.y = focus.y + 110 + Math.sin(t * 0.5) * 2;
    }
    if (rift.visible) {
      riftOpen = Math.min(1, riftOpen + dt * 0.9);
      const w = lerp(6, 46, smoothstep(riftOpen));
      rift.scale.set(w, 240, 1);
      rift.material.opacity = 0.5 + 0.5 * smoothstep(riftOpen);
      rift.position.x = focus.x + 16 + Math.sin(t * 0.7) * 4;
    }

    // 충격파 링
    if (shockWave >= 0) {
      shockWave += dt;
      const p = shockWave / 1.5;
      if (p >= 1) {
        shockWave = -1;
        shockRing.visible = false;
      } else {
        shockRing.visible = true;
        const r = lerp(2, 120, smoothstep(p));
        shockRing.scale.set(r, r, 1);
        shockMat.opacity = (1 - p) * 0.9;
      }
    }
    if (shockWave2 >= 0) {
      shockWave2 += dt;
      const p = shockWave2 / 1.9;
      if (p >= 1) {
        shockWave2 = -1;
        shockRing2.visible = false;
      } else {
        shockRing2.visible = true;
        const r = lerp(1, 150, smoothstep(p));
        shockRing2.scale.set(r, r, 1);
        shock2Mat.opacity = (1 - p) * 0.75;
      }
    }

    // 참격 수명
    for (const s of slashes) {
      if (s.life <= 0) continue;
      s.life -= dt;
      const p = 1 - s.life / s.maxLife;
      const sc = lerp(0.4, 1, smoothstep(Math.min(1, p * 2.2)));
      s.mesh.scale.set(s.length * sc, s.width * (1 - p * 0.55), 1);
      s.mat.opacity = Math.max(0, 1 - p * 1.3);
      if (s.life <= 0) s.mesh.visible = false;
    }

    // 불티
    const emberOn = t > 8.5 ? Math.min(1, (t - 8.5) / 2.5) : 0;
    emberMat.uniforms.uOpacity.value = emberOn * (0.9 + Math.sin(t * 3) * 0.1);
    emberMat.uniforms.uTime.value = t;
    if (emberOn > 0) {
      const arr = emberGeo.attributes.position.array;
      for (let i = 0; i < emberCount; i++) {
        arr[i * 3 + 1] += (2.2 + (i % 7) * 0.55) * dt;
        arr[i * 3] += Math.sin(t * 1.6 + emberSeed[i]) * 0.9 * dt;
        arr[i * 3 + 2] += Math.cos(t * 1.3 + emberSeed[i]) * 0.9 * dt;
        if (arr[i * 3 + 1] > focus.y + 70) {
          arr[i * 3 + 1] = focus.y - 2;
        }
      }
      emberGeo.attributes.position.needsUpdate = true;
    }

    // 슬로우 모션 / 플래시
    if (slowTimer > 0) {
      slowTimer -= dt;
      if (BFX) BFX.timeScaleValue = 0.35;
      if (slowTimer <= 0 && BFX) BFX.timeScaleValue = 1;
    }
    if (flashTimer > 0) flashTimer -= dt;

    if (t >= totalDuration) {
      active = false;
      if (hooks.onFog) hooks.onFog(0x1a2340, 60, 340);
      if (hooks.onCityTint) hooks.onCityTint(false);
      if (BFX) BFX.bloomBoost = 0;
      root.visible = false;
      if (hooks.onFinish) hooks.onFinish();
      return false;
    }
    return true;
  }

  function dispose() {
    scene.remove(root);
    root.traverse((obj) => {
      if (obj.isMesh || obj.isPoints || obj.isLineSegments) {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) {
            if (m.map) m.map.dispose();
            m.dispose();
          }
        }
      }
    });
    for (const d of disposables) {
      if (d && d.dispose) d.dispose();
    }
  }

  return {
    root,
    start,
    skip,
    update,
    dispose,
    isActive: () => active,
    phase: phaseIndex,
    duration: totalDuration,
    get time() {
      return time;
    }
  };
}
