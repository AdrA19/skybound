// Terrain tiles, trees and houses streamed around the camera, and adaptive resolution (FS.perf).
(function () {
  'use strict';

  // 64 quads on 512 m tiles and 32 quads on 256 m tiles both give the 8 m grid that W.ground uses, so wheels meet the drawn ground.
  // The largest tiles (leaf << top) have 128 m between vertices: that still keeps a runway flat on its pad.
  // split: a tile is divided when nearer than split * size. morph: where it blends into its parent, in tile sizes; must end below 2 * split.
  // keep: share of the trees. scale: render scale [start, min, max] relative to the screen's own pixels.
  const FINE = { quads: 64, leaf: 512, top: 4, split: 1.5, morph: [2.2, 2.8] };
  const COARSE = { quads: 32, leaf: 256, top: 4, split: 1.5, morph: [2.2, 2.8] };
  const QUALITY = {
    high: { ...FINE, view: 24000, tiles: 384, near: 500, far: 5000, bush: 1800, keep: 1, house: 5000, scale: [1, 0.7, 1.25] },
    medium: { ...FINE, view: 24000, tiles: 384, near: 350, far: 3600, bush: 1400, keep: 1, house: 4000, scale: [0.85, 0.55, 1] },
    low: { ...COARSE, view: 18000, tiles: 340, near: 150, far: 2000, bush: 700, keep: 0.45, house: 2000, scale: [0.7, 0.5, 0.85] },
    potato: { ...COARSE, split: 1, morph: [1.4, 1.8], view: 12000, tiles: 220, near: 0, far: 800, bush: 400, keep: 0.12, house: 1000, scale: [0.5, 0.35, 0.6] },
  };
  const NEAR = 9000;                                          // most full tree models of one kind in one cell
  const CELL = 1024, SKIRT = 0.03, HIGHEST = 2000;
  // FS.sight: the player's view distance, 1 = as the quality level says. Trees and houses reach that much further, the land about half as much more
  let wide = null; const landOf = k => k < 1 ? k : 1 + (k - 1) * 0.45;
  const settings = () => {
    if (wide && wide.of === FS.quality && wide.k === FS.sight) return wide.q; const q = QUALITY[FS.quality] || QUALITY.medium, s = FS.sight || 1, k = Math.min(s, 2.2), land = landOf(s);          // trees and houses stop at 2.2: beyond that they only cost speed
    wide = { of: FS.quality, k: FS.sight, q: s === 1 ? q : Object.assign({}, q, { view: q.view * land, tiles: Math.round(q.tiles * Math.max(1, land * 1.1)), far: q.far * k, bush: q.bush * Math.min(k, 1.5), house: q.house * k }) }; return wide.q;
  };

  // Self-contained: its text is also sent to the workers. Turns a job into buffers, in slices if asked.
  function jobCode(N) {
    const V = N + 1, G = V + 4, COUNT = V * V + 4 * V;
    const g = new Float64Array(G * G);       // heights with 2 extra rows on every side
    const m = { temp: 0, moist: 0, forest: 0, pad: 0 }, bu = { own: 0, paved: 0 };
    const i8 = v => Math.max(-127, Math.min(127, Math.round(v * 127)));
    const u8 = v => Math.max(0, Math.min(255, Math.round(v * 255)));

    function start(job) {
      if (job.type === 1) return { job, row: 0 };
      const buf = new ArrayBuffer(COUNT * 20);
      return {
        job, row: 0, buf, lo: Infinity, hi: -Infinity,
        aH: new Float32Array(buf, 0, COUNT * 2), aN: new Int8Array(buf, COUNT * 8, COUNT * 4),
        aNP: new Int8Array(buf, COUNT * 12, COUNT * 4), aM: new Uint8Array(buf, COUNT * 16, COUNT * 4),
      };
    }

    // Hollows +, ridges -. d = distance to the neighbours in grid steps.
    function curve(k, d, step) {
      return i8((g[k - d] + g[k + d] + g[k - d * G] + g[k + d * G] - 4 * g[k]) / (step * d) * 0.6);
    }

    function row(W, t) {
      const { x, z, size } = t.job, step = size / N;
      if (t.row < G) {
        const j = t.row, wz = z + (j - 2) * step;
        for (let i = 0; i < G; i++) g[j * G + i] = W.H(x + (i - 2) * step, wz);
      } else {
        const j = t.row - G, wz = z + j * step;
        for (let i = 0; i < V; i++) {
          const wx = x + i * step, k = (j + 2) * G + i + 2, h = g[k], v = j * V + i, o = v * 4;
          // Always an 8 m step, so slope and rock stay the same at every level.
          const dx = ((step === 8 ? g[k + 1] : W.H(wx + 8, wz)) - h) / 8;
          const dz = ((step === 8 ? g[k + G] : W.H(wx, wz + 8)) - h) / 8;
          const inv = 1 / Math.sqrt(dx * dx + 1 + dz * dz);
          t.aH[v * 2] = h;
          if (h < t.lo) t.lo = h;
          if (h > t.hi) t.hi = h;
          t.aN[o] = i8(-dx * inv); t.aN[o + 1] = i8(inv); t.aN[o + 2] = i8(-dz * inv);
          t.aN[o + 3] = curve(k, 1, step);
          if (!((i | j) & 1)) t.aNP[o + 3] = curve(k, 2, step);
          W.masks(wx, wz, h, Math.sqrt(dx * dx + dz * dz), m);
          if (m.pad <= 0) { W.built(wx, wz, bu); if (bu.own > 0) { m.pad = bu.own; m.forest = m.forest * (1 - bu.own) + bu.paved * bu.own; } }       // forest on a pad means pavement, see surfaces.js
          t.aM[o] = u8(m.temp); t.aM[o + 1] = u8(m.moist); t.aM[o + 2] = u8(m.forest); t.aM[o + 3] = u8(m.pad);
        }
      }
      t.row++;
    }

    function finish(t) {
      const { aH, aN, aNP, aM } = t;
      if (t.job.root) {
        aNP.set(aN);
        for (let v = 0; v < V * V; v++) aH[v * 2 + 1] = aH[v * 2];
      } else {
        // The parent has every second vertex; the others lie on its edges and its (i,j)-(i+1,j+1) diagonals.
        for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) {
          const v = j * V + i, d = (i & 1) + (j & 1) * V, a = v - d, b = v + d;
          aH[v * 2 + 1] = (aH[a * 2] + aH[b * 2]) / 2;
          for (let c = 0; c < 3; c++) aNP[v * 4 + c] = (aN[a * 4 + c] + aN[b * 4 + c]) / 2;
          if (d) aNP[v * 4 + 3] = (aNP[a * 4 + 3] + aNP[b * 4 + 3]) / 2;
        }
      }
      for (let e = 0; e < 4; e++) for (let i = 0; i < V; i++) {
        const s = e === 0 ? i : e === 1 ? N * V + i : e === 2 ? i * V : i * V + N, v = V * V + e * V + i;
        aH[v * 2] = aH[s * 2]; aH[v * 2 + 1] = aH[s * 2 + 1];
        for (let c = 0; c < 4; c++) {
          aN[v * 4 + c] = aN[s * 4 + c]; aNP[v * 4 + c] = aNP[s * 4 + c]; aM[v * 4 + c] = aM[s * 4 + c];
        }
      }
      return { out: { type: 0, key: t.job.key, level: t.job.level, ix: t.job.ix, iz: t.job.iz, buf: t.buf, lo: t.lo, hi: t.hi }, bufs: [t.buf] };
    }

    // Trees and houses of one cell, sorted by kind so that each kind is one draw.
    function cell(W, job) {
      const T = W.treesInCell(job.ix, job.iz), H = W.housesInCell(job.ix, job.iz);
      const nt = T.length / 4 | 0, nh = H.length / 6 | 0;
      const all = new Float32Array(nt * 4), aI = new Float32Array(nh * 4), aS = new Float32Array(nh);
      const tn = [0, 0, 0], hn = [0, 0, 0], kind = v => Math.max(0, Math.min(2, Math.floor(v)));
      let lo = Infinity, hi = -Infinity, w = 0;
      for (let k = 0; k < 3; k++) for (let i = 0; i < nt; i++) {
        const o = i * 4;
        if (kind(T[o + 3]) !== k || i * 0.618034 % 1 >= job.keep) continue; // thinned evenly, always the same trees
        for (let c = 0; c < 4; c++) all[w++] = T[o + c];
        lo = Math.min(lo, T[o + 2]); hi = Math.max(hi, T[o + 2]); tn[k]++;
      }
      const trees = all.slice(0, w);
      w = 0;
      for (let k = 0; k < 3; k++) for (let i = 0; i < nh; i++) {
        const o = i * 6;
        if (kind(H[o + 4]) !== k) continue;
        for (let c = 0; c < 4; c++) aI[w * 4 + c] = H[o + c];
        aS[w++] = H[o + 5];
        lo = Math.min(lo, H[o + 2]); hi = Math.max(hi, H[o + 2]); hn[k]++;
      }
      return { out: { type: 1, key: job.key, ix: job.ix, iz: job.iz, trees, tn, aI, aS, hn, lo, hi }, bufs: [trees.buffer, aI.buffer, aS.buffer] };
    }

    // Works until the clock passes `until`; returns null while the job is unfinished.
    function run(W, t, until) {
      if (t.job.type === 1) return cell(W, t.job);
      while (t.row < G + V) {
        row(W, t);
        if (performance.now() > until) return null;
      }
      return finish(t);
    }
    return { start, run };
  }

  function workerCode(core, jobs, quads) {
    const C = core(), J = jobs(quads);
    let W = null;
    self.onmessage = e => {
      const d = e.data;
      if (d.seed !== undefined) { W = C.makeWorld(d.seed); return; }
      const r = J.run(W, J.start(d), Infinity);
      self.postMessage(r.out, r.bufs);
    };
    self.postMessage({ hello: true });
  }

  // ---------- shared tile grid ----------
  function makeGrid(N) {
    const V = N + 1, pos = new Float32Array((V * V + 4 * V) * 3), idx = [];
    for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) {
      const o = (j * V + i) * 3;
      pos[o] = i / N; pos[o + 2] = j / N;
    }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const a = j * V + i, b = a + V, c = b + 1, d = a + 1;
      idx.push(a, b, c, a, c, d);
    }
    for (let e = 0; e < 4; e++) for (let i = 0; i < V; i++) {
      const s = e === 0 ? i : e === 1 ? N * V + i : e === 2 ? i * V : i * V + N, v = V * V + e * V + i;
      pos[v * 3] = pos[s * 3]; pos[v * 3 + 1] = -1; pos[v * 3 + 2] = pos[s * 3 + 2];
      if (i === N) continue;
      const s2 = s + (e < 2 ? 1 : V), v2 = v + 1;
      if (e === 0 || e === 3) idx.push(s, s2, v, s2, v2, v); // outward for z=0 and x=1
      else idx.push(s, v, s2, s2, v, v2);
    }
    return { position: new THREE.BufferAttribute(pos, 3), index: new THREE.BufferAttribute(new Uint16Array(idx), 1), count: V * V + 4 * V };
  }

  // ---------- state ----------
  const PENDING = 1, UPLOADING = 2, READY = 3;
  let st = null;

  const tileKey = (level, ix, iz) => ((ix + 1048576) * 2097152 + iz + 1048576) * 8 + level;
  const cellKey = (ix, iz) => (ix + 1048576) * 2097152 + iz + 1048576;

  function boxDist(x, z, size, px, pz) {
    const dx = Math.max(x - px, 0, px - x - size), dz = Math.max(z - pz, 0, pz - z - size);
    return Math.sqrt(dx * dx + dz * dz);
  }

  function place(mesh, x, z, size) {
    mesh.position.set(x - FS.origin.x, 0, z - FS.origin.z);
    mesh.scale.set(size, 1, size);
    mesh.updateMatrix();
  }

  function addMesh(geometry, material, depth) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.matrixAutoUpdate = false;
    mesh.visible = false;
    mesh.receiveShadow = true;
    // Three's own shadow material does not know the instance attributes, so only models that bring one cast.
    if (depth && FS.fx && st.q.quads === 64) { mesh.castShadow = true; mesh.customDepthMaterial = depth; }
    st.group.add(mesh);
    return mesh;
  }

  // ---------- jobs ----------
  function startWorkers() {
    const cores = navigator.hardwareConcurrency || 4;
    const n = Math.max(1, Math.min(6, cores - 2));               // all of them while loading, later only a few (dispatch)
    try {
      const src = `'use strict';(${workerCode})(${FS.coreFn},${jobCode},${st.q.quads});`;
      st.url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
      for (let i = 0; i < n; i++) {
        const w = { worker: new Worker(st.url), busy: 0, alive: false }, own = st;
        w.worker.onmessage = e => {
          if (own !== st || !own.workers) return;
          if (e.data.hello) { w.alive = true; return; }
          w.busy--;
          st.inbox.push(e.data);
          dispatch();
        };
        w.worker.onerror = e => {
          if (e.preventDefault) e.preventDefault();
          if (own === st) noWorkers(e.message || 'blocked');
        };
        w.worker.postMessage({ seed: st.seed });
        st.workers.push(w);
      }
    } catch (e) {
      noWorkers(e.message);
    }
  }

  function noWorkers(why) {
    if (!st.workers) return;
    console.warn('Terrain: no worker, building on the main thread:', why);
    stopWorkers();
    for (const [k, t] of st.tiles) if (t.state === PENDING) st.tiles.delete(k);
    for (const [k, c] of st.cells) if (c.state === PENDING) st.cells.delete(k);
    st.wants.length = 0;
    st.dirty = true;
  }

  function stopWorkers() {
    if (st.workers) for (const w of st.workers) w.worker.terminate();
    st.workers = null;
    if (st.url) URL.revokeObjectURL(st.url);
    st.url = null;
  }

  // The list of wishes is rebuilt at every tile choice, so jobs that went stale before they started just vanish.
  function nextJob() {
    const a = st.wants;
    if (!a.length) return null;
    let best = 0;
    for (let i = 1; i < a.length; i++) if (a[i].prio < a[best].prio) best = i;
    const job = a[best];
    a[best] = a[a.length - 1];
    a.length--;
    (job.type ? st.cells : st.tiles).set(job.key, { state: PENDING, stamp: st.pass, mesh: null, parts: null });
    return job;
  }

  function dispatch() {
    if (!st.workers) return;
    const most = !st.full ? 6 : 2, cores = navigator.hardwareConcurrency || 4, team = !st.full ? st.workers : st.workers.slice(0, cores >= 8 ? 3 : cores >= 4 ? 2 : 1);
    for (;;) {
      let w = null;
      for (const c of team) if (c.busy < most && (!w || c.busy < w.busy)) w = c;
      const job = w && nextJob();
      if (!job) return;
      w.busy++;
      w.worker.postMessage(job);
    }
  }

  function buildHere() {
    const until = performance.now() + (api.ready < 1 ? 60 : 3);
    do {
      if (!st.task) {
        const job = nextJob();
        if (!job) return;
        st.task = st.jobs.start(job);
      }
      const r = st.jobs.run(st.world, st.task, until);
      if (r) { st.inbox.push(r.out); st.task = null; }
    } while (performance.now() < until);
  }

  // ---------- tiles ----------
  function newSlot() {
    const geo = new THREE.BufferGeometry(), n = st.grid.count;
    geo.setIndex(st.grid.index);
    geo.setAttribute('position', st.grid.position);
    geo.setAttribute('aH', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    geo.setAttribute('aN', new THREE.BufferAttribute(new Int8Array(n * 4), 4, true));
    geo.setAttribute('aNP', new THREE.BufferAttribute(new Int8Array(n * 4), 4, true));
    geo.setAttribute('aM', new THREE.BufferAttribute(new Uint8Array(n * 4), 4, true));
    geo.boundingSphere = new THREE.Sphere();
    st.slots++;
    return addMesh(geo, st.material);
  }

  // Tiles on screen always carry the stamp of the last choice, so they are never taken.
  function takeSlot() {
    if (st.slots >= st.q.tiles) {
      let old = null, oldKey = 0;
      for (const [k, t] of st.tiles) if (t.state === READY && t.stamp < st.pass && (!old || t.stamp < old.stamp)) { old = t; oldKey = k; }
      if (old) { st.tiles.delete(oldKey); old.mesh.visible = false; return old.mesh; }
    }
    return newSlot();
  }

  function setArray(geo, name, array) {
    const a = geo.attributes[name];
    a.array = array;
    a.needsUpdate = true;
  }

  function installTile(d) {
    const known = st.tiles.get(d.key);
    if (known && known.state !== PENDING) return;
    const size = st.q.leaf << d.level, x = d.ix * size, z = d.iz * size;
    const mesh = takeSlot(), geo = mesh.geometry, n = st.grid.count;
    setArray(geo, 'aH', new Float32Array(d.buf, 0, n * 2));
    setArray(geo, 'aN', new Int8Array(d.buf, n * 8, n * 4));
    setArray(geo, 'aNP', new Int8Array(d.buf, n * 12, n * 4));
    setArray(geo, 'aM', new Uint8Array(d.buf, n * 16, n * 4));
    // Water is drawn at 0. The mesh is scaled by its size, and Three scales the sphere's radius by the largest axis.
    const lo = Math.min(d.lo, 0) - size * SKIRT, hi = Math.max(d.hi, 0), half = (hi - lo) / 2;
    geo.boundingSphere.center.set(0.5, (hi + lo) / 2, 0.5);
    geo.boundingSphere.radius = Math.sqrt(size * size / 2 + half * half) / size + 0.01;
    place(mesh, x, z, size);
    // Drawn once with nothing in it: uploads the buffers before the tile is needed on screen.
    geo.setDrawRange(0, 0);
    mesh.frustumCulled = false;
    mesh.visible = true;
    const t = { state: UPLOADING, stamp: st.pass, mesh, x, z, size, lo: d.lo, hi, shown: 0 };
    st.tiles.set(d.key, t);
    st.uploading.push(t);
  }

  function uploaded() {
    if (!st.uploading.length) return;
    for (const t of st.uploading) {
      t.state = READY;
      t.mesh.visible = false;
      t.mesh.frustumCulled = true;
      t.mesh.geometry.setDrawRange(0, Infinity);
    }
    st.uploading.length = 0;
    st.dirty = true;
  }

  // Finer tiles that are still there cover for a parent that is not ready.
  function finer(level, ix, iz) {
    if (level === 0) return false;
    const from = st.draw.length;
    for (let c = 0; c < 4; c++) {
      const cx = ix * 2 + (c & 1), cz = iz * 2 + (c >> 1), t = st.tiles.get(tileKey(level - 1, cx, cz));
      if (t && t.state === READY) { t.stamp = st.pass; st.draw.push(t); }
      else if (!finer(level - 1, cx, cz)) { st.draw.length = from; return false; }
    }
    return true;
  }

  // Fills st.draw with the best set of ready tiles for this area. True = no hole in it.
  function collect(level, ix, iz) {
    const size = st.q.leaf << level, x = ix * size, z = iz * size, key = tileKey(level, ix, iz);
    const t = st.tiles.get(key), ok = !!t && t.state === READY;
    if (t) t.stamp = st.pass;
    const flat = boxDist(x, z, size, st.px, st.pz);
    const up = ok ? Math.max(0, st.py - t.hi, t.lo - st.py) : Math.max(0, st.py - HIGHEST);
    if (level > 0 && flat * flat + up * up < st.q.split * st.q.split * size * size) {
      // Until all is there the biggest tiles come first, so that there is land everywhere; only what is near must be fine before the start
      if (!st.full && level === st.q.top) { st.total++; if (ok) st.have++; else if (!t) st.wants.push({ type: 0, key, level, ix, iz, x, z, size, root: true, prio: -1e6 }); }
      const from = st.draw.length;
      let full = true;
      for (let c = 0; c < 4; c++) if (!collect(level - 1, ix * 2 + (c & 1), iz * 2 + (c >> 1))) full = false;
      if (full || !ok) return full;
      st.draw.length = from;
      st.draw.push(t);
      return true;
    }
    const must = st.full || level === st.q.top || flat < 5000; if (must) st.total++; if (!ok) st.lacks++;
    if (ok) { if (must) st.have++; st.draw.push(t); return true; }
    if (!t) {
      st.wants.push({ type: 0, key, level, ix, iz, x, z, size, root: level === st.q.top, prio: boxDist(x, z, size, st.ax, st.az) });
    }
    return finer(level, ix, iz);
  }

  function choose(cam, S) {
    st.pass++;
    st.dirty = false;
    st.px = cam.x; st.py = cam.y; st.pz = cam.z;
    // Order the work around the place where the plane will be in 5 seconds.
    st.ax = cam.x + (S && S.v && S.v.x * 5 || 0);
    st.az = cam.z + (S && S.v && S.v.z * 5 || 0);
    st.wants.length = 0;
    st.total = st.have = st.lacks = 0;

    const before = st.draw;
    st.draw = st.spare; st.spare = before;
    st.draw.length = 0;
    const size = st.q.leaf << st.q.top, view = st.q.view;
    for (let iz = Math.floor((cam.z - view) / size); iz * size < cam.z + view; iz++) {
      for (let ix = Math.floor((cam.x - view) / size); ix * size < cam.x + view; ix++) {
        if (boxDist(ix * size, iz * size, size, cam.x, cam.z) < view) collect(st.q.top, ix, iz);
      }
    }
    for (const t of st.draw) { t.shown = st.pass; t.mesh.visible = true; }
    for (const t of before) if (t.shown !== st.pass) t.mesh.visible = false;

    chooseCells(cam);
    // A jump to a far place counts as loading again.
    if (api.ready === 1 && st.have < st.total * 0.5) { api.ready = 0; st.full = false; }
    if (api.ready === 1 && !st.lacks) st.full = true;
    if (api.ready < 1) {
      api.ready = st.have === st.total ? 1 : Math.min(0.99, st.have / st.total);
      if (api.ready === 1 && st.onReady) { const f = st.onReady; st.onReady = null; f(); }
    }
  }

  // ---------- trees and houses ----------
  function chooseCells(cam) {
    const r = st.cellRadius + 150;
    if (cam.y - HIGHEST < r) {
      for (let iz = Math.floor((cam.z - r) / CELL); iz * CELL < cam.z + r; iz++) {
        for (let ix = Math.floor((cam.x - r) / CELL); ix * CELL < cam.x + r; ix++) {
          const x = ix * CELL, z = iz * CELL, d = boxDist(x, z, CELL, cam.x, cam.z);
          if (d >= r) continue;
          const key = cellKey(ix, iz), c = st.cells.get(key);
          if (d < 1500) { st.total++; if (c && c.state === READY) st.have++; }
          if (!c) st.wants.push({ type: 1, key, ix, iz, keep: st.q.keep, prio: boxDist(x, z, CELL, st.ax, st.az) + (api.ready < 1 && d >= 1500 ? 1e6 : 400) });      // far trees never hold up the start
        }
      }
    }
    for (const [key, c] of st.cells) {
      if (c.state !== READY) continue;
      const d = boxDist(c.x, c.z, CELL, cam.x, cam.z);
      if (d > r + CELL) { dropCell(c); st.cells.delete(key); st.nearDirty = true; continue; }
      for (const p of c.parts) p.mesh.visible = d < p.range + st.step;
    }
  }

  function instanced(base, n) {
    const g = new THREE.InstancedBufferGeometry();
    for (const name in base.attributes) g.setAttribute(name, base.attributes[name]);
    if (base.index) g.setIndex(base.index);
    g.instanceCount = n;
    g.boundingSphere = new THREE.Sphere();
    return g;
  }

  // Disposing a geometry frees all its buffers, so the shared ones are taken out first.
  function dropInstanced(mesh, base) {
    const g = mesh.geometry;
    for (const name in base.attributes) g.deleteAttribute(name);
    g.setIndex(null);
    g.dispose();
    st.group.remove(mesh);
  }

  function dropCell(c) {
    for (const p of c.parts) dropInstanced(p.mesh, p.base);
  }

  function addPart(c, model, range, n, attrs) {
    const g = instanced(model.geometry, n);
    for (const name in attrs) g.setAttribute(name, attrs[name]);
    const half = (c.hi - c.lo) / 2 + 40;
    g.boundingSphere.center.set(CELL / 2, (c.hi + c.lo) / 2, CELL / 2);
    g.boundingSphere.radius = Math.sqrt(CELL * CELL / 2 + half * half) + 20;
    const mesh = addMesh(g, model.material, model.depth); // far trees have no depth material
    place(mesh, c.x, c.z, 1);
    c.parts.push({ mesh, range, base: model.geometry });
  }

  function installCell(d) {
    const known = st.cells.get(d.key);
    if (known && known.state !== PENDING) return;
    const c = { state: READY, x: d.ix * CELL, z: d.iz * CELL, lo: d.lo, hi: d.hi, trees: d.trees, tn: d.tn, parts: [] };
    for (let k = 0, from = 0; k < 3; k++) {
      const n = d.tn[k];
      if (n) addPart(c, st.treeFar[k], st.farRange[k], n, { aI: new THREE.InstancedBufferAttribute(d.trees.subarray(from * 4, (from + n) * 4), 4) });
      from += n;
    }
    for (let k = 0, from = 0; k < 3; k++) {
      const n = d.hn[k];
      if (n) {
        addPart(c, st.house[k], st.q.house, n, {
          aI: new THREE.InstancedBufferAttribute(d.aI.subarray(from * 4, (from + n) * 4), 4),
          aS: new THREE.InstancedBufferAttribute(d.aS.subarray(from, from + n), 1),
        });
      }
      from += n;
    }
    st.cells.set(d.key, c);
    st.dirty = st.nearDirty = true;
  }

  // Full tree models: only the trees around the camera, copied out of the cells around it.
  function makeNearSlots() {
    if (!st.q.near) return;
    // A circle wider than one cell can touch 3 cells in a row.
    for (let s = st.q.near + 40 > CELL / 2 ? 9 : 4; s > 0; s--) {
      const slot = [];
      for (let k = 0; k < 3; k++) {
        const g = instanced(st.tree[k].geometry, 0), a = new THREE.InstancedBufferAttribute(new Float32Array(NEAR * 4), 4);
        a.setUsage(THREE.DynamicDrawUsage);
        g.setAttribute('aI', a);
        slot.push(addMesh(g, st.tree[k].material, st.tree[k].depth));
      }
      st.near.push(slot);
    }
  }

  function fillNear(cam) {
    st.nearDirty = false;
    if (!st.near.length) return;
    st.nx = cam.x; st.ny = cam.y; st.nz = cam.z;
    const r = st.q.near + 40; // 40 > the camera travel between two fills
    let s = 0;
    for (const c of st.cells.values()) {
      if (s === st.near.length) break;
      if (c.state !== READY || boxDist(c.x, c.z, CELL, cam.x, cam.z) > r) continue;
      const slot = st.near[s++], T = c.trees, lx = cam.x - c.x, lz = cam.z - c.z;
      for (let k = 0, o = 0; k < 3; k++) {
        const mesh = slot[k], g = mesh.geometry, a = g.attributes.aI, A = a.array;
        let n = 0;
        for (const end = o + c.tn[k] * 4; o < end; o += 4) {
          const dx = T[o] - lx, dz = T[o + 1] - lz, dy = T[o + 2] - cam.y;
          if (dx * dx + dy * dy + dz * dz > r * r || n === NEAR) continue;
          const w = n++ * 4;
          A[w] = T[o]; A[w + 1] = T[o + 1]; A[w + 2] = T[o + 2]; A[w + 3] = T[o + 3];
        }
        g.instanceCount = n;
        mesh.visible = n > 0;
        if (!n) continue;
        a.clearUpdateRanges();
        a.addUpdateRange(0, n * 4);
        a.needsUpdate = true;
        g.boundingSphere.center.set(lx, cam.y, lz);
        g.boundingSphere.radius = r + 40;
        mesh.userData.cell = c;
        place(mesh, c.x, c.z, 1);
      }
    }
    for (; s < st.near.length; s++) for (const mesh of st.near[s]) mesh.visible = false;
  }

  function placeAll() {
    st.ox = FS.origin.x; st.oz = FS.origin.z;
    for (const t of st.tiles.values()) if (t.mesh) place(t.mesh, t.x, t.z, t.size);
    for (const c of st.cells.values()) if (c.parts) for (const p of c.parts) place(p.mesh, c.x, c.z, 1);
    for (const slot of st.near) for (const mesh of slot) if (mesh.userData.cell) place(mesh, mesh.userData.cell.x, mesh.userData.cell.z, 1);
  }

  function fade(model, near, far) {
    const u = model.material.userData;
    if (!u.uNear || !u.uFar) { console.warn('Terrain: a tree or house material has no uNear/uFar'); return; }
    u.uNear.value = near; u.uFar.value = far;
  }

  // ---------- public ----------
  const api = {
    ready: 0,
    get viewRadius() { return settings().view; },
    // metres of land and of trees at render distance k, for the options
    reach(k) { const q = QUALITY[FS.quality] || QUALITY.medium; return [q.view * landOf(k), q.far * Math.min(k, 2.2)]; },
    get morph() { return settings().morph; },
    // The trees that are really drawn in a cell (x, z, y, kind + scale / 10), or null while it is not loaded.
    treesIn(ix, iz) { const c = st && st.cells.get(cellKey(ix, iz)); return c && c.state === READY ? c.trees : null; },

    // For ground.js: a loaded cell, to hide single trees and houses in it; touch() after a tree has changed
    cell(ix, iz) { const c = st && st.cells.get(cellKey(ix, iz)); return c && c.state === READY ? c : null; },
    touch() { if (st) st.nearDirty = true; },

    create(scene, world, seed, onReady) {
      if (st) api.dispose();
      const q = settings();
      st = {
        q, world, seed, onReady, scene, group: new THREE.Group(), step: q.leaf / 16, grid: makeGrid(q.quads), material: FS.sky.makeTerrainMaterial(),
        tiles: new Map(), cells: new Map(), slots: 0, wants: [], inbox: [], uploading: [], draw: [], spare: [], near: [],
        workers: [], url: null, jobs: jobCode(q.quads), task: null, born: performance.now(), frames: 0,
        pass: 0, full: false, lacks: 0, dirty: true, nearDirty: true, total: 0, have: 0, px: 0, py: 0, pz: 0, ax: 0, az: 0, nx: 0, ny: 0, nz: 0,
        ox: FS.origin.x, oz: FS.origin.z, tree: [], treeFar: [], house: [],
        farRange: [q.far, q.far, q.bush], cellRadius: Math.max(q.far, q.house),
      };
      api.ready = 0;
      st.group.matrixAutoUpdate = false;
      scene.add(st.group);
      for (let k = 0; k < 3; k++) {
        if (q.near) { st.tree.push(FS.surfaces.tree(k)); fade(st.tree[k], 0, q.near); }
        st.treeFar.push(FS.surfaces.treeFar(k)); st.house.push(FS.surfaces.house(k));
        fade(st.treeFar[k], q.near, st.farRange[k]); fade(st.house[k], 0, q.house);
      }
      makeNearSlots();
      // Never shown: main compiles every material in the scene before the flight, also those with no tree or house near.
      for (const model of [...st.treeFar, ...st.house]) addMesh(model.geometry, model.material);
      newSlot(); st.slots--;                                     // the same for the land itself
      startWorkers();
    },

    update(cam, S) {
      if (!st) return;
      if (FS.origin.x !== st.ox || FS.origin.z !== st.oz) placeAll();
      uploaded();

      // Counted in frames too: a long shader compile blocks the page, not the workers.
      if (st.workers && ++st.frames > 90 && performance.now() - st.born > 15000 && !st.workers.some(w => w.alive)) noWorkers('no answer');

      for (let n = api.ready < 1 ? 60 : st.full ? 2 : 6; n > 0 && st.inbox.length; n--) {
        const d = st.inbox.shift();
        if (d.type) { installCell(d); n--; } else installTile(d);
      }

      const dx = cam.x - st.px, dy = cam.y - st.py, dz = cam.z - st.pz;
      const t0 = performance.now(), soon = api.ready >= 1 || t0 - (st.chosen || 0) > 120; if (soon) st.chosen = t0;       // while loading not after every single tile
      if (st.dirty && soon || dx * dx + dy * dy + dz * dz > st.step * st.step) choose(cam, S);
      if (st.workers) dispatch(); else buildHere();

      const nx = cam.x - st.nx, ny = cam.y - st.ny, nz = cam.z - st.nz;
      if (st.nearDirty || nx * nx + ny * ny + nz * nz > st.step * st.step) fillNear(cam);
    },

    dispose() {
      if (!st) return;
      stopWorkers();
      for (const c of st.cells.values()) if (c.parts) dropCell(c);
      for (const slot of st.near) slot.forEach((mesh, k) => dropInstanced(mesh, st.tree[k].geometry));
      for (const mesh of st.group.children) mesh.geometry.dispose();
      st.scene.remove(st.group);
      st = null;
      api.ready = 0;
    },
  };
  FS.terrain = api;

  // ---------- adaptive resolution ----------
  const WINDOW = 45, FACTOR = 0.88;
  let scale = 0, base = 1, last = 0, t0 = 0, sum = 0, cpu = 0, n = 0, skip = 60, calm = 0, wait = 10000, sinceUp = Infinity;

  function init() {
    base = Math.min(window.devicePixelRatio || 1, FS.quality === 'potato' ? 1 : 1.5);
    scale = settings().scale[0];
  }
  const ratio = () => Math.min(base * scale, window.devicePixelRatio || 1);

  function change(to) {
    const before = ratio(), [, lo, hi] = settings().scale;
    scale = Math.max(lo, Math.min(hi, (window.devicePixelRatio || 1) / base, to)); calm = 0;
    if (ratio() === before) return false;
    skip = 20;
    if (FS.perf.apply) FS.perf.apply(ratio());
    return true;
  }

  function judge(ms, cpuMs) {
    FS.perf.ms = ms; FS.perf.cpu = cpuMs;
    sinceUp += ms * WINDOW;
    if (ms > 18.5) {
      calm = 0;
      if (cpuMs > 14) return;                // the processor is the limit: fewer pixels would not help
      if (sinceUp < 15000) wait = Math.min(wait * 2, 160000); // the last step up was too much
      sinceUp = Infinity;
      change(scale * FACTOR);
    } else if (ms < 17.4) {
      calm += ms * WINDOW;
      if (calm > wait && change(scale / FACTOR)) sinceUp = 0;
    }
  }

  FS.perf = {
    ms: 0, cpu: 0, apply: null,              // apply(ratio) is set by main
    get ratio() { if (!scale) init(); return ratio(); },
    reset() { sum = cpu = n = 0; skip = 60; },
    begin(now) {
      if (!scale) init();
      const dt = now - last;
      last = now; t0 = performance.now();
      if (FS.terrain.ready < 1 || dt > 250) { FS.perf.reset(); return; }
      if (skip > 0) { skip--; return; }
      sum += Math.min(dt, 60); n++;
    },
    end() {
      if (!n) return;
      cpu += performance.now() - t0;
      if (n < WINDOW) return;
      const a = sum / n, b = cpu / n;
      sum = cpu = n = 0;
      judge(a, b);
    },
  };
})();
