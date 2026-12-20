/* ONE MORE DUNGEON — gacha logic (exact rates + pity/ceiling) and cinematic animation */
(function () {
  'use strict';
  window.OMD = window.OMD || {};
  var D = OMD.DATA;

  var COST = {
    1:  { gems: 100, tickets: 1 },
    10: { gems: 900, tickets: 10 }
  };

  /* 가중치 기반 등급 추첨: minTier 이상에서 조건부 확률로 추첨 */
  function rollTierWeighted(minTier, rng) {
    rng = rng || Math.random;
    minTier = minTier || 0;
    var total = 0, i;
    for (i = minTier; i < D.RARITIES.length; i++) total += D.RARITIES[i].weight;
    var r = Math.floor(rng() * total);
    if (r >= total) r = total - 1;
    var acc = 0;
    for (i = minTier; i < D.RARITIES.length; i++) {
      acc += D.RARITIES[i].weight;
      if (r < acc) return i;
    }
    return D.RARITIES.length - 1;
  }

  function pickItem(tier, rng) {
    rng = rng || Math.random;
    var pool = D.ITEMS.filter(function (it) { return it.rarity === tier; });
    var idx = Math.floor(rng() * pool.length);
    if (idx >= pool.length) idx = pool.length - 1;
    return pool[idx];
  }

  /* 천장 적용 추첨: pity 카운터를 증가시키고 임계치 도달 시 최소 등급 보장 */
  function rollWithPity(pity, rng) {
    rng = rng || Math.random;
    D.PITY.forEach(function (p) { pity[p.key] = (pity[p.key] || 0) + 1; });
    var minTier = 0, forced = null;
    D.PITY.forEach(function (p) {
      if (pity[p.key] >= p.threshold && p.tier > minTier) { minTier = p.tier; forced = p.key; }
    });
    var tier = rollTierWeighted(minTier, rng);
    D.PITY.forEach(function (p) { if (tier >= p.tier) pity[p.key] = 0; });
    return { tier: tier, forced: forced };
  }

  function pityStatus(pity) {
    return D.PITY.map(function (p) {
      var cur = pity[p.key] || 0;
      return { key: p.key, label: p.label, tier: p.tier, threshold: p.threshold, current: cur, remain: Math.max(0, p.threshold - cur) };
    });
  }

  function rateTable() {
    return D.RARITIES.map(function (r) {
      return { key: r.key, name: r.name, color: r.color, weight: r.weight, percent: (r.weight / D.TOTAL_WEIGHT * 100).toFixed(2) };
    });
  }

  function canPull(state, count, useTickets) {
    var c = COST[count];
    if (!c) return { ok: false, reason: '잘못된 뽑기 횟수입니다.' };
    if (useTickets) {
      if (state.tickets < c.tickets) return { ok: false, reason: '가챠 티켓이 부족합니다.' };
      return { ok: true, cost: { type: 'tickets', amount: c.tickets }, label: '가챠 티켓 ' + c.tickets + '장' };
    }
    if (state.gems < c.gems) return { ok: false, reason: '보석이 부족합니다.' };
    return { ok: true, cost: { type: 'gems', amount: c.gems }, label: '보석 ' + c.gems + '개' };
  }

  function pull(state, count, useTickets, rng) {
    rng = rng || Math.random;
    var chk = canPull(state, count, useTickets);
    if (!chk.ok) return { ok: false, reason: chk.reason };
    if (chk.cost.type === 'tickets') state.tickets -= chk.cost.amount;
    else state.gems -= chk.cost.amount;

    var results = [];
    for (var i = 0; i < count; i++) {
      var roll = rollWithPity(state.gacha.pity, rng);
      var item = pickItem(roll.tier, rng);
      var granted = OMD.core.grantItem(state, item.id);
      results.push({ item: item, tier: roll.tier, rarityKey: D.RARITIES[roll.tier].key, isNew: granted.isNew, converted: granted.converted, forced: roll.forced });
      state.gacha.history.unshift({ id: item.id, rarity: roll.tier, isNew: granted.isNew, forced: roll.forced, at: Date.now() });
    }
    state.gacha.history = state.gacha.history.slice(0, 60);
    state.gacha.totalPulls += count;
    state.stats.totalPulls = (state.stats.totalPulls || 0) + count;
    OMD.core.dailyAdd(state, 'pull', count);
    return { ok: true, results: results, cost: chk };
  }

  /* 테스트/검증용 시뮬레이션 (상태를 건드리지 않음) */
  function simulateRaw(n, rng) {
    var counts = new Array(D.RARITIES.length).fill(0);
    for (var i = 0; i < n; i++) counts[rollTierWeighted(0, rng)]++;
    return counts;
  }
  function simulateWithPity(n, rng) {
    var pity = { rare: 0, epic: 0, legend: 0, mythic: 0 };
    var counts = new Array(D.RARITIES.length).fill(0);
    var forcedCount = 0;
    for (var i = 0; i < n; i++) {
      var r = rollWithPity(pity, rng);
      counts[r.tier]++;
      if (r.forced) forcedCount++;
    }
    return { counts: counts, forcedCount: forcedCount };
  }

  /* =========================================================
     가챠 연출 (DOM + Canvas)
  ========================================================= */
  function makeIconCanvas(item, size) {
    var cv = document.createElement('canvas');
    cv.style.width = size + 'px'; cv.style.height = size + 'px';
    OMD.render.drawItemIcon(cv, item, { size: size, t: 1.2 });
    return cv;
  }

  function drawCinematic(ctx, w, h, t, dur, tier, item, parts, iconCv) {
    var R = D.RARITIES[tier];
    var p = Math.min(1, t / dur);
    var cx = w / 2, cy = h * 0.44;
    var hueBase = tier === 6 ? (t * 120) % 360 : 0;

    // 배경
    var bg = ctx.createRadialGradient(cx, cy, 10, cx, cy, Math.max(w, h) * 0.75);
    var bgAlpha = Math.min(1, p * 4);
    bg.addColorStop(0, 'rgba(20,14,40,' + bgAlpha + ')');
    bg.addColorStop(1, 'rgba(2,2,8,' + bgAlpha + ')');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);

    // 초월: 시작 화이트아웃
    if (tier === 6) {
      var wo = Math.max(0, 1 - t / 0.35);
      if (wo > 0) { ctx.fillStyle = 'rgba(255,255,255,' + wo + ')'; ctx.fillRect(0, 0, w, h); }
    }
    // 신화/전설 배경 오로라
    if (tier >= 4) {
      for (var ai = 0; ai < 3; ai++) {
        var ay = h * (0.2 + ai * 0.28) + Math.sin(t * 1.3 + ai * 2) * 30;
        var ag = ctx.createRadialGradient(cx + Math.sin(t + ai) * w * 0.2, ay, 4, cx, ay, w * 0.65);
        ag.addColorStop(0, OMD.render.hexA(ai === 1 ? (tier === 6 ? '#ffffff' : R.color) : R.color, 0.22));
        ag.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = ag; ctx.fillRect(0, 0, w, h);
      }
    }

    // 방사형 빛줄기
    var rayStart = 0.08, rayP = Math.max(0, (p - rayStart) / 0.4);
    if (tier >= 2 && rayP > 0) {
      var rayCount = [0, 0, 12, 16, 22, 28, 36][tier];
      var rayLen = Math.max(w, h) * 0.85 * Math.min(1, rayP);
      var rot = t * (tier === 6 ? 0.9 : 0.35) * (tier % 2 === 0 ? 1 : -1);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rot);
      ctx.globalCompositeOperation = 'lighter';
      for (var ri = 0; ri < rayCount; ri++) {
        var a = ri / rayCount * Math.PI * 2;
        var wid = (Math.PI / rayCount) * (tier >= 5 ? 0.55 : 0.42);
        var col = tier === 6 ? 'hsla(' + ((hueBase + ri * 20) % 360) + ',100%,72%,0.55)' : OMD.render.hexA(R.color, 0.45);
        var rg = ctx.createLinearGradient(0, 0, Math.cos(a) * rayLen, Math.sin(a) * rayLen);
        rg.addColorStop(0, col); rg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = rg;
        ctx.beginPath(); ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a - wid) * rayLen, Math.sin(a - wid) * rayLen);
        ctx.lineTo(Math.cos(a + wid) * rayLen, Math.sin(a + wid) * rayLen);
        ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }

    // 회전 마법진 (신화/초월)
    if (tier >= 5) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, 0.45);
      for (var mi = 0; mi < 3; mi++) {
        ctx.save();
        ctx.rotate(t * (0.5 + mi * 0.35) * (mi % 2 === 0 ? 1 : -1));
        ctx.strokeStyle = tier === 6 ? 'hsl(' + ((hueBase + mi * 90) % 360) + ',100%,80%)' : R.color;
        ctx.globalAlpha = 0.75 * Math.min(1, p * 3);
        ctx.lineWidth = 4 - mi;
        ctx.beginPath(); ctx.arc(0, 0, 70 + mi * 34, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath();
        for (var si = 0; si < 6; si++) {
          var sa = si * Math.PI / 3;
          ctx.lineTo(Math.cos(sa) * (70 + mi * 34), Math.sin(sa) * (70 + mi * 34));
          ctx.lineTo(Math.cos(sa + 1.05) * (70 + mi * 34), Math.sin(sa + 1.05) * (70 + mi * 34));
        }
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }

    // 충격파 링
    var ringTimes = tier >= 4 ? [0.3, 0.55, 0.8] : [0.35, 0.7];
    for (var wi = 0; wi < ringTimes.length; wi++) {
      var rt = ringTimes[wi] * dur;
      if (t > rt) {
        var rp = Math.min(1, (t - rt) / 0.6);
        ctx.save();
        ctx.globalAlpha = (1 - rp) * 0.9;
        ctx.strokeStyle = tier === 6 ? 'hsl(' + ((hueBase + wi * 80) % 360) + ',100%,80%)' : R.color;
        ctx.lineWidth = 5 * (1 - rp) + 1;
        ctx.beginPath(); ctx.arc(cx, cy, 30 + rp * Math.max(w, h) * 0.65, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }
    }

    // 별가루 입자
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var pi = 0; pi < parts.length; pi++) {
      var pt = parts[pi];
      var age = t - pt.delay;
      if (age < 0) continue;
      var dist = pt.speed * age * (1 - Math.min(0.5, age * 0.18));
      var x = cx + Math.cos(pt.a) * dist * 1.2;
      var y = cy + Math.sin(pt.a) * dist * 1.2;
      var alpha = Math.max(0, 1 - age / pt.life);
      if (alpha <= 0) continue;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = pt.color;
      ctx.beginPath(); ctx.arc(x, y, pt.size * (0.4 + alpha * 0.6), 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    // 신화/초월 번개
    if (tier >= 5 && p > 0.25 && p < 0.92) {
      var flick = Math.floor(t * 18) % 3;
      if (flick === 0) {
        ctx.save();
        ctx.strokeStyle = tier === 6 ? '#ffffff' : '#ffd9e0';
        ctx.shadowColor = R.color; ctx.shadowBlur = 18;
        ctx.lineWidth = 3;
        for (var li = 0; li < 2; li++) {
          var lx = cx + (Math.random() - 0.5) * w * 0.6;
          ctx.beginPath(); ctx.moveTo(lx, 0);
          var ly = 0;
          while (ly < cy - 30) { ly += 20 + Math.random() * 24; ctx.lineTo(lx + (Math.random() - 0.5) * 46, ly); }
          ctx.lineTo(cx, cy - 10); ctx.stroke();
        }
        ctx.restore();
      }
    }

    // 카드 등장
    var cardP = Math.max(0, Math.min(1, (p - 0.28) / 0.22));
    if (cardP > 0) {
      // 이징 백
      var e = cardP < 1 ? 1 + 0.18 * Math.sin(cardP * Math.PI) - (1 - cardP) * 0.6 : 1;
      var cardSize = Math.min(w * 0.46, 190);
      var sc = Math.max(0.01, e);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(sc, sc);
      // 카드 후광
      var hg = ctx.createRadialGradient(0, 0, 10, 0, 0, cardSize * 1.4);
      hg.addColorStop(0, OMD.render.hexA(R.color, 0.55)); hg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(0, 0, cardSize * 1.4, 0, Math.PI * 2); ctx.fill();
      // 카드 배경
      var cg = ctx.createLinearGradient(0, -cardSize / 2, 0, cardSize / 2);
      cg.addColorStop(0, R.dark); cg.addColorStop(1, '#080a14');
      ctx.fillStyle = cg;
      OMD.render.roundRect(ctx, -cardSize / 2, -cardSize / 2, cardSize, cardSize, cardSize * 0.12); ctx.fill();
      ctx.strokeStyle = R.color; ctx.lineWidth = 3 + (tier >= 4 ? 1.5 : 0);
      ctx.shadowColor = R.color; ctx.shadowBlur = 20;
      OMD.render.roundRect(ctx, -cardSize / 2, -cardSize / 2, cardSize, cardSize, cardSize * 0.12); ctx.stroke();
      ctx.shadowBlur = 0;
      if (iconCv) ctx.drawImage(iconCv, -cardSize * 0.42, -cardSize * 0.42, cardSize * 0.84, cardSize * 0.84);
      ctx.restore();
    }

    // 전체 플래시 (등장 순간)
    var flashT = dur * 0.3;
    var fl = Math.max(0, 1 - Math.abs(t - flashT) / 0.14);
    if (fl > 0) { ctx.fillStyle = 'rgba(255,255,255,' + (0.85 * fl) + ')'; ctx.fillRect(0, 0, w, h); }

    // 등급 텍스트
    if (p > 0.42) {
      var tp = Math.min(1, (p - 0.42) / 0.14);
      ctx.save();
      ctx.globalAlpha = tp;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      var title = R.name;
      if (tier === 5) title = '신화 강림';
      if (tier === 6) title = '초 월';
      var fs = tier === 6 ? 46 : tier >= 4 ? 40 : 28;
      ctx.font = '800 ' + fs + 'px "Cinzel", "Noto Serif KR", "Apple SD Gothic Neo", Georgia, serif';
      ctx.fillStyle = tier === 6 ? 'hsl(' + hueBase + ',100%,82%)' : R.color;
      ctx.shadowColor = R.color; ctx.shadowBlur = 22;
      ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.lineWidth = 6; ctx.lineJoin = 'round';
      var ty = h * 0.72;
      ctx.strokeText(title, cx, ty);
      ctx.fillText(title, cx, ty);
      if (tp > 0.5) {
        ctx.globalAlpha = (tp - 0.5) * 2;
        ctx.font = '700 17px "Noto Sans KR", "Apple SD Gothic Neo", sans-serif';
        ctx.fillStyle = '#f2f5ff'; ctx.shadowBlur = 8;
        ctx.strokeStyle = 'rgba(0,0,0,0.8)'; ctx.lineWidth = 4;
        ctx.strokeText(item.name, cx, ty + fs * 0.92);
        ctx.fillText(item.name, cx, ty + fs * 0.92);
      }
      ctx.restore();
    }
  }

  function playGachaAnimation(results) {
    return new Promise(function (resolve) {
      var overlay = document.getElementById('gachaOverlay');
      overlay.innerHTML = '';
      overlay.classList.remove('hidden');
      var maxTier = 0, hero = results[0];
      results.forEach(function (r) { if (r.tier > maxTier) { maxTier = r.tier; hero = r; } });
      var R = D.RARITIES[maxTier];
      var DUR = [0.85, 0.95, 1.35, 1.85, 2.5, 3.1, 4.0][maxTier];

      var cv = document.createElement('canvas');
      cv.id = 'gachaFxCanvas';
      cv.className = 'gacha-fx-canvas';
      overlay.appendChild(cv);
      var skipBtn = document.createElement('button');
      skipBtn.id = 'gachaSkip'; skipBtn.className = 'gacha-skip'; skipBtn.textContent = '스킵 ▶';
      overlay.appendChild(skipBtn);
      var resultPanel = document.createElement('div');
      resultPanel.className = 'gacha-result hidden';
      overlay.appendChild(resultPanel);

      var rect = overlay.getBoundingClientRect();
      var w = Math.max(300, rect.width || 390), h = Math.max(400, rect.height || 844);
      var dpr = Math.min(window.devicePixelRatio || 1, 3);
      cv.width = w * dpr; cv.height = h * dpr;
      cv.style.width = w + 'px'; cv.style.height = h + 'px';
      var ctx = cv.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      var iconCv = makeIconCanvas(hero.item, 200);
      var parts = [];
      var partCount = [8, 14, 26, 44, 70, 100, 160][maxTier];
      for (var i = 0; i < partCount; i++) {
        parts.push({
          a: Math.random() * Math.PI * 2,
          speed: 60 + Math.random() * (140 + maxTier * 60),
          size: 1.5 + Math.random() * (2 + maxTier * 0.6),
          life: DUR * (0.6 + Math.random() * 0.8),
          delay: Math.random() * DUR * 0.5,
          color: maxTier === 6 ? 'hsl(' + Math.floor(Math.random() * 360) + ',100%,80%)' : (Math.random() < 0.4 ? '#ffffff' : R.color)
        });
      }

      var start = performance.now();
      var revealed = false;
      var closed = false;
      var rafId = 0;
      var resultShown = false;
      var soundPlayed = false;
      function playRaritySound() { if (soundPlayed || closed) return; soundPlayed = true; OMD.audio.gacha(R.key); }

      function showResults() {
        if (resultShown) return;
        resultShown = true;
        cv.classList.add('fadeout');
        skipBtn.classList.add('hidden');
        // 결과 카드 DOM
        var html = '<div class="gr-head"><div class="gr-title">소환 결과</div><div class="gr-sub">' + results.length + '회 소환</div></div>';
        html += '<div class="gr-grid ' + (results.length > 1 ? 'gr-grid-10' : 'gr-grid-1') + '">';
        results.forEach(function (r, idx) {
          var rr = D.RARITIES[r.tier];
          html += '<div class="gr-card r-' + rr.key + (r.isNew ? ' is-new' : '') + '" style="--rc:' + rr.color + ';--rd:' + rr.dark + ';animation-delay:' + (idx * 35) + 'ms">';
          html += '<div class="gr-badge">' + (r.isNew ? 'NEW' : '중복') + '</div>';
          if (r.forced) html += '<div class="gr-forced">천장</div>';
          html += '<canvas data-ic="item:' + r.item.id + '" data-s="' + (results.length > 1 ? 52 : 92) + '"></canvas>';
          html += '<div class="gr-name">' + r.item.name + '</div>';
          html += '<div class="gr-rar">' + rr.name + ' · ' + D.TYPE_NAMES[r.item.type] + '</div>';
          if (!r.isNew && r.converted) html += '<div class="gr-dup">→ 강화석 +' + r.converted.mats + '</div>';
          html += '</div>';
        });
        html += '</div>';
        var newCount = results.filter(function (r) { return r.isNew; }).length;
        var matsGot = results.reduce(function (s, r) { return s + (r.converted ? r.converted.mats : 0); }, 0);
        html += '<div class="gr-summary">신규 도감 등록 <b>' + newCount + '</b>종' + (matsGot ? ' · 중복 변환 강화석 <b>+' + matsGot + '</b>' : '') + '</div>';
        html += '<button class="btn btn-primary gr-confirm" id="gachaConfirm">확인</button>';
        resultPanel.innerHTML = html;
        resultPanel.classList.remove('hidden');
        OMD.render.paintIcons(resultPanel);
        resultPanel.querySelector('#gachaConfirm').addEventListener('click', function () {
          OMD.audio.sfx('click');
          close(true);
        });
      }

      function close(save) {
        if (closed) return;
        closed = true;
        cancelAnimationFrame(rafId);
        overlay.classList.add('hidden');
        overlay.innerHTML = '';
        resolve(true);
      }

      function frame(now) {
        if (closed) return;
        var t = (now - start) / 1000;
        if (!revealed && t >= 0.05) {
          revealed = true;
          OMD.audio.sfx('charge');
          setTimeout(function () { if (!closed && !resultShown) playRaritySound(); }, Math.max(0, DUR * 0.28 * 1000));
        }
        if (t >= DUR) { showResults(); return; }
        drawCinematic(ctx, w, h, t, DUR, maxTier, hero.item, parts, iconCv);
        rafId = requestAnimationFrame(frame);
      }
      rafId = requestAnimationFrame(frame);

      skipBtn.addEventListener('click', function () {
        OMD.audio.sfx('click');
        if (!resultShown) {
          cancelAnimationFrame(rafId);
          playRaritySound();
          showResults();
        }
      });
    });
  }

  OMD.gacha = {
    COST: COST,
    rollTierWeighted: rollTierWeighted,
    pickItem: pickItem,
    rollWithPity: rollWithPity,
    pityStatus: pityStatus,
    rateTable: rateTable,
    canPull: canPull,
    pull: pull,
    simulateRaw: simulateRaw,
    simulateWithPity: simulateWithPity,
    playGachaAnimation: playGachaAnimation
  };
})();
