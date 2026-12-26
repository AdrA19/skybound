// A nuclear bomb (B61, set to about ten kilotons): white flash, fireball, a pressure front that runs out at the speed of sound and takes
// everything with it, a cloud that climbs for a minute, and land that stays burnt until the next flight. combat.js drops it, ground.js breaks what stands
(function () {
  'use strict';
  const V3 = THREE.Vector3, N = FS.quality === 'potato' ? 210 : 440, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), rnd = (a, b) => a + Math.random() * (b - a), TAU = Math.PI * 2;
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
    const g = FS.block ? new THREE.BoxGeometry(1.6, 1.6, 1.6) : new THREE.IcosahedronGeometry(1, 2), mesh = new THREE.InstancedMesh(g, material(), N); st.hot = new THREE.InstancedBufferAttribute(new Float32Array(N * 2), 2).setUsage(THREE.DynamicDrawUsage); g.setAttribute('iHot', st.hot);
    mesh.frustumCulled = false; mesh.visible = false; mesh.setColorAt(0, col.setRGB(1, 1, 1)); st.scene.add(mesh); st.mesh = mesh;
    // Each ball of the cloud has its own place in it. part: 0 cap (a rolling ring), 1 filling of the cap, 2 stem, 3 dust running along the ground, 4 pressure front,
    // 5 a white ring of mist round the cap, 6 curtain hanging down from the cap
    st.balls = []; for (let i = 0; i < N; i++) st.balls.push({ part: PART(i / N), a: rnd(0, TAU), b: rnd(0, TAU), u: Math.random(), s: rnd(0.75, 1.25) });
    let k = 0; const ring = st.balls.filter(b => b.part === 4); for (const b of ring) b.a = k++ / ring.length * TAU; k = 0; const mist = st.balls.filter(b => b.part === 5); for (const b of mist) b.a = k++ / mist.length * TAU;
    // The dome of mist that the pressure front pulls out of the air
    st.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), new THREE.ShaderMaterial({ uniforms: { uA: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: 'varying vec3 vN, vP;\nvoid main() { vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vP = p.xyz; gl_Position = projectionMatrix * p; }',
      fragmentShader: 'uniform float uA;\nvarying vec3 vN, vP;\nvoid main() { float k = 1.0 - abs(dot(normalize(vN), normalize(vP))); gl_FragColor = vec4(vec3(0.95, 0.96, 1.0), uA * (0.08 + 0.92 * k * k * k));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }));
    st.dome.frustumCulled = false; st.dome.visible = false; st.dome.renderOrder = 5; st.scene.add(st.dome);
  }
  const PART = u => u < 0.31 ? 0 : u < 0.37 ? 1 : u < 0.55 ? 2 : u < 0.67 ? 3 : u < 0.85 ? 4 : u < 0.95 ? 5 : 6;
  function start(x, y, z) {
    if (!st) return; if (!st.mesh) make(); st.world.ground(x, z, gnd); const water = gnd.water;
    st.now = { x, y: gnd.h, z, t: 0, done: 0, met: false, water }; st.scars.unshift({ x, z, r: 0 }); if (st.scars.length > 3) st.scars.pop();
    if (!water && FS.ground) FS.ground.crater(x, z, 42); FS.sound.nuke(Math.hypot(x - st.me.x, y - st.me.y, z - st.me.z)); st.flash = 1.5; st.pulse = 0; st.felt = false;
    if (FS.combat && FS.combat.debris) FS.combat.debris(x, gnd.h + 20, z, 40, 14, 230);
  }
  function draw(n) {
    const t = n.t, M = st.mesh, H = st.hot.array, fade = clamp((170 - t) / 45, 0, 1), top = 3300 * (1 - Math.exp(-t / 27)) + 60, R = 90 + 560 * (1 - Math.exp(-t / 21)), tube = 80 + 350 * (1 - Math.exp(-t / 17)), birth = clamp(t / 0.5, 0, 1), heat = Math.exp(-t / 10) + 0.12 * Math.exp(-t / 60), ring = front(t), wind = 3.2 * t;
    st.balls.forEach((b, i) => {
      let x = 0, y = 0, z = 0, s = 0, hot = 0, c = 0.5, show = fade, sy = 1;
      if (b.part === 0) { const roll = b.b - t * 0.5 / (1 + t * 0.03), r = R + tube * 0.72 * Math.cos(roll); x = Math.cos(b.a) * r; z = Math.sin(b.a) * r; y = top + tube * 0.62 * Math.sin(roll); s = tube * 0.62 * b.s; hot = 2.4 * heat * (0.5 + 0.5 * Math.cos(roll + 2.6)) + 1.6 * Math.exp(-t / 2.2); c = 0.42 + 0.22 * Math.sin(roll) * 0.5 + 0.1; }
      else if (b.part === 1) { const r = R * 0.7 * Math.sqrt(b.u); x = Math.cos(b.a) * r; z = Math.sin(b.a) * r; y = top + tube * (0.2 + 0.45 * (1 - b.u)); s = tube * 0.85 * b.s; hot = 1.5 * Math.exp(-t / 2.4); c = 0.6; }
      else if (b.part === 2) { const u = (b.u + t * 0.018) % 1, w = 62 + 55 * Math.pow(1 - u, 3) + 40 * u, a = b.a + t * 0.12 + u * 3; x = Math.cos(a) * w * 0.7; z = Math.sin(a) * w * 0.7; y = u * top; s = (70 + 45 * b.s) * clamp(t / 4, 0.1, 1) * (1 + 0.5 * u); hot = 1.1 * heat * u; c = 0.36; }
      else if (b.part === 3) { const g = 900 * (1 - Math.exp(-t / 9)) * (0.35 + 0.65 * b.u); x = Math.cos(b.a) * g; z = Math.sin(b.a) * g; s = (45 + 85 * (1 - Math.exp(-t / 9))) * b.s; sy = 0.5; y = s * 0.2; c = n.water ? 0.75 : 0.34; show = clamp((75 - t) / 30, 0, 1); }
      else if (b.part === 5) { const g = clamp((t - 2.5) / 14, 0, 1), r = R + tube * (0.7 + 0.9 * g); x = Math.cos(b.a) * r; z = Math.sin(b.a) * r; y = top * 0.72; s = r * 0.17 * clamp(g * 6, 0, 1); sy = 0.28; c = 0.98; show = clamp((38 - t) / 12, 0, 1); }
      else if (b.part === 6) { const r = R * (0.45 + 0.55 * b.u); x = Math.cos(b.a) * r; z = Math.sin(b.a) * r; y = top - tube * (0.5 + 0.75 * (1 - b.u) * clamp(t / 25, 0, 1)); s = tube * 0.34 * b.s; hot = 1.3 * heat; c = 0.38; }
      else { x = Math.cos(b.a) * ring; z = Math.sin(b.a) * ring; s = 24 + ring * 0.055; sy = 0.55; y = s * 0.15; c = n.water ? 0.8 : 0.46; show = clamp(1.15 - ring / 2300, 0, 0.8); }
      if (b.part === 3 || b.part === 4) { st.world.ground(n.x + x, n.z + z, gnd); y += gnd.h - n.y; } else { x += wind * y / 3300; }
      if (show <= 0) s = 0; mt.compose(va.set(n.x + x - FS.origin.x, n.y + y, n.z + z - FS.origin.z), q0, vb.set(s * birth, s * birth * sy, s * birth)); M.setMatrixAt(i, mt); H[i * 2] = hot; H[i * 2 + 1] = show >= 1 ? 2 : show; M.setColorAt(i, col.setRGB(c, c * 0.93, c * 0.84));
    });
    M.instanceMatrix.needsUpdate = M.instanceColor.needsUpdate = st.hot.needsUpdate = true; M.visible = true;
    const D = st.dome, a = 0.55 * clamp(1 - ring / 3800, 0, 1) * clamp(t * 4, 0, 1); D.visible = a > 0.004; D.material.uniforms.uA.value = a; D.scale.setScalar(ring); D.position.set(n.x - FS.origin.x, n.y, n.z - FS.origin.z);
  }
  // Everything that burns, falls and flickers round the cloud, made of the particles of combat.js
  function storm(n, dt) {
    const F = FS.combat, e = FS.eye || st.me, t = n.t, d = Math.hypot(e.x - n.x, e.y - n.y, e.z - n.z); if (!F || !F.jolt || dt <= 0) return;
    const top = 3300 * (1 - Math.exp(-t / 27)) + 60, R = 90 + 560 * (1 - Math.exp(-t / 21)), tube = 80 + 350 * (1 - Math.exp(-t / 17)), some = rate => { const k = rate * dt * (N < 300 ? 0.4 : 1); return Math.floor(k) + (Math.random() < k % 1 ? 1 : 0); };
    F.flash(n.x, n.y + 150 + top * 0.8, n.z, 7e7 * Math.exp(-t / 5), 3);                                                     // the fireball lights the land for kilometres
    if (t < 14) F.jolt(0, 0.012 * Math.exp(-d / 5000) * (1 - t / 14)); if (!st.felt && front(t) >= d) { st.felt = true; F.jolt(0, 0.16 * Math.exp(-d / 3500)); for (let i = 0; i < 40; i++) F.puff(e.x + rnd(-60, 60), e.y + rnd(-25, 25), e.z + rnd(-60, 60), (e.x - n.x) / d * 160, 5, (e.z - n.z) / d * 160, rnd(0.5, 1.3), 5, 16, 0.62, 0.58, 0.52, 0.3); }
    if (!n.water && t > 1.5 && t < 130) {                          // the burnt land is on fire
      const k = clamp((130 - t) / 50, 0, 1), reach = Math.min(front(t), 1150);
      for (let i = some(46 * k); i > 0; i--) { const a = rnd(0, TAU), r = reach * Math.sqrt(rnd(0.02, 1)), x = n.x + Math.cos(a) * r, z = n.z + Math.sin(a) * r; st.world.ground(x, z, gnd); if (gnd.water) continue; const s = rnd(16, 42); F.puff(x, gnd.h + s * 0.4, z, -Math.cos(a) * 9, rnd(9, 20), -Math.sin(a) * 9, rnd(1.4, 2.8), s, s * 1.4, 6, 2.5, 0.6, 1); if (i % 2) F.puff(x, gnd.h + s, z, -Math.cos(a) * 14, rnd(16, 30), -Math.sin(a) * 14, rnd(6, 10), s * 1.4, 95, 0.07, 0.064, 0.06, 0.5); }
      for (let i = some(30 * k); i > 0; i--) { const a = rnd(0, TAU), r = rnd(60, 420); F.puff(n.x + Math.cos(a) * r, n.y + rnd(10, 260), n.z + Math.sin(a) * r, -Math.cos(a) * 25, rnd(40, 110), -Math.sin(a) * 25, rnd(1.5, 4), rnd(2, 4.5), -1, 9, 4, 1, 1); }          // embers drawn up into the stem
    }
    if (t > 5 && t < 90 && some(1.6)) { const a = Math.atan2(e.z - n.z, e.x - n.x) + rnd(-1.2, 1.2), r = R + tube * 0.75, y = n.y + top + tube * rnd(-0.5, 0.6), x = n.x + Math.cos(a) * r + 3.2 * t, z = n.z + Math.sin(a) * r; F.puff(x, y, z, 0, 0, 0, 0.16, 240, 160, 8, 9, 13, 0.75); F.puff(x, y, z, 0, 0, 0, 0.1, 60, 0, 14, 15, 18, 1); }      // lightning in the cloud
    if (t > 14 && d < 6500) for (let i = some(34 * (1 - d / 6500) * clamp((165 - t) / 30, 0, 1)); i > 0; i--) { const c = rnd(0.3, 0.7), v = st.me === e ? 0 : 1; F.puff(e.x + rnd(-45, 45), e.y + rnd(-10, 25), e.z + rnd(-45, 45), rnd(-2, 2) * v, rnd(-7, -3), rnd(-2, 2), rnd(2.5, 5), rnd(0.1, 0.28), 0, c, c, c, 0.9); }       // ash falls like snow
  }
  function light() {                                            // the flash fills the eyes, wherever they look
    const e = st.el || (st.el = document.getElementById('flash')); if (!e) return; const v = st.flash > 0.01 ? clamp(st.flash, 0, 1) : 0; if (v === st.shown) return; st.shown = v; e.hidden = v <= 0; e.style.opacity = v.toFixed(2); e.style.background = v > 0.75 ? '#fffdf4' : `rgb(255,${Math.round(150 + 137 * v)},${Math.round(60 + 240 * v)})`;
  }
  function burnt() { const B = FS.sky.BURN; if (!B) return; st.scars.forEach((s, i) => B.at.value[i].set(s.x - FS.origin.x, s.z - FS.origin.z, s.r)); B.n.value = st.scars.length; }

  FS.nuke = {
    KILL, HURT, FLAT, start, front,
    get now() { return st && st.now; },
    create(scene, world) { st = { scene, world, now: null, scars: [], flash: 0, shown: 0, me: { x: 0, y: 0, z: 0 }, mesh: null, balls: [], ox: 0, oz: 0 }; },
    clear() { if (!st) return; if (st.dome) st.dome.visible = false; st.now = null; st.scars.length = 0; st.flash = 0; if (st.mesh) st.mesh.visible = false; burnt(); light(); },
    // Returns what the pressure front does to the plane in this step: 0..1, or 2 = destroyed, or 0
    update(dt, me) {
      if (!st) return 0; st.me = me; if (st.flash > 0) { st.flash = st.flash > 0.02 ? st.flash * Math.exp(-dt / 1.6) : 0; light(); } if (FS.origin.x !== st.ox || FS.origin.z !== st.oz) { st.ox = FS.origin.x; st.oz = FS.origin.z; burnt(); }
      const n = st.now; if (!n) return 0; n.t += dt; const r = front(n.t); let blow = 0;
      if (n.done < WIDE && (r > n.done + 28 || r > WIDE)) { const to = Math.min(r, WIDE); if (FS.ground) FS.ground.flatten(n.x, n.z, n.done, to, FLAT); n.done = to; const s = st.scars[0]; if (s) s.r = Math.min(to, 1250); burnt(); }
      if (!n.met) { const d = Math.hypot(me.x - n.x, me.y - n.y, me.z - n.z); if (r >= d) { n.met = true; blow = d < KILL ? 2 : d < HURT ? 1 - (d - KILL) / (HURT - KILL) : 0; } }
      if (n.t > 170) { st.now = null; st.mesh.visible = st.dome.visible = false; } else { draw(n); storm(n, dt); } return blow;
    },
  };
})();
