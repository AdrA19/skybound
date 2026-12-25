// What each military plane really carries. Sources: US Air Force and Navy fact sheets, museum pages and maker data, looked up 2026-12-25.
// gun: rounds on board, rate per second (all barrels), hit = weight of one second of fire against a 20 mm Vulcan, at = muzzles in the plane's axes (right, up, back), found on the real models; they fire in turn, cool = seconds of steady fire
// load: [kind, number, name, kilograms, where]. where: 'tip' = rail on the wing tip, [[x, z], ...] = pairs under the body or wing at these places, 'own' = already
// part of the outside model, nothing = under the wings, the first pair furthest out. bay: carried inside. seen: share of the normal radar range at which it is noticed
(function () {
  'use strict';
  const VULCAN = { name: '20 mm Vulcan', rate: 100, hit: 1, at: [[0, 0, -6]] }, gun = (o, rounds, more) => Object.assign({}, o, { rounds }, more), HMG = { name: '.50 cal', rate: 80, hit: 0.72, at: [[-2, 0, -1], [2, 0, -1]], cool: 14 };
  const PLANES = {
    f15: { role: 'Air superiority fighter', gun: gun(VULCAN, 940, { at: [[1.4, 0.4, -2.4]] }), load: [['heat', 4, 'AIM-9 Sidewinder', 0, [[3.35, 1.1], [2.75, 1.1]]], ['radar', 4, 'AIM-7 Sparrow', 0, [[1.45, -1.6], [1.45, 2.4]]]] },
    f22: { role: 'Stealth fighter', gun: gun(VULCAN, 480, { at: [[0.55, 0.35, -2.3]] }), load: [['heat', 2, 'AIM-9 Sidewinder'], ['radar', 6, 'AIM-120 AMRAAM']], bay: true, seen: 0.3 },
    f14: { role: 'Carrier interceptor', gun: gun(VULCAN, 675, { at: [[-0.6, -0.55, -8.2]] }), load: [['heat', 2, 'AIM-9 Sidewinder', 0, [[2.55, -1.2]]], ['long', 4, 'AIM-54 Phoenix', 0, [[0.42, -2.2], [0.42, 2.2]]], ['radar', 2, 'AIM-7 Sparrow', 0, [[2.2, -1.8]]]] },
    su27: { role: 'Air superiority fighter', gun: { name: '30 mm GSh-30-1', rounds: 150, rate: 25, hit: 1, at: [[0.8, 0.6, -6.2]] }, load: [['heat', 4, 'R-73', 0, ['tip', [6.0, 2.4]]], ['radar', 4, 'R-27', 0, [[4.3, 1.1], [0, 0]]]] },
    mig29: { role: 'Fighter', gun: { name: '30 mm GSh-30-1', rounds: 150, rate: 25, hit: 1, at: [[-0.65, 0.05, -4.3]] }, load: [['heat', 4, 'R-73'], ['radar', 2, 'R-27']] },
    mig21: { role: 'Interceptor, missiles only', load: [['heat', 2, 'K-13']], flares: 0 },          // the PF had no gun
    mirage: { role: 'Interceptor', gun: { name: '30 mm DEFA, two', rounds: 250, rate: 60, hit: 1.2, at: [[-0.38, -0.55, -2.9], [0.38, -0.55, -2.9]] }, load: [['heat', 2, 'Magic 2'], ['radar', 2, 'Super 530D']] },
    f16: { role: 'Multirole fighter', gun: gun(VULCAN, 511, { at: [[-0.8, 0.2, -3]] }), load: [['heat', 2, 'AIM-9 Sidewinder', 0, 'tip'], ['radar', 2, 'AIM-120 AMRAAM'], ['ground', 2, 'AGM-65 Maverick']] },
    fa18: { role: 'Carrier strike fighter', gun: gun(VULCAN, 578, { at: [[0, 0.95, -7.6]] }), load: [['heat', 2, 'AIM-9 Sidewinder', 0, 'tip'], ['radar', 2, 'AIM-7 Sparrow', 0, [[1.3, 1.2]]], ['bomb', 4, 'Mk 83 bomb', 454]] },
    f35: { role: 'Stealth strike fighter, no gun inside', load: [['radar', 2, 'AIM-120 AMRAAM'], ['laser', 2, 'GBU-32 guided bomb', 454]], bay: true, seen: 0.3 },     // B version
    f4: { role: 'Fighter-bomber, gun in a pod', gun: gun(VULCAN, 1200, { name: '20 mm gun pod', at: [[0, -1.75, -2.4]], pod: true }), load: [['heat', 4, 'AIM-9 Sidewinder', 0, [[2.35, -0.2], [1.95, -0.2]]], ['radar', 4, 'Skyflash', 0, 'own']] },
    typhoon: { role: 'Multirole fighter', gun: { name: '27 mm Mauser', rounds: 150, rate: 28, hit: 0.9, at: [[1.1, -0.55, -3.1]] }, load: [['heat', 2, 'ASRAAM'], ['radar', 4, 'Meteor', 0, [[0.95, -0.9], [0.95, 2.9]]], ['laser', 2, 'Paveway guided bomb', 454]] },
    rafale: { role: 'Multirole fighter', gun: { name: '30 mm Nexter', rounds: 125, rate: 42, hit: 1.1, at: [[1.3, -0.4, -3.3]] }, load: [['heat', 2, 'MICA IR', 0, 'tip'], ['radar', 4, 'Meteor'], ['laser', 2, 'Guided bomb', 227]] },
    gripen: { role: 'Multirole fighter', gun: { name: '27 mm Mauser', rounds: 120, rate: 28, hit: 0.9, at: [[-0.4, -0.6, -3.4]] }, load: [['heat', 2, 'IRIS-T', 0, 'tip'], ['radar', 2, 'Meteor'], ['laser', 2, 'GBU-49 guided bomb', 227]] },
    a10: { role: 'Ground attack', gun: { name: '30 mm Avenger', rounds: 1174, rate: 65, hit: 2.4, at: [[0, -0.1, -7.5]], cool: 9 }, load: [['heat', 2, 'AIM-9 Sidewinder'], ['ground', 4, 'AGM-65 Maverick'], ['bomb', 4, 'Mk 82 bomb', 227]] },
    f117: { role: 'Stealth bomber: two bombs, no gun, no missiles', load: [['laser', 2, 'GBU-27 guided bomb', 907]], bay: true, seen: 0.12, flares: 0 },
    sr71: { role: 'Spy plane: unarmed, jams missiles', load: [], jam: true, flares: 0 },
    spitfire: { role: 'Interceptor', gun: { name: '2 × 20 mm, 4 × .303', rounds: 1640, rate: 97, hit: 0.7, at: [[-1.8, 0.3, -2], [1.8, 0.3, -2], [-2.46, 0.1, -1], [2.46, 0.1, -1], [-2.78, 0.1, -1], [2.78, 0.1, -1]], cool: 12 }, load: [], flares: 0 },
    mustang: { role: 'Escort fighter', gun: gun(HMG, 1880, { name: '6 × .50 cal', at: [[-1.93, 0.05, -1], [1.93, 0.05, -1], [-2.04, 0.05, -1], [2.04, 0.05, -1], [-2.15, 0.05, -1], [2.15, 0.05, -1]] }), load: [['bomb', 2, '500 lb bomb', 227]], flares: 0 },
    bf109: { role: 'Fighter', gun: { name: '2 × 20 mm, 2 × 7.9 mm', rounds: 2120, rate: 57, hit: 0.65, at: [[-2.07, 0.15, -1], [2.07, 0.15, -1], [-0.15, 1, -2.1], [0.15, 1, -2.1]], cool: 12 }, load: [], flares: 0 },
    lightning: { role: 'Fighter-bomber', gun: { name: '20 mm, 4 × .50 cal', rounds: 2150, rate: 63, hit: 0.75, at: [[-0.2, -0.3, -3.7], [0.2, -0.2, -3.7], [0, -0.35, -3.7], [-0.1, -0.15, -3.7], [0.15, -0.4, -3.7]], cool: 14 }, load: [['bomb', 2, '1,000 lb bomb', 454]], flares: 0 },
  };
  const TOY = { role: 'Small plane', gun: gun(HMG, 1200, { name: '.50 cal' }), load: [['heat', 4, 'Missile']] };    // small planes: always in Arcade, in Normal when you ask for a fight
  // What a plane has on board, or nothing. Airliners and transports never have weapons
  const of = (key, toy) => PLANES[key] || (toy && !FS.flight.SPECS[key][0].liner && key !== 'c130' ? TOY : null);
  // One line for the hangar
  const line = key => { const a = PLANES[key]; if (!a) return ''; const l = a.load.map(([, n, name]) => `${n} × ${name}`); if (a.gun) l.unshift(`${a.gun.name} (${a.gun.rounds.toLocaleString('en')} rounds)`); if (a.jam) l.push('cameras, electronic jammer'); return l.join(', '); };
  FS.arms = { PLANES, of, line };
})();
