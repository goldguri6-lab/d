/* ============================================================
   GAME — UI · 운행 로직 · 물리 · 루프 · 검증 API (v2.0 3D)
   ============================================================ */
'use strict';

/* ============================================================
   TOAST / HUD helpers
   ============================================================ */
function toast(msg, cls){
  cls = cls || '';
  const box = $('toast'); if (!box) return;
  const el = document.createElement('div'); el.className = 'tmsg ' + cls; el.textContent = msg; box.appendChild(el);
  setTimeout(() => { try { el.remove(); } catch(e){} }, 2300);
  while (box.children.length > 3) box.firstChild.remove();
}
const hudCache = {};
function setTxt(id, v){ if (hudCache[id] !== v) { hudCache[id] = v; const el = $(id); if (el) el.textContent = v; } }

function addCoins(n){ if (!n) return; M.coins = Math.max(0, M.coins + n); store.set('bm_coins', M.coins); }
function addXp(n){
  if (!n) return; const prev = M.tier; M.xp = Math.max(0, M.xp + n); M.tier = tierForXp(M.xp);
  store.set('bm_xp', M.xp); store.set('bm_license_tier', M.tier);
  if (M.tier > prev){
    const r = ROUTES.find(x => x.tier === M.tier);
    setTimeout(() => { toast('🎖 면허 승급! ' + TIER_NAMES[M.tier] + ' 해금 — ' + (r ? r.name : ''), 'gold'); Sound.levelup(); }, 500);
  }
}

/* ============================================================
   TITLE / ROUTES / SHOP UI
   ============================================================ */
function updateTitle(){
  $('ttCoins').textContent = M.coins.toLocaleString();
  $('ttBest').textContent = M.best.toLocaleString();
  $('ttTier').textContent = 'Lv.' + M.tier;
  $('ttXp').textContent = M.xp.toLocaleString();
  const r = ROUTES.find(x => x.id === S.selRoute) || ROUTES[0];
  const locked = M.xp < r.xpReq;
  $('ttRouteName').textContent = r.name + (locked ? ' 🔒' : '');
  $('ttRouteSub').textContent = locked ? ('해금까지 XP ' + (r.xpReq - M.xp) + ' 남음') : (r.stations[0].ko + ' → ' + r.stations[r.stations.length - 1].ko);
  $('btnStart').textContent = locked ? '노선 선택 (잠김)' : ('운행 시작 · ' + r.name);
}
function buildRoutes(){
  $('licTier').textContent = TIER_NAMES[M.tier];
  const prevReq = TIER_XP[M.tier - 1];
  const nextReq = M.tier < 3 ? TIER_XP[M.tier] : null;
  if (nextReq){
    $('licXp').textContent = 'XP ' + M.xp + ' / ' + nextReq;
    $('licBar').style.width = clamp((M.xp - prevReq) / (nextReq - prevReq) * 100, 0, 100).toFixed(1) + '%';
    const nr = ROUTES.find(x => x.tier === M.tier + 1);
    $('licNote').textContent = '다음 면허 ' + TIER_NAMES[M.tier + 1] + '까지 ' + (nextReq - M.xp) + ' XP — 해금 노선: ' + (nr ? nr.name : '');
  } else {
    $('licXp').textContent = 'XP ' + M.xp + ' · MAX';
    $('licBar').style.width = '100%';
    $('licNote').textContent = '최고 면허 달성! 무궁화호와 ZZX-01을 모두 운전할 수 있어요.';
  }
  $('routeList').innerHTML = ROUTES.map(r => {
    const locked = M.xp < r.xpReq;
    const sel = S.selRoute === r.id;
    const trainName = r.trainKey ? (TRAINS[r.trainKey].name + ' · ') : '';
    const maxKmh = r.trainKey ? TRAINS[r.trainKey].maxKmh : TRAINS[M.active].maxKmh;
    const flags = locked ? ('🔒 XP ' + r.xpReq + ' 필요 · ' + (r.xpReq - M.xp) + ' 남음') : '해금 완료';
    return `<div class="rc ${sel ? 'sel' : ''} ${locked ? 'locked' : ''}" data-rc="${r.id}">
      <div class="rc-top"><span class="rc-tier">Lv.${r.tier}</span><span class="rc-name">${r.name}</span><span class="rc-flag ${locked ? 'lock' : ''}">${flags}</span></div>
      <div class="rc-train">${trainName}${r.label} · 최고 ${maxKmh} km/h</div>
      <div class="rc-chain">${r.stations.map(s => s.ko).join(' → ')}</div>
      <div class="rc-bot"><span class="rc-stat">구간 ${r.sections.length}개 · 총 ${r.sections.reduce((a, s) => a + s.len, 0).toLocaleString()} m · 완주 보너스 ${r.complete.coins} 🪙</span>
      <button class="rc-btn ${locked ? 'lock' : (sel ? 'selb' : '')}" data-rbtn="${r.id}">${locked ? '잠김' : (sel ? '선택됨' : '선택')}</button></div>
    </div>`;
  }).join('');
  $('routeList').querySelectorAll('[data-rc]').forEach(el => {
    el.addEventListener('click', () => {
      const r = ROUTES.find(x => x.id === el.dataset.rc); if (!r) return;
      if (M.xp < r.xpReq) { toast('🔒 ' + r.name + ' — 면허 ' + TIER_NAMES[r.tier] + ' (XP ' + r.xpReq + ' 필요)'); return; }
      S.selRoute = r.id; Sound.blip(880, 0.08, 'triangle', 0.1); buildRoutes(); updateTitle();
    });
  });
}

/* 차고 카드용 미니 3D 열차 일러스트 (캔버스 2D — 사진 아님) */
const SHOP_STYLE = {
  t2000: { body:'#c7ccd1', s1:'#9fe04c', s2:'#1f9a4a' },
  vexpress: { body:'#e9edf1', s1:'#2fe0b8', s2:'#0e8f77' },
  brakepro: { body:'#dde2e8', s1:'#4d8dff', s2:'#1b3f7a' },
  hyper: { body:'#ececef', s1:'#f0be3a', s2:'#2a2a30' }
};
function makeShopIcon(id){
  const c = document.createElement('canvas'); c.width = 300; c.height = 104;
  const g = c.getContext('2d'); const st = SHOP_STYLE[id] || SHOP_STYLE.t2000;
  g.fillStyle = '#0b1c14'; g.fillRect(0, 0, 300, 104);
  // 그림자
  g.fillStyle = 'rgba(0,0,0,0.45)'; g.beginPath(); g.ellipse(150, 92, 120, 8, 0, 0, 6.283); g.fill();
  // 차체
  const gr = g.createLinearGradient(0, 26, 0, 88); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.15, st.body); gr.addColorStop(0.85, st.body); gr.addColorStop(1, '#8a9198');
  g.fillStyle = gr; g.beginPath(); g.moveTo(38, 80); g.lineTo(44, 34); g.quadraticCurveTo(46, 24, 58, 24); g.lineTo(262, 24); g.quadraticCurveTo(276, 24, 278, 36); g.lineTo(282, 80); g.closePath(); g.fill();
  // 창문
  g.fillStyle = '#16242f'; for (let i = 0; i < 5; i++) g.fillRect(70 + i * 40, 38, 30, 22);
  // 출입문
  g.fillStyle = '#3a4249'; for (const x of [120, 200]) g.fillRect(x, 34, 22, 46);
  // 2줄 띠
  g.fillStyle = st.s1; g.fillRect(40, 68, 240, 5);
  g.fillStyle = st.s2; g.fillRect(40, 76, 240, 6);
  // 헤드라이트 · 스커트 · 바퀴
  g.fillStyle = '#fff2c4'; g.fillRect(260, 62, 12, 7); g.fillRect(260, 72, 12, 7);
  g.fillStyle = '#1b1d20'; g.fillRect(46, 80, 228, 6);
  for (const x of [82, 118, 190, 226]){ g.fillStyle = '#15171a'; g.beginPath(); g.arc(x, 86, 9, 0, 6.283); g.fill(); g.fillStyle = '#4a5258'; g.beginPath(); g.arc(x, 86, 4, 0, 6.283); g.fill(); }
  return c;
}
function buildShop(){
  $('shopCoins').textContent = M.coins.toLocaleString();
  $('shopActive').textContent = TRAINS[M.active].name;
  $('shopGrid').innerHTML = SHOP_ORDER.map(id => {
    const t = TRAINS[id]; const owned = M.owned.includes(id); const active = M.active === id; const afford = M.coins >= t.price;
    const chips = [`최고 ${t.maxKmh} km/h`, '가속 ' + (t.accelMs / 1.30).toFixed(2) + '×', '제동 ' + (t.brakeMs / 1.30).toFixed(2) + '×'];
    if (t.coinBonus > 1) chips.push('코인 +' + Math.round((t.coinBonus - 1) * 100) + '%');
    if (t.stopWin > 1) chips.push('판정 ×' + t.stopWin);
    let act = '';
    if (owned) act = active ? '<button class="tbtn on" disabled>장착 중</button>' : `<button class="tbtn" data-equip="${id}">장착</button>`;
    else act = `<button class="tbtn" data-buy="${id}" ${afford ? '' : 'disabled'}>${afford ? '구매' : '코인 부족'}</button>`;
    return `<div class="tc ${active ? 'active' : ''}" data-tc="${id}">
      <div class="tn">${t.name}</div>
      <div class="ti" data-icon="${id}"></div>
      <div class="td">${t.desc}</div>
      <div class="ts">${chips.map(c => `<span>${c}</span>`).join('')}</div>
      <div class="tb">${owned ? `<div class="tp own">${active ? '운행 중' : '보유'}</div>` : `<div class="tp">🪙 ${t.price}</div>`}${act}</div>
    </div>`;
  }).join('');
  $('shopGrid').querySelectorAll('[data-icon]').forEach(el => { el.appendChild(makeShopIcon(el.dataset.icon)); });
  $('shopGrid').querySelectorAll('[data-buy]').forEach(el => el.addEventListener('click', () => buyTrain(el.dataset.buy)));
  $('shopGrid').querySelectorAll('[data-equip]').forEach(el => el.addEventListener('click', () => equipTrain(el.dataset.equip)));
  // v3.7 꾸미기 탭 (열차 / 외관 꾸미기 / 실내 꾸미기)
  const tabs = document.querySelectorAll('#shopTabs [data-shop-tab]');
  tabs.forEach(b => b.classList.toggle('on', b.dataset.shopTab === SHOP_TAB));
  const isTrains = SHOP_TAB === 'trains';
  const isCar = SHOP_TAB === 'car';
  $('shopGrid').classList.toggle('hide', !isTrains);
  $('cosWrap').classList.toggle('hide', isTrains);
  if (!isTrains) buildCosPanel();
  $('shopNote').innerHTML = isTrains
    ? '무궁화호 · ZZX-01 (Zzindo)은 면허 Lv.2 / Lv.3를 딸면 「노선 · 면허」에서 운전할 수 있어요.'
    : (isCar
      ? '장착한 특수 객차는 <b>운행 시작</b>과 동시에 편성 중간 객차 1칸이 통째로 바뀌어요 · 자유 시점 옆면·창문 너머·출입문 시점에서 보여요'
      : '구매·장착한 꾸미기는 <b>운행 시작</b>과 동시에 3D 열차에 적용돼요 · 외부·자유 시점에서 외관, 출입문·옆 창문 너머로 실내가 보여요');
}
/* ---- v3.7 꾸미기 상점 로직 ---- */
let SHOP_TAB = 'trains';
function cosKey(slot, id){ return slot + ':' + id; }
function cosIsOwned(slot, id){ return isCosFree(slot, id) || !!(M.cos && M.cos.owned && M.cos.owned.includes(cosKey(slot, id))); }
function cosIsEquipped(slot, id){ return !!(M.cos && M.cos.equip && M.cos.equip[slot] === id); }
function saveCosState(){
  try { store.set('bm_cos_owned', JSON.stringify(M.cos.owned)); store.set('bm_cos_equip', JSON.stringify(M.cos.equip)); } catch(e){}
  try { if (typeof showTrainKey !== 'undefined') showTrainKey = null; } catch(e){}   // 타이틀 쇼케이스 재구축
}
function buildCosPanel(){
  if (SHOP_TAB === 'car'){ buildCarPanel(); return; }
  const group = SHOP_TAB === 'int' ? 'int' : 'ext';
  const slots = COSMETICS.filter(s => s.group === group);
  let h = '';
  for (const s of slots){
    h += `<div class="cos-sec" data-cos-sec="${s.slot}"><div class="cos-sec-h"><b>${s.name}</b><span>${s.desc}</span></div><div class="cos-grid">`;
    for (const it of s.items){
      const owned = cosIsOwned(s.slot, it.id), eq = cosIsEquipped(s.slot, it.id), afford = M.coins >= it.price;
      let btn;
      if (eq) btn = isCosFree(s.slot, it.id) ? '<button class="cbtn on" disabled>장착 중</button>' : `<button class="cbtn off" data-cos-unequip="${s.slot}">해제</button>`;
      else if (owned) btn = `<button class="cbtn" data-cos-equip="${cosKey(s.slot, it.id)}">장착</button>`;
      else btn = `<button class="cbtn" data-cos-buy="${cosKey(s.slot, it.id)}" ${afford ? '' : 'disabled'}>${afford ? '구매' : '코인 부족'}</button>`;
      const sw = (it.sw || []).map(c => `<i style="background:${c}"></i>`).join('');
      h += `<div class="cc ${eq ? 'eq' : ''}" data-cc="${cosKey(s.slot, it.id)}"><div class="cn">${it.name}</div><div class="csw">${sw}</div><div class="cd">${it.desc}</div><div class="cb">${owned ? `<div class="cp own">${eq ? '장착 중' : '보유'}</div>` : `<div class="cp">🪙 ${it.price}</div>`}${btn}</div></div>`;
    }
    h += '</div></div>';
  }
  $('cosWrap').innerHTML = h;
  $('cosWrap').querySelectorAll('[data-cos-buy]').forEach(el => el.addEventListener('click', () => buyCos(el.dataset.cosBuy)));
  $('cosWrap').querySelectorAll('[data-cos-equip]').forEach(el => el.addEventListener('click', () => equipCos(el.dataset.cosEquip)));
  $('cosWrap').querySelectorAll('[data-cos-unequip]').forEach(el => el.addEventListener('click', () => unequipCos(el.dataset.cosUnequip)));
}
function buyCos(key){
  const i = key.indexOf(':'); if (i < 0) return; const slot = key.slice(0, i), id = key.slice(i + 1);
  const it = cosItem(slot, id); if (!it) return;
  if (cosIsOwned(slot, id)) { equipCos(key); return; }
  if (M.coins < it.price){ toast('코인이 부족해요! (' + it.price + ' 🪙 필요)'); return; }
  M.coins -= it.price;
  if (!M.cos.owned.includes(cosKey(slot, id))) M.cos.owned.push(cosKey(slot, id));
  M.cos.equip[slot] = id;
  store.set('bm_coins', M.coins); saveCosState();
  Sound.coin(); Sound.fanfare(); toast('🎨 ' + it.name + ' 구매 완료! 바로 장착했어요', 'gold');
  buildShop(); updateTitle();
}
function equipCos(key){
  const i = key.indexOf(':'); if (i < 0) return; const slot = key.slice(0, i), id = key.slice(i + 1);
  const it = cosItem(slot, id); if (!it || !cosIsOwned(slot, id)) return;
  M.cos.equip[slot] = id; saveCosState();
  Sound.blip(880, 0.1, 'triangle', 0.14); toast('✨ ' + it.name + ' 장착 완료! 운행을 시작하면 3D 열차에 바로 보여요');
  buildShop(); updateTitle();
}
function unequipCos(slot){
  if (!cosSlot(slot)) return;
  M.cos.equip[slot] = COS_FREE[slot]; saveCosState();
  Sound.blip(620, 0.08, 'triangle', 0.12); toast('↩ ' + cosSlot(slot).name + ' — 기본으로 되돌렸어요');
  buildShop(); updateTitle();
}
/* ---- v3.8 특수 객차(객차 구성) 상점 로직 ---- */
function carIsOwned(id){ return isCarFree(id) || !!(M.car && M.car.owned && M.car.owned.includes(id)); }
function carIsEquipped(id){ return !!(M.car && M.car.equip === id); }
function saveCarState(){
  try { store.set('bm_car_owned', JSON.stringify(M.car.owned)); store.set('bm_car_equip', M.car.equip); } catch(e){}
  try { if (typeof showTrainKey !== 'undefined') showTrainKey = null; } catch(e){}
}
function buildCarPanel(){
  let h = `<div class="cos-sec" data-car-sec="car"><div class="cos-sec-h"><b>🚃 객차 구성 · 특수 객차</b><span>편성 중간 1칸이 통째로 바뀌어요</span></div><div class="cos-grid">`;
  for (const it of SPECIAL_CARS){
    const owned = carIsOwned(it.id), eq = carIsEquipped(it.id), afford = M.coins >= it.price;
    let btn;
    if (eq) btn = isCarFree(it.id) ? '<button class="cbtn on" disabled>장착 중</button>' : `<button class="cbtn off" data-car-unequip="1">해제</button>`;
    else if (owned) btn = `<button class="cbtn" data-car-equip="${it.id}">장착</button>`;
    else btn = `<button class="cbtn" data-car-buy="${it.id}" ${afford ? '' : 'disabled'}>${afford ? '구매' : '코인 부족'}</button>`;
    const sw = (it.sw || []).map(c => `<i style="background:${c}"></i>`).join('');
    h += `<div class="cc ${eq ? 'eq' : ''}" data-cc="car:${it.id}"><div class="cn">${it.name}</div><div class="csw">${sw}</div><div class="cd">${it.desc}</div><div class="cb">${owned ? `<div class="cp own">${eq ? '장착 중' : '보유'}</div>` : `<div class="cp">🪙 ${it.price}</div>`}${btn}</div></div>`;
  }
  h += '</div></div>';
  $('cosWrap').innerHTML = h;
  $('cosWrap').querySelectorAll('[data-car-buy]').forEach(el => el.addEventListener('click', () => buyCar(el.dataset.carBuy)));
  $('cosWrap').querySelectorAll('[data-car-equip]').forEach(el => el.addEventListener('click', () => equipCar(el.dataset.carEquip)));
  $('cosWrap').querySelectorAll('[data-car-unequip]').forEach(el => el.addEventListener('click', () => unequipCar()));
}
function buyCar(id){
  const it = specialCarItem(id); if (!it) return;
  if (carIsOwned(id)) { equipCar(id); return; }
  if (M.coins < it.price){ toast('코인이 부족해요! (' + it.price + ' 🪙 필요)'); return; }
  M.coins -= it.price;
  if (!M.car.owned.includes(id)) M.car.owned.push(id);
  M.car.equip = id;
  store.set('bm_coins', M.coins); saveCarState();
  Sound.coin(); Sound.fanfare(); toast('🚃 ' + it.name + ' 구매 완료! 바로 장착했어요', 'gold');
  buildShop(); updateTitle();
}
function equipCar(id){
  const it = specialCarItem(id); if (!it || !carIsOwned(id)) return;
  M.car.equip = id; saveCarState();
  Sound.blip(880, 0.1, 'triangle', 0.14); toast('🚃 ' + it.name + ' 장착 완료! 운행을 시작하면 중간 객차가 바뀌어요');
  buildShop(); updateTitle();
}
function unequipCar(){
  M.car.equip = CAR_FREE; saveCarState();
  Sound.blip(620, 0.08, 'triangle', 0.12); toast('↩ 객차 구성 — 일반 객실로 되돌렸어요');
  buildShop(); updateTitle();
}
function buyTrain(id){
  const t = TRAINS[id]; if (!t || M.owned.includes(id)) return;
  if (M.coins < t.price) { toast('코인이 부족해요! (' + t.price + ' 🪙 필요)'); return; }
  M.coins -= t.price; M.owned.push(id); M.active = id;
  store.set('bm_coins', M.coins); store.set('bm_owned_trains', JSON.stringify(M.owned)); store.set('bm_active_train', M.active);
  Sound.coin(); Sound.fanfare(); toast('🚆 ' + t.name + ' 구매 완료! 바로 장착했어요', 'gold');
  buildShop(); updateTitle(); buildRoutes();
}
function equipTrain(id){
  const t = TRAINS[id]; if (!t || !M.owned.includes(id)) return;
  M.active = id; store.set('bm_active_train', id); Sound.blip(880, 0.1, 'triangle', 0.14); toast('🚆 ' + t.name + ' 장착 완료!');
  buildShop(); updateTitle(); buildRoutes();
}
function setScreen(name){
  if (name !== 'game' && typeof CAMHOLD !== 'undefined' && CAMHOLD.on) camHoldToggle(false);   // v3.5: 메뉴·리셋 복귀 시 고정 자동 해제
  if (name !== 'title' && typeof CS !== 'undefined' && CS.active) CS.stop();   // v3.4: 컷신 밖 화면으로 전환 시 정리
  S.screen = name; G.screen = name;
  if (name !== 'game') hideSpotlight();
  $('scrTitle').classList.toggle('hide', name !== 'title');
  $('scrRoutes').classList.toggle('hide', name !== 'routes');
  $('scrShop').classList.toggle('hide', name !== 'shop');
  $('app').classList.toggle('ingame', name === 'game');
  if (name !== 'game'){ $('ovStop').classList.add('hide'); $('ovResult').classList.add('hide'); G.paused = false; }
  if (name === 'title'){ updateTitle(); }
  if (name === 'routes') buildRoutes();
  if (name === 'shop') buildShop();
  updateFreeBar();
  requestAnimationFrame(() => { try { resize3D(); } catch(e){} });
  hudCache.hSpd = null;
}

/* ============================================================
   LEVER / VIEW / TUTORIAL (UI)
   ============================================================ */
const LEVERS = ['EB','B4','B3','B2','B1','N','P1','P2','P3','P4'];
const LEVCLS = ['EB','B','B','B','B','N','P','P','P','P'];
const LEVER_DESC = ['비상제동','제동 4단 · 최대','제동 3단','제동 2단','제동 1단','중립 · 타행','가속 1단','가속 2단','가속 3단','가속 4단 · 최대'];
/* v3.6: 수직 마스콘 레일 — 노치 눈금 10칸 + 드래그/탭 가능한 손잡이(knob) */
function buildLadder(){
  const rail = $('ladder'); if (!rail) return;
  let h = '<div class="masc-range"><div class="masc-groove"></div>';
  for (let i = 0; i < LEVERS.length; i++) h += `<i class="ltick ${LEVCLS[i]}" data-i="${i}" style="bottom:${(i / 9 * 100).toFixed(3)}%"><b>${LEVERS[i]}</b></i>`;
  h += '<div class="masc-knob N" id="leverKnob"><b id="leverKnobTxt">N</b></div></div>';
  rail.innerHTML = h;
  updateLadder();
}
function updateLadder(){
  const rail = $('ladder'); if (!rail) return;
  const ticks = rail.querySelectorAll('.ltick');
  for (let i = 0; i < ticks.length; i++) ticks[i].classList.toggle('on', i === G.lever);
  const knob = $('leverKnob');
  if (knob){
    knob.style.bottom = (G.lever / 9 * 100).toFixed(3) + '%';
    const cls = LEVCLS[G.lever];
    knob.classList.remove('P', 'N', 'B', 'EB'); knob.classList.add(cls);
    const kt = $('leverKnobTxt'); if (kt && kt.textContent !== LEVERS[G.lever]) kt.textContent = LEVERS[G.lever];
    if (updateLadder._last !== undefined && updateLadder._last !== G.lever){
      knob.classList.remove('pop'); void knob.offsetWidth; knob.classList.add('pop');
      clearTimeout(updateLadder._pt); updateLadder._pt = setTimeout(() => { try { knob.classList.remove('pop'); } catch(e){} }, 190);
    }
    updateLadder._last = G.lever;
  }
  const rd = $('leverReadNotch'); if (rd && rd.textContent !== LEVERS[G.lever]) rd.textContent = LEVERS[G.lever];
  const rt = $('leverReadTxt'); if (rt && rt.textContent !== LEVER_DESC[G.lever]) rt.textContent = LEVER_DESC[G.lever];
  const rw = $('leverRead'); if (rw){ const c = 'lever-read ' + LEVCLS[G.lever]; if (rw.className !== c) rw.className = c; }
  const mc = $('masc'); if (mc && mc.dataset.kind !== LEVCLS[G.lever]) mc.dataset.kind = LEVCLS[G.lever];
  rail.setAttribute('aria-valuenow', String(G.lever));
  rail.setAttribute('aria-valuetext', LEVERS[G.lever] + ' · ' + LEVER_DESC[G.lever]);
}
function updateViewSeg(){
  $('viewSeg').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.cam === G.cam));
  $('stage').classList.toggle('free', G.cam === 'free');
  updateHoldUI();
}
function updateHoldUI(){
  const b = $('btnHold'); if (!b) return;
  const on = (typeof CAMHOLD !== 'undefined') && CAMHOLD.on;
  if (b._on !== on){
    b._on = on; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.textContent = on ? '고정 중' : '고정';
  }
  const tag = $('holdTag'); if (tag && tag._on !== on){ tag._on = on; tag.classList.toggle('hide', !on); }
  const stg = $('stage'); if (stg && stg._ho !== on){ stg._ho = on; stg.classList.toggle('hold-on', on); }
}
function updateFreeBar(){
  const bar = $('freeBar'); if (!bar) return;
  const show = (S.screen === 'game' && G.cam === 'free');
  bar.classList.toggle('hide', !show);
  const stg = $('stage'); if (stg) stg.classList.toggle('freebar-on', show);
  bar.querySelectorAll('button[data-free]').forEach(b => b.classList.toggle('on', b.dataset.free === FREE.preset));
  updateHoldUI();
}
const TUT_STEPS = [
  null,
  { t:'① 마스콘 레버로 가속하기', d:'오른쪽 레버를 위로 밀어 P1~P4로 올려 출발!', sel:'#masc', tip:'여기 레버를 위로 밀어 P1로 올려 보세요!' },
  { t:'② 시점 바꿔보기', d:'「외부」·「출입문」·「창문」·「자유」를 눌러 3D 시점을 바꿔보세요.', sel:'#viewSeg', tip:'여기를 눌러 시점을 바꿔 보세요!' },
  { t:'③ 브레이크로 정위치 정차', d:'역이 가까우면 레버를 아래로 당겨 B1~B4(또는 EB)로 세우세요.', sel:'#masc', tip:'여기 레버를 아래로 당겨 브레이크!' },
  { t:'④ 문 열고 손님 승하차 보기', d:'정차 완료! 반짝이는 「문 열기」를 누르고, 3D 손님이 내리고 타는 걸 보세요.', sel:'#btnDoorOpen', tip:'여기를 눌러 문을 여세요!' },
  { t:'⑤ 문 닫고 출발 → 코인 획득', d:'승하차가 끝나면 「문 닫기」! 정차 코인을 받고 차고에서 새 열차를 사요.', sel:'#btnDoorClose', tip:'여기를 눌러 문을 닫으세요!' }
];
/* v3.7: 4단계는 정차 전/후에 따라 안내가 바뀜 — 주행 중에는 아직 비활성인 「문 열기」가 아니라 브레이크 레버(#masc)를 비추고,
   역 정지선에 완전히 정차(G.atStation)하면 그때 「문 열기」를 환하게 비춘다 */
function tutStepDef(step){
  if (step === 4 && !G.atStation){
    const stopped = Math.abs(G.vel) < 0.25;
    const short = stopped && G.offset < -10;
    return { t: '④ 브레이크로 정지선에 세우기',
      d: short ? '역보다 조금 일찍 멈췄어요. 레버를 P로 올려 정지선까지 이동한 뒤 다시 브레이크!' : '레버를 B1~B4(또는 EB)로 계속 당겨 역 정지선에 세우세요. 정지선에 서면 「문 열기」가 켜져요!',
      sel: '#masc', tip: short ? '레버를 P로 올려 정지선까지 조금 더 이동하세요!' : '계속 브레이크를 잡아 역 정지선에 세워 주세요!' };
  }
  return TUT_STEPS[step];
}
function clearHl(){ document.querySelectorAll('.hl').forEach(el => el.classList.remove('hl')); }
function hideSpotlight(){ const sp = $('tutSpot'); if (sp) sp.classList.add('hide'); }
/* v3.6: 타깃 DOM 요소 주변만 환하게 비추는 스포트라이트 — resize·단계 전환·레이아웃 변화마다 rect 재계산 */
function updateSpotlight(){
  const sp = $('tutSpot'); if (!sp) return;
  const s = (G.tut.active && tutStepDef(G.tut.step)) || null;
  const target = s ? document.querySelector(s.sel) : null;
  if (!target){ sp.classList.add('hide'); return; }
  const r = target.getBoundingClientRect();
  if (r.width < 2 || r.height < 2 || r.bottom <= 0 || r.top >= window.innerHeight){ sp.classList.add('hide'); return; }
  sp.classList.remove('hide');
  const pad = 6;
  const x = Math.round(r.left - pad), y = Math.round(r.top - pad), w = Math.round(r.width + pad * 2), h = Math.round(r.height + pad * 2);
  const hole = $('spotHole'), ring = $('spotRing');
  hole.style.left = x + 'px'; hole.style.top = y + 'px'; hole.style.width = w + 'px'; hole.style.height = h + 'px';
  ring.style.left = x + 'px'; ring.style.top = y + 'px'; ring.style.width = w + 'px'; ring.style.height = h + 'px';
  const tip = $('spotTip'), ar = $('spotArrow');
  if (tip.textContent !== s.tip) tip.textContent = s.tip;
  const tw = tip.offsetWidth, th = tip.offsetHeight;
  const vw = window.innerWidth, vh = window.innerHeight;
  const cx = clamp(r.left + r.width / 2, 30, vw - 30);
  const tx = clamp(r.left + r.width / 2 - tw / 2, 6, Math.max(6, vw - tw - 6));
  let ty;
  if ((y - th - 30) >= 8){
    ty = y - th - 30; ar.className = 'down'; ar.style.top = (y - 21) + 'px';
  } else if ((y + h + 30 + th) <= vh - 8){
    ty = y + h + 30; ar.className = 'up'; ar.style.top = (y + h + 7) + 'px';
  } else {
    ty = Math.max(6, y - th - 12); ar.className = 'down'; ar.style.top = (y - 21) + 'px';
  }
  ar.style.left = Math.round(clamp(cx - 11, 8, vw - 30)) + 'px';
  tip.style.left = Math.round(tx) + 'px'; tip.style.top = Math.round(ty) + 'px';
  sp.dataset.step = String(G.tut.step); sp.dataset.sel = s.sel;
}
function renderTut(){
  const p = $('tutPanel'); clearHl();
  if (!G.tut.active) { p.classList.add('hide'); $('stage').classList.remove('tuton'); hideSpotlight(); return; }
  const s = tutStepDef(G.tut.step); if (!s) { p.classList.add('hide'); $('stage').classList.remove('tuton'); hideSpotlight(); return; }
  p.classList.remove('hide');
  $('stage').classList.add('tuton');
  p.innerHTML = `<div class="tut-num">${G.tut.step}</div><div class="tut-txt"><div class="tut-t">${s.t}</div><div class="tut-d">${s.d}</div></div><button class="tut-skip" id="tutSkip">건너뛰기</button>`;
  const sk = $('tutSkip'); if (sk) sk.addEventListener('click', tutorialSkip);
  $('stBanner').classList.add('off');
  updateSpotlight();
  requestAnimationFrame(() => { try { updateSpotlight(); } catch(e){} });
}
function tutorialEvent(type){
  if (!G.tut.active) return;
  let adv = false, msg = '좋아요! 다음 단계로';
  if (type === 'accel' && G.tut.step === 1) adv = true;
  else if (type === 'cam' && G.tut.step === 2 && G.cam !== 'cab') adv = true;
  else if (type === 'brake' && G.tut.step === 3) { adv = true; msg = '좋아요! 브레이크 작동!'; }   // v3.7: 레버를 B1~B4/EB로 내리면 즉시 반응·진행
  else if (type === 'stop' && G.tut.step === 3) adv = true;
  else if (type === 'boardsDone' && G.tut.step === 4) adv = true;
  else if (type === 'closed' && G.tut.step === 5) { tutorialComplete(); return; }
  if (adv){
    G.tut.step++; Sound.blip(988, 0.12, 'triangle', 0.14); toast(msg, msg === '좋아요! 다음 단계로' ? '' : 'gold');
    if (G.tut.step > 5) tutorialComplete(); else renderTut();
  }
}
function tutorialComplete(){
  if (!G.tut.active) return;
  G.tut.active = false; M.tutDone = true; store.set('bm_tutorial_done', '1'); clearHl(); $('tutPanel').classList.add('hide'); $('stage').classList.remove('tuton'); hideSpotlight();
  toast('🎓 튜토리얼 완료! 차고에서 새 열차를 살 수 있어요', 'gold'); Sound.fanfare();
}
function tutorialSkip(){
  G.tut.active = false; M.tutDone = true; store.set('bm_tutorial_done', '1'); clearHl(); $('tutPanel').classList.add('hide'); $('stage').classList.remove('tuton'); hideSpotlight();
  toast('튜토리얼을 건너뛰었어요 — 바로 운행!');
}

/* ============================================================
   RUN FLOW
   ============================================================ */
function setupSection(){
  const sec = G.route.sections[G.secIdx];
  G.stopAt = Math.max(20, sec.len - 30);
  G.passFlags = []; G.clackIdx = Math.floor(G.pos / 14); G.bannerShown = false; G.boardAnnounced = false;
}
function startRun(routeId, opts){
  opts = opts || {};
  const r = ROUTES.find(x => x.id === routeId); if (!r) return;
  if (M.xp < r.xpReq) { setScreen('routes'); return; }
  clearAgents();
  if (typeof CAMHOLD !== 'undefined' && CAMHOLD.on) camHoldToggle(false);   // v3.5 새 운행 시작 시 고정 해제
  G.routeId = r.id; G.route = r; G.secIdx = 0; G.pos = 0; G.vel = 0; G.lever = 5; G.rev = false;
  G.cam = 'cab'; G.camTrans = 1; G.door = 'closed'; G.doorT = 0; G.offset = 0; G.atStation = false;
  G.aTotal = 0; G.bTotal = 0; G.alightDone = 0; G.boardDone = 0; G.agents = []; G.paxClock = 0; G.boardAnnounced = false;
  G.stopEval = null; G.stopEvals = []; G.runCoins = 0; G.runXp = 0; G.runPax = 0;
  G.passing = null; G.paused = false; G.overspeedT = 0; G.hornFlash = 0; G.shake = 0; G.interlockWarn = 0; G.done = false;
  G.ats = { active:false, type:'', t:0, beepT:0, cool:0, eb:false }; G.atsCount = 0; G.redPass = 0; G.announced = false; G.hornHold = false; G.hornHoldT = 0;
  G.time = 0;
  const tr = activeTrain(); G.onboard = tr.initOnboard;
  setupSection();
  rebuildWorld(r, 0);
  applyNightMaterials(G.night);
  const ab0 = $('annBanner'); if (ab0) ab0.classList.remove('show');
  FREE.preset = 'front'; setFreePreset('front');
  // v3.3: 새 운행을 시작할 때마다(완료 기록과 상관없이) 튜토리얼 1단계부터 무조건 시작 — 건너뛰기 버튼은 유지
  G.tut = { active: true, step: 1 };
  $('ovStop').classList.add('hide'); $('ovResult').classList.add('hide');
  setScreen('game');
  updateLadder(); updateViewSeg(); updateFreeBar(); renderTut(); updateDoorsVisual();
  if (G.tut.active) { toast('🎓 튜토리얼을 시작합니다'); } else { toast(r.name + ' · ' + r.stations[0].ko + ' 출발!'); }
  hudCache.hSpd = null;
}
function showBanner(st, isFinal){
  if (G.tut.active) return;
  const b = $('stBanner');
  b.innerHTML = `<span class="ko">${st.ko}</span><span class="en">${st.en.toUpperCase()}</span>${isFinal ? '<span class="tag">종착</span>' : '<span class="tag">도착</span>'}`;
  b.classList.remove('off'); G.bannerT = 2.6;
}
function statusInfo(){
  if (G.door === 'opening') return ['문 열리는 중', ''];
  if (G.door === 'open') { if (pendingLeft() > 0) return ['승하차 중', '']; return ['출발 준비 — 문 닫기', '']; }
  if (G.door === 'closing') return ['문 닫는 중', 'amber'];
  const kmh = Math.abs(G.vel) * 3.6;
  const sec = G.route.sections[G.secIdx];
  if (kmh > sec.limit + 4) return ['과속 주의! 제한 ' + sec.limit, 'warn'];
  if (Math.abs(G.vel) > 0.3) return [G.rev ? '주행 중 (후진)' : '주행 중', 'drive'];
  if (G.atStation) return ['정차 · 문 열기 가능', ''];
  if (G.offset > 0) return ['정지선 초과 — 후진으로 복귀', 'amber'];
  return ['정차 — 정지선까지 전진', 'amber'];
}
function updateHud(){
  const tr = activeTrain(); const route = G.route; if (!route) return;
  const sec = route.sections[G.secIdx];
  const kmh = Math.round(Math.abs(G.vel) * 3.6);
  setTxt('hSpd', String(kmh));
  setTxt('hLim', String(sec.limit));
  const limW = $('hLimWrap'); if (limW._ov !== (kmh > sec.limit)) { limW._ov = kmh > sec.limit; limW.classList.toggle('over', limW._ov); }
  const st = route.stations[Math.min(G.secIdx + 1, route.stations.length - 1)];
  setTxt('hNext', st.ko);
  const dist = G.stopAt - G.pos;
  setTxt('hDist', dist <= 0.5 ? (G.atStation ? '정차 위치' : '정지선 통과') : (dist > 1000 ? (dist / 1000).toFixed(2) + ' km' : Math.round(dist) + ' m'));
  setTxt('hCoins', M.coins.toLocaleString());
  setTxt('hPax', String(Math.max(0, G.onboard)));
  setTxt('hXp', 'XP ' + M.xp);
  const frac = clamp(G.pos / sec.len, 0, 1);
  const pf = $('hProgFill'); const w = (frac * 100).toFixed(1) + '%'; if (pf._w !== w) { pf._w = w; pf.style.width = w; }
  const si = statusInfo(); const b = $('hStatus');
  if (b._t !== si[0]) { b._t = si[0]; b.textContent = si[0]; b.className = 'badge ' + si[1]; }
  // live pax chip
  const chip = $('paxChip'); const showChip = G.door !== 'closed' || (G.atStation && !G.stopEval);
  if (showChip){
    chip.classList.remove('hide');
    const html = `<span class="down">⬇ 내림 <b>-${G.alightDone}</b></span><span class="up">⬆ 탐 <b>+${G.boardDone}</b></span><span class="now">🚶 탑승 <b>${Math.max(0, G.onboard)}</b>명</span>`;
    if (chip._h !== html) { chip._h = html; chip.innerHTML = html; }
  } else if (!chip.classList.contains('hide')) chip.classList.add('hide');
  const kd = $('btnDoorOpen'), kc = $('btnDoorClose');
  const stopped = Math.abs(G.vel) < 0.3; const win = tr.stopWin;
  const canOpen = stopped && Math.abs(G.offset) <= 9 * win && G.door === 'closed' && !G.stopEval && !G.paused && !G.done;
  const canClose = G.door === 'open' && pendingLeft() === 0 && !G.paused && !G.done;
  if (kd._d !== (!canOpen)) { kd._d = !canOpen; kd.disabled = !canOpen; }
  if (kd._r !== canOpen) { kd._r = canOpen; kd.classList.toggle('ready', canOpen); }
  if (kc._d !== (!canClose)) { kc._d = !canClose; kc.disabled = !canClose; }
  if (kc._r !== canClose) { kc._r = canClose; kc.classList.toggle('ready', canClose); }
  const rv = $('btnRev'); if (rv._o !== G.rev) { rv._o = G.rev; rv.classList.toggle('on', G.rev); rv.textContent = G.rev ? '↩ 후진 중' : '↩ 후진'; }
  // ATS 경보 바 (v3.1)
  const ab = $('atsBar');
  if (ab){
    const show = G.ats.active;
    if (ab._s !== show){ ab._s = show; ab.classList.toggle('hide', !show); }
    if (show){
      const left = Math.max(0, 6.0 - G.ats.t);
      const txt = '⚠ ATS 경보 · ' + (G.ats.eb ? '비상제동 체결!' : G.ats.type) + (G.ats.eb ? '' : '  (' + left.toFixed(1) + 's)');
      if (ab._t !== txt){ ab._t = txt; const el = $('atsTxt'); if (el) el.textContent = txt; }
      if (ab._eb !== G.ats.eb){ ab._eb = G.ats.eb; ab.classList.toggle('eb', G.ats.eb); }
    }
  }
  const nb = $('btnNight'); if (nb && nb._n !== G.night){ nb._n = G.night; nb.textContent = G.night ? '🌙' : '☀️'; nb.classList.toggle('on', G.night); }
  // v3.6: 튜토리얼 스포트라이트 위치 추적 (HUD 높이 변화 등 레이아웃 변동에도 정확히 따라가게 0.12초마다 재계산)
  if (G.tut.active && G.tut.step >= 1 && (G.time - (updateSpotlight._t || 0)) > 0.12){ updateSpotlight._t = G.time; updateSpotlight(); }
}

/* ============================================================
   CONTROL ACTIONS
   ============================================================ */
function setLever(i){
  i = clamp(i, 0, 9); if (i === G.lever) return;
  const prev = G.lever; G.lever = i; updateLadder();
  try { if (Sound.leverTick) Sound.leverTick(i, prev); } catch(e){}
  if (i <= 4 && prev >= 5 && G.route && !G.paused) Sound.hiss(i === 0 ? 1 : 0.7);
  if (i <= 4 && G.route && !G.paused) tutorialEvent('brake');    // v3.7: 브레이크를 잡으면 튜토리얼 3단계 즉시 반응
  if (i >= 6 && G.route && !G.paused) tutorialEvent('accel');
}
function setCam(mode){
  const wasHold = (typeof CAMHOLD !== 'undefined') && CAMHOLD.on;
  if (wasHold) camHoldToggle(false);                 // v3.5: 다른 시점 버튼을 누르면 고정 자동 해제
  if (G.cam === mode){ if (wasHold){ WORLD.camSnap = true; updateFreeBar(); } return; }
  G.cam = mode; G.camTrans = 1; WORLD.camSnap = true;
  if (mode === 'free') setFreePreset(FREE.preset);
  if (mode === 'window'){ WORLD.winYaw = 0.20; WORLD.winPitch = -0.04; }
  updateViewSeg(); updateFreeBar(); updateDoorsVisual();
  if (WORLD.train && WORLD.train.frontDetails) WORLD.train.frontDetails.visible = (mode !== 'cab');
  if (S.screen === 'game') { Sound.blip(700, 0.05, 'triangle', 0.06); tutorialEvent('cam'); }
}
function toggleRev(){
  if (S.screen !== 'game' || G.paused) return;
  if (Math.abs(G.vel) > 0.3) { toast('정차 중에만 후진 모드로 바꿀 수 있어요'); return; }
  G.rev = !G.rev; toast(G.rev ? '↩ 후진 모드 — P1~P4로 뒤로 이동' : '➡ 전진 모드'); Sound.blip(G.rev ? 500 : 760, 0.1, 'triangle', 0.12);
}
function honkPress(){
  if (S.screen !== 'game' || G.paused) return;
  if (G.hornHold) return;
  G.hornHold = true; G.hornHoldT = 0;
  Sound.horn(0.34); G.hornFlash = 0.6;
  if (G.passing && !G.passing.greeted && G.passing.t > 0.1 && G.passing.t < G.passing.dur * 0.92){
    G.passing.greeted = true; addCoins(10); addXp(15); G.runCoins += 10; G.runXp += 15; Sound.honkBonus();
    toast('🤝 교행 인사! +10 코인 · +15 XP', 'gold');
  }
}
function honkRelease(){
  const held = G.hornHoldT;
  G.hornHold = false; G.hornHoldT = 0;
  if (S.screen === 'game' && !G.paused && held > 0.42){ Sound.horn(1.9); toast('📯 장적 — 뿌우우우~'); }
}
function honk(){ honkPress(); honkRelease(); }   // API 호환 (짧은 단적)
/* ---------- ATS/ATP 경보 · 확인 · 비상제동 (v3.1) ---------- */
function atsReason(){
  const sec = G.route.sections[G.secIdx];
  const kmh = Math.abs(G.vel) * 3.6;
  if (kmh > sec.limit + 4) return '제한속도 초과 · ' + Math.round(kmh) + ' / ' + sec.limit + ' km/h';
  if (kmh > 12){
    const ns = (typeof nextSignalInfo === 'function') ? nextSignalInfo() : null;
    if (ns && ns.aspect === 'r' && ns.dist < 110) return '적신호 접근 · ' + Math.max(0, Math.round(ns.dist)) + ' m';
    if (ns && ns.aspect === 'y' && ns.dist < 110) return '황색 신호 접근 · 감속';
  }
  return '';
}
function updateAts(dt){
  const a = G.ats;
  const reason = (G.paused || G.done || S.screen !== 'game') ? '' : atsReason();
  if (!a.active){
    a.cool = Math.max(0, a.cool - dt);
    if (reason && a.cool <= 0){
      a.active = true; a.type = reason; a.t = 0; a.beepT = 0; a.eb = false; G.atsCount++;
      Sound.atsBeep();
    }
  } else {
    a.t += dt; if (reason) a.type = reason;
    a.beepT -= dt; if (a.beepT <= 0){ a.beepT = 1.15; Sound.atsBeep(); }
    if (!reason && a.t > 0.7){ a.active = false; a.eb = false; a.cool = 1.2; }
    else if (!a.eb && a.t > 6.0){
      a.eb = true; G.lever = 0; updateLadder(); Sound.hiss(1);
      toast('🛑 ATS 비상제동 체결! 「확인」을 누르고 마스콘을 다시 조작하세요');
    }
  }
}
function atsConfirm(){
  const a = G.ats;
  if (!a.active && !a.eb) return false;
  a.active = false; a.cool = 2.0; a.eb = false;
  Sound.blip(880, 0.08, 'triangle', 0.12);
  toast('ATS 경보 확인 — 해제');
  return true;
}
function onRedSignalPass(sig){
  G.redPass = (G.redPass || 0) + 1;
  G.lever = 0; updateLadder();
  addCoins(-40); G.runCoins -= 40;
  G.shake = Math.max(G.shake, 1.0);
  Sound.atsBeep();
  toast('🚨 적신호 통과! 비상제동 체결 · -40 🪙');
}
/* ---------- 주/야간 모드 ---------- */
function toggleNight(){
  G.night = !G.night;
  applyNightMaterials(G.night);
  const b = $('btnNight'); if (b){ b.textContent = G.night ? '🌙' : '☀️'; b.classList.toggle('on', G.night); }
  toast(G.night ? '🌙 야간 모드 — 부산 야경' : '☀️ 주간 모드');
  Sound.blip(G.night ? 392 : 784, 0.12, 'triangle', 0.1);
}
/* ---------- 한국어 역 안내방송 (딩동~ 차임 + 자막 배너) ---------- */
function announceStation(st){
  if (G.announced) return; G.announced = true;
  Sound.announceChime();
  const el = $('annBanner'); if (!el) return;
  el.innerHTML = `<span class="ann-ic">🔔</span><div class="ann-body"><div class="ann-ko">이번 역은 <b>${st.ko}</b>, ${st.ko}역입니다.</div><div class="ann-en">This station is ${st.en}.</div></div>`;
  el.classList.add('show');
  clearTimeout(announceStation._t);
  announceStation._t = setTimeout(() => { el.classList.remove('show'); }, 4800);
}
function tryOpenDoor(){
  if (S.screen !== 'game' || G.paused || G.done) return;
  if (G.door !== 'closed') return;
  const tr = activeTrain(); const win = tr.stopWin;
  if (!(Math.abs(G.vel) < 0.3 && Math.abs(G.offset) <= 9 * win)) {
    toast('정지선 ±' + Math.round(9 * win) + 'm 안에 서야 문이 열립니다'); return;
  }
  G.door = 'opening'; Sound.doorChime(false); Sound.doorSlide(1);
  evaluateStop(); spawnAgents3D();
}
function tryCloseDoor(){
  if (S.screen !== 'game' || G.paused || G.done) return;
  if (G.door !== 'open') return;
  if (pendingLeft() > 0) { toast('승하차가 끝나야 문을 닫을 수 있어요'); return; }
  G.door = 'closing'; Sound.doorChime(true); Sound.doorSlide(0);
  tutorialEvent('closed');
}
function onDoorsClosed(){
  if (G.stopEval && !G.stopEval.shown){ G.stopEval.shown = true; showStopPopup(); }
}
function evaluateStop(){
  const tr = activeTrain(); const route = G.route; const win = tr.stopWin;
  const off = G.offset; const a = Math.abs(off);
  let grade = 'over', lbl = '오버런', base = 15, xp = 5;
  if (a <= 0.5 * win) { grade = 'perfect'; lbl = '완벽'; base = 120; xp = 45; }
  else if (a <= 2.0 * win) { grade = 'good'; lbl = '양호'; base = 80; xp = 28; }
  else if (a <= 5.0 * win) { grade = 'ok'; lbl = '보통'; base = 50; xp = 16; }
  const stIdx = G.secIdx + 1; const station = route.stations[stIdx];
  const isFinal = G.secIdx === route.sections.length - 1;
  let aTotal = isFinal ? G.onboard : Math.max(0, Math.min(G.onboard, Math.round(G.onboard * (route.alight[stIdx] || 0)) + (Math.floor(Math.random() * 3) - 1)));
  const capLeft = tr.cap - (G.onboard - aTotal);
  const waiting = Math.max(0, (route.wait[stIdx] || 0) + (Math.random() < 0.5 ? 0 : (Math.random() < 0.5 ? -2 : 2)));
  const bTotal = isFinal ? 0 : Math.max(0, Math.min(waiting, capLeft));
  G.aTotal = aTotal; G.bTotal = bTotal; G.alightDone = 0; G.boardDone = 0;
  const baseCoins = Math.round(base * tr.coinBonus);
  const coinsStop = baseCoins + bTotal * 2;
  const xpStop = xp + bTotal;
  G.stopEval = { grade, lbl, off, baseCoins, coins: coinsStop, xp: xpStop, aTotal, bTotal, win, isFinal, station, shown: false };
  G.stopEvals.push({ grade, off });
  addCoins(coinsStop); addXp(xpStop); G.runCoins += coinsStop; G.runXp += xpStop;
  if (grade === 'perfect') Sound.fanfare(); else Sound.coin();
  tutorialEvent('stopEval');
}
function onAgentDone(a){
  if (a.type === 'alight') { G.onboard = Math.max(0, G.onboard - 1); G.alightDone++; }
  else { G.onboard++; G.boardDone++; G.runPax++; }
}
function startPassing(){
  G.passing = { t: 0, dur: 2.4, greeted: false };
  G.shake = Math.max(G.shake, 0.9); Sound.whoosh(); Sound.blip(185, 0.45, 'sawtooth', 0.06);
  startPassing3D();
  const fk = WORLD.pass && WORLD.pass.kind === 'freight';
  toast(fk ? '🚛 컨테이너 화물열차 접근! 경적을 울려 인사해 보세요' : '🚆 교행 열차 접근! 경적을 울려 인사해 보세요');
}

/* ============================================================
   STOP POPUP / RESULT
   ============================================================ */
function showStopPopup(){
  G.paused = true; const e = G.stopEval; const st = e.station;
  $('ovStopK').textContent = (e.isFinal ? '종착역 정차 평가' : '정차 평가') + ' · ' + G.route.name;
  $('ovStopT').textContent = st.ko + '역 (' + st.en + ')';
  const gEl = $('ovGrade'); const letter = e.grade === 'perfect' ? 'S' : e.grade === 'good' ? 'A' : e.grade === 'ok' ? 'B' : 'C';
  gEl.textContent = letter; gEl.className = 'grade ' + (e.grade === 'perfect' ? '' : e.grade);
  $('ovAcc').textContent = (e.off >= 0 ? '+' : '−') + Math.abs(e.off).toFixed(1) + ' m';
  $('ovLbl').textContent = e.grade === 'perfect' ? '완벽 정차!' : e.grade === 'good' ? '양호 정차' : e.grade === 'ok' ? '보통 정차' : '오버런 · 정지선 이탈';
  $('ovRows').innerHTML =
    `<div class="orow"><span>내린 손님 · 탄 손님</span><b>${e.aTotal}명 내림 · ${e.bTotal}명 탑승</b></div>` +
    `<div class="orow"><span>현재 탑승객</span><b>${Math.max(0, G.onboard)}명</b></div>` +
    `<div class="orow"><span>정차 보너스 (${e.lbl})</span><b class="gold">+${e.baseCoins} 🪙</b></div>` +
    `<div class="orow"><span>승객 보너스 (${e.bTotal}명 ×2)</span><b class="gold">+${e.bTotal * 2} 🪙</b></div>` +
    `<div class="orow"><span>숙련도 XP</span><b class="grn">+${e.xp} XP</b></div>`;
  $('ovGain').textContent = '이번 정차 획득 +' + e.coins + ' 🪙  (총 ' + M.coins.toLocaleString() + ' 🪙)';
  $('btnNextStop').textContent = e.isFinal ? '운행 결과 보기 →' : '다음 역으로 →';
  $('ovStop').classList.remove('hide');
}
function onNextStop(){
  $('ovStop').classList.add('hide'); G.paused = false;
  const e = G.stopEval; if (!e) return;
  if (e.isFinal) { finishRun(); return; }
  clearAgents();
  G.secIdx++; G.pos = 0; G.vel = 0; G.lever = 5; G.rev = false; G.door = 'closed'; G.doorT = 0; G.stopEval = null;
  G.aTotal = 0; G.bTotal = 0; G.alightDone = 0; G.boardDone = 0; G.passing = null; G.atStation = false;
  G.ats = { active:false, type:'', t:0, beepT:0, cool:0, eb:false }; G.announced = false;
  setupSection();
  rebuildWorld(G.route, G.secIdx);
  applyNightMaterials(G.night);
  updateLadder(); updateDoorsVisual();
  toast('다음 역: ' + G.route.stations[G.secIdx + 1].ko + '역');
}
function finishRun(){
  const tr = activeTrain(); const comp = G.route.complete;
  const compCoins = Math.round(comp.coins * tr.coinBonus);
  addCoins(compCoins); addXp(comp.xp); G.runCoins += compCoins; G.runXp += comp.xp;
  const stops = G.stopEvals; const avgOff = stops.length ? stops.reduce((s, x) => s + Math.abs(x.off), 0) / stops.length : 0;
  const perfects = stops.filter(x => x.grade === 'perfect').length;
  const score = Math.round(stops.reduce((s, x) => s + (x.grade === 'perfect' ? 1000 : x.grade === 'good' ? 600 : x.grade === 'ok' ? 300 : 80), 0) + G.runPax * 5 + perfects * 200 + compCoins);
  const isBest = score > M.best;
  if (isBest) { M.best = score; store.set('bm_best_score', score); }
  M.runs++; store.set('bm_runs', M.runs);
  M.totalPax += G.runPax; store.set('bm_total_passengers', M.totalPax);
  G.done = true; G.paused = true;
  $('ovResK').textContent = '운행 완료 · ' + G.route.name;
  $('ovResT').textContent = G.route.stations[0].ko + ' → ' + G.route.stations[G.route.stations.length - 1].ko;
  const grade = avgOff <= 0.6 ? 'S' : avgOff <= 2.2 ? 'A' : avgOff <= 5 ? 'B' : 'C';
  $('resGrid').innerHTML =
    `<div class="res-cell"><div class="k">총점</div><div class="v gold">${score.toLocaleString()}</div></div>` +
    `<div class="res-cell"><div class="k">종합 등급</div><div class="v grn">${grade}</div></div>` +
    `<div class="res-cell"><div class="k">평균 정차 오차</div><div class="v">±${avgOff.toFixed(1)} m</div></div>` +
    `<div class="res-cell"><div class="k">수송 승객</div><div class="v">${G.runPax}명</div></div>` +
    `<div class="res-cell"><div class="k">획득 코인</div><div class="v gold">+${G.runCoins}</div></div>` +
    `<div class="res-cell"><div class="k">획득 XP</div><div class="v grn">+${G.runXp}</div></div>`;
  $('ovResBest').textContent = isBest ? '🏆 신기록 달성! 최고 기록 ' + score.toLocaleString() : '최고 기록 ' + M.best.toLocaleString();
  $('ovResult').classList.remove('hide');
  Sound.fanfare(); updateTitle();
}

/* ============================================================
   UPDATE (physics + simulation)
   ============================================================ */
function updateGame(dt){
  const tr = activeTrain(); const route = G.route; if (!route) return;
  const sec = route.sections[G.secIdx]; const maxV = tr.maxKmh / 3.6;
  if (G.camTrans > 0) G.camTrans = Math.max(0, G.camTrans - dt * 4.2);
  if (G.hornFlash > 0) G.hornFlash = Math.max(0, G.hornFlash - dt * 2.2);
  if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 2.6);
  if (G.bannerT > 0) { G.bannerT -= dt; if (G.bannerT <= 0) $('stBanner').classList.add('off'); }
  if (G.interlockWarn > 0) G.interlockWarn -= dt;
  if (G.hornHold) G.hornHoldT += dt;

  // ---- physics ----
  const lv = G.lever; let powered = false;
  if (lv >= 6){
    if (G.door !== 'closed'){
      if (G.interlockWarn <= 0){ G.interlockWarn = 1.6; toast('⚠️ 출입문 인터록 — 문을 닫아야 출발할 수 있어요'); }
    } else {
      const pf = [0.34, 0.6, 0.84, 1.0][lv - 6];
      const dir = G.rev ? -1 : 1; const vlim = G.rev ? 3.4 : maxV; const cur = G.vel * dir;
      if (cur < vlim){ G.vel += dir * tr.accelMs * pf * Math.max(0, 1 - cur / vlim * 0.32) * dt; powered = true; }
    }
  } else if (lv <= 4){
    const bf = [1.8, 1.0, 0.8, 0.55, 0.32][lv]; const dec = tr.brakeMs * bf; const s = Math.sign(G.vel);
    if (s !== 0){ G.vel -= s * dec * dt; if (Math.sign(G.vel) !== s) G.vel = 0; }
  } else {
    const s = Math.sign(G.vel); const drag = 0.055 + Math.abs(G.vel) * 0.006;
    if (s !== 0){ G.vel -= s * drag * dt; if (Math.sign(G.vel) !== s) G.vel = 0; }
  }
  if (powered){ const s = Math.sign(G.vel); if (s !== 0) G.vel -= s * (0.03 + Math.abs(G.vel) * 0.004) * dt; }
  if (G.vel > maxV) G.vel = maxV; if (G.vel < -3.4) G.vel = -3.4;
  if (Math.abs(G.vel) < 0.02 && lv === 5) G.vel = 0;

  // ---- move ----
  G.pos += G.vel * dt;
  if (G.pos <= 0){ G.pos = 0; if (G.vel < 0) G.vel = 0; }
  if (G.pos >= sec.len){ G.pos = sec.len; if (G.vel > 0) G.vel = 0; }
  G.offset = G.pos - G.stopAt;
  const stopped = Math.abs(G.vel) < 0.25;
  const win = tr.stopWin;
  const wasAtStation = G.atStation;
  G.atStation = stopped && Math.abs(G.offset) <= 10 * win;
  if (!wasAtStation && G.atStation){
    Sound.blip(880, 0.1, 'triangle', 0.1); tutorialEvent('stop');
    if (G.tut.active && G.tut.step === 4){ renderTut(); toast('정차 완료! 이제 「문 열기」를 누르세요!', 'gold'); }   // v3.7: 정차 후 4단계 안내를 「문 열기」로 자동 전환
    else if (!G.tut.active && !G.stopEval) toast('정차 완료! 「문 열기」를 눌러 승하차하세요');
  }
  const dist = G.stopAt - G.pos;
  if (!G.bannerShown && dist < 170 && dist > 0 && !G.stopEval && G.secIdx + 1 < route.stations.length){
    G.bannerShown = true; const nst = route.stations[G.secIdx + 1];
    showBanner(nst, G.secIdx === route.sections.length - 1);
    announceStation(nst);
  }

  // ---- doors ----
  if (G.door === 'opening'){ G.doorT = Math.min(1, G.doorT + dt / 1.1); if (G.doorT >= 1) G.door = 'open'; }
  else if (G.door === 'closing'){ G.doorT = Math.max(0, G.doorT - dt / 1.25); if (G.doorT <= 0){ G.door = 'closed'; onDoorsClosed(); } }

  // ---- boarding done check ----
  if (G.door === 'open' && G.stopEval && pendingLeft() === 0 && !G.boardAnnounced){
    G.boardAnnounced = true; tutorialEvent('boardsDone'); Sound.blip(988, 0.1, 'triangle', 0.1);
    if (!G.tut.active) toast('승하차 완료! 「문 닫기」 버튼을 누르세요');
  }

  // ---- passing trains ----
  const frac = G.pos / sec.len;
  if (sec.passes){ for (let i = 0; i < sec.passes.length; i++){ if (!G.passFlags[i] && G.vel > 2.5 && frac >= sec.passes[i]){ G.passFlags[i] = true; startPassing(); } } }
  if (G.passing){ G.passing.t += dt; if (G.passing.t >= G.passing.dur) G.passing = null; }

  // ---- overspeed / rail joints (v3.1: 덜컹-덜컹 2연타 · 철교/분기부 강화) ----
  if (Math.abs(G.vel) * 3.6 > sec.limit + 4) G.overspeedT += dt; else G.overspeedT = Math.max(0, G.overspeedT - dt * 2);
  const ci = Math.floor(G.pos / 14);
  if (ci !== G.clackIdx){
    G.clackIdx = ci;
    if (Math.abs(G.vel) > 2.5){
      const sk2 = currentSceneKey(sec, G.pos / sec.len);
      const boost = (sk2 === 'bridge' || sk2 === 'bridge_river') || G.pos < 24 || (G.stopAt - G.pos) < 24;
      Sound.joint(Math.abs(G.vel) / 22, boost);
    }
  }

  // ---- 자동 폐색 신호기 연동 · ATS/ATP 경보 ----
  updateSignals(dt);
  updateAts(dt);
}
function updateAudio(){
  if (!Sound.ready) return;
  if (S.screen !== 'game' || G.paused || !G.route){ Sound.update(0, 0, false); return; }
  const tr = activeTrain(); const rpmV = tr.maxKmh / 3.6;
  const sr = clamp(Math.abs(G.vel) / rpmV, 0, 1);
  const power = (G.lever >= 6 && G.door === 'closed') ? [0.34, 0.6, 0.84, 1.0][G.lever - 6] : 0;
  const sec = G.route.sections[G.secIdx];
  const sk = currentSceneKey(sec, G.pos / sec.len);
  const bridge = (sk === 'bridge' || sk === 'bridge_river') && Math.abs(G.vel) > 1;
  Sound.update(sr, power, bridge);
}

/* ============================================================
   WORLD FRAME (열차 위치 · 문 · 사람 · 교통 · 카메라 · 조명)
   ============================================================ */
function updateWorldFrame(dt){
  if (!G.route || !WORLD.train) return;
  WORLD.train.group.position.set(0, 0, G.pos);
  updateDoorsVisual();
  updateAgents3D(dt);
  updateWaiters(dt);
  updateStreetLife(dt);
  updatePassing3D(dt);
  updateCrossings(dt);
  updateStationLed(dt);
  updateSparks(dt);
  updateCab3D(dt);
  updateCamera3D(dt);
  updateEnvironmentLighting(dt);
}

/* ============================================================
   LOOP
   ============================================================ */
let lastTs = 0, __fps = 0, __frames = 0, __fpsT = 0;
function loop(ts){
  const real = lastTs ? Math.min(0.3, (ts - lastTs) / 1000) : 0.016; lastTs = ts;
  __frames++; __fpsT += real; if (__fpsT >= 1){ __fps = Math.round(__frames / __fpsT); __frames = 0; __fpsT = 0; }
  if (!renderer){ requestAnimationFrame(loop); return; }
  if (S.screen === 'game'){
    // 저속 렌더 환경에서도 시뮬레이션이 실시간으로 흐르도록 서브스텝
    const steps = Math.max(1, Math.min(6, Math.round(real / 0.028)));
    const stepDt = Math.min(0.05, real / steps);
    for (let i = 0; i < steps; i++){
      G.time += stepDt;
      if (!G.paused && !G.hold){ try { updateGame(stepDt); } catch(e){ window.__updErr = String((e && e.stack) || e); } }
    }
    G._dt = real;
    try { updateHud(); } catch(e){ window.__hudErr = String((e && e.stack) || e); }
    try { updateWorldFrame(Math.min(0.12, real)); } catch(e){ window.__worldErr = String((e && e.stack) || e); }
    try { Sound.passByUpdate(); } catch(e){ window.__audErr = String((e && e.stack) || e); }
    try { renderer.render(scene, camera); } catch(e){ window.__renderErr = String((e && e.stack) || e); }
  } else if (S.screen === 'title'){
    G.time += real;
    if (typeof CS !== 'undefined' && CS.active){
      // v3.4: 메뉴 오프닝 컷신 렌더
      try { CS.frame(real); } catch(e){ window.__csErr = String((e && e.stack) || e); }
    } else {
      try { renderShowcase(real, G.time); } catch(e){ window.__showErr = String((e && e.stack) || e); }
    }
  }
  try { updateAudio(); } catch(e){ window.__audErr = String((e && e.stack) || e); }
  requestAnimationFrame(loop);
}

/* ============================================================
   EVENTS
   ============================================================ */
function applyLayout(){
  const wide = window.innerWidth >= 720;
  if (wide) document.documentElement.setAttribute('data-wide', ''); else document.documentElement.removeAttribute('data-wide');
}
function bindEvents(){
  applyLayout();
  window.addEventListener('resize', () => { applyLayout(); resize3D(); try { if (G.tut.active) updateSpotlight(); } catch(e){} });
  $('btnStart').addEventListener('click', () => {
    Sound.init(); Sound.resume();
    const r = ROUTES.find(x => x.id === S.selRoute) || ROUTES[0];
    if (M.xp < r.xpReq) { setScreen('routes'); return; }
    startRun(r.id, {});
  });
  $('btnRoutes').addEventListener('click', () => { Sound.blip(700, 0.05, 'triangle', 0.08); setScreen('routes'); });
  $('btnShop').addEventListener('click', () => { Sound.blip(700, 0.05, 'triangle', 0.08); setScreen('shop'); });
  document.querySelectorAll('#shopTabs [data-shop-tab]').forEach(b => b.addEventListener('click', () => { SHOP_TAB = b.dataset.shopTab; Sound.blip(700, 0.05, 'triangle', 0.08); buildShop(); }));
  $('btnTutorial').addEventListener('click', () => { Sound.init(); Sound.resume(); startRun('line2', { tutorial: true }); });
  $('rBack').addEventListener('click', () => setScreen('title'));
  $('sBack').addEventListener('click', () => setScreen('title'));
  $('btnNextStop').addEventListener('click', onNextStop);
  $('btnAgain').addEventListener('click', () => { $('ovResult').classList.add('hide'); G.paused = false; startRun(G.routeId, {}); });
  $('btnToTitle').addEventListener('click', () => { $('ovResult').classList.add('hide'); G.paused = false; setScreen('title'); });
  $('btnHome').addEventListener('click', () => { $('ovStop').classList.add('hide'); $('ovResult').classList.add('hide'); G.paused = false; setScreen('title'); });
  $('btnTut').addEventListener('click', () => { Sound.init(); Sound.resume(); startRun('line2', { tutorial: true }); });
  $('btnMute').addEventListener('click', () => { Sound.init(); Sound.setMuted(!Sound.muted); $('btnMute').textContent = Sound.muted ? '🔇' : '🔊'; });
  $('viewSeg').querySelectorAll('button').forEach(b => b.addEventListener('click', () => setCam(b.dataset.cam)));
  const hornBtn = $('btnHorn');
  hornBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); honkPress(); });
  hornBtn.addEventListener('pointerup', () => honkRelease());
  hornBtn.addEventListener('pointercancel', () => honkRelease());
  hornBtn.addEventListener('pointerleave', () => { if (G.hornHold) honkRelease(); });
  $('btnNight').addEventListener('click', toggleNight);
  $('btnAtsConfirm').addEventListener('click', (e) => { e.stopPropagation(); atsConfirm(); });
  $('btnDoorOpen').addEventListener('click', tryOpenDoor);
  $('btnDoorClose').addEventListener('click', tryCloseDoor);
  $('btnRev').addEventListener('click', toggleRev);
  $('btnLeverUp').addEventListener('click', () => setLever(G.lever + 1));
  $('btnLeverDown').addEventListener('click', () => setLever(G.lever - 1));
  // free-view preset / zoom buttons
  $('freeBar').querySelectorAll('button[data-free]').forEach(b => b.addEventListener('click', () => { if (CAMHOLD.on) camHoldToggle(false); setFreePreset(b.dataset.free); updateFreeBar(); Sound.blip(820, 0.05, 'triangle', 0.06); }));
  $('btnZoomIn').addEventListener('click', () => { if (CAMHOLD.on) camHoldToggle(false); freeZoom(0.82); });
  $('btnZoomOut').addEventListener('click', () => { if (CAMHOLD.on) camHoldToggle(false); freeZoom(1.22); });
  // v3.5 고정(통과) 카메라 토글
  $('btnHold').addEventListener('click', () => {
    if (S.screen !== 'game') return;
    const on = camHoldToggle();
    toast(on ? '📷 고정 — 카메라는 이 자리에, 기차가 쌩 지나갑니다!' : '📷 고정 해제 — 카메라가 기차를 다시 따라갑니다');
  });

  // ladder drag / tap (v3.6: 수직 마스콘 레버 — 세로 드래그·노치 탭 모두 지원)
  const ladder = $('ladder'); let leverDrag = null;
  const idxFromY = (clientY) => {
    const range = ladder.querySelector('.masc-range') || ladder; const r = range.getBoundingClientRect();
    const f = 1 - clamp((clientY - r.top) / Math.max(1, r.height), 0, 1);
    return Math.round(f * 9);
  };
  ladder.addEventListener('pointerdown', (e) => {
    if (S.screen !== 'game') return;
    leverDrag = e.pointerId; ladder.classList.add('drag');
    try { ladder.setPointerCapture(e.pointerId); } catch(err){}
    setLever(idxFromY(e.clientY)); e.preventDefault(); e.stopPropagation();
  });
  ladder.addEventListener('pointermove', (e) => { if (leverDrag === e.pointerId) setLever(idxFromY(e.clientY)); });
  const leverEnd = (e) => { if (leverDrag === e.pointerId){ leverDrag = null; ladder.classList.remove('drag'); } };
  ladder.addEventListener('pointerup', leverEnd); ladder.addEventListener('pointercancel', leverEnd);
  ladder.addEventListener('lostpointercapture', leverEnd);

  // free-view 360° drag + pinch zoom + wheel zoom on canvas
  const stage = $('stage');
  const ptrs = new Map(); let lastX = 0, lastY = 0, pinchD = 0;
  const pdist = () => { const a = [...ptrs.values()]; return Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y); };
  stage.addEventListener('pointerdown', (e) => {
    if (S.screen !== 'game' || (G.cam !== 'free' && G.cam !== 'window') || CAMHOLD.on) return;
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { e.target.setPointerCapture(e.pointerId); } catch(err){}
    if (ptrs.size === 1){ lastX = e.clientX; lastY = e.clientY; }
    else if (ptrs.size === 2){ pinchD = pdist(); }
  });
  stage.addEventListener('pointermove', (e) => {
    if (S.screen !== 'game' || (G.cam !== 'free' && G.cam !== 'window') || CAMHOLD.on || !ptrs.has(e.pointerId)) return;
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.size === 1){
      const dx = e.clientX - lastX, dy = e.clientY - lastY; lastX = e.clientX; lastY = e.clientY;
      if (G.cam === 'window'){
        // 창문 시점: 고개를 살짝 좌우(앞~옆~뒤)·상하로 돌려 둘러보기
        WORLD.winYaw = clamp((WORLD.winYaw || 0) - dx * 0.006, -0.52, 0.52);
        WORLD.winPitch = clamp((WORLD.winPitch || 0) + dy * 0.004, -0.30, 0.26);
      } else freeOrbit(-dx * 0.0075, dy * 0.006);
    } else if (ptrs.size === 2){
      const d = pdist(); if (G.cam === 'free' && pinchD > 0 && d > 0) freeZoom(pinchD / d); pinchD = d;
    }
  });
  const endPtr = (e) => { ptrs.delete(e.pointerId); pinchD = 0; };
  stage.addEventListener('pointerup', endPtr);
  stage.addEventListener('pointercancel', endPtr);
  stage.addEventListener('wheel', (e) => { if (S.screen === 'game' && G.cam === 'free' && !CAMHOLD.on){ e.preventDefault(); freeZoom(1 + clamp(e.deltaY, -120, 120) * 0.0012); } }, { passive: false });

  window.addEventListener('keydown', (e) => {
    if (S.screen !== 'game') { if (e.key === 'Escape') setScreen('title'); return; }
    if (e.key === 'ArrowUp') { setLever(G.lever + 1); e.preventDefault(); }
    else if (e.key === 'ArrowDown') { setLever(G.lever - 1); e.preventDefault(); }
    else if (e.key === '1') setCam('cab'); else if (e.key === '2') setCam('external'); else if (e.key === '3') setCam('door'); else if (e.key === '4') setCam('free'); else if (e.key === '5') camHoldToggle();
    else if (e.key === ' ') { if (!e.repeat) honkPress(); e.preventDefault(); }
    else if (e.key === 'o' || e.key === 'O') tryOpenDoor(); else if (e.key === 'c' || e.key === 'C') tryCloseDoor();
    else if (e.key === 'n' || e.key === 'N') toggleNight();
    else if (e.key === 'a' || e.key === 'A') { atsConfirm(); }
    else if (e.key === 'm' || e.key === 'M') { Sound.init(); Sound.setMuted(!Sound.muted); $('btnMute').textContent = Sound.muted ? '🔇' : '🔊'; }
    else if (e.key === 'r' || e.key === 'R') toggleRev();
  });
  window.addEventListener('keyup', (e) => { if (e.key === ' ' && S.screen === 'game') honkRelease(); });
}

/* ============================================================
   VERIFY API
   ============================================================ */
window.__BM = {
  state(){
    const cam = camera ? camera.position : { x: 0, y: 0, z: 0 };
    const agentsVis = WORLD.agents.filter(a => a.vis);
    const moving = agentsVis.filter(a => !a.done && G.paxClock >= a.delay).length;
    return {
      screen: S.screen, route: G.routeId, secIdx: G.secIdx, pos: G.pos, len: G.route ? G.route.sections[G.secIdx].len : 0, stopAt: G.stopAt,
      vel: G.vel, kmh: Math.round(Math.abs(G.vel) * 3.6), lever: G.lever, leverName: LEVERS[G.lever], rev: G.rev, cam: G.cam, door: G.door, doorT: G.doorT,
      atStation: G.atStation, offset: G.offset, onboard: G.onboard, aTotal: G.aTotal, bTotal: G.bTotal,
      alightDone: G.alightDone, boardDone: G.boardDone, pending: pendingLeft(),
      agentsMoving: moving, agentsTotal: WORLD.agents.length, agentsVisible: agentsVis.length,
      coins: M.coins, xp: M.xp, tier: M.tier, owned: M.owned.slice(), active: M.active,
      tut: G.tut.active, tutStep: G.tut.step, tutDone: M.tutDone,
      passing: !!G.passing, passT: G.passing ? G.passing.t : 0, passingZ: WORLD.pass ? (WORLD.pass.group.visible ? WORLD.pass.group.position.z : null) : null,
      stopPopup: !$('ovStop').classList.contains('hide'), resultShown: !$('ovResult').classList.contains('hide'), paused: G.paused,
      train: activeTrain().name, maxKmh: activeTrain().maxKmh, limit: G.route ? G.route.sections[G.secIdx].limit : 0,
      scene: G.route ? currentSceneKey(G.route.sections[G.secIdx], G.route.sections[G.secIdx].len ? G.pos / G.route.sections[G.secIdx].len : 0) : '',
      traffic: WORLD.traffic.length + WORLD.peds.length, cars3d: WORLD.traffic.length, peds3d: WORLD.peds.length,
      waiters3d: WORLD.waiters.length, enclosed: WORLD.enclosed, nearStation: WORLD.nearStation,
      free: { preset: FREE.preset, az: FREE.az, el: FREE.el, r: FREE.r, tz: FREE.targetZOff },
      camHold: CAMHOLD.on, camHoldBase: CAMHOLD.baseCam, camHoldFov: CAMHOLD.fov,
      camHoldPos: [CAMHOLD.pos.x, CAMHOLD.pos.y, CAMHOLD.pos.z], camHoldTarget: [CAMHOLD.target.x, CAMHOLD.target.y, CAMHOLD.target.z],
      camHoldT0: CAMHOLD.t0, camHoldPos0: CAMHOLD.pos0,
      camPos: [cam.x, cam.y, cam.z], camTarget: [WORLD.camTarget.x, WORLD.camTarget.y, WORLD.camTarget.z],
      camFov: camera ? camera.fov : 0,
      psdOpen: G.doorT, fps: __fps, W: renderer ? renderer.domElement.width : 0, H: renderer ? renderer.domElement.height : 0,
      triangles: renderer ? renderer.info.render.triangles : 0, calls: renderer ? renderer.info.render.calls : 0,
      ctxLost: window.__ctxLost || 0, ctxRestored: window.__ctxRestored || 0,
      softwareGL: IS_SOFTWARE, rendererName: window.__GL_RENDERER || '',
      ver: window.__BM_VER || '',
      night: G.night, nightF: G.nightF,
      ats: G.ats.active, atsType: G.ats.type, atsT: G.ats.t, atsEb: G.ats.eb, atsCount: G.atsCount, atsCool: G.ats.cool, redPass: G.redPass,
      signals: WORLD.signals.map(s => ({ z: Math.round(s.z), a: s.aspect })),
      nextSignal: (typeof nextSignalInfo === 'function' ? nextSignalInfo() : null),
      crossing: WORLD.crossings.length ? { z: Math.round(WORLD.crossings[0].z), active: WORLD.crossings[0].active, arm: Math.round(WORLD.crossings[0].arms[0].rotation.x * 100) / 100, cars: WORLD.crossings[0].cars.filter(c => c.visible).length } : null,
      crossings: WORLD.crossings.length,
      stopMarkers: WORLD.stopMarkers.map(m => m.label),
      ledScroll: WORLD.ledScroll ? { off: Math.round(WORLD.ledScroll.tex.offset.x * 10000) / 10000, on: WORLD.ledScroll.mat.color.r } : null,
      spark: WORLD.sparks ? WORLD.sparks.alive : 0, hasSparks: !!WORLD.sparks,
      passKind: WORLD.pass ? WORLD.pass.kind : null, passKey: WORLD.passKey,
      ktxStyle: WORLD.train ? WORLD.train.style : '',
      ktxV33: WORLD.train && WORLD.train.v33 ? WORLD.train.v33 : null,
      ktxV35: WORLD.train && WORLD.train.v35 ? WORLD.train.v35 : null,
      ktxV36: WORLD.train && WORLD.train.v36 ? WORLD.train.v36 : null,
      ktxV37: WORLD.train && WORLD.train.v37 ? WORLD.train.v37 : null,
      trainCars: WORLD.train ? WORLD.train.nCars : 0, trainLen: WORLD.train ? +(WORLD.train.length || 0).toFixed(2) : 0,
      cos: { owned: M.cos.owned.slice(), equip: Object.assign({}, M.cos.equip), tab: SHOP_TAB },
      cosInfo: (typeof cosModelInfo === 'function' ? cosModelInfo(WORLD.train) : null),
      car: { owned: M.car.owned.slice(), equip: M.car.equip, tab: SHOP_TAB },
      passBy: (typeof Sound !== 'undefined' && Sound.passState) ? Sound.passState() : null,
      carInfo: (typeof carModelInfo === 'function' ? carModelInfo(WORLD.train) : null),
      winZ: WORLD.winZ, winYaw: WORLD.winYaw, winPitch: WORLD.winPitch, winRig: !!WORLD.winRig,
      winUI: !!document.querySelector('#viewSeg button[data-cam="window"]'),
      theme: WORLD.theme || '', dep: WORLD.depKo || '', trackMin: WORLD.trackMinZ || 0, trackMax: WORLD.trackMaxZ || 0, feat: WORLD.feat || {},
      frontVisible: WORLD.train && WORLD.train.frontDetails ? WORLD.train.frontDetails.visible : null,
      frontKids: WORLD.train && WORLD.train.frontDetails ? WORLD.train.frontDetails.children.length : 0,
      cs: (typeof CS !== 'undefined' && CS.state) ? CS.state() : null,
      spot: (() => { const sp = document.getElementById('tutSpot'); if (!sp || sp.classList.contains('hide')) return { shown: false };
        const hole = document.getElementById('spotHole').getBoundingClientRect(), tip = document.getElementById('spotTip').getBoundingClientRect();
        const t = sp.dataset.sel ? document.querySelector(sp.dataset.sel) : null; const tr = t ? t.getBoundingClientRect() : null;
        return { shown: true, sel: sp.dataset.sel || '', step: +sp.dataset.step || 0, hole: [hole.left, hole.top, hole.width, hole.height], tip: [tip.left, tip.top, tip.width, tip.height],
          tipText: document.getElementById('spotTip').textContent, target: tr ? [tr.left, tr.top, tr.width, tr.height] : null }; })(),
      err: (window.__updErr || window.__worldErr || window.__renderErr || window.__audErr || window.__showErr || window.__hudErr || window.__csErr || null)
    };
  },
  teleport(mBeforeStop, kmh){ if (!G.route) return; const sec = G.route.sections[G.secIdx]; G.pos = clamp(G.stopAt - mBeforeStop, 0, sec.len); G.vel = (kmh || 0) / 3.6; G.atStation = false; G.bannerShown = false; },
  jump(secIdx, frac, kmh){
    if (!G.route) return;
    clearAgents();
    G.secIdx = clamp(secIdx | 0, 0, G.route.sections.length - 1);
    setupSection();
    const sec = G.route.sections[G.secIdx];
    G.pos = clamp(frac * sec.len, 0, sec.len); G.vel = (kmh || 0) / 3.6; G.door = 'closed'; G.doorT = 0; G.agents = [];
    G.stopEval = null; G.passing = null; G.atStation = false; G.bannerShown = true; G.paused = false; G.camTrans = 0; G.done = false;
    G.ats = { active:false, type:'', t:0, beepT:0, cool:0, eb:false }; G.announced = false; G.hornHold = false; G.hornHoldT = 0;
    rebuildWorld(G.route, G.secIdx);
    applyNightMaterials(G.night);
    updateDoorsVisual();
  },
  addCoins(n){ addCoins(n); },
  addXp(n){ addXp(n); updateTitle(); },
  setLever(i){ setLever(i); },
  setCam(m){ setCam(m); },
  setFreePreset(p){ if (CAMHOLD.on) camHoldToggle(false); setFreePreset(p); updateFreeBar(); },
  toggleCamHold(v){ return camHoldToggle(v); },
  camHold(v){ return camHoldToggle(v); },
  freeOrbit(dAz, dEl){ freeOrbit(dAz, dEl); },
  setFree(az, el, r){ if (az !== undefined) FREE.az = az; if (el !== undefined) FREE.el = el; if (r !== undefined) FREE.r = r; },
  zoomFree(f){ freeZoom(f); },
  setPixelRatio(n){ window.__PR_OVERRIDE = n; resize3D(); },
  hold(v){ G.hold = !!v; },
  getCam(){
    return { mode: G.cam, hold: CAMHOLD.on, pos: [camera.position.x, camera.position.y, camera.position.z], target: [WORLD.camTarget.x, WORLD.camTarget.y, WORLD.camTarget.z], fov: camera.fov,
      free: { preset: FREE.preset, az: FREE.az, el: FREE.el, r: FREE.r } };
  },
  getAgents(){
    return WORLD.agents.filter(a => a.vis).map(a => ({ type: a.type, x: a.person.position.x, y: a.person.position.y, z: a.person.position.z,
      seg: a.seg, done: a.done, started: G.paxClock >= a.delay, vis: a.person.visible }));
  },
  getTraffic(){
    return { cars: WORLD.traffic.map(c => ({ z: c.group.position.z, zRel: c.zRel, x: c.group.position.x, kind: c.kind, visible: c.group.visible })),
      peds: WORLD.peds.map(q => ({ z: q.person.position.z, zRel: q.zRel, x: q.person.position.x, moving: q.person.userData.moving })) };
  },
  openShop(){ setScreen('shop'); }, openRoutes(){ setScreen('routes'); }, toTitle(){ setScreen('title'); },
  openShopTab(t){ SHOP_TAB = t || 'trains'; setScreen('shop'); },
  buyCos(key){ buyCos(key); }, equipCos(key){ equipCos(key); }, unequipCos(slot){ unequipCos(slot); },
  cosInfo(){ return (typeof cosModelInfo === 'function' ? cosModelInfo(WORLD.train) : null); },
  buyCar(id){ buyCar(id); }, equipCar(id){ equipCar(id); }, unequipCar(){ unequipCar(); },
  carInfo(){ return (typeof carModelInfo === 'function' ? carModelInfo(WORLD.train) : null); },
  personInfo(){ return (typeof personModelInfo === 'function') ? personModelInfo() : null; },
  passBy(){ return Sound.passState(); }, resetPass(){ Sound.passReset(); },
  toggleNight(v){ if (v === undefined) toggleNight(); else if (!!v !== G.night) toggleNight(); return G.night; },
  atsConfirm(){ return atsConfirm(); },
  setFreightChance(p){ G.freightChance = p === undefined ? 0.5 : +p; },
  setFreightForce(v){ G.freightForce = v || null; },
  honkPress(){ honkPress(); }, honkRelease(){ honkRelease(); },
  honk(mode){ if (mode === 'long'){ G.hornHold = true; G.hornHoldT = 1; honkRelease(); } else honk(); },
  startRun(id, opts){ startRun(id, opts || {}); },
  selectRoute(id){ S.selRoute = id; updateTitle(); },
  cutsceneStart(){ if (typeof CS !== 'undefined') CS.start(); },
  cutsceneStop(){ if (typeof CS !== 'undefined') CS.stop(); },
  cutsceneNext(){ if (typeof CS !== 'undefined') CS.next(); },
  cutsceneJump(idx, t, freeze){ if (typeof CS !== 'undefined') CS.jump(idx, t, freeze); },
  resetAll(){
    ['bm_coins','bm_xp','bm_license_tier','bm_owned_trains','bm_active_train','bm_best_score','bm_runs','bm_total_passengers','bm_tutorial_done','bm_cos_owned','bm_cos_equip','bm_car_owned','bm_car_equip'].forEach(k => { try { localStorage.removeItem(k); } catch(e){} });
    M.coins = 0; M.xp = 0; M.tier = 1; M.owned = ['t2000']; M.active = 't2000'; M.best = 0; M.runs = 0; M.totalPax = 0; M.tutDone = false;
    M.cos = loadCosState();
    M.car = loadCarState();
    // v3.7: 초기화 후 기본값을 다시 저장해 키 구조 유지 (기존 9키 + 꾸미기 2키)
    store.set('bm_coins', M.coins); store.set('bm_xp', M.xp); store.set('bm_license_tier', M.tier); store.set('bm_owned_trains', JSON.stringify(M.owned)); store.set('bm_active_train', M.active);
    store.set('bm_best_score', M.best); store.set('bm_runs', M.runs); store.set('bm_total_passengers', M.totalPax); store.set('bm_tutorial_done', '0');
    saveCosState(); saveCarState();
    updateTitle();
  }
};

/* ============================================================
   INIT
   ============================================================ */
buildLadder(); updateLadder(); updateViewSeg(); bindEvents(); setScreen('title');
const __gfxOk = initGfx();
if (__gfxOk){
  try { buildShowScene(); } catch(e){ window.__showBuildErr = String(e); }
  $('btnStart').disabled = false;
  $('ttLoad').textContent = IS_SOFTWARE ? '3D 엔진 준비 완료 · 운행 시작을 눌러 출발!' : '3D 엔진 준비 완료 · 운행 시작을 눌러 출발!';
  try { resize3D(); renderer.render(showScene, showCamera); } catch(e){ window.__firstRenderErr = String(e); }
}
requestAnimationFrame(loop);
