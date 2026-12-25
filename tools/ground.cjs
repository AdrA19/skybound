// Checks of everything on the ground, without a browser: node tools/ground.cjs . [plan|places|air|kill|drop|break|heat|fly|draw] [more: seeds, passes, levels or folder] [normal|arcade]   (needs a fresh build)
// plan: overlaps, counts per km2, same world twice, time per cell | air: anti-air against four ways to fly | kill: every target with gun and missile
// break: destruction, also after streaming out and back | heat: gun | fly: time per frame at 300 m/s | draw: pictures into the folder given
const path = require('path'), root = path.resolve(process.argv[2] || '.'), what = process.argv[3] || 'plan', arg = process.argv[4];
const make = o => require('./world.cjs')(root, o);
const say = (...a) => console.log(...a); let bad = 0; const check = (ok, text) => { if (!ok) { bad++; if (bad < 40) say('  PROBLEM', text); } };

const tests = {
  plan() {
    const G = make({ bare: true }), { FS } = G, C = FS.C, K = C.KIND, Q = C.GC, seeds = (arg || 'heron-maple-123,a,b,osprey-7,quartz-3').split(','), N = 5;
    const boxes = (p, q, slack) => {                     // two turned boxes, by their four axes
      const ax = [[Math.cos(p[3]), Math.sin(p[3])], [-Math.sin(p[3]), Math.cos(p[3])], [Math.cos(q[3]), Math.sin(q[3])], [-Math.sin(q[3]), Math.cos(q[3])]], dx = q[0] - p[0], dz = q[1] - p[1];
      for (const a of ax) { const r = o => Math.abs((Math.cos(o[3]) * a[0] + Math.sin(o[3]) * a[1]) * o[4] / 2) + Math.abs((-Math.sin(o[3]) * a[0] + Math.cos(o[3]) * a[1]) * o[5] / 2); if (Math.abs(dx * a[0] + dz * a[1]) > r(p) + r(q) - slack) return false; } return true;
    };
    const loose = new Set([K.deck, K.pier, K.blades, K.shade, K.bank, K.crate]);
    for (const seed of seeds) {
      const W = C.makeWorld(C.hashStr(seed)), W2 = C.makeWorld(C.hashStr(seed)), home = W.firstAirport(), ci = Math.floor(home.x / Q), cj = Math.floor(home.z / Q), ms = [], count = {}, spots = {}; let cells = 0, road = 0, track = 0, ships = 0, touch = 0, treesOn = 0, trees = 0, old = 0, hash = 0, hash2 = 0, sizes = [0, 0, 0], lamps = 0, tris = 0;
      const M = FS.ground.meshCode(C, FS.surfaces.WALL), run = FS.ground.jobCode(C, W, M, 1), sum = P => { let h = 0; for (const p of P.parts) for (const v of p) h = Math.imul(h ^ Math.round(v * 100), 16777619); for (const s of P.streets) h = Math.imul(h ^ Math.round(s[0] * 100), 16777619); return h; };
      for (let a = -N; a <= N; a++) for (let b = -N; b <= N; b++) {
        const i = ci + a, j = cj + b, t0 = performance.now(), P = W.plan(i, j); run({ type: 'plan', i, j }); const o = run({ type: 'cell', i, j }); ms.push(performance.now() - t0); cells++; if (o.solid) tris += o.solid.I.length / 3;
        hash = hash * 31 + sum(P) | 0; if (P.town) sizes[P.town.size]++; lamps += P.lamps.length; ships += P.ships.length; for (const s of P.spots) spots[s.name] = (spots[s.name] || 0) + 1;
        for (const s of P.streets) if (s[4] < 5) track += Math.hypot(s[2] - s[0], s[3] - s[1]) / 1000;
        for (const p of P.parts) {
          const kind = C.PART[p[7]][0]; count[kind] = (count[kind] || 0) + 1; if (p[7] === K.deck || p[7] === K.pier) continue;
          check(W.padW(p[0], p[1]) === 0, `${seed}: ${kind} on an airport`); check(W.H(p[0], p[1]) > 2, `${seed}: ${kind} in water`); check(p[0] >= i * Q && p[0] < (i + 1) * Q && p[1] >= j * Q && p[1] < (j + 1) * Q, `${seed}: ${kind} outside its cell`);
        }
        // parts against each other, roads and streets, by squares of 64 m
        const grid = new Map(), put = (x, z, f) => { const k = Math.floor(x / 64) * 1e6 + Math.floor(z / 64); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(f); };
        P.parts.forEach(p => put(p[0], p[1], p)); const near = (x, z, f) => { for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) for (const p of grid.get((Math.floor(x / 64) + u) * 1e6 + Math.floor(z / 64) + v) || []) f(p); };
        for (const p of P.parts) if (!loose.has(p[7])) near(p[0], p[1], q => { if (q !== p && !loose.has(q[7]) && boxes(p, q, 0.3)) { touch++; check(false, `${seed}: ${C.PART[p[7]][0]} in ${C.PART[q[7]][0]} at ${Math.round(p[0])},${Math.round(p[1])}`); } });
        const lane = (x, z, dx, dz, l, w, name) => near(x, z, p => { if (p[7] !== K.deck && p[7] !== K.pier && p[7] !== K.blades && boxes([x, z, 0, Math.atan2(dz, dx), l, w], p, 0.2)) check(false, `${seed}: ${C.PART[p[7]][0]} on a ${name}`); });
        for (const r of P.roads) for (let k = 0; k < r.n - 1; k++) { if (Math.floor(r.x[k] / Q) !== i || Math.floor(r.z[k] / Q) !== j) continue; road += 0.016; lane((r.x[k] + r.x[k + 1]) / 2, (r.z[k] + r.z[k + 1]) / 2, r.x[k + 1] - r.x[k], r.z[k + 1] - r.z[k], 16, r.w, 'road'); if (!r.br[k]) check(r.y[k] > 1.5, `${seed}: road under water`); check(!(k > 1) || Math.abs(r.y[k] - r.y[k - 1]) < 9, `${seed}: road jumps`); }
        for (const s of P.streets) { const l = Math.hypot(s[2] - s[0], s[3] - s[1]), n = Math.max(1, Math.round(l / 30)); for (let k = 0; k < n; k++) lane(s[0] + (s[2] - s[0]) * (k + 0.5) / n, s[1] + (s[3] - s[1]) * (k + 0.5) / n, s[2] - s[0], s[3] - s[1], l / n, s[4], 'street'); }
        for (const s of P.ships) for (let k = 0; k < 16; k++) check(W.H(s.x + Math.cos(k * 0.39) * s.r, s.z + Math.sin(k * 0.39) * s.r) < -1.5, `${seed}: ship aground`);
        if (P.site) { const d = W.airportsNear(P.site.x, P.site.z, 20000, []).reduce((m, a) => Math.min(m, Math.hypot(a.x - P.site.x, a.z - P.site.z)), 1e9); check(d >= C.SITE[P.site.kind].away, `${seed}: ${P.site.kind} only ${Math.round(d)} m from an airport`); }
        if ((a + b) % 3 === 0) for (let q = 0; q < 16; q += 5) {                                     // old farms and trees
          const ix = i * 4 + (q & 3), iz = j * 4 + (q >> 2), hs = W.housesInCell(ix, iz), ts = W.treesInCell(ix, iz);
          for (let k = 0; k < hs.length; k += 6) { old++; const S = C.HOUSE[hs[k + 4]], x = ix * 1024 + hs[k], z = iz * 1024 + hs[k + 1]; near(x, z, p => { if (p[7] !== K.blades && boxes([x, z, 0, hs[k + 3], S.w * hs[k + 5], S.d * hs[k + 5]], p, 0.3)) check(false, `${seed}: old farm in ${C.PART[p[7]][0]}`); }); }
          for (let k = 0; k < ts.length; k += 4) { trees++; const x = ix * 1024 + ts[k], z = iz * 1024 + ts[k + 1]; near(x, z, p => { if (p[7] !== K.blades && boxes([x, z, 0, 0, 0.8, 0.8], p, 0)) treesOn++; }); }
        }
      }
      for (let a = N; a >= -N; a--) for (let b = N; b >= -N; b--) W2.plan(ci + a, cj + b); for (let a = -N; a <= N; a++) for (let b = -N; b <= N; b++) hash2 = hash2 * 31 + sum(W2.plan(ci + a, cj + b)) | 0;      // asked in another order
      check(hash === hash2, `${seed}: not the same world twice`); check(!treesOn, `${seed}: ${treesOn} trees inside things`); ms.sort((p, q) => p - q);
      const km = cells * Q * Q / 1e6, total = Object.values(count).reduce((p, q) => p + q, 0);
      say(`${seed}: ${Math.round(km)} km2, ${(total / km).toFixed(1)} things/km2, roads ${(road / km).toFixed(2)} + tracks ${(track / km).toFixed(2)} km/km2, ${sizes.join('/')} villages/towns/cities, ${ships} ships | cell ms: half ${ms[ms.length >> 1].toFixed(1)}, 95% ${ms[Math.floor(ms.length * 0.95)].toFixed(1)}, worst ${ms.at(-1).toFixed(0)} | ${Math.round(tris / cells)} triangles/cell | ${touch} overlaps, ${old} old houses and ${trees} trees looked at`);
      say('   per km2:', Object.entries(count).sort((p, q) => q[1] - p[1]).map(([k, v]) => `${k} ${(v / km).toFixed(2)}`).join(', ')); say('   places:', Object.entries(spots).map(([k, v]) => `${k} ${v}`).join(', '));
    }
  },
};

// ---------- a plane on rails: enough of one for the weapons code ----------
function arena(o) {
  const G = make(Object.assign({ bare: true }, o)), { FS, THREE, W } = G, V = THREE.Vector3, C = FS.combat, home = W.firstAirport(), plane = FS.craft.create(G.scene, 'f16'), rig = FS.damage.rig(plane.group, plane.rigInfo()), g = {};
  const found = {}, spec = FS.flight.SPECS.f16[0], S = { p: { x: 0, y: 0, z: 0 }, v: { x: 0, y: 0, z: 0 }, q: { x: 0, y: 0, z: 0, w: 1 }, w: { x: 0, y: 0, z: 0 }, spec, g: 1, agl: 1000, crashed: '', onGround: false, dmg: null, ias: 250 };
  C.use(rig);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new V(), vel = new V(), f = new V();
  const A = { G, FS, THREE, W, C, V, S, rig, pos, vel, home, cam: { x: 0, y: 0, z: 0 }, slow: 0,
    begin(arcade, more) { rig.repair(); S.dmg = null; S.crashed = ''; C.reset(Object.assign({ kind: 'jet', arcade, armed: true, plan: LOAD }, more)); C.roam = false; },
    // one step along vel; nose along dir (or the path)
    step(dt, input, dir) {
      pos.addScaledVector(vel, dt); W.ground(pos.x, pos.z, g); S.p.x = pos.x; S.p.y = pos.y; S.p.z = pos.z; S.v.x = vel.x; S.v.y = vel.y; S.v.z = vel.z; S.agl = pos.y - g.h;
      f.copy(dir || vel).normalize(); m.lookAt(new V(), f, new V(0, 1, 0)); q.setFromRotationMatrix(m); S.q.x = q.x; S.q.y = q.y; S.q.z = q.z; S.q.w = q.w; Object.assign(A.cam, S.p);
      const t = performance.now(), end = C.update(dt, S, input || NO, true); FS.ground.update(A.cam, S, dt, null); A.slow = Math.max(A.slow, performance.now() - t); G.pump(); return end;
    },
    // the real unit objects of a site put near x, z
    site(kind, x, z) {
      const key = kind + Math.round(x), d = found[key] || (found[key] = W.findSite(kind, x, z, 0, 3000, 'test' + key)); if (!d) return null; FS.ground.state.run = null;      // no cells are built here
 const r = FS.ground.ask(kind, x, z, 0, 3000, 'test' + Math.round(x)); r.sent = true; FS.ground.state.inbox.push({ type: 'site', id: r.id, site: d }); FS.ground.update(A.cam, S, 0.6, null); FS.ground.update(A.cam, S, 0.6, null); FS.ground.update(A.cam, S, 0.6, null); return r.site; },
  };
  return A;
}
// what the plane in these tests carries: both kinds of missiles, plenty of everything
const LOAD = { gun: { name: 'gun', rounds: 9999, rate: 100, hit: 1, at: [[0, 0, -6]] }, load: [['ground', 4, 'ground missile'], ['heat', 2, 'heat seeker']] };
const MODES = { normal: [false], arcade: [true] }[process.argv[5]] || [false, true], NO = { gun: false, missile: false, flare: false };

tests.air = () => {
  const A = arena({}), { C, V, W, pos, vel, rig, FS } = A, n = +(arg || 12);
  const ways = {
    'straight at 1500 m': { y: 1500, fly() {} },
    'straight at 60 m': { y: 60, low: true, fly() {} },
    'weaving, flares, 1500 m': { y: 1500, flare: true, fly(t, dt, chased) { vel.applyAxisAngle(new V(0, 1, 0), (chased < 3500 ? 0.3 : 0.17) * (Math.floor(t / 4.5) & 1 ? 1 : -1) * dt); } },
    'weaving, no flares, 1500 m': { y: 1500, fly(t, dt, chased) { vel.applyAxisAngle(new V(0, 1, 0), (chased < 3500 ? 0.3 : 0.17) * (Math.floor(t / 4.5) & 1 ? 1 : -1) * dt); } },
    'low, weaving, flares': { y: 70, low: true, flare: true, fly(t, dt) { vel.applyAxisAngle(new V(0, 1, 0), 0.2 * (Math.floor(t / 5) & 1 ? 1 : -1) * dt); } },
  };
  for (const arcade of MODES) for (const kind of process.argv[6] ? [process.argv[6]] : ['aaa', 'short', 'long']) for (const name in ways) {
    const way = ways[name]; let hit = 0, lost = 0, shots = 0, warned = 0, runs = 0, first = 0, blows = 0; const plain = rig.hit; rig.hit = (...x) => { blows++; return plain(...x); };
    for (let r = 0; r < n; r++) {
      A.begin(arcade); pos.set(A.home.x + (r % 3) * 9000, 1000, A.home.z - 5000); vel.set(0, 0, -250); const s = A.site(kind, pos.x, pos.z); if (!s) continue; runs++; for (const [k, o] of FS.ground.state.sites) if (o !== s) FS.ground.state.sites.delete(k); FS.ground.state.near = 0;
      const R = C.AIR[kind === 'aaa' ? 'gun' : kind].range, a = r * 2.4, off = 500 + 250 * (r % 3), dir = new V(Math.sin(a), 0, -Math.cos(a)), side = new V(-dir.z, 0, dir.x); pos.set(s.x, 0, s.z).addScaledVector(dir, -R * 1.25).addScaledVector(side, off); vel.copy(dir).multiplyScalar(250); const g = {}; pos.y = W.ground(pos.x, pos.z, g).h + way.y; let was = 0, seen = false, end = null, t = 0, last = 0;
      for (; t < R * 2.5 / 250; t += 1 / 60) {
        way.fly(t, 1 / 60, C.incoming); if (way.low) { const ahead = Math.max(W.H(pos.x, pos.z), W.H(pos.x + vel.x * 1.2, pos.z + vel.z * 1.2), W.H(pos.x + vel.x * 2.4, pos.z + vel.z * 2.4), 0); vel.y = Math.max(-60, Math.min(90, (ahead + way.y - pos.y) * 0.9)); } else vel.y = 0;
        end = A.step(1 / 60, { gun: false, missile: false, flare: !!way.flare && C.incoming < 2500 }); if (C.incoming < 1e8 && last > 1e8) { was++; if (!first) first = t; } last = C.incoming; if (C.threat || was) seen = true; if (end) break;
      }
      shots += was; if (seen) warned++; if (rig.broken) hit++; if (end || C.hp < 45) lost++;
    }
    rig.hit = plain; say(`${arcade ? 'arcade' : 'normal'} ${kind.padEnd(5)} ${name.padEnd(26)} ${runs} passes: parts lost ${hit}, shot down ${lost}, ${(blows / runs).toFixed(1)} blows a pass${kind === 'aaa' ? '' : `, missiles ${(shots / runs).toFixed(1)} a pass, warned ${warned}`}`);
  }
};

tests.kill = () => {
  const A = arena({}), { C, V, W, pos, vel, FS } = A, n = +(arg || 6);
  for (const arcade of MODES) for (const kind of ['aaa', 'short', 'long', 'base', 'column']) {
    const got = {}, tries = {}, rounds = {};
    for (const how of ['gun', 'missile']) for (let r = 0; r < n; r++) {
      A.begin(arcade); C.flak = false; pos.set(A.home.x + (r % 3) * 7000, 1000, A.home.z + 9000); vel.set(0, 0, -250); const s = A.site(kind, pos.x, pos.z); if (!s) { say('no place for', kind); continue; }
      const kinds = [...new Set(s.units.map(u => u.k))];
      for (const k of kinds) {
        const u = s.units.find(v => v.k === k && v.alive); if (!u) continue; const key = how + ' ' + k, a = r * 1.9; tries[key] = (tries[key] || 0) + 1; let best = null; for (let e = 0; e < 8 && !best; e++) { const d = new V(Math.sin(a + e * 0.8), 0.3, Math.cos(a + e * 0.8)).normalize(), p = u.p.clone().addScaledVector(d, 3200); let ok = true; for (let q = 0.05; q < 1; q += 0.05) if (W.H(u.p.x + d.x * 3200 * q, u.p.z + d.z * 3200 * q) > u.p.y + d.y * 3200 * q - 15) ok = false; if (ok) best = p; }
        if (!best) { tries[key]--; continue; } pos.copy(best); let fired = 0, t = 0; const shake = new V();
        for (; t < 16 && u.alive && pos.distanceTo(u.p) > 260; t += 1 / 60) {
          vel.subVectors(u.p, pos).normalize().multiplyScalar(210); const aim = C.lead(u, new V()).sub(pos).normalize(); shake.set(Math.sin(t * 3.1 + r) * 0.0022, Math.sin(t * 2.3) * 0.0022, Math.cos(t * 2.7) * 0.0022); aim.add(shake); const d = pos.distanceTo(u.p), m0 = C.missiles;
          A.step(1 / 60, { gun: how === 'gun' && d < 1500 && Math.floor(t * 1.2) % 2 === 0, missile: how === 'missile' && !fired && C.target === u && C.lock >= 1, flare: false }, aim); if (C.missiles < m0) fired++;
        }
        for (let e = 0; e < 240 && u.alive; e++) { pos.y += 1; A.step(1 / 60, NO); }
        if (!u.alive) got[key] = (got[key] || 0) + 1;
      }
    }
    C.flak = true; const line = how => Object.keys(tries).filter(k => k.startsWith(how)).map(k => `${k.slice(how.length + 1)} ${got[k] || 0}/${tries[k]}`).join(', '); say(`${arcade ? 'arcade' : 'normal'} ${kind.padEnd(6)} gun, one pass: ${line('gun')} | one missile: ${line('missile')}`);
  }
};

tests.heat = () => {
  const A = arena({}), { C, pos, vel } = A;
  for (const arcade of [false, true]) {
    A.begin(arcade); pos.set(A.home.x, 3000, A.home.z); vel.set(0, 0, -250); let t = 0; for (; !C.hot && t < 30; t += 1 / 60) A.step(1 / 60, { gun: true }); const stop = t; let cool = 0; for (; C.hot && cool < 30; cool += 1 / 60) A.step(1 / 60, { gun: true });
    A.begin(arcade); let most = 0, hot = false; for (t = 0; t < 240; t += 1 / 60) { A.step(1 / 60, { gun: t % 2 < 1 }); most = Math.max(most, C.heat); hot = hot || C.hot; }
    say(`${arcade ? 'arcade' : 'normal'}: too hot after ${stop.toFixed(1)} s of fire, fires again after ${cool.toFixed(1)} s; bursts of 1 s with 1 s pause for four minutes: hottest ${Math.round(most * 100)} %${hot ? ', STOPPED' : ''}`); check(!hot, 'bursts stop the gun'); check(arcade ? stop > 7 : stop > 5 && stop < 6.2, 'time to overheat');
  }
};

tests.drop = () => {                                     // a missile falls off its rack, then lights
  const A = arena({}), { C, V, pos, vel, rig, FS } = A, at = [-3, 3, -2, 2].map(x => new V(x, -0.8, 1)); let puffs = 0; C.use(rig, { at: i => at[i % 4] }); A.begin(false); check(C.missiles === 6, 'load is not complete'); pos.set(A.home.x, 3000, A.home.z); vel.set(0, 0, -250); A.step(1 / 60, NO);
  const mesh = A.G.scene.children.find(o => o.isInstancedMesh && o.count === 24), m = new A.THREE.Matrix4(), seen = [], from = pos.clone(); FS.sound = new Proxy({}, { get: (t, k) => () => { if (k === 'whoosh' || k === 'release') seen.push(k + ' ' + time.toFixed(2)); } }); let time = 0, line = [];
  for (; time < 1.2; time += 1 / 60) { A.step(1 / 60, { gun: false, missile: time < 0.01, flare: false }); let p = null; for (let i = 0; i < 24 && !p; i++) { mesh.getMatrixAt(i, m); if (m.elements[15] && Math.abs(m.elements[0]) + Math.abs(m.elements[1]) > 0.01) p = [m.elements[12] - pos.x, m.elements[13] - pos.y, m.elements[14] - pos.z]; } if (p && (Math.round(time * 60) % 10 === 0)) line.push(`${time.toFixed(2)} s: ${p.map(v => v.toFixed(1)).join(', ')}`); }
  say('missile seen from the plane (right, up, back):', line.join(' | ')); say('sounds:', seen.join(', '), '; left', C.missiles); check(seen.length === 2 && C.missiles === 5, 'release and motor'); C.use(rig);
};

tests.break = () => {
  const G = make({ worker: true }), { FS, THREE, W } = G, V = THREE.Vector3, C = FS.combat, K = FS.C.KIND, home = W.firstAirport(); let town = null; for (let r = 0; r < 6 && !town; r++) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) { const t = W.townAt(Math.floor(home.x / 4096) + i, Math.floor(home.z / 4096) + j); if (t && t.size) town = t; }
  const cam = { x: town.x, y: W.H(town.x, town.z) + 250, z: town.z + 500 }, S = { v: { x: 0, y: 0, z: 0 }, p: cam }; G.look(cam, 900); const st = FS.ground.state, input = NO;
  const full = Object.assign({ q: { x: 0, y: 0, z: 0, w: 1 }, w: S.v, spec: FS.flight.SPECS.f16[0], g: 1, agl: 250, crashed: 'x' }, S); C.reset({ kind: 'jet', armed: true, quiet: true, plan: LOAD });
  let slow = 0; const go = n => { for (let i = 0; i < n; i++) { const t = performance.now(); C.update(1 / 60, full, input, true); FS.ground.update(cam, S, 1 / 60, null); slow = Math.max(slow, performance.now() - t); FS.terrain.update(cam, S); G.pump(); } };
  // every kind of part that is loaded: count the rounds until it breaks, then look whether it still collides
  const seen = {}, parts = []; for (const c of st.cells.values()) if (!c.wait) for (let k = 0; k < c.parts.length / 9; k++) { const o = k * 9, kind = c.parts[o + 7]; if (kind !== K.blades && !seen[kind]) { seen[kind] = 1; parts.push([c, k, kind]); } }
  for (const [c, k, kind] of parts) {
    const o = k * 9, x = c.parts[o] + c.x0, z = c.parts[o + 1] + c.z0, y = c.parts[o + 2] + Math.min(c.parts[o + 6] * 0.5, 6); let n = 0; const name = FS.C.PART[kind][0]; for (; n < 900; n++) { const p = FS.ground.probe(x, y, z, 0.3, false); if (!p) break; if (p.k !== k && n === 0) { n = -1; break; } FS.ground.hurt(p, 1, 1, 0); }
    if (n >= 0) { check(n < 900, name + ' never breaks'); check(c.hp && c.hp[k] <= 0, name + ' still stands'); seen[kind] = n; } go(3);
  }
  say('gun rounds until it breaks:', parts.map(([, , kind]) => `${FS.C.PART[kind][0]} ${seen[kind]}`).join(', ')); go(300);
  const before = st.broken, B = st.group; FS.ground.blast(town.x + 60, W.H(town.x + 60, town.z + 60) + 2, town.z + 60, 60, 120); go(2); say(`a blast of 60 m in ${town.name}: ${st.broken - before} things broke at once; then`); go(400); say(`   ${st.broken - before} after the fires and falling towers, heaps ${st.heaps.length}, burnt ground ${st.burns.length}, falling ${st.falling.length}, slowest frame ${slow.toFixed(1)} ms`);
  const cost = []; for (let q = 0; q < 6; q++) { slow = 0; const b0 = st.broken, x = town.x + Math.cos(q) * 150, z = town.z + Math.sin(q) * 150, t = performance.now(); FS.ground.blast(x, W.H(x, z) + 2, z, 45, 150); const own = performance.now() - t; go(150); cost.push(`${st.broken - b0} broken: blast ${own.toFixed(1)}, slowest frame after ${slow.toFixed(1)} ms`); } say(cost.join(' | '));
  // trees and old farms
  let tc = null, wood = -1, farm = null; for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) { const ix = Math.floor(cam.x / 1024) + i, iz = Math.floor(cam.z / 1024) + j, t = FS.terrain.cell(ix, iz); if (!t) continue; if (wood < 0) for (let k = 0; k < t.trees.length / 4; k++) if (Math.floor(t.trees[k * 4 + 3]) !== 2) { tc = t; wood = k; break; } if (!farm && W.housesInCell(ix, iz).length) farm = [ix, iz, t]; }
  const T = tc.trees, tx = tc.x + T[wood * 4], tz = tc.z + T[wood * 4 + 1], ty = T[wood * 4 + 2] + 3, p0 = FS.ground.probe(tx, ty, tz, 0.3, true); check(p0 && p0.type === 3, 'tree not found by a shell'); FS.ground.blast(tx, ty, tz, 25, 42); check(T[wood * 4 + 3] % 1 < 0.001, 'tree still there'); say('blast in the wood:', st.trees, 'trees fell');
  let fx = 0, fz = 0; if (farm) { const h = W.housesInCell(farm[0], farm[1]); fx = farm[0] * 1024 + h[0]; fz = farm[1] * 1024 + h[1]; const at = FS.ground.probe(fx, h[2] + 2, fz, 0.3, false); check(at && at.type === 2, 'old house not found'); let n = 0; while (FS.ground.probe(fx, h[2] + 2, fz, 0.3, false) && n++ < 200) FS.ground.hurt(FS.ground.probe(fx, h[2] + 2, fz, 0.3, false), 1, 1, 0); check(n > 2 && n < 200, 'old house takes ' + n); const S1 = farm[2].parts.map(q => q.mesh.geometry.attributes).filter(q => q.aS); check(S1.some(q => [...q.aS.array].some(v => v === 0)), 'old house still drawn'); say('old house broke after', n, 'rounds'); }
  go(60); const broken = st.broken, gone = [...st.gone.values()].reduce((n, s) => n + s.size, 0);
  const back = Object.assign({}, cam); cam.x += 40000; G.look(cam, 900); check(!st.cells.has((Math.floor(back.x / 4096) + 1048576) * 2097152 + Math.floor(back.z / 4096) + 1048576), 'cell was not streamed out'); Object.assign(cam, back); G.look(cam, 900); go(60);
  let still = 0; for (const [key, set] of st.gone) { const c = st.cells.get(key); if (!c || c.wait) continue; for (const k of set) if (!c.hp || c.hp[k] > 0) still++; } check(!still, still + ' broken things came back'); const t2 = FS.terrain.cell(Math.floor(tx / 1024), Math.floor(tz / 1024)); check(t2 && t2 !== tc, 'wood was not streamed out'); check(!FS.ground.probe(tx, ty, tz, 0.3, true), 'the tree grew again'); if (farm) check(!FS.ground.probe(fx, W.H(fx, fz) + 2, fz, 0.3, false), 'the old house is back');
  say(`flown 40 km away and back: ${gone} broken things stay broken`); C.reset({ kind: 'jet', armed: true, quiet: true, plan: LOAD }); G.look(cam, 900); check(!st.gone.size && !st.heaps.length, 'new flight keeps ruins'); check(!!FS.ground.probe(tx, ty, tz, 0.3, true), 'tree missing in the new flight'); if (farm) check(!!FS.ground.probe(fx, W.H(fx, fz) + 2, fz, 0.3, false), 'old house missing in the new flight'); say('new flight: everything stands again; broke', broken, 'things in this test');
};

tests.places = () => {                                   // does every ground mission find its place, in many worlds?
  const G = make({ bare: true }), { FS } = G, C = FS.C, list = [['aaa', 11], ['long', 15], ['column', 7], ['base', 12], ['aaa', 6.5], ['short', 10], ['aaa', 13.5]], got = {}, first = {}, trees = {}, road = {}, n = +(arg || 16); let ms = 0, worst = 0;
  for (let w = 0; w < n; w++) {
    const W = C.makeWorld(C.hashStr('world-' + w)), a = W.firstAirport(), h = a.hdg * Math.PI / 180, x = a.x - Math.sin(h) * (a.L / 2 + 4000), z = a.z + Math.cos(h) * (a.L / 2 + 4000);
    for (const [kind, km] of list) { const k = kind + ' ' + km; for (let t = 0; t < 5; t++) { const q = performance.now(), s = W.findSite(kind, x, z, h + t * 0.9, km * 1000, 'test' + t); const e = performance.now() - q; ms += e; worst = Math.max(worst, e); if (!s) continue; got[k] = (got[k] || 0) + 1; if (!t) first[k] = (first[k] || 0) + 1; if (s.road) road[k] = (road[k] || 0) + 1; for (const u of s.units) { check(W.H(u.x, u.z) > 1.5, k + ' unit in water'); check(kind === 'column' || W.padW(u.x, u.z) === 0, k + ' unit on an airport'); } const T = W.treesInCell(Math.floor(s.x / 1024), Math.floor(s.z / 1024)); let m = 0; for (let i = 0; i < T.length; i += 4) for (const u of s.units) if (Math.hypot(T[i] + Math.floor(s.x / 1024) * 1024 - u.x, T[i + 1] + Math.floor(s.z / 1024) * 1024 - u.z) < 5) m++; trees[k] = (trees[k] || 0) + m; break; } check(got[k] > w - 2 || w < 3, k + ' has no place in world ' + w); }
  }
  for (const [kind, km] of list) { const k = kind + ' ' + km; say(`${k} km: found in ${got[k] || 0} of ${n} worlds, ${first[k] || 0} at the first try${road[k] ? `, ${road[k]} on a road` : ''}, trees standing on targets ${trees[k]}`); } say(`search ${(ms / n / list.length).toFixed(0)} ms each, worst ${worst.toFixed(0)} ms (in the worker)`);
};

tests.fly = () => {                                      // work of the main thread along a fast flight, the worker beside it not counted
  for (const quality of (arg || 'medium,low').split(',')) {
    const G = make({ worker: true, quality }), { FS, THREE, W } = G, home = W.firstAirport(), cam = { x: home.x, y: W.H(home.x, home.z) + 600, z: home.z }, S = { v: { x: 210, y: 0, z: -210 }, p: cam }; G.look(cam, 900); const eye = new THREE.PerspectiveCamera(58, 1.78, 1, 30000), ms = [], fr = new THREE.Frustum(), m = new THREE.Matrix4(); let draws = 0, tris = 0, looks = 0, most = 0, mostT = 0;
    G.workers.forEach(w => { w.ms = 0; });
    for (let i = 0; i < 60 * 60; i++) {
      cam.x += S.v.x / 60; cam.z += S.v.z / 60; cam.y = Math.max(W.H(cam.x, cam.z), 0) + 600; if (Math.abs(cam.x - FS.origin.x) > 4096 || Math.abs(cam.z - FS.origin.z) > 4096) { FS.origin.x = Math.round(cam.x / 4096) * 4096; FS.origin.z = Math.round(cam.z / 4096) * 4096; }
      eye.position.set(cam.x - FS.origin.x, cam.y, cam.z - FS.origin.z); eye.lookAt(eye.position.x + 210, cam.y - 60, eye.position.z - 210); eye.updateMatrixWorld(); const t = performance.now(); FS.ground.update(cam, S, 1 / 60, eye); ms.push(performance.now() - t); G.pump(3);
      if (i % 60 === 0) { fr.setFromProjectionMatrix(m.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse)); FS.ground.state.group.updateMatrixWorld(true); let d = 0, n = 0; FS.ground.state.group.traverse(o => { if (!(o.isMesh || o.isPoints || o.isLineSegments) || !o.visible) return; if (o.frustumCulled && !fr.intersectsObject(o)) return; d++; if (o.isMesh) n += o.geometry.index.count / 3 * (o.isInstancedMesh ? o.count : 1); }); draws += d; tris += n; looks++; most = Math.max(most, d); mostT = Math.max(mostT, n); }
    }
    ms.sort((a, b) => a - b); say(`${quality}: 60 s at 300 m/s: ground.update half ${ms[1800].toFixed(2)}, 99% ${ms[3564].toFixed(2)}, worst ${ms.at(-1).toFixed(1)} ms; draws ${(draws / looks).toFixed(0)} (most ${most}), triangles ${Math.round(tris / looks / 1000)}k (most ${Math.round(mostT / 1000)}k); ground worker busy ${(G.workers.at(-1).ms / 600).toFixed(1)} %, terrain left out`);
  }
};

tests.draw = () => {
  const out = arg || '.', G = make({ worker: true, seed: process.argv[5] || 'b' }), { W } = G, home = W.firstAirport(), ci = Math.floor(home.x / 4096), cj = Math.floor(home.z / 4096); let town = null, site = null;
  for (let r = 0; r < 14 && !(town && site); r++) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) { const t = W.townAt(ci + i, cj + j), s = W.siteAt(ci + i, cj + j); if (!town && t && t.size === 2) town = t; if (!site && s && s.kind === 'long') site = s; }
  const shot = (name, at, turn, away, up, o) => { const y = Math.max(0, W.H(at.x, at.z)), eye = { x: at.x + Math.sin(turn) * away, y: 0, z: at.z + Math.cos(turn) * away }; eye.y = Math.max(y, W.H(eye.x, eye.z)) + up; G.look(eye, 900); say(name, G.draw(path.join(out, name + '.png'), eye, { x: at.x, y, z: at.z }, o), 'triangles', JSON.stringify(G.FS.ground.counts())); };
  if (town) { shot('ground-town', town, 0.6, 620, 190); shot('ground-6km', { x: town.x, z: town.z }, 0, 10, 6200, { fov: 52, far: 12000, w: 1100, h: 1100, trees: true }); } if (site) shot('ground-sam', site, 0.9, 260, 90);
};

(tests[what] || tests.plan)(); say(bad ? bad + ' problems' : 'no problems');
