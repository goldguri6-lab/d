/* ONE MORE DUNGEON — state, storage, date helpers */
(function () {
  'use strict';
  window.OMD = window.OMD || {};
  var SAVE_KEY = 'one_more_dungeon_save_v1';

  function kstNow() { return new Date(Date.now() + 9 * 3600 * 1000); }
  function dateKey(d) {
    d = d || kstNow();
    return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0');
  }
  // ISO 주차 키 (KST 기준) — 예: 2026-W51
  function weekKey(d) {
    d = d || kstNow();
    var t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
    var day = t.getUTCDay() || 7;
    t.setUTCDate(t.getUTCDate() + 4 - day);
    var y = t.getUTCFullYear();
    var yStart = new Date(Date.UTC(y, 0, 1));
    var wk = Math.ceil(((t - yStart) / 86400000 + 1) / 7);
    return y + '-W' + String(wk).padStart(2, '0');
  }
  function isoWeekNumber() {
    var w = weekKey().split('-W')[1];
    return parseInt(w, 10) || 1;
  }

  function defaultState() {
    return {
      v: 1,
      createdAt: Date.now(),
      lastSeen: Date.now(),
      level: 1,
      exp: 0,
      gold: 800,
      gems: 800,
      tickets: 10,
      mats: 30,
      potions: 3,
      equipped: { weapon: null, armor: null, ring: null, pet: null, skill1: null, skill2: null },
      inventory: [],
      codex: {},
      codexClaimed: [],
      gacha: { totalPulls: 0, pity: { rare: 0, epic: 0, legend: 0, mythic: 0 }, history: [] },
      skills: {},
      dungeons: {},
      endlessBest: 0,
      streak: 0,
      bestStreak: 0,
      daily: { date: '', counts: { clear: 0, pull: 0, enhance: 0, boss: 0 }, claimed: {} },
      weekly: { week: '', rewardClaimed: false, clears: 0, bestFloor: 0 },
      event: { points: 0, claimed: [], firstClearAt: null, runs: 0 },
      shop: { date: '', bought: {}, supplyClaimed: false },
      tutorialDone: false,
      settings: { sfx: true, music: true, lang: 'en' },
      stats: { kills: 0, bosses: 0, totalGold: 0, totalPulls: 0, totalClears: 0, totalEnhance: 0, totalSynthesize: 0 },
      uidSeq: 1
    };
  }

  function deepMergeDefaults(target, def) {
    Object.keys(def).forEach(function (k) {
      if (target[k] === undefined || target[k] === null) {
        target[k] = JSON.parse(JSON.stringify(def[k]));
      } else if (typeof def[k] === 'object' && !Array.isArray(def[k]) && typeof target[k] === 'object' && !Array.isArray(target[k])) {
        deepMergeDefaults(target[k], def[k]);
      }
    });
    return target;
  }

  function loadState() {
    var def = defaultState();
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return def;
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return def;
      return deepMergeDefaults(parsed, def);
    } catch (e) {
      return def;
    }
  }

  var saveTimer = null;
  function saveState(state, immediate) {
    state.lastSeen = Date.now();
    var doWrite = function () {
      try {
        localStorage.setItem(SAVE_KEY, JSON.stringify(state));
        if (OMD.onSaved) OMD.onSaved();
      } catch (e) { /* storage full or unavailable */ }
    };
    if (immediate) { doWrite(); return; }
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(function () { saveTimer = null; doWrite(); }, 120);
  }
  function flushSave(state) {
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (e) {}
  }
  function resetState() {
    try { localStorage.removeItem(SAVE_KEY); } catch (e) {}
    return defaultState();
  }

  /* 일일/주간 리셋 체크 */
  function checkResets(state) {
    var today = dateKey();
    var changed = false;
    if (state.daily.date !== today) {
      state.daily.date = today;
      state.daily.counts = { clear: 0, pull: 0, enhance: 0, boss: 0 };
      state.daily.claimed = {};
      state.shop.date = today;
      state.shop.bought = {};
      state.shop.supplyClaimed = false;
      changed = true;
    }
    var wk = weekKey();
    if (state.weekly.week !== wk) {
      state.weekly.week = wk;
      state.weekly.rewardClaimed = false;
      state.weekly.clears = 0;
      state.weekly.bestFloor = 0;
      changed = true;
    }
    return changed;
  }

  function expNeeded(level) {
    return Math.floor(40 * Math.pow(level, 1.3));
  }

  function uid(state) {
    var n = state.uidSeq || 1;
    state.uidSeq = n + 1;
    return 'u' + n;
  }

  /* 보상 지급 공통 처리 (골드/보석/티켓/강화석/펫/상자) */
  function addCurrency(state, r) {
    var got = { gold: 0, gems: 0, tickets: 0, mats: 0 };
    if (r.gold) { state.gold += r.gold; got.gold += r.gold; }
    if (r.gems) { state.gems += r.gems; got.gems += r.gems; }
    if (r.tickets) { state.tickets += r.tickets; got.tickets += r.tickets; }
    if (r.mats) { state.mats += r.mats; got.mats += r.mats; }
    return got;
  }

  OMD.save = {
    SAVE_KEY: SAVE_KEY,
    kstNow: kstNow,
    dateKey: dateKey,
    weekKey: weekKey,
    isoWeekNumber: isoWeekNumber,
    defaultState: defaultState,
    loadState: loadState,
    saveState: saveState,
    flushSave: flushSave,
    resetState: resetState,
    checkResets: checkResets,
    expNeeded: expNeeded,
    uid: uid,
    addCurrency: addCurrency
  };
})();
