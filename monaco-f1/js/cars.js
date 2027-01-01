/* =========================================================================
   MONACO F1 — procedural Formula 1 car (sculpted, merged, PBR + raw pair)
   local frame: +Z = nose, +X = right, +Y = up, ground y = 0
   ========================================================================= */
(function () {
  const T = THREE;
  const MF = (window.MF = window.MF || {});
  const Y = new T.Vector3(0, 1, 0);

  MF.LIVERIES = [
    { id: 'red',    name: 'RED',    ui: '#d2141e', paint: 0xc2101c, accent: 0xf4f4f4, helmet: 0xffcf1a },
    { id: 'papaya', name: 'PAPAYA', ui: '#ff7300', paint: 0xff6600, accent: 0x15171c, helmet: 0x00d2be },
    { id: 'blue',   name: 'BLUE',   ui: '#1d5fe0', paint: 0x0b3f9e, accent: 0x4db2ff, helmet: 0xffd400 },
    { id: 'silver', name: 'SILVER', ui: '#b8c0c8', paint: 0x9aa3ad, accent: 0x00d2be, helmet: 0x111418 },
    { id: 'green',  name: 'GREEN',  ui: '#18a05f', paint: 0x0f6b46, accent: 0xd4ff3a, helmet: 0xffffff },
    { id: 'black',  name: 'BLACK',  ui: '#2a2d35', paint: 0x121419, accent: 0xd6b25a, helmet: 0xc8101a },
    { id: 'white',  name: 'WHITE',  ui: '#e9e7e2', paint: 0xe9e7e2, accent: 0xc8101a, helmet: 0x0b3f9e }
  ];

  function mat4(px, py, pz, rx, ry, rz, sx, sy, sz) { return MF.mat4(px, py, pz, rx, ry, rz, sx, sy, sz); }
  function rod(ax, ay, az, bx, by, bz, r) {
    const a = new T.Vector3(ax, ay, az), b = new T.Vector3(bx, by, bz);
    const dir = new T.Vector3().subVectors(b, a); const len = dir.length();
    const geo = new T.CylinderGeometry(r, r, len, 6);
    const q = new T.Quaternion().setFromUnitVectors(Y, dir.clone().normalize());
    const m = new T.Matrix4().compose(new T.Vector3().addVectors(a, b).multiplyScalar(0.5), q, new T.Vector3(1, 1, 1));
    return { geo, matrix: m };
  }

  MF.buildCar = function (liveryIdx) {
    const lv = MF.LIVERIES[liveryIdx];
    const group = new T.Group();
    const parts = { paint: [], accent: [], carbon: [], black: [], metal: [], helmet: [], visor: [] };
    const B = (key, w, h, d, x, y, z, rx, ry, rz, sx, sy, sz) => {
      parts[key].push({ geo: new T.BoxGeometry(w, h, d), matrix: mat4(x, y, z, rx, ry, rz, sx, sy, sz) });
    };
    const CYL = (key, rt, rb, h, seg, x, y, z, rx, ry, rz, sx, sy, sz) => {
      const g = new T.CylinderGeometry(rt, rb, h, seg);
      parts[key].push({ geo: g, matrix: mat4(x, y, z, rx, ry, rz, sx, sy, sz) });
    };

    /* ---------- livery paint ---------- */
    // sculpted nose cone (flattened, widening toward cockpit)
    CYL('paint', 0.05, 0.165, 1.95, 12, 0, 0.40, 1.50, Math.PI / 2, 0, 0, 1.45, 1, 0.72);
    // nose tip
    B('paint', 0.21, 0.075, 0.34, 0, 0.375, 2.56);
    // tub / chassis
    B('paint', 0.62, 0.28, 1.35, 0, 0.48, 0.45);
    B('paint', 0.50, 0.12, 0.62, 0, 0.615, 0.30);
    // sidepods (capsules, flattened)
    for (const sx of [1, -1]) {
      const cap = new T.CapsuleGeometry(0.25, 1.42, 6, 14);
      parts.paint.push({ geo: cap, matrix: mat4(sx * 0.50, 0.355, -0.45, Math.PI / 2, 0, 0, 1.06, 1, 0.86) });
      // inlet lip
      B('paint', 0.47, 0.055, 0.1, sx * 0.50, 0.545, 0.46);
      // mirrors
      B('paint', 0.13, 0.07, 0.045, sx * 0.46, 0.80, 0.70);
    }
    // engine cover (tapering to the rear)
    CYL('paint', 0.225, 0.07, 2.05, 14, 0, 0.46, -0.95, Math.PI / 2, 0, 0, 1.16, 1, 1.0);
    // airbox
    CYL('paint', 0.13, 0.05, 0.58, 12, 0, 0.83, 0.32, Math.PI / 2, 0, 0, 1.0, 1, 0.92);
    // front wing endplates, upper flap
    for (const sx of [1, -1]) {
      B('paint', 0.035, 0.36, 0.66, sx * 0.965, 0.20, 2.60);
      B('paint', 0.035, 0.26, 0.46, sx * 0.60, 0.62, -2.42);
    }
    B('paint', 1.66, 0.022, 0.26, 0, 0.245, 2.46, -0.44);
    // mirror stalks
    for (const sx of [1, -1]) B('accent', 0.03, 0.11, 0.03, sx * 0.42, 0.74, 0.70, 0, 0, sx * -0.5);

    /* ---------- accent ---------- */
    B('accent', 1.86, 0.02, 0.27, 0, 0.172, 2.60, -0.22);
    // shark fin
    B('accent', 0.028, 0.16, 1.25, 0, 0.845, -1.15);
    // front wing endplate tips
    for (const sx of [1, -1]) B('accent', 0.04, 0.05, 0.7, sx * 0.965, 0.375, 2.60);
    // sidepod number stripe
    for (const sx of [1, -1]) B('accent', 0.02, 0.16, 0.9, sx * 0.745, 0.42, -0.5);

    /* ---------- carbon ---------- */
    B('carbon', 1.34, 0.045, 4.45, 0, 0.125, -0.05);                 // floor
    B('carbon', 1.95, 0.032, 0.46, 0, 0.115, 2.68);                  // front wing main plane
    for (const sx of [1, -1]) {
      B('carbon', 0.03, 0.3, 0.3, sx * 0.30, 0.30, 1.72, 0, 0, 0);  // suspension cover
      B('carbon', 0.025, 0.1, 2.7, sx * 0.655, 0.19, -0.32);         // floor edge fence
      B('carbon', 0.045, 0.20, 0.52, sx * 0.63, 0.28, 0.95, 0, sx * 0.32, 0); // bargeboard
      B('carbon', 0.035, 0.17, 0.12, sx * 0.13, 0.24, 2.55);        // wing pillars
      B('carbon', 0.025, 0.09, 1.0, sx * 0.26, 0.67, 1.15, 0.10, 0, 0); // nose top spine
    }
    // halo ring + front strut
    {
      const tor = new T.TorusGeometry(0.335, 0.034, 8, 28, Math.PI * 1.12);
      parts.carbon.push({ geo: tor, matrix: mat4(0, 0.885, 0.30, -Math.PI / 2, Math.PI, 0, 1, 1, 1) });
      parts.carbon.push(rod(0, 0.885, 0.635, 0, 0.62, 0.76, 0.032));
      parts.carbon.push(rod(0, 0.885, 0.30, 0, 0.88, -0.03, 0.03));
    }
    // rear wing: main plane, DRS flap, beam wing, pylon
    B('carbon', 1.02, 0.036, 0.52, 0, 1.03, -2.44, 0.17);
    B('carbon', 1.0, 0.028, 0.23, 0, 1.215, -2.57, 0.62);
    B('carbon', 0.95, 0.03, 0.19, 0, 0.63, -2.58, 0.22);
    B('carbon', 0.055, 0.55, 0.30, 0, 0.78, -2.30);
    // diffuser
    B('carbon', 1.04, 0.03, 0.56, 0, 0.165, -2.34, 0.30);
    for (let i = -2; i <= 2; i++) B('carbon', 0.025, 0.17, 0.52, i * 0.22, 0.16, -2.34);
    B('carbon', 0.27, 0.21, 0.42, 0, 0.42, -2.45);
    B('carbon', 0.62, 0.14, 0.5, 0, 0.36, 1.25, 0.05);                // nose underside chassis taper

    /* ---------- matte black ---------- */
    B('black', 0.41, 0.055, 0.66, 0, 0.655, 0.42);                   // cockpit opening
    for (const sx of [1, -1]) B('black', 0.40, 0.26, 0.05, sx * 0.50, 0.395, 0.505); // sidepod intakes
    {
      const c = new T.CircleGeometry(0.088, 16);
      parts.black.push({ geo: c, matrix: mat4(0, 0.83, 0.612, 0, 0, 0, 1, 0.92, 1) });
    }
    B('black', 0.10, 0.10, 0.045, 0, 0.44, -2.68);                    // rain light housing
    for (const sx of [1, -1]) B('black', 0.03, 0.24, 0.72, sx * 0.825, 0.36, 0.0, 0, 0, 0, 1, 1, 1); // sidepod undercut shadow

    /* ---------- helmet + visor ---------- */
    {
      const h = new T.SphereGeometry(0.152, 18, 14);
      parts.helmet.push({ geo: h, matrix: mat4(0, 0.845, 0.36, 0, 0, 0, 1, 1, 1.04) });
      const v = new T.SphereGeometry(0.156, 16, 10);
      parts.visor.push({ geo: v, matrix: mat4(0, 0.862, 0.405, 0, 0, 0, 0.94, 0.36, 0.62) });
    }

    /* ---------- suspension rods ---------- */
    for (const sx of [1, -1]) {
      // front
      parts.metal.push(rod(sx * 0.20, 0.48, 1.52, sx * 0.72, 0.46, 1.68, 0.020));
      parts.metal.push(rod(sx * 0.20, 0.48, 1.93, sx * 0.72, 0.46, 1.76, 0.020));
      parts.metal.push(rod(sx * 0.22, 0.27, 1.52, sx * 0.72, 0.28, 1.68, 0.022));
      parts.metal.push(rod(sx * 0.22, 0.27, 1.93, sx * 0.72, 0.28, 1.76, 0.022));
      parts.metal.push(rod(sx * 0.22, 0.50, 1.58, sx * 0.70, 0.30, 1.73, 0.018));
      // rear
      parts.metal.push(rod(sx * 0.24, 0.53, -1.42, sx * 0.70, 0.50, -1.72, 0.022));
      parts.metal.push(rod(sx * 0.24, 0.53, -1.98, sx * 0.70, 0.50, -1.74, 0.022));
      parts.metal.push(rod(sx * 0.26, 0.25, -1.42, sx * 0.70, 0.26, -1.72, 0.024));
      parts.metal.push(rod(sx * 0.26, 0.25, -1.98, sx * 0.70, 0.26, -1.74, 0.024));
      parts.metal.push(rod(sx * 0.28, 0.37, -1.58, sx * 0.68, 0.37, -1.72, 0.020));
    }

    /* ---------- materials (FX + raw pair) ---------- */
    const TEX = MF.TEX;
    const fx = {
      paint: new T.MeshPhysicalMaterial({ color: lv.paint, metalness: 0.35, roughness: 0.28, clearcoat: 1.0, clearcoatRoughness: 0.06, envMapIntensity: 1.25 }),
      accent: new T.MeshPhysicalMaterial({ color: lv.accent, metalness: 0.3, roughness: 0.3, clearcoat: 1.0, clearcoatRoughness: 0.08, envMapIntensity: 1.1 }),
      carbon: new T.MeshPhysicalMaterial({ map: TEX.carbon, bumpMap: TEX.carbon, bumpScale: 0.35, color: 0xffffff, metalness: 0.45, roughness: 0.36, clearcoat: 0.75, clearcoatRoughness: 0.16, envMapIntensity: 1.0 }),
      black: new T.MeshStandardMaterial({ color: 0x08090b, roughness: 0.82, metalness: 0.1 }),
      metal: new T.MeshStandardMaterial({ color: 0xbfc6cf, metalness: 0.92, roughness: 0.28, envMapIntensity: 1.2 }),
      helmet: new T.MeshPhysicalMaterial({ color: lv.helmet, metalness: 0.2, roughness: 0.22, clearcoat: 1.0, clearcoatRoughness: 0.05, envMapIntensity: 1.2 }),
      visor: new T.MeshPhysicalMaterial({ color: 0x07080a, metalness: 0.6, roughness: 0.06, clearcoat: 1.0, envMapIntensity: 1.5 })
    };
    const raw = {
      paint: new T.MeshLambertMaterial({ color: lv.paint }),
      accent: new T.MeshLambertMaterial({ color: lv.accent }),
      carbon: new T.MeshLambertMaterial({ color: 0x26282d }),
      black: new T.MeshLambertMaterial({ color: 0x121316 }),
      metal: new T.MeshLambertMaterial({ color: 0x9aa0a8 }),
      helmet: new T.MeshLambertMaterial({ color: lv.helmet }),
      visor: new T.MeshLambertMaterial({ color: 0x0a0a0c })
    };
    const reg = MF.matReg;
    for (const key of Object.keys(parts)) {
      if (!parts[key].length) continue;
      const geo = MF.mergeParts(parts[key]);
      const m = new T.Mesh(geo, fx[key]);
      m.castShadow = true; m.layers.enable(1);
      group.add(m);
      reg.push({ mesh: m, fx: fx[key], raw: raw[key] });
    }

    /* ---------- rain light (flashing red LED) ---------- */
    const rainMat = new T.MeshBasicMaterial({ color: new T.Color(0.22, 0.02, 0.02) });
    const rainLight = new T.Mesh(new T.BoxGeometry(0.09, 0.09, 0.05), rainMat);
    rainLight.position.set(0, 0.44, -2.715);
    rainLight.layers.enable(1);
    group.add(rainLight);

    /* ---------- wheels ---------- */
    const tireFx = new T.MeshStandardMaterial({ map: TEX.tire, color: 0xffffff, roughness: 0.58, metalness: 0.0 });
    const tireRaw = new T.MeshLambertMaterial({ color: 0x1b1c20 });
    const rimFx = new T.MeshStandardMaterial({ map: TEX.rim, color: 0xffffff, roughness: 0.26, metalness: 0.85, envMapIntensity: 1.3 });
    const rimRaw = new T.MeshLambertMaterial({ color: 0x9ba1a9 });
    const brakeMat = new T.MeshBasicMaterial({ color: new T.Color(1.0, 0.35, 0.06), transparent: true, opacity: 0.0, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide });

    const wheels = [], steer = [];
    const wheelDefs = [
      { x: -0.84, z: 1.72, r: 0.35, w: 0.36, front: true, name: 'FL' },
      { x: 0.84, z: 1.72, r: 0.35, w: 0.36, front: true, name: 'FR' },
      { x: -0.82, z: -1.72, r: 0.37, w: 0.43, front: false, name: 'RL' },
      { x: 0.82, z: -1.72, r: 0.37, w: 0.43, front: false, name: 'RR' }
    ];
    for (const wd of wheelDefs) {
      const hub = new T.Group(); hub.position.set(wd.x, wd.r, wd.z);
      const spin = new T.Group(); hub.add(spin);
      const tg = new T.CylinderGeometry(wd.r, wd.r, wd.w, 28, 1, false); tg.rotateZ(Math.PI / 2);
      // round the shoulders slightly with scaled bulge rings? keep cylinder with 28 segs
      const tire = new T.Mesh(tg, tireFx); tire.castShadow = true; tire.layers.enable(1);
      spin.add(tire); reg.push({ mesh: tire, fx: tireFx, raw: tireRaw });
      const side = wd.x > 0 ? 1 : -1;
      // rim discs (outer + inner)
      const rgO = new T.CircleGeometry(wd.r * 0.68, 24); rgO.rotateY(side > 0 ? Math.PI / 2 : -Math.PI / 2);
      const rimO = new T.Mesh(rgO, rimFx); rimO.position.x = side * (wd.w / 2 + 0.006); rimO.layers.enable(1);
      spin.add(rimO); reg.push({ mesh: rimO, fx: rimFx, raw: rimRaw });
      const rgI = new T.CircleGeometry(wd.r * 0.66, 20); rgI.rotateY(side > 0 ? -Math.PI / 2 : Math.PI / 2);
      const rimI = new T.Mesh(rgI, rimFx); rimI.position.x = -side * (wd.w / 2 + 0.004); rimI.layers.enable(1);
      spin.add(rimI); reg.push({ mesh: rimI, fx: rimFx, raw: rimRaw });
      // glowing brake ring overlay
      const bg = new T.RingGeometry(wd.r * 0.30, wd.r * 0.66, 24); bg.rotateY(side > 0 ? Math.PI / 2 : -Math.PI / 2);
      const brake = new T.Mesh(bg, brakeMat); brake.position.x = side * (wd.w / 2 + 0.012); brake.renderOrder = 3;
      spin.add(brake);
      group.add(hub);
      wheels.push(spin);
      if (wd.front) steer.push(hub);
    }

    return { group, wheels, steer, rainMat, brakeMat, livery: lv, reg };
  };
})();
