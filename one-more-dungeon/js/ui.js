/* ONE MORE DUNGEON — DOM UI: tabs, modals, tutorial, actions */
(function () {
  'use strict';
  window.OMD = window.OMD || {};
  var D = OMD.DATA;

  var ui = {
    tab: 'dungeon',
    selectedDungeon: 'goblin',
    gachaPayMode: 'tickets',
    codexFilter: 'all',
    synthSel: [],
    synthResult: null,
    modal: null,
    tutStep: 0,
    rolling: false,
    lastCanvasDraw: 0
  };

  function S() { return OMD.game.state; }
  function save() { OMD.save.saveState(S(), true); }
  function R(r) { return D.RARITIES[r]; }
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function fmt(n) {
    n = Math.floor(n || 0);
    if (n >= 100000000) return (n / 100000000).toFixed(1).replace(/\.0$/, '') + '억';
    if (n >= 10000) return (n / 10000).toFixed(1).replace(/\.0$/, '') + '만';
    return n.toLocaleString('ko-KR');
  }
  function pct(a, b) { return Math.max(0, Math.min(100, b > 0 ? (a / b) * 100 : 0)); }

  /* ---------- 토스트 / 저장 표시 ---------- */
  function toast(msg, type, ms) {
    var root = $('toastRoot');
    if (!root) return;
    var el = document.createElement('div');
    el.className = 'toast ' + (type || '');
    el.textContent = msg;
    root.appendChild(el);
    while (root.children.length > 3) root.removeChild(root.firstChild);
    setTimeout(function () { el.classList.add('out'); setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 320); }, ms || 1900);
  }
  var saveIndTimer = null;
  function flashSaved() {
    var el = $('saveIndicator');
    if (!el) return;
    el.classList.add('show');
    if (saveIndTimer) clearTimeout(saveIndTimer);
    saveIndTimer = setTimeout(function () { el.classList.remove('show'); }, 1100);
  }

  /* ---------- 상단 바 ---------- */
  function renderTopbar() {
    var s = S();
    var st = OMD.core.computeStats(s);
    var set = function (id, val, title) { var el = $(id); if (el) { el.textContent = val; if (title !== undefined) el.title = title; } };
    set('tbLevel', s.level);
    set('tbPower', fmt(st.power), String(st.power));
    set('tbGold', fmt(s.gold), String(s.gold));
    set('tbGems', fmt(s.gems), String(s.gems));
    set('tbTickets', fmt(s.tickets), String(s.tickets));
    set('tbMats', fmt(s.mats), String(s.mats));
  }

  function refreshAll() {
    renderTopbar();
    syncLangButtons();
    renderTab(ui.tab);
    if (ui.modal) renderModal();
  }

  /* 상단 바·전투 상단의 EN/KO 토글 버튼 표시를 현재 언어와 맞춘다 */
  function syncLangButtons() {
    var cur = (OMD.i18n && OMD.i18n.lang === 'ko') ? 'ko' : 'en';
    var btns = document.querySelectorAll('.lang-btn');
    for (var i = 0; i < btns.length; i++) {
      var en = btns[i].querySelector('.lg-en'), ko = btns[i].querySelector('.lg-ko');
      if (en) en.classList.toggle('on', cur === 'en');
      if (ko) ko.classList.toggle('on', cur === 'ko');
      btns[i].setAttribute('data-lang', cur);
    }
  }

  /* =========================================================
     탭 전환
  ========================================================= */
  function switchTab(tab) {
    if (ui.tab === tab) { renderTab(tab); return; }
    ui.tab = tab;
    var tabs = document.querySelectorAll('#main .tab');
    for (var i = 0; i < tabs.length; i++) tabs[i].classList.toggle('active', tabs[i].id === 'tab-' + tab);
    var navs = document.querySelectorAll('#bottomnav .nav-btn');
    for (var j = 0; j < navs.length; j++) navs[j].classList.toggle('active', navs[j].getAttribute('data-tab') === tab);
    renderTab(tab);
  }

  function renderTab(tab) {
    tab = tab || ui.tab;
    if (tab === 'dungeon') renderDungeon();
    else if (tab === 'gacha') renderGacha();
    else if (tab === 'equip') renderEquip();
    else if (tab === 'codex') renderCodex();
    else if (tab === 'shop') renderShop();
    var el = $('tab-' + tab);
    if (el) OMD.render.paintIcons(el);
  }

  /* =========================================================
     던전 탭
  ========================================================= */
  function eventInfo() {
    var ev = D.EVENT, now = Date.now();
    var start = new Date(ev.start).getTime(), end = new Date(ev.end).getTime();
    if (now < start) return { active: false, label: '오픈 예정', dday: '' };
    if (now >= end) return { active: false, label: '종료', dday: '종료' };
    return { active: true, label: '진행 중', dday: 'D-' + Math.max(1, Math.ceil((end - now) / 86400000)) };
  }

  function missionState(m) {
    var s = S();
    var cur = (s.daily.counts[m.type] || 0);
    var done = cur >= m.target;
    var claimed = !!s.daily.claimed[m.id];
    return { cur: Math.min(cur, m.target), done: done, claimed: claimed, claimable: done && !claimed };
  }
  function rewardText(r) {
    var p = [];
    if (r.gold) p.push('골드 ' + r.gold);
    if (r.gems) p.push('보석 ' + r.gems);
    if (r.tickets) p.push('티켓 ' + r.tickets);
    if (r.mats) p.push('강화석 ' + r.mats);
    if (r.pet) p.push('펫 ' + (D.ITEM_MAP[r.pet] ? D.ITEM_MAP[r.pet].name : r.pet));
    if (r.box) p.push(D.BOX_DEFS[r.box] ? D.BOX_DEFS[r.box].name : r.box);
    if (r.itemMinRarity !== undefined) p.push('장비 1개');
    return p.join(' · ');
  }

  function renderDungeon() {
    var s = S();
    var el = $('tab-dungeon');
    if (!el) return;
    var st = OMD.core.computeStats(s);
    var def = OMD.battle.getDungeonDef(ui.selectedDungeon);
    if (!def) { ui.selectedDungeon = 'goblin'; def = OMD.battle.getDungeonDef('goblin'); }
    var unlocked = OMD.battle.dungeonUnlocked(s, def);
    var ev = eventInfo();
    var claimableCount = D.DAILY_MISSIONS.filter(function (m) { return missionState(m).claimable; }).length;
    var streakPct = Math.min(50, (s.streak || 0) * 10);
    var bossM = D.MONSTERS[def.bossId] || { name: '???' };
    var rec = s.dungeons[def.id] || { clears: 0, bestFloor: 0, firstClearAt: null };
    var weeklyDef = OMD.battle.getDungeonDef('weekly');
    var weeklyBoss = D.MONSTERS[weeklyDef.bossId] ? D.MONSTERS[weeklyDef.bossId].name : '';
    var powerOk = st.power >= (def.recPower || 0) * 0.8;

    var h = '';
    // 배너 3종
    h += '<div class="banner-row">';
    h += '<button class="banner b-mission" data-act="open-modal" data-open="missions"><span class="bn-ic">✦</span><span class="bn-title">일일 미션</span><span class="bn-sub">' + (claimableCount ? claimableCount + '개 수령 가능' : '매일 초기화') + '</span>' + (claimableCount ? '<span class="bn-badge">' + claimableCount + '</span>' : '') + '</button>';
    h += '<button class="banner b-weekly" data-act="open-modal" data-open="weekly"><span class="bn-ic">♜</span><span class="bn-title">주간 던전</span><span class="bn-sub">' + (s.weekly.rewardClaimed ? '보상 수령 완료' : '특별 보상 대기') + '</span>' + (s.weekly.rewardClaimed ? '' : '<span class="bn-badge">!</span>') + '</button>';
    h += '<button class="banner b-event" data-act="open-modal" data-open="event"><span class="bn-ic">✹</span><span class="bn-title">한정 이벤트</span><span class="bn-sub">' + (ev.active ? ev.dday + ' · 별조각 ' + (s.event.points || 0) : ev.label) + '</span>' + (ev.active ? '<span class="bn-badge">' + (s.event.claimed ? (D.EVENT.milestones.length - (s.event.claimed || []).length) : D.EVENT.milestones.length) + '</span>' : '') + '</button>';
    h += '</div>';

    // ∞ 무한 모드 진입 카드 (던전 탭 최상단 고정 · 눈에 띄게)
    var eBest = s.endlessBest || 0;
    var eNextStage = Math.max(1, eBest + 1);
    var eNextTier = D.endlessTierForStage(eNextStage);
    var eNextTime = D.endlessTiming(eNextStage);
    h += '<div class="endless-card">';
    h += '<canvas id="endlessPreview" class="ec-art" width="84" height="84"></canvas>';
    h += '<div class="ec-info">';
    h += '<div class="ec-top"><span class="ec-inf">∞</span><span class="ec-title">무한 모드</span><span class="ec-tag">ENDLESS</span></div>';
    h += '<div class="ec-sub">끝없이 오르는 심연 · 보스 진화 · 타이밍 가속</div>';
    h += '<div class="ec-rec">최고 <b>' + eBest + '단계</b>' + (eBest > 0 ? ' · 도전 <b>STAGE ' + eNextStage + '</b>' : ' · 첫 도전!') + '</div>';
    h += '<div class="ec-next">다음 보스 <b style="color:' + eNextTier.c[2] + '">' + esc(eNextTier.title + ' ' + eNextTier.name) + '</b> · 타이밍 ×' + eNextTime.speedMult.toFixed(2) + '</div>';
    h += '</div>';
    h += '<button class="ec-go" data-act="enter-endless" aria-label="무한 모드 도전"><span class="ec-go-big">도전</span><span class="ec-go-sub">∞ START</span></button>';
    h += '</div>';

    // 연속 클리어 보너스
    h += '<div class="streak-card"><span class="streak-ic">✦</span><div class="streak-body"><div class="streak-title">연속 클리어 ' + (s.streak || 0) + '회' + (s.bestStreak ? ' <span class="section-sub">· 최고 ' + s.bestStreak + '회</span>' : '') + '</div><div class="streak-desc">' + (s.streak ? '다음 클리어 보상에 +' + Math.min(50, s.streak * 10) + '% 적용' : '연속으로 클리어할수록 보상이 최대 +50%까지 증가!') + '</div></div><span class="streak-pct">+' + streakPct + '%</span></div>';

    // 던전 쇼케이스
    h += '<div class="dungeon-showcase"><canvas id="dungeonPreview"></canvas>';
    h += '<div class="ds-overlay"><div class="ds-top"><div class="ds-name">' + esc(def.name) + '</div><div class="ds-tags"><span class="ds-tag">' + esc(def.tag || '') + '</span><span class="ds-tag">Lv.' + def.lv + '+</span><span class="ds-tag">' + def.floors + '층</span></div></div>';
    h += '<div class="ds-bottom"><div class="ds-desc">' + esc(def.desc || '') + '</div><div class="ds-boss"><canvas data-ic="boss:' + def.bossId + '" data-s="34"></canvas><div class="ds-boss-meta"><span class="ds-boss-label">BOSS</span><span class="ds-boss-name">' + esc(bossM.name) + '</span></div></div></div></div></div>';

    // 메타 정보
    h += '<div class="dungeon-meta-row">';
    h += '<div class="meta-box"><span class="meta-label">내 전투력</span><span class="meta-val">' + fmt(st.power) + '</span></div>';
    h += '<div class="meta-box"><span class="meta-label">추천 전투력</span><span class="meta-val ' + (powerOk ? 'ok' : 'warn') + '">' + fmt(def.recPower || 0) + '</span></div>';
    h += '<div class="meta-box"><span class="meta-label">도전 기록</span><span class="meta-val">' + (rec.clears || 0) + '회 클리어</span></div>';
    h += '</div>';

    // 던전 선택 칩
    h += '<div class="dungeon-chips">';
    OMD.battle.allDungeonChips(s).forEach(function (c) {
      var cdef = OMD.battle.getDungeonDef(c.id);
      var lock = !OMD.battle.dungeonUnlocked(s, cdef);
      h += '<button class="dchip' + (c.id === ui.selectedDungeon ? ' active' : '') + (lock ? ' locked' : '') + '" data-act="select-dungeon" data-id="' + c.id + '"><span>' + esc(c.name) + '</span><span class="dc-lv">' + (lock ? (c.id === 'event' ? '기간 종료' : 'Lv.' + c.lv + ' 필요') : 'Lv.' + c.lv + '+') + '</span></button>';
    });
    h += '</div>';

    // 입장 버튼
    var entryLabel = '던전 입장 ⚔';
    var disabled = '';
    if (!unlocked) { disabled = ' disabled'; entryLabel = def.isEvent && !ev.active ? '이벤트 종료' : 'Lv.' + def.lv + ' 이상 필요'; }
    h += '<div class="entry-row"><button class="entry-btn" data-act="enter-dungeon"' + disabled + '>' + entryLabel + '</button><button class="entry-side" data-act="open-modal" data-open="dungeon-info"><span>보상</span><span>정보</span></button></div>';

    // 일일 미션 요약
    h += '<div class="card"><div class="panel-title"><span>오늘의 미션</span><button class="link-btn" data-act="open-modal" data-open="missions">전체 보기 ▶</button></div><div class="mini-missions">';
    D.DAILY_MISSIONS.slice(0, 3).forEach(function (m) {
      var ms = missionState(m);
      var stateTxt = ms.claimed ? '수령 완료' : ms.done ? '수령 가능!' : ms.cur + '/' + m.target;
      h += '<div class="mini-mission-row"><span class="mm-text">' + esc(m.text) + '</span><span class="mm-state' + (ms.done && !ms.claimed ? ' done' : '') + '">' + stateTxt + '</span></div>';
    });
    h += '</div></div>';

    // 주간 던전 미리보기
    h += '<div class="card"><div class="panel-title"><span>주간 던전 · 혼돈의 투기장</span><span class="pt-sub">' + esc(s.weekly.week || OMD.save.weekKey()) + '</span></div><div style="font-size:11px;color:#b8c2e0;font-weight:700;line-height:1.5">이번 주 보스: <b style="color:#ffd35a">' + esc(weeklyBoss) + '</b> · ' + D.WEEKLY.floors + '층<br>주 1회 한정 보상: ' + rewardText(D.WEEKLY.weeklyReward) + ' + 장비 1개(영웅 이상 확정)<br><span style="color:' + (s.weekly.rewardClaimed ? '#4fd67a' : '#ffcf6b') + '">' + (s.weekly.rewardClaimed ? '이번 주 보상 수령 완료' : '이번 주 보상 수령 가능!') + '</span></div></div>';

    el.innerHTML = h;
    OMD.render.paintIcons(el);
  }

  /* =========================================================
     가챠 탭
  ========================================================= */
  function pullPlan(count) {
    var s = S();
    var c = OMD.gacha.COST[count];
    if (ui.gachaPayMode === 'gems') {
      return { useTickets: false, label: '보석 ' + c.gems + '개', ok: s.gems >= c.gems };
    }
    if (s.tickets >= c.tickets) return { useTickets: true, label: '가챠 티켓 ' + c.tickets + '장', ok: true };
    return { useTickets: false, label: '보석 ' + c.gems + '개', ok: s.gems >= c.gems };
  }

  function renderGacha() {
    var s = S();
    var el = $('tab-gacha');
    if (!el) return;
    var pity = OMD.gacha.pityStatus(s.gacha.pity);
    var p1 = pullPlan(1), p10 = pullPlan(10);
    var colors = { rare: '#4fa8ff', epic: '#b46bff', legend: '#ffb84d', mythic: '#ff4f6d' };

    var h = '';
    h += '<div class="gacha-hero"><canvas id="altarCanvas"></canvas><div class="gh-overlay"><div class="gh-title">별의 제단</div><div style="display:flex;align-items:center;gap:6px"><span class="gh-sub">무기 · 갑옷 · 반지 · 펫 · 특수능력</span><button class="rate-btn" data-act="open-modal" data-open="rates">확률 보기</button></div></div></div>';

    // 천장 패널
    h += '<div class="card pity-panel"><div class="panel-title"><span>천장 카운터</span><span class="pt-sub">누적 ' + s.gacha.totalPulls + '회 소환</span></div>';
    pity.forEach(function (p) {
      var w = pct(p.current, p.threshold);
      h += '<div class="pity-row"><span class="pity-label">' + p.label + '</span><div class="pity-bar"><div class="pity-fill" style="width:' + w + '%;background:' + colors[p.key] + '"></div></div><span class="pity-remain' + (p.remain <= 10 ? ' near' : '') + '">' + p.threshold + '회까지 ' + p.remain + '회</span></div>';
    });
    h += '<div style="font-size:10px;color:#8b96b8;font-weight:700;margin-top:6px;line-height:1.45">50회 희귀 이상 · 100회 영웅 이상 · 200회 전설 이상 · 300회 신화 이상 확정. (매 횟수는 해당 등급 이상 획득 시 초기화)</div></div>';

    // 소환 버튼
    h += '<div class="gacha-actions">';
    h += '<button class="pull-btn single" data-act="pull" data-count="1"><b>1회 소환 ✦</b><span>' + p1.label + '</span></button>';
    h += '<button class="pull-btn ten" data-act="pull" data-count="10"><b>10회 소환 ✦✦</b><span>' + p10.label + '</span></button>';
    h += '</div>';
    h += '<div class="paymode-row"><span>결제 수단</span><button class="paymode-btn' + (ui.gachaPayMode === 'tickets' ? ' active' : '') + '" data-act="paymode" data-mode="tickets">티켓 우선 (보유 ' + s.tickets + ')</button><button class="paymode-btn' + (ui.gachaPayMode === 'gems' ? ' active' : '') + '" data-act="paymode" data-mode="gems">보석 우선 (보유 ' + fmt(s.gems) + ')</button></div>';

    // 최근 소환
    h += '<div class="card"><div class="panel-title"><span>최근 소환</span><span class="pt-sub">' + (s.gacha.history.length ? '최신순' : '') + '</span></div>';
    if (!s.gacha.history.length) {
      h += '<div class="empty-note">아직 소환 기록이 없습니다.<br>별의 제단에서 첫 소환을 시작해 보세요!</div>';
    } else {
      h += '<div class="history-card">';
      s.gacha.history.slice(0, 15).forEach(function (hh) {
        var it = D.ITEM_MAP[hh.id];
        if (!it) return;
        var rr = R(hh.rarity);
        h += '<div class="hist-row"><canvas data-ic="item:' + it.id + '" data-s="28"></canvas><span class="hist-name">' + esc(it.name) + '</span>' + (hh.forced ? '<span class="hist-new" style="color:#ff8a9a">천장</span>' : '') + (hh.isNew ? '<span class="hist-new">NEW</span>' : '') + '<span class="hist-rar" style="color:' + rr.color + '">' + rr.name + '</span></div>';
      });
      h += '</div>';
    }
    h += '</div>';
    el.innerHTML = h;
    OMD.render.paintIcons(el);
  }

  /* =========================================================
     장비 탭
  ========================================================= */
  var PASSIVE_TEXT = {
    atkPct: function (v) { return '공격력 +' + v + '%'; },
    hpPct: function (v) { return '생명력 +' + v + '%'; },
    defPct: function (v) { return '방어력 +' + v + '%'; },
    critFlat: function (v) { return '치명타 확률 +' + v + '%'; },
    critDmgPct: function (v) { return '치명타 피해 +' + v + '%'; },
    skillDmgPct: function (v) { return '스킬 피해 +' + v + '%'; },
    bossDmgPct: function (v) { return '보스 피해 +' + v + '%'; },
    lifestealPct: function (v) { return '흡혈 ' + v + '%'; },
    goldPct: function (v) { return '골드 획득 +' + v + '%'; },
    cdPct: function (v) { return '쿨타임 -' + v + '%'; }
  };
  function itemStatsParts(item, enh) {
    var parts = [];
    var mul = 1 + 0.08 * (enh || 0);
    if (item.stats) {
      if (item.stats.atk) parts.push('공격력 +' + Math.round(item.stats.atk * mul));
      if (item.stats.hp) parts.push('생명력 +' + Math.round(item.stats.hp * mul));
      if (item.stats.def) parts.push('방어력 +' + Math.round(item.stats.def * mul));
      if (item.stats.crit) parts.push('치명타 +' + (Math.round(item.stats.crit * mul * 10) / 10) + '%');
      if (item.stats.critDmg) parts.push('치명타 피해 +' + Math.round(item.stats.critDmg * mul) + '%');
    }
    if (item.passive) {
      Object.keys(item.passive).forEach(function (k) {
        if (PASSIVE_TEXT[k]) parts.push(PASSIVE_TEXT[k](Math.round(item.passive[k] * mul * 10) / 10));
      });
    }
    return parts;
  }
  function itemStatsText(item, enh) { return itemStatsParts(item, enh).join(', '); }

  var SLOT_LABELS = { weapon: '무기', armor: '갑옷', ring: '반지', pet: '펫', skill1: '특수능력 1', skill2: '특수능력 2' };

  function slotHtml(slotKey, uid) {
    var s = S();
    var inst = uid ? OMD.core.getInst(s, uid) : null;
    var item = inst ? OMD.core.itemOf(inst) : null;
    if (!inst || !item) {
      return '<button class="slot empty" data-act="open-slot" data-slot="' + slotKey + '"><span class="slot-plus">+</span><span class="slot-meta"><span class="slot-label">' + SLOT_LABELS[slotKey] + '</span><span class="slot-name">비어 있음</span><span class="slot-sub">탭하여 장착</span></span></button>';
    }
    var rr = R(item.rarity);
    return '<button class="slot r-' + rr.key + '" data-act="open-slot" data-slot="' + slotKey + '"><canvas data-ic="item:' + item.id + '" data-s="46"></canvas><span class="slot-meta"><span class="slot-label">' + SLOT_LABELS[slotKey] + '</span><span class="slot-name">' + esc(item.name) + (inst.enh ? ' +' + inst.enh : '') + '</span><span class="slot-sub" style="color:' + rr.color + '">' + rr.name + ' · ' + (item.passive && !item.stats ? '특수능력' : D.TYPE_NAMES[item.type]) + '</span></span></button>';
  }

  function renderEquip() {
    var s = S();
    var el = $('tab-equip');
    if (!el) return;
    var st = OMD.core.computeStats(s);
    var need = OMD.save.expNeeded(s.level);
    var eq = s.equipped;

    var h = '';
    // 캐릭터 카드
    h += '<div class="card char-card"><div class="char-top"><div class="char-avatar"><canvas data-ic="hero" data-s="64"></canvas></div><div class="char-info"><div class="char-name-row"><span class="char-name">모험가 · Lv.' + s.level + '</span><span class="char-power">전투력 <b>' + fmt(st.power) + '</b></span></div><div class="exp-row"><span class="exp-label">EXP</span><div class="exp-bar"><div class="exp-fill" style="width:' + pct(s.exp, need) + '%"></div></div><span class="exp-num">' + s.exp + ' / ' + need + '</span></div></div></div>';
    h += '<div class="stats-grid">';
    var cells = [
      ['생명력', fmt(st.maxHp)], ['공격력', fmt(st.atk)], ['방어력', fmt(st.def)], ['치명타', st.crit + '%'],
      ['치명타 피해', st.critDmg + '%'], ['스킬 피해', '+' + Math.round(st.skillDmgPct) + '%'], ['보스 피해', '+' + Math.round(st.bossDmgPct) + '%'],
      ['흡혈', st.lifestealPct + '%'], ['골드 획득', '+' + Math.round(st.goldPct) + '%'], ['쿨타임 감소', Math.round(st.cdPct) + '%']
    ];
    cells.forEach(function (c) { h += '<div class="stat-cell"><span class="stat-label">' + c[0] + '</span><span class="stat-val">' + c[1] + '</span></div>'; });
    h += '</div></div>';

    // 장비 슬롯
    h += '<div class="equip-section-title"><span>장비 슬롯</span><span class="section-sub">탭하여 교체 · 강화</span></div>';
    h += '<div class="slot-grid">' + slotHtml('weapon', eq.weapon) + slotHtml('armor', eq.armor) + slotHtml('ring', eq.ring) + slotHtml('pet', eq.pet) + '</div>';

    // 특수능력 슬롯 + 합성 버튼
    h += '<div class="equip-section-title"><span>특수능력</span><span class="section-sub">최대 2개 장착</span></div>';
    h += '<div class="slot-grid">' + slotHtml('skill1', eq.skill1) + slotHtml('skill2', eq.skill2) + '</div>';
    h += '<div style="display:flex;gap:6px;margin-bottom:10px"><button class="btn full small" data-act="open-synth">⚗ 장비 합성</button><button class="btn full small btn-blue" data-act="auto-equip">✦ 추천 장착</button></div>';

    // 액티브 스킬
    var unlocked = {};
    OMD.core.unlockedSkills(s).forEach(function (u) { unlocked[u.def.id] = u; });
    h += '<div class="equip-section-title"><span>액티브 스킬</span><span class="section-sub">레벨 해금 · 강화</span></div><div class="skill-list">';
    D.SKILLS.forEach(function (def) {
      var lv = s.skills[def.id] || 1;
      var isUnlocked = s.level >= def.lv;
      if (!isUnlocked) {
        h += '<div class="skill-row locked"><canvas data-ic="skill:' + def.id + '" data-s="36"></canvas><div class="skill-row-info"><div class="skill-row-name">' + def.name + '</div><div class="skill-row-desc">' + def.desc + '</div></div><span class="locked-note">Lv.' + def.lv + ' 해금</span></div>';
        return;
      }
      var u = unlocked[def.id];
      var desc = def.type === 'heal' ? ('최대 생명력의 ' + Math.round(u.healPct) + '% 회복') : def.type === 'buff' ? (def.buffDur + '초간 공격력 +' + Math.round(u.buffAtkPct) + '%') : (def.desc.replace(/[\d.]+%/, Math.round(u.mult * 100) + '%') + (def.stun ? ', ' + def.stun + '초 기절' : ''));
      var cost = OMD.core.skillUpgradeCost(lv);
      var canUp = lv < OMD.core.SKILL_MAX_LV;
      var afford = s.gold >= cost.gold && s.mats >= cost.mats;
      h += '<div class="skill-row"><canvas data-ic="skill:' + def.id + '" data-s="36"></canvas><div class="skill-row-info"><div class="skill-row-name">' + def.name + ' <span class="slv">Lv.' + lv + '</span></div><div class="skill-row-desc">' + desc + ' · 쿨타임 ' + def.cd + '초</div></div>' + (canUp ? '<div class="skill-up-btn"><button class="btn tiny' + (afford ? ' btn-primary' : '') + '" data-act="upgrade-skill" data-id="' + def.id + '"' + (afford ? '' : ' disabled') + '>강화</button><small>' + fmt(cost.gold) + 'G · ' + cost.mats + '석</small></div>' : '<span class="locked-note">MAX</span>') + '</div>';
    });
    h += '</div>';
    el.innerHTML = h;
    OMD.render.paintIcons(el);
  }

  /* =========================================================
     도감 탭
  ========================================================= */
  function renderCodex() {
    var s = S();
    var el = $('tab-codex');
    if (!el) return;
    var total = D.ITEMS.length;
    var found = OMD.core.codexCount(s);

    var h = '';
    h += '<div class="card codex-head"><div class="codex-progress-row"><div class="bar"><div class="bar-fill gold" style="width:' + pct(found, total) + '%"></div></div><span class="codex-count">' + found + ' / ' + total + '</span></div>';
    h += '<div class="codex-rewards">';
    D.CODEX_REWARDS.forEach(function (rw) {
      var claimed = s.codexClaimed.indexOf(rw.count) >= 0;
      var claimable = !claimed && found >= rw.count;
      h += '<button class="codex-reward-btn' + (claimed ? ' claimed' : claimable ? ' claimable' : ' locked') + '" data-act="codex-reward" data-count="' + rw.count + '"' + (claimable ? '' : ' disabled') + '><b>' + rw.count + '종</b><span>' + (claimed ? '수령 완료' : claimable ? '수령 가능!' : '미달성') + '</span></button>';
    });
    h += '</div></div>';

    var filters = [['all', '전체']].concat(D.TYPE_ORDER.map(function (t) { return [t, D.TYPE_NAMES[t]]; }));
    h += '<div class="filter-row">';
    filters.forEach(function (f) {
      h += '<button class="fchip' + (ui.codexFilter === f[0] ? ' active' : '') + '" data-act="codex-filter" data-type="' + f[0] + '">' + f[1] + '</button>';
    });
    h += '</div>';

    var list = D.ITEMS.slice();
    if (ui.codexFilter === 'all') {
      list.sort(function (a, b) { return (D.TYPE_ORDER.indexOf(a.type) - D.TYPE_ORDER.indexOf(b.type)) || (a.rarity - b.rarity); });
    } else {
      list = list.filter(function (it) { return it.type === ui.codexFilter; });
      list.sort(function (a, b) { return a.rarity - b.rarity; });
    }
    h += '<div class="codex-grid">';
    list.forEach(function (it) {
      var entry = s.codex[it.id];
      var rr = R(it.rarity);
      if (entry) {
        h += '<button class="codex-card r-' + rr.key + '" data-act="codex-item" data-id="' + it.id + '">' + ((entry.count || 1) > 1 ? '<span class="cc-count">×' + entry.count + '</span>' : '') + '<canvas data-ic="item:' + it.id + '" data-s="52"></canvas><span class="cc-name">' + esc(it.name) + '</span><span class="cc-rar" style="color:' + rr.color + '">' + rr.name + '</span></button>';
      } else {
        h += '<button class="codex-card locked" data-act="codex-item" data-id="' + it.id + '"><canvas data-ic="item:' + it.id + '" data-s="52" data-sil="1"></canvas><span class="cc-name">???</span><span class="cc-rar" style="color:' + rr.color + ';opacity:.65">' + rr.name + '</span></button>';
      }
    });
    h += '</div>';
    el.innerHTML = h;
    OMD.render.paintIcons(el);
  }

  /* =========================================================
     상점 탭
  ========================================================= */
  function renderShop() {
    var s = S();
    var el = $('tab-shop');
    if (!el) return;
    var h = '';
    h += '<div class="card shop-head"><div class="shop-head-info"><div class="shop-head-title">잡화 상점</div><div class="shop-head-desc">골드와 보석으로 체력 포션 · 티켓 · 강화석 · 특별 상자 구매</div></div><button class="btn small' + (s.shop.supplyClaimed ? '' : ' btn-primary') + '" data-act="shop-supply"' + (s.shop.supplyClaimed ? ' disabled' : '') + '>' + (s.shop.supplyClaimed ? '보급 완료' : '일일 보급 받기') + '</button></div>';
    h += '<div class="shop-list">';
    D.SHOP.forEach(function (item) {
      var bought = s.shop.bought[item.id] || 0;
      var soldOut = bought >= item.limit;
      var can = true;
      if (item.price.gold && s.gold < item.price.gold) can = false;
      if (item.price.gems && s.gems < item.price.gems) can = false;
      var ico = '';
      if (item.give.potions) ico = '<canvas data-ic="gen:potion:4dff88" data-s="44"></canvas>';
      else if (item.give.tickets) ico = '<canvas data-ic="gen:ticket" data-s="44"></canvas>';
      else if (item.give.mats) ico = '<canvas data-ic="gen:mat" data-s="44"></canvas>';
      else if (item.give.box) ico = '<canvas data-ic="gen:box:' + D.BOX_DEFS[item.give.box].color.replace('#', '') + '" data-s="44"></canvas>';
      var priceHtml = item.price.gold ? '<span class="price-chip">골드 ' + fmt(item.price.gold) + '</span>' : '<span class="price-chip gem">보석 ' + fmt(item.price.gems) + '</span>';
      h += '<div class="shop-item">' + ico + '<div class="shop-info"><div class="shop-name">' + esc(item.name) + '</div><div class="shop-desc">' + esc(item.desc) + '</div><div class="shop-limit">오늘 구매 ' + bought + ' / ' + item.limit + '</div></div><div class="shop-buy">' + priceHtml + '<button class="btn small' + (!soldOut && can ? ' btn-primary' : '') + '" data-act="shop-buy" data-id="' + item.id + '"' + (soldOut || !can ? ' disabled' : '') + '>' + (soldOut ? '품절' : '구매') + '</button></div></div>';
    });
    h += '</div>';
    el.innerHTML = h;
    OMD.render.paintIcons(el);
  }

  /* =========================================================
     모달
  ========================================================= */
  function openModal(type, data) {
    ui.modal = { type: type, data: data || {} };
    if (type === 'synth') { ui.synthSel = []; ui.synthResult = null; }
    renderModal();
    OMD.audio.sfx('open');
  }
  function closeModal() {
    ui.modal = null;
    var root = $('modalRoot');
    if (root) root.innerHTML = '';
    OMD.audio.sfx('close');
  }
  function modalShell(title, bodyHtml, center) {
    return '<div class="modal-backdrop" data-act="modal-backdrop"><div class="modal-sheet' + (center ? ' center' : '') + '"><div class="modal-head"><div class="modal-title">' + title + '</div><button class="modal-close" data-act="close-modal" aria-label="닫기">✕</button></div><div class="modal-body">' + bodyHtml + '</div></div></div>';
  }
  function renderModal() {
    var root = $('modalRoot');
    if (!root) return;
    if (!ui.modal) { root.innerHTML = ''; return; }
    var type = ui.modal.type, data = ui.modal.data || {};
    var s = S();
    var html = '';
    if (type === 'missions') {
      html = modalShell('일일 미션', renderMissionsBody());
    } else if (type === 'weekly') {
      html = modalShell('주간 던전 · 혼돈의 투기장', renderWeeklyBody());
    } else if (type === 'event') {
      html = modalShell('한정 이벤트 · ' + D.EVENT.name, renderEventBody());
    } else if (type === 'rates') {
      html = modalShell('소환 확률 & 천장', renderRatesBody());
    } else if (type === 'settings') {
      html = modalShell('설정', renderSettingsBody());
    } else if (type === 'dungeon-info') {
      html = modalShell('던전 보상 정보', renderDungeonInfoBody());
    } else if (type === 'slot') {
      html = modalShell(SLOT_LABELS[data.slot] + ' 관리', renderSlotBody(data.slot));
    } else if (type === 'synth') {
      html = modalShell('장비 합성', renderSynthBody());
    } else if (type === 'codex-item') {
      html = modalShell('도감 상세', renderCodexItemBody(data.id));
    } else if (type === 'box-result') {
      html = modalShell((D.BOX_DEFS[data.box] ? D.BOX_DEFS[data.box].name : '상자') + ' 결과', renderBoxResultBody(data));
    }
    root.innerHTML = html;
    OMD.render.paintIcons(root);
  }

  function renderMissionsBody() {
    var s = S();
    var claimable = D.DAILY_MISSIONS.filter(function (m) { return missionState(m).claimable; }).length;
    var h = '<div style="font-size:11px;color:#b8c2e0;font-weight:700;margin-bottom:8px">오늘의 미션 · 매일 자정(한국 시간) 초기화 · 수령 가능 <b style="color:#ffcf6b">' + claimable + '개</b></div>';
    D.DAILY_MISSIONS.forEach(function (m) {
      var ms = missionState(m);
      h += '<div class="mission-row"><div class="mission-info"><div class="mission-text"><span>' + esc(m.text) + '</span><span class="m-prog' + (ms.done ? ' done' : '') + '">' + ms.cur + ' / ' + m.target + '</span></div><div class="mission-reward">보상: ' + rewardText(m.reward) + '</div><div class="bar"><div class="bar-fill' + (ms.done ? ' green' : '') + '" style="width:' + pct(ms.cur, m.target) + '%"></div></div></div><button class="btn small' + (ms.claimable ? ' btn-primary' : '') + '" data-act="claim-mission" data-id="' + m.id + '"' + (ms.claimable ? '' : ' disabled') + '>' + (ms.claimed ? '완료' : ms.claimable ? '수령' : '진행중') + '</button></div>';
    });
    return h;
  }

  function renderWeeklyBody() {
    var s = S();
    var def = OMD.battle.getDungeonDef('weekly');
    var bossM = D.MONSTERS[def.bossId];
    var st = OMD.core.computeStats(s);
    var h = '';
    h += '<div class="detail-box"><div class="detail-head"><canvas data-ic="boss:' + def.bossId + '" data-s="64"></canvas><div><div class="detail-name" style="color:#ffd35a">' + esc(def.name) + '</div><div class="detail-sub">' + (s.weekly.week || OMD.save.weekKey()) + ' · 이번 주 보스: ' + esc(bossM ? bossM.name : '') + '</div></div></div>';
    h += '<div class="detail-desc">' + esc(def.desc) + '</div>';
    h += '<div class="detail-stats"><div class="detail-stat"><span>층수</span><span>' + def.floors + '층</span></div><div class="detail-stat"><span>필요 레벨</span><span>Lv.' + def.lv + '+</span></div><div class="detail-stat"><span>추천 전투력</span><span>' + fmt(def.recPower) + '</span></div><div class="detail-stat"><span>내 전투력</span><span>' + fmt(st.power) + '</span></div></div></div>';
    h += '<div class="modal-section-title">주간 한정 보상 (주 1회)</div>';
    h += '<div class="note-box"><b>' + rewardText(def.weeklyReward) + '</b> + 영웅 이상 확정 장비 1개<br><span style="color:' + (s.weekly.rewardClaimed ? '#4fd67a' : '#ffcf6b') + '">' + (s.weekly.rewardClaimed ? '이번 주 보상 수령 완료 · 도전은 계속 가능' : '이번 주 보상 수령 가능!') + '</span></div>';
    h += '<div style="margin-top:10px"><button class="btn btn-primary full" data-act="enter-weekly"' + (s.level < def.lv ? ' disabled' : '') + '>' + (s.level < def.lv ? 'Lv.' + def.lv + ' 이상 필요' : '주간 던전 도전 ⚔') + '</button></div>';
    return h;
  }

  function renderEventBody() {
    var s = S();
    var ev = D.EVENT;
    var info = eventInfo();
    var def = OMD.battle.getDungeonDef('event');
    var bossM = D.MONSTERS[def.bossId];
    var pts = s.event.points || 0;
    var claimed = s.event.claimed || [];
    var h = '';
    h += '<div class="detail-box"><div class="detail-head"><canvas data-ic="boss:' + def.bossId + '" data-s="64"></canvas><div><div class="detail-name" style="color:#7ffff4">' + esc(ev.name) + '</div><div class="detail-sub">' + info.label + (info.dday ? ' · ' + info.dday : '') + ' · 2026.12.18 ~ 2027.01.03</div></div></div>';
    h += '<div class="detail-desc">' + esc(ev.desc) + '</div>';
    h += '<div style="display:flex;align-items:center;justify-content:space-between;margin-top:8px;padding:6px 9px;border-radius:9px;background:rgba(127,255,244,0.1);border:1px solid rgba(127,255,244,0.35)"><span style="font-size:11px;font-weight:800;color:#b8f6f0">모은 별조각</span><span style="font-size:15px;font-weight:900;color:#7ffff4">✦ ' + pts + '</span></div></div>';
    h += '<div class="modal-section-title">이벤트 보상</div>';
    ev.milestones.forEach(function (ms) {
      var done = pts >= ms.points;
      var isClaimed = claimed.indexOf(ms.points) >= 0;
      h += '<div class="milestone-row"><div class="ms-pts"><b>' + ms.points + '</b><span>별조각</span></div><div class="ms-info"><div class="ms-label">' + esc(ms.label) + '</div><div class="ms-state">' + (isClaimed ? '수령 완료' : done ? '수령 가능!' : (pts + ' / ' + ms.points)) + '</div><div class="bar"><div class="bar-fill' + (done ? ' green' : '') + '" style="width:' + pct(pts, ms.points) + '%"></div></div></div><button class="btn small' + (!isClaimed && done ? ' btn-primary' : '') + '" data-act="claim-event" data-points="' + ms.points + '"' + (!isClaimed && done ? '' : ' disabled') + '>' + (isClaimed ? '완료' : '수령') + '</button></div>';
    });
    h += '<div class="note-box">이벤트 던전 <b>별빛 유적</b> 클리어 시 별조각 획득 · 첫 클리어 시 보석 +100, 강화석 +10</div>';
    h += '<div style="margin-top:10px"><button class="btn btn-primary full" data-act="enter-event"' + (!info.active || s.level < def.lv ? ' disabled' : '') + '>' + (!info.active ? '이벤트 종료' : s.level < def.lv ? 'Lv.' + def.lv + ' 이상 필요' : '이벤트 던전 도전 ✦') + '</button></div>';
    return h;
  }

  function renderRatesBody() {
    var rows = OMD.gacha.rateTable();
    var sum = rows.reduce(function (a, r) { return a + parseFloat(r.percent); }, 0);
    var h = '<div class="modal-section-title">등급별 기본 확률</div>';
    rows.forEach(function (r) {
      h += '<div class="rate-row"><span class="rr-name"><span class="rr-dot" style="background:' + r.color + ';box-shadow:0 0 8px ' + r.color + '"></span><span style="color:' + r.color + '">' + r.name + '</span></span><span class="rr-pct">' + r.percent + '%</span></div>';
    });
    h += '<div class="rate-row" style="border:1px solid rgba(255,207,107,.4)"><span class="rr-name">합계</span><span class="rr-pct" style="color:#ffcf6b">' + sum.toFixed(2) + '%</span></div>';
    h += '<div class="modal-section-title">천장 시스템</div>';
    D.PITY.forEach(function (p) {
      h += '<div class="rate-row"><span class="rr-name">' + p.threshold + '회 소환</span><span class="rr-pct">' + p.label + ' 확정</span></div>';
    });
    h += '<div class="note-box"><b>·</b> 천장 카운터는 각 등급 이상을 획득하면 0으로 초기화됩니다. (예: 영웅을 뽑으면 희귀·영웅 카운터 초기화)<br><b>·</b> 천장 발동 시 해당 등급 이상 풀에서 기본 가중치 비율로 추첨됩니다.<br><b>·</b> 뽑은 아이템은 <b>도감에 자동 등록</b>되며, 중복 아이템은 <b>강화석(강화 재료)으로 자동 변환</b>됩니다.<br><b>·</b> 1회 소환: 보석 100개 또는 티켓 1장 / 10회 소환: 보석 900개 또는 티켓 10장</div>';
    return h;
  }

  function renderDungeonInfoBody() {
    var s = S();
    var def = OMD.battle.getDungeonDef(ui.selectedDungeon);
    var first = def.firstClear || {};
    var pet = def.petId ? D.ITEM_MAP[def.petId] : null;
    var h = '';
    h += '<div class="detail-box"><div class="detail-name" style="color:' + def.accent + '">' + esc(def.name) + '</div><div class="detail-sub">' + esc(def.tag || '') + ' · Lv.' + def.lv + '+ · ' + def.floors + '층 · 추천 전투력 ' + fmt(def.recPower || 0) + '</div><div class="detail-desc">' + esc(def.desc || '') + '</div></div>';
    h += '<div class="modal-section-title">보상 정보</div>';
    h += '<div class="rate-row"><span class="rr-name">클리어 골드</span><span class="rr-pct">' + fmt(def.gold[0]) + ' ~ ' + fmt(def.gold[1]) + '</span></div>';
    h += '<div class="rate-row"><span class="rr-name">클리어 보석</span><span class="rr-pct">' + def.gems[0] + ' ~ ' + def.gems[1] + '</span></div>';
    h += '<div class="rate-row"><span class="rr-name">보스 상자 장비 확률</span><span class="rr-pct">50%</span></div>';
    h += '<div class="rate-row"><span class="rr-name">✨ 특별 보상 확률</span><span class="rr-pct">1% (전설 이상 확정)</span></div>';
    if (pet) {
      var rr = R(pet.rarity);
      h += '<div class="item-row" style="margin-top:8px"><canvas data-ic="item:' + pet.id + '" data-s="46"></canvas><div class="item-row-info"><div class="item-row-name">' + esc(pet.name) + ' <span class="eq-tag">고유 펫</span></div><div class="item-row-sub"><span style="color:' + rr.color + '">' + rr.name + '</span> · 첫 클리어 100% 지급 · 이후 보스 처치 시 8% 확률</div></div></div>';
    }
    if (first.gems || first.mats) h += '<div class="note-box">첫 클리어 보너스: ' + (first.gems ? '보석 +' + first.gems + ' ' : '') + (first.mats ? '강화석 +' + first.mats : '') + '</div>';
    h += '<div class="note-box">실패(포기)해도 그때까지 모은 보상의 <b>절반</b>을 획득합니다. 연속 클리어 시 골드·보석 보상이 보너스(+10%/연속, 최대 +50%)를 받습니다.</div>';
    return h;
  }

  function renderSettingsBody() {
    var s = S();
    var h = '';
    var curLang = (s.settings.lang === 'ko') ? 'ko' : 'en';
    h += '<div class="setting-row"><span>Language · 언어</span><span class="lang-toggle"><button class="toggle-btn' + (curLang === 'en' ? ' on' : '') + '" data-act="set-lang" data-lang="en">EN</button><button class="toggle-btn' + (curLang === 'ko' ? ' on' : '') + '" data-act="set-lang" data-lang="ko">KO</button></span></div>';
    h += '<div class="setting-row"><span>효과음 (SFX)</span><button class="toggle-btn' + (s.settings.sfx ? ' on' : '') + '" data-act="toggle-sfx">' + (s.settings.sfx ? '켜짐' : '꺼짐') + '</button></div>';
    h += '<div class="setting-row"><span>배경 음악 (BGM)</span><button class="toggle-btn' + (s.settings.music ? ' on' : '') + '" data-act="toggle-music">' + (s.settings.music ? '켜짐' : '꺼짐') + '</button></div>';
    h += '<div class="setting-row"><span>튜토리얼 다시 보기</span><button class="btn small" data-act="replay-tutorial">시작</button></div>';
    h += '<div class="setting-row"><span>저장 초기화</span><button class="btn small danger" data-act="reset-data">초기화</button></div>';
    var lastD = new Date(s.lastSeen || Date.now());
    function pad2(n) { return String(n).padStart(2, '0'); }
    var lastTxt = lastD.getFullYear() + '-' + pad2(lastD.getMonth() + 1) + '-' + pad2(lastD.getDate()) + ' ' + pad2(lastD.getHours()) + ':' + pad2(lastD.getMinutes()) + ':' + pad2(lastD.getSeconds());
    h += '<div class="note-box" style="margin-top:10px"><b>ONE MORE DUNGEON</b> v1.0<br>데이터는 이 기기의 브라우저 저장소(LocalStorage)에 자동 저장됩니다.<br>최근 저장: ' + lastTxt + '</div>';
    return h;
  }

  function renderSlotBody(slot) {
    var s = S();
    var isSkillSlot = slot === 'skill1' || slot === 'skill2';
    var type = isSkillSlot ? 'skill' : slot;
    var items = s.inventory.filter(function (inst) { var it = OMD.core.itemOf(inst); return it && it.type === type; });
    items.sort(function (a, b) {
      var ia = OMD.core.itemOf(a), ib = OMD.core.itemOf(b);
      var ea = OMD.core.slotOf(s, a.uid) ? 1 : 0, eb = OMD.core.slotOf(s, b.uid) ? 1 : 0;
      return (eb - ea) || (ib.rarity - ia.rarity) || (b.enh - a.enh);
    });
    var h = '';
    var eqKeys = isSkillSlot ? ['skill1', 'skill2'] : [slot];
    if (isSkillSlot) {
      h += '<div class="synth-bar"><div class="sb-slots">특수능력 슬롯<br><b style="color:#ffcf6b">1번: ' + (s.equipped.skill1 && OMD.core.getInst(s, s.equipped.skill1) ? esc(OMD.core.itemOf(OMD.core.getInst(s, s.equipped.skill1)).name) : '비어 있음') + ' · 2번: ' + (s.equipped.skill2 && OMD.core.getInst(s, s.equipped.skill2) ? esc(OMD.core.itemOf(OMD.core.getInst(s, s.equipped.skill2)).name) : '비어 있음') + '</b></div><button class="btn tiny ghost" data-act="unequip" data-slot="skill1">1번 해제</button><button class="btn tiny ghost" data-act="unequip" data-slot="skill2">2번 해제</button></div>';
    } else if (s.equipped[slot]) {
      h += '<div class="synth-bar"><div class="sb-slots">현재 장착 중인 ' + SLOT_LABELS[slot] + '을 다른 아이템으로 교체하거나 강화할 수 있습니다.</div><button class="btn tiny ghost" data-act="unequip" data-slot="' + slot + '">장착 해제</button></div>';
    }
    if (!items.length) {
      h += '<div class="empty-note">보유 중인 ' + D.TYPE_NAMES[type] + ' 아이템이 없습니다.<br>가챠 소환이나 던전 보상으로 획득해 보세요!</div>';
      return h;
    }
    h += '<div class="modal-section-title">보유 ' + D.TYPE_NAMES[type] + ' (' + items.length + ')</div>';
    items.forEach(function (inst) {
      var it = OMD.core.itemOf(inst);
      var rr = R(it.rarity);
      var equippedSlot = OMD.core.slotOf(s, inst.uid);
      var cost = OMD.core.enhanceCost(it, inst.enh);
      var canEnh = inst.enh < OMD.core.MAX_ENH && s.gold >= cost.gold && s.mats >= cost.mats;
      h += '<div class="item-row' + (equippedSlot ? ' equipped' : '') + '"><canvas data-ic="item:' + it.id + '" data-s="46"></canvas><div class="item-row-info"><div class="item-row-name"><span style="color:' + rr.color + '">' + esc(it.name) + '</span>' + (inst.enh ? '<span class="enh-tag">+' + inst.enh + '</span>' : '') + (equippedSlot ? '<span class="eq-tag">' + SLOT_LABELS[equippedSlot] + ' 장착중</span>' : '') + '</div><div class="item-row-sub"><span style="color:' + rr.color + '">' + rr.name + '</span> · ' + esc(itemStatsText(it, inst.enh)) + '</div></div><div class="item-row-actions">';
      if (isSkillSlot) {
        if (equippedSlot === 'skill1') h += '<button class="btn tiny ghost" data-act="unequip" data-slot="skill1">1번 해제</button>';
        else h += '<button class="btn tiny" data-act="equip" data-uid="' + inst.uid + '" data-slot="skill1">1번 장착</button>';
        if (equippedSlot === 'skill2') h += '<button class="btn tiny ghost" data-act="unequip" data-slot="skill2">2번 해제</button>';
        else h += '<button class="btn tiny" data-act="equip" data-uid="' + inst.uid + '" data-slot="skill2">2번 장착</button>';
      } else if (equippedSlot) {
        h += '<button class="btn tiny ghost" data-act="unequip" data-slot="' + slot + '">해제</button>';
      } else {
        h += '<button class="btn tiny btn-blue" data-act="equip" data-uid="' + inst.uid + '">장착</button>';
      }
      h += '<button class="btn tiny' + (canEnh ? ' btn-primary' : '') + '" data-act="enhance" data-uid="' + inst.uid + '"' + (inst.enh >= OMD.core.MAX_ENH || (!canEnh && (s.gold < cost.gold || s.mats < cost.mats)) ? ' disabled' : '') + '>' + (inst.enh >= OMD.core.MAX_ENH ? 'MAX' : '강화') + '</button>' + (inst.enh < OMD.core.MAX_ENH ? '<span class="item-cost">' + fmt(cost.gold) + 'G · ' + cost.mats + '석</span>' : '') + '</div></div>';
    });
    return h;
  }

  function renderSynthBody() {
    var s = S();
    var h = '';
    if (ui.synthResult) {
      var res = ui.synthResult;
      var rr = R(res.rarity);
      h += '<div class="detail-box" style="text-align:center"><div style="font-size:11px;font-weight:900;color:#7fe3ff;letter-spacing:1px;margin-bottom:6px">합성 성공!</div><div class="bp-item-row" style="justify-content:center"><canvas data-ic="item:' + res.item.id + '" data-s="74"></canvas></div><div class="detail-name" style="color:' + rr.color + '">' + esc(res.item.name) + '</div><div class="detail-sub">' + rr.name + ' · ' + D.TYPE_NAMES[res.item.type] + (res.isNew ? ' · NEW 도감 등록!' : ' · 중복 → 강화석 +' + (res.converted ? res.converted.mats : 0)) + '</div><div class="detail-desc">' + esc(res.item.desc) + '</div></div><div style="margin-top:10px"><button class="btn btn-primary full" data-act="synth-reset">확인</button></div>';
      return h;
    }
    var eligible = s.inventory.filter(function (inst) {
      var it = OMD.core.itemOf(inst);
      return it && it.rarity < 6 && !OMD.core.slotOf(s, inst.uid);
    });
    eligible.sort(function (a, b) { var ia = OMD.core.itemOf(a), ib = OMD.core.itemOf(b); return (ia.rarity - ib.rarity) || (ia.type < ib.type ? -1 : 1); });
    var sel = ui.synthSel.map(function (uid) { return OMD.core.getInst(s, uid); }).filter(Boolean);
    var selNames = sel.map(function (inst) { var it = OMD.core.itemOf(inst); return (it ? it.name : '') + (inst.enh ? ' +' + inst.enh : ''); });
    h += '<div class="synth-bar"><div class="sb-slots">' + (sel.length ? '선택: <b style="color:#7fe3ff">' + esc(selNames.join(' + ')) + '</b>' + (sel.length === 2 ? '<br>→ 다음 등급(' + R(sel[0] ? OMD.core.itemOf(sel[0]).rarity + 1 : 0).name + ') 무작위 1개!' : '<br>같은 등급 1개 더 선택하세요') : '같은 등급의 미장착 아이템 2개를 선택하세요') + '</div>' + (sel.length ? '<button class="btn tiny ghost" data-act="synth-reset">초기화</button>' : '') + '</div>';
    var canSynth = sel.length === 2 && OMD.core.itemOf(sel[0]).rarity === OMD.core.itemOf(sel[1]).rarity;
    h += '<button class="btn btn-primary full" data-act="synth-do"' + (canSynth ? '' : ' disabled') + ' style="margin-bottom:9px">✦ 합성하기</button>';
    if (!eligible.length) {
      h += '<div class="empty-note">합성할 수 있는 아이템이 없습니다.<br>(미장착 아이템 · 초월 등급 제외)</div>';
      return h;
    }
    h += '<div class="modal-section-title">재료 선택 (미장착 · 초월 제외) ' + eligible.length + '개</div><div class="synth-grid">';
    eligible.forEach(function (inst) {
      var it = OMD.core.itemOf(inst);
      var rr = R(it.rarity);
      var isSel = ui.synthSel.indexOf(inst.uid) >= 0;
      h += '<button class="synth-item' + (isSel ? ' selected' : '') + '" data-act="synth-pick" data-uid="' + inst.uid + '" style="border-color:' + (isSel ? '#7fe3ff' : rr.color) + '"><canvas data-ic="item:' + it.id + '" data-s="54"></canvas><span class="si-name">' + esc(it.name) + (inst.enh ? ' +' + inst.enh : '') + '</span><span style="color:' + rr.color + ';font-size:8.5px">' + rr.name + '</span></button>';
    });
    h += '</div><div class="note-box">같은 등급 아이템 2개를 소모해 <b>한 단계 높은 등급</b>의 무작위 아이템 1개를 얻습니다. 이미 보유한 아이템이 나오면 강화석으로 변환됩니다.</div>';
    return h;
  }

  function renderCodexItemBody(id) {
    var s = S();
    var it = D.ITEM_MAP[id];
    if (!it) return '';
    var rr = R(it.rarity);
    var entry = s.codex[id];
    if (!entry) {
      return '<div class="detail-box" style="text-align:center"><div class="bp-item-row" style="justify-content:center"><canvas data-ic="item:' + it.id + '" data-s="74" data-sil="1"></canvas></div><div class="detail-name" style="color:#6f7aa0">??? 미발견</div><div class="detail-sub">' + rr.name + ' · ' + D.TYPE_NAMES[it.type] + '</div><div class="detail-desc">아직 발견하지 못한 아이템입니다.<br>가챠 소환, 던전 보상 상자, 장비 합성으로 획득할 수 있습니다.</div></div>';
    }
    var h = '<div class="detail-box"><div class="detail-head"><canvas data-ic="item:' + it.id + '" data-s="74"></canvas><div><div class="detail-name" style="color:' + rr.color + '">' + esc(it.name) + '</div><div class="detail-sub">' + rr.name + ' · ' + D.TYPE_NAMES[it.type] + ' · 보유 ' + (entry.count || 1) + '회 획득</div></div></div>';
    h += '<div class="detail-desc">' + esc(it.desc) + '</div>';
    var parts = itemStatsParts(it, 0);
    if (parts.length) {
      h += '<div class="detail-stats">';
      parts.forEach(function (p) {
        var idx = p.lastIndexOf(' +');
        if (idx < 0) idx = p.indexOf(' ');
        h += '<div class="detail-stat"><span>' + esc(idx > 0 ? p.slice(0, idx) : p) + '</span><span>' + esc(idx > 0 ? p.slice(idx + 1) : '') + '</span></div>';
      });
      h += '</div>';
    }
    h += '<div class="detail-desc" style="margin-top:8px;color:#8b96b8;font-size:10.5px">최초 발견: ' + new Date(entry.firstAt || Date.now()).toLocaleString('ko-KR') + '</div></div>';
    return h;
  }

  function renderBoxResultBody(data) {
    var h = '<div class="box-lines">';
    (data.lines || []).forEach(function (l) { h += '<div class="box-line">' + esc(l) + '</div>'; });
    h += '</div>';
    if (data.items && data.items.length) {
      h += '<div class="bp-item-row" style="justify-content:center">';
      data.items.forEach(function (it) { h += '<div class="bp-item"><canvas data-ic="item:' + it.item.id + '" data-s="44"></canvas><div class="bp-item-meta"><div class="bp-item-name">' + esc(it.item.name) + '</div><div class="bp-item-tag" style="color:' + R(it.item.rarity).color + '">' + R(it.item.rarity).name + (it.isNew ? ' · NEW' : ' · 중복') + '</div></div></div>'; });
      h += '</div>';
    }
    h += '<button class="btn btn-primary full" data-act="close-modal" style="margin-top:10px">확인</button>';
    return h;
  }

  /* =========================================================
     액션 처리
  ========================================================= */
  function doPull(count) {
    if (ui.rolling) return;
    var s = S();
    var plan = pullPlan(count);
    if (!plan.ok) { toast(plan.useTickets ? '가챠 티켓이 부족합니다.' : '보석이 부족합니다.', 'bad'); OMD.audio.sfx('error'); return; }
    var res = OMD.gacha.pull(s, count, plan.useTickets);
    if (!res.ok) { toast(res.reason || '소환할 수 없습니다.', 'bad'); OMD.audio.sfx('error'); return; }
    save();
    renderTopbar();
    renderTab('gacha');
    ui.rolling = true;
    OMD.audio.unlock();
    OMD.gacha.playGachaAnimation(res.results).then(function () {
      ui.rolling = false;
      save();
      renderTopbar();
      renderTab('gacha');
    });
  }

  function enhanceByUid(uid) {
    var s = S();
    var r = OMD.core.enhanceItem(s, uid);
    if (!r.ok) { toast(r.reason, 'bad'); OMD.audio.sfx('error'); return; }
    save();
    OMD.audio.sfx('enhance');
    toast(r.item.name + ' +' + r.enh + ' 강화 성공! (골드 -' + fmt(r.cost.gold) + ', 강화석 -' + r.cost.mats + ')', 'gold', 1600);
    renderTopbar();
    renderEquip();
    renderModal();
  }

  function equipByUid(uid, slotKey) {
    var s = S();
    var inst = OMD.core.getInst(s, uid);
    if (!inst) return;
    var item = OMD.core.itemOf(inst);
    var r = OMD.core.equip(s, uid, slotKey);
    if (!r.ok) { toast(r.reason || '장착 실패', 'bad'); return; }
    save();
    OMD.audio.sfx('enhance');
    toast(item.name + ' 장착!', 'good', 1300);
    renderTopbar();
    renderEquip();
    renderModal();
  }
  function unequipBySlot(slot) {
    var s = S();
    if (OMD.core.unequip(s, slot)) {
      save();
      OMD.audio.sfx('close');
      toast(SLOT_LABELS[slot] + ' 장착 해제', '', 1100);
      renderTopbar();
      renderEquip();
      renderModal();
    }
  }

  function autoEquip() {
    var s = S();
    var changed = 0;
    function score(inst) {
      var it = OMD.core.itemOf(inst);
      var sum = it.rarity * 10000 + (inst.enh || 0) * 30;
      if (it.stats) sum += (it.stats.atk || 0) * 14 + (it.stats.hp || 0) * 0.6 + (it.stats.def || 0) * 8 + (it.stats.crit || 0) * 12 + (it.stats.critDmg || 0) * 2;
      if (it.passive) Object.keys(it.passive).forEach(function (k) { sum += (it.passive[k] || 0) * 40; });
      return sum;
    }
    ['weapon', 'armor', 'ring', 'pet'].forEach(function (slot) {
      var best = null, bestScore = -1;
      s.inventory.forEach(function (inst) {
        var it = OMD.core.itemOf(inst);
        if (!it || it.type !== slot) return;
        var sc = score(inst);
        if (sc > bestScore) { bestScore = sc; best = inst; }
      });
      if (best && s.equipped[slot] !== best.uid) { s.equipped[slot] = best.uid; changed++; }
    });
    var skills = s.inventory.filter(function (inst) { var it = OMD.core.itemOf(inst); return it && it.type === 'skill'; }).sort(function (a, b) { return score(b) - score(a); });
    var top = skills.slice(0, 2).map(function (x) { return x.uid; });
    if (top[0] && s.equipped.skill1 !== top[0]) { s.equipped.skill1 = top[0]; changed++; }
    if (top[1] && s.equipped.skill2 !== top[1]) { s.equipped.skill2 = top[1]; changed++; }
    if (changed) {
      save();
      OMD.audio.sfx('enhance');
      toast('추천 장비 ' + changed + '부위를 장착했습니다!', 'good');
      renderTopbar();
      renderEquip();
      if (ui.modal) renderModal();
    } else {
      toast('이미 최적의 장비를 장착하고 있습니다.', '', 1500);
    }
  }

  function buyShopItem(id) {
    var s = S();
    var item = D.SHOP.filter(function (x) { return x.id === id; })[0];
    if (!item) return;
    var bought = s.shop.bought[id] || 0;
    if (bought >= item.limit) { toast('오늘 구매 한도를 다 채웠습니다.', 'bad'); OMD.audio.sfx('error'); return; }
    if (item.price.gold && s.gold < item.price.gold) { toast('골드가 부족합니다.', 'bad'); OMD.audio.sfx('error'); return; }
    if (item.price.gems && s.gems < item.price.gems) { toast('보석이 부족합니다.', 'bad'); OMD.audio.sfx('error'); return; }
    if (item.price.gold) s.gold -= item.price.gold;
    if (item.price.gems) s.gems -= item.price.gems;
    s.shop.bought[id] = bought + 1;
    var lines = [];
    var items = [];
    if (item.give.tickets) { s.tickets += item.give.tickets; lines.push('가챠 티켓 +' + item.give.tickets); }
    if (item.give.mats) { s.mats += item.give.mats; lines.push('강화석 +' + item.give.mats); }
    if (item.give.potions) { s.potions = Math.min(99, (s.potions || 0) + item.give.potions); lines.push('체력 포션 +' + item.give.potions); }
    if (item.give.box) {
      var boxRes = OMD.core.openBox(s, item.give.box);
      lines = boxRes.lines;
      items = boxRes.items;
    }
    save();
    OMD.audio.sfx(items.length ? 'chest' : 'coin');
    renderTopbar();
    renderShop();
    if (item.give.box) {
      ui.modal = { type: 'box-result', data: { box: item.give.box, lines: lines, items: items } };
      renderModal();
    } else {
      toast('구매 완료! ' + lines.join(', '), 'gold');
    }
  }

  function claimDailySupply() {
    var s = S();
    if (s.shop.supplyClaimed) { toast('오늘의 보급은 이미 받았습니다.', 'bad'); OMD.audio.sfx('error'); return; }
    s.shop.supplyClaimed = true;
    var g = D.DAILY_SUPPLY;
    s.gold += g.gold; s.mats += g.mats;
    if (g.tickets) s.tickets += g.tickets;
    save();
    OMD.audio.sfx('chest');
    toast('일일 보급 획득! 골드 +' + g.gold + ', 강화석 +' + g.mats, 'gold');
    renderTopbar();
    renderShop();
  }

  function claimEventMilestone(points) {
    var s = S();
    var ms = D.EVENT.milestones.filter(function (m) { return m.points === points; })[0];
    if (!ms) return;
    s.event.claimed = s.event.claimed || [];
    if (s.event.claimed.indexOf(points) >= 0) { toast('이미 수령한 보상입니다.', 'bad'); return; }
    if ((s.event.points || 0) < points) { toast('별조각이 부족합니다.', 'bad'); OMD.audio.sfx('error'); return; }
    s.event.claimed.push(points);
    var res = OMD.core.applyReward(s, ms.reward);
    save();
    OMD.audio.sfx('chest');
    toast('이벤트 보상 획득! ' + ms.label, 'gold', 2200);
    renderTopbar();
    renderModal();
  }

  /* ---------- 튜토리얼 ---------- */
  var TUT_STEPS = [
    { art: '✦', title: 'ONE MORE DUNGEON', text: '끝없이 이어지는 던전과 별의 제단.<br>당신의 모험은 지금부터 시작됩니다.<br><br><b>한 번 더</b>, 던전으로!' },
    { art: '⚔', title: '상단 바 — 나의 상태', text: '상단 바에서 <b>레벨 · 전투력</b>과 <span class="cyan">골드 · 보석 · 가챠 티켓 · 강화석</span>을 한눈에 확인할 수 있어요.<br>골드와 보석은 누르면 정확한 수치가 보입니다.' },
    { art: '⌂', title: '던전 — 랜덤 층 · 보스 · 보상', text: '층마다 <b>일반 전투 · 엘리트 · 보물방 · 이벤트방</b>이 랜덤으로 구성되고, 층이 오를수록 강해집니다.<br>중간 보스와 <b>최종 보스</b>를 쓰러뜨리면 보상 상자를 획득! 실패해도 모은 보상의 <b>절반</b>은 챙길 수 있어요.<br>연속 클리어하면 보상이 최대 <b>+50%</b>!' },
    { art: '✧', title: '가챠 & 천장 시스템', text: '별의 제단에서 무기 · 갑옷 · 반지 · 펫 · <b>특수능력</b>을 소환하세요.<br><b>50회 희귀↑ · 100회 영웅↑ · 200회 전설↑ · 300회 신화↑</b> 천장이 보장됩니다.<br>중복 아이템은 자동으로 <b>강화석</b>으로 변환되고, 새 아이템은 도감에 자동 등록돼요.' },
    { art: '❖', title: '장비 · 도감 · 상점', text: '<b>장비</b> 탭에서 슬롯에 장착하고 강화 · 합성 · 스킬 강화를!<br><b>도감</b>에서 70종 아이템을 수집하고 완성 보상을 받으세요.<br><b>상점</b>에서는 티켓 · 강화석 · 특별 상자를 구매할 수 있어요.' },
    { art: '★', title: '준비 완료!', text: '일일 미션 · 주간 던전 · 한정 이벤트로 반복 보상도 챙기세요.<br>자, 첫 번째 던전으로 <b>출발</b>해 볼까요?' }
  ];
  function showTutorial() {
    ui.tutStep = 0;
    renderTutorial();
    var el = $('tutorial');
    if (el) el.classList.remove('hidden');
  }
  function renderTutorial() {
    var el = $('tutorial');
    if (!el) return;
    var st = TUT_STEPS[ui.tutStep];
    var dots = '';
    for (var i = 0; i < TUT_STEPS.length; i++) dots += '<span class="tut-dot' + (i === ui.tutStep ? ' active' : '') + '"></span>';
    var last = ui.tutStep >= TUT_STEPS.length - 1;
    var html = '<div class="tut-card"><div class="tut-art">' + st.art + '</div><div class="tut-step">STEP ' + (ui.tutStep + 1) + ' / ' + TUT_STEPS.length + '</div><div class="tut-title">' + st.title + '</div><div class="tut-text">' + st.text + '</div><div class="tut-dots">' + dots + '</div><div class="tut-actions">' + (ui.tutStep > 0 ? '<button class="btn ghost" data-act="tut-prev">◀ 이전</button>' : '') + '<button class="btn btn-primary" data-act="tut-next">' + (last ? '모험 시작 ⚔' : '다음 ▶') + '</button></div><button class="tut-skip" data-act="tut-skip">튜토리얼 건너뛰기</button></div>';
    el.innerHTML = html;
  }
  function finishTutorial() {
    var s = S();
    s.tutorialDone = true;
    save();
    var el = $('tutorial');
    if (el) el.classList.add('hidden');
    OMD.audio.sfx('levelup');
    toast('모험을 시작합니다! 가챠 탭에서 첫 소환을 해 보세요 ✦', 'gold', 2600);
  }

  /* ---------- 전투 UI 연결 ---------- */
  function showBattle() {
    var el = $('battle');
    if (el) el.classList.remove('hidden');
    syncLangButtons();
    OMD.render.paintIcons($('battle'));
    requestAnimationFrame(function () { OMD.battle.resize(); });
  }
  function hideBattle() {
    var el = $('battle');
    if (el) el.classList.add('hidden');
    var p = $('battleOverlayPanel');
    if (p) { p.classList.add('hidden'); p.innerHTML = ''; }
  }
  function buildBattleSkills() {
    var run = OMD.battle.getState();
    var wrap = $('btSkills');
    if (!run || !wrap) return;
    var many = run.skills.length >= 5;
    wrap.classList.toggle('many', many);
    var icoSize = many ? 30 : 40;
    var h = '';
    run.skills.forEach(function (sk) {
      h += '<button class="skill-btn ready" data-skill="' + sk.id + '"><canvas data-s="' + icoSize + '"></canvas><span class="skill-name">' + sk.def.name + '</span><span class="skill-cd"></span></button>';
    });
    wrap.innerHTML = h;
    var btns = wrap.querySelectorAll('.skill-btn');
    for (var i = 0; i < btns.length && i < run.skills.length; i++) {
      var cv = btns[i].querySelector('canvas');
      OMD.render.drawSkillIcon(cv, run.skills[i].def, icoSize);
    }
    // 포션·패링 버튼 벡터 아이콘 페인트
    var btl = $('battle');
    if (btl) OMD.render.paintIcons(btl);
    OMD.battle.syncHud(true);
  }
  function onBattleFloorStart() {
    var run = OMD.battle.getState();
    if (!run) return;
    var dots = $('btDots');
    if (dots) {
      var h = '';
      if (run.isEndless) {
        var st0 = run.endless.stage;
        var startIdx0 = (st0 - 1) * 2;
        h += '<span class="b-endless-label">∞ STAGE ' + st0 + '</span>';
        for (var k0 = 0; k0 < 2; k0++) {
          var idx0 = startIdx0 + k0;
          var f0 = run.floors[idx0];
          if (!f0) continue;
          var cls0 = 'b-dot dot-' + f0.type + (idx0 + 1 < run.floor ? ' done' : '') + (idx0 + 1 === run.floor ? ' current' : '');
          h += '<span class="' + cls0 + '"></span>';
        }
      } else {
        run.floors.forEach(function (f, idx) {
          var cls = 'b-dot dot-' + f.type + (idx + 1 < run.floor ? ' done' : '') + (idx + 1 === run.floor ? ' current' : '');
          h += '<span class="' + cls + '"></span>';
        });
      }
      dots.innerHTML = h;
    }
    buildBattleSkills();
    var sp = $('btnSpeed');
    if (sp) sp.textContent = '×' + run.speed;
    OMD.battle.resize();
    OMD.battle.syncHud(true);
  }

  /* ---------- 캔버스 틱 (미리보기 / 제단) ---------- */
  function tick(now) {
    if (now - ui.lastCanvasDraw < 55) return;
    ui.lastCanvasDraw = now;
    var t = now / 1000;
    if (ui.tab === 'dungeon' && !ui.modal) {
      var cv = $('dungeonPreview');
      if (cv && cv.clientWidth > 0) {
        var def = OMD.battle.getDungeonDef(ui.selectedDungeon);
        if (def) OMD.render.drawDungeonCard(cv, def, t, { w: cv.clientWidth, h: 138 });
      }
      var ecv = $('endlessPreview');
      if (ecv && ecv.clientWidth > 0) {
        var eBest2 = S().endlessBest || 0;
        OMD.render.drawEndlessCard(ecv, Math.max(1, eBest2 + 1), t, { w: ecv.clientWidth, h: ecv.clientHeight || 84 });
      }
    } else if (ui.tab === 'gacha' && !ui.modal) {
      var acv = $('altarCanvas');
      if (acv && acv.clientWidth > 0) OMD.render.drawAltarScene(acv, t, acv.clientWidth, 126);
    }
  }

  /* =========================================================
     전역 클릭 핸들러
  ========================================================= */
  function handleAct(act, el, ev) {
    var s = S();
    switch (act) {
      case 'open-modal': openModal(el.getAttribute('data-open'), { id: el.getAttribute('data-id') }); break;
      case 'close-modal': closeModal(); break;
      case 'modal-backdrop': if (ev.target === el) closeModal(); break;
      case 'select-dungeon': ui.selectedDungeon = el.getAttribute('data-id'); OMD.audio.sfx('tab'); renderDungeon(); OMD.render.paintIcons($('tab-dungeon')); break;
      case 'enter-dungeon': {
        var r = OMD.battle.start(ui.selectedDungeon);
        if (!r.ok) { toast(r.reason || '입장할 수 없습니다.', 'bad'); OMD.audio.sfx('error'); }
        break;
      }
      case 'enter-endless': {
        OMD.audio.unlock();
        var rEndless = OMD.battle.start('endless');
        if (!rEndless.ok) { toast(rEndless.reason || '입장할 수 없습니다.', 'bad'); OMD.audio.sfx('error'); }
        break;
      }
      case 'pull': doPull(parseInt(el.getAttribute('data-count'), 10)); break;
      case 'paymode': ui.gachaPayMode = el.getAttribute('data-mode'); OMD.audio.sfx('tab'); renderGacha(); OMD.render.paintIcons($('tab-gacha')); break;
      case 'open-slot': openModal('slot', { slot: el.getAttribute('data-slot') }); break;
      case 'open-synth': openModal('synth'); break;
      case 'synth-pick': {
        var uid = el.getAttribute('data-uid');
        var idx = ui.synthSel.indexOf(uid);
        if (idx >= 0) ui.synthSel.splice(idx, 1);
        else {
          // 같은 등급끼리만 2개까지
          if (ui.synthSel.length < 2) ui.synthSel.push(uid);
        }
        OMD.audio.sfx('click');
        renderModal();
        break;
      }
      case 'synth-do': {
        if (ui.synthSel.length !== 2) break;
        var res = OMD.core.synthesize(s, ui.synthSel[0], ui.synthSel[1]);
        if (!res.ok) { toast(res.reason, 'bad'); OMD.audio.sfx('error'); break; }
        ui.synthResult = res;
        ui.synthSel = [];
        save();
        OMD.audio.sfx('synthesize');
        renderTopbar();
        renderEquip();
        renderModal();
        break;
      }
      case 'synth-reset': ui.synthSel = []; ui.synthResult = null; renderModal(); break;
      case 'equip': equipByUid(el.getAttribute('data-uid'), el.getAttribute('data-slot')); break;
      case 'unequip': unequipBySlot(el.getAttribute('data-slot')); break;
      case 'enhance': enhanceByUid(el.getAttribute('data-uid')); break;
      case 'auto-equip': autoEquip(); break;
      case 'upgrade-skill': {
        var id = el.getAttribute('data-id');
        var r = OMD.core.upgradeSkill(s, id);
        if (!r.ok) { toast(r.reason, 'bad'); OMD.audio.sfx('error'); break; }
        save();
        OMD.audio.sfx('enhance');
        var sd = D.SKILLS.filter(function (x) { return x.id === id; })[0];
        toast(sd.name + ' Lv.' + r.lvl + ' 강화!', 'gold');
        renderTopbar();
        renderEquip();
        break;
      }
      case 'codex-filter': ui.codexFilter = el.getAttribute('data-type'); OMD.audio.sfx('tab'); renderCodex(); OMD.render.paintIcons($('tab-codex')); break;
      case 'codex-item': openModal('codex-item', { id: el.getAttribute('data-id') }); break;
      case 'codex-reward': {
        var cnt = parseInt(el.getAttribute('data-count'), 10);
        var r = OMD.core.claimCodexReward(s, cnt);
        if (!r.ok) { toast(r.reason, 'bad'); OMD.audio.sfx('error'); break; }
        save();
        OMD.audio.sfx('chest');
        toast('도감 보상 획득! ' + r.lines.join(', '), 'gold', 2200);
        renderTopbar();
        renderCodex();
        OMD.render.paintIcons($('tab-codex'));
        break;
      }
      case 'shop-buy': buyShopItem(el.getAttribute('data-id')); break;
      case 'shop-supply': claimDailySupply(); break;
      case 'claim-mission': {
        var r = OMD.core.claimMission(s, el.getAttribute('data-id'));
        if (!r.ok) { toast(r.reason, 'bad'); OMD.audio.sfx('error'); break; }
        save();
        OMD.audio.sfx('coin');
        toast('미션 보상 획득! ' + r.lines.join(', '), 'gold', 1800);
        renderTopbar();
        renderModal();
        renderDungeon();
        OMD.render.paintIcons($('tab-dungeon'));
        break;
      }
      case 'enter-weekly': { closeModal(); var r = OMD.battle.start('weekly'); if (!r.ok) toast(r.reason, 'bad'); break; }
      case 'enter-event': { closeModal(); var r2 = OMD.battle.start('event'); if (!r2.ok) toast(r2.reason, 'bad'); break; }
      case 'claim-event': claimEventMilestone(parseInt(el.getAttribute('data-points'), 10)); break;
      case 'toggle-sfx':
        s.settings.sfx = !s.settings.sfx;
        OMD.audio.setSfx(s.settings.sfx);
        save(); renderModal(); if (s.settings.sfx) OMD.audio.sfx('click');
        break;
      case 'set-lang': {
        var nl = el.getAttribute('data-lang') === 'ko' ? 'ko' : 'en';
        s.settings.lang = nl;
        if (OMD.i18n) OMD.i18n.setLang(nl);
        save();
        syncLangButtons();
        OMD.audio.sfx('tab');
        renderModal();
        break;
      }
      case 'toggle-lang': {
        var curL = (OMD.i18n && OMD.i18n.lang === 'ko') ? 'ko' : 'en';
        var nextL = curL === 'en' ? 'ko' : 'en';
        s.settings.lang = nextL;
        if (OMD.i18n) OMD.i18n.setLang(nextL);
        save();
        syncLangButtons();
        OMD.audio.sfx('tab');
        if (ui.modal) renderModal();
        toast(nextL === 'ko' ? '한국어로 전환되었습니다.' : 'Switched to English.', '', 1100);
        break;
      }
      case 'toggle-music':
        s.settings.music = !s.settings.music;
        OMD.audio.setMusic(s.settings.music);
        save(); renderModal();
        break;
      case 'reset-data':
        if (el.getAttribute('data-confirm') === '1') {
          var fresh = OMD.save.resetState();
          fresh.tutorialDone = true;
          OMD.game.state = fresh;
          save();
          closeModal();
          refreshAll();
          toast('데이터를 초기화했습니다.', 'good');
        } else {
          el.setAttribute('data-confirm', '1');
          el.textContent = '정말 초기화?';
          el.style.background = 'linear-gradient(180deg,#ff7a8a,#d63a50)';
        }
        break;
      case 'replay-tutorial': closeModal(); showTutorial(); break;
      case 'tut-next': if (ui.tutStep >= TUT_STEPS.length - 1) finishTutorial(); else { ui.tutStep++; OMD.audio.sfx('tab'); renderTutorial(); } break;
      case 'tut-prev': if (ui.tutStep > 0) { ui.tutStep--; OMD.audio.sfx('tab'); renderTutorial(); } break;
      case 'tut-skip': finishTutorial(); break;
    }
  }

  function onClick(ev) {
    var target = ev.target;
    if (!target || !target.closest) return;
    var navBtn = target.closest('#bottomnav [data-tab]');
    if (navBtn) { OMD.audio.unlock(); OMD.audio.sfx('tab'); switchTab(navBtn.getAttribute('data-tab')); return; }
    var actEl = target.closest('[data-act]');
    if (actEl) {
      var act = actEl.getAttribute('data-act');
      if (act === 'modal-backdrop' && ev.target !== actEl) return;
      if (actEl.disabled) return;
      handleAct(act, actEl, ev);
    }
  }

  function init() {
    document.addEventListener('click', onClick);
    // 첫 사용자 제스처에서 오디오 잠금 해제
    document.addEventListener('pointerdown', function once() { OMD.audio.unlock(); document.removeEventListener('pointerdown', once); });
    OMD.render.paintIcons($('topbar'));
    syncLangButtons();
  }

  OMD.ui = {
    init: init,
    refreshAll: refreshAll,
    refreshTopbar: renderTopbar,
    syncLangButtons: syncLangButtons,
    renderTab: renderTab,
    switchTab: switchTab,
    toast: toast,
    flashSaved: flashSaved,
    openModal: openModal,
    closeModal: closeModal,
    renderModal: renderModal,
    showTutorial: showTutorial,
    showBattle: showBattle,
    hideBattle: hideBattle,
    buildBattleSkills: buildBattleSkills,
    onBattleFloorStart: onBattleFloorStart,
    tick: tick,
    state: ui,
    eventInfo: eventInfo,
    itemStatsText: itemStatsText
  };
})();
