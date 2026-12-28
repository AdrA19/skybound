// Cockpits for every plane. All positions are measured from the pilot's eye: -Z forward, +X right, +Y up, metres.
// Nothing may come closer than 0.3 m to the eye (the camera's near plane in cockpit view).
(function () {
  'use strict';
  const RAD = Math.PI / 180, KT = 1.943844, FT = 3.28084;
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const small = () => FS.quality === 'potato' || FS.quality === 'low';

  // ---------- shapes ----------
  function ring(x0, y0, x1, y1, z, e, n) {                   // rounded rectangle, e = how square
    const out = [], cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, w = (x1 - x0) / 2, h = (y1 - y0) / 2;
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n * Math.PI * 2, c = Math.cos(t), s = Math.sin(t);
      out.push([cx + Math.sign(c) * Math.pow(Math.abs(c), 2 / e) * w, cy + Math.sign(s) * Math.pow(Math.abs(s), 2 / e) * h, z]);
    }
    return out;
  }
  // Box with soft edges
  function soft(g, x0, y0, z0, x1, y1, z1, r) {
    const R = r || 0.012, k = [[z0, R], [z0 + R * 0.35, R * 0.3], [z0 + R, 0], [z1 - R, 0], [z1 - R * 0.35, R * 0.3], [z1, R]];
    return g.loft(k.map(([z, d]) => ring(x0 + d, y0 + d, x1 - d, y1 - d, z, 9, 20)), { capA: true, capB: true });
  }
  // Tube through points
  function pipe(g, pts, r) { for (let i = 0; i < pts.length - 1; i++) { g.rod(pts[i], pts[i + 1], r, r, 7); if (i) g.ball(pts[i], r, r, r, 7, 4); } return g; }
  const quad = (g, a, b, c, d) => g.poly([a, b, c, d]);
  // Four corners as [left bottom, right bottom, right top, left top] seen by the pilot, with the field c = [u0, v0, u1, v1] of a picture on it
  const face = (g, p, c) => { const u = [[c[0], c[1]], [c[2], c[1]], [c[2], c[3]], [c[0], c[3]]]; let i = 0; return g.poly(p, 0, 0, 0, () => u[i++]); };
  const half = k => [k * 0.5 + 0.002, 0.004, k * 0.5 + 0.498, 0.996];
  // Darker toward the floor and in the corners under the panel, as if light only came through the windows
  function shade(geo, low, high) {
    const p = geo.attributes.position.array, c = geo.attributes.color.array;
    for (let i = 0; i < p.length; i += 3) {
      const t = clamp((p[i + 1] - low) / (high - low), 0, 1), k = 0.3 + 0.7 * t * t * (3 - 2 * t);
      c[i] *= k; c[i + 1] *= k; c[i + 2] *= k;
    }
    return geo;
  }

  // ---------- small parts ----------
  const knob = (g, x, y, z, r, col) => g.color(col || '#1A1C1E').rod([x, y, z], [x, y, z + r * 1.3], r, r * 0.86, 12).color('#D8D6CC').box(x - r * 0.08, y, z + r * 1.3, x + r * 0.08, y + r * 0.8, z + r * 1.36);
  function toggles(g, x, y, z, n, step) { for (let i = 0; i < n; i++) { g.color('#101213').box(x + i * step - 0.006, y - 0.008, z, x + i * step + 0.006, y + 0.008, z + 0.003); g.color('#B9BCBC').rod([x + i * step, y, z], [x + i * step, y + (i % 3 ? 0.007 : -0.007), z + 0.02], 0.0024, 0.0034, 6); } }

  // Places one part: x, y, z from the eye, tilt = degrees the face looks up, yaw = degrees it looks to the right
  const spot = (x, y, z, tilt, yaw) => new THREE.Matrix4().makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-(tilt || 0) * RAD, (yaw || 0) * RAD, 0, 'YXZ')));
  const sheet = (g, w, h, z, c) => face(g, [[-w, -h, z], [w, -h, z], [w, h, z], [-w, h, z]], c);

  // The pilot (legs, hands, sleeves) and small loose things go into a mesh of their own: it keeps its colours when the cabin is painted black
  let BODY = null; const mixed = (c, k, to) => '#' + new THREE.Color(c).lerp(new THREE.Color(to || (k < 0 ? '#000000' : '#ffffff')), Math.abs(k)).getHexString();
  // A limb: points with a radius each, round at every joint
  function limb(g, p, n) { for (let i = 0; i < p.length; i++) { const a = p[i], b = p[i + 1]; g.ball([a[0], a[1], a[2]], a[3], a[3], a[3], n || 10, 6); if (b) g.rod([a[0], a[1], a[2]], [b[0], b[1], b[2]], a[3], b[3], n || 10); } return g; }
  function thighs(g0, x, y, col, boot, shin) {
    const g = BODY || g0, l = shin || 0.36, dark = mixed(col, -0.3), light = mixed(col, 0.12), jet = !shin;                       // the pilot's own legs
    for (const s of [-1, 1]) {
      const kx = x + s * 0.13, ky = y + 0.05;
      limb(g.color(col), [[x + s * 0.1, y, 0.08, 0.092], [x + s * 0.106, y + 0.012, -0.1, 0.09], [x + s * 0.118, y + 0.03, -0.29, 0.079], [kx, ky, -0.44, 0.069]], 16); g.ball([kx, ky + 0.004, -0.465], 0.069, 0.066, 0.066, 16, 9);
      limb(g, [[kx, ky - 0.02, -0.49, 0.06], [x + s * 0.125, y - l * 0.5, -0.6, 0.057], [x + s * 0.12, y - l, -0.72, 0.046]], 14);
      for (const [z, r, h] of [[-0.03, 0.094, 0.003], [-0.19, 0.0885, 0.02], [-0.35, 0.0785, 0.036]]) g.color(dark).rod([x + s * 0.112, y + h, z], [x + s * 0.113, y + h + 0.001, z - 0.008], r, r, 16);        // folds of the cloth
      if (jet) { for (let i = 0; i < 9; i++) g.color('#8B9092').box(x + s * 0.052 + (i % 2) * 0.002, y + 0.066 + i * 0.0022, -0.06 - i * 0.034, x + s * 0.058 + (i % 2) * 0.002, y + 0.0705 + i * 0.0022, -0.086 - i * 0.034); soft(g.color(light), x + s * 0.17 - 0.012, y - 0.03, -0.31, x + s * 0.17 + 0.03, y + 0.045, -0.15, 0.01); }          // zip and thigh pocket
      const bx = x + s * 0.12, by = y - l; limb(g.color(boot), [[bx, by + 0.05, -0.7, 0.051], [bx, by - 0.02, -0.73, 0.05]], 14); soft(g, bx - 0.045, by - 0.095, -0.95, bx + 0.045, by - 0.02, -0.67, 0.022); soft(g.color(mixed(boot, 0.12)), bx - 0.048, by - 0.108, -0.955, bx + 0.048, by - 0.09, -0.665, 0.006); for (let i = 0; i < 4; i++) g.color('#8C8A80').rod([bx - 0.024, by - 0.012 + i * 0.012, -0.8 + i * 0.022], [bx + 0.024, by - 0.012 + i * 0.012, -0.8 + i * 0.022], 0.0028, 0.0028, 6);
    }
    if (jet) {                                       // kneeboard on the right leg: strap, clip, sheet of paper with notes, pencil. Lap belt with its buckle
      const kx = x + 0.112, ky = y + 0.121; g.color('#23272A').rod([x + 0.111, y + 0.022, -0.2], [x + 0.111, y + 0.022, -0.225], 0.091, 0.091, 18); const q = (a, b, h, c, d) => { const Y = z => ky + (-0.29 - z) * -0.09 + h; g.color(d); g.poly([[kx - a, Y(c[0]), c[0]], [kx + a, Y(c[0]), c[0]], [kx + a, Y(c[1]), c[1]], [kx - a, Y(c[1]), c[1]]]); };
      soft(g.color('#2B3033'), kx - 0.062, ky - 0.012, -0.36, kx + 0.062, ky + 0.004, -0.17, 0.004); g.color('#E9E6DA').box(kx - 0.053, ky + 0.004, -0.345, kx + 0.053, ky + 0.0065, -0.18); g.color('#59626A'); for (let i = 0; i < 9; i++) g.box(kx - 0.044, ky + 0.0065, -0.325 + i * 0.015, kx + (i % 3 === 2 ? 0.01 : 0.042 - (i % 2) * 0.012), ky + 0.007, -0.3225 + i * 0.015); g.color('#9CA2A4').box(kx - 0.022, ky + 0.004, -0.36, kx + 0.022, ky + 0.013, -0.343); g.color('#D39A2B').rod([kx + 0.047, ky + 0.011, -0.33], [kx + 0.05, ky + 0.011, -0.21], 0.0032, 0.0032, 6);
      for (const s of [-1, 1]) g.color('#4A4F43').rod([x + s * 0.17, y + 0.02, 0.03], [x + s * 0.03, y + 0.105, 0.0], 0.017, 0.015, 8); soft(g.color('#A9AEB0'), x - 0.032, y + 0.09, -0.022, x + 0.032, y + 0.122, 0.018, 0.006); g.color('#A8261C').rod([x, y + 0.122, -0.002], [x, y + 0.126, -0.002], 0.012, 0.011, 12);
    }
  }
  // The pilot's own body, seen when looking down: hips to collar, no head (the eye is there). o: cloth, kind = jet (vest, harness, oxygen hose), old (yellow life
  // vest, harness) or shirt (tie, belts), dy = how much higher than usual the hips sit, back = where the seat begins
  const TORSO = [[-0.77, 0.16, 0.118, 0.135], [-0.69, 0.17, 0.126, 0.128], [-0.6, 0.156, 0.12, 0.122], [-0.52, 0.158, 0.122, 0.122], [-0.44, 0.174, 0.13, 0.126], [-0.37, 0.182, 0.125, 0.134], [-0.325, 0.176, 0.104, 0.146], [-0.295, 0.142, 0.084, 0.156], [-0.275, 0.095, 0.07, 0.164], [-0.26, 0.062, 0.06, 0.168]];
  function torso(g, o) {
    const dy = o.dy || 0, c = o.cloth, dark = mixed(c, -0.3), light = mixed(c, 0.13), ringAt = ([y, w, d, z], k) => { const r = []; for (let i = 0; i < 32; i++) { const t = i / 32 * TAU, a = Math.sin(t), b = Math.cos(t); r.push([Math.sign(a) * Math.pow(Math.abs(a), 0.86) * (w + (k || 0)), y + dy, z + Math.sign(b) * Math.pow(Math.abs(b), 0.86) * (d + (k || 0))]); } return r; };
    const at = y => { let i = 0; while (i < TORSO.length - 2 && y > TORSO[i + 1][0]) i++; const a = TORSO[i], b = TORSO[i + 1], t = clamp((y - a[0]) / (b[0] - a[0]), 0, 1); return a.map((v, k) => v + (b[k] - v) * t); };
    const P = (x, y, h) => { const [, w, d, z] = at(y), q = clamp(Math.abs(x) / w, 0, 0.99); return [x, y + dy, z - d * Math.sqrt(1 - Math.pow(q, 2.2)) - (h || 0)]; };       // a place on the front, h above the cloth
    const web = (pts, r, h) => { const l = []; for (let i = 0; i + 1 < pts.length; i++) for (let k = 0; k < 5; k++) l.push(P(pts[i][0] + (pts[i + 1][0] - pts[i][0]) * k / 5, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * k / 5, h)); l.push(P(...pts[pts.length - 1], h)); if (r > 0.024) limb(g, l.map(p => [...p, r]), 18); else pipe(g, l, r); };       // a belt: a tube sunk into the cloth
    const patch = (x, y, w, h, d, r) => { const p = P(x, y, 0); soft(g, x - w, p[1] - h, p[2] - d, x + w, p[1] + h, p[2] + 0.03, r || 0.006); };
    g.color(c).loft(TORSO.map(r => ringAt(r)), { capA: true, capB: true }); for (const y of [-0.655, -0.565, -0.485]) g.color(dark).loft([ringAt(at(y), 0.0005), ringAt(at(y + 0.004), 0.0035), ringAt(at(y + 0.009), 0.0005)], {});       // folds
    soft(g.color('#1C1F20'), -0.17, -0.72 + dy, 0.22, 0.17, -0.3 + dy, o.back || 0.47, 0.03);                                       // pack between the back and the seat
    if (o.kind === 'shirt') {
      g.color(light); for (const s of [-1, 1]) { web([[s * 0.062, -0.268], [s * 0.03, -0.315], [s * 0.012, -0.29]], 0.013, -0.004); }
      for (let i = 0; i < 16; i++) { const y = -0.3 - i * 0.0165, w = i < 1 ? 0.013 : 0.011 + i * 0.0009, a = P(0, y, 0.006), b = P(0, y - 0.0165, 0.006); g.color(o.tie || '#16181C').poly([[w, b[1], b[2]], [-w, b[1], b[2]], [-w, a[1], a[2]], [w, a[1], a[2]]]); } g.color(o.tie || '#16181C').ball(P(0, -0.293, -0.002), 0.014, 0.012, 0.011, 10, 7);
      g.color(light); patch(-0.095, -0.4, 0.034, 0.032, 0.004); patch(0.095, -0.4, 0.034, 0.032, 0.004); g.color('#C9A84C').rod(P(0.085, -0.385, 0.008), P(0.085, -0.36, 0.007), 0.0032, 0.0032, 7); g.color('#C9A84C'); patch(-0.095, -0.35, 0.03, 0.005, 0.006, 0.002);
      for (const s of [-1, 1]) { g.color('#15171A'); soft(g, s * 0.135 - 0.032, -0.297 + dy, 0.125, s * 0.135 + 0.032, -0.281 + dy, 0.175, 0.005); g.color('#C9A84C'); for (let i = 0; i < 3; i++) g.box(s * (0.12 + i * 0.013) - 0.003, -0.281 + dy, 0.128, s * (0.12 + i * 0.013) + 0.003, -0.2797 + dy, 0.172); g.color('#25282B'); web([[s * 0.1, -0.29], [s * 0.085, -0.4], [s * 0.05, -0.53], [s * 0.012, -0.61]], 0.017, -0.009); }
      soft(g.color('#A9AEB0'), -0.026, -0.635 + dy, P(0, -0.62)[2] - 0.016, 0.026, -0.595 + dy, 0.1, 0.006); return;
    }
    const old = o.kind === 'old', vest = old ? '#C79A32' : mixed(c, -0.16, '#20261C'), belt = old ? '#A8987A' : '#3E4436';
    g.color('#8B9092'); for (let i = 0; i < 26; i++) { const p = P((i % 2) * 0.003 - 0.0015, -0.3 - i * 0.012, 0.001); g.box(p[0] - 0.003, p[1] - 0.004, p[2] - 0.002, p[0] + 0.003, p[1] + 0.003, p[2] + 0.004); }        // zip
    if (old) { g.color('#8A6B45'); const l = []; for (let i = 0; i <= 18; i++) { const t = 0.35 + i / 18 * (TAU - 0.7); l.push([Math.sin(t + Math.PI) * 0.082, -0.262 + dy + 0.01 * Math.cos(t), 0.16 + Math.cos(t + Math.PI) * 0.074, 0.021]); } limb(g, l, 14); }       // fur collar
    g.color(vest); for (const s of [-1, 1]) { web([[s * 0.075, -0.275], [s * 0.088, -0.33], [s * 0.08, -0.42], [s * 0.062, old ? -0.54 : -0.47]], old ? 0.036 : 0.027, -0.012); }          // the two lobes of the life vest
    if (!old) { for (const s of [-1, 1]) for (const [x, y, w, h, d] of [[0.115, -0.445, 0.034, 0.042, 0.022], [0.108, -0.545, 0.036, 0.036, 0.02]]) { g.color(vest); patch(s * x, y, w, h, d, 0.008); g.color(mixed(vest, -0.25)); patch(s * x, y + h * 0.62, w + 0.002, h * 0.32, d + 0.004, 0.004); g.color('#191B1C').ball(P(s * x, y + h * 0.5, d + 0.003), 0.004, 0.004, 0.003, 8, 5); }
      g.color('#202426'); patch(-0.135, -0.385, 0.017, 0.03, 0.026, 0.004); g.rod(P(-0.143, -0.36, 0.014), P(-0.143, -0.3, 0.02), 0.003, 0.0022, 7); g.color('#D6702A').ball(P(-0.13, -0.357, 0.016), 0.006, 0.005, 0.006, 8, 5);          // radio
      g.color('#1A1C1D'); patch(-0.072, -0.392, 0.03, 0.013, 0.02, 0.003); g.color('#C9A84C'); patch(-0.072, -0.39, 0.02, 0.0022, 0.0212, 0.001); patch(-0.072, -0.397, 0.012, 0.0014, 0.0212, 0.001); }     // name and wings
    g.color(belt); for (const s of [-1, 1]) web([[s * 0.112, -0.292], [s * 0.1, -0.36], [s * 0.066, -0.47], [s * 0.02, -0.575]], 0.0165, old ? 0.004 : 0.0); web([[-0.15, -0.485], [0, -0.492], [0.15, -0.485]], 0.0135, old ? 0.008 : 0.004);
    g.color('#AEB3B5'); for (const s of [-1, 1]) { patch(s * 0.09, -0.405, 0.02, 0.012, 0.024, 0.003); } patch(0, -0.492, 0.02, 0.014, 0.022, 0.004); { const p = P(0, -0.59, 0.012); g.color('#8F9598').rod([p[0], p[1], p[2] + 0.02], [p[0], p[1], p[2] - 0.006], 0.032, 0.03, 20).color('#B0372B').rod([p[0], p[1], p[2] - 0.006], [p[0], p[1], p[2] - 0.01], 0.017, 0.016, 16); }        // buckle
    const hose = []; for (let i = 0; i <= 22; i++) { const t = i / 22; hose.push(P(0.012 + 0.055 * t, -0.29 - 0.155 * t, 0.03 * Math.min(1, t * 5) - 0.012)); } g.color(old ? '#5A3F28' : '#4C5548'); pipe(g, hose, 0.0125); for (let i = 0; i < 22; i++) { const a = hose[i], b = hose[i + 1]; g.color(old ? '#3E2B1B' : '#30372D').rod(a, a.map((v, k) => v + (b[k] - v) * 0.4), 0.0148, 0.0148, 10); } g.color('#8F9598').ball(hose[22], 0.019, 0.016, 0.017, 12, 8);          // from the mask to its clip
  }
  // Arms with elbows. Each hand sits on its control (or on the thigh) and goes along with it; the two halves of the arm are laid from the shoulder to the wrist every frame.
  // list: { side: 1 right / -1 left, on: the moving part or null, how: 'grip' round something upright / 'palm' on top of something, at: its middle on that part }
  const UPPER = 0.3, FORE = 0.275;
  function arms(parent, mat, hand, list, o) {
    const make = f => { const g = new FS.surfaces.Mesher(); f(g); return g.build(); }, put = geo => { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.receiveShadow = true; parent.add(m); return m; }, skin = bare(hand[0]), dy = o.dy || 0, ox = o.x || 0, oy = o.y || 0, oz = o.z || 0, X = o.W ? o.W - 0.062 : 0.46;
    const dir = new THREE.Vector3(), pole = new THREE.Vector3(), elbow = new THREE.Vector3(), wrist = new THREE.Vector3(), AXIS = new THREE.Vector3(0, 0, -1), all = list.map(a => {
      const own = a.how === 'grip' ? 1 : -1, turn = a.side !== own, x = turn ? -a.at[0] : a.at[0]; HAND = new FS.surfaces.Mesher(); (own > 0 ? handOn : pilotHand)(NUL, hand, x, a.at[1], a.at[2]); const geo = HAND.build(); HAND = null; const w = new THREE.Vector3(...WRIST);
      if (turn) { w.x *= -1; for (const k of ['position', 'normal']) { const v = geo.attributes[k].array; for (let i = 0; i < v.length; i += 3) v[i] *= -1; } const I = geo.index.array; for (let i = 0; i < I.length; i += 3) { const q = I[i]; I[i] = I[i + 1]; I[i + 1] = q; } }          // the other hand is its mirror image
      const d = mixed(hand[1], -0.28), up = make(g => { limb(g.color(hand[1]), [[0, 0, 0, 0.063], [0, 0, -0.07, 0.059], [0, 0, -0.17, 0.0545], [0, 0, -UPPER, 0.0515]], 18); for (const [z, r] of [[-0.075, 0.06], [-0.13, 0.0578], [-0.2, 0.055], [-0.25, 0.054]]) g.color(d).rod([0, 0, z], [0.002, 0.002, z - 0.007], r, r - 0.0006, 18); });
      return { a, w, h: put(geo), up: put(up), fore: put(make(g => sleeve(g, [0, 0, -FORE], [0, 0, 0], hand, skin))), s: new THREE.Vector3(ox + a.side * 0.192, oy - 0.345 + dy, oz + 0.15), still: false };
    });
    return () => { for (const q of all) {
      if (q.still) continue; const { a, s } = q; wrist.copy(q.w); if (a.on) { q.h.position.copy(a.on.position); q.h.rotation.copy(a.on.rotation); wrist.applyEuler(a.on.rotation).add(a.on.position); } else { q.h.position.set(ox, oy, oz); wrist.add(q.h.position); q.still = true; }
      dir.subVectors(wrist, s); const l = Math.max(0.05, dir.length()), k = Math.max(1, l / (UPPER + FORE) * 1.004), A = UPPER * k, B = FORE * k, x = clamp((A * A - B * B + l * l) / (2 * l), -A, A); dir.divideScalar(l); pole.set(a.side * 0.6, -1, 0.2); pole.addScaledVector(dir, -pole.dot(dir)).normalize();
      elbow.copy(s).addScaledVector(dir, x).addScaledVector(pole, Math.sqrt(Math.max(0, A * A - x * x))); if ((elbow.x - ox) * a.side > X) elbow.x = ox + a.side * X;
      q.up.position.copy(s); dir.subVectors(elbow, s); q.up.scale.z = dir.length() / UPPER; q.up.quaternion.setFromUnitVectors(AXIS, dir.normalize()); q.fore.position.copy(elbow); dir.subVectors(wrist, elbow); q.fore.scale.z = dir.length() / FORE; q.fore.quaternion.setFromUnitVectors(AXIS, dir.normalize());
    } };
  }
  // How high the cabin reaches in every direction from the eye (3 degree steps, 0 = ahead, to the right): what lies lower is hidden by it. Thin posts do not count
  function rim(geos, ex, ey, ez) {
    const A = 120, E = 50, hit = new Uint8Array(A * E), p = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    for (const g of geos) { const P = g.attributes.position.array, I = g.index.array; for (let t = 0; t < I.length; t += 3) {
      for (let k = 0; k < 3; k++) { const i = I[t + k] * 3; p[k * 3] = P[i] - ex; p[k * 3 + 1] = P[i + 1] - ey; p[k * 3 + 2] = P[i + 2] - ez; } const d = Math.max(0.12, Math.min(Math.hypot(p[0], p[1], p[2]), Math.hypot(p[3], p[4], p[5]), Math.hypot(p[6], p[7], p[8]))), e = Math.max(Math.hypot(p[3] - p[0], p[4] - p[1], p[5] - p[2]), Math.hypot(p[6] - p[0], p[7] - p[1], p[8] - p[2]), Math.hypot(p[6] - p[3], p[7] - p[4], p[8] - p[5])), n = Math.min(48, Math.max(1, Math.ceil(e / d / 0.035)));
      for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) { const u = i / n, v = j / n, w = 1 - u - v, x = p[0] * w + p[3] * u + p[6] * v, y = p[1] * w + p[4] * u + p[7] * v, z = p[2] * w + p[5] * u + p[8] * v, a = Math.floor((Math.atan2(x, -z) / TAU + 1) * A) % A, b = Math.floor((Math.atan2(y, Math.hypot(x, z)) / RAD + 90) / 3); if (b >= 0 && b < E) hit[a * E + b] = 1; }
    } }
    const top = []; for (let a = 0; a < A; a++) { let b = 14; while (b < E && (hit[a * E + b] || hit[a * E + b + 1])) b++; top.push(b * 3 - 90); }
    const low = top.map((_, a) => [-2, -1, 0, 1, 2].map(i => top[(a + i + A) % A]).sort((x, y) => x - y)[2]); return (x, y, z) => Math.atan2(y, Math.hypot(x, z)) / RAD < low[Math.floor((Math.atan2(x, -z) / TAU + 1) * A) % A];
  }
  function person(g, x, y, z, shirt) {                        // the other pilot
    g.color(shirt).ball([x, y - 0.36, z + 0.05], 0.21, 0.29, 0.13, 14, 9);
    g.color('#B98A6B').ball([x, y + 0.02, z], 0.082, 0.112, 0.098, 14, 10).rod([x, y - 0.14, z + 0.02], [x, y - 0.05, z + 0.01], 0.05, 0.048, 10);
    g.color('#2A221C').ball([x, y + 0.07, z + 0.018], 0.09, 0.08, 0.104, 14, 8);
    for (const s of [-1, 1]) {
      g.color('#17191B').ball([x + s * 0.09, y + 0.02, z + 0.005], 0.022, 0.042, 0.036, 9, 6);
      g.color(shirt).ball([x + s * 0.185, y - 0.2, z + 0.03], 0.066, 0.062, 0.066, 12, 7).ball([x + s * 0.2, y - 0.46, z - 0.14], 0.047, 0.047, 0.047, 10, 6).rod([x + s * 0.19, y - 0.2, z + 0.03], [x + s * 0.2, y - 0.46, z - 0.14], 0.054, 0.045, 9).rod([x + s * 0.2, y - 0.46, z - 0.14], [x + s * 0.12, y - 0.5, z - 0.38], 0.043, 0.034, 9);
      g.color('#B98A6B').ball([x + s * 0.12, y - 0.5, z - 0.41], 0.036, 0.03, 0.05, 8, 5);
    }
    pipe(g.color('#17191B'), [[x - 0.088, y + 0.05, z], [x - 0.05, y + 0.145, z], [x + 0.05, y + 0.145, z], [x + 0.088, y + 0.05, z]], 0.008);
  }
  function seat(g, x, y, z, w, col, trim) {                   // y = top of the cushion
    soft(g.color(col), x - w, y - 0.13, z - 0.28, x + w, y, z + 0.22, 0.035);
    soft(g, x - w, y - 0.05, z + 0.17, x + w, y + 0.6, z + 0.3, 0.035);
    soft(g, x - w * 0.55, y + 0.62, z + 0.18, x + w * 0.55, y + 0.82, z + 0.28, 0.03);
    g.color(trim); for (const s of [-1, 1]) soft(g, x + s * (w + 0.03) - 0.025, y + 0.16, z - 0.2, x + s * (w + 0.03) + 0.025, y + 0.2, z + 0.2, 0.012);
  }
  // Hands with fingers. Gloves: leather palm and finger tips, seams, knitted cuff; bare hands: nails and a watch. HAND: only the hands are wanted, everything else
  // of the control is drawn into nothing (NUL), so that they become a mesh of their own
  let HAND = null, WRIST = [0, 0, 0]; const NUL = new Proxy({}, { get: () => () => NUL });
  const bare = c => { const k = new THREE.Color(c); return k.r > k.b * 1.6 && k.r > 0.2; };
  function sleeve(g, w, e, hand, skin) {                    // from the wrist w to the elbow e: cuff, cloth with folds
    const at = (t, dy) => [w[0] + (e[0] - w[0]) * t, w[1] + (e[1] - w[1]) * t + (dy || 0), w[2] + (e[2] - w[2]) * t], c = hand[1], d = mixed(c, -0.28);
    if (skin) { limb(g.color(hand[0]), [[...at(-0.02), 0.0255], [...at(0.14), 0.027], [...at(0.3), 0.033]], 14); g.color('#1B1D1F').rod(at(0.075), at(0.13), 0.0285, 0.0287, 16); g.color('#C9CCCC').rod(at(0.1, 0.027), at(0.1, 0.033), 0.0145, 0.014, 14); g.color('#101213').rod(at(0.1, 0.033), at(0.1, 0.0338), 0.012, 0.012, 14); }
    else { g.color(mixed(hand[0], -0.2)).rod(at(0.0), at(0.13), 0.0285, 0.0325, 16); for (let i = 0; i < 4; i++) g.color(mixed(hand[0], -0.38)).rod(at(0.02 + i * 0.03), at(0.03 + i * 0.03), 0.0296 + i * 0.0009, 0.0298 + i * 0.0009, 16); g.color('#2A2E2C').rod(at(0.0), at(0.022), 0.0305, 0.0305, 16); }
    const s0 = skin ? 0.24 : 0.12; limb(g.color(c), [[...at(s0), 0.0385], [...at(s0 + 0.16), 0.0415], [...at(0.52, 0.002), 0.0455], [...at(0.74, 0.003), 0.049], [...at(1.0), 0.0515]], 16); for (const [t, r] of [[s0 + 0.01, 0.0405], [s0 + 0.13, 0.0425], [0.45, 0.0452], [0.62, 0.0487], [0.8, 0.0508]]) g.color(d).rod(at(t), at(t + 0.018), r, r + 0.0004, 16);
  }
  const finger = (g, p, r, c, tip, skin) => { limb(g.color(c), p.map((q, i) => [...q, r * (1 - i * 0.075)]), 10); const a = p[p.length - 2], b = p[p.length - 1], q = [0, 1, 2].map(i => a[i] + (b[i] - a[i]) * 0.55); g.color(tip).rod(q, b, r * (1 - (p.length - 1.6) * 0.075) + 0.0006, r * (1 - (p.length - 1) * 0.075) + 0.0006, 10).ball(b, r * (1 - (p.length - 1) * 0.075) + 0.0006, r * (1 - (p.length - 1) * 0.075) + 0.0006, r * (1 - (p.length - 1) * 0.075) + 0.0006, 10, 6); if (!skin) for (const e of p.slice(0, 2)) g.color(mixed(c, -0.25)).ball([e[0], e[1], e[2]], r * 1.04, r * 0.5, r * 1.04, 10, 5); };
  // Right hand round an upright grip whose middle is at x, y, z. dx: how far out the elbow is
  function handOn(g0, hand, x, y, z, dx) {
    if (!hand) return; const g = HAND || g0, c = hand[0], skin = bare(c), tip = skin ? mixed(c, 0.06, '#d98a78') : mixed(c, -0.3), R = 0.0118;
    g.color(c).ball([x + 0.036, y + 0.0, z + 0.012], 0.0175, 0.046, 0.036, 16, 10).ball([x + 0.026, y + 0.006, z + 0.036], 0.021, 0.036, 0.02, 14, 9).ball([x + 0.038, y - 0.02, z + 0.04], 0.02, 0.027, 0.026, 14, 9); if (!skin) g.color(tip).ball([x + 0.0535, y + 0.004, z + 0.01], 0.0022, 0.03, 0.022, 12, 7);
    [0.036, 0.012, -0.011, -0.033].forEach((h, i) => { const Y = y + h, k = i === 3 ? 0.9 : 1, X = x + 0.001, lift = i === 0 ? 0.006 : 0; finger(g, [[X + 0.043, Y, z - 0.013], [X + 0.031, Y - 0.002 + lift, z - 0.04], [X + 0.002, Y - 0.004 + lift, z - 0.0445 * k], [X - 0.024, Y - 0.006 + lift, z - 0.026]], R * k, c, tip, skin); });
    finger(g, [[x + 0.022, y + 0.012, z + 0.043], [x - 0.004, y + 0.036, z + 0.04], [x - 0.013, y + 0.062, z + 0.02]], 0.0138, c, tip, skin); if (skin) g.color(mixed(c, 0.35)).ball([x - 0.015, y + 0.067, z + 0.029], 0.006, 0.007, 0.003, 8, 5);
    WRIST = [x + 0.044, y - 0.03, z + 0.066];
  }
  // Where the hands go on each kind of control
  const GRIP = { grip: [0.004, 0.045, 0.012], side: [0.004, 0.045, 0.012], tall: [0.004, 0.055, 0.012], spade: [0.05, 0.045, 0.012], pistol: [0.004, 0.05, 0.012] }, PALM = { block: [0.005, 0.06, 0.01], twin: [0.005, 0.066, 0.01], knob: [0, 0.07, 0.004], twinknob: [0, 0.078, 0.002] };
  const HOLD = { u: k => [0.152 * k, 0.045 * k + 0.004, 0.014], ram: () => [0.172, 0.03, 0.014], half: () => [0.152, 0.028, 0.013], arm: () => [0.125, 0, 0.006], cirrus: () => [0, 0.008, 0.004] };
  // Controls that move, each made round its own pivot. hand = [glove or skin, sleeve], left out when nobody holds it
  const STICK = {
    grip: hand => g => {                                      // stick between the knees, buttons on top
      g.color('#202325').rod([0, -0.28, 0.03], [0, 0, 0], 0.016, 0.014, 10);
      g.color('#0E1011').rod([0, -0.02, 0], [0, 0.1, -0.012], 0.021, 0.025, 12).ball([0, 0.105, -0.013], 0.028, 0.022, 0.03, 12, 7);
      g.color('#8D2B22').rod([-0.012, 0.115, 0.004], [-0.012, 0.128, 0.006], 0.007, 0.006, 8); g.color('#C9CCCC').rod([0.012, 0.113, 0.002], [0.012, 0.124, 0.004], 0.005, 0.005, 8);
      handOn(g, hand, 0.004, 0.045, 0.012, 0.1);
    },
    side: hand => g => {                                      // short grip on the right console
      g.color('#1B1D1F').rod([0, -0.05, 0.006], [0, 0, 0], 0.034, 0.02, 12);
      g.color('#0E1011').rod([0, -0.01, 0], [0, 0.1, -0.02], 0.02, 0.026, 12).ball([0, 0.108, -0.022], 0.03, 0.022, 0.032, 12, 7);
      g.color('#8D2B22').rod([-0.013, 0.118, -0.006], [-0.013, 0.13, -0.004], 0.006, 0.006, 8);
      handOn(g, hand, 0.004, 0.045, 0.012, 0.06);
    },
    tall: hand => g => {                                      // Soviet: long, ribbed, a red trigger guard
      g.color('#6F7A78').rod([0, -0.34, 0.03], [0, -0.02, 0], 0.017, 0.013, 10); g.color('#17191B').rod([0, -0.03, 0], [0, 0.13, -0.014], 0.019, 0.024, 12).ball([0, 0.135, -0.015], 0.027, 0.02, 0.028, 12, 7);
      g.color('#A33A2C').box(-0.009, 0.075, -0.045, 0.009, 0.125, -0.036); g.color('#C9CCCC').rod([0.01, 0.143, 0], [0.01, 0.155, 0.002], 0.006, 0.005, 8);
      handOn(g, hand, 0.004, 0.055, 0.012, 0.1);
    },
    spade: hand => g => {                                     // Spitfire: a ring on a column that hinges below the grip, brass gun button, brake lever
      g.color('#3A3F38').rod([0, -0.34, 0.02], [0, -0.055, 0], 0.017, 0.016, 10).ball([0, -0.055, 0], 0.024, 0.022, 0.022, 10, 6);
      const r = []; for (let i = 0; i <= 18; i++) { const t = i / 18 * Math.PI * 2; r.push([Math.sin(t) * 0.062, 0.04 - Math.cos(t) * 0.075, 0]); } pipe(g.color('#141516'), r, 0.0125);
      g.color('#8B8F88').box(-0.055, 0.052, -0.008, 0.055, 0.062, 0.008); g.color('#B58A3A').rod([-0.026, 0.075, 0.006], [-0.026, 0.075, 0.022], 0.012, 0.01, 10); g.color('#B9BCBC').rod([0.02, 0.09, 0.03], [0.05, -0.01, 0.034], 0.004, 0.004, 6);
      handOn(g, hand, 0.05, 0.045, 0.012, 0.09);
    },
    pistol: hand => g => {                                    // P-51, Bf 109: a plain grip, bent for the right hand
      g.color('#5E6450').rod([0, -0.32, 0.03], [0, -0.01, 0], 0.015, 0.013, 10); g.color('#121314').rod([0, -0.02, 0], [0, 0.11, -0.016], 0.017, 0.02, 12).ball([0, 0.112, -0.016], 0.022, 0.012, 0.022, 10, 6);
      g.color('#A33A2C').rod([0, 0.12, -0.014], [0, 0.128, -0.012], 0.006, 0.006, 8); handOn(g, hand, 0.004, 0.05, 0.012, 0.1);
    },
  };
// Left hand on top of the throttle: palm on the lever, fingers over its front, thumb on the inner side
  const pilotHand = (g0, hand, x, y, z) => {
    if (!hand) return; const g = HAND || g0, c = hand[0], skin = bare(c), tip = skin ? mixed(c, 0.06, '#d98a78') : mixed(c, -0.3);
    g.color(c).ball([x, y + 0.012, z + 0.002], 0.043, 0.0165, 0.041, 16, 9).ball([x - 0.006, y + 0.012, z + 0.036], 0.035, 0.0185, 0.03, 14, 8); if (!skin) g.color(tip).ball([x, y + 0.0275, z - 0.002], 0.03, 0.0025, 0.027, 12, 6);
    [-0.031, -0.0105, 0.0105, 0.0315].forEach((h, i) => { const k = i === 0 ? 0.9 : 1, X = x + h; finger(g, [[X, y + 0.017, z - 0.034], [X * 1.0, y + 0.011, z - 0.063 * k], [X, y - 0.012, z - 0.077 * k], [X, y - 0.034, z - 0.066 * k]], 0.0114 * k, c, tip, skin); });
    finger(g, [[x + 0.036, y + 0.006, z + 0.026], [x + 0.051, y - 0.004, z - 0.002], [x + 0.047, y - 0.018, z - 0.03]], 0.0132, c, tip, skin); WRIST = [x - 0.014, y + 0.002, z + 0.062];
  };
  const THROTTLE = {
    block: hand => g => { soft(g.color('#15171A'), -0.03, 0, -0.045, 0.03, 0.055, 0.05, 0.016); g.color('#3B3F42').rod([0, -0.06, 0], [0, 0.01, 0], 0.012, 0.012, 8); pilotHand(g, hand, 0.005, 0.06, 0.01); },
    twin: hand => g => { for (const s of [-1, 1]) { soft(g.color('#15171A'), s * 0.021 - 0.019, 0, -0.045, s * 0.021 + 0.019, 0.06, 0.045, 0.014); g.color('#3B3F42').box(s * 0.021 - 0.006, -0.06, -0.008, s * 0.021 + 0.006, 0.01, 0.008); } pilotHand(g, hand, 0.005, 0.066, 0.01); },
    knob: () => g => {                                      // old piston engines: throttle, propeller and mixture side by side
      g.color('#9EA3A0').box(-0.004, -0.09, -0.006, 0.004, 0.05, 0.006); g.color('#17191A').rod([-0.03, 0.055, 0], [0.034, 0.055, 0], 0.015, 0.015, 12); g.color('#7E837C').box(-0.03, -0.09, -0.004, -0.024, 0.0, 0.006).color('#7A3A2A').ball([-0.027, 0.006, 0], 0.011, 0.011, 0.011, 9, 6);
    },
    twinknob: () => g => { for (const s of [-1, 1]) { g.color('#9EA3A0').box(s * 0.018 - 0.003, -0.09, -0.006, s * 0.018 + 0.003, 0.05, 0.006); g.color('#17191A').ball([s * 0.018, 0.058, 0], 0.016, 0.018, 0.016, 10, 7); } },
  };
  const YOKE = {
    u: (tone, k) => g => {                                    // Boeing: two horns on a column from the floor
      g.color(tone).rod([0, k > 1 ? -0.42 : 0, k > 1 ? 0.02 : -0.3], [0, 0, 0], 0.019 * k, 0.017 * k, 10); soft(g, -0.05 * k, -0.034 * k, -0.018, 0.05 * k, 0.034 * k, 0.02, 0.01);
      for (const s of [-1, 1]) { pipe(g, [[s * 0.03 * k, -0.005, 0], [s * 0.11 * k, -0.02, 0.004], [s * 0.145 * k, 0.012, 0.01], [s * 0.152 * k, 0.09 * k, 0.018]], 0.0145 * k); g.color('#8D2B22').box(s * 0.152 * k - 0.006, 0.09 * k, 0.012, s * 0.152 * k + 0.006, 0.1 * k, 0.024).color(tone); }
      soft(g.color('#E3E2DA'), -0.032 * k, -0.018 * k, 0.02, 0.032 * k, 0.018 * k, 0.023, 0.002);
    },
    ram: tone => g => {                                       // Concorde: horns that sweep out, up and in again, like a letter W
      g.color(tone).rod([0, -0.42, 0.02], [0, 0, 0], 0.025, 0.022, 10); soft(g, -0.04, -0.03, -0.018, 0.04, 0.05, 0.02, 0.012);
      for (const s of [-1, 1]) { pipe(g, [[s * 0.025, 0.02, 0], [s * 0.075, -0.045, 0.004], [s * 0.13, -0.05, 0.008], [s * 0.17, 0.0, 0.012], [s * 0.172, 0.07, 0.016], [s * 0.145, 0.115, 0.018]], 0.0165); g.color('#8D2B22').rod([s * 0.145, 0.115, 0.03], [s * 0.145, 0.115, 0.04], 0.006, 0.006, 8).color(tone); }
      soft(g.color('#C9C9C2'), -0.022, -0.012, 0.02, 0.022, 0.03, 0.024, 0.002);
    },
    half: tone => g => {                                      // P-38: a wheel cut open at the top, on an arm that comes from the right wall
      pipe(g.color('#5F6A4C'), [[0.33, -0.36, 0.1], [0.3, -0.06, 0.02], [0.05, 0, -0.02], [0, 0, 0]], 0.019); soft(g.color(tone), -0.04, -0.03, -0.018, 0.04, 0.03, 0.02, 0.01);
      for (const s of [-1, 1]) { pipe(g, [[s * 0.02, 0, 0], [s * 0.09, -0.03, 0.004], [s * 0.13, -0.045, 0.008], [s * 0.152, 0, 0.012], [s * 0.15, 0.06, 0.014], [s * 0.125, 0.085, 0.014]], 0.0135); g.color('#A33A2C').rod([s * 0.125, 0.085, 0.024], [s * 0.125, 0.085, 0.034], 0.006, 0.006, 8).color(tone); }
    },
    cirrus: tone => g => { g.color('#4A4E50').rod([0, 0, -0.26], [0, 0, 0], 0.012, 0.012, 8); g.color(tone).rod([0, -0.05, 0], [0, 0.065, 0.006], 0.019, 0.017, 12).ball([0, 0.07, 0.006], 0.022, 0.016, 0.02, 10, 6); g.color('#A33A2C').rod([0, 0.075, 0.014], [0, 0.084, 0.018], 0.006, 0.006, 8); },
    arm: tone => g => {                                       // Beaver: one wheel on an arm from a column in the middle, it swings over to the other seat
      pipe(g.color('#6B706C'), [[0.25, -0.5, 0.05], [0.25, -0.12, -0.06], [0.03, -0.02, -0.05], [0, 0, 0]], 0.02); g.color(tone);
      const r = []; for (let i = 0; i <= 14; i++) { const t = 0.75 + i / 14 * 4.8; r.push([Math.sin(t) * 0.13, Math.cos(t) * 0.1, 0.006]); } pipe(g, r, 0.012); g.rod([-0.125, 0, 0.004], [0.125, 0, 0.004], 0.01, 0.01, 8); soft(g, -0.03, -0.028, -0.014, 0.03, 0.028, 0.018, 0.008);
    },
  };
  const leverShape = (tone, top) => g => { g.color('#B9BCBC').box(-0.006, 0, -0.008, 0.006, 0.12, 0.008); soft(g.color(top || '#E3E2DA'), -0.02, 0.11, -0.022, 0.02, 0.15, 0.022, 0.012); };
  const slimLever = (tone, top) => g => { g.color('#B9BCBC').rod([0, 0, 0], [0, 0.11, 0], 0.003, 0.003, 6); g.color(top || '#17191A').ball([0, 0.115, 0], 0.0105, 0.013, 0.0105, 10, 6); };

  // ---------- parts that stand on a panel and do not change: g is already at the place, w and h are half sizes ----------
  const FIX = {
    plate(g, w, h, o) { soft(g.color(o.col || '#1D2022'), -w, -h, -0.012, w, h, o.d || 0.02, o.r || 0.008); },
    keys(g, w, h, o) { const c = o.c || 4, r = o.r || 3, a = 2 * w / c, b = 2 * h / r; for (let i = 0; i < c; i++) for (let j = 0; j < r; j++) g.color((i + j * 3) % (o.odd || 5) === 0 ? o.col2 || '#4B4F45' : o.col || '#34383B').box(-w + (i + 0.12) * a, -h + (j + 0.12) * b, 0, -w + (i + 0.88) * a, -h + (j + 0.88) * b, 0.006); },
    knob(g, w, h, o) { for (let i = 0; i < (o.n || 1); i++) knob(g, i * (o.s || 0.035), 0, 0, w, o.col); },
    tog(g, w, h, o) { toggles(g, 0, 0, 0, o.n || 4, o.s || 0.03); },
    gear(g, w, h, o) {                                        // handle for the wheels
      g.color('#101213').box(-0.012, -0.045, 0, 0.012, 0.045, 0.004); g.color('#C8CACA').rod([0, 0.0, 0], [0, -0.012, 0.055], 0.005, 0.005, 7); g.color(o.col || '#A33A2C').rod([-0.012, -0.013, 0.06], [0.012, -0.013, 0.06], 0.017, 0.017, 14);
    },
    stripe(g, w, h, o) { g.color(o.col || '#E4E6E0').box(-w, -h, 0, w, h, 0.0012); },      // the white line on Soviet panels: push the stick there to stop a spin
    vent(g, w) { g.color('#121416').rod([0, 0, 0], [0, 0, 0.012], w, w * 0.9, 14); g.color('#3A3E41').box(-w * 0.75, -0.002, 0.012, w * 0.75, 0.002, 0.014).box(-0.002, -w * 0.75, 0.012, 0.002, w * 0.75, 0.014); },
    handle(g, w, h, o) { pipe(g.color(o.col || '#C9A227'), [[-w, 0, 0], [-w, 0, 0.03], [w, 0, 0.03], [w, 0, 0]], 0.006); },
    lever(g, w, h, o) { g.color('#B9BCBC').rod([0, 0, 0], [0, 0, o.l || 0.06], 0.0045, 0.004, 7); g.color(o.col || '#17191A').ball([0, 0, (o.l || 0.06) + 0.006], 0.013, 0.013, 0.011, 10, 6); },
    box(g, w, h, o) { soft(g.color(o.col || '#1A1C1E'), -w, -h, 0, w, h, o.d || 0.05, o.r || 0.012); },
  };

  // ---------- pictures ----------
  function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function deco() {                                           // left: console panel, right: overhead panel. Drawn once
    const cv = canvas(1024, 512), g = cv.getContext('2d'), rnd = i => FS.C.hash2f(i, 7, 911), ink = '#FFFFFA';
    const WORDS = ['FUEL', 'PUMP', 'L ENG', 'R ENG', 'APU', 'BLEED', 'PACK', 'HYD', 'ELEC', 'GEN', 'BATT', 'OXY', 'TEST', 'NAV', 'STROBE', 'BEACON', 'ANTI ICE', 'PROBE', 'IGN', 'COMM', 'AUTO', 'OFF', 'ON', 'ARM', 'VOL', 'IFF', 'ECM', 'DIM', 'CABIN', 'TEMP'];
    const txt = (s, x, y, z) => { g.fillStyle = ink; g.font = `600 ${z}px Bahnschrift, "Segoe UI", Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x, y); };
    for (const k of [0, 1]) {
      const X = k * 512; g.fillStyle = k ? '#A2A8AC' : '#8E9294'; g.fillRect(X, 0, 512, 512);
      const cols = k ? 5 : 2, rows = k ? 5 : 4; let n = k * 60;
      for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
        const w = 512 / cols, h = 512 / rows, x = X + i * w + 5, y = j * h + 5;
        g.fillStyle = k ? '#7E868C' : '#6A6E70'; g.fillRect(x, y, w - 10, h - 10); g.strokeStyle = 'rgba(220,220,210,.35)'; g.lineWidth = 2; g.strokeRect(x + 5, y + 5, w - 20, h - 20);
        g.fillStyle = '#77797A'; for (const [a, b] of [[10, 10], [w - 20, 10], [10, h - 20], [w - 20, h - 20]]) { g.beginPath(); g.arc(x + a, y + b, 3, 0, 7); g.fill(); }
        txt(WORDS[Math.floor(rnd(n++) * WORDS.length)], x + w / 2 - 5, y + 18, k ? 13 : 17);
        for (let q = 0; q < (k ? 2 : 3); q++) {
          const cx = x + (q + 0.5) * (w - 10) / (k ? 2 : 3), cy = y + h * 0.55, r = Math.min(w, h) * 0.13, sort = rnd(n++);
          if (sort < 0.4) { g.strokeStyle = ink; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, r, 2.2, 7.2); g.stroke(); for (let t = 0; t < 6; t++) { const an = 2.2 + t; g.beginPath(); g.moveTo(cx + Math.cos(an) * r, cy + Math.sin(an) * r); g.lineTo(cx + Math.cos(an) * r * 1.3, cy + Math.sin(an) * r * 1.3); g.stroke(); } }
          else if (sort < 0.75) { g.fillStyle = '#0D0F10'; g.fillRect(cx - r, cy - r * 0.7, r * 2, r * 1.4); g.fillStyle = ['#5CB37A', '#D9A63C', '#C9C8BE', '#6FA8D6'][Math.floor(rnd(n++) * 4)]; g.fillRect(cx - r * 0.7, cy + r * 0.2, r * 1.4, r * 0.25); }
          else { g.fillStyle = '#0D0F10'; g.beginPath(); g.arc(cx, cy, r * 0.5, 0, 7); g.fill(); }
          txt(WORDS[Math.floor(rnd(n++) * WORDS.length)], cx, y + h - 24, k ? 11 : 14);
        }
      }
    }
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  }

  // ---------- live pictures ----------
  const FONT = z => `600 ${z}px Bahnschrift, Consolas, monospace`;
  const GREEN = '#7DEBA6', CYAN = '#7FD4F0', WHITE = '#F0EEE4', AMBER = '#FFB84D', MAG = '#F08CE0', RED = '#FF5A44', GREY = '#9AA4AA', INK = '#EDEAE0', TAU = Math.PI * 2;
  const pad = (n, k) => String(Math.round(n)).padStart(k, '0'), deg3 = d => pad((Math.round(d) % 360 + 360) % 360, 3), kt = v => v * KT, feet = S => Math.max(0, S.alt * FT);
  const text = (g, s, x, y, z, col, al) => { if (col) g.fillStyle = col; if (z) g.font = FONT(z); g.textAlign = al || 'center'; g.textBaseline = 'middle'; g.fillText(s, x, y); };
  const line = (g, ...p) => { g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
  const circle = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke(); };
  // Engine i of the plane in the cockpit: [power 0..1, is it alive 0..1]. A shot engine shows on its own dial (S.dmg from damage.js)
  let XS = [0], LOAD = null;
  function engine(S, i) {
    const D = S.dmg || {}, x = XS[i % XS.length] || 0, far = Math.max(...XS.map(Math.abs)) || 1; if (S.crashed) return [0, 0];
    const on = D.eng === undefined || D.eng > 0.995 ? 1 : clamp(D.eng * (1 + (D.engX || 0) / far * Math.sign(x)), 0, 1); return [clamp(S.eng, 0, 1) * on, on];
  }
  const alive = (S, i, idle, span) => { const [p, on] = engine(S, i); return (idle + span * p) * Math.min(1, 0.12 + on * 2); };
  const burner = (S, i) => S.spec.TAB ? clamp((engine(S, i)[0] - 0.8) / 0.2, 0, 1) : 0, tank = S => S.dmg && S.dmg.tank !== undefined ? S.dmg.tank : 1;
  const turnRate = S => S.onGround ? 0 : clamp(Math.tan(clamp(S.bank, -80, 80) * RAD) * 9.81 / Math.max(25, S.tas) / RAD, -12, 12);
  // Round instruments. v(S, engine) = the value; lo..hi with a number at every step, a = needle angle at lo and hi (0 = up)
  const DIAL = {
    ias: { n: 'KNOTS', v: S => kt(S.ias), lo: 0, hi: 800, step: 100, a: [15, 345] }, kmh: { n: 'KM/H', v: S => S.ias * 3.6, lo: 0, hi: 1600, step: 200, a: [15, 345], div: 100, u: 'x100' }, mph: { n: 'MPH', v: S => S.ias * 2.23694, lo: 0, hi: 500, step: 50, a: [15, 345] },
    mach: { n: 'MACH', v: S => S.mach, lo: 0.4, hi: 2.4, step: 0.4, a: [-140, 140] }, vs: { n: 'CLIMB', u: '1000 FT/MIN', v: S => S.vs * FT * 0.06, lo: -6, hi: 6, step: 2, a: [-240, 60], abs: true }, vsm: { n: 'M/S', v: S => S.vs, lo: -200, hi: 200, step: 50, a: [-245, 65], abs: true },
    g: { n: 'G', v: S => S.g, lo: -4, hi: 10, step: 2, a: [-190, 90] }, aoa: { n: 'AOA', v: S => S.alpha / RAD, lo: -5, hi: 30, step: 5, a: [-140, 140] }, ralt: { n: 'RADAR ALT', u: 'x100 FT', v: S => Math.max(0, S.agl - S.spec.GEAR_H) * FT / 100, lo: 0, hi: 50, step: 10, a: [0, 300] }, raltm: { n: 'RV M', v: S => Math.max(0, S.agl - S.spec.GEAR_H), lo: 0, hi: 1000, step: 200, a: [0, 300], div: 100, u: 'x100' },
    rpm: { n: 'RPM %', v: (S, i) => alive(S, i, 64, 39), lo: 0, hi: 110, step: 20, a: [-150, 150], red: 104 }, n1: { n: 'N1', v: (S, i) => alive(S, i, 22, 78), lo: 0, hi: 110, step: 20, a: [-150, 120], red: 102 }, n2: { n: 'N2', v: (S, i) => alive(S, i, 60, 40), lo: 0, hi: 110, step: 20, a: [-150, 120], red: 102 },
    egt: { n: 'EGT', u: '°C x100', v: (S, i) => alive(S, i, 3.2, 5.4), lo: 0, hi: 12, step: 2, a: [-150, 150], red: 10 }, tit: { n: 'TIT', u: '°C x100', v: (S, i) => alive(S, i, 5.4, 5.3), lo: 2, hi: 12, step: 2, a: [-150, 150], red: 11 }, itt: { n: 'ITT', u: '°C x100', v: (S, i) => alive(S, i, 5.2, 2.6), lo: 0, hi: 10, step: 2, a: [-150, 150], red: 8 },
    ff: { n: 'FUEL FLOW', u: 'x1000', v: (S, i) => alive(S, i, 0.9, 8.4), lo: 0, hi: 12, step: 2, a: [-150, 150] }, noz: { n: 'NOZZLE', v: (S, i) => { const p = engine(S, i)[0], b = burner(S, i); return b > 0 ? 10 + 80 * b : 80 - 70 * Math.min(1, p / 0.8); }, lo: 0, hi: 100, step: 20, a: [-150, 150] },
    epr: { n: 'EPR', v: (S, i) => 1 + 1.1 * engine(S, i)[0], lo: 1, hi: 2.4, step: 0.2, a: [-150, 150] }, tq: { n: 'TORQUE', u: '%', v: (S, i) => engine(S, i)[0] * 96, lo: 0, hi: 120, step: 20, a: [-150, 150], red: 100 }, np: { n: 'PROP', u: '% RPM', v: (S, i) => 100 * engine(S, i)[1] * (S.crashed ? 0 : 1), lo: 0, hi: 120, step: 20, a: [-150, 150], red: 104 }, area: { n: '% AREA', v: (S, i) => 88 - 70 * engine(S, i)[0], lo: 0, hi: 100, step: 25, a: [-150, 150] },
    oil: { n: 'OIL', v: (S, i) => alive(S, i, 25, 40), lo: 0, hi: 100, step: 25, a: [-130, 130] }, oilt: { n: 'OIL °C', v: (S, i) => alive(S, i, 45, 45), lo: 0, hi: 120, step: 40, a: [-130, 130] }, cool: { n: 'COOLANT', v: (S, i) => alive(S, i, 65, 40), lo: 40, hi: 140, step: 20, a: [-130, 130], red: 121 }, cht: { n: 'CYL °C', v: (S, i) => alive(S, i, 90, 130), lo: 0, hi: 300, step: 100, a: [-130, 130], red: 260 },
    hyd: { n: 'HYD', v: S => S.crashed ? 0 : 3 * (S.dmg && S.dmg.answer !== undefined ? S.dmg.answer : 1), lo: 0, hi: 4, step: 1, a: [-130, 130] }, fuel: { n: 'FUEL', v: S => tank(S) * 100, lo: 0, hi: 100, step: 25, a: [-130, 130] }, suck: { n: 'SUCTION', v: S => S.crashed ? 0 : 4.5, lo: 0, hi: 10, step: 5, a: [-130, 130] },
    tach: { n: 'RPM', u: 'x100', k: 1, v: (S, i, o) => S.crashed ? 0 : S.rpm * (o.k || 1) * engine(S, i)[1], lo: 0, hi: 4000, step: 500, div: 100, a: [-140, 140] },
    boost: { n: 'BOOST LB', v: (S, i) => -7 + 23 * engine(S, i)[0], lo: -8, hi: 24, step: 4, a: [-150, 150], red: 18 }, map: { n: 'MANIFOLD', u: 'IN HG', v: (S, i) => 14 + 47 * engine(S, i)[0], lo: 10, hi: 75, step: 10, a: [-150, 150], red: 61 }, ata: { n: 'LADEDRUCK', u: 'ATA', v: (S, i) => 0.6 + 0.75 * engine(S, i)[0], lo: 0.6, hi: 1.8, step: 0.2, a: [-150, 150], red: 1.35 },
    cg: { n: 'CG %', v: S => 54 + 5 * clamp(S.mach - 0.9, 0, 1), lo: 50, hi: 60, step: 2, a: [-120, 120] }, pitchp: { n: 'PROP PITCH', v: (S, i) => clamp(S.tas / 12, 0, 12), lo: 0, hi: 12, step: 3, a: [0, 360] }, flapd: { n: 'FLAPS', v: S => S.flapPos * 20, lo: 0, hi: 40, step: 10, a: [-90, 90] },
  };
  const at = (d, o, v) => { const lo = o.lo ?? d.lo, hi = o.hi ?? d.hi, a = o.a || d.a; return a[0] + (a[1] - a[0]) * clamp((v - lo) / (hi - lo), -0.02, 1.02); };
  const ray = (g, a, r0, r1) => { const s = Math.sin(a * RAD), c = -Math.cos(a * RAD); line(g, s * r0, c * r0, s * r1, c * r1); };
  const hand = (g, a, l, w, col, back) => { g.save(); g.rotate(a * RAD); g.fillStyle = col || '#F4EFD6'; g.beginPath(); g.moveTo(-w, back || 0); g.lineTo(-w * 0.8, -l * 0.8); g.lineTo(0, -l); g.lineTo(w * 0.8, -l * 0.8); g.lineTo(w, back || 0); g.fill(); g.restore(); };
  const disc = (g, r, col) => { g.fillStyle = col || '#0B0C0D'; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill(); };
  const window_ = (g, s, x, y, w, h, z) => { g.fillStyle = '#000'; g.fillRect(x - w / 2, y - h / 2, w, h); g.strokeStyle = '#55595B'; g.lineWidth = 1; g.strokeRect(x - w / 2, y - h / 2, w, h); text(g, s, x, y + 0.5, z, INK); };
  function rose(g, r, o, step) {                              // numbers and ticks of a compass, drawn turned
    g.fillStyle = g.strokeStyle = o.ink || INK; g.lineWidth = Math.max(1, r * 0.025); for (let d = 0; d < 360; d += step || 10) ray(g, d, r * (d % 30 ? 0.88 : 0.8), r * 0.97);
    g.font = FONT(r * 0.22); g.textAlign = 'center'; g.textBaseline = 'middle'; for (let d = 0; d < 360; d += r < 34 ? 90 : 30) { g.save(); g.rotate(d * RAD); g.fillText(({ 0: 'N', 90: 'E', 180: 'S', 270: 'W' })[d] || d / 10, 0, -r * 0.65); g.restore(); }
  }
  // Instruments that are more than one needle: face once, draw every time. The middle is 0, 0
  const SPECIAL = {
    // Artificial horizon. o.s: us = grey over black, blue = blue over brown, old = 1940s, su = the ball only shows pitch and the little aircraft banks
    adi: { draw(g, S, r, o) {
      const s = o.s || 'us', [sky, soil] = { us: ['#8C979C', '#15171A'], blue: ['#3E86BC', '#6E4A2C'], old: ['#1B2A33', '#0D0E0F'], su: ['#4C93B8', '#6B4B33'] }[s], k = r / 38, su = s === 'su';
      g.save(); g.beginPath(); g.arc(0, 0, r * 0.9, 0, TAU); g.clip(); g.save(); if (!su) g.rotate(-S.bank * RAD); g.translate(0, clamp(S.pitch, -80, 80) * k);
      g.fillStyle = sky; g.fillRect(-r * 2, -r * 6, r * 4, r * 6); g.fillStyle = soil; g.fillRect(-r * 2, 0, r * 4, r * 6); g.strokeStyle = g.fillStyle = INK; g.lineWidth = Math.max(1, r * 0.035); line(g, -r * 2, 0, r * 2, 0); g.lineWidth = Math.max(0.8, r * 0.02);
      if (s !== 'old') for (let d = -80; d <= 80; d += 10) if (d && Math.abs(d - S.pitch) < 42) { const w = r * (d % 30 ? 0.18 : 0.34); line(g, -w, -d * k, w, -d * k); if (r > 40 && d % 30 === 0) text(g, Math.abs(d), -w - r * 0.13, -d * k, r * 0.16, INK); }
      g.restore();
      g.save(); if (su) g.rotate(S.bank * RAD); g.strokeStyle = s === 'old' ? '#E9E4C4' : su ? '#E9E4DA' : '#F09A34'; g.lineWidth = r * 0.065; line(g, -r * 0.62, 0, -r * 0.2, 0, -r * 0.12, r * 0.1); line(g, r * 0.62, 0, r * 0.2, 0, r * 0.12, r * 0.1); g.fillStyle = g.strokeStyle; g.fillRect(-r * 0.035, -r * 0.035, r * 0.07, r * 0.07); if (su) line(g, 0, -r * 0.05, 0, -r * 0.3); g.restore();
      g.restore(); g.strokeStyle = INK; g.lineWidth = Math.max(1, r * 0.025); for (const a of [-90, -60, -30, 0, 30, 60, 90]) ray(g, s === 'us' ? a + 180 : a, r * 0.84, r * 0.97); g.save(); g.rotate((su ? S.bank : -S.bank) * RAD + (s === 'us' ? Math.PI : 0)); g.fillStyle = INK; g.beginPath(); g.moveTo(0, -r * 0.85); g.lineTo(r * 0.06, -r * 0.7); g.lineTo(-r * 0.06, -r * 0.7); g.fill(); g.restore();
    } },
    // Compass card that turns, needle and miles to the airport picked in the game
    hsi: { draw(g, S, r, o) {
      const n = FS.nav; g.save(); g.rotate(-S.hdg * RAD); rose(g, r * 0.95, o); if (n) { g.rotate(n.brg * RAD); g.strokeStyle = o.col || '#F09A34'; g.lineWidth = r * 0.05; line(g, 0, r * 0.5, 0, -r * 0.46); hand(g, 0, r * 0.52, r * 0.08, o.col || '#F09A34', -r * 0.3); } g.restore();
      g.strokeStyle = '#E9E4DA'; g.lineWidth = r * 0.04; line(g, 0, -r * 0.14, 0, r * 0.18); line(g, -r * 0.14, 0, r * 0.14, 0); hand(g, 0, r * 0.99, r * 0.05, '#E9E4DA', -r * 0.84); if (n && r > 30 && !o.bare) window_(g, pad(Math.min(999, n.dist / (o.km ? 1000 : 1852)), 3), -r * 0.62, -r * 0.8, r * 0.5, r * 0.24, r * 0.21);
    } },
    dg: { draw(g, S, r, o) { g.save(); g.rotate(-S.hdg * RAD); rose(g, r * 0.95, o); g.restore(); hand(g, 0, r * 0.99, r * 0.05, '#E9E4DA', -r * 0.8); g.strokeStyle = '#E9E4DA'; g.lineWidth = r * 0.05; line(g, 0, -r * 0.35, 0, r * 0.35); line(g, -r * 0.26, -r * 0.04, r * 0.26, -r * 0.04); line(g, -r * 0.1, r * 0.28, r * 0.1, r * 0.28); } },
    // Compass with a fixed scale and a needle
    comp: { face(g, r, o) { rose(g, r * 0.95, o); }, draw(g, S, r) { hand(g, S.hdg, r * 0.78, r * 0.07, '#E9E4DA', r * 0.5); disc(g, r * 0.1, '#2C3033'); } },
    // Height: one turn = 1000 ft, the drum shows the rest
    alt: { face(g, r) { g.strokeStyle = INK; for (let i = 0; i < 50; i++) { g.lineWidth = r * (i % 5 ? 0.015 : 0.03); ray(g, i * 7.2, r * (i % 5 ? 0.88 : 0.82), r * 0.95); } for (let i = 0; i < 10; i++) text(g, i, Math.sin(i * 36 * RAD) * r * 0.69, -Math.cos(i * 36 * RAD) * r * 0.69, r * 0.22, INK); text(g, 'ALT FT', 0, r * 0.32, r * 0.14, '#A9A48E'); },
      draw(g, S, r) { const f = feet(S); window_(g, pad(Math.floor(f / 100), 3) + '00', 0, -r * 0.24, r * 0.94, r * 0.3, r * 0.27); hand(g, f * 0.36 % 360, r * 0.86, r * 0.05, null, r * 0.2); disc(g, r * 0.09, '#2C3033'); } },
    // Height with three hands, as in old planes
    alt3: { face(g, r, o) { SPECIAL.alt.face(g, r); }, draw(g, S, r) { const f = feet(S); hand(g, f * 0.0036 % 360, r * 0.4, r * 0.09); hand(g, f * 0.036 % 360, r * 0.52, r * 0.08); hand(g, f * 0.36 % 360, r * 0.86, r * 0.045, null, r * 0.2); disc(g, r * 0.09, '#2C3033'); } },
    // Metres: one turn = 1000 m, the short hand counts kilometres
    altm: { face(g, r) { g.strokeStyle = INK; for (let i = 0; i < 50; i++) { g.lineWidth = r * (i % 5 ? 0.015 : 0.03); ray(g, i * 7.2, r * (i % 5 ? 0.88 : 0.82), r * 0.95); } for (let i = 0; i < 10; i++) text(g, i, Math.sin(i * 36 * RAD) * r * 0.69, -Math.cos(i * 36 * RAD) * r * 0.69, r * 0.22, INK); text(g, 'M x100', 0, r * 0.3, r * 0.15, '#A9A48E'); },
      draw(g, S, r) { const m = Math.max(0, S.alt); window_(g, (m / 1000).toFixed(1) + ' KM', 0, -r * 0.26, r * 0.86, r * 0.27, r * 0.22); hand(g, m * 0.036 % 360, r * 0.48, r * 0.09); hand(g, m * 0.36 % 360, r * 0.86, r * 0.05, null, r * 0.2); disc(g, r * 0.09, '#2C3033'); } },
    turn: { face(g, r) { text(g, 'L', -r * 0.68, -r * 0.42, r * 0.2, INK); text(g, 'R', r * 0.68, -r * 0.42, r * 0.2, INK); g.strokeStyle = INK; g.lineWidth = r * 0.06; for (const a of [-30, 0, 30]) ray(g, a, r * 0.74, r * 0.92); g.fillStyle = '#D9D6C8'; g.fillRect(-r * 0.5, r * 0.34, r, r * 0.24); text(g, 'TURN', 0, r * 0.75, r * 0.15, '#A9A48E'); },
      draw(g, S, r) { hand(g, turnRate(S) * 10, r * 0.72, r * 0.07, null, r * 0.1); g.fillStyle = '#17191B'; g.beginPath(); g.arc(clamp(S.beta * 220, -60, 60) / 60 * r * 0.38, r * 0.46, r * 0.11, 0, TAU); g.fill(); g.fillRect(-r * 0.16, r * 0.34, r * 0.02, r * 0.24); g.fillRect(r * 0.14, r * 0.34, r * 0.02, r * 0.24); } },
    clock: { face(g, r) { g.strokeStyle = INK; g.lineWidth = r * 0.04; for (let i = 0; i < 12; i++) ray(g, i * 30, r * 0.78, r * 0.92); for (const i of [3, 6, 9, 12]) text(g, i, Math.sin(i * 30 * RAD) * r * 0.58, -Math.cos(i * 30 * RAD) * r * 0.58, r * 0.28, INK); },
      draw(g, S, r) { const h = FS.sky.hour || 0; hand(g, h * 30 % 360, r * 0.45, r * 0.08); hand(g, h % 1 * 360, r * 0.75, r * 0.06); } },
    // Radar warning scope: enemies as marks at the side they are on, a ring when a missile comes
    rwr: { face(g, r, o) { g.strokeStyle = '#2F6B4B'; g.lineWidth = r * 0.03; for (const k of [0.32, 0.64]) circle(g, 0, 0, r * k); for (let a = 0; a < 360; a += 30) ray(g, a, r * 0.84, r * 0.94); line(g, -r * 0.1, 0, r * 0.1, 0); line(g, 0, -r * 0.1, 0, r * 0.1); },
      draw(g, S, r) { const C = FS.combat; if (C.blips) C.blips(S, (x, y, hot) => { const q = r * 0.78; text(g, hot ? '29' : '27', x * q, -y * q, r * 0.26, '#8CFFB4'); if (hot) { g.strokeStyle = '#8CFFB4'; g.lineWidth = r * 0.03; g.strokeRect(x * q - r * 0.19, -y * q - r * 0.17, r * 0.38, r * 0.34); } }); if (C.incoming < 1e8 && (S.t * 4 | 0) % 2) { g.strokeStyle = '#8CFFB4'; g.lineWidth = r * 0.06; circle(g, 0, 0, r * 0.8); } } },
    // SPO-15: lamps round a small aircraft show the side a radar shines from
    spo: { face(g, r) { g.fillStyle = '#C9CCC4'; g.beginPath(); g.moveTo(0, -r * 0.3); g.lineTo(r * 0.08, 0); g.lineTo(r * 0.3, r * 0.16); g.lineTo(-r * 0.3, r * 0.16); g.lineTo(-r * 0.08, 0); g.fill(); g.fillRect(-r * 0.05, 0, r * 0.1, r * 0.34); },
      draw(g, S, r) { const on = {}; let hot = false; if (FS.combat.blips) FS.combat.blips(S, (x, y, h) => { on[(Math.round(Math.atan2(x, y) / RAD / 30) + 12) % 12] = 1; hot = hot || h; }); for (let i = 0; i < 12; i++) { const a = i * 30 * RAD; g.fillStyle = on[i] ? '#FFC24D' : '#3A3222'; g.beginPath(); g.arc(Math.sin(a) * r * 0.72, -Math.cos(a) * r * 0.72, r * 0.1, 0, TAU); g.fill(); } g.fillStyle = FS.combat.incoming < 1e8 ? RED : hot ? AMBER : '#3A2320'; g.beginPath(); g.arc(0, r * 0.5, r * 0.09, 0, TAU); g.fill(); } },
    // Two needles on one dial: o.of = which dial, engines 0 and 1
    two: { face(g, r, o) { dialFace(g, r, DIAL[o.of], o); }, draw(g, S, r, o) { const d = DIAL[o.of]; hand(g, at(d, o, d.v(S, 0, o)), r * 0.8, r * 0.05, null, r * 0.15); hand(g, at(d, o, d.v(S, 1, o)), r * 0.62, r * 0.06, '#F0A94A', r * 0.15); disc(g, r * 0.1, '#2C3033'); } },
    // three small scales in one case: oil pressure, oil heat, fuel pressure
    trio: { face(g, r) { g.strokeStyle = INK; g.lineWidth = r * 0.03; for (const [x, y, n] of [[0, -0.34, 'OIL °C'], [-0.42, 0.34, 'OIL'], [0.42, 0.34, 'FUEL']]) { g.beginPath(); g.arc(x * r, y * r, r * 0.34, -2.6, -0.54); g.stroke(); text(g, n, x * r, y * r + r * 0.16, r * 0.15, '#A9A48E'); } },
      draw(g, S, r) { for (const [x, y, v] of [[0, -0.34, alive(S, 0, 0.4, 0.3)], [-0.42, 0.34, alive(S, 0, 0.3, 0.45)], [0.42, 0.34, alive(S, 0, 0.5, 0.1)]]) { g.save(); g.translate(x * r, y * r); hand(g, -60 + 120 * v, r * 0.32, r * 0.04); g.restore(); } } },
  };
  function dialFace(g, r, d, o) {
    const lo = o.lo ?? d.lo, hi = o.hi ?? d.hi, st = o.step || d.step, div = o.div || d.div || 1, small_ = r < 34, n = Math.round((hi - lo) / st), sub = small_ ? 2 : 5;
    g.strokeStyle = INK; for (let i = 0; i <= n * sub; i++) { const v = lo + i * st / sub; if (v > hi + 1e-6) break; g.lineWidth = Math.max(0.8, r * (i % sub ? 0.018 : 0.035)); ray(g, at(d, o, v), r * (i % sub ? 0.87 : 0.8), r * 0.95); }
    const red = o.red ?? d.red; if (red !== undefined && red <= hi) { g.strokeStyle = '#E0402E'; g.lineWidth = r * 0.06; ray(g, at(d, o, red), r * 0.76, r * 0.96); }
    if (o.green) { g.strokeStyle = '#4E9A4A'; g.lineWidth = r * 0.06; g.beginPath(); g.arc(0, 0, r * 0.93, (at(d, o, o.green[0]) - 90) * RAD, (at(d, o, o.green[1]) - 90) * RAD); g.stroke(); }
    const skip = small_ && n > 5 ? 2 : 1, z = r * (small_ ? 0.3 : 0.21); for (let i = 0; i <= n; i += skip) { const v = lo + i * st, a = at(d, o, v) * RAD, s = (d.abs ? Math.abs(v) : v) / div; text(g, Number(s.toFixed(1)), Math.sin(a) * r * 0.62, -Math.cos(a) * r * 0.62, z, INK); }
    text(g, o.n || d.n, 0, r * (small_ ? 0.42 : 0.3), r * (small_ ? 0.22 : 0.145), '#B5B09A'); if (!small_ && (o.u || d.u)) text(g, o.u || d.u, 0, r * 0.46, r * 0.125, '#B5B09A');
  }
  const isDial = k => !!(DIAL[k] || SPECIAL[k]);
  function face_(g, r, k, o) { disc(g, r * 1.2, o.bg || '#0B0C0D'); g.fillStyle = INK; if (DIAL[k]) dialFace(g, r, DIAL[k], o); else if (SPECIAL[k].face) SPECIAL[k].face(g, r, o); }
  function needle(g, S, r, k, o) { const d = DIAL[k]; if (!d) return SPECIAL[k].draw(g, S, r, o); hand(g, at(d, o, d.v(S, o.i || 0, o)), r * 0.82, r * 0.055, o.hand, r * 0.2); disc(g, r * 0.1, '#2C3033'); }

  // Lamps: they light when it is true
  const LAMP = {
    STALL: S => S.stall > 0.3, GEAR: S => S.gearPos > 0.03 && S.gearPos < 0.97, FLAPS: S => S.flapPos > 0.05, BRAKE: S => S.brake > 0, FIRE: S => S.dmg && S.dmg.eng < 0.6, ENGINE: S => S.dmg && S.dmg.eng < 0.95, HYD: S => S.dmg && S.dmg.answer < 0.7, CAUTION: S => S.dmg && !!S.dmg.hurt, 'OIL P': S => !!S.crashed || S.dmg && S.dmg.eng < 0.2, FUEL: S => tank(S) < 0.25,
    LOCK: () => FS.combat.lock >= 1, LAUNCH: () => FS.combat.incoming < 1e8, ARM: () => !!FS.combat.armed, 'GUN HOT': () => !!FS.combat.hot, 'LOW ALT': S => S.agl < 150 && S.gearPos < 0.5, 'HIGH G': S => Math.abs(S.g) > 7.5, AOA: S => S.alpha > 0.3, 'A/B': S => S.spec.TAB && S.eng > 0.8, CTL: S => S.dmg && S.dmg.answer < 0.95,
  };
  const REDS = { FIRE: 1, STALL: 1, LAUNCH: 1 }, GREENS = { ARM: 1, LOCK: 1, 'A/B': 1, FLAPS: 1 };

  // Screens. Every page draws into a field W wide and H = 256 high
  const PAGE = {
    // Primary flight display. o.s: b = Boeing, a = Airbus, g = small planes (horizon over the whole screen, compass below)
    pfd(g, S, W, H, o) {
      const ga = o.s === 'g', air = o.s === 'a', tw = ga ? 52 : 46, cx = W / 2, cy = ga ? 96 : 118, x0 = ga ? 0 : tw + 6, x1 = ga ? W : W - tw - 8, y0 = ga ? 0 : 26, y1 = ga ? 256 : 212, k = ga ? 5 : 4;
      g.save(); g.beginPath(); if (air) { const m = (x1 - x0) / 2; g.ellipse(cx, cy, m, 93, 0, 0, TAU); g.rect(x0, cy - 60, m * 2, 120); } else g.rect(x0, y0, x1 - x0, y1 - y0); g.clip(); g.translate(cx, cy); g.rotate(-S.bank * RAD); g.translate(0, clamp(S.pitch, -85, 85) * k);
      g.fillStyle = air ? '#2E9BE0' : ga ? '#2F7FD0' : '#2C78B8'; g.fillRect(-500, -900, 1000, 900); g.fillStyle = air ? '#7C4A1E' : ga ? '#5E4A2C' : '#7A5230'; g.fillRect(-500, 0, 1000, 900); g.fillStyle = WHITE; g.fillRect(-500, -1.2, 1000, 2.4);
      const p0 = Math.round(S.pitch / 10) * 10; g.font = FONT(12); g.textAlign = 'center'; g.textBaseline = 'middle';
      for (let d = p0 - 30; d <= p0 + 30; d += 5) if (d && Math.abs(d) <= 90) { const w = d % 10 ? 12 : 26; g.fillRect(-w, -d * k - 0.8, 2 * w, 1.6); if (d % 10 === 0) { g.fillText(Math.abs(d), -38, -d * k); g.fillText(Math.abs(d), 38, -d * k); } } g.restore();
      const col = air ? '#F5E04A' : ga ? '#F5E04A' : WHITE; g.fillStyle = '#101214'; g.strokeStyle = col; g.lineWidth = 2; for (const s of [-1, 1]) { g.fillRect(cx + s * 40 - 14, cy - 2, 28, 5); g.strokeRect(cx + s * 40 - 14, cy - 2, 28, 5); } g.fillStyle = col; g.fillRect(cx - 2, cy - 2, 5, 5);
      g.save(); g.translate(cx, cy); g.strokeStyle = WHITE; g.lineWidth = 1.5; const R = ga ? 78 : 84; for (const a of [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60]) if (R * Math.sin(Math.abs(a) * RAD) < (x1 - x0) / 2) ray(g, a, R, R + (a % 30 ? 5 : 8)); g.rotate(-S.bank * RAD); g.fillStyle = col; g.beginPath(); g.moveTo(0, -R + 1); g.lineTo(5, -R + 10); g.lineTo(-5, -R + 10); g.fill(); g.restore();
      const ty0 = ga ? 18 : 26, ty1 = ga ? 172 : 212, tape = (x, w, v, st, px, right) => {
        g.save(); g.beginPath(); g.rect(x, ty0, w, ty1 - ty0); g.clip(); g.fillStyle = ga ? 'rgba(20,24,28,.5)' : 'rgba(52,58,64,.95)'; g.fillRect(x, ty0, w, ty1 - ty0); g.fillStyle = WHITE; g.font = FONT(12); g.textAlign = right ? 'left' : 'right'; g.textBaseline = 'middle';
        const b = Math.floor(v / st) * st; for (let i = -6; i <= 6; i++) { const n = b + i * st, y = cy + (v - n) / st * px; if (n < 0) continue; g.fillRect(right ? x : x + w - 6, y - 0.8, 6, 1.6); if (Math.round(n / st) % 2 === 0) g.fillText(n, right ? x + 9 : x + w - 9, y); } g.restore();
        g.fillStyle = '#000'; g.strokeStyle = air ? '#F5E04A' : WHITE; g.lineWidth = 1.5; g.fillRect(x + 1, cy - 11, w - 2, 22); g.strokeRect(x + 1, cy - 11, w - 2, 22); text(g, right ? Math.round(v / 10) * 10 : Math.round(v), x + w / 2, cy + 1, right ? 15 : 17, air ? GREEN : WHITE); };
      tape(2, tw, kt(S.ias), 10, 17); tape(W - tw - 4, tw + 2, feet(S), 100, 17, true); const fpm = Math.round(S.vs * FT * 0.6) * 100;
      if (ga) {
        g.save(); g.translate(cx, 212); g.fillStyle = 'rgba(16,20,24,.72)'; g.beginPath(); g.arc(0, 0, 52, 0, TAU); g.fill(); g.rotate(-S.hdg * RAD); rose(g, 50, {}, 10); if (FS.nav) { g.rotate(FS.nav.brg * RAD); hand(g, 0, 44, 4, MAG, 40); } g.restore(); window_(g, deg3(S.hdg) + '°', cx, 154, 40, 15, 13);
        g.fillStyle = '#101418'; g.fillRect(0, 0, W, 15); text(g, FS.nav ? `${FS.nav.name}  ${(FS.nav.dist / 1852).toFixed(1)} NM  ${deg3(FS.nav.brg)}°` : 'GPS', cx, 8, 11, MAG); text(g, `${fpm}`, W - 26, 182, 12, WHITE); text(g, `TAS ${Math.round(kt(S.tas))}`, 28, 182, 11, WHITE);
      } else {
        g.fillStyle = '#23282D'; g.fillRect(x0, 216, x1 - x0, 34); g.save(); g.beginPath(); g.rect(x0, 216, x1 - x0, 34); g.clip(); g.fillStyle = WHITE; for (let i = -4; i <= 4; i++) { const n = Math.round(S.hdg / 10) * 10 + i * 10, x = cx + (n - S.hdg) * 2.6, m = (n + 360) % 360; g.fillStyle = WHITE; g.fillRect(x - 0.7, 216, 1.4, m % 30 ? 5 : 8); if (m % 30 === 0) text(g, m / 10, x, 234, 12, WHITE); } g.restore(); g.fillStyle = col; g.beginPath(); g.moveTo(cx, 224); g.lineTo(cx + 5, 214); g.lineTo(cx - 5, 214); g.fill();
        text(g, `VS ${fpm}`, 4, 14, 12, GREEN, 'left'); text(g, `${deg3(S.hdg)}°`, W - 4, 14, 12, GREEN, 'right'); text(g, `M ${S.mach.toFixed(2)}`, 4, 232, 12, WHITE, 'left'); if (S.agl < 760) text(g, Math.round((S.agl - S.spec.GEAR_H) * FT), cx, 200, 15, air ? GREEN : WHITE);
        if (air && W > 220) { g.strokeStyle = '#8A9298'; g.lineWidth = 1; line(g, W / 2 - 28, 4, W / 2 - 28, 22); line(g, W / 2 + 28, 4, W / 2 + 28, 22); } text(g, S.stall > 0.3 ? 'STALL' : S.onGround ? 'GROUND' : S.vs > 1 ? 'CLIMB' : S.vs < -1 ? 'DESCENT' : 'ALT', cx, 14, 12, S.stall > 0.3 ? RED : air ? GREEN : MAG);
      }
    },
    // Map: compass rose, or o.arc = a wide arc ahead, with the airport picked in the game
    nav(g, S, W, H, o) {
      const n = FS.nav, arc = o.arc, cx = W / 2, cy = arc ? 214 : 142, R = arc ? 168 : Math.min(98, W / 2 - 8), z = 12;
      g.save(); g.beginPath(); g.rect(0, 24, W, 232); g.clip(); g.translate(cx, cy); g.strokeStyle = '#5B656C'; g.lineWidth = 1.5; for (const r of arc ? [R, R * 0.66, R * 0.33] : [R, R / 2]) circle(g, 0, 0, r);
      g.rotate(-S.hdg * RAD); g.fillStyle = WHITE; for (let d = 0; d < 360; d += 10) { g.save(); g.rotate(d * RAD); g.fillRect(-0.7, -R, 1.4, d % 30 ? 5 : 9); if (d % 30 === 0) text(g, { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[d] || d / 10, 0, -R + 18, z, WHITE); g.restore(); }
      if (n) { const range = n.dist < 8000 ? 8000 : n.dist < 16000 ? 16000 : 32000, r = Math.min(R - 4, n.dist / range * R), x = Math.sin(n.brg * RAD) * r, y = -Math.cos(n.brg * RAD) * r; g.strokeStyle = o.a ? GREEN : MAG; g.lineWidth = 2; g.setLineDash([5, 4]); line(g, 0, 0, x, y); g.setLineDash([]); g.save(); g.translate(x, y); g.rotate(n.run * RAD); g.fillStyle = WHITE; g.fillRect(-2.5, -13, 5, 26); g.restore(); }
      g.restore(); g.save(); g.translate(cx, cy); g.fillStyle = o.a ? '#F5E04A' : WHITE; g.beginPath(); g.moveTo(0, -12); g.lineTo(8, 12); g.lineTo(0, 7); g.lineTo(-8, 12); g.fill(); g.restore(); window_(g, deg3(S.hdg), cx, 13, 40, 20, 15);
      text(g, `GS ${Math.round(kt(Math.hypot(S.v.x, S.v.z)))}`, 5, 13, z, GREEN, 'left'); if (n) { g.textAlign = 'right'; text(g, `${(n.dist / 1852).toFixed(1)} NM`, W - 5, 13, z, MAG, 'right'); text(g, n.name, W - 5, 248, z, MAG, 'right'); }
    },
    // Engine page of airliners and of the glass fighters
    eng(g, S, W, H, o) {
      const n = XS.length, jet = S.spec.jet && !o.tq, w = (W - 8) / Math.max(2, n), rows = o.rows || 2, a0 = 0.75 * Math.PI;
      for (let i = 0; i < n; i++) {
        const x = n === 1 ? W / 2 : 4 + (i + 0.5) * w, r = Math.min(rows > 1 ? 33 : 44, w * 0.4);
        for (let q = 0; q < rows; q++) { const d = jet ? DIAL[q ? 'egt' : 'n1'] : DIAL[q ? 'np' : 'tq'], v = d.v(S, i, o), y = 46 + q * 76, k = clamp(v / d.hi, 0, 1); g.lineWidth = 5; g.strokeStyle = '#3A4247'; g.beginPath(); g.arc(x, y, r, a0, a0 + 1.5 * Math.PI); g.stroke(); g.strokeStyle = v > (d.red || 1e9) ? AMBER : o.a ? GREEN : WHITE; g.beginPath(); g.arc(x, y, r, a0, a0 + 1.5 * Math.PI * k); g.stroke(); text(g, jet && q ? Math.round(v * 100) : v.toFixed(jet ? 1 : 0), x, y + 2, r > 26 ? 15 : 12, o.a ? GREEN : WHITE); }
      }
      text(g, jet ? 'N1 %' : 'TQ %', W / 2, 14, 11, CYAN); if (rows > 1) text(g, jet ? 'EGT' : 'NP %', W / 2, 92, 11, CYAN); const y = rows > 1 ? 176 : 112;
      if (n < 3) { text(g, 'FF', W / 2, y, 11, CYAN); for (let i = 0; i < n; i++) text(g, Math.round(alive(S, i, 300, 2700) / 10) * 10, n === 1 ? W / 2 + 40 : 4 + (i + 0.5) * w, y, 14, WHITE); }
      g.strokeStyle = '#3A4247'; g.lineWidth = 1; line(g, 6, y + 14, W - 6, y + 14); text(g, 'FLAPS', 8, y + 32, 13, CYAN, 'left'); g.fillStyle = '#2C3338'; g.fillRect(62, y + 26, W - 76, 11); g.fillStyle = GREEN; g.fillRect(62, y + 26, (W - 76) * S.flapPos / 2, 11);
      if (S.spec.RETRACT !== false) { text(g, 'GEAR', 8, y + 56, 13, CYAN, 'left'); [0, 1, 2].forEach(i => { g.fillStyle = S.gearPos > 0.95 ? GREEN : S.gearPos > 0.05 ? AMBER : '#3A4247'; g.beginPath(); g.moveTo(72 + i * 26, y + 64); g.lineTo(63 + i * 26, y + 49); g.lineTo(81 + i * 26, y + 49); g.fill(); }); }
      if (S.brake > 0) text(g, 'BRAKE', W - 6, y + 56, 13, AMBER, 'right'); if (S.dmg && S.dmg.eng < 0.95) text(g, 'ENGINE', W - 6, y + 74, 13, RED, 'right');
    },
    // Systems page: control surfaces, load, hydraulics
    sys(g, S, W, H) {
      const D = S.dmg || {}, x = W / 2; text(g, 'FLT CTL', x, 16, 13, WHITE); g.save(); g.translate(x - 128, 0); g.strokeStyle = '#5B656C'; g.lineWidth = 2; g.beginPath(); g.moveTo(128, 34); g.quadraticCurveTo(142, 50, 141, 90); g.lineTo(226, 128); g.lineTo(226, 140); g.lineTo(141, 124); g.lineTo(138, 176); g.lineTo(168, 196); g.lineTo(168, 204); g.lineTo(128, 194); g.lineTo(88, 204); g.lineTo(88, 196); g.lineTo(118, 176); g.lineTo(115, 124); g.lineTo(30, 140); g.lineTo(30, 128); g.lineTo(115, 90); g.quadraticCurveTo(114, 50, 128, 34); g.stroke();
      g.fillStyle = GREEN; const ai = S.a * 9, bar = (a, b, w, v) => g.fillRect(a, b + Math.min(0, v), w, Math.abs(v) + 3); bar(196, 128, 20, -ai); bar(40, 128, 20, ai); bar(150, 200, 14, -S.e * 9); bar(92, 200, 14, -S.e * 9); g.restore();
      const bad = D.answer < 0.7; text(g, `G ${S.g.toFixed(1)}`, 8, 236, 13, GREEN, 'left'); text(g, bad ? 'HYD LOW' : 'HYD 3000', x, 236, 13, bad ? AMBER : GREEN); text(g, `FUEL ${Math.round(tank(S) * 100)}`, W - 8, 236, 13, tank(S) < 0.3 ? AMBER : GREEN, 'right');
    },
    // Radar: straight up = far, sideways = the angle, a horizon in the middle
    rdr(g, S, W, H, o) {
      const C = FS.combat, x0 = 22, x1 = W - 22, y0 = 26, y1 = 226, cx = W / 2; g.strokeStyle = o.dim || '#2F6B4B'; g.lineWidth = 1.5; g.strokeRect(x0, y0, x1 - x0, y1 - y0); for (const k of [0.25, 0.5, 0.75]) { line(g, x0 + (x1 - x0) * k, y1, x0 + (x1 - x0) * k, y1 - (k === 0.5 ? 200 : 8)); line(g, x0, y0 + 200 * k, x0 + 8, y0 + 200 * k); line(g, x1 - 8, y0 + 200 * k, x1, y0 + 200 * k); }
      g.save(); g.beginPath(); g.rect(x0, y0, x1 - x0, y1 - y0); g.clip(); g.translate(cx, 126 + clamp(S.pitch, -30, 30) * 2.4); g.rotate(-S.bank * RAD); g.strokeStyle = GREEN; g.lineWidth = 2; line(g, -78, 8, -78, 0, -22, 0); line(g, 78, 8, 78, 0, 22, 0); g.restore();
      const sweep = Math.sin(S.t * 1.7) * 0.5 + 0.5; g.fillStyle = 'rgba(125,235,166,.18)'; if (C.armed) g.fillRect(x0 + sweep * (x1 - x0 - 6), y0, 6, 200); g.fillStyle = GREEN; g.beginPath(); g.moveTo(x0 + sweep * (x1 - x0), y1 - 8); g.lineTo(x0 + sweep * (x1 - x0) + 5, y1); g.lineTo(x0 + sweep * (x1 - x0) - 5, y1); g.fill();
      if (C.armed && C.blips) C.blips(S, (x, y, hot) => { const az = Math.atan2(x, y), r = Math.hypot(x, y); if (Math.abs(az) > 1.05) return; const X = cx + az / 1.05 * (x1 - cx - 4), Y = y1 - 4 - r * 190; g.fillStyle = hot ? '#FF8A5C' : GREEN; if (hot) { g.strokeStyle = g.fillStyle; circle(g, X, Y, 9); } g.fillRect(X - 5, Y - 3.5, 10, 7); });
      const z = o.metric; text(g, z ? Math.round(S.ias * 3.6) : Math.round(kt(S.ias)), x0, 13, 14, GREEN, 'left'); text(g, z ? Math.round(S.alt) : Math.round(feet(S) / 10) * 10, x1, 13, 14, GREEN, 'right'); text(g, deg3(S.hdg), cx, 13, 14, GREEN); text(g, C.armed ? C.lock >= 1 ? 'LOCK' : 'SEARCH' : 'STBY', cx, 242, 14, C.lock >= 1 ? '#FF8A5C' : GREEN); text(g, C.armed ? `M${C.missiles || 0}` : '', x0, 242, 14, GREEN, 'left'); text(g, z ? '15 KM' : '8 NM', x1, 242, 13, GREEN, 'right');
    },
    // Situation from above: own plane in the middle, others round it, the airport
    sa(g, S, W, H, o) {
      const C = FS.combat, cx = W / 2, cy = 138, R = Math.min(W / 2 - 10, 100), n = FS.nav; g.strokeStyle = '#3E6A7C'; g.lineWidth = 1.5; for (const r of [R, R * 0.66, R * 0.33]) circle(g, cx, cy, r); g.save(); g.translate(cx, cy); g.rotate(-S.hdg * RAD); g.strokeStyle = WHITE; for (let d = 0; d < 360; d += 30) ray(g, d, R - 7, R); text(g, 'N', 0, -R + 15, 13, WHITE); if (n) { const r = Math.min(R - 6, n.dist / 15000 * R); g.rotate(n.brg * RAD); g.strokeStyle = MAG; g.setLineDash([4, 4]); line(g, 0, 0, 0, -r); g.setLineDash([]); g.strokeRect(-4, -r - 4, 8, 8); } g.restore();
      g.fillStyle = 'rgba(125,235,166,.1)'; g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, R, -Math.PI / 2 - 1.05, -Math.PI / 2 + 1.05); g.fill(); if (C.armed && C.blips) C.blips(S, (x, y, hot) => { const X = cx + x * R, Y = cy - y * R; g.fillStyle = hot ? RED : AMBER; g.beginPath(); g.moveTo(X, Y - 8); g.lineTo(X + 7, Y + 6); g.lineTo(X - 7, Y + 6); g.fill(); });
      g.fillStyle = CYAN; g.beginPath(); g.moveTo(cx, cy - 9); g.lineTo(cx + 7, cy + 8); g.lineTo(cx - 7, cy + 8); g.fill(); text(g, deg3(S.hdg), cx, 14, 15, WHITE); text(g, `GS ${Math.round(kt(S.tas))}`, 6, 14, 13, GREEN, 'left'); if (n) text(g, `${(n.dist / 1852).toFixed(1)} NM`, W - 6, 14, 13, MAG, 'right');
    },
    // Weapons: outline of the plane, what hangs on it, rounds, flares
    sms(g, S, W, H, o) {
      const C = FS.combat, st = C.stores || [], sel = C.store, cx = W / 2; text(g, C.armed ? 'ARM' : 'SAFE', cx, 14, 15, C.armed ? RED : GREEN); g.strokeStyle = GREEN; g.lineWidth = 2; line(g, 20, 66, cx - 16, 48, cx - 9, 26, cx + 9, 26, cx + 16, 48, W - 20, 66);
      let q = 0; const all = st.reduce((a, s) => a + s.n, 0) || 1, gap = Math.min(24, (W - 44) / all); for (const s of st) for (let i = 0; i < s.n; i++, q++) { const x = cx + ((q >> 1) + 0.6) * gap * (q & 1 ? 1 : -1); if (Math.abs(x - cx) > W / 2 - 12) continue; g.fillStyle = i < s.left ? s === sel ? AMBER : GREEN : '#26332C'; g.fillRect(x - 3, 70, 6, 26); }
      const L = [[`GUN ${C.rounds || 0}`, C.hot ? RED : GREEN], ...st.slice(0, 4).map(s => [`${s.left} ${s.name}`, s === sel ? AMBER : GREEN]), [`FLARE ${C.flares ?? 0}`, CYAN]]; L.forEach(([t, c], i) => { g.fillStyle = c; g.font = FONT(16); g.textAlign = 'left'; g.fillText(t, 12, 118 + i * 23, W - 20); });
    },
    // Horizon as green lines only (F-14 VDI, F/A-18 standby)
    vdi(g, S, W, H) {
      g.save(); g.beginPath(); g.rect(6, 6, W - 12, 244); g.clip(); g.translate(W / 2, 128); g.rotate(-S.bank * RAD); g.translate(0, clamp(S.pitch, -80, 80) * 4); g.fillStyle = '#0E3B22'; g.fillRect(-400, 0, 800, 800); g.strokeStyle = GREEN; g.lineWidth = 3; line(g, -400, 0, 400, 0); g.lineWidth = 1.2; for (let i = 1; i < 9; i++) line(g, -400, i * i * 5, 400, i * i * 5); g.lineWidth = 2; for (let d = -80; d <= 80; d += 10) if (d) { line(g, -46, -d * 4, -20, -d * 4); line(g, 20, -d * 4, 46, -d * 4); text(g, Math.abs(d), -60, -d * 4, 14, GREEN); } g.restore();
      g.strokeStyle = WHITE; g.lineWidth = 3; line(g, W / 2 - 60, 128, W / 2 - 22, 128, W / 2 - 11, 142, W / 2, 128, W / 2 + 11, 142, W / 2 + 22, 128, W / 2 + 60, 128); text(g, deg3(S.hdg), W / 2, 18, 17, GREEN); text(g, Math.round(kt(S.ias)), 12, 236, 16, GREEN, 'left'); text(g, Math.round(feet(S) / 10) * 10, W - 12, 236, 16, GREEN, 'right');
    },
    // Camera picture in grey: ground, horizon, the runway of the airport picked in the game, cross
    tv(g, S, W, H, o) {
      const k = 9, n = FS.nav, cx = W / 2, cy = 128 + (o.down || 0) * k; g.save(); g.beginPath(); g.rect(0, 0, W, 256); g.clip(); g.translate(cx, 128); g.rotate(-S.bank * RAD); g.translate(0, (S.pitch - (o.down || 0)) * k); g.fillStyle = '#4E5652'; g.fillRect(-500, -900, 1000, 900); g.fillStyle = '#7F8A84'; g.fillRect(-500, 0, 1000, 900); g.fillStyle = '#A9B4AE'; g.fillRect(-500, -2, 1000, 5); g.fillStyle = '#6A746E'; for (let i = 1; i < 7; i++) g.fillRect(-500, i * i * 7, 1000, i * 1.6);
      if (n) { const a = ((n.brg - S.hdg + 540) % 360 - 180), dip = Math.atan2(Math.max(5, S.agl), Math.max(60, n.dist)) / RAD; if (Math.abs(a) < 30) { const s = clamp(9000 / n.dist, 1, 14); g.fillStyle = '#E8F0EA'; g.beginPath(); g.moveTo(a * k - 3 * s, dip * k + 4 * s); g.lineTo(a * k + 3 * s, dip * k + 4 * s); g.lineTo(a * k + 1.2 * s, dip * k - 3 * s); g.lineTo(a * k - 1.2 * s, dip * k - 3 * s); g.fill(); } } g.restore();
      g.strokeStyle = '#F4FFF8'; g.lineWidth = 2; const L = FS.combat.lock >= 1 ? 7 : 16; line(g, cx, 40, cx, 128 - L); line(g, cx, 128 + L, cx, 216); line(g, 30, 128, cx - L, 128); line(g, cx + L, 128, W - 30, 128); if (FS.combat.lock >= 1) g.strokeRect(cx - 22, 106, 44, 44); text(g, o.t || 'TV', 10, 16, 15, '#F4FFF8', 'left'); text(g, deg3(S.hdg), cx, 16, 15, '#F4FFF8'); if (n) text(g, `${(n.dist / 1852).toFixed(1)}`, W - 10, 16, 15, '#F4FFF8', 'right'); text(g, FS.combat.armed ? 'ARM' : 'SAFE', W - 10, 240, 15, '#F4FFF8', 'right');
    },
    // Lines of text: keypad display under the head-up display
    ded(g, S, W, H, o) {
      const n = FS.nav, h = FS.sky.hour || 0, s = FS.combat.store, big = o.lines ? 256 / o.lines : 256 / 4, z = big * 0.62, L = [[`HDG ${deg3(S.hdg)}`, `${pad(Math.floor(h) % 24, 2)}:${pad(Math.floor(h % 1 * 60), 2)}`], [n ? `NAV ${deg3(n.brg)}` : 'NAV', n ? `${(n.dist / 1852).toFixed(1)}` : ''], [`G ${S.g.toFixed(1)}`, `M ${S.mach.toFixed(2)}`], [s ? s.name.toUpperCase() : 'NAV MODE', s ? String(s.left) : '']];
      L.slice(0, o.lines || 4).forEach(([a, b], i) => { const y = big * (i + 0.52); g.fillStyle = o.col || GREEN; g.font = FONT(z); g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillText(a, W * 0.03, y, W * 0.62); g.textAlign = 'right'; g.fillText(b, W * 0.97, y, W * 0.32); });
    },
    // Engine numbers in two columns (F/A-18 IFEI, F-22 up-front display). o.r = rows
    num(g, S, W, H, o) {
      const R = [['RPM', (S, i) => DIAL.rpm.v(S, i)], ['TEMP', (S, i) => DIAL.egt.v(S, i) * 100], ['FF', (S, i) => DIAL.ff.v(S, i) * 1000], ['NOZ', (S, i) => DIAL.noz.v(S, i)], ['OIL', (S, i) => DIAL.oil.v(S, i)]].slice(0, o.r || 5), h = 256 / R.length, n = Math.min(2, XS.length); R.forEach(([t, f], q) => { const y = h * (q + 0.52); text(g, t, W / 2, y, h * 0.42, GREY); for (let i = 0; i < n; i++) text(g, Math.round(f(S, i)), n > 1 ? W * (i ? 0.95 : 0.05) : W * 0.95, y, h * 0.66, o.col || WHITE, n > 1 && !i ? 'left' : 'right'); });
    },
    // Vertical tapes, one pair for each value (F-14 engines, Mirage)
    tape(g, S, W, H, o) {
      const K = o.of || ['rpm', 'tit', 'ff'], n = Math.min(XS.length, 2), w = W / K.length; K.forEach((k, q) => { const d = DIAL[k], x = q * w, bw = Math.min(13, w * 0.2), hi = o.hi && o.hi[q] || d.hi; g.strokeStyle = g.fillStyle = INK; g.lineWidth = 1; const sc = v => 232 - clamp((v - d.lo) / (hi - d.lo), 0, 1) * 196; for (let v = d.lo; v <= hi + 1e-6; v += d.step) { line(g, x + w / 2 - 5, sc(v), x + w / 2 + 5, sc(v)); text(g, Number(v.toFixed(1)), x + w * 0.5, sc(v) - 8, 11, INK); } for (let i = 0; i < n; i++) { const X = x + w * (n > 1 ? i ? 0.84 : 0.16 : 0.16), y = sc(d.v(S, i, o)); g.fillStyle = '#1D2326'; g.fillRect(X - bw / 2, 36, bw, 196); g.fillStyle = d.red && d.v(S, i, o) > d.red ? RED : '#E9E4DA'; g.fillRect(X - bw / 2, y, bw, 232 - y); } text(g, d.n.split(' ')[0], x + w / 2, 14, 13, '#C9C4AE'); text(g, 'L   R'.slice(0, n > 1 ? 5 : 0), x + w / 2, 246, 11, '#C9C4AE'); });
    },
    // one value on a thin vertical strip: angle of attack or climb
    strip(g, S, W, H, o) { const d = DIAL[o.of], v = d.v(S, 0, o), px = 200 / ((d.hi - d.lo) * (o.zoom || 0.5)), cy = 128; g.save(); g.beginPath(); g.rect(2, 8, W - 4, 240); g.clip(); for (let q = d.lo; q <= d.hi; q += d.step / 5) { const y = cy + (v - q) * px, m = Math.abs(q / d.step - Math.round(q / d.step)) < 0.01; if (y < 0 || y > 256) continue; g.fillStyle = INK; g.fillRect(m ? W * 0.62 : W * 0.75, y - 1, W * 0.4, 2); if (m) text(g, Math.abs(Math.round(q)), W * 0.34, y, 24, INK); } g.restore(); g.fillStyle = '#F09A34'; g.fillRect(0, cy - 2, W, 4); },
    // Row of small windows: autopilot panel
    fcu(g, S, W, H, o) { const L = [['SPD', pad(kt(S.ias), 3)], ['HDG', deg3(S.hdg)], ['ALT', pad(feet(S) / 100, 3) + '00'], ['V/S', String(Math.round(S.vs * FT * 0.6) * 100)]].slice(0, o.n || 4), w = W / L.length; L.forEach(([n, v], i) => { const x = i * w; g.fillStyle = '#0B0A08'; g.fillRect(x + 6, 0, w - 12, 256); text(g, n, x + w / 2, 46, 60, '#A9A493'); g.fillStyle = o.col || '#FFC46B'; g.font = FONT(130); g.textAlign = 'center'; g.fillText(v, x + w / 2, 164, w - 26); }); },
    // Computer on the pedestal: route page
    cdu(g, S, W, H, o) { const n = FS.nav, L = [['RTE LEGS', '1/1'], [n ? n.name.toUpperCase().slice(0, 14) : '----', ''], [n ? `RWY ${n.rwy}` : '', n ? `${deg3(n.brg)}°` : ''], ['DIST', n ? `${(n.dist / 1852).toFixed(1)}NM` : '---'], ['ETA', n ? `${Math.min(99, n.dist / Math.max(20, S.tas) / 60).toFixed(0)} MIN` : '--'], ['GS', `${Math.round(kt(Math.hypot(S.v.x, S.v.z)))}KT`], ['TAS', `${Math.round(kt(S.tas))}KT`], ['ALT', `${Math.round(feet(S) / 10) * 10}FT`]]; L.forEach(([a, b], i) => { const y = 18 + i * 31.5; g.font = FONT(21); g.textBaseline = 'middle'; g.fillStyle = i === 0 ? WHITE : i < 3 ? o.a ? GREEN : MAG : o.a ? CYAN : GREEN; g.textAlign = 'left'; g.fillText(a, 8, y, W * 0.62); g.textAlign = 'right'; g.fillText(b, W - 8, y, W * 0.42); }); },
    // Radio and clock
    radio(g, S, W, H) { const h = FS.sky.hour || 0; text(g, '121.50', W - 10, 62, 74, o_radio, 'right'); text(g, 'COM', 10, 62, 34, GREY, 'left'); text(g, `${pad(Math.floor(h) % 24, 2)}:${pad(Math.floor(h % 1 * 60), 2)}`, W - 10, 186, 74, o_radio, 'right'); text(g, 'UTC', 10, 186, 34, GREY, 'left'); },
    // Lamps in a grid. o.on = names from LAMP, o.c = columns
    lamps(g, S, W, H, o) { const c = o.c || 2, r = Math.ceil(o.on.length / c), w = W / c, h = 256 / r; o.on.forEach((n, i) => { const lit = LAMP[n] && LAMP[n](S), x = (i % c) * w, y = Math.floor(i / c) * h, col = REDS[n] ? '#FF4A36' : GREENS[n] ? '#5BE28A' : '#FFB53A'; g.fillStyle = lit ? col : '#17191A'; g.fillRect(x + w * 0.04, y + h * 0.08, w * 0.92, h * 0.84); g.fillStyle = lit ? '#120A06' : '#4B4E4C'; g.font = FONT(Math.min(h * 0.46, w * 0.26)); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n, x + w / 2, y + h * 0.53, w * 0.86); }); },
    // Three green lights for the wheels
    gear3(g, S, W, H) { const lit = i => S.gearPos > 0.97 && !(S.dmg && S.dmg.legs && !S.dmg.legs[i]) ? '#4FE07A' : S.gearPos > 0.03 ? '#E0402E' : '#26332B'; [[W / 2, 74], [W * 0.24, 168], [W * 0.76, 168]].forEach(([x, y], i) => { g.fillStyle = lit(i); g.beginPath(); g.arc(x, y, 40, 0, TAU); g.fill(); }); text(g, 'WHEELS', W / 2, 236, 32, INK); },
    // F-35: thin line of facts along the top of the big screen
    bar(g, S, W, H) { const L = [`FUEL ${Math.round(tank(S) * 100)}%`, `ENG ${Math.round(DIAL.rpm.v(S, 0))}%`, S.gearPos > 0.97 ? 'GEAR DOWN' : S.gearPos > 0.03 ? 'GEAR ..' : 'GEAR UP', `FLAP ${Math.round(S.flapPos * 20)}`, FS.combat.armed ? 'ARM' : 'SAFE', `${pad(Math.floor(FS.sky.hour || 0) % 24, 2)}:${pad(Math.floor((FS.sky.hour || 0) % 1 * 60), 2)}`]; g.fillStyle = '#12222C'; g.fillRect(0, 0, W, 256); L.forEach((s, i) => text(g, s, W * (i + 0.5) / L.length, 130, 130, CYAN)); },
    // Two words for the wheels (Spitfire, Bf 109)
    word(g, S, W, H, o) { const up = S.gearPos < 0.03, dn = S.gearPos > 0.97; g.fillStyle = up ? '#8A2E24' : '#1D1F20'; g.fillRect(8, 8, W - 16, 114); g.fillStyle = dn ? '#2F8F4E' : '#1D1F20'; g.fillRect(8, 134, W - 16, 114); text(g, 'UP', W / 2, 68, 80, up ? '#FFE9DC' : '#5A5D5C'); text(g, 'DOWN', W / 2, 194, 80, dn ? '#E9FFEE' : '#5A5D5C'); },
  };
  const o_radio = '#FFB84D';

  // ---------- head-up display and gunsights ----------
  // Marks line up with the world outside. q = pixels per metre on the glass, K = pixels per unit of tan(angle), HY = where straight ahead falls
  const glass = h => { const q = Math.min(512 / Math.max(h.w, h.h), h.k ? 2300 : 9999); return { q, W: h.w * q, H: h.h * q, K: q * -h.z, HX: (h.w / 2 - (h.x || 0)) * q, HY: (h.y + h.h / 2) * q }; };
  function headUp(g, S, h) {
    const G = glass(h), { W, H, K, HX, HY } = G, m = h.metric, e = W / 512, C = FS.combat, z = 24 * Math.max(0.8, e); g.clearRect(0, 0, 512, 512); g.strokeStyle = g.fillStyle = '#58FF9A'; g.lineWidth = 3; g.font = FONT(z); g.textBaseline = 'middle';
    g.save(); g.beginPath(); g.rect(W * 0.13, H * 0.12, W * 0.74, H * 0.76); g.clip(); g.translate(HX, HY); g.rotate(-S.bank * RAD); g.textAlign = 'center'; const p0 = Math.round(S.pitch / 5) * 5;
    for (let d = p0 - 15; d <= p0 + 15; d += 5) {
      if (Math.abs(d) > 85 || Math.abs(d - S.pitch) > 40) continue; const y = Math.tan((S.pitch - d) * RAD) * K, w = (d ? 62 : 190) * e;
      g.setLineDash(d < 0 ? [12, 8] : []); line(g, -w, y, -24 * e, y); line(g, 24 * e, y, w, y); if (d) { g.fillText(d, -w - 24, y); g.fillText(d, w + 24, y); }
    }
    g.restore(); g.setLineDash([]);
    if (S.tas > 15) { const x = HX + clamp(Math.tan(S.beta) * K, -W * 0.33, W * 0.33), y = HY + clamp(Math.tan(S.alpha) * K, -H * 0.3, H - HY - 60); circle(g, x, y, 10); line(g, x - 10, y, x - 28, y); line(g, x + 10, y, x + 28, y); line(g, x, y - 10, x, y - 20); }
    line(g, HX - 12, HY, HX + 12, HY); line(g, HX, HY - 12, HX, HY + 12);
    const boxed = (s, x, y, w) => { if (!m) g.strokeRect(x, y - 17, w, 34); g.textAlign = 'center'; g.font = FONT(m ? z * 1.15 : z); g.fillText(s, x + w / 2, y + 1); }, yb = Math.min(HY + 30, H * 0.62);
    boxed(Math.round(m ? S.ias * 3.6 : kt(S.ias)), 8, m ? 70 : yb, 74); boxed(m ? Math.round(S.alt / 10) * 10 : Math.round(S.alt * FT / 10) * 10, W - 98, m ? 70 : yb, 92); boxed(deg3(S.hdg), W / 2 - 34, 26, 68);
    g.font = FONT(z); g.textAlign = 'left'; g.fillText(`G ${S.g.toFixed(1)}`, 10, H - 76); g.fillText(`M ${S.mach.toFixed(2)}`, 10, H - 48); if (C.armed) { const s = C.store; g.fillText(s ? `${s.left} ${s.name.split(' ')[0]}` : `MSL ${C.missiles}`, 10, H - 20); }
    g.textAlign = 'right'; if (S.gearPos > 0.05) g.fillText(S.gearPos > 0.95 ? 'GEAR' : 'GEAR..', W - 10, H - 48); if (S.agl < 1500) g.fillText(`R ${Math.max(0, Math.round((S.agl - S.spec.GEAR_H) * (m ? 1 : FT)))}`, W - 10, H - 76); g.textAlign = 'center'; if (C.lock >= 1) g.fillText('SHOOT', W / 2, H - 20);
  }
  // Light rings of old gunsights. The gyro sights (k14, lcoss) trail behind in a turn, as the real ones do
  const RING = {
    gm2(g, r) { circle(g, 0, 0, r(48)); line(g, -r(48), 0, -r(16), 0); line(g, r(16), 0, r(48), 0); },
    revi(g, r) { circle(g, 0, 0, r(50)); line(g, -r(66), 0, -r(8), 0); line(g, r(8), 0, r(66), 0); line(g, 0, r(8), 0, r(66)); line(g, 0, -r(66), 0, -r(42)); },
    l3(g, r) { circle(g, 0, 0, r(50)); for (const a of [0, 90, 180, 270]) ray(g, a, r(42), r(58)); line(g, 0, r(12), 0, r(18)); line(g, 0, r(24), 0, r(30)); },
    k14(g, r, S) { line(g, -r(7), 0, r(7), 0); line(g, 0, -r(7), 0, r(7)); const d = clamp((S.g - 1) * 9, -20, 45); g.save(); g.translate(0, r(d)); for (let i = 0; i < 6; i++) { g.save(); g.rotate(i * TAU / 6); g.beginPath(); g.moveTo(0, -r(38)); g.lineTo(r(4), -r(44)); g.lineTo(0, -r(52)); g.lineTo(-r(4), -r(44)); g.fill(); g.restore(); } g.restore(); },
    lcoss(g, r, S) { g.translate(0, r(clamp((S.g - 1) * 7, -15, 40))); circle(g, 0, 0, r(25)); for (let a = 0; a < 360; a += 45) ray(g, a, r(50), r(57)); g.save(); g.rotate(-S.bank * RAD); line(g, r(57), 0, r(68), 0); line(g, -r(57), 0, -r(68), 0); line(g, 0, -r(57), 0, -r(68)); g.restore(); },
    pki(g, r) { circle(g, 0, 0, r(28)); circle(g, 0, 0, r(56)); line(g, -r(70), 0, r(70), 0); line(g, 0, -r(70), 0, r(70)); },
  };
  function sight(g, S, h) { const G = glass(h); g.clearRect(0, 0, 512, 512); g.save(); g.beginPath(); g.rect(0, 0, G.W, G.H); g.clip(); g.translate(G.HX, G.HY); g.strokeStyle = g.fillStyle = h.col || '#FFAE42'; g.lineWidth = 3.4; g.fillRect(-3.5, -3.5, 7, 7); RING[h.k](g, mil => mil / 1000 * G.K, S); g.restore(); }
  function sightBody(g, h, P) {
    const x = h.x || 0, y0 = h.y - h.h / 2, y1 = h.y + h.h / 2, z = h.z, w = h.w / 2, F = P.F, top = P.hood ? P.hood.y + (P.hood.h || 0) : y0;
    if (h.k) {                                                // gunsight: a box or tube with a leaning plate of glass
      const c = h.body || '#17191A'; soft(g.color(c), x - w * 0.95, Math.min(top, y0) - 0.03, z - 0.07, x + w * 0.95, y0 - 0.012, z + 0.045, 0.014); g.color(c).rod([x, y0 - 0.02, z - 0.005], [x, y0 + 0.002, z - 0.005], w * 0.7, w * 0.62, 16);
      pipe(g.color('#4A4E50'), [[x - w, y0 - 0.015, z + 0.006], [x - w, y1 - 0.012, z - 0.002], [x - w + 0.012, y1, z - 0.003], [x + w - 0.012, y1, z - 0.003], [x + w, y1 - 0.012, z - 0.002], [x + w, y0 - 0.015, z + 0.006]], 0.0016); if (h.k === 'k14' || h.k === 'gm2') soft(g.color('#2A2622'), x - w * 1.1, y0 - 0.045, z + 0.045, x + w * 1.1, y0 - 0.006, z + 0.075, 0.012); return;
    }
    if (h.t === 'screen') return;                             // thrown on the windscreen itself (F-14)
    if (h.t === 'drop') { const t = 0.285; for (const s of [-1, 1]) pipe(g.color('#2A2D30'), [[x + s * w * 0.8, t, z + 0.06], [x + s * w, y1, z], [x + s * w, y0, z - 0.012]], 0.0045); pipe(g, [[x - w, y0, z - 0.012], [x + w, y0, z - 0.012]], 0.003); soft(g, x - w * 0.85, t - 0.02, z + 0.04, x + w * 0.85, t + 0.2, z + 0.2, 0.02); return; }
    const box = h.box ?? 0.1, wide = h.t === 'wide'; soft(g.color(h.body || '#1A1C1E'), x - box, Math.min(top, y0) - 0.045, z + 0.0, x + box, y0 + (wide ? 0.0 : 0.012), z + 0.13, 0.02);
    if (wide) { const r = 0.02; pipe(g.color('#26292B'), [[x - w, y0, z + 0.02], [x - w - 0.003, h.y, z], [x - w + r, y1, z - 0.01], [x + w - r, y1, z - 0.01], [x + w + 0.003, h.y, z], [x + w, y0, z + 0.02]], 0.0045); for (const s of [-1, 1]) soft(g, x + s * w - 0.008, y0 - 0.05, z, x + s * w + 0.008, y0 + 0.035, z + 0.06, 0.004); }
    else { for (const s of [-1, 1]) pipe(g.color('#1A1C1E'), [[x + s * w * 0.9, y0 - 0.02, z + 0.07], [x + s * w, y0 + 0.06, z + 0.03], [x + s * w, y1 - 0.008, z]], 0.005); pipe(g, [[x - w, y1 - 0.008, z], [x - w * 0.7, y1 + 0.006, z], [x + w * 0.7, y1 + 0.006, z], [x + w, y1 - 0.008, z]], 0.0035); }
  }

  // ---------- the room: open tub under a canopy, or a closed cabin. All of it comes from the entry of the plane in cockpits.js ----------
  const arc = (z, w, h, y, lean, from, to) => { const b = []; for (let i = 0; i <= 26; i++) { const t = (from ?? -1) + ((to ?? 1) - (from ?? -1)) * i / 26, a = t * Math.PI / 2; b.push([Math.sin(a) * w, y + Math.cos(a) * h, z + (lean || 0) * Math.cos(a)]); } return b; };
  const bowAt = (b, sill, x) => { const c = Math.sqrt(Math.max(0, 1 - (x / b.w) * (x / b.w))); return [x, sill + b.h * c, b.z + (b.lean || 0) * c]; };
  // Loose things on the walls: screws on the rails, breakers, a lamp on a bent neck, cables with clamps, oxygen hose, map pocket, canopy lever, placards
  function trims(g, P) {
    const { W, F, sill } = P, X = W - 0.028, old = !!P.ribs; for (const s of [-1, 1]) {
      for (let i = 0; i < 13; i++) g.color('#7E8487').rod([s * (W + 0.012), sill + 0.0005, -0.86 + i * 0.1], [s * (W + 0.012), sill + 0.003, -0.86 + i * 0.1], 0.0055, 0.0045, 8);
      const y = sill - 0.07; pipe(g.color('#23272A'), [[s * X, y, -0.84], [s * X, y - 0.012, -0.4], [s * X, y, 0.1]], 0.0075); pipe(g.color(old ? '#7A6A3E' : '#3E4A54'), [[s * X, y - 0.024, -0.84], [s * X, y - 0.04, -0.4], [s * X, y - 0.024, 0.1]], 0.0055); for (const z of [-0.72, -0.5, -0.28, -0.06]) soft(g.color('#8C9194'), Math.min(s * X, s * (X - 0.014)), y - 0.036, z - 0.007, Math.max(s * X, s * (X - 0.014)), y + 0.01, z + 0.007, 0.002);
    }
    for (let i = 0; i < 12; i++) { const z = -0.26 + (i % 6) * 0.032, y = sill - 0.135 - (i > 5 ? 0.034 : 0); g.color('#141618').rod([X + 0.002, y, z], [X - 0.012, y, z], 0.0105, 0.01, 12).color(i % 5 === 3 ? '#C9A227' : '#C6C9C7').rod([X - 0.012, y, z], [X - 0.0128, y, z], 0.0045, 0.0045, 8); }
    pipe(g.color('#17191B'), [[X, sill - 0.05, -0.12], [X - 0.03, sill - 0.004, -0.15], [X - 0.035, sill + 0.02, -0.2], [X - 0.045, sill + 0.015, -0.25]], 0.0045); g.color('#1E2123').rod([X - 0.045, sill + 0.015, -0.25], [X - 0.055, sill + 0.002, -0.29], 0.011, 0.016, 14).color('#F1E3B4').rod([X - 0.055, sill + 0.002, -0.29], [X - 0.0553, sill + 0.0015, -0.291], 0.0135, 0.0135, 14);
    const hose = []; for (let i = 0; i <= 20; i++) { const t = i / 20; hose.push([-(W - 0.12) * (1 - t) - 0.1 * t, (P.con && P.con.y || -0.5) + 0.01 + Math.sin(t * 3.14) * 0.05 - t * 0.12, 0.1 - Math.sin(t * 3.14) * 0.16]); } pipe(g.color(old ? '#5A3F28' : '#56604F'), hose, 0.0145); for (let i = 1; i < 20; i++) { const a = hose[i], b = hose[i + 1]; g.color(old ? '#3E2B1B' : '#3A4236').rod(a, [a[0] + (b[0] - a[0]) * 0.3, a[1] + (b[1] - a[1]) * 0.3, a[2] + (b[2] - a[2]) * 0.3], 0.0165, 0.0165, 10); }
    soft(g.color(old ? '#6A5636' : '#4B5147'), X - 0.03, sill - 0.36, -0.02, X, sill - 0.2, 0.2, 0.006); g.color('#E4DFC8').box(X - 0.023, sill - 0.21, 0.01, X - 0.012, sill - 0.165, 0.16); g.color('#B9C7A4').box(X - 0.012, sill - 0.21, 0.03, X - 0.006, sill - 0.175, 0.18);
    if (!old) { const x = -(W + 0.0), y = sill + 0.006; soft(g.color('#1C1F21'), x - 0.02, y - 0.004, -0.66, x + 0.022, y + 0.012, -0.55, 0.004); for (let i = 0; i < 5; i++) g.color(i % 2 ? '#141516' : '#D6A92A').rod([x + 0.004, y + 0.018, -0.655 + i * 0.02], [x + 0.004, y + 0.018, -0.635 + i * 0.02], 0.0075, 0.0075, 10); }
    for (const [x, z, w, c] of [[-(W - 0.026), -0.62, 0.05, '#C8332A'], [W - 0.026, -0.56, 0.06, '#D8D4C4']]) { const q = Math.sign(x); g.color(c).box(Math.min(x, x - q * 0.0015), sill - 0.185, z - w / 2, Math.max(x, x - q * 0.0015), sill - 0.15, z + w / 2); g.color('#F0ECDD'); for (let i = 0; i < 3; i++) if (c === '#C8332A') g.box(Math.min(x - q * 0.0015, x - q * 0.002), sill - 0.178 + i * 0.01, z - w * 0.4, Math.max(x - q * 0.0015, x - q * 0.002), sill - 0.1755 + i * 0.01, z + w * (0.4 - i * 0.12)); }
  }
  function tub(g, G3, P) {
    const { W, F, sill } = P, c = P.col, fl = -1.12, end = -1.0, in_ = W - 0.025;
    g.color(c.wall); quad(g, [-W, fl, 0.75], [W, fl, 0.75], [W, fl, end], [-W, fl, end]);
    for (const s of [-1, 1]) { const x = s * W, a = [x, fl, 0.75], b = [x, fl, end], d = [x, sill, end], e = [x, sill, 0.75]; if (s < 0) quad(g, a, b, d, e); else quad(g, b, a, e, d); }
    quad(g, [-W, fl, end + 0.005], [W, fl, end + 0.005], [W, sill, end + 0.005], [-W, sill, end + 0.005]); quad(g, [W, fl, 0.74], [-W, fl, 0.74], [-W, sill, 0.74], [W, sill, 0.74]);
    for (const s of [-1, 1]) {                                // rails the canopy closes on, ribs and pipes on the walls of old planes
      soft(g.color(c.rail || c.wall), Math.min(s * in_, s * (W + 0.1)), sill - 0.42, end - 0.02, Math.max(s * in_, s * (W + 0.1)), sill, 0.78, 0.02); pipe(g.color('#0F1112'), [[s * (in_ + 0.01), sill + 0.004, end], [s * (in_ + 0.01), sill + 0.004, 0.76]], 0.008);
      if (P.ribs) { g.color(c.rail || c.wall); for (let i = 0; i < 5; i++) g.box(Math.min(s * in_, s * (in_ - 0.009)), fl, -0.62 + i * 0.3, Math.max(s * in_, s * (in_ - 0.009)), sill - 0.02, -0.595 + i * 0.3); pipe(g.color('#8E9288'), [[s * (in_ - 0.012), sill - 0.1, -0.75], [s * (in_ - 0.012), sill - 0.12, 0.6]], 0.006); pipe(g.color('#6A3B2C'), [[s * (in_ - 0.012), sill - 0.14, -0.75], [s * (in_ - 0.012), sill - 0.15, 0.6]], 0.005); }
    }
    const H = P.hood; if (H) {                                // hood over the panel; e = how flat its top is
      const row = (z, w, y, h) => { const r = []; for (let i = 0; i <= 16; i++) { const t = i / 16 * 2 - 1; r.push([t * w, y + h * (1 - Math.pow(Math.abs(t), H.e || 3)), z]); } return r; }, z0 = F + (H.out ?? 0.075), A = [row(z0, H.w, H.y, H.h), row(z0 - 0.055, H.w + 0.005, H.y + 0.01, H.h + 0.005), row(end - 0.01, W + 0.03, sill + 0.01, H.back ?? H.h)];
      g.color(c.hood || '#15171A'); for (let k = 0; k < 2; k++) for (let i = 0; i < 16; i++) quad(g, A[k][i], A[k][i + 1], A[k + 1][i + 1], A[k + 1][i]);
      g.color(H.lip || c.hood || '#15171A'); for (let i = 0; i < 16; i++) { const p = A[0][i], q = A[0][i + 1]; quad(g, [p[0], p[1] - 0.02, p[2]], [q[0], q[1] - 0.02, q[2]], q, p); quad(g, [p[0], p[1] - 0.02, p[2] - 0.1], [q[0], q[1] - 0.02, q[2] - 0.1], [q[0], q[1] - 0.02, q[2]], [p[0], p[1] - 0.02, p[2]]); }
    }
    // side consoles: top height, how far in, where they start and end
    const K = P.con; if (K) for (const s of [-1, 1]) {
      const k = (s < 0 ? K.l : K.r) || K, w = k.w ?? 0.19, y = k.y ?? -0.5, z0 = k.z0 ?? F + 0.16, z1 = k.z1 ?? 0.6, x0 = s < 0 ? -(W - 0.01) : W - 0.01 - w, x1 = x0 + w; if (!w) continue;
      soft(g.color(c.con || c.wall), x0, y - 0.3, z0, x1, y, z1, 0.012); const n = k.n ?? 3; for (let i = 0; i < n; i++) { const q0 = z0 + 0.04 + i * 0.34; if (q0 + 0.32 > z1) break; face(G3.color(c.deck || '#A9ADAF'), [[x0 + 0.012, y + 0.0015, q0 + 0.32], [x1 - 0.012, y + 0.0015, q0 + 0.32], [x1 - 0.012, y + 0.0015, q0], [x0 + 0.012, y + 0.0015, q0]], half(0)); }
      for (let i = 0; i < 5; i++) { const z = z0 + 0.09 + i * 0.125, x = x0 + w * (i % 2 ? 0.3 : 0.7); g.color('#111314').rod([x, y, z], [x, y + 0.022, z], 0.014, 0.012, 11).color('#D8D6CC').box(x - 0.0012, y + 0.022, z - 0.011, x + 0.0012, y + 0.0228, z); }
      for (let i = 0; i < 8; i++) { const z = z0 + 0.12 + i * 0.075, x = x0 + w * (i % 2 ? 0.74 : 0.26); g.color('#C3C6C6').rod([x, y, z], [x, y + 0.018, z + 0.004], 0.0026, 0.0036, 6); }
    }
    // canopy: bows across, posts of the windscreen, long bars, mirrors
    // Planes whose canopy is metal on top (F-117, SR-71, B-1): a roof over the seat, windows only in front and at the sides up to z = win
    const R = P.lid; if (R) {
      g.color(c.wall); const rear = 0.75, both = (...p) => { g.poly(p); g.poly(p.slice().reverse()); };
      if (R.flat) {
        const [f, m] = R.flat, S = s => p => [p[0] * s, p[1], p[2]], w = [W, sill, R.win], v = [W, sill, rear], t = [m[0], m[1] + 0.02, R.win], u = [m[0], m[1] + 0.02, rear], L = S(-1);
        both(L(f), f, m, L(m)); both(L(m), m, t, L(t)); both(L(t), t, u, L(u)); both(t, w, v, u); both(L(t), L(u), L(v), L(w)); both(L(v), v, u, L(u));
        g.color(c.frame || '#3E4447'); for (const s of [-1, 1]) { const q = S(s); pipe(g, [q(m), q(t), q(u)], 0.02); pipe(g, [q(t), q(w)], 0.021); }
      } else {
        const a = arc(R.z, R.w, R.h, sill, R.lean, -R.t, R.t), b = arc(R.win, R.w, R.h, sill, R.lean, -R.t, R.t), d = arc(R.win, R.w, R.h, sill, R.lean), e = arc(rear, R.w, R.h, sill, R.lean);
        for (let i = 0; i < 26; i++) { both(a[i], a[i + 1], b[i + 1], b[i]); both(d[i], d[i + 1], e[i + 1], e[i]); both(e[i], e[i + 1], [e[i + 1][0], sill, rear], [e[i][0], sill, rear]); }
        g.color(c.frame || '#3E4447'); pipe(g, d, 0.016); pipe(g, [a[0], b[0]], 0.014); pipe(g, [a[26], b[26]], 0.014);
      }
    }
    const N = P.frame || {}; g.color(c.frame || '#3E4447');
    for (const b of N.bows || []) pipe(g, arc(b.z, b.w, b.h, sill, b.lean), b.r || 0.011);
    for (const p of N.posts || []) { const l = p.p.slice(); if (N.bows && l.length === 2) l[1] = bowAt(N.bows[0], sill, l[1][0]); for (const s of [-1, 1]) pipe(g, l.map(q => [q[0] * s, q[1], q[2]]), p.r || 0.011); }   // the posts end at the first bow
    for (const p of N.mid || []) pipe(g, p.p, p.r || 0.011);
    if (N.mirrors) for (const x of N.mirrors) { const [, y, z] = bowAt(N.bows[0], sill, x), q = y - 0.035; soft(g.color('#1C1F21'), x - 0.05, q - 0.022, z - 0.012, x + 0.05, q + 0.022, z + 0.01, 0.008); g.color('#8FA3AE').box(x - 0.042, q - 0.015, z + 0.01, x + 0.042, q + 0.015, z + 0.012); }
    if (N.grab !== false) { g.color('#8A8F8C'); for (const s of N.grab || [-1]) pipe(g, [[s * (in_ - 0.005), sill - 0.03, -0.25], [s * (in_ - 0.04), sill + 0.015, -0.3], [s * (in_ - 0.04), sill + 0.015, -0.45], [s * (in_ - 0.005), sill - 0.03, -0.5]], 0.008); }
    // seat with its ejection handle: loop = between the legs, side = at both thighs, twin = two rings side by side (K-36)
    const E = P.eject, y = -0.78; seat(g, 0, y, 0.3, 0.2, c.seat || '#3C4338', c.trim || '#2A2E28');
    if (E === 'loop') { pipe(g.color('#C9A227'), [[-0.045, y, -0.26], [-0.05, y + 0.1, -0.3], [0.05, y + 0.1, -0.3], [0.045, y, -0.26]], 0.011); g.color('#17191A'); for (const x of [-0.03, 0, 0.03]) g.box(x - 0.006, y + 0.087, -0.313, x + 0.006, y + 0.113, -0.287); }
    if (E === 'twin') for (const s of [-1, 1]) pipe(g.color('#A3352A'), [[s * 0.008, y, -0.26], [s * 0.01, y + 0.1, -0.3], [s * 0.06, y + 0.1, -0.3], [s * 0.058, y, -0.26]], 0.01);
    if (E === 'side') for (const s of [-1, 1]) { pipe(g.color('#C9A227'), [[s * 0.215, y + 0.04, 0.02], [s * 0.225, y + 0.12, -0.05], [s * 0.225, y + 0.12, -0.16], [s * 0.215, y + 0.04, -0.2]], 0.011); }
    const Q = P.suit || ['#5F6652', '#1A1B1C']; thighs(g, 0, -0.72, Q[0], Q[1]); if (BODY) { trims(BODY, P); torso(BODY, { cloth: Q[0], kind: P.ribs ? 'old' : 'jet' }); }
  }
  // lower and upper: window line from the left rear corner round the front to the middle; the right side is its mirror image about x = o.cx
  function greenhouse(g, o) {
    const m = p => [2 * o.cx - p[0], p[1], p[2]], full = l => l.concat(l.slice(0, -1).reverse().map(m)), L = full(o.lower), U = full(o.upper), n = L.length, back = o.back;
    const inner = [o.cx, -0.2, -0.2];
    // panels always face the inside
    const wall = (a, b, c, d) => {
      if (b[0] === c[0] && b[1] === c[1] && b[2] === c[2]) { if (a[0] < d[0]) g.poly([a, d, b]); else g.poly([d, a, b]); g.poly(a[0] < d[0] ? [a, b, d] : [d, b, a]); return; }          // the front tip of the roof is a triangle, closed from both sides
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      const k = (uy * vz - uz * vy) * (inner[0] - a[0]) + (uz * vx - ux * vz) * (inner[1] - a[1]) + (ux * vy - uy * vx) * (inner[2] - a[2]);
      if (k > 0) quad(g, a, b, c, d); else quad(g, a, d, c, b);
    };
    g.color(o.wall);
    for (let i = 0; i < n - 1; i++) { const a = L[i], b = L[i + 1]; wall([a[0], o.floor, a[2]], [b[0], o.floor, b[2]], b, a); }
    g.color(o.roof);
    for (let i = 0; i < (n - 1) / 2; i++) wall(U[i], U[i + 1], U[n - 2 - i], U[n - 1 - i]);
    // behind the side windows
    const lb = L[0], ub = U[0], le = L[n - 1], ue = U[n - 1];
    g.color(o.wall);
    for (const [l, u] of [[lb, ub], [le, ue]]) { wall([l[0], o.floor, l[2]], [l[0], o.floor, back], [l[0], l[1], back], l); wall(l, [l[0], l[1], back], [u[0], u[1], back], u); }
    g.color(o.roof); wall(ub, [ub[0], ub[1], back], [ue[0], ue[1], back], ue);
    g.color(o.wall); wall([lb[0], o.floor, back], [le[0], o.floor, back], [le[0], le[1], back], [lb[0], lb[1], back]); wall([lb[0], lb[1], back], [le[0], le[1], back], [ue[0], ue[1], back], [ub[0], ub[1], back]);
    soft(g.color(o.door), o.cx - o.doorW, o.floor, back - 0.03, o.cx + o.doorW, ub[1] - 0.12, back + 0.01, 0.02);
    g.color(o.carpet); wall([lb[0], o.floor, back], [le[0], o.floor, back], [le[0], o.floor, L[(n - 1) / 2][2]], [lb[0], o.floor, L[(n - 1) / 2][2]]);
    // frames
    const r = o.post;
    pipe(g.color(o.frame), L, r); pipe(g, U, r);
    for (let i = 0; i < n; i++) { const k = i === (n - 1) / 2 ? 0.8 : 1.1; g.rod(L[i], U[i], r * k, r * k, 8); }
    // hood from the panel to the windows
    g.color(o.hoodCol || '#1A1C1E');
    const z = o.F + o.out, y = o.hood, w = o.panelW;
    for (let i = 1; i < n - 2; i++) {
      const a = L[i], b = L[i + 1], xa = clamp(a[0], o.cx - w, o.cx + w), xb = clamp(b[0], o.cx - w, o.cx + w);
      g.poly([[xa, y, z], [xb, y, z], [b[0], b[1] - r * 0.5, b[2]], [a[0], a[1] - r * 0.5, a[2]]].filter((p, k, l) => k === 0 || Math.hypot(p[0] - l[k - 1][0], p[2] - l[k - 1][2]) > 0.002));
    }
    soft(g.color(o.hoodCol || '#141618'), o.cx - w, y - o.lip, z - 0.05, o.cx + w, y + 0.004, z + 0.02, 0.015);
  }
  // Window lines of cabins: from the left rear corner round the front to the middle (x from the middle of the cabin). low, up = lower and upper edge
  const WIN = {
    six: { low: [[-1.42, -0.16, 0.5], [-1.4, -0.16, -0.42], [-1.18, -0.15, -1.08], [-0.62, -0.13, -1.5], [0, -0.12, -1.62]], up: [[-1.22, 0.44, 0.5], [-1.18, 0.46, -0.32], [-0.98, 0.48, -0.78], [-0.5, 0.5, -1.05], [0, 0.51, -1.12]], thin: [3] },
    four: { low: [[-1.46, -0.17, 0.3], [-1.4, -0.17, -0.45], [-1.06, -0.15, -1.38], [0, -0.14, -1.66]], up: [[-1.2, 0.42, 0.25], [-1.12, 0.46, -0.4], [-0.66, 0.5, -0.94], [0, 0.52, -1.14]] },
    vee: { low: [[-1.3, -0.12, 0.45], [-1.28, -0.12, -0.35], [-0.98, -0.13, -1.12], [0, -0.13, -1.48]], up: [[-1.12, 0.36, 0.45], [-1.1, 0.38, -0.3], [-0.78, 0.38, -0.82], [0, 0.39, -1.06]] },
    visor: { low: [[-1.12, -0.1, 0.35], [-1.08, -0.1, -0.35], [-0.95, -0.11, -0.98], [-0.44, -0.11, -1.36], [0, -0.11, -1.46]], up: [[-0.98, 0.21, 0.35], [-0.94, 0.23, -0.32], [-0.72, 0.25, -0.78], [-0.36, 0.26, -1.05], [0, 0.26, -1.12]] },
    herc: { low: [[-1.55, -0.3, 0.6], [-1.54, -0.3, 0.02], [-1.5, -0.28, -0.52], [-1.24, -0.2, -1.1], [-0.66, -0.13, -1.48], [0, -0.12, -1.6]], up: [[-1.42, 0.44, 0.6], [-1.4, 0.46, 0.05], [-1.36, 0.48, -0.44], [-1.1, 0.5, -0.86], [-0.56, 0.52, -1.14], [0, 0.52, -1.22]] },
    ga: { low: [[-0.6, -0.19, 0.5], [-0.6, -0.19, -0.42], [-0.57, -0.18, -0.92], [0, -0.17, -1.02]], up: [[-0.54, 0.29, 0.5], [-0.52, 0.31, -0.36], [-0.42, 0.34, -0.5], [0, 0.35, -0.56]] },
    bigga: { low: [[-0.68, -0.17, 0.5], [-0.68, -0.17, -0.42], [-0.64, -0.16, -0.96], [0, -0.15, -1.16]], up: [[-0.6, 0.3, 0.5], [-0.58, 0.32, -0.34], [-0.5, 0.34, -0.6], [0, 0.35, -0.72]] },
  };
  function cabinRoom(g, G2, G3, P) {
    const { cx, F } = P, c = P.col, w0 = WIN[P.win], [kx, ky, kz] = P.scale || [1, 1, 1], put = l => l.map(p => [cx + p[0] * kx, p[1] * ky, p[2] * kz]), low = put(w0.low), up = put(w0.up), big = P.big, fl = P.floor ?? (big ? -1.25 : -1.1), half_ = P.panelW;
    greenhouse(g, { cx, F, hood: P.hoodY ?? -0.2, panelW: half_, floor: fl, back: big ? 1.5 : 1.1, post: P.post ?? (big ? 0.022 : 0.013), nomid: P.nomid, doorW: big ? 0.36 : 0.2, wall: c.wall, roof: c.roof, door: c.door || c.roof, carpet: c.floor || '#3A3D44', frame: c.frame || c.wall, hoodCol: c.hood, out: big ? 0.1 : 0.03, lip: big ? 0.035 : 0.02, lower: low, upper: up });
    // pedestal with its levers
    const pd = P.ped; if (pd) { soft(g.color(c.ped || c.panel), cx - pd.w, fl, F - 0.02, cx + pd.w, pd.y, pd.z1, 0.02); if (pd.deco !== false) face(G3.color(c.deck || '#9AA0A4'), [[cx - pd.w + 0.015, pd.y + 0.0015, pd.z1 - 0.02], [cx + pd.w - 0.015, pd.y + 0.0015, pd.z1 - 0.02], [cx + pd.w - 0.015, pd.y + 0.0015, pd.z1 - 0.32], [cx - pd.w + 0.015, pd.y + 0.0015, pd.z1 - 0.32]], half(0)); if (pd.trim) for (const s of [-1, 1]) g.color('#15171A').rod([cx + s * (pd.w - 0.022) - 0.012, pd.y, -0.56], [cx + s * (pd.w - 0.022) + 0.012, pd.y, -0.56], pd.trim, pd.trim, 24).color('#D8D6CC').box(cx + s * (pd.w - 0.022) - 0.013, pd.y + pd.trim * 0.93, -0.567, cx + s * (pd.w - 0.022) + 0.013, pd.y + pd.trim + 0.001, -0.553); }
    // switches overhead
    const oh = P.over; if (oh) { const y = oh.y ?? 0.42, w = oh.w ?? 0.36, z0 = oh.z0 ?? -0.92, z1 = oh.z1 ?? -0.12; face(G3.color(c.overdeck || c.deck || '#9FB0BC'), [[cx - w, y, z0], [cx + w, y, z0], [cx + w, y, z1], [cx - w, y, z1]], half(1)); soft(g.color(c.over || c.panel), cx - w - 0.04, y + 0.005, z0 - 0.04, cx + w + 0.04, y + 0.08, z1 + 0.04, 0.02); const n = oh.n ?? 9; for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) { const x = cx - w * 0.84 + i * w * 1.68 / (n - 1), z = z0 + 0.1 + j * 0.2; g.color('#C9CBC8').rod([x, y, z], [x, y - 0.018, z + 0.006], 0.003, 0.0045, 6); } }
    if (P.engineer) { const x = cx + (low[1][0] - cx) * -1 - 0.06, d = 0.62; soft(g.color(c.panel), x - 0.06, -0.72, 0.45, x + 0.03, 0.4, 1.4, 0.02); for (const [y0, k] of [[-0.68, 1], [-0.16, 0]]) face(G3.color(c.deck || '#9AA0A4'), [[x - 0.062, y0, 0.5], [x - 0.062, y0, 1.36], [x - 0.062, y0 + 0.52, 1.36], [x - 0.062, y0 + 0.52, 0.5]], half(k)); }
    // people, seats, side consoles, sun visors
    const sw = big ? 0.23 : 0.2, sy = big ? -0.62 : -0.64; seat(g, 2 * cx, sy, big ? 0.22 : 0.24, sw, c.seat, c.trim || '#22262A'); seat(g, 0, sy - 0.06, big ? 0.34 : 0.32, sw, c.seat, c.trim || '#22262A');
    if (P.mate) { person(g, 2 * cx, 0, 0.12, P.mate); for (const s of [-1, 1]) g.color(P.legs || '#22262B').rod([2 * cx + s * 0.1, -0.62, 0], [2 * cx + s * 0.13, -0.58, -0.46], 0.085, 0.066, 10); }
    thighs(g, 0, -0.7, P.legs || '#22262B', P.boots || '#131415'); if (BODY) torso(BODY, { cloth: P.mate || '#E4E5E2', kind: 'shirt', dy: 0.02, back: big ? 0.51 : 0.49 }); const side = -low[1][0] + cx;
    for (const s of [-1, 1]) {
      const x = big ? s < 0 ? cx - side + 0.01 : cx + side - 0.4 : s < 0 ? cx - side : cx + side - 0.08; if (big) soft(g.color(c.con || c.panel), x, -1.2, -0.75, x + 0.39, -0.6, 0.6, 0.03); else soft(g.color(c.con || c.panel), x, -0.6, -0.5, x + 0.08, -0.5, 0.35, 0.03);
      const yv = up[1][1] - 0.02, v = s < 0 ? 0.02 : 2 * cx - 0.02, w = big ? 0.15 : 0.11, zv = up[up.length - 2][2]; if (P.visor !== false) { g.color(P.visor || '#3B4A3C'); quad(g, [v - w, yv - 0.005, zv + 0.22], [v + w, yv - 0.005, zv + 0.22], [v + w, yv + 0.015, zv + 0.34], [v - w, yv + 0.015, zv + 0.34]); }
    }
  }

  // ---------- from the entry of a plane to its shapes ----------
  const place = (P, it) => { const [k, x, y, s, o = {}] = it, dial = isDial(k), a = Array.isArray(s) ? s : [s, s]; return { k, o, dial, x, y, w: dial ? s : (a[0] || 0.02) / 2, h: dial ? s : (a[1] || 0.02) / 2, m: spot(x, y, o.z ?? P.F + (o.dz || 0), o.tilt, o.yaw), live: dial || !!PAGE[k] }; };
  // All pictures of a cockpit share one canvas: rows of fields, the tallest first
  function pack(list) {
    const L = list.slice().sort((a, b) => b.h - a.h);
    for (let q = 1; ; q *= 0.94) { let x = 2, y = 2, row = 0, ok = true; for (const i of L) { const d = (i.dial ? 1500 : 1300) * q, w = Math.round(clamp(i.w * 2 * d, 24, 640)), h = Math.round(clamp(i.h * 2 * d, 14, 420)); if (x + w + 3 > 1024) { x = 2; y += row + 3; row = 0; } i.px = [x, y, w, h]; x += w + 3; row = Math.max(row, h); if (y + h > 1022) { ok = false; break; } } if (ok) { const H = y + row > 510 ? 1024 : 512; for (const i of L) { const [a, b, w, h] = i.px; i.uv = [(a + 0.7) / 1024, 1 - (b + h - 0.7) / H, (a + w - 0.7) / 1024, 1 - (b + 0.7) / H]; } return H; } }
  }
  function ringOf(g, r0, r1, d, n) { const c = (r, z) => { const p = []; for (let i = 0; i < n; i++) { const t = i / n * TAU; p.push([Math.cos(t) * r, Math.sin(t) * r, z]); } return p; }; g.loft([c(r1, 0), c(r1, d * 0.7), c((r0 + r1) / 2, d), c(r0, d * 0.7), c(r0, 0.001)], {}); }
  function mount(g, Gd, Gs, P, i) {
    const { w, h, o } = i, G = i.dial || o.lit === false ? Gd : Gs; g.at(i.m); G.at(i.m);
    if (i.dial || o.b === 'round') {
      const r = w, c = o.ring || P.ring || '#2B2E30'; if (o.sq ?? P.sq) g.color(c).box(-r * 1.1, -r * 1.1, -0.01, r * 1.1, r * 1.1, 0.001); ringOf(g.color(c), r * 0.94, r * (o.fat || 1.08), o.d || 0.006, r > 0.03 ? 20 : 14);
      const p = [], u = [], [a, b, c2, d] = i.uv; for (let q = 0; q < 20; q++) { const t = q / 20 * TAU; p.push([Math.cos(t) * r * 0.96, Math.sin(t) * r * 0.96, 0.002]); u.push([(a + c2) / 2 + Math.cos(t) * (c2 - a) * 0.48, (b + d) / 2 + Math.sin(t) * (d - b) * 0.48]); } let n = 0; G.color('#FFFFFF').poly(p, 0, 0, 0, () => u[n++]);
    } else {
      const s = o.b || P.bez || 'btn', q = Math.min(w, h), b = s === 'bare' ? 0 : s === 'slim' ? q * 0.09 : s === 'crt' ? q * 0.16 : q * 0.2; let z = 0.002;
      if (b) { soft(g.color(o.bcol || P.bcol || '#16181A'), -w - b, -h - b, -0.015, w + b, h + b, s === 'slim' ? 0.006 : 0.011, Math.min(0.007, b * 0.8)); z = s === 'slim' ? 0.0072 : 0.0122; }
      if (s === 'btn') { const nx = Math.max(3, Math.round(w / 0.0135 / 1.15)) | 1, ny = Math.max(3, Math.round(h / 0.0155)) | 1; g.color('#3F4447'); for (let k = 0; k < Math.min(nx, 9); k++) { const m = Math.min(nx, 9), X = (k - (m - 1) / 2) * w * 1.7 / m; for (const e of [-1, 1]) g.box(X - w * 0.52 / m, e * (h + b * 0.55) - b * 0.22, 0.01, X + w * 0.52 / m, e * (h + b * 0.55) + b * 0.22, 0.0145); } for (let k = 0; k < Math.min(ny, 9); k++) { const m = Math.min(ny, 9), Y = (k - (m - 1) / 2) * h * 1.7 / m; for (const e of [-1, 1]) g.box(e * (w + b * 0.55) - b * 0.22, Y - h * 0.52 / m, 0.01, e * (w + b * 0.55) + b * 0.22, Y + h * 0.52 / m, 0.0145); } }
      sheet(G.color('#FFFFFF'), w, h, z, i.uv);
    }
    g.at(null); G.at(null);
  }
  const NONE = { on: [], col: { wall: '#3A3F42', panel: '#2B2F32' } }, BASE = { tub: { W: 0.42, F: -0.78, sill: -0.3, stick: ['grip', 0, -0.58, -0.4], throttle: ['block', -0.315, -0.47, -0.42, 0.2], hand: ['#474A40', '#6B7360'], con: {} }, cab: { F: -0.98, cx: 0.5, big: true, win: 'six', panelW: 1.12, hand: null } };
  const enginesOf = name => { const d = FS.craft.D[name], s = d && (d.jets ? d.jets.map(j => j[0]) : d.pods ? d.pods.flatMap(p => [-p[0], p[0]]) : d.props.map(p => p[0])); return s && s.length ? s.sort((a, b) => a - b) : [0]; };
  function pitOf(name) { const T = FS.cockpits || {}, d = FS.craft.D[name] || {}, P = T[name] || T[d.skin === 'liner' ? 'a320' : d.skin === 'light' ? 'twin' : 'f16'] || NONE; return Object.assign({}, BASE[P.cab ? 'cab' : 'tub'], P); }

  // Geometry only, so that it can also be looked at without a graphics card
  function shapes(name) {
    const P = pitOf(name), Mesher = FS.surfaces.Mesher, a = new Mesher(), b = new Mesher(), c = new Mesher(), d = new Mesher(), xs = enginesOf(name), moving = [], live = []; const body = BODY = new Mesher();
    if (P.cab) cabinRoom(a, b, c, P); else tub(a, c, P); BODY = null;
    for (const [x0, y0, x1, y1, o = {}] of P.panel || []) soft(a.color(o.col || P.col.panel), x0, y0, P.F - 0.05 + (o.dz || 0), x1, y1, P.F + (o.dz || 0), o.r || 0.012);
    const all = (P.on || []).map(i => place(P, i)); for (const i of all) if (i.live) live.push(i); const H = pack(live);
    // both = the same on the other pilot's side, 1 = mirrored, 2 = in the same order: the picture is drawn once
    for (const i of all) for (const t of i.o.both ? [0, 1] : [0]) { const q = t ? Object.assign({}, i, { m: spot(2 * P.cx + (i.o.both === 2 ? i.x : -i.x), i.y, i.o.z ?? P.F + (i.o.dz || 0), i.o.tilt, -(i.o.yaw || 0)) }) : i; if (i.live) mount(a, d, b, P, q); else { a.at(q.m); FIX[i.k](a, i.w, i.h, i.o); a.at(null); } }
    const h = P.hud || P.sight; if (h) sightBody(a, h, P);
    const mv = (kind, shape, at, far, hand) => moving.push({ kind, shape, at, far, hand });
    const st = P.stick; if (st) { mv('stick', STICK[st[0]](null), st.slice(1), 0, 'stick'); if (P.cab) mv('stick', STICK[st[0]](null), [2 * P.cx - st[1], st[2], st[3]]); }
    const y = P.yoke; if (y) { mv('yoke', YOKE[y[0]](y[4] || '#1B1D1F', y[5] || (P.big ? 1.25 : 1)), y.slice(1, 4), 0, 'yoke'); if (!y[6]) mv('yoke', YOKE[y[0]](y[4] || '#1B1D1F', y[5] || (P.big ? 1.25 : 1)), [2 * P.cx - y[1], y[2], y[3]]); }
    if (!P.cab && P.throttle) mv('throttle', THROTTLE[P.throttle[0]](null), P.throttle.slice(1, 4), P.throttle[4], 'throttle');
    // levers: [kind, x, y, z, gap, colour of the knob, how many (else one for each engine)], kind = power, prop, flap or fuel
    for (const l of P.levers || []) { const n = l[6] || xs.length; for (let i = 0; i < n; i++) mv(l[0], (P.big ? leverShape : slimLever)(null, l[5]), [l[1] + (i - (n - 1) / 2) * l[4], l[2], l[3]]); }
    return { cabin: shade(a.build(), -1.1, P.cab ? -0.28 : Math.min(-0.28, P.sill)), screen: b.build(), deco: c.build(), dial: d.build(), body: body.build(), moving, live, H, P, xs };
  }

  // ---------- assembly ----------
  let M = null;
  function materials() {
    if (M) return M;
    const patch = o => FS.sky.patchLit(new THREE.MeshLambertMaterial(o), { key: 'cockpit' }), z = small() ? 0.5 : 1;
    const cv = canvas(1024 * z, 512 * z), base = canvas(1024 * z, 512 * z), tx = new THREE.CanvasTexture(cv), hc = canvas(512, 512), hx = new THREE.CanvasTexture(hc), d = deco();
    for (const t of [tx, hx]) { t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; }
    M = {
      cabin: patch({ vertexColors: true, emissive: 0x9fb4c4, emissiveIntensity: 0.012 }), z, canvas: cv, cv: cv.getContext('2d'), back: base, bg: base.getContext('2d'), tx, hc: hc.getContext('2d'), hx, owner: null,
      screen: patch({ color: 0x202020, emissive: 0xffffff, emissiveMap: tx, emissiveIntensity: 0.85 }), dial: patch({ map: tx, emissive: 0xffffff, emissiveMap: tx, emissiveIntensity: 0.3 }),
      body: patch({ vertexColors: true, emissive: 0x9fb4c4, emissiveIntensity: 0.02 }),
      deco: patch({ map: d, vertexColors: true, emissive: 0xffffff, emissiveMap: d, emissiveIntensity: 0.03 }),
      hud: new THREE.MeshBasicMaterial({ map: hx, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
      pane: new THREE.MeshBasicMaterial({ color: 0x9fd8c0, transparent: true, opacity: 0.05, depthWrite: false, side: THREE.DoubleSide }),
    };
    return M;
  }
  // The cabin takes on the colour of the livery, kept dark so that it does not dazzle at night. Black planes are black inside, and so is everything in
  // factory paint; dials, screens and lamps are other materials and keep their colours
  let hue = null;
  function tint(c) {
    if (c !== undefined) hue = c; if (!M) return;
    // Small planes and airliners keep their own colours, or nobody finds the walls and the yoke
    if (!hue && M.natural) { M.black = false; const w = new THREE.Color(0xffffff); M.cabin.color.copy(w).multiplyScalar(0.8); M.deco.color.copy(w).multiplyScalar(0.8); return; }
    const k = new THREE.Color(hue || 0x000000), most = Math.max(k.r, k.g, k.b, 0.001), dark = !hue || most < 0.09;
    M.black = dark; if (dark) k.setRGB(0.045, 0.045, 0.047); else k.multiplyScalar(0.5 / most);
    for (const [m, a] of dark ? [[M.cabin, 0.94], [M.deco, 0.84]] : [[M.cabin, 0.85], [M.deco, 0.5]]) m.color.set(0xffffff).lerp(k, a);
  }
  // The F-35's helmet looks through the plane: the cabin is only a faint outline, the screens a little more
  let ghostly = false;
  function ghost(on) { if (!M || on === ghostly) return; ghostly = on; for (const [k, a] of [['cabin', 0.13], ['deco', 0.13], ['body', 0.13], ['dial', 0.4], ['screen', 0.55]]) { const m = M[k]; m.transparent = on; m.opacity = on ? a : 1; m.needsUpdate = true; } }
  const make = f => { const g = new FS.surfaces.Mesher(); f(g); return g.build(); };
  function create(name, parent) {
    materials(); tint();
    const s = shapes(name), P = s.P, me = {}, moving = [], held = {}, hud = P.hud || P.sight;
    const add = (geo, mat, at, order) => { const m = new THREE.Mesh(geo, mat); if (at) m.position.set(at[0], at[1], at[2]); m.receiveShadow = true; m.frustumCulled = false; if (order) m.renderOrder = order; parent.add(m); return m; };
    add(s.cabin, M.cabin); if (s.body.attributes.position.count) add(s.body, M.body); for (const k of ['screen', 'deco', 'dial']) if (s[k].attributes.position.count) add(s[k], M[k]);
    for (const m of s.moving) { moving.push([m.kind, add(make(m.shape), M.cabin, m.at), m.at, m.far]); if (m.hand) held[m.hand] = moving[moving.length - 1][1]; }
    // Right hand on the stick, left one on the throttle; both on a yoke; what holds nothing lies on the thigh
    const L = [], free = side => !L.some(a => a.side === side), y = P.yoke; if (held.stick) L.push({ side: P.cab && P.stick[1] < 0 ? -1 : 1, on: held.stick, how: 'grip', at: GRIP[P.stick[0]] }); if (held.throttle) L.push({ side: -1, on: held.throttle, how: 'palm', at: PALM[P.throttle[0]] });
    if (held.yoke) { const h = HOLD[y[0]](y[5] || (P.big ? 1.25 : 1)); for (const s of y[0] === 'cirrus' ? [-1] : [1, -1]) if (free(s)) L.push({ side: s, on: held.yoke, how: 'grip', at: [h[0] * s, h[1], h[2]] }); }
    for (const s of [1, -1]) if (free(s)) L.push({ side: s, on: null, how: 'palm', at: [s * 0.125, P.cab ? -0.585 : -0.605, -0.2] });
    const pose = arms(parent, M.body, P.hand || ['#B98A6B', P.mate || '#E4E5E2'], L, { W: P.cab ? 0 : P.W, dy: P.cab ? 0.02 : 0 }); let edge = null;
    if (hud) {
      const G = glass(hud), x = hud.x || 0, w = hud.w / 2, h = hud.h / 2, pane = (dz, c) => make(g => face(g, [[x - w, hud.y - h, hud.z + dz], [x + w, hud.y - h, hud.z + dz], [x + w, hud.y + h, hud.z + dz], [x - w, hud.y + h, hud.z + dz]], c)), c = [0, 1 - G.H / 512, G.W / 512, 1];
      if (hud.t !== 'screen') add(pane(-0.002, [0, 0, 1, 1]), M.pane, null, 8); add(pane(0, c), M.hud, null, 9);
    }
    // Faces, numbers and names are drawn once; only needles and screens are drawn again
    const field = (g, i, f) => { const [x, y, w, h] = i.px; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); if (i.dial) { g.translate(w / 2, h / 2); f(g, w / 2); } else { const k = h / 256; g.scale(k, k); f(g, w / k); } g.restore(); };
    function take() {
      M.owner = me; if (M.natural !== !!P.cab) { M.natural = !!P.cab; tint(); } const H = s.H; if (M.canvas.height !== H * M.z) { M.canvas.height = M.back.height = H * M.z; M.tx.dispose(); }
      const g = M.bg; g.setTransform(M.z, 0, 0, M.z, 0, 0); g.fillStyle = '#05080A'; g.fillRect(0, 0, 1024, H); XS = s.xs; for (const i of s.live) if (i.dial) field(g, i, (g, r) => face_(g, r, i.k, i.o)); else if (i.o.bg) field(g, i, (g, W) => { g.fillStyle = i.o.bg; g.fillRect(0, 0, W, 256); });
      M.dial.emissive.set(P.lamp || '#ffffff');
    }
    let wait = 0, turn = 0;
    return { hides(x, y, z) { return (edge || (edge = rim([s.cabin, s.deco].filter(g => g.index), 0, 0, 0)))(x, y, z); }, update(S, dt) {
      for (const [kind, m, at, far] of moving) {
        if (kind === 'stick') m.rotation.set(S.e * 0.2, 0, -S.a * 0.22);
        else if (kind === 'throttle') m.position.z = at[2] + far * (0.5 - S.thr);
        else if (kind === 'yoke') { m.position.z = at[2] + 0.06 * S.e; m.rotation.z = -S.a * 1.0; }
        else if (kind === 'power') m.rotation.x = 0.45 - 0.95 * S.thr;
        else if (kind === 'flap') m.rotation.x = -0.4 + 0.45 * S.flapPos;
        else m.rotation.x = -0.4;                              // propeller, mixture and fuel levers stay forward
      }
      pose(); const night = FS.sky.night || 0;
      M.screen.emissiveIntensity = 0.85 - 0.35 * night; M.deco.emissiveIntensity = 0.03 + 0.03 * night; M.pane.opacity = 0.05 - 0.046 * night; M.cabin.emissiveIntensity = (0.012 + 0.02 * night) * (M.black ? 0.25 : 1); M.dial.emissiveIntensity = 0.3 + 0.2 * night;
      const mine = M.owner === me; if (!mine) take(); else if ((wait -= dt) > 0) return;
      wait = 0.05; turn ^= 1; XS = s.xs;                      // displays and head-up display take turns, each 10 times a second
      if ((turn || !mine) && hud) { (hud.k ? sight : headUp)(M.hc, S, hud); M.hx.needsUpdate = true; if (mine) return; }
      const g = M.cv; g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(M.back, 0, 0); g.setTransform(M.z, 0, 0, M.z, 0, 0);
      for (const i of s.live) field(g, i, (g, W) => { if (i.dial) return needle(g, S, W, i.k, i.o); PAGE[i.k](g, S, W, 256, i.o); const t = i.o.tint; if (t) { g.globalCompositeOperation = 'multiply'; g.fillStyle = t; g.fillRect(0, 0, W, 256); } });
      M.tx.needsUpdate = true;
    } };
  }

  FS.cockpit = { create, tint, ghost, shapes, soft, pipe, thighs, torso, arms, rim, shade };
})();
