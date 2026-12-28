// The library of planes. Each one is a line of real measurements (metres, kilograms, square metres, newtons; from memory, rounded).
// From these come the shape (an entry in FS.craft.D), the flight data (FS.flight.SPECS), the legs and the points that may hit something.
(function () {
  'use strict';
  const D = FS.craft.D, F = FS.flight, SPECS = F.SPECS, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), RAD = Math.PI / 180, G = 9.81, RHO = 1.225;
  const at = (rows, z, q) => { let i = 0; while (i < rows.length - 2 && rows[i + 1][0] < z) i++; const a = rows[i], b = rows[i + 1], k = clamp((z - a[0]) / (b[0] - a[0]), 0, 1); return a[q] + (b[q] - a[q]) * k; };
  const size = rows => ({ z0: rows[0][0], L: rows[rows.length - 1][0] - rows[0][0], W: Math.max(...rows.map(r => r[1])), B: -Math.min(...rows.map(r => r[2])), T: Math.max(...rows.map(r => r[3])) });
  // Wing from span, sweep and chords, placed so that its middle sits near the centre of gravity (shift = metres behind it)
  function wing(o, x0, y, shift, cuts, hinge) {
    const s = o.span / 2, t = o.ct / o.cr, sw = Math.tan(o.sweep * RAD), mac = 2 / 3 * o.cr * (1 + t + t * t) / (1 + t), ym = (s - x0) * (1 + 2 * t) / (3 * (1 + t)), le = shift - 0.35 * mac - ym * sw, th = o.th || 0.045, yt = y + (s - x0) * Math.tan((o.dih || 0) * RAD);
    const X = k => x0 + (s - x0) * k;
    return { a: [x0, y, le, le + o.cr, o.cr * th], b: [s, yt, le + (s - x0) * sw, le + (s - x0) * sw + o.ct, Math.max(0.04, o.ct * th * 0.9)], cuts: cuts.map(([a, b, k]) => [X(a), X(b), k]), hinge: hinge || 0.79 };
  }
  // Gives a straight wing more sections. kink = [share of the span, how much longer the chord is there than on the straight line]
  function kinked(w, kink) {
    const [q, more] = kink, x = w.a[0] + (w.b[0] - w.a[0]) * q, m = w.a.map((v, i) => v + (w.b[i] - v) * q); m[0] = x;
    const chord = m[3] - m[2]; m[3] = m[2] + chord * (1 + more); w.list = [w.a, m, w.b]; w.a[3] = Math.max(w.a[3], m[3] - (x - w.a[0]) * 0.08); return w;
  }
  // The wing of the Spitfire: chord follows an ellipse, the front edge bends less than the back
  function ellipse(w) {
    const s = w.b[0], c0 = w.a[3] - w.a[2], q0 = w.a[2] + c0 * 0.3; w.list = [];
    for (const k of [0, 0.25, 0.45, 0.62, 0.76, 0.87, 0.95, 1]) { const x = w.a[0] + (s - w.a[0]) * k, c = c0 * Math.sqrt(Math.max(0.018, 1 - Math.pow(x / (s * 1.004), 2.2))), y = w.a[1] + (w.b[1] - w.a[1]) * k; w.list.push([x, y, q0 - c * 0.3, q0 + c * 0.7, Math.max(0.03, c * 0.115)]); }
    w.a = w.list[0]; w.b = w.list[w.list.length - 1]; return w;
  }
  // The same slope of the lift curve that the first planes use, from aspect ratio and sweep
  const slope = (ar, sweep) => { const t = Math.tan(sweep * RAD); return 2 * Math.PI * ar / (2 + Math.sqrt(4 + ar * ar * (1 + t * t))); };
  const finTop = f => f.y + f.b[0] * Math.cos(f.cant * RAD);

  // ---------- jet fighters ----------
  // like: whose body lines to start from. in: whose intakes ('f16' chin, 'typhoon' belly, 'f15' boxes, 'f22' cheeks, 'none').
  function fighter(key, o) {
    const base = D[o.like || (o.two ? 'f15' : 'f16')], n = size(base.body), k = o.len / (n.L + 0.9), L = o.len * 0.955, Q = o.fit, mq = Q ? 0.045 * o.len : 0, zn = Q ? mq - Q.m : -0.6 * o.len, W = o.w || n.W * k, kb = (o.deep || 1) * k, ez0 = base.eye[2], ez = zn + (o.eyeT || (ez0 - n.z0) / n.L) * L;
    const body = base.body.map(([z, w, b, t, e]) => [zn + (z - n.z0) / n.L * L, w * W / n.W, b * kb, t * kb, o.facet || e]), ze = zn + L;
    if (o.open) { body[0] = [zn, o.open, -o.open, o.open, 2]; body[1] = [zn + 0.5, o.open * 1.12, -o.open * 1.12, o.open * 1.12, 2]; body[2] = [zn + 1.4, Math.max(body[2][1], o.open * 1.18), -o.open * 1.2, Math.max(body[2][3], o.open * 1.15), 2]; }
    if (o.blunt) { const b = o.blunt; body[0] = [zn, b * 0.5, -b * 0.7, b * 0.3, 2]; body[1] = [zn + 0.22, b, -b * 1.25, b * 0.75, 2]; body[2] = [zn + 0.8, b * 1.3, -b * 1.55, b * 1.1, 2]; for (let i = 3; i < body.length && body[i][0] < zn + 0.8; i++) body[i][0] = zn + 0.8 + i * 0.05; for (let i = 3; i < 6; i++) { body[i][1] = Math.max(body[i][1], b * 1.32); body[i][3] = Math.max(body[i][3], b * 1.12); body[i][2] = Math.min(body[i][2], -b * 1.5); } }
    const lift = at(body, ez, 3) - at(base.body, ez0, 3), cs = o.cs || 1;
    const canopy = base.canopy.map(([z, w, b, t, e]) => [ez + (z - ez0) * cs, w, b + lift, t + lift, e]), eye = [0, base.eye[1] + lift, ez];
    const ducts = []; if (o.in !== 'none') { const src = D[o.in || (o.two ? 'f15' : 'f16')], m = size(src.body), q = o.inSize || 1; for (const u of src.ducts) ducts.push({ x: u.x ? (o.inX || u.x * W / m.W) : 0, st: u.st.map(([z, w, b, t, e]) => [ez + (z - src.eye[2]) * k * (o.inLen || 1) + (o.inZ || 0), w * k * q, b * k * (u.x ? q : 1) + (o.inY || 0), t * k * (u.x ? q : 1) + (o.inY || 0), o.inE || e]) }); }
    const x0 = o.x0 || W * (o.two ? 0.92 : 0.7), wg = wing(o, x0, o.wy || 0, 0.9 * k + (o.shift || 0), o.delta ? [[0.12, 0.5, 'b'], [0.52, 0.9, 'b']] : [[0.12, 0.58, 'b'], [0.6, 0.92, 'a']], o.delta ? 0.87 : 0.79), s = o.span / 2;
    const flats = [];
    if (o.lerx) flats.push([[W * 0.6, 0.05, ez + 0.3, wg.a[2] + 1.6, 0.05], [x0 + 0.1, 0.03, wg.a[2] - 1.7 * k, wg.a[2] + 1.5, 0.08], [x0 + 0.42 * k, 0.01, wg.a[2] - 0.25, wg.a[2] + 1.2, 0.08]]);
    if (o.two || o.shelf) flats.push([[W * 0.8, -0.05, ze - 3.2 * k, ze + 0.5 * k, 0.26], [W * 1.18, -0.05, ze - 2.3 * k, ze + 0.35 * k, 0.14]]);
    const fh = o.fh || 2.6 * k, fc = o.fc || 1, fy = at(body, ze - 1.6 * k, 3) * 0.6, two = o.tails === 2, fz = o.finZ || 0;
    const fin = { x: two ? o.finX || W * 1.05 : 0, y: two ? (o.finY ?? 0.2 * k) : fy, cant: o.cant || 0, a: [0, ze - 3.1 * k * fc + fz, ze - 0.05 * k + fz, 0.17 * k], b: [fh, ze - 0.95 * k + fz, ze + 0.4 * k * Math.min(1, fc) + fz, 0.05], rud: [fh * 0.18, fh * 0.8, 0.72] };
    const d = D[key] = { body, radome: zn + (o.open ? 0.55 : 0.13 * L), mouth: 0.9, ducts, canopy, eye, flats, wing: wg, fins: [fin], jets: [], racks: [], look: o.look || ['#6E787E', '#8F999D', '#626B71', '#B98534'], cabin: 'fighter' };
    if (o.open) d.cone = [zn, o.open];
    if (!o.delta) { const ks = (o.stab || o.span * 0.6) / 2, sx = Math.min(W * 0.95, ks * 0.4), sy = o.stabY || -0.05; d.stab = { a: [sx, sy, ze - 1.75 * k, ze + 0.35 * k, 0.1 * k], b: [ks, sy - 0.05, ze - 0.35 * k, ze + 0.65 * k, 0.04], pivot: ze - 0.35 * k }; }
    if (o.canard) { const z = ez + 0.75; d.canard = { a: [at(body, z, 1) * 0.85, at(body, z, 3) * 0.55, z, z + 1.35 * k, 0.08], b: [o.canard / 2, at(body, z, 3) * 0.55 - 0.05, z + 0.95 * k, z + 1.55 * k, 0.03], pivot: z + 0.8 * k }; }
    if (o.pods) { d.pods = [o.pods]; delete d.jets; } else for (const x of o.two ? [-o.sep, o.sep] : [0]) d.jets.push([x, o.jy || 0, ze - 0.05 + (o.jz || 0), o.nr]);
    if (Q) { d.fit = Q; d.zn = zn; d.jets = Q.j.flatMap(([x, y, z, r]) => (x ? [-x, x] : [0]).map(q => [q, y - Q.c, z + zn, r])); if (Q.eye) d.eyeAt = [0, Q.eye[0] - Q.c, Q.eye[1] + zn]; }
    if (o.nacelle) { d.ducts.push({ x: o.sep, st: o.nacelle }); }
    if (o.racks) for (const q of [0.82, 0.56, 0.32].slice(3 - o.racks)) { const x = x0 + (s - x0) * q, f = q; d.racks.push([x, (o.wy || 0) - 0.45, wg.a[2] + (wg.b[2] - wg.a[2]) * f + 1.1 * k + 0.4]); }
    if (o.tanks) d.tanks = o.tanks; if (o.guns) d.guns = o.guns;
    // flight data
    const gx = Q ? Q.gx : o.gx || Math.max(1.05, W * 0.95), belly = Q ? Q.lo - Q.c : Math.min(...body.map(r => r[2]), ...ducts.flatMap(u => u.st.map(r => r[2]))), h = Q ? Q.c : -belly + (o.legs || 0.8), mz = 0.045 * o.len, nz = Q ? Q.n + zn : Math.max(ez + 0.9, -0.27 * o.len), tail = Q ? [Q.t - Q.c, zn + 0.92 * o.len] : [at(body, ze - 0.4, 2), ze + 0.5];
    const ar = o.span * o.span / o.S, CLA = clamp(1.42 * slope(ar, o.sweep), 2.6, 5.2), CL0 = 0.1, AMAX = o.amax || (o.delta ? 0.48 : 0.42), W0 = o.kg * G, CD0 = o.cd || 0.02, T = o.ab || o.mil, ROT = clamp(Math.atan2(h - 0.13 + tail[0], tail[1] - mz) - 0.05, 0.09, 0.2);
    // The drag of the sound barrier is set so that the plane reaches its real top speed at 11 km
    const m = o.mach, sig = Math.exp(-11 / 9.6), push = T * Math.pow(sig, 0.7) * (1 + 0.5 * m * (1 - sig)), q11 = 0.5 * RHO * sig * (295 * m) ** 2, late = 1 - 0.35 * clamp((m - 1.2) / 0.8, 0, 1), WD = clamp((push / (q11 * o.S) - CD0) / late, 0.004, 0.06);
    const Vs1 = Math.sqrt(2 * W0 / (RHO * o.S * (CL0 + CLA * AMAX * 0.92)));
    const spec = F.make(F.JET, {
      name: o.name, M: o.kg, S: o.S, B: o.span, C: o.S / o.span, IX: 7.9 * o.kg * (o.len / 15) ** 2, IY: 8.9 * o.kg * (o.len / 15) ** 2, IZ: 1.37 * o.kg * (o.span / 9.5) ** 2 + 2000, TMIL: o.mil, TAB: o.ab || 0, KI: 1 / (Math.PI * 0.7 * ar), CD0, CL0, CLA, AMAX, ST: [AMAX + 0.04, AMAX + 0.22, 0.3, 0.5],
      GMAX: o.g || 9, PMAX: o.roll || 3.8, WM: m < 1 ? [Math.max(0.5, m - 0.06), m + 0.12] : [0.92, 1.15], WD: m < 1 ? 0.05 : WD, VCTL: Vs1 * 1.15, ROT, Vs0: Vs1 * 0.92, Vs1, Vno: 400, Vne: o.vne || 450, VBREAK: o.vbreak || (o.vne || 450) + 90, VFINAL: Math.sqrt(2 * W0 / (RHO * o.S * (CL0 + 0.3 + CLA * 0.13))), VR: Math.sqrt(2 * W0 / (RHO * o.S * (CL0 + CLA * ROT))) * 0.96, VAIR: m < 1 ? 150 : 220, CAM: [7 + o.len * 0.8, 1.2 + o.len * 0.15],
    }, [h, gx, nz, mz, Q ? Q.rn : 0.26 * k, Q ? Q.rm : 0.4 * k, o.len > 28 ? 0.26 : 0.13], { nose: [Math.max(body[1][2] - 0.1, Q ? 0.5 - h : -9), zn + 0.5], tip: Q ? [Q.tip[0], Q.tip[1] - Q.c, Q.tip[2] + zn] : [s, wg.b[1], (wg.b[2] + wg.b[3]) / 2], low: [0, belly - 0.05, -0.1 * o.len], top: [canopy[3][3], ez], fin: [Q ? Q.H - Q.c : finTop(fin), ze], tail });
    if (!o.ab) spec.TAB = 0; if (o.cobra) spec.COBRA = o.cobra; if (o.ram) spec.RAM = o.ram; if (o.fan) spec.FAN = true; if (o.shell) spec.SHELL = o.shell;
    SPECS[key] = [spec, F.arcade(spec)];
  }

  // ---------- airliners and other big planes ----------
  // eng: list of [place along the half span, radius, length]; tailEng: [radius, length]; prop: [places, propeller radius, power as top speed in m/s]
  const NOSE = [[0, 0.025, -0.38, -0.31], [0.2, 0.28, -0.6, -0.05], [0.6, 0.53, -0.8, 0.28], [1.2, 0.78, -0.94, 0.65], [1.9, 0.95, -1.0, 0.94], [2.8, 1, -1.03, 1.03]], TAIL = [[0, 1, -1.02, 1.03], [0.42, 0.82, -0.58, 1.01], [0.67, 0.555, -0.1, 0.93], [0.88, 0.28, 0.3, 0.81], [1, 0.1, 0.5, 0.69]];
  function liner(key, o) {
    const r = o.r, up = o.up || 1, dn = o.dn || 1, Q = o.fit, tw = Q && Q.n > Q.m, mq = tw ? -0.08 * o.len : 0.03 * o.len, zn = Q ? mq - Q.m : -0.47 * o.len, ze = zn + o.len, tl = (o.tail || 6) * r, sharp = o.sharp || 1, body = [];
    for (const [z, w, b, t] of NOSE) body.push([zn + z * r * sharp, w * r, b * r * dn, t * r * (z < 1 ? 1 : up), 2]);
    const z1 = zn + 2.8 * r * sharp, z2 = ze - tl; for (const q of [0.25, 0.5, 0.75]) body.push([z1 + (z2 - z1) * q, r, -1.03 * r * dn, 1.03 * r * up, 2]);
    for (const [z, w, b, t] of TAIL) body.push([z2 + z * tl, w * r, b * r * dn, t * r * up, 2]);
    const high = o.high, wy = high ? r * 0.88 * up : -r * 0.62 * dn, wg = wing(Object.assign({ th: 0.12, dih: high ? -1 : 5.5 }, o), high ? r * 0.3 : r * 0.78, wy, o.shift || 0, o.delta ? [[0.1, 0.5, 'b'], [0.52, 0.9, 'b']] : [[0.08, 0.64, 'f'], [0.66, 0.92, 'a']], o.delta ? 0.88 : 0.78), s = o.span / 2; if (!high && !o.delta) kinked(wg, [0.31, o.kink || 0.2]);
    const fh = o.fh, k = o.len / 37.5, fc = o.fc || 6.2 * k, fin = { x: 0, y: r * 0.75 * up, cant: 0, a: [0, ze - fc - 1.6 * k, ze - 1.4 * k, 0.09 * fc], b: [fh, ze - fc * 0.36, ze + (o.tee ? 0.6 * k : -0.4 * k), 0.03 * fc], rud: [fh * 0.1, fh * (o.tee ? 0.86 : 0.92), 0.72] };
    const sk = o.stab / 2, sc = o.sc || 3.6 * k, sz = o.tee ? ze - 0.33 * fc : ze - sc - 1.7 * k, sy = o.tee ? fin.y + fh : r * 0.48;
    const stab = { a: [o.tee ? 0.05 : r * 0.25, sy, sz, sz + sc, sc * 0.09], b: [sk, sy + (o.tee ? 0 : sk * 0.09), sz + sk * 0.5, sz + sk * 0.5 + sc * 0.42, sc * 0.035], pivot: sz + sc * 0.6 };
    const wy2 = x => wy + (x - wg.a[0]) / (s - wg.a[0]) * (wg.b[1] - wy), le = x => wg.a[2] + (x - wg.a[0]) / (s - wg.a[0]) * (wg.b[2] - wg.a[2]);
    const d = D[key] = { skin: 'liner', body, ducts: high ? [] : [{ x: 0, st: [[-3.2 * r, r * 0.15, -1.06 * r * dn, -0.75 * r * dn, 3], [-2 * r, r, -1.12 * r * dn, -0.5 * r * dn, 3], [1.3 * r, r, -1.12 * r * dn, -0.5 * r * dn, 3], [2.6 * r, r * 0.15, -1.05 * r * dn, -0.75 * r * dn, 3]] }], flats: [], wing: wg, fins: [fin], colors: o.colors, airline: o.airline || 0, cabin: 'liner', yoke: o.yoke, plainTips: !o.wl, delta: !!o.delta,
      eye: [-Math.min(0.6, r * 0.28), 0.47 * r * (up > 1 ? 1 : up), zn + 1.52 * r * sharp + (o.eyeZ || 0)], glassBand: [0.33 * r, 0.6 * r, zn + 1.6 * r * sharp], doors: [zn + 2.3 * r * sharp, z2 + 0.4 * r, -0.05 * r] };
    d.stab = o.delta ? undefined : stab; if (!d.stab) delete d.stab;
    if (!o.cargo) d.windows = [zn + 2.8 * r * sharp, z2 + tl * 0.18, Math.max(0.5, r * 0.18), r * 0.2].concat(o.decks ? [[zn + 3.2 * r, z2 - r, r * 0.78]] : []);
    if (o.eng) d.pods = o.eng.map(([q, er, l]) => { const x = q * s; return [x, wy2(x) - er * 1.12 - (o.under || 0), le(x) - l * 0.72 + (o.back || 0), l, er]; });
    if (o.tailEng) { const [er, l] = o.tailEng; d.pods = [[r * 0.92 + er * 1.05, r * 0.42, z2 + tl * 0.05, l, er, 'tail']]; }
    if (o.prop) { const [qs, pr] = o.prop; d.props = []; for (const q of qs) for (const m of [-1, 1]) { const x = q * s; d.props.push([m * x, wy2(x) - 0.12 * r, le(x) - pr * 1.15, pr / 0.86]); if (m > 0) { const nr = pr * 0.24, z = le(x) - pr * 1.1, y = wy2(x) - 0.12 * r; d.ducts.push({ x, st: [[z, nr * 0.75, y - nr * 0.8, y + nr * 0.7, 2.4], [z + 0.5, nr, y - nr * 1.25, y + nr, 2.6], [z + pr * 1.4, nr * 1.05, y - nr * 1.3, y + nr, 2.6], [z + pr * 2.6, nr * 0.3, y - nr * 0.3, y + nr * 0.4, 2.2]] }); } } d.blades = o.blades || 6; }
    const low = d.pods && !o.tailEng ? Math.min(...d.pods.map(p => p[1] - p[4])) : -1.03 * r * dn, belly = Q ? Q.lo - Q.c : -1.12 * r * dn, h = Q ? Q.c : Math.max(-low + (high ? 0.75 : 0.65 + 0.25 * k), -belly + (o.legs || 0.9)), xs = clamp(0.24 * Math.sqrt(k), 0.12, 0.34), mz = Q ? mq : o.mz || 0.028 * o.len, nz = Q ? Q.n + zn : zn + 2.6 * r * sharp, tail = Q ? [Q.t - Q.c + (tw ? 0.3 : 0), zn + 0.92 * o.len] : [at(body, z2 + tl * 0.35, 2), z2 + tl * 0.35]; if (Q) { d.fit = Q; d.zn = zn; }
    const ar = o.span * o.span / o.S, CLA = o.cla || clamp(1.1 * slope(ar, o.sweep), 2.6, 5.6), CL0 = o.delta ? 0.05 : 0.3, W0 = o.kg * G, FL = o.delta ? [0, 0.05, 0.1] : o.prop ? [0, 0.6, 1.2] : [0, 0.5, 0.95], AMAX = o.delta ? 0.33 : 0.2, ROT = clamp(Math.atan2(h - xs + tail[0], tail[1] - mz) - 0.03, 0.09, o.delta ? 0.24 : 0.2), f1 = FL[1];
    const Vs1 = Math.sqrt(2 * W0 / (RHO * o.S * (CL0 + CLA * AMAX))), fast = o.prop ? o.prop[2] * 1.12 : Math.min(192, 340 * o.mach * 0.68), CD0 = o.cd || (o.prop ? 0.027 : o.len > 55 ? 0.0132 : 0.0162), KI = 1 / (Math.PI * 0.8 * ar);
    const g = {
      name: o.name, M: o.kg, S: o.S, B: o.span, C: o.S / o.span, IX: 0.04 * o.kg * o.len * o.len, IY: 0.057 * o.kg * o.len * o.len, IZ: 0.0237 * o.kg * o.span * o.span, KI, CD0, CL0, CLA, FL, AMAX, ST: [AMAX + 0.05, AMAX + 0.18, 0.22, 0.34], ROT, KIND: 'jet', PMAX: clamp(9.5 / o.span, 0.18, 0.6), WMAX: clamp(5.5 / o.len, 0.1, 0.2),
      Vs0: Vs1 * 0.8, Vs1, VCTL: Vs1 * 0.86, VR: 0.97 * Math.sqrt(2 * W0 / (RHO * o.S * (CL0 + f1 + CLA * ROT))), VFINAL: Math.sqrt(2 * W0 / (RHO * o.S * (CL0 + FL[2] + CLA * (o.delta ? 0.21 : 0.045)))), Vno: fast * 0.92, Vne: fast, VBREAK: fast * 1.6, VAIR: Math.min(140, fast * 0.78), VGEAR: Math.min(115, Vs1 * 1.55), Vfe: Math.min(120, Vs1 * 1.6), CAM: [6 + Math.max(o.len, o.span) * 1.12, 1 + o.len * 0.21],
    };
    if (o.prop) { const V = o.prop[2], CL = 2 * W0 / (RHO * V * V * o.S), Dg = 0.5 * RHO * V * V * o.S * (CD0 + KI * CL * CL); Object.assign(g, { jet: false, TS: Dg / 0.49, VZ: 1.3 * V, TMIL: Dg, SPOOL: [0.35, 0.7], DISC: o.prop[0].length * 2 * 3.14 * o.prop[1] ** 2, IDLE: 0.05 }); }
    else { g.TMIL = o.T; if (o.ab) Object.assign(g, { TAB: o.ab, SPOOL: [0.15, 0.35] }); g.WM = o.mach > 1 ? [0.95, 1.2] : [o.mach - 0.03, o.mach + 0.08]; if (o.mach > 1) { const sig = Math.exp(-11 / 9.6); g.WD = clamp((o.ab * Math.pow(sig, 0.7) * (1 + 0.5 * o.mach * (1 - sig)) / (0.5 * RHO * sig * (295 * o.mach) ** 2 * o.S) - CD0) / 0.65, 0.004, 0.05); g.Vno = 260; g.Vne = 280; g.VBREAK = 420; } }
    const rn = clamp(0.3 * Math.sqrt(k) + 0.08, 0.3, 0.62), rm = clamp(0.5 * Math.sqrt(k) + 0.08, 0.42, 0.68), gx = Q ? Q.gx : o.gx || (high ? r * 1.0 : r * 1.55 + 0.6 * k), spec = F.make(F.LINER, g, [h, gx, nz, mz, Q ? Q.rn : rn, Q ? Q.rm : rm, xs, tw ? Q.hn : undefined],
      { nose: [body[1][2], zn + 0.5], tip: [s, wg.b[1], (wg.b[2] + wg.b[3]) / 2], low: d.pods && !o.tailEng ? [d.pods[0][0], low - 0.02, d.pods[0][2] + 1] : [0, belly - 0.05, 0], lowWhy: d.pods && !o.tailEng ? 'An engine hit the ground' : undefined, belly: belly - 0.03, top: [1.1 * r * up, zn + 4 * r], fin: [finTop(fin), ze - 1], tail });
    if (o.kg > 150000) d.bogie = true; SPECS[key] = [spec, F.arcade(spec)];
  }

  // ---------- small planes and warbirds ----------
  // v: top speed near the ground in m/s; the propeller's pull follows from it. tw: tail wheel. cab: 'sport' bubble canopy | 'twin' closed cabin
  function small(key, o) {
    const base = D[o.cab], n = size(base.body), k = o.len / n.L, zn = -(o.nose || 0.36) * o.len, W = o.w || n.W * k, kh = o.tall || k, body = base.body.map(([z, w, b, t, e]) => [zn + (z - n.z0) * k * (o.boom ? 0.54 : 1), w * W / n.W, b * kh, t * kh, e]), ze = zn + o.len, bubble = o.cab === 'sport';
    const ez = zn + (o.eyeT ? o.eyeT * o.len : (base.eye[2] - n.z0) * k), lift = at(body, ez, 3) - at(base.body, base.eye[2], 3), two = !!o.px, pr = o.pr, s = o.span / 2;
    const d = D[key] = { skin: 'light', body, colors: o.colors, flats: [], ducts: [], cabin: o.war || o.dials ? 'war' : bubble ? 'sport' : 'twin', eye: bubble ? [0, base.eye[1] + lift, ez] : [-0.25, at(body, ez, 3) - 0.38, ez] };
    if (bubble) d.canopy = base.canopy.map(([z, w, b, t, e]) => [ez + (z - base.eye[2]) * (o.cs || 1), w, b + lift, t + lift, e]);
    else { const top = at(body, ez, 3); d.windows = [ez + 0.35, zn + (o.cabEnd || 0.62) * o.len, 0.62, top - 0.6]; let z = ez; while (z > zn && at(body, z, 3) > top - 0.45) z -= 0.04; d.glassBand = [top - 0.47, top - 0.13, ez + 0.12]; }
    if (bubble && two) body.unshift([zn - 0.95, 0.04, body[0][2] * 0.2 + body[0][3] * 0.4, body[0][3] * 0.6, 2], [zn - 0.6, body[0][1] * 0.6, body[0][2] * 0.65, body[0][3] * 0.85, 2]);           // no propeller there: a pointed nose
    if (o.war && !two) { const c = (body[0][2] + body[0][3]) / 2, q = pr * 0.2; body[0] = [zn, q, c - q, c + q, 2]; body[1] = [zn + 0.35, q * 1.35, c - q * 1.45, c + q * 1.3, 2.1]; }          // cowling that closes round the spinner
    const wy = o.high ? at(body, 0, 3) * 0.97 : at(body, 0, 2) * 0.78; d.wing = wing(Object.assign({ th: 0.13, dih: o.high ? 1.2 : 5 }, o), o.high ? 0.12 : Math.max(0.35, W * 0.72), wy, o.shift || 0.12, [[0.08, 0.52, 'f'], [0.54, 0.92, 'a']], 0.76); if (o.ellipse) ellipse(d.wing);
    const fh = o.fh, fc = o.fc || 0.17 * o.len, sc = o.sc || 0.125 * o.len, fy = o.boom ? 0.25 : at(body, ze - 0.4, 3) * 0.6; d.fins = [{ x: o.boom || 0, y: fy, cant: 0, a: [0, ze - fc * 1.15, ze - 0.02 * o.len, fc * 0.1], b: [fh, ze - fc * 0.48, ze + 0.02 * o.len, fc * 0.045], rud: [fh * 0.1, fh * 0.9, 0.6] }];
    const sy = o.tee ? fy + fh : fy * 0.6 + 0.05, sz = o.tee ? ze - fc * 0.5 : ze - sc - 0.03 * o.len, sk = o.stab / 2; d.stab = { a: [0.05, sy, sz, sz + sc, sc * 0.09], b: [sk, sy, sz + sc * 0.28, sz + sc * 0.95, sc * 0.05], pivot: sz + sc * 0.62 };
    if (two) {
      const y = wy + 0.12, m = o.boom ? 1.15 : 1; d.props = [[-o.px, y, d.wing.a[2] - pr * (o.boom ? 1.5 : 1.0), pr / 0.86], [o.px, y, d.wing.a[2] - pr * (o.boom ? 1.5 : 1.0), pr / 0.86]]; const z = d.props[1][2] + 0.06, e = pr * 0.34 * m;
      d.ducts.push({ x: o.px, st: o.boom ? [[z, e * 0.85, y - e, y + e * 0.8, 2.3], [z + 0.6, e, y - e * 1.35, y + e, 2.5], [z + 2.4, e, y - e * 1.1, y + e, 2.4], [z + 4.6, e * 0.6, y - e * 0.55, y + e * 0.6, 2.2], [ze - 0.2, e * 0.32, fy + 0.02, fy + e * 0.6, 2.1], [ze + 0.35, 0.06, fy + 0.15, fy + 0.3, 2]] : [[z, e * 0.85, y - e, y + e * 0.7, 2.4], [z + 0.3, e, y - e * 1.3, y + e, 2.6], [z + 1.6, e, y - e * 1.2, y + e * 0.9, 2.5], [z + 3.4, e * 0.25, y - e * 0.4, y + e * 0.3, 2.1]] });
    } else d.props = [[0, (body[0][2] + body[0][3]) / 2, zn - 0.05, pr / 0.86]];
    if (o.war) {
      const W2 = d.wing, le = x => W2.a[2] + (W2.b[2] - W2.a[2]) * (x - W2.a[0]) / (s - W2.a[0]), yw = x => W2.a[1] + (W2.b[1] - W2.a[1]) * (x - W2.a[0]) / (s - W2.a[0]);
      d.bars = o.bars || [-0.25, 0.25]; d.guns = two ? [[0.14, 0.02, zn - 0.75, 0.5, 0.022], [0, -0.1, zn - 0.8, 0.55, 0.03]] : (o.gunsAt || [0.38, 0.46]).map(q => [q * s, yw(q * s), le(q * s) + (o.ellipse ? 0.1 : 0), 0.42, 0.024]);
      if (!two) d.stacks = [zn + 0.75, 6, 0.17, body[0][3] * 0.75 + 0.06]; if (o.scoops) d.scoops = o.scoops; if (o.tanks) d.tanks = o.tanks;
    }
    d.blades = o.blades || 3; if (o.strut) d.struts = [[W * 0.9, at(body, 0.1, 2) * 0.75, 0.1], o.strut * s]; if (o.boom) d.stab.a[0] = 0.02;
    // flight data
    const W0 = o.kg * G, ar = o.span * o.span / o.S, CD0 = o.cd || 0.026, KI = 1 / (Math.PI * 0.78 * ar), CL1 = 1.5, Vs1 = Math.sqrt(2 * W0 / (RHO * o.S * CL1)), CLv = 2 * W0 / (RHO * o.v * o.v * o.S), Dg = 0.5 * RHO * o.v * o.v * o.S * (CD0 + KI * CLv * CLv);
    const py = d.props[0][1], h = -py + pr + (o.clear || 0.3), tw = o.tw, gx = o.gx || (o.high ? W * 0.9 + 0.75 : Math.max(1.2, o.span * 0.14)), mz = tw ? -0.085 * o.len : 0.045 * o.len, nz = tw ? ze - 0.75 : (o.boom ? zn + 0.1 : two ? zn + 0.24 * o.len : zn + 0.17 * o.len), ht = tw ? -at(body, nz, 2) + 0.42 + (o.tailUp || 0) : h, belly = Math.min(...body.map(r => r[2]));
    const spec = F.make(F.PROP, {
      name: o.name, M: o.kg, S: o.S, B: o.span, C: o.S / o.span, IX: o.kg * (0.171 * o.len) ** 2, IY: o.kg * (0.207 * o.len) ** 2, IZ: o.kg * ((two ? 0.128 : 0.103) * o.span) ** 2, TS: Dg / 0.49, VZ: 1.3 * o.v, DISC: d.props.length * 2.2 * pr * pr, CD0, KI, CLB: o.high ? 0.085 : 0.055, CLDA: clamp(0.47 * (o.rr || 1.2) * o.span / (2 * o.v * 0.7), 0.03, 0.2), HWING: wy,
      SPOOL: o.turbo ? [0.5, 0.9] : [1.2, 1.2], RETRACT: !!o.up, Vs0: Vs1 * 0.86, Vs1, Vfe: Vs1 * 1.75, Vno: o.v * 1.05, Vne: o.v * 1.35, VBREAK: o.v * 1.7, VFINAL: Vs1 * 1.38, FLAP_FINAL: 1, VAIR: o.v * 0.82, VGEAR: Vs1 * 2.1, VR: Vs1 * 1.14, VE: Vs1 * 1.67, HAIR: o.war ? 1500 : 600, CAM: [4.5 + o.len * 0.95, 1 + o.len * 0.18], MU_BRAKE: tw ? 0.2 : 0.45, fighter: !!o.war, KIND: o.war ? 'war' : 'prop',
    }, [h, gx, nz, mz, tw ? 0.14 : 0.2 * Math.sqrt(k), o.wheel || 0.24 * Math.sqrt(k), clamp(0.09 * Math.sqrt(k), 0.08, 0.14), ht], { nose: [py - pr * 0.95, d.props[0][2]], tip: [s, d.wing.b[1], (d.wing.b[2] + d.wing.b[3]) / 2], low: two ? [o.px, py - pr * 0.97, d.props[0][2]] : [0, belly - 0.04, 0], lowWhy: two ? 'A propeller hit the ground' : undefined, belly: belly - 0.04, top: [d.canopy ? d.canopy[3][3] : at(body, ez, 3) + 0.1, ez], fin: [fy + fh, ze], tail: [o.boom ? -0.15 : at(body, ze - 0.5, 2) + (tw ? 0.25 : 0), ze - 0.3] });
    if (two) spec.HULL[0].y = belly; SPECS[key] = [spec, F.arcade(spec)];
  }

  // ---- small
  small('sr22', { name: 'Cirrus SR22', cab: 'twin', len: 7.9, span: 11.7, S: 13.5, kg: 1500, v: 94, cr: 1.45, ct: 0.95, sweep: 1, stab: 3.9, fh: 1.4, pr: 0.98, w: 0.62, tall: 0.95, nose: 0.34, colors: ['#ECEBE6', '#8B2F2A', '#8B2F2A', '#4A5155'], cabEnd: 0.52, rr: 1.4 });
  small('caravan', { name: 'Cessna 208 Caravan', cab: 'twin', len: 11.5, span: 15.9, S: 26, kg: 3600, v: 93, cr: 1.95, ct: 1.2, sweep: 1, stab: 6.2, fh: 2.3, pr: 1.32, w: 0.82, tall: 1.28, nose: 0.38, high: true, strut: 0.5, turbo: true, colors: ['#ECEBE6', '#24525B', '#24525B', '#E39A35'], cabEnd: 0.64, rr: 0.9 });
  small('pc12', { name: 'Pilatus PC-12', cab: 'twin', len: 14.4, span: 16.3, S: 25.8, kg: 4500, v: 143, cr: 1.95, ct: 1.1, sweep: 1, stab: 5.2, fh: 2.6, tee: true, pr: 1.33, w: 0.85, tall: 1.25, nose: 0.4, up: true, turbo: true, blades: 4, cd: 0.022, colors: ['#ECEBE6', '#2C4A6B', '#2C4A6B', '#B98534'], cabEnd: 0.6, rr: 1.1 });
  small('kingair', { name: 'Beechcraft King Air 350', cab: 'twin', len: 14.2, span: 17.6, S: 28.8, kg: 6500, v: 155, cr: 2.15, ct: 1.0, sweep: 3, stab: 5.6, fh: 2.5, tee: true, px: 2.6, pr: 1.3, w: 0.75, tall: 1.18, nose: 0.42, up: true, turbo: true, blades: 4, cd: 0.023, colors: ['#ECEBE6', '#5A3F29', '#3A3D40', '#B98534'], cabEnd: 0.62, rr: 1 });
  small('extra', { name: 'Extra 300', cab: 'sport', len: 7, span: 8, S: 10.7, kg: 870, v: 103, cr: 1.65, ct: 0.85, sweep: 2, stab: 3.2, fh: 1.35, pr: 1.0, tw: true, dih: 0, eyeT: 0.5, nose: 0.34, colors: ['#ECEBE6', '#C2402F', '#2C4A6B', '#E39A35'], rr: 6, cd: 0.028 });
  small('beaver', { name: 'DHC-2 Beaver', cab: 'twin', len: 9.2, span: 14.6, S: 23.2, kg: 2100, v: 71, cr: 1.65, ct: 1.6, sweep: 0, stab: 4.8, fh: 1.9, pr: 1.28, w: 0.68, tall: 1.12, nose: 0.35, high: true, strut: 0.52, tw: true, dials: true, colors: ['#D9A63C', '#1F2A33', '#D9A63C', '#1F2A33'], cabEnd: 0.6, rr: 0.8, cd: 0.034 });
  // ---- warbirds
  small('spitfire', { name: 'Supermarine Spitfire', cab: 'sport', war: true, len: 9.5, span: 11.2, S: 22.5, kg: 3300, v: 150, cr: 2.7, ct: 0.9, sweep: 5, stab: 3.4, fh: 1.35, pr: 1.62, w: 0.48, tall: 1.15, tw: true, up: true, eyeT: 0.5, nose: 0.37, blades: 4, gx: 0.85, colors: ['#5B6347', '#8E9A9C', '#6E5B41', '#B8C24A'], rr: 1.9, cd: 0.021, ellipse: true, scoops: [[1.7, [[0.35, 0.3, -0.62, -0.42, 4], [0.6, 0.32, -0.66, -0.4, 4], [1.2, 0.3, -0.6, -0.38, 4]]]], bars: [-0.3, 0.3, 0.55], gunsAt: [0.42, 0.62] });
  small('mustang', { name: 'P-51 Mustang', cab: 'sport', war: true, len: 9.8, span: 11.3, S: 21.8, kg: 4200, v: 163, cr: 2.75, ct: 1.25, sweep: 4, stab: 4, fh: 1.4, pr: 1.65, w: 0.5, tall: 1.18, tw: true, up: true, eyeT: 0.48, nose: 0.38, blades: 4, gx: 1.8, colors: ['#B4B9BB', '#8E9498', '#B4B9BB', '#C2402F'], rr: 1.8, cd: 0.0185, scoops: [[0, [[0.5, 0.24, -0.98, -0.6, 3], [0.8, 0.28, -1.04, -0.5, 3], [1.9, 0.3, -1.0, -0.4, 3], [3.4, 0.16, -0.55, -0.25, 2.4]]]], bars: [-0.3], gunsAt: [0.4, 0.44, 0.48] });
  small('bf109', { name: 'Messerschmitt Bf 109', cab: 'sport', war: true, len: 8.9, span: 9.9, S: 16.1, kg: 2600, blades: 3, v: 134, cr: 2.1, ct: 1.05, sweep: 3, stab: 3, fh: 1.25, pr: 1.5, w: 0.46, tall: 1.1, tw: true, up: true, eyeT: 0.48, nose: 0.38, gx: 1.0, colors: ['#6B7478', '#9AA7AC', '#59626A', '#D9A63C'], rr: 1.7, cd: 0.023, scoops: [[0, [[-2.4, 0.2, -0.72, -0.45, 3], [-2.1, 0.24, -0.76, -0.4, 3], [-1.2, 0.2, -0.66, -0.4, 3]]], [1.3, [[0.3, 0.3, -0.52, -0.36, 4], [0.9, 0.28, -0.5, -0.36, 4]]]], bars: [-0.3, 0.28, 0.6], gunsAt: [0.45] });
  small('lightning', { name: 'P-38 Lightning', cab: 'sport', war: true, len: 11.5, span: 15.8, S: 30.4, kg: 7900, blades: 3, v: 158, cr: 3.1, ct: 1.0, sweep: 5, stab: 5.2, fh: 1.5, px: 2.45, boom: 2.45, pr: 1.75, clear: 0.6, w: 0.52, tall: 1.05, up: true, eyeT: 0.28, nose: 0.28, colors: ['#B4B9BB', '#8E9498', '#B4B9BB', '#2C4A6B'], rr: 1.5, cd: 0.024 });
  // ---- airliners
  liner('atr72', { name: 'ATR 72', len: 27.2, span: 27, r: 1.43, S: 61, kg: 20500, high: true, sweep: 1, cr: 2.6, ct: 1.6, tee: true, fh: 4.2, fc: 4.6, stab: 7.3, sc: 1.8, prop: [[0.3], 1.96, 142], colors: ['#E9EAE8', '#B9BEC0', '#2C4A6B', '#E39A35'], airline: 0 });
  liner('crj', { wl: true, name: 'Bombardier CRJ900', len: 36.4, span: 24.9, r: 1.35, S: 71, kg: 34000, sweep: 26, cr: 4.6, ct: 1.3, tee: true, fh: 3.7, fc: 5.2, stab: 8.5, sc: 2.4, tailEng: [0.72, 3.6], T: 129000, mach: 0.84, shift: 1.6, mz: 1.9, colors: ['#ECECE9', '#AEB4B8', '#5A3F29', '#B98534'], airline: 1 });
  liner('b737', { name: 'Boeing 737-200', len: 30.5, span: 28.4, r: 1.95, S: 91, kg: 50000, sweep: 25, cr: 6.6, ct: 1.5, fh: 5.9, stab: 11, eng: [[0.29, 0.65, 4.6]], under: -0.15, T: 138000, cd: 0.0145, mach: 0.8, yoke: true, colors: ['#ECECE9', '#AEB4B8', '#2C4A6B', '#C2402F'], airline: 1 });
  liner('b787', { name: 'Boeing 787 Dreamliner', len: 62.8, span: 60.1, r: 2.95, S: 377, kg: 210000, sweep: 32, cr: 11.8, ct: 1.9, fh: 9.4, stab: 19.8, eng: [[0.32, 1.75, 5.8]], T: 640000, mach: 0.9, dih: 7.5, yoke: true, colors: ['#E9EAE8', '#B9BEC0', '#24525B', '#7FA8B0'], airline: 0 });
  liner('b777', { name: 'Boeing 777-200ER', len: 63.7, span: 60.9, r: 3.1, S: 428, kg: 240000, sweep: 31.6, cr: 13.2, ct: 2.2, fh: 10, stab: 21.5, eng: [[0.31, 2.0, 6.8]], T: 816000, mach: 0.89, yoke: true, colors: ['#ECECE9', '#AEB4B8', '#8B2F2A', '#B98534'], airline: 1 });
  liner('a380', { wl: true, name: 'Airbus A380', len: 72.7, span: 79.8, r: 3.5, up: 1.3, dn: 1.05, S: 845, kg: 450000, sweep: 33.5, cr: 17.2, ct: 3.6, fh: 13, stab: 30.4, sc: 9, eng: [[0.35, 1.65, 5.6], [0.63, 1.65, 5.6]], T: 1244000, cd: 0.0112, mach: 0.89, decks: true, tail: 7, colors: ['#E9EAE8', '#B9BEC0', '#24525B', '#E39A35'], airline: 0 });
  liner('concorde', { name: 'Concorde', len: 61.7, span: 25.6, r: 1.45, sharp: 2.4, S: 358, kg: 140000, sweep: 57, cr: 25, ct: 3.2, th: 0.03, dih: 0, delta: true, fh: 6.4, fc: 9.5, stab: 1, eng: [[0.29, 0.72, 9], [0.42, 0.72, 9]], back: 9.5, under: -0.25, T: 556000, ab: 676000, mach: 2.04, cd: 0.012, cla: 2.7, legs: 3.7, shift: 1.5, mz: 1.7, gx: 3.9, tail: 9, colors: ['#F2F2EE', '#D5D8D8', '#2C4A6B', '#C2402F'], airline: 0 });
  liner('g650', { wl: true, name: 'Gulfstream G650', len: 30.4, span: 30.4, r: 1.3, S: 119, kg: 36000, sweep: 33, cr: 6.4, ct: 1.6, tee: true, fh: 4, fc: 5.4, stab: 10.6, sc: 2.7, tailEng: [0.82, 4.4], T: 150000, mach: 0.92, shift: 1.2, mz: 1.5, yoke: true, colors: ['#ECEBE6', '#B9BEC0', '#1F2A33', '#B98534'], airline: 0 });
  liner('c130', { name: 'C-130 Hercules', len: 34.4, span: 40.4, r: 2.15, S: 162, kg: 60000, high: true, sweep: 0, cr: 4.9, ct: 2.5, th: 0.15, fh: 7.4, fc: 6.4, stab: 16, sc: 4.2, prop: [[0.25, 0.51], 2.05, 162], blades: 4, cargo: true, gx: 2.2, colors: ['#6B7364', '#6B7364', '#5F6758', '#5F6758'], airline: 9 });
  FS.flight.SPECS.a380.forEach(k => { k.REV = 0.18; });        // reversers on the two inner engines only
  // B-52H: two engines in each of the four pods; loaded for a mission of a few hours. The crew has ejection seats
  liner('b52', { name: 'B-52 Stratofortress', len: 48.5, span: 56.4, r: 1.62, up: 1.12, S: 370, kg: 120000, high: true, sweep: 35, cr: 9.4, ct: 3.6, th: 0.13, fh: 8.6, fc: 8.2, stab: 16.9, sc: 5.2, eng: [[0.37, 1.02, 5.6], [0.65, 1.02, 5.6]], T: 608000, mach: 0.86, cargo: true, gx: 2.4, cd: 0.0145, yoke: true, colors: ['#5B6166', '#5B6166', '#50565B', '#50565B'], airline: 9 });
  FS.flight.SPECS.b52[0].bomber = FS.flight.SPECS.b52[1].bomber = true; FS.flight.SPECS.b52[0].REV = FS.flight.SPECS.b52[1].REV = 0;
  Object.assign(FS.flight.SPECS.b52[0], { GMAX: 3.2, GMIN: 1, WMAX: 0.3, PMAX: 0.7 });          // empty of most fuel it is livelier than an airliner
  // ---- fighters
  fighter('fa18', { name: 'F/A-18 Hornet', two: true, len: 17.1, span: 12.3, S: 38, kg: 15500, g: 7.5, mil: 98000, ab: 158000, mach: 1.8, sweep: 24, cr: 4.2, ct: 1.6, w: 1.25, sep: 0.5, nr: 0.44, in: 'f22', inX: 1.15, inY: -0.1, inSize: 0.85, inZ: 2.6, lerx: true, tails: 2, finX: 1.25, cant: 20, fh: 2.5, finZ: -1.7, stab: 6.8, look: ['#76808A', '#8F999F', '#6A737B', '#1F2A33'], racks: 2, tanks: [[0, -1.3, 0.4, 4.6, 0.36]] });
  fighter('f35', { name: 'F-35B Lightning II', like: 'f22', len: 15.7, span: 10.7, S: 42.7, kg: 17000, g: 7, mil: 120000, ab: 182000, mach: 1.6, sweep: 34, cr: 5.4, ct: 1.5, w: 1.75, deep: 1.25, nr: 0.62, in: 'f22', inX: 1.25, shelf: true, tails: 2, finX: 1.35, cant: 25, fh: 2.5, stab: 6.9, look: ['#5F676B', '#747D81', '#555C60', '#474E52'] });
  fighter('f14', { name: 'F-14 Tomcat', two: true, len: 19.1, span: 19.5, S: 52.5, kg: 25000, g: 7.5, mil: 110000, ab: 186000, mach: 2.3, sweep: 22, cr: 3.3, ct: 1.3, x0: 2.6, w: 1.75, sep: 1.35, legs: 1.45, nr: 0.58, inX: 1.75, lerx: true, tails: 2, finX: 1.6, cant: 5, fh: 2.6, stab: 10, cs: 1.3, roll: 3, look: ['#737D83', '#949DA1', '#67717A', '#1F2A33'], racks: 1 });
  fighter('su27', { name: 'Sukhoi Su-27', two: true, len: 21.9, span: 14.7, S: 62, kg: 22000, mil: 150000, ab: 245000, mach: 2.35, sweep: 42, cr: 6.4, ct: 2, w: 1.9, sep: 1.2, nr: 0.62, inY: -0.55, lerx: true, tails: 2, finX: 2.1, fh: 3.1, stab: 9.9, amax: 0.5, cobra: 2.0, look: ['#6E8CA0', '#9DB2BC', '#5E7787', '#C2402F'], racks: 3 });
  fighter('mig29', { name: 'Mikoyan MiG-29', two: true, len: 17.3, span: 11.4, S: 38, kg: 14500, mil: 100000, ab: 163000, mach: 2.25, sweep: 42, cr: 5, ct: 1.5, w: 1.55, sep: 0.95, nr: 0.52, inY: -0.45, lerx: true, tails: 2, finX: 1.7, cant: 6, fh: 2.6, stab: 7.8, amax: 0.46, cobra: 1.75, look: ['#7C8468', '#98A3A0', '#6C745A', '#C2402F'], racks: 3 });
  fighter('mig21', { name: 'Mikoyan MiG-21', len: 14.5, span: 7.15, S: 23, kg: 8200, mil: 38000, ab: 61000, mach: 2.05, sweep: 57, cr: 5.6, ct: 0.45, w: 0.68, deep: 0.85, open: 0.42, in: 'none', nr: 0.5, fh: 2.3, fc: 1.15, stab: 3.7, g: 8, roll: 4.4, look: ['#A4AAAC', '#A4AAAC', '#4F6B54', '#C2402F'], racks: 2 });
  fighter('rafale', { name: 'Dassault Rafale', like: 'typhoon', two: true, len: 15.3, span: 10.9, S: 45.7, kg: 14000, mil: 100000, ab: 150000, mach: 1.8, sweep: 46, cr: 6.4, ct: 1.1, w: 1.15, sep: 0.42, nr: 0.4, in: 'f22', inX: 0.95, inY: -0.35, inSize: 0.8, inE: 2.4, delta: true, canard: 5, fh: 2.9, fc: 0.95, wy: 0.15, x0: 0.9, look: ['#5F686D', '#6F787C', '#565E63', '#1F4E79'], racks: 3 });
  fighter('gripen', { name: 'Saab Gripen', len: 14.1, span: 8.4, S: 30, kg: 9500, mil: 54000, ab: 80500, mach: 2, sweep: 50, cr: 5.3, ct: 0.9, w: 0.9, nr: 0.48, in: 'f22', inX: 0.85, inSize: 0.72, inY: 0.1, inE: 5, legs: 1.1, delta: true, canard: 4.4, fh: 2.5, fc: 0.95, look: ['#7D878B', '#98A2A5', '#717B80', '#D9A63C'], racks: 2, tanks: [[1.9, -0.55, 0.9, 3.8, 0.28]] });
  fighter('mirage', { name: 'Mirage 2000', len: 14.4, span: 9.1, S: 41, kg: 10500, mil: 64000, ab: 95000, mach: 2.2, sweep: 58, cr: 7.4, ct: 0.7, w: 0.95, nr: 0.52, in: 'f22', inX: 0.85, inSize: 0.75, inY: 0.15, inE: 2.2, delta: true, wy: -0.3, fh: 2.6, fc: 1.1, look: ['#5D7285', '#93A0A8', '#4F6272', '#C2402F'], racks: 2, tanks: [[0, -1.2, 0.3, 4.4, 0.34]] });
  fighter('f4', { name: 'F-4 Phantom II', two: true, len: 19.2, span: 11.7, S: 49.2, kg: 19000, mil: 112000, ab: 182000, mach: 2.2, sweep: 46, cr: 7.2, ct: 1.6, w: 1.3, sep: 0.6, nr: 0.52, jz: -1.2, legs: 1.3, inX: 1.2, inE: 3, wy: -0.55, fh: 1.9, fc: 1.25, stab: 5.4, stabY: 0.2, cs: 1.25, g: 8, roll: 3, look: ['#6B7355', '#A3A79A', '#262A2B', '#D9A63C'], racks: 2, tanks: [[0, -1.35, 0.6, 5.4, 0.42]] });
  fighter('f117', { name: 'F-117 Nighthawk', like: 'f22', len: 20, span: 13.2, S: 72.5, kg: 20000, mil: 96000, mach: 0.92, sweep: 63, cr: 9.5, ct: 1.9, w: 2.1, deep: 0.95, legs: 1.5, facet: 1.25, two: true, sep: 1.0, nr: 0.3, in: 'none', delta: true, tails: 2, finX: 0.5, cant: 38, fh: 2.9, eyeT: 0.24, g: 6, roll: 2.4, vne: 330, look: ['#2A2D2F', '#26292B', '#2A2D2F', '#2A2D2F'] });
  fighter('a10', { name: 'A-10 Thunderbolt II', len: 16.3, span: 17.5, S: 47, kg: 16000, mil: 80600, mach: 0.6, sweep: 0, cr: 3.1, ct: 2.1, th: 0.14, dih: 4, w: 0.85, in: 'none', blunt: 0.42, guns: [[0, -0.25, -9.4, 0.7, 0.09]], eyeT: 0.2, wy: -0.45, pods: [1.75, 0.95, 2.6, 3, 0.68, 'tail'], tails: 2, finX: 2.75, finY: -0.6, fh: 2.6, fc: 0.8, stab: 5.6, g: 7, fan: true, amax: 0.29, roll: 2, vne: 230, cd: 0.03, legs: 1.15, look: ['#7B8486', '#8F989A', '#7B8486', '#5E676A'], racks: 3 });
  fighter('sr71', { name: 'SR-71 Blackbird', two: true, len: 32.7, span: 16.9, S: 167, kg: 52000, mil: 200000, ab: 302000, mach: 3.2, sweep: 52, cr: 15, ct: 1.6, w: 1.25, deep: 0.62, sep: 4.6, nr: 0.78, jz: 1.2, in: 'none', x0: 1.0, nacelle: [[-1.5, 0.62, -0.62, 0.62, 2], [-0.6, 0.86, -0.86, 0.86, 2], [3, 0.95, -0.95, 0.95, 2], [12.6, 0.8, -0.8, 0.8, 2]], delta: true, tails: 2, finX: 4.6, finY: 0.75, cant: -15, fh: 2.4, fc: 0.62, eyeT: 0.2, g: 3.5, roll: 1.4, vne: 258, vbreak: 450, cd: 0.0085, ram: 0.6, look: ['#1E2123', '#1B1E20', '#1E2123', '#1E2123'] });

  // B-1B: a slim body that flows into the wing, two engine blocks with two afterburners each below it, one tall fin with the stabiliser half way up
  fighter('b1', { name: 'B-1B Lancer', len: 44.5, span: 41.8, S: 181, kg: 130000, mil: 310000, ab: 547000, mach: 1.25, sweep: 24, cr: 7.6, ct: 2.6, th: 0.12, w: 1.55, deep: 0.62, sep: 3.5, nr: 0.72, in: 'none', x0: 2.6, wy: 0.35, shift: 1.2,
    nacelle: [[-1.8, 1.35, -2.05, -0.35, 4], [-0.6, 1.5, -2.2, -0.3, 4], [4, 1.5, -2.15, -0.25, 4], [9.2, 1.35, -1.75, -0.35, 4]], gx: 2.2, fh: 7.6, fc: 1.05, stab: 13.6, eyeT: 0.2, g: 3.6, roll: 1.1, vne: 330, vbreak: 420, cd: 0.012, amax: 0.3, legs: 1.5, look: ['#4C5459', '#454D52', '#4C5459', '#3C4448'] });
  {
    D.b1.jets = [-1, 1].flatMap(s => [2.91, 4.48].map(x => [s * x, -1.31, 10.6, 0.6]));
    for (const K of SPECS.b1) Object.assign(K, { WHEELS: K.WHEELS.map((w, i) => i ? w : Object.assign({}, w, { z: -15.4 })), bomber: true, COBRA: 0, WMAX: Math.min(K.WMAX, 0.45), CAM: [62, 11], GPUSH: 4 });
  }

  // B-2: one wing and nothing else. 21 m long, 52 m wide; every edge runs parallel to one of the two front edges, and the back is a double W
  {
    const z0 = -10.4, le = x => z0 + 0.649 * x, d = D.b2 = {
      body: [[z0, 0.12, -0.12, 0.1, 2], [z0 + 0.7, 0.75, -0.42, 0.35, 2], [z0 + 1.8, 1.4, -0.72, 0.95, 2.1], [z0 + 3.2, 1.9, -0.92, 1.55, 2.2], [z0 + 5.5, 2.2, -1.05, 1.75, 2.3], [z0 + 9, 2.2, -1.05, 1.6, 2.3], [z0 + 13, 1.9, -0.85, 1.1, 2.3], [z0 + 17, 1.3, -0.45, 0.55, 2.2], [z0 + 20.4, 0.2, -0.06, 0.08, 2]],
      radome: z0 - 1, mouth: 0.9, flats: [], jets: [], racks: [], cabin: 'fighter', look: ['#3A3F44', '#33383C', '#3A3F44', '#3A3F44'], glassBand: [0.98, 1.36, z0 + 4.3], eye: [-0.5, 1.0, z0 + 4.1],
      ducts: [{ x: 3.7, st: [[-4.6, 1.2, 0.15, 1.05, 2.6], [-3.4, 1.35, 0.0, 1.4, 2.6], [-0.5, 1.3, 0.0, 1.35, 2.5], [2.2, 1.15, 0.0, 0.95, 2.6], [3.6, 0.9, 0.1, 0.5, 2.6]] }],
      wing: { cuts: [[5.7, 9.6, 'b'], [18.5, 24.2, 'a']], hinge: 0.88, list: [[1.2, 0, le(1.2), 9.72, 1.75], [5.3, 0.02, le(5.3), 7.0, 1.45], [10, 0.05, le(10), 10.5, 0.95], [18, 0.12, le(18), 5.3, 0.5], [24.6, 0.18, le(24.6), 9.57, 0.26], [26.2, 0.2, 8.4, 10.3, 0.08]] },
      fins: [{ x: 0, y: 0.1, cant: 0, a: [0, 6.6, 7.4, 0.02], b: [0.06, 6.9, 7.5, 0.02] }] };
    d.wing.a = d.wing.list[0]; d.wing.b = d.wing.list[5]; for (const x of [-4.1, -3.2, 3.2, 4.1]) d.jets.push([x, 0.42, 2.9, 0.33]);
    const kg = 95000, S = 478, CLA = 4.3, CL0 = 0.1, AMAX = 0.34, ROT = 0.2, v = c => Math.sqrt(2 * kg * G / (RHO * S * c)), Vs1 = v(CL0 + CLA * AMAX * 0.92), h = 2.7;
    const spec = F.make(F.LINER, { name: 'B-2 Spirit', M: kg, S, B: 52.4, C: S / 52.4, IX: 2.4e6, IY: 1.1e7, IZ: 8.5e6, KI: 0.06, CD0: 0.0078, CL0, CLA, FL: [0, 0.14, 0.26], FD: [0, 0.01, 0.025], AMAX, ST: [AMAX + 0.05, AMAX + 0.2, 0.3, 0.45], ROT, KIND: 'jet', TMIL: 308000, WM: [0.88, 0.99],
      GMAX: 3.2, GMIN: 1, PMAX: 0.9, WMAX: 0.35, Vs0: Vs1 * 0.94, Vs1, VCTL: Vs1 * 0.9, VR: 0.97 * v(CL0 + CLA * ROT), VFINAL: v(CL0 + 0.16 + CLA * 0.13), Vno: 190, Vne: 205, VBREAK: 320, VAIR: 135, VGEAR: 120, Vfe: 125, CAM: [48, 9], AB: 0.05 },
    [h, 6.1, z0 + 3.6, 1.1, 0.42, 0.55, 0.28], { nose: [-0.4, z0 + 0.6], tip: [26.2, 0.2, 9.3], low: [0, -1.1, 0], belly: -1.08, top: [1.75, z0 + 5.5], fin: [1.1, 3], tail: [-0.1, 10] });
    spec.bomber = true; spec.REV = 0; SPECS.b2 = [spec, F.arcade(spec)];
  }

  const GROUPS = [
    ['Small planes', ['prop', 'sport', 'twin', 'sr22', 'caravan', 'pc12', 'kingair', 'extra', 'beaver']],
    ['Warbirds', ['spitfire', 'mustang', 'bf109', 'lightning']],
    ['Airliners', ['a320', 'b737', 'b787', 'b777', 'b747', 'a380', 'concorde', 'crj', 'atr72', 'g650']],
    ['Fighters', ['f15', 'f22', 'f14', 'su27', 'mig29', 'mirage', 'mig21']],
    ['Multirole', ['f16', 'fa18', 'f35', 'f4', 'typhoon', 'rafale', 'gripen']],
    ['Attack and bombers', ['a10', 'f117', 'b1', 'b2', 'b52']],
    ['Spy and transport', ['sr71', 'c130']],
  ];
  const ABOUT = {
    prop: 'Four seats, a high wing and honest manners. The plane everyone learns on.', sport: 'Light, quick and happy upside down.', twin: 'Two engines and folding wheels for longer trips. Watch out when one of them stops.',
    sr22: 'The fast family car of the sky.', caravan: 'A flying van: carries anything, lands anywhere.', pc12: 'One turbine, nine seats and a long range.', kingair: 'The classic twin turboprop for business.', extra: 'Built for air shows. Rolls almost as fast as you can think.', beaver: 'Bush plane with a tail wheel. Slow, strong and at home on grass.',
    spitfire: 'Light on the controls and very good at turning. Guns only.', mustang: 'Fast, with range to spare. Keep your speed and it wins.', bf109: 'Small and strong in the climb. Narrow, but quick.', lightning: 'Two engines, two tails, one pilot in the middle.',
    a320: 'The everyday airliner. The computer flies with you; the weight does not.', b737: 'The most common Boeing there is.', b787: 'Long, thin wings that hardly want to come down.', b777: 'Two of the largest engines in the world.', b747: 'Four engines and 280 tonnes. Think ahead: it answers slowly.', a380: 'Two full decks and 450 tonnes. The largest of them all.', concorde: 'Twice the speed of sound with passengers on board. Lands nose high and fast.', crj: 'Slim regional jet with its engines at the tail.', atr72: 'Propellers, short runways, short hops.', g650: 'A private jet nearly as fast as sound.',
    f16: 'Small, simple and very quick to roll.', f15: 'Big, fast and high. Mach 2 when the air gets thin.', f22: 'Holds a turn where others stall. Its nozzles push the nose up into a cobra: hold {KeyU}.', f35: 'The version that lands like a helicopter: {KeyH} opens the lift fan and turns the nozzle down. Then W and S set the speed, the throttle keys climb and sink.', fa18: 'Made for carriers: good at low speed and high nose angles.', f14: 'Broad wings, two engines and a crew of two.', f4: 'Heavy, smoky and fast in a straight line.', typhoon: 'Small wings in front, a big one behind: made for turning.', rafale: 'French all-rounder, light on its feet.', gripen: 'The smallest modern fighter here. Cheap to run, hard to hit.', mirage: 'A pure delta wing: superb first turn, then it needs speed again.', su27: 'Large, graceful, and the plane that made the cobra famous. Hold {KeyU}.', mig29: 'Two engines in a short body. Climbs like a lift and can fly the cobra: hold {KeyU}.', mig21: 'Tiny wings and an engine. Fast, but do not turn slowly.',
    b1: 'The fastest bomber here: four afterburners, past the speed of sound low over the ground. Six nuclear bombs inside.', a10: 'Slow, tough and built around its gun: 65 shells a second, made for tanks.', b2: 'A flying wing that radar hardly sees, with four nuclear bombs inside. Drop from above 3,000 metres and turn away at once.', b52: 'Eight engines and two nuclear bombs. Climb above 3,000 metres, drop, and turn away at once: the pressure front chases you.', f117: 'Radar hardly sees it. Fly by night, straight and steady, drop two guided bombs and leave. Hopeless in a dogfight.', sr71: 'Three times the speed of sound, if you give it height and time. It took pictures, jammed the missiles fired at it and outran the rest.', c130: 'Transport: four propellers and a big belly. Takes off almost anywhere.',
  };
  const FOES = ['f16', 'su27', 'mig29', 'f15', 'typhoon', 'mig21'], WAR = ['spitfire', 'bf109', 'mustang', 'lightning'], LIGHT = [...WAR, 'sport', 'extra', 'beaver', 'pc12'];          // LIGHT: whom warbirds and small planes meet
  // The hand-made ones of flight.js: true take-off weights and thrust. Speeds grow with the root of the weight, legs with the weight
  const tune = (k, M, more) => { const K = FS.flight.SPECS[k][0], q = M / K.M, v = Math.sqrt(q); for (const n of ['IX', 'IY', 'IZ', 'LEG_K', 'LEG_C', 'SIDE_C']) K[n] *= q; for (const n of ['VR', 'VFINAL', 'Vs0', 'Vs1']) if (K[n]) K[n] *= v; K.M = M; Object.assign(K, more); };
  tune('f16', 12000, { TMIL: 76000, TAB: 131000, PMAX: 5.2, WD: 0.04 }); tune('f15', 20200, {}); tune('f22', 29000, { TMIL: 232000, TAB: 312000 }); tune('typhoon', 16000, {});
  // No air brake at all, or the control surfaces do a little of its work; a parachute on landing
  FS.flight.SPECS.f35[0].VTOL = FS.flight.SPECS.f35[1].VTOL = 181000;            // lift fan 89, nozzle 80, wing jets 17 kN together, less a few losses
  for (const k of ['f35', 'f117', 'sr71']) FS.flight.SPECS[k][0].AB = 0; for (const k of ['f22', 'rafale']) FS.flight.SPECS[k][0].AB = 0.05;
  for (const k of ['sr71', 'f117', 'su27', 'mirage', 'f4', 'typhoon', 'mig29']) FS.flight.SPECS[k][0].CHUTE = k === 'sr71' ? 90 : 38;
  // The cobra: easy for the ones built for it, a fight with the controls for the other fighters
  for (const k in FS.flight.SPECS) { const K = FS.flight.SPECS[k][0]; if (K.fighter && K.jet && !K.COBRA && !['f117', 'sr71', 'a10'].includes(k)) K.COBRA = 1.55; }
  for (const k of ['spitfire', 'mustang', 'bf109', 'lightning', 'extra']) FS.flight.SPECS[k][0].GMIN = 6;      // they may push the nose down hard
  for (const k in FS.flight.SPECS) FS.flight.SPECS[k][1] = FS.flight.arcade(FS.flight.SPECS[k][0]);          // Arcade follows from all of this
  FS.hangar = { GROUPS, ABOUT, FOES, WAR, LIGHT, fighter, small, liner };          // the three generators are also used by builder.js
})();
