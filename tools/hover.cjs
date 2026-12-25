// F-35B: node tools/hover.cjs .   Slow down to a hover, hold it, step aside, turn, come down on the runway, climb out, back onto the wing; short take-off; both levels
const G = require('./world.cjs')(process.argv[2] || '.', { bare: true }), F = G.FS.flight, W = G.W, home = W.airportsNear(0, 0, 40000, [])[0], KT = 1.944, bad = [];
const check = (ok, t) => { if (!ok) bad.push(t); };
for (const arcade of [false, true]) {
  const S = F.create(W, { type: 'f35', arcade, airport: home, mode: 'runway' }), K = S.spec, I = { thr: 0, e: 0, a: 0, r: 0, trim: 0, flap: 0, gear: 1, brake: 0, nz: null, vtol: true, vf: 0, vs: 0, vy: 0, vr: 0 }, name = arcade ? 'arcade' : 'normal', run = (s, o, each) => { Object.assign(I, { vf: 0, vs: 0, vy: 0, vr: 0, brake: 0 }, o); for (let t = 0; t < s && !S.crashed; t += K.DT) { F.step(S, I, W); if (each) each(t); } }, now = () => Math.hypot(S.v.x, S.v.z);
  const say = t => console.log(name, t.padEnd(26), `${(now() * KT).toFixed(0)} kt, ${(S.agl - K.GEAR_H).toFixed(1)} m high, climb ${S.v.y.toFixed(2)} m/s, pitch ${S.pitch.toFixed(1)}, bank ${S.bank.toFixed(1)}, lift ${(S.lift * 100).toFixed(0)}%, hover ${S.hov.toFixed(2)} ${S.crashed}`);
  run(6, {}); say('doors open, standing'); check(S.load > 0 && now() < 0.5, 'does not stand still');
  run(9, { vy: 1 }); say('straight up'); check(S.agl > 25 && now() < 3, 'no vertical take-off');
  run(5, {}); const y = S.p.y; let worst = 0; run(15, {}, () => { worst = Math.max(worst, Math.abs(S.p.y - y)); }); say(`hold (off by ${worst.toFixed(2)} m)`); check(worst < 1.5, 'does not hold height');
  const x0 = S.p.x, z0 = S.p.z; run(5, { vs: 1 }); say('step right'); run(5, {}); const moved = Math.hypot(S.p.x - x0, S.p.z - z0); check(moved > 10 && now() < 1.5, 'side step ' + moved.toFixed(0));
  const h0 = S.hdg; run(4, { vr: 1 }); run(3, {}); const turned = (S.hdg - h0 + 360) % 360; say(`turned right ${turned.toFixed(0)}`); check(turned > 60 && turned < 180, 'turn ' + turned);
  run(4, { vf: 1 }); say('forward'); check(now() > 12, 'no speed'); run(9, { brake: 1 }); say('stop'); check(now() < 1.5, 'does not stop');
  let t = 0; run(60, { vy: -1 }, () => { if (S.load > 0) I.vy = 0; else t += K.DT; }); say(`down in ${t.toFixed(0)} s`); check(S.load > 0 && !S.crashed, 'no landing ' + S.crashed);
  run(8, { vy: 1 }); I.vtol = false; I.thr = 0.8; const low = { v: 1e9 }; run(35, {}, () => { I.nz = S.hov > 0 ? null : 1.02; low.v = Math.min(low.v, S.agl); }); say(`on the wing again, low ${low.v.toFixed(0)} m`); check(S.hov === 0 && now() > 80 && low.v > 15, 'transition');
  I.vtol = true; I.thr = 0.3; I.nz = 1; run(25, {}); while (!S.crashed && now() > 90) run(1, { vf: -1 }); run(55, { vf: -1 }, () => { if (S.jv <= 0.5) I.vf = 0; }); say('wing to hover'); check(!S.crashed && S.hov === 1 && now() < 6, 'decelerating ' + S.crashed);
}
{ const S = F.create(W, { type: 'f35', airport: home, mode: 'runway' }), K = S.spec, I = { thr: 0, e: 0, a: 0, r: 0, trim: 0, flap: 0, gear: 1, brake: 0, nz: null, vtol: true, vf: 0, vs: 0, vy: 0, vr: 0 }, x = S.p.x, z = S.p.z; for (let t = 0; t < 5; t += K.DT) F.step(S, I, W); I.vf = 1; let t = 0; for (; t < 30 && !S.crashed && S.agl < K.GEAR_H + 3; t += K.DT) { if (Math.hypot(S.v.x, S.v.z) > 35) I.vy = 1; F.step(S, I, W); } console.log('short take-off:', Math.hypot(S.p.x - x, S.p.z - z).toFixed(0), 'm,', t.toFixed(1), 's', S.crashed); check(!S.crashed && t < 29, 'short take-off'); }
console.log(bad.length ? 'PROBLEMS: ' + bad.join('; ') : 'no problems');
