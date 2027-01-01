/* =========================================================================
   MONACO F1 — main game: state machine, spline physics, AI, cameras, HUD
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

  /* ---------- globals ---------- */
  let renderer, scene, camera, sky, reflector, post, envMap, fog, sun, hemi, tunnelLights = [];
  let TK, world;
  let spray, sparks, rain;
  let clock = 0, raceTime = 0, realTime = 0, lastT = 0, frameCount = 0, fpsAvg = 30, lastFrameMs = 0;
  let state = 'boot';        // boot | title | countdown | racing | finished
  let fxOn = true, camMode = 'chase', modalPaused = false, simPaused = false;
  let camFree = null;
  let camShake = 0, hitCD = 0, tunnelFx = 0;
  let cdT = 0, lightsLit = -1, cdHold = 2.0, finishRevealT = 0, resultsShown = false;
  let lapToastT = 0, bigMsgT = 0;
  let playerLiveryIdx = 0;
  let curPos = 6;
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
      sparks = MF.PointPool(scene, 300, { color: 0xffb347, additive: true, soft: false });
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
      throttle: 0, brake: 0, ers: 1, boost: false, gear: 1, rpm: 4200,
      laps: 0, lapStartTime: 0, lastLap: null, bestLap: null,
      finished: false, finishTime: null,
      scrape: 0, emitAcc: 0, wheelRot: 0, brakeOp: 0,
      ai: isPlayer ? null : {
        name: AI_NAMES[idx] || ('AI ' + (idx + 1)),
        lane: lanes[idx],
        skill: 0.875 + (4 - idx) * 0.013 + (Math.random() - 0.5) * 0.008,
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
      r.throttle = 0; r.brake = 0; r.ers = 1; r.boost = false; r.gear = 1; r.rpm = 4200;
      r.laps = 0; r.lapStartTime = 0; r.lastLap = null; r.bestLap = null;
      r.finished = false; r.finishTime = null; r.scrape = 0; r.emitAcc = 0; r.wheelRot = 0; r.brakeOp = 0;
      if (r.ai) r.ai.react = 0.04 + Math.random() * 0.26;
    }
    raceTime = 0; curPos = 6; camShake = 0; hitCD = 0;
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
    document.body.classList.remove('racing');
    if ($('touch')) $('touch').classList.add('hide');
    if (MF.world && MF.world.startLightMats) setStartLightsDOM(0, false), setStartLights3D(0);
    camSnap = true;
  }

  function startRace() {
    placeOnGrid();
    state = 'countdown';
    cdT = 0; lightsLit = -1; cdHold = 1.9 + Math.random() * 0.9; resultsShown = false; finishRevealT = 0;
    camMode = camMode === 'free' ? 'chase' : camMode;
    camFree = null; camSnap = true;
    $('title').classList.add('hide');
    $('results').classList.add('hide');
    $('pause').classList.add('hide');
    $('hud').classList.remove('hide');
    $('lights').classList.remove('hide');
    $('lights').classList.remove('out');
    $('lightsMsg').textContent = '';
    $('bigMsg').classList.add('hide');
    $('lapToast').classList.add('hide');
    setStartLightsDOM(0, false); setStartLights3D(0);
    document.body.classList.add('racing');
    if (isMobile()) $('touch').classList.remove('hide');
    modalPaused = false; simPaused = false;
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
    const lit = clamp(Math.floor((cdT - 0.5) / 0.78) + 1, 0, 5);
    if (cdT < 0.5) { if (lightsLit !== 0) { lightsLit = 0; setStartLightsDOM(0); setStartLights3D(0); } }
    else if (lit !== lightsLit && lit <= 5) {
      lightsLit = lit; setStartLightsDOM(lit); setStartLights3D(lit);
      audio.beep(440 + lit * 40, 0.16, 0.11);
    }
    if (lightsLit >= 5 && cdT > 0.5 + 5 * 0.78 + cdHold) lightsOut();
  }
  function lightsOut() {
    setStartLightsDOM(0); setStartLights3D(0);
    $('lights').classList.add('out');
    audio.beep(980, 0.5, 0.16);
    showBigMsg('LIGHTS OUT AND AWAY WE GO!', 2.0);
    state = 'racing'; raceTime = 0;
    for (const r of R) { r.lapStartTime = 0; }
    setTimeout(() => { if (state === 'racing') $('lights').classList.add('hide'); }, 1200);
  }
  function showBigMsg(txt, t) { const el = $('bigMsg'); el.textContent = txt; el.style.opacity = 1; el.classList.remove('hide'); bigMsgT = t; }
  function showLapToast(html, t) { const el = $('lapToast'); el.innerHTML = html; el.classList.remove('hide'); lapToastT = t; }

  /* ================================================================== */
  /*  SIMULATION                                                        */
  /* ================================================================== */
  function readPlayerInput() {
    const up = keys.KeyW || keys.ArrowUp, down = keys.KeyS || keys.ArrowDown;
    const right = keys.KeyD || keys.ArrowRight, left = keys.KeyA || keys.ArrowLeft;
    const ers = keys.ShiftLeft || keys.ShiftRight || keys.Space;
    return {
      throttle: (up || touch.gas) ? 1 : 0,
      brake: (down || touch.brake) ? 1 : 0,
      steer: ((right || touch.right) ? 1 : 0) - ((left || touch.left) ? 1 : 0),
      ers: !!(ers || touch.ers)
    };
  }

  function aiControl(r, dt) {
    const ai = r.ai || { skill: 1.0, lane: 0, phase: 0, freq: 0.25, react: 0 };
    if (raceTime < (ai.react || 0)) return { thr: 0, brk: 0, latVel: 0 };
    const v = r.speed, dist = r.dist;
    let vT = 92.5 * ai.skill;
    const look = 8 + v * 1.45;
    for (let k = 0; k < 8; k++) {
      const dl = (k / 7) * look;
      const kap = Math.abs(TK.curvAt(dist + dl));
      const vc = Math.sqrt((17.9 * ai.skill) / Math.max(kap, 1e-4));
      const va = Math.sqrt(vc * vc + 2 * 30 * dl);
      if (va < vT) vT = va;
    }
    if (r.idx !== PLAYER_IDX) {
      const gap = R[PLAYER_IDX].prog - r.prog;
      if (gap > 80) vT *= 1.05; else if (gap < -120) vT *= 0.95;
    }
    let laneTarget = ai.lane + Math.sin(realTime * ai.freq + ai.phase) * 1.25;
    for (let j = 0; j < 6; j++) {
      if (j === r.idx) continue;
      const o = R[j]; const dgap = o.prog - r.prog;
      if (dgap > 0.3 && dgap < 6.5 + v * 0.17) {
        const dl = o.lat - r.lat;
        if (Math.abs(dl) < 3.1) {
          laneTarget = o.lat + (dl >= 0 ? -3.3 : 3.3);
          if (dgap < 4.5 + v * 0.06) vT = Math.min(vT, o.speed * 0.965);
        }
      }
    }
    laneTarget = clamp(laneTarget, -4.7, 4.7);
    let latVel = clamp((laneTarget - r.lat) * 1.5 - r.latVel * 0.3, -5.2, 5.2);
    // feed-forward the centrifugal drift so the car holds its lane through corners
    const aCentNow = -TK.curvAt(dist) * v * v;
    latVel = clamp(latVel - 0.30 * aCentNow, -6.3, 6.3);
    if (r.lat > 4.6) latVel -= (r.lat - 4.6) * 4.0;
    if (r.lat < -4.6) latVel -= (r.lat + 4.6) * 4.0;
    latVel = clamp(latVel, -6.4, 6.4);
    let thr = 0, brk = 0;
    if (v < vT - 0.6) thr = 1;
    else if (v > vT + 0.8) { thr = 0; brk = clamp((v - vT) / 5, 0, 1); }
    else thr = 0.45;
    return { thr, brk, latVel };
  }

  function integrateCar(r, dt, ctl, isAI) {
    r.throttle = ctl.throttle; r.brake = ctl.brake;
    const v = r.speed, L = TK.L;
    const aGrip = 20.0 * ((r.isPlayer && !dbg.autopilot) ? 1.0 : (r.ai ? r.ai.skill : 1.0));
    const curv = TK.curvAt(r.dist);
    const aCent = -curv * v * v;
    let desired;
    if (r.isPlayer && !dbg.autopilot) desired = r.steerInput * Math.min(7.2, v * 0.16) * Math.min(1, v / 6);
    else desired = ctl.latVelDesired || 0;
    let aWant = (desired - r.latVel) / 0.30;
    aWant = clamp(aWant, -aGrip, aGrip);
    r.latVel += (aCent + aWant) * dt;
    r.lat += r.latVel * dt;

    // ERS
    const boost = ctl.ers && r.ers > 0.02 && ctl.throttle > 0.1 && v > 2;
    r.boost = boost;
    if (boost) r.ers = Math.max(0, r.ers - 0.24 * dt);
    else if (ctl.brake > 0.1) r.ers = Math.min(1, r.ers + 0.16 * dt);
    else r.ers = Math.min(1, r.ers + 0.035 * dt);

    // longitudinal
    const vmax = 92.5;
    let acc = 17.0 * (1 - Math.pow(Math.min(1, v / vmax), 1.8)) * (0.35 + 0.65 * ctl.throttle);
    if (boost) acc *= 1.30;
    if (ctl.throttle <= 0.05) acc = 0;
    acc -= 0.00026 * v * v + 0.35 + (ctl.throttle <= 0.05 ? 1.4 : 0);
    if (ctl.brake > 0.05) acc -= 36 * ctl.brake;
    r.speed = Math.max(0, v + acc * dt);

    // barrier
    if (Math.abs(r.lat) > LAT_LIMIT) {
      const sgn = Math.sign(r.lat);
      r.lat = sgn * LAT_LIMIT;
      const imp = Math.abs(r.latVel);
      if (imp > 1.2) {
        r.latVel = -r.latVel * 0.55 - sgn * 1.9;
        r.speed *= (1 - Math.min(0.14, imp * 0.012));
        r.scrape = Math.max(r.scrape, Math.min(1, imp * 0.12));
        if (r.isPlayer) {
          spawnSparks(r, 12 + Math.floor(imp * 2));
          camShake = Math.max(camShake, Math.min(0.6, imp * 0.06));
        }
      } else {
        r.latVel = -sgn * Math.abs(r.latVel) * 0.1;
        r.speed = Math.max(0, r.speed - 7 * dt);
        r.scrape = Math.max(r.scrape, 0.35);
        if (r.isPlayer && Math.random() < dt * 22) spawnSparks(r, 3);
      }
    }
    r.scrape = Math.max(0, r.scrape - dt * 3.2);

    // gear + rpm
    const thr = [0, 13, 24, 36, 48, 60, 71, 81, 96];
    let g = 1; while (g < 8 && r.speed >= thr[g]) g++;
    r.gear = g;
    const frac = clamp((r.speed - thr[g - 1]) / (thr[g] - thr[g - 1]), 0, 1);
    r.rpm = 4200 + frac * 9600 + ((ctl.throttle > 0.5 && r.speed < 3) ? 3000 : 0);

    // progress
    r.prog += r.speed * dt;
    r.dist = TK.wrap(TK.startDist + r.prog);
    // steering visual
    if (r.isPlayer && !dbg.autopilot) r.steerVisT = r.steerInput;
    else r.steerVisT = -clamp(desired / 5.6, -1, 1);
    r.steerVis += (r.steerVisT - r.steerVis) * Math.min(1, 10 * dt);

    // laps
    const lapsNow = r.prog > 0 ? Math.floor(r.prog / L) : 0;
    if (lapsNow > r.laps) {
      r.laps = lapsNow;
      const lt = raceTime - r.lapStartTime;
      r.lastLap = lt;
      const isBest = (r.bestLap === null || lt < r.bestLap);
      if (isBest) r.bestLap = lt;
      r.lapStartTime = raceTime;
      if (r.isPlayer && r.laps < TOTAL_LAPS) onPlayerLap(r.laps, lt, isBest);
      if (r.laps >= TOTAL_LAPS && !r.finished) {
        r.finished = true; r.finishTime = raceTime;
        if (r.isPlayer) onPlayerFinish();
      }
    }
  }

  function onPlayerLap(lapsDone, lt, isBest) {
    const txt = 'LAP ' + Math.min(TOTAL_LAPS, lapsDone + 1) + '/' + TOTAL_LAPS + (isBest ? ' · FASTEST LAP!' : '') + '<b>' + fmtTime(lt) + '</b>';
    showLapToast(txt, 2.8);
  }

  function onPlayerFinish() {
    state = 'finished';
    finishRevealT = 1.0;
    const sorted = ranked();
    curPos = sorted.indexOf(R[PLAYER_IDX]) + 1;
    showBigMsg(curPos === 1 ? '🏆 VICTORY IN MONACO!' : 'FINISH · P' + curPos, 1.0);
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
          b.lat += sdl * push; a.lat -= sdl * push;
          b.latVel += sdl * 1.1; a.latVel -= sdl * 1.1;
          const rear = dp > 0 ? a : b;
          rear.speed *= 0.975;
          if (hitCD <= 0 && (a.isPlayer || b.isPlayer)) {
            hitCD = 0.45; camShake = Math.max(camShake, 0.3);
            spawnSparks(a.isPlayer ? a : b, 8);
            audio.scrape(0.5);
          }
        }
      }
    }
  }

  function updateSim(dt) {
    // player
    const p = R[PLAYER_IDX];
    if (dbg.autopilot) {
      const c = aiControl(p, dt);
      // temporarily give autopilot an AI profile
      if (!p.ai) p.ai = { skill: 0.985, lane: 0.4, phase: 0, freq: 0.21, react: 0, name: 'AUTO' };
      integrateCar(p, dt, { throttle: c.thr, brake: c.brk, latVelDesired: c.latVel, ers: p.ers > 0.4 && Math.abs(TK.curvAt(p.dist + 30)) < 0.004 }, false);
    } else {
      const inp = readPlayerInput();
      p.steerInput += (inp.steer - p.steerInput) * Math.min(1, 9 * dt);
      integrateCar(p, dt, { throttle: inp.throttle, brake: inp.brake, latVelDesired: 0, ers: inp.ers }, false);
    }
    // AI
    for (let i = 0; i < 5; i++) {
      const r = R[i];
      const c = aiControl(r, dt);
      integrateCar(r, dt, { throttle: c.thr, brake: c.brk, latVelDesired: c.latVel, ers: false }, true);
    }
    separateCars(dt);
    // ranking
    const sorted = ranked();
    curPos = sorted.indexOf(p) + 1;

    // visuals + fx per car
    for (const r of R) { updateCarVisual(r, dt); emitSpray(r, dt); }

    // audio state
    const rpm01 = clamp((p.rpm - 4200) / 9600, 0, 1);
    audio.update({ rpm01, throttle: p.throttle, speed: p.speed, boost: p.boost, scrape: p.scrape });
  }

  function updateCarVisual(r, dt) {
    const s = TK.sample(r.dist);
    const g = r.model.group;
    const x = s.x + s.lx * r.lat, z = s.z + s.lz * r.lat;
    const yaw = s.yaw + r.latVel * 0.028 - r.steerVis * 0.012;
    g.position.set(x, 0, z);
    g.rotation.set(clamp(r.brake * 0.022 - r.throttle * 0.008, -0.03, 0.03), yaw, clamp(-r.latVel * 0.008, -0.05, 0.05));
    // wheels
    r.wheelRot = (r.wheelRot + (r.speed / 0.36) * dt) % (Math.PI * 2);
    for (const w of r.model.wheels) w.rotation.x = r.wheelRot;
    for (const h of r.model.steer) h.rotation.y = -r.steerVis * 0.34;
    // brake glow
    const braking = r.brake > 0.4 && r.speed > 6;
    const targetOp = (fxOn && braking) ? 0.9 : 0.0;
    r.brakeOp += (targetOp - r.brakeOp) * Math.min(1, dt * 14);
    r.model.brakeMat.opacity = r.brakeOp;
    // flashing rain light
    const flick = state === 'racing' ? (Math.sin(clock * 34 + r.idx * 1.9) > -0.15) : (state === 'title' ? (Math.sin(clock * 5.5 + r.idx * 1.2) > 0.25) : false);
    if (fxOn) r.model.rainMat.color.setRGB(flick ? 6.5 : 0.16, flick ? 0.24 : 0.015, flick ? 0.11 : 0.015);
    else r.model.rainMat.color.setRGB(flick ? 0.95 : 0.28, flick ? 0.10 : 0.04, flick ? 0.06 : 0.04);
  }

  function syncAllCars(dt) {
    for (const r of R) updateCarVisual(r, dt);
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
    const yaw = s.yaw + p.latVel * 0.028;
    const fx_ = Math.sin(yaw), fz_ = Math.cos(yaw);
    const x = s.x + s.lx * p.lat, z = s.z + s.lz * p.lat;
    const k = clamp(p.speed / 85, 0, 1);
    if (camMode === 'chase') {
      const back = 7.45 + k * 1.35;
      const h = 2.42 + k * 0.26;
      tPos.set(x - fx_ * back, h, z - fz_ * back);
      tLook.set(x + fx_ * (7.5 + k * 8), 0.98, z + fz_ * (7.5 + k * 8));
      tFov = 60 + k * 17;
      smooth = 1 - Math.exp(-dt * 8.5);
    } else if (camMode === 'tcam') {
      tPos.set(x + fx_ * 0.10, 1.20, z + fz_ * 0.10);
      tLook.set(x + fx_ * 20, 0.72, z + fz_ * 20);
      tFov = 74 + k * 9;
      smooth = 1;
      camPos.copy(tPos); camLook.copy(tLook);
      camPos.y += Math.sin(clock * 41) * 0.004 * (1 + k * 2);
      camPos.x += s.lx * (p.latVel * 0.008);
    } else { // bumper
      tPos.set(x + fx_ * 2.45, 0.58, z + fz_ * 2.45);
      tLook.set(x + fx_ * 24, 0.5, z + fz_ * 24);
      tFov = 70 + k * 11;
      smooth = 1;
      camPos.copy(tPos); camLook.copy(tLook);
    }
    if (snapThis || smooth >= 1) { camPos.copy(tPos); camLook.copy(tLook); }
    else { camPos.lerp(tPos, smooth); camLook.lerp(tLook, smooth); }
    camFov += (tFov - camFov) * Math.min(1, dt * 5);

    // shake
    camShake = Math.max(0, camShake - dt * 1.8);
    const sh = camShake * 0.16 + k * k * 0.012;
    camera.position.copy(camPos);
    camera.position.x += Math.sin(clock * 47.3) * sh + Math.sin(clock * 31.1) * sh * 0.6;
    camera.position.y += Math.sin(clock * 53.7) * sh * 0.7;
    camera.lookAt(camLook);
    camera.fov = camFov; camera.updateProjectionMatrix();
  }

  /* ================================================================== */
  /*  RENDER                                                            */
  /* ================================================================== */
  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    const pr = Math.min(window.devicePixelRatio || 1, 1.5);
    renderer.setPixelRatio(pr);
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    const bw = Math.round(w * pr), bh = Math.round(h * pr);
    if (post) post.resize(bw, bh);
    if (reflector) reflector.rt.setSize(Math.max(384, Math.round(bw * 0.5)), Math.max(216, Math.round(bh * 0.5)));
  }

  function speedBlurAmount() {
    const p = R[PLAYER_IDX]; if (!p) return 0;
    const kmh = p.speed * 3.6;
    const s = clamp((kmh - 130) / 180, 0, 1);
    return s * 0.075;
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
      post.render(scene, camera, { time: clock, speedBlur: speedBlurAmount() });
    } else {
      renderer.setRenderTarget(null);
      renderer.render(scene, camera);
    }
  }

  /* ================================================================== */
  /*  FX TOGGLE                                                         */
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
    // flip DOM
    const t = 'FX: ' + (fxOn ? 'ON' : 'OFF');
    for (const id of ['btnFx', 'titleFx']) {
      const el = $(id); if (!el) continue;
      el.textContent = t;
      el.classList.toggle('on', fxOn); el.classList.toggle('off', !fxOn);
    }
    const pfx = $('pFx'); if (pfx) pfx.textContent = 'GRAPHICS FX: ' + (fxOn ? 'ON' : 'OFF');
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
    g.strokeStyle = 'rgba(210,220,236,0.28)'; g.lineWidth = 8;
    g.beginPath();
    for (let i = 0; i <= TK.N; i += 6) { const k = i % TK.N; const p = mmPt(TK.PX[k], TK.PZ[k]); if (i === 0) g.moveTo(p[0], p[1]); else g.lineTo(p[0], p[1]); }
    g.stroke();
    // tunnel highlight
    g.strokeStyle = 'rgba(255,180,90,0.75)'; g.lineWidth = 3;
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
      g.beginPath(); g.arc(p[0], p[1], r.isPlayer ? 5 : 3.6, 0, 7);
      g.fillStyle = r.isPlayer ? '#ffffff' : MF.LIVERIES[r.liveryIdx].ui;
      g.fill();
      if (r.isPlayer) { g.lineWidth = 2.2; g.strokeStyle = '#ff4a1f'; g.stroke(); }
    }
  }

  let hudAcc = 0;
  function updateHUD(dt) {
    hudAcc += dt;
    if (bigMsgT > 0) { bigMsgT -= dt; $('bigMsg').style.opacity = Math.max(0, Math.min(1, bigMsgT / 0.45)); if (bigMsgT <= 0) $('bigMsg').classList.add('hide'); }
    if (lapToastT > 0) { lapToastT -= dt; if (lapToastT <= 0) $('lapToast').classList.add('hide'); }
    if (state === 'title' || state === 'boot') return;
    if (hudAcc < 0.045) return;
    hudAcc = 0;
    const p = R[PLAYER_IDX];
    $('hPos').textContent = 'P' + curPos;
    $('hLap').textContent = String(Math.min(TOTAL_LAPS, p.laps + 1));
    $('hTimer').textContent = fmtTime(raceTime);
    const kmh = Math.round(p.speed * 3.6);
    $('hSpeed').textContent = String(kmh);
    $('hSpeedBar').style.width = Math.min(100, kmh / 330 * 100) + '%';
    $('hGear').textContent = (state === 'countdown' || p.speed < 0.5) ? 'N' : String(p.gear);
    $('hErs').style.width = Math.round(p.ers * 100) + '%';
    $('hErsPct').textContent = Math.round(p.ers * 100) + '%';
    $('hLast').textContent = fmtTime(p.lastLap);
    $('hBest').textContent = fmtTime(p.bestLap);
    // sector name
    let sec = TK.sections[0];
    for (const s of TK.sections) { if (p.dist >= s.a && p.dist < s.b) { sec = s; break; } }
    $('hSectorName').textContent = sec.name + ' · ' + sec.ko;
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
    $('resSub').textContent = pos === 1 ? '🏆 VICTORY IN MONACO · WET GRAND PRIX' : 'RACE COMPLETE · MONACO WET GRAND PRIX';
    $('resSub').textContent = (pos === 1 ? 'VICTORY IN MONACO · ' : pos <= 3 ? 'PODIUM FINISH · ' : 'RACE COMPLETE · ') + 'BEST LAP ' + fmtTime(p.bestLap);
  }

  /* ================================================================== */
  /*  UI / INPUT                                                        */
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

    $('btnPlay').addEventListener('click', () => { audio.start(); startRace(); });
    $('btnFx').addEventListener('click', () => setFX(!fxOn));
    $('titleFx').addEventListener('click', () => setFX(!fxOn));
    $('pFx').addEventListener('click', () => setFX(!fxOn));
    $('btnCam').addEventListener('click', () => cycleCam());
    $('btnAudio').addEventListener('click', () => { audio.start(); audio.setEnabled(!audio.isEnabled()); $('btnAudio').innerHTML = (audio.isEnabled() ? '🔊' : '🔇') + ' <b>' + (audio.isEnabled() ? 'ON' : 'OFF') + '</b>'; });
    $('btnPause').addEventListener('click', () => { if (state === 'racing') pauseGame(true); });
    $('pResume').addEventListener('click', () => pauseGame(false));
    $('pRestart').addEventListener('click', () => { pauseGame(false); startRace(); });
    $('pTitle').addEventListener('click', () => { pauseGame(false); toTitle(); });
    $('rRestart').addEventListener('click', () => startRace());
    $('rTitle').addEventListener('click', () => toTitle());

    // touch buttons
    const bindHold = (id, on, off) => {
      const el = $(id);
      const down = e => { e.preventDefault(); el.classList.add('down'); on(); };
      const up = e => { e.preventDefault(); el.classList.remove('down'); off(); };
      el.addEventListener('pointerdown', down);
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('pointerleave', up);
      el.addEventListener('contextmenu', e => e.preventDefault());
    };
    bindHold('tL', () => touch.left = true, () => touch.left = false);
    bindHold('tR', () => touch.right = true, () => touch.right = false);
    bindHold('tGas', () => touch.gas = true, () => touch.gas = false);
    bindHold('tBrake', () => touch.brake = true, () => touch.brake = false);
    bindHold('tErs', () => touch.ers = true, () => touch.ers = false);

    window.addEventListener('keydown', e => {
      if (e.repeat) { if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault(); return; }
      keys[e.code] = true;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      if (e.code === 'KeyC') cycleCam();
      if (e.code === 'KeyG') setFX(!fxOn);
      if (e.code === 'KeyP' || e.code === 'Escape') { if (state === 'racing') pauseGame(!modalPaused); }
      if (e.code === 'KeyR' && (state === 'racing') && !paused()) resetPlayerToTrack();
      if (e.code === 'Enter' && state === 'title') { audio.start(); startRace(); }
    });
    window.addEventListener('keyup', e => { keys[e.code] = false; });
    window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

    window.addEventListener('resize', () => { if (renderer) resize(); });
    setupMinimap();
  }

  const paused = () => modalPaused;
  function pauseGame(on) {
    if (state !== 'racing' && on) return;
    modalPaused = !!on;
    $('pause').classList.toggle('hide', !modalPaused);
  }
  function cycleCam() {
    camFree = null;
    const i = CAM_MODES.indexOf(camMode);
    camMode = CAM_MODES[(i + 1) % CAM_MODES.length];
    $('camLbl').textContent = CAM_LABELS[camMode];
    camSnap = true;
  }
  function resetPlayerToTrack() {
    const p = R[PLAYER_IDX];
    p.lat = 0; p.latVel = 0; p.speed = Math.min(p.speed, 22); p.steerInput = 0;
  }
  function setPlayerLivery(i) {
    if (i === playerLiveryIdx) return;
    playerLiveryIdx = i;
    document.querySelectorAll('.swatch').forEach((el, k) => el.classList.toggle('sel', k === i));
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
    renderFrame(dt);
    updateHUD(dt);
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
        state, fxOn, camMode, modalPaused, simPaused, frame: frameCount, fps: Math.round(fpsAvg), frameMs: Math.round(lastFrameMs),
        clock: +clock.toFixed(2), raceTime: +raceTime.toFixed(2), trackLen: +TK.L.toFixed(1),
        buildings: world.buildingCount, player: p ? { prog: +p.prog.toFixed(1), dist: +p.dist.toFixed(1), lat: +p.lat.toFixed(2), kmh: Math.round(p.speed * 3.6), lap: p.laps + 1, laps: p.laps, pos: curPos, gear: p.gear, ers: +p.ers.toFixed(2), finished: p.finished, best: p.bestLap } : null,
        ai: R.slice(0, 5).map(r => ({ prog: +r.prog.toFixed(1), kmh: Math.round(r.speed * 3600 / 1000), lat: +r.lat.toFixed(2), laps: r.laps })),
        renderer: renderer ? { calls: renderer.info.render.calls, tris: renderer.info.render.triangles } : null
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
      return { state, lightsOn: document.querySelectorAll('#lights .col.on').length, msg: ($('lightsMsg') || {}).textContent };
    },
    setFX, setCam(mode) { if (CAM_MODES.includes(mode)) { camMode = mode; $('camLbl').textContent = CAM_LABELS[mode]; camFree = null; camSnap = true; } },
    cycleCam, pauseSim(b) { simPaused = !!b; },
    setLivery(i) { if (state === 'title') setPlayerLivery(i); },
    toTitle() { toTitle(); },
    startRace() { startRace(); },
    freeCam(px, py, pz, tx, ty, tz, fov) { camFree = { px, py, pz, tx, ty, tz, fov: fov || 60 }; },
    clearFreeCam() { camFree = null; camSnap = true; },
    teleport(frac, lat, kmh, opts) {
      opts = opts || {};
      if (state === 'title' || state === 'countdown') { $('title').classList.add('hide'); $('hud').classList.remove('hide'); if (state === 'countdown') $('lights').classList.add('hide'); state = 'racing'; $('lights').classList.add('hide'); document.body.classList.add('racing'); }
      const p = R[PLAYER_IDX];
      p.prog = frac * TK.L; p.dist = TK.wrap(TK.startDist + p.prog); p.lat = lat || 0; p.latVel = 0;
      p.speed = (kmh === undefined ? 210 : kmh) / 3.6; p.laps = Math.max(0, Math.floor(p.prog / TK.L)); p.lapStartTime = 0;
      p.steerInput = 0; p.steerVis = 0; p.steerVisT = 0; p.throttle = 1; p.brake = 0; p.finished = false; p.lastLap = null; p.bestLap = null;
      raceTime = opts.raceTime === undefined ? 12.345 : opts.raceTime;
      // AI convoy around the player
      const gaps = opts.gaps || [8, 14.5, 21.5, -10, -17];
      const lats = opts.lats || [-1.9, 2.1, 0.5, 2.7, -2.7];
      for (let i = 0; i < 5; i++) {
        const r = R[i];
        r.prog = p.prog + gaps[i]; r.dist = TK.wrap(TK.startDist + r.prog); r.lat = lats[i]; r.latVel = 0;
        r.speed = p.speed * (gaps[i] > 0 ? 1.0 : 0.97); r.laps = Math.max(0, Math.floor(r.prog / TK.L)); r.finished = false; r.lastLap = null; r.bestLap = null;
        r.ai.lane = lats[i]; r.ai.react = 0;
      }
      if (spray) spray.clear(); if (sparks) sparks.clear();
      camSnap = true;
      bigMsgT = 0; lapToastT = 0; $('bigMsg').classList.add('hide'); $('lapToast').classList.add('hide'); $('lights').classList.add('hide');
      syncAllCars(0);
      camMode = opts.cam || camMode || 'chase'; $('camLbl').textContent = CAM_LABELS[camMode] || 'CHASE';
      // skip first frame camera smoothing
      updateCamera(0.016);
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
      return api.status();
    },
    stepRender() { renderFrame(0.016); updateHUD(1); }
  };
  window.__MONACO = api;

  window.addEventListener('DOMContentLoaded', boot);
  if (document.readyState !== 'loading') boot();
})();
