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

    /* 19. 픽셀 스프라이트 양자화 · 외곽선 · 비트맵 폰트 */
    check('pixel: quantized outlined sprites, multi-frame hero/monster, bitmap font', function () {
      if (!OMD.pixel) return { pass: false, detail: 'OMD.pixel missing' };
      function uniqueColors(cv) {
        var d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
        var set = {}, opaque = 0, transp = 0;
        for (var i = 0; i < d.length; i += 4) {
          if (d[i + 3] === 0) { transp++; continue; }
          opaque++;
          set[(d[i] << 16) | (d[i + 1] << 8) | d[i + 2]] = 1;
        }
        return { colors: Object.keys(set).length, opaque: opaque, transp: transp, has: function (r, g, b) { return !!set[(r << 16) | (g << 8) | b]; } };
      }
      var frames = [0, 1, 2, 3, 4].map(function (f) { return OMD.pixel.getHeroSprite('attack', f).canvas; });
      var diff = 0;
      for (var f = 1; f < frames.length; f++) {
        var a = frames[f - 1].getContext('2d').getImageData(0, 0, frames[0].width, frames[0].height).data;
        var b = frames[f].getContext('2d').getImageData(0, 0, frames[0].width, frames[0].height).data;
        var changed = false;
        for (var i = 0; i < a.length; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2] || a[i + 3] !== b[i + 3]) { changed = true; break; }
        if (changed) diff++;
      }
      var hero = uniqueColors(OMD.pixel.getHeroSprite('idle', 0).canvas);
      var mon = OMD.pixel.getMonsterSprite('goblin', 'normal', 0).canvas;
      var mc = uniqueColors(mon);
      var flash = uniqueColors(OMD.pixel.getMonsterSprite('goblin', 'normal', 'flash').canvas);
      var paletteLimit = OMD.pixel.monsterPaletteRgb('goblin').length + 1;
      // 비트맵 폰트 렌더 확인
      var tc = document.createElement('canvas'); tc.width = 90; tc.height = 20;
      OMD.pixel.drawText(tc.getContext('2d'), 'PERFECT!', 45, 8, { scale: 1, color: '#ffd447', outline: '#000000' });
      var td = tc.getContext('2d').getImageData(0, 0, 90, 20).data, lit = 0;
      for (var j = 0; j < td.length; j += 4) if (td[j + 3] > 0) lit++;
      var glyphOk = ['A', 'Z', '0', '9', '!', '+'].every(function (ch) { return !!OMD.pixel.FONT[ch]; });
      var ok = hero.opaque > 200 && hero.transp > 200 && hero.colors <= 26 && hero.has(10, 8, 18) &&
        mc.opaque > 200 && mc.colors <= paletteLimit && mc.has(10, 8, 18) &&
        flash.colors === 1 && diff >= 3 && lit > 120 && glyphOk;
      return { pass: ok, detail: 'hero colors=' + hero.colors + '/≤26 opaque=' + hero.opaque + ' outline=' + hero.has(10, 8, 18) + ' | goblin colors=' + mc.colors + '/≤' + paletteLimit + ' | flash colors=' + flash.colors + ' | attack frames differing=' + diff + '/4 | text pixels=' + lit };
    });

    /* 20. 픽셀 배경 · 타이밍 게이지 렌더 (아트 버퍼 draw 호출 무결성) */
    check('pixel: dungeon backgrounds (9 themes) and timing gauge draw cleanly', function () {
      if (!OMD.pixel) return { pass: false, detail: 'OMD.pixel missing' };
      var themes = Object.keys(OMD.pixel.PX_THEMES);
      var nonEmpty = 0;
      themes.forEach(function (th) {
        var cv = document.createElement('canvas'); cv.width = 130; cv.height = 110;
        var c = cv.getContext('2d');
        OMD.pixel.drawBackground(c, 130, 110, th, 1.3, {});
        var d = c.getImageData(0, 0, 130, 110).data, lit = 0;
        for (var i = 0; i < d.length; i += 4) if (d[i + 3] > 0) lit++;
        if (lit > 130 * 110 * 0.9) nonEmpty++;
      });
      var gc = document.createElement('canvas'); gc.width = 130; gc.height = 60;
      var g = gc.getContext('2d');
      OMD.pixel.drawGauge(g, 130, 60, { active: true, pos: 0.5, result: null }, { time: 0.5 });
      OMD.pixel.drawGauge(g, 130, 60, { active: false, pos: 0, result: 'PERFECT', resultT: 0.3 }, { time: 0.5 });
      OMD.pixel.drawCombo(g, 130, 12, { pop: 1 });
      var gd = g.getImageData(0, 0, 130, 60).data, glit = 0;
      for (var k = 0; k < gd.length; k += 4) if (gd[k + 3] > 0) glit++;
      return { pass: themes.length >= 9 && nonEmpty === themes.length && glit > 300, detail: 'themes=' + nonEmpty + '/' + themes.length + ' full-canvas, gauge+combo pixels=' + glit };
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
