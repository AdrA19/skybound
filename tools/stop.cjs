// Landing roll on a dry runway: node tools/stop.cjs . [plane,plane]   metres from touchdown to walking pace, with nothing, reverse thrust, brakes, both
const fs = require('fs'), G = require('./world.cjs')(process.argv[2] || '.', { bare: true }), F = G.FS.flight;
const home = (G.W.airportsNear(0, 0, 40000, []) || [])[0];
for (const type of (process.argv[3] || 'a320,b747,a380,c130,g650,f16').split(',')) {
  const out = [];
  for (const [name, rev, brake] of [['rolling', 0, 0], ['reverse', 1, 0], ['brakes', 0, 1], ['both', 1, 1]]) {
    const S = F.create(G.W, { type, airport: home, mode: 'runway' }), K = S.spec, v = (K.VR || 70) * 0.95, z0 = S.p.z, x0 = S.p.x;
    const f = { x: -2 * (S.q.x * S.q.z + S.q.w * S.q.y), z: -(1 - 2 * (S.q.x * S.q.x + S.q.y * S.q.y)) }; S.v.x = f.x * v; S.v.z = f.z * v; let t = 0;
    const input = { thr: 0, e: 0, a: 0, r: 0, trim: 0, flap: 2, gear: 1, brake, rev, nz: null };
    for (; t < 150 && Math.hypot(S.v.x, S.v.z) > 4 && !S.crashed; t += K.DT) F.step(S, input, G.W);
    out.push(`${name} ${Math.round(Math.hypot(S.p.x - x0, S.p.z - z0))} m${S.crashed ? ' ' + S.crashed : ''}`);
  }
  console.log(type.padEnd(6), out.join(' | '));
}
