// Anti-air: you sit at a twin 35 mm gun with missiles beside the runway of a friendly base, and jets come in waves to bomb it.
// The gun is the "plane" of combat.js (its state stands still, its attitude is the aim), so shells, lock, radar and damage are the usual ones.
// combat.js flies the raiders (how = 'raid', see raid()) and tells about every bomb that lands (combat.struck)
(function () {
  'use strict';
  const V3 = THREE.Vector3, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), EYE = 3.6, KEY = 'flight-sim-antiair';
  // Not a real mount: a twin 35 mm cannon (speed and rate about those of the Oerlikon family) with eight short-range missiles
  const SHOT = { mm: 35, v: 1175, drag: 0.28, hit: 1.5, w: 0.11, tr: 1 }, BARRELS = [[-0.8, -0.72, -4.3], [0.8, -0.72, -4.3]];
  const PLAN = { role: 'Anti-air gun', gun: FS.arms.gun('Twin 35 mm', [['m61', 700, 18, BARRELS]], { cool: 7 }), load: [['heat', 8, 'Stinger missile']], flares: 0, turret: true };
  Object.assign(PLAN.gun.parts[0], SHOT, { spin: 0 });
  let W = null, scene = null, base = null, foot = null, turn = null, tip = null, tubes = [], goals = [], gap = 0, kick = 0, killsAt = 0, sent = 0;
  const q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), g = { h: 0, nx: 0, ny: 1, nz: 0, water: false };
  let best = 0; try { best = Math.max(0, Math.floor(+localStorage.getItem(KEY)) || 0); } catch (x) { /* private mode */ }

  function build() {
    const mat = c => new THREE.MeshLambertMaterial({ color: c }), OLIVE = mat(0x59643f), DARK = mat(0x24292a), LIGHT = mat(0x4a5237), part = (to, geo, m, x, y, z, rx) => { const o = new THREE.Mesh(geo, FS.sky.patchLit ? FS.sky.patchLit(m.clone(), { key: 'flakseat' }) : m); o.position.set(x, y, z); if (rx) o.rotation.x = rx; to.add(o); return o; };
    const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), rod = (a, b, l, n) => new THREE.CylinderGeometry(a, b, l, n || 14);
    foot = new THREE.Group(); turn = new THREE.Group(); tip = new THREE.Group();
    part(foot, rod(2.6, 2.9, 1.5, 8), LIGHT, 0, 0.75, 0); part(foot, rod(1.5, 1.7, 0.4, 16), DARK, 0, 1.7, 0); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.785, o = part(foot, box(3, 0.3, 0.6), OLIVE, Math.cos(a) * 3.2, 0.25, Math.sin(a) * 3.2); o.rotation.y = -a; }
    for (const s of [-1, 1]) { part(turn, box(0.22, 1.7, 1.3), OLIVE, s * 1.45, -0.95, 0.15); part(turn, box(0.5, 0.7, 1), LIGHT, s * 1.75, -1.3, 0.2); }
    // barrels with their cradles and flash hiders, both sides of the view; missile tubes outside
    for (const [x, y] of BARRELS) { part(tip, box(0.22, 0.26, 1.1), OLIVE, x, y, -1.5); part(tip, rod(0.075, 0.055, 2.3), DARK, x, y, -3.1, Math.PI / 2); part(tip, rod(0.095, 0.095, 0.32), DARK, x, y, -4.2, Math.PI / 2); part(tip, rod(0.1, 0.1, 0.5), LIGHT, x, y, -2.25, Math.PI / 2); part(tip, box(0.14, 0.1, 0.6), LIGHT, x, y + 0.17, -1.55); }
    part(tip, box(1.5, 0.12, 0.3), LIGHT, 0, -0.84, -1.5);
    tubes = []; for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const x = s * (1.5 + (i & 1) * 0.24), y = -0.8 + (i >> 1) * 0.24; tubes.push(new V3(x, y, -2.7)); part(tip, rod(0.1, 0.1, 1.5, 10), OLIVE, x, y, -1.95, Math.PI / 2); part(tip, rod(0.105, 0.105, 0.08, 10), LIGHT, x, y, -2.66, Math.PI / 2); }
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
      const x = A.x - FS.origin.x, z = A.z - FS.origin.z; foot.position.set(x, A.y - EYE, z); turn.position.set(x, A.y, z); turn.rotation.set(0, -A.h, 0); q.setFromEuler(e.set(A.p, -A.h, 0)); tip.quaternion.copy(q); tip.position.set(0, 0, kick * 0.07).applyQuaternion(q); tip.position.x += x; tip.position.y += A.y; tip.position.z += z; for (const o of [foot, turn, tip]) o.visible = true;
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
