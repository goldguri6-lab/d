/* =========================================================================
   MONACO F1 — atmospheric scattering sky, wet road reflection shader,
              Mediterranean water shader, environment map
   ========================================================================= */
(function () {
  const T = THREE;
  const MF = (window.MF = window.MF || {});

  const SUN_DIR = new T.Vector3(-0.46, 0.145, 0.875).normalize();
  const U = MF.U = {
    uTime: { value: 0 },
    uSunDir: { value: SUN_DIR },
    uSunColor: { value: new T.Color(1.9, 0.92, 0.48) },
    uFogColor: { value: new T.Color(0.62, 0.36, 0.30) },
    uFogDensity: { value: 0.00175 },
    uAmbient: { value: new T.Color(0.30, 0.27, 0.34) },
    uTunnel: { value: 0 }
  };
  MF.SUN_DIR = SUN_DIR;
  MF.FOG_BASE = new T.Color(0.62, 0.36, 0.30);
  MF.FOG_TUNNEL = new T.Color(0.42, 0.22, 0.10);

  const GLSL_COMMON = `
    uniform float uTime;
    uniform vec3 uSunDir;
    float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
    float vnoise(vec2 p){
      vec2 i = floor(p), f = fract(p);
      f = f*f*(3.0-2.0*f);
      return mix(mix(hash12(i), hash12(i+vec2(1.0,0.0)), f.x), mix(hash12(i+vec2(0.0,1.0)), hash12(i+vec2(1.0,1.0)), f.x), f.y);
    }
    float fbm5(vec2 p){
      float a = 0.5, s = 0.0;
      for (int i = 0; i < 5; i++){ s += a*vnoise(p); p = p*2.03 + vec2(17.3, 9.1); a *= 0.5; }
      return s;
    }
    float fbm3(vec2 p){
      float a = 0.5, s = 0.0;
      for (int i = 0; i < 3; i++){ s += a*vnoise(p); p = p*2.07 + vec2(4.3, 1.7); a *= 0.5; }
      return s;
    }
    vec3 skyBase(vec3 d){
      float h = max(d.y, 0.0);
      float sunAmt = max(dot(d, uSunDir), 0.0);
      vec3 zenith  = vec3(0.030, 0.060, 0.195);
      vec3 mid     = vec3(0.170, 0.150, 0.360);
      vec3 horizon = vec3(0.80, 0.33, 0.14);
      vec3 rose    = vec3(0.800, 0.235, 0.200);
      vec3 col = mix(horizon, mid, smoothstep(0.0, 0.17, h));
      col = mix(col, zenith, smoothstep(0.07, 0.62, h));
      float az = max(dot(normalize(d.xz + 1e-5), normalize(uSunDir.xz + 1e-5)), 0.0);
      col += rose * pow(az, 2.4) * exp(-h*8.0) * 0.45;
      // Mie forward scattering halo around the low sun
      col += vec3(1.55, 0.66, 0.27) * pow(sunAmt, 6.0) * 0.30;
      col += vec3(2.20, 1.28, 0.68) * pow(sunAmt, 46.0) * 0.42;
      // HDR sun disc (bloom fuel)
      col += vec3(11.0, 6.4, 3.0) * smoothstep(0.99945, 0.99980, sunAmt);
      if (d.y < 0.0) col = mix(col, vec3(0.26, 0.17, 0.17), smoothstep(0.0, -0.10, d.y));
      return col;
    }
    vec3 skyClouds(vec3 d, vec3 col, float cheap){
      float h = d.y;
      if (h > 0.004) {
        vec2 uv = d.xz / (h + 0.15) * 1.10;
        uv += vec2(uTime*0.0032, uTime*0.0011);
        float n = cheap > 0.5 ? fbm3(uv*1.25) : fbm5(uv*1.25);
        float n2 = cheap > 0.5 ? vnoise(uv*3.3 + 11.0) : fbm3(uv*2.9 + 11.0);
        float dens = smoothstep(0.46, 0.80, n*0.78 + n2*0.28);
        float fade = smoothstep(0.004, 0.085, h) * (1.0 - smoothstep(0.55, 0.95, h)*0.55);
        float sunAmt = max(dot(d, uSunDir), 0.0);
        vec3 cDark = vec3(0.145, 0.105, 0.20);
        vec3 cLit  = vec3(1.50, 0.62, 0.32);
        vec3 cEdge = vec3(2.30, 1.42, 0.80);
        float under = smoothstep(0.34, 0.92, n2*0.55 + n*0.25 + sunAmt*0.55);
        vec3 cc = mix(cDark, cLit, under);
        cc += cEdge * pow(sunAmt, 9.0) * 0.55;
        cc = mix(cc, vec3(0.58, 0.33, 0.45), smoothstep(0.12, 0.60, h)*0.55);
        col = mix(col, cc, dens * fade * 0.88);
      }
      return col;
    }
    vec3 skyRadiance(vec3 d){ return skyClouds(d, skyBase(d), 0.0); }
    vec3 skyRadianceCheap(vec3 d){ return skyClouds(d, skyBase(d), 1.0); }
  `;

  /* ------------------------------------------------------------------ */
  function makeSkyMat() {
    return new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, fog: false,
      uniforms: {
        uTime: U.uTime, uSunDir: U.uSunDir
      },
      vertexShader: `
        varying vec3 vDir;
        void main(){
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: GLSL_COMMON + `
        varying vec3 vDir;
        void main(){
          vec3 d = normalize(vDir);
          vec3 col = skyRadiance(d);
          gl_FragColor = vec4(col, 1.0);
        }`
    });
  }

  MF.createSky = function (scene) {
    const mat = makeSkyMat();
    const mesh = new T.Mesh(new T.SphereGeometry(1800, 40, 24), mat);
    mesh.frustumCulled = false; mesh.renderOrder = -10; mesh.layers.enable(1);
    scene.add(mesh);
    return { mesh, mat };
  };

  MF.createEnvironment = function (renderer) {
    const pmrem = new T.PMREMGenerator(renderer);
    const envScene = new T.Scene();
    const mat = makeSkyMat();
    const sky = new T.Mesh(new T.SphereGeometry(60, 32, 20), mat);
    envScene.add(sky);
    // dark wet ground hemisphere so car undersides get a sensible dark reflection
    const gmat = new T.MeshBasicMaterial({ color: 0x0d1014, side: T.DoubleSide });
    const ground = new T.Mesh(new T.CircleGeometry(45, 24), gmat); ground.rotation.x = -Math.PI / 2; ground.position.y = -1.0;
    envScene.add(ground);
    const rt = pmrem.fromScene(envScene, 0.035, 0.1, 200);
    pmrem.dispose();
    return rt.texture;
  };

  /* ------------------------------------------------------------------ */
  /*  WET ROAD SHADER (planar reflection + Fresnel + puddles)           */
  /* ------------------------------------------------------------------ */
  MF.createRoadMaterials = function (TK, roadGeo) {
    const TEX = MF.TEX;
    const wet = new T.ShaderMaterial({
      uniforms: {
        tRefl: { value: null },
        tAsphalt: { value: TEX.asphalt },
        uReflMatrix: { value: new T.Matrix4() },
        uTime: U.uTime, uSunDir: U.uSunDir, uSunColor: U.uSunColor,
        uFogColor: U.uFogColor, uFogDensity: U.uFogDensity,
        uAmbient: U.uAmbient, uTunnel: U.uTunnel,
        uReflStrength: { value: 1.0 }
      },
      vertexShader: `
        uniform mat4 uReflMatrix;
        varying vec2 vUv; varying vec3 vWorld; varying vec4 vRefl;
        void main(){
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorld = wp.xyz;
          vRefl = uReflMatrix * wp;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }`,
      fragmentShader: GLSL_COMMON + `
        uniform sampler2D tRefl;
        uniform sampler2D tAsphalt;
        uniform vec3 uSunColor, uFogColor, uAmbient;
        uniform float uFogDensity, uReflStrength, uTunnel;
        varying vec2 vUv; varying vec3 vWorld; varying vec4 vRefl;
        void main(){
          vec2 wp = vWorld.xz;
          vec2 auv = vUv * vec2(4.0, 1.0);
          vec3 alb = texture2D(tAsphalt, auv).rgb;
          vec3 albBig = texture2D(tAsphalt, auv*0.21 + 0.37).rgb;
          alb = alb * mix(0.75, 1.25, albBig.g);

          // large scale puddle map in world space
          float q = fbm3(wp*0.085 + vec2(3.7, 1.9));
          float q2 = fbm3(wp*0.33 + 7.3);
          float ruts = smoothstep(0.16, 0.02, abs(abs(vUv.x-0.5)-0.165)); // tire-line ruts (wetter channels)
          float center = smoothstep(0.30, 0.0, abs(vUv.x - 0.5));        // drier crown
          float puddle = smoothstep(0.47, 0.64, q*0.72 + q2*0.26 + ruts*0.10 - center*0.035);
          // rubbered-in racing line darkening
          float skid = smoothstep(0.20, 0.02, abs(abs(vUv.x-0.5)-0.17)) * smoothstep(0.30, 0.75, fbm3(vec2(vUv.y*0.55, vUv.x*7.0) + 4.1));
          vec3 base = alb * mix(1.0, 0.52, skid);
          base *= mix(0.62, 0.24, puddle);   // wet asphalt is much darker & richer

          // micro ripples (rain drops) + grain normals
          vec2 ruv = wp*1.35;
          float rip  = vnoise(ruv*1.7 + vec2(uTime*1.6, uTime*0.7)) - 0.5;
          float rip2 = vnoise(ruv*4.1 - vec2(uTime*0.9, uTime*1.3)) - 0.5;
          float rainRing = 0.0;
          vec2 cell = floor(wp*1.6);
          float ph = hash12(cell);
          float tt = fract(uTime*2.1 + ph);
          vec2 cp = fract(wp*1.6) - 0.5;
          rainRing = smoothstep(0.022, 0.0, abs(length(cp) - tt*0.16)) * (1.0 - tt) * (1.0 - tt) * step(0.86, ph);
          vec3 N = normalize(vec3((rip*0.07 + rip2*0.05)*(0.35 + puddle*1.8), 1.0, (rip2*0.07 - rip*0.05)*(0.35 + puddle*1.8)));
          vec3 V = normalize(cameraPosition - vWorld);
          float ndv = max(dot(N, V), 0.0);
          float fres = pow(1.0 - ndv, 5.0);
          float F = mix(0.035, 1.0, fres);

          // planar reflection lookup (mirrored camera), rippled & vertically smeared like wet tarmac
          vec2 ruv2 = vRefl.xy / max(vRefl.w, 1e-4);
          ruv2 += N.xz * vec2(0.045, 0.11) * (0.35 + puddle*1.25);
          ruv2.y += (rip2*0.006) + rainRing*0.002;
          vec3 refl = texture2D(tRefl, clamp(ruv2, 0.002, 0.998)).rgb * 0.44;
          refl += texture2D(tRefl, clamp(ruv2 + vec2(0.0, 0.0045), 0.002, 0.998)).rgb * 0.22;
          refl += texture2D(tRefl, clamp(ruv2 + vec2(0.0, 0.011), 0.002, 0.998)).rgb * 0.18;
          refl += texture2D(tRefl, clamp(ruv2 - vec2(0.0, 0.007), 0.002, 0.998)).rgb * 0.16;

          float wetAmt = mix(0.34, 1.0, puddle);
          float reflAmt = clamp(F * wetAmt * 1.35 + puddle * 0.13 + 0.045, 0.0, 1.0);
          // sun specular sparkle
          vec3 H = normalize(V + uSunDir);
          float ndh = max(dot(N, H), 0.0);
          float spec = pow(ndh, mix(260.0, 950.0, puddle)) * (0.55 + puddle*2.2);
          float specWide = pow(ndh, 26.0) * 0.085;
          vec3 col = base * uAmbient * mix(0.9, 1.15, puddle)
                   + refl * reflAmt * uReflStrength
                   + uSunColor * (spec + specWide);
          // warm tunnel sodium tint
          col += vec3(0.085, 0.048, 0.016) * uTunnel * (0.35 + 0.65*puddle);
          // rain ripple sparkle (faint)
          col += vec3(0.30, 0.28, 0.26) * rainRing * 0.16 * (0.3 + puddle);

          float dist = length(cameraPosition - vWorld);
          float fogF = 1.0 - exp(-dist * dist * uFogDensity * uFogDensity);
          col = mix(col, uFogColor, clamp(fogF, 0.0, 1.0));
          gl_FragColor = vec4(col, 1.0);
        }`
    });
    const raw = new T.MeshLambertMaterial({ color: 0x5b6068, map: null });
    raw.map = null;
    return { wet, raw };
  };

  /* ------------------------------------------------------------------ */
  /*  MEDITERRANEAN WATER SHADER                                        */
  /* ------------------------------------------------------------------ */
  MF.createWaterMaterials = function () {
    const wet = new T.ShaderMaterial({
      uniforms: {
        uTime: U.uTime, uSunDir: U.uSunDir, uFogColor: U.uFogColor, uFogDensity: U.uFogDensity
      },
      vertexShader: `
        varying vec3 vWorld;
        void main(){
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorld = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }`,
      fragmentShader: GLSL_COMMON + `
        uniform vec3 uFogColor; uniform float uFogDensity;
        varying vec3 vWorld;
        void main(){
          vec2 p = vWorld.xz;
          float dist = length(cameraPosition - vWorld);
          float att = exp(-dist * 0.0032);
          vec2 g = vec2(0.0);
          g += vec2(0.82, 0.57)  * 0.130 * cos(dot(p, vec2(0.82, 0.57))  * 0.075 + uTime * 0.75);
          g += vec2(-0.52, 0.85) * 0.105 * cos(dot(p, vec2(-0.52, 0.85)) * 0.125 + uTime * 1.05);
          g += vec2(0.30,-0.95)  * 0.140 * cos(dot(p, vec2(0.30,-0.95))  * 0.23  + uTime * 1.55);
          g += vec2(0.95, 0.30)  * 0.165 * cos(dot(p, vec2(0.95, 0.30))  * 0.45  + uTime * 2.25);
          g += vec2(-0.70,-0.70) * 0.180 * cos(dot(p, vec2(-0.70,-0.70)) * 0.81  + uTime * 2.95);
          g += vec2(0.20, 0.98)  * 0.190 * cos(dot(p, vec2(0.20, 0.98))  * 1.45  + uTime * 3.6);
          float e = 0.30;
          vec2 q = p * 1.7 + vec2(uTime*0.55, uTime*0.22);
          float n0 = vnoise(q), nx = vnoise(q + vec2(e, 0.0)), nz = vnoise(q + vec2(0.0, e));
          g += vec2(nx - n0, nz - n0) / e * 0.14 * att;
          g += vec2(vnoise(q*2.7+3.1) - n0, vnoise(q*2.7+8.7) - n0) * 0.12 * att;
          g *= mix(0.16, 1.0, att);
          vec3 N = normalize(vec3(-g.x, 1.0, -g.y));
          vec3 V = normalize(cameraPosition - vWorld);
          float ndv = max(dot(N, V), 0.0);
          float fres = 0.02 + 0.80 * pow(1.0 - ndv, 5.0);
          vec3 R = reflect(-V, N);
          R.y = abs(R.y) + 0.012; R = normalize(R);
          vec3 refl = skyRadianceCheap(R) * 0.86;
          vec3 deep = vec3(0.006, 0.032, 0.060);
          vec3 teal = vec3(0.012, 0.070, 0.095);
          vec3 col = mix(deep, teal, clamp(0.30 + g.x*1.5 + g.y*1.2, 0.0, 1.0));
          col = mix(col, refl, clamp(fres, 0.0, 0.86));
          // golden sun path glitter
          float s = max(dot(R, uSunDir), 0.0);
          float glit = pow(s, 1200.0) * 30.0 + pow(s, 420.0) * 6.0 + pow(s, 150.0) * 2.2 + pow(s, 26.0) * 0.14;
          col += vec3(2.0, 1.0, 0.46) * glit;
          float ff = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
          col = mix(col, uFogColor, clamp(ff, 0.0, 1.0));
          gl_FragColor = vec4(col, 1.0);
        }`
    });
    const raw = new T.MeshLambertMaterial({ color: 0x2a5d7a });
    return { wet, raw };
  };
})();
