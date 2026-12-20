/* ONE MORE DUNGEON — HD 2D dark-fantasy rendering engine
   Smooth high-DPI canvas art: painterly atmospheric dungeon backgrounds (parallax layers, god rays,
   torchlight flicker, fog, embers, floor reflections, sigils), smooth vector hero / monster sprites
   rendered at high resolution with anti-aliasing, serif typography, and refined timing / parry / combo HUD. */
(function () {
  'use strict';
  window.OMD = window.OMD || {};

  var TAU = Math.PI * 2;
  var FONT_DISPLAY = '"Cinzel", "Cormorant Garamond", "Noto Serif KR", "Noto Serif", "Apple SD Gothic Neo", Georgia, serif';
  var FONT_BODY = '"Noto Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", system-ui, sans-serif';

  /* =========================================================
     Color / canvas utilities
  ========================================================= */
  function hexToRgb(hex) {
    if (!hex) return [0, 0, 0];
    if (typeof hex === 'object' && hex.length >= 3) return hex;
    hex = String(hex).trim();
    if (hex[0] === '#') hex = hex.slice(1);
    if (hex.length === 3) hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
    var n = parseInt(hex, 16);
    if (isNaN(n)) return [255, 255, 255];
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function parseColor(c) {
    if (!c) return [255, 255, 255];
    if (typeof c === 'object') return c;
    if (c[0] === '#') return hexToRgb(c);
    var m = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i.exec(c);
    if (m) return [Math.round(+m[1]), Math.round(+m[2]), Math.round(+m[3])];
    var m2 = /hsla?\(\s*([\d.]+)/i.exec(c);
    if (m2) return hslToRgb(+m2[1] / 360, 1, 0.7);
    return [255, 255, 255];
  }
  function hslToRgb(h, s, l) {
    var r, g, b;
    if (s === 0) { r = g = b = l; }
    else {
      function hue2rgb(p, q, t) { if (t < 0) t += 1; if (t > 1) t -= 1; if (t < 1 / 6) return p + (q - p) * 6 * t; if (t < 1 / 2) return q; if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6; return p; }
      var q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
      r = hue2rgb(p, q, h + 1 / 3); g = hue2rgb(p, q, h); b = hue2rgb(p, q, h - 1 / 3);
    }
    return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
  }
  function rgbCss(c) { if (typeof c === 'string') c = parseColor(c); return 'rgb(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ')'; }
  function rgbaCss(c, a) { if (typeof c === 'string') c = parseColor(c); return 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + a + ')'; }
  function shadeRgb(c, k) {
    if (typeof c === 'string') c = parseColor(c);
    if (k >= 0) return [Math.round(c[0] + (255 - c[0]) * k), Math.round(c[1] + (255 - c[1]) * k), Math.round(c[2] + (255 - c[2]) * k)];
    return [Math.round(c[0] * (1 + k)), Math.round(c[1] * (1 + k)), Math.round(c[2] * (1 + k))];
  }
  function mixRgb(a, b, t) { if (typeof a === 'string') a = parseColor(a); if (typeof b === 'string') b = parseColor(b); return [Math.round(a[0] + (b[0] - a[0]) * t), Math.round(a[1] + (b[1] - a[1]) * t), Math.round(a[2] + (b[2] - a[2]) * t)]; }
  function shade(hex, k) { return rgbCss(shadeRgb(parseColor(hex), k)); }
  function hexA(hex, a) { return rgbaCss(parseColor(hex), a); }
  function hash(n) { var x = Math.sin(n * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); }
  function frac(x) { return x - Math.floor(x); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function makeCanvas(w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
    return c;
  }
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
    ctx.beginPath(); ctx.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), rot || 0, 0, TAU);
  }
  /* gothic pointed arch built from vertical sides + two quadratic curves to a pointed apex */
  function archPath(ctx, cx, halfW, top, bottom, shoulder) {
    shoulder = shoulder === undefined ? 0.42 : shoulder;
    var shY = top + (bottom - top) * shoulder;
    ctx.beginPath();
    ctx.moveTo(cx - halfW, bottom);
    ctx.lineTo(cx - halfW, shY);
    ctx.quadraticCurveTo(cx - halfW, top + (shY - top) * 0.18, cx, top);
    ctx.quadraticCurveTo(cx + halfW, top + (shY - top) * 0.18, cx + halfW, shY);
    ctx.lineTo(cx + halfW, bottom);
    ctx.closePath();
  }

  /* pre-rendered soft glow sprites (drawImage is much faster than per-frame radial gradients on mobile) */
  var glowCache = {};
  function glowSprite(color) {
    var rgb = parseColor(color);
    var key = rgb[0] + ',' + rgb[1] + ',' + rgb[2];
    if (glowCache[key]) return glowCache[key];
    var s = 64, cv = makeCanvas(s, s), g = cv.getContext('2d');
    var gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    gr.addColorStop(0, 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',1)');
    gr.addColorStop(0.28, 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',0.62)');
    gr.addColorStop(0.6, 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',0.2)');
    gr.addColorStop(1, 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',0)');
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
    glowCache[key] = cv;
    return cv;
  }
  function drawGlow(ctx, x, y, r, color, alpha) {
    if (r <= 0 || alpha <= 0) return;
    var spr = glowSprite(color);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = ctx.globalAlpha * clamp(alpha, 0, 1);
    ctx.drawImage(spr, x - r, y - r, r * 2, r * 2);
    ctx.restore();
  }
  /* pre-baked soft contact shadow (replaces per-frame createRadialGradient fills) */
  var shadowCv = null;
  function shadowSprite() {
    if (shadowCv) return shadowCv;
    var s = 64; shadowCv = makeCanvas(s, s);
    var g = shadowCv.getContext('2d');
    var gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    gr.addColorStop(0, 'rgba(0,0,0,0.60)'); gr.addColorStop(0.6, 'rgba(0,0,0,0.28)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
    return shadowCv;
  }
  function drawShadow(ctx, x, y, rx, ry, alpha) {
    if (rx <= 0 || ry <= 0) return;
    ctx.save();
    if (alpha !== undefined) ctx.globalAlpha *= clamp(alpha, 0, 1);
    ctx.drawImage(shadowSprite(), x - rx, y - ry, rx * 2, ry * 2);
    ctx.restore();
  }
  /* tinted silhouette of any baked sprite (attack afterimage ghosts) — built once per colour */
  function ghostSprite(sp, color) {
    if (!sp || !sp.canvas) return null;
    var key = color || '#b8ecff';
    var map = sp._ghosts || (sp._ghosts = {});
    if (map[key]) return map[key];
    var cv = makeCanvas(sp.canvas.width, sp.canvas.height), c = cv.getContext('2d');
    c.drawImage(sp.canvas, 0, 0);
    c.globalCompositeOperation = 'source-in';
    c.fillStyle = key; c.fillRect(0, 0, cv.width, cv.height);
    var g = { canvas: cv, ax: sp.ax, ay: sp.ay, res: sp.res, nominalH: sp.nominalH };
    map[key] = g;
    return g;
  }
  var noiseCv = null;
  function noisePattern(ctx) {
    if (!noiseCv) {
      noiseCv = makeCanvas(96, 96);
      var g = noiseCv.getContext('2d');
      var img = g.createImageData(96, 96);
      for (var i = 0; i < 96 * 96; i++) {
        var v = Math.random();
        img.data[i * 4] = v > 0.5 ? 255 : 0;
        img.data[i * 4 + 1] = v > 0.5 ? 255 : 0;
        img.data[i * 4 + 2] = v > 0.5 ? 255 : 0;
        img.data[i * 4 + 3] = Math.random() * 26;
      }
      g.putImageData(img, 0, 0);
    }
    return ctx.createPattern(noiseCv, 'repeat');
  }

  /* =========================================================
     Theme palettes (per-dungeon color grading)
  ========================================================= */
  var THEMES = {
    cave: {
      top: '#08141f', mid: '#0b1d2a', bot: '#03080e', wall: '#15303f', wallHi: '#27506a', wallLo: '#081722',
      arch: '#02070d', archRim: '#34667f', glow: '#1f8a78', accent: '#7fd45a', fog: '#2a7a84',
      floor: '#12262e', floorHi: '#2f6472', floorLo: '#050d12', light: '#ffb45a', flame: ['#ff7a2a', '#ffb347', '#fff0b8'],
      window: '#5ad4c0', prop: 'stalactite', ambient: 'dust', ambCol: '#9fe8d0', dark: 0.55
    },
    grave: {
      top: '#100a22', mid: '#1a1238', bot: '#05030d', wall: '#241a48', wallHi: '#4a388a', wallLo: '#0e0920',
      arch: '#04020c', archRim: '#6a54b8', glow: '#5a3ab0', accent: '#a88bff', fog: '#4a3a8a',
      floor: '#1c1434', floorHi: '#4f3f8a', floorLo: '#0a0718', light: '#9aa8ff', flame: ['#5a6aff', '#9ab4ff', '#f0f4ff'],
      window: '#9a7aff', prop: 'tomb', ambient: 'wisp', ambCol: '#c8b4ff', dark: 0.55
    },
    swamp: {
      top: '#07160f', mid: '#0d2419', bot: '#020805', wall: '#143424', wallHi: '#2e6c48', wallLo: '#081a11',
      arch: '#030c08', archRim: '#2f7a52', glow: '#1a7a4a', accent: '#6fe39a', fog: '#2a7a4a',
      floor: '#0f2a1c', floorHi: '#2f7a52', floorLo: '#05110b', light: '#b4e67a', flame: ['#3ad47a', '#8affa8', '#e8ffe8'],
      window: '#6fe39a', prop: 'vine', ambient: 'spore', ambCol: '#b4ff8e', dark: 0.55
    },
    magma: {
      top: '#1c0907', mid: '#31130d', bot: '#0a0302', wall: '#3a1a12', wallHi: '#7a3a22', wallLo: '#1a0a06',
      arch: '#0c0403', archRim: '#a04a26', glow: '#c23a12', accent: '#ff8a4a', fog: '#8a3018',
      floor: '#2c130c', floorHi: '#7a3a20', floorLo: '#120705', light: '#ffb347', flame: ['#ff5a1d', '#ffb347', '#fff4c0'],
      window: '#ff7a4a', prop: 'lava', ambient: 'ember', ambCol: '#ffb347', dark: 0.5
    },
    frost: {
      top: '#081628', mid: '#11283f', bot: '#03080f', wall: '#1c3654', wallHi: '#4a7aa8', wallLo: '#0c1c30',
      arch: '#040b16', archRim: '#6aa4d0', glow: '#2a6a9a', accent: '#9ad8ff', fog: '#3a7aaa',
      floor: '#19324e', floorHi: '#6aa4d0', floorLo: '#081524', light: '#bfe8ff', flame: ['#4aa8ff', '#9adcff', '#ffffff'],
      window: '#8fd0ff', prop: 'ice', ambient: 'snow', ambCol: '#e8f8ff', dark: 0.52
    },
    abyss: {
      top: '#12061c', mid: '#240c32', bot: '#050108', wall: '#2a1038', wallHi: '#5c2a86', wallLo: '#12061c',
      arch: '#06020b', archRim: '#7a2ab0', glow: '#8a1a5a', accent: '#ff4f6d', fog: '#6a1a5a',
      floor: '#1f0c2c', floorHi: '#5c2a86', floorLo: '#0a0410', light: '#ff6a8a', flame: ['#ff2d6a', '#ff7ab4', '#ffe0e8'],
      window: '#ff4f6d', prop: 'rune', ambient: 'ember', ambCol: '#ff7ab4', dark: 0.5
    },
    weekly: {
      top: '#1c1406', mid: '#302310', bot: '#080502', wall: '#3a2c12', wallHi: '#8a6a2a', wallLo: '#181006',
      arch: '#0a0602', archRim: '#b88a2a', glow: '#a0701a', accent: '#ffd35a', fog: '#6a5018',
      floor: '#2a2010', floorHi: '#8a6a2a', floorLo: '#0f0b04', light: '#ffcf6b', flame: ['#ff9a2d', '#ffd447', '#fff6d0'],
      window: '#ffd35a', prop: 'banner', ambient: 'sparkle', ambCol: '#ffe9a0', dark: 0.5
    },
    event: {
      top: '#071826', mid: '#103047', bot: '#030810', wall: '#14344a', wallHi: '#3a7a9a', wallLo: '#081c2a',
      arch: '#030a12', archRim: '#3a8aa8', glow: '#1a6a8a', accent: '#7ffff4', fog: '#2a8a9a',
      floor: '#0f2c40', floorHi: '#3a8aa8', floorLo: '#051018', light: '#ffe066', flame: ['#ffb347', '#ffe066', '#fff6d0'],
      window: '#7ffff4', prop: 'lantern', ambient: 'star', ambCol: '#e8ffff', dark: 0.5
    },
    altar: {
      top: '#0e0824', mid: '#1e1444', bot: '#05030f', wall: '#20143e', wallHi: '#4a3a8a', wallLo: '#0e0820',
      arch: '#05030f', archRim: '#6a5ab8', glow: '#3a2a8a', accent: '#c8a8ff', fog: '#5a4ab8',
      floor: '#1a1238', floorHi: '#4a3a8a', floorLo: '#080518', light: '#d8b4ff', flame: ['#7a5aff', '#b49aff', '#ffffff'],
      window: '#c8a8ff', prop: 'crystal', ambient: 'star', ambCol: '#ffffff', dark: 0.5
    }
  };

  function themeOf(theme) { return THEMES[theme] || THEMES.cave; }
  function themeColors(theme) {
    var th = themeOf(theme);
    return { raw: th, accent: parseColor(th.accent), fog: parseColor(th.fog), flame: th.flame, ambient: th.ambient, ambCol: parseColor(th.ambCol), prop: th.prop, accentCss: th.accent, light: parseColor(th.light) };
  }

  function torchPositions(w, h) {
    var small = h < 200;
    var px = w * 0.118, px2 = w * 0.882;
    var ty = h * (small ? 0.52 : 0.44);
    return [{ x: px, y: ty }, { x: px2, y: ty }];
  }
  function baseYOf(h) { return h * 0.76; }

  /* =========================================================
     Static painterly background (per theme + size + resolution)
  ========================================================= */
  var bgCache = {};
  var bgOrder = [];

  function drawRuneGlyph(c, x, y, s, col, alpha, variant) {
    c.save();
    c.translate(x, y); c.scale(s, s);
    c.strokeStyle = hexA(col, alpha); c.lineWidth = 1.5; c.lineCap = 'round'; c.lineJoin = 'round';
    c.shadowColor = hexA(col, alpha * 0.9); c.shadowBlur = 10;
    c.beginPath();
    if (variant % 3 === 0) {
      c.moveTo(0, -9); c.lineTo(6, -2); c.lineTo(3, 8); c.lineTo(-3, 8); c.lineTo(-6, -2); c.closePath();
      c.moveTo(0, -9); c.lineTo(0, 8); c.moveTo(-6, -2); c.lineTo(6, -2);
    } else if (variant % 3 === 1) {
      c.moveTo(-6, -8); c.lineTo(0, 0); c.lineTo(6, -8); c.moveTo(0, 0); c.lineTo(0, 9);
      c.moveTo(-5, 4); c.lineTo(5, 4); c.moveTo(-7, -2); c.lineTo(-7, 8); c.moveTo(7, -2); c.lineTo(7, 8);
    } else {
      c.moveTo(0, -9); c.lineTo(0, 9); c.moveTo(-6, 2); c.lineTo(0, 9); c.lineTo(6, 2);
      c.moveTo(-5, -5); c.lineTo(0, -9); c.lineTo(5, -5); c.moveTo(-4, -1); c.lineTo(4, -1);
    }
    c.stroke();
    c.restore();
  }

  function starPath(c, x, y, r, inner, points, rot) {
    c.beginPath();
    for (var i = 0; i < points * 2; i++) {
      var rad = i % 2 === 0 ? r : r * inner;
      var a = (i / (points * 2)) * TAU + (rot || 0) - Math.PI / 2;
      var px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
      if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
    }
    c.closePath();
  }

  function buildStaticBg(themeKey, w, h, rs) {
    rs = rs || 1;
    var key = themeKey + '|' + Math.round(w) + '|' + Math.round(h) + '|' + rs.toFixed(2);
    if (bgCache[key]) return bgCache[key];
    var th = themeOf(themeKey);
    var cv = makeCanvas(Math.ceil(w * rs), Math.ceil(h * rs));
    var c = cv.getContext('2d');
    c.setTransform(rs, 0, 0, rs, 0, 0);
    c.imageSmoothingEnabled = true;

    var baseY = baseYOf(h);
    var cx = w / 2;
    var small = h < 220;
    var i, x, y, r, g;

    /* 1. Deep background gradient */
    g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, th.top); g.addColorStop(0.55, th.mid); g.addColorStop(1, th.bot);
    c.fillStyle = g; c.fillRect(0, 0, w, h);

    /* atmospheric halo behind the altar arch */
    g = c.createRadialGradient(cx, h * 0.40, 2, cx, h * 0.40, Math.max(w, h) * 0.62);
    g.addColorStop(0, hexA(th.glow, 0.55)); g.addColorStop(0.45, hexA(th.fog, 0.22)); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(0, 0, w, h);

    /* 2. Far layer: distant ruined arcade silhouettes (depth / parallax feel) */
    c.save();
    c.globalAlpha = 0.42;
    var farCol = shade(th.wallLo, -0.25);
    for (i = -1; i <= 3; i++) {
      var fx = w * (0.13 + i * 0.25);
      archPath(c, fx, w * 0.085, h * 0.16, baseY, 0.46);
      c.fillStyle = farCol; c.fill();
    }
    for (i = 0; i <= 4; i++) {
      var fpx = w * (0.005 + i * 0.25);
      c.fillStyle = farCol;
      c.fillRect(fpx, h * 0.06, w * 0.03, baseY - h * 0.06);
    }
    c.restore();

    /* 3. Mid wall: soft painterly stonework */
    var wallTop = 0;
    g = c.createLinearGradient(0, 0, 0, baseY);
    g.addColorStop(0, shade(th.wall, -0.35)); g.addColorStop(0.45, th.wall); g.addColorStop(1, shade(th.wall, -0.12));
    c.fillStyle = g; c.fillRect(0, wallTop, w, baseY - wallTop);

    // large ashlar blocks, subtle bevel + variation
    var rowH = Math.max(9, h / 16);
    var bw = rowH * 2.5;
    var rows = Math.ceil(baseY / rowH) + 1;
    for (r = 0; r < rows; r++) {
      y = r * rowH;
      var off = (r % 2) ? bw * 0.5 : 0;
      for (var col = -1; col * bw < w + bw; col++) {
        x = col * bw + off;
        var h1 = hash(x * 0.13 + y * 0.71 + 3.7);
        var h2 = hash(x * 0.07 + y * 0.31 + 11.3);
        var blockTop = mixRgb(th.wall, th.wallHi, 0.10 + h1 * 0.16);
        var blockBot = mixRgb(th.wall, th.wallLo, 0.25 + h2 * 0.3);
        g = c.createLinearGradient(0, y, 0, y + rowH);
        g.addColorStop(0, rgbCss(blockTop)); g.addColorStop(0.5, rgbCss(mixRgb(blockTop, blockBot, 0.45))); g.addColorStop(1, rgbCss(blockBot));
        c.fillStyle = g;
        rr(c, x + 1, y + 1, bw - 2, rowH - 2, Math.min(3, rowH * 0.18)); c.fill();
        // top highlight & bottom shadow
        c.fillStyle = hexA(th.wallHi, 0.28);
        c.fillRect(x + 3, y + 1.2, bw - 8, Math.max(0.8, rowH * 0.05));
        c.fillStyle = hexA(th.wallLo, 0.45);
        c.fillRect(x + 2, y + rowH - 1.6, bw - 4, 1.1);
        // occasional crack
        if (h2 > 0.86) {
          c.strokeStyle = hexA(th.wallLo, 0.55); c.lineWidth = Math.max(0.6, rowH * 0.045); c.lineCap = 'round';
          c.beginPath();
          var cxk = x + bw * (0.25 + h1 * 0.5), cyk = y + rowH * 0.2;
          c.moveTo(cxk, cyk); c.lineTo(cxk + bw * 0.06, cyk + rowH * 0.28); c.lineTo(cxk - bw * 0.02, cyk + rowH * 0.55);
          c.stroke();
        }
      }
    }
    // dim the wall toward edges/top & add vignette lighting focus in the middle
    g = c.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, 'rgba(0,0,0,0.55)'); g.addColorStop(0.22, 'rgba(0,0,0,0.12)'); g.addColorStop(0.5, 'rgba(0,0,0,0)');
    g.addColorStop(0.78, 'rgba(0,0,0,0.12)'); g.addColorStop(1, 'rgba(0,0,0,0.55)');
    c.fillStyle = g; c.fillRect(0, 0, w, baseY);
    g = c.createLinearGradient(0, 0, 0, baseY * 0.5);
    g.addColorStop(0, 'rgba(0,0,0,0.62)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(0, 0, w, baseY * 0.5);

    /* 4. Central gothic arch — glowing sanctuary opening */
    var archTop = h * (small ? 0.10 : 0.11);
    var archHalf = w * 0.235;
    archPath(c, cx, archHalf, archTop, baseY, 0.42);
    g = c.createLinearGradient(0, archTop, 0, baseY);
    g.addColorStop(0, th.arch); g.addColorStop(0.55, rgbCss(mixRgb(parseColor(th.arch), parseColor(th.glow), 0.28))); g.addColorStop(1, rgbCss(mixRgb(parseColor(th.arch), parseColor(th.glow), 0.62)));
    c.fillStyle = g; c.fill();
    // inner depth glow
    c.save(); archPath(c, cx, archHalf, archTop, baseY, 0.42); c.clip();
    g = c.createRadialGradient(cx, baseY - (baseY - archTop) * 0.15, 1, cx, baseY - (baseY - archTop) * 0.15, archHalf * 2.2);
    g.addColorStop(0, hexA(th.accent, 0.40)); g.addColorStop(0.5, hexA(th.glow, 0.22)); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(cx - archHalf, archTop, archHalf * 2, baseY - archTop);
    // inner vault shadow (top darker → deep sanctuary)
    g = c.createLinearGradient(0, archTop, 0, archTop + (baseY - archTop) * 0.42);
    g.addColorStop(0, 'rgba(0,0,0,0.72)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(cx - archHalf, archTop, archHalf * 2, (baseY - archTop) * 0.42);
    // inner side columns (depth frame inside the arch)
    for (var ic = -1; ic <= 1; ic += 2) {
      var colX = cx + ic * archHalf * 0.86;
      g = c.createLinearGradient(colX - archHalf * 0.12, 0, colX + archHalf * 0.12, 0);
      g.addColorStop(0, ic < 0 ? 'rgba(0,0,0,0.55)' : 'rgba(0,0,0,0.15)'); g.addColorStop(0.35, hexA(th.arch, 0.85)); g.addColorStop(1, ic < 0 ? 'rgba(0,0,0,0.15)' : 'rgba(0,0,0,0.55)');
      c.fillStyle = g;
      c.fillRect(colX - archHalf * 0.11, archTop + (baseY - archTop) * 0.16, archHalf * 0.22, baseY - archTop);
      // capital glow line
      c.fillStyle = hexA(th.archRim, 0.55);
      c.fillRect(colX - archHalf * 0.15, archTop + (baseY - archTop) * 0.15, archHalf * 0.3, Math.max(1.5, h * 0.006));
      c.fillStyle = hexA(th.accent, 0.22);
      c.fillRect(colX - archHalf * 0.02, archTop + (baseY - archTop) * 0.17, 1.2, (baseY - archTop) * 0.8);
    }
    // distant altar steps inside arch
    for (i = 0; i < 3; i++) {
      var sy = baseY - i * h * 0.024 - h * 0.004;
      var sw = archHalf * (1.25 - i * 0.16);
      c.fillStyle = hexA(th.arch, 0.85);
      rr(c, cx - sw, sy - h * 0.018, sw * 2, h * 0.022, 2); c.fill();
      c.fillStyle = hexA(th.accent, 0.18 + i * 0.05);
      c.fillRect(cx - sw * 0.86, sy - h * 0.018, sw * 1.72, Math.max(0.6, h * 0.0022));
    }
    // tall lancet stained-glass window inside arch
    var winW = archHalf * 0.52, winTop = archTop + (baseY - archTop) * 0.17, winBot = baseY - (baseY - archTop) * 0.29;
    archPath(c, cx, winW / 2, winTop, winBot, 0.42);
    g = c.createLinearGradient(0, winTop, 0, winBot);
    g.addColorStop(0, hexA(th.window, 0.58)); g.addColorStop(0.5, hexA(th.window, 0.3)); g.addColorStop(1, hexA(th.glow, 0.42));
    c.fillStyle = g; c.fill();
    // leaded glass panes (2 columns × 5 rows, softly tinted)
    c.save();
    archPath(c, cx, winW / 2, winTop, winBot, 0.42); c.clip();
    var paneRows = 5, paneCols = 2;
    for (var pr = 0; pr < paneRows; pr++) {
      for (var pc = 0; pc < paneCols; pc++) {
        var ph1 = hash(pr * 3.7 + pc * 9.1 + 2.3);
        var pcol = pr < 2 ? th.window : (ph1 > 0.5 ? th.window : th.accent);
        var py0 = winTop + winW * 0.28 + (winBot - winTop - winW * 0.28) * (pr / paneRows);
        var py1 = winTop + winW * 0.28 + (winBot - winTop - winW * 0.28) * ((pr + 1) / paneRows);
        var px0 = cx - winW / 2 + (winW / paneCols) * pc, px1 = px0 + winW / paneCols;
        var pg = c.createLinearGradient(px0, py0, px1, py1);
        pg.addColorStop(0, hexA(pcol, 0.10 + ph1 * 0.16)); pg.addColorStop(1, hexA(pcol, 0.02));
        c.fillStyle = pg; c.fillRect(px0 + 1, py0 + 1, px1 - px0 - 2, py1 - py0 - 2);
      }
    }
    // window core light bloom (upper centre)
    g = c.createRadialGradient(cx, winTop + (winBot - winTop) * 0.3, 1, cx, winTop + (winBot - winTop) * 0.3, winW * 1.1);
    g.addColorStop(0, hexA(th.window, 0.35)); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(cx - winW, winTop, winW * 2, winBot - winTop);
    c.restore();
    // stone mullions & tracery (dark bars with light edge)
    c.save();
    c.strokeStyle = hexA(th.arch, 0.92); c.lineWidth = Math.max(1.4, w * 0.009); c.lineCap = 'round';
    c.beginPath(); c.moveTo(cx, winTop + w * 0.006); c.lineTo(cx, winBot); c.stroke();
    for (i = 1; i <= 4; i++) {
      var wy = winTop + winW * 0.28 + (winBot - winTop - winW * 0.28) * (i / paneRows);
      c.beginPath(); c.moveTo(cx - winW / 2, wy); c.lineTo(cx + winW / 2, wy); c.stroke();
    }
    // pointed sub-arches in the head of the window
    var headY = winTop + winW * 0.28;
    for (var ha2 = -1; ha2 <= 1; ha2 += 2) {
      c.beginPath();
      c.moveTo(cx + ha2 * winW * 0.48, headY);
      c.quadraticCurveTo(cx + ha2 * winW * 0.3, winTop + winW * 0.14, cx, winTop + winW * 0.05);
      c.stroke();
    }
    c.strokeStyle = hexA('#ffffff', 0.14); c.lineWidth = Math.max(0.7, w * 0.003);
    c.beginPath(); c.moveTo(cx + 1.6, winTop + w * 0.01); c.lineTo(cx + 1.6, winBot); c.stroke();
    // stained-glass diamond in the head
    c.fillStyle = hexA(th.accent, 0.6);
    starPath(c, cx, winTop + winW * 0.26, winW * 0.15, 0.62, 4, 0); c.fill();
    c.restore();
    archPath(c, cx, winW / 2, winTop, winBot, 0.42);
    c.strokeStyle = hexA(th.archRim, 0.95); c.lineWidth = Math.max(1.8, w * 0.011); c.stroke();
    archPath(c, cx, winW / 2 + w * 0.012, winTop - h * 0.006, winBot + w * 0.004, 0.42);
    c.strokeStyle = hexA(th.wallHi, 0.5); c.lineWidth = Math.max(1.2, w * 0.006); c.stroke();
    // rosette above window
    var rstY = winTop - (baseY - archTop) * 0.075, rstR = archHalf * 0.2;
    c.save();
    c.fillStyle = hexA(th.arch, 0.82); ell(c, cx, rstY, rstR, rstR); c.fill();
    g = c.createRadialGradient(cx, rstY, 1, cx, rstY, rstR);
    g.addColorStop(0, hexA(th.accent, 0.55)); g.addColorStop(0.6, hexA(th.window, 0.2)); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; ell(c, cx, rstY, rstR, rstR); c.fill();
    c.strokeStyle = hexA(th.window, 0.85); c.lineWidth = Math.max(1, w * 0.006);
    ell(c, cx, rstY, rstR, rstR); c.stroke();
    ell(c, cx, rstY, rstR * 0.55, rstR * 0.55); c.stroke();
    for (i = 0; i < 8; i++) {
      var ra = i / 8 * TAU;
      c.beginPath(); c.moveTo(cx + Math.cos(ra) * rstR * 0.55, rstY + Math.sin(ra) * rstR * 0.55);
      c.lineTo(cx + Math.cos(ra) * rstR, rstY + Math.sin(ra) * rstR); c.stroke();
    }
    c.fillStyle = hexA(th.accent, 0.7); ell(c, cx, rstY, rstR * 0.22, rstR * 0.22); c.fill();
    c.strokeStyle = hexA(th.archRim, 0.95); c.lineWidth = Math.max(1.6, w * 0.01); ell(c, cx, rstY, rstR + 2, rstR + 2); c.stroke();
    c.restore();
    // god-ray glow inside arch
    g = c.createLinearGradient(0, archTop, 0, baseY);
    g.addColorStop(0, hexA(th.window, 0.16)); g.addColorStop(0.55, hexA(th.window, 0.05)); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(cx - archHalf, archTop, archHalf * 2, baseY - archTop);
    c.restore();

    // arch stone rim (beveled molding)
    archPath(c, cx, archHalf + w * 0.024, archTop - h * 0.018, baseY, 0.42);
    g = c.createLinearGradient(cx - archHalf, archTop, cx + archHalf, baseY);
    g.addColorStop(0, th.archRim); g.addColorStop(0.45, shade(th.archRim, -0.25)); g.addColorStop(1, shade(th.wallHi, 0.05));
    c.strokeStyle = g; c.lineWidth = w * 0.03; c.lineJoin = 'round'; c.stroke();
    archPath(c, cx, archHalf - w * 0.004, archTop, baseY, 0.42);
    c.strokeStyle = hexA(th.arch, 0.85); c.lineWidth = w * 0.012; c.stroke();
    archPath(c, cx, archHalf + w * 0.045, archTop - h * 0.032, baseY, 0.42);
    c.strokeStyle = hexA(th.wallHi, 0.42); c.lineWidth = w * 0.008; c.stroke();
    // keystone gem
    c.save();
    c.translate(cx, archTop - h * 0.016);
    starPath(c, 0, 0, w * 0.036, 0.5, 4, 0);
    g = c.createLinearGradient(0, -w * 0.04, 0, w * 0.04);
    g.addColorStop(0, th.accent); g.addColorStop(1, shade(th.accent, -0.45));
    c.fillStyle = g; c.shadowColor = th.accent; c.shadowBlur = 14; c.fill();
    c.shadowBlur = 0; c.strokeStyle = hexA('#ffffff', 0.5); c.lineWidth = 1; c.stroke();
    c.restore();

    /* 5. Side pillars with capitals, bases and fluting */
    function pillar(px, pw) {
      var top = -4, bot = baseY + h * 0.045;
      g = c.createLinearGradient(px, 0, px + pw, 0);
      g.addColorStop(0, shade(th.wall, -0.45)); g.addColorStop(0.28, shade(th.wallHi, 0.05)); g.addColorStop(0.55, th.wall);
      g.addColorStop(0.85, shade(th.wall, -0.35)); g.addColorStop(1, shade(th.wallLo, -0.1));
      c.fillStyle = g; c.fillRect(px, top, pw, bot - top);
      // fluting
      c.strokeStyle = hexA(th.wallLo, 0.5); c.lineWidth = Math.max(0.8, pw * 0.035);
      for (i = 1; i <= 3; i++) { c.beginPath(); c.moveTo(px + pw * i / 4, top + h * 0.06); c.lineTo(px + pw * i / 4, bot - h * 0.06); c.stroke(); }
      c.strokeStyle = hexA(th.wallHi, 0.35); c.lineWidth = Math.max(0.7, pw * 0.025);
      for (i = 1; i <= 3; i++) { c.beginPath(); c.moveTo(px + pw * i / 4 + 1.6, top + h * 0.06); c.lineTo(px + pw * i / 4 + 1.6, bot - h * 0.06); c.stroke(); }
      // capital & base
      for (var side = 0; side < 2; side++) {
        var by = side === 0 ? h * 0.03 : baseY - h * 0.035;
        g = c.createLinearGradient(px - pw * 0.3, 0, px + pw * 1.3, 0);
        g.addColorStop(0, shade(th.wall, -0.4)); g.addColorStop(0.4, th.wallHi); g.addColorStop(1, shade(th.wall, -0.45));
        c.fillStyle = g;
        rr(c, px - pw * 0.28, by, pw * 1.56, h * 0.042, 3); c.fill();
        c.fillStyle = hexA(th.wallLo, 0.6); c.fillRect(px - pw * 0.28, by + h * 0.042, pw * 1.56, Math.max(1, h * 0.006));
        c.fillStyle = hexA(th.accent, 0.22); c.fillRect(px - pw * 0.1, by + h * 0.01, pw * 1.2, Math.max(0.8, h * 0.003));
      }
    }
    pillar(w * 0.018, w * 0.075);
    pillar(w * 0.907, w * 0.075);

    /* 6. Side lancet windows */
    function lancet(wx, wy, ww, wh, colHex, alpha) {
      c.save();
      archPath(c, wx, ww / 2, wy, wy + wh, 0.42);
      c.fillStyle = hexA(colHex, alpha); c.shadowColor = hexA(colHex, 0.8); c.shadowBlur = 18; c.fill();
      c.shadowBlur = 0;
      c.strokeStyle = hexA(th.arch, 0.85); c.lineWidth = Math.max(1.2, ww * 0.07);
      c.beginPath(); c.moveTo(wx, wy + ww * 0.3); c.lineTo(wx, wy + wh); c.stroke();
      var bars = Math.max(2, Math.round(wh / (ww * 0.55)));
      for (i = 1; i < bars; i++) {
        var yy2 = wy + ww * 0.35 + (wh - ww * 0.35) * (i / bars);
        c.beginPath(); c.moveTo(wx - ww / 2, yy2); c.lineTo(wx + ww / 2, yy2); c.stroke();
      }
      archPath(c, wx, ww / 2, wy, wy + wh, 0.42);
      c.strokeStyle = hexA(th.archRim, 0.85); c.lineWidth = Math.max(1.5, ww * 0.1); c.stroke();
      c.restore();
    }
    lancet(w * 0.205, h * 0.19, w * 0.075, h * 0.20, th.window, 0.55);
    lancet(w * 0.795, h * 0.21, w * 0.065, h * 0.18, th.window, 0.45);

    /* 7. Torch sconces (baked bowls; flames are drawn dynamically) */
    var torches = torchPositions(w, h);
    torches.forEach(function (tp, idx) {
      var bx = tp.x, by = tp.y;
      var inward = idx === 0 ? 1 : -1;
      // iron arm from pillar
      c.strokeStyle = shade(th.wallLo, 0.05); c.lineWidth = Math.max(2, w * 0.012); c.lineCap = 'round';
      c.beginPath(); c.moveTo(bx - inward * w * 0.085, by + h * 0.045); c.quadraticCurveTo(bx - inward * w * 0.03, by + h * 0.06, bx, by + h * 0.02); c.stroke();
      // bowl
      g = c.createLinearGradient(bx - w * 0.035, 0, bx + w * 0.035, 0);
      g.addColorStop(0, shade(th.wallLo, 0.05)); g.addColorStop(0.45, shade(th.archRim, 0.18)); g.addColorStop(1, shade(th.wallLo, 0.02));
      c.fillStyle = g;
      c.beginPath(); c.moveTo(bx - w * 0.04, by - h * 0.004); c.lineTo(bx + w * 0.04, by - h * 0.004); c.lineTo(bx + w * 0.026, by + h * 0.03); c.lineTo(bx - w * 0.026, by + h * 0.03); c.closePath(); c.fill();
      c.strokeStyle = hexA(th.accent, 0.35); c.lineWidth = Math.max(0.8, w * 0.004); c.stroke();
      // warm baked halo
      drawGlow(c, bx, by - h * 0.02, w * 0.2, th.light, 0.5);
      drawGlow(c, bx, by - h * 0.02, w * 0.09, th.light, 0.5);
    });

    /* 8. Floor with perspective tiles, reflections, magic sigil */
    g = c.createLinearGradient(0, baseY, 0, h);
    g.addColorStop(0, rgbCss(mixRgb(th.floor, th.floorHi, 0.16)));
    g.addColorStop(0.35, th.floor); g.addColorStop(1, th.floorLo);
    c.fillStyle = g; c.fillRect(0, baseY, w, h - baseY);
    // horizon glow line
    g = c.createLinearGradient(0, baseY - 1, 0, baseY + h * 0.03);
    g.addColorStop(0, hexA(th.accent, 0.55)); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(0, baseY - 1, w, h * 0.03 + 1);
    // perspective seams converging
    c.save();
    c.beginPath(); c.rect(0, baseY, w, h - baseY); c.clip();
    var vpY = baseY - (h - baseY) * 0.55;
    c.strokeStyle = hexA(th.floorHi, 0.24); c.lineWidth = 1;
    for (i = -6; i <= 6; i++) {
      var bx2 = cx + i * w * 0.115;
      c.beginPath(); c.moveTo(cx + (bx2 - cx) * 0.35, baseY); c.lineTo(bx2, h + 4); c.stroke();
    }
    for (i = 1; i <= 5; i++) {
      var t2 = i / 5;
      var yy3 = baseY + (h - baseY) * Math.pow(t2, 1.55);
      c.beginPath(); c.moveTo(0, yy3); c.lineTo(w, yy3); c.stroke();
    }
    // checker floor tiles
    for (i = 0; i < 5; i++) {
      var ty0 = baseY + (h - baseY) * Math.pow(i / 5, 1.55);
      var ty1 = baseY + (h - baseY) * Math.pow((i + 1) / 5, 1.55);
      var nSeg = 12;
      for (var seg = 0; seg < nSeg; seg++) {
        if ((seg + i) % 2) continue;
        var xa0 = cx + (seg - nSeg / 2) * w * 0.115 * (0.35 + 0.65 * (i / 5));
        var xa1 = cx + (seg + 1 - nSeg / 2) * w * 0.115 * (0.35 + 0.65 * (i / 5));
        var xb0 = cx + (seg - nSeg / 2) * w * 0.115 * (0.35 + 0.65 * ((i + 1) / 5));
        var xb1 = cx + (seg + 1 - nSeg / 2) * w * 0.115 * (0.35 + 0.65 * ((i + 1) / 5));
        c.fillStyle = hexA(th.floorHi, 0.07 + i * 0.008);
        c.beginPath(); c.moveTo(xa0, ty0); c.lineTo(xa1, ty0); c.lineTo(xb1, ty1); c.lineTo(xb0, ty1); c.closePath(); c.fill();
      }
    }
    // mirror sheen of the arch glow on the floor
    g = c.createLinearGradient(0, baseY, 0, h);
    g.addColorStop(0, hexA(th.window, 0.20)); g.addColorStop(0.6, hexA(th.accent, 0.06)); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.beginPath(); c.moveTo(cx - archHalf * 0.9, baseY); c.lineTo(cx + archHalf * 0.9, baseY); c.lineTo(cx + archHalf * 1.7, h); c.lineTo(cx - archHalf * 1.7, h); c.closePath(); c.fill();
    c.restore();
    // floor front edge shadow
    g = c.createLinearGradient(0, h * 0.86, 0, h);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.5)');
    c.fillStyle = g; c.fillRect(0, h * 0.86, w, h * 0.14);

    // glowing magic circle sigil on the floor
    var mcx = cx, mcy = baseY + (h - baseY) * 0.52;
    var mrx = w * (small ? 0.28 : 0.30), mry = Math.max(5, (h - baseY) * 0.30);
    c.save();
    c.translate(mcx, mcy); c.scale(1, mry / mrx);
    c.strokeStyle = hexA(th.accent, 0.55); c.shadowColor = th.accent; c.shadowBlur = 12;
    [1, 0.74, 0.46].forEach(function (k, idx) {
      c.lineWidth = idx === 0 ? Math.max(1.5, mrx * 0.018) : Math.max(1, mrx * 0.011);
      c.globalAlpha = idx === 0 ? 0.85 : 0.6;
      c.beginPath(); c.arc(0, 0, mrx * k, 0, TAU); c.stroke();
    });
    // hexagram star
    c.globalAlpha = 0.6; c.lineWidth = Math.max(1, mrx * 0.012);
    for (var tri = 0; tri < 2; tri++) {
      c.beginPath();
      for (i = 0; i < 3; i++) {
        var a = (i / 3) * TAU + tri * Math.PI / 3 + Math.PI / 2;
        var px2 = Math.cos(a) * mrx * 0.74, py2 = Math.sin(a) * mrx * 0.74;
        if (i === 0) c.moveTo(px2, py2); else c.lineTo(px2, py2);
      }
      c.closePath(); c.stroke();
    }
    // rune ticks around rim
    for (i = 0; i < 16; i++) {
      var aa = (i / 16) * TAU;
      c.globalAlpha = 0.8; c.lineWidth = Math.max(1, mrx * 0.014);
      c.beginPath();
      c.moveTo(Math.cos(aa) * mrx * 0.78, Math.sin(aa) * mrx * 0.78);
      c.lineTo(Math.cos(aa) * mrx * 0.97, Math.sin(aa) * mrx * 0.97);
      c.stroke();
    }
    c.restore();

    /* 9. Theme-specific scenery props */
    var prop = th.prop;
    if (prop === 'stalactite') {
      c.save();
      for (i = 0; i < 11; i++) {
        var stx = w * (0.03 + i * 0.094 + hash(i * 3.3) * 0.03);
        var sl = h * (0.05 + hash(i * 7.1 + 2) * 0.11);
        var sw2 = w * (0.014 + hash(i * 1.7) * 0.016);
        g = c.createLinearGradient(stx - sw2, 0, stx + sw2, sl);
        g.addColorStop(0, shade(th.wallHi, 0.08)); g.addColorStop(0.5, shade(th.wall, -0.1)); g.addColorStop(1, shade(th.wallLo, -0.15));
        c.fillStyle = g;
        c.beginPath(); c.moveTo(stx - sw2, 0); c.lineTo(stx + sw2, 0); c.lineTo(stx + sw2 * 0.2, sl); c.closePath(); c.fill();
        c.fillStyle = hexA(th.wallHi, 0.35); c.fillRect(stx - sw2 * 0.5, 0, sw2 * 0.28, sl * 0.7);
      }
      c.restore();
      // glowing cave mushrooms at floor corners
      [[w * 0.13, baseY + h * 0.045], [w * 0.18, baseY + h * 0.075], [w * 0.86, baseY + h * 0.05], [w * 0.92, baseY + h * 0.085]].forEach(function (p, k) {
        var mr = w * (0.014 + (k % 2) * 0.006);
        c.fillStyle = shade(th.wallLo, -0.1);
        c.fillRect(p[0] - mr * 0.16, p[1] - mr * 1.1, mr * 0.32, mr * 1.1);
        g = c.createRadialGradient(p[0] - mr * 0.3, p[1] - mr * 1.3, 1, p[0], p[1] - mr, mr * 1.4);
        g.addColorStop(0, shade(th.accent, 0.5)); g.addColorStop(1, shade(th.accent, -0.35));
        c.fillStyle = g;
        c.beginPath(); c.ellipse(p[0], p[1] - mr, mr, mr * 0.62, 0, Math.PI, TAU); c.closePath(); c.fill();
        drawGlow(c, p[0], p[1] - mr, mr * 3.6, th.accent, 0.45);
      });
    } else if (prop === 'tomb') {
      // bare tree silhouettes + tombstones
      c.save();
      c.strokeStyle = shade(th.wallLo, -0.3); c.lineCap = 'round';
      function branch(x0, y0, ang, len, depth, lw) {
        if (depth <= 0 || len < 2) return;
        var x1 = x0 + Math.cos(ang) * len, y1 = y0 + Math.sin(ang) * len;
        c.lineWidth = lw; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
        branch(x1, y1, ang - 0.42 - hash(depth + x1) * 0.2, len * 0.72, depth - 1, lw * 0.68);
        branch(x1, y1, ang + 0.4 + hash(depth + y1) * 0.2, len * 0.68, depth - 1, lw * 0.68);
      }
      c.globalAlpha = 0.85;
      branch(w * 0.06, baseY + 4, -1.37, h * 0.16, 5, Math.max(2, w * 0.017));
      branch(w * 0.95, baseY + 4, -1.78, h * 0.14, 5, Math.max(2, w * 0.015));
      c.restore();
      [[0.16, 1], [0.24, 0], [0.77, 1], [0.86, 0], [0.08, 0], [0.92, 1]].forEach(function (t, k) {
        var tx = w * t[0], tw2 = w * 0.055, thh = h * (0.085 + t[1] * 0.03), top = baseY - thh + h * 0.02;
        g = c.createLinearGradient(0, top, 0, top + thh);
        g.addColorStop(0, shade(th.wallHi, 0.02)); g.addColorStop(1, shade(th.wall, -0.35));
        c.fillStyle = g;
        c.beginPath(); c.moveTo(tx - tw2 / 2, top + thh); c.lineTo(tx - tw2 / 2, top + tw2 * 0.45);
        c.quadraticCurveTo(tx - tw2 / 2, top, tx, top); c.quadraticCurveTo(tx + tw2 / 2, top, tx + tw2 / 2, top + tw2 * 0.45);
        c.lineTo(tx + tw2 / 2, top + thh); c.closePath(); c.fill();
        c.strokeStyle = hexA(th.wallHi, 0.4); c.lineWidth = 1; c.stroke();
        c.strokeStyle = hexA(th.arch, 0.8); c.lineWidth = Math.max(1.5, tw2 * 0.09);
        c.beginPath(); c.moveTo(tx, top + thh * 0.25); c.lineTo(tx, top + thh * 0.62); c.moveTo(tx - tw2 * 0.2, top + thh * 0.38); c.lineTo(tx + tw2 * 0.2, top + thh * 0.38); c.stroke();
        if (k % 2) drawGlow(c, tx, top + thh * 0.2, tw2 * 2.4, th.accent, 0.35);
      });
    } else if (prop === 'vine') {
      c.save();
      for (i = 0; i < 8; i++) {
        var vx = w * (0.05 + i * 0.13 + hash(i * 6.1) * 0.03);
        var vl = h * (0.14 + hash(i * 2.7) * 0.22);
        c.strokeStyle = shade(th.wallHi, -0.25); c.lineWidth = Math.max(1.5, w * 0.009); c.lineCap = 'round';
        c.beginPath(); c.moveTo(vx, 0);
        for (var vy = 0; vy <= vl; vy += 6) c.lineTo(vx + Math.sin(vy * 0.09 + i) * w * 0.018, vy);
        c.stroke();
        for (var lf = 6; lf < vl; lf += 14) {
          var lx = vx + Math.sin(lf * 0.09 + i) * w * 0.018;
          c.fillStyle = hexA(i % 2 ? th.accent : th.wallHi, 0.7);
          c.beginPath(); c.ellipse(lx + (lf % 28 ? 5 : -5), lf, w * 0.013, w * 0.006, lf % 28 ? 0.5 : -0.5, 0, TAU); c.fill();
        }
      }
      c.restore();
      // glowing swamp pools
      [[0.2, 0.93], [0.82, 0.9]].forEach(function (p) {
        g = c.createRadialGradient(w * p[0], h * p[1], 1, w * p[0], h * p[1], w * 0.14);
        g.addColorStop(0, hexA(th.accent, 0.42)); g.addColorStop(1, 'rgba(0,0,0,0)');
        c.save(); c.translate(w * p[0], h * p[1]); c.scale(1, 0.34); c.translate(-w * p[0], -h * p[1]);
        c.fillStyle = g; c.beginPath(); c.arc(w * p[0], h * p[1], w * 0.14, 0, TAU); c.fill(); c.restore();
      });
    } else if (prop === 'lava') {
      // glowing fissures in the wall
      c.save();
      c.lineCap = 'round'; c.lineJoin = 'round';
      for (i = 0; i < 4; i++) {
        var lx = w * (0.13 + i * 0.24 + hash(i * 5.1) * 0.05);
        var ly = h * (0.12 + hash(i * 1.9) * 0.14);
        var pts = [[lx, ly]];
        for (var st = 0; st < 7; st++) {
          lx += (hash(i * 11 + st) - 0.5) * w * 0.05; ly += (baseY - h * 0.1 - ly) / (7 - st) * (0.8 + hash(st + i) * 0.4);
          pts.push([lx, ly]);
        }
        for (var pass = 0; pass < 2; pass++) {
          c.strokeStyle = pass === 0 ? hexA('#ff5a1d', 0.75) : hexA('#ffd447', 0.85);
          c.shadowColor = '#ff7a2d'; c.shadowBlur = pass === 0 ? 16 : 6;
          c.lineWidth = pass === 0 ? Math.max(2.5, w * 0.016) : Math.max(1, w * 0.005);
          c.beginPath(); c.moveTo(pts[0][0], pts[0][1]);
          for (var q = 1; q < pts.length; q++) c.lineTo(pts[q][0], pts[q][1]);
          c.stroke();
        }
      }
      c.restore();
      // molten pool glowing along the bottom edge (soft, no hard edges)
      g = c.createLinearGradient(0, h * 0.92, 0, h);
      g.addColorStop(0, 'rgba(255,110,30,0)'); g.addColorStop(0.5, 'rgba(255,120,35,0.4)'); g.addColorStop(0.82, 'rgba(255,175,60,0.78)'); g.addColorStop(1, 'rgba(255,215,110,0.92)');
      c.fillStyle = g; c.fillRect(0, h * 0.92, w, h * 0.08);
      drawGlow(c, cx, h * 0.99, w * 0.72, '#ff7a2d', 0.55);
      drawGlow(c, cx, h * 1.0, w * 0.4, '#ffd447', 0.5);
      // dark basalt rocks breaking up the molten glow
      for (i = 0; i < 7; i++) {
        var rkx = w * (0.04 + i * 0.15 + hash(i * 3.1) * 0.05);
        var rkw = w * (0.04 + hash(i * 1.7) * 0.035);
        g = c.createLinearGradient(0, h * 0.93, 0, h);
        g.addColorStop(0, shade(th.wall, -0.15)); g.addColorStop(1, shade(th.wallLo, -0.3));
        c.fillStyle = g;
        c.beginPath(); c.ellipse(rkx, h * 0.975, rkw, h * 0.028, 0, 0, TAU); c.fill();
      }
      // lava waterfall on right wall crack
      g = c.createLinearGradient(0, h * 0.2, 0, baseY);
      g.addColorStop(0, 'rgba(255,150,50,0)'); g.addColorStop(0.3, 'rgba(255,130,40,0.75)'); g.addColorStop(1, 'rgba(255,210,90,0.95)');
      c.fillStyle = g;
      c.beginPath(); c.moveTo(w * 0.79, h * 0.24); c.lineTo(w * 0.815, h * 0.24); c.lineTo(w * 0.83, baseY); c.lineTo(w * 0.775, baseY); c.closePath(); c.fill();
      drawGlow(c, w * 0.8, h * 0.7, w * 0.12, '#ff8a3d', 0.55);
    } else if (prop === 'ice') {
      c.save();
      for (i = 0; i < 12; i++) {
        var ix = w * (0.02 + i * 0.086 + hash(i * 5.3) * 0.03);
        var il = h * (0.045 + hash(i * 2.9 + 4) * 0.10);
        var iw = w * (0.012 + hash(i * 1.1) * 0.012);
        g = c.createLinearGradient(ix, 0, ix + iw, il);
        g.addColorStop(0, hexA('#d8f4ff', 0.85)); g.addColorStop(0.7, hexA(th.archRim, 0.7)); g.addColorStop(1, hexA('#ffffff', 0.5));
        c.fillStyle = g;
        c.beginPath(); c.moveTo(ix - iw, 0); c.lineTo(ix + iw, 0); c.lineTo(ix, il); c.closePath(); c.fill();
      }
      // ice crystal clusters at floor edges
      [[w * 0.1, baseY + h * 0.04, 1], [w * 0.2, baseY + h * 0.07, 0.7], [w * 0.9, baseY + h * 0.05, 1.1], [w * 0.82, baseY + h * 0.08, 0.65]].forEach(function (p) {
        var ch = h * 0.11 * p[2], cw = w * 0.03 * p[2];
        for (var k = 0; k < 3; k++) {
          var ox = (k - 1) * cw * 0.7, hh = ch * (k === 1 ? 1 : 0.62);
          g = c.createLinearGradient(p[0] + ox, p[1], p[0] + ox + cw * 0.4, p[1] - hh);
          g.addColorStop(0, hexA(th.accent, 0.4)); g.addColorStop(0.6, hexA('#bfe8ff', 0.75)); g.addColorStop(1, 'rgba(255,255,255,0.95)');
          c.fillStyle = g;
          c.beginPath(); c.moveTo(p[0] + ox - cw * 0.5, p[1]); c.lineTo(p[0] + ox + cw * 0.5, p[1]); c.lineTo(p[0] + ox + (k - 1) * cw * 0.35, p[1] - hh); c.closePath(); c.fill();
        }
        drawGlow(c, p[0], p[1] - ch * 0.5, ch * 1.5, th.accent, 0.4);
      });
      c.restore();
    } else if (prop === 'rune') {
      for (i = 0; i < 9; i++) {
        var rx = w * (0.08 + (i % 3) * 0.07 + (i % 3 === 2 ? 0.68 : i % 3 === 1 ? 0.69 : 0.0));
        var ry = h * (0.22 + Math.floor(i / 3) * 0.17 + hash(i * 7.7) * 0.04);
        drawRuneGlyph(c, rx, ry, w * 0.019, th.accent, 0.75 + 0.2 * Math.sin(i), i);
      }
      // void crystal spikes at the edges
      [[w * 0.06, baseY + h * 0.05], [w * 0.94, baseY + h * 0.06]].forEach(function (p, k) {
        var ch = h * 0.17, cw = w * 0.045;
        for (var q2 = 0; q2 < 3; q2++) {
          var ox = (q2 - 1) * cw * 0.8, hh = ch * (q2 === 1 ? 1 : 0.62);
          g = c.createLinearGradient(p[0] + ox, p[1], p[0] + ox, p[1] - hh);
          g.addColorStop(0, shade(th.wallLo, 0.05)); g.addColorStop(1, th.accent);
          c.fillStyle = g; c.globalAlpha = 0.9;
          c.beginPath(); c.moveTo(p[0] + ox - cw * 0.5, p[1]); c.lineTo(p[0] + ox + cw * 0.5, p[1]); c.lineTo(p[0] + ox + (q2 - 1) * cw * 0.4, p[1] - hh); c.closePath(); c.fill();
        }
        drawGlow(c, p[0], p[1] - ch * 0.4, ch * 0.9, th.accent, 0.4);
      });
    } else if (prop === 'banner') {
      [0.2, 0.5, 0.8].forEach(function (fx2, k) {
        var bx3 = w * fx2, bw3 = w * (k === 1 ? 0.1 : 0.075), bl = h * (k === 1 ? 0.3 : 0.22);
        c.save();
        g = c.createLinearGradient(bx3 - bw3 / 2, 0, bx3 + bw3 / 2, 0);
        g.addColorStop(0, shade(th.accent, -0.45)); g.addColorStop(0.35, rgbCss(mixRgb(parseColor(th.accent), parseColor('#7a1a1a'), 0.55))); g.addColorStop(1, shade(th.accent, -0.55));
        c.fillStyle = g;
        c.beginPath();
        c.moveTo(bx3 - bw3 / 2, 0); c.lineTo(bx3 + bw3 / 2, 0); c.lineTo(bx3 + bw3 / 2, bl * 0.82);
        c.lineTo(bx3 + bw3 * 0.25, bl * 0.92); c.lineTo(bx3, bl); c.lineTo(bx3 - bw3 * 0.25, bl * 0.92); c.lineTo(bx3 - bw3 / 2, bl * 0.82);
        c.closePath(); c.fill();
        c.strokeStyle = hexA('#ffe066', 0.85); c.lineWidth = Math.max(1.4, w * 0.008); c.stroke();
        // gold emblem
        starPath(c, bx3, bl * 0.42, bw3 * 0.3, 0.48, 4, 0);
        c.fillStyle = hexA('#ffe066', 0.92); c.shadowColor = '#ffcf6b'; c.shadowBlur = 10; c.fill(); c.shadowBlur = 0;
        // rod
        c.fillStyle = shade(th.wallHi, 0.15); c.fillRect(bx3 - bw3 * 0.64, 0, bw3 * 1.28, Math.max(2.5, h * 0.012));
        c.restore();
      });
    } else if (prop === 'lantern') {
      [[0.14, 0.08, 0], [0.3, 0.14, 1], [0.7, 0.12, 2], [0.86, 0.07, 1], [0.5, 0.05, 0]].forEach(function (l, k) {
        var lx = w * l[0], ly = h * (0.1 + l[1]);
        c.strokeStyle = hexA(th.wallHi, 0.5); c.lineWidth = 1;
        c.beginPath(); c.moveTo(lx, 0); c.lineTo(lx, ly); c.stroke();
        g = c.createLinearGradient(0, ly, 0, ly + h * 0.09);
        g.addColorStop(0, '#fff2c0'); g.addColorStop(0.5, l[2] === 1 ? '#ffc060' : '#ffe066'); g.addColorStop(1, '#d07a2a');
        c.fillStyle = g; c.shadowColor = '#ffcf6b'; c.shadowBlur = 16;
        rr(c, lx - w * 0.028, ly, w * 0.056, h * 0.075, w * 0.016); c.fill();
        c.shadowBlur = 0;
        c.fillStyle = shade(th.wallLo, 0.1);
        c.fillRect(lx - w * 0.032, ly - h * 0.006, w * 0.064, h * 0.01);
        c.fillRect(lx - w * 0.032, ly + h * 0.075, w * 0.064, h * 0.008);
        c.fillRect(lx - 1, ly + h * 0.083, 2, h * 0.025);
        drawGlow(c, lx, ly + h * 0.04, w * 0.14, '#ffe066', 0.45);
      });
      for (i = 0; i < 30; i++) {
        c.fillStyle = hexA('#ffffff', 0.3 + hash(i * 3.3) * 0.55);
        c.beginPath(); c.arc(hash(i * 9.1) * w, h * (0.04 + hash(i * 2.3) * 0.36), Math.max(0.6, w * 0.0028 * (0.5 + hash(i))), 0, TAU); c.fill();
      }
    } else if (prop === 'crystal') {
      [[0.16, 0.33, 1], [0.27, 0.52, 0.7], [0.74, 0.31, 0.95], [0.85, 0.5, 0.8], [0.5, 0.24, 0.65], [0.36, 0.58, 0.55], [0.64, 0.6, 0.6]].forEach(function (pt, k) {
        var kx = w * pt[0], ky = h * pt[1], sz = w * 0.03 * pt[2];
        g = c.createLinearGradient(kx - sz, ky - sz, kx + sz, ky + sz);
        g.addColorStop(0, hexA('#ffffff', 0.9)); g.addColorStop(0.5, th.accent); g.addColorStop(1, shade(th.accent, -0.55));
        c.fillStyle = g; c.shadowColor = th.accent; c.shadowBlur = 14;
        c.beginPath(); c.moveTo(kx, ky - sz * 1.5); c.lineTo(kx + sz * 0.62, ky - sz * 0.2); c.lineTo(kx + sz * 0.42, ky + sz * 1.2); c.lineTo(kx - sz * 0.42, ky + sz * 1.2); c.lineTo(kx - sz * 0.62, ky - sz * 0.2); c.closePath(); c.fill();
        c.shadowBlur = 0;
        c.strokeStyle = hexA('#ffffff', 0.55); c.lineWidth = 0.8;
        c.beginPath(); c.moveTo(kx, ky - sz * 1.5); c.lineTo(kx, ky + sz * 1.2); c.moveTo(kx - sz * 0.62, ky - sz * 0.2); c.lineTo(kx + sz * 0.62, ky - sz * 0.2); c.stroke();
        drawGlow(c, kx, ky, sz * 4, th.accent, 0.35);
      });
      // altar dais
      g = c.createLinearGradient(0, baseY + h * 0.02, 0, baseY + h * 0.09);
      g.addColorStop(0, shade(th.wallHi, 0.12)); g.addColorStop(1, shade(th.wall, -0.4));
      c.fillStyle = g; rr(c, cx - w * 0.17, baseY + h * 0.02, w * 0.34, h * 0.055, 4); c.fill();
      c.strokeStyle = hexA(th.accent, 0.6); c.lineWidth = 1.2; c.stroke();
    }

    /* 10. Fine grain + baked vignette */
    c.save();
    c.globalAlpha = 0.5; c.fillStyle = noisePattern(c); c.fillRect(0, 0, w, h);
    c.restore();
    g = c.createRadialGradient(cx, h * 0.48, Math.min(w, h) * 0.34, cx, h * 0.5, Math.max(w, h) * 0.78);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.72, 'rgba(0,0,0,0.28)'); g.addColorStop(1, 'rgba(0,0,0,0.72)');
    c.fillStyle = g; c.fillRect(0, 0, w, h);

    bgCache[key] = cv;
    bgOrder.push(key);
    if (bgOrder.length > 14) { var old = bgOrder.shift(); delete bgCache[old]; }
    return cv;
  }

  /* =========================================================
     Dynamic atmospheric background layer
  ========================================================= */
  function drawBackground(ctx, w, h, theme, t, opt) {
    opt = opt || {};
    var th = themeOf(theme);
    var tr = ctx.getTransform ? ctx.getTransform() : null;
    var rs = tr && tr.a ? clamp(tr.a, 1, 2.5) : 1;
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    /* photoreal background layer (WebP) when loaded — otherwise the HD painterly vector background */
    var realBg = false;
    if (OMD.real && OMD.real.drawBg && OMD.real.drawBg(ctx, w, h, theme, t, opt)) {
      realBg = true;
    } else {
      var st = buildStaticBg(THEMES[theme] ? theme : 'cave', w, h, Math.round(rs * 4) / 4 || 1);
      ctx.drawImage(st, 0, 0, w, h);
    }

    var small = !!opt.small || h < 220;
    var cx = w / 2;
    var baseY = baseYOf(h);
    var prop = th.prop;
    var time = t || 0;

    /* volumetric god rays from the high arch window */
    if (!realBg) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var rayN = small ? 3 : 4;
      for (var r = 0; r < rayN; r++) {
        var rp = (r + 0.5) / rayN;
        var sway = Math.sin(time * 0.35 + r * 1.7) * w * 0.02;
        var topX = cx + (rp - 0.5) * w * 0.26;
        var botX = topX + (rp - 0.5) * w * 0.42 + sway;
        var topHalf = w * 0.016;
        var botHalf = w * 0.09;
        var grad = ctx.createLinearGradient(topX, h * 0.06, botX, baseY + (h - baseY) * 0.4);
        var a0 = (0.15 + 0.06 * Math.sin(time * 0.6 + r * 2.1));
        grad.addColorStop(0, hexA(th.window, 0.0));
        grad.addColorStop(0.16, hexA(th.window, a0));
        grad.addColorStop(0.7, hexA(th.window, a0 * 0.35));
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(topX - topHalf, h * 0.04); ctx.lineTo(topX + topHalf, h * 0.04);
        ctx.lineTo(botX + botHalf, baseY + (h - baseY) * 0.4); ctx.lineTo(botX - botHalf, baseY + (h - baseY) * 0.4);
        ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }

    /* torch flames + warm dynamic light */
    var torches = torchPositions(w, h);
    for (var ti = 0; ti < torches.length; ti++) {
      var tp = torches[ti];
      var ph = ti * 2.3;
      var flick = 0.82 + 0.16 * Math.sin(time * 9.5 + ph) + 0.07 * Math.sin(time * 21 + ph * 1.7) + 0.05 * Math.sin(time * 33.7 + ph);
      var fh = h * (small ? 0.085 : 0.068) * flick;
      var fw = w * (small ? 0.026 : 0.019) * (0.9 + 0.15 * flick);
      if (realBg) {
        /* photoreal bg: only a soft flickering warm light on top (no vector flame shapes) */
        drawGlow(ctx, tp.x, tp.y - fh * 0.4, w * 0.17 * flick, th.light, 0.22);
        drawGlow(ctx, tp.x, tp.y - fh * 0.2, w * 0.06 * flick, th.light, 0.28);
        continue;
      }
      drawGlow(ctx, tp.x, tp.y - fh * 0.55, w * 0.24 * flick, th.light, 0.55);
      drawGlow(ctx, tp.x, tp.y - fh * 0.3, w * 0.085 * flick, th.light, 0.75);
      // outer flame teardrop
      var swayX = Math.sin(time * 6.3 + ph) * fw * 0.32;
      var fg = ctx.createLinearGradient(0, tp.y, 0, tp.y - fh * 1.6);
      fg.addColorStop(0, hexA(th.flame[1], 0.15)); fg.addColorStop(0.35, th.flame[0]); fg.addColorStop(0.75, th.flame[1]); fg.addColorStop(1, hexA(th.flame[2], 0.85));
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(tp.x - fw, tp.y);
      ctx.bezierCurveTo(tp.x - fw * 1.55, tp.y - fh * 0.6, tp.x - fw * 0.5 + swayX * 0.4, tp.y - fh * 1.15, tp.x + swayX, tp.y - fh * 1.55);
      ctx.bezierCurveTo(tp.x + fw * 0.6 + swayX * 0.5, tp.y - fh * 1.1, tp.x + fw * 1.5, tp.y - fh * 0.55, tp.x + fw, tp.y);
      ctx.closePath(); ctx.fill();
      // bright core
      var cg = ctx.createLinearGradient(0, tp.y, 0, tp.y - fh);
      cg.addColorStop(0, hexA(th.flame[1], 0.1)); cg.addColorStop(0.4, th.flame[1]); cg.addColorStop(1, th.flame[2]);
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.moveTo(tp.x - fw * 0.45, tp.y - fh * 0.05);
      ctx.quadraticCurveTo(tp.x - fw * 0.6 + swayX * 0.3, tp.y - fh * 0.55, tp.x + swayX * 0.7, tp.y - fh * (0.9 + 0.12 * Math.sin(time * 14 + ph)));
      ctx.quadraticCurveTo(tp.x + fw * 0.65 + swayX * 0.3, tp.y - fh * 0.5, tp.x + fw * 0.45, tp.y - fh * 0.05);
      ctx.closePath(); ctx.fill();
      // flying sparks
      if (!small) {
        for (var sp = 0; sp < 3; sp++) {
          var sph = frac(time * (0.55 + sp * 0.17) + ti * 0.4 + sp * 0.31);
          if (sph < 0.92) {
            var spx = tp.x + Math.sin(time * 2.2 + sp * 2 + ti) * fw * 2.2 + (sph - 0.5) * w * 0.03;
            var spy = tp.y - fh * 1.1 - sph * h * 0.11;
            drawGlow(ctx, spx, spy, Math.max(2, w * 0.012 * (1.2 - sph)), th.flame[1], (1 - sph) * 0.85);
          }
        }
      }
    }

    /* drifting mist bands near the floor (baked bg: skipped — mist is pre-baked soft shading) */
    if (!realBg) {
      ctx.save();
      for (var fi = 0; fi < (small ? 1 : 2); fi++) {
        var fy = baseY - h * 0.03 + fi * h * 0.075;
        var fx = ((time * (9 + fi * 6) + fi * w * 0.6) % (w * 1.8)) - w * 0.4;
        var fgrad = ctx.createRadialGradient(fx, fy, 2, fx, fy, w * 0.62);
        fgrad.addColorStop(0, hexA(th.fog, 0.22)); fgrad.addColorStop(0.6, hexA(th.fog, 0.08)); fgrad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.save(); ctx.translate(fx, fy); ctx.scale(1, 0.24); ctx.translate(-fx, -fy);
        ctx.fillStyle = fgrad; ctx.beginPath(); ctx.arc(fx, fy, w * 0.62, 0, TAU); ctx.fill(); ctx.restore();
      }
      ctx.restore();
    }

    /* theme-specific animated details (baked real bg already carries its mood lighting) */
    if (!realBg && prop === 'lava') {
      var lg = ctx.createLinearGradient(0, h * 0.93, 0, h);
      lg.addColorStop(0, 'rgba(255,120,35,0)'); lg.addColorStop(1, 'rgba(255,190,80,' + (0.22 + 0.12 * Math.sin(time * 2.1)).toFixed(3) + ')');
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = lg; ctx.fillRect(0, h * 0.93, w, h * 0.07); ctx.restore();
      for (var bi = 0; bi < (realBg ? 0 : 5); bi++) {
        var bph = frac(time * (0.4 + bi * 0.11) + bi * 0.23);
        var bxx = w * (0.1 + hash(bi * 5.3) * 0.8), byy = h * 0.98 - bph * h * 0.08;
        drawGlow(ctx, bxx, byy, Math.max(2, w * 0.02 * (1 - bph)), '#ffd447', (1 - bph) * 0.8);
      }
    } else if (!realBg && prop === 'rune') {
      for (var rn = 0; rn < 3; rn++) {
        var rph = 0.55 + 0.45 * Math.sin(time * 1.4 + rn * 2.1);
        drawGlow(ctx, w * (0.2 + rn * 0.3), h * (0.26 + rn * 0.08), w * 0.06, th.accent, rph * 0.35);
      }
    } else if (!realBg && (prop === 'crystal' || prop === 'lantern' || prop === 'ice' || prop === 'event')) {
      for (var tw2 = 0; tw2 < 6; tw2++) {
        var twk = Math.abs(Math.sin(time * (1.1 + tw2 * 0.23) + tw2 * 1.9));
        if (twk > 0.82) {
          var twx = w * (0.08 + hash(tw2 * 3.3 + 5) * 0.84), twy = h * (0.06 + hash(tw2 * 7.1) * 0.52);
          var tsz = w * 0.014 * (0.6 + hash(tw2));
          var tal = (twk - 0.82) / 0.18;
          ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = tal;
          ctx.strokeStyle = th.ambCol; ctx.lineWidth = Math.max(1, w * 0.004); ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(twx - tsz, twy); ctx.lineTo(twx + tsz, twy); ctx.moveTo(twx, twy - tsz); ctx.lineTo(twx, twy + tsz); ctx.stroke();
          drawGlow(ctx, twx, twy, tsz * 2.4, th.ambCol, 0.8);
          ctx.restore();
        }
      }
    }

    /* ambient drifting particles (embers / dust motes / snow / wisps / spores / stars) — capped for mobile fps */
    var amb = th.ambient, col = th.ambCol;
    var n = small ? 9 : (realBg ? 14 : 20);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var pi = 0; pi < n; pi++) {
      var seed = pi * 3.77 + 1.3;
      var px, py, tw, rad;
      var speedK = 0.5 + hash(seed * 2.1);
      if (amb === 'snow') {
        px = frac(hash(seed) + Math.sin(time * 0.7 + pi) * 0.02 + time * 0.012 * speedK) * w;
        py = frac(hash(seed * 1.7) + time * 0.045 * speedK) * h;
        tw = 0.55 + 0.4 * Math.sin(time * 2 + pi);
        rad = (1.4 + hash(seed * 3.1) * 2.2) * (w / 390);
      } else if (amb === 'ember') {
        px = frac(hash(seed) + Math.sin(time * 1.1 + pi) * 0.025) * w;
        py = h - frac(hash(seed * 1.9) + time * 0.055 * speedK) * h;
        tw = 0.4 + 0.6 * Math.abs(Math.sin(time * 2.6 + pi * 1.3));
        rad = (1.6 + hash(seed * 2.7) * 2.4) * (w / 390);
      } else if (amb === 'star' || amb === 'sparkle') {
        px = hash(seed) * w; py = hash(seed * 1.4) * h * 0.62;
        tw = Math.max(0, Math.sin(time * (1.3 + hash(seed)) + pi * 1.7));
        rad = (1.3 + hash(seed * 1.3) * 2.2) * (w / 390);
      } else if (amb === 'wisp') {
        px = frac(hash(seed) + Math.sin(time * 0.35 + pi * 2) * 0.05) * w;
        py = h * (0.32 + hash(seed * 1.8) * 0.44 + Math.sin(time * 0.8 + pi) * 0.025);
        tw = 0.3 + 0.5 * Math.abs(Math.sin(time * 1.2 + pi));
        rad = (2.6 + hash(seed * 2.3) * 3.4) * (w / 390);
      } else if (amb === 'spore') {
        px = frac(hash(seed) + Math.sin(time * 0.55 + pi) * 0.04) * w;
        py = h * (0.3 + frac(hash(seed * 1.6) - time * 0.02 * speedK));
        tw = 0.3 + 0.5 * Math.abs(Math.sin(time * 1.8 + pi));
        rad = (1.5 + hash(seed * 1.9) * 2.2) * (w / 390);
      } else { // dust
        px = frac(hash(seed) + Math.sin(time * 0.5 + pi) * 0.03) * w;
        py = h - frac(hash(seed * 1.5) + time * 0.03 * speedK) * h;
        tw = 0.28 + 0.5 * Math.abs(Math.sin(time * 1.5 + pi));
        rad = (1.3 + hash(seed * 2.2) * 2.0) * (w / 390);
      }
      if (tw <= 0.02) continue;
      var finalR = rad * (amb === 'wisp' ? 3.2 : 2.4);
      ctx.globalAlpha = clamp(tw * 0.85, 0, 1);
      ctx.drawImage(glowSprite(col), px - finalR, py - finalR, finalR * 2, finalR * 2);
      if (amb === 'ember' || amb === 'sparkle' || amb === 'star') {
        ctx.globalAlpha = clamp(tw, 0, 1);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(px, py, Math.max(0.5, rad * 0.32), 0, TAU); ctx.fill();
      }
    }
    ctx.restore();
    ctx.restore();
  }

  /* Cinematic vignette — pre-baked once per size/resolution, then a single 1:1 blit */
  var vignetteCache = {};
  function drawVignette(ctx, w, h, strength) {
    var s = strength === undefined ? 1 : strength;
    var tr = ctx.getTransform ? ctx.getTransform() : null;
    var rs = tr && tr.a ? clamp(Math.round(tr.a * 2) / 2, 1, 2) : 1;
    var key = Math.round(w) + 'x' + Math.round(h) + '@' + rs + '#' + s;
    var cv = vignetteCache[key];
    if (!cv) {
      var cw = Math.max(1, Math.round(w * rs)), ch = Math.max(1, Math.round(h * rs));
      cv = makeCanvas(cw, ch);
      var c = cv.getContext('2d');
      var g = c.createRadialGradient(cw / 2, ch * 0.5, Math.min(cw, ch) * 0.36, cw / 2, ch * 0.52, Math.max(cw, ch) * 0.78);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.7, 'rgba(0,0,0,' + (0.2 * s).toFixed(3) + ')'); g.addColorStop(1, 'rgba(0,0,0,' + (0.6 * s).toFixed(3) + ')');
      c.fillStyle = g; c.fillRect(0, 0, cw, ch);
      if (Object.keys(vignetteCache).length > 12) vignetteCache = {};
      vignetteCache[key] = cv;
    }
    ctx.save();
    ctx.imageSmoothingQuality = 'low';
    ctx.drawImage(cv, 0, 0, w, h);
    ctx.restore();
  }

  /* =========================================================
     HD sprites (rendered smoothly from the vector art)
  ========================================================= */
  var HERO_S = 0.54;
  var HERO_AX = 47, HERO_AY = 84, HERO_W = 124, HERO_H = 98, HERO_RES = 3, HERO_NOMINAL = 54;
  var heroCache = {};
  var HERO_FRAMES = {
    idle: [{ mode: 'idle', t: 0 }, { mode: 'idle', t: 0.92 }],
    attack: [{ mode: 'attack', p: 0.08, t: 0.4 }, { mode: 'attack', p: 0.26, t: 0.4 }, { mode: 'attack', p: 0.48, t: 0.4 }, { mode: 'attack', p: 0.7, t: 0.4 }, { mode: 'attack', p: 0.9, t: 0.4 }],
    hurt: [{ mode: 'hurt', p: 0.35, t: 0.2 }],
    skill: [{ mode: 'skill', p: 0.45, t: 0.2 }]
  };

  /* Smooth contour + volumetric lighting applied to painted sprites (alpha-aware) */
  function finishSprite(tmp, RES, rimCol) {
    var cv = makeCanvas(tmp.width, tmp.height);
    var c = cv.getContext('2d');
    c.imageSmoothingEnabled = true;
    // soft dark contour halo (drawn behind)
    c.save();
    c.shadowColor = 'rgba(2,3,9,0.95)';
    c.shadowBlur = 5.5 * RES;
    c.drawImage(tmp, 0, 0);
    c.restore();
    c.drawImage(tmp, 0, 0);
    // volume lighting only over painted pixels
    c.globalCompositeOperation = 'source-atop';
    var g = c.createLinearGradient(0, 0, cv.width * 0.86, cv.height);
    g.addColorStop(0, 'rgba(255,255,255,0.22)');
    g.addColorStop(0.3, 'rgba(255,255,255,0.04)');
    g.addColorStop(0.56, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.34)');
    c.fillStyle = g; c.fillRect(0, 0, cv.width, cv.height);
    var g2 = c.createLinearGradient(0, cv.height * 0.68, 0, cv.height);
    g2.addColorStop(0, 'rgba(0,0,0,0)'); g2.addColorStop(1, 'rgba(0,0,0,0.3)');
    c.fillStyle = g2; c.fillRect(0, 0, cv.width, cv.height);
    if (rimCol) {
      var rg = c.createLinearGradient(0, 0, cv.width * 0.4, cv.height * 0.5);
      rg.addColorStop(0, hexA(rimCol, 0.3)); rg.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = rg; c.fillRect(0, 0, cv.width, cv.height);
    }
    c.globalCompositeOperation = 'source-over';
    return cv;
  }

  function getHeroSprite(mode, frame) {
    if (!HERO_FRAMES[mode]) mode = 'idle';
    var list = HERO_FRAMES[mode];
    frame = Math.max(0, Math.min(list.length - 1, frame | 0));
    /* photoreal cutout hero when loaded, HD vector fallback otherwise */
    if (OMD.real && OMD.real.heroSprite) {
      var rsp = OMD.real.heroSprite(mode, frame);
      if (rsp) return rsp;
    }
    var key = mode + ':' + frame;
    if (heroCache[key]) return heroCache[key];
    var tmp = makeCanvas(HERO_W * HERO_RES, HERO_H * HERO_RES);
    var sc = tmp.getContext('2d');
    sc.setTransform(HERO_RES, 0, 0, HERO_RES, 0, 0);
    sc.imageSmoothingEnabled = true;
    sc.translate(HERO_AX, HERO_AY);
    var f = list[frame];
    if (OMD.render && OMD.render.drawPlayer) OMD.render.drawPlayer(sc, 0, 0, HERO_S, f.t, { mode: f.mode, p: f.p });
    var cv = finishSprite(tmp, HERO_RES, '#9fd8ff');
    var sp = { canvas: cv, ax: HERO_AX, ay: HERO_AY, res: HERO_RES, nominalH: HERO_NOMINAL };
    heroCache[key] = sp;
    return sp;
  }

  var MONSTER_BUCKET = { normal: 0.60, elite: 0.72, midboss: 0.88, boss: 1.02 };
  var monsterCache = {};
  function monsterBaseColors(monsterId, evoTier) {
    var M = (OMD.DATA && OMD.DATA.MONSTERS && OMD.DATA.MONSTERS[monsterId]) || { c: ['#888888', '#444444', '#ffffff'] };
    if (evoTier && OMD.DATA.endlessTierByNumber) return OMD.DATA.endlessTierByNumber(evoTier).c;
    return M.c;
  }
  function monsterColors(monsterId, evoTier) {
    var c = monsterBaseColors(monsterId, evoTier);
    return [c[0], c[1], shade(c[0], 0.35), shade(c[1], -0.3), c[2], '#ffffff'];
  }
  function monsterNominalHeight(kind) {
    var b = MONSTER_BUCKET[kind] || MONSTER_BUCKET.normal;
    return 100 * b;
  }

  function getMonsterSprite(monsterId, kind, frame, evoTier) {
    if (!MONSTER_BUCKET[kind]) kind = 'normal';
    evoTier = Math.max(0, evoTier | 0);
    /* photoreal cutout monster when loaded, HD vector fallback otherwise */
    if (OMD.real && OMD.real.monsterSprite) {
      var rsp = OMD.real.monsterSprite(monsterId, kind, frame, evoTier);
      if (rsp) return rsp;
    }
    var key = monsterId + '|' + kind + '|' + frame + (evoTier ? '|e' + evoTier : '');
    if (monsterCache[key]) return monsterCache[key];
    var s = MONSTER_BUCKET[kind];
    var ext = 1, spread = 1;
    if (evoTier) {
      var tc = OMD.DATA.endlessTierByNumber(evoTier);
      ext = tc.spriteExtent || 1; spread = tc.spriteSpread || 1;
    }
    var W = Math.ceil(150 * s * spread) + 10;
    var H = Math.ceil(124 * s * ext) + 10;
    var ax = Math.round(W / 2);
    var ay = H - Math.round(8 * s) - 3;
    var RES = (W > 150 || H > 150) ? 2.5 : 3;
    var tmp = makeCanvas(W * RES, H * RES);
    var sc = tmp.getContext('2d');
    sc.setTransform(RES, 0, 0, RES, 0, 0);
    sc.imageSmoothingEnabled = true;
    sc.translate(ax, ay);
    var tt = frame === 1 ? 0.95 : 0.2;
    if (OMD.render && OMD.render.drawCreature) OMD.render.drawCreature(sc, monsterId, 0, 0, 100 * s, tt, { kind: 'normal', evoTier: evoTier });
    var cv;
    if (frame === 'flash') {
      // white silhouette preserving smooth alpha (hit-flash overlay)
      cv = makeCanvas(tmp.width, tmp.height);
      var fctx = cv.getContext('2d');
      fctx.drawImage(tmp, 0, 0);
      fctx.globalCompositeOperation = 'source-in';
      fctx.fillStyle = '#ffffff';
      fctx.fillRect(0, 0, cv.width, cv.height);
    } else {
      cv = finishSprite(tmp, RES, null);
    }
    var sp = { canvas: cv, ax: ax, ay: ay, res: RES, nominalH: 100 * s * ext };
    monsterCache[key] = sp;
    return sp;
  }

  /* Draw an HD sprite. x/y/scale are in the context's current (CSS px) units; scale = CSS px per nominal unit */
  function drawSprite(ctx, sp, x, y, scale, opt) {
    opt = opt || {};
    if (!sp || !sp.canvas) return;
    var res = sp.res || 1;
    var sc = scale === undefined ? 1 : scale;
    ctx.save();
    if (opt.alpha !== undefined) ctx.globalAlpha *= clamp(opt.alpha, 0, 1);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'low';
    var w = (sp.canvas.width / res) * sc;
    var h = (sp.canvas.height / res) * sc;
    if (opt.sx !== undefined || opt.sy !== undefined || opt.rot) {
      /* breathing / lean / lunge transform anchored at the sprite's feet (or pivotY above them) */
      ctx.translate(x, y);
      if (opt.rot) {
        if (opt.pivotY) {
          ctx.translate(0, -opt.pivotY * sc); ctx.rotate(opt.rot); ctx.translate(0, opt.pivotY * sc);
        } else ctx.rotate(opt.rot);
      }
      ctx.scale(opt.sx === undefined ? 1 : opt.sx, opt.sy === undefined ? 1 : opt.sy);
      ctx.drawImage(sp.canvas, -sp.ax * sc, -sp.ay * sc, w, h);
    } else {
      var dx = x - sp.ax * sc;
      var dy = y - sp.ay * sc;
      ctx.drawImage(sp.canvas, dx, dy, w, h);
    }
    ctx.restore();
  }

  /* =========================================================
     Typography
  ========================================================= */
  var measureCv = null;
  function measureCtx() {
    if (!measureCv) measureCv = makeCanvas(8, 8);
    return measureCv.getContext('2d');
  }
  function fontString(opt) {
    var size = opt.size || (opt.scale ? opt.scale * 12 : 13);
    var weight = opt.weight || 800;
    var fam = opt.font === 'body' ? FONT_BODY : FONT_DISPLAY;
    return weight + ' ' + size + 'px ' + fam;
  }
  function textWidth(str, opt) {
    if (typeof opt === 'number') opt = { size: opt };
    opt = opt || {};
    var m = measureCtx();
    m.font = fontString({ size: opt.size || (opt.scale ? opt.scale * 12 : 13), weight: opt.weight, font: opt.font });
    return m.measureText(String(str)).width;
  }
  /* Smooth warm serif text with gradient fill, dark outline and soft glow */
  function drawText(ctx, str, x, y, opt) {
    opt = opt || {};
    str = String(str);
    if (!str.length) return 0;
    var size = opt.size || (opt.scale ? opt.scale * 12 : 13);
    var weight = opt.weight || 800;
    var fam = opt.font === 'body' ? FONT_BODY : FONT_DISPLAY;
    var color = opt.color || '#ffffff';
    var outline = opt.outline === undefined ? 'rgba(6,5,12,0.92)' : opt.outline;
    var align = opt.align || 'center';
    var alpha = opt.alpha === undefined ? 1 : clamp(opt.alpha, 0, 1);
    ctx.save();
    ctx.font = weight + ' ' + size + 'px ' + fam;
    var tw = ctx.measureText(str).width;
    if (opt.maxWidth && tw > opt.maxWidth) {
      var k = opt.maxWidth / tw;
      size = Math.max(6, size * k);
      ctx.font = weight + ' ' + size + 'px ' + fam;
      tw = ctx.measureText(str).width;
    }
    var tx = align === 'center' ? x : align === 'right' ? x - tw : x;
    var cw = ctx.canvas ? ctx.canvas.width : 0;
    if (cw > 8 && opt.clamp !== false) {
      var tr = ctx.getTransform ? ctx.getTransform() : null;
      var scaleX = tr && tr.a ? tr.a : 1;
      var cssW = cw / scaleX;
      if (tx + tw > cssW - 4) tx = Math.max(4, cssW - 4 - tw);
      if (tx < 4) tx = 4;
    }
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    // soft glow via pre-baked glow sprite (ctx.shadowBlur stalls mobile GPU frame rate)
    if (opt.glow || opt.shadow) {
      var ga = clamp((opt.glow ? 0.5 : 0.3) * alpha, 0, 1);
      var gr = Math.max(tw * 0.62, size * 1.25) + (opt.glowBlur || 0) * 1.1;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = ctx.globalAlpha * ga;
      ctx.drawImage(glowSprite(opt.glowColor || color), tx + tw / 2 - gr, y - gr * 0.62, gr * 2, gr * 1.24);
      ctx.restore();
    }
    ctx.globalAlpha *= alpha;
    if (outline) {
      ctx.strokeStyle = outline;
      ctx.lineWidth = opt.outlineWidth || Math.max(2, size * 0.16);
      ctx.strokeText(str, tx, y);
    }
    // subtle vertical gradient for metallic sheen
    var g = ctx.createLinearGradient(0, y - size * 0.55, 0, y + size * 0.55);
    var base = parseColor(color);
    g.addColorStop(0, rgbaCss(mixRgb(base, [255, 255, 255], 0.6), 1));
    g.addColorStop(0.45, rgbaCss(base, 1));
    g.addColorStop(1, rgbaCss(shadeRgb(base, -0.28), 1));
    ctx.fillStyle = g;
    ctx.fillText(str, tx, y);
    ctx.restore();
    return tw;
  }

  /* =========================================================
     Timing gauge / parry gauge / combo HUD (CSS-pixel coordinates)
  ========================================================= */
  var gaugeBaseCache = {};
  var gaugeBaseOrder = [];
  /* Pre-baked static gauge layer (track + zone bands + ticks + shields) — one blit per frame */
  function gaugeBase(kind, GW, GH, stateKey, drawFn) {
    var res = gaugeRes();
    var key = kind + '|' + GW + '|' + GH + '|' + stateKey + '|' + res;
    var rec = gaugeBaseCache[key];
    if (rec) return rec;
    var PAD = 24;
    var w = GW + PAD * 2, h = GH + PAD * 2;
    var cv = makeCanvas(Math.ceil(w * res), Math.ceil(h * res));
    var c = cv.getContext('2d');
    c.setTransform(res, 0, 0, res, 0, 0);
    c.translate(PAD, PAD);
    drawFn(c);
    rec = { cv: cv, w: w, h: h, pad: PAD };
    gaugeBaseCache[key] = rec;
    gaugeBaseOrder.push(key);
    if (gaugeBaseOrder.length > 24) { var old = gaugeBaseOrder.shift(); delete gaugeBaseCache[old]; }
    return rec;
  }
  function gaugeRes() {
    var r = 1;
    try { r = Math.min(window.devicePixelRatio || 1, 1.5); } catch (e) {}
    return Math.round(clamp(r, 1, 1.5) * 2) / 2;
  }
  function glassTrack(ctx, x, y, w, h, frameCol, glowAmt) {
    ctx.save();
    // soft outer shadow (offset dark rim — no shadowBlur)
    rr(ctx, x - 3, y - 0.5, w + 6, h + 6, h / 2 + 3);
    ctx.fillStyle = 'rgba(0,0,0,0.32)'; ctx.fill();
    rr(ctx, x - 3, y - 3, w + 6, h + 6, h / 2 + 3);
    ctx.fillStyle = 'rgba(4,5,12,0.86)'; ctx.fill();
    // frame gradient stroke
    var fg = ctx.createLinearGradient(0, y - 3, 0, y + h + 3);
    fg.addColorStop(0, hexA('#ffffff', 0.55)); fg.addColorStop(0.5, frameCol); fg.addColorStop(1, hexA(frameCol, 0.5));
    rr(ctx, x - 3, y - 3, w + 6, h + 6, h / 2 + 3);
    ctx.strokeStyle = fg; ctx.lineWidth = 1.6; ctx.stroke();
    if (glowAmt > 0) { ctx.strokeStyle = hexA(frameCol, 0.34 * glowAmt); ctx.lineWidth = 5.5; ctx.stroke(); ctx.strokeStyle = fg; ctx.lineWidth = 1.6; ctx.stroke(); }
    // inner dark track
    rr(ctx, x, y, w, h, h / 2);
    var tg = ctx.createLinearGradient(0, y, 0, y + h);
    tg.addColorStop(0, 'rgba(8,10,22,0.96)'); tg.addColorStop(0.5, 'rgba(16,20,40,0.96)'); tg.addColorStop(1, 'rgba(8,10,22,0.96)');
    ctx.fillStyle = tg; ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.restore();
  }
  function zoneBand(ctx, x, y, w, h, colA, colB, alpha, glowing) {
    if (w <= 0) return;
    ctx.save();
    rr(ctx, x, y, w, h, h / 2);
    ctx.clip();
    var g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, hexA(colB, alpha)); g.addColorStop(0.5, hexA(colA, alpha)); g.addColorStop(1, hexA(colB, alpha));
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
    if (glowing) {
      var g2 = ctx.createLinearGradient(x, 0, x + w, 0);
      g2.addColorStop(0, 'rgba(255,255,255,0)'); g2.addColorStop(0.5, 'rgba(255,255,255,0.65)'); g2.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g2; ctx.fillRect(x, y + h * 0.18, w, h * 0.24);
    }
    ctx.restore();
  }

  function drawGauge(ctx, w, h, gauge, opt) {
    opt = opt || {};
    if (!gauge) return;
    var GW = Math.min(298, w - 40);
    var gx = (w - GW) / 2;
    var GH = 15;
    var gy = opt.top !== undefined ? opt.top : h - 46;
    var pHalf = (opt.perfectHalf !== undefined ? opt.perfectHalf : 0.055);
    var gHalf = (opt.goodHalf !== undefined ? opt.goodHalf : 0.17);
    var active = !!gauge.active;
    var result = gauge.result || null;
    var frameCol = result === 'PERFECT' ? '#ffd447' : result === 'GOOD' ? '#6fd8ff' : active ? '#9db4f0' : 'rgba(150,165,210,0.5)';
    var time = opt.time || 0;
    var inPerfect = active && gauge.pos >= 0.5 - pHalf && gauge.pos <= 0.5 + pHalf;

    var base = gaugeBase('atk', GW, GH, frameCol + '|' + (active ? 1 : 0) + '|' + (inPerfect ? 1 : 0), function (c) {
      glassTrack(c, 0, 0, GW, GH, frameCol, active ? 0.7 : 0);
      // GOOD zone
      var gx0 = (0.5 - gHalf) * GW, gx1 = (0.5 + gHalf) * GW;
      zoneBand(c, gx0, 1, gx1 - gx0, GH - 2, active ? '#3aa4e8' : '#2a4468', active ? '#1b5a9a' : '#16273f', active ? 0.85 : 0.6, false);
      // PERFECT core
      var px0 = (0.5 - pHalf) * GW, px1 = (0.5 + pHalf) * GW;
      zoneBand(c, px0, 0.5, px1 - px0, GH - 1, inPerfect ? '#fff7cf' : (active ? '#ffd447' : '#7a6428'), inPerfect ? '#ffe9a0' : (active ? '#ff9f1a' : '#4a3c18'), 1, true);
      // zone boundary ticks
      c.save();
      c.lineCap = 'round';
      [gx0, gx1].forEach(function (bx) { c.strokeStyle = 'rgba(200,235,255,0.85)'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(bx, -2); c.lineTo(bx, GH + 2); c.stroke(); });
      [px0, px1].forEach(function (bx) { c.strokeStyle = 'rgba(255,244,190,0.95)'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(bx, -2); c.lineTo(bx, GH + 2); c.stroke(); });
      // fine ticks
      c.strokeStyle = 'rgba(255,255,255,0.22)'; c.lineWidth = 1;
      for (var ti = 1; ti < 10; ti++) {
        if (ti === 5) continue;
        var txx = (ti / 10) * GW;
        c.beginPath(); c.moveTo(txx, GH - 4); c.lineTo(txx, GH - 1.5); c.stroke();
      }
      c.restore();
    });
    ctx.drawImage(base.cv, gx - base.pad, gy - base.pad, base.w, base.h);

    if (active) {
      var pxp = gx + gauge.pos * GW;
      ctx.save();
      // pointer glow (pre-baked glow sprite) + blade
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.75;
      ctx.drawImage(glowSprite(inPerfect ? '#ffffff' : '#9fe8ff'), pxp - 22, gy - 12, 44, GH + 28);
      ctx.restore();
      ctx.save();
      ctx.fillStyle = inPerfect ? '#ffffff' : '#e6fbff';
      rr(ctx, pxp - 1.8, gy - 6, 3.6, GH + 12, 1.8); ctx.fill();
      ctx.restore();
      // TAP! label above
      var blink = 0.62 + 0.38 * Math.sin(time * 12);
      drawText(ctx, 'TAP!', w / 2, gy - 15, { size: 14, color: inPerfect ? '#fff7cf' : '#a8f0ff', outline: 'rgba(4,12,24,0.92)', glow: true, glowBlur: inPerfect ? 14 : 8, alpha: blink, letterSpacing: 2 });
    } else if (result) {
      var rcol = result === 'PERFECT' ? '#ffd447' : result === 'GOOD' ? '#7fe3ff' : '#9aa3c0';
      var ra = clamp((gauge.resultT || 0.55) / 0.35, 0, 1);
      drawText(ctx, result + '!', w / 2, gy - 15, { size: result === 'PERFECT' ? 19 : 16, color: rcol, outline: 'rgba(4,6,14,0.95)', glow: true, glowBlur: 12, alpha: ra });
    }
  }

  function drawParryGauge(ctx, w, h, parry, opt) {
    opt = opt || {};
    if (!parry) return;
    var GW = Math.min(308, w - 36);
    var gx = (w - GW) / 2;
    var GH = 17;
    var gy = opt.top !== undefined ? opt.top : 64;
    var pHalf = (opt.perfectHalf !== undefined ? opt.perfectHalf : 0.07);
    var gHalf = (opt.guardHalf !== undefined ? opt.guardHalf : 0.22);
    var active = !!parry.active;
    var result = parry.result || null;
    var time = opt.time || 0;
    var pulse = active ? (0.72 + 0.28 * Math.sin(time * 18)) : 1;
    var frameCol = result === 'PARRY' ? '#ffd447' : result === 'GUARD' ? '#7fc8ff' : result === 'MISS' ? '#8b96c8' : active ? '#ff8a3d' : 'rgba(190,110,90,0.45)';
    var inPerfect = active && parry.pos >= 0.5 - pHalf && parry.pos <= 0.5 + pHalf;

    // red alarm halo behind the gauge when active
    if (active) drawGlow(ctx, w / 2, gy + GH / 2, GW * 0.62, '#ff3a2a', 0.16 * pulse);

    var gx0 = (0.5 - gHalf) * GW, gx1 = (0.5 + gHalf) * GW;
    var px0 = (0.5 - pHalf) * GW, px1 = (0.5 + pHalf) * GW;
    var base = gaugeBase('parry', GW, GH, frameCol + '|' + (active ? 1 : 0) + '|' + (inPerfect ? 1 : 0), function (c) {
      glassTrack(c, 0, 0, GW, GH, frameCol, active ? pulse : 0);
      // GUARD zone (orange/crimson)
      zoneBand(c, gx0, 1, gx1 - gx0, GH - 2, active ? '#e8622a' : '#5a2a1c', active ? '#a82c14' : '#3a1810', active ? 0.88 : 0.62, false);
      // PARRY! core (bright flame)
      zoneBand(c, px0, 0.5, px1 - px0, GH - 1, inPerfect ? '#ffffff' : (active ? '#ffe27a' : '#6e5a28'), inPerfect ? '#fff2b0' : (active ? '#ffbf2a' : '#3f3218'), 1, true);
      c.save();
      c.lineCap = 'round';
      [gx0, gx1].forEach(function (bx) { c.strokeStyle = 'rgba(255,220,190,0.85)'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(bx, -2); c.lineTo(bx, GH + 2); c.stroke(); });
      [px0, px1].forEach(function (bx) { c.strokeStyle = 'rgba(255,246,200,0.95)'; c.lineWidth = 1.8; c.beginPath(); c.moveTo(bx, -2); c.lineTo(bx, GH + 2); c.stroke(); });
      c.strokeStyle = 'rgba(255,220,200,0.25)'; c.lineWidth = 1;
      for (var ti = 1; ti < 10; ti++) {
        if (ti === 5) continue;
        var txx = (ti / 10) * GW;
        c.beginPath(); c.moveTo(txx, GH - 4); c.lineTo(txx, GH - 1.5); c.stroke();
      }
      c.restore();
      // shield emblems at both ends
      function miniShield(sx, sy, s, col) {
        c.save(); c.translate(sx, sy); c.scale(s, s);
        c.fillStyle = col; c.strokeStyle = 'rgba(40,10,6,0.9)'; c.lineWidth = 1.2;
        c.beginPath(); c.moveTo(0, -8); c.lineTo(7, -5.5); c.lineTo(7, 1); c.quadraticCurveTo(6, 6, 0, 9); c.quadraticCurveTo(-6, 6, -7, 1); c.lineTo(-7, -5.5); c.closePath();
        c.fill(); c.stroke();
        c.fillStyle = 'rgba(255,255,255,0.65)'; c.beginPath(); c.moveTo(0, -6); c.lineTo(3, -4.5); c.lineTo(0, 0); c.lineTo(-3, -4.5); c.closePath(); c.fill();
        c.restore();
      }
      miniShield(-15, GH / 2, 0.95, active ? '#ff8a4d' : '#8a5a4a');
      miniShield(GW + 15, GH / 2, 0.95, active ? '#ff8a4d' : '#8a5a4a');
    });
    ctx.drawImage(base.cv, gx - base.pad, gy - base.pad, base.w, base.h);

    // molten streaks inside guard zone (cheap animated lines)
    ctx.save();
    rr(ctx, gx + gx0, gy + 1, gx1 - gx0, GH - 2, GH / 2); ctx.clip();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = active ? 0.35 : 0.12;
    ctx.strokeStyle = '#ffcf6b'; ctx.lineWidth = 1.4; ctx.lineCap = 'round';
    var guardSpan = gx1 - gx0;
    for (var si = 0; si < 5; si++) {
      var sx = gx + gx0 + frac(time * (active ? 0.5 : 0.12) + si * 0.21) * guardSpan;
      ctx.beginPath(); ctx.moveTo(sx - 5, gy + GH - 4); ctx.lineTo(sx + 3, gy + 4); ctx.stroke();
    }
    ctx.restore();

    if (active) {
      var pxp = gx + parry.pos * GW;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.8;
      ctx.drawImage(glowSprite(inPerfect ? '#ffffff' : '#ff7a4d'), pxp - 24, gy - 14, 48, GH + 30);
      ctx.restore();
      ctx.save();
      ctx.fillStyle = inPerfect ? '#ffffff' : '#ffb08a';
      rr(ctx, pxp - 2, gy - 7, 4, GH + 14, 2); ctx.fill();
      ctx.restore();
      var blink = 0.55 + 0.45 * Math.sin(time * 15);
      drawText(ctx, 'PARRY!', w / 2, gy - 17, { size: 18, color: inPerfect ? '#fff6c0' : '#ff8a5a', outline: 'rgba(32,4,4,0.95)', glow: true, glowBlur: inPerfect ? 16 : 10, alpha: blink });
    } else if (result) {
      var rtxt = result === 'PARRY' ? 'PARRY!' : result === 'GUARD' ? 'GUARD' : 'MISS';
      var rcol = result === 'PARRY' ? '#ffd447' : result === 'GUARD' ? '#8fd4ff' : '#9aa3c0';
      var ra = clamp((parry.resultT || 0.6) / 0.35, 0, 1);
      drawText(ctx, rtxt, w / 2, gy - 17, { size: result === 'PARRY' ? 20 : 16, color: rcol, outline: 'rgba(12,4,8,0.95)', glow: true, glowBlur: 12, alpha: ra });
    }
  }

  /* Endless high-tier boss aura — luminous additive ring, motes, lightning / starlight / holy flame */
  function drawBossAura(ctx, cx, feetY, hpx, tierN, t) {
    if (!tierN || tierN < 3 || !OMD.DATA.endlessTierByNumber) return;
    var tier = OMD.DATA.endlessTierByNumber(tierN);
    var f = {};
    (tier.features || []).forEach(function (k) { f[k] = true; });
    var c = tier.c, g = c[2], a = c[0];
    var R = Math.max(14, hpx * 0.62);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    // ground aura radial glow
    drawGlow(ctx, cx, feetY - hpx * 0.05, R * 1.1, g, 0.32 + 0.08 * Math.sin(t * 2.2));
    // rotating magic ring on the ground plane
    ctx.save();
    ctx.translate(cx, feetY - hpx * 0.02);
    ctx.scale(1, 0.32);
    for (var ring = 0; ring < 2; ring++) {
      var rr2 = R * (0.86 + ring * 0.18);
      ctx.strokeStyle = hexA(ring === 0 ? g : a, 0.65);
      ctx.lineWidth = Math.max(1.5, (tierN >= 5 ? 3.2 : 2.4) - ring);
      ctx.setLineDash(ring === 0 ? [] : [R * 0.14, R * 0.09]);
      ctx.lineDashOffset = t * (ring ? -40 : 60);
      ctx.beginPath(); ctx.arc(0, 0, rr2, 0, TAU); ctx.stroke();
    }
    ctx.setLineDash([]);
    for (var i = 0; i < 8; i++) {
      var ang = t * 0.8 + i * (TAU / 8);
      drawGlow(ctx, Math.cos(ang) * R * 0.86, Math.sin(ang) * R * 0.86, 7, g, 0.9);
    }
    ctx.restore();
    // orbiting motes and feature particles rising around the body
    var n = tierN >= 5 ? 16 : 12;
    for (var k = 0; k < n; k++) {
      var ph = frac(t * (0.22 + (k % 4) * 0.06) + k * 0.37);
      var px = cx + Math.sin(k * 2.1 + t * 1.2) * hpx * 0.38 + (hash(k * 3.3) - 0.5) * hpx * 0.44;
      var py = feetY - ph * hpx * 1.18;
      var fade = Math.sin(ph * Math.PI) * 0.95;
      if (f.lightning && k % 3 === 0) {
        ctx.strokeStyle = 'rgba(255,250,210,' + (fade * 0.9).toFixed(3) + ')';
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(px, py - 8); ctx.lineTo(px + 4, py - 2); ctx.lineTo(px - 3, py + 1); ctx.lineTo(px + 2, py + 9); ctx.stroke();
      } else if (f.starlight && k % 2 === 0) {
        starPath(ctx, px, py, 5.5 * fade + 2, 0.42, 4, t * 2 + k);
        ctx.fillStyle = hexA(g, 0.9 * fade); ctx.fill();
        drawGlow(ctx, px, py, 12, '#ffffff', fade * 0.75);
      } else if (f.holyFlame) {
        // pre-baked flame teardrop sprite (was a gradient created per particle per frame)
        var fs = holyFlameSprite(g);
        ctx.globalAlpha = fade;
        ctx.drawImage(fs, px - 6, py - 15, 12, 24);
        ctx.globalAlpha = 1;
      } else {
        drawGlow(ctx, px, py, 9 * (0.5 + fade * 0.6), k % 2 ? g : a, fade * 0.9);
        ctx.fillStyle = 'rgba(255,255,255,' + (fade * 0.8).toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(px, py, 1.1, 0, TAU); ctx.fill();
      }
    }
    ctx.restore();
  }
  var flameSprites = {};
  function holyFlameSprite(col) {
    if (flameSprites[col]) return flameSprites[col];
    var cv = makeCanvas(24, 48), c = cv.getContext('2d');
    c.scale(2, 2);
    var fg = c.createLinearGradient(0, 16, 0, -4);
    fg.addColorStop(0, hexA(col, 0)); fg.addColorStop(0.5, 'rgba(255,255,255,0.92)'); fg.addColorStop(1, hexA(col, 0.2));
    c.fillStyle = fg;
    c.beginPath(); c.moveTo(3, 16); c.quadraticCurveTo(2, 6, 6, -4); c.quadraticCurveTo(10, 6, 9, 16); c.closePath(); c.fill();
    flameSprites[col] = cv;
    return cv;
  }

  function comboColor(combo) {
    if (combo >= 30) return '#7ffff4';
    if (combo >= 20) return '#ff6be0';
    if (combo >= 10) return '#ff6b7a';
    if (combo >= 5) return '#ffa04a';
    return '#ffd447';
  }

  function drawCombo(ctx, w, combo, opt) {
    opt = opt || {};
    if (!combo || combo < 2) return;
    var pop = opt.pop || 0;
    var col = comboColor(combo);
    var size = combo >= 10 ? 24 : 19;
    var y = 22 - pop * 4;
    var label = combo + ' COMBO';
    var tw = textWidth(label, { size: size });
    // backing glow
    drawGlow(ctx, w / 2, y, Math.max(tw * 0.8, 70), col, 0.18 + pop * 0.12);
    drawText(ctx, label, w / 2, y, { size: size + pop * 2, color: col, outline: 'rgba(12,6,18,0.95)', glow: true, glowBlur: 12 + pop * 8 });
    if (combo >= 5) {
      var fx = w / 2 - tw / 2 - 14;
      ctx.save(); ctx.translate(fx, y); ctx.scale(0.8, 0.8);
      starPath(ctx, 0, -1, 9, 0.45, 4, 0);
      ctx.fillStyle = '#ff9a3d'; ctx.fill();
      ctx.fillStyle = '#ffe9a0'; starPath(ctx, 0, -1, 4.2, 0.45, 4, 0); ctx.fill();
      ctx.restore();
    }
  }

  /* hint the browser to load the display serif as soon as possible (canvas text waits for it) */
  function warmFonts() {
    try {
      if (document.fonts && document.fonts.load) {
        document.fonts.load('800 24px "Cinzel"');
        document.fonts.load('700 24px "Cinzel"');
        document.fonts.load('600 24px "Cinzel"');
      }
    } catch (e) {}
  }
  warmFonts();

  OMD.hd = {
    HD: true,
    THEMES: THEMES,
    themeColors: themeColors,
    hexToRgb: hexToRgb,
    parseColor: parseColor,
    rgbCss: rgbCss,
    rgbaCss: rgbaCss,
    hexA: hexA,
    shadeRgb: shadeRgb,
    shade: shade,
    mixRgb: mixRgb,
    hash: hash,
    makeCanvas: makeCanvas,
    glowSprite: glowSprite,
    drawGlow: drawGlow,
    shadowSprite: shadowSprite,
    drawShadow: drawShadow,
    ghostSprite: ghostSprite,
    starPath: starPath,
    getHeroSprite: getHeroSprite,
    getMonsterSprite: getMonsterSprite,
    monsterNominalHeight: monsterNominalHeight,
    monsterColors: monsterColors,
    drawSprite: drawSprite,
    textWidth: textWidth,
    drawText: drawText,
    buildStaticBg: buildStaticBg,
    drawBackground: drawBackground,
    drawVignette: drawVignette,
    drawGauge: drawGauge,
    drawParryGauge: drawParryGauge,
    drawBossAura: drawBossAura,
    comboColor: comboColor,
    drawCombo: drawCombo,
    FONT_DISPLAY: FONT_DISPLAY,
    FONT_BODY: FONT_BODY
  };
})();
