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
  ========================================================= */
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
    var pxPerLogical = ih / opts.lh;          // native source pixels per logical unit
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
     Cinematic photoreal background
  ========================================================= */
  function drawBg(ctx, w, h, theme, t, opt) {
    var key = BG[theme] || BG.cave;
    var img = get(key);
    if (!img) return false;
    opt = opt || {};
    var iw = img.naturalWidth, ih = img.naturalHeight;
    var time = t || 0;
    var focus = BG_FOCUS[theme] !== undefined ? BG_FOCUS[theme] : 0.5;
    var small = !!opt.small || h < 220;
    // slow camera breathing (parallax push-in + drift)
    var zoom = 1.07 + 0.011 * Math.sin(time * 0.30 + iw * 0.001);
    var scale = Math.max(w / iw, h / ih) * zoom;
    var dw = iw * scale, dh = ih * scale;
    var panX = Math.sin(time * 0.21 + ih * 0.001) * w * 0.006;
    var panY = Math.sin(time * 0.17 + iw * 0.001) * h * 0.004;
    var dx = (w - dw) / 2 + panX;
    var dy = (h - dh) * focus + panY;

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, dx, dy, dw, dh);

    // per-theme colour grade (soft-light tint keeps the photo texture)
    var tint = BG_TINT[theme] || BG_TINT.cave;
    ctx.globalCompositeOperation = 'soft-light';
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;

    // cinematic top & bottom shading (HUD / card text readability, grounded depth)
    var topH = h * (small ? 0.16 : 0.20);
    var gTop = ctx.createLinearGradient(0, 0, 0, topH);
    gTop.addColorStop(0, 'rgba(3,5,12,0.46)'); gTop.addColorStop(1, 'rgba(3,5,12,0)');
    ctx.fillStyle = gTop; ctx.fillRect(0, 0, w, topH);
    var botY = h * (small ? 0.55 : 0.66);
    var gBot = ctx.createLinearGradient(0, botY, 0, h);
    gBot.addColorStop(0, 'rgba(3,5,12,0)'); gBot.addColorStop(1, 'rgba(3,5,12,' + (small ? 0.55 : 0.42) + ')');
    ctx.fillStyle = gBot; ctx.fillRect(0, botY, w, h - botY);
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
