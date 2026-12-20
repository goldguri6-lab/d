/* ONE MORE DUNGEON — HD combat VFX system
   Smooth glowing particles, crescent slash trails, shockwave rings, spring-eased floating numbers,
   screen flashes, prismatic (chromatic) impulse fringes and screen shake. Coordinates are CSS pixels. */
(function () {
  'use strict';
  window.OMD = window.OMD || {};

  function FXSystem() {
    this.parts = [];
    this.texts = [];
    this.slashes = [];
    this.rings = [];
    this.flashes = [];
    this.chromas = [];
    this.shakePow = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    this.t = 0;
  }

  FXSystem.prototype.clear = function () {
    this.parts.length = 0;
    this.texts.length = 0;
    this.slashes.length = 0;
    this.rings.length = 0;
    this.flashes.length = 0;
    this.chromas.length = 0;
    this.shakePow = 0;
  };

  function pickColor(color) {
    if (Object.prototype.toString.call(color) === '[object Array]') {
      return color[Math.floor(Math.random() * color.length) % color.length];
    }
    return color || '#ffffff';
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function easeOutCubic(k) { return 1 - Math.pow(1 - k, 3); }
  function easeOutQuint(k) { return 1 - Math.pow(1 - k, 5); }

  FXSystem.prototype.burst = function (x, y, color, count, opt) {
    opt = opt || {};
    for (var i = 0; i < count; i++) {
      var a = opt.dir !== undefined ? opt.dir + (Math.random() - 0.5) * (opt.spread || Math.PI * 2) : Math.random() * Math.PI * 2;
      var sp = (opt.speed || 120) * (0.35 + Math.random() * 0.85);
      var life = (opt.life || 0.55) * (0.6 + Math.random() * 0.7);
      this.parts.push({
        x: x, y: y,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: life, maxLife: life,
        size: (opt.size || 3.5) * (0.5 + Math.random() * 0.9),
        color: pickColor(color),
        gravity: opt.gravity === undefined ? 220 : opt.gravity,
        drag: opt.drag === undefined ? 1.6 : opt.drag,
        shape: opt.shape || 'px',
        rot: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 10
      });
    }
  };

  FXSystem.prototype.rising = function (x, y, color, count, opt) {
    opt = opt || {};
    for (var i = 0; i < count; i++) {
      var life = (opt.life || 0.8) * (0.5 + Math.random());
      this.parts.push({
        x: x + (Math.random() - 0.5) * (opt.width || 40),
        y: y + (Math.random() - 0.5) * 12,
        vx: (Math.random() - 0.5) * 20,
        vy: -(opt.speed || 60) * (0.5 + Math.random()),
        life: life, maxLife: life,
        size: (opt.size || 3) * (0.5 + Math.random()),
        color: pickColor(color), gravity: -20, drag: 0.4, shape: opt.shape || 'px',
        rot: 0, vr: (Math.random() - 0.5) * 4
      });
    }
  };

  FXSystem.prototype.ring = function (x, y, color, r0, r1, dur, width) {
    this.rings.push({ x: x, y: y, color: color, r0: r0, r1: r1, life: dur || 0.4, maxLife: dur || 0.4, width: width || 3 });
  };

  FXSystem.prototype.text = function (x, y, str, opt) {
    opt = opt || {};
    this.texts.push({
      x: x + (Math.random() - 0.5) * 10, y: y,
      vy: opt.vy === undefined ? -66 : opt.vy,
      life: opt.life || 0.9, maxLife: opt.life || 0.9,
      str: String(str),
      color: opt.color || '#ffffff',
      size: opt.size || 20,
      crit: !!opt.crit,
      outline: opt.outline || '#08060f',
      shadow: opt.shadow !== undefined ? opt.shadow : !!opt.crit,
      prefixed: opt.prefix || ''
    });
  };

  /* style: 1 = luminous crescent, 2 = big golden perfect / parry burst */
  FXSystem.prototype.slash = function (x, y, angle, color, size, flip, style) {
    var dur = style === 2 ? 0.32 : 0.24;
    this.slashes.push({ x: x, y: y, angle: angle, color: color || '#ffffff', size: size || 70, life: dur, maxLife: dur, flip: !!flip, style: style || 1 });
  };

  FXSystem.prototype.flash = function (color, alpha, dur) {
    this.flashes.push({ color: color, alpha: alpha, life: dur || 0.25, maxLife: dur || 0.25 });
  };

  /* prismatic screen-edge impulse on PERFECT! / PARRY! / boss hits */
  FXSystem.prototype.chroma = function (alpha, dur) {
    this.chromas.push({ alpha: alpha === undefined ? 0.5 : alpha, life: dur || 0.24, maxLife: dur || 0.24 });
  };

  FXSystem.prototype.shake = function (pow) {
    this.shakePow = Math.max(this.shakePow, pow);
  };

  FXSystem.prototype.update = function (dt) {
    this.t += dt;
    var i, p;
    for (i = this.parts.length - 1; i >= 0; i--) {
      p = this.parts[i];
      p.life -= dt;
      if (p.life <= 0) { this.parts.splice(i, 1); continue; }
      p.vy += p.gravity * dt;
      p.vx -= p.vx * p.drag * dt;
      p.vy -= p.vy * p.drag * dt * 0.35;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
    }
    for (i = this.texts.length - 1; i >= 0; i--) {
      p = this.texts[i];
      p.life -= dt;
      if (p.life <= 0) { this.texts.splice(i, 1); continue; }
      p.y += p.vy * dt;
      p.vy += 60 * dt;
    }
    for (i = this.slashes.length - 1; i >= 0; i--) {
      p = this.slashes[i];
      p.life -= dt;
      if (p.life <= 0) this.slashes.splice(i, 1);
    }
    for (i = this.rings.length - 1; i >= 0; i--) {
      p = this.rings[i];
      p.life -= dt;
      if (p.life <= 0) this.rings.splice(i, 1);
    }
    for (i = this.flashes.length - 1; i >= 0; i--) {
      p = this.flashes[i];
      p.life -= dt;
      if (p.life <= 0) this.flashes.splice(i, 1);
    }
    for (i = this.chromas.length - 1; i >= 0; i--) {
      p = this.chromas[i];
      p.life -= dt;
      if (p.life <= 0) this.chromas.splice(i, 1);
    }
    if (this.shakePow > 0.05) {
      this.shakeX = (Math.random() - 0.5) * this.shakePow * 2;
      this.shakeY = (Math.random() - 0.5) * this.shakePow * 2;
      this.shakePow *= Math.pow(0.001, dt);
    } else {
      this.shakePow = 0; this.shakeX = 0; this.shakeY = 0;
    }
  };

  /* ctx: CSS-pixel coordinates (dpr transform applied by caller) */
  FXSystem.prototype.draw = function (ctx) {
    var HD = OMD.hd;
    var i, p, k, a;
    var tr = ctx.getTransform ? ctx.getTransform() : null;
    var sx = tr && tr.a ? tr.a : 1, sy = tr && tr.d ? tr.d : 1;
    var wx = ctx.canvas.width / sx, hy = ctx.canvas.height / sy;
    ctx.save();
    ctx.imageSmoothingEnabled = true;

    /* ---------- shockwave rings (layered strokes instead of shadowBlur) ---------- */
    for (i = 0; i < this.rings.length; i++) {
      p = this.rings[i];
      k = 1 - p.life / p.maxLife;
      var prog = easeOutQuint(k);
      var r = Math.max(1, p.r0 + (p.r1 - p.r0) * prog);
      var fade = Math.max(0, 1 - k);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      // soft wide halo ring
      ctx.globalAlpha = fade * 0.30;
      ctx.strokeStyle = p.color;
      ctx.lineWidth = Math.max(1.5, p.width * (2.4 - k * 1.3));
      ctx.beginPath(); ctx.ellipse(p.x, p.y, r, r * 0.9, 0, 0, Math.PI * 2); ctx.stroke();
      // main colored ring
      ctx.globalAlpha = fade * 0.72;
      ctx.lineWidth = Math.max(1, p.width * (1.4 - k * 0.9));
      ctx.beginPath(); ctx.ellipse(p.x, p.y, r, r * 0.9, 0, 0, Math.PI * 2); ctx.stroke();
      // crisp bright inner ring
      ctx.globalAlpha = fade * 0.95;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(0.8, p.width * 0.42 * (1 - k * 0.6));
      ctx.beginPath(); ctx.ellipse(p.x, p.y, r * 0.97, r * 0.87, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }

    /* ---------- crescent slashes ---------- */
    for (i = 0; i < this.slashes.length; i++) {
      p = this.slashes[i];
      k = 1 - p.life / p.maxLife;
      var size = p.size;
      var lead = p.angle + (p.style === 2 ? 1.3 : 1.05) - k * 0.35;
      var sweep = (p.style === 2 ? 2.5 : 2.1) * easeOutCubic(Math.min(1, k * 1.5));
      var tail = lead - sweep;
      var rad = size * (0.74 + k * 0.28);
      var flip = p.flip ? -1 : 1;
      var thick = size * (p.style === 2 ? 0.2 : 0.16) * (1 - k * 0.55);
      var alpha = Math.max(0, 1 - Math.pow(k, 1.6));
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.scale(1, flip);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha;
      // arc band path (outer arc -> inner arc reversed)
      function arcBand(radOuter, radInner, a0, a1) {
        ctx.beginPath();
        var steps = 16;
        for (var s = 0; s <= steps; s++) {
          var ang = a0 + (a1 - a0) * (s / steps);
          var x1 = Math.cos(ang) * radOuter, y1 = Math.sin(ang) * radOuter;
          if (s === 0) ctx.moveTo(x1, y1); else ctx.lineTo(x1, y1);
        }
        for (var s2 = steps; s2 >= 0; s2--) {
          var ang2 = a0 + (a1 - a0) * (s2 / steps);
          // taper width toward the tail
          var tk = s2 / steps;
          var rr = radOuter - (radOuter - radInner) * (0.25 + 0.75 * tk);
          ctx.lineTo(Math.cos(ang2) * rr, Math.sin(ang2) * rr);
        }
        ctx.closePath();
      }
      var grad = ctx.createLinearGradient(-rad, -rad, rad, rad);
      grad.addColorStop(0, p.color); grad.addColorStop(0.5, '#ffffff'); grad.addColorStop(1, p.color);
      // soft outer halo band (replaces shadowBlur glow)
      ctx.globalAlpha = alpha * 0.32;
      ctx.fillStyle = p.color;
      arcBand(rad + thick * 0.5, Math.max(1, rad - thick * 2.2), tail, lead);
      ctx.fill();
      // main crescent
      ctx.globalAlpha = alpha;
      ctx.fillStyle = grad;
      arcBand(rad, Math.max(1, rad - thick * 1.6), tail, lead);
      ctx.fill();
      // bright core crescent
      ctx.globalAlpha = alpha * 0.95;
      ctx.fillStyle = '#ffffff';
      arcBand(rad - thick * 0.25, Math.max(1, rad - thick * 0.75), tail + sweep * 0.28, lead);
      ctx.fill();
      // leading tip sparkle
      var ex = Math.cos(lead) * rad, ey = Math.sin(lead) * rad;
      ctx.globalAlpha = alpha;
      ctx.drawImage(HD.glowSprite(p.color), ex - 18, ey - 18, 36, 36);
      HD.starPath(ctx, ex, ey, 7 * (1 - k * 0.5) + 2, 0.36, 4, k * 3);
      ctx.fillStyle = '#ffffff'; ctx.fill();
      ctx.restore();
    }

    /* ---------- particles ---------- */
    for (i = 0; i < this.parts.length; i++) {
      p = this.parts[i];
      a = clamp(p.life / p.maxLife, 0, 1);
      var px = p.x, py = p.y;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      if (p.shape === 'star') {
        ctx.globalAlpha = a;
        ctx.drawImage(HD.glowSprite(p.color), px - p.size * 3.4, py - p.size * 3.4, p.size * 6.8, p.size * 6.8);
        ctx.globalAlpha = Math.min(1, a * 1.1);
        HD.starPath(ctx, px, py, p.size * 2.1 * (0.5 + a * 0.5), 0.36, 4, p.rot);
        ctx.fillStyle = p.color; ctx.fill();
        HD.starPath(ctx, px, py, p.size * 0.95 * (0.5 + a * 0.5), 0.36, 4, p.rot);
        ctx.fillStyle = '#ffffff'; ctx.fill();
      } else if (p.shape === 'shard') {
        ctx.globalAlpha = a;
        ctx.drawImage(HD.glowSprite(p.color), px - p.size * 3, py - p.size * 3, p.size * 6, p.size * 6);
        ctx.translate(px, py); ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.moveTo(0, -p.size * 2); ctx.lineTo(p.size * 0.9, 0); ctx.lineTo(0, p.size * 2); ctx.lineTo(-p.size * 0.9, 0); ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.beginPath(); ctx.moveTo(0, -p.size * 1.5); ctx.lineTo(p.size * 0.35, 0); ctx.lineTo(-p.size * 0.35, 0); ctx.closePath(); ctx.fill();
      } else if (p.shape === 'spark') {
        var angS = Math.atan2(p.vy, p.vx);
        var len = Math.max(4, Math.hypot(p.vx, p.vy) * 0.07);
        ctx.globalAlpha = a;
        ctx.strokeStyle = p.color; ctx.lineCap = 'round';
        ctx.lineWidth = Math.max(1, p.size * 0.7);
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px - Math.cos(angS) * len, py - Math.sin(angS) * len); ctx.stroke();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(0.6, p.size * 0.3);
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px - Math.cos(angS) * len * 0.5, py - Math.sin(angS) * len * 0.5); ctx.stroke();
      } else {
        // soft glowing mote ('px' default)
        var rad = p.size * (0.55 + a * 0.55);
        ctx.globalAlpha = a * 0.95;
        ctx.drawImage(HD.glowSprite(p.color), px - rad * 2.6, py - rad * 2.6, rad * 5.2, rad * 5.2);
        ctx.globalAlpha = Math.min(1, a * 1.15);
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(px, py, Math.max(0.5, rad * 0.72), 0, Math.PI * 2); ctx.fill();
        if (a > 0.45) {
          ctx.fillStyle = 'rgba(255,255,255,0.9)';
          ctx.beginPath(); ctx.arc(px - rad * 0.18, py - rad * 0.18, Math.max(0.4, rad * 0.3), 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.restore();
    }

    /* ---------- floating damage / status texts (spring easing) ---------- */
    for (i = 0; i < this.texts.length; i++) {
      p = this.texts[i];
      var left = Math.max(0, p.life / p.maxLife);
      var age = p.maxLife - p.life;
      // damped spring pop-in
      var pop = 1 + 0.55 * Math.exp(-age * 11) * Math.sin(age * 30);
      if (pop < 0.6) pop = 0.6;
      var size = p.size * pop * (p.crit ? 1.08 : 1);
      var alpha = clamp(left / 0.35, 0, 1);
      var rise = age < 0.12 ? 1 : 1;
      HD.drawText(ctx, p.prefixed + p.str, p.x, p.y, {
        size: size,
        color: p.color,
        outline: p.outline,
        align: 'center',
        alpha: alpha,
        shadow: p.crit || p.shadow,
        glow: p.crit || p.shadow || p.color === '#4dff88' || p.color === '#7dffb0',
        glowBlur: p.crit ? 16 : 8,
        maxWidth: wx * 0.9
      });
    }

    /* ---------- full-screen flashes ---------- */
    for (i = 0; i < this.flashes.length; i++) {
      p = this.flashes[i];
      k = p.life / p.maxLife;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.max(0, p.alpha * Math.pow(k, 1.4));
      ctx.fillStyle = p.color;
      ctx.fillRect(0, 0, wx, hy);
      ctx.restore();
    }

    /* ---------- chromatic impulse fringes ---------- */
    for (i = 0; i < this.chromas.length; i++) {
      p = this.chromas[i];
      k = p.life / p.maxLife;
      var ca = p.alpha * Math.pow(k, 1.2);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var wv = wx, hv = hy;
      var gw = wv * 0.09;
      var gl = ctx.createLinearGradient(0, 0, gw, 0);
      gl.addColorStop(0, 'rgba(255,40,80,' + (ca * 0.85).toFixed(3) + ')'); gl.addColorStop(1, 'rgba(255,40,80,0)');
      ctx.fillStyle = gl; ctx.fillRect(0, 0, gw, hv);
      var gr = ctx.createLinearGradient(wv, 0, wv - gw, 0);
      gr.addColorStop(0, 'rgba(40,220,255,' + (ca * 0.85).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(40,220,255,0)');
      ctx.fillStyle = gr; ctx.fillRect(wv - gw, 0, gw, hv);
      ctx.restore();
    }

    ctx.restore();
  };

  OMD.FXSystem = FXSystem;
})();
