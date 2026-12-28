// Loop, input, cameras, HUD, map and menu.
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const KT = 1.943844, DEG = 180 / Math.PI;

  // ---------- errors are shown on the page, since shaders can fail on one GPU only ----------
  let failed = false;
  function fail(text) {
    if (failed) return;
    failed = true; if (window.LOAD) window.LOAD(1);
    $('fail').hidden = false;
    $('fail').querySelector('pre').textContent = String(text).slice(0, 4000);
  }
  addEventListener('error', e => fail((e.error && e.error.stack) || e.message));
  addEventListener('unhandledrejection', e => fail((e.reason && e.reason.stack) || e.reason));

  // ---------- settings and seed ----------
  const cfg = { ui: 1, camOff: false, loop: false, full: false, shuffle: false, mapBack: true, songs: 'game', quality: 'medium', hour: 16.5, vol: 0.6, invert: false, fx: true, plane: 'prop', mode: 'normal', control: 'mouse', pixel: 0, ascii: 0, pixelWas: 3, asciiWas: 9, roam: true, aa: true, about: true, solo: false, talk: true, mic: false, call: '', music: 0.4, mini: true, help: true, fight: true, flow: true, ease: true, block: false, mirror: true, rays: 2, sight: 1.5, shake: 1, sens: 1, binds: {}, toggles: {}, paint: {} };
  try {
    const o = JSON.parse(localStorage.getItem('flight-sim') || '{}');
    if (['potato', 'low', 'medium', 'high'].includes(o.quality)) cfg.quality = o.quality;
    if (Number.isFinite(o.hour)) cfg.hour = clamp(o.hour, 0, 24);
    if (Number.isFinite(o.vol)) cfg.vol = clamp(o.vol, 0, 1);
    cfg.invert = o.invert === true; cfg.talk = o.talk !== false; cfg.mic = o.mic === true; cfg.solo = o.solo === true; if (typeof o.call === 'string') cfg.call = o.call.slice(0, 16); cfg.fx = o.fx !== false;
    if (o.plane === 'jet') cfg.plane = 'f16'; else if (FS.flight.SPECS[o.plane]) cfg.plane = o.plane;
    cfg.roam = o.roam !== false; cfg.aa = o.aa !== false; cfg.about = o.about !== false; cfg.mini = o.mini !== false || !o.mapBack; cfg.help = o.help !== false; cfg.fight = o.fight !== false; cfg.flow = o.flow !== false; cfg.block = o.block === true; if (['mine', 'both'].includes(o.songs)) cfg.songs = o.songs; cfg.loop = o.loop === true; cfg.shuffle = o.shuffle === true; cfg.full = o.full === true; cfg.camOff = o.camOff === true; if (o.ui >= 0.6 && o.ui <= 1.4) cfg.ui = o.ui; cfg.ease = o.ease !== false; cfg.mirror = o.mirror !== false; if ([0, 1].includes(o.rays)) cfg.rays = o.rays; if ([0, 2, 3.5].includes(o.shake)) cfg.shake = o.shake; if (o.sight >= 0.5 && o.sight <= 4) cfg.sight = o.sight; if (o.paint && typeof o.paint === 'object') for (const k in o.paint) if (/^[a-z0-9]{2,12}$/.test(k) && (FS.craft.LIVERIES[o.paint[k]] || (FS.paints[k] || {})[o.paint[k]])) cfg.paint[k] = o.paint[k];
    if (o.toggles && typeof o.toggles === 'object') for (const k in o.toggles) if (/^[A-Za-z0-9]{2,20}$/.test(k) && o.toggles[k]) cfg.toggles[k] = 1;
    if (o.binds && typeof o.binds === 'object') for (const k in o.binds) if (/^[A-Za-z0-9]{2,20}$/.test(k) && /^[A-Za-z0-9]{2,20}$/.test(o.binds[k])) cfg.binds[k] = o.binds[k];
    if (Number.isFinite(o.sens)) cfg.sens = clamp(o.sens, 0.3, 3);
    if (Number.isFinite(o.music)) cfg.music = clamp(o.music, 0, 1);
    if (o.mode === 'arcade') cfg.mode = 'arcade';
    if (o.control === 'keys' || o.control === 'stick') cfg.control = o.control;
    for (const [k, a, b] of [['pixel', 2, 8], ['ascii', 6, 28]]) { const whole = (v, d) => Number.isInteger(v) && v >= a && v <= b ? v : d; cfg[k] = whole(o[k], 0); cfg[k + 'Was'] = whole(o[k + 'Was'], cfg[k] || cfg[k + 'Was']); }
  } catch (e) { /* no storage or broken value: defaults */ }
  const save = () => { try { localStorage.setItem('flight-sim', JSON.stringify(cfg)); } catch (e) { /* private mode */ } };

  const WORDS = ['heron', 'maple', 'cobalt', 'juniper', 'falcon', 'amber', 'willow', 'granite', 'osprey', 'saffron', 'cedar', 'harbor', 'linden', 'plover', 'quartz', 'meadow'];
  const pick = () => WORDS[Math.floor(Math.random() * WORDS.length)];
  const randomSeed = () => `${pick()}-${pick()}-${Math.floor(Math.random() * 900 + 100)}`;
  let seedText = '';
  try { seedText = decodeURIComponent(location.hash.slice(1)).trim().slice(0, 40); } catch (e) { /* bad hash */ }
  // Opened without a world in the address: the last one again, or map, marker, route and bases would seem to be gone
  if (!seedText) { try { seedText = (localStorage.getItem('flight-sim-world') || '').slice(0, 40); } catch (e) { /* private mode */ } }
  if (!seedText) seedText = randomSeed();
  try { localStorage.setItem('flight-sim-world', seedText); } catch (e) { /* private mode */ } FS.worldName = seedText;
  const setHash = s => history.replaceState(null, '', '#' + encodeURIComponent(s));
  try { setHash(seedText); } catch (e) { /* some hosts block it */ }
  // A new world reloads the page, so nothing from the old one can leak into it.
  let leaving = false; const reload = () => { leaving = true; location.reload(); };          // a reload the game wants itself: no question
  // Quality, render distance, shaders and blocks are built into the ground, the trees and the shaders, so they need a fresh start. All changes wait for one button,
  // and a free flight goes on at the same place afterwards
  const AGAIN = 'skybound-again', ranSolo = cfg.solo, ran = { quality: cfg.quality, block: cfg.block, fx: cfg.fx, sight: cfg.sight };
  function waiting() { $('apply').hidden = Object.keys(ran).every(k => ran[k] === cfg[k]); }
  function applyNow() {
    if (locked2('the new graphics must wait')) return; let k = { page: 'options' };
    if (started && homeless() && !sortie && !startOpts.aa && !cur.crashed && !FS.net.on && (mode === 'paused' || mode === 'fly')) k = { type: startOpts.type, arcade: !!startOpts.arcade, x: cur.p.x, y: cur.p.y, z: cur.p.z, hdg: cur.hdg, thr: input.thr, hour: hourNow, field: cur.onGround ? `${Math.floor(cur.p.x / FS.C.CELL)},${Math.floor(cur.p.z / FS.C.CELL)}` : '' };
    try { sessionStorage.setItem(AGAIN, JSON.stringify(k)); } catch (e) { /* private mode: starts at the menu */ } reload();
  }
  function goOn() {
    let k = null; try { k = JSON.parse(sessionStorage.getItem(AGAIN) || 'null'); sessionStorage.removeItem(AGAIN); } catch (e) { /* nothing kept */ } if (!k) return; if (k.solo && F.SPECS[k.solo]) { show('free'); chooseStart(k.solo, a => fly(withPlane({ airport: a, mode: k.from === 'air' || k.from === 'final' && !a.ship ? k.from : 'runway' }))); return; } if (k.page || !F.SPECS[k.type]) { show('options'); return; }
    if (![k.x, k.y, k.z, k.hdg, k.thr, k.hour].every(Number.isFinite)) return; const c = String(k.field || '').split(',').map(Number), a = k.field && c.every(Number.isFinite) ? world.airportInCell(c[0], c[1]) : null; hourFrom = k.hour;
    fly(a ? { type: k.type, arcade: k.arcade, airport: a, mode: 'runway' } : { type: k.type, arcade: k.arcade, airport: null, mode: 'air', x: k.x, z: k.z, hdg: k.hdg }); hourFrom = null; if (mode !== 'fly') return;
    if (!a) for (const q of [cur, prev, S]) q.p.y = Math.max(k.y, Math.max(0, world.H(k.x, k.z)) + 60); if (!a) input.thr = clamp(k.thr, 0, 1); const t = setInterval(() => { if (mode !== 'fly') clearInterval(t); else if (settle <= 0) { clearInterval(t); pause(); $('state').textContent = 'New graphics are on'; } }, 60);
  }
  function loadSeed(s) { location.hash = encodeURIComponent(s); reload(); }

  // ---------- renderer ----------
  FS.block = cfg.block; FS.quality = cfg.block ? 'potato' : cfg.quality; FS.fx = cfg.fx; FS.sight = cfg.sight; FS.rays = cfg.rays; FS.mirror = cfg.mirror;
  FS.origin = { x: 0, z: 0 };
  const canvas = $('view'), LOAD = window.LOAD || (() => {});
  let renderer;
  try {
    // With shaders, High and Medium smooth their edges in the HDR step instead.
    renderer = new THREE.WebGLRenderer({ canvas, antialias: FS.quality !== 'potato' && !cfg.pixel && !(cfg.fx && (FS.quality === 'high' || FS.quality === 'medium')), powerPreference: 'high-performance' });
  } catch (e) { fail('This browser could not start WebGL 2.\n' + e.message); return; }
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = cfg.fx && FS.quality !== 'potato';
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.debug.onShaderError = (gl, program, vs, fs) => {
    const part = (sh, name) => {
      const log = gl.getShaderInfoLog(sh);
      if (!log) return '';
      const m = /ERROR: \d+:(\d+)/.exec(log), src = gl.getShaderSource(sh).split('\n'), n = m ? +m[1] : 0;
      return `${name}: ${log}\n${n ? src.slice(Math.max(0, n - 3), n + 2).join('\n') : ''}\n`;
    };
    fail('Shader error\n' + part(vs, 'vertex') + part(fs, 'fragment') + (gl.getProgramInfoLog(program) || ''));
  };
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); pause(); fail('The graphics card dropped the picture. Reload the page.'); });

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, 1, Math.max(30000, FS.terrain.reach(FS.sight)[0] * 1.25));
  scene.add(camera);

  // ---------- world ----------
  const seed = FS.C.hashStr(seedText);
  const world = FS.C.makeWorld(seed); world.solo = cfg.solo;
  FS.world = world;
  const home = world.firstAirport();
  if (!home) { loadSeed(randomSeed()); return; }

  FS.sky.create(scene, renderer);
  FS.sky.setHour(cfg.hour);
  FS.surfaces.create(renderer);
  FS.terrain.create(scene, world, seed);
  FS.airports.create(scene, world);
  FS.ground.create(scene, world);
  // One plane at a time is built and kept; a second visit is free
  const crafts = { prop: FS.plane.create(scene) };
  {                                                          // the first plane is not from craft.js: its wing is felt from below
    const G = crafts.prop.group, ray = new THREE.Raycaster(), a = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), hit = (x, z) => { ray.set(a.set(x, 0.45, z), up); ray.far = 3; const h = ray.intersectObject(G, true).filter(q => q.object.visible)[0]; return h ? h.point.y : 9; };
    G.updateMatrixWorld(true); const edge = x => { let p = null, q = null; for (let z = -2; z < 2.2; z += 0.1) if (hit(x, z) < 8) { if (p === null) p = z; q = z; } return p === null ? null : [p, q]; }; const at = G.position.clone(); if (at.lengthSq() < 1e-6) crafts.prop.guns = FS.craft.gunPods(G, 'prop', hit, edge, 2.9, 5, []);
  }
  const craft = type => {                                   // built when first chosen
    const P = crafts[type], d = FS.craft.D[type]; if (P && d && d.own && P.d !== d) { if (P.rig) { P.rig.repair(); FS.damage.forget(P.rig); } FS.craft.drop(P, type); delete crafts[type]; }       // an own plane that was changed
    return crafts[type] || (crafts[type] = FS.craft.create(scene, type, type === 'own0'));
  };
  FS.damage.create(scene, world);
  FS.combat.create(scene, world);
  FS.eject.create(scene, world);

  // ---------- state ----------
  const F = FS.flight, H = F.K.DT;
  let newRatio = 0;
  let mode = 'menu';               // menu | fly | paused | crashed
  let started = false, compiled = false;
  // Airliners and transports have no weapons: a dogfight then takes the F-16
  const withPlane = o => {
    const arcade = cfg.mode === 'arcade';
    return Object.assign({}, o, { arcade, type: o.type || (o.dogfight && !FS.arms.of(cfg.plane, true) ? 'f16' : cfg.plane) });
  };
  let longField = null;
  const field = () => fieldFor(cfg.plane);
  function fieldFor(type) {                                 // airliners need a long runway
    const K = FS.flight.SPECS[type][0], need = clamp(K.VR * K.VR / (2 * (K.TAB || K.jet && K.TMIL || K.TS) / K.M * 0.5) * 1.15, K.liner ? 1700 : 0, 2750);
    if (home.L >= need) return home;
    if (!longField || longField.L < need) { const l = []; world.airportsNear(home.x, home.z, 45000, l); longField = l.find(a => world.baseOf(a) !== 'enemy' && a.paved && a.L >= need) || l.sort((a, b) => b.L - a.L)[0] || home; }
    return longField;
  }
  const runwayStart = () => ({ airport: field(), mode: 'runway' }), dogStart = { airport: home, mode: 'air', dogfight: true };
  let startOpts = withPlane(runwayStart()), plane = crafts.prop, back = 0;
  let cur, prev, S;
  let killsWas = 0, razedWas = 0, brokenWas = 0;
  const speedWas = { x: 0, y: 0, z: 0 };
  let wasDown = true, upFor = 0, maxG = 1;
  // Whatever takes long happens behind the loading screen: a plane that is built for the first time, and the land around a new place
  let curtain = false, busy = false, lifted = false, held = 0, guard = 0; const hourSeen = () => mode === 'menu' ? cfg.hour : hourNow;
  function behind(text, work) {
    if (!LOAD.open) { work(); return; } if (curtain) return; curtain = busy = true; clearTimeout(guard); LOAD.open(text, hourSeen()); LOAD(0.08);          // busy: the work has not been done yet. On a slow computer the screen once closed before that, and the work opened it again and again
    requestAnimationFrame(() => setTimeout(() => { try { work(); } finally { busy = false; held = 0; LOAD(0.3); clearTimeout(guard); guard = setTimeout(() => { settle = 0; curtainUp(); }, 20000); } }, 30));      // first the screen gets painted, then the work
  }
  function curtainUp() { clearTimeout(guard); if (curtain) { curtain = false; lifted = true; held = 0; LOAD(1); } }          // whatever happens, the loading screen never stays for good
  let settle = 0, waited = 0, landFrom = 0;                  // seconds left to wait for ground after a jump
  let acc = 0, last = 0, landingSeen = 0;
  const input = { e: 0, a: 0, r: 0, thr: 0, brake: 1, flap: 0, trim: 0 };
  FS.unlit = false; let holdBrake = true, light = false, target = home, targetPinned = false;
  const near = [];
  // A tree, a building or the ground touched the plane at body point b. Outer parts break off and the flight goes on.
  F.onStrike = (s, b, why) => {
    const R = plane.rig; if (s !== cur || !R) return false;
    const p = new THREE.Vector3(b.x, b.y, b.z);
    // The ground: grindOn() below breaks what is buried and lets the rest slide. Only a hard blow or lying on the back ends the flight
    if (/hit the ground|gear broke/.test(why || '')) return !(s.v.y < -13 || s.tas > 45 && s.v.y < -8 && !R.outer(p)) && (R.core > 0.4 || !R.broken);
    if (!R.has(p, R.vs * 1.7)) return true;                    // that part is already gone
    if (!R.outer(p)) return false;
    if (s.tas > 6) {
      R.hit(p, Math.max(0.7, R.vs * 1.2), 3, { x: s.v.x * 0.7, y: s.v.y + 2, z: s.v.z * 0.7 }, null, true); s.dmg = R.state;
      const k = Math.min(1, 12 / Math.max(12, s.spec.B)); s.v.x *= 1 - 0.012 * k; s.v.z *= 1 - 0.012 * k; s.w.y -= Math.sign(p.x) * 0.25 * k;
      f.copy(p).applyQuaternion(q.set(s.q.x, s.q.y, s.q.z, s.q.w)); FS.combat.spark(s.p.x + f.x, s.p.y + f.y, s.p.z + f.z); FS.ground.strike(s.p.x + f.x, s.p.y + f.y, s.p.z + f.z); FS.sound.crunch();
    }
    return R.core > 0.4 || !R.broken;
  };

  let grindT = 0, grindSaid = 0;
  function grindOn(dt) {
    const R = plane.rig; if (!R || cur.crashed || cur.agl > 4 + R.dim.length() * 0.6) { cur.scrape = null; return; } if ((grindT -= dt) > 0) return; grindT = 0.035;
    world.ground(cur.p.x, cur.p.z, gnd); if (gnd.water) { cur.scrape = null; return; } const speed = Math.hypot(cur.v.x, cur.v.y, cur.v.z); cur.scrape = R.grind(cur, gnd, speed, -cur.v.y, !cur.spec.RETRACT || cur.gearPos > 0.5 ? Math.min(...cur.spec.WHEELS.map(w => w.y)) : undefined);
    // The cockpit on the ground is the end of the flight, however slow: the canopy, or what is left of the nose round the pilot
    f.copy(plane.eye).applyQuaternion(q.set(cur.q.x, cur.q.y, cur.q.z, cur.q.w)); if (cur.p.y + f.y < world.H(cur.p.x + f.x, cur.p.z + f.z) + 0.6 && cur.p.y + f.y < gnd.h + 6 || R.ground && R.state && R.cabin < 0.5) { F.crash(cur, 'The cockpit hit the ground'); F.copy(cur, prev); return; }
    if (R.ground) { cur.dmg = R.state; FS.sound.crunch(); FS.combat.jolt(0, 0.02); cur.v.x *= 0.985; cur.v.z *= 0.985; if (clock > grindSaid) { grindSaid = clock + 6; note('Scraping over the ground', 'Close the throttle', 3); } }
    if (speed > 6) for (const b of cur.scrape) { f.set(b.x, b.y, b.z).applyQuaternion(q.set(cur.q.x, cur.q.y, cur.q.z, cur.q.w)); const h = world.H(cur.p.x + f.x, cur.p.z + f.z); if (cur.p.y + f.y < h + 0.12 && Math.random() < 0.6) FS.combat.spark(cur.p.x + f.x, h + 0.1, cur.p.z + f.z); }
  }
  function resetFlight(opts, respawn) {                 // respawn: back into the air, the fight goes on
    if (opts && !respawn) startOpts = opts;
    const o = respawn ? opts : startOpts; if (respawn && o.mode === 'runway' && o.airport) FS.ground.sweep(o.airport);          // before the plane is put down: a crater there would swallow it
    cur = F.create(world, o); prev = F.create(world, o); S = F.create(world, o);
    plane = craft(o.type); if (FS.craft.livery) FS.craft.livery(plane, cfg.paint[o.type]);
    if (!plane.rig) plane.rig = FS.damage.rig(plane.group, plane.rigInfo());
    plane.rig.repair(); FS.combat.use(plane.rig, plane.arms, plane.group); if (!respawn) FS.damage.clear();
    for (const k in crafts) crafts[k].group.visible = crafts[k] === plane;
    if (respawn) FS.combat.heal(o.mode === 'runway');
    else FS.combat.reset({ empty: o.mode === 'runway' && !o.mission && !o.dogfight, kind: cur.spec.KIND, arcade: o.arcade, dogfight: o.dogfight, fight: cfg.fight, plan: FS.arms.of(o.type, o.arcade || o.dogfight), armed: (!o.mission || !!FS.missions.byId(o.mission).armed) && !!FS.arms.of(o.type, o.arcade || o.dogfight), quiet: !!o.mission && !FS.missions.byId(o.mission).war, missiles: o.mission ? FS.missions.byId(o.mission).missiles : undefined, flak: o.mission && !!FS.missions.byId(o.mission).flak, airliner: !!cur.spec.liner && !cur.spec.bomber });
    aimAtNose(); trimE = 0;
    acc = 0; landingSeen = cur.landing ? cur.landing.id : 0;
    input.e = input.a = input.r = 0; input.nz = null; input.gear = 0; input.vtol = false;
    input.thr = cur.thr || 0; input.trim = cur.trim || 0; input.flap = Math.round(cur.flapPos || 0);
    holdBrake = o.mode === 'runway'; input.brake = holdBrake ? 1 : 0;
    auto = null; peek.m = null; peek.hold = 0; peek.on = false; shotCam.m = null; shotCam.hand = false; shotCam.hold = 0; spy.on = false; canvas.classList.remove('film'); spy.seen.clear(); gunUp = true; grip = 1;
    keys.clear(); look.x = look.y = 0; dragging = false; FS.eject.stop(); plane.empty = false; $('hud').className = ''; ejectT = 0;
    if (!respawn) { target = startOpts.airport || home; targetPinned = false; }
    camSnap = true; noteUntil = 0; settle = 6; waited = 0; lifted = false; rep.tape.length = 0; rep.clip = null; if (!respawn) { FS.radio.clear(); FS.fun.reset(); }
    FS.sound.reset(cur);
    if (!respawn) { FS.map.newFlight(); FS.unlit = light = false; }
    wasDown = cur.onGround; upFor = 0; maxG = 1;
  }

  // The plane on the drawing board, standing behind the menu: nothing to fly, so without what takes long
  function onBoard(type) {
    const o = { arcade: false, type, mode: 'runway', airport: fieldFor(F.SPECS[type][0].liner ? 'b747' : 'prop') };
    cur = F.create(world, o); prev = F.create(world, o); S = F.create(world, o); plane = craft(type); FS.combat.use(null, null);
    for (const k in crafts) crafts[k].group.visible = crafts[k] === plane;
    camSnap = true;
  }

  // ---------- input ----------
  const keys = new Set();
  const look = { x: 0, y: 0 }, head = { x: 0, y: 0 };      // look: turned by hand; head: turned by itself toward the aim point, cockpit only
  let dragging = false, view = 0;  // 0 chase, 1 cockpit
  const typing = e => { const t = e.target; return t && (t.tagName === 'INPUT' && (t.type === 'text' || t.type === 'search') || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA'); };
  const HELD = ['KeyQ', 'KeyE', 'KeyX', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyT', 'KeyY', 'KeyB', 'KeyU', 'Backspace', 'ShiftLeft', 'Equal', 'Minus'];
  // Keys that count while they are held can also be switches: one press on, the next one off. Never ejecting, and no missiles by themselves
  const SWITCH = [...HELD.filter(k => k !== 'Backspace' && k !== 'KeyE'), 'Digit7'], OPPOSITE = {}; for (const [a, b] of [['KeyW', 'KeyS'], ['KeyA', 'KeyD'], ['ArrowUp', 'ArrowDown'], ['ArrowLeft', 'ArrowRight'], ['KeyT', 'KeyY'], ['Equal', 'Minus']]) { OPPOSITE[a] = b; OPPOSITE[b] = a; }
  const isSwitch = a => !!cfg.toggles[a]; let talking = false;
  // Every action has a name of its own, the key it starts with. cfg.binds says which key the player gave it instead
  const ACTIONS = [
    ['Flying', [['KeyS', 'Nose up'], ['KeyW', 'Nose down'], ['KeyA', 'Bank left'], ['KeyD', 'Bank right'], ['ArrowUp', 'More throttle'], ['ArrowDown', 'Less throttle'], ['ArrowLeft', 'Turn left, steer on the ground'], ['ArrowRight', 'Turn right, steer on the ground'], ['Space', 'Air brake, wheel brakes (hold)'], ['ShiftLeft', 'Reverse thrust, also in the air (hold)'], ['KeyH', 'Hover, F-35B only'], ['KeyG', 'Landing gear'], ['KeyF', 'Flaps down'], ['KeyV', 'Flaps up'], ['KeyT', 'Trim nose up'], ['KeyY', 'Trim nose down'], ['KeyU', 'Cobra (hold); in Arcade right round, flying backwards'], ['Backspace', 'Eject (hold)']]],
    ['Weapons', [['KeyQ', 'Gun'], ['KeyE', 'Missile or bomb'], ['Tab', 'Next weapon'], ['Digit1', 'Weapon 1'], ['Digit2', 'Weapon 2'], ['Digit3', 'Weapon 3'], ['Digit4', 'Weapon 4'], ['Digit5', 'Weapon 5'], ['Digit6', 'Weapon 6'], ['KeyX', 'Flares or jammer'], ['Boom', 'Self-destruct, in the missile camera'], ['KeyJ', 'Put weapons on a small plane; again: drop all missiles and bombs'], ['Digit8', 'Call friendly jets'], ['Digit0', 'Friendly jets: go away / come back'], ['Digit9', 'Radio: write to base and wingmen'], ['Digit7', 'Radio: speak (hold)'], ['Backslash', 'Replay of the last kill'], ['Comma', 'Fighting on / off']]],
    ['View and the rest', [['KeyC', 'Change view'], ['KeyB', 'Look around (hold)'], ['Equal', 'Zoom in (hold)'], ['Minus', 'Zoom out (hold)'], ['WheelUp', 'Zoom in a step'], ['WheelDown', 'Zoom out a step'], ['KeyM', 'Map and route'], ['Slash', 'Autopilot'], ['Enter', 'Spy camera, SR-71 only'], ['Semicolon', 'See-through helmet, F-35 only'], ['KeyZ', 'Minimap'], ['KeyN', 'Next airport'], ['KeyL', 'All lights on / off'], ['Period', 'Later in the day'], ['KeyK', 'Next song'], ['KeyI', 'Controls list'], ['KeyO', 'Missile camera'], ['BracketLeft', 'Next missile or bomb in the air'], ['BracketRight', 'Frame rate'], ['KeyR', 'Blow up the plane and start again somewhere'], ['KeyP', 'Pause (Esc always works too)']]],
  ], ALL = ACTIONS.flatMap(a => a[1].map(x => x[0]));
  // Boom: self-destruct. Only counts in the missile camera, so it may share a key with a plane action. Space, or Delete when the player uses Space for something else
  // A key the player chose always wins: an action whose standard key they gave to something else moves to a free one (spare), never on top of it
  let spare = {}; const phys = a => cfg.binds[a] || spare[a] || (a === 'Boom' ? Object.values(cfg.binds).includes('Space') ? 'Delete' : 'Space' : a), NAMES = { WheelUp: 'Scroll up', WheelDown: 'Scroll down', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', ControlLeft: 'Left Ctrl', ControlRight: 'Right Ctrl', ShiftLeft: 'Left Shift', ShiftRight: 'Right Shift', AltLeft: 'Left Alt', AltRight: 'Right Alt', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Backquote: '`', Comma: ',', Period: '.', Slash: '/', Backslash: '\\', Minus: '-', Equal: '=', NumpadAdd: 'Num +', NumpadSubtract: 'Num -', NumpadEnter: 'Num Enter' };
  const keyName = a => { const c = phys(a); return NAMES[c] || c.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Num ').replace(/([a-z])([A-Z])/g, '$1 $2'); };
  const words = t => t.replace(/\{(\w+)\}/g, (m, a) => ALL.includes(a) ? keyName(a) : m);         // {KeyU} in a text becomes the key in use
  FS.keyName = keyName;
  let action = {}; const rebind = () => {
    const own = new Set(Object.values(cfg.binds)), free = ['Quote', 'Backquote', 'Insert', 'Home', 'End', 'PageUp', 'PageDown', 'F6', 'F7', 'F8', 'F9'].filter(k => !own.has(k)); spare = {};
    for (const a of ALL) if (a !== 'Boom' && !cfg.binds[a] && own.has(a)) spare[a] = free.shift() || 'none';
    action = {}; for (const a of ALL) if (a !== 'Boom') action[phys(a)] = a; }; rebind();
  function fighting(v) { cfg.fight = FS.combat.fight = v; $('fight').checked = v; save(); }
  let asking = null, swapped = null;                                          // the action that waits for a new key
  function setKey(a, code) {
    if (a === 'Boom') { cfg.binds.Boom = code; save(); return; }
    const was = phys(a), other = action[code]; swapped = null; if (other && other !== a) { cfg.binds[other] = was; swapped = { a, other, code }; }               // taken: the two swap, and the page says so
    cfg.binds[a] = code; for (const k in cfg.binds) if (cfg.binds[k] === k) delete cfg.binds[k]; rebind(); save();
  }

  addEventListener('keydown', e => {
    if (asking) { e.preventDefault(); const a = asking; asking = null; if (e.code !== 'Escape' && e.code) setKey(a, e.code); drawKeys(); return; }
    if (first) { const n = /^(Digit|Numpad)([0-9])$/.exec(e.code); if (e.code === 'Escape') first.end(null); else if (n && +n[2] && first.list[+n[2] - 1]) first.end(first.list[+n[2] - 1].a); else if (n && !+n[2]) $('atlasAny').click(); e.preventDefault(); return; }
    if (typing(e) || (e.ctrlKey || e.metaKey || e.altKey) && !action[e.code]) return;
    if (watching() && mode === 'fly' && e.code === phys('Boom')) { e.preventDefault(); if (!e.repeat && shotCam.m) FS.combat.destroy(shotCam.m); return; }
    if (mode === 'crashed' && ask && /^(Digit|Numpad)[0-9]$/.test(e.code)) { const n = +e.code.slice(-1), q = ask[n - 1]; if (q || !n) { e.preventDefault(); startAt(q ? q.a : somewhere()); return; } }
    const code = action[e.code] || (e.code === 'Escape' ? 'Escape' : '');
    if ((mode === 'fly' || mode === 'ejected') && code && code !== 'Escape') e.preventDefault();
    if ((mode === 'fly' || mode === 'ejected') && HELD.includes(code)) { if (!isSwitch(code) || e.detail === 7) keys.add(code); else if (!e.repeat) { if (keys.has(code)) keys.delete(code); else { keys.add(code); keys.delete(OPPOSITE[code]); } } }
    if (e.repeat) return; if (rep.on) { e.preventDefault(); endReplay(); return; }
    if (mode === 'map') { if (['KeyM', 'KeyP', 'Escape'].includes(code)) closeMap(code === 'Escape'); return; }
    if (code === 'KeyP' || code === 'Escape') {
      if (mode === 'fly') pause(); else if (mode === 'paused' && performance.now() - pausedAt > 400) resume(code === 'Escape'); // Esc also ends the mouse lock
      return;
    }
    if (code === 'KeyR' && started && mode !== 'menu') { again(); return; }
    if (mode !== 'fly') return;
    if (FS.antiair.on && !/^(Tab|Digit[1-6]|KeyK|KeyI|KeyZ|KeyO|BracketLeft|BracketRight|Period)$/.test(code)) return;        // the rest belongs to a plane
    switch (code) {
      case 'KeyF': input.flap = Math.min(2, input.flap + 1); break;
      case 'KeyV': input.flap = Math.max(0, input.flap - 1); break;
      case 'KeyC': view = 1 - view; look.x = look.y = 0; camSnap = true; break;
      case 'KeyM': openMap(); break;
      case 'Tab': if (FS.combat.armed) nextWeapon(); break;
      case 'Digit1': case 'Digit2': case 'Digit3': case 'Digit4': case 'Digit5': case 'Digit6': if (FS.combat.armed) takeWeapon(+code[5] - 1); break;
      case 'KeyZ': cfg.mini = !cfg.mini; $('miniOn').checked = cfg.mini; save(); note(cfg.mini ? 'Minimap on' : 'Minimap off', cfg.mini ? '' : `${keyName('KeyZ')} brings it back`, 3); break;
      case 'Digit8': { const [n, from, d, free] = FS.combat.summon(); note(n > 0 ? `${n} friendly jet${n > 1 ? 's' : ''} on the way` : n === 0 ? 'Two jets are with you already' : n === -2 ? 'No friendly base or carrier within 45 km' : 'Nobody comes now', n > 0 ? `From ${from}, ${km(d)} km away${free ? '' : '. They start when the runway is free'}` : n === -1 ? 'Only in free flight, with an armed plane and fighting on' : '', 3); break; }
      case 'Digit0': { const [away, n] = FS.combat.dismiss(); note(away ? 'Friendly jets sent home' : 'Friendly jets may come back', away ? `${n ? 'They break off now. ' : ''}${keyName('Digit0')} calls them back` : 'From the nearest friendly base', 3); break; }
      case 'Digit9': e.preventDefault(); FS.radio.show(); break;
      case 'Digit7': talking = isSwitch('Digit7') ? !talking : true; FS.radio.listen(talking); break;
      case 'Backslash': startReplay(); break;
      case 'KeyI': cfg.help = !cfg.help; save(); helpList(); break;
      case 'KeyN': nextTarget(); break;
      case 'Semicolon': if (startOpts.type !== 'f35') note('No such helmet', 'Only the F-35 looks through its own floor', 3); else { helmet = !helmet; note(helmet ? 'Helmet picture on' : 'Helmet picture off', view === 1 ? '' : 'Works in the cockpit view', 2.5); } break;
      case 'Comma': fighting(!FS.combat.fight); note(cfg.fight ? 'Fighting on' : 'Fighting off', cfg.fight ? 'Enemies and anti-air are back' : 'Nobody shoots at you and no new enemies come. Your own weapons still work', 4); break;
      case 'Slash': autopilot(!auto); break;
      case 'Enter': spyCamera(!spy.on); break;
      case 'WheelUp': zoomBy(1.17); break;
      case 'WheelDown': zoomBy(1 / 1.17); break;
      case 'KeyK': FS.music.next(); if (FS.music.title) note(FS.music.title, FS.music.own ? 'My playlist' : 'Kevin MacLeod', 3); break;
      case 'KeyJ':
        if (FS.combat.armed && !FS.antiair.on) {
          if (FS.combat.shed) note('Nothing left to drop', 'Land at a base: the ground crew hangs new weapons', 4);
          else if (cur.onGround) note('Not on the ground', 'You would blow yourself up', 4);
          else { const n = FS.combat.drop(); if (n > 0) note('Weapons away', 'Land at a base: the ground crew hangs new ones', 5); else note('Nothing to drop', '', 3); }
          break;
        }
        if (!FS.combat.armed && !startOpts.mission && FS.arms.of(startOpts.type, true)) { FS.combat.arm(FS.arms.of(startOpts.type, true)); note('Armed', 'Your little plane now carries a gun and missiles', 4); } break;
      case 'KeyH':
        if (!cur.spec.VTOL) note('It can\'t hover', 'Only the F-35B and the Harrier can', 3);
        else if (input.vtol) { input.vtol = false; input.thr = 0.8; note('Back to the wing', 'It speeds up by itself, then the doors close', 4); }
        else { input.vtol = true; note(cur.ias > 130 ? 'Too fast to open the doors' : 'Hover', cur.ias > 130 ? 'It starts below 250 knots' : `${keyName('KeyW')} / ${keyName('KeyS')} speed, ${keyName('Space')} stop, ${keyName('ArrowUp')} / ${keyName('ArrowDown')} up and down`, 6); } break;
      case 'KeyG':
        if (!S.spec.RETRACT) note('Fixed gear', 'The wheels of this plane always stay down.', 3);
        else if (S.onGround) note('On the ground', 'The gear stays down until you are flying.', 3);
        else { input.gear = cur.gearPos > 0.5 ? -1 : 1; note(input.gear > 0 ? 'Gear down' : 'Gear up', '', 2); }
        break;
      case 'KeyU':
        if (!S.spec.COBRA) note('No cobra', 'Only fighter jets can do it.', 4);
        break;
      case 'KeyL': FS.unlit = !FS.unlit; light = !FS.unlit; note(FS.unlit ? 'Lights off' : 'All lights on', '', 2); break;
      case 'Period': hourNow = (hourNow + 1.5) % 24; FS.sky.setHour(hourNow); note(hourText(hourNow), '', 2); break;
      case 'KeyO': shotCam.on = !shotCam.on; cfg.camOff = !shotCam.on; save(); shotCam.auto = false; if (shotCam.on) keepView(); else backView(); shotCam.m = null; shotCam.hold = 0; if (shotCam.on) { if (FS.combat.mine) watch(FS.combat.mine); } else { shotCam.no = 1e9; const l = FS.combat.flying; shotCam.no = l.length ? l[l.length - 1].no : 0; } camSnap = true; note(shotCam.on ? 'Missile camera on' : 'Missile camera off', shotCam.on ? FS.antiair.on ? 'Follows every missile you fire. The gun stands still meanwhile' : 'Follows every missile and bomb you fire. The plane flies straight on meanwhile' : '', 4); break;
      case 'BracketLeft': nextShot(); break;
      case 'BracketRight': $('stats').hidden = !$('stats').hidden; break;
    }
  });
  addEventListener('keyup', e => { const a = action[e.code]; if (isSwitch(a) && e.detail !== 7) return; keys.delete(a); if (a === 'Digit7') FS.radio.listen(false); });
  addEventListener('blur', () => { if (mode === 'fly') pause(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'fly') pause(); });
  // Mouse steering: the mouse moves a point in the world and the plane flies toward it.
  // 'mouse' = fly to the point, 'stick' = the mouse is the control stick, 'keys' = keyboard only
  const mouse = () => cfg.control === 'mouse', stickMode = () => cfg.control === 'stick', hands = () => cfg.control !== 'keys' || FS.antiair.on;
  const vs = { x: 0, y: 0 };                                 // the mouse as a stick, -1..1
  let zoom = 1, zoomTo = 1,                               // above 1: a longer lens. Below 1, outside only: the camera moves away, up to 14 times as far
    freeLook = false;
  let locked = false, noLock = false, fails = 0, skip = false, focusAt = -1e9, fireGun = false, fireMissile = false, pausedAt = 0, trimE = 0;
  const aim = { h: 0, p: 0 }, aimV = new THREE.Vector3(), aimL = new THREE.Vector3(), aimQ = new THREE.Quaternion(), camAim = { h: 0, p: 0 };
  function aimAtNose() {
    vs.x = vs.y = 0;
    aim.h = camAim.h = cur.hdg / DEG; aim.p = camAim.p = clamp(cur.pitch, -80, 80) / DEG;
  }
  function grab() {
    if (!hands() || locked || !canvas.requestPointerLock) { noLock = !canvas.requestPointerLock; return; }
    // Raw movement, without the acceleration Windows adds; plain lock where the browser cannot do that
    const plain = () => { try { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(() => { noLock = true; }); } catch (x) { noLock = true; } };
    try { const r = canvas.requestPointerLock({ unadjustedMovement: true }); if (r && r.catch) r.catch(e => { if (e && e.name === 'NotSupportedError') plain(); else noLock = true; }); } catch (x) { plain(); }
  }
  document.addEventListener('pointerlockerror', () => { noLock = true; fails++; });
  addEventListener('focus', () => { focusAt = performance.now(); }); addEventListener('blur', () => { fireGun = fireMissile = freeLook = false; });
  document.addEventListener('pointerlockchange', () => {
    const was = locked; locked = document.pointerLockElement === canvas;
    if (locked) { noLock = false; fails = 0; } else if (was && mode === 'fly') { if (performance.now() - resumedAt > 1500) pause(); else noLock = true; }
  });
  document.addEventListener('contextmenu', e => { if (!(e.target.closest && e.target.closest('input,textarea'))) e.preventDefault(); });      // hangar and menu too; text boxes keep paste
  canvas.addEventListener('pointerdown', e => {
    if (mode === 'crashed') { if (ask) { if (askT < 5.4) openAsk(); return; } if (e.button === 0 && back > 0) back = Math.min(back, 0.01); grab(); return; }
    if (hands()) {
      if (mode !== 'fly') return;
      e.preventDefault();
      // A click that only catches the mouse again never shoots. Where the browser refuses to catch it (twice in a row), clicks count as usual
      if (!locked) { const free = !canvas.requestPointerLock || noLock && fails > 1; skip = !free || performance.now() - focusAt < 400; grab(); }
      if (!skip) press(e.button, true);
      return;
    }
    dragging = true; try { canvas.setPointerCapture(e.pointerId); } catch (x) { /* gone */ }
  });
  // The mouse moves the aim point. Outside the camera stays level, so right and up are heading and height. In the cockpit the picture leans with
  // the plane: there the point goes right and up on the screen, whatever the bank, and stays in front of the pilot
  const mR = new THREE.Vector3(), mU = new THREE.Vector3(), mV = new THREE.Vector3(), mN = new THREE.Vector3();
  // The aim point may go over the top and round: aim.p runs on past 90 degrees, so a loop is one smooth movement. A direction has two such
  // descriptions, (h, p) and (h + 180, 180 - p); the one nearest to the last is taken
  const PI = Math.PI, nearTo = (a, b) => b + ((a - b + 3 * PI) % (2 * PI) + 2 * PI) % (2 * PI) - PI; let pushedAt = 0, camRoll = 0;
  function setAim(v) {
    const e = Math.asin(clamp(v.y, -1, 1)), h = Math.atan2(v.x, -v.z), h1 = nearTo(h, aim.h), p1 = nearTo(e, aim.p), h2 = nearTo(h + PI, aim.h), p2 = nearTo(PI - e, aim.p);
    if (Math.abs(h1 - aim.h) + Math.abs(p1 - aim.p) <= Math.abs(h2 - aim.h) + Math.abs(p2 - aim.p)) { aim.h = h1; aim.p = p1; } else { aim.h = h2; aim.p = p2; }
  }
  function noseAngle(v) { mN.set(0, 0, -1).applyQuaternion(mQ.set(S.q.x, S.q.y, S.q.z, S.q.w)); return Math.acos(clamp(v.dot(mN), -1, 1)); }
  function moveAim(dx, dy) {
    const k = 0.0011 * cfg.sens / Math.sqrt(Math.max(1, zoom)) * (0.08 + 0.92 * grip); if (dy) pushedAt = performance.now();
    if (view !== 1) {
      aim.h += dx * k * (Math.cos(aim.p) < 0 ? -1 : 1); const was = aim.p; aim.p -= dy * k;
      if (Math.abs(aim.p) > 1.45 && (cur.spec.liner && !cur.spec.arcade || noseAngle(aimDir(aim, mV)) > 1.6)) aim.p = Math.abs(was) > 1.45 ? was : clamp(aim.p, -1.45, 1.45);      // over the top only together with the plane
      return;
    }
    mR.set(1, 0, 0).applyQuaternion(camera.quaternion); mU.set(0, 1, 0).applyQuaternion(camera.quaternion); aimDir(aim, mV).addScaledVector(mR, dx * k).addScaledVector(mU, -dy * k).normalize();
    const off = noseAngle(mV), most = 1.15; if (off > most) mV.lerp(mN, 1 - most / off).normalize(); setAim(mV);
  }
  // S and W in mouse mode push the point up and down as the pilot sees it, also in a steep bank or upside down
  function pushAim(pull, dt) {
    mU.set(0, 1, 0).applyQuaternion(mQ.set(S.q.x, S.q.y, S.q.z, S.q.w)); aimDir(aim, mV); if (mV.dot(mU) * pull > 0.5) return; pushedAt = performance.now(); setAim(mV.addScaledVector(mU, pull * 1.1 * dt).normalize());
  }
  // After a loop or half of one the outside camera turns the right way up again, once the hand is still
  function levelAim(dt) {
    camRoll *= Math.exp(-dt * 3); if (Math.abs(camRoll) < 0.002) camRoll = 0;
    const move = (add, flip) => { for (const o of [aim, camAim]) { o.p = flip ? PI - o.p : o.p + add; if (flip) o.h += PI; } for (const n of ['p', 'p1', 'lp']) calm[n] = flip ? PI - calm[n] : calm[n] + add; if (flip) { for (const n of ['h', 'h1', 'lh']) calm[n] += PI; calm.vp = -calm.vp; calm.up = -calm.up; } };
    if (aim.p > 1.5 * PI) move(-2 * PI); else if (aim.p < -1.5 * PI) move(2 * PI);
    if (Math.cos(aim.p) < 0 && Math.abs(Math.sin(aim.p)) < 0.85 && performance.now() - pushedAt > 450) { move(0, true); if (view !== 1) camRoll = PI; }
  }
  const mQ = new THREE.Quaternion();
  // Left button: the weapon chosen in the inventory. The gun fires as long as the button is down, a missile or bomb once per click. Right button: look around
  let gunUp = true, before = 0; const gunIn = () => { const p = FS.combat.plan; return !!(p && p.gun); };
  const press = (b, down) => {
    if (spy.on) { if (b === 0 && down) spy.snap = true; return; }
    if (mode === 'crashed' && b === 0) { if (down && back > 0) back = Math.min(back, 0.01); return; }          // a click goes on at once
    if (b === 0) { if (gunUp && gunIn()) { fireGun = down; if (!down) fireMissile = false; } else { fireMissile = down; before = FS.combat.missiles; if (!down) fireGun = false; } }
    if (b === 2 || b === 1) freeLook = down;
  };
  // Number keys take box i of the inventory (the gun is the first box when the plane has one)
  const inHand = () => gunUp && gunIn() ? -1 : FS.combat.chosen;
  function take(n) {
    const was = inHand(); if (n === was) return; gunUp = n < 0; if (n >= 0) FS.combat.equip(n); fireGun = fireMissile = false; FS.sound.beep(760, 0.04);
  }
  function takeWeapon(i) {
    const n = gunIn() ? i - 1 : i, s = FS.combat.stores[n]; if (n >= 0 && !s) return;
    take(n); if (n >= 0 && !s.left) note(`${s.name}: none left`, S.spec.arcade ? 'New ones are on the way' : 'Land and stop at an airport to load up', 3);
  }
  // Tab: the next box, from left to right, empty ones too, and round again
  function nextWeapon() {
    const first = gunIn() ? -1 : 0, n = FS.combat.stores.length - first; if (n > 1) take(first + (inHand() - first + 1) % n);
  }
  const zoomBy = k => { if (watching()) { shotCam.zoomTo = clamp(shotCam.zoomTo * k, 0.03, 14); return; } if (spy.on) { spy.zoom = clamp(spy.zoom * k, 1, 60); return; } zoomTo = clamp(zoomTo * k, view === 1 ? 0.42 : 0.07, 5); };
  // The wheel counts as two keys, 'WheelUp' and 'WheelDown', so any action can sit on it. Zooming, its own job, stays smooth; everything else gets one press per notch
  let notch = 0; const letGo = {};
  addEventListener('wheel', e => {
    const d = clamp(e.deltaY * (e.deltaMode === 1 ? 33 : 1), -200, 200), code = d < 0 ? 'WheelUp' : 'WheelDown'; if (!d) return;
    if (asking) { e.preventDefault(); const a = asking; asking = null; setKey(a, code); drawKeys(); return; }
    if (mode !== 'fly') return; e.preventDefault(); if (watching() && code === phys('Boom')) { if (shotCam.m) FS.combat.destroy(shotCam.m); return; } const what = action[code]; if (!what) return;
    if (what === 'WheelUp' || what === 'WheelDown' || spy.on) { zoomBy(Math.exp(Math.abs(d) * 0.0016 * (what === 'WheelDown' || spy.on && d > 0 ? -1 : 1))); return; }
    if (notch * d < 0) notch = 0; notch += d; if (Math.abs(notch) < 60) return; notch = 0;
    dispatchEvent(new KeyboardEvent('keydown', { code })); clearTimeout(letGo[code]); letGo[code] = setTimeout(() => dispatchEvent(new KeyboardEvent('keyup', { code })), 170);             // actions that want a held key get a short one
  }, { passive: false });      // on the whole window: nothing on top can swallow it
  addEventListener('mousedown', e => { if (locked && !skip) press(e.button, true); });   // a second button while the first is held
  addEventListener('mouseup', e => { skip = false; press(e.button, false); });
  // All the way round sideways, straight up and straight down
  const turnLook = (dx, dy, k) => { look.x = nearTo(look.x - dx * k, 0); look.y = clamp(look.y - dy * k, -1.75, 1.75); };
  const dragEnd = () => { dragging = false; };
  canvas.addEventListener('pointerup', dragEnd);
  canvas.addEventListener('pointercancel', dragEnd);
  canvas.addEventListener('pointermove', e => {
    if (Math.abs(e.movementX) > 300 || Math.abs(e.movementY) > 300) return;
    if (FS.antiair.on && mode === 'fly' && !watching()) { const k = 0.0017 * cfg.sens / Math.max(1, zoom); FS.antiair.aim(e.movementX * k, e.movementY * k * (cfg.invert ? -1 : 1)); return; }
    if (watching() && steered() && !freeLook && !keys.has('KeyB') && stickMode()) { const k = 0.0042 * cfg.sens; shotCam.vx = clamp((shotCam.vx || 0) + e.movementX * k, -1, 1); shotCam.vy = clamp((shotCam.vy || 0) + e.movementY * k * (cfg.invert ? -1 : 1), -1, 1); return; }          // the mouse is the stick of the missile, too
    if (watching() && steered() && !freeLook && !keys.has('KeyB') && cfg.control !== 'keys') { const k = 0.0016 * cfg.sens / Math.max(1, shotCam.zoom); shotCam.sx = (shotCam.sx || 0) + e.movementX * k; shotCam.sy = (shotCam.sy || 0) + e.movementY * k * (cfg.invert ? -1 : 1); return; }
    if (watching()) { turnLook(e.movementX, e.movementY, 0.004); return; }
    if (mode === 'crashed') { turnLook(e.movementX, e.movementY, 0.0035); return; }
    if (spy.on && mode === 'fly') { const k = spy.wide / innerHeight, h = S.hdg / DEG, a = e.movementX * k, b = -e.movementY * k; spy.x += a * Math.cos(h) + b * Math.sin(h); spy.z += a * Math.sin(h) - b * Math.cos(h); return; }
    if (hands() && mode === 'fly' && (freeLook || keys.has('KeyB'))) {      // look around while the plane keeps its course
      turnLook(e.movementX, e.movementY, 0.0035); return;
    }
    if (auto && hands() && mode === 'fly') { turnLook(e.movementX, e.movementY, 0.003); return; }       // the plane flies itself: the mouse only looks
    if (stickMode() && mode === 'fly') { const k = 0.0042 * cfg.sens; vs.x = clamp(vs.x + e.movementX * k, -1, 1); vs.y = clamp(vs.y + e.movementY * k * (cfg.invert ? -1 : 1), -1, 1); return; }
    if (mouse() && mode === 'fly') {
      moveAim(e.movementX, e.movementY * (cfg.invert ? -1 : 1));
      return;
    }
    if (!dragging && !(hands() && (mode === 'fly' || mode === 'ejected'))) return;
    turnLook(e.movementX, e.movementY, 0.005);
  });

  let goT = 0, thrWas = null;                                          // throttle before reverse thrust in the air
  const ramp = (v, to, dt) => { const s = (to === 0 || v * to < 0 ? 4 : 2.5) * dt; return v + clamp(to - v, -s, s); };

  const axis = (pos, neg) => (keys.has(pos) ? 1 : 0) - (keys.has(neg) ? 1 : 0);
  const kb = { a: 0 }, weak = { e: 0, a: 0, r: 0, nz: 1, thr: 0 }; let grip = 1;          // grip: what the pilot can still do, 1 = everything
  // Gamepad: left stick flies, right stick looks, triggers are the throttle. It takes over as soon as a stick or button moves.
  const pad = { x: 0, y: 0, r: 0, up: 0, used: false, gun: false, missile: false, flare: false, cobra: false, brake: false, was: [] };
  function readPad(dt) {
    pad.used = false; let g = null; try { for (const p of (navigator.getGamepads && navigator.getGamepads()) || []) if (p && p.connected && p.mapping === 'standard') { g = p; break; } } catch (e) { /* not allowed here */ }
    if (!g) return;
    const ax = i => { const v = g.axes[i] || 0, d = 0.09; return Math.abs(v) < d ? 0 : Math.sign(v) * (Math.abs(v) - d) / (1 - d); }, down = i => !!g.buttons[i] && g.buttons[i].pressed, hit = i => down(i) && !pad.was[i], curve = v => v * (0.4 + 0.6 * Math.abs(v));
    if (hit(9)) { if (mode === 'fly') pause(); else if (mode === 'paused') resume(); else if (mode === 'map') closeMap(); }
    if (mode === 'fly') {
      pad.x = curve(ax(0)); pad.y = curve(ax(1)) * (cfg.invert ? -1 : 1); pad.r = (down(5) ? 1 : 0) - (down(4) ? 1 : 0); pad.used = !!(pad.x || pad.y);
      input.thr = clamp(input.thr + ((g.buttons[7] ? g.buttons[7].value : 0) - (g.buttons[6] ? g.buttons[6].value : 0)) * 0.7 * dt, 0, 1);
      pad.up = (g.buttons[7] ? g.buttons[7].value : 0) - (g.buttons[6] ? g.buttons[6].value : 0);
      const lx = ax(2), ly = ax(3); if (lx || ly) { look.x = -lx * PI; look.y = -ly * 1.5; }
      pad.gun = down(0); pad.missile = down(1); pad.flare = down(2); pad.brake = down(13); pad.cobra = down(10);
      if (hit(3)) { view = 1 - view; camSnap = true; } if (hit(12)) input.flap = (input.flap + 1) % 3; if (hit(14)) nextTarget(); if (hit(15) && S.spec.RETRACT && !S.onGround) input.gear = cur.gearPos > 0.5 ? -1 : 1; if (hit(8)) openMap();
    }
    pad.was = g.buttons.map(b => b.pressed);
  }
  // Landing help. On the way in to a runway: flaps, speed and air brake by themselves (the throttle keys always win), and after the touch it brakes.
  // way: the runway you are lined up with, for the frames along the approach
  const down = { way: null, hand: 0, rolled: false, lift: 0 };
  function easeDown(dt) {
    const c = cur, K = c.spec; input.ease = cfg.ease; down.way = null; const old = down.lift; down.lift *= Math.exp(-dt * 2); if (!cfg.ease || auto || c.crashed || c.hov > 0.05 || input.vtol) return;
    if (axis('ArrowUp', 'ArrowDown')) down.hand = 4; else down.hand -= dt;
    const more = axis('ArrowUp', 'ArrowDown') > 0 || pad.up > 0.1; if (more) down.keep = 30; else down.keep = (down.keep || 0) - dt;      // you add power: the throttle stays yours for the rest of this approach
    if (pad.up) down.hand = 4;
    if (down.rolled && (c.onGround || c.airT < 1.5)) { input.a = 0; if (!c.onGround) input.e = Math.min(input.e, 0); }        // wheels first: no banking after the touch, also in a hop
    if (c.wire && !down.wired) { down.wired = true; down.rolled = true; note('Caught a wire', 'Take the throttle back', 3); FS.sound.crunch(); } else if (!c.wire) down.wired = false;
    if (c.onGround) {
      if (down.rolled && more) down.rolled = false;            // full power: go around
      if (down.rolled) { if (c.contT > 0.35 && input.thr < 0.1) input.brake = 1; if (c.tas < 6) down.rolled = false; } return;
    }
    if (c.airT > 3) down.rolled = false;
    // Flaps left down hold the nose up and the plane back: they go up by themselves when it is clearly too fast for them
    if (input.flap && c.ias > K.Vfe * 1.03) { input.flap = 0; note('Flaps up', 'Too fast for them', 2); }
    let best = null, bd = 9500; for (const a of world.airportsNear(c.p.x, c.p.z, 12000, down.list || (down.list = []))) {
      if (a.ship ? K.liner : a.L < (K.liner ? 1500 : K.VFINAL > 60 ? 950 : 0)) continue;
      for (const e of a.ship ? [1] : [1, -1]) {                                // e = 1: landing in the direction of its heading
        const dx = c.p.x - a.x, dz = c.p.z - a.z, u = (dx * a.fx + dz * a.fz) * e, side = (dx * a.rx + dz * a.rz) * e, aim = world.aimPoint(a) - a.L / 2, gap = aim - u, along = (c.v.x * a.fx + c.v.z * a.fz) * e / Math.max(20, c.tas);
        if (gap < -a.L * 0.7 || gap > bd || along < 0.75 || Math.abs(side) > 120 + Math.max(0, gap) * 0.3 || c.p.y - a.y > 260 + Math.max(0, gap) * 0.14) continue; bd = Math.max(gap, 0); best = { a, e, gap, side, aim };
      }
    }
    FS.hook = !!(best && best.a.ship && best.gap < 5000) || c.wire > 0;
    if (!best) return; const w = best, over = c.p.y - w.a.y; down.way = w;
    // Fast, just fired, wheels pulled up by hand or an enemy base: the player only flies past, the throttle stays theirs
    if (fireGun || fireMissile) down.shot = 8; else down.shot = (down.shot || 0) - dt;
    if (c.gearPos < 0.5 && (c.ias > K.VFINAL * 1.9 || down.shot > 0 || input.gear < 0 || world.baseOf(w.a) === 'enemy' && !FS.ground.isDown(w.a.id))) return;
    if (input.thr > 0.8 && down.hand > 0) return;               // the player climbs away
    if (over < 700) { const path = Math.asin(clamp(c.v.y / Math.max(20, c.tas), -1, 1)); down.lift = old + (clamp(c.pitch / DEG - path, 0, 0.26) - old) * (1 - Math.exp(-dt * 1.5)); }
    // Speed is the player's business alone: nothing here touches the throttle or the air brake
    if (!w.a.ship && over < K.GEAR_H + 9 && w.gap < 500) down.rolled = true;
  }
  // A row of frames down the 3 degree path to the runway you are lined up with: fly through them
  // Whose runway it is: over every field and carrier in sight
  const portsSeen = []; let portsAt = 0;
  function sideOf(a) {
    const side = world.baseOf(a), q = side && [...(FS.ground.allSites || [])].find(s => s.port === a), gone = q && q.fallen || side && FS.ground.isDown && FS.ground.isDown(a.id);
    return a.ship ? ['Friendly', '#7CC4F2'] : side && !FS.ground.knows('b' + a.id) ? ['Unknown', '#F2EFE6'] : gone ? ['Destroyed', '#B9BAB4'] : side === 'enemy' ? ['Enemy', '#FF8A73'] : side === 'friend' ? ['Friendly', '#7CC4F2'] : ['', '#F2EFE6'];
  }
  function drawPorts() {
    if ((portsAt -= 1) <= 0) { portsAt = 20; portsSeen.length = 0; for (const a of world.airportsNear(S.p.x, S.p.z, 14000, [])) { const p = { x: a.x, y: a.y + 25, z: a.z }; const side = sideOf(a); if (side[0] && FS.combat.clear(p)) portsSeen.push({ a, p, side }); } }
    ovX.font = `600 13px ${family()}`; ovX.textAlign = 'center'; ovX.textBaseline = 'alphabetic';
    for (const { a, p, side } of portsSeen) {
      if (a === target && !ui.mark.hidden) continue; const d = Math.hypot(p.x - S.p.x, p.y - S.p.y, p.z - S.p.z); if (d < 700 || d > 4500 || FS.combat.veil(p)) continue; const o = project(p.x, p.y, p.z, mark); if (!o.front || o.x < 0 || o.x > uw || o.y < 60 || o.y > uh) continue;
      const y = o.y - 14, t = `${side[0]}${a.ship ? ' carrier' : ''}`; ovX.shadowColor = 'rgba(0,0,0,.6)'; ovX.shadowBlur = 3; ovX.shadowOffsetY = 1; ovX.fillStyle = side[1]; ovX.fillRect(o.x - 5, y, 10, 10);
      ovX.fillText(t, o.x, y - 7); if (d < 6000) { ovX.fillText(a.name, o.x, y - 23); }
      ovX.shadowColor = 'transparent'; ovX.shadowBlur = ovX.shadowOffsetY = 0;
    }
  }
  function drawPath() {
    const w = down.way; if (!w || cur.onGround || watching()) return; const a = w.a;
    for (let k = 0; k < 7; k++) {
      const gap = 250 + k * k * 95 + k * 330; if (gap > w.gap - 60) break; const u = (w.aim - gap) * w.e, y = a.y + 3 + gap * 0.0524, half = 16 + gap * 0.012, P = []; let ok = true;
      for (const [s, h] of [[-1, -0.6], [1, -0.6], [1, 0.6], [-1, 0.6]]) { const o = project(a.x + a.fx * u + a.rx * half * s, y + half * h, a.z + a.fz * u + a.rz * half * s, mark); if (!o.front) { ok = false; break; } P.push([o.x, o.y]); }
      if (!ok) continue; const off = Math.abs(w.side) < 60 && Math.abs(cur.p.y - a.y - 3 - w.gap * 0.0524) < 25 + w.gap * 0.012; ovX.strokeStyle = off ? 'rgba(120,230,150,.85)' : 'rgba(255,193,99,.8)'; ovX.lineWidth = Math.max(1, 2.6 - k * 0.25); ovX.beginPath(); P.forEach((p, i) => i ? ovX.lineTo(p[0], p[1]) : ovX.moveTo(p[0], p[1])); ovX.closePath(); ovX.stroke();
    }
  }
  function readInput(dt) {
    let pull = axis('KeyS', 'KeyW') * (cfg.invert ? -1 : 1), bank = axis('KeyD', 'KeyA'), rud = axis('ArrowRight', 'ArrowLeft') || pad.r;
    // While you steer a missile the same keys (or the left stick) belong to it. The plane gets them back after the hit, once they were let go
    const C = shotCam, mine = watching() && steered(); if (mine) C.hand = true; else if (!(C.on && C.hold > 0) && !pull && !bank && !rud && !pad.used) C.hand = false;
    if (C.hand) { if (mine) { const k = 0.8 * dt * grip; FS.combat.steer(C.m, clamp(bank + rud + pad.x, -1, 1) * k, -clamp(pull + pad.y, -1, 1) * k); } pull = bank = rud = pad.x = pad.y = pad.r = 0; pad.used = false; }
    input.nz = null;
    if (auto) rud = fly2(dt, pull, bank);
    else if (pad.used) { kb.a = 0; input.e = pad.y; input.a = pad.x; if (mouse()) aimAtNose(); }
    else if (mouse()) {                                        // the mouse keeps the plane; keys only push while they are held
      if (pull) pushAim(pull, dt);
      // Rolled onto the back with the keys and let go: it stays there, and steers upside down, until the keys roll it again or the point lies far away
      if (bank || cur.onGround) { flip.on = false; flip.key = !!bank; } else if (flip.key) { flip.key = false; flip.on = Math.abs(cur.bank) > 95 && (!cur.spec.liner || cur.spec.arcade); }
      rud = steer(dt, rud); kb.a = ramp(kb.a, bank, dt * 1.4); const w = Math.abs(kb.a); if (w > 0.01) input.a = input.a * (1 - w) + kb.a * w * 0.8;
    }
    else {
      input.e = ramp(input.e, pull, dt);
      kb.a = ramp(kb.a, bank, dt * (cur.spec.fbw ? 0.8 : 1));
      input.a = cur.spec.fbw ? kb.a * Math.abs(kb.a) * 0.85 : kb.a;     // a tap is a small bank, holding the key a fast roll
      if (stickMode() && !pull && !bank) {                       // soft in the middle, full travel at the edge
        const curve = v => v * (0.35 + 0.65 * Math.abs(v)); input.e = curve(vs.y); input.a = curve(vs.x);
      } else if (stickMode()) { vs.x = input.a; vs.y = input.e; }
    }
    if (rud === 0 && !cur.onGround && !cur.spec.fbw) rud = clamp((cur.beta || 0) * 2, -0.4, 0.4); // feet that keep the ball centred
    input.r = ramp(input.r, rud, dt);
    const lever = axis('ArrowUp', 'ArrowDown') * 0.5 * dt; if (!input.rev) input.thr = clamp(input.thr + lever, 0, 1);
    input.trim = clamp(input.trim + axis('KeyT', 'KeyY') * 0.25 * dt, -1, 1);
    if (holdBrake && (input.thr > 0.08 || keys.has('Space'))) holdBrake = false; // parking brake lets go with power
    input.brake = holdBrake || keys.has('Space') ? 1 : 0;
    // Held: the throttle keys now set how hard it pushes back. It starts at the power that was set, at least half
    { const held = keys.has('ShiftLeft'); if (held && !input.rev) input.revK = Math.max(0.5, input.thr); input.rev = held; if (held) input.revK = clamp(input.revK + lever, 0, 1); }       // the levers come back first; in the air they return to where they were
    if (input.rev) { if (thrWas === null && !cur.onGround) thrWas = input.thr; input.thr = Math.max(0, input.thr - 2.5 * dt); } else if (thrWas !== null) { if (!cur.onGround) input.thr = thrWas; thrWas = null; }
    if (cur.spec.VTOL) {                                      // on its jets the same keys mean something else: speed, side step, height, turn
      const on = input.vtol && cur.hov > 0.2; if (on) input.thr = 0.75;
      input.vf = on ? clamp((C.hand ? 0 : axis('KeyW', 'KeyS')) - pad.y, -1, 1) : 0; input.vs = on ? clamp(bank + pad.x, -1, 1) : 0; input.vy = on ? clamp(axis('ArrowUp', 'ArrowDown') + pad.up, -1, 1) : 0;
      const off = mouse() ? ((aim.h - cur.hdg / DEG + 3 * Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI : 0; input.vr = on ? clamp((C.hand ? 0 : axis('ArrowRight', 'ArrowLeft') || pad.r) + off * 1.6, -1, 1) : 0;
      if (on && mouse() && !C.hand && axis('ArrowRight', 'ArrowLeft')) aim.h = cur.hdg / DEG;
    }
    // The darker it gets, the weaker and later the hands (only weaker with the mouse: a delay inside that steering would make it swing and roll over); out cold there is nothing. Afterwards the strength comes back in about three seconds
    const able = cur.out > 0 ? 0 : 1 - clamp((cur.dim - 0.72) / 1.1, 0, 1); grip = able < grip ? able : Math.min(able, grip + dt * 0.33);
    if (grip < 0.999) {
      const w = grip * grip * (3 - 2 * grip), lag = 1 - Math.exp(-dt / (0.03 + (mouse() || auto ? 0 : 1.1 * (1 - w)))), rest = cur.spec.fbw || mouse() ? 1 : null;
      for (const k of ['e', 'a', 'r']) { weak[k] += (input[k] * w - weak[k]) * lag; input[k] = weak[k]; }
      const nz = input.nz == null ? rest : rest + (input.nz - rest) * w; if (nz != null) { weak.nz += (nz - weak.nz) * lag; input.nz = weak.nz; }
      input.thr = clamp(weak.thr + (input.thr - weak.thr) * w, 0, 1); for (const k of ['vf', 'vs', 'vy', 'vr']) if (input[k]) input[k] *= w;
      if (w < 0.25) { fireGun = fireMissile = false; keys.delete('KeyQ'); keys.delete('KeyE'); }
      if (w < 0.05) { input.nz = rest; input.e = input.a = input.r = 0; }
    } else { weak.e = input.e; weak.a = input.a; weak.r = input.r; weak.nz = input.nz ?? 1; }
    weak.thr = input.thr;
    if (pad.brake) { holdBrake = false; input.brake = 1; }
    if (fireMissile && FS.combat.missiles < before) fireMissile = false;             // one click, one bomb
    input.gun = fireGun || keys.has('KeyQ') || pad.gun; input.missile = fireMissile || keys.has('KeyE') || pad.missile; input.flare = keys.has('KeyX') || pad.flare; input.cobra = (keys.has('KeyU') || pad.cobra) && cur.dim < 0.9;
    if (cur.cob > 0) { input.nz = null; input.e = input.a = 0; }
  }
  const aimDir = (a, out) => out.set(Math.sin(a.h) * Math.cos(a.p), Math.sin(a.p), -Math.cos(a.h) * Math.cos(a.p));
  // The hand trembles; the plane should not. Two soft steps take the tremble out of the aim point before the plane follows it.
  const calm = { h: 0, p: 0, h1: 0, p1: 0, of: null, busy: 0, lh: 0, lp: 0, vh: 0, vp: 0, uh: 0, up: 0 };
  const led = { h: 0, p: 0 };
  function settleAim(c, dt) {
    if (calm.of !== c || Math.abs(aim.h - calm.h) > 3.5 || Math.abs(aim.p - calm.p) > 2.6) { calm.of = c; calm.h = calm.h1 = calm.lh = aim.h; calm.p = calm.p1 = calm.lp = aim.p; calm.vh = calm.vp = calm.uh = calm.up = calm.busy = 0; }
    // vh, vp: how the point really moves (following a target). busy: only the tremble on top of that. Following stays exact, tremble is ignored.
    const mh = (aim.h - calm.lh) / Math.max(dt, 1e-3), mp = (aim.p - calm.lp) / Math.max(dt, 1e-3); calm.lh = aim.h; calm.lp = aim.p;
    const s1 = 1 - Math.exp(-dt * 4), s2 = 1 - Math.exp(-dt * 2.6);
    calm.uh += (clamp(mh, -1.2, 1.2) - calm.uh) * s1; calm.up += (clamp(mp, -1.2, 1.2) - calm.up) * s1; calm.vh += (calm.uh - calm.vh) * s2; calm.vp += (calm.up - calm.vp) * s2;
    const shake = Math.min(1, (Math.abs(mh - calm.uh) + Math.abs(mp - calm.up)) / 0.12);
    calm.busy += (shake - calm.busy) * (1 - Math.exp(-dt * (shake > calm.busy ? 10 : 1.5)));
    const wait = (c.spec.fbw ? 0.12 : 0.08) * (0.45 + 0.55 * calm.busy), k = 1 - Math.exp(-dt / wait);
    calm.h1 += (aim.h - calm.h1) * k; calm.p1 += (aim.p - calm.p1) * k; calm.h += (calm.h1 - calm.h) * k; calm.p += (calm.p1 - calm.p) * k;
  }
  // Turns the aim point into stick: bank until it is above the nose, then pull. Close to it, level the wings.
  // ---------- spy camera of the SR-71: sits under its belly, looks at one place on the ground and holds it while the plane passes over ----------
  const spy = { on: false, x: 0, z: 0, zoom: 3, wide: 1000, snap: false, shots: [], seen: new Set() };
  function spyCamera(on) {
    if (startOpts.type !== 'sr71') { note('No spy camera', 'Only the SR-71 Blackbird has one', 3); return; }
    if (on && (cur.onGround || cur.agl < 800)) { note('Too low', 'The camera works from 800 m up', 3); return; }
    spy.on = on; camSnap = true; canvas.classList.toggle('film', on); fireGun = fireMissile = freeLook = false; if (!on) return;
    spy.x = cur.p.x; spy.z = cur.p.z; if (!auto) autopilot(true); note('Spy camera', `Mouse aims, wheel zooms, left click takes the picture, ${keyName('Enter')} closes`, 6);
  }
  function spyView() {
    const v = Math.max(1, Math.hypot(S.v.x, S.v.z)), fx = S.v.x / v, fz = S.v.z / v, along = (spy.x - S.p.x) * fx + (spy.z - S.p.z) * fz, most = Math.max(600, S.agl * 0.55);
    if (along < -most) { spy.x = S.p.x + fx * most * 0.7; spy.z = S.p.z + fz * most * 0.7; }                                    // passed: the mirror swings forward to the next place
    const dx = spy.x - S.p.x, dz = spy.z - S.p.z, d = Math.hypot(dx, dz), lim = most * 1.25; if (d > lim) { spy.x = S.p.x + dx / d * lim; spy.z = S.p.z + dz / d * lim; }
    spy.wide = Math.max(180, S.agl * 0.62 / spy.zoom); world.ground(spy.x, spy.z, gnd);
    // The line from the belly to the place. From high up the picture is taken further down on that same line, with a wider lens: it looks the same,
    // but trees, vehicles and buildings are still drawn there
    t1.set(S.p.x - spy.x, S.p.y - 1.5 - gnd.h, S.p.z - spy.z); const all = Math.max(1, t1.length()), high = Math.min(all, Math.max(1500, Math.min(spy.wide * 1.2, 4500))); t1.multiplyScalar(1 / all);
    cam.x = spy.x + t1.x * high; cam.z = spy.z + t1.z * high; cam.y = gnd.h + t1.y * high; const fov = 2 * Math.atan(spy.wide / 2 / high) * DEG;
    const b = S.hdg / DEG; t2.set(Math.sin(b), clamp(((spy.x - S.p.x) * Math.sin(b) - (spy.z - S.p.z) * Math.cos(b)) / Math.max(1, S.agl), 0, 1), -Math.cos(b)); camera.quaternion.setFromRotationMatrix(lookM.lookAt(t1, ORIGIN, t2)); world.ground(cam.x, cam.z, gnd); cam.y = Math.max(cam.y, gnd.h + 2);
    if (Math.abs(camera.fov - fov) > 0.01 || camera.near !== 5) { camera.fov = fov; camera.near = 5; camera.updateProjectionMatrix(); } camSnap = true; return true;
  }
  const ORIGIN = new THREE.Vector3();
  function spyMarks() {
    const w = uw, h = uh, c = 'rgba(240,240,232,.85)'; ovX.strokeStyle = ovX.fillStyle = c; ovX.lineWidth = 1.5; ovX.strokeRect(w * 0.12, h * 0.1, w * 0.76, h * 0.72); ovX.beginPath(); ovX.moveTo(w / 2 - 22, h / 2); ovX.lineTo(w / 2 + 22, h / 2); ovX.moveTo(w / 2, h / 2 - 22); ovX.lineTo(w / 2, h / 2 + 22); ovX.stroke();
    ovX.font = `600 15px ${family()}`; ovX.textAlign = 'left'; ovX.fillText(`${Math.round(S.alt / 10) * 10} m high   picture ${Math.round(spy.wide)} m wide   ${spy.shots.length} picture${spy.shots.length === 1 ? '' : 's'}, ${spy.seen.size} targets found`, w * 0.12 + 12, h * 0.1 + 24);
    for (const s of FS.ground.sites || []) for (const u of s.units) if (u.alive && Math.abs(u.p.x - spy.x) < spy.wide && Math.abs(u.p.z - spy.z) < spy.wide && spy.seen.has(u)) { project(u.p.x, u.p.y, u.p.z, mark); if (mark.front) { ovX.strokeStyle = '#FFC163'; ovX.strokeRect(mark.x - 11, mark.y - 11, 22, 22); } }
  }
  function spyShot() {                                         // straight after drawing, while the picture is still there
    spy.snap = false; const c = document.createElement('canvas'); c.width = 320; c.height = 200; const g = c.getContext('2d'), e = renderer.domElement, k = Math.min(e.width * 0.76 / 320, e.height * 0.72 / 200); g.filter = 'grayscale(1) contrast(1.25)'; g.drawImage(e, e.width / 2 - 160 * k, e.height * 0.46 - 100 * k, 320 * k, 200 * k, 0, 0, 320, 200);
    const names = {}, a = camera.aspect; let n = 0; for (const s of FS.ground.sites || []) for (const u of s.units) { if (!u.alive || Math.abs(u.p.z - spy.z) > spy.wide / 2 * a || Math.abs(u.p.x - spy.x) > spy.wide / 2 * a) continue; project(u.p.x, u.p.y, u.p.z, mark); if (!mark.front || mark.x < uw * 0.12 || mark.x > uw * 0.88 || mark.y < uh * 0.1 || mark.y > uh * 0.82) continue; if (spy.wide > 2600) continue; if (!spy.seen.has(u)) { spy.seen.add(u); n++; } s.known = true; names[u.name] = (names[u.name] || 0) + 1; }
    const text = Object.entries(names).map(([t, q]) => `${q} × ${t.toLowerCase()}`).join(', ') || 'nothing military'; spy.shots.unshift({ c, text: `${Math.round(spy.wide)} m across: ${text}` }); if (spy.shots.length > 12) spy.shots.pop(); FS.sound.click(); note(n ? `${n} new target${n > 1 ? 's' : ''} photographed` : 'Picture taken', text + '. All pictures are in the logbook', 4);
  }
  // ---------- autopilot: flies the route of the map, or straight on. It moves the aim point the way a calm hand would ----------
  let auto = null; const hop = { x: 0, z: 0 };
  function autopilot(on, why) {
    if (!on) { if (auto) { auto = null; aimAtNose(); trimE = 0; note('Autopilot off', why || '', 3); } return; }
    if (cur.onGround || cur.hov > 0 || cur.agl < 60) { note('Not now', 'The autopilot takes over in the air, from 60 m up', 3); return; }
    const K = cur.spec, R = FS.map.route; if (R.at >= R.list.length) R.at = 0; aimAtNose();
    auto = { h: cur.hdg / DEG, y: cur.p.y, v: clamp(cur.ias, K.Vs1 * 1.35, Math.min(K.Vno, K.Vs1 * 3.2)), climb: clamp(cur.vs / Math.max(cur.tas, 30), -0.3, 0.4) };
    note('Autopilot', R.list.length ? `Flies your route of ${R.list.length} point${R.list.length > 1 ? 's' : ''}. ${keyName('Slash')} or the stick takes it back` : `Holds course and height. Set a route on the map (${keyName('KeyM')})`, 5);
  }
  function fly2(dt, pull, bank) {
    const c = cur, K = c.spec, R = FS.map.route;
    if (pull || bank || pad.used || c.onGround || c.out > 0 || c.cob > 0 || input.vtol) { autopilot(false, c.onGround ? '' : 'You have the controls'); return 0; }
    if (FS.map.follow(c)) { const n = R.list.length; FS.sound.beep(880, 0.08); if (R.at >= n) { auto.h = c.hdg / DEG; auto.y = c.p.y; note('Route flown', `Holding course. ${target.name} is ${km(Math.hypot(target.x - c.p.x, target.z - c.p.z))} km away`, 5); } else note(`Point ${R.at} of ${n}`, '', 2); }
    const p = R.list[R.at], v = Math.max(30, Math.hypot(c.v.x, c.v.z)); let h = auto.h, y = auto.y, d = v * 20;
    if (p) {                                                    // come back to the line between the points, not only to its end
      const a = R.list[R.at - 1], dx = p.x - c.p.x, dz = p.z - c.p.z; d = Math.hypot(dx, dz); y = p.h; hop.x = p.x; hop.z = p.z;
      if (a) { const lx = p.x - a.x, lz = p.z - a.z, l = Math.hypot(lx, lz) || 1, at = ((c.p.x - a.x) * lx + (c.p.z - a.z) * lz) / l + v * 12; if (at > 0 && at < l) { hop.x = a.x + lx / l * at; hop.z = a.z + lz / l * at; } }
      h = Math.atan2(hop.x - c.p.x, -(hop.z - c.p.z));
    }
    let need = -1e9; for (let i = 1; i <= 7; i++) { const s = v * i * 3; need = Math.max(need, world.H(c.p.x + c.v.x / v * s, c.p.z + c.v.z / v * s) + 180 + s * 0.02); }           // hills ahead
    y = Math.max(y, need); const up = clamp((y - c.p.y) / Math.max(v * 9, 500), -0.2, 0.32) * (c.ias < K.Vs1 * 1.25 && y > c.p.y ? 0.2 : 1); auto.climb += clamp((up - auto.climb) * 0.9, -3 / v, 5 / v) * dt;                         // pushes over with a third of a g at most, or it would roll on its back to pull
    const turn = 2 * Math.PI, hdg = c.hdg / DEG, wrap = a => ((a + 3 * Math.PI) % turn + turn) % turn - Math.PI;
    // The commanded course turns at the rate of a 40 degree bank, starting and stopping softly; the plane follows it
    if (auto.c === undefined) { auto.c = hdg; auto.r = 0; } const fast = 8.2 / v, left = wrap(h - auto.c), want = clamp(left * 0.35, -fast, fast); auto.r += clamp(want - auto.r, -fast * 0.5 * dt, fast * 0.5 * dt); auto.c += auto.r * dt; auto.c = hdg + clamp(wrap(auto.c - hdg), -0.3, 0.3); aim.h = auto.c; aim.p = auto.climb;
    const power = clamp(input.thr + ((auto.v - c.ias) * 0.03 - (c.ias - (auto.was ?? c.ias)) / Math.max(dt, 1e-3) * 0.02) * dt * 2, 0.05, K.TAB ? 0.8 : 1); auto.was = c.ias; input.thr = power;
    if (!mouse()) camAim.h = aim.h; input.e = 0; return steer(dt, 0);
  }
  // Mouse and autopilot never roll the plane onto its back by themselves: past the limit the stick goes against the roll, and an inverted plane is
  // turned upright the short way. Only aiming steeply up or down (a loop, a dive), aiming far away from the nose, or the bank keys go further
  function upright(c, a, off) {
    const free = Math.max(clamp((Math.abs(led.p) - 0.8) / 0.25, 0, 1), c.spec.liner ? 0 : clamp((off - 0.75) / 0.4, 0, 1), clamp((Math.abs(c.pitch) - 58) / 14, 0, 1)); if (free >= 1) return a;
    const lim = c.spec.liner ? 72 : c.spec.fbw ? 86 : 80, damp = c.w.z * 0.3, right = clamp((lim - c.bank) * 0.05 + damp, -1, 1), left = clamp((-lim - c.bank) * 0.05 + damp, -1, 1);
    return a + (clamp(a, Math.min(left, right), Math.max(left, right)) - a) * (1 - free);
  }
  const flip = { on: false, key: false };
  function steer(dt, rud) {
    const c = cur, fast = c.spec.fbw;
    aimQ.set(c.q.x, c.q.y, c.q.z, c.q.w);
    const tilt = aimL.set(1, 0, 0).applyQuaternion(aimQ).y;    // + = right wing up
    // In the air A and D move the aim point sideways, a little ahead of the nose, so the plane banks into the turn. As plain
    // rudder they would push the nose away from the point and the steering would roll the other way to get back.
    if (rud && !c.onGround) {
      const ahead = ((aim.h - c.hdg / DEG + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
      if (ahead * rud < 0.45) aim.h += rud * 1.2 * dt;
      rud = 0;
    }
    settleAim(c, dt);
    // the smoothing lags; add back what the point has moved meanwhile
    const late = (c.spec.fbw ? 0.24 : 0.16) * (0.45 + 0.55 * calm.busy) * (1 - 0.8 * calm.busy); led.h = calm.h + calm.vh * late; led.p = calm.p + calm.vp * late;
    if (down.lift && !c.onGround) { const p = led.p; led.p += down.lift; aimDir(led, aimV); led.p = p; } else aimDir(led, aimV);       // on the way in the plane flies to where you point, not only its nose
    aimL.copy(aimV).applyQuaternion(aimQ.invert());
    const x = aimL.x, y = aimL.y, off = Math.acos(clamp(-aimL.z, -1, 1));
    if (flip.on && off > 0.55) flip.on = false;
    if (c.onGround) {
      trimE = 0; input.a = 0;
      input.e = c.ias > 0.7 * c.spec.Vs0 ? clamp(y * 5, 0, 1) : 0;
      return rud || clamp(x * 3, -1, 1);
    }
    if (fast) { steerFast(c, dt); return rud || (c.spec.liner ? 0 : clamp(x * 7, -0.8, 0.8) * (1 - Math.min(1, off / 0.35))); }
    let e = y * 3.5;
    {                                                          // without a flight computer: slow trim, damping, stall guard
      trimE = off < 0.3 ? clamp(trimE + y * 1.5 * dt, -0.7, 0.7) : trimE * (1 - dt);
      e += trimE - c.w.x * 0.6;
      if (c.stall > 0.1) e = Math.min(e, 0.15 - 0.5 * c.stall);
    }
    const near = 1 - Math.min(1, off / 0.27);
    input.e = clamp(e, -1, 1);
    const roll = clamp(clamp(x * (3.4 + 2.2 * (1 - calm.busy)), -1, 1) * (flip.on ? -0.3 : 1) * (1 - near) + tilt * (flip.on ? -1.2 : 1.2 * near) + c.w.z * 0.35, -1, 1);
    input.a += (roll - input.a) * (1 - Math.exp(-dt * 9)); if (!flip.on) input.a = upright(c, input.a, off);
    return clamp(x * 4, -0.45, 0.45) * near + clamp((c.beta || 0) * 2, -0.4, 0.4) * (1 - near);   // feet: point the nose when close, else keep the ball centred
  }
  // Planes with a flight computer: work out which way and how hard the path must bend, roll the lift there, ask for that load.
  // The turn never asks for more than the plane's roll rate can follow, so it settles without swinging.
  const sAcc = new THREE.Vector3(), sF = new THREE.Vector3(), sU = new THREE.Vector3(), sR = new THREE.Vector3();
  // It steers by the flight path, not the nose: the nose sits a little above the path (below it at high speed), so every roll
  // swings it sideways, and chasing that swing makes the plane rock. sLag brings the nose onto the point slowly instead.
  const sLag = new THREE.Vector3(), sTmp = new THREE.Vector3();
  let sFor = null;
  function steerFast(c, dt) {
    const K = c.spec, G = 9.81;
    aimQ.set(c.q.x, c.q.y, c.q.z, c.q.w);
    sF.set(0, 0, -1).applyQuaternion(aimQ); sU.set(0, 1, 0).applyQuaternion(aimQ); sR.set(1, 0, 0).applyQuaternion(aimQ);
    sTmp.set(c.v.x - c.wind.x, c.v.y, c.v.z - c.wind.z);
    if (sTmp.lengthSq() > 100) {
      sTmp.normalize();
      if (sFor !== c) { sFor = c; sLag.subVectors(sF, sTmp); }
      sAcc.subVectors(sF, sTmp); sLag.lerp(sAcc, 1 - Math.exp(-0.7 * dt));
      sF.addVectors(sTmp, sLag).normalize();
    }
    const off = Math.acos(clamp(aimV.dot(sF), -1, 1));
    const still = 1 - calm.busy, quick = clamp(K.PMAX * (0.36 + 0.24 * still), 0.25, 1.35 + 0.85 * still), side = K.liner && !K.arcade ? K.bomber ? 2.2 : 1.2 : K.GMAX;
    sAcc.copy(aimV).addScaledVector(sF, -aimV.dot(sF));
    if (sAcc.lengthSq() < 1e-8) { if (off > 1) sAcc.copy(sU); else sAcc.set(0, 0, 0); } else sAcc.normalize();
    sAcc.multiplyScalar(Math.min(off * quick * Math.max(c.tas, 30), side * G));
    // From the seat a point below the nose is reached by pushing, all the way round if the hand keeps on: past 60 degrees down the rules for the
    // outside view (which way is up, which way round is shorter) would throw the wings from side to side
    let bunt = 0, buntN = 0, buntA = 0;
    {
      const x = aimV.dot(sR), y = aimV.dot(sU), beside = Math.atan2(Math.abs(x), -y), ahead = -aimV.dot(sTmp.set(0, 0, 1).applyQuaternion(aimQ)), low = Math.atan2(-y, ahead), steepOr = Math.max(clamp((Math.max(Math.abs(led.p), Math.abs(c.pitch) / DEG) - 0.75) / 0.2, 0, 1), clamp((off - 0.25) / 0.15, 0, 1));
      bunt = clamp((1.15 - beside) / 0.4, 0, 1) * steepOr * clamp((low - 0.004) / 0.02, 0, 1) * (view === 1 ? 1 : Math.max(clamp((sU.y - 0.12) / 0.3, 0, 1), clamp((Math.abs(c.pitch) - 50) / 15, 0, 1)));       // outside, a plane in a steep bank rolls instead
      // Steers the nose itself, not the path: the wings push at a steep angle, and the nose would spring back by that angle once it lets go
      const fall = (c.g - sU.y) * G / Math.max(c.tas, 40), bend = K.fbw && c.ias > 40 ? 0.6125 * c.ias * c.ias * K.S * K.CLA / (K.M * G) : 0, rate = -Math.min(2.2 * low, 0.7);
      buntN = clamp(bend ? c.g + bend * (rate - fall) / 4 : sAcc.dot(sU) / G + sU.y, -(K.GPUSH || K.GMIN || 1), 2); buntA = clamp(-Math.atan2(x, -y) * 1.6 / K.PMAX, -0.45, 0.45);
    }
    // Small sideways corrections get a gentle bank and some rudder, or every twitch of the hand would throw the wings over.
    const soft = off / (off + 0.03 + 0.3 * calm.busy);
    sAcc.x *= soft; sAcc.z *= soft;
    // The shortest way to a point far to the side leads over the top; keep the turn at the height the point asks for instead
    sAcc.y += clamp((led.p - Math.asin(clamp(sF.y, -1, 1))) * 2.5, -1, 1) * clamp((off - 0.4) / 0.6, 0, 1) * clamp((1.2 - Math.abs(led.p)) / 0.3, 0, 1) * 4.5 * G;
    // Turn along with a moving point instead of running after it
    const follow = 0.75 * Math.max(c.tas, 30) * (1 - 0.9 * calm.busy), ch = Math.cos(led.h), sh = Math.sin(led.h), cp = Math.cos(led.p), sp = Math.sin(led.p);
    sAcc.x += follow * (calm.vh * ch * cp - calm.vp * sh * sp); sAcc.y += follow * calm.vp * cp; sAcc.z += follow * (calm.vh * sh * cp + calm.vp * ch * sp);
    if (sAcc.length() > side * G) sAcc.setLength(side * G);
    sAcc.y += G;
    // A point below the nose is reached by pushing the nose down with level wings, not by rolling over to pull: for the bank, the lift always
    // counts as upward. Only a very steep dive or a loop may turn the plane over
    const steep = Math.max(clamp((Math.abs(led.p) - 1.2) / 0.2, 0, 1), clamp((Math.abs(c.pitch) - 62) / 14, 0, 1)), 
      down = 0.8 + Math.max(0, Math.min(K.GPUSH || K.GMIN || 1, 2.6) - 0.8) * clamp((off - 0.06) / 0.25, 0, 1), push = Math.max(sAcc.dot(sU), -down * G * (1 - steep) - 3 * G * steep);      // a point well below is pushed for hard, a near one gently
    if (sAcc.y < G) {                                          // and only as much bank as the point really lies to the side
      const aside = Math.abs(nearTo(led.h - Math.atan2(sF.x, -sF.z), 0)) * Math.cos(led.p), k = 1 - (1 - clamp(aside / 0.35, 0, 1)) * clamp((G - sAcc.y) / G, 0, 1) * (1 - steep);
      sAcc.x *= k; sAcc.z *= k; sAcc.y += (G - sAcc.y) * (1 - steep);
    }
    const u = sAcc.dot(sU), r = sAcc.dot(sR);
    if (flip.on) {                                             // on its back: the lift points out of the belly, the wings roll so that this side looks where the lift must go
      const turn = Math.atan2(-r, Math.max(-u, 0.9 * G)) * clamp(K.PMAX * (0.85 + 0.45 * still), 1.2, 3.2 + 1.7 * still); input.a += (clamp(turn / K.PMAX, -0.8, 0.8) - input.a) * (1 - Math.exp(-dt * (10 + 8 * still)));
      input.nz = Math.max(u / G, -(K.GPUSH || K.GMIN || 1)); input.e = clamp((input.nz - 1) / (K.GMAX - 1), -1, 1); return;
    }
    // Bank: near the aim point only the sideways part decides, against at least 1 g of lift. Otherwise a point slightly below the
    // nose leaves almost no lift to steer with and the wings swing wildly. Far away the whole lift is rolled to the target.
    const wide = clamp((off - 0.25) / 0.4, 0, 1), up = Math.max(u, 0.9 * G) * (1 - wide) + u * wide;
    const turn = Math.atan2(r, up) * clamp(K.PMAX * (0.85 + 0.45 * still), 1.2, 3.2 + 1.7 * still) * Math.min(1, Math.hypot(up, r) / (0.7 * G));
    input.a += (clamp(turn / K.PMAX, -0.7 - 0.3 * still, 0.7 + 0.3 * still) - input.a) * (1 - Math.exp(-dt * (10 + 8 * still)));      // eases into and out of a roll
    input.a = upright(c, input.a, off);
    input.nz = push / G;
    if (bunt > 0) { input.nz += (buntN - input.nz) * bunt; input.a += (buntA - input.a) * bunt; }
    input.e = clamp((input.nz - 1) / (K.GMAX - 1), -1, 1);
  }

  // ---------- cameras ----------
  const cam = { x: 0, y: 0, z: 0 }; FS.eye = cam;
  let camSnap = true, circle = 0;
  const q = new THREE.Quaternion(), qLook = new THREE.Quaternion(), eul = new THREE.Euler(0, 0, 0, 'YXZ');
  const f = new THREE.Vector3(), fs = new THREE.Vector3(0, 0, -1), t1 = new THREE.Vector3(), t2 = new THREE.Vector3();
  const gnd = { h: 0, nx: 0, ny: 1, nz: 0, water: false };

  // ---------- missile camera: rides behind the last missile or bomb, then stays for a blink to see the hit, then goes back to the plane ----------
  const shotCam = { on: false, auto: false, hand: false, no: 0, zoom: 1, zoomTo: 1, m: null, hold: 0, t: 0, big: false, p: new THREE.Vector3(), d: new THREE.Vector3(0, 0, -1) }, watching = () => shotCam.on && (shotCam.m || shotCam.hold > 0) && mode === 'fly';
  const steered = () => FS.combat.steers(shotCam.m);
  function watch(m, keep) { const C = shotCam; if (!C.m && !(C.hold > 0)) keepView(); C.m = m; C.vx = C.vy = 0; C.id = m.no; C.no = Math.max(C.no, m.no); C.hold = 0; C.d.copy(m.v).normalize(); if (!keep) look.x = look.y = 0; }
  // The missile camera borrows the direction you look in. What you saw before comes back when it ends; where you aim is never touched
  const before2 = { x: 0, y: 0, kept: false };
  function keepView() { if (before2.kept) return; before2.x = look.x; before2.y = look.y; before2.kept = true; }
  function backView() { if (before2.kept) { look.x = before2.x; look.y = before2.y; before2.kept = false; } }
  // The next of all your missiles and bombs in the air; also switches the camera on
  function nextShot() {
    const C = shotCam, L = FS.combat.flying; if (!L.length) { note('Nothing in the air', 'Fire a missile or drop a bomb first', 2.5); return; }
    C.on = true; const i = (L.indexOf(C.m) + 1) % L.length; watch(L[i], !!C.m); note(`${L[i].name || 'Missile'}, ${i + 1} of ${L.length}`, steered() ? `Mouse or ${steerKeys()} steer it` : '', 2.5);
  }
  const steerKeys = () => ['KeyW', 'KeyA', 'KeyS', 'KeyD'].map(keyName).join(' ');
  function shotMarks() {
    const b = box2; if (b.w) {
      ovX.strokeStyle = 'rgba(242,239,230,.75)'; ovX.lineWidth = 1.5; ovX.strokeRect(b.x, b.y, b.w, b.h); ovX.font = `600 13px ${family()}`; ovX.textAlign = 'left'; ovX.fillStyle = '#F2EFE6'; ovX.fillText(FS.antiair.on ? 'At the gun' : `Your plane   ${Math.round(S.ias * KT)} kt   ${Math.round(S.alt)} m`, b.x, b.y + b.h + 18);
      if (view === 1 && !FS.antiair.on) { const y = b.y + b.h * 0.418; ovX.beginPath(); ovX.moveTo(b.x + b.w / 2 - 9, y); ovX.lineTo(b.x + b.w / 2 + 9, y); ovX.stroke(); } if (S.agl < 300 && S.vs < -3) { ovX.fillStyle = '#FF6A4D'; ovX.textAlign = 'center'; ovX.fillText('PULL UP', b.x + b.w / 2, b.y + 22); }
    }
    const m = shotCam.m; if (!m) return; const L = FS.combat.flying;
    ovX.strokeStyle = ovX.fillStyle = '#F2EFE6'; ovX.lineWidth = 2; ovX.font = `600 13px ${family()}`; ovX.textAlign = 'left';
    world.ground(m.p.x, m.p.z, gnd); ovX.fillText(`${m.name || 'Missile'}${L.length > 1 ? `, ${L.indexOf(m) + 1} of ${L.length}` : ''}   ${Math.round(m.v.length() * 3.6)} km/h   ${Math.max(0, Math.round(m.p.y - gnd.h))} m above the ground`, b.x, b.y + b.h + 38); ovX.textAlign = 'center';
    // The marks lie on the first hill in the way, never behind it
    if (!steered()) return; if (stickMode()) { const cx = uw / 2, cy = uh / 2, R = 90; ovX.strokeStyle = 'rgba(242,239,230,.35)'; ovX.lineWidth = 1.5; ovX.strokeRect(cx - R, cy - R, 2 * R, 2 * R); ovX.strokeStyle = '#FFC163'; ovX.beginPath(); ovX.arc(cx + (shotCam.vx || 0) * R, cy + (shotCam.vy || 0) * R, 7, 0, 7); ovX.stroke(); ovX.strokeStyle = '#F2EFE6'; ovX.lineWidth = 2; } const under = (v, s) => world.H(m.p.x + v.x * s, m.p.z + v.z * s) > m.p.y + v.y * s, ahead = (v, k, id) => {
      for (let s = 40; s < k; s += 40) if (under(v, s)) { let a = s - 40, b = s; for (let i = 0; i < 9; i++) { const c = (a + b) / 2; if (under(v, c)) b = c; else a = c; } k = b; break; }          // found to the metre, and it glides: steps of 40 m made the circle jump
      const was = shotCam[id]; k = shotCam[id] = was > 0 && shotCam.kOf === m.no ? was + (k - was) * 0.12 : k; return project(m.p.x + v.x * k, m.p.y + v.y * k, m.p.z + v.z * k, mark); };
    if (ahead(t2.copy(m.v).normalize(), 1500, 'k1').front) { ovX.beginPath(); ovX.moveTo(mark.x - 16, mark.y); ovX.lineTo(mark.x - 5, mark.y); ovX.moveTo(mark.x + 5, mark.y); ovX.lineTo(mark.x + 16, mark.y); ovX.moveTo(mark.x, mark.y - 16); ovX.lineTo(mark.x, mark.y - 5); ovX.moveTo(mark.x, mark.y + 5); ovX.lineTo(mark.x, mark.y + 16); ovX.stroke(); }       // where it flies
    { const f = ahead(m.aim, 1500, 'k2').front; shotCam.kOf = m.no; if (f) { ovX.strokeStyle = '#FFC163'; ovX.beginPath(); ovX.arc(mark.x, mark.y, 22, 0, 7); ovX.stroke(); } }                  // where you steer it
  }
  // Small picture at the top left while you watch the missile: your plane in the view you fly it in, from behind or from the seat
  const eye2 = new THREE.PerspectiveCamera(62, 16 / 9, 1, 30000), box2 = { x: 32, y: 24, w: 0, h: 0 }; let turn2 = 0, far2 = 0; const q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion();
  // Which of the two shows, and since when: after a pause or a change the first picture is always a fresh one, never the last of the other
  let who2 = '', when2 = -9; const start2 = who => { if (who2 !== who || clock - when2 > 0.25) turn2 = 0; who2 = who; when2 = clock; box2.w = Math.round(clamp(uw * 0.24, 180, 400)); box2.h = Math.round(box2.w * 9 / 16); box2.y = $('goals').hidden ? 24 : 170; };
  // The other way round: you stay in your plane, and the small picture shows the missile or bomb you let go last, until just after it hits
  const peek = { m: null, id: 0, hold: 0, on: false, name: '', speed: 0, p: new THREE.Vector3(), d: new THREE.Vector3() };
  function missileView(dt) {
    const K = peek, L = FS.combat.flying, n = L[L.length - 1]; if (n && n.no !== K.id) { K.m = n; K.id = n.no; K.name = n.name || 'Missile'; K.d.copy(n.v).normalize(); K.hold = 0; }
    if (K.m && (!K.m.on || K.m.no !== K.id)) { K.m = null; K.hold = 1.2; if (n) K.id = 0; }
    if (K.m) { K.p.copy(K.m.p); K.speed = K.m.v.length(); t2.copy(K.m.v).normalize(); K.d.lerp(t2, 1 - Math.exp(-dt * 6)).normalize(); } else K.hold -= dt;
    K.on = !!K.m || K.hold > 0; if (!K.on) return; start2('shot'); const fresh = turn2++ % 3 === 0, seat = view === 1 && !FS.antiair.on, s = K.m ? 0 : 1.2 - K.hold;
    eye2.quaternion.setFromEuler(eul.set(clamp(Math.asin(clamp(K.d.y, -1, 1)), -1.5, 1.5), Math.atan2(-K.d.x, -K.d.z), 0)); t1.set(0, 1.7 + s * 10, 11 + s * 45).applyQuaternion(eye2.quaternion); world.ground(K.p.x + t1.x, K.p.z + t1.z, gnd);
    eye2.position.set(K.p.x + t1.x - FS.origin.x, Math.max(K.p.y + t1.y, gnd.h + 2), K.p.z + t1.z - FS.origin.z); eye2.far = camera.far; eye2.fov = 58; eye2.near = 1; eye2.updateProjectionMatrix(); eye2.updateMatrixWorld();
    if (seat && fresh) plane.update(S, 0, false); FS.combat.scale(box2.h * uk * renderer.getPixelRatio() * eye2.projectionMatrix.elements[5] / 2);
    FS.sky.small(renderer, scene, eye2, box2.x * uk, innerHeight - (box2.y + box2.h) * uk, box2.w * uk, box2.h * uk, fresh); if (seat && fresh) plane.update(S, 0, true);
  }
  function peekMarks() {
    const K = peek, b = box2; if (!K.on || !b.w) return; ovX.strokeStyle = 'rgba(242,239,230,.75)'; ovX.lineWidth = 1.5; ovX.strokeRect(b.x, b.y, b.w, b.h); ovX.font = `600 13px ${family()}`; ovX.textAlign = 'left'; ovX.textBaseline = 'alphabetic'; ovX.fillStyle = '#F2EFE6';
    ovX.fillText(K.m ? `${K.name}   ${Math.round(K.speed * 3.6)} km/h   ${(Math.hypot(K.p.x - S.p.x, K.p.y - S.p.y, K.p.z - S.p.z) / 1000).toFixed(1)} km away` : K.name, b.x, b.y + b.h + 20);
  }
  function planeView() {
    start2('plane'); peek.on = false;
    const fresh = turn2++ % 3 === 0, aa = FS.antiair.on, seat = view === 1 && !aa, fov = seat || aa ? 68 : 58, near = seat ? 0.1 : aa ? 0.2 : 1;         // a new picture every third time is enough
    q.set(S.q.x, S.q.y, S.q.z, S.q.w);
    if (seat) { t1.copy(plane.eye).applyQuaternion(q); eye2.quaternion.copy(q).multiply(q3.setFromEuler(eul.set(-0.11, 0, 0))); far2 = 0; }
    else if (aa) { eye2.quaternion.copy(q); t1.set(0, 0, 0); far2 = 0; }
    else {                                                     // behind the plane with a level horizon; close to straight up or down it leans with the plane
      t2.set(0, 0, -1).applyQuaternion(q); if (Math.abs(t2.y) < 0.94) q3.setFromEuler(eul.set(Math.asin(t2.y), Math.atan2(-t2.x, -t2.z), 0)); else q3.copy(q);
      if (clock - far2 > 0.5) q2.copy(q3); else q2.slerp(q3, 1 - Math.exp(-Math.max(0, clock - far2) * 6)); far2 = clock; eye2.quaternion.copy(q2); t1.set(0, S.spec.CAM[1], S.spec.CAM[0]).applyQuaternion(q2);
    }
    world.ground(S.p.x + t1.x, S.p.z + t1.z, gnd); eye2.position.set(S.p.x + t1.x - FS.origin.x, seat || aa ? S.p.y + t1.y : Math.max(S.p.y + t1.y, gnd.h + 1.2), S.p.z + t1.z - FS.origin.z);
    if (eye2.far !== camera.far || eye2.fov !== fov || eye2.near !== near) { eye2.far = camera.far; eye2.fov = fov; eye2.near = near; eye2.updateProjectionMatrix(); } eye2.updateMatrixWorld();
    if (seat && fresh) plane.update(S, 0, true); FS.combat.scale(box2.h * uk * renderer.getPixelRatio() * eye2.projectionMatrix.elements[5] / 2);
    FS.sky.small(renderer, scene, eye2, box2.x * uk, innerHeight - (box2.y + box2.h) * uk, box2.w * uk, box2.h * uk, fresh); if (seat && fresh) plane.update(S, 0, false);
  }
  function shotView(dt) {
    const C = shotCam, L = FS.combat.flying, n = L[L.length - 1]; if (n && n.no > C.no && !C.m && C.hold <= dt) watch(n, C.hold > 0);               // a new shot gets the camera only when the one before is done: firing again must not tear the view away
    if (n && C.m && n.no > C.no) { C.no = n.no; C.next = true; note(`${n.name || 'Missile'} away`, `${keyName('BracketLeft')} shows it`, 2); }
    if (C.m && !freeLook && !keys.has('KeyB') && steered()) { const b = Math.exp(-dt * 7); look.x *= b; look.y *= b; }
    if (C.m && (!C.m.on || C.m.no !== C.id)) { C.m = null; C.hold = C.big ? 5 : 0.7; } if (C.m) { C.t = C.m.t; C.big = C.m.k === 'nuke'; C.p.copy(C.m.p); t2.copy(C.m.v).normalize(); C.d.lerp(t2, 1 - Math.exp(-dt * 6 / (1 + 0.25 * Math.max(0, C.zoom - 1)))).normalize(); } else { C.hold -= dt; if (C.hold <= 0 && C.next && n) { C.next = false; watch(n, true); C.p.copy(n.p); } else if (C.hold <= 0) { C.next = false; if (C.auto) C.on = C.auto = false; camSnap = true; backView(); return false; } }
    if (stickMode() && steered() && (C.vx || C.vy)) { const f = v => v * (0.35 + 0.65 * Math.abs(v)), k = 0.95 * dt * grip / Math.max(1, C.zoom); FS.combat.steer(C.m, f(C.vx || 0) * k, -f(C.vy || 0) * k); }
    if (C.sx || C.sy) { const k = 1 - Math.exp(-dt * 16), x = (C.sx || 0) * k, y = (C.sy || 0) * k; C.sx -= x; C.sy -= y; if (Math.abs(C.sx) + Math.abs(C.sy) < 1e-6) C.sx = C.sy = 0; if (steered()) FS.combat.steer(C.m, x, y); else C.sx = C.sy = 0; }          // the hand moves in steps, the aim glides
    const zk = axis('Equal', 'Minus'); if (zk) zoomBy(Math.exp(zk * 1.6 * dt)); C.zoom += (C.zoomTo - C.zoom) * (1 - Math.exp(-dt * 10));
    // Circles all the way round the missile; after a hit it draws back, from a nuclear bomb by kilometres, to see the whole cloud
    const s = C.m ? 0 : (C.big ? 5 : 0.7) - C.hold, far = 1 - Math.exp(-s / 2), near = 1 / Math.min(C.zoom, 2.4), fov = 2 * Math.atan(Math.tan(29 / DEG) / Math.max(1, C.zoom / 2.4)) * DEG, back = near * (C.big ? 11 + 4300 * far : 11 + s * 45), up = near * (C.big ? 2.4 + 500 * far : 1.7 + s * 14), lift = C.big ? 900 * far : 0;
    const tilt = Math.asin(clamp(C.d.y, -1, 1)); camera.quaternion.setFromEuler(eul.set(clamp((C.big ? tilt + (-0.1 - tilt) * Math.min(1, s) : tilt) + look.y, -1.55, 1.55), Math.atan2(-C.d.x, -C.d.z) + look.x, 0));
    t1.set(0, up, back).applyQuaternion(camera.quaternion); cam.x = C.p.x + t1.x; cam.y = C.p.y + t1.y + lift; cam.z = C.p.z + t1.z; world.ground(cam.x, cam.z, gnd); cam.y = Math.max(cam.y, gnd.h + 2);       // first closer, then a longer lens
    if (Math.abs(camera.fov - fov) > 0.01 || camera.near !== 1) { camera.fov = fov; camera.near = 1; camera.updateProjectionMatrix(); } return true;
  }
  // ---------- the hangar: a room of its own high above the field, with the chosen plane in it. Drag turns the view, the wheel zooms ----------
  const showroom = { on: false, group: null, P: null, S: null, type: '', a: 0.7, p: 0.16, z: 1, spin: true, drag: false, floor: 0, size: 20 };
  const inHangar = () => page === 'hangar' && (mode === 'menu' || mode === 'paused') && !menu.hidden && compiled;
  function buildRoom() {                                      // one unit wide, 0.42 high; stretched to the plane
    const paint = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide }); };
    const floor = paint(1024, 1024, (g, w, h) => {
      g.fillStyle = '#6f7474'; g.fillRect(0, 0, w, h); for (let i = 0; i < 5000; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '30,34,34' : '170,174,170'},${Math.random() * 0.06})`; const r = 2 + Math.random() * 16; g.fillRect(Math.random() * w, Math.random() * h, r, r * 0.6); }
      g.strokeStyle = 'rgba(30,34,34,.35)'; g.lineWidth = 2; for (let i = 0; i <= 16; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, h); g.moveTo(0, i * 64); g.lineTo(w, i * 64); g.stroke(); }
      g.strokeStyle = '#e39a35'; g.lineWidth = 6; g.strokeRect(w * 0.23, h * 0.23, w * 0.54, h * 0.54); g.fillStyle = '#e39a35'; g.fillRect(w / 2 - 3, 0, 6, h);
      const r = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w * 0.24); r.addColorStop(0, 'rgba(8,10,10,.62)'); r.addColorStop(0.55, 'rgba(8,10,10,.34)'); r.addColorStop(1, 'rgba(8,10,10,0)'); g.fillStyle = r; g.fillRect(0, 0, w, h);          // the shadow under the plane
      const e = g.createRadialGradient(w / 2, h / 2, w * 0.3, w / 2, h / 2, w * 0.72); e.addColorStop(0, 'rgba(0,0,0,0)'); e.addColorStop(1, 'rgba(0,0,0,.55)'); g.fillStyle = e; g.fillRect(0, 0, w, h);
    });
    const wall = paint(1024, 430, (g, w, h) => {
      const v = g.createLinearGradient(0, 0, 0, h); v.addColorStop(0, '#2c3334'); v.addColorStop(0.6, '#465052'); v.addColorStop(1, '#333b3c'); g.fillStyle = v; g.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 8) { g.fillStyle = x % 16 ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.10)'; g.fillRect(x, 0, 4, h); }
      for (let i = 0; i < 9; i++) { g.fillStyle = '#d6e6ec'; g.fillRect(30 + i * 110, 92, 84, 38); g.fillStyle = '#2a3132'; g.fillRect(71 + i * 110, 92, 3, 38); } g.fillStyle = '#22292a'; for (let i = 0; i <= 9; i++) g.fillRect(i * 110 + 4, 0, 12, h); g.fillStyle = '#e39a35'; g.fillRect(0, h - 46, w, 7); g.fillStyle = '#20262799'; g.fillRect(0, h - 39, w, 39);
    });
    // The open door: its leaves stand folded at both sides; behind it lies the airfield of apron.js at this hour of the day
    const leaf = paint(128, 430, (g, w, h) => { const v = g.createLinearGradient(0, 0, 0, h); v.addColorStop(0, '#2c3334'); v.addColorStop(1, '#414b4b'); g.fillStyle = v; g.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 16) { g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(x, 0, 3, h); g.fillStyle = 'rgba(255,255,255,.07)'; g.fillRect(x + 4, 0, 3, h); } g.fillStyle = '#e39a35'; g.fillRect(0, h - 40, w, 6); }), rim = new THREE.MeshBasicMaterial({ color: 0xe39a35 }), beam = new THREE.MeshBasicMaterial({ color: 0x262d2e });
    showroom.outside = hour => { const R = showroom; if (R.out && Math.abs(R.outHour - hour) < 0.15) return; if (R.out) FS.apron.drop(R.out); R.out = null; try { R.out = FS.apron.build(hour); } catch (x) { console.error(x); return; }          // without a view rather than without a hangar
      R.outHour = hour; scene.add(R.out); };
    const roof = paint(1024, 1024, (g, w, h) => { g.fillStyle = '#1b2021'; g.fillRect(0, 0, w, h); g.fillStyle = '#2b3233'; for (let i = 0; i < 9; i++) g.fillRect(0, 56 + i * 113, w, 12); for (let x = 0; x < 4; x++) for (let y = 0; y < 8; y++) { g.fillStyle = '#fff8e6'; g.fillRect(120 + x * 245, 96 + y * 113, 74, 18); } });
    const G = new THREE.Group(), flat = new THREE.PlaneGeometry(1, 1), tall = new THREE.PlaneGeometry(1, 0.42), add = (g, m, x, y, z, rx, ry) => { const q = new THREE.Mesh(g, m); q.position.set(x, y, z); q.rotation.set(rx, ry, 0); q.castShadow = q.receiveShadow = false; q.frustumCulled = false; G.add(q); };
    add(flat, floor, 0, 0, 0, -Math.PI / 2, 0); add(flat, roof, 0, 0.42, 0, Math.PI / 2, 0); for (const s of [-1, 1]) { for (let i = 0; i < 4; i++) add(new THREE.BoxGeometry(0.034, 0.37, 0.007), leaf, s * (0.482 - i * 0.031), 0.185, -0.497 + i * 0.0085, 0, 0); add(new THREE.BoxGeometry(0.004, 0.37, 0.009), rim, s * 0.371, 0.185, -0.47, 0, 0); }
    add(new THREE.BoxGeometry(1, 0.052, 0.03), beam, 0, 0.395, -0.488, 0, 0); add(new THREE.BoxGeometry(0.746, 0.004, 0.032), rim, 0, 0.369, -0.488, 0, 0); add(tall, wall, 0, 0.21, 0.5, 0, Math.PI); add(tall, wall, -0.5, 0.21, 0, 0, Math.PI / 2); add(tall, wall, 0.5, 0.21, 0, 0, -Math.PI / 2);
    scene.add(G); return G;
  }
  function hangarView(dt) {
    const R = showroom, k = cfg.plane; if (!R.group) R.group = buildRoom();
    if (!R.on || R.type !== k) {                              // moving in, or another plane: it stands there as on a runway
      const o = { arcade: false, type: k, mode: 'runway', airport: fieldFor(F.SPECS[k][0].liner ? 'b747' : 'prop') }, s = F.create(world, o), g = { h: 0, nx: 0, ny: 1, nz: 0, water: false }; world.ground(s.p.x, s.p.z, g);
      if (!R.on) { R.outside(hourSeen()); FS.sky.indoor = true; FS.sky.setHour(12); for (const id of ['hud', 'ov', 'mini']) $(id).style.visibility = 'hidden'; R.spin = true; R.z = 1; }
      world.ground(S.p.x, S.p.z, gnd); R.floor = Math.max(0, gnd.h) + 760; s.p.y = R.floor + s.p.y - g.h; s.p.x = S.p.x; s.p.z = S.p.z; R.S = s; if (R.back) { R.back(); R.back = null; } R.P = craft(k); if (R.P.rig && R.P.rig.broken) R.back = R.P.rig.freshen();          // the plane of the flight may be in pieces: here it stands whole
      if (FS.craft.livery) FS.craft.livery(R.P, cfg.paint[k]); R.type = k; R.on = true;
      R.size = Math.max(F.SPECS[k][0].B, R.P.rig ? R.P.rig.dim.z : F.SPECS[k][0].B * 1.15, 9); R.group.scale.setScalar(R.size * 3.6); R.group.rotation.y = -s.hdg / DEG;
    }
    if (R.spin && !R.drag) R.a += dt * 0.12;
    R.group.visible = true; R.group.position.set(R.S.p.x - FS.origin.x, R.floor, R.S.p.z - FS.origin.z);
    if (R.out) { const y = -R.S.hdg / DEG, w = R.size * 1.8; R.out.visible = true; R.out.rotation.y = y; R.out.position.set(R.group.position.x - Math.sin(y) * w, R.floor, R.group.position.z - Math.cos(y) * w); R.out.userData.move(dt); }
    // the plane stands in the free part of the window, right of the panel
    const d = R.size * 1.35 * R.z, y = R.S.p.y + R.size * 0.02, side = innerWidth > 470 ? 0.3 * d * Math.min(1.2, camera.aspect / 1.9) : 0, h = R.a - R.S.hdg / DEG;
    const top = R.floor + R.size * 3.6 * 0.42 - R.size * 0.12, up = Math.asin(clamp((top - y) / d, 0.02, 1)); if (R.p > up) R.p = up;       // under the roof, always
    camera.quaternion.setFromEuler(eul.set(-R.p, h, 0)); t1.set(-side, 0, 0).applyQuaternion(camera.quaternion);
    const c = Math.cos(R.p); cam.x = R.S.p.x + Math.sin(h) * c * d + t1.x; cam.y = Math.max(R.floor + 0.35, y + Math.sin(R.p) * d); cam.z = R.S.p.z + Math.cos(h) * c * d + t1.z;
    if (Math.abs(camera.fov - 42) > 0.01 || camera.near !== 0.2) { camera.fov = 42; camera.near = 0.2; camera.updateProjectionMatrix(); } camSnap = true; return false;
  }
  function leaveHangar() {
    const R = showroom; if (R.back) { R.back(); R.back = null; } FS.sky.indoor = false; R.on = false; R.type = ''; R.group.visible = false; if (R.out) R.out.visible = false; for (const k in crafts) crafts[k].group.visible = crafts[k] === plane && mode !== 'ejected'; for (const id of ['hud', 'ov', 'mini']) $(id).style.visibility = ''; FS.sky.setHour(mode === 'menu' ? cfg.hour : hourNow);
  }
  const roomFree = e => showroom.on && !(e.target.closest && e.target.closest('.panel, .bar, .foot'));
  $('menu').addEventListener('pointerdown', e => { if (!roomFree(e)) return; showroom.drag = true; showroom.spin = false; try { $('menu').setPointerCapture(e.pointerId); } catch (x) { /* gone */ } });
  $('menu').addEventListener('pointermove', e => { const R = showroom; if (!R.drag) return; R.a -= e.movementX * 0.006; R.p = clamp(R.p + e.movementY * 0.005, 0.02, 1.35); });
  for (const n of ['pointerup', 'pointercancel']) $('menu').addEventListener(n, () => { showroom.drag = false; });
  $('menu').addEventListener('wheel', e => { if (!roomFree(e)) return; e.preventDefault(); showroom.z = clamp(showroom.z * Math.exp(clamp(e.deltaY * (e.deltaMode === 1 ? 33 : 1), -200, 200) * 0.0012), 0.3, 1.25); }, { passive: false });
  const eQ = new THREE.Quaternion(), wetAt = new THREE.Vector3();
  function updateCamera(dt) {
    if (rep.on) return replayView();
    if (FS.antiair.on && !inHangar() && (mode === 'fly' || mode === 'paused')) {       // the camera of the missile, or the seat at the gun
      if (shotCam.on && mode === 'fly' && (shotCam.hold > 0 || shotCam.m || (FS.combat.mine || { no: 0 }).no > shotCam.no) && shotView(dt)) { FS.antiair.show(); return false; }
      if (showroom.on) { leaveHangar(); plane.group.visible = false; } return aaView(dt);
    }
    if (inHangar()) return hangarView(dt); if (showroom.on) leaveHangar();
    if (!shotCam.on && mode === 'fly' && !spy.on) { const L = FS.combat.flying, n = L[L.length - 1]; if (n && n.no > shotCam.no) { shotCam.no = n.no; if (FS.combat.steers(n) && cfg.camOff) note(`${n.name}, no lock`, `${keyName('KeyO')} opens its camera to steer it`, 3); else if (FS.combat.steers(n)) { shotCam.on = shotCam.auto = true; watch(n); note(`${n.name}, no lock`, `Mouse or ${steerKeys()} steer it. Hold the right button to look round`, 4); } } }      // one you steer gets the camera, unless the player switched it off by hand (kept for next time)
    if (shotCam.on && mode === 'fly' && (shotCam.hold > 0 || shotCam.m || (FS.combat.mine || { no: 0 }).no > shotCam.no)) { if (shotView(dt)) return false; }
    if (spy.on) { if (mode === 'fly' || mode === 'paused' || mode === 'map') return spyView(); spy.on = false; canvas.classList.remove('film'); }
    if (mode === 'ejected') {                                    // behind and a little above the pilot
      const E = FS.eject, d = 7 + 10 * E.open, y = E.h - look.x, p = clamp(0.16 - look.y, -1.5, 1.5);
      cam.x = E.p.x - Math.sin(y) * Math.cos(p) * d; cam.z = E.p.z + Math.cos(y) * Math.cos(p) * d; cam.y = E.p.y + 1.5 + 3 * E.open + Math.sin(p) * d;
      world.ground(cam.x, cam.z, gnd); cam.y = Math.max(cam.y, gnd.h + 1); camera.quaternion.setFromEuler(eul.set(-p, -y, 0));
      if (Math.abs(camera.fov - 58) > 0.01) { camera.fov = 58; camera.near = 1; camera.updateProjectionMatrix(); }
      camSnap = true; return false;
    }
    if (mode === 'crashed') return wreck.view(dt); wreck.h = undefined;
    q.set(S.q.x, S.q.y, S.q.z, S.q.w);
    const cockpit = view === 1 && mode !== 'menu';
    if (mode === 'fly') { passTime(dt); const z = axis('Equal', 'Minus'); if (z) zoomBy(Math.exp(z * 1.6 * dt)); }
    zoom += (zoomTo - zoom) * (1 - Math.exp(-dt * 10));
    if (hands() && !auto && !freeLook && !keys.has('KeyB') && mode === 'fly') { const b = Math.exp(-dt * 7); look.x *= b; look.y *= b; }
    const base = cockpit ? 68 : 58, fov = !cockpit && zoom < 1.002 ? base : 2 * Math.atan(Math.tan(base / 2 / DEG) / zoom) * DEG, zn = cockpit ? zoom < 1.3 ? 0.1 : 0.3 : 1;          // wide view: walls and seat right beside the eye must not be cut away
    if (Math.abs(camera.fov - fov) > 0.01 || camera.near !== zn) { camera.fov = fov; camera.near = zn; camera.updateProjectionMatrix(); }
    if (cockpit && zoomTo < 0.42) zoom = zoomTo = 1;
    const out = mode === 'menu' ? 1 : 1 / Math.min(1, zoom), far = S.spec.CAM[0] * out, high = S.spec.CAM[1] * out, loops = S.spec.fbw && (!S.spec.liner || S.spec.arcade), steering = mouse() && mode !== 'menu';
    if (steering) {
      levelAim(dt); const k = camSnap ? 1 : 1 - Math.exp(-dt * 9);
      camAim.h += (aim.h - camAim.h) * k; camAim.p += (aim.p - camAim.p) * k;
    }
    if (cockpit) {
      if (steering) {                                          // turn the head a little toward the aim point
        aimDir(camAim, t2).applyQuaternion(qLook.copy(q).invert());
        head.x = clamp(-Math.atan2(t2.x, Math.max(0.2, -t2.z)) * 0.5, -0.9, 0.9); head.y = clamp(Math.asin(clamp(t2.y, -1, 1)) * (t2.y < 0 ? 0.7 : 0.5), -0.6, 0.9);
      } else head.x = head.y = 0;
      { const n = clamp((-(head.y + look.y) - 0.45) / 0.8, 0, 1); t1.copy(plane.eye); t1.y += 0.03 * n; t1.z += 0.055 * n; t1.applyQuaternion(q); }          // looking down at yourself the head goes back a little
      cam.x = S.p.x + t1.x; cam.y = S.p.y + t1.y; cam.z = S.p.z + t1.z;
      camera.quaternion.copy(q).multiply(qLook.setFromEuler(eul.set(clamp(head.y + look.y, -1.12, 1.65) - 0.11, head.x + look.x, 0)));   // eyes a little down, so the instruments are in view
      camSnap = false;
      return cockpit;
    }
    let yaw, pitch, dist;
    if (mode === 'menu') {                                    // circles round the plane behind the menu
      circle += dt * 0.06;
      yaw = circle + 2.4 + look.x; pitch = 0.14 - look.y; dist = far * 1.2;
    } else if (steering || loops) {
      // Looks along the aim point (mouse), or hangs behind the plane and rolls with it (keyboard, F-16 or Arcade)
      if (steering) qCam.setFromEuler(eul.set(camAim.p + look.y, -camAim.h + look.x, camRoll));
      else if (camSnap) qCam.copy(q); else qCam.slerp(q, 1 - Math.exp(-dt * 6));
      camera.quaternion.copy(qCam);
      if (!steering) camera.quaternion.multiply(qLook.setFromEuler(eul.set(look.y, look.x, 0)));
      t1.set(0, high, far).applyQuaternion(camera.quaternion);
      cam.x = S.p.x + t1.x; cam.y = S.p.y + t1.y; cam.z = S.p.z + t1.z;
      world.ground(cam.x, cam.z, gnd); cam.y = Math.max(cam.y, gnd.h + 1.2);
      camSnap = false;
      return cockpit;
    } else {
      f.set(0, 0, -1).applyQuaternion(q);
      if (camSnap) fs.copy(f); else fs.lerp(f, 1 - Math.exp(-dt * 3.5));
      if (fs.lengthSq() < 1e-4) fs.copy(f);
      fs.normalize();
      yaw = Math.atan2(-fs.x, -fs.z) + look.x;
      pitch = 0.2 - Math.asin(clamp(fs.y, -1, 1)) * 0.7 - look.y; dist = far * 1.04;
    }
    pitch = clamp(pitch, -1.55, 1.55);
    const start = mode === 'menu' && page === 'home' && innerWidth > 470; if (start) dist *= 1.35;       // start page: the plane stands in the gap between the logo and the cards
    // camera sits behind: yaw 0 looks north
    t1.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(dist);
    cam.x = S.p.x + t1.x; cam.y = S.p.y + t1.y + 0.6; cam.z = S.p.z + t1.z;
    world.ground(cam.x, cam.z, gnd);
    cam.y = Math.max(cam.y, gnd.h + 1.2);
    // In the menu the plane stands right of the text.
    const shift = mode === 'menu' || mode === 'paused' ? -far * (start ? 0.05 : 0.3) : 0;
    t2.set(S.p.x - cam.x + Math.cos(yaw) * shift, S.p.y + 0.6 - (start ? far * 0.27 : 0) - cam.y, S.p.z - cam.z - Math.sin(yaw) * shift);
    t1.set(0, 0, 0);
    lookM.lookAt(t1, t2, UP);
    camera.quaternion.setFromRotationMatrix(lookM);
    camSnap = false;
    return cockpit;
  }
  const qCam = new THREE.Quaternion(), lookM = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0);

  // ---------- navigation ----------
  function nextTarget() {
    world.airportsNear(S.p.x, S.p.z, 35000, near);
    if (!near.length) return;
    const i = near.findIndex(a => a.id === target.id);
    target = near[(i + 1) % near.length]; targetPinned = true;
  }
  const two = n => String(n).padStart(2, '0');
  const bearing = (dx, dz) => (Math.atan2(dx, -dz) * DEG + 360) % 360;
  const km = m => m < 10000 ? (m / 1000).toFixed(1) : String(Math.round(m / 1000));

  // ---------- HUD: text only changes when the shown value does ----------
  const shown = new Map();
  function put(el, text) { if (shown.get(el) !== text) { shown.set(el, text); el.textContent = text; } }
  const ui = {
    landF: $('land').firstElementChild, spd: $('spd').children[0], spdI: $('spd').children[2], alt: $('alt').children[0], altI: $('alt').children[2],
    hdg: $('hdg'), target: $('target'), thr: $('thr').firstElementChild, thrBox: $('thr'), thrGo: $('thrGo'), thrN: $('thrN'), thrT: $('thrT'), flap: $('flap'), trim: $('trim'),
    inv: $('inv'), vt: $('vt'), vtT: $('vtT'), rev: $('rev'), revT: $('revT'), brk: $('brk'), brkT: $('brkT'), ills: $('ills'), gee: $('gee'), gear: $('gear'), gearBox: $('gearBox'), warn: $('warn'), note: $('note'), mark: $('mark'), stats: $('stats'), arms: $('arms'), heat: $('heat'),
  };
  let hudT = 0, nearT = 0, noteUntil = 0, clock = 0, fps = 60;

  function note(title, text, secs) {
    ui.note.textContent = '';
    const b = document.createElement('b'); b.textContent = title;
    ui.note.append(b, text);
    ui.note.hidden = false; noteUntil = clock + clamp(secs * 0.5, 1.1, 2.8);                  // short: long ones stood in the way
  }

  // ---------- replay of the last kill: the last seconds are written down thirty times a second, and shown again slowly from the victim's side ----------
  const rep = { on: false, t: 0, tape: [], clip: null, wait: 0, live: null, last: 0, dead: false }, rA = new THREE.Vector3(), rB = new THREE.Vector3();
  function record(dt) {
    if ((rep.last += dt) < 0.033) return; rep.last = 0; const C = FS.combat, f = { t: clock, p: [cur.p.x, cur.p.y, cur.p.z], q: [cur.q.x, cur.q.y, cur.q.z, cur.q.w], e: [], m: [] };
    for (const e of C.enemies) if (e.show && e.p.distanceTo(C.me.p) < 15000) f.e.push([e, e.p.x, e.p.y, e.p.z, e.q.x, e.q.y, e.q.z, e.q.w]); for (const m of C.flying) f.m.push([m.no, m.p.x, m.p.y, m.p.z]); rep.tape.push(f); while (rep.tape.length > 190) rep.tape.shift();
    if (rep.wait > 0 && (rep.wait -= 0.033) <= 0 && rep.clip) { rep.clip.tape = rep.tape.slice(); FS.fun.pop(`${keyName('Backslash')} shows it again`, 0); }
  }
  function taped(e) { rep.clip = { e, at: clock, tape: null, body: e.body }; rep.wait = 1.1; }
  function startReplay() {
    const c = rep.clip; if (!c || !c.tape || c.e.alive || c.e.body !== c.body || !c.tape.some(f => f.e.some(q => q[0] === c.e))) { note('No replay', 'Shoot something down first', 2); return; }
    rep.live = { mode, show: c.e.show, p: c.e.p.clone(), q: c.e.q.clone() }; rep.on = true; rep.dead = false; mode = 'replay'; rep.t = Math.max(c.tape[0].t, c.at - 4); c.e.body.rig.repair(); c.e.show = true; $('hud').hidden = true; $('mini').hidden = true; $('ov').style.visibility = 'hidden'; $('repN').hidden = false; keys.clear();
  }
  function endReplay() { if (!rep.on) return; const c = rep.clip; rep.on = false; mode = 'fly'; c.e.show = false; c.e.p.copy(rep.live.p); c.e.q.copy(rep.live.q); c.e.body.group.visible = false; rep.clip = null; F.copy(cur, S); F.copy(cur, prev); $('hud').hidden = false; $('ov').style.visibility = ''; $('repN').hidden = true; camSnap = true; }
  function replay(dt) {
    const c = rep.clip, near = rep.t > c.at - 1.6, rate = near ? 0.28 : 0.7; rep.t += dt * rate; const T = c.tape; if (rep.t > Math.min(c.at + 1, T[T.length - 1].t)) { endReplay(); return 0; }
    let i = 0; while (i < T.length - 2 && T[i + 1].t < rep.t) i++; const a = T[i], b = T[i + 1], k = clamp((rep.t - a.t) / Math.max(b.t - a.t, 1e-3), 0, 1), mixd = (x, y) => x + (y - x) * k, qa = mQ.set(...a.q).slerp(eQ.set(...b.q), k);
    S.p.x = mixd(a.p[0], b.p[0]); S.p.y = mixd(a.p[1], b.p[1]); S.p.z = mixd(a.p[2], b.p[2]); S.q.x = qa.x; S.q.y = qa.y; S.q.z = qa.z; S.q.w = qa.w;
    const x = a.e.find(q => q[0] === c.e), y = b.e.find(q => q[0] === c.e) || x; if (x && !rep.dead) { c.e.p.set(mixd(x[1], y[1]), mixd(x[2], y[2]), mixd(x[3], y[3])); c.e.q.set(x[4], x[5], x[6], x[7]); }
    if (!rep.dead) for (const m of a.m) { const n = b.m.find(q => q[0] === m[0]); if (!n) continue; const px = mixd(m[1], n[1]), py = mixd(m[2], n[2]), pz = mixd(m[3], n[3]); FS.combat.puff(px, py, pz, 0, 0, 0, 0.12, 1.1, 0.5, 8, 5, 2, 1); FS.combat.puff(px, py, pz, 0, 0.3, 0, 1.3, 0.7, 2.2, 0.92, 0.92, 0.92, 0.5); }
    if (!rep.dead && rep.t >= c.at) { rep.dead = true; FS.combat.boom(c.e.p, 1.3); rA.set(b.p[0], b.p[1], b.p[2]).sub(c.e.p).normalize().multiplyScalar(-60); c.e.body.rig.shatter(rA, null); c.e.show = false; }
    return dt * rate;
  }
  function replayView() {
    const c = rep.clip; if (!c) return false; const e = c.e.p; rA.set(e.x - S.p.x, 0, e.z - S.p.z); const d = rA.length() || 1; rA.divideScalar(d);
    if (rep.t < c.at - 1.6) { cam.x = S.p.x - rA.x * 24 - rA.z * 7; cam.y = S.p.y + 6; cam.z = S.p.z - rA.z * 24 + rA.x * 7; } else { const s = (rep.t - c.at + 1.6) * 0.35; cam.x = e.x - rA.x * (17 - s * 4) + rA.z * (19 + s * 9); cam.y = e.y + 5 + s * 3; cam.z = e.z - rA.z * (17 - s * 4) - rA.x * (19 + s * 9); }
    world.ground(cam.x, cam.z, gnd); cam.y = Math.max(cam.y, gnd.h + 2); rB.set(e.x - cam.x, e.y - cam.y, e.z - cam.z).normalize(); camera.quaternion.setFromEuler(eul.set(Math.asin(clamp(rB.y, -1, 1)), Math.atan2(-rB.x, -rB.z), 0)); if (camera.fov !== 50 || camera.near !== 1) { camera.fov = 50; camera.near = 1; camera.updateProjectionMatrix(); } camSnap = true; return false;
  }
  // ---------- aiming marks, drawn over the picture ----------
  // Everything on the screen is laid out for a window of 1600 x 900 and scaled as a whole: uk = scale (also --u in the page), uw x uh = the window in those units
  let uk = 1, uw = innerWidth, uh = innerHeight;
  const ov = $('ov'), ovReal = ov.getContext('2d'); let ovX = ovReal;
  const mark = { x: 0, y: 0, front: false };
  function project(x, y, z, o) {
    t1.set(x - FS.origin.x, y, z - FS.origin.z).applyMatrix4(camera.matrixWorldInverse);
    o.front = t1.z < -0.5;
    if (Math.abs(t1.z) < 0.5) t1.z = -0.5;
    t1.applyMatrix4(camera.projectionMatrix);
    o.x = (t1.x + 1) * uw / 2; o.y = (1 - t1.y) * uh / 2;
    return o;
  }
  // In the seat: is this place in the picture, but behind the panel, the walls or the floor? Then nothing is written over it. The F-35's helmet looks through
  const vO = { x: 0, y: 0, front: false }, vV = new THREE.Vector3(), vQ = new THREE.Quaternion();
  FS.combat.veil = p => {
    if (view !== 1 || mode !== 'fly' && mode !== 'paused' || !plane.inside || !plane.inside.hides || watching() || spy.on || visor() || FS.antiair.on) return false; project(p.x, p.y, p.z, vO); if (!vO.front || vO.x < 0 || vO.x > uw || vO.y < 0 || vO.y > uh) return false;
    vV.set(p.x - cam.x, p.y - cam.y, p.z - cam.z).applyQuaternion(vQ.set(S.q.x, S.q.y, S.q.z, S.q.w).invert()); return plane.inside.hides(vV.x, vV.y, vV.z);
  };
  // Your own aim is drawn as if the camera never shook, and glides over the uneven steps in which the mouse reports: a circle that trembles cannot be aimed with
  const qStill = new THREE.Quaternion(), qBack = new THREE.Quaternion(), ring = { h: 0, p: 0 };
  function projectStill(v, o) {
    t1.set(S.p.x + v.x * 1000 - cam.x, S.p.y + v.y * 1000 - cam.y, S.p.z + v.z * 1000 - cam.z).applyQuaternion(qBack.copy(qStill).invert()); o.front = t1.z < -0.5; if (Math.abs(t1.z) < 0.5) t1.z = -0.5; t1.applyMatrix4(camera.projectionMatrix); o.x = (t1.x + 1) * uw / 2; o.y = (1 - t1.y) * uh / 2; return o;
  }
  const family = () => cfg.pixel || cfg.ascii ? '"JetBrains Mono", monospace' : '"Source Serif 4", serif';
  let warned = 0, goalsWas = '';
  function damagePicture() {                                    // the plane from above; what is gone is red
    const R = plane.rig, k = 84 / Math.max(R.dim.x, R.dim.z), x0 = uw - 90, y0 = uh - 210;
    R.plan((x, z, size, left) => { ovX.fillStyle = left > 0.95 ? 'rgba(242,239,230,.75)' : left > 0.05 ? 'rgba(255,193,99,.9)' : 'rgba(229,83,61,.9)'; ovX.fillRect(x0 + x * k, y0 + z * k, size * k + 0.5, size * k + 0.5); });
  }
  // The marker from the map (right click): seen from everywhere, through hills too; at the edge of the picture when it lies outside
  // Compass at the top: a strip that slides with the heading, 150 degrees wide. Below it small marks: airport (triangle), mission (diamond), your marker (pink), enemies (red)
  function compass() {
    const W = clamp(uw * 0.4, 300, 640), x0 = uw / 2, y = 14, H = 30, k = W / 150, h = S.hdg, f = family(), side = d => ((d - h + 540) % 360) - 180, fade = a => clamp((75 - Math.abs(a)) / 16, 0, 1), way = p => bearing(p.x - S.p.x, p.z - S.p.z);
    const g = ovX.createLinearGradient(x0 - W / 2, 0, x0 + W / 2, 0); for (const [t, a] of [[0, 0], [0.14, 0.5], [0.86, 0.5], [1, 0]]) g.addColorStop(t, `rgba(14,22,23,${a})`); ovX.fillStyle = g; ovX.fillRect(x0 - W / 2, y, W, H);
    ovX.textAlign = 'center'; ovX.textBaseline = 'middle'; ovX.lineWidth = 1.5;
    for (let d = Math.ceil((h - 75) / 5) * 5; d <= h + 75; d += 5) {
      const a = d - h, x = x0 + a * k, q = ((d % 360) + 360) % 360, big = q % 30 === 0, main = q % 90 === 0; ovX.globalAlpha = fade(a) * (big ? 1 : 0.6); if (Math.abs(a) < 9 && big) ovX.globalAlpha = 0; ovX.strokeStyle = '#F2EFE6'; ovX.beginPath(); ovX.moveTo(x, y + H); ovX.lineTo(x, y + H - (big ? 9 : q % 10 ? 4 : 7)); ovX.stroke();
      if (big) { ovX.font = `${main ? 700 : 600} ${main ? 17 : 13}px ${f}`; ovX.fillStyle = main ? '#FFC163' : '#F2EFE6'; ovX.fillText(main ? 'NESW'[q / 90] : String(q).padStart(3, '0'), x, y + 11); } else if (q % 45 === 0) { ovX.globalAlpha = fade(a); ovX.font = `600 12px ${f}`; ovX.fillStyle = '#F2EFE6'; ovX.fillText({ 45: 'NE', 135: 'SE', 225: 'SW', 315: 'NW' }[q], x, y + 11); }
    }
    ovX.globalAlpha = 1; const at = (b, col, draw, stay) => { let a = side(b); if (Math.abs(a) > 72) { if (!stay) return; a = Math.sign(a) * 72; } ovX.fillStyle = col; ovX.beginPath(); draw(x0 + a * k, y + H + 8); ovX.closePath(); ovX.fill(); };
    if (!FS.antiair.on) at(way(target), sideOf(target)[1] || '#F2EFE6', (x, y) => { ovX.moveTo(x, y - 5); ovX.lineTo(x + 5, y + 4); ovX.lineTo(x - 5, y + 4); }, true); const m = FS.missions.mark, p = FS.map.marker; if (m) at(way(m), '#FFC163', (x, y) => { ovX.moveTo(x, y - 6); ovX.lineTo(x + 5, y); ovX.lineTo(x, y + 6); ovX.lineTo(x - 5, y); }, true);
    if (p) at(way(p), '#FF5FA8', (x, y) => ovX.arc(x, y, 4.5, 0, 7), true); for (const e of FS.combat.enemies) if (e.alive && e.how !== 'pass' && e.p.distanceTo(FS.combat.me.p) < 20000) at(way(e.p), FS.combat.told(e) ? '#FF6A4D' : '#F2EFE6', (x, y) => ovX.rect(x - 3, y - 3, 6, 6), false);
    ovX.fillStyle = 'rgba(14,22,23,.92)'; ovX.strokeStyle = '#FFC163'; ovX.lineWidth = 1.5; ovX.beginPath(); ovX.moveTo(x0 - 27, y - 4); ovX.lineTo(x0 + 27, y - 4); ovX.lineTo(x0 + 27, y + 20); ovX.lineTo(x0 + 6, y + 20); ovX.lineTo(x0, y + 28); ovX.lineTo(x0 - 6, y + 20); ovX.lineTo(x0 - 27, y + 20); ovX.closePath(); ovX.fill(); ovX.stroke(); ovX.font = `700 18px ${f}`; ovX.fillStyle = '#F2EFE6'; ovX.fillText(String(Math.round(h) % 360).padStart(3, '0'), x0, y + 9);
  }
  function pin() {
    const p = FS.map.marker; if (!p || FS.combat.veil(p)) return; const from = watching() && shotCam.m ? shotCam.m.p : S.p, d = Math.hypot(p.x - from.x, p.y - from.y, p.z - from.z), o = project(p.x, p.y, p.z, mark), w = uw, h = uh; let x = o.x, y = o.y, out = false;
    if (!o.front || x < 40 || x > w - 40 || y < 70 || y > h - 60) { let ax = x - w / 2, ay = y - h / 2; if (!o.front) { ax = -ax; ay = -ay; } const l = Math.max(Math.abs(ax) / (w / 2 - 70), Math.abs(ay) / (h / 2 - 120)) || 1; x = w / 2 + ax / l; y = h / 2 + ay / l; out = true; }
    ovX.lineWidth = 2; ovX.strokeStyle = 'rgba(19,28,27,.8)'; ovX.fillStyle = '#FF5FA8'; ovX.beginPath(); ovX.moveTo(x, y); ovX.lineTo(x - 8, y - 14); ovX.arc(x, y - 18, 9, Math.PI - 0.4, 0.4); ovX.closePath(); ovX.fill(); ovX.stroke(); ovX.fillStyle = '#131C1B'; ovX.beginPath(); ovX.arc(x, y - 18, 3, 0, 7); ovX.fill();
    if (!out) { ovX.strokeStyle = 'rgba(255,95,168,.45)'; ovX.beginPath(); ovX.moveTo(x, y - 28); ovX.lineTo(x, Math.max(0, y - 150)); ovX.stroke(); }
    ovX.font = `600 14px ${family()}`; ovX.textAlign = 'center'; ovX.fillStyle = '#FF9CCB'; const t = d < 1000 ? `${Math.round(d / 10) * 10} m` : `${(d / 1000).toFixed(1)} km`; ovX.fillText(t, x, y + 17);
  }
  // Helmet of the F-35 (cockpit view): cameras in the skin show the world through the plane, as a picture of heat
  let helmet = true, cssWas = ''; const visor = () => helmet && view === 1 && startOpts.type === 'f35' && mode !== 'menu' && mode !== 'ejected' && mode !== 'crashed' && !watching() && !spy.on;
  const gazeV = new THREE.Vector3();
  function gazeRing() {                                       // where the helmet looks: what is inside can be locked on
    const K = FS.combat.store && FS.combat.store.K; if (!K || !K.far || K.drop) return; const r = uh / 2 * camera.projectionMatrix.elements[5] * 0.2;
    ovX.strokeStyle = 'rgba(214,255,190,.55)'; ovX.lineWidth = 1.5; ovX.setLineDash([10, 12]); ovX.beginPath(); ovX.arc(uw / 2, uh / 2, r, 0, 7); ovX.stroke(); ovX.setLineDash([]);
  }
  // Strong and extreme shaking: the gun, hard turns, very low and fast, and passing the speed of sound are felt too
  function buffet() {
    if (cfg.shake <= 1 || mode !== 'fly' || S.crashed) return 0; const C = FS.combat;
    return Math.max(keys.has('KeyQ') || fireGun ? C.rounds > 0 && !C.hot && C.armed ? 0.006 : 0 : 0, clamp((S.g - 4) / 8, 0, 1) * 0.007, S.onGround ? clamp(S.tas / 80, 0, 1) * 0.002 : S.agl < 200 ? clamp((S.tas - 180) / 150, 0, 1) * 0.004 : 0, clamp(1 - Math.abs((S.mach || 0) - 1) / 0.05, 0, 1) * 0.006, S.stall > 0.5 && !S.onGround ? 0.007 : 0);
  }
  function heatSpots() {
    const h = uh / 2 * camera.projectionMatrix.elements[5], spot = (p, size, k) => {
      const d = Math.hypot(p.x - S.p.x, p.y - S.p.y, p.z - S.p.z); if (d < 15 || d > 16000) return; const o = project(p.x, p.y, p.z, mark); if (!o.front || o.x < -50 || o.x > uw + 50 || o.y < -50 || o.y > uh + 50 || !FS.combat.clear(p)) return;
      const r = clamp(size * h / d * 1.5, 5, 150), g = ovX.createRadialGradient(o.x, o.y, 0, o.x, o.y, r); g.addColorStop(0, `rgba(255,255,255,${k})`); g.addColorStop(0.35, `rgba(255,205,255,${k * 0.55})`); g.addColorStop(1, 'rgba(190,90,255,0)'); ovX.fillStyle = g; ovX.fillRect(o.x - r, o.y - r, 2 * r, 2 * r);
    };
    for (const e of FS.combat.enemies) if (e.alive) spot(e.p, e.reach || 8, 1); for (const m of FS.combat.flying) spot(m.p, 2.5, 1);
    let n = 0; for (const s of FS.ground.sites || []) if (s.known && Math.abs(s.x - S.p.x) < 14000 && Math.abs(s.z - S.p.z) < 14000) for (const u of s.units) if (u.alive && n++ < 40) spot(u.p, u.reach || 5, 0.8);
  }
  // Damaged instruments: a steady word under the radar. The display used to blink on and off, which hurt the eyes
  function instrumentsHurt() { if (cur.dmg.eyes >= 0.8) return; ovX.font = `600 13px ${family()}`; ovX.textAlign = 'center'; ovX.fillStyle = '#FFC163'; ovX.fillText(cur.dmg.eyes < 0.25 ? 'Instruments out' : 'Instruments damaged', 94, uh - 172); }
  function overlay(dt) {
    const C = FS.combat, use = mode === 'fly';
    if (ov.hidden === use) ov.hidden = !use;
    if (!use) return;
    ovX.clearRect(0, 0, uw, uh); if (!spy.on) compass(); if (!watching()) peekMarks(); if (FS.antiair.on) { aaMarks(); return; } if (spy.on) { spyMarks(); return; } if (visor()) { heatSpots(); gazeRing(); } pin(); if (watching()) { shotMarks(); if (shotCam.m) C.marks(ovX, uw, uh, project, shotCam.m, `600 14px ${family()}`); C.radar(ovX, S, uh, shotCam.m); instrumentsHurt(); if (C.incoming < 9000 && (warned -= dt) <= 0) { warned = C.incoming < 1500 ? 0.14 : 0.35; FS.sound.beep(1150, 0.06); } return; }
    {
      f.set(0, 0, -1).applyQuaternion(q);
      projectStill(f, mark);
      if (mark.front) {                                        // where the nose points
        ovX.strokeStyle = '#F2EFE6'; ovX.lineWidth = 2; ovX.beginPath();
        ovX.moveTo(mark.x - 14, mark.y); ovX.lineTo(mark.x - 4, mark.y); ovX.moveTo(mark.x + 4, mark.y); ovX.lineTo(mark.x + 14, mark.y);
        ovX.moveTo(mark.x, mark.y - 10); ovX.lineTo(mark.x, mark.y - 4); ovX.stroke();
      }
      if (mouse()) {                                           // where the mouse points
        { const k = 1 - Math.exp(-dt * 38), h = nearTo(aim.h, ring.h) - ring.h, p = aim.p - ring.p; if (Math.abs(h) + Math.abs(p) > 0.6) { ring.h = aim.h; ring.p = aim.p; } else { ring.h += h * k; ring.p += p * k; } }
        aimDir(ring, aimV); projectStill(aimV, mark);
        if (mark.front) { ovX.strokeStyle = 'rgba(242,239,230,.85)'; ovX.lineWidth = 1.5; ovX.beginPath(); ovX.arc(mark.x, mark.y, 20, 0, 7); ovX.stroke(); }
      }
    }
    drawPorts(); drawPath();
    const way = FS.missions.mark;
    if (way && (!cfg.mini || FS.combat.clear(way))) {                                   // the place the mission wants you to go
      const o = project(way.x, way.y, way.z, mark), d = Math.hypot(way.x - S.p.x, way.y - S.p.y, way.z - S.p.z); let x = o.x, y = o.y; const w = uw, h = uh;
      if (!o.front || x < 30 || x > w - 30 || y < 60 || y > h - 60) { let ax = x - w / 2, ay = y - h / 2; if (!o.front) { ax = -ax; ay = -ay; } const l = Math.max(Math.abs(ax) / (w / 2 - 60), Math.abs(ay) / (h / 2 - 110)) || 1; x = w / 2 + ax / l; y = h / 2 + ay / l; }
      ovX.strokeStyle = ovX.fillStyle = '#FFC163'; ovX.lineWidth = 2; ovX.beginPath(); ovX.moveTo(x, y - 11); ovX.lineTo(x + 11, y); ovX.lineTo(x, y + 11); ovX.lineTo(x - 11, y); ovX.closePath(); ovX.stroke();
      ovX.font = `600 14px ${family()}`; ovX.textAlign = 'center'; ovX.fillText(d < 1000 ? `${Math.round(d / 10) * 10} m` : `${(d / 1000).toFixed(1)} km`, x, y + 27);
    }
    if (stickMode()) {                             // where the stick is
      const cx = uw / 2, cy = uh / 2, R = 90; ovX.strokeStyle = 'rgba(242,239,230,.35)'; ovX.lineWidth = 1.5; ovX.strokeRect(cx - R, cy - R, 2 * R, 2 * R);
      ovX.strokeStyle = '#FFC163'; ovX.beginPath(); ovX.arc(cx + vs.x * R, cy + vs.y * R, 7, 0, 7); ovX.stroke();
    }
    if (plane.rig.broken) damagePicture();
    instrumentsHurt();
    if (!C.armed) C.radar(ovX, S, uh);
    if (C.armed && cur.dmg.eyes < 0.25) C.radar(ovX, S, uh);          // instruments shot away: no aiming marks
    else if (C.armed) C.draw(ovX, uw, uh, project, S, `600 14px ${family()}`);
    if (C.incoming < 9000 && (warned -= dt) <= 0) { warned = C.incoming < 1500 ? 0.14 : 0.35; FS.sound.beep(1150, 0.06); }
  }

  // The controls at the side: only the keys that do something in this plane. Rebuilt when that changes.
  let helpWas = '';
  function helpList() {
    const el = $('help'), K = S.spec, C = FS.combat, rows = [];
    el.hidden = !cfg.help; el.className = cfg.mini ? 'low' : '';
    if (!cfg.help) return;
    const add = (key, does, when = true) => { if (when) rows.push([key, does]); };
    // Short: about ten lines, only what counts at this moment. Everything else stands on the Controls page
    const k = keyName, low = S.onGround || S.agl < 400, mice = cfg.control !== 'keys', pair = (a, b) => `${k(a)} / ${k(b)}`;
    if (FS.antiair.on && !watching()) { add('Mouse', 'aim'); add(k('KeyO'), shotCam.on ? 'missile camera off' : 'missile camera'); add('Left click', 'fire'); add(k('Tab'), 'gun or missiles'); add(pair('WheelUp', 'WheelDown'), 'zoom'); add(k('KeyR'), 'start again'); }
    else if (watching()) {
      if (steered()) add(mice ? 'Mouse' : steerKeys(), 'steer the missile'); add(k('Boom'), 'self-destruct', !!shotCam.m); add(pair('WheelUp', 'WheelDown'), 'zoom');
      add(k('BracketLeft'), 'next one in the air', C.flying.length > 1); add(k('KeyO'), FS.antiair.on ? 'back to the gun' : 'back to the plane');
    } else if (spy.on) { add('Left click', 'take a picture'); add(k('Enter'), 'close the camera'); }
    else {
      if (K.VTOL && S.hov > 0.2) { add(steerKeys(), 'hover: move'); add(pair('ArrowUp', 'ArrowDown'), 'hover: up / down'); add(k('KeyH'), 'back to normal flight'); }
      else { add(mice ? 'Mouse' : steerKeys(), 'steer'); add(pair('ArrowUp', 'ArrowDown'), 'throttle'); add(k('KeyH'), 'hover', !!K.VTOL); }
      add(mice ? 'Left click' : pair('KeyQ', 'KeyE'), 'fire', C.armed); add(k('Tab'), 'next weapon', C.armed && C.stores.length > 0); add(k('KeyX'), C.plan && C.plan.jam ? 'jammer' : 'flares', C.armed && C.incoming < 9000); add(k('Digit0'), 'send friendly jets away', C.pals.some(e => e.alive) && !C.alone);
      add(k('BracketLeft'), 'watch your missile', C.flying.length > 0); add(k('KeyG'), 'landing gear', !!K.RETRACT && low && !S.onGround); add(pair('KeyF', 'KeyV'), 'flaps', low); add(k('Space'), 'brakes', low); add(k('ShiftLeft'), 'reverse thrust', S.onGround && S.tas > 15);
      add(k('Semicolon'), 'see-through helmet', startOpts.type === 'f35' && view === 1); add(k('Enter'), 'spy camera', startOpts.type === 'sr71'); add(k('KeyC'), 'change view'); add(k('KeyM'), 'map');
    }
    add(k('KeyP'), 'pause'); add(k('KeyI'), 'hide this');
    const now = rows.join('|'); if (now === helpWas) return; helpWas = now;
    el.replaceChildren(...rows.flatMap(r => r.map((text, n) => { const e = document.createElement(n ? 'dd' : 'dt'); e.textContent = text; return e; })));
  }

  // ---------- inventory: one box per weapon with the thing itself in 3D, what is left, and a frame round the chosen one ----------
  // The models are drawn by the same renderer, on top of the finished picture, each into the rectangle of its box. The box itself has no background, or it would cover them
  const shelf = { scene: null, cam: null, back: null, rects: [], at: 0, turn: 0 };
  function shelfReady() {
    if (shelf.scene) return true; if (!renderer.setScissor) return false;
    const s = shelf.scene = new THREE.Scene(); shelf.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 20); shelf.cam.position.set(0, 0, 8);
    const sun = new THREE.DirectionalLight(0xffffff, 2.6), rim = new THREE.DirectionalLight(0xbcd4ff, 1.1); sun.position.set(-2, 4, 5); rim.position.set(3, -1, -4); s.add(sun, rim, new THREE.AmbientLight(0xffffff, 1.0));
    shelf.back = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.5, depthWrite: false, toneMapped: false })); shelf.back.position.z = -9; shelf.back.renderOrder = -1; s.add(shelf.back);
    shelf.full = new THREE.MeshLambertMaterial({ vertexColors: true, toneMapped: false, side: THREE.DoubleSide }); shelf.none = new THREE.MeshLambertMaterial({ vertexColors: true, color: 0x4a4a4a, toneMapped: false, side: THREE.DoubleSide });
    shelf.body = new THREE.Mesh(new THREE.BufferGeometry(), shelf.full); shelf.body.frustumCulled = false; shelf.hold = new THREE.Group(); shelf.spin = new THREE.Group(); shelf.spin.add(shelf.body); shelf.hold.add(shelf.spin); s.add(shelf.hold); return true;
  }
  function drawShelf(dt) {
    if (+seenWas < 0.6 || ui.inv.hidden || $('hud').hidden || mode !== 'fly' || !invBox.length || !shelfReady()) return;
    if ((shelf.at -= dt) <= 0) { shelf.at = 0.5; shelf.rects = invBox.map(e => e.v.getBoundingClientRect()); }                           // boxes hardly ever move
    shelf.turn += dt; const auto = renderer.autoClear, h = innerHeight; renderer.setRenderTarget(null); renderer.autoClear = false; renderer.setScissorTest(true);
    invBox.forEach((e, i) => {
      const r = shelf.rects[i]; if (!r || r.width < 4) return; const y = h - r.bottom, g = e.geo; if (!g.boundingSphere) g.computeBoundingSphere(); const b = g.boundingSphere, tall = e.long ? b.radius * 1.04 * r.height / r.width : b.radius * 0.82, wide = tall * r.width / r.height;
      Object.assign(shelf.cam, { left: -wide, right: wide, top: tall, bottom: -tall }); shelf.cam.updateProjectionMatrix();
      { const m = shelf.back.material; if (m.see === undefined) m.see = m.opacity; m.opacity = cfg.ascii ? 1 : m.see; m.color.set(cfg.ascii ? e.sel ? 0x2a1d0a : 0x050808 : e.sel ? 0x4a3516 : 0x0e1515); } shelf.body.geometry = g; shelf.body.material = e.none ? shelf.none : shelf.full; shelf.body.position.copy(b.center).negate();
      shelf.spin.rotation.z = 0; shelf.hold.rotation.set(0.5, -0.6 + (e.sel ? shelf.turn * 1.2 : 0), 0); if (e.long) { shelf.hold.rotation.set(0.3, -Math.PI / 2 + 0.3, 0); if (e.sel) shelf.hold.rotation.y = -Math.PI / 2 + 0.3 + 0.45 * Math.sin(shelf.turn * 0.9); e.roll = (e.roll || 0) + (e.sel ? dt * 1.4 : 0); shelf.spin.rotation.z = e.roll; }
      renderer.setViewport(r.left, y, r.width, r.height); renderer.setScissor(r.left, y, r.width, r.height); renderer.clearDepth();
      renderer.render(shelf.scene, shelf.cam);
    });
    renderer.setScissorTest(false); renderer.setViewport(0, 0, innerWidth, h); renderer.autoClear = auto;
    if (cfg.ascii) FS.ascii.draw(renderer, shelf.rects.filter(r => r && r.width >= 4), Math.min(cfg.ascii, 6));          // small letters, or a missile would be three of them
  }
  let invFor = null, invBox = [];
  function inventory(C) {
    const p = C.plan, el = ui.inv; if (!p) return;
    if (invFor !== C.stores || invBox.plan !== p) {
      invFor = C.stores; invBox = []; invBox.plan = p; el.replaceChildren();
      const box = (geo, name, long) => { const d = document.createElement('div'), v = document.createElement('i'), n = document.createElement('b'), t = document.createElement('span'); t.textContent = name; const aid = name === 'Flares' || name === 'Jammer'; if (aid || invBox.length < 6) { const u = document.createElement('u'); u.textContent = keyName(aid ? 'KeyX' : 'Digit' + (invBox.length + 1)); if (aid) u.className = 'key'; d.append(u); } d.append(v, n, t); el.append(d); const e = { d, v, n, t, key: '', geo, long, sel: false, none: false }; invBox.push(e); return e; }, I = FS.craft.icon; shelf.at = 0;
      invBox.gun = p.gun ? box(I('gun', '', C.barrels[0].q.mm, !!C.barrels[0].q.spin), p.gun.name, true) : null; invBox.stores = C.stores.map(s => box(I(s.k, s.name), s.name, true)); const turn = C.stores.map(s => s.K.drop ? 0 : s.K.g), best = Math.max(0, ...turn); C.stores.forEach((s, i) => { if (!turn[i]) return; invBox.stores[i].d.append(make('em', `${C.topSpeed(s.K).toLocaleString('en')} km/h`)); const e = make('em', `turns ${turn[i]} g`); if (turn[i] === best && turn.some(g => g && g < best)) { e.className = 'best'; e.textContent = `most agile, ${turn[i]} g`; } invBox.stores[i].d.append(e); }); invBox.last = p.jam ? box(I('jam'), 'Jammer', true) : p.flares === 0 ? null : box(I('flare'), 'Flares', false);
    }
    if (gunUp && !gunIn()) gunUp = false;
    const show = (e, n, sel, none) => { e.sel = sel; e.none = none; const key = n + (sel ? '*' : '') + (none ? '-' : ''); if (e.key === key) return; e.key = key; e.n.textContent = n; e.d.className = (sel ? 'sel' : '') + (none ? ' none' : ''); };
    if (invBox.gun) show(invBox.gun, C.gunOff ? '0' : S.spec.arcade ? '∞' : C.barrels.map(b => Math.ceil(b.left)).join('+'), gunUp, !S.spec.arcade && !C.rounds);
    C.stores.forEach((s, i) => { const e = invBox.stores[i]; if (e) show(e, String(s.left), !gunUp && i === C.chosen, !s.left); });
    if (invBox.last) show(invBox.last, p.jam ? C.jamming ? 'ON' : C.jamReady ? 'ready' : '...' : String(C.flares), false, !p.jam && !C.flares);
  }
  let armsUp = 0;                                               // the line of text stays clear of the boxes, however tall they are
  const statusLine = C => { const p = C.plan, W = C.store; return !p ? '' : `${gunUp && p.gun ? p.gun.name : W ? W.name : ''}   `; };
  function hud(dt) {
    // The airport marker moves every frame; the rest updates 12 times a second.
    t1.set(target.x - FS.origin.x, target.y + 15, target.z - FS.origin.z);
    const dx = target.x - S.p.x, dz = target.z - S.p.z, dist = Math.hypot(dx, dz);
    const veiled = FS.combat.veil({ x: target.x, y: target.y + 15, z: target.z }); t1.set(target.x - FS.origin.x, target.y + 15, target.z - FS.origin.z).applyMatrix4(camera.matrixWorldInverse);
    const inFront = t1.z < -1 && !veiled;
    t1.applyMatrix4(camera.projectionMatrix);
    const on = inFront && Math.abs(t1.x) < 0.98 && Math.abs(t1.y) < 0.98 && dist > 1500;
    if (ui.mark.hidden === on) ui.mark.hidden = !on;
    if (on) ui.mark.style.transform = `translate(${((t1.x + 1) * uw / 2).toFixed(1)}px,${((1 - t1.y) * uh / 2 - 20).toFixed(1)}px)`;
    if (!ui.note.hidden && clock > noteUntil) ui.note.hidden = true;

    if ((hudT -= dt) > 0) return;
    hudT = 1 / 12;
    if ((nearT -= 1 / 12) <= 0) {
      nearT = 2;
      if (!targetPinned) { world.airportsNear(S.p.x, S.p.z, 22000, near); if (near.length) target = near[0]; }
    }
    put(ui.spd, String(Math.round(S.ias * KT)));
    { const V = S.spec.VFINAL || S.spec.Vs1 * 1.3, most = V * 2.4; ui.landF.style.transform = `scaleX(${clamp(S.ias / most, 0, 1).toFixed(3)})`; }
    put(ui.spdI, `${(Math.round(S.vs * 2) / 2).toFixed(1).replace('-0.0', '0.0')} m/s`);
    put(ui.alt, String(Math.round(S.alt / 5) * 5));
    put(ui.altI, S.agl < 760 ? `${Math.max(0, Math.round(S.agl - S.spec.GEAR_H))} m above ground` : '');
    put(ui.hdg, String(Math.round(S.hdg) % 360).padStart(3, '0') + '°');
    const brg = bearing(dx, dz), rel = ((brg - S.hdg + 540) % 360) - 180;
    FS.nav = { name: target.name, dist, brg, run: target.hdg, rwy: `${two(target.numA)}/${two(target.numB)}` };   // for the cockpit displays
    const arrow = Math.abs(rel) < 6 ? 'ahead' : Math.abs(rel) > 150 ? 'behind' : `${Math.round(Math.abs(rel))}° ${rel > 0 ? 'right' : 'left'}`;
    put(ui.target, `${target.name}, ${km(dist)} km ${arrow}, runway ${two(target.numA)}/${two(target.numB)}${sideOf(target)[0] ? ', ' + sideOf(target)[0].toLowerCase() : ''}`);
    { const side = sideOf(target); put(ui.mark, `${target.name} ${km(dist)} km${side[0] ? ', ' + side[0].toLowerCase() : ''}`); ui.mark.style.color = side[0] ? side[1] : ''; }
    const back = input.rev ? input.revK : 0; ui.thr.style.transform = `scaleX(${(input.rev ? back : input.thr).toFixed(2)})`; ui.thrBox.className = input.rev ? 'rev' : '';
    put(ui.thrN, input.rev ? 'reverse' : 'throttle'); put(ui.thrT, Math.round((input.rev ? back : input.thr) * 100) + '%');
    // Red line: the power this plane needs to get off this runway
    if (S.onGround && S.spec.VR) { if ((goT -= 1) <= 0) { goT = 60; const a = world.airportInCell(Math.floor(S.p.x / FS.C.CELL), Math.floor(S.p.z / FS.C.CELL)); ui.thrGo.style.left = `${Math.round((a && a.ship ? 1 : F.takeOffPower(S.spec, a ? a.L : 1500)) * 100)}%`; } } else goT = 0;
    ui.thrGo.hidden = !S.onGround || input.rev;
    put(ui.flap, ['up', 'half', 'full'][input.flap]);
    put(ui.trim, String(Math.round(input.trim * 100)));
    const R = plane.rig; ui.ills.hidden = !R.broken;                       // what is wrong with the plane
    if (R.broken) put(ui.ills, [R.flames > 0 && 'FIRE: throttle to 0', ...R.inside.filter(q => q.h < 0.9).map(q => `${{ engine: 'Engine', fuel: 'Tank', controls: 'Controls', instruments: 'Instruments' }[q.kind]}${q.kind === 'engine' && R.inside.filter(x => x.kind === 'engine').length > 1 ? ' ' + (q.i + 1) : ''} ${Math.round(q.h * 100)}%`), R.tank < 0.98 && `Fuel ${Math.round(R.tank * 100)}%`, R.weak < 0.7 && 'Weak: do not pull hard'].filter(Boolean).join('\n'));
    ui.vt.hidden = !(S.hov > 0.02); if (S.hov > 0.02) { put(ui.vtT, S.hov < 0.98 ? `${Math.round(S.hov * 100)}%` : `${Math.round(S.jv * KT)} kt`); ui.thr.style.transform = `scaleX(${clamp(S.lift, 0, 1).toFixed(2)})`; put(ui.thrT, Math.round(S.lift * 100) + '%'); }
    ui.rev.hidden = true;
    ui.brk.hidden = !input.brake || !S.onGround && !S.spec.AB; put(ui.brkT, holdBrake ? 'parking' : S.onGround ? S.spec.AB ? 'wheels + air' : 'wheels' : 'air');
    ui.gearBox.hidden = !S.spec.RETRACT; put(ui.gear, S.gearPos > 0.95 ? 'down' : S.gearPos < 0.05 ? 'up' : 'moving');
    const C = FS.combat;
    ui.arms.hidden = ui.inv.hidden = !C.armed; if (C.armed) { inventory(C); const up = 106 + (ui.inv.offsetHeight || 84) + 34; if (up !== armsUp) { armsUp = up; ui.arms.style.bottom = `${up}px`; } } const heat = C.armed ? C.heat : 0; ui.heat.hidden = heat < 0.02;
    ui.heat.className = C.hot ? 'hot' : heat > 0.6 ? 'warm' : ''; ui.heat.firstElementChild.style.width = `${Math.round(heat * 100)}%`;
    helpList();
    { const R = plane.rig, tank = R ? R.tank : 1, t = $('tally'); put(t, `${C.armed || C.kills ? `Kills ${C.kills}   Sites destroyed ${C.sitesDown}` : ''}${tank < 0.995 || R && R.leak > 0 ? `${C.armed ? '\n' : ''}Fuel ${Math.ceil(tank * 100)} %${R.leak > 0 ? ', leaking' : ''}` : ''}${C.crew.on ? `\nGround crew ${Math.floor(C.crew.t / C.crew.need * 100)} %` : ''}`); t.className = R && R.leak > 0 ? 'leak' : ''; }
    if (C.armed) put(ui.arms, statusLine(C) + (FS.antiair.on ? '' : C.on ? `  health ${Math.round(C.hp)}, wave ${C.wave}, ${C.kills} shot down` : C.foes || C.hp < 99 ? `  health ${Math.round(C.hp)}` : !C.fight ? `  fighting off (${keyName('Comma')})` : ''));
    const L = FS.missions.lines(), key = FS.missions.current ? FS.missions.current.name + L.map(x => x.join()).join('|') + Math.floor(FS.missions.time) : '';
    if (key !== goalsWas) {
      goalsWas = key; const g = $('goals'); g.textContent = ''; g.hidden = !key;
      if (key) { g.append(make('b', `${FS.missions.current.name}  ${clockText(FS.missions.time)}`)); for (const [t, c] of L) g.append(make('span', t, c)); }
    }
    maxG = Math.max(maxG, S.g); put(ui.gee, `${S.g.toFixed(1)} g, most ${maxG.toFixed(1)}`);
    const warn = S.crashed ? '' : S.out > 0 ? 'BLACKOUT' : S.hov > 0.9 && S.lift > 0.99 && S.vs < -1.5 ? 'AIR TOO THIN TO HOVER: speed up or go lower' : S.dim > 0.35 ? 'TOO MANY G: ease off' : plane.rig.weak < 0.35 && S.g > 2.5 ? 'WING DAMAGED: pull gently' : C.incoming < 9000 ? `MISSILE ${(C.incoming / 1000).toFixed(1)} km: turn hard, press ${keyName('KeyX')}` : S.stall > 0.5 && !S.onGround ? 'STALL: nose down, add power' : C.threat ? C.threat
      : S.ias > S.spec.Vne ? 'TOO FAST' : S.gearPos > 0.5 && S.spec.RETRACT && !S.onGround && S.ias > S.spec.VGEAR * 1.05 ? `GEAR IS DOWN: press ${keyName('KeyG')}` : S.gearPos < 0.9 && !S.onGround && S.agl < 220 && S.vs < -1 && S.ias < S.spec.VGEAR ? `GEAR IS UP: press ${keyName('KeyG')}` : S.flapPos > 0.1 && S.ias > S.spec.Vfe ? 'Flaps up: too fast' : '';
    ui.warn.hidden = !warn; put(ui.warn, warn);
    if (!ui.stats.hidden) {
      const i = renderer.info.render;
      put(ui.stats, `${Math.round(fps)} fps, scale ${renderer.getPixelRatio().toFixed(2)}\n${i.calls} draws, ${(i.triangles / 1000).toFixed(0)}k triangles`);
    }
  }

  // ---------- map ----------
  FS.map.create({ world, seed: seedText, mini: $('mini'), big: $('atlasC'), info: $('atlasI'), font: () => family(), target: () => target, setTarget: a => { target = a; targetPinned = true; } });
  $('atlasT').textContent = `Map of ${seedText}`;
  function openMap() {                                     // the flight waits while you read the map
    if (mode !== 'fly') return;
    mode = 'map'; keys.clear(); dragging = fireGun = fireMissile = false;
    if (document.exitPointerLock && locked) document.exitPointerLock(); FS.sound.suspend();
    FS.map.open(S); $('atlas').hidden = false; $('hud').hidden = true;
  }
  function closeMap(byEsc) { FS.map.close(); $('atlas').hidden = true; resume(byEsc); }
  $('atlasX').onclick = () => { if (first) first.end(null); else closeMap(); }; $('atlasMe').onclick = () => FS.map.centre(S);
  $('atlasLo').onclick = () => FS.map.lift(-150); $('atlasHi').onclick = () => FS.map.lift(150); $('atlasDel').onclick = () => FS.map.clearRoute();
  $('atlasGo').onclick = () => { closeMap(); FS.map.route.at = 0; autopilot(true); };
  $('atlasP').onclick = () => FS.map.zoom(1 / 1.5); $('atlasN').onclick = () => FS.map.zoom(1.5);

  // ---------- logbook: medals and totals, kept in the browser ----------
  const book = { medals: {}, flights: 0, seconds: 0, km: 0, landings: 0, best: 0, kills: 0, razed: 0, broken: 0, topG: 1 };
  try { const b = JSON.parse(localStorage.getItem('flight-sim-log') || '{}'); for (const k in book) if (k === 'medals') { if (b.medals && typeof b.medals === 'object') for (const m of FS.missions.LIST) { const x = b.medals[m.id]; if (x && ['Gold', 'Silver', 'Bronze'].includes(x.medal)) book.medals[m.id] = { medal: x.medal, why: String(x.why || '').slice(0, 60) }; } } else if (Number.isFinite(b[k])) book[k] = b[k]; } catch (e) { /* broken: start a new one */ }
  const saveBook = () => { try { localStorage.setItem('flight-sim-log', JSON.stringify(book)); } catch (e) { /* private mode */ } };
  addEventListener('pagehide', saveBook); addEventListener('pagehide', () => FS.fun.save());
  FS.fun.create({ solo: () => world.solo, book, nameOf: k => F.SPECS[k][0].name, news: (a, b) => note(a, b, 6), beep: () => FS.sound.beep(1318, 0.4) }); FS.combat.onKill = e => { FS.fun.kill(e); if (!FS.antiair.on) taped(e); };
  FS.radio.create({ call: () => cfg.call || 'Alfa', world, keys, S: () => cur, vol: () => cfg.vol, note, beep: f => FS.sound.beep(f, 0.05), target(a) { target = a; targetPinned = true; }, back() { if (mode === 'fly') canvas.focus(); }, press(a, ms) { const code = phys(a); dispatchEvent(new KeyboardEvent('keydown', { code, detail: 7 })); setTimeout(() => dispatchEvent(new KeyboardEvent('keyup', { code, detail: 7 })), ms || 90); }, throttle(v) { input.thr = v; if (v > 0) holdBrake = false; }, auto(v) { if (!!auto !== v) autopilot(v); }, hour: () => hourNow, storm: () => FS.sky.U.uStorm ? FS.sky.U.uStorm.value : 0, nameOf: k => F.SPECS[k][0].name, goal: () => { const n = $('goals'); const q = n.querySelector && n.querySelector('.now'); return q ? q.textContent : ''; }, library() { drawLibrary(); }, brake(ms) { keys.add('Space'); setTimeout(() => keys.delete('Space'), ms); }, sky(h) { hourNow = h; FS.sky.setHour(h); }, zoom(k) { zoomBy(k); }, secret() { FS.fun.everything(true); $('allOpen').checked = true; FS.sound.beep(1568, 0.5); note('Everything unlocked', 'All planes stand open in the hangar', 6); }, allowed: () => cfg.mic, allow() { if (!cfg.mic) { cfg.mic = true; save(); } } }); FS.radio.talk = cfg.talk;

  // ---------- menu ----------
  const menu = $('menu'), make = (tag, text, cls) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; };
  const { GROUPS, ABOUT } = FS.hangar, nameOf = k => F.SPECS[k][0].name;
  let group = '', page = 'home', mission = FS.missions.LIST[0], cat = mission.cat;
  // Settings have four parts; the keys are a page of their own with the same row of tabs
  // The bar on top has few entries; pages that belong together share one, with a row of tabs above the page
  const PARTS = { play: ['free', 'missions', 'war', 'net'], hangar: ['hangar', 'build'], options: ['options', 'keys'] }, lastIn = { play: 'free', hangar: 'hangar', options: 'options' };
  let tab = 'game', over = false;                            // over: the menu shows the result of a mission
  function showTab() { for (const t of ['game', 'picture', 'sound']) $('t-' + t).hidden = t !== tab; for (const b of menu.querySelectorAll('[data-tab]')) b.setAttribute('aria-selected', String(b.dataset.tab === (page === 'keys' ? 'keys' : tab))); }
  for (const b of menu.querySelectorAll('[data-tab]')) b.onclick = () => { if (b.dataset.tab === 'keys') show('keys'); else { tab = b.dataset.tab; show('options'); } for (const q of menu.querySelectorAll('[data-tab]')) if (q.dataset.tab === b.dataset.tab && q.offsetParent) q.focus(); };
  // Short choices are a row of joined buttons. The select behind stays the one that counts
  function segs() {
    for (const e of menu.querySelectorAll('select[data-seg]')) {
      let r = e.nextElementSibling; if (!r) { r = make('span', undefined, 'seg'); r.setAttribute('role', 'group'); r.setAttribute('aria-label', e.parentNode.firstChild.textContent.trim()); e.hidden = true; e.after(r); for (const o of e.options) { const b = make('button', o.textContent); b.type = 'button'; b.onclick = v => { v.preventDefault(); e.value = o.value; e.dispatchEvent(new Event('change')); segs(); }; r.append(b); } }
      [...r.children].forEach((b, i) => b.setAttribute('aria-pressed', String(i === e.selectedIndex)));
    }
  }
  // ---------- the game as a file ----------
  // On the website the button shows until this version was downloaded, and again when a newer one is out. A downloaded copy looks once at its start
  // whether the website has a newer version (it reads only the first lines) and offers that; without internet nothing happens
  const SITE = 'https://adra19.github.io/skybound/', atHome = /^https?:$/.test(location.protocol || ''), LOADED = 'skybound-downloaded', stamp = t => { const m = /<meta name="version" content="([0-9a-f]{10}) (\d{11})"/.exec(t); return m ? { id: m[1], size: +m[2] } : null; };
  const load = { offer: null, busy: false, text: '' }, loadedId = () => { try { return localStorage.getItem(LOADED) || ''; } catch (e) { return ''; } };
  const OWN = (() => { const m = document.querySelector ? document.querySelector('meta[name=version]') : null; return stamp(`<meta name="version" content="${m ? m.content : ''}"`); })();
  function showLoad() { const b = $('bLoad'), o = load.offer; b.hidden = !(o || load.text) || mode === 'paused' || page !== 'home'; b.disabled = load.busy; if (!b.hidden) b.textContent = load.text || (!atHome || loadedId() ? 'Download the new version' : 'Download the game'); }
  async function lookForNew() {
    if (atHome) { if (OWN && loadedId() !== OWN.id) load.offer = OWN; showLoad(); return; }
    if (!OWN || typeof fetch !== 'function') return;
    try {
      const r = await fetch(SITE, { cache: 'no-cache', credentials: 'omit', referrerPolicy: 'no-referrer' }), read = r.body.getReader(), dec = new TextDecoder(); let t = ''; if (!r.ok) return;
      while (t.length < 20000 && !stamp(t)) { const { done, value } = await read.read(); if (done) break; t += dec.decode(value.subarray(0, 20000), { stream: true }); } read.cancel().catch(() => {});
      const v = stamp(t); if (v && v.id !== OWN.id && v.id !== loadedId()) { load.offer = v; showLoad(); }
    } catch (e) { /* no internet: the copy just goes on */ }
  }
  $('bLoad').onclick = async () => {
    if (load.busy || !load.offer) return; load.busy = true; let size = load.offer.size; const tell = t => { load.text = t; showLoad(); }; tell('Downloading 0 %');
    try {
      const r = await fetch(atHome ? location.href.split('#')[0] : SITE, { cache: 'no-cache', credentials: 'omit' }); if (!r.ok) throw new Error(String(r.status)); const read = r.body.getReader(), parts = []; let got = 0, v = null, shownPc = 0;
      for (;;) { const { done, value } = await read.read(); if (done) break; if (!v && got < 20000) { v = stamp(new TextDecoder().decode(value.subarray(0, 20000))); if (v) size = v.size; } parts.push(value); got += value.length; const pc = Math.min(99, Math.floor(got / size * 100)); if (pc !== shownPc) { shownPc = pc; tell(`Downloading ${pc} %`); } }
      if (!v || got !== v.size) throw new Error('incomplete');
      const a = make('a'), url = URL.createObjectURL(new Blob(parts, { type: 'text/html' })); a.href = url; a.download = 'Skybound.html'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
      try { localStorage.setItem(LOADED, v.id); } catch (e) { /* private mode: it will be offered again */ } load.offer = null; tell('Downloaded: Skybound.html'); setTimeout(() => { load.busy = false; tell(''); }, 6000);
    } catch (e) { tell('Download failed. Check your internet'); setTimeout(() => { load.busy = false; tell(''); }, 4000); }
  };
  // ---------- Ctrl + W ----------
  // A page cannot forbid it. In a flight the browser asks first (and the game waits); in full screen the page may take the keys itself, then nothing happens at all
  addEventListener('beforeunload', e => { if (leaving || !started || !['fly', 'ejected', 'crashed', 'paused', 'map'].includes(mode)) return; e.preventDefault(); e.returnValue = ''; if (mode === 'fly') pause(); });
  const whole = () => !!document.fullscreenElement, canFull = !!document.fullscreenEnabled;
  function drawFull() { const b = $('bFull'); b.hidden = !canFull; b.textContent = whole() ? 'Leave full screen' : 'Full screen'; }
  async function goFull(on) {
    try { if (on) { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); if (navigator.keyboard && navigator.keyboard.lock) await navigator.keyboard.lock(['KeyW', 'KeyT', 'KeyN', 'Tab', 'Escape']); } else if (whole()) await document.exitFullscreen(); } catch (x) { /* not allowed here */ }
  }
  if (canFull) {
    $('bFull').onclick = () => { cfg.full = !whole(); save(); goFull(cfg.full); }; document.addEventListener('fullscreenchange', () => { if (!whole() && !leaving && cfg.full) { cfg.full = false; save(); } drawFull(); });
    if (cfg.full) addEventListener('pointerdown', e => { if (!whole() && !(e.target.closest && e.target.closest('#bFull'))) goFull(true); }, { once: true });          // as last time; the browser wants a click for it
  }
  drawFull();
  function show(p) {
    if (p === 'home' && mode === 'paused') p = 'options';                       // over a flight the settings stand right under the pause buttons
    const was = page; page = p; if (was === 'build' && p !== was && !started && mode === 'menu') resetFlight(withPlane(runwayStart())); for (const e of menu.querySelectorAll('.page')) e.hidden = e.id !== 'p-' + p;
    for (const b of menu.querySelectorAll('[data-page]')) if (b.dataset.page === p) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    if (p === 'home') { drawHome(); drawQuick(); } if (p === 'missions') drawMissions(); if (p === 'war') drawWar(); if (p === 'hangar') { drawHangar(); const L = $('hList'), at = [...L.children].find(e => e.getAttribute && e.getAttribute('aria-current')); if (at && at.offsetTop) L.scrollTop = at.offsetTop - L.offsetTop - 90; } if (p === 'build') FS.builder.open(); if (p === 'log') drawLog(); if (p === 'net') FS.net.draw(); if (p === 'free') drawFree(); if (p === 'keys') drawKeys(); foot();
    for (const g in PARTS) if (PARTS[g].includes(p)) lastIn[g] = p; const part = Object.keys(PARTS).find(g => PARTS[g].includes(p)); for (const b of menu.querySelectorAll('[data-go]')) if (b.dataset.go === part) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    for (const r of menu.querySelectorAll('[data-sub]')) r.hidden = r.dataset.sub !== part;
    menu.dataset.page = p; menu.dataset.mode = mode === 'paused' ? 'paused' : ''; $('nHome').hidden = mode === 'paused'; $('head').hidden = mode === 'paused' ? !['options', 'keys', 'missions'].includes(p) || p === 'missions' && !over : p !== 'home'; $('bPlane').textContent = mode === 'paused' ? 'Change plane' : 'Choose a plane'; showTab(); segs(); showLoad();
  }
  for (const b of menu.querySelectorAll('[data-page]')) b.onclick = () => show(b.dataset.page);
  if (typeof MutationObserver !== 'undefined') new MutationObserver(() => $('state').classList.toggle('idle', $('state').textContent === 'Ready')).observe($('state'), { childList: true });          // only news is worth a place in the bar
  for (const b of menu.querySelectorAll('[data-go]')) b.onclick = () => show(lastIn[b.dataset.go]);
  // Everything the radio understands, under the keys
  function drawLibrary() { const L = $('radioAll'); if (!L) return; L.textContent = ''; let head = ''; for (const q of FS.radio.LIB) { if (!q.does) continue; if (q.head !== head) { head = q.head; L.append(make('h3', head)); } const p = make('p'); p.append(make('b', q.does + ': '), q.say.slice(0, 6).join(', ')); L.append(p); } }
  function drawKeys() {
    drawLibrary();
    const B = $('binds'); B.textContent = ''; const doing = a => { for (const [, l] of ACTIONS) for (const [k, t] of l) if (k === a) return t.replace(/ \(.*/, '').replace(/\. .*/, ''); return a; };
    if (Object.values(cfg.binds).some(k => /^Control/.test(k))) B.append(make('p', 'You use Ctrl. In a normal window Ctrl + W closes the page, so the browser asks first during a flight. In full screen (button on the start page) it does nothing.', 'swap'));
    if (swapped) { const p = make('p', `${keyName(swapped.a)} was already used for "${doing(swapped.other)}". Now ${keyName(swapped.a)} is "${doing(swapped.a)}", and "${doing(swapped.other)}" moved to ${keyName(swapped.other)}.`); p.className = 'swap'; p.setAttribute('role', 'status'); B.append(p); }
    // The search: by what a key does, by the key itself or by the heading
    const find = $('keyFind').value.trim().toLowerCase(), hit = (...t) => !find || t.some(x => x.toLowerCase() === find) || find.length > 1 && t.some(x => x.toLowerCase().includes(find)) || find.length === 1 && !ALL.some(a => keyName(a).toLowerCase() === find) && t.some(x => x.toLowerCase().includes(find)); let found = 0;
    for (const id of ['kMouse', 'kPad']) { const l = [...$(id).children]; let n = 0; for (let i = 0; i + 1 < l.length; i += 2) { const yes = hit(l[i].textContent, l[i + 1].textContent, id === 'kMouse' ? 'mouse' : 'gamepad'); l[i].hidden = l[i + 1].hidden = !yes; if (yes) n++; } $(id).hidden = $(id + 'H').hidden = !n; found += n; }
    for (const [title, all] of ACTIONS) {
      const list = all.filter(([a, does]) => asking === a || hit(does, keyName(a), title)); found += list.length; if (!list.length) continue;
      const d = make('dl'); d.className = 'keys'; B.append(make('h2', title), d);
      for (const [a, does] of list) { const t = make('dt'), b = make('button', asking === a ? 'Press or scroll' : keyName(a)); b.title = 'Change this key'; if (asking === a) b.className = 'ask'; else if (swapped && (a === swapped.a || a === swapped.other)) b.className = 'moved'; b.onclick = () => { asking = asking === a ? null : a; drawKeys(); }; t.append(b); if (SWITCH.includes(a)) { const w = make('button', isSwitch(a) ? 'Toggle' : 'Hold'); w.className = isSwitch(a) ? 'way on' : 'way'; w.title = isSwitch(a) ? 'One press on, the next one off' : 'Works while you hold it'; w.onclick = () => { if (isSwitch(a)) delete cfg.toggles[a]; else cfg.toggles[a] = 1; keys.delete(a); save(); drawKeys(); }; t.append(w); } d.append(t, make('dd', cfg.invert && a === 'KeyS' ? 'Nose down' : cfg.invert && a === 'KeyW' ? 'Nose up' : swapped && a === swapped.other ? `${does} (moved, was ${NAMES[swapped.code] || swapped.code.replace(/^Key|^Digit/, '')})` : SWITCH.includes(a) ? does.replace(' (hold)', '') : does)); }
    }
    $('keyNone').hidden = found > 0;
  }
  $('keyFind').oninput = () => drawKeys();
  $('keysBack').onclick = () => { cfg.binds = {}; cfg.toggles = {}; swapped = null; rebind(); save(); drawKeys(); };
  const kts = v => Math.round(v * KT / 5) * 5;
  function foot() {
    const k = cur ? startOpts.type : cfg.plane, K = page === 'build' && FS.builder.drawing || F.SPECS[k][0], e = $('foot'); e.textContent = '';
    e.append(make('b', K.name)); for (const t of [`${K.M.toLocaleString('en')} kg`, `span ${K.B} m`, `takes off at ${kts(K.VR)} kt`, `stalls at ${kts(K.Vs1)} kt`, `up to ${K.fbw ? K.GMAX : 4} g`]) e.append(make('span', t));
  }
  const canFly = () => compiled;
  function ready() { for (const b of menu.querySelectorAll('.tile, .go')) b.disabled = !canFly(); $('bGo').disabled = !canFly(); }

  // Instant action
  const QUICK = [
    ['Take off', () => `${nameOf(cfg.plane)}, lined up on the runway.`, () => fly(withPlane(runwayStart()))],
    ['Land', () => `${nameOf(cfg.plane)}, three kilometres before the runway.`, () => fly(withPlane({ airport: started ? target : home, mode: 'final' }))],
    ['Dogfight', () => `${nameOf(withPlane(dogStart).type)} against wave after wave of enemies.`, () => fly(withPlane(dogStart))],
    ['Anti-air', () => `Sit at the gun and defend a base against waves of jets.${FS.antiair.best ? ` Best: wave ${FS.antiair.best}.` : ''}`, () => flyAntiAir()],
    ['Missions', () => { const n = FS.missions.LIST.length, k = FS.missions.LIST.filter(m => book.medals[m.id]).length; return `${n} missions, ${k} medal${k === 1 ? '' : 's'} so far.`; }, () => show('missions')],
    ['Free flight', () => 'Choose the airport, the time of day and the world.', () => show('free')],
  ];
  // Time of day in this flight. It runs on by itself: an hour a minute (a quarter of that in missions), so dusk and night come while you fly
  let hourNow = cfg.hour, hourT = 0; const dark = h => h < 6 || h >= 19.5, hourText = h => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor(h % 1 * 60)).padStart(2, '0')}`;
  // Free flights go on at the hour where the last one ended; choosing a time of day in the menu starts again from there
  let hourFrom = null;
  function passTime(dt) { if (!cfg.flow || (hourT += dt) < 2) return; hourNow = (hourNow + hourT / (startOpts.mission ? 240 : 60)) % 24; if (!startOpts.mission) hourFrom = hourNow; hourT = 0; FS.sky.setHour(hourNow); }
  // How a plane does, as bars: for the hangar and the start page
  function bars(K) {
    const push = K.jet ? (K.TAB || K.TMIL) / (K.M * 9.81) : K.TS / (K.M * 9.81), rows = [['Power for its weight', push / 1.5, push.toFixed(2)], ['Speed limit', K.Vne / 470, `${kts(K.Vne)} kt`], ['Load limit', (K.fbw ? K.GMAX : 4) / 9, `${K.fbw ? K.GMAX : 4} g`], ['Slowest speed', K.Vs0 / 80, `${kts(K.Vs0)} kt`], ['Wingspan', K.B / 80, `${K.B} m`], ['Weight', Math.cbrt(K.M) / Math.cbrt(450000), `${K.M.toLocaleString('en')} kg`]];
    const g = make('div', undefined, 'spec'); for (const [n, v, t] of rows) { const bar = make('div'), i = make('i'); i.style.width = `${clamp(v, 0.02, 1) * 100}%`; bar.append(i); g.append(make('span', n), bar, make('span', t)); } return g;
  }
  // Start page: the plane you fly next, what you have done so far, the next missions, and flights that start at once
  function drawHome() {
    const k = cfg.plane, B = $('homePlane'), N = $('homeNext'), K = F.SPECS[k][0], load = FS.arms.PLANES[k], won = FS.missions.LIST.filter(m => book.medals[m.id]).length; B.textContent = N.textContent = '';
    const top = make('div', undefined, 'top'), l = make('div'), r = make('div'); l.append(make('h2', K.name), make('p', load ? load.role : K.liner ? 'Airliner' : 'No weapons', 'sub')); r.append(make('b', `${won} of ${FS.missions.LIST.length}`), make('p', 'medals', 'sub')); top.append(l, r); { const L = FS.fun.level(); B.append(make('p', `${callOf()}, ${L.title}, level ${L.n}`, 'sub'), xpBar(L)); } B.append(top);
    const facts = make('div', undefined, 'facts'); for (const [n, v] of [['In the air', `${(book.seconds / 3600).toFixed(1)} h`], ['Landings', book.landings], ['Shot down', book.kills], ['Destroyed', book.razed]]) { const d = make('div'); d.append(make('span', n), make('b', String(v))); facts.append(d); }
    B.append(facts, bars(K)); const row = make('div', undefined, 'row'); B.append(row); const add = (t, go) => { const b = make('button', t, 'alt'); b.onclick = go; row.append(b); };
    add('Build a plane', () => show('build')); add(dark(cfg.hour) ? 'Switch to day' : 'Switch to night', () => { cfg.hour = dark(cfg.hour) ? 12 : 22; hourFrom = null; save(); FS.sky.setHour(cfg.hour); $('hour').value = String(cfg.hour); drawHome(); });
    // the war is a thing of its own: where it stands, and the way to it
    const W = FS.career, C = W.now, go = make('button', !C ? 'Start a war' : C.over ? 'New war' : 'To the front', 'go'); go.onclick = () => show('war'); N.append(make('h2', 'War'));
    if (C) { const T = W.COUNTRIES, own = C.bases.filter(b => b.side === 'friend').length, foe = C.bases.filter(b => b.side === 'enemy').length; N.append(make('p', `${T[C.us].name} against ${T[C.them].name}`, 'sub')); const F2 = make('div', undefined, 'facts'); for (const [n, v] of [['Day', C.day], ['Our bases', own], ['Enemy bases', foe], ['Shot down', C.kills]]) { const d = make('div'); d.append(make('span', n), make('b', String(v))); F2.append(d); } N.append(F2); if (C.over) N.append(make('p', C.over === 'won' ? 'You have won this war.' : 'This war is lost.')); else if (C.attack) N.append(make('p', `${W.base(C.attack).name} is under attack.`)); }
    else N.append(make('p', 'Lead a country against another, base by base, day by day.', 'sub'));
    N.append(go);
  }
  // Small drawings for the quick starts, in their order
  const ICONS = ['M3 20h18M4 14l15-7M13 5l6 2-2 6', 'M3 20h18M4 6l13 9M18 9l-1 6-6 1', 'M12 2v5M12 17v5M2 12h5M17 12h5M12 6a6 6 0 1 0 .01 0', 'M4 21h16M8 21l2-6h5l2 6M10 14 19 4M13 16l9-10M4 5l3 2M3 10h3', 'M12 3a5 5 0 1 0 .01 0M9 12l-2 9 5-3 5 3-2-9', 'M12 3a9 9 0 1 0 .01 0M3 12h18M12 3c-6 6-6 12 0 18M12 3c6 6 6 12 0 18'];
  function drawQuick() { const q = $('quick'); q.textContent = ''; QUICK.forEach(([t, d, go], i) => {
      const b = make('button', undefined, 'tile'), v = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); v.setAttribute('viewBox', '0 0 24 24'); v.setAttribute('aria-hidden', 'true'); p.setAttribute('d', ICONS[i]); v.append(p); b.append(v, make('b', t), make('span', d())); b.onclick = go; b.disabled = !canFly(); q.append(b); }); }

  // Missions
  function drawMissions() {
    const c = $('cats'), l = $('mList'); c.textContent = l.textContent = '';
    for (const k of FS.missions.cats) { const b = make('button', k); b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(k === cat)); b.onclick = () => { cat = k; mission = k === 'Today' ? FS.missions.daily : FS.missions.LIST.find(m => m.cat === k); drawMissions(); }; c.append(b); }
    if (cat === 'Today') { drawToday(l); return; }
    for (const m of FS.missions.LIST) if (m.cat === cat) { const b = make('button'); b.append(make('span', m.name), make('i', book.medals[m.id] ? book.medals[m.id].medal : '')); if (m === mission) b.setAttribute('aria-current', 'true'); b.onclick = () => { mission = m; drawMissions(); }; l.append(b); }
    const B = $('mBrief'), m = mission; B.textContent = '';
    B.append(make('h2', m.name), make('p', `${nameOf(m.plane)}, ${m.hour < 9 ? 'early morning' : m.hour < 15 ? 'daytime' : m.hour < 18 ? 'afternoon' : m.hour < 20 ? 'sunset' : 'night'}. ${words(m.text)}`));
    const medal = m.sink ? `Gold: touch down at under ${m.sink[0].toFixed(1)} m/s. Silver: under ${m.sink[1].toFixed(1)}.` : m.par ? `Gold: under ${clockText(m.par[0])}. Silver: under ${clockText(m.par[1])}.` : 'Gold: bring the plane back without a scratch.';
    B.append(make('p', medal)); const got = book.medals[m.id]; if (got) B.append(make('p', `Your best: ${got.medal}, ${got.why}.`));
    const b = make('button', 'Fly this mission', 'go'); b.disabled = !canFly(); b.onclick = () => flyMission(m); B.append(b);
  }
  // Today's challenge: one task, the same for everyone, and a line to send to friends
  let copied = false; function drawToday(l) {
    const m = FS.missions.daily, D = FS.fun.D.daily, best = D[m.date] || 0, B = $('mBrief'); mission = m; B.textContent = ''; for (const d of Object.keys(D).sort().reverse().slice(0, 14)) { const p = make('p', `${d}: ${D[d].toLocaleString('en')}`); l.append(p); } if (!Object.keys(D).length) l.append(make('p', 'Your scores of each day stand here.'));
    B.append(make('h2', `${m.name}, ${m.date}`), make('p', `${nameOf(m.plane)}. ${m.text}`), make('p', 'One new task every day, the same for everyone. Up to 10,000 points. Try as often as you like, the best counts.')); if (best) B.append(make('p', `Your best today: ${best.toLocaleString('en')}`));
    const go = make('button', 'Fly today\'s challenge', 'go'); go.disabled = !canFly(); go.onclick = () => flyMission(m); B.append(go);
    if (best) { const text = `Skybound, ${m.date}, ${m.name} in the ${nameOf(m.plane)}: ${best.toLocaleString('en')} points. Beat that: https://adra19.github.io/skybound/`, c = make('button', copied ? 'Copied' : 'Copy my score for friends', 'alt'); c.onclick = async () => { try { await navigator.clipboard.writeText(text); copied = true; } catch (e) { B.append(make('p', text)); } drawMissions(); setTimeout(() => { copied = false; }, 1500); }; B.append(' ', c); }
  }
  const clockText = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

  // ---------- career (rules in career.js) ----------
  FS.career.create({ world, home, seed: seedText });
  // Flags as simple drawings: Windows has no flag emoji
  function flag(g, id, x, y, w, h) {
    const R = (c, a, b, p, q) => { g.fillStyle = c; g.fillRect(x + a * w, y + b * h, p * w + 0.5, q * h + 0.5); }, H = l => l.forEach((c, i) => R(c, 0, i / l.length, 1, 1 / l.length)), V = l => l.forEach((c, i) => R(c, i / l.length, 0, 1 / l.length, 1)), O = (c, a, b, r) => { g.fillStyle = c; g.beginPath(); g.arc(x + a * w, y + b * h, r * h, 0, 7); g.fill(); };
    const star = (c, a, b, r) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < 10; i++) { const t = -Math.PI / 2 + i * Math.PI / 5, q = (i & 1 ? 0.4 : 1) * r * h; g.lineTo(x + a * w + Math.cos(t) * q, y + b * h + Math.sin(t) * q); } g.fill(); }, line = (c, t, p) => { g.strokeStyle = c; g.lineWidth = t * h; g.beginPath(); g.moveTo(x + p[0] * w, y + p[1] * h); g.lineTo(x + p[2] * w, y + p[3] * h); g.stroke(); };
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
    ({ usa() { for (let i = 0; i < 13; i++) R(i & 1 ? '#fff' : '#B22234', 0, i / 13, 1, 1 / 13); R('#3C3B6E', 0, 0, 0.42, 7 / 13); for (let j = 0; j < 4; j++) for (let i = 0; i < 5; i++) O('#fff', 0.05 + i * 0.08, 0.07 + j * 0.13, 0.026); }, russia() { H(['#fff', '#0039A6', '#D52B1E']); }, uk() { R('#012169', 0, 0, 1, 1); for (const [c, t] of [['#fff', 0.2], ['#C8102E', 0.08]]) { line(c, t, [0, 0, 1, 1]); line(c, t, [1, 0, 0, 1]); } R('#fff', 0.4, 0, 0.2, 1); R('#fff', 0, 0.34, 1, 0.32); R('#C8102E', 0.44, 0, 0.12, 1); R('#C8102E', 0, 0.4, 1, 0.2); },
      germany() { H(['#111', '#D00', '#FFCE00']); }, france() { V(['#0055A4', '#fff', '#EF4135']); }, italy() { V(['#009246', '#fff', '#CE2B37']); }, sweden() { R('#006AA7', 0, 0, 1, 1); R('#FECC00', 0.31, 0, 0.13, 1); R('#FECC00', 0, 0.4, 1, 0.2); }, finland() { R('#fff', 0, 0, 1, 1); R('#003580', 0.28, 0, 0.17, 1); R('#003580', 0, 0.36, 1, 0.27); }, japan() { R('#fff', 0, 0, 1, 1); O('#BC002D', 0.5, 0.5, 0.3); }, india() { H(['#FF9933', '#fff', '#138808']); O('#000080', 0.5, 0.5, 0.14); O('#fff', 0.5, 0.5, 0.11); O('#000080', 0.5, 0.5, 0.04); },
      poland() { H(['#fff', '#DC143C']); }, turkey() { R('#E30A17', 0, 0, 1, 1); O('#fff', 0.38, 0.5, 0.26); O('#E30A17', 0.43, 0.5, 0.21); star('#fff', 0.6, 0.5, 0.13); }, spain() { R('#AA151B', 0, 0, 1, 1); R('#F1BF00', 0, 0.25, 1, 0.5); R('#AA151B', 0.25, 0.4, 0.1, 0.2); }, greece() { for (let i = 0; i < 9; i++) R(i & 1 ? '#fff' : '#0D5EAF', 0, i / 9, 1, 1 / 9); R('#0D5EAF', 0, 0, 0.37, 5 / 9); R('#fff', 0.148, 0, 0.074, 5 / 9); R('#fff', 0, 2 / 9, 0.37, 1 / 9); }, china() { R('#DE2910', 0, 0, 1, 1); star('#FFDE00', 0.17, 0.28, 0.17); for (const [a, b] of [[0.34, 0.1], [0.41, 0.21], [0.41, 0.36], [0.34, 0.47]]) star('#FFDE00', a, b, 0.06); },
      korea() { R('#fff', 0, 0, 1, 1); O('#0047A0', 0.5, 0.5, 0.25); g.fillStyle = '#CD2E3A'; g.beginPath(); g.arc(x + w / 2, y + h / 2, h * 0.25, Math.PI, 0); g.fill(); for (const [a, b] of [[0.13, 0.16], [0.75, 0.16], [0.13, 0.68], [0.75, 0.68]]) for (let i = 0; i < 3; i++) R('#111', a, b + i * 0.06, 0.12, 0.035); } }[id] || (() => R('#888', 0, 0, 1, 1)))(); g.restore(); g.lineWidth = Math.max(1, h * 0.03); g.strokeStyle = 'rgba(0,0,0,.5)'; g.strokeRect(x, y, w, h);
  }
  let warUs = '', warThem = '';                              // the countries chosen for the next war
  let sortie = null, warPick = '', warPlane = '', warRunway = false, warNews = null, warSure = false;      // sortie: the order that is being flown
  function flyWar(q, k) { if (LOAD.open && !curtain) behind(q.name, () => takeOrder(q, k)); else takeOrder(q, k); }
  function takeOrder(q, k) {
    const p = FS.career.plan(q, k, warRunway); FS.career.begin(q, k); warNews = null; sortie = { id: p.m.id, q, k, ok: false, medal: '', end: '' };
    FS.missions.extra = p.m; FS.combat.sides(...FS.career.fleets()); FS.ground.useWar(FS.career.fallen()); fly(Object.assign(p.opts, { arcade: cfg.mode === 'arcade' }));
  }
  // The order is over: count, let the other side move, show the report. silent: another flight begins or the menu opens anyway
  function warEnd(end, silent) {
    const s = sortie; if (!s) return; sortie = null; doneAt = 0; const r = FS.career.report(s.q, s.k, { ok: s.ok, medal: s.medal, kills: FS.combat.kills, razed: FS.combat.razed, end: s.ok && end === 'aborted' ? 'home' : end, fell: s.q.kind === 'strike' && FS.ground.isDown(s.q.base) });
    warNews = { title: `${s.q.name}: ${s.ok ? 'done' : end === 'aborted' ? 'broken off' : 'failed'}`, lines: r.lines, pay: r.pay }; FS.ground.useWar(null); FS.combat.sides(null, null); FS.missions.end(); FS.missions.extra = null; warPick = '';
    if (!silent) { freeze(); mode = 'paused'; menu.hidden = false; toMenu('war'); }
  }
  // The map of the war: the real land from above, tinted by who holds it. Drag moves it, the wheel zooms, a click on a base chooses its order.
  // The canvas lives on while the page around it is drawn anew
  const chart = { cv: null, land: null, key: '', x: 0, z: 0, m: 100, orders: [], drag: null, over: null, stop: null, W: 1840, H: 860 };
  function warMap(orders) {
    const M = chart, C = FS.career.now, B = C.bases, key = B.map(b => b.id).join('|'); M.orders = orders; if (!M.cv) chartMake();
    if (M.key !== key) {                                       // another war: look at all of it, and paint the land under it
      M.key = key; if (M.stop) M.stop(); const x = B.map(b => b.x), z = B.map(b => b.z), x0 = Math.min(...x), x1 = Math.max(...x), z0 = Math.min(...z), z1 = Math.max(...z); M.x = (x0 + x1) / 2; M.z = (z0 + z1) / 2; M.far = M.m = Math.max((x1 - x0) / (M.W - 460), (z1 - z0) / (M.H - 260), 22);
      const w = M.W * M.m * 1.5, h = M.H * M.m * 1.7, px = Math.max(w, h * 1.6) / 760, L = M.land = document.createElement('canvas'); L.width = Math.round(w / px); L.height = Math.round(h / px); M.box = [M.x - w / 2, M.z - h / 2, w, h]; M.stop = FS.map.survey(L, M.box[0], M.box[1], px, () => { if (page === 'war') chartDraw(); });
    }
    chartDraw(); return M.cv;
  }
  function chartMake() {
    const M = chart, e = M.cv = document.createElement('canvas'); e.dataset.asc = ''; e.width = M.W; e.height = M.H; e.setAttribute('role', 'img'); e.setAttribute('aria-label', 'Map of the front: drag to move, scroll to zoom, click a base'); e.tabIndex = 0;
    const at = v => { const r = e.getBoundingClientRect(); return [(v.clientX - r.left) / r.width * M.W, (v.clientY - r.top) / r.height * M.H]; }, hit = ([x, y]) => { let b = null, d = 46; for (const q of FS.career.now.bases) { const k = Math.hypot(chartX(q) - x, chartY(q) - y); if (k < d) { d = k; b = q; } } return b; };
    e.addEventListener('pointerdown', v => { if (v.button) return; const p = at(v); M.drag = { p, x: M.x, z: M.z, far: 0 }; try { e.setPointerCapture(v.pointerId); } catch (q) { /* gone */ } });
    e.addEventListener('pointermove', v => { const p = at(v); if (M.drag) { const dx = p[0] - M.drag.p[0], dy = p[1] - M.drag.p[1]; M.drag.far = Math.max(M.drag.far, Math.hypot(dx, dy)); if (M.drag.far > 6) { M.x = M.drag.x - dx * M.m; M.z = M.drag.z - dy * M.m; chartKeep(); e.style.cursor = 'grabbing'; chartDraw(); } return; } const b = hit(p); e.style.cursor = b && M.orders.some(q => q.base === b.id) ? 'pointer' : 'grab'; if (b !== M.over) { M.over = b; chartDraw(); } });
    const up = v => { const d = M.drag; M.drag = null; e.style.cursor = 'grab'; if (!d || d.far > 6 || v.type !== 'pointerup') return; const b = hit(at(v)), q = b && M.orders.find(o => o.base === b.id); if (q) { warPick = q.id; drawWar(); } }; e.addEventListener('pointerup', up); e.addEventListener('pointercancel', up);
    const zoom = (k, x, y) => { const m = clamp(M.m * k, 14, M.far * 1.25); M.x += (x - M.W / 2) * (M.m - m); M.z += (y - M.H / 2) * (M.m - m); M.m = m; chartKeep(); chartDraw(); };
    e.addEventListener('wheel', v => { v.preventDefault(); v.stopPropagation(); const [x, y] = at(v); zoom(Math.exp(clamp(v.deltaY * (v.deltaMode === 1 ? 33 : 1), -240, 240) * 0.0014), x, y); }, { passive: false });
    e.addEventListener('keydown', v => { const s = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[v.key]; if (s) { M.x += s[0] * 120 * M.m; M.z += s[1] * 120 * M.m; chartKeep(); chartDraw(); v.preventDefault(); } else if (v.key === '+' || v.key === '-') { zoom(v.key === '+' ? 0.8 : 1.25, M.W / 2, M.H / 2); v.preventDefault(); } });
  }
  const chartX = b => chart.W / 2 + (b.x - chart.x) / chart.m, chartY = b => chart.H / 2 + (b.z - chart.z) / chart.m;
  function chartKeep() { const M = chart, [x, z, w, h] = M.box, a = M.W * M.m / 2, b = M.H * M.m / 2; M.x = a * 2 > w ? x + w / 2 : clamp(M.x, x + a, x + w - a); M.z = b * 2 > h ? z + h / 2 : clamp(M.z, z + b, z + h - b); }
  function chartDraw() {
    const M = chart, C = FS.career.now; if (!C || !M.cv) return; const g = FS.ascii.on2d(M.cv), { W, H } = M, B = C.bases, f = '"JetBrains Mono",Consolas,monospace', L = M.land, [bx, bz, bw, bh] = M.box; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#2B4A52'; g.fillRect(0, 0, W, H);
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(L, W / 2 + (bx - M.x) / M.m, H / 2 + (bz - M.z) / M.m, bw / M.m, bh / M.m); g.fillStyle = 'rgba(16,24,26,.16)'; g.fillRect(0, 0, W, H);
    // who is nearer: a value on a coarse net, below 0 ours, above 0 theirs. Its zero line is the front, drawn smoothly through the net
    const S = 20, nx = Math.ceil(W / S) + 1, ny = Math.ceil(H / S) + 1, v = new Float32Array(nx * ny), pts = B.map(b => [chartX(b), chartY(b), b.side === 'friend']); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { let a = 1e9, b = 1e9; for (const p of pts) { const d = Math.hypot(p[0] - i * S, p[1] - j * S); if (p[2]) { if (d < a) a = d; } else if (d < b) b = d; } v[j * nx + i] = clamp(a - b, -900, 900) + 26 * Math.sin((i * S * M.m + M.x) * 0.00031 + 1) * Math.cos((j * S * M.m + M.z) * 0.00037); }
    const T = M.tint || (M.tint = document.createElement('canvas')); T.width = nx; T.height = ny; const tg = T.getContext('2d'), im = tg.createImageData(nx, ny); for (let k = 0; k < v.length; k++) { const own = v[k] < 0, a = 34 + 40 * Math.max(0, 1 - Math.abs(v[k]) / 130); im.data.set(own ? [40, 130, 215, a] : [214, 58, 40, a], k * 4); } tg.putImageData(im, 0, 0); g.drawImage(T, -S / 2, -S / 2, nx * S, ny * S);
    const line = []; for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const q = [v[j * nx + i], v[j * nx + i + 1], v[(j + 1) * nx + i + 1], v[(j + 1) * nx + i]], c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], p = []; for (let k = 0; k < 4; k++) { const a = q[k], b = q[(k + 1) % 4]; if (a < 0 !== b < 0) { const t = a / (a - b), A = c[k], D = c[(k + 1) % 4]; p.push([(A[0] + (D[0] - A[0]) * t) * S, (A[1] + (D[1] - A[1]) * t) * S]); } } for (let k = 0; k + 1 < p.length; k += 2) line.push(p[k], p[k + 1]); }
    g.lineCap = 'round'; for (const [w, c] of [[11, 'rgba(12,18,20,.55)'], [5, '#F4C95D']]) { g.lineWidth = w; g.strokeStyle = c; g.beginPath(); for (let k = 0; k < line.length; k += 2) { g.moveTo(...line[k]); g.lineTo(...line[k + 1]); } g.stroke(); }
    // net of 10 km squares, scale, north
    const km10 = 10000 / M.m; g.strokeStyle = 'rgba(255,255,255,.09)'; g.lineWidth = 2; g.beginPath(); for (let x = W / 2 - (M.x % 10000) / M.m - Math.ceil(W / km10) * km10; x < W; x += km10) { g.moveTo(x, 0); g.lineTo(x, H); } for (let y = H / 2 - (M.z % 10000) / M.m - Math.ceil(H / km10) * km10; y < H; y += km10) { g.moveTo(0, y); g.lineTo(W, y); } g.stroke();
    // the attack on one of ours
    const word = (t, x, y, px, c, w) => { g.font = `${w || 600} ${px}px ${f}`; g.lineWidth = 6; g.lineJoin = 'round'; g.strokeStyle = 'rgba(10,14,15,.85)'; g.strokeText(t, x, y); g.fillStyle = c; g.fillText(t, x, y); }; g.textAlign = 'center'; g.textBaseline = 'middle';
    const hurt = C.attack && FS.career.base(C.attack); if (hurt) { const from = B.filter(b => b.side === 'enemy').sort((a, b) => Math.hypot(a.x - hurt.x, a.z - hurt.z) - Math.hypot(b.x - hurt.x, b.z - hurt.z))[0]; if (from) { const x0 = chartX(from), y0 = chartY(from), x1 = chartX(hurt), y1 = chartY(hurt), l = Math.hypot(x1 - x0, y1 - y0) || 1, ux = (x1 - x0) / l, uy = (y1 - y0) / l, a = 38, e = l - 44; if (e > a + 20) { g.setLineDash([18, 12]); g.lineWidth = 8; g.strokeStyle = '#FF5A3C'; g.beginPath(); g.moveTo(x0 + ux * a, y0 + uy * a); g.lineTo(x0 + ux * (e - 16), y0 + uy * (e - 16)); g.stroke(); g.setLineDash([]); g.fillStyle = '#FF5A3C'; g.beginPath(); g.moveTo(x0 + ux * e, y0 + uy * e); g.lineTo(x0 + ux * (e - 28) - uy * 15, y0 + uy * (e - 28) + ux * 15); g.lineTo(x0 + ux * (e - 28) + uy * 15, y0 + uy * (e - 28) - ux * 15); g.fill(); } } }
    const at = M.orders.find(q => q.id === warPick), taken = B.map(b => [chartX(b) - 34, chartY(b) - 34, chartX(b) + 34, chartY(b) + 34]), free = r => !taken.some(q => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1]);
    for (const b of B) {
      const x = chartX(b), y = chartY(b); if (x < -80 || x > W + 80 || y < -80 || y > H + 80) continue; const c = b.side === 'friend' ? '#6CB8EE' : b.side === 'enemy' ? '#FF6A4D' : '#A9AFAD', sel = at && at.base === b.id, P = FS.career.port(b.id), h = P ? P.hdg / DEG : 0, l = Math.max(30, P ? P.L / M.m / 2 : 0);
      for (const [w, q] of [[13, 'rgba(12,18,20,.7)'], [7, '#D9DDDA']]) { g.lineCap = 'butt'; g.lineWidth = w; g.strokeStyle = q; g.beginPath(); g.moveTo(x - Math.sin(h) * (l + 12), y + Math.cos(h) * (l + 12)); g.lineTo(x + Math.sin(h) * (l + 12), y - Math.cos(h) * (l + 12)); g.stroke(); }
      g.fillStyle = 'rgba(14,20,22,.85)'; g.beginPath(); g.arc(x, y, 27, 0, 7); g.fill(); if (b.side !== 'lost') { g.lineWidth = 8; g.strokeStyle = 'rgba(255,255,255,.16)'; g.beginPath(); g.arc(x, y, 25, 0, 7); g.stroke(); g.strokeStyle = c; g.beginPath(); g.arc(x, y, 25, -Math.PI / 2, -Math.PI / 2 + b.hp / 100 * Math.PI * 2); g.stroke(); flag(g, b.side === 'friend' ? C.us : C.them, x - 16, y - 11, 32, 22); } else { g.fillStyle = c; g.beginPath(); g.arc(x, y, 12, 0, 7); g.fill(); }
      if (sel || M.over === b) { g.lineWidth = sel ? 6 : 3; g.strokeStyle = '#FFC163'; g.beginPath(); g.arc(x, y, 35, 0, 7); g.stroke(); }
      const t = b.name.replace(/ Air Base$/, ''), u = b.side === 'lost' ? 'lost' : C.attack === b.id ? 'under attack' : `${b.hp} %`; g.font = `600 25px ${f}`; const w = Math.max(g.measureText(t).width, u.length * 13) / 2 + 6, spots = [[x, y + 54], [x, y - 82], [x + w + 40, y - 14], [x - w - 40, y - 14]], q = spots.find(([a, d]) => free([a - w, d - 16, a + w, d + 42])) || spots[0]; taken.push([q[0] - w, q[1] - 16, q[0] + w, q[1] + 42]);
      word(t, q[0], q[1], 25, '#F7F4EB'); word(u, q[0], q[1] + 28, 22, C.attack === b.id ? '#FFC163' : '#D5DBD8', 500);
    }
    const n = [1000, 2000, 5000, 10000, 20000, 50000].find(q => q / M.m > 130) || 50000, len = n / M.m; g.fillStyle = 'rgba(12,18,20,.55)'; g.fillRect(W - len - 74, H - 64, len + 50, 46); g.strokeStyle = '#F2EFE6'; g.lineWidth = 4; g.beginPath(); g.moveTo(W - 49 - len, H - 38); g.lineTo(W - 49 - len, H - 30); g.lineTo(W - 49, H - 30); g.lineTo(W - 49, H - 38); g.stroke(); word(`${n / 1000} km`, W - 49 - len / 2, H - 48, 20, '#F2EFE6');
    g.textAlign = 'left'; word('Drag to move, scroll to zoom, click a base', 26, H - 30, 20, '#D5DBD8', 500); g.textAlign = 'center'; FS.ascii.done(M.cv, clamp(cfg.ascii * 1.5, 12, 20));
  }
  function drawWar() {
    const D = $('war'), K = FS.career, C = K.now; D.textContent = ''; const button = (t, cls, go) => { const b = make('button', t, cls); b.onclick = go; return b; };
    if (!C) { D.append(make('p', 'A war over the real air bases of this world. Every day you choose an order: strike a base, clear the sky, hunt missile sites, defend your own. Bring an enemy base down to nothing and it is yours.'), make('p', 'Planes you lose are gone. You earn points and ranks, and buy better planes with them. The enemy strikes back: if all your bases fall, the war is lost.'));
      const T = K.COUNTRIES, info = make('p'), ids = Object.keys(T); if (!warUs) { warUs = 'usa'; warThem = 'russia'; }
      const pickOf = (t, get, set) => { const l = make('label', t + ' ', 'set'), e = make('select'), f = document.createElement('canvas'), r = make('span'); f.width = 96; f.height = 64; f.className = 'flag'; for (const k of ids) { const o = make('option', T[k].name); o.value = k; e.append(o); } const show = () => { e.value = get(); flag(f.getContext('2d'), get(), 0, 0, 96, 64); }; e.onchange = () => { set(e.value); drawWar(); }; show(); r.append(f, e); l.append(r); return l; };
      const list = (k, a) => a.map(q => nameOf(q)).join(', '), own = T[warUs]; info.textContent = `${own.name} starts with ${Object.entries(own.start).map(([k, n]) => `${n} × ${nameOf(k)}`).join(' and ') || 'extra points'}, and the ${nameOf(own.spare)} as reserve. The enemy flies ${list(warThem, T[warThem].foe)}.`;
      D.append(pickOf('Your country', () => warUs, v => { if (v === warThem) warThem = warUs; warUs = v; }), pickOf('Enemy', () => warThem, v => { if (v === warUs) warUs = warThem; warThem = v; }), info);
      const r = make('div', undefined, 'row'); r.append(button('Start the war', 'go', () => { if (!K.start(undefined, warUs, warThem)) D.append(make('p', 'This world has too few bases. Try another world seed.')); else drawWar(); })); D.append(r); return; }
    if (warNews) { const n = make('div', undefined, 'note'); n.append(make('b', `${warNews.title}. ${warNews.pay} points`)); for (const l of warNews.lines) n.append(make('div', l)); n.setAttribute('role', 'status'); D.append(n); }
    if (C.over) { const n = make('div', undefined, 'note'); n.append(make('b', C.over === 'won' ? 'The war is won' : 'The war is lost'), make('div', `${C.day} days, ${C.flown} flights, ${C.kills} planes shot down, ${C.razed} targets destroyed. You end as ${K.rankName()}.`)); D.append(n); }
    const vs = make('p', undefined, 'versus'), side = k => { const f = document.createElement('canvas'); f.width = 96; f.height = 64; f.className = 'flag'; flag(f.getContext('2d'), k, 0, 0, 96, 64); return f; }; vs.append(side(C.us), make('b', K.COUNTRIES[C.us].name), 'against', side(C.them), make('b', K.COUNTRIES[C.them].name)); D.append(vs);
    const nx = K.nextRank(), facts = make('div', undefined, 'facts'); for (const [n, v] of [['Day', C.day], ['Rank', K.rankName()], ['Points to spend', C.sp], ['Next rank in', nx ? `${nx[0] - C.xp} points` : 'highest'], ['Shot down', C.kills], ['Planes lost', C.lost], ['Enemy fighters', `${C.air} %`], ['Enemy anti-air', `${C.sam} %`]]) { const d = make('div'); d.append(make('span', n), make('b', String(v))); facts.append(d); }
    const orders = K.orders(); if (!orders.some(q => q.id === warPick)) warPick = orders.length ? orders[0].id : ''; D.append(facts, warMap(orders));
    const q = orders.find(o => o.id === warPick); if (q) {
      const sp = make('div', undefined, 'split'), l = make('div', undefined, 'list'), B = make('div', undefined, 'brief'); for (const o of orders) { const b = button(undefined, '', () => { warPick = o.id; drawWar(); }); b.append(make('span', o.name), make('i', `${o.pay}`)); if (o === q) b.setAttribute('aria-current', 'true'); l.append(b); }
      const can = K.garage(q); if (!can.includes(warPlane)) warPlane = q.good.find(k => can.includes(k)) || can[0];
      B.append(make('h2', q.name), make('p', `${q.text} ${dark(q.hour) ? 'At night.' : q.hour < 9 ? 'Early morning.' : ''}${q.storm ? ' In a storm.' : ''}`));
      const L = make('label', 'Plane ', 'set'), e = make('select'); for (const k of can) { const o = make('option', `${nameOf(k)}${k === K.spare() ? ' (reserve)' : k === K.LIFT ? ' (lent)' : ` (${C.planes[k]})`}${q.good.includes(k) ? ', suits this order' : ''}`); o.value = k; e.append(o); } e.value = warPlane; e.onchange = () => { warPlane = e.value; }; L.append(e); B.append(L);
      if (q.kind !== 'defend' && q.kind !== 'supply') { const R = make('label', 'Start ', 'set'), f = make('select'); for (const [v, t] of [['', 'In the air, near the target'], ['1', 'On the runway of our nearest base']]) { const o = make('option', t); o.value = v; f.append(o); } f.value = warRunway ? '1' : ''; f.onchange = () => { warRunway = !!f.value; }; R.append(f); B.append(R); }
      const r = make('div', undefined, 'row'), go = button('Fly this order', 'go', () => flyWar(q, warPlane)); go.disabled = !canFly(); r.append(go); B.append(r); sp.append(l, B); D.append(sp);
    }
    if (!C.over) {
      D.append(make('h2', `Squadron: ${C.sp} points to spend`)); const S = make('div', undefined, 'list shop'); for (const k of K.stock()) { const [price, need] = K.price(k), own = K.COUNTRIES[C.us].fly.includes(k), b = button(undefined, '', () => { if (K.buy(k)) { FS.sound.beep(880, 0.08); drawWar(); } }); b.disabled = !K.canBuy(k); b.append(make('span', `${nameOf(k)}${C.planes[k] ? `, you have ${C.planes[k]}` : own ? '' : ', from abroad'}`), make('i', K.rank() < need ? `from ${K.RANKS[need][1]}` : `buy for ${price}`)); S.append(b); } D.append(S);
    }
    if (C.awards.length) D.append(make('h2', 'Decorations'), make('p', C.awards.join(', ')));
    D.append(make('h2', 'War diary')); const N = make('ul', undefined, 'news'); for (const [d, t] of C.news) { const i = make('li'); i.append(make('b', `Day ${d}`), t); N.append(i); } D.append(N);
    const r = make('div', undefined, 'row'); r.append(button(C.over ? 'Start a new war' : warSure ? 'Really give up this war?' : 'Give up this war', 'alt', () => { if (!C.over && !warSure) { warSure = true; drawWar(); return; } warSure = false; warNews = null; K.stop(); drawWar(); })); D.append(r);
  }

  // Free flight
  const ports = [], landAt = () => $('region').value ? world.regions(0, 0).find(q => q.kind === $('region').value) : null;
  $('region').onchange = () => drawFree();
  function drawFree() {
    const K = F.SPECS[cfg.plane][0]; $('freeP').textContent = `You fly the ${K.name}. Choose another plane in the hangar. Lift off at ${kts(K.VR)} knots.`;
    const sel = $('port'), was = sel.value; sel.textContent = ''; const land = landAt(), ROW = sel.parentElement ? (sel.parentElement.hidden = !land) : 0, c = land || home; world.airportsNear(c.x, c.z, land ? 21000 : 40000, ports);
    const list = ports.filter(a => world.baseOf(a) !== 'enemy' && (a.ship ? !K.liner : !K.liner || a.paved && a.L >= 1000) && (!land || world.regionAt(a.x, a.z) === land.kind)).slice(0, 14);
    if (!list.length) { if (land) { const e = make('option', 'None here, starts in the air'); e.value = ''; sel.append(e); return; } list.push(field()); }
    for (const a of list) { const e = make('option', `${a.name}, ${a.L} m${a.paved ? '' : ' grass'}`); e.value = a.id; sel.append(e); }
    const f0 = field(); sel.value = list.some(a => a.id === was) ? was : f0.id; if (sel.selectedIndex < 0) sel.selectedIndex = 0;
  }
  $('bFree').onclick = () => { const land = landAt(); if (land && !$('port').value) { fly(withPlane({ airport: null, mode: 'air', x: land.x, z: land.z, hdg: 0 })); return; } if (land) { const a = ports.find(p => p.id === $('port').value) || field(); fly(withPlane({ airport: a, mode: $('from').value })); return; } chooseStart(cfg.plane, a => fly(withPlane({ airport: a, mode: a.ship && $('from').value === 'final' ? 'runway' : $('from').value }))); };

  // Hangar: choosing a plane shows it behind the menu at once
  function setPlane(k) {
    if (k !== cfg.plane && locked2('no other plane now')) return;
    if (!crafts[k] && LOAD.open && !curtain) { behind(`Getting the ${nameOf(k)} ready`, () => setPlane(k)); return; }
    cfg.plane = k; save();
    if (!started) resetFlight(withPlane(runwayStart()));
    drawHangar(); drawQuick(); foot();
  }
  function drawHangar() {
    const l = $('hList'), B = $('hSpec'), K = F.SPECS[cfg.plane][0], down = l.scrollTop; l.textContent = B.textContent = ''; let land = '';
    const T = $('hTabs'); T.textContent = ''; if (!GROUPS.some(x => x[0] === group)) group = GROUPS.find(x => x[1].includes(cfg.plane))[0];
    for (const [g] of GROUPS) { const b = make('button', g); b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(g === group)); b.onclick = () => { group = g; l.scrollTop = 0; drawHangar(); }; T.append(b); }
    for (const k of GROUPS.find(x => x[0] === group)[1]) { const from = FS.fleet && FS.fleet.FROM[k]; if (from && from !== land) { land = from; l.append(make('h3', from)); } const b = make('button'); b.append(make('span', nameOf(k))); if (!FS.fun.has(k)) { b.className = 'locked'; b.append(make('i', `${FS.fun.NEED[k].toLocaleString('en')} points`)); } if (k === cfg.plane) b.setAttribute('aria-current', 'true'); b.onclick = () => setPlane(k); l.append(b); }
    l.scrollTop = down; if (group === FS.builder.GROUP && !FS.builder.LIST.length) l.append(make('p', 'Planes you build stand here.'));
    const load = FS.arms.PLANES[cfg.plane]; B.append(make('h2', K.name), make('p', (load ? load.role + '. ' : '') + words(ABOUT[cfg.plane])), make('p', `Take-off speed ${kts(K.VR)} knots, stalls at ${kts(K.Vs1)}`)); if (load) B.append(make('p', FS.arms.line(cfg.plane) || 'No weapons'));
    B.append(bars(K));
    if (F.SPECS[cfg.plane] && cfg.plane !== 'prop') {                       // paint: seen on the plane behind the menu at once
      const row = make('div', undefined, 'tabs'); B.append(make('h3', 'Livery'), row);
      const own = FS.paints[cfg.plane] || {}; for (const id of ['own', ...Object.keys(own), ...Object.keys(FS.craft.LIVERIES).filter(k => k !== 'own')]) { const b = make('button', own[id] ? '★ ' + own[id].name : FS.craft.LIVERIES[id][0]); b.setAttribute('aria-selected', String((cfg.paint[cfg.plane] || 'own') === id)); b.onclick = () => { if (id === 'own') delete cfg.paint[cfg.plane]; else cfg.paint[cfg.plane] = id; save(); if (startOpts.type === cfg.plane) FS.craft.livery(plane, id); if (showroom.on) FS.craft.livery(showroom.P, id); drawHangar(); }; row.append(b); }
    }
    if (group === FS.builder.GROUP) B.append(FS.builder.buttons(cfg.plane, ownPlane));
    if (started) B.append(make('p', 'Your current flight keeps its plane. The next one uses this.'));
    if (!FS.fun.has(cfg.plane)) { const n = FS.fun.NEED[cfg.plane], bar = make('div', undefined, 'lockbar'), i = make('i'); i.style.width = `${Math.min(100, FS.fun.D.pts / n * 100).toFixed(1)}%`; bar.append(i); B.append(make('p', `Locked. You have ${FS.fun.D.pts.toLocaleString('en')} of ${n.toLocaleString('en')} points. Shoot planes down, land well and win medals.`), bar); return; }
    const b = make('button', `Fly the ${K.name}`, 'go'); b.disabled = !canFly(); b.onclick = () => chooseStart(cfg.plane, a => fly(withPlane({ airport: a, mode: 'runway' }))); B.append(b);
  }

  // Plane builder (builder.js)
  function ownPlane(what) { if (what === 'gone') { group = FS.builder.LIST.length ? FS.builder.GROUP : ''; setPlane(FS.builder.LIST[0] || 'prop'); } else show('build'); }
  FS.builder.page($('p-build'), { look: k => { onBoard(k); foot(); }, waiting: () => started, ready: canFly, changed(k) { cfg.plane = k; save(); group = FS.builder.GROUP; drawQuick(); }, fly: () => fly(withPlane(runwayStart())) });

  // Logbook
  // ---------- profile: call sign from Alfa to Zulu, level, medals ----------
  const callOf = () => FS.fun.NATO.includes(cfg.call) ? cfg.call : 'Alfa'; const setCall = v => { cfg.call = v; save(); FS.combat.call = v; $('netName').textContent = v; };
  const HONOURS = [['First blood', 'Shoot down a plane', () => book.kills >= 1], ['Ace', 'Shoot down 5 planes', () => book.kills >= 5], ['Ace of aces', 'Shoot down 50 planes', () => book.kills >= 50], ['Hat trick', 'Three in a row', () => FS.fun.D.streak >= 3], ['Unstoppable', 'Six in a row', () => FS.fun.D.streak >= 6], ['Tank hunter', 'Destroy 25 ground targets', () => book.razed >= 25], ['First landing', 'Land once', () => book.landings >= 1], ['Regular', 'Land 50 times', () => book.landings >= 50], ['Feather', 'Touch down under 0.5 m/s', () => book.best > 0 && book.best < 0.5], ['Long haul', 'Fly 1,000 km', () => book.km >= 1000], ['Ten hours', 'Ten hours in the air', () => book.seconds >= 36000], ['Nine g', 'Pull 9 g', () => book.topG >= 9],
    ['Rival', 'Beat a named ace', () => FS.combat.ACES.some(a => FS.fun.D.aces[a.id])], ['Legend', 'Beat all five aces', () => FS.combat.ACES.every(a => FS.fun.D.aces[a.id])], ['Giant slayer', 'Bring down a boss', () => FS.combat.BOSSES.some(a => FS.fun.D.aces[a.id])], ['Every day', 'Five daily challenges', () => Object.keys(FS.fun.D.daily).length >= 5]];
  // A medal on its ribbon. metal: gold, silver, bronze or a colour of its own
  function medalOf(metal, ribbon, sign) {
    const c = document.createElement('canvas'); c.width = 108; c.height = 144; const g = c.getContext('2d'), M = { gold: ['#FFE9A8', '#D9A530', '#8A6416'], silver: ['#FFFFFF', '#B9C1C4', '#6C767A'], bronze: ['#F3C39A', '#B06F3C', '#6B3E1C'], steel: ['#E4EEF2', '#7E97A3', '#3E525C'] }[metal];
    for (const s of [-1, 1]) { g.fillStyle = ribbon[0]; g.beginPath(); g.moveTo(54 + s * 34, 4); g.lineTo(54 + s * 10, 4); g.lineTo(54 - s * 6, 62); g.lineTo(54 + s * 14, 70); g.closePath(); g.fill(); g.fillStyle = ribbon[1]; g.beginPath(); g.moveTo(54 + s * 26, 4); g.lineTo(54 + s * 18, 4); g.lineTo(54 + s * 1, 64); g.lineTo(54 + s * 8, 67); g.closePath(); g.fill(); }
    const f = g.createRadialGradient(42, 82, 4, 54, 96, 42); f.addColorStop(0, M[0]); f.addColorStop(0.55, M[1]); f.addColorStop(1, M[2]); g.fillStyle = M[2]; g.beginPath(); g.arc(54, 98, 39, 0, 7); g.fill(); g.fillStyle = f; g.beginPath(); g.arc(54, 97, 36, 0, 7); g.fill(); g.strokeStyle = M[2]; g.lineWidth = 2; g.beginPath(); g.arc(54, 97, 29, 0, 7); g.stroke();
    g.fillStyle = M[2]; g.textAlign = 'center'; g.textBaseline = 'middle'; if (sign) { g.font = '700 26px "JetBrains Mono",Consolas,monospace'; g.fillText(sign, 54, 99); } else { g.beginPath(); for (let i = 0; i < 10; i++) { const a = i / 10 * 6.2832 - Math.PI / 2, r = i % 2 ? 8 : 20; g.lineTo(54 + Math.cos(a) * r, 97 + Math.sin(a) * r); } g.closePath(); g.fill(); } return c;
  }
  function xpBar(L) { const b = make('div'), x = make('div', undefined, 'xp'), i = make('i'), t = make('div', undefined, 'xpl'); i.style.width = `${(L.share * 100).toFixed(1)}%`; x.append(i); x.setAttribute('role', 'progressbar'); x.setAttribute('aria-valuenow', String(Math.round(L.share * 100))); x.setAttribute('aria-label', 'Experience'); t.append(make('span', `${FS.fun.D.pts.toLocaleString('en')} XP`), make('span', `level ${L.n + 1} at ${L.next.toLocaleString('en')} XP`)); b.append(x, t); return b; }
  function drawMe() {
    const B = $('me'), L = FS.fun.level(), me = callOf(); B.textContent = ''; const top = make('div', undefined, 'top'), who = make('div', undefined, 'who'); who.append(make('b', me), make('span', `${L.title}, level ${L.n}`)); top.append(make('div', me[0], 'badge'), who); B.append(top, xpBar(L));
    B.append(make('h2', 'Call sign')); const c = make('div', undefined, 'calls tabs'); for (const n of FS.fun.NATO) { const b = make('button', n); b.setAttribute('aria-pressed', String(n === me)); b.onclick = () => { setCall(n); drawMe(); }; c.append(b); } B.append(c);
    const all = Object.values(book.medals), row = make('div', undefined, 'medals'), one = (pic, name, text, has) => { const d = make('div', undefined, has ? '' : 'no'); d.append(pic, make('b', name), make('span', text)); row.append(d); }; B.append(make('h2', 'Medals'));
    for (const [n, m, r] of [['Gold', 'gold', ['#8A1F2B', '#E9C46A']], ['Silver', 'silver', ['#1F3F6B', '#DDE4E8']], ['Bronze', 'bronze', ['#2E5E3E', '#D8B48A']]]) { const k = all.filter(q => q.medal === n).length; one(medalOf(m, r, String(k)), n, `${k} mission${k === 1 ? '' : 's'}`, k > 0); }
    for (const [n, t, ok] of HONOURS) one(medalOf('steel', ['#5A2E6E', '#E6D7A8']), n, t, ok()); B.append(row);
  }
  function drawLog() {
    drawMe();
    { const box = $('photos'); box.textContent = ''; box.hidden = !spy.shots.length; if (spy.shots.length) { box.append(make('h2', 'Spy pictures')); const r = make('div', undefined, 'shots'); for (const q of spy.shots) { const f = make('figure'); f.append(q.c, make('figcaption', q.text)); r.append(f); } box.append(r); } }
    const s = $('logS'), l = $('logM'); s.textContent = l.textContent = '';
    for (const [v, n] of [[`${(book.seconds / 3600).toFixed(1)} h`, 'in the air'], [book.flights, 'flights'], [`${Math.round(book.km).toLocaleString('en')} km`, 'flown'], [book.landings, 'landings'], [book.best ? `${book.best.toFixed(1)} m/s` : 'none yet', 'softest landing'], [book.kills, 'enemies shot down'], [book.razed, 'ground targets destroyed'], [book.broken, 'buildings wrecked'], [`${book.topG.toFixed(1)} g`, 'highest load']]) { const d = make('div'); d.append(make('b', String(v)), make('span', n)); s.append(d); }
    const won = FS.missions.LIST.filter(m => book.medals[m.id]);
    { const A = FS.fun.D.aces, all = FS.combat.ACES.concat(FS.combat.BOSSES), got = all.filter(a => A[a.id]); if (got.length) l.append(make('p', `Aces and bosses beaten: ${got.map(a => `${a.name}${A[a.id] > 1 ? ` (${A[a.id]} times)` : ''}`).join(', ')}.`)); l.append(make('p', `Points: ${FS.fun.D.pts.toLocaleString('en')}. Longest streak: ${FS.fun.D.streak}.${FS.fun.next() ? ` Next plane: ${nameOf(FS.fun.next()[0])} at ${FS.fun.next()[1].toLocaleString('en')} points.` : ''}`)); }
    if (!won.length) l.append(make('p', 'No medals yet. Finish a mission to earn your first one.'));
    for (const m of won) { const b = make('button'); b.append(make('span', m.name), make('i', `${book.medals[m.id].medal}, ${book.medals[m.id].why}`)); b.onclick = () => { mission = m; cat = m.cat; show('missions'); }; l.append(b); }
  }
  let sure = false;
  $('bClear').onclick = e => { if (!sure) { sure = true; e.target.textContent = 'Really clear everything?'; setTimeout(() => { sure = false; e.target.textContent = 'Clear the logbook'; }, 4000); return; } sure = false; e.target.textContent = 'Clear the logbook'; book.medals = {}; book.flights = book.seconds = book.km = book.landings = book.best = book.kills = book.razed = book.broken = 0; book.topG = 1; saveBook(); drawLog(); };

  // Options
  $('seed').value = seedText; $('hour').value = String(cfg.hour); if ($('hour').selectedIndex < 0) $('hour').value = '16.5'; $('where').textContent = `You are in ${seedText}.`;
  const far = k => { const [land, trees] = FS.terrain.reach(k); $('sightKm').textContent = `${Math.round(land / 1000)} km, trees ${(trees / 1000).toFixed(1)} km`; };
  $('sight').value = cfg.sight; far(cfg.sight); $('sight').oninput = e => far(+e.target.value); $('sight').onchange = e => { cfg.sight = +e.target.value; save(); waiting(); };
  $('quality').value = cfg.quality; $('fmode').value = cfg.mode; $('control').value = cfg.control; $('vol').value = cfg.vol; $('invert').checked = cfg.invert; $('fx').checked = cfg.fx; FS.sound.volume(cfg.vol);
  const soloText = () => { $('soloP').textContent = cfg.solo ? 'You are alone. One base and one carrier are yours, everything else is theirs, all warships too. No wingmen. All points count one and a half times.' : 'Friendly and enemy bases, wingmen and carriers.'; }; $('solo').value = cfg.solo ? '1' : ''; soloText(); $('solo').onchange = e => { cfg.solo = !!e.target.value; save(); soloText(); };
  $('fmode').onchange = e => { cfg.mode = e.target.value; save(); drawQuick(); };
  const steerText = () => { $('controlP').textContent = { mouse: 'The plane flies to where you point.', stick: 'The mouse is a stick: the further you move it, the harder the plane turns.', keys: `${keyName('KeyW')} ${keyName('KeyA')} ${keyName('KeyS')} ${keyName('KeyD')} steer. The mouse only looks around.` }[cfg.control]; }; steerText();
  $('control').onchange = e => { cfg.control = e.target.value; save(); steerText(); if (cur) aimAtNose(); };
  // Music needs a click or key first, so the first one anywhere on the page starts it.
  $('music').value = cfg.music; FS.music.volume(cfg.music); 
  // The player's own songs
  let holding = false;                                       // a song is being dragged: the list must not be drawn anew under the hand
  function drawSongs() {
    if (holding) return; const L = $('songList'), top = L.scrollTop, had = document.activeElement && document.activeElement.className === 'grip' ? document.activeElement.parentNode.song : null; L.textContent = '';
    for (const { title, bad, now, song } of FS.music.mine) {
      const li = make('li'), h = make('button', undefined, 'grip'), p = make('button', bad ? `${title} (this browser can't play it)` : title, 'name'), x = make('button', 'Remove', 'drop'); li.song = song; li.className = bad ? 'bad' : now ? 'now' : ''; p.disabled = bad;
      h.setAttribute('aria-label', `Move ${title}: drag, or arrow up and down`); p.setAttribute('aria-label', `${now ? 'Playing' : 'Play'} ${title}`); x.setAttribute('aria-label', `Remove ${title}`); p.title = title;
      p.onclick = () => { if (cfg.music <= 0) $('songNote').textContent = 'Music is at zero: turn it up first.'; else FS.music.start(song); drawSongs(); }; x.onclick = () => FS.music.remove(song); dragSong(h, li, L); li.append(h, p, x); L.append(li); if (song === had) h.focus();
    }
    L.scrollTop = top;
  }
  // Dragging a song by its dots; near the edge of the list it scrolls along
  function dragSong(h, li, L) {
    const done = () => { if (li.isConnected) FS.music.order([...L.children].map(q => q.song)); };
    h.addEventListener('pointerdown', e => {
      if (e.button) return; e.preventDefault(); h.focus(); holding = true; li.classList.add('held'); let y = e.clientY, on = true;
      const place = () => { const r = L.getBoundingClientRect(); if (y < r.top + 26) L.scrollTop -= 7; else if (y > r.bottom - 26) L.scrollTop += 7; const rest = [...L.children].filter(q => q !== li), n = rest.filter(q => { const b = q.getBoundingClientRect(); return b.top + b.height / 2 < y; }).length, next = rest[n] || null; if (li.nextElementSibling !== next) L.insertBefore(li, next); };
      const move = v => { y = v.clientY; }, up = () => { if (!on) return; on = holding = false; removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); li.classList.remove('held'); done(); }, tick = () => { if (!on) return; if (!li.isConnected) { up(); return; } place(); requestAnimationFrame(tick); };
      addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up); requestAnimationFrame(tick);        // on the window: a row that is moved in the page would lose the pointer
    });
    h.addEventListener('keydown', e => { const up = e.code === 'ArrowUp', q = up ? li.previousElementSibling : e.code === 'ArrowDown' ? li.nextElementSibling : null; if (!up && e.code !== 'ArrowDown') return; e.preventDefault(); e.stopPropagation(); if (q) { L.insertBefore(li, up ? q : q.nextSibling); h.focus(); done(); } });
  }
  $('songs').value = cfg.songs; FS.music.choose(cfg.songs); FS.music.onChange(drawSongs); FS.music.load();
  $('songs').onchange = e => { cfg.songs = e.target.value; FS.music.choose(cfg.songs); save(); };
  { const b = $('songLoop'), t = () => b.setAttribute('aria-pressed', String(cfg.loop)); FS.music.repeat = cfg.loop; t(); b.onclick = () => { cfg.loop = FS.music.repeat = !cfg.loop; t(); save(); }; }
  $('songMix').value = cfg.shuffle ? '1' : ''; FS.music.shuffle = cfg.shuffle; $('songMix').onchange = e => { cfg.shuffle = FS.music.shuffle = !!e.target.value; save(); };
  $('songNext').onclick = () => { FS.music.begin(); FS.music.next(); if (cfg.music <= 0) $('songNote').textContent = 'Music is at zero: turn it up first.'; };
  $('songAdd').onclick = () => $('songFile').click();
  $('songFile').onchange = async e => {
    const files = [...e.target.files]; e.target.value = ''; if (!files.length) return; $('songNote').textContent = 'Adding'; const r = await FS.music.add(files);
    $('songNote').textContent = [r.added ? `${r.added} added.` : '', r.wrong.length ? `Not .mp3, .m4a or .mp4: ${r.wrong.join(', ')}.` : '', r.lost ? `${r.lost} could not be saved and will be gone after a reload.` : ''].filter(Boolean).join(' ');
    if (r.added && cfg.songs === 'game') { cfg.songs = $('songs').value = 'mine'; FS.music.choose('mine'); save(); }
  };
  $('music').oninput = e => { cfg.music = +e.target.value; FS.music.volume(cfg.music); FS.music.begin(); save(); };
  for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => FS.music.begin());
  document.addEventListener('visibilitychange', () => FS.music.hush(document.hidden));
  menu.addEventListener('click', e => { if (e.target.closest('button')) FS.sound.click(); });
  if (FS.music.has) { $('credit').hidden = false; $('credit').textContent = `Music by Kevin MacLeod (incompetech.com), licensed under Creative Commons By Attribution 4.0, creativecommons.org/licenses/by/4.0: ${FS.music.titles.join(', ')}.`; }
  { const t = () => { $('uiPc').textContent = `${Math.round($('uiSize').value * 100)} %`; }; $('uiSize').value = cfg.ui; t(); $('uiSize').oninput = t; $('uiSize').onchange = e => { cfg.ui = +e.target.value; save(); resize(); }; }
  $('miniOn').checked = cfg.mini; $('miniOn').onchange = e => { cfg.mini = e.target.checked; save(); };
  $('sens').value = cfg.sens; $('sens').oninput = e => { cfg.sens = +e.target.value; save(); };
  $('about').checked = cfg.about; F.about = cfg.about; $('about').onchange = e => { cfg.about = F.about = e.target.checked; save(); };
  $('aa').checked = cfg.aa; FS.combat.flak = cfg.aa;
  $('aa').onchange = e => { cfg.aa = FS.combat.flak = e.target.checked; save(); };
  $('allOpen').checked = FS.fun.D.all; $('allOpen').onchange = e => { FS.fun.everything(e.target.checked); drawHangar(); }; $('talk').checked = cfg.talk; $('talk').onchange = e => { cfg.talk = FS.radio.talk = e.target.checked; save(); };
  FS.combat.fight = cfg.fight; $('fight').checked = cfg.fight; $('fight').onchange = e => fighting(e.target.checked);
  $('roam').checked = cfg.roam; FS.combat.roam = cfg.roam;
  $('roam').onchange = e => { cfg.roam = FS.combat.roam = e.target.checked; save(); };
  // Pixel mode: draw at 1/N of the screen's pixels and enlarge without smoothing.
  const setPixel = () => {
    // Letters need a sharp picture: with ASCII mode on, pixel mode waits
    FS.ascii.size = cfg.ascii; const px = cfg.ascii ? 0 : cfg.pixel; document.body.classList.toggle('pixel', !!(cfg.pixel || cfg.ascii)); document.body.classList.toggle('ascii', !!cfg.ascii);
    ovX = FS.ascii.on2d(ov); ovX.setTransform(uk, 0, 0, uk, 0, 0); if (!cfg.ascii) ovReal.setTransform(uk, 0, 0, uk, 0, 0); FS.ascii.dress(); if (chart.cv && FS.career.now) chartDraw();
    newRatio = px ? (window.devicePixelRatio || 1) / cfg.pixel : FS.perf.ratio;
  };
  // Both: a switch, and a slider for the size while it is on. One of them at a time
  const showLook = () => { for (const k of ['pixel', 'ascii']) { $(k + 'On').checked = !!cfg[k]; $(k + 'Row').hidden = !cfg[k]; $(k).value = String(cfg[k] || cfg[k + 'Was']); $(k + 'N').textContent = k === 'pixel' ? $(k).value + 'x' : $(k).value; } };
  for (const k of ['pixel', 'ascii']) {
    $(k + 'On').onchange = e => { cfg[k] = e.target.checked ? cfg[k + 'Was'] : 0; if (cfg[k]) cfg[k === 'pixel' ? 'ascii' : 'pixel'] = 0; showLook(); save(); setPixel(); };
    $(k).oninput = e => { cfg[k] = cfg[k + 'Was'] = +e.target.value; showLook(); save(); setPixel(); };
  }
  showLook();
  const seedGo = () => { const s = $('seed').value.trim(); if (s) loadSeed(s); };
  $('bWar').onclick = () => { FS.ground.newWar(); note('New war', 'All enemy bases stand again', 3); $('bWar').textContent = 'All enemy bases rebuilt'; };
  $('bSeed').onclick = seedGo;
  $('seed').addEventListener('keydown', e => { if (e.key === 'Enter') seedGo(); });
  $('bRand').onclick = () => loadSeed(randomSeed());
  $('flow').checked = cfg.flow; $('flow').onchange = e => { cfg.flow = e.target.checked; save(); };
  $('hour').onchange = e => { cfg.hour = +e.target.value; hourFrom = null; FS.sky.setHour(cfg.hour); save(); };
  $('vol').oninput = e => { cfg.vol = +e.target.value; FS.sound.volume(cfg.vol); save(); };
  $('invert').onchange = e => { cfg.invert = e.target.checked; save(); };
  $('ease').checked = cfg.ease; $('ease').onchange = e => { cfg.ease = e.target.checked; save(); };
  $('block').checked = cfg.block; $('block').onchange = e => { cfg.block = e.target.checked; save(); waiting(); };
  $('quality').onchange = e => { cfg.quality = e.target.value; save(); waiting(); };
  $('mirror').checked = cfg.mirror; $('mirror').onchange = e => { cfg.mirror = FS.mirror = e.target.checked; save(); };
  $('shake').value = String(cfg.shake); $('shake').onchange = e => { cfg.shake = +e.target.value; save(); };
  $('rays').value = String(cfg.rays); $('rays').onchange = e => { cfg.rays = FS.rays = +e.target.value; save(); };
  $('fx').onchange = e => { cfg.fx = e.target.checked; save(); waiting(); };

  // ---------- flights, missions, pause ----------
  function openMenu(state, title, text, go, to) {                 // over a flight: pause, or the result of a mission
    menu.hidden = false; $('state').textContent = state; $('homeN').textContent = title; $('homeP').textContent = text; $('bGo').textContent = go;
    $('bAgain').hidden = $('bQuit').hidden = false; $('reloadNote').hidden = false; over = !!to; show(to || 'options'); $('bGo').focus();
  }
  function freeze() { if (talking) { talking = false; FS.radio.listen(false); } pausedAt = performance.now(); keys.clear(); dragging = fireGun = fireMissile = freeLook = false; if (document.exitPointerLock && locked) document.exitPointerLock(); FS.sound.suspend(); }
  function pause() {
    if (mode !== 'fly') return;
    mode = 'paused'; freeze(); const m = FS.missions.current;
    openMenu('Paused', 'Paused', m && FS.missions.on ? `Mission: ${m.name}. ${words(m.text)}` : 'Press P or Resume to go on.', 'Resume');
  }
  // Back with Esc: the browser gives the mouse free on that very key press and refuses it for a second afterwards. Taking it at once would pause
  // the flight again, so it stays free until the next click; steering works meanwhile
  let resumedAt = 0;
  function resume(byEsc) { mode = 'fly'; resumedAt = performance.now(); menu.hidden = true; $('hud').hidden = false; canvas.focus(); FS.sound.start(); if (byEsc === true) noLock = true; else grab(); }
  // Free flight: no new start while somebody is after you. Returns what it is, or ''
  function danger() {
    if (!started || mode !== 'fly' && mode !== 'paused' || startOpts.mission || startOpts.dogfight || cur.crashed) return ''; const C = FS.combat;
    if (C.incoming < 1e8) return 'A missile is after you'; if (C.threat) return 'A radar has you';
    let d = 15000; for (const e of C.enemies) if (e.alive && e.how !== 'pass') d = Math.min(d, e.p.distanceTo(C.me.p)); return d < 15000 ? `Enemy plane ${km(d)} km away` : '';
  }
  function fly(opts) {
    if (!opts.mission && !opts.aa && !sortie && !FS.fun.has(opts.type)) { cfg.plane = opts.type; group = ''; if (mode === 'fly') pause(); show('hangar'); $('state').textContent = `The ${nameOf(opts.type)} is still locked`; return; }
    if (!crafts[opts.type] && LOAD.open && !curtain) { behind(`Getting the ${nameOf(opts.type)} ready`, () => fly(opts)); return; }
    const no = opts.mission || opts.aa || FS.antiair.on ? '' : danger(); if (no) { if (mode === 'paused') $('state').textContent = `${no}: no new start now`; else note('No new start now', `${no}. Get away or win the fight first.`, 4); FS.sound.beep(300, 0.15); return; }
    if (sortie && opts.mission !== sortie.id) warEnd('aborted', true);
    FS.missions.end(); if (opts.mission) { const m = FS.missions.byId(opts.mission); hourNow = m.hour; } else hourNow = hourFrom === null ? cfg.hour : hourFrom; FS.sky.setHour(hourNow); FS.sky.storm(0);
    FS.antiair.end(); resetFlight(opts); if (opts.aa) { zoom = zoomTo = 1; FS.antiair.begin(opts.airport, [cur, prev, S], cfg.mode === 'arcade'); killsWas = 0; plane.group.visible = false; $('hud').className = 'aa'; note('Anti-air', `Defend ${opts.airport.name}. Lead your shots: the small circle shows where to aim. ${words('{Tab}')} changes to missiles`, 6); }
    started = true; FS.net.plane(); book.flights++; saveBook(); doneAt = 0;
    if (opts.mission) { const m = FS.missions.byId(opts.mission); if (!target) target = m.field || home; if (m.storm) FS.sky.storm(1); FS.missions.begin(m, cur, opts.airport || m.field); prev.dmg = S.dmg = cur.dmg; note(m.name, words(m.text), 7); }
    resume();
  }
  function flyMission(m) { mission = m; cat = m.cat; fly(Object.assign(FS.missions.opening(m, fieldFor), { arcade: cfg.mode === 'arcade' })); }
  FS.antiair.create({ world, scene });
  // The nearest friendly air base; every world has one near its first airport
  function flyAntiAir() { const l = []; world.airportsNear(home.x, home.z, 60000, l); const a = l.filter(a => !a.ship && world.baseOf(a) === 'friend').sort((p, q) => Math.hypot(p.x - home.x, p.z - home.z) - Math.hypot(q.x - home.x, q.z - home.z))[0] || home; fly({ aa: true, type: 'f16', airport: a, mode: 'runway', arcade: cfg.mode === 'arcade' }); }
  let doneAt = 0, result = null;
  FS.worldNow = world;
  FS.missions.create({ world, scene, rig: () => plane.rig, setTarget: a => { target = a; targetPinned = true; }, say: note, ding: last => { FS.sound.beep(last ? 1320 : 990, 0.12); },
    done(m, medal, why, time, score) {
      if (m.daily) { const best = FS.fun.today(m.date, score); FS.sound.beep(1568, 0.35); why = `${score.toLocaleString('en')} points${best ? ', your best today' : ''}`; note(m.name, why, 6); result = { m, medal, why }; doneAt = clock + 5; return; }
      if (m.war) { if (sortie) { sortie.ok = true; sortie.medal = medal; } FS.sound.beep(1568, 0.35); note('Order carried out', why, 5); result = { m, medal, why }; doneAt = clock + 5; return; }
      const rank = { Gold: 3, Silver: 2, Bronze: 1 }, had = book.medals[m.id]; const better = !had || rank[medal] > rank[had.medal] || rank[medal] === rank[had.medal];
      if (better) book.medals[m.id] = { medal, why }; saveBook(); FS.fun.medal(medal); FS.sound.beep(1568, 0.35); note(`${medal}: ${m.name}`, why, 6); result = { m, medal, why }; doneAt = clock + 5;
    } });
  function missionOver() {                                    // a few seconds after the last step
    doneAt = 0; if (mode !== 'fly') return; if (result.m.war) { warEnd('home'); return; } mode = 'paused'; freeze(); const L = FS.missions.LIST, n = L[(L.indexOf(result.m) + 1) % L.length]; mission = n; cat = n.cat; if (result.m.daily) { mission = result.m; cat = 'Today'; }
    openMenu('Mission complete', result.m.daily ? 'Daily challenge' : `${result.medal} medal`, `${result.m.name}: ${result.why}.${result.m.daily ? ' Copy your score on the Missions page.' : ` Next in the library: ${n.name}.`}`, 'Keep flying', 'missions');
  }
  $('bGo').onclick = () => { if (mode === 'paused') resume(); else fly(withPlane(runwayStart())); };
  $('applyGo').onclick = applyNow; $('bAgain').onclick = () => again(); $('bPlane').onclick = () => show('hangar');
  // R in free flight: the plane blows up and the map asks where to go on. Not while somebody is after you
  let blown = false;
  function blowUp() {
    if (mode === 'paused') resume(); const no = danger(); if (no) { note('No new start now', `${no}. Get away or win the fight first.`, 4); FS.sound.beep(300, 0.15); return; }
    if (mode === 'ejected') { FS.eject.stop(); mode = 'crashed'; back = 0; if (askWhere()) openAsk(); else startAt(somewhere()); return; }
    if (mode === 'crashed') { if (ask) openAsk(); else startAt(somewhere()); return; } blown = true; F.crash(cur, 'You blew up your plane'); F.copy(cur, S); crashedNow(); blown = false; if (ask) askT = 2.6;
  }
  function again() { if (started && homeless() && !startOpts.aa && !sortie) { blowUp(); return; } if (startOpts.aa) { flyAntiAir(); return; } const m = startOpts.mission; if (sortie) { if (mode === 'crashed' || mode === 'ejected') warEnd(sortie.end || 'crashed'); else if (mode === 'paused') $('state').textContent = 'No second try in a war'; else note('No second try in a war', 'Fly on, or go to the main menu to break off', 4); return; } if (m) flyMission(FS.missions.byId(m)); else fly(withPlane(Object.assign({}, startOpts, { type: undefined }))); }
  // Playing with others (net.js): the host's rules and hour for all, no computer enemies, everybody starts apart
  let hush = false, netKills = 0; setCall(callOf());
  FS.net.create({
    seed: FS.worldName, solo: () => ranSolo, hour: () => cfg.hour, arcade: () => cfg.mode === 'arcade', name: callOf, plane: () => /^own/.test(cfg.plane) ? 'f16' : started ? startOpts.type : cfg.plane, paint: () => cfg.paint[started ? startOpts.type : cfg.plane] || 'own', nameOf: k => F.SPECS[k][0].name, kills: () => netKills,
    world(seed, solo) { cfg.solo = solo; save(); loadSeed(seed); }, open() { const t = setInterval(() => { if (canFly()) { clearInterval(t); show('net'); } }, 300); }, rules(arcade, hour) { cfg.mode = arcade ? 'arcade' : 'normal'; hourFrom = hour; hourNow = hour; FS.sky.setHour(hour); },
    say(who, text) { FS.radio.say(who, text, 0); }, killed(p) { netKills++; book.kills++; saveBook(); FS.fun.kill({ name: p.name }); note('You got them', `${p.name} is down`, 4); },
    quiet(v) { if (v === hush) return; hush = v; FS.combat.roam = v ? false : cfg.roam; FS.combat.flak = v ? false : cfg.aa; },
    fly(id, fight) { const a = home, h = id * 2.4, r = 3500; if (fight) fly(withPlane({ airport: null, mode: 'air', x: a.x + Math.sin(h) * r, z: a.z - Math.cos(h) * r, hdg: ((h * DEG + 180) % 360 + 360) % 360 })); else { fly(withPlane({ airport: fieldFor(cfg.plane), mode: 'runway' })); const f = startOpts.airport; if (f && cur.onGround) for (const q of [cur, prev, S]) { q.p.x += f.fx * 40 * (id - 1) * (Math.abs(((q.hdg - f.hdg) % 360 + 540) % 360 - 180) < 90 ? 1 : -1); q.p.z += f.fz * 40 * (id - 1) * (Math.abs(((q.hdg - f.hdg) % 360 + 540) % 360 - 180) < 90 ? 1 : -1); } } },
  });
  // No way out of a fight: neither the main menu nor another plane, as long as somebody is after you. Missions can always be left
  const locked2 = what => { const C = FS.combat; if (!started || mode !== 'paused' || cur.crashed || startOpts.mission && !sortie) return false; let why = danger(); if (!why && (startOpts.dogfight || sortie) && C.enemies.some(e => e.alive && e.how !== 'pass' && e.p.distanceTo(C.me.p) < 15000)) why = 'Enemies are near'; if (!why) return false; $('state').textContent = `${why}: ${what}`; FS.sound.beep(300, 0.15); return true; };
  $('bQuit').onclick = () => { if (locked2('you cannot leave the fight')) return; if (sortie) { warEnd('aborted', true); toMenu('war'); } else toMenu('home'); };
  function toMenu(p) {
    FS.antiair.end();
    FS.missions.end(); started = false; mode = 'menu'; $('hud').hidden = $('mini').hidden = $('ov').hidden = true; FS.sky.setHour(cfg.hour); FS.sky.storm(0); resetFlight(withPlane(runwayStart()));
    $('state').textContent = 'Ready'; $('bGo').textContent = 'Take off'; $('bAgain').hidden = $('bQuit').hidden = $('reloadNote').hidden = true; drawQuick(); show(p);
  }
  drawQuick(); lookForNew();

  // ---------- size ----------
  function resize() {
    const w = innerWidth, h = innerHeight;
    if (!w || !h) return; // minimised: a zero size gives a NaN camera
    renderer.setSize(w, h, false);
    uk = clamp(Math.min(w / 1600, h / 900), 0.55, 1.6) * cfg.ui; uw = w / uk; uh = h / uk; document.body.style.setProperty('--u', uk.toFixed(4));
    ov.width = w; ov.height = h; ovReal.setTransform(uk, 0, 0, uk, 0, 0); ovX = FS.ascii.on2d(ov); ovX.setTransform(uk, 0, 0, uk, 0, 0); if (armsUp) armsUp = 0;
    if (cfg.pixel || cfg.ascii) setPixel();
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize);

  // ---------- loop ----------
  // After a crash the camera stays with the piece of the plane that holds the cockpit: it flies, tumbles and slides along, and the mouse looks around it.
  // From the cockpit view it sits where the pilot sat, otherwise it circles the piece
  const wreck = { part: null, at: new THREE.Vector3(), eye: new THREE.Vector3(), q: new THREE.Quaternion(), far: 16,
    on(broken) {
      look.x = look.y = 0; this.part = null; this.far = 14 + S.spec.B * 0.35; this.q.set(S.q.x, S.q.y, S.q.z, S.q.w); this.at.set(S.p.x, S.p.y, S.p.z); let bd = 1e9; if (!broken) return;
      for (const p of FS.damage.pieces) if (p.c && p.life > 1 && Math.hypot(p.p.x - S.p.x, p.p.y - S.p.y, p.p.z - S.p.z) < 80) { const d = p.c.distanceTo(plane.eye); if (d < bd) { bd = d; this.part = p; } } if (this.part) this.eye.copy(plane.eye).sub(this.part.c);
    },
    view(dt) {
      const p = this.part, k = 1 - Math.exp(-dt * 3.5), seat = view === 1; if (p && FS.damage.pieces.includes(p)) { this.at.lerp(p.p, 1 - Math.exp(-dt * 14)); this.q.slerp(p.q, k); }
      if (seat) { t1.copy(p ? this.eye : plane.eye); t1.y += 0.75; t1.z += 0.5; t1.applyQuaternion(this.q); cam.x = this.at.x + t1.x; cam.y = this.at.y + t1.y; cam.z = this.at.z + t1.z; camera.quaternion.copy(this.q).multiply(qLook.setFromEuler(eul.set(clamp(look.y, -1.4, 1.5), look.x, 0))); }
      else { t2.set(0, 0, -1).applyQuaternion(this.q); const h = this.h === undefined ? this.h = Math.atan2(-t2.x, -t2.z) : this.h; camera.quaternion.setFromEuler(eul.set(clamp(-0.28 + look.y, -1.5, 1.5), h + look.x, 0)); t1.set(0, 0, this.far / Math.min(1.6, Math.max(0.3, zoom))).applyQuaternion(camera.quaternion); cam.x = this.at.x + t1.x; cam.y = this.at.y + 1 + t1.y; cam.z = this.at.z + t1.z; }
      world.ground(cam.x, cam.z, gnd); cam.y = Math.max(cam.y, gnd.h + (seat ? 0.7 : 1.4)); const fov = seat ? 72 : 58; if (Math.abs(camera.fov - fov) > 0.01 || camera.near !== 0.3) { camera.fov = fov; camera.near = 0.3; camera.updateProjectionMatrix(); } camSnap = true; return false;
    } };
  // After a crash in free flight: on a runway again, at a friendly base the player has found, or somewhere at random
  const homeless = () => !startOpts.mission && !startOpts.dogfight, fits = a => !cur.spec.liner || a.paved && a.L >= 1000;
  function startAt(a) { endAsk(); back = 0; const o = Object.assign({}, startOpts, { airport: a, mode: 'runway' }); for (const k of ['x', 'z', 'hdg', 'back', 'up']) delete o[k]; resetFlight(o, true); target = a; targetPinned = false; mode = 'fly'; note(a.name || 'Carrier', 'On the runway', 3); }
  function somewhere() {
    const l = []; for (let i = 0; i < 12; i++) { world.airportsNear(cur.p.x + (Math.random() - 0.5) * 90000, cur.p.z + (Math.random() - 0.5) * 90000, 30000, l); const ok = l.filter(a => !a.ship && fits(a) && world.baseOf(a) !== 'enemy'); if (ok.length) return ok[Math.floor(Math.random() * ok.length)]; } return home;
  }
  // The choice is a map: it opens seven seconds after the crash, or with a click once the first moment is over (a finger is often still on the trigger)
  let ask = null, askT = 0;
  function openAsk() {
    if (!ask || FS.map.choosing) return; askT = 0; if (document.exitPointerLock && locked) document.exitPointerLock();
    FS.map.choose(S, ask, startAt); $('atlas').classList.add('pick'); $('atlasT').textContent = 'Where do you want to start again?'; $('atlas').hidden = false; $('hud').hidden = true;
  }
  function endAsk() {
    if (!ask) return; ask = null; if (!FS.map.choosing) return;
    FS.map.close(); $('atlas').hidden = true; $('atlas').classList.remove('pick'); $('atlasT').textContent = `Map of ${seedText}`; if (mode !== 'menu') $('hud').hidden = false;
  }
  $('atlasAny').onclick = () => { if (first) { const l = first.list; first.end(l[Math.floor(Math.random() * l.length)].a); } else if (ask) startAt(somewhere()); }; $('atlasBack').onclick = () => { if (first) first.end(null); };
  // Every place to start from: friendly bases that were found, carriers, open airfields. Bases nobody has looked at yet stay out of it. [metres, airport]
  // The only base that is yours in solo mode; known from the start
  const soloBase = () => { const h = world.firstAirport(); world.baseOf(h); const a = world.mine || h; FS.ground.meet('b' + a.id); return a; };
  function places(p, spec) {
    if (world.solo) soloBase();
    const can = a => a.ship ? !spec.liner : !spec.liner || a.paved && a.L >= 1000, far = a => Math.hypot(a.x - p.x, a.z - p.z), near = world.airportsNear(p.x, p.z, 45000, []), l = [], by = (p, q) => p[0] - q[0];
    for (const k of FS.ground.met) { const m = /^b(-?\d+),(-?\d+)$/.exec(k), a = m && world.airportInCell(+m[1], +m[2]); if (a && !a.ship && world.baseOf(a) === 'friend' && can(a) && !FS.ground.isDown(a.id)) l.push([far(a), a]); }
    l.sort(by); l.length = Math.min(l.length, 14); const rest = near.filter(can).map(a => [far(a), a]).sort(by); for (const q of rest) if (q[1].ship && l.length < 18) l.push(q); let n = 0; for (const q of rest) if (!q[1].ship && !world.baseOf(q[1]) && n++ < 5) l.push(q); return l;
  }
  const placed = l => l.map(([d, a]) => ({ a, side: a.ship ? '' : world.baseOf(a), text: `${a.ship ? 'carrier, ' : world.baseOf(a) ? 'friendly base, ' : ''}${km(d)} km away` }));
  // Before a new flight: the same map asks where to begin. go(airport); Esc or the button leads back to the menu
  let first = null; function chooseStart(type, go) {
    if (cfg.solo !== ranSolo && !locked2('the side can wait')) { try { sessionStorage.setItem(AGAIN, JSON.stringify({ solo: type, from: page === 'free' ? $('from').value : 'runway' })); } catch (e) { /* private mode */ } reload(); return; }          // who owns the bases is settled when the world loads
    const spec = F.SPECS[type][cfg.mode === 'arcade' ? 1 : 0], usual = world.solo && (!F.SPECS[type][0].liner || soloBase().paved && soloBase().L >= 1000) ? soloBase() : fieldFor(type); if (!FS.fun.has(type) || danger()) { go(usual); return; }                     // fly() says why not
    const p = started ? cur.p : usual, l = places(p, spec).filter(q => q[1].id !== usual.id); l.unshift([Math.hypot(usual.x - p.x, usual.z - p.z), usual]); const list = placed(l); if (!started) list[0].text = 'the usual airfield';
    first = { list, end(a) { first = null; FS.map.close(); $('atlas').hidden = true; $('atlas').classList.remove('pick'); $('atlas').classList.remove('first'); $('atlasT').textContent = `Map of ${seedText}`; if (a) go(a); else menu.hidden = false; } };
    menu.hidden = true; $('atlas').classList.add('pick'); $('atlas').classList.add('first'); $('atlasT').textContent = `Where do you want to start with the ${nameOf(type)}?`; $('atlas').hidden = false; FS.map.choose(S, list, a => { if (first) first.end(a); });
  }
  function askWhere() {                                       // false: nothing found yet
    const all = places(cur.p, cur.spec); if (!all.length) return false; ask = placed(all); askT = 7; return true;
  }
  function crashedNow() {
    mode = 'crashed'; keys.clear(); fireGun = fireMissile = false; FS.net.died();
    const arcade = S.spec.arcade;
    // At speed the plane goes to pieces; a gentle mishap leaves it standing
    if (blown || FS.combat.armed || Math.hypot(speedWas.x, speedWas.y, speedWas.z) > 18) {
      if (blown) FS.combat.boom(new THREE.Vector3(S.p.x, S.p.y, S.p.z), 2);
      plane.group.position.set(S.p.x - FS.origin.x, S.p.y, S.p.z - FS.origin.z); plane.group.quaternion.set(S.q.x, S.q.y, S.q.z, S.q.w);
      plane.rig.shatter({ x: speedWas.x * 0.55, y: Math.abs(speedWas.y) * 0.25, z: speedWas.z * 0.55 }, null); FS.combat.crashAt(S.p, S.spec.M, Math.hypot(speedWas.x, speedWas.y, speedWas.z));
    }
    const failed = FS.missions.on || !!sortie; if (FS.missions.on) FS.missions.failed(); if (sortie) sortie.end = 'crashed';
    wreck.on(blown || plane.rig.broken || FS.combat.armed || Math.hypot(speedWas.x, speedWas.y, speedWas.z) > 18);
    back = !failed ? arcade ? 4 : 6 : 0; doneAt = 0; saveBook(); const pick = !failed && homeless() && askWhere(); if (pick) back = 0;
    note(sortie && sortie.ok ? 'Crashed after the job was done' : failed ? 'Mission failed' : 'Crashed', S.crashed + (pick ? '. The map opens in a moment, or click.' : back ? '. Click to fly on.' : `. Press ${keyName('KeyR')} ${sortie ? 'for the report' : 'to try again'}.`), sortie ? 1e9 : 5);
  }
  // ---------- leaving the plane ----------
  let ejectT = 0; const alone = {};
  function eject() {
    const K = cur.spec, jet = !!K.jet && (!K.liner || K.bomber);
    if (K.liner && !K.bomber) { note('No ejection seat', 'Airliners have none. Find a flat place to land.', 4); return; }
    if (cur.onGround && !jet) { note('On the ground', 'Stop the plane first.', 3); return; }
    const failed = FS.missions.on; if (FS.missions.on) FS.missions.failed(); if (sortie) sortie.end = 'ejected';
    FS.eject.start(cur, plane, jet); plane.empty = true; mode = 'ejected'; doneAt = 0; keys.clear(); fireGun = fireMissile = freeLook = false; look.x = look.y = 0; $('hud').className = 'out'; ov.hidden = true;
    input.e = input.r = 0; input.a = 0.05; input.nz = K.fbw ? 1 : null; input.gun = input.missile = input.flare = input.cobra = input.rev = false; input.brake = 0;
    FS.sound.whoosh(1); FS.sound.crunch(); note(jet ? 'Ejected' : 'Bailed out', failed ? 'Mission failed' : '', 3); saveBook();
  }
  function ejected(dt) {
    if (!cur.crashed) {                                          // the plane flies on without you
      acc += dt; let n = 0; speedWas.x = cur.v.x; speedWas.y = cur.v.y; speedWas.z = cur.v.z;
      while (acc >= H && n++ < 14) { F.copy(cur, prev); F.step(cur, input, world); acc -= H; } if (acc >= H) acc = 0;
      F.lerp(prev, cur, acc / H, S); plane.rig.trail(dt, FS.combat.puff, cur.v); plane.rig.news.length = 0;
      if (cur.crashed) { F.copy(cur, S); plane.group.position.set(S.p.x - FS.origin.x, S.p.y, S.p.z - FS.origin.z); plane.rig.shatter({ x: speedWas.x * 0.5, y: Math.abs(speedWas.y) * 0.25, z: speedWas.z * 0.5 }, null); FS.combat.crashAt(S.p); }
    }
    FS.combat.update(dt, cur, input, true); clock += dt; if (clock > noteUntil) ui.note.hidden = true;
    const e = FS.eject.update(dt, axis('KeyD', 'KeyA') || axis('ArrowRight', 'ArrowLeft'), axis('KeyW', 'KeyS') || axis('ArrowUp', 'ArrowDown'), FS.combat.puff);
    if (e === 'chute') { FS.sound.thud(); note('Parachute open', 'A and D turn, W and S change the glide', 5); }
    else if (e) { if (sortie && e === 'fell') sortie.end = 'crashed'; note({ land: 'Safely down', water: 'Down in the water', fell: 'The parachute had no time to open' }[e], (e === 'fell' ? 'Eject earlier next time.' : 'The rescue team is on its way.') + ` Press ${keyName('KeyR')} ${sortie ? 'for the report' : 'to fly again'}.`, 1e9); }
  }

  function landed(l) {
    FS.missions.landed(l); FS.fun.landed(l); book.landings++; if (l.airport && (!book.best || l.sink < book.best)) book.best = l.sink;
    note(l.grade, `${l.sink.toFixed(1)} m/s${Number.isFinite(l.centre) ? `, ${Math.abs(l.centre).toFixed(0)} m from the centreline` : ''}${l.airport ? `, ${l.airport.name || l.airport}` : ''}`, 8);
  }

  // ---------- anti-air mode (antiair.js) ----------
  function antiAir(dt) {
    const A = FS.antiair, C = FS.combat, z = axis('Equal', 'Minus'), sx = axis('KeyD', 'KeyA') + axis('ArrowRight', 'ArrowLeft') + (Math.abs(pad.x) > 0.12 ? pad.x : 0), sy = axis('KeyW', 'KeyS') + axis('ArrowUp', 'ArrowDown') - (Math.abs(pad.y) > 0.12 ? pad.y : 0), k = dt * 0.9 / Math.max(1, zoom);
    clock += dt; if (watching()) { if (steered() && (sx || sy)) C.steer(shotCam.m, sx * dt * 0.8, -sy * dt * 0.8); } else { if (z) zoomBy(Math.exp(z * 1.6 * dt)); zoomTo = clamp(zoomTo, 1, 5); if (sx || sy) A.aim(sx * k, -sy * k); }
    if (fireMissile && C.missiles < before) fireMissile = false; input.gun = !A.over && (fireGun || keys.has('KeyQ') || pad.gun); input.missile = !A.over && (fireMissile || keys.has('KeyE') || pad.missile); input.flare = input.cobra = false;
    const n = A.update(dt, [cur, prev, S], input.gun && !C.hot && C.rounds > 0); if (n) { note(n[0], n[1], A.over ? 1e9 : 4); FS.sound.beep(A.over ? 300 : 880, 0.3); if (A.over) noteUntil = 1e12; saveBook(); }
    plane.group.visible = false; FS.map.explore(dt, cur); C.shown = S; C.gaze = null; C.update(dt, cur, input, true); if (C.kills > killsWas) book.kills += C.kills - killsWas; killsWas = C.kills;
  }
  function aaView(dt) {
    zoom += (zoomTo - zoom) * (1 - Math.exp(-dt * 10)); camera.quaternion.set(S.q.x, S.q.y, S.q.z, S.q.w); cam.x = S.p.x; cam.y = S.p.y; cam.z = S.p.z; const fov = 2 * Math.atan(Math.tan(33 / DEG) / Math.max(1, zoom)) * DEG;
    if (Math.abs(camera.fov - fov) > 0.01 || camera.near !== 0.2) { camera.fov = fov; camera.near = 0.2; camera.updateProjectionMatrix(); } FS.antiair.show(); camSnap = true; return false;
  }
  function aaMarks() {
    const A = FS.antiair, C = FS.combat, x = uw / 2, y = uh / 2, f = family(), far = watching(); if (far) { shotMarks(); if (shotCam.m) C.marks(ovX, uw, uh, project, shotCam.m, `600 14px ${f}`); C.radar(ovX, S, uh, shotCam.m); } else { for (const [col, wide] of [['rgba(8,20,12,.6)', 4.5], ['#4CFF7A', 2]]) { ovX.strokeStyle = col; ovX.lineWidth = wide; for (const r of [26, 62]) { ovX.beginPath(); ovX.arc(x, y, r, 0, 7); ovX.stroke(); } ovX.beginPath(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { ovX.moveTo(x + a * 5, y + b * 5); ovX.lineTo(x + a * 26, y + b * 26); } ovX.stroke(); }
    C.draw(ovX, uw, uh, project, S, `600 14px ${f}`); }
    const w = 320, X = x - w / 2, Y = 104; ovX.textAlign = 'center'; ovX.textBaseline = 'middle'; ovX.font = `600 16px ${f}`; ovX.fillStyle = '#F2EFE6'; ovX.shadowColor = 'rgba(0,0,0,.7)'; ovX.shadowBlur = 4; ovX.fillText(A.wave ? `Wave ${A.wave}     ${C.foes} left     ${C.kills} shot down` : `First wave in ${Math.max(1, Math.ceil(A.next))} s`, x, Y - 18); ovX.shadowBlur = 0; ovX.shadowColor = 'transparent';
    ovX.fillStyle = 'rgba(20,32,31,.6)'; ovX.fillRect(X, Y, w, 14); ovX.fillStyle = A.hp > 50 ? '#6CB8EE' : A.hp > 25 ? '#FFC163' : '#FF6A4D'; ovX.fillRect(X + 2, Y + 2, (w - 4) * A.hp / 100, 10); ovX.fillStyle = '#F2EFE6'; ovX.font = `600 13px ${f}`; ovX.fillText(`${A.base.name}  ${Math.round(A.hp)} %`, x, Y + 28);
  }
  function frame(now) {
    if (!compiled && document.hidden) setTimeout(() => frame(performance.now()), 16); else requestAnimationFrame(frame);          // loading goes on in a tab in the background
    if (failed) return;
    if (newRatio) { renderer.setPixelRatio(newRatio); newRatio = 0; } // before drawing: a resize empties the canvas
    const dt = Math.min(Math.max(0, (now - last) / 1000), 0.1);
    last = now;
    if (dt > 0) fps += (1 / dt - fps) * 0.05;
    FS.perf.begin(now);
    if (started) readPad(dt);
    if (mode === 'fly' && settle > 0) { // hold the plane still until the ground under it is there
      settle -= dt; waited++; held += dt; const land = Math.min(1, FS.terrain.ready); if (!curtain && !lifted && held > 0.25 && land < 0.9 && LOAD.open && compiled) { curtain = true; settle = Math.max(settle, 12); LOAD.open('Building the land', hourSeen()); } if (curtain) LOAD(0.3 + 0.68 * land, 'Building the land');
      // Counted by the clock, not by pictures: on a busy computer twelve of these seconds took a minute. The last far tiles may come later
      if (waited === 1) landFrom = now; const gone = now - landFrom; if (waited > 2 && (FS.terrain.ready >= 1 || gone > 2500 && FS.terrain.ready > 0.9 || gone > 9000)) settle = 0;
    } else if (mode === 'fly' && FS.antiair.on) { waited = 0; antiAir(dt);
    } else if (mode === 'fly') {
      waited = 0;
      clock += dt; acc += dt; speedWas.x = cur.v.x; speedWas.y = cur.v.y; speedWas.z = cur.v.z;
      readInput(dt); easeDown(dt);
      if (keys.has('Backspace')) { if ((ejectT += dt) > 0.6) { ejectT = -1e9; eject(); } } else ejectT = 0;
      let n = 0;
      while (acc >= H && n++ < 14) { F.copy(cur, prev); F.step(cur, input, world); acc -= H; }
      if (acc >= H) acc = 0;
      grindOn(dt); F.lerp(prev, cur, acc / H, S);
      FS.map.explore(dt, cur);
      if ((landT -= dt) <= 0) { landT = 2; const k = world.regionAt(cur.p.x, cur.p.z); if (k !== landWas) { landWas = k; note({ desert: 'Desert', snow: 'Snow land', ocean: 'Ocean' }[k] || 'Green land', { desert: 'Dunes and dry mountains', snow: 'Firs, ice and snow', ocean: 'Open water and islands' }[k] || 'Fields, forests and towns', 4); } }
      FS.missions.update(dt, cur);
      if (doneAt && clock > doneAt) missionOver();
      if (sortie && !sortie.ok && !cur.crashed && FS.missions.state === 'failed') { if (!sortie.late) { sortie.late = clock + 4; note('Order failed', 'Time is up', 4); } else if (clock > sortie.late) warEnd('home'); }
      if (!cur.onGround) { book.seconds += dt; book.km += Math.hypot(cur.v.x, cur.v.z) * dt / 1000; } if (cur.g > book.topG && cur.g < 20) book.topG = cur.g; if (FS.combat.kills > killsWas) book.kills += FS.combat.kills - killsWas; killsWas = FS.combat.kills;
      if (FS.combat.razed > razedWas) FS.fun.raze(FS.combat.razed - razedWas); if (FS.combat.razed > razedWas) book.razed += FS.combat.razed - razedWas; razedWas = FS.combat.razed; if (FS.ground.broken > brokenWas) book.broken += FS.ground.broken - brokenWas; brokenWas = FS.ground.broken;
      FS.fun.tick(dt, cur, FS.combat); record(dt); FS.combat.skimAll(dt, cur); FS.combat.effects(dt, cur, cur.onGround && !wasDown && upFor > 0.6 && cur.tas > 15, plane.d && FS.craft.wingTops(plane.d));
      upFor = cur.onGround ? 0 : upFor + dt; wasDown = cur.onGround;
      plane.rig.throttle = input.thr; plane.rig.trail(dt, FS.combat.puff, cur.v); for (const e of FS.combat.enemies) if (e.alive && e.body) e.body.rig.trail(dt, FS.combat.puff, e.v);
      while (plane.rig.news.length) { const n = plane.rig.news.shift(); note(n[0], n[1], n[2] ? 5 : 3.5); FS.sound.beep(n[2] ? 700 : 520, n[2] ? 0.5 : 0.2); }
      FS.combat.shown = S; FS.combat.gaze = visor() ? gazeV.set(0, 0, -1).applyQuaternion(camera.quaternion) : null;
      const shot = FS.combat.update(dt, cur, input, true);
      if (shot && !cur.crashed) { F.crash(cur, shot); F.copy(cur, S); }
      if (cur.crashed) crashedNow();
      else if (cur.landing && cur.landing.id !== landingSeen) { landingSeen = cur.landing.id; landed(cur.landing); }
    }
    if (!(mode === 'fly' && settle > 0)) { held = curtain && !busy ? held + dt : 0; if (held > 0.12) curtainUp(); }
    if (mode === 'ejected') ejected(dt);
    if (mode === 'crashed') {
      FS.combat.update(dt, cur, input, true);
      if (ask && askT > 0 && (askT -= dt) <= 0) openAsk();
      if (back > 0 && (back -= dt) <= 0) {
        if (homeless()) startAt(somewhere());
        else { resetFlight(Object.assign({}, startOpts, { airport: null, mode: 'air', x: cur.p.x, z: cur.p.z, hdg: cur.hdg }), true); mode = 'fly'; }
      }
    } else if (rep.on) { const d = replay(dt); if (rep.on) FS.combat.update(d, S, input, false);
    } else { if (ask) endAsk(); if (mode !== 'fly' && mode !== 'ejected' || settle > 0) FS.combat.update(0, cur, input, false); }
    while (FS.combat.events.length) { const e = FS.combat.events.shift(); note(e[0], e[1], 3); }
    FS.net.tick(dt, cur, started && (mode === 'fly' || mode === 'paused' || mode === 'map'), mode === 'fly' && FS.combat.me.fires); if (mode === 'fly' || mode === 'crashed') FS.radio.tick(dt);
    const shownDt = mode === 'paused' || mode === 'map' ? 0 : dt;
    const cockpit = updateCamera(dt);
    qStill.copy(camera.quaternion); if (shownDt > 0) { const j = FS.combat.jolt(dt, buffet()) * cfg.shake, r = () => (Math.random() - 0.5) * j; if (j > 0.0004 && !spy.on) camera.quaternion.multiply(qLook.setFromEuler(eul.set(r(), r(), r() * 1.6))); }      // explosions shake the picture
    if (Math.abs(cam.x - FS.origin.x) > 4096 || Math.abs(cam.z - FS.origin.z) > 4096) {
      FS.origin.x = Math.round(cam.x / 4096) * 4096; FS.origin.z = Math.round(cam.z / 4096) * 4096;
    }
    camera.position.set(cam.x - FS.origin.x, cam.y, cam.z - FS.origin.z);
    camera.updateMatrixWorld(); if (FS.sky.canopy) FS.sky.canopy(cockpit && !showroom.on, camera.position, q.set(S.q.x, S.q.y, S.q.z, S.q.w), S.spec.liner || !S.spec.fighter && !S.spec.KIND ? 2.6 : S.spec.KIND === 'prop' && !S.spec.RETRACT ? 2.4 : 1.6, S.tas, shownDt);
    if (FS.sky.wet > 0.3 && shownDt > 0 && !showroom.on && cam.y < 400) { world.ground(cam.x, cam.z, gnd); if (cam.y - gnd.h < 22) for (let i = 0; i < 7; i++) { const a = Math.random() * 6.283, r = 3 + Math.random() * 26, x = cam.x + Math.cos(a) * r, z = cam.z + Math.sin(a) * r; world.ground(x, z, gnd); for (let k = 0; k < 2; k++) FS.combat.puff(x, gnd.h + 0.04, z, (Math.random() - 0.5) * 1.6, 1 + Math.random() * 1.4, (Math.random() - 0.5) * 1.6, 0.16, 0.035, 0.3, 0.8, 0.85, 0.9, 0.5); } }          // splashes on the ground
    if (FS.sky.cloud > 0.3 && shownDt > 0 && !showroom.on && S.tas > 20) {          // in a cloud: torn wisps come toward you, or nothing would show that you move
      wispT += shownDt * (2 + S.tas / 22) * Math.min(1, FS.sky.cloud * 1.6); const day = (1 - 0.86 * (FS.sky.night || 0)) * (1 - 0.3 * FS.sky.wet); while (wispT > 1) { wispT--; const v = S.tas, r = () => Math.random() - 0.5, far = 130 + Math.random() * 260, dark = (0.42 + Math.random() * 0.42) * day, wide = 26 + Math.random() * 46; t1.set(r() * 230, r() * 130, 0); t2.set(S.v.x, S.v.y, S.v.z).divideScalar(v); FS.combat.puff(cam.x + t2.x * far + t1.x, cam.y + t2.y * far + t1.y, cam.z + t2.z * far + t1.x * 0.4 + r() * 200, 0, 0, 0, 0.9 + far / v, wide, 6, dark, dark * 1.02, dark * 1.06, 0.07 + 0.08 * Math.random()); }
    }
    FS.terrain.update(cam, S, camera);
    FS.airports.update(cam, S, shownDt);
    FS.ground.update(cam, S, shownDt, camera);
    plane.update(S, shownDt, cockpit); if (plane === crafts.prop && plane.guns) for (const m of plane.guns) m.visible = FS.combat.armed && !FS.combat.gunOff;
    if (showroom.on) { const P = showroom.P; P.update(showroom.S, dt, false); for (const k in crafts) crafts[k].group.visible = crafts[k] === P; for (const r of P.racks || []) r.visible = !r.userData.own && !!FS.arms.PLANES[showroom.type]; }
    FS.combat.scale(renderer.domElement.height * camera.projectionMatrix.elements[5] / 2);
    FS.sky.setLanding(light, S);
    FS.sky.update(shownDt, cam, S, camera);
    if (mode === 'ejected') FS.sound.update(Object.assign(alone, S, { eng: 0, thr: 0, rpm: 0, ias: FS.eject.v.length(), brake: 0, dim: 0, onGround: false, stall: 0, tas: 0 }), shownDt, false);
    if ((seaT -= dt) <= 0) {                                   // how much water lies round the ear, and how high above it
      seaT = 0.3; let n = 0, k = 0; if (cam.y < 260 && !showroom.on) for (const [d, w] of [[0, 3], [60, 2], [150, 1.4], [320, 0.8]]) for (let i = 0; i < (d ? 6 : 1); i++) { const a = i * 1.047 + d; k += w; if (world.H(cam.x + Math.sin(a) * d, cam.z + Math.cos(a) * d) < 0) n += w; }
      const s = k ? n / k : 0, up = clamp(1 - Math.max(0, cam.y - 5) / 220, 0, 1); seaTo[0] = mode === 'fly' || mode === 'crashed' || mode === 'ejected' ? Math.sqrt(s) * up * up * 0.8 : 0; seaTo[1] = s > 0 && s < 1 ? 1 : 0.35;
    }
    FS.sound.sea += (seaTo[0] - FS.sound.sea) * Math.min(1, dt * 1.5); FS.sound.beach += (seaTo[1] - FS.sound.beach) * Math.min(1, dt);
    if (mode === 'fly' || mode === 'crashed') { FS.sound.update(S, shownDt, cockpit, Math.hypot(cam.x - S.p.x, cam.y - S.p.y, cam.z - S.p.z)); if (mode === 'crashed') clock += dt; }
    FS.music.update(dt, (mode === 'fly' || mode === 'crashed') && (FS.combat.on || FS.combat.foes) ? 'fight' : 'calm', mode === 'menu' || mode === 'paused' || mode === 'map');
    // Out cold: all black. Then the eyes open, fall shut, open again, with ringing ears
    const cold = mode === 'fly' && cur.out > 0; if (cold) wakeT = 2.6; else if (wasCold && mode === 'fly') FS.sound.ringing(); wasCold = cold; if (!cold && mode === 'fly') wakeT = Math.max(0, wakeT - dt * 2.4);        // the eyes open within about a second
    else if (mode !== 'fly' && mode !== 'paused') wakeT = 0;
    const w = 2.6 - wakeT, shut = cold ? 1 : wakeT <= 0 ? 0 : clamp(w < 0.35 ? 1 - w * 2.2 : w < 0.6 ? 0.23 + (w - 0.35) * 3.1 : w < 1.05 ? 1 - (w - 0.6) * 1.9 : w < 1.25 ? 0.15 + (w - 1.05) * 4 : 0.95 - (w - 1.25) * 1.2, 0, 1), L = $('lids'), lid = shut > 0 && mode === 'fly'; if (L.hidden === lid) L.hidden = !lid; if (lid) L.style.opacity = shut.toFixed(2);
    const dark = S.crashed || mode === 'menu' || mode === 'ejected' ? 0 : clamp((S.dim - 0.12) / 0.88, 0, 1);
    // The display goes with the sight: gone before all is black, back when the eyes are open again
    const seen = (1 - Math.max(shut, clamp((dark - 0.3) / 0.4, 0, 1))).toFixed(2); if (seen !== seenWas) { seenWas = seen; for (const id of ['hud', 'ov', 'mini']) $(id).style.opacity = seen; }
    if (dark !== dimWas) { dimWas = dark; canvas.style.filter = cssWas || (dark > 0.02 ? `grayscale(${Math.min(1, dark * 1.8).toFixed(2)})` : '');  const d = $('dim'); d.hidden = dark <= 0; d.style.setProperty('--hole', `${Math.round(75 * (1 - dark))}%`); d.style.opacity = Math.min(1, 0.35 + dark).toFixed(2); }
    if (first && !started) FS.map.draw(dt, S, false);
    if (started) { overlay(dt); if (mode !== 'map' && mode !== 'ejected') hud(dt); const small = cfg.mini && (mode === 'fly' || mode === 'crashed' && !FS.map.choosing); if ($('mini').hidden === small) $('mini').hidden = !small; FS.map.draw(dt, S, small); }
    if (!compiled) { loading(); return; }                       // nothing is drawn before all is ready: half a world costs as much time as a whole one
    const vis = visor(), hid = [], css = FS.sky.thermal(vis) || !vis ? '' : 'grayscale(1) contrast(1.3) brightness(.75) sepia(1) hue-rotate(225deg) saturate(2.4)'; FS.cockpit.ghost(vis); if (css !== cssWas) { cssWas = css; canvas.style.filter = css; dimWas = -1; }
    if (vis && plane.dash) for (const m of plane.group.children) if (m !== plane.dash && m.visible) { m.visible = false; hid.push(m); }      // only the outline of the cabin is left
    const own = plane.group.visible; if (spy.on) plane.group.visible = false;      // the camera hangs under the plane and never sees it
    FS.sky.render(renderer, scene, camera); plane.group.visible = own; for (const m of hid) m.visible = true; if (watching() && +seenWas > 0.6) planeView(); else if (mode === 'fly' && !spy.on && +seenWas > 0.6) missileView(dt); else peek.on = false; if (spy.snap) spyShot(); FS.ascii.draw(renderer); if (cfg.ascii && !ov.hidden && FS.ascii.twin(ov).fresh) FS.ascii.done(ov, 7); drawShelf(dt);
    FS.perf.end();

    if (mode === 'menu' && !warmDone && ++warmTick % 8 === 0) warmDone = !FS.combat.warm();      // builds the enemy planes while you read the menu
  }

  let wispT = 0, seaT = 0; const seaTo = [0, 0];
  let landT = 3, landWas = 'green', wakeT = 0, wasCold = false, seenWas = '1.00';
  let dimWas = 0, warmDone = false, warmTick = 0;
  let compiling = false, shaders = false, finishing = false, loadTick = 0;
  function loading() {
    const r = FS.terrain.ready;
    // The graphics card translates the shaders on its own while the workers build the land
    if (!compiling && ++loadTick > 2) { compiling = true; const go = () => { shaders = true; performance.mark('shaders ready'); }; Promise.resolve().then(() => FS.sky.compile(renderer, scene, camera)).then(go, go); performance.mark('shaders asked'); }
    if (r < 1 || !shaders) { LOAD(0.5 + 0.42 * r, r < 1 ? 'Building the world' : 'Preparing the graphics'); return; }
    if (finishing) return; performance.mark('world ready');
    finishing = true; LOAD(0.95, 'Rolling out the plane');
    const done = () => { FS.sky.render(renderer, scene, camera); compiled = true; LOAD(1, 'Ready'); $('bGo').textContent = 'Take off'; $('state').textContent = 'Ready'; ready(); if (page !== 'home') show(page); $('bGo').focus(); goOn(); };
    Promise.resolve().then(() => FS.sky.compile(renderer, scene, camera)).then(done, done);
  }

  // the real plane models are unpacked first, a fraction of a second
  LOAD(0.44, 'Unpacking the planes');
  FS.models.load().then(() => {
    LOAD(0.5, 'Building the world');
    // the first plane was needed before the models were there: the real one takes its place
    if (FS.models.has('prop')) { const old = crafts.prop, now = plane === old; delete crafts.prop; scene.remove(old.group); if (now) plane = craft('prop'); }
    show('home');
    resetFlight(); foot();
    FS.perf.apply = r => { if (!cfg.pixel || cfg.ascii) newRatio = r; };
    setPixel();
    renderer.setPixelRatio(newRatio);
    resize();
    requestAnimationFrame(t => { last = t; frame(t); });
  }).catch(e => setTimeout(() => { throw e; }));                  // out of the promise, so that it shows in the red box
})();
