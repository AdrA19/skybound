// Real plane models: made by tools/models/convert.cjs, kept in the page as text, unpacked while the page loads.
(function () {
  'use strict';
  const raw = {}, built = {};
  // The numbers were stored as small differences with low and high halves apart, so that they squeeze well
  // Loose parts of a model that look wrong, left out: x, y, z from .. to. a10: a plate on the left below the cockpit (user's wish); c130: the refuelling probe, it looked like a gun (user's wish)
  const CUT = { a10: [-0.73, -0.61, -0.44, 0.4, -5, -4.42], c130: [0.495, 0.745, 0.975, 1.555, -14.87, -8.19] };
  function open(buf, name) {
    const b = new Uint8Array(buf), hl = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + hl))), n = head.vn; let at = 4 + hl;
    const wide = dim => { const o = new Uint16Array(n * dim), all = n * dim; for (let d = 0; d < dim; d++) for (let i = 0, p = 0; i < n; i++) { const k = at + i + d * n; p = (p + b[k] + (b[k + all] << 8)) & 65535; o[i * dim + d] = p; } at += all * 2; return o; };
    const thin = dim => { const o = new Uint8Array(n * dim); for (let d = 0; d < dim; d++) for (let i = 0, p = 0; i < n; i++) { p = (p + b[at + i + d * n]) & 255; o[i * dim + d] = p; } at += n * dim; return o; };
    const P = wide(3), N = new Int8Array(thin(3).buffer), U = wide(2), C = thin(3), I = new Uint16Array(head.in); for (let i = 0; i < head.in; i++) I[i] = b[at + i] | b[at + head.in + i] << 8;
    const lin = new Float32Array(256); for (let i = 0; i < 256; i++) { const v = i / 255; lin[i] = v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
    head.parts = head.groups.map(g => {
      const p = new Float32Array(g.vn * 3), nn = new Float32Array(g.vn * 3), u = new Float32Array(g.vn * 2), c = new Float32Array(g.vn * 3), ix = new Uint16Array(g.in), o = g.at || [0, 0, 0];
      for (let i = 0; i < g.vn; i++) for (let k = 0; k < 3; k++) { const j = (g.v0 + i) * 3 + k; p[i * 3 + k] = head.lo[k] + (head.hi[k] - head.lo[k]) * P[j] / 65535 - o[k]; nn[i * 3 + k] = N[j] / 127; c[i * 3 + k] = lin[C[j]]; if (k < 2) u[i * 2 + k] = U[(g.v0 + i) * 2 + k] / 65535; }
      for (let i = 0, high = 0; i < g.in; i++) { const v = high - I[g.i0 + i]; ix[i] = v; if (v === high) high++; }
      const cut = g.k === 'body' && CUT[name]; if (cut) for (let i = 0; i < g.in; i += 3) if ([0, 1, 2].every(k => [0, 1, 2].every(a => { const w = p[ix[i + k] * 3 + a]; return w > cut[a * 2] && w < cut[a * 2 + 1]; }))) ix[i] = ix[i + 1] = ix[i + 2] = 0;
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(p, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nn, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(u, 2)); geo.setAttribute('color', new THREE.BufferAttribute(c, 3)); geo.setIndex(new THREE.BufferAttribute(ix, 1));
      return Object.assign({ geo }, g);
    });
    return head;
  }
  // Skin above and below any x, z of the body, by looking at the triangles there
  function probe(geo) {
    const P = geo.attributes.position.array, UV = geo.attributes.uv.array, C = geo.attributes.color.array, I = geo.index.array, S = 0.5, bins = new Map();
    for (let t = 0; t < I.length; t += 3) { const v = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3], x = v.map(i => P[i]), z = v.map(i => P[i + 2]); for (let a = Math.floor(Math.min(...x) / S); a <= Math.max(...x) / S; a++) for (let b = Math.floor(Math.min(...z) / S); b <= Math.max(...z) / S; b++) { const k = a * 4096 + b, l = bins.get(k); if (l) l.push(t); else bins.set(k, [t]); } }
    // paint of the skin at a place found before: [u, v, r, g, b]
    const paint = ([t, u, v]) => { const i = [I[t], I[t + 1], I[t + 2]], w = [u, v, 1 - u - v], m = (A, n, k) => A[i[0] * n + k] * w[0] + A[i[1] * n + k] * w[1] + A[i[2] * n + k] * w[2]; return [m(UV, 2, 0), m(UV, 2, 1), m(C, 3, 0), m(C, 3, 1), m(C, 3, 2)]; };
    return Object.assign((x, z) => {
      let lo = 9, hi = -9, under = null, over = null;
      for (const t of bins.get(Math.floor(x / S) * 4096 + Math.floor(z / S)) || []) {
        const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, d = (P[b + 2] - P[c + 2]) * (P[a] - P[c]) + (P[c] - P[b]) * (P[a + 2] - P[c + 2]); if (Math.abs(d) < 1e-9) continue;
        const u = ((P[b + 2] - P[c + 2]) * (x - P[c]) + (P[c] - P[b]) * (z - P[c + 2])) / d, v = ((P[c + 2] - P[a + 2]) * (x - P[c]) + (P[a] - P[c]) * (z - P[c + 2])) / d; if (u < 0 || v < 0 || u + v > 1) continue;
        const y = u * P[a + 1] + v * P[b + 1] + (1 - u - v) * P[c + 1]; if (y < lo) { lo = y; under = [t, u, v]; } if (y > hi) { hi = y; over = [t, u, v]; }
      }
      return hi > -9 ? [lo, hi, under, over] : null;
    }, { paint });
  }
  FS.models = {
    has: name => !!raw[name],
    // The unpacked model with its paint; kept, because enemies use it too
    get(name) {
      if (built[name]) return built[name];
      const m = built[name] = open(raw[name], name), el = document.getElementById(`paint-${name}`), cv = document.createElement('canvas'), n = FS.quality === 'high' ? 2048 : FS.quality === 'medium' ? 1536 : 768;
      cv.width = cv.height = n; const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, n, n);
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 4; m.map = t;
      if (el) { const img = new Image(); img.src = 'data:image/webp;base64,' + el.textContent; m.painted = img.decode().then(() => { g.drawImage(img, 0, 0, n, n); t.needsUpdate = true; }).catch(e => console.warn('Paint ' + name, e)); }
      m.probe = probe(m.parts.find(p => p.k === 'body').geo);
      return m;
    },
    async load() {
      if (FS.quality === 'potato' && !FS.block || typeof DecompressionStream === 'undefined') return;             // the simple shapes stay
      await Promise.all([...document.querySelectorAll('script[id^="model-"]')].map(async el => {
        try {
          const s = atob(el.textContent), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
          raw[el.id.slice(6)] = await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); el.remove();
        } catch (e) { console.warn('Model ' + el.id, e); }
      }));
    },
    put(name, buf) { raw[name] = buf; },                          // for the tools
  };
})();
