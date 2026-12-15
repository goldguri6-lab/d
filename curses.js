/* =========================================================================
   curses.js — 주술회전 주령(呪霊) 몬스터 생성 모듈
   -------------------------------------------------------------------------
   grade 1 : 하급 주령 — 다안(多眼) 부유 주령. 눈 덩어리 + 이빨 입 + 촉수
   grade 2 : 준1급 — 가면 쓴 장신 주령. 뿔 가면 + 갈고리 팔 + 다리
   grade 3 : 특급 — 거대한 다완(多腕) 주령. 왕관 손가락 + 뼈 갈비 + 거대 단안
   모든 주령은 저주 오라(가산 프레넬)와 부유/호흡 애니메이션을 가진다.
   group.userData.curse = { update, flash, mats, height, radius }
   ========================================================================= */

const TAU = Math.PI * 2;

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function auraMaterial(THREE, color, opacity = 0.5) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: opacity },
      uTime: { value: 0 }
    },
    vertexShader: `
      varying vec3 vN;
      varying vec3 vV;
      varying vec3 vP;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        vP = position;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uTime;
      varying vec3 vN;
      varying vec3 vV;
      varying vec3 vP;
      void main() {
        float fres = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.4);
        float bands = 0.66 + 0.34 * sin(vP.y * 12.0 - uTime * 4.0 + vP.x * 3.0);
        float a = fres * uOpacity * bands;
        gl_FragColor = vec4(uColor * (0.6 + fres * 1.6), a);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide
  });
}

/* 저주 연기 파티클(포인트 1드로우콜) */
function createMiasma(THREE, count, radius, color, size) {
  const rand = rng(77);
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const a = rand() * TAU;
    const r = radius * (0.4 + rand() * 0.8);
    positions[i * 3] = Math.cos(a) * r;
    positions[i * 3 + 1] = rand() * 2.2 - 0.3;
    positions[i * 3 + 2] = Math.sin(a) * r;
    seeds[i] = rand() * 100;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uTime: { value: 0 },
      uSize: { value: size },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) }
    },
    vertexShader: `
      attribute float aSeed;
      uniform float uTime;
      uniform float uSize;
      uniform float uPixelRatio;
      varying float vFade;
      void main() {
        vec3 p = position;
        p.y += sin(uTime * 0.9 + aSeed) * 0.45 + mod(uTime * 0.35 + aSeed, 2.4);
        p.x += sin(uTime * 0.6 + aSeed * 1.7) * 0.3;
        p.z += cos(uTime * 0.5 + aSeed * 1.3) * 0.3;
        vFade = 0.35 + 0.65 * abs(sin(uTime * 1.4 + aSeed));
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = uSize * uPixelRatio * (26.0 / max(1.0, -mv.z)) * vFade;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      varying float vFade;
      void main() {
        vec2 d = gl_PointCoord - vec2(0.5);
        float r = length(d);
        float a = smoothstep(0.5, 0.05, r) * vFade * 0.5;
        gl_FragColor = vec4(uColor, a);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  return points;
}

function eyeMaterial(THREE, color, intensity = 3.2) {
  return new THREE.MeshBasicMaterial({ color, toneMapped: false, fog: true });
}

function buildEye(THREE, mat, radius) {
  const group = new THREE.Group();
  const sclera = new THREE.Mesh(new THREE.SphereGeometry(radius, 14, 12), mat);
  const glow = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 1.5, 10, 10),
    new THREE.MeshBasicMaterial({ color: mat.color, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })
  );
  group.add(sclera, glow);
  return group;
}

/* ------------------------------------------------------------- 하급 주령 */
function buildLowGrade(THREE, seed) {
  const rand = rng(seed);
  const group = new THREE.Group();
  const matList = [];

  const flesh = new THREE.MeshStandardMaterial({
    color: 0x2a1430, roughness: 0.42, metalness: 0.12, emissive: 0x160018, emissiveIntensity: 1.1
  });
  const darkFlesh = new THREE.MeshStandardMaterial({
    color: 0x120a18, roughness: 0.62, metalness: 0.05, emissive: 0x0a000c, emissiveIntensity: 0.9
  });
  const eyeMat = eyeMaterial(THREE, 0xff2a4a);
  const toothMat = new THREE.MeshStandardMaterial({ color: 0xe8e0cf, roughness: 0.34, metalness: 0.1, emissive: 0x302a20, emissiveIntensity: 0.5 });
  matList.push(flesh, darkFlesh, toothMat);

  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1.05, 1), flesh);
  core.scale.set(1.15, 0.95, 1.0);
  core.position.y = 2.6;
  core.castShadow = true;
  group.add(core);

  // 눈덩어리 표면의 눈들
  const eyes = [];
  const eyeCount = 6 + Math.floor(rand() * 4);
  for (let i = 0; i < eyeCount; i++) {
    const a = (i / eyeCount) * TAU + rand() * 0.4;
    const phi = Math.acos(2 * rand() - 1) * 0.55 + 0.25;
    const r = 1.02;
    const eye = buildEye(THREE, eyeMat, 0.12 + rand() * 0.16);
    eye.position.set(Math.cos(a) * Math.sin(phi) * r * 1.1, 2.6 + Math.cos(phi) * r * 0.9, Math.sin(a) * Math.sin(phi) * r);
    group.add(eye);
    eyes.push(eye);
  }
  // 큰 중앙 눈
  const mainEye = buildEye(THREE, eyeMaterial(THREE, 0xff5a2a), 0.34);
  mainEye.position.set(0, 2.85, 0.92);
  group.add(mainEye);
  eyes.push(mainEye);

  // 이빨 입
  const mouth = new THREE.Mesh(new THREE.SphereGeometry(0.72, 14, 10, 0, TAU, Math.PI * 0.38, Math.PI * 0.62), darkFlesh);
  mouth.scale.set(1.15, 0.85, 0.7);
  mouth.position.set(0, 2.28, 0.72);
  group.add(mouth);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU;
    const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.28, 5), toothMat);
    tooth.position.set(Math.cos(a) * 0.5, 2.34 + Math.sin(a) * 0.2, 1.0);
    tooth.rotation.set(Math.PI * (0.4 + rand() * 0.2), rand() * TAU, 0);
    group.add(tooth);
  }

  // 촉수 팔
  const arms = [];
  const armCount = 3 + Math.floor(rand() * 3);
  for (let i = 0; i < armCount; i++) {
    const a = (i / armCount) * TAU + rand();
    const pivot = new THREE.Group();
    pivot.position.set(Math.cos(a) * 0.8, 2.5, Math.sin(a) * 0.8);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.16, 1.9, 6), darkFlesh);
    arm.position.y = -0.95;
    arm.rotation.z = 0.2;
    const claw = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.5, 5), toothMat);
    claw.position.y = -1.95;
    claw.rotation.x = Math.PI;
    pivot.add(arm, claw);
    group.add(pivot);
    arms.push(pivot);
  }

  // 저주 오라 + 연기
  const aura = new THREE.Mesh(new THREE.SphereGeometry(1.7, 18, 14), auraMaterial(THREE, 0xa020ff, 0.55));
  aura.position.y = 2.6;
  group.add(aura);
  const miasma = createMiasma(THREE, 42, 1.5, 0x8a2bff, 0.9);
  miasma.position.y = 1.4;
  group.add(miasma);

  const baseY = 0;
  const update = (t) => {
    group.position.y = baseY + Math.sin(t * 1.8 + seed) * 0.18;
    core.rotation.y = t * 0.5;
    core.rotation.x = Math.sin(t * 1.1) * 0.08;
    aura.material.uniforms.uTime.value = t;
    aura.scale.setScalar(1 + Math.sin(t * 3.4 + seed) * 0.06);
    aura.material.uniforms.uOpacity.value = 0.42 + Math.sin(t * 2.6) * 0.12;
    miasma.material.uniforms.uTime.value = t;
    for (let i = 0; i < eyes.length; i++) {
      const e = eyes[i];
      e.rotation.z = Math.sin(t * 1.2 + i) * 0.2;
      const s = 0.9 + Math.abs(Math.sin(t * 2.2 + i * 1.7)) * 0.35;
      e.scale.setScalar(s);
    }
    for (let i = 0; i < arms.length; i++) {
      const p = arms[i];
      p.rotation.x = Math.sin(t * 1.6 + i * 1.3) * 0.4;
      p.rotation.z = Math.cos(t * 1.2 + i) * 0.35;
    }
  };
  update(rand() * 10);

  return { group, mats: matList, update, height: 3.6, radius: 1.4, glowMats: [eyeMat] };
}

/* ------------------------------------------------------------ 준1급 주령 */
function buildMidGrade(THREE, seed) {
  const rand = rng(seed);
  const group = new THREE.Group();
  const matList = [];

  const body = new THREE.MeshStandardMaterial({ color: 0x181028, roughness: 0.52, metalness: 0.2, emissive: 0x120024, emissiveIntensity: 1.0 });
  const bone = new THREE.MeshStandardMaterial({ color: 0xcfc6b4, roughness: 0.4, metalness: 0.08, emissive: 0x2a2018, emissiveIntensity: 0.4 });
  const eyeMat = eyeMaterial(THREE, 0x6cf0ff);
  matList.push(body, bone);

  // 다리
  const legs = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.5, 2.5, 0);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.14, 1.5, 7), body);
    thigh.position.y = -0.75;
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.09, 1.4, 7), body);
    shin.position.y = -2.0;
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.7), body);
    foot.position.set(0, -2.7, 0.14);
    pivot.add(thigh, shin, foot);
    group.add(pivot);
    legs.push(pivot);
  }

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.62, 2.1, 9), body);
  torso.position.y = 3.6;
  torso.castShadow = true;
  group.add(torso);

  const chest = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.0, 0.72), body);
  chest.position.y = 4.55;
  group.add(chest);

  // 갈비뼈
  for (let i = 0; i < 4; i++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.5 - i * 0.06, 0.035, 6, 14, Math.PI), bone);
    rib.position.set(0, 4.3 - i * 0.22, 0.24);
    rib.rotation.set(Math.PI / 2, 0, 0);
    group.add(rib);
  }

  // 뿔 가면
  const mask = new THREE.Mesh(new THREE.SphereGeometry(0.56, 16, 12), bone);
  mask.scale.set(1, 1.15, 0.8);
  mask.position.y = 5.55;
  group.add(mask);
  for (const side of [-1, 1]) {
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.14, 1.1, 6), bone);
    horn.position.set(side * 0.34, 6.2, 0);
    horn.rotation.z = side * -0.45;
    group.add(horn);
  }
  const eyes = [];
  for (let i = 0; i < 4; i++) {
    const eye = buildEye(THREE, eyeMat, 0.085);
    eye.position.set((i % 2 === 0 ? -1 : 1) * 0.2, 5.62 - Math.floor(i / 2) * 0.22, 0.42);
    group.add(eye);
    eyes.push(eye);
  }
  // 세로 입
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.6, 0.1), new THREE.MeshStandardMaterial({ color: 0x090307, roughness: 0.9 }));
  mouth.position.set(0, 5.2, 0.5);
  group.add(mouth);
  for (let i = 0; i < 6; i++) {
    const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.16, 4), bone);
    tooth.position.set((i % 2 === 0 ? -0.07 : 0.07), 5.42 - Math.floor(i / 2) * 0.2, 0.53);
    tooth.rotation.z = i % 2 === 0 ? Math.PI / 2 : -Math.PI / 2;
    group.add(tooth);
  }

  // 갈고리 팔
  const arms = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.72, 4.7, 0);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 1.6, 7), body);
    upper.position.y = -0.8;
    const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.07, 1.8, 7), body);
    fore.position.y = -2.3;
    const claw = new THREE.Mesh(new THREE.ConeGeometry(0.16, 1.0, 5), bone);
    claw.position.y = -3.3;
    claw.rotation.x = Math.PI;
    pivot.add(upper, fore, claw);
    pivot.rotation.z = side * 0.22;
    group.add(pivot);
    arms.push(pivot);
  }

  const aura = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.35, 4.6, 16, 1, true), auraMaterial(THREE, 0x00d2ff, 0.28));
  aura.position.y = 3.4;
  group.add(aura);
  const miasma = createMiasma(THREE, 46, 1.2, 0x2bd9ff, 0.8);
  miasma.position.y = 1.2;
  group.add(miasma);

  const update = (t) => {
    group.position.y = 0;
    const sway = Math.sin(t * 2.0 + seed) * 0.03;
    torso.rotation.z = sway;
    chest.rotation.z = sway * 0.6;
    mask.rotation.y = Math.sin(t * 0.8) * 0.18;
    for (let i = 0; i < legs.length; i++) {
      legs[i].rotation.x = Math.sin(t * 3.2 + i * Math.PI) * 0.22;
    }
    for (let i = 0; i < arms.length; i++) {
      arms[i].rotation.x = Math.sin(t * 2.4 + i * 1.6) * 0.35;
      arms[i].rotation.z = (i === 0 ? 1 : -1) * (0.22 + Math.sin(t * 1.6 + i) * 0.12);
    }
    for (let i = 0; i < eyes.length; i++) {
      eyes[i].scale.setScalar(0.9 + Math.abs(Math.sin(t * 3.1 + i)) * 0.3);
    }
    aura.material.uniforms.uTime.value = t;
    aura.material.uniforms.uOpacity.value = 0.22 + Math.sin(t * 3) * 0.08;
    miasma.material.uniforms.uTime.value = t;
  };
  update(rand() * 10);

  return { group, mats: matList, update, height: 6.4, radius: 1.5, glowMats: [eyeMat] };
}

/* --------------------------------------------------------------- 특급 주령 */
function buildSpecialGrade(THREE, seed = 7, scale = 1) {
  const rand = rng(seed);
  const group = new THREE.Group();
  const matList = [];

  const hide = new THREE.MeshStandardMaterial({ color: 0x241016, roughness: 0.46, metalness: 0.18, emissive: 0x2a0208, emissiveIntensity: 1.2 });
  const darkHide = new THREE.MeshStandardMaterial({ color: 0x10070b, roughness: 0.62, metalness: 0.1, emissive: 0x18000a, emissiveIntensity: 1.0 });
  const bone = new THREE.MeshStandardMaterial({ color: 0xd8cdb8, roughness: 0.36, metalness: 0.1, emissive: 0x2c1c14, emissiveIntensity: 0.5 });
  matList.push(hide, darkHide, bone);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(4.4, 5.8, 3.2), hide);
  torso.position.y = 5.6;
  torso.castShadow = true;
  group.add(torso);

  const hump = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.4, 2.8), hide);
  hump.position.set(0, 7.6, -1.2);
  group.add(hump);

  // 뼈 갈비
  for (let i = 0; i < 6; i++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(1.7 - i * 0.12, 0.1, 6, 16, Math.PI), bone);
    rib.position.set(0, 7.2 - i * 0.42, 1.3);
    rib.rotation.set(Math.PI / 2, 0, 0);
    group.add(rib);
  }

  // 머리(가면 두개골)
  const head = new THREE.Mesh(new THREE.SphereGeometry(1.7, 18, 14), bone);
  head.scale.set(1.1, 1.0, 1.25);
  head.position.set(0, 9.9, 0.4);
  head.castShadow = true;
  group.add(head);

  const jaw = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.9, 2.2), darkHide);
  jaw.position.set(0, 8.6, 1.3);
  group.add(jaw);
  for (let i = 0; i < 12; i++) {
    const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.55, 5), bone);
    const a = (i / 12) * TAU;
    tooth.position.set(Math.cos(a) * 1.1, 9.0, 1.3 + Math.sin(a) * 0.8);
    tooth.rotation.x = Math.PI * 0.92;
    group.add(tooth);
  }

  // 거대 단안
  const eyeMat = eyeMaterial(THREE, 0xff1428);
  const eyeSclera = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 14), eyeMat);
  eyeSclera.position.set(0, 10.1, 1.15);
  const eyeGlow = new THREE.Mesh(
    new THREE.SphereGeometry(0.9, 12, 12),
    new THREE.MeshBasicMaterial({ color: 0xff2030, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })
  );
  eyeGlow.position.copy(eyeSclera.position);
  const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), new THREE.MeshBasicMaterial({ color: 0x000000 }));
  pupil.position.set(0, 10.1, 1.6);
  group.add(eyeSclera, eyeGlow, pupil);

  // 뿔 왕관
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU;
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.2, 2.2 + rand() * 1.2, 6), bone);
    horn.position.set(Math.cos(a) * 1.2, 11.2, Math.sin(a) * 1.1);
    horn.rotation.z = Math.cos(a) * -0.5;
    horn.rotation.x = Math.sin(a) * 0.5;
    group.add(horn);
  }

  // 네 팔
  const arms = [];
  for (const [side, y, len] of [[-1, 6.6, 1], [1, 6.6, 1], [-1, 5.2, 0.85], [1, 5.2, 0.85]]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 2.2, y, 0);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.34, 3.4 * len, 8), darkHide);
    upper.position.y = -1.7 * len;
    const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.24, 3.2 * len, 8), hide);
    fore.position.y = -4.9 * len;
    const claw = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.9, 5), bone);
    claw.position.y = -6.7 * len;
    claw.rotation.x = Math.PI;
    pivot.add(upper, fore, claw);
    pivot.rotation.z = side * -0.26;
    group.add(pivot);
    arms.push(pivot);
  }

  const legs = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 1.3, 2.8, 0);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.5, 2.8, 8), darkHide);
    thigh.position.y = -1.4;
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.36, 2.6, 8), hide);
    shin.position.y = -3.9;
    const foot = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.4, 1.8), darkHide);
    foot.position.set(0, -5.2, 0.3);
    pivot.add(thigh, shin, foot);
    group.add(pivot);
    legs.push(pivot);
  }

  // 촉수 꼬리
  const tails = [];
  for (let i = 0; i < 5; i++) {
    const pivot = new THREE.Group();
    pivot.position.set((i - 2) * 0.55, 4.2, -1.9);
    const seg1 = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 2.4, 6), darkHide);
    seg1.position.y = 1.2;
    seg1.rotation.x = -0.7;
    const seg2 = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.18, 2.2, 6), hide);
    seg2.position.set(0, 2.4, -1.6);
    seg2.rotation.x = -1.3;
    pivot.add(seg1, seg2);
    group.add(pivot);
    tails.push(pivot);
  }

  // 저주 오라(다중)
  const auraOuter = new THREE.Mesh(new THREE.SphereGeometry(5.4, 20, 16), auraMaterial(THREE, 0xff1030, 0.36));
  auraOuter.position.y = 6.2;
  group.add(auraOuter);
  const auraInner = new THREE.Mesh(new THREE.SphereGeometry(3.6, 16, 12), auraMaterial(THREE, 0x7a00ff, 0.28));
  auraInner.position.y = 6.2;
  group.add(auraInner);
  const miasma = createMiasma(THREE, 90, 4.2, 0xff2b4a, 1.5);
  miasma.position.y = 2.0;
  group.add(miasma);

  const update = (t) => {
    torso.scale.y = 1 + Math.sin(t * 1.3) * 0.02;
    head.rotation.y = Math.sin(t * 0.6) * 0.2;
    eyeGlow.scale.setScalar(1 + Math.sin(t * 4.2) * 0.15);
    pupil.scale.setScalar(0.85 + Math.abs(Math.sin(t * 2.2)) * 0.4);
    for (let i = 0; i < arms.length; i++) {
      arms[i].rotation.x = Math.sin(t * 1.4 + i * 1.1) * 0.22;
      arms[i].rotation.z = (i % 2 === 0 ? -1 : 1) * (0.26 + Math.sin(t * 1.1 + i) * 0.1);
    }
    for (let i = 0; i < tails.length; i++) {
      tails[i].rotation.y = Math.sin(t * 1.2 + i) * 0.35;
      tails[i].rotation.z = Math.cos(t * 0.9 + i * 1.4) * 0.2;
    }
    auraOuter.material.uniforms.uTime.value = t;
    auraInner.material.uniforms.uTime.value = t * 0.7;
    auraOuter.material.uniforms.uOpacity.value = 0.28 + Math.sin(t * 2.4) * 0.08;
    miasma.material.uniforms.uTime.value = t;
  };
  update(0);

  group.scale.setScalar(scale);
  return { group, mats: matList, update, height: 13 * scale, radius: 4.2 * scale, glowMats: [eyeMat], eyeLeft: eyeSclera, eyeRight: eyeGlow };
}

/* --------------------------------------------------------------- 공개 API */
export function createCursedSpirit(THREE, { grade = 1, seed = 1, scale = 1, color = null } = {}) {
  let built;
  if (grade >= 3) built = buildSpecialGrade(THREE, seed, scale);
  else if (grade === 2) built = buildMidGrade(THREE, seed);
  else built = buildLowGrade(THREE, seed);

  if (color !== null) {
    for (const m of built.mats) {
      if (m.emissive) {
        m.emissive = new THREE.Color(color);
        m.emissiveIntensity = Math.max(m.emissiveIntensity || 1, 0.8);
      }
    }
  }
  if (scale !== 1 && grade < 3) built.group.scale.setScalar(scale);

  built.group.userData.curse = {
    update: built.update,
    mats: built.mats,
    glowMats: built.glowMats,
    height: built.height * (grade === 3 ? 1 : scale),
    radius: built.radius * (grade === 3 ? 1 : scale),
    flashTimer: 0,
    baseEmissive: built.mats.map((m) => (m.emissive ? m.emissive.getHex() : null))
  };

  // 피격 섬광
  built.group.userData.curse.flash = () => {
    const data = built.group.userData.curse;
    data.flashTimer = 0.16;
    for (const m of data.mats) {
      if (m.color) m.color.setHex(0xffffff);
      if (m.emissive) {
        m.emissive.setHex(0xffffff);
        m.emissiveIntensity = 2.4;
      }
    }
  };
  built.group.userData.curse.tickFlash = (delta) => {
    const data = built.group.userData.curse;
    if (data.flashTimer <= 0) return;
    data.flashTimer -= delta;
    if (data.flashTimer <= 0) {
      for (let i = 0; i < data.mats.length; i++) {
        const m = data.mats[i];
        if (m.emissive && data.baseEmissive[i] !== null) {
          m.emissive.setHex(data.baseEmissive[i]);
          m.emissiveIntensity = 1.0;
        }
      }
    }
  };

  return built.group;
}

export function createSpecialGradeBoss(THREE, options = {}) {
  const boss = buildSpecialGrade(THREE, options.seed || 7, options.scale || 1);
  boss.group.userData.curse = {
    update: boss.update,
    mats: boss.mats,
    glowMats: boss.glowMats,
    height: boss.height,
    radius: boss.radius,
    flashTimer: 0,
    baseEmissive: boss.mats.map((m) => (m.emissive ? m.emissive.getHex() : null))
  };
  boss.group.userData.eyeLeft = boss.eyeLeft;
  boss.group.userData.eyeRight = boss.eyeGlow;
  boss.group.userData.curse.flash = () => {
    const data = boss.group.userData.curse;
    data.flashTimer = 0.16;
    for (const m of data.mats) {
      if (m.color) m.color.setHex(0xffffff);
      if (m.emissive) {
        m.emissive.setHex(0xffffff);
        m.emissiveIntensity = 2.4;
      }
    }
  };
  return boss.group;
}

export const CURSE_GRADES = {
  1: { name: "하급 주령", color: 0x8a2bff, hp: 70, speed: 1.9 },
  2: { name: "준1급 주령", color: 0x00d2ff, hp: 130, speed: 1.6 },
  3: { name: "특급 주령", color: 0xff2b4a, hp: 2400, speed: 2.2 }
};
