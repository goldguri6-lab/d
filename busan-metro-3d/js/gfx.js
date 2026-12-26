/* ============================================================
   GFX — Three.js 부트스트랩 · 조명 · 절차적 CanvasTexture · 재질 · 병합 빌더 (v3.0)
   (사진 에셋 없음: 모든 재질은 PBR + 절차적 캔버스 텍스처)
   ============================================================ */
'use strict';

const G_BOX = new THREE.BoxGeometry(1,1,1);
const G_CYL = new THREE.CylinderGeometry(1,1,1,10);
const G_SPH = new THREE.SphereGeometry(1,12,8);
const G_PLANE = new THREE.PlaneGeometry(1,1);
const G_CONE = new THREE.ConeGeometry(1,1,8);
const G_SPH_LOW = new THREE.SphereGeometry(1, 7, 5);
const G_CONE_LOW = new THREE.ConeGeometry(1,1,7);

let renderer = null, scene = null, showScene = null, showCamera = null, camera = null;
let IS_SOFTWARE = false;
let canvasEl = null;

/* dynamic lights owned by gfx */
const LIGHTS = { hemi:null, sun:null, points:[] };

/* deterministic pseudo random */
function _rng(seed){ let s = (seed || 12345) % 2147483647; if (s <= 0) s += 2147483646; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }

/* ---------------- texture helper ---------------- */
function cvsTex(w, h, draw, opts){
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = (opts && opts.linear) ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  t.anisotropy = (opts && opts.aniso) || 4;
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
  /* ---- 터널 콘크리트 (아치 세그먼트 이음매 + 볼트 + 누수 얼룩) ---- */
  TEX.wall = cvsTex(512, 512, (g,w,h) => {
    g.fillStyle = '#7d8a92'; g.fillRect(0,0,w,h);
    const gr = g.createLinearGradient(0,0,0,h); gr.addColorStop(0,'rgba(255,255,255,0.10)'); gr.addColorStop(0.45,'rgba(0,0,0,0.04)'); gr.addColorStop(1,'rgba(0,0,0,0.26)');
    g.fillStyle = gr; g.fillRect(0,0,w,h);
    const r = _rng(771);
    for (let i=0;i<2800;i++){ g.globalAlpha = 0.06 + r()*0.20; g.fillStyle = ['#55626a','#93a1a9','#64727a','#a4b0b7','#4a565d'][(r()*5)|0]; const s = 1 + r()*3; g.fillRect(r()*w, r()*h, s, s); }
    g.globalAlpha = 1;
    // 가로(아치) 세그먼트 이음매 128px 간격 + 볼트
    for (let y=0; y<h; y+=128){
      g.fillStyle='rgba(16,22,26,0.70)'; g.fillRect(0,y,w,3);
      g.fillStyle='rgba(255,255,255,0.14)'; g.fillRect(0,y+3,w,1.6);
      for (let x=16; x<w; x+=32){
        g.fillStyle='rgba(18,24,28,0.72)'; g.beginPath(); g.arc(x, y+13, 3.6, 0, 6.283); g.fill();
        g.fillStyle='rgba(205,216,222,0.5)'; g.beginPath(); g.arc(x-1, y+12, 1.5, 0, 6.283); g.fill();
      }
      g.fillStyle='rgba(16,22,26,0.42)'; g.fillRect(0,y-16,w,2);
    }
    // 세로 조인트
    for (let x=0; x<w; x+=256){ g.fillStyle='rgba(14,20,24,0.58)'; g.fillRect(x,0,3,h); g.fillStyle='rgba(255,255,255,0.10)'; g.fillRect(x+3,0,1.6,h); }
    // 누수 얼룩
    const r2 = _rng(99);
    for (let i=0;i<24;i++){ const x=r2()*w, y=r2()*h*0.55, len=30+r2()*130; const lg=g.createLinearGradient(0,y,0,y+len); lg.addColorStop(0,'rgba(22,32,30,0.46)'); lg.addColorStop(1,'rgba(22,32,30,0)'); g.fillStyle=lg; g.fillRect(x, y, 2+r2()*7, len); }
    const bg = g.createLinearGradient(0,h*0.76,0,h); bg.addColorStop(0,'rgba(12,16,18,0)'); bg.addColorStop(1,'rgba(12,16,18,0.5)'); g.fillStyle=bg; g.fillRect(0,0,w,h);
  }, { wrap:true });
  TEX.wallBump = cvsTex(256, 256, (g,w,h) => {
    g.fillStyle = '#808080'; g.fillRect(0,0,w,h);
    const r = _rng(313);
    for (let i=0;i<2200;i++){ const v = 108 + (r()*44)|0; g.fillStyle = 'rgb('+v+','+v+','+v+')'; g.fillRect(r()*w, r()*h, 1+r()*2, 1+r()*2); }
    for (let y=0;y<h;y+=64){ g.fillStyle='#303030'; g.fillRect(0,y,w,3); g.fillStyle='#b0b0b0'; g.fillRect(0,y+3,w,1); for (let x=8;x<w;x+=16){ g.fillStyle='#e0e0e0'; g.beginPath(); g.arc(x,y+7,1.8,0,6.283); g.fill(); } }
    for (let x=0;x<w;x+=128){ g.fillStyle='#383838'; g.fillRect(x,0,2,h); }
  }, { wrap:true, linear:true });

  /* ---- 자갈 도상 (고해상도 + 범프) ---- */
  TEX.ballast = cvsTex(512, 512, (g,w,h) => {
    g.fillStyle = '#4b463f'; g.fillRect(0,0,w,h);
    const r = _rng(1201);
    const cols = ['#6b645a','#3a352f','#857c6f','#57504a','#2c2823','#94897c','#7a7368','#48423c'];
    for (let i=0;i<11000;i++){
      const x=r()*w, y=r()*h, rad=1.2+r()*3.6, c=cols[(r()*cols.length)|0];
      g.fillStyle=c; g.globalAlpha=0.55+r()*0.45;
      g.beginPath(); g.ellipse(x,y,rad,rad*(0.6+r()*0.6),r()*3.14,0,6.283); g.fill();
      g.globalAlpha=0.35; g.fillStyle='rgba(255,255,255,0.5)'; g.beginPath(); g.ellipse(x-rad*0.25,y-rad*0.3,rad*0.42,rad*0.32,0,0,6.283); g.fill();
    }
    g.globalAlpha=1;
  }, { wrap:true });
  TEX.ballastBump = cvsTex(256, 256, (g,w,h) => {
    const r = _rng(1202); g.fillStyle='#505050'; g.fillRect(0,0,w,h);
    for (let i=0;i<2600;i++){ const v=70+(r()*170)|0; g.fillStyle='rgb('+v+','+v+','+v+')'; g.beginPath(); g.ellipse(r()*w, r()*h, 1.4+r()*3, 1.1+r()*2.4, r()*3.14, 0, 6.283); g.fill(); }
  }, { wrap:true, linear:true });

  /* ---- 승강장 타일 벽 (고해상도 + 범프) ---- */
  TEX.tile = cvsTex(512, 512, (g,w,h) => {
    g.fillStyle = '#e3e9e4'; g.fillRect(0,0,w,h);
    const cols = ['#eef3ee','#d9e1db','#e6ede7','#d1dbd5','#edf2ee'];
    for (let y=0;y<16;y++) for (let x=0;x<8;x++){
      g.fillStyle = cols[(x*3+y*5+((x*y)%3))%cols.length];
      g.fillRect(x*64+1.5, y*32+1.5, 61, 29);
      const lg = g.createLinearGradient(x*64, y*32, x*64+64, y*32+32);
      lg.addColorStop(0,'rgba(255,255,255,0.35)'); lg.addColorStop(0.5,'rgba(255,255,255,0)'); lg.addColorStop(1,'rgba(90,110,100,0.12)');
      g.fillStyle = lg; g.fillRect(x*64+1.5, y*32+1.5, 61, 29);
    }
    g.strokeStyle = 'rgba(112,128,120,0.6)'; g.lineWidth = 1.6;
    for (let i=0;i<=8;i++){ g.beginPath(); g.moveTo(i*64,0); g.lineTo(i*64,h); g.stroke(); }
    for (let i=0;i<=16;i++){ g.beginPath(); g.moveTo(0,i*32); g.lineTo(w,i*32); g.stroke(); }
    const gr = g.createLinearGradient(0,0,0,h); gr.addColorStop(0,'rgba(0,0,0,0.18)'); gr.addColorStop(0.3,'rgba(0,0,0,0)'); gr.addColorStop(1,'rgba(0,0,0,0.22)');
    g.fillStyle = gr; g.fillRect(0,0,w,h);
  }, { wrap:true });
  TEX.tileBump = cvsTex(256, 256, (g,w,h) => {
    g.fillStyle = '#c8c8c8'; g.fillRect(0,0,w,h);
    g.strokeStyle = '#383838'; g.lineWidth = 2.5;
    for (let i=0;i<=4;i++){ g.beginPath(); g.moveTo(i*64,0); g.lineTo(i*64,h); g.stroke(); }
    for (let i=0;i<=8;i++){ g.beginPath(); g.moveTo(0,i*32); g.lineTo(w,i*32); g.stroke(); }
  }, { wrap:true, linear:true });

  /* ---- 승강장 콘크리트 바닥 ---- */
  TEX.plat = cvsTex(256, 256, (g,w,h) => {
    g.fillStyle = '#9ea6a8'; g.fillRect(0,0,w,h);
    const r = _rng(404);
    for (let i=0;i<1400;i++){ g.globalAlpha=0.2+r()*0.4; g.fillStyle=['#8a9294','#b2bab9','#7c8587','#aab2b2'][(r()*4)|0]; g.beginPath(); g.arc(r()*w,r()*h,0.8+r()*2,0,6.283); g.fill(); }
    g.globalAlpha = 1;
    g.strokeStyle = 'rgba(70,80,84,0.5)'; g.lineWidth = 2;
    for (let x=0;x<=w;x+=64){ g.beginPath(); g.moveTo(x,0); g.lineTo(x,h); g.stroke(); }
    for (let y=0;y<=h;y+=64){ g.beginPath(); g.moveTo(0,y); g.lineTo(w,y); g.stroke(); }
  }, { wrap:true });

  /* ---- 잔디 / 들판 (v3.3 실사 — 다층 올리브·세이지·황토 들판 그레인) ---- */
  TEX.grass = cvsTex(512, 512, (g,w,h) => {
    g.fillStyle = '#5b6a3f'; g.fillRect(0,0,w,h);
    const r = _rng(55);
    // 큰 얼룩 (마른 봐·흙·짙은 풀)
    for (let i=0;i<80;i++){
      const x=r()*w, y=r()*h, rad=16+r()*66;
      const gg=g.createRadialGradient(x,y,2,x,y,rad);
      const c=['#6d7c4b','#4d5c36','#7d7850','#55633b','#857a55','#435230','#6a7048'][(r()*7)|0];
      gg.addColorStop(0, c+'cc'); gg.addColorStop(1, c+'00');
      g.fillStyle=gg; g.beginPath(); g.arc(x,y,rad,0,6.283); g.fill();
    }
    // 잔디 결 그레인 (풀잎 결)
    for (let i=0;i<9000;i++){
      const x=r()*w, y=r()*h;
      g.strokeStyle=['#6f7f4c','#49582f','#7c8456','#3d4a2a','#8a8a5c','#55643d'][(r()*6)|0];
      g.globalAlpha=0.16+r()*0.34; g.lineWidth=1;
      g.beginPath(); g.moveTo(x,y); g.lineTo(x+(r()-0.5)*4, y-2-r()*5); g.stroke();
    }
    g.globalAlpha=1;
  }, { wrap:true });
  /* ---- 먼 산 사면 (숲 수관·바위 능선·이끼 그늘) ---- */
  TEX.hill = cvsTex(512, 512, (g,w,h) => {
    g.fillStyle = '#4f614c'; g.fillRect(0,0,w,h);
    const r = _rng(909);
    for (let i=0;i<2600;i++){
      const x=r()*w, y=r()*h, rad=2.2+r()*7;
      g.fillStyle=['#3c4d3c','#586b52','#43563f','#66765a','#354534','#4f6447'][(r()*6)|0];
      g.globalAlpha=0.35+r()*0.45;
      g.beginPath(); g.arc(x,y,rad,0,6.283); g.fill();
    }
    // 바위·흙 능선 줄기
    for (let i=0;i<40;i++){
      g.globalAlpha=0.20+r()*0.25; g.strokeStyle = r()<0.5 ? '#7b7d6c' : '#2c3a2e'; g.lineWidth=2+r()*5;
      const y=r()*h; g.beginPath(); g.moveTo(0,y);
      for (let x=0;x<=w;x+=28) g.lineTo(x, y + Math.sin(x*0.021 + i)*10 + (r()-0.5)*8);
      g.stroke();
    }
    // 위로 갈수록 밝은 햇빛/아래로 그늘
    const vg=g.createLinearGradient(0,0,0,h); vg.addColorStop(0,'rgba(220,232,220,0.22)'); vg.addColorStop(0.5,'rgba(0,0,0,0)'); vg.addColorStop(1,'rgba(10,20,12,0.35)');
    g.globalAlpha=1; g.fillStyle=vg; g.fillRect(0,0,w,h);
  }, { wrap:true });

  /* ---- 도로 (차선 4개) ---- */
  TEX.road = cvsTex(512, 512, (g,w,h) => {
    g.fillStyle = '#34383b'; g.fillRect(0,0,w,h);
    const r = _rng(808);
    for (let i=0;i<4200;i++){ g.globalAlpha=0.18+r()*0.35; g.fillStyle=['#2a2e31','#44494c','#3b4043','#50565a','#26292c'][(r()*5)|0]; g.beginPath(); g.arc(r()*w,r()*h,0.8+r()*2.6,0,6.283); g.fill(); }
    g.globalAlpha = 1;
    g.fillStyle = '#e8c22a'; g.fillRect(246,0,6,256); g.fillRect(246,256,6,256); g.fillRect(260,0,6,256); g.fillRect(260,256,6,256);
    g.fillStyle = '#e9eeee';
    for (const x of [124, 388]){ g.fillRect(x,16,6,220); g.fillRect(x,272,6,220); }
    g.fillStyle = 'rgba(235,240,240,0.85)'; g.fillRect(6,0,6,h); g.fillRect(500,0,6,h);
  }, { wrap:true });

  /* ---- 물 (반짝이는 강/바다, 파도 레이어) ---- */
  TEX.water = cvsTex(512, 512, (g,w,h) => {
    const gr = g.createLinearGradient(0,0,0,h); gr.addColorStop(0,'#2f7aa8'); gr.addColorStop(0.5,'#2a6f9e'); gr.addColorStop(1,'#23608c');
    g.fillStyle = gr; g.fillRect(0,0,w,h);
    const r = _rng(1717);
    // 깊이 물결
    for (let i=0;i<70;i++){
      const y = r()*h, amp = 3+r()*6;
      g.strokeStyle = 'rgba(18,58,92,'+(0.10+r()*0.22).toFixed(2)+')'; g.lineWidth = 2+r()*4;
      g.beginPath(); g.moveTo(0,y);
      for (let x=0; x<=w; x+=32) g.lineTo(x, y + Math.sin((x/w)*6.283*(1+(i%3)) + i) * amp);
      g.stroke();
    }
    // 밝은 물결 하이라이트
    for (let i=0;i<220;i++){
      g.strokeStyle = 'rgba(196,234,252,' + (0.10 + r()*0.4).toFixed(2) + ')';
      g.lineWidth = 1 + r()*2.2;
      const x = r()*w, y = r()*h, l = 12 + r()*54;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l*0.5, y - 2 - r()*4, x + l, y); g.stroke();
    }
    for (let i=0;i<240;i++){
      g.fillStyle = 'rgba(235,248,255,' + (0.2 + r()*0.55).toFixed(2) + ')';
      g.fillRect(r()*w, r()*h, 3 + r()*12, 1.4);
    }
  }, { wrap:true });

  /* ---- 빌딩 창문/커튼월 텍스처 ---- */
  function windowsTex(bg, frame, glassA, glassB, glassC, cols, rows, litRatio, opts2){
    opts2 = opts2 || {};
    return cvsTex(512, 512, (g,w,h) => {
      const r = _rng(opts2.seed || 31);
      g.fillStyle = bg; g.fillRect(0,0,w,h);
      const cw = w/cols, ch = h/rows;
      for (let rr=0; rr<rows; rr++) for (let c=0; c<cols; c++){
        const x = c*cw, y = rr*ch;
        if (!opts2.noFrame){ g.fillStyle = frame; g.fillRect(x+1, y+1, cw-2, ch-2); }
        const lit = r() < litRatio;
        const gg = g.createLinearGradient(x, y, x+cw, y+ch);
        if (lit){ gg.addColorStop(0,'#ffe9a8'); gg.addColorStop(1,'#d9b866'); }
        else {
          const k = r();
          gg.addColorStop(0, k < 0.5 ? glassA : glassB); gg.addColorStop(0.5, glassC || glassB); gg.addColorStop(1, glassA);
        }
        const pad = opts2.pad === undefined ? 3 : opts2.pad;
        g.fillStyle = gg; g.fillRect(x+pad, y+pad, cw-pad*2, ch-pad*2);
        // 유리 반사 빛줄기
        if (!lit && r() < 0.55){
          g.fillStyle = 'rgba(255,255,255,' + (0.05 + r()*0.12).toFixed(2) + ')';
          g.beginPath(); g.moveTo(x+pad, y+ch-pad); g.lineTo(x+cw*0.55, y+pad); g.lineTo(x+cw*0.78, y+pad); g.lineTo(x+pad+cw*0.22, y+ch-pad); g.closePath(); g.fill();
        }
      }
      if (opts2.vfin){
        g.fillStyle = opts2.vfin;
        for (let c=0;c<=cols;c++) g.fillRect(c*cw-1.5, 0, 3, h);
      }
      const vg = g.createLinearGradient(0,0,0,h); vg.addColorStop(0,'rgba(255,255,255,0.10)'); vg.addColorStop(0.4,'rgba(0,0,0,0)'); vg.addColorStop(1,'rgba(0,0,0,0.22)');
      g.fillStyle = vg; g.fillRect(0,0,w,h);
    }, { wrap:true });
  }
  TEX.winA = windowsTex('#8b98a4', '#6f7c88', '#2d4660', '#5d83a8', '#3f6a8f', 6, 12, 0.08, { seed: 11 });       // 사무실 블루글라스
  TEX.winB = windowsTex('#cec5b3', '#b1a791', '#35424e', '#5f7180', '#49596a', 8, 16, 0.10, { seed: 12 });       // 아파트 베이지
  TEX.winC = windowsTex('#7b848d', '#5c656d', '#22303d', '#4a6076', '#34495c', 4, 9, 0.14, { seed: 13 });         // 상가 회색
  TEX.winD = windowsTex('#6d8ea6', '#4d6a80', '#2a5a82', '#79b8de', '#3f7fae', 7, 18, 0.05, { seed: 14, pad: 2, vfin:'#3c5568' });   // 해운대 커튼월 타워
  TEX.winE = windowsTex('#6f97a8', '#4a7487', '#1f4f6e', '#5fa9c9', '#2d6f92', 5, 20, 0.06, { seed: 15, pad: 2, vfin:'#39606f' });   // LCT 그린블루 타워
  TEX.winF = windowsTex('#d7dde2', '#aeb9c1', '#3a566e', '#7fa6c2', '#4f7793', 6, 14, 0.05, { seed: 16, pad: 3 });                   // 화이트 오피스
  TEX.store = (() => {
    return cvsTex(512, 256, (g,w,h) => {
      const r = _rng(77);
      g.fillStyle = '#3d444a'; g.fillRect(0,0,w,h);
      g.fillStyle = '#2a3035'; g.fillRect(0,0,w,26);
      g.fillStyle = '#59636b'; g.fillRect(0,26,w,8);
      const signs = ['#e0524a','#f0b93c','#3fa5e0','#46bf7a','#ffffff','#c96be0'];
      const n = 4, sw = w/n;
      for (let i=0;i<n;i++){
        const x = i*sw;
        // 쇼윈도우
        const gg = g.createLinearGradient(x+8, 44, x+sw-8, 236);
        gg.addColorStop(0,'#ffe9b0'); gg.addColorStop(0.35,'#9cc4d8'); gg.addColorStop(1,'#2a4258');
        g.fillStyle = gg; g.fillRect(x+8, 44, sw-16, 188);
        g.fillStyle = 'rgba(255,255,255,0.15)'; g.beginPath(); g.moveTo(x+10,232); g.lineTo(x+sw*0.45,44); g.lineTo(x+sw*0.62,44); g.lineTo(x+sw*0.14,232); g.closePath(); g.fill();
        g.fillStyle = '#1c2226'; g.fillRect(x-2, 40, 6, 204); g.fillRect(x+sw-4, 40, 6, 204);
        // 간판
        const sc = signs[(r()*signs.length)|0];
        g.fillStyle = sc; g.fillRect(x+12, 4, sw-24, 22);
        g.fillStyle = '#10151a';
        for (let k=0;k<4;k++) g.fillRect(x+22+k*((sw-56)/4), 9, (sw-70)/4, 12);
      }
    }, { wrap:true });
  })();

  /* ---- 야경용 창문 텍스처 (v3.1 주/야간 모드: 어두운 외벽 + 대부분의 창이 밝게 켜짐) ---- */
  function windowsNight(cols, rows, opts2){
    opts2 = opts2 || {};
    return cvsTex(512, 512, (g,w,h) => {
      const r = _rng((opts2.seed || 31) + 777);
      g.fillStyle = opts2.bg || '#141c26'; g.fillRect(0,0,w,h);
      const cw = w/cols, ch = h/rows, pad = opts2.pad === undefined ? 3 : opts2.pad;
      for (let rr=0; rr<rows; rr++) for (let c=0; c<cols; c++){
        const x = c*cw, y = rr*ch;
        g.fillStyle = opts2.frame || '#1c2630'; g.fillRect(x+1, y+1, cw-2, ch-2);
        const k = r();
        if (k < 0.62){
          const cols2 = ['#ffe2a0', '#ffd27a', '#fff0c4', '#ffcf6a', '#d8ecff'];
          g.fillStyle = cols2[(r()*cols2.length)|0];
          g.fillRect(x+pad, y+pad, cw-pad*2, ch-pad*2);
          if (r() < 0.4){ g.fillStyle = 'rgba(40,30,10,0.35)'; g.fillRect(x+pad, y+pad, (cw-pad*2)*(0.2+r()*0.4), ch-pad*2); }
        } else {
          g.fillStyle = k < 0.85 ? '#1b2c44' : '#122036';
          g.fillRect(x+pad, y+pad, cw-pad*2, ch-pad*2);
        }
      }
      if (opts2.vfin){ g.fillStyle = opts2.vfin; for (let c=0;c<=cols;c++) g.fillRect(c*cw-1.5, 0, 3, h); }
    }, { wrap:true });
  }
  TEX.winA_n = windowsNight(6, 12, { seed: 11 });
  TEX.winB_n = windowsNight(8, 16, { seed: 12 });
  TEX.winC_n = windowsNight(4, 9, { seed: 13 });
  TEX.winD_n = windowsNight(7, 18, { seed: 14, pad: 2, vfin:'#2a3f4f' });
  TEX.winE_n = windowsNight(5, 20, { seed: 15, pad: 2, vfin:'#26414e' });
  TEX.winF_n = windowsNight(6, 14, { seed: 16, pad: 3 });
  TEX.store_n = cvsTex(512, 256, (g,w,h) => {
    const r = _rng(78);
    g.fillStyle = '#161c22'; g.fillRect(0,0,w,h);
    g.fillStyle = '#0e1216'; g.fillRect(0,0,w,26);
    const signs = ['#ff6b5c','#ffd45c','#5cc0ff','#63e89a','#ffffff','#e08cf5'];
    const n = 4, sw = w/n;
    for (let i=0;i<n;i++){
      const x = i*sw;
      const gg = g.createLinearGradient(x+8, 44, x+sw-8, 236);
      gg.addColorStop(0,'#fff3c4'); gg.addColorStop(0.4,'#ffd98a'); gg.addColorStop(1,'#7a5a2a');
      g.fillStyle = gg; g.fillRect(x+8, 44, sw-16, 188);
      g.fillStyle = 'rgba(30,20,5,0.35)'; for (let k=0;k<3;k++) g.fillRect(x+18+k*((sw-36)/3), 96, (sw-50)/3, 110);
      g.fillStyle = '#0e1216'; g.fillRect(x-2, 40, 6, 204); g.fillRect(x+sw-4, 40, 6, 204);
      g.fillStyle = signs[(r()*signs.length)|0]; g.fillRect(x+12, 4, sw-24, 22);
      g.fillStyle = '#10151a'; for (let k=0;k<4;k++) g.fillRect(x+22+k*((sw-56)/4), 9, (sw-70)/4, 12);
    }
  }, { wrap:true });

  /* ---- 점자블록 ---- */
  TEX.tactile = cvsTex(64, 64, (g,w,h) => {
    g.fillStyle = '#efc11a'; g.fillRect(0,0,w,h);
    g.fillStyle = '#c99b0a';
    for (let y=0;y<4;y++) for (let x=0;x<4;x++){ g.beginPath(); g.arc(8+x*16, 8+y*16, 4.2, 0, 6.283); g.fill(); }
  }, { wrap:true });

  /* ---- 하늘 그라디언트 (환경맵용 / 폴백) ---- */
  TEX.sky = cvsTex(16, 256, (g,w,h) => {
    const gr = g.createLinearGradient(0,0,0,h);
    gr.addColorStop(0.0, '#1e5ba8'); gr.addColorStop(0.30, '#5ea8e0'); gr.addColorStop(0.50, '#a8d4ee'); gr.addColorStop(0.56, '#e6f2f6'); gr.addColorStop(0.62, '#7f9384'); gr.addColorStop(1.0, '#3a453c');
    g.fillStyle = gr; g.fillRect(0,0,w,h);
  });

  /* ---- 헤드라이트 / 접지 그림자 / 글로우 ---- */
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
  TEX.lampGlow = cvsTex(64, 64, (g,w,h) => {
    const gr = g.createRadialGradient(32,32,0,32,32,32);
    gr.addColorStop(0,'rgba(255,248,220,0.95)'); gr.addColorStop(0.4,'rgba(255,240,190,0.35)'); gr.addColorStop(1,'rgba(255,240,190,0)');
    g.fillStyle = gr; g.fillRect(0,0,w,h);
  });

  /* ---- 부산 도시철도 로고 (원형 2호선 엠블럼) ---- */
  TEX.logo = cvsTex(256, 256, (g,w,h) => {
    g.clearRect(0,0,w,h);
    g.fillStyle = '#f4f7f8'; g.beginPath(); g.arc(128,128,118,0,6.283); g.fill();
    g.fillStyle = '#1e63c7'; g.beginPath(); g.arc(128,128,104,0,6.283); g.fill();
    g.strokeStyle = '#ffffff'; g.lineWidth = 12; g.lineCap = 'round';
    g.beginPath(); g.arc(128,112,50,Math.PI*1.08,Math.PI*1.92); g.stroke();
    g.beginPath(); g.moveTo(70,146); g.quadraticCurveTo(128,176,186,146); g.stroke();
    g.fillStyle = '#ffffff'; g.font = "900 84px Pretendard, 'Noto Sans CJK KR', sans-serif"; g.textAlign='center'; g.textBaseline='middle';
    g.fillText('2', 128, 118);
  });
  /* ---- 부산교통공사풍 워드마크 ---- */
  TEX.btc = cvsTex(512, 128, (g,w,h) => {
    g.clearRect(0,0,w,h);
    // 엠블럼(초록/파랑 스월)
    g.fillStyle = '#1f7f4a'; g.beginPath(); g.arc(64,64,50,0,6.283); g.fill();
    g.strokeStyle = '#ffffff'; g.lineWidth = 10; g.lineCap = 'round';
    g.beginPath(); g.arc(64,64,28,Math.PI*0.9,Math.PI*1.9); g.stroke();
    g.beginPath(); g.moveTo(34,78); g.quadraticCurveTo(64,96,94,78); g.stroke();
    g.fillStyle = '#123c58'; g.textAlign = 'left'; g.textBaseline = 'middle';
    g.font = "900 58px Pretendard, 'Noto Sans CJK KR', sans-serif";
    g.fillText('부산교통공사', 130, 52);
    g.font = "700 26px 'Barlow Condensed', Pretendard, sans-serif";
    g.fillStyle = '#2a6a8a';
    g.fillText('BUSAN TRANSPORTATION CORPORATION', 132, 96);
  });
}

/* 역명판 캔버스 텍스처 */
function makeSignTexture(ko, en, kind, color){
  const t = cvsTex(1024, 256, (g,w,h) => {
    const bg = color || (kind === 'country' ? '#17479c' : '#0f8f45');
    g.fillStyle = bg; g.fillRect(0,0,w,h);
    const gr = g.createLinearGradient(0,0,0,h); gr.addColorStop(0,'rgba(255,255,255,0.16)'); gr.addColorStop(0.45,'rgba(255,255,255,0)'); gr.addColorStop(1,'rgba(0,0,0,0.26)');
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
/* 기둥용 세로 역명판 (초록 띠 + 한글 역명) */
function makeColumnSignTexture(ko, en){
  return cvsTex(256, 512, (g,w,h) => {
    g.fillStyle = '#f2f6f3'; g.fillRect(0,0,w,h);
    g.fillStyle = '#3CB44A'; g.fillRect(0,0,w,64); g.fillRect(0,h-96,w,96);
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(128, 34, 24, 0, 6.283); g.fill();
    g.fillStyle = '#3CB44A'; g.font = "900 34px Pretendard, 'Noto Sans CJK KR', sans-serif"; g.textAlign='center'; g.textBaseline='middle'; g.fillText('2', 128, 36);
    g.fillStyle = '#123222'; g.font = "900 112px Pretendard, 'Noto Sans CJK KR', sans-serif"; g.textAlign='center'; g.textBaseline='middle';
    g.fillText(ko, 128, 232);
    g.font = "700 34px 'Barlow Condensed', Pretendard, sans-serif"; g.fillStyle = '#2c6a44';
    g.fillText(en.toUpperCase(), 128, 336);
    g.fillStyle = '#ffffff'; g.font = "700 34px Pretendard, 'Noto Sans CJK KR', sans-serif";
    g.fillText('부산 2호선', 128, h - 48);
  });
}
/* PSD 상단 초록 노선도 스트립 (서면 → 해운대) */
let _psdStripCache = {};
function makePsdStripTexture(curKo){
  const key = curKo || '';
  if (_psdStripCache[key]) return _psdStripCache[key];
  const names = ['서면','전포','수영','광안','해운대'];
  const t = cvsTex(1024, 128, (g,w,h) => {
    g.fillStyle = '#189a4c'; g.fillRect(0,0,w,h);
    const gr = g.createLinearGradient(0,0,0,h); gr.addColorStop(0,'rgba(255,255,255,0.28)'); gr.addColorStop(0.5,'rgba(255,255,255,0.04)'); gr.addColorStop(1,'rgba(0,0,0,0.22)');
    g.fillStyle = gr; g.fillRect(0,0,w,h);
    // 노선 라인
    g.strokeStyle = '#ffffff'; g.lineWidth = 10; g.lineCap='round';
    g.beginPath(); g.moveTo(90, 46); g.lineTo(934, 46); g.stroke();
    for (let i=0;i<names.length;i++){
      const x = 90 + i * (844 / (names.length - 1));
      const cur = names[i] === curKo;
      g.fillStyle = '#ffffff'; g.beginPath(); g.arc(x, 46, cur ? 20 : 13, 0, 6.283); g.fill();
      g.fillStyle = cur ? '#ffffff' : '#189a4c'; g.beginPath(); g.arc(x, 46, cur ? 11 : 6, 0, 6.283); g.fill();
      g.fillStyle = '#ffffff'; g.font = (cur ? "900 40px" : "700 30px") + " Pretendard, 'Noto Sans CJK KR', sans-serif";
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(names[i], x, 96);
    }
    g.font = "700 26px 'Barlow Condensed', sans-serif"; g.fillStyle = 'rgba(255,255,255,0.9)'; g.textAlign='left';
    g.fillText('LINE 2  BUSAN METRO', 20, 22);
  });
  _psdStripCache[key] = t;
  return t;
}
/* PSD 다음 열차 안내 LED 전광판 */
function makeNextTrainLed(destKo){
  return cvsTex(512, 128, (g,w,h) => {
    g.fillStyle = '#070b0e'; g.fillRect(0,0,w,h);
    g.fillStyle = '#ffb32a'; g.font = "900 40px Pretendard, 'Noto Sans CJK KR', sans-serif"; g.textAlign = 'left'; g.textBaseline = 'middle';
    g.fillText('다음 열차', 18, 38);
    g.fillStyle = '#ffd76a'; g.font = "900 44px Pretendard, 'Noto Sans CJK KR', sans-serif";
    g.fillText(destKo + ' 방면', 18, 92);
    g.fillStyle = '#37e56a'; g.beginPath(); g.arc(420, 64, 26, 0, 6.283); g.fill();
    g.fillStyle = '#06210f'; g.font = "900 34px 'Barlow Condensed', sans-serif"; g.textAlign='center'; g.fillText('2', 420, 66);
    g.fillStyle = 'rgba(0,0,0,0.5)';
    for (let y=0;y<h;y+=5) g.fillRect(0,y,w,1.6);
    for (let x=0;x<w;x+=5) g.fillRect(x,0,1.4,h);
  });
}
/* LED 행선지 캔버스 텍스처 (고해상도 도트 매트릭스) */
function makeLedTexture(text, color){
  return cvsTex(1024, 192, (g,w,h) => {
    g.fillStyle = '#080808'; g.fillRect(0,0,w,h);
    const c = color || '#ffb32a';
    g.fillStyle = c; g.shadowColor = c; g.shadowBlur = 16;
    g.font = "900 118px Pretendard, 'Noto Sans CJK KR', sans-serif"; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, w/2, h/2 + 4);
    g.shadowBlur = 0;
    // 도트 매트릭스 그리드 (구멍 뚫린 LED 픽셀 느낌)
    g.fillStyle = 'rgba(0,0,0,0.55)';
    for (let y=0;y<h;y+=6) g.fillRect(0,y,w,2.0);
    for (let x=0;x<w;x+=6) g.fillRect(x,0,2.0,h);
    // 살짝 밝은 도트 하이라이트
    g.fillStyle = 'rgba(255,255,255,0.10)';
    for (let y=0;y<h;y+=6) for (let x=0;x<w;x+=6) g.fillRect(x+2, y+2, 2.2, 2.2);
  });
}
/* 거리표지 (터널 거리 표시: 예 '1.2') */
let _distSignCache = {};
function makeDistanceSign(text){
  const key = String(text);
  if (_distSignCache[key]) return _distSignCache[key];
  _distSignCache[key] = cvsTex(256, 128, (g,w,h) => {
    g.fillStyle = '#f2f5f2'; g.fillRect(0,0,w,h);
    g.strokeStyle = '#1a2025'; g.lineWidth = 8; g.strokeRect(4,4,w-8,h-8);
    g.fillStyle = '#12171a'; g.font = "900 84px 'Barlow Condensed', Pretendard, sans-serif"; g.textAlign='center'; g.textBaseline='middle';
    g.fillText(String(text), w/2, h/2 + 4);
  });
  return _distSignCache[key];
}
/* 정차 위치 목표판 (4량 / 6량 / 8량 / 정지) */
let _stopMarkCache = {};
function makeStopMarkerTexture(label){
  if (_stopMarkCache[label]) return _stopMarkCache[label];
  _stopMarkCache[label] = cvsTex(256, 320, (g,w,h) => {
    const isStop = label === '정지';
    g.fillStyle = isStop ? '#d7352e' : '#12326e'; g.fillRect(0,0,w,h);
    g.strokeStyle = '#ffffff'; g.lineWidth = 10; g.strokeRect(6,6,w-12,h-12);
    for (let i=0;i<8;i++){ g.fillStyle = i % 2 ? '#16181a' : '#f2c21b'; g.fillRect(10 + i*((w-20)/8), 12, (w-20)/8, 26); }
    g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = "900 " + (isStop ? '128px' : '96px') + " Pretendard, 'Noto Sans CJK KR', sans-serif";
    g.fillText(label, w/2, isStop ? 150 : 132);
    g.font = "700 44px 'Barlow Condensed', Pretendard, sans-serif"; g.fillStyle = 'rgba(255,255,255,0.92)';
    g.fillText(isStop ? 'STOP' : label.replace('량',' CAR'), w/2, 252);
    g.fillStyle = isStop ? '#ffd24a' : '#8df5a2';
    g.beginPath(); g.moveTo(w/2, 270); g.lineTo(w/2 - 26, 300); g.lineTo(w/2 + 26, 300); g.closePath(); g.fill();
  });
  return _stopMarkCache[label];
}
/* PSD 상단 스크롤 LED 전광판 ('곧 열차가 들어옵니다') */
function makeScrollLedTexture(){
  const t = cvsTex(1024, 96, (g,w,h) => {
    g.fillStyle = '#05080a'; g.fillRect(0,0,w,h);
    const txt = '곧 열차가 들어옵니다   ●   안전선 밖으로 물러서 주세요   ●   ';
    g.font = "900 60px Pretendard, 'Noto Sans CJK KR', sans-serif"; g.textBaseline = 'middle'; g.textAlign = 'left';
    g.fillStyle = '#ffb62a'; g.fillText(txt, 4, h/2 + 2);
    g.fillStyle = '#7dff9a'; g.fillRect(0, 0, w, 4); g.fillRect(0, h - 4, w, 4);
    g.fillStyle = 'rgba(0,0,0,0.55)';
    for (let y=0;y<h;y+=6) g.fillRect(0,y,w,2);
    for (let x=0;x<w;x+=6) g.fillRect(x,0,2,h);
  });
  t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}
/* 철길 건널목 표지판 */
let _crossSignTex = null;
function makeCrossingSignTexture(){
  if (_crossSignTex) return _crossSignTex;
  _crossSignTex = cvsTex(256, 256, (g,w,h) => {
    g.fillStyle = '#f4c51d'; g.fillRect(0,0,w,h);
    g.strokeStyle = '#16181a'; g.lineWidth = 14; g.strokeRect(8,8,w-16,h-16);
    g.fillStyle = '#16181a'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = "900 76px Pretendard, 'Noto Sans CJK KR', sans-serif";
    g.fillText('철길', w/2, 84); g.fillText('건널목', w/2, 176);
  });
  return _crossSignTex;
}
/* 출입문 문짝 텍스처 (스테인리스 코러게이션 + 창/고무패킹 + 손잡이 + 띠) — v3 고해상도 */
const _doorTexCache = {};
/* v3.4 ZZX-01 (Zzindo) 오리지널 고속열차 도어 문짝 텍스처 — 미드나잇 차콜 패널 + 로즈/코랄 핑크 밴드 + 샴페인 골드 라인 + 은색 문틀 + 창문 */
function makeKtxDoorLeafTexture(glassColor){
  const key = 'ktx_' + glassColor;
  if (_doorTexCache[key]) return _doorTexCache[key];
  const t = cvsTex(256, 512, (g,w,h) => {
    // ZZX-01 출입문(미드나잇 차콜 도어 패널 + 로즈 핑크 밴드 + 창 + 은색 트림 + 고무 패킹) — y 0.995~3.115(2.12m), 폭 0.78m
    const Yd = yw => clamp((3.115 - yw) / 2.12, 0, 1) * h;
    const gr = g.createLinearGradient(0,0,w,0);
    gr.addColorStop(0,'rgba(0,0,0,0.26)'); gr.addColorStop(0.16,'rgba(255,255,255,0.30)'); gr.addColorStop(0.5,'rgba(255,255,255,0.05)'); gr.addColorStop(0.84,'rgba(255,255,255,0.18)'); gr.addColorStop(1,'rgba(0,0,0,0.28)');
    g.fillStyle = '#1e2438'; g.fillRect(0, 0, w, h);
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    // 상하 그라데이션 (위 밝게/아래 어둡게)
    const vg = g.createLinearGradient(0,0,0,h); vg.addColorStop(0,'rgba(255,255,255,0.18)'); vg.addColorStop(0.5,'rgba(0,0,0,0)'); vg.addColorStop(1,'rgba(0,0,20,0.30)');
    g.fillStyle = vg; g.fillRect(0,0,w,h);
    // 브러시드
    const r = _rng(77);
    for (let i=0;i<120;i++){ g.strokeStyle='rgba(255,255,255,'+(0.02+r()*0.05).toFixed(2)+')'; g.lineWidth=1; const y=r()*h; g.beginPath(); g.moveTo(0,y); g.lineTo(w,y+(r()-0.5)*2); g.stroke(); }
    // 바깥 고무 패킹(검정) → 은색 도어 트림 → 미드나잇 차콜 패널
    g.fillStyle = '#14191e'; g.fillRect(0,0,w,h);
    g.fillStyle = '#c0c7cd'; g.fillRect(5,5,w-10,h-10);
    g.fillStyle = '#1e2438'; g.fillRect(12,12,w-24,h-24);
    g.fillStyle = gr; g.fillRect(12,12,w-24,h-24);
    g.fillStyle = vg; g.fillRect(12,12,w-24,h-24);
    // v3.4 ZZX-01 시그니처 — 로즈 핑크 밴드 + 샴페인 골드 라인 (창문 아래)
    g.fillStyle = '#e84d8a'; g.fillRect(12, Yd(2.43), w-24, Yd(2.25) - Yd(2.43));
    g.fillStyle = '#d9b98a'; g.fillRect(12, Yd(2.235), w-24, Yd(2.212) - Yd(2.235));
    // 도어 창 (측면 창 띠 높이와 정렬: y 2.45~3.00)
    const wy0 = Yd(3.00), wy1 = Yd(2.45);
    g.fillStyle = '#0d1216'; g.fillRect(20, wy0 - 4, w-40, (wy1 - wy0) + 8);
    const gg = g.createLinearGradient(26, wy0, w-26, wy1);
    gg.addColorStop(0, '#9db3c6'); gg.addColorStop(0.4, '#6a8399'); gg.addColorStop(0.75, '#4f6a80'); gg.addColorStop(1, '#7e97ab');
    g.fillStyle = gg; g.fillRect(27, wy0 + 3, w-54, (wy1 - wy0) - 6);
    // 유리 너머 실내 (밝은 조명 + 시트 실루엣)
    g.fillStyle = 'rgba(255,240,210,0.30)'; g.fillRect(34, wy0 + 9, w-68, 16);
    g.fillStyle = 'rgba(30,45,70,0.42)'; g.fillRect(40, wy1 - 34, 34, 30); g.fillRect(96, wy1 - 30, 34, 26); g.fillRect(152, wy1 - 34, 34, 30);
    g.fillStyle = 'rgba(255,255,255,0.22)'; g.beginPath(); g.moveTo(40, wy1 - 4); g.lineTo(96, wy0 + 4); g.lineTo(118, wy0 + 4); g.lineTo(62, wy1 - 4); g.closePath(); g.fill();
    // 손잡이
    g.fillStyle = '#1a2026'; g.fillRect(196, 262, 30, 92);
    g.fillStyle = '#d3dade'; g.fillRect(201, 268, 20, 80);
    g.fillStyle = '#7c858c'; g.fillRect(201, 302, 20, 10);
    // 하단 은색 밴드 + 킥 플레이트
    g.fillStyle = '#9aa1a8'; g.fillRect(12, Yd(1.26), w-24, Yd(1.10) - Yd(1.26));
    g.fillStyle = '#20262b'; g.fillRect(12, Yd(1.06), w-24, Yd(0.995) - Yd(1.06));
    // 각인 라인
    g.strokeStyle = 'rgba(12,20,40,0.5)'; g.lineWidth = 2; g.strokeRect(12.5,12.5,w-25,h-25);
    g.fillStyle = 'rgba(255,255,255,0.20)'; g.fillRect(12, 12, w-24, 3);
  });
  _doorTexCache[key] = t;
  return t;
}
function makeDoorLeafTexture(bodyColor, stripe1, stripe2, glassColor, kind){
  if (kind === 'ktx') return makeKtxDoorLeafTexture(glassColor);
  const key = [bodyColor, stripe1, stripe2, glassColor].join('_');
  if (_doorTexCache[key]) return _doorTexCache[key];
  const t = cvsTex(256, 512, (g,w,h) => {
    const gr = g.createLinearGradient(0,0,w,0); gr.addColorStop(0,'rgba(0,0,0,0.25)'); gr.addColorStop(0.18,'rgba(255,255,255,0.35)'); gr.addColorStop(0.5,'rgba(255,255,255,0.05)'); gr.addColorStop(0.82,'rgba(255,255,255,0.22)'); gr.addColorStop(1,'rgba(0,0,0,0.28)');
    g.fillStyle = bodyColor; g.fillRect(0,0,w,h);
    g.fillStyle = gr; g.fillRect(0,0,w,h);
    const r = _rng(91);
    // 브러시드 스크래치
    for (let i=0;i<240;i++){ g.strokeStyle='rgba(255,255,255,'+(0.03+r()*0.08).toFixed(2)+')'; g.lineWidth=1; const y=r()*h; g.beginPath(); g.moveTo(0,y); g.lineTo(w,y+(r()-0.5)*2); g.stroke(); }
    // 가로 코러게이션(주름) 질감
    for (let y = 296; y < 472; y += 10){ g.fillStyle = 'rgba(0,0,0,0.14)'; g.fillRect(0, y, w, 4); g.fillStyle = 'rgba(255,255,255,0.20)'; g.fillRect(0, y + 4, w, 2.4); }
    // 도어 창 (고무 몰딩 프레임 + 유리 + 실내 불빛/반사)
    g.fillStyle = '#11161a'; g.fillRect(20, 52, w - 40, 236);
    const gg = g.createLinearGradient(28, 60, w-28, 280);
    gg.addColorStop(0, glassColor || '#16232e'); gg.addColorStop(0.45, '#28455c'); gg.addColorStop(0.62, '#1a2e3e'); gg.addColorStop(1, '#0d1822');
    g.fillStyle = gg; g.fillRect(28, 60, w - 56, 220);
    // 실내 천장등 반사
    g.fillStyle = 'rgba(255,246,214,0.28)'; g.fillRect(52, 88, w - 104, 26);
    g.fillStyle = 'rgba(255,246,214,0.12)'; g.fillRect(40, 118, w - 80, 52);
    // 유리 반사 하이라이트
    g.fillStyle = 'rgba(255,255,255,0.22)';
    g.beginPath(); g.moveTo(44, 276); g.lineTo(116, 66); g.lineTo(148, 66); g.lineTo(76, 276); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.11)';
    g.beginPath(); g.moveTo(92, 276); g.lineTo(164, 66); g.lineTo(190, 66); g.lineTo(118, 276); g.closePath(); g.fill();
    // 좌우 고무 패킹
    g.fillStyle = '#15191c'; g.fillRect(0, 0, 8, h); g.fillRect(w - 8, 0, 8, h);
    // 손잡이
    g.fillStyle = '#242a2f'; g.fillRect(190, 292, 34, 104);
    g.fillStyle = '#d3dade'; g.fillRect(196, 298, 22, 92);
    g.fillStyle = '#7c858c'; g.fillRect(196, 336, 22, 12);
    // 리버리 띠
    g.fillStyle = stripe2; g.fillRect(0, 300, w, 42);
    g.fillStyle = stripe1; g.fillRect(0, 352, w, 32);
    // 하단 킥 플레이트
    g.fillStyle = '#1f252a'; g.fillRect(0, 470, w, 42);
    g.strokeStyle = 'rgba(30,36,40,0.6)'; g.lineWidth = 3; g.strokeRect(1.5,1.5,w-3,h-3);
  });
  _doorTexCache[key] = t;
  return t;
}

/* HVAC 에어컨 유닛 상면 텍스처 (루버 슬랫 + 팬 그릴 2기, 고해상도) */
let _hvacTex = null;
function hvacTexture(){
  if (_hvacTex) return _hvacTex;
  _hvacTex = cvsTex(512, 1024, (g,w,h) => {
    g.fillStyle = '#8b9297'; g.fillRect(0,0,w,h);
    const gr = g.createLinearGradient(0,0,w,0); gr.addColorStop(0,'rgba(0,0,0,0.2)'); gr.addColorStop(0.5,'rgba(255,255,255,0.12)'); gr.addColorStop(1,'rgba(0,0,0,0.22)');
    g.fillStyle = gr; g.fillRect(0,0,w,h);
    for (let y = 20; y < h - 16; y += 26){
      g.fillStyle = '#474e53'; g.fillRect(16, y, w - 32, 14);
      g.fillStyle = '#b8c0c4'; g.fillRect(16, y + 14, w - 32, 4);
    }
    for (const cy of [256, 768]){
      g.fillStyle = '#252b2f'; g.beginPath(); g.arc(256, cy, 176, 0, 6.283); g.fill();
      g.strokeStyle = '#8b9297'; g.lineWidth = 12;
      for (const r of [48, 88, 128, 164]){ g.beginPath(); g.arc(256, cy, r, 0, 6.283); g.stroke(); }
      g.lineWidth = 10;
      for (let k = 0; k < 8; k++){ const a = k * Math.PI / 4; g.beginPath(); g.moveTo(256 + Math.cos(a) * 32, cy + Math.sin(a) * 32); g.lineTo(256 + Math.cos(a) * 164, cy + Math.sin(a) * 164); g.stroke(); }
      g.fillStyle = '#5c6368'; g.beginPath(); g.arc(256, cy, 32, 0, 6.283); g.fill();
      g.fillStyle = '#16191c'; g.beginPath(); g.arc(256, cy, 12, 0, 6.283); g.fill();
    }
    g.strokeStyle = '#343a3f'; g.lineWidth = 20; g.strokeRect(10, 10, w - 20, h - 20);
  });
  return _hvacTex;
}

/* 차량 차호판 텍스처 (예: 2917) */
const _numTexCache = {};
function trainNumberTexture(num, theme){
  const key = String(num) + '|' + (theme || '');
  if (_numTexCache[key]) return _numTexCache[key];
  if (theme === 'zzx'){
    // v3.4 ZZX-01 — 투명 배경 + 차콜 라운드 플레이트 + 로즈 핑크 포인트 (흰 사각 배경 없음)
    _numTexCache[key] = cvsTex(512, 192, (g,w,h) => {
      g.clearRect(0, 0, w, h);
      const rr = (x, y, ww, hh, r) => { g.beginPath(); g.moveTo(x+r,y); g.arcTo(x+ww,y,x+ww,y+hh,r); g.arcTo(x+ww,y+hh,x,y+hh,r); g.arcTo(x,y+hh,x,y,r); g.arcTo(x,y,x+ww,y,r); g.closePath(); };
      g.fillStyle = '#1e2438'; rr(8, 12, w-16, h-24, 28); g.fill();
      g.strokeStyle = '#e84d8a'; g.lineWidth = 8; rr(11, 15, w-22, h-30, 25); g.stroke();
      g.fillStyle = '#f4f6f8'; g.font = "900 122px 'Barlow Condensed', Pretendard, sans-serif";
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(num), w/2, h/2 + 10);
    });
    return _numTexCache[key];
  }
  _numTexCache[key] = cvsTex(512, 192, (g,w,h) => {
    g.fillStyle = '#eef1f3'; g.fillRect(0,0,w,h);
    g.fillStyle = '#1c5fae'; g.fillRect(0,0,52,h);
    g.fillStyle = '#1f9a4a'; g.fillRect(52,0,16,h);
    g.strokeStyle = '#1a2025'; g.lineWidth = 12; g.strokeRect(6,6,w-12,h-12);
    g.fillStyle = '#12171b'; g.font = "800 116px 'Barlow Condensed', Pretendard, sans-serif";
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(num), w/2 + 34, h/2 + 8);
  });
  return _numTexCache[key];
}

/* ---- 열차 차체 스킨 (브러시드 스테인리스 + 코러게이션 + 리벳 + 패널 이음매 + 스크래치) ---- */
let _trainSkinCache = {};
function getTrainSkin(kind){
  // kind: 'rib'(코러게이션 스테인리스 — 2000호대/무궁화호) | 'smooth'(매끈 유선형 — KTX)
  const corr = kind !== 'smooth';
  if (_trainSkinCache[kind]) return _trainSkinCache[kind];
  const map = cvsTex(512, 512, (g,w,h) => {
    const r = _rng(corr ? 4101 : 4202);
    g.fillStyle = '#f2f4f6'; g.fillRect(0,0,w,h);
    const gr = g.createLinearGradient(0,0,w,0);
    gr.addColorStop(0,'rgba(0,0,0,0.10)'); gr.addColorStop(0.2,'rgba(255,255,255,0.20)'); gr.addColorStop(0.5,'rgba(0,0,0,0.03)'); gr.addColorStop(0.82,'rgba(255,255,255,0.14)'); gr.addColorStop(1,'rgba(0,0,0,0.12)');
    g.fillStyle = gr; g.fillRect(0,0,w,h);
    // 브러시드 스트릭(가로 미세 스크래치)
    for (let i=0;i<620;i++){
      const y = r()*h, x = r()*w, l = 24 + r()*200;
      g.strokeStyle = r() < 0.5 ? 'rgba(255,255,255,'+(0.04+r()*0.10).toFixed(2)+')' : 'rgba(120,132,142,'+(0.03+r()*0.08).toFixed(2)+')';
      g.lineWidth = 0.7; g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y + (r()-0.5)*1.2); g.stroke();
    }
    if (corr){
      // 가로 코러게이션 리브 (16개 주기, 타일링)
      for (let y = 0; y < h; y += 32){
        g.fillStyle = 'rgba(70,82,92,0.34)'; g.fillRect(0, y, w, 4);
        g.fillStyle = 'rgba(255,255,255,0.62)'; g.fillRect(0, y + 4, w, 3);
        const sg = g.createLinearGradient(0, y + 7, 0, y + 32);
        sg.addColorStop(0,'rgba(255,255,255,0.16)'); sg.addColorStop(0.5,'rgba(0,0,0,0.02)'); sg.addColorStop(1,'rgba(0,0,0,0.14)');
        g.fillStyle = sg; g.fillRect(0, y + 7, w, 25);
      }
    } else {
      // 매끈한 도장면 미세 스월
      for (let i=0;i<40;i++){
        g.strokeStyle = 'rgba(255,255,255,0.06)'; g.lineWidth = 3 + r()*6;
        g.beginPath(); g.ellipse(r()*w, r()*h, 40+r()*120, 6+r()*18, r()*0.6 - 0.3, 0, 6.283); g.stroke();
      }
    }
    // 패널 이음매(타일 경계 + 중간 세로) + 리벳
    for (const x of [0, 256]){
      g.fillStyle = 'rgba(60,72,82,0.5)'; g.fillRect(x, 0, 3, h);
      g.fillStyle = 'rgba(255,255,255,0.45)'; g.fillRect(x + 3, 0, 1.5, h);
      for (let y = 10; y < h; y += 26){
        g.fillStyle = 'rgba(70,82,92,0.5)'; g.beginPath(); g.arc(x + 14, y, 2.6, 0, 6.283); g.fill();
        g.fillStyle = 'rgba(255,255,255,0.75)'; g.beginPath(); g.arc(x + 13, y - 1, 1.1, 0, 6.283); g.fill();
      }
    }
    // 세로 패널 이음매(스티치)
    for (let y = 0; y < h; y += 128){ g.fillStyle = 'rgba(60,72,82,0.30)'; g.fillRect(0, y, w, 2); }
    // 오염/먼지 미세 얼룩
    for (let i=0;i<26;i++){
      const x = r()*w, y = r()*h, rad = 8 + r()*30;
      const rg = g.createRadialGradient(x,y,0,x,y,rad); rg.addColorStop(0,'rgba(90,100,108,0.10)'); rg.addColorStop(1,'rgba(90,100,108,0)');
      g.fillStyle = rg; g.fillRect(x-rad, y-rad, rad*2, rad*2);
    }
  }, { wrap:true });

  const bump = cvsTex(256, 256, (g,w,h) => {
    g.fillStyle = '#808080'; g.fillRect(0,0,w,h);
    if (corr){
      for (let y = 0; y < h; y += 16){ g.fillStyle = '#3a3a3a'; g.fillRect(0, y, w, 3); g.fillStyle = '#c8c8c8'; g.fillRect(0, y + 3, w, 2); }
    } else {
      const r = _rng(99); for (let i=0;i<600;i++){ const v=118+(r()*20)|0; g.fillStyle='rgb('+v+','+v+','+v+')'; g.fillRect(r()*w, r()*h, 6+r()*20, 1); }
    }
    for (const x of [0, 128]){ g.fillStyle = '#404040'; g.fillRect(x, 0, 2, h); g.fillStyle = '#c0c0c0'; g.fillRect(x + 2, 0, 1, h); for (let y=5; y<h; y+=13){ g.fillStyle='#e0e0e0'; g.beginPath(); g.arc(x+7, y, 1.4, 0, 6.283); g.fill(); } }
  }, { wrap:true, linear:true });
  _trainSkinCache[kind] = { map, bump };
  return _trainSkinCache[kind];
}

/* ---------------- shared PBR materials ---------------- */
const BUCKET_MATS = {};
function buildSharedMaterials(){
  const low = !!window.__LOWGFX;
  if (low){
    BUCKET_MATS.matte = new THREE.MeshLambertMaterial({ vertexColors:true });
    BUCKET_MATS.metal = new THREE.MeshPhongMaterial({ vertexColors:true, shininess:48, specular:0x555555 });
    BUCKET_MATS.gloss = new THREE.MeshPhongMaterial({ vertexColors:true, shininess:90, specular:0x888888 });
    BUCKET_MATS.chrome = BUCKET_MATS.gloss;
    BUCKET_MATS.rubber = BUCKET_MATS.matte;
    BUCKET_MATS.cabin = new THREE.MeshLambertMaterial({ vertexColors:true, emissive:0x333333 });
  } else {
    BUCKET_MATS.matte = new THREE.MeshStandardMaterial({ vertexColors:true, roughness:0.86, metalness:0.02 });
    BUCKET_MATS.metal = new THREE.MeshStandardMaterial({ vertexColors:true, roughness:0.32, metalness:0.72 });
    BUCKET_MATS.gloss = new THREE.MeshStandardMaterial({ vertexColors:true, roughness:0.14, metalness:0.42 });
    BUCKET_MATS.chrome = new THREE.MeshStandardMaterial({ vertexColors:true, roughness:0.10, metalness:0.95 });
    BUCKET_MATS.rubber = new THREE.MeshStandardMaterial({ vertexColors:true, roughness:0.95, metalness:0.0 });
    BUCKET_MATS.cabin = new THREE.MeshStandardMaterial({ vertexColors:true, roughness:0.82, metalness:0.02, emissive:0x3a3a3a });
  }
  BUCKET_MATS.emit  = new THREE.MeshBasicMaterial({ vertexColors:true });
  BUCKET_MATS.emitSoft = new THREE.MeshBasicMaterial({ vertexColors:true, transparent:true, opacity:0.5, depthWrite:false, blending:THREE.AdditiveBlending });

  // 공용 텍스처 재질 (텍스처 재질은 Lambert/Phong, 금속·본체는 PBR Standard)
  const lam = (map, extra) => new THREE.MeshLambertMaterial(Object.assign({ map, color:0xffffff }, extra || {}));
  const pho = (map, shin, spec, extra, bump, bumpScale) => {
    const o = Object.assign({ map, color:0xffffff, shininess: shin, specular: spec }, extra || {});
    if (low && o.emissiveMap){ o.emissiveMap = null; o.emissive = new THREE.Color(o.emissive || 0x000000).multiplyScalar(0.6); }
    if (low){ o.bumpMap = null; return new THREE.MeshLambertMaterial(o); }
    if (bump){ o.bumpMap = bump; o.bumpScale = bumpScale === undefined ? 0.6 : bumpScale; }
    return new THREE.MeshPhongMaterial(o);
  };
  TEX.mat = {
    wall:       pho(TEX.wall, 6, 0x1a2024, { color:0xe8eef2, emissive:0x3a444a, emissiveMap:TEX.wall }, TEX.wallBump, 1.4),
    ballast:    pho(TEX.ballast, 4, 0x15181a, { color:0xcfc6bb }, TEX.ballastBump, 1.0),
    tile:       pho(TEX.tile, 38, 0x8a988f, {}, TEX.tileBump, 0.7),
    plat:       pho(TEX.plat, 16, 0x556066, {}),
    grass:      lam(TEX.grass),
    hill:       lam(TEX.hill, { color: 0xb9c4b6 }),
    road:       pho(TEX.road, 18, 0x424a50),
    water:      pho(TEX.water, 120, 0xbfe6ff, { color:0xd9eefa }),
    tactile:    lam(TEX.tactile),
    winA:       pho(TEX.winA, 70, 0x6688aa),
    winB:       lam(TEX.winB),
    winC:       pho(TEX.winC, 55, 0x4a5c6c),
    winD:       pho(TEX.winD, 90, 0x9fd0f0),
    winE:       pho(TEX.winE, 95, 0xa8d8ee),
    winF:       pho(TEX.winF, 80, 0x8fb4cc),
    store:      pho(TEX.store, 40, 0x6a7680),
    concrete:   lam(null, { color:0x8e979c }),
    concrete2:  lam(null, { color:0x767f84 }),
    steel:      new THREE.MeshStandardMaterial({ color:0x4f7a68, roughness:0.45, metalness:0.55 })
  };
  // TEX.mat.concrete는 map 없는 재질이므로 map clone을 피하기 위한 표시
  TEX.mat.concrete._nomap = true; TEX.mat.concrete2._nomap = true;
  TEX.glowMat = new THREE.MeshBasicMaterial({ map: TEX.glow, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, color:0xffffff });
  TEX.lampGlowMat = new THREE.MeshBasicMaterial({ map: TEX.lampGlow, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, color:0xfff3d0 });
  TEX.shadowMat = new THREE.MeshBasicMaterial({ map: TEX.shadow, transparent:true, depthWrite:false, color:0x000000, opacity:0.55 });
  TEX.logoMat = new THREE.MeshBasicMaterial({ map: TEX.logo, transparent:true });
  TEX.btcMat = new THREE.MeshBasicMaterial({ map: TEX.btc, transparent:true });
  TEX.nightTex = { winA: TEX.winA_n, winB: TEX.winB_n, winC: TEX.winC_n, winD: TEX.winD_n, winE: TEX.winE_n, winF: TEX.winF_n, store: TEX.store_n };
  TEX.skyMat = makeSkyMaterial();
}

/* ---------------- 하늘 돔 셰이더 (3단 그라데이션 + 태양 글로우 + 흐르는 구름) ---------------- */
function makeSkyMaterial(){
  const low = !!window.__LOWGFX;
  const uniforms = {
    cTop:     { value: new THREE.Color(0x1f63b4) },
    cMid:     { value: new THREE.Color(0x63aee6) },
    cHor:     { value: new THREE.Color(0xdceff9) },
    cLow:     { value: new THREE.Color(0x93a89c) },
    sunDir:   { value: new THREE.Vector3(0.48, 0.78, 0.24).normalize() },
    sunCol:   { value: new THREE.Color(0xfff2d0) },
    uTime:    { value: 0 },
    uNight:   { value: 0 }
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: [
      'varying vec3 vDir;',
      'void main(){',
      '  vec4 wp = modelMatrix * vec4(position, 1.0);',
      '  vDir = normalize(wp.xyz - cameraPosition);',
      '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
      '}'
    ].join('\n'),
    fragmentShader: [
      'precision highp float;',
      'varying vec3 vDir;',
      'uniform vec3 cTop; uniform vec3 cMid; uniform vec3 cHor; uniform vec3 cLow;',
      'uniform vec3 sunDir; uniform vec3 sunCol; uniform float uTime; uniform float uNight;',
      'float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }',
      'float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);',
      '  return mix(mix(hash(i), hash(i+vec2(1.0,0.0)), f.x), mix(hash(i+vec2(0.0,1.0)), hash(i+vec2(1.0,1.0)), f.x), f.y); }',
      'float fbm(vec2 p){ float v = 0.0, a = 0.55; for (int i=0;i<4;i++){ v += a*noise(p); p = p*2.07 + vec2(13.7, 7.3); a *= 0.5; } return v; }',
      'void main(){',
      '  vec3 d = normalize(vDir);',
      '  float h = clamp(d.y, -0.25, 1.0);',
      '  vec3 col = mix(cHor, cMid, smoothstep(0.0, 0.30, h));',
      '  col = mix(col, cTop, smoothstep(0.24, 0.90, h));',
      '  if (h < 0.0) col = mix(cHor, cLow, smoothstep(0.0, -0.18, h));',
      '  vec3 sd = normalize(sunDir);',
      '  float sdot = max(dot(d, sd), 0.0);',
      '  col += sunCol * (pow(sdot, 64.0) * 0.42 + pow(sdot, 9.0) * 0.16);',
      '  float disc = smoothstep(0.9990, 0.9996, sdot);',
      '  col = mix(col, sunCol * 1.25, disc);',
      '  if (uNight > 0.001 && d.y > 0.02){',
      '    vec2 sp = floor(d.xz / (d.y * 0.85 + 0.14) * 52.0);',
      '    float h1 = hash(sp);',
      '    float star = step(0.9935, h1) * (0.6 + 0.4 * sin(uTime * 2.2 + h1 * 90.0));',
      '    col += vec3(0.84, 0.90, 1.0) * star * uNight * smoothstep(0.03, 0.30, d.y);',
      '  }',
      (low ? '  gl_FragColor = vec4(col, 1.0);\n}' :
      ['  if (d.y > 0.015){',
      '    vec2 cp = d.xz / (d.y + 0.17) * 1.25 + vec2(uTime * 0.0045, uTime * 0.0022);',
      '    float n = fbm(cp * 1.45);',
      '    float n2 = noise(cp * 5.1 + 3.0);',
      '    float cl = smoothstep(0.50, 0.86, n * 0.82 + n2 * 0.26);',
      '    float fade = smoothstep(0.015, 0.22, d.y);',
      '    vec3 cc = mix(vec3(0.83,0.88,0.95), vec3(1.0,0.99,0.95), smoothstep(0.55, 0.95, n + n2*0.25));',
      '    cc *= mix(1.0, 0.20, uNight);',
      '    cc += sunCol * pow(sdot, 5.0) * 0.35 * (1.0 - uNight * 0.75);',
      '    col = mix(col, cc, cl * fade * 0.92);',
      '  }',
      '  gl_FragColor = vec4(col, 1.0);',
      '}'].join('\n'))
    ].join('\n')
  });
  mat.userData.uniforms = uniforms;
  TEX.skyUniforms = uniforms;
  return mat;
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
  /* 월드 크기 비례 UV를 가진 박스 (텍스처 스킨용: 이음매·리브가 월드 스케일로 이어짐) */
  skinBox(bucket, color, w,h,d, x,y,z, rx,ry,rz, uvScale, uOff, vOff){
    const s = uvScale || 0.42;
    const geo = new THREE.BoxGeometry(w,h,d);
    const uv = geo.attributes.uv;
    const dims = [[d,h],[d,h],[w,d],[w,d],[w,h],[w,h]];
    for (let f=0; f<6; f++){
      const su = dims[f][0]*s, sv = dims[f][1]*s;
      for (let k=0;k<4;k++){
        const i = f*4+k;
        uv.setXY(i, uv.getX(i)*su + (uOff||0), uv.getY(i)*sv + (vOff||0));
      }
    }
    uv.needsUpdate = true;
    _me.set(rx||0, ry||0, rz||0); _mq.setFromEuler(_me); _mv.set(x||0,y||0,z||0); _ms.set(1,1,1); _mm.compose(_mv,_mq,_ms);
    this.add(geo, bucket, color, _mm);
    geo.dispose();
    return this;
  }
  cyl(bucket, color, rt, rb, h, seg, x,y,z, rx,ry,rz){
    const geo = (seg === 10) ? G_CYL : new THREE.CylinderGeometry(1,1,1,seg);
    _me.set(rx||0, ry||0, rz||0); _mq.setFromEuler(_me); _mv.set(x||0,y||0,z||0); _ms.set(rt,h,rt);
    if (rb !== undefined && rb !== null && rb !== rt){ /* approximate taper via scale not needed */ }
    _mm.compose(_mv,_mq,_ms);
    this.add(geo, bucket, color, _mm);
    return this;
  }
  sph(bucket, color, r, x,y,z, sx,sy,sz){
    _me.set(0,0,0); _mq.identity(); _mv.set(x||0,y||0,z||0); _ms.set(r*(sx===undefined?1:sx), r*(sy===undefined?1:sy), r*(sz===undefined?1:sz)); _mm.compose(_mv,_mq,_ms);
    return this.add(G_SPH, bucket, color, _mm);
  }
  /* 임의의 지오메트리를 위치·스케일·회전으로 병합 */
  put(geo, bucket, color, x,y,z, sx,sy,sz, rx,ry,rz){
    _me.set(rx||0, ry||0, rz||0); _mq.setFromEuler(_me); _mv.set(x||0,y||0,z||0); _ms.set(sx||1,sy||1,sz||1); _mm.compose(_mv,_mq,_ms);
    this.add(geo, bucket, color, _mm);
    return this;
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
      mesh.userData.bucket = k;   // v3.7: 꾸미기 검증용 버킷 태그
      if (renderer && renderer.shadowMap.enabled && (k === 'matte' || k === 'metal' || k === 'gloss' || k === 'skin' || k === 'roofskin' || k === 'cabin')){ mesh.castShadow = true; mesh.receiveShadow = true; }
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
/* 임의의 폐곡선 단면(pts: [x,y] 배열, 시계방향/반시계 무관)을 z0..z1로 스윕 — 외부/내부 면 설정 가능 */
function sweepGeometry(pts, z0, z1, opts){
  opts = opts || {};
  const uScale = opts.uScale || 1, vScale = opts.vScale || 1;
  const pos = [], uv = [];
  let arc = 0;
  const flip = !!opts.flip, sw = !!opts.swapUV;
  const uvPush = (p, u, v) => { if (sw) p.push(v, u); else p.push(u, v); };
  for (let i=0;i<pts.length-1;i++){
    const A = pts[i], B = pts[i+1];
    const segLen = Math.hypot(B[0]-A[0], B[1]-A[1]);
    const u0 = arc / vScale + (opts.u0 || 0), u1 = (arc + segLen) / vScale + (opts.u0 || 0); arc += segLen;
    const aU = z0 / uScale, bU = z1 / uScale;
    if (!flip){
      pos.push(A[0],A[1],z0,  B[0],B[1],z1,  B[0],B[1],z0);
      uvPush(uv, u0, aU); uvPush(uv, u1, bU); uvPush(uv, u1, aU);
      pos.push(A[0],A[1],z0,  A[0],A[1],z1,  B[0],B[1],z1);
      uvPush(uv, u0, aU); uvPush(uv, u0, bU); uvPush(uv, u1, bU);
    } else {
      pos.push(A[0],A[1],z0,  B[0],B[1],z0,  B[0],B[1],z1);
      uvPush(uv, u0, aU); uvPush(uv, u1, aU); uvPush(uv, u1, bU);
      pos.push(A[0],A[1],z0,  B[0],B[1],z1,  A[0],A[1],z1);
      uvPush(uv, u0, aU); uvPush(uv, u1, bU); uvPush(uv, u0, bU);
    }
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
  // 소프트웨어 렌더러(검증 환경 등)에서는 자동 저부하 재질로 폴백 (window.__HQ=1 이면 강제 고품질 유지)
  window.__LOWGFX = !!(IS_SOFTWARE && !window.__HQ);

  // 2) 렌더러 옵션은 각각 try/catch — 구형 WebGL1/WebView에서 속성 하나가 예외를 내도 게임은 켜진다
  try { renderer.setPixelRatio(effectivePR()); } catch(e){ window.__prErr = String(e); }
  try { renderer.outputColorSpace = THREE.SRGBColorSpace; } catch(e){ window.__colorSpaceErr = String(e); }
  try { renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.04; } catch(e){ window.__toneMappingErr = String(e); }

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0xcfe6f2);
  scene.fog = new THREE.FogExp2(0xcfe6f2, 0.0016);

  camera = new THREE.PerspectiveCamera(70, 1, 0.08, 950);

  buildTextures();
  buildSharedMaterials();

  // 환경 반사 (금속 재질 반사를 위한 PMREM — 하늘·구름·태양·지상이 차체에 맺히게)
  try {
    if (typeof THREE.PMREMGenerator === 'function'){
      const envScene = new THREE.Scene();
      envScene.background = new THREE.Color(0x8fc4e8);
      const skyE = new THREE.Mesh(new THREE.SphereGeometry(50, 24, 14), new THREE.MeshBasicMaterial({ map:TEX.sky, side:THREE.BackSide }));
      envScene.add(skyE);
      const gndE = new THREE.Mesh(new THREE.PlaneGeometry(240,240), new THREE.MeshBasicMaterial({ color:0x4c5a50 }));
      gndE.rotation.x = -Math.PI / 2; gndE.position.y = -5; envScene.add(gndE);
      // 태양 원반
      const sunE = new THREE.Mesh(new THREE.SphereGeometry(3.2, 12, 8), new THREE.MeshBasicMaterial({ color:0xffffff }));
      sunE.position.set(16, 30, 9); envScene.add(sunE);
      const haloE = new THREE.Mesh(new THREE.SphereGeometry(7.5, 12, 8), new THREE.MeshBasicMaterial({ color:0xfff2cc, transparent:true, opacity:0.35 }));
      haloE.position.set(16, 30, 9); envScene.add(haloE);
      // 구름 띠 (하늘 반사에 흰 줄무늬)
      for (let i=0;i<9;i++){
        const b = new THREE.Mesh(G_BOX, new THREE.MeshBasicMaterial({ color:0xffffff }));
        const a = i * 0.7;
        b.position.set(Math.cos(a) * 26, 16 + (i % 3) * 4, Math.sin(a) * 26);
        b.scale.set(14 - (i % 3) * 2, 0.7, 4); b.lookAt(0, 16, 0); envScene.add(b);
        const b2 = new THREE.Mesh(G_BOX, new THREE.MeshBasicMaterial({ color:0xf4f8fc }));
        b2.position.set(Math.cos(a + 0.35) * 30, 21 + (i % 2) * 3, Math.sin(a + 0.35) * 30);
        b2.scale.set(10, 0.5, 3); envScene.add(b2);
      }
      // 먼 도시 실루엣(반사에 어두운 수직선)
      for (let i=0;i<10;i++){
        const b = new THREE.Mesh(G_BOX, new THREE.MeshBasicMaterial({ color:0x34424e }));
        const a = i * 0.63; b.position.set(Math.cos(a) * 38, 3, Math.sin(a) * 38); b.scale.set(3.5, 10 + (i % 4) * 5, 3.5); envScene.add(b);
      }
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envRT = pmrem.fromScene(envScene, 0.02);
      scene.environment = envRT.texture;
      pmrem.dispose();
    }
  } catch(e){ window.__pmremErr = String(e); }

  // 조명
  LIGHTS.hemi = new THREE.HemisphereLight(0xdcecff, 0x67766c, 1.30);
  scene.add(LIGHTS.hemi);
  LIGHTS.sun = new THREE.DirectionalLight(0xfff1d8, 2.75);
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
  // 하늘 돔 (카메라를 따라다님 — 셰이더 그라데이션 + 태양 + 구름)
  const sky = new THREE.Mesh(new THREE.SphereGeometry(720, 32, 16), TEX.skyMat);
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
  if (window.__LOWGFX) return 0.72;            // 소프트웨어 렌더러: 해상도도 낮춰 부드럽게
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
