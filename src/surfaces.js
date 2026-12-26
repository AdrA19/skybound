// Ground colours, the shared detail tiles, trees, houses and the small mesh builder used by airport.js and plane.js.
(function () {
  'use strict';
  const C = FS.C;
  // Detail textures only with shaders on; otherwise plain colours. Read at create time.
  const full = () => FS.fx !== false && FS.quality !== 'potato';

  // ---------- colours: written as sRGB hex, used linear ----------
  const chan = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const lin = hex => [1, 3, 5].map(i => chan(parseInt(hex.slice(i, i + 2), 16)));
  const glCol = hex => `vec3(${lin(hex).map(v => v.toFixed(5)).join(', ')})`;

  // ---------- detail tiles: photo textures, made by tools/textures.py ----------
  // One array: colour layers first, then the normal of each. Colours are deviations around 0.5, so the small
  // mips fade to "no change" and the colour of a place never shifts with distance.
  const TILE = { grass: 0, crop: 1, canopy: 2, rock: 3, dirt: 4, snow: 5, asphalt: 6, concrete: 7,
    grassFar: 8, rockFar: 9, canopyFar: 10, slate: 11, clay: 12, plaster: 13, brick: 14, sheet: 15 }, TILES = 16;

  // Flat at first; the pictures are decoded while the loading screen shows, then all are sent to the card at once.
  function makeTiles(n) {
    const size = n * n * 4, data = new Uint8Array(size * TILES * 2).fill(128);
    const t = new THREE.DataArrayTexture(data, n, n, TILES * 2);
    t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.needsUpdate = true;
    const cv = document.createElement('canvas'); cv.width = cv.height = n;
    const g = cv.getContext('2d', { willReadFrequently: true }), jobs = [];
    for (const name in TILE) ['c', 'n'].forEach((kind, k) => {
      const el = document.getElementById(`tex-${name}-${kind}`); if (!el) return;
      const img = new Image();
      img.src = 'data:image/webp;base64,' + el.textContent; el.remove();
      jobs.push(img.decode().then(() => {
        g.drawImage(img, 0, 0, n, n);
        data.set(g.getImageData(0, 0, n, n).data, (TILE[name] + k * TILES) * size);
      }).catch(e => console.warn('Texture ' + name, e)));
    });
    FS.surfaces.pictures = Promise.all(jobs).then(() => { t.needsUpdate = true; });
    return t;
  }

  // ---------- leaves: painted once, R = brightness, G = coverage. Colour comes from the tree itself ----------
  // Cells, 3 x 2: whole broadleaf, whole conifer, whole bush / leaf cluster, conifer from above, another broadleaf
  const LEAF = { broad: 0, conifer: 1, bush: 2, cluster: 3, conTop: 4, broad2: 5 };
  function makeLeaves(c) {
    const cv = document.createElement('canvas');
    cv.width = c * 3; cv.height = c * 2;
    const g = cv.getContext('2d', { willReadFrequently: true });
    let n = 0;
    const r = () => C.hash2f(n++, 3, 777);
    const grey = v => { const k = Math.max(0, Math.min(255, Math.round(v * 255))); return `rgb(${k},${k},${k})`; };
    const dab = (x, y, s, turn, v) => { g.fillStyle = grey(v); g.beginPath(); g.ellipse(x * c, y * c, s * c, s * c * 0.55, turn, 0, 6.2832); g.fill(); };
    const line = (x0, y0, x1, y1, w, v) => { g.strokeStyle = grey(v); g.lineWidth = w * c; g.beginPath(); g.moveTo(x0 * c, y0 * c); g.lineTo(x1 * c, y1 * c); g.stroke(); };
    // A bunch of leaves, lit from above.
    const lump = (x, y, rx, ry, count, light) => {
      for (let i = 0; i < count; i++) {
        const t = r() * 6.2832, d = Math.sqrt(r()), up = -Math.sin(t) * d;
        dab(x + Math.cos(t) * d * rx, y + Math.sin(t) * d * ry, 0.007 + 0.007 * r(), r() * 3.14, light * (0.5 + 0.26 * up) + (r() - 0.5) * 0.2);
      }
    };
    const cell = (k, draw) => {
      g.save();
      g.translate((k % 3) * c, Math.floor(k / 3) * c);
      g.beginPath(); g.rect(c * 0.015, c * 0.015, c * 0.97, c * 0.97); g.clip();
      draw();
      g.restore();
    };
    const broad = () => {
      line(0.5, 0.99, 0.505, 0.5, 0.055, 0.42);
      for (let i = 0; i < 8; i++) line(0.5, 0.86 - i * 0.05, 0.5 + (i & 1 ? 1 : -1) * (0.2 + 0.14 * r()), 0.62 - i * 0.05, 0.018, 0.2);
      for (let i = 0; i < 18; i++) lump(0.5 + (r() - 0.5) * 0.62, 0.46 + (r() - 0.5) * 0.5, 0.13, 0.1, 110, 0.5);
      for (let i = 0; i < 40; i++) {
        const t = r() * 6.2832, d = Math.sqrt(r()), y = 0.44 + Math.sin(t) * d * 0.33;
        lump(0.5 + Math.cos(t) * d * 0.4 * (y > 0.6 ? 0.82 : 1), y, 0.08 + 0.05 * r(), 0.06 + 0.04 * r(), 130, 0.95 - (y - 0.2) * 0.7);
      }
    };
    cell(LEAF.broad, broad);
    cell(LEAF.broad2, broad);
    cell(LEAF.conifer, () => {
      line(0.5, 0.99, 0.5, 0.08, 0.02, 0.38);
      for (let i = 50; i >= 0; i--) {
        const t = i / 50, y0 = 0.03 + 0.88 * t;
        for (const s of [-1, 1]) {
          if (i > 6 && r() < 0.12) continue;                          // a missing branch now and then
          const w = 0.43 * Math.pow(t, 0.8) * (0.62 + 0.42 * r()) + 0.012, m = Math.ceil(5 + 34 * t), sag = 0.02 + 0.05 * r();
          for (let k = 0; k <= m; k++) {
            const f = k / m, x = 0.5 + s * w * f, y = y0 + sag * f * f * 2 * t + 0.03 * f * t;
            dab(x + (r() - 0.5) * 0.012, y + 0.012 + r() * 0.014, 0.011, s * 0.6, 0.2 + 0.12 * r());
            dab(x + (r() - 0.5) * 0.012, y - r() * 0.008, 0.012 * (1.15 - 0.4 * f), s * 0.5, 0.36 + 0.2 * f + 0.2 * r());
          }
        }
      }
    });
    cell(LEAF.conTop, () => {
      for (let q = 0; q < 4; q++) {
        const R = 0.46 * (1 - q * 0.22);
        for (let b = 0; b < 15; b++) {
          const a = (b + r() * 0.7 + q * 0.4) / 15 * 6.2832, L = R * (0.7 + 0.3 * r());
          for (let k = 0; k < 26; k++) {
            const f = k / 26, w = (1 - f) * 0.03 + 0.012;
            dab(0.5 + Math.cos(a) * L * f + (r() - 0.5) * w, 0.5 + Math.sin(a) * L * f + (r() - 0.5) * w, 0.011, a, 0.24 + q * 0.09 + 0.18 * r());
          }
        }
      }
    });
    cell(LEAF.cluster, () => {
      for (let i = 0; i < 7; i++) line(0.5, 0.5, 0.5 + (r() - 0.5) * 0.6, 0.5 + (r() - 0.5) * 0.6, 0.012, 0.2);
      for (let i = 0; i < 15; i++) {
        const t = i * 2.4, d = Math.sqrt((i + 0.5) / 15);
        lump(0.5 + Math.cos(t) * d * 0.33, 0.5 + Math.sin(t) * d * 0.31, 0.12, 0.1, 85, 0.7 + 0.25 * r());
      }
    });
    cell(LEAF.bush, () => {
      for (let i = 0; i < 16; i++) lump(0.5 + (r() - 0.5) * 0.62, 0.78 + (r() - 0.5) * 0.26, 0.13, 0.13, 100, 0.6);
      for (let i = 0; i < 18; i++) {
        const t = Math.PI * (1 + r()), d = Math.sqrt(r());
        lump(0.5 + Math.cos(t) * d * 0.34, 0.84 + Math.sin(t) * d * 0.62, 0.1, 0.09, 100, 0.95 - 0.2 * r());
      }
    });
    const W = cv.width, H = cv.height, src = g.getImageData(0, 0, W, H).data, data = new Uint8Array(W * H * 2);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4, o = ((H - 1 - y) * W + x) * 2, a = src[i + 3];
      data[o] = a > 24 ? src[i] : 116; data[o + 1] = a;               // holes get a middle grey, or far trees grow dark rims
    }
    const t = new THREE.DataTexture(data, W, H, THREE.RGFormat, THREE.UnsignedByteType);
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.needsUpdate = true;
    return t;
  }

  // ---------- shared GLSL ----------
  const GLSL_HASH = () => `
#ifndef HASH2I
#define HASH2I
${C.GLSL_HASH}
#endif
`;
  // Stripes and boxes with an exact box filter: x in metres, w = pixel size in metres. No shimmer far away.
  const GLSL_BOX = `
#ifndef FS_BOX
#define FS_BOX
float fsBox(float x, float a, float b, float w) { return clamp((min(x + 0.5 * w, b) - max(x - 0.5 * w, a)) / w, 0.0, 1.0); }
float fsSum(float x, float p, float l) { return floor(x / p) * l + min(mod(x, p), l); }
float fsDash(float x, float p, float l, float w) { return clamp((fsSum(x + 0.5 * w, p, l) - fsSum(x - 0.5 * w, p, l)) / w, 0.0, 1.0); }
#endif
`;
  // fsTex(uv, layer): the detail tiles, or "no change" when shaders are off.
  const glslTile = () => full() ? `
#ifndef FS_TILE
#define FS_TILE
uniform highp sampler2DArray uTile;
vec4 fsTex(vec3 p) { return texture(uTile, p); }
#endif
` : `
#ifndef FS_TILE
#define FS_TILE
vec4 fsTex(vec3 p) { return vec4(0.5); }
#endif
`;

  // The three tile scales (4, 12.8 and 40.96 m) and their turns all repeat exactly over 1024 m.
  const terrainGLSL = () => GLSL_HASH() + GLSL_BOX + glslTile() + (full() ? '' : '#define FS_PLAIN\n') + (FS.quality === 'low' ? '#define FS_LOW_TILES\n' : '') + `
float fsNoise(vec2 p, float cell, uint s) {
  vec2 q = p / cell;
  vec2 i = floor(q);
  vec2 f = q - i;
  f = f * f * (3.0 - 2.0 * f);
  ivec2 m = ivec2(int(16384.0 / cell + 0.5) - 1);
  ivec2 c = ivec2(i);
  ivec2 d = (c + ivec2(1)) & m;
  c = c & m;
  return mix(mix(hash2f(c, s), hash2f(ivec2(d.x, c.y), s), f.x),
             mix(hash2f(ivec2(c.x, d.y), s), hash2f(d, s), f.x), f.y);
}
#ifndef FS_PLAIN
// Deviation of the colour of one layer at p; push = tilt of the normal along world x and z.
// The widest scale of grass, rock and forest uses a photo taken from the air.
vec3 fsTile(float layer, vec2 p, vec2 dx, vec2 dy, float close, out vec2 push) {
  mat2 A = mat2(0.8, 0.6, -0.6, 0.8) / 12.8;
  vec3 o = textureGrad(uTile, vec3(A * p, layer), A * dx, A * dy).rgb - vec3(0.5);
  push = vec2(0.0);
#ifndef FS_LOW_TILES
  mat2 B = mat2(0.28, 0.96, -0.96, 0.28) / 40.96;
  float wide = layer == 0.0 ? 8.0 : (layer == 3.0 ? 9.0 : (layer == 2.0 ? 10.0 : layer));
  o += 0.9 * (textureGrad(uTile, vec3(B * p, wide), B * dx, B * dy).rgb - vec3(0.5));
  if (close < 1.0) {
    vec2 n = textureGrad(uTile, vec3(B * p, wide + ${TILES}.0), B * dx, B * dy).xy - vec2(0.5);
    push = (1.0 - close) * 1.3 * vec2(0.28 * n.x + 0.96 * n.y, -0.96 * n.x + 0.28 * n.y);
  }
#endif
  if (close > 0.0) {
    o += close * (textureGrad(uTile, vec3(p * 0.25, layer), dx * 0.25, dy * 0.25).rgb - vec3(0.5));
#ifndef FS_LOW_TILES
    vec2 n = textureGrad(uTile, vec3(A * p, layer + ${TILES}.0), A * dx, A * dy).xy - vec2(0.5);
    push += close * 1.3 * vec2(0.8 * n.x + 0.6 * n.y, -0.6 * n.x + 0.8 * n.y);
#endif
  }
  return o;
}
#endif
// Fields: bent bricks of 256 x 128 m, half of them split. px = pixel size in metres.
vec3 fsField(vec2 p, float px, float v, float soil) {
  vec2 q = p + 90.0 * (vec2(fsNoise(p, 512.0, 31u), fsNoise(p, 512.0, 32u)) - vec2(0.5));
  float row = floor(q.y / 128.0);
  float x = q.x + 128.0 * mod(row, 2.0);
  float col = floor(x / 256.0);
  vec2 l = vec2(x - col * 256.0, q.y - row * 128.0);
  ivec2 id = ivec2(int(col) & 63, int(row) & 127);
  float wide = 256.0;
  if (hash2f(id, 33u) > 0.45) {
    wide = 128.0;
    if (l.x >= 128.0) { l.x -= 128.0; id.x += 64; }
  }
  float r = hash2f(id, 34u) * 7.0;
  float tint = hash2f(id, 35u) - 0.5;
  float turn = hash2f(id, 36u);
  vec3 c = ${glCol('#68743F')};
  float rows = 0.22;
  if (r > 1.0) { c = ${glCol('#97905A')}; rows = 0.16; }
  if (r > 2.0) { c = ${glCol('#A8976A')}; rows = 0.12; }
  if (r > 3.0) { c = ${glCol('#75624D')}; rows = 0.3; }
  if (r > 4.0) { c = ${glCol('#7F8650')}; rows = 0.18; }
  if (r > 5.0) { c = ${glCol('#5E6D3E')}; rows = 0.0; }
  if (r > 6.0) { c = ${glCol('#6F7748')}; rows = 0.0; }
  c *= 1.0 + tint * 0.2 + v * 0.2 + (soil - 0.5) * 0.28;
#ifndef FS_PLAIN
  float along = turn > 0.5 ? l.x : l.y;
  c *= 1.0 + rows * (0.5 - fsDash(along, 0.75, 0.375, px));
  if (rows > 0.0) c *= 1.0 - 0.3 * (fsDash(along, 24.0, 0.45, px) + fsDash(along + 1.9, 24.0, 0.45, px));
#endif
  float e = min(min(l.x, wide - l.x), min(l.y, 128.0 - l.y));
  float hedge = fsBox(e, -1.0, turn > 0.3 ? 2.2 + 1.5 * soil : 0.5, max(px, 0.5));
  if (tint > 0.28) c = mix(c, ${glCol('#8F8268')}, fsBox(e, 2.5, 5.5, max(px, 0.3)));
  return mix(c, ${glCol('#3B482C')}, hedge * 0.85);
}
// wp: world position (xz may run past 16384, everything here repeats over it). mask: temp, moist, forest, pad.
// Call it outside of any branch, it takes derivatives.
void terrainSurface(vec3 wp, vec3 nrm, vec4 mask, float slope, float dist, out vec3 albedo, out float rough, inout vec3 nOut) {
  vec3 gx = dFdx(wp);
  vec3 gy = dFdy(wp);
  float px = max(max(length(gx.xz), length(gy.xz)), 0.03);
  float n0 = fsNoise(wp.xz, 1024.0, 21u);
  float n1 = fsNoise(wp.xz, 256.0, 22u);
  float n2 = fsNoise(wp.xz, 64.0, 23u);
  float v = (n0 - 0.5) * 0.6 + (n1 - 0.5) * 0.6 + (n2 - 0.5) * 0.4;

  float farm = (1.0 - smoothstep(0.08, 0.13, slope)) * smoothstep(0.24, 0.34, mask.y) * (1.0 - smoothstep(0.74, 0.86, mask.y))
    * (1.0 - smoothstep(0.08, 0.3, mask.z)) * (1.0 - smoothstep(0.02, 0.3, mask.w)) * smoothstep(0.38, 0.46, mask.x) * smoothstep(4.0, 8.0, wp.y);
  farm *= smoothstep(0.34, 0.42, fsNoise(wp.xz, 2048.0, 24u));
  float own = smoothstep(0.55, 0.95, mask.w);
  float paved = own * smoothstep(0.12, 0.6, mask.z + (n2 - 0.5) * 0.35);
  float wood = smoothstep(0.25, 0.6, mask.z + v * 0.3) * (1.0 - own);
  float sand = 1.0 - smoothstep(1.8, 4.2, wp.y + v * 3.0);
  float cold = 1.0 - smoothstep(0.18, 0.36, mask.x + v * 0.06);
  float rock = max(smoothstep(0.58, 0.88, slope + v * 0.35), cold * 0.55) * (1.0 - 0.8 * wood);
  float snow = (1.0 - smoothstep(0.09, 0.17, mask.x + v * 0.1)) * (1.0 - smoothstep(0.75, 1.15, slope + v * 0.3));

  float des = smoothstep(0.85, 0.91, mask.x) * (1.0 - smoothstep(0.08, 0.2, mask.y));                        // desert

  float w[6];
  w[0] = 1.0; w[1] = farm; w[2] = wood; w[3] = rock; w[4] = max(max(sand, paved), des); w[5] = snow;
  float left = 1.0;
  for (int i = 5; i > 0; i--) { float k = w[i] * left; left -= k; w[i] = k; }
  w[0] = left;

  // Meadow: dry to lush by moisture, with patches of heath and rough grass, never one flat green.
  vec3 c[6];
  c[0] = mix(${glCol('#8C8252')}, ${glCol('#556B33')}, smoothstep(0.25, 0.62, mask.y + v * 0.4));
  c[0] = mix(c[0], ${glCol('#665F40')}, smoothstep(0.5, 0.8, n1 * 0.6 + n2 * 0.4) * 0.55);
  c[0] = mix(c[0], ${glCol('#75705A')}, cold * 0.7);
  c[0] = mix(c[0], ${glCol('#66793E')}, mask.w * 0.8);
  c[1] = c[0];
  if (farm > 0.01) c[1] = fsField(wp.xz, px, v, n2);
  c[2] = mix(${glCol('#2B382B')}, ${glCol('#3A472C')}, smoothstep(0.36, 0.62, mask.x + (n1 - 0.5) * 0.25));
  c[3] = mix(${glCol('#706C66')}, ${glCol('#867F74')}, n1);
  // Rock faces: bent layers of light and dark stone, cracks, dark wet streaks down the slope, scree and moss in the hollows
  float crack = 1.0;
  if (rock > 0.02) {
    float a = fsNoise(wp.xz + vec2(wp.y * 0.6, -wp.y * 0.4), 32.0, 31u), b = fsNoise(wp.xz - vec2(wp.y * 0.5, wp.y * 0.7), 8.0, 32u), bed = wp.y * 0.055 + n1 * 5.0 + a * 1.4;
    float layer = abs(fract(bed) - 0.5) * 2.0, thin = abs(fract(bed * 3.7 + b * 0.5) - 0.5) * 2.0, fine = 1.0 - smoothstep(4.0, 14.0, px);
    c[3] = mix(c[3], ${glCol('#A79F92')}, smoothstep(0.45, 0.85, layer) * 0.42); c[3] = mix(c[3], ${glCol('#4B4743')}, smoothstep(0.62, 0.9, thin) * 0.4 * fine);
    crack = mix(1.0, 0.55 + 0.45 * smoothstep(0.0, 0.16, abs(a * 2.0 - 1.0)), 1.0 - smoothstep(12.0, 30.0, px)) * mix(1.0, 0.68 + 0.32 * smoothstep(0.0, 0.2, abs(b * 2.0 - 1.0)), fine);
    c[3] = mix(c[3], ${glCol('#5C6340')}, smoothstep(0.5, 0.72, n2) * (1.0 - smoothstep(0.8, 1.15, slope)) * (1.0 - cold) * 0.6); c[3] *= crack;
  }
  c[4] = mix(${glCol('#76694F')}, ${glCol('#A99B78')}, smoothstep(0.15, 1.1, wp.y));
  c[3] = mix(c[3], mix(${glCol('#8A5A3C')}, ${glCol('#A87850')}, n1), des);
  c[4] = mix(c[4], mix(${glCol('#B98A55')}, ${glCol('#D2AC74')}, smoothstep(0.25, 0.75, n0 * 0.5 + n1 * 0.5)), des);
  c[4] = mix(c[4], mix(${glCol('#7D7A73')}, ${glCol('#8F8B80')}, n1), paved);
  c[5] = ${glCol('#E2E6EA')};

#ifdef FS_PLAIN
  albedo = (c[0] * w[0] + c[1] * w[1] + c[2] * w[2] + c[3] * w[3] + c[4] * w[4] + c[5] * w[5]) * (1.0 + v * 0.35);
  rough = 0.95;
#else
  int ia = 0;
  int ib = 0;
  float wa = -1.0;
  float wb = -1.0;
  for (int i = 0; i < 6; i++) {
    if (w[i] > wa) { wb = wa; ib = ia; wa = w[i]; ia = i; }
    else if (w[i] > wb) { wb = w[i]; ib = i; }
  }
  float shine[6];
  shine[0] = 0.95; shine[1] = 0.95; shine[2] = 1.0; shine[3] = 0.85; shine[4] = 0.8; shine[5] = 0.6;

  // Rock is slid sideways with height, so cliffs do not show long smears.
  vec2 lean = vec2(0.55, -0.75);
  float ya = ia == 3 ? 1.0 : 0.0;
  float yb = ib == 3 ? 1.0 : 0.0;
  float close = 1.0 - smoothstep(500.0, 1400.0, dist);
  vec2 na;
  vec2 nb = vec2(0.0);
  vec3 da = fsTile(float(ia), wp.xz + lean * wp.y * ya, gx.xz + lean * gx.y * ya, gy.xz + lean * gy.y * ya, close, na);
  vec3 db = vec3(0.0);
  float t = 0.0;
  if (wb > 0.02) {
    db = fsTile(float(ib), wp.xz + lean * wp.y * yb, gx.xz + lean * gx.y * yb, gy.xz + lean * gy.y * yb, close, nb);
    t = smoothstep(-0.35, 0.35, wb - wa + (db.g - da.g) * 0.9);
  }
  vec3 d = mix(da, db, t);
  albedo = mix(c[ia], c[ib], t) * clamp(vec3(1.0 + v * 0.4) + d * 1.9, 0.2, 2.1);
  rough = clamp(mix(shine[ia], shine[ib], t) - d.g * 0.2, 0.3, 1.0);
  t = clamp(t, 0.0, 1.0);
  nOut = normalize(nOut + vec3(mix(na.x, nb.x, t), 0.0, mix(na.y, nb.y, t)));
#endif
}
`;

  // Walls and roofs in metres: t.x along, t.y up, t.z = what it is made of (WALL below).
  const WALL = { plain: 0, steel: 1, windows: 2, roof: 3, glass: 4, door: 5 };
  const mason = () => GLSL_BOX + glslTile() + `
varying vec3 vT;
float fsPane = 0.0;                                          // 1 on window glass
void fsMason(vec3 t, inout vec3 col, out float glow) {
  vec2 fw = max(vec2(length(vec2(dFdx(t.x), dFdy(t.x))), length(vec2(dFdx(t.y), dFdy(t.y)))), vec2(0.01));
  float kind = floor(t.z + 0.5); if (kind > 8.5) { glow = 0.0; return; }
  // Red paint means bricks and clay tiles, other paint plaster and slate
  bool red = col.r > col.b * 1.5;
  vec3 at = vec3(t.xy * 0.4, 7.0);
  if (kind == 1.0 || kind == 5.0) at.z = 15.0;
  if (kind == 2.0 || (kind == 0.0 && red)) at.z = red ? 14.0 : 13.0;
  if (kind == 3.0) at.z = red ? 12.0 : 11.0;
  if (at.z == 14.0) at.xy = t.xy * 0.7;
  vec4 a = fsTex(at);
  vec4 b = fsTex(vec3(t.x * 0.31, t.y * 0.045, 4.0));
  glow = 0.0;
  if (kind != 3.0 && kind != 4.0) col *= mix(0.74, 1.0, smoothstep(-0.2, 1.8, t.y));
  col *= clamp(vec3(1.0 + (b.g - 0.5) * 0.7) + (a.rgb - vec3(0.5)) * (kind == 4.0 ? 0.3 : 1.9), 0.3, 1.8);
  if (kind == 1.0) col *= 1.05 - 0.14 * fsDash(t.x, 0.3, 0.1, fw.x);
  if (kind == 3.0) col *= 1.02 - 0.15 * fsDash(t.y, 0.38, 0.05, fw.y);
  if (kind == 2.0) {
    float win = fsDash(t.x - 0.8, 3.0, 1.4, fw.x) * fsDash(t.y - 0.9, 3.2, 1.3, fw.y);
    float edge = fsDash(t.x - 0.7, 3.0, 1.6, fw.x) * fsDash(t.y - 0.8, 3.2, 1.5, fw.y);
    col = mix(col, vec3(0.62), max(edge - win, 0.0) * 0.7);
    col = mix(col, vec3(0.022, 0.034, 0.042), win); fsPane = win;
    glow = win * step(0.45, fract(floor(t.x / 3.0) * 0.618 + floor(t.y / 3.2) * 0.371));
  }
  if (kind == 4.0) {
    float bar = max(fsDash(t.x, 1.5, 0.08, fw.x), fsDash(t.y, 1.6, 0.08, fw.y));
    col = mix(vec3(0.025, 0.045, 0.055), vec3(0.45), bar);
    glow = (1.0 - bar) * 0.45 * step(0.62, fract(sin(dot(floor(vec2(t.x / 1.5, t.y / 1.6)), vec2(12.99, 78.23))) * 4375.5));      // some rooms are lit
  }
  if (kind == 5.0) {
    col *= 1.0 - 0.6 * fsDash(t.x, 3.0, 0.07, fw.x);
    col *= 1.06 - 0.3 * fsDash(t.y, 0.55, 0.08, fw.y);
  }
}
`;
  const MASON_COLOR = `
  float masonGlow = 0.0;
  fsMason(vT, diffuseColor.rgb, masonGlow);
  totalEmissiveRadiance += masonGlow * uNight * vec3(0.9, 0.62, 0.32);
  if (fsPane > 0.01) {                          // window glass mirrors the sky, most when seen at a flat angle
    vec3 pn = normalize(vNormal) * mat3(viewMatrix), pv = normalize(vRel); if (dot(pn, pv) > 0.0) pn = -pn; vec3 pr = reflect(pv, pn); pr.y = abs(pr.y);
    totalEmissiveRadiance += fsPane * fsSky(pr) * (0.1 + 0.75 * pow(1.0 - clamp(-dot(pn, pv), 0.0, 1.0), 4.0));
  }
`;

  // ---------- mesh builder ----------
  // Every part is made from closed lofts or flat convex shapes. A loft measures its own volume and turns
  // its faces outward, so left and right halves can use the same code.
  class Mesher {
    constructor() {
      this.P = []; this.N = []; this.UV = []; this.K = []; this.T = []; this.I = [];
      this.k = [1, 1, 1];
      this.m = null; this.nm = new THREE.Matrix3();
      this.v3 = new THREE.Vector3();
    }
    color(hex) { this.k = lin(hex); return this; }
    at(matrix) { this.m = matrix; if (matrix) this.nm.getNormalMatrix(matrix); return this; } // no mirroring here
    vert(p, n, uv, t, k) {
      const v = this.v3.set(p[0], p[1], p[2]);
      if (this.m) v.applyMatrix4(this.m);
      this.P.push(v.x, v.y, v.z);
      v.set(n[0], n[1], n[2]);
      if (this.m) v.applyMatrix3(this.nm);
      v.normalize();
      this.N.push(v.x, v.y, v.z);
      this.UV.push(uv ? uv[0] : 0, uv ? uv[1] : 0);
      this.T.push(t ? t[0] : 0, t ? t[1] : 0, t ? t[2] : 0);
      const c = k || this.k;
      this.K.push(c[0], c[1], c[2]);
      return this.P.length / 3 - 1;
    }
    // Flat convex shape, corners counter-clockwise seen from outside, first edge along the wall.
    poly(pts, type, x0, y0, uv) {
      const a = pts[0], b = pts[1], sub = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
      let e = sub(b, a);
      const l = Math.hypot(e[0], e[1], e[2]) || 1;
      e = e.map(v => v / l);
      const f = sub(pts[2], a);
      let n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
      const nl = Math.hypot(n[0], n[1], n[2]) || 1;
      n = n.map(v => v / nl);
      const u = [n[1] * e[2] - n[2] * e[1], n[2] * e[0] - n[0] * e[2], n[0] * e[1] - n[1] * e[0]];
      const ids = pts.map(p => {
        const d = sub(p, a);
        return this.vert(p, n, uv ? uv(p) : null,
          [(x0 || 0) + d[0] * e[0] + d[1] * e[1] + d[2] * e[2], (y0 || 0) + d[0] * u[0] + d[1] * u[1] + d[2] * u[2], type || 0]);
      });
      for (let i = 1; i < ids.length - 1; i++) this.I.push(ids[0], ids[i], ids[i + 1]);
      return this;
    }
    box(x0, y0, z0, x1, y1, z1, type, topType, foot) {
      const w = type || 0, y = foot || 0;
      this.poly([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], w, 0, y);
      this.poly([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], w, 0, y);
      this.poly([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], w, 0, y);
      this.poly([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], w, 0, y);
      this.poly([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], topType || 0);
      this.poly([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], 0);
      return this;
    }
    // Leaf card: centre, half side vectors, cell of the leaf picture, normal and colour from the corner position.
    card(c, ax, ay, cell, nrm, col) {
      const u = (cell % 3) / 3, v = cell < 3 ? 0.5 : 0, id = [];
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const p = [c[0] + ax[0] * a + ay[0] * b, c[1] + ax[1] * a + ay[1] * b, c[2] + ax[2] * a + ay[2] * b];
        id.push(this.vert(p, nrm(p), [u + (a + 1) / 6, v + (b + 1) / 4], null, col(p)));
      }
      this.I.push(id[0], id[1], id[2], id[0], id[2], id[3]);
      return this;
    }
    // rings: arrays of points, all the same length, each ring closed on itself.
    // o: capA, capB (flat ends), uv(p), t(p), col(p), pick(i, j) (which quads to emit), inside (faces look inward)
    loft(rings, o) {
      o = o || {};
      const R = rings.length, M = rings[0].length, NN = new Float64Array(R * M * 3), tris = [];
      const mid = r => { const c = [0, 0, 0]; for (const p of r) for (let k = 0; k < 3; k++) c[k] += p[k] / M; return c; };
      const at = i => rings[(i / M) | 0][i % M];
      const cross = (a, b, c) => {
        const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
        return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
      };
      const vol = (a, b, c) => a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
      let V = 0;
      for (let i = 0; i < R - 1; i++) for (let j = 0; j < M; j++) {
        const j1 = (j + 1) % M, a = i * M + j, b = i * M + j1, c = (i + 1) * M + j1, d = (i + 1) * M + j;
        const keep = !o.pick || o.pick(i, j);
        for (const t of [[a, b, c], [a, c, d]]) {
          const p = at(t[0]), q = at(t[1]), r = at(t[2]), n = cross(p, q, r);
          V += vol(p, q, r);
          for (const k of t) { NN[k * 3] += n[0]; NN[k * 3 + 1] += n[1]; NN[k * 3 + 2] += n[2]; }
          if (keep && n[0] * n[0] + n[1] * n[1] + n[2] * n[2] > 1e-16) tris.push(t);
        }
      }
      const cA = mid(rings[0]), cB = mid(rings[R - 1]);
      for (let j = 0; j < M; j++) {
        const j1 = (j + 1) % M;
        V += vol(cA, rings[0][j1], rings[0][j]) + vol(cB, rings[R - 1][j], rings[R - 1][j1]);
      }
      const s = (V < 0 ? -1 : 1) * (o.inside ? -1 : 1);
      const put = (p, n) => this.vert(p, n, o.uv ? o.uv(p) : null, o.t ? o.t(p) : null, o.col ? o.col(p) : null);
      const ids = new Int32Array(R * M).fill(-1);
      const id = k => {
        if (ids[k] < 0) ids[k] = put(at(k), [NN[k * 3] * s, NN[k * 3 + 1] * s, NN[k * 3 + 2] * s]);
        return ids[k];
      };
      for (const t of tris) {
        if (s > 0) this.I.push(id(t[0]), id(t[1]), id(t[2])); else this.I.push(id(t[0]), id(t[2]), id(t[1]));
      }
      const cap = (ring, c, turn) => {
        const n = [0, 0, 0];
        for (let j = 0; j < M; j++) {
          const q = turn > 0 ? cross(c, ring[j], ring[(j + 1) % M]) : cross(c, ring[(j + 1) % M], ring[j]);
          for (let k = 0; k < 3; k++) n[k] += q[k] * s;
        }
        const c0 = put(c, n), e = ring.map(p => put(p, n));
        for (let j = 0; j < M; j++) {
          const j1 = (j + 1) % M;
          if (turn * s > 0) this.I.push(c0, e[j], e[j1]); else this.I.push(c0, e[j1], e[j]);
        }
      };
      if (o.capA) cap(rings[0], cA, -1);
      if (o.capB) cap(rings[R - 1], cB, 1);
      return this;
    }
    // Round or oval rod from a to b. flat = second radius / first (for streamlined struts), long = direction of the long side
    rod(a, b, ra, rb, n, o) {
      o = o || {};
      const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      const x = o.long ? new THREE.Vector3().fromArray(o.long) : Math.abs(d.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1);
      x.addScaledVector(d, -x.dot(d)).normalize();
      const y = new THREE.Vector3().crossVectors(d, x), flat = o.flat || 1;
      const ring = (p, r) => {
        const out = [];
        for (let i = 0; i < n; i++) {
          const t = i / n * Math.PI * 2, c = Math.cos(t) * r, s = Math.sin(t) * r * flat;
          out.push([p[0] + x.x * c + y.x * s, p[1] + x.y * c + y.y * s, p[2] + x.z * c + y.z * s]);
        }
        return out;
      };
      return this.loft([ring(a, ra), ring(b, rb)], Object.assign({ capA: true, capB: true }, o));
    }
    ball(c, rx, ry, rz, n, m, o, wobble) {
      const rings = [];
      for (let i = 0; i <= m; i++) {
        const t = i / m * Math.PI, ring = [], sn = i === m ? 0 : Math.sin(t);
        for (let j = 0; j < n; j++) {
          const p = (j + (i & 1) * 0.5) / n * Math.PI * 2;
          const k = wobble && i > 0 && i < m ? 1 + wobble * (C.hash2f(i, j, 7) * 2 - 1) : 1;
          ring.push([c[0] + sn * Math.cos(p) * rx * k, c[1] - Math.cos(t) * ry * k, c[2] + sn * Math.sin(p) * rz * k]);
        }
        rings.push(ring);
      }
      return this.loft(rings, o);
    }
    // Flat disc facing +Z; uv = [u0, v0, u1, v1]
    disc(cx, cy, cz, r, n, uv) {
      const nz = [0, 0, 1], q = uv || [0, 0, 1, 1];
      const c = this.vert([cx, cy, cz], nz, [(q[0] + q[2]) / 2, (q[1] + q[3]) / 2]);
      let first = 0;
      for (let i = 0; i < n; i++) {
        const t = i / n * Math.PI * 2, x = Math.cos(t), y = Math.sin(t);
        const k = this.vert([cx + x * r, cy + y * r, cz], nz, [q[0] + (q[2] - q[0]) * (0.5 + x / 2), q[1] + (q[3] - q[1]) * (0.5 + y / 2)]);
        if (i === 0) first = k; else this.I.push(c, k - 1, k);
      }
      this.I.push(c, first + n - 1, first);
      return this;
    }
    build() {
      const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.BufferAttribute(new Float32Array(a), n);
      g.setAttribute('position', f(this.P, 3));
      g.setAttribute('normal', f(this.N, 3));
      g.setAttribute('uv', f(this.UV, 2));
      g.setAttribute('color', f(this.K, 3));
      if (this.T.some(v => v !== 0)) g.setAttribute('aT', f(this.T, 3));
      g.setIndex(this.I);
      return g;
    }
  }

  // ---------- trees ----------
  // Both versions of a tree use the same dither pattern, so one takes over where the other lets go.
  // uEye (the real camera, also in the shadow pass) is declared by patchLit.
  const FADE_VERT = `
uniform float uNear;
uniform float uFar;
varying vec2 vFade;
vec2 fsFade(float d) {
  return vec2(uNear > 0.0 ? smoothstep(uNear * 0.88, uNear, d) : 1.0, smoothstep(uFar * 0.88, uFar, d));
}
`;
  const FADE_FRAG = `
varying vec2 vFade;
void fsDither() {
  float z = 0.01 + 0.98 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  if (z > vFade.x || z < vFade.y) discard;
}
`;
  const fade = () => ({ uNear: { value: 0 }, uFar: { value: 1e6 } });
  const uTile = { value: null }, uLeaf = { value: null }, uLeafSize = { value: 512 };
  const tileUniforms = more => Object.assign(full() ? { uTile } : {}, more);

  // aI = x, z, y, kind + scale / 10
  function treeMaterial(kind, far) {
    const leaves = full();
    const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, alphaToCoverage: leaves });
    m.userData = fade();
    return FS.sky.patchLit(m, {
      key: leaves ? 'tree' : 'treePlain',
      uniforms: Object.assign({ uKind: { value: kind }, uNear: m.userData.uNear, uFar: m.userData.uFar }, leaves ? { uLeaf, uLeafSize } : {}),
      vertexPars: FADE_VERT + `
attribute vec4 aI;
uniform float uKind;
varying vec2 vLeaf;
`,
      vertexMain: `
  {
    float r = fract(aI.x * 0.7317 + aI.y * 0.3719);
    float c = ${FS.block ? '1.0' : 'cos(r * 6.2832)'};        // blocks stand in line
    float s = ${FS.block ? '0.0' : 'sin(r * 6.2832)'};
    vec3 foot = vec3(aI.x, aI.z, aI.y);
    float size = fract(aI.w) * 10.0;
    vFade = fsFade(distance((modelMatrix * vec4(foot, 1.0)).xyz, uEye));
    if (abs(floor(aI.w) - uKind) > 0.5 || vFade.x <= 0.0 || vFade.y >= 1.0) size = 0.0;
    vLeaf = uv;
    transformed = vec3(c * transformed.x + s * transformed.z, transformed.y, c * transformed.z - s * transformed.x) * size + foot;
#ifndef FS_DEPTH
    vec3 turned = vec3(c * objectNormal.x + s * objectNormal.z, objectNormal.y, c * objectNormal.z - s * objectNormal.x);
    transformedNormal = normalMatrix * turned;
    vNormal = normalize(transformedNormal);
    vColor.rgb *= mix(vec3(0.78, 0.86, 0.9), vec3(1.26, 1.12, 0.92), fract(r * 7.13));
#endif
  }
`,
      fragPars: FADE_FRAG + (leaves ? `
uniform sampler2D uLeaf;
uniform float uLeafSize;
varying vec2 vLeaf;
` : ''),
      // The cut goes down with distance: small mips of a leaf picture lose coverage and trees would get thin.
      fragColor: leaves ? `
  vec2 leaf = texture2D(uLeaf, vLeaf).rg;
  vec2 leafPx = vLeaf * vec2(3.0, 2.0) * uLeafSize;
  float leafLod = log2(max(max(length(dFdx(leafPx)), length(dFdy(leafPx))), 1.0));
  float leafCut = clamp(0.5 - 0.08 * leafLod, 0.2, 0.5);
  diffuseColor.a = clamp((leaf.g - leafCut) / max(fwidth(leaf.g), 0.02) + 0.5, 0.0, 1.0);
  if (diffuseColor.a < 0.1) discard;
  fsDither();
  diffuseColor.rgb *= 0.25 + 1.6 * leaf.r;
` : '\n  fsDither();\n',
      // Leaf cards use the normal of the whole crown, on both of their sides.
      fragNormal: leaves ? '\n  normal = normalize(vNormal);\n' : '',
      cast: far ? false : leaves ? {
        fragPars: '\nuniform sampler2D uLeaf;\nvarying vec2 vLeaf;\n',
        fragColor: '\n  if (texture2D(uLeaf, vLeaf).g < 0.4) discard;\n',
      } : true,
    });
  }

  const shadeCol = (hex, y0, y1, low) => { // darker towards the bottom, baked
    const k = lin(hex);
    return p => { const t = Math.max(0, Math.min(1, (p[1] - y0) / (y1 - y0))), s = low + (1 - low) * t; return [k[0] * s, k[1] * s, k[2] * s]; };
  };
  const ringY = (y, r, n, jag) => {
    const out = [];
    for (let j = 0; j < n; j++) { const t = j / n * Math.PI * 2, k = r * (jag && j & 1 ? 1 - jag : 1); out.push([Math.cos(t) * k, y, Math.sin(t) * k]); }
    return out;
  };
  // Heights and crown radii follow C.TREE_H and C.TREE_R, which decide the crashes.
  const GREEN = ['#56663C', '#3B4C3C', '#5A673E'];
  const crown = (y, up) => p => { // normal of a round crown, leaning up because light also comes through the leaves
    const l = Math.hypot(p[0], p[1] - y, p[2]) || 1;
    return [p[0] / l, (p[1] - y) / l + up, p[2] / l];
  };
  function leafyTree(kind, far) {
    const g = new Mesher(), rich = FS.quality === 'high';
    const col = shadeCol(GREEN[kind], kind === 2 ? 0 : 2, [10, 12, 2][kind], kind === 2 ? 0.65 : 0.55);
    const standing = (n, half, y0, y1, cells, nrm) => {
      for (let i = 0; i < n; i++) {
        const a = i / n * Math.PI + 0.2;
        g.card([0, (y0 + y1) / 2, 0], [Math.cos(a) * half, 0, Math.sin(a) * half], [0, (y1 - y0) / 2, 0], cells[i % cells.length], nrm, col);
      }
    };
    const lying = (y, half, cell, nrm, tilt) => g.card([0, y, 0], [half, tilt || 0, 0], [0, 0, -half], cell, nrm, col);
    if (kind === 0) {
      const nrm = crown(5.6, 0.45);
      standing(2, 3.6, -0.1, 11.3, [LEAF.broad, LEAF.broad2], nrm);
      if (far) lying(7, 2.9, LEAF.cluster, nrm);
      else {
        const n = rich ? 22 : FS.quality === 'low' ? 8 : 14;
        for (let i = 0; i < n; i++) {                // leaf bunches spread over the crown, looking outward
          const y = 0.96 - 1.5 * (i + 0.5) / n, k = Math.sqrt(1 - y * y), a = i * 2.39996;
          const d = new THREE.Vector3(Math.cos(a) * k, y, Math.sin(a) * k);
          const f = new THREE.Vector3(C.hash2f(i, 1, 5) - 0.5, C.hash2f(i, 2, 5) - 0.5, C.hash2f(i, 3, 5) - 0.5).multiplyScalar(0.9).add(d).normalize();
          const x = new THREE.Vector3(0, 1, 0).cross(f);
          if (x.lengthSq() < 0.01) x.set(1, 0, 0);
          const size = 1.45 + 0.6 * C.hash2f(i, 4, 5);
          x.normalize();
          const u = new THREE.Vector3().crossVectors(f, x);
          g.card([d.x * 2.6 * (d.y < -0.1 ? 0.88 : 1), 6.3 + d.y * 3.2, d.z * 2.6 * (d.y < -0.1 ? 0.88 : 1)], x.multiplyScalar(size).toArray(), u.multiplyScalar(size).toArray(), LEAF.cluster, nrm, col);
        }
      }
    } else if (kind === 1) {
      const nrm = crown(5, 0.4);
      standing(far ? 2 : 3, 2.4, -0.2, 15.2, [LEAF.conifer], nrm);
      if (far) lying(4.6, 1.9, LEAF.conTop, nrm);
      else {
        const tiers = rich ? [[2.4, 2.3], [4.6, 2], [6.8, 1.6], [9, 1.2], [11.2, 0.75]] : [[3, 2.2], [6.5, 1.65], [10, 0.95]];
        tiers.forEach((t, i) => lying(t[0], t[1], LEAF.conTop, nrm, (i & 1 ? 0.12 : -0.12) * t[1]));
      }
    } else {
      const nrm = crown(0.4, 0.5);
      standing(far ? 2 : 3, 1.35, -0.15, 2.1, [LEAF.bush], nrm);
      if (!far) lying(1.2, 1, LEAF.cluster, nrm);
    }
    return g.build();
  }
  // Shaders off: small solid shapes, no pictures.
  function plainTree(kind, far) {
    const g = new Mesher(), col = shadeCol(['#4C5C36', '#364637', '#526038'][kind], 1, [9, 12, 2][kind], 0.55);
    if (kind === 0) {
      if (far) return g.loft([ringY(1.6, 1.4, 5), ringY(5.2, 3.1, 5), ringY(9, 2.3, 5), ringY(11, 0, 5)], { col }).build();
      g.color('#5B4C3E').rod([0, -0.4, 0], [0, 4, 0], 0.3, 0.2, 5, { capA: false, capB: false });
      g.ball([0, 7, 0], 3, 3.9, 3, 7, 5, { col }, 0.22);
      g.ball([1.4, 5, 0.9], 1.9, 1.8, 1.9, 5, 4, { col }, 0.12);
    } else if (kind === 1) {
      if (far) return g.loft([ringY(1.2, 2, 5), ringY(6, 1.5, 5), ringY(15, 0, 5)], { col }).build();
      g.color('#5B4C3E').rod([0, -0.4, 0], [0, 2.4, 0], 0.24, 0.2, 5, { capA: false, capB: false });
      const tiers = [[1.5, 2.2], [5, 0.8], [4.4, 1.75], [8.6, 0.6], [8, 1.3], [11.7, 0.35], [11.2, 0.85], [15, 0]];
      g.loft(tiers.map(t => ringY(t[0], t[1], 8, 0.2)), { col });
    } else g.ball([0, 0.8, 0], 1.2, 1.2, 1.1, far ? 5 : 7, far ? 3 : 4, { col }, 0.18);
    return g.build();
  }
  // depth: the material for the shadow pass, if patchLit made one for this level
  const model = (geometry, material) => ({ geometry, material, depth: material.userData.depthMaterial || null });
  // Block mode: trees and houses out of a few boxes. Heights follow C.TREE_H and C.HOUSE like the others
  function boxTree(kind) {
    const g = new Mesher(), wood = '#6B4E37', a = '#4F7A3A', b = '#5D8A43', f = '#2F5A3C', f2 = '#3A6A47';
    if (kind === 0) g.color(wood).box(-0.45, -0.6, -0.45, 0.45, 4.6, 0.45).color(a).box(-2.9, 4, -2.9, 2.9, 8, 2.9).color(b).box(-1.8, 8, -1.8, 1.8, 11, 1.8);
    else if (kind === 1) g.color(wood).box(-0.4, -0.6, -0.4, 0.4, 2.4, 0.4).color(f).box(-2.2, 2, -2.2, 2.2, 5.6, 2.2).color(f2).box(-1.5, 5.6, -1.5, 1.5, 10, 1.5).color(f).box(-0.75, 10, -0.75, 0.75, 15, 0.75);
    else g.color(b).box(-1.1, -0.3, -1.1, 1.1, 1.9, 1.1);
    return g.build();
  }
  function boxHouse(kind) {
    const g = new Mesher(), F = -4;
    if (kind === 0) g.color('#D2C8B4').box(-5.5, F, -4.1, 5.5, 3.4, 4.1, WALL.windows).color('#8E4F3C').box(-6, 3.4, -4.6, 6, 4.8, 4.6, WALL.roof).box(-6, 4.8, -2.6, 6, 6.6, 2.6, WALL.roof);
    else if (kind === 1) g.color('#8B5348').box(-10.5, F, -5.5, 10.5, 5, 5.5, WALL.steel).color('#6A6B68').box(-11, 5, -6, 11, 7, 6, WALL.roof).box(-11, 7, -3.4, 11, 9, 3.4, WALL.roof);
    else g.color('#B4B6B1').box(-2.8, F, -2.8, 2.8, 12, 2.8, WALL.steel).color('#A0A3A1').box(-1.7, 12, -1.7, 1.7, 14, 1.7, WALL.steel);
    return g.build();
  }
  // Any shape as blocks of the given size: the blocks its skin passes through, only the faces seen from outside. Each takes paint (uv) and colour from the skin there
  const blockOf = new WeakMap();
  function blocky(geo, size) {
    const had = blockOf.get(geo); if (had) return had; const P = geo.attributes.position, I = geo.index, n = I ? I.count : P.count; if (n < 36) return geo;
    if (!geo.boundingBox) geo.computeBoundingBox(); const B = geo.boundingBox, L = B.min.toArray(), H = B.max.toArray(), big = Math.max(...L.map((v, k) => H[k] - v)), s = Math.min(size, Math.max(big / 9, size / 6)); if (!(big > 0)) return geo;           // small things get small blocks
    const lo = L.map(v => Math.floor(v / s) - 1), N = H.map((v, k) => Math.floor(v / s) + 2 - lo[k]), at = (x, y, z) => x + N[0] * (y + N[1] * z), tot = N[0] * N[1] * N[2]; if (tot > 4e6) return geo;
    const full = new Uint8Array(tot), near = new Map(), A = geo.attributes, vert = k => I ? I.getX(k) : k, p = [0, 0, 0], a = [], q = [0, 0, 0];
    for (let t = 0; t < n; t += 3) {
      const v = [vert(t), vert(t + 1), vert(t + 2)]; for (let k = 0; k < 3; k++) a[k] = [P.getX(v[k]), P.getY(v[k]), P.getZ(v[k])];
      const len = Math.max(Math.hypot(a[1][0] - a[0][0], a[1][1] - a[0][1], a[1][2] - a[0][2]), Math.hypot(a[2][0] - a[0][0], a[2][1] - a[0][1], a[2][2] - a[0][2]), Math.hypot(a[2][0] - a[1][0], a[2][1] - a[1][1], a[2][2] - a[1][2])), m = Math.min(80, Math.ceil(len / (s * 0.6)));
      for (let i = 0; i <= m; i++) for (let j = 0; j <= m - i; j++) {
        const u = m ? i / m : 1 / 3, w = m ? j / m : 1 / 3; let d = 0; for (let k = 0; k < 3; k++) { p[k] = a[0][k] + (a[1][k] - a[0][k]) * u + (a[2][k] - a[0][k]) * w; q[k] = Math.floor(p[k] / s) - lo[k]; d += (p[k] / s - Math.floor(p[k] / s) - 0.5) ** 2; }
        const c = at(q[0], q[1], q[2]), old = near.get(c); full[c] = 1; if (!old || d < old[0]) near.set(c, [d, v, u, w]);
      }
    }
    const out = new Uint8Array(tot), stack = [0]; out[0] = 1; const dirs = [1, -1, N[0], -N[0], N[0] * N[1], -N[0] * N[1]];          // the air outside, from a corner on
    while (stack.length) { const c = stack.pop(), x = c % N[0], y = Math.floor(c / N[0]) % N[1], z = Math.floor(c / N[0] / N[1]); for (let k = 0; k < 6; k++) { if (k === 0 && x === N[0] - 1 || k === 1 && x === 0 || k === 2 && y === N[1] - 1 || k === 3 && y === 0 || k === 4 && z === N[2] - 1 || k === 5 && z === 0) continue; const e = c + dirs[k]; if (!out[e] && !full[e]) { out[e] = 1; stack.push(e); } } }
    const FACE = [[[1, 0, 0], [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]]], [[-1, 0, 0], [[0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0]]], [[0, 1, 0], [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]]], [[0, -1, 0], [[0, 0, 1], [0, 0, 0], [1, 0, 0], [1, 0, 1]]], [[0, 0, 1], [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]]], [[0, 0, -1], [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]]]];
    const pos = [], nor = [], idx = [], more = {}; for (const k in A) if (k !== 'position' && k !== 'normal') more[k] = [];
    for (const [c, [, v, u, w]] of near) {
      const x = c % N[0], y = Math.floor(c / N[0]) % N[1], z = Math.floor(c / N[0] / N[1]);
      for (let k = 0; k < 6; k++) if (out[c + dirs[k]]) {
        const [nn, cs] = FACE[k], o = pos.length / 3; idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
        for (const e of cs) { pos.push((x + lo[0] + e[0]) * s, (y + lo[1] + e[1]) * s, (z + lo[2] + e[2]) * s); nor.push(nn[0], nn[1], nn[2]); for (const f in more) { const F = A[f]; for (let g = 0; g < F.itemSize; g++) more[f].push(F.getComponent(v[0], g) * (1 - u - w) + F.getComponent(v[1], g) * u + F.getComponent(v[2], g) * w); } }
      }
    }
    if (!idx.length) return geo; const r = new THREE.BufferGeometry(); r.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); r.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); for (const f in more) r.setAttribute(f, new THREE.Float32BufferAttribute(more[f], A[f].itemSize));
    r.setIndex(pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1)); r.userData = geo.userData; r.computeBoundingSphere(); r.computeBoundingBox(); blockOf.set(geo, r); blockOf.set(r, r); return r;
  }
  const tree = far => kind => model(FS.block ? boxTree(kind) : full() ? leafyTree(kind, far) : plainTree(kind, far), treeMaterial(kind, far));

  // ---------- houses: sizes follow C.HOUSE ----------
  // Gabled building, ridge along x, front at z = +d/2, standing on y = 0 with a foot below it for slopes.
  const FOOT = -1.5;
  function gable(g, w, d, eave, top, wall, roof, wallType, x0) {
    const X = w / 2, Z = d / 2, o = 0.45, low = eave - o * (top - eave) / Z, end = wallType === 2 ? 0 : wallType;
    g.color(wall);
    g.poly([[-X, FOOT, Z], [X, FOOT, Z], [X, eave, Z], [-X, eave, Z]], wallType, x0 || 0, FOOT);
    g.poly([[X, FOOT, -Z], [-X, FOOT, -Z], [-X, eave, -Z], [X, eave, -Z]], wallType, x0 || 0, FOOT);
    g.poly([[X, FOOT, Z], [X, FOOT, -Z], [X, eave, -Z], [X, top, 0], [X, eave, Z]], end, 0, FOOT);
    g.poly([[-X, FOOT, -Z], [-X, FOOT, Z], [-X, eave, Z], [-X, top, 0], [-X, eave, -Z]], end, 0, FOOT);
    g.color(roof);
    g.poly([[-X - o, low, Z + o], [X + o, low, Z + o], [X + o, top, 0], [-X - o, top, 0]], WALL.roof);
    g.poly([[X + o, low, -Z - o], [-X - o, low, -Z - o], [-X - o, top, 0], [X + o, top, 0]], WALL.roof);
  }
  function houseGeometry(kind) {
    const g = new Mesher();
    if (kind === 0) {
      gable(g, 11, 8.2, 3.4, 6.9, '#C6BEAE', '#74493C', WALL.windows, 0.5);
      g.color('#85594B').box(2.6, 4.5, -1.6, 3.4, 7.4, -0.9);
      g.color('#5A4636').box(-0.55, FOOT, 4.05, 0.55, 2.2, 4.16);
    } else if (kind === 1) {
      gable(g, 21, 11, 5, 9, '#7E5247', '#6A6B68', WALL.steel);
      g.color('#5F3B33').box(-2.6, FOOT, 5.45, 2.6, 4.2, 5.62, WALL.door, 0, FOOT);
    } else {
      const t = p => [Math.atan2(p[2], p[0]) * 3, p[1], WALL.steel];
      g.color('#B4B6B1').rod([0, FOOT, 0], [0, 11.6, 0], 2.9, 2.9, 14, { t, capA: false, capB: false });
      g.color('#A0A3A1').rod([0, 11.6, 0], [0, 14, 0], 2.9, 0.5, 14, { t, capA: false });
    }
    return g.build();
  }
  function houseMaterial() {
    const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    m.userData = fade();
    return FS.sky.patchLit(m, {
      key: 'house',
      uniforms: tileUniforms({ uNear: m.userData.uNear, uFar: m.userData.uFar }),
      vertexPars: FADE_VERT + `
attribute vec4 aI;
attribute float aS;
attribute vec3 aT;
varying vec3 vT;
`,
      vertexMain: `
  {
    float c = cos(aI.w);
    float s = sin(aI.w);
    vec3 foot = vec3(aI.x, aI.z, aI.y);
    float size = aS;
    vFade = fsFade(distance((modelMatrix * vec4(foot, 1.0)).xyz, uEye));
    if (vFade.x <= 0.0 || vFade.y >= 1.0) size = 0.0;
    vT = aT;
    transformed = vec3(c * transformed.x - s * transformed.z, transformed.y, s * transformed.x + c * transformed.z) * size + foot;
#ifndef FS_DEPTH
    vec3 turned = vec3(c * objectNormal.x - s * objectNormal.z, objectNormal.y, s * objectNormal.x + c * objectNormal.z);
    transformedNormal = normalMatrix * turned;
    vNormal = normalize(transformedNormal);
    vColor.rgb *= (0.8 + 0.3 * fract(aI.x * 0.713)) * mix(vec3(1.0), vec3(1.1, 0.98, 0.88), fract(aI.y * 0.531));
#endif
  }
`,
      fragPars: mason() + FADE_FRAG,
      fragColor: MASON_COLOR + '  fsDither();\n',
      cast: true,
    });
  }

  // ---------- airport buildings: same walls, no instancing ----------
  function wallMaterial() {
    const m = new THREE.MeshLambertMaterial({ vertexColors: true });
    return FS.sky.patchLit(m, {
      key: 'wall', uniforms: tileUniforms(),
      vertexPars: '\nattribute vec3 aT;\nvarying vec3 vT;\n',
      vertexMain: '\n  vT = aT;\n',
      fragPars: mason(), fragColor: MASON_COLOR,
    });
  }

  const once = make => { const have = {}; return kind => have[kind] || (have[kind] = make(kind)); };
  FS.surfaces = {
    create(renderer) {
      if (uTile.value || !full()) return;
      const most = renderer.capabilities.getMaxAnisotropy(), low = FS.quality === 'low';
      uTile.value = makeTiles(low ? 256 : 512);     // Low: a quarter of the memory
      uTile.value.anisotropy = Math.min(low ? 2 : FS.quality === 'high' ? 8 : 4, most);
      uLeafSize.value = low ? 256 : 512;
      uLeaf.value = makeLeaves(uLeafSize.value);
    },
    get terrainGLSL() { return terrainGLSL(); },
    get terrainUniforms() { return tileUniforms(); },
    tree: once(tree(false)),
    treeFar: once(tree(true)),
    house: once(kind => model(FS.block ? boxHouse(kind) : houseGeometry(kind), houseMaterial())),
    blocky,
    wallMaterial: once(wallMaterial),
    Mesher, WALL, TILE, lin, glCol, full, tileUniforms,
    glsl: { hash: GLSL_HASH, box: GLSL_BOX, tile: glslTile },
  };
})();
