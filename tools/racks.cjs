// Does anything under the wings poke through the plane, a neighbour or a wheel? node tools/racks.cjs .   All armed planes, with the real models
const fs = require('fs'), root = process.argv[2] || '.', G = require('./world.cjs')(root, { bare: true, models: true }), { FS, THREE } = G, bad = [], V = THREE.Vector3;
for (const name in FS.arms.PLANES) {
  if (process.argv[3] && !process.argv[3].split(',').includes(name)) continue;
  const P = FS.craft.create(G.scene, name), K = FS.flight.SPECS[name][0], A = FS.arms.PLANES[name], out = []; if (!P.racks.length) { console.log(name.padEnd(9), P.store ? 'bay' : 'nothing hung'); continue; }
  const list = A.load.flatMap(l => Array.from({ length: l[1] }, () => l)), v = new V(); let skin = 0, close = 9, gear = 9;
  P.racks.forEach((m, i) => {
    if (m.userData.own) return; const a = m.geometry.attributes.position, tip = list[i][4] === 'tip'; let deep = 0;
    for (let k = 0; k < a.count; k++) { v.fromBufferAttribute(a, k).multiply(m.scale).add(m.position); const u = FS.craft.under(P.d, v.x, v.z); if (u < 8 && !tip && v.y > u && (!P.d.high || v.y < P.d.high(v.x, v.z))) deep = Math.max(deep, v.y - u); } if (deep > 0.03) out.push(`${list[i][2]} ${i} is ${(deep * 100).toFixed(0)} cm inside the skin at x ${m.position.x.toFixed(2)}`); skin = Math.max(skin, deep);
    const h = FS.craft.reach(list[i][0], list[i][2], list[i][3]); P.racks.forEach((q, j) => { if (j <= i || q.userData.own) return; const g = Math.hypot(q.position.x - m.position.x, q.position.y - m.position.y) - h - FS.craft.reach(list[j][0], list[j][2], list[j][3]), z = Math.abs(q.position.z - m.position.z); if (z < 3 && g < close) close = g; if (z < 3 && g < -0.02) out.push(`${list[i][2]} touches ${list[j][2]} by ${(-g * 100).toFixed(0)} cm`); });
    if (K.WHEELS[1]) for (const w of K.WHEELS.slice(1)) { const g = Math.abs(m.position.x - w.x) - h - w.r * 0.4, z = Math.abs(m.position.z - w.z) - 1.4 - w.r; if (z < 0) { gear = Math.min(gear, g); if (g < 0 && m.position.y - h < w.y + w.r + 0.9) out.push(`${list[i][2]} in the wheel at x ${w.x.toFixed(2)}`); } }
  });
  let low = 9; P.racks.forEach((m, i) => m.userData.own || (low = Math.min(low, m.position.y - FS.craft.reach(list[i][0], list[i][2], list[i][3]) + K.GEAR_H))); if (low < 0.12) out.push(`only ${(low * 100).toFixed(0)} cm above the runway`);
  console.log(name.padEnd(9), P.racks.length, 'hung at', [...new Set(P.racks.map(m => Math.abs(m.position.x).toFixed(2)))].join(' '), `| skin ${(skin * 100).toFixed(0)} cm, neighbour ${close > 8 ? '-' : (close * 100).toFixed(0) + ' cm'}, ground ${(low * 100).toFixed(0)} cm`, out.length ? '| ' + [...new Set(out)].slice(0, 4).join('; ') : ''); bad.push(...out);
}
console.log(bad.length ? bad.length + ' PROBLEMS' : 'no problems');
