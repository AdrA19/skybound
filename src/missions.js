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
    { id: 'h-food', cat: 'Cargo', name: 'Food aid', plane: 'c130', at: 'air', hour: 10, par: [420, 640], text: 'Twelve pallets of rice and water. Fly over the airfield below 400 metres and they go out by parachute.', steps: [['drop', { far: 1, what: 'food aid' }]] },
    { id: 'h-jeep', cat: 'Cargo', name: 'Jeep on a parachute', plane: 'c130', at: 'runway', hour: 8, par: [600, 900], text: 'Take off, stay low so that nobody sees you, and drop an off-road car at the airfield.', steps: [['takeoff'], ['low', { up: 200, km: 5 }], ['drop', { far: 1, what: 'jeep' }]] },
    { id: 'h-hospital', cat: 'Cargo', name: 'Field hospital', plane: 'c130', at: 'air', hour: 15, sink: [1.2, 2.2], text: 'Tents, beds and doctors on board. Land softly at the next airfield.', steps: [['land', { far: 1, long: true }]] },
    { id: 'h-engine', cat: 'Cargo', name: 'Spare engine', plane: 'c130', at: 'runway', hour: 12, sink: [1.2, 2.2], text: 'A grounded jet is waiting for this engine. Climb, fly over and land.', steps: [['takeoff'], ['climb', { up: 900 }], ['land', { far: 1, long: true }]] },
    { id: 'h-heli', cat: 'Cargo', name: 'Rescue helicopter', plane: 'c130', at: 'air', hour: 18, sink: [1.0, 2.0], text: 'A helicopter with folded blades fills the hold. The runway is only lit by the last sun.', steps: [['land', { far: 1, long: true }]] },
    { id: 'h-ammo', cat: 'Cargo', name: 'Ammunition run', plane: 'c130', at: 'runway', hour: 22, sink: [1.2, 2.2], text: 'At night, close to the ground for eight kilometres, then land. No hard turns.', steps: [['takeoff'], ['low', { up: 250, km: 8 }], ['land', { far: 1, long: true }]] },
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
    // ---- enemies with a name (ACES and BOSSES in combat.js)
    { id: 'a-volkov', cat: 'Aces and bosses', name: 'The white Su-27', plane: 'f16', at: 'air', hour: 11, armed: true, par: [100, 200], text: 'An ace in a white Su-27 who brakes so hard that you shoot past. Keep your distance. It takes three hits.', steps: [['ace', { who: 'volkov' }]] },
    { id: 'a-kade', cat: 'Aces and bosses', name: 'Black F-22 at dusk', plane: 'typhoon', at: 'air', hour: 19.2, armed: true, par: [110, 220], text: 'An ace hunts at dusk in a black F-22. Your radar only sees it from close by. Use your eyes.', steps: [['ace', { who: 'kade' }]] },
    { id: 'a-moreau', cat: 'Aces and bosses', name: 'The long shot', plane: 'f15', at: 'air', hour: 14, armed: true, par: [100, 200], text: 'This ace fires from far away. Dodge the first missiles, then close in fast.', steps: [['ace', { who: 'moreau' }]] },
    { id: 'a-tanaka', cat: 'Aces and bosses', name: 'The golden MiG-29', plane: 'su27', at: 'air', hour: 9, armed: true, par: [130, 260], text: 'This ace never comes alone. Two wingmen cover the golden MiG-29. Only that one counts.', steps: [['ace', { who: 'tanaka' }]] },
    { id: 'a-brandt', cat: 'Aces and bosses', name: 'The red F-15', plane: 'f22', at: 'air', hour: 16, armed: true, par: [130, 260], text: 'This ace never runs out of flares, and the red F-15 takes four hits. Missiles alone will not do: use your gun.', steps: [['ace', { who: 'brandt' }]] },
    { id: 'a-meteor', cat: 'Aces and bosses', name: 'Catch the red B-1', plane: 'f15', at: 'air', hour: 12, armed: true, par: [110, 210], text: 'A B-1 bomber races away at almost the speed of sound. Full burner, four hits.', steps: [['ace', { who: 'meteor' }]] },
    { id: 'a-manta', cat: 'Aces and bosses', name: 'The unseen B-2', plane: 'rafale', at: 'air', hour: 18.6, armed: true, par: [130, 260], text: 'A stealth bomber with two escorts. It is there, somewhere ahead of you. Your radar will not help until you are close.', steps: [['ace', { who: 'manta' }]] },
    { id: 'a-leviathan', cat: 'Aces and bosses', name: 'The black B-52', plane: 'f14', at: 'air', hour: 15, armed: true, par: [150, 300], text: 'A black B-52, two escorts and gunners who do not sleep. Six hits bring it down. Do not sit behind it.', steps: [['ace', { who: 'leviathan' }]] },
  ];
  // One task a day, the same for everyone: made from the date alone. Its score goes from 0 to 10,000
  const DAILY = [
    (r, p) => ({ name: 'Ring race', plane: p(['f16', 'typhoon', 'sport', 'extra', 'gripen']), par: [70, 100], text: 'Twelve rings, as fast as you can.', steps: [['rings', { n: 12, gap: 1150, r: 60, wild: 30 + r(5) * 20, up: 160 }]] }),
    (r, p) => ({ name: 'Two in the sun', plane: p(['f16', 'f15', 'mig29', 'su27', 'rafale']), armed: true, par: [90, 170], text: 'Two enemies. The faster, the better.', steps: [['kill', { n: 2 }]] }),
    (r, p) => ({ name: 'Below the radar', plane: p(['f16', 'mirage', 'a10', 'fa18']), par: [90, 130], text: 'Ten kilometres below 120 metres, at full speed.', steps: [['low', { up: 120, km: 10 }]] }),
    (r, p) => ({ name: 'Feather landing', plane: p(['prop', 'a320', 'b737', 'spitfire', 'c130']), at: 'final', sink: [0.7, 1.5], text: 'One landing. Only how softly you touch down counts.', steps: [['land', { home: true }]] }),
    (r, p) => ({ name: 'Wanted', plane: p(['f16', 'f15', 'typhoon', 'f22']), armed: true, par: [110, 220], text: 'An ace is in the air today. Bring him down.', steps: [['ace', { who: ['volkov', 'kade', 'moreau', 'tanaka', 'brandt'][Math.floor(r(9) * 5)] }]] }),
    (r, p) => ({ name: 'Show time', plane: p(['extra', 'sport', 'f16', 'su27']), par: [45, 80], text: 'Two loops and three rolls, without a break.', steps: [['loop'], ['roll', { n: 3 }], ['loop']] }),
  ];
  let daily = null; const today = () => new Date().toISOString().slice(0, 10);
  function dailyOf(date) {
    if (daily && daily.date === date) return daily; const h = FS.C.hashStr('daily ' + date), r = k => FS.C.hash2f(h & 0xffff, k, 77), p = l => l[Math.floor(r(2) * l.length)], days = Math.floor(Date.parse(date) / 864e5);
    return daily = Object.assign({ id: 'daily-' + date, date, daily: true, cat: 'Today', at: 'air', hour: [8, 10.5, 13, 16, 18][Math.floor(r(3) * 5)] }, DAILY[days % DAILY.length](r, p));
  }

  let o = null, M = null, now = null, step = 0, time = 0, state = 'off', start = { x: 0, z: 0, y: 0, h: 0 }, home = null, lastLanding = 0, sink = 0, used = [], damaged = 1;
  const ringPool = [];
  const near = [];
  const rand = k => FS.C.hash2f(FS.C.hashStr(M.id) & 0xffff, k, M.daily ? 77 : o.world.seed);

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
    kill: { text: s => s.n === 1 ? 'Shoot down the enemy' : `Shoot down ${s.n} enemies: ${Math.min(s.n, FS.combat.kills - (s.k || 0))} of ${s.n}`, begin(s) { s.k = FS.combat.kills; s.w = 0.8; }, check(S, s, dt) { if (s.w > 0 && (s.w -= dt) <= 0) FS.combat.send(s.n, 'hunt'); const left = s.n - (FS.combat.kills - s.k); if (s.w <= 0 && left > 0 && !FS.combat.foes) { if ((s.gap = (s.gap || 0) + dt) > 6) { s.gap = 0; FS.combat.send(left, 'hunt'); } } else s.gap = 0; return left <= 0; } },
    ace: {
      text: s => { const A = FS.combat.ACES.concat(FS.combat.BOSSES).find(a => a.id === s.who), e = s.e, n = e && e.alive && e.ace === A ? e.lives + 1 : 0; return `Bring down ${A ? A.name : 'the ace'}${n ? `, ${n} hit${n > 1 ? 's' : ''} to go` : ''}`; }, begin(s) { s.w = 1; },
      check(S, s, dt) { if (!s.e) { if ((s.w -= dt) <= 0) { s.w = 3; s.e = FS.combat.sendAce(s.who); s.a = s.e && s.e.ace; } return false; } if (s.e.alive && s.e.ace === s.a) { if (s.a.trick !== 'ghost' && s.e.p.distanceTo(FS.combat.me.p) > 6000) s.mark = { x: s.e.p.x, y: s.e.p.y, z: s.e.p.z }; else s.mark = null; return false; } return true; },
    },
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
    wreck: { text: s => `Destroy ${s.n} targets on the ground: ${Math.min(s.n, s.d || 0)} of ${s.n}`, begin(s) { s.d = 0; s.was = FS.combat.razed; }, check(S, s) { const r = FS.combat.razed; if (r > s.was) s.d += r - s.was; s.was = r; return s.d >= s.n; } },
    drop: { text: s => `Drop the ${s.what} at ${s.name || 'the airfield'}, below 400 m`, begin(s) { const a = port(s); Object.assign(s, { name: a.name, x: a.x, y: a.y, z: a.z }); s.mark = { x: s.x, y: s.y + 60, z: s.z }; }, check(S, s) { if (Math.hypot(S.p.x - s.x, S.p.z - s.z) > 600 || S.agl > 400 || S.onGround) return false; unload(S); o.say('Cargo away', `The ${s.what} is on its way down`, 4); return true; } },
    hover: { text: s => `Hover for ${s.s} seconds: ${Math.floor(s.t || 0)}`, begin(s) { s.t = 0; }, check(S, s, dt) { s.t = !S.onGround && S.hov > 0.9 && S.tas < 12 ? s.t + dt : 0; return s.t >= s.s; } },
    high: { text: s => `Fly over ${s.name} above ${s.over.toLocaleString('en')} m`, begin(s) { s.mark = { x: s.x, y: s.y + s.over, z: s.z }; }, check: (S, s) => Math.hypot(S.p.x - s.x, S.p.z - s.z) < 1800 && S.p.y - s.y > s.over },
    over: { text: s => `Fly over ${s.name} below ${s.up.toLocaleString('en')} m`, begin(s) { s.mark = { x: s.x, y: s.y + 60, z: s.z }; }, check: (S, s) => Math.hypot(S.p.x - s.x, S.p.z - s.z) < 900 && S.p.y - s.y < s.up },
    leave: { text: s => `Get away from ${s.name}: ${((s.d || 0) / 1000).toFixed(1)} of ${s.km} km`, check(S, s) { s.d = Math.hypot(S.p.x - s.x, S.p.z - s.z); return s.d >= s.km * 1000; } },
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
    state = 'done'; let medal = 'Bronze', why = `${Math.floor(time / 60)}:${String(Math.floor(time % 60)).padStart(2, '0')}`;
    if (M.sink) { medal = sink <= M.sink[0] ? 'Gold' : sink <= M.sink[1] ? 'Silver' : 'Bronze'; why = `touchdown at ${sink.toFixed(1)} m/s`; } else if (M.par) medal = time <= M.par[0] ? 'Gold' : time <= M.par[1] ? 'Silver' : 'Bronze'; else medal = damaged > 0.985 ? 'Gold' : damaged > 0.9 ? 'Silver' : 'Bronze';
    const score = !M.daily ? 0 : Math.round(clamp(M.sink ? 10000 - sink * 2600 : (10000 - time * 2500 / M.par[0]) * (0.75 + 0.25 * damaged), 100, 10000) / 10) * 10; o.done(M, medal, why, time, score);
  }
  // Cargo under parachutes: four crates, one after the other
  const crates = []; let crateT = 0;
  function unload(S) {
    const day = 1 - 0.8 * (FS.sky.night || 0), mat = (r, g, b) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r * day, g * day, b * day), side: THREE.DoubleSide }), v = Math.hypot(S.v.x, S.v.z) || 1;
    for (let i = 0; i < 4; i++) {
      const g = new THREE.Group(), box = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.5, 1.8), mat(0.32, 0.24, 0.13)), top = new THREE.Mesh(new THREE.SphereGeometry(3.4, 14, 6, 0, 6.2832, 0, 1.35), mat(0.42, 0.44, 0.36)); top.position.y = 4.6; g.add(box, top);
      for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 5.2, 4), box.material); l.position.set(x * 1.6, 3.1, z * 1.6); l.rotation.set(z * 0.45, 0, -x * 0.45); g.add(l); }
      o.scene.add(g); crates.push({ g, top, p: new V3(S.p.x - S.v.x / v * (12 + i * 22), S.p.y - 4, S.p.z - S.v.z / v * (12 + i * 22)), v: new V3(S.v.x * 0.35, -3, S.v.z * 0.35), t: 0, down: false });
    }
  }
  function fall() {
    const now = performance.now(), dt = Math.min(0.1, (now - crateT) / 1000); crateT = now;
    for (let i = crates.length - 1; i >= 0; i--) {
      const q = crates[i], w = FS.wind; q.t += dt; if (!q.down) { const k = 1 - Math.exp(-dt * 1.2); q.v.x += ((w ? w.x : 0) - q.v.x) * k; q.v.z += ((w ? w.z : 0) - q.v.z) * k; q.v.y += (-7 - q.v.y) * k; q.p.addScaledVector(q.v, dt); const h = Math.max(0, o.world.H(q.p.x, q.p.z)); if (q.p.y < h + 0.8) { q.p.y = h + 0.8; q.down = true; for (const c of q.g.children.slice(1)) c.visible = false; q.t = 0; } }
      q.g.position.set(q.p.x - FS.origin.x, q.p.y, q.p.z - FS.origin.z); if (q.down && q.t > 90) { o.scene.remove(q.g); q.g.traverse(m => { if (m.geometry) { m.geometry.dispose(); m.material.dispose(); } }); crates.splice(i, 1); }
    }
  }
  function rings() {
    if (crates.length) fall(); else crateT = performance.now();                                       // the ring meshes of the current step
    const list = now && now.type === 'rings' && state === 'on' ? now.at : [];
    for (let i = ringPool.length; i < Math.min(14, list.length); i++) { const m = new THREE.Mesh(new THREE.TorusGeometry(1, 0.045, 8, 40), new THREE.MeshBasicMaterial({ color: 0xffb84d, transparent: true, depthWrite: false })); m.renderOrder = 4; o.scene.add(m); ringPool.push(m); }
    ringPool.forEach((m, i) => {
      const q = list[i]; m.visible = !!q && i >= now.i; if (!m.visible) return;
      m.position.set(q.x - FS.origin.x, q.y, q.z - FS.origin.z); m.rotation.set(0, -q.h * RAD, 0); m.scale.setScalar(q.r * (i === now.i ? 1 + 0.03 * Math.sin(performance.now() / 160) : 1)); m.material.opacity = i === now.i ? 1 : i === now.i + 1 ? 0.5 : 0.18;
    });
  }

  FS.missions = {
    LIST, cats: ['Today', ...new Set(LIST.map(m => m.cat))], extra: null, get daily() { return dailyOf(today()); }, byId(id) { if (daily && daily.id === id) return daily; return this.extra && this.extra.id === id ? this.extra : LIST.find(m => m.id === id); },      // extra: an order of the career
    // opts: {world, scene, rig(), setTarget(airport), say(title, text, seconds), ding(last), done(mission, medal, why, time)}
    create(opts) { o = opts; },
    get on() { return state === 'on'; }, get current() { return state === 'off' ? null : M; }, get time() { return time; }, get state() { return state; },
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
    failed(why) { if (state === 'on') { state = 'failed'; now = null; } },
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

})();
