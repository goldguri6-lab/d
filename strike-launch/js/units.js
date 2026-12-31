/* 스타이크:출시 — 36기 기체 데이터 (6계열 × 6기, R/SR/SSR/UR) */
(function () {
  'use strict';
  var SL = window.SL = window.SL || {};

  SL.CLASSES = [
    { key: 'assault', name: '어썰트', en: 'ASSAULT', color: '#57c8ff', desc: '균형 잡힌 근·중거리 주력기' },
    { key: 'sniper',  name: '스나이퍼', en: 'SNIPER',  color: '#7be36b', desc: '장거리 저격·고화력 빔 라이플' },
    { key: 'heavy',   name: '헤비', en: 'HEAVY',   color: '#ffb347', desc: '중장갑·고출력 캐논' },
    { key: 'speed',   name: '스피드', en: 'SPEED',   color: '#ff6bd6', desc: '초고속 기동·근접 절단' },
    { key: 'newtype', name: '뉴타입·사이코', en: 'NEWTYPE', color: '#b48bff', desc: '사이코뮤 판넬·높은 에너지' },
    { key: 'ace',     name: '에이스 커스텀', en: 'ACE CUSTOM', color: '#ffd24a', desc: '커스텀 최상급 에이스기' }
  ];

  /* 등급: R 55% / SR 30% / SSR 12% / UR 3% */
  SL.RARITY = {
    R:   { key: 'R',   name: 'R',   color: '#57a8ff', glow: '#2f7fff', rate: 0.55, dup: 60,  unlock: 400,  hpMul: 1.00, atkMul: 1.00, label: '양산기' },
    SR:  { key: 'SR',  name: 'SR',  color: '#b878ff', glow: '#8a4dff', rate: 0.30, dup: 150, unlock: 950,  hpMul: 1.15, atkMul: 1.12, label: '엘리트기' },
    SSR: { key: 'SSR', name: 'SSR', color: '#ffd24a', glow: '#ffb300', rate: 0.12, dup: 380, unlock: 2200, hpMul: 1.32, atkMul: 1.26, label: '뉴타입급' },
    UR:  { key: 'UR',  name: 'UR',  color: '#ff5a7a', glow: '#ff2a5a', rate: 0.03, dup: 900, unlock: 4800, hpMul: 1.56, atkMul: 1.46, label: '리미트 에이스' }
  };
  SL.RARITY_ORDER = ['R', 'SR', 'SSR', 'UR'];
  SL.RARITY_SLOT = ['R', 'R', 'SR', 'SR', 'SSR', 'UR'];

  var CLASS_BASE = {
    assault: { hp: 1050, atk: 72, spd: 10.6, en: 110 },
    sniper:  { hp: 860,  atk: 98, spd: 9.0,  en: 100 },
    heavy:   { hp: 1450, atk: 85, spd: 7.6,  en: 120 },
    speed:   { hp: 820,  atk: 68, spd: 13.8, en: 125 },
    newtype: { hp: 960,  atk: 88, spd: 11.2, en: 170 },
    ace:     { hp: 1120, atk: 92, spd: 11.6, en: 135 }
  };

  function rgb(hex) { return hex; }

  /* U(계열, 슬롯, 코드, 이름, 모델옵션, 컬러, 스탯보정) */
  function U(cls, slot, code, name, model, colors, tweak) {
    var base = CLASS_BASE[cls];
    var rar = SL.RARITY_SLOT[slot];
    var R = SL.RARITY[rar];
    var tw = tweak || {};
    var hp = Math.round(base.hp * R.hpMul * (tw.hp || 1));
    var atk = Math.round(base.atk * R.atkMul * (tw.atk || 1));
    var spd = Math.round(base.spd * (1 + slot * 0.025) * (tw.spd || 1) * 10) / 10;
    var en = Math.round(base.en * (1 + slot * 0.04) * (tw.en || 1));
    return {
      id: code, code: code, name: name, cls: cls, clsName: (SL.CLASSES.filter(function (c) { return c.key === cls; })[0] || {}).name,
      slot: slot, rarity: rar, hp: hp, atk: atk, spd: spd, en: en,
      colors: {
        main: colors[0], sub: colors[1], accent: colors[2], glow: colors[3],
        eye: colors[4] || colors[3], frame: colors[5] || '#2a2f3d'
      },
      model: Object.assign({ head: 'v', shoulders: 'box', pack: 'thruster', weapon: 'rifle', bulk: 1.0, height: 1.0, legs: 1.0, headScale: 1.0, fin: 'normal' }, model),
      desc: tw.desc || ''
    };
  }

  var LIST = [
    /* ================= 어썰트 (6) ================= */
    U('assault', 0, 'ST-01', '스타이크', { head: 'v', shoulders: 'box', pack: 'thruster', weapon: 'rifle', bulk: 1.0, height: 1.0, legs: 1.0 },
      ['#e8edf5', '#2f5fc4', '#d53a3a', '#48e6ff'], { desc: '연방 표준양산형. 흰 장갑과 푸른 흉부가 상징인 주력기.' }),
    U('assault', 1, 'ST-02', '발리언트', { head: 'twin', shoulders: 'shield', pack: 'thruster', weapon: 'rifle', bulk: 1.06, height: 0.99, legs: 1.0, fin: 'twin' },
      ['#f0f2f6', '#1c2b56', '#ff8c1a', '#6fffe0'], { desc: '어깨 실드가 두꺼운 근접 돌격형 어썰트.' }),
    U('assault', 2, 'ST-03', '크로스레이더', { head: 'v', shoulders: 'box', pack: 'wing', weapon: 'rifle', bulk: 1.05, height: 1.02, legs: 1.02, fin: 'wide' },
      ['#cfd8e6', '#31446e', '#f5c542', '#66f0ff'], { desc: '백팩 윙 바인더로 기동과 화력의 균형을 잡은 SR기.' }),
    U('assault', 3, 'ST-04', '아크엔젤', { head: 'commander', shoulders: 'wing', pack: 'wing', weapon: 'rifle', bulk: 1.0, height: 1.05, legs: 1.03, fin: 'tall' },
      ['#f4f6fb', '#2548a8', '#ffd24a', '#8fe9ff'], { desc: '날개형 어깨 장갑과 사령관 V-안테나의 엘리트기.' }),
    U('assault', 4, 'ST-05', '워든 건담', { head: 'commander', shoulders: 'shield', pack: 'binder', weapon: 'rifle', bulk: 1.14, height: 1.07, legs: 1.02, fin: 'tall' },
      ['#eef1f7', '#a8232e', '#ffcf4a', '#7df9ff'], { desc: '중장갑 흉부와 대형 실드를 갖춘 뉴타입급 수호기.' }),
    U('assault', 5, 'ST-06', '그랑제타', { head: 'unicorn', shoulders: 'wing', pack: 'wing', weapon: 'blade', bulk: 1.05, height: 1.12, legs: 1.05, fin: 'horn' },
      ['#f7f9ff', '#1e3fae', '#ffd76a', '#ffe07a'], { desc: '유니콘 혼과 황금 윙을 단 리미트 에이스. 초월 기동.' }),

    /* ================= 스나이퍼 (6) ================= */
    U('sniper', 0, 'SN-01', '롱샷', { head: 'sensor', shoulders: 'box', pack: 'thruster', weapon: 'long', bulk: 0.96, height: 1.0, legs: 1.0 },
      ['#6f7d6a', '#2b352f', '#d9a441', '#8dff6a'], { desc: '소형 스코프 헤드와 장포신 저격 라이플.' }),
    U('sniper', 1, 'SN-02', '페넥스', { head: 'v', shoulders: 'shield', pack: 'thruster', weapon: 'long', bulk: 0.98, height: 1.02, legs: 1.0, fin: 'wide' },
      ['#d8c7a4', '#2b6e7a', '#e8622a', '#7dffd8'], { desc: '사막 위장 컬러의 중거리 저격기.' }),
    U('sniper', 2, 'SN-03', '루미나', { head: 'sensor', shoulders: 'round', pack: 'cannon', weapon: 'long', bulk: 0.95, height: 1.03, legs: 1.03, fin: 'twin' },
      ['#dce9ff', '#1e2f6e', '#9fd6ff', '#66e0ff'], { desc: '백팩 캐논 유닛과 원형 어깨를 갖춘 정밀 저격 SR기.' }),
    U('sniper', 3, 'SN-04', '아르테미스', { head: 'crest', shoulders: 'shield', pack: 'wing', weapon: 'long', bulk: 0.97, height: 1.05, legs: 1.04, fin: 'tall' },
      ['#f2eefc', '#5a3e9e', '#ffcf6a', '#c9a2ff'], { desc: '달빛 장식 크레스트와 윙 바인더를 단 저격기.' }),
    U('sniper', 4, 'SN-05', '젠스파이더', { head: 'sensor', shoulders: 'spike', pack: 'cannon', weapon: 'long', bulk: 1.02, height: 1.05, legs: 1.06, fin: 'horn' },
      ['#2c3338', '#123a2c', '#7dffb0', '#7dffb0'], { desc: '첨각 어깨와 에메랄드 조준계의 뉴타입급 저격기.' }),
    U('sniper', 5, 'SN-06', '오메가 스트라이커', { head: 'commander', shoulders: 'wing', pack: 'cannon', weapon: 'long', bulk: 1.04, height: 1.1, legs: 1.06, fin: 'tall' },
      ['#f6f8ff', '#b3202e', '#ffd76a', '#ffd76a'], { desc: '황금 저격안과 대형 백팩 캐논의 UR 스나이퍼.' }),

    /* ================= 헤비 (6) ================= */
    U('heavy', 0, 'HV-01', '불워크', { head: 'heavy', shoulders: 'box', pack: 'thruster', weapon: 'cannon', bulk: 1.32, height: 1.04, legs: 1.06 },
      ['#5f6b4a', '#2f3626', '#c9a23c', '#a4ff6a'], { desc: '두꺼운 장갑판과 어깨 캐논 포드의 중장갑 양산기.' }),
    U('heavy', 1, 'HV-02', '베히모스', { head: 'heavy', shoulders: 'spike', pack: 'cannon', weapon: 'cannon', bulk: 1.4, height: 1.06, legs: 1.08 },
      ['#6a5140', '#2b211a', '#ff8a2a', '#ff9d3c'], { desc: '거대 첨각과 흑철 장갑의 돌격 헤비.' }),
    U('heavy', 2, 'HV-03', '타이탄', { head: 'heavy', shoulders: 'shield', pack: 'cannon', weapon: 'cannon', bulk: 1.34, height: 1.08, legs: 1.05 },
      ['#8b98ad', '#2b3c5e', '#ffb347', '#8fd2ff'], { desc: '강철 블루 장갑에 실드 어깨를 단 SR 헤비.' }),
    U('heavy', 3, 'HV-04', '고르곤', { head: 'heavy', shoulders: 'spike', pack: 'binder', weapon: 'cannon', bulk: 1.38, height: 1.09, legs: 1.06 },
      ['#5a1f28', '#231016', '#e0b03c', '#ff5b3c'], { desc: '진홍 장갑과 바인더 캐논의 중화력 SR기.' }),
    U('heavy', 4, 'HV-05', '발바토스 헤비', { head: 'commander', shoulders: 'box', pack: 'cannon', weapon: 'hammer', bulk: 1.36, height: 1.12, legs: 1.08 },
      ['#f0f2f7', '#2b4ca8', '#ffd24a', '#7fd0ff'], { desc: '파괴용 해머와 사령관 안테나의 뉴타입급 헤비.' }),
    U('heavy', 5, 'HV-06', '기가브레이커', { head: 'commander', shoulders: 'spike', pack: 'binder', weapon: 'hammer', bulk: 1.46, height: 1.16, legs: 1.1, fin: 'tall' },
      ['#2a2a33', '#0e0e14', '#ffd24a', '#ff7a3c'], { desc: '흑금 장갑과 대형 해머. 지면을 가르는 UR 중장기.' }),

    /* ================= 스피드 (6) ================= */
    U('speed', 0, 'SP-01', '스위프트', { head: 'v', shoulders: 'round', pack: 'thruster', weapon: 'rifle', bulk: 0.9, height: 0.98, legs: 1.04 },
      ['#69c8ff', '#1f4e8c', '#ffffff', '#9ff6ff'], { desc: '경량 장갑과 고출력 스러스터의 고속기.' }),
    U('speed', 1, 'SP-02', '제퍼', { head: 'twin', shoulders: 'box', pack: 'wing', weapon: 'rifle', bulk: 0.92, height: 0.98, legs: 1.05, fin: 'twin' },
      ['#ffd23c', '#22242c', '#ff5a1f', '#ffe46a'], { desc: '옐로우 스트라이프의 윙 바인더 고속기.' }),
    U('speed', 2, 'SP-03', '윈드레이서', { head: 'crest', shoulders: 'wing', pack: 'wing', weapon: 'blade', bulk: 0.9, height: 1.0, legs: 1.06, fin: 'tall' },
      ['#eef7ef', '#1e7a44', '#f2e14c', '#7dffb0'], { desc: '바람을 가르는 윙 어깨와 빔 블레이드 SR기.' }),
    U('speed', 3, 'SP-04', '하야테', { head: 'v', shoulders: 'round', pack: 'blade', weapon: 'blade', bulk: 0.92, height: 1.01, legs: 1.06 },
      ['#e8e6ea', '#8c1f2c', '#ffcf4a', '#ff8c5a'], { desc: '진홍 컬러와 블레이드 바인더의 근접 SR기.' }),
    U('speed', 4, 'SP-05', '블리츠 건담', { head: 'commander', shoulders: 'wing', pack: 'wing', weapon: 'blade', bulk: 0.94, height: 1.04, legs: 1.08, fin: 'tall' },
      ['#dce4f5', '#16357a', '#36e0ff', '#36e0ff'], { desc: '네이비 장갑과 시안 블레이드의 뉴타입급 고속기.' }),
    U('speed', 5, 'SP-06', '팬텀제로', { head: 'unicorn', shoulders: 'wing', pack: 'blade', weapon: 'blade', bulk: 0.94, height: 1.08, legs: 1.1, fin: 'horn' },
      ['#23202e', '#3a1d5e', '#ff45c8', '#ff45c8'], { desc: '자색 유니콘 혼의 UR 팬텀. 잔상을 남기는 초고속기.' }),

    /* ================= 뉴타입·사이코 (6) ================= */
    U('newtype', 0, 'NT-01', '사이코', { head: 'v', shoulders: 'round', pack: 'ring', weapon: 'funnel', bulk: 0.98, height: 1.02, legs: 1.02 },
      ['#cfc4ea', '#35275e', '#ff6bd6', '#b48bff'], { desc: '라벤더 장갑과 링 백팩의 사이코뮤 양산기.' }),
    U('newtype', 1, 'NT-02', '텔레파스', { head: 'crest', shoulders: 'binder', pack: 'ring', weapon: 'funnel', bulk: 1.0, height: 1.02, legs: 1.02, fin: 'twin' },
      ['#f6e6f2', '#7a2f6e', '#ff9ad8', '#ff8fe0'], { desc: '핑크빛 크레스트와 바인더 어깨의 감응기.' }),
    U('newtype', 2, 'NT-03', '아우라', { head: 'v', shoulders: 'wing', pack: 'ring', weapon: 'funnel', bulk: 1.0, height: 1.04, legs: 1.04, fin: 'wide' },
      ['#e8fff6', '#1f6e62', '#ffd76a', '#7fffd4'], { desc: '민트빛 오라와 윙 어깨의 SR 뉴타입기.' }),
    U('newtype', 3, 'NT-04', '뉴타입 X', { head: 'unicorn', shoulders: 'binder', pack: 'wing', weapon: 'funnel', bulk: 1.02, height: 1.06, legs: 1.05, fin: 'horn' },
      ['#f2ecff', '#4b2b9e', '#d08cff', '#c77dff'], { desc: '유니콘 혼과 판넬 윙을 갖춘 SR 사이코뮤.' }),
    U('newtype', 4, 'NT-05', '사이코뮤', { head: 'commander', shoulders: 'binder', pack: 'ring', weapon: 'funnel', bulk: 1.08, height: 1.1, legs: 1.06, fin: 'tall' },
      ['#efe9ff', '#5a2ea6', '#ffbf5a', '#ffbf5a'], { desc: '황금 링 백팩과 사령관 안테나의 뉴타입급 사이코뮤.' }),
    U('newtype', 5, 'NT-06', '인퍼니트 저스티스', { head: 'unicorn', shoulders: 'wing', pack: 'ring', weapon: 'funnel', bulk: 1.06, height: 1.14, legs: 1.08, fin: 'tall' },
      ['#fbf7ff', '#7a3fc4', '#ffd76a', '#ffd0ff'], { desc: '무지갯빛 오라를 두른 최강 UR 뉴타입기. 판넬 폭풍.' }),

    /* ================= 에이스 커스텀 (6) ================= */
    U('ace', 0, 'AC-01', '커스텀', { head: 'v', shoulders: 'shield', pack: 'thruster', weapon: 'rifle', bulk: 1.02, height: 1.02, legs: 1.02 },
      ['#f2f4f8', '#b3262f', '#ffcf4a', '#7fe8ff'], { desc: '화이트·레드·골드 트라이컬러 커스텀기.' }),
    U('ace', 1, 'AC-02', '로얄', { head: 'commander', shoulders: 'shield', pack: 'wing', weapon: 'rifle', bulk: 1.05, height: 1.04, legs: 1.04, fin: 'tall' },
      ['#fbf6e8', '#1f3f9e', '#ffd24a', '#ffe38a'], { desc: '왕관형 크레스트와 황금 장식의 로열 커스텀.' }),
    U('ace', 2, 'AC-03', '세라프', { head: 'crest', shoulders: 'wing', pack: 'wing', weapon: 'blade', bulk: 1.0, height: 1.06, legs: 1.05, fin: 'tall' },
      ['#fffdf5', '#c79a2e', '#fff1b8', '#ffe07a'], { desc: '천사의 날개를 단 SR 에이스. 빛의 검을 휘두른다.' }),
    U('ace', 3, 'AC-04', '카이저', { head: 'commander', shoulders: 'spike', pack: 'binder', weapon: 'hammer', bulk: 1.14, height: 1.08, legs: 1.06, fin: 'tall' },
      ['#2d2a2e', '#7a1f1f', '#ffd24a', '#ff8a3c'], { desc: '흑금의 제왕기. 묵직한 해머와 첨각 어깨.' }),
    U('ace', 4, 'AC-05', '페니체', { head: 'unicorn', shoulders: 'wing', pack: 'wing', weapon: 'blade', bulk: 1.04, height: 1.12, legs: 1.08, fin: 'horn' },
      ['#fff8f2', '#c42035', '#ffd76a', '#ff8a3c'], { desc: '불사조의 깃을 펼친 뉴타입급 에이스. 홍금 윙.' }),
    U('ace', 5, 'AC-06', '스타이크 제로', { head: 'unicorn', shoulders: 'wing', pack: 'wing', weapon: 'blade', bulk: 1.06, height: 1.16, legs: 1.1, fin: 'tall' },
      ['#ffffff', '#1b3fa8', '#ffd24a', '#7df9ff'], { desc: '전설의 UR 최종기. 백·청·금 삼색 윙과 무지개 코어.' })
  ];

  /* 추가 파생 필드 */
  LIST.forEach(function (u, i) {
    u.index = i;
    u.fullName = u.code + ' ' + u.name;
    u.power = Math.round(u.hp * 0.12 + u.atk * 3.2 + u.spd * 18 + u.en * 0.6);
    var R = SL.RARITY[u.rarity];
    u.rarityColor = R.color;
    u.rarityGlow = R.glow;
  });

  SL.units = LIST;
  SL.unitById = function (id) {
    for (var i = 0; i < LIST.length; i++) if (LIST[i].id === id || LIST[i].code === id) return LIST[i];
    return LIST[0];
  };
  SL.unitsByClass = function (cls) {
    if (!cls || cls === 'all') return LIST.slice();
    return LIST.filter(function (u) { return u.cls === cls; });
  };

  /* 적 기체 팔레트 (어둠+크림슨, 보스는 흑금) */
  SL.enemyColors = function (boss) {
    if (boss) {
      return { main: '#2a2330', sub: '#120e18', accent: '#ffcf4a', glow: '#ff3b3b', eye: '#ff2a2a', frame: '#1a1620' };
    }
    return { main: '#6b2331', sub: '#2c131c', accent: '#ff5a3c', glow: '#ff4a2e', eye: '#ff3a2a', frame: '#241018' };
  };

  /* 등급별 스탯 향상 (중복 강화 +1당 HP/ATK +8%, 최대 +5) */
  SL.enhanceMul = function (lvl) { return 1 + 0.08 * Math.min(5, Math.max(0, lvl || 0)); };
})();
