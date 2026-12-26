// A hit on a large building breaks only that spot: node tools/bite.cjs . [folder for pictures]
const G = require('./world.cjs')(process.argv[2] || '.', {}), { FS, W } = G, R = FS.rubble, dir = process.argv[3], bad = [], check = (ok, t) => { console.log((ok ? 'ok   ' : 'BAD  ') + t); if (!ok) bad.push(t); };
const home = W.airportsNear(0, 0, 40000, [])[0], cam = { x: home.x, y: home.y + 300, z: home.z }, S0 = { v: { x: 0, y: 0, z: 0 }, p: cam }; G.look(cam, 500);
const st = FS.ground.state, best = {}; for (const c of st.cells.values()) if (!c.wait && c.mesh) for (let k = 0; k < c.parts.length / 9; k++) { const P = c.parts, o = k * 9, n = FS.C.PART[P[o + 7]][0], v = P[o + 4] * P[o + 5] * P[o + 6]; if (['flat', 'tower', 'hall', 'church'].includes(n) && (!best[n] || v > best[n].v)) best[n] = { n, v, c, k, x: P[o] + c.x0, z: P[o + 1] + c.z0, y: P[o + 2], rot: P[o + 3], w: P[o + 4], d: P[o + 5], h: P[o + 6] }; }
const run = s => { for (let t = 0; t < s; t += 1 / 60) FS.ground.update(cam, S0, 1 / 60, null); };
for (const b of Object.values(best)) {
  Object.assign(cam, { x: b.x + 120, y: b.y + 70, z: b.z + 90 }); run(0.1); const c = Math.cos(b.rot), s = Math.sin(b.rot), at = (u, v) => [b.x + u * c - v * s, b.z + u * s + v * c], up = b.h * 0.6, [hx, hz] = at(b.w / 2 + 3, 0);
  const inside = (u, y, v) => { const [x, z] = at(u, v), q = W.solidAt(x, b.y + y, z); return !!q; };
  const t0 = performance.now(); FS.ground.blast(hx, b.y + up, hz, 21, 62); const ms = performance.now() - t0, e = R.bitten.find(q => Math.abs(q.o.x - b.x) < 1 && Math.abs(q.o.z - b.z) < 1);
  console.log(`${b.n} ${b.w.toFixed(0)} x ${b.d.toFixed(0)} x ${b.h.toFixed(0)} m, crash at ${up.toFixed(0)} m: ${ms.toFixed(0)} ms, ${e ? `${e.left.length} of ${e.all} blocks stand` : 'all of it came down'}`);
  if (e) {
    check(!inside(b.w / 2 - 0.5, up, 0), 'open where it was hit'); check(inside(-b.w / 2 + 1, 2, b.d / 2 - 1), 'the far corner at the ground still stands'); check(R.live > 0, 'pieces fall');
    if (dir) { const D = b.w * 0.7 + b.h * 0.7 + 12, cap = n => G.draw(`${dir}/bite-${b.n}-${n}.png`, { x: b.x + (c * 0.9 - s * 0.45) * D, y: b.y + b.h * 0.7 + D * 0.62, z: b.z + (s * 0.9 + c * 0.45) * D }, { x: b.x, y: b.y + b.h * 0.5, z: b.z }, { w: 520, h: 420 }); run(0.8); cap('a'); run(9); cap('b'); }
    let n = 0; while (n++ < 14 && R.bitten.includes(e)) FS.ground.blast(hx - (n % 3) * c * b.w * 0.4, b.y + 4, hz - (n % 3) * s * b.w * 0.4, 25, 85); check(!R.bitten.includes(e), `comes down whole after ${n - 1} more hits`); run(1);
  }
}
check(best.tower || best.flat, 'found large buildings'); console.log(bad.length ? bad.length + ' problems' : 'no problems');
