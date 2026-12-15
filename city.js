/* =========================================================================
   city.js — 도쿄(시부야·신주쿠) 야경 실사풍 절차 생성 도시
   -------------------------------------------------------------------------
   · 모든 텍스처를 캔버스로 절차 생성(아스팔트·보도블록·빌딩 파사드·간판·전광판)
   · 도로/차선/횡단보도/스크램블 교차로, 가드레일, 전신주+전선, 가로등, 신호등,
     자판기, 주차 차량, 맨홀, 물웅덩이(젖은 노면), 옥상 설비, 네온 간판,
     먼 스카이라인, 비, 도시 안개까지 한 번에 구성한다.
   · 반복 오브젝트는 InstancedMesh 로 묶고 정적 매트릭스를 고정해 드로우콜/CPU 를 줄인다.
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

/* ---------------------------------------------------------------- 태그 폰트 */
const JP_FONT = '"Noto Sans JP","Hiragino Kaku Gothic ProN","Yu Gothic","Meiryo","Malgun Gothic",sans-serif';

/* ============================================================ 텍스처 생성부 */

function buildAsphaltTexture(THREE, seed) {
  const rand = mulberry32(seed);
  const size = 512;
  const color = makeCanvas(size, size);
  const rough = makeCanvas(size, size);
  const c = color.getContext("2d");
  const r = rough.getContext("2d");

  c.fillStyle = "#0e1014";
  c.fillRect(0, 0, size, size);
  r.fillStyle = "#d8d8d8"; // 거의 거친 아스팔트
  r.fillRect(0, 0, size, size);

  // 골재(자갈) 노이즈
  for (let i = 0; i < 26000; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const v = 10 + Math.floor(rand() * 46);
    c.fillStyle = `rgba(${v},${v + 2},${v + 5},${0.1 + rand() * 0.35})`;
    const s = 1 + rand() * 1.6;
    c.fillRect(x, y, s, s);
  }

  // 아스팔트 패치(수선 자국)
  for (let i = 0; i < 22; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 40 + rand() * 130;
    const h = 30 + rand() * 90;
    c.save();
    c.globalAlpha = 0.25 + rand() * 0.3;
    c.fillStyle = rand() > 0.5 ? "#191c22" : "#07080b";
    c.beginPath();
    c.ellipse(x, y, w * 0.5, h * 0.5, rand() * TAU, 0, TAU);
    c.fill();
    c.restore();
  }

  // 균열
  for (let i = 0; i < 16; i++) {
    let x = rand() * size;
    let y = rand() * size;
    c.strokeStyle = `rgba(4,5,8,${0.4 + rand() * 0.4})`;
    c.lineWidth = 0.8 + rand() * 1.4;
    c.beginPath();
    c.moveTo(x, y);
    for (let step = 0; step < 9; step++) {
      x += (rand() - 0.5) * 40;
      y += (rand() - 0.5) * 40;
      c.lineTo(x, y);
    }
    c.stroke();
  }

  // 젖은 노면: roughness 를 낮춘 물웅덩이 + 색을 살짝 밝히는 반사 띠
  for (let i = 0; i < 26; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 30 + rand() * 120;
    const h = 14 + rand() * 60;
    const rot = rand() * TAU;
    r.save();
    r.globalAlpha = 0.55 + rand() * 0.45;
    r.fillStyle = "#141414"; // 매끈한 물 표면
    r.beginPath();
    r.ellipse(x, y, w * 0.5, h * 0.5, rot, 0, TAU);
    r.fill();
    r.restore();

    const grad = c.createRadialGradient(x, y, 1, x, y, w * 0.5);
    grad.addColorStop(0, "rgba(120,150,200,0.20)");
    grad.addColorStop(1, "rgba(120,150,200,0)");
    c.save();
    c.globalAlpha = 0.5;
    c.fillStyle = grad;
    c.beginPath();
    c.ellipse(x, y, w * 0.5, h * 0.5, rot, 0, TAU);
    c.fill();
    c.restore();
  }

  const map = new THREE.CanvasTexture(color);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;
  const roughnessMap = new THREE.CanvasTexture(rough);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = 4;
  return { map, roughnessMap };
}

function buildSidewalkTexture(THREE, seed) {
  const rand = mulberry32(seed);
  const size = 256;
  const canvas = makeCanvas(size, size);
  const g = canvas.getContext("2d");
  g.fillStyle = "#3a3d44";
  g.fillRect(0, 0, size, size);
  const tile = size / 4;
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      const v = 58 + Math.floor(rand() * 26);
      g.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
      g.fillRect(x * tile + 1.5, y * tile + 1.5, tile - 3, tile - 3);
      // 표면 얼룩
      for (let i = 0; i < 46; i++) {
        const px = x * tile + rand() * tile;
        const py = y * tile + rand() * tile;
        g.fillStyle = `rgba(${20 + rand() * 40},${22 + rand() * 40},${26 + rand() * 40},0.14)`;
        g.fillRect(px, py, 1 + rand() * 3, 1 + rand() * 3);
      }
    }
  }
  // 이음매
  g.strokeStyle = "rgba(10,11,14,0.85)";
  g.lineWidth = 2;
  for (let i = 0; i <= 4; i++) {
    g.beginPath();
    g.moveTo(i * tile, 0);
    g.lineTo(i * tile, size);
    g.moveTo(0, i * tile);
    g.lineTo(size, i * tile);
    g.stroke();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;
  return map;
}

/* 파사드(창문 그리드) — 색상맵 + 발광맵을 동시에 만든다 */
function buildFacadeTextures(THREE, seed, style) {
  const rand = mulberry32(seed);
  const W = 512;
  const H = 1024;
  const color = makeCanvas(W, H);
  const glow = makeCanvas(W, H);
  const c = color.getContext("2d");
  const e = glow.getContext("2d");
  e.fillStyle = "#000000";
  e.fillRect(0, 0, W, H);

  const bases = ["#3b3d44", "#33363d", "#45423c", "#2f333a", "#4a4640", "#383b42"];
  const base = bases[Math.floor(rand() * bases.length)];
  c.fillStyle = base;
  c.fillRect(0, 0, W, H);

  // 콘크리트 질감
  for (let i = 0; i < 9000; i++) {
    const v = 30 + Math.floor(rand() * 60);
    c.fillStyle = `rgba(${v},${v},${v + 3},0.06)`;
    c.fillRect(rand() * W, rand() * H, 2, 2);
  }
  // 세로 오염(비 자국)
  for (let i = 0; i < 26; i++) {
    const x = rand() * W;
    const w = 4 + rand() * 16;
    const grad = c.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, "rgba(12,13,16,0.30)");
    grad.addColorStop(1, "rgba(12,13,16,0)");
    c.fillStyle = grad;
    c.fillRect(x, 0, w, H);
  }

  const floors = style === "tower" ? 22 : 14;
  const cols = style === "tower" ? 7 : 5;
  const topPad = H * 0.07;
  const bottomPad = H * 0.16;
  const usableH = H - topPad - bottomPad;
  const floorH = usableH / floors;
  const cellW = W / cols;

  const litColors = ["#ffd9a0", "#ffe8c4", "#cfe4ff", "#a8d4ff", "#fff2d4"];
  for (let f = 0; f < floors; f++) {
    for (let col = 0; col < cols; col++) {
      const x = col * cellW + cellW * 0.16;
      const y = topPad + f * floorH + floorH * 0.18;
      const w = cellW * 0.68;
      const h = floorH * 0.56;
      const lit = rand() < (0.18 + rand() * 0.3);
      // 창틀
      c.fillStyle = "#15171c";
      c.fillRect(x - 2, y - 2, w + 4, h + 4);
      if (lit) {
        const tint = litColors[Math.floor(rand() * litColors.length)];
        c.fillStyle = tint;
        c.fillRect(x, y, w, h);
        // 블라인드/커튼
        if (rand() < 0.45) {
          c.fillStyle = "rgba(0,0,0,0.35)";
          c.fillRect(x, y, w, h * (0.2 + rand() * 0.5));
        }
        if (rand() < 0.3) {
          c.fillStyle = "rgba(20,20,26,0.5)";
          c.fillRect(x + w * (0.2 + rand() * 0.4), y, w * 0.16, h);
        }
        e.fillStyle = tint;
        e.globalAlpha = 0.65 + rand() * 0.35;
        e.fillRect(x, y, w, h);
        e.globalAlpha = 1;
      } else {
        const glass = c.createLinearGradient(x, y, x + w, y + h);
        glass.addColorStop(0, "#101820");
        glass.addColorStop(0.5, "#1b2734");
        glass.addColorStop(1, "#0b1017");
        c.fillStyle = glass;
        c.fillRect(x, y, w, h);
      }
      // 창 살
      c.fillStyle = "rgba(90,95,105,0.5)";
      c.fillRect(x, y + h * 0.5 - 1, w, 1.6);
    }
    // 층별 슬라브 라인
    c.fillStyle = "rgba(15,17,22,0.5)";
    c.fillRect(0, topPad + f * floorH + floorH - 2, W, 2);
  }

  // 옥상 난간
  c.fillStyle = "rgba(22,24,30,0.9)";
  c.fillRect(0, topPad - 8, W, 10);

  // 1층 상가(어둡게 두고 shopfront 판을 따로 붙인다)
  c.fillStyle = "#1b1d23";
  c.fillRect(0, H - bottomPad, W, bottomPad);
  c.fillStyle = "rgba(120,130,150,0.18)";
  c.fillRect(0, H - bottomPad, W, 4);

  // 외벽 배관
  c.fillStyle = "rgba(28,30,36,0.9)";
  c.fillRect(W * 0.08, topPad, 5, H - topPad);
  c.fillStyle = "rgba(60,64,74,0.6)";
  c.fillRect(W * 0.08 + 5, topPad, 2, H - topPad);

  const map = new THREE.CanvasTexture(color);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const emissiveMap = new THREE.CanvasTexture(glow);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.anisotropy = 2;
  return { map, emissiveMap };
}

/* 1층 상점 쇼윈도(불 켜진 가게 + 차양) */
function buildShopfrontTexture(THREE, seed) {
  const rand = mulberry32(seed);
  const W = 512;
  const H = 256;
  const canvas = makeCanvas(W, H);
  const g = canvas.getContext("2d");

  g.fillStyle = "#0b0c10";
  g.fillRect(0, 0, W, H);

  const names = ["居酒屋", "ラーメン", "カラオケ", "24時間", "パチンコ", "焼肉", "薬 局", "コンビニ", "寿司", "喫茶", "書店", "質屋"];
  const accents = ["#ff5a5a", "#ffb35a", "#63e8ff", "#ff7ad9", "#8affa1", "#fff0a8"];

  // 차양
  const awningH = 44;
  const accent = accents[Math.floor(rand() * accents.length)];
  for (let i = 0; i < 16; i++) {
    g.fillStyle = i % 2 === 0 ? accent : "#12141a";
    g.globalAlpha = 0.9;
    g.fillRect((i * W) / 16, 0, W / 16, awningH);
  }
  g.globalAlpha = 1;

  // 간판 띠
  const grad = g.createLinearGradient(0, awningH, 0, awningH + 46);
  grad.addColorStop(0, "#191b22");
  grad.addColorStop(1, "#0c0d11");
  g.fillStyle = grad;
  g.fillRect(0, awningH, W, 46);
  g.fillStyle = accent;
  g.font = `700 38px ${JP_FONT}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  const name = names[Math.floor(rand() * names.length)];
  g.shadowColor = accent;
  g.shadowBlur = 18;
  g.fillText(name, W * 0.5, awningH + 24);
  g.shadowBlur = 0;

  // 쇼윈도 내부
  const winY = awningH + 46;
  const winH = H - winY;
  const warm = rand() < 0.72;
  const inside = g.createLinearGradient(0, winY, 0, H);
  inside.addColorStop(0, warm ? "#ffe4b4" : "#cfe9ff");
  inside.addColorStop(0.55, warm ? "#e2a86a" : "#8fc4e8");
  inside.addColorStop(1, warm ? "#5d3a1e" : "#28455c");
  g.fillStyle = inside;
  g.fillRect(0, winY, W, winH);

  // 진열대/집기 실루엣
  for (let i = 0; i < 26; i++) {
    g.fillStyle = `rgba(20,16,12,${0.18 + rand() * 0.4})`;
    const w = 8 + rand() * 46;
    const h = 10 + rand() * (winH - 20);
    g.fillRect(rand() * W, H - h, w, h);
  }
  for (let i = 0; i < 3; i++) {
    g.fillStyle = "rgba(255,255,255,0.18)";
    g.fillRect(0, winY + (i + 1) * (winH / 4), W, 3);
  }
  // 유리 반사
  g.fillStyle = "rgba(255,255,255,0.10)";
  g.beginPath();
  g.moveTo(0, winY);
  g.lineTo(W * 0.42, winY);
  g.lineTo(W * 0.16, H);
  g.lineTo(0, H);
  g.closePath();
  g.fill();

  // 출입문
  g.fillStyle = "rgba(10,12,16,0.92)";
  g.fillRect(W * 0.78, winY + 12, W * 0.14, winH - 12);
  g.fillStyle = "rgba(255,240,200,0.55)";
  g.fillRect(W * 0.79, winY + 18, W * 0.12, winH - 24);

  // 창틀
  g.strokeStyle = "#0a0b0f";
  g.lineWidth = 6;
  g.strokeRect(0, winY, W, winH);

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

/* 세로/가로 네온 간판 */
function buildSignTexture(THREE, seed, vertical) {
  const rand = mulberry32(seed);
  const words = ["居酒屋", "焼肉", "カラオケ", "ラーメン", "無料案内所", "スナック", "ゲーム", "薬", "24H", "東京", "新宿", "渋谷", "酒", "質", "占い", "漫画"];
  const palettes = [
    ["#ff2d55", "#ffe4ea"],
    ["#00e5ff", "#021a22"],
    ["#ffd400", "#1a1400"],
    ["#ff58d8", "#1c0016"],
    ["#5cff9d", "#001a0c"],
    ["#ff7a18", "#1a0800"],
    ["#ffffff", "#101018"]
  ];
  const W = vertical ? 128 : 512;
  const H = vertical ? 512 : 128;
  const canvas = makeCanvas(W, H);
  const g = canvas.getContext("2d");
  const [fg, bg] = palettes[Math.floor(rand() * palettes.length)];

  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  g.strokeStyle = fg;
  g.lineWidth = 6;
  g.strokeRect(4, 4, W - 8, H - 8);

  g.fillStyle = fg;
  g.shadowColor = fg;
  g.shadowBlur = 22;
  g.textAlign = "center";
  g.textBaseline = "middle";
  const text = words[Math.floor(rand() * words.length)];
  if (vertical) {
    const chars = text.split("");
    const step = H / (chars.length + 1);
    g.font = `800 ${Math.min(74, step * 0.82)}px ${JP_FONT}`;
    chars.forEach((ch, i) => g.fillText(ch, W / 2, step * (i + 1)));
  } else {
    g.font = `800 ${Math.min(78, W / Math.max(3, text.length) * 0.9)}px ${JP_FONT}`;
    g.fillText(text, W / 2, H / 2);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

/* 전광판(움직이는 화면) */
function buildBillboardTexture(THREE, seed) {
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
    g.fillStyle = `hsla(${Math.floor(rand() * 360)},95%,65%,${0.15 + rand() * 0.5})`;
    g.fillRect(rand() * W, rand() * H, 20 + rand() * 120, 4 + rand() * 26);
  }
  g.fillStyle = "#ffffff";
  g.font = `900 64px ${JP_FONT}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.shadowColor = "#ff3ca6";
  g.shadowBlur = 26;
  g.fillText("東京", W / 2, H * 0.44);
  g.font = `700 30px ${JP_FONT}`;
  g.fillText("NEON NIGHT", W / 2, H * 0.78);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.anisotropy = 4;
  return map;
}

/* 자판기 앞면 */
function buildVendingTexture(THREE, seed) {
  const rand = mulberry32(seed);
  const W = 256;
  const H = 512;
  const canvas = makeCanvas(W, H);
  const g = canvas.getContext("2d");
  g.fillStyle = "#e8eef7";
  g.fillRect(0, 0, W, H);
  // 상단 브랜드 띠
  g.fillStyle = seed % 2 === 0 ? "#d81f2a" : "#1461c4";
  g.fillRect(0, 0, W, 62);
  g.fillStyle = "#ffffff";
  g.font = `900 40px ${JP_FONT}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText("DRINK", W / 2, 34);
  // 진열창
  g.fillStyle = "#0d1119";
  g.fillRect(14, 76, W - 28, 250);
  const cols = 4;
  const rows = 4;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const cw = (W - 28) / cols;
      const ch = 250 / rows;
      const hue = Math.floor(rand() * 360);
      g.fillStyle = `hsl(${hue},78%,${48 + rand() * 18}%)`;
      g.fillRect(14 + x * cw + 8, 76 + y * ch + 10, cw - 16, ch - 22);
      g.fillStyle = "rgba(255,255,255,0.65)";
      g.fillRect(14 + x * cw + 12, 76 + y * ch + 14, cw - 24, 7);
    }
  }
  // 조작부
  g.fillStyle = "#20242c";
  g.fillRect(14, 340, W - 28, 90);
  g.fillStyle = "#4be08a";
  g.fillRect(30, 356, 60, 22);
  g.fillStyle = "#ffe066";
  g.font = `700 22px ${JP_FONT}`;
  g.fillText("¥150", W - 70, 368);
  // 하단 배출구
  g.fillStyle = "#11151c";
  g.fillRect(24, 444, W - 48, 50);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

/* 젖은 노면 반사(가산 블렌딩) */
function buildPuddleTexture(THREE, seed) {
  const rand = mulberry32(seed);
  const W = 256;
  const H = 256;
  const canvas = makeCanvas(W, H);
  const g = canvas.getContext("2d");
  g.fillStyle = "#000000";
  g.fillRect(0, 0, W, H);
  const grad = g.createRadialGradient(W / 2, H / 2, 4, W / 2, H / 2, W / 2);
  grad.addColorStop(0, "rgba(255,255,255,0.55)");
  grad.addColorStop(0.55, "rgba(150,190,255,0.18)");
  grad.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grad;
  g.beginPath();
  g.ellipse(W / 2, H / 2, W / 2 - 2, H / 2 - 2, 0, 0, TAU);
  g.fill();
  // 네온 반사 줄무늬
  for (let i = 0; i < 14; i++) {
    const hue = Math.floor(rand() * 360);
    g.fillStyle = `hsla(${hue},100%,70%,${0.1 + rand() * 0.3})`;
    g.fillRect(rand() * W, rand() * H, 3 + rand() * 8, 20 + rand() * 90);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

/* 하늘(밤 + 도시 광휘 + 별) */
function buildSkyTexture(THREE) {
  const W = 1024;
  const H = 512;
  const canvas = makeCanvas(W, H);
  const g = canvas.getContext("2d");
  const grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, "#05060f");
  grad.addColorStop(0.42, "#0b1026");
  grad.addColorStop(0.66, "#1b2350");
  grad.addColorStop(0.86, "#4a2a4e");
  grad.addColorStop(1, "#7a3a3f");
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);

  const rand = mulberry32(77);
  for (let i = 0; i < 500; i++) {
    const x = rand() * W;
    const y = rand() * H * 0.6;
    const a = 0.15 + rand() * 0.6;
    g.fillStyle = `rgba(255,255,255,${a})`;
    g.fillRect(x, y, 1.2, 1.2);
  }
  // 도시 광휘
  const glow = g.createRadialGradient(W * 0.5, H, 20, W * 0.5, H, H * 0.9);
  glow.addColorStop(0, "rgba(255,170,110,0.42)");
  glow.addColorStop(0.5, "rgba(120,90,160,0.18)");
  glow.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = glow;
  g.fillRect(0, 0, W, H);

  // 구름
  for (let i = 0; i < 26; i++) {
    const x = rand() * W;
    const y = rand() * H * 0.55;
    const w = 90 + rand() * 260;
    const h = 12 + rand() * 40;
    g.fillStyle = `rgba(${40 + rand() * 30},${34 + rand() * 26},${60 + rand() * 40},${0.12 + rand() * 0.22})`;
    g.beginPath();
    g.ellipse(x, y, w, h, 0, 0, TAU);
    g.fill();
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.repeat.set(2, 1);
  return map;
}

/* 먼 스카이라인(발광 창문 점) */
function buildSkylineTexture(THREE, seed) {
  const rand = mulberry32(seed);
  const W = 1024;
  const H = 256;
  const canvas = makeCanvas(W, H);
  const g = canvas.getContext("2d");
  g.clearRect(0, 0, W, H);
  let x = 0;
  while (x < W) {
    const w = 18 + rand() * 60;
    const h = 60 + rand() * 180;
    g.fillStyle = `rgb(${10 + rand() * 14},${12 + rand() * 16},${20 + rand() * 22})`;
    g.fillRect(x, H - h, w, h);
    // 창문 점
    for (let wy = H - h + 8; wy < H - 6; wy += 7) {
      for (let wx = x + 4; wx < x + w - 4; wx += 6) {
        if (rand() < 0.32) {
          const warm = rand() < 0.7;
          g.fillStyle = warm ? "rgba(255,215,160,0.85)" : "rgba(170,220,255,0.75)";
          g.fillRect(wx, wy, 2.4, 3);
        }
      }
    }
    x += w + 4 + rand() * 10;
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.repeat.set(4, 1);
  map.anisotropy = 4;
  return map;
}

/* ================================================================ 도시 본체 */

export const CITY_LAYOUT = {
  roadX: [
    { x: 0, w: 24 },
    { x: -52, w: 14 },
    { x: 52, w: 14 },
    { x: -104, w: 12 },
    { x: 104, w: 12 }
  ],
  roadZ: [
    { z: 0, w: 24 },
    { z: -52, w: 14 },
    { z: 52, w: 14 },
    { z: -104, w: 12 },
    { z: 104, w: 12 }
  ],
  sealTower: { x: 28, z: 28, height: 30, size: 20 },
  plaza: { x0: -45, x1: -12, z0: -45, z1: -12 },
  groundSize: 820
};

function cellRanges(roads) {
  const edges = [];
  for (const road of roads) {
    const c = road.x !== undefined ? road.x : road.z;
    edges.push(c - road.w / 2, c + road.w / 2);
  }
  edges.sort((a, b) => a - b);
  const ranges = [];
  // 정렬된 경계는 [도로시작, 도로끝] 쌍으로 나오므로,
  // 블록은 '도로끝 ~ 다음 도로시작' 구간이다.
  for (let i = 1; i < edges.length - 1; i += 2) {
    if (edges[i + 1] - edges[i] > 6) ranges.push([edges[i], edges[i + 1]]);
  }
  return ranges;
}

export function createTokyoCity(THREE, options = {}) {
  const quality = options.quality || "high";
  const isMobile = Boolean(options.mobile);
  const group = new THREE.Group();
  group.name = "tokyoCity";
  const colliders = [];
  const flickers = [];
  const blinkers = [];
  const billboards = [];
  const rand = mulberry32(20260122);

  const staticTargets = [];

  /* --------------------------------------------------------------- 재질 */
  const asphalt = buildAsphaltTexture(THREE, 11);
  asphalt.map.repeat.set(6, 6);
  asphalt.roughnessMap.repeat.set(6, 6);
  const roadMat = new THREE.MeshStandardMaterial({
    map: asphalt.map,
    roughnessMap: asphalt.roughnessMap,
    color: 0x9aa2b0,
    roughness: 1,
    metalness: 0.18
  });
  const sidewalkTex = buildSidewalkTexture(THREE, 21);
  sidewalkTex.repeat.set(8, 8);
  const sidewalkMat = new THREE.MeshStandardMaterial({
    map: sidewalkTex,
    color: 0x99a0ad,
    roughness: 0.92,
    metalness: 0.06
  });

  const roofMat = new THREE.MeshStandardMaterial({ color: 0x1a1d24, roughness: 0.95 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x555c68, roughness: 0.55, metalness: 0.65 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x23262e, roughness: 0.6, metalness: 0.55 });
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x6a6f79, roughness: 0.94 });

  const facades = [];
  for (let i = 0; i < 10; i++) {
    const tex = buildFacadeTextures(THREE, 300 + i * 37, i % 3 === 0 ? "tower" : "block");
    const mat = new THREE.MeshStandardMaterial({
      map: tex.map,
      emissiveMap: tex.emissiveMap,
      emissive: 0xffffff,
      emissiveIntensity: 0.95,
      roughness: 0.86,
      metalness: 0.08
    });
    facades.push(mat);
  }

  const shopfrontMaps = [];
  for (let i = 0; i < 8; i++) shopfrontMaps.push(buildShopfrontTexture(THREE, 500 + i * 13));
  const signMaps = [];
  for (let i = 0; i < 12; i++) signMaps.push(buildSignTexture(THREE, 700 + i * 19, true));
  for (let i = 0; i < 8; i++) signMaps.push(buildSignTexture(THREE, 900 + i * 23, false));
  const billboardMaps = [buildBillboardTexture(THREE, 3), buildBillboardTexture(THREE, 9)];
  const vendingMaps = [buildVendingTexture(THREE, 1), buildVendingTexture(THREE, 2), buildVendingTexture(THREE, 4)];
  const puddleMap = buildPuddleTexture(THREE, 5);

  const crosswalkMat = new THREE.MeshStandardMaterial({ color: 0xd8dde6, roughness: 0.7, metalness: 0.05 });
  const laneMat = new THREE.MeshStandardMaterial({ color: 0xcfd6e0, roughness: 0.72, metalness: 0.04 });
  const glowLampMat = new THREE.MeshBasicMaterial({ color: 0xfff1c9 });

  /* --------------------------------------------------------- 지면/도로 */
  const groundTex = buildAsphaltTexture(THREE, 99);
  groundTex.map.repeat.set(34, 34);
  groundTex.roughnessMap.repeat.set(34, 34);
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(CITY_LAYOUT.groundSize, CITY_LAYOUT.groundSize),
    new THREE.MeshStandardMaterial({
      map: groundTex.map,
      roughnessMap: groundTex.roughnessMap,
      color: 0x3d434d,
      roughness: 1,
      metalness: 0.1
    })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  ground.receiveShadow = true;
  group.add(ground);
  staticTargets.push(ground);

  const roadPlaneGeo = new THREE.PlaneGeometry(1, 1);
  function addRoad(x, z, w, d, mat) {
    const mesh = new THREE.Mesh(roadPlaneGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.scale.set(w, d, 1);
    mesh.position.set(x, 0.012, z);
    group.add(mesh);
    staticTargets.push(mesh);
    return mesh;
  }
  for (const road of CITY_LAYOUT.roadX) addRoad(road.x, 0, road.w, 320);
  for (const road of CITY_LAYOUT.roadZ) addRoad(0, road.z, 320, road.w);

  /* ------------------------------------------------------- 차선/횡단보도 */
  const laneGeo = new THREE.PlaneGeometry(0.42, 3.4);
  const laneTransforms = [];
  const addLaneRun = (alongX, center, half, edgeOffset) => {
    for (let p = -half; p < half; p += 7) {
      if (Math.abs(p) < 15) continue; // 교차로 비움
      const t = new THREE.Object3D();
      if (alongX) {
        t.position.set(p, 0.03, center + edgeOffset);
        t.rotation.x = -Math.PI / 2;
        t.rotation.z = Math.PI / 2;
      } else {
        t.position.set(center + edgeOffset, 0.03, p);
        t.rotation.x = -Math.PI / 2;
      }
      t.updateMatrix();
      laneTransforms.push(t.matrix.clone());
    }
  };
  for (const road of CITY_LAYOUT.roadX) {
    for (const off of [-road.w / 4, road.w / 4]) addLaneRun(false, road.x, 150, off);
  }
  for (const road of CITY_LAYOUT.roadZ) {
    for (const off of [-road.w / 4, road.w / 4]) addLaneRun(true, road.z, 150, off);
  }
  const laneMesh = new THREE.InstancedMesh(laneGeo, laneMat, laneTransforms.length);
  laneTransforms.forEach((m, i) => laneMesh.setMatrixAt(i, m));
  laneMesh.instanceMatrix.needsUpdate = true;
  group.add(laneMesh);
  staticTargets.push(laneMesh);

  const stripeGeo = new THREE.PlaneGeometry(0.85, 5.2);
  const stripeTransforms = [];
  const addCrosswalk = (cx, cz, alongX, span) => {
    for (let i = -span; i <= span; i += 1) {
      const t = new THREE.Object3D();
      if (alongX) {
        t.position.set(cx + i * 1.7, 0.032, cz);
        t.rotation.x = -Math.PI / 2;
        t.rotation.z = Math.PI / 2;
      } else {
        t.position.set(cx, 0.032, cz + i * 1.7);
        t.rotation.x = -Math.PI / 2;
      }
      t.updateMatrix();
      stripeTransforms.push(t.matrix.clone());
    }
  };
  // 스크램블 교차로 4방향 + 대각선
  addCrosswalk(0, -13.6, true, 6);
  addCrosswalk(0, 13.6, true, 6);
  addCrosswalk(-13.6, 0, false, 6);
  addCrosswalk(13.6, 0, false, 6);
  const diagGeo = new THREE.PlaneGeometry(0.85, 8.5);
  for (const s of [-1, 1]) {
    for (let i = -3; i <= 3; i++) {
      const t = new THREE.Object3D();
      t.position.set(i * 1.9, 0.034, i * 1.9 * s);
      t.rotation.x = -Math.PI / 2;
      t.rotation.z = (Math.PI / 4) * s;
      t.updateMatrix();
      stripeTransforms.push(t.matrix.clone());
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

  /* ------------------------------------------------------------ 맨홀 */
  const manholeGeo = new THREE.CircleGeometry(0.55, 14);
  const manholeMat = new THREE.MeshStandardMaterial({ color: 0x2b2f36, roughness: 0.7, metalness: 0.5 });
  const manholeTransforms = [];
  for (let i = 0; i < 42; i++) {
    const onX = rand() > 0.5;
    const t = new THREE.Object3D();
    if (onX) t.position.set((rand() - 0.5) * 300, 0.028, (Math.floor(rand() * 5) - 2) * 52 + (rand() - 0.5) * 12);
    else t.position.set((Math.floor(rand() * 5) - 2) * 52 + (rand() - 0.5) * 12, 0.028, (rand() - 0.5) * 300);
    t.rotation.x = -Math.PI / 2;
    t.updateMatrix();
    manholeTransforms.push(t.matrix.clone());
  }
  const manholeMesh = new THREE.InstancedMesh(manholeGeo, manholeMat, manholeTransforms.length);
  manholeTransforms.forEach((m, i) => manholeMesh.setMatrixAt(i, m));
  manholeMesh.instanceMatrix.needsUpdate = true;
  group.add(manholeMesh);
  staticTargets.push(manholeMesh);

  /* ------------------------------------------------------------- 빌딩 */
  const acGeo = new THREE.BoxGeometry(1.5, 0.95, 0.85);
  const acTransforms = [];
  const tankGeo = new THREE.CylinderGeometry(1.1, 1.1, 1.8, 10);
  const tankTransforms = [];
  const antennaGeo = new THREE.CylinderGeometry(0.06, 0.09, 7, 6);

  function addBuilding({ x, z, w, d, h, facing, detail = 1, forcedFacade = null }) {
    const facade = forcedFacade !== null ? facades[forcedFacade % facades.length] : facades[Math.floor(rand() * facades.length)];
    const mats = [facade, facade, roofMat, roofMat, facade, facade];
    const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats);
    box.position.set(x, h / 2 + 0.18, z);
    box.castShadow = false;
    box.receiveShadow = true;
    group.add(box);
    staticTargets.push(box);

    colliders.push({
      minX: x - w / 2,
      maxX: x + w / 2,
      minZ: z - d / 2,
      maxZ: z + d / 2,
      height: h
    });

    // 거리 쪽 방향 벡터
    const dir = { x: 0, z: 0 };
    if (facing === "north") dir.z = -1;
    else if (facing === "south") dir.z = 1;
    else if (facing === "west") dir.x = -1;
    else dir.x = 1;
    const frontOffset = facing === "north" || facing === "south" ? d / 2 : w / 2;
    const frontX = x + dir.x * (frontOffset + 0.06);
    const frontZ = z + dir.z * (frontOffset + 0.06);
    const frontW = facing === "north" || facing === "south" ? w : d;

    if (detail > 0) {
      // 1층 쇼윈도
      const shopMap = shopfrontMaps[Math.floor(rand() * shopfrontMaps.length)];
      const shop = new THREE.Mesh(
        new THREE.PlaneGeometry(frontW * 0.94, 5.6),
        new THREE.MeshBasicMaterial({ map: shopMap, toneMapped: false })
      );
      shop.position.set(frontX, 3.0, frontZ);
      shop.rotation.y = facing === "north" ? Math.PI : facing === "south" ? 0 : facing === "west" ? -Math.PI / 2 : Math.PI / 2;
      group.add(shop);
      staticTargets.push(shop);

      // 차양
      const awning = new THREE.Mesh(
        new THREE.BoxGeometry(frontW * 0.9, 0.16, 1.5),
        new THREE.MeshStandardMaterial({
          color: [0x7a1f24, 0x1f3a6a, 0x255a3a, 0x3a3050][Math.floor(rand() * 4)],
          roughness: 0.8
        })
      );
      awning.position.set(
        frontX + dir.x * 0.75,
        5.9,
        frontZ + dir.z * 0.75
      );
      awning.rotation.y = facing === "north" || facing === "south" ? 0 : Math.PI / 2;
      group.add(awning);
      staticTargets.push(awning);

      // 네온 세로 간판
      if (rand() < 0.62) {
        const signMat = new THREE.MeshBasicMaterial({
          map: signMaps[Math.floor(rand() * signMaps.length)],
          toneMapped: false,
          transparent: true,
          side: THREE.DoubleSide
        });
        const signH = 5 + rand() * 7;
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.35, signH), signMat);
        const sideOffset = frontW * (0.25 + rand() * 0.2);
        if (facing === "north" || facing === "south") {
          sign.position.set(x + (rand() > 0.5 ? 1 : -1) * sideOffset, 9 + rand() * 6, frontZ + dir.z * 0.9);
          sign.rotation.y = facing === "north" ? Math.PI : 0;
        } else {
          sign.position.set(frontX + dir.x * 0.9, 9 + rand() * 6, z + (rand() > 0.5 ? 1 : -1) * sideOffset);
          sign.rotation.y = facing === "west" ? -Math.PI / 2 : Math.PI / 2;
        }
        group.add(sign);
        staticTargets.push(sign);
        flickers.push({ material: signMat, base: 1, seed: rand() * 100, speed: 3 + rand() * 9, kind: "sign" });
      }
    }

    // 옥상 설비
    if (h > 8) {
      const acCount = 1 + Math.floor(rand() * 3);
      for (let i = 0; i < acCount; i++) {
        const t = new THREE.Object3D();
        t.position.set(x + (rand() - 0.5) * (w - 3), h + 0.6 + 0.18, z + (rand() - 0.5) * (d - 3));
        t.rotation.y = rand() * TAU;
        t.updateMatrix();
        acTransforms.push(t.matrix.clone());
      }
      if (rand() < 0.5 && w > 8 && d > 8) {
        const t = new THREE.Object3D();
        t.position.set(x + (rand() - 0.5) * (w - 5), h + 1.1, z + (rand() - 0.5) * (d - 5));
        t.updateMatrix();
        tankTransforms.push(t.matrix.clone());
      }
      if (rand() < 0.55) {
        const ant = new THREE.Mesh(antennaGeo, metalMat);
        ant.position.set(x + (rand() - 0.5) * (w - 2), h + 3.5, z + (rand() - 0.5) * (d - 2));
        group.add(ant);
        staticTargets.push(ant);
        if (rand() < 0.7) {
          const warn = new THREE.Mesh(
            new THREE.SphereGeometry(0.16, 8, 8),
            new THREE.MeshBasicMaterial({ color: 0xff2b2b, toneMapped: false })
          );
          warn.position.copy(ant.position).setY(h + 7.2);
          group.add(warn);
          blinkers.push({ mesh: warn, seed: rand() * 10, speed: 1.2 + rand() * 1.6 });
        }
      }
      // 옥상 전광판
      if (detail > 0 && h > 16 && rand() < 0.3) {
        const tex = billboardMaps[Math.floor(rand() * billboardMaps.length)].clone();
        tex.needsUpdate = true;
        tex.wrapS = THREE.RepeatWrapping;
        const bbMat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
        const bw = Math.min(w * 0.9, 12);
        const bb = new THREE.Mesh(new THREE.PlaneGeometry(bw, bw * 0.5), bbMat);
        if (facing === "north" || facing === "south") {
          bb.position.set(x, h - 5, frontZ + dir.z * 1.1);
          bb.rotation.y = facing === "north" ? Math.PI : 0;
        } else {
          bb.position.set(frontX + dir.x * 1.1, h - 5, z);
          bb.rotation.y = facing === "west" ? -Math.PI / 2 : Math.PI / 2;
        }
        group.add(bb);
        staticTargets.push(bb);
        billboards.push({ texture: tex, speed: 0.02 + rand() * 0.05 });
      }
    }
  }

  /* 셀(블록) 생성 */
  const xRanges = cellRanges(CITY_LAYOUT.roadX);
  const zRanges = cellRanges(CITY_LAYOUT.roadZ);
  const plaza = CITY_LAYOUT.plaza;
  const isPlaza = (x0, x1, z0, z1) =>
    Math.abs(x0 - plaza.x0) < 1 && Math.abs(z0 - plaza.z0) < 1;

  function sidewalkPad(x0, x1, z0, z1) {
    const w = x1 - x0;
    const d = z1 - z0;
    const pad = new THREE.Mesh(new THREE.BoxGeometry(w, 0.18, d), sidewalkMat);
    pad.position.set((x0 + x1) / 2, 0.09, (z0 + z1) / 2);
    pad.receiveShadow = true;
    group.add(pad);
    staticTargets.push(pad);
  }

  const isShrineCell = (x0, x1, z0, z1) => {
    const t = CITY_LAYOUT.sealTower;
    return t.x > x0 && t.x < x1 && t.z > z0 && t.z < z1;
  };

  function fillEdge(x0, x1, z0, z1, side, detail) {
    const horizontal = side === "north" || side === "south";
    const edgeLen = horizontal ? x1 - x0 : z1 - z0;
    // 모서리에서 겹치지 않도록 양쪽을 조금 띄운다
    const inset = 7;
    const usable = edgeLen - inset * 2;
    if (usable < 10) return;
    const count = Math.max(1, Math.round(usable / 17));
    const slot = usable / count;
    for (let i = 0; i < count; i++) {
      const w = slot - 1.2 - rand() * 1.6;
      const d = 9 + rand() * 5;
      const h = 9 + Math.pow(rand(), 1.7) * 34 + (rand() < 0.12 ? 22 : 0);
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
      const plazaCell = isPlaza(x0, x1, z0, z1);
      const shrineCell = isShrineCell(x0, x1, z0, z1);
      sidewalkPad(x0, x1, z0, z1);
      if (plazaCell || shrineCell) continue; // 안전 광장 / 봉인 사당 부지는 비워둔다
      const dist = Math.hypot((x0 + x1) / 2, (z0 + z1) / 2);
      const detail = dist < 95 ? 1 : 0;
      fillEdge(x0, x1, z0, z1, "north", detail);
      fillEdge(x0, x1, z0, z1, "south", detail);
      fillEdge(x0, x1, z0, z1, "west", detail);
      fillEdge(x0, x1, z0, z1, "east", detail);
    }
  }

  /* 외곽 블록(먼 거리, 디테일 최소) */
  const outerBlocks = [
    [-190, -110, -190, -110], [-100, 100, -200, -110], [110, 190, -190, -110],
    [-190, -110, 110, 200], [-190, -110, -100, 100], [110, 190, -190, 200],
    [-100, 100, 200, 260], [-190, -110, 200, 260], [110, 190, 200, 260]
  ];
  for (const [x0, x1, z0, z1] of outerBlocks) {
    for (let i = 0; i < 6; i++) {
      const w = 14 + rand() * 16;
      const d = 14 + rand() * 16;
      const h = 18 + rand() * 58;
      const x = x0 + rand() * (x1 - x0 - w) + w / 2;
      const z = z0 + rand() * (z1 - z0 - d) + d / 2;
      addWalkingTower(x, z, w, d, h);
    }
  }
  function addWalkingTower(x, z, w, d, h) {
    const facade = facades[Math.floor(rand() * facades.length)];
    const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [facade, facade, roofMat, roofMat, facade, facade]);
    box.position.set(x, h / 2, z);
    group.add(box);
    staticTargets.push(box);
    colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, height: h });
  }

  /* 봉인 탑: 스쿠나의 손가락이 봉인된 사당(복마어주자) */
  (function buildSealTower() {
    const { x, z, height, size } = CITY_LAYOUT.sealTower;
    const towerW = size;

    // 사당 부지: 자갈 마당
    const gravelTex = buildSidewalkTexture(THREE, 88);
    gravelTex.repeat.set(16, 16);
    const gravel = new THREE.Mesh(
      new THREE.PlaneGeometry(31, 31),
      new THREE.MeshStandardMaterial({ map: gravelTex, color: 0x8c8578, roughness: 0.98 })
    );
    gravel.rotation.x = -Math.PI / 2;
    gravel.position.set(x, 0.21, z);
    group.add(gravel);
    staticTargets.push(gravel);

    const tower = new THREE.Mesh(
      new THREE.BoxGeometry(towerW, height, towerW),
      [facades[2], facades[2], roofMat, roofMat, facades[2], facades[2]]
    );
    tower.position.set(x, height / 2 + 0.18, z);
    group.add(tower);
    staticTargets.push(tower);
    colliders.push({
      minX: x - towerW / 2,
      maxX: x + towerW / 2,
      minZ: z - towerW / 2,
      maxZ: z + towerW / 2,
      height
    });

    // 옥상 상단 사당 지붕(팔작지붕 느낌)
    const deck = new THREE.Mesh(new THREE.BoxGeometry(towerW + 3, 1.2, towerW + 3), roofMat);
    deck.position.set(x, height + 0.8, z);
    group.add(deck);
    staticTargets.push(deck);

    const roofMatDark = new THREE.MeshStandardMaterial({ color: 0x14161c, roughness: 0.8 });
    for (let i = 0; i < 3; i++) {
      const tier = new THREE.Mesh(new THREE.ConeGeometry(towerW * (0.72 - i * 0.16), 3.2, 4), roofMatDark);
      tier.rotation.y = Math.PI / 4;
      tier.position.set(x, height + 3.2 + i * 2.4, z);
      group.add(tier);
      staticTargets.push(tier);
    }

    // 붉은 사당 기둥 + 봉인 문양
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x7a1a1a, roughness: 0.7, emissive: 0x2a0404, emissiveIntensity: 0.6 });
    for (const [ox, oz] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.45, 6, 8), pillarMat);
      pillar.position.set(x + ox * (towerW / 2 - 1.6), height + 4.5, z + oz * (towerW / 2 - 1.6));
      group.add(pillar);
      staticTargets.push(pillar);
    }
    const sealGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(towerW * 0.8, towerW * 0.8),
      new THREE.MeshBasicMaterial({
        map: signMaps[0],
        color: 0xff3030,
        transparent: true,
        opacity: 0.22,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false
      })
    );
    sealGlow.rotation.x = -Math.PI / 2;
    sealGlow.position.set(x, height + 1.45, z);
    group.add(sealGlow);
    flickers.push({ material: sealGlow.material, base: 0.22, seed: 3, speed: 2.2, kind: "seal" });

    // 사당 담장
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x2a2a2f, roughness: 0.9 });
    const wallLen = 31;
    for (const [wx, wz, ww, wd] of [
      [x, z - wallLen / 2, wallLen, 0.5],
      [x, z + wallLen / 2, wallLen, 0.5],
      [x - wallLen / 2, z, 0.5, wallLen],
      [x + wallLen / 2, z, 0.5, wallLen]
    ]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(ww, 2.4, wd), wallMat);
      wall.position.set(wx, 1.4, wz);
      group.add(wall);
      staticTargets.push(wall);
    }

    // 입구 도리이(붉은 문)
    const toriiMat = new THREE.MeshStandardMaterial({ color: 0x9a1c1c, roughness: 0.6, emissive: 0x2c0505, emissiveIntensity: 0.7 });
    const torii = new THREE.Group();
    for (const ox of [-3.2, 3.2]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 7, 10), toriiMat);
      post.position.set(ox, 3.5, 0);
      torii.add(post);
    }
    const lintelTop = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.55, 0.7), toriiMat);
    lintelTop.position.set(0, 7.1, 0);
    const lintelMid = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.4, 0.5), toriiMat);
    lintelMid.position.set(0, 6.1, 0);
    torii.add(lintelTop, lintelMid);
    torii.position.set(x, 0.2, z - wallLen / 2 - 1.6);
    group.add(torii);
    staticTargets.push(torii);

    // 돌등롱
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x6e6a63, roughness: 0.95 });
    for (const ox of [-9, 9]) {
      const lantern = new THREE.Group();
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.63, 0.5, 8), stoneMat);
      base.position.y = 0.25;
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 2.1, 8), stoneMat);
      shaft.position.y = 1.5;
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.6, 6), stoneMat);
      cap.position.y = 2.85;
      const light = new THREE.Mesh(
        new THREE.SphereGeometry(0.3, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xffb15e, toneMapped: false })
      );
      light.position.y = 2.3;
      lantern.add(base, shaft, cap, light);
      lantern.position.set(x + ox, 0.2, z - wallLen / 2 + 1.2);
      group.add(lantern);
      staticTargets.push(lantern);
      flickers.push({ material: light.material, base: 1, seed: ox, speed: 5.2, kind: "seal" });
    }
  })();

  /* ---------------------------------------------------- 안전 광장 정비 */
  (function buildPlaza() {
    const cx = (plaza.x0 + plaza.x1) / 2;
    const cz = (plaza.z0 + plaza.z1) / 2;
    // 광장 바닥 포장(붉은 벽돌)
    const brickTex = buildSidewalkTexture(THREE, 44);
    brickTex.repeat.set(10, 10);
    const brickMat = new THREE.MeshStandardMaterial({ map: brickTex, color: 0xb98a6e, roughness: 0.9 });
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(plaza.x1 - plaza.x0 - 1, plaza.z1 - plaza.z0 - 1), brickMat);
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(cx, 0.2, cz);
    group.add(pad);
    staticTargets.push(pad);

    // 나무
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3a2c22, roughness: 0.95 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x1c3324, roughness: 0.9, emissive: 0x08130c, emissiveIntensity: 0.4 });
    for (const [tx, tz] of [[-41, -16], [-41, -41], [-16, -41], [-15, -16]]) {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.38, 4.2, 7), trunkMat);
      trunk.position.set(tx, 2.2, tz);
      group.add(trunk);
      staticTargets.push(trunk);
      for (let i = 0; i < 3; i++) {
        const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(1.6 + i * 0.35, 0), leafMat);
        leaf.position.set(tx + (rand() - 0.5) * 1.2, 4.4 + i * 0.7, tz + (rand() - 0.5) * 1.2);
        group.add(leaf);
        staticTargets.push(leaf);
      }
    }
    // 벤치

    const benchMat = new THREE.MeshStandardMaterial({ color: 0x4a3b2c, roughness: 0.85 });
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
  })();

  /* ------------------------------------------------ 인스턴스 마감 처리 */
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

  /* --------------------------------------------------- 가로등 (인스턴스) */
  const lampPoleGeo = new THREE.CylinderGeometry(0.11, 0.15, 8.4, 7);
  const lampHeadGeo = new THREE.BoxGeometry(1.5, 0.22, 0.7);
  const lampPoleM = [];
  const lampHeadM = [];
  const lampPositions = [];
  for (const road of CITY_LAYOUT.roadX) {
    for (let p = -150; p <= 150; p += 24) {
      for (const side of [-1, 1]) {
        if (Math.abs(p) < 18) continue;
        const x = road.x + side * (road.w / 2 + 1.6);
        const t = new THREE.Object3D();
        t.position.set(x, 4.2, p);
        t.updateMatrix();
        lampPoleM.push(t.matrix.clone());
        const th = new THREE.Object3D();
        th.position.set(x - side * 0.6, 8.2, p);
        th.updateMatrix();
        lampHeadM.push(th.matrix.clone());
        lampPositions.push(new THREE.Vector3(x - side * 0.6, 8.1, p));
      }
    }
  }
  for (const road of CITY_LAYOUT.roadZ) {
    for (let p = -150; p <= 150; p += 24) {
      for (const side of [-1, 1]) {
        if (Math.abs(p) < 18) continue;
        const z = road.z + side * (road.w / 2 + 1.6);
        const t = new THREE.Object3D();
        t.position.set(p, 4.2, z);
        t.updateMatrix();
        lampPoleM.push(t.matrix.clone());
        const th = new THREE.Object3D();
        th.position.set(p, 8.2, z - side * 0.6);
        th.updateMatrix();
        lampHeadM.push(th.matrix.clone());
        lampPositions.push(new THREE.Vector3(p, 8.1, z - side * 0.6));
      }
    }
  }
  commitInstances(lampPoleGeo, darkMetalMat, lampPoleM);
  commitInstances(lampHeadGeo, glowLampMat, lampHeadM);

  /* 가로등 불빛 번짐(가산 스프라이트) — 드로우콜 1개 */
  (function buildLampHalo() {
    const positions = [];
    const sizes = [];
    const colors = [];
    for (const p of lampPositions) {
      positions.push(p.x, p.y, p.z);
      sizes.push(3.2);
      colors.push(1, 0.86, 0.6);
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
          gl_PointSize = aSize * uPixelRatio * (26.0 / max(1.0, -mv.z));
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        void main() {
          vec2 d = gl_PointCoord - vec2(0.5);
          float r = length(d);
          float a = smoothstep(0.5, 0.0, r);
          a = a * a * 0.55;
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

  /* ------------------------------------------------------------ 전신주 */
  (function buildUtilityPoles() {
    const poleGeo = new THREE.CylinderGeometry(0.17, 0.24, 11, 7);
    const transforms = [];
    const wirePoints = [];
    const lineStarts = [];
    for (const road of CITY_LAYOUT.roadZ) {
      for (let p = -140; p <= 140; p += 26) {
        if (Math.abs(p) < 20) continue;
        const x = road.z + road.w / 2 + 2.6;
        const zz = p;
        const t = new THREE.Object3D();
        t.position.set(x, 5.5, zz);
        t.updateMatrix();
        transforms.push(t.matrix.clone());
        lineStarts.push(new THREE.Vector3(x, 9.4, zz));
      }
    }
    for (const road of CITY_LAYOUT.roadX) {
      for (let p = -140; p <= 140; p += 26) {
        if (Math.abs(p) < 20) continue;
        const z = road.x + road.w / 2 + 2.6;
        const x = p;
        const t = new THREE.Object3D();
        t.position.set(x, 5.5, z);
        t.updateMatrix();
        transforms.push(t.matrix.clone());
        lineStarts.push(new THREE.Vector3(x, 9.4, z));
      }
    }
    commitInstances(poleGeo, concreteMat, transforms);
    // 전선(처진 곡선) — 전신주를 가까운 순서로 이어 붙인다
    for (let i = 0; i < lineStarts.length; i++) {
      for (let j = i + 1; j < lineStarts.length; j++) {
        const a = lineStarts[i];
        const b = lineStarts[j];
        const dist = a.distanceTo(b);
        if (dist > 30 || dist < 1) continue;
        const segs = 6;
        for (let s = 0; s < segs; s++) {
          const t0 = s / segs;
          const t1 = (s + 1) / segs;
          const sag = (tt) => -Math.sin(tt * Math.PI) * 1.1;
          wirePoints.push(
            a.x + (b.x - a.x) * t0, a.y + (b.y - a.y) * t0 + sag(t0), a.z + (b.z - a.z) * t0,
            a.x + (b.x - a.x) * t1, a.y + (b.y - a.y) * t1 + sag(t1), a.z + (b.z - a.z) * t1
          );
        }
      }
    }
    if (wirePoints.length) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(wirePoints, 3));
      const lines = new THREE.LineSegments(
        geo,
        new THREE.LineBasicMaterial({ color: 0x0a0c10, transparent: true, opacity: 0.85 })
      );
      group.add(lines);
      staticTargets.push(lines);
    }
  })();

  /* ------------------------------------------------------------ 신호등 */
  (function buildTrafficLights() {
    const headGeo = new THREE.BoxGeometry(0.7, 1.9, 0.6);
    const headMat = new THREE.MeshStandardMaterial({ color: 0x1b1f26, roughness: 0.7 });
    const lampGeo = new THREE.CircleGeometry(0.2, 10);
    const mats = {
      red: new THREE.MeshBasicMaterial({ color: 0xff2f2f, toneMapped: false }),
      yellow: new THREE.MeshBasicMaterial({ color: 0xffcf3a, toneMapped: false }),
      green: new THREE.MeshBasicMaterial({ color: 0x3dff9a, toneMapped: false })
    };
    const groups = [];
    for (const [x, z, rot] of [[-14, -14, 0], [14, -14, Math.PI / 2], [14, 14, Math.PI], [-14, 14, -Math.PI / 2]]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 6.2, 6), darkMetalMat);
      pole.position.set(x, 3.1, z);
      group.add(pole);
      staticTargets.push(pole);
      const head = new THREE.Mesh(headGeo, headMat);
      head.position.set(x, 5.4, z);
      head.rotation.y = rot;
      group.add(head);
      staticTargets.push(head);
      const lamps = [];
      const offsets = [0.6, 0, -0.6];
      ["red", "yellow", "green"].forEach((key, i) => {
        const lamp = new THREE.Mesh(lampGeo, mats[key]);
        lamp.position.set(
          x + Math.cos(rot) * 0.32,
          5.4 + offsets[i],
          z - Math.sin(rot) * 0.32
        );
        lamp.rotation.y = rot;
        group.add(lamp);
        staticTargets.push(lamp);
        lamps.push({ mesh: lamp, key });
      });
      groups.push(lamps);
    }
    blinkers.push({ traffic: groups, seed: 0, speed: 1, kind: "traffic" });
  })();

  /* --------------------------------------------------------- 자판기/차량 */
  (function buildVendingMachines() {
    const positions = [
      [-13.2, -30, Math.PI / 2], [-13.2, -34, Math.PI / 2], [13.2, 26, -Math.PI / 2],
      [26, 13.2, Math.PI], [-30, -13.2, 0], [13.2, 44, -Math.PI / 2], [44, -13.2, 0], [-60, 13.2, Math.PI]
    ];
    positions.forEach(([x, z, rot], i) => {
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(1.15, 2.1, 0.85),
        new THREE.MeshStandardMaterial({ color: 0x151a22, roughness: 0.5, metalness: 0.35 })
      );
      body.position.set(x, 1.24, z);
      body.rotation.y = rot;
      group.add(body);
      staticTargets.push(body);
      const front = new THREE.Mesh(
        new THREE.PlaneGeometry(1.05, 1.95),
        new THREE.MeshBasicMaterial({ map: vendingMaps[i % vendingMaps.length], toneMapped: false })
      );
      front.position.set(x + Math.sin(rot) * 0.44, 1.24, z + Math.cos(rot) * 0.44);
      front.rotation.y = rot;
      group.add(front);
      staticTargets.push(front);
      flickers.push({ material: front.material, base: 1, seed: i * 7, speed: 0.6 + i * 0.1, kind: "vending" });
    });
  })();

  (function buildParkedCars() {
    const colors = [0x1b2530, 0x2c2f36, 0x6a1f22, 0xd8dde6, 0x1d3b2a, 0x2b2340];
    const spots = [
      [-8.4, -34, 0], [8.4, 30, Math.PI], [-8.4, 46, 0], [8.4, -50, Math.PI],
      [-44, -8.4, Math.PI / 2], [44, 8.4, -Math.PI / 2], [-60, 8.4, -Math.PI / 2], [60, -8.4, Math.PI / 2]
    ];
    spots.forEach(([x, z, rot], i) => {
      const car = new THREE.Group();
      const bodyMat = new THREE.MeshStandardMaterial({ color: colors[i % colors.length], roughness: 0.32, metalness: 0.72 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.75, 4.3), bodyMat);
      body.position.y = 0.72;
      const cabin = new THREE.Mesh(
        new THREE.BoxGeometry(1.72, 0.66, 2.2),
        new THREE.MeshStandardMaterial({ color: 0x0b1018, roughness: 0.18, metalness: 0.5, emissive: 0x0a1420, emissiveIntensity: 0.35 })
      );
      cabin.position.set(0, 1.38, -0.15);
      car.add(body, cabin);
      const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.26, 10);
      const wheelMat = new THREE.MeshStandardMaterial({ color: 0x0a0b0e, roughness: 0.95 });
      for (const [wx, wz] of [[-0.92, 1.35], [0.92, 1.35], [-0.92, -1.35], [0.92, -1.35]]) {
        const wheel = new THREE.Mesh(wheelGeo, wheelMat);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(wx, 0.36, wz);
        car.add(wheel);
      }
      const tail = new THREE.Mesh(
        new THREE.BoxGeometry(1.6, 0.14, 0.08),
        new THREE.MeshBasicMaterial({ color: 0xff2b40, toneMapped: false })
      );
      tail.position.set(0, 0.86, 2.16);
      car.add(tail);
      car.position.set(x, 0.02, z);
      car.rotation.y = rot;
      group.add(car);
      staticTargets.push(car);
      colliders.push({
        minX: x - 1.6, maxX: x + 1.6, minZ: z - 1.6, maxZ: z + 1.6, height: 1.6, low: true
      });
    });
  })();

  /* ----------------------------------------------------------- 가드레일 */
  (function buildGuardrails() {
    const postGeo = new THREE.BoxGeometry(0.12, 1.05, 0.12);
    const postMat = new THREE.MeshStandardMaterial({ color: 0x9aa0aa, roughness: 0.55, metalness: 0.6 });
    const transforms = [];
    const railMat = new THREE.MeshStandardMaterial({ color: 0xb9c0ca, roughness: 0.45, metalness: 0.7 });
    for (const road of CITY_LAYOUT.roadX) {
      for (const side of [-1, 1]) {
        const x = road.x + side * (road.w / 2 + 0.5);
        for (let p = -120; p <= 120; p += 2.4) {
          if (Math.abs(p) < 16) continue;
          if (Math.abs(Math.abs(p) - 52) < 9 || Math.abs(p) < 16) continue;
          const t = new THREE.Object3D();
          t.position.set(x, 0.62, p);
          t.updateMatrix();
          transforms.push(t.matrix.clone());
        }
        for (let seg = -120; seg < 120; seg += 24) {
          if (Math.abs(seg) < 16) continue;
          const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, 20), railMat);
          rail.position.set(x, 0.98, seg + 10);
          group.add(rail);
          staticTargets.push(rail);
        }
      }
    }
    commitInstances(postGeo, postMat, transforms);
  })();

  /* ------------------------------------------------------ 물웅덩이 반사 */
  (function buildPuddles() {
    if (quality === "low") return;
    const geo = new THREE.PlaneGeometry(1, 1);
    const mat = new THREE.MeshBasicMaterial({
      map: puddleMap,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false
    });
    const count = isMobile ? 14 : 26;
    for (let i = 0; i < count; i++) {
      const alongX = rand() > 0.5;
      const puddle = new THREE.Mesh(geo, mat);
      const road = alongX
        ? CITY_LAYOUT.roadZ[Math.floor(rand() * CITY_LAYOUT.roadZ.length)]
        : CITY_LAYOUT.roadX[Math.floor(rand() * CITY_LAYOUT.roadX.length)];
      const t = (rand() - 0.5) * 240;
      if (alongX) puddle.position.set(road.z + (rand() - 0.5) * 8, 0.038, t);
      else puddle.position.set(t, 0.038, road.x + (rand() - 0.5) * 8);
      puddle.rotation.x = -Math.PI / 2;
      puddle.rotation.z = rand() * TAU;
      const s = 3 + rand() * 7;
      puddle.scale.set(s, s * (0.5 + rand() * 0.6), 1);
      group.add(puddle);
      staticTargets.push(puddle);
    }
  })();

  /* ---------------------------------------------------- 먼 스카이라인 */
  (function buildSkyline() {
    const skylineTex = buildSkylineTexture(THREE, 61);
    const mat = new THREE.MeshBasicMaterial({ map: skylineTex, transparent: true, depthWrite: false, toneMapped: false });
    const geo = new THREE.CylinderGeometry(320, 320, 150, 48, 1, true);
    const ring = new THREE.Mesh(geo, mat);
    ring.position.y = 60;
    ring.material.side = THREE.BackSide;
    group.add(ring);

    const ring2 = new THREE.Mesh(
      new THREE.CylinderGeometry(420, 420, 210, 48, 1, true),
      new THREE.MeshBasicMaterial({
        map: buildSkylineTexture(THREE, 62),
        transparent: true,
        opacity: 0.7,
        depthWrite: false,
        toneMapped: false,
        side: THREE.BackSide
      })
    );
    ring2.position.y = 90;
    group.add(ring2);

    // 하늘
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(560, 32, 20),
      new THREE.MeshBasicMaterial({ map: buildSkyTexture(THREE), side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false })
    );
    group.add(sky);
  })();

  /* --------------------------------------------------------------- 비 */
  let rain = null;
  let rainGeo = null;
  let rainPositions = null;
  let rainSpeeds = null;
  if (quality !== "low") {
    const count = isMobile ? 420 : 900;
    rainPositions = new Float32Array(count * 6);
    rainSpeeds = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const x = (rand() - 0.5) * 70;
      const z = (rand() - 0.5) * 70;
      const y = rand() * 26;
      const len = 0.5 + rand() * 0.9;
      rainPositions[i * 6 + 0] = x;
      rainPositions[i * 6 + 1] = y;
      rainPositions[i * 6 + 2] = z;
      rainPositions[i * 6 + 3] = x + 0.05;
      rainPositions[i * 6 + 4] = y - len;
      rainPositions[i * 6 + 5] = z;
      rainSpeeds[i] = 24 + rand() * 18;
    }
    rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute("position", new THREE.BufferAttribute(rainPositions, 3));
    rain = new THREE.LineSegments(
      rainGeo,
      new THREE.LineBasicMaterial({
        color: 0xa9c6ff,
        transparent: true,
        opacity: 0.24,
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
    // 네온 깜빡임
    for (const item of flickers) {
      const wave = Math.sin(elapsed * item.speed + item.seed);
      if (item.kind === "sign") {
        const stutter = wave > 0.86 ? 0.55 : 1;
        const val = item.base * (0.82 + 0.18 * Math.abs(wave)) * stutter;
        item.material.opacity = Math.min(1, val);
      } else if (item.kind === "seal") {
        item.material.opacity = item.base * (0.7 + 0.3 * Math.abs(Math.sin(elapsed * 1.6)));
      } else {
        item.material.opacity = 1;
      }
    }
    for (const item of blinkers) {
      if (item.kind === "traffic") {
        trafficTimer += delta;
        if (trafficTimer > 4.6) {
          trafficTimer = 0;
          trafficState = (trafficState + 1) % 3;
        }
        for (const lamps of item.traffic) {
          for (const lamp of lamps) {
            const on =
              (trafficState === 0 && lamp.key === "red") ||
              (trafficState === 1 && lamp.key === "green") ||
              (trafficState === 2 && lamp.key === "yellow");
            lamp.mesh.scale.setScalar(on ? 1 : 0.68);
            lamp.mesh.visible = on;
          }
        }
      } else if (item.mesh) {
        const blink = Math.sin(elapsed * item.speed + item.seed) > 0.7 ? 1 : 0.15;
        item.mesh.scale.setScalar(0.6 + blink * 0.9);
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
        if (arr[i * 6 + 4] < 0) {
          const len = arr[i * 6 + 1] - arr[i * 6 + 4];
          arr[i * 6 + 1] = 26 + Math.random() * 4;
          arr[i * 6 + 4] = arr[i * 6 + 1] - len;
        }
      }
      rainGeo.attributes.position.needsUpdate = true;
      rain.position.set(camera.position.x, 0, camera.position.z);
    }
  }

  /* 충돌: 원형 플레이어를 AABB 밖으로 밀어낸다 */
  function resolveCollision(pos, radius = 0.45) {
    for (const c of colliders) {
      if (c.low && pos.y > 1.6) continue;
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
        // AABB 내부: 가장 가까운 면으로 탈출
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
      if (x > c.minX - radius && x < c.maxX + radius && z > c.minZ - radius && z < c.maxZ + radius) {
        return true;
      }
    }
    return false;
  }

  return {
    group,
    colliders,
    update,
    resolveCollision,
    isInsideBuilding,
    layout: CITY_LAYOUT,
    counts: {
      buildings: colliders.length,
      laneDashes: laneTransforms.length,
      stars: stripeTransforms.length
    }
  };
}
