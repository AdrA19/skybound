// The aircraft: a made-up four-seat high-wing single, 11 m span, 7.9 m long. Body axes: -Z forward, +X right, +Y up,
// origin = centre of gravity. Wheels, propeller and wing tips sit where flight.js checks them.
(function () {
  'use strict';
  const RAD = Math.PI / 180;
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t;
  const step = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const KT = 1.943844, FT = 3.28084;
  const EYE = [-0.2, 0.5, -0.05], PROP_Z = -2.12, PANEL_Z = -0.72;

  // ---------- paint sheet: upper half = side of the fuselage and fin, below it wing and tailplane, swatches at the foot ----------
  const BODY = '#DEDBD1', TEAL = '#24525B', GOLD = '#B98534', DARK = '#34383A';
  const SW = { body: 0, teal: 1, gold: 2, dark: 3 };
  const swatch = k => () => [(k + 0.5) / 16, 0.03];
  const uvSide = p => [(p[2] + 2.3) / 8, 0.5 + 0.5 * (p[1] + 0.65) / 2.3];
  const uvWing = p => [Math.abs(p[0]) / 5.6 * 0.5, 0.5 - (p[2] + 0.5) / 1.9 * 0.36];
  const uvTail = p => [0.5 + Math.abs(p[0]) / 1.9 * 0.25, 0.5 - (p[2] - 4) / 1.5 * 0.3];

  function picture(cv) {
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = FS.quality === 'high' ? 8 : 4;
    return t;
  }
  function paintSheet(s) {
    const cv = document.createElement('canvas'), W = cv.width = 2048 * s, H = cv.height = 1024 * s, g = cv.getContext('2d');
    const rnd = i => FS.C.hash2f(i, 9, 501);
    g.fillStyle = BODY; g.fillRect(0, 0, W, H);
    const X = z => (z + 2.3) / 8 * W, Y = y => (1 - (y + 0.65) / 2.3) * H / 2;
    const path = pts => { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1]))); };
    const M = W / 8;            // pixels per metre along the fuselage
    g.save();
    g.beginPath(); g.rect(0, 0, W, H / 2); g.clip();
    // lower colour sweeping up into the fin
    const sweep = up => {
      g.beginPath(); g.moveTo(X(-2.4), Y(-0.02 + up));
      g.bezierCurveTo(X(-1.2), Y(-0.2 + up), X(0.8), Y(-0.3 + up), X(2.2), Y(-0.2 + up));
      g.bezierCurveTo(X(3.4), Y(-0.1 + up), X(3.9), Y(0.1 + up), X(4.5), Y(0.75 + up));
      g.lineTo(X(5.1), Y(1.75)); g.lineTo(X(5.8), Y(1.75)); g.lineTo(X(5.8), Y(-0.7)); g.lineTo(X(-2.4), Y(-0.7)); g.closePath();
    };
    g.fillStyle = GOLD; sweep(0.055); g.fill();
    g.fillStyle = BODY; sweep(0.03); g.fill();
    g.fillStyle = TEAL; sweep(0); g.fill();
    // dull panel in front of the windshield, so the sun does not blind the pilot
    g.fillStyle = DARK; path([[-2.1, 0.215], [-0.9, 0.285], [-0.9, 0.36], [-2.1, 0.36]]); g.fill();
    const seam = (pts, w, a) => { g.strokeStyle = `rgba(20,22,24,${a})`; g.lineWidth = Math.max(1, w * M); path(pts); g.stroke(); };
    const rivets = (z0, y0, z1, y1) => {
      const n = Math.round(Math.hypot(z1 - z0, y1 - y0) / 0.05);
      g.fillStyle = 'rgba(20,22,24,.2)';
      for (let i = 0; i <= n; i++) g.fillRect(X(mix(z0, z1, i / n)) - s, Y(mix(y0, y1, i / n)) - s, 2 * s, 2 * s);
    };
    seam([[-1.15, -0.6], [-1.15, 0.4]], 0.008, 0.5);
    seam([[-2.1, 0.03], [-1.15, 0.03]], 0.006, 0.4);
    seam([[-1.75, -0.12], [-1.4, -0.12], [-1.4, -0.3], [-1.75, -0.3], [-1.75, -0.12]], 0.005, 0.35);
    for (const z of [1.5, 2.0, 2.6, 3.2, 3.8, 4.4]) { seam([[z, -0.6], [z, 0.6]], 0.004, 0.22); rivets(z + 0.03, -0.55, z + 0.03, 0.5); }
    rivets(1.5, -0.02, 4.4, 0.08);
    seam([[-0.27, 0.8], [-0.27, -0.42], [0.72, -0.42], [0.82, -0.2], [0.82, 0.8]], 0.007, 0.55);     // door
    g.fillStyle = '#9A9C9B'; g.fillRect(X(0.6), Y(0.07), 0.13 * M, 0.02 * M);
    g.fillStyle = 'rgba(22,24,26,.92)';                                                           // window seals
    for (const [a, b] of [[-0.24, 0.8], [0.84, 1.36]]) g.fillRect(X(a), Y(0.775), (b - a) * M, Y(0.265) - Y(0.775));
    path([[-1.0, 0.25], [-0.96, 0.36], [-0.3, 0.9], [-0.28, 0.265]]); g.fill();
    path([[1.4, 0.36], [2.03, 0.31], [2.03, 0.56], [1.4, 0.86]]); g.fill();
    for (const y of [0.45, 0.8, 1.15]) seam([[3.9, y], [5.6, y]], 0.004, 0.18);
    // dirt: dust low down, exhaust and oil streaks under the cowling
    const dirt = g.createLinearGradient(0, Y(-0.3), 0, Y(-0.55));
    dirt.addColorStop(0, 'rgba(40,34,26,0)'); dirt.addColorStop(1, 'rgba(40,34,26,.4)');
    g.fillStyle = dirt; g.fillRect(0, Y(-0.3), W, H);
    for (let i = 0; i < 70; i++) {
      const z = -1.7 + 0.5 * rnd(i), l = 0.6 + 3 * rnd(i + 100);
      g.strokeStyle = `rgba(24,20,17,${(0.03 + 0.07 * rnd(i + 200)).toFixed(3)})`; g.lineWidth = (0.006 + 0.02 * rnd(i + 300)) * M;
      path([[z, -0.38 - 0.1 * rnd(i + 400)], [z + l, -0.36 + 0.04 * l]]); g.stroke();
    }
    g.restore();

    // wing planform, both sides share it: x px = distance from the middle, y px = front to back
    const wx = x => x / 5.6 * W / 2, wz = z => H / 2 + (z + 0.5) / 1.9 * H * 0.36, cut = (x0, z0, x1, z1, a) => {
      g.strokeStyle = `rgba(20,22,24,${a})`; g.lineWidth = Math.max(1, 1.6 * s); g.beginPath(); g.moveTo(wx(x0), wz(z0)); g.lineTo(wx(x1), wz(z1)); g.stroke();
    };
    g.fillStyle = GOLD; g.fillRect(wx(4.72), H / 2, wx(0.07), H * 0.36);
    g.fillStyle = TEAL; g.fillRect(wx(4.86), H / 2, W / 2 - wx(4.86) - 1, H * 0.36);
    for (let x = 0.6; x < 5.4; x += 0.6) cut(x, -0.5, x, 1.4, 0.16);
    cut(0.3, 0.1, 5.5, 0.13, 0.22); cut(0.3, 0.8, 5.5, 0.62, 0.22);
    g.fillStyle = 'rgba(20,22,24,.18)';
    for (let i = 0; i < 180; i++) { g.fillRect(wx(0.35 + i * 0.028), wz(0.12), s * 1.5, s * 1.5); g.fillRect(wx(0.35 + i * 0.028), wz(0.8 - i * 0.001), s * 1.5, s * 1.5); }
    g.fillStyle = '#77797A'; g.beginPath(); g.arc(wx(1.3), wz(0.02), 0.045 / 5.6 * W / 2, 0, 7); g.fill();
    const lead = g.createLinearGradient(0, wz(-0.4), 0, wz(-0.1));
    lead.addColorStop(0, 'rgba(70,62,50,.3)'); lead.addColorStop(1, 'rgba(70,62,50,0)');
    g.fillStyle = lead; g.fillRect(0, wz(-0.4), W / 2, wz(-0.1) - wz(-0.4));
    // tailplane
    const tx = x => W * (0.5 + x / 1.9 * 0.25);
    g.fillStyle = TEAL; g.fillRect(tx(1.42), H / 2, tx(1.9) - tx(1.42), H * 0.3);
    g.fillStyle = GOLD; g.fillRect(tx(1.36), H / 2, tx(0.035) - tx(0), H * 0.3);
    g.fillStyle = 'rgba(20,22,24,.2)';
    for (const x of [0.4, 0.8, 1.2]) g.fillRect(tx(x), H / 2, 1.6 * s, H * 0.3);
    [BODY, TEAL, GOLD, DARK].forEach((c, i) => { g.fillStyle = c; g.fillRect(i * W / 16, H * 0.93, W / 16, H * 0.07); });
    return picture(cv);
  }

  // ---------- shape ----------
  // Fuselage stations: z, half width, bottom, belt line, top, roundness
  const ST = [
    [-2.06, 0.31, -0.27, 0.0, 0.17, 2.3], [-2.02, 0.385, -0.36, 0.02, 0.225, 2.5], [-1.88, 0.44, -0.43, 0.06, 0.262, 2.7],
    [-1.55, 0.49, -0.47, 0.12, 0.288, 2.9], [-1.15, 0.53, -0.5, 0.18, 0.31, 3], [-0.98, 0.55, -0.52, 0.25, 0.32, 3],
    [-0.64, 0.565, -0.53, 0.27, 0.61, 3], [-0.3, 0.57, -0.54, 0.28, 0.83, 3.2], [-0.22, 0.57, -0.54, 0.28, 0.84, 3.4],
    [0.32, 0.57, -0.54, 0.28, 0.85, 3.4], [0.78, 0.565, -0.54, 0.28, 0.85, 3.4], [0.86, 0.56, -0.54, 0.28, 0.85, 3.4],
    [1.34, 0.53, -0.52, 0.28, 0.83, 3.2], [1.42, 0.52, -0.51, 0.28, 0.82, 3], [2.0, 0.44, -0.42, 0.26, 0.52, 2.6],
    [3.2, 0.27, -0.24, 0.2, 0.36, 2.3], [4.4, 0.12, -0.08, 0.13, 0.25, 2.2], [4.92, 0.045, 0.01, 0.1, 0.19, 2]];
  const LOW = [0, 0.04, 0.14, 0.35, 0.65, 1], HIGH = [0.3, 0.6, 0.82, 0.95, 1];   // heights: bottom to belt, belt to top
  function ringAt(s) {
    const [z, w, bot, belt, top, n] = s, mid = (top + bot) / 2, h = (top - bot) / 2, all = [];
    const pt = y => [w * Math.pow(Math.max(0, 1 - Math.pow(Math.min(1, Math.abs((y - mid) / h)), n)), 1 / n), y, z];
    for (const f of LOW) all.push(pt(mix(bot, belt, f)));
    for (const f of HIGH) all.push(pt(mix(belt, top, f)));
    all[0][0] = all[10][0] = 0;
    for (let k = 9; k > 0; k--) all.push([-all[k][0], all[k][1], z]);
    return all;                 // 20 points: 0 bottom, 5 right belt, 10 top, 15 left belt
  }
  const rings = (a, b) => ST.slice(a, b + 1).map(ringAt);
  function isGlass(i, j) {
    if (i === 5 || i === 6) return j >= 5 && j <= 14;                       // windshield
    if (i === 8 || i === 9 || i === 11) return (j >= 5 && j <= 7) || (j >= 12 && j <= 14);
    return i === 13 && j >= 6 && j <= 13;                                   // rear window
  }

  // Airfoil outline between two chord fractions: [chord, height], upper side from back to front, then the lower side.
  function foil(c0, c1, thick, camber) {
    const cs = c0 === 0 ? [0, 0.004, 0.016, 0.045, 0.1, 0.2, 0.34, 0.52, 0.7, 0.88, 0.985, 1].map(t => t * c1)
      : [0, 0.03, 0.12, 0.5, 1].map(t => c0 + (c1 - c0) * t);
    const half = (c, i) => 5 * thick * (0.2969 * Math.sqrt(c) - 0.126 * c - 0.3516 * c * c + 0.2843 * c * c * c - 0.1036 * c * c * c * c) * (c0 > 0 && i === 0 ? 0.55 : 1);
    const line = c => c < 0.4 ? camber / 0.16 * (0.8 * c - c * c) : camber / 0.36 * (0.2 + 0.8 * c - c * c);
    const out = [];
    for (let i = cs.length - 1; i >= 0; i--) out.push([cs[i], line(cs[i]) + half(cs[i], i)]);
    for (let i = c0 === 0 ? 1 : 0; i < cs.length; i++) out.push([cs[i], line(cs[i]) - half(cs[i], i)]);
    return out;
  }
  const less = (p, o) => [p[0] - o[0], p[1] - o[1], p[2] - o[2]], plus = (p, o) => [p[0] + o[0], p[1] + o[1], p[2] + o[2]];
  const ZERO = [0, 0, 0], shut = o => Object.assign({ capA: true, capB: true }, o);

  // Wing: straight to 2.6 m, then tapered.
  function wingAt(side, x, c, y) {
    const t = Math.max(0, x - 2.6) / 2.9, chord = 1.62 - 0.47 * t;
    return [side * x, 0.915 + x * 0.02 + y * chord, -0.38 + 0.17 * t + c * chord];
  }
  function wingPiece(g, side, x0, x1, c0, c1, o) {
    const f = foil(c0, c1, 0.12, 0.02);
    g.loft([x0, x1].map(x => f.map(q => less(wingAt(side, x, q[0], q[1]), o))), shut({ uv: p => uvWing(plus(p, o)) }));
  }
  const CUT = { flap: 0.735, aileron: 0.765 };
  // Hinges: start point and the axis, always pointing to +X (or up for the rudder), so + turns the trailing edge down (or right).
  function hinges(side) {
    const h = (x0, x1, c) => {
      const a = wingAt(side, x0, c, -0.03), b = wingAt(side, x1, c, -0.03);
      return { at: a, axis: new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).multiplyScalar(side).normalize() };
    };
    return { flap: h(0.58, 2.58, 0.78), aileron: h(2.62, 5.08, 0.79) };
  }
  function wingFixed(g) {
    const f = foil(0, 1, 0.12, 0.02);
    g.loft([-1, 1].map(s => f.map(q => wingAt(s, 0.56, q[0], q[1]))), shut({ uv: uvWing }));
    for (const s of [-1, 1]) {
      wingPiece(g, s, 0.56, 2.6, 0, CUT.flap - 0.006, ZERO);
      wingPiece(g, s, 2.6, 5.1, 0, CUT.aileron - 0.006, ZERO);
      const tip = [[5.1, 1, 1], [5.38, 1, 1], [5.46, 0.9, 0.7], [5.5, 0.72, 0.25]];
      g.loft(tip.map(([x, c, y]) => f.map(q => wingAt(s, x, 0.45 + (q[0] - 0.45) * c, q[1] * y))), shut({ uv: uvWing }));
    }
  }

  // Tail: fin and rudder by height, tailplane and elevator by distance from the middle.
  const finAt = (y, c, t) => { const k = (y - 0.2) / 1.3, le = 3.72 + 0.9 * k, te = 5.35 + 0.07 * k; return [t * (te - le), y, le + c * (te - le)]; };
  const finHinge = y => { const k = (y - 0.2) / 1.3; return (1.15 - 0.7 * k) / (1.63 - 0.83 * k); };
  const stabAt = (s, x, c, t) => { const k = x / 1.7, le = 4.2 + 0.2 * k, te = 5.28 - 0.06 * k; return [s * x, 0.2 + t * (te - le), le + c * (te - le)]; };
  const stabHinge = x => { const k = x / 1.7; return (0.66 - 0.17 * k) / (1.08 - 0.26 * k); };
  const RUDDER = { at: [0, 0.03, 4.88], axis: new THREE.Vector3(0, 1.3, 0.2).normalize() };
  const ELEVATOR = { at: [0, 0.2, 4.9], axis: new THREE.Vector3(1, 0, 0) };
  const SLIM = [1, 1, 0.75, 0.3];                                           // thickness toward the rounded tip
  function tailFixed(g) {
    g.loft([0.1, 1.35, 1.47, 1.5].map((y, i) => foil(0, finHinge(y) - 0.008, 0.085 * SLIM[i], 0).map(q => finAt(y, q[0], q[1]))), shut({ uv: uvSide }));
    for (const s of [-1, 1]) {
      g.loft([0.02, 1.62, 1.68, 1.7].map((x, i) => foil(0, stabHinge(x) - 0.008, 0.09 * SLIM[i], 0).map(q => stabAt(s, x, q[0], q[1]))), shut({ uv: uvTail }));
    }
    g.rod([0, 0, 4.45], [0, -0.17, 4.6], 0.03, 0.02, 6, { uv: swatch(SW.dark) });
  }
  function rudder(g, o) {
    g.loft([0.03, 1.35, 1.47, 1.5].map((y, i) => foil(finHinge(y), 1, 0.085 * SLIM[i], 0).map(q => less(finAt(y, q[0], q[1]), o))), shut({ uv: p => uvSide(plus(p, o)) }));
  }
  function elevator(g, o) {
    for (const s of [-1, 1]) {
      g.loft([0.09, 1.62, 1.68, 1.7].map((x, i) => foil(stabHinge(x), 1, 0.09 * SLIM[i], 0).map(q => less(stabAt(s, x, q[0], q[1]), o))), shut({ uv: p => uvTail(plus(p, o)) }));
    }
  }
  function fuselage(g) {
    g.loft(rings(0, 17), shut({ uv: uvSide, pick: (i, j) => !isGlass(i, j) }));
    const white = { uv: swatch(SW.body) };
    for (const s of [-1, 1]) {                                              // wing struts with their fittings
      g.rod([s * 0.5, -0.36, 0.08], [s * 2.55, 0.9, 0.12], 0.075, 0.075, 10, { long: [0, 0, 1], flat: 0.36, uv: swatch(SW.body) });
      g.ball([s * 2.53, 0.88, 0.12], 0.09, 0.05, 0.15, 8, 5, white);
      g.ball([s * 0.55, -0.35, 0.08], 0.05, 0.07, 0.14, 8, 5, white);
    }
    g.rod([0, 0.99, 0.5], [0.02, 1.32, 0.72], 0.008, 0.004, 5, { uv: swatch(SW.dark) });
  }
  // Air intakes, exhaust, steps
  function details(g) {
    const m = new THREE.Matrix4(), size = new THREE.Vector3(), hole = (x, y, rx, ry) => {
      m.makeRotationY(Math.PI).scale(size.set(rx, ry, 1)).setPosition(x, y, -2.064);
      g.at(m).disc(0, 0, 0, 1, 18).at(null);
    };
    g.color('#0C0D0E');
    hole(-0.2, 0.03, 0.085, 0.075); hole(0.2, 0.03, 0.085, 0.075); hole(0, -0.2, 0.1, 0.045);
    g.color('#3B3A38').rod([0.2, -0.4, -1.5], [0.23, -0.6, -1.36], 0.034, 0.034, 10);
    g.color('#4A4C4D');
    for (const s of [-1, 1]) g.rod([s * 0.5, -0.44, -0.05], [s * 0.66, -0.62, -0.05], 0.018, 0.018, 6).box(s * 0.66 - 0.06, -0.635, -0.13, s * 0.66 + 0.06, -0.615, 0.03);
  }
  function tyre(g, r, w) {                                                  // around the X axis, centre at the origin
    const ring = (x, k) => { const a = []; for (let i = 0; i < 20; i++) { const t = i / 20 * Math.PI * 2; a.push([x, Math.cos(t) * k, Math.sin(t) * k]); } return a; };
    g.color('#202122').loft([ring(-w * 0.35, r * 0.55), ring(-w * 0.5, r * 0.75), ring(-w * 0.42, r * 0.95), ring(-w * 0.2, r), ring(w * 0.2, r), ring(w * 0.42, r * 0.95), ring(w * 0.5, r * 0.75), ring(w * 0.35, r * 0.55)]);
    g.color('#8E9192').loft([ring(-w * 0.36, r * 0.58), ring(-w * 0.2, r * 0.2), ring(w * 0.2, r * 0.2), ring(w * 0.36, r * 0.58)], shut());
  }
  function fairing(g, c, rx, ry, rz) {                                      // drop shape; the tyre looks out below
    const R = [];
    for (let i = 0; i <= 9; i++) {
      const t = i / 9, z = (-0.75 + t * 1.75) * rz, k = i === 0 || i === 9 ? 0 : Math.pow(Math.sin(Math.PI * Math.pow(t, 0.62)), 0.7), a = [];
      for (let j = 0; j < 12; j++) { const q = j / 12 * Math.PI * 2; a.push([c[0] + Math.cos(q) * rx * k, c[1] + Math.sin(q) * ry * k + (1 - k) * 0.04, c[2] + z]); }
      R.push(a);
    }
    const low = swatch(SW.body)(), top = swatch(SW.teal)();
    g.loft(R, { uv: p => p[1] > c[1] + ry * 0.25 ? top : low });
  }
  const MAIN = [1.27, -0.99, 0.3], NOSE = [0, -1.02, -1.35];                // axles with the leg unloaded
  function mainLeg(g, s) {
    g.rod([s * 0.32, -0.42, 0.26], [s * 1.2, -0.95, 0.3], 0.075, 0.055, 8, { long: [0, 0, 1], flat: 0.3, uv: swatch(SW.body) });
    fairing(g, [s * MAIN[0], -0.93, 0.32], 0.12, 0.2, 0.44);
  }
  function noseStrut(g) {
    g.color('#B4B7B8').rod(less([0, -0.35, -1.45], NOSE), less([0, -0.86, -1.37], NOSE), 0.035, 0.035, 8);
    g.color('#6D7071').rod(less([0, -0.3, -1.46], NOSE), less([0, -0.6, -1.41], NOSE), 0.05, 0.05, 8);
  }
  function blades(g, sides) {                                                      // radius, chord, thickness, pitch in degrees
    const S = [[0.1, 0.075, 0.034, 52], [0.22, 0.115, 0.024, 42], [0.42, 0.14, 0.016, 31], [0.62, 0.128, 0.011, 24], [0.76, 0.1, 0.008, 20], [0.79, 0.095, 0.008, 20], [0.84, 0.06, 0.006, 18], [0.855, 0.02, 0.004, 18]];
    const dark = FS.surfaces.lin('#2A2C2D'), tip = FS.surfaces.lin('#C9A53A');
    for (const s of sides || [1, -1]) {
      g.loft(S.map(([r, c, t, b]) => {
        const ring = [], cb = Math.cos(b * RAD), sb = Math.sin(b * RAD);
        for (let i = 0; i < 10; i++) {
          const q = i / 10 * Math.PI * 2, u = Math.cos(q) * c / 2, v = Math.sin(q) * t / 2;
          ring.push([s * (u * cb + v * sb), s * r, -u * sb + v * cb]);       // leading edge goes to +x at the top, and forward
        }
        return ring;
      }), shut({ col: p => Math.abs(p[1]) > 0.78 ? tip : dark }));
    }
  }
  function spinner(g) {
    const R = [[0.06, 0.155], [0, 0.155], [-0.08, 0.145], [-0.17, 0.115], [-0.25, 0.066], [-0.29, 0.025], [-0.3, 0]];
    g.loft(R.map(([z, r]) => { const a = []; for (let i = 0; i < 20; i++) { const t = i / 20 * Math.PI * 2; a.push([Math.cos(t) * r, Math.sin(t) * r, z]); } return a; }), { capA: true });
  }

  // ---------- cabin ----------
  function cabin(g) {
    const lin = FS.surfaces.lin, roof = lin('#8E897C'), low = lin('#4B4A47'), F = PANEL_Z;
    g.loft(rings(4, 14), shut({ inside: true, pick: (i, j) => !isGlass(i + 4, j), col: p => p[1] > 0.3 ? roof : low }));
    for (const s of [-1, 1]) {                                              // front seats and a bench behind them
      const x = s * 0.25;
      g.color('#5B5348').box(x - 0.2, -0.42, -0.2, x + 0.2, -0.2, 0.3).box(x - 0.19, -0.22, 0.24, x + 0.19, 0.3, 0.33).box(x - 0.11, 0.33, 0.26, x + 0.11, 0.48, 0.32);
    }
    g.box(-0.45, -0.42, 0.85, 0.45, -0.18, 1.3).box(-0.45, -0.2, 1.22, 0.45, 0.24, 1.32);
    // panel with a hood over it
    g.color('#33363A').box(-0.5, -0.17, F - 0.05, 0.5, 0.33, F);
    g.color('#1B1D1E');
    g.poly([[-0.49, 0.348, F + 0.035], [0.49, 0.348, F + 0.035], [0.28, 0.343, -0.9], [-0.28, 0.343, -0.9]]);
    g.poly([[-0.49, 0.322, F + 0.035], [0.49, 0.322, F + 0.035], [0.49, 0.348, F + 0.035], [-0.49, 0.348, F + 0.035]]);
    g.color('#24272A').box(0.085, 0.09, F, 0.29, 0.31, F + 0.008);          // radio stack
    g.color('#3D4145').box(0.31, 0.02, F, 0.47, 0.3, F + 0.006);            // glove box
    g.color('#0F1112').box(0.1, 0.105, F + 0.008, 0.25, 0.14, F + 0.011).box(0.1, 0.15, F + 0.008, 0.25, 0.185, F + 0.011);
    g.color('#A7A9A6');
    for (let i = 0; i < 6; i++) g.box(-0.334 + i * 0.05, 0.046, F, -0.326 + i * 0.05, 0.066, F + 0.022);  // switches
    for (const y of [0.1225, 0.1675]) g.color('#767A7C').rod([0.268, y, F + 0.006], [0.268, y, F + 0.028], 0.009, 0.008, 10);
    g.color('#7C2F28').rod([0.115, -0.02, F], [0.115, -0.02, F + 0.05], 0.005, 0.005, 6).rod([0.115, -0.02, F + 0.05], [0.115, -0.02, F + 0.07], 0.014, 0.014, 10);
  }
  // Trim that makes the cabin look lived in: door panels, posts, visors, compass, levers, the pilot's own legs
  function furnish(g) {
    const { soft, pipe, thighs } = FS.cockpit, F = PANEL_Z;
    for (const s of [-1, 1]) {
      const x = s * 0.53, a = Math.min(x, x - s * 0.05), b = Math.max(x, x - s * 0.05);
      soft(g.color('#8A7B63'), a, -0.44, -0.62, b, 0.2, 0.34, 0.02); soft(g.color('#5F5342'), Math.min(x, x - s * 0.1), -0.1, -0.42, Math.max(x, x - s * 0.1), -0.05, 0.16, 0.02);     // door panel, armrest
      soft(g.color('#4B4236'), Math.min(x - s * 0.05, x - s * 0.075), -0.38, -0.4, Math.max(x - s * 0.05, x - s * 0.075), -0.2, 0.1, 0.012);                                         // pocket
      g.color('#C4C7C6').rod([x - s * 0.06, 0.06, -0.3], [x - s * 0.075, 0.06, -0.2], 0.007, 0.007, 7);                                                                             // handle
      pipe(g.color('#B8AF9C'), [[s * 0.5, 0.28, -0.95], [s * 0.47, 0.55, -0.66], [s * 0.42, 0.78, -0.36]], 0.012);                                                                  // windshield post
      pipe(g, [[s * 0.545, 0.29, -0.3], [s * 0.42, 0.79, -0.27]], 0.014); pipe(g, [[s * 0.55, 0.275, -0.9], [s * 0.555, 0.275, 1.3]], 0.012);
      const v = s * 0.24; g.color('#7E7666').poly([[v - 0.13, 0.755, -0.44], [v + 0.13, 0.755, -0.44], [v + 0.13, 0.785, -0.36], [v - 0.13, 0.785, -0.36]]);                               // sun visor
    }
    pipe(g.color('#B8AF9C'), [[-0.42, 0.785, -0.36], [0, 0.8, -0.37], [0.42, 0.785, -0.36]], 0.018);
    soft(g.color('#17191A'), -0.026, 0.36, -0.9, 0.026, 0.405, -0.85, 0.011); g.color('#D9D6C8').box(-0.018, 0.373, -0.85, 0.018, 0.393, -0.8485); g.color('#A33A2C').box(-0.001, 0.371, -0.8485, 0.001, 0.395, -0.8475);   // compass
    // between the seats: trim wheel, fuel selector, flap lever, mixture
    soft(g.color('#2C2F32'), -0.055, -0.44, F, 0.055, -0.17, -0.42, 0.015); g.color('#111314').rod([-0.012, -0.2, -0.47], [0.012, -0.2, -0.47], 0.055, 0.055, 22);
    g.color('#D9D6C8').box(-0.013, -0.148, -0.474, 0.013, -0.1445, -0.466);
    soft(g.color('#4B4236'), -0.05, -0.44, -0.3, 0.05, -0.1, 0.25, 0.02);
    g.color('#A33A2C').rod([0.1, -0.02, F], [0.1, -0.02, F + 0.05], 0.004, 0.004, 6).ball([0.1, -0.02, F + 0.055], 0.014, 0.014, 0.01, 10, 6);
    g.color('#C4C7C6').box(0.17, -0.045, F, 0.178, 0.02, F + 0.006).color('#E3E2DA').box(0.16, -0.012, F + 0.002, 0.188, 0.0, F + 0.034);
    for (const x of [-0.31, -0.11, 0.13, 0.33]) soft(g.color('#55595B'), x - 0.04, -0.46, F - 0.12, x + 0.04, -0.34, F - 0.08, 0.01);                                              // pedals
    const m = new THREE.Matrix4().makeTranslation(EYE[0], EYE[1], EYE[2]);
    g.at(m); thighs(g, 0, -0.66, '#4A5568', '#5A3F29', 0.24); FS.cockpit.torso(g, { cloth: '#3F4E5E', kind: 'shirt', tie: '#2E3A47', dy: 0.06, back: 0.42 }); g.at(null);
  }
  function yoke(g) {
    g.color('#17191A').rod([0, 0, -0.32], [0, 0, 0], 0.014, 0.014, 8).box(-0.045, -0.03, -0.012, 0.045, 0.03, 0.014);
    for (const s of [-1, 1]) {
      g.rod([s * 0.03, 0, 0], [s * 0.125, -0.012, 0.004], 0.013, 0.013, 8).rod([s * 0.125, -0.014, 0.004], [s * 0.148, 0.075, 0.012], 0.015, 0.013, 8);
    }
  }
  function pilot(g) {
    const x = EYE[0];
    g.color('#3F4E5E').ball([x, 0.08, 0.06], 0.2, 0.27, 0.13, 10, 6);
    g.color('#B98A6B').ball([x, 0.47, 0], 0.082, 0.112, 0.098, 10, 7);
    g.color('#22262A').ball([x, 0.53, 0.012], 0.092, 0.075, 0.108, 10, 6);
    for (const s of [-1, 1]) {
      g.color('#1C1E20').ball([x + s * 0.09, 0.47, 0.005], 0.024, 0.042, 0.035, 8, 5);
      g.color('#3F4E5E').rod([x + s * 0.18, 0.2, 0.03], [x + s * 0.15, 0, -0.42], 0.05, 0.034, 7);
    }
  }

  // ---------- dials ----------
  const DIAL_R = 0.046;
  const D = { asi: 0, alt: 1, vsi: 2, rpm: 3, turn: 4, hdg: 5, eng: 6, label: 7 };
  const cellUV = k => [(k % 4) / 4, 1 - (Math.floor(k / 4) + 1) / 2, (k % 4 + 1) / 4, 1 - Math.floor(k / 4) / 2];
  // Needle angles in degrees, clockwise from the top. The faces below are drawn with the same functions.
  const asiAt = kt => kt < 40 ? kt * 0.75 : 30 + (kt - 40) * 2.2;
  const vsiAt = fpm => 270 + clamp(fpm, -2000, 2000) * 0.08;
  const rpmAt = r => -120 + clamp(r, 0, 3500) / 3500 * 240;

  function dialSheet(c) {
    const cv = document.createElement('canvas'); cv.width = c * 4; cv.height = c * 2;
    const g = cv.getContext('2d'), K = FS.flight.K, R = c / 2, ink = '#EDEAE0', green = '#4E9A4A', red = '#D8382B';
    g.fillStyle = '#101214'; g.fillRect(0, 0, cv.width, cv.height);
    const face = (k, draw) => { g.save(); g.translate((k % 4 + 0.5) * c, (Math.floor(k / 4) + 0.5) * c); draw(); g.restore(); };
    const dir = d => [Math.sin(d * RAD), -Math.cos(d * RAD)];
    const tick = (d, r0, r1, w, col) => { const [x, y] = dir(d); g.strokeStyle = col || ink; g.lineWidth = w * R; g.beginPath(); g.moveTo(x * r0 * R, y * r0 * R); g.lineTo(x * r1 * R, y * r1 * R); g.stroke(); };
    const arc = (d0, d1, r, w, col) => { g.strokeStyle = col; g.lineWidth = w * R; g.beginPath(); g.arc(0, 0, r * R, (d0 - 90) * RAD, (d1 - 90) * RAD); g.stroke(); };
    const text = (s, x, y, size) => { g.fillStyle = ink; g.font = `600 ${size * R}px Bahnschrift, "Segoe UI", Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x * R, y * R); };
    const num = (s, d, r, size) => { const [x, y] = dir(d); text(s, x * r, y * r, size); };
    face(D.asi, () => {
      arc(asiAt(K.Vs1 * KT), asiAt(K.Vno * KT), 0.92, 0.07, green);
      arc(asiAt(K.Vno * KT), asiAt(K.Vne * KT), 0.92, 0.07, '#D9B63C');
      arc(asiAt(K.Vs0 * KT), asiAt(K.Vfe * KT), 0.85, 0.05, ink);
      for (let v = 40; v <= 180; v += 5) tick(asiAt(v), v % 10 ? 0.86 : 0.78, 0.95, v % 10 ? 0.015 : 0.025);
      tick(asiAt(K.Vne * KT), 0.72, 0.97, 0.05, red);
      for (let v = 40; v <= 180; v += 20) num(String(v), asiAt(v), 0.6, 0.19);
      text('KNOTS', 0, 0.28, 0.13); text('AIRSPEED', 0, -0.26, 0.11);
    });
    face(D.alt, () => {
      for (let i = 0; i < 50; i++) tick(i * 7.2, i % 5 ? 0.88 : 0.8, 0.96, i % 5 ? 0.014 : 0.028);
      for (let i = 0; i < 10; i++) num(String(i), i * 36, 0.65, 0.24);
      text('ALT', 0, -0.3, 0.14); text('FEET', 0, 0.3, 0.12);
    });
    face(D.vsi, () => {
      for (let v = -2000; v <= 2000; v += 100) tick(vsiAt(v), v % 500 ? 0.88 : 0.78, 0.96, v % 500 ? 0.014 : 0.028);
      for (const v of [500, 1000, 1500]) { num(String(v / 100), vsiAt(v), 0.62, 0.2); num(String(v / 100), vsiAt(-v), 0.62, 0.2); }
      num('0', 270, 0.62, 0.22); num('20', 90, 0.62, 0.19);
      text('CLIMB', 0, -0.24, 0.12); text('100 FT/MIN', 0, 0.26, 0.1);
    });
    face(D.rpm, () => {
      arc(rpmAt(2100), rpmAt(2700), 0.92, 0.07, green);
      for (let v = 0; v <= 3500; v += 100) tick(rpmAt(v), v % 500 ? 0.88 : 0.78, 0.96, v % 500 ? 0.014 : 0.028);
      tick(rpmAt(2700), 0.72, 0.97, 0.05, red);
      for (let v = 0; v <= 3500; v += 500) num(String(v / 100), rpmAt(v), 0.62, 0.2);
      text('RPM', 0, 0.32, 0.15); text('x 100', 0, 0.5, 0.11);
    });
    face(D.turn, () => {
      for (const s of [-1, 1]) { tick(s * 90, 0.76, 0.95, 0.045); tick(s * 110, 0.76, 0.95, 0.045); }
      text('L', -0.72, 0.52, 0.18); text('R', 0.72, 0.52, 0.18); text('2 MIN', 0, 0.72, 0.12); text('TURN', 0, -0.55, 0.13);
      g.fillStyle = '#D9D6C8'; g.fillRect(-0.42 * R, 0.4 * R, 0.84 * R, 0.17 * R);
      g.fillStyle = '#101214'; for (const s of [-1, 1]) g.fillRect((s * 0.115 - 0.01) * R, 0.4 * R, 0.02 * R, 0.17 * R);
    });
    face(D.hdg, () => {
      for (let d = 0; d < 360; d += 5) tick(d, d % 10 ? 0.86 : 0.78, 0.94, d % 10 ? 0.014 : 0.026);
      for (let d = 0; d < 360; d += 30) {
        g.save(); g.rotate(d * RAD);
        text(['N', '3', '6', 'E', '12', '15', 'S', '21', '24', 'W', '30', '33'][d / 30], 0, -0.62, 0.21);
        g.restore();
      }
    });
    face(D.eng, () => {
      text('FUEL', 0, -0.72, 0.13); text('OIL', 0, 0.76, 0.13);
      for (const [x, y, a, b, n] of [[-0.42, -0.2, 'E', 'F', 'L'], [0.42, -0.2, 'E', 'F', 'R'], [-0.42, 0.42, 'C', 'H', 'TEMP'], [0.42, 0.42, 'L', 'H', 'PRESS']]) {
        g.save(); g.translate(x * R, y * R);
        arc(-60, 60, 0.36, 0.03, ink); arc(-10, 45, 0.36, 0.05, green);
        text(a, -0.36, -0.06, 0.13); text(b, 0.36, -0.06, 0.13); text(n, 0, 0.1, 0.12);
        g.restore();
      }
    });
    face(D.label, () => {
      g.fillStyle = '#33363A'; g.fillRect(-R, -R, c, c);
      ['MASTER', 'PUMP', 'BEACON', 'STROBE', 'NAV', 'LAND'].forEach((t, i) => text(t, -0.8333 + i * 0.3333, 0, 0.074));
    });
    return picture(cv);
  }
  function horizonSheet(c) {                                                 // 120 degrees from top to bottom, the middle is level
    const cv = document.createElement('canvas'); cv.width = c; cv.height = c * 2;
    const g = cv.getContext('2d'), deg = c * 2 / 120;
    g.fillStyle = '#3C7DB4'; g.fillRect(0, 0, c, c);
    g.fillStyle = '#6E4F33'; g.fillRect(0, c, c, c);
    g.fillStyle = '#F1EEE4'; g.fillRect(0, c - c * 0.008, c, c * 0.016);
    g.font = `600 ${c * 0.062}px Bahnschrift, "Segoe UI", Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let d = -50; d <= 50; d += 5) {
      if (!d) continue;
      const w = d % 10 ? 0.09 : 0.2, y = c - d * deg;
      g.fillRect(c * (0.5 - w / 2), y - c * 0.005, c * w, c * 0.01);
      if (d % 10 === 0) { g.fillText(String(Math.abs(d)), c * 0.34, y); g.fillText(String(Math.abs(d)), c * 0.66, y); }
    }
    const t = picture(cv);
    t.center.set(0.5, 0.5); t.repeat.set(0.84, 0.42);
    return t;
  }
  // Turning propeller seen as a faint disc: denser near the hub, two soft blade shadows, light tip ring.
  function discSheet() {
    const N = 256, cv = document.createElement('canvas'); cv.width = cv.height = N;
    const g = cv.getContext('2d'), im = g.createImageData(N, N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const dx = (x - 127.5) / 127.5, dy = (y - 127.5) / 127.5, r = Math.hypot(dx, dy), o = (y * N + x) * 4;
      const blade = Math.pow(Math.abs(dy / r), 10), ring = step(0.9, 0.93, r) * (1 - step(0.965, 0.99, r));
      const a = (0.42 + 0.58 * blade) * (1 - 0.45 * r) * (1 - step(0.96, 0.995, r));
      im.data[o] = 255; im.data[o + 1] = 255 - 40 * ring; im.data[o + 2] = 255 - 150 * ring;
      im.data[o + 3] = 255 * clamp(a + ring * 0.12, 0, 1);
    }
    g.putImageData(im, 0, 0);
    return picture(cv);
  }

  // ---------- materials: glossy with the sky mirrored in them, or plain when there is no env map ----------
  let M = null;
  function materials() {
    const env = FS.sky.env, small = FS.quality === 'potato' || FS.quality === 'low';
    const patch = m => FS.sky.patchLit(m, { key: 'plane' });
    const std = (o, rough, metal) => patch(env ? new THREE.MeshStandardMaterial(Object.assign({ envMap: env, roughness: rough, metalness: metal || 0 }, o)) : new THREE.MeshLambertMaterial(o));
    const glow = o => patch(new THREE.MeshLambertMaterial(Object.assign({ emissive: 0xffffff, emissiveIntensity: 0.16 }, o)));
    const dial = dialSheet(small ? 256 : 384), horizon = horizonSheet(256);
    M = {
      paint: std({ map: paintSheet(small ? 0.5 : 1) }, 0.3),
      trim: std({ vertexColors: true }, 0.6),
      metal: std({ color: env ? 0xb9bbbd : 0x9a9c9e }, 0.28, 1),
      glass: std({ color: 0x1c2a2e, transparent: true, opacity: 0.34, depthWrite: false }, 0.05),
      disc: std({ color: 0x55585a, transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, map: discSheet() }, 1),
      cabin: patch(new THREE.MeshLambertMaterial({ vertexColors: true })),
      dial: glow({ map: dial, emissiveMap: dial }),
      horizon: glow({ map: horizon, emissiveMap: horizon }),
      white: glow({ color: 0xf0ede2, emissive: 0xf0ede2 }),
      orange: glow({ color: 0xe08a2c, emissive: 0xe08a2c }),
    };
  }

  // ---------- putting it together ----------
  const parts = {};
  let group = null, radio = null, lights = null;
  const eye = new THREE.Vector3(EYE[0], EYE[1], EYE[2]);
  const build = (...fns) => { const g = new FS.surfaces.Mesher(); for (const f of fns) f(g); return g.build(); };
  function add(geo, mat, o) {
    const m = new THREE.Mesh(geo, mat);
    o = o || {};
    if (o.at) m.position.fromArray(o.at);
    m.castShadow = o.cast !== false; m.receiveShadow = true;
    if (o.order) m.renderOrder = o.order;
    (o.to || group).add(m);
    return m;
  }
  function node(at, to) { const n = new THREE.Group(); n.position.fromArray(at); (to || group).add(n); return n; }

  function create(scene) {
    materials();
    group = new THREE.Group();
    add(build(fuselage, wingFixed, tailFixed), M.paint);
    add(build(details), M.trim);
    add(FS.craft.build(g => FS.craft.sideMark(g, ST.map(s => [s[0], s[1], s[2], s[4], s[5]]), FS.craft.codeOf('prop'), 2.75, 0.07, 1.05, 0.2)), FS.craft.markings(), { cast: false, order: 3 });   // registration
    add(build(g => g.loft(rings(0, 17), { pick: isGlass })), M.glass, { cast: false, order: 7 });

    // control surfaces: each turns about its own hinge line
    const hinge = (h, make) => ({ m: add(build(g => make(g, h.at)), M.paint, { at: h.at }), axis: h.axis });
    parts.flaps = []; parts.ail = [];
    for (const s of [-1, 1]) {
      const h = hinges(s);
      parts.flaps.push(hinge(h.flap, (g, o) => wingPiece(g, s, 0.58, 2.58, CUT.flap, 1, o)));
      parts.ail.push(hinge(h.aileron, (g, o) => wingPiece(g, s, 2.62, 5.08, CUT.aileron, 1, o)));
    }
    parts.elev = hinge(ELEVATOR, elevator);
    parts.rud = hinge(RUDDER, rudder);

    // gear: the whole leg moves up a little under load
    const nose = node(NOSE);
    add(build(g => fairing(g, less([0, -0.96, -1.33], NOSE), 0.105, 0.18, 0.36)), M.paint, { to: nose });
    add(build(noseStrut), M.trim, { to: nose });
    parts.gear = [nose];
    parts.wheels = [add(build(g => tyre(g, 0.18, 0.13)), M.trim, { to: nose })];
    for (const s of [-1, 1]) {
      const leg = node(ZERO);
      add(build(g => mainLeg(g, s)), M.paint, { to: leg });
      parts.gear.push(leg);
      parts.wheels.push(add(build(g => tyre(g, 0.21, 0.15)), M.trim, { to: leg, at: [s * MAIN[0], MAIN[1], MAIN[2]] }));
    }

    parts.prop = node([0, 0, PROP_Z]);
    add(build(spinner), M.metal, { to: parts.prop });
    parts.blades = add(build(blades), M.trim, { to: parts.prop });
    parts.disc = add(build(g => g.disc(0, 0, -0.02, 0.86, 48)), M.disc, { at: [0, 0, PROP_Z], cast: false, order: 6 });

    add(build(cabin), M.cabin, { cast: false });
    parts.trim = add(build(furnish), M.cabin, { cast: false });
    parts.pilot = add(build(pilot), M.cabin, { cast: false });
    parts.yokes = [EYE[0], 0.24].map(x => add(build(yoke), M.cabin, { at: [x, -0.035, -0.5], cast: false }));
    parts.arms = FS.cockpit.arms(parts.trim, M.cabin, ['#B98A6B', '#3F4E5E'], [1, -1].map(s => ({ side: s, on: parts.yokes[0], how: 'grip', at: [s * 0.137, 0.03, 0.008] })), { x: EYE[0], y: EYE[1], z: EYE[2], dy: 0.06, W: 0.4 });
    parts.throttle = add(build(g => g.color('#141617').rod([0, 0, -0.08], ZERO, 0.006, 0.006, 6).rod(ZERO, [0, 0, 0.028], 0.018, 0.016, 12)), M.cabin, { at: [0.045, -0.02, PANEL_Z + 0.03], cast: false });
    panel();
    lamps();
    scene.add(group);
    parts.disc.userData.loose = true;
    let edge = null; return { group, eye, update, inside: { hides(x, y, z) { return (edge || (edge = FS.cockpit.rim([parts.trim.geometry], EYE[0], EYE[1], EYE[2])))(x, y, z); } }, rigInfo: () => ({ eye, engines: [[0, 0, PROP_Z + 0.5]], legs: parts.gear }) };
  }

  function panel() {
    const F = PANEL_Z, still = { cast: false }, dial = {};
    const X = [EYE[0] - 0.11, EYE[0], EYE[0] + 0.11, 0.023], Y = [0.257, 0.147];
    const place = { asi: [0, 0], att: [1, 0], alt: [2, 0], eng: [3, 0], turn: [0, 1], hdg: [1, 1], vsi: [2, 1], rpm: [3, 1] };
    const spot = k => [X[place[k][0]], Y[place[k][1]]];
    const at = (x, y, z) => ({ at: [x, y, F + z], cast: false });
    add(build(g => { g.color('#0B0C0D'); for (const k in place) { const p = spot(k); g.disc(p[0], p[1], F + 0.002, DIAL_R + 0.006, 32); } }), M.cabin, still);
    add(build(g => {
      for (const k of ['asi', 'alt', 'vsi', 'rpm', 'turn', 'eng']) { const p = spot(k); g.disc(p[0], p[1], F + 0.004, DIAL_R, 32, cellUV(D[k])); }
      const u = cellUV(D.label), z = F + 0.002;                             // names of the switches
      g.poly([[-0.355, 0.071, z], [-0.055, 0.071, z], [-0.055, 0.089, z], [-0.355, 0.089, z]], 0, 0, 0,
        p => [mix(u[0], u[2], (p[0] + 0.355) / 0.3), mix(u[1], u[3], 0.5 + 0.06 * ((p[1] - 0.08) / 0.018))]);
    }), M.dial, still);

    // hands: thin, pointing up, turning about the middle of the dial
    const hand = (len, wide) => build(g => {
      g.poly([[-wide, -len * 0.25, 0], [wide, -len * 0.25, 0], [wide * 0.8, len * 0.82, 0], [0, len, 0], [-wide * 0.8, len * 0.82, 0]]);
      g.disc(0, 0, 0.0004, wide * 2.4, 12);
    });
    const long = hand(0.039, 0.0013), short = hand(0.025, 0.0026), tiny = hand(0.0145, 0.0008);
    const put = (geo, k, z) => { const p = spot(k); return add(geo, M.white, at(p[0], p[1], z)); };
    dial.asi = put(long, 'asi', 0.007);
    dial.vsi = put(long, 'vsi', 0.007);
    dial.rpm = put(long, 'rpm', 0.007);
    dial.alt1 = put(short, 'alt', 0.006);
    dial.alt = put(long, 'alt', 0.008);
    dial.eng = [[-0.42, 0.2], [0.42, 0.2], [-0.42, -0.42], [0.42, -0.42]].map(([x, y]) => {
      const p = spot('eng'); return add(tiny, M.white, at(p[0] + x * DIAL_R, p[1] + y * DIAL_R, 0.007));
    });
    const flat = (g, x0, y0, x1, y1) => g.poly([[x0, y0, 0], [x1, y0, 0], [x1, y1, 0], [x0, y1, 0]]);
    const mark = g => g.poly([[0, DIAL_R - 0.008, 0], [0.0035, DIAL_R, 0], [-0.0035, DIAL_R, 0]]);
    // turning compass card with a fixed plane on it
    let p = spot('hdg');
    dial.card = add(build(g => g.disc(0, 0, 0, DIAL_R, 32, cellUV(D.hdg))), M.dial, at(p[0], p[1], 0.004));
    add(build(mark, g => { flat(g, -0.0011, -0.011, 0.0011, 0.013); flat(g, -0.012, 0.0005, 0.012, 0.0035); flat(g, -0.005, -0.0105, 0.005, -0.008); }), M.orange, at(p[0], p[1], 0.007));
    // artificial horizon: the picture slides and turns, the small plane stays
    p = spot('att');
    add(build(g => g.disc(0, 0, 0, DIAL_R, 40)), M.horizon, at(p[0], p[1], 0.004));
    add(build(mark, g => { flat(g, -0.026, -0.0011, -0.009, 0.0011); flat(g, 0.009, -0.0011, 0.026, 0.0011); flat(g, -0.0014, -0.0014, 0.0014, 0.0014); }), M.orange, at(p[0], p[1], 0.008));
    // turn coordinator: little plane and ball
    p = spot('turn');
    dial.turn = add(build(g => { flat(g, -0.031, -0.001, 0.031, 0.001); g.disc(0, 0, 0.0002, 0.0045, 12); flat(g, -0.0009, 0, 0.0009, 0.012); }), M.white, at(p[0], p[1] + 0.004, 0.007));
    dial.ball = add(build(g => g.color('#0A0A0B').disc(0, 0, 0, 0.0036, 14)), M.cabin, at(p[0], p[1] - 0.0223, 0.006));
    dial.ballX = p[0];
    parts.dial = dial;

    // radio display: the only picture that is drawn again in flight
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128;
    const tex = picture(cv); tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter;
    const mat = FS.sky.patchLit(new THREE.MeshLambertMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.5 }), { key: 'plane' });
    const z = F + 0.012;
    add(build(g => g.poly([[0.1, 0.2, z], [0.275, 0.2, z], [0.275, 0.2875, z], [0.1, 0.2875, z]], 0, 0, 0,
      q => [(q[0] - 0.1) / 0.175, (q[1] - 0.2) / 0.0875])), mat, still);
    radio = { g: cv.getContext('2d'), tex, shown: '', wait: 0 };
  }

  function lamps() {
    const ball = new THREE.SphereGeometry(0.035, 8, 6), lamp = (hex, x, y, z) => {
      const m = new THREE.Mesh(ball, FS.sky.patchLit(new THREE.MeshBasicMaterial({ color: hex }), { key: 'lamp' }));
      m.position.set(x, y, z); group.add(m);
      return m;
    };
    lamp(0xff2a1e, -5.5, 1.02, 0.1); lamp(0x22ff62, 5.5, 1.02, 0.1); lamp(0xffffff, 0, 0.32, 5.36);
    lights = { beacon: lamp(0xff2418, 0, 1.53, 5.0), left: lamp(0xffffff, -5.5, 1.02, 0.2), right: lamp(0xffffff, 5.5, 1.02, 0.2) };
  }

  // ---------- every frame ----------
  let t = 0, propTurn = 0;
  const squash = [0, 0, 0], ease = { e: 0, a: 0, r: 0 };
  const two = n => (n < 10 ? '0' : '') + n;
  const swing = (h, angle) => h.m.quaternion.setFromAxisAngle(h.axis, angle);

  // How far a leg is pressed in by the load on it: the same spring as in flight.js, solved backwards.
  function legTravel(N, soft) {
    const K = FS.flight.K, F = N / soft;
    let x = Math.min(F / K.LEG_K, K.LEG_X);
    for (let i = 0; i < 3; i++) { const q = x / K.LEG_X; x -= (K.LEG_K * x * (1 + q * q) - F) / (K.LEG_K * (1 + 3 * q * q)); }
    return clamp(x, 0, 0.22);
  }

  function update(S, dt, cockpit) {
    if (!group) return;
    t += dt;
    group.position.set(S.p.x - FS.origin.x, S.p.y, S.p.z - FS.origin.z);
    group.quaternion.set(S.q.x, S.q.y, S.q.z, S.q.w);

    const f = S.flapPos || 0, flap = (f < 1 ? f * 14 : 14 + (f - 1) * 18) * RAD;
    const chase = (k, v, rate) => { ease[k] += (v - ease[k]) * (1 - Math.exp(-dt * rate)); return ease[k]; }, E = chase('e', S.e, 14), A = chase('a', S.a, 14), Rd = chase('r', S.r, 11);
    swing(parts.flaps[0], flap); swing(parts.flaps[1], flap);
    swing(parts.ail[0], A * 19 * RAD); swing(parts.ail[1], -A * 19 * RAD);     // roll right: left one down, right one up
    swing(parts.elev, (-E * 23 - (S.trim || 0) * 3) * RAD);
    swing(parts.rud, Rd * 24 * RAD);

    for (let i = 0; i < 3; i++) {
      const to = legTravel(S.wheelLoad[i] || 0, i === 0 ? FS.flight.K.NOSE_K : 1);
      squash[i] += (to - squash[i]) * Math.min(1, dt * 25);
      parts.gear[i].position.y = (i === 0 ? NOSE[1] : 0) + squash[i];
      parts.wheels[i].rotation.x = -S.wheelSpin;
    }
    parts.gear[0].rotation.y = S.onGround ? -S.r * 0.35 : 0;

    const rpm = S.crashed ? 0 : S.rpm || 0, blur = step(650, 1150, rpm);
    propTurn = (propTurn + (blur > 0.5 ? 5 : rpm / 60 * Math.PI * 2) * dt) % (Math.PI * 2);
    parts.prop.rotation.z = parts.disc.rotation.z = -propTurn;              // clockwise seen by the pilot
    parts.blades.visible = blur < 0.5;
    parts.disc.visible = blur > 0;
    M.disc.opacity = blur * (cockpit ? 0.16 : 0.42);
    parts.pilot.visible = !cockpit; parts.trim.visible = !!cockpit;

    for (const y of parts.yokes) { y.position.z = -0.5 + 0.075 * E; y.rotation.z = -A * 1.1; } if (cockpit) parts.arms();
    parts.throttle.position.z = PANEL_Z + 0.03 + 0.06 * (1 - (S.thr || 0));

    M.dial.emissiveIntensity = M.horizon.emissiveIntensity = M.white.emissiveIntensity = M.orange.emissiveIntensity = 0.16 + 0.3 * (FS.sky.night || 0);
    lights.beacon.visible = !FS.unlit && t % 1.2 < 0.12;
    lights.left.visible = lights.right.visible = !FS.unlit && t % 1.4 < 0.05;
    instruments(S, dt, rpm);
  }

  const turn = (m, deg) => { m.rotation.z = -deg * RAD; };
  function instruments(S, dt, rpm) {
    const d = parts.dial, ft = Math.max(0, S.alt * FT);
    turn(d.asi, asiAt(clamp(S.ias * KT, 0, 182)));
    turn(d.alt, (ft * 0.36) % 360); turn(d.alt1, (ft * 0.036) % 360);
    turn(d.vsi, vsiAt(S.vs * FT * 60));
    turn(d.rpm, rpmAt(rpm));
    d.card.rotation.z = S.hdg * RAD;
    turn(d.eng[0], 28); turn(d.eng[1], 22);
    turn(d.eng[2], -8 + 20 * Math.min(1, rpm / 2400)); turn(d.eng[3], rpm < 100 ? -60 : 8 + 24 * Math.min(1, rpm / 2400));
    const bank = S.bank * RAD, cp = Math.max(0.2, Math.cos(S.pitch * RAD));
    const rate = (S.w.x * Math.sin(bank) - S.w.y * Math.cos(bank)) / cp / RAD;   // degrees per second to the right
    turn(d.turn, clamp(rate / 3 * 20, -38, 38));
    d.ball.position.x = d.ballX + clamp((S.onGround ? 0 : S.beta || 0) * 0.11, -0.0155, 0.0155);
    M.horizon.map.rotation = bank;
    M.horizon.map.offset.y = clamp(S.pitch, -34, 34) / 120;

    if ((radio.wait -= dt) > 0) return;
    radio.wait = 0.3;
    const hour = FS.sky.hour || 0, hh = Math.floor(hour) % 24, mm = Math.floor((hour - Math.floor(hour)) * 60);
    const a = `GS ${Math.round(Math.hypot(S.v.x, S.v.z) * KT)} KT`, b = `${two(hh)}:${two(mm)}  FLAP ${Math.round(S.flapPos || 0)}`;
    if (a + b === radio.shown) return;
    radio.shown = a + b;
    const g = radio.g;
    g.fillStyle = '#0A1210'; g.fillRect(0, 0, 256, 128);
    g.fillStyle = '#8FE3B4'; g.font = '600 46px Bahnschrift, Consolas, monospace'; g.textBaseline = 'middle'; g.textAlign = 'left';
    g.fillText(a, 14, 38, 230);
    g.font = '600 32px Bahnschrift, Consolas, monospace'; g.fillText(b, 14, 92, 230);
    radio.tex.needsUpdate = true;
  }

  // Body only, for other planes of this kind in the air
  function lite() {
    const own = group, g = group = new THREE.Group();
    add(build(fuselage, wingFixed, tailFixed, g => { for (const s of [-1, 1]) mainLeg(g, s); }), M.paint);
    for (const s of [-1, 1]) for (const [h, x0, x1, c] of [[hinges(s).flap, 0.58, 2.58, CUT.flap], [hinges(s).aileron, 2.62, 5.08, CUT.aileron]]) add(build(q => wingPiece(q, s, x0, x1, c, 1, h.at)), M.paint, { at: h.at });
    add(build(q => elevator(q, ELEVATOR.at)), M.paint, { at: ELEVATOR.at });
    add(build(q => rudder(q, RUDDER.at)), M.paint, { at: RUDDER.at });
    add(build(q => q.loft(rings(0, 17), { pick: isGlass })), M.glass, { cast: false, order: 7 });
    add(build(q => q.color('#9E2B1F').box(-5.52, 0.98, -0.3, -4.9, 1.06, 0.9).box(4.9, 0.98, -0.3, 5.52, 1.06, 0.9)), M.trim);   // red tips: not a friend
    add(build(spinner), M.metal, { at: [0, 0, PROP_Z] });
    add(build(q => q.disc(0, 0, -0.02, 0.86, 32)), M.disc, { at: [0, 0, PROP_Z], cast: false, order: 6 });
    group = own;
    return { group: g, eye, rigInfo: () => ({ eye, engines: [[0, 0, PROP_Z + 0.5]], legs: [] }) };
  }

  // Spinner, blades and blur disc for the other propeller planes; 0.86 m radius, the hub at the origin
  let hub = null;
  function propeller(n) {
    if (!M) materials();
    if (!hub) hub = [build(spinner), build(q => blades(q)), build(q => q.disc(0, 0, -0.02, 0.86, 48))];
    const g = new THREE.Group(), odd = n % 2 === 1, one = odd ? hub[3] || (hub[3] = build(q => blades(q, [1]))) : hub[1], blade = add(one, M.trim, { to: g }), disc = add(hub[2], M.disc, { to: g, cast: false, order: 6 });
    if (odd) for (let i = 1; i < n; i++) add(one, M.trim, { to: blade }).rotation.z = i * Math.PI * 2 / n;
    else for (let i = 1; i < (n || 2) / 2; i++) add(hub[1], M.trim, { to: blade }).rotation.z = i * Math.PI * 2 / (n || 2);     // more blades: the same pair, turned
    add(hub[0], M.metal, { to: g });
    let a = 0;
    return { group: g, update(rpm, dt, cockpit) {
      const blur = step(650, 1150, rpm);
      a = (a + (blur > 0.5 ? 5 : rpm / 60 * Math.PI * 2) * dt) % (Math.PI * 2);
      g.rotation.z = -a; blade.visible = blur < 0.5; disc.visible = blur > 0;
      M.disc.opacity = blur * (cockpit ? 0.16 : 0.42);
    } };
  }

  FS.plane = { create, update, lite, propeller, shapes: () => [build(cabin), build(furnish)] };   // shapes: for tools/preview.cjs
})();
