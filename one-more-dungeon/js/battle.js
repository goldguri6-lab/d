/* ONE MORE DUNGEON — dungeon run generation, real-time battle loop, rewards */
(function () {
  'use strict';
  window.OMD = window.OMD || {};
  var D = OMD.DATA;
  var run = null;
  var canvas = null, ctx = null;
  var hudTick = 0;
  var panelBound = false;

  /* ============ 타이밍 공격 시스템 (순수 로직 — 단위 테스트 공유) ============ */
  var TIMING = {
    gaugeDur: 1.15,        // 포인터가 게이지를 가로지르는 실시간(초)
    startDelay: 0.36,      // 공격 후 다음 게이지까지 대기(초)
    perfectHalf: 0.055,    // 중앙 기준 PERFECT 판정 반폭 (게이지 비율)
    goodHalf: 0.17,        // 중앙 기준 GOOD 판정 반폭
    perfectMult: 1.9,      // PERFECT 기본 배율
    goodMult: 1.08,        // GOOD 배율
    missMult: 0.3,         // MISS 빗나간 최소 피해 배율
    comboStep: 0.05,       // PERFECT 연속 콤보 1당 +5% 추가 배율
    comboCap: 20,          // 콤보 보너스 상한(+100% → 최대 2.9x)
    perfectCritBonus: 25,  // PERFECT 시 추가 치명타 확률(%p)
    hitstopPerfect: 0.085  // PERFECT 히트스톱(초)
  };
  var KILL_HEAL_PCT = { normal: 0.05, elite: 0.10, midboss: 0.30, boss: 0.30 };

  /* ============ 체력 포션 (순수 로직 — 단위 테스트 공유) ============ */
  var POTION = {
    healPct: 0.40,          // 사용 시 최대 체력의 40% 회복
    dungeonMin: 3,          // 던전 입장 시 보장되는 최소 보유량(부족하면 보급)
    max: 99,                // 최대 보유 수
    eliteDropChance: 0.35,  // 정예 몬스터 처치 시 드랍 확률
    eventDropChance: 0.40   // 이벤트 방에서 발견될 확률
  };
  /* hp/maxHp/count → { ok, reason, hp, healed, count } (상한 적용 · 0개/풀피 시 소모하지 않음) */
  function applyPotion(hp, maxHp, count) {
    var c = Math.max(0, Math.floor(count || 0));
    var cur = Math.max(0, Math.min(maxHp, hp));
    if (c <= 0) return { ok: false, reason: 'no_potions', hp: cur, healed: 0, count: c };
    if (cur >= maxHp) return { ok: false, reason: 'full', hp: cur, healed: 0, count: c };
    var want = Math.round(maxHp * POTION.healPct);
    var after = Math.min(maxHp, cur + want);
    var healed = Math.round(after - cur);
    return { ok: true, reason: '', hp: after, healed: healed, count: c - 1 };
  }

  /* ============ 적 공격 패링 (실시간 판정 — 단위 테스트 공유) ============ */
  var PARRY = {
    gaugeDur: 1.05,        // 패링 게이지가 0→1을 가로지르는 실시간(초) — 배속과 무관하게 조작 가능
    perfectHalf: 0.07,     // 중앙 기준 PARRY! 판정 반폭 (게이지 비율 ±7%)
    guardHalf: 0.22,       // 중앙 기준 GUARD 판정 반폭 (±22%)
    guardReduce: 0.5,      // GUARD 피해 경감 50%
    counterMult: 0.85,     // PARRY! 반격 피해 = 플레이어 공격력 × 0.85
    hitstop: 0.09,         // PARRY! 히트스톱(초)
    comboGain: 1,          // PARRY! 시 콤보 +1
    transitionGap: 0.4,    // 적 공격 종료 → 내 차례 공격 게이지 오픈까지 실시간 대기(초) — 배속과 무관
    earlyLock: 0.35        // 너무 이른 탭(판정 구간 전)은 기회를 소모하지 않고 이 실시간(초) 뒤 재입력 가능
  };
  function judgeParry(pos) {
    if (typeof pos !== 'number' || pos < 0 || pos > 1) return 'MISS';
    var d = Math.abs(pos - 0.5);
    var eps = 1e-9;
    if (d <= PARRY.perfectHalf + eps) return 'PARRY';
    if (d <= PARRY.guardHalf + eps) return 'GUARD';
    return 'MISS';
  }
  /* 들어오는 피해에 패링 판정 적용: PARRY → 0, GUARD → 50% 경감, MISS → 전체 피해 */
  function applyParryToIncoming(baseDmg, grade) {
    var d = Math.max(0, Math.round(baseDmg || 0));
    if (grade === 'PARRY') return { dmg: 0, grade: 'PARRY' };
    if (grade === 'GUARD') return { dmg: d <= 0 ? 0 : Math.max(1, Math.round(d * (1 - PARRY.guardReduce))), grade: 'GUARD' };
    return { dmg: d, grade: 'MISS' };
  }
  /* PARRY! 반격 피해: 플레이어 공격력 × 0.85 (방어력 차감, 최소 1) */
  function calcParryCounter(atk, targetDef) {
    var raw = atk * PARRY.counterMult;
    return Math.max(1, Math.round(Math.max(raw * 0.25, raw - (targetDef || 0) * 0.6)));
  }

  /* ============ 무한 모드 (Endless Mode) — 순수 로직 (단위 테스트 공유) ============ */
  var ENDLESS_RULES = {
    floorsPerStage: 2,      // 단계당 2개 층: 웨이브 → 보스
    eliteEvery: 3,          // 3단계마다 정예 웨이브
    eliteExtraFrom: 6       // 6단계부터 정예 웨이브에 일반 몬스터 1마리 추가
  };
  function endlessStageFloors(stage) {
    var s = Math.max(1, Math.floor(stage || 1));
    return [
      { floor: s * 2 - 1, type: (s % ENDLESS_RULES.eliteEvery === 0) ? 'elite' : 'normal', stage: s, wave: true },
      { floor: s * 2, type: 'boss', stage: s, wave: false }
    ];
  }
  /* 현재 런의 타이밍 게이지 길이(실시간 초) — 무한 모드는 단계별 단축값, 그 외에는 기본값 */
  function atkGaugeDur() { return (run && run.isEndless) ? run.endless.timing.atkDur : TIMING.gaugeDur; }
  function parryGaugeDur() { return (run && run.isEndless) ? run.endless.timing.parryDur : PARRY.gaugeDur; }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  function judgeTiming(pos) {
    if (typeof pos !== 'number' || pos < 0 || pos > 1) return 'MISS';
    var d = Math.abs(pos - 0.5);
    var eps = 1e-9;
    if (d <= TIMING.perfectHalf + eps) return 'PERFECT';
    if (d <= TIMING.goodHalf + eps) return 'GOOD';
    return 'MISS';
  }
  function nextCombo(combo, grade) {
    return grade === 'PERFECT' ? (combo || 0) + 1 : 0;
  }
  function timingMultiplier(grade, comboAfter) {
    if (grade === 'PERFECT') {
      var bonus = Math.min(TIMING.comboCap, Math.max(0, (comboAfter || 1) - 1)) * TIMING.comboStep;
      return TIMING.perfectMult + bonus;
    }
    if (grade === 'GOOD') return TIMING.goodMult;
    return TIMING.missMult;
  }
  /* 몬스터 처치 회복: 일반 5% · 정예 10% · 중간보스/보스 30%, 최대 체력 초과 불가 */
  function applyKillHeal(hp, maxHp, kind) {
    var pct = KILL_HEAL_PCT[kind] !== undefined ? KILL_HEAL_PCT[kind] : 0;
    var want = Math.round(maxHp * pct);
    var before = Math.max(0, Math.min(maxHp, hp));
    var after = Math.min(maxHp, before + want);
    var healed = Math.round(after - before);
    return { hp: after, healed: healed, pct: pct, want: want };
  }
  function calcTimingDamage(atk, targetDef, grade, comboAfter, opt) {
    opt = opt || {};
    var crit = !!opt.crit;
    var critDmg = opt.critDmg || 150;
    var bossPct = opt.bossDmgPct || 0;
    var mult = timingMultiplier(grade, comboAfter);
    var dmg = atk * mult * (crit ? critDmg / 100 : 1);
    if (opt.isBoss) dmg *= (1 + bossPct / 100);
    dmg = Math.max(1, Math.round(Math.max(dmg * 0.25, dmg - (targetDef || 0) * 0.6)));
    return dmg;
  }

  /* ============ 던전 정의 조회 ============ */
  function isEventActive() {
    var ev = D.EVENT;
    var now = Date.now();
    return now >= new Date(ev.start).getTime() && now < new Date(ev.end).getTime();
  }
  function getDungeonDef(id) {
    if (id === 'endless') {
      var e2 = JSON.parse(JSON.stringify(D.ENDLESS));
      e2.isEndless = true;
      e2.theme = D.endlessThemeForStage(1);
      return e2;
    }
    if (id === 'weekly') {
      var wk = OMD.save.isoWeekNumber();
      var d = JSON.parse(JSON.stringify(D.WEEKLY));
      d.bossId = d.bosses[wk % d.bosses.length];
      d.midBossId = d.midBossPool[wk % d.midBossPool.length];
      d.petId = null;
      d.isWeekly = true;
      return d;
    }
    if (id === 'event') {
      var e = JSON.parse(JSON.stringify(D.EVENT.dungeon));
      e.isEvent = true;
      return e;
    }
    for (var i = 0; i < D.DUNGEONS.length; i++) if (D.DUNGEONS[i].id === id) return D.DUNGEONS[i];
    return null;
  }
  function dungeonUnlocked(state, def) {
    if (!def) return false;
    if (def.isEvent && !isEventActive()) return false;
    return state.level >= def.lv;
  }
  function allDungeonChips(state) {
    var list = D.DUNGEONS.map(function (d) { return { id: d.id, name: d.name, lv: d.lv, theme: d.theme, accent: d.accent, tag: d.tag }; });
    list.push({ id: 'weekly', name: '주간 던전', lv: D.WEEKLY.lv, theme: D.WEEKLY.theme, accent: D.WEEKLY.accent, tag: '주간' });
    list.push({ id: 'event', name: D.EVENT.short, lv: D.EVENT.dungeon.lv, theme: D.EVENT.dungeon.theme, accent: D.EVENT.dungeon.accent, tag: '이벤트' });
    return list;
  }

  /* ============ 층 구성 ============ */
  function genFloors(def, rng) {
    rng = rng || Math.random;
    var N = def.floors;
    var mid = Math.ceil(N / 2);
    var floors = [];
    function special() {
      var r = rng();
      if (r < 0.36) return 'elite';
      if (r < 0.70) return 'treasure';
      return 'event';
    }
    function randomType() {
      var r = rng();
      if (r < 0.5) return 'normal';
      if (r < 0.66) return 'elite';
      if (r < 0.84) return 'treasure';
      return 'event';
    }
    for (var f = 1; f <= N; f++) {
      var type;
      if (f === N) type = 'boss';
      else if (f === 1) type = 'normal';
      else if (f === mid) type = 'midboss';
      else if (f === 2 || f === N - 1) type = special();
      else type = randomType();
      floors.push({ floor: f, type: type });
    }
    return floors;
  }

  /* ============ 런 생성 ============ */
  function makeEnemy(def, floor, monsterId, kind) {
    var M = D.MONSTERS[monsterId];
    var hpScale = Math.pow(1.14, floor - 1);
    var atkScale = Math.pow(1.09, floor - 1);
    var kindHp = { normal: 1, elite: 2.0, midboss: 3.4, boss: 6.2 }[kind] || 1;
    var kindAtk = { normal: 1, elite: 1.22, midboss: 1.32, boss: 1.42 }[kind] || 1;
    var hp = Math.max(1, Math.round(def.base.hp * hpScale * (M.hpM || 1) * kindHp * 2.2));
    var atk = Math.max(1, Math.round(def.base.atk * atkScale * (M.atkM || 1) * kindAtk * 1.25));
    var dfn = Math.round(def.base.def * Math.pow(1.1, floor - 1) * (kind === 'boss' ? 1.25 : kind === 'elite' ? 1.15 : 1));
    var interval = (M.spd || 1.6) * (kind === 'boss' ? 0.95 : 1);
    return {
      monsterId: monsterId, name: M.name, kind: kind, arch: M.arch,
      hp: hp, maxHp: hp, atk: atk, def: dfn, interval: interval,
      atkTimer: 0.7 + Math.random() * 0.7, stun: 0, alive: true,
      hitFlash: 0, dyingT: 0, atkAnim: 0, enraged: false,
      motion: null, recoilT: 0, recoilDur: 0.3, recoilDist: 0, recoilRot: 0, deathHold: 0
    };
  }

  /* 무한 모드 단계별 몬스터/보스 생성 — 단계가 오를수록 HP·공격력·방어력·공격 빈도가 상승 */
  function makeEndlessEnemy(stage, monsterId, kind) {
    var M = D.MONSTERS[monsterId];
    var sc = D.endlessScale(stage);
    var kindHp = { normal: 1, elite: 2.0, boss: 6.0 }[kind] || 1;
    var kindAtk = { normal: 1, elite: 1.2, boss: 1.4 }[kind] || 1;
    var hp = Math.max(1, Math.round(46 * 2.2 * (M.hpM || 1) * kindHp * sc.hp));
    var atk = Math.max(1, Math.round(7 * 1.25 * (M.atkM || 1) * kindAtk * sc.atk));
    var dfn = Math.round(3 * (kind === 'boss' ? 1.25 : kind === 'elite' ? 1.15 : 1) * sc.def);
    var interval = (M.spd || 1.6) * (kind === 'boss' ? 0.95 : 1) * sc.intervalMul;
    return {
      monsterId: monsterId, name: M.name, kind: kind, arch: M.arch,
      hp: hp, maxHp: hp, atk: atk, def: dfn, interval: interval,
      atkTimer: 0.7 + Math.random() * 0.7, stun: 0, alive: true,
      hitFlash: 0, dyingT: 0, atkAnim: 0, enraged: false, evoTier: 0,
      motion: null, recoilT: 0, recoilDur: 0.3, recoilDist: 0, recoilRot: 0, deathHold: 0
    };
  }

  function buildRun(state, def, dungeonId) {
    var stats = OMD.core.computeStats(state);
    var skills = OMD.core.unlockedSkills(state).map(function (s) {
      return { id: s.def.id, def: s.def, lvl: s.lvl, mult: s.mult, healPct: s.healPct, buffAtkPct: s.buffAtkPct, cdLeft: 0 };
    });
    run = {
      dungeonId: dungeonId, def: def,
      floors: def.isEndless ? endlessStageFloors(1) : genFloors(def),
      isEndless: !!def.isEndless,
      endless: def.isEndless ? { stage: 1, cleared: 0, timing: D.endlessTiming(1), tier: D.endlessTierForStage(1), bestAtStart: (state.endlessBest || 0), badgeKey: '' } : null,
      floor: 0,
      phase: 'intro',
      time: 0,
      battleTime: 0,
      speed: 1,
      kills: 0,
      pendingExp: 0,
      pendingClear: null,
      atkTimer: 0,
      banner: null,
      player: {
        hp: stats.maxHp, maxHp: stats.maxHp, atk: stats.atk, def: stats.def,
        crit: stats.crit, critDmg: stats.critDmg, skillDmgPct: stats.skillDmgPct,
        bossDmgPct: stats.bossDmgPct, lifestealPct: stats.lifestealPct,
        goldPct: stats.goldPct, cdPct: stats.cdPct,
        buffAtkPct: 0, buffUntil: 0, atkRunPct: 0
      },
      skills: skills,
      enemies: [],
      treasure: null,
      eventData: null,
      loot: { gold: 0, gems: 0, mats: 0, tickets: 0, points: 0, itemIds: [], petIds: [], specials: [], firstClear: null },
      playerAnim: { mode: 'idle', t: 0, dur: 0.3 },
      heroMotion: null,
      pendingFx: [],
      fx: new OMD.FXSystem(),
      view: { w: 390, h: 320 },
      result: null,
      dmgDealt: 0,
      /* --- 체력 포션 · 패링 상태 --- */
      potions: Math.max(0, Math.floor(state.potions || 0)),
      potionCd: 0,
      parry: freshParry(),
      turnGap: 0,
      parryStats: { total: 0, parry: 0, guard: 0, miss: 0 },
      /* --- 타이밍 전투 상태 --- */
      combo: 0,
      maxCombo: 0,
      comboPop: 0,
      lastGrade: null,
      gradeFlash: 0,
      hitstop: 0,
      healFlash: 0,
      totalHealed: 0,
      timingStats: { attacks: 0, perfect: 0, good: 0, miss: 0 },
      gauge: { active: false, pos: 0, cd: 0.5, result: null, resultT: 0, tickStage: 0, dur: TIMING.gaugeDur }
    };
    if (def.isEndless) {
      run.def.theme = D.endlessThemeForStage(1);
      run.gauge.dur = run.endless.timing.atkDur;
    }
  }

  /* ============ 시작 / 종료 ============ */
  function start(dungeonId) {
    var state = OMD.game.state;
    var def = getDungeonDef(dungeonId);
    if (!def) return { ok: false, reason: '던전을 찾을 수 없습니다.' };
    if (def.isEvent && !isEventActive()) return { ok: false, reason: '이벤트 기간이 아닙니다.' };
    if (state.level < def.lv) return { ok: false, reason: '레벨 ' + def.lv + ' 이상 필요합니다.' };
    buildRun(state, def, dungeonId);
    // 던전 입장 시 체력 포션 최소 보유량(기본 3개) 보장 — 부족하면 보급
    var have = Math.max(0, Math.floor(state.potions || 0));
    var minP = Math.min(POTION.max, Math.max(have, POTION.dungeonMin));
    state.potions = minP;
    run.potions = minP;
    OMD.audio.unlock();
    OMD.audio.setMusicMode('battle');
    OMD.ui.showBattle();
    bindCanvas();
    startFloor(1);
    return { ok: true };
  }

  function exitToMenu() {
    run = null;
    OMD.ui.hideBattle();
    OMD.audio.setMusicMode('menu');
    OMD.ui.refreshAll();
  }
  function restart() {
    if (!run) return;
    var id = run.dungeonId;
    start(id);
  }

  /* ============ 캔버스 ============ */
  function bindCanvas() {
    canvas = document.getElementById('battleCanvas');
    if (!canvas) return;
    ctx = canvas.getContext('2d');
    resize();
  }
  function resize() {
    if (!canvas) canvas = document.getElementById('battleCanvas');
    if (!canvas) return;
    var wrap = canvas.parentElement;
    var w = wrap ? wrap.clientWidth : 390;
    var h = wrap ? wrap.clientHeight : 320;
    if (w < 10) w = 390;
    if (h < 10) h = 320;
    // 모바일 캔버스 해상도 상한 — DPR 3(최신 안드로이드)은 픽셀 4배로 소프트웨어 래스터가 막힌다 → 1.5 상한
    var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    if (!ctx) ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (run) run.view = { w: w, h: h };
  }

  /* ============ 레이아웃 ============ */
  function computeLayout() {
    var w = (run && run.view && run.view.w) || 390;
    var h = (run && run.view && run.view.h) || 320;
    var groundY = h * 0.86;
    var playerH = Math.min(h * 0.46, 158);
    var n = run ? run.enemies.length : 0;
    var sizeBase = h * (n >= 3 ? 0.26 : 0.35);
    var slots = [];
    for (var i = 0; i < n; i++) {
      var x;
      if (n === 1) x = w * ((run && run.isEndless) ? 0.66 : 0.72);
      else if (n === 2) x = w * (0.6 + i * 0.22);
      else x = w * (0.54 + i * 0.17);
      slots.push({ x: x, groundY: groundY + (i % 2) * 4, size: sizeBase });
    }
    return { w: w, h: h, groundY: groundY, playerX: w * 0.24, playerH: playerH, slots: slots };
  }
  function slotOf(e) {
    if (!run) return { x: 300, groundY: 260, size: 100 };
    var i = run.enemies.indexOf(e);
    var L = computeLayout();
    return L.slots[i] || { x: L.w * 0.72, groundY: L.groundY, size: L.h * 0.35 };
  }
  function enemyScreenPos(e) {
    var s = slotOf(e);
    return { x: s.x, y: s.groundY - s.size * 0.72, size: s.size };
  }

  /* ============ 층 시작 ============ */
  function pickNormal(avoid) {
    var pool = run.def.normals;
    var pick = pool[Math.floor(Math.random() * pool.length)];
    if (avoid && pick === avoid && pool.length > 1) {
      pick = pool[(pool.indexOf(pick) + 1) % pool.length];
    }
    return pick;
  }

  function startFloor(n) {
    run.floor = n;
    var f = run.floors[n - 1];
    run.enemies = [];
    run.treasure = null;
    run.eventData = null;
    run.banner = null;
    hidePanel();
    if (f.type === 'treasure') { run.phase = 'treasure'; setupTreasure(); return; }
    if (f.type === 'event') { run.phase = 'event'; setupEvent(); return; }

    run.phase = 'battle';
    run.atkTimer = 0.5;
    run.battleTime = 0;
    run.pendingClear = null;
    if (run.isEndless) {
      var stg = Math.ceil(n / 2);
      run.endless.stage = stg;
      run.endless.timing = D.endlessTiming(stg);
      run.endless.tier = D.endlessTierForStage(stg);
      run.def.theme = D.endlessThemeForStage(stg);
    }
    run.gauge = { active: false, pos: 0, cd: 0.55, result: null, resultT: 0, tickStage: 0, dur: atkGaugeDur() };
    run.parry = freshParry();
    run.turnGap = 0;
    run.potionCd = 0;
    var def = run.def;
    if (run.isEndless) {
      var eStage = run.endless.stage;
      var eList = [];
      if (f.type === 'boss') eList.push({ id: 'endlessLord', kind: 'boss' });
      else if (f.type === 'elite') {
        eList.push({ id: def.eliteId, kind: 'elite' });
        eList.push({ id: pickNormal(null), kind: 'normal' });
        if (eStage >= ENDLESS_RULES.eliteExtraFrom) eList.push({ id: pickNormal(null), kind: 'normal' });
      } else {
        var eCnt = eStage >= 4 ? 3 : 2;
        var ePrev = null;
        for (var ei0 = 0; ei0 < eCnt; ei0++) { var eid = pickNormal(ePrev); ePrev = eid; eList.push({ id: eid, kind: 'normal' }); }
      }
      run.enemies = eList.map(function (x) {
        var en = makeEndlessEnemy(eStage, x.id, x.kind);
        if (x.kind === 'boss' && run.endless.tier) {
          var tr = run.endless.tier;
          en.evoTier = tr.tier; en.tierTitle = tr.title; en.tierName = tr.name;
          en.name = tr.title + ' ' + tr.name;
        }
        return en;
      });
    } else {
      var list = [];
      if (f.type === 'boss') list.push({ id: def.bossId, kind: 'boss' });
      else if (f.type === 'midboss') list.push({ id: def.midBossId, kind: 'midboss' });
      else if (f.type === 'elite') { list.push({ id: def.eliteId, kind: 'elite' }); list.push({ id: pickNormal(null), kind: 'normal' }); }
      else {
        var cnt = n <= 2 ? 2 : 3;
        var prev = null;
        for (var i = 0; i < cnt; i++) { var id = pickNormal(prev); prev = id; list.push({ id: id, kind: 'normal' }); }
      }
      run.enemies = list.map(function (x) { return makeEnemy(def, n, x.id, x.kind); });
    }
    if (f.type === 'boss' || f.type === 'midboss') {
      OMD.audio.sfx('bossRoar');
      run.fx.shake(10);
      var bName = run.enemies[0].name;
      if (OMD.i18n) bName = OMD.i18n.translateString(bName);
      var bColor = run.isEndless ? (run.endless.tier.c[2] || '#ffcf6b') : (f.type === 'boss' ? '#ffcf6b' : '#b46bff');
      var bPrefix = run.isEndless ? ('STAGE ' + run.endless.stage + ' BOSS · ') : (f.type === 'boss' ? 'BOSS · ' : '중간 보스 · ');
      if (OMD.i18n) bPrefix = OMD.i18n.translateString(bPrefix);
      run.banner = { text: bPrefix + bName, t: 1.7, dur: 1.7, color: bColor };
    }
    OMD.ui.onBattleFloorStart();
  }

  /* ============ 전투 ============ */
  function currentTarget() {
    if (!run) return null;
    for (var i = 0; i < run.enemies.length; i++) if (run.enemies[i].alive) return run.enemies[i];
    return null;
  }
  function playerAtkValue() {
    var p = run.player;
    return p.atk * (1 + (p.buffAtkPct || 0) / 100 + (p.atkRunPct || 0) / 100);
  }
  function setPlayerAnim(mode, dur) {
    run.playerAnim.mode = mode;
    run.playerAnim.t = dur;
    run.playerAnim.dur = dur;
  }

  /* =========================================================
     공격·피격 모션 (시각 전용)
     - 게임플레이 판정/피해/0.4초 전환/패링 입력은 기존 로직 그대로. 여기는 순수 연출 상태만 굴린다.
     - 히어로/몬스터 모션 타이머는 실시간(rawDt)으로 흘러 히트스톱 중에도 끊기지 않는다.
       (타격 순간의 멈춤은 동작 자체의 홀드 구간으로 표현)
  ========================================================= */
  var HERO_MOTION = {
    attack: { dur: 0.34, windupEnd: 0.26, lungeEnd: 0.46, holdEnd: 0.60, impactAt: 0.46 },
    whiff: { dur: 0.30, windupEnd: 0.26, lungeEnd: 0.46, holdEnd: 0.58, impactAt: 0.46 },
    skill: { dur: 0.52, windupEnd: 0.20, lungeEnd: 0.46, holdEnd: 0.60, impactAt: 0.46 },
    parry: { dur: 0.44, guardEnd: 0.20, holdEnd: 0.42, lungeEnd: 0.66, strikeHold: 0.78, impactAt: 0.66 },
    hurt: { dur: 0.30 },
    channel: { dur: 0.44 }
  };
  var MON_MOTION = { lunge: { dur: 0.36, lungeEnd: 0.30, holdEnd: 0.44, impactAt: 0.26 } };
  var WINDUP_FRAC = 0.46;   // telegraph coil finishes at 46% of the PARRY! gauge sweep
  function m01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function mSeg(p, a, b) { return m01((p - a) / Math.max(1e-6, b - a)); }
  function mEaseOut(k) { return 1 - Math.pow(1 - k, 3); }
  function mEaseOut5(k) { return 1 - Math.pow(1 - k, 5); }
  function mEaseBack(k) { var c1 = 1.70158, c3 = c1 + 1, t = k - 1; return 1 + c3 * t * t * t + c1 * t * t; }

  function startHeroMotion(kind, opt) {
    if (!run) return null;
    opt = opt || {};
    var def = HERO_MOTION[kind] || HERO_MOTION.attack;
    run.heroMotion = {
      kind: kind, t: 0, dur: def.dur,
      targetIdx: opt.targetIdx === undefined ? -1 : opt.targetIdx,
      grade: opt.grade || null,
      skillType: opt.skillType || null,
      color: opt.color || null,
      power: opt.power === undefined ? 1 : opt.power
    };
    return run.heroMotion;
  }
  /* 지연 연출: 타격 순간(런지 착지)에 맞춰 참격·충격파·데미지 숫자·사운드를 터뜨린다 */
  function delayFx(sec, fn) {
    if (!run) { try { fn(); } catch (e) {} return; }
    if (!run.pendingFx) run.pendingFx = [];
    if (!sec || sec <= 0) { try { fn(); } catch (e) {} return; }
    run.pendingFx.push({ t: sec, fn: fn });
  }
  function impactDelay(kind) {
    var def = HERO_MOTION[kind] || HERO_MOTION.attack;
    return def.dur * def.impactAt;
  }
  function enemyCount() { return run ? run.enemies.length : 0; }
  function idxOfEnemy(e) { return run ? run.enemies.indexOf(e) : -1; }
  /* 몬스터 피격/패링 넉백 리코일 설정 */
  function hitRecoil(e, dist, dur, rot) {
    if (!e) return;
    e.recoilDur = dur || 0.28;
    e.recoilT = e.recoilDur;
    e.recoilDist = dist === undefined ? Math.max(12, 18) : dist;
    e.recoilRot = rot === undefined ? 0.24 : rot;
  }
  function startEnemyMotion(e, kind) {
    if (!e) return;
    var def = MON_MOTION[kind] || MON_MOTION.lunge;
    e.motion = { kind: kind, t: 0, dur: def.dur };
  }
  function updateMotions(rawDt) {
    if (!run) return;
    // 예약 연출
    var pf = run.pendingFx;
    if (pf && pf.length) {
      for (var i = 0; i < pf.length; i++) pf[i].t -= rawDt;
      for (var j = 0; j < pf.length;) {
        if (pf[j].t <= 0) { var q = pf.splice(j, 1)[0]; try { q.fn(); } catch (e) {} }
        else j++;
      }
    }
    var hm = run.heroMotion;
    if (hm) {
      hm.t += rawDt;
      if (hm.t >= hm.dur) run.heroMotion = null;
    }
    for (var ei = 0; ei < run.enemies.length; ei++) {
      var en = run.enemies[ei];
      if (en.motion) {
        en.motion.t += rawDt;
        if (en.motion.t >= en.motion.dur) en.motion = null;
      }
      if (en.recoilT > 0) en.recoilT = Math.max(0, en.recoilT - rawDt);
      if (!en.alive && en.deathHold > 0) en.deathHold = Math.max(0, en.deathHold - rawDt);
    }
  }
  /* 히어로 자세 계산: 런지 거리(lungeDx)·캐릭터 높이(heroH) 기준 */
  function computeHeroPose(hm, heroH, lungeDx) {
    if (!hm) return null;
    var p = m01(hm.t / hm.dur);
    var pose = { dx: 0, dy: 0, rot: 0, sx: 1, sy: 1, frame: 0, mode: hm.kind, ghosts: null, glint: 0, flash: 0, ghostCol: '#8fe4ff', pivotY: heroH * 0.28 };
    var i, gi, gk, gdx, gdy;
    if (hm.kind === 'attack' || hm.kind === 'whiff') {
      var D = HERO_MOTION[hm.kind] || HERO_MOTION.attack;
      var dist = hm.kind === 'whiff' ? Math.min(34, lungeDx * 0.42) : lungeDx;
      pose.mode = 'attack';
      if (p < D.windupEnd) {
        var k = mEaseOut(p / D.windupEnd);
        pose.dx = -12 * k; pose.rot = -0.20 * k; pose.sx = 1 + 0.05 * k; pose.sy = 1 - 0.08 * k;
        pose.glint = k; pose.frame = k > 0.45 ? 1 : 0;
      } else if (p < D.lungeEnd) {
        var k2 = mEaseOut(mSeg(p, D.windupEnd, D.lungeEnd));
        pose.dx = -12 + (dist + 12) * k2;
        pose.dy = -heroH * 0.06 * Math.sin(k2 * Math.PI);
        pose.rot = -0.20 + 0.46 * k2;
        pose.sx = 1.05 + 0.15 * k2; pose.sy = 0.92 - 0.06 * k2;
        pose.frame = 2;
        if (k2 > 0.18) {
          pose.ghosts = [];
          for (i = 0; i < 2; i++) {
            gk = m01(k2 - 0.20 - i * 0.22);
            gdx = -12 + (dist + 12) * mEaseOut(gk);
            gdy = -heroH * 0.06 * Math.sin(gk * Math.PI);
            pose.ghosts.push({ dx: gdx, dy: gdy, rot: -0.20 + 0.46 * gk, sx: 1.05 + 0.15 * gk, sy: 0.92 - 0.06 * gk, alpha: (0.34 - i * 0.14) * k2 });
          }
        }
      } else if (p < D.holdEnd) {
        pose.dx = dist; pose.rot = 0.26; pose.sx = 1.14; pose.sy = 0.90; pose.frame = 3;
        pose.ghosts = [{ dx: dist - Math.min(30, dist * 0.30), dy: 0, rot: 0.22, sx: 1.12, sy: 0.92, alpha: 0.18 }];
      } else {
        var k3 = mSeg(p, D.holdEnd, 1);
        var back = mEaseOut(k3);
        pose.dx = dist * (1 - back);
        pose.dy = -heroH * 0.09 * Math.sin(k3 * Math.PI);
        pose.rot = 0.26 * (1 - back) - 0.08 * Math.sin(k3 * Math.PI);
        pose.sx = 1 + 0.14 * (1 - back); pose.sy = 1 - 0.10 * (1 - back);
        pose.frame = k3 < 0.42 ? 4 : 0;
      }
    } else if (hm.kind === 'skill') {
      var S = HERO_MOTION.skill;
      pose.mode = 'skill';
      pose.ghostCol = '#ffd447';
      if (p < S.windupEnd) {
        var ks = mEaseOut(p / S.windupEnd);
        pose.dx = -16 * ks; pose.rot = -0.30 * ks; pose.sx = 1 + 0.08 * ks; pose.sy = 1 - 0.14 * ks;
        pose.glint = 1 + ks * 0.8; pose.frame = 1;
      } else if (p < S.lungeEnd) {
        var ks2 = mEaseOut(mSeg(p, S.windupEnd, S.lungeEnd));
        pose.dx = -16 + (lungeDx + 16) * ks2;
        pose.dy = -heroH * 0.30 * Math.sin(ks2 * Math.PI);
        pose.rot = -0.30 + 0.74 * ks2;
        pose.sx = 1.08 + 0.15 * ks2; pose.sy = 0.86 - 0.02 * ks2;
        pose.frame = 2;
        pose.ghosts = [];
        for (i = 0; i < 3; i++) {
          gk = m01(ks2 - 0.16 - i * 0.17);
          pose.ghosts.push({ dx: -16 + (lungeDx + 16) * mEaseOut(gk), dy: -heroH * 0.30 * Math.sin(gk * Math.PI), rot: -0.30 + 0.74 * gk, sx: 1.08 + 0.15 * gk, sy: 0.84, alpha: (0.30 - i * 0.09) * Math.min(1, ks2 * 1.4) });
        }
      } else if (p < S.holdEnd) {
        pose.dx = lungeDx; pose.rot = 0.44; pose.sx = 1.20; pose.sy = 0.84; pose.frame = 3;
        pose.ghosts = [{ dx: lungeDx - Math.min(36, lungeDx * 0.3), dy: -heroH * 0.05, rot: 0.30, sx: 1.14, sy: 0.88, alpha: 0.16 }];
      } else {
        var ks3 = mSeg(p, S.holdEnd, 1);
        var bkS = mEaseOut(ks3);
        pose.dx = lungeDx * (1 - bkS);
        pose.dy = -heroH * 0.16 * Math.sin(ks3 * Math.PI);
        pose.rot = 0.44 * (1 - bkS);
        pose.sx = 1 + 0.20 * (1 - bkS); pose.sy = 1 - 0.16 * (1 - bkS);
        pose.frame = 4;
      }
    } else if (hm.kind === 'parry') {
      var P = HERO_MOTION.parry;
      pose.mode = 'attack';
      pose.ghostCol = '#ffd447';
      var guardDx = Math.min(30, lungeDx * 0.34);
      if (p < P.guardEnd) {
        var kp = mEaseOut(p / P.guardEnd);
        pose.dx = guardDx * kp; pose.rot = 0.10 * kp; pose.sx = 1.06; pose.sy = 0.95; pose.frame = 1;
      } else if (p < P.holdEnd) {
        pose.dx = guardDx + Math.sin(hm.t * 62) * 1.3; pose.rot = 0.10; pose.sx = 1.05; pose.sy = 0.96; pose.frame = 1;
      } else if (p < P.lungeEnd) {
        var kc = mEaseOut(mSeg(p, P.holdEnd, P.lungeEnd));
        pose.dx = guardDx + (lungeDx - guardDx) * kc;
        pose.dy = -heroH * 0.05 * Math.sin(kc * Math.PI);
        pose.rot = 0.10 + 0.24 * kc; pose.sx = 1.06 + 0.15 * kc; pose.sy = 0.95 - 0.06 * kc;
        pose.frame = 3;
        pose.ghosts = [];
        for (i = 0; i < 2; i++) {
          gk = m01(kc - 0.22 - i * 0.24);
          pose.ghosts.push({ dx: guardDx + (lungeDx - guardDx) * mEaseOut(gk), dy: -heroH * 0.05 * Math.sin(gk * Math.PI), rot: 0.10 + 0.24 * gk, sx: 1.06 + 0.15 * gk, sy: 0.95, alpha: (0.30 - i * 0.12) * kc });
        }
      } else if (p < P.strikeHold) {
        pose.dx = lungeDx; pose.rot = 0.34; pose.sx = 1.18; pose.sy = 0.90; pose.frame = 3;
      } else {
        var kr = mSeg(p, P.strikeHold, 1);
        var bk = mEaseOut(kr);
        pose.dx = lungeDx * (1 - bk);
        pose.dy = -heroH * 0.07 * Math.sin(kr * Math.PI);
        pose.rot = 0.34 * (1 - bk); pose.sx = 1 + 0.18 * (1 - bk); pose.sy = 1 - 0.10 * (1 - bk);
        pose.frame = 4;
      }
    } else if (hm.kind === 'hurt') {
      pose.mode = 'hurt';
      var kh = m01(p);
      var env = Math.pow(1 - kh, 1.6);
      var pw = hm.power === undefined ? 1 : hm.power;
      pose.dx = -pw * 26 * env * Math.min(1, kh * 8);
      pose.rot = -0.22 * pw * env;
      pose.sx = 1 - 0.06 * env; pose.sy = 1 + 0.06 * env;
      pose.flash = Math.pow(1 - kh, 2);
      pose.glint = 0;
      pose.frame = 0;
    } else if (hm.kind === 'channel') {
      pose.mode = 'skill';
      var kw = Math.sin(m01(p) * Math.PI);
      pose.sy = 1 + 0.08 * kw; pose.sx = 1 - 0.03 * kw; pose.rot = -0.05 * kw;
      pose.glint = kw * 0.8; pose.frame = 0;
    }
    return pose;
  }
  /* 몬스터 자세 계산: 리코일(피격/패링 넉백) + 돌진(가드/피격 시) + 패링 경보 와인드업 */
  function computeEnemyPose(e, i, L, wantH, heroH, time, parryState) {
    var pose = { dx: 0, dy: 0, rot: 0, sx: 1, sy: 1, shakeX: 0, charge: 0, flash: 0, ghosts: null };
    if (!e.alive && !(e.deathHold > 0)) return pose;
    var gi, gk;
    if (e.recoilT > 0 && e.recoilDur > 0) {
      var k = 1 - e.recoilT / e.recoilDur;
      var env = Math.min(1, k * 7) * Math.pow(1 - k, 1.45);
      pose.dx += (e.recoilDist || 16) * env;
      pose.rot += (e.recoilRot || 0.24) * env;
      pose.sx *= 1 + 0.10 * env; pose.sy *= 1 - 0.09 * env;
      pose.shakeX += Math.sin(k * 52) * 2.6 * (1 - k);
      pose.flash = Math.max(pose.flash, env);
    }
    if (e.motion && e.motion.kind === 'lunge') {
      var M = MON_MOTION.lunge;
      var p = m01(e.motion.t / e.motion.dur);
      var fromX = L.slots[i] ? L.slots[i].x : 0;
      var stopX = L.playerX + heroH * 0.34 * 0.9 + wantH * 0.42 * 0.55;
      var dist = fromX - stopX;
      if (dist < 10) dist = 10;
      if (p < M.lungeEnd) {
        var k2 = mEaseOut(p / M.lungeEnd);
        pose.dx -= dist * k2;
        pose.dy -= wantH * 0.05 * Math.sin(k2 * Math.PI);
        pose.rot -= 0.30 * k2;
        pose.sx *= 1 + 0.16 * k2; pose.sy *= 1 - 0.10 * k2;
        if (k2 > 0.18) {
          pose.ghosts = [];
          for (gi = 0; gi < 2; gi++) {
            gk = m01(k2 - 0.20 - gi * 0.24);
            pose.ghosts.push({ dx: -dist * mEaseOut(gk), dy: -wantH * 0.05 * Math.sin(gk * Math.PI), rot: -0.30 * gk, sx: 1 + 0.16 * gk, sy: 1 - 0.10 * gk, alpha: (0.32 - gi * 0.13) * k2 });
          }
        }
      } else if (p < M.holdEnd) {
        pose.dx -= dist; pose.rot -= 0.30; pose.sx *= 1.14; pose.sy *= 0.92;
      } else {
        var kr = (p - M.holdEnd) / (1 - M.holdEnd);
        var bk = mEaseOut(kr);
        pose.dx -= dist * (1 - bk);
        pose.dy -= wantH * 0.10 * Math.sin(kr * Math.PI);
        pose.rot -= 0.30 * (1 - bk);
      }
    }
    // 패링 경보 텔레그래프: 게이지(pos)와 동기화된 와인드업 — 당겨서 웅크리고 떨며 도약 준비
    var pr = parryState !== undefined ? parryState : (run && run.parry);
    if (pr && pr.active && pr.enemyIdx === i) {
      var tp = m01(pr.pos / WINDUP_FRAC);
      var te = mEaseOut(tp);
      var vib = Math.sin(time * 48 + i * 1.7) * (1.0 + 3.4 * tp) * tp;
      pose.dx += 16 * te + vib;
      pose.rot += 0.17 * te + Math.sin(time * 40) * 0.022 * tp;
      pose.sx *= 1 + 0.10 * tp; pose.sy *= 1 - 0.16 * tp;
      pose.shakeX += vib;
      pose.charge = tp;
    }
    return pose;
  }
  function healPlayer(amt, silent) {
    var p = run.player;
    if (amt <= 0 || p.hp <= 0) return;
    var before = p.hp;
    p.hp = Math.min(p.maxHp, p.hp + amt);
    var got = Math.round(p.hp - before);
    if (!silent && got > 0) {
      var L = computeLayout();
      run.fx.text(L.playerX, L.groundY - L.playerH - 10, '+' + got, { color: '#7dffb0', size: 20 });
    }
  }

  function startGauge() {
    var g = run.gauge;
    g.active = true; g.pos = 0; g.tickStage = 0;
    g.dur = atkGaugeDur();
    OMD.audio.sfx('gaugeStart');
  }

  /* 화면 탭 / 버튼 → 현재 게이지 위치로 공격 판정 */
  function tapAttack() {
    if (!run || run.phase !== 'battle') return { ok: false, reason: '전투 중이 아닙니다.' };
    // 적 공격 차례·전환 대기 중에는 공격 입력을 절대 받지 않는다
    if (run.parry && run.parry.active) return { ok: false, reason: '적 공격 차례에는 패링만 가능합니다.' };
    if (run.turnGap > 0) return { ok: false, reason: '전환 대기 중입니다.' };
    var g = run.gauge;
    if (!g || !g.active) return { ok: false, reason: '게이지 준비 중' };
    var pos = g.pos;
    var grade = judgeTiming(pos);
    resolveTiming(pos);
    return { ok: true, grade: grade };
  }

  function resolveTiming(pos) {
    var g = run.gauge;
    if (!g || !g.active) return null;
    g.active = false;
    var grade = judgeTiming(pos);
    g.result = grade;
    g.resultT = 0.55;
    run.timingStats.attacks++;
    if (grade === 'PERFECT') run.timingStats.perfect++;
    else if (grade === 'GOOD') run.timingStats.good++;
    else run.timingStats.miss++;
    run.combo = nextCombo(run.combo, grade);
    if (run.combo > run.maxCombo) run.maxCombo = run.combo;
    run.lastGrade = grade;
    var target = currentTarget();
    if (target) playerTimingAttack(target, grade);
    g.cd = grade === 'PERFECT' ? 0.32 : grade === 'GOOD' ? 0.4 : 0.46;
    return grade;
  }

  function playerTimingAttack(target, grade) {
    var p = run.player;
    var L = computeLayout();
    var isMiss = grade === 'MISS';
    var mkind = isMiss ? 'whiff' : 'attack';
    var dur = HERO_MOTION[mkind].dur;
    var impactT = impactDelay(mkind);
    setPlayerAnim('attack', dur);
    startHeroMotion(mkind, { targetIdx: idxOfEnemy(target), grade: grade });
    delayFx(impactT * 0.5, function () {
      if (isMiss) OMD.audio.sfx('missWhiff');
      else OMD.audio.sfx('swing');
    });

    if (isMiss) {
      delayFx(impactT, function () {
        var sp2 = enemyScreenPos(target);
        run.fx.text(L.w * 0.5, L.h * 0.30, 'MISS!', { color: '#9aa3c0', size: 26, vy: -22, life: 0.75, outline: '#10101c' });
        run.fx.burst(sp2.x, sp2.y, ['#6a7392', '#9aa3c0'], 5, { speed: 90, life: 0.35, size: 3, gravity: 150 });
      });
      var dmgMiss = calcTimingDamage(playerAtkValue(), target.def, 'MISS', 0, {
        crit: false, isBoss: target.kind === 'boss' || target.kind === 'midboss', bossDmgPct: p.bossDmgPct
      });
      applyDamage(target, dmgMiss, false, false, { grade: 'MISS', fxDelay: impactT, recoil: 8 });
      return;
    }

    var critChance = p.crit + (grade === 'PERFECT' ? TIMING.perfectCritBonus : 0);
    var crit = Math.random() * 100 < critChance;
    var mult = timingMultiplier(grade, run.combo);
    var raw = playerAtkValue() * mult * (0.95 + Math.random() * 0.1) * (crit ? p.critDmg / 100 : 1);
    if (target.kind === 'boss' || target.kind === 'midboss') raw *= (1 + p.bossDmgPct / 100);
    var dmg = Math.max(1, Math.round(Math.max(raw * 0.25, raw - target.def * 0.6)));

    if (grade === 'PERFECT') run.hitstop = TIMING.hitstopPerfect;

    // 타격 순간(런지 착지)에 맞춰 참격·충격파·플래시·등급 텍스트를 터뜨린다
    delayFx(impactT, function () {
      var sp2 = enemyScreenPos(target);
      if (grade === 'PERFECT') {
        // 금빛/별빛 슬래시 버스트 + 플래시 + 강한 흔들림 + 히트스톱
        run.fx.slash(sp2.x, sp2.y, -0.5, '#ffd447', sp2.size * 0.58, false, 2);
        run.fx.slash(sp2.x, sp2.y, 0.38, '#fff6d0', sp2.size * 0.46, true, 2);
        run.fx.ring(sp2.x, sp2.y, '#ffe066', 6, sp2.size * 0.8, 0.42, 4);
        run.fx.burst(sp2.x, sp2.y, ['#ffd447', '#fff6d0', '#ff9a3d', '#ffffff'], 26, { speed: 300, life: 0.65, size: 4, gravity: 80, shape: 'star' });
        run.fx.burst(sp2.x, sp2.y, ['#ffd447', '#ffe066', '#ffffff'], 16, { speed: 190, life: 0.85, size: 3.5, gravity: -50, drag: 1.2, shape: 'px' });
        run.fx.flash('#ffe9a0', 0.26, 0.16);
        run.fx.chroma(0.5, 0.24);
        run.fx.text(L.w * 0.5, L.h * 0.30, 'PERFECT!', { color: '#ffd447', size: 46, vy: -22, life: 0.9, crit: true, outline: '#4a2400' });
        run.fx.shake(10 + Math.min(8, run.combo * 0.5));
        run.gradeFlash = 1;
        run.comboPop = 1;
        OMD.audio.sfx('perfectCrit');
        if (run.combo >= 2) OMD.audio.sfx('comboUp', run.combo);
      } else { // GOOD
        run.fx.slash(sp2.x, sp2.y, -0.35, '#7fe3ff', sp2.size * 0.5, false, 1);
        run.fx.burst(sp2.x, sp2.y, ['#7fe3ff', '#ffffff', '#4fa8ff'], 12, { speed: 170, life: 0.45, size: 3, gravity: 120, shape: 'px' });
        run.fx.text(L.w * 0.5, L.h * 0.30, 'GOOD!', { color: '#9ff0ff', size: 32, vy: -22, life: 0.7, outline: '#0a2a3a' });
        run.fx.shake(4);
        OMD.audio.sfx('goodHit');
      }
    });
    applyDamage(target, dmg, crit, false, { grade: grade, fxDelay: impactT });
  }

  function applyDamage(target, dmg, crit, isSkill, opts) {
    opts = opts || {};
    var p = run.player;
    target.hp = Math.max(0, target.hp - dmg);
    run.dmgDealt += dmg;
    var fxd = opts.fxDelay || 0;
    // 피격 리코일(양측): 타격 순간 즉시 뒤로 튕기고 기울며 찌부러졌다가 되돌아온다
    var recDist = opts.recoil !== undefined ? opts.recoil : (opts.grade === 'PARRY' ? 62 : (opts.grade === 'PERFECT' ? 28 : crit ? 22 : (isSkill ? 30 : 15)));
    var recDur = opts.grade === 'PARRY' ? 0.5 : 0.28, recRot = opts.grade === 'PARRY' ? 0.38 : 0.24;
    var flashT = crit ? 0.2 : 0.15;
    delayFx(fxd, function () {
      target.hitFlash = Math.max(target.hitFlash || 0, flashT);
      hitRecoil(target, recDist, recDur, recRot);
    });
    var col = opts.grade === 'MISS' ? '#9aa3c0' : opts.grade === 'PARRY' ? '#ffb347' : (crit ? '#ffe066' : (opts.grade === 'PERFECT' ? '#fff2a0' : (isSkill ? '#9ff0ff' : '#ffffff')));
    delayFx(fxd, function () {
      var sp = enemyScreenPos(target);
      run.fx.text(sp.x + (opts.grade ? 12 : 0), sp.y - sp.size * 0.3, dmg, { color: col, size: (opts.grade === 'PERFECT' || opts.grade === 'PARRY') ? 30 : crit ? 26 : 20, crit: crit && opts.grade !== 'MISS', life: 0.95 });
      if (opts.grade !== 'PERFECT' && opts.grade !== 'GOOD' && opts.grade !== 'PARRY') {
        run.fx.burst(sp.x, sp.y, crit ? '#ffe066' : '#7fe3ff', crit ? 10 : 5, { speed: 150, life: 0.4, size: 3, gravity: 160 });
      }
      if (opts.grade !== 'PERFECT') run.fx.shake(crit ? 6 : 3);
    });
    if (p.lifestealPct > 0) healPlayer(Math.round(dmg * p.lifestealPct / 100), true);
    if (target.hp <= 0 && target.alive) killEnemy(target, fxd);
  }

  function killEnemy(e, fxDelay) {
    e.alive = false;
    e.deathHold = fxDelay || 0;
    e.dyingT = 0.55;
    e.hp = 0;
    // 쓰러뜨린 적이 패링 텔레그래프 중이었다면 취소
    if (run.parry && run.parry.active && run.enemies[run.parry.enemyIdx] === e) cancelParry(e);
    run.kills++;
    var fxd = fxDelay || 0;
    // ── 연출(타격 순간에 맞춰 지연) ──
    delayFx(fxd, function () {
      var sp = enemyScreenPos(e);
      // 픽셀 붕괴 파티클 산개 (스프라이트 색 기반)
      var pal = OMD.hd ? OMD.hd.monsterColors(e.monsterId, e.evoTier || 0) : ['#ffd9a0'];
      run.fx.burst(sp.x, sp.y, pal, e.kind === 'normal' ? 22 : e.kind === 'elite' ? 30 : 42, { speed: 230, life: 0.8, size: 4.5, gravity: 260, shape: 'px' });
      run.fx.burst(sp.x, sp.y, ['#ffffff', '#ffe066'], e.kind === 'normal' ? 6 : 12, { speed: 170, life: 0.45, size: 3.5, gravity: 60, shape: 'star' });
      run.fx.ring(sp.x, sp.y, e.kind === 'normal' ? '#ffcf6b' : '#ffe066', 8, sp.size * (e.kind === 'boss' ? 1.7 : 1.2), 0.5, 4);
      OMD.audio.sfx('killBurst');
      if (e.kind === 'boss') run.fx.shake(14);
    });

    // 몬스터 처치 체력 회복: 일반 5% · 정예 10% · 보스(중간 보스 포함) 30% (최대 체력 상한)
    var healRes = applyKillHeal(run.player.hp, run.player.maxHp, e.kind);
    if (healRes.healed > 0) {
      run.player.hp = healRes.hp;
      run.totalHealed += healRes.healed;
      run.healFlash = 1;
      delayFx(fxd, function () {
        var LH = computeLayout();
        run.fx.text(LH.playerX, LH.groundY - LH.playerH - 8, '+' + healRes.healed, { color: '#4dff88', size: 28, vy: -36, life: 1.2, outline: '#053a16' });
        run.fx.ring(LH.playerX, LH.groundY - LH.playerH * 0.5, '#4dff88', 8, 50, 0.55, 4);
        run.fx.rising(LH.playerX, LH.groundY - 8, ['#4dff88', '#a8ffc8', '#b8ffd8'], 14, { life: 0.95, speed: 80, size: 3.5, shape: 'px' });
        // 초록색 회복 픽셀 십자가 플래시
        run.fx.burst(LH.playerX, LH.groundY - LH.playerH * 0.6, ['#4dff88', '#ffffff'], 6, { speed: 60, life: 0.6, size: 3, gravity: -40, shape: 'star' });
        OMD.audio.sfx('killHeal');
      });
    }

    // 경험치
    var kindExp = { normal: 1, elite: 2.2, midboss: 3.5, boss: 6 }[e.kind] || 1;
    if (run.isEndless) {
      var eStageK = run.endless.stage, scK = D.endlessScale(eStageK);
      run.pendingExp += Math.round((4 + eStageK * 2.4) * kindExp * scK.expMul);
      // 단계 비례 드롭 (보스 확정 보상은 보스 클리어 패널에서 별도 지급)
      var eGoldBase = (8 + 5 * eStageK) * scK.goldMul * (1 + (run.player.goldPct || 0) / 100);
      var eKindGold = { normal: 0.5, elite: 1.1, boss: 0 }[e.kind] || 0.4;
      var eGold = Math.round(eGoldBase * eKindGold);
      if (eGold > 0) run.loot.gold += eGold;
      if (e.kind === 'elite') {
        run.loot.mats += 1;
        if (Math.random() < 0.4) run.loot.tickets += 1;
        if (Math.random() < 0.6) run.loot.gems += 1;
      } else if (e.kind === 'normal') {
        if (Math.random() < 0.25) run.loot.mats += 1;
        if (Math.random() < 0.1) run.loot.gems += 1;
      }
    } else {
      run.pendingExp += Math.round((4 + run.def.lv * 0.9) * kindExp);
      // 골드/재료 드롭
      var def = run.def;
      var goldBase = (def.gold[0] + Math.random() * (def.gold[1] - def.gold[0])) / def.floors;
      var kindGold = { normal: 0.42, elite: 0.85, midboss: 1.25, boss: 0 }[e.kind] || 0.4;
      var gold = Math.round(goldBase * kindGold * (1 + (run.player.goldPct || 0) / 100));
      if (gold > 0) run.loot.gold += gold;
      if (e.kind !== 'normal') {
        run.loot.mats += 1;
        if (Math.random() < 0.35) run.loot.tickets += 1;
        if (Math.random() < 0.5) run.loot.gems += 1 + Math.floor(Math.random() * 2);
      } else {
        if (Math.random() < 0.22) run.loot.mats += 1;
        if (Math.random() < 0.08) run.loot.gems += 1;
      }
    }
    // 정예 몬스터 처치 시 확률적으로 체력 포션 드랍
    if (e.kind === 'elite' && Math.random() < POTION.eliteDropChance) {
      var pg = potionGain(1);
      if (pg > 0) delayFx(fxd, function () {
        var sp3 = enemyScreenPos(e);
        potionDropFx(sp3.x, sp3.y - sp3.size * 0.05, '체력 포션 +1');
      });
    }
    if (e.kind === 'boss') {
      delayFx(fxd, function () {
        run.fx.flash('#ffe9a0', 0.32, 0.42);
        run.fx.chroma(0.6, 0.36);
        OMD.audio.sfx('bossRoar');
      });
    }
    if (run.enemies.every(function (x) { return !x.alive; }) && run.phase === 'battle') {
      run.pendingClear = 0.6 + fxd; // 타격 지연 + 소멸 연출이 끝난 뒤 다음 층으로
    }
  }

  /* parryGrade: 'MISS'(미입력/실패 → 전체 피해) | 'GUARD'(50% 경감) — PARRY!는 여기 오지 않음(피해 0) */
  /* parryGrade: 'MISS'(미입력/실패 → 전체 피해) | 'GUARD'(50% 경감) — PARRY!는 여기 오지 않음(피해 0) */
  function enemyAttack(e, parryGrade) {
    var p = run.player;
    if (p.hp <= 0) return;
    var atk = e.atk;
    if (e.kind === 'boss' && e.hp / e.maxHp < 0.35) atk *= 1.25;
    var raw = atk * (0.9 + Math.random() * 0.2);
    var base = Math.max(1, Math.round(Math.max(raw * 0.25, raw - p.def * 0.6)));
    var res = applyParryToIncoming(base, parryGrade || 'MISS');
    var dmg = res.dmg;
    e.atkAnim = 0.3;
    var L = computeLayout();
    var impactT = MON_MOTION.lunge.dur * MON_MOTION.lunge.impactAt;
    var themeAccent = (run.def && run.def.accent) || '#ff5a4d';
    // 몬스터 돌진 공격 모션 — 히어로의 피격 리코일은 돌진이 닿는 순간에 시작된다
    startEnemyMotion(e, 'lunge');
    delayFx(impactT, function () {
      startHeroMotion('hurt', { power: parryGrade === 'GUARD' ? 0.62 : 1.0 });
      setPlayerAnim('hurt', 0.3);
    });
    // 몬스터의 참격/물기/발톱 아크 — 돌진 착지 순간에 히어로 앞에서 터진다
    delayFx(impactT, function () {
      var pxh = L.playerX + L.playerH * 0.20, pyh = L.groundY - L.playerH * 0.58;
      var ssz = L.playerH * 0.5;
      run.fx.slash(pxh, pyh, Math.PI - 0.5, '#ff5a4d', ssz, true, 1);
      run.fx.slash(pxh, pyh, Math.PI - 0.78, themeAccent, ssz * 0.72, false, 1);
      run.fx.burst(pxh, pyh, ['#ff5c6d', '#ff9a5a', themeAccent, '#ffd447'], 12, { speed: 200, life: 0.45, size: 3.5, gravity: 120, shape: 'px' });
    });
    if (parryGrade === 'GUARD') {
      // 파란 방패 이펙트 + 둔탁한 가드 사운드
      var gp = { x: L.playerX, y: L.groundY - L.playerH * 0.55 };
      delayFx(impactT, function () {
        run.fx.ring(gp.x, gp.y, '#5aa8ff', 10, 68, 0.4, 5);
        run.fx.burst(gp.x, gp.y, ['#7fc8ff', '#bfe4ff', '#ffffff', '#3a8ad0'], 16, { speed: 190, life: 0.5, size: 3.5, gravity: 90, shape: 'px' });
        run.fx.text(L.w * 0.5, L.h * 0.26, 'GUARD', { color: '#8fd4ff', size: 28, vy: -18, life: 0.75, outline: '#06203a' });
        OMD.audio.sfx('guardBlock');
      });
    }
    if (dmg > 0) {
      p.hp = Math.max(0, p.hp - dmg);
      delayFx(impactT, function () {
        run.fx.text(L.playerX + 6, L.groundY - L.playerH * 0.72, '-' + dmg, { color: '#ff5c6d', size: 20, vy: -50 });
        run.fx.burst(L.playerX + 16, L.groundY - L.playerH * 0.5, '#ff5c6d', 7, { speed: 120, life: 0.4, size: 3 });
      });
    }
    delayFx(impactT, function () { run.fx.shake(e.kind === 'boss' ? 8 : 4); });
    if (parryGrade !== 'GUARD') delayFx(impactT, function () { OMD.audio.sfx('hurt'); });
    if (p.hp <= 0) defeat();
  }

  /* ============ 체력 포션 (전투 중 즉시 사용) ============ */
  function potionGain(n) {
    if (!run || n <= 0) return 0;
    var state = OMD.game.state;
    var cur = Math.max(0, Math.floor(run.potions || 0));
    var next = Math.min(POTION.max, cur + n);
    var got = next - cur;
    run.potions = next;
    state.potions = next;
    if (got > 0) OMD.save.saveState(state, false);
    return got;
  }
  function potionDropFx(x, y, label) {
    run.fx.text(x, y, label || '체력 포션 +1', { color: '#7dffb0', size: 20, vy: -34, life: 1.1, outline: '#053a16' });
    run.fx.ring(x, y, '#4dff88', 6, 44, 0.45, 4);
    run.fx.burst(x, y, ['#4dff88', '#b8ffd8', '#ffffff'], 10, { speed: 140, life: 0.55, size: 3, gravity: -30, shape: 'star' });
  }
  function usePotion() {
    if (!run || run.phase !== 'battle') return { ok: false, reason: 'not_battle' };
    var p = run.player;
    if (run.potionCd > 0) return { ok: false, reason: 'cooldown' };
    if (p.hp <= 0) return { ok: false, reason: 'dead' };
    var res = applyPotion(p.hp, p.maxHp, run.potions);
    if (!res.ok) return res; // 'full' | 'no_potions' — 소모하지 않음
    p.hp = res.hp;
    run.potions = res.count;
    OMD.game.state.potions = res.count;
    run.potionCd = 0.3;
    run.totalHealed += res.healed;
    run.healFlash = 1;
    var L = computeLayout();
    run.fx.text(L.playerX, L.groundY - L.playerH - 10, '+' + res.healed, { color: '#4dff88', size: 30, vy: -42, life: 1.15, outline: '#053a16' });
    run.fx.text(L.playerX, L.groundY - L.playerH - 36, 'POTION!', { color: '#7dffb0', size: 20, vy: -18, life: 0.8, outline: '#053a16' });
    run.fx.ring(L.playerX, L.groundY - L.playerH * 0.5, '#4dff88', 10, 62, 0.55, 5);
    run.fx.rising(L.playerX, L.groundY - 8, ['#4dff88', '#a8ffc8', '#b8ffd8', '#ffffff'], 18, { life: 0.95, speed: 90, size: 3.5, shape: 'px' });
    run.fx.burst(L.playerX, L.groundY - L.playerH * 0.55, ['#4dff88', '#ffffff'], 8, { speed: 90, life: 0.55, size: 3, gravity: -30, shape: 'star' });
    OMD.audio.sfx('potionHeal');
    setPlayerAnim('skill', 0.35);
    OMD.save.saveState(OMD.game.state, false);
    return res;
  }

  /* ============ 적 공격 패링 (텔레그래프 → PARRY! / GUARD / MISS) ============ */
  function freshParry() {
    return { active: false, pos: 0, dur: PARRY.gaugeDur, enemyIdx: -1, result: null, resultT: 0, pressed: false, tickStage: 0, earlyT: 0 };
  }
  /* 적 공격 종료 → 0.4초 실시간 전환 대기 시작 (공격 게이지는 닫힌 상태 유지, 늦은 탭은 무시) */
  function beginTurnGap() {
    run.turnGap = PARRY.transitionGap;
    var g = run.gauge;
    if (g) { g.active = false; g.pos = 0; g.tickStage = 0; g.cd = 0; g.result = null; g.resultT = 0; }
  }
  function startParryTelegraph(e) {
    var idx = run.enemies.indexOf(e);
    if (idx < 0) return;
    // 적 공격 차례 — 내 공격 게이지는 즉시 닫고 입력을 받지 않는다
    if (run.gauge) { run.gauge.active = false; run.gauge.pos = 0; run.gauge.tickStage = 0; }
    run.turnGap = 0;
    run.parry = { active: true, pos: 0, dur: parryGaugeDur(), enemyIdx: idx, result: null, resultT: 0, pressed: false, tickStage: 0, earlyT: 0 };
    if (e.motion) e.motion = null; // 돌진/리코일 모션 정리 — 와인드업 텔레그래프 시작
    run.parryStats.total++;
    OMD.audio.sfx('parryAlert');
    var sp = enemyScreenPos(e);
    run.fx.ring(sp.x, sp.y - sp.size * 0.1, '#ff5a3d', 6, sp.size * 0.9, 0.5, 4);
  }
  function cancelParry(enemy) {
    var pr = run.parry;
    if (!pr || !pr.active) return;
    pr.active = false; pr.pressed = true;
    beginTurnGap();
    if (enemy && enemy.alive) enemy.atkTimer = enemy.interval;
  }
  /* 게이지가 끝까지 차면 미입력/실패 → 정상 피격 피해 */
  function parryTimeout() {
    var pr = run.parry;
    if (!pr || !pr.active) return;
    pr.active = false;
    pr.result = 'MISS'; pr.resultT = 0.55;
    beginTurnGap();
    var e = run.enemies[pr.enemyIdx];
    if (!e || !e.alive) return;
    e.atkTimer = e.interval;
    if (e.stun > 0) return; // 기절 중이면 공격 자체가 무효
    enemyAttack(e, 'MISS');
  }
  /* 패링 입력: PARRY! (피해 0 + 반격 + 콤보 +1) / GUARD (피해 50% 경감) / MISS (입력 소모, 전체 피해) */
  /* 패링 입력: PARRY! (피해 0 + 반격 + 콤보 +1) / GUARD (피해 50% 경감) / MISS (입력 소모, 전체 피해) */
  function tapParry() {
    if (!run || run.phase !== 'battle') return { ok: false, reason: '전투 중이 아닙니다.' };
    var pr = run.parry;
    if (!pr || !pr.active) return { ok: false, reason: '패링 타이밍이 아닙니다.' };
    if (pr.pressed) return { ok: false, reason: '이미 입력했습니다.' };
    var e = run.enemies[pr.enemyIdx];
    if (!e || !e.alive) { cancelParry(null); return { ok: false, reason: '대상이 없습니다.' }; }
    var L = computeLayout();
    // 너무 이른 탭(판정 구간이 열리기 전): 기회를 소모하지 않고 짧은 재입력 대기만 건다.
    if (pr.pos < 0.5 - PARRY.guardHalf) {
      if (pr.earlyT > 0) return { ok: false, grade: 'EARLY', reason: '너무 이릅니다.' };
      pr.earlyT = PARRY.earlyLock;
      run.fx.text(L.w * 0.5, L.h * 0.27, 'TOO EARLY', { color: '#c8d0ec', size: 22, vy: -12, life: 0.4, outline: '#141422' });
      OMD.audio.sfx('missWhiff');
      return { ok: false, grade: 'EARLY', reason: '너무 이릅니다.' };
    }
    pr.pressed = true;
    var grade = judgeParry(pr.pos);
    var pp = { x: L.playerX, y: L.groundY - L.playerH * 0.58 };

    if (grade === 'PARRY') {
      pr.active = false; pr.result = 'PARRY'; pr.resultT = 0.75;
      run.parryStats.parry++;
      // 콤보 +1 유지
      run.combo = (run.combo || 0) + PARRY.comboGain;
      if (run.combo > run.maxCombo) run.maxCombo = run.combo;
      run.comboPop = 1;
      run.hitstop = PARRY.hitstop;
      run.gradeFlash = 1;
      setPlayerAnim('skill', HERO_MOTION.parry.dur);
      startHeroMotion('parry', { targetIdx: pr.enemyIdx, grade: 'PARRY' });
      e.atkAnim = 0; // 공격 캔슬
      e.atkTimer = e.interval;
      e.hitFlash = 0.22;
      // 몬스터 강한 넉백 리코일 — 뒤로 크게 튕기며 기울고 찌부러짐
      var kb = e.kind === 'boss' ? 34 : e.kind === 'midboss' ? 44 : e.kind === 'elite' ? 54 : 62;
      hitRecoil(e, kb, 0.52, 0.40);
      OMD.audio.sfx('parryClang');
      var clashX = L.playerX + L.playerH * 0.46, clashY = L.groundY - L.playerH * 0.58;
      // 골든 메탈릭 스파크 링 — 가드 자세를 잡는 찰나에 맞춰 터진다
      delayFx(0.05, function () {
        var sp = enemyScreenPos(e);
        run.fx.ring(clashX, clashY, '#ffd447', 12, 96, 0.42, 6);
        run.fx.ring(clashX, clashY, '#ff8a3d', 6, 56, 0.32, 4);
        run.fx.ring(clashX, clashY, '#fff6d0', 4, 76, 0.26, 2);
        run.fx.burst(clashX, clashY, ['#ffd447', '#ff7a2d', '#ffffff', '#ffb347'], 28, { speed: 280, life: 0.6, size: 4, gravity: 120, shape: 'star' });
        run.fx.burst(sp.x, sp.y, ['#ffd447', '#ff8a3d', '#ffffff'], 16, { speed: 210, life: 0.5, size: 3.5, gravity: 140, shape: 'px' });
        run.fx.flash('#ffe9a0', 0.28, 0.14);
        run.fx.chroma(0.55, 0.26);
        run.fx.text(L.w * 0.5, L.h * 0.24, 'PARRY!', { color: '#ff9a3d', size: 44, vy: -20, life: 0.85, crit: true, outline: '#4a1500' });
        run.fx.shake(10);
      });
      // 반격 피해 (플레이어 공격력 × 0.85) — 카운터 런지 착지 순간에 참격·숫자 연출
      var counter = calcParryCounter(playerAtkValue(), e.def);
      var counterT = HERO_MOTION.parry.dur * HERO_MOTION.parry.impactAt;
      delayFx(counterT, function () {
        var cs = enemyScreenPos(e);
        run.fx.slash(cs.x, cs.y, -0.55, '#ffcf6b', cs.size * 0.6, false, 2);
        run.fx.slash(cs.x, cs.y, 0.32, '#fff6d0', cs.size * 0.46, true, 2);
        run.fx.ring(cs.x, cs.y, '#ff9a3d', 6, cs.size * 0.85, 0.4, 4);
        OMD.audio.sfx('swing');
      });
      applyDamage(e, counter, false, true, { grade: 'PARRY', fxDelay: counterT, recoil: kb * 0.55 });
      beginTurnGap();
      return { ok: true, grade: 'PARRY', counter: counter };
    }

    if (grade === 'GUARD') {
      pr.active = false; pr.result = 'GUARD'; pr.resultT = 0.6;
      run.parryStats.guard++;
      e.atkTimer = e.interval;
      enemyAttack(e, 'GUARD');
      beginTurnGap();
      return { ok: true, grade: 'GUARD' };
    }

    // MISS — 너무 늦은 탭: 입력만 소모, 게이지는 계속 진행되어 끝에 정상 피격
    run.parryStats.miss++;
    pr.result = 'MISS'; pr.resultT = 0.45;
    run.fx.text(L.w * 0.5, L.h * 0.26, 'MISS!', { color: '#9aa3c0', size: 24, vy: -14, life: 0.6, outline: '#10101c' });
    OMD.audio.sfx('missWhiff');
    return { ok: true, grade: 'MISS' };
  }

  /* ============ 스킬 ============ */
  function useSkill(id) {
    if (!run || run.phase !== 'battle') return { ok: false, reason: '전투 중이 아닙니다.' };
    var sk = null;
    for (var i = 0; i < run.skills.length; i++) if (run.skills[i].id === id) sk = run.skills[i];
    if (!sk) return { ok: false, reason: '스킬을 찾을 수 없습니다.' };
    if (sk.cdLeft > 0) return { ok: false, reason: '쿨타임 중입니다.' };
    var p = run.player;
    var L = computeLayout();
    var ppos = { x: L.playerX, y: L.groundY - L.playerH * 0.5 };
    if (sk.def.type === 'damage') {
      var targets = sk.def.aoe ? run.enemies.filter(function (e) { return e.alive; }) : [currentTarget()].filter(Boolean);
      if (!targets.length) return { ok: false, reason: '대상이 없습니다.' };
      var durS = HERO_MOTION.skill.dur;
      var impactS = impactDelay('skill');
      setPlayerAnim('skill', durS);
      startHeroMotion('skill', { targetIdx: idxOfEnemy(targets[0]), skillType: 'damage', color: sk.def.color });
      delayFx(impactS * 0.45, function () { OMD.audio.sfx('skill'); });
      targets.forEach(function (t) {
        var crit = Math.random() * 100 < p.crit;
        var dmg = playerAtkValue() * sk.mult * (0.95 + Math.random() * 0.1) * (crit ? p.critDmg / 100 : 1);
        dmg *= (1 + p.skillDmgPct / 100);
        if (t.kind === 'boss' || t.kind === 'midboss') dmg *= (1 + p.bossDmgPct / 100);
        dmg = Math.max(1, Math.round(Math.max(dmg * 0.25, dmg - t.def * 0.5)));
        if (sk.def.stun) t.stun = Math.max(t.stun || 0, sk.def.stun);
        if (sk.def.stun && run.parry && run.parry.active && run.enemies[run.parry.enemyIdx] === t) cancelParry(t);
        applyDamage(t, dmg, crit, true, { fxDelay: impactS, recoil: 34 });
      });
      // 스킬 임팩트 연출 — 도약 베기 착지 순간에 터진다
      delayFx(impactS, function () {
        targets.forEach(function (t) {
          var sp = enemyScreenPos(t);
          run.fx.slash(sp.x, sp.y, -0.42, sk.def.color, sp.size * 0.62, false, 2);
          run.fx.slash(sp.x, sp.y, 0.34, '#ffffff', sp.size * 0.5, true, 2);
          run.fx.ring(sp.x, sp.y, sk.def.color, 8, sp.size * 1.05, 0.45, 5);
          run.fx.ring(sp.x, sp.y, '#ffffff', 4, sp.size * 0.66, 0.3, 2);
          run.fx.burst(sp.x, sp.y, sk.def.color, 18, { speed: 240, life: 0.55, size: 4, shape: 'star' });
          run.fx.shake(9);
        });
        run.fx.flash(sk.def.color, 0.14, 0.16);
      });
    } else if (sk.def.type === 'heal') {
      var amt = Math.round(p.maxHp * sk.healPct / 100);
      healPlayer(amt, false);
      setPlayerAnim('skill', HERO_MOTION.channel.dur);
      startHeroMotion('channel', { skillType: 'heal' });
      delayFx(0.10, function () {
        run.fx.ring(ppos.x, ppos.y, '#4fd67a', 12, 86, 0.6, 5);
        run.fx.rising(ppos.x, L.groundY - 8, '#7dffb0', 16, { life: 1.0, speed: 90 });
        OMD.audio.sfx('heal');
      });
    } else if (sk.def.type === 'buff') {
      p.buffAtkPct = sk.buffAtkPct;
      p.buffUntil = run.time + sk.def.buffDur;
      setPlayerAnim('skill', HERO_MOTION.channel.dur);
      startHeroMotion('channel', { skillType: 'buff' });
      delayFx(0.10, function () {
        run.fx.ring(ppos.x, ppos.y, '#ff8a3d', 12, 92, 0.5, 5);
        run.fx.rising(ppos.x, L.groundY - 8, '#ffb347', 18, { life: 0.9, speed: 100 });
        run.fx.text(L.playerX, L.groundY - L.playerH - 8, 'ATK UP!', { color: '#ffb347', size: 22, outline: '#3a1a04' });
        OMD.audio.sfx('buff');
      });
    }
    sk.cdLeft = sk.def.cd * (1 - Math.min(60, p.cdPct) / 100);
    return { ok: true };
  }

  /* ============ 스킬 ============ */

  /* ============ 보물방 / 이벤트방 ============ */
  function rollTreasureReward() {
    var def = run.def, lv = def.lv;
    var r = Math.random();
    if (r < 0.28) { var g = Math.round((def.gold[0] + Math.random() * (def.gold[1] - def.gold[0])) * 0.9); return { type: 'gold', label: '골드 +' + g, gold: g }; }
    if (r < 0.46) { var gm = 8 + Math.floor(Math.random() * (10 + lv)); return { type: 'gems', label: '보석 +' + gm, gems: gm }; }
    if (r < 0.62) { var m = 3 + Math.floor(Math.random() * (3 + Math.floor(lv / 4))); return { type: 'mats', label: '강화석 +' + m, mats: m }; }
    if (r < 0.74) return { type: 'ticket', label: '가챠 티켓 +1', tickets: 1 };
    if (r < 0.86) return { type: 'potion', label: '체력 포션 +1', potions: 1 };
    var minR = lv >= 24 ? 2 : lv >= 10 ? 1 : 0;
    if (Math.random() < 0.35) minR = Math.min(4, minR + 1);
    return { type: 'item', label: '무작위 장비 1개', minRarity: minR };
  }
  function setupTreasure() {
    var rewards = [rollTreasureReward(), rollTreasureReward(), rollTreasureReward()];
    run.treasure = { rewards: rewards, picked: -1, lines: [] };
    showTreasurePanel();
  }
  function chooseTreasure(i) {
    if (!run || run.phase !== 'treasure' || !run.treasure || run.treasure.picked >= 0) return;
    var rw = run.treasure.rewards[i];
    if (!rw) return;
    run.treasure.picked = i;
    var lines = [];
    if (rw.gold) { run.loot.gold += rw.gold; lines.push('골드 +' + rw.gold); }
    if (rw.gems) { run.loot.gems += rw.gems; lines.push('보석 +' + rw.gems); }
    if (rw.mats) { run.loot.mats += rw.mats; lines.push('강화석 +' + rw.mats); }
    if (rw.tickets) { run.loot.tickets += rw.tickets; lines.push('가챠 티켓 +1'); }
    if (rw.potions) {
      var ppg = potionGain(rw.potions);
      if (ppg > 0) { lines.push('체력 포션 +' + ppg); potionDropFx(computeLayout().w * 0.5, computeLayout().h * 0.35, '체력 포션 +' + ppg); }
    }
    if (rw.type === 'item') {
      var tier = OMD.gacha.rollTierWeighted(rw.minRarity, Math.random);
      var item = OMD.gacha.pickItem(tier, Math.random);
      run.loot.itemIds.push({ id: item.id, source: 'treasure' });
      lines.push('[' + D.RARITIES[tier].name + '] ' + item.name + ' 획득!');
    }
    run.treasure.lines = lines;
    OMD.audio.sfx('chest');
    run.fx.flash('#ffe9a0', 0.3, 0.35);
    showTreasurePanel();
  }

  function setupEvent() {
    var kind = Math.random() < 0.55 ? 'spring' : 'merchant';
    run.eventData = { kind: kind, done: false, result: '' };
    showEventPanel();
  }
  function chooseEvent(opt) {
    if (!run || run.phase !== 'event' || !run.eventData || run.eventData.done) return;
    var state = OMD.game.state;
    var p = run.player;
    var L = computeLayout();
    var ed = run.eventData;
    var text = '';
    if (ed.kind === 'spring') {
      if (opt === 'heal') {
        var amt = Math.round(p.maxHp * 0.35);
        healPlayer(amt, true);
        run.fx.rising(L.playerX, L.groundY - 8, '#7dffb0', 18, { life: 1.0, speed: 90 });
        text = '고대의 샘물을 마셨다. 생명력 +' + amt;
        OMD.audio.sfx('heal');
      } else {
        p.atkRunPct = (p.atkRunPct || 0) + 15;
        run.fx.ring(L.playerX, L.groundY - L.playerH * 0.5, '#ffb347', 10, 90, 0.5, 5);
        text = '샘의 축복을 받았다. 이번 던전 동안 공격력 +15%';
        OMD.audio.sfx('buff');
      }
    } else {
      if (opt === 'potion') {
        if (state.gold < 150) { text = '골드가 부족하다… (필요: 150)'; OMD.audio.sfx('error'); }
        else { state.gold -= 150; var h = Math.round(p.maxHp * 0.4); healPlayer(h, true); text = '회복의 물약을 샀다. 생명력 +' + h + ' (골드 -150)'; OMD.audio.sfx('heal'); }
      } else if (opt === 'mats') {
        if (state.gold < 200) { text = '골드가 부족하다… (필요: 200)'; OMD.audio.sfx('error'); }
        else { state.gold -= 200; state.mats += 5; text = '강화석 5개를 샀다. (골드 -200)'; OMD.audio.sfx('coin'); }
      } else {
        text = '떠돌이 상인에게 작별 인사를 하고 지나갔다.';
        OMD.audio.sfx('click');
      }
    }
    // 이벤트 방에서 확률적으로 체력 포션 발견
    if (!(ed.kind === 'merchant' && opt === 'skip') && Math.random() < POTION.eventDropChance) {
      var evg = potionGain(1);
      if (evg > 0) text += ' 체력 포션 +1개를 주웠다.';
    }
    ed.done = true;
    ed.result = text;
    showEventPanel();
  }

  /* ============ 무한 모드 층 클리어 / 단계 보상 / 종료 ============ */
  function endlessWaveClear() {
    run.pendingClear = null;
    var stage = run.endless.stage, sc = D.endlessScale(stage);
    var gold = Math.round((16 + 8 * stage) * sc.goldMul * (1 + (run.player.goldPct || 0) / 100));
    run.loot.gold += gold;
    var exp = Math.round((10 + 5 * stage) * sc.expMul);
    run.pendingExp += exp;
    if (Math.random() < 0.45) run.loot.mats += 1;
    var lines = ['골드 +' + gold];
    if (Math.random() < 0.25) { run.loot.mats += 1; lines.push('강화석 +1'); }
    run.phase = 'clear';
    run.fx.flash('#ffe9a0', 0.22, 0.3);
    OMD.audio.sfx('floorClear');
    showClearPanel(lines);
  }
  function rollEndlessItem(minRarity) {
    var tier = OMD.gacha.rollTierWeighted(minRarity || 0, Math.random);
    return OMD.gacha.pickItem(tier, Math.random);
  }
  function endlessBossClear() {
    run.pendingClear = null;
    var stage = run.endless.stage;
    var rw = D.endlessReward(stage);
    var state = OMD.game.state, loot = run.loot;
    var g = Math.round(rw.gold * (1 + (run.player.goldPct || 0) / 100));
    loot.gold += g; loot.gems += rw.gems; loot.mats += rw.mats;
    var lines = ['골드 +' + g, '보석 +' + rw.gems, '강화석 +' + rw.mats];
    if (Math.random() < rw.ticketChance) { loot.tickets += 1; lines.push('가챠 티켓 +1'); }
    if (Math.random() < rw.itemChance) {
      var it = rollEndlessItem(rw.itemMinRarity);
      loot.itemIds.push({ id: it.id, source: 'endless' });
      lines.push('[' + D.RARITIES[it.rarity].name + '] ' + it.name + ' 획득!');
    }
    var exp = Math.round(rw.exp * (1 + 0.02 * stage));
    run.pendingExp += exp;
    lines.push('경험치 +' + exp);
    run.endless.cleared = stage;
    var prevBest = state.endlessBest || 0;
    var newBest = Math.max(prevBest, stage);
    var isNewBest = newBest > prevBest;
    state.endlessBest = newBest;
    state.stats.bosses = (state.stats.bosses || 0) + 1;
    OMD.core.dailyAdd(state, 'boss', 1);
    OMD.core.dailyAdd(state, 'clear', 1);
    OMD.save.saveState(state, true);
    run.phase = 'clear';
    run.fx.flash('#ffe9a0', 0.3, 0.35);
    OMD.audio.sfx('victory');
    showEndlessClearPanel(stage, lines, isNewBest, newBest);
  }
  /* 무한 모드 종료(쓰러짐·포기·여기서 마치기) — 모은 보상을 전부 지급하고 결과 기록 */
  function finishEndless(reason) {
    if (!run || !run.isEndless) return;
    if (run.phase === 'defeat' || run.phase === 'victory') return;
    run.pendingClear = null;
    run.phase = 'defeat';
    var state = OMD.game.state, loot = run.loot;
    var reached = run.endless.stage;
    var cleared = run.endless.cleared || 0;
    var prevBest = run.endless.bestAtStart || 0;
    var best = Math.max(state.endlessBest || 0, cleared, reached);
    var isNewBest = best > prevBest;
    state.endlessBest = best;
    var lines = [];
    if (loot.gold) { state.gold += loot.gold; state.stats.totalGold = (state.stats.totalGold || 0) + loot.gold; lines.push('골드 +' + loot.gold); }
    if (loot.gems) { state.gems += loot.gems; lines.push('보석 +' + loot.gems); }
    if (loot.mats) { state.mats += loot.mats; lines.push('강화석 +' + loot.mats); }
    if (loot.tickets) { state.tickets += loot.tickets; lines.push('가챠 티켓 +' + loot.tickets); }
    var itemsOut = [];
    loot.itemIds.forEach(function (entry) {
      var gr = OMD.core.grantItem(state, entry.id);
      if (gr) {
        itemsOut.push({ item: gr.item, isNew: gr.isNew, converted: gr.converted, source: entry.source });
        lines.push('[' + D.RARITIES[gr.item.rarity].name + '] ' + gr.item.name + (gr.isNew ? ' 획득!' : ' (중복 → 강화석 +' + gr.converted.mats + ')'));
      }
    });
    state.stats.kills = (state.stats.kills || 0) + run.kills;
    var ups = OMD.core.gainExp(state, run.pendingExp);
    if (run.pendingExp) lines.push('경험치 +' + run.pendingExp);
    if (ups > 0) lines.push('레벨 업! Lv ' + state.level);
    OMD.save.saveState(state, true);
    run.result = {
      lines: lines, items: itemsOut, bonusPct: 0, ups: ups, kind: 'endless', reason: reason,
      reached: reached, cleared: cleared, best: best, isNewBest: isNewBest, prevBest: prevBest,
      kills: run.kills, maxCombo: run.maxCombo
    };
    if (reason === 'defeat') OMD.audio.sfx('defeat'); else OMD.audio.sfx('chest');
    showResultPanel('endless');
  }

  /* ============ 층 클리어 / 승리 / 패배 ============ */
  function floorClear() {
    run.pendingClear = null;
    var f = run.floors[run.floor - 1];
    var def = run.def;
    if (run.isEndless) {
      if (f.type === 'boss') { endlessBossClear(); return; }
      endlessWaveClear(); return;
    }
    if (f.type === 'boss') { bossChest(); victory(); return; }
    var floorGold = Math.round(((def.gold[0] + def.gold[1]) / 2 / def.floors) * 0.5 * (1 + (run.player.goldPct || 0) / 100) * (f.type === 'elite' ? 1.3 : f.type === 'midboss' ? 1.5 : 1));
    run.loot.gold += floorGold;
    run.pendingExp += Math.round(5 + def.lv * 0.6);
    if (Math.random() < 0.35) run.loot.mats += 1;
    var lines = ['골드 +' + floorGold];
    if (def.isEvent && def.points) {
      var pts = f.type === 'elite' ? def.points.elite : f.type === 'midboss' ? def.points.midboss : def.points.floor;
      run.loot.points += pts;
      lines.push('별조각 +' + pts);
    }
    run.phase = 'clear';
    run.fx.flash('#ffe9a0', 0.22, 0.3);
    OMD.audio.sfx('floorClear');
    showClearPanel(lines);
  }

  function bossChest() {
    var def = run.def, loot = run.loot, state = OMD.game.state;
    var g = Math.round(((def.gold[0] + def.gold[1]) / 2) * (0.9 + Math.random() * 0.3) * (1 + (run.player.goldPct || 0) / 100));
    loot.gold += g;
    var gems = def.gems[0] + Math.floor(Math.random() * (def.gems[1] - def.gems[0] + 1));
    loot.gems += gems;
    loot.mats += def.mats * 2;
    if (Math.random() < 0.35) loot.tickets += 1;
    var minR = def.lv >= 35 ? 3 : def.lv >= 24 ? 2 : def.lv >= 10 ? 1 : 0;
    if (Math.random() < 0.5) {
      var tier = OMD.gacha.rollTierWeighted(minR, Math.random);
      var it = OMD.gacha.pickItem(tier, Math.random);
      loot.itemIds.push({ id: it.id, source: 'boss' });
    }
    if (Math.random() < 0.01) {
      var st = OMD.gacha.rollTierWeighted(4, Math.random);
      var sit = OMD.gacha.pickItem(st, Math.random);
      loot.itemIds.push({ id: sit.id, source: 'special' });
      loot.specials.push('✨ 특별 보상! ' + sit.name);
    }
    if (def.petId) {
      var rec = state.dungeons[def.id];
      var first = !rec || !rec.firstClearAt;
      if (first || Math.random() < 0.08) loot.petIds.push(def.petId);
      if (first && def.firstClear) loot.firstClear = def.firstClear;
    }
    if (def.isEvent && def.points) loot.points += def.points.boss;
  }

  function victory() {
    run.phase = 'victory';
    run.pendingClear = null;
    var state = OMD.game.state, def = run.def, loot = run.loot;
    var bonusPct = Math.min(50, (state.streak || 0) * 10);
    var bonusMult = 1 + bonusPct / 100;
    loot.gold = Math.round(loot.gold * bonusMult);
    loot.gems = Math.round(loot.gems * bonusMult);
    state.streak = (state.streak || 0) + 1;
    state.bestStreak = Math.max(state.bestStreak || 0, state.streak);
    state.stats.totalClears = (state.stats.totalClears || 0) + 1;
    state.stats.bosses = (state.stats.bosses || 0) + 1;
    state.stats.kills = (state.stats.kills || 0) + run.kills;
    var rec = state.dungeons[def.id] || { clears: 0, bestFloor: 0, firstClearAt: null };
    rec.clears = (rec.clears || 0) + 1;
    rec.bestFloor = Math.max(rec.bestFloor || 0, def.floors);
    if (loot.firstClear) rec.firstClearAt = Date.now();
    state.dungeons[def.id] = rec;
    OMD.core.dailyAdd(state, 'clear', 1);
    OMD.core.dailyAdd(state, 'boss', 1);

    var lines = [];
    lines.push('골드 +' + loot.gold);
    state.gold += loot.gold;
    state.stats.totalGold = (state.stats.totalGold || 0) + loot.gold;
    if (loot.gems) { state.gems += loot.gems; lines.push('보석 +' + loot.gems); }
    if (loot.mats) { state.mats += loot.mats; lines.push('강화석 +' + loot.mats); }
    if (loot.tickets) { state.tickets += loot.tickets; lines.push('가챠 티켓 +' + loot.tickets); }
    var itemsOut = [];
    loot.itemIds.forEach(function (entry) {
      var gr = OMD.core.grantItem(state, entry.id);
      if (gr) {
        itemsOut.push({ item: gr.item, isNew: gr.isNew, converted: gr.converted, source: entry.source });
        lines.push((entry.source === 'special' ? '✨ ' : '') + '[' + D.RARITIES[gr.item.rarity].name + '] ' + gr.item.name + (gr.isNew ? ' 획득!' : ' (중복 → 강화석 +' + gr.converted.mats + ')'));
      }
    });
    loot.petIds.forEach(function (pid) {
      var gp = OMD.core.grantItem(state, pid);
      if (gp) {
        itemsOut.push({ item: gp.item, isNew: gp.isNew, converted: gp.converted, source: 'pet' });
        lines.push('펫 [' + gp.item.name + ']' + (gp.isNew ? ' 획득!' : ' (중복 → 강화석 +' + gp.converted.mats + ')'));
      }
    });
    if (loot.firstClear) {
      if (loot.firstClear.gems) { state.gems += loot.firstClear.gems; lines.push('첫 클리어 보너스 · 보석 +' + loot.firstClear.gems); }
      if (loot.firstClear.mats) { state.mats += loot.firstClear.mats; lines.push('첫 클리어 보너스 · 강화석 +' + loot.firstClear.mats); }
    }
    if (def.isWeekly) {
      if (!state.weekly.rewardClaimed) {
        state.weekly.rewardClaimed = true;
        var wr = def.weeklyReward;
        var wres = OMD.core.applyReward(state, { gems: wr.gems, tickets: wr.tickets, mats: wr.mats, itemMinRarity: wr.minRarity });
        lines.push('주간 보상 획득!');
        wres.lines.forEach(function (l) { lines.push(' · ' + l); });
        wres.items.forEach(function (i) { itemsOut.push(i); });
      }
      state.weekly.clears = (state.weekly.clears || 0) + 1;
      state.weekly.bestFloor = Math.max(state.weekly.bestFloor || 0, def.floors);
    }
    if (def.isEvent) {
      state.event.points = (state.event.points || 0) + loot.points;
      state.event.runs = (state.event.runs || 0) + 1;
      if (!state.event.firstClearAt) state.event.firstClearAt = Date.now();
      if (loot.points) lines.push('별조각 +' + loot.points + ' (누적 ' + state.event.points + ')');
    }
    var ups = OMD.core.gainExp(state, run.pendingExp);
    lines.push('경험치 +' + run.pendingExp);
    if (ups > 0) lines.push('레벨 업! Lv ' + state.level);
    OMD.save.saveState(state, true);
    run.result = { lines: lines.slice(), items: itemsOut, bonusPct: bonusPct, ups: ups, kind: 'victory', specials: loot.specials.slice() };
    OMD.audio.sfx('victory');
    showResultPanel('victory');
  }

  function defeat() {
    if (!run || run.phase === 'defeat' || run.phase === 'victory') return;
    if (run.isEndless) { finishEndless('defeat'); return; }
    run.phase = 'defeat';
    run.pendingClear = null;
    var state = OMD.game.state, def = run.def, loot = run.loot;
    var gold = Math.floor(loot.gold * 0.5), gems = Math.floor(loot.gems * 0.5), mats = Math.floor(loot.mats * 0.5), tickets = Math.floor(loot.tickets * 0.5);
    var points = Math.floor((loot.points || 0) * 0.5);
    var lines = [];
    if (gold) { state.gold += gold; state.stats.totalGold = (state.stats.totalGold || 0) + gold; lines.push('골드 +' + gold + ' (50%)'); }
    if (gems) { state.gems += gems; lines.push('보석 +' + gems + ' (50%)'); }
    if (mats) { state.mats += mats; lines.push('강화석 +' + mats + ' (50%)'); }
    if (tickets) { state.tickets += tickets; lines.push('가챠 티켓 +' + tickets); }
    var itemsOut = [];
    loot.itemIds.forEach(function (entry) {
      var gr = OMD.core.grantItem(state, entry.id);
      if (gr) {
        itemsOut.push({ item: gr.item, isNew: gr.isNew, converted: gr.converted, source: entry.source });
        lines.push('[' + D.RARITIES[gr.item.rarity].name + '] ' + gr.item.name + (gr.isNew ? ' 획득!' : ' (중복 → 강화석 +' + gr.converted.mats + ')'));
      }
    });
    if (def.isEvent && points) { state.event.points = (state.event.points || 0) + points; lines.push('별조각 +' + points); }
    state.streak = 0;
    state.stats.kills = (state.stats.kills || 0) + run.kills;
    var ups = OMD.core.gainExp(state, run.pendingExp);
    lines.push('경험치 +' + run.pendingExp);
    if (ups > 0) lines.push('레벨 업! Lv ' + state.level);
    OMD.save.saveState(state, true);
    run.result = { lines: lines, items: itemsOut, bonusPct: 0, ups: ups, kind: 'defeat' };
    OMD.audio.sfx('defeat');
    showResultPanel('defeat');
  }

  /* ============ 패널 (DOM) ============ */
  function panelEl() { return document.getElementById('battleOverlayPanel'); }
  function hidePanel() {
    var el = panelEl();
    if (el) { el.classList.add('hidden'); el.innerHTML = ''; }
  }
  function openPanel(html) {
    var el = panelEl();
    if (!el) return;
    el.innerHTML = html;
    el.classList.remove('hidden');
    OMD.render.paintIcons(el);
  }
  function floorLabel(f) {
    if (f.type === 'boss') return 'BOSS';
    if (f.type === 'midboss') return '중간 보스';
    if (f.type === 'elite') return '엘리트';
    if (f.type === 'treasure') return '보물방';
    if (f.type === 'event') return '이벤트';
    return '일반';
  }
  function showClearPanel(lines) {
    var f = run.floors[run.floor - 1];
    var html = '<div class="bp-card bp-clear">';
    if (run.isEndless) {
      var st = run.endless.stage;
      html += '<div class="bp-kicker">∞ ENDLESS · STAGE ' + st + ' WAVE CLEAR</div>';
      html += '<div class="bp-title">STAGE ' + st + ' 웨이브 돌파!</div>';
      html += '<div class="bp-sub">다음은 BOSS · ' + esc(run.endless.tier.title + ' ' + run.endless.tier.name) + ' · 타이밍 ×' + run.endless.timing.speedMult.toFixed(2) + '</div>';
      html += '<div class="bp-lines">' + lines.map(function (l) { return '<div class="bp-line">' + esc(l) + '</div>'; }).join('') + '</div>';
      html += '<button class="btn btn-primary bp-btn" data-act="next">BOSS 도전 ▶</button>';
      html += '<button class="btn ghost bp-btn-second" data-act="endlessQuit">여기서 마치기</button>';
      html += '</div>';
      openPanel(html);
      return;
    }
    html += '<div class="bp-kicker">' + floorLabel(f) + ' 클리어</div>';
    html += '<div class="bp-title">' + run.floor + '층 돌파!</div>';
    html += '<div class="bp-sub">' + run.def.name + ' · ' + run.floor + ' / ' + run.floors.length + '층</div>';
    html += '<div class="bp-lines">' + lines.map(function (l) { return '<div class="bp-line">' + l + '</div>'; }).join('') + '</div>';
    html += '<button class="btn btn-primary bp-btn" data-act="next">다음 층으로 ▶</button>';
    html += '</div>';
    openPanel(html);
  }
  function showEndlessClearPanel(stage, lines, isNewBest, best) {
    var next = D.endlessTiming(stage + 1);
    var html = '<div class="bp-card bp-clear bp-endless-clear">';
    html += '<div class="bp-kicker">∞ ENDLESS · STAGE ' + stage + ' CLEAR</div>';
    html += '<div class="bp-title">STAGE ' + stage + ' 돌파!</div>';
    html += '<div class="bp-sub">' + esc(run.endless.tier.title + ' ' + run.endless.tier.name) + ' 격파! · 다음 STAGE ' + (stage + 1) + ' 타이밍 ×' + next.speedMult.toFixed(2) + '</div>';
    if (isNewBest) html += '<div class="bp-streak">✦ NEW BEST · 최고 ' + best + '단계!</div>';
    else html += '<div class="bp-sub">최고 기록 ' + best + '단계</div>';
    html += '<div class="bp-lines">' + lines.map(function (l) { return '<div class="bp-line highlight">' + esc(l) + '</div>'; }).join('') + '</div>';
    html += '<button class="btn btn-primary bp-btn" data-act="next">STAGE ' + (stage + 1) + ' 도전 ▶</button>';
    html += '<button class="btn ghost bp-btn-second" data-act="endlessQuit">여기서 마치기</button>';
    html += '</div>';
    openPanel(html);
  }
  function showTreasurePanel() {
    var t = run.treasure;
    var html = '<div class="bp-card bp-treasure">';
    html += '<div class="bp-kicker">보물방</div>';
    html += '<div class="bp-title">숨겨진 보물 상자</div>';
    if (t.picked < 0) {
      html += '<div class="bp-sub">세 개의 상자 중 하나를 골라라!</div>';
      html += '<div class="bp-chests">';
      for (var i = 0; i < 3; i++) {
        html += '<button class="bp-chest" data-act="treasure" data-i="' + i + '"><span class="bp-chest-glyph">' + (i === 0 ? '❖' : i === 1 ? '✦' : '❂') + '</span><span>상자 ' + (i + 1) + '</span></button>';
      }
      html += '</div>';
    } else {
      var rw = t.rewards[t.picked];
      html += '<div class="bp-chest-open">상자를 열었다!</div>';
      html += '<div class="bp-lines">' + t.lines.map(function (l) { return '<div class="bp-line highlight">' + l + '</div>'; }).join('') + '</div>';
      html += '<button class="btn btn-primary bp-btn" data-act="next">계속 ▶</button>';
    }
    html += '</div>';
    openPanel(html);
  }
  function showEventPanel() {
    var ed = run.eventData;
    var html = '<div class="bp-card bp-event">';
    if (ed.kind === 'spring') {
      html += '<div class="bp-kicker">이벤트 방</div><div class="bp-title">고대의 샘</div>';
      if (!ed.done) {
        html += '<div class="bp-sub">은은한 빛이 감도는 샘물이 보인다. 무엇을 하시겠습니까?</div>';
        html += '<div class="bp-choices">';
        html += '<button class="btn btn-choice" data-act="event" data-opt="heal"><b>샘물을 마신다</b><span>생명력 35% 회복</span></button>';
        html += '<button class="btn btn-choice" data-act="event" data-opt="bless"><b>축복을 받는다</b><span>이번 던전 공격력 +15%</span></button>';
        html += '</div>';
      } else {
        html += '<div class="bp-lines"><div class="bp-line highlight">' + ed.result + '</div></div>';
        html += '<button class="btn btn-primary bp-btn" data-act="next">계속 ▶</button>';
      }
    } else {
      html += '<div class="bp-kicker">이벤트 방</div><div class="bp-title">떠돌이 상인</div>';
      if (!ed.done) {
        html += '<div class="bp-sub">어디선가 나타난 상인이 물건을 내민다.</div>';
        html += '<div class="bp-choices">';
        html += '<button class="btn btn-choice" data-act="event" data-opt="potion"><b>회복의 물약</b><span>생명력 40% 회복 · 골드 150</span></button>';
        html += '<button class="btn btn-choice" data-act="event" data-opt="mats"><b>강화석 5개</b><span>강화석 +5 · 골드 200</span></button>';
        html += '<button class="btn btn-choice ghost" data-act="event" data-opt="skip"><b>그냥 지나간다</b><span>아무 일도 일어나지 않는다</span></button>';
        html += '</div>';
      } else {
        html += '<div class="bp-lines"><div class="bp-line highlight">' + ed.result + '</div></div>';
        html += '<button class="btn btn-primary bp-btn" data-act="next">계속 ▶</button>';
      }
    }
    html += '</div>';
    openPanel(html);
  }
  function showAbandonConfirm() {
    if (run && run.isEndless) {
      openPanel('<div class="bp-card bp-abandon"><div class="bp-title">무한 모드를 포기할까요?</div><div class="bp-sub">지금까지 모은 보상과 도달 기록은 <b>그대로</b> 챙겨 떠납니다.</div><div class="bp-choices row"><button class="btn btn-choice ghost" data-act="abandonCancel"><b>계속 싸운다</b></button><button class="btn btn-choice danger" data-act="abandonConfirm"><b>포기한다</b></button></div></div>');
      return;
    }
    openPanel('<div class="bp-card bp-abandon"><div class="bp-title">던전을 포기할까요?</div><div class="bp-sub">지금까지 모은 보상의 <b>절반</b>만 챙겨 떠납니다.</div><div class="bp-choices row"><button class="btn btn-choice ghost" data-act="abandonCancel"><b>계속 싸운다</b></button><button class="btn btn-choice danger" data-act="abandonConfirm"><b>포기한다</b></button></div></div>');
  }
  function showResultPanel(kind) {
    var res = run.result;
    if (kind === 'endless') {
      var html = '<div class="bp-card bp-result bp-endless ' + (res.reason === 'defeat' ? 'is-defeat' : 'is-victory') + '">';
      html += '<div class="bp-kicker">∞ ENDLESS MODE</div>';
      html += '<div class="bp-title">' + (res.reason === 'defeat' ? 'STAGE ' + res.reached + '에서 쓰러졌다…' : '무한 모드 도전 완료!') + '</div>';
      if (res.isNewBest) html += '<div class="bp-streak">✦ NEW BEST · 최고 ' + res.best + '단계 달성!</div>';
      else html += '<div class="bp-sub">최고 기록 ' + res.best + '단계 · 이번 도달 STAGE ' + res.reached + '</div>';
      html += '<div class="endless-stats">';
      html += '<div class="es-cell"><span>도달 단계</span><b>STAGE ' + res.reached + '</b></div>';
      html += '<div class="es-cell"><span>돌파한 단계</span><b>' + res.cleared + '단계</b></div>';
      html += '<div class="es-cell"><span>처치 수</span><b>' + res.kills + '</b></div>';
      html += '<div class="es-cell"><span>최대 콤보</span><b>' + res.maxCombo + '</b></div>';
      html += '</div>';
      html += '<div class="bp-reward-box">';
      if (res.items && res.items.length) {
        html += '<div class="bp-item-row">';
        res.items.forEach(function (it) {
          html += '<div class="bp-item"><canvas data-ic="item:' + it.item.id + '" data-s="44"></canvas><div class="bp-item-meta"><div class="bp-item-name">' + it.item.name + '</div><div class="bp-item-tag" style="color:' + D.RARITIES[it.item.rarity].color + '">' + D.RARITIES[it.item.rarity].name + (it.isNew ? ' · NEW' : '') + '</div></div></div>';
        });
        html += '</div>';
      }
      html += '<div class="bp-lines">' + res.lines.map(function (l) { return '<div class="bp-line">' + esc(l) + '</div>'; }).join('') + '</div>';
      html += '</div>';
      html += '<div class="bp-choices row">';
      html += '<button class="btn btn-primary" data-act="restart">한 번 더! ⚔</button>';
      html += '<button class="btn ghost" data-act="exit">나가기</button>';
      html += '</div></div>';
      openPanel(html);
      return;
    }
    html = '<div class="bp-card bp-result ' + (kind === 'victory' ? 'is-victory' : 'is-defeat') + '">';
    if (kind === 'victory') {
      html += '<div class="bp-burst">✦</div><div class="bp-kicker">DUNGEON CLEAR</div>';
      html += '<div class="bp-title">' + run.def.name + ' 클리어!</div>';
      if (res.bonusPct > 0) html += '<div class="bp-streak">연속 클리어 ' + (OMD.game.state.streak) + '회 · 보상 +' + res.bonusPct + '%</div>';
      else html += '<div class="bp-sub">연속 클리어 보너스: 다음 클리어부터 +10%</div>';
    } else {
      html += '<div class="bp-kicker">DEFEAT</div><div class="bp-title">던전에서 쓰러졌다…</div>';
      html += '<div class="bp-sub">모은 보상의 일부를 챙겨 돌아왔다.</div>';
    }
    html += '<div class="bp-reward-box">';
    if (res.items && res.items.length) {
      html += '<div class="bp-item-row">';
      res.items.forEach(function (it) {
        html += '<div class="bp-item"><canvas data-ic="item:' + it.item.id + '" data-s="44"></canvas><div class="bp-item-meta"><div class="bp-item-name">' + it.item.name + '</div><div class="bp-item-tag" style="color:' + D.RARITIES[it.item.rarity].color + '">' + D.RARITIES[it.item.rarity].name + (it.isNew ? ' · NEW' : '') + '</div></div></div>';
      });
      html += '</div>';
    }
    html += '<div class="bp-lines">' + res.lines.map(function (l) { return '<div class="bp-line">' + l + '</div>'; }).join('') + '</div>';
    html += '</div>';
    html += '<div class="bp-choices row">';
    html += '<button class="btn btn-primary" data-act="restart">한 번 더! ⚔</button>';
    html += '<button class="btn ghost" data-act="exit">나가기</button>';
    html += '</div></div>';
    openPanel(html);
  }

  function onPanelClick(ev) {
    var btn = ev.target.closest ? ev.target.closest('[data-act]') : null;
    if (!btn) return;
    var act = btn.getAttribute('data-act');
    OMD.audio.sfx('click');
    if (act === 'next') { hidePanel(); advance(); }
    else if (act === 'treasure') { chooseTreasure(parseInt(btn.getAttribute('data-i'), 10)); }
    else if (act === 'event') { chooseEvent(btn.getAttribute('data-opt')); }
    else if (act === 'restart') { restart(); }
    else if (act === 'exit') { exitToMenu(); }
    else if (act === 'abandonConfirm') { hidePanel(); defeat(); }
    else if (act === 'abandonCancel') { hidePanel(); }
    else if (act === 'endlessQuit') { hidePanel(); finishEndless('quit'); }
  }

  /* ============ 입력 헬퍼 (터치·포인터 — 단위 테스트 공유) ============ */
  function nowMs() { return (window.performance && performance.now) ? performance.now() : Date.now(); }
  /* 버튼 입력: pointerdown(누름)에서 1회 처리하고, 같은 탭에서 뒤따라오는 합성 click은 한 번 건너뛴다.
     키보드(Enter/Space)·구형 브라우저의 click만 있으면 click 폴백으로 처리한다. */
  function makePressClickDeduper(releaseDelayMs) {
    var delay = (releaseDelayMs === undefined) ? 450 : releaseDelayMs;
    var armed = false, skipUntil = -1;
    return {
      down: function () { armed = true; skipUntil = Infinity; return true; },
      up: function (now) { if (armed && skipUntil === Infinity) skipUntil = (now || 0) + delay; },
      cancel: function () { armed = false; skipUntil = -1; },
      click: function (now) {
        now = now || 0;
        if (armed && now <= skipUntil) { armed = false; skipUntil = -1; return false; }
        armed = false; skipUntil = -1;
        return true;
      }
    };
  }
  /* 전투 필드 탭이 컨트롤(버튼·스킬 줄·패널)에 닿은 것인지 — 컨트롤은 자기 핸들러만 타야 한다 */
  function isBattleControlTarget(target) {
    if (!target || !target.closest) return false;
    return !!target.closest('button, [data-act], .battle-actions, .battle-panel, #battleOverlayPanel');
  }
  /* 터치 입력 연결: PointerEvent가 있으면 pointerdown 하나로 통일(터치·펜·마우스),
     없으면 touchstart + mousedown 폴백 (touchstart 뒤 합성 mousedown은 무시) */
  function bindPress(el, handler) {
    if (!el) return;
    if (window.PointerEvent) {
      el.addEventListener('pointerdown', function (ev) {
        if (ev.pointerType === 'mouse' && ev.button !== 0) return;
        if (ev.isPrimary === false) return;
        handler(ev);
      });
    } else {
      var lastTouch = -1e9;
      el.addEventListener('touchstart', function (ev) { lastTouch = nowMs(); handler(ev); }, { passive: false });
      el.addEventListener('mousedown', function (ev) {
        if (ev.button !== 0) return;
        if (nowMs() - lastTouch < 800) return;
        handler(ev);
      });
    }
  }

  function pressParryButton(parBtn) {
    if (!run || run.phase !== 'battle') return;
    var r = tapParry();
    if (!r.ok) {
      OMD.audio.sfx('error');
      parBtn.classList.remove('deny');
      void parBtn.offsetWidth;
      parBtn.classList.add('deny');
      setTimeout(function () { parBtn.classList.remove('deny'); }, 170);
    }
    syncHud(true);
  }

  function init() {
    if (panelBound) return;
    var el = panelEl();
    if (el) el.addEventListener('click', onPanelClick);
    var ab = document.getElementById('btnAbandon');
    if (ab) ab.addEventListener('click', function () { if (run && (run.phase === 'battle')) { OMD.audio.sfx('click'); showAbandonConfirm(); } });
    var sp = document.getElementById('btnSpeed');
    if (sp) sp.addEventListener('click', function () { cycleSpeed(); });
    var sk = document.getElementById('btSkills');
    if (sk) sk.addEventListener('click', function (ev) {
      var b = ev.target.closest ? ev.target.closest('[data-skill]') : null;
      if (!b) return;
      var r = useSkill(b.getAttribute('data-skill'));
      if (r && r.ok) { OMD.audio.sfx('click'); } else if (r && r.reason === '쿨타임 중입니다.') { OMD.audio.sfx('error'); }
      syncHud(true);
    });
    window.addEventListener('resize', function () { if (run) resize(); });
    // 체력 포션 버튼 (전투 중 즉시 사용 · 풀피/0개면 안내만)
    var potBtn = document.getElementById('btPotion');
    if (potBtn) potBtn.addEventListener('click', function () {
      if (!run || run.phase !== 'battle') return;
      var r = usePotion();
      if (!r.ok) {
        if (r.reason === 'full') OMD.ui.toast('체력이 이미 가득 찼습니다.', '', 1300);
        else if (r.reason === 'no_potions') OMD.ui.toast('체력 포션이 없습니다. 상점에서 구매하세요.', 'bad', 1500);
        if (r.reason === 'full' || r.reason === 'no_potions') OMD.audio.sfx('error');
      } else {
        OMD.audio.sfx('click');
      }
      syncHud(true);
    });
    // 패링 버튼: 손가락이 '닿는 순간'(pointerdown)에 바로 판정 — 손을 뗄 때(click)까지 기다리지 않는다.
    // 같은 탭에서 뒤따라오는 click은 한 번만 건너뛰어 이중 발동을 막고, 키보드/구형 브라우저는 click 폴백.
    var parBtn = document.getElementById('btParry');
    if (parBtn) {
      var parDedup = makePressClickDeduper(700);
      var parryPress = function (ev) {
        if (!run || run.phase !== 'battle') return;
        if (ev && ev.cancelable && ev.preventDefault) ev.preventDefault();
        if (OMD.audio && OMD.audio.unlock) OMD.audio.unlock();
        pressParryButton(parBtn);
      };
      bindPress(parBtn, function (ev) { parDedup.down(); parryPress(ev); });
      var parRelease = function () { parDedup.up(nowMs()); };
      parBtn.addEventListener('pointerup', parRelease);
      parBtn.addEventListener('pointercancel', function () { parDedup.cancel(); });
      parBtn.addEventListener('touchend', parRelease, { passive: true });
      parBtn.addEventListener('touchcancel', function () { parDedup.cancel(); }, { passive: true });
      parBtn.addEventListener('mouseup', parRelease);
      parBtn.addEventListener('click', function () {
        if (!parDedup.click(nowMs())) return; // 방금 누름에서 이미 처리됨
        if (!run || run.phase !== 'battle') return;
        if (OMD.audio && OMD.audio.unlock) OMD.audio.unlock();
        pressParryButton(parBtn);
      });
    }
    // 전투 필드 전체(캔버스·타이밍 바·적 HUD 등) → 패링 텔레그래프 중이면 패링, 아니면 타이밍 공격
    // (버튼·스킬 줄·패널은 각자 핸들러가 처리하므로 제외)
    var btlEl = document.getElementById('battle');
    if (btlEl) bindPress(btlEl, function (ev) {
      if (!run || run.phase !== 'battle') return;
      if (isBattleControlTarget(ev.target)) return;
      if (ev && ev.cancelable && ev.preventDefault) ev.preventDefault();
      if (OMD.audio && OMD.audio.unlock) OMD.audio.unlock();
      if (run.parry && run.parry.active) tapParry(); else tapAttack();
      syncHud(true);
    });
    window.addEventListener('keydown', function (ev) {
      var isSpace = ev.code === 'Space' || ev.key === ' ';
      var isShift = ev.code === 'ShiftLeft' || ev.code === 'ShiftRight' || ev.key === 'Shift';
      if (!isSpace && !isShift) return;
      if (!run || run.phase !== 'battle') return;
      var tag = (ev.target && ev.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (ev.preventDefault) ev.preventDefault();
      if (ev.repeat) return;
      if (isShift) tapParry();
      else if (run.parry && run.parry.active) tapParry();
      else tapAttack();
      syncHud(true);
    });
    panelBound = true;
  }

  function cycleSpeed() {
    if (!run) return;
    run.speed = run.speed === 1 ? 2 : run.speed === 2 ? 3 : 1;
    OMD.audio.sfx('tab');
    var sp = document.getElementById('btnSpeed');
    if (sp) sp.textContent = '×' + run.speed;
  }
  function setSpeed(n) {
    if (!run) return;
    run.speed = Math.max(0.25, Math.min(12, n));
    var sp = document.getElementById('btnSpeed');
    if (sp) sp.textContent = '×' + (Math.round(run.speed * 100) / 100);
  }

  function advance() {
    if (!run) return;
    if (run.phase === 'victory' || run.phase === 'defeat') return;
    if (run.isEndless) {
      var nextN = run.floor + 1;
      if (nextN > run.floors.length) {
        var nextStage = Math.floor(run.floors.length / 2) + 1;
        run.floors = run.floors.concat(endlessStageFloors(nextStage));
      }
      startFloor(nextN);
      return;
    }
    if (run.floor >= run.floors.length) return;
    startFloor(run.floor + 1);
  }

  /* ============ 업데이트 ============ */
  function update(dt) {
    if (!run) return;
    var rawDt = Math.min(0.05, Math.max(0, dt));
    // 연출 모션 타이머(히어로·몬스터·예약 FX) — 실시간 기준, 히트스톱 중에도 흘러서 타격 순간에 맞물린다
    updateMotions(rawDt);
    // 적 공격 종료 후 0.4초 전환 대기 — 실시간 기준(히트스톱 중에도 흐른다 · ×3 배속에서도 0.4초 유지)
    if (run.turnGap > 0) run.turnGap = Math.max(0, run.turnGap - rawDt);
    // PERFECT 히트스톱 — 짧은 순간 프레임 정지
    if (run.hitstop > 0) { run.hitstop = Math.max(0, run.hitstop - rawDt); return; }
    var step = rawDt * run.speed;
    if (step <= 0) return;
    run.time += step;
    run.fx.update(step);
    if (run.comboPop > 0) run.comboPop = Math.max(0, run.comboPop - rawDt * 4);
    if (run.gradeFlash > 0) run.gradeFlash = Math.max(0, run.gradeFlash - rawDt * 3);
    if (run.healFlash > 0) run.healFlash = Math.max(0, run.healFlash - rawDt * 2.2);

    if (run.playerAnim.t > 0) {
      run.playerAnim.t -= step;
      if (run.playerAnim.t <= 0) { run.playerAnim.mode = 'idle'; run.playerAnim.t = 0; }
    }
    for (var si = 0; si < run.skills.length; si++) {
      var sk = run.skills[si];
      if (sk.cdLeft > 0) sk.cdLeft = Math.max(0, sk.cdLeft - step);
    }
    if (run.player.buffUntil && run.time >= run.player.buffUntil) { run.player.buffAtkPct = 0; run.player.buffUntil = 0; }
    for (var ei = 0; ei < run.enemies.length; ei++) {
      var e = run.enemies[ei];
      if (e.hitFlash > 0) e.hitFlash -= step;
      if (e.atkAnim > 0) e.atkAnim -= step;
      if (!e.alive && e.dyingT > 0 && !(e.deathHold > 0)) e.dyingT -= step;
    }
    if (run.banner) {
      run.banner.t -= step;
      if (run.banner.t <= 0) run.banner = null;
    }

    if (run.phase === 'battle') {
      run.battleTime += step;
      // 타이밍 게이지 — 실시간 기준(배속과 무관하게 조작 가능)
      var g = run.gauge;
      if (g.result) { g.resultT -= rawDt; if (g.resultT <= 0) g.result = null; }
      var pr = run.parry;
      if (pr.result) { pr.resultT -= rawDt; if (pr.resultT <= 0) pr.result = null; }
      if (run.potionCd > 0) run.potionCd = Math.max(0, run.potionCd - rawDt);
      // 기절 타이머는 패링 중에도 흐른다
      for (var si2 = 0; si2 < run.enemies.length; si2++) {
        var se = run.enemies[si2];
        if (se.alive && se.stun > 0) se.stun -= step;
      }
      if (pr.active) {
        // 패링 게이지 — 실시간(rawDt) 기준이라 ×3 배속에서도 같은 속도로 조작 가능 (무한 모드는 단계별 dur)
        if (pr.earlyT > 0) pr.earlyT = Math.max(0, pr.earlyT - rawDt);
        pr.pos += rawDt / (pr.dur || parryGaugeDur());
        if (pr.tickStage === 0 && pr.pos >= 0.5 - PARRY.guardHalf) { pr.tickStage = 1; OMD.audio.sfx('parryTick', 1); }
        if (pr.tickStage === 1 && pr.pos >= 0.5 - PARRY.perfectHalf) { pr.tickStage = 2; OMD.audio.sfx('parryTick', 2); }
        if (pr.pos >= 1) parryTimeout();
      } else if (run.turnGap > 0) {
        // 전환 대기 0.4초: 내 공격 게이지·적 공격 타이머 모두 멈춤 (늦은 탭/연타는 무시)
      } else {
        if (g.active) {
          g.pos += rawDt / (g.dur || atkGaugeDur());
          if (g.tickStage === 0 && g.pos >= 0.5 - TIMING.goodHalf) { g.tickStage = 1; OMD.audio.sfx('gaugeTick', 1); }
          if (g.tickStage === 1 && g.pos >= 0.5 - TIMING.perfectHalf) { g.tickStage = 2; OMD.audio.sfx('gaugeTick', 2); }
          if (g.pos >= 1) resolveTiming(1); // 끝까지 누르지 않으면 MISS
        } else if (currentTarget() && !run.pendingClear) {
          g.cd -= rawDt;
          if (g.cd <= 0) startGauge();
        }
        // 몬스터 공격 타이머 → 0 도달 시 즉시 공격 대신 패링 텔레그래프 시작
        var readyEnemy = null;
        for (var i = 0; i < run.enemies.length; i++) {
          var en = run.enemies[i];
          if (!en.alive || en.stun > 0) continue;
          en.atkTimer -= step;
          if (en.atkTimer <= 0 && !readyEnemy) { en.atkTimer = 0; readyEnemy = en; }
        }
        if (readyEnemy && run.phase === 'battle') startParryTelegraph(readyEnemy);
      }
      if (run.phase === 'battle' && run.pendingClear !== null && run.pendingClear !== undefined) {
        run.pendingClear -= step;
        if (run.pendingClear <= 0) floorClear();
      }
    }
  }

  /* ============ 렌더 (HD 2D 다크 판타지 파이프라인) ============ */
  function render() {
    if (!run || !ctx || !canvas) return;
    var w = run.view.w, h = run.view.h;
    var dpr = (canvas.width / Math.max(1, w)) || 1;
    var HD = OMD.hd;
    var TAU2 = Math.PI * 2;
    var time = run.time;

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'low';
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, w, h);

    // 1) 배경 — 실사 배경은 사전 베이크 캔버스 1회 blit + 횃불 글로우·소량 입자만
    HD.drawBackground(ctx, w, h, run.def.theme, time, {});

    var L = computeLayout();
    var shx = run.fx.shakeX, shy = run.fx.shakeY;
    ctx.save();
    ctx.translate(shx, shy);

    // 2) 플레이어 — 스프라이트 + 와인드업 → 런지(잔상) → 타격 홀드 → 스프링 복귀
    var px = L.playerX, gy = L.groundY, heroH = L.playerH;
    var heroScale = heroH / 54;
    var pAnim = run.playerAnim;
    var hm = run.heroMotion;
    var lungeDx;
    var tIdx = hm ? hm.targetIdx : -1;
    var tslot = (tIdx >= 0 && L.slots[tIdx]) ? L.slots[tIdx] : L.slots[0];
    if (tslot) {
      var stopCenter = tslot.x - tslot.size * 0.42 - heroH * 0.34 * 0.55;
      lungeDx = Math.max(22, stopCenter - px);
    } else lungeDx = w * 0.22;
    var pose = computeHeroPose(hm, heroH, lungeDx);
    var mode, frame;
    if (pose) { mode = pose.mode; frame = pose.frame; }
    else { mode = (pAnim.mode === 'attack' || pAnim.mode === 'skill') ? 'idle' : pAnim.mode; frame = 0; }

    // 발밑 그림자(프리베이크 소프트 섀도 블릿) + 영웅의 푸른 오라
    HD.drawShadow(ctx, px + (pose ? pose.dx * 0.85 : 0), gy + 2, heroH * 0.42, heroH * 0.42 * 0.30, 0.95);
    HD.drawGlow(ctx, px, gy - heroH * 0.15, heroH * 0.85, '#3f8fe0', 0.16);

    if (run.phase === 'defeat' || run.player.hp <= 0) {
      HD.drawSprite(ctx, HD.getHeroSprite('hurt', 0), px, gy, heroScale, { alpha: 0.42 });
    } else {
      var heroSpr = HD.getHeroSprite(mode, frame);
      // 잔상(애프터이미지) — 런지 궤적 뒤로 희미하게 남는 실루엣
      if (pose && pose.ghosts && pose.ghosts.length) {
        var gspr = HD.ghostSprite(heroSpr, pose.ghostCol);
        for (var gi = 0; gi < pose.ghosts.length; gi++) {
          var gh = pose.ghosts[gi];
          if (gh.alpha <= 0.01) continue;
          HD.drawSprite(ctx, gspr, px + gh.dx, gy + gh.dy, heroScale, { alpha: gh.alpha, rot: gh.rot, sx: gh.sx, sy: gh.sy, pivotY: pose.pivotY });
        }
      }
      if (pose) {
        // 피격 순간 붉은 실루엣 플래시
        if (pose.flash > 0.02) {
          var fspr = HD.ghostSprite(heroSpr, '#ff6a5a');
          HD.drawSprite(ctx, fspr, px + pose.dx, gy + pose.dy, heroScale, { alpha: Math.min(0.6, pose.flash * 0.6), rot: pose.rot, sx: pose.sx, sy: pose.sy, pivotY: pose.pivotY });
        }
        HD.drawSprite(ctx, heroSpr, px + pose.dx, gy + pose.dy, heroScale, { rot: pose.rot, sx: pose.sx, sy: pose.sy, pivotY: pose.pivotY });
        // 칼날 글린트 — 와인드업·스킬 채널 중 반짝임
        if (pose.glint > 0.05) {
          var gx2 = px + pose.dx + heroH * 0.30, gy2 = gy + pose.dy - heroH * 0.70;
          var gt = 0.55 + 0.45 * Math.sin(time * 42);
          var gl = pose.glint;
          HD.drawGlow(ctx, gx2, gy2, heroH * 0.18 * (0.7 + 0.3 * gt) * Math.min(1.6, gl), pose.ghostCol === '#ffd447' ? '#ffe066' : '#dff6ff', 0.55 * Math.min(1, gl));
          ctx.save();
          ctx.translate(gx2, gy2); ctx.rotate(time * 2.4);
          HD.starPath(ctx, 0, 0, heroH * 0.085 * Math.min(1.6, 0.7 + gl * 0.5) * (0.6 + 0.4 * gt), 0.24, 4, 0);
          ctx.fillStyle = '#ffffff'; ctx.fill();
          ctx.restore();
        }
      } else {
        // 대기 호흡
        var brH = Math.sin(time * 2.6);
        HD.drawSprite(ctx, heroSpr, px, gy, heroScale, { sx: 1 + brH * 0.006, sy: 1 + brH * 0.013 });
      }
    }
    // 회복 순간 플레이어 발밑 초록빛 링 (shadowBlur 없는 가벼운 스트로크)
    if (run.healFlash > 0) {
      var hf = Math.min(1, run.healFlash);
      var hrx = (1 - hf) * 46 + 18;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = hf * 0.85;
      ctx.strokeStyle = '#4dff88';
      ctx.lineWidth = 2.5 * hf + 1;
      ctx.beginPath(); ctx.ellipse(px, gy, hrx, hrx * 0.3, 0, 0, TAU2); ctx.stroke();
      ctx.restore();
      HD.drawGlow(ctx, px, gy - heroH * 0.5, heroH * 0.8, '#4dff88', hf * 0.22);
    }

    // 3) 몬스터 — 스프라이트 + 피격/패링 리코일 + 돌진 + 패링 경보 와인드업 + 피격 화이트 플래시
    for (var i = 0; i < run.enemies.length; i++) {
      var e = run.enemies[i];
      var slot = L.slots[i];
      if (!slot) continue;
      var isHeld = !e.alive && e.deathHold > 0;
      if (!e.alive && !isHeld && e.dyingT <= 0) continue;
      var M = OMD.DATA.MONSTERS[e.monsterId] || {};
      var hMul = e.kind === 'boss' ? 1.72 : e.kind === 'midboss' ? 1.48 : e.kind === 'elite' ? 1.2 : 1;
      if (M.big) hMul *= M.big;
      var wantH = slot.size * hMul;
      var frameIdx = Math.floor(time * 3 + i * 0.7) % 2;
      var evoTier = e.evoTier || 0;
      var sprA = HD.getMonsterSprite(e.monsterId, e.kind, frameIdx, evoTier);
      var nominal = sprA.nominalH || HD.monsterNominalHeight(e.kind);
      var sc = wantH / nominal;
      var wideBossShift = (run.enemies.length === 1 && sprA.real && (sprA.canvas.width / sprA.canvas.height) > 1.3) ? w * 0.09 : 0;

      var epose = computeEnemyPose(e, i, L, wantH, heroH, time);
      var baseX = slot.x - wideBossShift;
      var ex = baseX + epose.dx + epose.shakeX, ey = slot.groundY + epose.dy;
      var sprFullW = (sprA.canvas.width / sprA.res) * sc;
      var eMaxW = Math.min(baseX, w - baseX) * 2 * 1.14;
      if (sprFullW > eMaxW) sc *= eMaxW / sprFullW;

      // 발밑 그림자 (프리베이크 블릿)
      var shR = Math.max(16, wantH * 0.32);
      HD.drawShadow(ctx, ex, slot.groundY + 2, shR, shR * 0.30, 0.95);

      var by = 0; // 미니 HP 바 y (일반/정예/중간보스)
      if (!e.alive) {
        // 소멸: 위로 떠오르며 알파 페이드 + 백열 실루엣 + 빛 입자
        var dk = Math.max(0, e.dyingT / 0.55);
        var rise = (1 - dk) * wantH * 0.14;
        var al = Math.pow(Math.max(0, dk), 1.25);
        var dyy = ey - rise;
        HD.drawGlow(ctx, ex, dyy - wantH * 0.42, wantH * 0.62, '#ffe9a0', (1 - dk) * 0.5);
        HD.drawSprite(ctx, sprA, ex, dyy, sc, { alpha: al });
        if (dk > 0.3) {
          var wf = Math.min(1, (dk - 0.3) / 0.7);
          HD.drawSprite(ctx, HD.getMonsterSprite(e.monsterId, e.kind, 'flash', evoTier), ex, dyy, sc, { alpha: 0.7 * wf * Math.min(1, dk * 2) });
        }
        // 떠오르는 소멸 광점
        var dn = e.kind === 'normal' ? 5 : 9;
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        for (var dm = 0; dm < dn; dm++) {
          var dph = 1 - dk;
          var dmx = ex + (HD.hash(dm * 3.1 + i * 7.7) - 0.5) * wantH * 0.62;
          var dmy = dyy - wantH * 0.2 - dph * wantH * (0.7 + HD.hash(dm * 1.7) * 0.5);
          var drad = Math.max(2, wantH * 0.06 * (0.5 + HD.hash(dm * 2.3)) * (0.4 + dk));
          ctx.globalAlpha = Math.min(1, dk * 1.2);
          ctx.drawImage(HD.glowSprite(dm % 2 ? '#ffe9a0' : (M.c ? M.c[2] : '#ffffff')), dmx - drad, dmy - drad, drad * 2, drad * 2);
        }
        ctx.restore();
      } else {
        // 무한 모드 고티어 보스: 실시간 오라 링 · 번개 · 별빛 · 성스러운 불꽃
        if (evoTier >= 3 && HD.drawBossAura) HD.drawBossAura(ctx, ex, ey, wantH, evoTier, time);
        // 보스 체력 35% 이하 격노 오라
        if (e.kind === 'boss' && e.hp / e.maxHp < 0.35) {
          var enr = 0.5 + 0.5 * Math.sin(time * 5.2);
          HD.drawGlow(ctx, ex, ey - wantH * 0.45, wantH * 0.9, '#ff3a4d', 0.18 + 0.14 * enr);
        }
        // 패링 경보 와인드업: 붉은 기운이 차오르며 당겨서 웅크리고 떨 준비
        if (epose.charge > 0.02) {
          var cg = epose.charge;
          HD.drawGlow(ctx, ex + 2, ey - wantH * 0.46, wantH * (0.48 + 0.32 * cg), '#ff3a2d', 0.14 + 0.24 * cg * (0.75 + 0.25 * Math.sin(time * 24)));
          HD.drawGlow(ctx, ex + 6, ey - wantH * 0.62, wantH * 0.16, '#ffd447', 0.30 * cg);
        }
        // 대기 호흡 + 모션(리코일·돌진·와인드업)
        var brE = Math.sin(time * 3.0 + i * 1.4);
        var mOpt = { sx: epose.sx * (1 - brE * 0.007), sy: epose.sy * (1 + brE * 0.013), rot: epose.rot + (epose.charge > 0.02 ? Math.sin(time * 40 + i) * 0.02 * epose.charge : 0), pivotY: wantH * 0.22 };
        // 돌진 잔상
        if (epose.ghosts && epose.ghosts.length) {
          var eGhost = HD.ghostSprite(sprA, '#ff7a6a');
          for (var g2 = 0; g2 < epose.ghosts.length; g2++) {
            var eg = epose.ghosts[g2];
            if (eg.alpha <= 0.01) continue;
            HD.drawSprite(ctx, eGhost, baseX + eg.dx, slot.groundY + eg.dy, sc, { alpha: eg.alpha, rot: eg.rot, sx: eg.sx, sy: eg.sy, pivotY: wantH * 0.22 });
          }
        }
        HD.drawSprite(ctx, sprA, ex, ey, sc, mOpt);
        // 피격 화이트 플래시 (히트플래시 + 리코일 강도)
        var flashAmt = Math.max(e.hitFlash > 0 ? Math.min(1, e.hitFlash / 0.12) * 0.62 : 0, epose.flash * 0.55);
        if (flashAmt > 0.02) {
          HD.drawSprite(ctx, HD.getMonsterSprite(e.monsterId, e.kind, 'flash', evoTier), ex, ey, sc, { alpha: Math.min(1, flashAmt), rot: mOpt.rot, sx: mOpt.sx, sy: mOpt.sy, pivotY: wantH * 0.22 });
        }
      }

      // 미니 HP 바 (일반 몬스터) — 그라디언트/쉐도우 없는 단색 2겹
      if (e.alive || isHeld) {
        if (e.kind !== 'boss') {
          var eCount = run.enemies.length;
          var capW = eCount >= 3 ? 60 : eCount === 2 ? 84 : 150;
          var bw2 = Math.max(26, Math.min(Math.round(slot.size * 0.82), capW));
          var bh2 = 5;
          var bx = Math.max(4, Math.min(w - bw2 - 4, ex - bw2 / 2));
          by = slot.groundY - slot.size * (e.kind === 'normal' ? 1.12 : 1.5) - 18;
          var hpRatio = Math.max(0, Math.min(1, e.hp / e.maxHp));
          ctx.save();
          HD_rr(ctx, bx - 1.5, by - 1.5, bw2 + 3, bh2 + 3, (bh2 + 3) / 2);
          ctx.fillStyle = 'rgba(4,6,14,0.85)'; ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.32)'; ctx.lineWidth = 0.9; ctx.stroke();
          var fillW = Math.max(0, (bw2 - 1) * hpRatio);
          if (fillW > 0.5) {
            HD_rr(ctx, bx, by, fillW, bh2, bh2 / 2);
            ctx.fillStyle = e.kind === 'normal' ? '#ff5c6d' : '#ffb347'; ctx.fill();
            HD_rr(ctx, bx + 1, by + 0.7, Math.max(0, fillW - 2), bh2 * 0.38, bh2 * 0.2);
            ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fill();
          }
          ctx.restore();
        }
      }

      // 패링 텔레그래프: 적 머리 위 빛나는 ! 경보
      if (e.alive && run.parry && run.parry.active && run.parry.enemyIdx === i) {
        var alertY = e.kind === 'boss' ? Math.max(104, ey - wantH - 10) : (by ? by - 18 : slot.groundY - slot.size * 1.12 - 36);
        var pulse = 0.72 + 0.28 * Math.sin(time * 22);
        HD.drawGlow(ctx, ex, alertY, 30 * pulse, '#ff3b30', 0.8);
        var alertCol = (Math.floor(time * 14) & 1) === 0 ? '#ff6a5a' : '#ffd447';
        HD.drawText(ctx, '!', ex, alertY, { size: 34 + 5 * pulse, color: alertCol, outline: 'rgba(46,4,4,0.95)', glow: true, glowBlur: 16 });
      }
    }

    // 4) 전투 FX (파티클 · 초승달 슬래시 · 충격파 링 · 떠오르는 데미지 숫자 · 플래시 · 색수차 엣지)
    run.fx.draw(ctx);
    ctx.restore();

    // 5) 타이밍 게이지 · 패링 게이지 · 콤보 카운터
    if (run.phase === 'battle') {
      if (run.parry && run.parry.active) {
        HD.drawParryGauge(ctx, w, h, run.parry, { perfectHalf: PARRY.perfectHalf, guardHalf: PARRY.guardHalf, time: time, top: 68 });
      } else {
        HD.drawGauge(ctx, w, h, run.gauge, { perfectHalf: TIMING.perfectHalf, goodHalf: TIMING.goodHalf, time: time });
      }
    }
    HD.drawCombo(ctx, w, run.combo, { pop: run.comboPop });

    // 6) 시네마틱 비네트 (사전 베이크 캔버스 1회 blit)
    HD.drawVignette(ctx, w, h, 0.72);

    // 7) 보스 등장 배너 (세리프 타이포 + 금빛 글린트)
    if (run.banner) {
      var bp = 1 - run.banner.t / run.banner.dur;
      var ba = Math.min(1, run.banner.t * 2.2);
      ctx.save();
      ctx.globalAlpha = ba;
      var bandW = w * (0.26 + 0.68 * Math.min(1, bp * 3));
      var by3 = h * 0.19;
      var bg3 = ctx.createLinearGradient(w / 2 - bandW / 2, 0, w / 2 + bandW / 2, 0);
      bg3.addColorStop(0, 'rgba(4,4,12,0)'); bg3.addColorStop(0.24, 'rgba(4,4,12,0.74)'); bg3.addColorStop(0.76, 'rgba(4,4,12,0.74)'); bg3.addColorStop(1, 'rgba(4,4,12,0)');
      ctx.fillStyle = bg3; ctx.fillRect(w / 2 - bandW / 2, by3 - 22, bandW, 44);
      var lg3 = ctx.createLinearGradient(w / 2 - bandW / 2, 0, w / 2 + bandW / 2, 0);
      lg3.addColorStop(0, 'rgba(255,207,107,0)'); lg3.addColorStop(0.5, run.banner.color || '#ffcf6b'); lg3.addColorStop(1, 'rgba(255,207,107,0)');
      ctx.fillStyle = lg3; ctx.fillRect(w / 2 - bandW / 2, by3 - 22, bandW, 1.2); ctx.fillRect(w / 2 - bandW / 2, by3 + 20.8, bandW, 1.2);
      HD.drawText(ctx, run.banner.text, w / 2, by3, { size: 22, color: run.banner.color, outline: 'rgba(4,4,12,0.95)', glow: true, glowBlur: 16, maxWidth: w - 28 });
      ctx.restore();
    }
    ctx.restore();
  }
  function HD_rr(ctx, x, y, w, h, r) {
    r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  /* ============ HUD 동기화 (DOM 쓰기는 값이 실제로 바뀔 때만 — 매 프레임 스타일 재계산 방지) ============ */
  function setBar(fillEl, txtEl, cur, max, cache, key) {
    var pctW = Math.max(0, Math.min(100, (cur / max) * 100));
    var wTxt = (Math.round(pctW * 10) / 10) + '%';
    if (fillEl && (!cache || cache[key + 'w'] !== wTxt)) {
      if (cache) cache[key + 'w'] = wTxt;
      fillEl.style.width = wTxt;
    }
    var t = Math.max(0, Math.ceil(cur)) + ' / ' + Math.ceil(max);
    if (txtEl && (!cache || cache[key + 't'] !== t)) {
      if (cache) cache[key + 't'] = t;
      txtEl.textContent = t;
    }
  }
  function syncHud(force) {
    if (!run) return;
    if (!force) {
      hudTick++;
      if (hudTick % 4 !== 0) return;
    }
    var C = run._hud;
    if (!C || force) C = run._hud = {};
    var els = run._hudEls;
    if (!els) {
      els = run._hudEls = {
        pf: document.getElementById('btPlayerFill'), pt: document.getElementById('btPlayerHpText'), plv: document.getElementById('btPlayerLv'),
        en: document.getElementById('btEnemyName'), ek: document.getElementById('btEnemyKind'), ef: document.getElementById('btEnemyFill'), et: document.getElementById('btEnemyHpText'),
        dt: document.getElementById('btDungeon'), ft: document.getElementById('btFloor'), eb: document.getElementById('btEndlessBadge'),
        sk: document.getElementById('btSkills'), pb: document.getElementById('btPotion'), bc: document.getElementById('btPotionCount'), qb: document.getElementById('btParry')
      };
    }
    var p = run.player;
    setBar(els.pf, els.pt, p.hp, p.maxHp, C, 'php');
    var lv = OMD.game.state.level;
    if (els.plv && C.lv !== lv) { C.lv = lv; els.plv.textContent = lv; }
    var tgt = currentTarget() || run.enemies[0];
    if (tgt) {
      if (els.en && C.en !== tgt.name) { C.en = tgt.name; els.en.textContent = tgt.name; }
      if (els.ek) {
        var kindTxt = tgt.kind === 'boss' ? (tgt.evoTier ? 'BOSS · ' + tgt.tierTitle : 'BOSS') : tgt.kind === 'midboss' ? '중간 보스' : tgt.kind === 'elite' ? '엘리트' : '일반';
        var kindCls = 'kind-tag kind-' + tgt.kind + (tgt.evoTier ? ' kind-evo' + tgt.evoTier : '');
        if (C.ekText !== kindTxt) { C.ekText = kindTxt; els.ek.textContent = kindTxt; }
        if (C.ekCls !== kindCls) { C.ekCls = kindCls; els.ek.className = kindCls; }
      }
      setBar(els.ef, els.et, tgt.hp, tgt.maxHp, C, 'ehp');
    }
    var dName = run.isEndless ? '∞ 무한 모드' : run.def.name;
    if (els.dt && C.dt !== dName) { C.dt = dName; els.dt.textContent = dName; }
    var fName = run.isEndless ? ('STAGE ' + run.endless.stage) : (run.floor + ' / ' + run.floors.length + '층');
    if (els.ft && C.ft !== fName) { C.ft = fName; els.ft.textContent = fName; }
    // 무한 모드 배지: STAGE · 타이밍 배율 · 보스 티어
    var eb = els.eb;
    if (eb) {
      if (run.isEndless) {
        var es = run.endless.stage, tm = run.endless.timing, tr = run.endless.tier;
        var stepTxt = (run.floor % 2 === 1) ? '웨이브' : 'BOSS';
        var ebKey = es + '|' + tm.speedMult + '|' + tr.tier + '|' + stepTxt;
        if (run.endless.badgeKey !== ebKey) {
          run.endless.badgeKey = ebKey;
          eb.classList.remove('hidden');
          eb.innerHTML = '<span class="eb eb-stage">STAGE ' + es + ' · ' + stepTxt + '</span>' +
            '<span class="eb eb-speed">타이밍 ×' + tm.speedMult.toFixed(2) + '</span>' +
            '<span class="eb eb-tier" style="color:' + (tr.c[2] || '#ffcf6b') + '">' + esc(tr.title + ' ' + tr.name) + '</span>';
        }
      } else if (!eb.classList.contains('hidden')) {
        eb.classList.add('hidden'); eb.innerHTML = '';
      }
    }
    // 스킬 쿨타임 표시 (변경된 버튼만 갱신)
    var skWrap = els.sk;
    if (skWrap) {
      if (!els.skBtns || els.skBtnsWrap !== skWrap || els.skBtnCount !== skWrap.children.length) {
        els.skBtnsWrap = skWrap; els.skBtns = skWrap.querySelectorAll('[data-skill]'); els.skBtnCount = skWrap.children.length;
      }
      var btns = els.skBtns;
      for (var i = 0; i < btns.length; i++) {
        var id = btns[i].getAttribute('data-skill');
        var sk = null;
        for (var j = 0; j < run.skills.length; j++) if (run.skills[j].id === id) sk = run.skills[j];
        if (!sk) continue;
        var cdEl = btns[i].querySelector('.skill-cd');
        var ready = sk.cdLeft <= 0.001;
        var ck = 'sk_' + id;
        if (C[ck + 'r'] !== ready) {
          C[ck + 'r'] = ready;
          btns[i].classList.toggle('cooling', !ready);
          btns[i].classList.toggle('ready', ready);
        }
        if (cdEl) {
          var cdTxt = ready ? '' : (sk.cdLeft >= 1 ? Math.ceil(sk.cdLeft) + 's' : sk.cdLeft.toFixed(1));
          if (C[ck + 't'] !== cdTxt) { C[ck + 't'] = cdTxt; cdEl.textContent = cdTxt; }
        }
      }
    }
    // 체력 포션 버튼: 남은 개수 배지 · 풀피/0개 비활성 표시
    var pb = els.pb;
    if (pb) {
      var cnt = Math.max(0, Math.floor(run.potions || 0));
      if (els.bc && C.cnt !== cnt) { C.cnt = cnt; els.bc.textContent = '×' + cnt; }
      var isEmpty = cnt <= 0, isFull = p.hp >= p.maxHp;
      if (C.isEmpty !== isEmpty) { C.isEmpty = isEmpty; pb.classList.toggle('is-empty', isEmpty); }
      var fullCls = isFull && !isEmpty;
      if (C.isFull !== fullCls) { C.isFull = fullCls; pb.classList.toggle('is-full', fullCls); }
      var dis = (isEmpty || isFull) ? 'true' : 'false';
      if (C.pDis !== dis) { C.pDis = dis; pb.setAttribute('aria-disabled', dis); pb.title = isEmpty ? '체력 포션이 없습니다' : isFull ? '체력이 이미 가득 찼습니다' : '최대 체력 40% 회복'; }
    }
    // 패링 버튼: 적 공격 텔레그래프 중 강조
    var qb = els.qb;
    if (qb) {
      var pact = !!(run.parry && run.parry.active);
      if (C.pact !== pact) {
        C.pact = pact;
        qb.classList.toggle('active', pact);
        qb.setAttribute('aria-disabled', pact ? 'false' : 'true');
      }
    }
  }

  function getState() { return run; }
  function isActive() { return !!run; }

  OMD.battle = {
    init: init,
    start: start,
    restart: restart,
    exitToMenu: exitToMenu,
    advance: advance,
    chooseTreasure: chooseTreasure,
    chooseEvent: chooseEvent,
    useSkill: useSkill,
    update: update,
    render: render,
    resize: resize,
    syncHud: syncHud,
    cycleSpeed: cycleSpeed,
    setSpeed: setSpeed,
    getState: getState,
    isActive: isActive,
    getDungeonDef: getDungeonDef,
    dungeonUnlocked: dungeonUnlocked,
    allDungeonChips: allDungeonChips,
    isEventActive: isEventActive,
    defeat: defeat,
    tapAttack: tapAttack,
    tapParry: tapParry,
    usePotion: usePotion,
    TIMING: TIMING,
    KILL_HEAL_PCT: KILL_HEAL_PCT,
    POTION: POTION,
    PARRY: PARRY,
    judgeTiming: judgeTiming,
    nextCombo: nextCombo,
    timingMultiplier: timingMultiplier,
    applyKillHeal: applyKillHeal,
    calcTimingDamage: calcTimingDamage,
    applyPotion: applyPotion,
    judgeParry: judgeParry,
    applyParryToIncoming: applyParryToIncoming,
    calcParryCounter: calcParryCounter,
    _genFloors: genFloors,
    ENDLESS_RULES: ENDLESS_RULES,
    endlessStageFloors: endlessStageFloors,
    atkGaugeDur: atkGaugeDur,
    parryGaugeDur: parryGaugeDur,
    finishEndless: finishEndless,
    _makePressClickDeduper: makePressClickDeduper,
    _isBattleControlTarget: isBattleControlTarget,
    _motion: {
      HERO_MOTION: HERO_MOTION, MON_MOTION: MON_MOTION, WINDUP_FRAC: WINDUP_FRAC,
      computeHeroPose: computeHeroPose, computeEnemyPose: computeEnemyPose, hitRecoil: hitRecoil
    }
  };
})();
