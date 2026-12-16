/* =========================================================================
   city.js — 도쿄(시부야·신주쿠) 야경 PBR 절차 생성 도시
   -------------------------------------------------------------------------
   · 색상/노멀/러프니스/발광 맵을 모두 캔버스에서 절차 생성(아스팔트·보도블록·
     콘크리트·파사드(창문)·쇼윈도·네온 간판·전광판·자판기·노면 반사)
   · 아스팔트는 젖은 노면(낮은 러프니스 얼룩)과 마모/오염을, 파사드는 창문
     오목함(노멀맵)과 방마다 다른 실내 조명을 담는다.
   · PMREM 환경맵으로 유리·금속·차량이 하늘/네온을 실제로 반사한다.
   · 반복 오브젝트는 InstancedMesh + 정적 매트릭스 고정으로 드로우콜을 묶는다.
   · quality: "ultra" | "high" | "medium" — 모바일은 자동으로 낮은 단계 사용.
   ========================================================================= */

const TAU = Math.PI * 2;

function mulberry32(seed) {
  let a = seed >>> 0;
  return function random() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(w, h) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

const JP_FONT = '"Noto Sans JP","Hiragino Kaku Gothic ProN","Yu Gothic","Meiryo","Malgun Gothic",sans-serif';

/* 높이(그레이스케일) 캔버스 → 노멀맵 캔버스 */
function normalCanvasFromHeight(heightCanvas, strength) {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const src = heightCanvas.getContext("2d").getImageData(0, 0, w, h).data;
  const out = makeCanvas(w, h);
  const ctx = out.getContext("2d");
  const img = ctx.createImageData(w, h);
  const dst = img.data;
  for (let y = 0; y < h; y++) {
    const yUp = (y - 1 + h) % h;
    const yDn = (y + 1) % h;
    for (let x = 0; x < w; x++) {
      const xL = (x - 1 + w) % w;
      const xR = (x + 1) % w;
      const i = (y * w + x) * 4;
      const hL = src[(y * w + xL) * 4] / 255;
      const hR = src[(y * w + xR) * 4] / 255;
      const hU = src[(yUp * w + x) * 4] / 255;
      const hD = src[(yDn * w + x) * 4] / 255;
      let nx = (hL - hR) * strength;
      let ny = (hD - hU) * strength;
      let nz = 1;
      const len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      nx /= len;
      ny /= len;
      nz /= len;
      dst[i] = (nx * 0.5 + 0.5) * 255;
      dst[i + 1] = (ny * 0.5 + 0.5) * 255;
      dst[i + 2] = (nz * 0.5 + 0.5) * 255;
      dst[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return out;
}

function canvasTexture(THREE, canvas, { srgb = true, repeat = null, aniso = 8 } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  if (repeat) tex.repeat.set(repeat[0], repeat[1]);
  tex.anisotropy = aniso;
  return tex;
}

/* ============================================================ 아스팔트 */
function buildAsphalt(THREE, seed, size) {
  const rand = mulberry32(seed);
  const color = makeCanvas(size, size);
  const rough = makeCanvas(size, size);
  const height = makeCanvas(size, size);
  const c = color.getContext("2d");
  const r = rough.getContext("2d");
  const ht = height.getContext("2d");

  c.fillStyle = "#1b1e24";
  c.fillRect(0, 0, size, size);
  r.fillStyle = "#d0d0d0";
  r.fillRect(0, 0, size, size);
  ht.fillStyle = "#808080";
  ht.fillRect(0, 0, size, size);

  // 골재
  const grains = Math.round(size * size * 0.11);
  for (let i = 0; i < grains; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const v = 18 + Math.floor(rand() * 64);
    c.fillStyle = `rgba(${v},${v + 2},${v + 6},${0.1 + rand() * 0.4})`;
    const s = 1 + rand() * 2;
    c.fillRect(x, y, s, s);
    ht.fillStyle = `rgba(${v},${v},${v},${0.35})`;
    ht.fillRect(x, y, s, s);
  }

  // 아스팔트 덧씌운 패치
  for (let i = 0; i < 18; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = size * (0.06 + rand() * 0.22);
    const h = size * (0.05 + rand() * 0.16);
    c.save();
    c.globalAlpha = 0.3 + rand() * 0.3;
    c.fillStyle = rand() > 0.5 ? "#262a31" : "#101216";
    c.beginPath();
    c.ellipse(x, y, w * 0.5, h * 0.5, rand() * TAU, 0, TAU);
    c.fill();
    c.restore();
    ht.save();
    ht.globalAlpha = 0.5;
    ht.fillStyle = rand() > 0.5 ? "#8a8a8a" : "#767676";
    ht.beginPath();
    ht.ellipse(x, y, w * 0.5, h * 0.5, rand() * TAU, 0, TAU);
    ht.fill();
    ht.restore();
  }

  // 균열
  for (let i = 0; i < 14; i++) {
    let x = rand() * size;
    let y = rand() * size;
    c.strokeStyle = `rgba(3,4,6,${0.45 + rand() * 0.4})`;
    c.lineWidth = Math.max(1, size / 700) * (0.8 + rand());
    c.beginPath();
    c.moveTo(x, y);
    ht.strokeStyle = "rgba(40,40,40,0.9)";
    ht.lineWidth = c.lineWidth;
    ht.beginPath();
    ht.moveTo(x, y);
    for (let step = 0; step < 10; step++) {
      x += (rand() - 0.5) * size * 0.09;
      y += (rand() - 0.5) * size * 0.09;
      c.lineTo(x, y);
      ht.lineTo(x, y);
    }
    c.stroke();
    ht.stroke();
  }

  // 젖은 노면: 러프니스 낮은 물웅덩이 + 반사 하이라이트
  for (let i = 0; i < 42; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = size * (0.06 + rand() * 0.24);
    const h = size * (0.03 + rand() * 0.12);
    const rot = rand() * TAU;
    r.save();
    r.globalAlpha = 0.75 + rand() * 0.25;
    r.fillStyle = "#040404";
    r.beginPath();
    r.ellipse(x, y, w * 0.5, h * 0.5, rot, 0, TAU);
    r.fill();
    r.restore();
    const grad = c.createRadialGradient(x, y, 1, x, y, w * 0.5);
    grad.addColorStop(0, i % 3 === 0 ? "rgba(130,195,255,0.34)" : i % 3 === 1 ? "rgba(255,140,190,0.26)" : "rgba(165,195,245,0.3)");
    grad.addColorStop(0.65, "rgba(85,120,185,0.12)");
    grad.addColorStop(1, "rgba(80,110,170,0)");
    c.save();
    c.globalAlpha = 0.85;
    c.fillStyle = grad;
    c.beginPath();
    c.ellipse(x, y, w * 0.5, h * 0.5, rot, 0, TAU);
    c.fill();
    c.restore();
    ht.save();
    ht.globalAlpha = 0.85;
    ht.fillStyle = "#626262";
    ht.beginPath();
    ht.ellipse(x, y, w * 0.5, h * 0.5, rot, 0, TAU);
    ht.fill();
    ht.restore();
  }

  // 타이어 자국
  for (let i = 0; i < 10; i++) {
    const x = rand() * size;
    c.strokeStyle = `rgba(4,5,8,${0.2 + rand() * 0.25})`;
    c.lineWidth = 6 + rand() * 16;
    c.beginPath();
    c.moveTo(x, 0);
    c.bezierCurveTo(x + (rand() - 0.5) * 40, size * 0.4, x + (rand() - 0.5) * 40, size * 0.6, x + (rand() - 0.5) * 20, size);
    c.stroke();
  }

  return {
    map: canvasTexture(THREE, color),
    roughnessMap: canvasTexture(THREE, rough, { srgb: false }),
    normalMap: canvasTexture(THREE, normalCanvasFromHeight(height, 2.6), { srgb: false })
  };
}

/* ============================================================ 보도블록 */
function buildSidewalk(THREE, seed, size, tint) {
  const rand = mulberry32(seed);
  const color = makeCanvas(size, size);
  const rough = makeCanvas(size, size);
  const height = makeCanvas(size, size);
  const c = color.getContext("2d");
  const r = rough.getContext("2d");
  const ht = height.getContext("2d");
  c.fillStyle = tint || "#3c4046";
  c.fillRect(0, 0, size, size);
  r.fillStyle = "#c8c8c8";
  r.fillRect(0, 0, size, size);
  ht.fillStyle = "#b0b0b0";
  ht.fillRect(0, 0, size, size);

  const tiles = 4;
  const tile = size / tiles;
  for (let y = 0; y < tiles; y++) {
    for (let x = 0; x < tiles; x++) {
      const v = 54 + Math.floor(rand() * 30);
      c.fillStyle = `rgb(${v},${v + 2},${v + 7})`;
      c.fillRect(x * tile + 2, y * tile + 2, tile - 4, tile - 4);
      for (let i = 0; i < tile * 1.6; i++) {
        const px = x * tile + rand() * tile;
        const py = y * tile + rand() * tile;
        const dark = 12 + rand() * 60;
        c.fillStyle = `rgba(${dark},${dark + 2},${dark + 4},0.16)`;
        c.fillRect(px, py, 1 + rand() * 3, 1 + rand() * 3);
      }
      ht.fillStyle = "#c8c8c8";
      ht.fillRect(x * tile + 2, y * tile + 2, tile - 4, tile - 4);
    }
  }
  // 이음매(오목)
  c.strokeStyle = "rgba(8,9,12,0.9)";
  c.lineWidth = 3;
  ht.strokeStyle = "#3a3a3a";
  ht.lineWidth = 4;
  for (let i = 0; i <= tiles; i++) {
    c.beginPath();
    c.moveTo(i * tile, 0);
    c.lineTo(i * tile, size);
    c.moveTo(0, i * tile);
    c.lineTo(size, i * tile);
    c.stroke();
    ht.beginPath();
    ht.moveTo(i * tile, 0);
    ht.lineTo(i * tile, size);
    ht.moveTo(0, i * tile);
    ht.lineTo(size, i * tile);
    ht.stroke();
  }
  // 물얼룩
  for (let i = 0; i < 12; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = size * (0.05 + rand() * 0.14);
    r.fillStyle = "rgba(40,40,40,0.9)";
    r.globalAlpha = 0.5 + rand() * 0.4;
    r.beginPath();
    r.ellipse(x, y, w, w * 0.5, rand() * TAU, 0, TAU);
    r.fill();
    r.globalAlpha = 1;
  }
  return {
    map: canvasTexture(THREE, color),
    roughnessMap: canvasTexture(THREE, rough, { srgb: false }),
    normalMap: canvasTexture(THREE, normalCanvasFromHeight(height, 3.2), { srgb: false })
  };
}

/* ============================================================ 파사드 */
function buildFacade(THREE, seed, style, W, H) {
  const rand = mulberry32(seed);
  const color = makeCanvas(W, H);
  const glow = makeCanvas(W, H);
  const height = makeCanvas(W, H);
  const c = color.getContext("2d");
  const e = glow.getContext("2d");
  const ht = height.getContext("2d");
  e.fillStyle = "#000";
  e.fillRect(0, 0, W, H);
  ht.fillStyle = "#b4b4b4";
  ht.fillRect(0, 0, W, H);

  const bases = ["#3a3c43", "#34373e", "#43403a", "#2e323a", "#484338", "#3b3e46", "#2b2f36"];
  c.fillStyle = bases[Math.floor(rand() * bases.length)];
  c.fillRect(0, 0, W, H);

  for (let i = 0; i < W * H * 0.02; i++) {
    const v = 26 + Math.floor(rand() * 66);
    c.fillStyle = `rgba(${v},${v},${v + 4},0.05)`;
    c.fillRect(rand() * W, rand() * H, 2, 2);
  }
  // 비 오염 자국
  for (let i = 0; i < 30; i++) {
    const x = rand() * W;
    const w = W * (0.004 + rand() * 0.03);
    const grad = c.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, "rgba(10,11,14,0.34)");
    grad.addColorStop(0.7, "rgba(10,11,14,0.10)");
    grad.addColorStop(1, "rgba(10,11,14,0)");
    c.fillStyle = grad;
    c.fillRect(x, 0, w, H);
  }

  const floors = style === "tower" ? 26 : style === "narrow" ? 18 : 14;
  const cols = style === "tower" ? 8 : style === "narrow" ? 4 : 6;
  const topPad = H * 0.06;
  const bottomPad = H * 0.15;
  const usable = H - topPad - bottomPad;
  const floorH = usable / floors;
  const cellW = W / cols;
  const litColors = ["#ffd9a0", "#ffe8c4", "#cfe4ff", "#a8d4ff", "#fff2d4", "#ffc98a"];
  const litChance = 0.22 + rand() * 0.3;

  for (let f = 0; f < floors; f++) {
    for (let col = 0; col < cols; col++) {
      const x = col * cellW + cellW * 0.15;
      const y = topPad + f * floorH + floorH * 0.16;
      const w = cellW * 0.7;
      const h = floorH * 0.58;
      // 창 오목 + 창틀
      c.fillStyle = "#0e1015";
      c.fillRect(x - 3, y - 3, w + 6, h + 6);
      ht.fillStyle = "#4a4a4a";
      ht.fillRect(x - 3, y - 3, w + 6, h + 6);
      ht.fillStyle = "#8e8e8e";
      ht.fillRect(x, y, w, h);

      const lit = rand() < litChance;
      if (lit) {
        const tint = litColors[Math.floor(rand() * litColors.length)];
        const grad = c.createLinearGradient(x, y, x, y + h);
        grad.addColorStop(0, tint);
        grad.addColorStop(1, "rgba(120,90,60,0.85)");
        c.fillStyle = grad;
        c.fillRect(x, y, w, h);
        // 방 안 실루엣(커튼/가구)
        if (rand() < 0.5) {
          c.fillStyle = "rgba(18,14,12,0.45)";
          c.fillRect(x, y, w, h * (0.18 + rand() * 0.42));
        }
        if (rand() < 0.4) {
          c.fillStyle = "rgba(24,20,18,0.4)";
          const fw = w * (0.16 + rand() * 0.3);
          c.fillRect(x + w * rand() * (1 - fw / w), y + h * 0.4, fw, h * 0.6);
        }
        e.globalAlpha = 0.6 + rand() * 0.4;
        e.fillStyle = tint;
        e.fillRect(x, y, w, h);
        e.globalAlpha = 1;
      } else {
        const glass = c.createLinearGradient(x, y, x + w, y + h);
        glass.addColorStop(0, "#0d141c");
        glass.addColorStop(0.45, "#1d2a38");
        glass.addColorStop(1, "#080d13");
        c.fillStyle = glass;
        c.fillRect(x, y, w, h);
        // 꺼진 방 안쪽 어둠
        c.fillStyle = "rgba(2,3,5,0.55)";
        c.fillRect(x + w * 0.1, y + h * 0.1, w * 0.8, h * 0.8);
      }
      // 창 살
      c.fillStyle = "rgba(88,94,104,0.55)";
      c.fillRect(x, y + h * 0.52, w, Math.max(1, H / 1400));
      // 창틀 하단 배수 홈
      ht.fillStyle = "#9a9a9a";
      ht.fillRect(x - 3, y + h + 1, w + 6, Math.max(2, H / 900));
    }
    // 층 슬라브
    c.fillStyle = "rgba(13,15,20,0.55)";
    c.fillRect(0, topPad + f * floorH + floorH - 2, W, Math.max(2, H / 700));
    ht.fillStyle = "#767676";
    ht.fillRect(0, topPad + f * floorH + floorH - 2, W, Math.max(2, H / 700));
  }

  // 옥상 난간
  c.fillStyle = "rgba(20,22,28,0.95)";
  c.fillRect(0, topPad - Math.max(6, H / 120), W, Math.max(8, H / 100));
  ht.fillStyle = "#e0e0e0";
  ht.fillRect(0, topPad - Math.max(6, H / 120), W, Math.max(8, H / 100));

  // 1층 상가(쇼윈도 판을 따로 붙임)
  c.fillStyle = "#15171d";
  c.fillRect(0, H - bottomPad, W, bottomPad);
  c.fillStyle = "rgba(120,130,150,0.16)";
  c.fillRect(0, H - bottomPad, W, Math.max(2, H / 500));

  // 외벽 배관
  c.fillStyle = "rgba(24,26,32,0.95)";
  c.fillRect(W * 0.07, 0, Math.max(3, W / 160), H);
  c.fillStyle = "rgba(74,78,88,0.55)";
  c.fillRect(W * 0.07 + Math.max(3, W / 160), 0, Math.max(1, W / 500), H);
  ht.fillStyle = "#e8e8e8";
  ht.fillRect(W * 0.07, 0, Math.max(3, W / 160), H);

  return {
    map: canvasTexture(THREE, color),
    emissiveMap: canvasTexture(THREE, glow, { aniso: 4 }),
    normalMap: canvasTexture(THREE, normalCanvasFromHeight(height, 3.4), { srgb: false })
  };
}

/* ============================================================ 쇼윈도 */
function buildShopfront(THREE, seed) {
  const rand = mulberry32(seed);
  const W = 512;
  const H = 256;
  const canvas = makeCanvas(W, H);
  const g = canvas.getContext("2d");
  g.fillStyle = "#08090d";
  g.fillRect(0, 0, W, H);

  const names = ["居酒屋", "ラーメン", "カラオケ", "24時間", "パチンコ", "焼肉", "薬局", "コンビニ", "寿司", "喫茶", "書店", "質屋", "無料案内所", "お好み焼"];
  const accents = ["#ff5a5a", "#ffb35a", "#63e8ff", "#ff7ad9", "#8affa1", "#fff0a8", "#ff8a3d"];
  const accent = accents[Math.floor(rand() * accents.length)];

  // 차양
  for (let i = 0; i < 16; i++) {
    g.fillStyle = i % 2 === 0 ? accent : "#0f1116";
    g.globalAlpha = 0.92;
    g.fillRect((i * W) / 16, 0, W / 16 + 1, 34);
  }
  g.globalAlpha = 1;
  g.fillStyle = "rgba(0,0,0,0.35)";
  g.fillRect(0, 30, W, 6);

  // 간판
  const grad = g.createLinearGradient(0, 34, 0, 84);
  grad.addColorStop(0, "#1b1e26");
  grad.addColorStop(1, "#0a0b0f");
  g.fillStyle = grad;
  g.fillRect(0, 34, W, 50);
  g.fillStyle = accent;
  g.font = `700 40px ${JP_FONT}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.shadowColor = accent;
  g.shadowBlur = 22;
  g.fillText(names[Math.floor(rand() * names.length)], W * 0.5, 60);
  g.shadowBlur = 0;

  // 쇼윈도 내부
  const winY = 84;
  const winH = H - winY;
  const warm = rand() < 0.74;
  const inside = g.createLinearGradient(0, winY, 0, H);
  inside.addColorStop(0, warm ? "#ffe9c2" : "#d6ecff");
  inside.addColorStop(0.5, warm ? "#e0a96c" : "#8dc2e6");
  inside.addColorStop(1, warm ? "#4d2f19" : "#20394d");
  g.fillStyle = inside;
  g.fillRect(0, winY, W, winH);

  // 진열 집기 실루엣
  for (let i = 0; i < 34; i++) {
    const w = 6 + rand() * 52;
    const h = 8 + rand() * (winH - 16);
    g.fillStyle = `rgba(18,14,11,${0.16 + rand() * 0.42})`;
    g.fillRect(rand() * W, H - h, w, h);
  }
  // 선반
  for (let i = 1; i <= 3; i++) {
    g.fillStyle = "rgba(255,255,255,0.16)";
    g.fillRect(0, winY + i * (winH / 4), W, 3);
  }
  // 내부 조명
  for (let i = 0; i < 4; i++) {
    const lx = W * (0.14 + i * 0.24);
    const lg = g.createRadialGradient(lx, winY + 10, 2, lx, winY + 10, 62);
    lg.addColorStop(0, "rgba(255,250,230,0.9)");
    lg.addColorStop(1, "rgba(255,250,230,0)");
    g.fillStyle = lg;
    g.fillRect(lx - 62, winY, 124, 124);
  }
  // 유리 반사
  g.fillStyle = "rgba(255,255,255,0.09)";
  g.beginPath();
  g.moveTo(0, winY);
  g.lineTo(W * 0.44, winY);
  g.lineTo(W * 0.14, H);
  g.lineTo(0, H);
  g.closePath();
  g.fill();
  // 출입문
  g.fillStyle = "rgba(8,10,14,0.94)";
  g.fillRect(W * 0.79, winY + 10, W * 0.13, winH - 10);
  g.fillStyle = "rgba(255,244,214,0.6)";
  g.fillRect(W * 0.8, winY + 16, W * 0.11, winH - 22);
  // 창틀
  g.strokeStyle = "#07080b";
  g.lineWidth = 7;
  g.strokeRect(0, winY, W, winH);

  return canvasTexture(THREE, canvas, { aniso: 8 });
}

/* ============================================================ 네온 간판 */
const SIGN_WORDS = ["居酒屋", "焼肉", "カラオケ", "ラーメン", "案内所", "スナック", "ゲーム", "薬", "24H", "東京", "新宿", "渋谷", "酒処", "質", "占い", "漫画", "映画", "パチンコ"];
const SIGN_PALETTES = [
  ["#ff2d55", "#160008"],
  ["#2ee6ff", "#00141a"],
  ["#ffd400", "#161200"],
  ["#ff58d8", "#18000f"],
  ["#5cff9d", "#00170c"],
  ["#ff7a18", "#180700"],
  ["#ffffff", "#0c0c14"],
  ["#7d7bff", "#0a0720"]
];

function buildSign(THREE, seed, vertical, paletteIndex = -1) {
  const rand = mulberry32(seed);
  const W = vertical ? 128 : 512;
  const H = vertical ? 512 : 128;
  const canvas = makeCanvas(W, H);
  const g = canvas.getContext("2d");
  const [fg, bg] = SIGN_PALETTES[paletteIndex >= 0 ? paletteIndex % SIGN_PALETTES.length : Math.floor(rand() * SIGN_PALETTES.length)];
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  // 아클릴 판 두께/광택
  const sheen = g.createLinearGradient(0, 0, W, H);
  sheen.addColorStop(0, "rgba(255,255,255,0.16)");
  sheen.addColorStop(0.45, "rgba(255,255,255,0.02)");
  sheen.addColorStop(1, "rgba(255,255,255,0.12)");
  g.fillStyle = sheen;
  g.fillRect(0, 0, W, H);
  g.strokeStyle = fg;
  g.lineWidth = 5;
  g.strokeRect(4, 4, W - 8, H - 8);
  g.fillStyle = fg;
  g.shadowColor = fg;
  g.shadowBlur = 24;
  g.textAlign = "center";
  g.textBaseline = "middle";
  const text = SIGN_WORDS[Math.floor(rand() * SIGN_WORDS.length)];
  if (vertical) {
    const chars = text.split("");
    const step = H / (chars.length + 1);
    g.font = `800 ${Math.min(76, step * 0.8)}px ${JP_FONT}`;
    chars.forEach((ch, i) => g.fillText(ch, W / 2, step * (i + 1)));
  } else {
    g.font = `800 ${Math.min(80, (W / Math.max(3, text.length)) * 0.88)}px ${JP_FONT}`;
    g.fillText(text, W / 2, H / 2);
  }
  return { texture: canvasTexture(THREE, canvas, { aniso: 8 }), color: fg };
}

/* 노렌(가게 앞 천) */
function buildNoren(THREE, seed) {
  const rand = mulberry32(seed);
  const W = 256;
  const H = 128;
  const canvas = makeCanvas(W, H);
  const g = canvas.getContext("2d");
  const bg = ["#101a2e", "#2a0f14", "#111827", "#1d2410"][Math.floor(rand() * 4)];
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  g.fillStyle = "rgba(255,255,255,0.9)";
  g.font = `700 54px ${JP_FONT}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(["酒", "麺", "焼", "鮨", "湯", "茶"][Math.floor(rand() * 6)], W / 2, H / 2);
  // 천 주름
  for (let i = 0; i < W; i += 26) {
    g.fillStyle = "rgba(0,0,0,0.22)";
    g.fillRect(i, 0, 3, H);
  }
  return canvasTexture(THREE, canvas, { aniso: 4 });
}

function buildBillboard(THREE, seed) {
  const rand = mulberry32(seed);
  const W = 512;
  const H = 256;
  const canvas = makeCanvas(W, H);
  const g = canvas.getContext("2d");
  const grad = g.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, "#12003a");
  grad.addColorStop(0.5, "#4a0b6b");
  grad.addColorStop(1, "#001a3a");
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 40; i++) {
    g.fillStyle = `hsla(${Math.floor(rand() * 360)},95%,66%,${0.15 + rand() * 0.5})`;
    g.fillRect(rand() * W, rand() * H, 20 + rand() * 120, 4 + rand() * 26);
  }
  g.fillStyle = "#ffffff";
  g.font = `900 64px ${JP_FONT}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.shadowColor = "#ff3ca6";
  g.shadowBlur = 28;
  g.fillText("東京", W / 2, H * 0.42);
  g.font = `700 30px ${JP_FONT}`;
  g.fillText("NEON NIGHT", W / 2, H * 0.78);
  return canvasTexture(THREE, canvas, { aniso: 4 });
}

function buildVending(THREE, seed) {
  const rand = mulberry32(seed);
  const W = 256;
  const H = 512;
  const canvas = makeCanvas(W, H);
  const g = canvas.getContext("2d");
  g.fillStyle = "#e8eef7";
  g.fillRect(0, 0, W, H);
  g.fillStyle = seed % 2 === 0 ? "#d81f2a" : "#1461c4";
  g.fillRect(0, 0, W, 62);
  g.fillStyle = "#ffffff";
  g.font = `900 40px ${JP_FONT}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText("DRINK", W / 2, 34);
  g.fillStyle = "#0d1119";
  g.fillRect(14, 76, W - 28, 250);
  const cols = 4;
  const rows = 4;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const cw = (W - 28) / cols;
      const ch = 250 / rows;
      g.fillStyle = `hsl(${Math.floor(rand() * 360)},78%,${48 + rand() * 18}%)`;
      g.fillRect(14 + x * cw + 8, 76 + y * ch + 10, cw - 16, ch - 22);
      g.fillStyle = "rgba(255,255,255,0.6)";
      g.fillRect(14 + x * cw + 12, 76 + y * ch + 14, cw - 24, 7);
    }
  }
  g.fillStyle = "#20242c";
  g.fillRect(14, 340, W - 28, 90);
  g.fillStyle = "#4be08a";
  g.fillRect(30, 356, 60, 22);
  g.fillStyle = "#ffe066";
  g.font = `700 22px ${JP_FONT}`;
  g.fillText("¥150", W - 70, 368);
  g.fillStyle = "#11151c";
  g.fillRect(24, 444, W - 48, 50);
  return canvasTexture(THREE, canvas, { aniso: 4 });
}

/* 노면 반사광(가산) */
function makeCrossGlow(THREE) {
  const W = 256;
  const H = 256;
  const canvas = makeCanvas(W, H);
  const g = canvas.getContext("2d");
  g.clearRect(0, 0, W, H);
  const grad = g.createRadialGradient(W * 0.5, H * 0.52, 8, W * 0.5, H * 0.5, W * 0.5);
  grad.addColorStop(0, "rgba(255,40,40,0.55)");
  grad.addColorStop(0.45, "rgba(190,10,20,0.22)");
  grad.addColorStop(1, "rgba(60,0,10,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  return canvasTexture(THREE, canvas, { aniso: 4 });
}

function buildGlowGradient(THREE) {
  const W = 128;
  const H = 256;
  const canvas = makeCanvas(W, H);
  const g = canvas.getContext("2d");
  const grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, "rgba(255,255,255,0.0)");
  grad.addColorStop(0.35, "rgba(255,255,255,0.55)");
  grad.addColorStop(0.7, "rgba(255,255,255,0.16)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  // 좌우 페이드
  const side = g.createLinearGradient(0, 0, W, 0);
  side.addColorStop(0, "rgba(0,0,0,1)");
  side.addColorStop(0.5, "rgba(0,0,0,0)");
  side.addColorStop(1, "rgba(0,0,0,1)");
  g.globalCompositeOperation = "destination-out";
  g.fillStyle = side;
  g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = "source-over";
  return canvasTexture(THREE, canvas, { aniso: 4 });
}

function buildSky(THREE) {
  const W = 2048;
  const H = 1024;
  const canvas = makeCanvas(W, H);
  const g = canvas.getContext("2d");
  const grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, "#03040a");
  grad.addColorStop(0.34, "#080d20");
  grad.addColorStop(0.55, "#141a3c");
  grad.addColorStop(0.72, "#2b2050");
  grad.addColorStop(0.86, "#5a2c46");
  grad.addColorStop(1, "#8a4142");
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);

  const rand = mulberry32(77);
  for (let i = 0; i < 900; i++) {
    const x = rand() * W;
    const y = rand() * H * 0.62;
    g.fillStyle = `rgba(255,255,255,${0.12 + rand() * 0.55})`;
    g.fillRect(x, y, 1.4, 1.4);
  }
  // 도시 광휘 + 지평선 네온 반사 밴드 (유리·젖은 아스팔트 IBL 반사용)
  const glow = g.createRadialGradient(W * 0.5, H, 30, W * 0.5, H, H);
  glow.addColorStop(0, "rgba(255,168,96,0.62)");
  glow.addColorStop(0.45, "rgba(150,90,170,0.28)");
  glow.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = glow;
  g.fillRect(0, 0, W, H);
  const neonPalette = ["rgba(255,70,130,0.68)", "rgba(70,220,255,0.65)", "rgba(255,180,90,0.68)", "rgba(170,100,255,0.62)"];
  for (let i = 0; i < 64; i++) {
    const nx = rand() * W;
    const ny = H * (0.54 + rand() * 0.36);
    const nw = 20 + rand() * 82;
    const nh = 12 + rand() * 38;
    const ng = g.createRadialGradient(nx, ny, 2, nx, ny, nw);
    ng.addColorStop(0, neonPalette[i % neonPalette.length]);
    ng.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = ng;
    g.fillRect(nx - nw, ny - nh, nw * 2, nh * 2);
  }
  // 구름
  for (let i = 0; i < 40; i++) {
    const x = rand() * W;
    const y = rand() * H * 0.6;
    const w = 120 + rand() * 380;
    const h = 14 + rand() * 46;
    g.fillStyle = `rgba(${36 + rand() * 34},${30 + rand() * 28},${56 + rand() * 44},${0.1 + rand() * 0.22})`;
    g.beginPath();
    g.ellipse(x, y, w, h, 0, 0, TAU);
    g.fill();
  }
  // 달
  const mx = W * 0.72;
  const my = H * 0.2;
  const mg = g.createRadialGradient(mx, my, 4, mx, my, 70);
  mg.addColorStop(0, "rgba(255,246,224,0.95)");
  mg.addColorStop(0.25, "rgba(255,240,210,0.5)");
  mg.addColorStop(1, "rgba(255,235,200,0)");
  g.fillStyle = mg;
  g.beginPath();
  g.arc(mx, my, 70, 0, TAU);
  g.fill();
  g.fillStyle = "rgba(255,250,235,0.95)";
  g.beginPath();
  g.arc(mx, my, 22, 0, TAU);
  g.fill();

  const tex = canvasTexture(THREE, canvas, { aniso: 4 });
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(1, 1);
  return tex;
}

function buildSkyline(THREE, seed) {
  const rand = mulberry32(seed);
  const W = 2048;
  const H = 512;
  const canvas = makeCanvas(W, H);
  const g = canvas.getContext("2d");
  g.clearRect(0, 0, W, H);
  let x = 0;
  while (x < W) {
    const w = 22 + rand() * 78;
    const h = 110 + rand() * 350;
    g.fillStyle = `rgb(${8 + rand() * 12},${10 + rand() * 14},${18 + rand() * 20})`;
    g.fillRect(x, H - h, w, h);
    for (let wy = H - h + 10; wy < H - 8; wy += 9) {
      for (let wx = x + 4; wx < x + w - 4; wx += 7) {
        if (rand() < 0.3) {
          g.fillStyle = rand() < 0.72 ? "rgba(255,214,158,0.85)" : "rgba(170,220,255,0.75)";
          g.fillRect(wx, wy, 2.6, 3.4);
        }
      }
    }
    x += w + 4 + rand() * 12;
  }
  const tex = canvasTexture(THREE, canvas, { aniso: 4 });
  tex.repeat.set(4, 1);
  return tex;
}

/* ================================================================ 레이아웃 */
export const CITY_LAYOUT = {
  roadX: [
    { x: 0, w: 26 },
    { x: -52, w: 15 },
    { x: 52, w: 15 },
    { x: -104, w: 13 },
    { x: 104, w: 13 }
  ],
  roadZ: [
    { z: 0, w: 26 },
    { z: -52, w: 15 },
    { z: 52, w: 15 },
    { z: -104, w: 13 },
    { z: 104, w: 13 }
  ],
  sealTower: { x: 28, z: 28, height: 30, size: 20 },
  plaza: { x0: -45, x1: -12, z0: -45, z1: -12 },
  groundSize: 900
};

function cellRanges(roads) {
  const edges = [];
  for (const road of roads) {
    const c = road.x !== undefined ? road.x : road.z;
    edges.push(c - road.w / 2, c + road.w / 2);
  }
  edges.sort((a, b) => a - b);
  const ranges = [];
  for (let i = 1; i < edges.length - 1; i += 2) {
    if (edges[i + 1] - edges[i] > 6) ranges.push([edges[i], edges[i + 1]]);
  }
  return ranges;
}

export function createTokyoCity(THREE, options = {}) {
  const quality = options.quality || "high";
  const isMobile = Boolean(options.mobile);
  const renderer = options.renderer || null;
  const tier = quality === "ultra" ? 3 : quality === "high" ? 2 : 1;
  const texSize = tier >= 3 ? 1024 : tier === 2 ? 1024 : 512;
  const facadeW = tier >= 2 ? 512 : 256;
  const facadeH = tier >= 2 ? 1024 : 512;
  const detailProps = tier >= 2;
  const density = tier >= 3 ? 1 : tier === 2 ? 0.85 : 0.6;

  const group = new THREE.Group();
  group.name = "tokyoCity";
  const colliders = [];
  const flickers = [];
  const blinkers = [];
  const billboards = [];
  const rand = mulberry32(20260122);
  const staticTargets = [];

  /* ------------------------------------------------------------- 재질 */
  const asphalt = buildAsphalt(THREE, 11, texSize);
  asphalt.map.repeat.set(5, 5);
  asphalt.roughnessMap.repeat.set(5, 5);
  asphalt.normalMap.repeat.set(5, 5);
  const roadMat = new THREE.MeshPhysicalMaterial({
    map: asphalt.map,
    roughnessMap: asphalt.roughnessMap,
    normalMap: asphalt.normalMap,
    normalScale: new THREE.Vector2(1.55, 1.55),
    color: 0xd0d7e2,
    roughness: 0.86,
    metalness: 0.16,
    clearcoat: 1.0,
    clearcoatRoughness: 0.1,
    clearcoatRoughnessMap: asphalt.roughnessMap,
    envMapIntensity: 2.65
  });

  const sidewalk = buildSidewalk(THREE, 21, texSize, "#3c4046");
  sidewalk.map.repeat.set(6, 6);
  sidewalk.roughnessMap.repeat.set(6, 6);
  sidewalk.normalMap.repeat.set(6, 6);
  const sidewalkMat = new THREE.MeshPhysicalMaterial({
    map: sidewalk.map,
    roughnessMap: sidewalk.roughnessMap,
    normalMap: sidewalk.normalMap,
    normalScale: new THREE.Vector2(1.35, 1.35),
    color: 0xa4acb9,
    roughness: 0.82,
    metalness: 0.12,
    clearcoat: 0.65,
    clearcoatRoughness: 0.24,
    envMapIntensity: 1.65
  });

  const concreteTex = buildSidewalk(THREE, 33, Math.min(texSize, 512), "#5b5f66");
  concreteTex.map.repeat.set(2, 2);
  const concreteMat = new THREE.MeshStandardMaterial({
    map: concreteTex.map,
    normalMap: concreteTex.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    color: 0x7c828d,
    roughness: 0.8,
    metalness: 0.08,
    envMapIntensity: 0.85
  });

  const roofMat = new THREE.MeshStandardMaterial({ color: 0x171a20, roughness: 0.92, metalness: 0.12 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x565f6d, roughness: 0.32, metalness: 0.88, envMapIntensity: 1.5 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x1e222a, roughness: 0.42, metalness: 0.78, envMapIntensity: 1.25 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x22303f,
    roughness: 0.06,
    metalness: 0.92,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 2.35
  });
  const glowLampMat = new THREE.MeshBasicMaterial({ color: 0xffe6b8, toneMapped: false });

  const facadeVariants = [];
  const facadeCount = tier >= 2 ? 8 : 5;
  for (let i = 0; i < facadeCount; i++) {
    const style = i % 4 === 0 ? "tower" : i % 3 === 0 ? "narrow" : "block";
    const tex = buildFacade(THREE, 300 + i * 37, style, facadeW, facadeH);
    facadeVariants.push(new THREE.MeshStandardMaterial({
      map: tex.map,
      emissiveMap: tex.emissiveMap,
      normalMap: tex.normalMap,
      normalScale: new THREE.Vector2(1.4, 1.4),
      emissive: 0xffffff,
      emissiveIntensity: 1.45,
      roughness: 0.48,
      metalness: 0.36,
      envMapIntensity: 1.75
    }));
  }

  const shopfrontMaps = [];
  for (let i = 0; i < 8; i++) shopfrontMaps.push(buildShopfront(THREE, 500 + i * 13));
  const signTextures = [];
  for (let i = 0; i < 14; i++) signTextures.push(buildSign(THREE, 700 + i * 19, true));
  for (let i = 0; i < 8; i++) signTextures.push(buildSign(THREE, 900 + i * 23, false));
  const billboardMaps = [buildBillboard(THREE, 3), buildBillboard(THREE, 9)];
  const vendingMaps = [buildVending(THREE, 1), buildVending(THREE, 2), buildVending(THREE, 4)];
  const norenMaps = [buildNoren(THREE, 1), buildNoren(THREE, 2), buildNoren(THREE, 3)];
  const glowMap = buildGlowGradient(THREE);

  const crosswalkMat = new THREE.MeshStandardMaterial({
    color: 0xd6dbe4, roughness: 0.62, metalness: 0.05, envMapIntensity: 0.5
  });
  const laneMat = new THREE.MeshStandardMaterial({ color: 0xc8cfda, roughness: 0.66, metalness: 0.05 });

  /* ---------------------------------------------------- 환경맵(반사) */
  let environment = null;
  if (renderer && THREE.PMREMGenerator) {
    try {
      const skyTex = buildSky(THREE);
      skyTex.mapping = THREE.EquirectangularReflectionMapping;
      const pmrem = new THREE.PMREMGenerator(renderer);
      pmrem.compileEquirectangularShader();
      const envRT = pmrem.fromEquirectangular(skyTex);
      environment = envRT.texture;
      pmrem.dispose();
      skyTex.dispose();
    } catch (err) {
      environment = null;
    }
  }

  /* --------------------------------------------------------- 지면/도로 */
  const groundAsphalt = buildAsphalt(THREE, 99, Math.min(texSize, 512));
  groundAsphalt.map.repeat.set(112, 112);
  groundAsphalt.roughnessMap.repeat.set(112, 112);
  groundAsphalt.normalMap.repeat.set(112, 112);
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(CITY_LAYOUT.groundSize, CITY_LAYOUT.groundSize),
    new THREE.MeshPhysicalMaterial({
      map: groundAsphalt.map,
      roughnessMap: groundAsphalt.roughnessMap,
      normalMap: groundAsphalt.normalMap,
      normalScale: new THREE.Vector2(1.25, 1.25),
      color: 0x8b939f,
      roughness: 0.9,
      metalness: 0.1,
      clearcoat: 0.82,
      clearcoatRoughness: 0.2,
      clearcoatRoughnessMap: groundAsphalt.roughnessMap,
      envMapIntensity: 1.85
    })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  ground.receiveShadow = true;
  group.add(ground);
  staticTargets.push(ground);

  function makeTiledPlane(w, d, tileSize = 9) {
    const geo = new THREE.PlaneGeometry(w, d, 1, 1);
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * (w / tileSize), uv.getY(i) * (d / tileSize));
    }
    uv.needsUpdate = true;
    return geo;
  }
  function addRoad(x, z, w, d) {
    const mesh = new THREE.Mesh(makeTiledPlane(w, d, 8), roadMat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.012, z);
    mesh.receiveShadow = true;
    group.add(mesh);
    staticTargets.push(mesh);
    return mesh;
  }
  for (const road of CITY_LAYOUT.roadX) addRoad(road.x, 0, road.w, 330);
  for (const road of CITY_LAYOUT.roadZ) addRoad(0, road.z, 330, road.w);

  /* ------------------------------------------------------- 노면 마킹 */
  const laneGeo = new THREE.PlaneGeometry(0.4, 3.6);
  const laneTransforms = [];
  const pushPlane = (arr, x, y, z, rotX, rotZ, sx, sy) => {
    const t = new THREE.Object3D();
    t.position.set(x, y, z);
    t.rotation.x = rotX;
    t.rotation.z = rotZ;
    t.scale.set(sx, sy, 1);
    t.updateMatrix();
    arr.push(t.matrix.clone());
  };
  for (const road of CITY_LAYOUT.roadX) {
    for (const off of [-road.w / 4, road.w / 4]) {
      for (let p = -160; p < 160; p += 7.2) {
        if (Math.abs(p) < 16) continue;
        pushPlane(laneTransforms, p, 0.03, road.x + off, -Math.PI / 2, Math.PI / 2, 1, 1);
      }
    }
  }
  for (const road of CITY_LAYOUT.roadZ) {
    for (const off of [-road.w / 4, road.w / 4]) {
      for (let p = -160; p < 160; p += 7.2) {
        if (Math.abs(p) < 16) continue;
        pushPlane(laneTransforms, road.z + off, 0.03, p, -Math.PI / 2, 0, 1, 1);
      }
    }
  }
  const laneMesh = new THREE.InstancedMesh(laneGeo, laneMat, laneTransforms.length);
  laneTransforms.forEach((m, i) => laneMesh.setMatrixAt(i, m));
  laneMesh.instanceMatrix.needsUpdate = true;
  group.add(laneMesh);
  staticTargets.push(laneMesh);

  const stripeGeo = new THREE.PlaneGeometry(0.9, 5.6);
  const stripeTransforms = [];
  const addCrosswalk = (cx, cz, alongX, span) => {
    for (let i = -span; i <= span; i++) {
      if (alongX) pushPlane(stripeTransforms, cx + i * 1.85, 0.032, cz, -Math.PI / 2, Math.PI / 2, 1, 1);
      else pushPlane(stripeTransforms, cx, 0.032, cz + i * 1.85, -Math.PI / 2, 0, 1, 1);
    }
  };
  addCrosswalk(0, -14.6, true, 7);
  addCrosswalk(0, 14.6, true, 7);
  addCrosswalk(-14.6, 0, false, 7);
  addCrosswalk(14.6, 0, false, 7);
  const diagGeo = new THREE.PlaneGeometry(0.9, 9);
  for (const s of [-1, 1]) {
    for (let i = -3; i <= 3; i++) {
      pushPlane(stripeTransforms, i * 2.0, 0.034, i * 2.0 * s, -Math.PI / 2, (Math.PI / 4) * s, 1, 1.05);
    }
  }
  addCrosswalk(-52, 0, true, 4);
  addCrosswalk(52, 0, true, 4);
  addCrosswalk(0, -52, false, 4);
  addCrosswalk(0, 52, false, 4);
  const stripeMesh = new THREE.InstancedMesh(stripeGeo, crosswalkMat, stripeTransforms.length);
  stripeTransforms.forEach((m, i) => stripeMesh.setMatrixAt(i, m));
  stripeMesh.instanceMatrix.needsUpdate = true;
  group.add(stripeMesh);
  staticTargets.push(stripeMesh);

  // 정지선 + 유도선
  const stopLineMat = new THREE.MeshStandardMaterial({ color: 0xd9dee7, roughness: 0.6 });
  for (const [x, z, w, d] of [[0, -17.4, 24, 0.8], [0, 17.4, 24, 0.8], [-17.4, 0, 0.8, 24], [17.4, 0, 0.8, 24]]) {
    const bar = new THREE.Mesh(new THREE.PlaneGeometry(w, d), stopLineMat);
    bar.rotation.x = -Math.PI / 2;
    bar.position.set(x, 0.033, z);
    group.add(bar);
    staticTargets.push(bar);
  }

  /* ------------------------------------------------------------ 맨홀 */
  const manholeGeo = new THREE.CircleGeometry(0.6, 16);
  const manholeMat = new THREE.MeshStandardMaterial({ color: 0x24282e, roughness: 0.62, metalness: 0.7 });
  const manholeTransforms = [];
  for (let i = 0; i < Math.round(44 * density); i++) {
    const onX = rand() > 0.5;
    const cx = (Math.floor(rand() * 5) - 2) * 52 + (rand() - 0.5) * 12;
    if (onX) pushPlane(manholeTransforms, (rand() - 0.5) * 300, 0.028, cx, -Math.PI / 2, 0, 1, 1);
    else pushPlane(manholeTransforms, cx, 0.028, (rand() - 0.5) * 300, -Math.PI / 2, 0, 1, 1);
  }
  const manholeMesh = new THREE.InstancedMesh(manholeGeo, manholeMat, manholeTransforms.length);
  manholeTransforms.forEach((m, i) => manholeMesh.setMatrixAt(i, m));
  manholeMesh.instanceMatrix.needsUpdate = true;
  group.add(manholeMesh);
  staticTargets.push(manholeMesh);

  /* ------------------------------------------------------ 인스턴스 버퍼 */
  const acTransforms = [];
  const tankTransforms = [];
  const balconyTransforms = [];
  const wallAcTransforms = [];
  const bollardTransforms = [];
  const reflectionTransforms = [];
    const signHalos = []; // {x,y,z,color}

  const acGeo = new THREE.BoxGeometry(1.5, 0.95, 0.85);
  const tankGeo = new THREE.CylinderGeometry(1.1, 1.1, 1.9, 12);
  const antennaGeo = new THREE.CylinderGeometry(0.06, 0.09, 7.5, 6);
  const balconyGeo = new THREE.BoxGeometry(1, 0.12, 0.9);
  const wallAcGeo = new THREE.BoxGeometry(0.9, 0.7, 0.5);

  const tmpObj = new THREE.Object3D();

  /* ------------------------------------------------------------- 빌딩 */
  function addBuilding({ x, z, w, d, h, facing, detail = 1, forceVariant = null }) {
    const variant = forceVariant !== null ? facadeVariants[forceVariant % facadeVariants.length] : facadeVariants[Math.floor(rand() * facadeVariants.length)];
    const mats = [variant, variant, roofMat, roofMat, variant, variant];

    // 상층부를 살짝 안쪽으로 물린 2단 구성(실제 도쿄 빌딩 느낌)
    const tiered = detail > 0 && h > 18 && rand() < 0.62;
    const lowerH = tiered ? h * (0.58 + rand() * 0.14) : h;
    const lowerW = w;
    const lowerD = d;
    const box = new THREE.Mesh(new THREE.BoxGeometry(lowerW, lowerH, lowerD), mats);
    box.position.set(x, lowerH / 2 + 0.18, z);
    box.receiveShadow = true;
    group.add(box);
    staticTargets.push(box);

    if (tiered) {
      const upperW = w * (0.72 + rand() * 0.16);
      const upperD = d * (0.72 + rand() * 0.16);
      const upperH = h - lowerH;
      const upper = new THREE.Mesh(new THREE.BoxGeometry(upperW, upperH, upperD), mats);
      upper.position.set(x + (rand() - 0.5) * (w - upperW) * 0.6, lowerH + upperH / 2 + 0.18, z + (rand() - 0.5) * (d - upperD) * 0.6);
      upper.receiveShadow = true;
      group.add(upper);
      staticTargets.push(upper);
      // 파라펫
      const parapet = new THREE.Mesh(new THREE.BoxGeometry(upperW + 0.3, 0.6, upperD + 0.3), roofMat);
      parapet.position.set(upper.position.x, lowerH + upperH + 0.2, upper.position.z);
      group.add(parapet);
      staticTargets.push(parapet);
    }

    colliders.push({
      minX: x - w / 2, maxX: x + w / 2,
      minZ: z - d / 2, maxZ: z + d / 2,
      height: h
    });

    const dir = { x: 0, z: 0 };
    if (facing === "north") dir.z = -1;
    else if (facing === "south") dir.z = 1;
    else if (facing === "west") dir.x = -1;
    else dir.x = 1;
    const frontOffset = facing === "north" || facing === "south" ? d / 2 : w / 2;
    const frontX = x + dir.x * (frontOffset + 0.07);
    const frontZ = z + dir.z * (frontOffset + 0.07);
    const frontW = facing === "north" || facing === "south" ? w : d;
    const rotY = facing === "north" ? Math.PI : facing === "south" ? 0 : facing === "west" ? -Math.PI / 2 : Math.PI / 2;

    if (detail > 0) {
      // 1층 쇼윈도
      const shop = new THREE.Mesh(
        new THREE.PlaneGeometry(frontW * 0.95, 5.8),
        new THREE.MeshBasicMaterial({ map: shopfrontMaps[Math.floor(rand() * shopfrontMaps.length)], toneMapped: false })
      );
      shop.position.set(frontX, 3.05, frontZ);
      shop.rotation.y = rotY;
      group.add(shop);
      staticTargets.push(shop);

      // 차양
      const awningColor = [0x6d1c22, 0x1b3358, 0x1f4a32, 0x352c47, 0x2a2a30][Math.floor(rand() * 5)];
      const awning = new THREE.Mesh(
        new THREE.BoxGeometry(frontW * 0.92, 0.16, 1.6),
        new THREE.MeshStandardMaterial({ color: awningColor, roughness: 0.78, metalness: 0.05 })
      );
      awning.position.set(frontX + dir.x * 0.8, 6.1, frontZ + dir.z * 0.8);
      awning.rotation.y = facing === "north" || facing === "south" ? 0 : Math.PI / 2;
      group.add(awning);
      staticTargets.push(awning);

      // 노렌(천)
      if (rand() < 0.34) {
        const noren = new THREE.Mesh(
          new THREE.PlaneGeometry(Math.min(frontW * 0.5, 4.2), 1.1),
          new THREE.MeshStandardMaterial({
            map: norenMaps[Math.floor(rand() * norenMaps.length)],
            roughness: 0.95,
            metalness: 0,
            side: THREE.DoubleSide
          })
        );
        noren.position.set(frontX + dir.x * 1.55, 5.35, frontZ + dir.z * 1.55);
        noren.rotation.y = rotY;
        group.add(noren);
        staticTargets.push(noren);
      }

      // 네온 세로 간판
      if (rand() < 0.66) {
        const sign = signTextures[Math.floor(rand() * signTextures.length)];
        const signMat = new THREE.MeshBasicMaterial({
          map: sign.texture,
          toneMapped: false,
          transparent: true,
          side: THREE.DoubleSide
        });
        const signH = 5 + rand() * 8;
        const plate = new THREE.Mesh(new THREE.PlaneGeometry(1.4, signH), signMat);
        const sideOffset = frontW * (0.24 + rand() * 0.22);
        const signY = 8 + rand() * 7;
        if (facing === "north" || facing === "south") {
          plate.position.set(x + (rand() > 0.5 ? 1 : -1) * sideOffset, signY, frontZ + dir.z * 1.0);
          plate.rotation.y = rotY;
        } else {
          plate.position.set(frontX + dir.x * 1.0, signY, z + (rand() > 0.5 ? 1 : -1) * sideOffset);
          plate.rotation.y = rotY;
        }
        group.add(plate);
        staticTargets.push(plate);
        flickers.push({ material: signMat, base: 1, seed: rand() * 100, speed: 2 + rand() * 8, kind: "sign" });

        // 간판 뒤 아크릴 판(두께감)
        const back = new THREE.Mesh(new THREE.BoxGeometry(0.12, signH * 1.02, 1.45), darkMetalMat);
        back.position.copy(plate.position);
        back.position.x += Math.cos(rotY) * 0.08;
        back.rotation.y = rotY;
        group.add(back);
        staticTargets.push(back);

        // 젖은 노면 반사광
        const color = new THREE.Color(sign.color);
        reflectionTransforms.push({ x: plate.position.x, z: plate.position.z + dir.z * 3.4, rot: rotY, sx: 2.6, sz: 9, color });
        signHalos.push({ x: plate.position.x, y: signY, z: plate.position.z, color, size: 5.5 });
      }

      // 벽면 실외기
      if (detailProps && rand() < 0.5) {
        const count = 1 + Math.floor(rand() * 3);
        for (let i = 0; i < count; i++) {
          const ox = (rand() - 0.5) * frontW * 0.7;
          const oy = 8 + rand() * Math.max(2, h - 10);
          tmpObj.position.set(
            frontX + dir.x * 0.45 + (facing === "north" || facing === "south" ? ox : 0),
            oy,
            frontZ + dir.z * 0.45 + (facing === "north" || facing === "south" ? 0 : ox)
          );
          tmpObj.rotation.set(0, rotY, 0);
          tmpObj.updateMatrix();
          wallAcTransforms.push(tmpObj.matrix.clone());
        }
      }

      // 발코니 난간
      if (detailProps && (facing === "north" || facing === "south")) {
        if (rand() < 0.4) {
          const floors = Math.floor((h - 8) / 3.4);
          for (let f = 1; f < floors; f++) {
            tmpObj.position.set(x, 6.8 + f * 3.4, frontZ + dir.z * 0.5);
            tmpObj.rotation.set(0, 0, 0);
            tmpObj.scale.set(frontW * 0.82, 1, 1);
            tmpObj.updateMatrix();
            balconyTransforms.push(tmpObj.matrix.clone());
          }
          tmpObj.scale.set(1, 1, 1);
        }
      }
    }

    // 옥상 설비
    if (h > 8) {
      const acCount = 1 + Math.floor(rand() * 3);
      for (let i = 0; i < acCount; i++) {
        tmpObj.position.set(x + (rand() - 0.5) * (w - 3), h + 0.65, z + (rand() - 0.5) * (d - 3));
        tmpObj.rotation.set(0, rand() * TAU, 0);
        tmpObj.scale.set(1, 1, 1);
        tmpObj.updateMatrix();
        acTransforms.push(tmpObj.matrix.clone());
      }
      if (rand() < 0.55 && w > 8 && d > 8) {
        tmpObj.position.set(x + (rand() - 0.5) * (w - 5), h + 1.15, z + (rand() - 0.5) * (d - 5));
        tmpObj.rotation.set(0, rand() * TAU, 0);
        tmpObj.updateMatrix();
        tankTransforms.push(tmpObj.matrix.clone());
      }
      if (rand() < 0.6) {
        const ant = new THREE.Mesh(antennaGeo, metalMat);
        ant.position.set(x + (rand() - 0.5) * (w - 2), h + 3.9, z + (rand() - 0.5) * (d - 2));
        group.add(ant);
        staticTargets.push(ant);
        if (rand() < 0.7) {
          const warn = new THREE.Mesh(
            new THREE.SphereGeometry(0.17, 8, 8),
            new THREE.MeshBasicMaterial({ color: 0xff2b2b, toneMapped: false })
          );
          warn.position.copy(ant.position).setY(h + 7.7);
          group.add(warn);
          staticTargets.push(warn);
          blinkers.push({ mesh: warn, seed: rand() * 10, speed: 1.1 + rand() * 1.8 });
        }
      }
      if (detail > 0 && h > 16 && rand() < 0.34) {
        const tex = billboardMaps[Math.floor(rand() * billboardMaps.length)].clone();
        tex.needsUpdate = true;
        tex.wrapS = THREE.RepeatWrapping;
        const bbMat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
        const bw = Math.min(w * 0.9, 13);
        const bb = new THREE.Mesh(new THREE.PlaneGeometry(bw, bw * 0.5), bbMat);
        if (facing === "north" || facing === "south") {
          bb.position.set(x, h - 5.5, frontZ + dir.z * 1.15);
        } else {
          bb.position.set(frontX + dir.x * 1.15, h - 5.5, z);
        }
        bb.rotation.y = rotY;
        group.add(bb);
        staticTargets.push(bb);
        billboards.push({ texture: tex, speed: 0.02 + rand() * 0.05 });
        signHalos.push({ x: bb.position.x, y: bb.position.y, z: bb.position.z, color: new THREE.Color(0x8f6bff), size: 9 });
      }
    }
  }

  /* 셀(블록) 생성 */
  const xRanges = cellRanges(CITY_LAYOUT.roadX);
  const zRanges = cellRanges(CITY_LAYOUT.roadZ);
  const plaza = CITY_LAYOUT.plaza;
  const isPlazaCell = (x0, z0) => Math.abs(x0 - plaza.x0) < 1 && Math.abs(z0 - plaza.z0) < 1;
  const isShrineCell = (x0, x1, z0, z1) => {
    const t = CITY_LAYOUT.sealTower;
    return t.x > x0 && t.x < x1 && t.z > z0 && t.z < z1;
  };

  function sidewalkPad(x0, x1, z0, z1) {
    const w = x1 - x0;
    const d = z1 - z0;
    const pad = new THREE.Mesh(new THREE.BoxGeometry(w, 0.18, d), sidewalkMat);
    pad.position.set((x0 + x1) / 2, 0.09, (z0 + z1) / 2);
    pad.receiveShadow = true;
    group.add(pad);
    staticTargets.push(pad);
    // 연석
    const curbMat = new THREE.MeshStandardMaterial({ color: 0x8b9199, roughness: 0.8 });
    const curbY = 0.11;
    for (const [cx, cz, cw, cd] of [
      [(x0 + x1) / 2, z0, w, 0.35],
      [(x0 + x1) / 2, z1, w, 0.35],
      [x0, (z0 + z1) / 2, 0.35, d],
      [x1, (z0 + z1) / 2, 0.35, d]
    ]) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(cw, 0.22, cd), curbMat);
      curb.position.set(cx, curbY, cz);
      group.add(curb);
      staticTargets.push(curb);
    }
  }

  function fillEdge(x0, x1, z0, z1, side, detail) {
    const horizontal = side === "north" || side === "south";
    const edgeLen = horizontal ? x1 - x0 : z1 - z0;
    const inset = 7;
    const usable = edgeLen - inset * 2;
    if (usable < 10) return;
    const count = Math.max(1, Math.round(usable / (16 / density)));
    const slot = usable / count;
    for (let i = 0; i < count; i++) {
      const w = slot - 1.2 - rand() * 1.6;
      const d = 9 + rand() * 6;
      const h = 9 + Math.pow(rand(), 1.8) * 38 + (rand() < 0.14 ? 26 : 0);
      const along = (horizontal ? x0 : z0) + inset + slot * (i + 0.5);
      let x;
      let z;
      if (side === "north") {
        x = along;
        z = z0 + d / 2 + 1.4;
      } else if (side === "south") {
        x = along;
        z = z1 - d / 2 - 1.4;
      } else if (side === "west") {
        x = x0 + d / 2 + 1.4;
        z = along;
      } else {
        x = x1 - d / 2 - 1.4;
        z = along;
      }
      addBuilding({ x, z, w: horizontal ? w : d, d: horizontal ? d : w, h, facing: side, detail });
    }
  }

  for (const [x0, x1] of xRanges) {
    for (const [z0, z1] of zRanges) {
      const skip = isPlazaCell(x0, z0) || isShrineCell(x0, x1, z0, z1);
      sidewalkPad(x0, x1, z0, z1);
      if (skip) continue;
      const dist = Math.hypot((x0 + x1) / 2, (z0 + z1) / 2);
      const detail = dist < 100 ? 1 : 0;
      fillEdge(x0, x1, z0, z1, "north", detail);
      fillEdge(x0, x1, z0, z1, "south", detail);
      fillEdge(x0, x1, z0, z1, "west", detail);
      fillEdge(x0, x1, z0, z1, "east", detail);
    }
  }

  /* 외곽 블록 */
  const outerBlocks = [
    [-200, -112, -200, -112], [-100, 100, -210, -112], [112, 200, -200, -112],
    [-200, -112, 112, 210], [-200, -112, -100, 100], [112, 200, 112, 210],
    [-100, 100, 210, 275], [-200, -112, 210, 275], [112, 200, 210, 275]
  ];
  for (const [x0, x1, z0, z1] of outerBlocks) {
    for (let i = 0; i < Math.round(7 * density); i++) {
      const w = 14 + rand() * 18;
      const d = 14 + rand() * 18;
      const h = 18 + rand() * 62;
      const x = x0 + rand() * (x1 - x0 - w) + w / 2;
      const z = z0 + rand() * (z1 - z0 - d) + d / 2;
      const variant = facadeVariants[Math.floor(rand() * facadeVariants.length)];
      const farMat = variant.clone();
      farMat.color = new THREE.Color(0x6b7280);
      farMat.emissiveIntensity = 0.55;
      const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [farMat, farMat, roofMat, roofMat, farMat, farMat]);
      box.position.set(x, h / 2, z);
      group.add(box);
      staticTargets.push(box);
      colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, height: h });
    }
  }

  /* 봉인 사당 + 탑 */
  (function buildSealShrine() {
    const { x, z, height, size } = CITY_LAYOUT.sealTower;
    const towerW = size;

    const gravelSide = buildSidewalk(THREE, 88, 512, "#6d6a63");
    gravelSide.map.repeat.set(14, 14);
    const gravel = new THREE.Mesh(
      new THREE.PlaneGeometry(31, 31),
      new THREE.MeshStandardMaterial({
        map: gravelSide.map,
        normalMap: gravelSide.normalMap,
        color: 0x8a8578,
        roughness: 0.98
      })
    );
    gravel.rotation.x = -Math.PI / 2;
    gravel.position.set(x, 0.21, z);
    group.add(gravel);
    staticTargets.push(gravel);

    const tower = new THREE.Mesh(
      new THREE.BoxGeometry(towerW, height, towerW),
      [facadeVariants[2], facadeVariants[2], roofMat, roofMat, facadeVariants[2], facadeVariants[2]]
    );
    tower.position.set(x, height / 2 + 0.18, z);
    group.add(tower);
    staticTargets.push(tower);
    colliders.push({ minX: x - towerW / 2, maxX: x + towerW / 2, minZ: z - towerW / 2, maxZ: z + towerW / 2, height });

    const deck = new THREE.Mesh(new THREE.BoxGeometry(towerW + 3.4, 1.2, towerW + 3.4), roofMat);
    deck.position.set(x, height + 0.8, z);
    group.add(deck);
    staticTargets.push(deck);

    const roofDark = new THREE.MeshStandardMaterial({ color: 0x121419, roughness: 0.72, metalness: 0.2 });
    for (let i = 0; i < 3; i++) {
      const tierRoof = new THREE.Mesh(new THREE.ConeGeometry(towerW * (0.74 - i * 0.17), 3.4, 4), roofDark);
      tierRoof.rotation.y = Math.PI / 4;
      tierRoof.position.set(x, height + 3.4 + i * 2.5, z);
      group.add(tierRoof);
      staticTargets.push(tierRoof);
    }

    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x77201d, roughness: 0.62, emissive: 0x2c0505, emissiveIntensity: 0.7 });
    for (const [ox, oz] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.46, 6, 10), pillarMat);
      pillar.position.set(x + ox * (towerW / 2 - 1.6), height + 4.6, z + oz * (towerW / 2 - 1.6));
      group.add(pillar);
      staticTargets.push(pillar);
    }

    const sealGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(towerW * 0.82, towerW * 0.82),
      new THREE.MeshBasicMaterial({
        map: signTextures[0].texture,
        color: 0xff2f2f,
        transparent: true,
        opacity: 0.24,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false
      })
    );
    sealGlow.rotation.x = -Math.PI / 2;
    sealGlow.position.set(x, height + 1.45, z);
    group.add(sealGlow);
    flickers.push({ material: sealGlow.material, base: 0.24, seed: 3, speed: 1.9, kind: "seal" });

    const wallMat = new THREE.MeshStandardMaterial({ color: 0x27272c, roughness: 0.88 });
    const len = 31;
    for (const [wx, wz, ww, wd] of [
      [x, z - len / 2, len, 0.5], [x, z + len / 2, len, 0.5],
      [x - len / 2, z, 0.5, len], [x + len / 2, z, 0.5, len]
    ]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(ww, 2.4, wd), wallMat);
      wall.position.set(wx, 1.4, wz);
      group.add(wall);
      staticTargets.push(wall);
      colliders.push({ minX: wx - ww / 2, maxX: wx + ww / 2, minZ: wz - wd / 2, maxZ: wz + wd / 2, height: 2.4, low: true });
    }

    const toriiMat = new THREE.MeshStandardMaterial({ color: 0x8f1d1d, roughness: 0.55, emissive: 0x2a0606, emissiveIntensity: 0.8 });
    const torii = new THREE.Group();
    for (const ox of [-3.2, 3.2]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.4, 7, 10), toriiMat);
      post.position.set(ox, 3.5, 0);
      torii.add(post);
    }
    const top = new THREE.Mesh(new THREE.BoxGeometry(9.8, 0.55, 0.75), toriiMat);
    top.position.set(0, 7.15, 0);
    const mid = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.4, 0.55), toriiMat);
    mid.position.set(0, 6.1, 0);
    torii.add(top, mid);
    torii.position.set(x, 0.2, z - len / 2 - 1.8);
    group.add(torii);
    staticTargets.push(torii);

    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x66625b, roughness: 0.95 });
    for (const ox of [-9, 9]) {
      const lantern = new THREE.Group();
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.64, 0.5, 8), stoneMat);
      base.position.y = 0.25;
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 2.1, 8), stoneMat);
      shaft.position.y = 1.5;
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.6, 6), stoneMat);
      cap.position.y = 2.85;
      const light = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffb15e, toneMapped: false }));
      light.position.y = 2.3;
      lantern.add(base, shaft, cap, light);
      lantern.position.set(x + ox, 0.2, z - len / 2 + 1.2);
      group.add(lantern);
      staticTargets.push(lantern);
      flickers.push({ material: light.material, base: 1, seed: ox, speed: 4.4, kind: "seal" });
    }
  })();

  /* 안전 광장 */
  (function buildPlaza() {
    const cx = (plaza.x0 + plaza.x1) / 2;
    const cz = (plaza.z0 + plaza.z1) / 2;
    const brick = buildSidewalk(THREE, 44, 512, "#6d5044");
    brick.map.repeat.set(10, 10);
    brick.normalMap.repeat.set(10, 10);
    const pad = new THREE.Mesh(
      new THREE.PlaneGeometry(plaza.x1 - plaza.x0 - 1.5, plaza.z1 - plaza.z0 - 1.5),
      new THREE.MeshStandardMaterial({
        map: brick.map,
        normalMap: brick.normalMap,
        normalScale: new THREE.Vector2(0.6, 0.6),
        color: 0xa8795e,
        roughness: 0.9,
        metalness: 0.05
      })
    );
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(cx, 0.2, cz);
    group.add(pad);
    staticTargets.push(pad);

    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x33261d, roughness: 0.95 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x1b2f22, roughness: 0.92, emissive: 0x060f0a, emissiveIntensity: 0.3 });
    for (const [tx, tz] of [[-41, -16], [-41, -41], [-16, -41], [-15.5, -16]]) {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.4, 4.4, 7), trunkMat);
      trunk.position.set(tx, 2.3, tz);
      trunk.castShadow = true;
      group.add(trunk);
      staticTargets.push(trunk);
      for (let i = 0; i < 3; i++) {
        const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(1.7 + i * 0.35, 1), leafMat);
        leaf.position.set(tx + (rand() - 0.5) * 1.4, 4.5 + i * 0.75, tz + (rand() - 0.5) * 1.4);
        leaf.castShadow = true;
        group.add(leaf);
        staticTargets.push(leaf);
      }
    }

    const benchMat = new THREE.MeshStandardMaterial({ color: 0x463526, roughness: 0.86 });
    for (const [bx, bz, rot] of [[-36, -21, 0], [-21, -36, Math.PI / 2], [-36, -36, Math.PI]]) {
      const bench = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.18, 0.9), benchMat);
      bench.position.set(bx, 0.72, bz);
      bench.rotation.y = rot;
      group.add(bench);
      staticTargets.push(bench);
      for (const off of [-1.3, 1.3]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.55, 0.7), darkMetalMat);
        leg.position.set(bx + Math.cos(rot) * off, 0.45, bz - Math.sin(rot) * off);
        group.add(leg);
        staticTargets.push(leg);
      }
    }

    // 광장 가로등 4기(따뜻한 나트륨 + 부드러운 볼류메트릭 빛기둥 + 지면 반사 글로우)
    const coneCanvas = makeCanvas(64, 256);
    const cg = coneCanvas.getContext("2d");
    const cGrad = cg.createLinearGradient(0, 0, 0, 256);
    cGrad.addColorStop(0, "rgba(255, 224, 165, 0.42)");
    cGrad.addColorStop(0.35, "rgba(255, 200, 130, 0.14)");
    cGrad.addColorStop(0.85, "rgba(255, 180, 100, 0.03)");
    cGrad.addColorStop(1, "rgba(255, 180, 100, 0)");
    cg.fillStyle = cGrad;
    cg.fillRect(0, 0, 64, 256);
    const coneTex = canvasTexture(THREE, coneCanvas, { aniso: 2 });
    coneTex.wrapS = THREE.ClampToEdgeWrapping;
    coneTex.wrapT = THREE.ClampToEdgeWrapping;
    const coneMat = new THREE.MeshBasicMaterial({
      map: coneTex,
      transparent: true,
      opacity: 0.26,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    for (const [lx, lz] of [[-40, -14], [-14, -40], [-40, -40], [-14, -14]]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 4.6, 8), darkMetalMat);
      pole.position.set(lx, 2.3, lz);
      group.add(pole);
      staticTargets.push(pole);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 10), new THREE.MeshBasicMaterial({ color: 0xffe2ae, toneMapped: false }));
      head.position.set(lx, 4.7, lz);
      group.add(head);
      staticTargets.push(head);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(2.8, 4.6, 18, 1, true), coneMat);
      cone.position.set(lx, 2.35, lz);
      group.add(cone);
      staticTargets.push(cone);
      const puddleGlow = new THREE.Mesh(
        new THREE.PlaneGeometry(6.8, 6.8),
        new THREE.MeshBasicMaterial({
          map: glowMap,
          color: 0xffbe6b,
          transparent: true,
          opacity: 0.34,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      puddleGlow.rotation.x = -Math.PI / 2;
      puddleGlow.position.set(lx, 0.02, lz);
      group.add(puddleGlow);
      staticTargets.push(puddleGlow);
    }
  })();

  /* ------------------------------------- 교차로 붉은 네온 클러스터(시부야) */
  (function buildCrossingNeon() {
    const redSigns = [];
    for (let i = 0; i < 6; i++) redSigns.push(buildSign(THREE, 4100 + i * 31, i % 3 !== 0, 0));
    const placements = [
      [-17.5, 9.5, -17.5, Math.PI * 0.25], [17.5, 12.5, -17.5, -Math.PI * 0.25],
      [-17.5, 15.5, 17.5, Math.PI * 0.75], [17.5, 8.5, 17.5, -Math.PI * 0.75],
      [-16.2, 6.4, -3.2, Math.PI / 2], [16.2, 7.2, 3.4, -Math.PI / 2]
    ];
    placements.forEach(([x, y, z, rot], i) => {
      const sign = redSigns[i % redSigns.length];
      const h = 5 + (i % 3) * 2.4;
      const w = i % 3 === 0 ? h : 1.5;
      const mat = new THREE.MeshBasicMaterial({
        map: sign.texture,
        toneMapped: false,
        transparent: true,
        side: THREE.DoubleSide
      });
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      plate.position.set(x, y, z);
      plate.rotation.y = rot;
      group.add(plate);
      staticTargets.push(plate);
      flickers.push({ material: mat, base: 1, seed: i * 3.7, speed: 3 + i, kind: "sign" });

      const color = new THREE.Color("#ff2436");
      reflectionTransforms.push({ x: x * 0.82, z: z * 0.82, rot, sx: 3.4, sz: 13, color });
      signHalos.push({ x, y, z, color, size: 8 });
      // 사각 프레임(아크릴 판 느낌)
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.1, h * 1.03, w * 1.03), darkMetalMat);
      frame.position.copy(plate.position);
      frame.position.x += Math.cos(rot) * 0.07;
      frame.rotation.y = rot;
      group.add(frame);
      staticTargets.push(frame);
    });
    // 교차로 노면 붉은 반사(가산)
    const wash = new THREE.Mesh(
      new THREE.PlaneGeometry(46, 46),
      new THREE.MeshBasicMaterial({
        map: makeCrossGlow(THREE),
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false
      })
    );
    wash.rotation.x = -Math.PI / 2;
    wash.position.set(0, 0.05, 0);
    group.add(wash);
    staticTargets.push(wash);
  })();

  /* --------------------------------------------------- 인스턴스 커밋 */
  function commitInstances(geo, mat, transforms, castShadow = false) {
    if (!transforms.length) return null;
    const mesh = new THREE.InstancedMesh(geo, mat, transforms.length);
    transforms.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = castShadow;
    group.add(mesh);
    staticTargets.push(mesh);
    return mesh;
  }
  commitInstances(acGeo, darkMetalMat, acTransforms);
  commitInstances(tankGeo, metalMat, tankTransforms);
  if (balconyTransforms.length) commitInstances(balconyGeo, darkMetalMat, balconyTransforms);
  if (wallAcTransforms.length) commitInstances(wallAcGeo, metalMat, wallAcTransforms);

  /* --------------------------------------------------- 가로등(나트륨) */
  const lampPoleGeo = new THREE.CylinderGeometry(0.1, 0.14, 8.6, 7);
  const lampHeadGeo = new THREE.BoxGeometry(1.6, 0.2, 0.7);
  const lampPoleM = [];
  const lampHeadM = [];
  const lampPositions = [];
  const streetLampSpacing = tier >= 2 ? 22 : 34;
  for (const road of CITY_LAYOUT.roadX) {
    for (let p = -150; p <= 150; p += streetLampSpacing) {
      for (const side of [-1, 1]) {
        if (Math.abs(p) < 18) continue;
        const x = road.x + side * (road.w / 2 + 1.4);
        tmpObj.position.set(x, 4.3, p);
        tmpObj.rotation.set(0, 0, 0);
        tmpObj.scale.set(1, 1, 1);
        tmpObj.updateMatrix();
        lampPoleM.push(tmpObj.matrix.clone());
        tmpObj.position.set(x - side * 0.65, 8.4, p);
        tmpObj.updateMatrix();
        lampHeadM.push(tmpObj.matrix.clone());
        lampPositions.push(new THREE.Vector3(x - side * 0.65, 8.3, p));
      }
    }
  }
  for (const road of CITY_LAYOUT.roadZ) {
    for (let p = -150; p <= 150; p += streetLampSpacing) {
      for (const side of [-1, 1]) {
        if (Math.abs(p) < 18) continue;
        const z = road.z + side * (road.w / 2 + 1.4);
        tmpObj.position.set(p, 4.3, z);
        tmpObj.rotation.set(0, 0, 0);
        tmpObj.updateMatrix();
        lampPoleM.push(tmpObj.matrix.clone());
        tmpObj.position.set(p, 8.4, z - side * 0.65);
        tmpObj.updateMatrix();
        lampHeadM.push(tmpObj.matrix.clone());
        lampPositions.push(new THREE.Vector3(p, 8.3, z - side * 0.65));
      }
    }
  }
  commitInstances(lampPoleGeo, darkMetalMat, lampPoleM);
  commitInstances(lampHeadGeo, glowLampMat, lampHeadM);

  /* 가로등/간판 헤일로 — 포인트 1드로우콜 */
  (function buildHalos() {
    const positions = [];
    const sizes = [];
    const colors = [];
    for (const p of lampPositions) {
      positions.push(p.x, p.y, p.z);
      sizes.push(3.6);
      colors.push(1.0, 0.78, 0.48);
    }
    for (const s of signHalos) {
      positions.push(s.x, s.y, s.z);
      sizes.push(s.size);
      colors.push(s.color.r, s.color.g, s.color.b);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("aSize", new THREE.Float32BufferAttribute(sizes, 1));
    geo.setAttribute("aColor", new THREE.Float32BufferAttribute(colors, 3));
    const mat = new THREE.ShaderMaterial({
      uniforms: { uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) } },
      vertexShader: `
        attribute float aSize;
        attribute vec3 aColor;
        varying vec3 vColor;
        uniform float uPixelRatio;
        void main() {
          vColor = aColor;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * uPixelRatio * (30.0 / max(1.0, -mv.z));
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        void main() {
          vec2 d = gl_PointCoord - vec2(0.5);
          float r = length(d);
          float a = smoothstep(0.5, 0.0, r);
          a = pow(a, 2.2) * 0.5;
          gl_FragColor = vec4(vColor, a);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    group.add(points);
  })();

  /* 젖은 노면 네온 반사(인스턴스, 색상별) */
  if (reflectionTransforms.length) {
    const geo = new THREE.PlaneGeometry(1, 1);
    const mat = new THREE.MeshBasicMaterial({
      map: glowMap,
      transparent: true,
      opacity: 0.5,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false
    });
    const mesh = new THREE.InstancedMesh(geo, mat, reflectionTransforms.length);
    reflectionTransforms.forEach((r, i) => {
      tmpObj.position.set(r.x, 0.045, r.z);
      tmpObj.rotation.set(-Math.PI / 2, 0, r.rot);
      tmpObj.scale.set(r.sx, r.sz, 1);
      tmpObj.updateMatrix();
      mesh.setMatrixAt(i, tmpObj.matrix);
      mesh.setColorAt(i, r.color);
    });
    tmpObj.scale.set(1, 1, 1);
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    group.add(mesh);
    staticTargets.push(mesh);
  }

  /* ------------------------------------------------------------ 전신주 */
  (function buildUtilityPoles() {
    const poleGeo = new THREE.CylinderGeometry(0.16, 0.24, 11, 7);
    const crossGeo = new THREE.BoxGeometry(2.4, 0.12, 0.12);
    const transforms = [];
    const crossTransforms = [];
    const nodes = [];
    for (const road of CITY_LAYOUT.roadZ) {
      for (let p = -140; p <= 140; p += 26) {
        if (Math.abs(p) < 20) continue;
        const x = road.z + road.w / 2 + 2.4;
        tmpObj.position.set(x, 5.5, p);
        tmpObj.rotation.set(0, 0, 0);
        tmpObj.scale.set(1, 1, 1);
        tmpObj.updateMatrix();
        transforms.push(tmpObj.matrix.clone());
        for (const oy of [9.6, 10.4]) {
          tmpObj.position.set(x, oy, p);
          tmpObj.updateMatrix();
          crossTransforms.push(tmpObj.matrix.clone());
        }
        nodes.push(new THREE.Vector3(x, 9.5, p));
      }
    }
    for (const road of CITY_LAYOUT.roadX) {
      for (let p = -140; p <= 140; p += 26) {
        if (Math.abs(p) < 20) continue;
        const z = road.x + road.w / 2 + 2.4;
        tmpObj.position.set(p, 5.5, z);
        tmpObj.updateMatrix();
        transforms.push(tmpObj.matrix.clone());
        for (const oy of [9.6, 10.4]) {
          tmpObj.position.set(p, oy, z);
          tmpObj.updateMatrix();
          crossTransforms.push(tmpObj.matrix.clone());
        }
        nodes.push(new THREE.Vector3(p, 9.5, z));
      }
    }
    commitInstances(poleGeo, concreteMat, transforms);
    commitInstances(crossGeo, darkMetalMat, crossTransforms);

    const wirePoints = [];
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i];
        const b = nodes[j];
        const dist = a.distanceTo(b);
        if (dist > 30 || dist < 1) continue;
        for (const sagAmount of [0.5, 0.9]) {
          const segs = 7;
          for (let s = 0; s < segs; s++) {
            const t0 = s / segs;
            const t1 = (s + 1) / segs;
            const sag = (tt) => -Math.sin(tt * Math.PI) * sagAmount;
            wirePoints.push(
              a.x + (b.x - a.x) * t0, a.y + (b.y - a.y) * t0 + sag(t0), a.z + (b.z - a.z) * t0,
              a.x + (b.x - a.x) * t1, a.y + (b.y - a.y) * t1 + sag(t1), a.z + (b.z - a.z) * t1
            );
          }
        }
      }
    }
    if (wirePoints.length) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(wirePoints, 3));
      const lines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0x05070a, transparent: true, opacity: 0.9 }));
      group.add(lines);
      staticTargets.push(lines);
    }
  })();

  /* ------------------------------------------------------------ 신호등 */
  (function buildTrafficLights() {
    const headGeo = new THREE.BoxGeometry(0.72, 1.9, 0.62);
    const headMat = new THREE.MeshStandardMaterial({ color: 0x171b22, roughness: 0.6, metalness: 0.3 });
    const lampGeo = new THREE.CircleGeometry(0.2, 12);
    const mats = {
      red: new THREE.MeshBasicMaterial({ color: 0xff2f2f, toneMapped: false }),
      yellow: new THREE.MeshBasicMaterial({ color: 0xffcf3a, toneMapped: false }),
      green: new THREE.MeshBasicMaterial({ color: 0x3dff9a, toneMapped: false })
    };
    const heads = [];
    for (const [x, z, rot] of [[-15.5, -15.5, 0], [15.5, -15.5, Math.PI / 2], [15.5, 15.5, Math.PI], [-15.5, 15.5, -Math.PI / 2]]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 6.4, 6), darkMetalMat);
      pole.position.set(x, 3.2, z);
      group.add(pole);
      staticTargets.push(pole);
      const head = new THREE.Mesh(headGeo, headMat);
      head.position.set(x, 5.5, z);
      head.rotation.y = rot;
      group.add(head);
      staticTargets.push(head);
      const lamps = [];
      [0.62, 0, -0.62].forEach((oy, i) => {
        const key = ["red", "yellow", "green"][i];
        const lamp = new THREE.Mesh(lampGeo, mats[key]);
        lamp.position.set(x + Math.cos(rot) * 0.34, 5.5 + oy, z - Math.sin(rot) * 0.34);
        lamp.rotation.y = rot;
        group.add(lamp);
        staticTargets.push(lamp);
        lamps.push({ mesh: lamp, key });
      });
      heads.push(lamps);

      // 보행자 신호등(작은 상자)
      const ped = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.7, 0.3), headMat);
      const px = x + Math.cos(rot + Math.PI / 2) * 0.7;
      const pz = z - Math.sin(rot + Math.PI / 2) * 0.7;
      ped.position.set(px, 2.9, pz);
      ped.rotation.y = rot;
      group.add(ped);
      staticTargets.push(ped);
      const walkMat = new THREE.MeshBasicMaterial({ color: 0x46ff9a, toneMapped: false });
      const walk = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.26), walkMat);
      walk.position.set(px + Math.cos(rot) * 0.16, 2.95, pz - Math.sin(rot) * 0.16);
      walk.rotation.y = rot;
      group.add(walk);
      staticTargets.push(walk);
      blinkers.push({ mesh: walk, seed: 1.3, speed: 2.2, kind: "walk" });
    }
    blinkers.push({ traffic: heads, seed: 0, speed: 1, kind: "traffic" });
  })();

  /* --------------------------------------------------------- 자판기/차량 */
  (function buildVendingMachines() {
    const spots = [
      [-14.4, -30, Math.PI / 2], [-14.4, -34.5, Math.PI / 2], [14.4, 26, -Math.PI / 2],
      [26, 14.4, Math.PI], [-30, -14.4, 0], [14.4, 44, -Math.PI / 2], [44, -14.4, 0], [-60, 14.4, Math.PI]
    ];
    spots.forEach(([x, z, rot], i) => {
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(1.15, 2.1, 0.85),
        new THREE.MeshStandardMaterial({ color: 0x141922, roughness: 0.35, metalness: 0.5 })
      );
      body.position.set(x, 1.24, z);
      body.rotation.y = rot;
      body.castShadow = true;
      group.add(body);
      staticTargets.push(body);
      const front = new THREE.Mesh(
        new THREE.PlaneGeometry(1.06, 1.96),
        new THREE.MeshBasicMaterial({ map: vendingMaps[i % vendingMaps.length], toneMapped: false })
      );
      front.position.set(x + Math.sin(rot) * 0.45, 1.24, z + Math.cos(rot) * 0.45);
      front.rotation.y = rot;
      group.add(front);
      staticTargets.push(front);
      signHalos.push({ x, y: 1.4, z, color: new THREE.Color(0xbfe0ff), size: 3.2 });
      reflectionTransforms.push({ x: x + Math.sin(rot) * 1.2, z: z + Math.cos(rot) * 1.2, rot, sx: 1.1, sz: 3.2, color: new THREE.Color(0x5f86b8) });
    });
  })();

  (function buildParkedCars() {
    const colors = [0x161f2a, 0x24272e, 0x5d1c20, 0xc9cfd8, 0x1a3327, 0x261f38, 0x0d0f14];
    const spots = [
      [-9.2, -34, 0], [9.2, 30, Math.PI], [-9.2, 46, 0], [9.2, -50, Math.PI],
      [-45, -9.2, Math.PI / 2], [45, 9.2, -Math.PI / 2], [-61, 9.2, -Math.PI / 2], [61, -9.2, Math.PI / 2]
    ];
    spots.forEach(([x, z, rot], i) => {
      const car = new THREE.Group();
      const bodyMat = new THREE.MeshStandardMaterial({
        color: colors[i % colors.length],
        roughness: 0.22,
        metalness: 0.85,
        envMapIntensity: 1.6
      });
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.78, 4.4), bodyMat);
      body.position.y = 0.74;
      body.castShadow = true;
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.68, 2.3), glassMat);
      cabin.position.set(0, 1.42, -0.15);
      car.add(body, cabin);
      const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.26, 12);
      const wheelMat = new THREE.MeshStandardMaterial({ color: 0x090a0d, roughness: 0.95 });
      for (const [wx, wz] of [[-0.93, 1.4], [0.93, 1.4], [-0.93, -1.4], [0.93, -1.4]]) {
        const wheel = new THREE.Mesh(wheelGeo, wheelMat);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(wx, 0.36, wz);
        car.add(wheel);
      }
      const tail = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.13, 0.08), new THREE.MeshBasicMaterial({ color: 0xff2436, toneMapped: false }));
      tail.position.set(0, 0.88, 2.2);
      const head = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.12, 0.08), new THREE.MeshBasicMaterial({ color: 0xfff4d6, toneMapped: false }));
      head.position.set(0, 0.82, -2.2);
      car.add(tail, head);
      car.position.set(x, 0.02, z);
      car.rotation.y = rot;
      group.add(car);
      staticTargets.push(car);
      colliders.push({ minX: x - 1.7, maxX: x + 1.7, minZ: z - 1.7, maxZ: z + 1.7, height: 1.6, low: true });
    });
  })();

  /* ----------------------------------------------------------- 가드레일 */
  (function buildGuardrails() {
    const postGeo = new THREE.BoxGeometry(0.1, 1.05, 0.1);
    const postMat = new THREE.MeshStandardMaterial({ color: 0x8f959f, roughness: 0.42, metalness: 0.8 });
    const railMat = new THREE.MeshStandardMaterial({ color: 0xa9b0ba, roughness: 0.36, metalness: 0.85, envMapIntensity: 1.2 });
    const transforms = [];
    for (const road of CITY_LAYOUT.roadX) {
      for (const side of [-1, 1]) {
        const x = road.x + side * (road.w / 2 + 0.45);
        for (let p = -120; p <= 120; p += 2.6) {
          if (Math.abs(p) < 17) continue;
          if (Math.abs(Math.abs(p) - 52) < 9) continue;
          tmpObj.position.set(x, 0.62, p);
          tmpObj.rotation.set(0, 0, 0);
          tmpObj.scale.set(1, 1, 1);
          tmpObj.updateMatrix();
          transforms.push(tmpObj.matrix.clone());
        }
        for (let seg = -120; seg < 120; seg += 26) {
          if (Math.abs(seg) < 17) continue;
          const rail = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.2, 22), railMat);
          rail.position.set(x, 1.0, seg + 11);
          group.add(rail);
          staticTargets.push(rail);
        }
      }
    }
    commitInstances(postGeo, postMat, transforms);
  })();

  /* --------------------------------------------------------- 볼라드 */
  (function buildBollards() {
    const geo = new THREE.CylinderGeometry(0.11, 0.13, 0.95, 8);
    const mat = new THREE.MeshStandardMaterial({ color: 0x3a4048, roughness: 0.45, metalness: 0.6 });
    for (const [x, z] of [[-17.5, -19], [-16.2, -19], [-19, -17.5]]) {
      tmpObj.position.set(x, 0.5, z);
      tmpObj.rotation.set(0, 0, 0);
      tmpObj.scale.set(1, 1, 1);
      tmpObj.updateMatrix();
      bollardTransforms.push(tmpObj.matrix.clone());
    }
    for (let i = 0; i < 28; i++) {
      const along = (rand() - 0.5) * 220;
      const side = rand() > 0.5 ? 1 : -1;
      const useX = rand() > 0.5;
      if (useX) tmpObj.position.set(along, 0.5, 14.4 * side);
      else tmpObj.position.set(14.4 * side, 0.5, along);
      tmpObj.updateMatrix();
      bollardTransforms.push(tmpObj.matrix.clone());
    }
    commitInstances(geo, mat, bollardTransforms);
  })();

  /* ------------------------------------------------------ 물웅덩이 데칼 */
  (function buildPuddles() {
    const geo = new THREE.CircleGeometry(0.5, 22);
    const mirrorMat = new THREE.MeshPhysicalMaterial({
      color: 0x101826,
      roughness: 0.03,
      metalness: 0.94,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      envMapIntensity: 3.4,
      transparent: true,
      opacity: 0.72,
      depthWrite: false
    });
    const neonColors = [0x66ccff, 0xff5e99, 0xffb86c];
    const glowMats = neonColors.map((col) => new THREE.MeshBasicMaterial({
      map: glowMap,
      color: col,
      transparent: true,
      opacity: 0.26,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false
    }));
    const count = tier >= 3 ? 42 : 28;
    for (let i = 0; i < count; i++) {
      const alongX = rand() > 0.5;
      const road = alongX
        ? CITY_LAYOUT.roadZ[Math.floor(rand() * CITY_LAYOUT.roadZ.length)]
        : CITY_LAYOUT.roadX[Math.floor(rand() * CITY_LAYOUT.roadX.length)];
      const t = (rand() - 0.5) * 230;
      const px = alongX ? road.z + (rand() - 0.5) * 9 : t;
      const pz = alongX ? t : road.x + (rand() - 0.5) * 9;
      const rotZ = rand() * TAU;
      const sx = 3.0 + rand() * 6.5;
      const sy = sx * (0.48 + rand() * 0.55);

      const puddle = new THREE.Mesh(geo, mirrorMat);
      puddle.position.set(px, 0.035, pz);
      puddle.rotation.x = -Math.PI / 2;
      puddle.rotation.z = rotZ;
      puddle.scale.set(sx, sy, 1);
      group.add(puddle);
      staticTargets.push(puddle);

      const neonGlow = new THREE.Mesh(geo, glowMats[i % glowMats.length]);
      neonGlow.position.set(px, 0.042, pz);
      neonGlow.rotation.x = -Math.PI / 2;
      neonGlow.rotation.z = rotZ;
      neonGlow.scale.set(sx * 1.12, sy * 1.12, 1);
      group.add(neonGlow);
      staticTargets.push(neonGlow);
    }
  })();

  /* ---------------------------------------------------- 먼 스카이라인 */
  (function buildSkylineRings() {
    const mat = new THREE.MeshBasicMaterial({
      map: buildSkyline(THREE, 61),
      color: 0x5a6684,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      toneMapped: false,
      side: THREE.BackSide
    });
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(340, 340, 170, 64, 1, true), mat);
    ring.position.y = 66;
    group.add(ring);

    const mat2 = new THREE.MeshBasicMaterial({
      map: buildSkyline(THREE, 62),
      color: 0x4a5573,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
      toneMapped: false,
      side: THREE.BackSide
    });
    const ring2 = new THREE.Mesh(new THREE.CylinderGeometry(470, 470, 240, 64, 1, true), mat2);
    ring2.position.y = 100;
    group.add(ring2);

    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(600, 40, 24),
      new THREE.MeshBasicMaterial({ map: buildSky(THREE), side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false })
    );
    group.add(sky);

    // 도쿄 타워풍 랜드마크
    const tower = new THREE.Group();
    const redMat = new THREE.MeshStandardMaterial({ color: 0xc24a2c, roughness: 0.55, emissive: 0x3a0f06, emissiveIntensity: 0.6 });
    for (let i = 0; i < 4; i++) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.9 - i * 0.12, 1.6 - i * 0.2, 34, 6), redMat);
      const a = (i / 4) * TAU + Math.PI / 4;
      leg.position.set(Math.cos(a) * 8, 17, Math.sin(a) * 8);
      leg.rotation.z = Math.cos(a) * -0.12;
      leg.rotation.x = Math.sin(a) * 0.12;
      tower.add(leg);
    }
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 4.4, 4, 16), new THREE.MeshStandardMaterial({ color: 0xd8d3c8, roughness: 0.6 }));
    deck.position.y = 36;
    const deck2 = deck.clone();
    deck2.position.y = 52;
    deck2.scale.setScalar(0.7);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(1.6, 36, 8), redMat);
    spire.position.y = 70;
    tower.add(deck, deck2, spire);
    tower.position.set(168, 0, -168);
    group.add(tower);

    const beacon = new THREE.Mesh(new THREE.SphereGeometry(1.1, 10, 10), new THREE.MeshBasicMaterial({ color: 0xff6a3a, toneMapped: false }));
    beacon.position.set(168, 89, -168);
    group.add(beacon);
    blinkers.push({ mesh: beacon, seed: 2.4, speed: 1.4 });
    signHalos.push({ x: 168, y: 89, z: -168, color: new THREE.Color(0xff5a2a), size: 14 });
  })();

  /* --------------------------------------------------------------- 비 */
  let rain = null;
  let rainGeo = null;
  let rainPositions = null;
  let rainSpeeds = null;
  if (tier >= 2) {
    const count = tier >= 3 ? 1100 : 700;
    rainPositions = new Float32Array(count * 6);
    rainSpeeds = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const x = (rand() - 0.5) * 80;
      const z = (rand() - 0.5) * 80;
      const y = rand() * 30;
      const len = 0.55 + rand() * 1.1;
      rainPositions[i * 6 + 0] = x;
      rainPositions[i * 6 + 1] = y;
      rainPositions[i * 6 + 2] = z;
      rainPositions[i * 6 + 3] = x + 0.06;
      rainPositions[i * 6 + 4] = y - len;
      rainPositions[i * 6 + 5] = z;
      rainSpeeds[i] = 26 + rand() * 20;
    }
    rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute("position", new THREE.BufferAttribute(rainPositions, 3));
    rain = new THREE.LineSegments(
      rainGeo,
      new THREE.LineBasicMaterial({
        color: 0xa8c4ff,
        transparent: true,
        opacity: 0.22,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    rain.frustumCulled = false;
    group.add(rain);
  }

  /* ------------------------------------------------------------- 마감 */
  for (const obj of staticTargets) {
    obj.updateMatrix();
    obj.matrixAutoUpdate = false;
  }

  let elapsed = 0;
  let trafficState = 0;
  let trafficTimer = 0;

  function update(delta, time, camera) {
    elapsed += delta;
    for (const item of flickers) {
      const wave = Math.sin(elapsed * item.speed + item.seed);
      if (item.kind === "sign") {
        const stutter = wave > 0.88 ? 0.6 : 1;
        item.material.opacity = Math.min(1, (0.84 + 0.16 * Math.abs(wave)) * stutter);
      } else if (item.kind === "seal") {
        item.material.opacity = item.base * (0.72 + 0.28 * Math.abs(Math.sin(elapsed * 1.7)));
      }
    }
    trafficTimer += delta;
    if (trafficTimer > 4.6) {
      trafficTimer = 0;
      trafficState = (trafficState + 1) % 3;
    }
    for (const item of blinkers) {
      if (item.kind === "traffic") {
        for (const lamps of item.traffic) {
          for (const lamp of lamps) {
            const on =
              (trafficState === 0 && lamp.key === "red") ||
              (trafficState === 1 && lamp.key === "green") ||
              (trafficState === 2 && lamp.key === "yellow");
            lamp.mesh.scale.setScalar(on ? 1 : 0.62);
            lamp.mesh.visible = on;
          }
        }
      } else if (item.mesh) {
        const blink = item.kind === "walk"
          ? (Math.sin(elapsed * item.speed + item.seed) > -0.2 ? 1 : 0.2)
          : (Math.sin(elapsed * item.speed + item.seed) > 0.72 ? 1 : 0.12);
        item.mesh.scale.setScalar(0.55 + blink * 0.95);
        item.mesh.visible = blink > 0.3;
      }
    }
    for (const item of billboards) {
      item.texture.offset.x = (item.texture.offset.x + delta * item.speed) % 1;
    }
    if (rain && camera) {
      const arr = rainGeo.attributes.position.array;
      for (let i = 0; i < rainSpeeds.length; i++) {
        const dy = rainSpeeds[i] * delta;
        arr[i * 6 + 1] -= dy;
        arr[i * 6 + 4] -= dy;
        if (arr[i * 6 + 4] < -0.4) {
          const len = arr[i * 6 + 1] - arr[i * 6 + 4];
          arr[i * 6 + 1] = 30 + Math.random() * 5;
          arr[i * 6 + 4] = arr[i * 6 + 1] - len;
        }
      }
      rainGeo.attributes.position.needsUpdate = true;
      rain.position.set(camera.position.x, 0, camera.position.z);
    }
  }

  function resolveCollision(pos, radius = 0.45) {
    for (const c of colliders) {
      if (c.low && pos.y > 1.7) continue;
      const closestX = Math.max(c.minX, Math.min(pos.x, c.maxX));
      const closestZ = Math.max(c.minZ, Math.min(pos.z, c.maxZ));
      const dx = pos.x - closestX;
      const dz = pos.z - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq > radius * radius) continue;
      if (distSq > 1e-6) {
        const dist = Math.sqrt(distSq);
        const push = (radius - dist) / dist;
        pos.x += dx * push;
        pos.z += dz * push;
      } else {
        const toMinX = pos.x - c.minX;
        const toMaxX = c.maxX - pos.x;
        const toMinZ = pos.z - c.minZ;
        const toMaxZ = c.maxZ - pos.z;
        const m = Math.min(toMinX, toMaxX, toMinZ, toMaxZ);
        if (m === toMinX) pos.x = c.minX - radius;
        else if (m === toMaxX) pos.x = c.maxX + radius;
        else if (m === toMinZ) pos.z = c.minZ - radius;
        else pos.z = c.maxZ + radius;
      }
    }
  }

  function isInsideBuilding(x, z, radius = 0.45) {
    for (const c of colliders) {
      if (c.low) continue;
      if (x > c.minX - radius && x < c.maxX + radius && z > c.minZ - radius && z < c.maxZ + radius) return true;
    }
    return false;
  }

  return {
    group,
    colliders,
    update,
    resolveCollision,
    isInsideBuilding,
    environment,
    layout: CITY_LAYOUT,
    counts: {
      buildings: colliders.length,
      laneDashes: laneTransforms.length,
      crosswalkStripes: stripeTransforms.length,
      signs: signHalos.length
    }
  };
}
