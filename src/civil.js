// Small planes and airliners with real models (sources: vendor/models/CREDITS.txt). They keep their way of flying; wheels, propellers and seat move to where the model has them.
// q: measured on the model, metres from its nose and above the ground: n, m = nose (or tail) and main wheels, gx = half the track, rn, rm = tyre radius, c = centre, lo = belly, t = tail skin,
// H = top, tip, p = propellers [x, y, z, radius], eye = [x, height, from the nose], hn = height of a tail wheel when the plane is level
(function () {
  'use strict';
  const H = FS.hangar, D = FS.craft.D, F = FS.flight, SPECS = F.SPECS, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function place(k, q, len) {
    const d = D[k]; d.fit = q; if (q.p) d.props = q.p.flatMap(([x, y, z, r]) => (x ? [-1, 1] : [0]).map(s => [s * x, y - q.c, z + d.zn, r / 0.86]));
    d.eyeAt = [q.eye[0], q.eye[1] - q.c, q.eye[2] + d.zn]; return d;
  }
  function refit(k, name, len, q, o, base) {
    const K0 = base || SPECS[k][0], mz = K0.WHEELS[1].z, zn = mz - q.m, y = v => v - q.c, tw = q.hn !== undefined, d = D[k]; d.zn = zn; d.colors = d.colors || ['#ECEBE6', '#2C4A6B', '#2C4A6B', '#B98534']; place(k, q, len);
    const P = q.p ? q.p[0] : null, K = F.make(K0, Object.assign({ name }, o), [q.c, q.gx, q.n + zn, mz, q.rn, q.rm, len > 40 ? 0.3 : clamp(0.09 * Math.sqrt(len / 8), 0.08, 0.14), tw ? q.c - q.hn : undefined], {
      nose: [P && !P[0] ? y(P[1]) - P[3] * 0.95 : y(q.lo) + 0.25, zn + (P && !P[0] ? P[2] : 0.6)], tip: [q.tip[0], y(q.tip[1]), q.tip[2] + zn], low: P && P[0] ? [P[0], y(P[1]) - P[3] * 0.97, P[2] + zn] : q.low ? [q.low[0], y(q.low[1]), q.low[2] + zn] : [0, y(q.lo) - 0.04, 0],
      lowWhy: P && P[0] ? 'A propeller hit the ground' : q.low ? 'An engine hit the ground' : undefined, belly: y(q.lo) - 0.03, top: [y(q.eye[1]) + 0.35, q.eye[2] + zn], fin: [y(q.H), zn + len * 0.97], tail: [y(q.t), zn + len * (q.tz || 0.92)] });
    SPECS[k] = [K, F.arcade(K)];
  }
  // ---------- small planes ----------
  const own = SPECS.prop[0];
  H.small('prop', { name: 'Cessna 172', cab: 'twin', len: 8.3, span: 11, S: 16.2, kg: 1000, v: 62, cr: 1.6, ct: 1.1, sweep: 0, stab: 3.4, fh: 1.4, pr: 0.95, w: 0.6, nose: 0.34, high: true, colors: ['#ECEBE6', '#2C4A6B', '#2C4A6B', '#B98534'] });
  FS.cockpits.prop = Object.assign({}, FS.cockpits.beaver, { stick: undefined }, FS.cockpits.twin);
  refit('prop', 'Cessna 172', 8.8, { n: 1.13, m: 3.07, gx: 1, rn: 0.2, rm: 0.2, c: 1.2, lo: 0.55, t: 1.15, H: 3.29, tip: [5.5, 2.35, 3.25], p: [[0, 1.47, 0.29, 0.95]], eye: [-0.25, 1.9, 2.8] }, {}, own);
  refit('sport', 'SIAI-Marchetti SF.260', 7.2, { n: 0.96, m: 2.41, gx: 1.22, rn: 0.15, rm: 0.21, c: 1.25, lo: 0.73, t: 1.08, H: 2.89, tip: [4.18, 1.16, 2.32], p: [[0, 1.42, 0.29, 1]], eye: [0, 1.78, 2.85] }, { RETRACT: true, VGEAR: 60 });
  refit('twin', 'Cessna 421 Golden Eagle', 11.1, { n: 0.74, m: 4.15, gx: 2.19, rn: 0.24, rm: 0.3, c: 1.45, lo: 0.9, t: 1.6, H: 3.74, tip: [6.26, 1.54, 3.52], p: [[2.21, 1.35, 1.79, 0.94]], eye: [-0.3, 2.08, 3.4] }, { B: 12.5 });
  refit('sr22', 'Cirrus SR22', 8, { n: 0.79, m: 3.06, gx: 1.83, rn: 0.18, rm: 0.21, c: 1.3, lo: 0.55, t: 0.91, H: 2.74, tip: [5.84, 1.26, 3.28], p: [[0, 1.27, 0.38, 0.93]], eye: [-0.25, 1.77, 2.75] }, {});
  refit('caravan', 'Cessna 208 Caravan Amphibian', 12.7, { n: 0.27, m: 5.08, gx: 1.57, rn: 0.15, rm: 0.24, c: 2.5, lo: 1.2, t: 0.95, H: 5.97, tip: [7.94, 4.32, 4.98], p: [[0, 3.26, 0.39, 1.45]], eye: [-0.3, 3.82, 3.5] }, { HWING: 1.7 });
  refit('pc12', 'Pilatus PC-12', 14.6, { n: 2.54, m: 6.06, gx: 2.25, rn: 0.2, rm: 0.28, c: 1.7, lo: 0.72, t: 1.77, H: 4.06, tip: [8.11, 2.01, 6.54], p: [[0, 1.62, 0.47, 1.35]], eye: [-0.32, 2.2, 3.8] }, {});
  refit('extra', 'Extra 330SC', 6.85, { n: 6.46, m: 1.73, hn: 0.87, gx: 0.84, rn: 0.06, rm: 0.19, c: 1.25, lo: 0.7, t: 1.05, H: 2.58, tip: [3.75, 1.3, 2.3], p: [[0, 1.27, 0.38, 0.95]], eye: [0, 1.66, 3.55] }, { B: 7.5 });
  D.pc12.blades = 4;
  // ---------- airliners ----------
  const line = (k, o) => { H.liner(k, o); place(k, o.fit, o.len); };
  line('atr72', { name: 'ATR 72', len: 26.8, span: 27.05, r: 1.33, S: 61, kg: 20500, high: true, sweep: 1, cr: 2.6, ct: 1.6, tee: true, fh: 4.2, fc: 4.6, stab: 7.3, sc: 1.8, prop: [[0.298], 1.96, 142], colors: ['#E9EAE8', '#B9BEC0', '#2C4A6B', '#E39A35'], airline: 0,
    fit: { n: 1.67, m: 12.49, gx: 1.95, rn: 0.24, rm: 0.39, c: 2.1, lo: 0.6, t: 1.97, H: 7.58, tip: [13.52, 3.9, 12.85], p: [[4.03, 3.19, 9.06, 1.98]], eye: [-0.4, 2.55, 2.8] } });
  line('crj', { wl: true, name: 'Embraer ERJ 145', len: 29.2, span: 20.04, r: 1.14, S: 51.2, kg: 19000, sweep: 23, cr: 4.1, ct: 1.2, tee: true, fh: 3.3, fc: 4.2, stab: 7.5, sc: 2.1, tailEng: [0.72, 3.6], T: 72000, mach: 0.78, shift: 1.6, colors: ['#ECECE9', '#AEB4B8', '#2C4A6B', '#C2402F'], airline: 1,
    fit: { n: 2.2, m: 16.25, gx: 2, rn: 0.3, rm: 0.4, c: 2, lo: 0.94, t: 2.28, H: 6.56, tip: [10.02, 3.12, 18], eye: [-0.42, 3.12, 3.7], pair: true } });
  line('g650', { wl: true, name: 'Gulfstream G600', len: 28.9, span: 28.5, r: 1.4, S: 119, kg: 34000, sweep: 33, cr: 6.4, ct: 1.6, tee: true, fh: 4, fc: 5.4, stab: 10.6, sc: 2.7, tailEng: [0.82, 4.4], T: 140000, mach: 0.92, shift: 1.2, yoke: true, colors: ['#ECEBE6', '#B9BEC0', '#1F2A33', '#B98534'], airline: 0,
    fit: { n: 3.34, m: 16.04, gx: 2.15, rn: 0.27, rm: 0.44, c: 2.3, lo: 1.25, t: 3, H: 7.55, tip: [14.25, 3.48, 21.67], eye: [-0.4, 3.7, 3.4] } });
  refit('b747', 'Boeing 747-100', 68, { n: 7.27, m: 31.64, gx: 5.4, rn: 0.6, rm: 0.6, c: 5.8, lo: 2.5, t: 5, tz: 0.83, H: 19.88, tip: [29.8, 5.94, 44.6], low: [11.2, 1.9, 24], eye: [-0.55, 9.3, 5.4] }, { B: 59.6 });
})();
