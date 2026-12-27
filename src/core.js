(function () {
'use strict';

// Everything the world is made of. Sent to the worker as text: nothing from outside core() may be used here.
function core() {
  'use strict';
  var C = {};
  var imul = Math.imul, floor = Math.floor;

  // ---------- hashes (GLSL_HASH gives the same numbers) ----------
  function hash2i(x, y, s) {
    var h = imul(x | 0, 0x27d4eb2d) ^ imul(y | 0, 0x165667b1) ^ imul((s | 0) ^ 0x9e3779b9, 0x85ebca6b);
    h = imul(h ^ (h >>> 15), 0x85ebca6b);
    h = imul(h ^ (h >>> 13), 0xc2b2ae35);
    return (h ^ (h >>> 16)) >>> 0;
  }
  function hash2f(x, y, s) { return (hash2i(x, y, s) >>> 8) / 16777216; }
  C.hash2i = hash2i;
  C.hash2f = hash2f;
  C.hashStr = function (text) {
    var h = 0x811c9dc5;
    text = String(text);
    for (var i = 0; i < text.length; i++) h = imul(h ^ text.charCodeAt(i), 0x01000193);
    return hash2i(h, text.length, 77);
  };
  C.GLSL_HASH = [
    'uint hash2i(ivec2 p, uint s) {',
    '  uint h = (uint(p.x) * 0x27d4eb2du) ^ (uint(p.y) * 0x165667b1u) ^ ((s ^ 0x9e3779b9u) * 0x85ebca6bu);',
    '  h = (h ^ (h >> 15u)) * 0x85ebca6bu;',
    '  h = (h ^ (h >> 13u)) * 0xc2b2ae35u;',
    '  return h ^ (h >> 16u);',
    '}',
    'float hash2f(ivec2 p, uint s) { return float(hash2i(p, s) >> 8u) / 16777216.0; }',
    ''
  ].join('\n');

  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function ss(a, b, x) { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }

  // Sizes at scale 1, used for crashes: the pictures should match them.
  C.TREE_H = [11, 15, 2];     // broadleaf, conifer, bush
  C.TREE_R = [3.2, 2.2, 1.2];
  C.HOUSE = [{ w: 12, d: 9, h: 7 }, { w: 22, d: 12, h: 9 }, { w: 6, d: 6, h: 14 }]; // house, barn, silo

  C.CELL = 9000;      // airport grid
  C.MARGIN = 2600;    // airport centre stays this far from its cell border, and all it changes ends before that
  C.GRID = 8;         // terrain step that physics stands on
  C.CLS = [{ L: 600, W: 20 }, { L: 1000, W: 23 }, { L: 1800, W: 30 }, { L: 2800, W: 45 }, { L: 3600, W: 60 }];
  var PADV = 260, PADU = 190, BMAX = 700; // flat half width, flat length past the runway end, widest blend

  // ---------- things people built. The list order gives the kind numbers used in the plans ----------
  C.GC = 4096;        // cell of the ground plan
  // name, what it is made of (MATTER in ground.js: strength, how it breaks), what the crash message calls it, drawn up to (100 m)
  C.PART = [
    ['house', 'brick', 'a house', 60], ['flat', 'concrete', 'a building', 90], ['tower', 'concrete', 'a tower block', 140], ['hall', 'steel', 'a building', 80],
    ['church', 'brick', 'a church', 90], ['barn', 'wood', 'a barn', 60], ['silo', 'steel', 'a silo', 70], ['tank', 'fuel', 'a tank', 70],
    ['chimney', 'tall', 'a chimney', 120], ['watertower', 'tall', 'a water tower', 90], ['mast', 'lattice', 'a radio mast', 120], ['lighthouse', 'tall', 'a lighthouse', 110],
    ['turbine', 'tall', 'a wind turbine', 120], ['blades', 'part', 'a wind turbine', 0], ['pylon', 'lattice', 'a power pylon', 60], ['deck', 'bridge', 'a bridge', 100],
    ['pier', 'bridge', 'a bridge', 100], ['bank', 'earth', 'an earth wall', 40], ['solar', 'light', 'solar panels', 50], ['glasshouse', 'light', 'a glasshouse', 60],
    ['tent', 'light', 'a tent', 35], ['bunker', 'bunker', 'a bunker', 50], ['car', 'car', 'a car', 16], ['crate', 'steel', 'a container', 30], ['shade', 'garden', 'a tree', 32],
  ];
  C.KIND = {};
  C.PART.forEach(function (p, i) { C.KIND[p[0]] = i; });
  // Military things that can be shot at: name, hit points, hit radius, height
  C.UNIT = {
    gun: { name: 'Gun', hp: 7, r: 4, h: 3.2 }, short: { name: 'Missile launcher', hp: 7, r: 4.5, h: 4 }, long: { name: 'SAM launcher', hp: 8, r: 7, h: 9 }, radar: { name: 'Radar', hp: 7, r: 7, h: 12 },
    van: { name: 'Control van', hp: 5, r: 4, h: 3.2 }, truck: { name: 'Truck', hp: 4, r: 4, h: 3 }, tank: { name: 'Armour', hp: 11, r: 4.2, h: 2.6 }, bunker: { name: 'Bunker', hp: 36, r: 8, h: 4 }, shelter: { name: 'Fighter hangar', hp: 22, r: 19, h: 12 }, hq: { name: 'Command bunker', hp: 34, r: 10, h: 5 }, tanks: { name: 'Fuel tank', hp: 6, r: 8, h: 9, fuel: true }, parked: { name: 'Parked fighter', hp: 4, r: 8, h: 4 }, fuel: { name: 'Fuel tank', hp: 5, r: 7, h: 8, fuel: true },
  };
  // Sites: radius, distance to any airport, range on the map. Long range stays further out so that its ring ends before the runways
  C.SITE = {
    aaa: { name: 'Gun battery', r: 52, away: 9000, range: 3400 }, short: { name: 'Missile battery', r: 58, away: 9000, range: 6500 }, long: { name: 'Radar SAM site', r: 150, away: 10500, range: 10000 },
    airbase: { name: 'Air base', r: 1500, away: 0, range: 6500 },
    base: { name: 'Army base', r: 165, away: 9000, range: 3400 }, column: { name: 'Vehicle column', r: 90, away: 5000, range: 0 },
  };

  // ---------- gradient noise, about -1..1 (typical size 0.35) ----------
  function corner(h, dx, dz) {
    h = imul(h ^ (h >>> 15), 0x85ebca6b);
    h = imul(h ^ (h >>> 13), 0xc2b2ae35);
    h ^= h >>> 16;
    return ((h & 65535) / 32768 - 1) * dx + ((h >>> 16) / 32768 - 1) * dz;
  }
  function noise(x, z, s) {
    var ix = floor(x), iz = floor(z), fx = x - ix, fz = z - iz;
    var u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
    var a0 = imul(ix, 0x27d4eb2d) ^ s, a1 = imul(ix + 1, 0x27d4eb2d) ^ s;
    var b0 = imul(iz, 0x165667b1), b1 = imul(iz + 1, 0x165667b1);
    var p = corner(a0 ^ b0, fx, fz), q = corner(a1 ^ b0, fx - 1, fz);
    var r = corner(a0 ^ b1, fx, fz - 1), t = corner(a1 ^ b1, fx - 1, fz - 1);
    p += (q - p) * u;
    r += (t - r) * u;
    return 2 * (p + (r - p) * v);
  }

  C.makeWorld = function (seed) {
    seed = seed >>> 0;
    var W = { seed: seed };
    var LAYERS = 32, sd = new Int32Array(LAYERS), ox = new Float64Array(LAYERS), oz = new Float64Array(LAYERS);
    for (var li = 0; li < LAYERS; li++) {
      sd[li] = hash2i(li, 777, seed) | 0;
      // offsets, or every layer would be 0 at the world centre
      ox[li] = hash2f(li, 778, seed);
      oz[li] = hash2f(li, 779, seed);
    }
    function n(i, x, z, f) { return noise(x * f + ox[i], z * f + oz[i], sd[i]); }

    // ---------- regions: the world is a grid of 40 km squares. Home lies in the usual green land; the four squares next to it hold a desert, a snow
    // land, an ocean with islands and more green land, in an order of their own for each world; further out it is by chance ----------
    var RS = 40000, regs = new Map(), regK = NaN, regV = null, turnR = floor(hash2f(5, 9, seed ^ 0x2c1b) * 4), REG = ['green', 'desert', 'snow', 'ocean'];
    function regionCell(cx, cz) {
      var k = cx * 4096 + cz; if (k === regK) return regV;
      var v = regs.get(k);
      if (!v) {
        var kind = 0, side = cz === 0 && cx === 1 ? 0 : cx === 0 && cz === 1 ? 1 : cz === 0 && cx === -1 ? 2 : cx === 0 && cz === -1 ? 3 : -1;
        if (side >= 0) kind = (side + turnR) % 4; else if (cx || cz) { var u = hash2f(cx, cz, seed ^ 0x6e61); kind = u < 0.34 ? 0 : u < 0.56 ? 1 : u < 0.78 ? 2 : 3; }
        v = { kind: REG[kind], n: kind, x: cx * RS + (hash2f(cx, cz, seed ^ 0x11) - 0.5) * 2000, z: cz * RS + (hash2f(cx, cz, seed ^ 0x12) - 0.5) * 2000, r: 17000 };
        regs.set(k, v);
      }
      regK = k; regV = v; return v;
    }
    // How much x, z belongs to the region of its square, 0..1 (always 0 in green land), with a ragged edge
    function regionW(x, z) {
      var v = regionCell(Math.round(x / RS), Math.round(z / RS)); if (!v.n) return 0;
      var dx = x - v.x, dz = z - v.z, d = Math.sqrt(dx * dx + dz * dz); if (d > 18900) return 0; if (d < 10300) return 1;
      return 1 - ss(12000, 17200, d + 1700 * n(24, x, z, 1 / 4200));
    }
    W.regionAt = function (x, z) { var v = regionCell(Math.round(x / RS), Math.round(z / RS)); return regionW(x, z) > 0.5 ? v.kind : 'green'; };
    W.regions = function (x, z, span) { var out = [], a = Math.round(x / RS), b = Math.round(z / RS), m = span || 1; for (var i = -m; i <= m; i++) for (var j = -m; j <= m; j++) out.push(regionCell(a + i, b + j)); return out; };

    // ---------- raw height: plains, rivers, lakes, sea, mountain regions ----------
    function H0(x, z) {
      var h = green(x, z), w = regionW(x, z); if (w <= 0) return h;
      var kind = regionCell(Math.round(x / RS), Math.round(z / RS)).n, t = h;
      if (kind === 1) {                                  // desert: no water, and long dunes where the land is low
        if (h < 22) t = 22 + (h - 22) * 0.06;
        var low = 1 - ss(110, 260, h), xr = x * 0.86 + z * 0.5, zr = z * 0.86 - x * 0.5, s = 1 - Math.abs(n(25, xr * 1.0, zr * 0.42, 1 / 820)), big = 1 - Math.abs(n(26, xr, zr * 0.5, 1 / 3100));
        t += low * (15 * s * s * s + 34 * big * big * big * ss(-0.1, 0.4, n(27, x, z, 1 / 7000)));
      } else if (kind === 3) {                           // ocean with islands
        var i = n(28, x, z, 1 / 6800) + 0.35 * n(29, x, z, 1 / 1900), up = ss(0.24, 0.62, i);
        t = -75 + 100 * ss(0.12, 0.34, i) + up * (30 + 0.45 * Math.max(0, h) + 150 * Math.max(0, n(30, x, z, 1 / 2400)));
      } else {                                           // snow land: high, sharp ranges with flat valleys between them
        var ridge = 1 - Math.abs(n(28, x, z, 1 / 5200) + 0.3 * n(29, x, z, 1 / 1500)), where = ss(0.02, 0.4, n(30, x, z, 1 / 8000)); t = h + 10 + where * (1500 * ridge * ridge * ridge + 60 * n(31, x, z, 1 / 600) * ridge); t += crag(x, z, t - h);
      }
      return h + (t - h) * w;
    }
    // Arms, gullies and rock ribs on everything that rises more than a hill (up: metres above the land around). Ridged noise on a bent map: sharp crests
    // that branch and get smaller, weak in the hollows, as running water leaves them
    function crag(x, z, up) {
      var k = ss(50, 480, up); if (k <= 0) return 0;
      var bx = x + 190 * n(32, x, z, 1 / 1300), bz = z + 190 * n(33, x, z, 1 / 1300), r = 0, w = 1, amp = 0.5, f = 1 / 1700;
      for (var o = 0; o < 5; o++) { var s = 1 - Math.abs(n(34 + o, o & 1 ? bx * 0.8 - bz * 0.6 : bx, o & 1 ? bx * 0.6 + bz * 0.8 : bz, f)) * 1.6; s = s > 0 ? s * s * w : 0; r += s * amp; w = Math.min(1, 0.25 + s * 1.3); amp *= 0.56; f *= 2.2; }
      return k * 440 * (r - 0.5);
    }
    function green(x, z) {
      var xr = x * 0.8 - z * 0.6, zr = x * 0.6 + z * 0.8;
      var c = n(0, x, z, 1 / 41000) + 0.5 * n(1, xr, zr, 1 / 17000);
      var hilly = 0.35 + 1.5 * ss(-0.2, 0.6, n(2, x, z, 1 / 9500));
      var h = 64 + 130 * c + hilly * (30 * n(3, xr, zr, 1 / 2700) + 12 * n(4, x, z, 1 / 980) + 4 * n(5, xr, zr, 1 / 330)) +
        1.1 * n(6, x, z, 1 / 95);
      if (h > -5 && h < 85) {
        var low = 1 - ss(30, 85, h);
        var river = 1 - ss(0.012, 0.085, Math.abs(n(7, xr, zr, 1 / 9000)));
        var lake = ss(0.5, 0.8, n(8, x, z, 1 / 5200));
        h -= Math.max(river, lake) * low * (h + 5);
      }
      var m = ss(0.08, 0.5, n(9, x, z, 1 / 22000));
      if (m > 0) {
        var r = 0, w = 1, amp = 0.5, f = 1 / 7200;
        for (var o = 0; o < 6; o++) {
          var s = 1 - Math.abs((o & 1) ? n(10 + o, xr, zr, f) : n(10 + o, x, z, f));
          s = s > 0 ? s * s * w : 0;
          r += s * amp;
          w = Math.min(1, s * 1.7);
          amp *= 0.51;
          f *= 2.13;
        }
        var add = m * (40 + 1900 * Math.max(0, r - 0.12)); h += add + crag(x, z, add);
      }
      return h;
    }
    W.H0 = H0;

    // ---------- airports: 0 or 1 per cell. The search reads only H0, never H ----------
    var G = C.CELL, M = C.MARGIN, cells = new Map();
    var NA = ['Alder', 'Ash', 'Birch', 'Black', 'Bram', 'Clear', 'Cold', 'Copper', 'Crane', 'Dun', 'East', 'Elm', 'Fair', 'Fern',
      'Glen', 'Gold', 'Grey', 'Hart', 'Hazel', 'High', 'Iron', 'Kings', 'Lake', 'Lark', 'Long', 'Maple', 'Mill', 'North', 'Oak',
      'Pine', 'Raven', 'Red', 'Rock', 'Silver', 'Stone', 'Thorn', 'West', 'White', 'Willow', 'Wolf'];
    var NB = ['bridge', 'brook', 'bury', 'by', 'dale', 'field', 'ford', 'gate', 'ham', 'haven', 'hill', 'holm', 'hurst', 'land', 'ley',
      'mere', 'moor', 'mouth', 'point', 'ridge', 'shaw', 'side', 'stead', 'ton', 'view', 'water', 'well', 'wick', 'wood', 'worth'];
    var NC = [' Strip', ' Airfield', ' Regional', ' International', ' Hub'], LET = 'BCDFGHJKLMNPQRSTVWXZ';
    var hs = new Float64Array(45);

    function findAirport(cx, cz) {
      var id = hash2i(cx, cz, seed ^ 0x5a17), roll = hash2f(cx, cz, seed ^ 0x1c55);
      var want = roll < 0.22 ? 0 : roll < 0.58 ? 1 : roll < 0.86 ? 2 : roll < 0.93 ? 3 : 4;
      var best = null, bestD = 1e9;
      for (var k = 0; k < 60; k++) {
        if (k % 12 === 0 && best) break;                 // no site for this size: try the next smaller one
        var cls = Math.max(0, want - floor(k / 12));
        var x = Math.round((cx * G + M + hash2f(k, 0, id) * (G - 2 * M)) / 8) * 8;
        var z = Math.round((cz * G + M + hash2f(k, 1, id) * (G - 2 * M)) / 8) * 8;
        var mid = H0(x, z);
        if (mid < 4 || mid > 900) continue;
        var hdg = floor(hash2f(k, 2, id) * 36) * 10, t = hdg * Math.PI / 180;
        var fx = Math.sin(t), fz = -Math.cos(t), rx = -fz, rz = fx;
        var L = C.CLS[cls].L, hu = L / 2 + PADU, hv = cls === 4 ? 430 : PADV, i, j, c = 0;
        for (i = -4; i <= 4; i++) for (j = -2; j <= 2; j++) {
          var u = hu * i / 4, v = hv * j / 2;
          hs[c++] = H0(x + fx * u + rx * v, z + fz * u + rz * v);
        }
        hs.sort();
        var y = hs[22], dH = Math.max(hs[44] - y, y - hs[0]);
        if (hs[0] < 3 || dH > 45 || dH >= bestD) continue;
        var B = clamp(12 * dH, 350, BMAX), ok = true; if ((hu + B) * (hu + B) + (hv + B) * (hv + B) >= (M - 10) * (M - 10)) continue;
        for (i = 0; i < 24 && ok; i++) {                 // edge of the blend: dry, and not a wall
          var ca = Math.cos(i * Math.PI / 12), sa = Math.sin(i * Math.PI / 12);
          var eh = H0(x + fx * (hu + B) * ca + rx * (hv + B) * sa, z + fz * (hu + B) * ca + rz * (hv + B) * sa);
          if (eh < 0 || Math.abs(eh - y) > 90) ok = false;
        }
        for (var e = -1; e <= 1 && ok; e += 2) for (var d = 300; d <= 4000 && ok; d += 220) { // both approaches free
          var du = e * (L / 2 + d);
          if (H0(x + fx * du, z + fz * du) > y + d * 0.04) ok = false;
        }
        if (!ok) continue;
        bestD = dH;
        best = { id: cx + ',' + cz, cx: cx, cz: cz, x: x, z: z, y: y, hdg: hdg, L: L, W: C.CLS[cls].W, cls: cls,
          fx: fx, fz: fz, rx: rx, rz: rz, hu: hu, hv: hv, B: B };
      }
      if (!best) return null;
      // must hold, else two cells disagree at their border
      if (Math.sqrt((best.hu + best.B) * (best.hu + best.B) + (best.hv + best.B) * (best.hv + best.B)) >= M) throw new Error('airport too big for its cell');
      best.name = NA[id % NA.length] + NB[(id >>> 8) % NB.length] + NC[best.cls];
      best.code = '';
      for (var q = 0; q < 4; q++) best.code += LET[hash2i(q, 9, id) % LET.length];
      best.numA = (best.hdg / 10) % 36 || 36;
      best.numB = (best.numA + 18) % 36 || 36;
      best.side = (id & 65536) ? 1 : -1;
      best.paved = best.cls > 0;
      best.lit = best.cls > 1 || (best.cls === 1 && (id & 131072) !== 0);
      best.lay = null;
      return best;
    }

    // Aircraft carriers: at anchor in deep water, where a cell has no airport. To everybody else they are an airfield with a short, high runway
    function findShip(cx, cz) {
      if (W.solo) {                                        // alone: one carrier, the first one in deep water around the middle of the world
        if (W.shipCell === undefined) {
          W.shipCell = '';
          for (var r = 1; r <= 16 && !W.shipCell; r++) for (var i = -r; i <= r && !W.shipCell; i++) for (var j = -r; j <= r && !W.shipCell; j++) {
            if (Math.max(Math.abs(i), Math.abs(j)) !== r || findAirport(i, j)) continue; W.solo = false; var found = findShip(i, j); W.solo = true; if (found) W.shipCell = i + ',' + j;
          }
        }
        if (cx + ',' + cz !== W.shipCell) return null;
      }
      var id = hash2i(cx, cz, seed ^ 0x6ca3); if (hash2f(cx, cz, seed ^ 0x3d17) > 0.5) return null;
      for (var k = 0; k < 14; k++) {
        var x = Math.round(cx * G + M + hash2f(k, 0, id) * (G - 2 * M)), z = Math.round(cz * G + M + hash2f(k, 1, id) * (G - 2 * M)), deep = H0(x, z) < -14;
        for (var q = 0; q < 10 && deep; q++) deep = H0(x + Math.cos(q * 0.628) * (q & 1 ? 420 : 900), z + Math.sin(q * 0.628) * (q & 1 ? 420 : 900)) < -14;
        if (!deep) continue;
        var hdg = floor(hash2f(k, 2, id) * 36) * 10, t = hdg * Math.PI / 180, fx = Math.sin(t), fz = -Math.cos(t);
        return { ship: true, base: 'friend', id: cx + ',' + cz, cx: cx, cz: cz, x: x, z: z, y: 19.5, hdg: hdg, L: 330, W: 66, cls: 0, fx: fx, fz: fz, rx: -fz, rz: fx, hu: 165, hv: 33, B: 1,
          name: 'Carrier ' + NA[id % NA.length] + NB[(id >>> 8) % NB.length], code: 'CVN', numA: (hdg / 10) % 36 || 36, numB: ((hdg / 10) % 36 || 36) + 18 > 36 ? ((hdg / 10) % 36 || 36) - 18 : ((hdg / 10) % 36 || 36) + 18, side: 1, paved: true, lit: true, lay: null };
      }
      return null;
    }
    function onDeck(a, x, z) { var X = x - a.x, Z = z - a.z; return Math.abs(X * a.fx + Z * a.fz) <= a.hu && Math.abs(X * a.rx + Z * a.rz) <= a.hv; }

    var lastCx = NaN, lastCz = NaN, lastA = null; // terrain asks for the same cell again and again
    function airportInCell(cx, cz) {
      if (cx === lastCx && cz === lastCz) return lastA;
      var key = (cx + 1048576) * 2097152 + (cz + 1048576), a = cells.get(key);
      if (a === undefined) { a = findAirport(cx, cz) || findShip(cx, cz); cells.set(key, a); }
      lastCx = cx; lastCz = cz; lastA = a;
      return a;
    }
    W.airportInCell = airportInCell;

    // 1 on the flat pad, 0 outside its blend; lastA is then the airport
    function padW(x, z) {
      var a = airportInCell(floor(x / G), floor(z / G));
      if (!a || a.ship) return 0;
      var X = x - a.x, Z = z - a.z;
      var u = Math.abs(X * a.fx + Z * a.fz) - a.hu, v = Math.abs(X * a.rx + Z * a.rz) - a.hv;
      if (u <= 0 && v <= 0) return 1;
      if (u >= a.B || v >= a.B) return 0;
      if (u < 0) u = 0;
      if (v < 0) v = 0;
      var t = Math.sqrt(u * u + v * v) / a.B;
      return t >= 1 ? 0 : 1 - t * t * (3 - 2 * t);
    }
    W.padW = function (x, z) { var a = airportInCell(floor(x / G), floor(z / G)); return a && a.ship ? onDeck(a, x, z) ? 1 : 0 : padW(x, z); };

    function H(x, z) {
      var w = padW(x, z);
      if (w === 0) return H0(x, z);
      var y = lastA.y;
      if (w === 1) return y;
      var h = H0(x, z);
      return h + (y - h) * w;
    }
    W.H = H;

    W.toLocal = function (a, x, z, out) {
      var X = x - a.x, Z = z - a.z;
      out.u = X * a.fx + Z * a.fz;
      out.v = X * a.rx + Z * a.rz;
      return out;
    };
    W.toWorld = function (a, u, v, out) {
      out.x = a.x + a.fx * u + a.rx * v;
      out.z = a.z + a.fz * u + a.rz * v;
      return out;
    };

    function dist2(a, x, z) { return (a.x - x) * (a.x - x) + (a.z - z) * (a.z - z); }
    W.airportsNear = function (x, z, r, arr) {
      arr.length = 0;
      var x0 = floor((x - r) / G), x1 = floor((x + r) / G), z0 = floor((z - r) / G), z1 = floor((z + r) / G);
      for (var i = x0; i <= x1; i++) for (var j = z0; j <= z1; j++) {
        var a = airportInCell(i, j);
        if (!a) continue;
        var d = dist2(a, x, z);
        if (d > r * r) continue;
        var k = arr.length;
        arr.push(a);
        while (k > 0 && dist2(arr[k - 1], x, z) > d) { arr[k] = arr[k - 1]; k--; }
        arr[k] = a;
      }
      return arr;
    };
    W.firstAirport = function () {
      var any = null;
      for (var r = 0; r <= 30; r++) {
        for (var i = -r; i <= r; i++) for (var j = -r; j <= r; j++) {
          if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
          var a = airportInCell(i, j);
          if (a && a.cls >= 1) return a;
          if (a && !a.ship && !any) any = a;
        }
        if (any && r >= 4) return any;
      }
      return any;
    };

    // ---------- ground under a point: the same triangles as the finest terrain tiles ----------
    var gk = new Int32Array(8192).fill(-2147483648), gh = new Float64Array(4096);
    function gridH(i, j) {
      var s = (i & 63) | ((j & 63) << 6);
      if (gk[s * 2] !== i || gk[s * 2 + 1] !== j) { gk[s * 2] = i; gk[s * 2 + 1] = j; gh[s] = H(i * 8, j * 8); }
      return gh[s];
    }
    W.ground = function (x, z, out) {
      var i = floor(x / 8), j = floor(z / 8), fx = x / 8 - i, fz = z / 8 - j;
      var a = gridH(i, j), d = gridH(i + 1, j + 1), gx, gz;
      if (fz > fx) { var b = gridH(i, j + 1); gz = b - a; gx = d - b; }
      else { var c = gridH(i + 1, j); gx = c - a; gz = d - c; }
      var h = a + gx * fx + gz * fz;
      if (h < 0) { var s = airportInCell(floor(x / G), floor(z / G)); out.nx = 0; out.ny = 1; out.nz = 0; out.water = !(s && s.ship && onDeck(s, x, z)); out.h = out.water ? 0 : s.y; return out; }
      gx /= 8; gz /= 8;
      var l = 1 / Math.sqrt(gx * gx + gz * gz + 1);
      out.h = h; out.nx = -gx * l; out.ny = l; out.nz = -gz * l; out.water = false;
      return out;
    };

    // ---------- what grows where ----------
    W.masks = function (x, z, h, slope, out) {
      var pad = padW(x, z);
      var temp = clamp(0.64 + 0.2 * n(18, x, z, 1 / 30000) - Math.max(h, 0) * 0.00042, 0, 1);
      var moist = clamp(0.5 + 0.55 * n(19, x, z, 1 / 12000) + 0.15 * (1 - ss(0, 40, h)), 0, 1);
      var rw = regionW(x, z), rk = rw > 0 ? regionCell(Math.round(x / RS), Math.round(z / RS)).n : 0, grow = temp;        // grow: the warmth that trees feel
      if (rk === 1) { moist += (0.02 - moist) * rw; temp += (0.96 - temp) * rw; grow = temp; }
      var forest = 0;
      if (h > 1.5 && slope < 1.5 && temp > 0.08 && pad < 1) {
        var alp = ss(170, 420, h);                       // mountain sides carry more wood, up to the tree line
        var f = n(20, x, z, 1 / 1500) + 0.45 * n(21, x, z, 1 / 380) + (moist - 0.5) * 1.1 + 0.25 * ss(0.12, 0.3, slope) + 0.42 * alp;
        forest = ss(0.12, 0.42, f) * (1 - ss(0.7 + 0.25 * alp, 1.1 + 0.4 * alp, slope)) * ss(0.16 - 0.08 * alp, 0.3 - 0.06 * alp, temp) * ss(1.5, 5, h) * (1 - pad) * (1 - pad);
      }
      if (rk === 1) forest *= 1 - rw;
      if (rk === 2) { temp += (0.05 - temp) * ss(0.2, 0.75, rw); grow += (Math.min(grow, 0.36) - grow) * rw; }              // snow lies down to the shore; firs stand in it
      out.grow = grow;
      out.temp = temp; out.moist = moist; out.forest = forest; out.pad = pad;
      return out;
    };

    // ---------- airport ground plan. u along the runway heading, v to its right ----------
    // Box and stand rot: heading relative to the runway of the way the front (or nose) points.
    // w = width across the front, d = depth along the way it points.
    W.layout = function (a) {
      if (a.lay) return a.lay;
      if (a.ship) return a.lay = { rects: [], boxes: [{ kind: 'tower', u: 22, v: 26, rot: 90, w: 46, d: 10, h: 30 }], stands: [], windsock: null, papi: [] };
      var s = a.side, hw = a.W / 2, hl = a.L / 2, toRwy = s > 0 ? 270 : 90, away = s > 0 ? 90 : 270;
      var lay = { rects: [], boxes: [], stands: [], windsock: null, papi: [] };
      function rect(kind, u0, u1, v0, v1) { // v0 < v1, given on the building side
        lay.rects.push({ kind: kind, u0: u0, v0: s > 0 ? v0 : -v1, u1: u1, v1: s > 0 ? v1 : -v0 });
      }
      function box(kind, u, v, w, d, h) { lay.boxes.push({ kind: kind, u: u, v: s * v, rot: toRwy, w: w, d: d, h: h }); }
      function stand(u, v) { lay.stands.push({ u: u, v: s * v, rot: away }); }
      var i, v0, v1, tw;
      rect('runway', -hl, hl, -hw, hw);
      if (a.cls === 0) {
        box('hangar', -40, hw + 58, 14, 12, 5);
        box('shed', -22, hw + 55, 5, 4, 3);
        for (i = 0; i < 3; i++) stand(4 + i * 14, hw + 52);
      } else if (a.cls === 1) {
        v0 = hw + 60; v1 = hw + 110;
        rect('taxi', -6, 6, hw, v0);
        rect('apron', -60, 60, v0, v1);
        box('hangar', -42, v1 + 13, 18, 16, 6);
        box('hangar', -18, v1 + 13, 18, 16, 6);
        box('terminal', 12, v1 + 10, 16, 10, 4.5);
        box('shed', 38, v1 + 8, 6, 5, 3);
        box('thangar', -96, hw + 88, 50, 11, 4);
        box('fuel', 72, hw + 85, 6, 4, 3);
        for (i = 0; i < 5; i++) stand(-44 + i * 16, v1 - 14);
      } else if (a.cls === 2) {
        tw = 12; v0 = hw + 70; v1 = v0 + tw + 80;
        rect('taxi', -hl, hl, v0, v0 + tw);
        rect('taxi', -hl, -hl + tw, hw, v0);
        rect('taxi', -tw / 2, tw / 2, hw, v0);
        rect('taxi', hl - tw, hl, hw, v0);
        rect('apron', -120, 120, v0 + tw, v1);
        box('hangar', -96, v1 + 18, 26, 24, 9);
        box('hangar', -62, v1 + 18, 26, 24, 9);
        box('terminal', 0, v1 + 14, 40, 16, 8);
        box('tower', 40, v1 + 12, 8, 8, 22);
        box('shed', 70, v1 + 10, 10, 7, 4);
        box('thangar', -172, v0 + tw + 34, 62, 12, 4);
        box('fuel', 140, v0 + tw + 34, 9, 6, 4);
        for (i = 0; i < 9; i++) stand(-88 + i * 18, v1 - 16);
      } else if (a.cls === 4) {                           // two parallel taxiways, two terminals, a row of big hangars
        tw = 22; v0 = hw + 78; var v2 = v0 + tw + 52; v1 = v2 + tw + 100;
        rect('taxi', -hl, hl, v0, v0 + tw); rect('taxi', -720, 720, v2, v2 + tw);
        rect('taxi', -hl, -hl + tw, hw, v0); rect('taxi', hl - tw, hl, hw, v0);
        [-0.5, -0.17, 0.17, 0.5].forEach(function (f) { rect('taxi', hl * f - tw / 2, hl * f + tw / 2, hw, v0); });
        [-720 + tw / 2, -240, 240, 720 - tw / 2].forEach(function (u) { rect('taxi', u - tw / 2, u + tw / 2, v0 + tw, v2); });
        rect('apron', -640, 640, v2 + tw, v1);
        box('terminal', -250, v1 + 20, 150, 30, 15); box('terminal', -60, v1 + 20, 150, 30, 15); box('tower', 50, v1 + 16, 12, 12, 52);
        for (i = 0; i < 6; i++) box('hangar', 130 + i * 62, v1 + 26, 50, 44, 16);
        for (i = 0; i < 3; i++) box('hangar', -420 - i * 62, v1 + 26, 50, 44, 16);
        box('shed', 90, v1 + 14, 16, 12, 6); box('fuel', 560, v1 + 12, 12, 9, 6); box('fuel', 590, v1 + 12, 12, 9, 6); box('thangar', -690, v2 + tw + 40, 74, 13, 5);
        for (i = 0; i < 40; i++) stand(-600 + i * 30, v1 - 20);
      } else {
        tw = 18; v0 = hw + 72; v1 = v0 + tw + 88;
        rect('taxi', -hl, hl, v0, v0 + tw);
        rect('taxi', -hl, -hl + tw, hw, v0);
        rect('taxi', -hl / 3 - tw / 2, -hl / 3 + tw / 2, hw, v0);
        rect('taxi', hl / 3 - tw / 2, hl / 3 + tw / 2, hw, v0);
        rect('taxi', hl - tw, hl, hw, v0);
        rect('apron', -260, 260, v0 + tw, v1);
        box('terminal', -20, v1 + 18, 96, 26, 12);
        box('tower', -92, v1 + 14, 10, 10, 36);
        box('hangar', 90, v1 + 22, 40, 34, 13);
        box('hangar', 140, v1 + 22, 40, 34, 13);
        box('hangar', 190, v1 + 22, 40, 34, 13);
        box('shed', -130, v1 + 12, 14, 10, 5);
        box('thangar', -316, v0 + tw + 38, 74, 13, 5);
        box('fuel', 290, v0 + tw + 38, 12, 9, 6);
        for (i = 0; i < 16; i++) stand(-170 + i * 22, v1 - 18);
      }
      if (W.baseOf(a)) military(a, lay);
      lay.windsock = { u: 40, v: -s * (hw + 40) };
      if (a.cls > 0) {
        var aim = W.aimPoint(a), pv = hw + 15; // left side as the pilot sees it
        lay.papi.push({ end: 'A', u: -hl + aim, v: -pv }, { end: 'B', u: hl - aim, v: pv });
      }
      a.lay = lay;
      return lay;
    };
    // The side of the squadron, across the runway from the terminal: a taxiway along the whole runway with links to it, a parking area with painted
    // places, a second lane behind it, and from that one a short way into every hangar. baseSite() puts the planes and vehicles on it
    function squadron(a) {
      var hw = a.W / 2, t0 = hw + 62, t1 = t0 + 16, r1 = t1 + (a.cls === 4 ? 92 : 62), l1 = r1 + 14, top = Math.min(a.hv - 34, l1 + 57);
      return { f: -a.side, t0: t0, t1: t1, r1: r1, l1: l1, top: top, shelters: a.cls > 2 ? 6 : 4, rows: a.cls === 4 ? 3 : 2, cols: a.cls > 2 ? 10 : 8 };
    }
    function military(a, lay) {
      var q = squadron(a), f = q.f, hw = a.W / 2, hl = a.L / 2, tw = 16, k, j;
      function rect(kind, u0, u1, v0, v1, dead) { lay.rects.push({ kind: kind, u0: u0, v0: f > 0 ? v0 : -v1, u1: u1, v1: f > 0 ? v1 : -v0, f: f, dead: !!dead }); }
      function box(kind, u, v, w, d, h) { lay.boxes.push({ kind: kind, u: u, v: f * v, rot: f > 0 ? 270 : 90, w: w, d: d, h: h }); }
      rect('taxi', -hl, hl, q.t0, q.t1); rect('taxi', -hl, -hl + tw, hw, q.t0); rect('taxi', hl - tw, hl, hw, q.t0);
      (a.cls > 2 ? [-hl / 3, hl / 3] : [0]).forEach(function (u) { rect('taxi', u - tw / 2, u + tw / 2, hw, q.t0); });
      rect('apron', -275, 130, q.t1, q.r1); rect('taxi', -275, 130, q.r1, q.l1); rect('apron', 150, 310, q.t1, q.top + 14);
      for (k = 0; k < q.shelters; k++) rect('taxi', -190 + k * 52 - 7, -190 + k * 52 + 7, q.l1, q.top - 15, true);
      box('tower', 138, q.top - 2, 9, 9, 26); for (k = 0; k < 3; k++) box('terminal', -330 - k * 52, q.top - 8, 42, 14, 7);
      lay.marks = []; for (j = 0; j < q.rows; j++) for (k = 0; k < q.cols; k++) lay.marks.push({ u: -190 + k * 27, v: f * (q.t1 + 18 + j * 29), f: f });
    }
    W.aimPoint = function (a) { return a.ship ? 78 : a.L >= 1500 ? 300 : a.L >= 900 ? 180 : 120; }; // metres past the threshold

    // Would something of height top (above its foot at y) stand in the way of this runway?
    function inTheWay(a, x, z, y, top) {
      var X = x - a.x, Z = z - a.z;
      var u = Math.abs(X * a.fx + Z * a.fz) - a.L / 2, v = Math.abs(X * a.rx + Z * a.rz) - a.W / 2 - 35;
      if (u <= 90) return v <= 0;
      if (u > 5000) return false;
      return v < u * 0.15 && y + top > a.y + u * 0.035;
    }

    // ---------- what people built: towns, roads, power lines, military sites, landmarks, ships ----------
    // All of it comes from hashes on grids, so any cell of GC metres can be worked out alone. This order decides who gives way:
    // airport, town, road, power line, site, landmark, and last the old farms and the trees.
    var Q = C.GC, mk0 = {}, box9 = [];
    function memo(most, make) {                          // remembers results per cell; forgets the older half when full
      var a = new Map(), b = new Map();
      return function (i, j) {
        var k = (i + 1048576) * 2097152 + j + 1048576, v = a.get(k);
        if (v !== undefined) return v;
        v = b.get(k);
        if (v === undefined) v = make(i, j);
        if (a.size >= most) { b = a; a = new Map(); }
        a.set(k, v);
        return v;
      };
    }
    // Room of r metres around x, z that no airport needs: pad, blend and (wide) both approaches
    function awayFromAirports(x, z, r, wide) {
      W.airportsNear(x, z, 8200, box9);
      for (var k = 0; k < box9.length; k++) {
        var a = box9[k], X = x - a.x, Z = z - a.z, u = Math.abs(X * a.fx + Z * a.fz), v = Math.abs(X * a.rx + Z * a.rz);
        if (u < a.hu + a.B + r + 20 && v < a.hv + a.B + r + 20) return false;
        if (wide && u < a.L / 2 + 4000 && v < 150 + r + Math.max(0, u - a.L / 2) * 0.12) return false;
      }
      return true;
    }
    var nearCache = memo(200, function (i, j) { return W.airportsNear((i + 0.5) * Q, (j + 0.5) * Q, 10100, []); });
    function tooHigh(x, z, y, top) {
      var l = nearCache(floor(x / Q), floor(z / Q));
      for (var k = 0; k < l.length; k++) if (inTheWay(l[k], x, z, y, top)) return true;
      return false;
    }
    // Lowest ground under a footprint, or NaN if it is too steep, too wet or on an airport
    function foot(x, z, rot, w, d, steep) {
      var c = Math.cos(rot) / 2, s = Math.sin(rot) / 2, lo = H(x, z), hi = lo;
      if (padW(x, z) > 0) return NaN;
      for (var k = 0; k < 4; k++) {
        var a = (k & 1 ? 1 : -1) * w, b = (k & 2 ? 1 : -1) * d, h = H(x + a * c - b * s, z + a * s + b * c);
        if (h < lo) lo = h; if (h > hi) hi = h;
      }
      return lo < 2.5 || hi - lo > steep * (w + d) ? NaN : lo;
    }

    // Towns: at most one per cell, never closer to the border than their own size. size 0 village, 1 town, 2 city
    var townAt = W.townAt = memo(4000, function (i, j) {
      var id = hash2i(i, j, seed ^ 0x70a4), roll = hash2f(i, j, seed ^ 0x2b31), want = roll < 0.2 ? 3 : roll < 0.44 ? 2 : roll < 0.75 ? 1 : 0;
      if (roll > 0.97) return null;
      for (var size = want; size >= 0; size--) {
        var R = [185, 400, 700, 1050][size] * (0.85 + 0.3 * hash2f(size, 3, id)), best = null, bestD = [26, 34, 46, 58][size], M0 = R + 80;
        for (var k = 0; k < 9; k++) {
          var x = i * Q + M0 + hash2f(k, 10 + size, id) * (Q - 2 * M0), z = j * Q + M0 + hash2f(k, 20 + size, id) * (Q - 2 * M0), y = H0(x, z);
          if (y < 6 || y > 700) continue;
          W.masks(x, z, y, 0, mk0);
          if (mk0.temp < 0.28) continue;
          var lo = y, hi = y;
          for (var q = 0; q < 14 && lo > 4 && hi - lo < bestD; q++) {
            var r = q < 6 ? R * 0.5 : R + 30, t = q * (q < 6 ? 1.0472 : 0.7854), h = H0(x + Math.cos(t) * r, z + Math.sin(t) * r);
            if (h < lo) lo = h; if (h > hi) hi = h;
          }
          if (lo <= 4 || hi - lo >= bestD || !awayFromAirports(x, z, R, true)) continue;
          bestD = hi - lo;
          best = { i: i, j: j, x: x, z: z, y: y, R: R, size: Math.min(size, 2) };
        }
        if (!best) continue;
        best.id = id; best.rot = hash2f(5, 5, id) * Math.PI / 2;
        best.name = NA[id % NA.length] + NB[(id >>> 7) % NB.length];
        return best;
      }
      return null;
    });
    // The main streets end in four gates; country roads start there, so they never run through houses
    function gate(t, k) { var a = t.rot + k * Math.PI / 2, r = t.R + 45; return { x: t.x + Math.cos(a) * r, z: t.z + Math.sin(a) * r, dx: Math.cos(a), dz: Math.sin(a) }; }
    function gateTo(t, x, z) {
      var best = null, most = -9;
      for (var k = 0; k < 4; k++) {
        var g = gate(t, k), l = Math.sqrt((x - t.x) * (x - t.x) + (z - t.z) * (z - t.z)), d = ((x - t.x) * g.dx + (z - t.z) * g.dz) / l;
        if (d > most && H(g.x + g.dx * 90, g.z + g.dz * 90) > 3) { most = d; best = g; }
      }
      return best;
    }

    // ---------- roads: neighbours without a third town in between are linked; the way is searched on a 144 m grid ----------
    var STEP = 144, NN = 110, aG = new Float64Array(NN * NN), aH = new Float32Array(NN * NN), aFrom = new Int32Array(NN * NN), aDone = new Uint8Array(NN * NN);
    var hpK = new Float64Array(NN * NN * 8), hpV = new Int32Array(NN * NN * 8);
    var MOVE = [];
    (function () { for (var a = -2; a <= 2; a++) for (var b = -2; b <= 2; b++) if (Math.abs(a) + Math.abs(b) === 1 || a * b !== 0 && Math.abs(a) + Math.abs(b) < 4) MOVE.push([a, b, Math.sqrt(a * a + b * b) * STEP]); })();
    function search(ax, az, bx, bz, towns, ports) {      // from a to b as a list of points, or null
      var pad = 1300, x0 = Math.min(ax, bx) - pad, z0 = Math.min(az, bz) - pad, nx, nz, n = 0, i, k;
      x0 = ax - Math.ceil((ax - x0) / STEP) * STEP; z0 = az - Math.ceil((az - z0) / STEP) * STEP;
      nx = Math.ceil((Math.max(ax, bx) + pad - x0) / STEP); nz = Math.ceil((Math.max(az, bz) + pad - z0) / STEP);
      if (nx > NN || nz > NN) return null;
      aG.fill(1e18, 0, nx * nz); aH.fill(NaN, 0, nx * nz); aDone.fill(0, 0, nx * nz);
      function high(q) {                                 // height, or -1e4 where no road may go
        var h = aH[q];
        if (h === h) return h;
        var x = x0 + (q % nx) * STEP, z = z0 + floor(q / nx) * STEP, e;
        h = H(x, z);
        if (h > 900) h = -1e4;
        for (e = 0; e < towns.length && h > -1e4; e++) { var T = towns[e], dx = x - T.x, dz = z - T.z; if (dx * dx + dz * dz < (T.R + 62) * (T.R + 62)) h = -1e4; }
        for (e = 0; e < ports.length && h > -1e4; e++) { var a = ports[e], X = x - a.x, Z = z - a.z; if (Math.abs(X * a.fx + Z * a.fz) < a.hu + 90 && Math.abs(X * a.rx + Z * a.rz) < a.hv + 60) h = -1e4; }
        return aH[q] = h;
      }
      function push(key, v) { var c = n++; while (c > 0) { var p = (c - 1) >> 1; if (hpK[p] <= key) break; hpK[c] = hpK[p]; hpV[c] = hpV[p]; c = p; } hpK[c] = key; hpV[c] = v; }
      function pop() {
        var top = hpV[0], key = hpK[--n], v = hpV[n], c = 0;
        for (;;) { var l = c * 2 + 1; if (l >= n) break; if (l + 1 < n && hpK[l + 1] < hpK[l]) l++; if (hpK[l] >= key) break; hpK[c] = hpK[l]; hpV[c] = hpV[l]; c = l; }
        hpK[c] = key; hpV[c] = v;
        return top;
      }
      var s = Math.round((ax - x0) / STEP) + nx * Math.round((az - z0) / STEP), g = Math.round((bx - x0) / STEP) + nx * Math.round((bz - z0) / STEP), gx = g % nx, gz = floor(g / nx);
      aH[s] = H(ax, az); aH[g] = H(bx, bz); aG[s] = 0; aFrom[s] = -1; push(0, s);
      while (n > 0) {
        var q = pop();
        if (q === g) break;
        if (aDone[q]) continue;
        aDone[q] = 1;
        var qx = q % nx, qz = floor(q / nx), h = high(q);
        for (k = 0; k < MOVE.length; k++) {
          var m = MOVE[k], px = qx + m[0], pz = qz + m[1], p = pz * nx + px;
          if (px < 0 || pz < 0 || px >= nx || pz >= nz || aDone[p]) continue;
          var e = high(p);
          if (e <= -1e4) continue;
          var wet = e < 2.5 || h < 2.5, sl = Math.abs(Math.max(e, 3) - Math.max(h, 3)) / m[2];
          if (sl > 0.22) continue;
          var c = aG[q] + m[2] * (1 + 75 * sl * sl + (wet ? 7 : 0));
          if (c < aG[p]) { aG[p] = c; aFrom[p] = q; push(c + Math.sqrt((px - gx) * (px - gx) + (pz - gz) * (pz - gz)) * STEP, p); }
        }
        if (n > hpK.length - 20) return null;
      }
      if (aG[g] > 1e17) return null;
      var out = [];
      for (i = g; i !== s && i >= 0; i = aFrom[i]) out.push([x0 + (i % nx) * STEP, z0 + floor(i / nx) * STEP]);
      out.reverse(); out.pop();
      return out;
    }
    // a, b: {x, z, dx, dz} ends with the direction in which the road leaves them
    function makeRoad(a, b, w, towns) {
      var ax = a.x + a.dx * 90, az = a.z + a.dz * 90, bx = b.x + b.dx * 90, bz = b.z + b.dz * 90, i, k, r;
      var ports = W.airportsNear((ax + bx) / 2, (az + bz) / 2, 9500, []), mid = search(ax, az, bx, bz, towns, ports);
      if (!mid) return null;
      var P = [[a.x, a.z], [ax, az]].concat(mid, [[bx, bz], [b.x, b.z]]);
      for (r = 0; r < 2; r++) {                          // the grid shows; soften it, but keep both ends
        var S1 = P.map(function (p) { return p; });
        for (i = 2; i < P.length - 2; i++) S1[i] = [(P[i - 1][0] + 2 * P[i][0] + P[i + 1][0]) / 4, (P[i - 1][1] + 2 * P[i][1] + P[i + 1][1]) / 4];
        P = S1;
      }
      for (r = 0; r < 2; r++) {
        var S2 = [P[0]];
        for (i = 0; i < P.length - 1; i++) { var p = P[i], q = P[i + 1]; S2.push([p[0] * 0.75 + q[0] * 0.25, p[1] * 0.75 + q[1] * 0.25], [p[0] * 0.25 + q[0] * 0.75, p[1] * 0.25 + q[1] * 0.75]); }
        S2.push(P[P.length - 1]); P = S2;
      }
      var X = [P[0][0]], Z = [P[0][1]], left = 16, lx = X[0], lz = Z[0];
      for (i = 1; i < P.length; i++) {
        var dx = P[i][0] - lx, dz = P[i][1] - lz, l = Math.sqrt(dx * dx + dz * dz);
        while (l >= left && l > 0) { lx += dx / l * left; lz += dz / l * left; X.push(lx); Z.push(lz); dx = P[i][0] - lx; dz = P[i][1] - lz; l = Math.sqrt(dx * dx + dz * dz); left = 16; }
        left -= l; lx = P[i][0]; lz = P[i][1];
      }
      var n = X.length, R = { n: n, w: w, x: new Float64Array(X), z: new Float64Array(Z), y: new Float32Array(n), br: new Uint8Array(n), x0: 1e18, z0: 1e18, x1: -1e18, z1: -1e18 };
      for (i = 0; i < n; i++) { R.y[i] = H(X[i], Z[i]); R.x0 = Math.min(R.x0, X[i]); R.x1 = Math.max(R.x1, X[i]); R.z0 = Math.min(R.z0, Z[i]); R.z1 = Math.max(R.z1, Z[i]); }
      for (i = 0; i < n; i++) if (R.y[i] < 1.6) {        // water: a bridge from bank to bank
        var f = i, t = i;
        while (f > 0 && R.y[f] < 4 && i - f < 9) f--;
        while (t < n - 1 && (R.y[t] < 1.6 || R.y[t] < 4 && R.y[Math.min(n - 1, t + 3)] >= 1.6 || R.y[t] < 4 && t - i < 4)) t++;
        while (t < n - 1 && R.y[t] < 1.6) t++;
        if (f < 1 || t > n - 2 || t - f > 62) return null;
        var ya = R.y[f], yb = R.y[t], rise = Math.min(9, (t - f) * 0.9);
        for (k = f; k <= t; k++) { var s = (k - f) / (t - f); R.y[k] = Math.max(R.y[k] + 0.3, ya + (yb - ya) * s + rise * Math.sin(Math.PI * s)); R.br[k] = 1; }
        i = t;
      }
      for (i = 2; i < n; i++) if (R.br[i] !== 1 && Math.abs(R.y[i] - R.y[i - 2]) > 32 * 0.42) return null;
      return R;
    }
    function townsAround(i, j, r) { var l = []; for (var a = -r; a <= r; a++) for (var b = -r; b <= r; b++) { var t = townAt(i + a, j + b); if (t) l.push(t); } return l; }
    function gap2(a, b) { return (a.x - b.x) * (a.x - b.x) + (a.z - b.z) * (a.z - b.z); }
    // Links that belong to the town of this cell: [other town, road once it is needed]
    var linksOf = memo(3000, function (i, j) {
      var t = townAt(i, j), out = [];
      if (!t) return out;
      var l = townsAround(i, j, 3);
      l.forEach(function (o) {
        var d = gap2(t, o);
        if (d > 8600 * 8600 || !(o.i > i || o.i === i && o.j > j)) return;
        for (var k = 0; k < l.length; k++) if (l[k] !== t && l[k] !== o && gap2(t, l[k]) < d && gap2(o, l[k]) < d) return;
        out.push({ a: t, b: o, x0: Math.min(t.x, o.x) - 1500, z0: Math.min(t.z, o.z) - 1500, x1: Math.max(t.x, o.x) + 1500, z1: Math.max(t.z, o.z) + 1500, road: undefined, wire: undefined });
      });
      return out;
    });
    function linkRoad(l) {
      if (l.road !== undefined) return l.road;
      var a = gateTo(l.a, l.b.x, l.b.z), b = gateTo(l.b, l.a.x, l.a.z);
      return l.road = a && b ? makeRoad(a, b, l.a.size + l.b.size > 1 ? 9 : 7, townsAround(l.a.i, l.a.j, 3)) : null;
    }
    var portLinks = memo(800, function (cx, cz) {        // an airport's own roads
      var a = airportInCell(cx, cz), out = [];
      if (!a || a.ship) return out;
      var i = floor(a.x / Q), j = floor(a.z / Q), l = townsAround(i, j, 3).sort(function (p, q) { return gap2(p, a) - gap2(q, a); }), b = W.layout(a).boxes, t = b[0], n = a.cls > 2 ? 2 : 1;
      b.forEach(function (e) { if (e.kind === 'terminal') t = e; });
      for (var k = 0; k < l.length && out.length < n && gap2(l[k], a) < 8600 * 8600; k++) out.push({ port: a, b: l[k], u: t.u, v: a.side * (Math.abs(t.v) + t.d / 2 + 4), near: l, x0: Math.min(a.x, l[k].x) - 1500, z0: Math.min(a.z, l[k].z) - 1500, x1: Math.max(a.x, l[k].x) + 1500, z1: Math.max(a.z, l[k].z) + 1500, road: undefined });
      return out;
    });
    function portRoad(l) {
      if (l.road !== undefined) return l.road;
      var a = l.port, p = W.toWorld(a, l.u, a.side * (a.hv + 40), {}), q = W.toWorld(a, l.u, l.v, {}), g = gateTo(l.b, a.x, a.z), r = g && makeRoad({ x: p.x, z: p.z, dx: a.rx * a.side, dz: a.rz * a.side }, g, 7, l.near);
      if (!r) return l.road = null;
      var n = floor((a.hv + 40 - Math.abs(l.v)) / 16), m = r.n + n, o = { n: m, w: 7, x: new Float64Array(m), z: new Float64Array(m), y: new Float32Array(m), br: new Uint8Array(m), x0: Math.min(r.x0, q.x), z0: Math.min(r.z0, q.z), x1: Math.max(r.x1, q.x), z1: Math.max(r.z1, q.z) };
      for (var k = 0; k < n; k++) { o.x[k] = q.x + (p.x - q.x) * k / n; o.z[k] = q.z + (p.z - q.z) * k / n; o.y[k] = H(o.x[k], o.z[k]); }
      o.x.set(r.x, n); o.z.set(r.z, n); o.y.set(r.y, n); o.br.set(r.br, n);
      return l.road = o;
    }
    var roadsIn = W.roadsIn = memo(300, function (i, j) {
      var x0 = i * Q - 30, z0 = j * Q - 30, x1 = x0 + Q + 60, z1 = z0 + Q + 60, out = [], a, b;
      function take(l, make) {
        if (l.x0 > x1 || l.x1 < x0 || l.z0 > z1 || l.z1 < z0) return;
        var r = make(l);
        if (!r || r.x0 > x1 || r.x1 < x0 || r.z0 > z1 || r.z1 < z0) return;
        for (var k = 0; k < r.n; k++) if (r.x[k] > x0 && r.x[k] < x1 && r.z[k] > z0 && r.z[k] < z1) { out.push(r); return; }
      }
      for (a = -3; a <= 3; a++) for (b = -3; b <= 3; b++) linksOf(i + a, j + b).forEach(function (l) { take(l, linkRoad); });
      for (a = floor((x0 - 9000) / G); a <= floor((x1 + 9000) / G); a++) for (b = floor((z0 - 9000) / G); b <= floor((z1 + 9000) / G); b++) portLinks(a, b).forEach(function (l) { take(l, portRoad); });
      return out;
    });
    function roadGap(l, x, z, r) {                       // is any road closer than r (measured from its edge)?
      for (var k = 0; k < l.length; k++) {
        var R = l[k], e = r + R.w / 2 + 8;
        if (x < R.x0 - e || x > R.x1 + e || z < R.z0 - e || z > R.z1 + e) continue;
        for (var q = 0; q < R.n; q++) { var dx = R.x[q] - x, dz = R.z[q] - z; if (dx * dx + dz * dz < e * e) return true; }
      }
      return false;
    }

    // ---------- power lines: straight, beside some of the links ----------
    var PYLON = 34, SPAN = 270;
    function wireOf(l) {
      if (l.wire !== undefined) return l.wire;
      l.wire = null;
      var h = hash2f(l.a.id & 65535, l.b.id & 65535, seed ^ 0x3b1e);
      if (h > 0.55) return null;
      var dx = l.b.x - l.a.x, dz = l.b.z - l.a.z, d = Math.sqrt(dx * dx + dz * dz), from = l.a.R + 100, len = d - from - l.b.R - 100;
      if (len < 900) return null;
      dx /= d; dz /= d;
      var n = Math.round(len / SPAN) + 1, w = { n: n, x: l.a.x + dx * from, z: l.a.z + dz * from, dx: dx, dz: dz, step: len / (n - 1), rot: Math.atan2(dz, dx) };
      for (var k = 0; k < n; k++) {
        var x = w.x + dx * w.step * k, z = w.z + dz * w.step * k, y = H(x, z);
        if (y < 3 || y > 1100 || padW(x, z) > 0 || !awayFromAirports(x, z, 40, false) || tooHigh(x, z, y, PYLON + 8)) return null;
      }
      return l.wire = w;
    }
    function pylonAt(w, k) {                             // steps along the line when a road is in the way
      for (var t = 0; t < 9; t++) {
        var s = w.step * k + (k === 0 ? -1 : t & 1 ? 1 : -1) * ((t + 1) >> 1) * 14, x = w.x + w.dx * s, z = w.z + w.dz * s, i = floor(x / Q), j = floor(z / Q), e = Math.min(x - i * Q, z - j * Q, (i + 1) * Q - x, (j + 1) * Q - z);
        if (e < 12) continue;
        var y = foot(x, z, w.rot, 7, 7, 0.45);
        if (y === y && !roadGap(roadsIn(i, j), x, z, 8)) return { x: x, z: z, y: y };
      }
      return null;
    }
    var wiresIn = memo(300, function (i, j) {            // pylons standing in this cell, each with the next one
      var x0 = i * Q, z0 = j * Q, out = [];
      for (var a = -3; a <= 3; a++) for (var b = -3; b <= 3; b++) linksOf(i + a, j + b).forEach(function (l) {
        if (l.x0 > x0 + Q || l.x1 < x0 || l.z0 > z0 + Q || l.z1 < z0) return;
        var w = wireOf(l);
        if (!w) return;
        for (var k = 0; k < w.n; k++) {
          var x = w.x + w.dx * w.step * k, z = w.z + w.dz * w.step * k;
          if (x < x0 - 80 || z < z0 - 80 || x > x0 + Q + 80 || z > z0 + Q + 80) continue;
          var p = pylonAt(w, k);
          if (!p || p.x < x0 || p.z < z0 || p.x >= x0 + Q || p.z >= z0 + Q) continue;
          p.rot = w.rot; p.next = null;
          for (var m = k + 1; m < w.n && m < k + 3 && !p.next; m++) p.next = pylonAt(w, m);
          out.push(p);
        }
      });
      return out;
    });
    function wireGap(l, x, z, r) {
      for (var k = 0; k < l.length; k++) {
        var p = l[k], q = p.next || p, dx = q.x - p.x, dz = q.z - p.z, t = clamp(((x - p.x) * dx + (z - p.z) * dz) / (dx * dx + dz * dz || 1), 0, 1);
        dx = p.x + dx * t - x; dz = p.z + dz * t - z;
        if (dx * dx + dz * dz < r * r) return true;
      }
      return false;
    }
    // Is there room for a round place of radius r? It must lie inside its own cell, so neighbours need not ask each other.
    function roomFor(i, j, x, z, r, others) {
      if (x - r < i * Q + 6 || z - r < j * Q + 6 || x + r > (i + 1) * Q - 6 || z + r > (j + 1) * Q - 6) return false;
      if (!awayFromAirports(x, z, r, false)) return false;
      for (var a = -1; a <= 1; a++) for (var b = -1; b <= 1; b++) { var t = townAt(i + a, j + b), e = t && t.R + r + 55; if (t && (t.x - x) * (t.x - x) + (t.z - z) * (t.z - z) < e * e) return false; }
      for (a = 0; others && a < others.length; a++) { var o = others[a], f = o.r + r + 25; if ((o.x - x) * (o.x - x) + (o.z - z) * (o.z - z) < f * f) return false; }
      return !roadGap(roadsIn(i, j), x, z, r) && !wireGap(wiresIn(i, j), x, z, r + 22);
    }
    function flatness(x, z, r) {                         // height difference over a round place; 1e9 if wet
      var lo = H(x, z), hi = lo;
      for (var k = 0; k < 12; k++) { var q = k < 4 ? r * 0.5 : r, h = H(x + Math.cos(k * 0.785) * q, z + Math.sin(k * 0.785) * q); if (h < lo) lo = h; if (h > hi) hi = h; }
      return lo < 3 ? 1e9 : hi - lo;
    }

    // ---------- military sites: at most one per cell, 500 m inside it so that two are never close together ----------
    // units: things of C.UNIT that can be shot at. u, v from the middle, turned by the site's own angle
    function siteUnits(kind, r, id) {
      var U = [], B = [], D = [], k, t, n;
      function unit(k, u, v, rot) { U.push({ k: k, u: u, v: v, rot: rot || 0 }); }
      function part(k, u, v, w, d, h, rot) { B.push([k, u, v, w, d, h, rot || 0]); }
      function lane(a, b, c, d) { D.push([a, b, c, d]); }
      function ring(u, v, s) { for (var q = 0; q < 6; q++) if (q !== 4) part('bank', u + Math.cos(q * 1.0472) * s, v + Math.sin(q * 1.0472) * s, s * 1.05, 2.4, 1.7, q * 1.0472 + 1.5708); }
      function gun(u, v) { unit('gun', u, v); ring(u, v, 6.5); }
      if (kind === 'aaa') {
        n = 3 + floor(hash2f(1, 1, id) * 2.99);
        for (k = 0; k < n; k++) { t = k * 6.283 / n; gun(Math.cos(t) * 32, Math.sin(t) * 32); }
        unit('truck', 4, 3, 0.5); unit('van', -6, -5, 2); part('crate', 12, -10, 5, 2.4, 2.4, 0.4);
      } else if (kind === 'short') {
        n = 2 + floor(hash2f(1, 2, id) * 1.99);
        for (k = 0; k < n; k++) { t = k * 6.283 / n + 0.5; unit('short', Math.cos(t) * 34, Math.sin(t) * 34, t); part('bank', Math.cos(t) * 42, Math.sin(t) * 42, 12, 2.6, 1.8, t + 1.5708); }
        unit('truck', 6, 2, 1.2); unit('truck', -5, -8, 0.3); part('tent', -2, 12, 9, 6, 3.4, 0.2);
      } else if (kind === 'long') {
        unit('radar', 0, 0); part('bank', 0, 9, 16, 3, 2, 0); part('bank', 0, -9, 16, 3, 2, 0);
        unit('van', 14, 12, 0.8); unit('van', 20, 4, 0.8); part('bunker', -26, 8, 12, 8, 3, 0.2);
        n = 4 + floor(hash2f(1, 3, id) * 2.99);
        for (k = 0; k < n; k++) { t = k * 6.283 / n; unit('long', Math.cos(t) * r * 0.6, Math.sin(t) * r * 0.6, t); ring(Math.cos(t) * r * 0.6, Math.sin(t) * r * 0.6, 12); lane(Math.cos(t + 0.16) * 30, Math.sin(t + 0.16) * 30, Math.cos(t) * r * 0.49, Math.sin(t) * r * 0.49); }
        for (k = 0; k < 2; k++) gun(k ? r * 0.88 : -r * 0.88, k ? 20 : -20);
        unit('truck', -20, -24, 1);
      } else if (kind === 'base') {
        for (k = 0; k < 3; k++) unit('bunker', -70 + k * 45, -60, 0);
        for (k = 0; k < 4; k++) unit('fuel', 60 + (k & 1) * 26, 40 + (k >> 1) * 26, 0);
        for (k = 0; k < 4; k++) part('hall', -80 + k * 34, 10, 24, 12, 5, 0);
        for (k = 0; k < 3; k++) part('tent', -80 + k * 16, 55, 11, 7, 4, 1.5708);
        for (k = 0; k < 6; k++) unit(k % 3 === 2 ? 'tank' : 'truck', -30 + k * 11, 78, 1.5708);
        unit('tank', 40, -20, 0.7); unit('tank', 54, -26, 0.9);
        part('mast', 96, -70, 1.6, 1.6, 42); lane(-110, -25, 110, -25); lane(-100, 66, 50, 66); lane(50, 66, 50, -25); lane(-100, 66, -100, -25); gun(-r * 0.75, -20); gun(r * 0.72, 5);
      } else {                                           // column: vehicles one behind the other
        for (k = 0; k < 8; k++) unit(k % 3 === 0 ? 'tank' : 'truck', -70 + k * 20, 0, 0);
      }
      return { units: U, parts: B, lanes: D };
    }
    function makeSite(kind, x, z, id, key) {
      var r = C.SITE[kind].r, rot = hash2f(9, 9, id) * 6.283, c = Math.cos(rot), s = Math.sin(rot), L = siteUnits(kind, r, id), out = { key: key, kind: kind, x: x, z: z, y: H(x, z), r: r, rot: rot, units: [], parts: [], lanes: L.lanes.map(function (l) { return at(l[0], l[1]).concat(at(l[2], l[3]), 3.6); }) };
      function at(u, v) { return [x + u * c - v * s, z + u * s + v * c]; }
      L.units.forEach(function (u) { var p = at(u.u, u.v), S = C.UNIT[u.k]; out.units.push({ k: u.k, x: p[0], z: p[1], y: Math.max(H(p[0], p[1]), 0), rot: rot + u.rot, r: S.r, h: S.h }); });
      L.parts.forEach(function (b) { var p = at(b[1], b[2]), y = Math.min(H(p[0], p[1]), H(p[0] + b[3] / 3, p[1]), H(p[0], p[1] + b[3] / 3)); out.parts.push([p[0], p[1], y, rot + b[6], b[3], b[4], b[5], C.KIND[b[0]], hash2f(out.parts.length, 5, id)]); });
      return out;
    }
    var siteAt = W.siteAt = memo(1500, function (a, b) {
      var id = hash2i(a, b, seed ^ 0x51fe), roll = hash2f(a, b, seed ^ 0x77c1), order = roll < 0.36 ? ['long', 'short', 'aaa'] : roll < 0.52 ? ['short', 'aaa'] : roll < 0.72 ? ['aaa', 'short'] : roll < 0.87 ? ['base', 'aaa'] : [];
      for (var o = 0; o < order.length; o++) {
        var S = C.SITE[order[o]], best = null, bestD = S.r * 0.2 + 5;
        for (var k = 0; k < 60 && (k < 40 || !best); k++) {
          var i = a, j = b, e = 500 + S.r;
          var x = i * Q + e + hash2f(k, 50 + o, id) * (Q - 2 * e), z = j * Q + e + hash2f(k, 60 + o, id) * (Q - 2 * e), h = H0(x, z);
          if (h < 5 || h > 1000 || W.airportsNear(x, z, S.away, box9).length) continue;
          var d = flatness(x, z, S.r);
          if (d >= bestD || !roomFor(i, j, x, z, S.r + 40, null)) continue;
          best = [x, z]; bestD = d;
        }
        if (best) return makeSite(order[o], best[0], best[1], id, 's' + a + ',' + b);
      }
      return null;
    });
    // For missions: a place for one site about km ahead of x, z in direction h (radians, 0 = north), clear of trees and houses
    // Air bases: larger airfields that belong to somebody. The home field is friendly, enemy bases keep 14 km away from it
    var homeA = null, sure = null;                       // sure: the nearest larger field outside 14 km is always an enemy base, the next one a friendly one
    W.baseOf = function (a) {
      if (!a) return null; if (a.base !== undefined) return a.base; a.base = null; if (!homeA) homeA = W.firstAirport();
      if (!sure) { sure = W.airportsNear(homeA.x, homeA.z, 45000, []).filter(function (q) { return q.cls > 1 && Math.sqrt(dist2(homeA, q.x, q.z)) > 14000; }).slice(0, 2); }
      if (W.solo) {                                        // alone against all: one base is yours, every other one is theirs
        if (!W.mine) W.mine = homeA.cls > 1 ? homeA : W.airportsNear(homeA.x, homeA.z, 60000, []).filter(function (q) { return q.cls > 1; }).sort(function (p, q) { return dist2(homeA, p.x, p.z) - dist2(homeA, q.x, q.z); })[0] || homeA;
        if (a === W.mine) return a.base = 'friend';
      }
      if (a.cls < 2) return null; if (a === homeA) return a.base = W.solo ? null : 'friend';
      var d = Math.sqrt(dist2(homeA, a.x, a.z)), r = hash2f(a.cx, a.cz, seed ^ 0x3b45e);
      a.base = sure[0] === a ? 'enemy' : sure[1] === a ? W.solo ? 'enemy' : 'friend' : r < 0.44 ? d > 14000 || W.solo ? 'enemy' : 'friend' : r < 0.72 ? W.solo ? 'enemy' : 'friend' : null;
      if (a.base) a.name = a.name.replace(/ (Regional|International|Hub)$/, ' Air Base');
      return a.base;
    };
    // The buildings of a base, for the ground plan: the same breakable kind as in towns. [x, z, y, rot, w, d, h, kind, 0..1]
    var SOFT = { hangar: 'hall', thangar: 'hall', terminal: 'flat', tower: 'tower', shed: 'bunker', fuel: 'tank' };
    W.baseParts = function (a) {
      if (a.parts) return a.parts; var out = a.parts = []; if (a.ship) return out;
      W.layout(a).boxes.forEach(function (b, k) { var x = a.x + a.fx * b.u + a.rx * b.v, z = a.z + a.fz * b.u + a.rz * b.v; out.push([x, z, a.y, (a.hdg + b.rot) * Math.PI / 180, b.w, b.d, b.kind === 'fuel' ? 6 : b.h, C.KIND[SOFT[b.kind]], hash2f(k, a.cx + a.cz * 31, seed)]); });
      if (W.baseOf(a)) W.baseSite(a).units.forEach(function (u, k) { var P = { shelter: ['hall', 46, 30, 12], hq: ['bunker', 18, 13, 5], tanks: ['tank', 13, 13, 9] }[u.k]; if (P) out.push([u.x, u.z, a.y, u.rot + Math.PI / 2, P[1], P[2], P[3], C.KIND[P[0]], hash2f(k, 77 + a.cx, seed)]); });
      return out;
    };
    // What stands on the free side of its runway: hangars, command bunker, radar, fuel, parked fighters, and anti-air all round
    W.baseSite = function (a) {
      var U = [], sq = squadron(a), f = sq.f, hl = a.L / 2, hw = a.W / 2, top = sq.top, low = hw + 75, mid = (top + low) / 2, k, along = Math.atan2(a.fz, a.fx), big = a.cls > 2;
      function unit(kind, u, v, rot) { var S = C.UNIT[kind], x = a.x + a.fx * u + a.rx * v, z = a.z + a.fz * u + a.rz * v; U.push({ k: kind, x: x, z: z, y: H(x, z), rot: along + (rot || 0), r: S.r, h: S.h }); }
      for (k = 0; k < sq.shelters; k++) unit('shelter', -190 + k * 52, f * top, -f * 1.5708);
      unit('hq', 170, f * (top - 6)); unit('radar', 215, f * mid); unit('van', 200, f * (mid - 26), 0.6);
      for (k = 0; k < 4; k++) unit('tanks', 262 + (k & 1) * 24, f * (top - 30 + (k >> 1) * 24));
      for (var j = 0; j < sq.rows; j++) for (k = 0; k < sq.cols; k++) if (hash2f(k + j * 31, a.cx * 7 + a.cz, seed ^ 0x77) < 0.68) unit('parked', -190 + k * 27, f * (sq.t1 + 18 + j * 29), -f * 1.5708);      // some places are free
      for (k = 0; k < 4; k++) unit('truck', -224 - k * 13, f * (sq.t1 + 16), 1.5708);
      [-1, 1].forEach(function (e) {
        unit('gun', e * (hl + 120), f * 110); unit('gun', e * (hl + 120), -f * 110); unit('gun', e * hl * 0.45, f * (top - 10)); unit('gun', e * 330, f * low);
        unit('short', e * (hl * 0.72), f * mid, e); unit('short', e * (hl + 60), f * (mid + 20), e); if (big) unit('long', e * (hl * 0.88), f * (top - 20), e);
      });
      if (big) { unit('gun', 0, f * (top + 22)); unit('tank', 330, f * mid, 1); unit('tank', 345, f * mid, 1); }
      return { key: 'b' + a.id, kind: 'airbase', x: a.x, z: a.z, y: a.y, r: hl + 200, rot: along, units: U, parts: [], lanes: [], name: a.name, base: W.baseOf(a), port: a };
    };
    W.findSite = function (kind, x, z, h, dist, key) {
      var S = C.SITE[kind], id = hash2i(floor(x), floor(z), C.hashStr(key)), best = null, bestS = 1e9;
      for (var k = 0; k < 60 && (k < 24 || !best); k++) {
        var spread = 0.25 + k * 0.03, a = h + (hash2f(k, 1, id) * 2 - 1) * spread, d = dist * (0.9 + 0.35 * hash2f(k, 2, id)), X = x + Math.sin(a) * d, Z = z - Math.cos(a) * d, i = floor(X / Q), j = floor(Z / Q), flat;
        if (kind === 'column') {                         // on a road if there is one near
          roadsIn(i, j).forEach(function (r) { for (var q = 40; q < r.n - 40; q += 12) { var s = Math.abs((r.x[q] - X) * (r.x[q] - X) + (r.z[q] - Z) * (r.z[q] - Z)); if (s < bestS * 1e6 && !r.br[q] && Math.floor(r.x[q] / Q) === i && Math.floor(r.z[q] / Q) === j) { bestS = s / 1e6; best = [r.x[q], r.z[q], r, q]; } } });
          continue;
        }
        if (H0(X, Z) < 5 || (flat = flatness(X, Z, S.r)) > S.r * 0.2 + 6 || !roomFor(i, j, X, Z, S.r + 20, null)) continue;
        var own = siteAt(i, j);
        if (own && Math.abs(own.x - X) + Math.abs(own.z - Z) < own.r + S.r + 200) continue;
        var bad = flat * 2 + W.airportsNear(X, Z, 6500, box9).length * 30, plan = W.plan(i, j), q;
        for (q = 0; q < plan.spots.length; q++) if (Math.abs(plan.spots[q].x - X) + Math.abs(plan.spots[q].z - Z) < plan.spots[q].r + S.r + 40) bad += 500;
        W.masks(X, Z, 50, 0.05, mk0); bad += mk0.forest * 200;
        if (bad >= bestS) continue;
        var tx = floor(X / 1024), tz = floor(Z / 1024), T = W.treesInCell(tx, tz), V = W.housesInCell(tx, tz);
        for (q = 0; q < T.length; q += 4) if (Math.abs(T[q] + tx * 1024 - X) < S.r && Math.abs(T[q + 1] + tz * 1024 - Z) < S.r) bad += 2;
        for (q = 0; q < V.length; q += 6) if (Math.abs(V[q] + tx * 1024 - X) < S.r + 15 && Math.abs(V[q + 1] + tz * 1024 - Z) < S.r + 15) bad += 40;
        if (bad < bestS) { bestS = bad; best = [X, Z]; }
      }
      if (!best) return null;
      var site = makeSite(kind, best[0], best[1], id, key);
      if (best[2]) {                                     // put the vehicles on the road and tell them where it leads
        var R = best[2]; site.road = { n: R.n, x: Array.from(R.x), z: Array.from(R.z), y: Array.from(R.y) }; site.from = best[3];
        site.units.forEach(function (u, m) { u.s = best[3] * 16 - 70 + m * 22; });
      }
      return site;
    };

    // ---------- town plans ----------
    function townPlan(t) {
      var T = [], ST = [], LA = [], c = Math.cos(t.rot), s = Math.sin(t.rot), id = t.id, bu = [104, 100, 122][t.size], bv = [92, 84, 100][t.size], n = Math.ceil(t.R / Math.min(bu, bv)), on = {}, a, b, k;
      function X(u, v) { return t.x + u * c - v * s; }
      function Z(u, v) { return t.z + u * s + v * c; }
      function put(kind, u, v, rot, w, d, h) {
        var x = X(u, v), z = Z(u, v), y = foot(x, z, t.rot + rot, w, d, 0.16);
        if (y !== y || tooHigh(x, z, y, h + 2)) return false;
        T.push([x, z, y, t.rot + rot, w, d, h, C.KIND[kind], hash2f(T.length, 77, id)]);
        return true;
      }
      function street(u0, v0, u1, v1, w, key) {
        for (var q = 0; q <= 2; q++) { var u = u0 + (u1 - u0) * q / 2, v = v0 + (v1 - v0) * q / 2; if (H(X(u, v), Z(u, v)) < 3.2) return; }
        on[key] = 1; ST.push([X(u0, v0), Z(u0, v0), X(u1, v1), Z(u1, v1), w]);
        var m = Math.max(1, Math.round(Math.hypot(u1 - u0, v1 - v0) / 52));
        for (q = 0; q < m; q++) { var f = (q + 0.5) / m, off = (q & 1 ? 1 : -1) * (w / 2 + 1.4), du = Math.abs(u1 - u0) > 1 ? 0 : off, dv = du ? 0 : off, x = X(u0 + (u1 - u0) * f + du, v0 + (v1 - v0) * f + dv), z = Z(u0 + (u1 - u0) * f + du, v0 + (v1 - v0) * f + dv); LA.push([x, z, H(x, z) + 6, 0]); }
      }
      function inside(u, v, q) { return Math.sqrt(u * u + v * v) < t.R * (0.84 + 0.2 * hash2f(q, 31, id)); }
      var main = [7, 8, 11][t.size], side = [5, 6, 7][t.size];
      for (a = -n; a < n; a++) for (b = -n; b <= n; b++) {
        if (b && inside((a + 0.5) * bu, b * bv, a * 97 + b)) street(a * bu, b * bv, (a + 1) * bu, b * bv, side, 'u' + a + ',' + b);
        if (b && inside(b * bu, (a + 0.5) * bv, a * 89 + b + 500)) street(b * bu, a * bv, b * bu, (a + 1) * bv, side, 'v' + b + ',' + a);
      }
      for (k = 0; k < 4; k++) {                          // main cross, out to the gates
        var hor = k === 0 || k === 2, sg = k < 2 ? 1 : -1, len = t.R + 45, bl = hor ? bu : bv;
        for (a = 0; a * bl < len - 8; a++) { var p = a * bl * sg, q = Math.min(len, (a + 1) * bl) * sg; if (hor) street(p, 0, q, 0, main, 'u' + (sg > 0 ? a : -a - 1) + ',0'); else street(0, p, 0, q, main, 'v0,' + (sg > 0 ? a : -a - 1)); }
      }
      for (a = -n; a < n; a++) for (b = -n; b < n; b++) {
        var u = (a + 0.5) * bu, v = (b + 0.5) * bv, r = Math.sqrt(u * u + v * v), e = 1 - r / t.R, h1 = hash2f(a, b, id ^ 0x91), h2 = hash2f(a, b, id ^ 0x92), h3 = hash2f(a, b, id ^ 0x93);
        var S0 = on['u' + a + ',' + b], S1 = on['u' + a + ',' + (b + 1)], iw = bu - main - 6, ih = bv - main - 6, m, f;
        if (r > t.R - 38 || !S0 && !S1) continue;
        if (t.size < 2 && a === 0 && b === 0) { put('church', u - 14, v, 0, 26, 11, 24); if (t.size) put('flat', u + 24, v, Math.PI / 2, 30, 13, 9.6); continue; }
        if (h1 < 0.07) { for (m = 0; m < 14; m++) { f = 7 + 7 * hash2f(m, a * 31 + b, id); put('shade', u + iw * 0.9 * (hash2f(m, a * 31 + b, id ^ 1) - 0.5), v + ih * 0.9 * (hash2f(m, a * 31 + b, id ^ 2) - 0.5), 0, f * 0.6, f * 0.6, f); } continue; }        // a park
        if (t.size === 2 && e > 0.6) {                   // office towers
          for (m = 0; m < 4; m++) { f = hash2f(a * 4 + m, b, id ^ 0x94); if (f < 0.88) put(f < 0.45 + e * 0.3 ? 'tower' : 'flat', u + (m & 1 ? 1 : -1) * iw * 0.25, v + (m & 2 ? 1 : -1) * ih * 0.25, 0, iw * (0.3 + 0.12 * h2), ih * (0.3 + 0.12 * h3), 3.2 * Math.round(5 + f * 8 + (f < 0.45 + e * 0.3 ? 26 * (e - 0.45) * (0.5 + h2) * 1.6 : 0))); }
          continue;
        }
        if (t.size && (e > 0.42 || h2 < 0.16)) {         // blocks of flats and shops
          for (m = 0; m < 2; m++) { if (!(m ? S1 : S0)) continue; f = hash2f(a * 4 + m, b, id ^ 0x95); var fl = 3.2 * Math.round(2 + 1.5 * t.size + f * 3 + e * 2); if (f < 0.5) put('flat', u, v + (m ? 1 : -1) * (ih / 2 - 8), m ? Math.PI : 0, iw * (0.62 + 0.3 * h3), 13, fl); else { put('flat', u - iw * 0.27, v + (m ? 1 : -1) * (ih / 2 - 8), 0, iw * 0.4, 14, fl); put('flat', u + iw * 0.27, v + (m ? 1 : -1) * (ih / 2 - 7), 0, iw * 0.38, 12, fl * 0.7); } }
          for (m = 0; m < 4; m++) if (hash2f(m, a * 37 + b, id) < 0.6) put('shade', u + (m - 1.5) * iw * 0.24, v - 9, 0, 4.6, 4.6, 8 + 3 * h2);
          if (h3 < 0.5) for (m = 0; m < 6; m++) if (hash2f(m, a * 31 + b, id) < 0.7) put('car', u - 16 + m * 5.5, v + 1, Math.PI / 2, 4.4, 1.9, 1.5);
          continue;
        }
        if (t.size && h2 > 0.88) { put('hall', u, v - 6, 0, iw * 0.7, ih * 0.42, 8 + 3 * h3); put('tank', u - iw * 0.3, v + ih * 0.33, 0, 9, 9, 8); put('crate', u + 10, v + ih * 0.32, 0, 12, 2.6, 2.7); put('crate', u + 11, v + ih * 0.41, 0, 12, 2.6, 5.2); continue; }
        var gapu = 19 + 5 * h3, cnt = floor(iw / gapu);  // family houses facing the street
        for (k = 0; k < 2; k++) if (k ? S1 : S0) for (m = 0; m < cnt; m++) {
          f = hash2f(a * 64 + m * 2 + k, b, id ^ 0x96);
          if (f < 0.12) continue;
          put('house', u + (m - (cnt - 1) / 2) * gapu + 3 * f, v + (k ? 1 : -1) * (ih / 2 - 7 - 3 * f), (k ? 0 : Math.PI) + (f - 0.5) * 0.14, 9.5 + 4 * f, 8 + 2 * h2, 6.2 + 1.8 * f);
          if (f > 0.45) { var hh = 5 + 7 * hash2f(a * 64 + m, b * 2 + k, id ^ 0x97); put('shade', u + (m - (cnt - 1) / 2) * gapu + 6 * (h2 - 0.5), v + (k ? 1 : -1) * (ih * 0.15), 0, hh * 0.55, hh * 0.55, hh); }
          if (f > 0.7) put('car', u + (m - (cnt - 1) / 2) * gapu - 7.5, v + (k ? 1 : -1) * (ih / 2 - 6), Math.PI / 2, 4.4, 1.9, 1.5);
        }
      }
      return { parts: T, streets: ST, lamps: LA };
    }

    // ---------- landmarks: small recipes. put(kind, u, v, w, d, h, rot) adds a part, false when the ground does not allow it ----------
    var MARK = {
      factory: { r: 95, flat: 12, build: function (put, g, h) {
        put('hall', -20, -28, 74, 34, 13, 0); put('hall', 28, 24, 46, 26, 10, 0); put('hall', -44, 22, 30, 24, 16, 0);
        var n = 1 + floor(h(1) * 2.99); for (var k = 0; k < n; k++) if (put('chimney', 40 + k * 13, -30, 4.6, 4.6, 46 + 34 * h(2), 0)) g.smoke.push(g.last());
        for (k = 0; k < 4; k++) put('tank', -12 + (k & 1) * 15, 44 + (k >> 1) * 15, 12, 12, 10, 0);
        for (k = 0; k < 6; k++) put('crate', 62, 0 + k * 7, 12, 2.6, 2.7 * (1 + floor(h(k + 5) * 2.4)), 0);
        g.lamp(0, 0, 9, 3); g.lamp(50, 45, 9, 3); g.lamp(-55, 45, 9, 3);
      } },
      depot: { r: 70, flat: 8, build: function (put, g, h) { for (var k = 0; k < 6; k++) put('tank', -26 + (k % 3) * 26, (k > 2 ? 14 : -14), 19, 19, 12, 0); put('hall', 0, 42, 26, 12, 6, 0); g.lamp(-40, 0, 9, 3); g.lamp(40, 0, 9, 3); } },
      wind: { r: 430, flat: 90, build: function (put, g, h) { var n = 4 + floor(h(1) * 4.99); for (var k = 0; k < n; k++) { var u = -330 + (k % 4) * 220 + (k > 3 ? 110 : 0), v = (k > 3 ? 150 : -150) + 60 * (h(k + 3) - 0.5); if (put('turbine', u, v, 3.6, 3.6, 82, 0)) { g.turn.push(g.last()); put('blades', u, v, 50, 5, 50, 0, 57); g.lampAt(1, 86); } } } },
      solar: { r: 92, flat: 11, build: function (put, g, h) { for (var k = 0; k < 9; k++) for (var m = 0; m < 2; m++) put('solar', -38 + m * 76, -64 + k * 16, 70, 5, 2.6, 0); put('crate', 0, 80, 6, 2.6, 2.7, 0); } },
      glass: { r: 62, flat: 7, build: function (put, g, h) { for (var k = 0; k < 5; k++) put('glasshouse', 0, -40 + k * 17, 72, 13, 5, 0); put('tank', 46, 0, 8, 8, 6, 0); } },
      farm: { r: 62, flat: 9, build: function (put, g, h) {
        put('house', -30, -24, 13, 9, 7.4, 0); put('barn', 12, -20, 32, 14, 10, 0); put('barn', 26, 18, 26, 12, 8.5, Math.PI / 2);
        var n = 1 + floor(h(1) * 3.99); for (var k = 0; k < n; k++) put('silo', -14 + k * 7.5, 14, 6.4, 6.4, 13 + 5 * h(2), 0); put('car', -18, -12, 4.4, 1.9, 1.5, 0.4); for (k = 0; k < 4; k++) put('shade', -44 + k * 9, -40, 6, 6, 10 + 3 * h(k + 9), 0); g.lamp(-4, -4, 6, 0);
      } },
      water: { r: 24, flat: 6, build: function (put, g, h) { if (put('watertower', 0, 0, 11, 11, 32 + 8 * h(1), 0)) g.lampAt(1); put('crate', 14, 0, 5, 3, 2.7, 0); } },
      mast: { r: 34, flat: 22, high: true, build: function (put, g, h) { if (put('mast', 0, 0, 2.2, 2.2, 95 + 75 * h(1), 0)) g.lampAt(1); put('crate', 9, 4, 5, 3, 2.7, 0); } },
      light: { r: 20, flat: 12, coast: true, build: function (put, g, h) { if (put('lighthouse', 0, 0, 7, 7, 27 + 9 * h(1), 0)) g.lampAt(2); put('house', 11, 5, 9, 6.5, 5.5, 0); } },
    };
    // A hamlet: houses on both sides of a lane
    MARK.hamlet = { r: 105, flat: 13, build: function (put, g, h) {
      for (var k = 0; k < 14; k++) if (h(k + 2) > 0.16) put(k === 9 ? 'barn' : 'house', -78 + (k >> 1) * 26, (k & 1 ? 17 : -17) * (1 + 0.25 * h(k + 30)), k === 9 ? 18 : 9.5 + 4 * h(k + 20), k === 9 ? 11 : 8, k === 9 ? 8 : 6.4 + h(k), (k & 1 ? 0 : Math.PI) + 0.1 * (h(k + 40) - 0.5));
      for (k = 0; k < 7; k++) { var t = 6 + 7 * h(k + 60); put('shade', -84 + k * 27 + 9 * h(k + 70), (k & 1 ? 32 : -32), t * 0.6, t * 0.6, t, 0); }
      g.lane(-104, 0, 104, 0, 5); for (k = 0; k < 4; k++) g.lamp(-75 + k * 50, 4, 6, 0);
    } };
    var WHERE = ['hamlet', 'wind', 'farm', 'hamlet', 'mast', 'solar', 'farm', 'hamlet', 'light', 'glass', 'farm', 'depot', 'wind', 'farm', 'hamlet', 'light', 'factory', 'farm', 'solar', 'light', 'farm', 'farm'];
    function coast(x, z) {                               // low ground beside wide water
      var h = H0(x, z), n = 0;
      if (h < 3 || h > 22) return false;
      for (var k = 0; k < 8; k++) { var c = Math.cos(k * 0.785), s = Math.sin(k * 0.785); if (H0(x + c * 190, z + s * 190) < -1 && H0(x + c * 600, z + s * 600) < -2) n++; }
      return n > 1;
    }

    // A dirt track from a lonely place to the nearest road, or none if something is in the way
    function track(P, o) {
      if (o.name === 'light' || o.name === 'mast' || o.name === 'wind') return;
      var best = null, d2 = 1500 * 1500, i, k, q;
      for (i = 0; i < P.roads.length; i++) for (k = 2; k < P.roads[i].n - 2; k += 2) {
        var R = P.roads[i], dx = R.x[k] - o.x, dz = R.z[k] - o.z, d = dx * dx + dz * dz;
        if (d < d2 && !R.br[k] && floor(R.x[k] / Q) === P.i && floor(R.z[k] / Q) === P.j) { d2 = d; best = [R.x[k], R.z[k]]; }
      }
      if (!best) return;
      var l = Math.sqrt(d2), ux = (best[0] - o.x) / l, uz = (best[1] - o.z) / l, bend = (hash2f(floor(o.x), floor(o.z), 3) - 0.5) * 0.25 * l, n = Math.ceil(l / 24), pts = [], from = o.r * 0.3, me = o, close = P.parts.filter(function (p) { return Math.abs(p[0] - o.x) < o.r + 40 && Math.abs(p[1] - o.z) < o.r + 40; });
      if (o.name === 'hamlet') { var e = ux * Math.cos(o.rot) + uz * Math.sin(o.rot) > 0 ? 100 : -100; from = 0; o = { x: o.x + Math.cos(o.rot) * e, z: o.z + Math.sin(o.rot) * e, r: o.r }; ux = best[0] - o.x; uz = best[1] - o.z; l = Math.sqrt(ux * ux + uz * uz); ux /= l; uz /= l; }
      for (k = 0; k <= n; k++) {
        var s = from + (l - from) * k / n, b = bend * Math.sin(Math.PI * k / n), x = o.x + ux * s - uz * b, z = o.z + uz * s + ux * b, h = H(x, z);
        if (h < 3 || padW(x, z) > 0 || pts.length && Math.abs(h - pts[pts.length - 1][2]) > 0.3 * l / n) return;
        if (P.town && Math.hypot(P.town.x - x, P.town.z - z) < P.town.R + 40 && k < n) return;
        for (q = 0; q < close.length; q++) {             // starts behind the last thing of the place itself
          var p = close[q], c = Math.cos(p[3]), e2 = Math.sin(p[3]), u = Math.abs((x - p[0]) * c + (z - p[1]) * e2) - p[4] / 2, v = Math.abs((z - p[1]) * c - (x - p[0]) * e2) - p[5] / 2;
          if (Math.max(u, v) < 15) { if (from === 0) return; pts.length = 0; break; }
        }
        if (q < close.length) continue;
        for (q = 0; q < P.spots.length; q++) if (P.spots[q] !== me && Math.hypot(P.spots[q].x - x, P.spots[q].z - z) < P.spots[q].r + 6) return;
        for (q = 0; q < P.pylons.length; q++) if (Math.hypot(P.pylons[q].x - x, P.pylons[q].z - z) < 26) return;
        pts.push([x, z, h]);
      }
      for (k = 0; k < pts.length - 1; k++) P.streets.push([pts[k][0], pts[k][1], pts[k + 1][0], pts[k + 1][1], 3.6]);
    }

    // Everything in one cell. parts: [x, z, y, rot, w, d, h, kind, 0..1]; the box w along rot, d across, standing on y
    W.plan = memo(70, function (i, j) {
      var id = hash2i(i, j, seed ^ 0x9e01), t = townAt(i, j), k;
      var P = { i: i, j: j, town: t, roads: roadsIn(i, j), pylons: wiresIn(i, j), site: null, streets: [], parts: [], lamps: [], smoke: [], turn: [], ships: [], spots: [] };
      if (t) { var tp = townPlan(t); P.parts = tp.parts; P.streets = tp.streets; P.lamps = tp.lamps; }
      P.pylons.forEach(function (p) { P.parts.push([p.x, p.z, p.y, p.rot, 6.5, 6.5, PYLON, C.KIND.pylon, 0]); });
      var st = siteAt(i, j);
      if (st) { P.site = st; P.spots.push({ x: st.x, z: st.z, r: st.r, name: st.kind }); st.parts.forEach(function (p) { P.parts.push(p); }); st.lanes.forEach(function (l) { P.streets.push(l); }); }
      W.airportsNear((i + 0.5) * Q, (j + 0.5) * Q, Q * 0.71 + 2300, box9).slice().forEach(function (a) { W.baseParts(a).forEach(function (p) { if (floor(p[0] / Q) === i && floor(p[1] / Q) === j) P.parts.push(p); }); });
      function mark(name, x, z, key) {
        var m = MARK[name], rot = hash2f(key, 3, id) * 6.283, c = Math.cos(rot), s = Math.sin(rot), n = 0;
        if (!roomFor(i, j, x, z, m.r, P.spots) || flatness(x, z, m.r) > m.flat) return false;
        W.masks(x, z, H0(x, z), 0.05, mk0);
        if (mk0.temp < 0.2) return false;
        var g = { smoke: P.smoke, turn: P.turn, last: function () { return P.parts.length - 1; },
          lane: function (u0, v0, u1, v1, w) { P.streets.push([x + u0 * c - v0 * s, z + u0 * s + v0 * c, x + u1 * c - v1 * s, z + u1 * s + v1 * c, w]); },
          lamp: function (u, v, h, type) { var X = x + u * c - v * s, Z = z + u * s + v * c; P.lamps.push([X, Z, H(X, Z) + h, type]); },
          lampAt: function (type, up) { var p = P.parts[P.parts.length - 1]; if (p[7] === C.KIND.blades) p = P.parts[P.parts.length - 2]; P.lamps.push([p[0], p[1], p[2] + (up || p[6]) + 1, type]); } };
        m.build(function (kind, u, v, w, d, h, r, up) {
          var X = x + u * c - v * s, Z = z + u * s + v * c, y = foot(X, Z, rot + r, up ? 3 : w, up ? 3 : d, 0.3);
          if (y !== y || tooHigh(X, Z, y, (up || 0) + h + 4)) return false;
          P.parts.push([X, Z, y + (up || 0), rot + r, w, d, h, C.KIND[kind], hash2f(P.parts.length, 5, id)]); n++;
          return true;
        }, g, function (q) { return hash2f(q, key, id ^ 0x55); });
        P.spots.push({ x: x, z: z, r: m.r, name: name, rot: rot });
        return n > 0;
      }
      if (t) {                                           // what belongs to a town stands around it
        var own = [['water'], ['water', 'factory', 'glass'], ['water', 'factory', 'factory', 'depot', 'glass']][t.size];
        for (k = 0; k < own.length; k++) for (var q = 0; q < 7; q++) { var an = hash2f(k, 200 + q, id) * 6.283, di = t.R + MARK[own[k]].r + 65 + 500 * hash2f(k, 220 + q, id); if (mark(own[k], t.x + Math.cos(an) * di, t.z + Math.sin(an) * di, 300 + k * 10 + q)) break; }
      }
      for (k = 0; k < WHERE.length; k++) {
        if (hash2f(k, 100, id) > 0.8) continue;
        var m = MARK[WHERE[k]], best = null, top = -1e9;
        for (q = 0; q < (m.high || m.coast ? 9 : 2); q++) {
          var x = i * Q + m.r + 8 + hash2f(k, 110 + q, id) * (Q - 2 * m.r - 16), z = j * Q + m.r + 8 + hash2f(k, 130 + q, id) * (Q - 2 * m.r - 16);
          if (m.coast) { if (coast(x, z)) { best = [x, z]; break; } continue; }
          var hh = H0(x, z);
          if (hh > 5 && hh < 1300 && (m.high ? hh > top : !best)) { top = hh; best = [x, z]; }
        }
        if (best) mark(WHERE[k], best[0], best[1], k);
      }
      for (k = 0; k < 9 && P.ships.length < 4; k++) {    // ships go round in wide circles on deep water
        var R = [260, 120, 60][k % 3] * (0.8 + 0.5 * hash2f(k, 150, id)), sx = i * Q + R + 60 + hash2f(k, 151, id) * (Q - 2 * R - 120), sz = j * Q + R + 60 + hash2f(k, 152, id) * (Q - 2 * R - 120), deep = H0(sx, sz) < -3;
        for (q = 0; q < 16 && deep; q++) deep = H0(sx + Math.cos(q * 0.3927) * (R + 45), sz + Math.sin(q * 0.3927) * (R + 45)) < -2.5;
        if (!deep || roadGap(P.roads, sx, sz, R + 60)) continue;
        for (q = 0; q < P.ships.length && deep; q++) { var o = P.ships[q]; deep = Math.hypot(o.x - sx, o.z - sz) > o.r + R + 100; }
        if (deep) P.ships.push({ x: sx, z: sz, r: R, kind: k % 3, at: hash2f(k, 153, id) * 6.283, way: hash2f(k, 154, id) < 0.5 ? -1 : 1 });
      }
      P.spots.forEach(function (o) { track(P, o); });
      P.roads.forEach(function (r) {                     // bridges: deck pieces and piers of the points in this cell
        for (var q = 0; q < r.n - 1; q++) if (r.br[q] && r.br[q + 1] && floor(r.x[q] / Q) === i && floor(r.z[q] / Q) === j) {
          var dx = r.x[q + 1] - r.x[q], dz = r.z[q + 1] - r.z[q], y = (r.y[q] + r.y[q + 1]) / 2, a = Math.atan2(dz, dx), mx = (r.x[q] + r.x[q + 1]) / 2, mz = (r.z[q] + r.z[q + 1]) / 2, bed = H(mx, mz);
          P.parts.push([mx, mz, y - 1.5, a, 16.4, r.w + 2, 1.4, C.KIND.deck, (r.y[q + 1] - r.y[q]) / 16]);
          if (q % 3 === 0 && y - bed > 4) P.parts.push([mx, mz, bed - 1, a, 2.2, r.w * 0.8, y - 1.5 - bed + 1, C.KIND.pier, 0]);
        }
      });
      return P;
    });

    // ---------- squares of 8 m that something of the above needs: no trees, no old farms ----------
    var takenIn = memo(48, function (i, j) {
      var N = Q / 8, bits = new Uint8Array(N * N >> 3), P = W.plan(i, j), X0 = i * Q, Z0 = j * Q;
      function disc(x, z, r) {
        var a0 = Math.max(0, floor((x - r - X0) / 8)), a1 = Math.min(N - 1, floor((x + r - X0) / 8)), b0 = Math.max(0, floor((z - r - Z0) / 8)), b1 = Math.min(N - 1, floor((z + r - Z0) / 8)), e = (r + 4) * (r + 4);
        for (var b = b0; b <= b1; b++) for (var a = a0; a <= a1; a++) { var dx = X0 + a * 8 + 4 - x, dz = Z0 + b * 8 + 4 - z; if (dx * dx + dz * dz <= e) bits[(b * N + a) >> 3] |= 1 << (a & 7); }
      }
      P.roads.forEach(function (r) { for (var k = 0; k < r.n; k++) { disc(r.x[k], r.z[k], r.w / 2 + 5); if (k) disc((r.x[k] + r.x[k - 1]) / 2, (r.z[k] + r.z[k - 1]) / 2, r.w / 2 + 5); } });
      P.streets.forEach(function (s) { var l = Math.hypot(s[2] - s[0], s[3] - s[1]), n = Math.ceil(l / 8); for (var k = 0; k <= n; k++) disc(s[0] + (s[2] - s[0]) * k / n, s[1] + (s[3] - s[1]) * k / n, s[4] / 2 + 5); });
      P.parts.forEach(function (p) {
        if (p[7] === C.KIND.blades) return;
        var w = p[4] / 2, d = p[5] / 2, c = Math.cos(p[3]), s = Math.sin(p[3]), long = Math.max(w, d), thin = Math.min(w, d), n = Math.max(1, Math.ceil(long / Math.max(thin, 4)));
        for (var k = 0; k < n; k++) { var q = n > 1 ? (long - thin) * (2 * k / (n - 1) - 1) : 0; disc(p[0] + q * (w >= d ? c : -s), p[1] + q * (w >= d ? s : c), Math.max(thin * 1.42, n > 1 ? 0 : long) + 4); }
      });
      if (P.site) disc(P.site.x, P.site.z, P.site.r + 6);
      return bits;
    });
    var lastB = null, lastI = NaN, lastJ = NaN;
    // How much of the ground at x, z belongs to a town or site (0..1), and how much of that is paved. Colours only
    W.built = function (x, z, out) {
      var i = floor(x / Q), j = floor(z / Q), t = townAt(i, j), s = siteAt(i, j); out.own = out.paved = 0; if (!t && !s) return out;
      if (t) { var r = Math.sqrt((x - t.x) * (x - t.x) + (z - t.z) * (z - t.z)); if (r < t.R * 1.5 + 70) { r *= 0.7 + 0.42 * soft(x, z, 256, 71) + 0.24 * soft(x, z, 64, 72); out.own = ss(t.R + 70, t.R - 10, r); out.paved = t.size ? ss(t.R * 0.85, t.R * 0.4, r) * (t.size === 2 ? 0.95 : 0.6) : 0; } }
      if (s) { r = Math.sqrt((x - s.x) * (x - s.x) + (z - s.z) * (z - s.z)); if (r < s.r * 1.5 + 60) { r *= 0.7 + 0.3 * soft(x, z, 128, 73) + 0.36 * soft(x, z, 32, 74); out.own = Math.max(out.own, ss(s.r + 40, s.r, r)); out.paved = Math.max(out.paved, s.kind === 'base' ? 0.55 * ss(s.r, s.r * 0.7, r) : 0); } }
      return out;
    };
    var bt = {};
    W.blocked = function (x, z) {                        // is something built at this spot?
      var i = floor(x / Q), j = floor(z / Q), a = floor((x - i * Q) / 8), b = floor((z - j * Q) / 8);
      if (i !== lastI || j !== lastJ) { lastB = takenIn(i, j); lastI = i; lastJ = j; }
      return (lastB[(b * (Q / 8) + a) >> 3] >> (a & 7) & 1) === 1;
    };
    function blockedRound(x, z, r) { for (var a = -r; a <= r; a += 7) for (var b = -r; b <= r; b += 7) if (W.blocked(x + a, z + b)) return true; return false; }

    // ---------- houses, 1024 m cells. All stay 40 m inside the cell ----------
    W.housesInCell = function (ix, iz) {
      var out = [], id = hash2i(ix, iz, seed ^ 0x40d5e), roll = hash2f(ix, iz, seed ^ 0x3a11), near = [], mk = {};
      var X0 = ix * 1024, Z0 = iz * 1024;
      if (roll > 0.36) return new Float32Array(0);
      W.airportsNear(X0 + 512, Z0 + 512, 7200, near);
      function put(lx, lz, rot, kind, scale) {
        if (out.length >= 240 || lx < 40 || lz < 40 || lx > 984 || lz > 984) return;
        var x = X0 + lx, z = Z0 + lz, y = H(x, z);
        if (y < 4) return;
        var a = H(x - 7, z), b = H(x + 7, z), c = H(x, z - 7), d = H(x, z + 7);
        var lo = Math.min(y, a, b, c, d), slope = Math.sqrt((b - a) * (b - a) + (d - c) * (d - c)) / 14;
        if (slope > 0.14 || lo < 3) return;
        W.masks(x, z, y, slope, mk);
        if (mk.pad > 0 || mk.forest > 0.35 || mk.temp < 0.25) return;
        for (var k = 0; k < near.length; k++) if (inTheWay(near[k], x, z, y, C.HOUSE[kind].h * scale)) return;
        if (blockedRound(x, z, 14)) return;
        out.push(lx, lz, lo - 0.3, rot, kind, scale);
      }
      var cx = 200 + 624 * hash2f(1, 0, id), cz = 200 + 624 * hash2f(2, 0, id), rot = Math.PI * hash2f(3, 0, id);
      var c = Math.cos(rot), s = Math.sin(rot), i;
      if (roll < 0.055) {                                // village: plots on both sides of two streets
        var count = 14 + floor(24 * hash2f(4, 0, id));
        for (i = 0; i < count; i++) {
          var along = ((i >> 2) - count / 8) * 32 + 8 * hash2f(i, 1, id), off = ((i & 1) ? 17 : -17) + 3 * hash2f(i, 2, id);
          var pu = (i & 2) ? along : off, pv = (i & 2) ? off : along;
          if ((i & 2) === 0 && Math.abs(along) < 38) continue; // keep the crossing free
          put(cx + pu * c - pv * s, cz + pu * s + pv * c, rot + ((i & 2) ? 0 : Math.PI / 2), 0, 0.85 + 0.3 * hash2f(i, 3, id));
        }
      } else {                                           // farm
        put(cx, cz, rot, 0, 0.9 + 0.3 * hash2f(5, 0, id));
        put(cx + 34 * c, cz + 34 * s, rot + Math.PI / 2, 1, 0.8 + 0.4 * hash2f(6, 0, id));
        if (hash2f(7, 0, id) < 0.5) put(cx - 34 * s + 8 * c, cz + 34 * c + 8 * s, rot, 1, 0.8);
        if (hash2f(8, 0, id) < 0.6) put(cx + 56 * c, cz + 56 * s, 0, 2, 0.9 + 0.3 * hash2f(9, 0, id));
      }
      return new Float32Array(out);
    };

    // ---------- fields: the same sums as fsNoise, fsField and farm in surfaces.js, so hedge trees stand on the drawn hedges ----------
    function soft(x, z, cell, s) {
      x /= cell; z /= cell;
      var i = floor(x), j = floor(z), a = x - i, b = z - j, m = 16384 / cell - 1;
      a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b);
      var i1 = (i + 1) & m, j1 = (j + 1) & m; i &= m; j &= m;
      return (hash2f(i, j, s) * (1 - a) + hash2f(i1, j, s) * a) * (1 - b) + (hash2f(i, j1, s) * (1 - a) + hash2f(i1, j1, s) * a) * b;
    }
    function farmland(x, z, h, slope, m) {
      return (1 - ss(0.08, 0.13, slope)) * ss(0.24, 0.34, m.moist) * (1 - ss(0.74, 0.86, m.moist)) * (1 - ss(0.08, 0.3, m.forest)) * (1 - ss(0.02, 0.3, m.pad))
        * ss(0.38, 0.46, m.temp) * ss(4, 8, h) * ss(0.34, 0.42, soft(x, z, 2048, 24));
    }
    // Metres to the edge of the field at x, z; fields without a hedge count as far away
    function toHedge(x, z) {
      var qx = x + 90 * (soft(x, z, 512, 31) - 0.5), qz = z + 90 * (soft(x, z, 512, 32) - 0.5), row = floor(qz / 128);
      qx += 128 * (row & 1);
      var col = floor(qx / 256), lx = qx - col * 256, lz = qz - row * 128, i = col & 63, j = row & 127, wide = 256;
      if (hash2f(i, j, 33) > 0.45) { wide = 128; if (lx >= 128) { lx -= 128; i += 64; } }
      return hash2f(i, j, 36) > 0.3 ? Math.min(lx, wide - lx, lz, 128 - lz) : 99;
    }
    W.toHedge = toHedge;

    // ---------- trees, 1024 m cells, one possible tree per 11 m square: forests, hedgerows, copses, river banks, lone trees ----------
    var N1 = 34, tH = new Float64Array(N1 * N1), tF = new Float64Array(N1 * N1), tT = new Float64Array(N1 * N1), tM = new Float64Array(N1 * N1), tA = new Float64Array(N1 * N1), tW = new Float64Array(N1 * N1);
    var NT = 92, SQ = 1024 / NT, tBuf = new Float32Array(NT * NT * 4);
    W.treesInCell = function (ix, iz) {
      var X0 = ix * 1024, Z0 = iz * 1024, i, j, k, mk = {}, near = [], c = 0;
      var tseed = seed ^ 0x7ee5;
      for (j = 0; j < N1; j++) for (i = 0; i < N1; i++) tH[j * N1 + i] = H(X0 + i * 32, Z0 + j * 32);
      for (j = 0; j < 33; j++) for (i = 0; i < 33; i++) {
        k = j * N1 + i;
        var sx = (tH[k + 1] - tH[k]) / 32, sz = (tH[k + N1] - tH[k]) / 32;
        var sl = Math.sqrt(sx * sx + sz * sz);
        W.masks(X0 + i * 32, Z0 + j * 32, tH[k], sl, mk);
        tA[k] = farmland(X0 + i * 32, Z0 + j * 32, tH[k], sl, mk);
        tW[k] = ss(0.2, 0.55, mk.moist) * (1 - ss(0.5, 0.9, sl));      // how well trees grow in the open
        W.built(X0 + i * 32, Z0 + j * 32, bt); mk.forest *= 1 - 0.93 * bt.own; tA[k] *= 1 - bt.own;
        tM[k] = mk.moist;
        tF[k] = mk.pad > 0.5 ? -1 : mk.forest;           // -1: no lone trees either
        tT[k] = mk.grow;
      }
      W.airportsNear(X0 + 512, Z0 + 512, 7200, near);
      var houses = W.housesInCell(ix, iz);
      for (j = 0; j < NT; j++) for (i = 0; i < NT; i++) {
        var gx = ix * NT + i, gz = iz * NT + j;
        var lx = (i + 0.08 + 0.84 * hash2f(gx, gz, tseed)) * SQ, lz = (j + 0.08 + 0.84 * hash2f(gx, gz, tseed + 1)) * SQ;
        var a = lx / 32, b = lz / 32, ia = floor(a), ib = floor(b);
        a -= ia; b -= ib;
        k = ib * N1 + ia;
        var f = (tF[k] * (1 - a) + tF[k + 1] * a) * (1 - b) + (tF[k + N1] * (1 - a) + tF[k + N1 + 1] * a) * b;
        if (f < 0) continue;
        var t = tT[k], pick = hash2f(gx, gz, tseed + 2);
        if (t < 0.09) continue;
        var x = X0 + lx, z = Z0 + lz, chance = 0.95 * f, low = 0.1;
        if (chance < pick && tA[k] > 0.5) { if (toHedge(x, z) < 6) { chance = 0.92; low = 0.4; } else chance = Math.max(chance, 0.007); }
        else if (chance < pick) {                        // open ground: copses, green river banks, lone trees
          chance = Math.max(chance, 0.035 + tW[k] * (0.8 * ss(0.56, 0.74, soft(x, z, 128, 61) * 0.7 + soft(x, z, 512, 62) * 0.3) + 0.3 * ss(9, 3, tH[k])));
          if (tM[k] < 0.12) chance = 0.0008;            // desert
          low = 0.3;
        }
        if (pick > chance) continue;
        var y = H(x, z);
        if (y < 1.5) continue;
        var kr = hash2f(gx, gz, tseed + 3), kind = kr < low ? 2 : hash2f(gx, gz, tseed + 4) < ss(0.62, 0.36, t) * 0.9 + 0.06 ? 1 : 0;
        var scale = kind === 2 ? 1.1 + 1.3 * hash2f(gx, gz, tseed + 5) : 1.65 + hash2f(gx, gz, tseed + 5) * (1.0 + 0.65 * Math.min(1, f * 1.5)), bad = false; if (t < 0.28) scale *= 0.45 + 0.55 * ss(0.09, 0.28, t);   // small ones at the tree line
              // 18 to 36 m, conifers to 50 m
        for (var q = 0; q < near.length && !bad; q++) bad = inTheWay(near[q], x, z, y, C.TREE_H[kind] * scale + 3);
        for (q = 0; q < houses.length && !bad; q += 6) {
          var dx = houses[q] - lx, dz = houses[q + 1] - lz;
          bad = dx * dx + dz * dz < 420;
        }
        if (bad || W.blocked(x, z)) continue;
        tBuf[c++] = lx; tBuf[c++] = lz;
        tBuf[c++] = y - 0.35;
        tBuf[c++] = kind + scale * 0.1;
      }
      return tBuf.slice(0, c);
    };

    return W;
  };
  return C;
}

FS.coreFn = core;
FS.C = core();
FS.origin = FS.origin || { x: 0, z: 0 };
})();
