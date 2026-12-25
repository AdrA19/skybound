// A nuclear bomb (B61, set to about ten kilotons): white flash, fireball, a pressure front that runs out at the speed of sound and takes
// everything with it, a cloud that climbs for a minute, and land that stays burnt until the next flight. combat.js drops it, ground.js breaks what stands
(function () {
  'use strict';
  const V3 = THREE.Vector3, N = 210, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), rnd = (a, b) => a + Math.random() * (b - a), TAU = Math.PI * 2;
  const KILL = 1000, HURT = 2700, FLAT = 950, WIDE = 1700;                      // metres: plane destroyed / shaken; all gone / some gone
  const front = t => 345 * t + 190 * (1 - Math.exp(-3 * t));                     // how far the pressure front has come
  let st = null;
  const mt = new THREE.Matrix4(), q0 = new THREE.Quaternion(), va = new V3(), vb = new V3(), col = new THREE.Color(), gnd = { h: 0, nx: 0, ny: 1, nz: 0, water: false };

  function material() {
    return FS.sky.patchLit(new THREE.MeshLambertMaterial({}), { key: 'nuke', vertexPars: '\nattribute vec2 iHot;\nvarying vec2 vHot;\nvarying vec3 vOb;\n', vertexMain: '\n  vHot = iHot; vOb = position * 2.1 + instanceMatrix[3].xyz * 0.0013;\n',
      fragPars: '\nvarying vec2 vHot;\nvarying vec3 vOb;\nfloat nkH(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }\nfloat nkN(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(nkH(i), nkH(i + vec3(1, 0, 0)), f.x), mix(nkH(i + vec3(0, 1, 0)), nkH(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(nkH(i + vec3(0, 0, 1)), nkH(i + vec3(1, 0, 1)), f.x), mix(nkH(i + vec3(0, 1, 1)), nkH(i + vec3(1, 1, 1)), f.x), f.y), f.z); }\n',
      fragColor: '\n  if (nkH(vec3(gl_FragCoord.xy, 1.0)) > vHot.y) discard;\n  float nk = 0.6 * nkN(vOb * 1.6) + 0.4 * nkN(vOb * 4.3);\n  diffuseColor.rgb *= 0.55 + 0.8 * nk;\n',
      fragNormal: '\n normal = normalize(normal + (vec3(nkN(vOb * 3.1), nkN(vOb.zxy * 3.1 + 7.0), nkN(vOb.yzx * 3.1 + 13.0)) - 0.5) * 1.1);\n',
      fragOut: '\n gl_FragColor.rgb += mix(vec3(1.6, 0.28, 0.03), vec3(9.0, 5.5, 2.2), clamp(vHot.x, 0.0, 1.0)) * vHot.x * (0.25 + 1.3 * nk * nk);\n' });
  }
  function make() {
    const g = new THREE.IcosahedronGeometry(1, 2), mesh = new THREE.InstancedMesh(g, material(), N); st.hot = new THREE.InstancedBufferAttribute(new Float32Array(N * 2), 2).setUsage(THREE.DynamicDrawUsage); g.setAttribute('iHot', st.hot);
    mesh.frustumCulled = false; mesh.visible = false; mesh.setColorAt(0, col.setRGB(1, 1, 1)); st.scene.add(mesh); st.mesh = mesh;
    // Each ball of the cloud has its own place in it. part: 0 cap (a rolling ring), 1 filling of the cap, 2 stem, 3 dust running along the ground, 4 pressure front
    st.balls = []; for (let i = 0; i < N; i++) st.balls.push({ part: i < 78 ? 0 : i < 92 ? 1 : i < 132 ? 2 : i < 158 ? 3 : 4, a: rnd(0, TAU), b: rnd(0, TAU), u: Math.random(), s: rnd(0.75, 1.25) });
    let k = 0; for (const b of st.balls) if (b.part === 4) b.a = k++ / 52 * TAU;
  }
  function start(x, y, z) {
    if (!st) return; if (!st.mesh) make(); st.world.ground(x, z, gnd); const water = gnd.water;
    st.now = { x, y: gnd.h, z, t: 0, done: 0, met: false, water }; st.scars.unshift({ x, z, r: 0 }); if (st.scars.length > 3) st.scars.pop();
    if (!water && FS.ground) FS.ground.crater(x, z, 42); FS.sound.nuke(Math.hypot(x - st.me.x, y - st.me.y, z - st.me.z)); st.flash = 1;
  }
  function draw(n) {
    const t = n.t, M = st.mesh, H = st.hot.array, fade = clamp((170 - t) / 45, 0, 1), top = 3300 * (1 - Math.exp(-t / 27)) + 60, R = 90 + 560 * (1 - Math.exp(-t / 21)), tube = 80 + 350 * (1 - Math.exp(-t / 17)), birth = clamp(t / 0.5, 0, 1), heat = Math.exp(-t / 7), ring = front(t), wind = 3.2 * t;
    st.balls.forEach((b, i) => {
      let x = 0, y = 0, z = 0, s = 0, hot = 0, c = 0.5, show = fade, sy = 1;
      if (b.part === 0) { const roll = b.b - t * 0.5 / (1 + t * 0.03), r = R + tube * 0.72 * Math.cos(roll); x = Math.cos(b.a) * r; z = Math.sin(b.a) * r; y = top + tube * 0.62 * Math.sin(roll); s = tube * 0.62 * b.s; hot = 2.4 * heat * (0.5 + 0.5 * Math.cos(roll + 2.6)) + 1.6 * Math.exp(-t / 2.2); c = 0.42 + 0.22 * Math.sin(roll) * 0.5 + 0.1; }
      else if (b.part === 1) { const r = R * 0.7 * Math.sqrt(b.u); x = Math.cos(b.a) * r; z = Math.sin(b.a) * r; y = top + tube * (0.2 + 0.45 * (1 - b.u)); s = tube * 0.85 * b.s; hot = 1.5 * Math.exp(-t / 2.4); c = 0.6; }
      else if (b.part === 2) { const u = (b.u + t * 0.018) % 1, w = 62 + 55 * Math.pow(1 - u, 3) + 40 * u, a = b.a + t * 0.12 + u * 3; x = Math.cos(a) * w * 0.7; z = Math.sin(a) * w * 0.7; y = u * top; s = (70 + 45 * b.s) * clamp(t / 4, 0.1, 1) * (1 + 0.5 * u); hot = 1.1 * heat * u; c = 0.36; }
      else if (b.part === 3) { const g = 900 * (1 - Math.exp(-t / 9)) * (0.35 + 0.65 * b.u); x = Math.cos(b.a) * g; z = Math.sin(b.a) * g; s = (45 + 85 * (1 - Math.exp(-t / 9))) * b.s; sy = 0.5; y = s * 0.2; c = n.water ? 0.75 : 0.34; show = clamp((75 - t) / 30, 0, 1); }
      else { x = Math.cos(b.a) * ring; z = Math.sin(b.a) * ring; s = 24 + ring * 0.055; sy = 0.55; y = s * 0.15; c = n.water ? 0.8 : 0.46; show = clamp(1.15 - ring / 2300, 0, 0.8); }
      if (b.part > 2) { st.world.ground(n.x + x, n.z + z, gnd); y += gnd.h - n.y; } else { x += wind * y / 3300; }
      if (show <= 0) s = 0; mt.compose(va.set(n.x + x - FS.origin.x, n.y + y, n.z + z - FS.origin.z), q0, vb.set(s * birth, s * birth * sy, s * birth)); M.setMatrixAt(i, mt); H[i * 2] = hot; H[i * 2 + 1] = show >= 1 ? 2 : show; M.setColorAt(i, col.setRGB(c, c * 0.93, c * 0.84));
    });
    M.instanceMatrix.needsUpdate = M.instanceColor.needsUpdate = st.hot.needsUpdate = true; M.visible = true;
  }
  function light() {                                            // the flash fills the eyes, wherever they look
    const e = st.el || (st.el = document.getElementById('flash')); if (!e) return; const v = st.flash > 0.01 ? clamp(st.flash, 0, 1) : 0; if (v === st.shown) return; st.shown = v; e.hidden = v <= 0; e.style.opacity = v.toFixed(2);
  }
  function burnt() { const B = FS.sky.BURN; if (!B) return; st.scars.forEach((s, i) => B.at.value[i].set(s.x - FS.origin.x, s.z - FS.origin.z, s.r)); B.n.value = st.scars.length; }

  FS.nuke = {
    KILL, HURT, FLAT, start, front,
    get now() { return st && st.now; },
    create(scene, world) { st = { scene, world, now: null, scars: [], flash: 0, shown: 0, me: { x: 0, y: 0, z: 0 }, mesh: null, balls: [], ox: 0, oz: 0 }; },
    clear() { if (!st) return; st.now = null; st.scars.length = 0; st.flash = 0; if (st.mesh) st.mesh.visible = false; burnt(); light(); },
    // Returns what the pressure front does to the plane in this step: 0..1, or 2 = destroyed, or 0
    update(dt, me) {
      if (!st) return 0; st.me = me; if (st.flash > 0) { st.flash = st.flash > 0.02 ? st.flash * Math.exp(-dt / 1.15) : 0; light(); } if (FS.origin.x !== st.ox || FS.origin.z !== st.oz) { st.ox = FS.origin.x; st.oz = FS.origin.z; burnt(); }
      const n = st.now; if (!n) return 0; n.t += dt; const r = front(n.t); let blow = 0;
      if (n.done < WIDE && (r > n.done + 28 || r > WIDE)) { const to = Math.min(r, WIDE); if (FS.ground) FS.ground.flatten(n.x, n.z, n.done, to, FLAT); n.done = to; const s = st.scars[0]; if (s) s.r = Math.min(to, 1250); burnt(); }
      if (!n.met) { const d = Math.hypot(me.x - n.x, me.y - n.y, me.z - n.z); if (r >= d) { n.met = true; blow = d < KILL ? 2 : d < HURT ? 1 - (d - KILL) / (HURT - KILL) : 0; } }
      if (n.t > 170) { st.now = null; st.mesh.visible = false; } else draw(n); return blow;
    },
  };
})();
