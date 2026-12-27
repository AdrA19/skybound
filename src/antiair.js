// Anti-air: you sit at a twin 35 mm gun with missiles beside the runway of a friendly base, and jets come in waves to bomb it.
// The gun is the "plane" of combat.js (its state stands still, its attitude is the aim), so shells, lock, radar and damage are the usual ones.
// combat.js flies the raiders (how = 'raid', see raid()) and tells about every bomb that lands (combat.struck)
(function () {
  'use strict';
  const V3 = THREE.Vector3, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), EYE = 3.6, KEY = 'flight-sim-antiair';
  // Not a real mount: a twin 35 mm cannon (speed and rate about those of the Oerlikon family) with eight short-range missiles
  const SHOT = { mm: 35, v: 1175, drag: 0.28, hit: 1.5, w: 0.11, tr: 1 }, BARRELS = [[-0.62, -0.62, -4.62], [0.62, -0.62, -4.62]];
  const PLAN = { role: 'Anti-air gun', gun: FS.arms.gun('Twin 35 mm', [['m61', 700, 18, BARRELS]], { cool: 7 }), load: [['heat', 8, 'Stinger missile']], flares: 0, turret: true };
  Object.assign(PLAN.gun.parts[0], SHOT, { spin: 0 });
  let W = null, scene = null, base = null, foot = null, turn = null, tip = null, slide = null, tubes = [], goals = [], gap = 0, kick = 0, killsAt = 0, sent = 0;
  const q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), g = { h: 0, nx: 0, ny: 1, nz: 0, water: false };
  let best = 0; try { best = Math.max(0, Math.floor(+localStorage.getItem(KEY)) || 0); } catch (x) { /* private mode */ }

  // Worn paint on metal: mottled colour, grime, chipped spots with bare metal, scratches. One square is about 60 cm
  function sheet(base, chips, seed) {
    const c = document.createElement('canvas'), n = c.width = c.height = 512, g = c.getContext('2d'); let k = seed; const r = () => { k = (k * 16807) % 2147483647; return k / 2147483647; };
    g.fillStyle = base; g.fillRect(0, 0, n, n); const blot = (col, a, b, m) => { for (let i = 0; i < m; i++) { const x = r() * n, y = r() * n, q = a + r() * b, f = g.createRadialGradient(x, y, 0, x, y, q); f.addColorStop(0, col); f.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = f; g.fillRect(x - q, y - q, 2 * q, 2 * q); } };
    blot('rgba(0,0,0,.16)', 30, 90, 40); blot('rgba(255,250,220,.07)', 20, 70, 50); blot('rgba(60,45,25,.16)', 10, 40, 40); for (let i = 0; i < 5000; i++) { g.fillStyle = r() < 0.5 ? 'rgba(0,0,0,.07)' : 'rgba(255,255,255,.05)'; g.fillRect(r() * n, r() * n, 1 + r() * 2, 1 + r() * 2); }
    for (let i = 0; i < chips; i++) { const x = r() * n, y = r() * n, w = 1 + r() * 5; g.fillStyle = 'rgba(20,20,18,.55)'; g.fillRect(x - 1, y - 1, w + 2, w * 0.7 + 2); g.fillStyle = 'rgba(176,180,176,.75)'; g.fillRect(x, y, w, w * 0.7); } g.strokeStyle = 'rgba(190,195,188,.22)'; for (let i = 0; i < chips / 3; i++) { const x = r() * n, y = r() * n; g.lineWidth = 0.5 + r(); g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 90, y + (r() - 0.5) * 26); g.stroke(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
  }
  function build() {
    const env = FS.sky.env, mats = {}, mat = (name, o, map) => mats[name] = FS.sky.patchLit(env ? new THREE.MeshStandardMaterial(Object.assign({ envMap: env }, map ? { map } : {}, o)) : new THREE.MeshLambertMaterial(Object.assign({ color: o.color }, map ? { map } : {})), { key: 'flakseat' });
    const paint = sheet('#626c47', 90, 7), steel = sheet('#3b4042', 60, 11);
    const OLIVE = mat('olive', { color: 0xffffff, roughness: 0.62, metalness: 0 }, paint), LIGHT = mat('light', { color: 0xcfd3c4, roughness: 0.6, metalness: 0 }, paint), STEEL = mat('steel', { color: 0xffffff, roughness: 0.36, metalness: 0.55 }, steel), DARK = mat('dark', { color: 0x15181a, roughness: 0.55, metalness: 0.2 }), BRASS = mat('brass', { color: 0xb98a3a, roughness: 0.3, metalness: 0.6 }), YELLOW = mat('yellow', { color: 0xc9a227, roughness: 0.6, metalness: 0 }), RUBBER = mat('rubber', { color: 0x1a1a1a, roughness: 0.95, metalness: 0 });
    const part = (to, geo, m, x, y, z, rx, ry, rz) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx || 0, ry || 0, rz || 0); to.add(o); return o; }, H = Math.PI / 2;
    // a block with bevelled edges, and one cut from a side view (points z, y) that is w wide
    const cut = (pts, w, b) => { const sh = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1]))), g = new THREE.ExtrudeGeometry(sh, { depth: w - 2 * b, bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 1, steps: 1 }); g.translate(0, 0, b - w / 2); g.rotateY(H); return g; };      // z of the drawing points backwards after the turn: x of the shape = -z
    const block = (w, h, d, b) => cut([[-d / 2, -h / 2], [d / 2, -h / 2], [d / 2, h / 2], [-d / 2, h / 2]], w, b === undefined ? 0.012 : b), rod = (a, b, l, n) => new THREE.CylinderGeometry(a, b, l, n || 20), turned = (pts, n) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), n || 24), bolt = rod(0.011, 0.011, 0.012, 6);
    foot = new THREE.Group(); turn = new THREE.Group(); tip = new THREE.Group(); slide = new THREE.Group(); tip.add(slide);
    part(foot, turned([[2.9, 0], [2.9, 0.18], [2.5, 0.32], [2.3, 1.3], [2.0, 1.5], [0, 1.5]], 10), OLIVE, 0, 0, 0); part(foot, rod(1.5, 1.65, 0.35, 28), STEEL, 0, 1.65, 0); for (let i = 0; i < 20; i++) { const a = i / 20 * 6.2832; part(foot, rod(0.05, 0.05, 0.06, 6), DARK, Math.cos(a) * 1.42, 1.85, Math.sin(a) * 1.42); } for (let i = 0; i < 4; i++) { const a = i * H + 0.785; part(foot, block(0.55, 0.28, 3), OLIVE, Math.cos(a) * 3.2, 0.24, Math.sin(a) * 3.2, 0, H - a); part(foot, rod(0.55, 0.65, 0.14, 16), STEEL, Math.cos(a) * 4.6, 0.07, Math.sin(a) * 4.6); }
    for (const s of [-1, 1]) part(turn, cut([[-0.5, -1.75], [0.7, -1.75], [0.35, -0.95], [-0.25, -0.95]], 0.12, 0.02), OLIVE, s * 1.0, 0, 0);
    for (const s of [-1, 1]) {
      const x = s * 0.62, y = -0.62;
      // receiver: stepped housing with lid, hinge, bolts, handle; behind it the recoil buffer
      part(tip, cut([[0.62, -0.13], [2.02, -0.13], [2.02, 0.05], [1.86, 0.125], [0.95, 0.125], [0.62, 0.07]], 0.21, 0.014), OLIVE, x, y, 0); part(tip, block(0.15, 0.035, 0.62, 0.008), LIGHT, x, y + 0.14, -1.42); part(tip, rod(0.013, 0.013, 0.15, 10), STEEL, x, y + 0.165, -1.75, 0, 0, H); for (const z of [-1.16, -1.42, -1.68]) for (const q of [-0.055, 0.055]) part(tip, bolt, STEEL, x + q, y + 0.163, z);
      for (const z of [-0.8, -1.05, -1.3, -1.55, -1.8]) part(tip, bolt, STEEL, x - s * 0.107, y - 0.03, z, 0, 0, H); part(tip, block(0.012, 0.09, 0.34, 0.003), DARK, x - s * 0.107, y + 0.045, -1.38); part(tip, rod(0.016, 0.016, 0.13, 12), STEEL, x - s * 0.165, y + 0.045, -1.28, 0, 0, H); part(tip, rod(0.03, 0.03, 0.05, 14), RUBBER, x - s * 0.235, y + 0.045, -1.28, 0, 0, H);
      part(tip, rod(0.034, 0.034, 0.7, 14), STEEL, x - s * 0.075, y - 0.155, -1.7, H); part(tip, block(0.26, 0.07, 0.12, 0.01), LIGHT, x, y - 0.12, -1.98);
      // barrel: jacket with cooling rings, long tapered tube, muzzle brake with slots. It runs back with every shot
      part(slide, turned([[0, 0], [0.088, 0], [0.095, 0.04], [0.095, 0.5], [0.078, 0.56], [0.06, 0.62], [0.05, 1.5], [0.043, 2.2], [0.043, 2.3], [0, 2.3]], 26), STEEL, x, y, -2.0, -H); for (let i = 0; i < 9; i++) part(slide, new THREE.TorusGeometry(0.096, 0.009, 6, 26), DARK, x, y, -2.08 - i * 0.048);
      part(slide, turned([[0.03, 0], [0.062, 0.02], [0.072, 0.05], [0.072, 0.3], [0.06, 0.33], [0.03, 0.33]], 22), STEEL, x, y, -4.28, -H); for (const z of [-4.37, -4.45, -4.53]) for (let k = 0; k < 4; k++) { const a = k * H + 0.785; part(slide, block(0.03, 0.05, 0.035, 0), DARK, x + Math.cos(a) * 0.063, y + Math.sin(a) * 0.063, z, 0, 0, a + H); } part(slide, rod(0.028, 0.028, 0.012, 16), DARK, x, y, -4.615, H);
      // belt of shells from the ammunition box into the receiver
      const B = [[0.5, -0.36], [0.45, -0.25], [0.385, -0.165], [0.31, -0.1], [0.235, -0.062], [0.165, -0.045]]; for (const [bx, by] of B) { const X = x - s * bx; part(tip, turned([[0, -0.13], [0.02, -0.13], [0.02, 0.03], [0.012, 0.055], [0.011, 0.09], [0, 0.13]], 12), BRASS, X, y + by, -1.45, -H); part(tip, rod(0.0125, 0.0125, 0.06, 10), DARK, X, y + by, -1.52, H); } part(tip, block(0.34, 0.3, 0.42, 0.014), OLIVE, x - s * 0.46, y - 0.55, -1.45); part(tip, block(0.36, 0.02, 0.44, 0.006), LIGHT, x - s * 0.46, y - 0.39, -1.45);
      // armour plate outside, leaning back, with ribs and bolts
      const P = new THREE.Shape([[0.3, -1.5], [1.28, -1.5], [1.28, -1.06], [1.02, -0.8], [0.3, -0.8]].map(p => new THREE.Vector2(p[0] * s, p[1]))), G = new THREE.ExtrudeGeometry(P, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 1 }); part(tip, G, OLIVE, 0, 0, -2.3, -0.08); for (const [px, py] of [[0.38, -0.86], [0.58, -0.86], [0.78, -0.86], [0.98, -0.86], [1.2, -1.1], [1.2, -1.3]]) part(tip, rod(0.016, 0.016, 0.02, 6), STEEL, s * px, py, -2.23, H);
      // launcher: frame round four tubes, bands, caps with a ring of bolts, cable
      const X = s * 1.42, Y = -0.62; for (let i = 0; i < 4; i++) { const tx = X + (i & 1 ? 0.125 : -0.125), ty = Y + (i >> 1 ? 0.125 : -0.125); tubes.push(new V3(tx, ty, -3.2)); part(tip, rod(0.1, 0.1, 1.72, 26), LIGHT, tx, ty, -2.3, H); part(tip, turned([[0, 0.05], [0.05, 0.05], [0.06, 0.035], [0.092, 0.03], [0.107, 0], [0.107, -0.05], [0, -0.05]], 26), STEEL, tx, ty, -1.43, H); part(tip, rod(0.028, 0.034, 0.05, 12), YELLOW, tx, ty, -1.375, H); for (let k = 0; k < 6; k++) { const a = k / 6 * 6.2832; part(tip, rod(0.007, 0.007, 0.014, 6), DARK, tx + Math.cos(a) * 0.077, ty + Math.sin(a) * 0.077, -1.395, H); } for (const z of [-1.62, -3.0]) part(tip, rod(0.1015, 0.1015, 0.035, 26), YELLOW, tx, ty, z, H); }
      for (const z of [-1.75, -2.75]) { for (const q of [-1, 1]) { part(tip, block(0.52, 0.035, 0.07, 0.006), OLIVE, X, Y + q * 0.247, z); part(tip, block(0.035, 0.52, 0.07, 0.006), OLIVE, X + q * 0.247, Y, z); } part(tip, block(0.46, 0.03, 0.06, 0.004), OLIVE, X, Y, z); } part(tip, block(0.62, 0.09, 0.16, 0.012), OLIVE, s * 1.0, Y - 0.27, -2.0);
      const wire = new THREE.CatmullRomCurve3([new V3(X - s * 0.1, Y - 0.1, -1.36), new V3(X - s * 0.26, Y - 0.24, -1.26), new V3(X - s * 0.45, Y - 0.27, -1.34), new V3(X - s * 0.62, Y - 0.16, -1.42)]); part(tip, new THREE.TubeGeometry(wire, 18, 0.014, 8), RUBBER, 0, 0, 0);
      // grip with trigger
      part(tip, rod(0.026, 0.03, 0.2, 16), RUBBER, s * 0.2, -0.66, -1.06, 0.25, 0, s * 0.12); part(tip, rod(0.03, 0.03, 0.025, 14), STEEL, s * 0.212, -0.555, -1.085, 0.25); part(tip, rod(0.012, 0.012, 0.012, 12), mat('red', { color: 0xa8261c, roughness: 0.5, metalness: 0 }), s * 0.212, -0.54, -1.088, 0.25); part(tip, block(0.012, 0.05, 0.02, 0.003), STEEL, s * 0.2, -0.63, -1.105, 0.4);
    }
    // cross beam, console with two dials and switches, yoke to the grips
    part(tip, block(1.5, 0.1, 0.16, 0.014), OLIVE, 0, -0.86, -1.9); part(tip, cut([[1.05, -0.95], [1.5, -0.95], [1.5, -0.7], [1.42, -0.68], [1.05, -0.8]], 0.44, 0.012), LIGHT, 0, 0, 0); part(tip, rod(0.018, 0.018, 0.46, 12), STEEL, 0, -0.77, -1.05, 0, 0, H);
    for (const x of [-0.13, 0.13]) { part(tip, new THREE.TorusGeometry(0.055, 0.008, 8, 24), STEEL, x, -0.735, -1.24, -1.26); part(tip, rod(0.052, 0.052, 0.006, 24), DARK, x, -0.737, -1.24, 0.31); part(tip, block(0.006, 0.004, 0.044, 0), YELLOW, x + 0.008, -0.731, -1.25, 0.31, 0.6); } for (const x of [-0.04, 0, 0.04]) { part(tip, rod(0.01, 0.01, 0.012, 8), STEEL, x, -0.74, -1.21, 0.31); part(tip, rod(0.004, 0.005, 0.03, 8), STEEL, x, -0.725, -1.215, 0.1); }
    for (const o of [foot, turn, tip]) { o.visible = false; scene.add(o); }
  }
  // Where the raiders drop: hangars, headquarters, tanks and parked jets of the base
  function targets() { const u = W.baseSite(base).units.filter(p => ['shelter', 'hq', 'tanks', 'parked'].includes(p.k)); return u.length ? u : [{ x: base.x, y: base.y, z: base.z, k: 'runway' }]; }
  function place(S) {
    q.setFromEuler(e.set(A.p, -A.h, 0)); S.p.x = A.x; S.p.y = A.y; S.p.z = A.z; S.v.x = S.v.y = S.v.z = 0; S.w.x = S.w.y = S.w.z = 0; S.q.x = q.x; S.q.y = q.y; S.q.z = q.z; S.q.w = q.w;
    S.hdg = ((A.h * 180 / Math.PI) % 360 + 360) % 360; S.pitch = A.p * 180 / Math.PI; S.bank = 0; S.eng = S.thr = S.rpm = S.ias = S.tas = S.vs = 0; S.g = 1; S.dim = S.out = 0; S.onGround = true; S.agl = 0; S.alt = A.y;
  }
  const A = FS.antiair = {
    on: false, over: false, h: 0, p: 0.12, x: 0, y: 0, z: 0, hp: 100, wave: 0, get best() { return best; }, get next() { return gap; }, get base() { return base; },
    create(o) { W = o.world; scene = o.scene; },
    // a: the friendly base. states: the plane states of main.js that stand for the gun from now on
    begin(a, states, arcade) {
      if (!tip) build(); base = a; goals = targets(); let v = 0; for (const u of goals) v += (u.x - a.x) * a.rx + (u.z - a.z) * a.rz; const s = v > 0 ? -1 : 1, off = s * (a.W / 2 + 34);        // on the empty side of the runway, the base in view behind it
      A.x = a.x + a.rx * off; A.z = a.z + a.rz * off; W.ground(A.x, A.z, g); A.y = g.h + EYE; A.h = Math.atan2(-a.rx * s, a.rz * s); A.p = 0.14; A.hp = 100; A.wave = 0; A.over = false; A.on = true; gap = 4; kick = killsAt = sent = 0;
      for (const S of states) place(S); FS.combat.use(null, { at: i => tubes[i % tubes.length] }, tip, true);
      FS.combat.reset({ kind: 'jet', arcade, plan: PLAN, armed: true, quiet: true, fight: true }); FS.combat.struck = p => A.struck(p); A.show();
    },
    end() { if (!A.on) return; A.on = false; FS.combat.struck = null; for (const o of [foot, turn, tip]) o.visible = false; },
    struck(p) { if (A.over) return; const near = goals.reduce((d, u) => Math.min(d, Math.hypot(u.x - p.x, u.z - p.z)), 1e9); if (near < 90) A.hp = Math.max(0, A.hp - (near < 30 ? 9 : 5)); },
    aim(dx, dy) { A.h += dx; A.p = clamp(A.p - dy, -0.12, 1.5); },
    show() {
      const x = A.x - FS.origin.x, z = A.z - FS.origin.z; foot.position.set(x, A.y - EYE, z); turn.position.set(x, A.y, z); turn.rotation.set(0, -A.h, 0); q.setFromEuler(e.set(A.p, -A.h, 0)); tip.quaternion.copy(q); slide.position.z = kick * 0.2; tip.position.set(0, 0, kick * 0.018).applyQuaternion(q); tip.position.x += x; tip.position.y += A.y; tip.position.z += z; for (const o of [foot, turn, tip]) o.visible = true;
    },
    // One picture further. Returns a message [title, text] or null
    update(dt, states, firing) {
      for (const S of states) place(S); kick = firing ? 0.4 + Math.random() * 0.6 : kick * Math.exp(-dt * 14); A.show(); if (A.over) return null; const C = FS.combat;
      if (A.hp <= 0) { A.over = true; if (A.wave > best) { best = A.wave; try { localStorage.setItem(KEY, String(best)); } catch (x) { /* private mode */ } } C.sendHome(); return ['The base is lost', `Wave ${A.wave}, ${C.kills} shot down. Best: wave ${best}. Press R to try again`]; }
      if (sent && !C.foes) { const got = C.kills - killsAt; sent = 0; gap = 6; A.hp = Math.min(100, A.hp + 6); C.restock(); if (A.wave > best) { best = A.wave; try { localStorage.setItem(KEY, String(best)); } catch (x) { /* private mode */ } } return [`Wave ${A.wave} is over`, `${got} shot down. The gun is loaded again`]; }
      if (!sent && (gap -= dt) <= 0) {
        A.wave++; killsAt = C.kills; sent = Math.min(6, 1 + Math.ceil(A.wave * 0.7)); const from = Math.random() * 6.283, w = A.wave;
        for (let i = 0; i < sent; i++) { const a = from + (w > 3 ? (Math.random() - 0.5) * 2.6 : (i - sent / 2) * 0.12), u = goals[Math.floor(Math.random() * goals.length)], d = 6300 + i * 420; C.raider(i, { x: base.x + Math.cos(a) * d, z: base.z + Math.sin(a) * d, y: base.y + 380 + Math.random() * 420 }, u, { runs: w > 4 ? 2 : 1, bombs: w > 6 ? 3 : 2, speed: 185 + Math.min(90, w * 9) }); }
        const deg = (from * 180 / Math.PI + 90 + 360) % 360; return [`Wave ${A.wave}`, `${sent} jet${sent > 1 ? 's' : ''} from the ${['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][Math.round(deg / 45) % 8]}`];
      }
      return null;
    },
  };
})();
