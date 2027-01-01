/* =========================================================================
   MONACO F1 — reflections, post-processing (motion blur / bloom / ACES / grade),
   particle systems: roostertail spray, rain streaks, sparks
   ========================================================================= */
(function () {
  const T = THREE;
  const MF = (window.MF = window.MF || {});

  /* ====================================================================== */
  /*  PLANAR REFLECTION (mirror camera about y = plane)                     */
  /* ====================================================================== */
  MF.Reflector = function (renderer, scene, skyMesh) {
    const cam = new T.PerspectiveCamera();
    cam.layers.set(1);
    const rt = new T.WebGLRenderTarget(640, 360, { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: true });
    const texMat = new T.Matrix4();
    const bias = new T.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    const _p = new T.Vector3(), _d = new T.Vector3(), _t = new T.Vector3();
    const api = {
      rt, camera: cam, texMat,
      update(mainCam) {
        cam.fov = mainCam.fov; cam.aspect = mainCam.aspect; cam.near = mainCam.near; cam.far = mainCam.far;
        cam.updateProjectionMatrix();
        _p.setFromMatrixPosition(mainCam.matrixWorld);
        _d.set(0, 0, -1).applyQuaternion(mainCam.quaternion);
        _t.copy(_p).addScaledVector(_d, 10);
        cam.position.set(_p.x, -_p.y, _p.z);
        cam.up.set(0, -1, 0);
        cam.lookAt(_t.x, -_t.y, _t.z);
        cam.updateMatrixWorld(true);
        cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
        texMat.copy(bias).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
      },
      render() {
        const prevSky = skyMesh ? skyMesh.position.clone() : null;
        if (skyMesh) skyMesh.position.copy(cam.position);
        const oldTarget = renderer.getRenderTarget();
        renderer.setRenderTarget(rt);
        renderer.clear();
        renderer.render(scene, cam);
        renderer.setRenderTarget(oldTarget);
        if (skyMesh) skyMesh.position.copy(prevSky);
      }
    };
    return api;
  };

  /* ====================================================================== */
  /*  POST PROCESSING                                                       */
  /* ====================================================================== */
  function fsQuadMat(frag, uniforms) {
    return new T.ShaderMaterial({
      uniforms, depthTest: false, depthWrite: false,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: frag
    });
  }
  const FS_VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

  MF.PostFX = function (renderer) {
    const quadScene = new T.Scene();
    const quadCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const quad = new T.Mesh(new T.PlaneGeometry(2, 2), null);
    quad.frustumCulled = false;
    quadScene.add(quad);
    const rtOpts = { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false };
    const rtScene = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: true });
    const rtBright = new T.WebGLRenderTarget(4, 4, rtOpts);
    const rtBlurA = new T.WebGLRenderTarget(4, 4, rtOpts);
    const rtBlurB = new T.WebGLRenderTarget(4, 4, rtOpts);

    const brightMat = new T.ShaderMaterial({
      uniforms: { tDiffuse: { value: null }, uTexel: { value: new T.Vector2() }, uThreshold: { value: 1.1 } },
      depthTest: false, depthWrite: false,
      vertexShader: FS_VERT,
      fragmentShader: `
        uniform sampler2D tDiffuse; uniform vec2 uTexel; uniform float uThreshold; varying vec2 vUv;
        vec3 S(vec2 uv){ return texture2D(tDiffuse, uv).rgb; }
        void main(){
          vec3 c = S(vUv + uTexel*vec2(-1.0,-1.0)) + S(vUv + uTexel*vec2(1.0,-1.0)) + S(vUv + uTexel*vec2(-1.0,1.0)) + S(vUv + uTexel*vec2(1.0,1.0));
          c *= 0.25;
          c = min(c, vec3(24.0));
          float l = max(c.r, max(c.g, c.b));
          float k = smoothstep(uThreshold, uThreshold + 0.8, l);
          gl_FragColor = vec4(c * k, 1.0);
        }`
    });
    const blurMat = new T.ShaderMaterial({
      uniforms: { tDiffuse: { value: null }, uDir: { value: new T.Vector2() } },
      depthTest: false, depthWrite: false,
      vertexShader: FS_VERT,
      fragmentShader: `
        uniform sampler2D tDiffuse; uniform vec2 uDir; varying vec2 vUv;
        void main(){
          vec3 s = texture2D(tDiffuse, vUv).rgb * 0.2270;
          s += (texture2D(tDiffuse, vUv + uDir*1.3846).rgb + texture2D(tDiffuse, vUv - uDir*1.3846).rgb) * 0.3162;
          s += (texture2D(tDiffuse, vUv + uDir*3.2308).rgb + texture2D(tDiffuse, vUv - uDir*3.2308).rgb) * 0.0703;
          gl_FragColor = vec4(s, 1.0);
        }`
    });
    const finalMat = new T.ShaderMaterial({
      uniforms: {
        tScene: { value: null }, tBloom: { value: null },
        uRes: { value: new T.Vector2(1280, 720) },
        uTime: { value: 0 }, uSpeedBlur: { value: 0 }, uExposure: { value: 1.03 },
        uBloom: { value: 0.60 }, uFx: { value: 1 }, uBoost: { value: 0 }, uSpeedLines: { value: 0 }
      },
      depthTest: false, depthWrite: false,
      vertexShader: FS_VERT,
      fragmentShader: `
        uniform sampler2D tScene; uniform sampler2D tBloom;
        uniform vec2 uRes; uniform float uTime, uSpeedBlur, uExposure, uBloom, uFx, uBoost, uSpeedLines;
        varying vec2 vUv;
        float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
        vec3 aces(vec3 x){ x = max(x, 0.0); return clamp((x*(2.51*x + 0.03)) / (x*(2.43*x + 0.59) + 0.14), 0.0, 1.0); }
        void main(){
          vec2 uv = vUv;
          vec2 d = uv - 0.5;
          float r2 = dot(d, d);
          // ---- velocity-driven radial speed blur (strongest at screen edges) ----
          vec3 col = vec3(0.0);
          float jitter = hash12(uv * uRes + fract(uTime)*17.3);
          float strength = uSpeedBlur;
          for (int i = 0; i < 9; i++) {
            float t = (float(i) + jitter) / 9.0;
            vec2 o = d * t * strength * (0.22 + r2 * 2.6);
            col += texture2D(tScene, uv - o).rgb;
          }
          col /= 9.0;
          // ---- bloom ----
          vec3 bloom = texture2D(tBloom, uv).rgb;
          col += bloom * uBloom;
          col *= uExposure;
          // ---- ACES filmic tone map ----
          col = aces(col);
          col = pow(max(col, 0.0), vec3(1.0 / 2.2));
          // ---- cinematic wet-sunset grade: cool teal shadows, warm golden highlights ----
          float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
          vec3 shadowTint = vec3(0.84, 0.97, 1.10);
          col = mix(col * shadowTint + vec3(-0.010, 0.008, 0.030), col, smoothstep(0.02, 0.42, lum));
          float hl = smoothstep(0.42, 0.98, lum);
          col *= mix(vec3(1.0), vec3(1.075, 1.005, 0.915), hl);
          lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
          col = mix(vec3(lum), col, 1.17);
          col = clamp(col, 0.0, 1.0);
          // S-curve contrast
          col = mix(col, col*col*(3.0 - 2.0*col), 0.40);
          col = col * 1.015 - 0.006;
          // ---- radial speed lines (boost / top speed) ----
          if (uSpeedLines > 0.01) {
            vec2 dp = d * vec2(uRes.x / uRes.y, 1.0);
            float rad = length(dp);
            float ang = atan(dp.y, dp.x) / 6.2831853 + 0.5;
            float lanes = 72.0;
            float li = floor(ang * lanes);
            float lw = abs(fract(ang * lanes) - 0.5);
            float rnd = hash12(vec2(li, 3.71));
            float on = step(0.84, rnd);
            float ph = fract(rad * 2.6 - uTime * (2.2 + rnd * 2.6));
            float dash = smoothstep(0.0, 0.12, ph) * (1.0 - smoothstep(0.30, 0.52, ph));
            float thin = 1.0 - smoothstep(0.06, 0.16, lw);
            float edge = smoothstep(0.26, 0.72, rad);
            col += vec3(0.80, 0.90, 1.0) * on * dash * thin * edge * uSpeedLines * 0.62;
            // ERS edge kick: cool electric rim glow
            col += uBoost * smoothstep(0.50, 1.02, rad) * vec3(0.06, 0.16, 0.55) * 0.42;
          }
          // vignette
          float vig = smoothstep(0.95, 0.30, length(d * vec2(1.04, 1.14)));
          col *= mix(0.58, 1.0, vig);
          // film grain
          col += (hash12(uv * uRes * 1.37 + fract(uTime*0.71) * 91.7) - 0.5) * 0.026;
          gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
        }`
    });
    let W = 4, H = 4;
    const api = {
      rtScene, W, H,
      resize(w, h) {
        W = w; H = h;
        const bw = Math.max(4, Math.round(w / 4)), bh = Math.max(4, Math.round(h / 4));
        rtScene.setSize(w, h); rtBright.setSize(bw, bh); rtBlurA.setSize(bw, bh); rtBlurB.setSize(bw, bh);
        finalMat.uniforms.uRes.value.set(w, h);
        brightMat.uniforms.uTexel.value.set(1 / w, 1 / h);
        api.bw = bw; api.bh = bh;
      },
      render(scene, camera, params) {
        // 1) scene -> HDR target
        renderer.setRenderTarget(rtScene);
        renderer.clear();
        renderer.render(scene, camera);
        // 2) bright pass (quarter res)
        quad.material = brightMat;
        brightMat.uniforms.tDiffuse.value = rtScene.texture;
        renderer.setRenderTarget(rtBright); renderer.render(quadScene, quadCam);
        // 3) separable blur x2 passes (wide glow)
        const bx = 1 / api.bw, by = 1 / api.bh;
        quad.material = blurMat;
        for (let pass = 0; pass < 2; pass++) {
          const spread = pass === 0 ? 1.0 : 1.9;
          blurMat.uniforms.tDiffuse.value = pass === 0 ? rtBright.texture : rtBlurB.texture;
          blurMat.uniforms.uDir.value.set(bx * spread, 0);
          renderer.setRenderTarget(rtBlurA); renderer.render(quadScene, quadCam);
          blurMat.uniforms.tDiffuse.value = rtBlurA.texture;
          blurMat.uniforms.uDir.value.set(0, by * spread);
          renderer.setRenderTarget(rtBlurB); renderer.render(quadScene, quadCam);
        }
        // 4) final composite to screen
        quad.material = finalMat;
        finalMat.uniforms.tScene.value = rtScene.texture;
        finalMat.uniforms.tBloom.value = rtBlurB.texture;
        finalMat.uniforms.uTime.value = params.time;
        finalMat.uniforms.uSpeedBlur.value = params.speedBlur;
        finalMat.uniforms.uBoost.value = params.boost || 0;
        finalMat.uniforms.uSpeedLines.value = params.speedLines || 0;
        renderer.setRenderTarget(null);
        renderer.render(quadScene, quadCam);
      }
    };
    return api;
  };

  /* ====================================================================== */
  /*  GPU POINT PARTICLE POOL (spray / sparks)                              */
  /* ====================================================================== */
  MF.PointPool = function (scene, max, opts) {
    opts = opts || {};
    const pos = new Float32Array(max * 3), size = new Float32Array(max), alpha = new Float32Array(max);
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(pos, 3).setUsage(T.DynamicDrawUsage));
    geo.setAttribute('aSize', new T.BufferAttribute(size, 1).setUsage(T.DynamicDrawUsage));
    geo.setAttribute('aAlpha', new T.BufferAttribute(alpha, 1).setUsage(T.DynamicDrawUsage));
    geo.setDrawRange(0, 0);
    const mat = new T.ShaderMaterial({
      uniforms: { uScale: { value: 600 }, uColor: { value: new T.Color(opts.color || 0xffffff) }, uNear0: { value: 0.0 }, uNear1: { value: 0.02 } },
      transparent: true, depthWrite: false, depthTest: true,
      blending: opts.additive ? T.AdditiveBlending : T.NormalBlending,
      vertexShader: `
        attribute float aSize; attribute float aAlpha; varying float vA; uniform float uScale; uniform float uNear0, uNear1;
        void main(){
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = min(460.0, aSize * uScale / max(0.2, -mv.z));
          vA = aAlpha * smoothstep(uNear0, uNear1, -mv.z);
        }`,
      fragmentShader: `
        varying float vA; uniform vec3 uColor;
        void main(){
          vec2 c = gl_PointCoord - 0.5;
          float d = length(c) * 2.0;
          if (d > 1.0) discard;
          float a = pow(1.0 - d, ${opts.soft === false ? '0.9' : '1.7'});
          gl_FragColor = vec4(uColor, a * vA);
        }`
    });
    const points = new T.Points(geo, mat);
    points.frustumCulled = false; points.renderOrder = 5;
    scene.add(points);
    const P = {
      x: new Float32Array(max), y: new Float32Array(max), z: new Float32Array(max),
      vx: new Float32Array(max), vy: new Float32Array(max), vz: new Float32Array(max),
      life: new Float32Array(max), maxLife: new Float32Array(max),
      s0: new Float32Array(max), s1: new Float32Array(max), a0: new Float32Array(max),
      drag: new Float32Array(max), grav: new Float32Array(max), n: 0, max
    };
    P.spawn = function (x, y, z, vx, vy, vz, life, s0, s1, a0, drag, grav) {
      let i = P.n;
      if (i >= max) { // recycle random
        i = Math.floor(Math.random() * max);
      } else P.n++;
      P.x[i] = x; P.y[i] = y; P.z[i] = z; P.vx[i] = vx; P.vy[i] = vy; P.vz[i] = vz;
      P.life[i] = life; P.maxLife[i] = life; P.s0[i] = s0; P.s1[i] = s1; P.a0[i] = a0;
      P.drag[i] = drag === undefined ? 1.2 : drag; P.grav[i] = grav === undefined ? 2.2 : grav;
    };
    P.update = function (dt) {
      let w = 0;
      for (let i = 0; i < P.n; i++) {
        let l = P.life[i];
        if (l <= 0) continue;
        l -= dt;
        P.life[i] = l;
        if (l <= 0) continue;
        const dr = Math.exp(-P.drag[i] * dt);
        P.vx[i] *= dr; P.vz[i] *= dr; P.vy[i] = P.vy[i] * dr - P.grav[i] * dt;
        P.x[i] += P.vx[i] * dt; P.y[i] += P.vy[i] * dt; P.z[i] += P.vz[i] * dt;
        if (P.y[i] < 0.03) { P.y[i] = 0.03; P.vy[i] *= -0.15; }
        const t = 1 - l / P.maxLife[i];
        // write to render arrays (compacted)
        pos[w * 3] = P.x[i]; pos[w * 3 + 1] = P.y[i]; pos[w * 3 + 2] = P.z[i];
        size[w] = P.s0[i] + (P.s1[i] - P.s0[i]) * Math.pow(t, 0.65);
        alpha[w] = P.a0[i] * Math.min(1, t * 7) * (1 - t) * (1 - t * 0.35);
        // move data down when recycling skipped slots: we swap references by copying arrays is costly; instead keep indices stable:
        w++;
        if (w - 1 !== i) {
          P.x[w - 1] = P.x[i]; P.y[w - 1] = P.y[i]; P.z[w - 1] = P.z[i];
          P.vx[w - 1] = P.vx[i]; P.vy[w - 1] = P.vy[i]; P.vz[w - 1] = P.vz[i];
          P.life[w - 1] = P.life[i]; P.maxLife[w - 1] = P.maxLife[i];
          P.s0[w - 1] = P.s0[i]; P.s1[w - 1] = P.s1[i]; P.a0[w - 1] = P.a0[i];
          P.drag[w - 1] = P.drag[i]; P.grav[w - 1] = P.grav[i];
        }
      }
      P.n = w;
      geo.setDrawRange(0, w);
      geo.attributes.position.needsUpdate = true;
      geo.attributes.aSize.needsUpdate = true;
      geo.attributes.aAlpha.needsUpdate = true;
    };
    P.clear = function () { P.n = 0; geo.setDrawRange(0, 0); };
    P.points = points; P.mat = mat;
    return P;
  };

  /* ====================================================================== */
  /*  RAIN STREAK VOLUME                                                    */
  /* ====================================================================== */
  MF.Rain = function (scene, count) {
    const base = new Float32Array(count * 4 * 3);
    const corner = new Float32Array(count * 4 * 2);
    const seed = new Float32Array(count * 4);
    const idx = new Uint32Array(count * 6);
    for (let i = 0; i < count; i++) {
      const bx = Math.random(), by = Math.random(), bz = Math.random(), sd = Math.random();
      const cs = [[-1, 0], [1, 0], [1, 1], [-1, 1]];
      for (let k = 0; k < 4; k++) {
        const v = i * 4 + k;
        base[v * 3] = bx; base[v * 3 + 1] = by; base[v * 3 + 2] = bz;
        corner[v * 2] = cs[k][0]; corner[v * 2 + 1] = cs[k][1];
        seed[v] = sd;
      }
      const o = i * 6, b = i * 4;
      idx[o] = b; idx[o + 1] = b + 1; idx[o + 2] = b + 2; idx[o + 3] = b; idx[o + 4] = b + 2; idx[o + 5] = b + 3;
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(new Float32Array(count * 4 * 3), 3));
    geo.setAttribute('aBase', new T.BufferAttribute(base, 3));
    geo.setAttribute('aCorner', new T.BufferAttribute(corner, 2));
    geo.setAttribute('aSeed', new T.BufferAttribute(seed, 1));
    geo.setIndex(new T.BufferAttribute(idx, 1));
    const mat = new T.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: true, side: T.DoubleSide,
      blending: T.NormalBlending,
      uniforms: {
        uTime: { value: 0 }, uCam: { value: new T.Vector3() }, uWind: { value: new T.Vector2(0.24, 0.05) },
        uLen: { value: 1.1 }, uWid: { value: 0.0065 }, uOpacity: { value: 0.34 }, uColor: { value: new T.Color(0.60, 0.67, 0.84) }
      },
      vertexShader: `
        attribute vec3 aBase; attribute vec2 aCorner; attribute float aSeed;
        uniform float uTime, uLen, uWid; uniform vec3 uCam; uniform vec2 uWind;
        varying float vA; varying float vSide;
        void main(){
          vec3 box = vec3(44.0, 28.0, 44.0);
          float sp = 26.0 + aSeed * 14.0;
          vec3 local = aBase * box;
          local.y = mod(local.y - uTime * sp, box.y);
          local.x += uWind.x * (box.y - local.y) * 0.9;
          local.z += uWind.y * (box.y - local.y) * 0.9;
          vec3 world = uCam + local - vec3(box.x * 0.5, 10.0, box.z * 0.5);
          vec3 dir = normalize(vec3(uWind.x * 1.4, -1.0, uWind.y * 1.4));
          world -= dir * (aCorner.y - 0.5) * uLen * (0.65 + aSeed * 0.9);
          vec3 toCam = normalize(uCam - world);
          vec3 side = normalize(cross(dir, toCam));
          world += side * aCorner.x * uWid * (0.7 + aSeed);
          vec4 mv = viewMatrix * vec4(world, 1.0);
          gl_Position = projectionMatrix * mv;
          float dist = -mv.z;
          vA = smoothstep(0.6, 2.6, dist) * (1.0 - smoothstep(18.0, 32.0, dist)) * (0.3 + aSeed * 0.7);
          vSide = aCorner.x;
        }`,
      fragmentShader: `
        varying float vA; varying float vSide; uniform vec3 uColor; uniform float uOpacity;
        void main(){ float e = smoothstep(1.0, 0.15, abs(vSide)); gl_FragColor = vec4(uColor, vA * uOpacity * e); }`
    });
    const mesh = new T.Mesh(geo, mat);
    mesh.frustumCulled = false; mesh.renderOrder = 6;
    scene.add(mesh);
    return {
      mesh, mat,
      update(time, camPos) { mat.uniforms.uTime.value = time; mat.uniforms.uCam.value.copy(camPos); }
    };
  };
})();
