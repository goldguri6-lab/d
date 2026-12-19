/* ONE MORE DUNGEON — Web Audio API synthesized SFX & ambient BGM */
(function () {
  'use strict';
  window.OMD = window.OMD || {};

  var ctx = null, master = null, sfxBus = null, musicBus = null;
  var sfxOn = true, musicOn = true;
  var unlocked = false;
  var musicTimer = null;
  var musicMode = 'menu';
  var step = 0;

  function ensure() {
    try {
      if (!ctx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        ctx = new AC();
        master = ctx.createGain(); master.gain.value = 0.6; master.connect(ctx.destination);
        sfxBus = ctx.createGain(); sfxBus.gain.value = 0.9; sfxBus.connect(master);
        musicBus = ctx.createGain(); musicBus.gain.value = 0.22; musicBus.connect(master);
      }
      if (ctx.state === 'suspended') { ctx.resume(); }
      return ctx;
    } catch (e) { return null; }
  }

  function now() { return ctx ? ctx.currentTime : 0; }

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
    var vol = (opt.vol === undefined ? 0.2 : opt.vol);
    var atk = opt.attack === undefined ? 0.008 : opt.attack;
    var dur = opt.dur || 0.15;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(opt.music ? musicBus : sfxBus);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }

  var noiseBuf = null;
  function getNoise() {
    if (!ctx) return null;
    if (!noiseBuf) {
      var len = ctx.sampleRate * 1.0;
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    return noiseBuf;
  }

  function noise(opt) {
    if (!sfxOn) return;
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
    filt.Q.value = opt.q || 0.8;
    var g = ctx.createGain();
    var vol = opt.vol === undefined ? 0.2 : opt.vol;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filt); filt.connect(g); g.connect(opt.music ? musicBus : sfxBus);
    src.start(t0); src.stop(t0 + dur + 0.03);
  }

  /* ---------- 개별 SFX ---------- */
  function chime(notes, spacing, vol, type) {
    notes.forEach(function (f, i) {
      tone({ freq: f, dur: 0.32, vol: vol || 0.12, type: type || 'sine', delay: i * (spacing || 0.07), attack: 0.01 });
    });
  }

  var SFX = {
    click: function () { tone({ freq: 620, slide: 880, dur: 0.06, vol: 0.1, type: 'triangle' }); },
    tab: function () { tone({ freq: 440, slide: 660, dur: 0.09, vol: 0.1, type: 'triangle' }); },
    open: function () { chime([523, 784], 0.06, 0.1); },
    close: function () { tone({ freq: 600, slide: 340, dur: 0.1, vol: 0.1, type: 'triangle' }); },
    error: function () { tone({ freq: 180, slide: 120, dur: 0.18, vol: 0.16, type: 'sawtooth' }); },
    hit: function () {
      noise({ dur: 0.12, vol: 0.22, freq: 900, freqTo: 200 });
      tone({ freq: 180, slide: 70, dur: 0.11, vol: 0.22, type: 'square' });
    },
    crit: function () {
      noise({ dur: 0.16, vol: 0.28, freq: 1800, freqTo: 300 });
      tone({ freq: 240, slide: 80, dur: 0.15, vol: 0.26, type: 'square' });
      tone({ freq: 1320, slide: 660, dur: 0.18, vol: 0.14, type: 'triangle' });
    },
    slash: function () { noise({ dur: 0.14, vol: 0.16, type: 'highpass', freq: 1800, freqTo: 600 }); },
    hurt: function () {
      tone({ freq: 240, slide: 90, dur: 0.2, vol: 0.2, type: 'sawtooth' });
      noise({ dur: 0.1, vol: 0.12, freq: 500 });
    },
    skill: function () {
      tone({ freq: 320, slide: 960, dur: 0.28, vol: 0.16, type: 'sawtooth' });
      chime([784, 988, 1175], 0.04, 0.08, 'triangle');
    },
    heal: function () { chime([523, 659, 784, 1047], 0.07, 0.13); },
    buff: function () { tone({ freq: 220, slide: 660, dur: 0.35, vol: 0.16, type: 'sawtooth' }); chime([440, 660], 0.08, 0.1); },
    coin: function () { tone({ freq: 988, dur: 0.08, vol: 0.1, type: 'square' }); tone({ freq: 1319, dur: 0.14, vol: 0.1, type: 'square', delay: 0.06 }); },
    chest: function () {
      chime([523, 659, 784, 1047, 1319], 0.055, 0.12, 'triangle');
      noise({ dur: 0.3, vol: 0.06, type: 'highpass', freq: 3000 });
    },
    levelup: function () { chime([523, 659, 784, 1047, 1319], 0.08, 0.14, 'triangle'); tone({ freq: 262, dur: 0.5, vol: 0.1, type: 'sine' }); },
    enhance: function () {
      noise({ dur: 0.12, vol: 0.2, freq: 2400, freqTo: 400, type: 'bandpass', q: 2 });
      tone({ freq: 880, slide: 1320, dur: 0.18, vol: 0.12, type: 'triangle', delay: 0.05 });
      tone({ freq: 1320, dur: 0.22, vol: 0.1, type: 'sine', delay: 0.12 });
    },
    synthesize: function () {
      tone({ freq: 220, slide: 880, dur: 0.4, vol: 0.15, type: 'sawtooth' });
      noise({ dur: 0.35, vol: 0.1, type: 'bandpass', freq: 800, freqTo: 4000, q: 1.2 });
      chime([660, 880, 1320], 0.07, 0.12, 'triangle');
    },
    floorClear: function () { chime([392, 523, 659, 784], 0.07, 0.13, 'triangle'); },
    victory: function () {
      chime([392, 523, 659, 784, 1047, 1319], 0.09, 0.15, 'triangle');
      tone({ freq: 196, dur: 0.8, vol: 0.12, type: 'sine' });
      noise({ dur: 0.6, vol: 0.07, type: 'highpass', freq: 2500 });
    },
    defeat: function () {
      chime([392, 349, 311, 262], 0.16, 0.14, 'sine');
      tone({ freq: 130, slide: 65, dur: 0.7, vol: 0.16, type: 'sawtooth' });
    },
    bossRoar: function () {
      tone({ freq: 110, slide: 55, dur: 0.5, vol: 0.24, type: 'sawtooth' });
      noise({ dur: 0.5, vol: 0.16, freq: 400, freqTo: 120 });
    },
    charge: function () {
      noise({ dur: 0.45, vol: 0.12, type: 'bandpass', freq: 200, freqTo: 3000, q: 1.5 });
      tone({ freq: 120, slide: 480, dur: 0.4, vol: 0.12, type: 'sawtooth' });
    },
    /* ---------- 타이밍 전투 전용 (칩튠/임팩트) ---------- */
    gaugeStart: function () {
      tone({ freq: 880, slide: 1320, dur: 0.07, vol: 0.09, type: 'square' });
    },
    gaugeTick: function (stage) {
      if (stage >= 2) tone({ freq: 1568, dur: 0.035, vol: 0.08, type: 'square' });
      else tone({ freq: 1046, dur: 0.03, vol: 0.055, type: 'square' });
    },
    swing: function () {
      noise({ dur: 0.07, vol: 0.13, type: 'highpass', freq: 2600, freqTo: 800 });
      tone({ freq: 520, slide: 240, dur: 0.05, vol: 0.05, type: 'triangle' });
    },
    perfectCrit: function () {
      // 금빛 크리티컬: 저음 임팩트 + 노이즈 + 반짝이는 아르페지오
      noise({ dur: 0.2, vol: 0.3, freq: 2600, freqTo: 180 });
      tone({ freq: 150, slide: 42, dur: 0.22, vol: 0.3, type: 'square' });
      tone({ freq: 75, slide: 38, dur: 0.26, vol: 0.22, type: 'triangle' });
      chime([1046, 1318, 1568, 2093], 0.032, 0.15, 'square');
      tone({ freq: 2093, dur: 0.28, vol: 0.08, type: 'triangle', delay: 0.09 });
      noise({ dur: 0.12, vol: 0.1, type: 'highpass', freq: 3200, delay: 0.05 });
    },
    goodHit: function () {
      noise({ dur: 0.1, vol: 0.2, freq: 1300, freqTo: 240 });
      tone({ freq: 233, slide: 98, dur: 0.11, vol: 0.2, type: 'square' });
      tone({ freq: 880, dur: 0.06, vol: 0.07, type: 'triangle' });
    },
    missWhiff: function () {
      noise({ dur: 0.18, vol: 0.1, type: 'highpass', freq: 1500, freqTo: 280 });
      tone({ freq: 294, slide: 110, dur: 0.18, vol: 0.12, type: 'sawtooth' });
      tone({ freq: 147, dur: 0.1, vol: 0.08, type: 'square', delay: 0.05 });
    },
    comboUp: function (n) {
      var base = 660 * Math.pow(1.059, Math.min(24, Math.max(0, n || 1)));
      tone({ freq: base, dur: 0.07, vol: 0.11, type: 'square' });
      tone({ freq: base * 1.5, dur: 0.1, vol: 0.09, type: 'square', delay: 0.055 });
      tone({ freq: base * 2, dur: 0.12, vol: 0.06, type: 'triangle', delay: 0.1 });
    },
    killBurst: function () {
      noise({ dur: 0.32, vol: 0.24, freq: 1600, freqTo: 110 });
      tone({ freq: 190, slide: 48, dur: 0.26, vol: 0.22, type: 'square' });
      chime([784, 1046, 1318], 0.04, 0.1, 'triangle');
    },
    killHeal: function () {
      // 초록빛 회복 차임
      chime([523, 659, 784, 1046], 0.055, 0.13, 'triangle');
      tone({ freq: 1568, dur: 0.22, vol: 0.06, type: 'sine', delay: 0.12 });
      tone({ freq: 1046, dur: 0.16, vol: 0.05, type: 'square', delay: 0.05 });
    },
    /* ---------- 체력 포션 ---------- */
    potionHeal: function () {
      // 보글거리는 물약 + 초록빛 상승 차임
      noise({ dur: 0.16, vol: 0.1, type: 'bandpass', freq: 500, freqTo: 1600, q: 2.5 });
      tone({ freq: 392, slide: 784, dur: 0.14, vol: 0.14, type: 'triangle' });
      chime([659, 880, 1175, 1568], 0.045, 0.11, 'triangle', 0.08);
      tone({ freq: 2093, dur: 0.26, vol: 0.05, type: 'sine', delay: 0.24 });
    },
    /* ---------- 적 공격 패링 ---------- */
    parryAlert: function () {
      // 적 공격 경보: 날카로운 두 번의 경고음
      tone({ freq: 1320, dur: 0.06, vol: 0.13, type: 'square' });
      tone({ freq: 1320, dur: 0.07, vol: 0.13, type: 'square', delay: 0.11 });
      tone({ freq: 660, slide: 990, dur: 0.16, vol: 0.07, type: 'triangle', delay: 0.01 });
    },
    parryTick: function (stage) {
      if (stage >= 2) tone({ freq: 1760, dur: 0.035, vol: 0.085, type: 'square' });
      else tone({ freq: 880, dur: 0.03, vol: 0.06, type: 'square' });
    },
    parryClang: function () {
      // 강한 금속 튕김(clang): 고역 배음 + 노이즈 + 짧은 저음 타격 + 반짝임
      noise({ dur: 0.11, vol: 0.26, type: 'highpass', freq: 3600, freqTo: 1400 });
      tone({ freq: 2093, dur: 0.2, vol: 0.16, type: 'square' });
      tone({ freq: 2793, dur: 0.24, vol: 0.12, type: 'triangle' });
      tone({ freq: 3136, slide: 1568, dur: 0.26, vol: 0.09, type: 'square', delay: 0.02 });
      tone({ freq: 130, slide: 60, dur: 0.18, vol: 0.2, type: 'square' });
      chime([1568, 2093, 2637], 0.03, 0.08, 'triangle', 0.04);
    },
    guardBlock: function () {
      // 둔탁한 가드: 낮은 노이즈 툭 + 짧은 금속 울림
      noise({ dur: 0.1, vol: 0.2, type: 'lowpass', freq: 700, freqTo: 180 });
      tone({ freq: 150, slide: 90, dur: 0.13, vol: 0.18, type: 'triangle' });
      tone({ freq: 520, slide: 300, dur: 0.1, vol: 0.07, type: 'square', delay: 0.01 });
    }
  };

  /* ---------- 가챠 등급별 연출 사운드 ---------- */
  function gacha(rarityKey) {
    if (!ensure()) return;
    switch (rarityKey) {
      case 'common':
        tone({ freq: 520, dur: 0.12, vol: 0.1, type: 'triangle' });
        break;
      case 'uncommon':
        chime([659, 880], 0.07, 0.12, 'triangle');
        break;
      case 'rare':
        noise({ dur: 0.3, vol: 0.1, type: 'highpass', freq: 1200, freqTo: 4000 });
        chime([659, 880, 1047, 1319], 0.07, 0.13, 'triangle');
        tone({ freq: 330, dur: 0.5, vol: 0.08, type: 'sine' });
        break;
      case 'epic':
        noise({ dur: 0.4, vol: 0.14, type: 'bandpass', freq: 400, freqTo: 4000 });
        chime([523, 784, 1047, 1319, 1568], 0.08, 0.15, 'triangle');
        tone({ freq: 131, dur: 0.7, vol: 0.14, type: 'sawtooth' });
        break;
      case 'legend':
        noise({ dur: 0.9, vol: 0.16, type: 'bandpass', freq: 150, freqTo: 5000, q: 1.2 });
        chime([392, 523, 659, 784, 1047, 1319, 1568, 2093], 0.09, 0.16, 'triangle');
        tone({ freq: 98, dur: 1.2, vol: 0.2, type: 'sawtooth' });
        noise({ dur: 0.5, vol: 0.2, freq: 1600, freqTo: 200 });
        break;
      case 'mythic':
        tone({ freq: 65, dur: 1.0, vol: 0.26, type: 'sawtooth' });
        noise({ dur: 1.2, vol: 0.18, type: 'bandpass', freq: 100, freqTo: 6000, q: 1.0 });
        chime([311, 370, 466, 622, 740, 932, 1245], 0.11, 0.17, 'triangle');
        noise({ dur: 0.4, vol: 0.26, freq: 2600, freqTo: 120, delay: 0.9 });
        tone({ freq: 130, slide: 440, dur: 0.8, vol: 0.16, type: 'sawtooth', delay: 0.15 });
        chime([1568, 1976, 2349], 0.05, 0.12, 'sine', 0.9);
        break;
      case 'transcend':
        //초월: 웅장한 다층 팡파르 + 종소리 + 폭발
        tone({ freq: 55, dur: 2.2, vol: 0.28, type: 'sawtooth' });
        noise({ dur: 0.6, vol: 0.2, type: 'bandpass', freq: 100, freqTo: 7000, q: 0.8 });
        chime([262, 330, 392, 523, 659, 784, 1047, 1319], 0.13, 0.17, 'sine');
        chime([1319, 1568, 1976, 2637, 3136], 0.12, 0.12, 'triangle', 1.0);
        noise({ dur: 0.5, vol: 0.3, freq: 3000, freqTo: 100, delay: 0.85 });
        tone({ freq: 196, dur: 1.6, vol: 0.16, type: 'triangle', delay: 0.85 });
        chime([1047, 1319, 1568, 2093, 2637, 3136, 3951], 0.07, 0.11, 'sine', 1.5);
        break;
      default:
        tone({ freq: 440, dur: 0.15, vol: 0.1 });
    }
  }

  /* ---------- 앰비언트 BGM ---------- */
  var MENU_SCALE = [146.8, 174.6, 196.0, 220.0, 261.6, 293.7, 349.2, 392.0]; // D minor-ish
  var BATTLE_SCALE = [110, 130.8, 146.8, 164.8, 196, 220, 261.6, 293.7];
  var MENU_PATTERN = [0, 2, 4, 3, 5, 4, 2, 1, 0, 2, 4, 6, 5, 4, 2, 0];
  var BATTLE_PATTERN = [0, 4, 2, 4, 3, 4, 1, 4, 0, 5, 2, 4, 3, 6, 1, 4];

  function musicTick() {
    if (!musicOn || !ctx || ctx.state !== 'running') return;
    var scale = musicMode === 'battle' ? BATTLE_SCALE : MENU_SCALE;
    var pat = musicMode === 'battle' ? BATTLE_PATTERN : MENU_PATTERN;
    var n = scale[pat[step % pat.length]];
    var vol = musicMode === 'battle' ? 0.13 : 0.1;
    // 리드 아르페지오
    tone({ freq: n, dur: 0.42, vol: vol, type: 'triangle', music: true, attack: 0.02 });
    if (step % 8 === 0) {
      // 저음 패드
      tone({ freq: n / 2, dur: 1.9, vol: 0.14, type: 'sine', music: true, attack: 0.08 });
      tone({ freq: n * 0.75, dur: 1.9, vol: 0.05, type: 'triangle', music: true, attack: 0.1 });
    }
    if (musicMode === 'battle' && step % 2 === 0) {
      noise({ dur: 0.07, vol: 0.07, type: 'lowpass', freq: 180, music: true });
    }
    if (step % 16 === 12) {
      tone({ freq: n * 2, dur: 0.9, vol: 0.05, type: 'sine', music: true, attack: 0.05 });
    }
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
