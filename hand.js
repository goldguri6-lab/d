/* =========================================================================
   HANDS — Black Flash Arena 1인칭 3D 손 모델
   -------------------------------------------------------------------------
   - 손목 · 전완(피부/소매) · 손바닥 · 손등 · 너클 · 엄지 + 네 손가락(관절 3개)
   - 절차적 피부 노멀맵/러프니스맵으로 미세한 피부 결 표현
   - 포즈(idle/fist/open/cast/claw/point) 보간 + 스킬 제스처
   세 손가락 마디가 실제로 접히고 펴지도록 그룹 피벗 체인으로 만든다.
   ========================================================================= */
import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.164.1/build/three.module.js";

/* ------------------------------------------------------------ skin detail */
let skinTextureCache = null;

function makeNoiseGrid(size, octaves = 3) {
  let seed = 20260122;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) & 0xffffffff;
    return (seed >>> 0) / 4294967296;
  };
  let grid = new Float32Array(size * size);
  for (let i = 0; i < grid.length; i++) grid[i] = rnd();

  const blur = (src, radius) => {
    const out = new Float32Array(src.length);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        let sum = 0;
        let count = 0;
        for (let dy = -radius; dy <= radius; dy++) {
          for (let dx = -radius; dx <= radius; dx++) {
            const sx = (x + dx + size) % size;
            const sy = (y + dy + size) % size;
            sum += src[sy * size + sx];
            count++;
          }
        }
        out[y * size + x] = sum / count;
      }
    }
    return out;
  };

  let mixed = new Float32Array(size * size);
  let weight = 1;
  let total = 0;
  let layer = grid;
  for (let o = 0; o < octaves; o++) {
    layer = blur(layer, o + 1);
    for (let i = 0; i < mixed.length; i++) mixed[i] += layer[i] * weight;
    total += weight;
    weight *= 0.55;
  }
  for (let i = 0; i < mixed.length; i++) mixed[i] /= total;
  return mixed;
}

function buildSkinTextures() {
  const size = 128;
  const heights = makeNoiseGrid(size, 3);
  const normalData = new Uint8Array(size * size * 4);
  const roughData = new Uint8Array(size * size * 4);
  const strength = 2.6;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const l = heights[y * size + ((x - 1 + size) % size)];
      const r = heights[y * size + ((x + 1) % size)];
      const u = heights[((y - 1 + size) % size) * size + x];
      const d = heights[((y + 1) % size) * size + x];
      let nx = (l - r) * strength;
      let ny = (u - d) * strength;
      let nz = 1;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len;
      ny /= len;
      nz /= len;
      normalData[i * 4] = Math.round((nx * 0.5 + 0.5) * 255);
      normalData[i * 4 + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      normalData[i * 4 + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      normalData[i * 4 + 3] = 255;
      const rough = 150 + Math.round((heights[i] - 0.5) * 90);
      roughData[i * 4] = rough;
      roughData[i * 4 + 1] = rough;
      roughData[i * 4 + 2] = rough;
      roughData[i * 4 + 3] = 255;
    }
  }
  const normalTex = new THREE.DataTexture(normalData, size, size, THREE.RGBAFormat);
  normalTex.wrapS = THREE.RepeatWrapping;
  normalTex.wrapT = THREE.RepeatWrapping;
  normalTex.repeat.set(2.2, 2.2);
  normalTex.needsUpdate = true;

  const roughTex = new THREE.DataTexture(roughData, size, size, THREE.RGBAFormat);
  roughTex.wrapS = THREE.RepeatWrapping;
  roughTex.wrapT = THREE.RepeatWrapping;
  roughTex.repeat.set(3, 3);
  roughTex.needsUpdate = true;

  return { normalMap: normalTex, roughnessMap: roughTex };
}

export function decorateSkinMaterial(material) {
  if (!material) return material;
  if (!skinTextureCache) skinTextureCache = buildSkinTextures();
  material.normalMap = skinTextureCache.normalMap;
  material.normalScale = new THREE.Vector2(0.72, 0.72);
  material.roughnessMap = skinTextureCache.roughnessMap;
  material.roughness = 0.56;
  material.metalness = 0.04;
  if ("envMapIntensity" in material) material.envMapIntensity = 0.95;
  material.needsUpdate = true;
  return material;
}

/* ------------------------------------------------------------------ poses */
const TAU = Math.PI * 2;

const POSES = {
  idle: { curl: [0.34, 0.46, 0.32], spread: 0.07, thumb: [0.3, 0.36, 0.26], wrist: 0.0, palm: 0.0 },
  fist: { curl: [1.42, 1.72, 1.0], spread: 0.015, thumb: [0.95, 1.15, 0.9], wrist: 0.1, palm: 0.05 },
  open: { curl: [-0.05, 0.05, 0.03], spread: 0.30, thumb: [0.10, 0.14, 0.1], wrist: -0.12, palm: -0.04 },
  cast: { curl: [0.02, 0.10, 0.06], spread: 0.46, thumb: [0.16, 0.2, 0.15], wrist: -0.24, palm: -0.08 },
  claw: { curl: [0.72, 0.92, 0.62], spread: 0.40, thumb: [0.52, 0.66, 0.5], wrist: -0.16, palm: -0.02 },
  point: { curl: [1.38, 1.6, 0.98], spread: 0.015, thumb: [0.9, 1.0, 0.8], wrist: 0.04, palm: 0.02 },
  chop: { curl: [0.06, 0.12, 0.08], spread: 0.03, thumb: [0.5, 0.55, 0.4], wrist: -0.05, palm: 0.0 },
  snap: { curl: [1.2, 0.28, 0.22], spread: 0.06, thumb: [0.75, 0.3, 0.25], wrist: -0.05, palm: 0.0 }
};

const FINGER_SPEC = [
  { name: "index", x: -0.074, len: [0.092, 0.058, 0.046], radius: 0.0252, spreadSign: -1 },
  { name: "middle", x: -0.025, len: [0.100, 0.066, 0.049], radius: 0.0262, spreadSign: -0.35 },
  { name: "ring", x: 0.025, len: [0.093, 0.062, 0.047], radius: 0.0246, spreadSign: 0.35 },
  { name: "pinky", x: 0.074, len: [0.075, 0.047, 0.039], radius: 0.0216, spreadSign: 1 }
];

function makeSegment(radius, length, material, taper = 0.92) {
  const group = new THREE.Group();
  const geo = new THREE.CapsuleGeometry(radius, Math.max(0.004, length - radius), 4, 10);
  const mesh = new THREE.Mesh(geo, material);
  mesh.rotation.x = Math.PI / 2;
  mesh.position.z = -length * 0.5;
  mesh.scale.set(1, 1, 1);
  mesh.castShadow = true;
  mesh.receiveShadow = false;
  group.add(mesh);
  const next = new THREE.Group();
  next.position.z = -length;
  group.add(next);
  group.userData.mesh = mesh;
  group.userData.taper = taper;
  return { group, next };
}

/**
 * 1인칭 손 모델 생성.
 * 반환: { group, setPose, update, joints }
 */
export function createHand({
  side = "right",
  skinMaterial,
  sleeveMaterial,
  nailMaterial,
  cuffMaterial
} = {}) {
  const mirror = side === "right" ? 1 : -1;
  const root = new THREE.Group();
  root.name = "handRig-" + side;

  const nailMat = nailMaterial || new THREE.MeshStandardMaterial({ color: 0xffe9dd, roughness: 0.28, metalness: 0.05 });

  /* ---------- 팔뚝(소매) + 손목 ---------- */
  const sleeve = new THREE.Mesh(
    new THREE.CylinderGeometry(0.118, 0.142, 0.30, 18, 1, true),
    sleeveMaterial
  );
  sleeve.rotation.x = Math.PI / 2;
  sleeve.position.z = 0.50;
  sleeve.castShadow = true;
  root.add(sleeve);

  const cuff = new THREE.Mesh(
    new THREE.CylinderGeometry(0.108, 0.120, 0.055, 18, 1, true),
    cuffMaterial || sleeveMaterial
  );
  cuff.rotation.x = Math.PI / 2;
  cuff.position.z = 0.345;
  cuff.castShadow = true;
  root.add(cuff);

  const forearm = new THREE.Mesh(
    new THREE.CylinderGeometry(0.072, 0.100, 0.30, 18, 1, false),
    skinMaterial
  );
  forearm.rotation.x = Math.PI / 2;
  forearm.position.z = 0.215;
  forearm.castShadow = true;
  root.add(forearm);

  const wrist = new THREE.Mesh(new THREE.CapsuleGeometry(0.066, 0.055, 5, 14), skinMaterial);
  wrist.rotation.x = Math.PI / 2;
  wrist.position.z = 0.095;
  wrist.scale.set(1, 1, 0.86);
  wrist.castShadow = true;
  root.add(wrist);

  /* ---------- 손바닥 ---------- */
  const palm = new THREE.Group();
  palm.position.z = 0;
  root.add(palm);

  const palmCore = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 16), skinMaterial);
  palmCore.scale.set(0.108, 0.046, 0.104);
  palmCore.position.set(0, 0.004, -0.085);
  palmCore.castShadow = true;
  palm.add(palmCore);

  const palmPad = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 14), skinMaterial);
  palmPad.scale.set(0.108, 0.040, 0.092);
  palmPad.position.set(mirror * 0.006, -0.030, -0.075);
  palmPad.castShadow = true;
  palm.add(palmPad);

  const thenar = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), skinMaterial);
  thenar.scale.set(0.052, 0.034, 0.058);
  thenar.position.set(mirror * -0.078, -0.026, -0.045);
  thenar.castShadow = true;
  palm.add(thenar);

  const knucklePlate = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 12), skinMaterial);
  knucklePlate.scale.set(0.099, 0.024, 0.030);
  knucklePlate.position.set(0, 0.014, -0.166);
  palm.add(knucklePlate);

  /* ---------- 손가락 4개 ---------- */
  const fingers = [];
  for (const spec of FINGER_SPEC) {
    const basePoint = new THREE.Vector3(mirror * spec.x, 0.004, -0.175);
    const base = new THREE.Group();
    base.position.copy(basePoint);
    palm.add(base);

    const knuckle = new THREE.Mesh(new THREE.SphereGeometry(spec.radius * 1.06, 12, 10), skinMaterial);
    knuckle.castShadow = true;
    base.add(knuckle);

    const seg1 = makeSegment(spec.radius, spec.len[0], skinMaterial);
    const seg2 = makeSegment(spec.radius * 0.92, spec.len[1], skinMaterial);
    const seg3 = makeSegment(spec.radius * 0.84, spec.len[2], skinMaterial);
    base.add(seg1.group);
    seg1.next.add(seg2.group);
    seg2.next.add(seg3.group);

    // 손톱
    const nail = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), nailMat);
    nail.scale.set(spec.radius * 0.78, 0.006, spec.len[2] * 0.52);
    nail.position.set(0, -spec.radius * 0.55, -spec.len[2] * 0.55);
    seg3.group.add(nail);

    fingers.push({
      spec,
      base,
      joints: [seg1.group, seg2.group, seg3.group],
      current: [0, 0, 0],
      currentSpread: 0
    });
  }

  /* ---------- 엄지 ---------- */
  const thumbBase = new THREE.Group();
  thumbBase.position.set(mirror * -0.105, -0.012, -0.035);
  thumbBase.rotation.z = mirror * 0.92;
  thumbBase.rotation.y = mirror * -0.55;
  palm.add(thumbBase);

  const thumbRoot = new THREE.Mesh(new THREE.SphereGeometry(0.034, 12, 10), skinMaterial);
  thumbRoot.castShadow = true;
  thumbBase.add(thumbRoot);

  const thumb1 = makeSegment(0.030, 0.070, skinMaterial);
  const thumb2 = makeSegment(0.026, 0.058, skinMaterial);
  const thumb3 = makeSegment(0.023, 0.044, skinMaterial);
  thumbBase.add(thumb1.group);
  thumb1.next.add(thumb2.group);
  thumb2.next.add(thumb3.group);

  const thumbNail = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), nailMat);
  thumbNail.scale.set(0.020, 0.005, 0.020);
  thumbNail.position.set(0, -0.014, -0.022);
  thumb3.group.add(thumbNail);

  const thumb = {
    joints: [thumb1.group, thumb2.group, thumb3.group],
    current: [0, 0, 0]
  };

  /* ---------- 상태 ---------- */
  const rig = {
    group: root,
    side,
    poseName: "idle",
    poseTimer: 0,
    targets: POSES.idle,
    gesture: null,
    gestureTime: 0,
    fingers,
    thumb,
    palm
  };

  const setPose = (name, duration = 0.45) => {
    const pose = POSES[name] || POSES.idle;
    rig.poseName = name;
    rig.targets = pose;
    rig.poseTimer = duration;
  };

  // 손가락 튕기기: 짧게 튕기는 동작
  const snapGesture = () => {
    rig.gesture = { name: "snap", time: 0, duration: 0.42 };
  };

  const approach = (joint, axis, target, k) => {
    joint.rotation[axis] += (target - joint.rotation[axis]) * k;
  };

  const update = (dt, time) => {
    const k = Math.min(1, dt * 16);
    if (rig.poseTimer > 0) rig.poseTimer -= dt;
    if (rig.gesture) {
      rig.gesture.time += dt;
      if (rig.gesture.time >= rig.gesture.duration) rig.gesture = null;
    }

    const pose = rig.targets;
    const breath = Math.sin(time * 1.8) * 0.02;

    for (let i = 0; i < fingers.length; i++) {
      const finger = fingers[i];
      const isIndex = finger.spec.name === "index";
      const isPointFinger = rig.poseName === "point" && isIndex;
      const gestureBoost = rig.gesture && rig.gesture.name === "snap" && finger.spec.name === "middle"
        ? Math.sin((rig.gesture.time / rig.gesture.duration) * Math.PI) * 1.1
        : 0;

      for (let j = 0; j < 3; j++) {
        let target = isPointFinger ? (j === 0 ? -0.06 : 0.05) : pose.curl[j];
        target *= 1 + i * 0.012;
        target += breath * (j === 0 ? 0.6 : 0.3);
        target += gestureBoost * (j === 0 ? 0.5 : 0.9);
        approach(finger.joints[j], "x", -target, k);
      }
      const spreadTarget = pose.spread * finger.spec.spreadSign;
      finger.currentSpread += (spreadTarget - finger.currentSpread) * k;
      finger.base.rotation.z = -finger.currentSpread * 1.15;
      finger.base.rotation.y = finger.currentSpread * 0.25;
    }

    for (let j = 0; j < 3; j++) {
      const t = pose.thumb[j];
      approach(thumb.joints[j], "x", -t, k);
      approach(thumb.joints[j], "z", j === 0 ? t * 0.35 : 0, k * 0.6);
    }

    approach(wrist, "x", pose.wrist, k * 0.7);
    approach(palm, "x", pose.palm, k * 0.7);
    wrist.position.z = 0.095 + Math.sin(time * 1.6) * 0.002;
  };

  return { group: root, setPose, update, snapGesture, rig };
}
