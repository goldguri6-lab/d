/* ONE MORE DUNGEON — 2D canvas art: dungeon scenes, hero, monsters, item icons */
(function () {
  'use strict';
  window.OMD = window.OMD || {};

  var TAU = Math.PI * 2;
  function frac(x) { return x - Math.floor(x); }
  function rnd(i) { return frac(Math.sin(i * 127.1 + 311.7) * 43758.5453); }
  function rr(ctx, x, y, w, h, r) {
    r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function ell(ctx, x, y, rx, ry, rot) {
    ctx.beginPath();
    ctx.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), rot || 0, 0, TAU);
  }
  function glow(ctx, x, y, r, color, alpha) {
    var g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save();
    ctx.globalAlpha = alpha === undefined ? 1 : alpha;
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    ctx.restore();
  }
  function hexA(hex, a) {
    // '#rrggbb' → rgba
    if (!hex || hex[0] !== '#') return hex;
    var n = parseInt(hex.slice(1, 7), 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }
  function shade(hex, k) {
    // k>0 밝게, k<0 어둡게
    if (!hex || hex[0] !== '#') return hex;
    var n = parseInt(hex.slice(1, 7), 16);
    var r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    if (k >= 0) { r += (255 - r) * k; g += (255 - g) * k; b += (255 - b) * k; }
    else { r *= 1 + k; g *= 1 + k; b *= 1 + k; }
    return 'rgb(' + Math.round(r) + ',' + Math.round(g) + ',' + Math.round(b) + ')';
  }
  function grad(ctx, x0, y0, x1, y1, c0, c1) {
    var g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, c0); g.addColorStop(1, c1);
    return g;
  }
  function eye(ctx, x, y, r, color, dark) {
    ctx.save();
    ctx.shadowColor = color; ctx.shadowBlur = 8;
    ctx.fillStyle = color;
    ell(ctx, x, y, r, r); ctx.fill();
    ctx.restore();
    if (dark) { ctx.fillStyle = 'rgba(0,0,0,0.55)'; ell(ctx, x, y, r * 0.4, r * 0.9); ctx.fill(); }
  }

  /* =========================================================
     배경 (던전 테마별)
  ========================================================= */
  var THEMES = {
    cave:   { top: '#122030', mid: '#0a141e', bot: '#04080d', fog: '#2a6a7a', accent: '#7fd45a', light: '#ffb347', floor: '#14232a', star: '#9ff5c8' },
    grave:  { top: '#1a142e', mid: '#0e0a1c', bot: '#04030a', fog: '#5a4a9a', accent: '#a88bff', light: '#8fd4ff', floor: '#171226', star: '#c8b4ff' },
    swamp:  { top: '#0e2018', mid: '#081410', bot: '#020705', fog: '#2a7a4a', accent: '#6fe39a', light: '#b4ff6e', floor: '#0f1f18', star: '#c8ffb4' },
    magma:  { top: '#2a120c', mid: '#180a08', bot: '#070302', fog: '#8a3a1a', accent: '#ff8a4a', light: '#ffd447', floor: '#24100c', star: '#ffcf6a' },
    frost:  { top: '#102034', mid: '#081422', bot: '#03070d', fog: '#3a7aaa', accent: '#9ad8ff', light: '#d8f6ff', floor: '#13263a', star: '#ffffff' },
    abyss:  { top: '#1a0a20', mid: '#0e0614', bot: '#040107', fog: '#6a1a5a', accent: '#ff4f6d', light: '#c04bff', floor: '#190c22', star: '#ff8ab4' },
    weekly: { top: '#201808', mid: '#120e05', bot: '#060402', fog: '#8a6a1a', accent: '#ffd35a', light: '#ffb347', floor: '#20180a', star: '#ffe9a0' },
    event:  { top: '#0e2030', mid: '#081622', bot: '#03080e', fog: '#2a8a9a', accent: '#7ffff4', light: '#ffe066', floor: '#10263a', star: '#ffffff' },
    altar:  { top: '#160e30', mid: '#0c0820', bot: '#040210', fog: '#6a4aca', accent: '#c8a8ff', light: '#ffd35a', floor: '#161030', star: '#ffffff' }
  };

  function sceneParticles(ctx, w, h, th, t, n) {
    // 별/먼지/불씨 범용 입자
    for (var i = 0; i < n; i++) {
      var sx = rnd(i * 3.1) * w;
      var sp = 8 + rnd(i * 7.7) * 22;
      var sy = h - frac(rnd(i * 5.3) + t * sp / h) * h;
      var drift = Math.sin(t * (0.6 + rnd(i * 2.2)) + i) * 14;
      var size = 1 + rnd(i * 9.1) * 2.4;
      var tw = 0.4 + 0.6 * Math.abs(Math.sin(t * (1.5 + rnd(i)) + i * 2.1));
      ctx.save();
      ctx.globalAlpha = tw * (0.5 + rnd(i * 4.4) * 0.5);
      ctx.fillStyle = i % 3 === 0 ? th.light : th.star;
      ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 6;
      ctx.beginPath(); ctx.arc((sx + drift + w) % w, sy, size, 0, TAU); ctx.fill();
      ctx.restore();
    }
  }

  function drawBackground(ctx, w, h, theme, t, opt) {
    opt = opt || {};
    var th = THEMES[theme] || THEMES.cave;
    // 하늘/동굴 그라디언트
    ctx.fillStyle = grad(ctx, 0, 0, 0, h, th.top, th.mid);
    ctx.fillRect(0, 0, w, h);
    // 중앙 발광
    glow(ctx, w * 0.5, h * 0.46, w * 0.62, th.fog, 0.34);
    glow(ctx, w * 0.5, h * 0.72, w * 0.5, th.accent, 0.14);

    // 먼 아치 / 기둥 실루엣
    var baseY = h * 0.76;
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = th.bot;
    // 좌우 기둥
    for (var side = 0; side < 2; side++) {
      var px = side === 0 ? w * 0.04 : w * 0.88;
      ctx.fillRect(px, h * 0.08, w * 0.08, baseY - h * 0.08);
      ctx.fillRect(px - w * 0.015, h * 0.08, w * 0.11, h * 0.035);
      ctx.fillRect(px - w * 0.015, baseY - h * 0.05, w * 0.11, h * 0.05);
    }
    // 아치 문
    ctx.strokeStyle = th.bot; ctx.lineWidth = w * 0.055;
    ctx.beginPath();
    ctx.moveTo(w * 0.16, baseY);
    ctx.lineTo(w * 0.16, h * 0.34);
    ctx.quadraticCurveTo(w * 0.5, h * 0.06, w * 0.84, h * 0.34);
    ctx.lineTo(w * 0.84, baseY);
    ctx.stroke();
    ctx.restore();

    // 아치 안쪽 빛
    ctx.save();
    var ag = ctx.createRadialGradient(w * 0.5, h * 0.44, 4, w * 0.5, h * 0.44, w * 0.42);
    ag.addColorStop(0, hexA(th.accent, 0.28));
    ag.addColorStop(0.55, hexA(th.fog, 0.16));
    ag.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = ag;
    ctx.beginPath();
    ctx.moveTo(w * 0.18, baseY);
    ctx.lineTo(w * 0.18, h * 0.35);
    ctx.quadraticCurveTo(w * 0.5, h * 0.08, w * 0.82, h * 0.35);
    ctx.lineTo(w * 0.82, baseY);
    ctx.closePath(); ctx.fill();
    ctx.restore();

    // 고딕 창문 (테마별)
    ctx.save();
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = hexA(th.light, 0.22);
    var winX = [w * 0.29, w * 0.66];
    for (var wi = 0; wi < 2; wi++) {
      var wx = winX[wi], wy = h * 0.26, ww = w * 0.075, wh = h * 0.15;
      ctx.beginPath();
      ctx.moveTo(wx - ww / 2, wy + wh);
      ctx.lineTo(wx - ww / 2, wy + ww / 2);
      ctx.quadraticCurveTo(wx, wy - ww * 0.4, wx + ww / 2, wy + ww / 2);
      ctx.lineTo(wx + ww / 2, wy + wh);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = th.bot;
      ctx.fillRect(wx - 0.8, wy, 1.6, wh);
    }
    ctx.restore();

    // 횃불 (양쪽) — 흔들리는 불꽃
    var torchX = [w * 0.12, w * 0.88];
    for (var ti = 0; ti < 2; ti++) {
      var tx = torchX[ti], ty = h * 0.46;
      var flick = 0.8 + 0.2 * Math.sin(t * 9 + ti * 2.3) + 0.08 * Math.sin(t * 21 + ti);
      ctx.save();
      ctx.fillStyle = '#2a1a12';
      ctx.fillRect(tx - 2.5, ty, 5, 26);
      ctx.fillStyle = '#4a3020';
      ctx.fillRect(tx - 6, ty - 4, 12, 7);
      glow(ctx, tx, ty - 10, 46 * flick, th.light, 0.5);
      ctx.fillStyle = th.light;
      ctx.beginPath();
      ctx.moveTo(tx - 6 * flick, ty - 4);
      ctx.quadraticCurveTo(tx - 8 * flick, ty - 18 * flick, tx, ty - 26 * flick);
      ctx.quadraticCurveTo(tx + 8 * flick, ty - 18 * flick, tx + 6 * flick, ty - 4);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fff6d0';
      ctx.beginPath();
      ctx.moveTo(tx - 2.5 * flick, ty - 4);
      ctx.quadraticCurveTo(tx, ty - 14 * flick, tx + 2.5 * flick, ty - 4);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }

    // 안개 띠
    ctx.save();
    for (var fi = 0; fi < 3; fi++) {
      var fy = h * (0.56 + fi * 0.085);
      var fx = ((t * (10 + fi * 7) + fi * 150) % (w * 1.6)) - w * 0.3;
      var fg = ctx.createRadialGradient(fx, fy, 2, fx, fy, w * 0.55);
      fg.addColorStop(0, hexA(th.fog, 0.2));
      fg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = fg;
      ctx.beginPath(); ctx.ellipse(fx, fy, w * 0.55, h * 0.07, 0, 0, TAU); ctx.fill();
    }
    ctx.restore();

    // 바닥
    ctx.fillStyle = grad(ctx, 0, baseY, 0, h, th.floor, th.bot);
    ctx.fillRect(0, baseY, w, h - baseY);
    ctx.save();
    ctx.strokeStyle = hexA(th.accent, 0.35); ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(0, baseY); ctx.lineTo(w, baseY); ctx.stroke();
    // 원근 바닥 타일 선
    ctx.globalAlpha = 0.28;
    ctx.strokeStyle = th.fog;
    for (var li = -4; li <= 4; li++) {
      ctx.beginPath();
      ctx.moveTo(w * 0.5 + li * w * 0.06, baseY);
      ctx.lineTo(w * 0.5 + li * w * 0.24, h);
      ctx.stroke();
    }
    for (var ly = 1; ly <= 3; ly++) {
      var yy = baseY + (h - baseY) * (ly / 3.2) * (ly / 3.2) * 2.4;
      if (yy < h) { ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(w, yy); ctx.stroke(); }
    }
    ctx.restore();
    // 마법진 문양
    ctx.save();
    ctx.globalAlpha = 0.16 + 0.06 * Math.sin(t * 1.6);
    ctx.strokeStyle = th.accent; ctx.lineWidth = 2;
    var cx = w * 0.5, cy = baseY + (h - baseY) * 0.55;
    ctx.beginPath(); ctx.ellipse(cx, cy, w * 0.3, (h - baseY) * 0.32, 0, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(cx, cy, w * 0.2, (h - baseY) * 0.21, 0, 0, TAU); ctx.stroke();
    ctx.restore();

    // 테마별 추가 요소
    if (theme === 'magma') {
      for (var mi = 0; mi < 8; mi++) {
        var mx = rnd(mi * 2.7) * w;
        var my = baseY + (h - baseY) * (0.25 + rnd(mi * 5.1) * 0.75);
        glow(ctx, mx, my, 16 + 10 * Math.sin(t * 3 + mi), '#ff7a3d', 0.35);
      }
    } else if (theme === 'frost') {
      for (var si = 0; si < 26; si++) {
        var sx2 = frac(rnd(si * 4.1) + t * 0.02 * (0.5 + rnd(si))) * w;
        var sy2 = frac(rnd(si * 8.3) + t * 0.05 * (0.5 + rnd(si * 2))) * h;
        ctx.save(); ctx.globalAlpha = 0.5 + 0.3 * rnd(si); ctx.fillStyle = '#e8f8ff';
        ctx.beginPath(); ctx.arc(sx2, sy2, 1 + rnd(si * 3) * 1.5, 0, TAU); ctx.fill(); ctx.restore();
      }
    } else if (theme === 'event') {
      // 축제 별똥별
      for (var ei = 0; ei < 5; ei++) {
        var ex = frac(rnd(ei * 6.3) + t * 0.05 * (0.6 + rnd(ei))) * w * 1.2 - w * 0.1;
        var ey = frac(rnd(ei * 2.9) + t * 0.03 * (0.4 + rnd(ei * 3))) * h * 0.6;
        ctx.save(); ctx.globalAlpha = 0.55; ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(ex - 18, ey - 8); ctx.stroke(); ctx.restore();
      }
    }
    sceneParticles(ctx, w, h, th, t, 26);
  }

  /* =========================================================
     플레이어 (후드 기사)
  ========================================================= */
  function drawPlayer(ctx, x, groundY, s, t, st) {
    st = st || {};
    var mode = st.mode || 'idle';
    var p = st.p || 0;
    var bob = Math.sin(t * 3.2) * 2.2;
    var lunge = 0;
    if (mode === 'attack') lunge = Math.sin(Math.min(1, p) * Math.PI) * 24;
    else if (mode === 'skill') lunge = Math.sin(Math.min(1, p) * Math.PI) * 10;
    else if (mode === 'hurt') lunge = -8 * (1 - p);
    var swordAngle = -0.55 + Math.sin(t * 2.1) * 0.06;
    if (mode === 'attack') swordAngle = -1.7 + p * 2.7;
    if (mode === 'skill') swordAngle = -1.9 + p * 0.6;

    ctx.save();
    ctx.translate(x + lunge, groundY);
    ctx.scale(s, s);

    // 그림자
    ctx.save();
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = '#000';
    ctx.beginPath(); ctx.ellipse(0, 2, 34, 9, 0, 0, TAU); ctx.fill();
    ctx.restore();

    // 오라 (발밑 마법진)
    ctx.save();
    ctx.globalAlpha = 0.5 + 0.15 * Math.sin(t * 3);
    ctx.strokeStyle = '#7fe3ff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(0, 2, 30, 7, 0, 0, TAU); ctx.stroke();
    ctx.globalAlpha *= 0.5;
    ctx.beginPath(); ctx.ellipse(0, 2, 20, 4.5, 0, 0, TAU); ctx.stroke();
    ctx.restore();
    glow(ctx, 0, -50, 60, '#4fa8ff', 0.1);

    // 망토 (뒤)
    var wave = Math.sin(t * 3.5) * 4;
    ctx.fillStyle = grad(ctx, -20, -80, 10, 0, '#7a2444', '#2a0c1c');
    ctx.beginPath();
    ctx.moveTo(-8, -78 + bob);
    ctx.quadraticCurveTo(-38 - wave, -50, -34 - wave * 1.5, -4);
    ctx.quadraticCurveTo(-16, 2, 2, -4);
    ctx.lineTo(6, -76 + bob);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,190,120,0.4)'; ctx.lineWidth = 1.5; ctx.stroke();

    // 다리
    ctx.fillStyle = '#22304a';
    rr(ctx, -15, -32, 12, 30, 4); ctx.fill();
    rr(ctx, 3, -32, 12, 30, 4); ctx.fill();
    ctx.fillStyle = '#0f1828';
    rr(ctx, -18, -8, 17, 9, 3); ctx.fill();
    rr(ctx, 2, -8, 17, 9, 3); ctx.fill();

    // 몸통 갑옷
    var ty = -38 + bob;
    ctx.fillStyle = grad(ctx, -18, ty - 40, 18, ty + 6, '#4a6a9c', '#1a2740');
    rr(ctx, -17, ty - 38, 34, 42, 9); ctx.fill();
    ctx.strokeStyle = '#ffcf6b'; ctx.lineWidth = 2;
    rr(ctx, -17, ty - 38, 34, 42, 9); ctx.stroke();
    // 가슴 문양
    ctx.save();
    ctx.fillStyle = '#7fe3ff'; ctx.shadowColor = '#7fe3ff'; ctx.shadowBlur = 10;
    ctx.beginPath(); ctx.moveTo(0, ty - 30); ctx.lineTo(7, ty - 20); ctx.lineTo(0, ty - 8); ctx.lineTo(-7, ty - 20); ctx.closePath(); ctx.fill();
    ctx.restore();
    // 허리띠
    ctx.fillStyle = '#8a5a2a'; ctx.fillRect(-17, ty - 4, 34, 6);
    ctx.fillStyle = '#ffcf6b'; ctx.fillRect(-4, ty - 5, 8, 8);

    // 어깨 견갑
    ctx.fillStyle = '#3a527c';
    ell(ctx, -19, ty - 32, 9, 8); ctx.fill();
    ell(ctx, 19, ty - 32, 9, 8); ctx.fill();
    ctx.strokeStyle = '#ffcf6b'; ctx.lineWidth = 1.5;
    ell(ctx, -19, ty - 32, 9, 8); ctx.stroke();
    ell(ctx, 19, ty - 32, 9, 8); ctx.stroke();

    // 머리 (후드 + 눈빛)
    var hy = -76 + bob;
    ctx.fillStyle = '#16223a';
    ctx.beginPath();
    ctx.moveTo(-16, hy + 6);
    ctx.quadraticCurveTo(-20, hy - 22, 0, hy - 24);
    ctx.quadraticCurveTo(20, hy - 22, 16, hy + 6);
    ctx.quadraticCurveTo(0, hy + 12, -16, hy + 6);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#ffcf6b'; ctx.lineWidth = 2; ctx.stroke();
    // 얼굴 그림자
    ctx.fillStyle = '#070c16';
    ell(ctx, 0, hy - 6, 11, 12); ctx.fill();
    // 눈
    ctx.save();
    ctx.shadowColor = '#7fe3ff'; ctx.shadowBlur = 10; ctx.fillStyle = '#9ff0ff';
    ell(ctx, -4.5, hy - 6, 2.6, 2.2); ctx.fill();
    ell(ctx, 4.5, hy - 6, 2.6, 2.2); ctx.fill();
    ctx.restore();

    // 왼팔 (방패 or 주문)
    if (mode === 'skill') {
      ctx.strokeStyle = '#3a527c'; ctx.lineWidth = 8; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-16, ty - 28); ctx.lineTo(-28, ty - 50); ctx.stroke();
      glow(ctx, -30, ty - 56, 22, '#7fe3ff', 0.8);
      ctx.fillStyle = '#9ff0ff'; ctx.beginPath(); ctx.arc(-30, ty - 56, 6, 0, TAU); ctx.fill();
    } else {
      ctx.strokeStyle = '#3a527c'; ctx.lineWidth = 8; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-16, ty - 28); ctx.lineTo(-24, ty - 12); ctx.stroke();
      // 방패
      ctx.fillStyle = grad(ctx, -38, ty - 26, -20, ty + 2, '#3a5a94', '#16274a');
      ctx.beginPath();
      ctx.moveTo(-34, ty - 30); ctx.lineTo(-18, ty - 26); ctx.lineTo(-18, ty - 4);
      ctx.quadraticCurveTo(-26, ty + 6, -34, ty - 4); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#ffcf6b'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#7fe3ff'; ctx.beginPath(); ctx.arc(-26, ty - 14, 3.5, 0, TAU); ctx.fill();
    }

    // 오른팔 + 검
    ctx.save();
    ctx.translate(16, ty - 28);
    ctx.rotate(swordAngle);
    ctx.strokeStyle = '#3a527c'; ctx.lineWidth = 8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(12, 8); ctx.stroke();
    // 검
    ctx.translate(12, 8);
    ctx.fillStyle = '#6a4a20'; rr(ctx, -3, -4, 6, 12, 2); ctx.fill();
    ctx.fillStyle = '#ffcf6b'; rr(ctx, -9, -8, 18, 5, 2); ctx.fill();
    ctx.save();
    ctx.shadowColor = '#7fe3ff'; ctx.shadowBlur = 14;
    ctx.fillStyle = grad(ctx, 0, -10, 0, -62, '#ffffff', '#7fe3ff');
    ctx.beginPath();
    ctx.moveTo(-4, -8); ctx.lineTo(4, -8); ctx.lineTo(3, -54); ctx.lineTo(0, -64); ctx.lineTo(-3, -54);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.restore();

    // 피격 붉은 섬광
    if (mode === 'hurt') {
      ctx.save(); ctx.globalAlpha = 0.45 * (1 - p); ctx.fillStyle = '#ff3050';
      ell(ctx, 0, -48, 30, 46); ctx.fill(); ctx.restore();
    }
    ctx.restore();
  }

  /* =========================================================
     크리처 아키타입 (100 단위 높이, 발이 원점)
  ========================================================= */
  function drawArch(ctx, arch, t, c, flags) {
    flags = flags || {};
    var a = c[0], b = c[1], g = c[2];
    var bob = Math.sin(t * 3 + (flags.seed || 0)) * 2;
    ctx.save();
    switch (arch) {
      case 'goblin': {
        ctx.fillStyle = b;
        rr(ctx, -13, -22, 9, 22, 3); ctx.fill();
        rr(ctx, 4, -22, 9, 22, 3); ctx.fill();
        ctx.fillStyle = '#5a3a22'; rr(ctx, -16, -20, 32, 8, 3); ctx.fill();
        ctx.fillStyle = grad(ctx, -22, -52, 22, -18, shade(a, 0.2), shade(a, -0.35));
        ell(ctx, 0, -36 + bob * 0.4, 20, 19); ctx.fill();
        ctx.fillStyle = shade(b, -0.1);
        ell(ctx, 0, -28 + bob * 0.4, 15, 7); ctx.fill();
        // 팔
        ctx.strokeStyle = a; ctx.lineWidth = 7; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(15, -44 + bob * 0.4); ctx.lineTo(27, -30); ctx.stroke();
        if (!flags.noWeapon) {
          ctx.strokeStyle = '#6a4a2a'; ctx.lineWidth = 5;
          ctx.beginPath(); ctx.moveTo(26, -28); ctx.lineTo(34, -58); ctx.stroke();
          ctx.fillStyle = '#9aa4b0'; ell(ctx, 35, -60, 8, 6, 0.4); ctx.fill();
        }
        ctx.beginPath(); ctx.moveTo(-15, -44 + bob * 0.4); ctx.lineTo(-24, -30); ctx.stroke();
        // 머리
        var hy = -66 + bob;
        ctx.fillStyle = shade(a, 0.12);
        ctx.beginPath(); ctx.moveTo(-16, hy - 2); ctx.lineTo(-32, hy - 12); ctx.lineTo(-15, hy + 6); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(16, hy - 2); ctx.lineTo(32, hy - 12); ctx.lineTo(15, hy + 6); ctx.closePath(); ctx.fill();
        ell(ctx, 0, hy, 18, 16); ctx.fill();
        eye(ctx, -6.5, hy - 2, 3.4, g, true);
        eye(ctx, 6.5, hy - 2, 3.4, g, true);
        ctx.strokeStyle = shade(b, -0.3); ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(-11, hy - 8); ctx.lineTo(-3, hy - 6); ctx.moveTo(11, hy - 8); ctx.lineTo(3, hy - 6); ctx.stroke();
        ctx.fillStyle = '#1a0f0a'; rr(ctx, -7, hy + 8, 14, 4, 2); ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.fillRect(-5, hy + 8, 2, 3); ctx.fillRect(3, hy + 8, 2, 3);
        break;
      }
      case 'bat': {
        ctx.translate(0, -26 + Math.sin(t * 5) * 4);
        var flap = Math.sin(t * 11) * 0.5;
        ctx.fillStyle = grad(ctx, -46, -30, 46, 0, a, b);
        for (var s = -1; s <= 1; s += 2) {
          ctx.save(); ctx.scale(s, 1);
          ctx.beginPath();
          ctx.moveTo(8, -52);
          ctx.quadraticCurveTo(30, -52 - flap * 26, 50, -42 - flap * 30);
          ctx.quadraticCurveTo(36, -40, 32, -30);
          ctx.quadraticCurveTo(26, -36, 20, -28);
          ctx.quadraticCurveTo(14, -38, 8, -40);
          ctx.closePath(); ctx.fill();
          ctx.restore();
        }
        ctx.fillStyle = shade(a, -0.15); ell(ctx, 0, -42, 11, 15); ctx.fill();
        ctx.fillStyle = a;
        ctx.beginPath(); ctx.moveTo(-10, -54); ctx.lineTo(-13, -70); ctx.lineTo(-3, -56); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(10, -54); ctx.lineTo(13, -70); ctx.lineTo(3, -56); ctx.closePath(); ctx.fill();
        eye(ctx, -4.5, -44, 2.8, g);
        eye(ctx, 4.5, -44, 2.8, g);
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.moveTo(-2, -38); ctx.lineTo(-4, -34); ctx.lineTo(0, -37); ctx.lineTo(4, -34); ctx.lineTo(2, -38); ctx.closePath(); ctx.fill();
        break;
      }
      case 'slime': {
        var sq = Math.sin(t * 4 + (flags.seed || 0)) * 0.06;
        var rx = 36 * (1 + sq), ry = 46 * (1 - sq);
        ctx.fillStyle = grad(ctx, 0, -ry * 2, 0, 0, hexA(shade(a, 0.25), 0.95), shade(b, -0.1));
        ctx.beginPath();
        ctx.moveTo(-rx, 0);
        ctx.bezierCurveTo(-rx * 1.05, -ry * 1.25, -rx * 0.45, -ry * 2, 0, -ry * 2);
        ctx.bezierCurveTo(rx * 0.45, -ry * 2, rx * 1.05, -ry * 1.25, rx, 0);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = hexA(g, 0.5); ctx.lineWidth = 2; ctx.stroke();
        ctx.save(); ctx.globalAlpha = 0.55; ctx.fillStyle = '#ffffff';
        ell(ctx, -rx * 0.4, -ry * 1.35, rx * 0.22, ry * 0.24, -0.5); ctx.fill();
        ctx.restore();
        // 내부 기포
        for (var bi = 0; bi < 4; bi++) {
          var by = -ry * (0.4 + bi * 0.35) + frac(t * 0.25 + bi * 0.3) * -ry * 0.9;
          ctx.save(); ctx.globalAlpha = 0.35; ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(-rx * 0.35 + bi * rx * 0.24, by, 2 + bi, 0, TAU); ctx.fill(); ctx.restore();
        }
        eye(ctx, -11, -ry * 1.05, 4.5, g, true);
        eye(ctx, 11, -ry * 1.05, 4.5, g, true);
        ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.arc(0, -ry * 0.72, 6, 0.3, Math.PI - 0.3); ctx.stroke();
        break;
      }
      case 'skeleton': {
        // 다리·골반
        ctx.strokeStyle = a; ctx.lineWidth = 5; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(-8, -22); ctx.lineTo(-10, -2); ctx.moveTo(8, -22); ctx.lineTo(10, -2); ctx.stroke();
        ctx.fillStyle = a; ell(ctx, 0, -24, 13, 6); ctx.fill();
        // 척추·갈비
        ctx.beginPath(); ctx.moveTo(0, -24); ctx.lineTo(0, -56); ctx.stroke();
        ctx.lineWidth = 4;
        for (var ri = 0; ri < 3; ri++) {
          ctx.beginPath(); ctx.moveTo(-8, -54 + ri * 8); ctx.quadraticCurveTo(0, -50 + ri * 8, 8, -54 + ri * 8); ctx.stroke();
        }
        // 팔 + 검
        ctx.beginPath(); ctx.moveTo(-10, -54); ctx.lineTo(-22, -36); ctx.lineTo(-20, -22); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(10, -54); ctx.lineTo(24, -40); ctx.stroke();
        if (!flags.noWeapon) {
          ctx.strokeStyle = '#8a94a4'; ctx.lineWidth = 4;
          ctx.beginPath(); ctx.moveTo(24, -40); ctx.lineTo(36, -70); ctx.stroke();
          ctx.strokeStyle = '#5a4a3a'; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.moveTo(21, -39); ctx.lineTo(27, -33); ctx.stroke();
        }
        // 해골 머리
        var hy2 = -72 + bob * 0.5;
        ctx.fillStyle = a;
        ell(ctx, 0, hy2, 15, 14); ctx.fill();
        rr(ctx, -8, hy2 + 8, 16, 8, 3); ctx.fill();
        ctx.fillStyle = '#0a0c12';
        ell(ctx, -6, hy2 - 1, 4.5, 5); ctx.fill();
        ell(ctx, 6, hy2 - 1, 4.5, 5); ctx.fill();
        eye(ctx, -6, hy2 - 1, 2, g);
        eye(ctx, 6, hy2 - 1, 2, g);
        ctx.fillStyle = '#0a0c12';
        ctx.beginPath(); ctx.moveTo(0, hy2 + 3); ctx.lineTo(-2, hy2 + 7); ctx.lineTo(2, hy2 + 7); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#0a0c12';
        for (var ti = -2; ti <= 2; ti++) ctx.fillRect(ti * 3 - 0.8, hy2 + 10, 1.6, 5);
        break;
      }
      case 'ghoul': {
        ctx.fillStyle = shade(b, -0.15);
        rr(ctx, -14, -22, 11, 22, 4); ctx.fill();
        rr(ctx, 3, -22, 11, 22, 4); ctx.fill();
        ctx.fillStyle = grad(ctx, -24, -54, 22, -16, shade(a, 0.1), shade(b, -0.1));
        ell(ctx, 0, -36 + bob * 0.5, 23, 21, -0.08); ctx.fill();
        ctx.strokeStyle = a; ctx.lineWidth = 7; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(-18, -42 + bob * 0.5); ctx.lineTo(-34, -22); ctx.lineTo(-30, -4); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(18, -42 + bob * 0.5); ctx.lineTo(32, -24); ctx.lineTo(28, -6); ctx.stroke();
        // 발톱
        ctx.strokeStyle = '#d8ffd0'; ctx.lineWidth = 2;
        for (var cl = -1; cl <= 1; cl++) {
          ctx.beginPath(); ctx.moveTo(-30 + cl * 3, -4); ctx.lineTo(-32 + cl * 4, 4); ctx.moveTo(28 + cl * 3, -6); ctx.lineTo(26 + cl * 4, 2); ctx.stroke();
        }
        var hy3 = -60 + bob;
        ctx.fillStyle = shade(a, 0.15);
        ell(ctx, 4, hy3, 14, 13); ctx.fill();
        eye(ctx, 0, hy3 - 2, 3, g, true);
        eye(ctx, 9, hy3 - 2, 3, g, true);
        ctx.fillStyle = '#1a0a0a'; rr(ctx, -1, hy3 + 6, 12, 5, 2); ctx.fill();
        ctx.fillStyle = '#e8e0c8';
        for (var tth = 0; tth < 4; tth++) ctx.fillRect(0 + tth * 3, hy3 + 6, 1.6, 3.5);
        break;
      }
      case 'wraith': {
        ctx.translate(0, -8 + Math.sin(t * 2.4 + 1) * 4);
        var wv = Math.sin(t * 4) * 4;
        ctx.fillStyle = grad(ctx, 0, -96, 0, -4, hexA(shade(a, 0.2), 0.85), hexA(b, 0.35));
        ctx.beginPath();
        ctx.moveTo(-12, -88);
        ctx.quadraticCurveTo(-30, -70, -24, -40);
        ctx.quadraticCurveTo(-30 + wv, -22, -18 + wv, -6);
        ctx.quadraticCurveTo(-8, -16, -4, -4 + wv);
        ctx.quadraticCurveTo(4, -16, 10, -6 - wv);
        ctx.quadraticCurveTo(20, -20, 24 + wv, -6);
        ctx.quadraticCurveTo(30, -24, 22, -42);
        ctx.quadraticCurveTo(30, -72, 12, -88);
        ctx.closePath(); ctx.fill();
        // 후드 안쪽
        ctx.fillStyle = 'rgba(4,6,14,0.85)';
        ell(ctx, 0, -70, 13, 14); ctx.fill();
        eye(ctx, -5, -71, 3.2, g);
        eye(ctx, 5, -71, 3.2, g);
        // 팔(낫 같은 손)
        ctx.strokeStyle = hexA(a, 0.8); ctx.lineWidth = 5; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(18, -52); ctx.lineTo(32, -40); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-18, -52); ctx.lineTo(-32, -40); ctx.stroke();
        glow(ctx, 0, -50, 46, g, 0.2);
        break;
      }
      case 'mage': {
        ctx.fillStyle = grad(ctx, -28, -80, 26, 0, a, b);
        ctx.beginPath();
        ctx.moveTo(-22, 0); ctx.lineTo(-12, -52); ctx.quadraticCurveTo(0, -62, 12, -52); ctx.lineTo(22, 0);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = shade(b, -0.25);
        ctx.beginPath(); ctx.moveTo(-16, -54); ctx.quadraticCurveTo(0, -96, 16, -54); ctx.quadraticCurveTo(0, -46, -16, -54); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#06080f'; ell(ctx, 0, -66, 10, 11); ctx.fill();
        eye(ctx, -4, -67, 2.6, g);
        eye(ctx, 4, -67, 2.6, g);
        // 지팡이 + 구슬
        ctx.strokeStyle = '#6a5030'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(28, 0); ctx.lineTo(28, -78); ctx.stroke();
        glow(ctx, 28, -84, 22, g, 0.85);
        ctx.fillStyle = shade(g, 0.25); ctx.beginPath(); ctx.arc(28, -84, 6.5, 0, TAU); ctx.fill();
        // 떠다니는 룬
        for (var mi2 = 0; mi2 < 3; mi2++) {
          var ang = t * 1.5 + mi2 * 2.1;
          ctx.save(); ctx.globalAlpha = 0.7; ctx.fillStyle = g;
          ctx.fillRect(-30 + Math.cos(ang) * 10, -62 + mi2 * 14 + Math.sin(ang) * 4, 5, 5);
          ctx.restore();
        }
        break;
      }
      case 'toad': {
        var puff = Math.sin(t * 3) * 1.5;
        ctx.fillStyle = shade(b, -0.1);
        ell(ctx, -26, -10, 16, 9); ctx.fill();
        ell(ctx, 26, -10, 16, 9); ctx.fill();
        ctx.fillStyle = grad(ctx, 0, -50, 0, 0, shade(a, 0.18), shade(b, -0.05));
        ell(ctx, 0, -24 + puff * 0.3, 38, 26 + puff); ctx.fill();
        ctx.fillStyle = hexA(shade(a, 0.55), 0.55);
        ell(ctx, 0, -17 + puff * 0.3, 28, 15); ctx.fill();
        // 등 점박이
        ctx.fillStyle = hexA(b, 0.6);
        for (var ti2 = 0; ti2 < 5; ti2++) {
          ctx.beginPath(); ctx.arc(-22 + ti2 * 11, -34 - (ti2 % 2) * 6, 3.2, 0, TAU); ctx.fill();
        }
        // 눈 두덩
        ctx.fillStyle = shade(a, 0.15);
        ell(ctx, -16, -50, 12, 11); ctx.fill();
        ell(ctx, 16, -50, 12, 11); ctx.fill();
        eye(ctx, -16, -50, 6.5, g, true);
        eye(ctx, 16, -50, 6.5, g, true);
        // 입
        ctx.strokeStyle = shade(b, -0.35); ctx.lineWidth = 3; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(-24, -22); ctx.quadraticCurveTo(0, -12, 24, -22); ctx.stroke();
        break;
      }
      case 'serpent': {
        // 똬리
        ctx.strokeStyle = shade(a, -0.25); ctx.lineWidth = 16; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.ellipse(0, -10, 34, 11, 0, 0.1, Math.PI - 0.1); ctx.stroke();
        ctx.strokeStyle = a; ctx.lineWidth = 13;
        ctx.beginPath(); ctx.ellipse(0, -14, 26, 9, 0, Math.PI + 0.2, TAU - 0.2); ctx.stroke();
        // 몸통 S자
        var sway = Math.sin(t * 3) * 5;
        ctx.strokeStyle = grad(ctx, 0, -24, 0, -86, shade(a, 0.05), shade(a, 0.25));
        ctx.lineWidth = 15;
        ctx.beginPath();
        ctx.moveTo(-6, -20);
        ctx.bezierCurveTo(-26, -44, 20, -52, 4 + sway, -74);
        ctx.stroke();
        // 배(g)
        ctx.strokeStyle = hexA(g, 0.35); ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(-6, -20);
        ctx.bezierCurveTo(-26, -44, 20, -52, 4 + sway, -74);
        ctx.stroke();
        // 머리
        ctx.save();
        ctx.translate(4 + sway, -80 + bob * 0.4);
        ctx.fillStyle = shade(a, 0.12);
        ell(ctx, 0, 0, 19, 11); ctx.fill();
        ctx.fillStyle = shade(b, -0.1);
        ell(ctx, -4, 5, 15, 5); ctx.fill();
        eye(ctx, -5, -3, 3.4, g, true);
        eye(ctx, 7, -3, 3.4, g, true);
        // 혀
        ctx.strokeStyle = '#ff4f6d'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
        var tg = Math.sin(t * 8) * 4;
        ctx.beginPath(); ctx.moveTo(-14, 5); ctx.lineTo(-26, 8 + tg); ctx.moveTo(-26, 8 + tg); ctx.lineTo(-32, 4 + tg); ctx.moveTo(-26, 8 + tg); ctx.lineTo(-32, 12 + tg); ctx.stroke();
        ctx.restore();
        break;
      }
      case 'plant': {
        ctx.strokeStyle = '#3a8a3a'; ctx.lineWidth = 8; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(Math.sin(t * 2) * 4, -30, 0, -54); ctx.stroke();
        ctx.fillStyle = '#2f7a34';
        ell(ctx, -20, -16, 16, 7, -0.4 + Math.sin(t * 2) * 0.1); ctx.fill();
        ell(ctx, 20, -22, 16, 7, 0.4 - Math.sin(t * 2) * 0.1); ctx.fill();
        // 꽃 머리
        var hx = 0, hy4 = -70 + bob * 0.3;
        ctx.fillStyle = grad(ctx, -30, hy4 - 20, 30, hy4 + 20, shade(a, 0.2), b);
        for (var pi = 0; pi < 7; pi++) {
          var pa = pi / 7 * TAU + Math.sin(t * 1.5) * 0.08;
          ctx.save(); ctx.translate(hx, hy4); ctx.rotate(pa);
          ell(ctx, 24, 0, 15, 9); ctx.fill();
          ctx.restore();
        }
        ctx.fillStyle = '#1a0810'; ctx.beginPath(); ctx.arc(hx, hy4, 17, 0, TAU); ctx.fill();
        ctx.fillStyle = '#7a2038'; ell(ctx, hx, hy4, 11, 11); ctx.fill();
        // 이빨
        ctx.fillStyle = '#fff';
        for (var ti3 = 0; ti3 < 8; ti3++) {
          var ta = ti3 / 8 * TAU + t * 0.4;
          ctx.beginPath();
          ctx.moveTo(hx + Math.cos(ta) * 11, hy4 + Math.sin(ta) * 11);
          ctx.lineTo(hx + Math.cos(ta + 0.25) * 4, hy4 + Math.sin(ta + 0.25) * 4);
          ctx.lineTo(hx + Math.cos(ta - 0.25) * 4, hy4 + Math.sin(ta - 0.25) * 4);
          ctx.closePath(); ctx.fill();
        }
        glow(ctx, hx, hy4, 34, g, 0.22);
        break;
      }
      case 'imp': {
        // 꼬리
        ctx.strokeStyle = shade(b, 0.1); ctx.lineWidth = 4; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(12, -22); ctx.quadraticCurveTo(38, -18, 30, -42); ctx.stroke();
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.moveTo(30, -42); ctx.lineTo(36, -52); ctx.lineTo(24, -48); ctx.closePath(); ctx.fill();
        // 다리
        ctx.fillStyle = shade(b, 0.05);
        rr(ctx, -13, -22, 9, 22, 3); ctx.fill(); rr(ctx, 4, -22, 9, 22, 3); ctx.fill();
        // 몸통
        ctx.fillStyle = grad(ctx, -20, -58, 20, -18, shade(a, 0.15), shade(b, -0.05));
        ell(ctx, 0, -40 + bob * 0.4, 19, 21); ctx.fill();
        ctx.fillStyle = hexA(g, 0.45); ell(ctx, 0, -36 + bob * 0.4, 10, 10); ctx.fill();
        // 팔 + 화염
        ctx.strokeStyle = a; ctx.lineWidth = 7;
        ctx.beginPath(); ctx.moveTo(-16, -46 + bob * 0.4); ctx.lineTo(-28, -34); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(16, -46 + bob * 0.4); ctx.lineTo(28, -36); ctx.stroke();
        glow(ctx, -31, -36, 16, '#ffb347', 0.8);
        ctx.fillStyle = '#ffe9a0'; ctx.beginPath(); ctx.arc(-31, -36, 5 + Math.sin(t * 10) * 1.2, 0, TAU); ctx.fill();
        // 머리 + 뿔
        var hy5 = -68 + bob;
        ctx.fillStyle = shade(b, 0.1);
        ctx.beginPath(); ctx.moveTo(-10, hy5 - 8); ctx.quadraticCurveTo(-24, hy5 - 22, -20, hy5 - 32); ctx.quadraticCurveTo(-12, hy5 - 22, -3, hy5 - 12); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(10, hy5 - 8); ctx.quadraticCurveTo(24, hy5 - 22, 20, hy5 - 32); ctx.quadraticCurveTo(12, hy5 - 22, 3, hy5 - 12); ctx.closePath(); ctx.fill();
        ctx.fillStyle = shade(a, 0.15); ell(ctx, 0, hy5, 15, 14); ctx.fill();
        eye(ctx, -6, hy5 - 2, 3.4, g, true);
        eye(ctx, 6, hy5 - 2, 3.4, g, true);
        ctx.strokeStyle = shade(b, -0.2); ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(-11, hy5 - 8); ctx.lineTo(-3, hy5 - 5); ctx.moveTo(11, hy5 - 8); ctx.lineTo(3, hy5 - 5); ctx.stroke();
        ctx.fillStyle = '#1a0606'; rr(ctx, -6, hy5 + 6, 12, 4, 2); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.fillRect(-4, hy5 + 6, 2, 3); ctx.fillRect(2, hy5 + 6, 2, 3);
        break;
      }
      case 'golem': {
        // 다리
        ctx.fillStyle = shade(b, 0.05);
        rr(ctx, -22, -22, 17, 22, 5); ctx.fill();
        rr(ctx, 5, -22, 17, 22, 5); ctx.fill();
        // 몸통
        ctx.fillStyle = grad(ctx, -30, -78, 30, -20, shade(a, 0.05), shade(b, -0.1));
        rr(ctx, -28, -74, 56, 52, 12); ctx.fill();
        ctx.strokeStyle = hexA(g, 0.75); ctx.lineWidth = 2.5;
        // 균열
        ctx.beginPath();
        ctx.moveTo(-12, -66); ctx.lineTo(-4, -52); ctx.lineTo(-10, -40); ctx.lineTo(2, -30);
        ctx.moveTo(16, -60); ctx.lineTo(10, -46); ctx.lineTo(18, -36);
        ctx.stroke();
        glow(ctx, 0, -48, 26, g, 0.25);
        // 머리
        ctx.fillStyle = shade(a, 0.12);
        rr(ctx, -13, -94, 26, 22, 6); ctx.fill();
        ctx.save(); ctx.shadowColor = g; ctx.shadowBlur = 10; ctx.fillStyle = g;
        rr(ctx, -8, -86, 16, 5, 2); ctx.fill();
        ctx.restore();
        // 주먹
        var fp = Math.sin(t * 2.5) * 3;
        ctx.fillStyle = shade(a, -0.08);
        rr(ctx, -48, -62 + fp, 19, 24, 6); ctx.fill();
        rr(ctx, 29, -62 - fp, 19, 24, 6); ctx.fill();
        ctx.strokeStyle = hexA(g, 0.6); ctx.lineWidth = 2;
        rr(ctx, -48, -62 + fp, 19, 24, 6); ctx.stroke();
        rr(ctx, 29, -62 - fp, 19, 24, 6); ctx.stroke();
        // 어깨 바위
        ctx.fillStyle = shade(a, -0.15);
        ell(ctx, -33, -72, 12, 10); ctx.fill();
        ell(ctx, 33, -72, 12, 10); ctx.fill();
        break;
      }
      case 'wolf': {
        // 꼬리
        ctx.strokeStyle = shade(a, -0.1); ctx.lineWidth = 8; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(26, -40); ctx.quadraticCurveTo(46, -44 + Math.sin(t * 4) * 5, 40, -64); ctx.stroke();
        // 다리
        ctx.strokeStyle = shade(b, 0.05); ctx.lineWidth = 7;
        ctx.beginPath(); ctx.moveTo(-16, -26); ctx.lineTo(-18, 0); ctx.moveTo(-6, -26); ctx.lineTo(-6, 0);
        ctx.moveTo(14, -26); ctx.lineTo(14, 0); ctx.moveTo(24, -26); ctx.lineTo(26, 0); ctx.stroke();
        // 몸통
        ctx.fillStyle = grad(ctx, -30, -56, 30, -20, shade(a, 0.1), shade(b, 0.05));
        ell(ctx, 2, -40 + bob * 0.3, 30, 17); ctx.fill();
        // 목과 머리 (왼쪽)
        ctx.fillStyle = shade(a, 0.05);
        ell(ctx, -22, -48, 17, 14); ctx.fill();
        ell(ctx, -34, -52, 13, 10, -0.2); ctx.fill();
        // 주둥이
        ctx.fillStyle = shade(a, 0.2);
        ell(ctx, -43, -46, 11, 6, 0.15); ctx.fill();
        ctx.fillStyle = '#0a0c12'; ell(ctx, -52, -47, 3, 2.5); ctx.fill();
        // 귀
        ctx.fillStyle = shade(a, -0.05);
        ctx.beginPath(); ctx.moveTo(-26, -58); ctx.lineTo(-24, -76); ctx.lineTo(-14, -60); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(-14, -58); ctx.lineTo(-8, -74); ctx.lineTo(-2, -56); ctx.closePath(); ctx.fill();
        eye(ctx, -32, -54, 3.2, g, true);
        // 이빨
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.moveTo(-46, -42); ctx.lineTo(-44, -37); ctx.lineTo(-41, -42); ctx.closePath(); ctx.fill();
        // 털결
        ctx.strokeStyle = hexA(g, 0.35); ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(-8, -56); ctx.lineTo(2, -60); ctx.moveTo(4, -58); ctx.lineTo(14, -58); ctx.stroke();
        break;
      }
      case 'sprite': {
        ctx.translate(0, -36 + Math.sin(t * 2.6) * 5);
        glow(ctx, 0, 0, 44, g, 0.4);
        ctx.fillStyle = hexA(a, 0.25);
        ell(ctx, 0, 0, 20, 22); ctx.fill();
        ctx.strokeStyle = hexA(g, 0.8); ctx.lineWidth = 2;
        ell(ctx, 0, 0, 20, 22); ctx.stroke();
        ctx.fillStyle = grad(ctx, 0, -16, 0, 16, shade(g, 0.5), shade(a, 0.1));
        ell(ctx, 0, 0, 11, 13); ctx.fill();
        eye(ctx, -4, -2, 2.4, '#0a0c12');
        eye(ctx, 4, -2, 2.4, '#0a0c12');
        // 날개
        ctx.fillStyle = hexA(g, 0.45);
        var wf = 0.6 + Math.sin(t * 8) * 0.4;
        ell(ctx, -22, -6, 13 * wf, 7, -0.5); ctx.fill();
        ell(ctx, 22, -6, 13 * wf, 7, 0.5); ctx.fill();
        // 궤도 입자
        for (var si = 0; si < 3; si++) {
          var sa = t * 2.4 + si * 2.1;
          ctx.fillStyle = shade(g, 0.4);
          ctx.beginPath(); ctx.arc(Math.cos(sa) * 26, Math.sin(sa) * 8, 2.5, 0, TAU); ctx.fill();
        }
        break;
      }
      case 'knight': {
        // 망토
        ctx.fillStyle = hexA(b, 0.9);
        ctx.beginPath(); ctx.moveTo(-10, -74); ctx.quadraticCurveTo(30, -50, 24, -4); ctx.lineTo(4, -4); ctx.lineTo(2, -70); ctx.closePath(); ctx.fill();
        // 다리
        ctx.fillStyle = shade(b, 0.1);
        rr(ctx, -14, -30, 11, 30, 4); ctx.fill(); rr(ctx, 3, -30, 11, 30, 4); ctx.fill();
        // 몸통
        ctx.fillStyle = grad(ctx, -20, -70, 20, -24, shade(a, 0.1), shade(b, 0.05));
        rr(ctx, -18, -66 + bob * 0.4, 36, 42, 8); ctx.fill();
        ctx.strokeStyle = hexA(g, 0.7); ctx.lineWidth = 2;
        rr(ctx, -18, -66 + bob * 0.4, 36, 42, 8); ctx.stroke();
        ctx.fillStyle = hexA(g, 0.6);
        ctx.beginPath(); ctx.moveTo(0, -56 + bob * 0.4); ctx.lineTo(7, -46 + bob * 0.4); ctx.lineTo(0, -34 + bob * 0.4); ctx.lineTo(-7, -46 + bob * 0.4); ctx.closePath(); ctx.fill();
        // 어깨
        ctx.fillStyle = shade(a, 0.05);
        ell(ctx, -21, -62 + bob * 0.4, 10, 9); ctx.fill();
        ell(ctx, 21, -62 + bob * 0.4, 10, 9); ctx.fill();
        // 투구
        var hy6 = -82 + bob * 0.5;
        ctx.fillStyle = shade(a, 0.05);
        ctx.beginPath(); ctx.moveTo(-14, hy6 + 10); ctx.lineTo(-14, hy6 - 8); ctx.quadraticCurveTo(0, hy6 - 24, 14, hy6 - 8); ctx.lineTo(14, hy6 + 10); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = hexA(g, 0.7); ctx.lineWidth = 2; ctx.stroke();
        ctx.save(); ctx.shadowColor = g; ctx.shadowBlur = 10; ctx.fillStyle = g;
        rr(ctx, -8, hy6 - 2, 16, 4, 2); ctx.fill();
        ctx.restore();
        // 검 + 방패
        ctx.strokeStyle = shade(a, 0.15); ctx.lineWidth = 5; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(20, -58); ctx.lineTo(32, -44); ctx.stroke();
        ctx.save(); ctx.translate(32, -44); ctx.rotate(0.35);
        ctx.fillStyle = '#e8eef8'; ctx.shadowColor = g; ctx.shadowBlur = 10;
        ctx.beginPath(); ctx.moveTo(-3, 0); ctx.lineTo(3, 0); ctx.lineTo(2, -40); ctx.lineTo(0, -48); ctx.lineTo(-2, -40); ctx.closePath(); ctx.fill();
        ctx.restore();
        ctx.fillStyle = shade(b, 0.1);
        ctx.beginPath(); ctx.moveTo(-36, -56); ctx.lineTo(-18, -52); ctx.lineTo(-18, -30); ctx.quadraticCurveTo(-27, -20, -36, -30); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = hexA(g, 0.8); ctx.lineWidth = 2; ctx.stroke();
        break;
      }
      case 'queen': {
        ctx.translate(0, bob * 0.5);
        // 긴 드레스
        ctx.fillStyle = grad(ctx, 0, -70, 0, 0, shade(a, 0.12), shade(b, -0.1));
        ctx.beginPath();
        ctx.moveTo(-14, -66); ctx.lineTo(14, -66);
        ctx.quadraticCurveTo(22, -30, 34, 0); ctx.lineTo(-34, 0);
        ctx.quadraticCurveTo(-22, -30, -14, -66);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = hexA(g, 0.6); ctx.lineWidth = 2; ctx.stroke();
        // 드레스 장식
        ctx.strokeStyle = hexA(g, 0.45); ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(-16, -22); ctx.quadraticCurveTo(0, -12, 16, -22); ctx.moveTo(-8, -42); ctx.quadraticCurveTo(0, -34, 8, -42); ctx.stroke();
        // 몸통
        ctx.fillStyle = shade(a, 0.2);
        rr(ctx, -13, -72, 26, 22, 8); ctx.fill();
        // 팔
        ctx.strokeStyle = shade(a, 0.1); ctx.lineWidth = 6; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(-12, -68); ctx.lineTo(-26, -52); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(12, -68); ctx.lineTo(26, -56); ctx.stroke();
        glow(ctx, -28, -50, 16, g, 0.8);
        ctx.fillStyle = shade(g, 0.3); ctx.beginPath(); ctx.arc(-28, -50, 5, 0, TAU); ctx.fill();
        // 머리 + 머리카락
        var hy7 = -86;
        ctx.fillStyle = shade(b, -0.05);
        ctx.beginPath(); ctx.moveTo(-13, hy7 - 6); ctx.quadraticCurveTo(-24, hy7 + 10, -18, hy7 + 34); ctx.lineTo(-10, hy7 + 20); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(13, hy7 - 6); ctx.quadraticCurveTo(24, hy7 + 10, 18, hy7 + 34); ctx.lineTo(10, hy7 + 20); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#f2e4dc';
        ell(ctx, 0, hy7, 12, 13); ctx.fill();
        eye(ctx, -4.5, hy7 - 1, 2.6, g, true);
        eye(ctx, 4.5, hy7 - 1, 2.6, g, true);
        ctx.fillStyle = '#b42a4a'; ell(ctx, 0, hy7 + 6, 3, 2); ctx.fill();
        break;
      }
      case 'eye': {
        ctx.translate(0, -54 + Math.sin(t * 2) * 5);
        // 촉수
        ctx.strokeStyle = shade(b, 0.15); ctx.lineWidth = 7; ctx.lineCap = 'round';
        for (var ei2 = -2; ei2 <= 2; ei2++) {
          var bx = ei2 * 12;
          var wv2 = Math.sin(t * 3 + ei2) * 6;
          ctx.beginPath(); ctx.moveTo(bx, 16); ctx.quadraticCurveTo(bx + wv2, 34, bx + wv2 * 0.5, 46); ctx.stroke();
        }
        glow(ctx, 0, 0, 50, g, 0.28);
        // 흰자
        ctx.fillStyle = grad(ctx, 0, -28, 0, 28, '#f4f0e8', '#b4a8b8');
        ell(ctx, 0, 0, 30, 27); ctx.fill();
        ctx.strokeStyle = hexA(b, 0.9); ctx.lineWidth = 3; ell(ctx, 0, 0, 30, 27); ctx.stroke();
        // 핏줄
        ctx.strokeStyle = 'rgba(200,40,80,0.5)'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(-24, -8); ctx.lineTo(-14, -3); ctx.moveTo(24, 6); ctx.lineTo(15, 2); ctx.moveTo(-18, 14); ctx.lineTo(-11, 8); ctx.stroke();
        // 홍채 + 동공
        var look = Math.sin(t * 1.8) * 4;
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(look, 0, 13, 0, TAU); ctx.fill();
        ctx.fillStyle = shade(g, 0.4); ctx.beginPath(); ctx.arc(look, 0, 8, 0, TAU); ctx.fill();
        ctx.fillStyle = '#0a0408';
        ctx.beginPath(); ctx.ellipse(look, 0, 3.2, 11, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.beginPath(); ctx.arc(look - 5, -5, 3, 0, TAU); ctx.fill();
        break;
      }
      case 'doll': {
        ctx.translate(0, bob * 0.5);
        // 다리
        ctx.fillStyle = shade(b, 0.15);
        rr(ctx, -14, -14, 11, 14, 4); ctx.fill(); rr(ctx, 3, -14, 11, 14, 4); ctx.fill();
        // 몸통
        ctx.fillStyle = grad(ctx, -22, -52, 22, -12, shade(a, 0.15), shade(b, -0.05));
        ell(ctx, 0, -30, 23, 22); ctx.fill();
        ctx.fillStyle = hexA(g, 0.7); ell(ctx, 0, -28, 9, 8); ctx.fill();
        // 팔
        ctx.fillStyle = shade(a, 0.05);
        ell(ctx, -26, -32, 7, 12, 0.4); ctx.fill();
        ell(ctx, 26, -32, 7, 12, -0.4); ctx.fill();
        // 머리
        ctx.fillStyle = shade(a, 0.22); ell(ctx, 0, -62, 19, 18); ctx.fill();
        // 리본
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.moveTo(0, -78); ctx.lineTo(-14, -90); ctx.lineTo(-10, -74); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(0, -78); ctx.lineTo(14, -90); ctx.lineTo(10, -74); ctx.closePath(); ctx.fill();
        // 단추 눈
        ctx.fillStyle = '#1a1020'; ctx.beginPath(); ctx.arc(-7, -64, 3.6, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(7, -64, 3.6, 0, TAU); ctx.fill();
        ctx.strokeStyle = g; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(-9, -66); ctx.lineTo(-5, -62); ctx.moveTo(-5, -66); ctx.lineTo(-9, -62); ctx.moveTo(5, -66); ctx.lineTo(9, -62); ctx.moveTo(9, -66); ctx.lineTo(5, -62); ctx.stroke();
        // 꿰맨 입
        ctx.strokeStyle = '#2a1020'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(-8, -54); ctx.lineTo(8, -54); ctx.stroke();
        for (var di = -2; di <= 2; di++) { ctx.beginPath(); ctx.moveTo(di * 3.5, -58); ctx.lineTo(di * 3.5, -50); ctx.stroke(); }
        break;
      }
      case 'dragon': {
        // 날개
        var fl = Math.sin(t * 4) * 0.35;
        ctx.fillStyle = hexA(shade(b, 0.15), 0.92);
        for (var sd = -1; sd <= 1; sd += 2) {
          ctx.save(); ctx.scale(sd, 1);
          ctx.beginPath();
          ctx.moveTo(8, -54);
          ctx.quadraticCurveTo(40, -86 - fl * 30, 68, -66 - fl * 34);
          ctx.quadraticCurveTo(48, -60, 52, -42);
          ctx.quadraticCurveTo(40, -52, 34, -36);
          ctx.quadraticCurveTo(24, -48, 8, -40);
          ctx.closePath(); ctx.fill();
          ctx.strokeStyle = hexA(g, 0.5); ctx.lineWidth = 2; ctx.stroke();
          ctx.restore();
        }
        // 꼬리
        ctx.strokeStyle = shade(a, -0.1); ctx.lineWidth = 12; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(18, -26); ctx.quadraticCurveTo(48, -18, 40, 0); ctx.stroke();
        ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(40, 0); ctx.lineTo(50, -8); ctx.lineTo(32, -8); ctx.closePath(); ctx.fill();
        // 다리
        ctx.fillStyle = shade(b, 0.1);
        rr(ctx, -18, -22, 12, 22, 4); ctx.fill(); rr(ctx, 8, -22, 12, 22, 4); ctx.fill();
        // 몸통
        ctx.fillStyle = grad(ctx, -24, -60, 24, -18, shade(a, 0.15), shade(b, 0.05));
        ell(ctx, 0, -40, 26, 22); ctx.fill();
        ctx.fillStyle = hexA(g, 0.35); ell(ctx, -2, -32, 15, 12); ctx.fill();
        // 목 + 머리 (왼쪽)
        ctx.strokeStyle = shade(a, 0.05); ctx.lineWidth = 14;
        ctx.beginPath(); ctx.moveTo(-12, -52); ctx.quadraticCurveTo(-26, -70, -24, -86); ctx.stroke();
        ctx.fillStyle = shade(a, 0.1);
        ell(ctx, -30, -88, 19, 12, -0.25); ctx.fill();
        ell(ctx, -46, -84, 13, 7, -0.1); ctx.fill();
        // 뿔
        ctx.fillStyle = shade(b, 0.2);
        ctx.beginPath(); ctx.moveTo(-22, -96); ctx.quadraticCurveTo(-18, -112, -8, -110); ctx.quadraticCurveTo(-14, -102, -12, -96); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(-32, -94); ctx.quadraticCurveTo(-32, -108, -24, -108); ctx.quadraticCurveTo(-28, -100, -25, -94); ctx.closePath(); ctx.fill();
        eye(ctx, -36, -90, 3.4, g, true);
        // 입 + 불꽃
        ctx.strokeStyle = shade(b, -0.3); ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(-54, -80); ctx.lineTo(-40, -78); ctx.stroke();
        glow(ctx, -58, -80, 14 + Math.sin(t * 8) * 3, '#ffb347', 0.6);
        break;
      }
      case 'rat': {
        ctx.strokeStyle = shade(a, -0.1); ctx.lineWidth = 4; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(22, -18); ctx.quadraticCurveTo(42, -20 + Math.sin(t * 5) * 4, 38, -4); ctx.stroke();
        ctx.fillStyle = shade(b, 0.05); ell(ctx, 2, -20 + bob * 0.3, 22, 14); ctx.fill();
        ctx.fillStyle = shade(a, 0.05); ell(ctx, -20, -22, 13, 11); ctx.fill();
        // 귀
        ctx.fillStyle = a; ell(ctx, -26, -34, 7, 7); ctx.fill(); ell(ctx, -14, -34, 7, 7); ctx.fill();
        ctx.fillStyle = '#ff9ab4'; ell(ctx, -26, -34, 4, 4); ctx.fill(); ell(ctx, -14, -34, 4, 4); ctx.fill();
        ctx.fillStyle = '#0a0c12'; ell(ctx, -32, -20, 3, 2.5); ctx.fill();
        eye(ctx, -23, -25, 2.2, g, true);
        ctx.strokeStyle = '#d8c8d8'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(-32, -18); ctx.lineTo(-42, -20); ctx.moveTo(-32, -17); ctx.lineTo(-42, -14); ctx.stroke();
        break;
      }
      case 'cat': {
        ctx.translate(0, bob * 0.4);
        // 꼬리
        ctx.strokeStyle = shade(a, -0.05); ctx.lineWidth = 7; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(14, -14); ctx.quadraticCurveTo(40, -16, 30 + Math.sin(t * 3) * 6, -44); ctx.stroke();
        // 몸통
        ctx.fillStyle = grad(ctx, -16, -44, 16, 0, shade(a, 0.1), shade(b, 0.05));
        ell(ctx, 0, -22, 17, 23); ctx.fill();
        ctx.fillStyle = hexA(g, 0.35); ell(ctx, -8, -16, 6, 13); ctx.fill();
        // 머리
        ctx.fillStyle = shade(a, 0.12); ell(ctx, 0, -52, 16, 14); ctx.fill();
        ctx.beginPath(); ctx.moveTo(-14, -60); ctx.lineTo(-12, -78); ctx.lineTo(-2, -64); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(14, -60); ctx.lineTo(12, -78); ctx.lineTo(2, -64); ctx.closePath(); ctx.fill();
        eye(ctx, -6, -52, 3, g, true);
        eye(ctx, 6, -52, 3, g, true);
        ctx.fillStyle = '#ff9ab4';
        ctx.beginPath(); ctx.moveTo(0, -47); ctx.lineTo(-2.5, -45); ctx.lineTo(2.5, -45); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(240,240,240,0.7)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(-14, -48); ctx.lineTo(-26, -50); ctx.moveTo(-14, -45); ctx.lineTo(-26, -43); ctx.moveTo(14, -48); ctx.lineTo(26, -50); ctx.moveTo(14, -45); ctx.lineTo(26, -43); ctx.stroke();
        if (flags.ghost) { ctx.globalAlpha = 0.35; ctx.fillStyle = '#7fe3ff'; ell(ctx, 0, -40, 24, 30); ctx.fill(); }
        break;
      }
      case 'owl': {
        ctx.translate(0, Math.sin(t * 3) * 2);
        // 몸
        ctx.fillStyle = grad(ctx, 0, -88, 0, -10, shade(a, 0.15), shade(b, 0.1));
        ell(ctx, 0, -46, 25, 40); ctx.fill();
        // 귀깃
        ctx.fillStyle = shade(a, 0.05);
        ctx.beginPath(); ctx.moveTo(-20, -76); ctx.lineTo(-24, -96); ctx.lineTo(-8, -82); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(20, -76); ctx.lineTo(24, -96); ctx.lineTo(8, -82); ctx.closePath(); ctx.fill();
        // 날개
        ctx.fillStyle = shade(a, -0.08);
        ell(ctx, -20, -44, 9, 24, 0.2); ctx.fill();
        ell(ctx, 20, -44, 9, 24, -0.2); ctx.fill();
        // 배 무늬
        ctx.fillStyle = hexA(g, 0.35); ell(ctx, 0, -34, 14, 20); ctx.fill();
        // 얼굴 원판
        ctx.fillStyle = hexA(shade(a, 0.5), 0.75);
        ell(ctx, -10, -60, 11, 12); ctx.fill(); ell(ctx, 10, -60, 11, 12); ctx.fill();
        eye(ctx, -10, -60, 5.5, g, true);
        eye(ctx, 10, -60, 5.5, g, true);
        // 부리
        ctx.fillStyle = '#ffb347';
        ctx.beginPath(); ctx.moveTo(0, -56); ctx.lineTo(-4, -48); ctx.lineTo(4, -48); ctx.closePath(); ctx.fill();
        // 발
        ctx.strokeStyle = '#ffb347'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(-9, -8); ctx.lineTo(-9, 0); ctx.moveTo(9, -8); ctx.lineTo(9, 0); ctx.stroke();
        break;
      }
      case 'fox': {
        ctx.translate(0, bob * 0.4);
        // 큰 꼬리
        ctx.fillStyle = grad(ctx, 10, -60, 50, -6, shade(a, 0.2), shade(b, 0.1));
        ctx.beginPath();
        ctx.moveTo(12, -12);
        ctx.quadraticCurveTo(46, -20, 46, -50 + Math.sin(t * 2.5) * 4);
        ctx.quadraticCurveTo(30, -46, 22, -30);
        ctx.quadraticCurveTo(20, -18, 12, -12);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = hexA(g, 0.5);
        ctx.beginPath(); ctx.moveTo(46, -50); ctx.quadraticCurveTo(38, -46, 34, -36); ctx.quadraticCurveTo(42, -36, 46, -42); ctx.closePath(); ctx.fill();
        // 몸통
        ctx.fillStyle = grad(ctx, -16, -50, 16, 0, shade(a, 0.15), shade(b, 0.05));
        ell(ctx, 0, -24, 17, 24); ctx.fill();
        ctx.fillStyle = hexA(g, 0.3); ell(ctx, -6, -18, 8, 14); ctx.fill();
        // 머리
        ctx.fillStyle = shade(a, 0.18); ell(ctx, 0, -54, 15, 13); ctx.fill();
        ctx.beginPath(); ctx.moveTo(-13, -62); ctx.lineTo(-14, -82); ctx.lineTo(-2, -66); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(13, -62); ctx.lineTo(14, -82); ctx.lineTo(2, -66); ctx.closePath(); ctx.fill();
        ctx.fillStyle = hexA(b, 0.3);
        ctx.beginPath(); ctx.moveTo(-13, -70); ctx.lineTo(-14, -82); ctx.lineTo(-7, -72); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(13, -70); ctx.lineTo(14, -82); ctx.lineTo(7, -72); ctx.closePath(); ctx.fill();
        if (flags.horn) {
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.moveTo(-4, -64); ctx.quadraticCurveTo(0, -84, 6, -68); ctx.closePath(); ctx.fill();
        }
        eye(ctx, -5.5, -55, 2.8, g, true);
        eye(ctx, 5.5, -55, 2.8, g, true);
        ctx.fillStyle = '#2a1a20'; ell(ctx, 0, -49, 2.2, 1.6); ctx.fill();
        break;
      }
      case 'phoenix': {
        ctx.translate(0, -20 + Math.sin(t * 3) * 5);
        glow(ctx, 0, 10, 50, '#ffb347', 0.35);
        // 꼬리 깃
        for (var pi2 = -2; pi2 <= 2; pi2++) {
          ctx.strokeStyle = pi2 % 2 === 0 ? g : a; ctx.lineWidth = 5; ctx.lineCap = 'round';
          var tx2 = pi2 * 10 + Math.sin(t * 4 + pi2) * 4;
          ctx.beginPath(); ctx.moveTo(0, -10); ctx.quadraticCurveTo(tx2 * 1.5, 14, tx2, 38); ctx.stroke();
        }
        // 날개
        var pf = Math.sin(t * 5) * 0.4;
        ctx.fillStyle = grad(ctx, -50, -40, 50, -10, g, a);
        for (var s2 = -1; s2 <= 1; s2 += 2) {
          ctx.save(); ctx.scale(s2, 1);
          ctx.beginPath();
          ctx.moveTo(4, -42);
          ctx.quadraticCurveTo(34, -64 - pf * 24, 54, -36 - pf * 30);
          ctx.quadraticCurveTo(38, -36, 34, -22);
          ctx.quadraticCurveTo(24, -30, 18, -20);
          ctx.quadraticCurveTo(12, -28, 4, -30);
          ctx.closePath(); ctx.fill();
          ctx.restore();
        }
        // 몸
        ctx.fillStyle = grad(ctx, 0, -60, 0, -4, shade(g, 0.3), a);
        ell(ctx, 0, -30, 13, 20); ctx.fill();
        // 머리
        ctx.fillStyle = shade(g, 0.45); ell(ctx, 0, -54, 10, 9); ctx.fill();
        ctx.fillStyle = '#ffb347';
        ctx.beginPath(); ctx.moveTo(4, -54); ctx.lineTo(16, -50); ctx.lineTo(4, -48); ctx.closePath(); ctx.fill();
        eye(ctx, 0, -56, 2.2, '#2a0a0a');
        // 볏
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.moveTo(-2, -62); ctx.quadraticCurveTo(-6, -78, 4, -70); ctx.quadraticCurveTo(4, -64, 0, -60); ctx.closePath(); ctx.fill();
        break;
      }
      case 'whale': {
        ctx.translate(0, -34 + Math.sin(t * 2) * 6);
        glow(ctx, 0, 4, 56, '#7ffff4', 0.25);
        // 꼬리
        ctx.fillStyle = shade(b, 0.15);
        ctx.beginPath(); ctx.moveTo(30, 2); ctx.quadraticCurveTo(48, -10, 54, -22); ctx.quadraticCurveTo(44, -14, 38, -12); ctx.quadraticCurveTo(46, 0, 54, 8); ctx.quadraticCurveTo(40, 8, 30, 8); ctx.closePath(); ctx.fill();
        // 몸통
        ctx.fillStyle = grad(ctx, -44, -16, 40, 18, shade(a, 0.15), shade(b, 0.05));
        ctx.beginPath();
        ctx.moveTo(-44, 0);
        ctx.quadraticCurveTo(-42, -26, -6, -24);
        ctx.quadraticCurveTo(28, -22, 36, 2);
        ctx.quadraticCurveTo(24, 20, -10, 18);
        ctx.quadraticCurveTo(-38, 16, -44, 0);
        ctx.closePath(); ctx.fill();
        // 배
        ctx.fillStyle = hexA(g, 0.45);
        ctx.beginPath(); ctx.moveTo(-40, 4); ctx.quadraticCurveTo(-10, 18, 30, 6); ctx.quadraticCurveTo(0, 24, -28, 16); ctx.closePath(); ctx.fill();
        // 지느러미
        ctx.fillStyle = shade(b, 0.1); ell(ctx, -4, 2, 12, 7, 0.5); ctx.fill();
        // 별 무늬
        ctx.fillStyle = '#ffffff';
        for (var wi2 = 0; wi2 < 5; wi2++) {
          var wx2 = -24 + wi2 * 12, wy2 = -14 + (wi2 % 2) * 8;
          ctx.beginPath();
          for (var sp2 = 0; sp2 < 8; sp2++) { var sr = sp2 % 2 === 0 ? 3.4 : 1.3; ctx.lineTo(wx2 + Math.cos(sp2 * Math.PI / 4) * sr, wy2 + Math.sin(sp2 * Math.PI / 4) * sr); }
          ctx.closePath(); ctx.fill();
        }
        eye(ctx, -30, -2, 3.4, '#0a1a2a');
        break;
      }
      default: {
        // fallback: 동그란 몬스터
        ctx.fillStyle = a; ell(ctx, 0, -40, 26, 32); ctx.fill();
        eye(ctx, -8, -46, 4, g, true); eye(ctx, 8, -46, 4, g, true);
      }
    }
    ctx.restore();
  }

  /* =========================================================
     무한 모드 보스 진화 장식 (티어 1~6)
     : 왕관·무기 → 뿔·망토·갑옷·어깨 → 날개·불꽃 무기·마법진 → 황금 왕관·광륜·쌍날개·번개 → 별빛 → 신성 백금
  ========================================================= */
  function evoFlags(tierCfg) {
    var f = {};
    (tierCfg.features || []).forEach(function (k) { f[k] = true; });
    return f;
  }
  function drawEvoMagicCircle(ctx, t, col, col2, rx, ry) {
    ctx.save();
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = col; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.ellipse(0, 2, rx, ry, 0, 0, TAU); ctx.stroke();
    ctx.strokeStyle = col2; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.ellipse(0, 2, rx * 0.72, ry * 0.72, 0, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(0, 2, rx * 0.42, ry * 0.42, 0, 0, TAU); ctx.stroke();
    ctx.fillStyle = col2;
    for (var i = 0; i < 10; i++) {
      var ang = t * 0.8 + i * (TAU / 10);
      ctx.fillRect(Math.cos(ang) * rx * 0.86 - 1.3, 2 + Math.sin(ang) * ry * 0.86 - 1.3, 2.6, 2.6);
    }
    ctx.strokeStyle = hexA(col2, 0.55); ctx.lineWidth = 1.2;
    for (var k = 0; k < 4; k++) {
      var a1 = t * 0.5 + k * (Math.PI / 4);
      ctx.beginPath();
      ctx.moveTo(Math.cos(a1) * rx * 0.66, 2 + Math.sin(a1) * ry * 0.66);
      ctx.lineTo(-Math.cos(a1) * rx * 0.66, 2 - Math.sin(a1) * ry * 0.66);
      ctx.stroke();
    }
    ctx.restore();
  }
  function drawEvoCape(ctx, t, col, colDark) {
    var sw = Math.sin(t * 2.2) * 5;
    ctx.save();
    ctx.fillStyle = grad(ctx, 0, -68, 0, 4, col, colDark);
    ctx.beginPath();
    ctx.moveTo(-20, -64);
    ctx.quadraticCurveTo(-46, -34, -46 + sw, 4);
    ctx.lineTo(-30 + sw, -4); ctx.lineTo(-18, 3); ctx.lineTo(-6, -6); ctx.lineTo(6, 3); ctx.lineTo(18, -4); ctx.lineTo(30 + sw, 3);
    ctx.quadraticCurveTo(46, -34, 20, -64);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = hexA('#ffffff', 0.18); ctx.lineWidth = 1.5; ctx.stroke();
    ctx.restore();
  }
  function drawEvoWings(ctx, t, col, colRim, span, top, dy) {
    var flap = Math.sin(t * 3.2) * 0.25;
    dy = dy || 0;
    for (var sd = -1; sd <= 1; sd += 2) {
      ctx.save(); ctx.scale(sd, 1);
      ctx.beginPath();
      ctx.moveTo(5, -60 + dy);
      ctx.quadraticCurveTo(span * 0.42, top * 0.70 - flap * 14, span, top - flap * 10);
      ctx.quadraticCurveTo(span * 0.86, top * 0.70, span * 0.82, top * 0.52 + 8);
      ctx.quadraticCurveTo(span * 0.66, top * 0.62 + 6, span * 0.58, top * 0.44 + 10);
      ctx.quadraticCurveTo(span * 0.42, top * 0.54 + 4, span * 0.30, top * 0.36 + 8);
      ctx.quadraticCurveTo(span * 0.20, top * 0.44, 5, -42 + dy);
      ctx.closePath();
      ctx.fillStyle = grad(ctx, 6, top, span, top * 0.5, col, colRim);
      ctx.fill();
      ctx.shadowColor = colRim; ctx.shadowBlur = 8;
      ctx.strokeStyle = hexA(colRim, 0.95); ctx.lineWidth = 2; ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = hexA('#ffffff', 0.28); ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(7, -58 + dy); ctx.lineTo(span * 0.72, top * 0.78 - flap * 10);
      ctx.moveTo(7, -52 + dy); ctx.lineTo(span * 0.62, top * 0.58 + 8);
      ctx.stroke();
      ctx.restore();
    }
  }
  function drawEvoCrown(ctx, t, gold, gemCol, big) {
    ctx.save();
    ctx.translate(0, -86 + Math.sin(t * 3) * 1.5);
    var s = big ? 1.25 : 0.92;
    ctx.scale(s, s);
    ctx.fillStyle = gold; ctx.strokeStyle = '#7a4a08'; ctx.lineWidth = 1.6;
    ctx.shadowColor = gemCol; ctx.shadowBlur = big ? 16 : 10;
    ctx.beginPath();
    if (big) {
      ctx.moveTo(-18, 4); ctx.lineTo(-21, -14); ctx.lineTo(-10, -5); ctx.lineTo(-6, -19); ctx.lineTo(0, -8);
      ctx.lineTo(6, -19); ctx.lineTo(10, -5); ctx.lineTo(21, -14); ctx.lineTo(18, 4);
    } else {
      ctx.moveTo(-15, 4); ctx.lineTo(-17, -10); ctx.lineTo(-8, -3); ctx.lineTo(0, -14); ctx.lineTo(8, -3); ctx.lineTo(17, -10); ctx.lineTo(15, 4);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = gemCol;
    ctx.beginPath(); ctx.arc(0, -2, big ? 3.4 : 2.8, 0, TAU); ctx.fill();
    if (big) {
      ctx.fillStyle = '#ff4f6d';
      ctx.beginPath(); ctx.arc(-10, -1, 2.2, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(10, -1, 2.2, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
  function drawEvoHalo(ctx, t, col, col2, rays) {
    ctx.save();
    var hy = -125 + Math.sin(t * 2.4) * 1.5;
    ctx.shadowColor = col; ctx.shadowBlur = 16;
    ctx.strokeStyle = col; ctx.lineWidth = 4.5;
    ctx.beginPath(); ctx.ellipse(0, hy, 26, 8, 0, 0, TAU); ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = col2; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.ellipse(0, hy, 19.5, 5.6, 0, 0, TAU); ctx.stroke();
    for (var i = 0; i < 8; i++) {
      var ang = t * 1.8 + i * (TAU / 8);
      ctx.fillStyle = i % 2 ? '#ffffff' : col2;
      ctx.fillRect(Math.cos(ang) * 26 - 1, hy + Math.sin(ang) * 8 - 1, 2, 2);
    }
    if (rays) {
      ctx.strokeStyle = hexA(col2, 0.9); ctx.lineWidth = 2;
      for (var r = 0; r < 9; r++) {
        var a2 = -Math.PI / 2 + (r - 4) * 0.32 + Math.sin(t * 1.5) * 0.06;
        var r0 = 29, r1 = 40 + (r % 2) * 6;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a2) * r0, hy + Math.sin(a2) * r0 * 0.34 - 2);
        ctx.lineTo(Math.cos(a2) * r1, hy + Math.sin(a2) * r1 * 0.34 - 2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
  function drawEvoWeapon(ctx, t, f, a, b, g) {
    var px = 24, top = -94;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = f.platinumArmor ? '#d8e4f4' : (f.obsidianArmor ? '#3a2a5a' : '#6a4a2a');
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(px, -26); ctx.lineTo(px + 2, top); ctx.stroke();
    if (f.flamingWeapon) {
      ctx.save();
      ctx.shadowColor = '#ffb347'; ctx.shadowBlur = 16;
      glow(ctx, px + 2, top - 8, 20 + Math.sin(t * 10) * 4, g, 0.85);
      ctx.fillStyle = grad(ctx, 0, top - 28, 0, top + 4, '#fff6d0', a);
      ctx.beginPath(); ctx.moveTo(px + 2, top - 28); ctx.lineTo(px + 12, top - 2); ctx.lineTo(px + 2, top + 8); ctx.lineTo(px - 8, top - 2); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.restore();
      for (var i = 0; i < 6; i++) {
        var fy = top - 24 - (((t * 34 + i * 9) % 22) | 0);
        var fx = px + 2 + Math.sin(t * 7 + i * 2.1) * 6;
        ctx.fillStyle = i % 2 ? '#ffd447' : '#ff7a2d';
        ctx.fillRect(fx, fy, 3, 4);
        ctx.fillStyle = '#fff6d0'; ctx.fillRect(fx + 1, fy + 1, 1, 2);
      }
    } else {
      ctx.fillStyle = f.armor ? '#c8d4e4' : '#aab4c4';
      ctx.beginPath(); ctx.moveTo(px + 2, top - 22); ctx.lineTo(px + 10, top - 2); ctx.lineTo(px + 2, top + 7); ctx.lineTo(px - 6, top - 2); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#7a8494'; ctx.lineWidth = 1.3; ctx.stroke();
      ctx.fillStyle = '#ffd447'; ctx.fillRect(px - 6, top - 3, 16, 3);
    }
    ctx.fillStyle = g; ctx.fillRect(px - 2, -30, 8, 3);
    ctx.restore();
  }
  function drawEvoOrnaments(ctx, tierCfg, t, behind) {
    var f = evoFlags(tierCfg);
    var c = tierCfg.c, a = c[0], b = c[1], g = c[2];
    var tn = tierCfg.tier;
    if (behind) {
      if (f.magicCircle) drawEvoMagicCircle(ctx, t, a, g, tn >= 4 ? 40 : 36, tn >= 4 ? 12 : 11);
      if (f.aura) { ctx.save(); ctx.globalAlpha = 0.55; glow(ctx, 0, -52, 56, g, 0.5); ctx.restore(); }
      if (f.cape) drawEvoCape(ctx, t, shade(b, 0.28), b);
      if (f.doubleWings) drawEvoWings(ctx, t, shade(g, 0.15), a, 26, -112, 8);
      if (f.wings) {
        var wSpan = tn >= 6 ? 44 : tn >= 5 ? 42 : f.doubleWings ? 40 : 36;
        var wTop = tn >= 6 ? -148 : tn >= 5 ? -140 : f.doubleWings ? -134 : -126;
        drawEvoWings(ctx, t, shade(b, 0.1), g, wSpan, wTop, 0);
      }
      return;
    }
    if (f.armor) {
      ctx.save();
      ctx.fillStyle = grad(ctx, 0, -56, 0, -22, shade(a, 0.28), shade(b, -0.05));
      ctx.beginPath(); ctx.moveTo(-15, -52); ctx.lineTo(15, -52); ctx.lineTo(12, -30); ctx.lineTo(0, -20); ctx.lineTo(-12, -30); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = hexA(g, 0.8); ctx.lineWidth = 1.6; ctx.stroke();
      if (f.layeredArmor) {
        ctx.fillStyle = hexA(g, 0.55);
        ctx.fillRect(-10, -44, 20, 2); ctx.fillRect(-8, -36, 16, 2);
        ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(-14, -50); ctx.lineTo(14, -50); ctx.stroke();
      }
      if (f.obsidianArmor) {
        ctx.fillStyle = '#120a20'; ctx.beginPath(); ctx.moveTo(-7, -48); ctx.lineTo(7, -48); ctx.lineTo(0, -34); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = g; ctx.lineWidth = 1.2; ctx.stroke();
      }
      if (f.platinumArmor) {
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(-9, -49); ctx.lineTo(9, -49); ctx.lineTo(0, -32); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#ffd447'; ctx.lineWidth = 1.4; ctx.stroke();
      }
      ctx.save(); ctx.shadowColor = g; ctx.shadowBlur = 10; ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, -40, 3.6, 0, TAU); ctx.fill(); ctx.restore();
      ctx.restore();
    }
    if (f.shoulders) {
      for (var sd = -1; sd <= 1; sd += 2) {
        ctx.save(); ctx.scale(sd, 1);
        ctx.translate(23, -58);
        ctx.fillStyle = grad(ctx, -10, -10, 10, 10, shade(a, 0.2), shade(b, 0.05));
        ell(ctx, 0, 0, 12, 10); ctx.fill();
        ctx.strokeStyle = hexA(g, 0.85); ctx.lineWidth = 1.6; ctx.stroke();
        ctx.fillStyle = shade(a, 0.3);
        ctx.beginPath(); ctx.moveTo(2, -8); ctx.lineTo(12 + (f.spikes ? 4 : 0), -24 - (f.spikes ? 4 : 0)); ctx.lineTo(11, -3); ctx.closePath(); ctx.fill();
        if (f.spikes) {
          ctx.beginPath(); ctx.moveTo(8, -8); ctx.lineTo(15, -14); ctx.lineTo(10, 0); ctx.closePath(); ctx.fill();
        }
        ctx.restore();
      }
    }
    if (f.horns) {
      for (var sh = -1; sh <= 1; sh += 2) {
        ctx.save(); ctx.scale(sh, 1);
        ctx.fillStyle = shade(b, 0.45);
        ctx.beginPath();
        ctx.moveTo(7, -80);
        ctx.quadraticCurveTo(31, -90, 27, -112);
        ctx.quadraticCurveTo(20, -97, 5, -88);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = hexA(g, 0.65); ctx.lineWidth = 1.3; ctx.stroke();
        ctx.strokeStyle = hexA('#ffffff', 0.25); ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(12, -86); ctx.lineTo(22, -96); ctx.moveTo(18, -90); ctx.lineTo(25, -102); ctx.stroke();
        ctx.restore();
      }
    }
    if (f.glowEyes) {
      glow(ctx, -6, -70, 9, g, 0.8); glow(ctx, 6, -70, 9, g, 0.8);
      eye(ctx, -6, -69, 3.8, g, true);
      eye(ctx, 6, -69, 3.8, g, true);
    }
    if (f.weapon) drawEvoWeapon(ctx, t, f, a, b, g);
    if (f.goldCrown) drawEvoCrown(ctx, t, '#ffe066', g, true);
    else if (f.crown) drawEvoCrown(ctx, t, '#ffd447', g, false);
    if (f.halo) drawEvoHalo(ctx, t, f.goldCrown ? '#ffe066' : g, '#ffffff', !!f.rays);
    if (f.crown || f.goldCrown) {
      var sx = ((Math.floor(t * 4) % 3) - 1) * 20;
      ctx.save(); ctx.globalAlpha = 0.7 + 0.3 * Math.sin(t * 8);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(sx, -110 + Math.sin(t * 5) * 2, 2, 2);
      ctx.restore();
    }
  }

  function drawCreature(ctx, monsterId, x, groundY, size, t, opt) {
    opt = opt || {};
    var D = OMD.DATA.MONSTERS[monsterId] || { arch: 'slime', c: ['#888', '#444', '#fff'] };
    var evoTier = opt.evoTier || 0;
    var tierCfg = (evoTier && OMD.DATA.endlessTierByNumber) ? OMD.DATA.endlessTierByNumber(evoTier) : null;
    var c = tierCfg ? tierCfg.c : D.c;
    var kind = opt.kind || D.kind || 'normal';
    // 크기 계산: 기본 size = 화면 기준 픽셀 높이(약 110)
    var hMul = 1;
    if (kind === 'elite') hMul = 1.2;
    if (kind === 'midboss') hMul = 1.48;
    if (kind === 'boss') hMul = 1.72;
    if (D.big) hMul *= D.big;
    if (tierCfg) hMul *= (tierCfg.evoScale || 1);
    var h = size * hMul;
    var s = h / 100;

    ctx.save();
    ctx.translate(x, groundY);
    if (opt.alpha !== undefined) ctx.globalAlpha = opt.alpha;
    if (opt.hit) ctx.filter = 'brightness(2.4) saturate(0.4)';
    if (kind !== 'normal') {
      // 바닥 오라
      ctx.save();
      ctx.globalAlpha *= 0.55;
      ctx.strokeStyle = hexA(c[2], 0.7); ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.ellipse(0, 0, 40 * s * (kind === 'boss' ? 1.25 : 1), 9 * s * (kind === 'boss' ? 1.25 : 1), 0, 0, TAU); ctx.stroke();
      glow(ctx, 0, -h * 0.45, h * 0.85, c[2], kind === 'boss' ? 0.24 : 0.15);
      ctx.restore();
    }
    // 그림자
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.beginPath(); ctx.ellipse(0, 2 * s, 34 * s, 7 * s, 0, 0, TAU); ctx.fill();
    ctx.scale(s, s);
    // 무한 모드 진화: 몸 뒤 장식 (마법진·오라·망토·날개·광륜)
    if (tierCfg) drawEvoOrnaments(ctx, tierCfg, t, true);
    // 날개 (flags)
    if (D.wings && !tierCfg) {
      var fl = Math.sin(t * 3.5) * 0.3;
      ctx.fillStyle = hexA(shade(c[1], 0.1), 0.95);
      for (var sd = -1; sd <= 1; sd += 2) {
        ctx.save(); ctx.scale(sd, 1);
        ctx.beginPath();
        ctx.moveTo(8, -54);
        ctx.quadraticCurveTo(42, -88 - fl * 28, 66, -64 - fl * 32);
        ctx.quadraticCurveTo(46, -56, 50, -38);
        ctx.quadraticCurveTo(36, -48, 28, -32);
        ctx.quadraticCurveTo(20, -46, 8, -40);
        ctx.closePath(); ctx.fill();
        ctx.restore();
      }
    }
    drawArch(ctx, D.arch, t, c, { crown: D.crown && !tierCfg, wings: D.wings && !tierCfg, seed: (monsterId.charCodeAt(0) % 7) });
    // 왕관
    if (D.crown && !tierCfg) {
      ctx.save();
      ctx.translate(0, -98 + Math.sin(t * 3) * 1.5);
      ctx.fillStyle = '#ffd447'; ctx.strokeStyle = '#8a5a10'; ctx.lineWidth = 1.5;
      ctx.shadowColor = c[2]; ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.moveTo(-16, 4); ctx.lineTo(-18, -12); ctx.lineTo(-8, -4); ctx.lineTo(0, -16); ctx.lineTo(8, -4); ctx.lineTo(18, -12); ctx.lineTo(16, 4);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = c[2]; ctx.beginPath(); ctx.arc(0, -3, 3, 0, TAU); ctx.fill();
      ctx.restore();
    }
    // 무한 모드 진화: 몸 앞 장식 (갑옷·어깨·뿔·무기·왕관)
    if (tierCfg) drawEvoOrnaments(ctx, tierCfg, t, false);
    ctx.restore();
  }

  /* =========================================================
     아이템 아이콘
  ========================================================= */
  function prepareCanvas(cv, size) {
    var dpr = Math.min(window.devicePixelRatio || 1, 3);
    cv.width = Math.round(size * dpr);
    cv.height = Math.round(size * dpr);
    var ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return ctx;
  }

  function iconBackdrop(ctx, size, rarity, silhouette) {
    var R = OMD.DATA.RARITIES[rarity] || OMD.DATA.RARITIES[0];
    ctx.clearRect(0, 0, size, size);
    // 배경
    var g = ctx.createLinearGradient(0, 0, 0, size);
    if (silhouette) { g.addColorStop(0, '#121826'); g.addColorStop(1, '#070a12'); }
    else { g.addColorStop(0, hexA(R.dark, 0.95)); g.addColorStop(1, '#0a0d18'); }
    ctx.fillStyle = g;
    rr(ctx, 1, 1, size - 2, size - 2, size * 0.16); ctx.fill();
    if (!silhouette) {
      // 광채
      var rg = ctx.createRadialGradient(size / 2, size * 0.45, 2, size / 2, size * 0.45, size * 0.6);
      rg.addColorStop(0, hexA(R.color, 0.35));
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg;
      rr(ctx, 1, 1, size - 2, size - 2, size * 0.16); ctx.fill();
      ctx.strokeStyle = R.color; ctx.lineWidth = Math.max(1.5, size * 0.035);
      rr(ctx, 1.5, 1.5, size - 3, size - 3, size * 0.16); ctx.stroke();
    } else {
      ctx.strokeStyle = 'rgba(120,140,180,0.25)'; ctx.lineWidth = 1.5;
      rr(ctx, 1.5, 1.5, size - 3, size - 3, size * 0.16); ctx.stroke();
    }
  }

  function drawWeaponShape(ctx, art, c) {
    // 64×64 박스, 중앙 기준
    ctx.save();
    ctx.translate(32, 32);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    var blade = function (len, wid) {
      var gr = ctx.createLinearGradient(0, 20, 0, 20 - len);
      gr.addColorStop(0, '#dfe8f4'); gr.addColorStop(0.5, c); gr.addColorStop(1, '#ffffff');
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.moveTo(-wid, 10); ctx.lineTo(wid, 10); ctx.lineTo(wid * 0.8, 10 - len + 8); ctx.lineTo(0, 10 - len); ctx.lineTo(-wid * 0.8, 10 - len + 8);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffcf6b'; rr(ctx, -wid * 2.2, 9, wid * 4.4, 4, 2); ctx.fill();
      ctx.fillStyle = '#7a4a2a'; rr(ctx, -2.5, 13, 5, 12, 2); ctx.fill();
      ctx.fillStyle = '#ffcf6b'; ctx.beginPath(); ctx.arc(0, 26, 3, 0, TAU); ctx.fill();
    };
    ctx.rotate(0.5);
    switch (art) {
      case 'dagger': blade(26, 3.5); ctx.restore(); return;
      case 'sword': blade(40, 4.2); ctx.restore(); return;
      case 'greatsword': blade(46, 7); ctx.restore(); return;
      case 'starBlade':
        ctx.save(); ctx.shadowColor = c; ctx.shadowBlur = 12; blade(46, 5.5); ctx.restore();
        ctx.fillStyle = '#ffffff';
        for (var i = 0; i < 8; i++) { var rr2 = i % 2 === 0 ? 6 : 2; ctx.lineTo(Math.cos(i * Math.PI / 4) * rr2, -30 + Math.sin(i * Math.PI / 4) * rr2); }
        ctx.fill(); ctx.restore(); return;
      case 'primordialSpear':
        ctx.fillStyle = '#8a6a3a'; rr(ctx, -2, -6, 4, 38, 2); ctx.fill();
        ctx.save(); ctx.shadowColor = c; ctx.shadowBlur = 12;
        ctx.fillStyle = grad(ctx, 0, -34, 0, -4, '#ffffff', c);
        ctx.beginPath(); ctx.moveTo(0, -34); ctx.lineTo(7, -12); ctx.lineTo(0, -6); ctx.lineTo(-7, -12); ctx.closePath(); ctx.fill();
        ctx.restore(); ctx.restore(); return;
      case 'katana':
        ctx.strokeStyle = grad(ctx, 0, 20, 0, -28, c, '#ffffff'); ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(-10, 16); ctx.quadraticCurveTo(6, -8, 10, -28); ctx.stroke();
        ctx.strokeStyle = '#ffcf6b'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(-15, 12); ctx.lineTo(-4, 20); ctx.stroke();
        ctx.strokeStyle = '#5a1a2a'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(-15, 14); ctx.lineTo(-24, 24); ctx.stroke();
        ctx.restore(); return;
      case 'twinblade':
        blade(34, 3.5);
        ctx.rotate(-1.05); blade(34, 3.5);
        ctx.restore(); return;
      case 'axe':
        ctx.fillStyle = '#7a5a3a'; rr(ctx, -2.5, -16, 5, 44, 2); ctx.fill();
        ctx.fillStyle = grad(ctx, -16, -10, 12, -24, c, '#ffffff');
        ctx.beginPath(); ctx.moveTo(2, -16); ctx.quadraticCurveTo(20, -22, 18, -4); ctx.quadraticCurveTo(10, -8, 2, 0); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(-2, -16); ctx.quadraticCurveTo(-16, -20, -14, -4); ctx.quadraticCurveTo(-8, -8, -2, 0); ctx.closePath(); ctx.fill();
        ctx.restore(); return;
      case 'hammer':
        ctx.fillStyle = '#7a5a3a'; rr(ctx, -2.5, -10, 5, 38, 2); ctx.fill();
        ctx.fillStyle = grad(ctx, -14, -26, 14, -6, c, '#8899aa');
        rr(ctx, -14, -26, 28, 18, 4); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.4)'; rr(ctx, -10, -23, 20, 4, 2); ctx.fill();
        ctx.restore(); return;
      case 'scythe':
        ctx.strokeStyle = '#6a4a2a'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(-12, 28); ctx.quadraticCurveTo(0, -6, 12, -24); ctx.stroke();
        ctx.strokeStyle = c; ctx.lineWidth = 6; ctx.shadowColor = c; ctx.shadowBlur = 8;
        ctx.beginPath(); ctx.moveTo(12, -26); ctx.quadraticCurveTo(-10, -34, -22, -12); ctx.stroke();
        ctx.restore(); return;
      case 'spear':
        ctx.fillStyle = '#7a5a3a'; rr(ctx, -2, -8, 4, 36, 2); ctx.fill();
        ctx.fillStyle = grad(ctx, 0, -34, 0, -4, '#ffffff', c);
        ctx.beginPath(); ctx.moveTo(0, -34); ctx.lineTo(6, -12); ctx.lineTo(-6, -12); ctx.closePath(); ctx.fill();
        ctx.restore(); return;
      case 'staff':
        ctx.fillStyle = '#6a4a2a'; rr(ctx, -2.5, -14, 5, 42, 2); ctx.fill();
        ctx.save(); ctx.shadowColor = c; ctx.shadowBlur = 12;
        ctx.fillStyle = grad(ctx, 0, -28, 0, -8, '#ffffff', c);
        ctx.beginPath(); ctx.arc(0, -18, 9, 0, TAU); ctx.fill(); ctx.restore();
        ctx.strokeStyle = '#ffcf6b'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(0, -18, 12, -2.4, -0.7); ctx.stroke();
        ctx.restore(); return;
      case 'bow':
        ctx.strokeStyle = c; ctx.lineWidth = 4.5;
        ctx.beginPath(); ctx.arc(-6, 0, 24, -1.15, 1.15); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(4, -22); ctx.lineTo(4, 22); ctx.stroke();
        ctx.strokeStyle = '#ffcf6b'; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.moveTo(-16, 0); ctx.lineTo(10, 0); ctx.stroke();
        ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(8, -4); ctx.lineTo(8, 4); ctx.closePath(); ctx.fill();
        ctx.restore(); return;
      case 'tome':
        ctx.fillStyle = grad(ctx, -20, -24, 20, 24, shade(c, -0.2), c);
        rr(ctx, -18, -22, 36, 44, 4); ctx.fill();
        ctx.fillStyle = '#f0ead8'; rr(ctx, -14, -18, 30, 36, 2); ctx.fill();
        ctx.strokeStyle = c; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(0, 0, 9, 0, TAU); ctx.moveTo(-5, 0); ctx.lineTo(5, 0); ctx.moveTo(0, -5); ctx.lineTo(0, 5); ctx.stroke();
        ctx.fillStyle = shade(c, -0.4); rr(ctx, -20, -24, 5, 48, 2); ctx.fill();
        ctx.restore(); return;
      default:
        blade(38, 4.5); ctx.restore(); return;
    }
  }

  function drawArmorShape(ctx, art, c) {
    ctx.save();
    ctx.translate(32, 32);
    var main = c, dark = shade(c, -0.5), light = shade(c, 0.35);
    switch (art) {
      case 'vest':
        ctx.fillStyle = main;
        ctx.beginPath(); ctx.moveTo(-16, -20); ctx.lineTo(-6, -24); ctx.lineTo(0, -14); ctx.lineTo(6, -24); ctx.lineTo(16, -20); ctx.lineTo(20, -6); ctx.lineTo(14, 24); ctx.lineTo(-14, 24); ctx.lineTo(-20, -6); ctx.closePath(); ctx.fill();
        ctx.fillStyle = dark; rr(ctx, -3, -14, 6, 38, 2); ctx.fill();
        ctx.fillStyle = '#ffcf6b'; rr(ctx, -16, 2, 32, 4, 2); ctx.fill();
        break;
      case 'robe':
        ctx.fillStyle = grad(ctx, 0, -24, 0, 26, light, dark);
        ctx.beginPath(); ctx.moveTo(-12, -22); ctx.quadraticCurveTo(0, -30, 12, -22); ctx.lineTo(20, 26); ctx.lineTo(-20, 26); ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(0,0,0,0.55)'; ell(ctx, 0, -16, 8, 8); ctx.fill();
        ctx.strokeStyle = '#ffcf6b'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(-10, -20); ctx.quadraticCurveTo(0, -26, 10, -20); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-13, 8); ctx.quadraticCurveTo(0, 14, 13, 8); ctx.stroke();
        break;
      case 'chain':
        ctx.fillStyle = dark; rr(ctx, -18, -24, 36, 46, 8); ctx.fill();
        ctx.fillStyle = main;
        for (var r = 0; r < 6; r++) for (var cc = 0; cc < 5; cc++) {
          ctx.beginPath(); ctx.arc(-14 + cc * 7, -20 + r * 7 + (cc % 2) * 3, 2.2, 0, TAU); ctx.fill();
        }
        ctx.fillStyle = light; rr(ctx, -20, -22, 8, 14, 3); ctx.fill(); rr(ctx, 12, -22, 8, 14, 3); ctx.fill();
        break;
      case 'cloak':
        ctx.fillStyle = grad(ctx, -20, -24, 20, 26, main, dark);
        ctx.beginPath(); ctx.moveTo(0, -26); ctx.quadraticCurveTo(22, -18, 24, 26); ctx.quadraticCurveTo(8, 18, 0, 24); ctx.quadraticCurveTo(-8, 18, -24, 26); ctx.quadraticCurveTo(-22, -18, 0, -26); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ffcf6b'; ctx.beginPath(); ctx.arc(0, -22, 4.5, 0, TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(0, -16); ctx.lineTo(0, 20); ctx.stroke();
        break;
      case 'plate': case 'dragonScale': case 'flamePlate':
        ctx.fillStyle = grad(ctx, -20, -24, 20, 26, light, main);
        ctx.beginPath(); ctx.moveTo(-18, -22); ctx.lineTo(-6, -26); ctx.lineTo(0, -18); ctx.lineTo(6, -26); ctx.lineTo(18, -22); ctx.lineTo(22, -8); ctx.lineTo(14, 26); ctx.lineTo(-14, 26); ctx.lineTo(-22, -8); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#ffcf6b'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(-18, -22); ctx.lineTo(-22, -8); ctx.lineTo(-14, 26); ctx.moveTo(18, -22); ctx.lineTo(22, -8); ctx.lineTo(14, 26); ctx.stroke();
        ctx.fillStyle = dark; ctx.beginPath(); ctx.moveTo(0, -16); ctx.lineTo(7, 2); ctx.lineTo(0, 20); ctx.lineTo(-7, 2); ctx.closePath(); ctx.fill();
        if (art === 'dragonScale') {
          ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 1.5;
          for (var sc = 0; sc < 3; sc++) { ctx.beginPath(); ctx.arc(0, -6 + sc * 8, 10 - sc * 2, 0.2, Math.PI - 0.2); ctx.stroke(); }
        }
        ctx.fillStyle = shade(main, 0.2); ell(ctx, -22, -18, 8, 9); ctx.fill(); ell(ctx, 22, -18, 8, 9); ctx.fill();
        break;
      default:
        ctx.fillStyle = main; rr(ctx, -18, -22, 36, 46, 8); ctx.fill();
        ctx.strokeStyle = '#ffcf6b'; ctx.lineWidth = 2; rr(ctx, -18, -22, 36, 46, 8); ctx.stroke();
    }
    ctx.restore();
  }

  function drawRingShape(ctx, c) {
    ctx.save(); ctx.translate(32, 34);
    ctx.strokeStyle = grad(ctx, -16, -12, 16, 16, '#ffe9a0', '#b07a2a');
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.ellipse(0, 4, 15, 15, 0, 0, TAU); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.ellipse(0, 4, 15, 15, 0, Math.PI * 0.9, Math.PI * 1.4); ctx.stroke();
    ctx.fillStyle = '#ffcf6b'; ctx.beginPath(); ctx.arc(0, -12, 7, 0, TAU); ctx.fill();
    ctx.save(); ctx.shadowColor = c; ctx.shadowBlur = 12;
    ctx.fillStyle = grad(ctx, 0, -20, 0, -4, shade(c, 0.5), c);
    ctx.beginPath(); ctx.moveTo(0, -20); ctx.lineTo(6, -12); ctx.lineTo(0, -4); ctx.lineTo(-6, -12); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.arc(-2, -14, 1.6, 0, TAU); ctx.fill();
    ctx.restore();
  }

  function drawSkillShape(ctx, art, c) {
    ctx.save(); ctx.translate(32, 32);
    glow(ctx, 0, 0, 26, c, 0.5);
    ctx.strokeStyle = c; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(0, 0, 20, 0, TAU); ctx.stroke();
    ctx.strokeStyle = hexA(c, 0.45); ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(0, 0, 15, 0, TAU); ctx.stroke();
    ctx.fillStyle = c;
    ctx.strokeStyle = c;
    switch (art) {
      case 'ember': case 'flameBurst':
        ctx.beginPath(); ctx.moveTo(0, -12); ctx.quadraticCurveTo(10, -2, 6, 7); ctx.quadraticCurveTo(0, 12, -6, 7); ctx.quadraticCurveTo(-10, -2, -2, -4); ctx.quadraticCurveTo(-2, -9, 0, -12); ctx.fill();
        break;
      case 'shield': case 'frostWard':
        ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(10, -8); ctx.lineTo(10, 2); ctx.quadraticCurveTo(8, 9, 0, 12); ctx.quadraticCurveTo(-8, 9, -10, 2); ctx.lineTo(-10, -8); ctx.closePath(); ctx.fill();
        break;
      case 'wind': case 'storm':
        ctx.lineWidth = 2.5; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.arc(0, 0, 7, 0.3, Math.PI * 1.6); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(4, 3); ctx.lineTo(11, 3); ctx.stroke();
        ctx.beginPath(); ctx.arc(0, 0, 7, Math.PI + 0.3, Math.PI * 2.6); ctx.stroke();
        break;
      case 'leaf': case 'dragonAura':
        ctx.beginPath(); ctx.moveTo(0, -12); ctx.quadraticCurveTo(11, -4, 0, 12); ctx.quadraticCurveTo(-11, -4, 0, -12); ctx.fill();
        ctx.strokeStyle = '#0a1a10'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(0, 8); ctx.stroke();
        break;
      case 'rune': case 'abyssPact':
        ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.moveTo(-6, 10); ctx.lineTo(-6, -10); ctx.lineTo(6, 4); ctx.lineTo(6, -10); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-9, 0); ctx.lineTo(9, 0); ctx.stroke();
        break;
      case 'bloodAura':
        ctx.beginPath(); ctx.moveTo(0, -12); ctx.quadraticCurveTo(10, 2, 0, 11); ctx.quadraticCurveTo(-10, 2, 0, -12); ctx.fill();
        break;
      case 'thunder':
        ctx.beginPath(); ctx.moveTo(2, -13); ctx.lineTo(-7, 1); ctx.lineTo(-1, 1); ctx.lineTo(-3, 13); ctx.lineTo(8, -2); ctx.lineTo(2, -2); ctx.closePath(); ctx.fill();
        break;
      case 'starEater': case 'transcend':
        ctx.beginPath();
        for (var i = 0; i < 8; i++) { var r = i % 2 === 0 ? 13 : 5; var a = i * Math.PI / 4 - Math.PI / 2; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
        ctx.closePath(); ctx.fill();
        break;
      default:
        ctx.beginPath(); ctx.arc(0, 0, 8, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  var PET_ARCH = { rat: 'rat', sprite: 'sprite', bat: 'bat', cat: 'cat', toad: 'toad', lizard: 'serpent', owl: 'owl', ghostCat: 'cat', drake: 'dragon', fox: 'fox', abyssDragon: 'dragon', qilin: 'fox', phoenix: 'phoenix', starWhale: 'whale' };

  /* ---------- 아이콘 (고해상도 벡터 · devicePixelRatio 대응) ---------- */
  function maxDpr() { return Math.min(window.devicePixelRatio || 1, 3); }
  function prepIconCanvas(cv, size) {
    var dpr = maxDpr();
    cv.width = Math.round(size * dpr);
    cv.height = Math.round(size * dpr);
    cv.style.imageRendering = 'auto';
    var c = cv.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = 'high';
    c.clearRect(0, 0, size, size);
    return c;
  }

  /* 벡터 아이콘을 고해상도로 직접 렌더 */
  function drawItemIconVector(ctx, item, size, sil) {
    iconBackdrop(ctx, size, item.rarity, sil);
    var R = OMD.DATA.RARITIES[item.rarity];
    var col = item.c || R.color;
    ctx.save();
    ctx.translate(size / 2, size / 2);
    var sc = size / 64 * 0.92;
    ctx.scale(sc, sc);
    ctx.translate(-32, -32);
    ctx.shadowColor = hexA(col, 0.65); ctx.shadowBlur = 7;
    if (item.type === 'weapon') drawWeaponShape(ctx, item.art, col);
    else if (item.type === 'armor') drawArmorShape(ctx, item.art, col);
    else if (item.type === 'ring') drawRingShape(ctx, col);
    else if (item.type === 'skill') drawSkillShape(ctx, item.art, col);
    else if (item.type === 'pet') {
      ctx.save();
      ctx.translate(32, 56);
      var arch = PET_ARCH[item.art] || 'slime';
      var flags = item.art === 'ghostCat' ? { ghost: true } : (item.art === 'qilin' ? { horn: true } : {});
      var psc = item.art === 'starWhale' ? 0.5 : 0.52;
      ctx.scale(psc, psc);
      drawArch(ctx, arch, 1.2, [col, shade(col, -0.45), shade(col, 0.55)], flags);
      ctx.restore();
    }
    ctx.restore();
  }

  function drawItemIcon(cv, item, opt) {
    opt = opt || {};
    var size = opt.size || 56;
    var sil = !!opt.silhouette;
    var c = prepIconCanvas(cv, size);
    drawItemIconVector(c, item, size, sil);
    if (sil) {
      // 잠긴 실루엣: 어둡게 가라앉힌 판
      c.save();
      c.globalAlpha = 0.5;
      rr(c, 1, 1, size - 2, size - 2, size * 0.16);
      c.fillStyle = '#070a14'; c.fill();
      c.restore();
    }
  }

  function paintGenericIconVector(ctx, kind, color, size) {
    ctx.clearRect(0, 0, size, size);
    var s = size / 40;
    ctx.save();
    ctx.scale(s, s);
    ctx.translate(20, 20);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    var SC = OMD.hd ? OMD.hd.starPath : null;
    switch (kind) {
      case 'gold': {
        // 은은한 후광
        var gg = ctx.createRadialGradient(0, 0, 2, 0, 0, 19);
        gg.addColorStop(0, 'rgba(255,220,120,0.55)'); gg.addColorStop(1, 'rgba(255,200,90,0)');
        ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(0, 0, 19, 0, TAU); ctx.fill();
        // 코인 림
        var cg = ctx.createLinearGradient(-13, -13, 13, 13);
        cg.addColorStop(0, '#fff2b0'); cg.addColorStop(0.45, '#ffd447'); cg.addColorStop(1, '#c88a1a');
        ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(0, 0, 13.5, 0, TAU); ctx.fill();
        ctx.strokeStyle = '#8a5a10'; ctx.lineWidth = 1.6; ctx.stroke();
        ctx.strokeStyle = 'rgba(255,248,210,0.85)'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(0, 0, 10.2, 0, TAU); ctx.stroke();
        // 엠블럼
        ctx.fillStyle = '#7a4a08'; ctx.fillRect(-1.4, -6.5, 2.8, 13); ctx.fillRect(-5, -1.4, 10, 2.8);
        ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.beginPath(); ctx.ellipse(-5.5, -6.5, 4, 2, -0.6, 0, TAU); ctx.fill();
        break;
      }
      case 'gem': {
        var rg2 = ctx.createRadialGradient(0, 0, 2, 0, 0, 19);
        rg2.addColorStop(0, 'rgba(120,230,255,0.5)'); rg2.addColorStop(1, 'rgba(80,170,255,0)');
        ctx.fillStyle = rg2; ctx.beginPath(); ctx.arc(0, 0, 19, 0, TAU); ctx.fill();
        // 다면체 보석
        ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(12, -4); ctx.lineTo(7, 13); ctx.lineTo(-7, 13); ctx.lineTo(-12, -4); ctx.closePath();
        var gg2 = ctx.createLinearGradient(-10, -14, 10, 14);
        gg2.addColorStop(0, '#d8fbff'); gg2.addColorStop(0.4, '#7fe3ff'); gg2.addColorStop(1, '#1f6ad8');
        ctx.fillStyle = gg2; ctx.fill();
        ctx.strokeStyle = 'rgba(10,50,100,0.8)'; ctx.lineWidth = 1.5; ctx.stroke();
        // facets
        ctx.fillStyle = 'rgba(255,255,255,0.65)'; ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(5, -4); ctx.lineTo(0, 2); ctx.lineTo(-5, -4); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 0.9;
        ctx.beginPath(); ctx.moveTo(-12, -4); ctx.lineTo(12, -4); ctx.moveTo(0, -14); ctx.lineTo(0, 13); ctx.stroke();
        ctx.fillStyle = 'rgba(10,60,130,0.45)'; ctx.beginPath(); ctx.moveTo(0, 2); ctx.lineTo(7, 13); ctx.lineTo(-7, 13); ctx.closePath(); ctx.fill();
        break;
      }
      case 'ticket': {
        var tg = ctx.createLinearGradient(-15, -10, 15, 10);
        tg.addColorStop(0, '#fff0a8'); tg.addColorStop(0.5, '#ffcf6b'); tg.addColorStop(1, '#e08a2a');
        ctx.fillStyle = tg; ctx.shadowColor = 'rgba(255,200,90,0.6)'; ctx.shadowBlur = 8;
        rr(ctx, -15, -10, 30, 20, 4.5); ctx.fill(); ctx.shadowBlur = 0;
        ctx.strokeStyle = '#8a5a14'; ctx.lineWidth = 1.5; rr(ctx, -15, -10, 30, 20, 4.5); ctx.stroke();
        ctx.strokeStyle = 'rgba(138,90,20,0.65)'; ctx.setLineDash([2, 2]); ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(-5, -8); ctx.lineTo(-5, 8); ctx.stroke(); ctx.setLineDash([]);
        // star emblem
        if (SC) { SC(ctx, 5, 0, 6.5, 0.45, 5, 0); ctx.fillStyle = '#7a4a10'; ctx.fill(); }
        ctx.fillStyle = 'rgba(255,255,255,0.6)'; rr(ctx, -13, -8, 7, 2.2, 1); ctx.fill();
        break;
      }
      case 'mat': {
        var mg = ctx.createRadialGradient(0, 0, 2, 0, 0, 18);
        mg.addColorStop(0, 'rgba(130,220,255,0.45)'); mg.addColorStop(1, 'rgba(70,140,255,0)');
        ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(0, 0, 18, 0, TAU); ctx.fill();
        var shg = ctx.createLinearGradient(-11, -14, 10, 12);
        shg.addColorStop(0, '#e0f8ff'); shg.addColorStop(0.45, '#8fd8ff'); shg.addColorStop(1, '#3a7ae0');
        ctx.fillStyle = shg; ctx.shadowColor = 'rgba(120,210,255,0.7)'; ctx.shadowBlur = 8;
        ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(11, -6); ctx.lineTo(8, 11); ctx.lineTo(-8, 11); ctx.lineTo(-11, -6); ctx.closePath(); ctx.fill(); ctx.shadowBlur = 0;
        ctx.strokeStyle = '#1a3a7a'; ctx.lineWidth = 1.5; ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(0, 11); ctx.moveTo(-11, -6); ctx.lineTo(11, -6); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(6, -7); ctx.lineTo(0, -4); ctx.lineTo(-6, -7); ctx.closePath(); ctx.fill();
        break;
      }
      case 'box': {
        var bxg = ctx.createLinearGradient(-14, -12, 14, 12);
        bxg.addColorStop(0, shade(color || '#c8a06a', 0.35)); bxg.addColorStop(0.5, color || '#c8a06a'); bxg.addColorStop(1, shade(color || '#c8a06a', -0.4));
        ctx.fillStyle = bxg; rr(ctx, -14, -7, 28, 21, 4); ctx.fill();
        ctx.fillStyle = shade(color || '#c8a06a', -0.18); rr(ctx, -16, -14, 32, 9, 3); ctx.fill();
        ctx.strokeStyle = '#3a2a12'; ctx.lineWidth = 1.5; rr(ctx, -15, -13, 30, 26, 3); ctx.stroke();
        var gg3 = ctx.createLinearGradient(-3, 0, 3, 0);
        gg3.addColorStop(0, '#ffe9a0'); gg3.addColorStop(1, '#e0a030');
        ctx.fillStyle = gg3; rr(ctx, -3, -11, 6, 24, 1); ctx.fill();
        ctx.fillStyle = '#ffcf6b'; ctx.strokeStyle = '#7a4a10'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(0, -1, 4.2, 0, TAU); ctx.fill(); ctx.stroke();
        break;
      }
      case 'potion': {
        var col2 = color || '#4dff88';
        var pg = ctx.createRadialGradient(0, 2, 2, 0, 2, 18);
        pg.addColorStop(0, hexA(col2, 0.55)); pg.addColorStop(1, hexA(col2, 0));
        ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(0, 2, 18, 0, TAU); ctx.fill();
        // cork & neck
        ctx.fillStyle = '#c8a06a'; rr(ctx, -4.5, -17, 9, 5.5, 2); ctx.fill();
        ctx.fillStyle = '#8a5a2a'; ctx.fillRect(-4.5, -12.5, 9, 1.6);
        ctx.fillStyle = 'rgba(216,244,255,0.85)'; rr(ctx, -4, -11.5, 8, 6, 1.2); ctx.fill();
        // glass flask
        ctx.fillStyle = 'rgba(216,244,255,0.35)';
        ctx.beginPath(); ctx.moveTo(-4, -6); ctx.quadraticCurveTo(-11, -4, -11, 4); ctx.quadraticCurveTo(-11, 14, 0, 14); ctx.quadraticCurveTo(11, 14, 11, 4); ctx.quadraticCurveTo(11, -4, 4, -6); ctx.closePath(); ctx.fill();
        // liquid
        ctx.save();
        ctx.beginPath(); ctx.moveTo(-4, -6); ctx.quadraticCurveTo(-11, -4, -11, 4); ctx.quadraticCurveTo(-11, 14, 0, 14); ctx.quadraticCurveTo(11, 14, 11, 4); ctx.quadraticCurveTo(11, -4, 4, -6); ctx.closePath(); ctx.clip();
        var lg = ctx.createLinearGradient(0, -2, 0, 14);
        lg.addColorStop(0, shade(col2, 0.35)); lg.addColorStop(0.5, col2); lg.addColorStop(1, shade(col2, -0.45));
        ctx.fillStyle = lg; ctx.fillRect(-12, -1, 24, 16);
        ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.ellipse(0, 0, 10, 2.6, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.beginPath(); ctx.ellipse(-5, 4, 2.2, 4, 0.3, 0, TAU); ctx.fill();
        ctx.restore();
        ctx.strokeStyle = 'rgba(10,40,24,0.85)'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(-4, -6); ctx.quadraticCurveTo(-11, -4, -11, 4); ctx.quadraticCurveTo(-11, 14, 0, 14); ctx.quadraticCurveTo(11, 14, 11, 4); ctx.quadraticCurveTo(11, -4, 4, -6); ctx.closePath(); ctx.stroke();
        ctx.fillStyle = '#b8ffd8'; ctx.beginPath(); ctx.arc(6, -13, 1.7, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(9.5, -17, 1.2, 0, TAU); ctx.fill();
        break;
      }
      case 'shield': {
        var col3 = color || '#ff7a4d';
        var sg2 = ctx.createRadialGradient(0, 0, 2, 0, 0, 19);
        sg2.addColorStop(0, hexA(col3, 0.55)); sg2.addColorStop(1, hexA(col3, 0));
        ctx.fillStyle = sg2; ctx.beginPath(); ctx.arc(0, 0, 19, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.moveTo(0, -15); ctx.lineTo(13, -10); ctx.lineTo(13, 2); ctx.quadraticCurveTo(12, 12, 0, 17); ctx.quadraticCurveTo(-12, 12, -13, 2); ctx.lineTo(-13, -10); ctx.closePath();
        var sg3 = ctx.createLinearGradient(-12, -14, 12, 16);
        sg3.addColorStop(0, shade(col3, 0.45)); sg3.addColorStop(0.5, col3); sg3.addColorStop(1, shade(col3, -0.55));
        ctx.fillStyle = sg3; ctx.shadowColor = hexA(col3, 0.8); ctx.shadowBlur = 8; ctx.fill(); ctx.shadowBlur = 0;
        ctx.strokeStyle = '#3a0a06'; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.28)'; ctx.beginPath(); ctx.moveTo(0, -12.5); ctx.lineTo(10.5, -8.5); ctx.lineTo(10.5, 1.5); ctx.lineTo(4, 4.5); ctx.lineTo(0, 6.5); ctx.closePath(); ctx.fill();
        // 금빛 십자 엠블럼
        ctx.fillStyle = '#fff2c0'; ctx.shadowColor = '#ffe066'; ctx.shadowBlur = 6;
        rr(ctx, -1.8, -8, 3.6, 15, 1.2); ctx.fill(); rr(ctx, -6.5, -3.5, 13, 3.6, 1.2); ctx.fill(); ctx.shadowBlur = 0;
        ctx.fillStyle = '#ffd447'; ctx.beginPath(); ctx.arc(-8.5, -9, 1.6, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(8, 8.5, 1.4, 0, TAU); ctx.fill();
        break;
      }
      case 'point':
        var ptg = ctx.createLinearGradient(0, -14, 0, 14);
        ptg.addColorStop(0, '#ffffff'); ptg.addColorStop(1, color || '#7ffff4');
        ctx.fillStyle = ptg; ctx.shadowColor = color || '#7ffff4'; ctx.shadowBlur = 10;
        if (SC) { SC(ctx, 0, 0, 12, 0.44, 4, 0); ctx.fill(); } else { ctx.beginPath(); ctx.arc(0, 0, 12, 0, TAU); ctx.fill(); }
        ctx.shadowBlur = 0; ctx.strokeStyle = '#0a2a30'; ctx.lineWidth = 1.6; ctx.stroke();
        break;
      default:
        ctx.fillStyle = color || '#fff'; ctx.beginPath(); ctx.arc(0, 0, 12, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  function paintGenericIcon(cv, kind, color, size) {
    size = size || 40;
    var c = prepIconCanvas(cv, size);
    paintGenericIconVector(c, kind, color, size);
  }

  function drawSkillIconVector(ctx, skill, size) {
    ctx.clearRect(0, 0, size, size);
    var g = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
    g.addColorStop(0, hexA(skill.color, 0.55)); g.addColorStop(1, 'rgba(8,10,20,0.95)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(size / 2, size / 2, size / 2 - 1, 0, TAU); ctx.fill();
    ctx.save();
    ctx.translate(size / 2, size / 2); ctx.scale(size / 48, size / 48); ctx.translate(-32, -32);
    drawSkillShape(ctx, skill.icon, skill.color);
    ctx.restore();
    var rim = ctx.createLinearGradient(0, 0, 0, size);
    rim.addColorStop(0, hexA('#ffffff', 0.8)); rim.addColorStop(0.5, skill.color); rim.addColorStop(1, hexA(skill.color, 0.55));
    ctx.strokeStyle = rim; ctx.lineWidth = Math.max(1.4, size * 0.045);
    ctx.shadowColor = skill.color; ctx.shadowBlur = size * 0.12;
    ctx.beginPath(); ctx.arc(size / 2, size / 2, size / 2 - 2, 0, TAU); ctx.stroke();
    ctx.shadowBlur = 0;
  }

  function drawSkillIcon(cv, skill, size) {
    size = size || 48;
    var c = prepIconCanvas(cv, size);
    drawSkillIconVector(c, skill, size);
  }

  /* 고해상도 초상 아이콘 (hero / boss) — drawFn(octx, res)은 res CSS px 좌표계로 그린다 */
  function drawPortraitIcon(cv, sz, drawFn) {
    var dpr = maxDpr();
    cv.width = Math.round(sz * dpr); cv.height = Math.round(sz * dpr);
    cv.style.imageRendering = 'auto';
    var c2 = cv.getContext('2d');
    c2.setTransform(dpr, 0, 0, dpr, 0, 0);
    c2.imageSmoothingEnabled = true;
    c2.clearRect(0, 0, sz, sz);
    drawFn(c2, sz);
  }

  /* =========================================================
     메인 화면용 장면 (던전 카드 / 가챠 제단 / 무한 모드) — HD 파이프라인
  ========================================================= */
  function sceneCanvas(cv, w, h, dprCap) {
    var dpr = Math.min(window.devicePixelRatio || 1, dprCap || 2.5);
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    cv.style.imageRendering = 'auto';
    var ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.clearRect(0, 0, w, h);
    return ctx;
  }

  function drawDungeonCard(cv, dungeon, t, opt) {
    opt = opt || {};
    var w = opt.w || 340, h = opt.h || 138;
    var ctx = sceneCanvas(cv, w, h, 2.5);
    var HD = OMD.hd;
    HD.drawBackground(ctx, w, h, dungeon.theme, t, { small: true });
    // 시네마틱 하단 그라디언트 (텍스트 가독성)
    var vg = ctx.createLinearGradient(0, h * 0.34, 0, h);
    vg.addColorStop(0, 'rgba(4,6,14,0)'); vg.addColorStop(0.55, 'rgba(4,6,14,0.5)'); vg.addColorStop(1, 'rgba(4,6,14,0.9)');
    ctx.fillStyle = vg; ctx.fillRect(0, h * 0.34, w, h * 0.66);
    // 보스 미리보기 (HD 스프라이트 + 발밑 오라)
    var sp = HD.getMonsterSprite(dungeon.bossId, 'boss', Math.floor(t * 2) % 2);
    var wantH = h * 0.78;
    var sc = wantH / sp.nominalH;
    var bx = w * 0.75, by = h * 0.97;
    HD.drawGlow(ctx, bx, by - wantH * 0.38, wantH * 0.66, dungeon.accent, 0.42);
    ctx.save();
    ctx.translate(bx, by); ctx.scale(1, 0.26);
    ctx.strokeStyle = HD.hexA(dungeon.accent, 0.85); ctx.shadowColor = dungeon.accent; ctx.shadowBlur = 10; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.arc(0, 0, wantH * 0.34, 0, TAU); ctx.stroke();
    ctx.restore();
    HD.drawSprite(ctx, sp, bx, by, sc, {});
    return OMD.DATA.MONSTERS[dungeon.bossId];
  }

  function drawAltarScene(cv, t, w, h) {
    w = w || 340; h = h || 150;
    var ctx = sceneCanvas(cv, w, h, 2.5);
    var HD = OMD.hd;
    HD.drawBackground(ctx, w, h, 'altar', t, { small: true });
    var cx = w / 2, cy = h * 0.62;
    var maxR = Math.min(w * 0.42, h * 0.72);
    // 회전하는 마법진 (3중 링 + 룬 눈금)
    ctx.save();
    ctx.translate(cx, cy); ctx.scale(1, 0.42);
    for (var ring = 0; ring < 3; ring++) {
      var rr2 = maxR * (0.5 + ring * 0.22);
      var col = ring === 1 ? '#ffd35a' : '#c8a8ff';
      var dir = (ring % 2 === 0) ? 1 : -1;
      ctx.save();
      ctx.rotate(t * 0.55 * dir + ring);
      ctx.strokeStyle = HD.hexA(col, 0.85); ctx.shadowColor = col; ctx.shadowBlur = 10;
      ctx.lineWidth = 2.4 - ring * 0.4;
      ctx.globalAlpha = 0.65 + 0.3 * Math.sin(t * 2 + ring);
      ctx.beginPath(); ctx.arc(0, 0, rr2, 0, TAU); ctx.stroke();
      ctx.lineWidth = 1.4;
      ctx.setLineDash(ring === 1 ? [rr2 * 0.16, rr2 * 0.1] : [rr2 * 0.05, rr2 * 0.09]);
      ctx.beginPath(); ctx.arc(0, 0, rr2 * 0.9, 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
      // 별 문양
      if (ring === 1) {
        for (var k = 0; k < 2; k++) {
          ctx.beginPath();
          for (var i = 0; i < 3; i++) {
            var a = (i / 3) * TAU + k * Math.PI / 3;
            var px2 = Math.cos(a) * rr2 * 0.9, py2 = Math.sin(a) * rr2 * 0.9;
            if (i === 0) ctx.moveTo(px2, py2); else ctx.lineTo(px2, py2);
          }
          ctx.closePath(); ctx.stroke();
        }
      }
      ctx.restore();
    }
    ctx.restore();
    // 중앙 빛기둥
    var bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, 'rgba(200,168,255,0)'); bg.addColorStop(0.35, 'rgba(200,168,255,0.16)'); bg.addColorStop(1, 'rgba(200,168,255,0.02)');
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = bg;
    ctx.beginPath(); ctx.moveTo(cx - w * 0.05, 0); ctx.lineTo(cx + w * 0.05, 0); ctx.lineTo(cx + w * 0.13, h); ctx.lineTo(cx - w * 0.13, h); ctx.closePath(); ctx.fill();
    ctx.restore();
    // 떠 있는 수정
    for (var k2 = 0; k2 < 5; k2++) {
      var ang = t * 0.6 + k2 * 1.256;
      var kx = cx + Math.cos(ang) * w * 0.26;
      var ky = h * 0.58 + Math.sin(ang * 1.3) * h * 0.11 - 2;
      var sz = w * (0.02 + (k2 % 2) * 0.007);
      var kc = k2 % 2 === 0 ? '#ffe9a0' : '#b4f0ff';
      HD.drawGlow(ctx, kx, ky, sz * 4, kc, 0.55);
      var kg = ctx.createLinearGradient(kx - sz, ky - sz * 1.5, kx + sz, ky + sz * 1.5);
      kg.addColorStop(0, '#ffffff'); kg.addColorStop(0.5, kc); kg.addColorStop(1, HD.shade(kc, -0.5));
      ctx.fillStyle = kg;
      HD.starPath(ctx, kx, ky, sz * 1.9, 0.42, 4, t * 0.8 + k2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.beginPath(); ctx.arc(kx, ky, sz * 0.32, 0, TAU); ctx.fill();
    }
    // 반짝이는 별가루
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (var pi = 0; pi < 14; pi++) {
      var ph = (t * (0.15 + (pi % 4) * 0.05) + pi * 0.37) % 1;
      var ppx = cx + Math.sin(pi * 2.3 + t * 0.5) * w * 0.3;
      var ppy = h * 0.75 - ph * h * 0.6;
      ctx.globalAlpha = Math.sin(ph * Math.PI) * 0.8;
      ctx.drawImage(HD.glowSprite(pi % 2 ? '#c8a8ff' : '#ffe9a0'), ppx - 5, ppy - 5, 10, 10);
    }
    ctx.restore();
  }

  /* 무한 모드 카드 미리보기 (단계 티어 보스 HD 스프라이트) */
  function drawEndlessCard(cv, stage, t, opt) {
    opt = opt || {};
    var w = opt.w || 84, h = opt.h || 84;
    var ctx = sceneCanvas(cv, w, h, 2.5);
    var HD = OMD.hd;
    var theme = OMD.DATA.endlessThemeForStage(stage);
    HD.drawBackground(ctx, w, h, theme, t, { small: true });
    var vg = ctx.createLinearGradient(0, h * 0.4, 0, h);
    vg.addColorStop(0, 'rgba(4,6,14,0)'); vg.addColorStop(1, 'rgba(4,6,14,0.75)');
    ctx.fillStyle = vg; ctx.fillRect(0, h * 0.4, w, h * 0.6);
    var tierCfg = OMD.DATA.endlessTierForStage(stage);
    var sp = HD.getMonsterSprite('endlessLord', 'boss', Math.floor(t * 2) % 2, tierCfg.tier);
    var sc = (h * 0.84) / sp.nominalH;
    var maxW = w * 0.94;
    var drawnW = (sp.canvas.width / sp.res) * sc;
    if (drawnW > maxW) sc *= maxW / drawnW;
    var bx = w * 0.5, by = h * 0.98;
    HD.drawGlow(ctx, bx, by - h * 0.36, h * 0.62, tierCfg.c[2], 0.45);
    ctx.save(); ctx.translate(bx, by); ctx.scale(1, 0.24);
    ctx.strokeStyle = HD.hexA(tierCfg.c[2], 0.9); ctx.shadowColor = tierCfg.c[2]; ctx.shadowBlur = 8; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, w * 0.3, 0, TAU); ctx.stroke();
    ctx.restore();
    HD.drawSprite(ctx, sp, bx, by, sc, {});
    return tierCfg;
  }

  /* 모든 canvas[data-ic] 아이콘 페인트 */
  function paintIcons(root) {
    root = root || document;
    var list = root.querySelectorAll('canvas[data-ic]');
    for (var i = 0; i < list.length; i++) {
      var cv = list[i];
      var spec = cv.getAttribute('data-ic');
      var sz = parseInt(cv.getAttribute('data-s') || '48', 10);
      var parts = spec.split(':');
      try {
        if (parts[0] === 'item') {
          var it = OMD.DATA.ITEM_MAP[parts[1]];
          if (it) drawItemIcon(cv, it, { size: sz, silhouette: cv.getAttribute('data-sil') === '1', t: 1.3 });
        } else if (parts[0] === 'boss') {
          var bid = parts[1];
          drawPortraitIcon(cv, sz, function (octx, res) {
            var HD = OMD.hd;
            var bg = octx.createLinearGradient(0, 0, 0, res);
            bg.addColorStop(0, '#1d2b52'); bg.addColorStop(1, '#05070f');
            octx.fillStyle = bg; octx.fillRect(0, 0, res, res);
            HD.drawGlow(octx, res / 2, res * 0.55, res * 0.6, '#8fb4ff', 0.25);
            var realKey = OMD.real && OMD.real.assetFor ? OMD.real.assetFor(bid, 0) : null;
            if (!(realKey && OMD.real.drawPortraitSprite(octx, res, realKey))) {
              var sp = HD.getMonsterSprite(bid, 'boss', 0);
              var sc = (res * 0.86) / sp.nominalH;
              HD.drawSprite(octx, sp, res / 2, res * 0.97, sc, {});
            }
            var rim = octx.createLinearGradient(0, 0, 0, res);
            rim.addColorStop(0, 'rgba(255,255,255,0.28)'); rim.addColorStop(1, 'rgba(255,255,255,0.05)');
            octx.strokeStyle = rim; octx.lineWidth = 1.2; octx.strokeRect(0.6, 0.6, res - 1.2, res - 1.2);
          });
        } else if (parts[0] === 'hero') {
          drawPortraitIcon(cv, sz, function (octx, res) {
            var HD = OMD.hd;
            var bg = octx.createLinearGradient(0, 0, 0, res);
            bg.addColorStop(0, '#2e4584'); bg.addColorStop(1, '#0c1226');
            octx.fillStyle = bg; octx.fillRect(0, 0, res, res);
            var fg = octx.createLinearGradient(0, res * 0.72, 0, res);
            fg.addColorStop(0, '#243768'); fg.addColorStop(1, '#0a0f20');
            octx.fillStyle = fg; octx.fillRect(0, Math.round(res * 0.72), res, Math.round(res * 0.28));
            octx.fillStyle = 'rgba(127,227,255,0.55)'; octx.fillRect(0, Math.round(res * 0.72), res, Math.max(1, res * 0.02));
            if (!(OMD.real && OMD.real.drawPortraitSprite && OMD.real.drawPortraitSprite(octx, res, 'hero'))) {
              var sp = HD.getHeroSprite('idle', 0);
              var sc = (res * 0.9) / 54;
              HD.drawSprite(octx, sp, res / 2, res * 0.99, sc, {});
            }
          });
        } else if (parts[0] === 'skill') {
          var sk = OMD.DATA.SKILLS.filter(function (s) { return s.id === parts[1]; })[0];
          if (sk) drawSkillIcon(cv, sk, sz);
        } else if (parts[0] === 'gen') {
          paintGenericIcon(cv, parts[1], parts[2] ? '#' + parts[2] : '#ffd35a', sz);
        }
      } catch (e) { /* ignore icon error */ }
    }
  }

  OMD.render = {
    THEMES: THEMES,
    hexA: hexA,
    shade: shade,
    drawBackground: drawBackground,
    drawPlayer: drawPlayer,
    drawCreature: drawCreature,
    drawArch: drawArch,
    drawItemIcon: drawItemIcon,
    drawItemIconVector: drawItemIconVector,
    paintGenericIcon: paintGenericIcon,
    drawSkillIcon: drawSkillIcon,
    drawDungeonCard: drawDungeonCard,
    drawEndlessCard: drawEndlessCard,
    drawAltarScene: drawAltarScene,
    paintIcons: paintIcons,
    prepareCanvas: prepareCanvas,
    roundRect: rr
  };
})();
