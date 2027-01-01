/* =========================================================================
   MONACO F1 — synthesized Web Audio: V6 hybrid engine, wet hiss, rain,
              barrier scrape, start-light beeps
   ========================================================================= */
(function () {
  const MF = (window.MF = window.MF || {});

  MF.Audio = function () {
    let ctx = null, master = null, eng = null, noiseBuf = null;
    let enabled = true, started = false;
    const S = { hiss: null, rain: null, scrape: null, scrapeGain: null, engGain: null, engFilter: null, osc: [], whine: null, whineGain: null, sub: null };

    function makeNoise(sec) {
      const len = Math.floor(ctx.sampleRate * sec);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      return buf;
    }

    function init() {
      if (started) return true;
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return false;
        ctx = new AC();
        master = ctx.createGain(); master.gain.value = enabled ? 0.5 : 0; master.connect(ctx.destination);
        noiseBuf = makeNoise(2.0);

        // ---- engine: stacked saw + square sub + turbo whine ----
        S.engFilter = ctx.createBiquadFilter(); S.engFilter.type = 'lowpass'; S.engFilter.frequency.value = 900; S.engFilter.Q.value = 2.2;
        S.engGain = ctx.createGain(); S.engGain.gain.value = 0.0;
        S.engFilter.connect(S.engGain); S.engGain.connect(master);
        for (let i = 0; i < 3; i++) {
          const o = ctx.createOscillator(); o.type = i === 2 ? 'square' : 'sawtooth';
          o.frequency.value = 120 + i * 30;
          const g = ctx.createGain(); g.gain.value = i === 2 ? 0.35 : 0.5;
          o.connect(g); g.connect(S.engFilter); o.start();
          S.osc.push({ o, g, det: i === 1 ? 1.007 : (i === 2 ? 0.5 : 1) });
        }
        // turbo / MGU-K whine
        S.whine = ctx.createOscillator(); S.whine.type = 'triangle'; S.whine.frequency.value = 900;
        S.whineGain = ctx.createGain(); S.whineGain.gain.value = 0.0;
        S.whine.connect(S.whineGain); S.whineGain.connect(master); S.whine.start();

        // ---- wet tyre hiss ----
        const hs = ctx.createBufferSource(); hs.buffer = noiseBuf; hs.loop = true;
        const hf = ctx.createBiquadFilter(); hf.type = 'bandpass'; hf.frequency.value = 2400; hf.Q.value = 0.7;
        S.hiss = ctx.createGain(); S.hiss.gain.value = 0.0;
        hs.connect(hf); hf.connect(S.hiss); S.hiss.connect(master); hs.start();

        // ---- rain ambience ----
        const rs = ctx.createBufferSource(); rs.buffer = noiseBuf; rs.loop = true;
        const rf = ctx.createBiquadFilter(); rf.type = 'lowpass'; rf.frequency.value = 1500; rf.Q.value = 0.4;
        S.rain = ctx.createGain(); S.rain.gain.value = 0.06;
        rs.connect(rf); rf.connect(S.rain); S.rain.connect(master); rs.start();

        // ---- barrier scrape ----
        const ss = ctx.createBufferSource(); ss.buffer = noiseBuf; ss.loop = true;
        const sf = ctx.createBiquadFilter(); sf.type = 'bandpass'; sf.frequency.value = 3200; sf.Q.value = 2.5;
        S.scrapeGain = ctx.createGain(); S.scrapeGain.gain.value = 0.0;
        ss.connect(sf); sf.connect(S.scrapeGain); S.scrapeGain.connect(master); ss.start();

        started = true;
        return true;
      } catch (e) { ctx = null; started = false; return false; }
    }

    function resume() { try { if (ctx && ctx.state === 'suspended') ctx.resume(); } catch (e) {} }

    return {
      start() { if (init()) resume(); },
      isStarted() { return started; },
      setEnabled(v) {
        enabled = !!v;
        try { if (master) master.gain.setTargetAtTime(enabled ? 0.5 : 0.0, ctx.currentTime, 0.05); } catch (e) {}
      },
      isEnabled() { return enabled; },
      update(st) {
        if (!started || !ctx) return;
        const t = ctx.currentTime;
        try {
          const rpm01 = Math.max(0, Math.min(1, st.rpm01 || 0));
          const f = 95 + rpm01 * 520 + (st.boost ? 35 : 0);
          for (const s of S.osc) s.o.frequency.setTargetAtTime(f * s.det, t, 0.035);
          S.whine.frequency.setTargetAtTime(700 + rpm01 * 2600 + (st.boost ? 500 : 0), t, 0.05);
          S.whineGain.gain.setTargetAtTime(0.012 + rpm01 * 0.035 + (st.boost ? 0.02 : 0), t, 0.05);
          S.engFilter.frequency.setTargetAtTime(500 + rpm01 * 2100 + (st.throttle || 0) * 900, t, 0.05);
          S.engGain.gain.setTargetAtTime(0.055 + (st.throttle || 0) * 0.13 + rpm01 * 0.05, t, 0.05);
          S.hiss.gain.setTargetAtTime(Math.min(0.16, (st.speed || 0) / 85 * 0.15), t, 0.08);
          S.scrapeGain.gain.setTargetAtTime(Math.min(0.3, (st.scrape || 0) * 0.3), t, 0.04);
        } catch (e) {}
      },
      scrape(v) { try { if (started && S.scrapeGain) S.scrapeGain.gain.setTargetAtTime(Math.min(0.35, v), ctx.currentTime, 0.03); } catch (e) {} },
      beep(freq, dur, gain) {
        if (!started || !enabled) return;
        try {
          const o = ctx.createOscillator(), g = ctx.createGain();
          o.type = 'square'; o.frequency.value = freq || 660;
          g.gain.value = 0.0001;
          g.gain.exponentialRampToValueAtTime(gain || 0.12, ctx.currentTime + 0.01);
          g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + (dur || 0.15));
          o.connect(g); g.connect(master); o.start(); o.stop(ctx.currentTime + (dur || 0.15) + 0.03);
        } catch (e) {}
      }
    };
  };
})();
