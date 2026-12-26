// The mission library. A mission is data: a plane, a start, and a list of steps. Places are worked out from the world, so every
// mission exists in every world. Each step type is one entry in DO: begin() sets it up, check() returns true when it is done.
(function () {
  'use strict';
  const KT = 1.943844, RAD = Math.PI / 180, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), wrap = d => ((d + 540) % 360 + 360) % 360 - 180;
  const V3 = THREE.Vector3;

  // steps: [type, options]. par: [gold, silver] seconds, or sink: [gold, silver] m/s of the last landing
  const LIST = [
    // ---- training
    { id: 't-first', cat: 'Training', name: 'First flight', plane: 'prop', at: 'runway', hour: 10, sink: [0.9, 1.8], text: 'Take off, climb, fly one full circle and land where you started. No clock, no enemies.', steps: [['takeoff'], ['climb', { up: 370 }], ['circle'], ['land', { home: true }]] },
    { id: 't-land', cat: 'Training', name: 'Landing practice', plane: 'prop', at: 'final', hour: 16.5, sink: [0.7, 1.5], text: 'You are three kilometres out and lined up. Keep two red and two white lights beside the runway and touch down gently.', steps: [['land', { home: true }]] },
    { id: 't-stall', cat: 'Training', name: 'Stall and recover', plane: 'prop', at: 'air', hour: 12, par: [60, 100], text: 'Pull the power back and hold the nose up until the wing lets go. Then push, add power and fly on.', steps: [['stall'], ['speed', { kt: 85 }], ['stall'], ['speed', { kt: 85 }]] },
    { id: 't-aero', cat: 'Training', name: 'Loop and roll', plane: 'sport', at: 'air', hour: 11, par: [45, 90], text: 'Learn to fly upside down in the sport plane: a full loop, then two rolls.', steps: [['loop'], ['roll', { n: 2 }]] },
    { id: 't-jet', cat: 'Training', name: 'Into the jet', plane: 'f16', at: 'runway', hour: 9, sink: [1.2, 2.2], text: 'Your first F-16 flight. Take off, gear up, climb hard, turn at high g without blacking out, and bring it home.', steps: [['takeoff'], ['climb', { up: 2400 }], ['pull', { g: 6 }], ['land', { home: true }]] },
    { id: 't-gun', cat: 'Training', name: 'Gunnery', plane: 'f16', at: 'air', hour: 14, armed: true, missiles: 0, par: [60, 120], text: 'One enemy and no missiles. Put the cross on the circle in front of the target and fire. Watch which part comes off.', steps: [['kill', { n: 1 }]] },
    { id: 't-missile', cat: 'Training', name: 'Missile school', plane: 'f15', at: 'air', hour: 15, armed: true, par: [70, 130], text: 'Keep the target near your nose until it says LOCKED, then launch. Two targets.', steps: [['kill', { n: 1 }], ['kill', { n: 1 }]] },
    // ---- small planes
    { id: 's-mail', cat: 'Small planes', name: 'Air mail', plane: 'prop', at: 'runway', hour: 8, par: [420, 620], text: 'Carry the mail to the next airfield. The post office is waiting.', steps: [['takeoff'], ['land', { far: 1 }]] },
    { id: 's-tour', cat: 'Small planes', name: 'Three airfields', plane: 'twin', at: 'runway', hour: 13, par: [900, 1300], text: 'Land at three different airfields in one go. Plan your turns on the map.', steps: [['takeoff'], ['land', { far: 1 }], ['land', { far: 2 }], ['land', { far: 3 }]] },
    { id: 's-valley', cat: 'Small planes', name: 'Below the treetops', plane: 'sport', at: 'air', hour: 17, par: [150, 210], text: 'Stay below 120 metres above the ground for eight kilometres. Climb higher and that stretch does not count.', steps: [['low', { up: 120, km: 8 }]] },
    { id: 's-night', cat: 'Small planes', name: 'Night mail', plane: 'prop', at: 'final', hour: 22, sink: [0.8, 1.7], text: 'The runway is a row of lights in the dark. Trust them and your instruments.', steps: [['land', { home: true }]] },
    { id: 's-engine', cat: 'Small planes', name: 'One engine left', plane: 'twin', at: 'runway', hour: 9, sink: [1.2, 2.2], text: 'Shortly after takeoff one engine quits. Keep it straight, turn gently and come back.', steps: [['takeoff'], ['climb', { up: 150 }], ['engine', { i: 0 }], ['land', { home: true }]] },
    { id: 's-dead', cat: 'Small planes', name: 'Silent propeller', plane: 'prop', at: 'air', hour: 15, sink: [1.2, 2.3], text: 'The engine has stopped 600 metres up. You have one try: glide to the runway.', steps: [['engine', { i: 0 }], ['land', { any: true }]], near: 2600 },
    // ---- warbirds
    { id: 'w-first', cat: 'Warbirds', name: 'Tail wheel school', plane: 'spitfire', at: 'runway', hour: 10, sink: [1.0, 2.0], text: 'The nose is so high that you cannot see the runway. Give power slowly, steer with small steps, let the tail rise, and bring it back.', steps: [['takeoff'], ['climb', { up: 900 }], ['land', { home: true }]] },
    { id: 'w-duel', cat: 'Warbirds', name: 'Over the coast', plane: 'spitfire', at: 'air', hour: 15, armed: true, par: [90, 180], text: 'One against one, guns only. Turn inside, aim ahead, short bursts.', steps: [['kill', { n: 1 }]] },
    { id: 'w-escort', cat: 'Warbirds', name: 'Three waves', plane: 'mustang', at: 'air', hour: 12, armed: true, par: [240, 420], text: 'They keep coming. Stay fast, never turn more than you must.', steps: [['kill', { n: 1 }], ['kill', { n: 1 }], ['kill', { n: 2 }]] },
    { id: 'w-twin', cat: 'Warbirds', name: 'Fork-tailed devil', plane: 'lightning', at: 'air', hour: 8, par: [80, 115], text: 'Ten rings in the P-38, close to the ground.', steps: [['rings', { n: 10, gap: 800, r: 38, wild: 34, up: 70 }]] },
    // ---- airliners
    { id: 'a-hop', cat: 'Airliners', name: 'Short hop', plane: 'a320', at: 'runway', hour: 10, sink: [1.0, 1.9], text: 'A full A320 flight: take off, climb to 1,500 metres, pass the waypoint and land at the next long runway.', steps: [['takeoff'], ['climb', { up: 1500 }], ['reach', { km: 9, turn: 20, up: 1500 }], ['land', { far: 1, long: true }]] },
    { id: 'a-heavy', cat: 'Airliners', name: 'Heavy arrival', plane: 'b747', at: 'final', hour: 18, sink: [1.0, 2.0], text: 'Put 280 tonnes of Boeing 747 on the runway. Close the throttle over the threshold, then hold {ShiftLeft} for reverse thrust and brake.', steps: [['land', { home: true }]] },
    { id: 'a-night', cat: 'Airliners', name: 'Red-eye', plane: 'a320', at: 'final', hour: 23, sink: [1.0, 1.9], text: 'The last flight of the day. Two white and two red lights mean you are on the right path.', steps: [['land', { home: true }]] },
    { id: 'a-bird', cat: 'Airliners', name: 'Bird strike', plane: 'a320', at: 'runway', hour: 7, sink: [1.3, 2.4], text: 'Birds stop an engine right after takeoff. Fly the circuit on the other one.', steps: [['takeoff'], ['climb', { up: 210 }], ['engine', { i: 1 }], ['land', { home: true, long: true }]] },
    { id: 'a-glide', cat: 'Airliners', name: 'No engines', plane: 'a320', at: 'air', hour: 14, sink: [1.6, 2.8], text: 'Both engines are gone at 2,700 metres. An A320 glides 18 metres for every metre it sinks. Make them count.', steps: [['engine', { i: 0 }], ['engine', { i: 1 }], ['land', { any: true, long: true }]], near: 9000, up: 1300 },
    { id: 'a-time', cat: 'Airliners', name: 'On schedule', plane: 'b747', at: 'runway', hour: 12, par: [600, 840], text: 'The passengers have a connection. Reach both waypoints and land, quickly but in one piece.', steps: [['takeoff'], ['reach', { km: 14, turn: 30, up: 1200 }], ['reach', { km: 12, turn: 70, up: 1200 }], ['land', { any: true, long: true }]] },
    // ---- fighters
    { id: 'f-scramble', cat: 'Fighters', name: 'Scramble', plane: 'f15', at: 'runway', hour: 6.5, armed: true, par: [150, 240], text: 'An intruder is on the way to your airfield. Get airborne and stop it.', steps: [['takeoff'], ['kill', { n: 1 }]] },
    { id: 'f-duel', cat: 'Fighters', name: 'Guns only', plane: 'typhoon', at: 'air', hour: 16, armed: true, missiles: 0, par: [70, 140], text: 'Two pilots, no missiles. Who turns better wins.', steps: [['kill', { n: 1 }], ['kill', { n: 1 }]] },
    { id: 'f-many', cat: 'Fighters', name: 'Two against one', plane: 'f22', at: 'air', hour: 13, armed: true, par: [110, 200], text: 'Two at once. Use your missiles early and never fly straight.', steps: [['kill', { n: 2 }]] },
    { id: 'f-storm', cat: 'Fighters', name: 'Missile weather', plane: 'f16', at: 'air', hour: 17, armed: true, missiles: 0, text: 'No missiles of your own and two hunters behind you. Stay alive for ninety seconds: turn across the missiles, drop flares, use the ground.', steps: [['survive', { s: 90, n: 2 }]] },
    { id: 'f-low', cat: 'Fighters', name: 'Under the radar', plane: 'f16', at: 'air', hour: 7.5, par: [95, 130], text: 'Twelve kilometres below 150 metres, as fast as you dare.', steps: [['low', { up: 150, km: 12 }]] },
    { id: 'f-mach', cat: 'Fighters', name: 'Twice the speed of sound', plane: 'f15', at: 'runway', hour: 11, par: [260, 380], text: 'Climb above 10,000 metres, where the air is thin, and take the F-15 to Mach 2.', steps: [['takeoff'], ['climb', { up: 10000 }], ['mach', { m: 2 }]] },
    { id: 'f-cobra', cat: 'Fighters', name: 'The cobra', plane: 'su27', at: 'air', hour: 16, par: [45, 90], text: 'Hold {KeyU}. The nose shoots past vertical and the plane stands on its tail in mid-air. Do it three times.', steps: [['cobra', { n: 3 }]] },
    { id: 'f-limp', cat: 'Fighters', name: 'Coming home in pieces', plane: 'f15', at: 'air', hour: 18.2, sink: [1.6, 3], broken: [[3.9, 0.1, 1.2, 1.6], [4.2, 0.1, 3, 1.6], [4.6, 0.1, 2.2, 1.5]], text: 'Half of your right wing stayed over enemy land. The plane still flies, if you are gentle. Bring it back.', steps: [['land', { any: true }]], near: 9000 },
    // ---- ground attack. flak: anti-air shoots in this mission even if the menu switch is off
    { id: 'g-guns', cat: 'Ground attack', name: 'Silence the guns', plane: 'f16', at: 'air', hour: 15, armed: true, flak: true, par: [110, 190], text: 'A gun battery covers the way ahead. Come in fast, never fly straight through its fire, and destroy every gun. Missiles lock on targets near your nose.', steps: [['strike', { site: 'aaa', km: 11, need: 'gun', what: 'guns' }]] },
    { id: 'g-radar', cat: 'Ground attack', name: 'Radar hunt', plane: 'f16', at: 'air', hour: 8, armed: true, flak: true, par: [130, 230], text: 'A long-range missile site watches this sky. It cannot see you below 120 metres or behind a hill. Go in low, pop up close to it and destroy the radar: without it the launchers are blind.', steps: [['strike', { site: 'long', km: 15, need: 'radar', what: 'radar' }]] },
    { id: 'g-column', cat: 'Ground attack', name: 'The road north', plane: 'a10', at: 'air', hour: 11, armed: true, flak: true, par: [170, 280], text: 'Eight vehicles on a country road, and an A-10 built around its gun. Short bursts, or the gun gets too hot. Stop at least six.', steps: [['strike', { site: 'column', km: 7, n: 6, what: 'vehicles' }]] },
    { id: 'g-run', cat: 'Ground attack', name: 'Through the fire', plane: 'typhoon', at: 'air', hour: 17, armed: true, flak: true, missiles: 0, text: 'Guns and short-range missiles stand on both sides of your way. No missiles of your own: stay low, drop flares, turn across what they send up, and reach the far end.', steps: [['gauntlet', { km: 17, up: 150, sites: [['aaa', 6.5], ['short', 10], ['aaa', 13.5]] }]] },
    { id: 'g-fuel', cat: 'Ground attack', name: 'Fuel for the fire', plane: 'fa18', at: 'air', hour: 18, armed: true, flak: true, par: [130, 220], text: 'An army base with four fuel tanks and guns around it. You carry four bombs: choose them with {Tab}, fly over at 900 metres and drop when the circle touches a tank. Burn the fuel, then get out alive: fly ten kilometres away.', steps: [['strike', { site: 'base', km: 12, need: 'fuel', what: 'fuel tanks' }], ['reach', { km: 10, turn: 60, up: 900 }]] },
    // ---- challenges
    { id: 'c-rings', cat: 'Challenges', name: 'Ring race', plane: 'sport', at: 'air', hour: 10, par: [75, 105], text: 'Twelve rings, one clock.', steps: [['rings', { n: 12, gap: 420, r: 26, wild: 38, up: 60 }]] },
    { id: 'c-jet', cat: 'Challenges', name: 'Jet slalom', plane: 'f16', at: 'air', hour: 12, par: [62, 85], text: 'Fourteen rings at fighter speed. Mind the g.', steps: [['rings', { n: 14, gap: 1300, r: 55, wild: 42, up: 220 }]] },
    { id: 'c-big', cat: 'Challenges', name: 'Elephant ballet', plane: 'b747', at: 'air', hour: 17, par: [190, 260], text: 'Who says a 747 cannot fly through rings?', steps: [['rings', { n: 7, gap: 3200, r: 130, wild: 20, up: 130 }]] },
    { id: 'c-sonic', cat: 'Challenges', name: 'Supersonic lunch', plane: 'concorde', at: 'runway', hour: 12, par: [420, 600], text: 'Take Concorde through 11,000 metres and past Mach 1.7.', steps: [['takeoff'], ['climb', { up: 11000 }], ['mach', { m: 1.7 }]] },
    { id: 'c-three', cat: 'Challenges', name: 'Mach 3', plane: 'sr71', at: 'air', hour: 18, par: [540, 720], text: 'The SR-71 needs height before it needs power. In thick air its engines choke. Climb to 21,000 metres, then let it run to Mach 2.8.', steps: [['climb', { up: 21000 }], ['mach', { m: 2.8 }]] },
    { id: 'c-show', cat: 'Challenges', name: 'Air show', plane: 'typhoon', at: 'air', hour: 15, par: [60, 100], text: 'Two loops, four rolls and a pass below 90 metres. The crowd is watching.', steps: [['loop'], ['roll', { n: 4 }], ['loop'], ['low', { up: 90, km: 2 }]] },
    { id: 'g-night', cat: 'Ground attack', name: 'Nighthawk', plane: 'f117', at: 'air', hour: 23, armed: true, flak: true, par: [170, 280], text: 'A radar site guards this valley and it cannot see you: the F-117 was built for this night. Two guided bombs, no gun. Climb, lock the radar, wait for RELEASE, go home.', steps: [['strike', { site: 'long', km: 20, need: 'radar', what: 'radar' }], ['reach', { km: 10, turn: 90, up: 2400 }]] },
    { id: 'g-photo', cat: 'Ground attack', name: 'Photo run', plane: 'sr71', at: 'air', hour: 12, armed: true, flak: true, par: [260, 380], text: 'No weapons, only cameras. Fly high and fast past two missile sites to the waypoint. When a missile comes, press {KeyX} to jam it and do not slow down.', steps: [['climb', { up: 8000 }], ['gauntlet', { km: 60, high: true, sites: [['long', 28], ['long', 44]] }]] },
    { id: 'c-waves', cat: 'Challenges', name: 'Last one standing', plane: 'f22', at: 'air', hour: 16, armed: true, text: 'Wave after wave. Shoot down six and you have earned a rest.', steps: [['kill', { n: 1 }], ['kill', { n: 2 }], ['kill', { n: 3 }]] },
  ];

  let o = null, M = null, now = null, step = 0, time = 0, state = 'off', start = { x: 0, z: 0, y: 0, h: 0 }, home = null, lastLanding = 0, sink = 0, used = [], damaged = 1;
  const ringPool = [];
  const near = [];
  const rand = k => FS.C.hash2f(FS.C.hashStr(M.id) & 0xffff, k, o.world.seed);

  // Airports by distance from the start: long = enough for an airliner; far = the how-many-th, never one already used
  function port(q) {
    if (q.at) return q.at; if (q.home) return home;
    o.world.airportsNear(start.x, start.z, 38000, near);
    const ok = near.filter(a => (!q.long || a.paved && a.L >= 1500) && (q.any || a.id !== home.id) && !used.includes(a.id));
    const a = ok[0] || home; used.push(a.id); return a;
  }
  const goals = s => s.need ? s.q.units.filter(u => u.k === s.need) : s.q.units;
  function look(s, S) { s.ask = FS.ground.ask(s.site, S.p.x, S.p.z, S.hdg * RAD + s.tries * 0.9, s.km * 1000, M.id + s.tries); }
  const DO = {
    takeoff: { text: () => 'Take off', check: S => !S.onGround && S.agl > S.spec.GEAR_H + 25 },
    climb: { text: s => `Climb to ${s.up.toLocaleString('en')} m`, begin(s, S) { s.y = Math.max(0, S.p.y - S.agl) + s.up; }, check: (S, s) => S.p.y >= s.y },
    circle: { text: s => `Fly a full circle: ${Math.min(360, Math.round(Math.abs(s.sum || 0)))} of 360°`, begin(s, S) { s.sum = 0; s.h = S.hdg; }, check(S, s) { s.sum += wrap(S.hdg - s.h); s.h = S.hdg; return Math.abs(s.sum) >= 355; } },
    speed: { text: s => `Reach ${s.kt} knots`, check: (S, s) => S.ias * KT >= s.kt && S.stall < 0.1 },
    mach: { text: s => `Reach Mach ${s.m}`, check: (S, s) => S.mach >= s.m },
    pull: { text: s => `Turn with ${s.g} g for two seconds`, begin(s) { s.t = 0; }, check(S, s, dt) { s.t = S.g >= s.g - 0.3 ? s.t + dt : 0; return s.t >= 2; } },
    stall: { text: () => 'Stall the wing', check: S => S.stall > 0.75 && !S.onGround },
    // the turn rates of the body, added up
    loop: { text: s => `Loop: ${clamp(Math.round((s.sum || 0) / 3.6), 0, 100)} %`, begin(s) { s.sum = 0; }, check(S, s, dt) { s.sum = clamp(s.sum + (S.w.x > 0.12 ? S.w.x * dt / RAD : -25 * dt), 0, 400); if (s.sum > 90 && Math.abs(S.w.z) > 1.2) s.sum -= 60 * dt; return s.sum >= 345 && Math.abs(S.bank) < 60; } },
    roll: { text: s => `Roll: ${Math.min(s.n, Math.floor(Math.abs(s.sum || 0) / 350))} of ${s.n}`, begin(s) { s.sum = 0; }, check(S, s, dt) { const d = -S.w.z * dt / RAD; if (s.sum * d < 0 || Math.abs(S.w.z) < 0.25) s.sum *= Math.exp(-dt * 0.8); s.sum += d; return Math.abs(s.sum) >= 350 * s.n; } },
    cobra: { text: s => `Cobra: ${s.k || 0} of ${s.n}`, begin(s) { s.k = 0; s.up = false; }, check(S, s) { if (S.alpha > 1.4 && !S.onGround) s.up = true; else if (s.up && S.alpha < 0.4) { s.up = false; s.k++; o.ding(false); } return s.k >= s.n; } },
    low: { text: s => `Stay below ${s.up} m: ${((s.d || 0) / 1000).toFixed(1)} of ${s.km} km`, begin(s) { s.d = 0; }, check(S, s, dt) { if ((S.agl - S.spec.GEAR_H) < s.up && !S.onGround) s.d += Math.hypot(S.v.x, S.v.z) * dt; return s.d >= s.km * 1000; } },
    reach: { text: s => `Fly to the waypoint at ${s.up.toLocaleString('en')} m`, begin(s, S) { const h = (S.hdg + s.turn * (rand(step * 7 + 1) < 0.5 ? -1 : 1)) * RAD; s.mark = { x: S.p.x + Math.sin(h) * s.km * 1000, z: S.p.z - Math.cos(h) * s.km * 1000, y: 0 }; s.mark.y = Math.max(o.world.H(s.mark.x, s.mark.z), 0) + s.up; }, check: (S, s) => Math.hypot(S.p.x - s.mark.x, S.p.z - s.mark.z) < 900 && Math.abs(S.p.y - s.mark.y) < 500 },
    rings: {
      text: s => `Rings: ${s.i || 0} of ${s.n}`,
      begin(s, S) {
        s.i = 0; s.at = []; let h = S.hdg, x = S.p.x, z = S.p.z, y = S.p.y;
        for (let k = 0; k < s.n; k++) { h += (rand(k * 3 + 11) * 2 - 1) * s.wild; x += Math.sin(h * RAD) * s.gap; z -= Math.cos(h * RAD) * s.gap; y += (rand(k * 3 + 12) * 2 - 1) * s.up; y = Math.max(y, Math.max(o.world.H(x, z), 0) + s.r * 2.2 + 25); s.at.push({ x, y, z, h, r: s.r }); }
        s.p = { x: S.p.x, y: S.p.y, z: S.p.z };
      },
      check(S, s) {
        const q = s.at[s.i], fx = Math.sin(q.h * RAD), fz = -Math.cos(q.h * RAD), a = (s.p.x - q.x) * fx + (s.p.z - q.z) * fz, b = (S.p.x - q.x) * fx + (S.p.z - q.z) * fz;
        if (a <= 0 && b > 0) { const t = a / (a - b), x = s.p.x + (S.p.x - s.p.x) * t, y = s.p.y + (S.p.y - s.p.y) * t, z = s.p.z + (S.p.z - s.p.z) * t; if (Math.hypot(x - q.x, y - q.y, z - q.z) < q.r * 1.12) { s.i++; o.ding(s.i >= s.n); } }
        s.p.x = S.p.x; s.p.y = S.p.y; s.p.z = S.p.z; if (s.i < s.n) s.mark = s.at[s.i]; return s.i >= s.n;
      },
    },
    kill: { text: s => s.n === 1 ? 'Shoot down the enemy' : `Shoot down ${s.n} enemies: ${Math.min(s.n, FS.combat.kills - (s.k || 0))} of ${s.n}`, begin(s) { s.k = FS.combat.kills; s.w = 0.8; }, check(S, s, dt) { if (s.w > 0 && (s.w -= dt) <= 0) FS.combat.send(s.n, 'hunt'); return FS.combat.kills - s.k >= s.n; } },
    survive: { text: s => `Stay alive: ${Math.max(0, Math.ceil(s.s - (s.t || 0)))} s`, begin(s) { s.t = 0; FS.combat.send(s.n, 'hunt'); }, check(S, s, dt) { s.t += dt; if (!FS.combat.foes && s.t < s.s - 5) FS.combat.send(s.n, 'hunt'); return s.t >= s.s; } },
    // a site of ground.js that this mission asks for. need: only this kind of unit counts; n: how many
    strike: {
      text: s => { const q = s.q, l = q ? goals(s) : []; return !q ? `Destroy the ${s.what}` : l.length === 1 ? `Destroy the ${s.what}` : `Destroy the ${s.what}: ${l.filter(u => !u.alive).length} of ${s.n || l.length}`; },
      begin(s, S) { s.tries = 0; look(s, S); },
      check(S, s) {
        if (!s.q) { if (s.ask.ready) { if (s.ask.site) { s.q = s.ask.site; s.mark = { x: s.q.x, y: s.q.y + 12, z: s.q.z }; } else if (++s.tries < 5) look(s, S); else return true; } return false; }
        const l = goals(s), next = l.find(u => u.alive); if (next) { s.mark.x = next.p.x; s.mark.y = next.p.y + 8; s.mark.z = next.p.z; }
        return l.filter(u => !u.alive).length >= (s.n || l.length);
      },
    },
    gauntlet: {
      text: s => s.high ? 'Fly over the target, high and fast' : `Fly through to the waypoint, below ${s.up} m if you can`,
      begin(s, S) { const h = S.hdg * RAD, at = k => ({ x: S.p.x + Math.sin(h) * k * 1000, z: S.p.z - Math.cos(h) * k * 1000 }); s.mark = at(s.km); s.mark.y = Math.max(o.world.H(s.mark.x, s.mark.z), 0) + 180; s.sites.forEach(([kind, k], i) => FS.ground.ask(kind, S.p.x, S.p.z, h + (i & 1 ? 0.06 : -0.06), k * 1000, M.id + i)); },
      check: (S, s) => Math.hypot(S.p.x - s.mark.x, S.p.z - s.mark.z) < 1200,
    },
    // ---- steps of the missions in free flight
    base: {
      text: s => `Destroy ${s.n} targets at ${s.port.name}: ${Math.min(s.n, s.k || 0)} of ${s.n}`,
      begin(s) { s.k = 0; s.most = 0; s.mark = { x: s.port.x, y: s.port.y + 15, z: s.port.z }; },
      check(S, s) {
        const q = [...(FS.ground.allSites || [])].find(b => b.port === s.port); if (!q) return FS.ground.isDown(s.port.id); const l = q.units.filter(u => u.alive); s.most = Math.max(s.most, l.length); s.k = s.most - l.length;
        const near = l.filter(u => u.k !== 'truck').reduce((b, u) => { const d = Math.hypot(u.p.x - S.p.x, u.p.z - S.p.z); return d < b[0] ? [d, u] : b; }, [6000, null])[1]; if (near) Object.assign(s.mark, { x: near.p.x, y: near.p.y + 8, z: near.p.z }); else Object.assign(s.mark, { x: s.port.x, y: s.port.y + 15, z: s.port.z });
        return s.k >= s.n || q.fallen;
      },
    },
    down: {
      text: s => `Shoot down ${s.n} fighters: ${Math.min(s.n, FS.combat.kills - s.k)} of ${s.n}${s.time ? `, ${Math.max(0, Math.ceil(s.left))} s left` : ''}`, begin(s) { s.k = FS.combat.kills; s.w = 1; s.left = s.time || 0; if (s.port) s.mark = { x: s.port.x, y: s.port.y + 300, z: s.port.z }; },
      check(S, s, dt) { const n = s.n - (FS.combat.kills - s.k); if (n <= 0) return true; if (s.time && (s.left -= dt) <= 0) { FS.missions.failed('Time is up'); return false; } if (FS.combat.foes < Math.min(n, 2) && (s.w -= dt) <= 0) { s.w = 6; FS.combat.hunters(Math.min(n, 2) - FS.combat.foes); } return false; },
    },
    over: { text: s => `Fly over ${s.name} below ${s.up.toLocaleString('en')} m`, begin(s) { s.mark = { x: s.x, y: s.y + 60, z: s.z }; }, check: (S, s) => Math.hypot(S.p.x - s.x, S.p.z - s.z) < 900 && S.p.y - s.y < s.up },
    engine: { text: () => 'Engine failure', begin(s, S) { o.rig().engineOut(s.i); S.dmg = o.rig().state; o.say('Engine failure', 'It will not start again', 4); }, check: () => true },
    land: {
      text: s => s.port ? `Land at ${s.port.name} and stop` : 'Land and stop',
      begin(s) { s.port = port(s); o.setTarget(s.port); s.n = lastLanding; },
      check(S, s) { if (!S.onGround || S.tas > 4) return false; const a = o.world.airportInCell(Math.floor(S.p.x / FS.C.CELL), Math.floor(S.p.z / FS.C.CELL)); return !!a && (s.any || a.id === s.port.id) && o.world.padW(S.p.x, S.p.z) > 0.6; },
    },
  };

  function next(S) {
    now = null;
    if (step >= M.steps.length) { finish(); return; }
    const [type, q] = M.steps[step]; now = Object.assign({ type }, q); const d = DO[type]; if (d.begin) d.begin(now, S);
  }
  function finish() {
    if (M.job) { const m = M; state = 'off'; now = null; FS.jobs.over(m, time); return; }
    state = 'done'; let medal = 'Bronze', why = `${Math.floor(time / 60)}:${String(Math.floor(time % 60)).padStart(2, '0')}`;
    if (M.sink) { medal = sink <= M.sink[0] ? 'Gold' : sink <= M.sink[1] ? 'Silver' : 'Bronze'; why = `touchdown at ${sink.toFixed(1)} m/s`; } else if (M.par) medal = time <= M.par[0] ? 'Gold' : time <= M.par[1] ? 'Silver' : 'Bronze'; else medal = damaged > 0.985 ? 'Gold' : damaged > 0.9 ? 'Silver' : 'Bronze';
    o.done(M, medal, why, time);
  }
  function rings() {                                       // the ring meshes of the current step
    const list = now && now.type === 'rings' && state === 'on' ? now.at : [];
    for (let i = ringPool.length; i < Math.min(14, list.length); i++) { const m = new THREE.Mesh(new THREE.TorusGeometry(1, 0.045, 8, 40), new THREE.MeshBasicMaterial({ color: 0xffb84d, transparent: true, depthWrite: false })); m.renderOrder = 4; o.scene.add(m); ringPool.push(m); }
    ringPool.forEach((m, i) => {
      const q = list[i]; m.visible = !!q && i >= now.i; if (!m.visible) return;
      m.position.set(q.x - FS.origin.x, q.y, q.z - FS.origin.z); m.rotation.set(0, -q.h * RAD, 0); m.scale.setScalar(q.r * (i === now.i ? 1 + 0.03 * Math.sin(performance.now() / 160) : 1)); m.material.opacity = i === now.i ? 1 : i === now.i + 1 ? 0.5 : 0.18;
    });
  }

  FS.missions = {
    LIST, cats: [...new Set(LIST.map(m => m.cat))], byId: id => LIST.find(m => m.id === id),
    // opts: {world, scene, rig(), setTarget(airport), say(title, text, seconds), ding(last), done(mission, medal, why, time)}
    create(opts) { o = opts; },
    get on() { return state === 'on'; }, get job() { return state === 'on' && !!M.job; }, get current() { return state === 'off' ? null : M; }, get time() { return time; }, get state() { return state; },
    get mark() { return state === 'on' && now ? now.mark || (now.port ? { x: now.port.x, y: now.port.y + 15, z: now.port.z } : null) : null; },
    // How the flight must begin: options for main.js
    opening(m, fieldFor) { const a = fieldFor(m.plane); return { mission: m.id, type: m.plane, airport: a, mode: m.at === 'final' ? 'final' : m.at === 'runway' ? 'runway' : 'air', back: m.near || 0, up: m.up || 0 }; },
    begin(m, S, airport) {
      M = m; step = 0; time = 0; state = 'on'; home = airport; used = [airport.id]; lastLanding = 0; sink = 0; damaged = 1; start = { x: S.p.x, z: S.p.z, y: S.p.y, h: S.hdg };
      for (const h of m.broken || []) o.rig().hit(new V3(h[0], h[1], h[2]), h[3], 4, { x: S.v.x, y: S.v.y, z: S.v.z }, null, true);
      if (m.broken) S.dmg = o.rig().state;
      next(S);
    },
    end() { state = 'off'; now = null; if (o) rings(); },
    failed(why) { if (state === 'on' && M.job) { const m = M; this.end(); FS.jobs.lost(m, why); } else if (state === 'on') { state = 'failed'; now = null; } },
    landed(l) { lastLanding++; sink = l.sink; },
    update(dt, S) {
      if (state === 'on' && dt > 0 && !S.crashed) {
        time += dt; damaged = o.rig().whole; let guard = 0;
        while (state === 'on' && now && DO[now.type].check(S, now, dt) && guard++ < 6) { if (now.type !== 'engine') o.ding(false); step++; next(S); }
      }
      if (o) rings();
    },
    // for the list on the screen: [text, 'done' | 'now' | 'later']
    lines() { return !M || state === 'off' ? [] : M.steps.map((q, i) => [DO[q[0]].text(i === step && now ? now : Object.assign({}, q[1])), i < step || state === 'done' ? 'done' : i === step ? 'now' : 'later']); },
  };

  // ---------- missions of free flight: offered on the way, taken or left with one key, the world goes on around them ----------
  let b = null, wait = 25, offer = null, last = '', number = 0; const ports = [], km = d => `${Math.round(d / 1000)} km`;
  function find(S) {                                         // one that fits the plane and the place
    const k = b.kind(), out = [], at = a => Math.hypot(a.x - S.p.x, a.z - S.p.z), W = b.world, one = l => l[Math.floor(Math.random() * l.length)]; W.airportsNear(S.p.x, S.p.z, 38000, ports);
    const far = ports.filter(a => at(a) > 4000), foe = far.filter(a => W.baseOf(a) === 'enemy' && !FS.ground.isDown(a.id)).slice(0, 2), own = far.filter(a => !a.ship && W.baseOf(a) !== 'enemy' && (!k.liner || a.paved && a.L >= 1500)).slice(0, 4), mate = ports.filter(a => !a.ship && W.baseOf(a) === 'friend'), ship = ports.filter(a => a.ship && at(a) > 3000);
    const put = (kind, name, text, steps, weight = 1) => { if (kind !== last) for (let i = 0; i < weight; i++) out.push({ kind, name, text, steps }); };
    if (k.armed) {
      if (foe.length) { const a = one(foe), n = 4 + Math.floor(Math.random() * 3); put('base', 'Air strike', `Hit ${a.name}, ${km(at(a))} away.`, [['base', { port: a, n }]], 2); put('spy', 'Spy flight', `Fly over ${a.name}, ${km(at(a))} away, and come out alive.`, [['over', { name: a.name, x: a.x, y: a.y, z: a.z, up: 1500 }]]); }
      { const n = 2 + Math.floor(Math.random() * 2); put('down', 'Intercept', `${n} enemy fighters are coming for you.`, [['down', { n }]], 2); }
      if (mate.length) { const a = mate[0]; put('guard', `Defend ${a.name}`, 'Shoot down the attackers before the time is up.', [['down', { n: 2, time: 240, port: a }]]); }
    }
    if (own.length) { const a = one(own); put('post', 'Special delivery', `Bring a parcel to ${a.name}, ${km(at(a))} away.`, [['land', { at: a }]], k.armed ? 1 : 2); }
    if (k.deck && ship.length) put('deck', 'Carrier landing', `Land on the carrier, ${km(at(ship[0]))} away.`, [['land', { at: ship[0] }]]);
    if (!k.liner) { put('low', 'Below the radar', 'Stay close to the ground for eight kilometres.', [['low', { up: 150, km: 8 }]]); const v = Math.max(50, S.tas); put('rings', 'Ring course', 'Ten rings ahead of you.', [['rings', { n: 10, gap: clamp(v * 7, 600, 1900), r: clamp(26 + v * 0.16, 34, 75), wild: 24, up: 60 }]]); }
    return out.length ? one(out) : null;
  }
  const make = S => { const j = find(S); if (!j) { wait = 30; return false; } offer = Object.assign(j, { job: true, id: 'job-' + ++number, left: 30 }); b.say(`Mission: ${j.name}`, j.text, 6); return true; };
  FS.jobs = {
    create(x) { b = x; }, get offer() { return offer; },
    update(dt, S, free) {
      if (!free) { offer = null; return; } if (FS.missions.on || dt <= 0) return;
      if (offer) { if ((offer.left -= dt) <= 0) { last = offer.kind; offer = null; wait = 120; } }
      else if (!S.onGround && (wait -= dt) <= 0) make(S);
    },
    press(S) {
      if (FS.missions.job) { FS.missions.end(); wait = 90; b.say('Mission dropped', '', 3); return; }
      if (!offer) { if (!make(S)) b.say('No mission here', 'Fly on a little', 3); return; }
      const m = offer, a = b.world.airportsNear(S.p.x, S.p.z, 38000, ports)[0] || b.world.firstAirport(); offer = null; last = m.kind; FS.missions.begin(m, S, a); b.say(m.name, `${m.text} ${b.key()} drops it`, 5);
    },
    over(m, time) { wait = 60; b.done(m, time); },
    lost(m, why) { wait = 60; b.say('Mission failed', why || m.name, 4); },
  };
})();
