// Breakable planes. Nothing here knows what a wing or a tail is: the visible triangles of a plane are sorted into small cubes
// (cells). A hit wears cells out. Whatever is no longer connected to the middle falls off as a tumbling piece, and lift, balance,
// control, thrust and drag are worked out again from the cells that are left.
(function () {
  'use strict';
  const V3 = THREE.Vector3, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), rnd = (a, b) => a + (b - a) * Math.random();
  const v1 = new V3(), v2 = new V3(), v3 = new V3(), q1 = new THREE.Quaternion(), m1 = new THREE.Matrix4();
  let inside = null;                                       // dark material seen through the holes

  // ---------- splitting large triangles, so that small bits can come off a long wing panel ----------
  function split(geo, matrix, limit) {
    const names = Object.keys(geo.attributes), src = names.map(n => geo.attributes[n]), out = src.map(a => Array.from(a.array)), size = src.map(a => a.itemSize);
    const index = geo.index ? Array.from(geo.index.array) : Array.from({ length: geo.attributes.position.count }, (_, i) => i), tris = [], P = names.indexOf('position');
    const e = matrix.elements, sx = Math.hypot(e[0], e[1], e[2]), at = out[P], mid = new Map();
    const len = (a, b) => { const x = at[a * 3] - at[b * 3], y = at[a * 3 + 1] - at[b * 3 + 1], z = at[a * 3 + 2] - at[b * 3 + 2]; return Math.sqrt(x * x + y * y + z * z) * sx; };
    const half = (a, b) => {
      const k = a < b ? a * 4e6 + b : b * 4e6 + a; let m = mid.get(k);
      if (m === undefined) { m = at.length / 3; for (let i = 0; i < out.length; i++) for (let c = 0; c < size[i]; c++) out[i].push((out[i][a * size[i] + c] + out[i][b * size[i] + c]) / 2); mid.set(k, m); }
      return m;
    };
    const stack = []; for (let i = 0; i < index.length; i += 3) stack.push([index[i], index[i + 1], index[i + 2]]);
    while (stack.length) {
      const [a, b, c] = stack.pop(), ab = len(a, b), bc = len(b, c), ca = len(c, a), m = Math.max(ab, bc, ca);
      if (m <= limit || tris.length > 180000) { tris.push(a, b, c); continue; }
      if (m === ab) { const h = half(a, b); stack.push([a, h, c], [h, b, c]); } else if (m === bc) { const h = half(b, c); stack.push([a, b, h], [a, h, c]); } else { const h = half(c, a); stack.push([a, b, h], [h, b, c]); }
    }
    const attrs = {}; names.forEach((n, i) => { attrs[n] = new THREE.BufferAttribute(new Float32Array(out[i]), size[i]); });
    return { attrs, tris: new Uint32Array(tris) };
  }

  // ---------- a plane made of cells ----------
  // group: the plane. o: {eye: V3, engines: [[x, y, z]], legs: [Object3D nose, left, right]}. Children of the group that are not plain
  // meshes (legs, lamps, propellers) hang on the nearest cell and go with it.
  // Splitting and sorting is slow (a fifth of a second), so planes built from the same shapes share the result.
  const shared = new Map();
  function rig(group, o) {
    const keep = { p: group.position.clone(), q: group.quaternion.clone() };
    group.position.set(0, 0, 0); group.quaternion.identity(); group.updateMatrixWorld(true);
    const solid = [], hung = [], box = new THREE.Box3(), b1 = new THREE.Box3();
    for (const c of group.children) if (c.isMesh && !c.userData.loose) solid.push(c); else hung.push(c);
    for (const m of solid) { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); box.union(b1.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld)); }
    const dim = box.getSize(new V3()), vs = Math.max(0.3, Math.max(dim.x, dim.z) / 44), nx = Math.ceil(dim.x / vs) + 1, ny = Math.ceil(dim.y / vs) + 1, nz = Math.ceil(dim.z / vs) + 1, N = nx * ny * nz;
    const lo = box.min.clone().subScalar(vs * 0.25), hp = new Float32Array(N), top = new Float32Array(N), side = new Float32Array(N), used = new Uint8Array(N);
    const idx = (x, y, z) => { const i = Math.floor((x - lo.x) / vs), j = Math.floor((y - lo.y) / vs), k = Math.floor((z - lo.z) / vs); return i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz ? -1 : i + nx * (j + ny * k); };
    const cx = c => lo.x + (c % nx + 0.5) * vs, cy = c => lo.y + (Math.floor(c / nx) % ny + 0.5) * vs, cz = c => lo.z + (Math.floor(c / nx / ny) + 0.5) * vs;

    const key = solid.map(m => m.geometry.uuid).join(), known = shared.get(key), sorted = known || solid.map(mesh => {
      const { attrs, tris } = split(mesh.geometry, mesh.matrixWorld, vs * 1.25), P = attrs.position.array, n = tris.length / 3, cell = new Int32Array(n), e = mesh.matrixWorld.elements, area = new Float32Array(n * 2);
      const X = i => e[0] * P[i] + e[4] * P[i + 1] + e[8] * P[i + 2] + e[12], Y = i => e[1] * P[i] + e[5] * P[i + 1] + e[9] * P[i + 2] + e[13], Z = i => e[2] * P[i] + e[6] * P[i + 1] + e[10] * P[i + 2] + e[14];
      for (let t = 0; t < n; t++) {
        const a = tris[t * 3] * 3, b = tris[t * 3 + 1] * 3, c = tris[t * 3 + 2] * 3, ax = X(a), ay = Y(a), az = Z(a), bx = X(b), by = Y(b), bz = Z(b), dx = X(c), dy = Y(c), dz = Z(c);
        cell[t] = idx((ax + bx + dx) / 3, (ay + by + dy) / 3, (az + bz + dz) / 3);
        area[t * 2] = Math.abs((bz - az) * (dx - ax) - (bx - ax) * (dz - az)) / 4; area[t * 2 + 1] = Math.abs((by - ay) * (dz - az) - (bz - az) * (dy - ay)) / 4;
      }
      // triangles of each cell, one after the other
      const from = new Uint32Array(N + 1); for (let t = 0; t < n; t++) if (cell[t] >= 0) from[cell[t] + 1]++; for (let i = 0; i < N; i++) from[i + 1] += from[i];
      const fill = from.slice(), of = new Uint32Array(from[N]); for (let t = 0; t < n; t++) if (cell[t] >= 0) of[fill[cell[t]]++] = t;
      return { attrs, tris, cell, area, from, of };
    });
    if (!known) shared.set(key, sorted);
    const parts = solid.map((mesh, i) => { const s = sorted[i]; for (let t = 0; t < s.cell.length; t++) { const k = s.cell[t]; if (k >= 0) { used[k] = 1; top[k] += s.area[t * 2]; side[k] += s.area[t * 2 + 1]; } } return { mesh, whole: mesh.geometry, s, g: null, live: null, dark: null, burnt: false }; });
    const list = []; for (let c = 0; c < N; c++) if (used[c]) list.push(c);

    // Thin places carry the lift, thick ones (the body) hardly any. Thickness is measured in every column of cells.
    const lift = new Float32Array(N), fin = new Float32Array(N), colLo = new Float32Array(nx * nz).fill(1e9), colHi = new Float32Array(nx * nz).fill(-1e9), rowLo = new Float32Array(ny * nz).fill(1e9), rowHi = new Float32Array(ny * nz).fill(-1e9);
    const col = c => c % nx + nx * Math.floor(c / nx / ny), row = c => Math.floor(c / nx);
    for (const c of list) { const y = cy(c), x = cx(c), a = col(c), b = row(c); colLo[a] = Math.min(colLo[a], y); colHi[a] = Math.max(colHi[a], y); rowLo[b] = Math.min(rowLo[b], x); rowHi[b] = Math.max(rowHi[b], x); }
    for (const c of list) { const t = (colHi[col(c)] - colLo[col(c)]) / vs, w = (rowHi[row(c)] - rowLo[row(c)]) / vs; lift[c] = top[c] / (1 + 0.25 * t * t); fin[c] = side[c] / (1 + 0.25 * Math.min(w, 6) * Math.min(w, 6)); }

    // Neighbours, plus links for bits that float a little away from the rest (missiles, probes)
    const near = []; for (let k = -1; k <= 1; k++) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (i || j || k) near.push([i, j, k, i + nx * (j + ny * k)]);
    const links = new Map(), nearest = (x, y, z, ok) => { let b = -1, d = 1e9; for (const c of list) { if (ok && !ok(c)) continue; const q = (cx(c) - x) ** 2 + (cy(c) - y) ** 2 + (cz(c) - z) ** 2; if (q < d) { d = q; b = c; } } return b; };
    const seen = new Uint8Array(N), stack = new Int32Array(N);
    function flood(start) {
      let n = 0; for (const c of start) if (hp[c] > 0 && !seen[c]) { seen[c] = 1; stack[n++] = c; }
      while (n) {
        const c = stack[--n], i = c % nx, j = Math.floor(c / nx) % ny, k = Math.floor(c / nx / ny);
        for (const [a, b, d, o2] of near) { if (i + a < 0 || i + a >= nx || j + b < 0 || j + b >= ny || k + d < 0 || k + d >= nz) continue; const e = c + o2; if (hp[e] > 0 && !seen[e]) { seen[e] = 1; stack[n++] = e; } }
        const l = links.get(c); if (l) for (const e of l) if (hp[e] > 0 && !seen[e]) { seen[e] = 1; stack[n++] = e; }
      }
    }
    for (const c of list) hp[c] = 1;
    const length = dim.z, core = list.filter(c => Math.abs(cx(c)) < length * 0.055 + vs && Math.abs(cz(c)) < length * 0.1), cabin = list.filter(c => Math.hypot(cx(c) - o.eye.x, cy(c) - o.eye.y, cz(c) - o.eye.z) < Math.max(0.7, vs * 1.3));
    flood(core);
    for (let left = list.filter(c => !seen[c]); left.length; left = list.filter(c => !seen[c])) {
      const c = left[0], b = nearest(cx(c), cy(c), cz(c), x => seen[x] === 1); for (const [p, r] of [[b, c], [c, b]]) { if (!links.has(p)) links.set(p, []); links.get(p).push(r); } flood([c]);
    }
    const hold = p => nearest(p.x, p.y, p.z), hangers = hung.map(c => ({ c, cell: c.name === 'cockpit' ? -1 : hold(c.position), vis: true }));
    const legs = (o.legs || []).map(l => { const h = hangers.find(x => x.c === l); return h ? h.cell : hold(l.position); });
    const engines = o.engines.map(e => ({ x: e[0], cell: hold(v1.set(e[0], e[1], e[2])) }));

    const sum = () => {
      const r = { A: 0, X: 0, Z: 0, R: 0, P: 0, F: 0, Y: 0, n: 0, h: 0 };
      for (const c of list) if (hp[c] > 0) { const a = lift[c] * (0.4 + 0.6 * Math.min(1, hp[c])), x = cx(c), z = cz(c), s = fin[c] * (0.5 + 0.5 * Math.min(1, hp[c])), aft = Math.max(0, Math.abs(z) - length * 0.22); r.A += a; r.X += a * x; r.Z += a * z; r.R += a * Math.abs(x); r.P += a * aft; if (z > 0) { r.F += s * z; r.Y += s * Math.max(0, z - length * 0.2); } r.n++; r.h += Math.min(1, hp[c]); }
      return r;
    };
    const all = sum(), z0 = all.Z / all.A, x0 = all.X / all.A;
    // Strength of every slice across the span: how much of it is left, and how much wing hangs outside it
    const slices = new Map();
    // (and along the body: a fuselage can break in two). weight = what counts as strength there
    const slice = (k, w, at, min, weight, total) => {
      for (const c of list) { const x = at(c); if (Math.abs(x) < min) continue; const id = k + w(c); let s = slices.get(id); if (!s) slices.set(id, s = { cells: [], out: 0, x, at, weight }); s.cells.push(c); }
      for (const s of slices.values()) if (s.at === at) { s.full = s.cells.reduce((n, c) => n + weight(c), 0); for (const c of list) if (Math.sign(at(c)) === Math.sign(s.x) && Math.abs(at(c)) > Math.abs(s.x)) s.out += weight(c); s.share = s.out / total; }
    };
    slice('x', c => c % nx, cx, dim.x * 0.09, c => lift[c], all.A); slice('z', c => Math.floor(c / nx / ny), cz, dim.z * 0.12, c => Math.abs(cx(c)) < dim.x * 0.12 + vs ? 1 : 0, all.n);

    // What is inside. Each part has a place, a size and a health of 1..0; hits near it wear it down, fire does the rest
    const midY = cy(core[0] || list[0]), wingX = Math.max(vs, dim.x * 0.11), inner = (kind, x, y, z, r, more) => Object.assign({ kind, p: new V3(x, y, z), r, h: 1, fire: 0, said: 0 }, more);
    const parts2 = () => [...engines.map((e, i) => inner('engine', cx(e.cell), cy(e.cell), cz(e.cell), Math.max(vs * 1.5, length * 0.06), { i })),
      ...[-1, 1].map(s => inner('fuel', s * wingX, midY, z0, Math.max(vs * 1.4, length * 0.08), { s })),
      inner('controls', 0, midY, length * 0.3, length * 0.13), inner('instruments', o.eye.x, o.eye.y - 0.4, o.eye.z - length * 0.05, length * 0.09)];
    const NAMES = { engine: ['Engine hit', 'It is losing power', 'Engine failed', 'No more power from it'], fuel: ['Fuel leak', 'Find a runway before the tank is empty', 'Tank torn open', 'The fuel is pouring out'],
      controls: ['Controls hit', 'The plane pulls and answers slowly', 'Controls nearly gone', 'Gentle moves only'], instruments: ['Instruments hit', 'The displays flicker', 'Instruments out', 'Fly by looking outside'] };
    group.position.copy(keep.p); group.quaternion.copy(keep.q);
    const R = {
      key, inside: parts2(), tank: 1, side: 1, news: [], throttle: 1, clock: 0, burnT: 0, limp: 0,
      group, vs, dim, list, broken: false, state: FS.flight.WHOLE, whole: 1, weak: 9, hangers,
      // Where does the path from a to b (body axes) first touch the plane?
      touch(a, b, out) {
        const l = a.distanceTo(b), n = Math.max(1, Math.ceil(l / (vs * 0.45)));
        for (let i = 0; i <= n; i++) { out.lerpVectors(a, b, i / n); const c = idx(out.x, out.y, out.z); if (c >= 0 && hp[c] > 0 && used[c]) return true; }
        return false;
      },
      nearest(p, out) { const c = nearest(p.x, p.y, p.z, x => hp[x] > 0); if (c < 0) return false; out.set(cx(c), cy(c), cz(c)); return true; },
      has(p, r) { for (const c of list) if (hp[c] > 0 && Math.hypot(cx(c) - p.x, cy(c) - p.y, cz(c) - p.z) < r) return true; return false; },
      outer(p) { return Math.hypot(p.x, p.z * 0.7) > length * 0.16; },
      // p in body axes; power 1 destroys the middle of the hit outright. v, w: speed and turn rate for the pieces. Returns true if something
      // broke. Bullets wait for tick(), which works out the result a few times a second; now = true does it at once
      hit(p, radius, power, v, w, now) {
        const r = Math.max(radius, vs * 0.75); let gone = 0; const dead = [];
        for (const q of R.inside) {
          const d = p.distanceTo(q.p); if (d > r + q.r || q.h <= 0) continue;
          q.h = Math.max(0, q.h - power * 0.9 * (1 - 0.75 * d / (r + q.r)) * rnd(0.6, 1.3)); if ((q.kind === 'engine' || q.kind === 'fuel') && q.h < 0.6 && Math.random() < 0.3 * Math.min(1, power)) q.fire = Math.max(q.fire, 0.3);
          if (!R.broken) { R.broken = true; R.side = Math.random() < 0.5 ? -1 : 1; } wait.count = true;
        }
        for (const c of list) {
          if (hp[c] <= 0) continue; const d = Math.hypot(cx(c) - p.x, cy(c) - p.y, cz(c) - p.z); if (d > r) continue;
          hp[c] -= power * (1 - 0.65 * d / r) * rnd(0.75, 1.25); wait.count = R.broken = true; if (hp[c] <= 0) { hp[c] = 0; dead.push(c); gone++; }
        }
        if (gone) { wait.dead.push(...dead); wait.p = p.clone(); wait.r = r; wait.v = v; wait.w = w; if (now) R.tick(1); }
        return gone > 0;
      },
      tick(dt) {
        if (R.broken && dt > 0 && dt < 0.5) run(dt);
        wait.t -= dt; if (wait.t > 0 || !wait.dead.length) { const done = wait.done; wait.done = false; return !!done; } wait.t = 0.12; const d = wait.dead; wait.dead = []; settle(d, wait.v, wait.w, 22, wait.p, wait.r); return true; },
      // The ground against every cell. S: place and attitude, g: the ground below (height and slope), speed: how fast the plane goes. What is buried breaks
      // off, at speed at once, slowly only when it is deep. Returns the lowest points that are left (body axes), front and back, left and right: the plane lies on them
      // feet: height of the wheels' lowest point when they are down: covers and tyres there are not the body
      grind(S, g, speed, sink, feet) {
        const q = S.q, xx = q.x * q.x, yy = q.y * q.y, zz = q.z * q.z, xy = q.x * q.y, xz = q.x * q.z, yz = q.y * q.z, wx = q.w * q.x, wy = q.w * q.y, wz = q.w * q.z, ny = Math.max(0.3, g.ny), low = [null, null, null, null], deep = [-0.25, -0.25, -0.25, -0.25], dead = [], limit = speed > 14 || sink > 5 ? 0.75 : 1.7;
        for (const c of list) {
          if (hp[c] <= 0) continue; const x = cx(c), y = cy(c), z = cz(c); if (feet !== undefined && y - vs * 0.5 < feet + vs * 0.9) continue; const X = x * (1 - 2 * (yy + zz)) + y * 2 * (xy - wz) + z * 2 * (xz + wy), Y = x * 2 * (xy + wz) + y * (1 - 2 * (xx + zz)) + z * 2 * (yz - wx), Z = x * 2 * (xz - wy) + y * 2 * (yz + wx) + z * (1 - 2 * (xx + yy)), d = g.h - (g.nx * X + g.nz * Z) / ny - (S.p.y + Y) + vs * 0.35;
          if (d < -0.25) continue; if (d > vs * limit) { dead.push(c); continue; } const k = (z > 0 ? 2 : 0) + (x > 0 ? 1 : 0); if (d > deep[k]) { deep[k] = d; low[k] = c; }
        }
        if (dead.length) { const p = new V3(); for (const c of dead) { p.x += cx(c); p.y += cy(c); p.z += cz(c); hp[c] = 0; } p.divideScalar(dead.length); for (const e of R.inside) if (e.h > 0 && dead.some(c => Math.hypot(cx(c) - e.p.x, cy(c) - e.p.y, cz(c) - e.p.z) < vs * 1.2)) e.h = Math.max(0, e.h - 0.5); if (R.side === undefined) R.side = 1; settle(dead, { x: S.v.x * 0.6, y: 2.5, z: S.v.z * 0.6 }, null, 5, p, vs * 1.3); }
        R.ground = dead.length; const at = (c, k) => { const o = { x: cx(c), y: cy(c), z: cz(c) }, ux = 2 * (xy + wz), uy = 1 - 2 * (xx + zz), uz = 2 * (yz - wx); o.x -= ux * vs * 0.35; o.y -= uy * vs * 0.35; o.z -= uz * vs * 0.35; return o; }; return low.map((c, k) => c === null ? null : at(c, k)).filter(Boolean);
      },
      // Too much pull for what is left: the weakest slice tears
      strain(g, limit, v, w) {
        if (!R.broken || g < limit * R.weak || !R.tear) return false;
        const dead = R.tear.cells.filter(c => hp[c] > 0); if (!dead.length) return false; for (const c of dead) hp[c] = 0;
        settle(dead, v, w, 6, null, 0); return true;
      },
      // An engine stops: its cell burns out. For missions with failures
      engineOut(i) { const e = engines[i % engines.length]; if (hp[e.cell] <= 0) return; hp[e.cell] = 0; R.broken = true; hide([e.cell]); scorch(new V3(cx(e.cell), cy(e.cell), cz(e.cell)), vs * 1.6); count(); },
      shatter(v, w) {                                      // a crash: everything breaks into a dozen lumps
        const seeds = []; for (let i = 0; i < 12; i++) seeds.push(list[Math.floor(Math.random() * list.length)]);
        const lumps = seeds.map(() => []);
        for (const c of list) if (hp[c] > 0) { let b = 0, d = 1e9; seeds.forEach((s, i) => { const q = Math.hypot(cx(c) - cx(s), cy(c) - cy(s), cz(c) - cz(s)); if (q < d) { d = q; b = i; } }); lumps[b].push(c); }
        const some = lumps.filter(l => l.length); for (const l of some) for (const c of l) hp[c] = 0; shed(some, v, w, 18, true); hide([].concat(...some)); R.broken = true; count();
      },
      repair() {
        wait.dead = []; for (const c of list) hp[c] = 1; R.inside = parts2(); R.tank = 1; R.leak = R.flames = 0; R.news.length = 0; R.limp = 0; if (!R.broken) return; R.broken = false; R.state = FS.flight.WHOLE; R.whole = 1; R.weak = 9;
        for (const p of parts) { p.mesh.geometry = p.whole; if (p.dark) { p.dark.removeFromParent(); p.dark = null; } if (p.g) { p.g.dispose(); p.g = p.live = null; } p.burnt = false; }
        for (const h of hangers) if (!h.vis) { h.c.visible = true; h.vis = true; h.c.scale.setScalar(1); }
      },
      // Is anything left of the plane at this place? (a burner without a tail must go out)
      holds(x, y, z) { const r = vs * 1.7; for (const c of list) if (hp[c] > 0 && Math.abs(cx(c) - x) < r && Math.abs(cy(c) - y) < r && Math.abs(cz(c) - z) < r) return true; return false; },
      // Is there still something of the plane over or under this place? What hangs under a lost wing is lost
      carries(x, z) { const r = vs * 1.7; for (const c of list) if (hp[c] > 0 && Math.abs(cx(c) - x) < r && Math.abs(cz(c) - z) < r) return true; return false; },
      // Shown whole for a while (hangar); the function it returns brings the damage back
      freshen() { const h = list.map(c => hp[c]), inside = R.inside, tank = R.tank, limp = R.limp; R.repair(); return () => { const dead = []; list.forEach((c, i) => { hp[c] = h[i]; if (h[i] <= 0) dead.push(c); }); R.inside = inside; R.tank = tank; R.limp = limp; if (dead.length) { R.broken = true; hide(dead); } count(); }; },
      // The plane from above, for the damage picture: draw(x, z, size, share left)
      plan(draw) { const m = new Map(); for (const c of list) { const k = col(c); let e = m.get(k); if (!e) m.set(k, e = [0, 0, cx(c), cz(c)]); e[0] += Math.max(0, Math.min(1, hp[c])); e[1]++; } for (const e of m.values()) draw(e[2], e[3], vs, e[0] / e[1]); },
    };
    const wait = { t: 0, count: false, dead: [], p: null, r: 0, v: null, w: null };
    // Fire, leaks and failing parts, every frame from the first hit on
    function run(dt) {
      R.clock += dt; R.burnT -= dt; const old = R.state;
      let flames = 0, leak = 0;
      for (const q of R.inside) {
        if (q.h < 1 && q.kind === 'fuel') leak += 1 - q.h;
        if (q.fire > 0) {
          // Fire feeds on fuel: shut the throttle and it dies in a few seconds, otherwise it grows
          q.fire = clamp(q.fire + (R.tank <= 0 || R.throttle < 0.05 ? -0.16 : 0.035) * dt, 0, 1); q.h = Math.max(0, q.h - 0.03 * q.fire * dt); flames = Math.max(flames, q.fire);
          if (R.burnT <= 0) for (const c of list) if (hp[c] > 0 && Math.hypot(cx(c) - q.p.x, cy(c) - q.p.y, cz(c) - q.p.z) < q.r * 1.6) { hp[c] -= 0.022 * q.fire * rnd(0.5, 1.5); wait.count = true; if (hp[c] <= 0) { hp[c] = 0; wait.dead.push(c); wait.v = wait.v || new V3(); } }
          if (q.fire <= 0) R.news.push(['Fire is out', 'Fly gently to the next runway']); else if (q.said < 9) { q.said += 9; R.news.push(['Fire', 'Shut the throttle until it is out', true]); }
        } else if (q.said >= 9) q.said -= 9;
        const step = q.h <= 0.02 ? 2 : q.h < 0.8 ? 1 : 0, N = NAMES[q.kind], was = q.said % 9; if (step > was) { q.said += step - was; R.news.push([N[step * 2 - 2], N[step * 2 - 1], step > 1]); }
        if (q.kind === 'engine' && q.h <= 0 && hp[engines[q.i].cell] > 0) { R.engineOut(q.i); wait.done = true; }
      }
      if (R.burnT <= 0) R.burnT = 0.4;
      if (leak > 0 && R.tank > 0) { R.tank = Math.max(0, R.tank - leak * dt / 110); if (R.tank <= 0) wait.done = true; if (R.tank <= 0) R.news.push(['Out of fuel', 'Glide to a flat place', true]); }
      R.leak = R.tank > 0 ? leak : 0; R.flames = flames;
      wait.next = (wait.next || 0) - dt; if (old === FS.flight.WHOLE || wait.count && wait.next <= 0) { wait.count = false; wait.next = 0.15; count(); }
      if (R.weak < 0.7 && R.limp < 1) { R.limp = 1; R.news.push(['Weak spot', 'Pull hard and it will tear off', true]); }
      suffer(R.state);
    }
    // How the parts inside change the flight: D.base* is the bare airframe, the rest is written anew every frame
    function suffer(D) {
      let push = 0, at = 0, ctl = 1, eyes = 1; const t = R.clock;
      R.inside.forEach((q, k) => {
        if (q.kind === 'engine') { const e = engines[q.i], on = hp[e.cell] > 0 && R.tank > 0 ? (q.h > 0.85 ? 1 : (0.2 + 0.94 * q.h) * (1 - 0.45 * (1 - q.h) * Math.max(0, Math.sin(t * 7.3 + k) * Math.sin(t * 3.1 + 2 * k)))) : 0; push += on; at += on * e.x; }
        else if (q.kind === 'controls') ctl = q.h; else if (q.kind === 'instruments') eyes = q.h;
      });
      D.eng = engines.length ? push / engines.length : R.tank > 0 ? 1 : 0; D.engX = push > 0.01 ? at / push : 0;
      D.roll = D.baseR * (0.25 + 0.75 * ctl); D.pitch = D.baseP * (0.55 + 0.45 * ctl); D.yaw = D.baseY * (0.3 + 0.7 * ctl);
      D.pull = (1 - ctl) * R.side * (0.55 + 0.45 * Math.sin(t * 0.7)); D.shake = Math.min(1, (1 - ctl) * 0.6 + (1 - D.lift) * 1.6) * (Math.sin(t * 31) * 0.6 + Math.sin(t * 47) * 0.4); D.eyes = eyes; D.tank = R.tank; D.answer = ctl;
    }
    // Smoke, flames and leaking fuel behind the plane; v = its speed
    function trail(dt, puff, v) {
      if (!R.broken || (R.trailT = (R.trailT || 0) - dt) > 0) return; R.trailT = 0.035;
      for (const q of R.inside) {
        const hurt = q.kind === 'engine' && q.h < 0.8, leaks = q.kind === 'fuel' && q.h < 0.9 && R.tank > 0; if (!hurt && !leaks && !q.fire) continue;
        v1.copy(q.p); v1.z += q.r; v1.applyQuaternion(group.quaternion).add(group.position); const x = v1.x + FS.origin.x, y = v1.y, z = v1.z + FS.origin.z;
        if (q.fire > 0) {
          for (let k = 0; k < 4; k++) { const b = 0.035 * k / 4, w = 0.25; puff(x - v.x * b + rnd(-w, w), y - v.y * b + rnd(-w, w), z - v.z * b + rnd(-w, w), v.x * 0.72, v.y * 0.72, v.z * 0.72, rnd(0.14, 0.26), 0.45 + 0.75 * q.fire, 1.1, 6, 2.5, 0.6, 0.9); }
          for (let k = 0; k < 2; k++) { const b = 0.035 * k / 2; puff(x - v.x * b, y - v.y * b, z - v.z * b, v.x * 0.25 + rnd(-1, 1), v.y * 0.25 + 1, v.z * 0.25 + rnd(-1, 1), rnd(2.6, 4), 1.3 + 1.6 * q.fire, 7, 0.05, 0.048, 0.046, 0.6); }
        }
        else if (hurt) { const g = 0.12 + 0.35 * q.h; puff(x, y, z, v.x * 0.1, v.y * 0.1, v.z * 0.1, 2.2, 1.2, 4.5, g, g, g, 0.25 + 0.4 * (1 - q.h)); }
        if (leaks) puff(x, y, z, v.x * 0.2, v.y * 0.2, v.z * 0.2, 1.6, 0.5, 2.2, 0.9, 0.93, 0.96, 0.18 + 0.3 * (1 - q.h));
      }
    }
    R.trail = trail;
    function count() {
      const s = sum(), D = { hurt: true, lift: clamp(s.A / all.A, 0, 1), x: s.A > 0 ? s.X / s.A - x0 : 0, z: s.A > 0 ? s.Z / s.A - z0 : 0, roll: s.R / all.R, pitch: all.P > 0 ? s.P / all.P : 1, yaw: all.Y > 0 ? s.Y / all.Y : 1, fin: s.F / all.F, drag: 0.05 * (1 - s.n / all.n) + 0.3 * (1 - s.h / all.n) + 0.002, eng: 0, engX: 0, legs: [true, true, true] };
      let on = 0, x = 0; for (const e of engines) if (hp[e.cell] > 0) { on++; x += e.x; }
      D.eng = engines.length ? on / engines.length : 1; D.engX = on ? x / on : 0; legs.forEach((c, i) => { D.legs[i] = hp[c] > 0; });
      D.baseR = D.roll; D.baseP = D.pitch; D.baseY = D.yaw; suffer(D);
      R.state = D; R.whole = s.n / all.n; R.core = core.filter(c => hp[c] > 0).length / core.length; R.cabin = cabin.length ? cabin.filter(c => hp[c] > 0).length / cabin.length : 1;
      R.weak = 9; R.tear = null;
      for (const t of slices.values()) { if (t.share < 0.02 || t.full <= 0) continue; const left = t.cells.reduce((n, c) => n + (hp[c] > 0 ? t.weight(c) * (0.4 + 0.6 * hp[c]) : 0), 0) / t.full; if (left > 0.01 && left < R.weak) { R.weak = left; R.tear = t; } }
    }
    function settle(dead, v, w, spread, p, r) {
      // A wing or a body does not hang on by a thread: a cut through it with too little left gives way
      dead = dead.slice(); for (const t of slices.values()) { if (t.share < 0.02 || t.full <= 0) continue; let left = 0; for (const c of t.cells) if (hp[c] > 0) left += t.weight(c); if (left > 0 && left / t.full < (t.at === cx ? 0.26 : 0.14)) for (const c of t.cells) if (hp[c] > 0) { hp[c] = 0; dead.push(c); } }
      R.broken = true; seen.fill(0); flood(core);
      const loose = list.filter(c => hp[c] > 0 && !seen[c]), lumps = [];
      while (loose.some(c => !seen[c])) { const c = loose.find(x => !seen[x]), before = seen.slice(); flood([c]); lumps.push(loose.filter(x => seen[x] && !before[x])); }
      for (const l of lumps) for (const c of l) hp[c] = 0;
      if (dead.length) shed([dead], v, w, spread, false);
      if (lumps.length) shed(lumps, v, w, 3, true);
      hide(dead); for (const l of lumps) hide(l); if (p) scorch(p, r * 2.2);
      count(); R.lost = lumps.reduce((n, l) => n + l.length, 0);
    }
    // The split version of a mesh, drawn from the first hit on
    function own(p) {
      if (p.g) return p;
      p.g = new THREE.BufferGeometry(); for (const n in p.s.attrs) p.g.setAttribute(n, p.s.attrs[n]);
      p.live = p.s.tris.slice(); p.g.setIndex(new THREE.BufferAttribute(p.live, 1)); p.g.boundingSphere = p.whole.boundingSphere ? p.whole.boundingSphere.clone() : null; p.mesh.geometry = p.g;
      if (!inside) inside = FS.sky.patchLit(new THREE.MeshLambertMaterial({ color: 0x1c1815, side: THREE.BackSide }), { key: 'inside' });
      if (!p.mesh.material.transparent) { p.dark = new THREE.Mesh(p.g, inside); p.dark.userData.hollow = true; p.mesh.add(p.dark); }
      return p;
    }
    function scorch(p, r) {                                 // soot around a hole
      m1.identity();
      for (const q of parts) {
        if (!q.g || !q.s.attrs.color) continue; if (!q.burnt) { q.burnt = true; q.g.setAttribute('color', q.s.attrs.color.clone()); }
        const C = q.g.attributes.color, A = C.array, P = q.s.attrs.position.array; m1.copy(q.mesh.matrix).invert(); v1.copy(p).applyMatrix4(m1); let any = false;
        for (let i = 0; i < A.length; i += 3) { const x = P[i] - v1.x, y = P[i + 1] - v1.y, z = P[i + 2] - v1.z, d = x * x + y * y + z * z; if (d < r * r) { const k = 0.18 + 0.82 * Math.sqrt(d) / r; A[i] *= k; A[i + 1] *= k; A[i + 2] *= k; any = true; } }
        if (any) C.needsUpdate = true;
      }
    }
    function hide(cells) {                                  // takes the triangles of these cells out of the picture
      for (const p of parts) {
        let any = false;
        for (const c of cells) for (let i = p.s.from[c]; i < p.s.from[c + 1]; i++) { own(p); any = true; const t = p.s.of[i] * 3; p.live[t] = p.live[t + 1] = p.live[t + 2] = 0; }
        if (any) p.g.index.needsUpdate = true;
      }
      for (const h of hangers) if (h.cell >= 0 && h.vis && hp[h.cell] <= 0) { h.vis = false; h.c.visible = false; h.c.scale.setScalar(1e-4); }
    }
    // Turns cells into tumbling pieces that use the plane's own triangles
    function shed(lumps, v, w, spread, big) {
      const got = lumps.map(l => { const r = []; for (const p of parts) { const b = [], T = p.s.tris; for (const c of l) for (let i = p.s.from[c]; i < p.s.from[c + 1]; i++) { const t = p.s.of[i] * 3; b.push(T[t], T[t + 1], T[t + 2]); } if (b.length) r.push([own(p), b]); } return r; });
      lumps.forEach((l, i) => {
        if (!got[i].length || pieces.length > 40) return;
        const c = new V3(); for (const k of l) c.add(v1.set(cx(k), cy(k), cz(k))); c.divideScalar(l.length);
        const g = new THREE.Group(), body = new THREE.Group(); g.add(body); body.position.copy(c).negate(); let r = 0; for (const k of l) r = Math.max(r, v1.set(cx(k), cy(k), cz(k)).distanceTo(c));
        for (const [p, b] of got[i]) { const q = new THREE.BufferGeometry(); for (const n in p.g.attributes) q.setAttribute(n, p.g.attributes[n]); q.setIndex(b); for (const mat of p.mesh.material.transparent ? [p.mesh.material] : [p.mesh.material, inside || p.mesh.material]) { const m = new THREE.Mesh(q, mat); m.position.copy(p.mesh.position); m.quaternion.copy(p.mesh.quaternion); m.scale.copy(p.mesh.scale); m.frustumCulled = false; m.castShadow = mat !== inside; body.add(m); } }
        const at = v2.copy(c).applyQuaternion(group.quaternion), arm = v3.copy(w || v1.set(0, 0, 0)).applyQuaternion(group.quaternion).cross(at);
        scene.add(g);
        pieces.push({ g, c: c.clone(), p: new V3(group.position.x + FS.origin.x + at.x, group.position.y + at.y, group.position.z + FS.origin.z + at.z), v: new V3(v.x + arm.x + rnd(-1, 1) * spread, v.y + arm.y + rnd(-0.3, 1) * spread, v.z + arm.z + rnd(-1, 1) * spread), q: group.quaternion.clone(), axis: new V3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize(), spin: rnd(1, 4) * (big ? 1 : 3), r: Math.max(0.15, r * 0.35), life: big ? 24 : 5, light: big ? 0.0035 : 0.02, smoke: big && l.length > 14 ? 0 : 1e9, geo: g });
      });
    }
    return R;
  }

  // ---------- pieces in the air and on the ground ----------
  const pieces = [], gnd = { h: 0, nx: 0, ny: 1, nz: 0, water: false };
  let scene = null, world = null;
  function drop(i) { const p = pieces[i]; scene.remove(p.g); p.g.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); pieces.splice(i, 1); }
  function update(dt, puff) {
    for (let i = pieces.length - 1; i >= 0; i--) {
      const p = pieces[i]; p.life -= dt; if (p.life <= 0) { drop(i); continue; }
      if (dt > 0) {
        const s = p.v.length(); p.v.multiplyScalar(1 / (1 + p.light * s * dt)); p.v.y -= 9.81 * dt; p.v.addScaledVector(v1.copy(p.axis).cross(p.v), 0.12 * dt); p.p.addScaledVector(p.v, dt);   // light, flat pieces flutter
        q1.setFromAxisAngle(p.axis, p.spin * dt); p.q.premultiply(q1).normalize();
        world.ground(p.p.x, p.p.z, gnd);
        if (p.p.y < gnd.h + p.r) {
          if (gnd.water) { drop(i); continue; }
          p.p.y = gnd.h + p.r; const n = v1.set(gnd.nx, gnd.ny, gnd.nz), into = p.v.dot(n); if (into < 0) p.v.addScaledVector(n, -1.28 * into);
          const k = Math.exp(-(into < -2 ? 6 : 2.2) * dt); p.v.x *= k; p.v.z *= k; p.spin *= Math.exp(-3 * dt); if (p.v.lengthSq() < 0.6) { p.v.set(0, 0, 0); p.spin = 0; }
        }
        if ((p.smoke -= dt) <= 0 && p.life > 9) { p.smoke = 0.06; puff(p.p.x, p.p.y, p.p.z, 0, 1.5, 0, 1.8, 1, 5, 0.09, 0.085, 0.08, 0.5); }
      }
      p.g.position.set(p.p.x - FS.origin.x, p.p.y, p.p.z - FS.origin.z); p.g.quaternion.copy(p.q);
    }
  }
  // prepare: does the slow part ahead of time, while a loading screen is up
  FS.damage = { rig, forget: R => shared.delete(R.key), update, pieces, create(s, w) { scene = s; world = w; }, sweep(on) { for (let i = pieces.length - 1; i >= 0; i--) if (on(pieces[i].p.x, pieces[i].p.z)) drop(i); }, clear() { while (pieces.length) drop(0); } };
})();
