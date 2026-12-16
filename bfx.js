/* =========================================================================
   BFX — Black Flash Arena 연출 엔진
   -------------------------------------------------------------------------
   - 가산(additive) 파티클 풀 + 쇼크웨이브 링 + 돔/룬 서클 + 참격/빔/번개
   - 동적 포인트 라이트, FOV 펀치, 히트스톱(슬로우), 카메라 롤
   - 화면 플래시 / 스피드 라인 / 색수차·비네트 / 블룸 후처리
   - 캐릭터·스킬별 시그니처 연출 (cast)
   three.js 코어만 사용한다(애드온 의존 없음).
   ========================================================================= */
import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.164.1/build/three.module.js";

/* ---------------------------------------------------------------- utils */
const rand = (a, b) => a + Math.random() * (b - a);
const randi = (a, b) => Math.floor(rand(a, b + 1));
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const lerp = (a, b, t) => a + (b - a) * t;
const TAU = Math.PI * 2;

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _q1 = new THREE.Quaternion();
const _m1 = new THREE.Matrix4();
const UP = new THREE.Vector3(0, 1, 0);
const FORWARD = new THREE.Vector3(0, 0, -1);

/* ------------------------------------------------------------- textures */
function canvas2d(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return { c, ctx: c.getContext("2d") };
}

function toTexture(canvas, { srgb = true } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/* 부드러운 발광 점 */
function makeDotTexture() {
  const { c, ctx } = canvas2d(128, 128);
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.18, "rgba(255,255,255,0.92)");
  g.addColorStop(0.42, "rgba(255,255,255,0.35)");
  g.addColorStop(0.72, "rgba(255,255,255,0.07)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return toTexture(c);
}

/* 별/십자 플레어 */
function makeStarTexture() {
  const { c, ctx } = canvas2d(128, 128);
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 30);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.5, "rgba(255,255,255,0.45)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = "rgba(255,255,255,0.85)";
  ctx.lineCap = "round";
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.translate(64, 64);
    ctx.rotate((i * Math.PI) / 4);
    const lg = ctx.createLinearGradient(-62, 0, 62, 0);
    lg.addColorStop(0, "rgba(255,255,255,0)");
    lg.addColorStop(0.5, "rgba(255,255,255,0.9)");
    lg.addColorStop(1, "rgba(255,255,255,0)");
    ctx.strokeStyle = lg;
    ctx.lineWidth = i % 2 === 0 ? 3.4 : 1.6;
    ctx.beginPath();
    ctx.moveTo(-62, 0);
    ctx.lineTo(62, 0);
    ctx.stroke();
    ctx.restore();
  }
  return toTexture(c);
}

/* 부드러운 링(원형 그라데이션) — 평면에 깔아 쇼크웨이브로 쓴다 */
function makeRingTexture() {
  const { c, ctx } = canvas2d(256, 256);
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0.0, "rgba(255,255,255,0)");
  g.addColorStop(0.70, "rgba(255,255,255,0)");
  g.addColorStop(0.84, "rgba(255,255,255,0.30)");
  g.addColorStop(0.93, "rgba(255,255,255,1)");
  g.addColorStop(0.975, "rgba(255,255,255,0.35)");
  g.addColorStop(1.0, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(128, 128, 128, 0, TAU);
  ctx.fill();
  return toTexture(c);
}

/* 세로로 긴 빛기둥 (v 축으로 페이드) */
function makePillarTexture() {
  const { c, ctx } = canvas2d(64, 256);
  const gx = ctx.createLinearGradient(0, 0, 64, 0);
  gx.addColorStop(0, "rgba(255,255,255,0)");
  gx.addColorStop(0.34, "rgba(255,255,255,0.55)");
  gx.addColorStop(0.5, "rgba(255,255,255,1)");
  gx.addColorStop(0.66, "rgba(255,255,255,0.55)");
  gx.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = gx;
  ctx.fillRect(0, 0, 64, 256);
  const gy = ctx.createLinearGradient(0, 0, 0, 256);
  gy.addColorStop(0, "rgba(0,0,0,0)");
  gy.addColorStop(0.12, "rgba(0,0,0,0.25)");
  gy.addColorStop(0.75, "rgba(0,0,0,0.72)");
  gy.addColorStop(1, "rgba(0,0,0,1)");
  ctx.globalCompositeOperation = "destination-out";
  ctx.fillStyle = gy;
  ctx.fillRect(0, 0, 64, 256);
  return toTexture(c);
}

/* 초승달 참격 */
function makeSlashTexture() {
  const S = 512;
  const { c, ctx } = canvas2d(S, S);
  const cx = S / 2;
  const cy = S / 2;
  const radius = S * 0.40;
  const passes = [
    { w: 30, a: 0.20, color: "255,255,255" },
    { w: 16, a: 0.55, color: "255,255,255" },
    { w: 7, a: 1.0, color: "255,255,255" }
  ];
  for (const pass of passes) {
    for (let i = 0; i < 96; i++) {
      const t0 = i / 96;
      const t1 = (i + 1.6) / 96;
      const a0 = lerp(-1.32, 1.32, t0);
      const a1 = lerp(-1.32, 1.32, t1);
      const taper = Math.pow(Math.sin(Math.PI * clamp01((t0 + t1) / 2)), 1.5);
      if (taper <= 0.02) continue;
      ctx.beginPath();
      ctx.strokeStyle = `rgba(${pass.color},${(pass.a * taper).toFixed(3)})`;
      ctx.lineWidth = Math.max(0.6, pass.w * taper);
      ctx.lineCap = "round";
      ctx.arc(cx, cy, radius, a0, a1);
      ctx.stroke();
    }
  }
  // 양 끝의 잔불
  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, S / 2);
  glow.addColorStop(0, "rgba(255,255,255,0)");
  glow.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, S, S);
  return toTexture(c);
}

/* 마법진 / 영역전개 룬 서클 */
function makeRuneTexture(style = "ring") {
  const S = 512;
  const { c, ctx } = canvas2d(S, S);
  const cx = S / 2;
  ctx.clearRect(0, 0, S, S);
  ctx.strokeStyle = "rgba(255,255,255,0.95)";
  ctx.lineCap = "round";

  const ring = (r, w, alpha) => {
    ctx.beginPath();
    ctx.strokeStyle = `rgba(255,255,255,${alpha})`;
    ctx.lineWidth = w;
    ctx.arc(cx, cx, r, 0, TAU);
    ctx.stroke();
  };

  ring(S * 0.47, 3.2, 0.9);
  ring(S * 0.44, 1.4, 0.5);
  ring(S * 0.30, 1.8, 0.55);
  ring(S * 0.14, 1.2, 0.4);

  // 안쪽의 회전 삼각형 / 별
  const spikes = style === "hex" ? 6 : 3;
  ctx.beginPath();
  for (let i = 0; i < spikes * 2; i++) {
    const a = (i / (spikes * 2)) * TAU - Math.PI / 2;
    const r = i % 2 === 0 ? S * 0.30 : S * 0.18;
    ctx[i === 0 ? "moveTo" : "lineTo"](cx + Math.cos(a) * r, cx + Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.strokeStyle = "rgba(255,255,255,0.62)";
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // 룬 문자 느낌의 짧은 획들
  const glyphs = 16;
  for (let i = 0; i < glyphs; i++) {
    const a = (i / glyphs) * TAU;
    const r0 = S * 0.335;
    const r1 = S * 0.405;
    ctx.save();
    ctx.translate(cx + Math.cos(a) * (r0 + r1) * 0.5, cx + Math.sin(a) * (r0 + r1) * 0.5);
    ctx.rotate(a + Math.PI / 2);
    ctx.strokeStyle = "rgba(255,255,255,0.85)";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    const pick = i % 5;
    if (pick === 0) {
      ctx.moveTo(-6, -8);
      ctx.lineTo(6, -8);
      ctx.moveTo(0, -8);
      ctx.lineTo(0, 8);
    } else if (pick === 1) {
      ctx.moveTo(-7, 7);
      ctx.lineTo(7, -7);
      ctx.moveTo(4, -7);
      ctx.lineTo(7, -7);
    } else if (pick === 2) {
      ctx.moveTo(-8, 0);
      ctx.lineTo(0, -8);
      ctx.lineTo(8, 0);
    } else if (pick === 3) {
      ctx.moveTo(-6, -8);
      ctx.lineTo(-6, 8);
      ctx.lineTo(6, 8);
    } else {
      ctx.moveTo(0, -9);
      ctx.lineTo(0, 9);
      ctx.moveTo(-7, 0);
      ctx.lineTo(7, 0);
    }
    ctx.stroke();
    ctx.restore();
  }

  // 바깥쪽 점선 궤도
  ctx.setLineDash([10, 14]);
  ring(S * 0.485, 2.4, 0.5);
  ctx.setLineDash([]);

  // 가장자리 페이드
  ctx.globalCompositeOperation = "destination-in";
  const fade = ctx.createRadialGradient(cx, cx, S * 0.30, cx, cx, S * 0.5);
  fade.addColorStop(0, "rgba(0,0,0,1)");
  fade.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = fade;
  ctx.beginPath();
  ctx.arc(cx, cx, S / 2, 0, TAU);
  ctx.fill();
  ctx.globalCompositeOperation = "source-over";
  return toTexture(c);
}

/* 바닥 균열 데칼 */
function makeCrackTexture() {
  const S = 512;
  const { c, ctx } = canvas2d(S, S);
  const cx = S / 2;
  const cy = S / 2;
  ctx.lineCap = "round";
  const branch = (x, y, angle, len, width, depth) => {
    if (depth <= 0 || len < 6) return;
    const nx = x + Math.cos(angle) * len;
    const ny = y + Math.sin(angle) * len;
    ctx.beginPath();
    ctx.strokeStyle = `rgba(255,255,255,${0.25 + depth * 0.16})`;
    ctx.lineWidth = width;
    ctx.moveTo(x, y);
    ctx.lineTo(nx, ny);
    ctx.stroke();
    branch(nx, ny, angle + rand(-0.6, 0.6), len * rand(0.55, 0.8), width * 0.7, depth - 1);
    if (Math.random() < 0.6) branch(nx, ny, angle + rand(-1.1, 1.1), len * rand(0.4, 0.65), width * 0.55, depth - 1);
  };
  for (let i = 0; i < 11; i++) {
    branch(cx, cy, (i / 11) * TAU + rand(-0.2, 0.2), rand(60, 130), 7, 4);
  }
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, S * 0.5);
  g.addColorStop(0, "rgba(255,255,255,0.85)");
  g.addColorStop(0.3, "rgba(255,255,255,0.22)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  return toTexture(c);
}

/* 절차적 화염 스프라이트 (프레임별) */
function makeFlameTexture(seed) {
  const S = 128;
  const { c, ctx } = canvas2d(S, S);
  let state = (seed * 2654435761) % 4294967296;
  const rnd = () => {
    state = (state * 1664525 + 1013904223) & 0xffffffff;
    return (state >>> 0) / 4294967296;
  };
  for (let i = 0; i < 16; i++) {
    const t = i / 16;
    const x = 64 + (rnd() - 0.5) * 46 * (1 - t * 0.5);
    const y = 108 - t * 84;
    const r = 32 * (1 - t * 0.66) + 5;
    const hot = t < 0.32;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    if (hot) {
      g.addColorStop(0, "rgba(255,255,244,0.98)");
      g.addColorStop(0.35, "rgba(255,226,150,0.78)");
      g.addColorStop(0.7, "rgba(255,140,40,0.28)");
      g.addColorStop(1, "rgba(120,20,0,0)");
    } else {
      g.addColorStop(0, "rgba(255,196,110,0.5)");
      g.addColorStop(0.45, "rgba(240,110,20,0.32)");
      g.addColorStop(1, "rgba(80,10,0,0)");
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  }
  for (let i = 0; i < 10; i++) {
    const x = 64 + (rnd() - 0.5) * 60;
    const y = rnd() * 46;
    const r = rand(2, 7);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, "rgba(255,230,170,0.7)");
    g.addColorStop(1, "rgba(255,120,20,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  }
  return toTexture(c);
}

/* 연기 / 그림자 안개 (일반 블렌딩) */
function makeSmokeTexture() {
  const S = 128;
  const { c, ctx } = canvas2d(S, S);
  for (let i = 0; i < 26; i++) {
    const x = rand(24, S - 24);
    const y = rand(24, S - 24);
    const r = rand(12, 34);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, "rgba(255,255,255,0.16)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);
  }
  ctx.globalCompositeOperation = "destination-in";
  const fade = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  fade.addColorStop(0, "rgba(0,0,0,1)");
  fade.addColorStop(0.65, "rgba(0,0,0,0.7)");
  fade.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, S, S);
  return toTexture(c);
}

/* --------------------------------------------------------- particle pool */
const PARTICLE_VERT = `
  attribute float aSize;
  attribute float aAlpha;
  attribute vec3 aColor;
  varying vec3 vColor;
  varying float vAlpha;
  uniform float uScale;
  void main() {
    vColor = aColor;
    vAlpha = aAlpha;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = aSize * (uScale / max(0.2, -mv.z));
  }
`;

const PARTICLE_FRAG = `
  uniform sampler2D uMap;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec4 tex = texture2D(uMap, gl_PointCoord);
    if (tex.a < 0.01) discard;
    gl_FragColor = vec4(vColor * tex.rgb, tex.a * vAlpha);
  }
`;

class ParticleField {
  constructor(scene, capacity, texture, blending, drawOrder = 1) {
    this.capacity = capacity;
    this.parts = [];
    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(capacity * 3);
    this.col = new Float32Array(capacity * 3);
    this.siz = new Float32Array(capacity);
    this.alp = new Float32Array(capacity);
    geo.setAttribute("position", new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute("aColor", new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute("aSize", new THREE.BufferAttribute(this.siz, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute("aAlpha", new THREE.BufferAttribute(this.alp, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setDrawRange(0, 0);
    this.geometry = geo;
    this.uniforms = { uMap: { value: texture }, uScale: { value: 900 } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: PARTICLE_VERT,
      fragmentShader: PARTICLE_FRAG,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = drawOrder;
    scene.add(this.points);
  }

  spawn(p) {
    if (this.parts.length >= this.capacity) this.parts.shift();
    this.parts.push(p);
  }

  update(dt) {
    const parts = this.parts;
    let n = 0;
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      p.life -= dt;
      if (p.life <= 0) continue;
      const t = 1 - p.life / p.maxLife;
      p.vy -= (p.gravity || 0) * dt;
      const drag = p.drag == null ? 1 : Math.max(0, 1 - p.drag * dt);
      p.vx *= drag;
      p.vy *= drag;
      p.vz *= drag;
      if (p.homing) {
        p.vx += (p.hx - p.x) * p.homing * dt;
        p.vy += (p.hy - p.y) * p.homing * dt;
        p.vz += (p.hz - p.z) * p.homing * dt;
        p.vx *= 0.94;
        p.vy *= 0.94;
        p.vz *= 0.94;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.floor != null && p.y < p.floor) {
        p.y = p.floor;
        p.vy *= -0.34;
        p.vx *= 0.7;
        p.vz *= 0.7;
      }
      const life = p.life;
      const fadeIn = p.fadeIn ? clamp01((p.maxLife - life) / p.fadeIn) : 1;
      const fadeOut = clamp01(life / (p.fadeOut || p.maxLife * 0.45));
      const alpha = (p.alpha == null ? 1 : p.alpha) * fadeIn * fadeOut;
      const size = lerp(p.size0, p.size1 == null ? p.size0 : p.size1, t);
      this.pos[n * 3] = p.x;
      this.pos[n * 3 + 1] = p.y;
      this.pos[n * 3 + 2] = p.z;
      this.col[n * 3] = p.r;
      this.col[n * 3 + 1] = p.g;
      this.col[n * 3 + 2] = p.b;
      this.siz[n] = Math.max(0.0001, size);
      this.alp[n] = alpha;
      parts[n] = p;
      n++;
    }
    parts.length = n;
    this.geometry.setDrawRange(0, n);
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.aColor.needsUpdate = true;
    this.geometry.attributes.aSize.needsUpdate = true;
    this.geometry.attributes.aAlpha.needsUpdate = true;
  }
}

/* ------------------------------------------------------------ FX engine */
class FX {
  constructor() {
    this.ready = false;
    this.time = 0;
    this.pool = [];
    this.transients = [];
    this.timers = [];
    this.timeScaleValue = 1;
    this.hitStopUntil = 0;
    this.pendingTrems = [];
    this.fov = { base: 75, offset: 0, kick: 0 };
    this.roll = 0;
    this.flash = { value: 0, decay: 1, color: new THREE.Color(1, 1, 1) };
    this.tint = { value: 0, decay: 1, color: new THREE.Color(1, 1, 1) };
    this.aberr = 0;
    this.vignette = 0;
    this.bloomBoost = 0;
    this.hooks = {};
    this.camera = null;
  }

  init({ scene, camera, renderer, hud, groundY = 0 }) {
    if (this.ready) return;
    this.scene = scene;
    this.camera = camera;
    this.renderer = renderer;
    this.groundY = groundY;
    this.fov.base = camera.fov || 75;

    this.tex = {
      dot: makeDotTexture(),
      star: makeStarTexture(),
      ring: makeRingTexture(),
      pillar: makePillarTexture(),
      slash: makeSlashTexture(),
      rune: makeRuneTexture("ring"),
      runeHex: makeRuneTexture("hex"),
      crack: makeCrackTexture(),
      smoke: makeSmokeTexture(),
      flame: [makeFlameTexture(3), makeFlameTexture(11), makeFlameTexture(27)]
    };

    this.sparks = new ParticleField(scene, 5200, this.tex.dot, THREE.AdditiveBlending, 2);
    this.streaks = new ParticleField(scene, 1400, this.tex.star, THREE.AdditiveBlending, 2);
    this.smoke = new ParticleField(scene, 900, this.tex.smoke, THREE.NormalBlending, 1);
    this.fireFields = this.tex.flame.map(
      (tex) => new ParticleField(scene, 700, tex, THREE.AdditiveBlending, 2)
    );
    this.sparks.points.renderOrder = 3;

    this._buildPools();
    this._buildLights();
    this._buildDebris();
    this._buildOverlays(hud || document.getElementById("hud") || document.body);
    this._buildPost();

    this.ready = true;
  }

  setHooks(h) {
    this.hooks = h || {};
  }

  /* --------------------------------------------------------- pools */
  _buildPools() {
    const planeGeo = new THREE.PlaneGeometry(2, 2);
    const sphereGeo = new THREE.SphereGeometry(1, 32, 20);
    const cylGeo = new THREE.CylinderGeometry(1, 1, 1, 20, 1, true);
    this.geo = { plane: planeGeo, sphere: sphereGeo, cylinder: cylGeo };

    // 링(쇼크웨이브) 30개
    for (let i = 0; i < 30; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: this.tex.ring,
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        frame: 2
      });
      const mesh = new THREE.Mesh(planeGeo, mat);
      mesh.visible = false;
      mesh.renderOrder = 2;
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      this.pool.push({ kind: "ring", mesh, mat, life: 0, maxLife: 1 });
    }

    // 룬 서클 8개
    for (let i = 0; i < 8; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: this.tex.rune,
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      const mesh = new THREE.Mesh(planeGeo, mat);
      mesh.visible = false;
      mesh.renderOrder = 2;
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      this.pool.push({ kind: "rune", mesh, mat, life: 0, maxLife: 1 });
    }

    // 참격 18개
    for (let i = 0; i < 18; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: this.tex.slash,
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      const mesh = new THREE.Mesh(planeGeo, mat);
      mesh.visible = false;
      mesh.renderOrder = 3;
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      this.pool.push({ kind: "slash", mesh, mat, life: 0, maxLife: 1 });
    }

    // 빔 10개
    for (let i = 0; i < 10; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: this.tex.pillar,
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.FrontSide
      });
      const mesh = new THREE.Mesh(cylGeo, mat);
      mesh.visible = false;
      mesh.renderOrder = 3;
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      this.pool.push({ kind: "beam", mesh, mat, life: 0, maxLife: 1 });
    }

    // 균열 데칼 6개
    for (let i = 0; i < 6; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: this.tex.crack,
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      const mesh = new THREE.Mesh(planeGeo, mat);
      mesh.visible = false;
      mesh.renderOrder = 2;
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      this.pool.push({ kind: "crack", mesh, mat, life: 0, maxLife: 1 });
    }

    // 프레넬 돔 6개
    this.domeMatProto = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(1, 1, 1) },
        uOpacity: { value: 0 },
        uPow: { value: 2.4 },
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
        uniform float uPow;
        uniform float uTime;
        varying vec3 vN;
        varying vec3 vV;
        varying vec3 vP;
        void main() {
          float fres = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), uPow);
          float bands = 0.72 + 0.28 * sin(vP.y * 22.0 - uTime * 6.0);
          float a = fres * uOpacity * bands;
          gl_FragColor = vec4(uColor * (0.7 + fres * 0.9), a);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide
    });
    for (let i = 0; i < 6; i++) {
      const mat = this.domeMatProto.clone();
      const mesh = new THREE.Mesh(sphereGeo, mat);
      mesh.visible = false;
      mesh.renderOrder = 2;
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      this.pool.push({ kind: "dome", mesh, mat, life: 0, maxLife: 1 });
    }
  }

  _buildLights() {
    this.lights = [];
    for (let i = 0; i < 3; i++) {
      const light = new THREE.PointLight(0xffffff, 0, 26, 2);
      light.position.set(0, -50, 0);
      this.scene.add(light);
      this.lights.push({ light, life: 0, maxLife: 1, peak: 0 });
    }
  }

  _buildDebris() {
    this.debris = [];
    const geos = [
      new THREE.TetrahedronGeometry(0.16, 0),
      new THREE.BoxGeometry(0.2, 0.13, 0.16),
      new THREE.IcosahedronGeometry(0.13, 0)
    ];
    for (let i = 0; i < 64; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: 0x6f675c,
        roughness: 0.92,
        metalness: 0.04,
        transparent: true,
        opacity: 1
      });
      const mesh = new THREE.Mesh(geos[i % geos.length], mat);
      mesh.visible = false;
      mesh.castShadow = false;
      this.scene.add(mesh);
      this.debris.push({ mesh, mat, life: 0, maxLife: 1, vx: 0, vy: 0, vz: 0, spin: 0 });
    }
  }

  _buildOverlays(host) {
    const make = (id, css) => {
      const el = document.createElement("div");
      el.id = id;
      el.style.cssText =
        "position:absolute;inset:0;pointer-events:none;opacity:0;z-index:3;" + css;
      host.insertBefore(el, host.firstChild);
      return el;
    };
    this.overlays = {
      race: make(
        "bfxRace",
        "mix-blend-mode:screen;background:repeating-conic-gradient(from 0deg at 50% 50%, rgba(255,255,255,0.55) 0deg 0.35deg, rgba(255,255,255,0) 0.35deg 2.6deg);" +
          "-webkit-mask-image:radial-gradient(circle at 50% 50%, transparent 26%, rgba(0,0,0,0.65) 62%, #000 100%);" +
          "mask-image:radial-gradient(circle at 50% 50%, transparent 26%, rgba(0,0,0,0.65) 62%, #000 100%);"
      ),
      flash: make("bfxFlash", "mix-blend-mode:screen;"),
      tint: make("bfxTint", "mix-blend-mode:screen;")
    };
    this.flashState = { strength: 0, decay: 3 };
    this.raceState = { strength: 0, decay: 2.4 };
    this.tintState = { strength: 0, decay: 2.2 };
  }

  /* ------------------------------------------------------- postprocess */
  _buildPost() {
    const renderer = this.renderer;
    const size = new THREE.Vector2();
    renderer.getDrawingBufferSize(size);
    const w = Math.max(2, Math.floor(size.x));
    const h = Math.max(2, Math.floor(size.y));
    const opts = {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      type: THREE.UnsignedByteType,
      depthBuffer: true,
      stencilBuffer: false
    };
    let samples = 0;
    try {
      samples = renderer.capabilities.isWebGL2 ? Math.min(4, renderer.capabilities.maxSamples || 0) : 0;
    } catch (e) {
      samples = 0;
    }
    this.rtScene = new THREE.WebGLRenderTarget(w, h, { ...opts, samples });
    this.rtScene.texture.colorSpace = THREE.NoColorSpace;
    const bw = Math.max(2, Math.floor(w / 4));
    const bh = Math.max(2, Math.floor(h / 4));
    this.rtA = new THREE.WebGLRenderTarget(bw, bh, { ...opts, depthBuffer: false });
    this.rtB = new THREE.WebGLRenderTarget(bw, bh, { ...opts, depthBuffer: false });
    this.rtA.texture.colorSpace = THREE.NoColorSpace;
    this.rtB.texture.colorSpace = THREE.NoColorSpace;
    this.rtSize = { w, h };

    this.quadScene = new THREE.Scene();
    this.quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null);
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);

    this.brightMat = new THREE.ShaderMaterial({
      uniforms: {
        tScene: { value: null },
        uThreshold: { value: 0.68 },
        uKnee: { value: 0.45 }
      },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: `
        uniform sampler2D tScene;
        uniform float uThreshold;
        uniform float uKnee;
        varying vec2 vUv;
        void main() {
          vec3 c = texture2D(tScene, vUv).rgb;
          float l = max(c.r, max(c.g, c.b));
          float w = clamp((l - uThreshold) / max(0.0001, uKnee), 0.0, 1.0);
          w = w * w * (3.0 - 2.0 * w);
          gl_FragColor = vec4(c * w, 1.0);
        }
      `,
      depthTest: false,
      depthWrite: false
    });

    this.blurMat = new THREE.ShaderMaterial({
      uniforms: {
        tInput: { value: null },
        uDir: { value: new THREE.Vector2(1 / bw, 0) }
      },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: `
        uniform sampler2D tInput;
        uniform vec2 uDir;
        varying vec2 vUv;
        void main() {
          vec3 sum = texture2D(tInput, vUv).rgb * 0.227027;
          sum += texture2D(tInput, vUv + uDir * 1.3846).rgb * 0.316216;
          sum += texture2D(tInput, vUv - uDir * 1.3846).rgb * 0.316216;
          sum += texture2D(tInput, vUv + uDir * 3.2308).rgb * 0.070270;
          sum += texture2D(tInput, vUv - uDir * 3.2308).rgb * 0.070270;
          gl_FragColor = vec4(sum, 1.0);
        }
      `,
      depthTest: false,
      depthWrite: false
    });

    this.compositeMat = new THREE.ShaderMaterial({
      uniforms: {
        tScene: { value: null },
        tBloom: { value: null },
        uBloom: { value: 0.9 },
        uAberr: { value: 0.0 },
        uVignette: { value: 0.32 },
        uFlash: { value: 0.0 },
        uFlashColor: { value: new THREE.Color(1, 1, 1) },
        uTint: { value: new THREE.Color(1, 1, 1) },
        uTintMix: { value: 0.0 },
        uTime: { value: 0 }
      },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: `
        uniform sampler2D tScene;
        uniform sampler2D tBloom;
        uniform float uBloom;
        uniform float uAberr;
        uniform float uVignette;
        uniform float uFlash;
        uniform vec3 uFlashColor;
        uniform vec3 uTint;
        uniform float uTintMix;
        uniform float uTime;
        varying vec2 vUv;

        vec3 toSRGB(vec3 c) {
          vec3 lo = c * 12.92;
          vec3 hi = 1.055 * pow(max(c, vec3(0.0)), vec3(0.4166667)) - 0.055;
          return mix(lo, hi, step(vec3(0.0031308), c));
        }

        void main() {
          vec2 d = vUv - 0.5;
          float r2 = dot(d, d);
          vec2 off = d * uAberr * r2;

          vec3 c;
          c.r = texture2D(tScene, vUv + off).r;
          c.g = texture2D(tScene, vUv).g;
          c.b = texture2D(tScene, vUv - off).b;

          vec3 bloom = texture2D(tBloom, vUv).rgb;
          // 시네마틱 아나모픽 가로 빛번짐 (네온/가로등)
          vec3 anamorphic = (
            texture2D(tBloom, vUv + vec2(0.012, 0.0)).rgb +
            texture2D(tBloom, vUv - vec2(0.012, 0.0)).rgb +
            texture2D(tBloom, vUv + vec2(0.028, 0.0)).rgb * 0.5 +
            texture2D(tBloom, vUv - vec2(0.028, 0.0)).rgb * 0.5
          ) * 0.16;
          c += bloom * uBloom + anamorphic * (0.45 + uBloom * 0.35);

          c *= mix(vec3(1.0), uTint, uTintMix);

          // 시네마틱 필름릭 톤 커브 & 컬러 그레이딩 (쿨한 밤거리 그림자 + 선명한 네온 하이라이트)
          float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
          vec3 shadowTint = vec3(0.92, 0.96, 1.06);
          vec3 highTint = vec3(1.04, 1.01, 0.98);
          c *= mix(shadowTint, highTint, smoothstep(0.05, 0.85, luma));
          // ACES-like 필름릭 S-커브 대비
          c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14);

          // 비네트
          float vig = smoothstep(0.98, 0.26, length(d));
          c *= mix(1.0, vig, uVignette);

          // 플래시
          c += uFlashColor * uFlash * (1.0 - r2 * 1.1);

          gl_FragColor = vec4(toSRGB(clamp(c, 0.0, 1.0)), 1.0);
        }
      `,
      depthTest: false,
      depthWrite: false
    });
    this.postEnabled = true;
  }

  _resizePost() {
    const size = new THREE.Vector2();
    this.renderer.getDrawingBufferSize(size);
    const w = Math.max(2, Math.floor(size.x));
    const h = Math.max(2, Math.floor(size.y));
    if (this.rtSize && this.rtSize.w === w && this.rtSize.h === h) return;
    this.rtScene.setSize(w, h);
    const bw = Math.max(2, Math.floor(w / 4));
    const bh = Math.max(2, Math.floor(h / 4));
    this.rtA.setSize(bw, bh);
    this.rtB.setSize(bw, bh);
    this.blurMat.uniforms.uDir.value.set(1 / bw, 0);
    this.rtSize = { w, h };
  }

  render(camera) {
    if (!this.ready) {
      if (camera) this.renderer.render(this.scene, camera);
      return;
    }
    if (!this.postEnabled) {
      this.renderer.render(this.scene, camera);
      return;
    }
    this._resizePost();
    const renderer = this.renderer;

    renderer.setRenderTarget(this.rtScene);
    renderer.render(this.scene, camera);

    // bright pass
    this.brightMat.uniforms.tScene.value = this.rtScene.texture;
    this.quad.material = this.brightMat;
    renderer.setRenderTarget(this.rtA);
    renderer.render(this.quadScene, this.quadCamera);

    // blur (H, V) × 2 — 넓게 번지는 글로우
    const bw = this.rtSize.w / 4;
    const bh = this.rtSize.h / 4;
    this.quad.material = this.blurMat;
    for (let pass = 0; pass < 2; pass++) {
      const spread = pass === 0 ? 1.0 : 2.1;
      this.blurMat.uniforms.tInput.value = this.rtA.texture;
      this.blurMat.uniforms.uDir.value.set(spread / bw, 0);
      renderer.setRenderTarget(this.rtB);
      renderer.render(this.quadScene, this.quadCamera);

      this.blurMat.uniforms.tInput.value = this.rtB.texture;
      this.blurMat.uniforms.uDir.value.set(0, spread / bh);
      renderer.setRenderTarget(this.rtA);
      renderer.render(this.quadScene, this.quadCamera);
    }

    renderer.setRenderTarget(null);
    this.compositeMat.uniforms.tScene.value = this.rtScene.texture;
    this.compositeMat.uniforms.tBloom.value = this.rtA.texture;
    this.compositeMat.uniforms.uBloom.value = 1.02 + this.bloomBoost;
    this.compositeMat.uniforms.uAberr.value = this.aberr;
    this.compositeMat.uniforms.uVignette.value = 0.34 + this.vignette;
    this.compositeMat.uniforms.uFlash.value = this.flash.value;
    this.compositeMat.uniforms.uFlashColor.value.copy(this.flash.color);
    this.compositeMat.uniforms.uTint.value.copy(this.tint.color);
    this.compositeMat.uniforms.uTintMix.value = this.tint.value;
    this.compositeMat.uniforms.uTime.value = this.time;
    this.quad.material = this.compositeMat;
    renderer.render(this.quadScene, this.quadCamera);
  }

  /* ---------------------------------------------------- basic helpers */
  colorOf(c) {
    return c instanceof THREE.Color ? c : new THREE.Color(c);
  }

  _spawnParticle(field, p) {
    field.spawn(p);
  }

  /* 방사형 파티클 폭발 */
  burst(o) {
    if (!this.ready) return;
    const pos = o.position;
    const dir = o.direction ? _v1.copy(o.direction).normalize() : null;
    const spread = o.spread == null ? 1 : o.spread;
    const color = this.colorOf(o.color == null ? 0xffffff : o.color);
    const count = Math.max(1, Math.floor(o.count == null ? 30 : o.count));
    const field = o.smoke ? this.smoke : this.sparks;
    for (let i = 0; i < count; i++) {
      let vx, vy, vz;
      if (dir) {
        const cos = Math.cos(spread);
        const theta = rand(0, TAU);
        const z = rand(cos, 1);
        const r = Math.sqrt(Math.max(0, 1 - z * z));
        // dir 기준 원뿔
        _v2.set(Math.cos(theta) * r, Math.sin(theta) * r, z);
        _v3.copy(dir);
        const up = Math.abs(_v3.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : UP;
        const right = new THREE.Vector3().crossVectors(_v3, up).normalize();
        const realUp = new THREE.Vector3().crossVectors(right, _v3).normalize();
        vx = right.x * _v2.x + realUp.x * _v2.y + _v3.x * _v2.z;
        vy = right.y * _v2.x + realUp.y * _v2.y + _v3.y * _v2.z;
        vz = right.z * _v2.x + realUp.z * _v2.y + _v3.z * _v2.z;
      } else {
        const z = rand(-1, 1);
        const theta = rand(0, TAU);
        const r = Math.sqrt(Math.max(0, 1 - z * z));
        vx = Math.cos(theta) * r;
        vy = z;
        vz = Math.sin(theta) * r;
        if (o.flat) vy *= 0.18;
      }
      const speed = rand(o.speedMin == null ? (o.speed || 8) * 0.35 : o.speedMin, o.speed || 12);
      const jitter = o.jitter == null ? 0 : o.jitter;
      const bright = rand(0.75, 1.35);
      field.spawn({
        x: pos.x + rand(-jitter, jitter),
        y: pos.y + rand(-jitter, jitter),
        z: pos.z + rand(-jitter, jitter),
        vx: vx * speed,
        vy: vy * speed + (o.lift || 0),
        vz: vz * speed,
        r: color.r * bright,
        g: color.g * bright,
        b: color.b * bright,
        size0: o.size == null ? 0.22 : o.size * rand(0.7, 1.4),
        size1: (o.size == null ? 0.22 : o.size) * (o.shrink == null ? 0.35 : o.shrink),
        life: rand((o.life || 0.7) * 0.6, o.life || 0.7),
        maxLife: o.life || 0.7,
        gravity: o.gravity || 0,
        drag: o.drag == null ? 2.2 : o.drag,
        alpha: o.alpha == null ? 1 : o.alpha,
        fadeIn: o.fadeIn || 0.02,
        fadeOut: o.fadeOut,
        floor: o.floor,
        homing: o.homing,
        hx: pos.x,
        hy: pos.y,
        hz: pos.z
      });
    }
  }

  /* 중심으로 빨려드는 파티클 */
  converge(o) {
    if (!this.ready) return;
    const pos = o.position;
    const color = this.colorOf(o.color == null ? 0xffffff : o.color);
    const radius = o.radius == null ? 3 : o.radius;
    const count = Math.max(1, Math.floor(o.count == null ? 40 : o.count));
    const life = o.life == null ? 0.5 : o.life;
    for (let i = 0; i < count; i++) {
      const theta = rand(0, TAU);
      const phi = Math.acos(rand(-1, 1));
      const rr = radius * rand(0.7, 1.2);
      const x = pos.x + Math.sin(phi) * Math.cos(theta) * rr;
      const y = pos.y + Math.cos(phi) * rr * (o.flat ? 0.25 : 1);
      const z = pos.z + Math.sin(phi) * Math.sin(theta) * rr;
      const bright = rand(0.8, 1.4);
      this.sparks.spawn({
        x,
        y,
        z,
        vx: (pos.x - x) / life,
        vy: (pos.y - y) / life,
        vz: (pos.z - z) / life,
        r: color.r * bright,
        g: color.g * bright,
        b: color.b * bright,
        size0: (o.size || 0.2) * rand(0.6, 1.3),
        size1: (o.size || 0.2) * 0.2,
        life: life * rand(0.85, 1.1),
        maxLife: life * 1.1,
        gravity: 0,
        drag: 0,
        alpha: 1,
        fadeIn: life * 0.7,
        fadeOut: 0.06
      });
    }
  }

  /* 쇼크웨이브 링 */
  ring(o) {
    if (!this.ready) return;
    const item = this.pool.find((p) => p.kind === "ring" && p.life <= 0);
    if (!item) return;
    const pos = o.position;
    const mat = item.mat;
    mat.color.copy(this.colorOf(o.color == null ? 0xffffff : o.color));
    mat.opacity = 0;
    const mesh = item.mesh;
    mesh.visible = true;
    mesh.position.copy(pos);
    if (o.tilt === "ground" || o.ground) {
      mesh.rotation.set(-Math.PI / 2, 0, rand(0, TAU));
    } else if (o.tilt === "camera" || o.billboard === "camera") {
      mesh.quaternion.copy(this.camera.quaternion);
      mesh.rotateZ(rand(0, TAU));
    } else {
      mesh.rotation.copy(o.rotation || new THREE.Euler(0, 0, 0));
      if (o.lookAt) mesh.lookAt(o.lookAt);
    }
    item.life = o.life == null ? 0.55 : o.life;
    item.maxLife = item.life;
    item.radius0 = o.radius0 == null ? 0.6 : o.radius0;
    item.radius1 = o.radius1 == null ? 6 : o.radius1;
    item.opacity = o.opacity == null ? 1 : o.opacity;
    item.spin = o.spin || 0;
    item.thickness = o.thickness || 1;
    item.ease = o.ease || 2.2;
    item.follow = o.follow || null;
    item.delay = o.delay || 0;
    mesh.scale.setScalar(item.radius0);
    if (item.thickness !== 1) mesh.scale.y *= item.thickness;
    mat.opacity = 0;
  }

  rune(o) {
    if (!this.ready) return;
    const item = this.pool.find((p) => p.kind === "rune" && p.life <= 0);
    if (!item) return;
    const pos = o.position;
    item.mat.map = o.hex ? this.tex.runeHex : this.tex.rune;
    item.mat.color.copy(this.colorOf(o.color == null ? 0xffffff : o.color));
    item.mat.opacity = 0;
    item.mesh.visible = true;
    item.mesh.position.copy(pos);
    item.mesh.rotation.set(-Math.PI / 2, 0, o.rotation || 0);
    item.life = o.life == null ? 2 : o.life;
    item.maxLife = item.life;
    item.radius0 = o.radius0 == null ? 0.2 : o.radius0;
    item.radius1 = o.radius1 == null ? 10 : o.radius1;
    item.opacity = o.opacity == null ? 0.9 : o.opacity;
    item.spin = o.spin == null ? 0.5 : o.spin;
    item.pulse = o.pulse == null ? 0.25 : o.pulse;
    item.mesh.scale.setScalar(item.radius0);
  }

  slash(o) {
    if (!this.ready) return;
    const item = this.pool.find((p) => p.kind === "slash" && p.life <= 0);
    if (!item) return;
    const mat = item.mat;
    mat.color.copy(this.colorOf(o.color == null ? 0xffffff : o.color));
    mat.opacity = 0;
    const mesh = item.mesh;
    mesh.visible = true;
    mesh.position.copy(o.position);
    if (o.quaternion) {
      mesh.quaternion.copy(o.quaternion);
    } else if (o.forward) {
      mesh.lookAt(_v1.copy(o.position).add(o.forward));
    } else {
      mesh.quaternion.copy(this.camera.quaternion);
    }
    if (o.roll != null) mesh.rotateZ(o.roll);
    item.life = o.life == null ? 0.28 : o.life;
    item.maxLife = item.life;
    item.radius0 = o.radius0 == null ? (o.radius || 3) * 0.7 : o.radius0;
    item.radius1 = o.radius1 == null ? (o.radius || 3) * 1.15 : o.radius1;
    item.opacity = o.opacity == null ? 1 : o.opacity;
    item.spin = o.spin || 0;
    item.thickness = o.thickness || 1;
    item.follow = o.follow || null;
    mesh.scale.set(item.radius0, item.radius0 * item.thickness, 1);
  }

  beam(o) {
    if (!this.ready) return;
    const item = this.pool.find((p) => p.kind === "beam" && p.life <= 0);
    if (!item) return;
    const from = o.from;
    const to = o.to;
    const dir = _v1.copy(to).sub(from);
    const len = Math.max(0.01, dir.length());
    dir.normalize();
    const mesh = item.mesh;
    mesh.visible = true;
    mesh.position.copy(from).addScaledVector(dir, len * 0.5);
    mesh.quaternion.setFromUnitVectors(UP, dir);
    mesh.scale.set(o.width == null ? 0.6 : o.width, len, o.width == null ? 0.6 : o.width);
    mesh.rotateY(rand(0, TAU));
    item.baseX = o.width == null ? 0.6 : o.width;
    item.mat.color.copy(this.colorOf(o.color == null ? 0xffffff : o.color));
    item.mat.opacity = 0;
    item.life = o.life == null ? 0.3 : o.life;
    item.maxLife = item.life;
    item.opacity = o.opacity == null ? 1 : o.opacity;
    item.width0 = o.width0 == null ? 1 : o.width0;
    item.follow = o.follow || null;
  }

  crack(o) {
    if (!this.ready) return;
    const item = this.pool.find((p) => p.kind === "crack" && p.life <= 0);
    if (!item) return;
    const mesh = item.mesh;
    mesh.visible = true;
    mesh.position.copy(o.position);
    mesh.rotation.set(-Math.PI / 2, 0, rand(0, TAU));
    item.mat.color.copy(this.colorOf(o.color == null ? 0xffffff : o.color));
    item.mat.opacity = 0;
    item.life = o.life == null ? 1.1 : o.life;
    item.maxLife = item.life;
    item.opacity = o.opacity == null ? 0.9 : o.opacity;
    item.radius0 = o.radius == null ? 3 : o.radius;
    item.radius1 = (o.radius == null ? 3 : o.radius) * 1.12;
    mesh.scale.setScalar(item.radius0);
  }

  dome(o) {
    if (!this.ready) return;
    const item = this.pool.find((p) => p.kind === "dome" && p.life <= 0);
    if (!item) return;
    const mesh = item.mesh;
    mesh.visible = true;
    mesh.position.copy(o.position);
    mesh.scale.setScalar(o.radius == null ? 4 : o.radius);
    item.mat.uniforms.uColor.value.copy(this.colorOf(o.color == null ? 0xffffff : o.color));
    item.mat.uniforms.uOpacity.value = 0;
    item.mat.uniforms.uPow.value = o.pow == null ? 2.4 : o.pow;
    item.life = o.life == null ? 0.6 : o.life;
    item.maxLife = item.life;
    item.opacity = o.opacity == null ? 0.85 : o.opacity;
    item.radius0 = o.radius == null ? 4 : o.radius;
    item.radius1 = o.radius1 == null ? item.radius0 * 1.35 : o.radius1;
    item.follow = o.follow || null;
  }

  /* 번개 줄기 */
  bolt(o) {
    if (!this.ready) return;
    const from = o.from;
    const to = o.to;
    const color = this.colorOf(o.color == null ? 0xffffff : o.color);
    const segments = o.segments == null ? 9 : o.segments;
    const amp = o.amp == null ? 1.1 : o.amp;

    const points = [];
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const p = new THREE.Vector3().lerpVectors(from, to, t);
      if (i !== 0 && i !== segments) {
        const taper = Math.sin(Math.PI * t);
        p.x += rand(-amp, amp) * taper;
        p.y += rand(-amp, amp) * taper * 0.6;
        p.z += rand(-amp, amp) * taper;
      }
      points.push(p);
    }
    const curve = new THREE.CatmullRomCurve3(points);
    const geo = new THREE.TubeGeometry(curve, Math.max(8, segments * 3), o.radius == null ? 0.055 : o.radius, 6, false);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 3;
    this.scene.add(mesh);
    this.transients.push({
      mesh,
      geo,
      mat,
      life: o.life == null ? 0.22 : o.life,
      maxLife: o.life == null ? 0.22 : o.life,
      opacity: o.opacity == null ? 1 : o.opacity,
      fadeIn: 0.01
    });

    // 보조 가지
    const branches = o.branches == null ? 2 : o.branches;
    for (let b = 0; b < branches; b++) {
      const t0 = rand(0.2, 0.8);
      const start = curve.getPoint(t0);
      const end = start.clone().add(new THREE.Vector3(rand(-2.4, 2.4), rand(-2, 1.2), rand(-2.4, 2.4)).multiplyScalar(o.branchScale || 1));
      this.bolt({
        from: start,
        to: end,
        color,
        life: (o.life == null ? 0.22 : o.life) * 0.8,
        segments: 5,
        amp: amp * 0.6,
        radius: (o.radius == null ? 0.055 : o.radius) * 0.6,
        branches: 0,
        opacity: 0.7
      });
    }
  }

  /* 빛기둥 */
  pillar(o) {
    if (!this.ready) return;
    const item = this.pool.find((p) => p.kind === "beam" && p.life <= 0);
    if (!item) return;
    const mesh = item.mesh;
    const height = o.height == null ? 14 : o.height;
    const radius = o.radius == null ? 1.4 : o.radius;
    mesh.visible = true;
    mesh.position.set(o.position.x, o.position.y + height * 0.5, o.position.z);
    mesh.quaternion.setFromUnitVectors(UP, UP);
    mesh.rotation.set(0, rand(0, TAU), 0);
    mesh.scale.set(radius, height, radius);
    item.baseX = radius;
    item.mat.color.copy(this.colorOf(o.color == null ? 0xffffff : o.color));
    item.mat.opacity = 0;
    item.life = o.life == null ? 0.5 : o.life;
    item.maxLife = item.life;
    item.opacity = o.opacity == null ? 1 : o.opacity;
    item.width0 = 1;
    item.expand = o.expand == null ? 1.25 : o.expand;
  }

  /* ------------------------------------------------------- realistic */
  /* 화염 폭발: 불티(flame sprite) + 잔불(ember) + 연기 + 조명 반짝임 */
  fireBurst(position, opts = {}) {
    if (!this.ready) return;
    const power = opts.power == null ? 1 : opts.power;
    const color = this.colorOf(opts.color == null ? 0xff7a18 : opts.color);
    const count = Math.round((opts.count == null ? 46 : opts.count) * power);
    const pos = position.clone();
    for (let i = 0; i < count; i++) {
      const field = this.fireFields[i % this.fireFields.length];
      const theta = rand(0, TAU);
      const spread = rand(0.25, 1) * (opts.spread == null ? 2.2 : opts.spread);
      const bright = rand(0.75, 1.3);
      field.spawn({
        x: pos.x + rand(-0.4, 0.4) * power,
        y: pos.y + rand(0, 0.5) * power,
        z: pos.z + rand(-0.4, 0.4) * power,
        vx: Math.cos(theta) * spread,
        vy: rand(2.2, 6.5) * power * (opts.lift == null ? 1 : opts.lift),
        vz: Math.sin(theta) * spread,
        r: color.r * bright * 1.15,
        g: color.g * bright,
        b: color.b * bright * 0.8,
        size0: rand(0.30, 0.62) * power,
        size1: rand(0.68, 1.25) * power,
        life: rand(0.5, 1.1) * (opts.life == null ? 1 : opts.life),
        maxLife: 1.1,
        gravity: -1.2,
        drag: 1.1,
        alpha: 0.9,
        fadeIn: 0.05,
        fadeOut: 0.5
      });
    }
    // 잔불
    this.burst({
      position: pos,
      color: 0xffb347,
      count: Math.round(38 * power),
      speed: 9 * power,
      size: 0.13,
      life: 0.9,
      gravity: 5,
      drag: 0.8,
      lift: 3.5
    });
    // 연기
    this.smokePlume(pos, { count: Math.round(14 * power), power });
    this.light({ position: pos, color: 0xff8a30, intensity: 16 * power, life: 0.48, distance: 34 });
    // 가세한 조명 반짝임
    for (let i = 0; i < 3; i++) {
      this.after(rand(0.02, 0.18), () =>
        this.light({
          position: pos.clone().add(new THREE.Vector3(rand(-1, 1), rand(0, 1.5), rand(-1, 1))),
          color: 0xffa040,
          intensity: (6 + rand(0, 8)) * power,
          life: 0.16,
          distance: 26
        })
      );
    }
  }

  smokePlume(position, opts = {}) {
    if (!this.ready) return;
    const power = opts.power == null ? 1 : opts.power;
    const count = Math.round(opts.count == null ? 10 : opts.count);
    const color = this.colorOf(opts.color == null ? 0x1a1a1e : opts.color);
    for (let i = 0; i < count; i++) {
      this.smoke.spawn({
        x: position.x + rand(-0.5, 0.5) * power,
        y: position.y + rand(0, 0.4),
        z: position.z + rand(-0.5, 0.5) * power,
        vx: rand(-0.7, 0.7),
        vy: rand(0.8, 2.4) * power,
        vz: rand(-0.7, 0.7),
        r: color.r,
        g: color.g,
        b: color.b,
        size0: rand(0.8, 1.4) * power,
        size1: rand(2.0, 3.4) * power,
        life: rand(1.2, 2.2),
        maxLife: 2.2,
        gravity: -0.5,
        drag: 0.7,
        alpha: 0.42,
        fadeIn: 0.3,
        fadeOut: 0.9
      });
    }
  }

  /* 파편 비산 */
  debrisBurst(position, opts = {}) {
    if (!this.ready) return;
    const power = opts.power == null ? 1 : opts.power;
    const count = Math.round(opts.count == null ? 12 : opts.count);
    const color = this.colorOf(opts.color == null ? 0x6f675c : opts.color);
    let spawned = 0;
    for (const item of this.debris) {
      if (spawned >= count) break;
      if (item.life > 0) continue;
      item.life = rand(0.8, 1.6);
      item.maxLife = item.life;
      item.mesh.visible = true;
      item.mesh.position.copy(position).add(new THREE.Vector3(rand(-0.3, 0.3), rand(0.1, 0.7), rand(-0.3, 0.3)));
      const theta = rand(0, TAU);
      const speed = rand(2.5, 8) * power;
      item.vx = Math.cos(theta) * speed;
      item.vz = Math.sin(theta) * speed;
      item.vy = rand(2, 7) * power;
      item.spin = rand(-8, 8);
      item.mesh.rotation.set(rand(0, TAU), rand(0, TAU), rand(0, TAU));
      item.mesh.scale.setScalar(rand(0.5, 1.3));
      item.mat.color.copy(color);
      item.mat.opacity = 1;
      spawned++;
    }
  }

  light(o) {
    if (!this.ready) return;
    let best = null;
    for (const l of this.lights) {
      if (!best || l.life < best.life) best = l;
    }
    if (!best) return;
    best.light.position.copy(o.position);
    best.light.color.copy(this.colorOf(o.color == null ? 0xffffff : o.color));
    best.light.distance = o.distance == null ? 26 : o.distance;
    best.peak = o.intensity == null ? 6 : o.intensity;
    best.light.intensity = best.peak;
    best.life = o.life == null ? 0.3 : o.life;
    best.maxLife = best.life;
  }

  /* ------------------------------------------------------ camera & UI */
  shake(strength, duration) {
    if (this.hooks.screenShake) this.hooks.screenShake(strength, duration);
  }

  fovPunch(amount) {
    this.fov.offset += amount;
  }

  hitStop(scale = 0.25, duration = 0.09) {
    const now = performance.now();
    this.timeScaleValue = Math.min(this.timeScaleValue, scale);
    this.hitStopUntil = Math.max(this.hitStopUntil, now + duration * 1000);
  }

  timeScale() {
    return this.timeScaleValue;
  }

  screenFlash(color, strength = 0.5, decay = 3.2) {
    this.flash.color.copy(this.colorOf(color == null ? 0xffffff : color));
    this.flash.value = Math.max(this.flash.value, strength);
    this.flash.decay = decay;
  }

  race(strength = 0.5, decay = 2.6) {
    this.raceState.strength = Math.max(this.raceState.strength, strength);
    this.raceState.decay = decay;
  }

  tintScreen(color, strength = 0.25, decay = 1.4) {
    this.tint.color.copy(this.colorOf(color == null ? 0xffffff : color));
    this.tint.value = Math.max(this.tint.value, strength);
    this.tint.decay = decay;
  }

  aberration(amount) {
    this.aberr = Math.max(this.aberr, amount);
  }

  vignettePulse(amount) {
    this.vignette = Math.max(this.vignette, amount);
  }

  /* ------------------------------------------------------- composites */
  castAura(color, opts = {}) {
    if (!this.ready) return;
    const feet = this.playerFeet();
    const c = this.colorOf(color);
    const radius = opts.radius == null ? 3.2 : opts.radius;
    const rings = opts.rings == null ? 2 : opts.rings;
    for (let i = 0; i < rings; i++) {
      this.ring({
        position: feet,
        color: c,
        radius0: radius * (0.25 + i * 0.1),
        radius1: radius * (1.1 + i * 0.5),
        life: 0.42 + i * 0.1,
        opacity: 0.9 - i * 0.16,
        ground: true
      });
    }
    this.burst({
      position: feet.clone().setY(feet.y + 0.4),
      color: c,
      count: opts.particles == null ? 26 : opts.particles,
      speed: 5.5,
      size: 0.28,
      life: 0.6,
      lift: 2.2,
      gravity: 1.2,
      flat: true,
      floor: 0.02,
      drag: 1.4
    });
    this.light({ position: feet.clone().setY(1.6), color: c, intensity: 5.5, life: 0.24, distance: 18 });
    this.fovPunch(opts.fov == null ? 2.6 : opts.fov);
    this.aberration(0.0018);
  }

  impact(point, opts = {}) {
    if (!this.ready) return;
    const c = this.colorOf(opts.color == null ? 0xffffff : opts.color);
    const power = opts.power == null ? 1 : opts.power;
    this.burst({
      position: point,
      color: c,
      count: Math.round(20 * power),
      speed: 11 * power,
      size: 0.3,
      life: 0.42,
      jitter: 0.25,
      gravity: 8,
      drag: 3
    });
    this.burst({
      position: point,
      color: new THREE.Color(1, 1, 1),
      count: Math.round(8 * power),
      speed: 17 * power,
      size: 0.16,
      life: 0.24,
      drag: 5
    });
    this.ring({
      position: point,
      color: c,
      radius0: 0.3,
      radius1: 2.6 * power,
      life: 0.32,
      opacity: 0.95,
      tilt: "camera"
    });
    this.light({ position: point, color: c, intensity: 9 * power, life: 0.18, distance: 22 });
    this.debrisBurst(point, { power: 0.55 * power, count: Math.round(4 * power), color: 0x5e564c });
    if (power > 1) this.smokePlume(point, { power: 0.7 * power, count: Math.round(4 * power) });
    this.shake(0.1 * power, 0.12);
    this.screenFlash(c, 0.1 * power, 6);
  }

  /* 블랙 플래시 전용 연출 */
  blackFlash(point) {
    if (!this.ready) return;
    const p = point ? point.clone() : this.aimPoint();
    // 검은 섬광 → 흰 섬광
    this.screenFlash(0x080808, 0.62, 11);
    window.setTimeout(() => this.screenFlash(0xffffff, 0.5, 9), 45);
    this.hitStop(0.16, 0.11);
    this.fovPunch(9);
    this.shake(0.4, 0.34);
    this.aberration(0.012);
    this.race(0.35, 3.2);
    this.bloomBoost = 0.7;
    // 핵심 타격
    this.light({ position: p, color: 0xff2a2a, intensity: 26, life: 0.34, distance: 40 });
    this.burst({ position: p, color: 0xff2d2d, count: 90, speed: 24, size: 0.34, life: 0.55, jitter: 0.3, gravity: 6, drag: 2.4 });
    this.burst({ position: p, color: 0x111111, count: 40, speed: 15, size: 0.5, life: 0.7, jitter: 0.4, drag: 2, alpha: 0.8 });
    this.streaks.spawn({ ...this._streakData(p, 0xffffff, 26, 26, 0.5, 0.9) });
    this.ring({ position: p, color: 0xff2222, radius0: 0.4, radius1: 11, life: 0.5, opacity: 1, tilt: "camera" });
    this.ring({ position: p, color: 0xffffff, radius0: 0.2, radius1: 6.5, life: 0.38, opacity: 0.9, tilt: "camera" });
    this.ring({ position: this.playerFeet(), color: 0xff3030, radius0: 1, radius1: 9, life: 0.55, opacity: 0.75, ground: true });
    this.bolt({ from: this.eye().add(this.forward().multiplyScalar(0.6)), to: p, color: 0xff1a1a, life: 0.22, segments: 12, amp: 0.5, radius: 0.09, branches: 3 });
    this.bolt({ from: p.clone().add(new THREE.Vector3(0, 14, 0)), to: p, color: 0xffffff, life: 0.18, segments: 9, amp: 1.2, radius: 0.07, branches: 2 });
    this.crack({ position: this.playerFeet().clone().setY(0.03), color: 0xff4a4a, radius: 4.2, life: 1.4 });
    this.debrisBurst(p, { power: 1.2, count: 14, color: 0x4a4040 });
    this.smokePlume(p, { power: 0.9, count: 8, color: 0x241a1a });
    this.tintScreen(0xff2222, 0.22, 1.6);
    window.setTimeout(() => { this.bloomBoost = 0; }, 220);
  }

  _streakData(pos, color, count, speed, size, life) {
    // streaks 필드용 단일 입자 데이터(여러 개 만들 때 재사용)
    const c = this.colorOf(color);
    const z = rand(-1, 1);
    const theta = rand(0, TAU);
    const r = Math.sqrt(Math.max(0, 1 - z * z));
    return {
      x: pos.x,
      y: pos.y,
      z: pos.z,
      vx: Math.cos(theta) * r * speed,
      vy: z * speed,
      vz: Math.sin(theta) * r * speed,
      r: c.r * 1.2,
      g: c.g * 1.2,
      b: c.b * 1.2,
      size0: size,
      size1: size * 1.5,
      life,
      maxLife: life,
      drag: 2.6,
      alpha: 0.85,
      fadeIn: 0.01,
      fadeOut: 0.2
    };
  }

  streaksBurst(pos, color, count = 30, speed = 26, size = 0.5, life = 0.5) {
    for (let i = 0; i < count; i++) {
      this.streaks.spawn(this._streakData(pos, color, 1, speed * rand(0.6, 1.4), size, life * rand(0.7, 1.2)));
    }
  }

  /* --------------------------------------------------------- positions */
  eye() {
    return this.camera ? this.camera.position.clone() : new THREE.Vector3();
  }

  forward() {
    if (this.hooks.getForward) return this.hooks.getForward().clone().normalize();
    return new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
  }

  right() {
    if (this.hooks.getRight) return this.hooks.getRight().clone().normalize();
    const f = this.forward();
    return new THREE.Vector3(-f.z, 0, f.x).normalize();
  }

  playerFeet() {
    const p = this.eye();
    p.y = 0.02;
    return p;
  }

  aimPoint(dist = 9) {
    const enemy = this.hooks.getEnemyPoint ? this.hooks.getEnemyPoint() : null;
    if (enemy) return enemy.clone();
    return this.eye().add(this.forward().multiplyScalar(dist));
  }

  /* ------------------------------------------------------------- cast */
  cast(characterId, index) {
    if (!this.ready) return;
    const table = SKILL_VFX[characterId] || SKILL_VFX.itadori;
    const fn = table[index];
    const ctx = {
      fx: this,
      feet: this.playerFeet(),
      eye: this.eye(),
      forward: this.forward(),
      right: this.right(),
      accent: ACCENTS[characterId] || ACCENTS.itadori,
      aim: this.aimPoint()
    };
    try {
      if (fn) fn(ctx);
      else this.castAura(ctx.accent);
    } catch (error) {
      // 연출 실패가 게임을 멈추지 않게 한다.
      if (window.console && console.warn) console.warn("[BFX] skill vfx error", error);
    }
    this.bloomBoost = Math.max(this.bloomBoost, 0.25);
    window.setTimeout(() => { this.bloomBoost = 0; }, 260);
  }

  /* ------------------------------------------------------------- loop */
  update(delta) {
    if (!this.ready) return;
    const now = performance.now();
    const rawDelta = this._lastNow ? Math.min(0.05, (now - this._lastNow) / 1000) : delta;
    this._lastNow = now;
    this.time += delta;

    // 히트스톱
    if (now >= this.hitStopUntil) {
      this.timeScaleValue = Math.min(1, this.timeScaleValue + rawDelta * 5);
      if (this.timeScaleValue > 0.98) this.timeScaleValue = 1;
    } else {
      this.timeScaleValue = Math.min(this.timeScaleValue, 0.45);
    }

    // 파티클
    this.sparks.update(delta);
    this.streaks.update(delta);
    this.smoke.update(delta);
    for (const field of this.fireFields) field.update(delta);

    // 파편
    for (const item of this.debris) {
      if (item.life <= 0) {
        if (item.mesh.visible) item.mesh.visible = false;
        continue;
      }
      item.life -= delta;
      item.vy -= 16 * delta;
      item.mesh.position.x += item.vx * delta;
      item.mesh.position.y += item.vy * delta;
      item.mesh.position.z += item.vz * delta;
      if (item.mesh.position.y < 0.08) {
        item.mesh.position.y = 0.08;
        item.vy = Math.abs(item.vy) * 0.32;
        item.vx *= 0.66;
        item.vz *= 0.66;
      }
      item.mesh.rotation.x += item.spin * delta * 0.6;
      item.mesh.rotation.y += item.spin * delta;
      const t = 1 - item.life / item.maxLife;
      item.mat.opacity = t > 0.6 ? Math.max(0, 1 - (t - 0.6) / 0.4) : 1;
      if (item.life <= 0) item.mesh.visible = false;
    }

    const cam = this.camera;
    const fovHeightScale = cam && this.renderer
      ? (this.renderer.getSize(new THREE.Vector2()).y * 0.5) / Math.tan((cam.fov * Math.PI) / 360)
      : 900;
    this.sparks.uniforms.uScale.value = fovHeightScale;
    this.streaks.uniforms.uScale.value = fovHeightScale;
    this.smoke.uniforms.uScale.value = fovHeightScale;
    for (const field of this.fireFields) field.uniforms.uScale.value = fovHeightScale;

    // 풀 업데이트
    for (const item of this.pool) {
      if (item.life <= 0) {
        if (item.mesh.visible) {
          item.mesh.visible = false;
          item.mat.opacity = 0;
        }
        continue;
      }
      if (item.delay > 0) {
        item.delay -= delta;
        continue;
      }
      item.life -= delta;
      const t = clamp01(1 - item.life / item.maxLife);
      const ease = item.ease ? Math.pow(t, 1 / item.ease) : t;

      if (item.kind === "ring") {
        const r = lerp(item.radius0, item.radius1, 1 - Math.pow(1 - t, 3));
        item.mesh.scale.set(r, r * (item.thickness || 1), 1);
        if (item.follow) item.mesh.position.copy(item.follow);
        if (item.spin) item.mesh.rotateZ(item.spin * delta);
        const fade = Math.sin(Math.PI * Math.min(1, t * 1.02));
        item.mat.opacity = item.opacity * Math.pow(1 - t, 0.8);
        // 확장 초반에 밝게
        item.mat.opacity *= 0.4 + fade * 0.9;
      } else if (item.kind === "rune") {
        const r = lerp(item.radius0, item.radius1, 1 - Math.pow(1 - t, 2.4));
        item.mesh.scale.setScalar(r);
        item.mesh.rotateZ(item.spin * delta);
        const fadeIn = clamp01(t * 6);
        const fadeOut = clamp01((1 - t) * 3.2);
        item.mat.opacity = item.opacity * fadeIn * fadeOut * (0.82 + Math.sin(this.time * 5 + item.maxLife) * 0.18 * item.pulse);
      } else if (item.kind === "slash") {
        const r = lerp(item.radius0, item.radius1, 1 - Math.pow(1 - t, 2.6));
        item.mesh.scale.set(r, r * (item.thickness || 1), 1);
        if (item.follow) item.mesh.position.copy(item.follow);
        if (item.spin) item.mesh.rotateZ(item.spin * delta);
        const fadeIn = clamp01(t * 9);
        item.mat.opacity = item.opacity * fadeIn * Math.pow(1 - t, 1.3);
      } else if (item.kind === "beam") {
        const grow = clamp01(t * 5);
        item.mat.opacity = item.opacity * grow * Math.pow(1 - t, 1.4);
        if (item.expand) {
          const s = 1 + t * (item.expand - 1);
          const base = item.baseX || 1;
          item.mesh.scale.x = base * s;
          item.mesh.scale.z = base * s;
        }
      } else if (item.kind === "crack") {
        const r = lerp(item.radius0, item.radius1, 1 - Math.pow(1 - t, 3));
        item.mesh.scale.setScalar(r);
        item.mat.opacity = item.opacity * (t < 0.08 ? t / 0.08 : Math.pow(1 - t, 1.6));
      } else if (item.kind === "dome") {
        const r = lerp(item.radius0, item.radius1, 1 - Math.pow(1 - t, 2.2));
        item.mesh.scale.setScalar(r);
        if (item.follow) item.mesh.position.copy(item.follow);
        const fadeIn = clamp01(t * 8);
        item.mat.uniforms.uOpacity.value = item.opacity * fadeIn * Math.pow(1 - t, 1.2);
        item.mat.uniforms.uTime.value = this.time;
      }
    }

    // 라이트
    for (const l of this.lights) {
      if (l.life <= 0) {
        if (l.light.intensity !== 0) l.light.intensity = 0;
        continue;
      }
      l.life -= delta;
      const t = clamp01(1 - l.life / l.maxLife);
      l.light.intensity = l.peak * (1 - t) * (1 - t);
    }

    // 트랜지언트(번개 등)
    for (let i = this.transients.length - 1; i >= 0; i--) {
      const tr = this.transients[i];
      tr.life -= delta;
      const t = clamp01(1 - tr.life / tr.maxLife);
      tr.mat.opacity = tr.opacity * (t < 0.2 ? t / 0.2 : Math.pow(1 - (t - 0.2) / 0.8, 1.2));
      if (tr.life <= 0) {
        this.scene.remove(tr.mesh);
        tr.geo.dispose();
        tr.mat.dispose();
        this.transients.splice(i, 1);
      }
    }

    // 카메라 FOV / 롤
    if (cam) {
      this.fov.offset *= Math.pow(0.0016, delta);
      if (Math.abs(this.fov.offset) < 0.01) this.fov.offset = 0;
      const target = this.fov.base + this.fov.offset;
      if (Math.abs(cam.fov - target) > 0.005) {
        cam.fov = target;
        cam.updateProjectionMatrix();
      }
      this.roll *= Math.pow(0.0009, delta);
      if (Math.abs(this.roll) < 0.0002) this.roll = 0;
      cam.rotation.z = this.roll;
    }

    // 화면 오버레이
    this.flash.value *= Math.pow(0.002, delta * (this.flash.decay / 3));
    if (this.flash.value < 0.002) this.flash.value = 0;
    this.raceState.strength *= Math.pow(0.004, delta * (this.raceState.decay / 2.6));
    if (this.raceState.strength < 0.004) this.raceState.strength = 0;
    this.tintState.strength *= Math.pow(0.05, delta * (this.tintState.decay / 1.4));
    if (this.tintState.strength < 0.004) this.tintState.strength = 0;
    this.tint.value *= Math.pow(0.05, delta * (this.tint.decay / 1.4));
    if (this.tint.value < 0.003) this.tint.value = 0;
    this.aberr *= Math.pow(0.01, delta);
    if (this.aberr < 0.0001) this.aberr = 0;
    this.vignette *= Math.pow(0.02, delta);
    if (this.vignette < 0.002) this.vignette = 0;
    if (this.bloomBoost > 0) {
      this.bloomBoost = Math.max(0, this.bloomBoost - delta * 2.6);
    }

    const o = this.overlays;
    if (o) {
      const f = this.flash.value;
      o.flash.style.opacity = f > 0.002 ? String(clamp01(f)) : "0";
      if (f > 0.002) {
        const c = this.flash.color;
        o.flash.style.background =
          `radial-gradient(circle at 50% 52%, rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},0.95) 0%, ` +
          `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},0.55) 26%, ` +
          `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},0) 68%)`;
      }
      const r = this.raceState.strength;
      o.race.style.opacity = r > 0.004 ? String(clamp01(r)) : "0";
      const tintV = Math.max(this.tint.value, this.tintState.strength);
      o.tint.style.opacity = tintV > 0.004 ? String(clamp01(tintV)) : "0";
      if (tintV > 0.004) {
        const c = this.tint.value > 0 ? this.tint.color : this.tint.color;
        const rc = c.r * 255, gc = c.g * 255, bc = c.b * 255;
        o.tint.style.background =
          `radial-gradient(circle at 50% 50%, rgba(${rc},${gc},${bc},0) 34%, ` +
          `rgba(${rc},${gc},${bc},0.32) 66%, rgba(${rc},${gc},${bc},0.75) 100%)`;
      }
    }

    // 예약된 연출
    for (let i = this.timers.length - 1; i >= 0; i--) {
      const timer = this.timers[i];
      timer.t -= delta * this.timeScaleValue;
      if (timer.t <= 0) {
        try { timer.fn(); } catch (e) { /* ignore */ }
        this.timers.splice(i, 1);
      }
    }
  }

  /* 게임 시간과 무관하게(히트스톱 중에도) 지연 실행 */
  after(seconds, fn) {
    this.timers.push({ t: seconds, fn });
  }
}

/* ---------------------------------------------------------- accents */
const ACCENTS = {
  itadori: 0xff5a47,
  megumi: 0x6fa8ff,
  choso: 0xff2f45,
  gojo: 0xa678ff,
  ishigori: 0x45e2ff,
  toji: 0xd6e2f0,
  sukuna: 0xff8a2b
};

/* ------------------------------------------------------- skill effects */
const WHITE = 0xffffff;

function itadori1({ fx, feet, forward, right, accent, aim }) {
  fx.castAura(accent, { radius: 3.4, rings: 2 });
  for (let i = 0; i < 3; i++) {
    fx.after(i * 0.13, () => {
      const hand = fx.eye().add(forward.clone().multiplyScalar(1.3)).add(right.clone().multiplyScalar(i % 2 === 0 ? -0.42 : 0.42)).add(new THREE.Vector3(0, -0.35, 0));
      fx.slash({ position: hand, forward, color: 0xff6a4a, radius: 1.6, life: 0.2, roll: rand(-1, 1), thickness: 0.8 });
      fx.burst({ position: hand, direction: forward, spread: 0.5, color: accent, count: 22, speed: 13, size: 0.16, life: 0.3 });
      fx.ring({ position: hand, color: 0xffb08a, radius0: 0.2, radius1: 2.2, life: 0.22, tilt: "camera", opacity: 0.8 });
      fx.impact(aim.clone().add(new THREE.Vector3(rand(-0.4, 0.4), rand(-0.6, 0.6), rand(-0.4, 0.4))), { color: 0xff6a4a, power: 0.9 });
      fx.fovPunch(1.6);
    });
  }
}

function itadori2({ fx, feet, accent }) {
  fx.rune({ position: feet, color: 0x51f0d0, radius1: 5.2, life: 0.9, spin: 1.6, hex: true, opacity: 0.8 });
  for (let i = 0; i < 3; i++) {
    fx.after(i * 0.1, () =>
      fx.ring({ position: feet.clone().setY(0.05 + i * 0.5), color: 0x53f5d8, radius0: 0.6, radius1: 4.6 + i * 0.8, life: 0.6, ground: i === 0, tilt: i === 0 ? undefined : "camera", opacity: 0.7 })
    );
  }
  fx.converge({ position: fx.eye().add(new THREE.Vector3(0, -0.4, 0)), color: 0x8affe6, count: 50, radius: 3.2, life: 0.55, size: 0.16, flat: true });
  fx.screenFlash(0x53f5d8, 0.12, 5);
  fx.tintScreen(0x2ce0c0, 0.14, 1.6);
  fx.light({ position: fx.eye(), color: 0x53f5d8, intensity: 7, life: 0.4, distance: 20 });
}

function itadori3({ fx, feet, accent }) {
  fx.pillar({ position: feet, color: 0xffcf6a, radius: 1.5, height: 12, life: 0.65, opacity: 0.95, expand: 1.9 });
  fx.pillar({ position: feet, color: 0xffffff, radius: 0.55, height: 14, life: 0.45, opacity: 1 });
  fx.ring({ position: feet, color: 0xffd27a, radius0: 0.4, radius1: 7.5, life: 0.65, ground: true });
  fx.ring({ position: feet, color: 0xffffff, radius0: 0.2, radius1: 4.4, life: 0.45, ground: true, opacity: 0.8 });
  fx.burst({ position: feet.clone().setY(0.3), color: 0xffd88a, count: 70, speed: 7, size: 0.24, life: 0.9, lift: 8, gravity: 2, floor: 0.03, drag: 1.1 });
  fx.light({ position: feet.clone().setY(2), color: 0xffcf6a, intensity: 12, life: 0.5, distance: 26 });
  fx.screenFlash(0xffcf6a, 0.22, 4);
  fx.fovPunch(4.5);
  fx.shake(0.12, 0.2);
}

function itadori4({ fx, feet, forward, eye, accent, aim }) {
  // 응축 → 발사 → 폭발
  const charge = eye.clone().add(forward.clone().multiplyScalar(1.6)).add(new THREE.Vector3(0, -0.15, 0));
  fx.converge({ position: charge, color: 0xff7a18, count: 80, radius: 3.6, life: 0.36, size: 0.2 });
  fx.rune({ position: feet, color: 0xff6a10, radius1: 4.6, life: 0.7, spin: 2.4, opacity: 0.55 });
  fx.light({ position: charge, color: 0xff7a18, intensity: 8, life: 0.4, distance: 18 });
  fx.after(0.3, () => {
    fx.beam({ from: charge, to: charge.clone().add(forward.clone().multiplyScalar(16)), color: 0xff7a18, width: 0.32, life: 0.34, opacity: 0.95 });
    fx.beam({ from: charge, to: charge.clone().add(forward.clone().multiplyScalar(20)), color: 0xfff0b0, width: 0.1, life: 0.3, opacity: 1 });
    fx.streaksBurst(charge, 0xff9a40, 22, 22, 0.24, 0.4);
    fx.burst({ position: charge, direction: forward, spread: 0.25, color: 0xff8a20, count: 60, speed: 26, size: 0.3, life: 0.5, jitter: 0.2 });
    fx.ring({ position: charge, color: 0xff8a20, radius0: 0.4, radius1: 4, life: 0.32, tilt: "camera" });
    fx.screenFlash(0xff8a30, 0.3, 4.5);
    fx.shake(0.25, 0.24);
    fx.fovPunch(7);
    fx.hitStop(0.5, 0.06);
  });
  fx.after(0.55, () => {
    const p = aim.clone();
    fx.burst({ position: p, color: 0xff7a18, count: 120, speed: 20, size: 0.4, life: 0.8, jitter: 0.6, gravity: 5, drag: 1.8 });
    fx.fireBurst(p.clone().setY(0.55), { power: 1.7, count: 74, spread: 3.0 });
    fx.debrisBurst(p.clone().setY(0.35), { power: 1.5, count: 16, color: 0x7c6550 });
    fx.smokePlume(p.clone().setY(1.0), { power: 1.5, count: 16 });
    fx.burst({ position: p.clone().setY(0.2), color: 0xffb347, count: 60, speed: 14, size: 0.34, life: 1.2, flat: true, lift: 12, gravity: 4, floor: 0.05 });
    fx.pillar({ position: p.clone().setY(0), color: 0xff6a10, radius: 1.9, height: 14, life: 1.1, opacity: 0.55, expand: 1.6 });
    fx.pillar({ position: p.clone().setY(0), color: 0xfff2c0, radius: 0.6, height: 16, life: 0.7, opacity: 0.8 });
    fx.ring({ position: p.clone().setY(0.05), color: 0xff7a18, radius0: 0.6, radius1: 12, life: 0.9, ground: true });
    fx.ring({ position: p.clone().setY(0.05), color: 0xffe0a0, radius0: 0.3, radius1: 7, life: 0.6, ground: true, opacity: 0.8 });
    fx.light({ position: p.clone().setY(3), color: 0xff7a18, intensity: 11, life: 0.6, distance: 34 });
    fx.crack({ position: p.clone().setY(0.03), color: 0xff8a30, radius: 5, life: 1.6 });
    fx.shake(0.34, 0.4);
    fx.screenFlash(0xffa040, 0.22, 3);
    fx.aberration(0.006);
  });
}

function itadori5({ fx, feet, accent }) {
  fx.pillar({ position: feet, color: 0xff3a2a, radius: 2.2, height: 15, life: 0.85, opacity: 0.9, expand: 2.2 });
  fx.pillar({ position: feet, color: 0xffffff, radius: 0.8, height: 16, life: 0.5, opacity: 0.85 });
  fx.ring({ position: feet, color: 0xff3a2a, radius0: 0.5, radius1: 10, life: 0.8, ground: true });
  fx.ring({ position: feet, color: 0xffb0a0, radius0: 0.3, radius1: 6, life: 0.55, ground: true, opacity: 0.85 });
  fx.crack({ position: feet.clone().setY(0.02), color: 0xff4030, radius: 4.4, life: 1.6 });
  fx.burst({ position: feet.clone().setY(0.5), color: 0xff5a3a, count: 90, speed: 9, size: 0.28, life: 1.1, lift: 6, gravity: 1.4, floor: 0.04, drag: 1.2 });
  fx.dome({ position: fx.eye().add(new THREE.Vector3(0, -0.2, 0)), color: 0xff3a2a, radius: 2.4, radius1: 3.6, life: 0.7, opacity: 0.5 });
  fx.light({ position: feet.clone().setY(2), color: 0xff3a2a, intensity: 14, life: 0.6, distance: 28 });
  fx.tintScreen(0xff2010, 0.2, 1.4);
  fx.screenFlash(0xff5a40, 0.25, 3.5);
  fx.shake(0.22, 0.3);
  fx.fovPunch(5);
}

function megumi1({ fx, feet, forward, accent, aim }) {
  const p = feet.clone().add(forward.clone().multiplyScalar(2.4));
  fx.rune({ position: p, color: 0x7fa8ff, radius1: 4.2, life: 1.1, spin: 0.8, opacity: 0.7 });
  fx.dome({ position: p.clone().setY(0.4), color: 0x2a3a66, radius: 1.2, radius1: 2.6, life: 0.6, opacity: 0.5 });
  fx.burst({ position: p.clone().setY(0.4), color: 0x5f7fd8, count: 60, speed: 8, size: 0.3, life: 0.7, lift: 3.4, gravity: 0.6, floor: 0.03, drag: 1.1 });
  fx.burst({ position: p.clone().setY(0.2), color: 0x0a0c14, count: 34, speed: 5, size: 0.7, life: 0.9, lift: 2, drag: 1.4, smoke: true, alpha: 0.5 });
  fx.ring({ position: p.clone().setY(0.04), color: 0x8fb6ff, radius0: 0.3, radius1: 5, life: 0.5, ground: true });
  fx.light({ position: p.clone().setY(1.2), color: 0x7fa8ff, intensity: 6, life: 0.35, distance: 18 });
  fx.fovPunch(3);
}

function megumi2({ fx, accent, aim, feet }) {
  const p = aim.clone();
  fx.bolt({ from: p.clone().add(new THREE.Vector3(rand(-1, 1), 22, rand(-1, 1))), to: p, color: 0xbfd4ff, life: 0.3, segments: 12, amp: 1.6, radius: 0.09, branches: 3 });
  fx.bolt({ from: p.clone().add(new THREE.Vector3(rand(-2, 2), 26, rand(-2, 2))), to: p, color: 0x88aaff, life: 0.24, segments: 9, amp: 2.2, radius: 0.055, branches: 2 });
  fx.burst({ position: p, color: 0x9dc0ff, count: 70, speed: 16, size: 0.22, life: 0.5, jitter: 0.4, gravity: 2 });
  fx.burst({ position: p, color: 0x101420, count: 30, speed: 6, size: 0.6, life: 0.8, smoke: true, alpha: 0.45, lift: 1.5 });
  fx.ring({ position: p, color: 0x8fb6ff, radius0: 0.4, radius1: 7, life: 0.42, tilt: "camera" });
  fx.light({ position: p, color: 0xc0dcff, intensity: 16, life: 0.3, distance: 30 });
  fx.screenFlash(0xbfd4ff, 0.16, 6);
  fx.shake(0.16, 0.18);
}

function megumi3({ fx, feet, forward, accent }) {
  // 사라지고 → 나타나는 그림자 이동
  fx.dome({ position: fx.eye().add(new THREE.Vector3(0, -0.2, 0)), color: 0x1a2233, radius: 1.6, radius1: 0.4, life: 0.3, opacity: 0.85, pow: 1.4 });
  fx.burst({ position: feet.clone().setY(0.6), color: 0x6d8fe0, count: 50, speed: 9, size: 0.26, life: 0.45, drag: 2.4 });
  fx.ring({ position: feet, color: 0x6d8fe0, radius0: 1.6, radius1: 0.2, life: 0.3, ground: true, opacity: 0.9 });
  fx.slash({ position: fx.eye().add(forward.clone().multiplyScalar(2)), forward, color: 0x9db8ff, radius: 2.2, life: 0.22, roll: Math.PI / 2, thickness: 0.35 });
  fx.after(0.05, () => {
    const nowFeet = fx.playerFeet();
    fx.ring({ position: nowFeet, color: 0x9db8ff, radius0: 0.3, radius1: 4.6, life: 0.45, ground: true });
    fx.burst({ position: nowFeet.clone().setY(0.5), color: 0x8fb0ff, count: 46, speed: 8, size: 0.26, life: 0.5, lift: 2.6, drag: 2 });
    fx.light({ position: nowFeet.clone().setY(1.4), color: 0x8fb0ff, intensity: 7, life: 0.3, distance: 16 });
  });
  fx.fovPunch(4);
}

function megumi4({ fx, feet, forward, right, accent }) {
  for (let i = -1; i <= 1; i++) {
    const p = feet.clone().add(forward.clone().multiplyScalar(2.6 + Math.random())).add(right.clone().multiplyScalar(i * 1.5));
    fx.after((i + 1) * 0.06, () => {
      fx.rune({ position: p, color: 0x7d9bff, radius1: 2.6, life: 0.9, spin: 1.4, opacity: 0.75, hex: true });
      fx.burst({ position: p.clone().setY(0.5), color: 0x5b76c8, count: 30, speed: 6, size: 0.3, life: 0.6, lift: 3, floor: 0.03, drag: 1.3 });
      fx.ring({ position: p, color: 0x7d9bff, radius0: 0.2, radius1: 3, life: 0.4, ground: true, opacity: 0.7 });
    });
  }
  fx.screenFlash(0x8fa8ff, 0.1, 5);
  fx.light({ position: feet.clone().setY(1.5), color: 0x7d9bff, intensity: 6, life: 0.35, distance: 18 });
}

function megumi5({ fx, feet, accent }) {
  fx.rune({ position: feet, color: 0x7a9bff, radius0: 4, radius1: 40, life: 3.2, spin: 0.22, opacity: 0.55 });
  fx.rune({ position: feet, color: 0x2b3d78, radius0: 2, radius1: 26, life: 3.4, spin: -0.4, opacity: 0.5, hex: true });
  fx.dome({ position: fx.eye().add(new THREE.Vector3(0, -0.3, 0)), color: 0x1a2540, radius: 6, radius1: 26, life: 1.4, opacity: 0.35, pow: 1.6 });
  for (let i = 0; i < 4; i++) {
    fx.after(i * 0.18, () => {
      fx.ring({ position: feet, color: i % 2 ? 0x8fb0ff : 0x2c3f74, radius0: 1 + i, radius1: 16 + i * 6, life: 1.1, ground: true, opacity: 0.75 - i * 0.1 });
      fx.burst({ position: feet.clone().setY(0.4), color: 0x4d68b8, count: 60, speed: 14, size: 0.3, life: 1.0, flat: true, lift: 2, drag: 1.1, floor: 0.03 });
    });
  }
  fx.bolt({ from: fx.eye().add(new THREE.Vector3(0, 26, -4)), to: feet.clone().setY(0), color: 0xd0e0ff, life: 0.4, segments: 14, amp: 2.4, radius: 0.12, branches: 4 });
  fx.screenFlash(0x6f8cff, 0.28, 3.2);
  fx.shake(0.3, 0.38);
  fx.fovPunch(8);
  fx.light({ position: feet.clone().setY(3), color: 0x7a9bff, intensity: 18, life: 0.8, distance: 40 });
}

function choso1({ fx, feet, forward, eye, accent, aim }) {
  const charge = eye.clone().add(forward.clone().multiplyScalar(2.2)).add(new THREE.Vector3(0, -0.1, 0));
  fx.converge({ position: charge, color: 0xff2438, count: 90, radius: 3.4, life: 0.45, size: 0.18 });
  fx.ring({ position: charge, color: 0xff2b40, radius0: 3.2, radius1: 0.2, life: 0.45, tilt: "camera", opacity: 0.9 });
  fx.ring({ position: charge, color: 0xff8090, radius0: 2.2, radius1: 0.15, life: 0.38, tilt: "camera", opacity: 0.7, spin: 2 });
  fx.light({ position: charge, color: 0xff2438, intensity: 9, life: 0.45, distance: 20 });
  fx.after(0.42, () => {
    const dir = fx.forward();
    const start = fx.eye().add(dir.clone().multiplyScalar(1.6));
    fx.beam({ from: start, to: start.clone().add(dir.clone().multiplyScalar(26)), color: 0xd4142a, width: 0.22, life: 0.4, opacity: 1 });
    fx.beam({ from: start, to: start.clone().add(dir.clone().multiplyScalar(26)), color: 0xffd0d4, width: 0.07, life: 0.34, opacity: 1 });
    fx.streaksBurst(start, 0xff3048, 26, 30, 0.22, 0.36);
    fx.burst({ position: start, direction: dir, spread: 0.18, color: 0xff2438, count: 70, speed: 30, size: 0.24, life: 0.45 });
    const p = fx.aimPoint();
    fx.burst({ position: p, color: 0xc4101f, count: 80, speed: 14, size: 0.3, life: 0.7, jitter: 0.5, gravity: 10, drag: 1.4 });
    fx.ring({ position: p, color: 0xff2438, radius0: 0.3, radius1: 5, life: 0.4, tilt: "camera" });
    fx.light({ position: p, color: 0xff2438, intensity: 14, life: 0.3, distance: 26 });
    fx.screenFlash(0xff3048, 0.26, 5);
    fx.shake(0.24, 0.26);
    fx.fovPunch(6);
    fx.hitStop(0.4, 0.07);
  });
}

function choso2({ fx, feet, forward, right, accent }) {
  const base = feet.clone().add(forward.clone().multiplyScalar(3.4));
  for (let i = 0; i < 4; i++) {
    const p = base.clone().add(right.clone().multiplyScalar((i - 1.5) * 1.3)).setY(1.1);
    fx.after(i * 0.07, () => {
      fx.dome({ position: p, color: 0x9c0c1a, radius: 0.5, radius1: 2.8, life: 0.35, opacity: 0.9, pow: 1.6 });
      fx.burst({ position: p, color: 0xff2b3c, count: 55, speed: 14, size: 0.26, life: 0.55, gravity: 6, drag: 2 });
      fx.debrisBurst(p, { power: 0.55, count: 4, color: 0x5c1418 });
      fx.smokePlume(p, { power: 0.5, count: 3, color: 0x3a0a10 });
      fx.ring({ position: p, color: 0xff4050, radius0: 0.4, radius1: 4, life: 0.4, tilt: "camera" });
      fx.ring({ position: p, color: 0x6b0410, radius0: 0.6, radius1: 2.6, life: 0.55, tilt: "camera", opacity: 0.7 });
    });
  }
  fx.light({ position: base.clone().setY(1.4), color: 0xff2438, intensity: 15, life: 0.5, distance: 26 });
  fx.screenFlash(0xff3048, 0.24, 4);
  fx.shake(0.26, 0.3);
  fx.fovPunch(5);
}

function choso3({ fx, feet, forward, accent }) {
  const p = fx.eye().add(forward.clone().multiplyScalar(2.2)).add(new THREE.Vector3(0, -0.2, 0));
  fx.slash({ position: p, forward, color: 0xff2438, radius: 3.2, life: 0.26, roll: Math.PI / 3, thickness: 1.4 });
  fx.slash({ position: p, forward, color: 0xff8090, radius: 2.4, life: 0.22, roll: -Math.PI / 3, thickness: 0.7 });
  fx.burst({ position: p, direction: forward, spread: 0.6, color: 0xff3048, count: 40, speed: 17, size: 0.2, life: 0.4, gravity: 8 });
  fx.light({ position: p, color: 0xff3048, intensity: 8, life: 0.25, distance: 18 });
  fx.fovPunch(2.4);
}

function choso4({ fx, feet, accent }) {
  fx.ring({ position: feet, color: 0xff2438, radius0: 0.4, radius1: 6.5, life: 0.6, ground: true });
  fx.ring({ position: feet, color: 0xff7080, radius0: 0.3, radius1: 3.6, life: 0.45, ground: true, opacity: 0.8 });
  fx.burst({ position: feet.clone().setY(0.4), color: 0xc01022, count: 70, speed: 6, size: 0.3, life: 1.1, lift: 4, gravity: 1.2, floor: 0.04, drag: 1.2 });
  fx.pillar({ position: feet, color: 0xff2438, radius: 1.1, height: 8, life: 0.55, opacity: 0.7, expand: 1.5 });
  fx.tintScreen(0xff1020, 0.18, 1.5);
  fx.light({ position: feet.clone().setY(1.6), color: 0xff2438, intensity: 9, life: 0.4, distance: 20 });
  fx.fovPunch(3.4);
}

function choso5({ fx, feet, accent }) {
  fx.pillar({ position: feet, color: 0xff1020, radius: 1.8, height: 14, life: 0.8, opacity: 0.9, expand: 2 });
  fx.pillar({ position: feet, color: 0xffd0d4, radius: 0.55, height: 15, life: 0.45, opacity: 0.9 });
  for (let i = 0; i < 3; i++) {
    fx.after(i * 0.1, () =>
      fx.ring({ position: feet, color: i % 2 ? 0xff4050 : 0xffb0b8, radius0: 0.5, radius1: 8 + i * 3, life: 0.7, ground: true, opacity: 0.85 - i * 0.15 })
    );
  }
  fx.burst({ position: feet.clone().setY(0.8), color: 0xff2438, count: 100, speed: 11, size: 0.3, life: 1.1, lift: 7, gravity: 1.6, floor: 0.05, drag: 1.2 });
  fx.dome({ position: fx.eye().add(new THREE.Vector3(0, -0.2, 0)), color: 0xff2030, radius: 2.2, radius1: 4, life: 0.7, opacity: 0.55 });
  fx.crack({ position: feet.clone().setY(0.02), color: 0xff3040, radius: 4, life: 1.4 });
  fx.screenFlash(0xff3048, 0.28, 3.4);
  fx.tintScreen(0xff1020, 0.22, 1.2);
  fx.shake(0.24, 0.3);
  fx.fovPunch(5.5);
  fx.light({ position: feet.clone().setY(1.8), color: 0xff2030, intensity: 14, life: 0.55, distance: 26 });
}

function gojo1({ fx, feet, forward, eye, accent }) {
  const p = eye.clone().add(forward.clone().multiplyScalar(3.2)).add(new THREE.Vector3(0, 0.1, 0));
  fx.converge({ position: p, color: 0x4f9dff, count: 110, radius: 4.4, life: 0.5, size: 0.2 });
  fx.ring({ position: p, color: 0x4f9dff, radius0: 4.6, radius1: 0.3, life: 0.55, tilt: "camera", opacity: 1 });
  fx.ring({ position: p, color: 0xb9e4ff, radius0: 3.2, radius1: 0.2, life: 0.42, tilt: "camera", opacity: 0.8, spin: 3 });
  fx.dome({ position: p, color: 0x2f7fff, radius: 1.8, radius1: 0.5, life: 0.5, opacity: 0.7, pow: 1.4 });
  fx.light({ position: p, color: 0x4f9dff, intensity: 12, life: 0.5, distance: 24 });
  fx.screenFlash(0x59a6ff, 0.14, 5);
  fx.fovPunch(3.6);
  fx.after(0.06, () => fx.burst({ position: p, color: 0x8fc7ff, count: 50, speed: 6, size: 0.24, life: 0.6, jitter: 0.4, drag: 1.4 }));
}

function gojo2({ fx, feet, forward, eye, accent, aim }) {
  const p = eye.clone().add(forward.clone().multiplyScalar(2.6));
  fx.burst({ position: p, color: 0xff4a5e, count: 90, speed: 22, size: 0.3, life: 0.5, jitter: 0.3, drag: 2.2 });
  fx.ring({ position: p, color: 0xff3a4d, radius0: 0.4, radius1: 9, life: 0.45, tilt: "camera" });
  fx.ring({ position: p, color: 0xffc0c6, radius0: 0.2, radius1: 5, life: 0.32, tilt: "camera", opacity: 0.9 });
  fx.slash({ position: p, forward, color: 0xff4a5e, radius: 3.4, life: 0.24, roll: rand(0, TAU), thickness: 1.6 });
  fx.light({ position: p, color: 0xff3a4d, intensity: 14, life: 0.3, distance: 24 });
  fx.screenFlash(0xff4a5e, 0.24, 5);
  fx.shake(0.22, 0.24);
  fx.fovPunch(5);
}

function gojo3({ fx, feet, forward, eye, accent }) {
  const center = eye.clone().add(forward.clone().multiplyScalar(4.4));
  fx.converge({ position: center, color: 0x4f9dff, count: 70, radius: 4.2, life: 0.4, size: 0.22 });
  fx.converge({ position: center, color: 0xff4a5e, count: 70, radius: 4.6, life: 0.4, size: 0.22 });
  fx.after(0.34, () => {
    fx.dome({ position: center, color: 0xb56bff, radius: 0.6, radius1: 4.2, life: 0.6, opacity: 1, pow: 1.8 });
    fx.ring({ position: center, color: 0xb56bff, radius0: 0.5, radius1: 13, life: 0.6, tilt: "camera" });
    fx.ring({ position: center, color: 0xe6c8ff, radius0: 0.3, radius1: 7, life: 0.45, tilt: "camera" });
    fx.ring({ position: center, color: 0x7a3bff, radius0: 0.8, radius1: 18, life: 0.8, tilt: "camera", opacity: 0.6 });
    fx.burst({ position: center, color: 0xb56bff, count: 140, speed: 26, size: 0.34, life: 0.7, jitter: 0.5, drag: 2 });
    fx.streaksBurst(center, 0xd9b6ff, 32, 34, 0.3, 0.5);
    fx.beam({ from: center, to: center.clone().add(forward.clone().multiplyScalar(24)), color: 0x8b3bff, width: 1.1, life: 0.45, opacity: 0.9 });
    fx.beam({ from: center, to: center.clone().add(forward.clone().multiplyScalar(28)), color: 0xf0e0ff, width: 0.4, life: 0.4, opacity: 1 });
    fx.light({ position: center, color: 0xb56bff, intensity: 26, life: 0.6, distance: 44 });
    fx.screenFlash(0xd9c4ff, 0.5, 2.6);
    fx.screenFlash(0xffffff, 0.32, 6);
    fx.hitStop(0.22, 0.12);
    fx.shake(0.4, 0.4);
    fx.fovPunch(11);
    fx.aberration(0.01);
    fx.crack({ position: fx.playerFeet().clone().setY(0.02), color: 0xb56bff, radius: 6, life: 1.6 });
    fx.tintScreen(0x8b5cff, 0.24, 1.2);
  });
}

function gojo4({ fx, feet, accent }) {
  fx.dome({ position: fx.eye().add(new THREE.Vector3(0, -0.3, 0)), color: 0x8fd4ff, radius: 1.2, radius1: 3.2, life: 1.1, opacity: 0.55, pow: 1.7 });
  fx.rune({ position: feet, color: 0x9fdcff, radius0: 1.2, radius1: 4.6, life: 1.1, spin: -0.9, opacity: 0.6, hex: true });
  fx.ring({ position: feet, color: 0x9fdcff, radius0: 0.5, radius1: 5.4, life: 0.7, ground: true, opacity: 0.8 });
  fx.burst({ position: feet.clone().setY(0.6), color: 0xbfe9ff, count: 40, speed: 4, size: 0.2, life: 0.9, lift: 3, drag: 1.6 });
  fx.light({ position: feet.clone().setY(1.6), color: 0x9fdcff, intensity: 8, life: 0.5, distance: 22 });
  fx.tintScreen(0x7fd0ff, 0.14, 1.6);
  fx.fovPunch(3);
}

function gojo5({ fx, feet, accent }) {
  fx.screenFlash(0xffffff, 0.38, 2.6);
  fx.after(0.06, () => fx.screenFlash(0xe8f0ff, 0.24, 3.2));
  fx.rune({ position: feet, color: 0xdfe9ff, radius0: 6, radius1: 60, life: 4.5, spin: 0.16, opacity: 0.4 });
  fx.dome({ position: fx.eye().add(fx.forward().multiplyScalar(11)), color: 0xffffff, radius: 3, radius1: 15, life: 1.6, opacity: 0.22, pow: 1.2 });
  for (let i = 0; i < 5; i++) {
    fx.after(i * 0.14, () => {
      fx.ring({ position: feet, color: i % 2 ? 0xffffff : 0x9fc8ff, radius0: 1 + i * 1.2, radius1: 16 + i * 7, life: 1.3, ground: true, opacity: 0.75 - i * 0.1 });
    });
  }
  for (let i = 0; i < 3; i++) {
    fx.after(0.12 + i * 0.2, () => {
      const p = fx.eye().add(fx.forward().multiplyScalar(9 + i * 3));
      fx.ring({ position: p, color: 0xffffff, radius0: 1.2, radius1: 5.5 + i, life: 0.7, tilt: "camera", opacity: 0.75 });
    });
  }
  for (let i = 0; i < 3; i++) {
    fx.after(0.1 + i * 0.2, () => {
      fx.burst({ position: fx.eye().add(fx.forward().multiplyScalar(rand(2, 10))), color: 0xffffff, count: 90, speed: rand(6, 16), size: 0.28, life: 1.6, jitter: 3, drag: 0.6, alpha: 0.9 });
    });
  }
  fx.streaksBurst(fx.eye().add(fx.forward().multiplyScalar(6)), 0xffffff, 40, 30, 0.34, 0.9);
  fx.light({ position: fx.eye(), color: 0xffffff, intensity: 30, life: 1.2, distance: 60 });
  fx.shake(0.3, 0.6);
  fx.fovPunch(13);
  fx.aberration(0.008);
  fx.tintScreen(0xdfeaff, 0.3, 0.8);
}

function ishigori1({ fx, feet, forward, eye, accent }) {
  const p = eye.clone().add(forward.clone().multiplyScalar(2.4)).add(new THREE.Vector3(0, -0.15, 0));
  fx.converge({ position: p, color: 0x45e2ff, count: 80, radius: 3.4, life: 0.5, size: 0.17 });
  fx.dome({ position: p, color: 0x2ad0ff, radius: 0.3, radius1: 1.5, life: 0.5, opacity: 0.9, pow: 1.5 });
  fx.ring({ position: p, color: 0x8ff0ff, radius0: 0.2, radius1: 2.6, life: 0.45, tilt: "camera", opacity: 0.85 });
  fx.light({ position: p, color: 0x45e2ff, intensity: 10, life: 0.5, distance: 22 });
  fx.fovPunch(3);
}

function ishigori2({ fx, feet, forward, eye, accent, aim }) {
  const start = eye.clone().add(forward.clone().multiplyScalar(1.4));
  for (let i = 0; i < 2; i++) {
    fx.after(i * 0.16, () => {
      const s = start.clone().add(new THREE.Vector3(0, i * 0.05, 0));
      fx.beam({ from: s, to: aim.clone().add(forward.clone().multiplyScalar(6)), color: 0x35d8ff, width: 0.26, life: 0.3, opacity: 1 });
      fx.beam({ from: s, to: aim.clone().add(forward.clone().multiplyScalar(6)), color: 0xf0feff, width: 0.08, life: 0.26, opacity: 1 });
      fx.slash({ position: s, forward, color: 0x9ff4ff, radius: 1.4, life: 0.18, roll: Math.PI / 2, thickness: 0.25 });
      fx.burst({ position: s, direction: forward, spread: 0.3, color: 0x45e2ff, count: 45, speed: 26, size: 0.22, life: 0.35 });
      fx.streaksBurst(s, 0x8ff0ff, 30, 26, 0.4, 0.3);
      fx.ring({ position: s, color: 0xbdf6ff, radius0: 0.2, radius1: 3.2, life: 0.26, tilt: "camera" });
      fx.light({ position: s, color: 0x45e2ff, intensity: 14, life: 0.24, distance: 26 });
      fx.screenFlash(0x8ff0ff, 0.14, 6);
      fx.shake(0.16, 0.14);
      fx.fovPunch(4);
    });
  }
}

function ishigori3({ fx, feet, accent }) {
  fx.pillar({ position: feet, color: 0x35d8ff, radius: 1.3, height: 10, life: 0.6, opacity: 0.85, expand: 1.8 });
  fx.ring({ position: feet, color: 0x6cecff, radius0: 0.4, radius1: 6.5, life: 0.6, ground: true });
  fx.rune({ position: feet, color: 0x45e2ff, radius0: 0.8, radius1: 4, life: 0.9, spin: 2.2, hex: true, opacity: 0.7 });
  fx.burst({ position: feet.clone().setY(0.4), color: 0x9ff4ff, count: 60, speed: 8, size: 0.24, life: 0.8, lift: 6, gravity: 1.5, floor: 0.03 });
  fx.light({ position: feet.clone().setY(1.8), color: 0x45e2ff, intensity: 11, life: 0.45, distance: 24 });
  fx.screenFlash(0x6cecff, 0.14, 5);
  fx.fovPunch(4);
}

function ishigori4({ fx, feet, accent }) {
  fx.dome({ position: fx.eye().add(new THREE.Vector3(0, -0.2, 0)), color: 0x9ff4ff, radius: 1.4, radius1: 3.4, life: 0.9, opacity: 0.45, pow: 1.6 });
  for (let i = 0; i < 2; i++) {
    fx.after(i * 0.12, () =>
      fx.ring({ position: feet, color: 0x8ff0ff, radius0: 0.4, radius1: 4.4 + i * 2, life: 0.7, ground: true, opacity: 0.75 })
    );
  }
  fx.burst({ position: feet.clone().setY(0.5), color: 0xbdf6ff, count: 46, speed: 3.4, size: 0.2, life: 1.1, lift: 4, gravity: 0.4, drag: 1.2 });
  fx.light({ position: feet.clone().setY(1.5), color: 0x9ff4ff, intensity: 7, life: 0.5, distance: 20 });
  fx.tintScreen(0x66e8ff, 0.1, 1.6);
}

function ishigori5({ fx, feet, forward, eye, accent }) {
  fx.pillar({ position: feet, color: 0x2ad0ff, radius: 2.4, height: 18, life: 1.0, opacity: 0.9, expand: 2.2 });
  fx.pillar({ position: feet, color: 0xffffff, radius: 0.8, height: 20, life: 0.6, opacity: 0.95 });
  fx.ring({ position: feet, color: 0x35d8ff, radius0: 0.6, radius1: 12, life: 0.9, ground: true });
  fx.ring({ position: feet, color: 0xd0feff, radius0: 0.3, radius1: 7, life: 0.6, ground: true, opacity: 0.9 });
  fx.crack({ position: feet.clone().setY(0.02), color: 0x55e6ff, radius: 5, life: 1.6 });
  fx.burst({ position: feet.clone().setY(0.7), color: 0x6cecff, count: 120, speed: 12, size: 0.3, life: 1.0, lift: 7, gravity: 1.8, floor: 0.04, drag: 1.2 });
  for (let i = 0; i < 5; i++) {
    const a = rand(0, TAU);
    const from = feet.clone().add(new THREE.Vector3(Math.cos(a) * 2, rand(0.5, 2.5), Math.sin(a) * 2));
    const to = from.clone().add(new THREE.Vector3(rand(-4, 4), rand(-1, 3), rand(-4, 4)));
    fx.bolt({ from, to, color: 0x9ff4ff, life: 0.3, segments: 6, amp: 1.2, radius: 0.05, branches: 1 });
  }
  fx.light({ position: feet.clone().setY(2.4), color: 0x35d8ff, intensity: 20, life: 0.7, distance: 34 });
  fx.screenFlash(0x8ff0ff, 0.32, 3.2);
  fx.tintScreen(0x2ad0ff, 0.2, 1.2);
  fx.shake(0.3, 0.34);
  fx.fovPunch(7);
}

function toji1({ fx, feet, forward, eye, accent }) {
  const dest = eye.clone().add(forward.clone().multiplyScalar(10));
  // 잔상
  for (let i = 0; i < 6; i++) {
    const p = eye.clone().lerp(dest, i / 6);
    fx.after(i * 0.02, () => {
      fx.burst({ position: p.clone().setY(p.y - 0.4), color: 0xbfd4e8, count: 10, speed: 2.5, size: 0.3, life: 0.45, drag: 2.4, alpha: 0.5 });
    });
  }
  fx.streaksBurst(eye.clone().add(new THREE.Vector3(0, -0.2, 0)), 0xe8f2ff, 40, 22, 0.55, 0.4);
  fx.slash({ position: dest, forward, color: 0xdfeaff, radius: 3.4, life: 0.26, roll: Math.PI / 4, thickness: 0.5 });
  fx.burst({ position: dest, color: 0xffffff, count: 30, speed: 12, size: 0.18, life: 0.3, jitter: 0.4 });
  fx.ring({ position: feet, color: 0xcfe2f5, radius0: 0.4, radius1: 4, life: 0.4, ground: true, opacity: 0.6 });
  fx.light({ position: dest, color: 0xdfeaff, intensity: 9, life: 0.3, distance: 20 });
  fx.race(0.22, 4);
  fx.fovPunch(6);
}

function toji2({ fx, feet, forward, eye, accent, aim }) {
  for (let i = 0; i < 3; i++) {
    fx.after(i * 0.11, () => {
      const p = eye.clone().add(forward.clone().multiplyScalar(2.2)).add(new THREE.Vector3(0, -0.25, 0));
      fx.slash({ position: p, forward, color: 0xf2f8ff, radius: 2.6, life: 0.2, roll: (i % 2 === 0 ? 1 : -1) * rand(0.6, 1.2), thickness: 1.5 });
      fx.burst({ position: p, direction: forward, spread: 0.7, color: 0xd6e6f8, count: 24, speed: 15, size: 0.16, life: 0.3 });
      fx.impact(aim, { color: 0xe8f2ff, power: 0.8 });
      fx.shake(0.08, 0.1);
    });
  }
  fx.fovPunch(3);
}

function toji3({ fx, feet, forward, eye, accent, aim }) {
  const p = eye.clone().add(forward.clone().multiplyScalar(2.6)).add(new THREE.Vector3(0, -0.1, 0));
  fx.converge({ position: p, color: 0xa6dcff, count: 50, radius: 2.4, life: 0.22, size: 0.13 });
  fx.after(0.2, () => {
    fx.beam({ from: p, to: p.clone().add(forward.clone().multiplyScalar(18)), color: 0x9fd8ff, width: 0.14, life: 0.26, opacity: 1 });
    fx.burst({ position: p, direction: forward, spread: 0.15, color: 0xd6efff, count: 50, speed: 26, size: 0.2, life: 0.35 });
    fx.ring({ position: p, color: 0xcfeaff, radius0: 0.2, radius1: 3, life: 0.26, tilt: "camera" });
    fx.light({ position: p, color: 0xa6dcff, intensity: 10, life: 0.25, distance: 20 });
    fx.screenFlash(0xcfeaff, 0.14, 6);
    fx.hitStop(0.55, 0.06);
    fx.fovPunch(5);
  });
}

function toji4({ fx, feet, accent }) {
  fx.burst({ position: feet.clone().setY(0.3), color: 0x0a0e14, count: 40, speed: 3.6, size: 0.7, life: 1.2, smoke: true, alpha: 0.5, lift: 1.2, drag: 1.2 });
  fx.ring({ position: feet, color: 0x9fb4cc, radius0: 1.6, radius1: 0.2, life: 0.4, ground: true, opacity: 0.5 });
  fx.burst({ position: feet.clone().setY(0.6), color: 0xa8c0d8, count: 22, speed: 2.4, size: 0.2, life: 1.0, lift: 2.4, drag: 1.4 });
  fx.tintScreen(0x0a1420, 0.35, 0.7);
  fx.fovPunch(2.4);
}

function toji5({ fx, feet, accent }) {
  fx.crack({ position: feet.clone().setY(0.02), color: 0xff5a50, radius: 4.6, life: 1.8 });
  fx.ring({ position: feet, color: 0xff5a50, radius0: 0.6, radius1: 11, life: 0.8, ground: true });
  fx.ring({ position: feet, color: 0xffffff, radius0: 0.3, radius1: 6, life: 0.5, ground: true, opacity: 0.8 });
  fx.pillar({ position: feet, color: 0xff4038, radius: 1.6, height: 12, life: 0.7, opacity: 0.7, expand: 1.8 });
  fx.burst({ position: feet.clone().setY(0.5), color: 0xff6a58, count: 90, speed: 10, size: 0.28, life: 1.0, lift: 5, gravity: 1.4, floor: 0.04, drag: 1.2 });
  fx.dome({ position: fx.eye().add(new THREE.Vector3(0, -0.3, 0)), color: 0xff4038, radius: 2, radius1: 3.4, life: 0.8, opacity: 0.45 });
  fx.tintScreen(0xff2010, 0.22, 1.2);
  fx.light({ position: feet.clone().setY(2), color: 0xff4038, intensity: 15, life: 0.6, distance: 28 });
  fx.shake(0.26, 0.32);
  fx.fovPunch(5);
}

function sukuna1({ fx, feet, forward, eye, accent, aim }) {
  fx.castAura(0xff3b46, { radius: 3, rings: 1, particles: 20 });
  const target = fx.aimPoint();
  for (let i = 0; i < 5; i++) {
    fx.after(i * 0.08, () => {
      const p = target.clone().add(new THREE.Vector3(rand(-0.5, 0.5), rand(-0.6, 0.9), rand(-0.5, 0.5)));
      fx.slash({ position: p, forward, color: i % 2 ? 0xff8080 : 0xff3b46, radius: rand(2.4, 3.6), life: 0.22, roll: rand(0, TAU), thickness: rand(0.5, 1.6) });
      fx.burst({ position: p, color: 0xff5a5a, count: 24, speed: 13, size: 0.2, life: 0.3, jitter: 0.4 });
      fx.ring({ position: p, color: 0xff6a6a, radius0: 0.2, radius1: 2.4, life: 0.24, tilt: "camera", opacity: 0.8 });
      fx.light({ position: p, color: 0xff3b46, intensity: 7, life: 0.2, distance: 18 });
      fx.shake(0.06, 0.08);
    });
  }
  fx.screenFlash(0xff3b46, 0.12, 6);
  fx.fovPunch(3.4);
}

function sukuna2({ fx, feet, forward, eye, accent, aim }) {
  const target = fx.aimPoint();
  const colors = [0xff4040, 0xffa640, 0xffef57, 0x56ff83, 0x53c4ff, 0xb266ff];
  colors.forEach((c, i) => {
    fx.after(i * 0.05, () => {
      fx.slash({ position: target.clone().add(new THREE.Vector3(0, 0.3, 0)), forward, color: c, radius: 3.2 + i * 0.4, life: 0.3, roll: Math.PI / 2 + i * 0.06, thickness: 1.8 });
      fx.ring({ position: target, color: c, radius0: 0.4, radius1: 4 + i, life: 0.3, tilt: "camera", opacity: 0.5 });
    });
  });
  fx.after(0.1, () => {
    fx.burst({ position: target, color: 0xffb0e0, count: 90, speed: 18, size: 0.26, life: 0.6, jitter: 0.5, drag: 2 });
    fx.streaksBurst(target, 0xffffff, 24, 30, 0.26, 0.45);
    fx.light({ position: target, color: 0xffb0d0, intensity: 16, life: 0.4, distance: 30 });
    fx.screenFlash(0xffd0ee, 0.28, 3.6);
    fx.shake(0.28, 0.3);
    fx.fovPunch(6);
  });
}

function sukuna3({ fx, feet, forward, accent, aim }) {
  const target = fx.aimPoint();
  const rolls = [Math.PI / 2, 0, Math.PI / 4];
  const colors = [0xff7c7c, 0xffb0b0, 0xff5d62];
  rolls.forEach((roll, i) => {
    fx.after(i * 0.13, () => {
      fx.slash({ position: target, forward, color: colors[i], radius: 2.6 + i * 0.5, life: 0.26, roll, thickness: 1.6 });
      fx.burst({ position: target, color: colors[i], count: 30, speed: 14, size: 0.2, life: 0.32, jitter: 0.4 });
      fx.ring({ position: target, color: colors[i], radius0: 0.3, radius1: 3.4, life: 0.28, tilt: "camera", opacity: 0.7 });
      fx.light({ position: target, color: colors[i], intensity: 8, life: 0.2, distance: 18 });
      fx.shake(0.1, 0.12);
    });
  });
  fx.fovPunch(4);
}

function sukuna4({ fx, feet, forward, eye, accent, aim }) {
  const charge = eye.clone().add(forward.clone().multiplyScalar(1.8)).add(new THREE.Vector3(0, 0.2, 0));
  fx.fovPunch(4);
  fx.converge({ position: charge, color: 0xff5a10, count: 90, radius: 4, life: 0.36, size: 0.2 });
  fx.light({ position: charge, color: 0xff5a10, intensity: 10, life: 0.4, distance: 20 });
  fx.after(0.3, () => {
    fx.beam({ from: charge, to: charge.clone().add(forward.clone().multiplyScalar(18)), color: 0xff5a10, width: 0.7, life: 0.4, opacity: 1 });
    fx.beam({ from: charge, to: charge.clone().add(forward.clone().multiplyScalar(22)), color: 0xfff0c0, width: 0.22, life: 0.35, opacity: 1 });
    fx.streaksBurst(charge, 0xff8a30, 26, 26, 0.28, 0.45);
    fx.ring({ position: charge, color: 0xff8a30, radius0: 0.4, radius1: 5, life: 0.35, tilt: "camera" });
    fx.screenFlash(0xff6a20, 0.3, 4);
    fx.shake(0.3, 0.28);
    fx.fovPunch(8);
  });
  fx.after(0.55, () => {
    const p = aim.clone();
    fx.burst({ position: p, color: 0xff5a10, count: 130, speed: 22, size: 0.42, life: 0.9, jitter: 0.7, gravity: 5, drag: 1.6 });
    fx.fireBurst(p.clone().setY(0.6), { power: 1.9, count: 80, spread: 3.2 });
    fx.debrisBurst(p.clone().setY(0.4), { power: 1.7, count: 18, color: 0x6e5544 });
    fx.smokePlume(p.clone().setY(1.1), { power: 1.6, count: 18 });
    fx.pillar({ position: p.clone().setY(0), color: 0xff4a08, radius: 2.1, height: 15, life: 1.2, opacity: 0.58, expand: 1.5 });
    fx.pillar({ position: p.clone().setY(0), color: 0xfff0c0, radius: 0.7, height: 17, life: 0.7, opacity: 0.85 });
    fx.ring({ position: p.clone().setY(0.04), color: 0xff5a10, radius0: 0.6, radius1: 14, life: 1.0, ground: true });
    fx.ring({ position: p.clone().setY(0.04), color: 0xffd0a0, radius0: 0.3, radius1: 8, life: 0.7, ground: true, opacity: 0.8 });
    fx.crack({ position: p.clone().setY(0.02), color: 0xff6a20, radius: 6, life: 1.8 });
    fx.light({ position: p.clone().setY(4), color: 0xff5a10, intensity: 13, life: 0.7, distance: 40 });
    fx.shake(0.4, 0.44);
    fx.screenFlash(0xff8a30, 0.24, 2.8);
    fx.aberration(0.007);
  });
}

function sukuna5({ fx, feet, accent }) {
  fx.screenFlash(0x120000, 0.55, 6);
  fx.after(0.05, () => fx.screenFlash(0xff2a1a, 0.35, 4));
  fx.rune({ position: feet, color: 0xff2a2a, radius0: 5, radius1: 52, life: 4.2, spin: 0.14, opacity: 0.5 });
  fx.dome({ position: fx.eye().add(new THREE.Vector3(0, -0.4, 0)), color: 0x3a0508, radius: 10, radius1: 48, life: 2.2, opacity: 0.6, pow: 1.4 });
  for (let i = 0; i < 4; i++) {
    fx.after(i * 0.12, () => {
      fx.ring({ position: feet, color: i % 2 ? 0xff2a2a : 0x6a0008, radius0: 2 + i * 2, radius1: 20 + i * 8, life: 1.2, ground: true, opacity: 0.8 - i * 0.12 });
    });
  }
  // 핏빛 비
  for (let i = 0; i < 40; i++) {
    fx.after(rand(0, 0.6), () => {
      const p = fx.eye().add(new THREE.Vector3(rand(-14, 14), rand(9, 16), rand(-14, 14)));
      fx.burst({ position: p, color: 0xff2a2a, count: 3, speed: 1, size: 0.18, life: 1.1, direction: new THREE.Vector3(0, -1, 0), spread: 0.15, drag: 0 });
    });
  }
  fx.crack({ position: feet.clone().setY(0.02), color: 0xff2a2a, radius: 8, life: 2.4 });
  fx.light({ position: feet.clone().setY(3), color: 0xff2a2a, intensity: 22, life: 1.0, distance: 46 });
  fx.shake(0.34, 0.6);
  fx.fovPunch(10);
  fx.aberration(0.006);
  fx.tintScreen(0xff1a0a, 0.3, 0.8);
}

const SKILL_VFX = {
  itadori: [itadori1, itadori2, itadori3, itadori4, itadori5],
  megumi: [megumi1, megumi2, megumi3, megumi4, megumi5],
  choso: [choso1, choso2, choso3, choso4, choso5],
  gojo: [gojo1, gojo2, gojo3, gojo4, gojo5],
  ishigori: [ishigori1, ishigori2, ishigori3, ishigori4, ishigori5],
  toji: [toji1, toji2, toji3, toji4, toji5],
  sukuna: [sukuna1, sukuna2, sukuna3, sukuna4, sukuna5]
};

export const BFX = new FX();
export { ACCENTS as BFX_ACCENTS };
