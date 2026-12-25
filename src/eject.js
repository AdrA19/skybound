// The pilot outside the plane: seat rocket, free fall, parachute, landing. World coordinates.
(function () {
  'use strict';
  const G = 9.81;
  let scene, world, man, seat, chute, lid = null;
  const up = new THREE.Vector3(), a1 = new THREE.Vector3(), gnd = { h: 0, nx: 0, ny: 1, nz: 0, water: false };
  const E = {
    on: false, down: false, p: new THREE.Vector3(), v: new THREE.Vector3(), t: 0, open: 0, h: 0, jet: false, said: 0, smoke: 0,
    create(s, w) { scene = s; world = w; },
    // S: the plane's state, eye: the pilot's place in it, plane: may own a canopy that flies off
    start(S, plane, jet) {
      build();
      const q = new THREE.Quaternion(S.q.x, S.q.y, S.q.z, S.q.w); up.set(0, 1, 0).applyQuaternion(q);
      E.p.copy(plane.eye).applyQuaternion(q).add(S.p); E.v.set(S.v.x, S.v.y, S.v.z).addScaledVector(up, jet ? 9 : 5); if (!jet) E.v.addScaledVector(a1.set(-1, 0, 0).applyQuaternion(q), 4);
      E.on = true; E.down = false; E.t = 0; E.open = 0; E.jet = jet; E.said = 0; E.smoke = 0; E.h = Math.atan2(S.v.x, -S.v.z);
      man.visible = true; seat.visible = jet; chute.visible = false; man.quaternion.copy(q);
      const top = plane.canopy || jet && plane.lid; if (top) { lid = { m: new THREE.Mesh(top.geometry, top.material), p: new THREE.Vector3(S.p.x, S.p.y, S.p.z), v: E.v.clone().addScaledVector(up, 9), t: 0 }; lid.m.quaternion.copy(q); scene.add(lid.m); }
    },
    stop() { E.on = false; if (man) man.visible = chute.visible = false; if (lid) { scene.remove(lid.m); lid = null; } },
    // turn, slide -1..1 steer the parachute. Returns what happened once: 'chute', 'land', 'water', 'fell'
    update(dt, turn, slide, puff) {
      if (!E.on) return null; let news = null;
      if (dt > 0 && !E.down) {
        E.t += dt; world.ground(E.p.x, E.p.z, gnd);
        const speed = E.v.length();
        if (E.jet && E.t < 0.45) { E.v.addScaledVector(up, 120 * dt); if ((E.smoke -= dt) <= 0) { E.smoke = 0.02; puff(E.p.x, E.p.y - 1, E.p.z, -up.x * 30 + E.v.x, -up.y * 30 + E.v.y, -up.z * 30 + E.v.z, 0.12, 0.9, 0.6, 9, 6.5, 3.2, 1); puff(E.p.x, E.p.y - 1, E.p.z, E.v.x * 0.3, E.v.y * 0.3, E.v.z * 0.3, 1.8, 1.2, 4, 0.85, 0.85, 0.85, 0.5); } }
        // Seats and parachutes open by themselves: soon when low, after a longer fall when high
        const wait = E.jet ? 1.5 : 2.2; if (E.t > wait && (E.p.y - gnd.h < 3500 || E.t > 12) && speed < 190) { if (!E.said) { E.said = 1; news = 'chute'; } E.open = Math.min(1, E.open + dt / 1.6); }
        const sink = 60 + (6 - 60) * E.open * E.open, drag = G * speed / (sink * sink) + 0.002 * speed * (1 - E.open);           // falls at 60 m/s, under the canopy at 6
        E.v.multiplyScalar(1 / (1 + drag * dt)); E.v.y -= G * dt;
        if (E.open > 0.5) { E.h += turn * 0.8 * dt; const f = 4 + 2.5 * slide; E.v.x += (Math.sin(E.h) * f - E.v.x) * dt * 0.8; E.v.z += (-Math.cos(E.h) * f - E.v.z) * dt * 0.8; }
        E.p.addScaledVector(E.v, dt); world.ground(E.p.x, E.p.z, gnd);
        if (E.p.y < gnd.h + 1) { E.p.y = gnd.h + (gnd.water ? 0.3 : 0.95); E.down = true; news = E.open > 0.75 || -E.v.y < 9 ? gnd.water ? 'water' : 'land' : 'fell'; E.v.set(0, 0, 0); }
        const k = 1 - Math.exp(-dt * (E.open > 0.2 ? 4 : 0.6)), t = E.t; qa.setFromEuler(eu.set(E.open > 0.2 ? 0.12 * Math.sin(t * 1.3) : 0.9 * Math.sin(t * 2.1), -E.h, E.open > 0.2 ? 0.1 * Math.sin(t * 1.7) : 0.7 * Math.sin(t * 1.6), 'YXZ')); man.quaternion.slerp(qa, k);
        if (E.t > 1.4) seat.visible = false;
      }
      if (E.down) { E.open = Math.max(0, E.open - dt * 0.35); if (E.open === 0) chute.visible = false; }
      man.position.set(E.p.x - FS.origin.x, E.p.y, E.p.z - FS.origin.z);
      if (E.open > 0.02) {                                       // a thin streamer first, then it fills
        chute.visible = true; chute.position.copy(man.position); chute.quaternion.copy(man.quaternion);
        const w = 0.12 + 0.88 * Math.pow(E.open, 2.2), tall = E.down ? E.open : 0.6 + 0.4 * E.open; chute.scale.set(w, Math.max(0.05, tall), w);
      }
      if (lid) {
        lid.t += dt; lid.v.multiplyScalar(1 / (1 + 0.012 * lid.v.length() * dt)); lid.v.y -= G * dt; lid.p.addScaledVector(lid.v, dt); lid.m.rotateX(5 * dt); lid.m.rotateZ(2 * dt);
        lid.m.position.set(lid.p.x - FS.origin.x, lid.p.y, lid.p.z - FS.origin.z); world.ground(lid.p.x, lid.p.z, gnd); if (lid.p.y < gnd.h || lid.t > 20) { scene.remove(lid.m); lid = null; }
      }
      return news;
    },
  };
  const qa = new THREE.Quaternion(), eu = new THREE.Euler();

  function build() {
    if (man) return;
    const mat = FS.sky.patchLit(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { key: 'pilot' }), Mesher = FS.surfaces.Mesher;
    const mesh = f => { const g = new Mesher(); f(g); const m = new THREE.Mesh(g.build(), mat); m.castShadow = true; m.frustumCulled = false; return m; };
    man = new THREE.Group();
    man.add(mesh(g => {
      g.color('#4B5542').rod([0, -0.1, 0], [0, 0.42, 0], 0.17, 0.2, 10);                                       // body, straps, limbs, helmet
      g.color('#8A6A2C').box(-0.2, 0.05, -0.2, -0.1, 0.45, -0.15).box(0.1, 0.05, -0.2, 0.2, 0.45, -0.15);
      for (const s of [-1, 1]) {
        g.color('#4B5542').rod([s * 0.22, 0.38, 0], [s * 0.34, 0.62, -0.1], 0.065, 0.06, 8).rod([s * 0.34, 0.62, -0.1], [s * 0.26, 0.9, -0.05], 0.06, 0.045, 8).rod([s * 0.1, -0.1, 0], [s * 0.14, -0.48, -0.16], 0.095, 0.075, 8).rod([s * 0.14, -0.48, -0.16], [s * 0.14, -0.86, 0.02], 0.075, 0.055, 8);
        g.color('#1B1D1E').box(s * 0.14 - 0.05, -0.95, -0.17, s * 0.14 + 0.05, -0.84, 0.07);
      }
      g.color('#E4E4DE').ball([0, 0.62, 0], 0.14, 0.15, 0.16, 14, 9); g.color('#15181A').ball([0, 0.6, -0.06], 0.115, 0.085, 0.12, 12, 7);
    }));
    seat = mesh(g => { g.color('#2A2D2F').box(-0.26, -0.35, 0.12, 0.26, 0.85, 0.34).box(-0.26, -0.35, -0.3, 0.26, -0.18, 0.2); g.color('#C2A02E').rod([-0.12, -0.12, -0.3], [0.12, -0.12, -0.3], 0.02, 0.02, 6); });
    man.add(seat);
    chute = mesh(g => {
      const n = 24, R = [[0.35, 8.9], [1.5, 8.7], [2.7, 8.1], [3.5, 7.2], [3.9, 6.2], [3.75, 5.5]], cols = ['#D9682A', '#EDEAE0'].map(FS.surfaces.lin);
      const pt = (i, j) => { const t = i / n * Math.PI * 2, [r, y] = R[j], b = 1 + (i % 2 ? 0 : 0.035); return [Math.cos(t) * r * b, y, Math.sin(t) * r * b]; };
      for (let j = 0; j < R.length - 1; j++) for (let i = 0; i < n; i++) { g.k = cols[(i >> 1) % 2]; const q = [pt(i, j), pt(i, j + 1), pt(i + 1, j + 1), pt(i + 1, j)]; g.poly([q[0], q[2], q[1]]); g.poly([q[0], q[3], q[2]]); }
      g.color('#DAD8CF'); for (let i = 0; i < n; i += 2) { const p = pt(i, R.length - 1); g.rod([p[0] > 0 ? 0.24 : -0.24, 0.9, 0], p, 0.012, 0.012, 3); }
    });
    scene.add(man, chute); man.visible = chute.visible = false;
  }
  FS.eject = E;
})();
