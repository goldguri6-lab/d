/* ONE MORE DUNGEON — lush dark-fantasy Web Audio SFX & ambient BGM
   Weighted blade impacts, resonant metallic clangs, crystalline chimes, layered gacha chords,
   all running through a generated hall reverb. No square-wave chiptune tones. */
(function () {
  'use strict';
  window.OMD = window.OMD || {};

  var ctx = null, master = null, sfxBus = null, musicBus = null, reverbIn = null;
  var sfxOn = true, musicOn = true;
  var unlocked = false;
  var musicTimer = null;
  var musicMode = 'menu';
  var step = 0;

  /* ---------- generated reverb impulse (dark hall) ---------- */
  function makeImpulse(seconds, decay) {
    var rate = ctx.sampleRate;
    var len = Math.floor(rate * seconds);
    var buf = ctx.createBuffer(2, len, rate);
    for (var ch = 0; ch < 2; ch++) {
      var data = buf.getChannelData(ch);
      var last = 0;
      for (var i = 0; i < len; i++) {
        var t = i / len;
        var white = Math.random() * 2 - 1;
        // simple one-pole lowpass to darken the tail
        last = last * 0.72 + white * 0.28;
        data[i] = last * Math.pow(1 - t, decay) * (1 - t * 0.2);
      }
    }
    return buf;
  }

  function ensure() {
    try {
      if (!ctx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        ctx = new AC();
        master = ctx.createGain(); master.gain.value = 0.62; master.connect(ctx.destination);
        // gentle master limiter so stacked impacts never clip
        var comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -14; comp.knee.value = 22; comp.ratio.value = 6; comp.attack.value = 0.004; comp.release.value = 0.2;
        comp.connect(master);
        sfxBus = ctx.createGain(); sfxBus.gain.value = 0.92; sfxBus.connect(comp);
        musicBus = ctx.createGain(); musicBus.gain.value = 0.24; musicBus.connect(comp);
        try {
          var conv = ctx.createConvolver();
          conv.buffer = makeImpulse(2.1, 2.4);
          reverbIn = ctx.createGain(); reverbIn.gain.value = 0.5;
          var wet = ctx.createGain(); wet.gain.value = 0.42;
          reverbIn.connect(conv); conv.connect(wet); wet.connect(comp);
        } catch (e) { reverbIn = null; }
      }
      if (ctx.state === 'suspended') { ctx.resume(); }
      return ctx;
    } catch (e) { return null; }
  }

  function now() { return ctx ? ctx.currentTime : 0; }

  function connectOut(g, opt) {
    var bus = opt && opt.music ? musicBus : sfxBus;
    g.connect(bus);
    if (reverbIn && opt && opt.wet) {
      var send = ctx.createGain();
      send.gain.value = Math.min(1, opt.wet);
      g.connect(send); send.connect(reverbIn);
    }
  }

  /* ---------- tone with optional filter and detune ---------- */
  function tone(opt) {
    if (!sfxOn && !opt.music) return;
    if (!ensure()) return;
    var t0 = now() + (opt.delay || 0);
    var osc = ctx.createOscillator();
    var g = ctx.createGain();
    osc.type = opt.type || 'sine';
    var f0 = opt.freq || 440;
    var f1 = opt.slide || f0;
    osc.frequency.setValueAtTime(f0, t0);
    if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + (opt.dur || 0.15));
    if (opt.detune) osc.detune.setValueAtTime(opt.detune, t0);
    var vol = (opt.vol === undefined ? 0.2 : opt.vol);
    var atk = opt.attack === undefined ? 0.01 : opt.attack;
    var dur = opt.dur || 0.15;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + Math.min(atk, dur * 0.5));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    if (opt.filter) {
      var filt = ctx.createBiquadFilter();
      filt.type = opt.filter; filt.frequency.value = opt.filterFreq || 1600; filt.Q.value = opt.q || 0.7;
      osc.connect(filt); filt.connect(g);
    } else {
      osc.connect(g);
    }
    connectOut(g, opt);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  var noiseBuf = null;
  function getNoise() {
    if (!ctx) return null;
    if (!noiseBuf) {
      var len = Math.floor(ctx.sampleRate * 1.2);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    return noiseBuf;
  }

  /* ---------- filtered noise (whooshes, impacts, shimmer) ---------- */
  function noise(opt) {
    if (!sfxOn && !opt.music) return;
    if (!ensure()) return;
    var t0 = now() + (opt.delay || 0);
    var dur = opt.dur || 0.15;
    var src = ctx.createBufferSource();
    src.buffer = getNoise();
    src.loop = true;
    var filt = ctx.createBiquadFilter();
    filt.type = opt.type || 'lowpass';
    filt.frequency.setValueAtTime(opt.freq || 1200, t0);
    if (opt.freqTo) filt.frequency.exponentialRampToValueAtTime(Math.max(40, opt.freqTo), t0 + dur);
    if (opt.freqMid) {
      var mid = opt.freqMid;
      filt.frequency.exponentialRampToValueAtTime(Math.max(40, mid), t0 + dur * 0.45);
      if (opt.freqTo) filt.frequency.exponentialRampToValueAtTime(Math.max(40, opt.freqTo), t0 + dur);
    }
    filt.Q.value = opt.q || 0.8;
    var g = ctx.createGain();
    var vol = opt.vol === undefined ? 0.2 : opt.vol;
    var atk = opt.attack === undefined ? 0.012 : opt.attack;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + Math.min(atk, dur * 0.5));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filt); filt.connect(g);
    connectOut(g, opt);
    src.start(t0); src.stop(t0 + dur + 0.05);
  }

  /* ---------- crystalline bell (inharmonic sine partials, long decay) ---------- */
  function bell(freq, dur, vol, delay, wet, bright) {
    var d = dur || 0.5, v = vol === undefined ? 0.12 : vol, dl = delay || 0;
    var w = wet === undefined ? 0.35 : wet;
    tone({ freq: freq, dur: d, vol: v, type: 'sine', delay: dl, attack: 0.006, wet: w });
    tone({ freq: freq * 2.004, dur: d * 0.62, vol: v * 0.42, type: 'sine', delay: dl, attack: 0.004, wet: w });
    tone({ freq: freq * 3.01, dur: d * 0.36, vol: v * (bright ? 0.24 : 0.13), type: 'sine', delay: dl, attack: 0.003, wet: w });
    if (bright) tone({ freq: freq * 4.98, dur: d * 0.22, vol: v * 0.1, type: 'sine', delay: dl, attack: 0.002, wet: w });
  }
  function chime(notes, spacing, vol, type) {
    // type is kept for API compatibility; bells are always used
    notes.forEach(function (f, i) {
      bell(f, 0.55 + (i * 0.03), vol || 0.12, i * (spacing || 0.07), 0.4, false);
    });
  }
  /* ---------- warm choir-like pad (detuned sines + soft filter) ---------- */
  function padChord(freqs, dur, vol, delay) {
    for (var i = 0; i < freqs.length; i++) {
      var f = freqs[i];
      tone({ freq: f, dur: dur, vol: vol, type: 'sine', delay: (delay || 0), attack: Math.min(0.35, dur * 0.35), wet: 0.5, detune: -6 });
      tone({ freq: f * 1.002, dur: dur, vol: vol * 0.7, type: 'triangle', delay: (delay || 0), attack: Math.min(0.35, dur * 0.35), wet: 0.45, detune: 6, filter: 'lowpass', filterFreq: Math.min(2200, f * 4) });
    }
  }
  function subThump(f0, f1, dur, vol, delay) {
    tone({ freq: f0, slide: f1, dur: dur, vol: vol, type: 'sine', delay: delay || 0, attack: 0.004, wet: 0.12 });
  }

  /* ---------- SFX ---------- */
  var SFX = {
    click: function () {
      tone({ freq: 980, slide: 780, dur: 0.05, vol: 0.08, type: 'triangle', wet: 0.15 });
      tone({ freq: 1960, dur: 0.03, vol: 0.03, type: 'sine' });
    },
    tab: function () {
      bell(659.3, 0.28, 0.07, 0, 0.3, false);
      bell(987.8, 0.3, 0.055, 0.045, 0.3, false);
    },
    open: function () {
      [523.3, 659.3, 784].forEach(function (f, i) { bell(f, 0.45, 0.075, i * 0.05, 0.4, false); });
    },
    close: function () {
      bell(784, 0.24, 0.06, 0, 0.3, false);
      bell(523.3, 0.3, 0.06, 0.05, 0.3, false);
    },
    error: function () {
      tone({ freq: 196, slide: 160, dur: 0.16, vol: 0.14, type: 'triangle', wet: 0.15 });
      tone({ freq: 146.8, slide: 120, dur: 0.2, vol: 0.12, type: 'sine', delay: 0.05 });
    },
    hit: function () {
      // weighted blade impact
      noise({ dur: 0.13, vol: 0.22, type: 'bandpass', freq: 1900, freqTo: 260, q: 0.9, wet: 0.18 });
      subThump(150, 48, 0.14, 0.26);
      tone({ freq: 620, slide: 300, dur: 0.09, vol: 0.06, type: 'triangle', wet: 0.2 });
    },
    crit: function () {
      noise({ dur: 0.18, vol: 0.28, type: 'bandpass', freq: 2600, freqTo: 220, q: 0.8, wet: 0.22 });
      subThump(140, 38, 0.2, 0.32);
      bell(1174.7, 0.5, 0.1, 0.02, 0.5, true);
      bell(1568, 0.55, 0.08, 0.07, 0.5, true);
      tone({ freq: 880, slide: 440, dur: 0.16, vol: 0.08, type: 'triangle', wet: 0.3 });
    },
    slash: function () {
      // airy weighted whoosh
      noise({ dur: 0.17, vol: 0.16, type: 'bandpass', freq: 500, freqMid: 2600, freqTo: 700, q: 1.1, wet: 0.15 });
    },
    hurt: function () {
      subThump(220, 70, 0.2, 0.24);
      noise({ dur: 0.14, vol: 0.14, type: 'lowpass', freq: 800, freqTo: 200, wet: 0.15 });
      tone({ freq: 196, slide: 98, dur: 0.16, vol: 0.09, type: 'triangle' });
    },
    skill: function () {
      noise({ dur: 0.35, vol: 0.12, type: 'bandpass', freq: 300, freqMid: 2400, freqTo: 1200, q: 1.0, wet: 0.3 });
      padChord([440, 659.3, 880], 0.55, 0.07, 0.02);
      bell(1318.5, 0.5, 0.08, 0.08, 0.5, true);
      bell(1760, 0.5, 0.06, 0.13, 0.5, true);
    },
    heal: function () {
      chime([523.3, 659.3, 784, 1046.5], 0.06, 0.1);
      padChord([261.6, 392], 0.6, 0.045, 0);
    },
    buff: function () {
      padChord([293.7, 440, 587.3], 0.5, 0.055, 0);
      bell(880, 0.4, 0.07, 0.08, 0.45, true);
    },
    coin: function () {
      bell(1318.5, 0.3, 0.07, 0, 0.35, true);
      bell(1760, 0.34, 0.06, 0.055, 0.35, true);
    },
    chest: function () {
      noise({ dur: 0.5, vol: 0.07, type: 'highpass', freq: 3200, wet: 0.4, attack: 0.05 });
      [523.3, 659.3, 784, 1046.5, 1318.5].forEach(function (f, i) { bell(f, 0.55, 0.085, i * 0.055, 0.5, true); });
    },
    levelup: function () {
      padChord([261.6, 329.6, 392], 0.9, 0.06, 0);
      [523.3, 659.3, 784, 1046.5, 1318.5, 1568].forEach(function (f, i) { bell(f, 0.6, 0.1, i * 0.07, 0.5, true); });
      subThump(131, 65, 0.6, 0.09);
    },
    enhance: function () {
      // anvil strike + rising sparkle
      noise({ dur: 0.12, vol: 0.18, type: 'bandpass', freq: 3200, freqTo: 900, q: 2.2, wet: 0.3 });
      [1244, 2489, 3720].forEach(function (f, i) { tone({ freq: f, dur: 0.3 - i * 0.06, vol: 0.08 - i * 0.02, type: 'sine', wet: 0.5 }); });
      subThump(180, 90, 0.12, 0.16);
      bell(1046.5, 0.5, 0.08, 0.12, 0.5, true);
      bell(1568, 0.5, 0.06, 0.18, 0.5, true);
    },
    synthesize: function () {
      noise({ dur: 0.5, vol: 0.1, type: 'bandpass', freq: 400, freqMid: 1800, freqTo: 4200, q: 1.4, wet: 0.4, attack: 0.12 });
      padChord([329.6, 493.9, 659.3], 0.8, 0.055, 0.1);
      [659.3, 880, 1318.5].forEach(function (f, i) { bell(f, 0.55, 0.085, 0.22 + i * 0.07, 0.5, true); });
    },
    floorClear: function () {
      [392, 523.3, 659.3, 784].forEach(function (f, i) { bell(f, 0.55, 0.095, i * 0.07, 0.45, false); });
    },
    victory: function () {
      padChord([261.6, 329.6, 392, 523.3], 1.4, 0.06, 0);
      [392, 523.3, 659.3, 784, 1046.5, 1318.5].forEach(function (f, i) { bell(f, 0.7, 0.1, i * 0.085, 0.5, true); });
      noise({ dur: 0.8, vol: 0.05, type: 'highpass', freq: 4200, wet: 0.5, attack: 0.1 });
    },
    defeat: function () {
      padChord([220, 261.6, 329.6], 1.3, 0.07, 0);
      [392, 349.2, 311.1, 261.6].forEach(function (f, i) { bell(f, 0.6, 0.09, i * 0.16, 0.5, false); });
      subThump(110, 48, 0.8, 0.14);
    },
    bossRoar: function () {
      subThump(96, 38, 0.7, 0.3);
      tone({ freq: 82, slide: 52, dur: 0.7, vol: 0.18, type: 'sawtooth', filter: 'lowpass', filterFreq: 320, q: 1.2, wet: 0.35 });
      tone({ freq: 123, slide: 61, dur: 0.6, vol: 0.1, type: 'triangle', filter: 'lowpass', filterFreq: 500, wet: 0.3 });
      noise({ dur: 0.6, vol: 0.16, type: 'lowpass', freq: 420, freqTo: 110, wet: 0.3 });
    },
    charge: function () {
      noise({ dur: 0.5, vol: 0.12, type: 'bandpass', freq: 180, freqTo: 3200, q: 1.6, wet: 0.3, attack: 0.18 });
      tone({ freq: 98, slide: 392, dur: 0.48, vol: 0.1, type: 'triangle', filter: 'lowpass', filterFreq: 1200, wet: 0.3 });
    },
    /* ---------- timing battle ---------- */
    gaugeStart: function () {
      // glass ping
      bell(1046.5, 0.22, 0.06, 0, 0.25, true);
    },
    gaugeTick: function (stage) {
      if (stage >= 2) tone({ freq: 1568, dur: 0.045, vol: 0.065, type: 'sine', wet: 0.2 });
      else tone({ freq: 1046.5, dur: 0.04, vol: 0.045, type: 'sine', wet: 0.15 });
    },
    swing: function () {
      noise({ dur: 0.1, vol: 0.14, type: 'bandpass', freq: 700, freqMid: 3000, freqTo: 1100, q: 1.2, wet: 0.12 });
      tone({ freq: 420, slide: 240, dur: 0.06, vol: 0.035, type: 'triangle' });
    },
    perfectCrit: function () {
      // golden critical: sub impact + metallic shimmer + bright bell arpeggio
      subThump(120, 34, 0.26, 0.34);
      noise({ dur: 0.22, vol: 0.26, type: 'bandpass', freq: 3000, freqTo: 220, q: 0.8, wet: 0.25 });
      [2093, 2637, 3136, 4186].forEach(function (f, i) { bell(f, 0.55, 0.085, i * 0.035, 0.55, true); });
      [1046.5, 1318.5].forEach(function (f, i) { bell(f, 0.7, 0.11, i * 0.02, 0.5, false); });
      noise({ dur: 0.35, vol: 0.06, type: 'highpass', freq: 5200, delay: 0.04, wet: 0.5 });
      tone({ freq: 523.3, dur: 0.4, vol: 0.07, type: 'triangle', filter: 'lowpass', filterFreq: 1800, wet: 0.4 });
    },
    goodHit: function () {
      subThump(160, 64, 0.13, 0.2);
      noise({ dur: 0.11, vol: 0.17, type: 'bandpass', freq: 1500, freqTo: 300, q: 0.9, wet: 0.16 });
      bell(880, 0.3, 0.06, 0.01, 0.3, false);
    },
    missWhiff: function () {
      noise({ dur: 0.22, vol: 0.1, type: 'bandpass', freq: 1600, freqMid: 700, freqTo: 240, q: 0.9, wet: 0.15 });
      tone({ freq: 294, slide: 147, dur: 0.22, vol: 0.08, type: 'triangle', filter: 'lowpass', filterFreq: 700 });
    },
    comboUp: function (n) {
      var base = 659.3 * Math.pow(1.05946, Math.min(20, Math.max(0, (n || 1) - 1)));
      bell(base, 0.3, 0.075, 0, 0.35, true);
      bell(base * 1.5, 0.32, 0.06, 0.055, 0.35, true);
    },
    killBurst: function () {
      subThump(150, 40, 0.28, 0.26);
      noise({ dur: 0.34, vol: 0.2, type: 'bandpass', freq: 2200, freqTo: 140, q: 0.7, wet: 0.3 });
      [784, 1046.5, 1318.5].forEach(function (f, i) { bell(f, 0.45, 0.07, 0.03 + i * 0.04, 0.45, false); });
    },
    killHeal: function () {
      // warm green crystal chimes
      [523.3, 659.3, 784, 1046.5].forEach(function (f, i) { bell(f, 0.55, 0.09, i * 0.055, 0.5, false); });
      padChord([261.6, 392], 0.6, 0.04, 0);
      bell(1568, 0.5, 0.05, 0.14, 0.55, true);
    },
    /* ---------- health potion ---------- */
    potionHeal: function () {
      noise({ dur: 0.2, vol: 0.09, type: 'bandpass', freq: 480, freqMid: 1200, freqTo: 1900, q: 2.4, wet: 0.25, attack: 0.04 });
      padChord([392, 523.3, 659.3], 0.6, 0.05, 0.02);
      [659.3, 880, 1174.7, 1568].forEach(function (f, i) { bell(f, 0.55, 0.08, 0.05 + i * 0.045, 0.5, false); });
      bell(2093, 0.55, 0.045, 0.26, 0.55, true);
    },
    /* ---------- enemy attack parry ---------- */
    parryAlert: function () {
      // crisp warning glass bells (two pulses)
      bell(1318.5, 0.26, 0.1, 0, 0.3, true);
      bell(1568, 0.26, 0.08, 0.03, 0.3, true);
      bell(1318.5, 0.28, 0.1, 0.12, 0.3, true);
      tone({ freq: 196, dur: 0.22, vol: 0.07, type: 'triangle', filter: 'lowpass', filterFreq: 600, wet: 0.2 });
    },
    parryTick: function (stage) {
      if (stage >= 2) tone({ freq: 1760, dur: 0.045, vol: 0.065, type: 'sine', wet: 0.2 });
      else tone({ freq: 880, dur: 0.04, vol: 0.045, type: 'sine', wet: 0.15 });
    },
    parryClang: function () {
      // resonant metallic shield clang — inharmonic partials + sharp transient + sub
      var partials = [523.3, 1387, 2065, 3067, 4230, 5610];
      partials.forEach(function (f, i) {
        tone({ freq: f, dur: 0.95 - i * 0.1, vol: 0.14 - i * 0.018, type: 'sine', attack: 0.002, wet: 0.55 });
        tone({ freq: f * 1.003, dur: 0.6 - i * 0.06, vol: 0.05 - i * 0.006, type: 'triangle', attack: 0.002, wet: 0.5 });
      });
      noise({ dur: 0.14, vol: 0.26, type: 'bandpass', freq: 4200, freqTo: 1600, q: 0.9, wet: 0.3 });
      subThump(150, 54, 0.22, 0.26);
      [1568, 2093, 2637].forEach(function (f, i) { bell(f, 0.6, 0.07, 0.03 + i * 0.03, 0.55, true); });
    },
    guardBlock: function () {
      // dull shield thud
      noise({ dur: 0.12, vol: 0.18, type: 'lowpass', freq: 720, freqTo: 160, wet: 0.15 });
      subThump(150, 76, 0.15, 0.2);
      tone({ freq: 392, slide: 294, dur: 0.16, vol: 0.07, type: 'triangle', filter: 'lowpass', filterFreq: 900, wet: 0.2 });
    }
  };

  /* ---------- gacha rarity reveal sound (layered chords & shimmer) ---------- */
  function gacha(rarityKey) {
    if (!sfxOn) return;
    if (!ensure()) return;
    switch (rarityKey) {
      case 'common':
        bell(523.3, 0.4, 0.08, 0, 0.35, false);
        break;
      case 'uncommon':
        [587.3, 880].forEach(function (f, i) { bell(f, 0.45, 0.085, i * 0.07, 0.4, false); });
        break;
      case 'rare':
        noise({ dur: 0.4, vol: 0.07, type: 'highpass', freq: 2400, wet: 0.45, attack: 0.08 });
        padChord([220, 329.6, 440], 0.7, 0.045, 0);
        [659.3, 880, 1046.5, 1318.5].forEach(function (f, i) { bell(f, 0.55, 0.09, i * 0.065, 0.5, false); });
        break;
      case 'epic':
        noise({ dur: 0.6, vol: 0.09, type: 'bandpass', freq: 500, freqMid: 2600, freqTo: 4600, q: 1.2, wet: 0.5, attack: 0.12 });
        padChord([196, 293.7, 392, 493.9], 1.1, 0.055, 0);
        [523.3, 784, 1046.5, 1318.5, 1568].forEach(function (f, i) { bell(f, 0.65, 0.095, i * 0.075, 0.5, true); });
        subThump(98, 65, 0.8, 0.08);
        break;
      case 'legend':
        noise({ dur: 1.0, vol: 0.11, type: 'bandpass', freq: 180, freqMid: 2600, freqTo: 5200, q: 1.1, wet: 0.55, attack: 0.2 });
        padChord([196, 293.7, 392, 493.9, 587.3], 1.6, 0.06, 0);
        [392, 523.3, 659.3, 784, 1046.5, 1318.5, 1568, 2093].forEach(function (f, i) { bell(f, 0.8, 0.1, i * 0.085, 0.55, true); });
        subThump(87.3, 43.7, 1.2, 0.16);
        noise({ dur: 0.5, vol: 0.16, type: 'bandpass', freq: 2400, freqTo: 180, wet: 0.3 });
        break;
      case 'mythic':
        subThump(65.4, 43.7, 1.4, 0.24);
        noise({ dur: 1.3, vol: 0.12, type: 'bandpass', freq: 120, freqMid: 2400, freqTo: 6200, q: 1.0, wet: 0.6, attack: 0.3 });
        padChord([155.6, 233.1, 311.1, 392, 466.2], 2.2, 0.06, 0.1);
        [311.1, 370, 466.2, 622.3, 740, 932.3, 1244.5].forEach(function (f, i) { bell(f, 0.9, 0.105, 0.1 + i * 0.11, 0.6, true); });
        [1244.5, 1568, 1864.7, 2489].forEach(function (f, i) { bell(f, 0.7, 0.075, 0.95 + i * 0.05, 0.6, true); });
        noise({ dur: 0.5, vol: 0.24, type: 'bandpass', freq: 3000, freqTo: 140, delay: 0.9, wet: 0.35 });
        break;
      case 'transcend':
        // grand layered fanfare: sub + choir pad + bell cascades + shimmer
        subThump(55, 36.7, 2.4, 0.26);
        noise({ dur: 0.7, vol: 0.18, type: 'bandpass', freq: 110, freqMid: 3200, freqTo: 7200, q: 0.8, wet: 0.6, attack: 0.25 });
        padChord([130.8, 196, 261.6, 329.6, 392, 523.3], 3.0, 0.058, 0.05);
        [261.6, 329.6, 392, 523.3, 659.3, 784, 1046.5, 1318.5].forEach(function (f, i) { bell(f, 1.1, 0.1, 0.05 + i * 0.13, 0.6, true); });
        [1318.5, 1568, 1976, 2637, 3136].forEach(function (f, i) { bell(f, 0.9, 0.075, 1.0 + i * 0.11, 0.6, true); });
        noise({ dur: 0.6, vol: 0.26, type: 'bandpass', freq: 3400, freqTo: 120, delay: 0.9, wet: 0.4 });
        subThump(98, 49, 1.6, 0.14, 0.9);
        [1046.5, 1318.5, 1568, 2093, 2637, 3136, 3951].forEach(function (f, i) { bell(f, 1.0, 0.07, 1.6 + i * 0.07, 0.65, true); });
        break;
      default:
        bell(440, 0.4, 0.08, 0, 0.3, false);
    }
  }

  /* ---------- ambient dark-fantasy BGM ---------- */
  var MENU_SCALE = [110, 130.81, 146.83, 164.81, 196, 220, 261.63, 293.66]; // D minor-ish (harp register ×2 below)
  var BATTLE_SCALE = [110, 130.81, 146.83, 164.81, 196, 220, 261.63, 293.66];
  var MENU_PATTERN = [0, 2, 4, 3, 5, 4, 2, 1, 0, 2, 4, 6, 5, 4, 2, 0];
  var BATTLE_PATTERN = [0, 4, 2, 4, 3, 4, 1, 4, 0, 5, 2, 4, 3, 6, 1, 4];

  function musicTick() {
    if (!musicOn || !ctx || ctx.state !== 'running') return;
    var scale = musicMode === 'battle' ? BATTLE_SCALE : MENU_SCALE;
    var pat = musicMode === 'battle' ? BATTLE_PATTERN : MENU_PATTERN;
    var n = scale[pat[step % pat.length]];
    var vol = musicMode === 'battle' ? 0.075 : 0.065;
    // soft harp / bell lead (an octave up for shimmer)
    bell(n * 2, 0.9, vol, 0, 0.55, false);
    if (step % 8 === 0) {
      // low pad drone
      var root = n / 2;
      padChord([root, root * 1.5], 2.6, 0.06, 0);
      tone({ freq: root * 0.5, dur: 2.8, vol: 0.08, type: 'sine', music: true, attack: 0.35, wet: 0.5 });
    }
    if (musicMode === 'battle') {
      if (step % 2 === 0) {
        // soft war-drum pulse
        subThump(92, 46, 0.16, 0.085);
        noise({ dur: 0.08, vol: 0.045, type: 'lowpass', freq: 240, freqTo: 90, music: true, wet: 0.15 });
      }
      if (step % 8 === 4) noise({ dur: 0.2, vol: 0.03, type: 'bandpass', freq: 1800, freqTo: 900, q: 1.4, music: true, wet: 0.3 });
    }
    if (step % 16 === 12) bell(n * 4, 1.1, 0.035, 0, 0.6, true);
    step++;
  }

  function startMusic() {
    if (!musicOn) return;
    if (!ensure()) return;
    if (musicTimer) return;
    musicTimer = setInterval(musicTick, musicMode === 'battle' ? 220 : 300);
  }
  function stopMusic() {
    if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
  }
  function setMusicMode(mode) {
    if (musicMode === mode) { if (mode !== 'off') startMusic(); return; }
    musicMode = mode;
    stopMusic();
    if (mode !== 'off' && musicOn && unlocked) startMusic();
  }

  function unlock() {
    if (unlocked) { if (ctx && ctx.state === 'suspended') ctx.resume(); return; }
    unlocked = true;
    if (ensure()) startMusic();
  }

  function sfx(name, arg) {
    if (!sfxOn) return;
    var fn = SFX[name];
    if (fn) { try { fn(arg); } catch (e) {} }
  }

  function setSfx(on) { sfxOn = !!on; }
  function setMusic(on) {
    musicOn = !!on;
    if (!musicOn) stopMusic();
    else if (unlocked) startMusic();
  }
  function isSfxOn() { return sfxOn; }
  function isMusicOn() { return musicOn; }

  OMD.audio = {
    ensure: ensure,
    unlock: unlock,
    sfx: sfx,
    gacha: gacha,
    startMusic: startMusic,
    stopMusic: stopMusic,
    setMusicMode: setMusicMode,
    setSfx: setSfx,
    setMusic: setMusic,
    isSfxOn: isSfxOn,
    isMusicOn: isMusicOn
  };
})();
