/* 스타이크:출시 — 절차 생성 캔버스 텍스처 (외부 이미지 없음) */
(function () {
  'use strict';
  var SL = window.SL = window.SL || {};
  var T = SL.Textures = {};

  function rng(seed) {
    var s = seed >>> 0;
    return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  }
  T.rng = rng;

  function canvas(w, h) {
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }
  function tex(c, opts) {
    var t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    if (opts && opts.srgb !== false) t.colorSpace = THREE.SRGBColorSpace;
    if (opts && opts.repeat) t.repeat.set(opts.repeat[0], opts.repeat[1]);
    return t;
  }

  /* ---------- 1. 장갑 패널 라인 (base=white, 곱하기용) ---------- */
  T.makeArmor = function () {
    if (T._armor) return T._armor;
    var c = canvas(256, 256), x = c.getContext('2d');
    x.fillStyle = '#f2f3f6'; x.fillRect(0, 0, 256, 256);
    /* subtle brushed noise */
    var r = rng(7);
    for (var i = 0; i < 900; i++) {
      x.fillStyle = 'rgba(' + (r() > 0.5 ? '255,255,255' : '120,130,150') + ',' + (0.02 + r() * 0.05) + ')';
      x.fillRect(r() * 256, r() * 256, 1 + r() * 20, 1);
    }
    /* panel lines */
    x.strokeStyle = 'rgba(56,66,88,0.78)'; x.lineWidth = 2.6;
    var lines = [[0, 64, 256, 64], [0, 170, 256, 170], [80, 0, 80, 64], [180, 0, 180, 64], [40, 170, 40, 256], [150, 170, 150, 256], [0, 222, 256, 222], [110, 64, 110, 170], [215, 64, 215, 170]];
    lines.forEach(function (l) { x.beginPath(); x.moveTo(l[0], l[1]); x.lineTo(l[2], l[3]); x.stroke(); });
    x.strokeStyle = 'rgba(255,255,255,0.6)'; x.lineWidth = 1;
    lines.forEach(function (l) { x.beginPath(); x.moveTo(l[0] + 2, l[1] + 2); x.lineTo(l[2] + 2, l[3] + 2); x.stroke(); });
    /* rivets */
    x.fillStyle = 'rgba(60,70,90,0.6)';
    [[12, 12], [244, 12], [12, 244], [244, 244], [88, 74], [188, 74], [120, 190], [205, 190], [48, 232], [160, 232]].forEach(function (p) {
      x.beginPath(); x.arc(p[0], p[1], 2.6, 0, 6.3); x.fill();
    });
    /* small vents */
    x.fillStyle = 'rgba(40,46,60,0.55)';
    for (var k = 0; k < 4; k++) x.fillRect(120 + k * 8, 20, 4, 28);
    T._armor = tex(c, { repeat: [1, 1] });
    return T._armor;
  };

  /* ---------- 2. 콜로니 갑판 (메탈 그리드 + 도로/착륙장 라인) ---------- */
  T.makeDeck = function () {
    if (T._deck) return T._deck;
    var S = 1024, c = canvas(S, S), x = c.getContext('2d');
    var g = x.createLinearGradient(0, 0, S, S);
    g.addColorStop(0, '#222a3a'); g.addColorStop(0.5, '#2a3346'); g.addColorStop(1, '#1c2333');
    x.fillStyle = g; x.fillRect(0, 0, S, S);
    var r = rng(21);
    /* mottled metal wear */
    for (var i = 0; i < 500; i++) {
      x.fillStyle = 'rgba(' + (r() > 0.5 ? '160,180,210' : '10,14,24') + ',' + (0.02 + r() * 0.05) + ')';
      var w = 6 + r() * 60, h = 6 + r() * 40;
      x.fillRect(r() * S, r() * S, w, h);
    }
    /* large plates 128px grid */
    for (var gy = 0; gy < 8; gy++) for (var gx = 0; gx < 8; gx++) {
      var px = gx * 128, py = gy * 128;
      x.strokeStyle = 'rgba(8,12,20,0.85)'; x.lineWidth = 4;
      x.strokeRect(px + 2, py + 2, 124, 124);
      x.strokeStyle = 'rgba(120,150,190,0.18)'; x.lineWidth = 1.5;
      x.strokeRect(px + 6, py + 6, 116, 116);
      if ((gx + gy) % 3 === 0) {
        x.strokeStyle = 'rgba(0,0,0,0.35)'; x.lineWidth = 2;
        x.beginPath(); x.moveTo(px + 20, py + 20); x.lineTo(px + 108, py + 108); x.stroke();
      }
      /* bolts */
      x.fillStyle = 'rgba(150,175,210,0.35)';
      [[14, 14], [114, 14], [14, 114], [114, 114]].forEach(function (b) {
        x.beginPath(); x.arc(px + b[0], py + b[1], 2.2, 0, 6.3); x.fill();
      });
    }
    /* road lines (cyan/amber) */
    x.strokeStyle = 'rgba(70,190,255,0.55)'; x.lineWidth = 5;
    x.setLineDash([26, 18]);
    x.strokeRect(40, 40, S - 80, S - 80);
    x.strokeStyle = 'rgba(255,190,70,0.5)'; x.lineWidth = 4;
    x.beginPath(); x.moveTo(0, S / 2); x.lineTo(S, S / 2); x.stroke();
    x.setLineDash([]);
    /* landing pad circle */
    x.strokeStyle = 'rgba(80,210,255,0.65)'; x.lineWidth = 8;
    x.beginPath(); x.arc(S / 2, S / 2, 190, 0, 6.3); x.stroke();
    x.strokeStyle = 'rgba(255,200,80,0.45)'; x.lineWidth = 7;
    x.setLineDash([30, 22]);
    x.beginPath(); x.arc(S / 2, S / 2, 150, 0, 6.3); x.stroke();
    x.setLineDash([]);
    /* corner hazard stripes */
    function hazard(cx, cy, w, h) {
      x.save(); x.beginPath(); x.rect(cx, cy, w, h); x.clip();
      x.fillStyle = '#e8b62a'; x.fillRect(cx, cy, w, h);
      x.fillStyle = '#15171c';
      for (var k = -h; k < w; k += 28) { x.beginPath(); x.moveTo(cx + k, cy); x.lineTo(cx + k + 14, cy); x.lineTo(cx + k + 14 + h, cy + h); x.lineTo(cx + k + h, cy + h); x.closePath(); x.fill(); }
      x.restore();
    }
    hazard(0, 0, 120, 22); hazard(S - 120, S - 22, 120, 22); hazard(0, S - 22, 120, 22); hazard(S - 120, 0, 120, 22);
    T._deck = tex(c, { repeat: [8, 8] });
    return T._deck;
  };

  /* ---------- 3. 빌딩 외벽 + 발광 창문 ---------- */
  T.makeBuilding = function (variant) {
    variant = variant || 0;
    T._bld = T._bld || {};
    if (T._bld[variant]) return T._bld[variant];
    var W = 256, H = 512, c = canvas(W, H), x = c.getContext('2d');
    var e = canvas(W, H), ex = e.getContext('2d');
    var palettes = [['#4a5568', '#2c3444'], ['#5a6072', '#343a4b'], ['#3e4a5e', '#232b3b'], ['#665e58', '#38322e']];
    var pal = palettes[variant % palettes.length];
    x.fillStyle = pal[0]; x.fillRect(0, 0, W, H);
    /* metal panel seams */
    var r = rng(100 + variant * 17);
    x.strokeStyle = 'rgba(10,14,22,0.5)'; x.lineWidth = 2;
    for (var row = 0; row < 16; row++) {
      var y = row * 32;
      x.beginPath(); x.moveTo(0, y); x.lineTo(W, y); x.stroke();
      for (var col = 0; col < 8; col++) {
        var ox = (row % 2) * 16;
        x.beginPath(); x.moveTo(col * 32 + ox, y); x.lineTo(col * 32 + ox, y + 32); x.stroke();
      }
    }
    /* structural columns */
    x.fillStyle = pal[1]; x.fillRect(0, 0, 12, H); x.fillRect(W - 12, 0, 12, H);
    x.fillRect(W / 2 - 5, 0, 10, H);
    /* windows */
    ex.fillStyle = '#000'; ex.fillRect(0, 0, W, H);
    var lit = ['#ffe6a0', '#9fe8ff', '#ffd070', '#c8f2ff', '#ffffff'];
    for (var wy = 8; wy < H - 8; wy += 16) {
      for (var wx = 20; wx < W - 20; wx += 20) {
        x.fillStyle = 'rgba(10,16,28,0.82)'; x.fillRect(wx, wy, 13, 8);
        if (r() < 0.52) {
          var col = lit[(r() * lit.length) | 0];
          ex.globalAlpha = 0.45 + r() * 0.55;
          ex.fillStyle = col; ex.fillRect(wx, wy, 13, 8);
          ex.globalAlpha = 1;
        }
      }
    }
    /* vertical neon strip */
    ex.fillStyle = variant % 2 ? '#4fd8ff' : '#ffb84a';
    ex.fillRect(W - 16, 20, 5, H - 40);
    T._bld[variant] = { map: tex(c), emit: tex(e) };
    return T._bld[variant];
  };

  /* ---------- 4. 위험 표시 줄무늬 ---------- */
  T.makeHazard = function () {
    if (T._hazard) return T._hazard;
    var c = canvas(256, 64), x = c.getContext('2d');
    x.fillStyle = '#f0c02c'; x.fillRect(0, 0, 256, 64);
    x.fillStyle = '#16181e';
    for (var k = -64; k < 256; k += 48) {
      x.beginPath(); x.moveTo(k, 0); x.lineTo(k + 24, 0); x.lineTo(k + 24 + 64, 64); x.lineTo(k + 64, 64); x.closePath(); x.fill();
    }
    x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(0, 0, 256, 6); x.fillRect(0, 58, 256, 6);
    T._hazard = tex(c);
    return T._hazard;
  };

  /* ---------- 5. 원형 광원 스프라이트 ---------- */
  T.makeGlow = function () {
    if (T._glow) return T._glow;
    var c = canvas(128, 128), x = c.getContext('2d');
    var g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.25, 'rgba(255,255,255,0.8)');
    g.addColorStop(0.55, 'rgba(255,255,255,0.25)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    T._glow = tex(c, { srgb: true });
    return T._glow;
  };

  /* ---------- 6. 빔 세로 그라디언트 ---------- */
  T.makeBeam = function () {
    if (T._beam) return T._beam;
    var c = canvas(64, 256), x = c.getContext('2d');
    var g = x.createLinearGradient(0, 0, 64, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.75)');
    g.addColorStop(0.5, 'rgba(255,255,255,1)');
    g.addColorStop(0.65, 'rgba(255,255,255,0.75)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 256);
    T._beam = tex(c);
    return T._beam;
  };

  /* ---------- 7. 성운 (구름) ---------- */
  T.makeNebula = function (seed, tint) {
    var S = 256, c = canvas(S, S), x = c.getContext('2d');
    var r = rng(seed);
    x.fillStyle = 'rgba(0,0,0,0)'; x.clearRect(0, 0, S, S);
    for (var i = 0; i < 46; i++) {
      var px = S * 0.5 + (r() - 0.5) * S * 0.7, py = S * 0.5 + (r() - 0.5) * S * 0.7;
      var rad = 16 + r() * 58;
      var gg = x.createRadialGradient(px, py, 0, px, py, rad);
      gg.addColorStop(0, 'rgba(' + tint[0] + ',' + tint[1] + ',' + tint[2] + ',' + (0.05 + r() * 0.09) + ')');
      gg.addColorStop(1, 'rgba(' + tint[0] + ',' + tint[1] + ',' + tint[2] + ',0)');
      x.fillStyle = gg; x.fillRect(px - rad, py - rad, rad * 2, rad * 2);
    }
    /* mask edge to transparent */
    x.globalCompositeOperation = 'destination-in';
    var m = x.createRadialGradient(S / 2, S / 2, S * 0.15, S / 2, S / 2, S * 0.5);
    m.addColorStop(0, 'rgba(0,0,0,1)'); m.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = m; x.fillRect(0, 0, S, S);
    x.globalCompositeOperation = 'source-over';
    return tex(c);
  };

  /* ---------- 8. 지구형 행성 ---------- */
  T.makeEarth = function () {
    if (T._earth) return T._earth;
    var W = 1024, H = 512, c = canvas(W, H), x = c.getContext('2d');
    var g = x.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#0b2c66'); g.addColorStop(0.5, '#1251a8'); g.addColorStop(1, '#0a2a5e');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    var r = rng(55);
    /* continents */
    for (var i = 0; i < 34; i++) {
      var cx = r() * W, cy = 70 + r() * (H - 140), rr = 26 + r() * 90;
      for (var j = 0; j < 16; j++) {
        var a = r() * 6.28, d = r() * rr;
        var px = cx + Math.cos(a) * d, py = cy + Math.sin(a) * d * 0.6;
        var rad = 12 + r() * 34;
        var gg = x.createRadialGradient(px, py, 0, px, py, rad);
        var col = r() < 0.6 ? '58,128,66' : '128,142,74';
        gg.addColorStop(0, 'rgba(' + col + ',0.85)');
        gg.addColorStop(1, 'rgba(' + col + ',0)');
        x.fillStyle = gg; x.fillRect(px - rad, py - rad, rad * 2, rad * 2);
      }
    }
    /* polar caps */
    x.fillStyle = 'rgba(235,245,255,0.85)'; x.fillRect(0, 0, W, 26); x.fillRect(0, H - 30, W, 30);
    /* clouds */
    for (var k = 0; k < 220; k++) {
      var px2 = r() * W, py2 = r() * H, rad2 = 10 + r() * 46;
      var g2 = x.createRadialGradient(px2, py2, 0, px2, py2, rad2);
      g2.addColorStop(0, 'rgba(255,255,255,' + (0.1 + r() * 0.22) + ')');
      g2.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g2; x.fillRect(px2 - rad2, py2 - rad2, rad2 * 2, rad2 * 2);
    }
    T._earth = tex(c);
    return T._earth;
  };

  /* ---------- 9. 육각 실드 패턴 ---------- */
  T.makeHex = function () {
    if (T._hex) return T._hex;
    var S = 256, c = canvas(S, S), x = c.getContext('2d');
    x.clearRect(0, 0, S, S);
    x.strokeStyle = 'rgba(255,255,255,0.85)'; x.lineWidth = 2;
    var R = 32, h = Math.sqrt(3) * R;
    for (var row = -1; row < 10; row++) {
      for (var col = -1; col < 10; col++) {
        var cx = col * R * 1.5, cy = row * h + (col % 2 ? h / 2 : 0);
        x.beginPath();
        for (var i = 0; i < 6; i++) {
          var a = Math.PI / 3 * i;
          var px = cx + Math.cos(a) * R * 0.92, py = cy + Math.sin(a) * R * 0.92;
          if (i === 0) x.moveTo(px, py); else x.lineTo(px, py);
        }
        x.closePath(); x.stroke();
      }
    }
    T._hex = tex(c);
    return T._hex;
  };

  /* ---------- 10. 심플 그리드 (격납고/게이트) ---------- */
  T.makeTechPanel = function () {
    if (T._tech) return T._tech;
    var S = 256, c = canvas(S, S), x = c.getContext('2d');
    x.fillStyle = '#2b3242'; x.fillRect(0, 0, S, S);
    x.strokeStyle = 'rgba(8,12,20,0.8)'; x.lineWidth = 4;
    for (var i = 0; i <= 4; i++) { x.beginPath(); x.moveTo(i * 64, 0); x.lineTo(i * 64, S); x.stroke(); x.beginPath(); x.moveTo(0, i * 64); x.lineTo(S, i * 64); x.stroke(); }
    x.fillStyle = 'rgba(90,200,255,0.35)';
    for (var k = 0; k < 8; k++) x.fillRect(14 + (k % 4) * 64, 28 + Math.floor(k / 4) * 128, 36, 6);
    x.fillStyle = 'rgba(255,180,60,0.3)';
    for (var j = 0; j < 4; j++) x.fillRect(20 + j * 64, 120, 18, 18);
    T._tech = tex(c);
    return T._tech;
  };
})();
