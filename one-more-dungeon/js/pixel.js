/* ONE MORE DUNGEON — pixel art engine: art-resolution sprites (palette quantized + outlined),
   bitmap pixel font, hand-tuned pixel dungeon backgrounds, timing gauge / combo HUD drawing */
(function () {
  'use strict';
  window.OMD = window.OMD || {};

  /* =========================================================
     색상 유틸
  ========================================================= */
  function hexToRgb(hex) {
    if (!hex) return [0, 0, 0];
    if (hex[0] === '#') hex = hex.slice(1);
    if (hex.length === 3) hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
    var n = parseInt(hex, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function rgbCss(c) { return 'rgb(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ')'; }
  function rgbaCss(c, a) { return 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + a + ')'; }
  function shadeRgb(c, k) {
    if (k >= 0) return [Math.round(c[0] + (255 - c[0]) * k), Math.round(c[1] + (255 - c[1]) * k), Math.round(c[2] + (255 - c[2]) * k)];
    return [Math.round(c[0] * (1 + k)), Math.round(c[1] * (1 + k)), Math.round(c[2] * (1 + k))];
  }
  function mixRgb(a, b, t) { return [Math.round(a[0] + (b[0] - a[0]) * t), Math.round(a[1] + (b[1] - a[1]) * t), Math.round(a[2] + (b[2] - a[2]) * t)]; }
  function shade(hex, k) { return rgbCss(shadeRgb(hexToRgb(hex), k)); }
  function hash(n) { var x = Math.sin(n * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); }
  function makeCanvas(w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, w | 0); c.height = Math.max(1, h | 0);
    return c;
  }

  /* =========================================================
     팔레트 양자화 (도트 색상 제한 + 외곽선)
  ========================================================= */
  function makeQuantizer(palette) {
    var cache = {};
    return function (r, g, b) {
      var key = ((r >> 2) << 12) | ((g >> 2) << 6) | (b >> 2);
      var v = cache[key];
      if (v !== undefined) return v;
      var best = 0, bd = 1e15;
      for (var i = 0; i < palette.length; i++) {
        var p = palette[i];
        var dr = r - p[0], dg = g - p[1], db = b - p[2];
        var d = dr * dr * 0.30 + dg * dg * 0.59 + db * db * 0.11;
        if (d < bd) { bd = d; best = i; }
      }
      cache[key] = best;
      return best;
    };
  }

  /* 원본(안티앨리어싱된 벡터 드로잉)을 도트 해상도로 굳혀 팔레트 + 하드 알파 + 외곽선 적용 */
  function quantizeCanvas(src, paletteRgb, opt) {
    opt = opt || {};
    var w = src.width, h = src.height;
    var sctx = src.getContext('2d');
    var img = sctx.getImageData(0, 0, w, h);
    var d = img.data;
    var n = w * h;
    var opaque = new Uint8Array(n);
    var out = new Uint8ClampedArray(n * 4);
    var q = makeQuantizer(paletteRgb);
    var th = opt.alphaThreshold === undefined ? 110 : opt.alphaThreshold;
    var flat = opt.flatColor || null;
    for (var i = 0; i < n; i++) {
      var a = d[i * 4 + 3];
      if (a >= th) {
        opaque[i] = 1;
        var p;
        if (flat) p = flat;
        else {
          var idx = q(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]);
          p = paletteRgb[idx];
        }
        out[i * 4] = p[0]; out[i * 4 + 1] = p[1]; out[i * 4 + 2] = p[2]; out[i * 4 + 3] = 255;
      }
    }
    if (opt.outline) {
      var oc = opt.outline;
      for (var y = 0; y < h; y++) {
        for (var x = 0; x < w; x++) {
          var j = y * w + x;
          if (opaque[j]) continue;
          var near = (x > 0 && opaque[j - 1]) || (x < w - 1 && opaque[j + 1]) || (y > 0 && opaque[j - w]) || (y < h - 1 && opaque[j + w]);
          if (near) { out[j * 4] = oc[0]; out[j * 4 + 1] = oc[1]; out[j * 4 + 2] = oc[2]; out[j * 4 + 3] = 255; }
        }
      }
    }
    var cv = makeCanvas(w, h);
    var cctx = cv.getContext('2d');
    var outImg = cctx.createImageData(w, h);
    outImg.data.set(out);
    cctx.putImageData(outImg, 0, 0);
    return cv;
  }

  /* =========================================================
     스프라이트 (히어로 / 몬스터) — 다중 프레임
  ========================================================= */
  var OUTLINE = [10, 8, 18];
  var HERO_S = 0.54;           // 아트 해상도 기준 히어로 스케일 (약 54px 키)
  var HERO_AX = 42, HERO_AY = 76, HERO_W = 110, HERO_H = 84;
  var HERO_PALETTE_HEX = [
    '#070c16', '#0f1828', '#16223a', '#22304a', '#2e4a78', '#3a527c', '#4a6a9c', '#7a9cd0', '#b0d0f0',
    '#0a0812', '#2a0c1c', '#4a1630', '#7a2444', '#b84468', '#6a4a20', '#8a5a2a', '#b07a2a', '#ffcf6b', '#fff0b0',
    '#2a7ab8', '#4fa8ff', '#7fe3ff', '#d8f6ff', '#ffffff'
  ];
  var HERO_PALETTE = HERO_PALETTE_HEX.map(hexToRgb);
  var heroCache = {};

  var HERO_FRAMES = {
    idle: [{ mode: 'idle', t: 0 }, { mode: 'idle', t: 0.92 }],
    attack: [{ mode: 'attack', p: 0.08, t: 0.4 }, { mode: 'attack', p: 0.26, t: 0.4 }, { mode: 'attack', p: 0.48, t: 0.4 }, { mode: 'attack', p: 0.7, t: 0.4 }, { mode: 'attack', p: 0.9, t: 0.4 }],
    hurt: [{ mode: 'hurt', p: 0.35, t: 0.2 }],
    skill: [{ mode: 'skill', p: 0.45, t: 0.2 }]
  };

  function getHeroSprite(mode, frame) {
    if (!HERO_FRAMES[mode]) mode = 'idle';
    var list = HERO_FRAMES[mode];
    frame = Math.max(0, Math.min(list.length - 1, frame | 0));
    var key = mode + ':' + frame;
    if (heroCache[key]) return heroCache[key];
    var src = makeCanvas(HERO_W, HERO_H);
    var sc = src.getContext('2d');
    var f = list[frame];
    sc.save();
    sc.translate(HERO_AX, HERO_AY);
    OMD.render.drawPlayer(sc, 0, 0, HERO_S, f.t, { mode: f.mode, p: f.p });
    sc.restore();
    var cv = quantizeCanvas(src, HERO_PALETTE, { outline: OUTLINE, alphaThreshold: 120 });
    var sp = { canvas: cv, ax: HERO_AX, ay: HERO_AY };
    heroCache[key] = sp;
    return sp;
  }

  var MONSTER_BUCKET = { normal: 0.60, elite: 0.72, midboss: 0.88, boss: 1.02 };
  var monsterCache = {};

  function monsterBaseColors(monsterId, evoTier) {
    var M = OMD.DATA.MONSTERS[monsterId] || { c: ['#888888', '#444444', '#ffffff'] };
    if (evoTier && OMD.DATA.endlessTierByNumber) return OMD.DATA.endlessTierByNumber(evoTier).c;
    return M.c;
  }
  function monsterPaletteRgb(monsterId, evoTier) {
    var c = monsterBaseColors(monsterId, evoTier);
    var out = [];
    function add(hex, k) { out.push(shadeRgb(hexToRgb(hex), k)); }
    [-0.45, -0.22, 0, 0.2, 0.42].forEach(function (k) { add(c[0], k); });
    [-0.42, -0.16, 0.14, 0.36].forEach(function (k) { add(c[1], k); });
    [-0.28, 0, 0.42].forEach(function (k) { add(c[2], k); });
    out.push([255, 255, 255]);
    return out;
  }

  function monsterColors(monsterId, evoTier) {
    var c = monsterBaseColors(monsterId, evoTier);
    return [c[0], c[1], shade(c[0], 0.35), shade(c[1], -0.3), c[2], '#ffffff'];
  }

  /* kind: 'normal' | 'elite' | 'midboss' | 'boss' / frame: 0 | 1 | 'flash' / evoTier: 0(일반) 또는 무한 모드 보스 진화 티어 1~6 */
  function monsterNominalHeight(kind) {
    var b = MONSTER_BUCKET[kind] || MONSTER_BUCKET.normal;
    return 100 * b;
  }
  function getMonsterSprite(monsterId, kind, frame, evoTier) {
    if (!MONSTER_BUCKET[kind]) kind = 'normal';
    evoTier = Math.max(0, evoTier | 0);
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
    var src = makeCanvas(W, H);
    var sc = src.getContext('2d');
    sc.save();
    sc.translate(ax, ay);
    var tt = frame === 1 ? 0.95 : 0.2;
    OMD.render.drawCreature(sc, monsterId, 0, 0, 100 * s, tt, { kind: 'normal', evoTier: evoTier });
    sc.restore();
    var cv;
    if (frame === 'flash') {
      cv = quantizeCanvas(src, [[255, 255, 255]], { flatColor: [255, 255, 255], alphaThreshold: 120 });
    } else {
      cv = quantizeCanvas(src, monsterPaletteRgb(monsterId, evoTier), { outline: OUTLINE, alphaThreshold: 115 });
    }
    var sp = { canvas: cv, ax: ax, ay: ay, nominalH: 100 * s * ext };
    monsterCache[key] = sp;
    return sp;
  }

  /* 스프라이트 그리기 — ctx는 아트 픽셀 좌표계(정수) */
  function drawSprite(ctx, sp, x, y, scale, opt) {
    opt = opt || {};
    if (!sp || !sp.canvas) return;
    var sc = scale === undefined ? 1 : scale;
    ctx.save();
    if (opt.alpha !== undefined) ctx.globalAlpha *= Math.max(0, Math.min(1, opt.alpha));
    ctx.imageSmoothingEnabled = false;
    var w = Math.max(1, Math.round(sp.canvas.width * sc));
    var h = Math.max(1, Math.round(sp.canvas.height * sc));
    var dx = Math.round(x - sp.ax * sc);
    var dy = Math.round(y - sp.ay * sc);
    ctx.drawImage(sp.canvas, 0, 0, sp.canvas.width, sp.canvas.height, dx, dy, w, h);
    ctx.restore();
  }

  /* =========================================================
     5×7 비트맵 픽셀 폰트
  ========================================================= */
  var FONT = {
    'A': '.###./#...#/#...#/#####/#...#/#...#/#...#',
    'B': '####./#...#/#...#/####./#...#/#...#/####.',
    'C': '.###./#...#/#..../#..../#..../#...#/.###.',
    'D': '####./#...#/#...#/#...#/#...#/#...#/####.',
    'E': '#####/#..../#..../####./#..../#..../#####',
    'F': '#####/#..../#..../####./#..../#..../#....',
    'G': '.###./#...#/#..../#.###/#...#/#...#/.###.',
    'H': '#...#/#...#/#...#/#####/#...#/#...#/#...#',
    'I': '.###./..#../..#../..#../..#../..#../.###.',
    'J': '..###/...#./...#./...#./...#./#..#./.##..',
    'K': '#...#/#..#./#.#../##.../#.#../#..#./#...#',
    'L': '#..../#..../#..../#..../#..../#..../#####',
    'M': '#...#/##.##/#.#.#/#.#.#/#...#/#...#/#...#',
    'N': '#...#/##..#/#.#.#/#..##/#...#/#...#/#...#',
    'O': '.###./#...#/#...#/#...#/#...#/#...#/.###.',
    'P': '####./#...#/#...#/####./#..../#..../#....',
    'Q': '.###./#...#/#...#/#...#/#.#.#/#..#./.##.#',
    'R': '####./#...#/#...#/####./#.#../#..#./#...#',
    'S': '.####/#..../#..../.###./....#/....#/####.',
    'T': '#####/..#../..#../..#../..#../..#../..#..',
    'U': '#...#/#...#/#...#/#...#/#...#/#...#/.###.',
    'V': '#...#/#...#/#...#/#...#/#...#/.#.#./..#..',
    'W': '#...#/#...#/#...#/#.#.#/#.#.#/##.##/#...#',
    'X': '#...#/#...#/.#.#./..#../.#.#./#...#/#...#',
    'Y': '#...#/#...#/.#.#./..#../..#../..#../..#..',
    'Z': '#####/....#/...#./..#../.#.../#..../#####',
    '0': '.###./#...#/#..##/#.#.#/##..#/#...#/.###.',
    '1': '..#../.##../..#../..#../..#../..#../.###.',
    '2': '.###./#...#/....#/...#./..#../.#.../#####',
    '3': '####./....#/....#/.###./....#/....#/####.',
    '4': '...#./..##./.#.#./#..#./#####/...#./...#.',
    '5': '#####/#..../####./....#/....#/#...#/.###.',
    '6': '.###./#..../#..../####./#...#/#...#/.###.',
    '7': '#####/....#/...#./..#../.#.../.#.../.#...',
    '8': '.###./#...#/#...#/.###./#...#/#...#/.###.',
    '9': '.###./#...#/#...#/.####/....#/....#/.###.',
    '!': '..#../..#../..#../..#../..#../...../..#..',
    '+': '...../..#../..#../#####/..#../..#../.....',
    '-': '...../...../...../#####/...../...../.....',
    '.': '...../...../...../...../...../...../..#..',
    ',': '...../...../...../...../..#../..#../.#...',
    ':': '...../..#../..#../...../..#../..#../.....',
    '/': '....#/....#/...#./..#../.#.../#..../#....',
    '%': '##..#/##..#/...#./..#../.#.../#..##/#..##',
    '?': '.###./#...#/....#/...#./..#../...../..#..',
    '*': '...../#.#.#/.###./#####/.###./#.#.#/.....',
    '>': '#..../.#.../..#../...#./..#../.#.../#....',
    '<': '....#/...#./..#../.#.../..#../...#./....#',
    '=': '...../...../#####/...../#####/...../.....',
    '(': '...#./..#../.#.../.#.../.#.../..#../...#.',
    ')': '.#.../..#../...#./...#./...#./..#../.#...'
  };
  var GLYPHS = {};
  (function () {
    Object.keys(FONT).forEach(function (ch) {
      GLYPHS[ch] = FONT[ch].split('/');
    });
  })();

  function textWidth(str, scale) {
    var sc = scale || 1;
    str = String(str).toUpperCase();
    if (!str.length) return 0;
    return (str.length * 5 + (str.length - 1)) * sc;
  }

  /* ctx: 아트 픽셀 좌표계. opt: {scale, color, outline, align, alpha, shadow} */
  function drawText(ctx, str, x, y, opt) {
    opt = opt || {};
    str = String(str).toUpperCase();
    var sc = opt.scale || 1;
    if (opt.maxWidth) {
      while (sc > 1 && textWidth(str, sc) > opt.maxWidth) sc--;
    }
    var color = opt.color || '#ffffff';
    var outline = opt.outline === undefined ? '#000000' : opt.outline;
    var align = opt.align || 'center';
    var tw = textWidth(str, sc);
    var sx = align === 'center' ? Math.round(x - tw / 2) : align === 'right' ? Math.round(x - tw) : Math.round(x);
    // 화면 밖으로 나가지 않도록 가로 클램프
    var cw = ctx.canvas ? ctx.canvas.width : 0;
    if (cw > 8 && opt.clamp !== false) {
      if (sx + tw > cw - 3) sx = Math.max(2, cw - 3 - tw);
      if (sx < 2) sx = 2;
    }
    var sy = Math.round(y - (7 * sc) / 2);
    ctx.save();
    if (opt.alpha !== undefined) ctx.globalAlpha *= Math.max(0, Math.min(1, opt.alpha));
    ctx.imageSmoothingEnabled = false;
    var pass, i, ch, g, r, c;
    if (outline) {
      ctx.fillStyle = outline;
      var ox = 0, oy = 0;
      if (opt.shadow) { ox = sc; oy = sc; }
      var cx = sx + ox;
      for (i = 0; i < str.length; i++) {
        ch = str[i];
        if (ch === ' ') { cx += 6 * sc; continue; }
        g = GLYPHS[ch] || GLYPHS['?'];
        for (r = 0; r < 7; r++) {
          var row = g[r];
          for (c = 0; c < 5; c++) {
            if (row[c] === '#') ctx.fillRect(cx + c * sc - 1, sy + oy + r * sc - 1, sc + 2, sc + 2);
          }
        }
        cx += 6 * sc;
      }
    }
    ctx.fillStyle = color;
    var cx2 = sx;
    for (i = 0; i < str.length; i++) {
      ch = str[i];
      if (ch === ' ') { cx2 += 6 * sc; continue; }
      g = GLYPHS[ch] || GLYPHS['?'];
      for (r = 0; r < 7; r++) {
        var row2 = g[r];
        for (c = 0; c < 5; c++) {
          if (row2[c] === '#') ctx.fillRect(cx2 + c * sc, sy + r * sc, sc, sc);
        }
      }
      cx2 += 6 * sc;
    }
    ctx.restore();
    return tw;
  }

  /* =========================================================
     픽셀 배경 (던전 테마별) — 정적 레이어 캐시 + 동적 연출
  ========================================================= */
  var PX_THEMES = {
    cave: {
      wall: '#132738', wallAlt: '#17304a', wallHi: '#27506e', wallLo: '#0a1826', mortar: '#060d15',
      arch: '#050c14', archRim: '#2c5872', glow: '#1f8a78',
      floor: '#16303c', floorAlt: '#0e2029', floorHi: '#2a586c', floorLo: '#08141c',
      accent: '#7fd45a', ambient: 'dust', ambCol: '#8fe8c8', prop: 'stalactite',
      flame: ['#ff9a3d', '#ffd447', '#fff2b0'], torchGlow: '#ffb347'
    },
    grave: {
      wall: '#241a44', wallAlt: '#2c2154', wallHi: '#4a3a86', wallLo: '#140e2a', mortar: '#0a0718',
      arch: '#080514', archRim: '#6a54b8', glow: '#4a3a9a',
      floor: '#2a1f4a', floorAlt: '#1a1232', floorHi: '#54409a', floorLo: '#0e0920',
      accent: '#a88bff', ambient: 'wisp', ambCol: '#c8b4ff', prop: 'tomb',
      flame: ['#7a8aff', '#b4c8ff', '#ffffff'], torchGlow: '#8a9aff'
    },
    swamp: {
      wall: '#143626', wallAlt: '#1a4530', wallHi: '#2f7a52', wallLo: '#0a1f16', mortar: '#050f0b',
      arch: '#04100a', archRim: '#2f7a52', glow: '#1a7a4a',
      floor: '#173a28', floorAlt: '#0d261a', floorHi: '#2f7a52', floorLo: '#07150e',
      accent: '#6fe39a', ambient: 'spore', ambCol: '#b4ff8e', prop: 'vine',
      flame: ['#5aff9a', '#a8ffc8', '#e8ffe8'], torchGlow: '#6fe39a'
    },
    magma: {
      wall: '#3a1a12', wallAlt: '#452016', wallHi: '#7a3a22', wallLo: '#1e0c08', mortar: '#0f0604',
      arch: '#0d0403', archRim: '#a04a26', glow: '#c23a12',
      floor: '#3a1c12', floorAlt: '#28120c', floorHi: '#7a3a20', floorLo: '#140806',
      accent: '#ff8a4a', ambient: 'ember', ambCol: '#ffb347', prop: 'lava',
      flame: ['#ff7a2d', '#ffd447', '#fff2b0'], torchGlow: '#ff9a3d'
    },
    frost: {
      wall: '#1c3654', wallAlt: '#22406a', wallHi: '#4a7aa8', wallLo: '#102038', mortar: '#08121f',
      arch: '#060e1c', archRim: '#6aa4d0', glow: '#2a6a9a',
      floor: '#24446a', floorAlt: '#18304e', floorHi: '#6aa4d0', floorLo: '#0c1a2c',
      accent: '#9ad8ff', ambient: 'snow', ambCol: '#ffffff', prop: 'ice',
      flame: ['#6ac8ff', '#b4ecff', '#ffffff'], torchGlow: '#8fd4ff'
    },
    abyss: {
      wall: '#2a1038', wallAlt: '#34144a', wallHi: '#5c2a86', wallLo: '#150820', mortar: '#0a0410',
      arch: '#07020c', archRim: '#7a2ab0', glow: '#8a1a5a',
      floor: '#2a1438', floorAlt: '#1c0c26', floorHi: '#5c2a86', floorLo: '#100618',
      accent: '#ff4f6d', ambient: 'ember', ambCol: '#ff7ab4', prop: 'rune',
      flame: ['#ff3d7a', '#ff9ab4', '#ffe0e8'], torchGlow: '#ff4f6d'
    },
    weekly: {
      wall: '#3a2c12', wallAlt: '#46361a', wallHi: '#8a6a2a', wallLo: '#1e1608', mortar: '#0f0b04',
      arch: '#0c0803', archRim: '#b88a2a', glow: '#a0701a',
      floor: '#3a2c14', floorAlt: '#281e0e', floorHi: '#8a6a2a', floorLo: '#140f06',
      accent: '#ffd35a', ambient: 'sparkle', ambCol: '#ffe9a0', prop: 'banner',
      flame: ['#ffb347', '#ffe066', '#fff6d0'], torchGlow: '#ffd35a'
    },
    event: {
      wall: '#14344a', wallAlt: '#1a4058', wallHi: '#3a7a9a', wallLo: '#0a1e2c', mortar: '#050f18',
      arch: '#040c16', archRim: '#3a8aa8', glow: '#1a6a8a',
      floor: '#184058', floorAlt: '#102c3e', floorHi: '#3a8aa8', floorLo: '#081824',
      accent: '#7ffff4', ambient: 'star', ambCol: '#ffffff', prop: 'lantern',
      flame: ['#ffb347', '#ffe066', '#fff6d0'], torchGlow: '#ffe066'
    },
    altar: {
      wall: '#20143e', wallAlt: '#281a4c', wallHi: '#4a3a8a', wallLo: '#100a22', mortar: '#070412',
      arch: '#05030f', archRim: '#6a5ab8', glow: '#3a2a8a',
      floor: '#221846', floorAlt: '#161030', floorHi: '#4a3a8a', floorLo: '#0c0820',
      accent: '#c8a8ff', ambient: 'star', ambCol: '#ffffff', prop: 'crystal',
      flame: ['#b46bff', '#d8b4ff', '#ffffff'], torchGlow: '#c8a8ff'
    }
  };

  function themeColors(theme) {
    var th = PX_THEMES[theme] || PX_THEMES.cave;
    return {
      raw: th,
      wall: hexToRgb(th.wall), wallAlt: hexToRgb(th.wallAlt), wallHi: hexToRgb(th.wallHi), wallLo: hexToRgb(th.wallLo), mortar: hexToRgb(th.mortar),
      arch: hexToRgb(th.arch), archRim: hexToRgb(th.archRim), glow: hexToRgb(th.glow),
      floor: hexToRgb(th.floor), floorAlt: hexToRgb(th.floorAlt), floorHi: hexToRgb(th.floorHi), floorLo: hexToRgb(th.floorLo),
      accent: hexToRgb(th.accent), torchGlow: hexToRgb(th.torchGlow),
      flame: th.flame, ambient: th.ambient, ambCol: hexToRgb(th.ambCol), prop: th.prop,
      accentCss: th.accent
    };
  }

  function torchPositions(w, h) {
    var px1 = Math.round(w * 0.035), px2 = w - Math.round(w * 0.035) - 10;
    var ty = Math.round(h * 0.36);
    return [{ x: px1 + 5, y: ty }, { x: px2 + 5, y: ty, right: true }];
  }
  function baseYOf(h) { return Math.round(h * 0.76); }

  var bgCache = {};

  function buildStaticBg(themeKey, w, h) {
    var key = themeKey + '|' + w + '|' + h;
    if (bgCache[key]) return bgCache[key];
    var th = themeColors(themeKey);
    var cv = makeCanvas(w, h);
    var c = cv.getContext('2d');
    c.imageSmoothingEnabled = false;
    var baseY = baseYOf(h);
    var cx = Math.round(w / 2);
    var i, x, y, r;

    /* 1. 벽 전체 기본(모르타르) */
    c.fillStyle = rgbCss(th.mortar); c.fillRect(0, 0, w, h);

    /* 2. 벽돌 벽 (도트 베벨 + 하이라이트 + 균열) */
    var bh_ = 6, bw_ = 12;
    var wallShades = [th.wallLo, th.wall, th.wallAlt, th.wallHi];
    for (var row = 0; row * bh_ < baseY; row++) {
      y = row * bh_;
      var off = (row % 2) ? 6 : 0;
      for (var col = -1; col * bw_ < w + bw_; col++) {
        x = col * bw_ + off;
        r = hash(x * 13.1 + y * 7.7 + 3.1);
        var body = r < 0.42 ? th.wall : r < 0.8 ? th.wallAlt : th.wallLo;
        c.fillStyle = rgbCss(body);
        c.fillRect(x + 1, y + 1, bw_ - 1, bh_ - 1);
        c.fillStyle = rgbCss(mixRgb(body, th.wallHi, r > 0.8 ? 0.55 : 0.4));
        c.fillRect(x + 1, y + 1, bw_ - 2, 1);
        c.fillRect(x + 1, y + 1, 1, bh_ - 2);
        c.fillStyle = rgbCss(mixRgb(body, th.wallLo, 0.5));
        c.fillRect(x + 1, y + bh_ - 1, bw_ - 1, 1);
        c.fillRect(x + bw_ - 1, y + 1, 1, bh_ - 1);
        if (r > 0.9) { c.fillStyle = rgbCss(th.wallLo); c.fillRect(x + 4, y + 2, 1, 2); c.fillRect(x + 5, y + 4, 2, 1); }
      }
    }

    /* 3. 중앙 아치 개구부 (디더 그라데이션 빛 + 림 하이라이트) */
    var archTop = Math.round(h * 0.15);
    var archW = Math.round(w * 0.27);
    var archH = Math.round((baseY - archTop) * 0.36);
    for (y = archTop; y < baseY; y++) {
      var hw;
      if (y - archTop < archH) {
        var dy = (archH - (y - archTop)) / archH;
        hw = Math.round(archW * Math.sqrt(Math.max(0, 1 - dy * dy)));
      } else hw = archW;
      if (hw <= 0) continue;
      var gl = Math.pow(Math.max(0, (y - archTop) / (baseY - archTop)), 1.6);
      var band = mixRgb(th.arch, th.glow, gl * 0.55);
      var bandD = mixRgb(th.arch, th.glow, Math.max(0, gl * 0.55 - 0.12));
      var x0 = cx - hw, x1 = cx + hw;
      c.fillStyle = rgbCss(band);
      c.fillRect(x0, y, x1 - x0, 1);
      // 디더: 아래쪽으로 갈수록 밝은 띠가 체커로 섞임
      c.fillStyle = rgbCss(bandD);
      for (x = x0; x < x1; x++) {
        if (((x + y) & 1) === 0) c.fillRect(x, y, 1, 1);
      }
      // 아치 림 (돌 테두리)
      c.fillStyle = rgbCss(th.archRim);
      c.fillRect(x0 - 2, y, 2, 1); c.fillRect(x1, y, 2, 1);
      c.fillStyle = rgbCss(mixRgb(th.archRim, th.wallHi, 0.5));
      c.fillRect(x0 - 3, y, 1, 1); c.fillRect(x1 + 2, y, 1, 1);
    }

    /* 4. 벽의 작은 창문 (아치형, 네 가지 색 유리) */
    function windowAt(wx, wy, ww, wh) {
      for (var yy = 0; yy < wh; yy++) {
        var half = ww / 2;
        if (yy < ww / 2) { var d = (ww / 2 - yy) / (ww / 2); half = Math.round((ww / 2) * Math.sqrt(Math.max(0, 1 - d * d))); }
        if (half <= 0) continue;
        for (var xx = -half; xx < half; xx++) {
          var glass = ((xx + 8) % 4 === 0 || yy % 4 === 0) ? th.arch : mixRgb(th.archRim, th.glow, 0.55 + 0.25 * hash(xx * 3 + yy));
          c.fillStyle = rgbCss(mixRgb(glass, th.wallHi, 0.35));
          c.fillRect(wx + xx, wy + yy, 1, 1);
        }
      }
      c.fillStyle = rgbCss(th.wallLo);
      c.fillRect(wx - 1, wy, 1, wh); c.fillRect(wx, wy, 1, wh); c.fillRect(wx - Math.round(ww / 2) - 1, wy + wh - 1, ww + 2, 1);
    }
    windowAt(Math.round(w * 0.255), Math.round(h * 0.17), 8, 16);
    windowAt(Math.round(w * 0.745), Math.round(h * 0.19), 8, 14);

    /* 5. 기둥 + 횃불 받침 */
    function pillar(px) {
      var top = Math.round(h * 0.03), bot = baseY;
      c.fillStyle = rgbCss(th.wallAlt); c.fillRect(px, top, 10, bot - top);
      c.fillStyle = rgbCss(th.wallHi); c.fillRect(px, top, 1, bot - top); c.fillRect(px + 1, top, 1, bot - top);
      c.fillStyle = rgbCss(th.wallLo); c.fillRect(px + 8, top, 2, bot - top);
      c.fillStyle = rgbCss(th.mortar);
      for (var yy = top + 10; yy < bot; yy += 12) c.fillRect(px, yy, 10, 1);
      // 머리 / 받침 블록
      c.fillStyle = rgbCss(th.wallHi); c.fillRect(px - 2, top, 14, 4);
      c.fillStyle = rgbCss(th.wallLo); c.fillRect(px - 2, top + 4, 14, 1);
      c.fillStyle = rgbCss(th.wallHi); c.fillRect(px - 2, bot - 4, 14, 4);
      c.fillStyle = rgbCss(th.wallLo); c.fillRect(px - 2, bot - 5, 14, 1);
    }
    pillar(Math.round(w * 0.035));
    pillar(w - Math.round(w * 0.035) - 10);

    var torches = torchPositions(w, h);
    torches.forEach(function (tp) {
      // 횃불 받침 + 불꽃 halo(디더)
      c.fillStyle = rgbCss(mixRgb(th.wallLo, [0, 0, 0], 0.3));
      c.fillRect(tp.x - 1, tp.y, 3, 6);
      c.fillStyle = rgbCss(th.floorHi); c.fillRect(tp.x - 3, tp.y - 2, 7, 2);
      c.fillStyle = rgbCss(th.wallLo); c.fillRect(tp.x - 3, tp.y, 7, 1);
      for (var gy2 = -16; gy2 <= 8; gy2 += 2) {
        for (var gx2 = -14; gx2 <= 14; gx2 += 2) {
          if (gx2 * gx2 * 0.7 + gy2 * gy2 < 130 && (((gx2 >> 1) + (gy2 >> 1)) & 1) === 0) {
            c.fillStyle = rgbaCss(th.torchGlow, 0.10);
            c.fillRect(tp.x + gx2, tp.y - 6 + gy2, 2, 2);
          }
        }
      }
    });

    /* 6. 테마별 벽 장식 */
    var prop = th.prop;
    if (prop === 'stalactite') {
      for (i = 0; i < 9; i++) {
        var sx = Math.round(w * (0.06 + i * 0.115) + hash(i * 7.1) * 6);
        var sl = 6 + Math.floor(hash(i * 3.3 + 2) * 15);
        for (var sd = 0; sd < sl; sd++) {
          var shw = Math.round((1 - sd / sl) * 2.6);
          c.fillStyle = rgbCss(sd < 2 ? th.wallHi : sd > sl * 0.6 ? th.wall : th.wallAlt);
          c.fillRect(sx - shw, sd, shw * 2 + 1, 1);
        }
      }
      // 벽 밑 동굴 이끼/버섯
      for (i = 0; i < 20; i++) {
        var mx = Math.floor(hash(i * 5.7 + 9) * w);
        c.fillStyle = rgbCss(i % 3 === 0 ? th.accent : mixRgb(th.accent, th.wallHi, 0.45));
        c.fillRect(mx, baseY - 1 - Math.floor(hash(i * 2.1) * 3), 2, 2);
      }
    } else if (prop === 'tomb') {
      // 묘비 실루엣
      [0.17, 0.30, 0.70, 0.83].forEach(function (fx, k) {
        var tx = Math.round(w * fx);
        var tw = 9, thh = 13 + (k % 2) * 3;
        var top = baseY - thh;
        c.fillStyle = rgbCss(th.wallLo); c.fillRect(tx - 1, top - 1, tw + 2, thh + 1);
        c.fillStyle = rgbCss(mixRgb(th.wallAlt, th.wallHi, 0.4)); c.fillRect(tx, top + 2, tw, thh - 2);
        c.fillRect(tx + 2, top, tw - 4, 2);
        c.fillStyle = rgbCss(th.wallHi); c.fillRect(tx, top + 2, 1, thh - 2);
        c.fillStyle = rgbCss(th.arch);
        c.fillRect(tx + 4, top + 4, 1, 6); c.fillRect(tx + 2, top + 6, 5, 1);
      });
      // 떠도는 촛불 점
      for (i = 0; i < 10; i++) {
        c.fillStyle = rgbaCss(th.accent, 0.75);
        c.fillRect(Math.floor(hash(i * 4.3 + 1) * w), Math.round(h * (0.34 + hash(i * 8.7) * 0.36)), 1, 1);
      }
    } else if (prop === 'vine') {
      for (i = 0; i < 7; i++) {
        var vx = Math.round(w * (0.08 + i * 0.14) + hash(i * 6.1) * 5);
        var vl = Math.round(h * (0.12 + hash(i * 2.7) * 0.2));
        for (var vy = 0; vy < vl; vy++) {
          var vx2 = vx + Math.round(Math.sin(vy * 0.22 + i) * 1.6);
          c.fillStyle = rgbCss(vy % 5 === 0 ? th.wallHi : mixRgb(th.accent, th.wallLo, 0.45));
          c.fillRect(vx2, vy, 1, 1);
          if (vy % 6 === 3) { c.fillRect(vx2 + 1, vy, 2, 1); c.fillRect(vx2 - 2, vy + 1, 2, 1); }
        }
      }
      for (i = 0; i < 16; i++) {
        c.fillStyle = rgbCss(mixRgb(th.accent, th.wallHi, 0.3));
        c.fillRect(Math.floor(hash(i * 3.9 + 3) * w), baseY - 1 - Math.floor(hash(i * 1.3) * 2), 2, 1);
      }
    } else if (prop === 'lava') {
      // 벽 균열에서 흐르는 용암
      for (i = 0; i < 4; i++) {
        var lx = Math.round(w * (0.14 + i * 0.24) + hash(i * 5.1) * 4);
        var ly = Math.round(h * (0.1 + hash(i) * 0.15));
        for (var step = 0; step < 26; step++) {
          lx += Math.round((hash(i * 11 + step) - 0.5) * 4);
          ly += 2;
          if (ly > baseY - 2) break;
          c.fillStyle = rgbCss(step % 3 === 0 ? [255, 212, 71] : i % 2 ? [255, 122, 45] : [200, 60, 22]);
          c.fillRect(lx, ly, 2, 2);
          c.fillStyle = rgbCss(mixRgb(th.wallLo, [0, 0, 0], 0.2));
          c.fillRect(lx + 2, ly + 1, 1, 1);
        }
      }
      // 벽 아래쪽 붉은 반사(디더)
      for (y = baseY - 10; y < baseY; y++) {
        for (x = 0; x < w; x++) {
          if (((x + y) & 1) === 0 && hash(x * 0.7 + y * 1.3) > 0.35) {
            c.fillStyle = rgbaCss([255, 110, 40], 0.18 + (y - (baseY - 10)) * 0.025);
            c.fillRect(x, y, 1, 1);
          }
        }
      }
    } else if (prop === 'ice') {
      for (i = 0; i < 11; i++) {
        var ix = Math.round(w * (0.05 + i * 0.095) + hash(i * 5.3) * 4);
        var il = 5 + Math.floor(hash(i * 2.9 + 4) * 12);
        for (var idd = 0; idd < il; idd++) {
          var ihw = Math.round((1 - idd / il) * 2.2);
          c.fillStyle = rgbCss(idd > il * 0.6 ? [255, 255, 255] : rgb2(th.archRim, 0.35));
          c.fillRect(ix - ihw, idd, ihw * 2 + 1, 1);
        }
      }
      for (i = 0; i < 14; i++) {
        var fx2 = Math.floor(hash(i * 7.3 + 2) * w);
        c.fillStyle = rgbaCss([216, 246, 255], 0.5 + hash(i) * 0.3);
        c.fillRect(fx2, Math.round(h * (0.3 + hash(i * 3.3) * 0.42)), 1 + (i % 2), 1);
      }
    } else if (prop === 'rune') {
      var runeRows = ['#.#.#/#.#.#/#####/..#../..#../.#.#./#...#', '.##./#..#/#..#/#.#./#..#/#..#/.##.', '#...#/.#.#./..#../.#.#./#...#/..#../.###.'];
      for (i = 0; i < 6; i++) {
        var rx = Math.round(w * (0.1 + (i % 3) * 0.36) + hash(i * 3.1) * 6);
        var ry = Math.round(h * (0.28 + Math.floor(i / 3) * 0.22) + hash(i * 7.7) * 8);
        var glyph = runeRows[i % runeRows.length].split('/');
        for (var rr2 = 0; rr2 < 7; rr2++) for (var cc2 = 0; cc2 < 5; cc2++) {
          if (glyph[rr2][cc2] === '#') {
            c.fillStyle = rgbCss(mixRgb(th.accent, th.wallLo, 0.25));
            c.fillRect(rx + cc2 * 2, ry + rr2 * 2, 2, 2);
            if ((rr2 + cc2) % 2 === 0) { c.fillStyle = rgbCss(shadeRgb(th.accent, 0.45)); c.fillRect(rx + cc2 * 2, ry + rr2 * 2, 1, 1); }
          }
        }
      }
    } else if (prop === 'banner') {
      [0.14, 0.5, 0.86].forEach(function (fx, k) {
        var bx = Math.round(w * fx) - (k === 1 ? 0 : 0);
        var bl = Math.round(h * (k === 1 ? 0.3 : 0.22));
        var bw2 = 10;
        c.fillStyle = rgbCss(th.wallLo); c.fillRect(bx - bw2 / 2 - 1, 0, bw2 + 2, bl + 1);
        c.fillStyle = rgbCss(mixRgb(th.accent, [90, 60, 10], 0.45)); c.fillRect(bx - bw2 / 2, 0, bw2, bl);
        c.fillStyle = rgbCss(mixRgb(th.accent, th.wallHi, 0.2)); c.fillRect(bx - bw2 / 2, 0, 2, bl);
        c.fillStyle = rgbCss(mixRgb(th.accent, [60, 40, 8], 0.6)); c.fillRect(bx + bw2 / 2 - 2, 0, 2, bl);
        c.fillStyle = rgbCss(th.wallHi); c.fillRect(bx - bw2 / 2, 0, bw2, 2);
        // 엠블럼 다이아
        c.fillStyle = rgbCss(th.arch);
        for (var dd = -3; dd <= 3; dd++) c.fillRect(bx + dd, Math.round(bl * 0.45) - (3 - Math.abs(dd)), 1, (3 - Math.abs(dd)) * 2 + 1);
        for (var fr = 0; fr < bw2; fr += 2) { c.fillStyle = rgbCss(th.wallLo); c.fillRect(bx - bw2 / 2 + fr, bl, 1, 2); }
      });
    } else if (prop === 'lantern') {
      [0.12, 0.3, 0.7, 0.88].forEach(function (fx, k) {
        var lx = Math.round(w * fx);
        var ly = 10 + (k % 2) * 6;
        c.fillStyle = rgbCss(th.wallLo); c.fillRect(lx, 0, 1, ly);
        c.fillStyle = rgbCss(mixRgb(th.wallLo, [0, 0, 0], 0.2)); c.fillRect(lx - 3, ly - 1, 7, 1);
        c.fillStyle = rgbCss([255, 200, 90]); c.fillRect(lx - 2, ly, 5, 5);
        c.fillStyle = rgbCss([255, 240, 180]); c.fillRect(lx - 1, ly + 1, 3, 3);
        c.fillStyle = rgbCss(th.wallLo); c.fillRect(lx - 2, ly + 5, 5, 1);
      });
      // 아치 안 별빛
      for (i = 0; i < 26; i++) {
        c.fillStyle = rgbaCss([255, 255, 255], 0.35 + hash(i * 3.7) * 0.5);
        c.fillRect(Math.floor(hash(i * 9.1) * w), Math.round(h * 0.2 + hash(i * 2.3) * 0.36), 1, 1);
      }
    } else if (prop === 'crystal') {
      [[0.16, 0.30], [0.26, 0.5], [0.74, 0.32], [0.84, 0.52], [0.5, 0.22]].forEach(function (pt, k) {
        var cxx = Math.round(w * pt[0]), cyy = Math.round(h * pt[1]);
        var sz = 5 + (k % 2) * 2;
        c.fillStyle = rgbCss(mixRgb(th.accent, th.wallLo, 0.25));
        for (var q = -sz; q <= sz; q++) c.fillRect(cxx + q, cyy - (sz - Math.abs(q)) * 0.6, 1, 1 + Math.abs(sz - Math.abs(q)) * 1.2);
        c.fillStyle = rgbCss(shadeRgb(th.accent, 0.55)); c.fillRect(cxx - 1, cyy - 2, 2, 3);
      });
    }

    /* 7. 바닥 (원근 타일) */
    var fy = baseY;
    var rowH = 4, rowIdx = 0;
    while (fy < h) {
      var rh = Math.min(rowH, h - fy);
      var tiles = 9 + rowIdx * 2;
      var tw = Math.ceil(w / tiles);
      var toff = (rowIdx % 2) ? Math.floor(tw / 2) : 0;
      for (x = -tw + toff; x < w; x += tw) {
        r = hash(x * 3.7 + fy * 1.9 + 17);
        var fcol = r < 0.5 ? th.floor : r < 0.85 ? th.floorAlt : mixRgb(th.floor, th.floorHi, 0.25);
        var xa = Math.max(0, x), xb = Math.min(w, x + tw - 1);
        if (xb <= xa) continue;
        c.fillStyle = rgbCss(fcol);
        c.fillRect(xa, fy, xb - xa, Math.max(1, rh - 1));
        c.fillStyle = rgbCss(mixRgb(fcol, th.floorHi, 0.65));
        c.fillRect(xa, fy, xb - xa, 1);
        c.fillStyle = rgbCss(th.floorLo);
        c.fillRect(xa, fy + rh - 1, xb - xa, 1);
        if (x >= 0) c.fillRect(x, fy, 1, rh - 1);
      }
      fy += rowH;
      rowH = Math.min(14, Math.ceil(rowH * 1.34));
      rowIdx++;
    }
    // 지평선
    c.fillStyle = rgbCss(th.floorLo); c.fillRect(0, baseY - 1, w, 1);
    c.fillStyle = rgbaCss(th.accent, 0.55);
    for (x = 0; x < w; x += 2) if ((x >> 1) % 2 === 0) c.fillRect(x, baseY, 2, 1);

    /* 8. 바닥 마법진 (도트 타원 링) */
    var mcx = cx, mcy = baseY + Math.round((h - baseY) * 0.62);
    var mrx = Math.round(w * 0.30), mry = Math.max(3, Math.round((h - baseY) * 0.30));
    function pixelRing(rx, ry, css, alpha) {
      c.fillStyle = rgbaCss(th.accent, alpha);
      c.strokeStyle = rgbaCss(th.accent, alpha);
      var steps = 220;
      for (var s2 = 0; s2 < steps; s2++) {
        var ang = (s2 / steps) * Math.PI * 2;
        c.fillRect(Math.round(mcx + Math.cos(ang) * rx), Math.round(mcy + Math.sin(ang) * ry), 1, 1);
      }
    }
    pixelRing(mrx, mry, th.accent, 0.55);
    pixelRing(Math.round(mrx * 0.72), Math.round(mry * 0.72), th.accent, 0.4);
    pixelRing(Math.round(mrx * 0.4), Math.round(mry * 0.4), th.accent, 0.3);
    // 마법진 별점
    for (i = 0; i < 6; i++) {
      var sa = (i / 6) * Math.PI * 2 + 0.5;
      c.fillStyle = rgbCss(shadeRgb(th.accent, 0.5));
      c.fillRect(Math.round(mcx + Math.cos(sa) * mrx * 0.86), Math.round(mcy + Math.sin(sa) * mry * 0.86), 1, 1);
    }

    /* 9. 테마별 바닥 앞쪽 요소 */
    if (prop === 'lava') {
      // 앞쪽 용암 웅덩이
      for (y = h - 9; y < h; y++) {
        var lv = (y - (h - 9)) / 9;
        c.fillStyle = rgbCss(mixRgb([120, 36, 16], [255, 150, 50], lv * 0.8));
        c.fillRect(0, y, w, 1);
      }
      for (x = 0; x < w; x += 3) {
        if (hash(x * 1.7) > 0.5) { c.fillStyle = rgbCss([255, 212, 71]); c.fillRect(x, h - 3 - Math.floor(hash(x) * 3), 2, 1); }
      }
    } else if (prop === 'ice') {
      for (i = 0; i < 8; i++) {
        var ix2 = Math.round(w * (0.08 + i * 0.12));
        c.fillStyle = rgbaCss([216, 246, 255], 0.5);
        c.fillRect(ix2, h - 6 - (i % 3) * 2, 3 + (i % 4), 1);
        c.fillRect(ix2 + 4, h - 8 - (i % 3) * 2, 2, 1);
      }
    } else if (prop === 'swamp') {
      for (i = 0; i < 4; i++) {
        var px3 = Math.round(w * (0.1 + i * 0.25));
        c.fillStyle = rgbaCss([60, 200, 120], 0.28);
        c.fillRect(px3, h - 7, 14, 2); c.fillRect(px3 + 2, h - 8, 10, 1);
      }
    }

    bgCache[key] = cv;
    return cv;
  }
  function rgb2(c, k) { return shadeRgb(c, k); }

  /* 동적 레이어 포함 배경 그리기. ctx는 아트 픽셀 좌표계 */
  function drawBackground(ctx, w, h, theme, t, opt) {
    opt = opt || {};
    theme = PX_THEMES[theme] ? theme : 'cave';
    var th = themeColors(theme);
    var st = buildStaticBg(theme, w, h);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(st, 0, 0);

    /* 횃불 불꽃 (3프레임) */
    var torches = torchPositions(w, h);
    for (var ti = 0; ti < torches.length; ti++) {
      var tp = torches[ti];
      var fr = Math.floor(t * 9 + ti * 1.6) % 3;
      if (fr < 0) fr += 3;
      var fx = tp.x + (fr === 0 ? -1 : fr === 2 ? 1 : 0);
      ctx.fillStyle = th.flame[0];
      ctx.fillRect(tp.x - 2, tp.y - 5, 5, 3);
      ctx.fillStyle = th.flame[1];
      ctx.fillRect(fx - 1, tp.y - 7, 3, 3);
      ctx.fillStyle = th.flame[2];
      ctx.fillRect(fx + (fr === 1 ? 1 : 0) - 1 + 1, tp.y - 9 + (fr === 2 ? 1 : 0), 1, 2);
      // 불티
      if (fr === 1) { ctx.fillStyle = th.flame[1]; ctx.fillRect(tp.x + 3, tp.y - 11, 1, 1); }
      if (fr === 2) { ctx.fillStyle = th.flame[0]; ctx.fillRect(tp.x - 4, tp.y - 12, 1, 1); }
    }

    /* 테마별 동적 요소 */
    var prop = th.prop;
    if (prop === 'lava') {
      for (var bi = 0; bi < 6; bi++) {
        var bx = Math.floor(hash(bi * 5.3 + 1) * w);
        var ph = ((t * 0.7 + hash(bi * 2.9)) % 1 + 1) % 1;
        var by = h - 2 - Math.round(ph * 7);
        if (ph < 0.78) { ctx.fillStyle = rgbCss([255, 212, 71]); ctx.fillRect(bx, by, 2, 2); ctx.fillStyle = rgbCss([255, 150, 50]); ctx.fillRect(bx + (bi % 2), by + 2, 1, 1); }
        else { ctx.fillStyle = rgbCss([255, 240, 180]); ctx.fillRect(bx - 1, h - 9, 1, 1); ctx.fillRect(bx + 2, h - 10, 1, 1); }
      }
    } else if (prop === 'swamp') {
      for (var sb = 0; sb < 4; sb++) {
        var sbx = Math.round(w * (0.12 + sb * 0.25)) + Math.round(Math.sin(t * 1.5 + sb) * 2);
        var sph = ((t * 0.5 + sb * 0.37) % 1 + 1) % 1;
        ctx.fillStyle = rgbaCss([150, 255, 190], 0.6 * (1 - sph));
        ctx.fillRect(sbx + Math.round(sph * 6), h - 8 - Math.round(sph * 5), 1, 1);
      }
    } else if (prop === 'ice' || prop === 'lantern') {
      // 반짝이는 얼음/별 힌트
      for (var ic = 0; ic < 6; ic++) {
        var ics = Math.abs(Math.sin(t * 1.3 + ic * 1.9));
        if (ics > 0.86) {
          var icx = Math.floor(hash(ic * 3.3 + 5) * w), icy = Math.round(h * (0.05 + hash(ic * 7.1) * 0.5));
          ctx.fillStyle = rgbaCss([255, 255, 255], 0.8);
          ctx.fillRect(icx, icy, 1, 1); ctx.fillRect(icx - 1, icy, 3, 1); ctx.fillRect(icx, icy - 1, 1, 3);
        }
      }
    }

    /* 앰비언트 입자 (도트) */
    var n = opt.small ? 10 : 22;
    var amb = th.ambient;
    var col = th.ambCol;
    for (var pi = 0; pi < n; pi++) {
      var seed = pi * 3.77 + 1.3;
      var px, py, tw;
      if (amb === 'snow') {
        px = Math.floor((hash(seed) * w + Math.sin(t * 0.8 + pi) * 3 + w) % w);
        py = Math.floor((hash(seed * 1.7) * h + t * (4 + hash(seed * 2.1) * 6)) % h);
        tw = 0.55 + 0.4 * Math.sin(t * 2 + pi);
      } else if (amb === 'ember') {
        px = Math.floor((hash(seed) * w + Math.sin(t * 1.2 + pi) * 4 + w) % w);
        py = Math.floor(h - ((hash(seed * 1.9) * h + t * (9 + hash(seed * 2.3) * 12)) % h));
        tw = 0.45 + 0.55 * Math.abs(Math.sin(t * 3 + pi));
      } else if (amb === 'star' || amb === 'sparkle') {
        px = Math.floor(hash(seed) * w);
        py = Math.floor(hash(seed * 1.4) * h * 0.62);
        tw = Math.max(0, Math.sin(t * (1.6 + hash(seed)) + pi * 1.7));
        if (amb === 'sparkle' && tw > 0.92) { ctx.fillStyle = rgbaCss(col, 0.9); ctx.fillRect(px - 1, py, 3, 1); ctx.fillRect(px, py - 1, 1, 3); continue; }
        tw *= 0.9;
      } else if (amb === 'wisp') {
        px = Math.floor((hash(seed) * w + Math.sin(t * 0.5 + pi * 2) * 6 + w) % w);
        py = Math.floor(h * 0.3 + hash(seed * 1.8) * h * 0.42 + Math.sin(t * 0.9 + pi) * 3);
        tw = 0.35 + 0.45 * Math.abs(Math.sin(t * 1.4 + pi));
      } else if (amb === 'spore') {
        px = Math.floor((hash(seed) * w + Math.sin(t * 0.7 + pi) * 5 + w) % w);
        py = Math.floor(h * 0.3 + ((hash(seed * 1.6) * h * 0.6 - t * (3 + hash(seed) * 4)) % (h * 0.6) + h * 0.6) % (h * 0.6));
        tw = 0.4 + 0.45 * Math.abs(Math.sin(t * 2 + pi));
      } else { // dust
        px = Math.floor((hash(seed) * w + Math.sin(t * 0.6 + pi) * 4 + w) % w);
        py = Math.floor(h - ((hash(seed * 1.5) * h + t * (4 + hash(seed * 2.2) * 6)) % h));
        tw = 0.35 + 0.5 * Math.abs(Math.sin(t * 1.8 + pi));
      }
      ctx.fillStyle = rgbaCss(col, Math.min(0.9, tw));
      ctx.fillRect(px, py, pi % 5 === 0 ? 2 : 1, pi % 5 === 0 ? 2 : 1);
    }
    ctx.restore();
  }

  /* =========================================================
     타이밍 게이지 / 콤보 HUD (아트 픽셀 좌표계)
  ========================================================= */
  function drawGauge(ctx, bw, bh, gauge, opt) {
    opt = opt || {};
    if (!gauge) return;
    var GW = Math.min(140, bw - 18);
    var gx = Math.round((bw - GW) / 2);
    var GH = 7;
    var gy = bh - 16;
    var pHalf = (opt.perfectHalf !== undefined ? opt.perfectHalf : 0.055);
    var gHalf = (opt.goodHalf !== undefined ? opt.goodHalf : 0.17);
    var active = !!gauge.active;
    var result = gauge.result || null;
    ctx.save();
    ctx.imageSmoothingEnabled = false;

    // 프레임
    ctx.fillStyle = '#05060f';
    ctx.fillRect(gx - 3, gy - 3, GW + 6, GH + 6);
    var frameCol = result === 'PERFECT' ? '#ffd447' : result === 'GOOD' ? '#7fe3ff' : active ? '#8b96c8' : '#3a4166';
    ctx.fillStyle = frameCol;
    ctx.fillRect(gx - 2, gy - 2, GW + 4, 1); ctx.fillRect(gx - 2, gy + GH + 1, GW + 4, 1);
    ctx.fillRect(gx - 2, gy - 2, 1, GH + 4); ctx.fillRect(gx + GW + 1, gy - 2, 1, GH + 4);
    // 코너 장식
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(gx - 2, gy - 2, 1, 1); ctx.fillRect(gx + GW + 1, gy - 2, 1, 1);
    ctx.fillRect(gx - 2, gy + GH + 1, 1, 1); ctx.fillRect(gx + GW + 1, gy + GH + 1, 1, 1);

    // 트랙
    ctx.fillStyle = active ? '#141b36' : '#0c1024';
    ctx.fillRect(gx, gy, GW, GH);

    // GOOD 구간
    var gx0 = gx + Math.round((0.5 - gHalf) * GW), gx1 = gx + Math.round((0.5 + gHalf) * GW);
    for (var yy = gy; yy < gy + GH; yy++) {
      for (var xx = gx0; xx < gx1; xx++) {
        var chk = ((xx - gx0) + (yy - gy)) & 1;
        ctx.fillStyle = active ? (chk ? '#2e6da0' : '#3a84c0') : '#1a2c46';
        ctx.fillRect(xx, yy, 1, 1);
      }
    }
    // PERFECT 코어 구간
    var px0 = gx + Math.round((0.5 - pHalf) * GW), px1 = gx + Math.round((0.5 + pHalf) * GW);
    var inPerfect = active && gauge.pos >= 0.5 - pHalf && gauge.pos <= 0.5 + pHalf;
    ctx.fillStyle = inPerfect ? '#fff6c0' : (active ? '#ffd447' : '#6e5a20');
    ctx.fillRect(px0, gy, px1 - px0, GH);
    ctx.fillStyle = inPerfect ? '#ffffff' : '#fff2a0';
    ctx.fillRect(px0 + 1, gy + 1, px1 - px0 - 2, GH - 2);
    ctx.fillStyle = '#b07a10';
    ctx.fillRect(px0, gy + GH - 1, px1 - px0, 1);
    // 구간 경계 눈금
    ctx.fillStyle = '#e8f4ff';
    ctx.fillRect(gx0, gy - 1, 1, GH + 2); ctx.fillRect(gx1 - 1, gy - 1, 1, GH + 2);
    ctx.fillStyle = '#fff0a0';
    ctx.fillRect(px0, gy - 1, 1, GH + 2); ctx.fillRect(px1 - 1, gy - 1, 1, GH + 2);
    // 10분위 눈금
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    for (var ti = 1; ti < 10; ti++) { if (ti === 5) continue; ctx.fillRect(gx + Math.round((ti / 10) * GW), gy + GH - 2, 1, 2); }

    if (active) {
      // 흐르는 포인터
      var pxp = gx + Math.round(gauge.pos * GW);
      ctx.fillStyle = '#0a0812';
      ctx.fillRect(pxp - 2, gy - 4, 5, GH + 8);
      ctx.fillStyle = inPerfect ? '#ffffff' : '#d8f6ff';
      ctx.fillRect(pxp - 1, gy - 4, 3, GH + 8);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(pxp, gy - 4, 1, GH + 8);
      // TAP! 넛지
      var blink = (Math.floor((opt.time || 0) * 8) & 1) === 0;
      if (blink || gauge.pos > 0.3) {
        drawText(ctx, 'TAP!', Math.round(bw / 2), gy - 10, { scale: 1, color: inPerfect ? '#fff6c0' : '#9ff0ff', outline: '#06101c' });
      }
    }
    ctx.restore();
  }

  /* 패링 게이지 (빨강/주황 · PARRY! 라벨) — 타이밍 공격 게이지(금/파랑 · TAP!)와 색·라벨 구분 */
  function drawParryGauge(ctx, bw, bh, parry, opt) {
    opt = opt || {};
    if (!parry) return;
    var GW = Math.min(140, bw - 18);
    var gx = Math.round((bw - GW) / 2);
    var GH = 8;
    var gy = opt.top !== undefined ? opt.top : 42;
    var pHalf = opt.perfectHalf !== undefined ? opt.perfectHalf : 0.07;
    var gHalf = opt.guardHalf !== undefined ? opt.guardHalf : 0.22;
    var active = !!parry.active;
    var result = parry.result || null;
    var time = opt.time || 0;
    ctx.save();
    ctx.imageSmoothingEnabled = false;

    // 바깥 경고 프레임 (활성 중 깜박임)
    var pulse = active ? ((Math.floor(time * 10) & 1) === 0) : false;
    var frameCol = result === 'PARRY' ? '#ffd447' : result === 'GUARD' ? '#7fc8ff' : result === 'MISS' ? '#8b96c8' : active ? (pulse ? '#ff9a4d' : '#ff4a3d') : '#5a2a24';
    ctx.fillStyle = '#0a0406';
    ctx.fillRect(gx - 4, gy - 4, GW + 8, GH + 8);
    ctx.fillStyle = frameCol;
    ctx.fillRect(gx - 3, gy - 3, GW + 6, 1); ctx.fillRect(gx - 3, gy + GH + 2, GW + 6, 1);
    ctx.fillRect(gx - 3, gy - 3, 1, GH + 6); ctx.fillRect(gx + GW + 2, gy - 3, 1, GH + 6);
    // 코너 장식
    ctx.fillStyle = '#ffe8c0';
    ctx.fillRect(gx - 3, gy - 3, 1, 1); ctx.fillRect(gx + GW + 2, gy - 3, 1, 1);
    ctx.fillRect(gx - 3, gy + GH + 2, 1, 1); ctx.fillRect(gx + GW + 2, gy + GH + 2, 1, 1);

    // 트랙
    ctx.fillStyle = active ? '#2a0f14' : '#180a0c';
    ctx.fillRect(gx, gy, GW, GH);

    // GUARD 구간 (주황/빨강 체커)
    var gx0 = gx + Math.round((0.5 - gHalf) * GW), gx1 = gx + Math.round((0.5 + gHalf) * GW);
    for (var yy = gy; yy < gy + GH; yy++) {
      for (var xx = gx0; xx < gx1; xx++) {
        var chk = ((xx - gx0) + (yy - gy)) & 1;
        ctx.fillStyle = active ? (chk ? '#a8391c' : '#d2542a') : '#3a1a14';
        ctx.fillRect(xx, yy, 1, 1);
      }
    }
    // PARRY! 코어 구간 (밝은 불꽃 섬광)
    var px0 = gx + Math.round((0.5 - pHalf) * GW), px1 = gx + Math.round((0.5 + pHalf) * GW);
    var inPerfect = active && parry.pos >= 0.5 - pHalf && parry.pos <= 0.5 + pHalf;
    ctx.fillStyle = inPerfect ? '#fff6c0' : (active ? '#ffcf3d' : '#5a4418');
    ctx.fillRect(px0, gy, px1 - px0, GH);
    ctx.fillStyle = inPerfect ? '#ffffff' : '#ffe27a';
    ctx.fillRect(px0 + 1, gy + 1, Math.max(0, px1 - px0 - 2), GH - 2);
    ctx.fillStyle = '#b03a10';
    ctx.fillRect(px0, gy + GH - 1, px1 - px0, 1);
    // 구간 경계 눈금
    ctx.fillStyle = '#ffd8b0';
    ctx.fillRect(gx0, gy - 1, 1, GH + 2); ctx.fillRect(gx1 - 1, gy - 1, 1, GH + 2);
    ctx.fillStyle = '#fff0a0';
    ctx.fillRect(px0, gy - 1, 1, GH + 2); ctx.fillRect(px1 - 1, gy - 1, 1, GH + 2);
    // 10분위 눈금
    ctx.fillStyle = 'rgba(255,210,190,0.25)';
    for (var ti = 1; ti < 10; ti++) { if (ti === 5) continue; ctx.fillRect(gx + Math.round((ti / 10) * GW), gy + GH - 2, 1, 2); }

    if (active) {
      // 흐르는 포인터 (빨간 경고등)
      var pxp = gx + Math.round(parry.pos * GW);
      ctx.fillStyle = '#120408';
      ctx.fillRect(pxp - 2, gy - 5, 5, GH + 10);
      ctx.fillStyle = inPerfect ? '#ffffff' : '#ff6a4d';
      ctx.fillRect(pxp - 1, gy - 5, 3, GH + 10);
      ctx.fillStyle = '#ffe8d0';
      ctx.fillRect(pxp, gy - 5, 1, GH + 10);
      // PARRY! 라벨 (깜박임)
      var blink = (Math.floor(time * 9) & 1) === 0;
      if (blink || parry.pos > 0.25) {
        drawText(ctx, 'PARRY!', Math.round(bw / 2), gy - 11, { scale: 1, color: inPerfect ? '#fff6c0' : (pulse ? '#ff9a4d' : '#ff5a3d'), outline: '#2a0404' });
      }
      // 좌우 작은 픽셀 방패 표식
      ctx.fillStyle = '#ff8a4d';
      ctx.fillRect(gx - 8, gy + 1, 3, 4); ctx.fillRect(gx - 7, gy + 5, 1, 2);
      ctx.fillRect(gx + GW + 5, gy + 1, 3, 4); ctx.fillRect(gx + GW + 6, gy + 5, 1, 2);
    } else if (result) {
      var rtxt = result === 'PARRY' ? 'PARRY!' : result === 'GUARD' ? 'GUARD' : 'MISS';
      var rcol = result === 'PARRY' ? '#ffd447' : result === 'GUARD' ? '#8fd4ff' : '#9aa3c0';
      drawText(ctx, rtxt, Math.round(bw / 2), gy - 11, { scale: 1, color: rcol, outline: '#120408' });
    }
    ctx.restore();
  }

  /* 무한 모드 고티어 보스 실시간 오라 (아트 픽셀 좌표계 · cx/feetY는 버퍼 픽셀 좌표) */
  function drawBossAura(ctx, cx, feetY, hpx, tierN, t) {
    if (!tierN || tierN < 3 || !OMD.DATA.endlessTierByNumber) return;
    var tier = OMD.DATA.endlessTierByNumber(tierN);
    var f = {};
    (tier.features || []).forEach(function (k) { f[k] = true; });
    var c = tier.c, g = c[2], a = c[0];
    var gRgb = hexToRgb(g), aRgb = hexToRgb(a);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    // 오라 링 (도트 타원)
    var R = Math.max(6, Math.round(hpx * 0.62));
    for (var i = 0; i < 28; i++) {
      var ang = (i / 28) * Math.PI * 2 + t * 0.7;
      var rr = R * (0.82 + 0.16 * Math.sin(t * 2 + i));
      var x = Math.round(cx + Math.cos(ang) * rr);
      var y = Math.round(feetY - hpx * 0.48 + Math.sin(ang) * rr * 0.78);
      ctx.fillStyle = rgbaCss(gRgb, 0.55 + 0.3 * Math.sin(t * 4 + i));
      ctx.fillRect(x, y, 1 + (i % 3 === 0 ? 1 : 0), 1 + (i % 2));
    }
    // 떠오르는 파티클
    var n = tierN >= 5 ? 18 : 14;
    for (var k = 0; k < n; k++) {
      var ph = ((t * (0.25 + (k % 4) * 0.07) + k * 0.37) % 1 + 1) % 1;
      var px = Math.round(cx + Math.sin(k * 2.1 + t * 1.3) * hpx * 0.36 + (hash(k * 3.3) - 0.5) * hpx * 0.42);
      var py = Math.round(feetY - ph * hpx * 1.12);
      if (f.lightning && k % 3 === 0) {
        ctx.fillStyle = rgbCss([255, 250, 210]);
        ctx.fillRect(px, py, 1, 3); ctx.fillRect(px + 2, py + 2, 1, 3); ctx.fillRect(px - 2, py + 4, 1, 2);
      } else if (f.starlight && k % 2 === 0) {
        ctx.fillStyle = rgbaCss(gRgb, 0.95);
        ctx.fillRect(px - 1, py, 3, 1); ctx.fillRect(px, py - 1, 1, 3);
        ctx.fillStyle = '#ffffff'; ctx.fillRect(px, py, 1, 1);
      } else if (f.holyFlame) {
        ctx.fillStyle = 'rgba(255,255,255,0.88)'; ctx.fillRect(px, py - 2, 2, 4);
        ctx.fillStyle = rgbaCss(gRgb, 0.85); ctx.fillRect(px - 1, py, 4, 2);
      } else {
        ctx.fillStyle = rgbaCss(k % 2 ? gRgb : aRgb, 0.85); ctx.fillRect(px, py, 2, 2);
        ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fillRect(px, py, 1, 1);
      }
    }
    ctx.restore();
  }

  function comboColor(combo) {
    if (combo >= 30) return '#7ffff4';
    if (combo >= 20) return '#ff4fd8';
    if (combo >= 10) return '#ff5c6d';
    if (combo >= 5) return '#ff9a3d';
    return '#ffd447';
  }

  /* 콤보 카운터 (아트 픽셀 좌표계, 상단 중앙) */
  function drawCombo(ctx, bw, combo, opt) {
    opt = opt || {};
    if (!combo || combo < 2) return;
    var sc = combo >= 10 ? 2 : 1;
    var pop = opt.pop || 0;
    var y = 16 + (pop > 0 ? -Math.round(pop * 2) : 0);
    var col = comboColor(combo);
    drawText(ctx, combo + ' COMBO', Math.round(bw / 2), y, { scale: sc, color: col, outline: '#140a1c' });
    if (combo >= 5) {
      // 작은 불꽃 아이콘 픽셀
      var tx = Math.round(bw / 2) - Math.round(textWidth(combo + ' COMBO', sc) / 2) - 6;
      ctx.fillStyle = '#ff7a2d'; ctx.fillRect(tx, y - 1, 3, 3);
      ctx.fillStyle = '#ffd447'; ctx.fillRect(tx + 1, y - 2, 1, 2);
    }
  }

  /* =========================================================
     내보내기
  ========================================================= */
  OMD.pixel = {
    OUTLINE: OUTLINE,
    PX_THEMES: PX_THEMES,
    themeColors: themeColors,
    hexToRgb: hexToRgb,
    rgbCss: rgbCss,
    rgbaCss: rgbaCss,
    shadeRgb: shadeRgb,
    shade: shade,
    mixRgb: mixRgb,
    makeCanvas: makeCanvas,
    makeQuantizer: makeQuantizer,
    quantizeCanvas: quantizeCanvas,
    getHeroSprite: getHeroSprite,
    getMonsterSprite: getMonsterSprite,
    monsterNominalHeight: monsterNominalHeight,
    monsterPaletteRgb: monsterPaletteRgb,
    monsterColors: monsterColors,
    drawBossAura: drawBossAura,
    drawSprite: drawSprite,
    FONT: FONT,
    textWidth: textWidth,
    drawText: drawText,
    buildStaticBg: buildStaticBg,
    drawBackground: drawBackground,
    drawGauge: drawGauge,
    drawParryGauge: drawParryGauge,
    comboColor: comboColor,
    drawCombo: drawCombo
  };
})();
