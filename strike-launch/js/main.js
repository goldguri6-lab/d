/* 스타이크:출시 — 메인: 상태 저장, 렌더러, 격납고/임무/가챠/전투 UI, 입력, HUD */
(function () {
  'use strict';
  var SL = window.SL;
  var $ = function (id) { return document.getElementById(id); };
  var SAVE_KEY = 'strikeLaunch.save.v1';
  var STARTERS = ['ST-01', 'SN-01', 'HV-01', 'SP-01', 'NT-01', 'AC-01'];
  var PULL_COST1 = 150, PULL_COST10 = 1350;
  var TYPE_LABEL = { kill: '적 전멸', escort: '호위', boss: '보스전', targets: '요새 파괴', survive: '방어' };
  var VIEW_NAME = { overhead: '머리 위', shoulder: '어깨 위', cockpit: '조종석' };

  SL.Keys = {};
  SL.State = loadState();
  SL.State.stats = SL.State.stats || {};

  function defaultState() {
    var owned = {};
    STARTERS.forEach(function (id) { owned[id] = 0; });
    return {
      credits: 1800, owned: owned, cleared: [], selected: 'ST-01',
      settings: { master: 80, sfx: 85, bgm: 35, quality: 'high', defaultView: 'overhead', cockpitEnabled: false, sensitivity: 1.0, shake: true },
      stats: { pulls: 0, missionsStarted: 0 }
    };
  }
  function loadState() {
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return defaultState();
      var s = JSON.parse(raw), d = defaultState();
      var out = {
        credits: typeof s.credits === 'number' ? s.credits : d.credits,
        owned: (s.owned && typeof s.owned === 'object') ? s.owned : d.owned,
        cleared: Array.isArray(s.cleared) ? s.cleared : [],
        selected: s.selected || d.selected,
        settings: Object.assign(d.settings, s.settings || {}),
        stats: Object.assign({ pulls: 0, missionsStarted: 0 }, s.stats || {})
      };
      /* 유효 기체만 유지 */
      Object.keys(out.owned).forEach(function (id) { if (!SL.unitById(id) || SL.unitById(id).id !== id) delete out.owned[id]; });
      if (Object.keys(out.owned).length < 6) out.owned = d.owned;
      if (!SL.unitById(out.selected)) out.selected = 'ST-01';
      return out;
    } catch (e) { return defaultState(); }
  }
  var saveT = 0;
  function save() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(SL.State)); } catch (e) {}
  }
  function fmt(n) { return Math.round(n).toLocaleString('en-US'); }

  /* ==================== 렌더러 ==================== */
  var canvas = $('gl');
  var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  function applyQuality() {
    var q = SL.State.settings.quality;
    var pr = 1;
    if (q === 'high') pr = Math.min(window.devicePixelRatio || 1, 1.5);
    else if (q === 'low') pr = 0.8;
    renderer.setPixelRatio(pr);
    renderer.shadowMap.enabled = q !== 'low';
    resize();
  }
  function resize() {
    var w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    if (SL.Battle && SL.Battle.resize) SL.Battle.resize(w, h);
    if (SL.Gacha && SL.Gacha.resize) SL.Gacha.resize(w, h);
    if (hangarCam) { hangarCam.aspect = w / Math.max(1, h); hangarCam.updateProjectionMatrix(); }
  }
  window.addEventListener('resize', resize);

  /* ==================== 격납고 씬 ==================== */
  var hangarScene = new THREE.Scene();
  hangarScene.background = new THREE.Color(0x03060f);
  SL.addSpaceBackdrop(hangarScene, { seed: 71, stars: 1500 });
  var hangar = SL.buildHangar(hangarScene);
  var hangarCam = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 900);
  var preview = null, previewUnit = null;
  var hangarOrbit = { yaw: -0.35, pitch: 0.04 };
  var screen = 'boot';
  var camAnimT = 0;

  function setPreview(unit) {
    if (preview) { SL.disposeMech(preview); preview = null; }
    previewUnit = unit;
    preview = SL.buildMech(unit, { scale: 1.0 });
    preview.position.set(0, 0.54, 0);
    preview.rotation.y = -0.55;
    hangarScene.add(preview);
    var col = new THREE.Color(unit.rarityColor || '#4fd8ff');
    hangar.ring.material.color.copy(col);
    hangar.ring2.material.color.set(unit.colors.glow);
    hangar.rimL.color.set(unit.colors.glow); hangar.rimR.color.set(unit.rarityColor || '#ffb040');
    camAnimT = 0;
  }

  /* ==================== 화면 전환 ==================== */
  var SCREENS = { hangar: 'screen-hangar', missions: 'screen-missions', gacha: 'screen-gacha' };
  function showScreen(name) {
    screen = name;
    Object.keys(SCREENS).forEach(function (k) { $(SCREENS[k]).classList.toggle('hide', k !== name); });
    $('hud').classList.toggle('hide', name !== 'battle');
    if (name === 'hangar') { $('screen-hangar').classList.remove('hide'); }
    if (name === 'battle') {
      Object.keys(SCREENS).forEach(function (k) { $(SCREENS[k]).classList.add('hide'); });
    }
  }

  /* ==================== 격납고 UI ==================== */
  var currentTab = 'all';
  function renderTabs() {
    var tabs = [{ key: 'all', name: '전체 36' }].concat(SL.CLASSES.map(function (c) { return { key: c.key, name: c.name }; }));
    $('unitTabs').innerHTML = tabs.map(function (t) {
      return '<button class="tab' + (t.key === currentTab ? ' on' : '') + '" data-tab="' + t.key + '">' + t.name + '</button>';
    }).join('');
  }
  function renderUnitList() {
    var list = SL.unitsByClass(currentTab);
    $('unitList').innerHTML = list.map(function (u) {
      var owned = SL.State.owned[u.id] != null;
      var lvl = SL.State.owned[u.id] || 0;
      return '<button class="ucard ' + u.rarity + (u.id === SL.State.selected ? ' sel' : '') + '" data-id="' + u.id + '">' +
        '<div class="uc-code">' + u.code + '</div><div class="uc-name">' + u.name + '</div>' +
        '<span class="uc-r">' + u.rarity + '</span>' +
        '<span class="uc-st ' + (owned ? 'own' : 'lock') + '">' + (owned ? ('보유' + (lvl > 0 ? ' +' + lvl : '')) : '미보유 · 시승') + '</span></button>';
    }).join('');
  }
  function statBar(cls, label, val, max, text) {
    var pct = Math.max(2, Math.min(100, val / max * 100));
    return '<div class="stat-row ' + cls + '"><span class="sl">' + label + '</span><div class="sbar"><i style="width:' + pct + '%"></i></div><span class="sv">' + (text || val) + '</span></div>';
  }
  function renderDetail(unit) {
    var owned = SL.State.owned[unit.id] != null;
    var lvl = SL.State.owned[unit.id] || 0;
    var mul = SL.enhanceMul(lvl);
    var cls = SL.CLASSES.filter(function (c) { return c.key === unit.cls; })[0];
    var R = SL.RARITY[unit.rarity];
    var hp = Math.round(unit.hp * mul), atk = Math.round(unit.atk * mul);
    var html = '<div class="hd-rar"><span class="rar ' + unit.rarity + '">' + unit.rarity + '</span><span class="hd-code">' + unit.code + ' · ' + R.label + '</span></div>' +
      '<div class="hd-name">' + unit.name + '</div>' +
      '<div class="hd-cls">' + cls.name + ' · ' + cls.en + '</div>' +
      '<div class="hd-desc">' + (unit.desc || cls.desc) + '</div>' +
      statBar('hp', 'HP', hp, 2300, hp) + statBar('atk', 'ATK', atk, 150, atk) +
      statBar('spd', 'SPD', unit.spd, 15, unit.spd) + statBar('en', 'EN', unit.en, 200, unit.en) +
      '<div class="hd-status' + (owned ? '' : ' lock') + '">' + (owned ? ('보유 중' + (lvl > 0 ? ' · 강화 <b>+' + lvl + '</b> (HP/ATK +' + (lvl * 8) + '%)' : ' · 강화 +0')) : ('미보유 · <b>시승 출격</b> 가능 · 해금 <b>' + fmt(R.unlock) + ' C</b>')) + '</div>' +
      '<div class="hd-btns">' +
      '<button class="btn primary" data-act="sortie">이 기체로 출격 ▶</button>' +
      (owned ? '' : '<button class="btn gold" data-act="unlock"' + (SL.State.credits < R.unlock ? ' disabled' : '') + '>즉시 해금 · ' + fmt(R.unlock) + ' C</button>') +
      '</div>';
    $('unitDetail').innerHTML = html;
  }
  function refreshHangar() {
    $('hCredits').textContent = fmt(SL.State.credits);
    $('hOwned').textContent = Object.keys(SL.State.owned).length;
    renderTabs(); renderUnitList();
    var u = SL.unitById(SL.State.selected);
    renderDetail(u);
  }
  function selectUnit(id, silent) {
    var u = SL.unitById(id);
    SL.State.selected = u.id;
    save();
    setPreview(u);
    renderUnitList();
    renderDetail(u);
    if (!silent) SL.Audio.play('tab');
  }
  $('unitTabs').addEventListener('click', function (e) {
    var b = e.target.closest('[data-tab]'); if (!b) return;
    currentTab = b.getAttribute('data-tab'); SL.Audio.play('tab');
    renderTabs(); renderUnitList();
  });
  $('unitList').addEventListener('click', function (e) {
    var b = e.target.closest('[data-id]'); if (!b) return;
    selectUnit(b.getAttribute('data-id'));
  });
  $('unitDetail').addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]'); if (!b) return;
    SL.Audio.init(); SL.Audio.play('ui');
    var u = SL.unitById(SL.State.selected);
    if (b.getAttribute('data-act') === 'unlock') {
      var R = SL.RARITY[u.rarity];
      if (SL.State.credits >= R.unlock && SL.State.owned[u.id] == null) {
        SL.State.credits -= R.unlock; SL.State.owned[u.id] = 0; save();
        SL.Audio.play('cutin');
        refreshHangar(); setPreview(u);
        toast('기체 해금 완료', u.code + ' ' + u.name);
      }
    } else if (b.getAttribute('data-act') === 'sortie') {
      openMissions();
    }
  });
  $('btnGacha').addEventListener('click', function () { SL.Audio.init(); SL.Audio.play('ui'); openGacha(); });
  $('btnMissions').addEventListener('click', function () { SL.Audio.init(); SL.Audio.play('ui'); openMissions(); });
  $('btnSettings').addEventListener('click', function () { SL.Audio.init(); SL.Audio.play('ui'); openSettings(); });

  /* ==================== 임무 선택 UI ==================== */
  var selectedMission = 1;
  function missionUnlocked(id) {
    if (id <= 1) return true;
    return SL.State.cleared.indexOf(id - 1) >= 0;
  }
  function renderMissions() {
    $('mCredits').textContent = fmt(SL.State.credits);
    $('missionList').innerHTML = SL.missions.map(function (m) {
      var locked = !missionUnlocked(m.id);
      var done = SL.State.cleared.indexOf(m.id) >= 0;
      return '<button class="mcard' + (m.id === selectedMission ? ' sel' : '') + (done ? ' done' : '') + (locked ? ' locked' : '') + '" data-mid="' + m.id + '">' +
        '<div class="mnum">' + (m.id < 10 ? '0' : '') + m.id + '</div>' +
        '<div class="minfo"><div class="mname">' + m.name + '</div><div class="msub">' + m.sub + ' · ' + TYPE_LABEL[m.type] + '</div></div>' +
        '<div class="mrew">' + fmt(m.reward) + ' C<small>' + (done ? '클리어 ✓' : (locked ? '잠김 🔒' : '보상')) + '</small></div>' +
        '<div class="mst">' + (done ? '✅' : (locked ? '🔒' : '▶')) + '</div></button>';
    }).join('');
    renderMissionDetail();
    var u = SL.unitById(SL.State.selected);
    $('msUnitBadge').innerHTML = '출격 기체 · <span class="rar ' + u.rarity + '">' + u.rarity + '</span> <b>' + u.code + ' ' + u.name + '</b> <span style="color:#9db4d4">· ' + u.clsName + '</span>';
  }
  function renderMissionDetail() {
    var m = SL.missionById(selectedMission);
    var locked = !missionUnlocked(m.id);
    var done = SL.State.cleared.indexOf(m.id) >= 0;
    var typeDesc = { kill: '등장하는 모든 적 부대를 격파하면 클리어', escort: '제한 시간 동안 수송선을 지켜내면 클리어 (수송선 파괴 시 실패)', boss: '보스 기체를 격파하면 클리어', targets: '모든 에너지 코어를 파괴하고 적을 소탕하면 클리어', survive: '제한 시간 동안 콜로니 게이트를 사수하면 클리어' };
    $('missionDetail').innerHTML =
      '<div class="md-sub">' + m.sub + '</div><h3>' + m.name + '</h3>' +
      '<p>' + m.desc + '</p>' +
      '<div class="md-tags"><span class="md-tag">목표: ' + TYPE_LABEL[m.type] + '</span><span class="md-tag gold">보상 ' + fmt(m.reward) + ' C</span><span class="md-tag">난이도 ' + m.level + '</span>' +
      (done ? '<span class="md-tag" style="border-color:#6dffb0;color:#6dffb0">클리어 완료</span>' : '') + '</div>' +
      '<p style="font-size:11.5px;color:#8fa8c8">' + typeDesc[m.type] + '</p>' +
      '<div class="md-btns">' +
      (locked ? '<button class="btn" disabled>🔒 이전 임무 클리어 필요</button>' : '<button class="btn primary" data-act="launch">출격 ▶</button>') +
      '<button class="btn ghost" data-act="back">← 격납고</button></div>';
  }
  $('missionList').addEventListener('click', function (e) {
    var b = e.target.closest('[data-mid]'); if (!b) return;
    var id = parseInt(b.getAttribute('data-mid'), 10);
    if (!missionUnlocked(id)) { SL.Audio.play('back'); return; }
    selectedMission = id; SL.Audio.play('tab'); renderMissions();
  });
  $('missionDetail').addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]'); if (!b) return;
    SL.Audio.init(); SL.Audio.play('ui');
    if (b.getAttribute('data-act') === 'launch') startBattle(selectedMission);
    else if (b.getAttribute('data-act') === 'back') openHangar();
  });
  $('btnMsBack').addEventListener('click', function () { SL.Audio.play('back'); openHangar(); });
  function openMissions() {
    var u = SL.unitById(SL.State.selected);
    if (!preview || previewUnit.id !== u.id) setPreview(u);
    /* 다음 미완료 미션 자동 선택 */
    var next = 1;
    for (var i = 1; i <= 10; i++) { if (missionUnlocked(i) && SL.State.cleared.indexOf(i) < 0) { next = i; break; } }
    if (selectedMission > 1 && !missionUnlocked(selectedMission)) selectedMission = next;
    showScreen('missions'); renderMissions();
    SL.Audio.startMusic('hangar');
  }
  function openHangar() {
    showScreen('hangar');
    refreshHangar();
    var u = SL.unitById(SL.State.selected);
    if (!preview || previewUnit.id !== u.id) setPreview(u);
    SL.Audio.stopMusic(); SL.Audio.startMusic('hangar');
  }

  /* ==================== 토스트/컷인 ==================== */
  var toastT = 0;
  function toast(title, sub) {
    $('toastTitle').textContent = title;
    $('toastSub').textContent = sub || '';
    $('toast').classList.remove('hide');
    requestAnimationFrame(function () { $('toast').classList.add('show'); });
    toastT = 2.4;
  }
  var cutinT = 0;
  function showCutin(main, sub, color) {
    $('cutinMain').textContent = main;
    $('cutinSub').textContent = sub || '';
    $('cutinMain').style.textShadow = '0 0 20px ' + (color || 'rgba(79,216,255,.95)') + ', 0 0 46px rgba(79,120,255,.7), 3px 4px 0 rgba(0,0,0,.6)';
    $('cutin').classList.remove('hide');
    requestAnimationFrame(function () { $('cutin').classList.add('show'); });
    cutinT = 1.1;
  }

  /* ==================== 가챠 ==================== */
  var gachaState = null;
  var gcFlash = 0, gcRarityTextT = 0;
  function rollRarity() {
    var r = Math.random();
    if (r < 0.03) return 'UR';
    if (r < 0.15) return 'SSR';
    if (r < 0.45) return 'SR';
    return 'R';
  }
  function generateResults(count, forcedRarity) {
    var res = [], gotSR = false;
    for (var i = 0; i < count; i++) {
      var rarity = forcedRarity || rollRarity();
      if (count === 10 && i === count - 1 && !gotSR && rarity === 'R') rarity = 'SR';
      if (rarity !== 'R') gotSR = true;
      var pool = SL.units.filter(function (u) { return u.rarity === rarity; });
      var unit = pool[(Math.random() * pool.length) | 0];
      var owned = SL.State.owned[unit.id] != null;
      var prev = owned ? SL.State.owned[unit.id] : null;
      var isNew = false, refund = 0, newLvl = 0;
      if (!owned) { SL.State.owned[unit.id] = 0; isNew = true; newLvl = 0; }
      else if (prev < 5) { SL.State.owned[unit.id] = prev + 1; newLvl = prev + 1; }
      else { refund = SL.RARITY[rarity].dup * 2; SL.State.credits += refund; newLvl = prev; }
      res.push({ unit: unit, rarity: rarity, isNew: isNew, prevLvl: prev, newLvl: newLvl, refund: refund });
    }
    SL.State.stats.pulls += count;
    save();
    return res;
  }
  function refreshGachaIdle() {
    $('gCredits').textContent = fmt(SL.State.credits);
    $('gOwned').textContent = Object.keys(SL.State.owned).length + '/36';
    $('gOwned').textContent = Object.keys(SL.State.owned).length;
    $('btnPull1').disabled = SL.State.credits < PULL_COST1;
    $('btnPull10').disabled = SL.State.credits < PULL_COST10;
    $('btnPull10').innerHTML = '10연 뽑기 <small>' + fmt(PULL_COST10) + ' C · SR 이상 1기 확정</small>';
  }
  function openGacha() {
    showScreen('gacha');
    SL.Gacha.resetIdle();
    $('gachaIdle').classList.remove('hide');
    $('gachaResult').classList.add('hide');
    $('gachaCine').classList.add('hide');
    $('grDetail').classList.add('hide');
    refreshGachaIdle();
    SL.Audio.stopMusic(); SL.Audio.startMusic('hangar');
  }
  function doPull(count, forcedRarity) {
    var cost = count === 10 ? PULL_COST10 : PULL_COST1;
    if (SL.State.credits < cost) { SL.Audio.play('back'); toast('크레딧 부족', '미션을 클리어해 보급 크레딧을 모으세요'); return false; }
    SL.Audio.init();
    SL.State.credits -= cost;
    save();
    var results = generateResults(count, forcedRarity);
    gachaState = { results: results, mode: count === 10 ? 'ten' : 'single', revealed: false };
    $('gachaIdle').classList.add('hide');
    $('gachaResult').classList.add('hide');
    $('grDetail').classList.add('hide');
    $('gachaCine').classList.remove('hide');
    $('gcCard').classList.add('hide');
    $('gcCutin').classList.remove('show');
    $('gcRarityText').classList.remove('show');
    $('gcSkip').classList.remove('hide');
    $('gcRarityFrame').style.opacity = 0;
    $('gcSpeedLines').style.opacity = 0;
    gcFlash = 0; gcRarityTextT = 0;
    SL.Gacha.start(results, count === 10 ? 'ten' : 'single');
    return true;
  }
  function currentFeatured() {
    if (!gachaState) return null;
    var best = gachaState.results[0];
    for (var i = 0; i < gachaState.results.length; i++) {
      if (SL.RARITY_ORDER.indexOf(gachaState.results[i].rarity) > SL.RARITY_ORDER.indexOf(best.rarity)) best = gachaState.results[i];
    }
    return best;
  }
  function fillRevealCard(r) {
    if (!r) return;
    var R = SL.RARITY[r.rarity];
    var u = r.unit;
    $('gcRarity').className = 'rar big ' + r.rarity;
    $('gcRarity').textContent = r.rarity;
    var tag = $('gcTag');
    if (r.isNew) { tag.className = 'tag new'; tag.textContent = 'NEW 기체 획득!'; }
    else if (r.refund > 0) { tag.className = 'tag refund'; tag.textContent = '중복 · +' + fmt(r.refund) + ' C 환급'; }
    else { tag.className = 'tag dup'; tag.textContent = '중복 획득 · 강화 +' + r.newLvl; }
    $('gcCode').textContent = u.code + ' · ' + R.label;
    $('gcName').textContent = u.name;
    $('gcCls').textContent = u.clsName + ' · ' + SL.CLASSES.filter(function (c) { return c.key === u.cls; })[0].en;
    var mul = SL.enhanceMul(r.newLvl);
    $('gcStats').innerHTML =
      '<div><span>HP</span><b>' + Math.round(u.hp * mul) + '</b></div>' +
      '<div><span>ATK</span><b>' + Math.round(u.atk * mul) + '</b></div>' +
      '<div><span>SPD</span><b>' + u.spd + '</b></div>' +
      '<div><span>EN</span><b>' + u.en + '</b></div>';
    $('gcOk').textContent = gachaState.mode === 'ten' ? '10연 결과 보기 ▶' : '확인';
  }
  function showGachaResultGrid() {
    if (!gachaState) return;
    var res = gachaState.results;
    $('gachaCine').classList.add('hide');
    $('gachaResult').classList.remove('hide');
    $('gachaResult').classList.remove('detailmode');
    $('grDetail').classList.add('hide');
    $('grTitle').textContent = gachaState.mode === 'ten' ? '10연 뽑기 결과' : '1회 뽑기 결과';
    var nNew = res.filter(function (r) { return r.isNew; }).length;
    var nUp = res.filter(function (r) { return !r.isNew && r.refund === 0; }).length;
    var refund = res.reduce(function (a, r) { return a + (r.refund || 0); }, 0);
    var counts = { R: 0, SR: 0, SSR: 0, UR: 0 };
    res.forEach(function (r) { counts[r.rarity]++; });
    $('grSummary').innerHTML = '신규 <b style="color:#6dffb0">' + nNew + '</b> · 강화 <b style="color:#ffd24a">' + nUp + '</b> · 환급 <b>' + fmt(refund) + ' C</b> &nbsp;|&nbsp; ' +
      '<span style="color:#6ab4ff">R ' + counts.R + '</span> · <span style="color:#c79cff">SR ' + counts.SR + '</span> · <span style="color:#ffd86a">SSR ' + counts.SSR + '</span> · <span style="color:#ff7e96">UR ' + counts.UR + '</span>';
    $('grGrid').style.gridTemplateColumns = gachaState.mode === 'ten' ? '' : 'repeat(1, minmax(0, 200px))';
    $('grGrid').innerHTML = res.map(function (r, i) {
      var tagTxt = r.isNew ? 'NEW' : (r.refund > 0 ? '환급 +' + r.refund + 'C' : '강화 +' + r.newLvl);
      var tagCls = r.isNew ? '' : (r.refund > 0 ? 'refund' : 'dup');
      return '<button class="gcard ' + r.rarity + '" data-gi="' + i + '" style="animation-delay:' + (i * 0.045) + 's">' +
        '<div class="gc-r"><span>' + r.rarity + '</span><span>' + r.unit.clsName + '</span></div>' +
        '<div class="gc-name">' + r.unit.name + '</div><div class="gc-code">' + r.unit.code + '</div>' +
        '<span class="gc-tag ' + tagCls + '">' + tagTxt + '</span></button>';
    }).join('');
    $('grBack').textContent = '확인';
    $('grAgain').classList.toggle('hide', gachaState.mode !== 'ten');
    $('grAgain').disabled = SL.State.credits < PULL_COST10;
    SL.Audio.play('ui');
  }
  function showGachaDetail(i) {
    if (!gachaState) return;
    var r = gachaState.results[i];
    if (!r) return;
    SL.Gacha.showDetail(r.unit);
    var u = r.unit, mul = SL.enhanceMul(r.newLvl);
    var tagTxt = r.isNew ? 'NEW 기체 획득!' : (r.refund > 0 ? '중복 · +' + fmt(r.refund) + ' C 환급' : '중복 획득 · 강화 +' + r.newLvl);
    $('gachaResult').classList.add('detailmode');
    $('grDetail').innerHTML =
      '<div class="grd-info"><div class="grd-stats" style="margin:0 0 3px"><span class="rar ' + r.rarity + '">' + r.rarity + '</span><span>' + u.code + '</span><span class="grd-tag">' + tagTxt + '</span></div>' +
      '<h3>' + u.name + '<small style="font-size:11px;color:#9db4d4;margin-left:8px;font-weight:600">' + u.clsName + ' · 3D 상세 보기</small></h3>' +
      '<p>' + (u.desc || '') + '</p>' +
      '<div class="grd-stats"><span>HP <b>' + Math.round(u.hp * mul) + '</b></span><span>ATK <b>' + Math.round(u.atk * mul) + '</b></span><span>SPD <b>' + u.spd + '</b></span><span>EN <b>' + u.en + '</b></span></div></div>' +
      '<div class="grd-acts"><button class="btn tiny" data-act="list">← 목록으로</button><button class="btn tiny primary" data-act="close">격납고로</button></div>';
    $('grDetail').classList.remove('hide');
    $('grBack').classList.add('hide');
    $('grAgain').classList.add('hide');
    SL.Audio.play('tab');
  }
  $('btnGachaBack').addEventListener('click', function () { SL.Audio.play('back'); openHangar(); });
  $('btnPull1').addEventListener('click', function () { SL.Audio.play('ui'); doPull(1); });
  $('btnPull10').addEventListener('click', function () { SL.Audio.play('ui'); doPull(10); });
  $('gcSkip').addEventListener('click', function () { SL.Audio.play('back'); SL.Gacha.skip(); });
  $('gcOk').addEventListener('click', function () {
    SL.Audio.play('ui');
    if (gachaState && gachaState.mode === 'ten') showGachaResultGrid();
    else { SL.Gacha.resetIdle(); $('gachaCine').classList.add('hide'); $('gachaIdle').classList.remove('hide'); $('gcCard').classList.add('hide'); $('gcRarityText').classList.remove('show'); $('gcRarityFrame').style.opacity = 0; refreshGachaIdle(); }
  });
  $('grGrid').addEventListener('click', function (e) {
    var b = e.target.closest('[data-gi]'); if (!b) return;
    showGachaDetail(parseInt(b.getAttribute('data-gi'), 10));
  });
  $('grDetail').addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]'); if (!b) return;
    SL.Audio.play('ui');
    if (b.getAttribute('data-act') === 'list') {
      $('gachaResult').classList.remove('detailmode');
      $('grDetail').classList.add('hide');
      $('grBack').classList.remove('hide');
      if (gachaState && gachaState.mode === 'ten') $('grAgain').classList.remove('hide');
    } else if (b.getAttribute('data-act') === 'close') {
      $('gachaResult').classList.add('hide'); $('gachaResult').classList.remove('detailmode'); $('grDetail').classList.add('hide');
      openGacha();
    }
  });
  $('grBack').addEventListener('click', function () {
    SL.Audio.play('ui');
    $('gachaResult').classList.add('hide'); $('gachaResult').classList.remove('detailmode'); $('grDetail').classList.add('hide');
    openGacha();
  });
  $('grAgain').addEventListener('click', function () {
    if (!gachaState) return;
    if (doPull(10)) { /* cine */ } else refreshGachaIdle();
  });

  /* 가챠 씬 이벤트 (시네마틱 DOM 연출) */
  function setupGachaEvents() {
    SL.Gacha.onEvent = function (name, data) {
      var rar = SL.Gacha.rarity;
      var rc = SL.Gacha.RC[rar] || SL.Gacha.RC.R;
      if (name === 'launch') {
        gcFlash = rc.flash * 0.78;
        $('gcCutinMain').textContent = rc.cutinMain;
        $('gcCutinSub').textContent = rc.cutinSub;
        $('gcCutin').classList.remove('hide');
        requestAnimationFrame(function () { $('gcCutin').classList.add('show'); });
        $('gcRarityFrame').style.opacity = (rar === 'SSR' || rar === 'UR') ? 0.28 : 0;
        $('gcSpeedLines').style.opacity = (rar === 'UR') ? 0.6 : (rar === 'SSR' ? 0.32 : 0);
        if (rar === 'UR') { $('gcCutinMain').style.color = '#fff1b8'; $('gcCutinMain').style.textShadow = '0 0 28px #ff3a6a, 0 0 70px #ffd24a, 4px 5px 0 rgba(0,0,0,.65)'; }
        else if (rar === 'SSR') { $('gcCutinMain').style.color = '#fff6cc'; $('gcCutinMain').style.textShadow = '0 0 26px #ffd24a, 0 0 64px #6dffb0, 4px 5px 0 rgba(0,0,0,.65)'; }
        else { $('gcCutinMain').style.color = '#fff'; $('gcCutinMain').style.textShadow = '0 0 24px rgba(160,120,255,.95), 0 0 60px rgba(255,210,74,.8), 4px 5px 0 rgba(0,0,0,.65)'; }
      } else if (name === 'descent') {
        $('gcCutin').classList.remove('show');
        $('gcSpeedLines').style.opacity = 0;
      } else if (name === 'reveal') {
        $('gcCutin').classList.remove('show'); $('gcCutin').classList.add('hide');
        $('gcSpeedLines').style.opacity = 0;
        gcFlash = Math.max(gcFlash, rc.flash * 0.8);
        $('gcRarityFrame').style.opacity = (rar === 'SSR' || rar === 'UR') ? 0.26 : 0.12;
        $('gcRarityFrame').style.boxShadow = 'inset 0 0 140px 34px ' + hexA(rc.beam, 0.55) + ', inset 0 0 0 3px ' + hexA(rc.glow, 0.7);
        var rt = $('gcRarityText');
        rt.textContent = rar;
        rt.style.color = SL.RARITY[rar].color;
        rt.classList.remove('show');
        requestAnimationFrame(function () { rt.classList.add('show'); });
        gcRarityTextT = 2.4;
        var feat = currentFeatured();
        fillRevealCard(feat);
        $('gcCard').classList.remove('hide');
        $('gcCard').style.animation = 'none'; void $('gcCard').offsetWidth; $('gcCard').style.animation = '';
        $('gcSkip').classList.add('hide');
      } else if (name === 'done') {
        $('gcSkip').classList.add('hide');
      }
    };
  }
  function hexA(hex, a) {
    var c = new THREE.Color(hex);
    return 'rgba(' + Math.round(c.r * 255) + ',' + Math.round(c.g * 255) + ',' + Math.round(c.b * 255) + ',' + a + ')';
  }

  /* ==================== 전투 시작/결과 ==================== */
  function startBattle(missionId) {
    SL.Audio.init();
    SL.Gacha.resetIdle();
    clearBattleDom();
    selectedMission = missionId;
    showScreen('battle');
    $('modalResult').classList.add('hide');
    $('modalSettings').classList.add('hide');
    SL.Battle.start(missionId, {
      cockpitEnabled: !!SL.State.settings.cockpitEnabled,
      defaultView: SL.State.settings.defaultView,
      sensitivity: SL.State.settings.sensitivity,
      shake: SL.State.settings.shake !== false,
      quality: SL.State.settings.quality
    });
    SL.Audio.stopMusic(); SL.Audio.startMusic('battle');
    refreshSkillSlots();
    var u = SL.unitById(SL.State.selected);
    $('hudRarity').className = 'rar ' + u.rarity; $('hudRarity').textContent = u.rarity;
    $('hudUnitName').textContent = u.code + ' ' + u.name;
    $('hudUnitCls').textContent = u.clsName;
    $('viewLabel').textContent = VIEW_NAME[SL.Battle.view] || '머리 위';
    lastView = '';
    updateHUD(0);
  }
  function refreshSkillSlots() {
    var u = SL.unitById(SL.State.selected);
    var defs = SL.Battle.SKILLS[u.cls] || SL.Battle.SKILLS.assault;
    var icons = { combo: '⚔', beam: '✦', slam: '☄', barrage: '◈', burst: '★' };
    for (var i = 0; i < 3; i++) {
      var el = $('sk' + (i + 1)), sk = defs[i];
      el.querySelector('.sk-ic').textContent = icons[sk.type] || '✦';
      el.querySelector('.sk-name').textContent = sk.name;
      el.querySelector('.sk-en').textContent = sk.cost + ' EN';
      el.querySelector('.sk-cd').innerHTML = '<b class="cdnum"></b>';
      el.title = sk.name + ' (' + sk.en + ')';
    }
  }
  function clearBattleDom() {
    $('enemyLabels').innerHTML = '';
    eLabels = {};
    $('popups').innerHTML = '';
    popups = [];
    $('cutin').classList.add('hide'); $('cutin').classList.remove('show');
    $('toast').classList.add('hide'); $('toast').classList.remove('show');
    $('flyBanner').classList.add('hide');
    $('hudDmgFlash').style.opacity = 0;
    $('joyKnob').style.transform = '';
    SL.Battle.input.mx = 0; SL.Battle.input.my = 0; SL.Battle.input.atkHeld = false; SL.Battle.input.guardHeld = false; SL.Battle.input.up = false; SL.Battle.input.down = false;
  }
  SL.Battle.onResult = function (result) {
    var m = SL.missionById(result.missionId);
    if (result.win) {
      var first = SL.State.cleared.indexOf(m.id) < 0;
      if (first) SL.State.cleared.push(m.id);
      result.reward = first ? m.reward : Math.round(m.reward * 0.4);
      result.firstClear = first;
      SL.State.credits += result.reward;
      save();
    }
    SL.Audio.stopMusic(); SL.Audio.startMusic('hangar');
    showResultModal(result);
  };
  function showResultModal(result) {
    var m = SL.missionById(result.missionId);
    var card = document.querySelector('#modalResult .modal-card');
    card.classList.toggle('lose', !result.win);
    $('resBadge').textContent = result.win ? 'MISSION COMPLETE' : 'MISSION FAILED';
    $('resTitle').textContent = result.win ? '임무 완료' : '임무 실패';
    $('resMission').textContent = (result.win ? '✅ ' : '❌ ') + m.name + (result.win && result.firstClear ? ' · 첫 클리어!' : (result.win ? ' · 재클리어 보상 40%' : ''));
    $('resTime').textContent = result.time + '초';
    $('resKills').textContent = result.kills;
    $('resCredits').textContent = (result.win ? '+' + fmt(result.reward) : '0') + ' C';
    var nextId = m.id + 1;
    $('resNext').classList.toggle('hide', !(result.win && nextId <= SL.missions.length && missionUnlocked(nextId)));
    $('modalResult').classList.remove('hide');
  }
  $('resHangar').addEventListener('click', function () { SL.Audio.play('ui'); $('modalResult').classList.add('hide'); SL.Battle.stop(); openHangar(); });
  $('resRetry').addEventListener('click', function () { SL.Audio.play('ui'); startBattle(selectedMission); });
  $('resNext').addEventListener('click', function () {
    SL.Audio.play('ui');
    var nextId = Math.min(SL.missions.length, selectedMission + 1);
    if (missionUnlocked(nextId)) startBattle(nextId);
  });

  /* ==================== 설정 모달 ==================== */
  var settingsOpen = false;
  function syncSettingsUI() {
    var st = SL.State.settings;
    $('setMaster').value = st.master; $('setMasterVal').textContent = st.master + '%';
    $('setSfx').value = st.sfx; $('setSfxVal').textContent = st.sfx + '%';
    $('setBgm').value = st.bgm; $('setBgmVal').textContent = st.bgm + '%';
    $('setSens').value = Math.round(st.sensitivity * 100); $('setSensVal').textContent = st.sensitivity.toFixed(1) + '×';
    segSet('setQuality', st.quality);
    segSet('setView', st.defaultView);
    segSet('setCockpit', st.cockpitEnabled ? 'on' : 'off');
    segSet('setShake', st.shake ? 'on' : 'off');
  }
  function segSet(id, val) {
    Array.prototype.forEach.call($(id).children, function (b) { b.classList.toggle('on', b.getAttribute('data-v') === val); });
  }
  function applySettings() {
    var st = SL.State.settings;
    SL.Audio.setVolumes({ master: st.master / 100, sfx: st.sfx / 100, bgm: st.bgm / 100 });
    SL.Battle.settings.cockpitEnabled = !!st.cockpitEnabled;
    SL.Battle.settings.sensitivity = st.sensitivity;
    SL.Battle.settings.shake = st.shake !== false;
    save();
  }
  function openSettings() {
    settingsOpen = true;
    syncSettingsUI();
    $('modalSettings').classList.remove('hide');
    if (screen === 'battle' && SL.Battle.active) SL.Battle.paused = true;
  }
  function closeSettings() {
    settingsOpen = false;
    $('modalSettings').classList.add('hide');
    SL.Battle.paused = false;
    applySettings();
    save();
  }
  $('setClose').addEventListener('click', function () { SL.Audio.play('back'); closeSettings(); });
  $('modalSettings').addEventListener('pointerdown', function (e) { if (e.target === $('modalSettings')) closeSettings(); });
  $('setMaster').addEventListener('input', function () { SL.State.settings.master = +this.value; $('setMasterVal').textContent = this.value + '%'; applySettings(); });
  $('setSfx').addEventListener('input', function () { SL.State.settings.sfx = +this.value; $('setSfxVal').textContent = this.value + '%'; applySettings(); });
  $('setBgm').addEventListener('input', function () { SL.State.settings.bgm = +this.value; $('setBgmVal').textContent = this.value + '%'; applySettings(); });
  $('setSens').addEventListener('input', function () { SL.State.settings.sensitivity = (+this.value) / 100; $('setSensVal').textContent = SL.State.settings.sensitivity.toFixed(1) + '×'; applySettings(); });
  function bindSeg(id, fn) {
    $(id).addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      SL.Audio.play('tab'); fn(b.getAttribute('data-v')); syncSettingsUI(); applySettings();
    });
  }
  bindSeg('setQuality', function (v) { SL.State.settings.quality = v; applyQuality(); });
  bindSeg('setView', function (v) { SL.State.settings.defaultView = v; });
  bindSeg('setCockpit', function (v) { SL.State.settings.cockpitEnabled = v === 'on'; });
  bindSeg('setShake', function (v) { SL.State.settings.shake = v === 'on'; });
  $('btnSettingsHud').addEventListener('click', function () { SL.Audio.init(); SL.Audio.play('ui'); openSettings(); });

  /* ==================== 전투 입력 ==================== */
  function bindHold(el, onDown, onUp) {
    el.addEventListener('pointerdown', function (e) { e.preventDefault(); e.stopPropagation(); SL.Audio.init(); try { el.setPointerCapture(e.pointerId); } catch (er) {} onDown(e); el.classList.add('on'); });
    var up = function (e) { el.classList.remove('on'); if (onUp) onUp(e); };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('lostpointercapture', up);
  }
  var ATK = SL.Battle.input;
  bindHold($('btnAtk'), function () { ATK.atkHeld = true; }, function () { ATK.atkHeld = false; });
  bindHold($('btnGuard'), function () { ATK.guardHeld = true; }, function () { ATK.guardHeld = false; });
  bindHold($('btnUp'), function () { ATK.up = true; }, function () { ATK.up = false; });
  bindHold($('btnDown'), function () { ATK.down = true; }, function () { ATK.down = false; });
  $('btnDash').addEventListener('pointerdown', function (e) { e.preventDefault(); e.stopPropagation(); SL.Battle.triggerDash(); });
  $('btnFly').addEventListener('pointerdown', function (e) { e.preventDefault(); e.stopPropagation(); SL.Battle.triggerFly(); });
  $('btnView').addEventListener('pointerdown', function (e) { e.preventDefault(); e.stopPropagation(); SL.Battle.toggleView(); });
  [1, 2, 3].forEach(function (n) {
    $('sk' + n).addEventListener('pointerdown', function (e) { e.preventDefault(); e.stopPropagation(); SL.Battle.useSkill(n - 1); });
  });

  /* 조이스틱 */
  var joy = { active: false, id: null, cx: 0, cy: 0, R: 46 };
  var joyBase = $('joyBase'), joyKnob = $('joyKnob');
  joyBase.addEventListener('pointerdown', function (e) {
    e.preventDefault(); e.stopPropagation(); SL.Audio.init();
    var r = joyBase.getBoundingClientRect();
    joy.cx = r.left + r.width / 2; joy.cy = r.top + r.height / 2; joy.R = r.width * 0.36;
    joy.active = true; joy.id = e.pointerId;
    try { joyBase.setPointerCapture(e.pointerId); } catch (er) {}
    moveJoy(e);
  });
  joyBase.addEventListener('pointermove', function (e) { if (joy.active && e.pointerId === joy.id) moveJoy(e); });
  function endJoy(e) {
    if (!joy.active) return; joy.active = false; joy.id = null;
    joyKnob.style.transform = ''; ATK.mx = 0; ATK.my = 0;
  }
  joyBase.addEventListener('pointerup', endJoy);
  joyBase.addEventListener('pointercancel', endJoy);
  joyBase.addEventListener('lostpointercapture', endJoy);
  function moveJoy(e) {
    var dx = e.clientX - joy.cx, dy = e.clientY - joy.cy;
    var d = Math.sqrt(dx * dx + dy * dy);
    if (d > joy.R) { dx = dx / d * joy.R; dy = dy / d * joy.R; }
    joyKnob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
    ATK.mx = dx / joy.R; ATK.my = -dy / joy.R;
  }

  /* 캔버스 드래그 (시점 회전 + 좌클릭 공격 + 우클릭 실드) */
  var drag = { id: null, x: 0, y: 0, right: false, left: false, moved: 0 };
  canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  canvas.addEventListener('pointerdown', function (e) {
    SL.Audio.init();
    drag.id = e.pointerId; drag.x = e.clientX; drag.y = e.clientY; drag.moved = 0;
    try { canvas.setPointerCapture(e.pointerId); } catch (er) {}
    if (screen === 'battle') {
      if (e.button === 2) { drag.right = true; ATK.guardHeld = true; }
      else { drag.left = true; ATK.atkHeld = true; }
    }
  });
  canvas.addEventListener('pointermove', function (e) {
    if (drag.id !== e.pointerId) return;
    var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
    if (screen === 'battle') {
      SL.Battle.camYaw -= dx * 0.0052 * SL.State.settings.sensitivity;
    } else if (screen === 'hangar' || screen === 'missions') {
      hangarOrbit.yaw += dx * 0.008;
      hangarOrbit.pitch = Math.max(-0.25, Math.min(0.5, hangarOrbit.pitch + dy * 0.004));
    }
  });
  function endCanvasDrag(e) {
    if (drag.id !== e.pointerId) return;
    drag.id = null;
    if (screen === 'battle') {
      if (drag.left) { ATK.atkHeld = false; drag.left = false; }
      if (drag.right) { ATK.guardHeld = false; drag.right = false; }
    }
  }
  canvas.addEventListener('pointerup', endCanvasDrag);
  canvas.addEventListener('pointercancel', endCanvasDrag);
  canvas.addEventListener('lostpointercapture', endCanvasDrag);

  /* 키보드 */
  window.addEventListener('keydown', function (e) {
    SL.Keys[e.code] = true;
    SL.Audio.init();
    if (e.code === 'Space' || e.code.indexOf('Arrow') === 0) e.preventDefault();
    if (e.repeat) return;
    if (settingsOpen) { if (e.code === 'Escape') closeSettings(); return; }
    if (screen === 'battle') {
      if (e.code === 'Space') SL.Battle.triggerFly();
      else if (e.code === 'KeyV') SL.Battle.toggleView();
      else if (e.code === 'Digit1') SL.Battle.useSkill(0);
      else if (e.code === 'Digit2') SL.Battle.useSkill(1);
      else if (e.code === 'Digit3') SL.Battle.useSkill(2);
      else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') SL.Battle.triggerDash();
      else if (e.code === 'Escape' || e.code === 'KeyP') openSettings();
    }
  });
  window.addEventListener('keyup', function (e) { SL.Keys[e.code] = false; });
  window.addEventListener('blur', function () { SL.Keys = {}; ATK.atkHeld = false; ATK.guardHeld = false; ATK.mx = 0; ATK.my = 0; });

  /* ==================== HUD 업데이트 ==================== */
  var eLabels = {};
  var popups = [];
  var lastView = '';
  var radarCtx = $('radar').getContext('2d');
  var _projV = new THREE.Vector3();

  function projectTo(x, y, z) {
    var cam = SL.Battle.camera;
    _projV.set(x, y, z).project(cam);
    var w = window.innerWidth, h = window.innerHeight;
    return { x: (_projV.x * 0.5 + 0.5) * w, y: (-_projV.y * 0.5 + 0.5) * h, vis: _projV.z < 1 && _projV.z > -1 };
  }

  function updateHUD(dt) {
    var B = SL.Battle;
    var s = B.snapshot();
    var P = s;
    var hpPct = s.maxHp ? Math.max(0, s.hp / s.maxHp * 100) : 0;
    $('hudHpFill').style.width = hpPct + '%';
    $('hudHpText').textContent = Math.max(0, Math.round(s.hp)) + '/' + s.maxHp;
    var enPct = s.maxHp ? 0 : 0;
    var maxEn = SL.unitById(SL.State.selected).en;
    $('hudEnFill').style.width = Math.max(0, Math.min(100, (s.en || 0) / maxEn * 100)) + '%';
    $('hudEnText').textContent = Math.round(s.en || 0) + '/' + maxEn;

    /* 시점 라벨 */
    if (B.view !== lastView) {
      lastView = B.view;
      $('viewLabel').textContent = VIEW_NAME[B.view] || '머리 위';
    }

    /* 미션 목표 */
    if (s.mission) {
      var m = s.mission;
      var mission = SL.missionById(m.id);
      $('hudMissionName').textContent = 'MISSION ' + (m.id < 10 ? '0' : '') + m.id + ' · ' + m.name;
      var obj = '', fill = 0;
      if (m.type === 'kill') {
        obj = '적 부대 격파 <b>' + s.kills + '</b> · 웨이브 <b>' + Math.min(s.waveIdx, m.wavesTotal) + '/' + m.wavesTotal + '</b>';
        fill = Math.min(1, (s.waveIdx + (s.enemies.length ? 0.4 : 0)) / m.wavesTotal);
      } else if (m.type === 'targets') {
        var destroyed = m.targetsTotal - m.targetsAlive;
        obj = '에너지 코어 파괴 <b>' + destroyed + '/' + m.targetsTotal + '</b>' + (s.enemies.length ? ' · 적 <b>' + s.enemies.length + '</b>' : '');
        fill = m.targetsTotal ? destroyed / m.targetsTotal : 0;
      } else if (m.type === 'boss') {
        obj = m.boss ? ('보스 격파 <b>' + Math.round(m.boss.hp / m.boss.maxHp * 100) + '%</b> · ' + m.boss.name) : '보스 격파';
        fill = m.boss ? 1 - m.boss.hp / m.boss.maxHp : 0;
      } else if (m.type === 'escort') {
        var rem = Math.max(0, m.duration - m.time);
        obj = '수송선 호위 <b>' + Math.ceil(rem) + 's</b> · 선체 <b>' + Math.round(Math.max(0, m.shipHp) / m.shipMax * 100) + '%</b>';
        fill = Math.min(1, m.time / m.duration);
      } else if (m.type === 'survive') {
        var rem2 = Math.max(0, m.duration - m.time);
        obj = '콜로니 방어 <b>' + Math.ceil(rem2) + 's</b> · 게이트 <b>' + Math.round(Math.max(0, m.baseHp) / m.baseMax * 100) + '%</b>';
        fill = Math.min(1, m.time / m.duration);
      }
      $('hudObjective').innerHTML = obj;
      $('hudObjFill').style.width = (fill * 100).toFixed(1) + '%';
    }

    /* 스킬 슬롯 */
    var u = SL.unitById(SL.State.selected);
    var defs = B.SKILLS[u.cls] || B.SKILLS.assault;
    for (var i = 0; i < 3; i++) {
      var el = $('sk' + (i + 1)), sk = defs[i];
      var cd = s.skillCd ? s.skillCd[i] : 0;
      var frac = cd > 0 ? cd / sk.cd : 0;
      el.style.setProperty('--p', frac.toFixed(3));
      var cooling = cd > 0;
      el.classList.toggle('cooling', cooling);
      var numEl = el.querySelector('.cdnum');
      if (numEl) numEl.textContent = cooling ? cd.toFixed(1) : '';
      el.classList.toggle('noen', (s.en || 0) < sk.cost);
      el.classList.toggle('ready', !cooling && (s.en || 0) >= sk.cost);
    }

    /* 플라이 버튼 */
    var flyBtn = $('btnFly'), flyText = $('flyText');
    var active = !!s.flyActive, cd2 = s.flyCooldown || 0;
    var frac2 = active ? s.flyTime / s.flyMax : (cd2 > 0 ? 1 - cd2 / 8.0 : 1);
    flyBtn.style.setProperty('--fp', Math.max(0, Math.min(1, frac2)).toFixed(3));
    flyBtn.classList.toggle('active', active);
    flyBtn.classList.toggle('cooling', !active && cd2 > 0);
    if (active) flyText.textContent = s.flyTime.toFixed(1) + 's';
    else if (cd2 > 0) flyText.textContent = '충전 ' + cd2.toFixed(1) + 's';
    else flyText.textContent = 'FLY 8.0s';
    $('flyAlt').classList.toggle('hide', !active);
    if (active) {
      $('flyBanner').classList.remove('hide');
      $('flyBannerTime').textContent = s.flyTime.toFixed(1);
    } else $('flyBanner').classList.add('hide');

    /* 이벤트 처리 */
    var evs = B.drainEvents();
    for (var e = 0; e < evs.length; e++) {
      handleBattleEvent(evs[e]);
    }

    /* 토스트/컷인 타이머 */
    if (toastT > 0) { toastT -= dt; if (toastT <= 0) { $('toast').classList.remove('show'); setTimeout(function () { if (toastT <= 0) $('toast').classList.add('hide'); }, 320); } }
    if (cutinT > 0) { cutinT -= dt; if (cutinT <= 0) { $('cutin').classList.remove('show'); setTimeout(function () { if (cutinT <= 0) $('cutin').classList.add('hide'); }, 250); } }

    /* 데미지 팝업 */
    for (var p = popups.length - 1; p >= 0; p--) {
      var pp = popups[p];
      pp.t += dt;
      var u2 = pp.t / pp.life;
      if (u2 >= 1) { if (pp.el.parentNode) pp.el.parentNode.removeChild(pp.el); popups.splice(p, 1); continue; }
      var pr = projectTo(pp.pos.x, pp.pos.y + u2 * 2.4, pp.pos.z);
      if (!pr.vis) { pp.el.style.opacity = 0; continue; }
      pp.el.style.transform = 'translate(' + pr.x + 'px,' + pr.y + 'px) translate(-50%,-50%) scale(' + (pp.big ? 1.15 - u2 * 0.2 : 1) + ')';
      pp.el.style.opacity = String(1 - Math.max(0, u2 - 0.55) / 0.45);
    }
    /* 적 라벨 */
    var seen = {};
    if (s.enemies) {
      for (var k = 0; k < s.enemies.length; k++) {
        var en = s.enemies[k];
        seen[en.id] = true;
        var lb = eLabels[en.id];
        if (!lb) {
          var d = document.createElement('div');
          d.className = 'eLabel' + (en.boss ? ' boss' : '');
          d.innerHTML = '<div class="el-name">' + (en.boss ? '⚠ ' : '') + en.name + '</div><div class="el-bar"><i></i></div>';
          $('enemyLabels').appendChild(d);
          lb = eLabels[en.id] = { el: d, bar: d.querySelector('.el-bar i') };
        }
        var prj = projectTo(en.x, en.y + en.h + 0.55, en.z);
        if (!prj.vis || prj.x < -80 || prj.x > window.innerWidth + 80 || prj.y < -40 || prj.y > window.innerHeight + 40) { lb.el.style.display = 'none'; }
        else {
          lb.el.style.display = '';
          lb.el.style.transform = 'translate(' + prj.x + 'px,' + prj.y + 'px) translate(-50%,-100%)';
          lb.bar.style.width = Math.max(0, en.hp / en.maxHp * 100) + '%';
        }
      }
    }
    Object.keys(eLabels).forEach(function (id) {
      if (!seen[id]) { var lb2 = eLabels[id]; if (lb2.el.parentNode) lb2.el.parentNode.removeChild(lb2.el); delete eLabels[id]; }
    });

    drawRadar(s, dt);
  }

  function handleBattleEvent(ev) {
    if (ev.type === 'toast') { toast(ev.data.title, ev.data.sub); }
    else if (ev.type === 'skill') {
      var cls = SL.CLASSES.filter(function (c) { return c.key === ev.data.cls; })[0];
      var sk = (SL.Battle.SKILLS[ev.data.cls] || SL.Battle.SKILLS.assault)[ev.data.idx];
      showCutin(sk.en, 'SKILL ' + (ev.data.idx + 1) + ' · ' + sk.name, cls ? cls.color : '#4fd8ff');
      SL.Audio.play('cutin');
    } else if (ev.type === 'popup') {
      var d = document.createElement('div');
      d.className = 'pop' + (ev.data.big ? ' big' : '') + (ev.data.color === '#ff5a5a' ? ' hurt' : '');
      d.style.color = ev.data.color || '#fff';
      d.textContent = ev.data.text;
      $('popups').appendChild(d);
      popups.push({ el: d, pos: ev.data.pos.clone(), t: 0, life: 0.85, big: !!ev.data.big });
    } else if (ev.type === 'playerHit') {
      $('hudDmgFlash').style.opacity = '0.85';
      setTimeout(function () { $('hudDmgFlash').style.opacity = '0'; }, 90);
    } else if (ev.type === 'viewChange') {
      $('viewLabel').textContent = ev.data.label;
    } else if (ev.type === 'structureDestroyed') {
      /* small toast-less feedback */
      SL.Audio.play('hit');
    } else if (ev.type === 'flyStart') {
      $('flyBanner').classList.remove('hide');
    }
  }

  /* 레이더 */
  function drawRadar(s, dt) {
    var ctx = radarCtx, W = 150, H = 150, cx = 75, cy = 75, R = 70;
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, 6.3); ctx.clip();
    ctx.fillStyle = 'rgba(4,14,28,.55)'; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(79,216,255,.22)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(cx, cy, R * 0.5, 0, 6.3); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, R * 0.25, 0, 6.3); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx - R, cy); ctx.lineTo(cx + R, cy); ctx.moveTo(cx, cy - R); ctx.lineTo(cx, cy + R); ctx.stroke();
    var yaw = SL.Battle.camYaw || 0;
    var fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
    var range = 58;
    var px = s.pos ? s.pos.x : 0, pz = s.pos ? s.pos.z : 0;
    function blip(wx, wz) {
      var dx = wx - px, dz = wz - pz;
      var sx = dx * rx + dz * rz;
      var sy = -(dx * fx + dz * fz);
      var mx = sx / range * R, my = sy / range * R;
      var d = Math.sqrt(mx * mx + my * my);
      if (d > R - 3) { mx = mx / d * (R - 3); my = my / d * (R - 3); }
      return { x: cx + mx, y: cy + my };
    }
    /* 구조물 (회색 점) */
    if (SL.Battle.world) {
      ctx.fillStyle = 'rgba(140,170,210,.35)';
      var sts = SL.Battle.world.structures;
      for (var i = 0; i < sts.length; i++) {
        if (!sts[i].alive) continue;
        var bp = blip(sts[i].pos.x, sts[i].pos.z);
        ctx.fillRect(bp.x - 1, bp.y - 1, 2, 2);
      }
    }
    /* 미션 목표 */
    if (s.targets) { ctx.fillStyle = '#ffd24a'; s.targets.forEach(function (t) { var bp2 = blip(t.x, t.z); ctx.beginPath(); ctx.arc(bp2.x, bp2.y, 3.2, 0, 6.3); ctx.fill(); }); }
    if (s.mission && s.mission.shipX != null) { var sp = blip(s.mission.shipX, s.mission.shipZ); ctx.fillStyle = '#4fd8ff'; ctx.beginPath(); ctx.arc(sp.x, sp.y, 4, 0, 6.3); ctx.fill(); }
    if (s.mission && s.mission.type === 'survive') { var bp3 = blip(0, -36); ctx.fillStyle = '#4fd8ff'; ctx.fillRect(bp3.x - 3, bp3.y - 3, 6, 6); }
    /* 적 */
    if (s.enemies) {
      s.enemies.forEach(function (en) {
        var bp = blip(en.x, en.z);
        ctx.fillStyle = en.boss ? '#ffd24a' : '#ff4050';
        ctx.beginPath(); ctx.arc(bp.x, bp.y, en.boss ? 5.5 : (en.elite ? 4 : 3), 0, 6.3); ctx.fill();
        if (en.boss) { ctx.strokeStyle = 'rgba(255,210,74,.6)'; ctx.beginPath(); ctx.arc(bp.x, bp.y, 8, 0, 6.3); ctx.stroke(); }
      });
    }
    /* 플레이어 (중앙 화살표) */
    ctx.fillStyle = '#7fe8ff';
    ctx.beginPath(); ctx.moveTo(cx, cy - 7); ctx.lineTo(cx + 5, cy + 5); ctx.lineTo(cx, cy + 2); ctx.lineTo(cx - 5, cy + 5); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(79,216,255,.55)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, 6.3); ctx.stroke();
  }

  /* ==================== 프레임 루프 ==================== */
  var lastTs = performance.now();
  var tSec = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    var dt = Math.min(0.05, Math.max(0.0001, (now - lastTs) / 1000));
    lastTs = now; tSec += dt;
    var w = window.innerWidth, h = window.innerHeight;

    if (screen === 'battle') {
      SL.Battle.update(dt, dt, tSec);
      updateHUD(dt);
      renderer.render(SL.Battle.scene, SL.Battle.camera);
    } else if (screen === 'gacha') {
      SL.Gacha.update(dt, tSec);
      updateGachaDom(dt);
      renderer.render(SL.Gacha.scene, SL.Gacha.camera);
    } else {
      updateHangar(dt, tSec);
      renderer.render(hangarScene, hangarCam);
    }
  }

  function updateHangar(dt, t) {
    camAnimT += dt;
    var mode = screen === 'missions' ? 'missions' : 'hangar';
    if (preview) {
      var sway = Math.sin(t * 0.28) * 0.22;
      preview.rotation.y = -0.55 + hangarOrbit.yaw + sway;
      SL.animateMech(preview, dt, { speed: 0, time: t });
      /* 고급 포즈: 한손 무장 + 빔 사벨 점등 */
      var P = preview.userData.parts;
      P.armR.rotation.x = -0.62 + Math.sin(t * 1.1) * 0.04;
      P.armR.rotation.z = -0.12;
      P.elbowR.rotation.x = -0.85;
      P.armL.rotation.x = 0.15 + Math.sin(t * 0.9) * 0.04;
      P.armL.rotation.z = 0.1;
      P.elbowL.rotation.x = -0.5;
      P.head.rotation.y = Math.sin(t * 0.45) * 0.16;
      if (P.blade) P.blade.visible = false;
      for (var f = 0; f < P.flames.length; f++) P.flames[f].visible = false;
      if (P.exhaust) P.exhaust.visible = false;
    }
    var dist = 8.2;
    var yaw = hangarOrbit.yaw * 0.5;
    var camY = 2.3 + hangarOrbit.pitch * 6;
    if (mode === 'missions') {
      hangarCam.position.set(0.5 + Math.sin(yaw) * 0.6, camY, dist + 0.2);
      hangarCam.lookAt(-2.55, 2.15, 0);
    } else {
      hangarCam.position.set(Math.sin(yaw) * dist, camY, Math.cos(yaw) * dist);
      hangarCam.lookAt(0, 2.1, 0);
    }
    hangar.holo.rotation.z = t * 0.2; hangar.holo2.rotation.z = -t * 0.15;
    if (preview) preview.position.y = 0.54 + Math.sin(t * 1.4) * 0.02;
  }

  function updateGachaDom(dt) {
    if (gcFlash > 0) {
      gcFlash = Math.max(0, gcFlash - dt * 4.2);
      $('gcFlash').style.opacity = String(Math.min(1, gcFlash));
    } else if ($('gcFlash').style.opacity !== '0') $('gcFlash').style.opacity = '0';
    if (gcRarityTextT > 0) {
      gcRarityTextT -= dt;
      if (gcRarityTextT <= 0) $('gcRarityText').classList.remove('show');
    }
  }

  /* ==================== 초기화 & 디버그 ==================== */
  function init() {
    applyQuality();
    SL.Battle.init(renderer);
    SL.Gacha.init();
    setupGachaEvents();
    SL.Audio.setVolumes({ master: SL.State.settings.master / 100, sfx: SL.State.settings.sfx / 100, bgm: SL.State.settings.bgm / 100 });
    /* 레이트 칩 */
    $('rateRow').innerHTML = ['R', 'SR', 'SSR', 'UR'].map(function (k) {
      var R = SL.RARITY[k];
      return '<div class="rate-chip ' + k + '"><b>' + Math.round(R.rate * 100) + '%</b><small>' + R.label + '</small></div>';
    }).join('');
    selectUnit(SL.State.selected, true);
    showScreen('hangar');
    refreshHangar();
    resize();
    requestAnimationFrame(frame);
    setTimeout(function () {
      $('boot').classList.add('out');
      setTimeout(function () { $('boot').classList.add('hide'); }, 560);
      SL.Audio.startMusic('hangar');
    }, 250);

    SL.debug = {
      ready: true,
      state: function () { return SL.State; },
      snapshot: function () {
        return {
          screen: screen,
          credits: SL.State.credits,
          owned: Object.keys(SL.State.owned),
          cleared: SL.State.cleared.slice(),
          selected: SL.State.selected,
          unitCount: SL.units.length,
          battle: SL.Battle.active ? SL.Battle.snapshot() : null,
          gacha: { phase: SL.Gacha.phase, sub: SL.Gacha.sub, rarity: SL.Gacha.rarity, results: gachaState ? gachaState.results.map(function (r) { return r.rarity + ':' + r.unit.id + ':' + (r.isNew ? 'NEW' : (r.refund ? 'REFUND' : '+' + r.newLvl)); }) : null, mode: gachaState ? gachaState.mode : null }
        };
      },
      hangar: openHangar,
      missions: openMissions,
      gacha: openGacha,
      startMission: function (id) { startBattle(id); },
      stopBattle: function () { SL.Battle.stop(); },
      pull: function (n, forced) { return doPull(n, forced); },
      skipGacha: function () { SL.Gacha.skip(); },
      fastGacha: function (maxSec) {
        var adv = Math.min(maxSec || 15, 16);
        for (var i = 0; i < adv / 0.05 && SL.Gacha.phase === 'cine'; i++) { tSec += 0.05; SL.Gacha.update(0.05, tSec); updateGachaDom(0.05); }
        updateGachaDom(0.016);
        return SL.Gacha.phase + '/' + SL.Gacha.sub;
      },
      showGachaGrid: showGachaResultGrid,
      gachaDetail: showGachaDetail,
      closeGacha: function () { $('gachaCine').classList.add('hide'); $('gachaResult').classList.add('hide'); openGacha(); },
      selectUnit: function (id) { selectUnit(id, true); },
      selectMission: function (id) { selectedMission = id; renderMissions(); },
      giveCredits: function (n) { SL.State.credits += n; save(); refreshHangar(); refreshGachaIdle(); },
      setView: function (mode) { SL.Battle.setView(mode); },
      toggleView: function () { return SL.Battle.toggleView(); },
      fly: function () { return SL.Battle.triggerFly(); },
      dash: function () { return SL.Battle.triggerDash(); },
      skill: function (i) { return SL.Battle.useSkill(i); },
      openSettings: openSettings,
      closeSettings: closeSettings,
      spawnEnemyAt: function (cls, rar, x, z, boss, final) {
        return SL.Battle.spawnEnemy({ cls: cls, rar: rar, boss: !!boss, elite: !!boss, final: !!final, bossName: boss ? '시험기' : undefined }, new THREE.Vector3(x, 0, z));
      },
      input: SL.Battle.input,
      camera: function () { return { yaw: SL.Battle.camYaw }; },
      rendererInfo: function () { return { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }; },
      advance: function (sec) { return SL.Battle.debugAdvance ? SL.Battle.debugAdvance(sec) : null; },
      killAll: function () { return SL.Battle.debugKillAll ? SL.Battle.debugKillAll() : 0; },
      smash: function (n) { return SL.Battle.debugSmash ? SL.Battle.debugSmash(n) : 0; }
    };
    window.__SL_READY__ = true;
  }

  if (document.readyState === 'complete' || document.readyState === 'interactive') setTimeout(init, 0);
  else window.addEventListener('DOMContentLoaded', init);
})();
