/* ONE MORE DUNGEON — pixel FX system (pixel particles, bitmap-font damage text, pixel slashes, rings, flashes, shake) */
(function () {
  'use strict';
  window.OMD = window.OMD || {};

  function FXSystem() {
    this.parts = [];
    this.texts = [];
    this.slashes = [];
    this.rings = [];
    this.flashes = [];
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
    this.shakePow = 0;
  };

  function pickColor(color) {
    if (Object.prototype.toString.call(color) === '[object Array]') {
      return color[Math.floor(Math.random() * color.length) % color.length];
    }
    return color || '#ffffff';
  }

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

  /* style: 1 = normal crescent, 2 = big golden perfect burst */
  FXSystem.prototype.slash = function (x, y, angle, color, size, flip, style) {
    var dur = style === 2 ? 0.3 : 0.22;
    this.slashes.push({ x: x, y: y, angle: angle, color: color || '#ffffff', size: size || 70, life: dur, maxLife: dur, flip: !!flip, style: style || 1 });
  };

  FXSystem.prototype.flash = function (color, alpha, dur) {
    this.flashes.push({ color: color, alpha: alpha, life: dur || 0.25, maxLife: dur || 0.25 });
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
    if (this.shakePow > 0.05) {
      this.shakeX = (Math.random() - 0.5) * this.shakePow * 2;
      this.shakeY = (Math.random() - 0.5) * this.shakePow * 2;
      this.shakePow *= Math.pow(0.001, dt);
    } else {
      this.shakePow = 0; this.shakeX = 0; this.shakeY = 0;
    }
  };

  function px(v, ps) { return Math.round(v / ps); }

  /* ctx: 아트 픽셀 좌표계(identity). ps: CSS px / 아트 픽셀 배율 */
  FXSystem.prototype.draw = function (ctx, ps) {
    ps = ps || 3;
    var i, p, k, a;
    ctx.save();
    ctx.imageSmoothingEnabled = false;

    // pixel rings (도트 원)
    for (i = 0; i < this.rings.length; i++) {
      p = this.rings[i];
      k = 1 - p.life / p.maxLife;
      var r = Math.max(1, (p.r0 + (p.r1 - p.r0) * (1 - Math.pow(1 - k, 2.2))) / ps);
      var cx = px(p.x, ps), cy = px(p.y, ps);
      var n = Math.max(10, Math.round(r * 4.2));
      var dot = p.width >= 4 ? 2 : 1;
      ctx.globalAlpha = Math.max(0, 1 - k) * 0.9;
      ctx.fillStyle = p.color;
      for (var s = 0; s < n; s++) {
        var an = (s / n) * Math.PI * 2;
        ctx.fillRect(Math.round(cx + Math.cos(an) * r), Math.round(cy + Math.sin(an) * r * 0.82), dot, dot);
      }
      // 옅은 내부 링(도트 체커)
      if (k < 0.5 && r > 6) {
        ctx.globalAlpha = (0.5 - k) * 0.5;
        for (var s2 = 0; s2 < n / 2; s2++) {
          var an2 = (s2 / (n / 2)) * Math.PI * 2 + 0.4;
          ctx.fillRect(Math.round(cx + Math.cos(an2) * r * 0.62), Math.round(cy + Math.sin(an2) * r * 0.62 * 0.82), 1, 1);
        }
      }
      ctx.globalAlpha = 1;
    }

    // pixel slashes (계단식 아크)
    for (i = 0; i < this.slashes.length; i++) {
      p = this.slashes[i];
      k = 1 - p.life / p.maxLife;
      var size = p.size / ps;
      var scx = px(p.x, ps), scy = px(p.y, ps);
      var rad = size * (0.72 + k * 0.3);
      var a0, a1;
      if (p.style === 2) { a0 = p.angle - 1.25 + k * 0.5; a1 = p.angle + 1.25 + k * 0.25; }
      else { a0 = p.angle - 1.05 + k * 0.4; a1 = p.angle + 1.05 + k * 0.2; }
      var steps = Math.max(6, Math.round(rad * (a1 - a0) * 0.9));
      var thick = p.style === 2 ? 3 : 2;
      var flip = p.flip ? -1 : 1;
      ctx.globalAlpha = Math.max(0, 1 - k) * 0.95;
      for (var pass = 0; pass < 3; pass++) {
        var rr = rad - pass * (p.style === 2 ? 2 : 1.5);
        if (rr < 2) continue;
        ctx.fillStyle = pass === 0 ? p.color : (pass === 1 ? '#ffffff' : p.color);
        var w = pass === 0 ? thick : (pass === 1 ? Math.max(1, thick - 1) : 1);
        for (var st = 0; st < steps; st++) {
          var ang = a0 + (a1 - a0) * (st / (steps - 1));
          var dx = Math.cos(ang) * rr;
          var dy = Math.sin(ang) * rr * flip;
          ctx.fillRect(Math.round(scx + dx), Math.round(scy + dy), w, w);
        }
        if (p.style !== 2 && pass === 0) break;
      }
      // 슬래시 끝 반짝임 (픽셀 별)
      var endAng = a1;
      var ex = Math.round(scx + Math.cos(endAng) * rad), ey = Math.round(scy + Math.sin(endAng) * rad * flip);
      ctx.globalAlpha = Math.max(0, 1 - k);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(ex, ey, 1, 1);
      ctx.globalAlpha = 1;
    }

    // pixel particles
    for (i = 0; i < this.parts.length; i++) {
      p = this.parts[i];
      a = Math.max(0, Math.min(1, p.life / p.maxLife));
      var sz = Math.max(1, Math.round(p.size / ps));
      var ppx = px(p.x, ps), ppy = px(p.y, ps);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      if (p.shape === 'star') {
        var s3 = p.size / ps > 2.4 ? 2 : 1;
        ctx.fillRect(ppx - s3, ppy, s3 * 2 + 1, 1);
        ctx.fillRect(ppx, ppy - s3, 1, s3 * 2 + 1);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(ppx, ppy, 1, 1);
      } else if (p.shape === 'shard') {
        ctx.fillRect(ppx, ppy, sz, sz);
        ctx.fillRect(ppx - 1, ppy + 1, 1, 1);
        ctx.fillRect(ppx + sz, ppy - 1, 1, 1);
      } else if (p.shape === 'spark') {
        var angS = Math.atan2(p.vy, p.vx);
        var dxs = Math.cos(angS), dys = Math.sin(angS);
        for (var q = 0; q < 3; q++) ctx.fillRect(Math.round(ppx + dxs * q * Math.max(1, sz)), Math.round(ppy + dys * q * Math.max(1, sz)), sz, sz);
      } else {
        ctx.fillRect(ppx, ppy, sz, sz);
        if (a > 0.55 && sz >= 2) {
          ctx.globalAlpha = a * 0.6;
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(ppx, ppy, 1, 1);
        }
      }
      ctx.globalAlpha = 1;
    }

    // damage / status texts — 비트맵 픽셀 폰트
    for (i = 0; i < this.texts.length; i++) {
      p = this.texts[i];
      k = Math.max(0, p.life / p.maxLife);
      var age = p.maxLife - p.life;
      var pop = age < 0.1 ? 1.25 : 1;
      var tpx = px(p.x, ps), tpy = px(p.y, ps);
      var scale = Math.max(1, Math.round((p.size * pop) / ps / 7.2));
      if (p.crit && scale < 2 && p.size >= 26) scale = 2;
      var alpha = Math.max(0, Math.min(1, k * 2.4));
      var rise = age < 0.08 ? -1 : 0;
      OMD.pixel.drawText(ctx, p.str, tpx, tpy + rise, {
        scale: scale,
        color: p.color,
        outline: p.outline,
        align: 'center',
        alpha: alpha,
        shadow: p.shadow,
        maxWidth: ctx.canvas.width - 8
      });
    }

    // full flashes
    for (i = 0; i < this.flashes.length; i++) {
      p = this.flashes[i];
      k = p.life / p.maxLife;
      ctx.globalAlpha = Math.max(0, p.alpha * k);
      ctx.fillStyle = p.color;
      ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  };

  OMD.FXSystem = FXSystem;
})();
