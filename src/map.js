// The map: remembers which ground you have flown over, draws the round minimap and the big map.
// World is cut into tiles of 8192 m; each tile has 8 x 8 squares of 1024 m that are explored or not.
(function () {
  'use strict';
  const T = 8192, SQ = 1024, RES = 64, SHARP = 256, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const INK = '#F2EFE6', AMBER = '#FFC163', HOT = '#FF6A4D', DARK = '#131C1B';
  let world, o, tiles = new Map(), queue = [], store = '', changed = false, saveT = 0, lookT = 0, squares = 0;
  const trail = [];
  const view = { x: 0, z: 0, m: 60, open: false };       // big map: middle and metres per pixel
  let last = null, range = 6000;

  const keyOf = (i, j) => i + ',' + j;
  function tileAt(i, j, make) {
    const k = keyOf(i, j); let t = tiles.get(k);
    if (!t && make) { t = { i, j, bits: new Uint8Array(8), any: false, img: null, cut: null, dirty: true, air: null, ways: null }; tiles.set(k, t); }
    return t;
  }
  function known(sx, sz) {                                // is this 1024 m square explored?
    const t = tiles.get(keyOf(Math.floor(sx / 8), Math.floor(sz / 8)));
    return !!t && (t.bits[((sz % 8) + 8) % 8] >> (((sx % 8) + 8) % 8) & 1) === 1;
  }
  function reveal(x, z, r) {
    const n = Math.ceil(r / SQ), cx = Math.floor(x / SQ), cz = Math.floor(z / SQ);
    for (let b = -n; b <= n; b++) for (let a = -n; a <= n; a++) {
      const sx = cx + a, sz = cz + b;
      if (Math.hypot((sx + 0.5) * SQ - x, (sz + 0.5) * SQ - z) > r) continue;
      const i = Math.floor(sx / 8), j = Math.floor(sz / 8), u = sx - i * 8, v = sz - j * 8, t = tileAt(i, j, true);
      if (t.bits[v] >> u & 1) continue;
      t.bits[v] |= 1 << u; squares++; changed = true;
      if (!t.any) { t.any = true; queue.push(t); }
      // the soft edge reaches into the neighbours
      for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) if ((p === 0 || (p < 0 ? u === 0 : u === 7)) && (q === 0 || (q < 0 ? v === 0 : v === 7))) { const w = tileAt(i + p, j + q); if (w) w.dirty = true; }
    }
  }

  // ---------- pictures of the ground ----------
  const mask = { temp: 0, moist: 0, forest: 0, pad: 0 }, row = new Float32Array(RES + 1);
  // Colour of the land at a place, with its height and slopes; into RGB
  const RGB = [0, 0, 0];
  function colour(x, z, h, dx, dz) {
    let r, gg, b;
    if (h < 0) { const d = clamp(-h / 60, 0, 1); r = 96 - 52 * d; gg = 146 - 62 * d; b = 160 - 48 * d; }
    else {
      const slope = Math.hypot(dx, dz); world.masks(x, z, h, slope, mask);
      const dry = clamp(1.2 - mask.moist * 1.7, 0, 1), rock = clamp((slope - 0.45) * 2.2, 0, 1), snow = clamp((0.17 - mask.temp) * 12, 0, 1), wood = clamp(mask.forest * 1.5, 0, 1);
      r = 118 + 52 * dry; gg = 146 + 10 * dry; b = 88 + 22 * dry;
      r += (62 - r) * wood; gg += (96 - gg) * wood; b += (66 - b) * wood;
      r += (134 - r) * rock; gg += (126 - gg) * rock; b += (114 - b) * rock;
      r += (238 - r) * snow; gg += (242 - gg) * snow; b += (245 - b) * snow;
      const des = clamp((mask.temp - 0.85) * 16, 0, 1) * clamp((0.2 - mask.moist) * 9, 0, 1) * (1 - rock * 0.6); r += (208 - r) * des; gg += (172 - gg) * des; b += (116 - b) * des;
      const l = clamp(1 - (dx * 0.9 + dz * 0.9) * 1.5, 0.45, 1.5); r *= l; gg *= l; b *= l;    // light from the north-west
    }
    RGB[0] = r; RGB[1] = gg; RGB[2] = b;
  }
  // Paints one tile in small steps (yield), so that no single frame has to wait for a whole one
  function* paint(t) {
    const cv = document.createElement('canvas'); cv.width = cv.height = RES;
    const g = cv.getContext('2d'), im = g.createImageData(RES, RES), D = im.data, st = T / RES, x0 = t.i * T, z0 = t.j * T;
    for (let i = 0; i <= RES; i++) row[i] = world.H(x0 + (i - 0.5) * st, z0 - 0.5 * st);
    for (let j = 0, k = 0; j < RES; j++) {
      if (j % 4 === 0) yield;
      let left = world.H(x0 - 0.5 * st, z0 + (j + 0.5) * st), diag = row[0]; row[0] = left;
      for (let i = 0; i < RES; i++, k += 4) {
        const x = x0 + (i + 0.5) * st, z = z0 + (j + 0.5) * st, h = world.H(x, z), up = row[i + 1];
        const dx = (h - left + up - diag) / (2 * st), dz = (h - up + left - diag) / (2 * st);
        diag = up; row[i + 1] = h; left = h;
        colour(x, z, h, dx, dz); const [r, gg, b] = RGB;
        D[k] = r; D[k + 1] = gg; D[k + 2] = b; D[k + 3] = 255;
      }
    }
    g.putImageData(im, 0, 0);
    t.cut = document.createElement('canvas'); t.cut.width = t.cut.height = SHARP;
    const air = [], G = FS.C.CELL;
    for (let b = Math.floor(z0 / G); b <= Math.floor((z0 + T) / G); b++) for (let a = Math.floor(x0 / G); a <= Math.floor((x0 + T) / G); a++) {
      yield;
      const p = world.airportInCell(a, b); if (p && p.x >= x0 && p.x < x0 + T && p.z >= z0 && p.z < z0 + T) air.push(p);
    }
    t.air = air; t.img = cv; t.dirty = true;
  }
  // Roads and towns of ground.js, drawn on the tile once its four cells are worked out
  function ways(t) {
    const l = []; for (let k = 0; k < 4; k++) { const p = FS.ground.plan(t.i * 2 + (k & 1), t.j * 2 + (k >> 1)); if (!p) return; l.push(p); }
    t.ways = l; t.dirty = true;
  }
  function drawWays(g, t) {
    const s = SHARP / T, x0 = t.i * T, z0 = t.j * T, done = new Set(); g.lineCap = g.lineJoin = 'round';
    for (const p of t.ways) if (p.town) { const w = p.town, X = p.i * T / 2 - x0, Z = p.j * T / 2 - z0; g.fillStyle = 'rgba(196,176,156,.55)'; g.beginPath(); g.arc((w.x - x0) * s, (w.z - z0) * s, w.R * s, 0, 7); g.fill(); g.strokeStyle = 'rgba(92,80,72,.85)'; g.lineWidth = 0.7; g.beginPath(); for (let k = 0; k < w.streets.length; k += 4) { g.moveTo((w.streets[k] + X) * s, (w.streets[k + 1] + Z) * s); g.lineTo((w.streets[k + 2] + X) * s, (w.streets[k + 3] + Z) * s); } g.stroke(); }
    for (const [w, c] of [[2.6, 'rgba(60,52,44,.75)'], [1.3, '#F0DFB4']]) for (const p of t.ways) for (const id of p.roads) {
      const r = FS.ground.road(id); if (!r) continue; if (done.has(id + ',' + w)) continue; done.add(id + ',' + w);
      g.strokeStyle = c; g.lineWidth = w; g.beginPath(); for (let k = 0; k < r.n; k += 3) { const x = (r.x[k] - x0) * s, z = (r.z[k] - z0) * s; if (k) g.lineTo(x, z); else g.moveTo(x, z); } g.lineTo((r.x[r.n - 1] - x0) * s, (r.z[r.n - 1] - z0) * s); g.stroke();
    }
  }
  let small = null;
  function cutOut(t) {                                    // keeps only the explored part, with a soft edge
    if (!small) { small = document.createElement('canvas'); small.width = small.height = 10; }
    const m = small.getContext('2d'), im = m.createImageData(10, 10);
    for (let v = 0; v < 10; v++) for (let u = 0; u < 10; u++) im.data[(v * 10 + u) * 4 + 3] = known(t.i * 8 + u - 1, t.j * 8 + v - 1) ? 255 : 0;
    m.putImageData(im, 0, 0);
    const g = t.cut.getContext('2d'); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, SHARP, SHARP); g.imageSmoothingEnabled = true; g.drawImage(t.img, 0, 0, SHARP, SHARP); if (t.ways) drawWays(g, t);
    g.globalCompositeOperation = 'destination-in'; g.drawImage(small, -SHARP / 8, -SHARP / 8, SHARP * 1.25, SHARP * 1.25);
    t.dirty = false;
  }
  let job = null;
  function work(ms) {                                     // paints waiting tiles, nearest first, for a few milliseconds
    if (!queue.length && !job) return;
    const t0 = performance.now(), x = view.open ? view.x : last ? last.x : 0, z = view.open ? view.z : last ? last.z : 0, far = t => Math.hypot((t.i + 0.5) * T - x, (t.j + 0.5) * T - z);
    do {
      if (!job) { let b = 0; for (let i = 1; i < queue.length; i++) if (far(queue[i]) < far(queue[b])) b = i; job = paint(queue.splice(b, 1)[0]); }
      if (job.next().done) job = null;
    } while ((queue.length || job) && performance.now() - t0 < ms);
  }

  // ---------- drawing, shared by both maps ----------
  // g is already moved so that 0,0 is the middle and turned so that north is -y before turning. s = pixels per metre
  function ground(g, cx, cz, s, R) {
    g.imageSmoothingEnabled = true;
    for (const t of tiles.values()) {
      if (!t.img) continue;
      const x = t.i * T - cx, z = t.j * T - cz;
      if (x > R || z > R || x + T < -R || z + T < -R) continue;
      if (!t.ways && FS.ground.plan) ways(t);
      if (t.dirty) cutOut(t);
      g.drawImage(t.cut, x * s, z * s, T * s + 0.6, T * s + 0.6);
    }
  }
  const bases = [];
  const LAND = { desert: 'Desert', snow: 'Snow land', ocean: 'Ocean' };
  function things(g, S, cx, cz, s, R, turn, big, font) {
    if (big) { g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = font.replace(/^\d+ \d+px/, '600 24px'); for (const q of world.regions(cx, cz, 2)) if (LAND[q.kind]) { const x = (q.x - cx) * s, y = (q.z - cz) * s; g.lineWidth = 4; g.strokeStyle = 'rgba(19,28,27,.7)'; g.strokeText(LAND[q.kind], x, y); g.fillStyle = '#F2EFE6'; g.fillText(LAND[q.kind], x, y); } }
    if (trail.length > 1) {
      g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = big ? 2 : 1.5; g.setLineDash([4, 4]); g.beginPath();
      trail.forEach((p, i) => i ? g.lineTo((p[0] - cx) * s, (p[1] - cz) * s) : g.moveTo((p[0] - cx) * s, (p[1] - cz) * s)); g.lineTo((S.p.x - cx) * s, (S.p.z - cz) * s); g.stroke(); g.setLineDash([]);
    }
    const target = o.target();
    for (const t of tiles.values()) if (t.air) for (const a of t.air) {
      if (!known(Math.floor(a.x / SQ), Math.floor(a.z / SQ))) continue;
      const x = a.x - cx, z = a.z - cz; if (Math.abs(x) > R || Math.abs(z) > R) continue;
      const h = a.hdg * Math.PI / 180, L = Math.max(big ? 9 : 7, a.L * s / 2), sel = target && a.id === target.id;
      g.lineCap = 'butt';
      for (const [w, c] of [[big ? 7 : 6, 'rgba(19,28,27,.8)'], [big ? 4 : 3, sel ? AMBER : '#FFFFFF']]) { g.strokeStyle = c; g.lineWidth = w; const q = L + (w > 5 ? 1.5 : 0); g.beginPath(); g.moveTo(x * s - Math.sin(h) * q, z * s + Math.cos(h) * q); g.lineTo(x * s + Math.sin(h) * q, z * s - Math.cos(h) * q); g.stroke(); }
      if (big && !view.pick && !world.baseOf(a)) { g.font = font; g.textAlign = 'left'; g.textBaseline = 'middle'; g.lineWidth = 3; g.strokeStyle = 'rgba(19,28,27,.85)'; g.strokeText(a.name, x * s + 14, z * s); g.fillStyle = sel ? AMBER : INK; g.fillText(a.name, x * s + 14, z * s); }
    }
    if (big && !view.pick && view.m < 140) for (const t of tiles.values()) if (t.ways) for (const p of t.ways) {      // names of towns
      const w = p.town; if (!w || view.m > [45, 90, 140][w.size] || !known(Math.floor(w.x / SQ), Math.floor(w.z / SQ))) continue; const x = w.x - cx, z = w.z - cz; if (Math.abs(x) > R || Math.abs(z) > R) continue;
      g.font = font.replace(/\d+px/, `${[13, 14, 17][w.size]}px`); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 3; g.strokeStyle = 'rgba(19,28,27,.8)'; g.strokeText(w.name, x * s, z * s - w.R * s - 9); g.fillStyle = '#E8DCC0'; g.fillText(w.name, x * s, z * s - w.R * s - 9);
    }
    // Air bases: a square in the colour of their side. On the big map you see all of them, like in a briefing
    for (const a of world.airportsNear(cx, cz, Math.min(R, big ? 45000 : 16000), bases)) {
      const side = world.baseOf(a); if (!side) continue; const met = a.ship || FS.ground.knows && FS.ground.knows('b' + a.id), q = [...(FS.ground.allSites || [])].find(s => s.port === a), gone = q && q.fallen || FS.ground.isDown && FS.ground.isDown(a.id), x = (a.x - cx) * s, z = (a.z - cz) * s, k = big ? 9 : 6; g.fillStyle = gone ? 'rgba(160,160,155,.9)' : !met ? '#6E7672' : side === 'enemy' ? HOT : '#4FA3E3'; g.strokeStyle = DARK; g.lineWidth = 2; g.beginPath(); g.rect(x - k, z - k, 2 * k, 2 * k); g.fill(); g.stroke();
      g.fillStyle = '#FFFFFF'; g.beginPath(); g.moveTo(x, z - k * 0.7); g.lineTo(x + k * 0.6, z + k * 0.5); g.lineTo(x, z + k * 0.2); g.lineTo(x - k * 0.6, z + k * 0.5); g.closePath(); g.fill();
      if (big && !view.pick) { const t = `${a.name}${gone ? ', destroyed' : !met ? ', unknown: fly there' : side === 'enemy' ? ', enemy' : ', friendly'}`; g.font = font; g.textAlign = 'left'; g.textBaseline = 'middle'; g.lineWidth = 3; g.strokeStyle = 'rgba(19,28,27,.85)'; g.strokeText(t, x + 15, z); g.fillStyle = gone || !met ? INK : side === 'enemy' ? '#FF9A85' : '#A9D6F7'; g.fillText(t, x + 15, z); }
    }
    for (const q of FS.ground.allSites || []) {            // anti-air you have flown close to, with its reach
      if (q.base) { if (q.base === 'enemy' && q.known && q.left && !q.fallen) { const x = (q.x - cx) * s, z = (q.z - cz) * s; g.strokeStyle = g.fillStyle = HOT; g.lineWidth = 1.6; g.setLineDash([6, 5]); g.beginPath(); g.arc(x, z, q.range * s, 0, 7); g.stroke(); g.setLineDash([]); g.globalAlpha = 0.07; g.fill(); g.globalAlpha = 1; } continue; }
      if (!q.known) continue; const x = q.x - cx, z = q.z - cz; if (Math.abs(x) > R + q.range || Math.abs(z) > R + q.range) continue;
      const c = q.left ? HOT : 'rgba(160,160,155,.9)', k = big ? 6 : 5; g.strokeStyle = g.fillStyle = c; g.lineWidth = big ? 1.8 : 1.4;
      if (q.left && q.range) { g.setLineDash([6, 5]); g.beginPath(); g.arc(x * s, z * s, q.range * s, 0, 7); g.stroke(); g.setLineDash([]); g.globalAlpha = 0.07; g.fill(); g.globalAlpha = 1; }
      g.beginPath(); g.moveTo(x * s, z * s - k); g.lineTo(x * s + k, z * s + k * 0.8); g.lineTo(x * s - k, z * s + k * 0.8); g.closePath(); if (q.left) g.fill(); else g.stroke();
      if (big && !view.pick) { g.font = font; g.textAlign = 'left'; g.textBaseline = 'middle'; g.lineWidth = 3; g.strokeStyle = 'rgba(19,28,27,.85)'; g.strokeText(q.name, x * s + 12, z * s); g.fillText(q.name, x * s + 12, z * s); }
    }
    for (const q of FS.ground.escorts || []) { const x = (q.x - cx) * s, z = (q.z - cz) * s; if (!q.known || Math.abs(q.x - cx) > R || Math.abs(q.z - cz) > R) continue; g.fillStyle = '#4FA3E3'; g.beginPath(); g.moveTo(x - 6, z - 2); g.lineTo(x + 6, z - 2); g.lineTo(x + 3, z + 4); g.lineTo(x - 3, z + 4); g.closePath(); g.fill(); }
    const shown = e => e.alive && (FS.combat.told(e) || FS.combat.onRadar(e));          // unknown planes: a light dot, and only on the radar
    for (const e of FS.combat.enemies) if (shown(e)) { const x = (e.p.x - cx) * s, z = (e.p.z - cz) * s; g.fillStyle = e.how === 'pass' || !FS.combat.told(e) ? INK : HOT; g.beginPath(); g.arc(x, z, big ? 5 : 4, 0, 7); g.fill(); }
    for (const e of FS.combat.pals || []) if (shown(e)) { g.fillStyle = FS.combat.told(e) ? '#4FA3E3' : INK; g.beginPath(); g.arc((e.p.x - cx) * s, (e.p.z - cz) * s, big ? 5 : 4, 0, 7); g.fill(); }
    g.save(); g.translate((S.p.x - cx) * s, (S.p.z - cz) * s); g.rotate(S.hdg * Math.PI / 180);
    const k = big ? 1.25 : 1; g.fillStyle = AMBER; g.strokeStyle = DARK; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -11 * k); g.lineTo(8 * k, 9 * k); g.lineTo(0, 5 * k); g.lineTo(-8 * k, 9 * k); g.closePath(); g.stroke(); g.fill(); g.restore();
  }

  // ---------- route: points the player set on the big map. h = metres above the sea. at = the one to fly to next ----------
  const route = { list: [], at: 0, pick: -1 }, rough = { h: 0 };
  const saveRoute = () => { try { localStorage.setItem(store + ':route', JSON.stringify(route.list.map(p => [Math.round(p.x), Math.round(p.z), Math.round(p.h)]))); } catch (e) { /* private mode */ } };
  let mark = null;
  function setMark(p) { mark = p && { x: p.x, z: p.z, y: Math.max(0, world.H(p.x, p.z)) + 15 }; try { if (p) localStorage.setItem(store + ':mark', JSON.stringify([Math.round(p.x), Math.round(p.z)])); else localStorage.removeItem(store + ':mark'); } catch (e) { /* private mode */ } }
  function loadMark() { try { const a = JSON.parse(localStorage.getItem(store + ':mark') || 'null'); if (Array.isArray(a) && a.length === 2 && a.every(v => Number.isFinite(v) && Math.abs(v) < 1e7)) setMark({ x: a[0], z: a[1] }); } catch (e) { /* none */ } }
  function flag(g, x, y, k) { g.fillStyle = '#FF5FA8'; g.strokeStyle = DARK; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 7 * k, y - 12 * k); g.arc(x, y - 15 * k, 7.6 * k, Math.PI - 0.4, 0.4); g.closePath(); g.fill(); g.stroke(); g.fillStyle = DARK; g.beginPath(); g.arc(x, y - 15 * k, 2.6 * k, 0, 7); g.fill(); }
  function loadRoute() { route.list = []; route.at = 0; try { const a = JSON.parse(localStorage.getItem(store + ':route') || '[]'); if (Array.isArray(a)) for (const p of a.slice(0, 40)) if (Array.isArray(p) && p.length === 3 && p.every(Number.isFinite) && Math.abs(p[0]) < 1e7 && Math.abs(p[1]) < 1e7) route.list.push({ x: p[0], z: p[1], h: clamp(p[2], 100, 24000) }); } catch (e) { /* broken: no route */ } }
  const lowest = (x, z) => { world.ground(x, z, rough); return Math.max(0, rough.h) + 300; };
  function addPoint(x, z) { if (route.list.length >= 40) return; const l = route.list, h = l.length ? l[l.length - 1].h : last ? last.y : 1500; if (route.at >= l.length) route.at = l.length; l.push({ x, z, h: Math.max(Math.round(h / 100) * 100, Math.ceil(lowest(x, z) / 100) * 100) }); route.pick = l.length - 1; saveRoute(); }
  function lift(d) { const p = route.list[route.pick]; if (p) { p.h = clamp(p.h + d, Math.ceil(lowest(p.x, p.z) / 100) * 100, 24000); saveRoute(); } }
  function dropPoint(i) { route.list.splice(i, 1); if (route.at > i) route.at--; route.pick = Math.min(route.pick, route.list.length - 1); saveRoute(); }
  const nearPoint = (x, z, r) => { let b = -1, d = r; route.list.forEach((p, i) => { const q = Math.hypot(p.x - x, p.z - z); if (q < d) { d = q; b = i; } }); return b; };
  function drawRoute(g, S, cx, cz, s, big, turn, font) {
    const l = route.list; if (!l.length) return; const X = p => (p.x - cx) * s, Z = p => (p.z - cz) * s;
    g.lineJoin = 'round'; for (const [w, c] of [[big ? 6 : 4, 'rgba(19,28,27,.6)'], [big ? 2.5 : 2, '#6FD3E8']]) {
      g.strokeStyle = c; g.lineWidth = w; g.beginPath(); if (route.at < l.length) { g.moveTo((S.p.x - cx) * s, (S.p.z - cz) * s); g.lineTo(X(l[route.at]), Z(l[route.at])); }
      for (let i = route.at + 1; i < l.length; i++) { g.moveTo(X(l[i - 1]), Z(l[i - 1])); g.lineTo(X(l[i]), Z(l[i])); } g.stroke();
    }
    l.forEach((p, i) => {
      const x = X(p), z = Z(p), done = i < route.at, r = big ? 11 : 5; g.beginPath(); g.arc(x, z, r, 0, 7); g.fillStyle = done ? 'rgba(90,105,108,.9)' : i === route.at ? '#6FD3E8' : '#20383F'; g.fill(); g.lineWidth = big && i === route.pick ? 3 : 1.5; g.strokeStyle = big && i === route.pick ? AMBER : '#DDF6FB'; g.stroke();
      if (!big) return; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = i === route.at ? '#10262C' : INK; g.fillText(String(i + 1), x, z + 1);
      const t = `${Math.round(p.h / 10) * 10} m`; g.textAlign = 'left'; g.lineWidth = 3; g.strokeStyle = 'rgba(19,28,27,.85)'; g.strokeText(t, x + 17, z); g.fillStyle = '#CDEFF6'; g.fillText(t, x + 17, z);
    });
  }

  function mini(S, dt) {
    const c = o.mini, g = FS.ascii.on2d(c), W = c.width, C = W / 2, R = C - 6;
    range += (clamp(S.tas * 45, 4500, 13000) - range) * Math.min(1, dt * 0.8);
    const s = R / range, h = -S.hdg * Math.PI / 180;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, W);
    g.save(); g.beginPath(); g.arc(C, C, R, 0, 7); g.clip(); g.fillStyle = DARK; g.fillRect(0, 0, W, W);
    g.translate(C, C); g.rotate(h); ground(g, S.p.x, S.p.z, s, range * 1.05); things(g, S, S.p.x, S.p.z, s, range * 1.05, h, false, ''); drawRoute(g, S, S.p.x, S.p.z, s, false); g.restore();
    g.lineWidth = 3; g.strokeStyle = 'rgba(242,239,230,.85)'; g.beginPath(); g.arc(C, C, R, 0, 7); g.stroke();
    // north, and the way to the chosen airport when it lies outside
    const rim = (deg, draw) => { g.save(); g.translate(C, C); g.rotate(h + deg * Math.PI / 180); g.translate(0, -R); draw(); g.restore(); };
    rim(0, () => { g.fillStyle = DARK; g.beginPath(); g.arc(0, 0, 11, 0, 7); g.fill(); g.rotate(-h); g.fillStyle = INK; g.font = `700 14px ${o.font()}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('N', 0, 1); });
    if (mark) { const x = mark.x - S.p.x, z = mark.z - S.p.z, k = Math.min(s, (R - 8) / (Math.hypot(x, z) || 1)); g.save(); g.translate(C, C); g.rotate(h); g.translate(x * k, z * k); g.rotate(-h); flag(g, 0, 0, 0.9); g.restore(); }
    const way = FS.missions.mark;                          // where the mission wants you: a diamond, at the rim when it lies outside
    if (way) { const x = way.x - S.p.x, z = way.z - S.p.z, d = Math.hypot(x, z) || 1, k = Math.min(s, (R - 10) / d); g.save(); g.translate(C, C); g.rotate(h); g.translate(x * k, z * k); g.rotate(-h + Math.PI / 4); g.fillStyle = AMBER; g.strokeStyle = DARK; g.lineWidth = 2; g.fillRect(-6, -6, 12, 12); g.strokeRect(-6, -6, 12, 12); g.restore(); }
    const t = o.target(), dx = t.x - S.p.x, dz = t.z - S.p.z;
    if (Math.hypot(dx, dz) > range) rim(Math.atan2(dx, -dz) * 180 / Math.PI, () => { g.fillStyle = AMBER; g.strokeStyle = DARK; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -5); g.lineTo(9, 12); g.lineTo(-9, 12); g.closePath(); g.stroke(); g.fill(); });
    FS.ascii.done(c, 11);
  }

  // Choosing where to start again: numbered places, each with a label that keeps clear of the others
  function picks(g, s, w, h) {
    const P = view.pick, f = o.font(), hit = [], free = b => b[0] > -w / 2 + 8 && b[2] < w / 2 - 8 && b[1] > -h / 2 + 8 && b[3] < h / 2 - 80 && !hit.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]);
    for (const p of P.places) { p.X = (p.a.x - view.x) * s; p.Y = (p.a.z - view.z) * s; hit.push([p.X - 16, p.Y - 16, p.X + 16, p.Y + 16]); }
    P.places.forEach((p, i) => {
      const on = i === P.over, c = on ? AMBER : p.side === 'friend' ? '#4FA3E3' : p.a.ship ? '#6FD3E8' : INK, x = p.X, y = p.Y; g.font = `600 15px ${f}`; const name = p.a.name || 'Carrier', W = Math.max(g.measureText(name).width, (p.text.length + 1) * 8) + 8;
      const spots = [[x + 20, y - 18], [x - 20 - W, y - 18], [x - W / 2, y + 18], [x - W / 2, y - 54]].map(q => [q[0], q[1], q[0] + W, q[1] + 36]), b = p.box = spots.find(free) || spots[0]; hit.push(b);
      g.fillStyle = on ? 'rgba(60,44,18,.92)' : 'rgba(19,28,27,.78)'; g.fillRect(b[0], b[1], W, 36); g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillStyle = on ? AMBER : INK; g.fillText(name, b[0] + 4, b[1] + 11); g.font = `500 13px ${f}`; g.fillStyle = '#B9C4C0'; g.fillText(p.text, b[0] + 4, b[1] + 27);
      g.beginPath(); g.arc(x, y, on ? 16 : 13, 0, 7); g.fillStyle = c; g.fill(); g.lineWidth = 3; g.strokeStyle = DARK; g.stroke(); g.font = `700 15px ${f}`; g.textAlign = 'center'; g.fillStyle = DARK; g.fillText(String(i + 1), x, y + 1);
    });
  }
  function pickAt(e) {
    const x = e.clientX - innerWidth / 2, y = e.clientY - innerHeight / 2; let b = -1, d = 26;
    view.pick.places.forEach((p, i) => { const q = Math.hypot(p.X - x, p.Y - y); if (q < d) { d = q; b = i; } }); if (b >= 0) return b;
    return view.pick.places.findIndex(p => p.box && x > p.box[0] && x < p.box[2] && y > p.box[1] && y < p.box[3]);
  }
  function atlas(S) {
    const c = o.big, w = innerWidth, h = innerHeight;
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const g = FS.ascii.on2d(c), s = 1 / view.m, R = Math.max(w, h) / 2 * view.m;
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = DARK; g.fillRect(0, 0, w, h);
    g.translate(w / 2, h / 2);
    const step = view.m < 40 ? 5000 : view.m < 130 ? 10000 : 50000;
    const lines = a => { g.strokeStyle = a; g.lineWidth = 1; g.beginPath(); for (let x = Math.ceil((view.x - R) / step) * step; x < view.x + R; x += step) { g.moveTo((x - view.x) * s, -h / 2); g.lineTo((x - view.x) * s, h / 2); } for (let z = Math.ceil((view.z - R) / step) * step; z < view.z + R; z += step) { g.moveTo(-w / 2, (z - view.z) * s); g.lineTo(w / 2, (z - view.z) * s); } g.stroke(); };
    lines('rgba(242,239,230,.07)'); ground(g, view.x, view.z, s, R); lines('rgba(19,28,27,.12)');
    things(g, S, view.x, view.z, s, R, 0, true, `600 15px ${o.font()}`); if (view.pick) picks(g, s, w, h); else drawRoute(g, S, view.x, view.z, s, true, 0, `600 14px ${o.font()}`);
    if (mark) flag(g, (mark.x - view.x) * s, (mark.z - view.z) * s, 1.3);
    g.setTransform(1, 0, 0, 1, 0, 0);                    // scale bar
    const px = step * s; g.fillStyle = INK; g.fillRect(w - 32 - px, h - 34, px, 3); g.fillRect(w - 32 - px, h - 40, 2, 9); g.fillRect(w - 34, h - 40, 2, 9); g.font = `600 14px ${o.font()}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillText(`${step / 1000} km`, w - 32 - px / 2, h - 46);
  }
  let found = 0;
  function info() { found = 0; for (const t of tiles.values()) if (t.air) for (const a of t.air) if (known(Math.floor(a.x / SQ), Math.floor(a.z / SQ))) found++; o.info.textContent = `${Math.round(squares * 1.048576).toLocaleString('en')} km² explored, ${found} airport${found === 1 ? '' : 's'} found${queue.length || job ? ', drawing...' : ''}`; }

  // ---------- saving: one entry per world ----------
  function save() {
    if (!changed) return; changed = false;
    const out = {}; for (const [k, t] of tiles) if (t.any) out[k] = Array.from(t.bits, b => b.toString(16).padStart(2, '0')).join('');
    try { localStorage.setItem(store, JSON.stringify(out)); } catch (e) { /* private mode or full: the map lasts until the page closes */ }
  }
  function load() {
    try {
      const all = JSON.parse(localStorage.getItem(store) || '{}');
      for (const k in all) {
        const m = /^(-?\d+),(-?\d+)$/.exec(k); if (!m || !/^[0-9a-f]{16}$/.test(all[k])) continue;
        const t = tileAt(+m[1], +m[2], true); t.any = true; queue.push(t);
        for (let i = 0; i < 8; i++) { t.bits[i] = parseInt(all[k].slice(i * 2, i * 2 + 2), 16); for (let b = 0; b < 8; b++) squares += t.bits[i] >> b & 1; }
      }
    } catch (e) { /* broken entry: start with an empty map */ }
  }

  function hands() {                                      // moving, zooming and choosing on the big map
    const c = o.big; let down = null, moved = 0, hold = -1; const place = e => [view.x + (e.clientX - innerWidth / 2) * view.m, view.z + (e.clientY - innerHeight / 2) * view.m];
    c.addEventListener('contextmenu', e => { e.preventDefault(); if (view.pick) return; const [x, z] = place(e), i = nearPoint(x, z, 20 * view.m); if (i >= 0) { dropPoint(i); return; }
      // elsewhere: sets the marker, on the marker itself takes it away
      setMark(mark && Math.hypot(mark.x - x, mark.z - z) < 20 * view.m ? null : { x, z }); });
    c.addEventListener('pointerdown', e => { if (e.button) return; { const [x, z] = place(e); hold = view.pick ? -1 : nearPoint(x, z, 16 * view.m); if (hold >= 0) route.pick = hold; } down = { x: e.clientX, y: e.clientY }; moved = 0; try { c.setPointerCapture(e.pointerId); } catch (x) { /* gone */ } });
    c.addEventListener('pointermove', e => { if (view.pick && !down) { view.pick.over = pickAt(e); c.style.cursor = view.pick.over >= 0 ? 'pointer' : ''; } if (!down) return; const dx = e.clientX - down.x, dy = e.clientY - down.y; moved += Math.abs(dx) + Math.abs(dy); if (hold >= 0) { const p = route.list[hold]; if (p && moved > 5) { [p.x, p.z] = place(e); } down = { x: e.clientX, y: e.clientY }; return; } view.x -= dx * view.m; view.z -= dy * view.m; down = { x: e.clientX, y: e.clientY }; });
    c.addEventListener('pointercancel', () => { down = null; });
    c.addEventListener('pointerup', e => {
      if (hold >= 0) { const p = route.list[hold]; if (p) { p.h = Math.max(p.h, Math.ceil(lowest(p.x, p.z) / 100) * 100); saveRoute(); } }
      else if (view.pick) { const i = down && moved < 6 ? pickAt(e) : -1; if (i >= 0) { down = null; view.pick.go(view.pick.places[i].a); } }
      else if (down && moved < 6) {
        const x = view.x + (e.clientX - innerWidth / 2) * view.m, z = view.z + (e.clientY - innerHeight / 2) * view.m; let best = null, d = 26 * view.m;
        for (const t of tiles.values()) if (t.air) for (const a of t.air) { const q = Math.hypot(a.x - x, a.z - z); if (q < d && known(Math.floor(a.x / SQ), Math.floor(a.z / SQ))) { d = q; best = a; } }
        if (best) o.setTarget(best); else addPoint(x, z);
      }
      down = null; hold = -1;
    });
    c.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(clamp(e.deltaY, -240, 240) * 0.0014), e.clientX, e.clientY); }, { passive: false });
  }
  function zoom(k, px, py) {
    const m = clamp(view.m * k, 8, 420), x = (px === undefined ? 0 : px - innerWidth / 2), y = (py === undefined ? 0 : py - innerHeight / 2);
    view.x += x * (view.m - m); view.z += y * (view.m - m); view.m = m;
  }

  // A whole region painted into a canvas, metres = size of one pixel, a few milliseconds at a time; step() is called after every piece
  function survey(cv, x0, z0, metres, step) {
    const W = cv.width, H = cv.height, g = cv.getContext('2d'), up = new Float32Array(W + 1); let j = 0, live = true; for (let i = 0; i <= W; i++) up[i] = world.H(x0 + (i - 0.5) * metres, z0 - 0.5 * metres);
    const run = () => {
      if (!live) return; const t0 = performance.now(), from = j, n = Math.min(H - j, 12), im = g.createImageData(W, n), D = im.data; let k = 0;
      for (; j < from + n; j++) { let left = world.H(x0 - 0.5 * metres, z0 + (j + 0.5) * metres), diag = up[0]; up[0] = left; for (let i = 0; i < W; i++, k += 4) { const x = x0 + (i + 0.5) * metres, z = z0 + (j + 0.5) * metres, h = world.H(x, z), a = up[i + 1], f = 1.7 / (2 * metres), dx = (h - left + a - diag) * f, dz = (h - a + left - diag) * f; diag = a; up[i + 1] = h; left = h; colour(x, z, h, dx, dz); D[k] = RGB[0]; D[k + 1] = RGB[1]; D[k + 2] = RGB[2]; D[k + 3] = 255; } }
      g.putImageData(im, 0, from); step(j / H); if (j < H) setTimeout(run, performance.now() - t0 > 25 ? 12 : 4);
    };
    run(); return () => { live = false; };
  }

  FS.map = {
    survey,
    // opts: {world, seed (text), mini, big (canvases), info (element), font(), target(), setTarget(airport)}
    create(opts) { o = opts; world = o.world; store = 'flight-sim-map:' + o.seed; load(); loadRoute(); loadMark(); hands(); addEventListener('pagehide', save); },
    get isOpen() { return view.open; },
    newFlight() { trail.length = 0; route.at = 0; },
    get marker() { return mark; },                             // set with a right click
    route, lift, clearRoute() { route.list.length = 0; route.at = 0; route.pick = -1; saveRoute(); },
    // close to the point, or already past it: on to the next one. Returns true when that happens
    follow(S) { const p = route.list[route.at]; if (!p) return false; const dx = p.x - S.p.x, dz = p.z - S.p.z, d = Math.hypot(dx, dz), v = Math.hypot(S.v.x, S.v.z), near = clamp(v * 5, 350, 3000); if (d > near && !(d < near * 2 && dx * S.v.x + dz * S.v.z < 0)) return false; route.at++; return true; },
    // the real flight only: opens up the ground around the plane, further from higher up
    explore(dt, S) {
      last = S.p;
      if ((lookT -= dt) > 0) return; lookT = 0.4;
      reveal(S.p.x, S.p.z, clamp(3200 + S.agl * 3, 3200, 10000));
      const e = trail[trail.length - 1]; if (!e || Math.hypot(e[0] - S.p.x, e[1] - S.p.z) > 400) { trail.push([S.p.x, S.p.z]); if (trail.length > 1500) trail.splice(0, 300); }
      if ((saveT -= 0.4) <= 0) { saveT = 12; save(); }
    },
    draw(dt, S, showMini) { last = S.p; if (view.open) { work(9); atlas(S); FS.ascii.done(o.big, clamp(FS.ascii.size, 7, 13)); info(); } else { work(1.5); if (showMini) mini(S, dt); } },
    open(S) { view.open = true; view.x = S.p.x; view.z = S.p.z; },
    // places: [{a: airport, side, text}]; shows them all together with the plane, go(airport) is called with the one that was clicked
    choose(S, places, go) {
      let x0 = S.p.x, x1 = x0, z0 = S.p.z, z1 = z0; for (const p of places) { x0 = Math.min(x0, p.a.x); x1 = Math.max(x1, p.a.x); z0 = Math.min(z0, p.a.z); z1 = Math.max(z1, p.a.z); }
      view.m = clamp(Math.max((x1 - x0) / Math.max(300, innerWidth - 560), (z1 - z0) / Math.max(200, innerHeight - 340)), 12, 420); view.x = (x0 + x1) / 2; view.z = (z0 + z1) / 2 - 20 * view.m; view.pick = { places, go, over: -1 }; view.open = true;
    },
    get choosing() { return !!view.pick; },
    close() { view.open = false; view.pick = null; if (o.big.style) o.big.style.cursor = ''; save(); },
    centre(S) { view.x = S.p.x; view.z = S.p.z; }, zoom, save,
  };
})();
