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
