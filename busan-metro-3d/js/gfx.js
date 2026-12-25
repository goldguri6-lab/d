/* ============================================================
   GFX — Three.js 부트스트랩 · 조명 · 절차적 CanvasTexture · 재질 · 병합 빌더
   (사진 에셋 없음: 모든 재질은 PBR + 절차적 캔버스 텍스처)
   ============================================================ */
'use strict';

const G_BOX = new THREE.BoxGeometry(1,1,1);
const G_CYL = new THREE.CylinderGeometry(1,1,1,10);
const G_SPH = new THREE.SphereGeometry(1,12,8);
const G_PLANE = new THREE.PlaneGeometry(1,1);
const G_CONE = new THREE.ConeGeometry(1,1,8);

let renderer = null, scene = null, showScene = null, showCamera = null, camera = null;
let IS_SOFTWARE = false;
let canvasEl = null;

/* dynamic lights owned by gfx */
const LIGHTS = { hemi:null, sun:null, points:[] };

/* ---------------- texture helper ---------------- */
function cvsTex(w, h, draw, opts){
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (opts && opts.repeat){ t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(opts.repeat[0], opts.repeat[1]); }
  if (opts && opts.wrap){ t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  return t;
}
function noiseDots(g, w, h, n, colors, rmin, rmax){
  for (let i=0;i<n;i++){
    g.fillStyle = colors[(Math.random()*colors.length)|0];
    const r = rmin + Math.random()*(rmax-rmin);
    g.globalAlpha = 0.25 + Math.random()*0.5;
    g.beginPath(); g.arc(Math.random()*w, Math.random()*h, r, 0, 6.283); g.fill();
  }
  g.globalAlpha = 1;
}

/* ---------------- procedural textures ---------------- */
const TEX = {};
function buildTextures(){
  // 터널 콘크리트 (세그먼트 이음매 + 얼룩 + 케이블 그림자)
  TEX.wall = cvsTex(256, 256, (g,w,h) => {
    g.fillStyle = '#7d8a93'; g.fillRect(0,0,w,h);
    const gr = g.createLinearGradient(0,0,0,h); gr.addColorStop(0,'rgba(255,255,255,0.14)'); gr.addColorStop(0.5,'rgba(0,0,0,0.04)'); gr.addColorStop(1,'rgba(0,0,0,0.22)');
    g.fillStyle = gr; g.fillRect(0,0,w,h);
    noiseDots(g,w,h,900,['#5a666e','#93a0a8','#68757d','#a2aeb5'],0.6,2.2);
    for (let x=0; x<w; x+=64){ g.fillStyle='rgba(20,28,34,0.5)'; g.fillRect(x,0,2,h); g.fillStyle='rgba(255,255,255,0.12)'; g.fillRect(x+2,0,1,h); }
    for (let y=0; y<h; y+=128){ g.fillStyle='rgba(20,28,34,0.42)'; g.fillRect(0,y,w,2); }
    g.fillStyle='rgba(18,24,28,0.32)';
    for (let i=0;i<14;i++){ const x=Math.random()*w, y=Math.random()*h*0.6; g.fillRect(x,y,2+Math.random()*3,20+Math.random()*70); }
    g.fillStyle='#2c373e'; g.fillRect(0,196,w,10); g.fillRect(0,212,w,5);
  }, { wrap:true });

  // 자갈 도상
  TEX.ballast = cvsTex(256, 256, (g,w,h) => {
    g.fillStyle = '#4b463f'; g.fillRect(0,0,w,h);
    noiseDots(g,w,h,3800,['#6b645a','#3a352f','#857c6f','#57504a','#2c2823','#94897c'],0.8,3.4);
  }, { wrap:true });

  // 승강장 타일 벽
  TEX.tile = cvsTex(256, 256, (g,w,h) => {
    g.fillStyle = '#dfe5e0'; g.fillRect(0,0,w,h);
    const cols = ['#e8eee9','#d5ddd7','#e1e8e2','#ccd6d0'];
    for (let y=0;y<8;y++) for (let x=0;x<8;x++){ g.fillStyle = cols[(x*3+y*5+((x*y)%3))%4]; g.fillRect(x*32+1,y*32+1,30,30); }
    g.strokeStyle = 'rgba(120,135,128,0.55)'; g.lineWidth = 1.5;
    for (let i=0;i<=8;i++){ g.beginPath(); g.moveTo(i*32,0); g.lineTo(i*32,h); g.stroke(); g.beginPath(); g.moveTo(0,i*32); g.lineTo(w,i*32); g.stroke(); }
    const gr = g.createLinearGradient(0,0,0,h); gr.addColorStop(0,'rgba(0,0,0,0.18)'); gr.addColorStop(0.3,'rgba(0,0,0,0)'); gr.addColorStop(1,'rgba(0,0,0,0.2)');
    g.fillStyle = gr; g.fillRect(0,0,w,h);
  }, { wrap:true });

  // 승강장 콘크리트 바닥
  TEX.plat = cvsTex(256, 256, (g,w,h) => {
    g.fillStyle = '#9ea6a8'; g.fillRect(0,0,w,h);
    noiseDots(g,w,h,1200,['#8a9294','#b2bab9','#7c8587','#aab2b2'],0.8,2.0);
    g.strokeStyle = 'rgba(70,80,84,0.5)'; g.lineWidth = 2;
    for (let x=0;x<=w;x+=64){ g.beginPath(); g.moveTo(x,0); g.lineTo(x,h); g.stroke(); }
    for (let y=0;y<=h;y+=64){ g.beginPath(); g.moveTo(0,y); g.lineTo(w,y); g.stroke(); }
  }, { wrap:true });

  // 잔디 / 들판
  TEX.grass = cvsTex(256, 256, (g,w,h) => {
    g.fillStyle = '#5f9145'; g.fillRect(0,0,w,h);
    noiseDots(g,w,h,1800,['#4f7f38','#79aa59','#578a40','#6fa04e','#3f6c2c'],1.0,3.0);
    g.strokeStyle = 'rgba(40,70,30,0.25)'; g.lineWidth = 1;
    for (let i=0;i<200;i++){ const x=Math.random()*w,y=Math.random()*h; g.beginPath(); g.moveTo(x,y); g.lineTo(x+(Math.random()-0.5)*6,y-4-Math.random()*5); g.stroke(); }
  }, { wrap:true });

  // 도로 (차선 4개, 가로 = x 방향 / 세로 = z 방향)
  TEX.road = cvsTex(256, 256, (g,w,h) => {
    g.fillStyle = '#34383b'; g.fillRect(0,0,w,h);
    noiseDots(g,w,h,1500,['#2a2e31','#44494c','#3b4043','#50565a'],0.8,2.2);
    // center double yellow
    g.fillStyle = '#e8c22a'; g.fillRect(124,0,3,128); g.fillRect(124,128,3,128); g.fillRect(131,0,3,128); g.fillRect(131,128,3,128);
    // dashed white lanes
    g.fillStyle = '#e9eeee';
    for (const x of [62, 194]){ g.fillRect(x,8,3,110); g.fillRect(x,136,3,110); }
    // edge lines
    g.fillStyle = 'rgba(235,240,240,0.85)'; g.fillRect(3,0,3,h); g.fillRect(250,0,3,h);
  }, { wrap:true });

  // 물 (반짝이는 강/바다)
  TEX.water = cvsTex(256, 256, (g,w,h) => {
    const gr = g.createLinearGradient(0,0,0,h); gr.addColorStop(0,'#2f7aa8'); gr.addColorStop(0.5,'#2a6f9e'); gr.addColorStop(1,'#23608c');
    g.fillStyle = gr; g.fillRect(0,0,w,h);
    for (let i=0;i<160;i++){
      g.strokeStyle = 'rgba(190,230,250,' + (0.10 + Math.random()*0.35).toFixed(2) + ')';
      g.lineWidth = 1 + Math.random()*1.8;
      const x = Math.random()*w, y = Math.random()*h, l = 8 + Math.random()*38;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l*0.5, y - 2 - Math.random()*3, x + l, y); g.stroke();
    }
    for (let i=0;i<120;i++){
      g.fillStyle = 'rgba(235,248,255,' + (0.2 + Math.random()*0.5).toFixed(2) + ')';
      g.fillRect(Math.random()*w, Math.random()*h, 3 + Math.random()*10, 1.2);
    }
  }, { wrap:true });

  // 빌딩 창문 3종
  function windowsTex(bg, frame, glassA, glassB, cols, rows, litRatio){
    return cvsTex(128, 256, (g,w,h) => {
      g.fillStyle = bg; g.fillRect(0,0,w,h);
      const cw = w/cols, ch = h/rows;
      for (let r=0;r<rows;r++) for (let c=0;c<cols;c++){
        const x = c*cw, y = r*ch;
        g.fillStyle = frame; g.fillRect(x+1, y+1, cw-2, ch-2);
        const lit = Math.random() < litRatio;
        const gg = g.createLinearGradient(x, y, x+cw, y+ch);
        if (lit){ gg.addColorStop(0,'#ffe9a8'); gg.addColorStop(1,'#d9b866'); }
        else { gg.addColorStop(0, glassA); gg.addColorStop(0.55, glassB); gg.addColorStop(1, glassA); }
        g.fillStyle = gg; g.fillRect(x+3, y+3, cw-6, ch-6);
      }
      const vg = g.createLinearGradient(0,0,0,h); vg.addColorStop(0,'rgba(255,255,255,0.10)'); vg.addColorStop(0.4,'rgba(0,0,0,0)'); vg.addColorStop(1,'rgba(0,0,0,0.22)');
      g.fillStyle = vg; g.fillRect(0,0,w,h);
    }, { wrap:true });
  }
  TEX.winA = windowsTex('#8b98a4', '#6f7c88', '#2d4660', '#5d83a8', 4, 9, 0.08);   // 사무실 블루글라스
  TEX.winB = windowsTex('#cec5b3', '#b1a791', '#35424e', '#5f7180', 6, 12, 0.10);  // 아파트 베이지
  TEX.winC = windowsTex('#7b848d', '#5c656d', '#22303d', '#4a6076', 3, 7, 0.14);   // 상가 회색
  TEX.winD = windowsTex('#b9c2c7', '#8f9aa1', '#24455e', '#6ea3c4', 5, 14, 0.06);  // 해운대 타워

  // 점자블록
  TEX.tactile = cvsTex(64, 64, (g,w,h) => {
    g.fillStyle = '#efc11a'; g.fillRect(0,0,w,h);
    g.fillStyle = '#c99b0a';
    for (let y=0;y<4;y++) for (let x=0;x<4;x++){ g.beginPath(); g.arc(8+x*16, 8+y*16, 4.2, 0, 6.283); g.fill(); }
  }, { wrap:true });

  // 하늘 그라디언트
  TEX.sky = cvsTex(16, 256, (g,w,h) => {
    const gr = g.createLinearGradient(0,0,0,h);
    gr.addColorStop(0.0, '#2f74bd'); gr.addColorStop(0.32, '#6fb1e2'); gr.addColorStop(0.58, '#b7dbf0'); gr.addColorStop(0.72, '#e8f4f6'); gr.addColorStop(1.0, '#dfeef0');
    g.fillStyle = gr; g.fillRect(0,0,w,h);
  });

  // 헤드라이트 / 접지 그림자 / 글로우
  TEX.glow = cvsTex(128, 128, (g,w,h) => {
    const gr = g.createRadialGradient(64,64,0,64,64,64);
    gr.addColorStop(0,'rgba(255,250,225,1)'); gr.addColorStop(0.25,'rgba(255,244,200,0.75)'); gr.addColorStop(0.6,'rgba(255,240,190,0.22)'); gr.addColorStop(1,'rgba(255,240,190,0)');
    g.fillStyle = gr; g.fillRect(0,0,w,h);
  });
  TEX.shadow = cvsTex(128, 128, (g,w,h) => {
    const gr = g.createRadialGradient(64,64,4,64,64,62);
    gr.addColorStop(0,'rgba(0,0,0,0.72)'); gr.addColorStop(0.55,'rgba(0,0,0,0.42)'); gr.addColorStop(1,'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0,0,w,h);
  });

  // 파란 작은 로고 (부산 2호선 엠블럼)
  TEX.logo = cvsTex(128, 128, (g,w,h) => {
    g.clearRect(0,0,w,h);
    g.fillStyle = '#1e63c7'; g.beginPath();
    const r=22; g.moveTo(r,6); g.arcTo(122,6,122,122,r); g.arcTo(122,122,6,122,r); g.arcTo(6,122,6,6,r); g.arcTo(6,6,122,6,r); g.closePath(); g.fill();
    g.strokeStyle = '#fff'; g.lineWidth = 9; g.lineCap = 'round';
    g.beginPath(); g.arc(64,70,32,Math.PI*1.05,Math.PI*1.95); g.stroke();
    g.beginPath(); g.moveTo(34,84); g.quadraticCurveTo(64,102,94,84); g.stroke();
    g.fillStyle = '#fff'; g.font = "900 46px Pretendard, 'Noto Sans CJK KR', sans-serif"; g.textAlign='center'; g.textBaseline='middle';
    g.fillText('2', 64, 62);
  });
}

/* 역명판 캔버스 텍스처 */
function makeSignTexture(ko, en, kind, color){
  const t = cvsTex(1024, 256, (g,w,h) => {
    const bg = color || (kind === 'country' ? '#17479c' : '#0f8f45');
    g.fillStyle = bg; g.fillRect(0,0,w,h);
    const gr = g.createLinearGradient(0,0,0,h); gr.addColorStop(0,'rgba(255,255,255,0.14)'); gr.addColorStop(0.45,'rgba(255,255,255,0)'); gr.addColorStop(1,'rgba(0,0,0,0.25)');
    g.fillStyle = gr; g.fillRect(0,0,w,h);
    g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 8; g.strokeRect(14,14,w-28,h-28);
    if (kind !== 'country'){
      g.fillStyle = '#ffffff'; g.beginPath(); g.arc(120, h/2, 66, 0, 6.283); g.fill();
      g.fillStyle = bg; g.font = "900 92px Pretendard, 'Noto Sans CJK KR', sans-serif"; g.textAlign='center'; g.textBaseline='middle';
      g.fillText('2', 120, h/2 + 4);
    } else {
      g.fillStyle = 'rgba(255,255,255,0.92)'; g.fillRect(90, 62, 130, 132);
      g.fillStyle = bg; g.font = "900 74px Pretendard, 'Noto Sans CJK KR', sans-serif"; g.textAlign='center'; g.textBaseline='middle';
      g.fillText('K', 155, 128);
    }
    g.fillStyle = '#ffffff'; g.textAlign = 'left'; g.textBaseline = 'middle';
    g.font = "900 122px Pretendard, 'Noto Sans CJK KR', sans-serif";
    g.fillText(ko, 222, 108);
    g.font = "700 54px Pretendard, 'Barlow Condensed', sans-serif";
    g.fillStyle = 'rgba(255,255,255,0.92)';
    g.fillText(en.toUpperCase(), 228, 204);
  });
  return t;
}
/* LED 행선지 캔버스 텍스처 */
function makeLedTexture(text, color){
  return cvsTex(512, 96, (g,w,h) => {
    g.fillStyle = '#0a0a0a'; g.fillRect(0,0,w,h);
    g.fillStyle = color || '#ffb32a';
    g.font = "900 62px Pretendard, 'Noto Sans CJK KR', sans-serif"; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, w/2, h/2 + 3);
    g.fillStyle = 'rgba(0,0,0,0.42)';
    for (let y=0;y<h;y+=4) g.fillRect(0,y,w,1.4);
    for (let x=0;x<w;x+=4) g.fillRect(x,0,1.2,h);
  });
}
/* 출입문 문짝 텍스처 (스테인리스 코러게이션 + 창/고무패킹 + 손잡이 + 띠) */
const _doorTexCache = {};
function makeDoorLeafTexture(bodyColor, stripe1, stripe2, glassColor){
  const key = [bodyColor, stripe1, stripe2, glassColor].join('_');
  if (_doorTexCache[key]) return _doorTexCache[key];
  const t = cvsTex(128, 256, (g,w,h) => {
    const gr = g.createLinearGradient(0,0,w,0); gr.addColorStop(0,'rgba(0,0,0,0.25)'); gr.addColorStop(0.18,'rgba(255,255,255,0.35)'); gr.addColorStop(0.5,'rgba(255,255,255,0.05)'); gr.addColorStop(0.82,'rgba(255,255,255,0.22)'); gr.addColorStop(1,'rgba(0,0,0,0.28)');
    g.fillStyle = bodyColor; g.fillRect(0,0,w,h);
    g.fillStyle = gr; g.fillRect(0,0,w,h);
    // 가로 코러게이션(주름) 질감
    for (let y = 148; y < 236; y += 9){ g.fillStyle = 'rgba(0,0,0,0.10)'; g.fillRect(0, y, w, 3); g.fillStyle = 'rgba(255,255,255,0.16)'; g.fillRect(0, y + 3, w, 2); }
    // 도어 창 (고무 몰딩 프레임 + 유리)
    g.fillStyle = '#14181c'; g.fillRect(12, 30, w - 24, 116);
    g.fillStyle = glassColor || '#16232e'; g.fillRect(17, 35, w - 34, 106);
    const wg = g.createLinearGradient(17,35,w-17,141); wg.addColorStop(0,'rgba(170,210,240,0.55)'); wg.addColorStop(0.45,'rgba(60,95,125,0.3)'); wg.addColorStop(1,'rgba(10,20,30,0.15)');
    g.fillStyle = wg; g.fillRect(17, 35, w - 34, 106);
    // 유리 반사 하이라이트
    g.fillStyle = 'rgba(255,255,255,0.20)';
    g.beginPath(); g.moveTo(24, 134); g.lineTo(58, 40); g.lineTo(74, 40); g.lineTo(40, 134); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.10)';
    g.beginPath(); g.moveTo(46, 134); g.lineTo(80, 40); g.lineTo(88, 40); g.lineTo(54, 134); g.closePath(); g.fill();
    // 좌우 고무 패킹(문 중앙·도어 프레임 밀착면)
    g.fillStyle = '#15191c'; g.fillRect(0, 0, 5, h); g.fillRect(w - 5, 0, 5, h);
    // 손잡이 (세로 그립 바)
    g.fillStyle = '#262c31'; g.fillRect(96, 136, 18, 56);
    g.fillStyle = '#c9d0d5'; g.fillRect(99, 139, 12, 50);
    g.fillStyle = '#6f777d'; g.fillRect(99, 160, 12, 7);
    // 리버리 띠 — 차체 띠 높이(y 1.75~1.93 / 1.55~1.69)와 맞춘다
    g.fillStyle = stripe2; g.fillRect(0, 146, w, 23);
    g.fillStyle = stripe1; g.fillRect(0, 177, w, 18);
    // 하단 킥 플레이트
    g.fillStyle = '#20262b'; g.fillRect(0, 236, w, 20);
    g.strokeStyle = 'rgba(30,36,40,0.55)'; g.lineWidth = 2; g.strokeRect(1,1,w-2,h-2);
  });
  _doorTexCache[key] = t;
  return t;
}

/* HVAC 에어컨 유닛 상면 텍스처 (루버 슬랫 + 팬 그릴 2기) */
let _hvacTex = null;
function hvacTexture(){
  if (_hvacTex) return _hvacTex;
  _hvacTex = cvsTex(256, 512, (g,w,h) => {
    g.fillStyle = '#8b9297'; g.fillRect(0,0,w,h);
    const gr = g.createLinearGradient(0,0,w,0); gr.addColorStop(0,'rgba(0,0,0,0.18)'); gr.addColorStop(0.5,'rgba(255,255,255,0.10)'); gr.addColorStop(1,'rgba(0,0,0,0.2)');
    g.fillStyle = gr; g.fillRect(0,0,w,h);
    // 루버 슬랫(가로)
    for (let y = 10; y < h - 8; y += 13){
      g.fillStyle = '#4d5459'; g.fillRect(8, y, w - 16, 7);
      g.fillStyle = '#b3babe'; g.fillRect(8, y + 7, w - 16, 2);
    }
    // 팬 그릴 2기
    for (const cy of [128, 384]){
      g.fillStyle = '#2c3236'; g.beginPath(); g.arc(128, cy, 86, 0, 6.283); g.fill();
      g.strokeStyle = '#8b9297'; g.lineWidth = 6;
      for (const r of [24, 44, 64, 82]){ g.beginPath(); g.arc(128, cy, r, 0, 6.283); g.stroke(); }
      g.lineWidth = 5;
      for (let k = 0; k < 8; k++){ const a = k * Math.PI / 4; g.beginPath(); g.moveTo(128 + Math.cos(a) * 16, cy + Math.sin(a) * 16); g.lineTo(128 + Math.cos(a) * 82, cy + Math.sin(a) * 82); g.stroke(); }
      g.fillStyle = '#5c6368'; g.beginPath(); g.arc(128, cy, 16, 0, 6.283); g.fill();
      g.fillStyle = '#1e2225'; g.beginPath(); g.arc(128, cy, 6, 0, 6.283); g.fill();
    }
    // 테두리 프레임
    g.strokeStyle = '#3a4045'; g.lineWidth = 10; g.strokeRect(5, 5, w - 10, h - 10);
  });
  return _hvacTex;
}

/* 차량 차호판 텍스처 (예: 2917) */
const _numTexCache = {};
function trainNumberTexture(num){
  const key = String(num);
  if (_numTexCache[key]) return _numTexCache[key];
  _numTexCache[key] = cvsTex(256, 96, (g,w,h) => {
    g.fillStyle = '#eef1f3'; g.fillRect(0,0,w,h);
    g.fillStyle = '#1c5fae'; g.fillRect(0,0,26,h);
    g.fillStyle = '#1f9a4a'; g.fillRect(26,0,8,h);
    g.strokeStyle = '#1a2025'; g.lineWidth = 6; g.strokeRect(3,3,w-6,h-6);
    g.fillStyle = '#12171b'; g.font = "800 58px 'Barlow Condensed', Pretendard, sans-serif";
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(num), w/2 + 16, h/2 + 4);
  });
  return _numTexCache[key];
}

/* ---------------- shared PBR materials ---------------- */
const BUCKET_MATS = {};
function buildSharedMaterials(){
  BUCKET_MATS.matte = new THREE.MeshStandardMaterial({ vertexColors:true, roughness:0.88, metalness:0.02 });
  BUCKET_MATS.metal = new THREE.MeshStandardMaterial({ vertexColors:true, roughness:0.34, metalness:0.66 });
  BUCKET_MATS.gloss = new THREE.MeshStandardMaterial({ vertexColors:true, roughness:0.16, metalness:0.32 });
  BUCKET_MATS.emit  = new THREE.MeshBasicMaterial({ vertexColors:true });
  BUCKET_MATS.emitSoft = new THREE.MeshBasicMaterial({ vertexColors:true, transparent:true, opacity:0.5, depthWrite:false, blending:THREE.AdditiveBlending });

  // 공용 텍스처 재질 (월드 빌더에서 지오메트리마다 개별 메시로 사용)
  // ※ SwiftShader(소프트웨어 WebGL)에서 MeshStandardMaterial+map 조합이 검게 나오는 문제가 있어
  //    텍스처 재질은 Lambert/Phong(모두 정상 동작)으로, 금속·본체는 PBR Standard(버트컬러)로 유지한다.
  const lam = (map, extra) => new THREE.MeshLambertMaterial(Object.assign({ map, color:0xffffff }, extra || {}));
  const pho = (map, shin, spec, extra) => new THREE.MeshPhongMaterial(Object.assign({ map, color:0xffffff, shininess: shin, specular: spec }, extra || {}));
  TEX.mat = {
    wall:       lam(TEX.wall),
    ballast:    lam(TEX.ballast),
    tile:       lam(TEX.tile),
    plat:       lam(TEX.plat),
    grass:      lam(TEX.grass),
    road:       lam(TEX.road),
    water:      pho(TEX.water, 90, 0x9fd8ff, { color:0xd6ecfa }),
    tactile:    lam(TEX.tactile),
    winA:       pho(TEX.winA, 55, 0x557799),
    winB:       lam(TEX.winB),
    winC:       pho(TEX.winC, 45, 0x445566),
    winD:       pho(TEX.winD, 70, 0x88bbdd)
  };
  TEX.glowMat = new THREE.MeshBasicMaterial({ map: TEX.glow, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, color:0xffffff });
  TEX.shadowMat = new THREE.MeshBasicMaterial({ map: TEX.shadow, transparent:true, depthWrite:false, color:0x000000, opacity:0.55 });
  TEX.skyMat = new THREE.MeshBasicMaterial({ map: TEX.sky, side: THREE.BackSide, fog:false, depthWrite:false });
  TEX.logoMat = new THREE.MeshBasicMaterial({ map: TEX.logo, transparent:true });
}

/* ---------------- Merger: 메시 병합(드로우콜 절감) ---------------- */
const _mv = new THREE.Vector3(), _mq = new THREE.Quaternion(), _me = new THREE.Euler(), _ms = new THREE.Vector3(), _mm = new THREE.Matrix4();
const _upZ = new THREE.Vector3(0,0,1);
class Merger {
  constructor(){ this.b = {}; }
  add(geo, bucket, color, mat4){
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (mat4) g.applyMatrix4(mat4);
    const n = g.attributes.position.count;
    if (color !== null && color !== undefined){
      const c = new THREE.Color(color); const arr = new Float32Array(n*3);
      const r = c.r, gg = c.g, b = c.b;
      for (let i=0;i<n;i++){ arr[i*3]=r; arr[i*3+1]=gg; arr[i*3+2]=b; }
      g.setAttribute('color', new THREE.BufferAttribute(arr,3));
    }
    (this.b[bucket] = this.b[bucket] || []).push(g);
    return this;
  }
  box(bucket, color, w,h,d, x,y,z, rx,ry,rz){
    _me.set(rx||0, ry||0, rz||0); _mq.setFromEuler(_me); _mv.set(x||0,y||0,z||0); _ms.set(w,h,d); _mm.compose(_mv,_mq,_ms);
    return this.add(G_BOX, bucket, color, _mm);
  }
  cyl(bucket, color, rt, rb, h, seg, x,y,z, rx,ry,rz){
    const geo = (seg === 10) ? G_CYL : new THREE.CylinderGeometry(1,1,1,seg);
    _me.set(rx||0, ry||0, rz||0); _mq.setFromEuler(_me); _mv.set(x||0,y||0,z||0); _ms.set(rt,h,rt);
    if (rb !== undefined && rb !== null && rb !== rt){ /* approximate taper via scale not needed */ }
    _mm.compose(_mv,_mq,_ms);
    return this.add(geo, bucket, color, _mm);
  }
  sph(bucket, color, r, x,y,z, sx,sy,sz){
    _me.set(0,0,0); _mq.identity(); _mv.set(x||0,y||0,z||0); _ms.set(r*(sx===undefined?1:sx), r*(sy===undefined?1:sy), r*(sz===undefined?1:sz)); _mm.compose(_mv,_mq,_ms);
    return this.add(G_SPH, bucket, color, _mm);
  }
  /* YZ 평면 내 두 점을 잇는 부재 (x 고정) */
  member(bucket, color, x, y1, z1, y2, z2, thick, thick2){
    const dy = y2 - y1, dz = z2 - z1, len = Math.hypot(dy, dz) || 0.001;
    _me.set(Math.atan2(-dy, dz), 0, 0); _mq.setFromEuler(_me); _mv.set(x, (y1+y2)/2, (z1+z2)/2); _ms.set(thick, thick2||thick, len); _mm.compose(_mv,_mq,_ms);
    return this.add(G_BOX, bucket, color, _mm);
  }
  /* 임의 두 점을 잇는 부재 */
  strut(bucket, color, x1,y1,z1, x2,y2,z2, w, h){
    const p1 = new THREE.Vector3(x1,y1,z1), p2 = new THREE.Vector3(x2,y2,z2);
    const len = p1.distanceTo(p2); const dir = p2.clone().sub(p1).normalize();
    _mq.setFromUnitVectors(_upZ, dir); _mv.copy(p1).add(p2).multiplyScalar(0.5); _ms.set(w||0.1, h||w||0.1, len); _mm.compose(_mv,_mq,_ms);
    return this.add(G_BOX, bucket, color, _mm);
  }
  build(parent, mats){
    const grp = new THREE.Group();
    for (const k in this.b){
      const arr = this.b[k]; let total = 0;
      for (let i=0;i<arr.length;i++) total += arr[i].attributes.position.count;
      const pos = new Float32Array(total*3), nor = new Float32Array(total*3), uv = new Float32Array(total*2), col = new Float32Array(total*3);
      let o = 0;
      for (let i=0;i<arr.length;i++){
        const g = arr[i], n = g.attributes.position.count;
        pos.set(g.attributes.position.array, o*3);
        if (g.attributes.normal) nor.set(g.attributes.normal.array, o*3);
        if (g.attributes.uv) uv.set(g.attributes.uv.array, o*2);
        if (g.attributes.color) col.set(g.attributes.color.array, o*3); else col.fill(1, o*3, (o+n)*3);
        o += n; g.dispose();
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos,3));
      geo.setAttribute('normal', new THREE.BufferAttribute(nor,3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uv,2));
      geo.setAttribute('color', new THREE.BufferAttribute(col,3));
      geo.computeBoundingSphere();
      const mat = (mats && mats[k]) || BUCKET_MATS[k] || BUCKET_MATS.matte;
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = true;
      mesh.userData.disposable = true;
      if (renderer && renderer.shadowMap.enabled && (k === 'matte' || k === 'metal' || k === 'gloss')){ mesh.castShadow = true; mesh.receiveShadow = true; }
      grp.add(mesh);
    }
    if (parent) parent.add(grp);
    return grp;
  }
}

/* 아치형 터널/돌출 단면 리본 지오메트리 (안쪽 면이 앞면 → 밖에서 보면 컷어웨이) */
function ribbonGeometry(pts, z0, z1, uScale, vScale){
  uScale = uScale || 6; vScale = vScale || 6;
  const pos = [], uv = [];
  let arc = 0;
  for (let i=0;i<pts.length-1;i++){
    const A = pts[i], B = pts[i+1];
    const segLen = Math.hypot(B[0]-A[0], B[1]-A[1]);
    const u0 = arc / vScale, u1 = (arc + segLen) / vScale; arc += segLen;
    const aU = z0 / uScale, bU = z1 / uScale;
    // winding: (v0,v2,v1) & (v0,v3,v2) → normal (-dy, dx) which faces interior for right→top→left traversal
    pos.push(A[0],A[1],z0,  B[0],B[1],z1,  B[0],B[1],z0);
    uv.push(aU,u0,  bU,u1,  bU,u0);
    pos.push(A[0],A[1],z0,  A[0],A[1],z1,  B[0],B[1],z1);
    uv.push(aU,u0,  aU,u1,  bU,u1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv,2));
  geo.computeVertexNormals();
  return geo;
}

/* ---------------- WebGL 초기화 실패 안내 ---------------- */
function _glProbe(){
  const out = { webgl2:false, webgl1:false };
  try {
    const c = document.createElement('canvas');
    const g2 = c.getContext('webgl2');
    if (g2){ out.webgl2 = true; const l = g2.getExtension('WEBGL_lose_context'); if (l) l.loseContext(); }
  } catch(e){}
  try {
    const c = document.createElement('canvas');
    const g1 = c.getContext('webgl') || c.getContext('experimental-webgl');
    if (g1){ out.webgl1 = true; const l = g1.getExtension('WEBGL_lose_context'); if (l) l.loseContext(); }
  } catch(e){}
  return out;
}
function showGlFail(reason, details){
  try {
    const f = $('glFail');
    if (!f) return;
    f.classList.remove('hide');
    f.textContent = '';
    const wrap = document.createElement('div');
    wrap.style.cssText = 'max-width:360px;width:100%;text-align:left';
    const title = document.createElement('div');
    title.style.cssText = 'font-family:"Do Hyeon",sans-serif;font-size:24px;color:#ffe27a;text-align:center;margin-bottom:6px;letter-spacing:.5px';
    title.textContent = '3D 화면을 켜지 못했어요';
    wrap.appendChild(title);
    const sub = document.createElement('div');
    sub.style.cssText = 'font-size:13px;color:#cfe6d6;text-align:center;line-height:1.55;margin-bottom:10px';
    sub.textContent = reason || '이 기기의 WebGL 초기화 과정에서 오류가 났어요. Pickle 앱 버전이 오래돼서 생기는 문제가 아닙니다.';
    wrap.appendChild(sub);
    if (details && details.length){
      const box = document.createElement('div');
      box.style.cssText = 'background:rgba(255,255,255,.06);border:1px solid rgba(120,235,150,.28);border-radius:10px;padding:9px 11px;font-family:"JetBrains Mono",monospace;font-size:10.5px;line-height:1.55;color:#d7eadc;word-break:break-word;white-space:pre-wrap;text-align:left';
      box.textContent = details.join('\n');
      wrap.appendChild(box);
    }
    const tip = document.createElement('div');
    tip.style.cssText = 'font-size:11.5px;color:#9fc6ac;text-align:center;margin-top:10px;line-height:1.5';
    tip.textContent = '앱을 완전히 닫았다 다시 열거나, 기기 브라우저 설정에서 하드웨어 가속(WebGL)이 켜져 있는지 확인해 보세요.';
    wrap.appendChild(tip);
    f.appendChild(wrap);
  } catch(_){}
}

/* ---------------- renderer & scene bootstrap ---------------- */
function initGfx(){
  canvasEl = $('cv');

  // 0) three.js 자체가 없을 때 (스크립트 로드 실패 · 차단)
  if (typeof THREE === 'undefined'){
    window.__glFail = 'THREE is undefined';
    window.__glFailInfo = ['typeof THREE: undefined'];
    showGlFail('3D 엔진(three.js)을 불러오지 못했어요. Pickle 앱이 오래된 것이 아니라 엔진 스크립트 로드가 실패한 상태예요. 페이지를 다시 열어 주세요.', ['typeof THREE: undefined', 'vendor/three.min.js 로드 실패 또는 차단']);
    return false;
  }

  // 1) WebGLRenderer 단계적 폴백 (기기·WebView 차이를 최대한 흡수)
  const glTries = [];
  const attempt = (label, fn) => {
    try {
      const r = fn();
      if (!r) throw new Error('렌더러가 생성되지 않음(null)');
      window.__GL_INIT_MODE = label;
      return r;
    } catch(e){
      glTries.push(label + ' → ' + ((e && e.message) ? e.message : String(e)));
      return null;
    }
  };
  renderer = null;
  renderer = attempt('1차 antialias+high-performance', () => new THREE.WebGLRenderer({ canvas: canvasEl, antialias: true, alpha: false, powerPreference: 'high-performance' }));
  if (!renderer) renderer = attempt('2차 antialias 끔', () => new THREE.WebGLRenderer({ canvas: canvasEl, antialias: false, alpha: false, preserveDrawingBuffer: false }));
  if (!renderer) renderer = attempt('3차 성능제약 허용', () => new THREE.WebGLRenderer({ canvas: canvasEl, antialias: false, failIfMajorPerformanceCaveat: false }));
  if (!renderer) renderer = attempt('4차 컨텍스트 직접 전달', () => {
    const ctx = canvasEl.getContext('webgl2', { antialias: false }) || canvasEl.getContext('webgl', { antialias: false }) || canvasEl.getContext('experimental-webgl');
    if (!ctx) throw new Error('canvas.getContext: webgl2 / webgl / experimental-webgl 모두 null');
    return new THREE.WebGLRenderer({ canvas: canvasEl, context: ctx });
  });
  if (!renderer){
    const probe = _glProbe();
    const info = [
      'three.js: ' + (THREE.REVISION ? ('r' + THREE.REVISION) : '로드됨'),
      'WebGL2 지원: ' + (probe.webgl2 ? '예' : '아니오'),
      'WebGL1 지원: ' + (probe.webgl1 ? '예' : '아니오'),
      glTries[0] || '1차 시도 없음',
      glTries[1] || '2차 시도 없음',
      glTries[2] || '3차 시도 없음',
      glTries[3] || '4차 시도 없음'
    ];
    window.__glFail = glTries.join(' | ');
    window.__glFailInfo = info;
    showGlFail('WebGL 초기화 오류입니다. Pickle 앱이 오래된 것이 아니라 이 기기·WebView에서 WebGL을 만들지 못했어요.', info);
    return false;
  }
  try {
    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const rname = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : '';
    IS_SOFTWARE = /SwiftShader|llvmpipe|Software|swiftshader/i.test(String(rname));
    window.__GL_RENDERER = String(rname);
  } catch(e){ IS_SOFTWARE = false; }

  // 2) 렌더러 옵션은 각각 try/catch — 구형 WebGL1/WebView에서 속성 하나가 예외를 내도 게임은 켜진다
  try { renderer.setPixelRatio(effectivePR()); } catch(e){ window.__prErr = String(e); }
  try { renderer.outputColorSpace = THREE.SRGBColorSpace; } catch(e){ window.__colorSpaceErr = String(e); }
  try { renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12; } catch(e){ window.__toneMappingErr = String(e); }

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0xcfe6f2);
  scene.fog = new THREE.FogExp2(0xcfe6f2, 0.0016);

  camera = new THREE.PerspectiveCamera(70, 1, 0.08, 950);

  buildTextures();
  buildSharedMaterials();

  // 환경 반사 (금속 재질 반사를 위한 PMREM / 실패 시 무시)
  try {
    if (typeof THREE.PMREMGenerator === 'function'){
      const envScene = new THREE.Scene();
      envScene.background = new THREE.Color(0x2a3d4a);
      const skyE = new THREE.Mesh(new THREE.SphereGeometry(50, 16, 10), new THREE.MeshBasicMaterial({ color:0x9fd0f0, side:THREE.BackSide }));
      envScene.add(skyE);
      const gndE = new THREE.Mesh(new THREE.PlaneGeometry(200,200), new THREE.MeshBasicMaterial({ color:0x30363a }));
      gndE.rotation.x = -Math.PI/2; gndE.position.y = -4; envScene.add(gndE);
      for (let i=0;i<4;i++){ const b = new THREE.Mesh(G_BOX, new THREE.MeshBasicMaterial({ color:0xffffff })); b.scale.set(10, 0.4, 2); b.position.set(i*12-18, 18, -8); envScene.add(b); }
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envRT = pmrem.fromScene(envScene, 0.02);
      scene.environment = envRT.texture;
      pmrem.dispose();
    }
  } catch(e){ window.__pmremErr = String(e); }

  // 조명
  LIGHTS.hemi = new THREE.HemisphereLight(0xffffff, 0x5a6a74, 1.35);
  scene.add(LIGHTS.hemi);
  LIGHTS.sun = new THREE.DirectionalLight(0xfff2dc, 2.7);
  LIGHTS.sun.position.set(70, 110, 30);
  scene.add(LIGHTS.sun); scene.add(LIGHTS.sun.target);
  if (!IS_SOFTWARE){
    try {
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      LIGHTS.sun.castShadow = true;
      LIGHTS.sun.shadow.mapSize.set(1024,1024);
      const sc = LIGHTS.sun.shadow.camera;
      sc.left = -42; sc.right = 42; sc.top = 60; sc.bottom = -60; sc.near = 20; sc.far = 300;
      LIGHTS.sun.shadow.bias = -0.0008;
    } catch(e){
      window.__shadowErr = String(e);
      try { renderer.shadowMap.enabled = false; } catch(_e){}
      try { LIGHTS.sun.castShadow = false; } catch(_e){}
    }
  }
  // 터널/승강장용 포인트 라이트 풀
  for (let i=0;i<3;i++){
    const p = new THREE.PointLight(0xffefc8, 0, 30, 1.7);
    p.position.set(0, 5.4, 0); scene.add(p); LIGHTS.points.push(p);
  }
  // 하늘 돔 (카메라를 따라다님)
  const sky = new THREE.Mesh(new THREE.SphereGeometry(720, 24, 12), TEX.skyMat);
  sky.name = 'skydome'; sky.renderOrder = -10; sky.frustumCulled = false;
  scene.add(sky);

  resize3D();

  // WebGL 컨텍스트 손실(저사양·소프트웨어 렌더러) 시 텍스처 재업로드 보강
  canvasEl.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    window.__ctxLost = (window.__ctxLost || 0) + 1;
    window.__ctxLostAt = Date.now();
  });
  canvasEl.addEventListener('webglcontextrestored', () => {
    window.__ctxRestored = (window.__ctxRestored || 0) + 1;
    try {
      const reup = (root) => { if (!root) return; root.traverse(o => {
        if (!o.material) return;
        const ms = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of ms){ if (m.map){ m.map.needsUpdate = true; } m.needsUpdate = true; }
      }); };
      reup(scene); reup(showScene);
      // 캐시된 반복 재질 맵도 재업로드
      for (const k in _repMatCache){ const m = _repMatCache[k]; if (m && m.map){ m.map.needsUpdate = true; m.needsUpdate = true; } }
      for (const k in TEX){ if (TEX[k] && TEX[k].isTexture) TEX[k].needsUpdate = true; }
      for (const k in TEX.mat){ if (TEX.mat[k] && TEX.mat[k].map) TEX.mat[k].map.needsUpdate = true; }
    } catch(e){ window.__ctxRestoreErr = String(e); }
  });
  return true;
}

function effectivePR(){
  if (window.__PR_OVERRIDE) return window.__PR_OVERRIDE;
  const dpr = window.devicePixelRatio || 1;
  return Math.min(dpr, IS_SOFTWARE ? 1 : 2);
}
function resize3D(){
  if (!renderer) return;
  try {
    const stage = $('stage'); const r = stage.getBoundingClientRect();
    const w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
    renderer.setPixelRatio(effectivePR());
    renderer.setSize(w, h, false);
    if (camera){ camera.aspect = w / h; camera.updateProjectionMatrix(); }
    if (showCamera){ showCamera.aspect = w / h; showCamera.updateProjectionMatrix(); }
  } catch(e){ window.__resizeErr = String(e); }
}
