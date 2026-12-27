// What makes every flight count: points with a word on the screen, streaks, and planes that open one after the other. Kept in the browser.
// main.js calls the hooks; nothing here touches the flight itself
(function () {
  'use strict';
  const KEY = 'flight-sim-fun', FREE = ['prop', 'sport', 'twin', 'extra', 'beaver', 'spitfire', 'f16', 'a320', 'c130'];
  // Points in all that a plane needs. Points are never spent: they only grow
  const NEED = { sr22: 200, caravan: 300, b737: 400, mig21: 500, mustang: 600, crj: 600, atr72: 700, bf109: 900, pc12: 900, a10: 1100, kingair: 1200, f4: 1400, lightning: 1600, b787: 1800, fa18: 2000, g650: 2200, mirage: 2500, b777: 2800, gripen: 3200, mig29: 3700, b747: 4000, f15: 4600, f14: 5200, a380: 5600, f117: 6200, typhoon: 7000, su27: 7800, rafale: 8600, b1: 9500, concorde: 10500, f35: 11500, b52: 12500, b2: 14000, f22: 16000, sr71: 18000 }; if (FS.fleet) Object.assign(NEED, FS.fleet.NEED);
  const D = { pts: 0, all: false, streak: 0, daily: {}, aces: {}, from: false };
  try { const o = JSON.parse(localStorage.getItem(KEY) || '{}'); if (Number.isFinite(o.pts)) D.pts = Math.max(0, Math.floor(o.pts)); D.all = o.all === true; D.from = o.from === true; if (Number.isFinite(o.streak)) D.streak = o.streak; for (const k of ['daily', 'aces']) if (o[k] && typeof o[k] === 'object') for (const q in o[k]) if (Number.isFinite(o[k][q])) D[k][String(q).slice(0, 20)] = o[k][q]; } catch (e) { /* nothing kept */ }
  // Experience: the same points, as levels. Level n begins at 75 n (n - 1)
  const NATO = ['Alfa', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot', 'Golf', 'Hotel', 'India', 'Juliett', 'Kilo', 'Lima', 'Mike', 'November', 'Oscar', 'Papa', 'Quebec', 'Romeo', 'Sierra', 'Tango', 'Uniform', 'Victor', 'Whiskey', 'X-ray', 'Yankee', 'Zulu'];
  const TITLES = [[1, 'Cadet'], [3, 'Airman'], [5, 'Sergeant'], [7, 'Lieutenant'], [10, 'Captain'], [13, 'Major'], [16, 'Lieutenant Colonel'], [19, 'Colonel'], [23, 'General']], from = n => 75 * n * (n - 1);
  const level = p => { const n = Math.max(1, Math.floor((1 + Math.sqrt(1 + 4 * (p === undefined ? D.pts : p) / 75)) / 2 + 1e-9)); return { n, title: TITLES.filter(t => n >= t[0]).pop()[1], at: from(n), next: from(n + 1), share: ((p === undefined ? D.pts : p) - from(n)) / (from(n + 1) - from(n)) }; };
  let o = null, row = 0, rowT = 0, lowT = 0, near = 0, chased = 0, chaseHp = 100, box = null, soon = 0;
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(D)); } catch (e) { /* private mode */ } };
  const has = k => D.all || !NEED[k] || D.pts >= NEED[k];
  // The next plane to open: [key, points needed]
  const next = () => { let b = null; for (const k in NEED) if (D.pts < NEED[k] && (!b || NEED[k] < b[1])) b = [k, NEED[k]]; return D.all ? null : b; };
  function pop(text, n) {
    if (!box) box = document.getElementById('pops'); if (!box || !document.createElement) return; const e = document.createElement('div'), b = document.createElement('b'); b.textContent = n ? '+' + n : ''; e.append(b, ' ' + text); box.append(e); while (box.children.length > 4) box.firstElementChild.remove(); setTimeout(() => e.remove && e.remove(), 2600);
  }
  function add(n, why) {
    if (!(n > 0)) return; n = Math.round(n * (o && o.solo && o.solo() ? 1.5 : 1));          // alone against all pays half as much again
    const was = D.pts; D.pts += n; soon = 3; pop(why, n); { const a = level(was), b = level(); if (b.n > a.n) { o.news(b.title !== a.title ? `Promoted to ${b.title}` : `Level ${b.n}`, b.title !== a.title ? `Level ${b.n}` : b.title); o.beep(); } }
    if (!D.all) for (const k in NEED) if (was < NEED[k] && D.pts >= NEED[k]) { o.news(`${o.nameOf(k)} unlocked`, 'It stands in the hangar'); o.beep(); }
  }
  FS.fun = {
    NATO, level, D, FREE, NEED, has, next, add, pop, save,
    create(opts) {
      o = opts; if (D.from) return; D.from = true; const b = o.book;                     // who played before gets the points for it
      D.pts += b.kills * 100 + b.razed * 25 + b.landings * 20 + Math.round(b.seconds / 60) * 3 + Object.values(b.medals).reduce((n, m) => n + ({ Gold: 300, Silver: 200, Bronze: 100 }[m.medal] || 0), 0); save();
    },
    everything(v) { D.all = !!v; save(); },
    kill(e) {
      row = rowT > 0 ? row + 1 : 1; rowT = 25; if (row > D.streak) D.streak = row; const boss = e && e.worth; add(boss || 100, boss ? `${e.title || e.name} is down` : `${e && e.name || 'Plane'} shot down`);
      if (row > 1) add(50 * (row - 1), ['', '', 'Two in a row', 'Three in a row', 'Four in a row', 'Five in a row, ace'][row] || `${row} in a row, unstoppable`);
    },
    raze(n) { add(25 * n, n > 1 ? `${n} targets destroyed` : 'Target destroyed'); },
    landed(l) { const [n, t] = l.sink < 0.8 ? [80, 'Butter landing'] : l.sink < 1.6 ? [50, 'Smooth landing'] : l.sink < 3 ? [25, 'Landed'] : [10, 'Down, somehow']; add(n, t); },
    // today's task: true when it is a new best
    today(date, score) { const best = D.daily[date] || 0; if (score > best) D.daily[date] = score; const l = Object.keys(D.daily).sort(); while (l.length > 60) delete D.daily[l.shift()]; add(Math.round(score / 40), 'Daily challenge'); save(); return score > best; },
    medal(m) { add({ Gold: 300, Silver: 200, Bronze: 100 }[m] || 0, `${m} medal`); },
    reset() { row = 0; rowT = 0; lowT = 0; chased = 0; },
    // Every frame of a flight: low flying, close passes, missiles that missed
    tick(dt, S, C) {
      if (soon > 0 && (soon -= dt) <= 0) save(); if (rowT > 0) rowT -= dt; if (near > 0) near -= dt; if (S.crashed || S.onGround) { lowT = 0; return; }
      if (S.agl < 28 && S.tas > 110 && !(S.gearPos > 0.5 && S.spec.RETRACT)) { if ((lowT += dt) > 4) { lowT = 0; add(S.agl < 14 ? 40 : 20, S.agl < 14 ? 'Grass cutter' : 'Low flying'); } } else lowT = Math.max(0, lowT - dt * 2);
      if (near <= 0) for (const L of [C.enemies, C.pals]) for (const e of L) if (e.alive && e.show && near <= 0) { const dx = e.p.x - S.p.x, dy = e.p.y - S.p.y, dz = e.p.z - S.p.z, d = Math.hypot(dx, dy, dz); if (d < 42 && Math.hypot(e.v.x - S.v.x, e.v.y - S.v.y, e.v.z - S.v.z) > 90) { near = 5; add(40, `Close pass, ${Math.round(d)} m`); } }
      const m = C.incoming; if (m < 2500) { if (!chased) chaseHp = C.hp; chased = 1.2; } else if (chased > 0 && m > 1e8 && (chased -= dt) <= 0) { chased = 0; if (C.hp >= chaseHp - 1) add(30, 'Missile dodged'); }
    },
  };
})();
