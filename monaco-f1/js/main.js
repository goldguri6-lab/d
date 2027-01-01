/* =========================================================================
   MONACO F1 — main game: state machine, spline physics, AI, cameras, HUD
   v2 overhaul: fixed steering direction, crisp physics, snappy countdown,
   visible wheel steering/spin, ERS flame, slipstream, broadcast HUD, callouts
   ========================================================================= */
(function () {
  const T = THREE;
  const MF = window.MF;
  const $ = id => document.getElementById(id);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  const TOTAL_LAPS = 3;
  const ROAD_HALF = 7.2;
  const LAT_LIMIT = ROAD_HALF - 0.95;
  const AI_NAMES = ['V. ROSSI', 'L. MARTIN', 'K. TANAKA', 'A. DUBOIS', 'M. SILVA'];
  const CAM_MODES = ['chase', 'tcam', 'bumper'];
  const CAM_LABELS = { chase: 'CHASE', tcam: 'T-CAM', bumper: 'BUMPER' };

  /* top speed envelope (m/s): 335 km/h flat out, 350 with ERS, 355 with ERS + slipstream */
  const VMAX_BASE = 93.2, VMAX_DRAFT = 96.2, VMAX_ERS = 97.6, VMAX_ERS_DRAFT = 99.0;
  const MAX_STEER_VIS = 0.42;   // rad — front wheel steering pivot
  const WHEEL_R = 0.36;

  /* barrier scrape friction (m/s²): base scrape + lateral slide + cornering load (sustained wall-riding bleeds real speed) */
  const WALL_DRAG = 9.5, WALL_DRAG_LAT = 1.1, WALL_DRAG_CURV = 1.2;

  /* ---------- difficulty presets: rival racecraft & pace (default PRO) ----------
     grip   : rival cornering grip (m/s²) — corner apex speed = sqrt(grip / curvature)
     top    : straight-line speed cap (m/s)   ersTop : cap while deploying ERS (m/s)
     react  : launch reaction window (s)      ersMin : battery floor before a rival deploys ERS
     rb*    : fair rubber band — player far ahead → push/ERS catch-up, player behind → slight ease       */
  const DIFF_ORDER = ['NORMAL', 'PRO', 'INSANE'];
  const DIFFS = {
    NORMAL: { grip: 21.1, top: 89.0, ersTop: 93.0, react: [0.07, 0.22], ersMin: 0.55, ersFree: false,
              rbUp: 1.060, rbUpTop: 1.025, rbDn: 0.930, rbDnTop: 0.985, rbFar: 0.885, rbFarTop: 0.960 },
    PRO:    { grip: 25.8, top: 92.0, ersTop: 96.2, react: [0.02, 0.10], ersMin: 0.14, ersFree: false,
              rbUp: 1.060, rbUpTop: 1.030, rbDn: 0.930, rbDnTop: 0.990, rbFar: 0.890, rbFarTop: 0.965 },
    INSANE: { grip: 29.2, top: 94.5, ersTop: 97.4, react: [0.00, 0.05], ersMin: 0.08, ersFree: true,
              rbUp: 1.070, rbUpTop: 1.030, rbDn: 0.985, rbDnTop: 0.995, rbFar: 0.965, rbFarTop: 0.975 }
  };
  let difficulty = 'PRO';

  /* ERS deployment zones for rivals: main start/finish straight + tunnel exit onto the harbor straight */
  function inErsZone(d) {
    d = TK.wrap(d);
    return d <= 362 || d >= 1630 || (d >= 980 && d <= 1108);
  }

  /* countdown: 1-2-3-4-5 fast F1 lights -> GO! (~3.2 s total) */
  const CD_START = 0.12, CD_STEP = 0.30;
  const RPM_SEGS = 15;

  /* ---------- globals ---------- */
  let renderer, scene, camera, sky, reflector, post, envMap, fog, sun, hemi, tunnelLights = [];
  let TK, world;
  let spray, sparks, rain;
  let clock = 0, raceTime = 0, realTime = 0, lastT = 0, frameCount = 0, fpsAvg = 30, lastFrameMs = 0;
  let state = 'boot';        // boot | title | countdown | racing | finished
  let fxOn = true, camMode = 'chase', modalPaused = false, simPaused = false;
  let camFree = null;
  let camShake = 0, hitCD = 0, tunnelFx = 0;
  let cdT = 0, lightsLit = -1, cdHold = 1.55, finishRevealT = 0, resultsShown = false;
  let lapToastT = 0, bigMsgT = 0, calloutT = 0, calloutCD = 0, posCD = 0;
  let playerLiveryIdx = 0;
  let curPos = 6;
  let autoThrottle = false, quality = 'high';
  let boostFx = 0, draftFx = 0;
  let renderDirty = true;   // when the simulation is frozen (test harness), only redraw on demand
  const R = [];
  const PLAYER_IDX = 5;
  const tmpCol = new T.Color();
  const _v1 = new T.Vector3(), _v2 = new T.Vector3();

  /* camera state */
  const camPos = new T.Vector3(0, 6, -20), camLook = new T.Vector3(0, 1, 0);
  let camFov = 62, camSnap = true;

  /* input */
  const keys = Object.create(null);
  const touch = { left: false, right: false, gas: false, brake: false, ers: false };
  const dbg = { autopilot: false };

  /* audio */
  const audio = MF.Audio();

  /* rpm led elements */
  let rpmSegs = [], rpmLedsEl = null;

  /* wet lens droplet overlay */
  const lens = { el: null, g: null, drops: [], W: 0, H: 0 };

  /* ================================================================== */
  async function boot() {
    const msg = $('bootMsg'), bar = $('bootBar');
    const step = async (pct, text) => { bar.style.width = pct + '%'; if (text) msg.textContent = text; await new Promise(r => setTimeout(r, 24)); };
    try {
      await step(6, 'WebGL 렌더러 초기화…');
      const canvas = $('gl');
      renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.setSize(window.innerWidth, window.innerHeight, false);
      renderer.outputColorSpace = T.SRGBColorSpace;
      renderer.toneMapping = T.NoToneMapping;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = T.PCFShadowMap;

      await step(14, '프로시저럴 텍스처 생성 (아스팔트·카본·파사드·관중…)');
      MF.buildTextures();

      await step(28, '모나코 서킷 스플라인 계산…');
      TK = MF.buildTrack();

      await step(38, '서킷·터널·아파트·요트·그랜드스탠드 건설…');
      scene = new T.Scene();
      camera = new T.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.2, 3400);
      world = MF.buildWorld(scene, TK);

      await step(60, '대기 산란 하늘·환경맵(PMREM) 굽는 중…');
      sky = MF.createSky(scene);
      envMap = MF.createEnvironment(renderer);
      scene.environment = envMap;
      fog = new T.FogExp2(MF.FOG_BASE.getHex(), 0.00175);
      scene.fog = fog;

      sun = new T.DirectionalLight(0xffb377, 2.7);
      sun.position.copy(MF.SUN_DIR).multiplyScalar(120);
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.camera.left = -42; sun.shadow.camera.right = 42; sun.shadow.camera.top = 42; sun.shadow.camera.bottom = -42;
      sun.shadow.camera.near = 20; sun.shadow.camera.far = 260;
      sun.shadow.bias = -0.0008;
      scene.add(sun); scene.add(sun.target);
      hemi = new T.HemisphereLight(0x8fa3d6, 0x2a1a14, 0.75);
      scene.add(hemi);
      for (let i = 0; i < 2; i++) { const pl = new T.PointLight(0xffa055, 0, 46, 2.0); scene.add(pl); tunnelLights.push(pl); }

      await step(74, '반사 셰이더·포스트프로세싱(블룸·모션블러·색보정)…');
      reflector = MF.Reflector(renderer, scene, sky.mesh);
      post = new MF.PostFX(renderer);
      resize();

      await step(82, 'F1 머신 6대 조립 (카본·클리어코트·타이어·레인라이트)…');
      spray = MF.PointPool(scene, 2600, { color: 0x96a9c2 });
      spray.mat.uniforms.uNear0.value = 1.6; spray.mat.uniforms.uNear1.value = 6.2;
      sparks = MF.PointPool(scene, 320, { color: 0xffb347, additive: true, soft: false });
      rain = MF.Rain(scene, 1800);

      const aiLiveries = [1, 2, 3, 4, 5, 6].filter(x => x !== playerLiveryIdx).slice(0, 5);
      for (let i = 0; i < 6; i++) {
        const isP = i === PLAYER_IDX;
        R.push(createRacer(i, isP ? playerLiveryIdx : aiLiveries[i], isP));
      }

      await step(92, 'UI 구성…');
      setupUI();
      placeOnGrid();
      toTitle(true);
      setFX(true);
      setTeamColor(playerLiveryIdx);

      await step(100, 'READY');
      $('boot').classList.add('out');
      setTimeout(() => { $('boot').style.display = 'none'; }, 600);
      lastT = performance.now();
      api.ready = true;
      requestAnimationFrame(loop);
    } catch (err) {
      console.error(err);
      msg.textContent = '오류: ' + (err && err.message ? err.message : err);
      msg.style.color = '#ff6b5a';
    }
  }

  /* ================================================================== */
  function createRacer(idx, liveryIdx, isPlayer) {
    const model = MF.buildCar(liveryIdx);
    scene.add(model.group);
    const lanes = [2.3, -2.3, 1.1, -1.2, 0.0, 0.0];
    return {
      idx, isPlayer, liveryIdx, model,
      prog: 0, dist: 0, lat: 0, latVel: 0, speed: 0,
      steerInput: 0, steerVis: 0, steerVisT: 0,
      throttle: 0, brake: 0, ers: 1, boost: false, draft: 0, gear: 1, rpm: 4200,
      laps: 0, lapStartTime: 0, lastLap: null, bestLap: null,
      finished: false, finishTime: null,
      scrape: 0, emitAcc: 0, wheelRot: 0, wheelTotal: 0, brakeOp: 0, flameK: 0, wall: 0, emberAcc: 0,
      secIdx: -1, secStart: 0, secBest: {},
      ai: isPlayer ? null : {
        name: AI_NAMES[idx] || ('AI ' + (idx + 1)),
        lane: lanes[idx],
        // pace spread across the grid (fastest starts mid-pack → the pack actually has to overtake)
        tempo: 0.962 + [2, 0, 4, 1, 3][idx] * 0.010 + (Math.random() - 0.5) * 0.004,
        phase: idx * 1.37, freq: 0.22 + idx * 0.03, react: 0
      }
    };
  }

  /* ================================================================== */
  function placeOnGrid() {
    for (let i = 0; i < 6; i++) {
      const r = R[i], g = TK.grid[i];
      r.prog = -(TK.startDist - g.dist); // negative distance behind the start line
      r.dist = TK.wrap(TK.startDist + r.prog);
      r.lat = g.lat; r.latVel = 0; r.speed = 0; r.steerInput = 0; r.steerVis = 0; r.steerVisT = 0;
      r.throttle = 0; r.brake = 0; r.ers = 1; r.boost = false; r.draft = 0; r.gear = 1; r.rpm = 4200;
      r.laps = 0; r.lapStartTime = 0; r.lastLap = null; r.bestLap = null;
      r.finished = false; r.finishTime = null; r.scrape = 0; r.emitAcc = 0; r.wheelRot = 0; r.wheelTotal = 0; r.brakeOp = 0;
      r.flameK = 0; r.wall = 0; r.emberAcc = 0; r.secIdx = -1; r.secStart = 0; r.secBest = {};
      if (r.ai) { const rr = (DIFFS[difficulty] || DIFFS.PRO).react; r.ai.react = rr[0] + Math.random() * (rr[1] - rr[0]); }
    }
    raceTime = 0; curPos = 6; camShake = 0; hitCD = 0; boostFx = 0; draftFx = 0; posCD = 0; calloutCD = 0;
    if (spray) spray.clear();
    if (sparks) sparks.clear();
    syncAllCars(0);
  }

  function toTitle(first) {
    state = 'title';
    modalPaused = false; simPaused = false; resultsShown = false; camFree = null;
    placeOnGrid();
    $('title').classList.remove('hide');
    $('hud').classList.add('hide');
    $('pause').classList.add('hide');
    $('results').classList.add('hide');
    $('lights').classList.add('hide');
    $('bigMsg').classList.add('hide');
    $('lapToast').classList.add('hide');
    hideCallout();
    if ($('draftBadge')) $('draftBadge').classList.add('hide');
    document.body.classList.remove('racing');
    if ($('touch')) $('touch').classList.add('hide');
    if (MF.world && MF.world.startLightMats) setStartLightsDOM(0, false), setStartLights3D(0);
    if (lens.g) lens.g.clearRect(0, 0, lens.W, lens.H);
    camSnap = true;
    renderDirty = true;
  }

  function startRace() {
    placeOnGrid();
    state = 'countdown';
    cdT = 0; lightsLit = -1; cdHold = 1.50 + Math.random() * 0.25; resultsShown = false; finishRevealT = 0;
    camMode = camMode === 'free' ? 'chase' : camMode;
    camFree = null; camSnap = true;
    $('title').classList.add('hide');
    $('results').classList.add('hide');
    $('pause').classList.add('hide');
    $('hud').classList.remove('hide');
    $('lights').classList.remove('hide');
    $('lights').classList.remove('out');
    $('lightsMsg').textContent = '';
    if ($('holdMsg')) $('holdMsg').classList.remove('hide');
    $('bigMsg').classList.add('hide');
    $('lapToast').classList.add('hide');
    hideCallout();
    if ($('draftBadge')) $('draftBadge').classList.add('hide');
    setStartLightsDOM(0, false); setStartLights3D(0);
    if ($('btnPause')) $('btnPause').classList.remove('on');
    document.body.classList.add('racing');
    if (isMobile()) $('touch').classList.remove('hide');
    modalPaused = false; simPaused = false;
    renderDirty = true;
  }

  const isMobile = () => document.body.classList.contains('mobile');

  /* ================================================================== */
  /*  COUNTDOWN                                                         */
  /* ================================================================== */
  function setStartLightsDOM(n, msgOut) {
    const cols = document.querySelectorAll('#lights .col');
    cols.forEach((c, i) => c.classList.toggle('on', i < n));
  }
  function setStartLights3D(n) {
    const mats = MF.world && MF.world.startLightMats; if (!mats) return;
    for (let i = 0; i < mats.length; i++) {
      if (i < n) mats[i].color.setRGB(5.5, 0.28, 0.14); else mats[i].color.setRGB(0.10, 0.012, 0.012);
    }
  }
  function updateCountdown(dt) {
    cdT += dt;
    const p = R[PLAYER_IDX];
    // controls are LIVE on the grid: rev with ▲/GAS, turn the steering wheel / front wheels while waiting
    const inp = dbg.autopilot ? { throttle: 1, brake: 0, steer: 0, ers: false } : readPlayerInput();
    p.throttle = inp.throttle; p.brake = inp.brake;
    p.steerInput += (inp.steer - p.steerInput) * Math.min(1, 12 * dt);
    p.steerVis = p.steerInput;
    p.rpm += ((inp.throttle ? 12600 : 5200) - p.rpm) * Math.min(1, dt * 6.0);
    p.gear = 1;
    updateCarVisual(p, dt);

    const lit = clamp(Math.floor((cdT - CD_START) / CD_STEP) + 1, 0, 5);
    if (cdT < CD_START) { if (lightsLit !== 0) { lightsLit = 0; setStartLightsDOM(0); setStartLights3D(0); } }
    else if (lit !== lightsLit && lit <= 5) {
      lightsLit = lit; setStartLightsDOM(lit); setStartLights3D(lit);
      audio.beep(440 + lit * 46, 0.13, 0.11);
    }
    if (lightsLit >= 5 && cdT > CD_START + 5 * CD_STEP + cdHold) lightsOut();
  }
  function lightsOut() {
    setStartLightsDOM(0); setStartLights3D(0);
    $('lights').classList.add('out');
    if ($('holdMsg')) $('holdMsg').classList.add('hide');
    audio.beep(980, 0.5, 0.16);
    showBigMsg('LIGHTS OUT!', 1.4);
    state = 'racing'; raceTime = 0;
    for (const r of R) { r.lapStartTime = 0; r.secIdx = -1; r.secStart = 0; }
    setTimeout(() => { if (state === 'racing') $('lights').classList.add('hide'); }, 1200);
  }
  function showBigMsg(txt, t) { const el = $('bigMsg'); el.textContent = txt; el.style.opacity = 1; el.classList.remove('hide'); bigMsgT = t; }
  function showLapToast(html, t) { const el = $('lapToast'); el.innerHTML = html; el.classList.remove('hide'); lapToastT = t; }

  /* ---------- animated callouts (OVERTAKE / FASTEST LAP / SECTOR PURPLE / FINAL LAP) ---------- */
  function showCallout(kind, main, sub, t) {
    if (calloutCD > 0 && calloutT > 0 && t < calloutT) return;
    const el = $('callout'); if (!el) return;
    const m = $('calloutMain'), s = $('calloutSub');
    if (m) m.textContent = main;
    if (s) s.textContent = sub || '';
    el.className = 'callout ' + kind;
    // restart CSS animation
    void el.offsetWidth;
    el.classList.add('show');
    calloutT = t || 1.6; calloutCD = 0.55;
  }
  function hideCallout() { calloutT = 0; const el = $('callout'); if (el) el.className = 'callout hide'; }

  /* ================================================================== */
  /*  INPUT                                                             */
  /* ================================================================== */
  const BLOCK_KEYS = { ArrowUp: 1, ArrowDown: 1, ArrowLeft: 1, ArrowRight: 1, Space: 1 };
  function normCode(e) {
    if (e.code) return e.code;
    const k = e.key; if (!k) return '';
    if (k === ' ' || k === 'Spacebar') return 'Space';
    if (k === 'Shift') return 'ShiftLeft';
    if (k === 'Up') return 'ArrowUp';
    if (k === 'Down') return 'ArrowDown';
    if (k === 'Left') return 'ArrowLeft';
    if (k === 'Right') return 'ArrowRight';
    if (k.length === 1) return 'Key' + k.toUpperCase();
    return k;
  }

  function readPlayerInput() {
    const up = keys.KeyW || keys.ArrowUp;
    const down = keys.KeyS || keys.ArrowDown;
    const left = keys.KeyA || keys.ArrowLeft;      // +1 = LEFT
    const right = keys.KeyD || keys.ArrowRight;    // -1 = RIGHT
    const ers = keys.ShiftLeft || keys.ShiftRight || keys.Space;
    const gas = up || touch.gas || (autoThrottle && !down && !touch.brake);
    return {
      throttle: (gas && !down && !touch.brake) ? 1 : 0,
      brake: (down || touch.brake) ? 1 : 0,
      steer: ((left || touch.left) ? 1 : 0) - ((right || touch.right) ? 1 : 0),
      ers: !!(ers || touch.ers)
    };
  }

  function aiControl(r, dt) {
    const ai = r.ai || (r.ai = { tempo: 1.0, lane: 0, phase: 0, freq: 0.25, react: 0 });
    const D = DIFFS[difficulty] || DIFFS.PRO;
    const isP = r.idx === PLAYER_IDX;                 // autopilot player (demo / test driver)
    if (!isP && raceTime < (ai.react || 0)) return { thr: 0, brk: 0, latVel: 0, ers: false, grip: D.grip };
    const v = r.speed, dist = r.dist;
    const tempo = (ai.tempo !== undefined ? ai.tempo : (ai.skill !== undefined ? ai.skill : 1)) * (isP ? 0.985 : 1);

    /* ---- fair rubber band: player far ahead → full push + ERS catch-up; player behind → slight ease ---- */
    let rbGrip = 1, rbTop = 1, catchUp = false;
    if (!isP) {
      const gap = R[PLAYER_IDX].prog - r.prog;        // > 0 → rival is behind the player
      if (gap > 15) { catchUp = true; rbGrip = D.rbUp; rbTop = D.rbUpTop; }
      if (gap > 75) { rbGrip = D.rbUp + 0.025; rbTop = D.rbUpTop + 0.01; }
      else if (gap < -25) { rbGrip = D.rbDn; rbTop = D.rbDnTop; }
      if (gap < -75) { rbGrip = D.rbFar; rbTop = D.rbFarTop; }
    }

    const gripBase = isP ? 25.5 : D.grip;
    const gripEff = gripBase * tempo * rbGrip;

    /* ---- corner speed envelope (braking-aware lookahead) ---- */
    let vC = 1e9;
    const look = 12 + v * 1.65;
    for (let k = 0; k < 10; k++) {
      const dl = (k / 9) * look;
      const kap = Math.abs(TK.curvAt(dist + dl));
      const vc = Math.sqrt(gripEff / Math.max(kap, 1e-4));
      const va = Math.sqrt(vc * vc + 2 * 33 * dl);
      if (va < vC) vC = va;
    }

    /* ---- ERS: main straight & tunnel exit, full catch-up deployment when chasing the player ---- */
    const capBase = D.top * tempo * rbTop;
    const capErs = D.ersTop * tempo * rbTop;
    let useErs = false;
    if (r.ers > (isP ? 0.35 : D.ersMin) && v > 14 && vC > capBase * 1.002) {
      if (isP) useErs = true;                                  // autopilot reference: ERS on straights
      else if (catchUp) useErs = true;                         // full ERS catch-up mode
      else if (inErsZone(dist) && v > 40) useErs = true;       // main straight + tunnel exit (deploys at 145+ km/h)
      else if (D.ersFree && v > 55 && Math.abs(TK.curvAt(dist + 25)) < 0.006) useErs = true;   // INSANE: short bursts
    }
    let cap = useErs ? capErs : capBase;
    if (r.draft) cap = Math.max(cap, (useErs ? VMAX_ERS_DRAFT : VMAX_DRAFT) * tempo);
    let vT = Math.min(vC, cap);

    /* ---- lane pick: weave + clean overtake of the car ahead (never a slow conga line) ---- */
    let laneTarget = ai.lane + Math.sin(realTime * ai.freq + ai.phase) * 1.15;
    let vLimit = 1e9, nearest = 1e9;
    for (let j = 0; j < 6; j++) {
      if (j === r.idx) continue;
      const o = R[j];
      const dgap = o.prog - r.prog;
      if (dgap <= 0.15 || dgap > 9 + v * 0.24) continue;
      const dl = o.lat - r.lat;
      if (Math.abs(dl) > 3.5) continue;
      if (dgap < nearest) {
        nearest = dgap;
        let best = null;
        for (let s = 1; s >= -1; s -= 2) {
          const tgt = o.lat + s * 3.2;
          if (tgt > 4.75 || tgt < -4.75) continue;
          let occ = false;
          for (let q = 0; q < 6; q++) {
            if (q === r.idx || q === j) continue;
            const c = R[q], qg = c.prog - r.prog;
            if (qg > -5.5 && qg < 13 + v * 0.22 && Math.abs(c.lat - tgt) < 2.75) { occ = true; break; }
          }
          const sc = (occ ? -20 : 0) + (s === (dl >= 0 ? -1 : 1) ? 1.4 : 0) - Math.abs(tgt - ai.lane) * 0.22 + (s > 0 ? 0.03 : 0);
          if (!best || sc > best.sc) best = { sc, tgt, occ };
        }
        if (best) {
          laneTarget = clamp(best.tgt, -4.7, 4.7);
          if (best.occ) { if (dgap < 5.0 + v * 0.06) vLimit = Math.min(vLimit, o.speed * 0.985); }
          else if (Math.abs(o.lat - r.lat) < 2.3 && dgap < 3.4 + v * 0.05) vLimit = Math.min(vLimit, o.speed + 2.2);
        } else {
          // boxed in: tuck in behind cleanly and wait for a gap
          laneTarget = clamp(o.lat + (dl >= 0 ? -1.8 : 1.8), -4.7, 4.7);
          if (dgap < 5.5 + v * 0.06) vLimit = Math.min(vLimit, o.speed * 0.985);
        }
      }
      if (dgap < 2.6 + v * 0.028 && Math.abs(dl) < 1.9) vLimit = Math.min(vLimit, o.speed * 0.995);
    }
    vT = Math.min(vT, vLimit);
    laneTarget = clamp(laneTarget, -4.7, 4.7);

    const lvMax = Math.max(7.2, gripEff * 0.46);
    let latVel = clamp((laneTarget - r.lat) * 1.7 - r.latVel * 0.3, -lvMax, lvMax);
    // feed-forward the centrifugal drift so the car holds its lane through corners
    const aCentNow = -TK.curvAt(dist) * v * v;
    latVel = clamp(latVel - 0.34 * aCentNow, -lvMax, lvMax);
    if (r.lat > 4.6) latVel -= (r.lat - 4.6) * 4.5;
    if (r.lat < -4.6) latVel -= (r.lat + 4.6) * 4.5;
    latVel = clamp(latVel, -lvMax, lvMax);
    let thr = 0, brk = 0;
    if (v < vT - 0.6) thr = 1;
    else if (v > vT + 0.8) { thr = 0; brk = clamp((v - vT) / 5, 0, 1); }
    else thr = 0.45;
    return { thr, brk, latVel, ers: useErs, grip: gripEff };
  }

  function computeDraft(r) {
    if (r.speed < 10) { r.draft = 0; return; }
    let d = 0;
    const reach = 5.5 + r.speed * 0.22;
    for (const o of R) {
      if (o === r) continue;
      const gap = o.prog - r.prog;
      if (gap > 2.0 && gap < reach && Math.abs(o.lat - r.lat) < 3.0) { d = 1; break; }
    }
    r.draft = d;
  }

  function integrateCar(r, dt, ctl, isAI) {
    r.throttle = ctl.throttle; r.brake = ctl.brake;
    const v = r.speed, L = TK.L;
    const isP = r.isPlayer && !dbg.autopilot;
    const curv = TK.curvAt(r.dist);
    const aCent = -curv * v * v;

    /* ------ lateral: crisp arcade steering (positive lat = LEFT) ------ */
    let desired;
    if (isP) {
      const taper = 1 - 0.34 * clamp((v - 68) / 30, 0, 1);     // a little calmer at 300+ km/h
      desired = r.steerInput * Math.min(11.0, v * 0.21) * Math.min(1, v / 4.5) * taper;
      const grip = 26.0;
      const aWant = clamp((desired - r.latVel) / 0.14, -grip, grip);
      r.latVel += (aCent * 0.38 + aWant) * dt;                 // 62 % of centrifugal drift auto-compensated
    } else {
      desired = ctl.latVelDesired || 0;
      const aGrip = ctl.aGrip || 22.0 * (r.ai ? (r.ai.tempo || r.ai.skill || 1) : 1);
      const aWant = clamp((desired - r.latVel) / 0.30, -aGrip, aGrip);
      r.latVel += (aCent + aWant) * dt;
    }
    r.lat += r.latVel * dt;

    /* ------ ERS ------ */
    const boost = !!(ctl.ers && r.ers > 0.02 && ctl.throttle > 0.1 && v > 1);
    r.boost = boost;
    if (boost) r.ers = Math.max(0, r.ers - 0.22 * dt);
    else if (ctl.brake > 0.1) r.ers = Math.min(1, r.ers + 0.30 * dt);
    else r.ers = Math.min(1, r.ers + 0.05 * dt);

    /* ------ longitudinal: explosive, snappy F1 arcade curve ------ */
    let vmax = VMAX_BASE;
    if (r.draft) vmax = VMAX_DRAFT;
    if (boost) vmax = r.draft ? VMAX_ERS_DRAFT : VMAX_ERS;
    if (ctl.throttle > 0.05) {
      let acc = 17.6 * (1 - Math.pow(Math.min(1, v / vmax), 2.4));
      if (boost) acc = acc * 1.22 + 1.0;
      else if (r.draft) acc += 0.55;
      acc *= (0.30 + 0.70 * ctl.throttle);
      r.speed = Math.max(0, v + acc * dt);
    } else {
      r.speed = Math.max(0, v - (0.00026 * v * v + 0.35) * dt);
    }
    if (ctl.brake > 0.05) r.speed = Math.max(0, r.speed - 34.0 * ctl.brake * dt);

    /* ------ barrier: smooth deflect + wall-ride, never kills momentum ------ */
    if (Math.abs(r.lat) > LAT_LIMIT) {
      const sgn = Math.sign(r.lat);
      r.lat = sgn * LAT_LIMIT;
      const outward = r.latVel * sgn;
      if (outward > 0.05) {
        const imp = outward;
        r.latVel = -sgn * Math.min(2.8, imp * 0.22);
        if (imp > 0.9) {
          r.speed *= (1 - Math.min(0.055, imp * 0.0045));
          r.scrape = Math.max(r.scrape, Math.min(1, 0.35 + imp * 0.12));
          if (r.isPlayer) {
            spawnSparks(r, 14 + Math.floor(imp * 2.5));
            camShake = Math.max(camShake, Math.min(0.75, 0.14 + imp * 0.07));
            audio.scrape(0.55);
          }
        }
      }
      // wall-ride drag: sustained scraping across corners bleeds real speed (light grazes stay smooth)
      r.speed = Math.max(0, r.speed - (WALL_DRAG + WALL_DRAG_LAT * Math.abs(r.latVel) + WALL_DRAG_CURV * Math.abs(aCent)) * dt);
      r.scrape = Math.max(r.scrape, 0.45);
      r.wall = 1;
      if (r.isPlayer && Math.random() < dt * 26) spawnSparks(r, 3);
    } else {
      r.wall = Math.max(0, (r.wall || 0) - dt * 8);
    }
    r.scrape = Math.max(0, r.scrape - dt * 3.2);

    /* ------ gear + rpm ------ */
    const thr = [0, 14, 25, 37, 49, 61, 73, 85, 100];
    let g = 1; while (g < 8 && r.speed >= thr[g]) g++;
    r.gear = g;
    const frac = clamp((r.speed - thr[g - 1]) / (thr[g] - thr[g - 1]), 0, 1);
    r.rpm = 4200 + frac * 9600 + ((ctl.throttle > 0.5 && r.speed < 3) ? 3000 : 0);

    /* ------ progress ------ */
    r.prog += r.speed * dt;
    r.dist = TK.wrap(TK.startDist + r.prog);

    /* ------ steering visual ------ */
    if (isP) r.steerVisT = r.steerInput;
    else r.steerVisT = clamp(desired / 6.0, -1, 1);
    r.steerVis += (r.steerVisT - r.steerVis) * Math.min(1, 13 * dt);

    /* ------ laps ------ */
    const lapsNow = r.prog > 0 ? Math.floor(r.prog / L) : 0;
    if (lapsNow > r.laps) {
      r.laps = lapsNow;
      const lt = raceTime - r.lapStartTime;
      r.lastLap = lt;
      const isBest = (r.bestLap === null || lt < r.bestLap);
      if (isBest) r.bestLap = lt;
      r.lapStartTime = raceTime;
      if (r.isPlayer && r.laps < TOTAL_LAPS) {
        let overall = true;
        for (const o of R) { if (o !== r && o.bestLap !== null && o.bestLap < lt) { overall = false; break; } }
        onPlayerLap(r.laps, lt, isBest, overall);
      }
      if (r.laps >= TOTAL_LAPS && !r.finished) {
        r.finished = true; r.finishTime = raceTime;
        if (r.isPlayer) onPlayerFinish();
      }
    }
  }

  function onPlayerLap(lapsDone, lt, isBest, overallFastest) {
    const nextLap = Math.min(TOTAL_LAPS, lapsDone + 1);
    if (lapsDone === TOTAL_LAPS - 1) {
      showCallout('final', 'FINAL LAP', 'LAP ' + TOTAL_LAPS + '/' + TOTAL_LAPS + ' · P' + curPos, 2.4);
    } else if (isBest && overallFastest) {
      showCallout('fastest', 'FASTEST LAP', fmtTime(lt), 2.2);
    } else if (isBest) {
      showCallout('fastest', 'PERSONAL BEST', fmtTime(lt), 2.0);
    }
    const txt = 'LAP ' + nextLap + '/' + TOTAL_LAPS + (isBest ? ' · BEST' : '') + '<b>' + fmtTime(lt) + '</b>';
    showLapToast(txt, 2.8);
  }

  function sectionIndexAt(d) {
    const secs = TK.sections;
    for (let i = 0; i < secs.length; i++) if (d >= secs[i].a && d < secs[i].b) return i;
    return -1;
  }

  function updateSectors(p) {
    const si = sectionIndexAt(p.dist);
    if (si < 0 || si === p.secIdx) return;
    if (p.secIdx >= 0 && p.secStart > 0 && raceTime - p.secStart > 1.0) {
      const st = raceTime - p.secStart;
      const prev = p.secBest[p.secIdx];
      if (prev !== undefined && st < prev - 0.03) {
        p.secBest[p.secIdx] = st;
        showCallout('purple', 'SECTOR PURPLE', 'S' + (p.secIdx + 1) + ' · ' + st.toFixed(2) + 's', 1.5);
      } else if (prev === undefined) {
        p.secBest[p.secIdx] = st;
      }
    }
    p.secIdx = si; p.secStart = raceTime;
  }

  function onPlayerFinish() {
    state = 'finished';
    finishRevealT = 1.0;
    const sorted = ranked();
    curPos = sorted.indexOf(R[PLAYER_IDX]) + 1;
    showBigMsg(curPos === 1 ? '🏆 VICTORY IN MONACO!' : 'FINISH · P' + curPos, 1.0);
    hideCallout();
  }

  function ranked() {
    return R.slice().sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.prog - a.prog;
    });
  }

  function separateCars(dt) {
    hitCD = Math.max(0, hitCD - dt);
    for (let i = 0; i < 6; i++) {
      for (let j = i + 1; j < 6; j++) {
        const a = R[i], b = R[j];
        const dp = b.prog - a.prog, dl = b.lat - a.lat;
        if (Math.abs(dp) < 5.4 && Math.abs(dl) < 2.3) {
          const sdl = dl >= 0 ? 1 : -1;
          const push = (2.3 - Math.abs(dl)) * 0.5;
          b.lat = clamp(b.lat + sdl * push, -LAT_LIMIT, LAT_LIMIT);
          a.lat = clamp(a.lat - sdl * push, -LAT_LIMIT, LAT_LIMIT);
          b.latVel += sdl * 1.15; a.latVel -= sdl * 1.15;
          const rear = dp > 0 ? a : b;
          if (a.isPlayer || b.isPlayer) {
            rear.speed *= 0.988;
            if (hitCD <= 0) {
              hitCD = 0.4; camShake = Math.max(camShake, 0.32);
              spawnSparks(a.isPlayer ? a : b, 10);
              audio.scrape(0.4);
            }
          } else rear.speed *= Math.pow(0.999, Math.max(0.2, dt * 30));   // rivals rub gently — no side-by-side drag
        }
      }
    }
  }

  function updateSim(dt) {
    posCD = Math.max(0, posCD - dt);
    calloutCD = Math.max(0, calloutCD - dt);
    for (const r of R) computeDraft(r);

    // player
    const p = R[PLAYER_IDX];
    if (dbg.autopilot) {
      if (!p.ai) p.ai = { tempo: 0.985, lane: 0.4, phase: 0, freq: 0.21, react: 0, name: 'AUTO' };
      const c = aiControl(p, dt);
      integrateCar(p, dt, { throttle: c.thr, brake: c.brk, latVelDesired: c.latVel, ers: c.ers, aGrip: c.grip * 1.16 }, false);
    } else {
      const inp = readPlayerInput();
      p.steerInput += (inp.steer - p.steerInput) * Math.min(1, 13 * dt);
      integrateCar(p, dt, { throttle: inp.throttle, brake: inp.brake, latVelDesired: 0, ers: inp.ers }, false);
    }
    // AI
    for (let i = 0; i < 5; i++) {
      const r = R[i];
      const c = aiControl(r, dt);
      integrateCar(r, dt, { throttle: c.thr, brake: c.brk, latVelDesired: c.latVel, ers: c.ers, aGrip: c.grip * 1.16 }, true);
    }
    separateCars(dt);
    updateSectors(p);

    // ranking + overtake / lost position callouts
    const sorted = ranked();
    const newPos = sorted.indexOf(p) + 1;
    if (newPos !== curPos) {
      if (state === 'racing' && raceTime > 0.6 && posCD <= 0) {
        if (newPos < curPos) { showCallout('overtake', 'OVERTAKE!', 'P' + newPos + ' / 6', 1.7); posCD = 0.8; audio.beep(920, 0.14, 0.09); }
        else if (raceTime > 2.5) { showCallout('lost', 'POSITION LOST', 'P' + newPos + ' / 6', 1.4); posCD = 1.0; }
      }
      curPos = newPos;
    }

    // fx smooth factors
    boostFx += ((p.boost ? 1 : 0) - boostFx) * Math.min(1, dt * 8);
    draftFx += ((p.draft ? 1 : 0) - draftFx) * Math.min(1, dt * 6);

    for (const r of R) { updateCarVisual(r, dt); emitSpray(r, dt); }
    if (fxOn) emitBoostFx(p, dt);

    // audio state
    const rpm01 = clamp((p.rpm - 4200) / 9600, 0, 1);
    audio.update({ rpm01, throttle: p.throttle, speed: p.speed, boost: p.boost, scrape: p.scrape });
  }

  function updateCarVisual(r, dt) {
    const s = TK.sample(r.dist);
    const g = r.model.group;
    const x = s.x + s.lx * r.lat, z = s.z + s.lz * r.lat;
    const yaw = s.yaw + r.latVel * 0.020 - r.steerVis * 0.016;
    // body attitude: nose dive on brake, squat on GAS/ERS, lean out in corners
    const pitch = clamp(r.brake * 0.050 - r.throttle * 0.022 - (r.boost ? 0.020 : 0), -0.055, 0.06);
    const roll = clamp(r.latVel * 0.016 + r.steerVis * 0.012, -0.075, 0.075);
    g.position.set(x, 0, z);
    g.rotation.set(pitch, yaw, roll);

    // wheels: front steering pivots + spin
    const spin = (r.speed / WHEEL_R) * dt;
    r.wheelRot = (r.wheelRot + spin) % (Math.PI * 2);
    r.wheelTotal = (r.wheelTotal || 0) + spin;
    for (const w of r.model.wheels) w.rotation.x = r.wheelRot;
    for (const h of r.model.steer) h.rotation.y = r.steerVis * MAX_STEER_VIS;
    if (r.model.steerWheel) r.model.steerWheel.rotation.z = -r.steerVis * 1.9;

    // ERS / exhaust flame
    r.flameK = (r.flameK || 0) + ((r.boost ? 1 : 0) - (r.flameK || 0)) * Math.min(1, dt * 12);
    const fg = r.model.flame;
    if (fg) {
      const fl = r.flameK;
      const show = fl > 0.03;
      fg.group.visible = show;
      if (show) {
        const flick = 0.86 + 0.26 * Math.sin(clock * 61 + r.idx * 2.1) + 0.10 * Math.sin(clock * 113 + r.idx);
        const w = 0.78 + fl * 0.42;
        fg.group.scale.set(w, w, (0.45 + fl * 0.95) * flick);
        fg.matA.opacity = Math.min(1, fl * 0.85 * flick);
        fg.matB.opacity = Math.min(1, fl * 0.95 * flick);
      }
    }

    // hide helmet / halo / airbox in the cockpit T-Cam so the steering wheel + front wheels are visible
    if (r.isPlayer) {
      const hideH = camMode === 'tcam' && (state === 'racing' || state === 'countdown' || state === 'finished') && !camFree;
      if (r.model.helmetMesh) r.model.helmetMesh.visible = !hideH;
      if (r.model.visorMesh) r.model.visorMesh.visible = !hideH;
      if (r.model.haloMesh) r.model.haloMesh.visible = !hideH;
      if (r.model.airboxMesh) r.model.airboxMesh.visible = !hideH;
    }

    // brake glow
    const braking = r.brake > 0.4 && r.speed > 6;
    const targetOp = (fxOn && braking) ? 0.9 : 0.0;
    r.brakeOp += (targetOp - r.brakeOp) * Math.min(1, dt * 14);
    r.model.brakeMat.opacity = r.brakeOp;

    // flashing rain light / blue ERS glow while boosting
    const flick = state === 'racing' || state === 'finished' ? (Math.sin(clock * 34 + r.idx * 1.9) > -0.15) : (state === 'title' ? (Math.sin(clock * 5.5 + r.idx * 1.2) > 0.25) : false);
    if (fxOn) {
      if (r.boost) r.model.rainMat.color.setRGB(0.7, 2.6, 6.5);
      else r.model.rainMat.color.setRGB(flick ? 6.5 : 0.16, flick ? 0.24 : 0.015, flick ? 0.11 : 0.015);
    } else {
      r.model.rainMat.color.setRGB(flick ? 0.95 : 0.28, flick ? 0.10 : 0.04, flick ? 0.06 : 0.04);
    }
  }

  function syncAllCars(dt) {
    for (const r of R) updateCarVisual(r, dt);
  }

  function emitBoostFx(r, dt) {
    if (!r.boost && r.flameK < 0.15) return;
    r.emberAcc += dt * 85;
    const s = TK.sample(r.dist);
    const yaw = s.yaw + r.latVel * 0.02;
    const fx_ = Math.sin(yaw), fz_ = Math.cos(yaw);
    const lx_ = Math.cos(yaw), lz_ = -Math.sin(yaw);
    const sx = s.x + s.lx * r.lat - fx_ * 2.95, sz = s.z + s.lz * r.lat - fz_ * 2.95;
    let guard = 0;
    while (r.emberAcc >= 1 && guard++ < 6) {
      r.emberAcc -= 1;
      const side = (Math.random() - 0.5) * 0.16;
      const back = -r.speed * 0.42 - Math.random() * 3.0;
      const vx = fx_ * back + lx_ * side * 6, vz = fz_ * back + lz_ * side * 6;
      sparks.spawn(sx + lx_ * side, 0.42 + (Math.random() - 0.5) * 0.08, sz + lz_ * side, vx, 0.6 + Math.random() * 1.2, vz, 0.14 + Math.random() * 0.22, 0.20, 0.05, 0.9, 0.6, 0.4);
    }
  }

  function emitSpray(r, dt) {
    if (!fxOn || r.speed < 4) { r.emitAcc = 0; return; }
    const s = TK.sample(r.dist);
    const yaw = s.yaw + r.latVel * 0.028;
    const fx_ = Math.sin(yaw), fz_ = Math.cos(yaw);
    const lx_ = Math.cos(yaw), lz_ = -Math.sin(yaw);
    const rate = (r.speed * 2.0 + 8) * (r.isPlayer ? 0.72 : 1.15);
    r.emitAcc += rate * dt;
    let guard = 0;
    while (r.emitAcc >= 1 && guard++ < 40) {
      r.emitAcc -= 1;
      const side = Math.random() < 0.5 ? -1 : 1;      // local +X = left
      const lxw = side * 0.9, lyw = 0.22 + Math.random() * 0.22, lzw = -1.86 - Math.random() * 0.5;
      const wx = s.x + s.lx * r.lat + lxw * lx_ + lzw * fx_;
      const wz = s.z + s.lz * r.lat + lxw * lz_ + lzw * fz_;
      const lateral = side * (0.5 + Math.random() * 1.7) + r.latVel * 0.45 + (Math.random() - 0.5) * 1.4;
      const back = 0.4 + Math.random() * 1.6;
      const vx = fx_ * (r.speed * 0.30 - back) + lx_ * lateral;
      const vz = fz_ * (r.speed * 0.30 - back) + lz_ * lateral;
      const vy = 0.9 + Math.random() * 2.4 + r.speed * 0.028;
      const life = 0.5 + Math.random() * 0.75;
      const big = Math.random() < 0.3;
      const s0 = 0.4 + Math.random() * 0.25;
      const s1 = big ? (4.2 + Math.random() * 2.6) : (2.0 + Math.random() * 2.0);
      const a0 = big ? (0.085 + Math.random() * 0.04) : (0.13 + Math.random() * 0.07);
      spray.spawn(wx, lyw, wz, vx, vy, vz, life, s0, s1, a0, 1.15, 1.9);
    }
  }

  function spawnSparks(r, count) {
    if (!fxOn) return;
    const s = TK.sample(r.dist);
    const sgn = Math.sign(r.lat) || 1;
    const cx = s.x + s.lx * sgn * (ROAD_HALF - 0.3), cz = s.z + s.lz * sgn * (ROAD_HALF - 0.3);
    for (let i = 0; i < count; i++) {
      const lat = -sgn * (0.8 + Math.random() * 3.2) + r.latVel * 0.4;
      const back = (Math.random() - 0.5) * 3.0;
      const vx = s.tx * (r.speed * 0.55 + back) + s.lx * lat;
      const vz = s.tz * (r.speed * 0.55 + back) + s.lz * lat;
      const vy = 1.0 + Math.random() * 3.4;
      sparks.spawn(cx + (Math.random() - 0.5) * 0.5, 0.15 + Math.random() * 0.25, cz + (Math.random() - 0.5) * 0.5, vx, vy, vz, 0.22 + Math.random() * 0.38, 0.16, 0.04, 1.0, 1.3, 9.5);
    }
  }

  function updateParticles(dt) {
    if (simPaused || modalPaused) return;
    spray.update(dt); sparks.update(dt);
  }

  /* ================================================================== */
  /*  CAMERA                                                            */
  /* ================================================================== */
  function updateCamera(dt) {
    const p = R[PLAYER_IDX];
    let tPos = _v1, tLook = _v2, tFov = 62, smooth = 1;
    const snapThis = camSnap; camSnap = false;

    if (camFree) {
      camPos.set(camFree.px, camFree.py, camFree.pz);
      camLook.set(camFree.tx, camFree.ty, camFree.tz);
      camFov = camFree.fov || 62;
      camera.position.copy(camPos); camera.lookAt(camLook); camera.fov = camFov; camera.updateProjectionMatrix();
      return;
    }
    if (state === 'title' || state === 'boot') {
      // cinematic low glide down the starting-grid corridor toward the sunset
      const c = TK.sample(TK.startDist - 24); // centre of the grid
      const t = clock;
      const px = c.x - 25.0 + Math.sin(t * 0.11) * 5.2;
      const pz = Math.sin(t * 0.07 + 0.55) * 4.1;
      const py = 3.05 + Math.sin(t * 0.13) * 0.65;
      camPos.set(px, py, pz);
      camLook.set(c.x + 12 + Math.sin(t * 0.09) * 2, 1.05 + Math.sin(t * 0.17) * 0.12, 0);
      camFov = 57;
      camera.position.copy(camPos); camera.lookAt(camLook); camera.fov = camFov; camera.updateProjectionMatrix();
      return;
    }
    const s = TK.sample(p.dist);
    const yaw = s.yaw + p.latVel * 0.022;
    const fx_ = Math.sin(yaw), fz_ = Math.cos(yaw);
    const x = s.x + s.lx * p.lat, z = s.z + s.lz * p.lat;
    const k = clamp(p.speed / 92, 0, 1);
    let roll = 0;
    if (camMode === 'chase') {
      const back = 6.5 + k * 0.95 + boostFx * 0.4;
      const h = 2.28 + k * 0.20;
      tPos.set(x - fx_ * back, h, z - fz_ * back);
      tLook.set(x + fx_ * (7.0 + k * 8), 0.90, z + fz_ * (7.0 + k * 8));
      tFov = 57 + k * 13 + boostFx * 5 + draftFx * 1.5;
      smooth = 1 - Math.exp(-dt * 9.5);
      roll = clamp(-p.latVel * 0.006 - p.steerVis * 0.008, -0.045, 0.045);
    } else if (camMode === 'tcam') {
      // driver-eye cockpit cam (helmet / halo / airbox hidden for the player) → steering wheel + front wheels in view
      tPos.set(x + fx_ * 0.22, 1.00, z + fz_ * 0.22);
      tLook.set(x + fx_ * 20, 0.76, z + fz_ * 20);
      tFov = 70 + k * 8 + boostFx * 4;
      smooth = 1;
      camPos.copy(tPos); camLook.copy(tLook);
      camPos.y += Math.sin(clock * 41) * 0.004 * (1 + k * 2);
      camPos.x += s.lx * (p.latVel * 0.008);
      roll = clamp(-p.latVel * 0.004 - p.steerVis * 0.006, -0.035, 0.035);
    } else { // bumper
      tPos.set(x + fx_ * 2.45, 0.58, z + fz_ * 2.45);
      tLook.set(x + fx_ * 24, 0.5, z + fz_ * 24);
      tFov = 70 + k * 11 + boostFx * 6;
      smooth = 1;
      camPos.copy(tPos); camLook.copy(tLook);
      roll = clamp(-p.latVel * 0.006, -0.05, 0.05);
    }
    if (snapThis || smooth >= 1) { camPos.copy(tPos); camLook.copy(tLook); }
    else { camPos.lerp(tPos, smooth); camLook.lerp(tLook, smooth); }
    camFov += (tFov - camFov) * Math.min(1, dt * (p.boost ? 9 : 6));

    // shake: collisions + curb rumble + speed
    camShake = Math.max(0, camShake - dt * 1.8);
    const rumble = clamp((Math.abs(p.lat) - (LAT_LIMIT - 1.35)) / 1.35, 0, 1) * clamp(p.speed / 18, 0, 1);
    const sh = camShake * 0.16 + k * k * 0.012 + rumble * 0.038;
    camera.position.copy(camPos);
    camera.position.x += Math.sin(clock * 47.3) * sh + Math.sin(clock * 31.1) * sh * 0.6;
    camera.position.y += Math.sin(clock * 53.7) * sh * 0.7;
    camera.lookAt(camLook);
    camera.rotateZ(roll + Math.sin(clock * 37) * sh * 0.10);
    camera.fov = camFov; camera.updateProjectionMatrix();
  }

  /* ================================================================== */
  /*  RENDER                                                            */
  /* ================================================================== */
  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    const pr = quality === 'eco' ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
    renderer.setPixelRatio(pr);
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    const bw = Math.round(w * pr), bh = Math.round(h * pr);
    if (post) post.resize(bw, bh);
    if (reflector) {
      const f = quality === 'eco' ? 0.3 : 0.5;
      reflector.rt.setSize(Math.max(256, Math.round(bw * f)), Math.max(144, Math.round(bh * f)));
    }
    sizeLens();
  }

  function speedFx() {
    const p = R[PLAYER_IDX]; if (!p) return { blur: 0, lines: 0, boost: 0 };
    const kmh = p.speed * 3.6;
    const s = clamp((kmh - 120) / 190, 0, 1);
    return {
      blur: s * 0.072 + boostFx * 0.035,
      lines: clamp(s * 0.30 + boostFx * 0.85 + draftFx * 0.22, 0, 1),
      boost: boostFx
    };
  }

  function renderFrame(dt) {
    // shared uniforms
    MF.U.uTime.value = clock;
    // tunnel ambience factor
    const p = R[PLAYER_IDX];
    let inT = 0;
    if (state === 'racing' || state === 'finished' || state === 'countdown') {
      const d0 = TK.wrap(TK.startDist + p.prog);
      const a = TK.tunStart, b = TK.tunEnd;
      if (d0 > a - 6 && d0 < b + 6) inT = 1;
    }
    tunnelFx += (inT - tunnelFx) * Math.min(1, dt * 4.5);
    MF.U.uTunnel.value = tunnelFx;
    tmpCol.copy(MF.FOG_BASE).lerp(MF.FOG_TUNNEL, tunnelFx * 0.72);
    fog.color.copy(tmpCol); MF.U.uFogColor.value.copy(tmpCol);
    fog.density = 0.00175 * (1 - tunnelFx * 0.45); MF.U.uFogDensity.value = fog.density;

    // tunnel warm lights around player
    if (tunnelFx > 0.02) {
      const tp = TK.sample(p.dist);
      tunnelLights[0].intensity = 200 * tunnelFx; tunnelLights[0].position.set(tp.x, 5.4, tp.z);
      tunnelLights[1].intensity = 130 * tunnelFx; tunnelLights[1].position.set(tp.x + tp.tx * 20, 5.4, tp.z + tp.tz * 20);
    } else { tunnelLights[0].intensity = 0; tunnelLights[1].intensity = 0; }

    // sky follows camera
    sky.mesh.position.copy(camera.position);
    // sun shadow follows player
    const sx = p ? TK.sample(p.dist) : null;
    const cx = sx ? sx.x + sx.lx * p.lat : 0, cz = sx ? sx.z + sx.lz * p.lat : 0;
    sun.position.set(cx + MF.SUN_DIR.x * 120, MF.SUN_DIR.y * 120 + 30, cz + MF.SUN_DIR.z * 120);
    sun.target.position.set(cx, 0, cz); sun.target.updateMatrixWorld();

    // particle & rain uniforms
    const bufH = renderer.domElement.height;
    const sc = bufH * camera.projectionMatrix.elements[5] * 0.5;
    spray.mat.uniforms.uScale.value = sc; sparks.mat.uniforms.uScale.value = sc;
    rain.update(clock, camera.position);

    // yachts bobbing
    const ys = world.yachts;
    for (let i = 0; i < ys.length; i++) {
      const y = ys[i];
      y.group.position.y = y.baseY + Math.sin(clock * 0.85 + y.phase) * 0.075;
      y.group.rotation.z = Math.sin(clock * 0.62 + y.phase * 1.3) * 0.014;
      y.group.rotation.x = Math.sin(clock * 0.5 + y.phase) * 0.008;
    }

    if (fxOn) {
      reflector.update(camera);
      world.roadMatWet.uniforms.uReflMatrix.value.copy(reflector.texMat);
      world.roadMatWet.uniforms.tRefl.value = reflector.rt.texture;
      reflector.render();
      sky.mesh.position.copy(camera.position);
      const sf = speedFx();
      post.render(scene, camera, { time: clock, speedBlur: sf.blur, speedLines: sf.lines, boost: sf.boost });
    } else {
      renderer.setRenderTarget(null);
      renderer.render(scene, camera);
    }
  }

  /* ================================================================== */
  /*  FX / QUALITY / AUTO THROTTLE TOGGLES                              */
  /* ================================================================== */
  function setFX(on) {
    fxOn = !!on;
    if (MF.matReg) for (const e of MF.matReg) e.mesh.material = fxOn ? e.fx : e.raw;
    if (MF.fxOnly) for (const o of MF.fxOnly) o.visible = fxOn;
    if (world) {
      world.roadMesh.material = fxOn ? world.roadMatWet : world.roadMatRaw;
      world.waterMesh.material = fxOn ? world.waterMatWet : world.waterMatRaw;
    }
    if (sky) sky.mesh.visible = fxOn;
    if (scene) {
      scene.fog = fxOn ? fog : null;
      scene.environment = fxOn ? envMap : null;
      scene.background = fxOn ? null : new T.Color(0x4a6d99);
    }
    if (rain) rain.mesh.visible = fxOn;
    if (spray) spray.points.visible = fxOn;
    if (sparks) sparks.points.visible = fxOn;
    if (!fxOn && lens.g) lens.g.clearRect(0, 0, lens.W, lens.H);
    // flip DOM
    const t = 'FX: ' + (fxOn ? 'ON' : 'OFF');
    for (const id of ['btnFx', 'titleFx']) {
      const el = $(id); if (!el) continue;
      el.classList.toggle('on', fxOn); el.classList.toggle('off', !fxOn);
      if (id === 'titleFx') el.textContent = 'FX ' + (fxOn ? 'ON' : 'OFF');
      else { const span = el.querySelector('span'); if (span) span.textContent = fxOn ? 'FX ON' : 'FX OFF'; el.title = t; }
    }
    const pfx = $('pFx'); if (pfx) pfx.textContent = 'FX: ' + (fxOn ? 'ON' : 'OFF');
    renderDirty = true;
  }

  function setQuality(q) {
    quality = q === 'eco' ? 'eco' : 'high';
    if (renderer) {
      renderer.shadowMap.enabled = quality !== 'eco';
      if (sun) sun.castShadow = quality !== 'eco';
    }
    resize();
    const el = $('pQuality'); if (el) el.textContent = 'QUALITY: ' + quality.toUpperCase();
  }

  function setAutoThrottle(b) {
    autoThrottle = !!b;
    const el = $('pAuto'); if (el) el.textContent = 'AUTO GAS: ' + (autoThrottle ? 'ON' : 'OFF');
  }

  function setTeamColor(i) {
    const lv = MF.LIVERIES[i] || MF.LIVERIES[0];
    try { document.documentElement.style.setProperty('--team', lv.ui); } catch (e) {}
  }

  function setDifficulty(key) {
    if (!DIFFS[key]) return;
    difficulty = key;
    document.querySelectorAll('.diff-row [data-diff]').forEach(el => {
      const on = el.dataset.diff === key;
      el.classList.toggle('on', on);
      el.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    renderDirty = true;
  }

  /* ================================================================== */
  /*  HUD                                                               */
  /* ================================================================== */
  function fmtTime(t) {
    if (t === null || t === undefined) return '—';
    const m = Math.floor(t / 60), s = Math.floor(t % 60), ms = Math.floor((t * 1000) % 1000);
    return m + ':' + String(s).padStart(2, '0') + '.' + String(ms).padStart(3, '0');
  }

  const mmCanvas = { el: null, ctx: null, bounds: null };
  function setupMinimap() {
    mmCanvas.el = $('minimap'); mmCanvas.ctx = mmCanvas.el.getContext('2d');
    let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    for (let i = 0; i < TK.N; i += 4) {
      const x = TK.PX[i], z = TK.PZ[i];
      if (x < minX) minX = x; if (x > maxX) maxX = x; if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
    }
    const W = 164, pad = 12;
    const sc = Math.min((W - pad * 2) / (maxX - minX), (W - pad * 2) / (maxZ - minZ));
    const ox = (W - (maxX - minX) * sc) / 2, oz = (W - (maxZ - minZ) * sc) / 2;
    mmCanvas.bounds = { minX, minZ, sc, ox, oz };
  }
  function mmPt(x, z) { const b = mmCanvas.bounds; return [b.ox + (x - b.minX) * b.sc, b.oz + (z - b.minZ) * b.sc]; }
  function drawMinimap() {
    if (!mmCanvas.ctx) return;
    const g = mmCanvas.ctx, W = 164;
    g.clearRect(0, 0, W, W);
    // track
    g.lineJoin = 'round'; g.lineCap = 'round';
    g.strokeStyle = 'rgba(210,220,236,0.26)'; g.lineWidth = 7;
    g.beginPath();
    for (let i = 0; i <= TK.N; i += 6) { const k = i % TK.N; const p = mmPt(TK.PX[k], TK.PZ[k]); if (i === 0) g.moveTo(p[0], p[1]); else g.lineTo(p[0], p[1]); }
    g.stroke();
    // tunnel highlight
    g.strokeStyle = 'rgba(255,180,90,0.8)'; g.lineWidth = 2.6;
    g.beginPath();
    for (let i = TK.tunStart; i <= TK.tunEnd; i += 6) { const p = mmPt(TK.PX[i % TK.N], TK.PZ[i % TK.N]); if (i === TK.tunStart) g.moveTo(p[0], p[1]); else g.lineTo(p[0], p[1]); }
    g.stroke();
    // start line
    { const p = mmPt(TK.PX[TK.startDist], TK.PZ[TK.startDist]); g.fillStyle = '#fff'; g.fillRect(p[0] - 2, p[1] - 2, 4, 4); }
    // cars
    for (let i = 0; i < 6; i++) {
      const r = R[i], s = TK.sample(r.dist);
      const x = s.x + s.lx * r.lat, z = s.z + s.lz * r.lat;
      const p = mmPt(x, z);
      g.beginPath(); g.arc(p[0], p[1], r.isPlayer ? 5 : 3.4, 0, 7);
      g.fillStyle = r.isPlayer ? '#ffffff' : MF.LIVERIES[r.liveryIdx].ui;
      g.fill();
      if (r.isPlayer) { g.lineWidth = 2.4; g.strokeStyle = 'var(--team, #ff4a1f)'; g.strokeStyle = '#ff4a1f'; g.stroke(); }
    }
  }

  function updateRpmLeds(rpm01, boosting) {
    if (!rpmSegs.length) return;
    const n = rpmSegs.length;
    const redline = rpm01 > 0.93 || boosting;
    const flash = redline && (Math.floor(clock * 18) % 2 === 0);
    const lit = Math.round(clamp(rpm01, 0, 1) * n);
    for (let i = 0; i < n; i++) {
      const s = rpmSegs[i];
      const on = boosting ? true : (i < lit) || (redline && flash);
      const cls = 'on' + (on ? ' lit' : '') + ((redline && (on || flash)) ? ' hi' : '');
      if (s._c !== cls) { s._c = cls; s.className = cls; }
    }
    if (rpmLedsEl) rpmLedsEl.classList.toggle('redline', redline);
  }

  let hudAcc = 0;
  function updateHUD(dt) {
    hudAcc += dt;
    if (!simPaused) {
      if (bigMsgT > 0) { bigMsgT -= dt; $('bigMsg').style.opacity = Math.max(0, Math.min(1, bigMsgT / 0.45)); if (bigMsgT <= 0) $('bigMsg').classList.add('hide'); }
      if (lapToastT > 0) { lapToastT -= dt; if (lapToastT <= 0) $('lapToast').classList.add('hide'); }
      if (calloutT > 0) { calloutT -= dt; if (calloutT <= 0) { const el = $('callout'); if (el) el.classList.remove('show'); setTimeout(() => { if (calloutT <= 0) el && el.classList.add('hide'); }, 260); } }
    }
    if (state === 'title' || state === 'boot') return;
    if (hudAcc < 0.045) return;
    hudAcc = 0;
    const p = R[PLAYER_IDX];
    $('hPos').textContent = 'P' + curPos;
    $('hLap').textContent = String(Math.min(TOTAL_LAPS, p.laps + 1));
    $('hTimer').textContent = fmtTime(raceTime);
    const kmh = Math.round(p.speed * 3.6);
    $('hSpeed').textContent = String(kmh);
    $('hSpeedBar').style.width = Math.min(100, kmh / 355 * 100) + '%';
    $('hGear').textContent = (state === 'countdown' || p.speed < 0.5) ? 'N' : String(p.gear);
    $('hErs').style.width = Math.round(p.ers * 100) + '%';
    $('hErsPct').textContent = Math.round(p.ers * 100) + '%';
    const ersWrap = $('hErsWrap'); if (ersWrap) ersWrap.classList.toggle('boost', !!p.boost);
    $('hLast').textContent = fmtTime(p.lastLap);
    $('hBest').textContent = fmtTime(p.bestLap);
    const rpm01 = clamp((p.rpm - 4200) / 9600, 0, 1);
    updateRpmLeds(rpm01, !!p.boost);
    // live gap to the car ahead
    const sorted = ranked(); const pi = sorted.indexOf(p);
    let gapTxt = 'LEAD';
    if (pi > 0) {
      const ahead = sorted[pi - 1];
      const gapS = (ahead.prog - p.prog) / Math.max(22, p.speed);
      gapTxt = '+' + Math.max(0, gapS).toFixed(2) + 's';
    }
    const gapEl = $('hGap'); if (gapEl) gapEl.textContent = gapTxt;
    // sector name
    let sec = TK.sections[0];
    for (const s of TK.sections) { if (p.dist >= s.a && p.dist < s.b) { sec = s; break; } }
    $('hSectorName').textContent = sec.name + ' · ' + sec.ko;
    // slipstream badge
    const db = $('draftBadge');
    if (db) db.classList.toggle('hide', !(p.draft && state === 'racing' && p.speed > 12));
    drawMinimap();
  }

  function buildResults() {
    const sorted = ranked();
    const table = $('resTable'); table.innerHTML = '';
    const win = sorted[0];
    sorted.forEach((r, i) => {
      const row = document.createElement('div');
      row.className = 'res-row' + (r.isPlayer ? ' me' : '');
      const lv = MF.LIVERIES[r.liveryIdx];
      let timeTxt;
      if (r.finished && r.finishTime !== null) timeTxt = i === 0 ? fmtTime(r.finishTime) : '+' + (r.finishTime - win.finishTime).toFixed(3);
      else timeTxt = 'LAP ' + Math.min(TOTAL_LAPS, r.laps + 1) + '/' + TOTAL_LAPS;
      row.innerHTML = '<span class="rp">P' + (i + 1) + '</span><span class="rc" style="background:' + lv.ui + '"></span>' +
        '<span class="rn">' + (r.isPlayer ? 'YOU · ' + lv.name : (r.ai ? r.ai.name : 'RIVAL') + ' · ' + lv.name) + '</span>' +
        '<span class="rt">' + timeTxt + '</span>';
      table.appendChild(row);
    });
    const p = R[PLAYER_IDX];
    const pos = sorted.indexOf(p) + 1;
    $('resPos').textContent = 'P' + pos;
    $('resSub').textContent = (pos === 1 ? 'VICTORY IN MONACO · ' : pos <= 3 ? 'PODIUM FINISH · ' : 'RACE COMPLETE · ') + 'BEST LAP ' + fmtTime(p.bestLap);
  }

  /* ================================================================== */
  /*  LENS DROPLETS OVERLAY                                             */
  /* ================================================================== */
  function newDrop(ph) {
    return { ang: Math.random() * Math.PI * 2, r0: 0.10 + Math.random() * 0.30, len: 0.05 + Math.random() * 0.10, w: 1.4 + Math.random() * 3.2, sp: 0.55 + Math.random() * 1.1, ph: ph === undefined ? Math.random() : ph, a: 0.10 + Math.random() * 0.22 };
  }
  function setupLens() {
    lens.el = $('lens'); if (!lens.el) return;
    lens.g = lens.el.getContext('2d');
    lens.drops = [];
    // crude phone → fewer droplets
    const n = isMobile() ? 14 : 24;
    for (let i = 0; i < n; i++) lens.drops.push(newDrop(Math.random()));
    sizeLens();
  }
  function sizeLens() {
    if (!lens.el) return;
    const w = Math.max(2, window.innerWidth), h = Math.max(2, window.innerHeight);
    // half-resolution backing store (CSS stretches it to 100%) — cheap to repaint every frame on phones
    lens.W = Math.max(2, Math.round(w * 0.5)); lens.H = Math.max(2, Math.round(h * 0.5));
    lens.el.width = lens.W; lens.el.height = lens.H;
    lens.dirty = false;
  }
  function updateLens(dt) {
    if (!lens.g) return;
    const g = lens.g, W = lens.W, H = lens.H;
    const active = fxOn && state !== 'title' && state !== 'boot' && !modalPaused && R[PLAYER_IDX];
    if (!active) {
      if (lens.dirty) { g.clearRect(0, 0, W, H); lens.dirty = false; }
      return;
    }
    g.clearRect(0, 0, W, H);
    lens.dirty = true;
    const p = R[PLAYER_IDX];
    const kmh = p ? p.speed * 3.6 : 0;
    const inten = 0.14 + clamp((kmh - 60) / 230, 0, 1) * 0.72 + boostFx * 0.22;
    const diag = Math.hypot(W, H) * 0.5;
    const cx = W * 0.5, cy = H * 0.5;
    for (const d of lens.drops) {
      d.ph += dt * (0.06 + 0.14 * inten) * d.sp * (0.55 + kmh / 260);
      if (d.ph > 1) { d.ph = 0; d.ang = Math.random() * Math.PI * 2; d.w = 1.4 + Math.random() * 3.2; }
      const rr = (d.r0 + d.ph * 0.62) * diag;
      const dx = Math.cos(d.ang), dy = Math.sin(d.ang) * 0.70;
      const x = cx + dx * rr, y = cy + dy * rr;
      const tl = d.len * diag * (0.7 + d.ph * 1.7);
      const x2 = cx + dx * (rr - tl), y2 = cy + dy * (rr - tl);
      const a = d.a * inten * Math.sin(Math.PI * d.ph);
      if (a <= 0.003) continue;
      g.strokeStyle = 'rgba(190,220,255,' + (a * 0.5).toFixed(3) + ')';
      g.lineWidth = Math.max(0.8, d.w * 0.6); g.lineCap = 'round';
      g.beginPath(); g.moveTo(x2, y2); g.lineTo(x, y); g.stroke();
      g.fillStyle = 'rgba(225,240,255,' + Math.min(0.55, a * 1.15).toFixed(3) + ')';
      g.beginPath(); g.arc(x, y, Math.max(0.6, d.w * 0.36), 0, 6.2832); g.fill();
    }
  }

  /* ================================================================== */
  /*  UI / INPUT BINDING                                                */
  /* ================================================================== */
  function setupUI() {
    // mobile / touch detection
    try {
      if ((window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || ('ontouchstart' in window) || navigator.maxTouchPoints > 0) document.body.classList.add('mobile');
    } catch (e) {}
    // livery swatches
    const row = $('liveryRow');
    MF.LIVERIES.forEach((lv, i) => {
      const b = document.createElement('button');
      b.className = 'swatch' + (i === playerLiveryIdx ? ' sel' : '');
      b.style.background = lv.ui; b.style.color = lv.ui; b.title = lv.name;
      b.dataset.i = i;
      b.addEventListener('click', () => setPlayerLivery(i));
      row.appendChild(b);
    });
    // rpm shift-light strip
    rpmLedsEl = $('rpmLeds');
    if (rpmLedsEl) {
      rpmLedsEl.innerHTML = '';
      rpmSegs = [];
      for (let i = 0; i < RPM_SEGS; i++) {
        const seg = document.createElement('i');
        seg.className = 'on';
        rpmLedsEl.appendChild(seg); rpmSegs.push(seg);
      }
    }
    setupLens();

    $('btnPlay').addEventListener('click', () => { audio.start(); startRace(); });
    document.querySelectorAll('.diff-row [data-diff]').forEach(el => {
      el.addEventListener('click', () => { setDifficulty(el.dataset.diff); audio.beep(660, 0.08, 0.05); });
    });
    setDifficulty(difficulty);
    $('btnFx').addEventListener('click', () => setFX(!fxOn));
    $('titleFx').addEventListener('click', () => setFX(!fxOn));
    $('pFx').addEventListener('click', () => setFX(!fxOn));
    $('pAuto').addEventListener('click', () => setAutoThrottle(!autoThrottle));
    $('pQuality').addEventListener('click', () => setQuality(quality === 'high' ? 'eco' : 'high'));
    $('btnCam').addEventListener('click', () => cycleCam());
    $('btnAudio').addEventListener('click', () => {
      audio.start(); audio.setEnabled(!audio.isEnabled());
      const on = audio.isEnabled();
      if ($('audioLbl')) $('audioLbl').textContent = on ? 'ON' : 'OFF';
      $('btnAudio').classList.toggle('off', !on);
    });
    $('btnPause').addEventListener('click', () => { if (state === 'racing') pauseGame(true); });
    $('pResume').addEventListener('click', () => pauseGame(false));
    $('pRestart').addEventListener('click', () => { pauseGame(false); startRace(); });
    $('pTitle').addEventListener('click', () => { pauseGame(false); toTitle(); });
    $('rRestart').addEventListener('click', () => startRace());
    $('rTitle').addEventListener('click', () => toTitle());

    // touch paddles: pointer capture per button → multi-touch GAS + ◀ works reliably
    const bindHold = (id, set) => {
      const el = $(id); if (!el) return;
      let active = false, pid = null;
      const down = e => {
        e.preventDefault();
        const p = (e.pointerId === undefined) ? -1 : e.pointerId;
        if (active) return;
        active = true; pid = p;
        el.classList.add('down');
        try { if (e.pointerId !== undefined && el.setPointerCapture) el.setPointerCapture(e.pointerId); } catch (_) {}
        set(true);
      };
      const up = e => {
        const p = (e && e.pointerId === undefined) ? -1 : (e ? e.pointerId : pid);
        if (!active) return;
        if (pid !== null && p !== pid) return;
        active = false; pid = null;
        el.classList.remove('down');
        set(false);
      };
      el.addEventListener('pointerdown', down);
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('lostpointercapture', up);
      el.addEventListener('contextmenu', e => e.preventDefault());
      el.addEventListener('touchstart', e => { e.preventDefault(); }, { passive: false });
      el.addEventListener('touchend', e => { e.preventDefault(); }, { passive: false });
    };
    bindHold('tL', v => touch.left = v);
    bindHold('tR', v => touch.right = v);
    bindHold('tGas', v => touch.gas = v);
    bindHold('tBrake', v => touch.brake = v);
    bindHold('tErs', v => touch.ers = v);

    window.addEventListener('keydown', e => {
      const c = normCode(e);
      if (BLOCK_KEYS[c]) e.preventDefault();
      if (e.repeat) return;
      keys[c] = true;
      if (c === 'KeyC') cycleCam();
      if (c === 'KeyG') setFX(!fxOn);
      if (c === 'KeyP' || c === 'Escape') { if (state === 'racing') pauseGame(!modalPaused); }
      if (c === 'KeyR' && state === 'racing' && !paused()) resetPlayerToTrack();
      if (c === 'KeyT') setAutoThrottle(!autoThrottle);
      if (c === 'Enter' && state === 'title') { audio.start(); startRace(); }
    }, { passive: false });
    window.addEventListener('keyup', e => { keys[normCode(e)] = false; });
    window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
    document.addEventListener('visibilitychange', () => { if (document.hidden) for (const k in keys) keys[k] = false; });

    window.addEventListener('resize', () => { if (renderer) resize(); });
    setupMinimap();
  }

  const paused = () => modalPaused;
  function pauseGame(on) {
    if (state !== 'racing' && on) return;
    modalPaused = !!on;
    $('pause').classList.toggle('hide', !modalPaused);
    if ($('btnPause')) $('btnPause').classList.toggle('on', modalPaused);
    renderDirty = true;
  }
  function cycleCam() {
    camFree = null;
    const i = CAM_MODES.indexOf(camMode);
    camMode = CAM_MODES[(i + 1) % CAM_MODES.length];
    $('camLbl').textContent = CAM_LABELS[camMode];
    camSnap = true;
    renderDirty = true;
  }
  function resetPlayerToTrack() {
    const p = R[PLAYER_IDX];
    p.lat = 0; p.latVel = 0; p.speed = Math.min(p.speed, 22); p.steerInput = 0;
  }
  function setPlayerLivery(i) {
    if (i === playerLiveryIdx) return;
    playerLiveryIdx = i;
    document.querySelectorAll('.swatch').forEach((el, k) => el.classList.toggle('sel', k === i));
    setTeamColor(i);
    const p = R[PLAYER_IDX];
    // remove old model
    const old = p.model;
    const oldLivery = old.livery.id !== undefined ? MF.LIVERIES.findIndex(l => l.id === old.livery.id) : 0;
    scene.remove(old.group);
    const oldSet = new Set(old.reg.map(e => e.mesh));
    MF.matReg = MF.matReg.filter(e => !oldSet.has(e.mesh));
    old.group.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    Object.values(old.mats || {}).forEach(m => m.dispose && m.dispose());
    p.model = MF.buildCar(i);
    p.liveryIdx = i;
    scene.add(p.model.group);
    // if an AI is wearing the chosen livery, swap it to the player's old colour
    for (let k = 0; k < 5; k++) {
      const r = R[k];
      if (r.liveryIdx === i) {
        const o = r.model; scene.remove(o.group);
        const os = new Set(o.reg.map(e => e.mesh));
        MF.matReg = MF.matReg.filter(e => !os.has(e.mesh));
        o.group.traverse(ob => { if (ob.geometry) ob.geometry.dispose(); });
        r.model = MF.buildCar(oldLivery); r.liveryIdx = oldLivery;
        scene.add(r.model.group);
        break;
      }
    }
    setFX(fxOn);
    syncAllCars(0);
    renderDirty = true;
  }

  /* ================================================================== */
  /*  MAIN LOOP                                                         */
  /* ================================================================== */
  function loop(now) {
    requestAnimationFrame(loop);
    const t0 = performance.now();
    let dt = (now - lastT) / 1000; lastT = now;
    if (!isFinite(dt) || dt <= 0) dt = 0.016;
    dt = Math.min(dt, 0.05);
    realTime += dt; frameCount++;
    if (dt > 0) fpsAvg += (1 / dt - fpsAvg) * 0.06;

    const frozen = modalPaused || simPaused;
    if (!frozen) {
      clock += dt;
      if (state === 'countdown') updateCountdown(dt);
      else if (state === 'racing') { raceTime += dt; updateSim(dt); }
      if (state === 'finished') {
        if (finishRevealT > 0) {
          finishRevealT -= dt;
          if (finishRevealT <= 0) { buildResults(); $('results').classList.remove('hide'); if (isMobile()) $('touch').classList.add('hide'); }
        }
      }
    }
    updateParticles(frozen ? 0 : dt);
    updateCamera(dt);
    if (!simPaused || renderDirty) {
      renderFrame(dt);
      updateHUD(dt);
      updateLens(dt);
      renderDirty = false;
    }
    lastFrameMs = performance.now() - t0;
  }

  /* ================================================================== */
  /*  DEBUG / TEST API                                                  */
  /* ================================================================== */
  const api = {
    MF, ready: false,
    get state() { return state; },
    status() {
      if (!TK) return { state, ready: false, boot: ($('bootMsg') || {}).textContent };
      const p = R[PLAYER_IDX];
      return {
        state, fxOn, camMode, modalPaused, simPaused, frame: frameCount, fps: Math.round(fpsAvg), frameMs: Math.round(lastFrameMs), difficulty,
        clock: +clock.toFixed(2), raceTime: +raceTime.toFixed(2), trackLen: +TK.L.toFixed(1), quality, autoThrottle, boostFx: +boostFx.toFixed(2), draftFx: +draftFx.toFixed(2),
        buildings: world.buildingCount, player: p ? {
          prog: +p.prog.toFixed(1), dist: +p.dist.toFixed(1), lat: +p.lat.toFixed(2), latVel: +p.latVel.toFixed(2), kmh: Math.round(p.speed * 3.6), lap: p.laps + 1, laps: p.laps, pos: curPos,
          gear: p.gear, ers: +p.ers.toFixed(2), boost: !!p.boost, draft: !!p.draft, steer: +p.steerInput.toFixed(2), steerVis: +p.steerVis.toFixed(2),
          rpm: Math.round(p.rpm), wheelRot: +p.wheelRot.toFixed(3), wheelTotal: +(p.wheelTotal || 0).toFixed(2), finished: p.finished, best: p.bestLap, lastLap: p.lastLap, wall: p.wall
        } : null,
        ai: R.slice(0, 5).map(r => ({ prog: +r.prog.toFixed(1), kmh: Math.round(r.speed * 3.6), lat: +r.lat.toFixed(2), laps: r.laps, best: r.bestLap, lastLap: r.lastLap, ers: +r.ers.toFixed(2), boost: !!r.boost, flame: +(r.flameK || 0).toFixed(2) })),
        renderer: renderer ? { calls: renderer.info.render.calls, tris: renderer.info.render.triangles } : null,
        glLost: !!renderer && renderer.getContext().isContextLost(),
        callout: ($('callout') && $('callout').classList.contains('show')) ? ($('calloutMain') || {}).textContent : null,
        lightsOn: document.querySelectorAll('#lights .col.on').length,
        holdMsg: !!($('holdMsg') && !$('holdMsg').classList.contains('hide')),
        draftBadge: !!($('draftBadge') && !$('draftBadge').classList.contains('hide')),
        camFov: +camFov.toFixed(1)
      };
    },
    wheel() {
      const p = R[PLAYER_IDX];
      if (!p) return null;
      const m = p.model;
      return {
        steerVis: +p.steerVis.toFixed(3),
        steerPivotY: m.steer.map(s => +s.rotation.y.toFixed(3)),
        wheelRot: +p.wheelRot.toFixed(3),
        wheelTotal: +(p.wheelTotal || 0).toFixed(2),
        steerWheelZ: m.steerWheel ? +m.steerWheel.rotation.z.toFixed(3) : null,
        flameVisible: !!(m.flame && m.flame.group.visible),
        flameOpacity: m.flame ? +m.flame.matA.opacity.toFixed(2) : null,
        bodyPitch: +m.group.rotation.x.toFixed(3),
        bodyRoll: +m.group.rotation.z.toFixed(3),
        helmetVisible: m.helmetMesh ? m.helmetMesh.visible : null
      };
    },
    play() { audio.start(); startRace(); },
    dbg() {
      return {
        cam: camera ? camera.position.toArray().map(v => +v.toFixed(1)) : null,
        camLook: camLook.toArray().map(v => +v.toFixed(1)), camFov: +camFov.toFixed(1), camMode, camFree: !!camFree, tunnelFx: +tunnelFx.toFixed(2),
        cars: R.map(r => ({ idx: r.idx, isP: r.isPlayer, lv: r.liveryIdx, prog: +r.prog.toFixed(1), dist: +r.dist.toFixed(1), lat: +r.lat.toFixed(2), kmh: Math.round(r.speed * 3.6), pos: r.model.group.position.toArray().map(v => +v.toFixed(1)), yaw: +r.model.group.rotation.y.toFixed(2), vis: r.model.group.visible }))
      };
    },
    skipCountdown() { if (state === 'countdown') { lightsOut(); $('lights').classList.add('hide'); } },
    stepCountdown(sec) {
      let n = Math.ceil((sec || 1) / 0.02);
      for (let i = 0; i < n && state === 'countdown'; i++) { clock += 0.02; updateCountdown(0.02); }
      return { state, lightsOn: document.querySelectorAll('#lights .col.on').length, msg: ($('lightsMsg') || {}).textContent, hold: !!($('holdMsg') && !$('holdMsg').classList.contains('hide')) };
    },
    setFX, setQuality, setAutoThrottle, setDifficulty,
    get difficulty() { return difficulty; },
    diffs: DIFF_ORDER,
    setCam(mode) { if (CAM_MODES.includes(mode)) { camMode = mode; $('camLbl').textContent = CAM_LABELS[mode]; camFree = null; camSnap = true; if (R[PLAYER_IDX]) syncAllCars(0); renderDirty = true; } },
    cycleCam, pauseSim(b) { simPaused = !!b; renderDirty = true; },
    setLivery(i) { if (state === 'title') setPlayerLivery(i); },
    toTitle() { toTitle(); },
    startRace() { startRace(); },
    freeCam(px, py, pz, tx, ty, tz, fov) { camFree = { px, py, pz, tx, ty, tz, fov: fov || 60 }; },
    clearFreeCam() { camFree = null; camSnap = true; },
    teleport(frac, lat, kmh, opts) {
      opts = opts || {};
      if (state === 'title' || state === 'countdown') { $('title').classList.add('hide'); $('hud').classList.remove('hide'); if (state === 'countdown') $('lights').classList.add('hide'); state = 'racing'; $('lights').classList.add('hide'); document.body.classList.add('racing'); if ($('holdMsg')) $('holdMsg').classList.add('hide'); }
      const p = R[PLAYER_IDX];
      p.prog = frac * TK.L; p.dist = TK.wrap(TK.startDist + p.prog); p.lat = lat || 0; p.latVel = 0;
      p.speed = (kmh === undefined ? 210 : kmh) / 3.6; p.laps = Math.max(0, Math.floor(p.prog / TK.L)); p.lapStartTime = 0;
      p.steerInput = 0; p.steerVis = 0; p.steerVisT = 0; p.throttle = 1; p.brake = 0; p.finished = false; p.lastLap = null; p.bestLap = null;
      p.boost = false; p.draft = 0; p.flameK = 0; p.wall = 0; p.secIdx = -1; p.secStart = 0; p.secBest = {};
      raceTime = opts.raceTime === undefined ? 12.345 : opts.raceTime;
      // AI convoy around the player
      const gaps = opts.gaps || [8, 14.5, 21.5, -10, -17];
      const lats = opts.lats || [-1.9, 2.1, 0.5, 2.7, -2.7];
      for (let i = 0; i < 5; i++) {
        const r = R[i];
        r.prog = p.prog + gaps[i]; r.dist = TK.wrap(TK.startDist + r.prog); r.lat = lats[i]; r.latVel = 0;
        r.speed = p.speed * (gaps[i] > 0 ? 1.0 : 0.97); r.laps = Math.max(0, Math.floor(r.prog / TK.L)); r.finished = false; r.lastLap = null; r.bestLap = null;
        r.ai.lane = lats[i]; r.ai.react = 0; r.boost = false; r.draft = 0; r.flameK = 0; r.secIdx = -1; r.secStart = 0; r.secBest = {};
      }
      if (spray) spray.clear(); if (sparks) sparks.clear();
      camSnap = true;
      bigMsgT = 0; lapToastT = 0; $('bigMsg').classList.add('hide'); $('lapToast').classList.add('hide'); $('lights').classList.add('hide');
      hideCallout();
      syncAllCars(0);
      camMode = opts.cam || camMode || 'chase'; $('camLbl').textContent = CAM_LABELS[camMode] || 'CHASE';
      // skip first frame camera smoothing
      updateCamera(0.016);
      renderDirty = true;
    },
    teleportDist(d, lat, kmh, opts) { return api.teleport((TK.wrap(d) - TK.startDist) / TK.L, lat, kmh, opts); },
    setAutopilot(b) { dbg.autopilot = !!b; },
    advance(seconds, step) {
      step = step || 1 / 30;
      let n = Math.ceil(seconds / step);
      for (let i = 0; i < n; i++) {
        if (state !== 'racing') break;
        clock += step; raceTime += step; updateSim(step);
        spray.update(step); sparks.update(step);
      }
      syncAllCars(0);
      camSnap = true;
      updateCamera(step);
      updateHUD(1);
      renderDirty = true;
      return api.status();
    },
    stepRender() { renderFrame(0.016); updateHUD(1); }
  };
  window.__MONACO = api;

  window.addEventListener('DOMContentLoaded', boot);
  if (document.readyState !== 'loading') boot();
})();
