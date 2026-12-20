/* ONE MORE DUNGEON — built-in unit tests / simulations (OMD.tests.run()) */
(function () {
  'use strict';
  window.OMD = window.OMD || {};
  var D = OMD.DATA;

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function run() {
    var results = [];
    function check(name, fn) {
      try {
        var r = fn();
        if (r === true || (r && r.pass)) results.push({ name: name, pass: true, detail: (r && r.detail) || '' });
        else results.push({ name: name, pass: false, detail: (r && r.detail) || 'failed' });
      } catch (e) {
        results.push({ name: name, pass: false, detail: 'error: ' + (e && e.message ? e.message : String(e)) });
      }
    }

    /* 1. 확률 가중치 합계 100.00% & 기대 수치 일치 */
    check('rates: weights sum to 1,000,000 and 100.00%', function () {
      var expected = [550000, 250000, 120000, 60000, 18000, 1800, 200];
      var sum = 0;
      for (var i = 0; i < D.RARITIES.length; i++) {
        if (D.RARITIES[i].weight !== expected[i]) return { pass: false, detail: 'weight mismatch at ' + i };
        sum += D.RARITIES[i].weight;
      }
      var table = OMD.gacha.rateTable();
      var pctSum = table.reduce(function (a, r) { return a + parseFloat(r.percent); }, 0);
      var pass = sum === 1000000 && Math.abs(pctSum - 100) < 1e-9;
      return { pass: pass, detail: 'sum=' + sum + ', percentSum=' + pctSum.toFixed(2) + '%, table=' + table.map(function (r) { return r.name + ' ' + r.percent + '%'; }).join(' / ') };
    });

    /* 2. 아이템 데이터 무결성 (70종, 등급별 10종, 유형별 2종) */
    check('items: 70 unique items, 10 per rarity, 2 per type', function () {
      var ids = {};
      var perRarity = {};
      var perRarityType = {};
      D.ITEMS.forEach(function (it) {
        if (ids[it.id]) throw new Error('duplicate id ' + it.id);
        ids[it.id] = true;
        perRarity[it.rarity] = (perRarity[it.rarity] || 0) + 1;
        var k = it.rarity + ':' + it.type;
        perRarityType[k] = (perRarityType[k] || 0) + 1;
      });
      var ok = D.ITEMS.length === 70;
      for (var r = 0; r < 7; r++) {
        if (perRarity[r] !== 10) ok = false;
        D.TYPE_ORDER.forEach(function (t) { if (perRarityType[r + ':' + t] !== 2) ok = false; });
      }
      return { pass: ok, detail: 'total=' + D.ITEMS.length + ', perRarity=' + JSON.stringify(perRarity) };
    });

    /* 3. 던전/몬스터/펫 참조 무결성 */
    check('data: dungeon monster/boss/pet references valid', function () {
      var errs = [];
      function chkMonster(id, ctx) { if (id && !D.MONSTERS[id]) errs.push(ctx + ' missing monster ' + id); }
      function chkPet(id, ctx) { if (id && !D.ITEM_MAP[id]) errs.push(ctx + ' missing pet ' + id); }
      D.DUNGEONS.forEach(function (d) {
        chkMonster(d.bossId, d.id); chkMonster(d.midBossId, d.id); chkMonster(d.eliteId, d.id);
        (d.normals || []).forEach(function (n) { chkMonster(n, d.id); });
        chkPet(d.petId, d.id);
        if (!D.ITEM_MAP[d.petId] || D.ITEM_MAP[d.petId].type !== 'pet') errs.push(d.id + ' petId is not a pet');
      });
      D.WEEKLY.bosses.forEach(function (b) { chkMonster(b, 'weekly'); });
      D.WEEKLY.midBossPool.forEach(function (b) { chkMonster(b, 'weekly'); });
      (D.WEEKLY.normals || []).forEach(function (n) { chkMonster(n, 'weekly'); });
      chkMonster(D.WEEKLY.eliteId, 'weekly');
      chkMonster(D.EVENT.dungeon.bossId, 'event'); chkMonster(D.EVENT.dungeon.midBossId, 'event'); chkMonster(D.EVENT.dungeon.eliteId, 'event');
      (D.EVENT.dungeon.normals || []).forEach(function (n) { chkMonster(n, 'event'); });
      chkPet(D.EVENT.dungeon.petId, 'event');
      D.EVENT.milestones.forEach(function (ms) { if (ms.reward.pet) chkPet(ms.reward.pet, 'event milestone'); });
      return { pass: errs.length === 0, detail: errs.length ? errs.join('; ') : 'all references valid' };
    });

    /* 4. 천장 확정 테스트: rng=0 (항상 최저 등급) 이어도 50/100/200/300회에 보장 */
    check('pity: 50 rare+, 100 epic+, 200 legend+, 300 mythic+ guaranteed', function () {
      var s = OMD.save.defaultState();
      s.tickets = 300;
      var zero = function () { return 0; };
      var got = {}; // pullNo -> rarity
      var forcedAt = {};
      for (var batch = 0; batch < 30; batch++) {
        var res = OMD.gacha.pull(s, 10, true, zero);
        if (!res.ok) return { pass: false, detail: 'pull failed: ' + res.reason };
        res.results.forEach(function (r, i) {
          var n = batch * 10 + i + 1;
          got[n] = r.tier;
          if (r.forced) forcedAt[n] = r.forced;
        });
      }
      var ok = got[50] >= 2 && got[100] >= 3 && got[200] >= 4 && got[300] >= 5;
      // 50회 이전에는(강제 없음) 모두 일반이어야 함
      for (var n = 1; n < 50; n++) if (got[n] !== 0) ok = false;
      return { pass: ok, detail: 'tier@50=' + got[50] + ', @100=' + got[100] + ', @200=' + got[200] + ', @300=' + got[300] + ', forced@50=' + forcedAt[50] + ', @100=' + forcedAt[100] + ', @200=' + forcedAt[200] + ', @300=' + forcedAt[300] };
    });

    /* 5. 천장 카운터 리셋 규칙 */
    check('pity: counters reset when equal-or-higher rarity obtained', function () {
      var pity = { rare: 49, epic: 49, legend: 49, mythic: 49 };
      // 50번째에 rare 확정 → 희귀 카운터만 0으로, 영웅/전설/신화는 50 유지
      var r = OMD.gacha.rollWithPity(pity, function () { return 0; });
      var ok1 = r.tier === 2 && r.forced === 'rare' && pity.rare === 0 && pity.epic === 50 && pity.legend === 50 && pity.mythic === 50;
      // 천장 무관하게 신화(5)를 뽑았다고 가정: 모든 카운터 리셋
      var p2 = { rare: 10, epic: 20, legend: 30, mythic: 40 };
      // minTier 없이 5 이상이 나오도록: rng가 신화 구간을 찍게
      D.PITY.forEach(function (p) { p2[p.key] = 0; });
      // 직접 rollWithPity 호출로는 등급 지정 불가 → 조건부 가중치 함수로 검증
      var tier = OMD.gacha.rollTierWeighted(5, function () { return 0; });
      return { pass: ok1 && tier === 5, detail: 'rare pity reset ok=' + ok1 + ', conditional minTier=5 roll=' + tier + ', counters=' + JSON.stringify(pity) };
    });

    /* 6. 기본 확률 몬테카를로 (3,000,000회, 천장 없음) */
    check('simulation: 3,000,000 base draws match exact rates', function () {
      var N = 3000000;
      var rng = mulberry32(20261218);
      var counts = OMD.gacha.simulateRaw(N, rng);
      var details = [];
      var ok = true;
      for (var i = 0; i < D.RARITIES.length; i++) {
        var exp = D.RARITIES[i].weight / D.TOTAL_WEIGHT * N;
        var dev = Math.abs(counts[i] - exp) / exp;
        var tol = exp >= 3000 ? 0.04 : 0.15;
        if (dev > tol) ok = false;
        details.push(D.RARITIES[i].name + ' ' + counts[i] + ' (기대 ' + Math.round(exp) + ', 오차 ' + (dev * 100).toFixed(2) + '%)');
      }
      return { pass: ok, detail: details.join(' | ') };
    });

    /* 7. 천장 포함 시뮬레이션 불변식: 카운터는 임계치에 도달한 채 남지 않는다 */
    check('pity simulation: 50,000 pulls keep pity invariants', function () {
      var rng = mulberry32(777);
      var pity = { rare: 0, epic: 0, legend: 0, mythic: 0 };
      var ok = true, forced = 0, rarePlus = 0;
      for (var i = 0; i < 50000; i++) {
        var r = OMD.gacha.rollWithPity(pity, rng);
        if (r.forced) forced++;
        if (r.tier >= 2) rarePlus++;
        if (pity.rare >= 50 || pity.epic >= 100 || pity.legend >= 200 || pity.mythic >= 300) { ok = false; break; }
      }
      return { pass: ok && forced > 0 && rarePlus > 0, detail: 'invariant=' + ok + ', forced=' + forced + ', rare+=' + rarePlus + ' (' + (rarePlus / 500).toFixed(2) + '%)' };
    });

    /* 8. 소환 비용/중복 변환/도감 자동등록 */
    check('gacha: cost, codex auto-register, duplicate → enhancement mats', function () {
      var s = OMD.save.defaultState();
      s.tickets = 1; s.gems = 100;
      var r1 = OMD.gacha.pull(s, 1, true, function () { return 0; });
      var costOk = r1.ok && s.tickets === 0 && s.gems === 100;
      var firstItem = r1.results[0].item;
      var autoCodex = !!s.codex[firstItem.id] && s.inventory.length === 1;
      // 같은 아이템 중복 지급 → 인벤토리 수 그대로, 강화석 증가
      var matsBefore = s.mats;
      var dup = OMD.core.grantItem(s, firstItem.id);
      var dupOk = !dup.isNew && dup.converted.mats === D.RARITIES[firstItem.rarity].mat && s.inventory.length === 1 && s.mats === matsBefore + dup.converted.mats && s.codex[firstItem.id].count === 2;
      // 보석 1회 비용 100 차감
      var r2 = OMD.gacha.pull(s, 1, false, function () { return 0; });
      var gemCostOk = r2.ok && s.gems === 0;
      // 보석 부족 실패
      var r3 = OMD.gacha.pull(s, 1, false, function () { return 0; });
      var failOk = !r3.ok;
      return { pass: costOk && autoCodex && dupOk && gemCostOk && failOk, detail: 'ticketCost=' + costOk + ', autoCodex=' + autoCodex + ', dup=' + dupOk + ' (+' + dup.converted.mats + '석), gemCost=' + gemCostOk + ', insufficientRejected=' + failOk };
    });

    /* 9. 장비 강화 · 스탯 · 합성 */
    check('equipment: enhance, equip stats, and synthesis', function () {
      var s = OMD.save.defaultState();
      var g1 = OMD.core.grantItem(s, 'w_rusty_dagger');
      var g2 = OMD.core.grantItem(s, 'a_leather_vest');
      var g3 = OMD.core.grantItem(s, 'w_old_axe');
      OMD.core.grantItem(s, 'r_copper_ring');
      var p0 = OMD.core.computeStats(s).power;
      OMD.core.equip(s, g1.inst.uid);
      var st1 = OMD.core.computeStats(s);
      var equipOk = st1.power > p0 && st1.atk > 14;
      s.gold = 100000; s.mats = 1000;
      var e = OMD.core.enhanceItem(s, g1.inst.uid);
      var st2 = OMD.core.computeStats(s);
      var enhOk = e.ok && g1.inst.enh === 1 && st2.atk > st1.atk && st1.atk === 26;
      // 합성: 미장착 같은 등급 2개
      var before = s.inventory.length;
      var syn = OMD.core.synthesize(s, g3.inst.uid, OMD.core.getInst(s, s.inventory.filter(function (x) { return x.id === 'r_copper_ring'; })[0].uid).uid);
      var synOk = syn.ok && syn.rarity === 1 && s.inventory.length >= before - 2;
      // 장착 중 아이템 합성 거부
      var synBad = OMD.core.synthesize(s, g1.inst.uid, g2.inst.uid);
      return { pass: equipOk && enhOk && synOk && !synBad.ok, detail: 'power ' + p0 + '→' + st1.power + '→' + st2.power + ', enh=' + e.enh + ', synth=' + (syn.ok ? '[' + D.RARITIES[syn.rarity].name + '] ' + syn.item.name : syn.reason) + ', equippedSynthRejected=' + !synBad.ok };
    });

    /* 10. 일일 미션 · 도감 보상 수령 (중복 수령 방지) */
    check('rewards: daily mission & codex reward claim once', function () {
      var s = OMD.save.defaultState();
      var before = OMD.core.claimMission(s, 'clear1');
      OMD.core.dailyAdd(s, 'clear', 1);
      var r1 = OMD.core.claimMission(s, 'clear1');
      var r2 = OMD.core.claimMission(s, 'clear1');
      var missOk = !before.ok && r1.ok && !r2.ok;
      OMD.core.grantItem(s, 'p_cave_rat');
      var c0 = OMD.core.claimCodexReward(s, 10);
      var extra = D.ITEMS.filter(function (x) { return x.id !== 'p_cave_rat'; }).slice(0, 9);
      for (var i = 0; i < extra.length; i++) OMD.core.grantItem(s, extra[i].id);
      var c1 = OMD.core.claimCodexReward(s, 10);
      var c2 = OMD.core.claimCodexReward(s, 10);
      return { pass: missOk && !c0.ok && c1.ok && !c2.ok, detail: 'mission before/ok/again=' + (!before.ok) + '/' + r1.ok + '/' + (!r2.ok) + ', codex=' + (!c0.ok) + '/' + c1.ok + '/' + (!c2.ok) };
    });

    /* 11. 레벨업 · 스킬 해금 */
    check('progression: exp level-up & skill unlock/upgrade', function () {
      var s = OMD.save.defaultState();
      var ups = OMD.core.gainExp(s, OMD.save.expNeeded(1) + 5);
      var lvOk = s.level === 2 && s.exp === 5 && ups === 1;
      var ups2 = OMD.core.gainExp(s, 5000);
      var skills = OMD.core.unlockedSkills(s).map(function (x) { return x.def.id; });
      var unlockOk = skills.indexOf('whirl') >= 0 && skills.indexOf('heal') >= 0;
      s.gold = 10000; s.mats = 100;
      var up = OMD.core.upgradeSkill(s, 'strike');
      var upOk = up.ok && s.skills.strike === 2;
      var locked = OMD.core.upgradeSkill(s, 'rift');
      return { pass: lvOk && ups2 > 0 && unlockOk && upOk && !locked.ok, detail: 'lv=' + s.level + ', exp=' + s.exp + ', skills=' + skills.join(',' ) + ', strikeLv=' + s.skills.strike };
    });

    /* 12. 로컬스토리지 저장/불러오기 왕복 */
    check('save: localStorage round-trip', function () {
      var key = OMD.save.SAVE_KEY;
      var backup = null;
      try { backup = localStorage.getItem(key); } catch (e) {}
      var s = OMD.save.defaultState();
      s.gold = 12345; s.gems = 678; s.level = 7;
      OMD.core.grantItem(s, 'w_star_blade');
      OMD.save.saveState(s, true);
      var loaded = OMD.save.loadState();
      var ok = loaded.gold === 12345 && loaded.gems === 678 && loaded.level === 7 && !!loaded.codex['w_star_blade'] && loaded.inventory.length === 1;
      try { if (backup === null) localStorage.removeItem(key); else localStorage.setItem(key, backup); } catch (e) {}
      return { pass: ok, detail: 'roundtrip=' + ok };
    });

    /* 13. 던전 층 구성(랜덤·보스 규칙) */
    check('dungeon: floor generation rules (boss last, mid-boss, random variety)', function () {
      var rng = mulberry32(99);
      var ok = true, detail = [];
      var allTypes = {};
      var defs = D.DUNGEONS.concat([OMD.battle.getDungeonDef('weekly'), OMD.battle.getDungeonDef('event')]);
      defs.forEach(function (d) {
        var seenFloorTypes = {};
        for (var k = 0; k < 60; k++) {
          var fl = OMD.battle._genFloors(d, rng);
          if (fl.length !== d.floors) ok = false;
          if (fl[fl.length - 1].type !== 'boss') ok = false;
          if (fl[0].type !== 'normal') ok = false;
          var mid = Math.ceil(d.floors / 2);
          if (fl[mid - 1].type !== 'midboss') ok = false;
          var mids = fl.filter(function (f) { return f.type === 'midboss'; }).length;
          if (mids !== 1) ok = false;
          fl.forEach(function (f) { seenFloorTypes[f.type] = true; allTypes[f.type] = (allTypes[f.type] || 0) + 1; });
        }
        if (!seenFloorTypes.elite && !seenFloorTypes.treasure && !seenFloorTypes.event) ok = false;
        detail.push(d.id + ':' + Object.keys(seenFloorTypes).length + '종');
      });
      ['normal', 'elite', 'treasure', 'event', 'midboss', 'boss'].forEach(function (t) { if (!allTypes[t]) ok = false; });
      return { pass: ok, detail: detail.join(', ') + ' | types=' + JSON.stringify(allTypes) };
    });

    /* 14. 타이밍 판정 구간: PERFECT 코어 / GOOD / MISS 경계 */
    check('timing: judgeTiming PERFECT/GOOD/MISS zone boundaries', function () {
      var B = OMD.battle, T = B.TIMING;
      var ok = true, checks = [];
      function eq(pos, exp) { var g = B.judgeTiming(pos); checks.push(pos + '→' + g); if (g !== exp) ok = false; }
      eq(0.5, 'PERFECT');
      eq(0.5 - T.perfectHalf, 'PERFECT');
      eq(0.5 + T.perfectHalf, 'PERFECT');
      eq(0.5 - T.perfectHalf - 0.0001, 'GOOD');
      eq(0.5 + T.perfectHalf + 0.0001, 'GOOD');
      eq(0.5 - T.goodHalf, 'GOOD');
      eq(0.5 + T.goodHalf, 'GOOD');
      eq(0.5 - T.goodHalf - 0.0001, 'MISS');
      eq(0.5 + T.goodHalf + 0.0001, 'MISS');
      eq(0, 'MISS');
      eq(1, 'MISS');
      eq(-0.1, 'MISS');
      var zones = 'perfect±' + T.perfectHalf + '(' + (T.perfectHalf * 2 * 100).toFixed(1) + '%), good±' + T.goodHalf + '(' + (T.goodHalf * 2 * 100).toFixed(1) + '%)';
      return { pass: ok, detail: zones + ' | ' + checks.slice(0, 8).join(', ') + ' …' };
    });

    /* 15. 타이밍 배율 · 추가 피해 (PERFECT ≥ 1.8x, GOOD 1.0~1.15x, MISS 최소 피해) */
    check('timing: damage multipliers (PERFECT 1.9x+ / GOOD 1.08x / MISS 0.3x)', function () {
      var B = OMD.battle, T = B.TIMING;
      var mP1 = B.timingMultiplier('PERFECT', 1);
      var mP2 = B.timingMultiplier('PERFECT', 2);
      var mPcap = B.timingMultiplier('PERFECT', T.comboCap + 20);
      var mG = B.timingMultiplier('GOOD', 7);
      var mM = B.timingMultiplier('MISS', 7);
      var dP = B.calcTimingDamage(200, 10, 'PERFECT', 1, {});
      var dG = B.calcTimingDamage(200, 10, 'GOOD', 1, {});
      var dM = B.calcTimingDamage(200, 10, 'MISS', 0, {});
      var ok = Math.abs(mP1 - T.perfectMult) < 1e-9 && mP1 >= 1.8 && Math.abs(mP2 - (mP1 + T.comboStep)) < 1e-9 &&
        Math.abs(mPcap - (T.perfectMult + T.comboCap * T.comboStep)) < 1e-9 && mG >= 1.0 && mG <= 1.15 &&
        mM < 0.5 && dP > dG && dG > dM && dP >= Math.round(dG * 1.5);
      return { pass: ok, detail: 'mult PERFECT(combo1)=' + mP1 + ', (combo2)=' + mP2.toFixed(2) + ', cap=' + mPcap.toFixed(2) + ', GOOD=' + mG + ', MISS=' + mM + ' | dmg 200atk/10def: P=' + dP + ' G=' + dG + ' M=' + dM };
    });

    /* 16. PERFECT 연속 콤보 증가 · GOOD/MISS 시 초기화 */
    check('timing: combo increments on PERFECT and resets on GOOD/MISS', function () {
      var B = OMD.battle;
      var combo = 0, ok = true, i;
      for (i = 0; i < 10; i++) combo = B.nextCombo(combo, 'PERFECT');
      if (combo !== 10) ok = false;
      var m10 = B.timingMultiplier('PERFECT', combo);
      var afterGood = B.nextCombo(combo, 'GOOD');
      var afterMissFromGood = B.nextCombo(afterGood, 'MISS');
      var afterPerfectAgain = B.nextCombo(afterMissFromGood, 'PERFECT');
      if (afterGood !== 0 || afterMissFromGood !== 0 || afterPerfectAgain !== 1) ok = false;
      var afterMissFrom10 = B.nextCombo(combo, 'MISS');
      if (afterMissFrom10 !== 0) ok = false;
      return { pass: ok, detail: '10×PERFECT → combo=' + combo + ' (mult ' + m10.toFixed(2) + 'x), then GOOD → ' + afterGood + ', MISS → ' + afterMissFrom10 + ', PERFECT again → ' + afterPerfectAgain };
    });

    /* 17. 몬스터 처치 회복량: 일반 5% · 정예 10% · 중간보스/보스 30% */
    check('kill heal: normal 5%, elite 10%, mid-boss/boss 30% of max HP', function () {
      var B = OMD.battle;
      var P = B.KILL_HEAL_PCT;
      var rN = B.applyKillHeal(100, 300, 'normal');
      var rE = B.applyKillHeal(100, 300, 'elite');
      var rM = B.applyKillHeal(100, 300, 'midboss');
      var rB = B.applyKillHeal(100, 300, 'boss');
      var rRound = B.applyKillHeal(10, 275, 'normal'); // 13.75 → 14
      var ok = P.normal === 0.05 && P.elite === 0.10 && P.midboss === 0.30 && P.boss === 0.30 &&
        rN.healed === 15 && rN.hp === 115 && rE.healed === 30 && rE.hp === 130 &&
        rM.healed === 90 && rM.hp === 190 && rB.healed === 90 && rB.hp === 190 &&
        rRound.healed === 14 && rRound.hp === 24;
      return { pass: ok, detail: 'max300 hp100: normal +' + rN.healed + '(→' + rN.hp + '), elite +' + rE.healed + '(→' + rE.hp + '), midboss +' + rM.healed + '(→' + rM.hp + '), boss +' + rB.healed + '(→' + rB.hp + ') | 275: normal +' + rRound.healed + ' (' + (275 * 0.05) + ')' };
    });

    /* 18. 처치 회복 최대 체력 상한 (초과 회복 불가) */
    check('kill heal: never exceeds max HP (Math.min cap)', function () {
      var B = OMD.battle;
      var a = B.applyKillHeal(290, 300, 'normal'); // +15 → 300 (10만 적용)
      var b = B.applyKillHeal(300, 300, 'boss');   // 이미 최대 → 0
      var c = B.applyKillHeal(50, 300, 'boss');    // +90 → 140
      var d = B.applyKillHeal(295, 300, 'elite');  // +30 → 300 (5만)
      var ok = a.hp === 300 && a.healed === 10 && b.hp === 300 && b.healed === 0 && c.hp === 140 && c.healed === 90 && d.hp === 300 && d.healed === 5;
      return { pass: ok, detail: '290/300 normal→' + a.hp + '(+' + a.healed + '), 300/300 boss→+' + b.healed + ', 50/300 boss→' + c.hp + '(+' + c.healed + '), 295/300 elite→' + d.hp + '(+' + d.healed + ')' };
    });

    /* 19. HD 스프라이트: 고해상도 · 안티앨리어싱 · 다중 프레임 · 부드러운 그라디언트 텍스트 */
    check('hd: anti-aliased high-res sprites, multi-frame hero/monster, smooth gradient text', function () {
      if (!OMD.hd) return { pass: false, detail: 'OMD.hd missing' };
      function stats(cv) {
        var d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
        var set = {}, opaque = 0, transp = 0, semi = 0, white = 0;
        for (var i = 0; i < d.length; i += 4) {
          var a = d[i + 3];
          if (a === 0) { transp++; continue; }
          opaque++;
          if (a < 250) semi++;
          if (d[i] > 250 && d[i + 1] > 250 && d[i + 2] > 250) white++;
          set[(d[i] << 16) | (d[i + 1] << 8) | d[i + 2]] = 1;
        }
        return { colors: Object.keys(set).length, opaque: opaque, transp: transp, semi: semi, white: white, has: function (r, g, b) { return !!set[(r << 16) | (g << 8) | b]; } };
      }
      var heroSp = OMD.hd.getHeroSprite('idle', 0);
      var frames = [0, 1, 2, 3, 4].map(function (f) { return OMD.hd.getHeroSprite('attack', f).canvas; });
      var diff = 0;
      for (var f = 1; f < frames.length; f++) {
        var a = frames[f - 1].getContext('2d').getImageData(0, 0, frames[0].width, frames[0].height).data;
        var b = frames[f].getContext('2d').getImageData(0, 0, frames[0].width, frames[0].height).data;
        var changed = false;
        for (var i = 0; i < a.length; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2] || a[i + 3] !== b[i + 3]) { changed = true; break; }
        if (changed) diff++;
      }
      var hero = stats(heroSp.canvas);
      var monSp = OMD.hd.getMonsterSprite('goblin', 'normal', 0);
      var mc = stats(monSp.canvas);
      var flash = stats(OMD.hd.getMonsterSprite('goblin', 'normal', 'flash').canvas);
      // 그라디언트 세리프 텍스트 렌더 확인
      var tc = document.createElement('canvas'); tc.width = 220; tc.height = 44;
      OMD.hd.drawText(tc.getContext('2d'), 'PERFECT!', 110, 22, { size: 24, color: '#ffd447', outline: '#000000' });
      var td = tc.getContext('2d').getImageData(0, 0, 220, 44).data, lit = 0, tset = {};
      for (var j = 0; j < td.length; j += 4) if (td[j + 3] > 0) { lit++; tset[(td[j] << 16) | (td[j + 1] << 8) | td[j + 2]] = 1; }
      var textColors = Object.keys(tset).length;
      var ok = OMD.hd.HD === true && heroSp.res >= 2 && heroSp.canvas.width >= 240 &&
        hero.opaque > 4000 && hero.transp > 2000 && hero.colors > 150 && hero.semi > 100 &&
        mc.opaque > 1500 && mc.colors > 100 && mc.semi > 50 &&
        flash.colors === 1 && flash.white > 1000 && diff >= 3 && lit > 300 && textColors > 4;
      return { pass: ok, detail: 'hero ' + heroSp.canvas.width + 'x' + heroSp.canvas.height + ' colors=' + hero.colors + ' opaque=' + hero.opaque + ' AA-soft=' + hero.semi + ' | goblin colors=' + mc.colors + ' opaque=' + mc.opaque + ' | flash colors=' + flash.colors + ' | attack frames differing=' + diff + '/4 | text pixels=' + lit + ' textColors=' + textColors };
    });

    /* 20. HD 배경(9 테마) · 타이밍/패링 게이지 · 콤보 렌더 */
    check('hd: painterly dungeon backgrounds (9 themes), timing & parry gauges, combo draw cleanly', function () {
      if (!OMD.hd) return { pass: false, detail: 'OMD.hd missing' };
      var themes = Object.keys(OMD.hd.THEMES);
      var nonEmpty = 0, richColors = 0, detailCols = [];
      themes.forEach(function (th) {
        var cv = document.createElement('canvas'); cv.width = 130; cv.height = 110;
        var c = cv.getContext('2d');
        OMD.hd.drawBackground(c, 130, 110, th, 1.3, {});
        var d = c.getImageData(0, 0, 130, 110).data, lit = 0, set = {};
        for (var i = 0; i < d.length; i += 4) { if (d[i + 3] > 0) lit++; if ((i / 4) % 7 === 0) set[(d[i] >> 3 << 10) | (d[i + 1] >> 3 << 5) | (d[i + 2] >> 3)] = 1; }
        if (lit > 130 * 110 * 0.9) nonEmpty++;
        var cc = Object.keys(set).length;
        if (cc > 24) richColors++;
        detailCols.push(th + ':' + cc);
      });
      var gc = document.createElement('canvas'); gc.width = 320; gc.height = 120;
      var g = gc.getContext('2d');
      OMD.hd.drawGauge(g, 320, 120, { active: true, pos: 0.5, result: null }, { time: 0.5 });
      OMD.hd.drawGauge(g, 320, 120, { active: false, pos: 0, result: 'PERFECT', resultT: 0.3 }, { time: 0.5, top: 16 });
      OMD.hd.drawParryGauge(g, 320, 120, { active: true, pos: 0.52, result: null }, { time: 0.5, top: 48 });
      OMD.hd.drawParryGauge(g, 320, 120, { active: false, pos: 0, result: 'PARRY', resultT: 0.4 }, { time: 0.5, top: 48 });
      OMD.hd.drawCombo(g, 320, 12, { pop: 1 });
      var gd = g.getImageData(0, 0, 320, 120).data, glit = 0;
      for (var k = 0; k < gd.length; k += 4) if (gd[k + 3] > 0) glit++;
      return { pass: themes.length >= 9 && nonEmpty === themes.length && richColors === themes.length && glit > 600, detail: 'themes=' + nonEmpty + '/' + themes.length + ' full-canvas, gradient-rich=' + richColors + '/' + themes.length + ' (' + detailCols.join(' ') + '), gauge/parry/combo pixels=' + glit };
    });

    /* 21. 체력 포션: 40% 회복 · 최대 체력 상한 · 개수 차감 · 0개/풀피 방지 */
    check('potion: 40% heal, max HP cap, count decrement, blocked at 0/full', function () {
      var B = OMD.battle, P = B.POTION;
      var a = B.applyPotion(100, 300, 3); // +120 → 220, count 2
      var b = B.applyPotion(290, 300, 2); // +120 → 300 (10만 적용), count 1
      var c = B.applyPotion(300, 300, 3); // 이미 최대 → 거부
      var d = B.applyPotion(100, 300, 0); // 포션 0개 → 거부
      var e = B.applyPotion(1, 275, 1);   // +110 → 111, count 0
      var ok = P.healPct === 0.40 && a.ok && a.healed === 120 && a.hp === 220 && a.count === 2 &&
        b.ok && b.healed === 10 && b.hp === 300 && b.count === 1 &&
        !c.ok && c.reason === 'full' && c.count === 3 && c.healed === 0 &&
        !d.ok && d.reason === 'no_potions' && d.count === 0 &&
        e.ok && e.healed === 110 && e.hp === 111 && e.count === 0;
      return { pass: ok, detail: '40%: 100/300→' + a.hp + '(+' + a.healed + ', ×' + a.count + ') | cap 290/300→' + b.hp + '(+' + b.healed + ') | full→' + c.reason + ' (×' + c.count + ' 유지) | 0개→' + d.reason + ' | 275: +' + e.healed };
    });

    /* 22. 체력 포션: 기본 보유 3 · 던전 최소 보급 3 · 상점 골드 구매 · 드랍 확률 */
    check('potion: default stock 3, dungeon min 3, shop sells for gold, drops configured', function () {
      var B = OMD.battle;
      var def = OMD.save.defaultState();
      var shop = D.SHOP.filter(function (x) { return x.give && x.give.potions; });
      var p1 = shop.filter(function (x) { return x.give.potions === 1 && x.price.gold > 0 && x.limit > 0; })[0];
      var bundle = shop.filter(function (x) { return x.give.potions >= 3 && x.price.gold > 0 && x.limit > 0; })[0];
      var ok = def.potions === 3 && B.POTION.dungeonMin === 3 && B.POTION.max >= 50 && !!p1 && !!bundle &&
        B.POTION.eliteDropChance > 0 && B.POTION.eliteDropChance <= 1 && B.POTION.eventDropChance > 0 && B.POTION.eventDropChance <= 1;
      return { pass: ok, detail: 'default potions=' + def.potions + ', dungeonMin=' + B.POTION.dungeonMin + ', shop=[' + shop.map(function (x) { return x.id + ' ' + x.give.potions + '개 ' + x.price.gold + 'G(하루 ' + x.limit + ')'; }).join(', ') + '], eliteDrop=' + (B.POTION.eliteDropChance * 100) + '%, eventDrop=' + (B.POTION.eventDropChance * 100) + '%' };
    });

    /* 23. 패링 판정 구간: PARRY! 코어 / GUARD / MISS 경계 */
    check('parry: judgeParry PARRY/GUARD/MISS zone boundaries', function () {
      var B = OMD.battle, P = B.PARRY;
      var ok = true, checks = [];
      function eq(pos, exp) { var g = B.judgeParry(pos); checks.push(pos.toFixed(3) + '→' + g); if (g !== exp) ok = false; }
      eq(0.5, 'PARRY');
      eq(0.5 - P.perfectHalf, 'PARRY');
      eq(0.5 + P.perfectHalf, 'PARRY');
      eq(0.5 - P.perfectHalf - 0.0001, 'GUARD');
      eq(0.5 + P.perfectHalf + 0.0001, 'GUARD');
      eq(0.5 - P.guardHalf, 'GUARD');
      eq(0.5 + P.guardHalf, 'GUARD');
      eq(0.5 - P.guardHalf - 0.0001, 'MISS');
      eq(0.5 + P.guardHalf + 0.0001, 'MISS');
      eq(0.05, 'MISS'); eq(0.95, 'MISS'); eq(0, 'MISS'); eq(1, 'MISS'); eq(-0.1, 'MISS'); eq(1.2, 'MISS');
      var zones = 'PARRY ±' + P.perfectHalf + ' (' + (P.perfectHalf * 2 * 100).toFixed(0) + '% 구간) · GUARD ±' + P.guardHalf + ' (' + (P.guardHalf * 2 * 100).toFixed(0) + '% 구간) · 게이지 ' + P.gaugeDur + '초(실시간)';
      return { pass: ok, detail: zones + ' | ' + checks.slice(0, 9).join(', ') + ' …' };
    });

    /* 24. 패링 피해 규칙: PARRY! 피해 0 + 반격 피해 · GUARD 50% 경감 · MISS 전체 피해 */
    check('parry: PARRY 0 dmg + counter, GUARD 50% reduction, MISS full damage', function () {
      var B = OMD.battle, P = B.PARRY;
      var p = B.applyParryToIncoming(100, 'PARRY');
      var g = B.applyParryToIncoming(100, 'GUARD');
      var m = B.applyParryToIncoming(100, 'MISS');
      var gMin = B.applyParryToIncoming(1, 'GUARD'); // 1 피해도 최소 1
      var gOdd = B.applyParryToIncoming(37, 'GUARD'); // 18.5 → 19
      var counter = B.calcParryCounter(200, 10); // 200×0.85=170 − 6 = 164
      var counterLow = B.calcParryCounter(20, 200); // 방어력이 커도 공격력×0.25 바닥 보장 → round(4.25)=4
      var ok = P.guardReduce === 0.5 && p.dmg === 0 && g.dmg === 50 && m.dmg === 100 && gMin.dmg === 1 && gOdd.dmg === 19 &&
        P.counterMult >= 0.7 && P.counterMult <= 1.0 && counter === 164 && counter > 0 && counterLow === 4;
      return { pass: ok, detail: 'incoming 100: PARRY→' + p.dmg + ', GUARD→' + g.dmg + ' (50%), MISS→' + m.dmg + ' | GUARD 1→' + gMin.dmg + ', 37→' + gOdd.dmg + ' | counter 200atk/10def→' + counter + ' (atk×' + P.counterMult + '), 20atk/200def→' + counterLow };
    });

    /* 25–27. 턴 분리: 적 공격(패링) 차례 ↔ 내 공격 차례 · 0.4초 실시간 전환 대기 */
    function withBattleEnv(fn) {
      var prevGame = OMD.game, prevUi = OMD.ui;
      var prevState = prevGame ? prevGame.state : null;
      var sfxWas = (OMD.audio && OMD.audio.isSfxOn) ? OMD.audio.isSfxOn() : false;
      if (!OMD.game) OMD.game = { state: OMD.save.defaultState(), save: function () {}, refresh: function () {} };
      if (!OMD.ui) OMD.ui = { showBattle: function () {}, hideBattle: function () {}, onBattleFloorStart: function () {}, refreshAll: function () {}, toast: function () {} };
      if (OMD.audio && OMD.audio.setSfx) OMD.audio.setSfx(false);
      try { return fn(); }
      finally {
        try { if (OMD.battle.isActive()) OMD.battle.exitToMenu(); } catch (e) {}
        if (OMD.audio && OMD.audio.setSfx) OMD.audio.setSfx(sfxWas);
        if (prevGame && prevState) prevGame.state = prevState;
        OMD.game = prevGame; OMD.ui = prevUi;
      }
    }
    function prepDuel(speed) {
      if (OMD.game) OMD.game.state = OMD.save.defaultState();
      OMD.battle.start('goblin');
      var r = OMD.battle.getState();
      OMD.battle.setSpeed(speed);
      for (var i = 0; i < r.enemies.length; i++) r.enemies[i].atkTimer = 99;
      r.enemies[0].atkTimer = 0;
      r.gauge.active = true; r.gauge.pos = 0.5; r.gauge.cd = 0; r.gauge.tickStage = 2;
      OMD.battle.update(0.016);
      return r;
    }
    function advanceUntil(OMDState, pred, maxT, dt) {
      var t = 0, openedAt350 = false;
      while (t < maxT && !pred(OMDState)) {
        OMD.battle.update(dt); t += dt;
        if (t <= 0.35 && OMDState.gauge.active) openedAt350 = true;
      }
      return { t: t, openedAt350: openedAt350 };
    }
    /* 무한 모드 테스트용: 현재 층을 자동 클리어(적 hp 1 + PERFECT 타이밍) → phase 'clear'/'victory' 될 때까지 진행 */
    function autoClear(B) {
      var r = B.getState();
      var guard = 0;
      while (r.phase === 'battle' && guard++ < 600) {
        for (var i = 0; i < r.enemies.length; i++) {
          var e = r.enemies[i];
          if (e.alive) { e.hp = 1; e.atkTimer = 999; }
        }
        if (r.parry && r.parry.active) { r.parry.pos = 0.5; B.tapParry(); }
        else if (r.gauge && r.gauge.active) { r.gauge.pos = 0.5; B.tapAttack(); }
        B.update(1 / 60);
      }
      return r.phase;
    }

    check('turn: enemy telegraph closes attack gauge, only parry input (PARRY), 0.4s real-time gap then attack gauge (x3)', function () {
      return withBattleEnv(function () {
        var B = OMD.battle, P = B.PARRY;
        var r = prepDuel(3);
        var telegraph = r.parry.active === true && r.gauge.active === false;
        var atk0 = r.timingStats.attacks;
        var blocked = B.tapAttack(); // 적 공격 차례 — 공격 입력 차단
        var attackBlockedOk = blocked.ok === false && r.timingStats.attacks === atk0;
        // 패링 판정 직전: 공격 게이지가 강제로 열려 있어도 패링 중에는 공격 입력이 절대 통과하지 않는다
        r.gauge.active = true;
        var blocked2 = B.tapAttack();
        var forcedBlocked = blocked2.ok === false && r.timingStats.attacks === atk0;
        r.gauge.active = false;
        var hpBefore = r.enemies[0].hp;
        r.parry.pos = 0.5;
        var p = B.tapParry();
        var parryOk = p.ok && p.grade === 'PARRY' && r.parryStats.parry === 1 && r.enemies[0].hp < hpBefore;
        var gapAtStart = r.turnGap;
        var gapBlocked = B.tapAttack().ok === false && B.tapParry().ok === false;
        var adv = advanceUntil(r, function (s) { return s.gauge.active; }, 1.2, 1 / 60);
        var gapOk = P.transitionGap === 0.4 && Math.abs(gapAtStart - 0.4) < 1e-9 && adv.t >= 0.4 - 1e-6 && adv.t <= 0.44 && !adv.openedAt350;
        var attackAfter = B.tapAttack();
        var afterOk = attackAfter.ok === true && r.timingStats.attacks === atk0 + 1 && r.parry.active === false;
        var ok = telegraph && attackBlockedOk && forcedBlocked && parryOk && gapBlocked && gapOk && afterOk;
        return { pass: ok, detail: 'telegraph: parry=' + telegraph + ' (gauge closed), tapAttack blocked=' + attackBlockedOk + '/' + forcedBlocked + ', PARRY ok=' + parryOk + ' (counter ' + (p.counter || 0) + '), gap=' + gapAtStart + 's (taps ignored=' + gapBlocked + '), gauge opened at ' + adv.t.toFixed(3) + 's real-time at ×3 (≤0.35s open? ' + adv.openedAt350 + '), attack after gap ok=' + afterOk };
      });
    });

    check('turn: GUARD and no-input timeout (MISS) both wait 0.4s real-time before attack gauge opens', function () {
      return withBattleEnv(function () {
        var B = OMD.battle;
        // --- GUARD ---
        var r = prepDuel(3);
        var hpG0 = r.player.hp;
        r.parry.pos = 0.35; // ±0.22 안, ±0.07 밖 → GUARD
        var g = B.tapParry();
        var guardOk = g.ok && g.grade === 'GUARD' && r.player.hp < hpG0 && r.turnGap === 0.4 && r.gauge.active === false;
        var advG = advanceUntil(r, function (s) { return s.gauge.active; }, 1.2, 1 / 60);
        var guardGapOk = advG.t >= 0.4 - 1e-6 && advG.t <= 0.44 && !advG.openedAt350;
        // --- 무입력 타임아웃 (MISS) ---
        var r2 = prepDuel(3);
        var hpM0 = r2.player.hp;
        var tOut = 0;
        while (r2.parry.active && tOut < 2) { B.update(1 / 60); tOut += 1 / 60; }
        var timeoutOk = !r2.parry.active && r2.turnGap > 0.39 && r2.turnGap <= 0.4 && r2.player.hp <= hpM0 && r2.gauge.active === false;
        var gapAtTimeout = r2.turnGap;
        var lateBlocked = B.tapAttack().ok === false && B.tapParry().ok === false;
        var advM = advanceUntil(r2, function (s) { return s.gauge.active; }, 1.2, 1 / 60);
        var missGapOk = advM.t >= 0.4 - 0.02 && advM.t <= 0.46 && !advM.openedAt350;
        var ok = guardOk && guardGapOk && timeoutOk && lateBlocked && missGapOk;
        return { pass: ok, detail: 'GUARD gap open at ' + advG.t.toFixed(3) + 's (hp ' + hpG0 + '→' + Math.round(r.player.hp) + '), timeout after ' + tOut.toFixed(2) + 's → gap ' + gapAtTimeout.toFixed(3) + 's (hp ' + hpM0 + '→' + Math.round(r2.player.hp) + ', late taps ignored=' + lateBlocked + '), MISS gap open at ' + advM.t.toFixed(3) + 's' };
      });
    });

    check('turn: 0.4s gap is real-time at both ×1 and ×3, and taps inside gap never count as attacks/MISS', function () {
      return withBattleEnv(function () {
        var B = OMD.battle;
        function measure(speed) {
          var r = prepDuel(speed);
          r.parry.pos = 0.5;
          B.tapParry();
          var atk0 = r.timingStats.attacks, miss0 = r.timingStats.miss;
          // 대기 구간(0~0.35초) 동안 연타해도 공격·MISS로 집계되지 않는다
          var t = 0, dt = 1 / 60;
          while (t + dt < 0.35) { B.update(dt); t += dt; if (t > 0.05) { B.tapAttack(); B.tapAttack(); } }
          var ignored = r.timingStats.attacks === atk0 && r.timingStats.miss === miss0 && r.gauge.active === false && r.parry.active === false;
          while (!r.gauge.active && t < 1.2) { B.update(dt); t += dt; }
          return { openAt: t, ignored: ignored, gaugeOpen: r.gauge.active };
        }
        var m1 = measure(1), m3 = measure(3);
        var ok = m1.gaugeOpen && m3.gaugeOpen && m1.openAt >= 0.4 - 1e-6 && m1.openAt <= 0.44 && m3.openAt >= 0.4 - 1e-6 && m3.openAt <= 0.44 && m1.ignored && m3.ignored && Math.abs(m1.openAt - m3.openAt) < 0.03;
        return { pass: ok, detail: '×1 open ' + m1.openAt.toFixed(3) + 's, ×3 open ' + m3.openAt.toFixed(3) + 's (diff ' + Math.abs(m1.openAt - m3.openAt).toFixed(3) + 's), taps in gap ignored ×1=' + m1.ignored + ' ×3=' + m3.ignored };
      });
    });

    /* 28. 무한 모드: 단계 진행(웨이브→보스→다음 단계) · endlessBest 저장 · 구세이브 호환 */
    check('endless: wave→boss clear advances stage, saves state.endlessBest, legacy save compatible', function () {
      return withBattleEnv(function () {
        var B = OMD.battle;
        var backup = null; try { backup = localStorage.getItem(OMD.save.SAVE_KEY); } catch (e) {}
        try {
          var fresh = OMD.save.defaultState();
          var defaultOk = fresh.endlessBest === 0;
          // 구세이브(endlessBest 없는 세이브) 로드 시 0으로 보충
          var legacyOk = false;
          try {
            var old = OMD.save.defaultState(); delete old.endlessBest; old.gold = 777;
            localStorage.setItem(OMD.save.SAVE_KEY, JSON.stringify(old));
            var loaded = OMD.save.loadState();
            legacyOk = loaded.endlessBest === 0 && loaded.gold === 777;
          } catch (e) {}
          OMD.game.state = OMD.save.defaultState();
          OMD.game.state.endlessBest = 0;
          var s0 = B.start('endless');
          if (!s0.ok) return { pass: false, detail: 'start failed: ' + s0.reason };
          var r = B.getState();
          B.setSpeed(3);
          var startOk = r.isEndless === true && r.endless.stage === 1 && r.floors.length === 2 && r.floors[0].type === 'normal' && r.floors[1].type === 'boss' && r.enemies.length >= 1;
          var t1 = r.endless.timing;
          var ph1 = autoClear(B);
          var waveOk = ph1 === 'clear' && r.floor === 1 && r.endless.stage === 1;
          B.advance();
          var floor2Ok = r.floor === 2 && r.phase === 'battle' && r.enemies.length === 1 && r.enemies[0].kind === 'boss' && r.enemies[0].monsterId === 'endlessLord' && r.enemies[0].evoTier === OMD.DATA.endlessTierForStage(1).tier;
          var bossName1 = r.enemies[0].name;
          var ph2 = autoClear(B);
          var best1 = OMD.game.state.endlessBest;
          var saved1 = OMD.save.loadState().endlessBest;
          var bossClearOk = ph2 === 'clear' && best1 === 1 && saved1 === 1 && r.endless.cleared === 1;
          B.advance();
          var stage2Ok = r.floor === 3 && r.endless.stage === 2 && r.floors.length === 4 && r.endless.timing.atkDur < t1.atkDur && r.endless.timing.parryDur < t1.parryDur;
          autoClear(B); B.advance(); var phBoss2 = autoClear(B);
          var best2 = OMD.game.state.endlessBest;
          var saved2 = OMD.save.loadState().endlessBest;
          B.advance();
          var stage3 = r.endless.stage === 3 && r.enemies.every(function (e) { return e.kind === 'elite' || e.kind === 'normal'; }) && r.enemies.some(function (e) { return e.kind === 'elite'; });
          var ok = defaultOk && legacyOk && startOk && waveOk && floor2Ok && bossClearOk && stage2Ok && phBoss2 === 'clear' && best2 === 2 && saved2 === 2 && stage3;
          return { pass: ok, detail: 'default=' + defaultOk + ', legacy→0=' + legacyOk + ', start=' + startOk + ', wave clear=' + waveOk + ', boss floor evoTier=' + OMD.DATA.endlessTierForStage(1).tier + ' (' + bossName1 + '), stage1 clear→best ' + best1 + '/saved ' + saved1 + ', advance→STAGE ' + r.endless.stage + ' floors=' + r.floors.length + ', stage2 clear→best ' + best2 + '/saved ' + saved2 + ', stage3 elite wave=' + stage3 };
        } finally { try { if (backup === null) localStorage.removeItem(OMD.save.SAVE_KEY); else localStorage.setItem(OMD.save.SAVE_KEY, backup); } catch (e) {} }
      });
    });

    /* 29. 무한 모드 타이밍 곡선: 단계가 오를수록 짧아지고 하한 준수 */
    check('endless: timing durations shorten per stage (atk 1.15s→0.50s, parry 1.05s→0.48s floors)', function () {
      var D0 = OMD.DATA;
      var t1 = D0.endlessTiming(1), t3 = D0.endlessTiming(3), t5 = D0.endlessTiming(5), t10 = D0.endlessTiming(10), t14 = D0.endlessTiming(14), t30 = D0.endlessTiming(30), t60 = D0.endlessTiming(60);
      var mono = true;
      for (var s = 2; s <= 40; s++) {
        var a = D0.endlessTiming(s - 1), b = D0.endlessTiming(s);
        if (b.atkDur > a.atkDur + 1e-9 || b.parryDur > a.parryDur + 1e-9) mono = false;
        if (b.atkDur < 0.50 - 1e-9 || b.parryDur < 0.48 - 1e-9) mono = false;
      }
      var ok = t1.atkDur === 1.15 && t1.parryDur === 1.05 && t1.speedMult === 1 &&
        t3.atkDur === 1.05 && t3.parryDur === 0.96 && t5.atkDur === 0.95 && t5.parryDur === 0.87 &&
        t10.atkDur === 0.70 && t10.parryDur === 0.645 && t10.speedMult > 1.6 &&
        t14.atkDur === 0.50 && t14.parryDur === 0.48 && t30.atkDur === 0.50 && t60.atkDur === 0.50 && t60.parryDur === 0.48 &&
        t5.speedMult > t3.speedMult && t10.speedMult > t5.speedMult && t30.speedMult > t10.speedMult && mono &&
        1.15 - 0.05 * (t1.stage - 1) === t1.atkDur;
      return { pass: ok, detail: 'S1 ' + t1.atkDur + '/' + t1.parryDur + ' ×' + t1.speedMult.toFixed(2) + ' → S3 ' + t3.atkDur + '/' + t3.parryDur + ' ×' + t3.speedMult.toFixed(2) + ' → S5 ' + t5.atkDur + '/' + t5.parryDur + ' ×' + t5.speedMult.toFixed(2) + ' → S10 ' + t10.atkDur + '/' + t10.parryDur + ' ×' + t10.speedMult.toFixed(2) + ' → S14 floor ' + t14.atkDur + '/' + t14.parryDur + ' ×' + t14.speedMult.toFixed(2) + ' → S60 ' + t60.atkDur + '/' + t60.parryDur + ' ×' + t60.speedMult.toFixed(2) + ' | monotonic=' + mono };
    });

    /* 30. 무한 모드 실제 전투 적용: STAGE 5에서 공격/패링 게이지가 짧아지고 0.4초 전환 대기는 유지 */
    check('endless: stage gauge durations applied live (attack & parry faster at STAGE 5), 0.4s turn gap kept', function () {
      return withBattleEnv(function () {
        var B = OMD.battle, D0 = OMD.DATA, P = B.PARRY;
        OMD.game.state = OMD.save.defaultState();
        OMD.game.state.level = 60;
        var s0 = B.start('endless');
        if (!s0.ok) return { pass: false, detail: 'start failed' };
        var r = B.getState();
        B.setSpeed(3);
        for (var st = 1; st <= 4; st++) { autoClear(B); B.advance(); autoClear(B); B.advance(); }
        var stageNow = r.endless.stage, tm = r.endless.timing;
        var atkExp = D0.endlessTiming(5).atkDur, parryExp = D0.endlessTiming(5).parryDur;
        for (var i0 = 0; i0 < r.enemies.length; i0++) r.enemies[i0].atkTimer = 999;
        var guard = 0; while (!r.gauge.active && guard++ < 600) { for (var i1 = 0; i1 < r.enemies.length; i1++) r.enemies[i1].atkTimer = 999; B.update(1 / 60); }
        var atkMeasured = 0, gd = r.gauge.dur;
        while (r.gauge.active && atkMeasured < 3) { B.update(1 / 60); atkMeasured += 1 / 60; }
        // 패링 텔레그래프 시간 (×3 배속에서도 실시간)
        r.enemies[0].atkTimer = 0; B.update(1 / 60);
        var teleOk = r.parry.active === true && Math.abs(r.parry.dur - parryExp) < 1e-9 && r.gauge.active === false;
        var parryMeasured = 0;
        while (r.parry.active && parryMeasured < 3) { B.update(1 / 60); parryMeasured += 1 / 60; }
        var gap0 = r.turnGap;
        var gapOk = Math.abs(gap0 - 0.4) < 1e-9 && P.transitionGap === 0.4;
        var gapT = 0; while (r.turnGap > 0 && gapT < 2) { B.update(1 / 60); gapT += 1 / 60; }
        var ok = stageNow === 5 && Math.abs(tm.atkDur - atkExp) < 1e-9 && Math.abs(tm.parryDur - parryExp) < 1e-9 && Math.abs(gd - atkExp) < 1e-9 &&
          teleOk && Math.abs(atkMeasured - atkExp) <= 0.06 && Math.abs(parryMeasured - parryExp) <= 0.06 && gapOk && Math.abs(gapT - 0.4) <= 0.05;
        return { pass: ok, detail: 'STAGE ' + stageNow + ' at ×3: attack gauge dur ' + gd + 's measured ' + atkMeasured.toFixed(3) + 's (STAGE1 1.15s), parry dur ' + r.parry.dur + 's measured ' + parryMeasured.toFixed(3) + 's (STAGE1 1.05s) | turn gap ' + gap0.toFixed(3) + 's measured ' + gapT.toFixed(3) + 's (0.4s real-time kept)' };
      });
    });

    /* 31. 무한 모드 보스 진화 티어: 단계→티어·이름·기능 단조 상승 + 스프라이트 외형 실제 변화 */
    check('endless: boss evolution tiers rise with stage (features/name/palette) and sprites really change', function () {
      var D0 = OMD.DATA;
      var s1 = D0.endlessTierForStage(1), s2 = D0.endlessTierForStage(2), s3 = D0.endlessTierForStage(3), s5 = D0.endlessTierForStage(5), s9 = D0.endlessTierForStage(9), s10 = D0.endlessTierForStage(10), s15 = D0.endlessTierForStage(15), s20 = D0.endlessTierForStage(20), s50 = D0.endlessTierForStage(50);
      function has(t, f) { return t.features.indexOf(f) >= 0; }
      var tiers = D0.ENDLESS_TIERS.length;
      var ok = tiers >= 5 && s1.tier === 1 && s2.tier === 1 && s3.tier === 2 && s5.tier === 3 && s9.tier === 3 && s10.tier === 4 && s15.tier === 5 && s20.tier === 6 && s50.tier === 6 &&
        has(s1, 'crown') && has(s1, 'weapon') && !has(s1, 'wings') && !has(s1, 'halo') && !has(s1, 'cape') &&
        has(s3, 'horns') && has(s3, 'shoulders') && has(s3, 'cape') && has(s3, 'armor') && has(s3, 'glowEyes') &&
        has(s5, 'wings') && has(s5, 'flamingWeapon') && has(s5, 'magicCircle') &&
        has(s10, 'goldCrown') && has(s10, 'halo') && has(s10, 'doubleWings') && has(s10, 'lightning') && has(s10, 'layeredArmor') &&
        has(s15, 'starlight') && has(s20, 'platinumArmor') && has(s20, 'holyFlame') && has(s20, 'rays') &&
        s1.name !== s3.name && s3.name !== s5.name && s5.name !== s10.name && s10.name !== s15.name && s15.name !== s20.name &&
        !!(s1.title && s5.title && s10.title && s20.title) &&
        s1.c.join() !== s5.c.join() && s5.c.join() !== s10.c.join() && s10.c.join() !== s20.c.join();
      for (var i = 1; i < tiers; i++) {
        var prev = D0.ENDLESS_TIERS[i - 1], cur = D0.ENDLESS_TIERS[i];
        if (cur.minStage <= prev.minStage) ok = false;
        for (var pi = 0; pi < prev.features.length; pi++) if (cur.features.indexOf(prev.features[pi]) < 0) ok = false;
      }
      for (var st = 2; st <= 30; st++) if (D0.endlessTierForStage(st).tier < D0.endlessTierForStage(st - 1).tier) ok = false;
      var spriteDetail = 'hd engine missing';
      if (OMD.hd) {
        function stats(cv) {
          var d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data, opaque = 0;
          for (var k = 0; k < d.length; k += 4) if (d[k + 3] > 0) opaque++;
          return { w: cv.width, h: cv.height, opaque: opaque };
        }
        function sig(sp) {
          var d = sp.canvas.getContext('2d').getImageData(0, 0, sp.canvas.width, sp.canvas.height).data, h2 = 0;
          for (var k = 0; k < d.length; k += 16) h2 = (h2 * 31 + d[k] + d[k + 1] * 3 + d[k + 2] * 7 + d[k + 3] * 11) >>> 0;
          return h2 + ':' + sp.canvas.width + 'x' + sp.canvas.height;
        }
        var sp1 = OMD.hd.getMonsterSprite('endlessLord', 'boss', 0, 1), sp2 = OMD.hd.getMonsterSprite('endlessLord', 'boss', 0, 2), sp3 = OMD.hd.getMonsterSprite('endlessLord', 'boss', 0, 3), sp4 = OMD.hd.getMonsterSprite('endlessLord', 'boss', 0, 4), sp5 = OMD.hd.getMonsterSprite('endlessLord', 'boss', 0, 5), sp6 = OMD.hd.getMonsterSprite('endlessLord', 'boss', 0, 6);
        var a = stats(sp1.canvas), b2 = stats(sp2.canvas), c3 = stats(sp3.canvas), c4 = stats(sp4.canvas), c5 = stats(sp5.canvas), c6 = stats(sp6.canvas);
        var sigs = [sp1, sp2, sp3, sp4, sp5, sp6].map(sig);
        var distinct = true;
        for (var x = 0; x < sigs.length; x++) for (var y = x + 1; y < sigs.length; y++) if (sigs[x] === sigs[y]) distinct = false;
        // 플레시 프레임도 티어별로 생성 가능해야 함
        var flashOk = stats(OMD.hd.getMonsterSprite('endlessLord', 'boss', 'flash', 4).canvas).opaque > 100;
        var grow, realMode = !!(sp1 && sp1.real);
        if (realMode) {
          // 실사 컷아웃: 티어별로 서로 다른 고유 아트(endless1..6) + 명목 키·면적 증가
          var keys = [sp1, sp2, sp3, sp4, sp5, sp6].map(function (s) { return s.key; });
          var keySet = {}; keys.forEach(function (k) { keySet[k] = 1; });
          var keysOk = Object.keys(keySet).length === 6 && keys.join() === 'endless1,endless2,endless3,endless4,endless5,endless6';
          grow = keysOk && distinct && sp6.nominalH > sp1.nominalH && sp6.nominalH > sp5.nominalH && sp5.nominalH > sp3.nominalH &&
            a.opaque > 2000 && b2.opaque > 2000 && c3.opaque > 2000 && c4.opaque > 2000 && c5.opaque > 2000 && c6.opaque > 2000 &&
            c3.w >= 260 && c6.h >= 400;
          spriteDetail = 'REAL cutouts T1 ' + sp1.key + ' ' + a.w + 'x' + a.h + '/' + a.opaque + 'px → T2 ' + sp2.key + ' → T3 ' + c3.w + 'x' + c3.h + '/' + c3.opaque + ' → T4 ' + sp4.key + ' → T5 ' + sp5.key + ' → T6 ' + sp6.key + ' ' + c6.w + 'x' + c6.h + '/' + c6.opaque + ' (grow=' + grow + ', distinct=' + distinct + ', flash=' + flashOk + ')';
        } else {
          grow = b2.opaque > a.opaque && c3.opaque > b2.opaque * 1.15 && c4.opaque > c3.opaque && c5.opaque > a.opaque * 1.4 && c6.opaque > a.opaque * 1.5 && c6.w > a.w && c6.h > a.h && sp6.nominalH > sp1.nominalH;
          spriteDetail = 'HD vector T1 ' + a.w + 'x' + a.h + '/' + a.opaque + 'px → T2 ' + b2.opaque + ' → T3 ' + c3.w + 'x' + c3.h + '/' + c3.opaque + ' → T4 ' + c4.opaque + ' → T5 ' + c5.opaque + ' → T6 ' + c6.w + 'x' + c6.h + '/' + c6.opaque + ' (grow=' + grow + ', distinct=' + distinct + ', flash=' + flashOk + ')';
        }
        ok = ok && grow && distinct && flashOk;
      }
      return { pass: ok, detail: 'tiers=' + tiers + ' | ' + D0.ENDLESS_TIERS.map(function (t) { return 'S' + t.minStage + '+→T' + t.tier + ' ' + t.title + ' ' + t.name + '(' + t.features.length + ')'; }).join(', ') + ' | ' + spriteDetail };
    });

    /* 32. 무한 모드 스탯·보상 스케일 & 종료 결과(도달 단계·처치·최대 콤보·보상 100%·최고 기록 갱신) */
    check('endless: monster/reward scaling rises per stage and run end records stage/kills/maxCombo/full loot', function () {
      return withBattleEnv(function () {
        var B = OMD.battle, D0 = OMD.DATA;
        var r1 = D0.endlessReward(1), r5 = D0.endlessReward(5), r10 = D0.endlessReward(10), r20 = D0.endlessReward(20);
        var sc1 = D0.endlessScale(1), sc10 = D0.endlessScale(10), sc20 = D0.endlessScale(20);
        var scaleOk = sc1.hp === 1 && sc1.atk === 1 && sc10.hp > 4 && sc10.atk > 2.5 && sc10.def > 2 && sc20.hp > sc10.hp * 4 && sc20.atk > sc10.atk * 2 &&
          r5.gold > r1.gold && r10.gold > r5.gold && r20.gold > r10.gold && r10.gems > r5.gems && r20.mats > r10.mats && r10.exp > r5.exp && r20.itemMinRarity >= 2 && r10.itemChance > 0;
        OMD.game.state = OMD.save.defaultState();
        var goldStart = OMD.game.state.gold, gemsStart = OMD.game.state.gems, matsStart = OMD.game.state.mats;
        var s0 = B.start('endless');
        if (!s0.ok) return { pass: false, detail: 'start failed' };
        var r = B.getState();
        B.setSpeed(3);
        autoClear(B); B.advance(); autoClear(B);
        var lootAtStage1 = { gold: r.loot.gold, gems: r.loot.gems, mats: r.loot.mats, kills: r.kills, cleared: r.endless.cleared };
        r.maxCombo = Math.max(r.maxCombo, 3);
        var maxComboAtEnd = r.maxCombo, killsAtEnd = r.kills;
        // 쓰러짐 → 결과 기록
        B.defeat();
        var res = r.result, st = OMD.game.state;
        var resOk = r.phase === 'defeat' && res && res.kind === 'endless' && res.reached === 1 && res.cleared === 1 && res.kills === killsAtEnd && res.maxCombo === maxComboAtEnd && res.best === 1 && res.isNewBest === true && res.lines.length > 0;
        var fullLoot = st.gold >= goldStart + lootAtStage1.gold && st.gems >= gemsStart + lootAtStage1.gems && st.mats >= matsStart + lootAtStage1.mats;
        var saved = OMD.save.loadState().endlessBest === 1;
        // 두 번째 런: STAGE 2 진입 후 죽어도 최고 기록은 2로 갱신(도달 단계)
        B.restart(); var r2 = B.getState(); B.setSpeed(3);
        var restartOk = r2.isEndless && r2.endless.stage === 1 && r2.endless.bestAtStart === 1 && r2.endless.cleared === 0;
        autoClear(B); B.advance(); autoClear(B); B.advance();
        var atStage2 = r2.endless.stage === 2 && r2.endless.timing.atkDur < 1.15;
        r2.player.hp = 1; B.defeat();
        var res2 = r2.result;
        var endOk = res2 && res2.reached === 2 && res2.cleared === 1 && res2.best === 2 && OMD.game.state.endlessBest === 2;
        var ok = scaleOk && resOk && fullLoot && saved && restartOk && atStage2 && endOk;
        return { pass: ok, detail: 'scale S10 hp×' + sc10.hp + ' atk×' + sc10.atk + ' def×' + sc10.def + ' S20 hp×' + sc20.hp + ' atk×' + sc20.atk + ' | reward S1 g' + r1.gold + '/gem' + r1.gems + '/m' + r1.mats + ' → S5 g' + r5.gold + ' → S10 g' + r10.gold + '/gem' + r10.gems + '/m' + r10.mats + ' → S20 g' + r20.gold + '/m' + r20.mats + ' | run1 reached=' + res.reached + ' cleared=' + res.cleared + ' kills=' + res.kills + ' maxCombo=' + res.maxCombo + ' best=' + res.best + ' newBest=' + res.isNewBest + ' loot(' + lootAtStage1.gold + 'g/' + lootAtStage1.gems + 'gem/' + lootAtStage1.mats + 'm) full=' + fullLoot + ' saved=' + saved + ' | run2 restart=' + restartOk + ' stage2=' + atStage2 + ' end best=' + (res2 && res2.best) + ' reached=' + (res2 && res2.reached) };
      });
    });

    /* 33. i18n: 기본 언어 영어(en) — 신규/구세이브 모두, KO 토글 시 한국어 복원 */
    check('i18n: English is the default language (new & legacy saves), KO toggle restores Korean', function () {
      if (!OMD.i18n) return { pass: false, detail: 'OMD.i18n missing' };
      var def = OMD.save.defaultState();
      var defOk = def.settings.lang === 'en';
      var legacyOk = false;
      try {
        var backup = localStorage.getItem(OMD.save.SAVE_KEY);
        var old = OMD.save.defaultState(); delete old.settings.lang; old.gold = 321;
        localStorage.setItem(OMD.save.SAVE_KEY, JSON.stringify(old));
        var loaded = OMD.save.loadState();
        legacyOk = loaded.settings.lang === 'en' && loaded.gold === 321;
        if (backup === null) localStorage.removeItem(OMD.save.SAVE_KEY); else localStorage.setItem(OMD.save.SAVE_KEY, backup);
      } catch (e) {}
      var prevLang = OMD.i18n.lang;
      OMD.i18n.setLang('en');
      var enOk = OMD.i18n.translateString('던전 입장 ⚔') === 'Enter Dungeon ⚔' && OMD.i18n.translateString('골드 +12') === 'Gold +12' &&
        OMD.i18n.translateString('무한 모드') === 'Endless Mode' && OMD.i18n.translateString('Ⅰ 혼돈의 문지기') === 'Ⅰ Gatekeeper of Chaos' &&
        OMD.i18n.translateString('PERFECT!') === 'PERFECT!' && OMD.i18n.translateString('1 / 5층') === '1 / 5';
      OMD.i18n.setLang('ko');
      var koOk = OMD.i18n.translateString('던전 입장 ⚔') === '던전 입장 ⚔' && OMD.i18n.translateString('무한 모드') === '무한 모드';
      OMD.i18n.setLang(prevLang);
      return { pass: defOk && legacyOk && enOk && koOk, detail: 'default lang=' + def.settings.lang + ', legacy merge lang=en: ' + legacyOk + ', EN sample ok=' + enOk + ' ("던전 입장 ⚔"→"' + OMD.i18n.translateString('던전 입장 ⚔') + '"), KO toggle ok=' + koOk + ', dict keys=' + Object.keys(OMD.i18n.dict).length };
    });

    /* 34. 패링 터치: 너무 이른 탭은 패링 기회를 소모하지 않는다 (다시 탭하면 PARRY 가능 · 0.4초 전환 대기 유지) */
    check('parry touch: too-early tap does not burn the attempt; later PARRY works, 0.4s gap kept', function () {
      return withBattleEnv(function () {
        var B = OMD.battle, P = B.PARRY;
        var r = prepDuel(3);
        var hp0 = r.player.hp, eHp0 = r.enemies[0].hp;
        var earlyPos = 0.5 - P.guardHalf - 0.05; // 판정 구간 전 (too early)
        r.parry.pos = earlyPos;
        var r1 = B.tapParry();
        var earlyOk = r1.ok === false && r1.grade === 'EARLY' && r.parry.active === true && r.parry.pressed === false && r.player.hp === hp0 && r.turnGap === 0;
        var lockOk = P.earlyLock > 0 && Math.abs(r.parry.earlyT - P.earlyLock) < 1e-9;
        // earlyLock 동안의 재탭은 무시(연타 방지) — 기회는 계속 남아 있다
        r.parry.pos = 0.5 - P.guardHalf - 0.01;
        var r2 = B.tapParry();
        var spamOk = r2.ok === false && r2.grade === 'EARLY' && r.parry.active === true && r.parry.pressed === false;
        // earlyLock은 실시간(rawDt) 기준 — ×3 배속에서도 같은 시간이 흐른 뒤 재입력 가능
        var waited = 0; while (r.parry.earlyT > 0 && waited < 1) { B.update(1 / 60); waited += 1 / 60; }
        var lockTimeOk = waited >= P.earlyLock - 0.02 && waited <= P.earlyLock + 0.03;
        // 이제 정확한 중앙 탭 → PARRY! (피해 0 + 반격 + 콤보 +1 + 0.4초 전환)
        r.parry.pos = 0.5;
        var comboBefore = r.combo;
        var r3 = B.tapParry();
        var comboAfterParry = r.combo;
        var parryOk = r3.ok === true && r3.grade === 'PARRY' && r.parryStats.parry === 1 && r.enemies[0].hp < eHp0 && r.player.hp === hp0 && comboAfterParry === comboBefore + P.comboGain && r.turnGap === P.transitionGap && r.gauge.active === false;
        // 중복 탭은 한 번만 처리된다
        var r4 = B.tapParry();
        var doubleOk = r4.ok === false && r.parryStats.parry === 1;
        // 0.4초 전환 대기 동안 입력 무시 → 대기 후 게이지 오픈
        var atk0 = r.timingStats.attacks;
        var gapBlocked = B.tapAttack().ok === false && B.tapParry().ok === false;
        var adv = advanceUntil(r, function (s) { return s.gauge.active; }, 1.2, 1 / 60);
        var gapOk = adv.t >= 0.4 - 1e-6 && adv.t <= 0.44 && !adv.openedAt350 && r.timingStats.attacks === atk0;
        var afterOk = B.tapAttack().ok === true && r.timingStats.attacks === atk0 + 1;
        var ok = earlyOk && lockOk && spamOk && lockTimeOk && parryOk && doubleOk && gapBlocked && gapOk && afterOk;
        return { pass: ok, detail: 'early tap pos=' + earlyPos.toFixed(2) + ' → ok=' + r1.ok + ' grade=' + r1.grade + ', parry stays active=' + earlyOk + ' (pressed at that time=false, hp ' + hp0 + '→' + Math.round(hp0) + '), earlyLock=' + P.earlyLock + 's rearmed after ' + waited.toFixed(3) + 's, spam tap ignored=' + spamOk + ', then center PARRY=' + parryOk + ' (counter ' + (r3.counter || 0) + ', combo ' + comboBefore + '→' + comboAfterParry + '), double tap ignored=' + doubleOk + ', taps in 0.4s gap ignored=' + gapBlocked + ', gauge opened at ' + adv.t.toFixed(3) + 's, attack after gap=' + afterOk };
      });
    });

    /* 35. 패링 터치: 너무 늦은 탭은 기존대로 입력을 소모하고 타임아웃 피격 */
    check('parry touch: late tap still consumes the single attempt (timeout MISS → full damage, 0.4s gap)', function () {
      return withBattleEnv(function () {
        var B = OMD.battle, P = B.PARRY;
        var r = prepDuel(3);
        var hp0 = r.player.hp;
        r.parry.pos = 0.5 + P.guardHalf + 0.05; // 판정 구간 이후 (too late)
        var l1 = B.tapParry();
        var lateOk = l1.ok === true && l1.grade === 'MISS' && r.parry.pressed === true && r.parry.active === true && r.parryStats.miss === 1;
        var l2 = B.tapParry();
        var lockedOk = l2.ok === false && r.parryStats.miss === 1;
        var t = 0; while (r.parry.active && t < 1.5) { B.update(1 / 60); t += 1 / 60; }
        var dmgOk = !r.parry.active && r.player.hp < hp0 && r.turnGap > 0.39 && r.turnGap <= 0.4 && r.gauge.active === false;
        var ok = lateOk && lockedOk && dmgOk;
        return { pass: ok, detail: 'late tap pos=0.77 → grade=' + l1.grade + ', pressed=' + r.parry.pressed + ', second tap ignored=' + lockedOk + ', timeout after ' + t.toFixed(2) + 's → hp ' + hp0 + '→' + Math.round(r.player.hp) + ', gap=' + r.turnGap.toFixed(3) + 's' };
      });
    });

    /* 36. 패링 터치: 누름(pointerdown) 1회 처리 + 합성 click 이중 발동 방지 · 키보드 click 폴백 */
    check('parry touch: pointerdown press counts once, trailing click is skipped, keyboard/fallback click still works', function () {
      var B = OMD.battle;
      var g1 = B._makePressClickDeduper(700);
      var d1 = g1.down();
      g1.up(1000);
      var synClick = g1.click(1005); // 같은 탭에서 뒤따라오는 합성 click → 건너뜀
      var kbClick = g1.click(2000);  // 키보드/폴백 click → 처리
      var g2 = B._makePressClickDeduper(700);
      g2.down(); g2.up(1000);
      var heldClick = g2.click(1500); // 길게 누르고 뗀 뒤의 click (400ms 뒤) → 건너뜀
      var afterWin = g2.click(1800);  // 유예 시간이 지난 click → 처리
      var g3 = B._makePressClickDeduper(700);
      g3.down(); g3.cancel();
      var afterCancel = g3.click(1010); // 취소된 포인터 뒤의 click → 처리
      var ok = d1 === true && synClick === false && kbClick === true && heldClick === false && afterWin === true && afterCancel === true;
      return { pass: ok, detail: 'down→processed=' + d1 + ', click 5ms after release skipped=' + (synClick === false) + ', keyboard click handled=' + kbClick + ', 400ms-after-release click skipped=' + (heldClick === false) + ', click after dedupe window handled=' + afterWin + ', click after pointercancel handled=' + afterCancel };
    });

    /* 37. 패링 터치: 전투 필드 영역(캔버스·타이밍 바·적 HUD)은 필드 탭, 버튼·스킬·패널은 컨트롤로 분리 */
    check('parry touch: field targets (canvas/timing bar/HUD) accepted; buttons, skills, potion, panel excluded', function () {
      var B = OMD.battle;
      var cv = document.createElement('canvas'); cv.id = 'battleCanvas';
      var wrap = document.createElement('div'); wrap.className = 'battle-canvas-wrap'; wrap.appendChild(cv);
      var hud = document.createElement('div'); hud.className = 'enemy-hud';
      var topTitle = document.createElement('div'); topTitle.className = 'battle-title';
      var par = document.createElement('button'); par.id = 'btParry';
      var pot = document.createElement('button'); pot.id = 'btPotion';
      var actions = document.createElement('div'); actions.className = 'battle-actions';
      var skillBtn = document.createElement('button'); skillBtn.setAttribute('data-skill', 'strike'); actions.appendChild(skillBtn);
      var panel = document.createElement('div'); panel.id = 'battleOverlayPanel'; panel.className = 'battle-panel hidden'; var pbtn = document.createElement('button'); pbtn.setAttribute('data-act', 'next'); panel.appendChild(pbtn);
      var langBtn = document.createElement('button'); langBtn.id = 'btnLangBattle'; langBtn.setAttribute('data-act', 'toggle-lang');
      var fieldOk = B._isBattleControlTarget(cv) === false && B._isBattleControlTarget(wrap) === false && B._isBattleControlTarget(hud) === false && B._isBattleControlTarget(topTitle) === false;
      var ctrlOk = B._isBattleControlTarget(par) === true && B._isBattleControlTarget(pot) === true && B._isBattleControlTarget(skillBtn) === true && B._isBattleControlTarget(pbtn) === true && B._isBattleControlTarget(panel) === true && B._isBattleControlTarget(langBtn) === true;
      var ok = fieldOk && ctrlOk;
      return { pass: ok, detail: 'field taps accepted (canvas=' + (B._isBattleControlTarget(cv) === false) + ', wrap=' + (B._isBattleControlTarget(wrap) === false) + ', enemyHud=' + (B._isBattleControlTarget(hud) === false) + ', title=' + (B._isBattleControlTarget(topTitle) === false) + ') | controls excluded (parryBtn=' + (B._isBattleControlTarget(par) === true) + ', potionBtn=' + (B._isBattleControlTarget(pot) === true) + ', skillBtn=' + (B._isBattleControlTarget(skillBtn) === true) + ', panel=' + (B._isBattleControlTarget(panel) === true) + ', panelBtn=' + (B._isBattleControlTarget(pbtn) === true) + ', langBtn=' + (B._isBattleControlTarget(langBtn) === true) + ')' };
    });

    /* 38. i18n 실시간 토글: DOM을 다시 그리지 않고 EN↔KO 즉시 전환 (패링·포션·프롬프트·무한 모드·단위) */
    check('i18n: live EN↔KO toggle rewrites visible DOM text in place (parry/potion/prompt/endless/units)', function () {
      if (!OMD.i18n) return { pass: false, detail: 'OMD.i18n missing' };
      var prev = OMD.i18n.lang;
      var phone = document.createElement('div'); phone.id = 'phone';
      phone.innerHTML = '<span id="lt1">패링</span><span id="lt2">포션</span><span id="lt3">적 공격 타이밍에 맞춰 누르세요</span><span id="lt4">무한 모드</span><span id="lt5">1.2만</span><span id="lt6">던전 입장 ⚔</span><span id="lt7">기본 보스 + 작은 왕관과 무기</span>';
      document.body.appendChild(phone);
      function txt(id) { var e = phone.querySelector('#' + id); return e ? e.textContent : ''; }
      OMD.i18n.setLang('en');
      var enOk = txt('lt1') === 'Parry' && txt('lt2') === 'Potion' && txt('lt3') === 'Press on the enemy attack timing' && txt('lt4') === 'Endless Mode' && txt('lt5') === '12K' && txt('lt6') === 'Enter Dungeon ⚔' && txt('lt7') === 'Base boss + a small crown and weapon';
      var enSnap = [txt('lt1'), txt('lt2'), txt('lt3'), txt('lt4'), txt('lt5'), txt('lt6'), txt('lt7')].join(' | ');
      OMD.i18n.setLang('ko');
      var koOk = txt('lt1') === '패링' && txt('lt2') === '포션' && txt('lt3') === '적 공격 타이밍에 맞춰 누르세요' && txt('lt4') === '무한 모드' && txt('lt5') === '1.2만' && txt('lt6') === '던전 입장 ⚔' && txt('lt7') === '기본 보스 + 작은 왕관과 무기';
      OMD.i18n.setLang(prev);
      document.body.removeChild(phone);
      return { pass: enOk && koOk, detail: 'EN=[' + enSnap + '] | KO restored=' + koOk };
    });

    /* 39. 실사(포토리얼) 에셋 엔진: 9테마 배경·전 몬스터 매핑·무한 6티어·컷아웃/피격 실루엣/배경 렌더 */
    check('real: photoreal asset manifest complete (9 backgrounds, all monsters mapped, 6 endless tiers) and real sprites/background render', function () {
      var R = OMD.real;
      if (!R) return { pass: false, detail: 'OMD.real missing' };
      var themes = Object.keys(OMD.hd.THEMES);
      var bgMissing = themes.filter(function (th) { return !R.BG[th] || R.BG_KEYS.indexOf(R.BG[th]) < 0; });
      var monIds = Object.keys(OMD.DATA.MONSTERS);
      var unMapped = monIds.filter(function (id) { var k = R.assetFor(id, 1); return !k || R.SPRITE_KEYS.indexOf(k) < 0; });
      var tiersOk = R.ENDLESS.length === 6 && R.ENDLESS.every(function (k, i) { return R.assetFor('endlessLord', i + 1) === k && R.SPRITE_KEYS.indexOf(k) >= 0; });
      var variantsOk = Object.keys(R.VARIANT_BASE).every(function (v) { return R.SPRITE_KEYS.indexOf(v) >= 0 && R.SPRITE_KEYS.indexOf(R.VARIANT_BASE[v]) >= 0; });
      var manifestOk = themes.length >= 9 && bgMissing.length === 0 && unMapped.length === 0 && tiersOk && variantsOk && R.SPRITE_KEYS.length === 53 && R.BG_KEYS.length === 9 && R.allKeys().length === 62;
      // 실사 에셋이 로드된 상태라면 실제 렌더 경로 검증
      var active = false, realDetail = 'assets not preloaded (vector fallback active)';
      if (R.isLoaded('hero') && R.isLoaded('goblin') && R.isLoaded('endless6') && R.isLoaded('bg_cave')) {
        active = true;
        var hs = R.heroSprite('idle', 0), atk = [0, 1, 2, 3, 4].map(function (f) { return R.heroSprite('attack', f); });
        var ms = R.monsterSprite('goblin', 'normal', 0), mf = R.monsterSprite('goblin', 'normal', 'flash');
        var bs = R.monsterSprite('endlessLord', 'boss', 0, 6);
        var bgc = document.createElement('canvas'); bgc.width = 130; bgc.height = 110;
        var bctx = bgc.getContext('2d');
        var bgDrawn = R.drawBg(bctx, 130, 110, 'cave', 1.5, {});
        var bd = bctx.getImageData(0, 0, 130, 110).data, bcol = {}, blit = 0;
        for (var i = 0; i < bd.length; i += 4) { if (bd[i + 3] > 0) blit++; if ((i / 4) % 5 === 0) bcol[(bd[i] >> 3 << 10) | (bd[i + 1] >> 3 << 5) | (bd[i + 2] >> 3)] = 1; }
        function alphaStats(cv) {
          var d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data, opq = 0, tr = 0, semi = 0, white = 0, cols = {};
          for (var j = 0; j < d.length; j += 4) {
            var al = d[j + 3]; if (al === 0) { tr++; continue; } opq++; if (al < 250) semi++;
            if (d[j] > 250 && d[j + 1] > 250 && d[j + 2] > 250) white++;
            cols[(d[j] >> 4 << 8) | (d[j + 1] >> 4 << 4) | (d[j + 2] >> 4)] = 1;
          }
          return { opq: opq, tr: tr, semi: semi, white: white, cols: Object.keys(cols).length };
        }
        var hsA = alphaStats(hs.canvas), msA = alphaStats(ms.canvas), mfA = alphaStats(mf.canvas), bsA = alphaStats(bs.canvas);
        var atkDiff = 0;
        for (var f = 1; f < atk.length; f++) {
          var fa = atk[f - 1].canvas.getContext('2d').getImageData(0, 0, atk[0].canvas.width, atk[0].canvas.height).data;
          var fb = atk[f].canvas.getContext('2d').getImageData(0, 0, atk[0].canvas.width, atk[0].canvas.height).data;
          for (var q = 0; q < fa.length; q += 4) if (fa[q] !== fb[q] || fa[q + 3] !== fb[q + 3]) { atkDiff++; break; }
        }
        var realOk = hs.real === true && ms.real === true && bs.real === true && bs.key === 'endless6' &&
          hsA.opq > 20000 && hsA.tr > 5000 && hsA.cols > 120 && hsA.semi > 500 && atkDiff >= 4 &&
          msA.opq > 8000 && msA.cols > 100 && mfA.white > 5000 && mfA.white === mfA.opq &&
          bsA.opq > 20000 && bgDrawn === true && blit > 130 * 110 * 0.9 && Object.keys(bcol).length > 40;
        manifestOk = manifestOk && realOk;
        realDetail = 'active=9/9 preloaded (' + R.loadedCount() + ' loaded) | hero ' + hs.canvas.width + 'x' + hs.canvas.height + ' colors=' + hsA.cols + ' AA=' + hsA.semi + ' atkFramesDiff=' + atkDiff + '/4 | goblin colors=' + msA.cols + ' flashWhite=' + mfA.white + '/' + mfA.opq + ' | T6 ' + bs.canvas.width + 'x' + bs.canvas.height + ' | bg colors=' + Object.keys(bcol).length;
      }
      return { pass: manifestOk, detail: 'themes=' + themes.length + ' bgMissing=' + bgMissing.length + ' monsters=' + monIds.length + ' unmapped=' + unMapped.length + ' variants=' + Object.keys(R.VARIANT_BASE).length + ' keys=' + R.allKeys().length + ' | ' + realDetail };
    });

    /* 40. 공격·피격 모션: 히어로 와인드업→런지(잔상)→타격 홀드→복귀, 스킬 도약, 패링 가드→카운터 런지, 몬스터 와인드업·돌진·리코일 */
    check('motion: hero wind-up→lunge(afterimage)→hit-hold→return, skill leap, parry guard→counter, monster wind-up/lunge/recoil', function () {
      var B = OMD.battle, M = B && B._motion;
      if (!M) return { pass: false, detail: 'OMD.battle._motion missing' };
      var H = M.HERO_MOTION;
      function hero(kind, frac, power) {
        var d = H[kind];
        return M.computeHeroPose({ kind: kind, t: d.dur * frac, dur: d.dur, power: power === undefined ? 1 : power }, 158, 90);
      }
      // 1) 기본 공격: 당겨서 웅크림(와인드업 + 글린트) → 전방 런지(+잔상 2개, 기울임·가로 스트레치·도약) → 타격 홀드(미세 정지) → 스프링 복귀
      var wind = hero('attack', 0.15), lunge = hero('attack', 0.38), holdA = hero('attack', 0.50), holdB = hero('attack', 0.57), ret = hero('attack', 0.80), end = hero('attack', 0.995);
      var freeze = Math.abs(holdA.dx - holdB.dx) < 0.01 && Math.abs(holdA.rot - holdB.rot) < 0.01;
      var okAttack = wind.dx < -5 && wind.rot < -0.08 && wind.glint > 0.2 &&
        lunge.dx > 40 && lunge.dx < 95 && lunge.rot > 0.1 && lunge.sx > 1.08 && lunge.dy < 0 && lunge.ghosts && lunge.ghosts.length >= 2 && lunge.ghosts[0].alpha > 0.05 &&
        holdA.dx >= 88 && freeze && holdA.frame === 3 &&
        ret.dx < holdB.dx && ret.dx > 0 && ret.dy < 0 &&
        Math.abs(end.dx) < 2 && Math.abs(end.rot) < 0.05;
      // 2) 스킬: 더 높이 도약 + 잔상 3개 + 큰 곡예
      var skL = hero('skill', 0.26), skH = hero('skill', 0.50), skE = hero('skill', 0.995);
      var okSkill = skL.dx > 40 && skL.dy < -30 && skL.ghosts && skL.ghosts.length >= 3 && skH.rot > 0.3 && skH.sx > 1.15 && Math.abs(skE.dx) < 2;
      // 3) 패링: 가드 전진 → 카운터 런지(잔상) → 복귀
      var pg = hero('parry', 0.15), pc = hero('parry', 0.62), pe = hero('parry', 0.995);
      var okParry = pg.dx > 15 && pg.dx < 45 && pc.dx > 70 && pc.ghosts && pc.ghosts.length >= 2 && Math.abs(pe.dx) < 3;
      // 4) 히어로 피격 리코일(뒤로 + 기울임 + 플래시)
      var hu = hero('hurt', 0.2), okHurt = hu.dx < -8 && hu.rot < -0.05 && hu.flash > 0.2;
      // 5) 몬스터: 패링 경보 와인드업(뒤로 당김·웅크림·기울임·차지), 돌진(히어로 앞까지 + 잔상), 피격 넉백 리코일
      var L = { w: 420, h: 552, playerX: 100, slots: [{ x: 300, groundY: 474, size: 150 }] };
      function mon(state, parry) { return M.computeEnemyPose(state, 0, L, 150, 158, 1.0, parry); }
      var tWind = mon({ alive: true, recoilT: 0, motion: null }, { active: true, pos: 0.4, enemyIdx: 0 });
      var tLunge = mon({ alive: true, recoilT: 0, motion: { kind: 'lunge', t: 0.06, dur: M.MON_MOTION.lunge.dur } }, { active: false });
      var eRec = { alive: true, recoilT: 0.14, recoilDur: 0.28, recoilDist: 62, recoilRot: 0.4, motion: null };
      var tRec = mon(eRec, { active: false });
      var okWind = tWind.dx > 8 && tWind.rot > 0.08 && tWind.sx > 1.05 && tWind.sy < 0.9 && tWind.charge > 0.8;
      var okLunge = tLunge.dx < -60 && tLunge.rot < -0.15 && tLunge.sx > 1.05 && tLunge.ghosts && tLunge.ghosts.length >= 2 && tLunge.dy < 0;
      var okRecoil = tRec.dx > 8 && tRec.rot > 0.1 && tRec.flash > 0.2;
      var ok = okAttack && okSkill && okParry && okHurt && okWind && okLunge && okRecoil;
      return { pass: ok, detail: 'atk wind(dx=' + wind.dx.toFixed(0) + ',rot=' + wind.rot.toFixed(2) + ') lunge(dx=' + lunge.dx.toFixed(0) + ',ghosts=' + (lunge.ghosts ? lunge.ghosts.length : 0) + ') holdFreeze=' + freeze + ' ret=' + ret.dx.toFixed(0) + ' | skill leap dy=' + skL.dy.toFixed(0) + ' ghosts=' + (skL.ghosts ? skL.ghosts.length : 0) + ' | parry guard→counter dx=' + pc.dx.toFixed(0) + ' | hurt dx=' + hu.dx.toFixed(0) + ' | mon windup dx=' + tWind.dx.toFixed(0) + ' sy=' + tWind.sy.toFixed(2) + ' charge=' + tWind.charge.toFixed(2) + ' | lunge dx=' + tLunge.dx.toFixed(0) + ' ghosts=' + (tLunge.ghosts ? tLunge.ghosts.length : 0) + ' | recoil dx=' + tRec.dx.toFixed(0) + ' rot=' + tRec.rot.toFixed(2) + ' flash=' + tRec.flash.toFixed(2) };
    });

    var passed = results.filter(function (r) { return r.pass; }).length;
    var summary = { total: results.length, passed: passed, failed: results.length - passed, results: results };
    if (typeof console !== 'undefined') {
      console.log('[OMD tests] ' + passed + '/' + results.length + ' passed');
      results.forEach(function (r) { console.log((r.pass ? 'PASS' : 'FAIL') + ' - ' + r.name + (r.detail ? ' :: ' + r.detail : '')); });
    }
    return summary;
  }

  OMD.tests = { run: run, mulberry32: mulberry32 };
})();
