// Plants near the camera, made by code: grass, flowers, ferns, reeds, dry shrubs. What grows where follows the land (W.masks), all of it sways in the
// wind. Also the small things in the air of each region: snow, sand, leaves, insects. They are particles of combat.js and move with the wind.
(function () {
  'use strict';
  // Two layers of squares that travel with the camera: small plants near by, and bushes and young firs much further out. n squares each way, cell metres
  const LEVEL = { high: [{ n: 144, cell: 1.4 }, { n: 128, cell: 8 }], medium: [{ n: 112, cell: 1.6 }, { n: 104, cell: 8.5 }], low: [{ n: 52, cell: 2.3 }, { n: 60, cell: 10 }], potato: [] };
  let st = null; const m = { temp: 0, moist: 0, forest: 0, pad: 0 }, bu = { own: 0, paved: 0 }, g = { h: 0, nx: 0, ny: 1, nz: 0, water: false }, rnd = (a, b) => a + Math.random() * (b - a);
  // One plant = three crossed cards. Which plant it is and its shape are drawn by the shader from its number
  function cards() {
    const P = [], T = [], I = []; for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI, c = Math.cos(a) * 0.5, s = Math.sin(a) * 0.5, o = P.length / 3; P.push(-c, 0, -s, c, 0, s, c, 1, s, -c, 1, -s); T.push(0, 0, 1, 0, 1, 1, 0, 1); I.push(o, o + 1, o + 2, o, o + 2, o + 3); }
    const q = new THREE.InstancedBufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((v, i) => i % 3 === 1 ? 1 : 0), 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); q.setIndex(I); return q;
  }
  const uWind = { value: new THREE.Vector3(1, 0, 1) };
  function material(uReach) {
    return FS.sky.patchLit(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), {
      key: 'flora', uniforms: { uWind, uReach },
      vertexPars: '\nattribute vec4 aP;\nattribute vec4 aK;\nuniform vec3 uWind;\nuniform float uReach, uTime;\nvarying vec2 vUvF;\nvarying vec4 vK;\n',
      vertexMain: `
  {
    float grow = 1.0 - smoothstep(uReach * 0.72, uReach, distance((modelMatrix * vec4(aP.xyz, 1.0)).xz, cameraPosition.xz));
    float turn = aK.z * 6.283, c = cos(turn), s = sin(turn), wide = aK.x > 5.5 ? 1.35 : aK.x > 4.5 ? 0.62 : aK.x > 3.5 ? 1.5 : aK.x > 2.5 ? 0.9 : 1.25;
    vec3 b = vec3(c * transformed.x + s * transformed.z, transformed.y, c * transformed.z - s * transformed.x) * vec3(wide, 1.0, wide) * aP.w * grow;
    // gusts run over the land with the wind; the tips bend, the feet stay
    float gust = sin(dot(aP.xz + uOrigin, uWind.xz) * 0.055 - uTime * 2.1) * 0.5 + 0.5, flutter = sin(uTime * (4.0 + 3.0 * aK.z) + aK.z * 40.0);
    b.xz += uWind.xz * transformed.y * transformed.y * aP.w * (0.012 + 0.03 * gust + 0.008 * flutter) * (aK.x > 4.5 ? 0.05 : aK.x > 3.5 ? 0.35 : 1.0);
    transformed = aP.xyz + b; vUvF = uv; vK = aK;
  }
`,
      fragPars: `
varying vec2 vUvF;
varying vec4 vK;
float fH(float n) { return fract(sin(n * 127.1) * 43758.5453); }
// one blade: foot at x0, tip leaning to x1, as high as h
float blade(vec2 p, float x0, float x1, float h, float w) { float t = p.y / h; if (t > 1.0) return 0.0; float x = mix(x0, x1, t * t); return step(abs(p.x - x), w * (1.0 - t * t * 0.9)); }
`,
      fragColor: `
  {
    vec2 p = vUvF; float s = vK.y * 91.7, on = 0.0; vec3 col = vec3(0.0), base = vec3(0.10, 0.17, 0.045);
    if (vK.x < 1.5) {                              // grass, and grass with flowers
      base = mix(vec3(0.24, 0.21, 0.09), vec3(0.075, 0.16, 0.035), vK.w); for (int i = 0; i < 7; i++) { float f = float(i), h = 0.45 + 0.55 * fH(s + f); on = max(on, blade(p, 0.12 + 0.76 * fH(s + f * 3.1), 0.05 + 0.9 * fH(s + f * 5.7), h * (vK.x > 0.5 ? 0.7 : 1.0), 0.028)); }
      col = base * (0.45 + 0.85 * p.y);
      if (vK.x > 0.5) for (int i = 0; i < 4; i++) { float f = float(i); vec2 q = vec2(0.18 + 0.64 * fH(s + f * 7.3), 0.62 + 0.3 * fH(s + f * 2.9)); if (blade(p, q.x, q.x, q.y, 0.012) > 0.0) { on = 1.0; col = base * 0.9; }
        vec2 d = p - q; float a = atan(d.y, d.x), r = length(d) * (1.0 + 0.35 * cos(a * 5.0)); if (r < 0.075) { on = 1.0; float hue = fH(s * 1.7); col = r < 0.026 ? vec3(0.75, 0.5, 0.05) : hue < 0.3 ? vec3(0.75, 0.73, 0.68) : hue < 0.55 ? vec3(0.62, 0.04, 0.03) : hue < 0.8 ? vec3(0.22, 0.13, 0.6) : vec3(0.72, 0.5, 0.04); } }
    } else if (vK.x < 2.5) {                       // fern: long bent leaves with teeth
      for (int i = 0; i < 6; i++) { float f = float(i), t = p.y / (0.5 + 0.45 * fH(s + f)), x = mix(0.5, 0.02 + 0.96 * (f + 0.5) / 6.0, sqrt(max(t, 0.0))); if (t < 1.0 && abs(p.x - x) < 0.075 * (1.0 - t) * (0.45 + 0.55 * step(0.4, fract(t * 11.0))) + 0.008) on = 1.0; } col = vec3(0.045, 0.13, 0.03) * (0.5 + 0.9 * p.y);
    } else if (vK.x < 3.5) {                       // reeds with brown heads
      for (int i = 0; i < 6; i++) { float f = float(i), h = 0.6 + 0.4 * fH(s + f), x0 = 0.12 + 0.76 * fH(s + f * 3.3), x1 = x0 + 0.16 * (fH(s + f * 9.1) - 0.5); if (blade(p, x0, x1, h, 0.02) > 0.0) { on = 1.0; col = vec3(0.14, 0.17, 0.06) * (0.5 + 0.7 * p.y); } if (i < 3 && abs(p.y - h * 0.88) < 0.075 && abs(p.x - mix(x0, x1, 0.8)) < 0.034) { on = 1.0; col = vec3(0.11, 0.05, 0.02); } }
    } else if (vK.x > 5.5) {                       // bush: balls of leaves
      col = mix(vec3(0.055, 0.12, 0.03), vec3(0.13, 0.17, 0.045), vK.y); float lit = 0.0;
      for (int i = 0; i < 7; i++) { float f = float(i); vec2 q = vec2(0.2 + 0.6 * fH(s + f), 0.2 + 0.52 * fH(s + f * 2.7)), d = p - q; float r = 0.15 + 0.09 * fH(s + f * 5.1), a = atan(d.y, d.x), l = length(d) * (1.0 + 0.12 * sin(a * 9.0 + f) + 0.09 * sin(a * 23.0)); if (l < r) { on = 1.0; lit = max(lit, 0.55 + 0.45 * d.y / r); } }
      if (abs(p.x - 0.5) < 0.02 && p.y < 0.25) on = 1.0; col *= 0.35 + 0.95 * lit * (0.55 + 0.6 * p.y) + 0.22 * step(0.55, fH(floor(p.x * 34.0) + floor(p.y * 30.0) * 57.0 + s));
    } else if (vK.x > 4.5) {                       // young fir: tiers of hanging twigs, white on top in the snow
      float t = fract(-p.y * 8.0 + s), w = (1.0 - p.y) * (0.3 + 0.2 * t) + 0.012, x = abs(p.x - 0.5), teeth = 0.8 + 0.2 * step(0.45, fract(x * 26.0 + floor(p.y * 8.0) * 0.37)); if (p.y > 0.07 && x < w * teeth) on = 1.0;
      col = vec3(0.03, 0.075, 0.035) * (0.55 + 0.75 * (1.0 - t)) * (0.7 + 0.6 * x / max(w, 0.01)); if (vK.w > 0.5) col = mix(col, vec3(0.75, 0.8, 0.86), smoothstep(0.45, 0.2, t) * 0.8); if (x < 0.022 && p.y < 0.12) { on = 1.0; col = vec3(0.08, 0.055, 0.035); }
    } else {                                       // dry shrub: a tangle of twigs
      for (int i = 0; i < 11; i++) { float f = float(i), h = 0.35 + 0.6 * fH(s + f); if (blade(p, 0.5 + 0.12 * (fH(s + f * 2.0) - 0.5), fH(s + f * 4.4), h, 0.016) > 0.0) on = 1.0; if (length(p - vec2(mix(0.5, fH(s + f * 4.4), 0.85), h * 0.9)) < 0.05) { on = 1.0; col = vec3(0.17, 0.19, 0.08); } } col = max(col, vec3(0.2, 0.14, 0.07) * (0.5 + 0.6 * p.y));
    }
    if (on < 0.5) discard; diffuseColor.rgb = col * (0.8 + 0.4 * vK.y);
  }
`,
      fragNormal: '\n  normal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);\n' });
  }
  function plant(L, i, j, k) {                               // the plant of square i, j into place k
    const W = st.world, c = L.cell, h = FS.C.hash2f, big = L.big, x = (i + h(i, j, 11 + big * 40)) * c, z = (j + h(i, j, 12 + big * 40)) * c, A = L.p.array, K = L.k.array, o = k * 4; A[o + 3] = 0; L.i[k] = i; L.j[k] = j;
    const r = h(i, j, 13 + big * 40), tone = h(i, j, 14 + big * 40); if (big && r > 0.62) return;                       // cheap to find out first
    W.ground(x, z, g); if (g.water || g.ny < 0.62 || W.padW(x, z) > 0.02) return; const slope = Math.hypot(g.nx, g.nz) / g.ny; W.masks(x, z, g.h, slope, m); if (!big && m.temp < 0.14) return; W.built(x, z, bu); if (bu.own > 0.25) return;
    let kind = -1, size = 0.5, wet = Math.max(0, Math.min(1, (m.moist - 0.15) * 1.7)); const dry = m.temp > 0.85 && m.moist < 0.2;
    if (big) {
      const alp = Math.min(1, Math.max(0, (g.h - 180) / 300)), clump = h(i >> 3, j >> 3, 56), cold = m.temp < 0.13;
      if (dry) { if (r < 0.1) { kind = 4; size = 1.2 + 1.6 * tone; } }
      else if (g.h > 1.5 && m.grow > 0.07 && r < 0.1 + 0.34 * m.forest + 0.26 * alp + (clump > 0.6 ? 0.2 : 0)) { const fir = cold || alp > 0.25 && tone < 0.35 + 0.65 * alp; kind = fir ? 5 : 6; size = fir ? (2 + 5 * h(i, j, 57)) * (m.grow < 0.25 ? 0.6 : 1) : 1 + 1.9 * h(i, j, 57); wet = cold ? 1 : 0; }
    }
    else if (dry) { if (r < 0.05) { kind = 4; size = 0.5 + 0.7 * tone; } else if (r < 0.12) { kind = 0; size = 0.3 + 0.2 * tone; } }
    else if (g.h < 4.5 && g.h > 0.1) { if (r < 0.6) { kind = 3; size = 1.1 + 0.8 * tone; } }
    else if (m.forest > 0.35) { if (r < 0.62) { kind = r < 0.34 ? 2 : 0; size = 0.45 + 0.5 * tone; } }
    else if (slope > 0.75) { if (r < 0.3) { kind = 0; size = 0.3 + 0.25 * tone; } }
    else if (r < 0.28 + 0.7 * Math.min(1, m.moist * 1.6)) { const patch = h(i >> 4, j >> 4, 15); kind = patch > 0.62 && r < 0.36 ? 1 : 0; size = (0.32 + 0.4 * tone) * (0.7 + 0.6 * h(i >> 3, j >> 3, 16)); }
    if (kind < 0 || W.blocked(x, z)) return;
    A[o] = x - st.ox; A[o + 1] = g.h - (big ? 0.12 + 0.3 * slope : 0.03 + 0.1 * slope); A[o + 2] = z - st.oz; A[o + 3] = size; K[o] = kind; K[o + 1] = tone; K[o + 2] = h(i, j, 17); K[o + 3] = wet;
  }
  function walk(L, cam, until) {                             // squares that came into reach get their plants, as many as the time allows
    const N = L.n, c = L.cell, i0 = Math.floor(cam.x / c) - (N >> 1), j0 = Math.floor(cam.z / c) - (N >> 1); let done = 0;
    if (L.i0 === i0 && L.j0 === j0 && L.full) return;
    if (L.i0 !== i0 || L.j0 !== j0) { L.i0 = i0; L.j0 = j0; L.seen = 0; L.full = false; }
    while (L.seen < L.all) {
      const s = L.at; L.at = (s + 1) % L.all; L.seen++; const a = s % N, b = (s - a) / N, i = i0 + ((a - i0) % N + N) % N, j = j0 + ((b - j0) % N + N) % N;
      if (L.i[s] !== i || L.j[s] !== j) { plant(L, i, j, s); if ((++done & 31) === 0 && performance.now() > until) break; }
    }
    if (L.seen >= L.all) L.full = true; if (done) L.p.needsUpdate = L.k.needsUpdate = true;
  }
  FS.flora = {
    create(scene, world) {
      const q = FS.block ? LEVEL.potato : LEVEL[FS.quality] || LEVEL.medium; st = { world, layers: [], air: 0, ox: 0, oz: 0 };
      q.forEach(({ n: N, cell }, big) => {
        const n = N * N, geo = cards(), at = (name, s) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * s), s).setUsage(THREE.DynamicDrawUsage); geo.setAttribute(name, a); return a; }, L = { n: N, cell, big, all: n, at: 0, seen: 0, i0: NaN, j0: NaN, full: false };
        L.p = at('aP', 4); L.k = at('aK', 4); L.i = new Int32Array(n).fill(1 << 30); L.j = new Int32Array(n); geo.instanceCount = n;
        L.mesh = new THREE.Mesh(geo, material({ value: N * cell / 2 - cell * 2 })); L.mesh.frustumCulled = false; L.mesh.receiveShadow = true; L.mesh.visible = false; scene.add(L.mesh); st.layers.push(L);
      });
    },
    update(cam, S, dt) {
      if (!st) return; const w = S && S.wind || { x: 3, z: 1 }, wl = Math.hypot(w.x, w.z) || 1, k = Math.max(3, wl) / wl; uWind.value.set(w.x * k, 0, w.z * k); FS.wind = uWind.value;
      st.world.ground(cam.x, cam.z, g); const agl = cam.y - g.h; if (dt > 0) this.weather(cam, S, dt, agl);
      if (st.ox !== FS.origin.x || st.oz !== FS.origin.z) { st.ox = FS.origin.x; st.oz = FS.origin.z; for (const L of st.layers) { L.i.fill(1 << 30); L.p.array.fill(0); L.p.needsUpdate = true; L.i0 = NaN; } }
      const fast = S && S.v ? Math.hypot(S.v.x, S.v.z) : 0, slow = dt > 0 ? 1.6 : 12;                          // milliseconds a frame
      for (const L of st.layers) { const on = L.big ? agl < 420 : agl < 90 && fast < 150; L.mesh.visible = on; if (on) walk(L, cam, performance.now() + slow); }       // grass is a blur at that speed
    },
    // What floats in the air around you: snowflakes, blowing sand, falling leaves, insects over meadows
    weather(cam, S, dt, agl) {
      const F = FS.combat, few = FS.block || FS.quality === 'potato' ? 0.25 : FS.quality === 'low' ? 0.5 : 1; if (!F || !F.puff || agl > 700) return; if ((st.look = (st.look || 0) - dt) <= 0) { st.look = 0.5; st.world.masks(cam.x, cam.z, Math.max(0, cam.y - agl), 0.05, m); st.temp = m.temp; st.moist = m.moist; st.forest = m.forest; }
      const vx = S.v ? S.v.x : 0, vy = S.v ? S.v.y : 0, vz = S.v ? S.v.z : 0, W = uWind.value, some = r => { const k = r * dt * few; return Math.floor(k) + (Math.random() < k % 1 ? 1 : 0); }, near = (r, up) => [cam.x + vx * 0.7 + rnd(-r, r), cam.y + vy * 0.7 + rnd(-r * 0.5, up), cam.z + vz * 0.7 + rnd(-r, r)];
      if (st.temp < 0.13) for (let i = some(260); i > 0; i--) { const [x, y, z] = near(38, 26); F.puff(x, y, z, W.x + rnd(-1, 1), rnd(-2.2, -1), W.z + rnd(-1, 1), rnd(2.5, 5), rnd(0.05, 0.12), 0, 0.98, 0.99, 1, 0.95, 1); }
      else if (st.temp > 0.85 && st.moist < 0.2) { if (agl < 260) for (let i = some(24); i > 0; i--) { const [x, , z] = near(110, 0); st.world.ground(x, z, g); F.puff(x, g.h + rnd(0.3, 3), z, W.x * 2.4, rnd(0.2, 1), W.z * 2.4, rnd(2.5, 5), rnd(1.5, 4), 11, 0.72, 0.55, 0.34, 0.13, 1); } }
      else if (agl < 120) {
        if (st.forest > 0.25) for (let i = some(40); i > 0; i--) { const [x, y, z] = near(40, 14), q = Math.random(); F.puff(x, y, z, W.x, rnd(-1.4, -0.5), W.z, rnd(3, 6), rnd(0.1, 0.2), 0, 0.32 + 0.4 * q, 0.36 - 0.1 * q, 0.07, 0.95, 2); }
        else if (st.moist > 0.35 && agl < 25) for (let i = some(12); i > 0; i--) { const [x, y, z] = near(16, 3); F.puff(x, y, z, rnd(-1, 1), rnd(-0.4, 0.6), rnd(-1, 1), rnd(1.5, 3), 0.05, 0, 0.12, 0.11, 0.08, 0.9, 2); }
      }
    },
  };
})();
