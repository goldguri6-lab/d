/* ONE MORE DUNGEON — canvas FX system (particles, damage text, slashes, shake, flashes) */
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
        color: color,
        gravity: opt.gravity === undefined ? 220 : opt.gravity,
        drag: opt.drag === undefined ? 1.6 : opt.drag,
        shape: opt.shape || 'circle',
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
        color: color, gravity: -20, drag: 0.4, shape: opt.shape || 'circle',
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
      x: x + (Math.random() - 0.5) * 14, y: y,
      vy: opt.vy === undefined ? -66 : opt.vy,
      life: opt.life || 0.9, maxLife: opt.life || 0.9,
      str: String(str),
      color: opt.color || '#ffffff',
      size: opt.size || 20,
      crit: !!opt.crit,
      prefix: opt.prefix || ''
    });
  };

  FXSystem.prototype.slash = function (x, y, angle, color, size, flip) {
    this.slashes.push({ x: x, y: y, angle: angle, color: color || '#ffffff', size: size || 70, life: 0.22, maxLife: 0.22, flip: !!flip });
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

  FXSystem.prototype.draw = function (ctx) {
    var i, p, k, a;
    // rings
    for (i = 0; i < this.rings.length; i++) {
      p = this.rings[i];
      k = 1 - p.life / p.maxLife;
      var r = p.r0 + (p.r1 - p.r0) * (1 - Math.pow(1 - k, 2.2));
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - k);
      ctx.strokeStyle = p.color;
      ctx.lineWidth = p.width * (1 - k * 0.6);
      ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(0.1, r), 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
    // slashes
    for (i = 0; i < this.slashes.length; i++) {
      p = this.slashes[i];
      k = 1 - p.life / p.maxLife;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      if (p.flip) ctx.scale(1, -1);
      ctx.globalAlpha = Math.max(0, 1 - k) * 0.95;
      ctx.strokeStyle = p.color;
      ctx.lineCap = 'round';
      ctx.shadowColor = p.color; ctx.shadowBlur = 12;
      ctx.lineWidth = 9 * (1 - k * 0.5);
      ctx.beginPath();
      ctx.arc(-p.size * 0.4, 0, p.size * (0.7 + k * 0.3), -1.05 + k * 0.4, 1.05 + k * 0.2);
      ctx.stroke();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-p.size * 0.4, 0, p.size * (0.7 + k * 0.3), -0.85 + k * 0.4, 0.85 + k * 0.2);
      ctx.stroke();
      ctx.restore();
    }
    // particles
    for (i = 0; i < this.parts.length; i++) {
      p = this.parts[i];
      a = p.life / p.maxLife;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, a));
      ctx.fillStyle = p.color;
      if (p.shape === 'spark') {
        ctx.translate(p.x, p.y); ctx.rotate(Math.atan2(p.vy, p.vx));
        ctx.fillRect(-p.size * 2.2, -p.size * 0.4, p.size * 4.4, p.size * 0.8);
      } else if (p.shape === 'shard') {
        ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.beginPath(); ctx.moveTo(0, -p.size * 1.4); ctx.lineTo(p.size, 0); ctx.lineTo(0, p.size * 1.4); ctx.lineTo(-p.size, 0); ctx.closePath(); ctx.fill();
      } else if (p.shape === 'star') {
        ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.beginPath();
        for (var s = 0; s < 8; s++) {
          var rr = s % 2 === 0 ? p.size * 1.5 : p.size * 0.55;
          var an = s * Math.PI / 4;
          ctx.lineTo(Math.cos(an) * rr, Math.sin(an) * rr);
        }
        ctx.closePath(); ctx.fill();
      } else {
        ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(0.2, p.size * (0.4 + a * 0.6)), 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
    // damage texts
    for (i = 0; i < this.texts.length; i++) {
      p = this.texts[i];
      k = p.life / p.maxLife;
      var age = p.maxLife - p.life;
      var pop = age < 0.12 ? 1.35 - (age / 0.12) * 0.35 : 1;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, k * 2.2));
      ctx.translate(p.x, p.y);
      ctx.scale(p.pop ? 1 : pop, p.pop ? 1 : pop);
      var size = p.size * (p.crit ? 1.45 : 1);
      ctx.font = '900 ' + size + 'px "Trebuchet MS", "Apple SD Gothic Neo", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.lineWidth = Math.max(3, size * 0.22);
      ctx.strokeText(p.str, 0, 0);
      if (p.crit) {
        ctx.shadowColor = p.color; ctx.shadowBlur = 14;
      }
      ctx.fillStyle = p.color;
      ctx.fillText(p.str, 0, 0);
      ctx.restore();
    }
    // full flashes
    for (i = 0; i < this.flashes.length; i++) {
      p = this.flashes[i];
      k = p.life / p.maxLife;
      ctx.save();
      ctx.globalAlpha = p.alpha * k;
      ctx.fillStyle = p.color;
      ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      ctx.restore();
    }
  };

  OMD.FXSystem = FXSystem;
})();
