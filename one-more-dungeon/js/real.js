/* ONE MORE DUNGEON — photorealistic asset engine
   Hyper-realistic dark-fantasy WebP cutout sprites + cinematic 9:16 backgrounds.
   Assets live under assets/real/ and are loaded lazily; every draw call falls back to the
   HD vector engine in hd.js while an image is still loading. */
(function () {
  'use strict';
  window.OMD = window.OMD || {};

  var SCRIPT_SRC = (document.currentScript && document.currentScript.src) || '';
  var BASE = SCRIPT_SRC ? SCRIPT_SRC.replace(/js\/real\.js.*$/, 'assets/real/') : 'assets/real/';
  var TAU = Math.PI * 2;

  /* theme -> background file */
  var BG = {
    cave: 'bg_cave', grave: 'bg_grave', swamp: 'bg_swamp', magma: 'bg_magma', frost: 'bg_frost',
    abyss: 'bg_abyss', weekly: 'bg_weekly', event: 'bg_event', altar: 'bg_altar'
  };
  /* per-theme vertical focal point (0=top, 1=bottom) for cover-crop */
  var BG_FOCUS = { cave: 0.50, grave: 0.50, swamp: 0.50, magma: 0.52, frost: 0.50, abyss: 0.48, weekly: 0.54, event: 0.48, altar: 0.50 };
  /* per-theme grade tint (soft-light) */
  var BG_TINT = { cave: '#63c9a0', grave: '#9a7aff', swamp: '#6fe39a', magma: '#ff8a4a', frost: '#8fc8ff', abyss: '#d04bff', weekly: '#ffcf6b', event: '#8fe8ff', altar: '#c8a8ff' };
  /* per-theme god-ray colour */
  var BG_RAY = { cave: '#5ad4c0', grave: '#9a7aff', swamp: '#6fe39a', magma: '#ff7a4a', frost: '#8fd0ff', abyss: '#ff4f6d', weekly: '#ffd35a', event: '#7ffff4', altar: '#c8a8ff' };

  /* monster id -> photoreal asset key. Some monsters share a base sprite with a pre-baked tint variant. */
  var MONSTERS = {
    goblin: 'goblin', bat: 'bat', slime: 'slime', goblinChampion: 'goblinChampion', caveOgre: 'caveOgre', goblinKing: 'goblinKing',
    skeleton: 'skeleton', ghoul: 'ghoul', wraith: 'wraith', boneMage: 'boneMage', cryptGolem: 'golem', skeletonKing: 'skeletonKing',
    toad: 'toad', serpent: 'serpent', manEater: 'manEater', swampHydra: 'swampHydra', bogGolem: 'bogGolem', swampQueen: 'swampQueen',
    imp: 'imp', magmaSlime: 'magmaSlime', salamander: 'salamander', lavaGolem: 'lavaGolem', forgeTitan: 'forgeTitan', magmaLord: 'magmaLord',
    frostWolf: 'frostWolf', iceSprite: 'iceSprite', snowGolem: 'snowGolem', frostKnight: 'frostKnight', iceWyrm: 'iceWyrm', frostQueen: 'frostQueen',
    abyssWraith: 'abyssWraith', chaosFiend: 'chaosFiend', cursedEye: 'cursedEye', abyssKnight: 'abyssKnight', voidGolem: 'voidGolem', abyssLord: 'abyssLord',
    warlord: 'warlord', stormLord: 'stormLord', devourer: 'dragon', riftKing: 'riftKing',
    starlightSlime: 'starlightSlime', festivalDoll: 'festivalDoll', starSprite: 'starSprite', starGuardian: 'starGuardian', starGolem: 'starGolem', celestialDevourer: 'celestialDevourer',
    endlessLord: 'endless1'
  };
  /* tint variants sharing a base sprite (for docs / tests) */
  var VARIANT_BASE = {
    goblinChampion: 'goblin', swampHydra: 'serpent', bogGolem: 'golem', magmaSlime: 'slime', lavaGolem: 'golem', forgeTitan: 'golem',
    snowGolem: 'golem', iceWyrm: 'serpent', abyssWraith: 'wraith', voidGolem: 'golem', warlord: 'abyssKnight', stormLord: 'frostQueen',
    riftKing: 'golem', starlightSlime: 'slime', starSprite: 'iceSprite', starGuardian: 'frostKnight', starGolem: 'golem', celestialDevourer: 'dragon'
  };
  var ENDLESS = ['endless1', 'endless2', 'endless3', 'endless4', 'endless5', 'endless6'];
  var SPRITE_KEYS = ['hero', 'goblin', 'bat', 'slime', 'goblinKing', 'caveOgre', 'skeleton', 'skeletonKing', 'ghoul', 'wraith', 'boneMage', 'golem',
    'toad', 'serpent', 'manEater', 'swampQueen', 'imp', 'salamander', 'magmaLord', 'frostKnight', 'frostWolf', 'iceSprite', 'frostQueen',
    'chaosFiend', 'cursedEye', 'abyssKnight', 'abyssLord', 'dragon', 'festivalDoll'].concat(ENDLESS).concat(Object.keys(VARIANT_BASE));
  var BG_KEYS = Object.keys(BG).map(function (k) { return BG[k]; });

  /* =========================================================
     Lazy image loader
  ========================================================= */
  var images = {};
  var listeners = [];
  function fire(key) { for (var i = 0; i < listeners.length; i++) { try { listeners[i](key); } catch (e) {} } }
  function request(key) {
    if (images[key]) return images[key];
    var rec = { key: key, img: new Image(), ok: false, loading: true };
    images[key] = rec;
    rec.img.decoding = 'async';
    rec.img.onload = function () { rec.ok = rec.img.naturalWidth > 0; rec.loading = false; fire(key); };
    rec.img.onerror = function () { rec.ok = false; rec.loading = false; fire(key); };
    rec.img.src = BASE + key + '.webp';
    return rec;
  }
  function get(key) {
    var rec = images[key] || (key ? request(key) : null);
    return (rec && rec.ok) ? rec.img : null;
  }
  function isLoaded(key) {
    if (key === 'hero') return !!get('hero');
    return !!get(key);
  }
  function preload(keys, cb) {
    keys = keys || [];
    var left = keys.length, done = false, timer = null;
    function finish() { if (done) return; done = true; if (timer) clearTimeout(timer); if (cb) cb(); }
    if (!left) { finish(); return; }
    keys.forEach(function (k) {
      var rec = images[k] || request(k);
      function tick() { left--; if (left <= 0) finish(); }
      if (!rec.loading) { tick(); return; }
      var prev = listeners;
      var once = function (key) { if (key === k) { listeners = listeners.filter(function (f) { return f !== once; }); tick(); } };
      listeners.push(once);
    });
    // never hang forever on a slow/offline network
    timer = setTimeout(finish, 8000);
  }
  function loadedCount() {
    var n = 0; for (var k in images) if (images[k].ok) n++;
    return n;
  }
  function failedCount() {
    var n = 0; for (var k in images) if (!images[k].ok && !images[k].loading) n++;
    return n;
  }
  function allKeys() { return SPRITE_KEYS.concat(BG_KEYS); }
  function assetFor(monsterId, evoTier) {
    if (monsterId === 'endlessLord') {
      var t = Math.max(1, Math.min(6, evoTier | 0 || 1));
      return ENDLESS[t - 1];
    }
    return MONSTERS[monsterId] || null;
  }

  /* =========================================================
     Sprite canvases (cutout -> cached frames / white flash silhouette)
     Baked once at ~display resolution (max 5 px per logical unit) instead of native
     640px textures: ~3x fewer pixels to blend every frame on mobile GPUs / SwiftShader.
  ========================================================= */
  var MAX_PPL = 5.0;                          // px per logical unit cap for baked sprite frames
  function makeCanvas(w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
    return c;
  }
  function makeSprite(img, opts) {
    var iw = img.naturalWidth, ih = img.naturalHeight, aspect = iw / ih;
    var padL = opts.pad * opts.lh;            // logical padding around the content (room for lunge / rotation)
    var logicalH = opts.lh + padL * 2;
    var logicalW = aspect * opts.lh + padL * 2;
    var pxPerLogical = Math.min(ih / opts.lh, opts.maxRes || MAX_PPL); // baked at display resolution
    var cw = Math.round(logicalW * pxPerLogical), ch = Math.round(logicalH * pxPerLogical);
    var cv = makeCanvas(cw, ch), c = cv.getContext('2d');
    c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
    var footX = cw / 2, footY = ch - padL * pxPerLogical;
    c.save();
    c.translate(footX + (opts.dx || 0) * pxPerLogical, footY + (opts.dy || 0) * pxPerLogical);
    if (opts.rot) c.rotate(opts.rot * Math.PI / 180);
    c.scale(opts.sx === undefined ? 1 : opts.sx, opts.sy === undefined ? 1 : opts.sy);
    var drawW = iw * (opts.lh * pxPerLogical / ih), drawH = opts.lh * pxPerLogical;
    c.drawImage(img, -drawW / 2, -drawH, drawW, drawH);
    c.restore();
    if (opts.tint) {
      c.globalCompositeOperation = 'source-atop';
      c.fillStyle = opts.tint;
      c.fillRect(0, 0, cw, ch);
      c.globalCompositeOperation = 'source-over';
    }
    return { canvas: cv, ax: logicalW / 2, ay: logicalH, res: pxPerLogical, nominalH: opts.nominalH, real: true, key: opts.key };
  }
  function silhouette(src) {
    var cv = makeCanvas(src.width, src.height), c = cv.getContext('2d');
    c.drawImage(src, 0, 0);
    c.globalCompositeOperation = 'source-in';
    c.fillStyle = '#ffffff';
    c.fillRect(0, 0, cv.width, cv.height);
    return cv;
  }

  /* ---------- hero ---------- */
  var HERO_NOMINAL = 54, HERO_LH = 80, HERO_PAD = 0.045;
  var HERO_FRAME = {
    idle: [{}, { sy: 1.008, sx: 0.998 }],
    attack: [
      { rot: -2.5, dx: -2, sx: 0.99, sy: 0.995 },
      { rot: -5.0, dx: -5, sx: 0.975, sy: 0.985 },
      { rot: 2.0, dx: 2, sx: 1.0, sy: 1.01 },
      { rot: 6.5, dx: 8, sx: 1.025, sy: 1.025 },
      { rot: 4.0, dx: 5, sx: 1.012, sy: 1.015 }
    ],
    hurt: [{ rot: -5, dx: -3, tint: 'rgba(255,72,62,0.32)' }],
    skill: [{ rot: 1, sy: 1.03, tint: 'rgba(96,174,255,0.30)' }]
  };
  var heroCache = {};
  function heroSprite(mode, frame) {
    var img = get('hero');
    if (!img) return null;
    if (!HERO_FRAME[mode]) mode = 'idle';
    var list = HERO_FRAME[mode];
    frame = Math.max(0, Math.min(list.length - 1, frame | 0));
    var ck = mode + ':' + frame;
    if (heroCache[ck]) return heroCache[ck];
    var o = list[frame];
    var sp = makeSprite(img, { lh: HERO_LH, pad: HERO_PAD, nominalH: HERO_NOMINAL, key: 'hero', rot: o.rot, dx: o.dx, sx: o.sx, sy: o.sy, tint: o.tint });
    heroCache[ck] = sp;
    return sp;
  }

  /* ---------- monsters ---------- */
  var MONSTER_BUCKET = { normal: 0.60, elite: 0.72, midboss: 0.88, boss: 1.02 };
  var monCache = {};
  function monsterSprite(monsterId, kind, frame, evoTier) {
    if (!MONSTER_BUCKET[kind]) kind = 'normal';
    evoTier = Math.max(0, evoTier | 0);
    var key = assetFor(monsterId, evoTier);
    if (!key) return null;
    var img = get(key);
    if (!img) return null;
    var ext = 1;
    if (evoTier && OMD.DATA && OMD.DATA.endlessTierByNumber) {
      var tc = OMD.DATA.endlessTierByNumber(evoTier);
      ext = tc.spriteExtent || 1;
    }
    var nominalH = 100 * MONSTER_BUCKET[kind] * ext;
    var isFlash = frame === 'flash';
    var fr = isFlash ? 0 : Math.max(0, Math.min(1, frame | 0));
    var ck = key + '|' + kind + '|' + (isFlash ? 'f' : fr) + '|' + Math.round(nominalH * 100);
    if (monCache[ck]) return monCache[ck];
    var aspect = img.naturalWidth / img.naturalHeight;
    var lh = nominalH * 0.95;
    if (aspect > 1.15) lh *= Math.max(0.58, 1.15 / aspect);   // keep wide flyers / dragons from covering the field
    if (fr === 1) {
      var sp1 = makeSprite(img, { lh: lh, pad: 0.04, nominalH: nominalH, key: key, sy: 1.02, sx: 0.992, rot: 0.7 });
      monCache[ck] = sp1;
      return sp1;
    }
    var sp = makeSprite(img, { lh: lh, pad: 0.04, nominalH: nominalH, key: key });
    if (isFlash) sp.canvas = silhouette(sp.canvas);
    monCache[ck] = sp;
    return sp;
  }

  /* =========================================================
     Cinematic photoreal background — PRE-BAKED static layer
     Photo + theme colour grade + god rays + top/bottom shading are baked ONCE per
     (theme, size, device resolution) into one offscreen canvas; each frame is a single
     1:1 blit (integer pan) instead of a cover-scaled 640px draw + soft-light blend + 6 gradients.
  ========================================================= */
  var bgBaked = {};
  var bgOrder = [];
  var BG_BLEED = 1.05;
  function ctxRes(ctx) {
    var tr = ctx.getTransform ? ctx.getTransform() : null;
    var r = (tr && tr.a) ? tr.a : 1;
    if (!isFinite(r) || r <= 0) r = 1;
    return Math.max(1, Math.min(2, Math.round(r * 2) / 2));
  }
  function bakeBg(theme, w, h, rs, img, small) {
    var key = theme + '|' + Math.round(w) + 'x' + Math.round(h) + '@' + rs;
    if (bgBaked[key]) return bgBaked[key];
    var cw = Math.max(1, Math.round(w * rs)), ch = Math.max(1, Math.round(h * rs));
    var bw = Math.round(cw * BG_BLEED), bh = Math.round(ch * BG_BLEED);
    var cv = makeCanvas(bw, bh), c = cv.getContext('2d');
    c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
    var iw = img.naturalWidth, ih = img.naturalHeight;
    var focus = BG_FOCUS[theme] !== undefined ? BG_FOCUS[theme] : 0.5;
    // base zoom 1.075 (middle of the old breathing range) — bleed margin lets us pan the window
    var scale = Math.max(bw / iw, bh / ih) * 1.075;
    var dw = iw * scale, dh = ih * scale;
    c.drawImage(img, (bw - dw) / 2, (bh - dh) * focus, dw, dh);
    // per-theme colour grade (soft-light tint keeps the photo texture) — baked once
    c.globalCompositeOperation = 'soft-light';
    c.globalAlpha = 0.16;
    c.fillStyle = BG_TINT[theme] || BG_TINT.cave;
    c.fillRect(0, 0, bw, bh);
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = 1;
    // static volumetric god rays from the high arch window (once, instead of 5 gradients/frame)
    if (!small) {
      c.save();
      c.globalCompositeOperation = 'lighter';
      var rc = BG_RAY[theme] || BG_RAY.cave;
      var rr = parseInt(rc.slice(1, 3), 16), rg = parseInt(rc.slice(3, 5), 16), rb = parseInt(rc.slice(5, 7), 16);
      var rayCol = rr + ',' + rg + ',' + rb;
      var rayN = 4;
      for (var r = 0; r < rayN; r++) {
        var rp = (r + 0.5) / rayN;
        var topX = bw * 0.5 + (rp - 0.5) * bw * 0.26;
        var botX = topX + (rp - 0.5) * bw * 0.42;
        var topHalf = bw * 0.016, botHalf = bw * 0.09;
        var gy1 = bh * 0.06, gy2 = bh * 0.76 + bh * 0.24 * 0.4;
        var grad = c.createLinearGradient(topX, gy1, botX, gy2);
        grad.addColorStop(0, 'rgba(' + rayCol + ',0)');
        grad.addColorStop(0.16, 'rgba(' + rayCol + ',0.06)');
        grad.addColorStop(0.7, 'rgba(' + rayCol + ',0.022)');
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = grad;
        c.beginPath();
        c.moveTo(topX - topHalf, bh * 0.04); c.lineTo(topX + topHalf, bh * 0.04);
        c.lineTo(botX + botHalf, gy2); c.lineTo(botX - botHalf, gy2);
        c.closePath(); c.fill();
      }
      c.restore();
    }
    // cinematic top & bottom shading (HUD / card text readability, grounded depth)
    var topH = bh * (small ? 0.16 : 0.20);
    var gTop = c.createLinearGradient(0, 0, 0, topH);
    gTop.addColorStop(0, 'rgba(3,5,12,0.46)'); gTop.addColorStop(1, 'rgba(3,5,12,0)');
    c.fillStyle = gTop; c.fillRect(0, 0, bw, topH);
    var botY = bh * (small ? 0.55 : 0.66);
    var gBot = c.createLinearGradient(0, botY, 0, bh);
    gBot.addColorStop(0, 'rgba(3,5,12,0)'); gBot.addColorStop(1, 'rgba(3,5,12,' + (small ? 0.55 : 0.42) + ')');
    c.fillStyle = gBot; c.fillRect(0, botY, bw, bh - botY);
    var rec = { cv: cv, cw: cw, ch: ch, seed: (iw * 0.013 + ih * 0.007) };
    bgBaked[key] = rec;
    bgOrder.push(key);
    if (bgOrder.length > 10) { var old = bgOrder.shift(); delete bgBaked[old]; }
    return rec;
  }
  function drawBg(ctx, w, h, theme, t, opt) {
    var img = get(BG[theme] || BG.cave);
    if (!img) return false;
    opt = opt || {};
    var rs = ctxRes(ctx);
    var small = !!opt.small || h < 220;
    var rec = bakeBg(theme, w, h, rs, img, small);
    var time = t || 0;
    var bleedX = rec.cv.width - rec.cw, bleedY = rec.cv.height - rec.ch;
    // slow hand-held camera drift inside the baked bleed margin (integer px ⇒ 1:1 blit, no resample)
    var panX = Math.round(bleedX / 2 + Math.sin(time * 0.21 + rec.seed) * bleedX * 0.34);
    var panY = Math.round(bleedY / 2 + Math.sin(time * 0.17 + rec.seed * 1.7) * bleedY * 0.30);
    if (panX < 0) panX = 0; if (panY < 0) panY = 0;
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'low';
    ctx.drawImage(rec.cv, panX, panY, rec.cw, rec.ch, 0, 0, w, h);
    ctx.restore();
    return true;
  }

  /* =========================================================
     Portrait icons (boss / hero codex frames) — fit inside a square
  ========================================================= */
  function drawPortraitSprite(ctx, size, key) {
    var img = get(key);
    if (!img) return false;
    var pad = size * 0.07;
    var sc = Math.min((size - pad * 2) / img.naturalWidth, (size - pad * 2) / img.naturalHeight);
    var dw = img.naturalWidth * sc, dh = img.naturalHeight * sc;
    ctx.save();
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.shadowColor = 'rgba(0,0,0,0.65)'; ctx.shadowBlur = size * 0.08;
    ctx.drawImage(img, (size - dw) / 2, size - dh - pad * 0.55, dw, dh);
    ctx.restore();
    return true;
  }

  /* ---------- boot: warm the assets visible on the first screen ---------- */
  function warm() {
    ['hero', 'bg_cave', 'goblin', 'bat', 'slime', 'goblinKing', 'endless1', 'bg_altar'].forEach(request);
  }

  OMD.real = {
    REAL: true,
    BASE: BASE,
    BG: BG,
    BG_TIPS: BG_TINT,
    MONSTERS: MONSTERS,
    VARIANT_BASE: VARIANT_BASE,
    ENDLESS: ENDLESS,
    SPRITE_KEYS: SPRITE_KEYS,
    BG_KEYS: BG_KEYS,
    allKeys: allKeys,
    assetFor: assetFor,
    request: request,
    get: get,
    isLoaded: isLoaded,
    preload: preload,
    loadedCount: loadedCount,
    failedCount: failedCount,
    heroSprite: heroSprite,
    monsterSprite: monsterSprite,
    drawBg: drawBg,
    drawPortraitSprite: drawPortraitSprite
  };

  warm();
})();
