// Career: a war over the real bases of this world. Only the rules live here: days, orders, the front, ranks, planes, saving. main.js draws the page
// and flies the orders. One war per world. A sortie is an ordinary mission object with `war: true`, made by plan().
(function () {
  'use strict';
  const RANKS = [[0, 'Lieutenant'], [400, 'Captain'], [1000, 'Major'], [1900, 'Lieutenant Colonel'], [3000, 'Colonel'], [4500, 'General']];
  // [price, rank needed]. Every country has a reserve plane that is always there. The C-130 is lent for supply flights
  const SHOP = { a10: [200, 0], f16: [220, 0], mig21: [120, 0], gripen: [240, 1], fa18: [260, 1], mig29: [240, 1], f15: [300, 1], mirage: [260, 1], f14: [330, 2], su27: [330, 2], typhoon: [380, 2], rafale: [380, 2], f117: [450, 2], f35: [560, 3], f22: [720, 4] };
  // fly: what it buys at the normal price (others cost 40 % more), start: planes at the beginning, spare: the reserve, foe: what comes at you when it is the enemy
  const COUNTRIES = {
    usa: { name: 'United States', fly: ['f16', 'a10', 'fa18', 'f15', 'f14', 'f117', 'f35', 'f22'], start: { f16: 2, a10: 1 }, spare: 'f4', foe: ['f16', 'f15', 'fa18'] }, russia: { name: 'Russia', fly: ['mig21', 'mig29', 'su27'], start: { su27: 2, mig21: 1 }, spare: 'mig29', foe: ['su27', 'mig29', 'mig21'] },
    china: { name: 'China', fly: ['mig21', 'su27'], start: { mig21: 2 }, spare: 'su27', foe: ['su27', 'mig21'] }, uk: { name: 'United Kingdom', fly: ['typhoon', 'f35'], start: { typhoon: 2 }, spare: 'f4', foe: ['typhoon', 'f4'] }, germany: { name: 'Germany', fly: ['typhoon', 'mig29', 'f35'], start: { typhoon: 1, mig29: 1 }, spare: 'f4', foe: ['typhoon', 'mig29'] },
    france: { name: 'France', fly: ['mirage', 'rafale'], start: { rafale: 2 }, spare: 'mirage', foe: ['rafale', 'mirage'] }, italy: { name: 'Italy', fly: ['typhoon', 'f35'], start: { typhoon: 2 }, spare: 'f16', foe: ['typhoon', 'f16'] }, spain: { name: 'Spain', fly: ['fa18', 'typhoon'], start: { fa18: 2, typhoon: 1 }, spare: 'mirage', foe: ['fa18', 'typhoon'] },
    sweden: { name: 'Sweden', fly: ['gripen'], start: {}, spare: 'gripen', foe: ['gripen'] }, finland: { name: 'Finland', fly: ['fa18', 'mig21', 'f35'], start: { mig21: 2 }, spare: 'fa18', foe: ['fa18', 'mig21'] }, poland: { name: 'Poland', fly: ['f16', 'mig29', 'f35'], start: { f16: 2 }, spare: 'mig29', foe: ['f16', 'mig29'] }, greece: { name: 'Greece', fly: ['f16', 'mirage', 'rafale'], start: { f16: 2, mirage: 1 }, spare: 'f4', foe: ['f16', 'mirage', 'rafale'] },
    turkey: { name: 'Turkey', fly: ['f16'], start: { f16: 3 }, spare: 'f4', foe: ['f16', 'f4'] }, india: { name: 'India', fly: ['mig21', 'mig29', 'mirage', 'su27', 'rafale'], start: { mirage: 2, mig21: 1 }, spare: 'mig29', foe: ['su27', 'mig29', 'mirage'] }, japan: { name: 'Japan', fly: ['f15', 'f35'], start: { f15: 2 }, spare: 'f4', foe: ['f15', 'f4'] }, korea: { name: 'South Korea', fly: ['f16', 'f15', 'f35'], start: { f16: 2, f15: 1 }, spare: 'f4', foe: ['f15', 'f16', 'f4'] },
  };
  if (FS.fleet) { Object.assign(SHOP, FS.fleet.SHOP); for (const k in FS.fleet.WAR) { const [fly, start, spare, foe] = FS.fleet.WAR[k], C = COUNTRIES[k]; C.fly = fly.concat(C.fly); if (start) C.start = start; if (spare) C.spare = spare; if (foe) C.foe = foe; } }          // the planes of fleet.js
  const spare = () => COUNTRIES[c.us].spare, price = k => [Math.round(SHOP[k][0] * (COUNTRIES[c.us].fly.includes(k) ? 1 : 1.4) / 10) * 10, SHOP[k][1]];
  // Planes without a gun and without ground weapons cannot do every order
  const able = (k, q) => { const p = FS.arms && FS.arms.PLANES[k]; return !p || !!p.gun || !['strike', 'sead', 'column'].includes(q.kind) || (p.load || []).some(l => ['ground', 'tv', 'bomb', 'laser'].includes(l[0])); };
  const LIFT = 'c130', PAY = { strike: 130, cap: 95, sead: 105, column: 80, recon: 60, defend: 140, supply: 65 }, FULL = 100;
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), away = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  let W = null, home = null, key = '', c = null;
  const port = id => { const [i, j] = id.split(',').map(Number); return W.airportInCell(i, j); };
  const rnd = k => FS.C.hash2f(c.day * 13 + k, c.salt, 7717);
  const side = s => c.bases.filter(b => b.side === s), base = id => c.bases.find(b => b.id === id);
  const save = () => { try { if (c) localStorage.setItem(key, JSON.stringify(c)); else localStorage.removeItem(key); } catch (e) { /* private mode: the war lasts until the page closes */ } };
  const say = t => { c.news.unshift([c.day, t]); c.news.length = Math.min(c.news.length, 14); };
  const award = t => { if (!c.awards.includes(t)) { c.awards.push(t); say(`You are awarded: ${t}.`); } };
  const rank = () => { let r = 0; RANKS.forEach((q, i) => { if (c.xp >= q[0]) r = i; }); return r; };

  function start(salt, us, them) {
    if (!COUNTRIES[us]) us = 'usa'; if (!COUNTRIES[them] || them === us) them = us === 'russia' ? 'usa' : 'russia';
    const all = W.airportsNear(home.x, home.z, 130000, []).filter(a => !a.ship && W.baseOf(a)).sort((a, b) => away(a, home) - away(b, home));
    const take = (s, n) => all.filter(a => W.baseOf(a) === s).slice(0, n).map(a => ({ id: a.id, name: a.name, x: a.x, z: a.z, side: s, hp: FULL }));
    const ours = take('friend', 4), theirs = take('enemy', 6); if (!ours.length || !theirs.length) return false;
    c = { v: 1, us, them, salt: salt === undefined ? Math.floor(Math.random() * 1e6) : salt, day: 1, xp: 0, sp: Object.keys(COUNTRIES[us].start).length ? 150 : 400, air: 60, sam: 60, bases: ours.concat(theirs), planes: Object.assign({}, COUNTRIES[us].start), kills: 0, razed: 0, flown: 0, won: 0, lost: 0, news: [], awards: [], attack: null, intel: null, over: '', busy: null };
    say(`${COUNTRIES[us].name} and ${COUNTRIES[them].name} are at war. ${theirs.length} enemy bases stand against ${ours.length} of ours.`); save(); return true;
  }
  // What a broken or foreign entry must not be able to do: crash the menu
  function load() {
    try {
      const q = JSON.parse(localStorage.getItem(key) || 'null'); c = null; if (!q || q.v !== 1 || !Array.isArray(q.bases) || !q.bases.length) return;
      if (!COUNTRIES[q.us]) q.us = 'usa'; if (!COUNTRIES[q.them] || q.them === q.us) q.them = q.us === 'russia' ? 'usa' : 'russia';          // wars from before there were countries
      const num = ['salt', 'day', 'xp', 'sp', 'air', 'sam', 'kills', 'razed', 'flown', 'won', 'lost']; if (!num.every(k => Number.isFinite(q[k]))) return;
      if (!q.bases.every(b => b && /^-?\d+,-?\d+$/.test(b.id) && ['friend', 'enemy', 'lost'].includes(b.side) && Number.isFinite(b.hp) && Number.isFinite(b.x + b.z) && port(b.id))) return;
      const planes = {}; for (const k in q.planes || {}) if (SHOP[k] && q.planes[k] > 0) planes[k] = Math.min(99, Math.floor(q.planes[k]));
      c = Object.assign(q, { planes, news: (Array.isArray(q.news) ? q.news : []).filter(n => Array.isArray(n)).map(n => [+n[0] || 1, String(n[1]).slice(0, 200)]), awards: (Array.isArray(q.awards) ? q.awards : []).map(a => String(a).slice(0, 40)), over: ['won', 'lost'].includes(q.over) ? q.over : '' });
      if (c.attack && !base(c.attack)) c.attack = null; if (c.intel && !base(c.intel)) c.intel = null;
      if (c.busy) { c.busy = null; say('The last sortie was broken off.'); night(); save(); }
    } catch (e) { c = null; }
  }

  const nearest = (b, list) => list.slice().sort((p, q) => away(p, b) - away(q, b))[0] || null;
  // Enemy bases in the order in which the front reaches them
  const front = () => { const f = side('friend'); return side('enemy').map(b => [Math.min(...f.map(q => away(q, b))), b]).sort((a, b) => a[0] - b[0]).map(q => q[1]); };

  // Today's orders. The same day always gives the same list
  function orders() {
    if (!c || c.over) return []; const l = [], f = front(), T = f[0], U = f[1], hour = [6.5, 8, 10, 12, 14.5, 16.5, 18.2, 22][Math.floor(rnd(1) * 8)], add = (id, kind, name, b, text, good) => l.push({ id, kind, name, base: b.id, text, good: good.concat(FS.fleet ? kind === 'supply' ? [] : ['strike', 'sead', 'column'].includes(kind) ? FS.fleet.HIT : FS.fleet.AIR : []), hour, storm: kind !== 'defend' && rnd(2) < 0.15, pay: PAY[kind] });
    if (c.attack) { const b = base(c.attack); add('defend', 'defend', `Defend ${b.name}`, b, 'Enemy fighters are on the way to this base of ours. Shoot down three in five minutes, or it gets hit hard.', ['f22', 'f15', 'su27', 'typhoon', 'rafale', 'gripen', 'mig29', 'mirage', 'f16', 'mig21']); }
    const strike = (id, b) => add(id, 'strike', `Strike ${b.name}`, b, `Destroy four targets on this base, then get out. ${c.intel === b.id ? 'Our pictures show where to hit: this strike counts more. ' : ''}${c.sam > 45 ? 'Its anti-air is strong.' : 'Its anti-air is weak.'} Destroy all shelters and the headquarters and it falls at once.`, ['a10', 'fa18', 'f16', 'f35', 'rafale', 'typhoon', 'gripen', 'f117', 'f4']);
    strike('strike', T); if (U) strike('strike2', U);
    if (c.air > 8) add('cap', 'cap', 'Clear the sky', T, `Shoot down ${c.air > 60 ? 3 : 2} fighters near the front. Fewer enemy fighters means fewer attacks on our bases.`, ['f22', 'f15', 'su27', 'typhoon', 'rafale', 'gripen', 'mig29', 'mirage', 'f16', 'mig21']);
    if (c.sam > 8) { const long = rnd(3) < 0.6; add(long ? 'sead' : 'guns', 'sead', long ? 'Blind the missiles' : 'Silence the guns', T, long ? 'Destroy the radar of a long-range missile site. Stay below 120 metres on the way in.' : 'Destroy the guns that cover the way to the front.', ['f16', 'a10', 'fa18', 'f35', 'rafale', 'gripen', 'typhoon', 'f117']); }
    if (rnd(4) < 0.5) add('column', 'column', 'Stop the column', T, 'Supplies roll toward the enemy base. Destroy at least five vehicles.', ['a10', 'f16', 'fa18', 'rafale', 'gripen', 'typhoon', 'f4']);
    else if (c.intel !== T.id) add('recon', 'recon', `Photograph ${T.name}`, T, 'Fly over the enemy base below 1,500 metres and come out alive. The next strike there counts more.', ['f22', 'f35', 'f15', 'su27', 'typhoon', 'rafale', 'gripen', 'mirage', 'f16', 'mig29']);
    const weak = side('friend').filter(b => b.hp < 75 && b.id !== c.attack).sort((a, b) => a.hp - b.hp)[0]; if (weak) add('supply', 'supply', `Supply ${weak.name}`, weak, 'Fly a C-130 with building material there and drop it over the runway, below 400 metres.', [LIFT]);
    return l;
  }
  const garage = q => q.kind === 'supply' ? [LIFT] : Object.keys(SHOP).filter(k => c.planes[k] > 0 && k !== spare()).concat(spare()).filter(k => able(k, q));

  // The mission object and the start of the flight. fromRunway: from our nearest base instead of close to the target
  function plan(q, plane, fromRunway) {
    const b = base(q.base), P = port(b.id), ours = nearest(b, side('friend').filter(f => f !== b)) || side('friend')[0], A = port(ours.id), own = b.side === 'friend';
    const dx = ours === b ? 1 : ours.x - b.x, dz = ours === b ? 0 : ours.z - b.z, d = Math.hypot(dx, dz) || 1, far = Math.min(Math.max(d * 0.5, 9000), { strike: 15000, recon: 14000, supply: 11000, defend: 3000 }[q.kind] || 12000) * (q.kind === 'defend' ? 0.35 : 1);
    const x = b.x + dx / d * far, z = b.z + dz / d * far, hdg = (Math.atan2(b.x - x, -(b.z - z)) * 180 / Math.PI + 360) % 360, out = { x: b.x, z: b.z, name: b.name, km: 8 };
    const n = c.air > 60 ? 3 : 2, steps = { strike: [['base', { port: P, n: 4 }], ['leave', out]], cap: [['down', { n }]], defend: [['down', { n: 3, time: 300, port: P }]],
      sead: [q.id === 'guns' ? ['strike', { site: 'aaa', km: 8, need: 'gun', what: 'guns' }] : ['strike', { site: 'long', km: 10, need: 'radar', what: 'radar' }]], column: [['strike', { site: 'column', km: 7, n: 5, what: 'vehicles' }]],
      recon: [['over', { x: P.x, y: P.y, z: P.z, name: b.name, up: 1500 }], ['leave', out]], supply: [['drop', { at: P, what: 'building material' }]] }[q.kind];
    const run = !!fromRunway && !own, m = { id: 'war-' + c.day + '-' + q.id, war: true, cat: 'War', name: q.name, plane, at: run ? 'runway' : 'air', hour: q.hour, storm: q.storm, armed: plane !== LIFT, flak: c.sam > 8, text: q.text, steps: (run ? [['takeoff']] : []).concat(steps), field: A };
    return { m, opts: run ? { mission: m.id, type: plane, airport: A, mode: 'runway' } : { mission: m.id, type: plane, airport: null, mode: 'air', x, z, hdg, up: q.kind === 'supply' ? 0 : 500 } };
  }
  function begin(q, plane) { c.busy = { id: q.id, plane }; save(); }

  // The other side moves
  function night() {
    if (c.attack) {
      const b = base(c.attack), dmg = Math.round(20 + c.air * 0.4); c.attack = null; b.hp = Math.max(0, b.hp - dmg);
      if (b.hp <= 0) { b.side = 'lost'; say(`${b.name} is lost.`); } else say(`${b.name} was attacked and is down to ${b.hp} %.`);
    }
    c.day++; c.air = clamp(c.air + 3, 0, 100); c.sam = clamp(c.sam + 2, 0, 100);
    for (const b of c.bases) if (b.side !== 'lost') b.hp = clamp(b.hp + 2, 0, FULL);
    if (!side('friend').length) { c.over = 'lost'; say('Our last base has fallen. The war is lost.'); return; }
    if (!side('enemy').length) { c.over = 'won'; c.xp += 500; say('The last enemy base has fallen. The war is won!'); award('Victory medal'); return; }
    if (rnd(9) < 0.08 + c.air / 200) { const e = side('enemy'), l = side('friend').map(b => [Math.min(...e.map(q => away(q, b))), b]).sort((a, b) => a[0] - b[0]), b = l[Math.min(l.length - 1, rnd(10) < 0.65 ? 0 : 1)][1]; c.attack = b.id; say(`Enemy fighters gather near ${b.name}. Defend it today, or it takes the hit.`); }
  }
  function take(b) { b.side = 'friend'; b.hp = 50; c.sp += 150; say(`${b.name} has fallen and is ours now. 150 points for new planes.`); award('Conqueror of a base'); if (c.intel === b.id) c.intel = null; }

  // r: { ok, medal, kills, razed, end: 'home' | 'aborted' | 'ejected' | 'crashed', fell: the base was destroyed completely, whole: 0..1 }. Returns what the page shows
  function report(q, plane, r) {
    const b = base(q.base), before = rank(), lines = []; c.busy = null; c.flown++; c.kills += r.kills; c.razed += r.razed;
    let pay = Math.round((r.ok ? q.pay * (r.medal === 'Gold' ? 1.25 : 1) : 0) + (r.kills * 20 + r.razed * 5) * (r.end === 'aborted' ? 0.5 : 1)); if (q.storm && r.ok) pay += 25; c.xp += pay; c.sp += pay;
    if (r.ok) {
      c.won++;
      if (q.kind === 'strike') { const hit = Math.round((52 + Math.min(12, r.razed)) * (c.intel === b.id ? 1.4 : 1)); if (c.intel === b.id) c.intel = null; b.hp = Math.max(0, b.hp - hit); if (b.hp > 0 && !r.fell) lines.push(`${b.name} hit: ${b.hp} % left.`); }
      if (q.kind === 'cap') { c.air = Math.max(0, c.air - 20); lines.push('The enemy has fewer fighters.'); }
      if (q.kind === 'sead') { c.sam = Math.max(0, c.sam - 24); lines.push('Enemy anti-air is weaker.'); }
      if (q.kind === 'column') { b.hp = Math.max(8, b.hp - 22); c.air = Math.max(0, c.air - 5); lines.push(`${b.name} gets no supplies: ${b.hp} % left.`); }
      if (q.kind === 'recon') { c.intel = b.id; lines.push(`The next strike on ${b.name} counts more.`); }
      if (q.kind === 'defend') { c.attack = null; c.air = Math.max(0, c.air - 14); lines.push(`${b.name} is safe.`); award('Defender'); }
      if (q.kind === 'supply') { b.hp = Math.min(FULL, b.hp + 40); lines.push(`${b.name} is back at ${b.hp} %.`); }
    } else { if (q.kind === 'cap' || q.kind === 'defend') c.air = Math.max(0, c.air - r.kills * 5); if (q.kind === 'strike') b.hp = Math.max(6, b.hp - r.razed * 4); }
    if (b.side === 'enemy' && (r.fell || r.ok && b.hp <= 0)) { take(b); lines.push(`${b.name} is ours!`); }
    const gone = r.end === 'ejected' || r.end === 'crashed', own = plane !== spare() && plane !== LIFT;
    if (gone) { c.lost++; if (own) { c.planes[plane] = Math.max(0, (c.planes[plane] || 0) - 1); lines.push(`Plane lost. ${c.planes[plane]} of this type left.`); } else lines.push('Plane lost. The squadron finds another one.'); }
    say(`${q.name}: ${r.ok ? 'done' : 'failed'}${r.kills ? `, ${r.kills} shot down` : ''}${r.razed ? `, ${r.razed} targets destroyed` : ''}.`);
    if (c.kills >= 5) award('Ace'); if (c.kills >= 20) award('Ace of aces'); if (c.razed >= 50) award('Tank and bunker breaker');
    night(); if (r.end === 'crashed' && !c.over) { lines.push('You spent a day in hospital. Eject next time and you fly again at once.'); night(); }
    const now = rank(); if (now > before) { lines.push(`Promoted to ${RANKS[now][1]}.`); say(`You are now ${RANKS[now][1]}.`); } save(); return { pay, lines };
  }

  FS.career = {
    COUNTRIES, spare, price, stock: () => Object.keys(SHOP).filter(k => k !== spare()).sort((a, b) => COUNTRIES[c.us].fly.includes(b) - COUNTRIES[c.us].fly.includes(a)), fleets: () => [COUNTRIES[c.them].foe, COUNTRIES[c.us].foe], LIFT, RANKS, create(o) { W = o.world; home = o.home; key = 'flight-sim-career:' + o.seed; load(); },
    get now() { return c; }, start, stop() { c = null; save(); }, orders, garage, plan, begin, report, rank, rankName: () => RANKS[rank()][1], nextRank: () => RANKS[rank() + 1] || null, base, port,
    front: () => front().map(b => b.id), fallen: () => c.bases.filter(b => b.side === 'friend' && W.baseOf(port(b.id)) === 'enemy').map(b => b.id),
    canBuy: k => !!SHOP[k] && c.sp >= price(k)[0] && rank() >= SHOP[k][1], buy(k) { if (!this.canBuy(k)) return false; c.sp -= price(k)[0]; c.planes[k] = (c.planes[k] || 0) + 1; save(); return true; },
  };
})();
