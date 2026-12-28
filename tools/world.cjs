// The game world without a browser, for the other tools: real core, terrain, airports, ground, combat; no light, no sound.
// const G = require('./world.cjs')(root, {seed, quality, worker}); G.FS, G.THREE, G.W, G.scene, G.look(cam, frames), G.draw(file, eye, to, opts)
const fs = require('fs'), vm = require('vm'), zlib = require('zlib');
module.exports = function (root, o = {}) {
  const rdb = f => fs.readFileSync(root + '/vendor/models/' + f), rd = f => fs.readFileSync(root + '/' + f, 'utf8'), h = rd('index.html'), js = h.slice(h.lastIndexOf('<script>\nconst THREE') + 9, h.indexOf('// ===== core.js ====='));
  const ctx = new Proxy({}, { get: (t, k) => k in t ? t[k] : k === 'createImageData' ? (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : () => ctx, set: (t, k, v) => (t[k] = v, true) });
  const blobs = [], waiting = [];
  const g = { console: { log: console.log, warn: o.loud ? console.warn : () => {} }, performance, setTimeout, structuredClone, TextDecoder, navigator: { hardwareConcurrency: 4 }, addEventListener() {}, document: { getElementById: () => null, createElement: () => ({ style: {}, getContext: () => ctx, width: 1, height: 1 }), createElementNS: () => ({ style: {} }) } };
  g.self = g.window = g; vm.createContext(g);
  if (o.worker) {                                        // a stand-in worker: its own empty context, copies of the messages
    g.Blob = function (parts) { this.text = parts.join(''); }; g.URL = { createObjectURL: b => (blobs.push(b.text), 'b' + (blobs.length - 1)), revokeObjectURL() {} };
    g.Worker = class { constructor(u) { const w = this, c = { performance, console }; c.self = c; c.postMessage = d => waiting.push(() => w.onmessage && w.onmessage({ data: structuredClone(d) })); vm.createContext(c); vm.runInContext(blobs[+u.slice(1)], c); this.c = c; G.workers.push(this); } postMessage(d) { const m = structuredClone(d); waiting.push(() => { const t = performance.now(); this.c.onmessage({ data: m }); this.ms = (this.ms || 0) + performance.now() - t; }); } terminate() {} };
  }
  const G = { workers: [], waiting, pump(n = 1e9) { while (waiting.length && n-- > 0) waiting.shift()(); } };
  vm.runInContext(js + ['core', 'flight', 'surfaces', ...(o.models ? ['models'] : []), 'terrain', 'airport', 'ground', 'rubble', 'plane', 'cockpit', 'cockpits', 'paints', 'craft', 'hangar', 'arms', 'fleet', 'civil', 'damage'].map(f => rd('src/' + f + '.js')).join('\n') + `
FS.quality=${JSON.stringify(o.quality || 'medium')};FS.fx=true;FS.origin={x:0,z:0};{const U=new Proxy({},{get:()=>({value:0})});FS.sky={patchLit:m=>m,env:null,night:0,hour:12,U,HAZE_UNIFORMS:[],GLSL_HAZE:'',makeTerrainMaterial:()=>new THREE.MeshLambertMaterial(),makeAirportLights:()=>new THREE.Group()}}FS.sound=new Proxy({},{get:()=>()=>{}});
` + rd('src/nuke.js') + '\n' + rd('src/combat.js') + '\nglobalThis.FS=FS;globalThis.THREE=THREE;', g);
  if (o.models) for (const f of fs.readdirSync(root + '/vendor/models')) if (f.endsWith('.bin')) { const b = zlib.gunzipSync(rdb(f)); g.FS.models.put(f.slice(0, -4), b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); }
  const { FS, THREE } = g, W = FS.C.makeWorld(FS.C.hashStr(o.seed || 'heron-maple-123')), scene = new THREE.Scene(); Object.assign(G, { FS, THREE, W, scene });
  if (!o.bare) { FS.terrain.create(scene, W, W.seed); FS.airports.create(scene, W); }
  else FS.terrain = { ready: 1, treesIn: () => null, cell: () => null, touch() {}, morph: [2.2, 2.8], viewRadius: 24000 };
  FS.ground.create(scene, W); FS.damage.create(scene, W); FS.combat.create(scene, W);
  const cam = new THREE.PerspectiveCamera(58, 1.6, 1, 30000), S0 = { v: { x: 0, y: 0, z: 0 }, p: { x: 0, y: 0, z: 0 } };
  // Lets everything around this place load
  G.look = (at, frames = 400) => { FS.origin.x = Math.round(at.x / 4096) * 4096; FS.origin.z = Math.round(at.z / 4096) * 4096; let n = 0; for (; n < frames; n++) { FS.terrain.update && FS.terrain.update(at, S0); if (!o.bare) FS.airports.update(at, S0, 1 / 60); FS.ground.update(at, S0, 1 / 60, cam); G.pump(); if (FS.terrain.ready === 1 && FS.ground.state.full && !FS.ground.state.inbox.length && n > 60) break; } return n; };

  // ---------- picture: shapes, base colours, windows; no textures, no shadows ----------
  G.draw = (file, eye, to, q = {}) => {
    const w = q.w || 1200, H = q.h || 720, V = THREE.Vector3, buf = new Float32Array(w * H * 3), zb = new Float32Array(w * H).fill(1e-9), f = H / 2 / Math.tan((q.fov || 55) / 2 * Math.PI / 180), ox = FS.origin.x, oz = FS.origin.z;
    const E = new V(eye.x - ox, eye.y, eye.z - oz), m = new THREE.Matrix4().lookAt(E, new V(to.x - ox, to.y, to.z - oz), new V(0, 1, q.north ? -1 : 0)).setPosition(E).invert(), e = m.elements, L = new V(0.45, 0.72, 0.5).normalize(), far = q.far || 9000;
    for (let i = 0; i < w * H; i++) { const t = (i / w | 0) / H; buf.set([0.42 + 0.3 * t, 0.55 + 0.25 * t, 0.72 + 0.12 * t], i * 3); }
    const cx = (x, y, z) => e[0] * x + e[4] * y + e[8] * z + e[12], cy = (x, y, z) => e[1] * x + e[5] * y + e[9] * z + e[13], cz = (x, y, z) => e[2] * x + e[6] * y + e[10] * z + e[14];
    const nearZ = -0.8; let tris = 0;
    // corners: [x, y, z (camera), then what is shaded]; bias pulls flat things forward
    function tri(A, B, C, shade, bias) {
      const ia = A[2] < nearZ, ib = B[2] < nearZ, ic = C[2] < nearZ; if (!ia && !ib && !ic) return;
      if (!(ia && ib && ic)) { const P = [A, B, C], O = []; for (let k = 0; k < 3; k++) { const p = P[k], r = P[(k + 1) % 3], i = p[2] < nearZ, j = r[2] < nearZ; if (i) O.push(p); if (i !== j) { const t = (nearZ - 1e-3 - p[2]) / (r[2] - p[2]); O.push(p.map((v, n) => v + (r[n] - v) * t)); } } for (let k = 1; k < O.length - 1; k++) tri(O[0], O[k], O[k + 1], shade, bias); return; }
      const ax = w / 2 - A[0] / A[2] * f, ay = H / 2 + A[1] / A[2] * f, bx = w / 2 - B[0] / B[2] * f, by = H / 2 + B[1] / B[2] * f, dx = w / 2 - C[0] / C[2] * f, dy = H / 2 + C[1] / C[2] * f, ar = (bx - ax) * (dy - ay) - (by - ay) * (dx - ax); if (Math.abs(ar) < 1e-9 || ar > 0 && !q.both) return;
      const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, dx) - 0.5)), x1 = Math.min(w - 1, Math.floor(Math.max(ax, bx, dx) - 0.5)), y0 = Math.max(0, Math.ceil(Math.min(ay, by, dy) - 0.5)), y1 = Math.min(H - 1, Math.floor(Math.max(ay, by, dy) - 0.5)); if (x0 > x1 || y0 > y1) return; tris++;
      const za = -1 / A[2], zc = -1 / B[2], zd = -1 / C[2];
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const X = x + 0.5, Y = y + 0.5, u = ((bx - X) * (dy - Y) - (by - Y) * (dx - X)) / ar, v = ((dx - X) * (ay - Y) - (dy - Y) * (ax - X)) / ar, t = 1 - u - v; if (u < 0 || v < 0 || t < 0) continue; const iz = u * za + v * zc + t * zd, k = y * w + x; if (iz * (bias || 1) <= zb[k]) continue; shade(u * za / iz, v * zc / iz, t * zd / iz, A, B, C, k, 1 / iz, iz * (bias || 1)); }
    }
    const out = (k, iz, d, r, g, b, a = 1) => { const hz = Math.exp(-d * 9e-5), n = 3 * k; r = r * hz + 0.55 * (1 - hz); g = g * hz + 0.66 * (1 - hz); b = b * hz + 0.78 * (1 - hz); if (a >= 1) zb[k] = iz; buf[n] += (r - buf[n]) * a; buf[n + 1] += (g - buf[n + 1]) * a; buf[n + 2] += (b - buf[n + 2]) * a; };
    const dash = (x, p, wd) => { const t = ((x % p) + p) % p; return t < wd; };
    const wall = (u, v, t, A, B, C, k, d, iz) => {       // the main points of fsMason in surfaces.js
      let r = A[3] * u + B[3] * v + C[3] * t, g = A[4] * u + B[4] * v + C[4] * t, b = A[5] * u + B[5] * v + C[5] * t; const x = A[6] * u + B[6] * v + C[6] * t, y = A[7] * u + B[7] * v + C[7] * t, kind = Math.round(A[8]), l = A[9] * u + B[9] * v + C[9] * t, fine = d < 900;
      if (kind === 2) { const win = fine ? dash(x - 0.8, 3, 1.4) && dash(y - 0.9, 3.2, 1.3) ? 1 : 0 : 0.19; r += (0.03 - r) * win; g += (0.045 - g) * win; b += (0.06 - b) * win; } else if (kind === 4) { const bar = fine && (dash(x, 1.5, 0.08) || dash(y, 1.6, 0.08)); r = bar ? 0.4 : 0.07; g = bar ? 0.4 : 0.1; b = bar ? 0.4 : 0.13; } else if (kind === 1 && fine && dash(x, 0.3, 0.1)) { r *= 0.8; g *= 0.8; b *= 0.8; } else if (kind === 3 && fine && dash(y, 0.38, 0.05)) { r *= 0.7; g *= 0.7; b *= 0.7; }
      out(k, iz, d, r * l, g * l, b * l);
    };
    const flat = (u, v, t, A, B, C, k, d, iz) => out(k, iz, d, A[3] * u + B[3] * v + C[3] * t, A[4] * u + B[4] * v + C[4] * t, A[5] * u + B[5] * v + C[5] * t);
    // copies from the stand-in worker are foreign to Three, so the arrays are read directly
    const val = (A, i, k) => { const v = A.array[i * A.itemSize + k]; return !A.normalized ? v : A.array.BYTES_PER_ELEMENT > 1 ? v : A.array.constructor.name === 'Int8Array' ? v / 127 : v / 255; };
    const v3 = new V(), n3 = new V(), nm = new THREE.Matrix3(), I4 = new THREE.Matrix4(), W4 = new THREE.Matrix4();
    function solid(geo, M, tint, both) {                 // merged and instanced things made by ground.js, airport.js, surfaces.js
      const P = geo.attributes.position, N = geo.attributes.normal, K = geo.attributes.color, T = geo.attributes.aT, F = geo.attributes.aF, I = geo.index.array, n = P.count, c = new Array(n); nm.getNormalMatrix(M);
      for (let i = 0; i < n; i++) { v3.set(val(P, i, 0), val(P, i, 1), val(P, i, 2)).applyMatrix4(M); n3.set(val(N, i, 0), val(N, i, 1), val(N, i, 2)).applyMatrix3(nm).normalize(); let l = 0.42 + 0.18 * n3.y + 1.05 * Math.max(0, n3.dot(L)); if (both) l = 0.5 + 0.5 * Math.max(0, n3.dot(L)); const X = cx(v3.x, v3.y, v3.z), Y = cy(v3.x, v3.y, v3.z), Z = cz(v3.x, v3.y, v3.z); c[i] = [X, Y, Z, (K ? val(K, i, 0) : 1) * tint[0], (K ? val(K, i, 1) : 1) * tint[1], (K ? val(K, i, 2) : 1) * tint[2], T ? val(T, i, 0) : 0, T ? val(T, i, 1) : 9, T ? val(T, i, 2) : 0, l, F && Math.hypot(X, Y, Z) > val(F, i, 0) * 100 ? 1 : 0]; }
      for (let i = 0; i < I.length; i += 3) { const a = c[I[i]], b = c[I[i + 1]], d = c[I[i + 2]]; if (!a[10]) { tri(a, b, d, wall); if (both) tri(a, d, b, wall); } }
    }
    function tile(mesh) {
      const s = mesh.scale.x, A = mesh.geometry.attributes, I = mesh.geometry.index.array, px = mesh.position.x, pz = mesh.position.z, n = A.position.count, c = new Array(n);
      for (let i = 0; i < n; i++) {
        const x = A.position.getX(i) * s + px, z = A.position.getZ(i) * s + pz, h0 = A.aH.array[i * 2], y = Math.max(h0, 0), nx = val(A.aN, i, 0), ny = val(A.aN, i, 1), nz = val(A.aN, i, 2), sl = Math.hypot(nx, nz) / ny, wood = val(A.aM, i, 2), moist = val(A.aM, i, 1), l = 0.45 + 0.95 * Math.max(0, nx * L.x + ny * L.y + nz * L.z), pad = val(A.aM, i, 3);
        let r = 0.2 + 0.1 * (1 - moist), g = 0.22 + 0.03 * (1 - moist), b = 0.09; const ck = FS.C.hash2f(Math.floor((x + ox) / 190), Math.floor((z + oz) / 130), 5); if (wood < 0.2 && pad < 0.1) { r *= 0.8 + 0.6 * ck; g *= 0.85 + 0.35 * ck; } r += (0.05 - r) * wood; g += (0.085 - g) * wood; b += (0.04 - b) * wood; const rock = Math.min(1, Math.max(0, (sl - 0.5) * 3)); r += (0.24 - r) * rock; g += (0.22 - g) * rock; b += (0.19 - b) * rock;
        if (h0 < 0) { r = 0.05; g = 0.13; b = 0.18; } const k = h0 < 0 ? 1.1 : l; c[i] = [cx(x, y, z), cy(x, y, z), cz(x, y, z), r * k, g * k, b * k];
      }
      const V1 = Math.round(Math.sqrt(n + 4)) - 2, top = V1 * V1; for (let i = 0; i < I.length; i += 3) if (I[i] < top && I[i + 1] < top && I[i + 2] < top) tri(c[I[i]], c[I[i + 1]], c[I[i + 2]], flat);
    }
    const mor = (FS.terrain.morph || [2.2, 2.8]), lev = v => { const t = Math.min(1, Math.max(0, (v - mor[0]) / (mor[1] - mor[0]))); return t * t * (3 - 2 * t); }, later = [];
    function lane(mesh) {
      const A = mesh.geometry.attributes, I = mesh.geometry.index.array, n = A.position.count, c = new Array(n), px = mesh.position.x, pz = mesh.position.z;
      for (let i = 0; i < n; i++) { let x = A.position.getX(i) + px, z = A.position.getZ(i) + pz, y = A.position.getY(i); const d = Math.hypot(x - E.x, y - E.y, z - E.z), qd = d / 512, R = A.aR, half = val(R, i, 2), wide = Math.max(half, d * 0.62 / f); for (let l = 0; l < 4; l++) y += (A.aY.array[i * 4 + l] - y) * lev(qd / (1 << l)); x += val(R, i, 0) * (wide - half); z += val(R, i, 1) * (wide - half); c[i] = [cx(x, y, z), cy(x, y, z), cz(x, y, z), i & 1 ? wide : -wide, val(R, i, 3), half, half / wide]; }
      const sh = (u, v, t, A, B, C, k, d, iz) => { const a = Math.abs(A[3] * u + B[3] * v + C[3] * t), s = A[4] * u + B[4] * v + C[4] * t, hw = A[5]; let r = 0.15, g = 0.148, b = 0.145; if (hw < 2.2) { r = 0.27; g = 0.21; b = 0.14; } else if (hw > 3.2 && d < 500 && a < 0.12 && ((s / 9) % 1) < 0.4) r = g = b = 0.7; out(k, zb[k], d, r, g, b, Math.min(0.999, A[6])); };
      for (let i = 0; i < I.length; i += 3) { tri(c[I[i]], c[I[i + 1]], c[I[i + 2]], sh, 1.004); tri(c[I[i]], c[I[i + 2]], c[I[i + 1]], sh, 1.004); }
    }
    scene.updateMatrixWorld(true); const seen = p => { for (; p; p = p.parent) if (!p.visible) return false; return true; };
    scene.traverse(p => {
      if (!p.isMesh || !seen(p)) return; const A = p.geometry.attributes;
      if (A.aH) { if (p.geometry.drawRange.count) tile(p); } else if (A.aR) later.push(p); else if (p.isInstancedMesh && !A.aT) { /* burnt ground */ }
      else if (p.isInstancedMesh) { for (let i = 0; i < p.count; i++) { p.getMatrixAt(i, I4); const C = p.instanceColor, near = Math.hypot(I4.elements[12] - E.x, I4.elements[14] - E.z); if (near < 5000) solid(p.geometry, W4.multiplyMatrices(p.matrixWorld, I4), C ? [C.getX(i), C.getY(i), C.getZ(i)] : [1, 1, 1]); } }
      else if (A.aI) {
        const wood = !A.aS, I = A.aI.array; if (wood && q.trees === false) return;
        for (let i = 0; i < p.geometry.instanceCount; i++) {
          const x = p.position.x + I[i * 4], z = p.position.z + I[i * 4 + 1], y = I[i * 4 + 2], d = Math.hypot(x - E.x, y - E.y, z - E.z); if (d > far) continue; const kind = Math.floor(I[i * 4 + 3]), s = wood ? (I[i * 4 + 3] - kind) * 10 : A.aS.array[i]; if (s < 0.02 || cz(x, y, z) > 5) continue;
          if (wood) {                                    // trees: a cone or a lump is enough
            const Ht = FS.C.TREE_H[kind] * s, R = FS.C.TREE_R[kind] * s * 1.1, n = d < 700 ? 7 : 4, t = [0.05, 0.085, 0.035].map(v => v * (0.8 + 0.5 * ((i * 0.618) % 1))), mid = kind === 1 ? 0.15 : 0.55, top = [cx(x, y + Ht, z), cy(x, y + Ht, z), cz(x, y + Ht, z), t[0] * 1.5, t[1] * 1.5, t[2] * 1.5], low = [cx(x, y + Ht * 0.12, z), cy(x, y + Ht * 0.12, z), cz(x, y + Ht * 0.12, z), t[0] * 0.5, t[1] * 0.5, t[2] * 0.5];
            const ring = []; for (let a = 0; a < n; a++) { const c = Math.cos(a / n * 6.283), s1 = Math.sin(a / n * 6.283), X = x + c * R, Z = z + s1 * R, Y = y + Ht * mid, l = 0.6 + 0.8 * Math.max(0, c * L.x + s1 * L.z); ring.push([cx(X, Y, Z), cy(X, Y, Z), cz(X, Y, Z), t[0] * l, t[1] * l, t[2] * l]); } for (let a = 0; a < n; a++) { const b = (a + 1) % n; tri(ring[b], ring[a], top, flat); tri(ring[a], ring[b], low, flat); }
          } else { I4.makeRotationY(-I[i * 4 + 3]).scale(v3.set(s, s, s)).setPosition(x, y, z); solid(p.geometry, I4, [1, 1, 1], true); }
        }
      } else if (A.aT && A.color && p.geometry.index) solid(p.geometry, p.matrixWorld, [1, 1, 1]);
    });
    later.forEach(lane);
    const enc = x => Math.max(0, Math.min(255, Math.round(255 * Math.pow(Math.min(1, x), 1 / 2.2)))), raw = Buffer.alloc((w * 3 + 1) * H); for (let y = 0; y < H; y++) for (let x = 0; x < w * 3; x++) raw[y * (w * 3 + 1) + 1 + x] = enc(buf[y * w * 3 + x]);
    const crcT = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; }), crc = b => { let c = ~0; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; }, ch = (t, d) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length, 0); b.write(t, 4, 'latin1'); d.copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, 8 + d.length)), 8 + d.length); return b; };
    const hd = Buffer.alloc(13); hd.writeUInt32BE(w, 0); hd.writeUInt32BE(H, 4); hd[8] = 8; hd[9] = 2; fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), ch('IHDR', hd), ch('IDAT', zlib.deflateSync(raw)), ch('IEND', Buffer.alloc(0))])); return tris;
  };
  return G;
};
