// Craters in the ground, and buildings that come down as pieces of themselves. ground.js decides what breaks; this file moves it.
// A crater is a bowl that the shader works out pixel by pixel on a flat disc, plus a real dent in world.ground(), so wheels, bombs and rubble drop into it.
// A building is cut into 8 to 30 blocks: its own walls and roof, with a floor and an inner wall inside each. They are stiff bodies with weight, spin,
// friction and knocks against each other. When all lie still they become one mesh, which costs one draw and no more work.
(function () {
  'use strict';
  const V3 = THREE.Vector3, G = 9.81, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), rnd = (a, b) => a + Math.random() * (b - a);
  const QUALITY = { high: { blocks: 30, most: 150, piles: 40 }, medium: { blocks: 24, most: 100, piles: 28 }, low: { blocks: 16, most: 56, piles: 16 }, potato: { blocks: 8, most: 24, piles: 8 } };
  const DEEP = 0.5, WIDE = 1.9, PITS = 64;                    // depth of a crater and reach of the thrown-out earth, as shares of its radius
  let st = null;

  // ---------- craters ----------
  const rim = r => r < 0.86 || r > WIDE ? 0 : r < 1.06 ? 0.13 * (r - 0.86) / 0.2 : 0.13 * Math.pow((WIDE - r) / (WIDE - 1.06), 2.2);
  function dent(x, z, out) {
    let best = 0, gx = 0, gz = 0;
    for (const p of st.pits) {
      const dx = x - p.x, dz = z - p.z, R = p.r; if (dx > R * WIDE || dx < -R * WIDE || dz > R * WIDE || dz < -R * WIDE) continue;
      const r = Math.hypot(dx, dz) / R; if (r > WIDE) continue; const h = R * ((r < 1 ? -DEEP * (1 - r * r) : 0) + rim(r));
      if (h < best || best === 0) { best = h; const s = r < 1 ? 2 * DEEP * r : 0, l = r * R || 1; gx = s * dx / l; gz = s * dz / l; }          // the deepest one counts
    }
    if (!best || out.water) return; out.h += best;
    const nx = out.nx / out.ny - gx, nz = out.nz / out.ny - gz, l = 1 / Math.sqrt(nx * nx + nz * nz + 1); out.nx = nx * l; out.ny = l; out.nz = nz * l;
  }
  // from: 0 = the whole disc (far craters, painted), 1 = only the ring outside the hole
  function pitShape(from) {
    const R = from ? [0.985, 1.06, 1.22, 1.5, WIDE] : [0, 0.45, 0.86, 0.96, 1.06, 1.22, 1.5, WIDE], n = 32, pos = [], ix = [];
    R.forEach((r, k) => { for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, u = r > 0.9 && r < 1.8 ? 0.8 + 0.4 * FS.C.hash2f(i, k, 5) : 1; pos.push(Math.cos(a) * r, rim(r) * u, Math.sin(a) * r); if (k) { const j = (i + 1) % n, a0 = (k - 1) * n; ix.push(a0 + i, a0 + j, k * n + j, a0 + i, k * n + j, k * n + i); } } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((v, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(ix); return g;
  }
  // The bowl of a near crater: real, a little wider than the hole in the ground, with a skirt under its raised rim so no light comes through
  function bowlShape() {
    const R = [0, 0.16, 0.32, 0.48, 0.64, 0.78, 0.9, 1.02, 1.05], n = 32, pos = [], ix = [], y = r => r > 1.03 ? -0.35 : (r < 1 ? -DEEP * (1 - r * r) : 0) + rim(r);
    R.forEach((r, k) => { for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, u = k && k < 7 ? (FS.C.hash2f(i, k, 9) - 0.5) * 0.035 : 0; pos.push(Math.cos(a) * r, y(r) + u, Math.sin(a) * r); if (k) { const j = (i + 1) % n, a0 = (k - 1) * n; ix.push(a0 + i, k * n + j, a0 + j, a0 + i, k * n + i, k * n + j); } } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
  }
  function bowlMaterial() {
    return FS.sky.patchLit(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), { key: 'bowl', vertexPars: '\nuniform vec3 uSunDir;\nvarying vec3 vD, vSun;\nvarying float vK;\n', vertexMain: `
  mat3 cm = mat3(instanceMatrix); float cr = max(length(cm[0]), 1e-4); vD = position; vSun = transpose(cm) * uSunDir / cr; vK = instanceMatrix[3].x * 0.37;
`, fragPars: '\nvarying vec3 vD, vSun;\nvarying float vK;\n' + EARTH, fragColor: `
  float hr = length(vD.xz), hn = pitE(vD.xz * 5.0 + fract(vK) * 40.0);
  vec3 soil = mix(vec3(0.03, 0.025, 0.02), vec3(0.17, 0.12, 0.076), smoothstep(0.15, 0.95, hr)) * (0.55 + 0.9 * hn);
  vec2 e = vD.xz + vSun.xz * (-vD.y / max(vSun.y, 0.06)); soil *= 0.38 + 0.62 * (1.0 - smoothstep(0.9, 1.08, length(e)));
  diffuseColor = vec4(soil, 1.0);
` });
  }
  const EARTH = 'float pitH(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }\nfloat pitS(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(pitH(i), pitH(i + vec2(1.0, 0.0)), f.x), mix(pitH(i + vec2(0.0, 1.0)), pitH(i + vec2(1.0, 1.0)), f.x), f.y); }\nfloat pitE(vec2 p) { return 0.5 * pitS(p) + 0.3 * pitS(p * 2.7 + 5.0) + 0.2 * pitS(p * 7.3 + 11.0); }\n';
  function pitMaterial() {
    const m = new THREE.MeshLambertMaterial({}); m.blending = THREE.CustomBlending; m.depthWrite = false; m.side = THREE.DoubleSide; m.polygonOffset = true; m.polygonOffsetFactor = -3; m.polygonOffsetUnits = -12;
    return FS.sky.patchLit(m, { key: 'pit', pull: true, vertexPars: '\nuniform vec3 uSunDir;\nvarying vec3 vD, vDir, vSun, vCx, vCz;\n', vertexMain: `
  mat3 cm = mat3(instanceMatrix); float cr = max(length(cm[0]), 1e-4);
  vD = position; vCx = cm[0] / cr; vCz = cm[2] / cr;
  vDir = transpose(cm) * ((modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz - cameraPosition) / (cr * cr);
  vSun = transpose(cm) * uSunDir / cr;
`, fragPars: '\nvarying vec3 vD, vDir, vSun, vCx, vCz;\nvec3 pitN;\nfloat pitH(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }\nfloat pitS(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(pitH(i), pitH(i + vec2(1.0, 0.0)), f.x), mix(pitH(i + vec2(0.0, 1.0)), pitH(i + vec2(1.0, 1.0)), f.x), f.y); }\nfloat pitE(vec2 p) { return 0.5 * pitS(p) + 0.3 * pitS(p * 2.7 + 5.0) + 0.2 * pitS(p * 7.3 + 11.0); }\n', fragColor: `
  float pr = length(vD.xz), pa = atan(vD.z, vD.x), pn = pitE(vD.xz * 6.0 + vCx.x * 40.0);
  pitN = vec3(0.0, 1.0, 0.0);
  vec3 soil = mix(vec3(0.15, 0.105, 0.066), vec3(0.075, 0.055, 0.038), 0.5 + 0.5 * sin(pa * 9.0 + pr * 7.0)) * (0.82 + 0.36 * pn);
  float palpha;
  if (pr < 1.0) {                                  // where does the eye meet the bowl under this point?
    vec3 d = normalize(vDir); float a = ${DEEP} * dot(d.xz, d.xz), b = 2.0 * ${DEEP} * dot(vD.xz, d.xz) - d.y, c = ${DEEP} * (pr * pr - 1.0) - vD.y;
    float t = -2.0 * c / max(b + sqrt(max(b * b - 4.0 * a * c, 0.0)), 1e-4); vec3 h = vD + d * t; float hr = length(h.xz);
    pitN = normalize(vec3(-2.0 * ${DEEP} * h.x, 1.0, -2.0 * ${DEEP} * h.z));
    float hn = pitE(h.xz * 5.0 + vCx.x * 40.0); pitN = normalize(pitN + vec3(pitS(h.xz * 9.0) - 0.5, 0.0, pitS(h.zx * 9.0 + 3.0) - 0.5) * 0.7);
    soil = mix(vec3(0.03, 0.025, 0.02), vec3(0.17, 0.12, 0.076), smoothstep(0.15, 0.95, hr)) * (0.55 + 0.9 * hn);
    vec2 e = h.xz + vSun.xz * (-h.y / max(vSun.y, 0.06)); soil *= 0.38 + 0.62 * (1.0 - smoothstep(0.9, 1.08, length(e)));       // the far wall keeps the sun out
    palpha = 1.0;
  } else {
    float ray = 0.5 + 0.28 * sin(pa * 7.0 + vCx.x * 9.0) + 0.22 * sin(pa * 17.0 + 2.0);
    pitN = normalize(vec3(vD.x, 5.0, vD.z)); palpha = 0.96 * (1.0 - smoothstep(1.05 + 0.25 * ray, 1.25 + 0.65 * ray, pr)); soil *= 0.8;
  }
  diffuseColor = vec4(soil, palpha);
`, fragNormal: '\n normal = normalize((viewMatrix * vec4(vCx * pitN.x + cross(vCz, vCx) * pitN.y + vCz * pitN.z, 0.0)).xyz);\n' });
  }
  const mt = new THREE.Matrix4(), qa = new THREE.Quaternion(), va = new V3(), vb = new V3(), UP = new V3(0, 1, 0), gnd = { h: 0, nx: 0, ny: 1, nz: 0, water: false };
  function crater(x, z, r) {
    if (!st) return; st.flat(x, z, gnd); if (gnd.water || gnd.h < 0.6) return;
    for (const p of st.pits) if (Math.hypot(p.x - x, p.z - z) < 0.35 * p.r && r <= p.r * 1.2) { p.r = Math.min(Math.max(p.r, r) * 1.05, 8); st.moved = true; return; }                // the same place again: it grows
    st.pits.push({ x, y: gnd.h, z, r, nx: gnd.nx, ny: gnd.ny, nz: gnd.nz }); if (st.pits.length > PITS) st.pits.shift(); st.moved = true;
  }
  function drawPits() {
    const P = FS.sky.PIT, far = p => Math.hypot(p.x - st.cam.x, p.z - st.cam.z), near = st.pits.slice().sort((a, b) => far(a) - far(b)).filter((p, i) => i < 12 && far(p) < 2500), n = [0, 0, 0];
    for (const p of st.pits) {
      qa.setFromUnitVectors(UP, va.set(p.nx, p.ny, p.nz)); mt.compose(vb.set(p.x - FS.origin.x, p.y + 0.05, p.z - FS.origin.z), qa, va.set(p.r, p.r, p.r)); const k = near.includes(p);
      if (k) { st.ring.setMatrixAt(n[1]++, mt); mt.elements[13] -= 0.05; st.bowl.setMatrixAt(n[2]++, mt); } else st.mesh.setMatrixAt(n[0]++, mt);
    }
    [st.mesh, st.ring, st.bowl].forEach((m, i) => { m.count = n[i]; m.visible = n[i] > 0; m.instanceMatrix.needsUpdate = true; });
    if (P) { P.n.value = near.length; near.forEach((p, i) => P.at.value[i].set(p.x - FS.origin.x, p.z - FS.origin.z, (p.r * 0.985) ** 2)); } st.moved = false;
  }

  // ---------- cutting ----------
  // A corner of a triangle while it is cut: place (3), normal (3), colour (3), wall texture (3), distance (1)
  const NV = 13, along = (v, ax) => ax === 1 ? v[1] : ax === 0 ? v[0] * st.c + v[2] * st.s : v[2] * st.c - v[0] * st.s;
  function split(poly, ax, at) {                              // [part below the plane, part above]
    const lo = [], hi = []; let a = poly[poly.length - 1], da = along(a, ax) - at;
    for (const b of poly) {
      const db = along(b, ax) - at;
      if (da < 0 !== db < 0) { const t = da / (da - db), m = new Float32Array(NV); for (let i = 0; i < NV; i++) m[i] = a[i] + (b[i] - a[i]) * t; lo.push(m); hi.push(m); }
      (db < 0 ? lo : hi).push(b); a = b; da = db;
    }
    return [lo.length > 2 ? lo : null, hi.length > 2 ? hi : null];
  }
  function slices(polys, ax, a, step, n) {
    const out = Array.from({ length: n }, () => []);
    for (let p of polys) for (let i = 0; i < n && p; i++) { if (i === n - 1) { out[i].push(p); break; } const [lo, hi] = split(p, ax, a + step * (i + 1)); if (lo) out[i].push(lo); p = hi; }
    return out;
  }
  const INNER = ['#8D867B', '#A39C90', '#7C766C', '#9A8F80'];
  // d: triangles {P, N, K, T, F, I} round their foot (0, 0, 0). rot: how the building stands. Returns blocks [{geometry data, middle, half sizes}]
  // fine: more and smaller blocks, for a hole in a building that stays up
  function cut(d, rot, most, fine) {
    st.c = Math.cos(rot); st.s = Math.sin(rot); const polys = [], lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    if (d.I.length > 12000) return [];
    for (let t = 0; t < d.I.length; t += 3) {
      const p = []; for (let q = 0; q < 3; q++) { const i = d.I[t + q], v = new Float32Array(NV); for (let k = 0; k < 3; k++) { v[k] = d.P[i * 3 + k]; v[3 + k] = d.N[i * 4 + k]; v[6 + k] = d.K[i * 4 + k]; v[9 + k] = d.T[i * 3 + k]; } if (v[1] < -0.4) v[1] = -0.4; v[12] = d.F[i * 4]; p.push(v); for (let k = 0; k < 3; k++) { const x = along(v, k); lo[k] = Math.min(lo[k], x); hi[k] = Math.max(hi[k], x); } }
      polys.push(p);
    }
    const L = [0, 1, 2].map(k => Math.max(0.3, hi[k] - lo[k])), size = Math.max(2.2, Math.cbrt(L[0] * L[1] * L[2] / most)), n = L.map((l, k) => clamp(Math.round(l / size), 1, k === 1 ? fine ? 14 : 8 : fine ? 7 : 5));
    while (n[0] * n[1] * n[2] > most) { let k = 0; for (let i = 1; i < 3; i++) if (n[i] / L[i] > n[k] / L[k]) k = i; if (n[k] < 2) k = n.indexOf(Math.max(...n)); n[k]--; }
    const S = L.map((l, k) => l / n[k]), out = [], flat = slices(polys, 0, lo[0], S[0], n[0]);
    flat.forEach((a, i) => slices(a, 1, lo[1], S[1], n[1]).forEach((b, j) => slices(b, 2, lo[2], S[2], n[2]).forEach((c, k) => {
      if (!c.length) return;                                  // nothing of the outside here: the middle of a big hall
      const u = lo[0] + (i + 0.5) * S[0], w = lo[2] + (k + 0.5) * S[2], mid = [u * st.c - w * st.s, lo[1] + (j + 0.5) * S[1], u * st.s + w * st.c], h = S.map(s => s / 2), g = new st.Shape(); g.far = 90;
      for (const p of c) { const first = g.n; for (const v of p) { g.k = [v[6] / 255, v[7] / 255, v[8] / 255]; const m = g.vert(v[0] - mid[0], v[1] - mid[1], v[2] - mid[2], 0, 0, 0, v[9], v[10], Math.round(v[11])); g.N[m * 4] = v[3]; g.N[m * 4 + 1] = v[4]; g.N[m * 4 + 2] = v[5]; } for (let q = 1; q < p.length - 1; q++) g.tri(first, first + q, first + q + 1); }
      // floor and one inner wall, only as far as the outside of the building reaches in this block, or on toward its middle
      const skin = [g.n, g.m], B = [0, 1, 2].map(a => { let q = 1e9, Q = -1e9; for (const p of c) for (const v of p) { const t = along(v, a); q = Math.min(q, t); Q = Math.max(Q, t); } const N = [i, j, k][a], m = lo[a] + (N + 0.5) * S[a], at = N * 2 + 1 - n[a]; if (a !== 1) { if (at < 0) Q = m + h[a]; if (at > 0) q = m - h[a]; } return [clamp(q - m, -h[a], h[a]) + 0.12, clamp(Q - m, -h[a], h[a]) - 0.12]; });
      const [x0, x1] = B[0], [z0, z1] = B[2], y0 = -h[1], y1 = B[1][1]; g.place(0, 0, 0, rot);
      if (x1 - x0 > 0.6 && z1 - z0 > 0.6 && y1 - y0 > 0.6) {
        const wall = Math.min(0.3, (x1 - x0) * 0.2), xm = (x0 + x1) / 2, zm = (z0 + z1) / 2, top = y0 + (y1 - y0) * rnd(0.6, 0.97); g.color(INNER[(i + j * 2 + k) % 4]); g.box(x0, y0, z0, x1, y0 + Math.min(0.35, h[1] * 0.4), z1); g.poly([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]]);
        g.color(INNER[(i * 3 + j + k + 1) % 4]); if ((i + j + k) & 1) g.box(xm - wall / 2, y0, z0, xm + wall / 2, top, z1); else g.box(x0, y0, zm - wall / 2, x1, top, zm + wall / 2);
      }
      const o = g.out(); g.far = 255; out.push({ o, mid, h, i, j, k, skin });
    })));
    return out;
  }

  // ---------- moving ----------
  // x, y, z: foot of the building; data: its triangles; hit: {x, y, z, r, dmg} of the explosion or null; dx, dz: the way it was pushed. start: {q, w, v} when it was already falling
  function collapse(o, data, hit, dx, dz, start) {
    if (!st || !data) return false; const cam = st.cam; if (Math.hypot(o.x - cam.x, o.z - cam.z) > 4200) return false;
    if (data.I.length > 12000 || st.wait.length > 14) return false;
    st.wait.push([{ x: o.x, y: o.y, z: o.z, rot: o.rot, h: o.h }, data, hit && Object.assign({}, hit), dx, dz, start]); return true;
  }
  // Cutting takes a few milliseconds a building: when a street goes down at once, it is spread over the next frames, under the dust
  function build(o, data, hit, dx, dz, start) {
    launch(o, cut(data, start ? 0 : o.rot, st.q.blocks), hit, dx, dz, start);
  }
  function launch(o, list, hit, dx, dz, start) {
    if (!list.length) return;
    while (st.live && st.live + list.length > st.q.most) { const a = st.groups.find(g => !g.done); if (!a) break; settle(a); }
    const g = { x: o.x, y: o.y, z: o.z, b: [], t: 0, done: false, mesh: null, boom: 0 }, l = Math.hypot(dx, dz) || 1;
    for (const { o: geo, mid, h, out } of list) {
      const mesh = new THREE.Mesh(st.toGeometry(geo), st.stuff), k2 = (h[0] * h[0] + h[1] * h[1] + h[2] * h[2]) * 0.4, b = { mesh, geo, p: new V3(mid[0], mid[1], mid[2]), v: new V3(), w: new V3(rnd(-0.3, 0.3), rnd(-0.2, 0.2), rnd(-0.3, 0.3)), q: new THREE.Quaternion(), h, k2, m: h[0] * h[1] * h[2], r: Math.min(Math.cbrt(h[0] * h[1] * h[2]) * 0.66, h[1] * 1.05), still: 0, flat: 1, c: [] };
      const c = start ? 1 : Math.cos(o.rot), s = start ? 0 : Math.sin(o.rot); for (let i = 0; i < 8; i++) { const x = (i & 1 ? 1 : -1) * h[0] * 0.95, y = (i & 2 ? 1 : -1) * h[1] * 0.95, z = (i & 4 ? 1 : -1) * h[2] * 0.95; b.c.push(new V3(x * c - z * s, y, x * s + z * c)); }
      if (start) { b.p.applyQuaternion(start.q); b.q.copy(start.q); b.v.copy(start.w).cross(b.p).add(start.v); b.w.copy(start.w).multiplyScalar(0.6); }
      b.p.x += o.x; b.p.y += o.y; b.p.z += o.z;
      if (hit) {                                              // light blocks near the bang fly far, heavy ones hardly move
        va.set(b.p.x - hit.x, b.p.y - hit.y + 2, b.p.z - hit.z); const d = va.length() || 1, k = Math.min(17, clamp(hit.dmg * 0.26 * Math.max(0, 1 - d / (hit.r * 1.3)), 0, 34) / Math.sqrt(Math.max(1, b.m * 0.6))); b.v.addScaledVector(va, k / d); b.v.y += k * 0.2; b.w.x += rnd(-1, 1) * k * 0.2; b.w.z += rnd(-1, 1) * k * 0.2;
      } else if (!start) { b.v.x += dx / l * rnd(0.4, 2); b.v.z += dz / l * rnd(0.4, 2); }
      if (!start) { const f = rnd(0.02, 0.1) * Math.sqrt(Math.max(0, mid[1])); b.v.x += mid[0] * f; b.v.z += mid[2] * f; }                // the top leans out while it comes down
      if (out) { b.v.x += out[0]; b.v.z += out[1]; }                             // clear of the part that still stands
      mesh.receiveShadow = true; mesh.castShadow = false; st.group.add(mesh); g.b.push(b);
    }
    st.live += g.b.length; st.groups.push(g); place(g);
  }
  // Hard knocks press a block flat: rooms fold up, so a pile is far lower than the house was
  function crush(b, k) { if (b.flat < 0.42) return; b.flat *= k; b.h = [b.h[0], b.h[1] * k, b.h[2]]; b.r *= Math.sqrt(k); for (const c of b.c) c.y *= k; b.mesh.scale.y = b.flat; }
  const r1 = new V3(), n1 = new V3(), rv = new V3(), tq = new V3(), t1 = new V3();
  function knock(b, r, n, j) { b.v.addScaledVector(n, j); b.w.addScaledVector(tq.copy(r).cross(n), j / b.k2); }        // j: push per kilogram
  function step(g, dt) {
    let awake = 0, worst = 0;
    for (const b of g.b) { let hard = 0;
      if (b.still > 0.7) continue; awake++;
      b.v.y -= G * dt; const air = Math.exp(-0.05 * dt), turn = Math.exp(-0.25 * dt); b.v.multiplyScalar(air); b.w.multiplyScalar(turn);
      const sp = b.w.length(); if (sp > 9) b.w.multiplyScalar(9 / sp);
      b.p.addScaledVector(b.v, dt); const q = b.q, w = b.w, x = q.x, y = q.y, z = q.z, o = q.w, h = 0.5 * dt; q.set(x + h * (o * w.x + w.y * z - w.z * y), y + h * (o * w.y + w.z * x - w.x * z), z + h * (o * w.z + w.x * y - w.y * x), o - h * (x * w.x + y * w.y + z * w.z)).normalize();
      st.world.ground(b.p.x, b.p.z, gnd); n1.set(gnd.nx, gnd.ny, gnd.nz); const base = gnd.h * gnd.ny; let deep = 0, touch = 0;
      if (b.p.y - gnd.h > (b.h[0] + b.h[1] + b.h[2]) * 1.1) { b.still = 0; continue; }
      for (const c of b.c) {
        r1.copy(c).applyQuaternion(b.q); const d = (r1.x * n1.x + (b.p.y + r1.y) * n1.y + r1.z * n1.z) - base; if (d > 0) continue; touch++; deep = Math.max(deep, -d);
        rv.copy(b.w).cross(r1).add(b.v); const vn = rv.dot(n1); if (vn >= 0) continue; worst = Math.min(worst, vn); hard = Math.min(hard, vn);
        const j = -(vn < -3 ? 1.18 : 1) * vn / (1 + tq.copy(r1).cross(n1).lengthSq() / b.k2); knock(b, r1, n1, j);
        rv.addScaledVector(n1, -vn); const vt = rv.length(); if (vt > 1e-3) { t1.copy(rv).multiplyScalar(-1 / vt); knock(b, r1, t1, Math.min(0.75 * j, vt / (1 + tq.copy(r1).cross(t1).lengthSq() / b.k2))); }
      }
      if (hard < -4.5) crush(b, 0.72);
      if (deep > 0) b.p.y += Math.min(deep, 0.6) * 0.45; if (touch) b.w.multiplyScalar(Math.exp(-1.6 * dt));
      if (touch > 1 && b.v.lengthSq() + b.w.lengthSq() * b.k2 < 0.35) b.still += dt; else if (touch || b.near) b.still = Math.max(0, b.still - dt * 0.5); else b.still = 0;
    }
    // block against block, as balls: enough to pile up instead of sinking into each other
    for (let i = 0; i < g.b.length; i++) { const a = g.b[i]; for (let k = i + 1; k < g.b.length; k++) {
      const b = g.b[k]; if (a.still > 0.7 && b.still > 0.7) continue; const R = a.r + b.r, dx = b.p.x - a.p.x, dy = b.p.y - a.p.y, dz = b.p.z - a.p.z, dd = dx * dx + dy * dy + dz * dz; if (dd >= R * R || dd < 1e-6) continue;
      const d = Math.sqrt(dd), nx = dx / d, ny = dy / d, nz = dz / d, A = b.still > 0.7 ? 1 : a.still > 0.7 ? 0 : b.m / (a.m + b.m), B = 1 - A, over = (R - d) * 0.25, vn = (b.v.x - a.v.x) * nx + (b.v.y - a.v.y) * ny + (b.v.z - a.v.z) * nz;
      a.p.x -= nx * over * A; a.p.y -= ny * over * A; a.p.z -= nz * over * A; b.p.x += nx * over * B; b.p.y += ny * over * B; b.p.z += nz * over * B;
      if (vn < 0) { const j = -1.1 * vn; a.v.x -= nx * j * A; a.v.y -= ny * j * A; a.v.z -= nz * j * A; b.v.x += nx * j * B; b.v.y += ny * j * B; b.v.z += nz * j * B; const s = 0.12 * j; a.w.x += rnd(-s, s) * A; a.w.z += rnd(-s, s) * A; b.w.x += rnd(-s, s) * B; b.w.z += rnd(-s, s) * B; if (vn < -5) { if (Math.abs(ny) > 0.5) crush(ny > 0 ? a : b, 0.78); if (a.still > 0.7 && B > 0) a.still = 0; if (b.still > 0.7) b.still = 0; } }
      else { a.v.multiplyScalar(0.985); b.v.multiplyScalar(0.985); }                                                       // resting on each other
      if (g.t > 3 && a.v.lengthSq() < 0.5 && b.v.lengthSq() < 0.5) { a.still += dt * 0.5; b.still += dt * 0.5; }
    } }
    if (worst < -7 && g.t - g.boom > 0.35) { g.boom = g.t; const b = g.b[Math.floor(Math.random() * g.b.length)]; st.dust(b.p.x, b.p.y - b.h[1], b.p.z, 3, b.r * 2.4, 0.4, 0.37, 0.33); if (g.t < 3) FS.sound.thud(Math.hypot(b.p.x - st.cam.x, b.p.y - st.cam.y, b.p.z - st.cam.z)); }
    return awake;
  }
  function place(g) { if (g.done) { g.mesh.position.set(g.x - FS.origin.x, g.y, g.z - FS.origin.z); return; } for (const b of g.b) { b.mesh.position.set(b.p.x - FS.origin.x, b.p.y, b.p.z - FS.origin.z); b.mesh.quaternion.copy(b.q); } }
  // All still: one mesh out of the blocks
  function settle(g) {
    if (g.done) return; const data = join(g); for (const b of g.b) { b.mesh.geometry.dispose(); st.group.remove(b.mesh); }
    g.mesh = new THREE.Mesh(st.toGeometry(data), st.stuff); g.mesh.receiveShadow = true; st.group.add(g.mesh); st.live -= g.b.length; g.b = []; g.done = true; place(g);
    const old = st.groups.filter(q => q.done); if (old.length > st.q.piles) drop(old[0]);
  }
  function join(g) {
    let n = 0, m = 0; for (const b of g.b) { n += b.geo.P.length / 3; m += b.geo.I.length; }
    const P = new Float32Array(n * 3), N = new Int8Array(n * 4), K = new Uint8Array(n * 4), T = new Float32Array(n * 3), F = new Uint8Array(n * 4), I = n > 65535 ? new Uint32Array(m) : new Uint16Array(m), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; let a = 0, e = 0;
    for (const b of g.b) {
      const o = b.geo, c = o.P.length / 3; 
      for (let i = 0; i < c; i++) { va.set(o.P[i * 3], o.P[i * 3 + 1] * b.flat, o.P[i * 3 + 2]).applyQuaternion(b.q); const v = [va.x + b.p.x - g.x, va.y + b.p.y - g.y, va.z + b.p.z - g.z]; for (let k = 0; k < 3; k++) { P[(a + i) * 3 + k] = v[k]; lo[k] = Math.min(lo[k], v[k]); hi[k] = Math.max(hi[k], v[k]); } va.set(o.N[i * 4], o.N[i * 4 + 1], o.N[i * 4 + 2]).applyQuaternion(b.q); N[(a + i) * 4] = va.x; N[(a + i) * 4 + 1] = va.y; N[(a + i) * 4 + 2] = va.z; }
      K.set(o.K, a * 4); T.set(o.T, a * 3); F.set(o.F, a * 4); for (let i = 0; i < o.I.length; i++) I[e + i] = o.I[i] + a; a += c; e += o.I.length;
    }
    return { P, N, K, T, F, I, lo, hi };
  }
  function drop(g) { if (g.mesh) { st.group.remove(g.mesh); g.mesh.geometry.dispose(); } for (const b of g.b) { st.group.remove(b.mesh); b.mesh.geometry.dispose(); } st.live -= g.b.length; st.groups.splice(st.groups.indexOf(g), 1); }

  // ---------- a building that is hit but stays up ----------
  // e: {o: its box, left: the blocks that stand, all: how many there were, floors: how many in each layer, mesh}
  const local = (o, x, z) => { const c = Math.cos(o.rot), s = Math.sin(o.rot), X = x - o.x, Z = z - o.z; return [X * c + Z * s, Z * c - X * s]; };
  const NONE = new THREE.Quaternion();
  function open(o, data) {
    if (!st || !data || Math.hypot(o.x - st.cam.x, o.z - st.cam.z) > 4200 || st.bitten.length > 40) return null; const left = cut(data, o.rot, st.q.blocks * 3, true); if (left.length < 6) return null;
    const e = { o: { x: o.x, y: o.y, z: o.z, rot: o.rot, w: o.w, d: o.d, h: o.h }, left, all: left.length, floors: [], mesh: null, on: true }; for (const b of left) { b.at = [b.mid[0] * Math.cos(o.rot) + b.mid[2] * Math.sin(o.rot), b.mid[1], b.mid[2] * Math.cos(o.rot) - b.mid[0] * Math.sin(o.rot)]; e.floors[b.j] = (e.floors[b.j] || 0) + 1; const [n, m] = b.skin, q = b.o; b.shell = { P: q.P.slice(0, n * 3), N: q.N.slice(0, n * 4), K: q.K.slice(0, n * 4), T: q.T.slice(0, n * 3), F: q.F.slice(0, n * 4), I: q.I.slice(0, m) }; } st.bitten.push(e); return e;
  }
  // Takes out what lies within r of the hit, then everything that has nothing under it any more. Returns the share that still stands
  function bite(e, hit, r) {
    const o = e.o, [u, v] = local(o, hit.x, hit.z), hx = clamp(u, -o.w / 2, o.w / 2), hy = clamp(hit.y - o.y, 0, o.h), hz = clamp(v, -o.d / 2, o.d / 2), off = Math.hypot(u - hx, hit.y - o.y - hy, v - hz); r -= off; if (r <= 0) return e.left.length / e.all;
    let near = null, best = 1e9; const gone = new Set();
    for (const b of e.left) { const a = b.at, d = Math.hypot(Math.max(0, Math.abs(a[0] - hx) - b.h[0] * 0.6), Math.max(0, Math.abs(a[1] - hy) - b.h[1] * 0.6), Math.max(0, Math.abs(a[2] - hz) - b.h[2] * 0.6)); if (d < best) { best = d; near = b; } if (d < r) gone.add(b); }
    if (!gone.size) { if (best > r + 6) return e.left.length / e.all; gone.add(near); }
    const key = b => b.i + b.j * 16 + b.k * 256, held = new Set(), first = new Set(gone); let broken = false;
    for (let j = 0; j < e.floors.length; j++) {
      const row = e.left.filter(b => b.j === j && !gone.has(b)); if (broken) { for (const b of row) gone.add(b); continue; }
      const sure = row.filter(b => j === 0 || held.has(key(b) - 16)); for (const b of sure) held.add(key(b));
      for (const b of row) if (!held.has(key(b))) { if ([-1, 1, -256, 256].some(q => sure.some(s => key(s) === key(b) + q))) b.hung = true; else gone.add(b); }         // a floor may hang over the hole by one room
      for (const b of row) if (b.hung) { b.hung = false; held.add(key(b)); }
      if (e.floors[j] && row.filter(b => held.has(key(b))).length < e.floors[j] * 0.34) broken = true;                       // too little left to carry what is above
    }
    const keep = e.left.filter(b => !gone.has(b)); if (keep.length < e.all * 0.5) return 0; e.left = keep;
    for (const b of e.left) if (!b.bare) for (const q of gone) if (Math.abs(q.i - b.i) + Math.abs(q.j - b.j) + Math.abs(q.k - b.k) < 3) { b.bare = true; break; }          // rooms show only next to the hole
    const l = Math.hypot(hx / o.w, hz / o.d) || 1, c = Math.cos(o.rot), s = Math.sin(o.rot), ex = hx / o.w / l || 1, ez = hz / o.d / l, dx = ex * c - ez * s, dz = ex * s + ez * c, fall = [];
    for (const b of gone) { const t = Math.sqrt(2 * Math.max(1, b.mid[1]) / 9.8), way = (Math.abs(ex) * o.w + Math.abs(ez) * o.d) / 2 - (b.at[0] * ex + b.at[2] * ez) + 3, k = Math.min(9, Math.max(0, way) / t) * (first.has(b) ? 0.7 : 1); fall.push({ o: b.o, mid: b.mid, h: b.h, out: [dx * k, dz * k] }); }
    launch(o, fall, Object.assign({}, hit, { dmg: hit.dmg * 0.5 }), dx, dz); stand(e); st.dust(hit.x, hit.y, hit.z, 6, 7, 0.4, 0.37, 0.33); return e.left.length / e.all;
  }
  function stand(e) {                                        // one mesh out of all that is left
    if (e.mesh) { st.group.remove(e.mesh); e.mesh.geometry.dispose(); } const data = join({ x: 0, y: 0, z: 0, b: e.left.map(b => ({ geo: b.bare ? b.o : b.shell, p: { x: b.mid[0], y: b.mid[1], z: b.mid[2] }, q: NONE, flat: 1 })) });
    e.mesh = new THREE.Mesh(st.toGeometry(data), st.stuff); e.mesh.receiveShadow = true; e.mesh.visible = e.on; st.group.add(e.mesh); put(e);
  }
  const put = e => { if (e.mesh) e.mesh.position.set(e.o.x - FS.origin.x, e.o.y, e.o.z - FS.origin.z); };
  function shut(e) { if (e.mesh) { st.group.remove(e.mesh); e.mesh.geometry.dispose(); e.mesh = null; } const i = st.bitten.indexOf(e); if (i >= 0) st.bitten.splice(i, 1); }

  FS.rubble = {
    open, bite, shut, show(e, on) { e.on = on; if (e.mesh) e.mesh.visible = on; }, get bitten() { return st ? st.bitten : []; },
    // Is there still something of the building at this point?
    solid(e, x, y, z, r) { const [u, v] = local(e.o, x, z), w = y - e.o.y; return e.left.some(b => Math.abs(b.at[0] - u) < b.h[0] + r && Math.abs(b.at[1] - w) < b.h[1] + r && Math.abs(b.at[2] - v) < b.h[2] + r); },
    // The rest comes down too
    fell(e, hit, dx, dz) { const list = e.left.map(b => ({ o: b.o, mid: b.mid, h: b.h })); shut(e); if (Math.hypot(e.o.x - st.cam.x, e.o.z - st.cam.z) > 4200) return false; launch(e.o, list, hit, dx, dz); return true; },
    crater, collapse, cut: (d, rot, n) => cut(d, rot, n), get pits() { return st ? st.pits : []; }, get groups() { return st ? st.groups : []; }, get live() { return st ? st.live + st.wait.length : 0; },
    // from ground.js: the scene group, its material, its shape builder
    create(o) {
      if (st) { for (const g of st.groups.slice()) drop(g); for (const e of st.bitten.slice()) shut(e); }
      st = Object.assign({ bitten: [], q: QUALITY[FS.quality] || QUALITY.medium, pits: [], groups: [], wait: [], live: 0, moved: false, cam: { x: 0, y: 0, z: 0 }, c: 1, s: 0, ox: 0, oz: 0 }, o);
      const flat = st.flat = o.world.ground.dug || o.world.ground, own = st; o.world.ground = (x, z, out) => { flat(x, z, out); if (own.pits.length) dent(x, z, out); return out; }; o.world.ground.dug = flat;
      st.mesh = new THREE.InstancedMesh(pitShape(), pitMaterial(), PITS); st.mesh.frustumCulled = false; st.mesh.count = 0; st.mesh.visible = false; st.mesh.renderOrder = 2; st.group.add(st.mesh);
      st.ring = new THREE.InstancedMesh(pitShape(1), st.mesh.material, 12); st.bowl = new THREE.InstancedMesh(bowlShape(), bowlMaterial(), 12); for (const m of [st.ring, st.bowl]) { m.frustumCulled = false; m.count = 0; m.visible = false; m.renderOrder = m === st.ring ? 2 : 0; st.group.add(m); } st.bowl.receiveShadow = true; st.sorted = 0;
    },
    update(cam, dt) {
      if (!st) return; st.cam.x = cam.x; st.cam.y = cam.y || 0; st.cam.z = cam.z; const far = FS.origin.x !== st.ox || FS.origin.z !== st.oz; if (st.pits.length && (st.sorted -= dt) <= 0) { st.sorted = 1; st.moved = true; } if (st.moved || far) drawPits();
      if (st.wait.length) { const t = performance.now(); do build(...st.wait.shift()); while (st.wait.length && performance.now() - t < 5); }
      if (far) for (const e of st.bitten) put(e);
      for (const g of st.groups.slice()) {
        if (g.done) { if (far) place(g); continue; }
        if (dt > 0) { const n = Math.min(4, Math.ceil(dt * 90)); let awake = 0; for (let i = 0; i < n; i++) { g.t += dt / n; awake = step(g, dt / n); } if (!awake || g.t > 16) { settle(g); continue; } }
        place(g);
      }
      st.ox = FS.origin.x; st.oz = FS.origin.z;
    },
    sweep(on) { if (!st) return; st.pits = st.pits.filter(p => !on(p.x, p.z)); st.moved = true; },
    clear() { if (!st) return; for (const g of st.groups.slice()) drop(g); for (const e of st.bitten.slice()) shut(e); st.pits.length = st.wait.length = 0; st.moved = true; },
  };
})();
