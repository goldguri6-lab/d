/* =============================================================================
   i18n.js — Black Flash Arena 한국어 / English 전환
   -----------------------------------------------------------------------------
   - 기본 언어는 영어(English)이며, 저장된 설정이 없으면 브라우저 언어와 관계없이 영어로 시작한다.
   - ?lang=ko 또는 화면의 한국어 버튼으로 언제든 한국어로 전환할 수 있다.
   - 정적 마크업(index.html)은 영어를 기본 원문으로 쓰고, 한국어로 전환할 때 역번역(KO_BY_EN)으로 한국어 원문을 되돌린다.
   - 스크립트가 만드는 문자열은 T(한국어) 또는 L(한국어, 영어)로 번역한다.
   ============================================================================= */

const STORAGE_KEY = "bfa-lang-v1";
const HANGUL = /[가-힣]/;

let lang = "en";

/* ---------------------------------------------------------------- 사전(ko → en) */
const EN = {
  /* ---- 시작 메뉴 ---- */
  "바로 전투가 시작되지 않는 메인 화면입니다. 아래 메뉴에서 정보를 확인한 뒤 게임을 시작하세요.":
    "This is the title screen — combat only begins once you start. Check the menu on the left, then jump in.",
  "게임 시작": "Start Game",
  "시작 화면을 닫고 전투 준비 상태로 들어갑니다.": "Close the title screen and get combat-ready.",
  "🆕 업데이트 내역": "🆕 Update Notes",
  "새로 추가된 기능과 적용·사용 방법을 확인합니다.": "See what's new and how to use each feature.",
  "🆕 업데이트 내역 & 사용법": "🆕 Update Notes & How to Play",
  "■ v1.3 — 🤖 AI 봇 대전 모드\n• 변경: 고죠·이타도리·스쿠나·메구미 AI 봇과 언제든 1:2 대전 가능 (격파 시 +3 코인, +15 EXP)\n• 적용/사용법: 화면 오른쪽 '🤖 봇 대전 (B)' 버튼 클릭 또는 PC에서 B 키를 누르세요. 다시 누르면 종료됩니다.\n\n■ v1.2 — 🌧️ 시부야 실사화 리마스터 & 대형 조이스틱\n• 변경: 시부야 밤비 파티클, 거울 반사 물웅덩이, 건물 네온·아바타 림라이트 강화, 왼쪽 이동 조이스틱 대폭 확대\n• 적용/사용법: 접속 시 자동 적용되며 모바일은 왼쪽 큰 조이스틱으로 편하게 이동할 수 있습니다.\n\n■ v1.1 — 🎥 3인칭 시점 & 안전 구역 분리\n• 변경: 캐릭터 풀바디 3인칭 시점 추가, 안전 광장 몬스터 제거(결계 전용 사냥터)\n• 적용/사용법: 우측 '📷 1인칭 (V)' 버튼 클릭 또는 V 키로 시점 전환, 광장 남쪽 붉은 아치에서 결계 입장.\n\n■ v1.0 — 🌐 글로벌 실시간 PvP 멀티플레이\n• 변경: 전 세계 유저와 빠른 매칭 및 방 코드 대전 지원\n• 적용/사용법: 왼쪽 메뉴 '글로벌 멀티플레이' 버튼을 눌러 입장하세요.":
    "■ v1.3 — 🤖 AI Bot Battle Mode\n• What's New: Fight 1v2 anytime against Gojo, Itadori, Sukuna & Megumi AI bots (+3 Coins, +15 EXP per KO).\n• How to Use: Click '🤖 Bot Battle (B)' on the right or press B on PC. Click again to turn off.\n\n■ v1.2 — 🌧️ Shibuya Realism Remaster & Larger Joystick\n• What's New: Shibuya night rain particles, mirror-reflective puddles, stronger neon & avatar rim lighting, and a much larger mobile stick.\n• How to Use: Applied automatically on load — mobile players can move easily with the enlarged left stick.\n\n■ v1.1 — 🎥 Third-Person Mode & Safe Plaza Split\n• What's New: Full-body 3rd-person camera added; monsters removed from Safe Plaza (now spawn only inside the Barrier).\n• How to Use: Click '📷 1st Person (V)' on the right or press V to toggle view; enter the Barrier via the southern red arch.\n\n■ v1.0 — 🌐 Global Real-Time PvP Multiplayer\n• What's New: Worldwide Quick Match and 4-digit Room Code duels.\n• How to Use: Select 'Global Multiplayer' from the left menu.",
  "메인 화면을 닫으면 게임 월드는 그대로 유지되며 클릭 후 전투가 시작됩니다.\n\n[🆕 최신 업데이트 v1.3]\n• 🤖 AI 봇 대전: 우측 '🤖 봇 대전 (B)' 버튼 또는 B키로 봇 2명 소환\n• 🎥 3인칭 시점: 우측 '📷 1인칭 (V)' 버튼 또는 V키로 전환\n• 🌧️ 시부야 밤비 · 거울 물웅덩이 실사화 & 대형 모바일 조이스틱 적용\n→ 자세한 변경점과 사용법은 왼쪽 '🆕 업데이트 내역'에서 확인하세요!":
    "Closing this screen keeps the world running, and combat begins once you click.\n\n[🆕 Latest Update v1.3]\n• 🤖 AI Bot Battle: Click '🤖 Bot Battle (B)' on the right or press B to spawn 2 rival bots.\n• 🎥 3rd-Person View: Click '📷 1st Person (V)' on the right or press V to switch camera.\n• 🌧️ Shibuya Night Rain, Mirror Puddles & Larger Mobile Stick active.\n→ Check '🆕 Update Notes' on the left for full details & controls!",
  "시작을 누르면 바로 전투 준비 상태가 됩니다.\n왼쪽 큰 조이스틱 이동 · 화면 드래그 시점 · 오른쪽 공격/점프/스킬 1~5 버튼으로 전투하세요.\n\n[🆕 최신 업데이트 v1.3]\n• 🤖 AI 봇 대전: 우측 '🤖 봇 대전 (B)' 버튼으로 봇 소환!\n• 🎥 3인칭 시점: 우측 '📷 1인칭 (V)' 버튼으로 전환!\n→ 자세한 내역은 왼쪽 '🆕 업데이트 내역'을 눌러 확인하세요.":
    "Tap Start to get combat-ready right away.\nUse the larger left stick to move, drag to look, and tap Attack / Jump / Skills 1–5 on the right.\n\n[🆕 Latest Update v1.3]\n• 🤖 AI Bot Battle: Tap '🤖 Bot Battle (B)' on the right to spawn bots!\n• 🎥 3rd-Person View: Tap '📷 1st Person (V)' on the right to switch!\n→ Tap '🆕 Update Notes' on the left for full details.",
  "📷 1인칭 (V)": "📷 1st Person (V)",
  "🎥 3인칭 (V)": "🎥 3rd Person (V)",
  "🤖 봇 대전 (B)": "🤖 Bot Battle (B)",
  "시점 전환 (1인칭/3인칭)": "Toggle camera view (1st/3rd person)",
  "AI 봇 대전 켜기/끄기": "Toggle AI Bot Battle",
  "제작자 보기": "About the Creator",
  "이 게임을 만든 사람의 정보를 확인합니다.": "See who made this game.",
  "튜토리얼": "Tutorial",
  "조작법과 진행 흐름을 미리 읽어봅니다.": "Read the controls and how a run flows.",
  "설정 / 저장": "Settings / Save",
  "감도와 화면 흔들림을 조정하고 진행 상태를 저장합니다.": "Tune sensitivity and screen shake, and save your progress.",
  "메인 화면을 닫으면 게임 월드는 그대로 유지되지만 전투는 아직 직접 클릭해야 시작됩니다.\n시작 후 화면을 클릭해 마우스를 고정하고, NPC에게 다가가 첫 퀘스트를 받아 보세요.":
    "Closing this screen keeps the world running, but combat still only starts when you click.\nOnce you start, click the screen to lock the mouse, then walk up to the NPC for your first quest.",
  "제작자: KIMMY\nBlack Flash Arena의 시작 화면과 전투 연출을 위한 메인 제작자 표기입니다.":
    "Creator: KIMMY\nCredited as the main creator of Black Flash Arena's title screen and combat direction.",
  "1. 게임 시작을 누른 뒤 화면을 클릭해 마우스를 고정하세요.\n2. WASD로 이동하고 클릭으로 기본 공격을 사용하세요.\n3. Q로 퀘스트 화살표를 켜고, NPC 앞에서 E로 퀘스트를 받으세요.\n4. 숫자키 1~5로 스킬을 쓰고, 이타도리일 때만 R로 복마어주자를 발동할 수 있습니다.":
    "1. Press Start Game, then click the screen to lock the mouse.\n2. Move with WASD and click for basic attacks.\n3. Press Q to show the quest arrow, then press E in front of the NPC to take a quest.\n4. Fire skills with 1-5; only Itadori can call down Malevolent Shrine with R.",
  "게임 감도와 연출을 조정하고 현재 진행 상태를 브라우저에 저장합니다.\n이 화면에서 저장 상태를 확인하고 원할 때 직접 저장하거나 초기화할 수 있습니다.":
    "Adjust sensitivity and effects, then keep your progress in this browser.\nCheck the save status here and save or reset whenever you like.",
  "설정은 현재 브라우저에 자동 저장됩니다.": "Settings are saved automatically in this browser.",
  "제작자 정보와 튜토리얼은 언제든 시작 전에 확인할 수 있습니다.":
    "Creator info and the tutorial are always available before you start.",
  "언어 전환": "Switch language",
  "한국어로 보기": "View in Korean",
  "마우스 감도": "Mouse sensitivity",
  "화면 흔들림 연출 사용": "Screen shake effects",
  "튜토리얼 패널 자동 표시": "Show tutorial panel automatically",
  "지금 저장": "Save now",
  "저장 초기화": "Reset save",
  "캐릭터, 코인, 스킨, 히든 해금, 감도 설정이 이 브라우저에 자동 저장됩니다.":
    "Character, coins, skins, hidden unlocks and sensitivity are saved automatically in this browser.",
  "자동 저장 대기 중": "Waiting to auto-save",
  "진행 상태를 불러오는 중입니다.": "Loading your progress.",
  "1인칭 전투 아레나": "First-person combat arena",
  "시작 화면 → 클릭으로 전투 시작": "Title screen → click to fight",
  "퀘스트, 스킬, 블랙 플래시 콤보": "Quests, skills, Black Flash combos",
  "조작법": "Controls",

  /* ---- HUD ---- */
  "WASD 이동 · Space 점프 · 클릭 공격 · 1~5 스킬 · Q 퀘스트 · T 캐릭터 · E 대화":
    "WASD move · Space jump · Click attack · 1-5 skills · Q quest · T character · E talk",
  "WASD 이동 · Space 점프 · 클릭 공격 · 1~5 스킬 · Q 퀘스트 · T 캐릭터 · V 시점 · E 대화":
    "WASD move · Space jump · Click attack · 1-5 skills · Q quest · T character · V view · E talk",
  "왼쪽 스틱 이동 · 화면 드래그 시점 · 공격 / 점프 / 스킬 1~5 버튼":
    "Left stick to move · drag to look · attack / jump / skill 1-5 buttons",
  "화면을 클릭하면 전투가 시작됩니다.\nWASD로 이동하고 클릭으로 공격하세요.":
    "Click the screen and the fight begins.\nMove with WASD and click to attack.",
  "튜토리얼 닫기": "Close tutorial",
  "스태미나": "Stamina",
  "주력": "Cursed Energy",
  "적 HP": "Enemy HP",
  "경험치": "EXP",
  "스탯 포인트": "Stat points",
  "체력 0": "HP 0",
  "공격력 0": "ATK 0",
  "에너지 0": "Energy 0",
  "체력 강화": "Raise HP",
  "공격력 강화": "Raise ATK",
  "에너지 강화": "Raise energy",
  "스탯 강화": "Upgrade Stats",
  "충전 대기": "Charge standby",
  "스쿠나 퀘스트": "Sukuna Quest",
  "주령 6체 토벌 (0/6)": "Purge 6 curses (0/6)",
  "특급 주령 토벌": "Purge the special grade",
  "사당 관리인에게 보고": "Report to the shrine keeper",
  "퀘스트": "Quest",
  "안전구역 NPC에게 가서 퀘스트를 받으세요.": "Go to the NPC in the safe zone and take a quest.",
  "E : 대화": "E : Talk",
  "E : 숨은 유물 조사": "E : Inspect the relic",
  "상점": "Shop",
  "인벤토리": "Inventory",
  "배경음악 켜기/끄기": "Toggle background music",
  "스탯": "Stats",
  "닫기": "Close",
  "저장": "Save",
  "캐릭터": "Character",
  "달리기": "Run",
  "점프": "Jump",
  "대화": "Talk",
  "공격": "Attack",
  "시부야 스크램블": "Shibuya Scramble",
  "신주쿠 타워라인": "Shinjuku Tower Line",

  /* ---- 캐릭터 선택 ---- */
  "이타도리": "Yuji Itadori",
  "후시구로 메구미": "Megumi Fushiguro",
  "고죠 사토루": "Satoru Gojo",
  "초소우": "Choso",
  "후시구로 토우지": "Toji Fushiguro",
  "이시고리 류": "Ryu Ishigori",
  "료멘 스쿠나": "Ryomen Sukuna",
  "현재 플레이 가능 캐릭터": "Playable now",
  "지금까지 만든 스킬 1~5와 전투 스타일이 모두 유지됩니다.": "Keeps the whole skill set 1-5 and combat style built so far.",
  "선택 가능": "Selectable",
  "그림자 술식과 식신 소환을 사용하는 캐릭터입니다.": "Fights with shadow techniques and shikigami summons.",
  "무하한 술식과 원거리 에너지 공격을 사용하는 캐릭터입니다.": "Uses Limitless and ranged cursed energy attacks.",
  "혈액조작으로 중거리 탄환과 강화 상태를 다루는 캐릭터입니다.": "Controls blood for mid-range shots and buffed states.",
  "주력 없이 무기와 피지컬로 압박하는 고속 근접 캐릭터입니다.": "No cursed energy — a fast melee fighter who presses with steel and physique.",
  "역사상 최고 수준의 주력 출력과 그라니테 블라스터를 사용하는 캐릭터입니다.": "Wields the highest cursed energy output in history and the Granite Blast.",
  "저주의 손가락 10개 필요": "Requires 10 Cursed Fingers",
  "해금은 가능하지만 실제 플레이 구현은 아직 준비 중입니다.": "Unlockable, though his playable build is still in progress.",
  "주력 강화형 근접 캐릭터입니다.\nT 키로 언제든 캐릭터 창을 열어 다른 캐릭터로 바꿀 수 있습니다.":
    "A close-range fighter who raises his cursed energy output.\nPress T anytime to open the character panel and switch fighters.",
  "이타도리 유지 스킬:\n1. 주먹 연타\n2. 주력 전환\n3. 알겠습니다! 나나미!\n4. 푸가\n5. 각성":
    "Itadori's retained skills:\n1. Barrage\n2. Cursed Energy Shift\n3. Got it, Nanami!\n4. Fuga\n5. Awakening",
  "그림자 기반 술식 사용자입니다.\n화면 아래 손 대신 그림자 오라가 나타나고, 식신 소환 스킬을 사용할 수 있습니다.":
    "A shadow-based technique user.\nShadow aura replaces the hand at the bottom of the screen, and he can summon shikigami.",
  "메구미 스킬:\n1. 옥견(벌크업 늑대, 50)\n2. 누에(거대한 해골새, 60)\n3. 그림자 이동\n4. 대량 소환\n5. 영역전개: 감합암예정(그림자 파도/번개/200)":
    "Megumi's skills:\n1. Divine Dog (buffed wolf, 50)\n2. Nue (giant skull bird, 60)\n3. Shadow Step\n4. Mass Summon\n5. Domain Expansion: Chimera Shadow Garden (shadow wave / lightning / 200)",
  "무하한 술식 기반의 원거리 전투 캐릭터입니다.\n푸른 오라를 두른 손으로 에너지 탄과 창, 혁, 허식을 사용합니다.":
    "A ranged fighter built on Limitless.\nWith a blue-aura hand he fires energy shots, Blue, Red and Hollow Purple.",
  "고죠 스킬:\n1. 술식 순전 「창」(50)\n2. 술식 반전 「혁」\n3. 허식 「자」\n4. 무하한 방어\n5. 영역전개 「무량공처」":
    "Gojo's skills:\n1. Lapse: Blue (50)\n2. Reversal: Red\n3. Hollow: Purple\n4. Infinity Guard\n5. Domain Expansion: Unlimited Void",
  "역사상 최고 수준의 주력 출력을 지닌 전투 캐릭터입니다.\n손에 빛을 모아 작은 주력 탄부터 고출력 그라니테 블라스터까지 단순하지만 압도적인 화력을 발휘합니다.":
    "A fighter with the highest cursed energy output in history.\nHe gathers light in his hand and fires everything from small bolts to the high-powered Granite Blast.",
  "이시고리 스킬:\n1. 그라니테 블라스터\n2. 충전형 그라니테 블라스터\n3. 주력 출력 상승\n4. 근거리 주력 폭발\n5. 최대 출력 상태":
    "Ishigori's skills:\n1. Granite Blast\n2. Charged Granite Blast\n3. Output Up\n4. Close-Range Burst\n5. Max Output",
  "혈액조작 기반의 중거리 전투 캐릭터입니다.\n붉은 혈액 탄환과 강화 상태를 사용하며, Blood Energy를 자원으로 소비합니다.":
    "A mid-range fighter built on blood manipulation.\nHe fires red blood bullets and buffs himself, spending Blood Energy to do it.",
  "초소우 스킬:\n1. 천혈\n2. 초신성\n3. 적혈조술\n4. 적린약동\n5. 적린약동・재":
    "Choso's skills:\n1. Piercing Blood\n2. Supernova\n3. Blood Manipulation\n4. Flowing Red Scale\n5. Flowing Red Scale: Stack",
  "주력이 전혀 없는 대신 순수한 피지컬과 무기술로 싸우는 근접 캐릭터입니다.\n짧은 검과 창을 쥔 상태로 빠르게 파고들며, 스태미나를 써서 폭발적인 압박을 넣습니다.":
    "A close-range fighter with no cursed energy at all — pure physique and weapon craft.\nHe dives in with a short blade and a spear, spending stamina for explosive pressure.",
  "토우지 스킬:\n1. 급습\n2. 연속 베기\n3. 천역모\n4. 암살자의 발놀림\n5. 최강의 피지컬":
    "Toji's skills:\n1. Ambush\n2. Blade Rush\n3. Inverted Spear\n4. Assassin's Footwork\n5. Peak Physique",
  "붉은 참격과 검은 재액의 오라를 두른 압도적인 보스형 캐릭터입니다.\n근접과 원거리 모두 강하며, 빠르고 공격적인 전투를 펼칩니다.":
    "An overwhelming boss-class fighter wrapped in red slashes and a black aura of calamity.\nStrong at every range, he fights fast and aggressively.",
  "스쿠나 스킬:\n1. 해체\n2. 거대 참격\n3. 삼중 참격\n4. 공중 참격(R 연계)\n5. 손가락 포식":
    "Sukuna's skills:\n1. Dismantle\n2. Cleave\n3. Triple Slash\n4. Aerial Slash (R chain)\n5. Finger Devour",
  "저주의 손가락 열 개가 모였을 때 해금되는 봉인된 캐릭터입니다.\n현재는 선택할 수 없으며 손가락 퀘스트를 통해 해금해야 합니다.":
    "A sealed character who unlocks once all ten Cursed Fingers are gathered.\nHe can't be picked yet — clear the finger quest to free him.",
  "해금 조건:\n저주의 손가락 10개 수집": "Unlock requirement:\nCollect 10 Cursed Fingers",
  "Cursed King": "Cursed King",
  "사용 가능": "Available",
  "잠금됨": "Locked",
  "완료": "Done",
  "미완료": "Not yet",
  "스쿠나는 아직 플레이 구현 전입니다": "Sukuna isn't playable yet",
  "아직 선택할 수 없는 캐릭터입니다": "You can't pick this character yet",

  /* ---- 스킬 이름 ---- */
  "주먹 연타": "Barrage",
  "발차기 3연속 공격": "Three-hit kick combo",
  "주력 전환": "Cursed Energy Shift",
  "5초간 다른 스킬 쿨타임 감소": "Shortens other skill cooldowns for 5s",
  "알겠습니다! 나나미!": "Got it, Nanami!",
  "스태미나 100% 회복": "Restores 100% stamina",
  "푸가": "Fuga",
  "불화살 발사 + 거대 불기둥": "Flaming arrow plus a huge pillar of fire",
  "거대 불화살 발사 + 폭발": "Fires a giant flaming arrow that explodes",
  "각성": "Awakening",
  "공격력 + 이동속도 증가": "Attack and movement speed up",
  "옥견": "Divine Dog",
  "벌크업 늑대 소환, 50 데미지": "Summons a buffed wolf, 50 damage",
  "누에": "Nue",
  "거대 해골새 번개, 60 데미지": "Giant skull bird lightning, 60 damage",
  "그림자 이동": "Shadow Step",
  "짧은 거리 순간이동": "Short-range teleport",
  "대량 소환": "Mass Summon",
  "작은 식신 다수 소환": "Summons many small shikigami",
  "감합암예정": "Chimera Shadow Garden",
  "영역전개, 파도+번개, 200 데미지": "Domain: shadow wave + lightning, 200 damage",
  "천혈": "Piercing Blood",
  "평타 20회 충전 후 초고출력 천혈 발사": "After 20 basic hits, fires a max-power shot",
  "초신성": "Supernova",
  "혈구 폭발, 다단 범위 공격": "Blood-bullet explosion, multi-hit area attack",
  "적혈조술": "Blood Manipulation",
  "전방 혈액 공격, 20 데미지": "Forward blood attack, 20 damage",
  "적린약동": "Flowing Red Scale",
  "6초 이동/공속 증가": "6s movement and attack speed up",
  "적린약동・재": "Flowing Red Scale: Stack",
  "8초 강화, 데미지/치명 증가": "8s buff to damage and crit",
  "술식 순전 「창」": "Lapse: Blue",
  "파란 에너지 구체, 50 데미지": "Blue energy sphere, 50 damage",
  "술식 반전 「혁」": "Reversal: Red",
  "붉은 폭발, 25 데미지": "Red explosion, 25 damage",
  "허식 「자」": "Hollow: Purple",
  "보라색 거대 탄, 50 데미지": "Huge violet orb, 50 damage",
  "무하한 방어": "Infinity Guard",
  "5초 무적 보호막": "5s invincible barrier",
  "무하한": "Infinity",
  "무량공처": "Unlimited Void",
  "8초 영역전개, 정지+공격력 증가": "8s domain, stun plus attack up",
  "그라니테 블라스터": "Granite Blast",
  "좌클릭 홀드로 커지는 대형 청색 포격": "Hold left click to grow a huge blue shot",
  "이연 그라니테": "Twin Granite",
  "0.5초 간격의 장거리 2연 레이저": "Two long-range lasers 0.5s apart",
  "주력 출력 상승": "Output Up",
  "5초 동안 모든 공격 강화": "All attacks boosted for 5s",
  "정비 동작": "Quick Fix",
  "머리를 쓸어 넘기며 주력 100 회복": "Sweeps his hair back, restores 100 energy",
  "최대 출력": "Max Output",
  "8초 동안 공격 강화, 주력 소모 증가": "8s attack boost, higher energy cost",
  "급습": "Ambush",
  "전방 고속 돌진, 25 데미지": "Fast dash forward, 25 damage",
  "연속 베기": "Blade Rush",
  "3회 빠른 참격, 각 12 데미지": "Three fast slashes, 12 damage each",
  "천역모": "Inverted Spear",
  "강화 해제 느낌의 찌르기, 20 데미지": "A thrust that strips buffs, 20 damage",
  "암살자의 발놀림": "Assassin's Footwork",
  "5초 속도 증가 + 어두운 시야": "5s speed up with a darkened view",
  "최강의 피지컬": "Peak Physique",
  "10초 공격력/돌진 강화": "10s attack and dash boost",
  "해체": "Dismantle",
  "가로/세로/비스듬 참격, 총 25 데미지": "Horizontal, vertical and diagonal cuts, 25 damage total",
  "거대 참격": "Cleave",
  "무지개빛 초대형 참격, 30 데미지": "Huge iridescent slash, 30 damage",
  "삼중 참격": "Triple Slash",
  "가로-세로-전방 참격 연계": "Chained horizontal, vertical and forward slashes",
  "영역전개": "Domain Expansion",
  "복마어주자, 참격 폭풍 전개": "Malevolent Shrine, a storm of slashes",
  "영역전개 종료": "Domain closed",
  "복마어주자": "Malevolent Shrine",
  "그림자 강타": "Shadow Strike",
  "그림자 연타": "Shadow Barrage",
  "혈액 탄환": "Blood Bullet",
  "Blood Energy 부족": "Not enough Blood Energy",
  "초고출력 천혈": "Max Piercing Blood",
  "천혈 준비": "Piercing Blood ready",
  "머리 위 그라니테 블라스터 충전": "Charging Granite Blast overhead",
  "머리 위 그라니테 블라스터": "Granite Blast overhead",
  "주력 탄 충전": "Charging energy shot",
  "주력 충전": "Charging cursed energy",
  "주력 부족": "Not enough cursed energy",
  "주력이 부족하다": "Not enough cursed energy",
  "좌클릭 홀드로 그라니테 블라스터 충전": "Hold left click to charge Granite Blast",
  "정비 완료": "Quick fix done",
  "푸른 탄": "Blue bolt",
  "스태미나 부족": "Not enough stamina",
  "그라니테 블라스터 준비 완료\n좌클릭을 길게 눌러 크기와 데미지를 올리세요":
    "Granite Blast ready\nHold left click to raise its size and damage",
  "최대 출력 상태\n모든 공격 강화 / 주력 소모 증가": "Max output\nAll attacks boosted / higher energy cost",
  "주력 출력 상승 상태": "Output boosted",

  /* ---- 상점 / 인벤토리 ---- */
  "주먹 스킨 상점": "Fist Skin Shop",
  "코인: 0": "Coins: 0",
  "붉은 균열 주먹 스킨": "Crimson cracked-fist skin",
  "푸른 화염 주먹 스킨": "Azure flame fist skin",
  "검은 번개 주먹 스킨": "Black lightning fist skin",
  "히든 퀘스트 전용 전설 주먹 스킨": "Legendary fist skin, hidden quest only",
  "10 코인": "10 Coins",
  "잠금": "Locked",
  "장착 중": "Equipped",
  "장착": "Equip",
  "히든 퀘스트": "Hidden quest",
  "코인이 부족합니다": "Not enough coins",
  "히든 퀘스트로만 해금됩니다": "Only unlockable through the hidden quest",
  "한정 퀘스트에서 획득한 아이템과 캐릭터 해금 상태를 확인합니다.":
    "Check items won from limited quests and which characters you've unlocked.",
  "저주의 손가락": "Cursed Finger",
  "스쿠나 해금 상태": "Sukuna unlock",
  "손가락 10개를 모으면 스쿠나 캐릭터가 해금됩니다.\n현재는 해금만 가능하고 실제 플레이 구현은 아직 준비 중입니다.":
    "Collect 10 fingers to unlock Sukuna.\nHe can be unlocked now, but his playable build is still in progress.",
  "도쿄 타워 뒤의 숨은 유물을 각성시킨 전설 스킨": "A legendary skin awakened from a hidden relic behind Tokyo Tower",

  /* ---- 퀘스트 선택 / 스탯 ---- */
  "퀘스트 선택": "Choose a Quest",
  "일반 퀘스트를 진행하거나, 한정 퀘스트인 손가락 회수 작전에 들어갈 수 있습니다.":
    "Take a normal quest, or start the limited Finger Recovery operation.",
  "일반 퀘스트\n주령 결계에서 주령 토벌 임무를 시작합니다.": "Normal Quest\nStart a purge job inside the Cursed Hunting Zone.",
  "손가락 퀘스트\n주령 결계 중앙에 특급 주령을 불러냅니다.":
    "Finger Quest\nSummon the special grade curse at the center of the Cursed Hunting Zone.",
  "일반 퀘스트\n안전구역 주변 토벌 임무를 시작합니다.": "Normal Quest\nStart a purge job around the safe zone.",
  "손가락 퀘스트\n무서운 괴물을 불러내고 별도의 보스 던전으로 이동합니다.":
    "Finger Quest\nSummon a terrifying monster and enter its boss dungeon.",
  "손가락 퀘스트는 플레이어가 쓰러지거나 괴물을 처치하면 종료되며, 결과와 상관없이 저주의 손가락 1개를 획득합니다.":
    "The finger quest ends when you fall or kill the monster — either way you earn 1 Cursed Finger.",
  "레벨업으로 얻은 포인트를 투자해 체력, 공격력, 에너지를 강화합니다.\n모바일에서는 오른쪽 아래 '스탯' 버튼으로도 열 수 있습니다.":
    "Spend points from level-ups to raise HP, attack and energy.\nOn mobile you can also open this with the 'Stats' button at the bottom right.",
  "남은 포인트": "Points left",
  "최대 체력과 생존력이 올라갑니다.": "Raises max HP and survivability.",
  "체력 +": "HP +",
  "평타와 스킬 피해량이 함께 강해집니다.": "Raises basic attack and skill damage together.",
  "공격력 +": "ATK +",
  "최대 에너지와 전투 유지력이 올라갑니다.": "Raises max energy and sustain in a fight.",
  "에너지 +": "Energy +",

  /* ---- 진행 / 저장 ---- */
  "자동 저장 완료": "Auto-saved",
  "수동 저장 완료": "Saved",
  "스탯 분배 저장": "Stats saved",
  "캐릭터 변경 저장": "Character saved",
  "감도 설정 저장": "Sensitivity saved",
  "연출 설정 저장": "Effects saved",
  "튜토리얼 설정 저장": "Tutorial setting saved",
  "퀘스트 진행 저장": "Quest saved",
  "퀘스트 보상 저장": "Reward saved",
  "스킨 진행 저장": "Skins saved",
  "히든 해금 저장": "Hidden unlock saved",
  "손가락 퀘스트 저장": "Finger quest saved",
  "저주의 손가락 저장": "Cursed Finger saved",
  "스쿠나 해금 완료": "Sukuna unlocked",
  "스쿠나 해금 컷신 시작": "Sukuna cutscene started",
  "진행 상태 저장": "Progress saved",
  "서버에 저장 중...": "Saving to server...",
  "저장에 실패했습니다.": "Save failed.",
  "서버 저장 데이터가 없습니다. 새 진행 상태로 시작합니다.": "No server save found. Starting fresh.",
  "저장 데이터가 없습니다. 새 진행 상태로 시작합니다.": "No save found. Starting fresh.",
  "서버 저장 데이터를 불러왔습니다": "Loaded the save from the server",
  "브라우저 저장 데이터를 불러왔습니다": "Loaded the save from this browser",
  "저장 데이터를 읽지 못해 새로 시작합니다.": "Couldn't read the save, so starting fresh.",
  "현재 브라우저에 저장된 진행 상태를 모두 초기화할까요?": "Reset all progress saved in this browser?",

  /* ---- 전투 / 생사 ---- */
  "처치 완료": "Defeated",
  "적의 공격!": "Enemy attack!",
  "지원출동": "Backup incoming",
  "지원병력이 이미 출동 중": "Backup is already on the way",
  "강공격": "Heavy attack",
  "재액의 포효!": "The calamity roars!",
  "재액이 당신을 삼켜 버렸다": "The calamity swallowed you",
  "당신은 죽었다": "You died",
  "일시 정지": "Paused",
  "마우스 고정이 해제되었습니다.\n다시 화면을 클릭하면 전투가 재개됩니다.":
    "Mouse lock released.\nClick the screen again to resume.",
  "재정비 완료": "Regrouped",
  "죽음에서 돌아왔습니다.\n화면을 다시 클릭하면 전투가 재개됩니다.":
    "You're back from the dead.\nClick the screen again to resume.",
  "화면 클릭으로 전투 시작": "Click to start fighting",
  "임시 2D 모드 시작": "Temporary 2D mode started",
  "모바일 전투 시작": "Mobile combat started",
  "모바일 조작": "Mobile controls",
  "스탯 포인트가 없습니다": "No stat points",
  "현재 일반 퀘스트 진행 중": "Normal quest already in progress",
  "퀘스트 중에는 1회만 사용 가능": "Usable once per quest",
  "괴물 토벌 퀘스트 시작": "Monster purge quest started",
  "주먹 스킨 획득": "Fist skin acquired",
  "계속 진행 중": "Keep going",
  "안전구역 NPC를 찾아가 E로 대화하세요.": "Find the NPC in the safe zone and press E to talk.",

  /* ---- 스쿠나 퀘스트 ---- */
  "봉인의 관리인": "Keeper of the Seal",
  "특급 주령의 기척": "A special grade stirs",
  "스쿠나 퀘스트 2단계": "Sukuna Quest — step 2",
  "주령 6체를 토벌했습니다.\n사당 관리인에게 돌아가 특급 주령 강림 의식을 시작하세요.":
    "Six curses purged.\nReturn to the shrine keeper and begin the rite that calls down the special grade.",
  "스쿠나 퀘스트 수락": "Sukuna quest accepted",
  "\"이 도시에 료멘 스쿠나의 손가락 열 개가 흩어졌다.\n주령 6체를 토벌해 재액을 끌어모아라. 그대가 준비되면 특급 주령을 깨우마.\"":
    "\"Ten of Ryomen Sukuna's fingers lie scattered across this city.\nPurge six curses and draw the calamity to you. When you are ready, I will wake the special grade.\"",
  "특급 주령 강림": "The special grade descends",
  "관리인이 봉인을 풀자 거대한 특급 주령이 모습을 드러냈다.\n쓰러지기 전에 토벌하라.":
    "The keeper broke the seal, and a colossal special grade curse stepped out.\nPurge it before it puts you down.",
  "이미 봉인이 풀렸다": "The seal is already broken",
  "료멘 스쿠나 해금 — 캐릭터 선택 가능": "RYOMEN SUKUNA UNLOCKED — now selectable",
  "료멘 스쿠나 해금": "RYOMEN SUKUNA UNLOCKED",
  "저주의 왕": "KING OF CURSES",
  "팔": "Arms",
  "스쿠나 선택 가능": "SUKUNA SELECTABLE",
  "스쿠나가 해금되었습니다. T 키(모바일은 캐릭터 버튼)로 캐릭터 창을 열어 료멘 스쿠나를 선택하세요.":
    "Sukuna is unlocked. Press T (the character button on mobile) to open the character panel and pick Ryomen Sukuna.",
  "사당 관리인에게 돌아가 특급 주령 강림 의식을 시작하세요.":
    "Return to the shrine keeper and begin the rite that calls down the special grade.",
  "특급 주령 토벌 완료 — 사당 관리인에게 보고하세요.":
    "Special grade purged — report to the shrine keeper.",
  "안전 광장의 관리인에게 가서 E로 퀘스트를 받으세요.":
    "Go to the keeper in the safe plaza and press E to take the quest.",
  "안전 광장의 관리인에게 가서 E로 퀘스트를 받으세요. 주령 결계 입구는 광장 남쪽의 붉은 아치(E)입니다.":
    "Meet the keeper in the safe plaza and press E for a quest. The Cursed Hunting Zone gate is the red arch at the south end of the plaza (E).",
  "주령 결계": "Cursed Hunting Zone",
  "결계": "Zone",
  "결계 주령": "Curses",
  "주령 결계 입장": "Enter Cursed Hunting Zone",
  "안전 광장 남쪽 붉은 아치에서 E로 입장": "Press E at the red arch on the south side of the safe plaza",
  "안전 광장 남쪽 붉은 아치에서 '대화' 버튼": "Talk button at the red arch on the south side of the safe plaza",
  "퀘스트 완료. NPC에게 돌아가 코인 10개를 받으세요.": "Quest complete. Return to the NPC for 10 coins.",
  "보상을 받았습니다. 상점에서 주먹 스킨을 구매하세요.": "Reward claimed. Buy a fist skin in the shop.",
  "코인 +10": "+10 Coins",
  "사당 관리인에게 보고하세요": "Report to the shrine keeper",

  /* ---- 손가락 퀘스트 ---- */
  "손가락의 재액": "The Finger's Calamity",
  "손가락 퀘스트 종료": "Finger quest over",
  "괴물에게 쓰러졌지만 손가락은 확보했습니다.\n3초 후 원점에서 다시 깨어납니다.":
    "The monster took you down, but the finger is yours.\nYou'll wake at the start point in 3 seconds.",
  "재액 토벌 완료": "Calamity purged",
  "손가락 퀘스트 성공": "Finger quest complete",
  "손가락의 재액을 쓰러뜨렸습니다.\n보상으로 저주의 손가락 1개를 획득했습니다.":
    "You defeated the Finger's Calamity.\nReward: 1 Cursed Finger.",
  "이미 손가락 퀘스트 진행 중": "The finger quest is already running",
  "손가락의 재액 출현": "The Finger's Calamity appears",
  "한정 퀘스트 시작": "Limited quest started",
  "엄청나게 무서운 괴물이 보스 던전에 소환되었습니다.\n괴물을 처치하거나 쓰러질 때까지 싸우면 저주의 손가락을 얻습니다.":
    "A truly terrifying monster has been summoned into the boss dungeon.\nFight until you kill it or fall — either way you earn a Cursed Finger.",
  "퀘스트 완료": "Quest complete",
  "퀘스트 완료. NPC에게 돌아가 보상을 받으세요.": "Quest complete. Return to the NPC for your reward.",
  "보상 획득 완료: 상점에서 주먹 스킨을 구매하세요.": "Reward claimed: buy a fist skin in the shop.",
  "안전구역 NPC에게 돌아가 보상을 받으세요.\n보상 수령 후 다시 대화하면 다음 구역 퀘스트가 열립니다.":
    "Return to the NPC in the safe zone for your reward.\nTalk again after claiming it to unlock the next zone quest.",
  "안전구역 NPC에게 가서 퀘스트 종류를 선택하세요.": "Go to the NPC in the safe zone and choose a quest.",
  "보상을 받았습니다. 히든 스킨 Tokyo Phantom도 해금되었습니다.":
    "Reward claimed. The hidden Tokyo Phantom skin is unlocked as well.",
  "보상을 받았습니다. NPC와 다시 대화하면 다음 퀘스트가 시작됩니다. 도쿄 타워 뒤편도 살펴보세요.":
    "Reward claimed. Talk to the NPC again for the next quest — and take a look behind Tokyo Tower.",
  "히든 퀘스트 힌트: 도쿄 타워 뒤편 골목을 수상한 빛이 감싸고 있습니다.":
    "Hidden quest hint: an odd light clings to the alley behind Tokyo Tower.",
  "퀘스트 완료. NPC에게 돌아가 보상을 받으세요.": "Quest complete. Return to the NPC for your reward.",

  /* ---- 히든 퀘스트 ---- */
  "TOKYO PHANTOM 해금": "TOKYO PHANTOM UNLOCKED",
  "히든 퀘스트 완료": "Hidden quest complete",
  "도쿄 타워 뒤편의 숨은 유물을 찾았습니다.\n보상으로 Tokyo Phantom 주먹 스킨이 즉시 장착되었습니다.\n상점에서도 언제든 다시 장착할 수 있습니다.":
    "You found the hidden relic behind Tokyo Tower.\nThe Tokyo Phantom fist skin is equipped right away as your reward.\nYou can re-equip it in the shop anytime.",

  /* ---- 조작 안내 카드 ---- */
  "스틱": "Stick",
  "이동": "Move",
  "왼쪽 조이스틱을 밀어 이동": "Push the left stick to move",
  "드래그": "Drag",
  "시점 회전": "Look",
  "화면을 끌어 좌우·상하로 둘러보기": "Drag the screen to look around",
  "기본 공격": "Basic attack",
  "오른쪽 공격 버튼 (이시고리는 길게 눌러 충전)": "Right attack button (hold to charge as Ishigori)",
  "스킬": "Skill",
  "오른쪽 스킬 버튼 · 쿨타임은 원형 게이지": "Right skill buttons · cooldown as a circular gauge",
  "스프린트": "Sprint",
  "왼쪽 위 달리기 버튼 토글": "Toggle the Run button at the top left",
  "상호작용": "Interact",
  "NPC 앞에서 '대화' 버튼을 누르기": "Press 'Talk' in front of an NPC",
  "앞·뒤·좌·우 이동, Shift 달리기": "Move forward, back, left and right; Shift to run",
  "마우스": "Mouse",
  "시점": "Look",
  "화면 클릭으로 마우스 고정 후 둘러보기": "Click the screen to lock the mouse, then look around",
  "클릭": "Click",
  "3연타마다 강한 마무리 공격": "Every third hit lands a heavy finisher",
  "쿨타임은 하단 스킬 바에 표시": "Cooldowns show on the skill bar below",
  "점프 후에도 이동 가능": "You can still move while jumping",
  "대화·캐릭터·퀘스트": "Talk · Character · Quest",
  "NPC 대화, 캐릭터 교체, 퀘스트 화살표": "Talk to NPCs, switch characters, show the quest arrow",
  "TIP · 스킬은 쿨타임이 돌아야 다시 나갑니다. 상대 앞에서 1~5를 섞어 쓰면 블랙 플래시 콤보가 더 쉽게 터집니다.":
    "TIP · Skills need their cooldown before they fire again. Mixing 1-5 in front of an enemy makes Black Flash combos land more easily.",

  /* ---- 모바일 튜토리얼 ---- */
  "1. '게임 시작'을 누르면 바로 전투 준비 상태가 됩니다.\n2. 왼쪽 조이스틱으로 이동하고, 화면을 드래그해 시점을 돌립니다.\n3. 오른쪽 버튼으로 공격·점프, 1~5 버튼으로 스킬을 사용합니다.\n4. NPC 앞에서 '대화' 버튼으로 퀘스트를 받고, '스탯' 버튼으로 포인트를 투자하세요.":
    "1. Press 'Start Game' and you're combat-ready right away.\n2. Move with the left stick and drag the screen to look around.\n3. Attack and jump with the right buttons, and fire skills with 1-5.\n4. Take quests with the 'Talk' button in front of an NPC, and spend points with the 'Stats' button.",
  "시작을 누르면 바로 전투 준비 상태가 됩니다.\n왼쪽 조이스틱 이동 · 화면 드래그 시점 · 오른쪽 공격/점프/스킬 1~5 버튼으로 전투합니다.\nNPC에게 다가가 '대화' 버튼으로 첫 퀘스트를 받아 보세요.":
    "Press start and you're combat-ready right away.\nMove with the left stick, drag to look, and fight with the attack / jump / skill 1-5 buttons on the right.\nWalk up to the NPC and tap 'Talk' for your first quest.",
  "시작 버튼을 누르면 바로 전투 준비가 됩니다.\n왼쪽 조이스틱으로 이동하고, 화면을 드래그해 시점을 돌리세요.\nNPC에게 다가가 '대화' 버튼을 누르면 첫 퀘스트를 받을 수 있습니다.":
    "Press start and you're combat-ready right away.\nMove with the left stick and drag the screen to turn your view.\nWalk up to the NPC and tap 'Talk' to take your first quest.",
  "전투 튜토리얼": "Combat tutorial",

  /* ---- 시작 시 인터랙티브 튜토리얼 ---- */
  "튜토리얼 다시 시작": "Restart tutorial",
  "인터랙티브 튜토리얼": "Interactive Tutorial",
  "건너뛰기": "Skip",
  "완료!": "Done!",
  "1단계 · 이동하기": "Step 1 · Move",
  "2단계 · 시점 돌리기": "Step 2 · Look Around",
  "3단계 · 기본 공격": "Step 3 · Basic Attack",
  "4단계 · 주술 스킬": "Step 4 · Cursed Technique",
  "5단계 · 퀘스트 시작하기": "Step 5 · Start a Quest",
  "W A S D 키를 눌러 안전 광장을 걸어 보세요.": "Press W A S D to walk around the safe plaza.",
  "왼쪽 조이스틱을 밀어 이동해 보세요.": "Push the left joystick to move.",
  "화면을 클릭해 마우스를 고정한 뒤 마우스를 움직여 시점을 돌려 보세요.": "Click the screen to lock the mouse, then move the mouse to look around.",
  "화면을 드래그해 시점을 돌려 보세요.": "Drag the screen to look around.",
  "좌클릭으로 기본 공격을 한 번 사용해 보세요.": "Left-click to use a basic attack.",
  "오른쪽 공격 버튼을 눌러 기본 공격을 사용해 보세요.": "Tap the Attack button to use a basic attack.",
  "숫자키 1~5 중 하나를 눌러 스킬을 발동해 보세요.": "Press 1-5 to cast a skill.",
  "오른쪽 스킬 1~5 버튼 중 하나를 눌러 보세요.": "Tap one of the Skill 1-5 buttons.",
  "Q로 퀘스트 안내를 켜고, NPC 앞에서 E를 눌러 대화하세요.": "Press Q to show the quest guide, then press E in front of the NPC to talk.",
  "NPC에게 다가가 '대화' 버튼을 누르세요.": "Walk up to the NPC and tap 'Talk'.",
  "튜토리얼 완료!": "Tutorial Complete!",
  "이제 NPC에게 다가가 퀘스트를 시작하고, 스킬 1~5로 주령을 토벌해 보세요.": "Now walk up to the NPC to start a quest, and purge curses with skills 1-5.",
  "게임 시작을 누르면 단계별 인터랙티브 튜토리얼이 자동으로 시작됩니다.\n\n1. 게임 시작을 누른 뒤 화면을 클릭해 마우스를 고정하세요.\n2. WASD로 이동하고 클릭으로 기본 공격을 사용하세요.\n3. Q로 퀘스트 화살표를 켜고, NPC 앞에서 E로 퀘스트를 받으세요.\n4. 숫자키 1~5로 스킬을 쓰고, 이타도리일 때만 R로 복마어주자를 발동할 수 있습니다.\n\n튜토리얼은 [설정 / 저장]의 '튜토리얼 다시 시작' 버튼으로 언제든 다시 볼 수 있습니다.":
    "Starting the game launches a step-by-step interactive tutorial automatically.\n\n1. Press Start Game, then click the screen to lock the mouse.\n2. Move with WASD and click for basic attacks.\n3. Press Q to show the quest arrow, then press E in front of the NPC to take a quest.\n4. Fire skills with 1-5; only Itadori can call down Malevolent Shrine with R.\n\nYou can replay the tutorial anytime with the 'Restart tutorial' button in Settings / Save.",
  "게임 시작을 누르면 단계별 인터랙티브 튜토리얼이 자동으로 시작됩니다.\n\n1. '게임 시작'을 누르면 바로 전투 준비 상태가 됩니다.\n2. 왼쪽 조이스틱으로 이동하고, 화면을 드래그해 시점을 돌립니다.\n3. 오른쪽 버튼으로 공격·점프, 1~5 버튼으로 스킬을 사용합니다.\n4. NPC 앞에서 '대화' 버튼으로 퀘스트를 받고, '스탯' 버튼으로 포인트를 투자하세요.\n\n튜토리얼은 [설정 / 저장]의 '튜토리얼 다시 시작' 버튼으로 언제든 다시 볼 수 있습니다.":
    "Starting the game launches a step-by-step interactive tutorial automatically.\n\n1. Press 'Start Game' and you're combat-ready right away.\n2. Move with the left stick and drag the screen to look around.\n3. Attack and jump with the right buttons, and fire skills with 1-5.\n4. Take quests with the 'Talk' button in front of an NPC, and spend points with the 'Stats' button.\n\nYou can replay the tutorial anytime with the 'Restart tutorial' button in Settings / Save.",

  /* ---- 글로벌 멀티플레이(PvP) ---- */
  "글로벌 멀티플레이": "Global Multiplayer",
  "전 세계 플레이어와 실시간 PvP 결투 · 빠른 매칭 / 방 코드": "Real-time PvP duels with players worldwide · quick match / room code",
  "글로벌 멀티플레이 · PvP 결투": "Global Multiplayer · PvP Duel",
  "연결 대기 중": "Waiting to connect",
  "접속 0명": "0 online",
  "멀티플레이 닫기": "Close multiplayer",
  "내 프로필": "My profile",
  "닉네임": "Nickname",
  "닉네임을 입력하세요": "Enter a nickname",
  "캐릭터": "Character",
  "이타도리 · 기본 스킨": "Itadori · Default skin",
  "캐릭터와 스킨은 메인 화면에서 T 키로 바꿀 수 있고, 그대로 상대에게 보입니다.": "Change your character and skin with T on the title screen — your opponent sees them exactly as they are.",
  "빠른 매칭": "Quick match",
  "지금 대기 중인 플레이어와 자동으로 매칭됩니다. 먼저 3번 KO 시키면 승리합니다.": "Auto-match with players who are waiting right now. Land 3 KOs first to win.",
  "빠른 매칭 시작": "Start quick match",
  "매칭 취소": "Cancel matching",
  "다른 플레이어를 찾는 중입니다…": "Looking for other players…",
  "방 코드로 대결": "Duel with a room code",
  "방을 만들고 4자리 코드를 친구에게 알려 주세요. 2~4인 자유 대전이 가능합니다.": "Create a room and share the 4-letter code. 2-4 players free-for-all.",
  "방 만들기": "Create room",
  "코드": "CODE",
  "참가": "Join",
  "열린 방": "Open rooms",
  "아직 열린 방이 없습니다.": "No open rooms yet.",
  "Supabase Realtime 기반 글로벌 서버 · 친구는 같은 방 코드를 입력하면 됩니다.": "Global server on Supabase Realtime · friends just enter the same room code.",
  "도쿄 리전 · 자동 재연결": "Tokyo region · auto reconnect",
  "친구에게 이 코드를 알려 주세요. 상대가 들어오면 자동으로 시작됩니다.": "Share this code with a friend. The duel starts as soon as they join.",
  "방장이 시작을 준비하고 있습니다.": "The host is getting ready to start.",
  "방 나가기": "Leave room",
  "코드 복사": "Copy code",
  "나가기": "Leave",
  "승리": "Victory",
  "패배": "Defeat",
  "다시 대결": "Rematch",
  "로비로 돌아가기": "Back to lobby",
  "나": "me",
  "연결됨": "Connected",
  "연결 중…": "Connecting…",
  "재연결 중…": "Reconnecting…",
  "오프라인": "Offline",
  "접속 {n}명": "{n} online",
  "대기 중인 플레이어 {n}명 · 곧 매칭됩니다…": "{n} player(s) waiting · matching soon…",
  "다른 플레이어를 찾는 중입니다… ({s}초)": "Looking for other players… ({s}s)",
  "내 방 코드: {code}": "My room code: {code}",
  "친구를 기다리는 중입니다. 코드를 알려 주세요.": "Waiting for a friend. Share the code.",
  "곧 대결이 시작됩니다.": "The duel starts in a moment.",
  "먼저 3 KO 를 달성했습니다. 다시 대결해 보세요.": "You landed 3 KOs first. Go for a rematch.",
  "상대가 먼저 3 KO 를 달성했습니다. 다시 도전해 보세요.": "Your opponent landed 3 KOs first. Try again.",
  "상대를 KO 시켰습니다!": "You KO'd your opponent!",
  "방 코드를 복사했습니다: ": "Room code copied: ",
  "방 코드: ": "Room code: ",
  "방 코드를 입력해 주세요.": "Enter a room code.",
  "서버에 연결하지 못했습니다.": "Could not reach the server.",
  "서버에 연결하지 못했습니다. 네트워크를 확인해 주세요.": "Could not reach the server. Check your network.",
  "방에 들어가지 못했습니다.": "Could not join that room.",
  "방을 만들지 못했습니다.": "Could not create a room.",
  "방 코드는 4~6자리 영문·숫자입니다.": "Room codes are 4-6 letters and digits.",
  "방장이 다시 시작할 수 있습니다. 조금만 기다려 주세요.": "Only the host can restart. Please wait a moment.",
  "방 입장에 실패했습니다. 다시 빠른 매칭을 눌러 주세요.": "Could not enter the room. Try quick match again.",
};

/* ------------------------------------ 정적 마크업용 영어 → 한국어 역번역 */
// index.html 의 정적 마크업은 영어 원문으로 되어 있다.
// 한국어로 전환할 때 원래 한국어 문구를 되돌리기 위해 사전을 뒤집어 둔다.
const KO_BY_EN = (() => {
  const map = Object.create(null);
  for (const [ko, en] of Object.entries(EN)) {
    if (typeof en !== "string") continue;
    if (!(en in map)) map[en] = ko;
  }
  // 같은 영어 문구가 여러 한국어 원문에 대응하는 경우, 정적 마크업에서 쓰는 원문을 고정한다.
  map["Report to the shrine keeper"] = "사당 관리인에게 보고";
  map["Locked"] = "잠금됨";
  map["Not enough cursed energy"] = "주력 부족";
  map["Look"] = "시점 회전";
  map["Lv.1 | World 1"] = "Lv.1 | 1세계";
  return map;
})();

/* -------------------------------------------------- 숫자가 섞인 문장 규칙 */
const PARTIAL = [
  [/^Lv\.(\d+) \| (\d+)세계$/, (m, lv, w) => `Lv.${lv} | World ${w}`],
  [/^(.+)세계$/, (m, n) => `World ${n}`],
  [/^(.+)세계 도달$/, (m, n) => `World ${n} reached`],
  [/^레벨 업! (Lv\.\d+)$/, (m, lv) => `LEVEL UP! ${lv}`],
  [/^체력 (\d+)$/, (m, n) => `HP ${n}`],
  [/^공격력 (\d+)$/, (m, n) => `ATK ${n}`],
  [/^에너지 (\d+)$/, (m, n) => `Energy ${n}`],
  [/^코인: (\d+)$/, (m, n) => `Coins: ${n}`],
  [/^코인 \+(\d+)$/, (m, n) => `+${n} Coins`],
  [/^(\d+) 코인$/, (m, n) => `${n} Coins`],
  [/^(\d+)초 후 사용$/, (m, n) => `Ready in ${n}s`],
  [/^스탯 강화, 남은 포인트 (\d+)$/, (m, n) => `Upgrade stats, ${n} points left`],
  [/^그라니테 블라스터 (\d+)$/, (m, n) => `GRANITE BLAST ${n}`],
  [/^천혈 충전 (\d+) \/ 20$/, (m, n) => `Piercing Blood charge ${n} / 20`],
  [/^(.+) 선택$/, (m, name) => `${T(name)} selected`],
  [/^(.+) 장착$/, (m, name) => `${T(name)} equipped`],
  [/^(.+) 구매 완료$/, (m, name) => `${T(name)} purchased`],
  [/^(.+) 퀘스트 시작$/, (m, zone) => `${T(zone)} quest started`],
  [/^(.+) 진행 중$/, (m, zone) => `${T(zone)} in progress`],
  [/^퀘스트 완료\. NPC에게 돌아가 코인 (\d+)개를 받으세요\. 현재 (.+)$/, (m, n, w) => `Quest complete. Return to the NPC for ${n} coins. Now in ${T(w)}`],
  [/^괴물 토벌 퀘스트: (\d+) \/ (\d+) 처치$/, (m, a, b) => `Monster purge quest: ${a} / ${b} defeated`],
  [/^주령 (\d+)체 토벌 \((.+)\)$/, (m, n, p) => `Purge ${n} curses (${p})`],
  [/^주령 (\d+) \/ (\d+) 토벌$/, (m, a, b) => `Curses purged ${a} / ${b}`],
  [/^스쿠나 퀘스트: 주령 (\d+) \/ (\d+) 토벌$/, (m, a, b) => `Sukuna quest: curses purged ${a} / ${b}`],
  [/^주령 토벌 퀘스트: (\d+) \/ (\d+)$/, (m, a, b) => `Curse purge quest: ${a} / ${b}`],
  [/^(.+) 토벌: (\d+) \/ (\d+)$/, (m, zone, a, b) => `${T(zone)} purge: ${a} / ${b}`],
  [/^아직 재액이 모자라다\.\n남은 주령을 (\d+)체 더 토벌해 오라\.(.?)$/, (m, n, tail) => `"The calamity is not yet full.\nPurge ${n} more curses and return."`],
  [/^(.+) \((서버 저장됨|이 브라우저에 저장됨|브라우저 저장)\)$/, (m, msg, kind) =>
    `${T(msg)} (${kind === "서버 저장됨" ? "saved to server" : kind === "이 브라우저에 저장됨" ? "saved in this browser" : "browser save"})`],
];

/* ------------------------------------------------------------------- API */
export function getLang() {
  return lang;
}

export function isEnglish() {
  return lang === "en";
}

/** 한국어/영어 중 지금 언어의 문자열을 고른다. */
export function L(ko, en) {
  return lang === "en" ? en : ko;
}

/** 한국어 문자열을 현재 언어로 번역한다(한국어 모드에서는 그대로, 모르는 문장도 그대로). */
export function T(text) {
  if (text === null || text === undefined) return text;
  const raw = String(text);
  if (lang !== "en") return raw;
  if (!HANGUL.test(raw)) return raw;
  const direct = EN[raw];
  if (direct !== undefined) return direct;
  const trimmed = raw.trim();
  if (trimmed !== raw) {
    const inner = EN[trimmed];
    if (inner !== undefined) return raw.replace(trimmed, inner);
  }
  for (const [re, fn] of PARTIAL) {
    if (!fn) continue;
    if (re.test(raw)) return raw.replace(re, (...args) => fn(...args));
  }
  return raw;
}

/** URL(?lang=) → 저장된 선택 → 브라우저 언어 순서로 언어를 정한다. */
export function detectLang() {
  try {
    const q = (new URLSearchParams(window.location.search).get("lang") || "").toLowerCase();
    if (q === "ko" || q === "kr") return "ko";
    if (q === "en") return "en";
  } catch (err) { /* ignore */ }
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "ko" || saved === "en") return saved;
  } catch (err) { /* ignore */ }
  // 저장된 언어 설정이 없는 첫 접속은 브라우저 언어와 관계없이 영어로 시작한다.
  return "en";
}

const textRecords = [];
const attrRecords = [];
let domCaptured = false;

function captureDom(root) {
  if (!root) return;
  const walker = document.createTreeWalker(
    root,
    window.NodeFilter.SHOW_TEXT | window.NodeFilter.SHOW_ELEMENT,
    {
      acceptNode(node) {
        if (node.nodeType === window.Node.ELEMENT_NODE) {
          const tag = node.tagName;
          if (tag === "SCRIPT" || tag === "STYLE" || tag === "NOSCRIPT" || tag === "TEXTAREA") {
            return window.NodeFilter.FILTER_REJECT;
          }
          return window.NodeFilter.FILTER_SKIP;
        }
        const trimmed = (node.nodeValue || "").trim();
        return trimmed && trimmed in KO_BY_EN ? window.NodeFilter.FILTER_ACCEPT : window.NodeFilter.FILTER_REJECT;
      }
    }
  );
  const nodes = [];
  let current = walker.nextNode();
  while (current) {
    nodes.push(current);
    current = walker.nextNode();
  }
  for (const node of nodes) {
    const rawValue = node.nodeValue || "";
    const trimmed = rawValue.trim();
    if (!trimmed) continue;
    textRecords.push({ node, rawValue, trimmed });
  }
  for (const el of root.querySelectorAll("[aria-label], [title], [placeholder]")) {
    for (const name of ["aria-label", "title", "placeholder"]) {
      const value = el.getAttribute(name);
      if (value && value in KO_BY_EN) attrRecords.push({ el, name, value });
    }
  }
}

function paintDom() {
  const english = lang === "en";
  for (const rec of textRecords) {
    let value;
    if (english) {
      value = rec.rawValue;
    } else {
      const ko = KO_BY_EN[rec.trimmed];
      value = ko === undefined ? rec.rawValue : rec.rawValue.replace(rec.trimmed, ko);
    }
    if (rec.node.nodeValue !== value) rec.node.nodeValue = value;
  }
  for (const rec of attrRecords) {
    const ko = english ? undefined : KO_BY_EN[rec.value];
    const next = english || ko === undefined ? rec.value : ko;
    if (rec.el.getAttribute(rec.name) !== next) rec.el.setAttribute(rec.name, next);
  }
}

/** 정적 마크업을 현재 언어로 번역한다(처음 호출 때 한국어 원문을 기억한다). */
export function applyDomTranslations(root = document.body) {
  if (!root) return;
  if (!domCaptured) {
    captureDom(root);
    domCaptured = true;
  }
  paintDom();
}

/** 언어를 바꾸고 저장한 뒤, 화면 언어 변경 이벤트를 보낸다. */
export function setLang(next) {
  lang = next === "en" ? "en" : "ko";
  try { document.documentElement.lang = lang; } catch (err) { /* ignore */ }
  try { localStorage.setItem(STORAGE_KEY, lang); } catch (err) { /* ignore */ }
  paintDom();
  try {
    document.dispatchEvent(new CustomEvent("bfa:langchange", { detail: { lang } }));
  } catch (err) { /* ignore */ }
  return lang;
}

/** 앱 시작 시 한 번 호출. 정한 언어를 반환한다. */
export function initLang(root = document.body) {
  lang = detectLang();
  try { document.documentElement.lang = lang; } catch (err) { /* ignore */ }
  applyDomTranslations(root);
  return lang;
}
