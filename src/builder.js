// The plane builder: a page in the menu where you choose parts and sizes. One plan (a flat list of numbers and choices) becomes one line of
// measurements for the generators in hangar.js, so an own plane has the same shapes and the same flight model as all the others.
// Speeds are never typed in: drag, power and weight come from the plan, and the flight model says how fast that is.
// Plans are kept in localStorage (flight-sim-own), at most 12, as planes with the keys own1..own12. own0 is the one on the drawing board.
(function () {
  'use strict';
  const D = FS.craft.D, F = FS.flight, SPECS = F.SPECS, A = FS.arms, H = FS.hangar, STORE = 'flight-sim-own', MOST = 12, GROUP = 'My planes';
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), RAD = Math.PI / 180, G = 9.81, RHO = 1.225, KT = 1.943844, tan = d => Math.tan(d * RAD), round = (x, s) => Math.round(x / s) * s;
  const say = (v, u) => `${(+v.toFixed(2)).toLocaleString('en')}${u ? (u === '°' ? '' : ' ') + u : ''}`;

  // ---------- what can be chosen ----------
  // Slider: [key, label, from, to, step, unit]. Choice: [key, label, [[value, text], ...]]. Yes or no: [key, label]
  const PAINT = ['Paint', [['c1', 'Main colour', '#'], ['c2', 'Second colour', '#'], ['c3', 'Marks', '#']]];
  const load = (guns, most) => ['Weapons', [['gun', 'Gun', guns], ['guns', 'Number of guns', 1, most, 1, ''], ['heat', 'Heat-seeking missiles', 0, 6, 2, ''], ['radar', 'Radar missiles', 0, 6, 2, ''], ['ground', 'Ground missiles', 0, 6, 2, ''], ['bombs', 'Bombs', 0, 6, 2, ''], ['bomb', 'Size of a bomb', [['227', '227 kg'], ['454', '454 kg']]]]];
  const KINDS = {
    fighter: ['Jet fighter', [
      ['Body', [['len', 'Length', 11, 23, 0.1, 'm'], ['wide', 'Body width', 1.3, 4, 0.05, 'm'], ['nose', 'Nose', [['sharp', 'Pointed'], ['slim', 'Long and slim'], ['flat', 'Flat, with an edge'], ['round', 'Round'], ['open', 'Intake in the nose']]], ['legs', 'Leg length', 0.5, 2, 0.05, 'm']]],
      ['Wing', [['plan', 'Layout', [['tail', 'Wing and tailplane'], ['delta', 'Delta wing'], ['canard', 'Delta with small front wings']]], ['span', 'Span', 6, 18, 0.1, 'm'], ['sweep', 'Sweep', 0, 65, 1, '°'], ['cr', 'Chord at the root', 1.8, 11, 0.1, 'm'], ['ct', 'Chord at the tip', 0.4, 4, 0.1, 'm'], ['wy', 'Wing height', -0.6, 0.6, 0.05, 'm']]],
      ['Tail', [['fins', 'Fins', [['1', 'One'], ['2', 'Two']]], ['fh', 'Fin height', 1.2, 4.2, 0.1, 'm']]],
      ['Engines', [['n', 'Engines', [['1', 'One'], ['2', 'Two']]], ['kn', 'Thrust, all engines', 25, 330, 1, 'kN'], ['ab', 'Afterburner'], ['intake', 'Air intakes', [['sides', 'Boxes at the sides'], ['cheeks', 'Slanted at the sides'], ['chin', 'Under the chin'], ['belly', 'Under the belly']]]]],
      ['Weight and limits', [['kg', 'Take-off weight', 3000, 45000, 100, 'kg'], ['g', 'Load limit', 4, 12, 0.5, 'g'], ['cobra', 'Can do the cobra']]],
      load([['none', 'None'], ['m61', '20 mm Vulcan'], ['mauser', '27 mm Mauser'], ['nexter', '30 mm Nexter'], ['defa', '30 mm DEFA'], ['gsh', '30 mm GSh-30-1'], ['gau8', '30 mm Avenger']], 2), PAINT]],
    small: ['Propeller plane', [
      ['Body', [['len', 'Length', 5.5, 16, 0.1, 'm'], ['wide', 'Body width', 0.85, 2, 0.05, 'm'], ['cab', 'Cockpit', [['bubble', 'Bubble canopy'], ['cabin', 'Closed cabin'], ['booms', 'Bubble between two tail booms']]], ['war', 'Warplane']]],
      ['Wing', [['shape', 'Shape', [['straight', 'Straight edges'], ['ellipse', 'Ellipse']]], ['span', 'Span', 6.5, 24, 0.1, 'm'], ['sweep', 'Sweep', 0, 20, 1, '°'], ['cr', 'Chord at the root', 0.9, 4, 0.05, 'm'], ['ct', 'Chord at the tip', 0.4, 3, 0.05, 'm'], ['high', 'Height', [['low', 'Under the body'], ['high', 'On top, with struts']]]]],
      ['Tail', [['stab', 'Tailplane span', 1.6, 8, 0.1, 'm'], ['fh', 'Fin height', 0.7, 3.2, 0.05, 'm'], ['tee', 'Tailplane on top of the fin']]],
      ['Engines', [['n', 'Engines', [['1', 'One'], ['2', 'Two']]], ['kw', 'Power, all engines', 45, 3500, 5, 'kW'], ['pr', 'Propeller diameter', 1.4, 4.2, 0.05, 'm'], ['blades', 'Blades', 2, 5, 1, '']]],
      ['Weight and wheels', [['kg', 'Take-off weight', 450, 12000, 10, 'kg'], ['wheels', 'Wheels', [['nose', 'Nose wheel'], ['tail', 'Tail wheel']]], ['up', 'Wheels fold away'], ['legs', 'Propeller to ground', 0.15, 0.9, 0.05, 'm']]],
      load([['none', 'None'], ['m2', '.50 cal Browning'], ['hispano', '20 mm Hispano'], ['mgff', '20 mm MG FF'], ['b303', '.303 Browning'], ['mg17', '7.9 mm MG 17'], ['defa', '30 mm DEFA']], 8), PAINT]],
    liner: ['Airliner or transport', [
      ['Body', [['len', 'Length', 14, 76, 0.5, 'm'], ['wide', 'Body width', 1.8, 7.2, 0.1, 'm'], ['use', 'Carries', [['people', 'Passengers'], ['cargo', 'Cargo, no windows']]], ['legs', 'Leg length', 0.7, 4, 0.1, 'm']]],
      ['Wing', [['span', 'Span', 14, 80, 0.5, 'm'], ['sweep', 'Sweep', 0, 40, 1, '°'], ['cr', 'Chord at the root', 1.8, 18, 0.1, 'm'], ['ct', 'Chord at the tip', 0.7, 5, 0.1, 'm'], ['high', 'Height', [['low', 'Under the body'], ['high', 'On top of the body']]], ['wl', 'Winglets']]],
      ['Tail', [['tail', 'Tailplane', [['low', 'On the body'], ['tee', 'On top of the fin']]], ['fh', 'Fin height', 2.5, 14, 0.1, 'm']]],
      ['Engines', [['n', 'Engines', [['jet2', 'Two jets under the wing'], ['jet4', 'Four jets under the wing'], ['tail2', 'Two jets at the tail'], ['prop2', 'Two propellers'], ['prop4', 'Four propellers']]], ['kn', 'Thrust of jets, all engines', 30, 1400, 5, 'kN'], ['kw', 'Power of propellers, all engines', 1000, 30000, 100, 'kW']]],
      ['Weight', [['kg', 'Take-off weight', 5000, 500000, 500, 'kg']]], PAINT]],
  };
  const fieldsOf = kind => KINDS[kind][1].flatMap(g => g[1]);

  // Ready-made starting points. The first of each kind also fills in whatever a saved plan does not say
  const START = {
    fighter: [
      ['Light fighter', { len: 14.6, wide: 1.9, nose: 'sharp', legs: 0.9, plan: 'tail', span: 9.4, sweep: 38, cr: 4.4, ct: 1.1, wy: 0, fins: '1', fh: 2.6, n: '1', kn: 110, ab: true, intake: 'chin', kg: 10500, g: 9, cobra: false, gun: 'm61', guns: 1, heat: 2, radar: 2, ground: 0, bombs: 0, bomb: '227', c1: '#6B757B', c2: '#929B9F', c3: '#24525B' }],
      ['Delta interceptor', { len: 14.8, wide: 1.9, nose: 'round', plan: 'delta', span: 8.8, sweep: 59, cr: 7.4, ct: 0.6, wy: -0.25, kn: 100, intake: 'cheeks', kg: 10200, gun: 'defa', guns: 2, c1: '#5D7285', c2: '#A9B4BA', c3: '#C2402F' }],
      ['Heavy twin', { len: 20.5, wide: 3.4, nose: 'slim', legs: 1.2, span: 13.8, sweep: 42, cr: 6.4, ct: 1.9, fins: '2', fh: 3, n: '2', kn: 240, intake: 'sides', kg: 22500, cobra: true, gun: 'gsh', heat: 4, radar: 4, c1: '#6E8CA0', c2: '#9DB2BC', c3: '#C2402F' }],
      ['Front-wing fighter', { len: 15.2, wide: 2.2, nose: 'round', plan: 'canard', span: 10.6, sweep: 48, cr: 6.4, ct: 0.9, fh: 2.8, n: '2', kn: 170, intake: 'belly', kg: 14500, cobra: true, gun: 'mauser', heat: 2, radar: 4, c1: '#7E878B', c2: '#959EA1', c3: '#8B2F2A' }],
      ['Early jet', { len: 11.4, wide: 1.6, nose: 'open', legs: 0.8, span: 10.4, sweep: 36, cr: 2.8, ct: 1.5, wy: 0, fh: 2.3, kn: 27, ab: false, kg: 5300, g: 7, gun: 'defa', guns: 2, heat: 0, radar: 0, c1: '#B4B9BB', c2: '#B4B9BB', c3: '#C2402F' }],
      ['Ground attacker', { len: 15.4, wide: 1.9, nose: 'round', legs: 1.3, span: 14.4, sweep: 18, cr: 4, ct: 2, wy: -0.2, fins: '2', fh: 2.6, n: '2', kn: 95, ab: false, intake: 'cheeks', kg: 16000, g: 7, gun: 'gau8', heat: 2, radar: 0, ground: 4, bombs: 2, c1: '#5B6347', c2: '#8E9A8C', c3: '#D9A63C' }],
    ],
    small: [
      ['Light plane', { len: 7.8, wide: 1.2, cab: 'cabin', war: false, shape: 'straight', span: 10.8, sweep: 0, cr: 1.6, ct: 1.1, high: 'low', stab: 3.6, fh: 1.35, tee: false, n: '1', kw: 150, pr: 1.95, blades: 2, kg: 1200, wheels: 'nose', up: false, legs: 0.3, gun: 'none', guns: 2, heat: 0, radar: 0, ground: 0, bombs: 0, bomb: '227', c1: '#ECEBE6', c2: '#2C4A6B', c3: '#E39A35' }],
      ['Racer', { len: 7.4, wide: 0.95, cab: 'bubble', span: 7.6, cr: 1.5, ct: 0.8, stab: 2.8, kw: 700, pr: 2.3, blades: 4, kg: 1450, wheels: 'tail', up: true, c1: '#C2402F', c2: '#ECEBE6', c3: '#D9B02E' }],
      ['Bush plane', { len: 8.6, wide: 1.3, span: 14, cr: 1.8, ct: 1.6, high: 'high', stab: 4.6, fh: 1.8, kw: 320, pr: 2.6, blades: 3, kg: 1700, wheels: 'tail', c1: '#D9A63C', c2: '#1F2A33', c3: '#1F2A33' }],
      ['War plane of 1943', { len: 9.6, wide: 1, cab: 'bubble', war: true, shape: 'ellipse', span: 11.4, cr: 2.7, ct: 1.1, stab: 3.8, fh: 1.4, kw: 1200, pr: 3.3, blades: 4, kg: 3600, wheels: 'tail', up: true, gun: 'hispano', guns: 4, c1: '#5B6347', c2: '#8E9A9C', c3: '#B8C24A' }],
      ['Two-boom fighter', { len: 11.4, wide: 1.05, cab: 'booms', war: true, span: 15.6, sweep: 4, cr: 3, ct: 1.1, stab: 5, fh: 1.5, n: '2', kw: 2200, pr: 3.3, blades: 3, kg: 7600, up: true, legs: 0.5, gun: 'm2', guns: 4, bombs: 2, c1: '#B4B9BB', c2: '#8E9498', c3: '#2C4A6B' }],
      ['Business twin', { len: 13, wide: 1.5, span: 16.6, cr: 2.1, ct: 1, stab: 5.4, fh: 2.3, tee: true, n: '2', kw: 1400, pr: 2.5, blades: 4, kg: 5600, up: true, c1: '#ECEBE6', c2: '#5A3F29', c3: '#B98534' }],
    ],
    liner: [
      ['Twin-jet airliner', { len: 38, wide: 3.9, use: 'people', legs: 1.2, span: 35, sweep: 25, cr: 7, ct: 1.6, high: 'low', wl: true, tail: 'low', fh: 6.4, n: 'jet2', kn: 240, kw: 8000, kg: 64000, c1: '#E9EAE8', c2: '#24525B', c3: '#E39A35' }],
      ['Business jet', { len: 24, wide: 2.3, span: 22, sweep: 30, cr: 4.6, ct: 1.3, tail: 'tee', fh: 3.4, n: 'tail2', kn: 90, kg: 20000, c1: '#ECEBE6', c2: '#1F2A33', c3: '#B98534' }],
      ['Four-engined jumbo', { len: 68, wide: 6.4, span: 63, sweep: 35, cr: 15.5, ct: 3.4, fh: 11, n: 'jet4', kn: 1040, kg: 290000, wl: false, c1: '#ECECE9', c2: '#8B2F2A', c3: '#B98534' }],
      ['Propeller transport', { len: 32, wide: 4.2, use: 'cargo', span: 39, sweep: 0, cr: 4.8, ct: 2.5, high: 'high', wl: false, fh: 7, n: 'prop4', kw: 13500, kg: 58000, c1: '#6B7364', c2: '#5F6758', c3: '#5F6758' }],
      ['Commuter', { len: 24, wide: 2.8, span: 25, sweep: 0, cr: 2.5, ct: 1.5, high: 'high', wl: false, tail: 'tee', fh: 4, n: 'prop2', kw: 3600, kg: 18000, c1: '#E9EAE8', c2: '#2C4A6B', c3: '#E39A35' }],
    ],
  };
  const fresh = (kind, i) => Object.assign({ kind, name: START[kind][i || 0][0] }, START[kind][0][1], START[kind][i || 0][1]);

  // Text from the storage or from the name field: printable, short, never empty
  const nameOk = t => String(t).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, '').trim().slice(0, 24).trim() || 'My plane';
  // A plan from anywhere made safe: every number finite and inside its range, every choice one of the list. null = not a plan
  function clean(o) {
    if (!o || typeof o !== 'object' || typeof o.kind !== 'string' || !Object.hasOwn(KINDS, o.kind) || typeof o.name !== 'string') return null;
    const p = fresh(o.kind); p.name = nameOk(o.name);
    for (const [k, , a, b, step] of fieldsOf(o.kind)) {
      if (!Object.hasOwn(o, k)) continue; const v = o[k];                        // older plans may lack something newer
      if (a === undefined) { if (typeof v !== 'boolean') return null; p[k] = v; }
      else if (a === '#') { if (typeof v !== 'string' || !/^#[0-9a-f]{6}$/i.test(v)) return null; p[k] = v; }
      else if (Array.isArray(a)) { if (!a.some(q => q[0] === v)) return null; p[k] = v; }
      else { if (typeof v !== 'number' || !Number.isFinite(v)) return null; p[k] = clamp(+(Math.round((v - a) / step) * step + a).toFixed(3), a, b); }
    }
    return p;
  }

  // ---------- from a plan to a line of measurements ----------
  const at = (rows, z, q) => { let i = 0; while (i < rows.length - 2 && rows[i + 1][0] < z) i++; const a = rows[i], b = rows[i + 1], k = clamp((z - a[0]) / (b[0] - a[0]), 0, 1); return a[q] + (b[q] - a[q]) * k; };
  const wideOf = rows => Math.max(...rows.map(r => r[1]));
  // Wing area with the part inside the body, as it is counted for real planes
  const area = (span, x0, cr, ct) => { const s = span / 2, m = (cr - ct) / (s - x0); return (cr + ct) * (s - x0) + (2 * cr + m * x0) * x0; };
  const dark = (hex, k) => '#' + [1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
  // A wish that cannot be built is moved to the nearest thing that can, and the page says so
  const fix = (N, p, k, v, why) => { if (Math.abs(v - p[k]) > 0.02 * Math.abs(p[k]) + 1e-6) N.push(why(v)); return v; };
  const least = (N, p, kg) => { kg = Math.ceil(kg / 10) * 10; if (p.kg < kg) N.push(`These parts alone weigh ${say(kg)} kg with some fuel, so that is its weight.`); return Math.max(p.kg, kg); };
  // How fast a propeller of this size pushes with this power. Drag and the push of the propeller must meet; [speed, pull there, pull standing still]
  function pull(kw, disc, M, S, CD0, KI) {
    const P = kw * 1000, W = M * G, drag = v => { const q = 0.5 * RHO * v * v * S, c = W / q; return q * (CD0 + KI * c * c); };
    const push = v => { let T = 0.8 * P / v; for (let i = 0; i < 6; i++) T = 0.87 * P / v * 2 / (1 + Math.sqrt(1 + T / (0.5 * RHO * v * v * disc))); return T; };
    let v = 210; while (v > 22 && push(v) < drag(v)) v -= 0.5;
    if (v <= 22) { let best = 1e9; for (let u = 22; u < 120; u++) if (drag(u) * u < best) { best = drag(u) * u; v = u; } }          // too weak to stay up at any speed: the pull at the best one
    return [v, push(v), 0.75 * Math.cbrt(2 * RHO * disc * P * P)];
  }

  // Shells carried by one gun, shots a second of one gun, kilograms of gun and of one shell (from memory, rounded)
  const GUNS = { m61: [500, 100, 115, 0.26], mauser: [150, 28, 100, 0.5], nexter: [125, 42, 120, 0.53], defa: [125, 30, 85, 0.44], gsh: [150, 25, 50, 0.83], gau8: [1100, 65, 290, 0.7], m2: [320, 13.3, 30, 0.12], hispano: [120, 11, 50, 0.26], mgff: [60, 9, 27, 0.2], b303: [350, 19, 11, 0.025], mg17: [500, 16.5, 12, 0.027] };
  const HANG = { heat: ['AIM-9 Sidewinder', 85], radar: ['AIM-120 AMRAAM', 152], ground: ['AGM-65 Maverick', 210], bomb: ['bomb', 0] };
  // What it takes along: the guns, and as many pairs under the wing as there is room for
  function weapons(p, N, tip) {
    const armed = p.kind === 'fighter' || p.war, out = { gun: null, n: 0, load: [], kg: 0 }; if (!armed) return out;
    const two = p.n === '2', most = p.kind === 'fighter' ? (p.gun === 'gau8' ? 1 : 2) : two ? 6 : 8;
    if (p.gun !== 'none') { out.gun = p.gun; out.n = Math.min(p.guns, most); if (p.kind === 'small' && !two || out.n > 2) out.n = Math.max(2, out.n - out.n % 2); if (out.n !== p.guns) N.push(`${out.n === 1 ? 'One gun' : out.n + ' guns'} of this kind fit${out.n === 1 ? 's' : ''} here.`); const q = GUNS[p.gun]; out.kg = out.n * (q[2] + q[0] * q[3]); }
    const root = Math.max(0.27 * tip, 1.15), room = clamp(Math.floor((0.84 * tip - root) / 0.62) + 1, 1, 5); let left = room, off = 0;
    for (const [k, kind] of [['heat', 'heat'], ['radar', 'radar'], ['ground', 'ground'], ['bombs', 'bomb']]) {
      const pairs = Math.min(p[k] >> 1, left), kg = kind === 'bomb' ? +p.bomb : HANG[kind][1]; left -= pairs; off += p[k] - pairs * 2; if (!pairs) continue;
      out.kg += pairs * 2 * (kg + 25); out.load.push([kind, pairs * 2, kind === 'bomb' ? `${kg} kg bomb` : HANG[kind][0], kind === 'bomb' ? kg : 0]);
    }
    if (off) N.push(`This wing has room for ${room * 2} missiles or bombs, so ${off} stay${off === 1 ? 's' : ''} at home.`);
    return out;
  }

  const LIKE = { sharp: 'f16', slim: 'f15', flat: 'f22', round: 'typhoon', open: 'f16' }, INTAKE = { sides: ['f15', 107, 0.9], cheeks: ['f22', 156, 0.92], chin: ['f16', 131, 0], belly: ['typhoon', 180, 0] };
  function jet(p, N) {
    const two = p.n === '2', base = D[LIKE[p.nose]], len = p.len, k = len / (base.body[base.body.length - 1][0] - base.body[0][0] + 0.9), nr = clamp(0.055 * Math.sqrt(p.kn / (two ? 2 : 1)), 0.3, 0.68), delta = p.plan !== 'tail';
    const W = fix(N, p, 'wide', Math.max(p.wide, 2 * Math.max(0.4 * wideOf(base.body) / at(base.body, base.eye[2], 1), nr * (two ? 2.05 : 1.3))), v => `The body is ${v.toFixed(2)} m wide, to hold the pilot and the engine${two ? 's' : ''}.`) / 2, x0 = W * (two ? 0.92 : 0.7);
    const span = fix(N, p, 'span', Math.max(p.span, 2 * x0 + 2.4), v => `A span of ${v.toFixed(1)} m is the least with this body.`), s = span / 2, cr = fix(N, p, 'cr', Math.min(p.cr, len * (delta ? 0.55 : 0.38)), v => `The root chord is ${v.toFixed(1)} m, more does not fit on this body${delta ? '' : ' before the tailplane'}.`), ct = fix(N, p, 'ct', Math.min(p.ct, cr), () => 'The tip chord is as long as the root chord.');
    const sweep = fix(N, p, 'sweep', Math.min(p.sweep, Math.floor(Math.atan(Math.max(0.05, 0.6 * len - ct) / (s - x0)) / RAD)), v => `The wing is swept ${v} degrees, more would put its tips behind the tail.`), S = area(span, x0, cr, ct), arm = weapons(p, N, s);
    // The tailplane sits at the end of the body: a wing that reaches it moves forward a little, and the tailplane goes under it
    let shift = 0, stabY; if (!delta) {
      const t = ct / cr, sw = tan(sweep), mac = 2 / 3 * cr * (1 + t + t * t) / (1 + t), le = 0.9 * k - 0.35 * mac - (s - x0) * (1 + 2 * t) / (3 * (1 + t)) * sw, ze = 0.355 * len, ks = 0.3 * span; let gap = -9;
      for (const x of [x0, ks]) if (x < s) gap = Math.max(gap, le + (x - x0) * sw + cr + (ct - cr) * (x - x0) / (s - x0) - (ze - 1.75 * k + (x / ks) * 1.4 * k) + 0.12);
      if (gap > 0) { shift = -Math.min(gap, 0.05 * len); if (gap > 0.05 * len) stabY = p.wy - 0.28; }
    }
    const x = len * W / S, WD = Math.cos(sweep * RAD) ** 2 * (0.02 + 0.06 * x), CD0 = clamp(0.0145 + 0.011 * x, 0.015, 0.032) + arm.load.reduce((n, l) => n + l[1], 0) * 0.0002, T = p.kn * 1000;
    const kg = least(N, p, (0.9 * (Math.sqrt(p.g / 9) * (45 * S + 330 * len * W) + (p.ab ? 12 : 16) * p.kn) + arm.kg) * 1.08 + 100);
    // Its top Mach number at 11 km, from thrust against drag; generator and flight model then use the same drag
    const sig = Math.exp(-11 / 9.6), ok = m => Math.pow(sig, 0.7) * T * (p.ab ? 1 + 0.5 * m * (1 - sig) : 1 - 0.2 * Math.sqrt(Math.min(m, 1))) > 0.5 * RHO * sig * (295 * m) ** 2 * S * (CD0 + WD * (1 - 0.35 * clamp((m - 1.2) / 0.8, 0, 1)));
    let m = 1.12; while (m < 2.5 && ok(m)) m += 0.01; const fast = m > 1.14, mach = fast ? m : clamp(0.84 + 0.0016 * sweep, 0.84, 0.94);
    const [from, ref, out] = INTAKE[p.intake], o = {
      name: p.name, two, like: LIKE[p.nose], len, w: W, span, S, kg: round(kg, 10), g: p.g, mil: p.ab ? T * 0.62 : T, ab: p.ab ? T : 0, mach, vne: fast ? 430 : 330, sweep, cr, ct, wy: p.wy, legs: p.legs, nr, sep: Math.max(nr * 1.04, W * 0.55), cd: CD0, shift, stabY, delta,
      in: p.nose === 'open' ? 'none' : from, inX: out ? W * out : 0, inSize: clamp(Math.sqrt(p.kn / (out ? 2 : 1) / ref) / k, 0.6, 1.2), open: p.nose === 'open' ? clamp(W * 0.6, 0.36, 0.6) : 0,
      canard: p.plan === 'canard' ? Math.min(Math.max(span * 0.48, W * 1.5 + 1.6), span * 0.7) : 0, tails: +p.fins, shelf: p.fins === '2', cant: p.nose === 'flat' ? 25 : 6, fh: p.fh, lerx: !delta && sweep < 50 && 0.9 * k - 0.35 * cr > -0.3 * len + 1.5, cobra: 1.65, look: [p.c1, p.c2, dark(p.c1, 0.88), p.c3],
    };
    return { gen: 'fighter', o, arm, legs: 'legs', after(K, d) {
      if (o.open) for (const r of d.body.slice(3)) { r[1] = Math.max(r[1], o.open * 1.16); if (r[0] < d.eye[2] - 1.5) r[3] = Math.max(r[3], o.open * 1.14); if (r[0] < 0) r[2] = Math.min(r[2], -o.open * 1.18); }       // no neck behind the intake
      if (fast) K.WD = WD; d.racks = [[0, 0, 0]];                              // no bay: what it carries hangs outside, on pylons that craft.js adds
      if (!p.cobra) K.COBRA = 0;
    }, pit: p.nose === 'open' ? 'mig21' : two ? 'f15' : 'f16' };
  }

  function light(p, N) {
    const two = p.n === '2', boom = p.cab === 'booms' && two, bubble = p.cab !== 'cabin', W = p.wide / 2, len = p.len, s = p.span / 2, high = p.high === 'high' && !boom, war = p.war;
    if (p.cab === 'booms' && !two) N.push('Two tail booms need two engines, so this one has a normal tail.');
    const cr = p.cr, ct = fix(N, p, 'ct', Math.min(p.ct, cr), () => 'The tip chord is as long as the root chord.'), x0 = high ? 0.12 : Math.max(0.35, W * 0.72);
    const pr = fix(N, p, 'pr', Math.min(p.pr, two ? 2 * (s * 0.62 - W - 0.15) : 9), v => `Propellers of ${v.toFixed(2)} m are the largest that fit between the body and the wing tips.`) / 2, px = two ? Math.max(W + pr + 0.15, s * 0.32) : 0;
    const S = area(p.span, x0, cr, ct) * (p.shape === 'ellipse' ? 0.9 : 1), arm = weapons(p, N, s), tw = p.wheels === 'tail' && !boom, x = len * W / S; if (p.wheels === 'tail' && boom) N.push('Between two tail booms there is no place for a tail wheel: it gets a nose wheel.');
    const CD0 = 0.0185 + 0.012 * Math.min(x, 1.2) + (p.up ? 0 : 0.005) + (high ? 0.003 : 0) + (two ? 0.002 : 0) + arm.load.reduce((n, l) => n + l[1], 0) * 0.0005, KI = 1 / (Math.PI * 0.78 * p.span * p.span / S);
    const kg = round(least(N, p, (0.9 * (22 * S + 0.75 * p.kw + (war ? 200 : 110) * len * W) + arm.kg) * 1.06 + 90), 10), [v, T, still] = pull(p.kw, (two ? 2 : 1) * Math.PI * pr * pr, kg, S, CD0, KI);
    const tall = bubble ? 1.12 * (0.7 + 0.6 * W) : W / 0.66 * 1.02, stab = p.stab, sc = 0.125 * len, C = S / p.span;
    // Tail: how much it steadies the nose. Vh, Vv: area of the tail times its distance, against the wing
    const Vh = stab * sc * 0.83 * 0.54 * len / (S * C), Vv = p.fh * 0.17 * len * 0.75 * 0.54 * len * (boom ? 2 : 1) / (S * p.span), firm = (0.6 * Vh - 0.08) / 0.28;
    const o = {
      name: p.name, cab: bubble ? 'sport' : 'twin', war: war && bubble, dials: war, len, span: p.span, S, kg, v, cr, ct, sweep: p.sweep, stab, fh: p.fh, tee: p.tee && !boom, pr, w: W, tall, blades: p.blades, tw, up: p.up, high, strut: high && s > 3 ? 0.5 : 0, cd: CD0, clear: p.legs,
      px: two ? px : 0, boom: boom ? px : 0, nose: boom ? 0.28 : two ? 0.4 : 0.37, eyeT: boom ? 0.28 : bubble ? (two ? 0.4 : 0.48) : 0, ellipse: p.shape === 'ellipse', rr: clamp(14 / p.span, 0.7, 2.4), turbo: p.kw > 450 && !war, colors: [p.c1, p.c2, p.c2, p.c3], cabEnd: 0.58,
    };
    return { gen: 'small', o, arm, legs: 'clear', firm, after(K, d) {
      K.TS = Math.min(T / 0.49, still); K.CMA = clamp(firm, 0.15, 1.25); K.CMQ *= clamp(Vh / 0.6, 0.4, 1.4); K.CNB *= clamp(Vv / 0.04, 0.3, 1.5);
      if (war && !bubble) { K.fighter = true; K.KIND = 'war'; }
      d.guns = undefined;
    }, pit: !bubble ? (two ? (W > 0.68 ? 'kingair' : 'twin') : high ? 'caravan' : W > 0.72 ? 'pc12' : 'sr22') : war ? (two ? 'lightning' : 'mustang') : 'sport' };
  }

  function big(p, N) {
    const len = p.len, r = fix(N, p, 'wide', Math.min(p.wide, len / 5.4), v => `The body is ${v.toFixed(1)} m wide, a wider one would be all nose and tail.`) / 2, prop = p.n.startsWith('prop'), four = p.n.endsWith('4'), rear = p.n === 'tail2', high = p.high === 'high', tee = p.tail === 'tee' || rear, x0 = high ? r * 0.3 : r * 0.78;
    const er = clamp(0.098 * Math.sqrt(p.kn / (four ? 4 : 2)), 0.45, 2.3), need = 2 * (r + (rear ? 1 : prop ? 1.6 : 2 * er + 0.3)) / (four ? 0.42 : 0.62), span = fix(N, p, 'span', Math.max(p.span, need), v => `A span of ${v.toFixed(1)} m is the least that keeps the engines clear of the body.`), s = span / 2;
    const cr = fix(N, p, 'cr', Math.min(p.cr, 0.27 * len), v => `The root chord is ${v.toFixed(1)} m, more does not fit on this body.`), ct = fix(N, p, 'ct', Math.min(p.ct, cr), () => 'The tip chord is as long as the root chord.'), sweep = fix(N, p, 'sweep', Math.min(p.sweep, Math.floor(Math.atan(Math.max(0.05, 0.42 * len - ct) / (s - x0)) / RAD)), v => `The wing is swept ${v} degrees, more would put its tips at the tail.`);
    if (rear && p.tail !== 'tee') N.push('With engines at the tail the tailplane goes on top of the fin.');
    const S = area(span, x0, cr, ct) * 0.92, x = 2 * len * r / S, CD0 = 0.0085 + 0.0052 * x + (prop ? 0.012 : 0), KI = 1 / (Math.PI * 0.8 * span * span / S), kn = prop ? p.kw * 0.02 : p.kn;
    const kg = round(least(N, p, 0.9 * (50 * S * (1 + S / 300) + 25 * kn + 260 * len * r) * 1.08 + 500), 100), q = clamp((r + er + 0.4) / s, 0.31, 0.5), q2 = Math.min(q + 0.28, 0.76), qp = [Math.max(four ? 0.27 : 0.3, (r + 1.3) / s)]; if (four) qp.push(Math.min(qp[0] + 0.25, 0.78));
    const pr = clamp(1.6 * Math.pow(p.kw / 1000 / (four ? 4 : 2), 0.25), 0.9, Math.min(qp[0] * s - r - 0.15, four ? (qp[1] - qp[0]) * s / 2 - 0.1 : 9)), air = prop ? pull(p.kw, (four ? 4 : 2) * Math.PI * pr * pr, kg, S, CD0, KI) : null, k = len / 37.5;
    const o = {
      name: p.name, len, r, span, S, kg, high, sweep, cr, ct, tee, wl: p.wl && !prop, fh: p.fh, stab: Math.max(0.36 * span, 2 * r), fc: Math.min(6.2 * k, p.fh * 1.25 + 1), sc: clamp(0.036 * len + 0.02 * span, 1.2, 0.15 * len), T: p.kn * 1000, mach: clamp(0.7 + 0.0055 * sweep, 0.7, 0.9), cd: CD0, legs: p.legs, cargo: p.use === 'cargo', yoke: true,
      prop: prop ? [qp, pr, air[0]] : 0, blades: four ? 4 : 6, eng: prop || rear ? 0 : four ? [[q, er, 3.4 * er], [q2, er, 3.4 * er]] : [[q, er, 3.4 * er]], tailEng: rear ? [er, 4.8 * er] : 0, colors: [p.c1, dark(p.c1, 0.8), p.c2, p.c3], airline: 9,
    };
    if (rear) { o.shift = 0.04 * len; o.mz = 0.055 * len; }
    return { gen: 'liner', o, arm: { load: [] }, legs: 'legs', after(K) { if (prop) K.TS = Math.min(air[1] / 0.49, air[2]); }, pit: prop ? (four ? 'c130' : 'atr72') : rear ? 'crj' : four ? 'b747' : 'a320' };
  }

  // ---------- guns: the muzzles lie on the skin, at the nose or in the front edge of the wing ----------
  function muzzles(p, d, arm) {
    const n = arm.n, out = [], bars = [], z0 = d.body[0][0], skin = (z, up, s) => { const b = at(d.body, z, 2), t = at(d.body, z, 3); return FS.craft.onSkin(d, z, b + (t - b) * up, s, 0.02); };
    const pair = (q, l, w) => { bars.push([q[0], q[1], q[2] + l, l, w]); out.push([-q[0], q[1], q[2]], q); }, w = clamp(A.SHELL[arm.gun].mm / 900, 0.012, 0.035);
    if (p.kind === 'small' && p.n === '1') {                                     // in the wings, outside the propeller
      const s = d.wing.b[0], a = Math.min(Math.max(d.props[0][3] * 0.86 + 0.15, d.wing.a[0] + 0.3), 0.7 * s), gap = Math.min(0.2, (0.88 * s - a) / 4);
      for (let i = 0; i < n / 2; i++) { const q = FS.craft.wingAt(d, a + i * gap); pair([a + i * gap, q[1], q[2] - 0.12], 0.12, w); }
    } else if (n === 1) { const z = d.eye[2] - (p.kind === 'fighter' ? 1.5 : 0.8), zz = Math.max(z, z0 + 0.6), y = at(d.body, zz, 2) - 0.02; out.push([0, y, zz - 0.12]); bars.push([0, y, zz, 0.12, arm.gun === 'gau8' ? 0.09 : w * 1.6]); }
    else { const z = p.kind === 'fighter' ? d.eye[2] - 1.1 : z0 + 0.75; for (let i = 0; i < n / 2; i++) { const q = skin(z + i * 0.22, [0.45, 0.25, 0.65][i], 1); pair([q[0], q[1], q[2] - 0.1], 0.1, w * 1.2); } }
    d.guns = bars; return out;
  }

  // ---------- one plane under one key ----------
  // Where the lowest hard part is above the ground when it stands on its wheels
  function clear(K) { const s = Math.sin(K.PITCH0 || 0), c = Math.cos(K.PITCH0 || 0); return K.GEAR_H + Math.min(...K.HULL.map(h => h.y * c - h.z * s)); }
  const PLAN = { fighter: jet, small: light, liner: big };
  function make(key, plan) {
    const p = clean(plan); if (!p) return null;
    const notes = [], b = PLAN[p.kind](p, notes); let K, d, longer = false;
    for (let i = 0; i < 12; i++) {                                              // longer legs until nothing but the wheels touches the ground
      H[b.gen](key, b.o); K = SPECS[key][0]; d = D[key];
      // Full power presses the nose wheel down, on a short plane with high engines by a lot: the propellers need that much more room
      const room = p.kind !== 'small' ? 0.3 : 0.12 + (K.TAILW ? 0 : Math.min(0.5, 0.6 * K.LEG_X * K.TS / (K.M * G) * K.GEAR_H / K.WHEELS[1].z)), c = clear(K), t = K.GEAR_H + (K.TAILW ? 1 : K.TAIL.y), wide = 0.62 * K.GEAR_H;
      // Quietly: wheels far enough apart not to tip over, and a tail wheel tall enough that the wing is not stalled while the plane stands
      let more = false; if (K.WHEELS[2].x < wide - 0.01) { b.o.gx = wide; more = true; }
      if (K.PITCH0 > 0.215) { b.o.tailUp = (b.o.tailUp || 0) + (tan(K.PITCH0 / RAD) - 0.21) * (K.WHEELS[0].z - K.WHEELS[1].z); more = true; }
      if (c >= room && t > 0.3) { if (more) continue; break; }
      b.o[b.legs] += Math.max(room - c, 0.35 - t, 0.02) + 0.02; if (!longer) notes.push('It got longer legs, or it would lie on the ground.'); longer = true;
    }
    b.after(K, d); d.own = true; K.S = +K.S.toFixed(2); K.B = +K.B.toFixed(1);
    SPECS[key][1] = F.arcade(K); if (K.fighter && K.jet && !p.cobra) SPECS[key][1].COBRA = 0;
    delete A.PLANES[key];
    if (b.arm.gun || b.arm.load.length) {
      const g = GUNS[b.arm.gun], m = g && muzzles(p, d, b.arm), label = g && fieldsOf(p.kind).find(f => f[0] === 'gun')[2].find(q => q[0] === b.arm.gun)[1];
      A.PLANES[key] = { role: 'Own design', load: b.arm.load }; if (g) A.PLANES[key].gun = A.gun(`${b.arm.n > 1 ? b.arm.n + ' × ' : ''}${label}`, [[b.arm.gun, g[0] * b.arm.n, g[1] * b.arm.n, m]], p.kind === 'small' ? { cool: 13 } : {});
    }
    FS.cockpits[key] = FS.cockpits[b.pit]; H.ABOUT[key] = `Your own ${KINDS[p.kind][0].toLowerCase()}, drawn in the plane builder.`;
    return { plan: p, notes, K, sum: judge(K, p, b) };
  }

  // What the flight model makes of it, and what will go wrong
  function judge(K, p, b) {
    const W = K.M * G, warn = [], jetK = K.jet, start = K.FLAP_START || 0, best = { top: 0, low: 0, up: 0 };
    for (const y of [0, jetK ? 11000 : 3000]) {                                  // speeds up until thrust and drag meet, or the airframe says stop
      const sig = Math.exp(-y / 9600); let v = K.Vs1 * 1.05 / Math.sqrt(sig), ok = false;
      for (; v < 900; v += 1) { const [T, X] = F.level(K, y, v); if (T < X) { if (ok) break; if (v * Math.sqrt(sig) > K.Vs1 * 2.5) break; continue; } ok = true; if (!y) best.up = Math.max(best.up, (T - X) * v / W); if (v * Math.sqrt(sig) >= K.Vne) break; }
      if (ok) { if (!y) best.low = v; if (v > best.top) { best.top = v; best.y = y; } }
    }
    // Take-off run on a paved runway, the same forces as in flight.js
    const go = K.VR * 1.06, CL = K.CL0 + K.FL[start]; let v = 0, x = 0, t = 0, roll = Infinity;
    for (; t < 150; t += 0.1) { const Q = 0.5 * RHO * v * v * K.S, X = Q * (K.CD0 + K.FD[start] + K.KI * 0.5 * CL * CL + (K.RETRACT ? 0.02 : 0)), a = (F.level(K, 0, Math.max(v, 1))[0] - X - 0.022 * Math.max(0, W - Q * CL)) / K.M; if (a < 0.12) break; v += a * 0.1; x += v * 0.1; if (v >= go) { roll = x * 1.25 + v * 2.5; break; } }
    const mz = K.WHEELS[1].z, tail = Math.atan2(K.GEAR_H + K.TAIL.y, K.TAIL.z - mz), low = clear(K);
    const flies = best.up > 0.8 && roll < Infinity;
    if (roll === Infinity) warn.push('Too heavy or too weak: it does not get fast enough to take off.');
    else if (roll > 2600) warn.push('It needs more runway than most airports have.');
    else if (roll > 1000 && !K.liner) warn.push('It needs a long runway.');
    if (roll < Infinity && best.up < 0.8) warn.push('Too heavy or too weak: it lifts off but cannot climb.'); else if (flies && best.up < 2.5) warn.push('It climbs very slowly.');
    if (b.firm < 0.25) warn.push('Unstable: the tailplane is too small for this wing, the nose will wander.'); else if (b.firm < 0.45) warn.push('Nervous: a larger tailplane would keep the nose steadier.');
    if (K.TAILW && K.VR > 56) warn.push('Fast for a tail wheel: it can swing round and tip over on take-off. A nose wheel is safer.');
    if (!K.TAILW && tail < (K.jet ? 0.1 : 0.13)) warn.push('Tail strike: it stands so low that the tail hits the ground when the nose comes up. Longer legs help.');
    if (low < 0.4 && K.jet || low < 0.2) warn.push(`Only ${Math.round(low * 100)} cm between the lowest part and the ground: land softly.`);
    if (K.Vs1 > (K.liner ? 95 : K.fighter && jetK ? 85 : 55)) warn.push('It stalls early: much weight on a small wing.');
    if (K.fighter && jetK && K.M / K.S > 700 && !warn.length) warn.push('Much weight on a small wing: it turns wide.');
    return { top: best.top, y: best.y, mach: best.top / Math.sqrt(401.87 * Math.max(216.65, 288.15 - 0.0065 * (best.y || 0))), stall: K.Vs1, push: F.level(K, 0, 1)[0] / W, load: K.M / K.S, g: K.fbw ? K.GMAX : 4, climb: best.up, roll, low, tail, flies, warn };
  }

  // ---------- the planes you keep ----------
  const kept = new Map(), LIST = []; H.GROUPS.push([GROUP, LIST]);
  const sort = () => { LIST.length = 0; for (let i = 1; i <= MOST; i++) if (kept.has('own' + i)) LIST.push('own' + i); };
  function add(id, plan) { let r = null; try { r = make(id, plan); } catch (e) { r = null; } if (r) kept.set(id, r.plan); return r; }
  // Takes over a list as it was stored: [{id, kind, name, ...}]. What does not check out is left out
  function use(list) {
    if (Array.isArray(list)) for (const o of list.slice(0, 50)) { const id = o && typeof o === 'object' && typeof o.id === 'string' && /^own([1-9]|1[0-2])$/.test(o.id) ? o.id : ''; if (id && !kept.has(id)) add(id, o); }
    sort(); return LIST;
  }
  function store() { try { localStorage.setItem(STORE, JSON.stringify(LIST.map(id => Object.assign({ id }, kept.get(id))))); return true; } catch (e) { return false; } }
  try { use(JSON.parse(localStorage.getItem(STORE) || '[]')); } catch (e) { sort(); }
  const free = () => { for (let i = 1; i <= MOST; i++) if (!kept.has('own' + i)) return 'own' + i; return ''; };
  // Returns the key, or nothing when all places are taken
  function keep(plan, id) { id = id || free(); if (!id || !add(id, plan)) return ''; sort(); store(); return id; }
  // The shape and flight data stay until the place is used again: a flight that waits behind the menu may still need them
  function remove(id) { kept.delete(id); sort(); store(); }

  // ---------- the page ----------
  // hooks from main.js: look(key) shows a plane behind the menu, waiting() = a flight is paused, ready(), fly(key), changed(key) after saving
  let hook = null, box = null, plan = fresh('fighter'), id = '', dirty = false, lastT = 0, cost = 0, res = null, told = '';
  const el = (tag, text, cls) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; };
  const clock = () => performance.now();
  // Numbers at once, the plane itself as often as this computer can: always when the slider is let go
  function touch(done) {
    res = make('own0', plan); dirty = true; sums();
    if (hook.waiting() || !done && clock() - lastT < Math.max(120, cost * 3)) return;
    const t = clock(); hook.look('own0'); dirty = false; lastT = clock(); cost = lastT - t;
  }
  function edit(from, asCopy) { const p = kept.get(from); if (!p) return; plan = Object.assign({}, p); id = asCopy ? '' : from; if (asCopy) plan.name = nameOk(p.name.slice(0, 19) + ' copy'); told = ''; }
  function start(kind, i, same) { plan = fresh(kind, i); if (!same) id = ''; told = ''; draw(); }
  function open() { draw(); }
  let sumBox = null, tellBox = null, go = null, put = null;
  function sums() {
    const s = res.sum, K = res.K; sumBox.textContent = ''; tellBox.textContent = '';
    const kt = v => `${Math.round(v * KT).toLocaleString('en')} kt`;
    for (const [n, v] of [['top speed' + (s.y ? ` at ${(Math.round(s.y / 100) * 100).toLocaleString('en')} m` : ''), s.top ? (s.mach > 0.75 ? `Mach ${s.mach.toFixed(2)}` : kt(s.top)) : 'none'], ['stall speed', kt(s.stall)], ['thrust to weight', s.push.toFixed(2)], ['wing loading', `${Math.round(s.load)} kg/m²`], ['load limit', `${s.g} g`], ['climb', s.climb > 0 ? `${(Math.round(s.climb * 196.85 / 100) * 100).toLocaleString('en')} ft/min` : 'none'], ['runway needed', s.roll < Infinity ? `${Math.ceil(s.roll / 50) * 50} m` : 'never lifts off'], ['weight', `${K.M.toLocaleString('en')} kg`]]) { const e = el('div'); e.append(el('b', v), el('span', n)); sumBox.append(e); }
    for (const w of s.warn) tellBox.append(el('p', w, 'bad')); for (const w of res.notes) tellBox.append(el('p', w)); if (!s.warn.length) tellBox.append(el('p', 'It flies well.'));
    if (told) tellBox.append(el('p', told));
  }
  function save(fly) {
    const full = !id && !free(); if (full) { told = `All ${MOST} places are taken. Delete a plane in the hangar first.`; sums(); return; }
    const k = keep(plan, id); if (!k) return; const stored = store(); id = k; plan = Object.assign({}, kept.get(k)); told = stored ? `Saved. It stands in the hangar under ${GROUP}.` : 'This browser keeps nothing: the plane is gone when the page closes.'; hook.changed(k);
    if (fly) hook.fly(k); else draw();
  }
  function draw() {
    box.textContent = ''; box.append(el('h1', 'Plane builder'));
    const T = el('div', undefined, 'tabs'); T.setAttribute('role', 'tablist'); for (const k in KINDS) { const b = el('button', KINDS[k][0]); b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(k === plan.kind)); b.onclick = () => { if (k !== plan.kind) start(k); }; T.append(b); } box.append(T);
    const row = el('div', undefined, 'row'), name = el('input'), nl = el('label', 'Name '), from = el('select'), fl = el('label', 'Start from ');
    name.type = 'text'; name.maxLength = 24; name.value = plan.name; name.autocomplete = 'off'; name.spellcheck = false; name.oninput = e => { plan.name = e.target.value.slice(0, 24); }; name.onchange = e => { plan.name = e.target.value = nameOk(e.target.value); };
    from.append(el('option', 'Choose a plane')); START[plan.kind].forEach(([n], i) => { const e = el('option', n); e.value = String(i); from.append(e); }); from.onchange = e => { const i = +e.target.value; if (START[plan.kind][i] && e.target.value !== '') start(plan.kind, i, true); };
    nl.append(name); fl.append(from); row.append(nl, fl); box.append(row);
    sumBox = el('div', undefined, 'stats'); tellBox = el('div', undefined, 'tell'); tellBox.setAttribute('role', 'status'); const both = el('div', undefined, 'sum'); both.append(sumBox, tellBox); box.append(both);
    const act = el('div', undefined, 'row'); go = el('button', 'Save and fly', 'go'); go.disabled = !hook.ready(); go.onclick = () => save(true); put = el('button', id ? 'Save changes' : 'Save', 'alt'); put.onclick = () => save(false); act.append(go, put);
    if (id) { const c = el('button', 'New plane', 'alt'); c.onclick = () => start(plan.kind); act.append(c); } box.append(act);
    if (hook.waiting()) box.append(el('p', 'Your flight is waiting, so the drawing is not shown behind this page. Save it and look at it in the hangar, or end the flight first.'));
    for (const [title, fields] of KINDS[plan.kind][1]) {
      if (title === 'Weapons' && plan.kind === 'small' && !plan.war) continue;    // only warplanes carry them
      box.append(el('h2', title)); const g = el('div', undefined, 'build');
      for (const f of fields) g.append(control(f)); box.append(g);
    }
    touch(true);
  }
  function control([k, label, a, b, step, unit]) {
    const l = el('label'), head = el('span', label), set = (v, done) => { plan[k] = v; told = ''; touch(done); };
    if (a === undefined) { l.className = 'check'; const i = el('input'); i.type = 'checkbox'; i.checked = plan[k]; i.onchange = e => { set(e.target.checked, true); if (k === 'war') draw(); }; l.textContent = ''; l.append(i, head); return l; }
    if (a === '#') { const i = el('input'); i.type = 'color'; i.value = plan[k]; i.oninput = e => { if (/^#[0-9a-f]{6}$/i.test(e.target.value)) set(e.target.value, false); }; i.onchange = () => touch(true); l.append(head, i); return l; }
    if (Array.isArray(a)) { const i = el('select'); for (const [v, t] of a) { const e = el('option', t); e.value = v; i.append(e); } i.value = plan[k]; i.onchange = e => { if (a.some(q => q[0] === e.target.value)) set(e.target.value, true); }; l.append(head, i); return l; }
    const i = el('input'), out = el('b', say(plan[k], unit)), top = el('span'); i.type = 'range'; i.min = a; i.max = b; i.step = step; i.value = plan[k]; i.setAttribute('aria-label', label);
    const take = (e, done) => { const v = +e.target.value; if (!Number.isFinite(v)) return; if (v !== plan[k] || done && dirty) { out.textContent = say(v, unit); set(v, done); } };
    i.oninput = e => take(e, false); i.onchange = e => take(e, true); top.className = 'top'; top.append(head, out); l.append(top, i); return l;
  }
  // The buttons for one of your planes in the hangar
  function buttons(key, redo) {
    const r = el('div', undefined, 'row'), b = (t, f) => { const e = el('button', t, 'alt'); e.onclick = f; r.append(e); return e; }; let sure = false;
    if (kept.has(key)) { b('Change it', () => { edit(key); redo('build'); }); b('Make a copy', () => { edit(key, true); redo('build'); }); const x = b('Delete', () => { if (!sure) { sure = true; x.textContent = 'Really delete it?'; return; } remove(key); if (id === key) id = ''; redo('gone'); }); }
    else b('Build a plane', () => redo('build'));
    return r;
  }

  FS.builder = { GROUP, KINDS, START, MOST, STORE, LIST, fresh, clean, make, use, keep, remove, edit, open, buttons, fieldsOf, has: k => kept.has(k), plan: k => kept.get(k), get drawing() { return res && res.K; }, page(root, h) { box = root; hook = h; } };
})();
