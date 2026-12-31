/* 스타이크:출시 — Web Audio 합성 효과음·BGM 엔진 (외부 음원 없음) */
(function () {
  'use strict';
  var SL = window.SL = window.SL || {};
  var A = SL.Audio = {
    ctx: null, master: null, sfx: null, bgm: null, noiseBuf: null,
    vol: { master: 0.8, sfx: 0.85, bgm: 0.35 },
    loops: {}, music: null, _lastPlay: {}
  };

  A.init = function () {
    if (A.ctx) {
      if (A.ctx.state === 'suspended') { try { A.ctx.resume(); } catch (e) {} }
      return;
    }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      A.ctx = new AC();
      A.master = A.ctx.createGain();
      A.master.gain.value = A.vol.master;
      A.master.connect(A.ctx.destination);
      A.sfx = A.ctx.createGain();
      A.sfx.gain.value = A.vol.sfx;
      A.sfx.connect(A.master);
      A.bgm = A.ctx.createGain();
      A.bgm.gain.value = A.vol.bgm;
      A.bgm.connect(A.master);
      /* 공용 노이즈 버퍼 2초 */
      var len = Math.floor(A.ctx.sampleRate * 2);
      var buf = A.ctx.createBuffer(1, len, A.ctx.sampleRate);
      var d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      A.noiseBuf = buf;
    } catch (e) { A.ctx = null; }
  };

  A.setVolumes = function (v) {
    if (v.master != null) A.vol.master = v.master;
    if (v.sfx != null) A.vol.sfx = v.sfx;
    if (v.bgm != null) A.vol.bgm = v.bgm;
    if (A.ctx) {
      try {
        A.master.gain.setTargetAtTime(A.vol.master, A.ctx.currentTime, 0.02);
        A.sfx.gain.setTargetAtTime(A.vol.sfx, A.ctx.currentTime, 0.02);
        A.bgm.gain.setTargetAtTime(A.vol.bgm, A.ctx.currentTime, 0.02);
      } catch (e) {}
    }
  };

  function now() { return A.ctx ? A.ctx.currentTime : 0; }

  function envelope(g, t0, attack, dur, peak) {
    g.gain.cancelScheduledValues(t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  }

  function tone(opt) {
    if (!A.ctx) return;
    var t0 = now() + (opt.delay || 0);
    var o = A.ctx.createOscillator();
    o.type = opt.type || 'sine';
    o.frequency.setValueAtTime(opt.f0, t0);
    if (opt.f1 != null) o.frequency.exponentialRampToValueAtTime(Math.max(1, opt.f1), t0 + (opt.slide || opt.dur));
    if (opt.detune) o.detune.value = opt.detune;
    var g = A.ctx.createGain();
    envelope(g, t0, opt.attack || 0.01, opt.dur || 0.15, opt.vol || 0.2);
    var dest = A.sfx;
    if (opt.filter) {
      var f = A.ctx.createBiquadFilter();
      f.type = opt.filter;
      f.frequency.value = opt.fc || 1000;
      f.Q.value = opt.q || 1;
      o.connect(f); f.connect(g);
    } else o.connect(g);
    if (opt.pan && A.ctx.createStereoPanner) {
      var p = A.ctx.createStereoPanner(); p.pan.value = opt.pan; g.connect(p); p.connect(dest);
    } else g.connect(dest);
    o.start(t0); o.stop(t0 + (opt.dur || 0.15) + 0.05);
  }

  function noise(opt) {
    if (!A.ctx || !A.noiseBuf) return;
    var t0 = now() + (opt.delay || 0);
    var src = A.ctx.createBufferSource();
    src.buffer = A.noiseBuf;
    src.loop = true;
    var f = A.ctx.createBiquadFilter();
    f.type = opt.filter || 'lowpass';
    f.frequency.setValueAtTime(opt.fc || 1200, t0);
    if (opt.fc1 != null) f.frequency.exponentialRampToValueAtTime(Math.max(20, opt.fc1), t0 + (opt.dur || 0.2));
    f.Q.value = opt.q || 0.8;
    var g = A.ctx.createGain();
    envelope(g, t0, opt.attack || 0.005, opt.dur || 0.2, opt.vol || 0.2);
    src.connect(f); f.connect(g); g.connect(A.sfx);
    src.start(t0, Math.random() * 1.5); src.stop(t0 + (opt.dur || 0.2) + 0.05);
  }

  var SFX = {
    ui: function () { tone({ f0: 880, f1: 1320, dur: 0.07, type: 'triangle', vol: 0.12 }); },
    tab: function () { tone({ f0: 620, f1: 930, dur: 0.06, type: 'square', vol: 0.06 }); },
    back: function () { tone({ f0: 660, f1: 330, dur: 0.09, type: 'triangle', vol: 0.1 }); },
    rifle: function () {
      tone({ f0: 1150, f1: 190, dur: 0.14, type: 'sawtooth', vol: 0.16 });
      tone({ f0: 2200, f1: 600, dur: 0.06, type: 'square', vol: 0.06 });
      noise({ dur: 0.09, vol: 0.1, filter: 'highpass', fc: 1400 });
    },
    vulcan: function () {
      tone({ f0: 700, f1: 320, dur: 0.045, type: 'square', vol: 0.07 });
      noise({ dur: 0.04, vol: 0.07, filter: 'bandpass', fc: 2200, q: 1.5 });
    },
    saber: function () {
      noise({ dur: 0.2, vol: 0.16, filter: 'bandpass', fc: 500, fc1: 3200, q: 1.8 });
      tone({ f0: 420, f1: 160, dur: 0.2, type: 'sawtooth', vol: 0.08 });
    },
    saberHit: function () {
      tone({ f0: 260, f1: 70, dur: 0.16, type: 'square', vol: 0.2 });
      noise({ dur: 0.14, vol: 0.2, filter: 'highpass', fc: 800, fc1: 200 });
      tone({ f0: 1800, f1: 900, dur: 0.07, type: 'triangle', vol: 0.1 });
    },
    hit: function () {
      noise({ dur: 0.06, vol: 0.12, filter: 'bandpass', fc: 1800, q: 2 });
      tone({ f0: 320, f1: 180, dur: 0.06, type: 'square', vol: 0.06 });
    },
    enemyShot: function () {
      tone({ f0: 340, f1: 120, dur: 0.16, type: 'sawtooth', vol: 0.07 });
    },
    beam: function () {
      tone({ f0: 1600, f1: 240, dur: 0.35, type: 'sawtooth', vol: 0.18 });
      tone({ f0: 700, f1: 140, dur: 0.4, type: 'square', vol: 0.1 });
      noise({ dur: 0.35, vol: 0.14, filter: 'bandpass', fc: 2400, fc1: 500, q: 1.2 });
    },
    explosion: function () {
      noise({ dur: 0.5, vol: 0.3, filter: 'lowpass', fc: 1400, fc1: 120 });
      tone({ f0: 130, f1: 32, dur: 0.5, type: 'sine', vol: 0.34 });
      tone({ f0: 70, f1: 28, dur: 0.6, type: 'triangle', vol: 0.22 });
    },
    bigExplosion: function () {
      noise({ dur: 1.1, vol: 0.42, filter: 'lowpass', fc: 1800, fc1: 70 });
      tone({ f0: 110, f1: 24, dur: 1.0, type: 'sine', vol: 0.45 });
      tone({ f0: 55, f1: 22, dur: 1.2, type: 'sawtooth', vol: 0.2 });
    },
    shield: function () {
      tone({ f0: 1200, f1: 760, dur: 0.12, type: 'triangle', vol: 0.12 });
      tone({ f0: 2400, f1: 1500, dur: 0.08, type: 'sine', vol: 0.06 });
    },
    guardHit: function () {
      tone({ f0: 1500, f1: 600, dur: 0.18, type: 'triangle', vol: 0.18 });
      noise({ dur: 0.1, vol: 0.12, filter: 'highpass', fc: 2000 });
    },
    dash: function () {
      noise({ dur: 0.22, vol: 0.16, filter: 'bandpass', fc: 380, fc1: 1800, q: 1.4 });
      tone({ f0: 180, f1: 420, dur: 0.18, type: 'sawtooth', vol: 0.06 });
    },
    flyStart: function () {
      tone({ f0: 130, f1: 520, dur: 0.45, type: 'sawtooth', vol: 0.16 });
      noise({ dur: 0.5, vol: 0.2, filter: 'bandpass', fc: 300, fc1: 1400, q: 1 });
    },
    flyEnd: function () { tone({ f0: 420, f1: 90, dur: 0.35, type: 'sawtooth', vol: 0.12 }); },
    land: function () {
      tone({ f0: 90, f1: 42, dur: 0.22, type: 'sine', vol: 0.26 });
      noise({ dur: 0.15, vol: 0.12, filter: 'lowpass', fc: 500 });
    },
    jump: function () { tone({ f0: 200, f1: 480, dur: 0.16, type: 'triangle', vol: 0.1 }); },
    skill: function () {
      tone({ f0: 320, f1: 1280, dur: 0.3, type: 'sawtooth', vol: 0.12 });
      noise({ dur: 0.3, vol: 0.1, filter: 'highpass', fc: 600, fc1: 3000 });
    },
    cutin: function () {
      tone({ f0: 110, f1: 55, dur: 0.35, type: 'square', vol: 0.16 });
      tone({ f0: 880, dur: 0.25, type: 'triangle', vol: 0.09 });
      noise({ dur: 0.3, vol: 0.14, filter: 'bandpass', fc: 1500, q: 1.3 });
    },
    alarm: function () { tone({ f0: 620, f1: 820, dur: 0.25, type: 'square', vol: 0.07 }); },
    victory: function () {
      var notes = [523, 659, 784, 1046, 1318];
      notes.forEach(function (f, i) { tone({ f0: f, dur: 0.3, type: 'triangle', vol: 0.14, delay: i * 0.11 }); });
      tone({ f0: 261, dur: 0.9, type: 'sawtooth', vol: 0.08, delay: 0.44 });
      tone({ f0: 784, dur: 0.9, type: 'triangle', vol: 0.09, delay: 0.44 });
    },
    fail: function () {
      var notes = [392, 330, 262, 196];
      notes.forEach(function (f, i) { tone({ f0: f, dur: 0.35, type: 'sawtooth', vol: 0.1, delay: i * 0.16 }); });
    },
    gachaCharge: function (dur) {
      dur = dur || 1.05;
      tone({ f0: 70, f1: 620, dur: dur, slide: dur, type: 'sawtooth', vol: 0.16, attack: 0.1, filter: 'lowpass', fc: 1800 });
      tone({ f0: 140, f1: 1240, dur: dur, slide: dur, type: 'square', vol: 0.05, attack: 0.2 });
      noise({ dur: dur, vol: 0.14, filter: 'bandpass', fc: 200, fc1: 3200, q: 2, attack: dur * 0.8 });
      /* 상승 비프 */
      for (var i = 0; i < 8; i++) {
        tone({ f0: 440 * Math.pow(1.122, i), dur: 0.05, type: 'square', vol: 0.04, delay: dur * (0.25 + i * 0.09) });
      }
    },
    gachaLaunch: function (rarity) {
      noise({ dur: 0.7, vol: 0.4, filter: 'lowpass', fc: 4000, fc1: 150 });
      tone({ f0: 150, f1: 30, dur: 0.8, type: 'sine', vol: 0.5 });
      tone({ f0: 90, f1: 40, dur: 0.6, type: 'sawtooth', vol: 0.2 });
      if (rarity === 'SSR' || rarity === 'UR') {
        tone({ f0: 1760, f1: 2640, dur: 0.5, type: 'sawtooth', vol: 0.12 });
        noise({ dur: 0.5, vol: 0.22, filter: 'highpass', fc: 2500, fc1: 6000 });
        tone({ f0: 60, f1: 30, dur: 1.2, type: 'sine', vol: 0.45, delay: 0.15 });
      }
      if (rarity === 'UR') {
        for (var i = 0; i < 5; i++) tone({ f0: 220 * (i + 1), f1: 440 * (i + 1), dur: 0.9, type: 'sawtooth', vol: 0.07, delay: i * 0.05, filter: 'lowpass', fc: 2400 });
        noise({ dur: 1.4, vol: 0.3, filter: 'bandpass', fc: 500, fc1: 5000, q: 0.8, delay: 0.1 });
      }
    },
    gachaReveal: function (rarity) {
      var seqs = {
        R:   [[659, 0], [880, 0.12], [1318, 0.24]],
        SR:  [[523, 0], [659, 0.1], [784, 0.2], [1046, 0.3], [1318, 0.42]],
        SSR: [[523, 0], [659, 0.09], [784, 0.18], [1046, 0.27], [1318, 0.36], [1568, 0.48], [2093, 0.62]],
        UR:  [[392, 0], [523, 0.08], [659, 0.16], [784, 0.24], [1046, 0.32], [1318, 0.4], [1568, 0.5], [2093, 0.62], [2637, 0.78]]
      };
      var seq = seqs[rarity] || seqs.R;
      var big = (rarity === 'SSR' || rarity === 'UR');
      seq.forEach(function (n, i) {
        tone({ f0: n[0], dur: big ? 0.45 : 0.24, type: 'triangle', vol: big ? 0.16 : 0.13, delay: n[1] });
        tone({ f0: n[0] / 2, dur: big ? 0.5 : 0.22, type: 'sawtooth', vol: big ? 0.06 : 0.04, delay: n[1], filter: 'lowpass', fc: 2200 });
        if (rarity === 'UR') tone({ f0: n[0] * 2, dur: 0.3, type: 'square', vol: 0.04, delay: n[1] });
      });
      if (big) {
        var chord = rarity === 'UR' ? [261, 329, 392, 523, 659] : [261, 329, 392, 523];
        chord.forEach(function (f) { tone({ f0: f, dur: 1.4, type: 'triangle', vol: 0.08, delay: 0.62, attack: 0.05 }); });
      }
      if (rarity === 'UR') noise({ dur: 1.4, vol: 0.16, filter: 'highpass', fc: 3000, fc1: 8000, delay: 0.5 });
    },
    gachaBeep: function (i) { tone({ f0: 1200 + (i || 0) * 80, dur: 0.05, type: 'square', vol: 0.05 }); }
  };

  A.play = function (name, opt) {
    if (!A.ctx) return;
    var fn = SFX[name];
    if (!fn) return;
    /* 같은 소리 폭주 방지 (10ms) */
    var t = performance.now();
    if (A._lastPlay[name] && t - A._lastPlay[name] < 18) return;
    A._lastPlay[name] = t;
    try { fn(opt); } catch (e) {}
  };

  /* 지속 루프 (플라이 제트) */
  A.setLoop = function (name, active, gainTarget) {
    if (!A.ctx) return;
    var L = A.loops[name];
    if (!L) {
      if (!active) return;
      try {
        var src = A.ctx.createBufferSource();
        src.buffer = A.noiseBuf; src.loop = true;
        var f = A.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = 0.9;
        var g = A.ctx.createGain(); g.gain.value = 0;
        src.connect(f); f.connect(g); g.connect(A.sfx); src.start();
        L = A.loops[name] = { src: src, f: f, g: g, active: false };
      } catch (e) { return; }
    }
    if (active && !L.active) L.active = true;
    var target = active ? (gainTarget == null ? 0.1 : gainTarget) : 0;
    try { L.g.gain.setTargetAtTime(target, A.ctx.currentTime, 0.08); } catch (e) {}
  };

  /* 간단한 전투 BGM (아르페지오 + 베이스) */
  var MUSIC = {
    battle: { bpm: 132, root: 110, pattern: [0, 7, 12, 15, 12, 7, 0, -5], bass: [0, 0, -5, -5, -3, -3, -7, -7] },
    hangar: { bpm: 84,  root: 98,  pattern: [0, 7, 12, 19, 12, 7], bass: [0, -5, 3, -2] }
  };
  A.startMusic = function (track) {
    if (!A.ctx) return;
    A.stopMusic();
    var M = MUSIC[track];
    if (!M) return;
    var step = 0;
    var tick = 60 / M.bpm / 2;
    A.music = setInterval(function () {
      if (!A.ctx || A.ctx.state !== 'running') return;
      try {
        var p = M.pattern[step % M.pattern.length];
        var b = M.bass[step % M.bass.length];
        var freq = M.root * Math.pow(2, p / 12);
        var t0 = A.ctx.currentTime;
        var o = A.ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = freq;
        var g = A.ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.07, t0 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + tick * 0.9);
        o.connect(g); g.connect(A.bgm); o.start(t0); o.stop(t0 + tick);
        if (step % 2 === 0) {
          var ob = A.ctx.createOscillator(); ob.type = 'sawtooth'; ob.frequency.value = M.root * Math.pow(2, b / 12) / 2;
          var gb = A.ctx.createGain();
          gb.gain.setValueAtTime(0.0001, t0); gb.gain.exponentialRampToValueAtTime(0.08, t0 + 0.03);
          gb.gain.exponentialRampToValueAtTime(0.0001, t0 + tick * 1.8);
          var fb = A.ctx.createBiquadFilter(); fb.type = 'lowpass'; fb.frequency.value = 500;
          ob.connect(fb); fb.connect(gb); gb.connect(A.bgm); ob.start(t0); ob.stop(t0 + tick * 2);
        }
        if (track === 'battle' && step % 4 === 0) {
          /* 하이햇 */
          var ns = A.ctx.createBufferSource(); ns.buffer = A.noiseBuf;
          var fh = A.ctx.createBiquadFilter(); fh.type = 'highpass'; fh.frequency.value = 6000;
          var gh = A.ctx.createGain(); gh.gain.setValueAtTime(0.05, t0); gh.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.05);
          ns.connect(fh); fh.connect(gh); gh.connect(A.bgm); ns.start(t0, Math.random()); ns.stop(t0 + 0.06);
        }
        step++;
      } catch (e) {}
    }, tick * 1000);
  };
  A.stopMusic = function () {
    if (A.music) { clearInterval(A.music); A.music = null; }
  };
})();
