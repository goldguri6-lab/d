/* ============================================================
   부산 메트로 2호선 v2.0 — CONFIG / DATA / STORE / SOUND
   (순수 Three.js 3D · 사진 에셋 0 · localStorage 키 100% 보존)
   ============================================================ */
'use strict';
window.__BM_VER = '3.6';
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
