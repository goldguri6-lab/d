/* ONE MORE DUNGEON — game data definitions */
(function () {
  'use strict';
  window.OMD = window.OMD || {};

  /* ============ 등급 (가챠 확률: 합계 100.00%) ============ */
  // 가중치는 정수 1,000,000 기준 → 550000=55.00% 등 부동소수 오차 없음
  const RARITIES = [
    { key: 'common',    name: '일반', weight: 550000, color: '#9aa7bb', dark: '#4a5468', glow: 'rgba(154,167,187,0.55)', mat: 2,   enhanceGold: 80,   desc: '평범한 장비' },
    { key: 'uncommon',  name: '고급', weight: 250000, color: '#4fd67a', dark: '#1d5e38', glow: 'rgba(79,214,122,0.6)',  mat: 4,   enhanceGold: 130,  desc: '조금 특별한 장비' },
    { key: 'rare',      name: '희귀', weight: 120000, color: '#4fa8ff', dark: '#1a4a80', glow: 'rgba(79,168,255,0.65)',  mat: 8,   enhanceGold: 200,  desc: '마법이 깃든 장비' },
    { key: 'epic',      name: '영웅', weight: 60000,  color: '#b46bff', dark: '#4a2482', glow: 'rgba(180,107,255,0.7)',  mat: 15,  enhanceGold: 320,  desc: '영웅의 것이 틀림없다' },
    { key: 'legend',    name: '전설', weight: 18000,  color: '#ffb84d', dark: '#7a4a10', glow: 'rgba(255,184,77,0.8)',   mat: 30,  enhanceGold: 500,  desc: '전설에만 남은 힘' },
    { key: 'mythic',    name: '신화', weight: 1800,   color: '#ff4f6d', dark: '#7a1226', glow: 'rgba(255,79,109,0.85)',  mat: 60,  enhanceGold: 800,  desc: '신화가 된 유물' },
    { key: 'transcend', name: '초월', weight: 200,    color: '#7ffff4', dark: '#12626b', glow: 'rgba(127,255,244,0.95)', mat: 150, enhanceGold: 1200, desc: '세계의 법칙을 넘어선 존재' }
  ];
  const TOTAL_WEIGHT = 1000000;

  /* ============ 천장 ============ */
  const PITY = [
    { key: 'rare',    label: '희귀 이상',  tier: 2, threshold: 50 },
    { key: 'epic',    label: '영웅 이상',  tier: 3, threshold: 100 },
    { key: 'legend',  label: '전설 이상',  tier: 4, threshold: 200 },
    { key: 'mythic',  label: '신화 이상',  tier: 5, threshold: 300 }
  ];

  /* ============ 아이템 70종 (등급별 10종: 무기2·갑옷2·반지2·펫2·특수능력2) ============ */
  // stats: atk, hp, def, crit(%), critDmg(%)  / passive: atkPct, hpPct, defPct, critFlat, critDmgPct, skillDmgPct, bossDmgPct, lifestealPct, goldPct, cdPct
  const ITEMS = [
    /* -------- 일반 (r0) -------- */
    { id: 'w_rusty_dagger', name: '녹슨 단검', rarity: 0, type: 'weapon', art: 'dagger', c: '#b9c4d4', stats: { atk: 12, crit: 2 }, desc: '오래되어 녹슬었지만 아직 날은 살아 있다.' },
    { id: 'w_old_axe', name: '낡은 도끼', rarity: 0, type: 'weapon', art: 'axe', c: '#b08a6a', stats: { atk: 16, crit: 1 }, desc: '나무꾼이 쓰던 도끼. 묵직한 한 방이 일품이다.' },
    { id: 'a_leather_vest', name: '가죽 조끼', rarity: 0, type: 'armor', art: 'vest', c: '#a87a4a', stats: { hp: 60, def: 6 }, desc: '질긴 가죽으로 만든 기본 방어구.' },
    { id: 'a_cloth_robe', name: '천사제 갑옷', rarity: 0, type: 'armor', art: 'robe', c: '#b9b0d4', stats: { hp: 75, def: 4 }, desc: '가볍게 몸을 감싸는 천 로브.' },
    { id: 'r_copper_ring', name: '구리 반지', rarity: 0, type: 'ring', art: 'ring', c: '#d08a4a', stats: { crit: 2, critDmg: 5 }, desc: '구리빛이 은은하게 도는 반지.' },
    { id: 'r_wood_ring', name: '나무 반지', rarity: 0, type: 'ring', art: 'ring', c: '#8a9a4a', stats: { atk: 3, hp: 15 }, desc: '고목의 가지로 깎아낸 반지.' },
    { id: 'p_cave_rat', name: '동굴 쥐', rarity: 0, type: 'pet', art: 'rat', c: '#9a9aa8', stats: { atk: 2, hp: 20 }, desc: '동굴 구석에서 길러진 영리한 쥐.' },
    { id: 'p_grass_sprite', name: '들풀 정령', rarity: 0, type: 'pet', art: 'sprite', c: '#6fd47a', stats: { hp: 30, def: 3 }, desc: '풀잎 사이에 깃든 작은 정령.' },
    { id: 's_ember_finger', name: '불꽃 손끝', rarity: 0, type: 'skill', art: 'ember', c: '#ff9a4a', passive: { atkPct: 4 }, ability: '공격력 +4%', desc: '손끝에 작은 불씨를 맺는 특수 능력.' },
    { id: 's_tough_skin', name: '단단한 피부', rarity: 0, type: 'skill', art: 'shield', c: '#9aa8b8', passive: { defPct: 5 }, ability: '방어력 +5%', desc: '피부를 돌처럼 단단하게 굳히는 능력.' },

    /* -------- 고급 (r1) -------- */
    { id: 'w_steel_sword', name: '강철 장검', rarity: 1, type: 'weapon', art: 'sword', c: '#c8d4e4', stats: { atk: 20, crit: 3 }, desc: '정갈하게 벼려낸 강철 장검.' },
    { id: 'w_hunt_bow', name: '사냥꾼의 단궁', rarity: 1, type: 'weapon', art: 'bow', c: '#7ad48a', stats: { atk: 18, crit: 5 }, desc: '숨소리조차 들리지 않는 사냥꾼의 활.' },
    { id: 'a_chain_mail', name: '사슬 갑옷', rarity: 1, type: 'armor', art: 'chain', c: '#aab4c4', stats: { hp: 100, def: 10 }, desc: '촘촘한 사슬이 공격을 흘려낸다.' },
    { id: 'a_adventurer_cloak', name: '모험가 망토', rarity: 1, type: 'armor', art: 'cloak', c: '#6a9a5a', stats: { hp: 85, def: 7, crit: 2 }, desc: '먼지 묻은 모험가의 낡은 망토.' },
    { id: 'r_silver_ring', name: '은빛 반지', rarity: 1, type: 'ring', art: 'ring', c: '#cfd8e8', stats: { crit: 4, critDmg: 10 }, desc: '달빛을 닮은 은빛 반지.' },
    { id: 'r_hunter_signet', name: '사냥꾼의 인장', rarity: 1, type: 'ring', art: 'ring', c: '#7ad48a', stats: { atk: 5, crit: 2 }, desc: '사냥꾼의 표식이 새겨진 인장.' },
    { id: 'p_cave_bat', name: '동굴 박쥐', rarity: 1, type: 'pet', art: 'bat', c: '#8a6be6', stats: { atk: 4, hp: 25, crit: 2 }, desc: '어둠 속을 자유롭게 나는 동굴 박쥐.' },
    { id: 'p_alley_cat', name: '길고양이', rarity: 1, type: 'pet', art: 'cat', c: '#e0a05a', stats: { atk: 3, hp: 40 }, passive: { goldPct: 5 }, ability: '골드 획득 +5%', desc: '동전을 좋아하는 영리한 길고양이.' },
    { id: 's_nimble_grace', name: '날렵한 몸놀림', rarity: 1, type: 'skill', art: 'wind', c: '#7fe3ff', passive: { critFlat: 3 }, ability: '치명타 확률 +3%', desc: '바람처럼 가벼워지는 특수 능력.' },
    { id: 's_herb_lore', name: '약초 지식', rarity: 1, type: 'skill', art: 'leaf', c: '#6fd47a', passive: { hpPct: 8 }, ability: '최대 생명력 +8%', desc: '약초의 효능을 꿰뚫는 지식.' },

    /* -------- 희귀 (r2) -------- */
    { id: 'w_rune_spear', name: '룬 창', rarity: 2, type: 'weapon', art: 'spear', c: '#5fb8ff', stats: { atk: 32, crit: 5 }, desc: '창날에 고대 룬이 빛나는 창.' },
    { id: 'w_frost_staff', name: '서리 마법봉', rarity: 2, type: 'weapon', art: 'staff', c: '#8fd8ff', stats: { atk: 30, crit: 4 }, passive: { skillDmgPct: 8 }, ability: '스킬 피해 +8%', desc: '닿는 곳마다 서리가 내리는 마법봉.' },
    { id: 'a_rune_armor', name: '룬 강철 갑옷', rarity: 2, type: 'armor', art: 'plate', c: '#5f9ad8', stats: { hp: 165, def: 17 }, desc: '룬이 새겨져 마법을 막아내는 갑옷.' },
    { id: 'a_frost_robe', name: '서리 망령 로브', rarity: 2, type: 'armor', art: 'robe', c: '#8fd8ff', stats: { hp: 150, def: 12 }, desc: '서리 망령의 냉기가 감도는 로브.' },
    { id: 'r_rune_ring', name: '룬 반지', rarity: 2, type: 'ring', art: 'ring', c: '#5fb8ff', stats: { atk: 7, crit: 4, critDmg: 12 }, desc: '룬 문자가 회전하는 반지.' },
    { id: 'r_frost_signet', name: '서리의 인장', rarity: 2, type: 'ring', art: 'ring', c: '#8fd8ff', stats: { crit: 6, critDmg: 18 }, desc: '얼음 결정이 박힌 인장.' },
    { id: 'p_toad', name: '맹독 두꺼비', rarity: 2, type: 'pet', art: 'toad', c: '#7ec850', stats: { atk: 6, hp: 60 }, passive: { bossDmgPct: 10 }, ability: '보스 피해 +10%', desc: '등에 맹독을 품은 두꺼비.' },
    { id: 'p_salamander', name: '불도마뱀', rarity: 2, type: 'pet', art: 'lizard', c: '#ff7a4a', stats: { atk: 8, hp: 45, crit: 2 }, desc: '몸에서 불꽃을 내뿜는 도마뱀.' },
    { id: 's_rune_blessing', name: '룬의 가호', rarity: 2, type: 'skill', art: 'rune', c: '#5fb8ff', passive: { atkPct: 10 }, ability: '공격력 +10%', desc: '고대 룬의 힘이 공격을 강화한다.' },
    { id: 's_frost_ward', name: '서리 저항', rarity: 2, type: 'skill', art: 'frostWard', c: '#8fd8ff', passive: { defPct: 12, hpPct: 5 }, ability: '방어력 +12%, 생명력 +5%', desc: '혹한의 기운을 몸으로 받아들인다.' },

    /* -------- 영웅 (r3) -------- */
    { id: 'w_redmoon_katana', name: '붉은 달 카타나', rarity: 3, type: 'weapon', art: 'katana', c: '#ff5c6d', stats: { atk: 52, crit: 8, critDmg: 15 }, desc: '붉은 달 아래에서만 빛나는 카타나.' },
    { id: 'w_storm_hammer', name: '폭풍 망치', rarity: 3, type: 'weapon', art: 'hammer', c: '#8fb4ff', stats: { atk: 58, crit: 5 }, passive: { skillDmgPct: 10 }, ability: '스킬 피해 +10%', desc: '내려칠 때마다 천둥이 울린다.' },
    { id: 'a_flame_plate', name: '화염기사 판금갑', rarity: 3, type: 'armor', art: 'plate', c: '#ff7a3d', stats: { hp: 260, def: 26 }, desc: '화염기사가 입던 불꺼진 판금갑.' },
    { id: 'a_storm_cloak', name: '폭풍의 망토', rarity: 3, type: 'armor', art: 'cloak', c: '#8fb4ff', stats: { hp: 220, def: 18, crit: 4 }, desc: '폭풍의 전율이 흐르는 망토.' },
    { id: 'r_flame_ring', name: '화염의 반지', rarity: 3, type: 'ring', art: 'ring', c: '#ff7a3d', stats: { atk: 11, crit: 5, critDmg: 20 }, desc: '불꽃이 뛰노는 반지.' },
    { id: 'r_storm_signet', name: '폭풍의 인장', rarity: 3, type: 'ring', art: 'ring', c: '#8fb4ff', stats: { crit: 7, critDmg: 25 }, passive: { skillDmgPct: 8 }, ability: '스킬 피해 +8%', desc: '번개가 박힌 폭풍의 인장.' },
    { id: 'p_snow_owl', name: '눈올빼미', rarity: 3, type: 'pet', art: 'owl', c: '#c8e8ff', stats: { atk: 10, hp: 85 }, passive: { cdPct: 8 }, ability: '스킬 쿨타임 -8%', desc: '눈처럼 하얀 올빼미. 스킬의 흐름을 밝힌다.' },
    { id: 'p_ghost_cat', name: '유령 고양이', rarity: 3, type: 'pet', art: 'ghostCat', c: '#7fe3ff', stats: { atk: 12, hp: 70 }, passive: { goldPct: 10 }, ability: '골드 획득 +10%', desc: '유령이 된 고양이가 동전 냄새를 맡는다.' },
    { id: 's_storm_favor', name: '폭풍의 가호', rarity: 3, type: 'skill', art: 'storm', c: '#8fb4ff', passive: { critFlat: 6, critDmgPct: 15 }, ability: '치명타 확률 +6%, 치명타 피해 +15%', desc: '폭풍이 일격을 벼려준다.' },
    { id: 's_flame_frenzy', name: '화염 폭주', rarity: 3, type: 'skill', art: 'flameBurst', c: '#ff7a3d', passive: { skillDmgPct: 15 }, ability: '스킬 피해 +15%', desc: '스킬을 쓸 때마다 화염이 타오른다.' },

    /* -------- 전설 (r4) -------- */
    { id: 'w_cursed_scythe', name: '저주받은 낫', rarity: 4, type: 'weapon', art: 'scythe', c: '#ffb84d', stats: { atk: 82, crit: 10, critDmg: 25 }, passive: { lifestealPct: 4 }, ability: '흡혈 4%', desc: '베어낸 생명을 삼키는 저주받은 낫.' },
    { id: 'w_dragon_greatsword', name: '용의 대검', rarity: 4, type: 'weapon', art: 'greatsword', c: '#ffcf5a', stats: { atk: 90, crit: 7 }, passive: { bossDmgPct: 15 }, ability: '보스 피해 +15%', desc: '용의 이빨로 벼려낸 거대한 대검.' },
    { id: 'a_dragon_scale', name: '용비늘 갑옷', rarity: 4, type: 'armor', art: 'dragonScale', c: '#ffcf5a', stats: { hp: 400, def: 40 }, desc: '용의 비늘을 엮어 만든 갑옷.' },
    { id: 'a_cursed_cloak', name: '저주받은 망토', rarity: 4, type: 'armor', art: 'cloak', c: '#ffb84d', stats: { hp: 340, def: 28, crit: 6 }, passive: { lifestealPct: 3 }, ability: '흡혈 3%', desc: '입은 자의 생명을 조금씩 빨아들인다.' },
    { id: 'r_dragon_eye_ring', name: '용의 눈 반지', rarity: 4, type: 'ring', art: 'ring', c: '#ffcf5a', stats: { atk: 16, crit: 8, critDmg: 30 }, desc: '용의 눈동자가 살아 움직이는 반지.' },
    { id: 'r_cursed_signet', name: '저주받은 인장', rarity: 4, type: 'ring', art: 'ring', c: '#ffb84d', stats: { crit: 10, critDmg: 40 }, passive: { bossDmgPct: 10 }, ability: '보스 피해 +10%', desc: '저주가 새겨진 낡은 인장.' },
    { id: 'p_baby_firedrake', name: '아기 화룡', rarity: 4, type: 'pet', art: 'drake', c: '#ff7a3d', stats: { atk: 18, hp: 130 }, passive: { skillDmgPct: 12 }, ability: '스킬 피해 +12%', desc: '아직 작지만 용의 피가 흐르는 아기 화룡.' },
    { id: 'p_moon_fox', name: '달빛 여우', rarity: 4, type: 'pet', art: 'fox', c: '#ffe6a0', stats: { atk: 15, hp: 110, crit: 5 }, passive: { goldPct: 15 }, ability: '골드 획득 +15%', desc: '달빛을 머금은 꼬리를 가진 여우. 별빛 축제의 한정 펫.' },
    { id: 's_dragon_majesty', name: '용의 위엄', rarity: 4, type: 'skill', art: 'dragonAura', c: '#ffcf5a', passive: { atkPct: 20, hpPct: 10 }, ability: '공격력 +20%, 생명력 +10%', desc: '용의 위엄이 주변을 짓누른다.' },
    { id: 's_vampire_aura', name: '흡혈의 오라', rarity: 4, type: 'skill', art: 'bloodAura', c: '#ff4f6d', passive: { lifestealPct: 6 }, ability: '흡혈 6%', desc: '가하는 피해만큼 생명을 되찾는다.' },

    /* -------- 신화 (r5) -------- */
    { id: 'w_thunder_twinblades', name: '천둥 쌍검', rarity: 5, type: 'weapon', art: 'twinblade', c: '#ffe066', stats: { atk: 125, crit: 13, critDmg: 35 }, passive: { skillDmgPct: 10 }, ability: '스킬 피해 +10%', desc: '천둥이 두 갈래로 번쩍이는 쌍검.' },
    { id: 'w_abyss_grimoire', name: '심연의 마도서', rarity: 5, type: 'weapon', art: 'tome', c: '#ff4f6d', stats: { atk: 118, crit: 11 }, passive: { skillDmgPct: 15 }, ability: '스킬 피해 +15%', desc: '심연의 지식이 적힌 금서. 읽는 자에게 힘을 준다.' },
    { id: 'a_thunder_aegis', name: '천둥신의 갑주', rarity: 5, type: 'armor', art: 'plate', c: '#ffe066', stats: { hp: 600, def: 58 }, passive: { atkPct: 8 }, ability: '공격력 +8%', desc: '천둥신이 입었다는 신화의 갑주.' },
    { id: 'a_abyss_robe', name: '심연의 로브', rarity: 5, type: 'armor', art: 'robe', c: '#ff4f6d', stats: { hp: 520, def: 44, crit: 8 }, passive: { cdPct: 10 }, ability: '스킬 쿨타임 -10%', desc: '심연의 어둠이 스며든 로브.' },
    { id: 'r_thunder_heart', name: '천둥의 심장 반지', rarity: 5, type: 'ring', art: 'ring', c: '#ffe066', stats: { atk: 24, crit: 12, critDmg: 45 }, desc: '천둥의 심장이 쿵쿵 뛰는 반지.' },
    { id: 'r_abyss_signet', name: '심연의 인장', rarity: 5, type: 'ring', art: 'ring', c: '#ff4f6d', stats: { crit: 14, critDmg: 55 }, passive: { bossDmgPct: 15 }, ability: '보스 피해 +15%', desc: '심연의 문장이 새겨진 인장.' },
    { id: 'p_abyss_wyrmling', name: '심연 아기용', rarity: 5, type: 'pet', art: 'abyssDragon', c: '#ff4f6d', stats: { atk: 26, hp: 180 }, passive: { bossDmgPct: 15 }, ability: '보스 피해 +15%', desc: '심연에서 부화한 아기용.' },
    { id: 'p_thunder_qilin', name: '천둥 기린', rarity: 5, type: 'pet', art: 'qilin', c: '#ffe066', stats: { atk: 22, hp: 200, crit: 6 }, passive: { cdPct: 8 }, ability: '스킬 쿨타임 -8%', desc: '천둥을 타고 달리는 신수 기린.' },
    { id: 's_thunder_judgment', name: '천둥의 심판', rarity: 5, type: 'skill', art: 'thunder', c: '#ffe066', passive: { bossDmgPct: 30, critFlat: 10 }, ability: '보스 피해 +30%, 치명타 확률 +10%', desc: '보스에게 천둥의 심판을 내린다.' },
    { id: 's_abyss_pact', name: '심연의 계약', rarity: 5, type: 'skill', art: 'abyssPact', c: '#ff4f6d', passive: { atkPct: 25, skillDmgPct: 20 }, ability: '공격력 +25%, 스킬 피해 +20%', desc: '심연과 맺은 위험한 계약.' },

    /* -------- 초월 (r6) -------- */
    { id: 'w_star_blade', name: '별을 가르는 성검', rarity: 6, type: 'weapon', art: 'starBlade', c: '#7ffff4', stats: { atk: 190, crit: 18, critDmg: 60 }, passive: { bossDmgPct: 15 }, ability: '보스 피해 +15%', desc: '별 하나를 두 동강 낸다는 초월의 성검.' },
    { id: 'w_primordial_spear', name: '태초의 창', rarity: 6, type: 'weapon', art: 'primordialSpear', c: '#ffffff', stats: { atk: 205, crit: 14, critDmg: 50 }, passive: { skillDmgPct: 20 }, ability: '스킬 피해 +20%', desc: '세상이 시작될 때 첫빛으로 벼려진 창.' },
    { id: 'a_starlight_armor', name: '별빛 성의', rarity: 6, type: 'armor', art: 'plate', c: '#7ffff4', stats: { hp: 900, def: 85 }, passive: { hpPct: 10 }, ability: '생명력 +10%', desc: '별의 빛을 엮어 만든 성의.' },
    { id: 'a_genesis_cloak', name: '창세의 망토', rarity: 6, type: 'armor', art: 'cloak', c: '#ffffff', stats: { hp: 800, def: 70, crit: 10 }, passive: { cdPct: 15 }, ability: '스킬 쿨타임 -15%', desc: '우주의 탄생을 담은 망토.' },
    { id: 'r_star_ring', name: '별의 반지', rarity: 6, type: 'ring', art: 'ring', c: '#7ffff4', stats: { atk: 35, crit: 16, critDmg: 65 }, desc: '손가락에 별 하나가 올라앉은 반지.' },
    { id: 'r_time_signet', name: '시간의 인장', rarity: 6, type: 'ring', art: 'ring', c: '#ffffff', stats: { crit: 18, critDmg: 75 }, passive: { cdPct: 12 }, ability: '스킬 쿨타임 -12%', desc: '시간의 흐름이 새겨진 인장.' },
    { id: 'p_phoenix', name: '창세의 봉황', rarity: 6, type: 'pet', art: 'phoenix', c: '#ffb84d', stats: { atk: 38, hp: 260 }, passive: { lifestealPct: 5 }, ability: '흡혈 5%', desc: '불꽃으로 다시 태어나는 창세의 봉황.' },
    { id: 'p_starwhale', name: '별을 삼킨 고래', rarity: 6, type: 'pet', art: 'starWhale', c: '#7ffff4', stats: { atk: 32, hp: 320 }, passive: { skillDmgPct: 15 }, ability: '스킬 피해 +15%', desc: '하늘을 헤엄치며 별을 삼키는 고래.' },
    { id: 's_star_eater', name: '별을 삼킨 자', rarity: 6, type: 'skill', art: 'starEater', c: '#7ffff4', passive: { atkPct: 40, critFlat: 15 }, ability: '공격력 +40%, 치타 확률 +15%', desc: '별의 힘을 통째로 삼킨 특수 능력.' },
    { id: 's_transcend_state', name: '초월의 경지', rarity: 6, type: 'skill', art: 'transcend', c: '#ffffff', passive: { atkPct: 20, skillDmgPct: 30, cdPct: 20 }, ability: '공격력 +20%, 스킬 피해 +30%, 쿨타임 -20%', desc: '모든 법칙이 통하지 않는 초월의 경지.' }
  ];
  // fix typo in ability text
  ITEMS.forEach(function (it) { if (it.ability) it.ability = it.ability.replace('치타 확률', '치명타 확률'); });

  const ITEM_MAP = {};
  ITEMS.forEach(function (it) { ITEM_MAP[it.id] = it; });

  /* ============ 플레이어 액티브 스킬 ============ */
  const SKILLS = [
    { id: 'strike',    name: '강타',        lv: 1,  cd: 5,  type: 'damage', mult: 1.8, desc: '적에게 공격력 180% 피해', color: '#ffd35a', icon: 'strike' },
    { id: 'whirl',     name: '회전 베기',    lv: 3,  cd: 7,  type: 'damage', mult: 2.4, aoe: true, desc: '모든 적에게 공격력 240% 피해', color: '#7fe3ff', icon: 'whirl' },
    { id: 'heal',      name: '치유의 빛',    lv: 5,  cd: 15, type: 'heal',   healPct: 25, desc: '최대 생명력의 25% 회복', color: '#4fd67a', icon: 'heal' },
    { id: 'rage',      name: '분노의 함성',  lv: 8,  cd: 18, type: 'buff',   buffAtkPct: 40, buffDur: 5, desc: '5초간 공격력 +40%', color: '#ff8a3d', icon: 'rage' },
    { id: 'judgment',  name: '심판의 일격',  lv: 12, cd: 20, type: 'damage', mult: 4.8, desc: '적에게 공격력 480% 피해', color: '#ff4f6d', icon: 'judgment' },
    { id: 'rift',      name: '시간의 균열',  lv: 18, cd: 26, type: 'damage', mult: 7.0, stun: 2, desc: '적에게 공격력 700% 피해, 2초 기절', color: '#b46bff', icon: 'rift' }
  ];

  /* ============ 몬스터 ============ */
  // arch = 캔버스 아트 종류, c = [주색, 보조색, 발광색], hpM/atkM = 배수, spd = 공격 간격(초)
  const MONSTERS = {
    /* 고블린 동굴 */
    goblin:          { name: '고블린 전사', kind: 'normal', arch: 'goblin',   c: ['#7fb34a', '#3f6428', '#ffd447'], hpM: 1,    atkM: 1,    spd: 1.6 },
    bat:             { name: '동굴 박쥐',   kind: 'normal', arch: 'bat',      c: ['#8a6be6', '#3a2a6e', '#ff5c7a'], hpM: 0.75, atkM: 0.9,  spd: 1.2 },
    slime:           { name: '슬라임',      kind: 'normal', arch: 'slime',    c: ['#4fd67a', '#1e6e3a', '#c8ffd8'], hpM: 1.25, atkM: 0.9,  spd: 1.9 },
    goblinChampion:  { name: '고블린 광전사', kind: 'elite', arch: 'goblin',  c: ['#9bd455', '#4a7a2a', '#ff8a3d'], hpM: 1,    atkM: 1,    spd: 1.5 },
    caveOgre:        { name: '동굴 오우거', kind: 'midboss', arch: 'goblin',  c: ['#b08a5a', '#5a4229', '#ffb347'], hpM: 1,    atkM: 1,    spd: 1.8, big: 1.4 },
    goblinKing:      { name: '고블린 대왕', kind: 'boss',   arch: 'goblin',   c: ['#9be05a', '#3d6e24', '#ffcf4d'], hpM: 1,    atkM: 1,    spd: 1.6, crown: true },
    /* 망자의 묘지 */
    skeleton:        { name: '해골 병사',   kind: 'normal', arch: 'skeleton', c: ['#e8e4d8', '#7d7a70', '#7fe3ff'], hpM: 1,    atkM: 1,    spd: 1.6 },
    ghoul:           { name: '구울',        kind: 'normal', arch: 'ghoul',    c: ['#9aa88a', '#4a5744', '#b4ff6e'], hpM: 1.15, atkM: 1.05, spd: 1.7 },
    wraith:          { name: '떠도는 유령', kind: 'normal', arch: 'wraith',   c: ['#7fe3ff', '#2a4b7a', '#d8f6ff'], hpM: 0.85, atkM: 1.1,  spd: 1.5 },
    boneMage:        { name: '뼈 마법사',   kind: 'elite',  arch: 'mage',     c: ['#d8d4c8', '#5a4b7a', '#b46bff'], hpM: 1,    atkM: 1,    spd: 1.8 },
    cryptGolem:      { name: '묘지기 골렘', kind: 'midboss', arch: 'golem',   c: ['#8a8f9c', '#3d4250', '#b46bff'], hpM: 1,    atkM: 1,    spd: 2.0, big: 1.4 },
    skeletonKing:    { name: '해골 왕',     kind: 'boss',   arch: 'skeleton', c: ['#f0ead8', '#5a3b7a', '#b46bff'], hpM: 1,    atkM: 1,    spd: 1.6, crown: true },
    /* 독안개 늪 */
    toad:            { name: '독두꺼비',    kind: 'normal', arch: 'toad',     c: ['#7ec850', '#2f6b2c', '#d4ff5a'], hpM: 1.2,  atkM: 1,    spd: 1.9 },
    serpent:         { name: '늪뱀',        kind: 'normal', arch: 'serpent',  c: ['#5ad48a', '#1f5e3c', '#d4ff5a'], hpM: 0.95, atkM: 1.05, spd: 1.4 },
    manEater:        { name: '식인꽃',      kind: 'normal', arch: 'plant',    c: ['#d45a9a', '#5a1f44', '#ffd447'], hpM: 1.1,  atkM: 1.1,  spd: 2.0 },
    swampHydra:      { name: '늪의 히드라', kind: 'elite',  arch: 'serpent',  c: ['#6fe39a', '#1f5e3c', '#ff5c7a'], hpM: 1,    atkM: 1,    spd: 1.3, big: 1.25 },
    bogGolem:        { name: '수렁 골렘',   kind: 'midboss', arch: 'golem',   c: ['#5e8a5a', '#2a4a2a', '#b4ff6e'], hpM: 1,    atkM: 1,    spd: 2.0, big: 1.4 },
    swampQueen:      { name: '늪의 여왕',   kind: 'boss',   arch: 'queen',    c: ['#7ae3a0', '#1f4a3a', '#d4ff5a'], hpM: 1,    atkM: 1,    spd: 1.7, crown: true },
    /* 용암 대장간 */
    imp:             { name: '화염 임프',   kind: 'normal', arch: 'imp',      c: ['#ff7a3d', '#7a2414', '#ffd447'], hpM: 0.9,  atkM: 1.1,  spd: 1.3 },
    magmaSlime:      { name: '마그마 슬라임', kind: 'normal', arch: 'slime',  c: ['#ff8a3d', '#8a2a10', '#fff0a0'], hpM: 1.25, atkM: 1.0,  spd: 1.9 },
    salamander:      { name: '불도마뱀',    kind: 'normal', arch: 'serpent',  c: ['#ff6a4a', '#8a2414', '#ffd447'], hpM: 1,    atkM: 1.05, spd: 1.4 },
    lavaGolem:       { name: '용암 골렘',   kind: 'elite',  arch: 'golem',    c: ['#ff7a3d', '#3a1a10', '#ffd447'], hpM: 1,    atkM: 1,    spd: 2.0 },
    forgeTitan:      { name: '대장간 거인', kind: 'midboss', arch: 'golem',   c: ['#d48a4a', '#3a2010', '#ffb347'], hpM: 1,    atkM: 1,    spd: 2.1, big: 1.45 },
    magmaLord:       { name: '마그마 군주', kind: 'boss',   arch: 'imp',      c: ['#ff5a2d', '#5a1408', '#ffe066'], hpM: 1,    atkM: 1,    spd: 1.4, crown: true, wings: true },
    /* 달빛 얼음 성채 */
    frostWolf:       { name: '서리 늑대',   kind: 'normal', arch: 'wolf',     c: ['#8ad4ff', '#2a4a7a', '#d8f6ff'], hpM: 1,    atkM: 1.05, spd: 1.2 },
    iceSprite:       { name: '얼음 정령',   kind: 'normal', arch: 'sprite',   c: ['#7fe3ff', '#2a4a9a', '#ffffff'], hpM: 0.85, atkM: 1.05, spd: 1.5 },
    snowGolem:       { name: '눈 골렘',     kind: 'normal', arch: 'golem',    c: ['#d8f0ff', '#5a7a9a', '#7fe3ff'], hpM: 1.35, atkM: 0.95, spd: 2.2 },
    frostKnight:     { name: '서리 기사',   kind: 'elite',  arch: 'knight',   c: ['#9ad8ff', '#2a4a7a', '#d8f6ff'], hpM: 1,    atkM: 1,    spd: 1.6 },
    iceWyrm:         { name: '얼음 뱀',     kind: 'midboss', arch: 'serpent', c: ['#a8e8ff', '#3a5a9a', '#ffffff'], hpM: 1,    atkM: 1,    spd: 1.4, big: 1.45 },
    frostQueen:      { name: '서리 여왕',   kind: 'boss',   arch: 'queen',    c: ['#a8e8ff', '#233a7a', '#ffffff'], hpM: 1,    atkM: 1,    spd: 1.7, crown: true },
    /* 심연의 나락 */
    abyssWraith:     { name: '심연 망령',   kind: 'normal', arch: 'wraith',   c: ['#ff5c7a', '#3a0a1a', '#ffb4c8'], hpM: 0.9,  atkM: 1.15, spd: 1.5 },
    chaosFiend:      { name: '혼돈 마귀',   kind: 'normal', arch: 'imp',      c: ['#b46bff', '#2a104a', '#ff5c7a'], hpM: 1,    atkM: 1.1,  spd: 1.3 },
    cursedEye:       { name: '저주받은 눈', kind: 'normal', arch: 'eye',      c: ['#ffd447', '#5a1a5a', '#ff4f6d'], hpM: 0.8,  atkM: 1.2,  spd: 1.8 },
    abyssKnight:     { name: '심연 기사',   kind: 'elite',  arch: 'knight',   c: ['#8a6bff', '#1a103a', '#ff4f6d'], hpM: 1,    atkM: 1,    spd: 1.6 },
    voidGolem:       { name: '공허 골렘',   kind: 'midboss', arch: 'golem',   c: ['#6b5aff', '#1a103a', '#ff4f6d'], hpM: 1,    atkM: 1,    spd: 2.0, big: 1.45 },
    abyssLord:       { name: '심연의 군주', kind: 'boss',   arch: 'imp',      c: ['#c04bff', '#1a0a2a', '#ff4f6d'], hpM: 1,    atkM: 1,    spd: 1.4, crown: true, wings: true, big: 1.15 },
    /* 주간 던전 보스 */
    warlord:         { name: '전쟁의 화신', kind: 'boss',   arch: 'knight',   c: ['#ff5c4a', '#3a1010', '#ffd447'], hpM: 1,    atkM: 1,    spd: 1.5, crown: true, big: 1.1 },
    stormLord:       { name: '폭풍의 지배자', kind: 'boss', arch: 'queen',    c: ['#7fb4ff', '#1a2a6a', '#ffe066'], hpM: 1,    atkM: 1,    spd: 1.6, crown: true },
    devourer:        { name: '무한의 탐식자', kind: 'boss', arch: 'dragon',   c: ['#8affb4', '#1a3a2a', '#ffd447'], hpM: 1,    atkM: 1,    spd: 1.8 },
    riftKing:        { name: '균열의 왕',   kind: 'boss',   arch: 'golem',    c: ['#ff7ae3', '#2a0a3a', '#7ffff4'], hpM: 1,    atkM: 1,    spd: 1.9, crown: true, big: 1.2 },
    /* 한정 이벤트: 별빛 축제 */
    starlightSlime:  { name: '별빛 슬라임', kind: 'normal', arch: 'slime',    c: ['#ffe066', '#6a5a1a', '#ffffff'], hpM: 1.1,  atkM: 0.95, spd: 1.8 },
    festivalDoll:    { name: '축제 인형',   kind: 'normal', arch: 'doll',     c: ['#ff6b9a', '#5a1a3a', '#ffe066'], hpM: 1,    atkM: 1,    spd: 1.7 },
    starSprite:      { name: '별똥별 정령', kind: 'normal', arch: 'sprite',   c: ['#7ffff4', '#1a4a6a', '#ffffff'], hpM: 0.85, atkM: 1.05, spd: 1.5 },
    starGuardian:    { name: '별빛 수호자', kind: 'elite',  arch: 'knight',   c: ['#ffe066', '#5a4a1a', '#7ffff4'], hpM: 1,    atkM: 1,    spd: 1.6 },
    starGolem:       { name: '별빛 골렘',   kind: 'midboss', arch: 'golem',   c: ['#ffe066', '#4a3a1a', '#7ffff4'], hpM: 1,    atkM: 1,    spd: 2.0, big: 1.4 },
    celestialDevourer: { name: '별을 삼킨 괴물', kind: 'boss', arch: 'dragon', c: ['#7ffff4', '#1a2a4a', '#ffe066'], hpM: 1,   atkM: 1,    spd: 1.8, crown: true },
    /* 무한 모드 진화 보스 (단계 티어에 따라 외형이 진화한다) */
    endlessLord:     { name: '혼돈의 문지기', kind: 'boss', arch: 'imp',    c: ['#9a6bff', '#241040', '#ff5c7a'], hpM: 1,    atkM: 1,    spd: 1.5, crown: true, big: 1.12 }
  };

  /* ============ 무한 모드 (Endless Mode) ============ */
  const ENDLESS = {
    id: 'endless', name: '무한 모드', tag: '∞ 무한', lv: 1,
    desc: '끝이 없는 심연의 계단. 단계가 오를수록 보스가 진화하고, 타이밍 게이지가 짧아진다. 최고 단계에 도전하라!',
    bossId: 'endlessLord', eliteId: 'abyssKnight',
    normals: ['abyssWraith', 'chaosFiend', 'cursedEye', 'imp', 'skeleton', 'frostWolf'],
    base: { hp: 46, atk: 7, def: 3 },
    themes: ['abyss', 'magma', 'frost', 'grave', 'swamp', 'cave'],
    accent: '#ffcf6b',
    gold: [80, 140], gems: [10, 18], mats: 2, floors: 2
  };
  /* 단계별 보스 진화 티어 — newFeatures 는 누적되어 features 로 합쳐진다 */
  const ENDLESS_TIERS = [
    { tier: 1, minStage: 1,  title: 'Ⅰ',   name: '혼돈의 문지기',  c: ['#9a6bff', '#241040', '#ff5c7a'], spriteExtent: 1.00, spriteSpread: 1.00, evoScale: 1.00,
      newFeatures: ['crown', 'weapon'], desc: '기본 보스 + 작은 왕관과 무기' },
    { tier: 2, minStage: 3,  title: 'Ⅱ',   name: '각성한 문지기',  c: ['#ff5c6d', '#3a0a1a', '#ffb347'], spriteExtent: 1.16, spriteSpread: 1.00, evoScale: 1.02,
      newFeatures: ['horns', 'shoulders', 'cape', 'armor', 'glowEyes'], desc: '커진 체격 + 거대 뿔 · 어깨 갑옷 · 붉은 망토 · 빛나는 눈' },
    { tier: 3, minStage: 5,  title: 'Ⅲ',   name: '심연의 군주',    c: ['#ff7a3d', '#2a0a14', '#ffe066'], spriteExtent: 1.30, spriteSpread: 1.00, evoScale: 1.04,
      newFeatures: ['wings', 'flamingWeapon', 'magicCircle', 'spikes', 'aura'], desc: '거대한 날개 + 불타는 무기 + 발밑 마법진/오라' },
    { tier: 4, minStage: 10, title: 'Ⅳ',   name: '폭풍의 지배자',  c: ['#ff4f6d', '#2a0812', '#ffe066'], spriteExtent: 1.38, spriteSpread: 1.02, evoScale: 1.05,
      newFeatures: ['goldCrown', 'halo', 'doubleWings', 'layeredArmor', 'lightning'], desc: '황금 왕관 · 광륜(헤일로) · 쌍날개 · 번개 오라 · 다층 갑옷' },
    { tier: 5, minStage: 15, title: 'Ⅴ',   name: '심연의 제왕',    c: ['#b46bff', '#12061f', '#ff4fd8'], spriteExtent: 1.44, spriteSpread: 1.04, evoScale: 1.06,
      newFeatures: ['starlight', 'obsidianArmor'], desc: '흑요석·자수정 갑주 + 별빛 오라 파티클' },
    { tier: 6, minStage: 20, title: '초월', name: '태초의 존재',    c: ['#eef8ff', '#2a3a5a', '#7ffff4'], spriteExtent: 1.52, spriteSpread: 1.06, evoScale: 1.08,
      newFeatures: ['platinumArmor', 'holyFlame', 'rays'], desc: '신성 백금 갑주 + 광휘 · 성스러운 불꽃 · 빛살' }
  ];
  (function () {
    var acc = [];
    ENDLESS_TIERS.forEach(function (t) { acc = acc.concat(t.newFeatures || []); t.features = acc.slice(); });
  })();
  function endlessTierIndexForStage(stage) {
    var s = Math.max(1, Math.floor(stage || 1)), idx = 0;
    for (var i = 0; i < ENDLESS_TIERS.length; i++) if (s >= ENDLESS_TIERS[i].minStage) idx = i;
    return idx;
  }
  function endlessTierForStage(stage) { return ENDLESS_TIERS[endlessTierIndexForStage(stage)]; }
  function endlessTierByNumber(n) { return ENDLESS_TIERS[Math.max(0, Math.min(ENDLESS_TIERS.length - 1, Math.floor(n || 1) - 1))]; }
  /* 단계가 오를수록 타이밍 게이지가 짧아진다 — 공격 1.15s→하한 0.50s(단계당 -0.05s), 패링 1.05s→하한 0.48s(단계당 -0.045s) */
  function endlessTiming(stage) {
    var s = Math.max(1, Math.floor(stage || 1));
    var atk = Math.max(0.50, Math.round((1.15 - 0.05 * (s - 1)) * 1000) / 1000);
    var parry = Math.max(0.48, Math.round((1.05 - 0.045 * (s - 1)) * 1000) / 1000);
    return {
      stage: s, atkDur: atk, parryDur: parry,
      speedMult: Math.round((1.15 / atk) * 100) / 100,
      parrySpeedMult: Math.round((1.05 / parry) * 100) / 100
    };
  }
  /* 단계별 몬스터·보스 스탯 배율과 보상 배율 */
  function endlessScale(stage) {
    var s = Math.max(1, Math.floor(stage || 1));
    return {
      hp: Math.round(Math.pow(1.20, s - 1) * 1000) / 1000,
      atk: Math.round(Math.pow(1.13, s - 1) * 1000) / 1000,
      def: Math.round(Math.pow(1.10, s - 1) * 1000) / 1000,
      goldMul: Math.round(Math.pow(1.06, s - 1) * 100) / 100,
      expMul: Math.round(Math.pow(1.05, s - 1) * 100) / 100,
      intervalMul: Math.max(0.75, Math.round((1 - 0.012 * (s - 1)) * 100) / 100)
    };
  }
  function endlessReward(stage) {
    var s = Math.max(1, Math.floor(stage || 1));
    return {
      stage: s,
      gold: Math.round((90 + 40 * s) * Math.pow(1.05, s - 1)),
      gems: Math.round((8 + 2 * s) * Math.pow(1.03, s - 1)),
      mats: 2 + Math.floor(s * 0.6),
      exp: Math.round((30 + 12 * s) * Math.pow(1.04, s - 1)),
      ticketChance: Math.min(0.6, Math.round((0.2 + s * 0.02) * 100) / 100),
      itemChance: 0.6,
      itemMinRarity: s >= 20 ? 2 : s >= 8 ? 1 : 0
    };
  }
  function endlessThemeForStage(stage) { return ENDLESS.themes[(Math.max(1, Math.floor(stage || 1)) - 1) % ENDLESS.themes.length]; }

  /* ============ 던전 ============ */
  const DUNGEONS = [
    {
      id: 'goblin', name: '고블린 동굴', tag: '초급', lv: 1, floors: 5, theme: 'cave', accent: '#7fd45a', recPower: 400,
      desc: '동굴 깊은 곳에서 고블린들이 소란을 피우고 있다. 초보 모험가가 첫발을 내딛기 좋은 곳.',
      normals: ['goblin', 'bat', 'slime'], eliteId: 'goblinChampion', midBossId: 'caveOgre', bossId: 'goblinKing',
      base: { hp: 44, atk: 6, def: 2 }, gold: [60, 110], gems: [10, 18], mats: 1,
      petId: 'p_cave_bat', firstClear: { gems: 60, mats: 8 }
    },
    {
      id: 'grave', name: '망자의 묘지', tag: '중급', lv: 5, floors: 6, theme: 'grave', accent: '#a88bff', recPower: 1000,
      desc: '잠들지 못한 망자들이 떠도는 묘지. 뼈 마법사의 저주가 밤을 짙게 물들인다.',
      normals: ['skeleton', 'ghoul', 'wraith'], eliteId: 'boneMage', midBossId: 'cryptGolem', bossId: 'skeletonKing',
      base: { hp: 95, atk: 13, def: 5 }, gold: [140, 230], gems: [18, 30], mats: 2,
      petId: 'p_ghost_cat', firstClear: { gems: 100, mats: 12 }
    },
    {
      id: 'swamp', name: '독안개 늪', tag: '중급', lv: 10, floors: 7, theme: 'swamp', accent: '#6fe39a', recPower: 1700,
      desc: '독안개가 자욱한 늪지대. 한 발만 잘못 디뎌도 늪의 여왕이 그림자를 드리운다.',
      normals: ['toad', 'serpent', 'manEater'], eliteId: 'swampHydra', midBossId: 'bogGolem', bossId: 'swampQueen',
      base: { hp: 170, atk: 21, def: 8 }, gold: [260, 400], gems: [28, 44], mats: 3,
      petId: 'p_toad', firstClear: { gems: 140, mats: 16 }
    },
    {
      id: 'magma', name: '용암 대장간', tag: '고급', lv: 16, floors: 8, theme: 'magma', accent: '#ff8a4a', recPower: 2500,
      desc: '불꺼진 모루가 울리는 용암 대장간. 마그마 군주가 검은 연기를 뿜는다.',
      normals: ['imp', 'magmaSlime', 'salamander'], eliteId: 'lavaGolem', midBossId: 'forgeTitan', bossId: 'magmaLord',
      base: { hp: 290, atk: 33, def: 12 }, gold: [450, 680], gems: [40, 62], mats: 4,
      petId: 'p_salamander', firstClear: { gems: 180, mats: 20 }
    },
    {
      id: 'frost', name: '달빛 얼음 성채', tag: '고급', lv: 24, floors: 9, theme: 'frost', accent: '#9ad8ff', recPower: 3800,
      desc: '달빛이 얼어붙은 성채. 서리 여왕의 숨결에 성벽마저 얼어붙는다.',
      normals: ['frostWolf', 'iceSprite', 'snowGolem'], eliteId: 'frostKnight', midBossId: 'iceWyrm', bossId: 'frostQueen',
      base: { hp: 460, atk: 50, def: 18 }, gold: [700, 1050], gems: [55, 85], mats: 5,
      petId: 'p_snow_owl', firstClear: { gems: 240, mats: 26 }
    },
    {
      id: 'abyss', name: '심연의 나락', tag: '최상급', lv: 35, floors: 10, theme: 'abyss', accent: '#ff4f6d', recPower: 5800,
      desc: '빛조차 삼켜버리는 심연의 끝. 심연의 군주가 모든 것을 기다리고 있다.',
      normals: ['abyssWraith', 'chaosFiend', 'cursedEye'], eliteId: 'abyssKnight', midBossId: 'voidGolem', bossId: 'abyssLord',
      base: { hp: 780, atk: 82, def: 28 }, gold: [1100, 1600], gems: [80, 120], mats: 7,
      petId: 'p_abyss_wyrmling', firstClear: { gems: 320, mats: 36 }
    }
  ];

  /* ============ 주간 던전 ============ */
  const WEEKLY = {
    id: 'weekly', name: '혼돈의 투기장', tag: '주간', lv: 10, floors: 8, theme: 'weekly', accent: '#ffd35a', recPower: 2400,
    desc: '매주 다른 보스가 기다리는 주간 한정 투기장. 주 1회 특별 보상을 받을 수 있다.',
    normals: ['skeleton', 'imp', 'frostWolf', 'wraith', 'serpent', 'chaosFiend'],
    eliteId: 'abyssKnight',
    midBossPool: ['voidGolem', 'iceWyrm', 'forgeTitan', 'cryptGolem'],
    bosses: ['warlord', 'stormLord', 'devourer', 'riftKing'],
    base: { hp: 320, atk: 36, def: 12 }, gold: [520, 760], gems: [45, 70], mats: 5,
    weeklyReward: { gems: 300, tickets: 3, mats: 40, minRarity: 3 }
  };

  /* ============ 한정 이벤트 ============ */
  const EVENT = {
    id: 'starlight', name: '겨울 별빛 축제', short: '별빛 축제',
    start: '2026-12-18T00:00:00+09:00', end: '2027-01-04T00:00:00+09:00',
    desc: '별똥별이 쏟아지는 겨울, 별빛 유적에 봉인된 고대의 축제가 다시 열린다. 별조각을 모아 한정 보상을 받자!',
    currencyName: '별조각',
    dungeon: {
      id: 'event', name: '별빛 유적', tag: '이벤트', lv: 3, floors: 6, theme: 'event', accent: '#7ffff4', recPower: 600,
      desc: '축제의 불빛이 감도는 별빛 유적. 별을 삼킨 괴물이 유적의 중심에 잠들어 있다.',
      normals: ['starlightSlime', 'festivalDoll', 'starSprite'], eliteId: 'starGuardian', midBossId: 'starGolem', bossId: 'celestialDevourer',
      base: { hp: 62, atk: 9, def: 3 }, gold: [90, 150], gems: [14, 24], mats: 2,
      petId: 'p_moon_fox', firstClear: { gems: 100, mats: 10 }, points: { floor: 8, elite: 12, midboss: 20, boss: 40 }
    },
    milestones: [
      { points: 100,  label: '보석 100 + 강화석 10', reward: { gems: 100, mats: 10 } },
      { points: 300,  label: '가챠 티켓 2 + 강화석 20', reward: { tickets: 2, mats: 20 } },
      { points: 600,  label: '한정 펫 [달빛 여우]', reward: { pet: 'p_moon_fox' } },
      { points: 1000, label: '보석 500 + 전설 이상 확정 장비', reward: { gems: 500, box: 'legend' } }
    ]
  };

  /* ============ 일일 미션 ============ */
  const DAILY_MISSIONS = [
    { id: 'clear1',  type: 'clear',   target: 1,  text: '던전 1회 클리어',      reward: { gold: 200, mats: 3 } },
    { id: 'clear3',  type: 'clear',   target: 3,  text: '던전 3회 클리어',      reward: { gems: 60,  mats: 5 } },
    { id: 'pull1',   type: 'pull',    target: 1,  text: '가챠 1회 뽑기',        reward: { gold: 150 } },
    { id: 'pull10',  type: 'pull',    target: 10, text: '가챠 10회 뽑기',       reward: { tickets: 1 } },
    { id: 'enhance1',type: 'enhance', target: 1,  text: '장비 1회 강화',        reward: { mats: 5 } },
    { id: 'boss1',   type: 'boss',    target: 1,  text: '보스 1회 처치',        reward: { gems: 40, gold: 200 } }
  ];

  /* ============ 상점 ============ */
  const SHOP = [
    { id: 'potion1',    name: '체력 포션 1개',       desc: '전투 중 사용 · 최대 체력 40% 즉시 회복', price: { gold: 120 }, give: { potions: 1 }, limit: 10, icon: 'potion', c: '#4dff88' },
    { id: 'potion3',    name: '체력 포션 3개 묶음',   desc: '포션 3개를 조금 더 저렴하게',   price: { gold: 300 },  give: { potions: 3 }, limit: 3, icon: 'potion', c: '#4dff88' },
    { id: 'ticket1',    name: '가챠 티켓 1장',       desc: '가챠를 1회 뽑을 수 있는 티켓', price: { gems: 100 },  give: { tickets: 1 }, limit: 5, icon: 'ticket', c: '#ffd35a' },
    { id: 'ticket5',    name: '가챠 티켓 5장 묶음',   desc: '티켓 5장을 조금 더 저렴하게',   price: { gems: 450 },  give: { tickets: 5 }, limit: 2, icon: 'ticket', c: '#ffb84d' },
    { id: 'mats10',     name: '강화석 10개',         desc: '장비 강화에 쓰이는 강화석',     price: { gold: 600 },  give: { mats: 10 },   limit: 5, icon: 'mat',    c: '#7fe3ff' },
    { id: 'mats30',     name: '강화석 30개',         desc: '강화석을 한 번에 넉넉하게',     price: { gems: 120 },  give: { mats: 30 },   limit: 3, icon: 'mat',    c: '#b46bff' },
    { id: 'box_bronze', name: '모험가의 상자',       desc: '골드 300~800 + 강화석 3~8개',   price: { gold: 400 },  give: { box: 'bronze' }, limit: 5, icon: 'box', c: '#c8a06a' },
    { id: 'box_silver', name: '전사의 상자',         desc: '무작위 장비 1개 (고급 이상 확정)', price: { gold: 1500 }, give: { box: 'silver' }, limit: 3, icon: 'box', c: '#9ac8ff' },
    { id: 'box_gold',   name: '유물 상자',           desc: '무작위 장비 1개 (희귀 이상 확정)', price: { gems: 400 },  give: { box: 'gold' },   limit: 1, icon: 'box', c: '#ffcf5a' },
    { id: 'box_legend', name: '전설의 성물함',       desc: '무작위 장비 1개 (전설 이상 확정)', price: { gems: 2000 }, give: { box: 'legend' }, limit: 1, icon: 'box', c: '#ffb84d' }
  ];
  const DAILY_SUPPLY = { gold: 300, mats: 5, tickets: 0 };

  /* ============ 도감 완성 보상 ============ */
  const CODEX_REWARDS = [
    { count: 10, label: '10종 발견', reward: { gems: 150, mats: 10 } },
    { count: 25, label: '25종 발견', reward: { tickets: 3, mats: 20 } },
    { count: 45, label: '45종 발견', reward: { gems: 500, box: 'gold' } },
    { count: 70, label: '70종 완성', reward: { gems: 1500, box: 'legend' } }
  ];

  /* ============ 심연 상자 (가차 티켓 대신 보석 등) ============ */
  const BOX_DEFS = {
    bronze: { name: '모험가의 상자', color: '#c8a06a', desc: '골드 300~800 + 강화석 3~8개', minRarity: null },
    silver: { name: '전사의 상자',   color: '#9ac8ff', desc: '무작위 장비 (고급 이상 확정)', minRarity: 1 },
    gold:   { name: '유물 상자',     color: '#ffcf5a', desc: '무작위 장비 (희귀 이상 확정)', minRarity: 2 },
    legend: { name: '전설의 성물함', color: '#ffb84d', desc: '무작위 장비 (전설 이상 확정)', minRarity: 4 }
  };

  const TYPE_NAMES = { weapon: '무기', armor: '갑옷', ring: '반지', pet: '펫', skill: '특수능력' };
  const TYPE_ORDER = ['weapon', 'armor', 'ring', 'pet', 'skill'];

  OMD.DATA = {
    RARITIES: RARITIES,
    TOTAL_WEIGHT: TOTAL_WEIGHT,
    PITY: PITY,
    ITEMS: ITEMS,
    ITEM_MAP: ITEM_MAP,
    SKILLS: SKILLS,
    MONSTERS: MONSTERS,
    DUNGEONS: DUNGEONS,
    WEEKLY: WEEKLY,
    EVENT: EVENT,
    DAILY_MISSIONS: DAILY_MISSIONS,
    SHOP: SHOP,
    DAILY_SUPPLY: DAILY_SUPPLY,
    CODEX_REWARDS: CODEX_REWARDS,
    BOX_DEFS: BOX_DEFS,
    TYPE_NAMES: TYPE_NAMES,
    TYPE_ORDER: TYPE_ORDER,
    ENDLESS: ENDLESS,
    ENDLESS_TIERS: ENDLESS_TIERS,
    endlessTierForStage: endlessTierForStage,
    endlessTierByNumber: endlessTierByNumber,
    endlessTiming: endlessTiming,
    endlessScale: endlessScale,
    endlessReward: endlessReward,
    endlessThemeForStage: endlessThemeForStage
  };
})();
