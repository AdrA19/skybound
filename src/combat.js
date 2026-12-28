// Gun, missiles, flares, enemy pilots, anti-air, smoke and fire, and the aiming overlay. World coordinates throughout;
// only drawn positions subtract FS.origin.
(function () {
  'use strict';
  const V3 = THREE.Vector3, G = 9.81, UP = new V3(0, 1, 0);
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const rnd = (a, b) => a + (b - a) * Math.random();
  const a1 = new V3(), a2 = new V3(), a3 = new V3(), a4 = new V3(), a5 = new V3(), mt = new THREE.Matrix4(), qt = new THREE.Quaternion(), one = new V3(1, 1, 1);
  const gnd = { h: 0, nx: 0, ny: 1, nz: 0, water: false };

  // What an enemy flying each kind of plane can do
  const PILOT = {
    jet: { jet: true, vMin: 130, vMax: 290, g: 7.5, acc: 14, roll: 3.2, gun: 800, near: 900, far: 5000, spawn: 5500, size: 8 },
    war: { vMin: 62, vMax: 150, g: 5.8, acc: 8, roll: 2.1, gun: 420, near: 420, far: 2600, spawn: 3200, size: 6 },
    prop: { vMin: 34, vMax: 88, g: 4.5, acc: 7, roll: 2.4, gun: 450, near: 350, far: 2200, spawn: 2600, size: 6 },
  };
  let world = null, scene = null, kind = 'jet', arcade = false;
  let armed = false, on = false, roam = true, roamT = 20, foes = 0, rearmed = true, wave = 0, waveT = 0, kills = 0;
  let flares = 20, reload = 0, slowT = 0, shotT = 0, flareT = 0, lock = 0, target = null, incoming = 1e9, hitT = 0, clock = 0;
  // Anti-air. range, near, top (metres), low: closer to the ground than this it cannot see you, lock: seconds of sight before it
  // shoots, wait: between two missiles, g / burn / life / drag of its missile
  const AIR = {
    gun: { range: 3400, near: 0, top: 3000, low: 8, lock: 2.4 },
    short: { range: 6500, near: 700, top: 4500, low: 50, lock: 5, wait: 12, g: 24, burn: 2.6, life: 13, drag: 0.00007, load: 4 },
    long: { range: 10000, near: 2500, top: 18000, low: 130, lock: 8, wait: 17, g: 25, burn: 5, life: 21, drag: 0.00005, load: 4 },
  };
  let peace = false, again = false;                           // fighting switched off by the player; was there a dogfight when that happened
  let flak = true, forced = false, airliner = false, threat = '', threatT = 0, razed = 0;
  const HOT = () => arcade ? 9 : 5.5;                         // seconds of steady fire before a gun is too hot
  // Heat of one gun, 0..1. Too hot at 1; it fires again below 0.35
  function warm(o, firing, dt, secs) { o.heat = clamp((o.heat || 0) + (firing ? dt / secs : -0.24 * dt), 0, 1); if (o.heat >= 1) o.hot = true; else if (o.heat < 0.35) o.hot = false; return !o.hot; }
  let arms = null;                                             // where things hang on the plane in use: {at(i) in body axes}, or nothing
  // ---------- what is on board (arms.js). far: metres, cone: cosine around the nose, lock: seconds, air / ground: what it can be aimed at
  const STORE = {
    heat: { air: true, far: 5000, cone: 0.965, lock: 1.1, burn: 3, g: 38, life: 11, drag: 0.00007, push: 330, size: [1, 1, 1] },
    radar: { air: true, far: 14000, cone: 0.94, lock: 2.2, burn: 4.5, g: 30, life: 24, drag: 0.00004, push: 330, size: [1.3, 1.3, 1.25] },
    long: { air: true, far: 26000, cone: 0.92, lock: 3, burn: 8, g: 22, life: 45, drag: 0.000032, push: 300, size: [2.4, 2.4, 1.35] },
    ground: { ground: true, far: 9000, cone: 0.95, lock: 1.3, burn: 3.5, g: 20, life: 26, drag: 0.0001, push: 190, size: [2.2, 2.2, 0.9], blast: [36, 150] },
    tv: { ground: true, steer: true, far: 9000, cone: 0.95, lock: 1.3, burn: 45, g: 20, life: 60, drag: 0.00015, push: 16, size: [2.2, 2.2, 1.1], blast: [42, 180] },       // slow and long-lived: made for steering by hand
    laser: { ground: true, drop: true, far: 14000, cone: 0.55, lock: 1.2 },
    bomb: { ground: true, drop: true, far: 0, cone: 1, lock: 1 },
    nuke: { ground: true, drop: true, far: 0, cone: 1, lock: 1 },
  };
  // Everything thrown off with J: queue = what still has to fall, shed = nothing grows back before the ground crew has been there
  let shed = false, gunOff = false, flareWait = 0; const queue = [];
  let plan = null, stores = [], sel = 0, rounds = 0, jamT = 0, jamWait = 0, emptyT = 0, fallAt = null, fallS = 0, barrels = [];
  const store = () => stores[sel] || null, leftAll = () => stores.reduce((n, s) => n + s.left, 0);
  const count = () => { rounds = 0; for (const b of barrels) rounds += b.left; };
  function fill() { shed = gunOff = false; queue.length = 0; let i = 0; stores = (plan ? plan.load : []).map(([k, n, name, kg]) => { const s = { k, K: FS.arms.AGILE[name] ? Object.assign({}, STORE[k], { g: FS.arms.AGILE[name] }) : STORE[k], n, left: n, name, kg: kg || 0, from: i }; i += n; return s; }); sel = 0; barrels = FS.arms.parts(plan && plan.gun).map(q => ({ q, left: q.rounds, due: 1, spin: 0, turn: 0, n: 0 })); count(); flares = plan && plan.flares === 0 ? 0 : arcade ? 30 : 20; }
  function pick(d) { if (!stores.length) return; for (let i = 1; i <= stores.length; i++) { const j = (sel + d * i + stores.length * 9) % stores.length; if (stores[j].left > 0) { if (j !== sel) { sel = j; lock = 0; } return; } } }
  // Is the thing at place i (counted through all stores) still there? The last of each kind leaves first
  // Places that broke off with their wing are left out; weapons in a bay inside the body stay as long as the body does
  const lostAt = new Set(); let wholeWas = 1; const slotOf = (s, k) => { let last = s.from; for (let i = s.from; i < s.from + s.n; i++) if (!lostAt.has(i)) { last = i; if (--k < 0) return i; } return last; }, room = s => { let n = 0; for (let i = s.from; i < s.from + s.n; i++) if (!lostAt.has(i)) n++; return n; };
  const hangs = i => { if (lostAt.has(i)) return false; for (const s of stores) if (i >= s.from && i < s.from + s.n) { let k = 0; for (let j = s.from; j < i; j++) if (!lostAt.has(j)) k++; return k < s.left; } return false; };
  function racksLeft() {
    const w = me.rig ? me.rig.whole : 1; if (w === wholeWas) return; wholeWas = w; let gone = 0; const was = new Set(lostAt); lostAt.clear(); for (const b of barrels) b.dead = false; if (!me.rig || !me.rig.broken) return;
    for (const b of barrels) b.dead = b.q.at.every(p => !me.rig.carries(p[0], p[2] + 1)); if (!arms || !arms.out) return;
    for (const s of stores) { const up = []; for (let i = s.from; i < s.from + s.n; i++) { if (!was.has(i) && up.length < s.left) up.push(i); const p = arms.at(i); if (was.has(i) || !me.rig.carries(p.x, p.z)) lostAt.add(i); } const left = up.filter(i => !lostAt.has(i)).length; gone += s.left - left; s.left = left; }
    if (gone) { count(); events.push(['Weapons lost', `${gone} went down with the wing`]); }
  }
  const seen = () => plan && plan.seen || 1;                   // stealth
  const events = [];                                          // short messages for main.js: [title, text]
  const me = { player: true, p: new V3(), v: new V3(), f: new V3(0, 0, -1), q: new THREE.Quaternion(), w: new V3(), alive: false, size: 6, rig: null, reach: 6 };
  const b1 = new V3(), b2 = new V3(), b3 = new V3(), qi = new THREE.Quaternion();
  const RADAR = () => kind === 'prop' ? 8000 : 20000;             // metres: what is further away is off the radar, no mark, no target
  // Hills block radar and seekers: is the straight line between two points clear? Looked at every 120 m or so, 10 m of leeway
  function openLine(p, q) {
    const dx = q.x - p.x, dy = q.y - p.y, dz = q.z - p.z, d = Math.hypot(dx, dz), n = Math.min(170, Math.ceil(d / 120));
    for (let i = 1; i < n; i++) { const t = i / n, y = p.y + dy * t; if (y < 2200 && world.H(p.x + dx * t, p.z + dz * t) > y + 10) return false; }
    return true;
  }
  // Marks are drawn only for what the camera can really see; what a hill hides is on the radar alone. Looks again every quarter of a second
  const views = new WeakMap();
  function clear(p) {
    const e = FS.eye; if (!e) return true; let v = views.get(p); if (!v) views.set(p, v = { at: -1e9, ok: true });
    const now = performance.now(); if (now - v.at > 250) { v.at = now - Math.random() * 60; v.ok = openLine(e, p); } return v.ok && !(combat.veil && combat.veil(p));          // veil: behind the pilot's own cockpit
  }
  // Keeps o.open up to date, looking about three times a second; one missed look does not lose a target yet
  function lookAt(o, p, dt) { if ((o.eyeT = (o.eyeT || 0) - dt) > 0) return; o.eyeT = 0.3 + Math.random() * 0.1; const see = openLine(me.p, p); o.open = see || o.open !== false && !o.missed; o.missed = !see; }
  const onRadar = e => e.alive && !(e.peer && e.peer.friend) && !(e.ace && e.ace.trick === 'ghost' && e.p.distanceTo(me.p) > 2600) && e.open !== false && e.p.distanceTo(me.p) <= RADAR();
  // Whose plane is it? Unknown until it is close, shoots at you, was hit by you or flies with you because you called it. Missions and dogfights say it before
  const CLOSE = 4500, told = e => e.told || (e.told = custom || on || !!e.called || !!e.byMe || e.p.distanceTo(me.p) < CLOSE);
  let custom = false, trailT = 0, machWas = 0, machT = 0, machNew = true;

  // ---------- smoke and fire ----------
  const RICH = FS.quality === 'potato' ? 0.45 : FS.quality === 'low' ? 0.7 : 1, PN = RICH < 0.5 ? 3000 : 8000;       // RICH: how much of everything flies about
  let pts = null, head = 0;
  const px = new Float64Array(PN * 3), pv = new Float32Array(PN * 3), pl = new Float32Array(PN), pL = new Float32Array(PN), ps = new Float32Array(PN), pg = new Float32Array(PN), pc = new Float32Array(PN * 3), pa = new Float32Array(PN);
  let gPos, gCol, gSize, gFx;                                 // gFx: a number of its own and, for fire, its age 0..1 (-1 = smoke, -2 = bare light)
  // sort: 0 smoke, fire, sparks; 1 light things that float with the air (snow, sand); 2 leaves and insects, which tumble
  const pk = new Uint8Array(PN);
  function puff(x, y, z, vx, vy, vz, life, size, grow, r, g, b, a, sort) {
    const i = head, k = i * 3; head = (head + 1) % PN;
    px[k] = x; px[k + 1] = y; px[k + 2] = z; pv[k] = vx; pv[k + 1] = vy; pv[k + 2] = vz;
    pl[i] = pL[i] = life; ps[i] = size; pg[i] = grow; pc[k] = r; pc[k + 1] = g; pc[k + 2] = b; pa[i] = a; pk[i] = sort || 0;
  }
  function makeParticles() {
    const g = new THREE.BufferGeometry();
    gPos = new THREE.BufferAttribute(new Float32Array(PN * 3), 3); gCol = new THREE.BufferAttribute(new Float32Array(PN * 4), 4); gSize = new THREE.BufferAttribute(new Float32Array(PN), 1); gFx = new THREE.BufferAttribute(new Float32Array(PN * 2), 2); for (let i = 0; i < PN; i++) gFx.array[i * 2] = Math.random() * 61;
    g.setAttribute('aFx', gFx);
    for (const a of [gPos, gCol, gSize, gFx]) a.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', gPos); g.setAttribute('aCol', gCol); g.setAttribute('aSize', gSize);
    const uniforms = { uScale: { value: 800 } };
    for (const n of FS.sky.HAZE_UNIFORMS) uniforms[n] = FS.sky.U[n];
    pts = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms, transparent: true, depthWrite: false,
      vertexShader: `
attribute vec4 aCol;
attribute float aSize;
attribute vec2 aFx;
uniform float uScale;
varying vec2 vFx;
varying vec4 vCol;
varying vec3 vRel;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vRel = mv.xyz * mat3(viewMatrix);
  vCol = aCol; vFx = aFx;
  gl_PointSize = clamp(aSize * uScale / max(-mv.z, 0.5), 0.0, 700.0);
  gl_Position = aSize > 0.0 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0);
}`,
      fragmentShader: FS.sky.GLSL_HAZE + (FS.quality === 'potato' ? '#define FS_FLAT\n' : '') + (FS.block ? '#define FS_BLOCK\n' : '') + `
varying vec2 vFx;
varying vec4 vCol;
varying vec3 vRel;
float fsDot(vec2 p) { p = fract(p * vec2(0.1031, 0.1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float fsPuff(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(fsDot(i), fsDot(i + vec2(1.0, 0.0)), f.x), mix(fsDot(i + vec2(0.0, 1.0)), fsDot(i + vec2(1.0, 1.0)), f.x), f.y); }
void main() {
  vec2 c = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(c, c);
#ifdef FS_BLOCK
  if (max(abs(c.x), abs(c.y)) > 0.62) discard;
  float ball = 1.0, a = vCol.a * 0.75;                     // square puffs
#else
  if (r2 > 1.0) discard;
  float ball = (1.0 - r2) * (1.0 - r2), a = ball * vCol.a;
#endif
  vec3 col = vCol.rgb;
  if (vFx.y < -2.5) { float r = min(sqrt(r2), 1.0); a = smoothstep(0.62, 0.93, r) * smoothstep(1.0, 0.95, r) * vCol.a; }      // a pressure wave: a thin shell
#ifndef FS_FLAT
  if (vFx.y > -1.5) {                                          // torn edges instead of round dots; slowly rolling
    float spin = vFx.x + max(vFx.y, 0.0) * 1.2;
    mat2 R = mat2(cos(spin), sin(spin), -sin(spin), cos(spin));
    vec2 p = R * c * 1.7 + vFx.x * 7.0;
    float n = fsPuff(p) * 0.6 + fsPuff(p * 2.3 + 5.0) * 0.4;
    if (vFx.y >= 0.0) {                                        // fire: white-yellow heart, orange, dark red, then soot
      float heat = (1.0 - sqrt(r2)) * 1.5 + (n - 0.5) * 1.5 - vFx.y * 0.95;
      col = mix(vec3(0.05, 0.042, 0.038), vec3(0.75, 0.09, 0.02), smoothstep(0.02, 0.2, heat));
      col = mix(col, vec3(2.9, 0.85, 0.14), smoothstep(0.16, 0.45, heat));
      col = mix(col, vec3(5.2, 3.1, 1.25), smoothstep(0.5, 0.95, heat));
      a = smoothstep(-0.12, 0.16, heat) * vCol.a * smoothstep(1.0, 0.82, r2);
    } else {
      a = smoothstep(0.1, 0.75, ball * 1.1 + (n - 0.5) * 0.85) * vCol.a * smoothstep(1.0, 0.7, r2);
      col *= 0.72 + 0.56 * n;
    }
  }
#endif
  gl_FragColor = vec4(fsHaze(col, vRel), a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    }));
    pts.frustumCulled = false; pts.renderOrder = 6;
    scene.add(pts);
  }
  function moveParticles(dt) {
    const P = gPos.array, C = gCol.array, Z = gSize.array, ox = FS.origin.x, oz = FS.origin.z;
    const light = 0.12 + 0.88 * (1 - (FS.sky.night || 0));
    for (let i = 0, k = 0; i < PN; i++, k += 3) {
      if (pl[i] <= 0) { Z[i] = 0; continue; }
      pl[i] -= dt;
      const t = 1 - Math.max(0, pl[i]) / pL[i], drag = Math.exp(-1.6 * dt);
      // Air drags everything toward its own speed: the wind, with eddies that turn as they drift. Hot gas rises, sparks are heavy and bounce off the ground
      const sort = pk[i], spark = pc[k] >= 7.5 && ps[i] < 1.3, W = FS.wind;
      if (sort) { const c = 1 - Math.exp(-dt * (sort === 1 ? 1.4 : 2.2)), e = sort === 1 ? 1.6 : 2.4, q = i * 1.7 + clock * (sort === 1 ? 1.3 : 2.9); pv[k] += ((W ? W.x : 0) + Math.sin(q + px[k + 2] * 0.08) * e - pv[k]) * c; pv[k + 2] += ((W ? W.z : 0) + Math.cos(q * 0.83 + px[k] * 0.08) * e - pv[k + 2]) * c; pv[k + 1] += ((sort === 1 ? -1.3 : -0.8) + Math.sin(q * 1.31) * e * 0.4 - pv[k + 1]) * c; }
      else {
        const wind = spark || pL[i] < 0.5 || !W ? 0 : Math.min(1, t * 1.6); pv[k] = pv[k] * drag + (wind ? (W.x + Math.sin(px[k + 1] * 0.045 + clock * 0.9 + i) * 1.8) * (1 - drag) * wind : 0); pv[k + 2] = pv[k + 2] * drag + (wind ? (W.z + Math.cos(px[k + 1] * 0.052 + clock * 0.8 + i) * 1.8) * (1 - drag) * wind : 0); pv[k + 1] *= drag;
        if (spark) pv[k + 1] -= 14 * dt; else if (pc[k] > 1 && pc[k] < 7.5 && pL[i] > 0.4) pv[k + 1] += 7 * dt;
      }
      if ((spark || sort) && (i + tick & 3) === 0 && px[k + 1] < 2600) { world.ground(px[k], px[k + 2], gnd); if (px[k + 1] < gnd.h + 0.03) { px[k + 1] = gnd.h + 0.03; if (gnd.water || sort) pl[i] = Math.min(pl[i], sort ? 0.8 : 0.03); if (spark) { pv[k + 1] = Math.abs(pv[k + 1]) * 0.42; pv[k] *= 0.6; pv[k + 2] *= 0.6; } else pv[k] = pv[k + 1] = pv[k + 2] = 0; } }
      px[k] += pv[k] * dt; px[k + 1] += pv[k + 1] * dt; px[k + 2] += pv[k + 2] * dt;
      P[k] = px[k] - ox; P[k + 1] = px[k + 1]; P[k + 2] = px[k + 2] - oz;
      const fire = pc[k] > 1 && pc[k] < 7.5; gFx.array[i * 2 + 1] = pa[i] < 0 ? -3 : pc[k] <= 1 ? -1 : fire ? t : -2;
      const glow = pc[k] > 1 ? 1 : light;                      // fire shines by itself, smoke needs the sun
      C[i * 4] = pc[k] * glow; C[i * 4 + 1] = pc[k + 1] * glow; C[i * 4 + 2] = pc[k + 2] * glow; C[i * 4 + 3] = Math.abs(pa[i]) * (fire ? Math.min(1, (1 - t) * 3) : 1 - t) * Math.min(1, t * 12 + 0.3);
      Z[i] = ps[i] + pg[i] * t;
    }
    gPos.needsUpdate = gCol.needsUpdate = gSize.needsUpdate = gFx.needsUpdate = true;
  }
  // Burning pieces that fly in a bow and draw a trail of fire and smoke behind them
  const CN = 60, bits = [], embers = [], gndB = { h: 0, nx: 0, ny: 1, nz: 0, water: false }; let bitAt = 0, booms = 0, shake = 0, lampI = 0, lampK = 1, lamp = null;
  for (let i = 0; i < CN; i++) bits.push({ left: 0, t: 0, s: 1, p: new V3(), v: new V3() });
  function debris(x, y, z, n, size, speed) {
    for (let i = 0; i < n; i++) { const b = bits[bitAt]; bitAt = (bitAt + 1) % CN; const a = Math.random() * 6.283, u = rnd(0.25, 1), q = speed * rnd(0.5, 1); b.p.set(x, y, z); b.v.set(Math.cos(a) * q * Math.sqrt(1 - u * u), u * q, Math.sin(a) * q * Math.sqrt(1 - u * u)); b.left = rnd(1.6, 3.4) * Math.sqrt(Math.max(1, size)); b.t = 0; b.s = size * rnd(0.6, 1.2); }
  }
  // A place that goes on smoking for a while after a hit
  function smoulder(x, y, z, size, secs) { if (embers.length > 11) embers.shift(); embers.push({ x, y, z, s: size, left: secs, t: 0 }); }
  function moveBits(dt) {
    booms = 0; if (dt <= 0) return;
    for (const b of bits) {
      if (b.left <= 0) continue; b.left -= dt; b.v.y -= 9.8 * dt; b.p.addScaledVector(b.v, dt); b.t -= dt;
      if (b.t <= 0) { b.t = 0.035 / RICH; const s = b.s; puff(b.p.x, b.p.y, b.p.z, 0, 0, 0, 0.28, 1.1 * s, 0.5 * s, 6, 2.5, 0.6, 1); puff(b.p.x, b.p.y, b.p.z, rnd(-1, 1), 1, rnd(-1, 1), rnd(1.2, 2.2), 0.8 * s, 3.4 * s, 0.11, 0.1, 0.095, 0.55); }
      if (b.v.y < 0) { world.ground(b.p.x, b.p.z, gndB); if (b.p.y < gndB.h) { b.left = 0; const w = gndB.water ? 0.85 : 0.3; for (let i = 0; i < 3; i++) puff(b.p.x, gndB.h + 0.4, b.p.z, rnd(-3, 3), rnd(2, 7), rnd(-3, 3), 1.1, b.s, 3.5 * b.s, w, w * 0.95, w * 0.85, 0.6); } }
    }
    for (let i = embers.length - 1; i >= 0; i--) {
      const e = embers[i]; e.left -= dt; if (e.left <= 0) { embers.splice(i, 1); continue; } if ((e.t -= dt) > 0) continue; e.t = 0.11 / RICH; const k = Math.min(1, e.left / 6), s = e.s;
      puff(e.x + rnd(-s, s), e.y + s * 0.5, e.z + rnd(-s, s), 2, rnd(4, 7), 0.8, rnd(4, 6.5), 1.6 * s, 8 * s, 0.09, 0.085, 0.08, 0.5 * k); if (Math.random() < 0.5 * k) puff(e.x + rnd(-s, s), e.y + s * 0.3, e.z + rnd(-s, s), 0, 3, 0, 0.6, 1.1 * s, 0.8 * s, 6, 2.5, 0.6, 0.9);
    }
  }
  const eyeFar = (x, y, z) => { const e = FS.eye || me.p; return Math.hypot(x - e.x, y - e.y, z - e.z); };
  // The light an explosion throws on the land and on planes: one lamp, the strongest flash has it
  function flash(x, y, z, power, fade) { if (!lamp || power < lampI) return; lampI = power; lampK = fade; lamp.at.set(x, y, z); }
  // Low over the water: whatever flies there tears it open. Two plumes of spray behind it, and a wake on the sea (skims, drawn by ground.js with the wakes of the ships).
  // B: half as wide as the wake, lim: up to this height
  const skims = [], turned = new Map();
  function skim(o, p, v, B, lim, dt) {
    if (p.y > lim || p.y < -1 || skims.length > 11) { turned.delete(o); return; } const sp = Math.hypot(v.x, v.z); if (sp < 35 || world.H(p.x, p.z) > -0.3) { turned.delete(o); return; }
    const s = clamp(1 - p.y / lim, 0, 1), rot = Math.atan2(v.z, v.x), ux = v.x / sp, uz = v.z / sp; let q = turned.get(o); if (!q) turned.set(o, q = { rot, k: 0, len: 0 });
    let d = rot - q.rot; if (d > Math.PI) d -= 2 * Math.PI; else if (d < -Math.PI) d += 2 * Math.PI; q.rot = rot; if (dt > 0) q.k += (clamp(d / dt / sp, -0.01, 0.01) - q.k) * Math.min(1, dt * 3); q.len = Math.min(q.len + sp * dt, (60 + sp) * (0.4 + 0.6 * s));
    skims.push({ x: p.x, z: p.z, rot, len: q.len, B: B * (0.5 + 0.5 * s), k: Math.abs(q.k) < 2e-5 ? 2e-5 : q.k }); if (dt <= 0) return;
    const n = 13 * RICH * Math.sqrt(s) * Math.min(1, sp / 90) * Math.min(1.5, dt * 60), many = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0);
    let keep = 0; for (let i = 0; i < many; i++) for (const e of [-1, 1]) { const back = rnd(0, sp * dt) + B * 1.5, out = B * rnd(0.3, 0.8) * e, up = rnd(3, 5 + 11 * s) * Math.min(1.3, 0.5 + B * 0.18); puff(p.x - ux * back - uz * out, 0.5, p.z - uz * back + ux * out, v.x * (keep = rnd(0.3, 0.86)) - uz * e * rnd(1, 7), up, v.z * keep + ux * e * rnd(1, 7), rnd(0.9, 2.2), 0.6 + B * 0.2, 2 + B * 0.8, 0.98, 1, 1.03, 0.3 + 0.4 * s); }
  }
  function skimAll(dt, S) {
    skims.length = 0; if (me.alive && !S.onGround) { const B = S.spec.B || 10; skim(me, S.p, S.v, clamp(B * 0.4, 2.5, 11), 18 + B * 0.6, dt); }
    for (const l of [enemies, pals]) for (const e of l) if (e.alive && e.show) skim(e, e.p, e.v, 4, 24, dt); for (const m of ms) if (m.on && m.t >= 0) skim(m, m.p, m.v, 2, 24, dt);
  }
  function boom(p, size) {
    const far = eyeFar(p.x, p.y, p.z), n = (++booms > 3 ? 0.2 : far > 5000 ? 0.45 : 1) * RICH; world.ground(p.x, p.z, gndB); const low = p.y < gndB.h + 6 * size, wet = low && gndB.water;
    shake = Math.max(shake, 0.05 * Math.min(2, size) * clamp(1 - far / (330 * size), 0, 1)); flash(p.x, p.y + 5 * size, p.z, 26000 * size * size, 5);
    puff(p.x, p.y, p.z, 0, 0, 0, 0.09, 34 * size, 10 * size, 9, 6.5, 3.4, 0.5); puff(p.x, p.y, p.z, 0, 0, 0, 0.42, 8 * size, 150 * size, 0.95, 0.96, 1, -0.4);
    debris(p.x, p.y + 1, p.z, Math.round(rnd(4, 8) * n), Math.min(1.6, 0.7 * size), 34 * Math.sqrt(size));
    for (let i = 0; i < 26 * n; i++) { a5.set(rnd(-1, 1), rnd(-0.6, 1), rnd(-1, 1)).normalize().multiplyScalar(rnd(25, 95) * Math.sqrt(size)); puff(p.x, p.y, p.z, a5.x, a5.y, a5.z, rnd(0.5, 1.7), rnd(0.25, 0.6), -0.15, 9, rnd(3.5, 6), 1.3, 1); }
    if (wet) for (let i = 0; i < 34 * n; i++) { const a = Math.random() * 6.283, r = rnd(0, 3.5) * size, u = rnd(0.25, 1); puff(p.x + Math.cos(a) * r, gndB.h + 0.5, p.z + Math.sin(a) * r, Math.cos(a) * rnd(1, 7) * size, 46 * Math.sqrt(size) * u, Math.sin(a) * rnd(1, 7) * size, rnd(1.6, 3.6), 1.6 * size, 5.5 * size, 0.88, 0.92, 0.96, 0.62); }       // a column of water
    if (low) {
      for (let i = 0; i < 26 * n; i++) { const a = Math.random() * 6.283, q = rnd(24, 52) * size, c = wet ? 0.85 : rnd(0.24, 0.36); puff(p.x + Math.cos(a) * 3, gndB.h + 1, p.z + Math.sin(a) * 3, Math.cos(a) * q, rnd(0.5, 4), Math.sin(a) * q, rnd(1.4, 3.2), 3 * size, 11 * size, c, c * (wet ? 1.02 : 0.9), c * (wet ? 1.05 : 0.76), 0.5); }        // runs out along the ground
      if (wet) for (let i = 0; i < 34 * n; i++) puff(p.x + rnd(-3, 3) * size, gndB.h, p.z + rnd(-3, 3) * size, rnd(-7, 7) * size, rnd(20, 75) * size, rnd(-7, 7) * size, rnd(1.4, 3), 3 * size, 8 * size, 0.88, 0.92, 0.95, 0.7);      // a column of water
      else if (size > 1 && booms < 3) smoulder(p.x, gndB.h, p.z, 1.3 * size, rnd(12, 20));
    }
    puff(p.x, p.y, p.z, 0, 0, 0, 0.13, 15 * size, 6, 9, 7.5, 5, 0.9);
    for (let i = 0; i < 34; i++) {
      a5.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize().multiplyScalar(rnd(4, 26) * size);
      if (i < 13) puff(p.x + a5.x * 0.06, p.y + a5.y * 0.06, p.z + a5.z * 0.06, a5.x * 0.7, a5.y * 0.7 + 7 * size, a5.z * 0.7, rnd(0.7, 1.9), 6 * size, 14 * size, 6, 2.5, 0.6, 1);
      else if (i < 23) puff(p.x, p.y, p.z, a5.x * 0.6, a5.y * 0.6 + 8, a5.z * 0.6, rnd(3, 8), 6 * size, 24 * size, 0.075, 0.07, 0.066, 0.85);
      else puff(p.x, p.y, p.z, a5.x * 3, a5.y * 3 + 6, a5.z * 3, rnd(0.4, 1), 0.45, 0.1, 8, 4, 1.2, 1);
    }
    const d = p.distanceTo(me.p);
    FS.sound.boom(1, d);
  }

  // ---------- bullets ----------
  const BN = 700, BV = 1000, BDRAG = 0.32, AADRAG = 0.13, OPEN = 0.014;          // OPEN: how long a tracer smears, in seconds
  const bp = new Float64Array(BN * 3), bv = new Float32Array(BN * 3), bl = new Float32Array(BN), bo = new Uint8Array(BN), bd = new Float32Array(BN), bg = new Float32Array(BN), bh = new Float32Array(BN);   // bh: how hard it hits. whose: 1 mine, 0 enemy plane, 2 anti-air, 3 anti-air with a time fuse. bd: drag, bg: ground below
  const bw = new Float32Array(BN), bt = new Float32Array(BN), bn = new Uint8Array(BN);   // bw: half width of the tracer, 0 = not a tracer. bt: age
  const FLAK = { v: BV, drag: AADRAG, w: 0.1, hit: 1 }, PLAIN = { v: BV, drag: BDRAG, w: 0.06, hit: 1 };
  let bHead = 0, bGeo = null, bMat = null;
  // q: the shell (arms.js); lit = false: a round you can't see
  function bullet(p, dir, v, mine, spread, fuse, q, lit) {
    q = q || (mine > 1 ? FLAK : PLAIN); const BV = q.v;
    const i = bHead, k = i * 3; bHead = (bHead + 1) % BN;
    bp[k] = p.x; bp[k + 1] = p.y; bp[k + 2] = p.z;
    bv[k] = (dir.x + rnd(-spread, spread)) * BV + v.x; bv[k + 1] = (dir.y + rnd(-spread, spread)) * BV + v.y; bv[k + 2] = (dir.z + rnd(-spread, spread)) * BV + v.z;
    bl[i] = fuse || (q.mm < 15 ? 1.4 : 1.9); bo[i] = mine; bd[i] = q.drag; bg[i] = -1e9; bh[i] = q.hit; bw[i] = lit === false ? 0 : q.w; bt[i] = 0; bn[i] = 1;
    return i;
  }
  // A shell with a time fuse bursts: black cloud, splinters
  function burst(x, y, z) {
    a5.set(x, y, z); const d = me.p.distanceTo(a5), R = arcade ? 11 : 14;
    for (let k = 0; k < 3; k++) puff(x + rnd(-2, 2), y + rnd(-2, 2), z + rnd(-2, 2), rnd(-3, 3), rnd(-3, 3), rnd(-3, 3), rnd(3, 6), 3, 11, 0.07, 0.068, 0.066, 0.75);
    puff(x, y, z, 0, 0, 0, 0.12, 6, 3, 7, 4, 1.5, 1); if (d < 2600) FS.sound.flak(1, d);
    if (d > R + me.reach * 0.5 || !me.alive || !me.rig) return;
    b1.copy(a5).sub(me.p).applyQuaternion(qi.copy(me.q).invert());
    if (me.rig.nearest(b1, b3) && b3.distanceTo(b1) < R && Math.random() < (arcade ? 0.5 : 0.7)) { b2.copy(b3); me.rig.hit(b2, Math.max(0.4, me.rig.vs * 0.6), (arcade ? 0.62 : 0.85) * (1 - b2.distanceTo(b1) / R * 0.6), me.v, me.w); FS.sound.thud(); }
  }
  // Shortest distance from point c to the path p..p+d
  function passes(x, y, z, dx, dy, dz, c) {
    const rx = c.x - x, ry = c.y - y, rz = c.z - z, dd = dx * dx + dy * dy + dz * dz, t = dd > 0 ? clamp((rx * dx + ry * dy + rz * dz) / dd, 0, 1) : 0;
    return Math.hypot(rx - dx * t, ry - dy * t, rz - dz * t);
  }
  function moveBullets(time) {
    const A = bGeo.attributes.iP.array, D = bGeo.attributes.iD.array, L = bGeo.attributes.iW.array;
    for (let i = 0; i < BN; i++) {
      const k = i * 3;
      L[i] = 0; if (bl[i] <= 0) continue;
      const dt = bn[i] === 2 ? 0 : time; bn[i] = 0;                          // a new round of yours already stands where it is now: it must not fly this moment twice
      bl[i] -= dt; bt[i] += dt; if (bl[i] <= 0 && bo[i] === 3) { burst(bp[k], bp[k + 1], bp[k + 2]); continue; }
      const slow = Math.exp(-bd[i] * dt); bv[k] *= slow; bv[k + 1] = bv[k + 1] * slow - G * dt; bv[k + 2] *= slow;     // air slows shells down and they drop
      const x = bp[k], y = bp[k + 1], z = bp[k + 2], dx = bv[k] * dt, dy = bv[k + 1] * dt, dz = bv[k + 2] * dt;
      if (bo[i] === 1) {
        for (const e of enemies) {
          if (!e.alive || passes(x, y, z, dx, dy, dz, e.p) > e.reach + 2) continue;
          const at = shotOn(e, x, y, z, dx, dy, dz, dt, arcade ? 1.8 : 0); if (!at) continue; e.byMe = true;
          if (e.peer) { FS.net.hit(e.peer.id, [at.x, at.y, at.z], Math.max(arcade ? 0.85 : 0.55, 0.6), (arcade ? 1.7 : 1.05) * bh[i]); hitT = 0.25; bl[i] = 0; spark(b3.copy(at).applyQuaternion(e.q).add(e.p)); break; }
          e.body.rig.hit(at, Math.max(arcade ? 0.85 : 0.55, e.body.rig.vs * 0.9) * (bh[i] > 1 ? 1.4 : 1), (arcade ? 1.7 : 1.05) * bh[i], e.v, null); hitT = 0.25; bl[i] = 0; if (bh[i] > 0.4 || Math.random() < 0.45) spark(b3.copy(at).applyQuaternion(e.q).add(e.p));
          if (e.mind === 'attack') { e.mind = 'break'; e.mindT = rnd(1.5, 3); }
          break;
        }
      } else if (bo[i] !== 4 && me.alive && me.rig && passes(x, y, z, dx, dy, dz, me.p) < me.reach + 1) {
        const at = shotOn(me, x, y, z, dx, dy, dz, dt, 0);
        if (at) { me.rig.hit(at, Math.max(0.45, me.rig.vs * 0.7), (arcade ? 0.35 : 0.75) * Math.min(1, 0.55 / me.rig.vs), me.v, me.w); bl[i] = 0; spark(b3.copy(at).applyQuaternion(me.q).add(me.p)); FS.sound.thud(); }
      }
      if (bo[i] < 2 && bl[i] > 0 && y - bg[i] < 170 && FS.ground && strafe(i, x, y, z, dx, dy, dz)) { bl[i] = 0; continue; }
      bp[k] += dx; bp[k + 1] += dy; bp[k + 2] += dz;
      if (bp[k + 1] < 2000 && (i + tick) % 4 === 0) { world.ground(bp[k], bp[k + 2], gnd); bg[i] = gnd.h; if (bp[k + 1] < gnd.h) { bl[i] = 0; const w = gnd.water; for (let q = 0; q < 3; q++) puff(bp[k], gnd.h + 0.3, bp[k + 2], rnd(-2, 2), rnd(4, w ? 22 : 13), rnd(-2, 2), rnd(0.6, 1.3), 0.6, w ? 2.6 : 4.5, w ? 0.88 : 0.3, w ? 0.92 : 0.26, w ? 0.95 : 0.2, 0.6); if (!w) puff(bp[k], gnd.h + 0.5, bp[k + 2], rnd(-14, 14), rnd(6, 20), rnd(-14, 14), 0.45, 0.35, 0, 9, 5, 1.4, 1); } }
      const V = bo[i] === 1 && combat.shown, l = V ? Math.min(bt[i], Math.min(5, 2 + 0.01 * Math.hypot(bp[k] - V.p.x, bp[k + 1] - V.p.y, bp[k + 2] - V.p.z)) / Math.max(1, Math.hypot(bv[k], bv[k + 1], bv[k + 2]))) : Math.min(OPEN, bt[i]);      // yours: short dashes
      if (bn[i] === 1) bn[i] = 0;                               // the first picture of a round shows all of its way from the muzzle
      L[i] = bl[i] > 0 ? bw[i] : 0;                                 // never longer than the way it has flown
      A[k] = bp[k] - FS.origin.x; A[k + 1] = bp[k + 1]; A[k + 2] = bp[k + 2] - FS.origin.z;
      D[k] = -bv[k] * l; D[k + 1] = -bv[k + 1] * l; D[k + 2] = -bv[k + 2] * l;
      // The plane on the screen is a little behind the one that was calculated: its bullets are drawn back by the same step, so they leave the muzzle you see
      if (V) { A[k] += V.p.x - me.p.x; A[k + 1] += V.p.y - me.p.y; A[k + 2] += V.p.z - me.p.z; }
    }
    for (const n of ['iP', 'iD', 'iW']) bGeo.attributes[n].needsUpdate = true;
  }
  // A shell close to the ground: vehicles, buildings, trees
  function strafe(i, x, y, z, dx, dy, dz) {
    const mine = bo[i] === 1, dmg = (arcade ? 1.7 : 1) * bh[i];
    if (mine) for (const s of FS.ground.sites) if (Math.abs(s.x - x) < 700 && Math.abs(s.z - z) < 700) for (const u of s.units) if (u.alive && passes(x, y, z, dx, dy, dz, u.p) < u.reach * (arcade ? 1.1 : 0.85)) { hitT = 0.25; spark(u.p); FS.ground.hitUnit(u, dmg); return true; }
    for (let q = 0.5; q <= 1; q += 0.5) {
      const X = x + dx * q, Y = y + dy * q, Z = z + dz * q, o = FS.ground.probe(X, Y, Z, 0.3, true); if (!o) continue;
      if (o.type !== 3 && mine) hitT = 0.25; FS.ground.hurt(o, dmg, dx, dz);
      puff(X, Y, Z, rnd(-3, 3), rnd(1, 5), rnd(-3, 3), 0.9, 1.2, 5, 0.4, 0.37, 0.32, 0.7); if (o.type !== 3) puff(X, Y, Z, rnd(-9, 9), rnd(0, 9), rnd(-9, 9), 0.2, 0.8, 0.5, 7, 4, 1.4, 1); for (let i = 0; i < 4; i++) puff(X, Y, Z, rnd(-16, 16), rnd(2, 20), rnd(-16, 16), rnd(0.3, 0.8), 0.3, -0.1, 9, 5, 1.4, 1);
      return true;
    }
    return false;
  }
  const spark = p => { for (let i = 0; i < 7; i++) puff(p.x, p.y, p.z, rnd(-32, 32), rnd(-20, 32), rnd(-32, 32), rnd(0.25, 0.7), 0.35, -0.1, 9, 5.5, 1.8, 1); for (let i = 0; i < 3; i++) puff(p.x + rnd(-2, 2), p.y + rnd(-1, 1), p.z + rnd(-2, 2), rnd(-20, 20), rnd(-20, 20), rnd(-20, 20), 0.25, 1.2, 1, 7, 4, 1.4, 1); };

  // Does this step of a bullet or missile touch the plane's real shape? Returns the point in body axes. near: how close still counts
  function shotOn(o, x, y, z, dx, dy, dz, dt, near) {
    const rig = o.rig || o.body.rig; qi.copy(o.q).invert();
    b1.set(x - o.p.x, y - o.p.y, z - o.p.z).applyQuaternion(qi); b2.set(x + dx - o.p.x - o.v.x * dt, y + dy - o.p.y - o.v.y * dt, z + dz - o.p.z - o.v.z * dt).applyQuaternion(qi);
    if (rig.touch(b1, b2, b3)) return b3;
    if (!near) return null;
    b2.sub(b1); const t = b2.lengthSq() > 0 ? clamp(-b1.dot(b2) / b2.lengthSq(), 0, 1) : 0; b1.addScaledVector(b2, t);
    return rig.nearest(b1, b3) && b3.distanceTo(b1) < near ? b3 : null;
  }

  // ---------- missiles and flares ----------
  const MN = 24, ms = [], fl = [], FALL = 0.35;                // a missile falls free of the plane this long before its motor lights
  let mMesh = null, fires = null, tick = 0;
  // What you fired flies as itself, the same shape and colours as under the wing; missiles of others share one plain shape
  const bodies = [];
  function own(j, k, name, p, q, s) {
    const o = bodies[j], key = k + name; if (o.key !== key) { o.key = key; o.geometry = FS.craft.icon(k, name); }
    o.visible = true; o.position.set(p.x - FS.origin.x, p.y, p.z - FS.origin.z); o.quaternion.copy(q); o.scale.setScalar(s);
  }
  // A steady flame at the tail that flies along with the missile. Puffs left behind in the air blinked instead
  const fireQ = new THREE.Matrix4();
  function flameOf(i, m, q, dt) {
    const o = bodies[i], g = o.geometry; let tail = 1.45; if (o.visible) { if (!g.boundingBox) g.computeBoundingBox(); tail = g.boundingBox.max.z; } else if (m.S) tail *= m.S.size[2];
    const K = m.type || m.S, want = m.t < 0 ? 0 : m.t < (K ? K.burn : 3) ? 1 : m.t > (K ? K.life : 11) ? 0 : 0.55; m.glow += (want - m.glow) * (1 - Math.exp(-dt * 6)); const k = m.glow, w = 0.5 + 0.5 * k;
    if (k < 0.02) fireQ.makeScale(0, 0, 0); else { a4.set(0, 0, tail - 0.03).applyQuaternion(q); fireQ.compose(a4.set(a4.x + m.p.x - FS.origin.x, a4.y + m.p.y, a4.z + m.p.z - FS.origin.z), q, a5.set(w, w, k)); } fires.setMatrixAt(i, fireQ);
  }
  function makeFires(scene) {
    const P = [[0.05, 0, 5, 3.9, 2.4], [0.1, 0.3, 3.6, 2, 0.8], [0.085, 1, 1.6, 0.7, 0.2], [0.004, 2.5, 0, 0, 0]], g = new THREE.LatheGeometry(P.map(p => new THREE.Vector2(p[0], p[1])), 12), n = P.length, c = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < c.length / 3; i++) for (let j = 0; j < 3; j++) c[i * 3 + j] = P[i % n][2 + j] * 0.5; g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.rotateX(Math.PI / 2);
    fires = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), MN);
    fires.frustumCulled = false; fires.renderOrder = 7; fireQ.makeScale(0, 0, 0); for (let i = 0; i < MN; i++) fires.setMatrixAt(i, fireQ); scene.add(fires);
  }
  function gone(i, missile) { bodies[missile ? i : i + MN].visible = false; if (missile) { mt.makeScale(0, 0, 0); mMesh.setMatrixAt(i, mt); fires.setMatrixAt(i, mt); ms[i].glow = 0; } }
  function show(i, m, q) {
    if (m.S && m.k) { own(i, m.k, m.name, m.p, q, 1); mt.makeScale(0, 0, 0); } else { bodies[i].visible = false; mt.compose(a4.set(m.p.x - FS.origin.x, m.p.y, m.p.z - FS.origin.z), q, m.S ? a5.fromArray(m.S.size) : one); }
    mMesh.setMatrixAt(i, mt);
  }
  for (let i = 0; i < MN; i++) ms.push({ on: false, p: new V3(), v: new V3(), t: 0, nose: new V3(), target: null, mine: false, smoke: 0, glow: 0, look: 0, type: null, site: null, blind: 0, S: null });
  for (let i = 0; i < 40; i++) fl.push({ on: false, p: new V3(), v: new V3(), t: 0, smoke: 0 });
  // down: the plane's own down axis; missing for launchers on the ground, whose motor burns at once
  let shotNo = 0, lastShot = null, lived = false; const flying = [];
  // A plane that blows up takes the missiles it has in the air with it
  function orphans(by) { for (const m of ms) if (m.on && m.by === by) m.now = true; }
  function launch(p, dir, v, mine, tgt, down, type, site, S) {
    const m = ms.find(x => !x.on);
    if (!m) return false;
    m.on = true; m.ghost = false; m.wide = false; m.p.copy(p); m.v.copy(v); m.nose.copy(dir); m.t = down ? -FALL : 0; if (down) m.v.addScaledVector(down, 5); else m.v.addScaledVector(dir, 25); m.mine = mine; m.target = tgt; m.smoke = 0; m.look = 0; m.type = type || null; m.site = site || null; m.blind = 0; m.eyeT = 0; m.lost = false; m.S = S || null; m.no = ++shotNo; m.now = false; m.by = mine ? me : null; lastShot = m; m.name = S && store() ? store().name : 'Missile'; m.k = S && store() ? store().k : ''; m.aim = (m.aim || new V3()).copy(dir);
    if (mine && FS.net && FS.net.on) FS.net.missile(tgt && tgt.peer ? tgt.peer.id : 0, [p.x, p.y, p.z], [dir.x, dir.y, dir.z], [v.x, v.y, v.z]);
    if (!down) ignite(m); else if (mine) FS.sound.release();
    return true;
  }
  function ignite(m) {
    const n = m.nose; FS.sound.whoosh(1, m.mine ? 0 : m.p.distanceTo(me.p));
    for (let i = 0; i < 5; i++) puff(m.p.x - n.x * i * 1.2, m.p.y - n.y * i * 1.2, m.p.z - n.z * i * 1.2, m.v.x, m.v.y, m.v.z, 0.14, 3.6 - i * 0.4, 1.5, 9, 7, 4, 1);
    for (let i = 0; i < 7; i++) puff(m.p.x - n.x * 2, m.p.y - n.y * 2, m.p.z - n.z * 2, m.v.x * 0.6 - n.x * rnd(5, 40) + rnd(-5, 5), m.v.y * 0.6 - n.y * 20 + rnd(-5, 5), m.v.z * 0.6 - n.z * rnd(5, 40) + rnd(-5, 5), rnd(1, 2.2), 1.6, 8, 0.9, 0.9, 0.9, 0.6);
  }
  function dropFlares(p, v, n) {
    for (let i = 0; i < n; i++) {
      const s = fl.find(x => !x.on); if (!s) return;
      s.on = true; s.t = 0; s.smoke = 0; s.p.copy(p); s.v.copy(v).multiplyScalar(0.8); s.v.x += rnd(-22, 22); s.v.y -= rnd(5, 18); s.v.z += rnd(-22, 22);
    }
  }
  function moveFlares(dt) {
    for (const s of fl) if (s.on) {
      s.t += dt; if (s.t > 3.2) { s.on = false; continue; }
      s.v.multiplyScalar(Math.exp(-0.7 * dt)); s.v.y -= G * dt; s.p.addScaledVector(s.v, dt);
      if ((s.smoke -= dt) <= 0) { s.smoke = 0.03; puff(s.p.x, s.p.y, s.p.z, 0, 0, 0, 0.12, 3.2, -1, 9, 7, 4, 1); puff(s.p.x, s.p.y, s.p.z, rnd(-9, 9), rnd(-12, 3), rnd(-9, 9), rnd(0.4, 1), 0.35, 0, 9, 7, 4, 1); puff(s.p.x, s.p.y, s.p.z, 0, 1, 0, 3, 1, 5, 0.75, 0.75, 0.75, 0.35); }
    }
  }
  const T0 = m => m.target === me;
  function moveMissiles(dt) {
    incoming = 1e9;
    for (let i = 0; i < MN; i++) {
      const m = ms[i];
      if (!m.on) { gone(i, true); continue; }
      const free = m.t < 0, fresh = m.t === -FALL; m.t += dt;
      if (m.t < 0) {                                           // still falling: no motor, no seeker, cannot hit
        if (!fresh) { m.v.y -= G * dt; m.p.addScaledVector(m.v, dt); }              // in its first frame it is still at the rack
         world.ground(m.p.x, m.p.z, gnd); if (m.p.y < gnd.h) { m.on = false; boom(m.p, 0.6); }
        qt.setFromUnitVectors(a4.set(0, 0, -1), m.nose); show(i, m, qt); if (T0(m)) incoming = Math.min(incoming, m.p.distanceTo(me.p)); continue;
      }
      if (free) { ignite(m); m.v.addScaledVector(m.nose, 25); }
      let sp = m.v.length();
      const dir = a1.copy(m.v).divideScalar(sp || 1);
      const K = m.type || m.S, motor = K ? K.burn : 3;
      sp += ((m.t < motor ? K && K.push || 330 : 0) - (K ? K.drag : 0.00007) * sp * sp) * dt;             // three seconds of motor, then only drag
      const T = m.target;
      // A radar site must keep seeing you: hide behind a hill or break the radar and its missile flies on blind
      if (K === AIR.long && m.target) { m.blind = m.site.eyes.sight && radarOf(m.site) ? 0 : m.blind + dt; if (m.blind > 1.2) m.target = null; }
      if (T && (T.player ? !me.alive : T.isFlare ? !T.ref.on : !T.alive)) m.target = null;
      // No missile blows itself up. With the motor out and no target (or its time over) it coasts, slows down and falls until it hits something
      const old = m.t > (K ? K.life : 11); if (old && !m.mine) m.target = null;
      const weak = m.t > motor && (old || !m.target) ? clamp(1 - sp * sp / 48000, 0, 1) : 0;
      if (m.t > motor && (old || !m.target)) { sp = Math.max(30, sp - G * dir.y * dt); const sag = G * dt / sp; dir.y -= sag; dir.normalize(); if (m.aim && !m.target) { m.aim.y -= sag; m.aim.normalize(); } }
      if (m.mine && !m.target) { const a = Math.acos(clamp(dir.dot(m.aim), -1, 1)); if (a > 0.0005) dir.lerp(m.aim, Math.min(1, clamp((K ? K.g : 30) * G / Math.max(sp, 1), 0.3, 0.8) * (1 - weak) * dt / a)).normalize(); } else if (m.mine) m.aim.copy(dir);                 // without a lock the pilot steers it: it turns up to 45 degrees a second toward where they point. With a lock it finds its own way
      if (m.target && m.t > 0.25 && !T.isFlare && !T.ground && K !== AIR.long) {                  // a mountain in between: after a second the seeker has lost it
        if ((m.eyeT -= dt) <= 0) { m.eyeT = 0.25; m.lost = !openLine(m.p, T.p); } m.blind = m.lost ? m.blind + dt : 0; if (m.blind > 1) m.target = null;
        // a stealth plane slips away from a missile that is still far off: the smaller its echo, the sooner
        if (T === me && seen() < 1 && m.target && me.p.distanceTo(m.p) > 500 && Math.random() < dt * 0.3 * (1 - seen())) { m.target = null; events.push(['Missile lost you', 'Too little echo from your plane']); }
      }
      if (m.target && m.t > 0.25) {
        const tp = T.isFlare ? T.ref.p : T.p, tv = T.isFlare ? T.ref.v : T.v, dist = a2.subVectors(tp, m.p).length();
        // Proportional navigation, as in real missiles: turn as fast as the line to the target turns. Fins need speed to grip.
        const ang = Math.acos(clamp(dir.dot(a2) / (dist || 1), -1, 1)), grip = Math.max(m.wide && m.t < 3 ? 0.9 : 0, Math.min(1, (sp / 550) * (sp / 550))), most = (m.mine ? (arcade ? 1.45 : 1) * (m.S ? m.S.g : 38) : K ? K.g * (arcade ? 0.62 : 1) : (arcade ? 18 : 28)) * G * grip;
        if (ang > 1.35 && m.t > (m.wide ? 3.5 : 0.8)) m.target = null;              // lost it out of the corner of its eye
        else {
          b1.subVectors(tv, m.v); const closing = -b1.dot(a2) / (dist || 1); b2.crossVectors(a2, b1).divideScalar(dist * dist || 1);       // how fast the line of sight turns
          b3.crossVectors(b2, dir).multiplyScalar(4 * Math.max(closing, 150)); if (ang > 0.6 || closing < 50) b3.addScaledVector(a2, sp * 1.5 / (dist || 1)); b3.y += G;
          b3.addScaledVector(dir, -b3.dot(dir)); const pull = b3.length(); if (pull > most) b3.multiplyScalar(most / pull);
          sp -= Math.min(pull, most) * 0.09 * dt; dir.addScaledVector(b3, dt / Math.max(sp, 100)).normalize();                              // hard turns cost speed
        }
        if (T.player) incoming = Math.min(incoming, dist);
        if (m.target && !T.isFlare && !T.ground && (m.look -= dt) <= 0) {        // may prefer a flare
          m.look = 0.2;
          for (const s of fl) if (s.on && s.t < 2 && a3.subVectors(s.p, m.p).length() < 1500 && a3.normalize().dot(dir) > 0.86 && Math.random() < (m.type ? 0.055 : 0.09)) { m.target = { isFlare: true, ref: s }; break; }
        }
      }
      m.v.copy(dir).multiplyScalar(sp);
      const dx = m.v.x * dt, dy = m.v.y * dt, dz = m.v.z * dt;
      let hit = m.now; if (hit && m.mine) near(m.p, 30);
      if (!hit && m.t > (m.type ? 0.35 : 0.12)) {
        for (const o of m.mine ? enemies : me.rig && !m.ghost ? [me] : []) {
          if (!o.alive || passes(m.p.x, m.p.y, m.p.z, dx - o.v.x * dt, dy - o.v.y * dt, dz - o.v.z * dt, o.p) > o.reach + 9) continue;
          const at = shotOn(o, m.p.x, m.p.y, m.p.z, dx, dy, dz, dt, m.mine ? (arcade ? 9 : 6) : 5); if (!at) continue;
          hit = true; if (o.peer) { FS.net.mhit(o.peer.id); hitT = 0.3; break; } (o.rig || o.body.rig).hit(at, o.player ? (arcade ? 1.5 : 2.4) : 2.8, 2.6, o.v, o.w || null, true);           // the blast takes out whatever is near it
          if (o.player) FS.sound.thud(); else { hitT = 0.25; o.byMe = true; judge(o); if (o.alive) down(o); }        // one missile is enough for any plane
          break;
        }
        if (!hit && m.target && T.isFlare && m.p.distanceTo(T.ref.p) < 14) hit = true;
        if (!hit && m.target && T.ground && passes(m.p.x, m.p.y, m.p.z, dx, dy, dz, T.p) < T.reach) { hit = true; hitT = 0.25; }
      }
      m.p.x += dx; m.p.y += dy; m.p.z += dz;
      world.ground(m.p.x, m.p.z, gnd);
      // Looked at every 4 metres of its way, or a fast one would jump through a building. It goes off where it touches
      let wall = false;
      if (!hit && FS.ground && m.t > 0.5 && m.p.y < gnd.h + 450) for (let q = Math.min(40, Math.ceil(sp * dt / 4)), a = q - 1; a >= 0; a--) {
        const x = m.p.x - dx * a / q, y = m.p.y - dy * a / q, z = m.p.z - dz * a / q; if (!FS.ground.probe(x, y, z, 0.8, false)) continue;
        m.p.set(x, y, z); hit = wall = true; world.ground(x, z, gnd); break;
      }
      if (m.t > 240) { m.on = false; gone(i, true); continue; }                        // safety net only: by then it has long come down
      if (hit || m.p.y < gnd.h) {
        m.on = false; boom(m.p, hit ? 0.9 : 0.6);
        if (FS.ground && (wall || m.p.y < gnd.h + 60)) { if (m.p.y < gnd.h) m.p.y = gnd.h + 0.5; { const b = m.S && m.S.blast || [25, 85]; FS.ground.blast(m.p.x, m.p.y, m.p.z, b[0], b[1], true); } if (m.p.y < gnd.h + 5) { const big = m.S && m.S.blast; FS.ground.scorch(m.p.x, m.p.z, big ? 17 : 11); FS.ground.crater(m.p.x, m.p.z, big ? 5.6 : 3.2); boom(m.p, big ? 1.9 : 1.2); if (!gnd.water) for (let i = 0; i < (big ? 34 : 16) * RICH; i++) { const a = Math.random() * 6.28, q = rnd(9, 26); puff(m.p.x, m.p.y + 1, m.p.z, Math.cos(a) * q, rnd(8, big ? 34 : 22), Math.sin(a) * q, rnd(1.6, 3.6), 3, big ? 12 : 8, 0.2, 0.17, 0.13, 0.75); } } }
      }
      // Smoke starts behind the camera that rides along: puffs rushing through it would flash on the screen
      const eyeAt = eyeFar(m.p.x, m.p.y, m.p.z), from = eyeAt < 60 ? eyeAt + 14 : 3;
      if (m.t < motor && !(K && K.steer && tick & 1)) for (let q = 0; q < (K && K.steer ? 1 : 2); q++) {           // thick and white while it burns; it spreads and fades for seconds
        const b = q * 0.5 * dt; puff(m.p.x - dir.x * from - m.v.x * b, m.p.y - dir.y * from - m.v.y * b, m.p.z - dir.z * from - m.v.z * b, rnd(-1.5, 1.5), rnd(-1.5, 1.5), rnd(-1.5, 1.5), rnd(3.5, 5.5), 1.3, 7.5, 0.93, 0.93, 0.94, 0.62);
      }
      if ((m.smoke -= dt) <= 0) {
        m.smoke = 0.025;
        if (m.t >= motor) puff(m.p.x - dir.x * from, m.p.y - dir.y * from, m.p.z - dir.z * from, rnd(-1, 1), rnd(-1, 1), rnd(-1, 1), 0.9, 0.9, 3.5, 0.8, 0.8, 0.8, 0.4);
      }
      m.nose.lerp(dir, Math.min(1, dt * 7)).normalize(); qt.setFromUnitVectors(a4.set(0, 0, -1), m.nose);
      show(i, m, qt); flameOf(i, m, qt, dt);
    }
    mMesh.instanceMatrix.needsUpdate = fires.instanceMatrix.needsUpdate = true;
  }

  // ---------- bombs ----------
  const NB = 24, bombs = [], NOSE = new V3(0, 0, -1), hitAt = new V3(), dropP = new V3(), dropV = new V3(), aimAt = new V3();
  for (let i = 0; i < NB; i++) bombs.push({ on: false, p: new V3(), v: new V3(), t: 0, kg: 227, target: null, spot: new V3(), guided: false, k: 'bomb' });
  // Where a bomb let go now would land. Returns the seconds of fall
  function fallTo(p, v, out) {
    // The exact curve, looked at every quarter of a second, then the moment of the hit narrowed down to a few centimetres
    const under = t => { const x = p.x + v.x * t, z = p.z + v.z * t; world.ground(x, z, gnd); return p.y + v.y * t - 0.5 * G * t * t < gnd.h; };
    let a = 0, b = 0; while (b < 60) { a = b; b += 0.25; if (under(b)) break; }
    if (b >= 60) { out.set(p.x + v.x * b, 0, p.z + v.z * b); return 0; }
    for (let i = 0; i < 11; i++) { const m = (a + b) / 2; if (under(m)) b = m; else a = m; }
    under(b); out.set(p.x + v.x * b, gnd.h, p.z + v.z * b); return b;
  }
  // A ring on the ground as wide as the blast; o then holds its middle on the screen. false: behind the camera
  function ringOn(g, project, o, p, R, col, fill) {
    project(p.x, p.y, p.z, o); if (!o.front) return false; const cx = o.x, cy = o.y; let big = 0; g.strokeStyle = col; g.lineWidth = 2; g.beginPath();
    for (let i = 0; i <= 28; i++) { const a = i / 28 * Math.PI * 2, x = p.x + Math.cos(a) * R, z = p.z + Math.sin(a) * R; world.ground(x, z, gnd); project(x, gnd.h + 0.5, z, o); if (!o.front) return false; big = Math.max(big, Math.abs(o.x - cx)); if (i) g.lineTo(o.x, o.y); else g.moveTo(o.x, o.y); }
    if (big > 9) { if (fill) { g.globalAlpha = 0.16; g.fillStyle = col; g.fill(); g.globalAlpha = 1; } g.stroke(); } else { g.beginPath(); g.arc(cx, cy, 10, 0, 7); g.stroke(); }
    g.fillStyle = col; g.fillRect(cx - 2, cy - 2, 4, 4); o.x = cx; o.y = cy; return true;
  }
  // Bombs on their way: the place each one will hit, with the seconds left
  const secs = b => { const dy = b.p.y - b.spot.y; return (b.v.y + Math.sqrt(Math.max(0, b.v.y * b.v.y + 2 * G * Math.max(0, dy)))) / G; };
  function falling(g, project, o, text) {
    const hot = '#FF6A4D'; for (const b of bombs) if (b.on && clear(b.spot) && ringOn(g, project, o, b.spot, reachOf(b.k, b.kg), hot, false)) { const x = o.x, y = o.y; g.beginPath(); g.moveTo(x - 7, y - 7); g.lineTo(x + 7, y + 7); g.moveTo(x + 7, y - 7); g.lineTo(x - 7, y + 7); g.stroke(); text(secs(b).toFixed(0) + ' s', x, y + 22, hot); }
  }
  // The next bomb of this store: where it hangs and how fast it leaves
  function rackOf(s, p, v) {
    a4.set(0, -1, 0).applyQuaternion(me.q); const i = slotOf(s, s.left - 1);
    if (arms) p.copy(arms.at(i)).applyQuaternion(me.q).add(me.p); else p.copy(me.p).addScaledVector(a4, 1.5);
    v.copy(me.v).addScaledVector(a4, 2);
  }
  function release(s) {
    const b = bombs.find(x => !x.on); if (!b) return false;
    b.on = true; b.foe = false; b.t = 0; b.now = false; b.no = ++shotNo; b.safe = false; b.name = s.name; b.k = s.k; b.kg = s.kg; b.guided = s.k === 'laser'; b.target = b.guided && target && target.ground && lock >= 1 ? target : null;
    rackOf(s, b.p, b.v); if (b.target) b.spot.copy(b.target.p); else fallTo(b.p, b.v, b.spot);
    FS.sound.release(); return true;
  }
  // One thing after the other comes off and falls. Nuclear bombs fall unarmed
  function throwOff() {
    const q = queue[0], b = bombs.find(x => !x.on); if (!b) return; queue.shift();
    b.on = true; b.foe = false; b.t = 0; b.now = false; b.no = ++shotNo; b.name = q.s ? q.s.name : 'Gun pod'; b.k = q.s ? q.s.k : 'pod'; b.kg = q.s && q.s.kg ? Math.min(q.s.kg, 500) : 60; b.safe = true; b.guided = false; b.target = null;
    if (q.s) { if (q.s.left < 1) { b.on = false; return; } rackOf(q.s, b.p, b.v); q.s.left--; } else { b.p.fromArray(q.at).applyQuaternion(me.q).add(me.p); b.v.copy(me.v).addScaledVector(a4.set(0, -1, 0).applyQuaternion(me.q), 2); }
    fallTo(b.p, b.v, b.spot); FS.sound.release();
  }
  function moveBombs(dt) {
    for (let i = 0; i < NB; i++) {
      const b = bombs[i]; if (!b.on) { gone(i, false); continue; }
      b.t += dt; const x0 = b.p.x, y0 = b.p.y, z0 = b.p.z;
      if (b.guided && b.t > 0.8) {                              // small fins: it can only bend its fall a little
        if (b.target && b.target.alive) b.spot.copy(b.target.p);
        const dy = b.p.y - b.spot.y, T = Math.max(0.35, (b.v.y + Math.sqrt(Math.max(0, b.v.y * b.v.y + 2 * G * Math.max(dy, 1)))) / G), k = 2 / (T * T), ax = clamp((b.spot.x - b.p.x - b.v.x * T) * k, -14, 14), az = clamp((b.spot.z - b.p.z - b.v.z * T) * k, -14, 14); b.v.x += ax * dt; b.v.z += az * dt;
      }
      b.p.addScaledVector(b.v, dt); b.p.y -= 0.5 * G * dt * dt; b.v.y -= G * dt; world.ground(b.p.x, b.p.z, gnd);
      let met = b.now; if (!met && b.t > 0.4 && b.p.y < gnd.h + 220 && FS.ground) for (let q = 1, n = Math.ceil(b.v.length() * dt / 1.5); q <= n && !met; q++) { a4.set(x0, y0, z0).lerp(a5.copy(b.p), q / n); if (FS.ground.probe(a4.x, a4.y, a4.z, 0.6, false)) { met = true; b.p.copy(a4); } }      // no wall is skipped between two frames
      if (!met && b.p.y < gnd.h && y0 > b.p.y) { let lo = 0, hi = 1; for (let q = 0; q < 6; q++) { const m = (lo + hi) / 2, x = x0 + (b.p.x - x0) * m, z = z0 + (b.p.z - z0) * m; world.ground(x, z, gnd); if (y0 + (b.p.y - y0) * m < gnd.h) hi = m; else lo = m; } b.p.set(x0 + (b.p.x - x0) * hi, y0 + (b.p.y - y0) * hi, z0 + (b.p.z - z0) * hi); world.ground(b.p.x, b.p.z, gnd); b.p.y = Math.min(b.p.y, gnd.h - 0.01); }
      if (b.p.y < gnd.h || met || b.target && b.target.alive && b.p.distanceTo(b.target.p) < b.target.reach) { b.on = false; if (b.p.y < gnd.h) b.p.y = gnd.h + 0.5; explode(b); gone(i, false); continue; }
      const s = Math.cbrt(b.kg / 227); qt.setFromUnitVectors(NOSE, a4.copy(b.v).normalize()); own(i + MN, b.k, b.name, b.p, qt, b.k === 'bomb' || b.k === 'laser' ? s : 1);
    }
  }
  const reachOf = (k, kg) => k === 'nuke' ? FS.nuke.FLAT : 26 * Math.cbrt((kg || 227) / 227);
  // Self-destruct in the air takes the enemies around with it
  function near(p, r) { for (const e of enemies) if (e.alive && e.p.distanceTo(p) < r) { if (e.peer) FS.net.mhit(e.peer.id); else down(e); } }
  // A nuclear bomb blown up high above the land: only its ordinary explosive goes off
  function explode(b) {
    if (b.foe && combat.struck) combat.struck(b.p);
    world.ground(b.p.x, b.p.z, gnd); const high = b.p.y - gnd.h;
    if (b.k === 'nuke' && !b.safe && !(b.now && high > 700)) { FS.nuke.start(b.p.x, b.p.y, b.p.z); events.push(['Nuclear detonation', 'Get away: the pressure front is coming']); return; }
    const s = Math.cbrt(b.kg / 227), r = 26 * s, d = b.p.distanceTo(me.p); boom(b.p, 1.5 * s);
    world.ground(b.p.x, b.p.z, gnd); if (!gnd.water && high < 40) for (let i = 0; i < 40 * RICH; i++) { const a = Math.random() * 6.28, q = rnd(4, 26) * s; puff(b.p.x, b.p.y + 1, b.p.z, Math.cos(a) * q, rnd(6, 58) * s, Math.sin(a) * q, rnd(1.6, 4.4), 3 * s, 9 * s, 0.2, 0.17, 0.13, 0.75); }
    if (FS.ground) { FS.ground.blast(b.p.x, b.p.y, b.p.z, r, 85 * s * s, true); if (high < 40) FS.ground.scorch(b.p.x, b.p.z, 13 * s); world.ground(b.p.x, b.p.z, gnd); if (b.p.y < gnd.h + 3) FS.ground.crater(b.p.x, b.p.z, 5.4 * s); }
    for (const e of enemies) if (e.alive && e.p.distanceTo(b.p) < r) down(e);
    if (me.alive && me.rig && d < r * 1.7) { b1.copy(b.p).sub(me.p).applyQuaternion(qi.copy(me.q).invert()); if (me.rig.nearest(b1, b3)) me.rig.hit(b3.clone(), 1.4, 2.6 * (1 - d / (r * 1.7)), me.v, me.w, true); events.push(['Hit by your own bomb', 'Drop from higher up']); }
  }

  // ---------- damage ----------
  function down(e, other) {                                   // out of the fight: burns and falls. other: a wingman or a friendly base did it, that is not your kill
    if (!e.alive || e.peer) return;                             // the others decide themselves when they are down (net.js)
    if (e.lives > 0) {                                          // aces and bosses take more than one hit: a cloud of flares, and they fly on
      e.lives--; e.body.rig.repair(); boom(e.p, 0.7); dropFlares(e.p, e.v, 6); hitT = 0.4; if (target === e) lock = 0; events.push([`${e.name} is hit`, e.lives ? `${e.lives + 1} more to go` : 'One more hit']); if (FS.radio && e.ace) FS.radio.say(e.ace.call, e.ace.boss ? 'We are hit! Keep her level!' : aceSay(['Lucky shot.', 'You will pay for that.', 'Is that all you have?']), 0.4); return;
    }
    if (e.ace && FS.fun) { FS.fun.D.aces[e.ace.id] = (FS.fun.D.aces[e.ace.id] || 0) + (other ? 0 : 1); if (FS.radio) FS.radio.say(e.ace.call, e.ace.boss ? 'Mayday, mayday! Abandon the plane!' : aceSay(['Well flown. I am out.', 'Impossible!', 'We meet again, pilot.']), 0.3); }
    e.alive = false; e.fall = rnd(1.5, 5); boom(e.p, 1.1); orphans(e);
    if (target === e) { target = null; lock = 0; }
    if (!other) { if (combat.onKill) combat.onKill(e); kills++; events.push(['Enemy down', `${kills} shot down`]); }
  }
  // Can this plane still fly with what is left of it?
  function judge(e) {
    const r = e.body.rig, D = r.state; if (!r.broken || !e.alive) return;
    if (r.cabin < 0.5 || r.core < 0.5 || D.lift < 0.66 || D.eng === 0 || D.pitch < 0.45 || D.fin < 0.4 || Math.abs(D.x) > r.dim.x * 0.085) down(e);
  }
  // 100 = whole. What matters most: wing, control, engine
  function health() { if (!me.rig || !me.rig.broken) return 100; const D = me.rig.state; return Math.max(0, Math.round(100 * Math.min(D.lift, 0.35 + 0.65 * D.eng, D.pitch, 0.3 + 0.7 * D.fin, me.rig.core, me.rig.cabin, (me.rig.whole - 0.4) / 0.6))); }

  // ---------- enemy pilots ----------
  // They fly a simplified plane: roll the lift toward where they want to go, then pull. Same limits as a real one.
  const enemies = [];
  // how: undefined = part of a wave, 'hunt' = a lone fighter looking for a fight, 'pass' = friendly, flies past and leaves
  let warmed = 0;
  const blankFoe = () => ({ p: new V3(), v: new V3(), f: new V3(0, 0, -1), u: new V3(0, 1, 0), r: new V3(1, 0, 0), want: new V3(), way: new V3(), q: new THREE.Quaternion(), bodies: {}, body: null, alive: false, show: false });
  let foePool = null, palPool = null;                        // the career: which planes the two countries fly
  // ---------- other players (net.js): their planes stand in the list of enemies, but fly where the net says ----------
  const nq = new THREE.Quaternion(), peerOf = id => enemies.find(e => e.peer && e.peer.id === id);
  function peerFly(e, dt) {
    const N = e.net; if (!N || (N.age += dt) > 5) { e.alive = e.show = false; return; } const t = Math.min(N.age, 0.6), k = 1 - Math.exp(-dt * 14); a1.set(N.p[0] + N.v[0] * t, N.p[1] + N.v[1] * t, N.p[2] + N.v[2] * t);
    e.v.set(N.v[0], N.v[1], N.v[2]); if (e.p.distanceTo(a1) > 250) e.p.copy(a1); else e.p.addScaledVector(e.v, dt).lerp(a1, k); nq.set(N.q[0], N.q[1], N.q[2], N.q[3]).normalize(); e.q.slerp(nq, k); e.f.set(0, 0, -1).applyQuaternion(e.q); e.u.set(0, 1, 0).applyQuaternion(e.q); e.r.set(1, 0, 0).applyQuaternion(e.q); e.sp = N.bits & 4 ? 280 : Math.min(200, e.v.length());
    if (N.bits & 1 && (e.gun -= dt) <= 0) { e.gun = 0.06; e.burst = (e.burst || 0) + 1; const g = e.guns[0], at = g ? g.at[e.burst % g.at.length] : [0, 0, -6]; boreP.fromArray(at).applyQuaternion(e.q).add(e.p); muzzle(e.body.group, at, 1); bullet(boreP, e.f, e.v, 4, 0.003, 0, null); if (e.burst % 3 === 0) FS.sound.shots(e.p.distanceTo(me.p), 20); }
  }
  // ---------- enemies with a name ----------
  // trick: ghost = off the radar until close, brake = stands on its tail and lets you fly past, swarm = brings friends, wall = flares without end, sniper = missiles from far away
  // Everybody in the air has a name of the NATO alphabet. The second one counts when the player already has the first
  const nato = (a, b) => myCall === a ? b : a;
  const ACES = [
    { id: 'volkov', get call() { return nato('Victor', 'Quebec'); }, get name() { return this.call; }, plane: 'su27', paint: 'winter', trick: 'brake', lives: 2, worth: 400, say: 'Let us see who turns better.' }, { id: 'kade', get call() { return nato('X-ray', 'Papa'); }, get name() { return this.call; }, plane: 'f22', paint: 'night', trick: 'ghost', lives: 1, worth: 500, say: 'You will not see me coming.' },
    { id: 'moreau', get call() { return nato('Whiskey', 'Oscar'); }, get name() { return this.call; }, plane: 'typhoon', paint: 'navy', trick: 'sniper', lives: 1, worth: 400, say: 'I have you from here already.' }, { id: 'tanaka', get call() { return nato('Yankee', 'November'); }, get name() { return this.call; }, plane: 'mig29', paint: 'gold', trick: 'swarm', lives: 1, worth: 450, say: 'My wing and I will take care of you.' },
    { id: 'brandt', get call() { return nato('Zulu', 'Mike'); }, get name() { return this.call; }, plane: 'f15', paint: 'red', trick: 'wall', lives: 3, worth: 500, say: 'Bring everything you have.' },
  ], BOSSES = [
    { id: 'leviathan', get call() { return nato('Uniform', 'Lima'); }, get name() { return this.call; }, plane: 'b52', paint: 'night', boss: true, lives: 5, worth: 1000, v: 190, escort: 2, say: 'Gunners, that one is yours.' }, { id: 'meteor', get call() { return nato('Romeo', 'Kilo'); }, get name() { return this.call; }, plane: 'b1', paint: 'red', boss: true, lives: 3, worth: 900, v: 275, escort: 1, say: 'On the run in. Try to keep up.' },
    { id: 'manta', get call() { return nato('Sierra', 'Juliett'); }, get name() { return this.call; }, plane: 'b2', paint: 'own', trick: 'ghost', boss: true, lives: 3, worth: 1000, v: 205, escort: 2, say: 'Nobody has seen us yet.' },
  ];
  const aceSay = l => l[Math.floor(Math.random() * l.length)], HEAVY = { jet: true, vMin: 120, vMax: 290, g: 2.4, acc: 5, roll: 0.5, gun: 1500, near: 900, far: 5000, spawn: 5500, size: 22 }; let aceT = 0;
  function nameIt(i, A) {
    const e = enemies[i], id = A.plane + '!' + A.id; e.body.group.visible = false; e.body = e.bodies[id] || (e.bodies[id] = makeBody(A.plane, !A.boss && A.paint === 'own')); if (FS.craft.livery && A.paint !== 'own') FS.craft.livery(e.body, A.paint); e.body.rig.repair(); e.reach = e.body.rig.dim.length() * 0.52; e.key = A.plane; e.guns = FS.arms.parts((FS.arms.of(A.plane, true) || {}).gun); e.shell = e.guns[0] || PLAIN;
    e.ace = A; e.name = A.name; e.title = A.name; e.worth = A.worth; e.lives = A.lives; e.skill = 1; e.told = !A.trick || A.trick !== 'ghost'; if (A.boss) { e.T = HEAVY; e.how = 'boss'; e.gunT = 0; e.sp = A.v; world.ground(e.p.x, e.p.z, gnd); e.p.y = Math.max(gnd.h + 1400, me.p.y + 300); e.level = e.p.y; e.f.set(me.f.x, 0, me.f.z).normalize(); e.p.set(me.p.x + e.f.x * 4200 + rnd(-900, 900), e.p.y, me.p.z + e.f.z * 4200 + rnd(-900, 900)); e.u.set(0, 1, 0); e.r.crossVectors(e.f, e.u); }
    else { e.T = Object.assign({}, PILOT.jet, { g: 8.6, roll: 3.8, vMax: 305, far: A.trick === 'sniper' ? 9500 : 5000 }); if (A.trick === 'sniper') e.msl = 3; }
    events.push([A.boss ? `${A.name}, a ${FS.flight.SPECS[A.plane][0].name}` : A.name, A.boss ? 'A giant. It takes many hits' : `An ace in the ${FS.flight.SPECS[A.plane][0].name}`]); if (FS.radio) FS.radio.say(A.call, A.say, 1.2); return e;
  }
  // Brings a named enemy: id, or a random ace. Friends come with it
  function sendAce(id) {
    const A = id ? ACES.concat(BOSSES).find(a => a.id === id) : ACES[Math.floor(Math.random() * ACES.length)]; if (!A) return null; const free = []; for (let i = 0; i < 6 && free.length < 1 + (A.escort || (A.trick === 'swarm' ? 2 : 0)); i++) if (!(enemies[i] && (enemies[i].alive || enemies[i].show))) free.push(i);
    if (!free.length) return null; free.forEach((i, k) => { spawn(i, free.length, 'hunt'); if (!k) nameIt(i, A); else { const e = enemies[i], b = enemies[free[0]]; e.p.set(b.p.x + (k & 1 ? 90 : -90), b.p.y + 25, b.p.z + 70); } }); return enemies[free[0]];
  }
  function aceFly(e, dt) {
    const A = e.ace, d = e.p.distanceTo(me.p); e.trick = (e.trick === undefined ? 4 : e.trick) - dt;
    if (A.trick === 'wall') { let near = 1e9; for (const m of ms) if (m.on && m.target === e) near = Math.min(near, m.p.distanceTo(e.p)); if (near < 1500 && e.trick <= 0) { e.trick = 1.1; dropFlares(e.p, e.v, 8); } }
    if (A.trick === 'brake' && e.trick <= 0 && d < 700 && a5.subVectors(e.p, me.p).dot(me.f) > 0 && me.f.dot(e.f) > 0.6) { e.trick = 9; e.sp *= 0.45; for (let k = 0; k < 14; k++) puff(e.p.x + rnd(-3, 3), e.p.y + rnd(-1, 2), e.p.z + rnd(-3, 3), e.v.x * 0.5, 2, e.v.z * 0.5, 0.7, 2, 9, 0.95, 0.96, 1, 0.5); if (FS.radio) FS.radio.say(A.call, 'Surprise.', 0.1); }
  }
  // A giant: flies on its way in a wide bend, its gunners fire at whoever comes close
  function bossFly(e, dt) {
    if (e.body.rig.tick(dt)) judge(e); if (!e.alive) return; const A = e.ace, d = e.p.distanceTo(me.p); e.bend = (e.bend || 0) + dt; const h = Math.atan2(e.f.x, -e.f.z) + 0.018 * dt * Math.sin(e.bend * 0.05) * 3; world.ground(e.p.x + e.f.x * 2500, e.p.z + e.f.z * 2500, gnd); e.level = Math.max(e.level, gnd.h + 700);
    e.f.set(Math.sin(h), clamp((e.level - e.p.y) / 1200, -0.12, 0.2), -Math.cos(h)).normalize(); e.u.set(0, 1, 0).addScaledVector(e.f, -e.f.y).normalize(); e.r.crossVectors(e.f, e.u).normalize(); e.sp += (A.v - e.sp) * Math.min(1, dt * 0.3); e.v.copy(e.f).multiplyScalar(e.sp); e.p.addScaledVector(e.v, dt); mt.makeBasis(e.r, e.u, a4.copy(e.f).negate()); e.q.setFromRotationMatrix(mt); e.pull = 0; e.rollIn = 0;
    if (me.alive && !peace && d < 1500 && (e.gunT -= dt) <= 0) { e.gunT = e.burst2 > 0 ? 0.09 : rnd(0.9, 2); if (!(e.burst2 > 0)) e.burst2 = 9; else e.burst2--; a3.copy(e.p).addScaledVector(e.f, -e.reach * 0.6); const t = d / 900; a1.copy(me.p).addScaledVector(me.v, t).addScaledVector(e.v, -t).sub(a3).normalize(); a1.x += gauss() * 0.02; a1.y += gauss() * 0.02; a1.z += gauss() * 0.02; bullet(a3, a1.normalize(), e.v, 2, 0.006, 0, null); if (e.burst2 % 3 === 0) FS.sound.shots(d, 20); }
    if (e.body.rig.broken && (e.smoke -= dt) <= 0) { e.smoke = 0.05; puff(e.p.x, e.p.y, e.p.z, 0, 1, 0, 2.4, 4, 9, 0.12, 0.12, 0.12, 0.5); }
  }
  function spawn(i, n, how) {
    if (enemies[i] && enemies[i].peer) return;
    // Warbirds and small planes meet only warbirds and armed small planes; everybody else meets jets, never those two
    const light = kind === 'prop' || kind === 'war', L = FS.hangar.LIGHT, pick2 = light ? L[Math.floor(Math.random() * L.length)] : '', T = !light ? PILOT.jet : FS.hangar.WAR.includes(pick2) ? kind === 'prop' ? Object.assign({}, PILOT.war, { vMax: 105, g: 5 }) : PILOT.war : PILOT.prop, e = enemies[i] || (enemies[i] = blankFoe());
    const pool = foePool || FS.hangar.FOES, name = light ? pick2 : pool[Math.floor(Math.random() * pool.length)], id = name + (how === 'pass' ? '' : '!');
    if (e.body) e.body.group.visible = false;
    e.body = e.bodies[id] || (e.bodies[id] = makeBody(name, how !== 'pass')); e.body.rig.repair(); e.reach = e.body.rig.dim.length() * 0.52; e.q = e.q || new THREE.Quaternion();
    e.guns = FS.arms.parts((FS.arms.of(name, true) || {}).gun); e.shell = e.guns[0] || PLAIN; e.key = name;
    e.byMe = e.told = false; e.ace = null; e.title = ''; e.worth = 0; e.lives = 0; e.trick = 4; e.roll = 0; e.T = T; e.how = how; e.name = FS.flight.SPECS[name] ? FS.flight.SPECS[name][0].name : 'plane';
    const ang = Math.atan2(me.f.x, me.f.z) + (i - (n - 1) / 2) * 0.35 + rnd(-0.2, 0.2), d = T.spawn * rnd(0.9, 1.15);
    e.p.set(me.p.x + Math.sin(ang) * d, 0, me.p.z + Math.cos(ang) * d);
    world.ground(e.p.x, e.p.z, gnd);
    e.p.y = Math.max(gnd.h + (T.jet ? 700 : 350), me.p.y + rnd(-150, 350));
    if (how === 'pass') e.way.set(me.p.x + me.v.x * 14 + rnd(-250, 250), me.p.y + rnd(30, 140), me.p.z + me.v.z * 14 + rnd(-250, 250));
    e.f.set(me.p.x - e.p.x, 0, me.p.z - e.p.z).normalize(); e.u.set(0, 1, 0); e.r.crossVectors(e.f, e.u);
    e.sp = T.vMax * 0.75; e.v.copy(e.f).multiplyScalar(e.sp);
    e.alive = true; e.open = undefined; e.eyeT = 0; e.missed = false; e.fall = 0; e.heat = 0; e.hot = false; e.mind = 'attack'; e.mindT = 0; e.gun = 0; e.msl = rnd(7, 13); e.flare = 0; e.size = T.size; e.turn = Math.random() < 0.5 ? -1 : 1; e.show = true;
    e.skill = how ? (kind !== 'prop' ? 0.6 : 0.3) : clamp(0.35 + wave * 0.1, 0.4, 1); e.climb = 0; e.look = Math.random() * 0.2; e.smoke = 0; e.pull = 1; e.rollIn = 0;
  }
  // Muzzle flash: a glow that belongs to the plane, one for each muzzle, on for a moment after every shot
  const glares = [];
  function muzzle(group, at, big) {
    if (!group || !FS.craft.flare) return; const all = group.userData.muzzles || (group.userData.muzzles = new Map()), k = at.join(); let g = all.get(k);
    if (!g) { g = { s: FS.craft.flare(group), t: 0 }; g.s.at(at[0], at[1], at[2] - 0.03); all.set(k, g); glares.push(g); }
    g.t = 0.05; g.s.fire(big);
  }
  // An enemy fires from the muzzles of its own guns, too. Its harm stays the same for every type: that part is balance, not physics
  function foeShot(e) {
    e.told = true;
    const g = e.guns, q = g.length ? g[e.burst % g.length] : null, at = q ? q.at[e.burst % q.at.length] : null;
    if (at) { boreP.fromArray(at).applyQuaternion(e.q).add(e.p); boreV.copy(e.p).addScaledVector(e.f, 420).sub(boreP).normalize(); } else { boreP.copy(e.p); boreV.copy(e.f); }
    bullet(boreP, boreV, e.v, 0, 0.016 - 0.009 * e.skill, 0, q); if (e.body) muzzle(e.body.group, at || [0, 0, -5], q ? q.mm / 20 : 1);
    if (e.burst % 3 === 0) { const d = e.p.distanceTo(me.p); if (d < 2500) FS.sound.shots(d, q ? q.mm : 20); }
  }
  function makeBody(name, enemy) {
    const b = name === 'lite' ? FS.plane.lite() : FS.craft.body(name, enemy);
    if (enemy && FS.craft.podsFor && FS.flight.SPECS[name] && !FS.arms.PLANES[name]) FS.craft.podsFor(b, name);          // a small plane shows its guns
    if (b.props) for (const q of b.props) q.update(2400, 0, false);
    b.group.visible = false; scene.add(b.group);
    b.rig = FS.damage.rig(b.group, b.rigInfo());
    return b;
  }
  // Raiders of the anti-air mode: in over the target, bombs off, out, and round again if they have another run
  function raid(e, dt) {
    const u = e.goal, dx = u.x - e.p.x, dz = u.z - e.p.z, d = Math.hypot(dx, dz), R = e.plan; e.mind = 'raid'; e.mindT = 9;
    if (e.leg === 'in') {
      const high = e.p.y - u.y, fall = Math.sqrt(Math.max(1, high) * 2 / G), reach = Math.hypot(e.v.x, e.v.z) * fall;
      e.want.set(dx, d > 2600 ? (e.level - e.p.y) * 1.4 : (u.y + Math.max(230, e.level - u.y - 160) - e.p.y) * 1.2, dz); e.want.normalize();
      if (e.left > 0 && d < reach + 25 && (e.drop -= dt) <= 0) { e.drop = 0.22; e.left--; const b = bombs.find(x => !x.on); if (b) { b.on = true; b.t = 0; b.now = b.guided = false; b.foe = true; b.no = -1; b.name = 'bomb'; b.k = 'bomb'; b.kg = 227; b.target = null; b.p.copy(e.p).addScaledVector(e.u, -1.6); b.v.copy(e.v); b.v.y -= 2; } }
      if (e.left <= 0 || d < 120) { e.leg = 'out'; e.runs--; e.away = e.turn * rnd(0.3, 0.9); }
    } else {
      e.want.copy(e.f).setY(0).normalize().addScaledVector(e.r, e.away * Math.max(0, 1 - d / 3500)); e.want.y = clamp((e.level + 250 - e.p.y) / 900, -0.2, 0.35); e.want.normalize();
      if (d > 6500) { if (e.runs > 0 && !e.home2) { e.leg = 'in'; e.left = R.bombs; e.drop = 0; } else if (d > 9500) { e.alive = false; e.show = false; if (target === e) { target = null; lock = 0; } } }
    }
    return R.speed;
  }
  function think(e, dt, T) {
    const toMe = a1.subVectors(me.p, e.p), dist = toMe.length() || 1, off = toMe.dot(e.f) / dist;     // 1 = straight ahead
    let chased = 1e9;
    for (const m of ms) if (m.on && m.target === e) chased = Math.min(chased, m.p.distanceTo(e.p));
    e.mindT -= dt; e.flare -= dt;
    if (chased < 1400 && e.flare <= 0) { e.flare = 3.5; if (Math.random() < 0.35 + 0.4 * e.skill) dropFlares(e.p, e.v, 3); }
    if (chased < 2600) { if (e.mind !== 'dodge') e.turn = Math.random() < 0.5 ? -1 : 1; e.mind = 'dodge'; e.mindT = 0.5; }
    else if (e.mindT <= 0) {
      const onTail = dist < T.gun * 1.3 && -toMe.dot(me.f) / dist > 0.93 && off < 0;
      if (!me.alive) { e.mind = 'extend'; e.mindT = 4; }
      else if (dist < T.near * 0.28 && off > 0.3) { e.mind = 'extend'; e.mindT = rnd(2, 3.5); e.turn = Math.random() < 0.5 ? -1 : 1; } // too close: fly past
      else if (onTail && Math.random() < 0.5 + 0.4 * e.skill) { e.mind = 'break'; e.mindT = rnd(1.5, 3.5); e.turn = Math.random() < 0.5 ? -1 : 1; }
      else { e.mind = 'attack'; e.mindT = 0.3; }
    }
    let speed = T.vMax * (0.8 + 0.15 * e.skill);
    if (e.how === 'raid') { speed = raid(e, dt); return { dist, off, speed }; }
    if (e.how === 'pass') {
      if (e.way.distanceTo(e.p) > 700 && e.mind !== 'leave') { e.want.subVectors(e.way, e.p); e.mindT = 9; }
      else { e.mind = 'leave'; e.mindT = 9; e.want.copy(e.f).multiplyScalar(1000).addScaledVector(e.r, e.turn * 200); e.want.y = 180; }
      if (dist > 9000) { e.alive = false; e.show = false; }
    } else if (e.mind === 'attack') {
      const lead = dist < T.near * 1.6 ? dist / (e.shell || PLAIN).v : dist / (e.sp + 60) * 0.35;
      e.want.copy(me.p).addScaledVector(me.v, lead);
      if (dist < T.gun * 1.5) e.want.addScaledVector(e.v, -dist / (e.shell || PLAIN).v);                                // its own speed carries the bullets too
      e.want.sub(e.p);
      if (dist < T.near) speed = clamp(me.v.length() * 1.02, T.vMin * 1.1, T.vMax);
    } else if (e.mind === 'extend') {
      e.want.copy(e.f).multiplyScalar(1000).addScaledVector(e.r, e.turn * 250); e.want.y += 150;
    } else {                                                                                           // break or dodge: hard turn across the threat
      e.want.crossVectors(e.f, UP).multiplyScalar(e.turn * 1000).addScaledVector(e.f, 350);
      e.want.y += Math.sin(clock * 0.9 + e.turn) * 350;
    }
    e.want.normalize();
    // the ground comes first
    if ((e.look -= dt) <= 0) {
      e.look = 0.15; e.climb = 0;
      const low = T.jet ? 160 : 70;
      for (const s of [1.5, 3.5, 6]) {
        world.ground(e.p.x + e.v.x * s, e.p.z + e.v.z * s, gnd);
        const room = e.p.y + e.v.y * s - gnd.h;
        if (room < low) e.climb = Math.max(e.climb, clamp((low - room) / low, 0.25, 1));
      }
    }
    if (e.climb > 0) { e.want.y = 0; e.want.normalize().multiplyScalar(1 - 0.5 * e.climb); e.want.y = 0.25 + 0.7 * e.climb; e.want.normalize(); }
    else if (e.p.y > 6000) { e.want.y = Math.min(e.want.y, -0.1); e.want.normalize(); }
    return { dist, off, speed };
  }
  function flyEnemy(e, dt, T) {
    if (e.peer) { peerFly(e, dt); return; } if (e.how === 'boss') { bossFly(e, dt); return; } if (e.ace) aceFly(e, dt);
    if (e.roll > 0) { roll(e, dt); return; }
    if (e.body.rig.tick(dt)) judge(e);
    if (!e.alive) return;
    const s = think(e, dt, T), D = e.body.rig.state;
    // wanted sideways pull, in m/s2, plus holding itself up
    const ang = Math.acos(clamp(e.f.dot(e.want), -1, 1));
    a2.copy(e.want).addScaledVector(e.f, -e.f.dot(e.want));
    if (a2.lengthSq() < 1e-6) a2.copy(e.u);
    const gMax = T.g * (0.7 + 0.3 * e.skill) * clamp(e.sp / (T.vMin * 1.5), 0.3, 1) * D.lift * D.pitch;
    a2.normalize().multiplyScalar(Math.min(ang * 1.6 * e.sp, gMax * G)); a2.y += G;
    a2.addScaledVector(e.f, -a2.dot(e.f));
    const load = Math.min(a2.length(), gMax * G), rollErr = Math.atan2(a2.dot(e.r), a2.dot(e.u));     // + = lift must go right
    const rate = clamp(rollErr * 4, -T.roll * D.roll, T.roll * D.roll) - clamp(D.x * 0.25, -1, 1), da = rate * dt;
    a3.copy(e.u).multiplyScalar(Math.cos(da)).addScaledVector(e.r, Math.sin(da)); e.u.copy(a3);
    const lift = load * Math.max(0.05, Math.cos(rollErr));
    e.pull += (clamp(lift / (gMax * G), 0, 1) - e.pull) * Math.min(1, dt * 5); e.rollIn += (rate / T.roll - e.rollIn) * Math.min(1, dt * 6);
    e.f.addScaledVector(e.u, lift * dt / e.sp).addScaledVector(UP, -G * dt / e.sp).normalize();
    e.u.addScaledVector(e.f, -e.u.dot(e.f)).normalize(); e.r.crossVectors(e.f, e.u);
    e.sp += (clamp((s.speed - e.sp) * 0.6, -T.acc, T.acc) - G * e.f.y * 0.6 - Math.max(0, lift / G - 2) * 0.9) * dt;
    e.sp = clamp(e.sp, T.vMin, T.vMax * 1.15 * (0.55 + 0.45 * D.eng));
    if (e.body.rig.strain(lift / G, T.g * 1.5, e.v, null)) judge(e);
    mt.makeBasis(e.r, e.u, a4.copy(e.f).negate()); e.q.setFromRotationMatrix(mt);
    e.v.copy(e.f).multiplyScalar(e.sp); e.p.addScaledVector(e.v, dt);

    if (me.alive && !peace && e.how !== 'pass' && e.mind === 'attack' && !e.climb) {
      const aim = e.f.dot(e.want);
      e.gun -= dt; e.msl -= dt;
      const firing = s.dist < T.gun && aim > 0.997 && e.gun < 0.7 && (e.guns.length > 0 || !FS.arms.PLANES[e.key]);      // the MiG-21 PF has missiles only
      if (!warm(e, firing, dt, HOT())) e.gun = Math.max(e.gun, 0.75);
      if (firing && !e.hot) { if (e.gun <= 0) { e.gun = 0.09; e.burst = (e.burst || 0) + 1; foeShot(e); if (e.burst > 9) { e.burst = 0; e.gun = rnd(0.71, 1.6); } } }
      else if (e.gun < 0) e.gun = 0;
      if (e.msl <= 0 && T.jet && e.open !== false && (wave > 1 || e.how && e.skill > 0.5) && s.off > 0.95 && s.dist > T.near && s.dist < T.far * 0.75 * seen()) { e.msl = rnd(14, 24) - 5 * e.skill; if (launch(a4.copy(e.p).addScaledVector(e.u, -1.6), e.f, e.v, false, me, a5.copy(e.u).negate())) { lastShot.by = e; e.told = true; } }
    } else { warm(e, false, dt, 1); if (e.gun > 0) e.gun -= dt; }
    world.ground(e.p.x, e.p.z, gnd);
    if (e.p.y < gnd.h + 2) { down(e, !e.byMe && pals.some(q => q.alive && q.prey === e)); e.fall = 0.01; }
    if (e.body.rig.broken && (e.smoke -= dt) <= 0) { e.smoke = 0.05; puff(e.p.x, e.p.y, e.p.z, 0, 1, 0, 2, 2, 6, 0.12, 0.12, 0.12, 0.5); }
  }
  function fall(e, dt) {                                       // shot down: tumbles and burns until it meets the ground
    e.fall -= dt; e.v.y -= G * dt; e.v.multiplyScalar(Math.exp(-0.12 * dt)); e.p.addScaledVector(e.v, dt);
    qt.setFromAxisAngle(e.f, 4 * e.turn * dt); e.u.applyQuaternion(qt); a4.copy(e.v).normalize(); e.f.lerp(a4, dt).normalize();
    e.u.addScaledVector(e.f, -e.u.dot(e.f)).normalize(); e.r.crossVectors(e.f, e.u);
    if ((e.smoke -= dt) <= 0) { e.smoke = 0.03; puff(e.p.x, e.p.y, e.p.z, rnd(-3, 3), 2, rnd(-3, 3), 3.2, 3, 12, 0.07, 0.065, 0.06, 0.7); puff(e.p.x, e.p.y, e.p.z, 0, 0, 0, 0.3, 4, 2, 6, 2.4, 0.6, 0.8); }
    world.ground(e.p.x, e.p.z, gnd);
    if (e.p.y < gnd.h + 1 || e.fall < -14) { e.body.group.position.set(e.p.x - FS.origin.x, e.p.y, e.p.z - FS.origin.z); e.show = false; e.body.rig.shatter(b1.copy(e.v).multiplyScalar(0.45), null); boom(e.p, 1.8); if (FS.ground && e.p.y < gnd.h + 5) { FS.ground.blast(e.p.x, gnd.h + 1, e.p.z, 20, 45); FS.ground.scorch(e.p.x, e.p.z, 10); } }
  }
  const shown = { e: 0, a: 0 };
  function drawEnemies() {
    for (const L of [enemies, pals]) for (const e of L) {
      if (!e.body) continue;
      const g = e.body.group; g.visible = e.show;
      if (!e.show) continue;
      g.position.set(e.p.x - FS.origin.x, e.p.y, e.p.z - FS.origin.z);
      mt.makeBasis(e.r, e.u, a4.copy(e.f).negate()); g.quaternion.setFromRotationMatrix(mt);
      shown.e = e.pull; shown.a = e.rollIn;
      if (e.body.moving) FS.craft.pose(e.body, shown.e, shown.a, 0, 0, e.alive ? clamp((e.sp - 200) / 80, 0, 1) : 0, clock);
    }
  }

  // ---------- the player's weapons ----------
  const boreP = new V3(), boreV = new V3();
  let steamT = 0, shotN = 0;
  // gaze: where the pilot of the F-35 looks (unit vector from main.js), null: weapons look along the nose. Up to about 100 degrees off the nose
  let gaze = null;
  function weapons(dt, input) {
    const eye = gaze || me.f;
    const W = store(), K = W && W.left > 0 ? W.K : null, cone = K ? (arcade ? K.cone - 0.06 : K.cone) : 2, wantsGround = K && K.ground;
    if (target && !target.alive) { target = null; lock = 0; }
    // the enemy closest to the nose, holding on to the old one unless another is clearly better
    let best = null, score = 1e9;
    for (const e of enemies) if (e.alive) lookAt(e, e.p, dt);
    for (const e of enemies) if (onRadar(e)) {
      const d = a1.subVectors(e.p, me.p).length(), c = a1.dot(eye) / d, s = gaze ? c < 0.98 || a1.dot(me.f) / d < -0.2 ? 1e9 : Math.acos(Math.min(1, c)) * 5 + d / 40000 - (e === target ? 0.1 : 0) : (1 - c) * 4 + d / 9000 - (e === target ? 0.25 : 0) + (wantsGround ? 0.6 : 0);
      if (s < score) { score = s; best = e; }
    }
    // things on the ground only close to the nose, and planes win when it is even
    const reach = wantsGround ? Math.max(7000, K.far) : 7000, wide = K && K.drop ? 0.45 : 0.93;
    if (FS.ground) for (const q of FS.ground.sites) if (q.left && q.known && Math.abs(q.x - me.p.x) < reach && Math.abs(q.z - me.p.z) < reach) { lookAt(q, b2.set(q.x, q.y + 12, q.z), dt); if (q.open !== false) for (const u of q.units) if (u.alive) {
      const d = a1.subVectors(u.p, me.p).length(), c = a1.dot(eye) / d; if (c < (gaze ? 0.98 : wide) || d > reach || gaze && a1.dot(me.f) / d < -0.2) continue;
      const s = Math.acos(Math.min(1, c)) * (gaze ? 5 : K && K.drop ? 0.4 : 1.5) + d / (gaze ? 40000 : 9000) + (K && !wantsGround ? 0.35 : 0) + (AIR[u.k] || u.k === 'radar' ? 0.02 : 0.032) - (u === target ? 0.02 : 0);
      if (s < score) { score = s; best = u; }
    } }
    const keep = me.cob && target && target.alive && lock > 0;          // in the cobra the nose looks anywhere: the lock stays on what it had
    if (best !== target && !keep) { target = best; lock = 0; }
    if (K && K.far && target && (target.ground ? K.ground : K.air)) {
      const d = a1.subVectors(target.p, me.p).length(), c = a1.dot(K.drop ? me.f : eye) / d, before = lock;
      if (d < K.far * (arcade ? 1.2 : 1) && c > (gaze && !K.drop ? 0.97 : cone) || keep) lock = Math.min(1, lock + dt / (K.lock * (arcade ? 0.45 : 1))); else lock = Math.max(0, lock - dt * 2);
      if (lock >= 1 && before < 1) FS.sound.beep(1500, 0.18);
      else if (lock > 0 && lock < 1 && Math.floor(lock * 5) !== Math.floor(before * 5)) FS.sound.beep(900, 0.05);
    } else lock = 0;

    shotT -= dt; flareT -= dt; if (queue.length && (queue.t -= dt) <= 0) { queue.t = 0.09; throwOff(); }
    const wasHot = me.hot, gun = plan && plan.gun, shoots = input.gun && gun && rounds > 0 && !gunOff, cool = warm(me, shoots && !me.hot, dt, gun && gun.cool ? gun.cool * (arcade ? 1.6 : 1) : HOT());
    emptyT -= dt; if (input.gun && !shoots && emptyT <= 0) { emptyT = 4; events.push(gun ? ['Gun empty', arcade ? 'It loads up by itself' : 'Land and stop at an airport to load up'] : ['No gun', 'This plane never had one']); }
    if (me.hot && !wasHot) { events.push(['Gun too hot', 'Let it cool down']); FS.sound.steam(); }
    if (me.hot && (steamT -= dt) <= 0) { steamT = 0.07; a4.fromArray(gun ? gun.at[0] : [0, 0, -6]).applyQuaternion(me.q).add(me.p); puff(a4.x, a4.y, a4.z, me.v.x * 0.8 + rnd(-2, 2), me.v.y * 0.8 + 3, me.v.z * 0.8 + rnd(-2, 2), 0.5, 0.35, 1.6, 0.85, 0.87, 0.9, 0.4 * me.heat); }
    const fires = shoots && cool; me.fires = fires;
    if (fires) { if (target) leadPoint(target, a2); a5.copy(me.p).addScaledVector(me.f, 420); }
    for (const b of barrels) {
      const q = b.q, spin = q.spin || 0; b.spin = spin ? clamp(b.spin + (fires ? dt / spin : -dt / 0.6), 0, 1) : 1;
      if (!fires || b.left <= 0 || b.dead) { b.due = Math.min(1, b.due + dt * q.rate); continue; }
      const rate = q.rate * (0.3 + 0.7 * b.spin); b.due += dt * rate; let shots = 0;
      for (; b.due >= 1 && b.left > 0 && shots < 9; shots++) {                                        // every single round, also several between two frames
        b.due -= 1; if (!arcade) b.left--;
        b.turn = (b.turn + 1) % q.at.length; boreP.fromArray(q.at[b.turn]).applyQuaternion(me.q).add(me.p);       // the barrels fire in turn, each from its own place
        a4.copy(a5).sub(boreP).normalize(); boreV.copy(a4);
        if (target) { a3.copy(a2).sub(boreP).normalize(); if (a3.dot(a4) > (arcade ? 0.9988 : 0.99985)) boreV.copy(a3); }     // gentle help when the aim is nearly right
        const off = Math.min(b.due / rate, dt), bright = b.n++ % Math.max(1, Math.round(q.rate * 0.009 / Math.min(2, q.at.length))) === 0;       // a bright round every 0.03 s: dashes with air between them, no solid beam
        const i = bullet(a3.copy(boreP).addScaledVector(boreV, q.v * off), boreV, me.v, 1, q.mm < 15 ? 0.003 : 0.0022, 0, q, bright);
        bn[i] = 2;           // only the newest of this picture
                       // stays tied to its muzzle for its first moments
        bt[i] = off * q.v / Math.max(1, Math.hypot(bv[i * 3], bv[i * 3 + 1], bv[i * 3 + 2]));
      }
      if (b.due > 1) b.due = 1;
      if (shots) {
        const big = q.mm / 20; muzzle(me.body, q.at[b.turn], big);                 // flash and a little smoke at the muzzle
        flash(boreP.x, boreP.y, boreP.z, 700 * big * (0.35 + 0.65 * (FS.sky.night || 0)) * (0.6 + 0.4 * Math.random()), 26);       // it lights up the plane and the ground beside it
        if (shotN % 3 === 0) puff(boreP.x + me.f.x * 0.6, boreP.y + me.f.y * 0.6, boreP.z + me.f.z * 0.6, me.v.x + me.f.x * 70 + rnd(-16, 16), me.v.y + me.f.y * 70 + rnd(-16, 16), me.v.z + me.f.z * 70 + rnd(-16, 16), rnd(0.06, 0.16), 0.05 * big, -0.05, 9, 5, 1.6, 1);        // sparks
        if (++shotN % 2 === 0) puff(boreP.x, boreP.y, boreP.z, me.v.x * 0.8, me.v.y * 0.8, me.v.z * 0.8, 0.5, 0.35 * big, 1.8 * big, 0.72, 0.71, 0.69, 0.3);
      }
      FS.sound.gun(q.mm, q.rate, b.spin);
    }
    if (fires) count();
    if (K && K.drop && !me.landed) { const s = store(); if (s && s.left) { rackOf(s, dropP, dropV); fallS = fallTo(dropP, dropV, hitAt); fallAt = fallS ? hitAt : null; } else fallAt = null; } else fallAt = null;
    if (input.missile && shotT <= 0 && !K) { shotT = 1.5; events.push(stores.length ? ['Nothing left', arcade && !shed ? 'New ones are on the way' : 'Land and stop at an airport to load up'] : ['No missiles', plan && plan.jam ? 'It was a spy plane: speed, height and the jammer (X)' : 'This plane has guns only']); }
    else if (input.missile && shotT <= 0 && K.drop) { shotT = 0.45; if (release(W)) { W.left--; } }
    else if (input.missile && shotT <= 0) {
      shotT = arcade ? 0.35 : 0.7;
      a4.set(0, -1, 0).applyQuaternion(me.q);
      if (arms) a3.copy(arms.at(slotOf(W, W.left - 1))).applyQuaternion(me.q).add(me.p); else a3.copy(me.p).addScaledVector(a4, 1.5);
      if (launch(a3, me.f, me.v, true, lock >= 1 ? target : null, me.turret ? null : a4, null, null, K)) { W.left--; lastShot.wide = (!!gaze || me.cob) && lock >= 1; }
    }
    jamT -= dt; jamWait -= dt;
    if (input.flare && plan && plan.jam && jamWait <= 0) { jamT = 7; jamWait = 13; FS.sound.beep(1900, 0.35); events.push(['Jamming', 'Their radars see noise for seven seconds']); }
    if (jamT > 0) for (const m of ms) if (m.on && m.target === me && Math.random() < dt * 1.6) m.target = null;
    if (input.flare && flareT <= 0 && flares > 0) { flareT = 0.6; flares -= 2; dropFlares(me.p, me.v, 4); FS.sound.flare(); if (FS.net) FS.net.flare(); }
    if (arcade) {
      if (!shed && plan && plan.flares !== 0 && (flareWait -= dt) <= 0) { flareWait = 1.5; flares = Math.min(30, flares + 1); }          // flares come back fast, weapons slowly
      if (!bare && !shed && (reload -= dt) <= 0) { reload = 8; const s = stores.find(s => s.left < room(s) && s.k !== 'nuke'), n = stores.find(s => s.left < room(s) && s.k === 'nuke'); if (s) s.left++; if (n && ++slowT >= 10) { slowT = 0; n.left++; } }
    }
  }
  // Where to point the nose so that the bullets meet the enemy
  function leadPoint(e, out) {
    a5.subVectors(e.v, me.v);
    const b = barrels.find(b => b.left > 0), V = b ? b.q.v : BV, K = b ? b.q.drag : BDRAG; let t = e.p.distanceTo(me.p) / V;    // the biggest gun that still has shells
    for (let i = 0; i < 3; i++) { const d = out.copy(e.p).addScaledVector(a5, t).distanceTo(me.p), k = clamp(d * K / V, 0, 0.9); t = -Math.log(1 - k) / K; }
    out.y += 0.5 * G * t * t * (1 - 0.3 * K * t);                       // aim above it: the shells drop on the way
    return out;
  }

  // ---------- anti-air ----------
  const radarOf = s => { for (const u of s.units) if (u.k === 'radar' && u.alive) return u; return null; };
  function clearView(x, y, z) {                               // no hill between this point and the player?
    const dx = me.p.x - x, dy = me.p.y - y, dz = me.p.z - z, n = Math.min(45, Math.ceil(Math.hypot(dx, dz) / 170));
    for (let i = 1; i < n; i++) { const t = i / n, h = y + dy * t; if (h > 2100) return true; if (world.H(x + dx * t, z + dz * t) > h) return false; }
    return true;
  }
  function antiAir(dt, S) {
    threat = ''; let flying = 0, looked = false;
    for (const m of ms) if (m.on && m.type) flying++;
    for (const s of FS.ground.sites) {
      const e = s.eyes || (s.eyes = { gun: 0, short: 0, long: 0, sight: false, look: Math.random() * 0.4, wait: 3, v: new V3() }), dx = me.p.x - s.x, dz = me.p.z - s.z, d = Math.hypot(dx, dz);
      if (s.base && (custom || s.fallen)) continue;          // a base that has fallen gives up; missions have their own anti-air
      if (!s.left || d > 12500 || !s.range) { e.gun = e.short = e.long = 0; e.sight = false; continue; }
      if ((e.look -= dt) <= 0 && !looked) { looked = true; e.look = 0.4; e.sight = clearView(s.x, s.y + 9, s.z); }    // one look per frame
      e.v.lerp(me.v, Math.min(1, dt * 1.3));                  // guns follow a turning target late
      const up = me.p.y - s.y;
      for (const k in AIR) {
        const A = AIR[k]; let can = k === 'long' ? !!radarOf(s) : true, any = false; for (const u of s.units) if (u.k === k && u.alive) any = true;
        if (!any) { e[k] = 0; continue; }
        const hide = k === 'gun' ? 1 : seen() * (jamT > 0 ? 0.35 : 1), slow = (plan && plan.jam && k !== 'gun' ? 2 : 1) * (seen() < 1 && k !== 'gun' ? 2.4 : 1);      // stealth and jamming
        const sees = can && e.sight && d < A.range * hide && up < A.top && (S.agl > A.low * (0.35 + 0.65 * d / A.range));
        e[k] = clamp(e[k] + (sees ? dt / (A.lock * slow * (arcade ? 1.7 : 1)) : -dt / 3.5), 0, 1);
        if (e[k] <= 0) continue;
        if (k === 'gun') guns(s, e, dt, sees && e.gun >= 1);
        else {
          if (sees && e[k] > 0.12 && !threat) threat = `${s.known ? s.name : 'Unknown radar'} tracks you: ${k === 'long' ? 'get low' : 'stay low, turn away'}`;
          if (sees && e[k] >= 1 && (e.wait -= dt) <= 0 && d > A.near && flying < (arcade ? 1 : 3)) { if (shootAt(s, k, A, d, up)) { e.wait = A.wait * rnd(0.9, 1.2) * (arcade ? 1.6 : 1); flying++; } else e.wait = 3; }
        }
      }
    }
    if (incoming < 1e8) threat = '';                          // the missile warning says more
    if (threat && (threatT -= dt) <= 0) { threatT = 0.9; FS.sound.beep(520, 0.07); }
  }
  function shootAt(s, k, A, d, up) {
    let best = null; for (const u of s.units) if (u.k === k && u.alive && u.shots < A.load && (!best || u.shots < best.shots)) best = u;
    if (!best) { for (const u of s.units) if (u.k === k) u.shots = 0; s.eyes.wait = 40; return false; }          // reloading
    a4.copy(me.p).addScaledVector(me.v, clamp(d / 700, 1, 9)).sub(best.p).normalize(); a4.y = Math.max(a4.y + 0.12, 0.3); a4.normalize();
    a3.copy(best.p); a3.y += 3; b1.set(0, 0, 0);
    if (!launch(a3, a4, b1, false, me, null, A, s)) return false;
    reveal(s); best.shots++;          // whoever shoots at you gives itself away
    for (let i = 0; i < 9; i++) puff(a3.x + rnd(-3, 3), a3.y - 2, a3.z + rnd(-3, 3), rnd(-9, 9), rnd(0, 4), rnd(-9, 9), rnd(1.5, 3.5), 3, 12, 0.62, 0.58, 0.52, 0.6);
    const rel = ((Math.atan2(best.p.x - me.p.x, -(best.p.z - me.p.z)) - Math.atan2(me.f.x, -me.f.z)) * 6 / Math.PI + 24) % 12, h = Math.round(rel) || 12;
    events.push(['Missile launch', `${s.name}, ${h} o'clock, ${(d / 1000).toFixed(1)} km`]); FS.sound.alarm(); return true;
  }
  function guns(s, e, dt, fire) {
    for (const u of s.units) {
      if (u.k !== 'gun' || !u.alive) continue;
      const d = u.p.distanceTo(me.p); let t = 0;
      for (let i = 0; i < 4; i++) t = -Math.log(1 - clamp(a1.copy(me.p).addScaledVector(e.v, t).distanceTo(u.p) * AADRAG / BV, 0, 0.9)) / AADRAG;
      a1.copy(me.p).addScaledVector(e.v, t).sub(u.p); a1.y += 0.5 * G * t * t; const want = Math.atan2(a1.z, a1.x), turn = ((want - u.aim) % 6.2832 + 9.4248) % 6.2832 - 3.1416; u.aim += clamp(turn, -1.6 * dt, 1.6 * dt);
      const ready = fire && d < AIR.gun.range && Math.abs(turn) < 0.12; u.wait -= dt;
      const firing = ready && u.burst > 0; if (!warm(u, firing, dt, HOT() * 0.6) && u.burst > 0) u.burst = 0;
      if (!ready || u.wait > 0) continue;
      if (u.burst <= 0) { if (u.hot) continue; u.burst = 10; u.ex = gauss() * (arcade ? 0.034 : 0.024); u.ey = gauss() * (arcade ? 0.034 : 0.024); }        // each burst has its own error of aim
      reveal(s); u.wait = 0.1; if (--u.burst <= 0) u.wait = rnd(1.8, 4) * (arcade ? 1.7 : 1);
      a1.normalize(); a2.crossVectors(a1, UP).normalize(); a1.addScaledVector(a2, u.ex); a1.y += u.ey; a1.normalize(); a3.copy(u.p).addScaledVector(a1, 4); a3.y += 1; b1.set(0, 0, 0);
      bullet(a3, a1, b1, u.burst & 1 ? 3 : 2, 0.004, u.burst & 1 ? t * rnd(0.97, 1.03) : Math.min(4.5, t + 1)); puff(a3.x, a3.y, a3.z, 0, 0, 0, 0.06, 2.4, 1, 8, 5, 2, 1);
      if (d < 3000 && (u.burst & 1)) FS.sound.flak(0.7, d);
    }
  }
  const gauss = () => Math.random() + Math.random() + Math.random() - 1.5;

  // ---------- rounds ----------
  // ---------- the air war in free flight: enemy fighters start from enemy air bases, as long as those still have hangars ----------
  // on: at work, t of need seconds; out: how far the crew has come out of its truck, for the picture (ground.js)
  // dry: the flight begins with little fuel, the crew fills the tanks. fuel: they are at it
  let bare = false, dry = false; const DRY = 0.3, FILL = 11, crew = { each: 1, next: 0, on: false, t: 0, need: 1, out: 0 };
  let patrolT = 20, e2 = null; const airbase = { near: [], look: 0, list: [], call: 0, told: '' }, slots = 4;
  function reveal(s) { if (s.known) return; s.known = true; if (s.key) FS.ground.meet(String(s.key)); if (s.base === 'enemy') events.push(['Enemy base', s.name]); }
  // Which way a runway is used: into the wind, a carrier always over the bow. 1: along its direction, -1: against it
  const wayOf = a => { if (a.ship) return 1; const w = combat.shown && combat.shown.wind; return !w || w.x * a.fx + w.z * a.fz <= 0 ? 1 : -1; };
  // Nobody on the runway, and the player not about to land there?
  function clearWay(a) {
    const on = p => { const u = (p.x - a.x) * a.fx + (p.z - a.z) * a.fz, v = (p.x - a.x) * a.rx + (p.z - a.z) * a.rz; return Math.abs(u) < a.L / 2 + 120 && Math.abs(v) < a.W / 2 + 22 && p.y < a.y + 70 && p.y > a.y - 15; };
    if (me.alive) { if (on(me.p)) return false; const u = (me.p.x - a.x) * a.fx + (me.p.z - a.z) * a.fz, v = (me.p.x - a.x) * a.rx + (me.p.z - a.z) * a.rz; if (Math.abs(v) < 180 && Math.abs(u) < a.L / 2 + 3000 && me.p.y < a.y + 320 && (me.v.x * a.fx + me.v.z * a.fz) * u < 0) return false; }
    for (const L of [enemies, pals]) for (const e of L) if (e.show && on(e.p)) return false; return true;
  }
  // Puts a plane at the start of the runway, nose along it, wheels on the ground; roll() then takes it into the air
  function lineUp(e, a) { const w = wayOf(a), back = a.ship ? a.L * 0.3 : Math.min(a.L * 0.42, 700); e.p.set(a.x - a.fx * back * w, a.y + 2.1, a.z - a.fz * back * w); e.f.set(a.fx * w, 0, a.fz * w).normalize(); e.u.set(0, 1, 0); e.r.crossVectors(e.f, e.u).normalize(); e.sp = 22; e.v.copy(e.f).multiplyScalar(e.sp); e.roll = a.ship ? 48 : 24; e.pull = 0; e.rollIn = 0; }
  function roll(e, dt) {
    e.sp += e.roll * (isLight() ? 0.45 : 1) * dt; e.v.copy(e.f).multiplyScalar(e.sp); e.p.addScaledVector(e.v, dt); mt.makeBasis(e.r, e.u, a4.copy(e.f).negate()); e.q.setFromRotationMatrix(mt); if (e.sp >= (kind === 'prop' ? 42 : kind === 'war' ? 58 : 88)) { e.roll = 0; e.age = 0; }
  }
  function takeOff(b, i) {
    spawn(i, 1, 'hunt'); const e = enemies[i], a = b.port; lineUp(e, a);
    reveal(b); e.mind = 'extend'; e.mindT = 7; e.home = b; b.air.stock--; b.air.wait = rnd(22, 40);
    if (informed()) events.push([`${e.name} taking off`, `${b.known ? b.name : 'Unknown enemy base'}, ${Math.round(e.p.distanceTo(me.p) / 1000)} km away`]), FS.sound.beep(620, 0.3);
  }
  // ---------- friendly fighters: take off from friendly bases, hunt what hunts you, otherwise fly beside you ----------
  const pals = [], palSay = { t: 25, away: false };          // away: the player sent them home
  // The pilots of your wing: kept in the browser. Kills make them better shots, and who falls is replaced by a beginner
  const WING = 'flight-sim-wing', CALLS = ['Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot', 'Golf', 'Hotel', 'India', 'Tango', 'Alfa']; let crewList = null, myCall = 'Alfa';
  const rookie = l => ({ call: CALLS.filter(c => c !== myCall && !l.some(q => q.call === c))[0] || 'Bravo', kills: 0, trips: 0 });
  function wingList() { if (!crewList) { crewList = []; try { const a = JSON.parse(localStorage.getItem(WING) || '[]'); if (Array.isArray(a)) for (const q of a.slice(0, 4)) if (q && typeof q.call === 'string') crewList.push({ call: CALLS.includes(q.call) && q.call !== myCall && !crewList.some(c => c.call === q.call) ? q.call : rookie(crewList).call, kills: Math.max(0, +q.kills || 0), trips: Math.max(0, +q.trips || 0) }); } catch (e) { /* none */ } while (crewList.length < 4) crewList.push(rookie(crewList)); } return crewList; }
  const keepWing = () => { try { localStorage.setItem(WING, JSON.stringify(crewList)); } catch (e) { /* private mode */ } }, skillOf = p => p ? Math.min(1, p.kills / 12 + p.trips / 40) : 0;
  const radio = (e, t) => { if (FS.radio && e.pilot) FS.radio.say(e.pilot.call, t, 0.2); };
  function palLost(e, why) { const p = e.pilot; if (p) { radio(e, 'I am hit! Bailing out!'); const l = wingList(); l[l.indexOf(p)] = rookie(l); keepWing(); e.pilot = null; events.push([`${p.call} is down`, why]); } }
  // Beside a small plane or a warbird fly planes of its own kind, slower than jets. slow: share of a jet's speed
  const FRIENDS = ['spitfire', 'mustang', 'lightning', 'sport', 'extra', 'beaver', 'pc12'], isLight = () => kind === 'prop' || kind === 'war', slow = () => kind === 'prop' ? 0.36 : kind === 'war' ? 0.6 : 1;
  const waiting = [];                                        // friendly fighters that start as soon as the runway is free
  function palUp(s, place) {
    let e = pals.find(q => !q.alive && !q.show); if (!e) { if (pals.length >= 2) return; pals.push(e = blankFoe()); }
    const pool = (isLight() ? FRIENDS : palPool || ['f16', 'fa18', 'gripen', 'typhoon', 'f15']).filter(k => FS.craft.D[k]), name = pool[Math.floor(Math.random() * pool.length)], a = s.port; if (e.body) e.body.group.visible = false;
    e.body = e.bodies[name] || (e.bodies[name] = makeBody(name, false)); if (isLight() && !e.body.guns && !FS.arms.PLANES[name]) FS.craft.podsFor(e.body, name); e.body.rig.repair(); e.q = e.q || new THREE.Quaternion(); e.name = FS.flight.SPECS[name][0].name; e.reach = 8; e.key = name;
    lineUp(e, a); e.called = !!place; e.told = false; e.alive = e.show = true; e.age = 0; e.fall = 0; e.gun = 0; e.prey = null; e.home = s; e.order = ''; e.mark = null; e.boomT = 0; { const l = wingList(); e.pilot = l.find(p => !pals.some(q => q !== e && q.show && q.pilot === p)) || l[0]; e.pilot.trips++; keepWing(); }
    radio(e, `${e.pilot.call} here, taking off in the ${e.name}.`);
    if (informed()) events.push([`${e.name} taking off`, `Friendly, from ${s.name}`]);
  }
  let byPal = false; const pick2 = l => l[Math.floor(Math.random() * l.length)];
  function flyPals(dt) {
    let hunted = null, hd = 14000; for (const e of enemies) if (e.alive && e.how !== 'pass' && !e.peer) { const d = e.p.distanceTo(me.p); if (d < hd) { hd = d; hunted = e; } }
    const ready = !world.solo && !custom && !peace && !on && armed && me.alive && FS.ground; palSay.t -= dt * (hunted ? 3 : 1);
    if (ready && !palSay.away && palSay.t <= 0) { palSay.t = 50; for (const s of FS.ground.mates) if (Math.hypot(s.x - me.p.x, s.z - me.p.z) < 14000 && pals.filter(q => q.alive).length + waiting.length < 2) { waiting.push([s, false]); break; } }
    if (peace || custom || on || palSay.away) waiting.length = 0; else if (waiting.length && me.alive && clearWay(waiting[0][0].port)) palUp(...waiting.shift());
    pals.forEach((e, i) => {
      if (e.boomT > 0 && (e.boomT -= dt) <= 0 && e.mark && e.mark.alive) { byPal = true; const m = e.mark.p; boom(m, 1.5); FS.ground.blast(m.x, m.y, m.z, 16, 60); byPal = false; if (!e.mark.alive) radio(e, 'Target destroyed.'); }
      if (!e.show) return; if (!e.alive || peace || custom || on || e.p.distanceTo(me.p) > (palSay.away ? 6000 : e.called ? 50000 : 22000)) { e.show = e.alive = false; e.body.group.visible = false; return; }
      if (e.roll > 0) { roll(e, dt); return; }
      e.age += dt; if (e.prey && (!e.prey.alive || palSay.away)) e.prey = null; if (!e.prey && hunted && !palSay.away && e.order !== 'land' && !e.mark && (e.order !== 'cover' || hd < 6000)) { e.prey = hunted; if (e.age > 8 && clock > (palSay.said || 0)) { palSay.said = clock + 14; radio(e, `Enemy ${hunted.told ? hunted.name : 'plane'}, engaging.`); } } let want = 230;
      if (e.mark && !e.mark.alive) { e.mark = null; e.order = ''; }
      if (e.prey && e.age > 12 && e.p.distanceTo(e.prey.p) < 900 && Math.random() < dt * 0.012 * (1.15 - skillOf(e.pilot))) { boom(e.p, 1); debris(e.p.x, e.p.y, e.p.z, 9, 1.2, 30); palLost(e, `shot down by a ${e.prey.name}`); e.alive = e.show = false; e.body.group.visible = false; return; }
      if (e.age < 7) e.want.copy(e.f).setY(0.22);
      else if (palSay.away) { e.want.subVectors(e.p, me.p).setY(0).normalize(); if (e.want.lengthSq() < 0.5) e.want.copy(e.f); e.want.y = 0.12; want = 300; }           // breaks off and leaves
      else if (e.order === 'land' && e.home && e.home.port) { const h = e.home.port, d = Math.hypot(h.x - e.p.x, h.z - e.p.z); e.want.set(h.x - e.p.x, (h.y + Math.min(700, 40 + d * 0.09)) - e.p.y, h.z - e.p.z); want = d > 6000 ? 240 : 130; if (d < 1300) { radio(e, 'On the ground. Good flight.'); e.alive = e.show = false; e.body.group.visible = false; return; } }
      else if (e.mark) { const d = e.p.distanceTo(e.mark.p); e.want.subVectors(e.mark.p, e.p); if (e.pass > 0) { e.pass -= dt; e.want.copy(e.f).setY(0.3); } want = 210; const aim = e.want.clone().normalize().dot(e.f); if (d < 1500 && aim > 0.97 && !(e.pass > 0)) { e.pass = 7; if (Math.random() < 0.55 + 0.4 * skillOf(e.pilot)) { e.boomT = 1.6; radio(e, pick2(['Bombs away.', 'Rifle!'])); } else radio(e, 'Missed. Going round again.'); } }
      else if (e.prey) { const d = e.p.distanceTo(e.prey.p); e.want.copy(e.prey.p).addScaledVector(e.prey.v, d / 900).sub(e.p); want = d > 900 ? 285 : clamp(e.prey.sp * 1.03, 130, 280);
        const aim = e.want.clone().normalize().dot(e.f); e.gun -= dt; if (d < 950 && aim > 0.985 && e.gun <= 0) { e.gun = 0.07; e.burst = (e.burst || 0) + 1; { const g = FS.arms.parts((FS.arms.of(e.key, true) || {}).gun)[0], at = g ? g.at[e.burst % g.at.length] : [0, 0, -6]; boreP.fromArray(at).applyQuaternion(e.q).add(e.p); muzzle(e.body.group, at, g ? g.mm / 20 : 1); } boreV.copy(e.want).normalize(); bullet(boreP, boreV, e.v, 3, 0.01, 0.9, null); if (e.burst % 3 === 0) FS.sound.shots(e.p.distanceTo(me.p), 20); if (Math.random() < 0.014 + 0.022 * skillOf(e.pilot)) { const q = e.prey; if (e.pilot) { e.pilot.kills++; keepWing(); radio(e, pick2(['Splash one!', 'Got him!', 'He is going down.'])); } events.push([`${q.name} shot down`, `by your wingman, ${e.name}`]); e.prey = null; down(q, true); } } }
      else { a1.set(i ? -75 : 75, 12, 90).applyQuaternion(me.q); if (me.v.lengthSq() < (isLight() ? 500 : 2500)) a1.set(Math.cos(clock * 0.09 + i * 3) * 2600, 900, Math.sin(clock * 0.09 + i * 3) * 2600); e.want.copy(me.p).add(a1).addScaledVector(me.v, 2.2).sub(e.p); want = clamp(me.v.length() + (e.want.dot(e.f) - me.v.length() * 2.2) * 0.12, 110, 290); if (slow() < 1) want = clamp(me.v.length() + (e.want.dot(e.f) - me.v.length() * 2.2) * 0.12, 38, 190) / slow(); }
      want *= slow(); e.want.normalize(); world.ground(e.p.x + e.f.x * e.sp * 3, e.p.z + e.f.z * e.sp * 3, gnd); if (e.age > 5 && e.p.y + e.f.y * e.sp * 3 < gnd.h + 220) { e.want.y = Math.max(e.want.y, 0.45); e.want.normalize(); }
      const most = (isLight() ? 3.6 : 6.5) * G / e.sp * dt, ang = Math.acos(clamp(e.want.dot(e.f), -1, 1)), k = ang > 1e-4 ? Math.min(1, most / ang) : 1; a2.copy(e.f); e.f.lerp(e.want, k).normalize(); a3.subVectors(e.f, a2).divideScalar(Math.max(dt, 1e-3)).multiplyScalar(e.sp / G); a3.y += 1;
      e.u.lerp(a3.normalize(), 1 - Math.exp(-dt * 3)); e.r.crossVectors(e.f, e.u).normalize(); e.u.crossVectors(e.r, e.f).normalize(); e.sp += clamp(want - e.sp, -22 * dt, 16 * dt); e.v.copy(e.f).multiplyScalar(e.sp); e.p.addScaledVector(e.v, dt); e.pull = clamp(ang * 2, 0, 1);
    });
  }
  // News of fighters taking off or coming reaches you only near a friendly base or carrier: its radar sees them
  function informed() { for (const a of world.airportsNear(me.p.x, me.p.z, 16000, airbase.list)) if (a.ship || world.baseOf(a) === 'friend' && !FS.ground.isDown(a.id)) return true; return false; }
  const enemyBase = r => { let best = null, bd = r; for (const s of FS.ground ? FS.ground.sites : []) if (s.base === 'enemy' && !s.fallen) { const d = Math.hypot(s.x - me.p.x, s.z - me.p.z); if (d < bd) { bd = d; best = s; } } return best; };
  function airWar(dt, S) {
    for (const s of FS.ground.sites) if (s.base === 'enemy' && !s.fallen) {
      const A = s.air || (s.air = { stock: 4, wait: rnd(4, 10), fresh: 0 }), hangars = s.units.reduce((n, u) => n + (u.alive && u.k === 'shelter' ? 1 : 0), 0); A.stock = Math.min(A.stock, hangars); A.wait -= dt;
      if (A.stock < Math.min(4, hangars) && (A.fresh += dt) > 100) { A.fresh = 0; A.stock++; }                // a new crew every 100 s, never more than there are hangars
      const d = Math.hypot(s.x - me.p.x, s.z - me.p.z), wanted = airbase.call > 0 && enemyBase(1e9) === s;
      if (!(d < 13000 * Math.max(0.35, seen()) && S.agl > 60 || wanted) || A.stock < 1 || A.wait > 0 || !clearWay(s.port)) continue;
      let up = 0, free = -1; for (let i = 0; i < slots; i++) { const e = enemies[i]; if (e && e.alive && e.how !== 'pass') up++; if (free < 0 && !(e && (e.alive || e.show))) free = i; }
      if (up < (arcade ? 3 : 2) && free >= 0) { takeOff(s, free); if (wanted) airbase.call = 0; }
    }
    // Far from any base the sky is not empty either: now and then one or two fighters on patrol find you, as long as an enemy base within 60 km still stands
    if (foes) patrolT = Math.max(patrolT, 45); else if (S.agl > 120 && (patrolT -= dt) <= 0) {
      patrolT = 40; const home = world.airportsNear(me.p.x, me.p.z, 60000, []).find(a => !a.ship && world.baseOf(a) === 'enemy' && !FS.ground.isDown(a.id));
      if (home && (aceT -= 1) < 0 && Math.random() < 0.3) { aceT = 3; sendAce(Math.random() < 0.25 ? BOSSES[Math.floor(Math.random() * BOSSES.length)].id : ''); patrolT = rnd(110, 160); }
      else if (home) { const n = Math.random() < 0.55 ? 2 : 1; let up = 0; for (let i = 0; i < slots && up < n; i++) { const e = enemies[i]; if (e && (e.alive || e.show)) continue; spawn(i, n, 'hunt'); e2 = enemies[i]; e2.p.x += (e2.p.x - me.p.x) * 0.5; e2.p.z += (e2.p.z - me.p.z) * 0.5; world.ground(e2.p.x, e2.p.z, gnd); e2.p.y = Math.max(e2.p.y, gnd.h + 500); e2.home = null; up++; }
        if (up) { if (informed()) { events.push([up > 1 ? 'Enemy fighters' : 'Enemy fighter', `${Math.round(e2.p.distanceTo(me.p) / 1000)} km away, coming for you`]); FS.sound.beep(620, 0.3); } patrolT = rnd(70, 120) / Math.max(0.35, seen()); } }
    }
    airbase.call = Math.max(0, airbase.call - dt);
    for (const e of enemies) if (e.alive && e.how === 'hunt' && e.p.distanceTo(me.p) > 17000) { e.how = 'pass'; e.mind = 'leave'; e.mindT = 9; }        // too far: turns home
    // friendly warships, too: tracers and bursts round the enemy
    if (airbase.look - dt <= 0) for (const s of FS.ground.escorts) for (const e of enemies) if (e.alive && e.how !== 'pass' && Math.hypot(e.p.x - s.x, e.p.z - s.z) < s.range && e.p.y < 3500) {
      for (let k = 0; k < 2; k++) puff(e.p.x + rnd(-45, 45), e.p.y + rnd(-30, 30), e.p.z + rnd(-45, 45), 0, 2, 0, rnd(1.5, 3), 3, 6, 0.1, 0.1, 0.1, 0.7); FS.sound.flak(0.4, e.p.distanceTo(me.p)); if (Math.random() < 0.04) { events.push([`${e.name} shot down`, `by a friendly ${s.name.toLowerCase()}`]); down(e, true); }
    }
    // friendly bases shoot at enemies that come near
    if ((airbase.look -= dt) <= 0) { airbase.look = 0.45; for (const s of FS.ground.mates) for (const e of enemies) if (e.alive && e.how !== 'pass' && Math.hypot(e.p.x - s.x, e.p.z - s.z) < 4500 && e.p.y - s.y < 3500) {
      for (let k = 0; k < 3; k++) puff(e.p.x + rnd(-45, 45), e.p.y + rnd(-30, 30), e.p.z + rnd(-45, 45), 0, 2, 0, rnd(1.5, 3), 3, 6, 0.1, 0.1, 0.1, 0.7); FS.sound.flak(0.4, e.p.distanceTo(me.p));
      if (Math.random() < 0.035) { events.push([`${e.name} shot down`, `by the guns of ${s.name}`]); down(e, true); } } }
  }
  function nextWave() {
    wave++;
    const n = Math.min(4, 1 + Math.floor(wave / 2));
    for (let i = 0; i < n; i++) spawn(i, n);
    if (wave > 1) { const k = sel; fill(); sel = k; if (arcade && me.rig) me.rig.repair(); }
    events.push([`Wave ${wave}`, n === 1 ? 'One enemy ahead' : `${n} enemies ahead`]);
    FS.sound.beep(620, 0.3);
  }

  const combat = {
    enemies, events, skims, skimAll, fell: down, ACES, BOSSES, sendAce,
    sides(foes, own) { foePool = foes; palPool = own; if (foes) { const e = enemies[0] || (enemies[0] = blankFoe()); for (const k of foes) if (!e.bodies[k + '!']) e.bodies[k + '!'] = makeBody(k, true); } }, set gaze(v) { gaze = v; }, get armed() { return armed; }, get on() { return on; }, get foes() { return foes; }, set roam(v) { roam = v; }, get missiles() { return leftAll(); }, get store() { return store(); }, equip(i) { if (stores[i] && i !== sel) { sel = i; lock = 0; } }, get chosen() { return sel; }, get barrels() { return barrels; }, get mine() { let b = null; for (const m of ms) if (m.on && m.mine && (!b || m.t < b.t)) b = m; for (const m of bombs) if (m.on && (!b || m.t < b.t)) b = m; return b; }, get stores() { return stores; },
    destroy(m) { if (m.on) m.now = true; },
    // only a missile without a target listens to the pilot; bombs never do
    steers(m) { return !!(m && m.on && m.aim && m.mine && !m.target); },
    // everything of yours in the air, oldest first
    get flying() { flying.length = 0; for (const m of ms) if (m.on && m.mine) flying.push(m); for (const b of bombs) if (b.on) flying.push(b); return flying.sort((a, b) => a.no - b.no); },
    // moves the point a steered missile flies to, by so many radians right and down; it stays in front of the missile
    steer(m, dx, dy) {
      const A = m.aim, h = Math.atan2(A.x, -A.z) + dx, p = clamp(Math.asin(clamp(A.y, -1, 1)) - dy, -1.45, 1.45); A.set(Math.sin(h) * Math.cos(p), Math.sin(p), -Math.cos(h) * Math.cos(p));
      b3.copy(m.v).normalize(); const a = Math.acos(clamp(A.dot(b3), -1, 1)); if (a > 0.6) A.lerp(b3, 1 - 0.6 / a).normalize();
    }, get plan() { return plan; }, get rounds() { return Math.ceil(rounds); }, get ammo() { return barrels.length < 2 ? `gun ${Math.ceil(rounds)}` : barrels.map(b => `${b.q.mm} mm ${Math.ceil(b.left)}`).join(', '); }, get jamming() { return jamT > 0 ? jamT : 0; }, get jamReady() { return jamWait <= 0; }, get fallAt() { return fallAt; }, hangs, next() { if (leftAll()) { pick(1); FS.sound.beep(760, 0.04); } }, choose(k) { const i = stores.findIndex(s => s.k === k); if (i >= 0) { sel = i; lock = 0; } return i >= 0; }, get flares() { return flares; },
    get hp() { return health(); }, me, get wave() { return wave; }, get kills() { return kills; }, get incoming() { return incoming; }, get threat() { return threat; }, get heat() { return me.heat || 0; }, get hot() { return !!me.hot; }, get razed() { return razed; }, set flak(v) { flak = v; }, AIR, get lock() { return lock; }, get target() { return target; },

    create(sc, w) {
      scene = sc; world = w; if (FS.nuke) FS.nuke.create(sc, w);
      makeParticles(); if (FS.fx !== false && (FS.quality === 'high' || FS.quality === 'medium')) { lamp = new THREE.PointLight(0xffa860, 0, 0, 2); lamp.at = new V3(); sc.add(lamp); }
      bGeo = new THREE.InstancedBufferGeometry(); bGeo.instanceCount = BN;                         // one ribbon per shell: head, way back to its tail, half width
      bGeo.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); bGeo.setIndex([0, 1, 2, 0, 2, 3]);
      for (const [n, size] of [['iP', 3], ['iD', 3], ['iW', 1]]) bGeo.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(BN * size), size).setUsage(THREE.DynamicDrawUsage));
      bMat = new THREE.ShaderMaterial({ uniforms: { uScale: { value: 800 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: `
attribute vec3 iP, iD;
attribute float iW;
uniform float uScale;
varying vec3 vT;
void main() {
  vec3 d = mat3(modelViewMatrix) * iD, p = (modelViewMatrix * vec4(iP, 1.0)).xyz + d * position.y;
  float thin = max(iW, 0.75 * max(-p.z, 0.1) / uScale);
  vec3 s = cross(p, d); float l = length(s);
  if (iW > 0.0 && l > 1e-5) p += s / l * position.x * thin;
  vT = vec3(position.xy, max(0.4, iW / thin));
  gl_Position = iW > 0.0 ? projectionMatrix * vec4(p, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`, fragmentShader: `
varying vec3 vT;
void main() {
  float k = (1.0 - vT.x * vT.x) * (1.0 - 0.85 * vT.y) * vT.z;
  gl_FragColor = vec4(mix(vec3(6.0, 2.6, 0.7), vec3(9.0, 7.0, 4.0), k * k) * k, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` });
      const lines = new THREE.Mesh(bGeo, bMat);
      lines.frustumCulled = false; scene.add(lines);
      const m = FS.craft.missile();
      mMesh = new THREE.InstancedMesh(m.geometry, m.material, MN);
      mMesh.frustumCulled = false; scene.add(mMesh);
      mt.makeScale(0, 0, 0); for (let i = 0; i < MN; i++) mMesh.setMatrixAt(i, mt); makeFires(scene);
for (let i = 0; i < MN + NB; i++) { const o = new THREE.Mesh(FS.craft.icon('heat', ''), m.material); o.visible = false; o.frustumCulled = false; bodies[i] = o; scene.add(o); }
    },

    // o: {kind 'jet'|'prop', arcade, armed, dogfight}
    reset(o) {
      kind = o.kind; patrolT = rnd(15, 30); roamT = rnd(15, 35); foes = 0; rearmed = true; arcade = !!o.arcade; armed = !!o.armed; on = false;
      for (const e of enemies) { if (e.peer) continue; e.alive = false; e.show = false; if (e.body) e.body.group.visible = false; }
      for (const m of ms) m.on = false; for (const b of bombs) b.on = false; plan = armed ? o.plan || null : null; jamT = jamWait = 0; fallAt = null;
      for (const s of fl) s.on = false;
      bl.fill(0); pl.fill(0); for (const b of bits) b.left = 0; embers.length = 0; shake = lampI = 0; if (lamp) lamp.intensity = 0; events.length = 0;
      waiting.length = 0; crew.on = false; crew.car = crew.men = crew.leave = 0; wave = kills = 0; fill(); reload = 2; lock = 0; target = null; incoming = 1e9; hitT = 0;
      shotT = flareT = 0; me.heat = 0; me.hot = false; razed = 0; threat = ''; forced = !!o.flak; airliner = !!o.airliner;
      if (FS.ground) { FS.ground.reset(); } if (FS.nuke) FS.nuke.clear();
      custom = !!o.quiet; if (o.missiles === 0) { for (const s of stores) s.left = 0; for (const b of barrels) b.left *= 4; count(); }          // guns only: a real drum lasts five seconds, so these missions carry four
      bare = !!o.empty && armed && stores.length > 0; if (bare) { for (const s of stores) s.left = 0; if (!arcade) for (const b of barrels) b.left = 0; rearmed = false; count(); }         // the flight begins with empty racks: the ground crew loads them
      dry = !!o.empty; palSay.away = false; again = false; peace = o.fight === false && !o.dogfight; if (o.dogfight) { on = true; waveT = 1.5; }
    },
    // Fighting on or off while you fly. Off: enemies turn away, their missiles lose you, anti-air is quiet, nobody new turns up. In a mission its enemies stay, so that it can be finished, but nobody shoots
    get fight() { return !peace; },
    set fight(v) {
      if (peace === !v) return; peace = !v; if (custom) { if (peace) for (const m of ms) if (m.on && m.target === me) m.target = null; return; }
      if (peace) { again = on; on = false; for (const e of enemies) if (e.alive && e.how !== 'pass') { e.how = 'pass'; e.mind = 'leave'; e.mindT = 9; e.way.copy(e.p); } for (const m of ms) if (m.on && m.target === me) m.target = null; target = null; lock = 0; }
      else { if (again && armed) { on = true; waveT = 2; } again = false; roamT = Math.min(roamT, 8); }
    },
    get free() { return !custom; }, get drop() { return fallAt; },          // where a bomb let go now would land
    // Throws off all missiles and bombs at once: they fall and blow up below. The gun and its rounds stay (user's wish). Returns how many, or -1 when there is nothing to throw
    get shed() { return shed; }, get gunOff() { return gunOff; },
    drop() {
      if (!armed || shed) return -1; let n = 0; queue.length = 0; queue.t = 0; for (const s of stores) for (let i = 0; i < s.left; i++) { queue.push({ s }); n++; }
      if (!n) return -1; shed = true; rearmed = false; lock = 0; return n;
    },
    arm(p) { armed = true; plan = p; fill(); },              // a small plane in Normal, when the player asks for a fight
    // calls fighters from the nearest enemy base; returns its distance in metres, 0 when none is left within reach
    pals, crew, me, told, onRadar, get sitesDown() { return FS.ground ? FS.ground.sitesDown : 0; },
    scramble() { const b = enemyBase(1e9); if (!b) return 0; airbase.call = 40; if (b.air) { b.air.wait = Math.min(b.air.wait, 2); if (b.air.stock < 1) return -1; } return Math.hypot(b.x - me.p.x, b.z - me.p.z); },
    baseDown(s) { events.push(['Base destroyed', `${s.name} is out of the war: no more fighters, and you can land there`]); FS.sound.beep(980, 0.5); },
    // Calls friendly fighters from the nearest friendly air base or carrier. Returns [how many start, the place, metres away]
    // Other players: who they are, where they are, what they do
    peer(id, p, friend) {
      while (enemies.length < 8) enemies.push(blankFoe()); let e = peerOf(id); if (!e) { e = enemies.find((q, i) => i > 7 && !q.peer); if (!e) enemies.push(e = blankFoe()); } if (e.body) e.body.group.visible = false; const k = p.type + ':' + id; e.body = e.bodies[k] || (e.bodies[k] = makeBody(p.type, true)); if (FS.craft.livery && p.paint !== 'own') FS.craft.livery(e.body, p.paint);
      Object.assign(e, { peer: { id, friend }, how: friend ? 'pass' : 'peer', name: p.name, title: p.name, told: true, key: p.type, T: PILOT.jet, alive: false, show: false, lives: 0, ace: null, roll: 0, fall: 0, gun: 0, pull: 0, rollIn: 0, skill: 1, reach: e.body.rig.dim.length() * 0.52, q: e.q || new THREE.Quaternion(), net: null }); e.guns = FS.arms.parts((FS.arms.of(p.type, true) || {}).gun);
    },
    peerGone(id) { const e = peerOf(id); if (!e) return; e.alive = e.show = false; if (e.body) e.body.group.visible = false; e.peer = null; e.how = undefined; if (target === e) { target = null; lock = 0; } },
    peerState(id, p, q, v, bits) { const e = peerOf(id); if (!e) return; const fresh = !e.net || !e.show; e.net = { p, q, v, bits, age: 0 }; if (e.fall > 0 && clock < e.fall) return; e.fall = 0; if (fresh) { e.p.fromArray(p); e.q.fromArray(q).normalize(); e.v.fromArray(v); e.body.rig.repair(); } e.alive = e.show = true; },
    peerDown(id) { const e = peerOf(id); if (!e || !e.body) return; if (e.show) { boom(e.p, 1.6); drawEnemies(); e.body.rig.shatter(b1.copy(e.v).multiplyScalar(0.5), null); } e.alive = e.show = false; e.fall = clock + 2; orphans(e); if (target === e) { target = null; lock = 0; } },
    peerMissile(id, atMe, p, d, v) { const e = peerOf(id); if (launch(a3.fromArray(p), a4.fromArray(d).normalize(), b1.fromArray(v), false, atMe ? me : null, null)) { let m = null; for (const q of ms) if (q.on && (!m || q.no > m.no)) m = q; if (m) { m.ghost = true; m.by = e; } if (atMe) { events.push(['Missile launch', e ? e.name : '']); FS.sound.alarm(); } } },
    peerFlare(id) { const e = peerOf(id); if (e && e.show) dropFlares(e.p, e.v, 4); },
    hurtMe(at, r, dmg) { if (!me.rig || !me.alive) return; FS.sound.thud(); if (!at) for (const m of ms) if (m.on && m.ghost && m.target === me) { m.on = false; break; } if (at) { if (me.rig.nearest(b1.fromArray(at), b3)) me.rig.hit(b3.clone(), Math.max(r, me.rig.vs * 0.7), dmg * 0.8, me.v, me.w); return; } boom(me.p, 0.8); if (me.rig.nearest(b1.set(rnd(-1.5, 1.5), 0, rnd(-2, 3)), b3)) me.rig.hit(b3.clone(), arcade ? 1.5 : 2.4, 2.6, me.v, me.w, true); },
    set call(v) { myCall = v; if (crewList) { for (const p of crewList) if (p.call === v) p.call = rookie(crewList).call; keepWing(); } },
    // The wing as the radio sees it, and orders for it. order() returns what they attack
    wing() { return pals.filter(e => e.alive && e.show).map(e => ({ call: e.pilot ? e.pilot.call : 'Bravo', name: e.name, d: e.p.distanceTo(me.p), kills: e.pilot ? e.pilot.kills : 0, doing: e.roll > 0 ? 'taking off' : palSay.away || e.order === 'land' ? 'going home' : e.mark || e.prey ? 'attacking' : 'with you' })); },
    order(what) {
      if (what === 'away') { palSay.away = true; palSay.t = 3; waiting.length = 0; return true; } palSay.away = false; let name = '';
      for (const e of pals) if (e.alive) { e.order = what; if (what !== 'attack') { e.mark = null; e.prey = null; } else if (target && target.alive) { name = target.ground || target.told ? target.name : 'contact'; if (target.ground) { e.mark = target; e.prey = null; e.pass = 0; } else { e.prey = target; e.mark = null; } } }
      return what === 'attack' ? name.toLowerCase() : true;
    },
    summon(most, from) {
      most = most || 2;
      if (custom || peace || on || !armed || world.solo) return [-1]; const up = pals.filter(e => e.alive).length + waiting.length; palSay.away = false; if (up >= most) return [0];
      let best = null, bd = 45000; for (const a of world.airportsNear(me.p.x, me.p.z, 45000, [])) if (a.ship || world.baseOf(a) === 'friend' && !FS.ground.isDown(a.id)) { const d = Math.hypot(a.x - me.p.x, a.z - me.p.z); if (d < bd) { bd = d; best = a; } }
      if (from) { best = from; bd = Math.hypot(from.x - me.p.x, from.z - me.p.z); } if (!best) return [-2]; for (let i = up; i < most; i++) waiting.push([{ port: best, name: best.name || 'the carrier', x: best.x, z: best.z }, true]); palSay.t = 50; return [most - up, best.name || 'the carrier', bd, clearWay(best)];
    },
    // Sends the friendly fighters home, or lets them come again. Returns [away now, how many were there]
    dismiss() { palSay.away = !palSay.away; palSay.t = 3; return [palSay.away, pals.filter(e => e.alive).length]; }, get alone() { return palSay.away; },
    begin() { peace = false; if (armed && !on) { on = true; waveT = 0.5; } },

    // S = the plane's real state (not the shown one); input = {gun, missile, flare}
    update(dt, S, input, running) {
      clock += dt; tick++; for (const g of glares) if (g.t > 0) { g.t -= dt; g.s.left(Math.max(0, g.t / 0.05)); }
      me.p.set(S.p.x, S.p.y, S.p.z); me.v.set(S.v.x, S.v.y, S.v.z); me.cob = S.cob > 0; me.alive = !S.crashed; me.landed = !!S.onGround;
      me.f.set(0, 0, -1).applyQuaternion(qt.set(S.q.x, S.q.y, S.q.z, S.q.w)); me.q.copy(qt); me.w.set(S.w.x, S.w.y, S.w.z); let end = null;
      hitT -= dt;
      if (running && dt > 0) {
        let left = 0, seen = 0;
        for (const e of enemies) { if (e.alive) { flyEnemy(e, dt, e.T); } else if (e.show) fall(e, dt); if (e.alive && e.how !== 'pass') left++; if (e.show) seen++; }
        foes = left;
        { let o = null, d = 1e9; for (const e of enemies) if (e.alive) { const q = e.p.distanceTo(me.p); if (q < d) { d = q; o = e; } } FS.sound.other(d, o ? -(a5.subVectors(o.p, me.p).dot(a4.subVectors(o.v, me.v))) / Math.max(d, 1) : 0, o ? o.T.jet : true); }
        racksLeft(); if (armed && me.alive) weapons(dt, input);
        if (on && !left && me.alive) { if ((waveT -= dt) <= 0) { waveT = 5; nextWave(); } }
        // the player's plane: broken parts change how it flies at once
        if (me.rig && me.alive) {
          me.rig.tick(dt); me.rig.strain(Math.abs(S.g), (S.spec.fighter ? 12.5 : 6) * (arcade ? 1.7 : 1), me.v, me.w); S.dmg = me.rig.state;
          if (me.rig.broken && (me.rig.core < 0.4 || me.rig.cabin < 0.35)) end = S.agl > 5 ? 'Your plane broke apart' : 'Your plane was destroyed';
          // two planes in the same place
          for (const L of [enemies, pals]) for (const e of L) if (e.alive && e.show && !e.peer && e.p.distanceTo(me.p) < (e.reach + me.reach) * 0.42) {
            b1.addVectors(e.p, me.p).multiplyScalar(0.5); b2.copy(b1).sub(me.p).applyQuaternion(qi.copy(me.q).invert()); if (me.rig.nearest(b2, b3)) me.rig.hit(b3.clone(), 1.8, 3, me.v, me.w, true);
            b2.copy(b1).sub(e.p).applyQuaternion(qi.copy(e.q).invert()); if (e.body.rig.nearest(b2, b3)) e.body.rig.hit(b3.clone(), 2.6, 3, e.v, null, true); boom(b1, 0.8); if (L === pals) { palLost(e, 'hit by your plane'); e.alive = e.show = false; e.body.group.visible = false; debris(e.p.x, e.p.y, e.p.z, 9, 1.2, 30); events.push(['Collision', 'You hit a friendly jet']); } else { down(e); events.push(['Collision', 'You hit another plane']); }
          }
        }
        // armed: enemy fighters come from their bases. Unarmed: now and then a fighter comes to look
        if (roam && armed && !peace && !custom && !on && me.alive && FS.ground) airWar(dt, S);
        if (roam && !armed && !peace && !custom && !on && !seen && me.alive && S.agl > 60 && (roamT -= dt) <= 0) { roamT = rnd(60, 130); spawn(0, 1, 'pass'); events.push([`${enemies[0].name} passing by`, 'Look around']); }
        flyPals(dt);
        if (dry && me.rig) { dry = false; me.rig.tank = DRY; }
        // parked at an airport: fuel, new missiles and flares
        const field = !on && S.onGround && me.v.lengthSq() < 9 ? world.airportInCell(Math.floor(S.p.x / FS.C.CELL), Math.floor(S.p.z / FS.C.CELL)) : null, foe = field && !custom && world.baseOf(field) === 'enemy' && !FS.ground.sites.some(s => s.port === field && s.fallen);
        if (foe) { if (airbase.told !== field.id) { airbase.told = field.id; events.push(['Enemy base', 'No repairs here. Destroy its hangars and bunker first']); } }
        else if (!on && S.onGround && me.v.lengthSq() < 9) {
          // The ground crew comes with a truck, walks round the plane and works on it: repairs take longer than loading
          const hurt = me.rig && me.rig.broken, load = armed && (!rearmed || shed), miss = load ? stores.reduce((n, s) => n + s.n - s.left, 0) : 0, low = !!me.rig && me.rig.tank < 0.995; crew.fuel = low;
          if ((hurt || load || low) && world.padW(S.p.x, S.p.z) > 0.9) {
            if (!crew.on) { crew.on = true; crew.t = 0; crew.each = Math.min(1.1, 13 / Math.max(1, miss)); crew.next = 2.6; crew.need = Math.max(hurt ? 14 : 5, load ? 3.6 + miss * crew.each : 0, low ? 2.5 + (1 - me.rig.tank) * FILL : 0); events.push([hurt ? 'Repairing' : load ? low ? 'Loading and refuelling' : 'Loading' : 'Refuelling', 'The ground crew is at work. Stay here']); }
            crew.t += dt; if (hurt) crew.need = Math.max(crew.need, 14); if (low && crew.t > 2.6) me.rig.tank = Math.min(1, me.rig.tank + dt / FILL);
            // one missile or bomb after the other: it hangs on its rack as soon as it is loaded
            while (load && miss && crew.t >= crew.next) { crew.next += crew.each; const s = stores.find(s => s.left < s.n); if (!s) break; s.left++; count(); FS.sound.release(); }
            if (crew.t >= crew.need) { if (hurt) { me.rig.repair(); S.dmg = me.rig.state; } me.rig && (me.rig.tank = 1); if (load) { const was = sel; rearmed = true; bare = false; fill(); sel = was; } crew.on = false; events.push(load || hurt ? [hurt ? 'Repaired' : 'Rearmed', load ? 'Everything is loaded, the tanks are full' : 'Good as new'] : ['Refuelled', 'The tanks are full']); }
          } else crew.on = false;
        } else { crew.on = false; if (!S.onGround) rearmed = bare = false; }
        if (FS.nuke) {                                           // the pressure front reaches the player, and every enemy in its way
          const blow = FS.nuke.update(dt, me.p), n = FS.nuke.now;
          if (blow === 2) end = 'Caught by your own nuclear bomb';
          else if (blow > 0 && me.rig) { a4.subVectors(me.p, n).normalize(); S.v.x += a4.x * 28 * blow; S.v.y += 14 * blow; S.v.z += a4.z * 28 * blow; S.w.x += rnd(-0.6, 0.6) * blow; S.w.z += rnd(-1.6, 1.6) * blow; for (let i = 0; i < 3; i++) { b1.set(rnd(-0.4, 0.4) * me.rig.dim.x, 0, rnd(-0.4, 0.4) * me.rig.dim.z); if (me.rig.nearest(b1, b3)) me.rig.hit(b3.clone(), 0.9, 1.6 * blow, me.v, me.w, true); } FS.sound.crunch(); events.push(['Pressure front', blow > 0.5 ? 'That was far too close' : 'Hold on']); }
          if (n && n.t < 8) for (const e of enemies) if (e.alive) { const d = e.p.distanceTo(a4.set(n.x, n.y, n.z)); if (d < FS.nuke.front(n.t) && d < 1600) down(e); }
        }
        threat = ''; if (FS.ground && armed && me.alive && !airliner && !peace && (custom ? forced : flak)) antiAir(dt, S);
        if (lived && !me.alive) orphans(me); lived = me.alive;
        moveMissiles(dt); moveBombs(dt); moveBullets(dt); moveFlares(dt);
        if (me.rig && me.rig.broken && health() < 80 && (tick & 3) === 0) puff(me.p.x, me.p.y, me.p.z, 0, 1, 0, 1.8, 2, 6, 0.13, 0.13, 0.13, 0.5);
      }
      FS.damage.update(running ? dt : 0, puff);
      moveBits(dt); moveParticles(dt); if (lamp) { lampI = lampI > 50 ? lampI * Math.exp(-dt * lampK) : 0; lamp.intensity = lampI; lamp.position.set(lamp.at.x - FS.origin.x, lamp.at.y, lamp.at.z - FS.origin.z); }
      drawEnemies();
      return me.alive ? end : null;
    },
    // the plane the player sits in, as cells (damage.js)
    // anti-air mode: raider i starts at p, bombs goal; opts: {runs, bombs, speed}. struck(p): called for each of their bombs that lands
    struck: null, raider(i, p, goal, opts) { spawn(i, 1, 'raid'); const e = enemies[i]; e.goal = goal; e.plan = opts; e.runs = opts.runs; e.left = opts.bombs; e.drop = 0; e.leg = 'in'; e.home2 = false; e.level = p.y; e.p.set(p.x, p.y, p.z); world.ground(p.x, p.z, gnd); e.p.y = e.level = Math.max(p.y, gnd.h + 350); e.f.set(goal.x - p.x, 0, goal.z - p.z).normalize(); e.u.set(0, 1, 0); e.r.crossVectors(e.f, e.u).normalize(); e.sp = opts.speed; e.v.copy(e.f).multiplyScalar(e.sp); },
    sendHome() { for (const e of enemies) if (e.alive && e.how === 'raid') { e.leg = 'out'; e.home2 = true; } },
    use(rig, racks, group, turret) { me.turret = !!turret; me.body = group || null; arms = racks || null; me.rig = rig; me.reach = rig ? rig.dim.length() * 0.52 : 6; },
    // for missions: n fighters, how = 'hunt' | 'pass'
    // n hunters into places that are free, for the missions of free flight
    hunters(n) { let up = 0; for (let i = 0; i < Math.max(slots, 4) && up < n; i++) { const e = enemies[i]; if (!e || !e.alive && !e.show) { spawn(i, n, 'hunt'); up++; } } return up; },
    restock() { const k = sel; fill(); sel = k; if (me.rig) me.rig.repair(); },
    send(n, how) { for (let i = 0; i < n; i++) spawn(i, n, how || 'hunt'); roamT = 1e9; },
    lead(e, out) { return leadPoint(e, out); }, boom, clear,
    // top speed of a missile fired at 900 km/h, to the nearest 50 km/h
    topSpeed(K) { let v = 275; for (let t = 0; t < K.burn; t += 0.02) v += (K.push - K.drag * v * v) * 0.02; return Math.round(v * 3.6 / 50) * 50; }, debris, flash,
    // how far the picture shakes now (radians); add: a new push
    jolt(dt, add) { if (add) shake = Math.max(shake, add); shake *= Math.exp(-dt * 3.2); return shake; },
    // ground.js: one of the targets on the ground is destroyed
    lost(u) {
      if (!byPal) razed++; if (target === u) { target = null; lock = 0; }
      const s = u.site; s.known = true; if (s.key) FS.ground.meet(String(s.key));
      if (!s.boat) events.push([`${u.name} destroyed`, !s.left ? `${s.name} wiped out` : u.k === 'radar' ? 'Its launchers are blind now' : `${s.name}: ${s.left} left`]);
    },
    spark(x, y, z) { spark(b1.set(x, y, z)); }, puff,
    // builds one kind of enemy ahead of time; true while there is more to do
    warm() { const n = (kind === 'jet' ? FS.hangar.FOES : FS.hangar.LIGHT)[warmed]; if (!n) return false; const b = makeBody(n, true); const e = enemies[0] || (enemies[0] = blankFoe()); e.bodies[n + '!'] = b; warmed++; return true; },
    sweep(on) { for (const e of pals) if (e.show && on(e.p.x, e.p.z)) { world.ground(e.p.x, e.p.z, gnd); if (e.p.y < gnd.h + 40) { e.alive = e.show = false; e.roll = 0; if (e.body) e.body.group.visible = false; } } },
    heal(empty) { if (me.rig) me.rig.repair(); dry = !!empty; fill(); bare = !!empty && armed && stores.length > 0; if (bare) { for (const s of stores) s.left = 0; if (!arcade) for (const b of barrels) b.left = 0; rearmed = false; crew.on = false; count(); }          // on a runway the ground crew loads everything first
      for (const m of ms) if (m.target === me) m.on = false; },
    // White vapour off the wing tips in hard turns, smoke from the tyres at touchdown
    // tops: places on the upper side of the right wing, [x, y, z, chord] (craft.js)
    effects(dt, S, landed, tops) {
      if (dt > 0 && S.spec.jet !== false && !S.onGround) {
        const B = S.spec.B, m = S.mach || 0; qt.set(S.q.x, S.q.y, S.q.z, S.q.w);
        if (S.p.y > 7500 && S.eng > 0.3 && S.spec.jet && (trailT -= S.tas * dt) <= 0) { trailT = Math.max(14, S.tas * 0.05) / RICH; for (const x of [-0.12, 0.12]) { a4.set(x * B, 0, B * 0.6).applyQuaternion(qt); puff(S.p.x + a4.x, S.p.y + a4.y, S.p.z + a4.z, 0, 0, 0, 15, 2.2, 15, 0.95, 0.96, 0.98, 0.5 * clamp((S.p.y - 7500) / 1200, 0, 1)); } }       // contrails up high
        // the cloud of the sound barrier: only for a moment while the plane goes through it, and again only after it was clearly slower
        if (m < 0.92) machNew = true; if (machNew && m > 0.98 && m < 1.1) { machNew = false; machT = 0.7; } machT -= dt;
        if (machT > 0 && S.p.y < 7000) for (let k = 0; k < 9 * RICH; k++) { const a = Math.random() * 6.283, r = B * rnd(0.12, 0.42); a4.set(Math.cos(a) * r, Math.sin(a) * r * 0.75, B * rnd(0.08, 0.2) + r * 0.35).applyQuaternion(qt); puff(S.p.x + a4.x - S.v.x * dt, S.p.y + a4.y - S.v.y * dt, S.p.z + a4.z - S.v.z * dt, S.v.x, S.v.y, S.v.z, 0.09, B * 0.14, B * 0.1, 0.94, 0.96, 1, 0.3 * Math.min(1, machT * 3)); }
        if (m >= 1 && machWas < 1 && machWas > 0.9) { puff(S.p.x, S.p.y, S.p.z, S.v.x, S.v.y, S.v.z, 0.5, B, B * 9, 0.95, 0.97, 1, -0.5); shake = Math.max(shake, 0.02); } machWas = m;
        if (S.agl < 24 && S.tas > 65 && world.H(S.p.x, S.p.z) > 0) { world.ground(S.p.x, S.p.z, gndB); const w = gndB.water, s = 1 - S.agl / 30, c = w ? 0.9 : 0.38; for (let k = 0; k < 3 * RICH; k++) puff(S.p.x + rnd(-0.4, 0.4) * B, gndB.h + 0.5, S.p.z + rnd(-0.4, 0.4) * B, S.v.x * 0.15 + rnd(-6, 6), rnd(2, w ? 11 : 6), S.v.z * 0.15 + rnd(-6, 6), rnd(1, 2.4), 1.5, w ? 6 : 9, c, c * (w ? 1.02 : 0.9), c * (w ? 1.05 : 0.76), 0.4 * s); }       // spray off the water, dust off the land
      }
      const pull = clamp((S.g - 4) / 4, 0, 1) * clamp((S.ias - 60) / 60, 0, 1); qt.set(S.q.x, S.q.y, S.q.z, S.q.w);
      if (pull > 0.02 && dt > 0) for (const i of [1, 2]) { const h = S.spec.HULL[i]; a4.set(h.x, h.y, h.z).applyQuaternion(qt); for (let k = 0; k < 9; k++) { const b = k / 9 * dt; puff(S.p.x + a4.x - S.v.x * b, S.p.y + a4.y - S.v.y * b, S.p.z + a4.z - S.v.z * b, 0, 0, 0, 0.3, 0.35, 1.1, 0.92, 0.94, 0.97, 0.26 * pull); } }
      // Hard turn: the air over the wings gets so thin that its water turns to mist, a white cloud that rides on the wing and tears off behind it
      const mist = clamp((S.g - 3.8) / 3.2, 0, 1) * clamp((S.ias - 80) / 60, 0, 1);
      if (mist > 0.02 && dt > 0 && !S.onGround) {
        // It grows on the upper skin and rides up with the plane: at 8 g a puff that only flew straight on would fall through the wing in a moment
        const h = S.spec.HULL[2], w = Math.abs(h.x), L = tops && tops.length ? tops : [0.25, 0.45, 0.65, 0.85].map(u => [w * u, h.y + 0.05, h.z - w * (0.55 - 0.35 * u), w * (0.8 - 0.5 * u)]), many = Math.min(9, 260 * dt * RICH * (0.4 + 0.6 * mist)), n = Math.floor(many) + (Math.random() < many % 1 ? 1 : 0);
        b2.set(0, 1, 0).applyQuaternion(qt);
        for (const side of [-1, 1]) for (let k = 0; k < n; k++) {
          const q = L[Math.floor(Math.random() * L.length)], s = Math.min(1.1, q[3] * rnd(0.13, 0.2)), life = rnd(0.05, 0.11), up = S.g * 9.81 * life * 0.5 + 0.3, vx = S.v.x * 0.97 + b2.x * up, vy = S.v.y * 0.97 + b2.y * up, vz = S.v.z * 0.97 + b2.z * up;      // drawn after one more step of dt
          a4.set(side * (q[0] + rnd(-0.3, 0.3)), q[1] + s * 0.4 + 0.08, q[2] + q[3] * rnd(-0.12, 0.12)).applyQuaternion(qt);
          puff(S.p.x + a4.x - vx * dt, S.p.y + a4.y - vy * dt, S.p.z + a4.z - vz * dt, vx, vy, vz, life, s, s * 1.3, 0.93, 0.95, 0.98, 0.36 * mist);
        }
      }
      if (S.cob > 0 && S.alpha > 0.45 && S.tas > 45 && dt > 0) for (let k = 0; k < 3; k++) { const x = rnd(-0.4, 0.4) * S.spec.B; a4.set(x, 0.6, rnd(-2, 3)).applyQuaternion(qt); puff(S.p.x + a4.x, S.p.y + a4.y, S.p.z + a4.z, S.v.x * 0.55, S.v.y * 0.55, S.v.z * 0.55, 0.28, 1.6, 4, 0.93, 0.95, 0.98, 0.4); }        // cloud over the wings
      if (landed) for (const i of [1, 2]) { const w = S.spec.WHEELS[i]; a4.set(w.x, w.y, w.z).applyQuaternion(qt); for (let k = 0; k < 9; k++) puff(S.p.x + a4.x, S.p.y + a4.y + 0.2, S.p.z + a4.z, S.v.x * rnd(0.1, 0.45), rnd(0.5, 2.5), S.v.z * rnd(0.1, 0.45), rnd(0.7, 1.6), 0.6 + w.r, 3 + 6 * w.r, 0.78, 0.78, 0.8, 0.45); }
    },
    // the player's plane goes to pieces; kg and speed decide what else does
    crashAt(p, kg, speed) {
      a4.set(p.x, p.y, p.z); boom(a4, 1.6); if (!FS.ground) return;
      const k = clamp(Math.cbrt((kg || 9000) / 9000), 0.5, 3.2) * clamp((speed || 60) / 90, 0.4, 1.4); world.ground(p.x, p.z, gnd);
      FS.ground.blast(p.x, p.y, p.z, 10 + 11 * k, 22 + 40 * k); if (p.y < gnd.h + 12) { FS.ground.scorch(p.x, p.z, 5 + 5 * k); if (k > 0.4) FS.ground.crater(p.x, p.z, 1.5 + 2.4 * k); }
    },
    scale(v) { if (pts) pts.material.uniforms.uScale.value = v; if (bMat) bMat.uniforms.uScale.value = v; },

    // Radar: x right, y ahead, both -1..1
    blips(S, draw, shots) {
      const R = kind === 'jet' ? 8000 : 3500, h = S.hdg * Math.PI / 180, c = Math.cos(h), s = Math.sin(h);
      for (const e of shots ? combat.flying : enemies) if (shots || onRadar(e)) {
        const dx = e.p.x - S.p.x, dz = e.p.z - S.p.z; 
        let x = (dx * c + dz * s) / R, y = (dx * s - dz * c) / R;
        const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
        draw(x, y, shots ? e : e === target, e);
      }
    },

    // Aiming marks. project(x, y, z, out) -> out.x, out.y in pixels, out.front
    draw(g, w, h, project, S, font) {
      const o = { x: 0, y: 0, front: false }, ink = '#F2EFE6', hot = '#FF6A4D', amber = '#FFC163';
      g.lineWidth = 2; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
      const text = (s, x, y, c) => { g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 3; g.shadowOffsetY = 1; g.fillStyle = c; g.fillText(s, x, y); g.shadowColor = 'transparent'; g.shadowBlur = g.shadowOffsetY = 0; };
      for (const e of enemies) if (onRadar(e) && clear(e.p)) {
        const d = e.p.distanceTo(me.p), sel = e === target, col = sel ? (lock >= 1 ? hot : amber) : ink;
        project(e.p.x, e.p.y, e.p.z, o);
        const inside = o.front && o.x > 20 && o.x < w - 20 && o.y > 20 && o.y < h - 20;
        g.strokeStyle = col;
        if (inside) {
          const r = clamp(9000 / d, 12, 60);
          g.strokeRect(o.x - r, o.y - r, 2 * r, 2 * r);
          text(`${told(e) ? e.name : 'Unknown'} ${d < 1000 ? `${Math.round(d / 10) * 10} m` : `${(d / 1000).toFixed(1)} km`}`, o.x, o.y + r + 14, col);
          if (sel && lock > 0) { g.beginPath(); g.arc(o.x, o.y, r + 10, -Math.PI / 2, -Math.PI / 2 + lock * Math.PI * 2); g.stroke(); if (lock >= 1) text('LOCKED', o.x, o.y - r - 20, hot); }
        } else {
          let ax = o.x - w / 2, ay = o.y - h / 2; if (!o.front) { ax = -ax; ay = -ay; }
          const l = Math.hypot(ax, ay) || 1, R = Math.min(w, h) * 0.38, x = w / 2 + ax / l * R, y = h / 2 + ay / l * R, an = Math.atan2(ay, ax);
          g.save(); g.translate(x, y); g.rotate(an); g.fillStyle = col; g.beginPath(); g.moveTo(16, 0); g.lineTo(-6, -9); g.lineTo(-6, 9); g.closePath(); g.fill(); g.restore();
          if (sel) text(`${(d / 1000).toFixed(1)} km`, x - ax / l * 30, y - ay / l * 24, col);
        }
        if (sel && d < PILOT[kind].gun * 1.8) {                 // put the cross on this circle and fire
          leadPoint(e, a3); project(a3.x, a3.y, a3.z, o);
          if (o.front) { g.strokeStyle = amber; g.beginPath(); g.arc(o.x, o.y, 11, 0, 7); g.stroke(); g.fillStyle = amber; g.fillRect(o.x - 2, o.y - 2, 4, 4); }
        }
      }
      for (const s of FS.ground.escorts) { const d = Math.hypot(s.x - me.p.x, s.z - me.p.z); if (!s.known || d > CLOSE) continue; b3.set(s.x, s.y + 14, s.z); if (!clear(b3)) continue; project(b3.x, b3.y, b3.z, o); if (o.front && o.x > 0 && o.x < w && o.y > 0 && o.y < h) text(`${s.name}, friendly`, o.x, o.y - 10, '#7CC4F2'); }
      for (const e of pals) if (e.alive && clear(e.p)) { project(e.p.x, e.p.y, e.p.z, o); if (!o.front || o.x < 0 || o.x > w || o.y < 0 || o.y > h) continue; const d = e.p.distanceTo(me.p); if (!told(e)) { if (!onRadar(e)) continue; const r = clamp(9000 / d, 12, 60); g.strokeStyle = ink; g.strokeRect(o.x - r, o.y - r, 2 * r, 2 * r); text(`Unknown ${(d / 1000).toFixed(1)} km`, o.x, o.y + r + 14, ink); continue; } const r = clamp(6500 / d, 7, 26); g.strokeStyle = '#7CC4F2'; g.beginPath(); g.arc(o.x, o.y, r, 0, 7); g.stroke(); if (d < 6000) text(e.name, o.x, o.y + r + 12, '#7CC4F2'); }
      for (const e of enemies) if (e.peer && e.peer.friend && e.show && clear(e.p)) { project(e.p.x, e.p.y, e.p.z, o); if (!o.front || o.x < 0 || o.x > w || o.y < 0 || o.y > h) continue; const d = e.p.distanceTo(me.p), r = clamp(6500 / d, 7, 26); g.strokeStyle = '#7CC4F2'; g.beginPath(); g.arc(o.x, o.y, r, 0, 7); g.stroke(); text(`${e.name} ${d < 1000 ? `${Math.round(d / 10) * 10} m` : `${(d / 1000).toFixed(1)} km`}`, o.x, o.y + r + 12, '#7CC4F2'); }
      if (FS.ground) for (const q of FS.ground.sites) {        // targets on the ground: a small roof over each, the chosen one with a frame
        if (!q.left || !q.known || Math.abs(q.x - me.p.x) > 9000 || Math.abs(q.z - me.p.z) > 9000) continue;
        const far = Math.hypot(q.x - me.p.x, q.z - me.p.z) > 4500; let named = false;
        for (const u of q.units) {
          if (!u.alive) continue; const sel = u === target; if (far && named && !sel || !clear(u.p)) continue;
          project(u.p.x, u.p.y + u.h * 0.5, u.p.z, o); if (!o.front || o.x < 0 || o.x > w || o.y < 0 || o.y > h) continue;
          const d = u.p.distanceTo(me.p), r = clamp(2600 / d * u.reach, 8, 40); g.strokeStyle = sel ? lock >= 1 ? hot : amber : 'rgba(255,193,99,.8)';
          if (sel) {
            g.strokeRect(o.x - r, o.y - r, 2 * r, 2 * r); text(`${u.name} ${d < 1000 ? `${Math.round(d / 10) * 10} m` : `${(d / 1000).toFixed(1)} km`}`, o.x, o.y + r + 14, lock >= 1 ? hot : amber);
            if (lock > 0) { g.beginPath(); g.arc(o.x, o.y, r + 10, -Math.PI / 2, -Math.PI / 2 + lock * Math.PI * 2); g.stroke(); if (lock >= 1) text('LOCKED', o.x, o.y - r - 20, hot); }
            if (d < 2600) { leadPoint(u, a3); project(a3.x, a3.y, a3.z, o); if (o.front) { g.strokeStyle = amber; g.beginPath(); g.arc(o.x, o.y, 9, 0, 7); g.stroke(); } }
          } else { g.beginPath(); g.moveTo(o.x - 6, o.y - 8); g.lineTo(o.x, o.y - 13); g.lineTo(o.x + 6, o.y - 8); g.stroke(); if (far) { named = true; text(`${q.name} ${(d / 1000).toFixed(1)} km`, o.x, o.y - 24, amber); } }
        }
      }
      if (hitT > 0) { project(S.p.x + me.f.x * 1000, S.p.y + me.f.y * 1000, S.p.z + me.f.z * 1000, o); if (o.front) { g.strokeStyle = hot; for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { g.beginPath(); g.moveTo(o.x + i * 10, o.y + j * 10); g.lineTo(o.x + i * 20, o.y + j * 20); g.stroke(); } } }
      for (const m of ms) if (m.on && m.target === me && clear(m.p)) {
        project(m.p.x, m.p.y, m.p.z, o);
        if (o.front) { g.strokeStyle = hot; g.beginPath(); g.moveTo(o.x, o.y - 12); g.lineTo(o.x + 11, o.y + 8); g.lineTo(o.x - 11, o.y + 8); g.closePath(); g.stroke(); }
      }
      const W = store();
      // Bomb sight: the whole way down, and on the ground a ring as wide as the blast. Everything inside it breaks
      const ringAt = (p, R, col, fill) => ringOn(g, project, o, p, R, col, fill);
      if (W && W.left && W.K.drop && fallAt && clear(fallAt)) {
        const onIt = W.k === 'laser' && target && target.ground && lock >= 1, off = onIt ? Math.hypot(target.p.x - fallAt.x, target.p.z - fallAt.z) : 1e9, near = onIt && off < 250 + (S.p.y - fallAt.y) * 0.32, col = near ? hot : amber, km = Math.hypot(fallAt.x - S.p.x, fallAt.z - S.p.z) / 1000;
        g.strokeStyle = col; g.lineWidth = 2; g.setLineDash([7, 6]); g.beginPath(); let pen = false;
        for (let i = 1; i <= 26; i++) { const t = fallS * i / 26; project(dropP.x + dropV.x * t, dropP.y + dropV.y * t - 0.5 * G * t * t, dropP.z + dropV.z * t, o); if (!o.front) { pen = false; continue; } if (pen) g.lineTo(o.x, o.y); else g.moveTo(o.x, o.y); pen = true; }
        g.stroke(); g.setLineDash([]);
        const words = `${near ? 'RELEASE' : onIt ? 'Fly toward the target' : 'Bomb hits here'}   ${km.toFixed(1)} km, ${fallS.toFixed(0)} s`, seen = ringAt(fallAt, reachOf(W.k, W.kg), col, true) && o.x > 20 && o.x < w - 20 && o.y > 40 && o.y < h - 40;
        if (seen) text(words, o.x, o.y - 26, col);
        else {                                                    // not in the picture: an arrow at the edge says where, and no ring pretends to be the place
          project(fallAt.x, fallAt.y, fallAt.z, o); const k = o.front ? 1 : -1, dx = (o.x - w / 2) * k, dy = o.front ? o.y - h / 2 : Math.abs(o.y - h / 2) + h, m = Math.min((w / 2 - 60) / Math.max(1, Math.abs(dx)), (h / 2 - 250) / Math.max(1, Math.abs(dy)), 1), x = w / 2 + dx * m, y = h / 2 + dy * m, an = Math.atan2(dy, dx);
          g.save(); g.translate(x, y); g.rotate(an); g.fillStyle = col; g.beginPath(); g.moveTo(18, 0); g.lineTo(-6, -11); g.lineTo(-6, 11); g.closePath(); g.fill(); g.restore(); text(`Impact out of view, ${km.toFixed(1)} km, ${fallS.toFixed(0)} s`, x, y - 26, col);
        }
      }
      falling(g, project, o, text);
      combat.radar(g, S, h);
    },
    // In the missile camera, distances from the missile: its own target (or the one your plane has chosen) in a frame, with an arrow when it is out of the picture;
    // every other plane on the radar of your plane or near the missile, and near ground targets with small marks
    marks(g, w, h, project, m, font) {
      const o = { x: 0, y: 0, front: false }, hot = '#FF6A4D', amber = '#FFC163', own = m.target && !m.target.isFlare && m.target.alive ? m.target : null, main = own || (target && target.alive ? target : null);
      const text = (s, x, y, c) => { g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 3; g.shadowOffsetY = 1; g.fillStyle = c; g.fillText(s, x, y); g.shadowColor = 'transparent'; g.shadowBlur = g.shadowOffsetY = 0; }, far = d => d < 1000 ? `${Math.round(d / 10) * 10} m` : `${(d / 1000).toFixed(1)} km`;
      g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 2;
      const mark = (e, up, flies) => {
        const d = e.p.distanceTo(m.p), sel = e === main, c = sel ? own ? hot : amber : 'rgba(242,239,230,.8)'; if (!sel && (flies ? !onRadar(e) && (d > RADAR() || !(e.near = tick % 20 ? e.near : openLine(m.p, e.p))) : d > 9000)) return;
        project(e.p.x, e.p.y + up, e.p.z, o); const inside = o.front && o.x > 24 && o.x < w - 24 && o.y > 24 && o.y < h - 24;
        if (inside) { const r = sel ? clamp((e.reach || 8) * 1300 / Math.max(d, 1), 14, 90) : 8; g.strokeStyle = c; g.strokeRect(o.x - r, o.y - r, 2 * r, 2 * r); text(sel || flies ? `${flies && !told(e) ? 'Unknown' : e.name || 'Target'} ${far(d)}` : far(d), o.x, o.y + r + 14, c); if (sel && own) text('LOCKED', o.x, o.y - r - 14, hot); }
        else if (sel || flies) { let ax = o.x - w / 2, ay = o.y - h / 2; if (!o.front) { ax = -ax; ay = -ay; } const l = Math.hypot(ax, ay) || 1, R = Math.min(w, h) * 0.38, x = w / 2 + ax / l * R, y = h / 2 + ay / l * R; g.save(); g.translate(x, y); g.rotate(Math.atan2(ay, ax)); g.fillStyle = c; g.beginPath(); g.moveTo(16, 0); g.lineTo(-6, -9); g.lineTo(-6, 9); g.closePath(); g.fill(); g.restore(); text(`${own ? 'LOCKED ' : ''}${far(d)}`, x - ax / l * 40, y - ay / l * 24, c); }
      };
      for (const e of enemies) if (e.alive && clear(e.p)) mark(e, 0, true);
      if (FS.ground) for (const q of FS.ground.sites) if (q.left && (q.known || main && main.site === q)) for (const u of q.units) if (u.alive && clear(u.p)) mark(u, u.h * 0.5);
      falling(g, project, o, text);
      if (m.spot && clear(m.spot)) {                                            // the bomb you watch: its landing place, or an arrow toward it
        const p = m.spot, d = Math.hypot(p.x - m.p.x, p.y - m.p.y, p.z - m.p.z); project(p.x, p.y, p.z, o); const words = `Lands here, ${far(d)}, ${secs(m).toFixed(0)} s`;
        if (o.front && o.x > 24 && o.x < w - 24 && o.y > 24 && o.y < h - 250) text(words, o.x, o.y - 24, hot);
        else { const k = o.front ? 1 : -1, dx = (o.x - w / 2) * k, dy = o.front ? o.y - h / 2 : Math.abs(o.y - h / 2) + h, n = Math.min((w / 2 - 80) / Math.max(1, Math.abs(dx)), (h / 2 - 270) / Math.max(1, Math.abs(dy)), 1), x = w / 2 + dx * n, y = h / 2 + dy * n; g.save(); g.translate(x, y); g.rotate(Math.atan2(dy, dx)); g.fillStyle = hot; g.beginPath(); g.moveTo(18, 0); g.lineTo(-6, -11); g.lineTo(-6, 11); g.closePath(); g.fill(); g.restore(); text(words, x, y - 26, hot); }
      }
      g.textBaseline = 'alphabetic';
    },
    // round radar at the lower left: always there while flying
    // seen: the missile the camera follows, drawn with a ring; everything else of yours in the air is a small light dot
    radar(g, S, h, seen) {
      const hot = '#E5533D', amber = '#E39A35', ink = '#F2EFE6', R = 62, x = 32 + R, y = h - 250;
      g.fillStyle = 'rgba(20,32,31,.45)'; g.strokeStyle = 'rgba(242,239,230,.5)'; g.lineWidth = 1.5;
      g.beginPath(); g.arc(x, y, R, 0, 7); g.fill(); g.stroke(); g.beginPath(); g.arc(x, y, R / 2, 0, 7); g.stroke();
      g.fillStyle = ink; g.beginPath(); g.moveTo(x, y - 6); g.lineTo(x + 4, y + 5); g.lineTo(x - 4, y + 5); g.fill();
      combat.blips(S, (bx, by, sel, e) => { const X = x + bx * R, Y = y - by * R; g.fillStyle = e.how !== 'pass' && told(e) ? hot : ink; g.fillRect(X - 3, Y - 3, 6, 6); if (sel) { g.strokeStyle = amber; g.lineWidth = 1.5; g.strokeRect(X - 6, Y - 6, 12, 12); } });          // enemies red, unknown planes light, the chosen one in a frame
      combat.blips(S, (bx, by, m) => { g.fillStyle = ink; g.beginPath(); g.arc(x + bx * R, y - by * R, 2, 0, 7); g.fill(); if (m === seen) { g.strokeStyle = ink; g.beginPath(); g.arc(x + bx * R, y - by * R, 6, 0, 7); g.stroke(); } }, true);
    },
  };
  FS.combat = combat;
})();
