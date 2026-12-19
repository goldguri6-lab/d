/* ONE MORE DUNGEON — i18n (English default, Korean toggle)
   DOM-level translation: every text node / title attribute rendered in Korean is looked up
   in the EN dictionary (or pattern rules) and replaced while lang === 'en'.
   The Korean original is remembered on the node (__omdKo) so switching back to 'ko' restores it. */
(function () {
  'use strict';
  window.OMD = window.OMD || {};
  var HANGUL = /[\uac00-\ud7a3]/;
  var lang = 'en';

  var EN = {
    /* ================= data.js — 등급/아이템/스킬/몬스터/던전/상점 ================= */
    '일반': 'Common', '평범한 장비': 'Plain gear',
    '고급': 'Uncommon', '조금 특별한 장비': 'A little special',
    '희귀': 'Rare', '마법이 깃든 장비': 'Enchanted gear',
    '영웅': 'Epic', '영웅의 것이 틀림없다': 'Heroic, no doubt',
    '전설': 'Legendary', '전설에만 남은 힘': 'Power left only in legend',
    '신화': 'Mythic', '신화가 된 유물': 'A relic turned myth',
    '초월': 'Transcendent', '세계의 법칙을 넘어선 존재': 'Beyond the laws of the world',
    '희귀 이상': 'Rare+', '영웅 이상': 'Epic+', '전설 이상': 'Legendary+', '신화 이상': 'Mythic+',
    '녹슨 단검': 'Rusty Dagger', '오래되어 녹슬었지만 아직 날은 살아 있다.': 'Old and rusted, yet the edge still bites.',
    '낡은 도끼': 'Old Axe', '나무꾼이 쓰던 도끼. 묵직한 한 방이 일품이다.': "A woodcutter's axe. Its heavy blow is a treat.",
    '가죽 조끼': 'Leather Vest', '질긴 가죽으로 만든 기본 방어구.': 'Basic armor made of tough leather.',
    '천사제 갑옷': 'Cloth Robe', '가볍게 몸을 감싸는 천 로브.': 'A light cloth robe that wraps the body.',
    '구리 반지': 'Copper Ring', '구리빛이 은은하게 도는 반지.': 'A ring with a soft copper sheen.',
    '나무 반지': 'Wooden Ring', '고목의 가지로 깎아낸 반지.': 'A ring carved from an old tree branch.',
    '동굴 쥐': 'Cave Rat', '동굴 구석에서 길러진 영리한 쥐.': 'A clever rat raised in a cave corner.',
    '들풀 정령': 'Grass Sprite', '풀잎 사이에 깃든 작은 정령.': 'A tiny spirit dwelling among grass blades.',
    '불꽃 손끝': 'Ember Fingertip', '공격력 +4%': 'ATK +4%', '손끝에 작은 불씨를 맺는 특수 능력.': 'A special ability that holds a small ember at the fingertip.',
    '단단한 피부': 'Tough Skin', '방어력 +5%': 'DEF +5%', '피부를 돌처럼 단단하게 굳히는 능력.': 'An ability that hardens the skin like stone.',
    '강철 장검': 'Steel Longsword', '정갈하게 벼려낸 강철 장검.': 'A cleanly forged steel longsword.',
    '사냥꾼의 단궁': "Hunter's Shortbow", '숨소리조차 들리지 않는 사냥꾼의 활.': "A hunter's bow quieter than a breath.",
    '사슬 갑옷': 'Chain Mail', '촘촘한 사슬이 공격을 흘려낸다.': 'Tight chain links deflect attacks.',
    '모험가 망토': "Adventurer's Cloak", '먼지 묻은 모험가의 낡은 망토.': "An adventurer's dusty old cloak.",
    '은빛 반지': 'Silver Ring', '달빛을 닮은 은빛 반지.': 'A silver ring resembling moonlight.',
    '사냥꾼의 인장': "Hunter's Signet", '사냥꾼의 표식이 새겨진 인장.': "A signet engraved with the hunter's mark.",
    '동굴 박쥐': 'Cave Bat', '어둠 속을 자유롭게 나는 동굴 박쥐.': 'A cave bat that flies freely in the dark.',
    '길고양이': 'Alley Cat', '골드 획득 +5%': 'Gold gain +5%', '동전을 좋아하는 영리한 길고양이.': 'A clever stray cat that loves coins.',
    '날렵한 몸놀림': 'Nimble Grace', '치명타 확률 +3%': 'CRIT chance +3%', '바람처럼 가벼워지는 특수 능력.': 'A special ability that makes you light as wind.',
    '약초 지식': 'Herb Lore', '최대 생명력 +8%': 'Max HP +8%', '약초의 효능을 꿰뚫는 지식.': 'Knowledge that sees through the power of herbs.',
    '룬 창': 'Rune Spear', '창날에 고대 룬이 빛나는 창.': 'A spear whose blade glows with ancient runes.',
    '서리 마법봉': 'Frost Staff', '스킬 피해 +8%': 'Skill DMG +8%', '닿는 곳마다 서리가 내리는 마법봉.': 'A staff that brings frost wherever it touches.',
    '룬 강철 갑옷': 'Rune Steel Armor', '룬이 새겨져 마법을 막아내는 갑옷.': 'Armor engraved with runes that ward off magic.',
    '서리 망령 로브': 'Frost Wraith Robe', '서리 망령의 냉기가 감도는 로브.': 'A robe tinged with the chill of a frost wraith.',
    '룬 반지': 'Rune Ring', '룬 문자가 회전하는 반지.': 'A ring with spinning rune letters.',
    '서리의 인장': 'Frost Signet', '얼음 결정이 박힌 인장.': 'A signet set with an ice crystal.',
    '맹독 두꺼비': 'Venom Toad', '보스 피해 +10%': 'Boss DMG +10%', '등에 맹독을 품은 두꺼비.': 'A toad carrying deadly venom on its back.',
    '불도마뱀': 'Fire Salamander', '몸에서 불꽃을 내뿜는 도마뱀.': 'A lizard that breathes flames from its body.',
    '룬의 가호': 'Rune Blessing', '공격력 +10%': 'ATK +10%', '고대 룬의 힘이 공격을 강화한다.': 'The power of ancient runes strengthens your attacks.',
    '서리 저항': 'Frost Ward', '방어력 +12%, 생명력 +5%': 'DEF +12%, HP +5%', '혹한의 기운을 몸으로 받아들인다.': 'Your body absorbs the bitter cold.',
    '붉은 달 카타나': 'Red Moon Katana', '붉은 달 아래에서만 빛나는 카타나.': 'A katana that shines only under the red moon.',
    '폭풍 망치': 'Storm Hammer', '스킬 피해 +10%': 'Skill DMG +10%', '내려칠 때마다 천둥이 울린다.': 'Thunder roars with every swing.',
    '화염기사 판금갑': 'Flame Knight Plate', '화염기사가 입던 불꺼진 판금갑.': 'Plate armor once worn by a flame knight.',
    '폭풍의 망토': 'Storm Cloak', '폭풍의 전율이 흐르는 망토.': 'A cloak pulsing with the thrill of the storm.',
    '화염의 반지': 'Flame Ring', '불꽃이 뛰노는 반지.': 'A ring where flames dance.',
    '폭풍의 인장': 'Storm Signet', '번개가 박힌 폭풍의 인장.': 'A storm signet set with lightning.',
    '눈올빼미': 'Snow Owl', '스킬 쿨타임 -8%': 'Skill cooldown -8%', '눈처럼 하얀 올빼미. 스킬의 흐름을 밝힌다.': 'A snow-white owl that lights the flow of skills.',
    '유령 고양이': 'Ghost Cat', '골드 획득 +10%': 'Gold gain +10%', '유령이 된 고양이가 동전 냄새를 맡는다.': 'A ghost cat that sniffs out coins.',
    '폭풍의 가호': 'Storm Favor', '치명타 확률 +6%, 치명타 피해 +15%': 'CRIT chance +6%, CRIT DMG +15%', '폭풍이 일격을 벼려준다.': 'The storm hones your strike.',
    '화염 폭주': 'Flame Frenzy', '스킬 피해 +15%': 'Skill DMG +15%', '스킬을 쓸 때마다 화염이 타오른다.': 'Flames blaze with every skill cast.',
    '저주받은 낫': 'Cursed Scythe', '흡혈 4%': 'Lifesteal 4%', '베어낸 생명을 삼키는 저주받은 낫.': 'A cursed scythe that devours the lives it reaps.',
    '용의 대검': 'Dragon Greatsword', '보스 피해 +15%': 'Boss DMG +15%', '용의 이빨로 벼려낸 거대한 대검.': 'A giant greatsword forged from dragon fangs.',
    '용비늘 갑옷': 'Dragon Scale Armor', '용의 비늘을 엮어 만든 갑옷.': 'Armor woven from dragon scales.',
    '저주받은 망토': 'Cursed Cloak', '흡혈 3%': 'Lifesteal 3%', '입은 자의 생명을 조금씩 빨아들인다.': 'Slowly drains the life of its wearer.',
    '용의 눈 반지': 'Dragon Eye Ring', '용의 눈동자가 살아 움직이는 반지.': 'A ring whose dragon eye moves as if alive.',
    '저주받은 인장': 'Cursed Signet', '저주가 새겨진 낡은 인장.': 'An old signet engraved with a curse.',
    '아기 화룡': 'Baby Firedrake', '스킬 피해 +12%': 'Skill DMG +12%', '아직 작지만 용의 피가 흐르는 아기 화룡.': 'Still small, but dragon blood runs through it.',
    '달빛 여우': 'Moonlight Fox', '골드 획득 +15%': 'Gold gain +15%', '달빛을 머금은 꼬리를 가진 여우. 별빛 축제의 한정 펫.': 'A fox with a moonlit tail. Limited pet of the Starlight Festival.',
    '용의 위엄': 'Dragon Majesty', '공격력 +20%, 생명력 +10%': 'ATK +20%, HP +10%', '용의 위엄이 주변을 짓누른다.': 'A dragon\'s majesty weighs on all around.',
    '흡혈의 오라': 'Vampire Aura', '흡혈 6%': 'Lifesteal 6%', '가하는 피해만큼 생명을 되찾는다.': 'Recover life equal to the damage dealt.',
    '천둥 쌍검': 'Thunder Twinblades', '천둥이 두 갈래로 번쩍이는 쌍검.': 'Twin blades flashing with fork lightning.',
    '심연의 마도서': 'Abyss Grimoire', '심연의 지식이 적힌 금서. 읽는 자에게 힘을 준다.': 'A forbidden tome of abyssal knowledge. Gives power to its reader.',
    '천둥신의 갑주': 'Thunder God Armor', '공격력 +8%': 'ATK +8%', '천둥신이 입었다는 신화의 갑주.': 'Mythic armor said to have been worn by the thunder god.',
    '심연의 로브': 'Abyss Robe', '스킬 쿨타임 -10%': 'Skill cooldown -10%', '심연의 어둠이 스며든 로브.': 'A robe soaked in abyssal darkness.',
    '천둥의 심장 반지': 'Thunder Heart Ring', '천둥의 심장이 쿵쿵 뛰는 반지.': 'A ring beating with the heart of thunder.',
    '심연의 인장': 'Abyss Signet', '심연의 문장이 새겨진 인장.': 'A signet engraved with the abyssal crest.',
    '심연 아기용': 'Abyss Wyrmling', '심연에서 부화한 아기용.': 'A baby dragon hatched in the abyss.',
    '천둥 기린': 'Thunder Qilin', '천둥을 타고 달리는 신수 기린.': 'A divine qilin that rides the thunder.',
    '천둥의 심판': 'Thunder Judgment', '보스 피해 +30%, 치명타 확률 +10%': 'Boss DMG +30%, CRIT chance +10%', '보스에게 천둥의 심판을 내린다.': 'Brings thunder\'s judgment upon bosses.',
    '심연의 계약': 'Abyss Pact', '공격력 +25%, 스킬 피해 +20%': 'ATK +25%, Skill DMG +20%', '심연과 맺은 위험한 계약.': 'A dangerous pact made with the abyss.',
    '별을 가르는 성검': 'Star-Splitting Sword', '별 하나를 두 동강 낸다는 초월의 성검.': 'A transcendent blade said to cleave a star in two.',
    '태초의 창': 'Primordial Spear', '스킬 피해 +20%': 'Skill DMG +20%', '세상이 시작될 때 첫빛으로 벼려진 창.': 'A spear forged from the first light of creation.',
    '별빛 성의': 'Starlight Armor', '생명력 +10%': 'HP +10%', '별의 빛을 엮어 만든 성의.': 'Divine armor woven from starlight.',
    '창세의 망토': 'Genesis Cloak', '스킬 쿨타임 -15%': 'Skill cooldown -15%', '우주의 탄생을 담은 망토.': 'A cloak holding the birth of the cosmos.',
    '별의 반지': 'Star Ring', '손가락에 별 하나가 올라앉은 반지.': 'A ring with a star resting on your finger.',
    '시간의 인장': 'Time Signet', '스킬 쿨타임 -12%': 'Skill cooldown -12%', '시간의 흐름이 새겨진 인장.': 'A signet engraved with the flow of time.',
    '창세의 봉황': 'Genesis Phoenix', '흡혈 5%': 'Lifesteal 5%', '불꽃으로 다시 태어나는 창세의 봉황.': 'The primordial phoenix reborn in flames.',
    '별을 삼킨 고래': 'Star-Swallowing Whale', '하늘을 헤엄치며 별을 삼키는 고래.': 'A whale that swims the sky and swallows stars.',
    '별을 삼킨 자': 'Star Eater', '공격력 +40%, 치타 확률 +15%': 'ATK +40%, CRIT chance +15%', '별의 힘을 통째로 삼킨 특수 능력.': 'A special ability that swallowed a star\'s power whole.',
    '초월의 경지': 'Transcendent State', '공격력 +20%, 스킬 피해 +30%, 쿨타임 -20%': 'ATK +20%, Skill DMG +30%, Cooldown -20%', '모든 법칙이 통하지 않는 초월의 경지.': 'A transcendent state where no law applies.',
    '치타 확률': 'crit chance', '치명타 확률': 'CRIT chance',
    '강타': 'Strike', '적에게 공격력 180% 피해': 'Deals 180% ATK damage to the enemy',
    '회전 베기': 'Whirlwind', '모든 적에게 공격력 240% 피해': 'Deals 240% ATK damage to all enemies',
    '치유의 빛': 'Healing Light', '최대 생명력의 25% 회복': 'Restores 25% of max HP',
    '분노의 함성': 'Battle Roar', '5초간 공격력 +40%': 'ATK +40% for 5 seconds',
    '심판의 일격': 'Judgment Blow', '적에게 공격력 480% 피해': 'Deals 480% ATK damage to the enemy',
    '시간의 균열': 'Time Rift', '적에게 공격력 700% 피해, 2초 기절': 'Deals 700% ATK damage and stuns for 2s',
    /* monsters */
    '고블린 전사': 'Goblin Warrior', '슬라임': 'Slime', '고블린 광전사': 'Goblin Berserker', '동굴 오우거': 'Cave Ogre', '고블린 대왕': 'Goblin King',
    '해골 병사': 'Skeleton Soldier', '구울': 'Ghoul', '떠도는 유령': 'Wandering Wraith', '뼈 마법사': 'Bone Mage', '묘지기 골렘': 'Grave Golem', '해골 왕': 'Skeleton King',
    '독두꺼비': 'Venom Toad', '늪뱀': 'Swamp Serpent', '식인꽃': 'Man-Eating Flower', '늪의 히드라': 'Swamp Hydra', '수렁 골렘': 'Bog Golem', '늪의 여왕': 'Swamp Queen',
    '화염 임프': 'Flame Imp', '마그마 슬라임': 'Magma Slime', '용암 골렘': 'Lava Golem', '대장간 거인': 'Forge Titan', '마그마 군주': 'Magma Lord',
    '서리 늑대': 'Frost Wolf', '얼음 정령': 'Ice Sprite', '눈 골렘': 'Snow Golem', '서리 기사': 'Frost Knight', '얼음 뱀': 'Ice Wyrm', '서리 여왕': 'Frost Queen',
    '심연 망령': 'Abyss Wraith', '혼돈 마귀': 'Chaos Fiend', '저주받은 눈': 'Cursed Eye', '심연 기사': 'Abyss Knight', '공허 골렘': 'Void Golem', '심연의 군주': 'Abyss Lord',
    '전쟁의 화신': 'Avatar of War', '폭풍의 지배자': 'Storm Ruler', '무한의 탐식자': 'Endless Devourer', '균열의 왕': 'Rift King',
    '별빛 슬라임': 'Starlight Slime', '축제 인형': 'Festival Doll', '별똥별 정령': 'Starfall Sprite', '별빛 수호자': 'Starlight Guardian', '별빛 골렘': 'Starlight Golem', '별을 삼킨 괴물': 'Star-Swallowing Monster',
    /* endless */
    '혼돈의 문지기': 'Gatekeeper of Chaos', '무한 모드': 'Endless Mode', '∞ 무한': '∞ Endless',
    '끝이 없는 심연의 계단. 단계가 오를수록 보스가 진화하고, 타이밍 게이지가 짧아진다. 최고 단계에 도전하라!': 'An endless stair into the abyss. Each stage evolves the boss and shortens the timing gauge. Chase the highest stage!',
    '기본 보스 + 작은 왕관과 무기': 'Base boss + a small crown and weapon',
    '각성한 문지기': 'Awakened Gatekeeper', '커진 체격 + 거대 뿔 · 어깨 갑옷 · 붉은 망토 · 빛나는 눈': 'Larger frame + great horns, shoulder armor, red cape, glowing eyes',
    '거대한 날개 + 불타는 무기 + 발밑 마법진/오라': 'Great wings + flaming weapon + ground magic circle/aura',
    '황금 왕관 · 광륜(헤일로) · 쌍날개 · 번개 오라 · 다층 갑옷': 'Golden crown, halo, double wings, lightning aura, layered armor',
    '심연의 제왕': 'Abyss Emperor', '흑요석·자수정 갑주 + 별빛 오라 파티클': 'Obsidian-amethyst armor + starlight aura particles',
    '태초의 존재': 'Primordial Being', '신성 백금 갑주 + 광휘 · 성스러운 불꽃 · 빛살': 'Holy platinum armor + radiance, sacred flame, light rays',
    /* dungeons */
    '고블린 동굴': 'Goblin Cave', '초급': 'Beginner', '동굴 깊은 곳에서 고블린들이 소란을 피우고 있다. 초보 모험가가 첫발을 내딛기 좋은 곳.': 'Goblins cause a ruckus deep in the cave. A good first step for new adventurers.',
    '망자의 묘지': 'Graveyard of the Dead', '중급': 'Intermediate', '잠들지 못한 망자들이 떠도는 묘지. 뼈 마법사의 저주가 밤을 짙게 물들인다.': 'A graveyard where restless dead wander. The bone mage\'s curse deepens the night.',
    '독안개 늪': 'Poison Mist Swamp', '독안개가 자욱한 늪지대. 한 발만 잘못 디뎌도 늪의 여왕이 그림자를 드리운다.': 'A swamp thick with poison mist. One wrong step and the swamp queen casts her shadow.',
    '용암 대장간': 'Lava Forge', '고급': 'Uncommon', '불꺼진 모루가 울리는 용암 대장간. 마그마 군주가 검은 연기를 뿜는다.': 'A lava forge where a blazing anvil rings. The magma lord breathes black smoke.',
    '달빛 얼음 성채': 'Moonlit Ice Citadel', '달빛이 얼어붙은 성채. 서리 여왕의 숨결에 성벽마저 얼어붙는다.': 'A citadel frozen in moonlight. Even its walls freeze at the frost queen\'s breath.',
    '심연의 나락': 'Abyss of the Deep', '최상급': 'Top Tier', '빛조차 삼켜버리는 심연의 끝. 심연의 군주가 모든 것을 기다리고 있다.': 'The edge of the abyss that swallows even light. The abyss lord awaits everything.',
    '혼돈의 투기장': 'Arena of Chaos', '주간': 'Weekly', '매주 다른 보스가 기다리는 주간 한정 투기장. 주 1회 특별 보상을 받을 수 있다.': 'A weekly arena with a different boss each week. Claim a special reward once a week.',
    '겨울 별빛 축제': 'Winter Starlight Festival', '별빛 축제': 'Starlight Festival',
    '별똥별이 쏟아지는 겨울, 별빛 유적에 봉인된 고대의 축제가 다시 열린다. 별조각을 모아 한정 보상을 받자!': 'In a winter of falling stars, the ancient festival sealed in the Starlight Ruins opens again. Collect Star Shards for limited rewards!',
    '별조각': 'Star Shard', '별빛 유적': 'Starlight Ruins', '이벤트': 'Event',
    '축제의 불빛이 감도는 별빛 유적. 별을 삼킨 괴물이 유적의 중심에 잠들어 있다.': 'The Starlight Ruins glow with festival lights. A star-swallowing monster sleeps at its heart.',
    '보석 100 + 강화석 10': 'Gems 100 + Enhance Stones 10', '가챠 티켓 2 + 강화석 20': 'Gacha Tickets 2 + Enhance Stones 20',
    '한정 펫 [달빛 여우]': 'Limited Pet [Moonlight Fox]', '보석 500 + 전설 이상 확정 장비': 'Gems 500 + guaranteed Legendary+ gear',
    /* missions */
    '던전 1회 클리어': 'Clear a dungeon once', '던전 3회 클리어': 'Clear a dungeon 3 times', '가챠 1회 뽑기': 'Pull the gacha once',
    '가챠 10회 뽑기': 'Pull the gacha 10 times', '장비 1회 강화': 'Enhance gear once', '보스 1회 처치': 'Defeat a boss once',
    /* shop */
    '체력 포션 1개': 'HP Potion x1', '전투 중 사용 · 최대 체력 40% 즉시 회복': 'Use in battle · instantly restores 40% of max HP',
    '체력 포션 3개 묶음': 'HP Potion x3 Bundle', '포션 3개를 조금 더 저렴하게': 'Three potions for a little less',
    '가챠 티켓 1장': 'Gacha Ticket x1', '가챠를 1회 뽑을 수 있는 티켓': 'A ticket for one gacha pull',
    '가챠 티켓 5장 묶음': 'Gacha Ticket x5 Bundle', '티켓 5장을 조금 더 저렴하게': 'Five tickets for a little less',
    '강화석 10개': 'Enhance Stones x10', '장비 강화에 쓰이는 강화석': 'Enhance Stones used to upgrade gear',
    '강화석 30개': 'Enhance Stones x30', '강화석을 한 번에 넉넉하게': 'A generous pile of Enhance Stones at once',
    '모험가의 상자': 'Adventurer\'s Box', '골드 300~800 + 강화석 3~8개': 'Gold 300–800 + Enhance Stones 3–8',
    '전사의 상자': 'Warrior\'s Box', '무작위 장비 1개 (고급 이상 확정)': '1 random gear (Uncommon+ guaranteed)',
    '유물 상자': 'Relic Box', '무작위 장비 1개 (희귀 이상 확정)': '1 random gear (Rare+ guaranteed)',
    '전설의 성물함': 'Legendary Reliquary', '무작위 장비 1개 (전설 이상 확정)': '1 random gear (Legendary+ guaranteed)',
    /* codex */
    '10종 발견': '10 found', '25종 발견': '25 found', '45종 발견': '45 found', '70종 완성': '70 complete',
    '무작위 장비 (고급 이상 확정)': 'Random gear (Uncommon+ guaranteed)', '무작위 장비 (희귀 이상 확정)': 'Random gear (Rare+ guaranteed)', '무작위 장비 (전설 이상 확정)': 'Random gear (Legendary+ guaranteed)',
    '무기': 'Weapon', '갑옷': 'Armor', '반지': 'Ring', '펫': 'Pet', '특수능력': 'Special'
  };

  /* 동적 문자열 패턴 규칙: [RegExp, replacement] */
  var RULES = [
    [/^골드 \+(\d+)$/, 'Gold +$1'],
    [/^보석 \+(\d+)$/, 'Gems +$1'],
    [/^강화석 \+(\d+)$/, 'Enhance Stones +$1'],
    [/^가챠 티켓 \+(\d+)$/, 'Gacha Ticket +$1'],
    [/^경험치 \+(\d+)$/, 'EXP +$1'],
    [/^스킬 피해 \+(\d+)%$/, 'Skill DMG +$1%'],
    [/^치명타 확률 \+(\d+)%$/, 'CRIT chance +$1%'],
    [/^치명타 피해 \+(\d+)%$/, 'CRIT DMG +$1%'],
    [/^공격력 \+(\d+)%$/, 'ATK +$1%'],
    [/^생명력 \+(\d+)%$/, 'HP +$1%'],
    [/^방어력 \+(\d+)%$/, 'DEF +$1%'],
    [/^최대 생명력 \+(\d+)%$/, 'Max HP +$1%'],
    [/^흡혈 (\d+)%$/, 'Lifesteal $1%'],
    [/^보스 피해 \+(\d+)%$/, 'Boss DMG +$1%'],
    [/^골드 획득 \+(\d+)%$/, 'Gold gain +$1%'],
    [/^스킬 쿨타임 -(\d+)%$/, 'Skill cooldown -$1%']
  ];

  /* ================= UI (ui.js / battle.js / index.html) ================= */
  Object.assign(EN, {
    '골드': 'Gold', '보석': 'Gems', '강화석': 'Enhance Stones', '티켓': 'Tickets', '가챠 티켓': 'Gacha Ticket',
    '최고': 'Best', '도전': 'Go', 'BOSS 도전 ▶': 'Challenge BOSS ▶', '다음 ▶': 'Next ▶', '◀ 이전': '◀ Back',
    '모험 시작 ⚔': 'Start Adventure ⚔', '나가기': 'Exit', '한 번 더! ⚔': 'One More! ⚔', '한 번 더': 'One More',
    '여기서 마치기': 'Stop Here', '계속 싸운다': 'Keep Fighting', '포기한다': 'Give Up',
    '시작': 'Start', '초기화': 'Reset', '저장 초기화': 'Reset Save', '켜짐': 'ON', '꺼짐': 'OFF',
    '구매': 'Buy', '수령': 'Claim', '진행중': 'In Progress', '미달성': 'Not Reached', '전체': 'All',
    '탭하여 장착': 'Tap to equip', '탭하여 교체 · 강화': 'Tap to swap · enhance', '비어 있음': 'Empty',
    '장비 슬롯': 'Gear Slots', '액티브 스킬': 'Active Skills', '레벨 해금 · 강화': 'Unlock by level · upgrade',
    '최대 2개 장착': 'Equip up to 2', '특수능력 1': 'Special 1', '특수능력 2': 'Special 2',
    '생명력': 'HP', '공격력': 'ATK', '방어력': 'DEF', '치명타': 'CRIT', '치명타 피해': 'CRIT DMG',
    '골드 획득': 'Gold gain', '스킬 피해': 'Skill DMG', '보스 피해': 'Boss DMG', '흡혈': 'Lifesteal', '쿨타임 감소': 'Cooldown',
    '전투력': 'Power', '내 전투력': 'My Power', '추천 전투력': 'Recommended Power', '도전 기록': 'Record',
    '필요 레벨': 'Required Lv', '층수': 'Floors', '최종 보스': 'Final Boss', '고유 펫': 'Unique Pet',
    '보상': 'Rewards', '정보': 'Info', '보상 정보': 'Reward Info', '던전 보상 정보': 'Dungeon Rewards',
    '보상: 골드 150': 'Reward: Gold 150', '보상: 골드 200 · 강화석 3': 'Reward: Gold 200 · Enhance Stones 3',
    '보상: 골드 200 · 보석 40': 'Reward: Gold 200 · Gems 40', '보상: 보석 60 · 강화석 5': 'Reward: Gems 60 · Enhance Stones 5',
    '보상: 강화석 5': 'Reward: Enhance Stones 5', '보상: 티켓 1': 'Reward: Ticket 1',
    '클리어 골드': 'Clear Gold', '클리어 보석': 'Clear Gems',
    '클리어 시 별조각 획득 · 첫 클리어 시 보석 +100, 강화석 +10': 'Gain Star Shards on clear · first clear: Gems +100, Enhance Stones +10',
    '첫 클리어 보너스: 보석 +60 강화석 +8': 'First clear bonus: Gems +60, Enhance Stones +8',
    '· 첫 클리어 100% 지급 · 이후 보스 처치 시 8% 확률': '· First clear 100% · 8% chance from bosses after that',
    '연속으로 클리어할수록 보상이 최대 +50%까지 증가!': 'Win consecutively to boost rewards up to +50%!',
    '을 획득합니다. 연속 클리어 시 골드·보석 보상이 보너스(+10%/연속, 최대 +50%)를 받습니다.': ' reward. Win streaks add a bonus (+10% per streak, up to +50%) to gold and gem rewards.',
    '모험가 · Lv.1': 'Adventurer · Lv.1',
    '1회 소환: 보석 100개 또는 티켓 1장 / 10회 소환: 보석 900개 또는 티켓 10장': '1× summon: 100 Gems or 1 Ticket / 10× summon: 900 Gems or 10 Tickets',
    '50회 희귀 이상 · 100회 영웅 이상 · 200회 전설 이상 · 300회 신화 이상 확정. (매 횟수는 해당 등급 이상 획득 시 초기화)': 'Rare+ at 50 · Epic+ at 100 · Legendary+ at 200 · Mythic+ at 300 guaranteed. (Each counter resets when that rarity or higher is pulled)',
    '50회 희귀↑ · 100회 영웅↑ · 200회 전설↑ · 300회 신화↑': 'Rare+ at 50 · Epic+ at 100 · Legendary+ at 200 · Mythic+ at 300',
    '등급별 기본 확률': 'Base rate by rarity', '보스 상자 장비 확률': 'Boss chest gear chance', '✨ 특별 보상 확률': '✨ Special reward chance',
    '소환 확률 & 천장': 'Summon Rates & Pity', '천장 시스템': 'Pity System', '천장 카운터': 'Pity Counter',
    '천장 카운터는 각 등급 이상을 획득하면 0으로 초기화됩니다. (예: 영웅을 뽑으면 희귀·영웅 카운터 초기화)': 'Each pity counter resets to 0 when you obtain that rarity or higher. (e.g. pulling an Epic resets the Rare and Epic counters)',
    '천장 발동 시 해당 등급 이상 풀에서 기본 가중치 비율로 추첨됩니다.': 'When pity triggers, a pull is rolled from that rarity-or-higher pool by base weights.',
    '천장이 보장됩니다.': ' guaranteed by pity.', '강화석(강화 재료)으로 자동 변환': 'auto-converted into Enhance Stones (upgrade material)',
    '뽑은 아이템은': 'Pulled items are', '되며, 중복 아이템은': ' and duplicates are', '됩니다.': '.',
    '도감에 자동 등록': 'auto-registered in the Codex', '· 타이밍 ×1.00': '· Timing ×1.00',
    '· 첫 도전!': '· First run!', '다음 보스': 'Next Boss',
    '결제 수단': 'Payment', '가챠': 'Gacha', '가챠 & 천장 시스템': 'Gacha & Pity System',
    '별의 제단': 'Altar of Stars', '별의 제단에서 첫 소환을 시작해 보세요!': 'Start your first summon at the Altar of Stars!',
    '아직 소환 기록이 없습니다.': 'No summon history yet.', '최근 소환': 'Recent Summons',
    '확률 보기': 'View Rates', '누적 0회 소환': '0 lifetime pulls', '천장': 'Pity',
    '무기 · 갑옷 · 반지 · 펫 · 특수능력': 'Weapon · Armor · Ring · Pet · Special',
    '강화': 'Enhance', '장비': 'Gear', '⚗ 장비 합성': '⚗ Synthesize Gear', '✦ 추천 장착': '✦ Auto Equip',
    '능력치': 'Stats', '의 등급': '', '상세': 'Details', '판매': 'Sell',
    '장비 · 도감 · 상점': 'Gear · Codex · Shop', '일일 미션': 'Daily Missions', '주간 던전': 'Weekly Dungeon',
    '주간 던전 · 혼돈의 투기장': 'Weekly Dungeon · Arena of Chaos', '한정 이벤트': 'Limited Event',
    '한정 이벤트 · 겨울 별빛 축제': 'Limited Event · Winter Starlight Festival', '한정 이벤트 · 별빛 축제': 'Limited Event · Starlight Festival',
    '오늘의 미션': "Today's Missions", '오늘의 미션 · 매일 자정(한국 시간) 초기화 · 수령 가능': "Today's Missions · Resets daily at midnight (KST) · Claimable",
    '전체 보기 ▶': 'View All ▶', '매일 초기화': 'Resets daily', '특별 보상 대기': 'Special reward ready',
    '이번 주 보상 수령 가능!': "This week's reward available!", '이번 주 보상 수령 완료': "This week's reward claimed",
    '이번 주 보스:': "This week's boss:", '기간 종료': 'Event Ended',
    '주간 한정 보상 (주 1회)': 'Weekly limited reward (1×/week)',
    '주 1회 한정 보상: 보석 300 · 티켓 3 · 강화석 40 + 장비 1개(영웅 이상 확정)': 'Weekly limited reward: Gems 300 · Tickets 3 · Enhance Stones 40 + 1 gear (Epic+ guaranteed)',
    '던전 입장 ⚔': 'Enter Dungeon ⚔', '던전을 포기할까요?': 'Abandon the dungeon?',
    '지금까지 모은 보상의': 'Only ', '절반': 'half', '만 챙겨 떠납니다.': ' of the rewards gathered is kept.',
    '실패(포기)해도 그때까지 모은 보상의': 'Even if you fail (or give up), you keep ', '은 챙길 수 있어요.': ' of what you gathered.',
    '이벤트 던전': 'Event Dungeon', '이벤트 보상': 'Event Rewards', '일일 보급 받기': 'Claim Daily Supply',
    '잡화 상점': 'General Shop', '골드와 보석으로 체력 포션 · 티켓 · 강화석 · 특별 상자 구매': 'Buy HP potions, tickets, Enhance Stones, and special boxes with gold and gems',
    '처치 수': 'Kills', '최대 콤보': 'Max Combo', '도달 단계': 'Reached', '돌파한 단계': 'Cleared',
    '다음 보스': 'Next', '주간 던전': 'Weekly',
    '도전': 'Go', '보스': 'Boss',
    '저장됨': 'Saved', '효과음 (SFX)': 'Sound Effects (SFX)', '배경 음악 (BGM)': 'Music (BGM)',
    '튜토리얼 건너뛰기': 'Skip Tutorial', '튜토리얼 다시 보기': 'Replay Tutorial', 'Language · 언어': 'Language',
    '한국어로 전환되었습니다.': 'Switched to Korean.',
    '데이터는 이 기기의 브라우저 저장소(LocalStorage)에 자동 저장됩니다.': "Data is saved automatically to this device's browser storage (LocalStorage).",
    '모험을 시작합니다! 가챠 탭에서 첫 소환을 해 보세요 ✦': 'Your adventure begins! Try your first summon on the Gacha tab ✦',
    '포션': 'Potion', '패링': 'Parry', '합계': 'Total', '출발': 'Go!', '중간 보스': 'Mid-Boss',
    '닫기': 'Close', '던전': 'Dungeon', '도감': 'Codex', '배속': 'Speed', '상점': 'Shop', '설정': 'Settings',
    '체력 포션': 'HP Potion', '포기': 'Abandon', '무한 모드 도전': 'Start Endless Mode',
    '끝없이 오르는 심연 · 보스 진화 · 타이밍 가속': 'Endless abyss · Evolving bosses · Accelerating timing',
    '모은 별조각': 'Star Shards collected', '과': 'and',
    /* 튜토리얼 조각 */
    '끝없이 이어지는 던전과 별의 제단.': 'Endless dungeons and the Altar of Stars.',
    '당신의 모험은 지금부터 시작됩니다.': 'Your adventure starts now.', ', 던전으로!': ', into the dungeon!',
    '상단 바 — 나의 상태': 'Top Bar — Your Status', '상단 바에서': 'From the top bar, check ', '레벨 · 전투력': 'Level · Power',
    '을 한눈에 확인할 수 있어요.': ' at a glance.', '골드 · 보석 · 가챠 티켓 · 강화석': 'Gold · Gems · Gacha Tickets · Enhance Stones',
    '골드와 보석은 누르면 정확한 수치가 보입니다.': 'Tap Gold or Gems to see exact numbers.',
    '던전 — 랜덤 층 · 보스 · 보상': 'Dungeon — Random Floors · Boss · Rewards', '층마다': 'Each floor mixes ', '일반 전투 · 엘리트 · 보물방 · 이벤트방': 'Normal · Elite · Treasure · Event',
    '이 랜덤으로 구성되고, 층이 오를수록 강해집니다.': ' at random and gets stronger as you climb.',
    '중간 보스와': 'Defeat mid-bosses and ', '를 쓰러뜨리면 보상 상자를 획득! 실패해도 모은 보상의': ' to earn a reward chest! Even on failure you keep ',
    '연속 클리어하면 보상이 최대': 'Consecutive clears boost rewards up to ', '별의 제단에서 무기 · 갑옷 · 반지 · 펫 ·': 'At the Altar of Stars, summon weapons, armor, rings, pets, and ',
    '을 소환하세요.': '.', '중복 아이템은 자동으로': 'Duplicates are automatically turned into ', '으로 변환되고, 새 아이템은 도감에 자동 등록돼요.': ', and new items are auto-registered in the Codex.',
    '탭에서 슬롯에 장착하고 강화 · 합성 · 스킬 강화를!': ' tab: equip slots, enhance, synthesize, and upgrade skills!',
    '에서 70종 아이템을 수집하고 완성 보상을 받으세요.': ': collect all 70 items and claim completion rewards.',
    '에서는 티켓 · 강화석 · 특별 상자를 구매할 수 있어요.': ': buy tickets, Enhance Stones, and special boxes.',
    '준비 완료!': 'Ready!', '일일 미션 · 주간 던전 · 한정 이벤트로 반복 보상도 챙기세요.': 'Grab repeat rewards from daily missions, the weekly dungeon, and limited events.',
    '자, 첫 번째 던전으로': 'Now, head into your first dungeon ', '해 볼까요?': '!', '출발': 'Go!',
    /* 고정 문장 */
    '적에게 공격력 180% 피해 · 쿨타임 5초': 'Deals 180% ATK DMG · Cooldown 5s', '5초간 공격력 +40%': 'ATK +40% for 5s',
    '최대 생명력의 25% 회복': 'Restores 25% of max HP', '적 공격 타이밍에 맞춰 누르세요': 'Press on the enemy attack timing',
    '최대 체력 40% 회복': 'Restores 40% of max HP', '1% (전설 이상 확정)': '1% (Legendary+ guaranteed)',
    '+ 영웅 이상 확정 장비 1개': ' + 1 guaranteed Epic+ gear', '보석 300 · 티켓 3 · 강화석 40': 'Gems 300 · Tickets 3 · Enhance Stones 40',
    '신화 이상 확정': 'Mythic+ guaranteed', '영웅 이상 확정': 'Epic+ guaranteed', '전설 이상 확정': 'Legendary+ guaranteed', '희귀 이상 확정': 'Rare+ guaranteed',
    '희귀 이상': 'Rare+', '영웅 이상': 'Epic+', '전설 이상': 'Legendary+', '신화 이상': 'Mythic+',
    '※ 실제 획득 확률은 동일 등급 내 각 아이템에 균등 분배됩니다.': '※ Within a rarity tier, each item has equal odds.',
    'I': 'I', 'Ⅱ': 'II'
  });
  /* 동적 규칙 */
  function trimUnit(v) { return String(Math.round(v * 10) / 10); }
  RULES.push(
    [/^(\d+(?:\.\d+)?)만$/, function (m, a) { return trimUnit(parseFloat(a) * 10) + 'K'; }],
    [/^(\d+(?:\.\d+)?)억$/, function (m, a) { return trimUnit(parseFloat(a) * 100) + 'M'; }],
    [/^(\d+)개$/, '$1'],
    [/^(\d+)단계$/, 'Stage $1'],
    [/^(\d+)회 클리어$/, '$1 clears'],
    [/^연속 클리어 (\d+)회$/, 'Win Streak $1'],
    [/^(\d+) \/ (\d+)층$/, '$1 / $2'],
    [/^(\d+)회 소환$/, '$1 pulls'],
    [/^(\d+)회 소환 (✦+)$/, 'Summon ×$1 $2'],
    [/^(\d+)회까지 (\d+)회$/, '$2 / $1'],
    [/^(\d+)종$/, '$1 types'],
    [/^([\d,]+)G · (\d+)석$/, '$1G · $2 stones'],
    [/^Lv\.(\d+) 이상 필요$/, 'Requires Lv.$1'],
    [/^Lv\.(\d+) 필요$/, 'Lv.$1 required'],
    [/^Lv\.(\d+) 해금$/, 'Unlocks Lv.$1'],
    [/^Lv\.(\d+)\+$/, 'Lv.$1+'],
    [/^STAGE (\d+) · 웨이브$/, 'STAGE $1 · Wave'],
    [/^STAGE (\d+) · BOSS$/, 'STAGE $1 · BOSS'],
    [/^STAGE (\d+) 웨이브 돌파!$/, 'STAGE $1 Wave Cleared!'],
    [/^STAGE (\d+)에서 쓰러졌다…$/, 'Fell at STAGE $1…'],
    [/^STAGE (\d+) 돌파!$/, 'STAGE $1 Cleared!'],
    [/^STAGE (\d+) 도전 ▶$/, 'Challenge STAGE $1 ▶'],
    [/^· (\d+)층$/, '· $1F'],
    [/^(\d+)층$/, '$1F'],
    [/^· 타이밍 ×([\d.]+)$/, '· ×$1'],
    [/^타이밍 ×([\d.]+)$/, 'Timing ×$1'],
    [/^✦ NEW BEST · 최고 (\d+)단계 달성!$/, '✦ NEW BEST · Best Stage $1 reached!'],
    [/^✦ NEW BEST · 최고 (\d+)단계!$/, '✦ NEW BEST · Best Stage $1!'],
    [/^D-(\d+) · 별조각 (\d+)$/, 'D-$1 · Star Shards $2'],
    [/^진행 중 · (D-\d+) · (.+)$/, 'Ongoing · $1 · $2'],
    [/^(\S+) · 이번 주 보스: (.+)$/, function (m, a, b) { return a + " · This week's boss: " + translateString(b); }],
    [/^오늘 구매 (\d+) \/ (\d+)$/, 'Bought today $1 / $2'],
    [/^누적 (\d+)회 소환$/, '$1 lifetime pulls'],
    [/^최근 저장: (.+)$/, 'Last saved: $1'],
    [/^모험가 · (Lv\.\d+)$/, 'Adventurer · $1'],
    [/^골드 ([\d,]+)$/, 'Gold $1'],
    [/^보석 ([\d,]+)$/, 'Gems $1'],
    [/^티켓 ([\d,]+)$/, 'Tickets $1'],
    [/^보석 우선 \(보유 ([\d,]+)\)$/, 'Gems first (owned $1)'],
    [/^티켓 우선 \(보유 ([\d,]+)\)$/, 'Tickets first (owned $1)'],
    [/^가챠 티켓 (\d+)장$/, 'Gacha Tickets ×$1'],
    [/^다음은 BOSS · (.+) · 타이밍 ×([\d.]+)$/, function (m, a, b) { return 'Next: BOSS · ' + translateString(a) + ' · Timing ×' + b; }],
    [/^최고 (\d+)단계$/, 'Best Stage $1'],
    [/^무한 모드 · (\d+)단계$/, 'Endless Mode · Stage $1'],
    [/^\(\d+\)$/, '($&)'],
    [/^\+ (\d+)$/, '+ $1'],
    [/^레벨 업! (Lv \d+)$/, 'Level Up! $1'],
    [/^(.+?) · Lv\.(\d+)\+ · (\d+)층 · 추천 전투력 ([\d,]+)$/, function (m, name, lv, fl, pw) { return translateString(name) + ' · Lv.' + lv + '+ · ' + fl + 'F · Rec. Power ' + pw; }],
    [/^(\d+)G · (\d+)석(.*)$/, '$1G · $2 stones$3'],
    [/^(.+) 확정 장비 1개$/, function (m, r) { return '1 guaranteed ' + translateString(r) + ' gear'; }],
    [/^모험 시작 (\S+)$/, 'Start Adventure $1'],
    [/^(.+?) · 쿨타임 (\d+)초$/, function (m, d, cd) { return translateString(d) + ' · Cooldown ' + cd + 's'; }],
    [/^쿨타임 (\d+)초$/, 'Cooldown $1s']
  );

  var EN_KEYS_BY_LEN = null;
  function phraseKeys() {
    if (EN_KEYS_BY_LEN) return EN_KEYS_BY_LEN;
    EN_KEYS_BY_LEN = Object.keys(EN).filter(function (k) { return k.length >= 2 && HANGUL.test(k); }).sort(function (a, b) { return b.length - a.length; });
    return EN_KEYS_BY_LEN;
  }
  function lookupExact(s) {
    if (EN[s] !== undefined) return EN[s];
    var t = s.replace(/^\s+|\s+$/g, '');
    if (t !== s && EN[t] !== undefined) return s.replace(t, EN[t]);
    return null;
  }
  /* 문장 일부에 사전 구가 섞인 경우를 위한 구 단위 치환 (남은 한글이 있으면 그대로 둔다) */
  function phraseReplace(s) {
    var out = s;
    var keys = phraseKeys();
    var changed = false;
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      if (k.length < 2) continue;
      if (out.indexOf(k) >= 0) { out = out.split(k).join(EN[k]); changed = true; }
    }
    return changed ? out : s;
  }
  function translateString(str) {
    if (lang === 'ko' || str === null || str === undefined) return str;
    var s = String(str);
    if (!HANGUL.test(s)) return s;
    var ex = lookupExact(s);
    if (ex !== null) return ex;
    var t = s.replace(/^\s+|\s+$/g, '');
    for (var i = 0; i < RULES.length; i++) {
      if (RULES[i][0].test(t)) {
        var out = t.replace(RULES[i][0], RULES[i][1]);
        if (out !== t) return s.replace(t, out);
      }
    }
    return phraseReplace(s);
  }

  var ATTRS = ['title', 'aria-label', 'placeholder', 'alt'];
  function translateTextNode(node) {
    var v = node.nodeValue;
    var hasKo = !!(v && HANGUL.test(v));
    if (node.__omdKo !== undefined) {
      // 앱이 텍스트를 바꿔치기했으면(마지막으로 우리가 쓴 값과 다름) 새 값을 원문으로 다시 저장
      if (v !== node.__omdOut) {
        if (hasKo) node.__omdKo = v;
        else { node.__omdKo = undefined; node.__omdOut = undefined; return; }
      }
    } else {
      if (!hasKo) return;
      node.__omdKo = v;
    }
    var src = node.__omdKo;
    var out = lang === 'ko' ? src : translateString(src);
    node.__omdOut = out;
    if (node.nodeValue !== out) node.nodeValue = out;
  }
  function translateAttr(el, name) {
    if (!el.getAttribute) return;
    var v = el.getAttribute(name);
    if (v === null) return;
    if (el.__omdAttr === undefined) el.__omdAttr = {};
    if (el.__omdAttr[name] === undefined) {
      if (!HANGUL.test(v)) return;
      el.__omdAttr[name] = v;
    }
    var src = el.__omdAttr[name];
    var out = lang === 'ko' ? src : translateString(src);
    if (el.getAttribute(name) !== out) el.setAttribute(name, out);
  }
  function walk(root) {
    if (!root) return;
    if (root.nodeType === 3) { translateTextNode(root); return; }
    if (root.nodeType === 1) {
      for (var a = 0; a < ATTRS.length; a++) translateAttr(root, ATTRS[a]);
    }
    if (root.nodeType !== 1 && root.nodeType !== 11 && root.nodeType !== 9) return;
    var stack = [root];
    while (stack.length) {
      var n = stack.pop();
      var tag = n.nodeType === 1 ? n.tagName : '';
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'CANVAS') continue;
      if (n.nodeType === 3) { translateTextNode(n); continue; }
      if (n.nodeType === 1) for (var a2 = 0; a2 < ATTRS.length; a2++) translateAttr(n, ATTRS[a2]);
      var ch = n.childNodes;
      for (var i = ch.length - 1; i >= 0; i--) stack.push(ch[i]);
    }
  }

  var applying = false;
  var observer = null;
  function observe(root) {
    if (!window.MutationObserver || !root) return;
    if (observer) observer.disconnect();
    observer = new MutationObserver(function (muts) {
      if (applying) return;
      applying = true;
      try {
        for (var i = 0; i < muts.length; i++) {
          var m = muts[i];
          if (m.type === 'childList') {
            for (var j = 0; j < m.addedNodes.length; j++) walk(m.addedNodes[j]);
          } else if (m.type === 'characterData') {
            translateTextNode(m.target);
          } else if (m.type === 'attributes') {
            translateAttr(m.target, m.attributeName);
          }
        }
      } finally { applying = false; }
    });
    observer.observe(root, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }
  function apply(root) {
    if (applying) return;
    applying = true;
    try { walk(root || document.getElementById('phone') || document.body); } finally { applying = false; }
  }
  function setLang(l) {
    lang = (l === 'ko') ? 'ko' : 'en';
    if (OMD.game && OMD.game.state && OMD.game.state.settings) OMD.game.state.settings.lang = lang;
    apply();
  }
  function init(state) {
    var l = state && state.settings && state.settings.lang;
    lang = (l === 'ko') ? 'ko' : 'en'; // default English (also for saves without the setting)
    var root = document.getElementById('phone');
    apply(root);
    observe(root);
  }

  OMD.i18n = {
    get lang() { return lang; },
    init: init,
    apply: apply,
    observe: observe,
    setLang: setLang,
    translateString: translateString,
    dict: EN,
    RULES: RULES
  };
})();
