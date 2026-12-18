/* ONE MORE DUNGEON — core logic: inventory, codex, stats, enhancement, synthesis, rewards */
(function () {
  'use strict';
  window.OMD = window.OMD || {};
  var MAX_ENH = 20;
  var SKILL_MAX_LV = 10;

  function getInst(state, uid) {
    if (!uid) return null;
    for (var i = 0; i < state.inventory.length; i++) if (state.inventory[i].uid === uid) return state.inventory[i];
    return null;
  }
  function slotOf(state, uid) {
    var eq = state.equipped;
    var keys = ['weapon', 'armor', 'ring', 'pet', 'skill1', 'skill2'];
    for (var i = 0; i < keys.length; i++) if (eq[keys[i]] === uid) return keys[i];
    return null;
  }
  function itemOf(inst) { return inst ? OMD.DATA.ITEM_MAP[inst.id] : null; }

  /* 아이템 획득: 최초 발견 → 인벤토리+도감, 중복 → 강화 재료 자동 변환 */
  function grantItem(state, itemId) {
    var item = OMD.DATA.ITEM_MAP[itemId];
    if (!item) return null;
    var R = OMD.DATA.RARITIES[item.rarity];
    var entry = state.codex[itemId];
    if (!entry) {
      state.codex[itemId] = { count: 1, firstAt: Date.now() };
      var inst = { uid: OMD.save.uid(state), id: itemId, enh: 0, at: Date.now() };
      state.inventory.push(inst);
      return { item: item, inst: inst, isNew: true, converted: null };
    }
    entry.count = (entry.count || 1) + 1;
    var mats = R.mat;
    var gold = R.mat * 10;
    state.mats += mats;
    state.gold += gold;
    return { item: item, inst: null, isNew: false, converted: { mats: mats, gold: gold } };
  }

  function equip(state, uid, skillSlot) {
    var inst = getInst(state, uid);
    if (!inst) return { ok: false, reason: '아이템을 찾을 수 없습니다.' };
    var item = itemOf(inst);
    if (item.type === 'skill') {
      var slot = skillSlot === 'skill2' ? 'skill2' : 'skill1';
      // 이미 다른 슬롯에 끼고 있으면 비우기
      if (state.equipped.skill1 === uid) state.equipped.skill1 = null;
      if (state.equipped.skill2 === uid) state.equipped.skill2 = null;
      state.equipped[slot] = uid;
      return { ok: true, slot: slot };
    }
    var key = item.type;
    // 같은 슬롯에 있었다면 유지
    state.equipped[key] = uid;
    return { ok: true, slot: key };
  }

  function unequip(state, slot) {
    if (state.equipped[slot]) { state.equipped[slot] = null; return true; }
    return false;
  }

  /* ============ 능력치 계산 ============ */
  function emptyPassive() {
    return { atkPct: 0, hpPct: 0, defPct: 0, critFlat: 0, critDmgPct: 0, skillDmgPct: 0, bossDmgPct: 0, lifestealPct: 0, goldPct: 0, cdPct: 0 };
  }
  var PASSIVE_KEYS = Object.keys(emptyPassive());

  function computeStats(state) {
    var L = state.level;
    var gear = { hp: 0, atk: 0, def: 0, crit: 0, critDmg: 0 };
    var p = emptyPassive();
    function addInst(inst) {
      if (!inst) return;
      var it = OMD.DATA.ITEM_MAP[inst.id];
      if (!it) return;
      var mul = 1 + 0.08 * (inst.enh || 0);
      if (it.stats) {
        if (it.stats.hp) gear.hp += it.stats.hp * mul;
        if (it.stats.atk) gear.atk += it.stats.atk * mul;
        if (it.stats.def) gear.def += it.stats.def * mul;
        if (it.stats.crit) gear.crit += it.stats.crit * mul;
        if (it.stats.critDmg) gear.critDmg += it.stats.critDmg * mul;
      }
      if (it.passive) {
        PASSIVE_KEYS.forEach(function (k) { if (it.passive[k]) p[k] += it.passive[k] * mul; });
      }
    }
    var eq = state.equipped;
    addInst(getInst(state, eq.weapon));
    addInst(getInst(state, eq.armor));
    addInst(getInst(state, eq.ring));
    addInst(getInst(state, eq.pet));
    addInst(getInst(state, eq.skill1));
    addInst(getInst(state, eq.skill2));

    var baseHp = 100 + 22 * (L - 1);
    var baseAtk = 14 + 4.4 * (L - 1);
    var baseDef = 5 + 1.7 * (L - 1);

    var maxHp = Math.round((baseHp + gear.hp) * (1 + p.hpPct / 100));
    var atk = Math.round((baseAtk + gear.atk) * (1 + p.atkPct / 100));
    var def = Math.round((baseDef + gear.def) * (1 + p.defPct / 100));
    var crit = Math.min(100, Math.round((5 + gear.crit + p.critFlat) * 10) / 10);
    var critDmg = Math.round(150 + gear.critDmg + p.critDmgPct);
    var power = Math.round(maxHp * 0.12 + atk * 5 + def * 4 + crit * 25 + (critDmg - 150) * 2.5 + (p.skillDmgPct + p.bossDmgPct) * 3);
    return {
      maxHp: maxHp, atk: atk, def: def, crit: crit, critDmg: critDmg,
      skillDmgPct: p.skillDmgPct, bossDmgPct: p.bossDmgPct, lifestealPct: Math.min(40, p.lifestealPct),
      goldPct: p.goldPct, cdPct: Math.min(60, p.cdPct), power: power
    };
  }

  /* ============ 강화 ============ */
  function enhanceCost(item, enh) {
    var R = OMD.DATA.RARITIES[item.rarity];
    var gold = Math.round(R.enhanceGold * (enh + 1) * Math.pow(1.12, enh));
    var mats = 1 + Math.floor(enh / 2) + item.rarity;
    return { gold: gold, mats: mats };
  }
  function enhanceItem(state, uid) {
    var inst = getInst(state, uid);
    if (!inst) return { ok: false, reason: '아이템을 찾을 수 없습니다.' };
    if (inst.enh >= MAX_ENH) return { ok: false, reason: '최대 강화 단계입니다.' };
    var item = itemOf(inst);
    var cost = enhanceCost(item, inst.enh);
    if (state.gold < cost.gold) return { ok: false, reason: '골드가 부족합니다.' };
    if (state.mats < cost.mats) return { ok: false, reason: '강화석이 부족합니다.' };
    state.gold -= cost.gold;
    state.mats -= cost.mats;
    inst.enh += 1;
    state.stats.totalEnhance = (state.stats.totalEnhance || 0) + 1;
    state.daily.counts.enhance = (state.daily.counts.enhance || 0) + 1;
    return { ok: true, cost: cost, enh: inst.enh, item: item };
  }

  /* ============ 합성 ============ */
  function synthesize(state, uidA, uidB, rng) {
    if (!uidA || !uidB || uidA === uidB) return { ok: false, reason: '서로 다른 아이템 2개를 선택해 주세요.' };
    var a = getInst(state, uidA), b = getInst(state, uidB);
    if (!a || !b) return { ok: false, reason: '아이템을 찾을 수 없습니다.' };
    if (slotOf(state, uidA) || slotOf(state, uidB)) return { ok: false, reason: '장착 중인 아이템은 합성할 수 없습니다.' };
    var ia = itemOf(a), ib = itemOf(b);
    if (ia.rarity !== ib.rarity) return { ok: false, reason: '같은 등급의 아이템끼리만 합성할 수 있습니다.' };
    if (ia.rarity >= 6) return { ok: false, reason: '초월 등급은 합성할 수 없습니다.' };
    var nextRarity = ia.rarity + 1;
    rng = rng || Math.random;
    var pool = OMD.DATA.ITEMS.filter(function (it) { return it.rarity === nextRarity; });
    var picked = pool[Math.floor(rng() * pool.length) % pool.length];
    // 소모
    state.inventory = state.inventory.filter(function (it) { return it.uid !== uidA && it.uid !== uidB; });
    state.stats.totalSynthesize = (state.stats.totalSynthesize || 0) + 1;
    var granted = grantItem(state, picked.id);
    return { ok: true, consumed: [ia, ib], item: picked, rarity: nextRarity, isNew: granted.isNew, converted: granted.converted };
  }

  /* ============ 경험치/레벨 ============ */
  function gainExp(state, amt) {
    var ups = 0;
    state.exp += Math.max(0, Math.floor(amt));
    var guard = 0;
    while (state.exp >= OMD.save.expNeeded(state.level) && guard < 100) {
      state.exp -= OMD.save.expNeeded(state.level);
      state.level += 1;
      ups++;
      guard++;
    }
    return ups;
  }

  /* ============ 액티브 스킬 ============ */
  function unlockedSkills(state) {
    return OMD.DATA.SKILLS.filter(function (s) { return state.level >= s.lv; }).map(function (s) {
      var lv = state.skills[s.id] || 1;
      return { def: s, lvl: lv, mult: s.mult ? s.mult * (1 + 0.12 * (lv - 1)) : null, healPct: s.healPct ? s.healPct * (1 + 0.08 * (lv - 1)) : null, buffAtkPct: s.buffAtkPct ? s.buffAtkPct * (1 + 0.06 * (lv - 1)) : null };
    });
  }
  function skillUpgradeCost(lvl) {
    return { gold: 150 * lvl, mats: 2 + lvl };
  }
  function upgradeSkill(state, skillId) {
    var def = OMD.DATA.SKILLS.filter(function (s) { return s.id === skillId; })[0];
    if (!def) return { ok: false, reason: '스킬을 찾을 수 없습니다.' };
    if (state.level < def.lv) return { ok: false, reason: '아직 해금되지 않은 스킬입니다.' };
    var lvl = state.skills[skillId] || 1;
    if (lvl >= SKILL_MAX_LV) return { ok: false, reason: '최대 레벨입니다.' };
    var cost = skillUpgradeCost(lvl);
    if (state.gold < cost.gold) return { ok: false, reason: '골드가 부족합니다.' };
    if (state.mats < cost.mats) return { ok: false, reason: '강화석이 부족합니다.' };
    state.gold -= cost.gold;
    state.mats -= cost.mats;
    state.skills[skillId] = lvl + 1;
    return { ok: true, lvl: lvl + 1, cost: cost };
  }

  /* ============ 보상/상자 ============ */
  function openBox(state, boxKey, rng) {
    rng = rng || Math.random;
    var out = { lines: [], items: [] };
    if (boxKey === 'bronze') {
      var gold = 300 + Math.floor(rng() * 501);
      var mats = 3 + Math.floor(rng() * 6);
      state.gold += gold; state.mats += mats;
      out.lines.push('골드 +' + gold);
      out.lines.push('강화석 +' + mats);
      return out;
    }
    var def = OMD.DATA.BOX_DEFS[boxKey];
    if (!def) return out;
    var tier = OMD.gacha.rollTierWeighted(def.minRarity || 0, rng);
    var item = OMD.gacha.pickItem(tier, rng);
    var g = grantItem(state, item.id);
    out.items.push({ item: item, tier: tier, isNew: g.isNew, converted: g.converted });
    out.lines.push(item.name + (g.isNew ? ' 획득!' : ' (중복 → 강화석 +' + g.converted.mats + ')'));
    return out;
  }

  function applyReward(state, reward, rng) {
    var out = { lines: [], items: [], currency: { gold: 0, gems: 0, tickets: 0, mats: 0 } };
    if (!reward) return out;
    var got = OMD.save.addCurrency(state, reward);
    out.currency = got;
    if (got.gold) out.lines.push('골드 +' + got.gold);
    if (got.gems) out.lines.push('보석 +' + got.gems);
    if (got.tickets) out.lines.push('가챠 티켓 +' + got.tickets);
    if (got.mats) out.lines.push('강화석 +' + got.mats);
    if (reward.pet) {
      var gp = grantItem(state, reward.pet);
      if (gp) {
        out.items.push({ item: gp.item, tier: OMD.DATA.ITEM_MAP[reward.pet].rarity, isNew: gp.isNew, converted: gp.converted });
        out.lines.push(gp.item.name + (gp.isNew ? ' 획득!' : ' (중복 → 강화석 +' + gp.converted.mats + ')'));
      }
    }
    if (reward.itemMinRarity !== undefined) {
      var tier = OMD.gacha.rollTierWeighted(reward.itemMinRarity, rng || Math.random);
      var it = OMD.gacha.pickItem(tier, rng || Math.random);
      var gi = grantItem(state, it.id);
      out.items.push({ item: it, tier: tier, isNew: gi.isNew, converted: gi.converted });
      out.lines.push(it.name + (gi.isNew ? ' 획득!' : ' (중복 → 강화석 +' + gi.converted.mats + ')'));
    }
    if (reward.box) {
      var bx = openBox(state, reward.box, rng || Math.random);
      bx.lines.forEach(function (l) { out.lines.push(l); });
      bx.items.forEach(function (i) { out.items.push(i); });
    }
    return out;
  }

  /* ============ 일일 미션 ============ */
  function dailyAdd(state, type, n) {
    state.daily.counts[type] = (state.daily.counts[type] || 0) + (n || 1);
  }
  function claimMission(state, missionId) {
    var m = OMD.DATA.DAILY_MISSIONS.filter(function (x) { return x.id === missionId; })[0];
    if (!m) return { ok: false, reason: '미션을 찾을 수 없습니다.' };
    if (state.daily.claimed[missionId]) return { ok: false, reason: '이미 수령한 미션입니다.' };
    if ((state.daily.counts[m.type] || 0) < m.target) return { ok: false, reason: '아직 완료하지 못한 미션입니다.' };
    state.daily.claimed[missionId] = true;
    var res = applyReward(state, m.reward);
    return { ok: true, reward: m.reward, lines: res.lines };
  }

  /* ============ 도감 완성 보상 ============ */
  function codexCount(state) { return Object.keys(state.codex).length; }
  function claimCodexReward(state, count) {
    var rw = OMD.DATA.CODEX_REWARDS.filter(function (x) { return x.count === count; })[0];
    if (!rw) return { ok: false, reason: '보상을 찾을 수 없습니다.' };
    if (state.codexClaimed.indexOf(count) >= 0) return { ok: false, reason: '이미 수령한 보상입니다.' };
    if (codexCount(state) < count) return { ok: false, reason: '아직 도감을 다 채우지 못했습니다.' };
    state.codexClaimed.push(count);
    var res = applyReward(state, rw.reward);
    return { ok: true, reward: rw.reward, lines: res.lines };
  }

  OMD.core = {
    MAX_ENH: MAX_ENH,
    SKILL_MAX_LV: SKILL_MAX_LV,
    getInst: getInst,
    slotOf: slotOf,
    itemOf: itemOf,
    grantItem: grantItem,
    equip: equip,
    unequip: unequip,
    computeStats: computeStats,
    enhanceCost: enhanceCost,
    enhanceItem: enhanceItem,
    synthesize: synthesize,
    gainExp: gainExp,
    unlockedSkills: unlockedSkills,
    skillUpgradeCost: skillUpgradeCost,
    upgradeSkill: upgradeSkill,
    openBox: openBox,
    applyReward: applyReward,
    dailyAdd: dailyAdd,
    claimMission: claimMission,
    codexCount: codexCount,
    claimCodexReward: claimCodexReward
  };
})();
