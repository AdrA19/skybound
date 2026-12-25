// Do bombs land where the circle shows? node tools/bombs.cjs .   Dropped level, diving, climbing and banked, low and high, over real hills
const G = require('./world.cjs')(process.argv[2] || '.', { bare: true }), { FS, THREE } = G, C = FS.combat, W = G.W, g = { h: 0, nx: 0, ny: 1, nz: 0 };
C.flak = false; let seed = 7; const rnd = (a, b) => { seed = (seed * 16807) % 2147483647; return a + (b - a) * seed / 2147483647; };
const V = THREE.Vector3, E = [], hits = []; let last = null; const blast = FS.ground.blast; FS.ground.blast = (x, y, z, r, p) => { last = [x, y, z]; };
for (let n = 0; n < 60; n++) {
  const dive = [0, -0.35, -0.7, 0.25][n % 4], bank = n % 3 === 2 ? 0.7 : 0, head = rnd(0, 6.28), v = rnd(130, 290), x = rnd(-30000, 30000), z = rnd(-30000, 30000); W.ground(x, z, g);
  const p = new V(x, Math.max(g.h, 0) + rnd(dive < 0 ? 900 : 300, 3500), z), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(dive, head, bank, 'YXZ')), vel = new V(0, 0, -v).applyQuaternion(q);
  C.reset({ kind: 'jet', arcade: false, armed: true, quiet: true, plan: { load: [['bomb', 4, 'Mk 82 bomb', 227]], flares: 0 } }); C.use(null, null);
  const S = { p, v: vel, q, w: { x: 0, y: 0, z: 0 }, g: 1, agl: 500, onGround: false, spec: {}, crashed: '' }, step = d => { C.update(1 / 60, S, { gun: false, missile: d }, true); p.addScaledVector(vel, 1 / 60); };
  step(false); let c = null; const D = C.drop; step(true); c = C.drop && [C.drop.x, C.drop.y, C.drop.z]; if (!c) continue;
  last = null; let t = 0; for (; t < 60 && !last; t += 1 / 60) step(false); if (!last) continue;
  const miss = Math.hypot(last[0] - c[0], last[2] - c[2]); E.push(miss); if (miss > 12) hits.push(`drop ${n}: ${miss.toFixed(0)} m off, dive ${dive}, ${t.toFixed(1)} s`);
}
E.sort((a, b) => a - b); console.log(E.length, 'bombs: half within', E[E.length >> 1].toFixed(1), 'm, 9 of 10 within', E[Math.floor(E.length * 0.9)].toFixed(1), 'm, worst', E[E.length - 1].toFixed(1), 'm'); console.log(hits.slice(0, 5).join('\n'));
