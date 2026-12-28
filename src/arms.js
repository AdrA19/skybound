// What each military plane really carries. Sources: US Air Force and Navy fact sheets, museum pages and maker data, looked up 2026-12-25.
// gun: parts = [shell, rounds, rounds per second of all these barrels, muzzles in the plane's axes (right, up, back), put on the gun ports of the real models; they fire in turn], cool = seconds of steady fire
// SHELL: mm, v = muzzle speed m/s, drag = share of speed lost per second, hit = what one round does (by its weight and speed), w = half width of the tracer in metres, tr = every how many rounds one is a tracer, spin = seconds until a rotary gun is at full rate
// Rates, speeds and weights: Gustin's gun tables, Wikipedia (M61, BK-27, DEFA, GIAT 30, GAU-8, HS.404), Hyperwar appendix B
// load: [kind, number, name, kilograms, where]. where: 'tip' = rail on the wing tip, [[x, z], ...] = pairs under the body or wing at these places, 'own' = already
// part of the outside model, nothing = under the wings, the first pair furthest out. bay: carried inside. seen: share of the normal radar range at which it is noticed
(function () {
  'use strict';
  const SHELL = {
    m61: { mm: 20, v: 1040, drag: 0.4, hit: 0.24, w: 0.055, tr: 3, spin: 0.35 }, gau8: { mm: 30, v: 1010, drag: 0.3, hit: 1.8, w: 0.11, tr: 2, spin: 0.5 },
    gsh: { mm: 30, v: 870, drag: 0.36, hit: 0.85, w: 0.09, tr: 1 }, mauser: { mm: 27, v: 1025, drag: 0.34, hit: 0.62, w: 0.075, tr: 1 }, nexter: { mm: 30, v: 1025, drag: 0.34, hit: 0.64, w: 0.085, tr: 1 }, defa: { mm: 30, v: 815, drag: 0.42, hit: 0.5, w: 0.085, tr: 2 },
    hispano: { mm: 20, v: 870, drag: 0.5, hit: 0.3, w: 0.055, tr: 2 }, mgff: { mm: 20, v: 675, drag: 0.65, hit: 0.26, w: 0.055, tr: 2 }, m2: { mm: 12.7, v: 890, drag: 0.5, hit: 0.2, w: 0.038, tr: 4 }, mg17: { mm: 7.9, v: 800, drag: 0.85, hit: 0.07, w: 0.025, tr: 5 }, b303: { mm: 7.7, v: 744, drag: 0.85, hit: 0.07, w: 0.025, tr: 5 },
  };
  const gun = (name, parts, more) => Object.assign({ name, parts: parts.map(([k, rounds, rate, at]) => Object.assign({}, SHELL[k], { rounds, rate, at })), rounds: parts.reduce((n, q) => n + q[1], 0), at: parts.flatMap(q => q[3]) }, more);
  const both = list => list.flatMap(([x, y, z]) => [[-x, y, z], [x, y, z]]), V = '20 mm Vulcan', vulcan = (rounds, at, more) => gun(V, [['m61', rounds, 100, [at]]], more);
  const PLANES = {
    f15: { role: 'Air superiority fighter', gun: vulcan(940, [1.4, 0.36, -2.45]), load: [['heat', 4, 'AIM-9 Sidewinder', 0, [[3.35, 1.1], [2.75, 1.1]]], ['radar', 4, 'AIM-7 Sparrow', 0, [[1.95, -2.4], [1.95, 1.4]]]] },
    f22: { role: 'Stealth fighter', gun: vulcan(480, [1.15, 0.2, -2.3]), load: [['heat', 2, 'AIM-9 Sidewinder'], ['radar', 6, 'AIM-120 AMRAAM'], ['tv', 2, 'TV-guided missile']], bay: true, seen: 0.3 },
    f14: { role: 'Carrier interceptor', gun: vulcan(675, [-0.6, -0.55, -8.2]), load: [['heat', 2, 'AIM-9 Sidewinder', 0, [[2.55, -1.2]]], ['long', 4, 'AIM-54 Phoenix', 0, [[0.42, -2.2], [0.42, 2.2]]], ['radar', 2, 'AIM-7 Sparrow', 0, [[2.2, -0.2]]]] },
    su27: { role: 'Air superiority fighter', gun: gun('30 mm GSh-30-1', [['gsh', 150, 25, [[0.7, 0.6, -6.05]]]]), load: [['heat', 4, 'R-73', 0, ['tip', [6.0, 2.4]]], ['radar', 2, 'R-27', 0, [[4.3, 1.1]]], ['tv', 2, 'Kh-29T', 0, [[0, 0]]]] },
    mig29: { role: 'Fighter', gun: gun('30 mm GSh-30-1', [['gsh', 150, 25, [[-0.65, 0.05, -4.3]]]]), load: [['heat', 2, 'R-73'], ['tv', 2, 'Kh-29T'], ['radar', 2, 'R-27']] },
    mig21: { role: 'Interceptor, missiles only', load: [['heat', 2, 'K-13']], flares: 0 },          // the PF had no gun
    mirage: { role: 'Interceptor', gun: gun('2 × 30 mm DEFA', [['defa', 250, 60, [[-0.62, 0.02, -3.05], [0.62, 0.02, -3.05]]]]), load: [['heat', 2, 'Magic 2'], ['radar', 2, 'Super 530D']] },
    f16: { role: 'Multirole fighter', gun: vulcan(511, [-0.8, 0.2, -3]), load: [['heat', 2, 'AIM-9 Sidewinder', 0, 'tip'], ['radar', 2, 'AIM-120 AMRAAM'], ['tv', 2, 'AGM-65 TV Maverick']] },
    fa18: { role: 'Carrier strike fighter', gun: vulcan(578, [0, 0.86, -7.6]), load: [['heat', 2, 'AIM-9 Sidewinder', 0, 'tip'], ['radar', 2, 'AIM-7 Sparrow'], ['tv', 2, 'AGM-84E SLAM'], ['bomb', 2, 'Mk 83 bomb', 454]] },
    f35: { role: 'Stealth strike fighter, no gun inside', load: [['radar', 2, 'AIM-120 AMRAAM'], ['laser', 2, 'GBU-32 guided bomb', 454], ['tv', 2, 'TV-guided missile']], bay: true, seen: 0.3 },     // B version
    f4: { role: 'Fighter-bomber, gun in a pod', gun: gun('20 mm gun pod', [['m61', 1200, 100, [[0, -1.75, -2.4]]]], { pod: true }), load: [['heat', 4, 'AIM-9 Sidewinder'], ['radar', 4, 'Skyflash', 0, 'own']] },
    typhoon: { role: 'Multirole fighter', gun: gun('27 mm Mauser', [['mauser', 150, 28, [[1.02, -0.66, -2.8]]]]), load: [['heat', 2, 'ASRAAM'], ['radar', 4, 'Meteor', 0, [[0.95, -0.9], [0.95, 2.9]]], ['laser', 2, 'Paveway guided bomb', 454]] },
    rafale: { role: 'Multirole fighter', gun: gun('30 mm Nexter', [['nexter', 125, 42, [[1.28, -0.5, -3.35]]]]), load: [['heat', 2, 'MICA IR', 0, 'tip'], ['radar', 2, 'Meteor'], ['tv', 2, 'TV-guided missile'], ['laser', 2, 'Guided bomb', 227]] },
    gripen: { role: 'Multirole fighter', gun: gun('27 mm Mauser', [['mauser', 120, 28, [[-0.4, -0.52, -3.5]]]]), load: [['heat', 2, 'IRIS-T', 0, 'tip'], ['radar', 2, 'Meteor'], ['laser', 2, 'GBU-49 guided bomb', 227]] },
    a10: { role: 'Ground attack', gun: gun('30 mm Avenger', [['gau8', 1174, 65, [[0, -0.1, -7.5]]]], { cool: 9 }), load: [['heat', 2, 'AIM-9 Sidewinder'], ['ground', 2, 'AGM-65 Maverick'], ['tv', 2, 'AGM-65 TV Maverick'], ['bomb', 4, 'Mk 82 bomb', 227]] },
    b1: { role: 'Fast bomber, nuclear', load: [['nuke', 6, 'B61 nuclear bomb', 320], ['bomb', 12, 'Mk 82 bomb', 227], ['laser', 6, 'GBU-31 guided bomb', 907], ['tv', 2, 'TV-guided missile']], bay: true, seen: 0.6 },
    b2: { role: 'Stealth bomber, nuclear', load: [['nuke', 4, 'B61 nuclear bomb', 320], ['laser', 6, 'GBU-31 guided bomb', 907], ['tv', 2, 'TV-guided missile']], bay: true, seen: 0.1, flares: 0 },
    b52: { role: 'Strategic bomber, nuclear', load: [['nuke', 2, 'B61 nuclear bomb', 320, [[0, 0]]], ['tv', 2, 'AGM-142 Have Nap'], ['bomb', 4, 'Mk 84 bomb', 907]] },
    f117: { role: 'Stealth bomber: two bombs, no gun, no missiles', load: [['laser', 2, 'GBU-27 guided bomb', 907]], bay: true, seen: 0.12, flares: 0 },
    sr71: { role: 'Spy plane: unarmed, jams missiles', load: [], jam: true, flares: 0 },
    spitfire: { role: 'Interceptor', gun: gun('2 × 20 mm, 4 × .303', [['hispano', 240, 22, both([[1.8, -0.435, -1.52]])], ['b303', 1400, 77, both([[2.46, -0.35, -1.27], [2.78, -0.31, -1.24]])]], { cool: 12 }), load: [], flares: 0 },
    mustang: { role: 'Escort fighter', gun: gun('6 × .50 cal', [['m2', 1880, 80, both([[1.93, -0.515, -0.88], [2.04, -0.51, -0.88], [2.15, -0.5, -0.86]])]], { cool: 14 }), load: [['bomb', 2, '500 lb bomb', 227]], flares: 0 },
    bf109: { role: 'Fighter', gun: gun('2 × 20 mm, 2 × 7.9 mm', [['mgff', 120, 18, both([[2.07, -0.465, -0.84]])], ['mg17', 2000, 33, both([[0.15, 0.14, -2.1]])]], { cool: 12 }), load: [], flares: 0 },
    lightning: { role: 'Fighter-bomber', gun: gun('20 mm, 4 × .50 cal', [['hispano', 150, 11, [[0, -0.58, -3.85]]], ['m2', 2000, 53, both([[0.1, -0.42, -3.66], [0.2, -0.6, -3.5]])]], { cool: 14 }), load: [['bomb', 2, '1,000 lb bomb', 454]], flares: 0 },
  };
  const TOY = { role: 'Small plane', gun: gun('4 × .50 cal', [['m2', 1200, 53, both([[2, 0, -1], [2.2, 0, -1]])]], { cool: 14 }), load: [['heat', 4, 'Missile']] };    // small planes: always in Arcade, in Normal when you ask for a fight
  // What a plane has on board, or nothing. Airliners and transports never have weapons
  const of = (key, toy) => PLANES[key] || (toy && FS.flight.SPECS[key] && !FS.flight.SPECS[key][0].liner && key !== 'c130' ? TOYS[key] || TOY : null);
  // The guns of a small plane sit in pods under its wings: craft.js says where the muzzles are
  const TOYS = {}, pods = (key, at) => { TOYS[key] = Object.assign({}, TOY, { pods: true, gun: Object.assign({}, TOY.gun, { at, parts: [Object.assign({}, TOY.gun.parts[0], { at })] }) }); };
  // One line for the hangar
  const line = key => { const a = PLANES[key]; if (!a) return ''; const l = a.load.map(([, n, name]) => `${n} × ${name}`); if (a.gun) l.unshift(`${a.gun.name} (${a.gun.rounds.toLocaleString('en')} rounds)`); if (a.jam) l.push('cameras, electronic jammer'); return l.join(', '); };
  // The guns of a plan, each kind apart. A plan without parts (test tools) counts as one Vulcan-like gun
  const parts = g => !g ? [] : g.parts || [Object.assign({}, SHELL.m61, { rounds: g.rounds, rate: g.rate, at: g.at, spin: 0 })];
  // How hard each missile can turn, in g. Rounded from memory of public figures, not looked up; combat.js flies them with these numbers
  const AGILE = { 'IRIS-T': 60, 'MICA IR': 50, ASRAAM: 50, 'R-73': 40, 'AIM-9 Sidewinder': 38, 'Magic 2': 35, 'K-13': 18, 'AIM-120 AMRAAM': 32, Meteor: 34, 'AIM-7 Sparrow': 25, Skyflash: 26, 'R-27': 25, 'Super 530D': 28, 'AIM-54 Phoenix': 20 };
  FS.arms = { pods, AGILE, PLANES, SHELL, gun, of, line, parts };
})();
