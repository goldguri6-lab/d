/* ============================================================
   부산 메트로 2호선 v2.0 — CONFIG / DATA / STORE / SOUND
   (순수 Three.js 3D · 사진 에셋 0 · localStorage 키 100% 보존)
   ============================================================ */
'use strict';
window.__BM_VER = '3.8';
const $ = id => document.getElementById(id);
const clamp = (v,a,b)=> v<a?a:(v>b?b:v);
const lerp = (a,b,t)=> a+(b-a)*t;

/* ============================================================
   TRAIN DATA (v1.0과 동일)
   ============================================================ */
const TRAINS = {
  t2000:    { name:'2000호대 2917호', short:'2917호', price:0, maxKmh:90, accelMs:1.30, brakeMs:1.30, stopWin:1.0, coinBonus:1.0, cap:120, initOnboard:24, color:'#3CB44A',
              desc:'부산 2호선 기본 편성 · 스테인리스 초록 띠 · 균형형' },
  vexpress: { name:'2900 V-EXPRESS', short:'V-EXPRESS', price:250, maxKmh:125, accelMs:1.75, brakeMs:1.30, stopWin:1.0, coinBonus:1.0, cap:120, initOnboard:24, color:'#25D6A8',
              desc:'고속형 · 가속 +35% · 최고 125 km/h' },
  brakepro: { name:'BRAKE-PRO B2', short:'BRAKE-PRO', price:350, maxKmh:100, accelMs:1.30, brakeMs:2.02, stopWin:1.8, coinBonus:1.0, cap:120, initOnboard:24, color:'#4D8DFF',
              desc:'정밀 제동형 · 제동력 +55% · 정차 판정 범위 1.8배' },
  hyper:    { name:'BUSAN HYPER-2', short:'HYPER-2', price:600, maxKmh:140, accelMs:1.60, brakeMs:1.90, stopWin:1.3, coinBonus:1.25, cap:140, initOnboard:28, color:'#E8B93C',
              desc:'플래그십 급행 · 최고 140 km/h · 제동 +46% · 코인 +25%' },
  mug:      { name:'무궁화호', short:'무궁화호', price:-1, maxKmh:150, accelMs:1.35, brakeMs:1.45, stopWin:1.0, coinBonus:1.0, cap:90, initOnboard:30, color:'#D7352E',
              desc:'경부선 무궁화호 · 최고 150 km/h' },
  ktx:      { name:'ZZX-01 (Zzindo)', short:'ZZX-01', price:-1, maxKmh:300, accelMs:2.65, brakeMs:2.80, stopWin:1.0, coinBonus:1.0, cap:70, initOnboard:26, color:'#E84D8A',
              desc:'ZZINDO 오리지널 고속열차 · 최고 300 km/h' }
};
const SHOP_ORDER = ['t2000','vexpress','brakepro','hyper'];
/* v3.7 편성 길이 — 무궁화호 5량(EL8200+객차 4) / ZZX-01(KTX) 12량(동력차+객차 10+뒤 동력차) */
const TRAIN_CONSIST = { t2000:4, vexpress:4, brakepro:4, hyper:4, mug:5, ktx:12, freight:5 };
function consistCars(kindKey){ const n = TRAIN_CONSIST[kindKey]; return n || 4; }

/* ============================================================
   v3.7 꾸미기 상점 — 코인으로 사는 외관(도색·포인트 장식) / 실내(좌석·조명·소품)
   ============================================================ */
const COSMETICS = [
  { slot:'livery', group:'ext', name:'도색 테마', desc:'열차 전체 도색 — 외부·자유 시점에서 바로 보여요',
    items:[
      { id:'default',  name:'오리지널',           price:0,   desc:'열차 고유 도색 그대로', sw:['#c7ccd1','#9fe04c','#1f9a4a'] },
      { id:'gold',     name:'골드 에디션',        price:180, desc:'샴페인 골드 차체 + 브론즈 띠', sw:['#e7c775','#b8862b','#6e4b12'] },
      { id:'neonblue', name:'네온 블루',          price:140, desc:'아이스 화이트 + 일렉트릭 네온 블루', sw:['#dcefff','#17c8ff','#1352ff'] },
      { id:'emerald',  name:'에메랄드',           price:120, desc:'민트 화이트 + 에메랄드 그린', sw:['#dff5e8','#11c27a','#0b6b4a'] },
      { id:'midnight', name:'미드나잇 블랙&골드', price:240, desc:'카본 블랙 차체 + 골드 스트라이프', sw:['#242832','#d4af37','#f2dc8f'] }
    ] },
  { slot:'trim', group:'ext', name:'측면·지붕 포인트 장식', desc:'외관에 빛나는 포인트를 더해요',
    items:[
      { id:'none',       name:'기본',                  price:0,   desc:'추가 장식 없음', sw:['#2a3a34','#3a4a44'] },
      { id:'led',        name:'LED 언더글로우 라인',   price:150, desc:'측면·지붕 LED 네온 라인 + 하부 글로우', sw:['#00e5ff','#7df9ff'] },
      { id:'goldstripe', name:'골드 스트라이프 엠블럼', price:110, desc:'측면 골드 스트라이프 + 엠블럼', sw:['#d4af37','#fff0b8'] },
      { id:'spoiler',    name:'하이퍼 스포일러',        price:220, desc:'지붕 리어 윙 스포일러', sw:['#23272e','#e84d8a'] }
    ] },
  { slot:'seat', group:'int', name:'좌석 컬러·등급', desc:'객실 좌석을 고급스럽게 — 창문 너머로 보여요',
    items:[
      { id:'default',   name:'기본 시트',            price:0,   desc:'열차 고유 좌석 색', sw:['#2e6b57','#3a8770','#e4e8ea'] },
      { id:'vip',       name:'레드 VIP 벨벳',        price:90,  desc:'짙은 레드 벨벳 시트 + 크림 헤드레스트', sw:['#7e1420','#c8202f','#f0d9b5'] },
      { id:'recliner',  name:'에메랄드 리클라이너',   price:130, desc:'에메랄드 그린 리클라이너 + 민트 헤드레스트', sw:['#0f6b4a','#18a874','#d8f3e3'] },
      { id:'first',     name:'샴페인 골드 퍼스트',    price:200, desc:'골드 퍼스트 클래스 시트', sw:['#9c7a35','#d8b967','#fff3d0'] }
    ] },
  { slot:'light', group:'int', name:'실내 조명 분위기', desc:'객실 천장등과 벽 색을 바꿔요',
    items:[
      { id:'default', name:'기본 화이트',         price:0,   desc:'밝은 화이트 형광등', sw:['#fffbe8','#fff4d8','#e2e9ee'] },
      { id:'amber',   name:'따뜻한 앰버',         price:60,  desc:'노을빛 앰버 조명 + 크림 벽', sw:['#ffc36b','#ffd9a0','#f5e7cf'] },
      { id:'cyan',    name:'사이버 블루',         price:80,  desc:'차가운 사이버 블루 + 아이스 벽', sw:['#74e4ff','#a8f0ff','#dceef5'] },
      { id:'sakura',  name:'체리블라썸 핑크',     price:100, desc:'벚꽃 핑크 조명 + 블러시 벽', sw:['#ff9ecb','#ffc4de','#f6e3ea'] }
    ] },
  { slot:'prop', group:'int', name:'객실 추가 소품', desc:'객실 안에 소품을 들여요',
    items:[
      { id:'none',    name:'없음',                        price:0,   desc:'추가 소품 없음', sw:['#2a3a34','#3a4a44'] },
      { id:'cafe',    name:'미니 테이블 · 카페 컵',        price:70,  desc:'좌석 옆 미니 테이블과 커피 컵', sw:['#d9c7a3','#f8f6ef','#6b3f22'] },
      { id:'moodled', name:'천장 LED 무드등 · 행선지 전광판', price:120, desc:'천장 무드 LED + 행선지 LED 전광판', sw:['#9fe8ff','#ffffff','#0d1114'] },
      { id:'garden',  name:'소형 화분 · 커튼',             price:90,  desc:'객실 화분과 창문 커튼', sw:['#3f9458','#9c5a3c','#f3e9d2'] }
    ] }
];
const COS_FREE = { livery:'default', trim:'none', seat:'default', light:'default', prop:'none' };
function cosSlot(slot){ for (let i = 0; i < COSMETICS.length; i++) if (COSMETICS[i].slot === slot) return COSMETICS[i]; return null; }
function cosItem(slot, id){ const s = cosSlot(slot); if (!s) return null; for (let i = 0; i < s.items.length; i++) if (s.items[i].id === id) return s.items[i]; return null; }
function isCosFree(slot, id){ return COS_FREE[slot] === id; }
function loadCosState(){
  const owned = [];
  try {
    const a = JSON.parse(store.get('bm_cos_owned','[]'));
    if (Array.isArray(a)) for (const k of a){ if (typeof k === 'string'){ const i = k.indexOf(':'); if (i > 0){ const slot = k.slice(0, i), id = k.slice(i + 1); if (cosItem(slot, id) && !owned.includes(k)) owned.push(k); } } }
  } catch(e){}
  for (const slot in COS_FREE){ const k = slot + ':' + COS_FREE[slot]; if (!owned.includes(k)) owned.push(k); }
  const equip = Object.assign({}, COS_FREE);
  try {
    const e = JSON.parse(store.get('bm_cos_equip','{}'));
    if (e && typeof e === 'object') for (const slot in COS_FREE){ const id = e[slot]; if (typeof id === 'string' && cosItem(slot, id) && (isCosFree(slot, id) || owned.includes(slot + ':' + id))) equip[slot] = id; }
  } catch(e){}
  return { owned, equip };
}

/* ============================================================
   v3.8 특수 객차(객차 구성) — 일반 / 특실 · 카페 · 전망 라운지 · 패밀리
   기존 꾸미기 2키(bm_cos_owned/bm_cos_equip)는 그대로 두고 새 키 2개를 더 쓴다:
   bm_car_owned (배열) · bm_car_equip (문자열)
   ============================================================ */
const SPECIAL_CARS = [
  { id:'std',    name:'일반 객실',        price:0,   desc:'기본 좌석과 통로 — 모든 열차의 기본 객차', sw:['#2e6b57','#8a9299','#e8edf1'] },
  { id:'first',  name:'특실 · FIRST CLASS', price:180, desc:'골드 띠·특실 표식 · VIP 리클라이너 가죽 좌석 · 발받침·미니 테이블 · 따뜻한 무드등', sw:['#5a1d2a','#d9b45a','#f1dfb8'] },
  { id:'cafe',   name:'카페 칸 · CAFÉ',     price:160, desc:'CAFÉ 간판·어닝 · 카운터 바·에스프레소 머신·높은 바스툴·커피잔 · 펜던트 조명', sw:['#6b4226','#f3e6cc','#ffc46a'] },
  { id:'lounge', name:'전망 라운지',        price:220, desc:'파노라마 넓은 통창 · 마주 보는 라운지 소파 · 화분·러그·은은한 간접조명', sw:['#1d5a5a','#47968f','#9fe8e0'] },
  { id:'family', name:'패밀리 · 키즈',      price:140, desc:'파스텔 포인트 · 넓은 부스 테이블 · 놀이 소품', sw:['#ffb6d6','#9fd8ff','#ffe37a'] }
];
const CAR_FREE = 'std';
function specialCarItem(id){ for (let i = 0; i < SPECIAL_CARS.length; i++) if (SPECIAL_CARS[i].id === id) return SPECIAL_CARS[i]; return null; }
function isCarFree(id){ return id === CAR_FREE; }
function loadCarState(){
  const owned = [];
  try {
    const a = JSON.parse(store.get('bm_car_owned','[]'));
    if (Array.isArray(a)) for (const id of a){ if (typeof id === 'string' && specialCarItem(id) && !owned.includes(id)) owned.push(id); }
  } catch(e){}
  if (!owned.includes(CAR_FREE)) owned.unshift(CAR_FREE);
  let equip = CAR_FREE;
  try {
    const e = store.get('bm_car_equip','');
    const id = (typeof e === 'string' && e) ? e : '';
    if (id && specialCarItem(id) && (isCarFree(id) || owned.includes(id))) equip = id;
  } catch(e){}
  return { owned, equip };
}
const TIER_XP = [0, 300, 800];
const TIER_NAMES = ['', 'Lv.1 입문', 'Lv.2 중급', 'Lv.3 고급'];

/* 노선 데이터 (v1.0과 동일: 역·구간·승객·완주 보상) */
const ROUTES = [
  { id:'line2', tier:1, xpReq:0, name:'부산 2호선', sub:'서면 → 전포 → 수영 → 광안 → 해운대', trainKey:null, color:'#3CB44A',
    stations:[
      {ko:'서면', en:'Seomyeon', plat:'plat_under'}, {ko:'전포', en:'Jeonpo', plat:'plat_under'}, {ko:'수영', en:'Suyeong', plat:'plat_under'},
      {ko:'광안', en:'Gwangan', plat:'plat_over'}, {ko:'해운대', en:'Haeundae', plat:'plat_over'}
    ],
    wait:[0,10,15,20,14], alight:[0,0.30,0.34,0.32,1],
    sections:[
      { len:320, scene:'tunnel', limit:60, passes:[0.62] },
      { len:400, scene:'tunnel', limit:60, passes:[0.55] },
      { len:520, scene:'tunnel', limit:70, passes:[0.42], mix:[[0,0.22,'tunnel'],[0.22,0.78,'bridge_river'],[0.78,1,'city']] },
      { len:470, scene:'street', limit:70, passes:[0.5] }
    ],
    complete:{ coins:150, xp:120 }, label:'도시철도 2호선' },
  { id:'mug', tier:2, xpReq:300, name:'경부선 무궁화호', sub:'물금 → 삼랑진 → 밀양 → 청도 → 동대구', trainKey:'mug', color:'#D7352E',
    stations:[
      {ko:'물금', en:'Mulgeum', plat:'plat_country'}, {ko:'삼랑진', en:'Samrangjin', plat:'plat_country'}, {ko:'밀양', en:'Miryang', plat:'plat_country'},
      {ko:'청도', en:'Cheongdo', plat:'plat_country'}, {ko:'동대구', en:'Dongdaegu', plat:'plat_country'}
    ],
    wait:[0,12,16,9,15], alight:[0,0.25,0.30,0.28,1],
    sections:[
      { len:1250, scene:'country', limit:120, passes:[0.55] },
      { len:1500, scene:'country', limit:130, passes:[0.16], mix:[[0,0.36,'bridge'],[0.36,1,'country']] },
      { len:1400, scene:'country', limit:140, passes:[0.5,0.85] },
      { len:1300, scene:'country', limit:120, passes:[0.35,0.8], mix:[[0,0.55,'country'],[0.55,1,'city']] }
    ],
    complete:{ coins:200, xp:250 }, label:'일반열차 무궁화호' },
  { id:'ktx', tier:3, xpReq:800, name:'경부 고속선 ZZX-01', sub:'물금 → 밀양 → 동대구', trainKey:'ktx', color:'#E84D8A',
    stations:[
      {ko:'물금', en:'Mulgeum', plat:'plat_country'}, {ko:'밀양', en:'Miryang', plat:'plat_country'}, {ko:'동대구', en:'Dongdaegu', plat:'plat_country'}
    ],
    wait:[0,20,24], alight:[0,0.40,1],
    sections:[
      { len:2800, scene:'ktxway', limit:280, passes:[0.38,0.78] },
      { len:2600, scene:'ktxway', limit:300, passes:[0.3,0.62], mix:[[0,0.70,'ktxway'],[0.70,1,'city']] }
    ],
    complete:{ coins:300, xp:300 }, label:'초고속열차 ZZX-01' }
];

/* ============================================================
   PERSISTENT STORE (v1.0 개별 키 그대로)
   ============================================================ */
const store = {
  get(k, d){ try { const v = localStorage.getItem(k); return v === null ? d : v; } catch(e){ return d; } },
  set(k, v){ try { localStorage.setItem(k, String(v)); } catch(e){} }
};
function tierForXp(xp){ return xp >= TIER_XP[2] ? 3 : (xp >= TIER_XP[1] ? 2 : 1); }
const M = {
  coins: Math.max(0, parseInt(store.get('bm_coins','0'),10) || 0),
  xp: Math.max(0, parseInt(store.get('bm_xp','0'),10) || 0),
  owned: (() => { try { const a = JSON.parse(store.get('bm_owned_trains','["t2000"]')); return Array.isArray(a) && a.length ? a.filter(x => TRAINS[x]) : ['t2000']; } catch(e){ return ['t2000']; } })(),
  active: store.get('bm_active_train','t2000'),
  best: Math.max(0, parseInt(store.get('bm_best_score','0'),10) || 0),
  runs: Math.max(0, parseInt(store.get('bm_runs','0'),10) || 0),
  totalPax: Math.max(0, parseInt(store.get('bm_total_passengers','0'),10) || 0),
  tutDone: store.get('bm_tutorial_done','0') === '1',
  cos: loadCosState(),
  car: loadCarState(),
  tier: 1
};
M.tier = tierForXp(M.xp);
if (!M.owned.includes('t2000')) M.owned.unshift('t2000');
if (!TRAINS[M.active] || !M.owned.includes(M.active)) M.active = 't2000';

/* ============================================================
   SOUND (Web Audio synthesis — v1.0 그대로)
   ============================================================ */
const Sound = {
  ctx:null, master:null, muted:false, ready:false, vf:{}, noise:null, rumbleGain:null,
  init(){
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    try {
      const c = new AC(); this.ctx = c;
      this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : 0.85; this.master.connect(c.destination);
      const len = Math.floor(c.sampleRate * 1.5); const buf = c.createBuffer(1, len, c.sampleRate); const d = buf.getChannelData(0);
      for (let i=0;i<len;i++) d[i] = Math.random()*2 - 1; this.noise = buf;
      const g = c.createGain(); g.gain.value = 0; g.connect(this.master);
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 220; f.Q.value = 2.2; f.connect(g);
      const o1 = c.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 60; o1.connect(f);
      const o2 = c.createOscillator(); o2.type = 'square'; o2.frequency.value = 120; const g2 = c.createGain(); g2.gain.value = 0.32; o2.connect(g2); g2.connect(f);
      o1.start(); o2.start(); this.vf = { g, f, o1, o2 };
      const src = c.createBufferSource(); src.buffer = buf; src.loop = true;
      const lf = c.createBiquadFilter(); lf.type = 'lowpass'; lf.frequency.value = 110;
      const rg = c.createGain(); rg.gain.value = 0; src.connect(lf); lf.connect(rg); rg.connect(this.master); src.start();
      this.rumbleGain = rg; this.ready = true;
      const unlock = () => { this.resume(); };
      window.addEventListener('pointerdown', unlock, { passive:true });
      window.addEventListener('keydown', unlock);
    } catch(e){ this.ready = false; }
  },
  resume(){ if (this.ctx && this.ctx.state === 'suspended') { try { this.ctx.resume(); } catch(e){} } },
  setMuted(m){ this.muted = !!m; if (this.master) this.master.gain.value = this.muted ? 0 : 0.85; },
  update(sr, power, bridge){
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    const base = 42 + sr*330 + power*95;
    const gain = sr > 0.01 ? (0.018 + 0.075*power + 0.03*sr) : 0;
    this.vf.o1.frequency.setTargetAtTime(base, t, 0.08);
    this.vf.o2.frequency.setTargetAtTime(base*2.01 + 6, t, 0.08);
    this.vf.f.frequency.setTargetAtTime(180 + sr*900 + power*500, t, 0.08);
    this.vf.g.gain.setTargetAtTime(gain, t, 0.1);
    this.rumbleGain.gain.setTargetAtTime(clamp(sr*0.10 + (bridge ? 0.05 + sr*0.07 : 0), 0, 0.24), t, 0.15);
  },
  _env(g, peak, a, d, t0){ const p = g.gain; p.cancelScheduledValues(t0); p.setValueAtTime(0.0001, t0); p.exponentialRampToValueAtTime(Math.max(0.001, peak), t0 + a); p.exponentialRampToValueAtTime(0.0001, t0 + a + d); },
  blip(freq, dur, type='sine', vol=0.2, delay=0){
    if (!this.ready) return; const c = this.ctx, t = c.currentTime + delay;
    const o = c.createOscillator(); o.type = type; o.frequency.value = freq;
    const g = c.createGain(); o.connect(g); g.connect(this.master);
    this._env(g, vol, 0.015, dur, t); o.start(t); o.stop(t + dur + 0.12);
  },
  noiseBurst(type, f0, f1, dur, vol, delay=0, q=1){
    if (!this.ready) return; const c = this.ctx, t = c.currentTime + delay;
    const s = c.createBufferSource(); s.buffer = this.noise;
    const f = c.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(Math.max(20,f0), t); f.frequency.exponentialRampToValueAtTime(Math.max(20,f1), t + dur);
    const g = c.createGain(); s.connect(f); f.connect(g); g.connect(this.master);
    this._env(g, vol, 0.02, dur, t); s.start(t); s.stop(t + dur + 0.25);
  },
  clack(v){ const k = clamp(v, 0.2, 1); this.noiseBurst('bandpass', 1100, 700, 0.07, 0.20*k, 0, 1.4); this.blip(72, 0.09, 'sine', 0.22*k); },
  hiss(v){ this.noiseBurst('highpass', 2600, 1200, 0.55, 0.16*clamp(v, 0.3, 1), 0, 0.7); },
  /* 기적 2종: 단적(짧은 탭 0.32초) / 장적(길게 누르기 1.9초) */
  horn(dur){
    if (!this.ready) return; const c = this.ctx, t = c.currentTime;
    const hold = dur === undefined ? 0.34 : dur; const tail = hold > 0.9 ? 0.5 : 0.24; const total = hold + tail;
    [311, 370, 466].forEach((f, i) => {
      const o = c.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(f*0.93, t); o.frequency.linearRampToValueAtTime(f, t + 0.07);
      o.frequency.setValueAtTime(f, t + hold); o.frequency.linearRampToValueAtTime(f*0.95, t + total);
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1750;
      const g = c.createGain(); o.connect(lp); lp.connect(g); g.connect(this.master);
      const pk = i === 2 ? 0.06 : 0.14;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(pk, t + 0.035); g.gain.setValueAtTime(pk, t + hold); g.gain.exponentialRampToValueAtTime(0.0001, t + total);
      o.start(t); o.stop(t + total + 0.06);
    });
  },
  chime(close){ const n = close ? [784, 622] : [622, 784]; n.forEach((f, i) => this.blip(f, 0.32, 'triangle', 0.22, i*0.22)); },
  /* 도어 차임벨 — 한국 지하철 '딩-동-댕-동' 4음 + 닫힘 경고음 */
  doorChime(close){
    const notes = close ? [784, 698, 659, 587] : [587, 659, 698, 784];
    notes.forEach((f, i) => { this.blip(f, 0.26, 'triangle', 0.18, i * 0.17); this.blip(f * 2, 0.16, 'sine', 0.05, i * 0.17); });
    if (close){ for (let k = 0; k < 3; k++) this.blip(1040, 0.08, 'square', 0.045, 0.74 + k * 0.16); }
  },
  /* 역 안내방송 딩동~ 차임 */
  announceChime(){
    [659.25, 523.25].forEach((f, i) => { this.blip(f, 0.55, 'sine', 0.16, i * 0.34); this.blip(f * 2, 0.36, 'triangle', 0.05, i * 0.34); });
    this.blip(392, 0.7, 'sine', 0.06, 0.68);
  },
  /* 레일 이음매 덜컹-덜컹 (2연타, 속도 비례) */
  joint(v, boost){
    const k = clamp(v, 0.25, 1) * (boost ? 1.45 : 1);
    this.noiseBurst('bandpass', 900, 480, 0.075, Math.min(0.34, 0.2 * k), 0, 1.2);
    this.blip(64, 0.085, 'sine', Math.min(0.4, 0.24 * k));
    this.noiseBurst('bandpass', 780, 420, 0.065, Math.min(0.3, 0.17 * k), 0.095, 1.2);
    this.blip(58, 0.075, 'sine', Math.min(0.36, 0.2 * k), 0.095);
  },
  /* ATS 경보음 삐비빅! */
  atsBeep(){
    for (let k = 0; k < 2; k++){ this.blip(1320, 0.11, 'square', 0.09, k * 0.2); this.blip(1760, 0.11, 'square', 0.09, k * 0.2); }
  },
  /* 철도 건널목 경종 땡-땡-땡 */
  crossBell(){
    for (let k = 0; k < 3; k++){ this.blip(1180, 0.075, 'square', 0.055, k * 0.115); this.blip(1560, 0.06, 'triangle', 0.05, k * 0.115); }
  },
  spark(){ this.noiseBurst('highpass', 3200, 5200, 0.06, 0.05, 0, 0.8); this.blip(2200, 0.04, 'sawtooth', 0.035); },
  doorSlide(open){ this.noiseBurst('bandpass', open ? 500 : 900, open ? 1100 : 350, 0.5, 0.14, 0.05, 0.9); },
  fanfare(){ [523, 659, 784, 1046].forEach((f, i) => this.blip(f, 0.28, 'triangle', 0.22, i*0.11)); },
  coin(){ this.blip(1320, 0.09, 'sine', 0.2); this.blip(1760, 0.16, 'sine', 0.18, 0.07); },
  levelup(){ [523, 659, 784, 1046, 1318].forEach((f, i) => this.blip(f, 0.3, 'square', 0.09, i*0.1)); },
  whoosh(){ this.noiseBurst('bandpass', 420, 2400, 0.8, 0.42, 0, 0.8); this.noiseBurst('bandpass', 2400, 320, 0.9, 0.36, 0.55, 0.8); },
  honkBonus(){ this.blip(660, 0.12, 'triangle', 0.18); this.blip(880, 0.18, 'triangle', 0.16, 0.09); },
  /* v3.6 마스콘 레버 노치 틱/클릭 — 가속(P)은 경쾌한 딱, 중립(N)은 톡, 제동(B/EB)은 묵직한 철컥 */
  /* ============================================================
     v3.8 고정(CAMHOLD) 카메라 옆을 열차가 빠르게 지나갈 때 — WebAudio 프로시저럴 바람 소리
     앞머리 whoosh → 객차 1칸 통과할 때마다 car-by-car wind pulse(4량/5량/12량 실제 차량 경계 연동) → 뒷꼬리 잔향 페이드
     음소거 · 비고정 모드 · 정지(|vel|<1.5 m/s) 에서는 절대 재생/기록하지 않는다.
     ============================================================ */
  passStats: { enabled:false, active:false, fronts:0, tails:0, cars:[], events:[], scheduled:0, lastSpeed:0 },
  _pass: { prev:null, key:'' },
  passReset(){
    this.passStats = { enabled:false, active:false, fronts:0, tails:0, cars:[], events:[], scheduled:0, lastSpeed:0 };
    this._pass = { prev:null, key:'' };
  },
  passState(){
    const s = this.passStats;
    return { enabled: s.enabled, active: s.active, fronts: s.fronts, tails: s.tails, cars: s.cars.slice(), events: s.events.slice(-28), scheduled: s.scheduled, lastSpeed: s.lastSpeed };
  },
  passByUpdate(){
    const st = this.passStats;
    const camHoldOn = (typeof CAMHOLD !== 'undefined') && CAMHOLD.on;
    const inGame = (typeof S !== 'undefined') && S.screen === 'game' && (typeof G !== 'undefined') && !!G.route && !G.paused && !G.hold;
    const tr = (typeof WORLD !== 'undefined' && WORLD && WORLD.train) ? WORLD.train : null;
    const sp = (typeof G !== 'undefined') ? Math.abs(G.vel || 0) : 0;
    const ok = camHoldOn && inGame && !!tr && tr.nCars > 0 && !!camera && !this.muted && sp >= 1.5;
    st.enabled = !!ok;
    if (!ok){ this._pass.prev = null; st.active = false; return; }
    const L = (typeof TRAIN_CAR_LEN !== 'undefined') ? TRAIN_CAR_LEN : 18;
    const n = tr.nCars, total = n * L;
    const cur = G.pos - camera.position.z;       // 열차 앞머리(로컬 0)가 고정 카메라 z 를 지난 거리
    const key = (tr.kind || tr.style || '') + '|' + n;
    const p = this._pass;
    if (p.prev === null || p.key !== key){ p.prev = cur; p.key = key; st.active = (cur >= 0 && cur <= total); return; }
    const prev = p.prev, step = cur - prev;
    if (Math.abs(step) > 30){ p.prev = cur; st.active = (cur >= 0 && cur <= total); return; }   // 텔레포트 등 큰 점프 무시
    const sr = clamp(sp / 80, 0, 1);             // 속도 비례 — 빠를수록 짧고 높고 세게
    const dirFwd = step > 0;
    const crossed = thr => (prev < thr && cur >= thr) ? 1 : ((prev > thr && cur <= thr) ? -1 : 0);
    // 1) 앞머리 통과 — 강한 도플러 바람 휙
    if (crossed(0) !== 0){
      st.fronts++; st.active = true;
      this._passWhoosh('front', { sr, dur: clamp(0.62 - sr * 0.36, 0.20, 0.66), f0: 240 + sr * 240, f1: 1500 + sr * 1500, f2: 420 + sr * 320, vol: 0.34 + sr * 0.26, pan0: dirFwd ? -0.75 : 0.75, pan1: dirFwd ? 0.75 : -0.75 });
      st.events.push({ type:'front', car:-1, thr:0, speed:+sp.toFixed(1), dur:+(clamp(0.62 - sr * 0.36, 0.20, 0.66)).toFixed(2) });
    }
    // 2) 객차 1칸이 카메라를 통과할 때마다 (차량 중심 thr = (i+0.5)*18m) — 리듬감 있는 car-by-car wind pulse
    for (let i = 0; i < n; i++){
      const thr = (i + 0.5) * L;
      if (crossed(thr) !== 0){
        st.cars.push(i); st.active = true;
        const dur = clamp(0.42 - sr * 0.27, 0.12, 0.44);
        this._passWhoosh('car', { sr, car: i, dur, f0: 320 + sr * 420, f1: 1500 + sr * 1700, f2: 520 + sr * 520, vol: 0.20 + sr * 0.20, pan0: dirFwd ? -0.65 : 0.65, pan1: dirFwd ? 0.65 : -0.65 });
        st.events.push({ type:'car', car:i, thr:thr, speed:+sp.toFixed(1), dur:+dur.toFixed(2) });
      }
    }
    // 3) 뒷꼬리 통과 — 멀어지며 잔향 페이드 아웃
    if (crossed(total) !== 0){
      st.tails++; st.active = false;
      this._passWhoosh('tail', { sr, dur: clamp(0.85 - sr * 0.30, 0.45, 0.9), f0: 520 + sr * 500, f1: 800 + sr * 500, f2: 130 + sr * 80, vol: 0.26 + sr * 0.18, pan0: dirFwd ? 0.65 : -0.65, pan1: dirFwd ? -0.85 : 0.85 });
      st.events.push({ type:'tail', car:-1, thr:total, speed:+sp.toFixed(1), dur:+(clamp(0.85 - sr * 0.30, 0.45, 0.9)).toFixed(2) });
      if (st.events.length > 80) st.events.splice(0, st.events.length - 80);
    }
    p.prev = cur;
    st.active = (cur > 0 && cur < total);
    st.lastSpeed = +sp.toFixed(2);
  },
  _passWhoosh(type, o){
    const st = this.passStats;
    if (!this.ready || !this.ctx || !this.master || this.muted) return;
    const c = this.ctx, t0 = c.currentTime + 0.01, dur = o.dur;
    const src = c.createBufferSource(); src.buffer = this.noise; src.loop = true;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = type === 'front' ? 0.9 : (type === 'tail' ? 0.7 : 1.25);
    bp.frequency.setValueAtTime(Math.max(40, o.f0), t0);
    bp.frequency.exponentialRampToValueAtTime(Math.max(60, o.f1), t0 + dur * 0.42);
    bp.frequency.exponentialRampToValueAtTime(Math.max(40, o.f2), t0 + dur);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass';
    lp.frequency.setValueAtTime(Math.min(16000, o.f1 * 2.4), t0);
    lp.frequency.exponentialRampToValueAtTime(Math.max(80, o.f2 * 1.5), t0 + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.001, o.vol), t0 + dur * (type === 'tail' ? 0.16 : 0.34));
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, o.vol * (type === 'tail' ? 0.02 : 0.28)), t0 + dur * 0.78);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    const osc = c.createOscillator(); osc.type = 'sine';
    const fHi = o.f0 * 1.6, fLo = Math.max(40, o.f2 * 0.7);
    osc.frequency.setValueAtTime(fHi, t0);
    osc.frequency.exponentialRampToValueAtTime(fHi * 1.12, t0 + dur * 0.38);
    osc.frequency.exponentialRampToValueAtTime(fLo, t0 + dur);
    const og = c.createGain();
    og.gain.setValueAtTime(0.0001, t0);
    og.gain.exponentialRampToValueAtTime(Math.max(0.001, o.vol * 0.22), t0 + dur * 0.32);
    og.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(bp); bp.connect(lp); lp.connect(g); osc.connect(og);
    if (c.createStereoPanner){
      const pn = c.createStereoPanner();
      pn.pan.setValueAtTime(o.pan0 || 0, t0); pn.pan.linearRampToValueAtTime(o.pan1 || 0, t0 + dur);
      g.connect(pn); og.connect(pn); pn.connect(this.master);
    } else { g.connect(this.master); og.connect(this.master); }
    src.start(t0); src.stop(t0 + dur + 0.05); osc.start(t0); osc.stop(t0 + dur + 0.05);
    st.scheduled++;
  },
  leverTick(i, prev){
    if (!this.ready) return;
    const kind = i >= 6 ? 'P' : (i <= 4 ? (i === 0 ? 'EB' : 'B') : 'N');
    const up = prev === undefined ? true : i > prev;
    if (kind === 'P'){
      this.blip(500 + i * 44, 0.045, 'square', 0.05);
      this.blip(1100 + i * 70, 0.03, 'triangle', 0.04, 0.012);
      this.noiseBurst('bandpass', 2200, 1500, 0.028, 0.055, 0, 1.4);
    } else if (kind === 'N'){
      this.blip(330, 0.055, 'triangle', 0.07);
      this.noiseBurst('bandpass', 1200, 900, 0.03, 0.05, 0, 1.2);
    } else {
      const f = kind === 'EB' ? 170 : 220;
      this.blip(f, 0.065, 'square', 0.065);
      this.blip(f * 2, 0.035, 'triangle', 0.04, 0.01);
      this.noiseBurst('bandpass', 760, 380, 0.05, 0.08, 0, 1.1);
      if (kind === 'EB') this.noiseBurst('highpass', 2600, 1200, 0.18, 0.07, 0.03, 0.8);
    }
  }
};

/* ============================================================
   SESSION STATE
   ============================================================ */
const S = { screen:'title', selRoute:'line2' };
const G = {
  screen:'title', routeId:'line2', route:null, secIdx:0, pos:0, vel:0, lever:5, rev:false,
  cam:'cab', camTrans:0, door:'closed', doorT:0, offset:0, atStation:false,
  aTotal:0, bTotal:0, alightDone:0, boardDone:0, agents:[], paxClock:0, onboard:0, boardAnnounced:false,
  stopEval:null, stopEvals:[], runCoins:0, runXp:0, runPax:0,
  passFlags:[], passing:null, paused:false, time:0, clackIdx:0, overspeedT:0, hornFlash:0, shake:0, interlockWarn:0,
  bannerT:0, bannerShown:false, stopAt:290, tut:{ active:false, step:0 }, speedRatio:0,
  hold:false, _dt:0.016, done:false,
  night:false, nightF:0, ats:{ active:false, type:'', t:0, beepT:0, cool:0, eb:false }, atsCount:0, redPass:0,
  freightChance:0.5, freightForce:null, crossingAlarm:0, announced:false, hornHold:false, hornHoldT:0
};
function activeTrain(){ const r = G.route; return TRAINS[r && r.trainKey ? r.trainKey : M.active]; }
function pendingLeft(){ return Math.max(0, (G.aTotal - G.alightDone) + (G.bTotal - G.boardDone)); }
function currentSceneKey(sec, frac){
  if (sec.mix){ for (let i = 0; i < sec.mix.length; i++){ const m = sec.mix[i]; if (frac >= m[0] && frac < m[1]) return m[2]; } return sec.mix[sec.mix.length - 1][2]; }
  return sec.scene;
}
