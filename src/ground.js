// Things on the ground between the airports: towns, roads, landmarks, anti-air sites, and how they break.
// core.js decides what stands where (W.plan). Here a worker turns that into one mesh per 4 km cell, and the rest
// streams those cells, moves what moves (cars, rotors, ships, radar dishes) and keeps the list of what is broken.
(function () {
  'use strict';
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), rnd = (a, b) => a + (b - a) * Math.random();
  // view: cells drawn, road: roads drawn, know: plans known (map, anti-air), cars: distance and number
  const QUALITY = {
    high: { view: 9000, road: 9000, cars: 2600, most: 120, small: 1, shadow: true, junk: 140 }, medium: { view: 8000, road: 8000, cars: 2200, most: 90, small: 0.85, shadow: true, junk: 110 },
    low: { view: 5500, road: 6000, cars: 1300, most: 40, small: 0.6, shadow: false, junk: 70 }, potato: { view: 3600, road: 4000, cars: 700, most: 16, small: 0.4, shadow: false, junk: 40 },
  };
  const KNOW = 15500;

  // ---------- shapes. Self-contained: its text is also sent to the worker ----------
  function meshCode(C, WALL) {
    const FOOT = -2.5, cols = new Map();
    function lin(hex) {
      let c = cols.get(hex);
      if (!c) cols.set(hex, c = [1, 3, 5].map(i => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }));
      return c;
    }
    class Shape {
      constructor() { this.n = 0; this.m = 0; this.cap = 0; this.grow(4096); this.I = new Uint32Array(12288); this.place(0, 0, 0, 0); this.far = 255; this.size = 1; this.tone = 1; this.k = [1, 1, 1]; }
      grow(cap) {
        const old = this, size = [['P', Float32Array, 3], ['N', Int8Array, 4], ['K', Uint8Array, 4], ['T', Float32Array, 3], ['F', Uint8Array, 4]];
        for (const [k, A, s] of size) { const a = new A(cap * s); if (old[k]) a.set(old[k]); this[k] = a; }
        this.cap = cap;
      }
      place(x, y, z, rot) { this.x = x; this.y = y; this.z = z; this.c = Math.cos(rot); this.s = Math.sin(rot); return this; }
      color(hex, tone) { this.k = lin(hex); this.tone = tone || 1; return this; }
      vert(x, y, z, nx, ny, nz, tx, ty, type) {
        if (this.n === this.cap) this.grow(this.cap * 2);
        if (this.size !== 1) { x *= this.size; y *= this.size; z *= this.size; }
        const i = this.n++, c = this.c, s = this.s, k = this.k, t = this.tone * 255;
        this.P[i * 3] = this.x + c * x - s * z; this.P[i * 3 + 1] = this.y + y; this.P[i * 3 + 2] = this.z + s * x + c * z;
        this.N[i * 4] = (c * nx - s * nz) * 127; this.N[i * 4 + 1] = ny * 127; this.N[i * 4 + 2] = (s * nx + c * nz) * 127;
        this.K[i * 4] = Math.min(255, k[0] * t); this.K[i * 4 + 1] = Math.min(255, k[1] * t); this.K[i * 4 + 2] = Math.min(255, k[2] * t); this.K[i * 4 + 3] = 255;
        this.T[i * 3] = tx; this.T[i * 3 + 1] = ty; this.T[i * 3 + 2] = type;
        this.F[i * 4] = this.far;
        return i;
      }
      tri(a, b, c) { if (this.m + 3 > this.I.length) { const o = this.I; this.I = new Uint32Array(o.length * 2); this.I.set(o); } this.I[this.m++] = a; this.I[this.m++] = b; this.I[this.m++] = c; }
      // flat convex shape, corners counter-clockwise seen from outside, first edge along the wall
      poly(p, type, x0, y0) {
        const a = p[0], b = p[1], d = p[2];
        let ex = b[0] - a[0], ey = b[1] - a[1], ez = b[2] - a[2], l = Math.hypot(ex, ey, ez) || 1; ex /= l; ey /= l; ez /= l;
        const fx = d[0] - a[0], fy = d[1] - a[1], fz = d[2] - a[2]; let nx = ey * fz - ez * fy, ny = ez * fx - ex * fz, nz = ex * fy - ey * fx; l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
        const ux = ny * ez - nz * ey, uy = nz * ex - nx * ez, uz = nx * ey - ny * ex, first = this.n;
        for (const q of p) { const x = q[0] - a[0], y = q[1] - a[1], z = q[2] - a[2]; this.vert(q[0], q[1], q[2], nx, ny, nz, (x0 || 0) + x * ex + y * ey + z * ez, (y0 || 0) + x * ux + y * uy + z * uz, type || 0); }
        for (let i = 1; i < p.length - 1; i++) this.tri(first, first + i, first + i + 1);
        return this;
      }
      box(x0, y0, z0, x1, y1, z1, type, top, tx) {
        const w = type || 0, t = tx || 0;
        this.poly([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], w, t, y0).poly([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], w, t, y0);
        this.poly([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], w, t, y0).poly([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], w, t, y0);
        return this.poly([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], top || 0, 0, 9);
      }
      // round wall between two heights; cap closes the top
      cyl(x, z, r0, y0, r1, y1, n, type, cap) {
        const first = this.n, up = (r0 - r1) / Math.max(0.01, y1 - y0), l = Math.hypot(1, up);
        for (let i = 0; i <= n; i++) { const t = i / n * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); this.vert(x + c * r0, y0, z + s * r0, c / l, up / l, s / l, t * r0, y0, type || 0); this.vert(x + c * r1, y1, z + s * r1, c / l, up / l, s / l, t * r0, y1, type || 0); }
        for (let i = 0; i < n; i++) { const a = first + i * 2; this.tri(a, a + 1, a + 2); this.tri(a + 1, a + 3, a + 2); }
        if (cap) { const m = this.vert(x, y1, z, 0, 1, 0, 0, 9, 0), q = this.n; for (let i = 0; i < n; i++) { const t = -i / n * Math.PI * 2; this.vert(x + Math.cos(t) * r1, y1, z + Math.sin(t) * r1, 0, 1, 0, 0, 9, 0); } for (let i = 0; i < n; i++) this.tri(m, q + i, q + (i + 1) % n); }
        return this;
      }
      // straight bar with a square section
      bar(a, b, t, t2) {
        const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dy, dz) || 1, h = Math.abs(dy) > l * 0.95 ? [1, 0, 0] : [0, 1, 0];
        let ux = dy * h[2] - dz * h[1], uy = dz * h[0] - dx * h[2], uz = dx * h[1] - dy * h[0], m = Math.hypot(ux, uy, uz) || 1; ux /= m; uy /= m; uz /= m;
        const vx = (dy * uz - dz * uy) / l, vy = (dz * ux - dx * uz) / l, vz = (dx * uy - dy * ux) / l, r0 = t / 2, r1 = (t2 || t) / 2;
        const at = (p, r, i) => { const c = i === 0 || i === 3 ? 1 : -1, s = i < 2 ? 1 : -1; return [p[0] + (ux * c + vx * s) * r, p[1] + (uy * c + vy * s) * r, p[2] + (uz * c + vz * s) * r]; };
        for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.poly([at(a, r0, i), at(a, r0, j), at(b, r1, j), at(b, r1, i)], 0, 0, 9); }
        return this;
      }
      gable(w, d, eave, top, wall, roof, type, tx) {
        const X = w / 2, Z = d / 2, o = 0.4, low = eave - o * (top - eave) / Z, end = type === WALL.windows ? 0 : type;
        this.color(wall[0], wall[1]);
        this.poly([[-X, FOOT, Z], [X, FOOT, Z], [X, eave, Z], [-X, eave, Z]], type, tx, FOOT).poly([[X, FOOT, -Z], [-X, FOOT, -Z], [-X, eave, -Z], [X, eave, -Z]], type, tx, FOOT);
        this.poly([[X, FOOT, Z], [X, FOOT, -Z], [X, eave, -Z], [X, top, 0], [X, eave, Z]], end, 0, FOOT).poly([[-X, FOOT, -Z], [-X, FOOT, Z], [-X, eave, Z], [-X, top, 0], [-X, eave, -Z]], end, 0, FOOT);
        this.color(roof[0], roof[1]);
        return this.poly([[-X - o, low, Z + o], [X + o, low, Z + o], [X + o, top, 0], [-X - o, top, 0]], roof[2] === undefined ? WALL.roof : roof[2], 0, 2).poly([[X + o, low, -Z - o], [-X - o, low, -Z - o], [-X - o, top, 0], [X + o, top, 0]], roof[2] === undefined ? WALL.roof : roof[2], 0, 2);
      }
      out() {
        const n = this.n, m = this.m, P = this.P.slice(0, n * 3); let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
        for (let i = 0; i < n * 3; i++) { const k = i % 3; if (P[i] < lo[k]) lo[k] = P[i]; if (P[i] > hi[k]) hi[k] = P[i]; }
        return { n, P, N: this.N.slice(0, n * 4), K: this.K.slice(0, n * 4), T: this.T.slice(0, n * 3), F: this.F.slice(0, n * 4), I: n < 65536 ? new Uint16Array(this.I.subarray(0, m)) : this.I.slice(0, m), lo, hi };
      }
    }
    const pick = (l, r) => l[Math.floor(r * 0.9999 * l.length)], frac = v => v - Math.floor(v);
    const PLASTER = ['#C9C1AE', '#BDB49E', '#D2C9B6', '#B7A58C', '#A9684F', '#C7B08E', '#CFCBC2', '#9C8F80'], TILES = ['#7A4A3B', '#6B4438', '#5C5550', '#8A5642', '#4F4B4A'], CONCRETE = ['#B4AFA4', '#A39F97', '#C2BCAE', '#9C8E7E', '#ADB2B2', '#8E8378'], PAINT = ['#8C2F26', '#C9CCD0', '#23282E', '#3B5872', '#D9D6CC', '#6E7472', '#4B5A3A', '#B08A3C'];
    // One recipe per kind of part: w along x, d along z, standing on y = 0; r = its own random number
    const MAKE = {
      house(g, w, d, h, r) {
        const e = h * 0.52, tx = 0.5 + 3 * Math.floor(r * 40), tone = 0.85 + 0.3 * frac(r * 7);
        g.gable(w, d, e, h, [pick(PLASTER, frac(r * 13)), tone], [pick(TILES, frac(r * 29)), tone], WALL.windows, tx);
        if (r > 0.35) { const x = w * (r - 0.7) * 0.9; g.color('#7D5648').box(x - 0.45, e, -d * 0.2 - 0.4, x + 0.45, h + 0.7, -d * 0.2 + 0.4); }
      },
      flat(g, w, d, h, r) {
        const t = 0.8 + 0.4 * frac(r * 17), tx = 3 * Math.floor(r * 50) - 0.5; g.color(pick(CONCRETE.concat(PLASTER), frac(r * 11)), t).box(-w / 2, FOOT, -d / 2, w / 2, h, d / 2, WALL.windows, 0, tx);
        g.color('#5D5B57').box(-w / 2 - 0.3, h, -d / 2 - 0.3, w / 2 + 0.3, h + 0.7, d / 2 + 0.3);
        g.color('#84827C').box(-w * 0.2, h + 0.7, -d * 0.2, -w * 0.2 + 5, h + 3, d * 0.2);
      },
      tower(g, w, d, h, r) {
        const glass = r < 0.6, a = 0.78 + 0.2 * frac(r * 5), X = w / 2 * a, Z = d / 2 * a, base = 9.6, tx = 3 * Math.floor(r * 50) - 0.5, step = frac(r * 23) < 0.5 && h > 50 ? h * 0.72 : h;
        g.color('#A6A297').box(-w / 2, FOOT, -d / 2, w / 2, base, d / 2, WALL.windows, 0, tx);
        g.color(pick(CONCRETE, frac(r * 11))).box(-X, base, -Z, X, step, Z, glass ? WALL.glass : WALL.windows, 0, tx);
        if (step < h) g.box(-X * 0.7, step, -Z * 0.7, X * 0.7, h, Z * 0.7, glass ? WALL.glass : WALL.windows, 0, tx);
        g.color('#6E6D69').box(-X * 0.4, h, -Z * 0.4, X * 0.4, h + 3.5, Z * 0.4);
        if (h > 60) g.bar([0, h + 3, 0], [0, h + 15, 0], 0.7, 0.25);
      },
      hall(g, w, d, h, r) {
        const c = pick(['#9AA0A0', '#7F8E99', '#B0A68F', '#8E6A5B', '#7C8779'], frac(r * 7));
        g.gable(w, d, h * 0.78, h, [c], ['#767977', 1, WALL.steel], WALL.steel);
        g.color('#C2C3BD'); for (let x = -w * 0.32; x < w * 0.4; x += Math.max(12, w * 0.3)) g.box(x - 2.3, FOOT, d / 2, x + 2.3, h * 0.5, d / 2 + 0.15, WALL.door);
        g.color('#8B8D8A'); if (w > 25) for (let k = -1; k < 2; k++) g.box(k * w * 0.3 - 1, h * 0.9, -d * 0.1 - 1, k * w * 0.3 + 1, h + 1.2, -d * 0.1 + 1);
      },
      church(g, w, d, h, r) {
        g.gable(w, d, h * 0.3, h * 0.55, ['#BDB5A2'], ['#4F4A48'], WALL.windows, 0.5);
        const s = d * 0.27, x = -w / 2 - s * 0.6, t = h * 0.68; g.color('#B3AA97').box(x - s, FOOT, -s, x + s, t, s, WALL.plain);
        g.color('#3F4744'); const o = s * 1.12; for (const [a, b] of [[[-o, o], [o, o]], [[o, o], [o, -o]], [[o, -o], [-o, -o]], [[-o, -o], [-o, o]]]) g.poly([[x + a[0], t, a[1]], [x + b[0], t, b[1]], [x, h, 0]], WALL.roof, 0, 2);
      },
      barn(g, w, d, h, r) {
        g.gable(w, d, h * 0.55, h, [pick(['#7E3E30', '#6F4A38', '#8A7A62', '#75695B'], frac(r * 9))], [pick(['#5F605E', '#7A5144', '#6C6F6C'], frac(r * 3)), 1, WALL.steel], WALL.steel);
        g.color('#4B382E').box(-w * 0.13, FOOT, d / 2, w * 0.13, h * 0.46, d / 2 + 0.15, WALL.door);
      },
      silo(g, w, d, h) { g.color('#B4B6B1').cyl(0, 0, w / 2, FOOT, w / 2, h * 0.84, 10, WALL.steel).color('#9DA09E').cyl(0, 0, w / 2, h * 0.84, w * 0.1, h, 10, WALL.steel, true); },
      tank(g, w, d, h, r) { g.color(r < 0.7 ? '#C9CBC5' : '#8D9A91').cyl(0, 0, w / 2, FOOT, w / 2, h * 0.92, 14).color('#A9ACA7').cyl(0, 0, w / 2, h * 0.92, w * 0.08, h, 14, 0, true); g.color('#7C7F7D').bar([w / 2 + 0.3, 0, 0], [w / 2 + 0.3, h, 0], 0.5); },
      chimney(g, w, d, h) {
        const r = w / 2, at = t => r * (1 - 0.38 * t); let y = FOOT, k = 0; const ys = [0.62, 0.72, 0.81, 0.9, 1];
        for (const t of ys) { g.color(k === 0 ? '#A89C8E' : k & 1 ? '#A8402F' : '#D5D2CA').cyl(0, 0, k ? at(ys[k - 1]) : r, y, at(t), h * t, 10, 0, t === 1); y = h * t; k++; }
      },
      watertower(g, w, d, h) {
        const r = w / 2; g.color('#A9B4B8'); for (let k = 0; k < 5; k++) { const a = k * 1.2566, c = Math.cos(a), s = Math.sin(a); g.bar([c * r * 0.95, FOOT, s * r * 0.95], [c * r * 0.8, h * 0.7, s * r * 0.8], 0.5); }
        g.cyl(0, 0, 0.8, FOOT, 0.8, h * 0.68, 6); g.color('#BBC6C8').cyl(0, 0, r * 0.35, h * 0.64, r, h * 0.74, 12).cyl(0, 0, r, h * 0.74, r, h * 0.92, 12).color('#93A2A6').cyl(0, 0, r, h * 0.92, r * 0.1, h, 12, 0, true);
      },
      mast(g, w, d, h) { let y = FOOT; for (let k = 0; k < 9; k++) { const t = (k + 1) / 9; g.color(k & 1 ? '#D8D5CC' : '#B23A2A').bar([0, y, 0], [0, h * t, 0], w * (0.8 - k * 0.055), w * (0.75 - k * 0.055)); y = h * t; } g.color('#8E9291'); for (let k = 0; k < 3; k++) { const a = k * 2.0944; for (const f of [0.5, 0.92]) g.bar([Math.cos(a) * h * 0.22, FOOT, Math.sin(a) * h * 0.22], [0, h * f, 0], 0.16); } },
      lighthouse(g, w, d, h) {
        const r = w / 2, at = t => r * (1 - 0.42 * t); let y = FOOT; for (let k = 0; k < 5; k++) { const t = (k + 1) / 5 * 0.82; g.color(k & 1 ? '#A63A2C' : '#DAD7CE').cyl(0, 0, k ? at(k / 5) : r, y, at((k + 1) / 5), h * t, 12); y = h * t; }
        g.color('#44494B').cyl(0, 0, r * 0.62, y, r * 0.8, y + 0.6, 12, 0, true); g.color('#D8E2DC').cyl(0, 0, r * 0.45, y + 0.6, r * 0.45, h * 0.94, 10, WALL.glass); g.color('#8E3226').cyl(0, 0, r * 0.62, h * 0.94, 0.15, h, 10, 0, true);
      },
      turbine(g, w, d, h) { g.color('#DADCDB').cyl(0, 0, w / 2, FOOT, w * 0.32, h, 10, 0, true).box(-1.7, h - 0.3, -5, 1.7, h + 3.2, 3.2); },
      pylon(g, w, d, h) {
        const a = w / 2, b = 0.9, t = h * 0.62, c = '#8C9393'; g.color(c);
        for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) g.bar([x * a, FOOT, z * a], [x * b, t, z * b], 0.42, 0.3);
        for (let k = 0; k < 4; k++) { const [x, z, u, v] = [[1, 1, -1, 1], [-1, 1, -1, -1], [-1, -1, 1, -1], [1, -1, 1, 1]][k]; g.bar([x * a * 0.98, 1, z * a * 0.98], [u * a * 0.62, h * 0.32, v * a * 0.62], 0.2); g.bar([x * a * 0.62, h * 0.32, z * a * 0.62], [u * b, t, v * b], 0.2); }
        g.bar([0, t, 0], [0, h, 0], 1.7, 0.5); for (const [y, l] of [[0.66, 7], [0.78, 8.5], [0.9, 6]]) g.bar([0, h * y, -l], [0, h * y, l], 0.55);
      },
      deck(g, w, d, h, r) {
        const x = w / 2, z = d / 2, e = r * w / 2; g.color('#8E8B83');
        g.poly([[-x, -e, z], [x, e, z], [x, h + e, z], [-x, h - e, z]], 0, 0, 3).poly([[x, e, -z], [-x, -e, -z], [-x, h - e, -z], [x, h + e, -z]], 0, 0, 3).poly([[-x, -e, -z], [x, e, -z], [x, e, z], [-x, -e, z]], 0, 0, 3).poly([[-x, h - e, z], [x, h + e, z], [x, h + e, -z], [-x, h - e, -z]], 0, 0, 3);
        g.color('#77797A'); for (const s of [-1, 1]) { g.bar([-x, h + 1.1 - e, s * (z - 0.15)], [x, h + 1.1 + e, s * (z - 0.15)], 0.2); for (const q of [-0.45, 0, 0.45]) g.bar([q * w, h + q * 2 * e, s * (z - 0.15)], [q * w, h + 1.1 + q * 2 * e, s * (z - 0.15)], 0.16); }
      },
      pier(g, w, d, h) { g.color('#8A877F').box(-w / 2, 0, -d / 2, w / 2, h, d / 2); },
      bank(g, w, d, h) { const x = w / 2, z = d / 2, a = x - 0.9, b = 0.4; g.color('#6B6040').poly([[-x, FOOT, z], [x, FOOT, z], [a, h, b], [-a, h, b]], 0, 0, 3).poly([[x, FOOT, -z], [-x, FOOT, -z], [-a, h, -b], [a, h, -b]], 0, 0, 3).poly([[x, FOOT, z], [x, FOOT, -z], [a, h, -b], [a, h, b]], 0, 0, 3).poly([[-x, FOOT, -z], [-x, FOOT, z], [-a, h, b], [-a, h, -b]], 0, 0, 3).poly([[-a, h, b], [a, h, b], [a, h, -b], [-a, h, -b]], 0, 0, 3); },
      solar(g, w, d, h) { const x = w / 2, z = d / 2 * 0.85; g.color('#1B2A44').poly([[-x, 0.6, z], [x, 0.6, z], [x, h, -z], [-x, h, -z]], 0, 0, 3).color('#6F7477').poly([[x, 0.5, z], [-x, 0.5, z], [-x, h - 0.1, -z], [x, h - 0.1, -z]], 0, 0, 3); for (let q = -0.4; q < 0.5; q += 0.2) g.bar([q * w, FOOT, 0], [q * w, h * 0.55, 0], 0.25); },
      glasshouse(g, w, d, h) { g.gable(w, d, h * 0.6, h, ['#C8D2CE'], ['#B9C8C6', 1, WALL.glass], WALL.glass); },
      tent(g, w, d, h) { g.gable(w, d, h * 0.45, h, ['#5B5C42'], ['#66664A', 1, 0], 0); },
      bunker(g, w, d, h) { g.color('#87857A').box(-w / 2, FOOT, -d / 2, w / 2, h * 0.75, d / 2); g.color('#5F5C3E').box(-w * 0.42, h * 0.75, -d * 0.42, w * 0.42, h, d * 0.42); g.color('#23231F').box(-w * 0.32, h * 0.35, d / 2, w * 0.32, h * 0.52, d / 2 + 0.08); },
      car(g, w, d, h, r) { g.color(pick(PAINT, frac(r * 31))).box(-w / 2, 0.3, -d / 2, w / 2, h * 0.6, d / 2, 0, 0); g.color('#1E262B').box(-w * 0.28, h * 0.6, -d * 0.43, w * 0.24, h, d * 0.43, 0); },
      shade(g, w, d, h, r) { const t = 0.8 + 0.5 * frac(r * 7), a = w / 2; g.color('#4A3B2C').cyl(0, 0, 0.22, FOOT, 0.16, h * 0.4, 4); g.color(pick(['#46552C', '#3B4A27', '#55602F', '#4D5A2A'], frac(r * 13)), t).cyl(0, 0, a * 0.55, h * 0.22, a, h * 0.48, 6).cyl(0, 0, a, h * 0.48, a * 0.78, h * 0.76, 6).cyl(0, 0, a * 0.78, h * 0.76, 0.05, h, 6); },
      crate(g, w, d, h, r) { g.color(pick(['#8A3B2C', '#2F5468', '#5D6B4D', '#A5843A', '#77787A'], frac(r * 19))).box(-w / 2, FOOT + 1, -d / 2, w / 2, h, d / 2, WALL.steel); },
    };

    // ---------- roads: strips that carry their height at five terrain levels, so they follow the ground when it gets coarser ----------
    class Strip {
      constructor(W) { this.W = W; this.V = []; this.I = []; this.n = 0; this.key = new Float64Array(8192).fill(NaN); this.val = new Float32Array(8192); this.y = new Float32Array(5); }
      at(i, j) { const k = i * 4194304 + j, s = ((i * 73) ^ (j * 151)) & 8191; if (this.key[s] !== k) { this.key[s] = k; this.val[s] = Math.max(0, this.W.H(i * 8, j * 8)); } return this.val[s]; }
      levels(x, z) {
        for (let l = 0; l < 5; l++) { const q = 1 << l, a = x / 8 / q, b = z / 8 / q, i = Math.floor(a), j = Math.floor(b), u = a - i, v = b - j, h = this.at(i * q, j * q), d = this.at((i + 1) * q, (j + 1) * q); if (v > u) { const e = this.at(i * q, (j + 1) * q); this.y[l] = h + (d - e) * u + (e - h) * v; } else { const e = this.at((i + 1) * q, j * q); this.y[l] = h + (e - h) * u + (d - e) * v; } }
        return this.y;
      }
      // pts: [x, z, height or NaN to lie on the ground]; ox, oz: corner of the cell
      add(pts, w, ox, oz, from, open) {
        const first = this.n; let s = from || 0;
        for (let i = 0; i < pts.length; i++) {
          const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l;
          if (i) s += Math.hypot(p[0] - a[0], p[1] - a[1]);
          for (const e of [-1, 1]) {
            const x = p[0] + nx * e * w / 2, z = p[1] + nz * e * w / 2, f = p[2] === p[2], y = f ? null : this.levels(x, z);
            this.V.push(x - ox, (f ? p[2] : y[0]) + 0.12, z - oz, (f ? p[2] : y[1]) + 0.12, (f ? p[2] : y[2]) + 0.12, (f ? p[2] : y[3]) + 0.12, (f ? p[2] : y[4]) + 0.12, nx * e, nz * e, w / 2, s); this.n++;
          }
          if (i) { const k = first + i * 2; this.I.push(k - 2, k - 1, k, k - 1, k + 1, k); }
        }
      }
      out() {
        const n = this.n, P = new Float32Array(n * 3), Y = new Float32Array(n * 4), R = new Float32Array(n * 4), V = this.V, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
        for (let i = 0; i < n; i++) { const o = i * 11; for (let k = 0; k < 3; k++) { P[i * 3 + k] = V[o + k]; lo[k] = Math.min(lo[k], V[o + k]); hi[k] = Math.max(hi[k], V[o + k]); } for (let k = 0; k < 4; k++) { Y[i * 4 + k] = V[o + 3 + k]; R[i * 4 + k] = V[o + 7 + k]; } }
        return { n, P, Y, R, I: n < 65536 ? new Uint16Array(this.I) : new Uint32Array(this.I), lo, hi };
      }
    }
    return { Shape, Strip, MAKE };
  }

  // ---------- jobs: plan (what the map and the guns need) and cell (the meshes). Also sent to the worker ----------
  function jobCode(C, W, M, small) {
    const Q = C.GC, sent = new Set(), BU = 32;           // 32 x 32 squares of 128 m to look things up by place
    let ids = 0;
    function plan(i, j) {
      const P = W.plan(i, j), roads = [], own = [];
      for (const r of P.roads) {
        if (!r.id) r.id = ++ids;
        own.push(r.id);
        if (!sent.has(r.id)) { sent.add(r.id); roads.push({ id: r.id, n: r.n, w: r.w, x: r.x, z: r.z, y: r.y, br: r.br, x0: r.x0, z0: r.z0, x1: r.x1, z1: r.z1 }); }
      }
      const t = P.town, s = P.site;
      return { type: 'plan', i, j, own, roads, town: t && { x: t.x, z: t.z, R: t.R, size: t.size, name: t.name, streets: Float32Array.from(P.streets.flatMap(q => q[4] > 5 ? [q[0] - i * Q, q[1] - j * Q, q[2] - i * Q, q[3] - j * Q] : [])) }, site: s && { key: s.key, kind: s.kind, x: s.x, z: s.z, y: s.y, r: s.r, units: s.units } };
    }
    function cell(i, j) {
      const P = W.plan(i, j), X0 = i * Q, Z0 = j * Q, g = new M.Shape(), n = P.parts.length, parts = new Float32Array(n * 9), first = new Uint32Array(n + 1), decks = [];
      P.parts.forEach((p, k) => {
        const kind = C.PART[p[7]], make = M.MAKE[kind[0]]; first[k] = g.n;
        parts.set(p, k * 9); parts[k * 9] = p[0] - X0; parts[k * 9 + 1] = p[1] - Z0;
        if (!make) return;
        g.far = Math.min(255, Math.max(1, Math.round(kind[3] * small))); g.place(p[0] - X0, p[2], p[1] - Z0, p[3]); make(g, p[4], p[5], p[6], p[8]);
      });
      first[n] = g.n;
      const strip = new M.Strip(W);
      for (const s of P.streets.slice().sort((a, b) => a[4] - b[4])) {
        const l = Math.hypot(s[2] - s[0], s[3] - s[1]), m = Math.max(1, Math.round(l / 18)), pts = []; for (let k = 0; k <= m; k++) pts.push([s[0] + (s[2] - s[0]) * k / m, s[1] + (s[3] - s[1]) * k / m, NaN]);
        strip.add(pts, s[4], X0, Z0, 0);
      }
      const deckAt = new Map(); P.parts.forEach((p, k) => { if (p[7] === C.KIND.deck) deckAt.set(Math.round(p[0] * 4) + ',' + Math.round(p[1] * 4), k); });
      for (const r of P.roads) {                         // each cell draws the pieces that begin in it
        let run = [], from = 0;
        const end = () => { if (run.length > 1) { const at = strip.I.length; strip.add(run, r.w, X0, Z0, from); for (let k = 0; k < run.length - 1; k++) { const e = deckAt.get(Math.round((run[k][0] + run[k + 1][0]) * 2) + ',' + Math.round((run[k][1] + run[k + 1][1]) * 2)); if (e !== undefined) decks.push(e, at + k * 6); } } run = []; };
        for (let k = 0; k < r.n; k++) {
          const inside = Math.floor(r.x[k] / Q) === i && Math.floor(r.z[k] / Q) === j;
          if (inside || run.length) { if (!run.length) from = k * 16; run.push([r.x[k], r.z[k], r.br[k] ? r.y[k] : NaN]); }
          if (!inside) end();
        }
        end();
      }
      // buckets of parts
      const count = new Uint16Array(BU * BU + 1), put = [];
      for (let k = 0; k < n; k++) {
        const r = Math.hypot(parts[k * 9 + 4], parts[k * 9 + 5]) / 2, a0 = clampB((parts[k * 9] - r) / 128), a1 = clampB((parts[k * 9] + r) / 128), b0 = clampB((parts[k * 9 + 1] - r) / 128), b1 = clampB((parts[k * 9 + 1] + r) / 128);
        for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) { put.push(b * BU + a, k); count[b * BU + a + 1]++; }
      }
      for (let k = 0; k < BU * BU; k++) count[k + 1] += count[k];
      const at = count.slice(), list = new Uint16Array(put.length / 2); for (let k = 0; k < put.length; k += 2) list[at[put[k]]++] = put[k + 1];
      const wires = [];
      for (const p of P.pylons) if (p.next) { const q = p.next, c = Math.cos(p.rot), s = Math.sin(p.rot), arms = [[0.66, 7], [0.78, 8.5], [0.9, 6]]; for (const [y, l] of arms) for (const e of [-1, 1]) { let last = null; for (let k = 0; k <= 6; k++) { const t = k / 6, v = [p.x + (q.x - p.x) * t - s * l * e - X0, p.y + (q.y - p.y) * t + 34 * y - 0.8 - 26 * t * (1 - t), p.z + (q.z - p.z) * t + c * l * e - Z0]; if (last) wires.push(...last, ...v); last = v; } } }
      const houses = []; for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) houses.push(W.housesInCell(i * 4 + a, j * 4 + b));
      const rel = l => Float32Array.from(l.flatMap(q => [q[0] - X0, q[2], q[1] - Z0, q[3]]));
      return { type: 'cell', i, j, solid: g.n ? g.out() : null, road: strip.n ? strip.out() : null, parts, first, decks: Int32Array.from(decks), start: count, list, houses, wires: Float32Array.from(wires), lamps: rel(P.lamps), smoke: P.smoke, turn: P.turn, ships: P.ships };
    }
    const clampB = v => Math.max(0, Math.min(BU - 1, Math.floor(v)));
    return function run(d) { return d.type === 'plan' ? plan(d.i, d.j) : d.type === 'cell' ? cell(d.i, d.j) : { type: 'site', id: d.id, site: W.findSite(d.kind, d.x, d.z, d.h, d.dist, d.key) }; };
  }
  function buffersOf(o, list) {                          // everything that can be handed over without copying
    const own = o.type === 'cell' ? [o.parts, o.first, o.start, o.list, o.wires, o.lamps, o.decks, ...['P', 'N', 'K', 'T', 'F', 'I'].map(k => o.solid && o.solid[k]), ...['P', 'Y', 'R', 'I'].map(k => o.road && o.road[k])] : [];
    for (const a of own) if (a) list.push(a.buffer);
    return list;
  }
  function workerCode(core, mesh, job, buffers) {
    const C = core(); let run = null;
    self.onmessage = e => { const d = e.data; if (d.seed !== undefined) { const W = C.makeWorld(d.seed); run = job(C, W, mesh(C, d.WALL), d.small); return; } const o = run(d); self.postMessage(o, [...new Set(buffers(o, []))]); };
    self.postMessage({ hello: true });
  }

  // ---------- state ----------
  const Q = () => FS.C.GC, keyOf = (i, j) => (i + 1048576) * 2097152 + j + 1048576;
  let st = null;
  const V3 = THREE.Vector3, mt = new THREE.Matrix4(), qt = new THREE.Quaternion(), q2 = new THREE.Quaternion(), va = new V3(), vb = new V3(), vc = new V3(), UP = new V3(0, 1, 0), col = new THREE.Color();
  const gnd = { h: 0, nx: 0, ny: 1, nz: 0, water: false };

  // ---------- materials ----------
  // The walls of surfaces.js, plus: every part fades out at its own distance
  function stuffMaterial() {
    const base = FS.surfaces.wallMaterial(0), keep = base.userData; base.userData = {}; const m = base.clone(); base.userData = keep;
    const first = base.onBeforeCompile, key = base.customProgramCacheKey;
    m.onBeforeCompile = (s, r) => {
      if (first) first.call(m, s, r);
      s.vertexShader = s.vertexShader.replace('void main() {', () => 'attribute vec4 aF;\nvarying float vGone;\nvoid main() {').replace('#include <project_vertex>', () => '#include <project_vertex>\n{ float goneAt = aF.x * ' + (100 * Math.min(FS.sight || 1, 2.2)).toFixed(1) + '; vGone = smoothstep(goneAt * 0.86, goneAt, length(mvPosition.xyz)); if (vGone >= 1.0) gl_Position = vec4(0.0, 0.0, 2.0, 1.0); }');
      s.fragmentShader = s.fragmentShader.replace('void main() {', () => 'varying float vGone;\nvoid main() {\nif (vGone > 0.0 && 0.01 + 0.98 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) < vGone) discard;');
    };
    m.customProgramCacheKey = () => 'ground|' + (key ? key.call(base) : '');
    return m;
  }
  const uPix = { value: 0.001 }, uFar = { value: 8000 };
  function roadMaterial() {
    const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), [m0, m1] = (FS.terrain && FS.terrain.morph) || [2.2, 2.8], leaf = FS.quality === 'low' || FS.quality === 'potato' ? 256 : 512;
    m.blending = THREE.CustomBlending; m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -4;       // like the runways
    return FS.sky.patchLit(m, {
      key: 'road', pull: true, pits: true, uniforms: { uPix, uRoadFar: uFar },
      vertexPars: `
attribute vec4 aY;
attribute vec4 aR;
uniform float uPix, uRoadFar;
varying vec4 vR;
varying float vRA;
float fsLevel(float q) { return smoothstep(${m0.toFixed(2)}, ${m1.toFixed(2)}, q); }
`,
      vertexMain: `
  // the same blend between terrain levels as the terrain itself; far away never thinner than a pixel, but fainter
  float gd = distance((modelMatrix * vec4(position, 1.0)).xyz, cameraPosition), gq = gd / ${leaf}.0;
  transformed.y = mix(mix(mix(mix(position.y, aY.x, fsLevel(gq)), aY.y, fsLevel(gq * 0.5)), aY.z, fsLevel(gq * 0.25)), aY.w, fsLevel(gq * 0.125));
  float wide = max(aR.z, gd * uPix);
  transformed.xz += aR.xy * (wide - aR.z);
  vR = vec4(wide * (gl_VertexID % 2 == 0 ? -1.0 : 1.0), aR.w, aR.z, wide);
  vRA = aR.z / wide * (1.0 - smoothstep(uRoadFar * 0.7, uRoadFar, gd));
`,
      fragNormal: '\n  normal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);\n',      // the strips carry no normals
      fragPars: '\nvarying vec4 vR;\nvarying float vRA;\n',
      fragColor: `
  float rw = vR.z, ra = abs(vR.x), rf = fwidth(vR.x) + 0.02, rl = max(fwidth(vR.y), 0.02);
  float rn = sin(vR.y * 0.13 + sin(vR.y * 0.031) * 3.0) * 0.5 + sin(vR.y * 0.71 + vR.x) * 0.25;
  vec3 rc;
  if (rw < 2.2) {                                          // dirt: two wheel tracks
    rc = mix(vec3(0.16, 0.125, 0.082), vec3(0.09, 0.105, 0.045), (1.0 - smoothstep(0.25, 0.55, ra)) * 0.7) * (1.0 + 0.15 * rn);
  } else {
    rc = vec3(0.062, 0.061, 0.06) * (1.0 + 0.12 * rn + 0.25 * (1.0 - smoothstep(0.0, 0.9, abs(ra - rw * 0.5))));
    float line = (1.0 - smoothstep(0.08, 0.08 + rf, ra)) * step(fract(vR.y / 9.0), 0.4) * (1.0 - smoothstep(0.3, 1.5, rl)) * step(3.2, rw);
    line = max(line, (1.0 - smoothstep(0.07, 0.07 + rf, abs(ra - rw + 0.35))) * 0.8 * step(3.2, rw) * (1.0 - smoothstep(0.3, 0.8, rf)));
    rc = mix(rc, vec3(0.5), line * 0.75);
  }
  diffuseColor = vec4(rc, vRA * (1.0 - smoothstep(rw * 0.8, rw, ra) * step(vR.w, rw * 1.02)));
`,
    });
  }
  function scarMaterial() {                              // burnt ground: black in the middle, gone at the edge
    const m = new THREE.MeshLambertMaterial({}); m.blending = THREE.CustomBlending; m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -8;
    return FS.sky.patchLit(m, { key: 'scar', pull: true, vertexPars: '\nvarying vec2 vD;\n', vertexMain: '\n  vD = position.xz;\n', fragPars: '\nvarying vec2 vD;\n', fragColor: `
  float sr = length(vD), sa = atan(vD.y, vD.x), se = 0.78 + 0.12 * sin(sa * 5.0 + vW.x) + 0.09 * sin(sa * 11.0 + vW.z);
  diffuseColor = vec4(mix(vec3(0.012, 0.011, 0.01), vec3(0.07, 0.055, 0.038), smoothstep(0.25, 0.6, sr)), 0.92 * (1.0 - smoothstep(se * 0.55, se, sr)));
` });
  }
  // Foam behind a ship: two arms and a churned track that follow its curve, break up and fade. The foam itself lies still on the water.
  // Per ship in the instance colour: length, half beam, curvature
  function wakeMaterial() {
    const U = FS.sky.U, uniforms = {}; for (const n of [...FS.sky.HAZE_UNIFORMS, 'uSkyNoise', 'uOrigin']) uniforms[n] = U[n];
    return new THREE.ShaderMaterial({ uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8,
      vertexShader: `
uniform vec2 uOrigin;
uniform float uTime;
varying vec3 vRel;
varying vec2 vP;
varying vec4 vS;
varying float vThin;
${FS.quality === 'low' || FS.quality === 'potato' || FS.fx === false || FS.block ? 'vec3 fsSwell(vec2 p, float h, float d) { return vec3(0.0); }' : FS.sky.GLSL_SWELL || 'vec3 fsSwell(vec2 p, float h, float d) { return vec3(0.0); }'}
void main() {
  vThin = 1.0 - instanceMatrix[1][1]; float s = position.x * instanceColor.x, B = instanceColor.y, k = instanceColor.z, w = B * 1.15 + s * 0.17, u = 5.0 * B - s, h = k * u, z = position.z * w;
  vec3 p = vec3(sin(h) / k - sin(h) * z, 0.0, (1.0 - cos(h)) / k + cos(h) * z);
  vec4 q = instanceMatrix * vec4(p, 1.0); vP = q.xz + uOrigin; { float sd = distance(q.xyz, cameraPosition); q.y += (fsSwell(vP, -9.0, sd).x + 0.12) * (1.0 - smoothstep(350.0, 900.0, sd)); } vRel = q.xyz - cameraPosition; vS = vec4(position.x, position.z, z / B, s / B);
  gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * (vRel * 0.998), 1.0);
}`,
      fragmentShader: FS.sky.GLSL_HAZE + `
uniform sampler2D uSkyNoise;
varying vec3 vRel;
varying vec2 vP;
varying vec4 vS;
varying float vThin;
void main() {
  float n = texture2D(uSkyNoise, vP * 0.034).b * 0.5 + texture2D(uSkyNoise, vP * 0.13).b * 0.5, e = abs(vS.y), old = vS.x;
  float arm = smoothstep(0.62, 0.86, e) * (1.0 - smoothstep(0.9, 1.0, e)) * (1.0 - smoothstep(0.1, 0.75, old));
  float core = (1.0 - smoothstep(0.55, 1.25, abs(vS.z))) * smoothstep(6.0, 10.0, vS.w) * (1.0 - smoothstep(0.35, 1.0, old));
  float a = max(arm, core * 0.9) * smoothstep(0.12 + 0.36 * old + 0.3 * vThin, 0.42 + 0.34 * old + 0.45 * vThin, mix(n, texture2D(uSkyNoise, vP * 0.31).b * 0.6 + n * 0.4, step(0.1, vThin))) * smoothstep(0.0, 0.02, old) * (1.0 - 0.3 * vThin);
  if (a < 0.004) discard;
  gl_FragColor = vec4(fsHaze(uSunCol * (0.3 * max(uSunDir.y, 0.05)) + uAmb * 0.32, vRel), a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` });
  }
  // Lamps: aP = kind (0 street, 1 red blinking, 2 lighthouse, 3 floodlight), own phase
  function lampMaterial() {
    const U = FS.sky.U, uniforms = {}; for (const n of [...FS.sky.HAZE_UNIFORMS, 'uResY', 'uPost', 'uExposure']) uniforms[n] = U[n];
    return new THREE.ShaderMaterial({
      uniforms, transparent: true, premultipliedAlpha: true, depthWrite: false, toneMapped: false,
      vertexShader: FS.sky.GLSL_HAZE + `
uniform float uResY;
attribute vec2 aP;
varying vec3 vCol;
varying float vA;
void main() {
  vec3 rel = (modelMatrix * vec4(position, 1.0)).xyz - cameraPosition;
  float d = max(length(rel), 1.0), on = smoothstep(0.25, 0.6, uNight), size = 0.8;
  vCol = vec3(1.0, 0.72, 0.4);
  if (aP.x > 2.5) { vCol = vec3(0.95, 0.97, 1.0); size = 1.4; }
  else if (aP.x > 1.5) { float a = fract(uTime * 0.11 + aP.y) * 6.2832; on = mix(0.25, 1.0, uNight) * (0.12 + 0.88 * pow(max(0.0, dot(normalize(rel.xz), vec2(cos(a), sin(a)))), 60.0)); vCol = vec3(1.0, 0.96, 0.82); size = 5.0; }
  else if (aP.x > 0.5) { on = mix(0.35, 1.0, uNight) * smoothstep(0.35, 0.5, abs(fract(uTime * 0.5 + aP.y) - 0.5) * 2.0); vCol = vec3(1.0, 0.08, 0.04); size = 1.5; }
  float small = 2.2 * uResY / 1080.0, px = size * projectionMatrix[1][1] * uResY / d;
  vA = on * (px < small ? pow(px / small, 0.45) : 1.0) * exp(-fsTau(rel) * 0.7);
  gl_PointSize = clamp(px, small, small * 7.0);
  gl_Position = vA < 0.01 ? vec4(0.0, 0.0, 2.0, 1.0) : projectionMatrix * vec4(mat3(viewMatrix) * rel * (1.0 - 0.004 * smoothstep(100.0, 2000.0, d)), 1.0);
}`,
      fragmentShader: `
uniform float uPost, uExposure;
varying vec3 vCol;
varying float vA;
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  float r = dot(q, q);
  if (r > 1.0) discard;
  float a = vA * max(1.0 - smoothstep(0.1, 0.4, r), 0.4 * (1.0 - r) * (1.0 - r));
  vec3 c = vCol;
  if (uPost > 0.5) c = pow(c, vec3(2.2)) * (1.2 / uExposure);
  gl_FragColor = vec4(c * a, a * 0.9);
}`,
    });
  }

  // ---------- moving things: one instanced mesh per model, filled again every frame ----------
  // which models show a unit: [model, turns with 'aim' | 'spin' | nothing]
  const LOOK = { gun: [['gun', 'aim']], short: [['carrier'], ['turret', 'aim']], long: [['launcher', 'aim']], radar: [['radar'], ['dish', 'spin']], van: [['van']], truck: [['truck']], tank: [['armour']], bunker: [['bunker']], fuel: [['fuel']], shelter: [], hq: [], tanks: [], parked: [['parked']] };
  function models(M, WALL) {
    // k: how far the legs are apart in the step
    const man = (g, k) => person(g, { hip: [0, 0.92], legs: [[1, -0.095], [-1, 0.095]].map(([s, z]) => { const f = k * s, lift = f < 0 ? 0.07 : 0; return { z, knee: [f * 0.55 + (f > 0 ? 0.07 : 0.03), 0.5], foot: [f, 0.09 + lift] }; }),
      arms: [[-1, -1], [1, 1]].map(([s, o]) => { const f = k * s * 0.8; return { o, elbow: [f * 0.45 - 0.02, 1.13, o * 0.265], hand: [f * 0.8 + 0.12, 0.9, o * 0.245] }; }) });
    return {
      rotor: [48, g => { for (let k = 0; k < 3; k++) { const a = k * 2.0944, c = Math.cos(a), s = Math.sin(a), at = (r, o) => [c * r - s * o, s * r + c * o, 3.6]; g.color('#E2E4E3'); const p = [at(1, -0.6), at(8, -1.7), at(38, -0.3), at(38, 0.15), at(8, 0.9), at(1, 0.6)]; g.poly(p, 0, 0, 9).poly(p.slice().reverse(), 0, 0, 9); } g.color('#C9CCCB').box(-1.1, -1.1, 3, 1.1, 1.1, 4.8); }],
      car: [0, g => sedan(g)],
      lorry: [0, g => lorry(g)],
      ship: [32, g => freighter(g, WALL)], trawler: [32, g => trawler(g)], sail: [32, g => yacht(g)],
      gun: [90, g => flakGun(g)],
      gunboat: [24, g => gunboat(g)], missileboat: [24, g => missileboat(g)], navgun: [60, g => navgun(g)], navsam: [24, g => navsam(g)],
      // people, 1.8 m: walking (two pictures) and kneeling with a tool. White parts take the colour of the vest
      manA: [8, g => { man(g, 0.28); }], manB: [8, g => { man(g, -0.28); }],
      manC: [8, g => { person(g, { hip: [-0.05, 0.5], legs: [{ z: -0.1, knee: [0.32, 0.47], foot: [0.27, 0.09] }, { z: 0.1, knee: [0.13, 0.09], foot: [-0.29, 0.1], down: true }], arms: [{ o: -1, elbow: [0.24, 0.74, -0.23], hand: [0.52, 0.83, -0.08] }, { o: 1, elbow: [0.24, 0.7, 0.23], hand: [0.5, 0.79, 0.07] }] }); g.color('#D8882A').bar([0.5, 0.81, 0], [0.7, 0.86, 0], 0.055, 0.045); g.color('#2B2F30').bar([0.7, 0.86, 0], [0.88, 0.905, 0], 0.028, 0.02); }],
      carrier: [50, g => wheeled(g)],
      turret: [50, g => { g.y = 2.1; samTurret(g); }],
      launcher: [44, g => { g.size = 1.45; launcherTruck(g); }],
      radar: [20, g => { g.size = 1.45; radarTruck(g); }],
      dish: [20, g => { g.size = 1.45; g.y = 5.4 * 1.45; radarDish(g); }],
      van: [30, g => commandVan(g)],
      truck: [48, g => armyTruck(g)],
      armour: [24, g => tank(g)],
      shelter: [36, g => { g.color('#767B70').box(-14, 0, -22, 14, 8, 22); g.color('#5F6459').box(-14, 8, -17, 14, 12, 17); g.color('#23282B').box(14, 0, -15, 14.3, 7.4, 15); g.color('#C9A227').box(14.3, 7.4, -15.5, 14.5, 8, 15.5); }],
      parked: [90, g => parkedJet(g)],
      bunker: [30, g => M.MAKE.bunker(g, 16, 11, 4.2, 0.3)],
      fuel: [40, g => M.MAKE.tank(g, 13, 13, 8.5, 0.9)],
      rubble: [96, g => { const h = FS.C.hash2f; for (let k = 0; k < 16; k++) { const x = h(k, 1, 9) - 0.5, z = h(k, 2, 9) - 0.5, s = 0.1 + 0.12 * h(k, 3, 9), y = (1 - 2.6 * (x * x + z * z)) * (0.3 + 0.7 * h(k, 4, 9)); g.color(['#7D766B', '#5E5850', '#4A4540', '#8C7D6D'][k % 4]).box(x - s, -0.4, z - s * 0.8, x + s, Math.max(0.12, y), z + s * 0.8); } g.color('#544E46').cyl(0, 0, 0.56, -0.3, 0.12, 0.5, 9, 0, true); }],
      junk: [0, g => { g.color('#FFFFFF').box(-0.5, -0.5, -0.5, 0.5, 0.5, 0.5).poly([[-0.5, -0.5, -0.5], [0.5, -0.5, -0.5], [0.5, -0.5, 0.5], [-0.5, -0.5, 0.5]], 0, 0, 9); }],
      felled: [64, g => { g.color('#4A3A2B').cyl(0, 0, 0.035, 0, 0.012, 0.95, 5); g.color('#FFFFFF').cyl(0, 0, 0.05, 0.2, 0.17, 0.42, 7).cyl(0, 0, 0.17, 0.42, 0.01, 1, 7); }],
    };
  }
  // ---- people of the ground crew, x = forward. skin: a smooth tube through oval rings { c centre, a and b the two half axes }
  function skin(g, rings, n) {
    const first = g.n, N = n || 9; for (const { c, a, b } of rings) { const la = a[0] * a[0] + a[1] * a[1] + a[2] * a[2] || 1e-6, lb = b[0] * b[0] + b[1] * b[1] + b[2] * b[2] || 1e-6; for (let i = 0; i <= N; i++) { const t = i / N * 6.28319, p = Math.cos(t), q = Math.sin(t), v = [0, 1, 2].map(k => a[k] * p / la + b[k] * q / lb), l = Math.hypot(...v) || 1; g.vert(c[0] + a[0] * p + b[0] * q, c[1] + a[1] * p + b[1] * q, c[2] + a[2] * p + b[2] * q, v[0] / l, v[1] / l, v[2] / l, 0, 9, 0); } }
    for (let r = 0; r + 1 < rings.length; r++) for (let i = 0; i < N; i++) { const lo = first + r * (N + 1) + i, up = lo + N + 1; g.tri(lo, up, lo + 1); g.tri(up, up + 1, lo + 1); }
  }
  // Arm or leg through points with a thickness each
  function limb(g, pts, n) {
    skin(g, pts.map(([x, y, z, r], i) => { const p = pts[Math.max(0, i - 1)], q = pts[Math.min(pts.length - 1, i + 1)], d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], l = Math.hypot(...d) || 1, e = d.map(v => v / l), k = Math.hypot(e[0], e[1]) || 1, a = [e[1] / k, -e[0] / k, 0]; return { c: [x, y, z], a: a.map(v => v * r), b: [a[1] * e[2] - a[2] * e[1], a[2] * e[0] - a[0] * e[2], a[0] * e[1] - a[1] * e[0]].map(v => v * r) }; }), n || 8);
  }
  const oval = (x, y, z, rx, rz) => ({ c: [x, y, z], a: [rx, 0, 0], b: [0, 0, rz] });
  const ball = (g, x, y, z, rx, ry, rz, from, to, n) => { const l = [], a = from ?? -1.5, b = to ?? 1.5; for (let i = 0; i <= 6; i++) { const t = a + (b - a) * i / 6; l.push(oval(x, y + Math.sin(t) * ry, z, rx * Math.cos(t) + 0.0005, rz * Math.cos(t) + 0.0005)); } skin(g, l, n || 10); };
  // Overalls, white vest with grey bands (the instance colours the vest), gloves, boots, helmet with goggles and ear defenders, a radio on the chest
  function person(g, p) {
    const J = '#38465A', BOOT = '#1E1D1C', SKIN = '#C89A78', BAND = '#8D928E', GLOVE = '#3B3A35', [hx, hy] = p.hip, y = v => hy - 0.92 + v;
    for (const { z, knee, foot, down } of p.legs) {
      g.color(J); limb(g, [[hx, hy + 0.02, z * 0.9, 0.092], [hx + (knee[0] - hx) * 0.45, hy + (knee[1] - hy) * 0.45, z, 0.086], [knee[0], knee[1], z, 0.064], [knee[0] + (foot[0] - knee[0]) * 0.4, knee[1] + (foot[1] - knee[1]) * 0.4, z, 0.066], [foot[0], foot[1] + (down ? 0 : 0.03), z, 0.05]]);
      g.color(BOOT); const [fx, fy] = foot; if (down) limb(g, [[fx + 0.05, fy, z, 0.052], [fx - 0.05, fy - 0.01, z, 0.055], [fx - 0.1, fy - 0.045, z, 0.05]]); else { limb(g, [[fx, fy + 0.13, z, 0.06], [fx, fy, z, 0.056]]); skin(g, [[-0.085, 0.03, 0.02], [-0.07, 0.055, 0.045], [0.02, 0.058, 0.05], [0.12, 0.042, 0.05], [0.185, 0.026, 0.035], [0.2, 0.01, 0.015]].map(([x, h, w]) => ({ c: [fx + x, fy - 0.09 + h, z], a: [0, -h, 0], b: [0, 0, w] })), 8); }
    }
    g.color(J); skin(g, [oval(hx, y(0.84), 0, 0.075, 0.12), oval(hx, y(0.9), 0, 0.108, 0.155), oval(hx, y(1.02), 0, 0.105, 0.15)]);
    g.color(BOOT); skin(g, [oval(hx, y(1.0), 0, 0.113, 0.158), oval(hx, y(1.04), 0, 0.113, 0.158)]);
    g.color('#FFFFFF'); skin(g, [oval(hx, y(0.97), 0, 0.114, 0.16), oval(hx, y(1.1), 0, 0.112, 0.155), oval(hx + 0.01, y(1.24), 0, 0.132, 0.18), oval(hx + 0.008, y(1.36), 0, 0.125, 0.192), oval(hx, y(1.43), 0, 0.098, 0.165), oval(hx, y(1.475), 0, 0.066, 0.085)], 12);
    g.color(BAND); skin(g, [oval(hx + 0.004, y(1.1), 0, 0.117, 0.16), oval(hx + 0.006, y(1.15), 0, 0.123, 0.166)], 12); skin(g, [oval(hx + 0.01, y(1.24), 0, 0.137, 0.185), oval(hx + 0.01, y(1.285), 0, 0.137, 0.189)], 12);
    for (const { o, elbow, hand } of p.arms) {
      const S = [hx, y(1.385), o * 0.19], at = t => [elbow[0] + (hand[0] - elbow[0]) * t, elbow[1] + (hand[1] - elbow[1]) * t, elbow[2] + (hand[2] - elbow[2]) * t];
      g.color(J); limb(g, [[S[0], S[1] + 0.035, S[2] - o * 0.03, 0.045], [S[0], S[1], S[2], 0.062], [(S[0] + elbow[0]) / 2, (S[1] + elbow[1]) / 2, (S[2] + elbow[2]) / 2, 0.052], [...elbow, 0.045], [...at(0.45), 0.043], [...at(0.85), 0.034]]);
      g.color(GLOVE); limb(g, [[...at(0.8), 0.041], [...at(0.92), 0.04], [...at(1.02), 0.046], [...at(1.18), 0.04], [...at(1.3), 0.012]]);
    }
    const nx = hx + 0.01, ny = y(1.5), cy = ny + 0.145; g.color(SKIN); limb(g, [[nx, ny - 0.05, 0, 0.052], [nx, ny + 0.06, 0, 0.05]]); ball(g, nx + 0.012, cy - 0.01, 0, 0.092, 0.118, 0.076); limb(g, [[nx + 0.09, cy + 0.005, 0, 0.008], [nx + 0.118, cy - 0.028, 0, 0.014], [nx + 0.095, cy - 0.038, 0, 0.008]], 6);
    g.color('#EDEAE0'); ball(g, nx, cy + 0.018, 0, 0.116, 0.125, 0.1, 0.12, 1.5, 12); skin(g, [oval(nx, cy + 0.012, 0, 0.117, 0.101), oval(nx, cy + 0.04, 0, 0.117, 0.101)], 12);
    g.color('#1D2326'); skin(g, [{ c: [nx + 0.03, cy - 0.012, 0], a: [0.082, 0, 0], b: [0, 0, 0.074] }, { c: [nx + 0.03, cy + 0.03, 0], a: [0.084, 0, 0], b: [0, 0, 0.076] }], 12);
    for (const o of [-1, 1]) { g.color('#B5402F'); ball(g, nx - 0.005, cy - 0.02, o * 0.088, 0.036, 0.046, 0.026, undefined, undefined, 8); }
    g.color('#1A1D1E').box(hx + 0.118, y(1.26), -0.115, hx + 0.155, y(1.37), -0.055).box(hx + 0.13, y(1.37), -0.075, hx + 0.138, y(1.47), -0.067);
  }
  // ---- trucks, x = forward. prof: a side view [x, y] (counter-clockwise, convex) as thick as z0 .. z1. face: a round plate that looks forward (or back)
  const prof = (g, p, z0, z1) => { g.poly(p.map(([x, y]) => [x, y, z1]), 0, 0, 9).poly(p.map(([x, y]) => [x, y, z0]).reverse(), 0, 0, 9); p.forEach(([x, y], i) => { const [X, Y] = p[(i + 1) % p.length]; g.poly([[x, y, z1], [x, y, z0], [X, Y, z0], [X, Y, z1]], 0, 0, 9); }); return g; };
  const circle = (x, y, r, n) => Array.from({ length: n }, (_, i) => { const t = i / n * 6.2832; return [x + Math.cos(t) * r, y + Math.sin(t) * r]; });
  const face = (g, x, y, z, r, back) => { const p = circle(0, 0, r, 10).map(([a, b]) => [x, y + b, z - a]); return g.poly(back ? p.reverse() : p, 0, 0, 9); };
  function wheel(g, x, z, r, w, n, hub) { const o = Math.sign(z); g.color('#1C1E1F'); prof(g, circle(x, r, r, n), z - w / 2, z + w / 2); g.color(hub); prof(g, circle(x, r, r * 0.56, 8), z + o * w / 2 - 0.02, z + o * w / 2 + 0.02); g.color('#2B2F30'); prof(g, circle(x, r, r * 0.2, 6), z + o * w / 2 - 0.05, z + o * w / 2 + 0.05); }
  // Army truck with six wheels: bonnet, cab with windows, mudguards, wooden bed under a canvas cover on hoops
  function armyTruck(g) {
    const A = '#59643F', B = '#4B5535', D = '#23272A', W = '#7D8A8E', C = '#7A7452', GL = '#1B262C';
    for (const x of [2.55, -1.45, -2.7]) for (const o of [-1, 1]) wheel(g, x, o * 1.02, 0.53, 0.34, 14, B);
    g.color(D).box(-3.8, 0.72, -0.42, 3.5, 0.98, 0.42); for (const x of [2.55, -1.45, -2.7]) g.box(x - 0.08, 0.45, -0.9, x + 0.08, 0.61, 0.9);
    g.color(B); for (const o of [-1, 1]) { prof(g, [[-0.6, 0.55], [0.5, 0.55], [0.5, 1.0], [-0.6, 1.0]], o > 0 ? 0.6 : -1.12, o > 0 ? 1.12 : -0.6); g.color(D).box(0.75, 0.55, o * 0.95 - 0.17, 1.55, 0.62, o * 0.95 + 0.17).color(B); }                  // tanks and steps
    // bonnet, grille, lights, bumper
    g.color(A); prof(g, [[2.2, 0.98], [3.62, 0.98], [3.62, 1.58], [3.45, 1.7], [2.2, 1.84]], -0.68, 0.68);
    for (const o of [-1, 1]) { const a = o > 0 ? 0.68 : -1.22, b = o > 0 ? 1.22 : -0.68; prof(g, [[1.72, 1.02], [1.85, 1.02], [2.12, 1.26], [2.12, 1.33], [2.05, 1.33]], a, b); prof(g, [[2.05, 1.24], [3.0, 1.24], [3.0, 1.33], [2.05, 1.33]], a, b); prof(g, [[3.0, 1.24], [3.45, 0.92], [3.55, 0.98], [3.02, 1.33]], a, b); }
    g.color(D).box(3.6, 1.04, -0.5, 3.64, 1.54, 0.5); g.color(A); for (let i = 0; i < 6; i++) g.box(3.62, 1.06, -0.45 + i * 0.17, 3.67, 1.52, -0.4 + i * 0.17);
    for (const o of [-1, 1]) { g.color(D); prof(g, [[3.42, 1.33], [3.66, 1.33], [3.66, 1.6], [3.42, 1.6]], o * 0.92 - 0.15, o * 0.92 + 0.15); g.color('#F4EFD8'); face(g, 3.67, 1.465, o * 0.92, 0.115); g.color('#D98A2B').box(3.5, 1.02, o * 1.1 - 0.05, 3.58, 1.12, o * 1.1 + 0.05); }
    g.color(B).box(3.72, 0.66, -1.18, 3.88, 0.92, 1.18).box(3.5, 0.72, -0.4, 3.74, 0.84, 0.4); g.color(D); for (const o of [-1, 1]) g.box(3.88, 0.7, o * 0.62 - 0.05, 3.98, 0.86, o * 0.62 + 0.05);
    // cab: leaning windscreen in two panes, doors with windows, mirrors, exhaust
    g.color(A); prof(g, [[0.85, 0.95], [2.3, 0.95], [2.3, 1.8], [2.04, 2.5], [1.92, 2.6], [0.95, 2.6], [0.85, 2.5]], -1.1, 1.1);
    g.color(GL); for (const [a, b] of [[-0.98, -0.05], [0.05, 0.98]]) g.poly([[2.302, 1.87, b], [2.302, 1.87, a], [2.085, 2.45, a], [2.085, 2.45, b]].map(([x, y, z]) => [x + 0.02, y, z]), 0, 0, 9);
    for (const o of [-1, 1]) { const z = o * 1.104, q = (p, c) => g.color(c).poly((o > 0 ? p : p.slice().reverse()).map(([x, y]) => [x, y, z]), 0, 0, 9); q([[1.08, 1.8], [2.12, 1.8], [1.9, 2.42], [1.08, 2.42]], GL); q([[1.0, 1.02], [1.03, 1.02], [1.03, 2.5], [1.0, 2.5]], B); q([[2.2, 1.02], [2.23, 1.02], [2.23, 1.8], [2.2, 1.8]], B); q([[1.1, 1.6], [1.28, 1.6], [1.28, 1.66], [1.1, 1.66]], D);
      g.color(D).bar([2.2, 1.95, o * 1.08], [2.32, 2.02, o * 1.42], 0.035).box(2.28, 1.82, o * 1.42 - 0.09, 2.33, 2.2, o * 1.42 + 0.09); }
    g.color(D).cyl(0.72, 0.85, 0.06, 0.9, 0.06, 2.75, 7).box(0.64, 1.3, 0.77, 0.8, 1.95, 0.93);
    // bed with boards and stakes
    g.color(B).box(-3.88, 1.05, -1.2, 0.55, 1.18, 1.2); g.color('#6A5B3E'); for (const o of [-1, 1]) for (const y of [1.2, 1.42]) g.box(-3.86, y, o * 1.19 - 0.03, 0.53, y + 0.19, o * 1.19 + 0.03);
    g.color(B); for (const o of [-1, 1]) for (let i = 0; i < 6; i++) g.box(-3.8 + i * 0.84, 1.1, o * 1.24 - 0.03, -3.7 + i * 0.84, 1.68, o * 1.24 + 0.03); g.box(0.5, 1.18, -1.2, 0.56, 1.75, 1.2);
    // canvas: tight over the hoops, sagging a little in between
    const arch = (k, r) => { const p = [[1.6, 1.21], [2.25, 1.2], [2.62, 1.06], [2.86, 0.72], [2.96, 0.3], [2.96, -0.3], [2.86, -0.72], [2.62, -1.06], [2.25, -1.2], [1.6, -1.21]]; return p.map(([y, z]) => [1.6 + (y - 1.6) * k, z * r]); };
    const at = []; for (let i = 0; i <= 8; i++) at.push([-3.86 + i * 0.5475, i % 2 ? arch(0.965, 0.975) : arch(1, 1)]);
    for (let i = 0; i < 8; i++) { const [x0, p] = at[i], [x1, q] = at[i + 1]; g.color(C, i % 2 ? 0.96 : 1); for (let k = 0; k < 9; k++) g.poly([[x0, ...p[k]], [x1, ...q[k]], [x1, ...q[k + 1]]], 0, 0, 9).poly([[x0, ...p[k]], [x1, ...q[k + 1]], [x0, ...p[k + 1]]], 0, 0, 9); }
    g.color(C, 0.9).poly(at[8][1].map(([y, z]) => [0.52, y, z]).reverse(), 0, 0, 9).poly(at[0][1].map(([y, z]) => [-3.86, y, z]), 0, 0, 9);
    g.color('#14181A').poly(arch(0.88, 0.8).map(([y, z]) => [-3.868, y, z]), 0, 0, 9);
    g.color('#6A5B3E').box(-3.94, 1.18, -1.17, -3.88, 1.66, 1.17); g.color(D).box(-3.92, 0.78, -1.1, -3.82, 0.92, 1.1);
    for (const o of [-1, 1]) { g.color('#A8261C'); face(g, -3.925, 0.86, o * 0.98, 0.07, true); g.color(D).box(-3.36, 0.38, o * 1.02 - 0.18, -3.32, 1.05, o * 1.02 + 0.18); }
  }
  // Lorry on the roads: white, the paint comes with the place it drives at
  // A round pipe between two points, with a flat end
  function pipe(g, a, b, r, n, r2) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1, f = d.map(q => q / l), s = Math.abs(f[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], c = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], u0 = c(f, s), ul = Math.hypot(...u0), u = u0.map(q => q / ul), v = c(f, u), at = (o, t, R) => o.map((q, i) => q + (u[i] * Math.cos(t) + v[i] * Math.sin(t)) * R), R2 = r2 === undefined ? r : r2;
    for (let k = 0; k < n; k++) { const t = k / n * 6.2832, T = (k + 1) / n * 6.2832; g.poly([at(a, t, r), at(a, T, r), at(b, T, R2), at(b, t, R2)], 0, 0, 9); }
    const ring = Array.from({ length: n }, (_, k) => k / n * 6.2832); g.poly(ring.map(t => at(b, t, R2)), 0, 0, 9).poly(ring.map(t => at(a, t, r)).reverse(), 0, 0, 9); return g;
  }
  const PAINT = '#5B6443', PAINT2 = '#4A5237', STEEL = '#2A2E2B', PANE = '#1B262C', LAMP = '#F4EFD8';
  const lights = (g, x, y, z) => { for (const o of [-1, 1]) { g.color(STEEL); prof(g, [[x - 0.12, y - 0.15], [x, y - 0.15], [x, y + 0.15], [x - 0.12, y + 0.15]], o * z - 0.16, o * z + 0.16); g.color(LAMP); face(g, x + 0.012, y, o * z, 0.11); } };
  // Heavy truck with a flat cab, for launchers and radars: nose at x = 5, eight wheels, bare bed behind the cab
  function hauler(g) {
    for (const x of [3.7, 2.3, -2.3, -3.7]) for (const o of [-1, 1]) wheel(g, x, o * 1.12, 0.56, 0.42, 12, PAINT2);
    g.color(STEEL).box(-4.9, 0.72, -0.6, 4.7, 1.02, 0.6); g.color(PAINT2); prof(g, [[-5, 1.02], [2.5, 1.02], [2.5, 1.24], [-5, 1.24]], -1.38, 1.38); g.box(-1.5, 0.5, -1.35, 1.4, 1.02, -0.62).box(-1.5, 0.5, 0.62, 1.4, 1.02, 1.35);
    g.color(PAINT); prof(g, [[2.65, 0.95], [4.95, 0.95], [5.08, 1.4], [4.98, 1.95], [4.62, 2.72], [2.65, 2.72]], -1.32, 1.32); g.color(PANE); for (const [a, b] of [[-1.18, -0.06], [0.06, 1.18]]) g.poly([[5.0, 2.0, b], [5.0, 2.0, a], [4.71, 2.62, a], [4.71, 2.62, b]], 0, 0, 9);
    for (const o of [-1, 1]) { const p = [[3.5, 1.9], [4.7, 1.9], [4.45, 2.55], [3.5, 2.55]]; g.color(PANE).poly((o > 0 ? p : p.reverse()).map(([x, y]) => [x, y, o * 1.33]), 0, 0, 9); g.color(PAINT2).box(3.38, 1.05, o * 1.33 - 0.02, 3.42, 2.6, o * 1.33 + 0.02); g.color(STEEL).box(4.85, 1.85, o * 1.55 - 0.09, 4.93, 2.4, o * 1.55 + 0.09); }
    g.color(STEEL).box(5.0, 0.62, -1.3, 5.2, 0.95, 1.3).box(5.05, 1.05, -0.7, 5.1, 1.4, 0.7); lights(g, 5.12, 1.18, 1.02);
  }
  function launcherTruck(g) {
    hauler(g); g.color(PAINT2).box(-4.6, 1.24, -0.95, -3.4, 1.75, 0.95); g.color(STEEL); for (const z of [-0.7, 0.7]) pipe(g, [0.6, 1.2, z], [-0.7, 3.4, z], 0.13, 8);
    for (const [y, z] of [[1.75, -0.62], [1.75, 0.62], [2.95, -0.62], [2.95, 0.62]]) { const a = [-4.5, y, z], b = [1.9, y + 4.2, z]; g.color('#6C7352'); pipe(g, a, b, 0.52, 12); const at = t => a.map((q, i) => q + (b[i] - q) * t); g.color(PAINT2); for (const t of [0.12, 0.38, 0.64, 0.9]) pipe(g, at(t), at(t + 0.025), 0.57, 12); g.color('#B9B08A'); pipe(g, at(0.99), at(1.012), 0.46, 12); }
    g.color(STEEL); for (const x of [-4.4, 1.6]) for (const o of [-1, 1]) { g.box(x - 0.1, 0.12, o * 1.62 - 0.1, x + 0.1, 1.15, o * 1.62 + 0.1).box(x - 0.3, 0, o * 1.62 - 0.3, x + 0.3, 0.12, o * 1.62 + 0.3).box(x - 0.08, 1.0, Math.min(o * 1.2, o * 1.6), x + 0.08, 1.14, Math.max(o * 1.2, o * 1.6)); }
  }
  function radarTruck(g) {
    hauler(g); g.color(PAINT); prof(g, [[-4.9, 1.24], [-1.6, 1.24], [-1.6, 3.45], [-1.8, 3.6], [-4.7, 3.6], [-4.9, 3.45]], -1.34, 1.34); g.color(PAINT2); for (const x of [-4.1, -3.2, -2.3]) for (const o of [-1, 1]) g.box(x - 0.03, 1.4, o * 1.35 - 0.02, x + 0.03, 3.4, o * 1.35 + 0.02); g.color(STEEL).box(-4.6, 2.5, 1.33, -3.7, 3.1, 1.37).box(-4.4, 3.6, -0.7, -3.4, 3.95, 0.5);
    g.color(PAINT2).box(0.6, 1.24, -0.75, 2.2, 1.7, 0.75); g.color(STEEL); pipe(g, [1.4, 1.7, 0], [1.4, 5.35, 0], 0.34, 10, 0.24); for (const z of [-0.6, 0.6]) pipe(g, [0.8, 1.7, z], [1.35, 3.6, z * 0.35], 0.07, 6);
  }
  function radarDish(g) {
    const W = 3.8, n = 8, c = z => 1.1 * (z / W) * (z / W); g.color('#7D8466'); for (let a = 0; a < n; a++) { const z0 = -W + 2 * W * a / n, z1 = -W + 2 * W * (a + 1) / n, p = [[c(z1), 0, z1], [c(z0), 0, z0], [c(z0) - 0.35, 1.2, z0], [c(z1) - 0.35, 1.2, z1]], q = p.map(([x, y, z]) => [x - 0.35 + (y > 0 ? 0 : 0.35), y + 1.2 - (y > 0 ? 0 : 0), z]); g.poly(p, 0, 0, 9).poly(p.slice().reverse(), 0, 0, 9); const t = [p[3], p[2], [c(z0) - 0.35 + 0.25, 2.4, z0], [c(z1) - 0.35 + 0.25, 2.4, z1]]; g.poly(t, 0, 0, 9).poly(t.slice().reverse(), 0, 0, 9); }
    g.color(PAINT2); for (let a = 0; a <= n; a++) { const z = -W + 2 * W * a / n; g.bar([c(z) - 0.03, 0, z], [c(z) - 0.42, 1.2, z], 0.07).bar([c(z) - 0.42, 1.2, z], [c(z) - 0.15, 2.4, z], 0.07); } for (const y of [0, 2.4]) for (let a = 0; a < n; a++) { const z0 = -W + 2 * W * a / n, z1 = -W + 2 * W * (a + 1) / n, d = y ? -0.12 : 0; g.bar([c(z0) + d, y, z0], [c(z1) + d, y, z1], 0.09); }
    g.color(STEEL).box(-0.75, 0.6, -0.5, -0.35, 1.8, 0.5).bar([-0.3, 0.2, 0], [2.5, 1.1, 0], 0.12).bar([-0.3, 2.2, 0], [2.5, 1.3, 0], 0.12); g.color('#C9CBBF').box(2.35, 0.95, -0.5, 2.7, 1.45, 0.5);
  }
  // Eight-wheeled carrier with a sloped hull; its turret with four missile tubes turns on top
  function wheeled(g) {
    for (const x of [2.75, 1.1, -1.1, -2.75]) for (const o of [-1, 1]) wheel(g, x, o * 1.24, 0.58, 0.4, 12, PAINT2);
    g.color(PAINT); prof(g, [[-3.9, 0.85], [3.1, 0.75], [4.2, 1.35], [2.7, 2.1], [-3.9, 2.1], [-4.1, 1.5]], -1.02, 1.02); for (const o of [-1, 1]) { const a = o > 0 ? 1.02 : -1.46, b = o > 0 ? 1.46 : -1.02; g.color(PAINT); prof(g, [[-4, 1.28], [3.55, 1.28], [2.75, 1.9], [-3.9, 1.9]], a, b); g.color(PAINT2).box(-2.2, 1.45, o * 1.46 - 0.03, -1.1, 1.85, o * 1.46 + 0.03).box(0.2, 1.45, o * 1.46 - 0.03, 1.2, 1.85, o * 1.46 + 0.03); g.color(PANE).box(2.72, 1.72, o * 0.62 - 0.32, 3.38, 1.98, o * 0.62 + 0.32); }
    g.color(STEEL).box(-3.6, 2.1, -0.8, -2.3, 2.22, 0.8).box(-4.16, 1.0, -0.5, -4.02, 1.9, 0.5); pipe(g, [-1.9, 1.95, 1.3], [-3.5, 1.95, 1.3], 0.1, 6); lights(g, 3.98, 1.52, 0.95); g.color('#B9A26A').box(-1.9, 2.1, -1.2, -0.95, 2.45, -0.75);
  }
  function samTurret(g) {
    g.color(PAINT2).cyl(0, 0, 1.05, 0, 1.0, 0.25, 14, 0, true); g.color(PAINT); prof(g, [[-1.2, 0.2], [1.0, 0.2], [1.25, 0.7], [0.75, 1.3], [-1.0, 1.35], [-1.4, 0.8]], -0.75, 0.75); g.color(PANE).box(1.0, 0.72, -0.28, 1.2, 1.02, 0.28); g.color(STEEL).bar([-0.7, 1.3, 0], [-0.7, 1.75, 0], 0.16);
    g.color('#7D8466').box(-0.85, 1.75, -0.95, -0.65, 2.45, 0.95); for (const o of [-1, 1]) for (const [y, z] of [[0.62, 1.05], [0.62, 1.5], [1.07, 1.05], [1.07, 1.5]]) { const a = [-1.5, y, o * z], b = [1.7, y + 0.95, o * z]; g.color('#D3D4C8'); pipe(g, a, b, 0.19, 9); g.color(STEEL); pipe(g, b, [b[0] + 0.05, b[1] + 0.015, b[2]], 0.15, 9); }
  }
  // Command van: cab in front, box with door, cooler and aerials behind
  function commandVan(g) {
    for (const x of [2.35, -1.5, -2.65]) for (const o of [-1, 1]) wheel(g, x, o * 1.08, 0.5, 0.34, 12, PAINT2); g.color(STEEL).box(-3.7, 0.7, -0.55, 3.5, 0.95, 0.55);
    g.color(PAINT); prof(g, [[1.55, 0.8], [3.6, 0.8], [3.72, 1.45], [3.45, 1.75], [3.05, 2.5], [1.55, 2.5]], -1.16, 1.16); g.color(PANE).poly([[3.46, 1.8, 1.02], [3.46, 1.8, -1.02], [3.12, 2.43, -1.02], [3.12, 2.43, 1.02]], 0, 0, 9); for (const o of [-1, 1]) { const p = [[1.95, 1.72], [3.2, 1.72], [2.92, 2.36], [1.95, 2.36]]; g.poly((o > 0 ? p : p.reverse()).map(([x, y]) => [x, y, o * 1.17]), 0, 0, 9); }
    g.color(PAINT); prof(g, [[-3.75, 0.95], [1.4, 0.95], [1.4, 3.1], [1.2, 3.25], [-3.55, 3.25], [-3.75, 3.1]], -1.28, 1.28); g.color(PAINT2); for (const x of [-2.9, -1.9, -0.9, 0.1]) for (const o of [-1, 1]) g.box(x - 0.03, 1.1, o * 1.29 - 0.02, x + 0.03, 3.05, o * 1.29 + 0.02); g.color(STEEL).box(-3.8, 1.05, -0.45, -3.74, 2.85, 0.45).box(-1.4, 3.25, -0.6, -0.2, 3.62, 0.6).box(-0.7, 2.3, 1.27, 0.0, 2.8, 1.31); pipe(g, [-3.2, 3.2, 0.9], [-3.2, 6.6, 0.9], 0.05, 5, 0.02); pipe(g, [1.0, 3.2, -0.9], [1.0, 5.4, -0.9], 0.05, 5, 0.02);
    g.color(STEEL).box(3.62, 0.5, -1.15, 3.84, 0.82, 1.15); lights(g, 3.72, 1.1, 0.85);
  }
  function tank(g) {
    for (const o of [-1, 1]) { const a = o > 0 ? 1.08 : -1.72, b = o > 0 ? 1.72 : -1.08; g.color(STEEL); prof(g, [[-2.7, 0.03], [2.5, 0.03], [3.3, 0.55], [3.3, 0.85], [2.95, 1.08], [-3.1, 1.08], [-3.4, 0.8], [-3.3, 0.45]], a, b); g.color(PAINT2); for (const x of [-2.35, -1.4, -0.45, 0.5, 1.45, 2.35]) { const c = circle(x, 0.42, 0.36, 9); prof(g, c, o > 0 ? 1.7 : -1.76, o > 0 ? 1.76 : -1.7); } g.color(PAINT); prof(g, [[-3.35, 0.82], [3.05, 0.82], [3.25, 1.1], [-3.35, 1.18]], o > 0 ? 1.1 : -1.8, o > 0 ? 1.8 : -1.1); }
    g.color(PAINT); prof(g, [[-3.35, 0.55], [2.6, 0.5], [3.45, 0.95], [2.1, 1.5], [-3.3, 1.55]], -1.1, 1.1); g.color(PAINT2).box(-3.2, 1.55, -0.95, -1.9, 1.62, 0.95); prof(g, [[-1.75, 1.5], [1.15, 1.5], [1.6, 1.8], [0.9, 2.3], [-1.3, 2.35], [-2.0, 2.0]], -1.05, 1.05); g.color(PAINT); prof(g, [[-1.5, 1.55], [0.9, 1.55], [1.2, 1.8], [0.7, 2.2], [-1.2, 2.25]], -1.35, 1.35);
    g.color(PAINT2); pipe(g, [1.3, 1.92, 0], [5.6, 2.02, 0], 0.11, 9); pipe(g, [3.3, 1.965, 0], [4.0, 1.98, 0], 0.17, 9); g.color(STEEL); pipe(g, [5.6, 2.02, 0], [5.72, 2.022, 0], 0.13, 9); g.cyl(-0.5, 0.45, 0.34, 2.28, 0.32, 2.5, 10, 0, true).box(0.1, 2.25, -0.65, 0.5, 2.48, -0.35); pipe(g, [-0.35, 2.62, 0.45], [0.75, 2.66, 0.45], 0.04, 5); pipe(g, [-1.5, 2.3, -0.8], [-1.6, 4.4, -0.8], 0.03, 4, 0.01); lights(g, 3.2, 1.2, 0.85);
  }
  // Four barrels on a turntable with legs, shield and seats
  function flakGun(g) {
    g.color(STEEL); for (const [x, z] of [[2, 2], [2, -2], [-2, 2], [-2, -2]]) { g.bar([0, 0.42, 0], [x, 0.14, z], 0.2, 0.14).box(x - 0.32, 0, z - 0.32, x + 0.32, 0.12, z + 0.32); } g.color(PAINT2).cyl(0, 0, 0.95, 0.25, 0.85, 0.75, 14, 0, true); g.color(PAINT).box(-1.3, 0.75, -0.95, 0.8, 0.98, 0.95);
    for (const o of [-1, 1]) { g.color(PAINT); prof(g, [[-0.75, 0.98], [0.55, 0.98], [0.65, 1.75], [0.2, 2.15], [-0.45, 2.05]], o * 0.98 - 0.06, o * 0.98 + 0.06); g.color(PAINT2); prof(g, [[-0.7, 1.2], [0.1, 1.2], [0.1, 1.75], [-0.7, 1.75]], o > 0 ? 1.06 : -1.5, o > 0 ? 1.5 : -1.06); g.color('#8E8255').box(-0.6, 1.75, o * 1.28 - 0.14, 0, 1.82, o * 1.28 + 0.14); const p = [[0.72, 0.95, o * 0.18], [0.72, 0.95, o * 1.45], [0.42, 2.35, o * 1.3], [0.42, 2.35, o * 0.18]]; g.color(PAINT).poly(o < 0 ? p : p.slice().reverse(), 0, 0, 9).poly(o < 0 ? p.slice().reverse() : p, 0, 0, 9); }
    g.color(STEEL); for (const z of [-0.62, -0.3, 0.3, 0.62]) { const a = [-0.5, 1.55, z], b = [4.3, 4.35, z], at = t => a.map((q, i) => q + (b[i] - q) * t); g.color('#34382F'); pipe(g, a, at(0.3), 0.13, 8); g.color(STEEL); pipe(g, at(0.3), b, 0.065, 7, 0.05); pipe(g, at(0.97), at(1.03), 0.1, 7, 0.12); }
    g.color(PAINT2).box(-1.75, 0.98, -0.75, -1.3, 1.1, -0.3).box(-1.85, 1.1, -0.75, -1.75, 1.55, -0.3).box(-1.75, 0.98, 0.3, -1.3, 1.1, 0.75).box(-1.85, 1.1, 0.3, -1.75, 1.55, 0.75);
  }
  // ---------- warships. x = ahead, y = 0 the water line ----------
  const NAVY = '#7D8A92', NAVY2 = '#6A767E', DECK = '#4E565A', SMOKE = '#2A3034';
  // Hull from sections [x, half beam at the deck, half beam at the water, height of the deck], then deck, stern, a dark band at the water and a rail
  function hullOf(g, S, C) { const NAVY = C ? C.top : '#7D8A92', NAVY2 = C ? C.stern || C.top : '#6A767E', DECK = C ? C.deck : '#4E565A', LOW = C ? C.low : '#3A2826';
    for (let i = 0; i + 1 < S.length; i++) { const [x, b, w, y] = S[i], [X, B, W, Y] = S[i + 1], f = 0.9; for (const [c, p, q, P, Q] of [[LOW, -1.5, 0, -1.5, 0], [NAVY, 0, 1, 0, 1]]) { const lo = p === 0, z0 = lo ? w : w * f, z1 = lo ? b : w, Z0 = lo ? W : W * f, Z1 = lo ? B : W, y0 = lo ? 0.35 : -1.5, y1 = lo ? y : 0.35, Y1 = lo ? Y : 0.35; g.color(c).poly([[x, y0, z0], [X, y0, Z0], [X, Y1, Z1], [x, y1, z1]], 0, 0, 9).poly([[X, y0, -Z0], [x, y0, -z0], [x, y1, -z1], [X, Y1, -Z1]], 0, 0, 9); } g.color(DECK).poly([[x, y, b], [X, Y, B], [X, Y, -B], [x, y, -b]], 0, 0, 9); }
    const [x, b, w, y] = S[0]; g.color(NAVY2).poly([[x, -1.5, -w], [x, -1.5, w], [x, y, b], [x, y, -b]], 0, 0, 9); g.color('#A9B1B5'); for (let i = 0; i + 1 < S.length; i++) { const [x, b, , y] = S[i], [X, B, , Y] = S[i + 1]; for (const s of [-1, 1]) { g.bar([x, y + 1, s * b], [X, Y + 1, s * B], 0.07).bar([x, y + 0.55, s * b], [X, Y + 0.55, s * B], 0.05); const n = Math.max(1, Math.round((X - x) / 2.6)); for (let k = 0; k < n; k++) { const t = k / n; g.bar([x + (X - x) * t, y + (Y - y) * t, s * (b + (B - b) * t)], [x + (X - x) * t, y + 1 + (Y - y) * t, s * (b + (B - b) * t)], 0.06); } } }
  }
  const house = (g, p, w, col) => { g.color(col || NAVY); prof(g, p, -w, w); };
  function bridgeWindows(g, x, y, w, n, lean) { g.color('#16222A'); for (let i = 0; i < n; i++) { const a = -w + 2 * w * (i + 0.12) / n, b = -w + 2 * w * (i + 0.88) / n; g.poly([[x, y, b], [x, y, a], [x - lean, y + 0.95, a], [x - lean, y + 0.95, b]], 0, 0, 9); } }
  function mast(g, x, y, h, r) { g.color(NAVY2); for (const [a, b] of [[-r, -r], [r, -r], [-r, r], [r, r]]) g.bar([x + a, y, b], [x + a * 0.25, y + h, b * 0.25], 0.14, 0.09); for (let i = 1; i < 5; i++) { const t = i / 5, q = r * (1 - 0.75 * t), Y = y + h * t; g.bar([x - q, Y, -q], [x + q, Y, q], 0.07).bar([x - q, Y, q], [x + q, Y, -q], 0.07); } g.color(SMOKE).box(x - 0.2, y + h * 0.72, -1.5, x + 0.25, y + h * 0.72 + 0.7, 1.5).bar([x, y + h, 0], [x, y + h + 2.6, 0], 0.08, 0.04).bar([x, y + h * 0.95, -1.4], [x, y + h * 0.95, 1.4], 0.07); }
  // Small things every ship carries
  const lifeRing = (g, x, y, z, s) => { g.color('#D2602F'); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.2832, b = (i + 1) / 8 * 6.2832; g.color(i % 2 ? '#E8E6DE' : '#D2602F').bar([x + Math.cos(a) * 0.34, y + Math.sin(a) * 0.34, z + s * 0.05], [x + Math.cos(b) * 0.34, y + Math.sin(b) * 0.34, z + s * 0.05], 0.11); } };
  const bollard = (g, x, y, z) => { for (const d of [-0.22, 0.22]) { g.color('#2A3034'); pipe(g, [x + d, y, z], [x + d, y + 0.42, z], 0.1, 8); } g.bar([x - 0.42, y + 0.05, z], [x + 0.42, y + 0.05, z], 0.14); };
  const sailor = (g, x, y, z, c) => { g.color('#27313F'); for (const d of [-0.1, 0.1]) pipe(g, [x, y, z + d], [x, y + 0.84, z + d], 0.085, 6); g.color(c).box(x - 0.13, y + 0.82, z - 0.23, x + 0.13, y + 1.42, z + 0.23); for (const d of [-0.28, 0.28]) pipe(g, [x, y + 1.36, z + d], [x + 0.12, y + 0.86, z + d * 1.15], 0.06, 6); g.color('#C08E6E').box(x - 0.09, y + 1.46, z - 0.08, x + 0.1, y + 1.7, z + 0.08); g.color(c).box(x - 0.12, y + 1.66, z - 0.11, x + 0.14, y + 1.78, z + 0.11); };
  // Rubber boat on its cradle, with the arm that lifts it out
  const dinghy = (g, x, y, z) => { g.color('#2E3438'); for (const s of [-1, 1]) { pipe(g, [x - 2, y + 0.55, z + s * 0.72], [x + 1.3, y + 0.6, z + s * 0.72], 0.27, 9); pipe(g, [x + 1.3, y + 0.6, z + s * 0.72], [x + 2.4, y + 0.85, z], 0.26, 9, 0.18); } g.color('#C8652F').box(x - 1.9, y + 0.32, z - 0.6, x + 1.4, y + 0.5, z + 0.6).box(x - 0.5, y + 0.5, z - 0.3, x + 0.2, y + 1.15, z + 0.3); g.color('#17191B').box(x - 2.35, y + 0.4, z - 0.22, x - 1.95, y + 1.2, z + 0.22); g.color('#6A767E').box(x - 1.4, y, z - 0.85, x - 1.2, y + 0.3, z + 0.85).box(x + 0.8, y, z - 0.85, x + 1, y + 0.3, z + 0.85); };
  const crane = (g, x, y, z, a, b, h) => { g.color('#8E979B'); pipe(g, [x, y, z], [x, y + h, z], 0.2, 10, 0.16); pipe(g, [x, y + h * 0.92, z], [x + a, y + h * 1.25, z + b], 0.13, 8, 0.08); g.color('#17191B').bar([x + a, y + h * 1.24, z + b], [x + a, y + h * 0.7, z + b], 0.04); };
  // Heavy machine gun behind a shield
  const mgun = (g, x, y, z, s) => { g.color('#6A767E'); pipe(g, [x, y, z], [x, y + 0.95, z], 0.09, 8); g.color('#7D8A92').box(x + 0.25, y + 0.75, z - 0.5, x + 0.31, y + 1.55, z + 0.5); g.color('#22282B').box(x - 0.35, y + 0.98, z - 0.09, x + 0.3, y + 1.16, z + 0.09); pipe(g, [x + 0.3, y + 1.08, z], [x + 1.45, y + 1.12, z], 0.035, 6); g.color('#5B6048').box(x - 0.2, y + 0.82, z + 0.1, x + 0.1, y + 1.02, z + 0.38); };
  const whip = (g, x, y, z, h) => { g.color('#C6CBCD').bar([x, y, z], [x - h * 0.06, y + h, z], 0.05, 0.02); g.color('#2A3034').box(x - 0.1, y, z - 0.1, x + 0.1, y + 0.35, z + 0.1); };
  // White number on both sides of the bow, from strokes. at(x): [y, half width] of the hull there
  const NUM = [[0, 1, 2, 3, 4, 5], [1, 2], [0, 1, 6, 4, 3], [0, 1, 6, 2, 3], [5, 6, 1, 2], [0, 5, 6, 2, 3], [0, 5, 6, 4, 2, 3], [0, 1, 2], [0, 1, 2, 3, 4, 5, 6], [0, 1, 2, 3, 5, 6]];
  const number = (g, n, x, y, w, h, at) => { const t = h * 0.17, S = [[0, h - t, w, h], [w - t, h / 2, w, h], [w - t, 0, w, h / 2], [0, 0, w, t], [0, 0, t, h / 2], [0, h / 2, t, h], [0, h / 2 - t / 2, w, h / 2 + t / 2]]; g.color('#E4E6E2'); String(n).split('').forEach((c, i, l) => { for (const s of [-1, 1]) for (const k of NUM[+c]) { const [a, b, d, e] = S[k], o = s > 0 ? i : l.length - 1 - i, q = v => s > 0 ? x + o * w * 1.35 + v : x + o * w * 1.35 + (w - v), P = (v, u) => [q(v), y + u, s * (at(q(v), y + u) + 0.05)], f = [P(a, b), P(d, b), P(d, e), P(a, e)]; g.poly(f, 0, 0, 9).poly(f.slice().reverse(), 0, 0, 9); } }); };
  const sideOfHull = S => (x, y) => { let i = 0; while (i < S.length - 2 && x > S[i + 1][0]) i++; const [a, b, w, h] = S[i], [A, B, W, H] = S[i + 1], t = clamp((x - a) / (A - a), 0, 1), top = h + (H - h) * t, u = clamp((y - 0.35) / (top - 0.35), 0, 1); return (w + (W - w) * t) * (1 - u) + (b + (B - b) * t) * u; };
  const dishOn = (g, x, y, z, r) => { g.color('#8E979B'); pipe(g, [x, y - 0.9, z], [x, y, z], 0.12, 8); g.color('#D7DAD6'); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.2832, b = (i + 1) / 12 * 6.2832, p = [[x, y, z], [x + r * 0.35, y + Math.cos(a) * r, z + Math.sin(a) * r], [x + r * 0.35, y + Math.cos(b) * r, z + Math.sin(b) * r]]; g.poly(p, 0, 0, 9).poly(p.slice().reverse(), 0, 0, 9); } g.color('#2A3034').bar([x, y, z], [x + r * 0.75, y, z], 0.05); };
  function warThings(g, S, n, k) {                             // k: 1 gunboat, 1.35 missile boat
    const at = sideOfHull(S), top = x => { let i = 0; while (i < S.length - 2 && x > S[i + 1][0]) i++; const t = clamp((x - S[i][0]) / (S[i + 1][0] - S[i][0]), 0, 1); return S[i][3] + (S[i + 1][3] - S[i][3]) * t; }, bow = S[S.length - 1][0], stern = S[0][0];
    number(g, n, bow - 11 * k, 1.35, 0.95 * k, 1.5 * k, at); for (const s of [-1, 1]) {
      for (const x of [stern + 1.6, stern + 7 * k, bow - 5.5 * k]) bollard(g, x, top(x), s * (at(x, top(x)) - 0.55)); g.color('#2A3034').box(bow - 5 * k, top(bow - 5 * k) - 1.5, s * at(bow - 5 * k, 1.6) - 0.12, bow - 4.2 * k, top(bow - 5 * k) - 0.7, s * at(bow - 4.2 * k, 1.6) + 0.2 * s); pipe(g, [bow - 4.7 * k, 2.3, s * (at(bow - 4.7 * k, 2.3) + 0.12)], [bow - 4.9 * k, 1.0, s * (at(bow - 4.9 * k, 1) + 0.16)], 0.1, 6);          // anchor
      for (let x = stern + 3; x < bow - 13 * k; x += 2.7) g.color('#20292E').box(x, 1.55, s * at(x, 1.8) - 0.05, x + 0.34, 1.89, s * at(x, 1.8) + 0.05); g.color('#2A3034').box(stern + 5, 0.55, s * at(stern + 5, 0.7) - 0.08, stern + 6.6, 1.15, s * at(stern + 6, 0.7) + 0.08);
      for (let x = stern + 2; x < bow - 8 * k; x += 9) lifeRing(g, x, top(x) + 0.62, s * (at(x, top(x)) + 0.02), s); g.color('#C9CCC8').bar([stern + 0.6, 0.62, s * at(stern + 1, 0.6)], [bow - 6 * k, 0.75, s * at(bow - 6 * k, 0.75)], 0.09); }
    g.color('#3A4246'); for (const x of [stern + 10 * k, bow - 7.2 * k]) g.box(x, top(x), -0.55, x + 1.1, top(x) + 0.22, 0.55); g.color('#8E979B').bar([bow - 0.6, S[S.length - 1][3], 0], [bow - 0.6, S[S.length - 1][3] + 2.4, 0], 0.06); g.color('#C9CCC8').bar([stern + 0.15, S[0][3], 0], [stern - 0.5, S[0][3] + 3, 0], 0.07); const f = [[stern - 0.2, S[0][3] + 1.7, 0], [stern - 0.45, S[0][3] + 2.9, 0], [stern - 2.1, S[0][3] + 2.7, 0.25], [stern - 1.9, S[0][3] + 1.5, 0.2]]; g.color('#B9C4CC').poly(f, 0, 0, 9).poly(f.slice().reverse(), 0, 0, 9);
  }
  const lifeRaft = (g, x, y, z) => { g.color('#D8D9D2'); pipe(g, [x - 0.65, y, z], [x + 0.65, y, z], 0.32, 10); g.color('#C2542E'); pipe(g, [x - 0.08, y, z], [x + 0.08, y, z], 0.335, 10); };
  // ---------- civil ships ----------
  function freighter(g, WALL) {
    const S = [[-61, 9.4, 8.2, 7.4], [-50, 10, 9.4, 7], [40, 10, 9.4, 7], [54, 8.6, 6.4, 7.6], [65, 4.8, 2.4, 9], [74, 0.2, 0.1, 10.2]], at = sideOfHull(S); hullOf(g, S, { top: '#7A2F26', low: '#4A1F1A', deck: '#6C6E69', stern: '#6A281F' }); number(g, 907, 52, 4.4, 1.7, 2.3, at);
    for (const s of [-1, 1]) { g.color('#E4E2D8'); for (let i = 0; i < 9; i++) g.box(-20 + i * 5.4, 3.4, s * 10.02 - 0.03, -17 + i * 5.4 + (i % 3) * 0.6, 5.2, s * 10.02 + 0.03); g.color('#2A2C2B').box(60, 5, s * at(60, 5.4) - 0.2, 61.4, 6.4, s * at(61, 5.4) + 0.2); for (const x of [-56, -30, 0, 30, 56]) bollard(g, x, x > 50 ? 7.8 : 7.05, s * (at(x, 7) - 0.8)); }
    // containers in stacks, ribbed, with gaps between the bays
    let k = 0; const COL = ['#8A3B2C', '#2F5468', '#A5843A', '#5D6B4D', '#9A9C9A', '#3B6E8F', '#B5562B', '#D8D6CC']; for (let x = -36; x < 44; x += 13.4) for (let z = -8.6; z < 7; z += 2.9) { const n = 1 + (k * 7 + (k >> 1) * 3) % 4; for (let i = 0; i < n; i++) { const c = COL[(k * 5 + i * 3) % COL.length]; g.color(c).box(x, 7 + i * 2.65, z, x + 12.2, 9.55 + i * 2.65, z + 2.75, WALL.steel); g.color('#2A2C2B').box(x + 12.2, 7.1 + i * 2.65, z + 1.3, x + 12.26, 9.45 + i * 2.65, z + 1.42); } k++; } g.color('#4E504C'); for (let x = -37.2; x < 46; x += 13.4) for (const z of [-9.4, 9.4]) g.box(x, 7, z - 0.25, x + 0.6, 12.5, z + 0.25);
    g.color('#E3E1D8').box(-57, 7, -9, -44, 13, 9, WALL.windows).box(-56, 13, -8.4, -44.6, 19, 8.4, WALL.windows).box(-55.4, 19, -7.6, -45.4, 21.6, 7.6); g.color('#C9C7BD').box(-57.4, 12.9, -9.6, -43.5, 13.2, 9.6).box(-56.4, 18.9, -9.4, -44.1, 19.2, 9.4).box(-55.8, 21.6, -9.8, -44.8, 21.95, 9.8); g.color('#16222A').box(-45.42, 19.9, -7.2, -45.34, 21.2, 7.2); for (const s of [-1, 1]) { g.box(-54.6, 19.9, s * 7.61 - 0.03, -46, 21.2, s * 7.61 + 0.03); }
    g.color('#D9562B'); for (const s of [-1, 1]) { pipe(g, [-54, 14.7, s * 9.6], [-48.6, 14.7, s * 9.6], 1.1, 12, 0.9); g.color('#8E8F8A').bar([-53.2, 13.2, s * 8.8], [-53.2, 16.8, s * 10], 0.2).bar([-49.4, 13.2, s * 8.8], [-49.4, 16.8, s * 10], 0.2).color('#D9562B'); }                          // lifeboats
    g.color('#1F4E6B').box(-61, 7.2, -2.6, -57.6, 25, 2.6); g.color('#E4E2D8').box(-61.05, 21, -2.65, -57.55, 22.6, 2.65); g.color('#1A1C1D').box(-60.6, 25, -2.2, -58, 25.5, 2.2); for (const z of [-1, 1]) pipe(g, [-59.3, 25.3, z], [-59.3, 27, z], 0.4, 9);
    g.color('#D8D6CC').bar([-50, 21.9, 0], [-50, 31, 0], 0.32, 0.16).bar([-50, 27, -3.4], [-50, 27, 3.4], 0.14).bar([-50, 29, -2], [-50, 29, 2], 0.1); g.color('#E9E7E0').box(-49.8, 26, -1.9, -49.3, 26.5, 1.9); g.color('#D8D6CC').bar([66, 9.2, 0], [66, 18, 0], 0.4, 0.2).bar([66, 15, -1.6], [66, 15, 1.6], 0.12); g.color('#5B5D58').box(61, 8.7, -1.6, 63.4, 9.9, 1.6); for (const s of [-1, 1]) pipe(g, [62, 9.4, s * 1.9], [62, 9.4, s * 3.1], 0.6, 10); for (const [x, z] of [[-42, 7], [48, -4], [-42.4, -6]]) sailor(g, x, x > 0 ? 7.4 : 7.05, z, '#D2602F');
  }
  function trawler(g) {
    const S = [[-12, 3.3, 2.7, 2.2], [-6, 3.5, 3.0, 2.0], [3, 3.4, 2.8, 2.3], [8, 2.6, 1.6, 2.9], [12, 1.1, 0.4, 3.6], [14.6, 0.05, 0.03, 4.2]], at = sideOfHull(S); hullOf(g, S, { top: '#2F5F7C', low: '#7A2F26', deck: '#A58F6C', stern: '#2A5570' }); number(g, 62, 8.4, 1.5, 0.62, 0.95, at); for (const s of [-1, 1]) { g.color('#E8E6DE').bar([-12, 2.25, s * 3.32], [3, 2.35, s * 3.42], 0.16).bar([3, 2.35, s * 3.42], [8, 2.95, s * 2.62], 0.16).bar([8, 2.95, s * 2.62], [14.4, 4.2, s * 0.1], 0.16); g.color('#1C1F20'); for (const x of [-9, -5, -1, 3]) pipe(g, [x, 1.0, s * (at(x, 1) + 0.2)], [x, 1.9, s * (at(x, 1.9) + 0.22)], 0.24, 8); }
    g.color('#E9E7DF'); prof(g, [[1, 2.3], [6.4, 2.6], [6.0, 5.4], [5.6, 5.7], [1, 5.7]], -1.9, 1.9); g.color('#B5452F').box(0.6, 5.7, -2.2, 6.3, 5.95, 2.2); g.color('#16222A').box(6.05, 4.15, -1.6, 6.2, 5.2, 1.6).box(1.8, 4.2, -1.94, 5.2, 5.1, -1.89).box(1.8, 4.2, 1.89, 5.2, 5.1, 1.94).box(0.95, 2.5, -0.5, 1.02, 4.5, 0.4); g.color('#E9E7DF'); for (const z of [-0.8, 0, 0.8]) g.box(6.1, 4.1, z - 0.05, 6.24, 5.25, z + 0.05); g.color('#2A2C2B'); pipe(g, [0.2, 2.3, 1.2], [0.2, 7.2, 1.2], 0.26, 9); g.color('#B5452F'); pipe(g, [0.2, 6, 1.2], [0.2, 6.5, 1.2], 0.28, 9);
    g.color('#C9C39A').bar([3.4, 5.9, 0], [3.4, 12.5, 0], 0.2, 0.1).bar([3.4, 9.6, -1.2], [3.4, 9.6, 1.2], 0.08); g.color('#E9E7E0').box(3.1, 7.2, -0.9, 3.4, 7.5, 0.9); whip(g, 5, 5.9, -1.6, 4); whip(g, 5, 5.9, 1.6, 3.4); g.color('#17191B'); for (const s of [-1, 1]) g.bar([3.4, 12, 0], [-11.6, 2.4, s * 3], 0.035).bar([3.4, 12, 0], [13.6, 4.1, 0], 0.03);
    g.color('#C2682E'); for (const s of [-1, 1]) g.bar([-10.6, 2.1, s * 2.6], [-10.6, 7.4, s * 2.1], 0.26).bar([-10.6, 4.4, s * 2.4], [-8.2, 2.1, s * 2.4], 0.16); g.bar([-10.6, 7.3, -2.3], [-10.6, 7.3, 2.3], 0.28); g.color('#2C6E5A'); pipe(g, [-8, 3.1, -1.7], [-8, 3.1, 1.7], 0.95, 14); g.color('#C9CCC8'); for (const z of [-1.8, 1.8]) pipe(g, [-8, 3.1, z - 0.08], [-8, 3.1, z + 0.08], 1.2, 14); g.color('#2C6E5A').bar([-8, 4, 0.4], [-10.6, 7, 0.3], 0.3, 0.16).bar([-8, 4, -0.5], [-10.6, 7, -0.4], 0.26, 0.14);           // gallows, drum and net
    for (let i = 0; i < 9; i++) g.color(['#D9862B', '#3F7FA6', '#E4E2D8'][i % 3]).box(-5 + (i % 3) * 1.05, 2.1 + (i > 5 ? 0.45 : 0), 1.2 + (i % 2) * 0.75, -4.1 + (i % 3) * 1.05, 2.52 + (i > 5 ? 0.45 : 0), 1.85 + (i % 2) * 0.75); g.color('#D2602F'); for (const [x, z] of [[-4.6, -2.2], [-3.9, -2.5], [-3.4, -2]]) g.cyl(x, z, 0.1, 2.1, 0.34, 2.4, 9).cyl(x, z, 0.34, 2.4, 0.08, 2.75, 9, 0, true); lifeRing(g, 2.2, 3.4, 1.95, 1); lifeRing(g, 2.2, 3.4, -1.95, -1); sailor(g, -6, 2.0, -1.6, '#D8A62B'); sailor(g, -3, 2.05, 0.6, '#D8A62B');
  }
  function yacht(g) {
    const S = [[-5.4, 1.35, 1.1, 1.05], [-2, 1.7, 1.45, 1.0], [1.6, 1.55, 1.2, 1.08], [4.2, 0.95, 0.5, 1.2], [6.6, 0.04, 0.02, 1.4]]; hullOf(g, S, { top: '#EDEBE4', low: '#27506B', deck: '#B08C5C', stern: '#EDEBE4' }); for (const s of [-1, 1]) g.color('#27506B').bar([-5.4, 0.82, s * 1.33], [1.6, 0.86, s * 1.51], 0.09).bar([1.6, 0.86, s * 1.51], [6.3, 1.18, s * 0.12], 0.08);
    g.color('#F2F0EA'); prof(g, [[-1.6, 1.0], [2.9, 1.1], [2.2, 1.62], [-1.6, 1.78]], -0.92, 0.92); g.color('#16222A'); for (const s of [-1, 1]) for (const x of [-1.1, -0.1, 0.9]) g.box(x, 1.3, s * 0.93 - 0.02, x + 0.7, 1.55, s * 0.93 + 0.02); g.box(-1.63, 1.15, -0.35, -1.58, 1.7, 0.35); g.color('#8A6A42').box(-4.8, 0.95, -1.05, -1.8, 1.3, -0.7).box(-4.8, 0.95, 0.7, -1.8, 1.3, 1.05); g.color('#C9CCCC'); for (let i = 0; i < 10; i++) { const a = i / 10 * 6.2832, b = (i + 1) / 10 * 6.2832; g.bar([-4.1, 1.75 + Math.cos(a) * 0.42, Math.sin(a) * 0.42], [-4.1, 1.75 + Math.cos(b) * 0.42, Math.sin(b) * 0.42], 0.05); } g.bar([-4.1, 0.95, 0], [-4.1, 1.75, 0], 0.1);
    g.color('#D5D8D8'); pipe(g, [0.7, 1.0, 0], [0.7, 14.6, 0], 0.1, 8, 0.06); pipe(g, [0.6, 2.35, 0], [-4.7, 2.25, 0.5], 0.07, 7); g.bar([0.7, 9, -0.9], [0.7, 9, 0.9], 0.06); g.color('#3A3E40'); for (const p of [[-5.3, 1.1, 0], [6.5, 1.4, 0], [0.4, 1.1, 1.5], [0.4, 1.1, -1.5]]) g.bar([0.7, 14.4, 0], p, 0.025);
    // sails with a belly, from strips; seams and a number
    const cloth = (A, B, C, b, c) => { const n = 7, m = 5, P = (i, j) => { const u = i / n, v = j / m, l = A.map((q, k) => q + (C[k] - q) * u), r = B.map((q, k) => q + (C[k] - q) * u), w = Math.sin(v * 3.1416) * b * (1 - u * 0.8); return l.map((q, k) => q + (r[k] - q) * v + (k === 2 ? w : 0)); }; for (let i = 0; i < n; i++) { g.color(i % 3 === 2 ? c : '#EFEDE6'); for (let j = 0; j < m; j++) { const f = [P(i, j), P(i, j + 1), P(i + 1, j + 1), P(i + 1, j)]; g.poly(f, 0, 0, 9).poly(f.slice().reverse(), 0, 0, 9); } } };
    cloth([0.58, 2.5, 0], [-4.6, 2.4, 0.5], [0.62, 14.2, 0], 0.75, '#E2E0D8'); cloth([6.2, 1.7, 0.05], [0.9, 2.1, 0.95], [0.85, 12.6, 0], 0.65, '#E2E0D8'); g.color('#A8261C'); pipe(g, [6.45, 1.5, 0], [0.8, 13.6, 0], 0.05, 6); for (const s of [-1, 1]) { g.color('#C9CCCC'); for (const x of [-5, -3, -1, 1.2, 3.4]) g.bar([x, 1.05, s * (sideOfHull(S)(x, 1) - 0.06)], [x, 1.6, s * (sideOfHull(S)(x, 1) - 0.06)], 0.035); } sailor(g, -4.6, 0.95, 0.1, '#D2602F'); sailor(g, -2.6, 0.95, -0.55, '#3F6FA8');
  }
  function gunboat(g) {
    hullOf(g, [[-21, 3.3, 3.0, 2.3], [-12, 3.9, 3.5, 2.3], [2, 4.0, 3.4, 2.6], [11, 3.3, 2.2, 3.1], [17, 1.8, 0.8, 3.6], [21.5, 0.05, 0.03, 4.1]]); house(g, [[-6, 2.4], [6.2, 2.5], [6.2, 4.6], [5.6, 4.9], [-6, 4.9]], 2.7); house(g, [[-1.5, 4.9], [5.2, 4.9], [4.4, 7.0], [4.1, 7.2], [-1.5, 7.2]], 2.2, NAVY2); bridgeWindows(g, 4.94, 5.75, 2.0, 5, 0.36); for (const s of [-1, 1]) { g.color('#16222A').box(0.2, 5.8, s * 2.21 - 0.02, 3.8, 6.65, s * 2.21 + 0.02).box(-4.6, 3.3, s * 2.71 - 0.02, -4.0, 3.9, s * 2.71 + 0.02).box(-2.2, 3.3, s * 2.71 - 0.02, -1.6, 3.9, s * 2.71 + 0.02); lifeRaft(g, -4.6, 5.25, s * 2.1); }
    mast(g, -0.4, 7.2, 5.2, 0.9); g.color('#E3E6E4').cyl(2.6, 0, 0.75, 7.2, 0.75, 7.8, 14).cyl(2.6, 0, 0.75, 7.8, 0.2, 8.4, 14, 0, true); g.color(SMOKE).box(-9.6, 2.4, -1.3, -7.0, 5.2, 1.3); g.color('#15181A').box(-9.3, 5.2, -1.0, -7.3, 5.35, 1.0); g.color(NAVY2).cyl(12.2, 0, 1.7, 2.9, 1.7, 3.5, 16, 0, true).cyl(-13.6, 0, 1.6, 2.2, 1.6, 2.8, 16, 0, true); g.color('#8E979B').bar([18, 3.7, 0], [18.8, 4.6, 0], 0.16).box(16.6, 3.6, -0.5, 17.4, 4.1, 0.5); g.color('#C9A227').box(-20.6, 2.3, -1.4, -19.2, 2.8, -0.6);
    warThings(g, [[-21, 3.3, 3.0, 2.3], [-12, 3.9, 3.5, 2.3], [2, 4.0, 3.4, 2.6], [11, 3.3, 2.2, 3.1], [17, 1.8, 0.8, 3.6], [21.5, 0.05, 0.03, 4.1]], 341, 1); dinghy(g, -17.6, 2.35, 1.5); crane(g, -15.6, 2.3, -2.4, -1.6, 2.4, 2.6); for (const s of [-1, 1]) { mgun(g, 3.6, 4.9, s * 2.45, s); whip(g, -5.6, 4.9, s * 2.4, 6.5); g.color(NAVY2).box(-1.5, 7.2, s * 2.15 - 0.03, 4, 7.28, s * 2.15 + 0.03); g.color('#A9B1B5'); for (let i = 0; i < 7; i++) g.bar([-5.8 + i * 0.75, 4.9, s * 2.68], [-5.8 + i * 0.75, 5.8, s * 2.68], 0.045); g.bar([-5.8, 5.8, s * 2.68], [-1.3, 5.8, s * 2.68], 0.05); g.color('#2A3034').box(-3.4, 2.7, s * 2.71 - 0.03, -2.7, 4.5, s * 2.71 + 0.03); g.color('#8E979B').box(4.6, 7.2, s * 1.6 - 0.25, 5.0, 7.7, s * 1.6 + 0.25); for (let i = 0; i < 6; i++) g.color('#3A4246').box(-3.2 + (i % 3) * 0.42, 5, s * (1.05 + 0.4 * (i > 2)) - 0.15, -2.9 + (i % 3) * 0.42, 5.75, s * (1.05 + 0.4 * (i > 2)) + 0.15); }
    dishOn(g, 0.9, 8.4, 0, 0.62); for (let i = 0; i < 8; i++) g.color('#A9B1B5').bar([-6.05, 2.7 + i * 0.29, -0.3], [-6.05, 2.7 + i * 0.29, 0.3], 0.05); sailor(g, -11.2, 2.35, 1.9, '#4E6C8C'); sailor(g, 8.9, 3.0, -1.5, '#4E6C8C'); sailor(g, -4.9, 4.9, 0.4, '#D2602F');
  }
  function missileboat(g) {
    hullOf(g, [[-29, 4.0, 3.7, 2.8], [-16, 4.8, 4.3, 2.8], [4, 5.0, 4.3, 3.2], [15, 4.2, 2.9, 3.8], [23, 2.3, 1.0, 4.4], [29.5, 0.05, 0.03, 5.1]]); house(g, [[-7, 3.0], [11.5, 3.3], [11.0, 6.0], [10.2, 6.3], [-7, 6.3]], 3.7); house(g, [[0.5, 6.3], [9.6, 6.3], [8.5, 8.8], [8.1, 9.0], [0.5, 9.0]], 3.0, NAVY2); bridgeWindows(g, 9.23, 7.3, 2.8, 7, 0.42); for (const s of [-1, 1]) { g.color('#16222A').box(2.2, 7.4, s * 3.01 - 0.02, 7.6, 8.3, s * 3.01 + 0.02); for (let i = 0; i < 5; i++) g.color('#16222A').box(-5.6 + i * 3.1, 4.4, s * 3.71 - 0.02, -5.0 + i * 3.1, 5.0, s * 3.71 + 0.02); lifeRaft(g, -5.4, 6.7, s * 2.9); lifeRaft(g, -3.6, 6.7, s * 2.9); g.color(NAVY2).box(-3, 6.3, s * 3.6 - 0.05, 0.4, 7.2, s * 3.6 + 0.05); }
    mast(g, 2.4, 9.0, 7.4, 1.25); g.color('#E3E6E4').cyl(6.6, 0, 1.15, 9.0, 1.2, 10.0, 16).cyl(6.6, 0, 1.2, 10.0, 0.3, 10.9, 16, 0, true); g.color(SMOKE).box(-12.6, 2.9, -1.7, -8.4, 6.8, 1.7); g.color('#15181A').box(-12.2, 6.8, -1.3, -8.8, 7.0, 1.3); g.color(NAVY2).cyl(18, 0, 1.9, 3.9, 1.9, 4.5, 18, 0, true).cyl(-19, 0, 2.6, 2.7, 2.6, 3.3, 18, 0, true);
    for (const s of [-1, 1]) for (const x of [-4.6, -2.2]) { const a = [x, 6.9, s * 0.4], b = [x, 8.6, s * 3.6]; g.color('#89949A'); pipe(g, a, b, 0.55, 12); g.color(SMOKE); pipe(g, [b[0], b[1] - 0.02, b[2] - s * 0.02], [b[0], b[1] + 0.03, b[2] + s * 0.06], 0.46, 12); g.color(NAVY2); pipe(g, [x, 6.3, s * 1.6], [x, 7.5, s * 1.9], 0.14, 6); }                       // big missiles against ships, across the deck
    warThings(g, [[-29, 4.0, 3.7, 2.8], [-16, 4.8, 4.3, 2.8], [4, 5.0, 4.3, 3.2], [15, 4.2, 2.9, 3.8], [23, 2.3, 1.0, 4.4], [29.5, 0.05, 0.03, 5.1]], 78, 1.35); dinghy(g, -14.8, 2.95, 3.1); crane(g, -16.8, 2.8, -3.3, 2.4, 2.2, 3); for (const s of [-1, 1]) { mgun(g, 9.6, 6.3, s * 3.3, s); whip(g, -6.4, 6.3, s * 3.4, 8.5); whip(g, 1, 9, s * 2.7, 6); g.color('#2A3034').box(-6.9, 3.4, s * 3.71 - 0.03, -6.1, 5.3, s * 3.71 + 0.03); g.color('#A9B1B5'); for (let i = 0; i < 12; i++) g.bar([0.7 + i * 0.72, 9, s * 2.98], [0.7 + i * 0.72, 9.9, s * 2.98], 0.045); g.bar([0.7, 9.9, s * 2.98], [8.6, 9.9, s * 2.98], 0.05); for (let i = 0; i < 8; i++) g.color('#3A4246').box(-1 + (i % 4) * 0.45, 6.35, s * (1.9 + 0.45 * (i > 3)) - 0.17, -0.65 + (i % 4) * 0.45, 7.2, s * (1.9 + 0.45 * (i > 3)) + 0.17); g.color('#8E979B').box(8.2, 9, s * 2.2 - 0.3, 8.7, 9.6, s * 2.2 + 0.3); }
    dishOn(g, 4.2, 10.6, 0, 0.95); g.color('#D7DAD6').cyl(-5.8, 0, 0.7, 6.3, 0.7, 7.1, 14).cyl(-5.8, 0, 0.7, 7.1, 0.15, 7.7, 14, 0, true); for (let i = 0; i < 11; i++) g.color('#A9B1B5').bar([-7.06, 3.2 + i * 0.29, -0.35], [-7.06, 3.2 + i * 0.29, 0.35], 0.05); sailor(g, -21.6, 2.8, 2.9, '#4E6C8C'); sailor(g, 13.6, 3.7, 2.2, '#4E6C8C'); sailor(g, -1.2, 9.0, -0.6, '#D2602F'); sailor(g, -13, 2.85, -3.4, '#C9A93A');
    g.color('#8E979B').bar([25, 4.7, 0], [26, 5.8, 0], 0.18).box(23, 4.5, -0.6, 24, 5.1, 0.6); g.color('#D9DBD5').box(-27.5, 2.82, -0.12, -22.5, 2.86, 0.12); for (let i = 0; i < 14; i++) { const t = i / 14 * 6.2832; g.box(-25 + Math.cos(t) * 2.4 - 0.2, 2.82, Math.sin(t) * 2.4 - 0.2, -25 + Math.cos(t) * 2.4 + 0.2, 2.86, Math.sin(t) * 2.4 + 0.2); }
  }
  function navgun(g) { g.color(NAVY2).cyl(0, 0, 1.35, 0, 1.3, 0.3, 16, 0, true); g.color(NAVY); prof(g, [[-1.7, 0.3], [1.3, 0.3], [1.75, 0.8], [1.15, 1.9], [0.7, 2.15], [-1.3, 2.15], [-1.75, 1.6]], -1.05, 1.05); g.color(SMOKE).box(-0.9, 2.15, -0.35, -0.2, 2.35, 0.35); prof(g, [[1.2, 0.95], [1.72, 0.85], [1.35, 1.65], [1.15, 1.75]], -0.3, 0.3); g.color('#3A4246'); pipe(g, [1.1, 1.3, 0], [2.6, 1.85, 0], 0.16, 10); g.color(SMOKE); pipe(g, [2.6, 1.85, 0], [5.3, 2.84, 0], 0.085, 9, 0.07); pipe(g, [5.2, 2.8, 0], [5.6, 2.95, 0], 0.12, 9); }
  function navsam(g) { g.color(NAVY2).cyl(0, 0, 1.9, 0, 1.7, 0.7, 18, 0, true); g.color(NAVY); prof(g, [[-1.2, 0.7], [1.0, 0.7], [0.7, 2.1], [-0.9, 2.1]], -0.5, 0.5); for (const s of [-1, 1]) { for (const [y, z] of [[1.3, 1.05], [1.3, 1.85], [2.1, 1.05], [2.1, 1.85]]) { const a = [-2.2, y, s * z], b = [2.3, y + 1.9, s * z]; g.color('#8D989E'); pipe(g, a, b, 0.36, 10); g.color('#C8B45A'); pipe(g, b, [b[0] + 0.05, b[1] + 0.02, b[2]], 0.29, 10); g.color(SMOKE); pipe(g, [a[0] + 1.6, a[1] + 0.675, a[2]], [a[0] + 1.75, a[1] + 0.74, a[2]], 0.39, 10); } g.color(NAVY2).bar([0, 1.5, s * 0.4], [0, 2.0, s * 1.4], 0.4); } g.color('#D7DAD6').cyl(-0.1, 0, 0.55, 2.1, 0.5, 2.6, 12).cyl(-0.1, 0, 0.5, 2.6, 0.1, 3.1, 12, 0, true); }
  function sedan(g) {
    for (const x of [1.35, -1.35]) for (const o of [-1, 1]) { g.color('#1A1C1D'); prof(g, circle(x, 0.33, 0.33, 8), o * 0.84 - 0.1, o * 0.84 + 0.1); g.color('#9EA3A5'); prof(g, circle(x, 0.33, 0.17, 6), o * 0.945 - 0.01, o * 0.945 + 0.01); }
    g.color('#FFFFFF'); prof(g, [[-2.2, 0.32], [2.15, 0.32], [2.28, 0.55], [2.12, 0.78], [0.95, 0.93], [-2.1, 0.96], [-2.26, 0.7]], -0.9, 0.9); g.color('#242C31'); prof(g, [[-1.75, 0.94], [1.05, 0.9], [0.4, 1.4], [-1.15, 1.42]], -0.78, 0.78); g.color('#FFFFFF'); prof(g, [[-1.2, 1.4], [0.42, 1.38], [0.3, 1.46], [-1.05, 1.48]], -0.76, 0.76);
    for (const o of [-1, 1]) { g.color(LAMP).box(2.17, 0.56, o * 0.66 - 0.15, 2.24, 0.7, o * 0.66 + 0.15); g.color('#A8261C').box(-2.25, 0.68, o * 0.66 - 0.16, -2.19, 0.82, o * 0.66 + 0.16); }
  }
  function lorry(g) {
    for (const x of [3.7, -3.2, -4.4]) for (const o of [-1, 1]) wheel(g, x, o * 1.02, 0.48, 0.32, 9, '#8A9296');
    g.color('#23272A').box(-5.9, 0.65, -0.45, 4.6, 0.92, 0.45).box(-2.3, 0.45, -1.15, 1.9, 0.9, 1.15);
    g.color('#FFFFFF').box(-6, 0.95, -1.25, 2.6, 3.7, 1.25); g.color('#B9C0C3'); for (const x of [-6.01, 2.52]) g.box(x, 0.95, -1.27, x + 0.09, 3.72, 1.27); g.box(-6, 0.95, -1.27, 2.6, 1.07, 1.27).box(-6.03, 1.05, -0.03, -6, 3.6, 0.03);
    g.color('#E6EAEB'); prof(g, [[2.85, 0.6], [4.95, 0.6], [5.02, 1.5], [4.75, 2.75], [4.5, 2.95], [2.85, 2.95]], -1.2, 1.2); prof(g, [[2.85, 2.95], [4.3, 2.95], [3.1, 3.6], [2.85, 3.6]], -1.05, 1.05);
    g.color('#1B262C').poly([[5.02, 1.6, 1.08], [5.02, 1.6, -1.08], [4.79, 2.68, -1.08], [4.79, 2.68, 1.08]], 0, 0, 9);
    for (const o of [-1, 1]) { const p = [[3.55, 1.65], [4.78, 1.65], [4.6, 2.55], [3.55, 2.55]]; g.poly((o > 0 ? p : p.reverse()).map(([x, y]) => [x, y, o * 1.205]), 0, 0, 9); }
    g.color('#23272A').box(4.96, 0.95, -0.8, 5.02, 1.35, 0.8).box(4.9, 0.45, -1.2, 5.08, 0.72, 1.2); for (const o of [-1, 1]) { g.color('#F4EFD8').box(5.03, 0.76, o * 0.95 - 0.16, 5.07, 0.93, o * 0.95 + 0.16); g.color('#A8261C').box(-6.05, 0.7, o * 1.0 - 0.14, -6, 0.86, o * 1.0 + 0.14); g.color('#23272A').box(4.78, 1.75, o * 1.4 - 0.08, 4.86, 2.35, o * 1.4 + 0.08); }
  }
  // A fighter on its wheels, x = nose, 15 m long: rounded body with canopy, intakes and exhaust, swept wing, tail, fin, legs, missiles under the wing
  function parkedJet(g) {
    const tube = (rows, col) => { for (let k = 0; k + 1 < rows.length; k++) { const n = 12, ring = ([x, w, b, t]) => { const a = []; for (let i = 0; i < n; i++) { const q = i / n * 6.2832, c = Math.cos(q), s = Math.sin(q), e = v => Math.sign(v) * Math.pow(Math.abs(v), 0.8); a.push([x, (t + b) / 2 + e(s) * (t - b) / 2, e(c) * w]); } return a; }, A = ring(rows[k]), B = ring(rows[k + 1]); g.color(typeof col === 'function' ? col(k) : col); for (let i = 0; i < n; i++) { const j = (i + 1) % n; g.poly([A[i], B[i], B[j], A[j]].reverse(), 0, 0, 0); } } };
    const slab = (p, y0, y1, col) => { const up = p.map(([x, z]) => [x, y1, z]), lo = p.map(([x, z]) => [x, y0, z]), flip = p.reduce((a, [x, z], i) => { const [X, Z] = p[(i + 1) % p.length]; return a + x * Z - X * z; }, 0) > 0; g.color(col).poly(flip ? up.slice().reverse() : up, 0, 0, 0).poly(flip ? lo : lo.slice().reverse(), 0, 0, 0); for (let i = 0; i < p.length; i++) { const j = (i + 1) % p.length, q = [lo[i], lo[j], up[j], up[i]]; g.poly(flip ? q.reverse() : q, 0, 0, 0); } };
    const G1 = '#8E979D', G2 = '#7D868C', G3 = '#596166', DK = '#23292C';
    // nose with a dark tip and probe, slim body, spine behind the canopy
    tube([[8.3, 0.02, 2.25, 2.29], [7.5, 0.2, 2.07, 2.47], [6.4, 0.38, 1.9, 2.68], [5.0, 0.5, 1.8, 2.84], [3.2, 0.56, 1.76, 2.92], [0.5, 0.62, 1.74, 2.95], [-2.5, 0.7, 1.74, 2.92], [-5.2, 0.62, 1.8, 2.78], [-6.4, 0.5, 1.9, 2.66]], k => k < 2 ? G3 : G1); g.color(DK).bar([8.25, 2.27, 0], [9.0, 2.27, 0], 0.05, 0.02);
    tube([[5.35, 0.03, 2.8, 2.84], [4.8, 0.27, 2.72, 3.12], [4.0, 0.37, 2.74, 3.42], [3.1, 0.37, 2.8, 3.46], [2.2, 0.27, 2.84, 3.22]], '#1D2A33'); tube([[2.45, 0.26, 2.8, 3.26], [1.2, 0.24, 2.8, 3.14], [-1.5, 0.16, 2.8, 3.02]], G1); g.color(G2); for (const x of [4.72, 3.0]) pipe(g, [x, 2.86, -0.36], [x, 2.86, 0.36], 0.035, 5);
    const fin = (p, z, lean, t, col) => { for (const o of [-1, 1]) { const q = p.map(([x, y]) => [x, y, z + (y - p[0][1]) * lean + o * t]); g.color(col); g.poly(o > 0 ? q : q.slice().reverse(), 0, 0, 0); } p.forEach(([x, y], i) => { const [X, Y] = p[(i + 1) % p.length], a = z + (y - p[0][1]) * lean, b = z + (Y - p[0][1]) * lean; g.poly([[x, y, a + t], [x, y, a - t], [X, Y, b - t], [X, Y, b + t]], 0, 0, 0); }); };
    for (const s of [-1, 1]) {
      // boxed intake with a black mouth, engine and nozzle
      const a = Math.min(s * 0.55, s * 1.22), b = Math.max(s * 0.55, s * 1.22); g.color(G2); prof(g, [[-3.4, 1.62], [1.7, 1.55], [2.35, 2.42], [-3.4, 2.62]], a, b); g.color('#0E1112'); { const p = [[1.72, 1.62, s * 0.62], [1.72, 1.62, s * 1.16], [2.3, 2.38, s * 1.16], [2.3, 2.38, s * 0.62]].map(([x, y, z]) => [x + 0.03, y, z]); g.poly(s > 0 ? p.slice().reverse() : p, 0, 0, 9); }
      tube([[-3.2, 0.42, 1.64, 2.6], [-5.6, 0.42, 1.7, 2.58], [-6.6, 0.36, 1.78, 2.5]].map(([x, w, lo, hi]) => [x, w, lo, hi]).map(q => q), G2); g.color(DK); pipe(g, [-6.2, 2.14, s * 0.46], [-7.5, 2.14, s * 0.46], 0.4, 12, 0.31); g.color('#0B0D0E'); pipe(g, [-7.49, 2.14, s * 0.46], [-7.53, 2.14, s * 0.46], 0.25, 10);
      // wing with a root that runs along the nose, tailplane, leaning fin
      slab([[5.0, s * 0.5], [2.2, s * 1.15], [1.1, s * 1.25], [-0.5, s * 4.7], [-2.1, s * 4.8], [-3.5, s * 1.1], [-3.5, s * 0.5]], 2.42, 2.52, G1); slab([[-2.65, s * 1.2], [-2.05, s * 3.2], [-2.35, s * 3.25], [-3.2, s * 1.2]], 2.53, 2.535, G3); slab([[-4.9, s * 0.8], [-6.5, s * 2.75], [-7.5, s * 2.75], [-7.0, s * 0.8]], 2.16, 2.24, G2);
      fin([[-3.3, 2.5], [-6.3, 2.5], [-6.9, 5.0], [-5.6, 5.0]], s * 0.72, s * 0.3, 0.05, G2); fin([[-5.42, 4.55], [-6.79, 4.55], [-6.9, 5.0], [-5.6, 5.0]], s * (0.72 + 2.05 * 0.3), s * 0.3, 0.056, s > 0 ? '#A23A30' : '#A23A30');
      g.color('#D9DBD6'); pipe(g, [1.35, 2.5, s * 4.86], [-1.75, 2.5, s * 4.86], 0.075, 7); g.color(G3).box(-1.4, 2.12, s * 2.75 - 0.05, 0.1, 2.44, s * 2.75 + 0.05); g.color('#D9DBD6'); pipe(g, [1.1, 2.02, s * 2.75], [-2.3, 2.02, s * 2.75], 0.1, 8); g.color('#8C9290'); pipe(g, [1.1, 2.02, s * 2.75], [1.45, 2.02, s * 2.75], 0.1, 8, 0.02);
      for (const x of [-2.05]) slab([[x + 0.25, s * 2.42], [x - 0.2, s * 2.42], [x - 0.2, s * 3.08], [x + 0.25, s * 3.08]], 2.01, 2.03, '#C4C7C2');
      g.color('#C9CCCC').bar([-0.9, 1.75, s * 0.8], [-1.15, 0.42, s * 1.3], 0.15, 0.11).bar([-0.2, 1.7, s * 0.85], [-1.05, 0.75, s * 1.18], 0.07); wheel(g, -1.15, s * 1.42, 0.38, 0.24, 12, '#C9CCCC'); slab([[-0.3, s * 1.24], [-0.3, s * 1.28], [-1.5, s * 1.28], [-1.5, s * 1.24]], 1.0, 1.62, G1);
    }
    g.color('#C9CCCC').bar([4.3, 1.85, 0], [4.45, 0.35, 0], 0.13, 0.1).bar([5.2, 1.85, 0], [4.45, 0.9, 0], 0.06); wheel(g, 4.45, 0.11, 0.27, 0.14, 10, '#C9CCCC'); wheel(g, 4.45, -0.11, 0.27, 0.14, 10, '#C9CCCC'); g.color('#C9A227'); for (const s of [-1, 1]) g.box(-1.5, 0, s * 1.42 - 0.16, -1.32, 0.16, s * 1.42 + 0.16).box(-0.98, 0, s * 1.42 - 0.16, -0.8, 0.16, s * 1.42 + 0.16);
  }
  function toGeometry(o) {
    const g = new THREE.BufferGeometry(), b = (n, a, s, norm) => g.setAttribute(n, new THREE.BufferAttribute(a, s, norm));
    b('position', o.P, 3); b('normal', o.N, 4, true); b('color', o.K, 4, true); b('aT', o.T, 3); b('aF', o.F, 4);
    g.setIndex(new THREE.BufferAttribute(o.I, 1)); sphere(g, o);
    return g;
  }
  function sphere(g, o) { const c = new V3((o.lo[0] + o.hi[0]) / 2, (o.lo[1] + o.hi[1]) / 2, (o.lo[2] + o.hi[2]) / 2); g.boundingSphere = new THREE.Sphere(c, Math.hypot(o.hi[0] - c.x, o.hi[1] - c.y, o.hi[2] - c.z) + 1); }
  function makeMovers(M, WALL, q) {
    const all = models(M, WALL); all.car[0] = all.lorry[0] = q.most; all.junk[0] = q.junk;
    for (const k in all) {
      const [cap, make] = all[k], g = new M.Shape(); g.far = 255; make(g);
      const o = g.out(); if (/^(man|parked|truck|lorry|car|carrier|launcher|van|armour|gun|turret)/.test(k)) for (let i = 2; i < o.T.length; i += 3) o.T[i] = 9;       // 9: painted metal and cloth, no bricks or plaster
      const mesh = new THREE.InstancedMesh(toGeometry(o), st.stuff, cap); mesh.frustumCulled = false; mesh.count = 0; mesh.visible = false; mesh.receiveShadow = true;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.setColorAt(0, col.setRGB(1, 1, 1)); mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      st.group.add(mesh); st.movers[k] = { mesh, cap, n: 0, M: mesh.instanceMatrix.array, C: mesh.instanceColor.array };
    }
    { const g = new THREE.PlaneGeometry(1, 2, 28, 8).rotateX(-Math.PI / 2).translate(0.5, 0, 0), mesh = new THREE.InstancedMesh(g, wakeMaterial(), 96); mesh.frustumCulled = false; mesh.count = 0; mesh.visible = false; mesh.renderOrder = 1;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.setColorAt(0, col.setRGB(1, 1, 1)); mesh.instanceColor.setUsage(THREE.DynamicDrawUsage); st.group.add(mesh); st.movers.wake = { mesh, cap: 96, n: 0, M: mesh.instanceMatrix.array, C: mesh.instanceColor.array }; }
    const disc = new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), mesh = new THREE.InstancedMesh(disc, scarMaterial(), 64); mesh.frustumCulled = false; mesh.count = 0; mesh.visible = false; mesh.renderOrder = 1; st.group.add(mesh); st.scars = mesh;
  }
  // World place and heading (along +x turned by rot as in the plans), size, tint
  function put(m, x, y, z, rot, sx, sy, sz, r, g, b) {
    if (m.n >= m.cap) return;
    const o = m.n++ * 16, A = m.M, c = Math.cos(rot), s = Math.sin(rot), k = o / 16 * 3;
    A[o] = c * sx; A[o + 1] = 0; A[o + 2] = s * sx; A[o + 3] = 0; A[o + 4] = 0; A[o + 5] = sy; A[o + 6] = 0; A[o + 7] = 0; A[o + 8] = -s * sz; A[o + 9] = 0; A[o + 10] = c * sz; A[o + 11] = 0; A[o + 12] = x - FS.origin.x; A[o + 13] = y; A[o + 14] = z - FS.origin.z; A[o + 15] = 1;
    m.C[k] = r; m.C[k + 1] = g; m.C[k + 2] = b;
  }
  function putMatrix(m, r, g, b) { if (m.n >= m.cap) return; mt.toArray(m.M, m.n * 16); const k = m.n++ * 3; m.C[k] = r; m.C[k + 1] = g; m.C[k + 2] = b; }

  // ---------- streaming ----------
  function startWorker() {
    try {
      const src = `'use strict';(${workerCode})(${FS.coreFn},${meshCode},${jobCode},${buffersOf});`; st.url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
      const w = new Worker(st.url), own = st; st.worker = w; st.born = performance.now(); st.frames = 0;
      w.onmessage = e => { if (own !== st) return; if (e.data.hello) { st.alive = true; return; } st.busy--; st.inbox.push(e.data); };
      w.onerror = e => { if (e.preventDefault) e.preventDefault(); if (own === st) noWorker(e.message || 'blocked'); };
      w.postMessage({ seed: st.world.seed, WALL: Object.assign({}, FS.surfaces.WALL), small: st.q.small });
    } catch (e) { noWorker(e.message); }
  }
  function noWorker(why) {
    if (!st.worker && st.run) return;
    console.warn('Ground: no worker, building on the main thread:', why);
    if (st.worker) st.worker.terminate(); st.worker = null; st.busy = 0;
    for (const m of [st.plans, st.cells]) for (const [k, c] of m) if (c.wait) m.delete(k);
    for (const r of st.asks) r.sent = false;
    if (st.farms) st.world.housesInCell = st.farms;      // back to working them out here
    st.run = jobCode(FS.C, st.world, st.M, st.q.small);
  }
  function nextJob(cam) {                                // missions first, then the nearest missing plan or cell
    for (const r of st.asks) if (!r.sent) { r.sent = true; return { type: 'site', id: r.id, kind: r.kind, x: r.x, z: r.z, h: r.h, dist: r.dist, key: r.key }; }
    const S = Q(), ax = cam.x + st.vx * 6, az = cam.z + st.vz * 6, ci = Math.floor(cam.x / S), cj = Math.floor(cam.z / S), n = Math.ceil(KNOW / S); let best = null, far = 1e18;
    for (let j = cj - n; j <= cj + n; j++) for (let i = ci - n; i <= ci + n; i++) {
      const d = boxGap(i, j, cam.x, cam.z), k = keyOf(i, j); if (d > KNOW) continue;
      const e = Math.min(d, boxGap(i, j, ax, az)); let type = null;
      if (d < st.q.view && !st.cells.has(k)) type = 'cell'; else if (!st.plans.has(k)) type = 'plan';
      if (type && (type === 'plan' ? e + 2500 : e) < far) { far = type === 'plan' ? e + 2500 : e; best = { type, i, j }; }
    }
    if (best) (best.type === 'plan' ? st.plans : st.cells).set(keyOf(best.i, best.j), { wait: true, i: best.i, j: best.j });
    else st.full = true;
    return best;
  }
  function boxGap(i, j, x, z) { const S = Q(), dx = Math.max(i * S - x, 0, x - (i + 1) * S), dz = Math.max(j * S - z, 0, z - (j + 1) * S); return Math.sqrt(dx * dx + dz * dz); }

  function install(d) {
    if (d.type === 'site') { const r = st.asks.find(a => a.id === d.id); st.asks = st.asks.filter(a => a !== r); if (r) { r.ready = true; if (d.site) { r.site = addSite(d.site, true); if (d.site.parts.length) loose(d.site); } } return; }
    const k = keyOf(d.i, d.j);
    if (d.type === 'plan') {
      for (const r of d.roads) { r.cut = false; st.roads.set(r.id, r); }
      if (d.site) addSite(d.site, false);
      d.roads = d.own; st.plans.set(k, d); st.near = 0; return;
    }
    const c = d, S = Q(); c.x0 = d.i * S; c.z0 = d.j * S; c.meshes = []; c.hp = null; c.gone = st.gone.get(k) || null;
    if (d.solid) { c.mesh = hang(c, toGeometry(d.solid), st.stuff, 0); c.mesh.castShadow = false; c.mesh.receiveShadow = true; }
    if (d.road) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(d.road.P, 3)); g.setAttribute('aY', new THREE.BufferAttribute(d.road.Y, 4)); g.setAttribute('aR', new THREE.BufferAttribute(d.road.R, 4)); g.setIndex(new THREE.BufferAttribute(d.road.I, 1)); sphere(g, d.road);
      c.lane = hang(c, g, st.roadMat, 1); c.lane.receiveShadow = true;
    }
    d.solid = d.road = null; st.cells.set(k, c);
    if (c.gone) for (const p of c.gone) hidePart(c, p);
    c.bit = st.bits.get(k) || null; if (c.bit) for (const [p, e] of c.bit) { blank(c, p); FS.rubble.show(e, true); }
    for (let q = 0; q < 16; q++) scarHouses(c, q);
    st.lampsOld = true;
  }
  function hang(c, geo, mat, order) {
    const m = new THREE.Mesh(geo, mat); m.matrixAutoUpdate = false; m.renderOrder = order; m.position.set(c.x0 - FS.origin.x, 0, c.z0 - FS.origin.z); m.updateMatrix(); st.group.add(m); c.meshes.push(m); return m;
  }
  function dropCell(c) { if (c.bit) for (const e of c.bit.values()) FS.rubble.show(e, false); if (c.meshes) for (const m of c.meshes) { m.geometry.dispose(); st.group.remove(m); } st.lampsOld = true; }
  function loose(site) {                                 // walls of a mission's own site: a mesh of its own, outside the cells
    const g = new st.M.Shape(), i = Math.floor(site.x / Q()), j = Math.floor(site.z / Q()), c = { i, j, x0: i * Q(), z0: j * Q(), meshes: [], extra: true };
    for (const p of site.parts) { const kind = FS.C.PART[p[7]]; g.far = kind[3]; g.place(p[0] - c.x0, p[2], p[1] - c.z0, p[3]); st.M.MAKE[kind[0]](g, p[4], p[5], p[6], p[8]); }
    hang(c, toGeometry(g.out()), st.stuff, 0); st.extra.push(c);
  }

  function choose(cam) {                                 // what is near, twice a second or after something arrived
    st.near = 0.5; st.lx = cam.x; st.lz = cam.z; st.full = false;
    for (const [k, c] of st.cells) if (!c.wait) {
      c.d = boxGap(c.i, c.j, cam.x, cam.z); if (c.d > st.q.view + 1500) { dropCell(c); st.cells.delete(k); continue; }
      for (const m of c.meshes) m.visible = c.d < (m === c.lane ? st.q.road : st.q.view);
      if (c.mesh) c.mesh.castShadow = st.q.shadow && FS.fx && c.d < 500 && cam.y < 1600;
    } else if (boxGap(c.i, c.j, cam.x, cam.z) > st.q.view + 6000) st.cells.delete(k);
    if (st.plans.size > 1200) if (st.plans.size > 1200) for (const [k, p] of st.plans) if (!p.wait && boxGap(p.i, p.j, cam.x, cam.z) > 60000) st.plans.delete(k);
    st.traffic.length = 0; for (const r of st.roads.values()) if (!r.cut && r.x0 < cam.x + st.q.cars && r.x1 > cam.x - st.q.cars && r.z0 < cam.z + st.q.cars && r.z1 > cam.z - st.q.cars) st.traffic.push(r);
    for (const a of st.world.airportsNear(cam.x, cam.z, 16000, st.ports)) if (!a.ship && !st.sites.has('b' + a.id) && st.world.baseOf(a)) addSite(st.world.baseSite(a), false);
    st.around.length = st.mates.length = 0; for (const s of st.sites.values()) if (Math.abs(s.x - cam.x) < KNOW && Math.abs(s.z - cam.z) < KNOW) { if (!s.known) { if (Math.hypot(s.x - cam.x, s.z - cam.z) < NEARBY) { s.known = true; if (s.key) meet(String(s.key)); } else if (s.key && metList().has(String(s.key))) s.known = true; } (s.base === 'friend' ? st.mates : st.around).push(s); }         // mates: friendly bases, never a target
    // rubble, burnt ground: the nearest of all that was broken
    let n = 0; for (const s of st.burns) { if (n >= 64) break; if (Math.abs(s.x - cam.x) > 5000 || Math.abs(s.z - cam.z) > 5000) continue; qt.setFromUnitVectors(UP, va.set(s.nx, s.ny, s.nz)); mt.compose(vb.set(s.x - FS.origin.x, s.y, s.z - FS.origin.z), qt, vc.set(s.r, s.r, s.r)); st.scars.setMatrixAt(n++, mt); }
    st.scars.count = n; st.scars.visible = n > 0; st.scars.instanceMatrix.needsUpdate = true;
    const R = st.movers.rubble; R.n = 0; for (let i = st.heaps.length - 1; i >= 0; i--) { const h = st.heaps[i]; if (Math.abs(h.x - cam.x) < 4500 && Math.abs(h.z - cam.z) < 4500) put(R, h.x, h.y, h.z, h.rot, h.w, h.h, h.d, h.tone, h.tone, h.tone); }
    rescar();
  }
  function lamps(cam) {                                  // all lamps and wires of the loaded cells in two draws
    st.lampsOld = false; const L = st.lampGeo, P = L.attributes.position, A = L.attributes.aP; let n = 0; st.ox = FS.origin.x; st.oz = FS.origin.z;
    const W = st.wireGeo.attributes.position; let m = 0;
    for (const c of st.cells.values()) if (!c.wait) {
      const dx = c.x0 - st.ox, dz = c.z0 - st.oz, l = c.lamps, w = c.wires;
      for (let k = 0; k < l.length && n < P.count; k += 4) { P.array[n * 3] = l[k] + dx; P.array[n * 3 + 1] = l[k + 1]; P.array[n * 3 + 2] = l[k + 2] + dz; A.array[n * 2] = l[k + 3]; A.array[n * 2 + 1] = (k * 0.618) % 1; n++; }
      for (let k = 0; k + 2 < w.length && m < W.count; k += 3) { W.array[m * 3] = w[k] + dx; W.array[m * 3 + 1] = w[k + 1]; W.array[m * 3 + 2] = w[k + 2] + dz; m++; }
    }
    L.setDrawRange(0, n); st.wireGeo.setDrawRange(0, m - m % 2);
    for (const [a, k] of [[P, n * 3], [A, n * 2], [W, m * 3]]) { a.clearUpdateRanges(); a.addUpdateRange(0, k); a.needsUpdate = true; }
  }

  // Which enemy bases you have destroyed stays, also after closing the page; one list per world
  // What the player has flown close to, kept per world: bases and anti-air sites are unknown before
  const NEARBY = 4000; let met = null; const metKey = () => 'flight-sim-met:' + FS.worldName;
  function metList() { if (!met) { met = new Set(); try { const a = JSON.parse(localStorage.getItem(metKey()) || '[]'); if (Array.isArray(a)) for (const v of a.slice(0, 2000)) if (typeof v === 'string') met.add(v); } catch (e) { /* none */ } } return met; }
  function meet(key) { const l = metList(); if (!key || l.has(key)) return; l.add(key); try { localStorage.setItem(metKey(), JSON.stringify([...l])); } catch (e) { /* private mode */ } }
  const warKey = () => 'flight-sim-war:' + FS.worldName; let war = null, front = null;      // front: the career has its own list of fallen bases, never saved here
  function warList() { if (front) return front; if (!war) { war = []; try { const a = JSON.parse(localStorage.getItem(warKey()) || '[]'); if (Array.isArray(a)) war = a.filter(v => typeof v === 'string').slice(0, 500); } catch (e) { /* none */ } } return war; }
  function keepWar(id) { const l = warList(); if (!l.includes(id)) l.push(id); if (front) return; try { localStorage.setItem(warKey(), JSON.stringify(l)); } catch (e) { /* private mode */ } }
  function ruin(s) { if (s.base !== 'enemy' || !warList().includes(s.port.id)) return; s.fallen = true; for (const u of s.units) { u.alive = false; u.hp = 0; } s.left = 0; }
  // ---------- anti-air sites and other targets ----------
  function addSite(d, asked) {
    let s = st.sites.get(d.key);
    if (s) return s;
    s = { key: d.key, kind: d.kind, name: d.name || FS.C.SITE[d.kind].name, base: d.base || null, port: d.port || null, fallen: false, x: d.x, z: d.z, y: d.y, r: d.r, range: FS.C.SITE[d.kind].range, asked, known: asked, units: [], road: d.road || null, aware: 0, seen: false, look: Math.random(), wait: 0, guide: 0, left: 0 };
    for (const u of d.units) { const U = FS.C.UNIT[u.k]; s.units.push({ ground: true, site: s, k: u.k, name: U.name, p: new V3(u.x, u.y + U.h * 0.5, u.z), v: new V3(), y: u.y, rot: u.rot, aim: u.rot, hp: U.hp, full: U.hp, reach: U.r, h: U.h, fuel: !!U.fuel, alive: true, s: u.s || 0, wait: rnd(0, 2), shots: 0, heat: 0, burst: 0 }); }
    s.left = s.units.length; ruin(s); st.sites.set(d.key, s); st.near = 0;
    return s;
  }
  function drive(s, dt) {                                // a column on its road
    const R = s.road; let gap = 1e9;
    for (const u of s.units) {
      if (!u.alive) { u.v.set(0, 0, 0); gap = Math.min(gap, u.s); continue; }
      const speed = u.s + 14 > gap && u.s < gap ? 0 : 9; u.s = Math.min(u.s + speed * dt, (R.n - 2) * 16);
      const k = clamp(Math.floor(u.s / 16), 0, R.n - 2), f = u.s / 16 - k, dx = R.x[k + 1] - R.x[k], dz = R.z[k + 1] - R.z[k]; u.y = R.y[k] + (R.y[k + 1] - R.y[k]) * f; u.p.set(R.x[k] + dx * f, u.y + u.h * 0.5, R.z[k] + dz * f); u.rot = u.aim = Math.atan2(dz, dx); u.v.set(dx, 0, dz).multiplyScalar(speed / 16);
    }
    s.x = s.units[0].p.x; s.z = s.units[0].p.z;
  }

  // ---------- breaking things ----------
  // hp: for a house-sized piece. fall: crumble | topple | burst | shatter. junk: pieces, fire: how likely it burns, tint of the pieces
  const MATTER = {
    brick: { hp: 9, fall: 'crumble', junk: 12, fire: 0.45, tint: [0.42, 0.3, 0.24] }, concrete: { hp: 15, fall: 'crumble', junk: 16, fire: 0.5, tint: [0.42, 0.4, 0.37] }, steel: { hp: 8, fall: 'crumble', junk: 12, fire: 0.5, tint: [0.36, 0.38, 0.39] },
    wood: { hp: 5, fall: 'crumble', junk: 12, fire: 0.95, tint: [0.3, 0.17, 0.11] }, fuel: { hp: 4, fall: 'burst', junk: 10, fire: 1, tint: [0.4, 0.4, 0.38] }, tall: { hp: 10, fall: 'topple', junk: 10, fire: 0.3, tint: [0.5, 0.45, 0.42] },
    lattice: { hp: 6, fall: 'topple', junk: 4, fire: 0, tint: [0.35, 0.37, 0.37] }, light: { hp: 2.5, fall: 'shatter', junk: 9, fire: 0.1, tint: [0.35, 0.42, 0.45] }, garden: { hp: 2.5, fall: 'topple', junk: 2, fire: 0.25, tint: [0.1, 0.13, 0.05] }, car: { hp: 6, fall: 'burst', junk: 4, fire: 1, tint: [0.2, 0.2, 0.21] },
    bunker: { hp: 34, fall: 'crumble', junk: 14, fire: 0.6, tint: [0.38, 0.37, 0.33] }, earth: { hp: 60, fall: 'shatter', junk: 6, fire: 0, tint: [0.25, 0.2, 0.13] }, bridge: { hp: 40, fall: 'shatter', junk: 10, fire: 0, tint: [0.38, 0.37, 0.35] }, part: { hp: 4, fall: 'shatter', junk: 6, fire: 0, tint: [0.7, 0.71, 0.71] },
  };
  const OLD = ['house', 'barn', 'silo'];                 // the farms of core.js, by kind
  // What was found at a point; one object, used again and again. type 0 nothing, 1 part, 2 old house, 3 tree
  const at = { type: 0, c: null, k: 0, q: 0, a: null, x: 0, z: 0, y: 0, rot: 0, w: 0, d: 0, h: 0, matter: 'brick', why: '' };
  const cellAt = (x, z) => { const S = Q(), c = st.cells.get(keyOf(Math.floor(x / S), Math.floor(z / S))); return c && !c.wait ? c : null; };
  function box(x, z, X, Z, rot, w, d, r) { const c = Math.cos(rot), s = Math.sin(rot), dx = x - X, dz = z - Z, a = Math.max(0, Math.abs(dx * c + dz * s) - w / 2), b = Math.max(0, Math.abs(dz * c - dx * s) - d / 2); return a * a + b * b <= r * r; }
  function setPart(c, k) {
    const P = c.parts, o = k * 9, kind = FS.C.PART[P[o + 7]];
    at.type = 1; at.c = c; at.k = k; at.x = P[o] + c.x0; at.z = P[o + 1] + c.z0; at.y = P[o + 2]; at.rot = P[o + 3]; at.w = P[o + 4]; at.d = P[o + 5]; at.h = P[o + 6]; at.matter = kind[1]; at.why = kind[2];
    return at;
  }
  function setHouse(c, q, k) {
    const h = c.houses[q], o = k * 6, S = FS.C.HOUSE[h[o + 4]], kind = OLD[h[o + 4]], s = h[o + 5], part = FS.C.PART[FS.C.KIND[kind]];
    at.type = 2; at.c = c; at.q = q; at.k = k; at.a = h; at.x = c.x0 + (q & 3) * 1024 + h[o]; at.z = c.z0 + (q >> 2) * 1024 + h[o + 1]; at.y = h[o + 2]; at.rot = h[o + 3]; at.w = S.w * s; at.d = S.d * s; at.h = S.h * s; at.matter = part[1]; at.why = part[2];
    return at;
  }
  function setTree(tc, k) { const T = tc.trees, o = k * 4, kind = Math.floor(T[o + 3]), s = (T[o + 3] - kind) * 10; at.type = 3; at.c = tc; at.k = k; at.x = tc.x + T[o]; at.z = tc.z + T[o + 1]; at.y = T[o + 2]; at.rot = 0; at.w = at.d = FS.C.TREE_R[kind] * s; at.h = FS.C.TREE_H[kind] * s; at.matter = 'wood'; at.why = 'a tree'; return at; }
  const treeCell = (x, z) => FS.terrain && FS.terrain.cell ? FS.terrain.cell(Math.floor(x / 1024), Math.floor(z / 1024)) : null;
  function treeIndex(tc) {                               // trees by squares of 32 m, made when a cell is first shot at
    if (tc.find) return tc.find;
    const T = tc.trees, n = T.length / 4, start = new Uint32Array(1025), list = new Uint32Array(n), sq = i => Math.min(31, T[i * 4 + 1] >> 5) * 32 + Math.min(31, T[i * 4] >> 5);
    for (let i = 0; i < n; i++) start[sq(i) + 1]++; for (let i = 0; i < 1024; i++) start[i + 1] += start[i]; const to = start.slice(); for (let i = 0; i < n; i++) list[to[sq(i)]++] = i;
    return tc.find = { start, list };
  }
  // The thing whose box (grown by r) holds this point, or null. trees: ask for trees as well
  function probe(x, y, z, r, trees) {
    if (st) for (const q of st.cars) if (Math.abs(q.x - x) < (q.big ? 5 : 2.4) + r && Math.abs(q.z - z) < (q.big ? 5 : 2.4) + r && y > q.y - 1 && y < q.y + (q.big ? 3.7 : 1.6) + r) { at.type = 5; at.c = null; at.k = 0; at.a = q; at.x = q.x; at.z = q.z; at.y = q.y; at.rot = 0; at.w = at.d = q.big ? 9 : 4; at.h = q.big ? 3.7 : 1.6; at.matter = 'car'; at.why = q.big ? 'a lorry' : 'a car'; return at; }
    if (st && y < 24) for (const f of st.fleet) if (Math.abs(f.x - x) < 80 && Math.abs(f.z - z) < 80 && y < f.K.h * (f.K.h < 15 ? 0.6 : 1) + r && box(x, z, f.x, f.z, f.rot, f.K.l, f.K.b, r)) return setShip(f);
    const c = st && cellAt(x, z);
    if (c) {
      const b = Math.min(31, Math.floor((z - c.z0) / 128)) * 32 + Math.min(31, Math.floor((x - c.x0) / 128)), P = c.parts;
      for (let e = c.start[b]; e < c.start[b + 1]; e++) {
        const k = c.list[e], o = k * 9; if (y > P[o + 2] + P[o + 6] + r || y < P[o + 2] - r || c.hp && c.hp[k] <= 0) continue;
        if (box(x, z, P[o] + c.x0, P[o + 1] + c.z0, P[o + 3], P[o + 4], P[o + 5], r)) { const e = c.bit && c.bit.get(k); if (e && !FS.rubble.solid(e, x, y, z, r)) continue; return setPart(c, k); }
      }
      const q = Math.min(3, Math.floor((x - c.x0) / 1024)) + 4 * Math.min(3, Math.floor((z - c.z0) / 1024)), h = c.houses[q], X = x - c.x0 - (q & 3) * 1024, Z = z - c.z0 - (q >> 2) * 1024;
      for (let k = 0; k < h.length; k += 6) { if (h[k + 5] <= 0 || Math.abs(h[k] - X) > 16 + r || Math.abs(h[k + 1] - Z) > 16 + r) continue; const S = FS.C.HOUSE[h[k + 4]], s = h[k + 5]; if (y < h[k + 2] + S.h * s + r && box(X, Z, h[k], h[k + 1], h[k + 3], S.w * s, S.d * s, r)) return setHouse(c, q, k / 6); }
    }
    const tc = trees && treeCell(x, z); if (!tc) return null;
    const F = treeIndex(tc), T = tc.trees, X = x - tc.x, Z = z - tc.z, a0 = Math.max(0, (X - 3) >> 5), a1 = Math.min(31, (X + 3) >> 5), b0 = Math.max(0, (Z - 3) >> 5), b1 = Math.min(31, (Z + 3) >> 5);
    for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) for (let e = F.start[b * 32 + a]; e < F.start[b * 32 + a + 1]; e++) {
      const k = F.list[e], o = k * 4, kind = Math.floor(T[o + 3]), s = (T[o + 3] - kind) * 10; if (s < 0.05 || kind === 2 || y > T[o + 2] + FS.C.TREE_H[kind] * s) continue;
      const dx = T[o] - X, dz = T[o + 1] - Z, R = FS.C.TREE_R[kind] * s * 0.7 + r; if (dx * dx + dz * dz < R * R) return setTree(tc, k);
    }
    return null;
  }
  const sizeOf = o => clamp(Math.cbrt(o.w * o.d * o.h / 560), 0.35, 7);
  function goneIn(k) { let s = st.gone.get(k); if (!s) st.gone.set(k, s = new Set()); return s; }
  function hidePart(c, k) {                              // all its corners into one point
    if (!c.hp) c.hp = new Float32Array(c.parts.length / 9).fill(NaN); c.hp[k] = 0; const e = c.bit && c.bit.get(k); if (e) { FS.rubble.shut(e); c.bit.delete(k); } blank(c, k);
  }
  function blank(c, k) {
    const g = c.mesh && c.mesh.geometry, a = c.first[k], n = c.first[k + 1] - a;
    if (g && n) { const p = g.attributes.position; p.array.fill(0, a * 3, (a + n) * 3); p.addUpdateRange(a * 3, n * 3); p.needsUpdate = true; }
    if (c.lane) for (let i = 0; i < c.decks.length; i += 2) if (c.decks[i] === k) { const I = c.lane.geometry.index; I.array.fill(0, c.decks[i + 1], c.decks[i + 1] + 6); I.addUpdateRange(c.decks[i + 1], 6); I.needsUpdate = true; }
  }
  // Farms and trees belong to terrain.js: single ones are hidden by size 0. The record puts them back for the next flight.
  function record(ix, iz) { const k = keyOf(ix, iz); let r = st.scarred.get(k); if (!r) st.scarred.set(k, r = { ix, iz, h: [], t: [], on: null }); return r; }
  function scarHouses(c, q) { const r = st.scarred.get(keyOf(c.i * 4 + (q & 3), c.j * 4 + (q >> 2))); if (!r) return; const h = c.houses[q]; for (let i = 0; i < r.h.length; i += 3) for (let k = 0; k < h.length; k += 6) if (h[k] === r.h[i] && h[k + 1] === r.h[i + 1]) h[k + 5] = 0; }
  function dirty(a, from, n) { a.addUpdateRange(from, n); a.needsUpdate = true; }
  function sizeHouse(tc, x, z, s) { for (const p of tc.parts) { const S = p.mesh.geometry.attributes.aS, I = p.mesh.geometry.attributes.aI; if (S) for (let i = 0; i < S.count; i++) if (I.array[i * 4] === x && I.array[i * 4 + 1] === z) { S.array[i] = s; dirty(S, i, 1); return; } } }
  function sizeTree(tc, k, v) { tc.trees[k * 4 + 3] = v; let from = 0; for (const p of tc.parts) { const g = p.mesh.geometry; if (g.attributes.aS) continue; const n = g.attributes.aI.count; if (k < from + n) { dirty(g.attributes.aI, (k - from) * 4 + 3, 1); break; } from += n; } FS.terrain.touch(); }
  function findTree(tc, x, z) { const F = treeIndex(tc), b = Math.min(31, z >> 5) * 32 + Math.min(31, x >> 5); for (let e = F.start[b]; e < F.start[b + 1]; e++) { const k = F.list[e]; if (tc.trees[k * 4] === x && tc.trees[k * 4 + 1] === z) return k; } return -1; }
  function rescar() {                                    // cells of terrain.js that came back: hide what was broken there
    if (!FS.terrain || !FS.terrain.cell) return;
    for (const r of st.scarred.values()) { const tc = FS.terrain.cell(r.ix, r.iz); if (!tc || r.on === tc) continue; r.on = tc; for (let i = 0; i < r.h.length; i += 3) sizeHouse(tc, r.h[i], r.h[i + 1], 0); for (let i = 0; i < r.t.length; i += 3) { const k = findTree(tc, r.t[i], r.t[i + 1]); if (k >= 0) sizeTree(tc, k, Math.floor(r.t[i + 2])); } }
  }
  function heal() {                                      // a new flight: everything stands again
    for (const r of st.scarred.values()) { const tc = FS.terrain && FS.terrain.cell && FS.terrain.cell(r.ix, r.iz); if (!tc) continue; for (let i = 0; i < r.h.length; i += 3) sizeHouse(tc, r.h[i], r.h[i + 1], r.h[i + 2]); for (let i = 0; i < r.t.length; i += 3) { const k = findTree(tc, r.t[i], r.t[i + 1]); if (k >= 0) sizeTree(tc, k, r.t[i + 2]); } }
    const S = Q(); for (const [k, c] of st.cells) if (!c.wait && (c.hp || c.houses.some((h, q) => st.scarred.has(keyOf(c.i * 4 + (q & 3), c.j * 4 + (q >> 2)))))) { dropCell(c); st.cells.delete(k); }
    st.scarred.clear(); st.gone.clear(); st.bits.clear(); st.heaps.length = st.burns.length = st.later.length = st.slow.length = 0; FS.rubble.clear(); for (const f of st.fires) f.left = 0; for (const j of st.junk) j.left = 0; for (const f of st.felled) f.on = false; for (const t of st.falling) drop(t); st.falling.length = 0;
    for (const c of st.extra) dropCell(c); st.extra.length = 0; st.asks.length = 0;
    for (const [k, s] of st.sites) { if (s.asked) { st.sites.delete(k); continue; } s.aware = 0; s.fallen = false; s.air = null; s.seen = false; s.wait = 0; s.left = s.units.length; for (const u of s.units) { u.alive = true; u.hp = u.full; u.heat = u.shots = 0; } }
    for (const r of st.roads.values()) r.cut = false; st.broken = 0; st.near = 0;
  }
  const drop = t => { st.group.remove(t.mesh); t.mesh.geometry.dispose(); };

  // Pieces, dust, fire. Colours above 1 glow by themselves (combat.js)
  function dust(x, y, z, n, size, r, g, b) { for (let i = 0; i < n; i++) FS.combat.puff(x + rnd(-size, size) * 0.5, y + rnd(0, size) * 0.5, z + rnd(-size, size) * 0.5, rnd(-5, 5), rnd(1, 7), rnd(-5, 5), rnd(1.5, 3.5), size * 0.4, size * 1.3, r, g, b, 0.55); }
  function scatter(o, tint, n, force) {
    for (let i = 0; i < n; i++) {
      const j = st.junk[st.junkAt]; st.junkAt = (st.junkAt + 1) % st.junk.length;
      j.x = o.x + rnd(-0.4, 0.4) * o.w; j.y = o.y + rnd(0.1, 0.9) * Math.min(o.h, 40); j.z = o.z + rnd(-0.4, 0.4) * o.d; j.vx = rnd(-1, 1) * force; j.vy = rnd(0.2, 1.3) * force; j.vz = rnd(-1, 1) * force; j.a = rnd(0, 6); j.b = rnd(0, 6); j.wa = rnd(-6, 6); j.wb = rnd(-6, 6);
      const s = clamp(Math.cbrt(o.w * o.d * o.h) * 0.12, 0.35, 4); j.sx = s * rnd(0.5, 1.6); j.sy = s * rnd(0.25, 0.8); j.sz = s * rnd(0.4, 1.2); j.left = rnd(5, 9); j.y0 = NaN; const t = rnd(0.6, 1.2); j.r = tint[0] * t; j.g = tint[1] * t; j.bl = tint[2] * t;
    }
  }
  function burn(x, y, z, size, secs) { let f = st.fires[0]; for (const e of st.fires) { if (e.left <= 0) { f = e; break; } if (e.left < f.left) f = e; } f.x = x; f.y = y; f.z = z; f.size = size; f.left = secs; f.t = 0; }
  function scorch(x, z, r) { st.world.ground(x, z, gnd); if (gnd.water) return; st.burns.unshift({ x, y: gnd.h + 0.08, z, r, nx: gnd.nx, ny: gnd.ny, nz: gnd.nz }); if (st.burns.length > 200) st.burns.pop(); st.near = Math.min(st.near, 0.05); }
  function heap(o, tone) { st.heaps.push({ x: o.x, y: o.y, z: o.z, rot: o.rot, w: Math.min(o.w, 60) * 1.05, d: Math.min(o.d, 60) * 1.05, h: clamp(o.h * 0.22, 0.6, 7), tone }); if (st.heaps.length > 500) st.heaps.shift(); st.near = Math.min(st.near, 0.05); }
  // The triangles of one part, round its foot
  function pieceOf(c, k, o) {
    if (!c.mesh) return null;
    const g = c.mesh.geometry, a = c.first[k], n = c.first[k + 1] - a, I = g.index.array; if (!n) return null;
    const cut = (name, s) => g.attributes[name].array.slice(a * s, (a + n) * s), P = cut('position', 3); for (let i = 0; i < n * 3; i += 3) { P[i] += c.x0 - o.x; P[i + 1] -= o.y; P[i + 2] += c.z0 - o.z; }
    const idx = []; let lo = 0, hi = I.length / 3; while (lo < hi) { const m = (lo + hi) >> 1; if (I[m * 3] < a) lo = m + 1; else hi = m; } for (let i = lo * 3; i < I.length && I[i] < a + n; i++) idx.push(I[i] - a);
    return { P, N: cut('normal', 4), K: cut('color', 4), T: cut('aT', 3), F: cut('aF', 4), I: new Uint16Array(idx), lo: [-o.h, -o.h, -o.h], hi: [o.h, o.h, o.h] };
  }
  // The farms are drawn by terrain.js: a plain house of the same size stands in for them
  function farmPiece(o) {
    const g = new st.M.Shape(), w = o.w / 2, d = o.d / 2, e = o.h * 0.62; g.place(0, 0, 0, o.rot); g.color(o.matter === 'steel' ? '#9AA0A2' : o.matter === 'wood' ? '#7A3B2C' : '#CFC6B4').box(-w, -0.3, -d, w, e, d);
    g.color('#6E4236').poly([[-w, e, d], [w, e, d], [w, o.h, 0], [-w, o.h, 0]]).poly([[w, e, -d], [-w, e, -d], [-w, o.h, 0], [w, o.h, 0]]); g.color('#BDB4A2').poly([[w, e, d], [w, e, -d], [w, o.h, 0]]).poly([[-w, e, -d], [-w, e, d], [-w, o.h, 0]]); return g.out();
  }
  function topple(c, k, o, dx, dz) {                     // the corners of this one part become a mesh of their own that tips over its foot
    const piece = pieceOf(c, k, o); if (!piece) return;
    const mesh = new THREE.Mesh(toGeometry(piece), st.stuff); mesh.receiveShadow = true; st.group.add(mesh);
    const l = Math.hypot(dx, dz) || 1; st.falling.push({ mesh, x: o.x, y: o.y + 0.5, z: o.z, ax: dz / l, az: -dx / l, dx: dx / l, dz: dz / l, h: o.h, w: 0.12, t: 0.02, done: false, piece: o.matter === 'tall' ? piece : null }); if (st.falling.length > 14) drop(st.falling.shift());
  }

  // Takes away strength; at zero the thing breaks. o: what probe() gave
  let bang = null;                                         // the explosion that is doing its work right now
  function hurt(o, dmg, dx, dz) {
    if (o.type === 5) { o.a.hp = (o.a.hp === undefined ? 1.5 : o.a.hp) - dmg; if (o.a.hp > 0) return false; wreckCar(o.a); return true; }
    if (o.type === 4) { const f = o.a; f.s.hp = (f.s.hp === undefined ? f.K.hp : f.s.hp) - dmg; if (f.s.hp > 0 && !(bang && bang.total && dmg > bang.dmg * 0.4)) return false; sink(f); return true; }
    const M = MATTER[o.matter], full = M.hp * sizeOf(o);
    if (o.type === 1) { const c = o.c; if (!c.hp) c.hp = new Float32Array(c.parts.length / 9).fill(NaN); const h = c.hp[o.k]; if (h <= 0) return false; const sure = bang && bang.total && dmg > bang.dmg * 0.5, part = sure ? 0 : bang ? chip(o, dmg, M) : -1,      // a missile or bomb that hits brings down a building of any size
      left = part === 0 ? 0 : (h === h ? h : full) - (part > 0 ? dmg * 0.75 : bang ? dmg * 1.6 : dmg); c.hp[o.k] = Math.max(left, 0); if (left > 0) return false; }
    else {                                               // farms and trees remember damage in a small table
      const k = o.x * 7 + o.z * 100003, left = (st.worn.has(k) ? st.worn.get(k) : o.type === 3 ? 2 : full) - dmg; if (left > 0) { if (st.worn.size > 300) st.worn.clear(); st.worn.set(k, left); return false; } st.worn.delete(k);
    }
    breakIt(o, dx || rnd(-1, 1), dz || rnd(-1, 1)); return true;
  }
  // An explosion or a crash breaks a larger building only where it hit. Returns the share that still stands, -1 when this thing breaks as a whole
  function chip(o, dmg, M) {
    if (M.fall !== 'crumble' || o.h < 6 || o.w * o.d * o.h < 700) return -1; const c = o.c, k = keyOf(c.i, c.j); let e = c.bit && c.bit.get(o.k);
    if (!e) { e = FS.rubble.open(o, pieceOf(c, o.k, o)); if (!e) return -1; if (!c.bit) { c.bit = st.bits.get(k) || new Map(); st.bits.set(k, c.bit); } }
    const was = e.left.length, left = FS.rubble.bite(e, bang, clamp(bang.r * 0.58 * Math.sqrt(bang.dmg / (M.hp * 5)), 2.5, 80)); if (left === 0) { c.bit.set(o.k, e); return 0; } if (e.left.length === was) { if (!e.mesh) FS.rubble.shut(e); return 1; }
    if (!c.bit.has(o.k)) { c.bit.set(o.k, e); blank(c, o.k); } return left;
  }
  function breakIt(o, dx, dz) {
    let fell = false; const M = MATTER[o.matter], s = sizeOf(o), x = o.x, y = o.y, z = o.z; if (o.type !== 3 && o.matter !== 'part') { st.broken++; }
    if (o.type === 3) {                                  // a tree: falls away from the blow
      const T = o.c.trees, v = T[o.k * 4 + 3], r = record(Math.round(o.c.x / 1024), Math.round(o.c.z / 1024)); r.t.push(T[o.k * 4], T[o.k * 4 + 1], v); r.on = o.c; sizeTree(o.c, o.k, Math.floor(v)); st.trees++;
      const f = st.felled[st.felledAt]; st.felledAt = (st.felledAt + 1) % st.felled.length; const l = Math.hypot(dx, dz) || 1; f.on = true; f.x = x; f.y = y; f.z = z; f.h = o.h; f.ax = dz / l; f.az = -dx / l; f.dx = dx / l; f.dz = dz / l; f.t = 0.05; f.w = 0.5; f.done = false; f.burnt = Math.random() < 0.4; dust(x, y + o.h * 0.5, z, 2, 3, 0.16, 0.2, 0.1); return;
    }
    if (o.type === 1) {
      const c = o.c, k = o.k, kind = FS.C.KIND, me = c.parts[k * 9 + 7]; if (me === kind.hall || me === kind.bunker || me === kind.tank) for (const s of st.around) if (s.base && Math.abs(s.x - x) < 2500 && Math.abs(s.z - z) < 2500) for (const u of s.units) if (u.alive && (u.k === 'shelter' || u.k === 'hq' || u.k === 'tanks') && Math.hypot(u.p.x - x, u.p.z - z) < 4) later(0.02, u.p.x, u.p.y, u.p.z, 3, 500); if (M.fall === 'topple') topple(c, k, o, dx, dz); else if (M.fall === 'crumble') { const e = c.bit && c.bit.get(k); if (e) { c.bit.delete(k); fell = FS.rubble.fell(e, bang, dx, dz); } else fell = FS.rubble.collapse(o, pieceOf(c, k, o), bang, dx, dz); }
      goneIn(keyOf(c.i, c.j)).add(k); hidePart(c, k);
      if (me === kind.turbine && c.parts[(k + 1) * 9 + 7] === kind.blades) { c.hp[k + 1] = 0; goneIn(keyOf(c.i, c.j)).add(k + 1); scatter({ x, y: y + o.h, z, w: 40, d: 4, h: 8 }, [0.7, 0.71, 0.71], 6, 7); }
      if (me === kind.deck) { for (const r of st.traffic) if (x > r.x0 - 20 && x < r.x1 + 20 && z > r.z0 - 20 && z < r.z1 + 20) for (let i = 0; i < r.n; i++) if (Math.abs(r.x[i] - x) < 12 && Math.abs(r.z[i] - z) < 12) r.cut = true; st.near = 0; }
    } else {
      if (M.fall === 'crumble') fell = FS.rubble.collapse(o, farmPiece(o), bang, dx, dz);
      const h = o.a, r = record(o.c.i * 4 + (o.q & 3), o.c.j * 4 + (o.q >> 2)), k = o.k * 6, tc = FS.terrain && FS.terrain.cell && FS.terrain.cell(r.ix, r.iz); r.h.push(h[k], h[k + 1], h[k + 5]); h[k + 5] = 0; if (tc) { r.on = r.on || tc; sizeHouse(tc, h[k], h[k + 1], 0); }
    }
    const big = Math.min(s, 3.5), grey = 0.34;
    scatter(o, M.tint, Math.round(M.junk * (0.6 + 0.3 * big) * (fell ? 0.5 : 1)), M.fall === 'burst' ? 13 : 5 + big * 2); dust(x, y + Math.min(o.h * 0.3, 20), z, Math.round(4 + 3 * big), 5 + 5 * big, grey, grey * 0.94, grey * 0.86);
    if (M.fall === 'crumble') { if (fell) st.slow.push({ t: 1.6, o: Object.assign({}, o, { a: null, c: null, h: o.h * 0.35 }) }); else heap(o, 0.8); } else if (M.fall === 'burst') heap(o, 0.25);
    if (M.fall === 'burst') { va.set(x, y + o.h * 0.4, z); FS.combat.boom(va, 0.7 + 0.75 * s); scorch(x, z, 5 + 7 * s); later(0.18, x, y + 2, z, 12 + 13 * s, 16 + 20 * s); }
    if (Math.random() < M.fire) burn(x, y + Math.min(o.h * 0.15, 3), z, clamp(1 + s, 1.2, 5), rnd(40, 90));
  }
  function later(t, x, y, z, r, dmg) { if (st.later.length < 40) st.later.push({ t, x, y, z, r, dmg }); }
  // Everything within r of a point; the nearer the worse. Works through the squares it touches.
  function blast(x, y, z, r, dmg, total) { if (!st) return; const was = bang; bang = { x, y, z, r, dmg, total }; bangAt(x, y, z, r, dmg); bang = was; }
  function bangAt(x, y, z, r, dmg) {
    for (const s of st.around) if (Math.abs(s.x - x) < 700 && Math.abs(s.z - z) < 700) for (const u of s.units) if (u.alive) { const d = Math.hypot(u.p.x - x, u.p.y - y, u.p.z - z) - u.reach * 0.6; if (d < r) hitUnit(u, bang && bang.total && d < r * 0.5 ? 1e5 : dmg * (1 - Math.max(0, d) / r)); }
    for (const q of st.cars.slice()) if (Math.hypot(q.x - x, q.y - y, q.z - z) < r * 0.8) wreckCar(q);
    for (const f of st.fleet.slice()) if (Math.abs(f.x - x) < 90 + r && Math.abs(f.z - z) < 90 + r) { const K = f.K, d = far3(x, y, z, f.x, f.z, -1, f.rot, K.l, K.b, K.h + 1); if (d < r) hurt(setShip(f), dmg * (1 - d / r)); }
    const S = Q(); let seen = 0;
    for (let j = Math.floor((z - r) / S); j <= Math.floor((z + r) / S); j++) for (let i = Math.floor((x - r) / S); i <= Math.floor((x + r) / S); i++) {
      const c = st.cells.get(keyOf(i, j)); if (!c || c.wait) continue;
      const a0 = clamp(Math.floor((x - r - c.x0) / 128), 0, 31), a1 = clamp(Math.floor((x + r - c.x0) / 128), 0, 31), b0 = clamp(Math.floor((z - r - c.z0) / 128), 0, 31), b1 = clamp(Math.floor((z + r - c.z0) / 128), 0, 31);
      for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) for (let e = c.start[b * 32 + a]; e < c.start[b * 32 + a + 1] && seen < 60; e++) { const k = c.list[e], o = k * 9, P = c.parts; if (c.hp && c.hp[k] <= 0) continue; const d = far3(x, y, z, P[o] + c.x0, P[o + 1] + c.z0, P[o + 2], P[o + 3], P[o + 4], P[o + 5], P[o + 6]); if (d < r) { seen++; hurt(setPart(c, k), dmg * (1 - d / r), P[o] + c.x0 - x, P[o + 1] + c.z0 - z); } }
      for (let q = 0; q < 16; q++) { const X = c.x0 + (q & 3) * 1024, Z = c.z0 + (q >> 2) * 1024; if (x < X - r || z < Z - r || x > X + 1024 + r || z > Z + 1024 + r) continue; const h = c.houses[q]; for (let k = 0; k < h.length; k += 6) if (h[k + 5] > 0 && Math.abs(h[k] + X - x) < r + 14 && Math.abs(h[k + 1] + Z - z) < r + 14) { setHouse(c, q, k / 6); const d = far3(x, y, z, at.x, at.z, at.y, at.rot, at.w, at.d, at.h); if (d < r) hurt(at, dmg * (1 - d / r), at.x - x, at.z - z); } }
    }
    let felled = 0; const R = r * 0.8;                   // trees, by their own squares
    for (let j = Math.floor((z - R) / 1024); j <= Math.floor((z + R) / 1024); j++) for (let i = Math.floor((x - R) / 1024); i <= Math.floor((x + R) / 1024); i++) {
      const tc = treeCell(i * 1024 + 1, j * 1024 + 1); if (!tc) continue; const F = treeIndex(tc), X = x - tc.x, Z = z - tc.z;
      for (let b = clamp((Z - R) >> 5, 0, 31); b <= clamp((Z + R) >> 5, 0, 31); b++) for (let a = clamp((X - R) >> 5, 0, 31); a <= clamp((X + R) >> 5, 0, 31); a++) for (let e = F.start[b * 32 + a]; e < F.start[b * 32 + a + 1] && felled < 60; e++) { const k = F.list[e], T = tc.trees, o = k * 4, dx = T[o] - X, dz = T[o + 1] - Z; if (dx * dx + dz * dz < R * R && (T[o + 3] % 1) > 0.005 && T[o + 2] - y < R && y - T[o + 2] < R + 14) { felled++; hurt(setTree(tc, k), dmg, dx, dz); } }
    }
  }
  // The pressure front of a nuclear bomb has come from r0 to r1. Up to sure metres nothing stays, further out less and less. Only a few buildings
  // near the camera come down block by block; for hundreds at once it is enough that the front hides them
  function flatten(x, z, r0, r1, sure) {
    if (!st) return; const S = Q(), goes = d => d <= sure || Math.random() > (d - sure) / 700; let shows = 5; st.near = Math.min(st.near, 0.05);
    for (const s of st.sites.values()) for (const u of s.units) if (u.alive) { const d = Math.hypot(u.p.x - x, u.p.z - z); if (d >= r0 && d < r1) hitUnit(u, 1e5); }
    for (const f of st.fleet.slice()) { const d = Math.hypot(f.x - x, f.z - z); if (d >= r0 && d < r1 && goes(d)) sink(f); }
    for (let j = Math.floor((z - r1) / S); j <= Math.floor((z + r1) / S); j++) for (let i = Math.floor((x - r1) / S); i <= Math.floor((x + r1) / S); i++) {
      const c = st.cells.get(keyOf(i, j)); if (!c || c.wait) continue; const P = c.parts, gone = goneIn(keyOf(i, j)); let hits = 0;
      for (let k = 0; k < P.length / 9; k++) {
        const o = k * 9, X = P[o] + c.x0, Z = P[o + 1] + c.z0, d = Math.hypot(X - x, Z - z); if (d < r0 || d >= r1 || c.hp && c.hp[k] <= 0 || !goes(d)) continue; hits++;
        if (shows > 0 && P[o + 6] > 6 && Math.random() < 0.2) { shows--; breakIt(setPart(c, k), X - x, Z - z); continue; }
        const at = setPart(c, k); if (MATTER[at.matter].fall === 'crumble' && Math.random() < 0.5) heap(at, 0.35); gone.add(k); hidePart(c, k); st.broken++;
      }
      if (hits > 30 && c.mesh) { const p = c.mesh.geometry.attributes.position; p.clearUpdateRanges(); p.needsUpdate = true; }
      for (let q = 0; q < 16; q++) { const h = c.houses[q], X = c.x0 + (q & 3) * 1024, Z = c.z0 + (q >> 2) * 1024; for (let k = 0; k < h.length; k += 6) { if (!(h[k + 5] > 0)) continue; const d = Math.hypot(h[k] + X - x, h[k + 1] + Z - z); if (d < r0 || d >= r1 || !goes(d)) continue; const r = record(i * 4 + (q & 3), j * 4 + (q >> 2)), tc = FS.terrain && FS.terrain.cell && FS.terrain.cell(r.ix, r.iz); r.h.push(h[k], h[k + 1], h[k + 5]); h[k + 5] = 0; if (tc) { r.on = r.on || tc; sizeHouse(tc, h[k], h[k + 1], 0); } } }
    }
    for (let j = Math.floor((z - r1) / 1024); j <= Math.floor((z + r1) / 1024); j++) for (let i = Math.floor((x - r1) / 1024); i <= Math.floor((x + r1) / 1024); i++) {
      const tc = treeCell(i * 1024 + 1, j * 1024 + 1); if (!tc || !tc.trees) continue; const T = tc.trees, X = x - tc.x, Z = z - tc.z; let hits = 0, r = null;
      for (let o = 0; o < T.length; o += 4) { const dx = T[o] - X, dz = T[o + 1] - Z, d2 = dx * dx + dz * dz; if (d2 < r0 * r0 || d2 >= r1 * r1 || T[o + 3] % 1 < 0.005 || !goes(Math.sqrt(d2))) continue; r = r || record(Math.round(tc.x / 1024), Math.round(tc.z / 1024)); r.t.push(T[o], T[o + 1], T[o + 3]); r.on = tc; T[o + 3] = Math.floor(T[o + 3]); hits++; }
      if (hits) { st.trees += hits; for (const p of tc.parts) { const A = p.mesh.geometry.attributes.aI; if (A && !p.mesh.geometry.attributes.aS) { A.clearUpdateRanges(); A.needsUpdate = true; } } }
    }
    if (FS.terrain.touch) FS.terrain.touch();
  }
  function far3(x, y, z, X, Z, Y, rot, w, d, h) { const c = Math.cos(rot), s = Math.sin(rot), dx = x - X, dz = z - Z, a = Math.max(0, Math.abs(dx * c + dz * s) - w / 2), b = Math.max(0, Math.abs(dz * c - dx * s) - d / 2), e = Math.max(0, Y - y, y - Y - h); return Math.sqrt(a * a + b * b + e * e); }

  function hitUnit(u, dmg) {
    if (!u.alive) return false;
    u.hp -= dmg; if (u.hp > 0) return false;
    u.alive = false; u.site.left--; st.razed++; st.near = 0;
    va.copy(u.p); FS.combat.boom(va, u.fuel ? 2.2 : 1.1); burn(u.p.x, u.y + 1, u.p.z, u.fuel ? 4.5 : 2.2, rnd(70, 140)); scorch(u.p.x, u.p.z, u.reach * 1.8);
    scatter({ x: u.p.x, y: u.y, z: u.p.z, w: u.reach, d: u.reach, h: u.h }, [0.12, 0.12, 0.1], 7, 9); if (u.fuel) later(0.25, u.p.x, u.p.y, u.p.z, 34, 30);
    if (FS.combat.lost) FS.combat.lost(u);
    if (u.k === 'shelter' || u.k === 'hq' || u.k === 'tanks') { const was = bang; bang = { x: u.p.x + 6, y: u.y + 4, z: u.p.z, r: 30, dmg: 400 }; bangAt(u.p.x + 6, u.y + 4, u.p.z, 16, 400); bang = was; }      // its building goes with it
    const S = u.site; if (!S.base && !S.left) { st.sitesDown++; } if (S.base === 'enemy' && !S.fallen && !S.units.some(q => q.alive && (q.k === 'shelter' || q.k === 'hq'))) { S.fallen = true; st.sitesDown++; keepWar(S.port.id); if (FS.combat.baseDown) FS.combat.baseDown(S); }
    return true;
  }

  // ---------- ground crew: a truck drives up, five people get out, walk from place to place round the plane, kneel, weld and load.
  // When the work is done they walk back to the truck, climb in at the back one after the other, and it drives off in a bend ----------
  // K.car: how far the truck has come (0..1), K.men: how far the people are out, K.leave: how far the truck has driven away
  const VEST = [[1, 0.8, 0.25], [1, 0.55, 0.3], [0.95, 0.95, 0.9], [1, 0.9, 0.45], [0.95, 0.65, 0.45]];
  // The way back of the truck: ahead past the wing, off the runway, along its edge, into the nearest hangar. Where nothing is built it drives off the field
  function sendOff(K) {
    const W = st.world, c = Math.cos(K.a), s = Math.sin(K.a), u = -K.L * 0.2, v = K.B + 6, x = K.x + u * c - v * s, z = K.z + u * s + v * c, a = W.airportInCell(Math.floor(K.x / FS.C.CELL), Math.floor(K.z / FS.C.CELL)), way = K.way = { x, z, a: K.a, v: 0, to: [], t: 0 };
    const ahead = K.L + 16, add = (X, Z) => way.to.push([X, Z]); add(x + c * ahead, z + s * ahead); if (!a) { add(x + c * 400 - s * 200, z + s * 400 + c * 200); return; }
    const U = (X, Z) => (X - a.x) * a.fx + (Z - a.z) * a.fz, V = (X, Z) => (X - a.x) * a.rx + (Z - a.z) * a.rz, P = (p, q) => [a.x + a.fx * p + a.rx * q, a.z + a.fz * p + a.rz * q], homes = [], o = { x: 0, z: 0 };
    if (W.baseOf(a)) for (const q of W.baseSite(a).units) if (q.k === 'shelter' || q.k === 'hq') homes.push([q.x, q.z]); if (!homes.length) for (const b of W.layout(a).boxes) if (b.kind !== 'tower') { W.toWorld(a, b.u, b.v, o); homes.push([o.x, o.z]); }
    const at = way.to[0], pu = U(at[0], at[1]), pv = V(at[0], at[1]), best = homes.filter(h => Math.abs(V(h[0], h[1])) > a.W / 2 + 12).sort((p, q) => Math.hypot(p[0] - x, p[1] - z) - Math.hypot(q[0] - x, q[1] - z))[0], side = best ? Math.sign(V(best[0], best[1])) : Math.sign(pv) || 1, edge = side * (a.W / 2 + 11);
    const dir = Math.sign(best ? U(best[0], best[1]) - pu : c * a.fx + s * a.fz) || 1; way.to.push(P(pu + dir * 18, edge)); if (best) { const bu = U(best[0], best[1]); if (Math.abs(bu - pu) > 45) way.to.push(P(bu - dir * 14, edge)); add(best[0], best[1]); } else way.to.push(P(pu + dir * 60, side * (a.W / 2 + 260)));
  }
  // One step; true when it has arrived. It steers like a truck: slower in bends, never sideways
  function driveHome(K, dt) {
    const w = K.way; if (!w || !w.to.length) return true; w.t += dt; const [X, Z] = w.to[0], dx = X - w.x, dz = Z - w.z, d = Math.hypot(dx, dz), last = w.to.length === 1; let turn = Math.atan2(dz, dx) - w.a; turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    const want = Math.min(16, Math.abs(turn) > 0.35 ? 6 : 16, last ? 4 + d * 0.25 : 5 + d * 0.35); w.v += Math.max(-7 * dt, Math.min(2.6 * dt, want - w.v)); const most = Math.min(1.1, w.v / 7) * dt; w.a += Math.max(-most, Math.min(most, turn)); w.x += Math.cos(w.a) * w.v * dt; w.z += Math.sin(w.a) * w.v * dt;
    if (d < (last ? 3.5 : 9)) w.to.shift(); return !w.to.length || w.t > 240;
  }
  // The fuel hose: from the truck (a hatch in the deck on a carrier) over the ground to the wing
  const plug = new V3(), plugW = new V3();
  function hose(K, me, from, foot) {
    if (!me.rig || !me.rig.nearest(plug.set(K.B * 0.38, -0.2, 0.3), plugW)) plugW.set(K.B * 0.3, 0, 0.3); plugW.applyQuaternion(me.q).add(me.p);
    if (!st.hose) { st.hose = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshLambertMaterial({ color: 0x15181a })); st.hose.castShadow = true; st.hose.frustumCulled = false; st.group.add(st.hose); }
    const key = [from[0], from[1], plugW.x, plugW.y, plugW.z].map(v => v.toFixed(1)).join(); K.plug = [plugW.x, plugW.z];
    if (st.hoseKey !== key) {
      st.hoseKey = key; const X = from[0], Z = from[1], y0 = foot(X, Z), at = (t, y) => new V3((plugW.x - X) * t, y, (plugW.z - Z) * t), y1 = foot(plugW.x, plugW.z), side = (t, y, w) => { const p = at(t, y), d = Math.hypot(plugW.x - X, plugW.z - Z) || 1; p.x += -(plugW.z - Z) / d * w; p.z += (plugW.x - X) / d * w; return p; };
      const line = new THREE.CatmullRomCurve3([at(0, K.deck ? 0 : 1.3), side(0.12, 0.35, 0.2), side(0.3, 0.06, 0.9), side(0.6, 0.06 + (y1 - y0) * 0.6, -0.7), side(0.9, (y1 - y0) + 0.25, 0.1), at(1, plugW.y - y0)]);
      st.hose.geometry.dispose(); st.hose.geometry = new THREE.TubeGeometry(line, 40, 0.055, 7, false); st.hoseAt = [X, y0, Z];
    }
    st.hose.position.set(st.hoseAt[0] - FS.origin.x, st.hoseAt[1], st.hoseAt[2] - FS.origin.z); st.hose.visible = true;
  }
  function groundCrew(cam, dt, m) {
    const K = FS.combat.crew, me = FS.combat.me; m.manA.n = m.manB.n = m.manC.n = 0; if (st.hose) st.hose.visible = false; if (!K || !me) return;
    if (K.on) {
      if (K.leave > 0 || !K.car) { K.car = K.men = K.leave = 0; }
      K.car = Math.min(1, (K.car || 0) + dt / 2.2); if (K.car >= 1) K.men = Math.min(1, (K.men || 0) + dt / 1.6);
      K.x = me.p.x; K.z = me.p.z; K.a = Math.atan2(me.f.z, me.f.x); K.B = (me.rig ? me.rig.dim.x : 12) / 2; K.L = (me.rig ? me.rig.dim.z : 15) / 2; K.at = K.t; { const a = st.world.airportInCell(Math.floor(K.x / FS.C.CELL), Math.floor(K.z / FS.C.CELL)); K.deck = !!a && !!a.ship; } if (K.deck) K.car = 1;
    } else {
      if (!K.car) return; if (K.men > 0) K.men = Math.max(0, K.men - dt / 5); else if (K.deck) K.leave = 1; else { if (!K.leave) sendOff(K); K.leave = Math.max(0.001, K.leave || 0); if (driveHome(K, dt)) K.leave = 1; }
      if (K.leave >= 1 || Math.hypot(cam.x - K.x, cam.z - K.z) > 3000) { K.car = K.men = K.leave = 0; return; }
    }
    K.out = K.men;
    const c = Math.cos(K.a), s = Math.sin(K.a), at = (u, v) => [K.x + u * c - v * s, K.z + u * s + v * c], foot = (x, z) => { st.world.ground(x, z, gnd); return Math.max(0, gnd.h); }, soft = q => q * q * (3 - 2 * q), tu = -K.L * 0.2, tv = K.B + 6;
    if (!K.deck && K.leave > 0) put(m.truck, K.way.x, foot(K.way.x, K.way.z), K.way.z, K.way.a, 1, 1, 1, 1, 1, 1);
    else if (!K.deck) { const come = soft(K.car), [x, z] = at(tu - (1 - come) * 70, tv); put(m.truck, x, foot(x, z), z, K.a, 1, 1, 1, 1, 1, 1); }       // in from behind
    if (!(K.men > 0)) return;
    const R = Math.min(K.B, 9), spots = [[K.L * 0.62, 2.1], [0.5, R * 0.62], [-K.L * 0.45, 2.4], [-K.L * 0.8, -1.6], [-0.5, -R * 0.62], [K.L * 0.35, -2.3]], bu = K.deck ? tu : tu - 4.6, bv = K.deck ? K.B + 9 : tv;       // the back of the truck; on a carrier a hatch in the deck
    const tanking = K.on && K.fuel && K.men >= 1; if (tanking) hose(K, me, at(bu + (K.deck ? 0 : 2.4), bv - (K.deck ? 0 : 1.3)), foot);
    for (let i = 0; i < 5; i++) {
      // each one starts a moment after the one before; gone = inside the truck
      const out = soft(clamp(K.men * 1.6 - i * 0.15, 0, 1)); if (out <= 0) continue;
      const t = (K.at || 0) * 0.24 + i * 1.37, n = Math.floor(t), f = t - n, A = spots[(n + i) % 6], B = spots[(n + i + 1) % 6], go = clamp((f - 0.62) / 0.38, 0, 1), side = Math.abs(A[1] - B[1]) > 3 && A[1] * B[1] < 0;
      let u = A[0] + (B[0] - A[0]) * go, v = A[1] + (B[1] - A[1]) * go, du = B[0] - A[0], dv = B[1] - A[1]; if (side && go > 0 && go < 1) u += Math.sin(go * 3.14) * (K.L * 0.75) * (A[0] + B[0] > 0 ? 1 : -1);        // round the nose or the tail, not through the plane
      const moving = out < 1; if (moving) { du = (u - bu) * (K.on ? 1 : -1); dv = (v - bv) * (K.on ? 1 : -1); u = bu + (u - bu) * out; v = bv + (v - bv) * out; }
      let [x, z] = at(u, v); const still = tanking && i === 1 && K.plug; if (still) { x = K.plug[0] + s * -0.7; z = K.plug[1] + c * 0.7; }          // this one holds the hose
      const y = foot(x, z) - (K.deck ? 2 * Math.max(0, 1 - out * 5) : 0), walk = !still && (moving || go > 0 && go < 1), q = VEST[i], face = walk ? Math.atan2(du * s + dv * c, du * c - dv * s) : Math.atan2(K.z - z, K.x - x);
      put(walk ? (Math.floor(clock * 5 + i) & 1 ? m.manA : m.manB) : i % 2 ? m.manC : m.manA, x, y, z, face, 1, 1, 1, q[0], q[1], q[2]);
      if (!walk && !tanking && i % 2 && K.on && Math.random() < dt * 14) for (let k = 0; k < 3; k++) FS.combat.puff(x + Math.cos(face) * 0.9, y + 1.3, z + Math.sin(face) * 0.9, rnd(-2, 2), rnd(0.5, 3), rnd(-2, 2), rnd(0.15, 0.4), 0.09, -0.05, 9, 7, 4, 1);      // welding sparks
    }
  }
  // ---------- ships ----------
  // By kind: length, beam, height, middle of the hull ahead of its origin, speed, strength, length of the wake, seconds until it is under
  const SHIP = [{ l: 132, b: 20, h: 20, x: 5, v: 6, hp: 260, wake: 270, time: 45, model: 'ship', name: 'Cargo ship' }, { l: 26, b: 7, h: 9, x: 1, v: 4, hp: 40, wake: 75, time: 22, model: 'trawler', name: 'Fishing boat' }, { l: 11.5, b: 3.2, h: 12, x: 0.6, v: 2.5, hp: 12, wake: 24, time: 12, model: 'sail', name: 'Sailing boat' },
    { l: 43, b: 8, h: 11, x: 0, v: 10, hp: 70, wake: 120, time: 26, model: 'gunboat', name: 'Gunboat', site: 'aaa', arms: [['gun', 12.2, 3.5, 'navgun'], ['gun', -13.6, 2.8, 'navgun']] },
    { l: 59, b: 10, h: 16, x: 0, v: 9, hp: 110, wake: 150, time: 34, model: 'missileboat', name: 'Missile boat', site: 'short', arms: [['gun', 18, 4.5, 'navgun'], ['short', -19, 3.3, 'navsam']] }];
  // Some of the fishing and cargo ships are warships: gunboat or missile boat, on the side of the nearest air base. Hostile ones are anti-air sites that move
  // (combat.js aims, locks and fires for them), friendly ones shoot at enemy planes (st.escorts)
  function enlist(c, s, n) {
    s.navy = 0; const r = FS.C.hash2f(n * 7 + 3, c.i * 31 + c.j, st.world.seed || 1); if (s.kind === 2 || r > (s.kind === 1 ? 0.7 : 0.34)) return; s.kind = r < (s.kind === 1 ? 0.38 : 0.12) ? 3 : 4; let side = null, d = 26000;
    for (const a of st.world.airportsNear(s.x, s.z, 26000, [])) { const b = a.ship ? 'friend' : st.world.baseOf(a), q = Math.hypot(a.x - s.x, a.z - s.z); if (b && q < d) { d = q; side = b; } } const h = FS.C.hash2f(n + 11, c.i * 17 + c.j * 3, 5); s.navy = st.world.solo ? 2 : side === 'friend' && d < 3500 ? 1 : h < 0.6 ? 2 : 1;
  }
  function crewShip(f, s, key, y) {                          // the site of a hostile warship goes with it
    const K = f.K, k = 'boat' + key; let q = st.sites.get(k); const co = Math.cos(f.rot), si = Math.sin(f.rot);
    if (!q) { q = addSite({ key: k, kind: K.site, name: K.name, x: f.x, z: f.z, y: 4, r: 40, units: K.arms.map(([u, x, h]) => ({ k: u, x: f.x, y: h, z: f.z, rot: f.rot })) }, false); q.boat = true; q.units.forEach((u, i) => { u.at = K.arms[i]; u.look = [[K.arms[i][3], 'aim']]; u.name = K.name; u.hp = u.full = K.site === 'aaa' ? 9 : 12; u.reach = 5; }); }
    q.x = f.x; q.z = f.z; q.tick = st.tick; f.site = q; const vx = co * K.v, vz = si * K.v; for (const u of q.units) { const [, x, h] = u.at; u.y = h + y; u.p.set(f.x0 + co * x, u.y + 1.6, f.z0 + si * x); u.v.set(vx, 0, vz); if (!(q.eyes && q.eyes.gun > 0) && u.alive) u.aim = f.rot + (x < 0 ? Math.PI : 0); }
  }
  function sail(c, s, n, m) {
    if (s.navy === undefined) enlist(c, s, n); const K = SHIP[s.kind], key = c.i + ',' + c.j + ',' + n, w = st.wrecks.get(key), T = s.navy === 1 ? [0.82, 0.94, 1.08] : s.navy === 2 ? [0.92, 0.8, 0.72] : [1, 1, 1];
    if (!w) {
      const a = s.at + s.way * clock * K.v / s.r, x = s.x + Math.cos(a) * s.r, z = s.z + Math.sin(a) * s.r, rot = a + s.way * Math.PI / 2;
      const lift = (FS.sky.swell ? FS.sky.swell(x, z) : 0) * (K.b > 14 ? 0.3 : 0.85) + Math.sin(clock * 0.7 + s.at) * 0.15; put(m[K.model], x, lift, z, rot, 1, 1, 1, ...T); put(m.wake, x, 0.12, z, rot, 1, 1, 1, K.wake, K.b / 2, s.way / s.r);
      const f = { key, s, K, x: x + Math.cos(rot) * K.x, z: z + Math.sin(rot) * K.x, x0: x, z0: z, rot }; st.fleet.push(f);
      if (s.navy === 2) { crewShip(f, s, key, lift); if (!f.site.left) sink(f); }
      else if (s.navy === 1) { const M = FS.combat.me.p; if (Math.hypot(f.x - M.x, f.z - M.z) < NEARBY) s.told = true; st.escorts.push({ known: !!s.told, x: f.x, y: 8, z: f.z, name: K.name, range: K.site === 'aaa' ? 3200 : 5500 }); for (const [, ax, h, look] of K.arms) put(m[look], x + Math.cos(rot) * ax, h, z + Math.sin(rot) * ax, rot + (ax < 0 ? Math.PI : 0), 1, 1, 1, ...T); } return;
    }
    const t = (clock - w.t) / K.time; if (t < 0 || t >= 1) return;              // goes down by one end, leaning over
    qt.setFromAxisAngle(UP, -w.rot); q2.setFromAxisAngle(axis.set(0, 0, 1), w.end * 0.75 * t * t); qt.multiply(q2); q2.setFromAxisAngle(axis.set(1, 0, 0), w.lean * Math.min(1, t * 2)); qt.multiply(q2);
    mt.compose(va.set(w.x - FS.origin.x, -(K.h * 1.3 + K.l * 0.3) * Math.pow(t, 1.7), w.z - FS.origin.z), qt, vb.set(1, 1, 1)); const g = 1 - 0.6 * Math.min(1, t * 3); putMatrix(m[K.model], g * T[0], g * T[1], g * T[2]);
    if (Math.random() < 0.35) FS.combat.puff(w.x + rnd(-0.5, 0.5) * K.l * 0.7, 0.4, w.z + rnd(-0.5, 0.5) * K.l * 0.7, 0, rnd(0.5, 2.5), 0, rnd(1, 2.5), K.b * 0.12, K.b * 0.35, 0.85, 0.9, 0.92, 0.4);       // air coming up
  }
  function setShip(f) { const K = f.K; at.type = 4; at.c = null; at.k = 0; at.a = f; at.x = f.x; at.z = f.z; at.y = -1; at.rot = f.rot; at.w = K.l; at.d = K.b; at.h = K.h + 1; at.matter = 'steel'; at.why = 'a ship'; return at; }
  function wreckCar(q) { if (st.smashed.has(q.id)) return; st.smashed.add(q.id); st.cars.splice(st.cars.indexOf(q), 1); st.broken++; va.set(q.x, q.y + 1, q.z); FS.combat.boom(va, q.big ? 0.9 : 0.6); scatter({ x: q.x, y: q.y, z: q.z, w: 3, d: 3, h: 2 }, [0.16, 0.16, 0.17], q.big ? 9 : 5, 8); burn(q.x, q.y + 0.6, q.z, q.big ? 2 : 1.2, rnd(25, 50)); scorch(q.x, q.z, q.big ? 6 : 4); }
  function sink(f) {
    if (st.wrecks.has(f.key)) return; const K = f.K, big = K.b / 20; st.wrecks.set(f.key, { t: clock, x: f.x0, z: f.z0, rot: f.rot, end: Math.random() < 0.5 ? -1 : 1, lean: rnd(-0.5, 0.5) }); st.fleet.splice(st.fleet.indexOf(f), 1); st.broken++; if (f.site) { for (const u of f.site.units) { u.alive = false; u.hp = 0; } f.site.left = 0; st.sitesDown++; st.sites.delete(f.site.key); st.near = 0; }
    const c = Math.cos(f.rot), s = Math.sin(f.rot); va.set(f.x, 4, f.z); FS.combat.boom(va, 0.7 + 1.6 * big); scatter({ x: f.x, y: 1, z: f.z, w: K.l * 0.5, d: K.l * 0.5, h: K.h * 0.6 }, [0.3, 0.27, 0.24], Math.round(5 + 11 * big), 8 + 6 * big);
    for (const u of K.l > 60 ? [-0.36, 0, 0.32] : [0]) burn(f.x + c * u * K.l, 2 + 5 * big, f.z + s * u * K.l, 1 + 4 * big, K.time * 0.6);
    FS.combat.events.push([(f.s.navy === 2 ? 'Enemy ' + K.name.toLowerCase() : f.s.navy === 1 ? 'Friendly ' + K.name.toLowerCase() : K.name) + ' sunk', f.s.navy === 1 ? 'That was one of ours' : '']);
  }

  // ---------- every frame ----------
  let clock = 0;
  function moveThings(cam, dt) {
    const m = st.movers, near = st.q.view;
    m.car.n = m.lorry.n = 0; st.cars.length = 0;
    if (cam.y < 2600) for (const r of st.traffic) {      // cars run by the clock, so nothing has to be remembered
      const len = (r.n - 1) * 16, n = Math.floor(len / (r.w > 8 ? 260 : 420)), R = st.q.cars;
      for (let k = 0; k < n; k++) {
        const way = k & 1 ? 1 : -1, v = 15 + (k * 7 % 5) * 2; let s = ((k + (r.id * 0.37 % 1)) * len / n + way * v * clock) % len; if (s < 0) s += len;
        const i = Math.min(r.n - 2, Math.floor(s / 16)), f = s / 16 - i, dx = r.x[i + 1] - r.x[i], dz = r.z[i + 1] - r.z[i], x = r.x[i] + dx * f, z = r.z[i] + dz * f; if (Math.abs(x - cam.x) > R || Math.abs(z - cam.z) > R) continue;
        const l = Math.hypot(dx, dz) || 1, o = way * r.w * 0.24, big = k % 6 === 2, c = CARS[(k * 5 + r.id) % CARS.length], id = r.id * 1000 + k; if (st.smashed.has(id)) continue; const cx = x - dz / l * o, cy = r.y[i] + (r.y[i + 1] - r.y[i]) * f + 0.15, cz = z + dx / l * o; if (Math.abs(cx - cam.x) < 1600 && Math.abs(cz - cam.z) < 1600) st.cars.push({ id, x: cx, y: cy, z: cz, big }); put(big ? m.lorry : m.car, cx, cy, cz, Math.atan2(dz * way, dx * way), 1, 1, 1, c[0], c[1], c[2]);
      }
    }
    m.rotor.n = m.ship.n = m.trawler.n = m.sail.n = m.wake.n = m.gunboat.n = m.missileboat.n = m.navgun.n = m.navsam.n = 0; for (const q of FS.combat.skims || []) put(m.wake, q.x, 0.12, q.z, q.rot, 1, 0.4, 1, q.len, q.B, q.k); st.fleet.length = st.escorts.length = 0; if ((st.tick & 63) === 0) for (const [k, q] of st.sites) if (q.boat && st.tick - q.tick > 8) st.sites.delete(k);
    for (const c of st.cells.values()) if (!c.wait && c.d < near) {
      for (const k of c.turn) { if (c.hp && c.hp[k] <= 0) continue; const P = c.parts, o = k * 9, x = P[o] + c.x0, z = P[o + 1] + c.z0, h = P[o + 2] + P[o + 6] + 1.4; qt.setFromAxisAngle(UP, -P[o + 3]); q2.setFromAxisAngle(vc.set(0, 0, 1), clock * 1.1 + k * 1.7); qt.multiply(q2); mt.compose(va.set(x - FS.origin.x, h, z - FS.origin.z), qt, vb.set(1, 1, 1)); putMatrix(m.rotor, 1, 1, 1); }
      c.ships.forEach((s, n) => sail(c, s, n, m));
    }
    for (const k in LOOK) for (const [name] of LOOK[k]) m[name].n = 0;
    for (const L of [st.around, st.mates]) for (const s of L) {
      if (s.road && s.left) drive(s, dt);
      if (Math.abs(s.x - cam.x) > 6500 || Math.abs(s.z - cam.z) > 6500) continue;
      for (const u of s.units) for (const [name, how] of u.look || LOOK[u.k]) { if (!u.alive && how === 'spin') continue; const t = u.alive ? 1 : 0.09; put(m[name], u.p.x, u.alive ? u.y : u.y - 0.4, u.p.z, how === 'aim' ? u.aim : how === 'spin' ? clock * 1.5 : u.rot, 1, u.alive ? 1 : 0.75, 1, t, t, t); }
    }
    groundCrew(cam, dt, m);
    for (const a of st.ports) if (a.ship && Math.abs(a.x - cam.x) < 5000 && Math.abs(a.z - cam.z) < 5000) { const h = Math.atan2(a.fz, a.fx); for (const [u, v, t] of [[95, -25, -0.9], [76, -25, -0.9], [57, -25, -0.9], [-22, -25, -0.9], [-58, 24, 0.9], [-77, 24, 0.9], [-96, 24, 0.9]]) put(m.parked, a.x + a.fx * u + a.rx * v, a.y + 0.05, a.z + a.fz * u + a.rz * v, h + t, 1, 1, 1, 1, 1, 1); }
    moveJunk(cam, dt);
    for (const k in m) { const e = m[k]; e.mesh.count = e.n; e.mesh.visible = e.n > 0; if (e.n) { flag(e.mesh.instanceMatrix, e.n * 16); flag(e.mesh.instanceColor, e.n * 3); } }
  }
  const CARS = [[0.42, 0.05, 0.04], [0.6, 0.62, 0.64], [0.03, 0.035, 0.04], [0.07, 0.14, 0.26], [0.7, 0.68, 0.6], [0.2, 0.22, 0.22], [0.1, 0.16, 0.08], [0.45, 0.3, 0.07]];
  function flag(a, n) { a.clearUpdateRanges(); a.addUpdateRange(0, n); a.needsUpdate = true; }
  const tip = new V3(), axis = new V3();
  // Angle of something that falls over its foot; true while it still moves
  function tipOver(f, dt) {
    if (f.done) return false;
    f.w += 14 / Math.max(f.h, 6) * Math.sin(f.t + 0.05) * dt; f.t += f.w * dt; const l = f.h * 0.9, x = f.x + f.dx * Math.sin(f.t) * l, z = f.z + f.dz * Math.sin(f.t) * l, y = f.y + Math.cos(f.t) * l; st.world.ground(x, z, gnd);
    if (y < gnd.h + 0.4 || f.t > 2.2) { f.done = true; tip.set(x, gnd.h, z); return true; } return true;
  }
  function moveJunk(cam, dt) {
    const m = st.movers.junk, T = st.movers.felled; m.n = T.n = 0;
    for (const j of st.junk) {
      if (j.left <= 0) continue; j.left -= dt;
      if (!(j.y0 === j.y0) || (st.tick & 7) === 0) { st.world.ground(j.x, j.z, gnd); j.y0 = gnd.h; }
      const lie = j.y <= j.y0 + j.sy * 0.5; if (!lie || j.vy > 0) { j.vy -= 9.81 * dt; j.x += j.vx * dt; j.y += j.vy * dt; j.z += j.vz * dt; j.a += j.wa * dt; j.b += j.wb * dt; if (j.y < j.y0 + j.sy * 0.5) { j.y = j.y0 + j.sy * 0.5; if (j.vy < -4) { j.vy *= -0.3; j.vx *= 0.5; j.vz *= 0.5; j.wa *= 0.4; j.wb *= 0.4; } else j.vy = 0; } }
      const k = Math.min(1, j.left); qt.setFromAxisAngle(UP, j.a); q2.setFromAxisAngle(axis.set(1, 0, 0), j.b); qt.multiply(q2); mt.compose(va.set(j.x - FS.origin.x, j.y, j.z - FS.origin.z), qt, vb.set(j.sx * k, j.sy * k, j.sz * k)); putMatrix(m, j.r, j.g, j.bl);
    }
    for (const f of st.felled) if (f.on) {
      tipOver(f, dt); if (Math.abs(f.x - cam.x) > 2500 || Math.abs(f.z - cam.z) > 2500) continue;
      qt.setFromAxisAngle(axis.set(f.ax, 0, f.az), f.t); mt.compose(va.set(f.x - FS.origin.x, f.y, f.z - FS.origin.z), qt, vb.set(f.h, f.h, f.h)); if (f.burnt) putMatrix(T, 0.035, 0.03, 0.025); else putMatrix(T, 0.05, 0.08, 0.03);
    }
    for (const f of st.falling) { if (!f.done && tipOver(f, dt) && f.done) { dust(tip.x, tip.y + 2, tip.z, 8, 9, 0.36, 0.33, 0.28); FS.sound.thud(Math.hypot(tip.x - cam.x, tip.y - (cam.y || 0), tip.z - cam.z)); later(0, tip.x, tip.y + 1, tip.z, 8, 14); if (f.piece) { qt.setFromAxisAngle(axis.set(f.ax, 0, f.az), f.t); f.gone = FS.rubble.collapse({ x: f.x, y: f.y, z: f.z, rot: 0 }, f.piece, null, f.dx, f.dz, { q: qt.clone(), w: new V3(f.ax, 0, f.az).multiplyScalar(f.w * 0.5), v: new V3() }); f.piece = null; } } qt.setFromAxisAngle(axis.set(f.ax, 0, f.az), f.t); f.mesh.position.set(f.x - FS.origin.x, f.y, f.z - FS.origin.z); f.mesh.quaternion.copy(qt); f.mesh.visible = !f.gone && Math.abs(f.x - cam.x) < 7000 && Math.abs(f.z - cam.z) < 7000; }
  }
  function smoke(cam, dt) {
    st.smokeT -= dt; if (st.smokeT > 0) return; st.smokeT = 0.4; let n = 0; const wind = 2.5;
    for (const c of st.cells.values()) if (!c.wait && c.d < 3500) for (const k of c.smoke) { if (n >= 8 || c.hp && c.hp[k] <= 0) continue; const o = k * 9, P = c.parts, x = P[o] + c.x0, z = P[o + 1] + c.z0; if (Math.abs(x - cam.x) > 4500 || Math.abs(z - cam.z) > 4500) continue; n++; FS.combat.puff(x, P[o + 2] + P[o + 6] + 2, z, wind, 5, 1, 9, 5, 26, 0.62, 0.61, 0.6, 0.34); }
  }
  function flames(cam, dt) {
    let n = 0;
    for (const f of st.fires) if (f.left > 0) {
      f.left -= dt; f.t -= dt; if (f.t > 0 || n > 11 || Math.abs(f.x - cam.x) > 9000 || Math.abs(f.z - cam.z) > 9000) continue; n++; f.t = 0.12; f.k = (f.k || 0) + 1; const s = f.size * Math.min(1, f.left / 15 + 0.25);
      if (f.k % 3 === 0) FS.combat.puff(f.x + rnd(-s, s) * 0.6, f.y + 2.2 * s, f.z + rnd(-s, s) * 0.6, 2.2, rnd(6, 9), 1, 8, 2 * s, 9 * s, 0.05, 0.047, 0.045, 0.62);
      if (f.left > 8) for (let i = 0; i < 2; i++) { const a = rnd(-1, 1), b = rnd(-1, 1), mid = 1 - Math.hypot(a, b) * 0.5; FS.combat.puff(f.x + a * s * 0.8, f.y + 0.35 * s, f.z + b * s * 0.8, -a * s + 1.2, rnd(3.5, 6.5) * mid * Math.sqrt(s), -b * s, rnd(0.5, 0.95) * mid, 1.7 * s, -0.5 * s, 6, 2.5, 0.6, 0.95); }
    }
  }

  FS.ground = {
    MATTER, meshCode, jobCode, LOOK,                     // for tools/ground.cjs
    get broken() { return st ? st.broken : 0; }, get razed() { return st ? st.razed : 0; }, get trees() { return st ? st.trees : 0; },
    get sites() { return st ? st.around : NONE; }, get escorts() { return st ? st.escorts : NONE; }, get sitesDown() { return st ? st.sitesDown : 0; }, get fallen() { return warList().length; }, isDown: id => warList().includes(id), meet, knows: key => metList().has(key), get met() { return [...metList()]; },
    useWar(l) { front = l ? l.slice() : null; war = null; if (st) for (const [k, s] of st.sites) if (s.base) st.sites.delete(k); },
    newWar() { war = []; try { localStorage.removeItem(warKey()); } catch (e) { /* private mode */ } if (st) for (const [k, s] of st.sites) if (s.base) st.sites.delete(k); }, get mates() { return st ? st.mates : NONE; }, get allSites() { return st ? st.sites.values() : NONE; }, get state() { return st; },

    create(scene, world) {
      if (FS.flora) FS.flora.create(scene, world);
      const k = Math.min(FS.sight || 1, 2.2), q0 = QUALITY[FS.quality] || QUALITY.medium, q = Object.assign({}, q0, { view: Math.min(q0.view * k, 15000), road: Math.min(q0.road * k, 15000), cars: q0.cars * Math.min(k, 1.5), most: Math.round(q0.most * Math.min(k, 1.5)) });
      st = { q, scene, world, group: new THREE.Group(), cells: new Map(), plans: new Map(), roads: new Map(), sites: new Map(), sitesDown: 0, around: [], mates: [], ports: [], traffic: [], fleet: [], escorts: [], cars: [], smashed: new Set(), wrecks: new Map(), movers: {}, extra: [], asks: [], inbox: [], busy: 0, worker: null, run: null, alive: false, near: 0, full: false, lampsOld: true, ox: 0, oz: 0, lx: 0, lz: 0, vx: 0, vz: 0, tick: 0, smokeT: 0, ids: 0,
        gone: new Map(), bits: new Map(), scarred: new Map(), worn: new Map(), heaps: [], burns: [], later: [], falling: [], slow: [], junk: [], junkAt: 0, felled: [], felledAt: 0, fires: [], broken: 0, razed: 0, trees: 0 };
      st.M = meshCode(FS.C, FS.surfaces.WALL); st.stuff = stuffMaterial(); st.roadMat = roadMaterial(); uFar.value = q.road;
      for (let i = 0; i < q.junk; i++) st.junk.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, a: 0, b: 0, wa: 0, wb: 0, sx: 1, sy: 1, sz: 1, left: 0, y0: NaN, r: 1, g: 1, bl: 1 });
      for (let i = 0; i < 64; i++) st.felled.push({ on: false, x: 0, y: 0, z: 0, h: 1, ax: 0, az: 0, dx: 0, dz: 0, t: 0, w: 0, done: true, burnt: false });
      for (let i = 0; i < 24; i++) st.fires.push({ x: 0, y: 0, z: 0, size: 1, left: 0, t: 0 });
      makeMovers(st.M, FS.surfaces.WALL, q); scene.add(st.group);
      FS.rubble.create({ world, group: st.group, stuff: st.stuff, Shape: st.M.Shape, toGeometry, dust });
      const buf = (n, s) => new THREE.BufferAttribute(new Float32Array(n * s), s).setUsage(THREE.DynamicDrawUsage), LN = FS.quality === 'potato' ? 1200 : 5000, WN = 12000;
      st.lampGeo = new THREE.BufferGeometry(); st.lampGeo.setAttribute('position', buf(LN, 3)); st.lampGeo.setAttribute('aP', buf(LN, 2)); st.lamps = new THREE.Points(st.lampGeo, lampMaterial()); st.lamps.frustumCulled = false; st.lamps.renderOrder = 4;
      st.wireGeo = new THREE.BufferGeometry(); st.wireGeo.setAttribute('position', buf(WN, 3)); const wm = FS.sky.patchLit(new THREE.LineBasicMaterial({ color: 0x25282a, transparent: true }), { key: 'wire', fragOut: 'gl_FragColor.a *= 0.75 * (1.0 - smoothstep(500.0, 1700.0, length(vRel)));' }); st.wires = new THREE.LineSegments(st.wireGeo, wm); st.wires.frustumCulled = false; st.wires.renderOrder = 3; st.wires.visible = FS.quality !== 'potato';
      st.group.add(st.lamps, st.wires);
      if (typeof Worker === 'undefined') noWorker('none here'); else startWorker();
      st.farms = st.run ? null : world.housesInCell;
      if (!st.run) {                                     // the worker has worked the farms out already: no hitch for the crash check in flight.js
        world.housesInCell = (ix, iz) => { const c = st.cells.get(keyOf(ix >> 2, iz >> 2)); return c && !c.wait ? c.houses[(ix & 3) + 4 * (iz & 3)] : NOHOUSES; };
      }
      // Something hard at this point? flight.js asks for every hit point of the plane.
      world.solidAt = (x, y, z) => { const o = probe(x, y, z, 0.6, false); if (o && (o.type === 1 || o.type >= 4)) return 'You hit ' + o.why; for (const s of st.around) if (Math.abs(s.x - x) < 300 && Math.abs(s.z - z) < 300) for (const u of s.units) if (y < u.y + u.h * (u.alive ? 1 : 0.6) && Math.hypot(u.p.x - x, u.p.z - z) < u.reach * 0.6) return 'You hit a ' + u.name.toLowerCase(); return null; };
    },

    update(cam, S, dt, camera) {
      if (FS.flora && st) FS.flora.update(cam, S, dt);
      if (!st) return;
      st.tick++; clock += dt; if (S && S.v) { st.vx = S.v.x; st.vz = S.v.z; }
      if (camera) uPix.value = 0.62 * 2 / (camera.projectionMatrix.elements[5] * ((FS.sky.U.uResY && FS.sky.U.uResY.value) || 1080));
      if (FS.origin.x !== st.ox || FS.origin.z !== st.oz) { for (const l of [st.cells.values(), st.extra]) for (const c of l) if (c.meshes) for (const m of c.meshes) { m.position.set(c.x0 - FS.origin.x, 0, c.z0 - FS.origin.z); m.updateMatrix(); } st.lampsOld = true; st.near = 0; }
      // Counted in frames too: a long shader compile blocks the page, not the worker.
      if (st.worker && !st.alive && ++st.frames > 90 && performance.now() - st.born > 15000) noWorker('no answer');
      if (st.inbox.length) { install(st.inbox.shift()); if (st.inbox.length && st.inbox[0].type !== 'cell') install(st.inbox.shift()); }
      if ((st.near -= dt) <= 0 || Math.abs(cam.x - st.lx) + Math.abs(cam.z - st.lz) > 260) choose(cam);
      if (st.worker) { while (st.busy < 2) { if (st.full && !st.asks.length) break; const job = nextJob(cam); if (!job) break; st.busy++; st.worker.postMessage(job); } }
      else if (st.run && (!st.full || st.asks.length)) { const job = nextJob(cam); if (job) st.inbox.push(st.run(job)); }
      if (st.lampsOld) lamps(cam);
      st.lamps.visible = st.lampGeo.drawRange.count > 0; st.wires.visible = FS.quality !== 'potato' && cam.y < 3500 && st.wireGeo.drawRange.count > 0;
      moveThings(cam, dt); FS.rubble.update(cam, dt);
      for (let i = st.slow.length - 1; i >= 0; i--) if ((st.slow[i].t -= dt) <= 0) heap(st.slow.splice(i, 1)[0].o, 0.7);          // small stuff under the big blocks
      if (dt > 0 && FS.combat) { smoke(cam, dt); flames(cam, dt); for (let i = st.later.length - 1; i >= 0; i--) { const l = st.later[i]; if ((l.t -= dt) <= 0) { st.later.splice(i, 1); blast(l.x, l.y, l.z, l.r, l.dmg); break; } } }
    },

    reset() { if (st) { heal(); st.wrecks.clear(); st.smashed.clear(); for (const [k, q] of st.sites) if (q.boat) st.sites.delete(k); for (const c of st.cells.values()) for (const s of c.ships || []) s.hp = undefined; st.razed = st.trees = st.sitesDown = 0; for (const s of st.sites.values()) ruin(s); } },
    shape: k => st && st.movers[k] ? st.movers[k].mesh.geometry : null,
    crater(x, z, r) { FS.rubble.crater(x, z, r); },
    // A runway made ready for a new start: holes, burnt ground, fires, wreckage and planes in the way are gone
    sweep(a) {
      const on = (x, z) => { const dx = x - a.x, dz = z - a.z; return Math.abs(dx * a.fx + dz * a.fz) < a.L / 2 + 160 && Math.abs(dx * a.rx + dz * a.rz) < 110; };
      FS.rubble.sweep(on); FS.damage.sweep(on); FS.combat.sweep(on); if (!st) return; st.burns = st.burns.filter(b => !on(b.x, b.z)); for (const f of st.fires) if (on(f.x, f.z)) f.left = 0; for (const j of st.junk) if (j.p ? on(j.p.x, j.p.z) : on(j.x, j.z)) j.left = 0; st.near = 0;
    },
    flatten, probe, blast, hurt: (o, d, dx, dz) => hurt(o, d, dx, dz), hitUnit, scorch, dust,
    // a wing went through this point: whatever stands there breaks
    strike(x, y, z) { const o = st && probe(x, y, z, 1.2, true); if (o) { const was = bang; bang = { x, y, z, r: 9, dmg: 14 }; hurt(o, o.type === 3 ? 99 : 6, 0, 0); bang = was; } },
    // For missions. Answers later: the result gets .site when it is ready (null if there is no room)
    ask(kind, x, z, h, dist, key) { const r = { id: ++st.ids, kind, x, z, h, dist, key: 'm' + key, ready: false, site: null, sent: false }; st.asks.push(r); return r; },
    // For the map: what is known of this cell, or null; asks for it
    plan(i, j) { if (!st) return null; const k = keyOf(i, j), p = st.plans.get(k); if (p) return p.wait ? null : p; if (st.worker ? st.busy < 3 : st.run && st.inbox.length < 2) { st.plans.set(k, { wait: true, i, j }); if (st.worker) { st.busy++; st.worker.postMessage({ type: 'plan', i, j }); } else st.inbox.push(st.run({ type: 'plan', i, j })); } return null; },
    road: id => st.roads.get(id),
    counts() { let draws = 0, tris = 0; st.group.traverse(o => { if ((o.isMesh || o.isPoints || o.isLineSegments) && o.visible) { draws++; if (o.isMesh) tris += (o.geometry.index ? o.geometry.index.count : 0) / 3 * (o.isInstancedMesh ? o.count : 1); } }); return { draws, tris }; },
  };
  const NONE = [], NOHOUSES = new Float32Array(0);
})();
