// The airfield outside the open door of the hangar page: a small real scene in metres. The door is at the origin, the field lies toward -z.
// Its light is baked into the colours for one hour of the day (DAY in page.tpl), because the scene itself stands at noon while you are in the hangar.
(function () {
  const V3 = THREE.Vector3, DEG = Math.PI / 180, FAR = 1500;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t, soft = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const lin = c => c.map(v => Math.pow(clamp(v, 0, 255) / 255, 2.2)), hex = h => lin([1, 3, 5].map(i => parseInt(h.substr(i, 2), 16)));
  let seed = 7; const rnd = (a, b) => { seed = (seed * 16807) % 2147483647; return a + (b - a) * seed / 2147483647; };
  const wave = (x, z) => 0.5 * Math.sin(x * 1.3 + 1.7 * Math.sin(z * 0.7)) + 0.3 * Math.sin(z * 2.1 + 1.3 * Math.sin(x * 1.9)) + 0.2 * Math.sin(x * 4.3 + z * 3.7);
  const canvas = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

  // Collects triangles; every corner gets its colour with sun, sky light and the haze of its distance
  function pile(L) {
    const P = [], C = [], U = [], a = new V3(), n = new V3(), nm = new THREE.Matrix3(), I = new THREE.Matrix4();
    const shade = (x, y, z, nx, ny, nz, c) => {
      const d = Math.max(0, nx * L.dir.x + ny * L.dir.y + nz * L.dir.z), up = 0.62 + 0.38 * ny, f = 1 - Math.exp(-Math.hypot(x, z) / L.air);
      for (let i = 0; i < 3; i++) C.push(mix(c[i] * (L.sky[i] * up + L.sun[i] * d), L.haze[i], f)); P.push(x, y, z);
    };
    return {
      P, C, U,
      // c: linear colour, or left out when the shape brings its own; k: factor on it
      add(geo, m, c, k) {
        const p = geo.attributes.position, N = geo.attributes.normal, K = !c && geo.attributes.color, ix = geo.index, q = [1, 1, 1]; m = m || I; nm.getNormalMatrix(m);
        for (let j = 0, l = ix ? ix.count : p.count; j < l; j++) { const i = ix ? ix.getX(j) : j; a.fromBufferAttribute(p, i).applyMatrix4(m); n.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); if (K) { q[0] = K.getX(i); q[1] = K.getY(i); q[2] = K.getZ(i); } const s = c || q; shade(a.x, a.y, a.z, n.x, n.y, n.z, k === undefined ? s : [s[0] * k, s[1] * k, s[2] * k]); }
      },
      // flat on the ground, corners in turn; w: metres for one picture of the surface
      quad(A, c, w) { for (const i of [0, 2, 1, 0, 3, 2]) { shade(A[i][0], 0, A[i][1], 0, 1, 0, c); U.push(A[i][0] / (w || 1), A[i][1] / (w || 1)); } },
      mesh(mat) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); if (U.length) g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); const o = new THREE.Mesh(g, mat); o.frustumCulled = false; return o; },
    };
  }
  const M4 = (x, y, z, rot, sx, sy, sz) => new THREE.Matrix4().compose(new V3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), rot || 0), new V3(sx || 1, sy || sx || 1, sz || sx || 1));

  let maps = null;
  function pictures() {
    const grain = (base, n, size, dark) => (g, w, h) => { g.fillStyle = base; g.fillRect(0, 0, w, h); for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${Math.random() < dark ? '0,0,0' : '255,255,255'},${Math.random() * 0.16})`; const r = 1 + Math.random() * size; g.fillRect(Math.random() * w, Math.random() * h, r, r); } };
    const tile = t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
    const puff = (g, x, y, r, c, a) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(${c},${a})`); q.addColorStop(0.45, `rgba(${c},${a * 0.62})`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); };
    maps = {
      grass: tile(canvas(256, 256, grain('#dcdcdc', 5200, 3, 0.62))), tar: tile(canvas(256, 256, grain('#e6e6e6', 4200, 2, 0.5))),
      slab: tile(canvas(512, 512, (g, w, h) => { grain('#e4e4e2', 7000, 4, 0.55)(g, w, h); for (let i = 0; i < 7; i++) puff(g, Math.random() * w, Math.random() * h, 30 + Math.random() * 60, '20,20,18', 0.13); g.strokeStyle = 'rgba(20,24,24,.55)'; g.lineWidth = 3; g.beginPath(); for (const p of [0, 256, 512]) { g.moveTo(p, 0); g.lineTo(p, h); g.moveTo(0, p); g.lineTo(w, p); } g.stroke(); })),
      dot: canvas(64, 64, g => { puff(g, 32, 32, 32, '255,255,255', 1); }),
      clouds: [0, 1, 2].map(k => canvas(512, 256, g => {                                      // heaps of soft balls: grey ones below, bright ones on top
        const heads = []; for (let i = 0; i < 5 + k; i++) heads.push([110 + i * 292 / (4 + k) + rnd(-18, 18), 158 - rnd(0, 58) * Math.sin((i + 0.5) / (5 + k) * Math.PI), rnd(44, 70)]);
        for (const [x, y, r] of heads) for (let i = 0; i < 9; i++) puff(g, x + rnd(-r, r) * 0.9, y + 30 + rnd(-6, 12), r * rnd(0.45, 0.7), '188,196,208', 0.42);
        for (const [x, y, r] of heads) for (let i = 0; i < 26; i++) { const a = rnd(0, 6.28), d = r * Math.sqrt(rnd(0, 1)) * 0.85, q = Math.sin(a) * d; puff(g, x + Math.cos(a) * d, y + q * 0.72, r * rnd(0.2, 0.42), q < r * 0.1 ? '255,255,255' : '222,227,234', 0.4); }
      })),
    };
  }

  function arch(w, h, d) {                                     // a hangar: round roof, open side toward +z
    const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(-w / 2, h * 0.5); for (let i = 1; i <= 12; i++) { const a = Math.PI * (1 - i / 12); s.lineTo(Math.cos(a) * w / 2, h * 0.5 + Math.sin(a) * h * 0.5); } s.lineTo(w / 2, 0); return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(0, 0, -d);
  }
  function build(hour) {
    if (!maps) pictures(); seed = 7;
    const D = window.DAY(hour), G = new THREE.Group(), S = D.sky.map(lin), bright = D.night ? 0.16 : Math.min(1, (D.sky[2][0] + D.sky[2][1] + D.sky[2][2]) / 560), el = clamp((80 - D.y) / 67, 0.05, 1) * 56 * DEG, az = 48 * DEG;
    const glow = lin(D.glow), top = Math.max(...glow, 0.01), power = D.night ? 0.05 : 1.25 * bright * soft((78 - D.y) / 30 + 0.25), sky = S[2].map(v => mix(v, (S[2][0] + S[2][1] + S[2][2]) / 3, 0.5)), sm = Math.max(...sky);
    const L = { dir: new V3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)), sun: glow.map(v => (0.35 + 0.65 * v / top) * power), sky: sky.map(v => v / sm * (D.night ? 0.2 : 0.62 * bright)), haze: S[4].map((v, i) => mix(v, S[3][i], 0.4)), air: D.night ? 1500 : 1250 };
    const basic = (o, order) => { const m = new THREE.MeshBasicMaterial(Object.assign({ vertexColors: true, fog: false }, o)); m.userData.order = order || 0; return m; }, lay = (p, mat) => { const o = p.mesh(mat); o.renderOrder = mat.userData.order; o.position.y = -0.02; G.add(o); return o; };

    // Ground. The grass writes the depth, what is painted on it is laid over it in turn, so nothing flickers
    const grass = pile(L), g0 = hex('#6f8d45'), g1 = hex('#8c9a52'), edge = [0, -8, -20, -40, -70, -110, -160, -230, -320, -450, -650, -950, -FAR], side = [-FAR, -900, -550, -330, -200, -120, -70, -35, 0, 35, 70, 120, 200, 330, 550, 900, FAR];
    for (let j = 0; j + 1 < edge.length; j++) for (let i = 0; i + 1 < side.length; i++) { const t = 0.5 + 0.5 * wave(i * 1.1, j * 1.3); grass.quad([[side[i], edge[j]], [side[i + 1], edge[j]], [side[i + 1], edge[j + 1]], [side[i], edge[j + 1]]], g0.map((v, q) => mix(v, g1[q], t)), 7); }
    lay(grass, basic({ map: maps.grass, side: THREE.DoubleSide }, -40));
    const over = (o, n) => basic(Object.assign({ depthTest: false, depthWrite: false, side: THREE.DoubleSide }, o), n), strip = (p, z, w, c, m) => { for (let i = 0; i + 1 < side.length; i++) p.quad([[side[i], z + w / 2], [side[i + 1], z + w / 2], [side[i + 1], z - w / 2], [side[i], z - w / 2]], c, m); };
    const TAXI = -92, RUN = -165, slab = pile(L), tar = pile(L), line = pile(L), sc = hex('#a9adab'), tc = hex('#5d6263');
    for (let x = -240; x < 240; x += 30) for (let z = 0; z > -66; z -= 11) slab.quad([[x, z], [x + 30, z], [x + 30, z - 11], [x, z - 11]], sc.map(v => v * (0.94 + 0.1 * wave(x, z))), 12);
    strip(tar, TAXI, 17, tc, 9); strip(tar, RUN, 45, tc.map(v => v * 0.8), 9); for (const x of [0, -150, 150]) tar.quad([[x - 13, -64], [x + 13, -64], [x + 9, TAXI + 8], [x - 9, TAXI + 8]], tc, 9); for (const x of [-210, 120]) tar.quad([[x - 10, TAXI - 7], [x + 10, TAXI - 7], [x + 14, RUN + 22], [x - 14, RUN + 22]], tc, 9);
    lay(slab, over({ map: maps.slab }, -39)); lay(tar, over({ map: maps.tar }, -38));
    const white = hex('#e9e9e2'), yellow = hex('#e2a93a'), bar = (x0, x1, z, w, c) => line.quad([[x0, z + w / 2], [x1, z + w / 2], [x1, z - w / 2], [x0, z - w / 2]], c);
    for (let x = -900; x < 900; x += 50) bar(x, x + 30, RUN, 0.9, white); for (const z of [RUN + 21, RUN - 21]) for (let x = -900; x < 900; x += 60) bar(x, x + 60, z, 0.9, white); for (let k = 0; k < 6; k++) for (const s of [-1, 1]) bar(60, 90, RUN + s * (3 + k * 3), 1.7, white);
    for (let x = -600; x < 600; x += 40) bar(x, x + 40, TAXI, 0.35, yellow);
    const way = []; for (let i = 0; i <= 10; i++) way.push([0, -i * 7.5]); for (let i = 1; i <= 12; i++) { const a = i / 12 * Math.PI / 2; way.push([17 * (1 - Math.cos(a)), -75 - 17 * Math.sin(a)]); } for (let i = 0; i + 1 < way.length; i++) { const [a, b] = [way[i], way[i + 1]], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz), nx = -dz / l * 0.2, nz = dx / l * 0.2; line.quad([[a[0] - nx, a[1] - nz], [a[0] + nx, a[1] + nz], [b[0] + nx, b[1] + nz], [b[0] - nx, b[1] - nz]], yellow); }
    lay(line, over({}, -37));

    // Everything that stands. dark(): its shadow on the ground, drawn away from the sun
    const all = pile(L), veil = [], long = Math.min(4.5, 1 / Math.tan(Math.max(el, 0.1))), sx = -Math.sin(az) * long, sz = Math.cos(az) * long;
    const dark = (x, z, w, d, h, rot) => { if (power < 0.12) return; const c = Math.cos(rot || 0), s = Math.sin(rot || 0), K = []; for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) for (const k of [0, 1]) K.push([x + c * i * w / 2 + s * j * d / 2 + k * sx * h, z - s * i * w / 2 + c * j * d / 2 + k * sz * h]); K.sort((p, q) => p[0] - q[0] || p[1] - q[1]); const turn = (o, p, q) => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]), half = l => { const r = []; for (const p of l) { while (r.length > 1 && turn(r[r.length - 2], r[r.length - 1], p) <= 0) r.pop(); r.push(p); } r.pop(); return r; }, H = half(K).concat(half(K.reverse())); for (let i = 1; i + 1 < H.length; i++) for (const p of [H[0], H[i], H[i + 1]]) veil.push(p[0], 0, Math.min(-0.05, p[1])); };
    const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), tube = new THREE.CylinderGeometry(1, 1, 1, 14).translate(0, 0.5, 0), put = (g, x, y, z, w, h, d, c, rot) => all.add(g, M4(x, y, z, rot, w, h, d), hex(c));
    const windows = [], glass = D.night || bright < 0.6 ? '#ffd58a' : '#8fb3c4', shine = (x, y, z, w, h, d, rot) => { put(box, x, y, z, w, h, d, glass, rot); if (D.night || bright < 0.6) windows.push([x, y + h / 2, z]); };
    for (const [x, w, c] of [[-128, 46, '#8d9a9c'], [-72, 46, '#9aa39d'], [-16, 46, '#8d9a9c']]) { all.add(arch(w, 17, 38), M4(x, 0, -232), hex(c)); put(box, x, 0, -231.7, w * 0.8, 8.6, 0.6, '#3c4648'); for (let i = -3; i <= 3; i++) put(box, x + i * w * 0.112, 0, -231.3, 0.4, 8.6, 0.5, '#59666a'); put(box, x, 8.6, -231.2, w * 0.84, 0.9, 0.8, '#d9922f'); shine(x, 10.6, -231.6, w * 0.42, 1.8, 0.3); dark(x, -251, w, 38, 13); }
    { const x = 74, z = -236; put(box, x + 22, 0, z, 62, 8, 18, '#c3bdae'); put(box, x + 22, 8, z, 64, 0.7, 20, '#6b706c'); for (let i = 0; i < 9; i++) for (const y of [1.6, 5]) shine(x - 4 + i * 6.4, y, z + 9, 4, 1.7, 0.3); dark(x + 22, z, 62, 18, 8);          // offices and the tower
      put(tube, x, 0, z, 3.6, 25, 3.6, '#d3cdbd'); put(tube, x, 25, z, 6.4, 0.8, 6.4, '#5b6362'); put(tube, x, 25.8, z, 5.4, 3.4, 5.4, glass); for (let i = 0; i < 8; i++) put(box, x + Math.cos(i * 0.785) * 5.4, 25.8, z + Math.sin(i * 0.785) * 5.4, 0.35, 3.4, 0.35, '#4a5251'); put(tube, x, 29.2, z, 6.6, 0.9, 6.6, '#d9dcd6'); put(tube, x, 30, z, 0.16, 8, 0.16, '#c5482f'); if (windows.length) windows.push([x, 27.5, z + 5.6]); dark(x, z, 7, 7, 28); }
    for (const x of [140, 158]) { put(tube, x, 0, -120, 7, 8, 7, '#d8d8d0'); put(tube, x, 8, -120, 7.2, 0.4, 7.2, '#8f9692'); dark(x, -120, 12, 12, 8); }
    for (const x of [-56, 60, 178, -174]) { put(tube, x, 0, -66, 0.18, 17, 0.18, '#8b9391'); put(box, x, 17, -66, 3.4, 0.7, 0.8, '#5c6464'); dark(x, -66, 0.4, 0.4, 17); if (windows.length) windows.push([x, 17.2, -65.4, 3]); }
    put(tube, 34, 0, -122, 0.12, 7, 0.12, '#d8d8d0'); { const c = new THREE.CylinderGeometry(0.42, 0.85, 4.2, 12, 1, true).rotateZ(Math.PI / 2 - 0.2).translate(-2.1, 6.6, 0); all.add(c, M4(34, 0, -122), hex('#e2662f')); }          // windsock
    const model = k => FS.ground.shape && FS.ground.shape(k), jet = model('parked'), truck = model('truck'), van = model('van'), stand = (g, x, z, rot, w, d, h) => { if (!g) return; all.add(g, M4(x, 0, z, rot)); dark(x, z, w, d, h, rot); };
    stand(jet, -24, -50, -1.15, 13, 3, 1.8); stand(jet, -43, -51, -1.15, 13, 3, 1.8); stand(jet, -62, -52, -1.15, 13, 3, 1.8); stand(jet, 46, -52, -1.95, 13, 3, 1.8); stand(truck, 21, -40, 2.75, 7, 2.6, 2.6); stand(van, 31, -57, 0.1, 6, 2.4, 2.4); stand(truck, -9, -96, 0, 7, 2.6, 2.6);
    // Trees: firs of four skirts and round ones of three balls, thick at the back, loose groups in front
    const cone = [0, 1, 2, 3].map(i => new THREE.ConeGeometry(1 - i * 0.22, 1.15, 9, 1, true).translate(0, 0.85 + i * 0.62, 0)), ball = new THREE.IcosahedronGeometry(1, 1), stem = new THREE.CylinderGeometry(0.09, 0.13, 1, 6).translate(0, 0.5, 0), fir = ['#33533a', '#3c5e3d', '#2c4a38'], leaf = ['#587a36', '#6b8a3e', '#4c6e34'];
    const tree = (x, z, s) => { const k = rnd(0.75, 1.25), bark = hex('#5b4a38'), r = rnd(0, 6); dark(x, z, s * 0.5, s * 0.5, s * 0.85); if (wave(x * 0.02, z * 0.02) + rnd(-0.4, 0.4) > -0.15) { const c = hex(fir[Math.floor(rnd(0, 2.99))]); for (let i = 0; i < 4; i++) all.add(cone[i], M4(x, 0, z, r + i, s * 0.27, s / 3.8, s * 0.27), c, k * (0.8 + i * 0.12)); all.add(stem, M4(x, 0, z, 0, s * 0.2, s * 0.15, s * 0.2), bark); } else { const c = hex(leaf[Math.floor(rnd(0, 2.99))]); all.add(stem, M4(x, 0, z, 0, s * 0.3, s * 0.45, s * 0.3), bark); for (const [a, b, q, u] of [[0, 0.66, 0, 0.32], [0.17, 0.52, 0.08, 0.24], [-0.16, 0.55, -0.1, 0.25]]) all.add(ball, M4(x + a * s, b * s, z + q * s, r, s * u), c, k * (0.75 + b * 0.5)); } };
    for (let i = 0; i < 620; i++) { const z = -mix(272, 520, Math.pow(rnd(0, 1), 1.4)); tree(rnd(-1.5, 1.5) * -z, z, rnd(9, 19)); } for (const [x, z, n] of [[-230, -122, 9], [215, -205, 12], [-215, -215, 14], [262, -112, 8], [128, -262, 8]]) for (let i = 0; i < n; i++) tree(x + rnd(-24, 24), z + rnd(-9, 9), rnd(7, 13));
    // Hills behind them, all the way round
    const rows = Array.from({ length: 22 }, (_, i) => 480 + 960 * Math.pow(i / 21, 1.15)), turns = 260, high = (r, a) => { const x = Math.sin(a) * r, z = -Math.cos(a) * r, b = soft((r - 470) / 700); return 0.52 * b * (60 + 105 * (0.5 + 0.5 * wave(x * 0.0031 + 2, z * 0.0027)) + 34 * wave(x * 0.011, z * 0.012) + 10 * wave(x * 0.034, z * 0.03)) * (0.75 + 0.45 * Math.sin(a * 3 + 1)) - 2; }, HP = [], HN = [], HK = [], wood = hex('#4a6a42'), lawn = hex('#7d9450'), rock = hex('#8d8778');
    const HI = [], nn = new V3(), wide = turns + 1;
    for (const r of rows) for (let j = 0; j <= turns; j++) {
      const a = (j / turns * 2 - 1) * 1.95, h = high(r, a), x = Math.sin(a) * r, z = -Math.cos(a) * r, dr = (high(r + 8, a) - high(r - 8, a)) / 16, da = (high(r, a + 0.008) - high(r, a - 0.008)) / (0.016 * r); nn.set(-dr * Math.sin(a) - da * Math.cos(a), 0.62, dr * Math.cos(a) - da * Math.sin(a)).normalize();
      const w = soft((wave(x * 0.017, z * 0.019) + 0.35 * wave(x * 0.071, z * 0.067) - 0.12) * 2.6), k = 0.86 + 0.2 * wave(x * 0.13, z * 0.11); HP.push(x, h, z); HN.push(nn.x, nn.y, nn.z); HK.push(...wood.map((v, q) => mix(mix(v, lawn[q], w), rock[q], clamp((h - 72) / 60, 0, 0.6)) * k));
    }
    for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j < turns; j++) { const q = i * wide + j; HI.push(q, q + 1, q + wide + 1, q, q + wide + 1, q + wide); }
    { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(HP, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(HN, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(HK, 3)); g.setIndex(HI); all.add(g); }
    lay(all, basic({ side: THREE.DoubleSide }));
    if (veil.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(veil, 3)); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(0.56, 0.6, 0.68), blending: THREE.MultiplyBlending, premultipliedAlpha: true, toneMapped: false, fog: false, depthTest: false, depthWrite: false, side: THREE.DoubleSide })); m.renderOrder = -36; m.frustumCulled = false; m.position.y = -0.02; G.add(m); }

    // Sky: a ball with the colours of the hour, lighter round the sun
    const dome = new THREE.SphereGeometry(FAR, 72, 48), dp = dome.attributes.position, dc = new Float32Array(dp.count * 3), at = [-90, 0, 2.5, 7, 17, 46, 91], cs = [L.haze, S[4], S[3], S[2], S[1], S[0], S[0]], v = new V3();
    for (let i = 0; i < dp.count; i++) { v.fromBufferAttribute(dp, i).normalize(); const e = Math.asin(clamp(v.y, -1, 1)) / DEG; let k = 0; while (k < 5 && e > at[k + 1]) k++; const t = clamp((e - at[k]) / (at[k + 1] - at[k]), 0, 1), near = Math.pow(Math.max(0, v.dot(L.dir)), 7) * (D.night ? 0.12 : 0.6); for (let q = 0; q < 3; q++) dc[i * 3 + q] = mix(mix(cs[k][q], cs[k + 1][q], t), Math.max(glow[q], S[4][q]), near); }
    dome.setAttribute('color', new THREE.BufferAttribute(dc, 3)); { const o = new THREE.Mesh(dome, basic({ side: THREE.BackSide })); o.frustumCulled = false; G.add(o); }
    const sprite = (map, c, o, add) => new THREE.Sprite(new THREE.SpriteMaterial({ map, color: new THREE.Color(...c), opacity: o, transparent: true, depthWrite: false, fog: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending }));
    { const o = sprite(maps.dot, glow, D.night ? 0.25 : 0.55, true); o.position.copy(L.dir).multiplyScalar(FAR * 0.95); o.scale.setScalar(D.night ? 260 : 620); G.add(o); const d = new THREE.Mesh(new THREE.CircleGeometry(D.night ? 15 : 24, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(...lin(D.disc)), fog: false })); d.position.copy(L.dir).multiplyScalar(FAR * 0.94); d.lookAt(0, 0, 0); G.add(d); }
    const points = (P, C, size) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); const o = new THREE.Points(g, new THREE.PointsMaterial({ size, map: maps.dot, vertexColors: true, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending })); o.frustumCulled = false; G.add(o); };
    if (D.night) { const P = [], C = []; for (let i = 0; i < 420; i++) { const a = rnd(-2, 2), e = rnd(0.12, 1.4), k = Math.pow(rnd(0.25, 1), 2); P.push(Math.sin(a) * Math.cos(e) * 1400, Math.sin(e) * 1400, -Math.cos(a) * Math.cos(e) * 1400); C.push(k, k, k * 1.1); } points(P, C, 7); }
    if (D.night || bright < 0.6) {                              // lamps: runway white, taxiway blue, windows and masts warm
      const P = [], C = []; for (let x = -720; x <= 720; x += 30) for (const z of [RUN + 23.5, RUN - 23.5]) { P.push(x, 0.5, z); C.push(1, 0.86, 0.6); } points(P, C, 4); const Q = [], E = []; for (let x = -420; x <= 420; x += 20) for (const z of [TAXI + 9.5, TAXI - 9.5]) { Q.push(x, 0.4, z); E.push(0.12, 0.35, 1); } points(Q, E, 2.6); const W = [], F = []; for (const [x, y, z, k] of windows) { W.push(x, y, z + 0.6); const q = k ? 0.9 : 0.22; F.push(q, q * 0.68, q * 0.32); } points(W, F, 11);
    }
    // Clouds hang at different distances and drift
    const drift = [], cc = S[4].map((q, i) => D.night ? L.sky[i] * 0.55 : mix(q, 1, 0.55) * (0.45 + 0.55 * bright)); for (let i = 0; i < 15; i++) { const a = -1.5 + i * 0.214 + rnd(-0.08, 0.08), r = rnd(620, 1250), w = rnd(190, 400) * r / 900, o = sprite(maps.clouds[i % 3], cc, D.night ? 0.5 : 0.92); o.position.set(Math.sin(a) * r, r * (0.17 + 0.3 * Math.pow(rnd(0, 1), 1.6)), -Math.cos(a) * r); o.scale.set(w * (i % 2 ? 1 : -1), w * 0.5, 1); G.add(o); drift.push([o, a, r, rnd(0.0012, 0.0028)]); }
    G.userData.move = dt => { for (const q of drift) { q[1] += q[3] * dt; if (q[1] > 1.75) q[1] = -1.75; q[0].position.x = Math.sin(q[1]) * q[2]; q[0].position.z = -Math.cos(q[1]) * q[2]; } };
    return G;
  }
  function drop(G) { G.removeFromParent(); G.traverse(o => { if (o.geometry && !o.isSprite) o.geometry.dispose(); if (o.material) o.material.dispose(); }); }
  FS.apron = { build, drop };
})();
