/* =========================================================================
   MONACO F1 — procedural texture factory (zero external images)
   Everything is drawn to offscreen <canvas> and wrapped as THREE.CanvasTexture
   ========================================================================= */
(function () {
  const T = THREE;
  const MF = (window.MF = window.MF || {});

  function mkCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }
  function toTex(c, opts) {
    opts = opts || {};
    const t = new T.CanvasTexture(c);
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.colorSpace = opts.linear ? T.NoColorSpace : T.SRGBColorSpace;
    t.anisotropy = opts.aniso || 4;
    if (opts.repeat) t.repeat.set(opts.repeat[0], opts.repeat[1]);
    t.needsUpdate = true;
    return t;
  }
  function rng(seed) {
    let s = (seed >>> 0) || 1;
    return function () {
      s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
      return (s % 1000003) / 1000003;
    };
  }
  function hexToRgb(h) {
    const n = parseInt(h.replace('#', ''), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function shade(hex, f) {
    const c = hexToRgb(hex);
    return 'rgb(' + Math.round(Math.min(255, c[0] * f)) + ',' + Math.round(Math.min(255, c[1] * f)) + ',' + Math.round(Math.min(255, c[2] * f)) + ')';
  }

  /* ------------------------------------------------------------------ */
  function asphalt() {
    const c = mkCanvas(512, 512), g = c.getContext('2d'), r = rng(1207);
    g.fillStyle = '#1d2025'; g.fillRect(0, 0, 512, 512);
    // broad tone blotches
    for (let i = 0; i < 90; i++) {
      const x = r() * 512, y = r() * 512, rad = 30 + r() * 90;
      const gr = g.createRadialGradient(x, y, 0, x, y, rad);
      const v = 24 + Math.floor(r() * 30);
      gr.addColorStop(0, 'rgba(' + v + ',' + (v + 3) + ',' + (v + 8) + ',0.35)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    // aggregate stones
    for (let i = 0; i < 22000; i++) {
      const x = r() * 512, y = r() * 512, s = 0.5 + r() * 1.8;
      const v = 28 + Math.floor(r() * 64);
      g.fillStyle = 'rgba(' + (v + 6) + ',' + (v + 8) + ',' + (v + 12) + ',' + (0.25 + r() * 0.5) + ')';
      g.fillRect(x, y, s, s);
    }
    // faint cracks / seams
    g.strokeStyle = 'rgba(8,9,11,0.55)'; g.lineWidth = 1.2;
    for (let i = 0; i < 7; i++) {
      let x = r() * 512, y = r() * 512;
      g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 7; k++) { x += (r() - 0.5) * 60; y += 20 + r() * 30; g.lineTo(x, y); }
      g.stroke();
    }
    return toTex(c);
  }

  /* ------------------------------------------------------------------ */
  function carbon() {
    const c = mkCanvas(128, 128), g = c.getContext('2d');
    g.fillStyle = '#0d0f12'; g.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 8) {
      for (let x = 0; x < 128; x += 8) {
        const k = (((x >> 3) + (y >> 3)) % 4);
        if (k === 0) { g.fillStyle = '#242a33'; g.fillRect(x, y, 8, 8); g.fillStyle = '#39424e'; g.fillRect(x + 1, y + 1, 3, 6); g.fillStyle = '#11141a'; g.fillRect(x + 5, y + 1, 2, 6); }
        else if (k === 1) { g.fillStyle = '#191d24'; g.fillRect(x, y, 8, 8); g.fillStyle = '#11141a'; g.fillRect(x + 1, y + 1, 6, 2); g.fillStyle = '#2c3440'; g.fillRect(x + 1, y + 5, 6, 2); }
        else if (k === 2) { g.fillStyle = '#20252d'; g.fillRect(x, y, 8, 8); g.fillStyle = '#343c48'; g.fillRect(x + 2, y + 1, 4, 6); }
        else { g.fillStyle = '#171b21'; g.fillRect(x, y, 8, 8); g.fillStyle = '#272e38'; g.fillRect(x + 1, y + 3, 6, 2); }
      }
    }
    return toTex(c);
  }

  /* ------------------------------------------------------------------ */
  function tire() {
    const c = mkCanvas(256, 256), g = c.getContext('2d'), r = rng(77);
    g.fillStyle = '#131418'; g.fillRect(0, 0, 256, 256);
    // circumferential wet grooves (along u) — canvas y is across tread width
    const grooves = [44, 100, 156, 212];
    for (const gy of grooves) {
      g.fillStyle = '#050608'; g.fillRect(0, gy - 5, 256, 10);
      g.fillStyle = 'rgba(60,64,72,0.5)'; g.fillRect(0, gy + 5, 256, 2);
    }
    // diagonal sipes
    g.strokeStyle = 'rgba(5,6,8,0.85)'; g.lineWidth = 3;
    for (let x = -20; x < 276; x += 16) {
      g.beginPath(); g.moveTo(x, 14); g.lineTo(x + 16, 86); g.stroke();
      g.beginPath(); g.moveTo(x + 8, 116); g.lineTo(x - 8, 186); g.stroke();
      g.beginPath(); g.moveTo(x, 190); g.lineTo(x + 14, 244); g.stroke();
    }
    // rubber speckle
    for (let i = 0; i < 1500; i++) { g.fillStyle = 'rgba(' + (30 + r() * 40) + ',' + (30 + r() * 40) + ',' + (34 + r() * 44) + ',0.25)'; g.fillRect(r() * 256, r() * 256, 2, 2); }
    // wet-compound blue band near the shoulder
    g.fillStyle = '#2563d8'; g.fillRect(0, 228, 256, 9);
    g.fillStyle = 'rgba(255,255,255,0.28)'; g.fillRect(0, 228, 256, 2);
    return toTex(c);
  }

  /* ------------------------------------------------------------------ */
  function rim() {
    const c = mkCanvas(256, 256), g = c.getContext('2d');
    g.fillStyle = '#0b0c0e'; g.fillRect(0, 0, 256, 256);
    const cx = 128, cy = 128;
    // outer rim barrel
    let gr = g.createRadialGradient(cx, cy, 70, cx, cy, 126);
    gr.addColorStop(0, '#3a3f47'); gr.addColorStop(0.55, '#8d949e'); gr.addColorStop(0.8, '#c8ced6'); gr.addColorStop(1, '#4a4f57');
    g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, 126, 0, 7); g.fill();
    // dark inner well
    gr = g.createRadialGradient(cx, cy, 0, cx, cy, 100);
    gr.addColorStop(0, '#1a1d22'); gr.addColorStop(0.8, '#22262c'); gr.addColorStop(1, '#0c0e11');
    g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, 102, 0, 7); g.fill();
    // brake disc glow ring
    gr = g.createRadialGradient(cx, cy, 20, cx, cy, 88);
    gr.addColorStop(0, 'rgba(120,90,60,0.0)'); gr.addColorStop(0.55, 'rgba(190,120,60,0.55)'); gr.addColorStop(0.92, 'rgba(255,150,60,0.35)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, 90, 0, 7); g.fill();
    // spokes (10)
    g.fillStyle = '#b9c0c9';
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      g.save(); g.translate(cx, cy); g.rotate(a);
      g.beginPath();
      g.moveTo(14, -8); g.lineTo(96, -11); g.lineTo(100, 0); g.lineTo(96, 9); g.lineTo(14, 7); g.closePath(); g.fill();
      g.fillStyle = '#6e7680'; g.fillRect(30, -3, 60, 3); g.fillStyle = '#b9c0c9';
      g.restore();
    }
    // hub nut
    g.fillStyle = '#d8a628'; g.beginPath(); g.arc(cx, cy, 15, 0, 7); g.fill();
    g.fillStyle = '#181a1e'; g.beginPath(); g.arc(cx, cy, 6, 0, 7); g.fill();
    return toTex(c);
  }

  /* ------------------------------------------------------------------ */
  // 512x512 tile = 4 window columns (3.0m each = 12m) x 4 floors (3.1m each = 12.4m)
  function facade(seed, pal) {
    const W = 512, CELL = 128;
    const c = mkCanvas(W, W), g = c.getContext('2d');
    const e = mkCanvas(W, W), ge = e.getContext('2d');
    const r = rng(seed);
    g.fillStyle = pal.wall; g.fillRect(0, 0, W, W);
    ge.fillStyle = '#000'; ge.fillRect(0, 0, W, W);

    // stucco mottling
    for (let i = 0; i < 2600; i++) {
      const x = r() * W, y = r() * W, s = 1 + r() * 4;
      g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,' + (0.025 + r() * 0.05) + ')' : 'rgba(40,26,14,' + (0.03 + r() * 0.06) + ')';
      g.fillRect(x, y, s, s);
    }
    // weathering streaks from sills
    for (let i = 0; i < 26; i++) {
      const x = r() * W, y = r() * W, h = 20 + r() * 70;
      const gr = g.createLinearGradient(0, y, 0, y + h);
      gr.addColorStop(0, 'rgba(30,24,18,0.20)'); gr.addColorStop(1, 'rgba(30,24,18,0)');
      g.fillStyle = gr; g.fillRect(x, y, 2 + r() * 5, h);
    }

    for (let row = 0; row < 4; row++) {
      const y0 = row * CELL;
      // floor cornice band
      g.fillStyle = 'rgba(255,248,232,0.55)'; g.fillRect(0, y0, W, 3);
      g.fillStyle = 'rgba(40,28,18,0.28)'; g.fillRect(0, y0 + 3, W, 4);
      for (let col = 0; col < 4; col++) {
        const x0 = col * CELL;
        const wx0 = x0 + 30, wx1 = wx0 + 68, wy0 = y0 + 18, wy1 = wy0 + 88;
        const lit = r() < 0.46;
        const tone = r();
        // recess shadow
        g.fillStyle = 'rgba(20,14,10,0.65)'; g.fillRect(wx0 - 5, wy0 - 5, 78, 98);
        // shutters
        if (r() < 0.5) {
          const sc = pal.shutters[Math.floor(r() * pal.shutters.length)];
          for (const sx of [wx0 - 23, wx1 + 3]) {
            g.fillStyle = sc; g.fillRect(sx, wy0, 20, 90);
            g.fillStyle = 'rgba(0,0,0,0.28)';
            for (let ly = wy0 + 3; ly < wy0 + 88; ly += 5) g.fillRect(sx + 2, ly, 16, 2);
            g.strokeStyle = 'rgba(0,0,0,0.4)'; g.lineWidth = 1; g.strokeRect(sx + 0.5, wy0 + 0.5, 19, 89);
          }
        }
        // frame trim
        g.fillStyle = pal.trim; g.fillRect(wx0 - 5, wy0 - 5, 78, 5); g.fillRect(wx0 - 5, wy1, 78, 5);
        g.fillRect(wx0 - 5, wy0 - 5, 5, 98); g.fillRect(wx1, wy0 - 5, 5, 98);
        // pediment
        g.fillStyle = shade(pal.trim, 0.94); g.fillRect(wx0 - 10, wy0 - 12, 88, 6);
        g.fillStyle = 'rgba(30,20,12,0.35)'; g.fillRect(wx0 - 8, wy0 - 6, 84, 2);
        // glass
        let gr = g.createLinearGradient(0, wy0, 0, wy1);
        let egr = ge.createLinearGradient(0, wy0, 0, wy1);
        if (lit) {
          const warm = tone < 0.45 ? ['#ffd995', '#ff9f45'] : (tone < 0.8 ? ['#ffe3ae', '#ffb45c'] : ['#fff0c8', '#ffc070']);
          gr.addColorStop(0, warm[0]); gr.addColorStop(1, warm[1]);
          egr.addColorStop(0, '#ffc874'); egr.addColorStop(1, '#ff8f33');
        } else {
          gr.addColorStop(0, '#1b2836'); gr.addColorStop(0.6, '#26384c'); gr.addColorStop(1, '#34495e');
          egr.addColorStop(0, '#000'); egr.addColorStop(1, '#000');
        }
        g.fillStyle = gr; g.fillRect(wx0, wy0, 68, 88);
        if (lit) { ge.fillStyle = egr; ge.fillRect(wx0, wy0, 68, 88); }
        // sky reflection on unlit glass
        if (!lit) {
          g.save(); g.beginPath(); g.rect(wx0, wy0, 68, 88); g.clip();
          g.fillStyle = 'rgba(255,175,120,0.20)'; g.beginPath(); g.moveTo(wx0, wy0); g.lineTo(wx0 + 50, wy0); g.lineTo(wx0, wy0 + 60); g.fill();
          g.fillStyle = 'rgba(160,190,230,0.10)'; g.beginPath(); g.moveTo(wx0 + 68, wy1); g.lineTo(wx0 + 18, wy1); g.lineTo(wx0 + 68, wy1 - 50); g.fill();
          g.restore();
        }
        // curtains / interior silhouettes
        g.save(); g.beginPath(); g.rect(wx0, wy0, 68, 88); g.clip();
        if (r() < 0.7) {
          const cw = 8 + r() * 10;
          g.fillStyle = lit ? 'rgba(120,60,20,0.45)' : 'rgba(10,14,20,0.6)';
          g.fillRect(wx0, wy0, cw, 88); g.fillRect(wx1 - cw, wy0, cw, 88);
          if (lit) { ge.fillStyle = 'rgba(0,0,0,0.45)'; ge.fillRect(wx0, wy0, cw, 88); ge.fillRect(wx1 - cw, wy0, cw, 88); }
        }
        if (lit && r() < 0.35) { // lamp / chandelier
          const lx = wx0 + 20 + r() * 28, ly = wy0 + 12 + r() * 18;
          g.fillStyle = '#fff7dd'; g.beginPath(); g.arc(lx, ly, 4, 0, 7); g.fill();
          ge.fillStyle = '#fff3d0'; ge.beginPath(); ge.arc(lx, ly, 8, 0, 7); ge.fill();
        }
        if (lit && r() < 0.3) { // furniture silhouette
          g.fillStyle = 'rgba(60,30,10,0.5)'; g.fillRect(wx0 + 10 + r() * 20, wy1 - 26, 16 + r() * 12, 26);
          ge.fillStyle = 'rgba(0,0,0,0.55)'; ge.fillRect(wx0 + 10, wy1 - 22, 22, 22);
        }
        g.restore();
        // mullions
        g.fillStyle = pal.trim;
        g.fillRect(wx0 + 31, wy0, 5, 88); g.fillRect(wx0, wy0 + 30, 68, 4); g.fillRect(wx0, wy0 + 62, 68, 4);
        ge.fillStyle = '#000';
        ge.fillRect(wx0 + 31, wy0, 5, 88); ge.fillRect(wx0, wy0 + 30, 68, 4); ge.fillRect(wx0, wy0 + 62, 68, 4);
        // sill
        g.fillStyle = shade(pal.trim, 1.02); g.fillRect(wx0 - 9, wy1 + 4, 86, 6);
        g.fillStyle = 'rgba(20,14,10,0.45)'; g.fillRect(wx0 - 9, wy1 + 10, 86, 3);
        // window box flowers
        if (r() < 0.12) {
          for (let k = 0; k < 9; k++) {
            g.fillStyle = ['#d8324a', '#f06a8a', '#ffd35a', '#e04b2a'][Math.floor(r() * 4)];
            g.beginPath(); g.arc(wx0 + 4 + k * 7.5, wy1 + 4 + r() * 4, 3 + r() * 2, 0, 7); g.fill();
          }
        }
      }
      // drainpipes at tile seams
      if (row === 0) {
        g.fillStyle = 'rgba(40,32,24,0.35)'; g.fillRect(0, 0, 4, W); g.fillRect(252, 0, 4, W);
      }
    }
    // ground-floor grime band at the bottom of the tile (not always ground, subtle)
    const gg = g.createLinearGradient(0, W - 26, 0, W);
    gg.addColorStop(0, 'rgba(0,0,0,0)'); gg.addColorStop(1, 'rgba(20,14,10,0.24)');
    g.fillStyle = gg; g.fillRect(0, W - 26, W, 26);

    return { map: toTex(c), emissive: toTex(e) };
  }

  /* ------------------------------------------------------------------ */
  function roofTiles() {
    const c = mkCanvas(256, 256), g = c.getContext('2d'), r = rng(9);
    g.fillStyle = '#7a3a22'; g.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 16) {
      for (let x = 0; x < 256; x += 16) {
        const off = ((y / 16) % 2) * 8;
        const t = 0.82 + r() * 0.34;
        g.fillStyle = 'rgb(' + Math.round(182 * t) + ',' + Math.round(88 * t) + ',' + Math.round(50 * t) + ')';
        g.fillRect(x + off, y, 15, 15);
        g.fillStyle = 'rgba(255,190,140,0.18)'; g.fillRect(x + off, y, 15, 3);
        g.fillStyle = 'rgba(20,8,4,0.45)'; g.fillRect(x + off, y + 13, 15, 3);
      }
    }
    return toTex(c);
  }

  /* ------------------------------------------------------------------ */
  function awning() {
    // grayscale stripes -> tinted per-instance
    const c = mkCanvas(128, 64), g = c.getContext('2d');
    g.fillStyle = '#f3f3f3'; g.fillRect(0, 0, 128, 64);
    g.fillStyle = '#9a9a9a';
    for (let x = 0; x < 128; x += 32) g.fillRect(x, 0, 16, 64);
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, 56, 128, 8);
    return toTex(c);
  }

  /* ------------------------------------------------------------------ */
  function crowd() {
    // rainy-day Monaco grandstand: dark wet steps, muted rain jackets, a few dim umbrellas
    const c = mkCanvas(512, 256), g = c.getContext('2d'), r = rng(4242);
    const bg = g.createLinearGradient(0, 0, 0, 256);
    bg.addColorStop(0, '#0e1117'); bg.addColorStop(0.5, '#151a22'); bg.addColorStop(1, '#0c0f14');
    g.fillStyle = bg; g.fillRect(0, 0, 512, 256);
    // floodlight pools (subtle)
    for (let i = 0; i < 6; i++) {
      const x = 40 + i * 90 + (r() - 0.5) * 30;
      const gr = g.createRadialGradient(x, 0, 0, x, 0, 120);
      gr.addColorStop(0, 'rgba(255,190,120,0.10)'); gr.addColorStop(1, 'rgba(255,190,120,0)');
      g.fillStyle = gr; g.fillRect(x - 120, 0, 240, 200);
    }
    const jackets = ['#1b2430', '#232b36', '#2a3340', '#3a2f2c', '#20303a', '#2e3a2f', '#3c1f22', '#1f2a44', '#33383f', '#2b2620', '#3d3a33', '#453f2a', '#4c5560', '#62392f', '#27414f'];
    const brights = ['#8d949c', '#b3a887', '#a8402f', '#c9b05a', '#5e88a8'];
    const skins = ['#a87a58', '#8a6044', '#c29270', '#6f4c36', '#b98a66'];
    for (let row = 0; row < 16; row++) {
      const y = row * 16 + 9;
      // wet concrete step + seat rail
      g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(0, y + 7, 512, 6);
      g.fillStyle = 'rgba(120,130,145,0.16)'; g.fillRect(0, y - 1, 512, 1.5);
      // dim seat rows
      for (let sx = 4; sx < 512; sx += 12) {
        g.fillStyle = r() < 0.5 ? 'rgba(30,38,52,0.55)' : 'rgba(46,40,44,0.45)';
        g.fillRect(sx, y + 3, 8, 5);
      }
      for (let x = 3; x < 512; x += 7) {
        if (r() < 0.22) continue; // empty seats
        const hx = x + (r() - 0.5) * 2.5, hy = y + (r() - 0.5) * 2.2;
        // hooded rain jacket silhouette
        const rare = r() < 0.07;
        g.fillStyle = rare ? brights[Math.floor(r() * brights.length)] : jackets[Math.floor(r() * jackets.length)];
        g.beginPath(); g.ellipse(hx, hy + 2.2, 3.3, 4.6, 0, 0, 7); g.fill();
        // wet highlight on shoulders
        g.fillStyle = 'rgba(200,215,235,0.12)'; g.fillRect(hx - 2.2, hy - 1.5, 4.4, 1);
        // head / hood
        g.fillStyle = r() < 0.35 ? '#1a2029' : skins[Math.floor(r() * skins.length)];
        g.beginPath(); g.arc(hx, hy - 4.0, 2.4, 0, 7); g.fill();
        if (r() < 0.3) { g.fillStyle = 'rgba(18,22,30,0.95)'; g.beginPath(); g.arc(hx, hy - 4.6, 2.6, Math.PI, 0); g.fill(); }
      }
      // scattered umbrellas
      for (let u = 0; u < 7; u++) {
        if (r() < 0.55) continue;
        const ux = r() * 512, uy = y - 5 - r() * 5, ur = 6 + r() * 4;
        g.fillStyle = r() < 0.18 ? 'rgba(170,120,60,0.30)' : 'rgba(150,168,190,0.20)';
        g.beginPath(); g.arc(ux, uy, ur, Math.PI, 0); g.fill();
        g.strokeStyle = 'rgba(220,230,245,0.28)'; g.lineWidth = 1;
        g.beginPath(); g.arc(ux, uy, ur, Math.PI, 0); g.stroke();
      }
    }
    // misty rain veil over the stand
    const veil = g.createLinearGradient(0, 0, 0, 256);
    veil.addColorStop(0, 'rgba(150,160,190,0.05)'); veil.addColorStop(0.5, 'rgba(120,130,160,0.10)'); veil.addColorStop(1, 'rgba(10,12,18,0.30)');
    g.fillStyle = veil; g.fillRect(0, 0, 512, 256);
    return toTex(c);
  }

  /* ------------------------------------------------------------------ */
  function rail() {
    const c = mkCanvas(256, 64), g = c.getContext('2d'), r = rng(31);
    g.fillStyle = '#7d858f'; g.fillRect(0, 0, 256, 64);
    const bands = [[0, 7, '#c9d1da'], [7, 9, '#4b525b'], [16, 10, '#d7dee6'], [26, 6, '#5a626c'], [32, 9, '#c2cad3'], [41, 6, '#525a64'], [47, 10, '#aeb6c0'], [57, 7, '#454c55']];
    for (const b of bands) { g.fillStyle = b[2]; g.fillRect(0, b[0], 256, b[1]); }
    for (let i = 0; i < 900; i++) { g.fillStyle = 'rgba(' + (120 + r() * 80) + ',' + (126 + r() * 80) + ',' + (134 + r() * 80) + ',0.12)'; g.fillRect(r() * 256, r() * 64, 2 + r() * 8, 1); }
    for (let x = 24; x < 256; x += 64) { g.fillStyle = '#3c434c'; g.fillRect(x, 12, 6, 40); g.fillStyle = '#e2e8ee'; g.fillRect(x + 1, 22, 4, 4); }
    return toTex(c);
  }

  function fence() {
    const c = mkCanvas(64, 64), g = c.getContext('2d');
    g.clearRect(0, 0, 64, 64);
    g.strokeStyle = 'rgba(120,130,146,0.55)'; g.lineWidth = 1.4;
    for (let i = 0; i <= 64; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 64); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(64, i); g.stroke(); }
    g.fillStyle = 'rgba(170,180,196,0.8)'; g.fillRect(0, 0, 64, 4);
    return toTex(c);
  }

  /* ------------------------------------------------------------------ */
  function curb() {
    const c = mkCanvas(64, 64), g = c.getContext('2d'), r = rng(5);
    g.fillStyle = '#d61f1f'; g.fillRect(0, 0, 64, 32);
    g.fillStyle = '#f1f1ee'; g.fillRect(0, 32, 64, 32);
    for (let i = 0; i < 500; i++) { g.fillStyle = 'rgba(' + (r() < 0.5 ? '0,0,0' : '255,255,255') + ',' + (0.04 + r() * 0.08) + ')'; g.fillRect(r() * 64, r() * 64, 1 + r() * 3, 1 + r() * 3); }
    return toTex(c);
  }

  /* ------------------------------------------------------------------ */
  function adsAtlas() {
    const N = 8, W = 128, H = 128;
    const c = mkCanvas(N * W, H), g = c.getContext('2d');
    const list = [
      ['AZZURRO', '#0d2f6e', '#ffffff'],
      ['VELOCE', '#c8101a', '#fff4d6'],
      ['RIVIERA', '#f2ede0', '#12233f'],
      ['APEX', '#101418', '#ffcf1a'],
      ['GRAND PRIX', '#0f6b52', '#ffffff'],
      ['LUMEN', '#d97a10', '#101010'],
      ['MONACO', '#f5f6f7', '#c8101a'],
      ['NORDLYS', '#1a1f2c', '#62d7ff']
    ];
    for (let i = 0; i < N; i++) {
      const a = list[i];
      g.fillStyle = a[1]; g.fillRect(i * W, 0, W, H);
      g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 4; g.strokeRect(i * W + 2, 2, W - 4, H - 4);
      g.fillStyle = a[2]; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = '900 ' + (a[0].length > 6 ? 22 : 30) + 'px Arial, Helvetica, sans-serif';
      g.save(); g.translate(i * W + W / 2, H / 2); g.fillText(a[0], 0, 0); g.restore();
      // accent bar
      g.fillStyle = a[2]; g.globalAlpha = 0.85; g.fillRect(i * W + 14, H - 22, W - 28, 5); g.globalAlpha = 1;
    }
    return { tex: toTex(c), count: N };
  }

  /* ------------------------------------------------------------------ */
  function pitTex() {
    // 1024 x 256 => 8 garage bays (6m each = 48m) x 7m tall
    const W = 1024, H = 256;
    const c = mkCanvas(W, H), g = c.getContext('2d'), r = rng(808);
    const cols = ['#c8101a', '#0b3f9a', '#f07c1a', '#0e7a5a', '#1a1c22', '#c8c8cc'];
    g.fillStyle = '#20242b'; g.fillRect(0, 0, W, H);
    // upper storey: glass band + balcony railing
    g.fillStyle = '#17222f'; g.fillRect(0, 0, W, 92);
    for (let x = 8; x < W; x += 42) {
      const lit = r() < 0.5;
      g.fillStyle = lit ? '#ffcf83' : '#2a3d54'; g.fillRect(x, 14, 34, 58);
      g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(x + 16, 14, 3, 58);
    }
    g.fillStyle = '#e9e4d8'; g.fillRect(0, 92, W, 8);
    g.fillStyle = '#0e1116'; g.fillRect(0, 100, W, 10);
    for (let i = 0; i < 8; i++) {
      const x = i * 128, cc = cols[i % cols.length];
      // garage bay
      g.fillStyle = '#101318'; g.fillRect(x + 8, 118, 112, 138);
      // team colour header
      g.fillStyle = cc; g.fillRect(x + 8, 110, 112, 20);
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x + 8, 128, 112, 4);
      // roller shutter slats (half-open look at bottom)
      g.fillStyle = 'rgba(150,160,172,0.22)';
      for (let y = 132; y < 216; y += 8) g.fillRect(x + 10, y, 108, 2);
      // number
      g.fillStyle = '#ffffff'; g.font = '900 26px Arial'; g.textAlign = 'center';
      g.fillText(String(i + 1), x + 64, 126);
      // floor reflection sheen
      const gr = g.createLinearGradient(0, 216, 0, 256);
      gr.addColorStop(0, 'rgba(255,190,120,0.10)'); gr.addColorStop(1, 'rgba(20,22,26,0.9)');
      g.fillStyle = gr; g.fillRect(x + 8, 216, 112, 40);
    }
    g.fillStyle = '#2a2e36'; g.fillRect(0, 246, W, 10);
    return toTex(c);
  }

  /* ------------------------------------------------------------------ */
  function brakeBoard(txt) {
    const c = mkCanvas(128, 128), g = c.getContext('2d');
    g.fillStyle = '#0f3d9e'; g.fillRect(0, 0, 128, 128);
    g.strokeStyle = '#ffffff'; g.lineWidth = 8; g.strokeRect(6, 6, 116, 116);
    g.fillStyle = '#ffffff'; g.font = '900 58px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(txt, 64, 68);
    return toTex(c);
  }

  /* ------------------------------------------------------------------ */
  function railing() {
    const c = mkCanvas(64, 64), g = c.getContext('2d');
    g.clearRect(0, 0, 64, 64);
    g.fillStyle = '#15171c';
    g.fillRect(0, 0, 64, 7);
    g.fillRect(0, 56, 64, 8);
    for (let x = 2; x < 64; x += 8) g.fillRect(x, 0, 3, 64);
    return toTex(c);
  }

  function glow() {
    const c = mkCanvas(128, 128), g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.18, 'rgba(255,238,205,0.85)');
    gr.addColorStop(0.45, 'rgba(255,190,120,0.32)');
    gr.addColorStop(1, 'rgba(255,150,80,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    return toTex(c);
  }

  /* ------------------------------------------------------------------ */
  function tunnelConcrete() {
    const c = mkCanvas(256, 256), g = c.getContext('2d'), r = rng(66);
    g.fillStyle = '#6b6f75'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 3000; i++) { const v = 90 + r() * 60; g.fillStyle = 'rgba(' + v + ',' + v + ',' + (v + 6) + ',' + (0.06 + r() * 0.1) + ')'; g.fillRect(r() * 256, r() * 256, 2 + r() * 5, 1 + r() * 3); }
    g.strokeStyle = 'rgba(20,22,26,0.55)'; g.lineWidth = 3;
    for (let x = 0; x <= 256; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 256); g.stroke(); }
    for (let y = 0; y <= 256; y += 128) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); }
    // grime streaks
    for (let i = 0; i < 30; i++) { const x = r() * 256, y = r() * 256, h = 20 + r() * 60; const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, 'rgba(15,14,12,0.3)'); gr.addColorStop(1, 'rgba(15,14,12,0)'); g.fillStyle = gr; g.fillRect(x, y, 2 + r() * 6, h); }
    return toTex(c);
  }

  function checker() {
    const c = mkCanvas(64, 64), g = c.getContext('2d');
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { g.fillStyle = (x + y) % 2 ? '#f4f4f4' : '#111'; g.fillRect(x * 8, y * 8, 8, 8); }
    return toTex(c);
  }

  /* ------------------------------------------------------------------ */
  MF.buildTextures = function () {
    const TEX = {};
    TEX.asphalt = asphalt();
    TEX.carbon = carbon();
    TEX.tire = tire();
    TEX.rim = rim();
    TEX.roof = roofTiles();
    TEX.awning = awning();
    TEX.crowd = crowd();
    TEX.rail = rail();
    TEX.fence = fence();
    TEX.curb = curb();
    const ads = adsAtlas(); TEX.ads = ads.tex; TEX.adsCount = ads.count;
    TEX.pit = pitTex();
    TEX.boards = { 150: brakeBoard('150'), 100: brakeBoard('100'), 50: brakeBoard('50') };
    TEX.railing = railing();
    TEX.glow = glow();
    TEX.tunnel = tunnelConcrete();
    TEX.checker = checker();

    const palettes = [
      { key: 'cream', wall: '#e6d2ae', trim: '#faf3e3', shutters: ['#57684e', '#5b6e7a', '#6d5440'], roof: '#a9522c', raw: 0xdcc9a8 },
      { key: 'ochre', wall: '#d8a868', trim: '#f7ecd6', shutters: ['#4f6a55', '#3f5a6b', '#6b4a34'], roof: '#a8552c', raw: 0xd0a266 },
      { key: 'rose', wall: '#d99a84', trim: '#fbeede', shutters: ['#54685a', '#5a5468', '#6a5138'], roof: '#a24e2a', raw: 0xd09a86 },
      { key: 'mint', wall: '#b9c9b0', trim: '#f5f2e6', shutters: ['#3f5a4d', '#4a5e70', '#6a5a40'], roof: '#9d502f', raw: 0xb4c2ad },
      { key: 'lemon', wall: '#e9d687', trim: '#fff9e6', shutters: ['#4f6a55', '#5f6a7a', '#70543a'], roof: '#a65530', raw: 0xdccb86 },
      { key: 'ivory', wall: '#eee6d6', trim: '#ffffff', shutters: ['#50617a', '#5b6a52', '#6e5844'], roof: '#a5532c', raw: 0xe4ddcf },
      { key: 'terracotta', wall: '#c4835f', trim: '#f8ead8', shutters: ['#4f6653', '#556179', '#664b36'], roof: '#96492a', raw: 0xc08868 }
    ];
    TEX.facades = palettes.map((p, i) => {
      const f = facade(1000 + i * 37, p);
      return { map: f.map, emissive: f.emissive, raw: p.raw, roof: p.roof, key: p.key };
    });
    MF.TEX = TEX;
    return TEX;
  };
})();
