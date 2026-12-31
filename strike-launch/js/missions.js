/* 스타이크:출시 — 임무 10종 데이터 */
(function () {
  'use strict';
  var SL = window.SL = window.SL || {};

  function E(cls, rar, n, opt) {
    return Object.assign({ cls: cls, rar: rar, n: n || 1 }, opt || {});
  }

  SL.missions = [
    {
      id: 1, name: '제1구역 소행성 정찰', sub: 'OPERATION 01 · PATROL', type: 'kill',
      desc: '콜로니 외곽에 나타난 정찰대를 격파하고 구역을 확보하라.',
      reward: 320, level: 1, hpMul: 0.42, atkMul: 0.42,
      waves: [
        { units: [E('assault', 'R', 2), E('sniper', 'R', 1)] },
        { units: [E('speed', 'R', 2), E('assault', 'R', 1)] }
      ]
    },
    {
      id: 2, name: '전초기지 돌파', sub: 'OPERATION 02 · BREAKTHROUGH', type: 'kill',
      desc: '외곽 전초기지 수비대를 돌파하고 기지 전력을 무력화하라.',
      reward: 420, level: 2, hpMul: 0.48, atkMul: 0.48,
      waves: [
        { units: [E('assault', 'R', 2), E('heavy', 'R', 1)] },
        { units: [E('speed', 'R', 2), E('sniper', 'SR', 1)] },
        { units: [E('assault', 'SR', 1), E('heavy', 'R', 2)] }
      ]
    },
    {
      id: 3, name: '수송선 호위', sub: 'OPERATION 03 · ESCORT', type: 'escort',
      desc: '보급 수송선을 45초간 안전하게 호위하라. 수송선이 파괴되면 실패.',
      reward: 520, level: 3, hpMul: 0.5, atkMul: 0.48,
      duration: 45, shipHp: 600,
      waves: [
        { t: 0, units: [E('speed', 'R', 2)] },
        { t: 8, units: [E('assault', 'R', 2)] },
        { t: 18, units: [E('sniper', 'R', 1), E('speed', 'R', 2)] },
        { t: 28, units: [E('heavy', 'R', 1), E('assault', 'R', 2)] },
        { t: 36, units: [E('assault', 'SR', 1), E('speed', 'R', 1)] }
      ]
    },
    {
      id: 4, name: '에이스 결투', sub: 'OPERATION 04 · DUEL', type: 'boss',
      desc: '적 에이스기 「AC-03 세라프」와의 일대일 결투. 승리하라.',
      reward: 600, level: 4, hpMul: 1.0, atkMul: 0.52,
      waves: [
        { units: [E('ace', 'SR', 1, { elite: true, boss: true, bossName: '세라프', u: 32 })] }
      ]
    },
    {
      id: 5, name: '요새 공략', sub: 'OPERATION 05 · FORTRESS', type: 'targets',
      desc: '요새 발진기(에너지 코어) 3기를 파괴하고 수비대를 소탕하라.',
      reward: 700, level: 5, hpMul: 0.52, atkMul: 0.5,
      targets: [ { x: -32, z: -26, hp: 520 }, { x: 0, z: -38, hp: 620 }, { x: 32, z: -26, hp: 520 } ],
      waves: [
        { units: [E('heavy', 'R', 2), E('assault', 'R', 1)] },
        { units: [E('sniper', 'SR', 1), E('speed', 'R', 2)] }
      ]
    },
    {
      id: 6, name: '콜로니 방어전', sub: 'OPERATION 06 · DEFENSE', type: 'survive',
      desc: '콜로니 게이트를 50초간 사수하라. 게이트 내구도가 0이 되면 실패.',
      reward: 800, level: 6, hpMul: 0.54, atkMul: 0.52,
      duration: 50, baseHp: 700,
      waves: [
        { t: 0, units: [E('assault', 'R', 2), E('speed', 'R', 1)] },
        { t: 10, units: [E('sniper', 'R', 2), E('heavy', 'R', 1)] },
        { t: 22, units: [E('assault', 'SR', 1), E('speed', 'R', 2)] },
        { t: 34, units: [E('heavy', 'SR', 1), E('sniper', 'R', 2)] },
        { t: 42, units: [E('assault', 'SR', 2)] }
      ]
    },
    {
      id: 7, name: '뉴타입 소굴', sub: 'OPERATION 07 · NEWTYPE', type: 'kill',
      desc: '사이코뮤 병기를 운용하는 뉴타입 부대를 섬멸하라.',
      reward: 950, level: 7, hpMul: 0.56, atkMul: 0.54,
      waves: [
        { units: [E('newtype', 'R', 2), E('assault', 'SR', 1)] },
        { units: [E('newtype', 'SR', 2), E('speed', 'R', 1)] },
        { units: [E('newtype', 'SSR', 1, { elite: true, boss: false }), E('assault', 'SR', 1)] }
      ]
    },
    {
      id: 8, name: '쌍둥이 에이스', sub: 'OPERATION 08 · TWIN ACE', type: 'boss',
      desc: '적 쌍둥이 에이스 「HV-05 발바토스 헤비」와 「NT-05 사이코뮤」를 동시에 격파하라.',
      reward: 1100, level: 8, hpMul: 0.78, atkMul: 0.54,
      waves: [
        { units: [
          E('heavy', 'SSR', 1, { elite: true, boss: true, bossName: '발바토스 헤비', u: 16 }),
          E('newtype', 'SSR', 1, { elite: true, boss: true, bossName: '사이코뮤', u: 28 })
        ] }
      ]
    },
    {
      id: 9, name: '요새 최심부', sub: 'OPERATION 09 · CORE', type: 'targets',
      desc: '최심부 코어 4기를 파괴하라. 중장갑 수비대가 요격한다.',
      reward: 1300, level: 9, hpMul: 0.58, atkMul: 0.56,
      targets: [ { x: -40, z: -20, hp: 700 }, { x: -15, z: -42, hp: 700 }, { x: 15, z: -42, hp: 700 }, { x: 40, z: -20, hp: 700 } ],
      waves: [
        { units: [E('heavy', 'R', 2), E('sniper', 'SR', 1)] },
        { units: [E('ace', 'SR', 1, { elite: true }), E('speed', 'R', 2)] },
        { units: [E('heavy', 'SSR', 1, { elite: true, boss: true, bossName: '고르곤改', u: 15 })] }
      ]
    },
    {
      id: 10, name: '최종 결전 · 스타이크 제로', sub: 'OPERATION 10 · FINAL', type: 'boss',
      desc: '전설의 UR기 「AC-06 스타이크 제로」와 최종 결전. 콜로니의 운명이 걸렸다.',
      reward: 2000, level: 10, hpMul: 1.0, atkMul: 0.56,
      waves: [
        { units: [E('ace', 'UR', 1, { elite: true, boss: true, bossName: '스타이크 제로', u: 35, final: true })] },
        { units: [E('assault', 'SR', 1), E('speed', 'SR', 1)] }
      ]
    }
  ];

  SL.missionById = function (id) {
    for (var i = 0; i < SL.missions.length; i++) if (SL.missions[i].id === id) return SL.missions[i];
    return SL.missions[0];
  };
})();
