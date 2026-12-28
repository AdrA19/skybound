(function () {
'use strict';
// SIGNS (stated only here). Body axes as Three.js: +X right, +Y up, -Z forward, origin = centre of gravity.
// World: +Y up, north = -Z, east = +X. SI units, radians inside; the shown hdg, pitch, bank are degrees.
// w = turn rates in body axes: w.x > 0 nose up, w.y > 0 nose LEFT, w.z > 0 roll LEFT.
// Input: e +1 pull, a +1 roll right, r +1 nose right, trim +1 nose up. alpha + = nose above the airflow,
// beta + = air comes from the right. Bank + = right wing down.
const PROP = {
  DT: 1 / 120, G: 9.81, RHO: 1.225, M: 1000, S: 16.2, B: 11, C: 1.49, IX: 1825, IY: 2667, IZ: 1285,
  CL0: 0.35, CLA: 4.8, KI: 0.0566, CD0: 0.031, FL: [0, 0.25, 0.55], FD: [0, 0.012, 0.045],
  TS: 2500, VZ: 95, IDLE: 0.03,
  CM0: -0.016, CMA: 1.0, CMQ: 12.4, CME: 0.30, CMMAX: 0.32, TRIM_UP: 0.15, TRIM_DN: 0.02,
  CLB: 0.089, CLP: 0.47, CLR: 0.096, CLDA: 0.045, CNB: 0.065, CNR: 0.12, CNDR: 0.012, CNDA: 0.001, CYB: 0.31,
  HWING: 0.9,
  // indicated speeds, m/s
  Vs0: 21.7, Vs1: 25.2, Vfe: 44, Vno: 66, Vne: 84, VBREAK: 110,
  GEAR_H: 1.11,                                  // centre of gravity above the ground at rest
  WHEELS: [                                      // tyre bottom with the leg unloaded, r = tyre radius
    { x: 0, y: -1.2, z: -1.35, r: 0.18, nose: true },
    { x: -1.27, y: -1.2, z: 0.3, r: 0.21, nose: false },
    { x: 1.27, y: -1.2, z: 0.3, r: 0.21, nose: false }],
  LEG_K: 35000, LEG_C: 3400, LEG_X: 0.2, NOSE_K: 0.45, SIDE_C: 8000, MU: 0.8, MU_BRAKE: 0.45,
  SINK_MAX: 5, SINK_MAX_ROUGH: 3,
  ST: [0.245, 0.36, 0.20, 0.32], BASE: 1.65, VFINAL: 36, FLAP_FINAL: 1, VAIR: 55, HAIR: 600, name: 'Propeller plane'
};
const HULL = [                                   // hitting the ground with one of these ends the flight
  { x: 0, y: -0.85, z: -2.1, why: 'The propeller hit the ground' },
  { x: -5.5, y: 0.9, z: 0, why: 'A wing tip hit the ground' },
  { x: 5.5, y: 0.9, z: 0, why: 'A wing tip hit the ground' },
  { x: 0, y: -0.75, z: 0, why: 'The landing gear broke' },
  { x: 0, y: 1.0, z: 0, why: 'The plane turned over' },
  { x: 0, y: 1.5, z: 4.6, why: 'The plane turned over' }];
const TAIL = { x: 0, y: -0.2, z: 4.6 };
const HIT = [{ x: 0, y: 0, z: -2.1 }, { x: -5.5, y: 0.9, z: 0 }, { x: 5.5, y: 0.9, z: 0 }, { x: 0, y: 0, z: 4.6 }, { x: 0, y: 0, z: 0 },
  { x: -2.8, y: 0.9, z: 0 }, { x: 2.8, y: 0.9, z: 0 }];
Object.assign(PROP, { HULL, TAIL, HIT });

// Specs with fbw: a flight computer turns the stick into load factor and roll rate (see fbw() below).
// GMAX, GMIN load limits; AMAX, AMIN angle of attack limits; PMAX roll rate; WMAX pitch rate; VCTL full control from this speed;
// ROT highest nose angle while the wheels are down; AB air brake drag.
const JET = Object.assign({}, PROP, {
  name: 'F-16', jet: true, fbw: true, M: 9500, S: 27.9, B: 9.5, C: 3.45, IX: 75000, IY: 85000, IZ: 13000,
  CL0: 0.1, CLA: 4.2, KI: 0.12, CD0: 0.02, FL: [0, 0.15, 0.3], FD: [0, 0.015, 0.04], TMIL: 62000, TAB: 110000, IDLE: 0.03,
  ST: [0.44, 0.62, 0.3, 0.5], HWING: 0, CYB: 0.8,
  GMAX: 9, GMIN: 3, AMAX: 0.42, AMIN: 0.2, PMAX: 4, WMAX: 1, VCTL: 70, ROT: 0.19, AB: 0.11, RETRACT: true,
  Vs0: 55, Vs1: 62, Vfe: 150, Vno: 380, Vne: 420, VBREAK: 480, GEAR_H: 1.88, BASE: 4, VFINAL: 78, FLAP_FINAL: 2, VAIR: 220, HAIR: 1500,
  WHEELS: [
    { x: 0, y: -2, z: -3.4, r: 0.23, nose: true },
    { x: -1.18, y: -2, z: 0.6, r: 0.33, nose: false },
    { x: 1.18, y: -2, z: 0.6, r: 0.33, nose: false }],
  LEG_K: 238000, LEG_C: 30000, NOSE_K: 0.36, SIDE_C: 80000,
  HULL: [
    { x: 0, y: -0.4, z: -8.4, why: 'The nose hit the ground' },
    { x: -4.8, y: -0.05, z: 2.3, why: 'A wing tip hit the ground' },
    { x: 4.8, y: -0.05, z: 2.3, why: 'A wing tip hit the ground' },
    { x: 0, y: -1.45, z: -2, why: 'The belly hit the ground' },
    { x: 0, y: 1.2, z: -4.8, why: 'The plane turned over' },
    { x: 0, y: 3.1, z: 5.6, why: 'The plane turned over' }],
  TAIL: { x: 0, y: -0.6, z: 6.2 },
  HIT: [{ x: 0, y: -0.2, z: -8.6 }, { x: -4.8, y: 0, z: 2.3 }, { x: 4.8, y: 0, z: 2.3 }, { x: 0, y: 0, z: 6.2 }, { x: 0, y: 0, z: 0 },
    { x: -2.4, y: 0, z: 1 }, { x: 2.4, y: 0, z: 1 }]
});
// WM: Mach numbers where the sound barrier's drag starts and peaks, WD: how much; KH: extra drag when the nose is far above the path;
// SPOOL: how fast the engine answers near idle and above (share per second); DISC: propeller area
Object.assign(JET, { fighter: true, GPUSH: 9, WM: [0.9, 1.12], WD: 0.024, KH: 1.5, SPOOL: [0.3, 0.6], VGEAR: 125, VR: 78, CAM: [19, 3.4], KIND: 'jet' });
Object.assign(PROP, { SPOOL: [1.2, 1.2], DISC: 2.84, VE: 42, VR: 28, CAM: [12.5, 2.6], KIND: 'prop' });

// Legs from the static weight: h = tyre bottom below the centre of gravity with free legs, xs = how far they sink in when parked
// noseZ behind mainZ = a tail wheel; hn = its own height then: parked, the nose points up by PITCH0
function legs(o, h, gx, noseZ, mainZ, rn, rm, xs, hn) {
  const W = o.M * o.G, share = mainZ / (mainZ - noseZ), f = xs * 1.36;
  o.TAILW = noseZ > mainZ; o.PITCH0 = o.TAILW ? Math.atan((h - hn) / (noseZ - mainZ)) : 0;
  o.WHEELS = [{ x: 0, y: o.TAILW ? -hn : -h, z: noseZ, r: rn, nose: true }, { x: -gx, y: -h, z: mainZ, r: rm, nose: false }, { x: gx, y: -h, z: mainZ, r: rm, nose: false }];
  o.LEG_X = xs / 0.6; o.LEG_K = (1 - share) * W / 2 / f; o.NOSE_K = share * W / (o.LEG_K * f);
  o.LEG_C = 0.8 * Math.sqrt(o.LEG_K / (2 + o.NOSE_K) * o.M);
  o.SIDE_C = 8 * o.M; o.BASE = Math.abs(mainZ - noseZ); o.GEAR_H = o.TAILW ? h * Math.cos(o.PITCH0) + mainZ * Math.sin(o.PITCH0) - xs : h - xs;
}
// Points that must not touch: nose [y, z], tip [x, y, z], low [x, y, z] (belly, propeller or engine), top [y, z], fin [y, z], tail [y, z]
function hull(o, d) {
  const two = (p, why) => (p[0] ? [-1, 1] : [1]).map(s => ({ x: s * p[0], y: p[1], z: p[2], why }));
  o.HULL = [{ x: 0, y: d.nose[0], z: d.nose[1], why: 'The nose hit the ground' }, ...two(d.tip, 'A wing tip hit the ground'), ...two(d.low, d.lowWhy || 'The belly hit the ground'),
    { x: 0, y: d.belly || d.low[1], z: 0, why: 'The belly hit the ground' }, { x: 0, y: d.top[0], z: d.top[1], why: 'The plane turned over' }, { x: 0, y: d.fin[0], z: d.fin[1], why: 'The plane turned over' }];
  o.TAIL = { x: 0, y: d.tail[0], z: d.tail[1] };
  o.HIT = [{ x: 0, y: 0, z: d.nose[1] }, { x: 0, y: 0, z: 0 }, { x: 0, y: d.fin[0] * 0.6, z: d.fin[1] }];
  for (const s of [-1, 1]) for (const k of [0.35, 0.7, 1]) o.HIT.push({ x: s * d.tip[0] * k, y: d.tip[1], z: d.tip[2] * k });
}
function make(base, o, gear, body) { const r = Object.assign({}, base, o); legs(r, ...gear); hull(r, body); return r; }

const SPORT = make(PROP, {
  name: 'Sport plane', M: 800, S: 12.5, B: 8.6, C: 1.45, IX: 1150, IY: 1800, IZ: 800, TS: 3600, VZ: 130, CD0: 0.026, KI: 0.062, CLB: 0.04, CLDA: 0.085, HWING: -0.3,
  Vs0: 22, Vs1: 25.7, Vfe: 45, Vno: 85, Vne: 110, VBREAK: 140, VAIR: 60, VR: 29, CAM: [10.5, 2.2]
}, [1.15, 1.1, -1.35, 0.3, 0.17, 0.2, 0.09],
{ nose: [-0.8, -2.25], tip: [4.3, -0.1, 0], low: [0, -0.62, 0], top: [1.0, 0.2], fin: [1.35, 4], tail: [-0.05, 3.9] });
const TWIN = make(PROP, {
  name: 'Light twin', M: 2300, S: 18.5, B: 11.5, C: 1.65, IX: 5200, IY: 8800, IZ: 5000, TS: 7200, VZ: 140, CD0: 0.029, CLDA: 0.05, HWING: -0.4, RETRACT: true, VGEAR: 75,
  Vs0: 30.8, Vs1: 35.8, Vfe: 65, Vno: 100, Vne: 125, VBREAK: 155, VFINAL: 48, VAIR: 85, VR: 42, VE: 60, DISC: 3.6, CAM: [15, 3]
}, [1.5, 1.7, -2.3, 0.45, 0.22, 0.26, 0.11],
{ nose: [-0.4, -3.6], tip: [5.75, 0, 0.2], low: [1.85, -1.02, -2.2], lowWhy: 'A propeller hit the ground', belly: -0.68, top: [1.15, 0], fin: [2.1, 5], tail: [-0.1, 4.2] });

const F22 = make(JET, {
  name: 'F-22', M: 20000, S: 78, B: 13.6, C: 5.5, IX: 250000, IY: 290000, IZ: 45000, TMIL: 190000, TAB: 300000, KI: 0.17, CD0: 0.017, ST: [0.54, 0.72, 0.3, 0.5], AMAX: 0.5, PMAX: 3.8, COBRA: 1.9,
  WM: [0.95, 1.18], WD: 0.024, Vno: 420, Vne: 470, VBREAK: 540, VR: 72, CAM: [22, 4]
}, [2.3, 1.6, -5.2, 0.8, 0.28, 0.42, 0.13],
{ nose: [-0.5, -9.8], tip: [6.8, 0, 2.7], low: [0, -1.05, -2], top: [1.25, -6], fin: [3, 6], tail: [-0.45, 7.4] });
const F15 = make(JET, {
  name: 'F-15', M: 16500, S: 56.5, B: 13, C: 4.9, IX: 220000, IY: 250000, IZ: 38000, TMIL: 135000, TAB: 215000, KI: 0.17, PMAX: 3.6, WM: [0.92, 1.15], WD: 0.0205, Vno: 400, Vne: 450, VBREAK: 520, VR: 76, CAM: [22, 4]
}, [2.4, 1.4, -4.6, 0.8, 0.28, 0.44, 0.13],
{ nose: [-0.45, -10.2], tip: [6.5, 0, 3.9], low: [0, -1.1, -2], top: [1.4, -6], fin: [3.7, 7], tail: [-0.6, 7] });
const TYPHOON = make(JET, {
  name: 'Eurofighter', M: 12500, S: 51, B: 11, C: 5, IX: 110000, IY: 125000, IZ: 20000, TMIL: 120000, TAB: 180000, KI: 0.19, PMAX: 4.2, WM: [0.92, 1.15], WD: 0.018, Vno: 400, Vne: 450, VBREAK: 520, VR: 70, CAM: [20, 3.6]
}, [2.15, 1.7, -3.8, 0.7, 0.26, 0.38, 0.13],
{ nose: [-0.4, -8.4], tip: [5.5, -0.3, 4.3], low: [0, -1.42, -2], top: [1.3, -5], fin: [3.6, 5.6], tail: [-0.55, 6] });

const LINER = Object.assign({}, JET, {
  REV: 0.36,                                               // reverse thrust as a share of full power
  fighter: false, liner: true, GPUSH: 2.4, TAB: 0, CL0: 0.3, CLA: 5.2, KI: 0.045, CD0: 0.02, FL: [0, 0.5, 0.95], FD: [0, 0.018, 0.055], ST: [0.25, 0.38, 0.22, 0.34], AMAX: 0.2, AMIN: 0.1,
  GMAX: 2.5, GMIN: 0.5, PMAX: 0.35, WMAX: 0.3, VCTL: 62, AB: 0.065, WM: [0.79, 0.9], WD: 0.05, KH: 0, SPOOL: [0.09, 0.28], MU_BRAKE: 0.3, VGEAR: 110, Vfe: 120, Vno: 175, Vne: 188, VBREAK: 300, VAIR: 140, FLAP_START: 1
});
const A320 = make(LINER, {
  name: 'Airbus A320', M: 62000, S: 122, B: 34, C: 4.2, IX: 3.4e6, IY: 5e6, IZ: 1.7e6, TMIL: 240000, ROT: 0.165, Vs0: 54, Vs1: 72, VFINAL: 70, VR: 68, CAM: [48, 9]
}, [3.84, 3.8, -11.7, 1, 0.38, 0.58, 0.24],
{ nose: [-1.2, -17], tip: [16.9, 0.5, 3.8], low: [5.75, -2.88, -3.5], lowWhy: 'An engine hit the ground', belly: -2.1, top: [2.2, -10], fin: [7.7, 18], tail: [-1.5, 11.5] });
const B747 = make(LINER, {
  name: 'Boeing 747', M: 280000, S: 511, B: 64, C: 8.3, IX: 4.5e7, IY: 6.7e7, IZ: 2.5e7, TMIL: 1000000, ROT: 0.14, PMAX: 0.26, WMAX: 0.26, Vs0: 56, Vs1: 75, VFINAL: 73, VR: 72, CAM: [92, 17]
}, [6, 5.5, -23, 2.2, 0.62, 0.66, 0.3],
{ nose: [-2.1, -30], tip: [32, 1.8, 14], low: [11.7, -4, -6], lowWhy: 'An engine hit the ground', belly: -3.4, top: [4.9, -16], fin: [13.5, 36], tail: [-2.6, 21] });

// Arcade: the cobra goes right round, 180 degrees and flying backwards, unless the player switched that off in the settings
let about = true; const right = K => !!K.arcade && about;
function arcade(o) {
  const c = Object.assign({}, o, { arcade: true, fbw: true, SPOOL: [1.2, 1.2], KH: 0, Vfe: 1000, Vne: 1000, VBREAK: 1e9 });
  if (o.VTOL) c.VTOL = o.VTOL * 1.45;
  if (o.fighter && o.jet) Object.assign(c, { TMIL: o.TMIL * 1.5, TAB: o.TAB * 1.5, COBRA: o.COBRA || 1.75, GMAX: o.GMAX + 4, GMIN: 5, PMAX: 4.5, WMAX: 1.5, SINK_MAX: 9, SINK_MAX_ROUGH: 7 });
  else if (o.liner) Object.assign(c, { TMIL: o.TMIL * 2, TAB: (o.TAB || 0) * 2, TS: o.TS * 2, GMAX: 5, GMIN: 2, PMAX: 1.3, WMAX: 0.5, SINK_MAX: 6, SINK_MAX_ROUGH: 6 });
  else Object.assign(c, { TS: o.TS * 2.4, VZ: o.VZ * 1.45, GMAX: 7, GMIN: Math.max(3, o.GMIN || 0), AMAX: 0.225, AMIN: 0.17, PMAX: 3.2, WMAX: 2, VCTL: o.Vs1 * 1.03, ROT: 0.2 + (o.PITCH0 || 0), AB: 0.06, SINK_MAX: 7, SINK_MAX_ROUGH: 6, VAIR: o.VAIR * 1.35 });
  return c;
}
const SPECS = {};
for (const [k, o] of Object.entries({ prop: PROP, sport: SPORT, twin: TWIN, a320: A320, b747: B747, f16: JET, f22: F22, f15: F15, typhoon: TYPHOON })) SPECS[k] = [o, arcade(o)];
let K = PROP;                                              // the spec of the plane being worked on, set from S.spec
const DEG = 180 / Math.PI;

const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const mix = (a, b, t) => a + (b - a) * t;
const ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const num = (x, a, b, d) => x === x && x != null ? clamp(+x, a, b) : d;   // a broken input must not reach the physics
const slide = (v, to, s) => v + clamp(to - v, -s, s);
const wrap180 = d => { d = (d + 540) % 360; return (d < 0 ? d + 360 : d) - 180; };

// ---------- state ----------
const SHOWN = ['ias', 'tas', 'alt', 'agl', 'vs', 'pitch', 'alpha', 'beta', 'g', 'stall', 'rpm', 'thr', 'eng', 'flapPos', 'trim',
  'brake', 'e', 'a', 'r', 'wheelSpin', 't', 'gearPos', 'dim', 'mach', 'out', 'chute', 'rev', 'hov', 'lift', 'jv'];
const INNER = ['hdg', 'bank', 'spinV', 'load', 'airT', 'contT', 'pend', 'pSink', 'pBounce', 'pU', 'pV', 'pHdg', 'pSpd', 'tail', 'cob', 'cobT', 'cobV', 'cobH', 'hold', 'wire', 'cat'];
const REFS = ['onGround', 'crashed', 'landing', 'pA', 'spec', 'dmg'];

// What is left of the plane, worked out from its real shape by damage.js. lift: share of the wing left; x, z: how far the middle of the
// lift has moved; roll, pitch, yaw: share of the control left; fin: share of the fin; eng: share of the thrust, engX: its sideways arm
const WHOLE = Object.freeze({ hurt: false, lift: 1, x: 0, z: 0, roll: 1, pitch: 1, yaw: 1, fin: 1, drag: 0, eng: 1, engX: 0, pull: 0, shake: 0, eyes: 1, answer: 1, tank: 1, legs: [true, true, true] });
function blank() {
  const S = { p: { x: 0, y: 0, z: 0 }, v: { x: 0, y: 0, z: 0 }, q: { x: 0, y: 0, z: 0, w: 1 }, w: { x: 0, y: 0, z: 0 },
    wind: { x: 0, z: 0 }, wheelLoad: [0, 0, 0], onGround: false, crashed: null, landing: null, pA: null, spec: PROP, dmg: WHOLE };
  for (const k of SHOWN) S[k] = 0;
  for (const k of INNER) S[k] = 0;
  return S;
}

function copy(a, b) {
  b.p.x = a.p.x; b.p.y = a.p.y; b.p.z = a.p.z;
  b.v.x = a.v.x; b.v.y = a.v.y; b.v.z = a.v.z;
  b.w.x = a.w.x; b.w.y = a.w.y; b.w.z = a.w.z;
  b.q.x = a.q.x; b.q.y = a.q.y; b.q.z = a.q.z; b.q.w = a.q.w;
  b.wind.x = a.wind.x; b.wind.z = a.wind.z;
  b.wheelLoad[0] = a.wheelLoad[0]; b.wheelLoad[1] = a.wheelLoad[1]; b.wheelLoad[2] = a.wheelLoad[2];
  let i;
  for (i = 0; i < SHOWN.length; i++) b[SHOWN[i]] = a[SHOWN[i]];
  for (i = 0; i < INNER.length; i++) b[INNER[i]] = a[INNER[i]];
  for (i = 0; i < REFS.length; i++) b[REFS[i]] = a[REFS[i]];
  return b;
}

function lerp(a, b, t, o) {
  copy(b, o);
  const s = 1 - t;
  o.p.x = a.p.x * s + b.p.x * t; o.p.y = a.p.y * s + b.p.y * t; o.p.z = a.p.z * s + b.p.z * t;
  o.v.x = a.v.x * s + b.v.x * t; o.v.y = a.v.y * s + b.v.y * t; o.v.z = a.v.z * s + b.v.z * t;
  o.w.x = a.w.x * s + b.w.x * t; o.w.y = a.w.y * s + b.w.y * t; o.w.z = a.w.z * s + b.w.z * t;
  const p = a.q, q = b.q, d = p.x * q.x + p.y * q.y + p.z * q.z + p.w * q.w < 0 ? -s : s; // the short way round
  const x = p.x * d + q.x * t, y = p.y * d + q.y * t, z = p.z * d + q.z * t, w = p.w * d + q.w * t;
  const l = 1 / Math.sqrt(x * x + y * y + z * z + w * w);
  o.q.x = x * l; o.q.y = y * l; o.q.z = z * l; o.q.w = w * l;
  for (let i = 0; i < SHOWN.length; i++) { const k = SHOWN[i]; o[k] = a[k] * s + b[k] * t; }
  o.hdg = (a.hdg + wrap180(b.hdg - a.hdg) * t + 360) % 360;
  o.bank = wrap180(a.bank + wrap180(b.bank - a.bank) * t);
  return o;
}

// ---------- shared scratch: nothing is allocated while flying ----------
const G = { h: 0, nx: 0, ny: 1, nz: 0, water: false }, UV = { u: 0, v: 0 };
let m00, m01, m02, m10, m11, m12, m20, m21, m22;           // body to world
function setMatrix(q) {
  const x = q.x, y = q.y, z = q.z, w = q.w;
  m00 = 1 - 2 * (y * y + z * z); m01 = 2 * (x * y - w * z); m02 = 2 * (x * z + w * y);
  m10 = 2 * (x * y + w * z); m11 = 1 - 2 * (x * x + z * z); m12 = 2 * (y * z - w * x);
  m20 = 2 * (x * z - w * y); m21 = 2 * (y * z + w * x); m22 = 1 - 2 * (x * x + y * y);
}
let FX, FY, FZ, MX, MY, MZ;                                // force in world axes, turning moment in body axes
let owx, owy, owz;                                         // turn rate in world axes
let rx, ry, rz, px, py, pz, vx, vy, vz;                    // a body point: arm, place and speed in the world
function point(S, b) {
  rx = m00 * b.x + m01 * b.y + m02 * b.z; ry = m10 * b.x + m11 * b.y + m12 * b.z; rz = m20 * b.x + m21 * b.y + m22 * b.z;
  px = S.p.x + rx; py = S.p.y + ry; pz = S.p.z + rz;
  vx = S.v.x + owy * rz - owz * ry; vy = S.v.y + owz * rx - owx * rz; vz = S.v.z + owx * ry - owy * rx;
}
function push(fx, fy, fz) {                                // world force at the current point
  FX += fx; FY += fy; FZ += fz;
  const tx = ry * fz - rz * fy, ty = rz * fx - rx * fz, tz = rx * fy - ry * fx;
  MX += m00 * tx + m10 * ty + m20 * tz; MY += m01 * tx + m11 * ty + m21 * tz; MZ += m02 * tx + m12 * ty + m22 * tz;
}

function crash(S, why) {
  S.crashed = why;
  S.v.x = S.v.y = S.v.z = S.w.x = S.w.y = S.w.z = 0;
  S.ias = S.tas = S.vs = S.rpm = S.eng = S.stall = S.spinV = 0;
  S.g = 1; S.pend = 0;
  return S;
}

// Newtons at this power setting (0..1). A jet gives dry thrust up to 80 %, then lights the afterburner.
// Pulled back, a propeller is turned by the air and brakes. Big fans lose push with speed; fighters gain some from the rammed air up high.
function thrust(eng, fwd, sigma, mach) {
  if (!K.jet) {
    const off = 1 - eng;
    return (K.IDLE + (1 - K.IDLE) * eng) * K.TS * sigma * (1 - (fwd / K.VZ) * (fwd / K.VZ)) - (K.arcade ? 0 : off * off * 0.12 * 0.5 * K.RHO * sigma * fwd * fwd * K.DISC);
  }
  if (!K.TAB) return Math.pow(sigma, 0.7) * K.TMIL * (K.IDLE + (1 - K.IDLE) * eng) * (1 - (K.fighter && !K.FAN ? 0.2 : 0.49) * Math.sqrt(Math.min(mach, 1)));
  return Math.pow(sigma, 0.7) * (1 + 0.5 * mach * (1 - sigma) + (K.RAM ? K.RAM * clamp(mach - 1.2, 0, 2) * (1 - ss(2.7, 3.3, mach)) : 0)) * (eng < 0.8 ? K.TMIL * (K.IDLE + (1 - K.IDLE) * eng / 0.8) : K.TMIL + (K.TAB - K.TMIL) * (eng - 0.8) / 0.2);
}
const soundAt = y => Math.sqrt(401.87 * Math.max(216.65, 288.15 - 0.0065 * Math.max(0, y)));   // sound is slower in the cold air up high
const waveDrag = mach => K.jet ? K.WD * ss(K.WM[0], K.WM[1], mach) * (1 - 0.35 * ss(1.2, 2, mach)) : 0;   // the sound barrier

// Flight computer. Stick in the middle keeps the path (and the height in a turn); pull asks for load, up to what the wing can give.
// load: wanted load factor from the mouse steering, or null to use the stick
function fbw(S, V, QS, alpha, sb, ias, CL, onWheels, load) {
  const w = S.w, ctl = ss(0.35 * K.VCTL, K.VCTL, ias);
  if (S.cob > 0 && !onWheels) {                                 // wings held still, only the nose moves
    // Arcade: right round until the nose points backwards, and it stays there as long as the key is held
    const back = alpha < -1.4 ? alpha + 2 * Math.PI : alpha, up = right(K) ? S.cob === 1 ? 4.6 * clamp((Math.PI - back) * 2.2, -1, 1) : -Math.min(4.6, 0.7 + 2.6 * back) : S.cob === 1 ? 2.5 * (1 - ss(K.COBRA - 0.5, K.COBRA + 0.12, S.alpha)) + 0.2 : -Math.min(1.9, 0.5 + 1.4 * S.alpha);
    MX += K.IX * 9 * (up - w.x) + (K.IZ - K.IY) * w.y * w.z; MY += K.IY * 5 * (-0.6 * sb - w.y) + (K.IX - K.IZ) * w.z * w.x; MZ += K.IZ * 6 * (0 - w.z) + (K.IY - K.IX) * w.x * w.y;
    return;
  }
  if (onWheels) {
    const lim = clamp((K.ROT - Math.asin(clamp(-m12, -1, 1))) / 0.07, 0, 1);
    MX += K.IX * ctl * (S.e > 0 ? (S.e * 0.35 * lim - w.x) * 5 : (S.e * 0.1 - w.x) * 1.5);
    MY += K.IY * ctl * (-S.r * 0.3 - w.y) * 2;
    MZ += K.IZ * ctl * (-S.a * 0.5 - w.z) * 3;
    return;
  }
  const Vs = Math.max(V, 0.5 * K.VCTL), W = K.M * K.G;
  const cp = Math.sqrt(m10 * m10 + m11 * m11), cb = cp > 0.01 ? m11 / cp : 1, t = ss(0, 0.5, cb);
  const hold = cp * (t / Math.max(cb, 0.4) + (1 - t) * cb);     // load that keeps the path level across the bank
  const gMax = K.GMAX * (1 - 0.45 * ss(0.85, 1, S.dim));        // a pilot about to pass out lets go
  const nz = load != null ? clamp(load, -(K.GPUSH || K.GMIN), gMax) : S.e > 0 ? hold + S.e * Math.max(0, gMax - hold) : hold + S.e * (hold + K.GMIN);
  const want = clamp((nz * W / Math.max(QS, 1) - K.CL0 - flapAt(K.FL, S.flapPos)) / K.CLA, load < -K.GMIN * 0.5 && K.GPUSH ? -0.3 : -K.AMIN, K.AMAX);
  let wx = clamp(4 * (want - alpha) + (QS * CL / W - m11) * K.G / Vs, -K.WMAX, K.WMAX);
  const up = S.agl - K.GEAR_H;                                  // just off the runway: keep the tail out of the ground
  if (up < 8) wx = Math.min(wx, 3 * (K.ROT + up * 0.045 - Math.asin(clamp(-m12, -1, 1))));
  let roll = S.a;
  if (load == null && K.arcade && Math.abs(roll) < 0.05 && m11 > 0.7 && cp > 0.5) roll = clamp(m10 * 0.7, -0.25, 0.25); // small banks level themselves
  // Roll about the flight path, not the nose: otherwise a fast roll swings the nose sideways and the plane wobbles.
  const wy = clamp(-2.5 * sb - S.r * 0.25 + K.G * m10 / Vs - roll * K.PMAX * Math.sin(alpha), -1.6, 1.6);
  const wz = -roll * K.PMAX, off = 1 - ctl;
  // The last term of each line cancels the gyroscopic part that the integrator subtracts.
  let cx = K.IX * (ctl * 8 * (wx - w.x) + off * (-1.5 * alpha - w.x)) + ctl * (K.IZ - K.IY) * w.y * w.z;
  let cy = K.IY * (ctl * 5 * (wy - w.y) + off * (-1.5 * sb - w.y)) + ctl * (K.IX - K.IZ) * w.z * w.x;
  let cz = K.IZ * (ctl * 8 * (wz - w.z) - off * w.z) + ctl * (K.IY - K.IX) * w.x * w.y;
  const D = S.dmg;
  if (D.hurt) {                                                 // the computer can only use the surfaces that are still there
    const px = QS * K.C * 0.35 * D.pitch, py = QS * K.B * 0.04 * D.yaw, pz = QS * K.B * 0.05 * D.roll, tail = 2 * D.pitch - 1, fin = 2 * D.fin - 1;
    const slow = 0.4 + 0.6 * D.answer;
    cx = clamp(cx * slow, -px, px) - QS * K.C * (0.25 * tail * Math.sin(alpha) + 2 * w.x * K.C / Math.max(V, 20));
    cy = clamp(cy, -py, py) - QS * K.B * (0.05 * fin * sb + 0.1 * w.y * K.B / Math.max(V, 20));
    cz = clamp(cz * slow, -pz, pz) - QS * K.B * 0.15 * w.z * K.B / Math.max(V, 20);
  }
  MX += cx; MY += cy; MZ += cz;
}

const sigmaAt = y => Math.exp(-Math.max(0, y) / 9600);     // thinner air higher up
const flapAt = (list, f) => f <= 1 ? list[0] + (list[1] - list[0]) * f : list[1] + (list[2] - list[1]) * (f - 1);
const cellOf = v => Math.floor(v / FS.C.CELL);

function rollFriction(S, world) {
  const a = world.airportInCell(cellOf(S.p.x), cellOf(S.p.z));
  if (!a) return 0.08;
  world.toLocal(a, S.p.x, S.p.z, UV);
  if (Math.abs(UV.u) > a.hu || Math.abs(UV.v) > a.hv) return 0.08;
  if (a.paved) {
    const r = world.layout(a).rects;
    for (let i = 0; i < r.length; i++) if (UV.u >= r[i].u0 && UV.u <= r[i].u1 && UV.v >= r[i].v0 && UV.v <= r[i].v1) return 0.02;
  }
  return 0.045;                                            // mown grass
}

// ---------- buildings, trees, houses ----------
const NONE = [];
const cells = [];                                          // the last few 1024 m cells flown through at low height
let cellsOf = null, cellsNext = 0;
function lowCell(world, ix, iz) {
  if (cellsOf !== world) { cellsOf = world; cells.length = 0; cellsNext = 0; }
  let c = null;
  for (let i = 0; i < cells.length; i++) if (cells[i].ix === ix && cells[i].iz === iz) c = cells[i];
  if (!c) {
    c = { ix, iz, trees: null, houses: world.housesInCell(ix, iz) };
    cells[cellsNext] = c; cellsNext = (cellsNext + 1) % 4;
  }
  if (!c.houses.length) c.houses = world.housesInCell(ix, iz);   // empty until ground.js has them
  if (!c.trees) c.trees = FS.terrain.treesIn(ix, iz);      // only the trees that are drawn; null until they are loaded
  return c;
}
// Something hard touched the plane at body point b. main.js sets onStrike: true = only that part broke, the flight goes on
let onStrike = null;
const broke = (S, b, why, world) => !!(onStrike && onStrike(S, b, why, world));
const NOTHING = [];                                         // the buildings of a base stand in the ground plan (ground.js)
function hitSomething(S, world) {
  const HIT = K.HIT;
  let i, k;
  const a = world.airportInCell(cellOf(S.p.x), cellOf(S.p.z));
  if (a && S.p.y < a.y + 50) {
    world.toLocal(a, S.p.x, S.p.z, UV);
    if (Math.abs(UV.u) < a.L / 2 && Math.abs(UV.v) < a.hv + 20 + K.B / 2) {
      const boxes = world.solidAt && !a.ship ? NOTHING : world.layout(a).boxes, u0 = UV.u, v0 = UV.v;
      for (i = 0; i < boxes.length; i++) {
        const b = boxes[i], reach = (b.w + b.d) / 2 + 3 + K.B / 2 + (K.liner ? K.B / 2 : 0);
        if (Math.abs(u0 - b.u) > reach || Math.abs(v0 - b.v) > reach) continue;
        const c = Math.cos(b.rot / DEG), s = Math.sin(b.rot / DEG);
        for (k = 0; k < HIT.length; k++) {
          point(S, HIT[k]);
          if (py > a.y + b.h) continue;
          world.toLocal(a, px, pz, UV);
          const du = UV.u - b.u, dv = UV.v - b.v;
          if (Math.abs(du * c + dv * s) < b.d / 2 && Math.abs(dv * c - du * s) < b.w / 2 && !broke(S, HIT[k], 'You hit a building', world)) return 'You hit a building';
        }
      }
    }
  }
  // Towers, pylons, bridges, town houses, anti-air sites (ground.js)
  if (world.solidAt && S.agl < 230) for (k = 0; k < HIT.length; k++) {
    point(S, HIT[k]);
    const why = world.solidAt(px, py, pz);
    if (why && !broke(S, HIT[k], why, world)) return why;
  }
  if (S.agl > 32 + (K.liner ? 12 : 0) || world.padW(S.p.x, S.p.z) > 0.6) return null;   // nothing grows on the pad
  const ix = Math.floor(S.p.x / 1024), iz = Math.floor(S.p.z / 1024), cell = lowCell(world, ix, iz);
  const X = S.p.x - ix * 1024, Z = S.p.z - iz * 1024, t = cell.trees || NONE, h = cell.houses, near = 4 + (K.liner ? K.B * 0.7 : 9);
  for (i = 0; i < t.length; i += 4) {
    if (Math.abs(t[i] - X) > near || Math.abs(t[i + 1] - Z) > near) continue;
    const kind = Math.floor(t[i + 3]);
    if (kind === 2) continue;                              // bushes bend
    const scale = (t[i + 3] - kind) * 10, top = t[i + 2] + FS.C.TREE_H[kind] * scale, low = t[i + 2] + 2.2 * scale;
    for (k = 0; k < HIT.length; k++) {
      point(S, HIT[k]);
      if (py > top) continue;
      const r = py < low ? 0.4 : FS.C.TREE_R[kind] * scale * 0.7, dx = px - ix * 1024 - t[i], dz = pz - iz * 1024 - t[i + 1];
      if (dx * dx + dz * dz < r * r && !broke(S, HIT[k], 'You hit a tree', world)) return 'You hit a tree';
    }
  }
  for (i = 0; i < h.length; i += 6) {
    if (Math.abs(h[i] - X) > near + 12 || Math.abs(h[i + 1] - Z) > near + 12) continue;
    const size = FS.C.HOUSE[h[i + 4]], w = size.w * h[i + 5] / 2, d = size.d * h[i + 5] / 2, top = h[i + 2] + size.h * h[i + 5];
    const c = Math.cos(h[i + 3]), s = Math.sin(h[i + 3]);
    for (k = 0; k < HIT.length; k++) {
      point(S, HIT[k]);
      if (py > top) continue;
      const dx = px - ix * 1024 - h[i], dz = pz - iz * 1024 - h[i + 1];
      if (Math.abs(dx * c + dz * s) < w && Math.abs(dz * c - dx * s) < d && !broke(S, HIT[k], 'You hit a building', world)) return 'You hit a building';
    }
  }
  return null;
}

// ---------- landings ----------
let landingId = 0;
function firstTouch(S, world, sink) {
  S.pend = 1; S.pSink = sink; S.pBounce = 0; S.contT = 0; S.tail = 0;
  S.pHdg = S.hdg; S.pSpd = Math.sqrt(S.v.x * S.v.x + S.v.z * S.v.z);
  S.pA = null;
  const a = world.airportInCell(cellOf(S.p.x), cellOf(S.p.z));
  if (a && world.padW(S.p.x, S.p.z) === 1) { world.toLocal(a, S.p.x, S.p.z, UV); S.pA = a; S.pU = UV.u; S.pV = UV.v; }
}
function gradeLanding(S) {
  const a = S.pA, s = S.pSink, l = { id: ++landingId, sink: s, grade: '', centre: null, airport: a, onRunway: false, end: null, runway: 0,
    past: null, angle: null, bounces: S.pBounce, speed: S.pSpd, tail: S.tail > 0 };
  l.grade = s < 0.6 ? 'Butter' : s < 1.5 ? 'Good landing' : s < 2.5 ? 'Firm landing' : 'Hard landing';
  if (a) {
    const off = wrap180(S.pHdg - a.hdg), A = Math.abs(off) < 90;
    l.end = A ? 'A' : 'B'; l.runway = A ? a.numA : a.numB;
    l.angle = A ? off : wrap180(off - 180);
    l.centre = A ? S.pV : -S.pV;                           // + = right of the centreline as the pilot sees it
    l.past = a.L / 2 + (A ? S.pU : -S.pU);                 // metres past the threshold
    l.onRunway = Math.abs(S.pV) <= a.W / 2 && Math.abs(S.pU) <= a.L / 2;
  }
  if (!l.onRunway) { l.grade += a ? ', beside the runway' : ' in the open'; l.centre = null; }
  if (l.bounces > 0) l.grade += l.bounces === 1 ? ', 1 bounce' : `, ${l.bounces} bounces`;
  if (l.tail) l.grade += ', tail strike';
  S.landing = l;
  S.pend = 0; S.pA = null;
}

// ---------- F-35B: standing on its jets ----------
// S.hov: 0 = flies on the wing, 1 = doors open, nozzle down, lift fan runs. S.jv: the forward speed the computer holds, S.hold: the height, S.lift: share of the lifting thrust in use.
// Returns how much the jets have taken over from the wing
function vtol(S, input, ias, agl) {
  const dt = K.DT, want = !!input.vtol && S.dmg.eng > 0.3, on = want ? (S.hov > 0 || ias < 130 ? 1 : 0) : S.onGround ? 0 : 1 - ss(50, 80, ias);      // back to the wing only as fast as the wing can carry
  if (!(S.hov > 0)) { if (!on || !want) { S.hov = S.lift = 0; return 0; } S.jv = Math.max(0, -(S.v.x * m02 + S.v.z * m22)); S.hold = 0; }
  S.hov = slide(S.hov || 0, on, dt / 4.5);
  const l = Math.hypot(m02, m22) || 1, now = -(S.v.x * m02 + S.v.z * m22) / l, f = num(input.vf, -1, 1, 0);
  if (!want) S.jv = slide(S.jv, 125, 9 * dt); else if (S.brake > 0.5) S.jv = slide(S.jv, 0, 7 * dt); else if (f) S.jv += f * 6 * dt; else if (Math.abs(S.jv) < 2) S.jv = slide(S.jv, 0, 1.5 * dt);
  S.jv = clamp(clamp(S.jv, now - 14, now + 14), -9, 125);
  const h = ss(0.1, 1, S.hov); S.thr = mix(S.thr, 0.3 + 0.45 * S.lift, h); return h;
}
// The forces of nozzle, lift fan and the two small jets in the wings, and the computer that balances on them
function jets(S, input, h, sigma) {
  const M = K.M, dt = K.DT, l = Math.hypot(m02, m22) || 1, fx = -m02 / l, fz = -m22 / l, rx = -fz, rz = fx, v = S.v, along = v.x * fx + v.z * fz, side = v.x * rx + v.z * rz, up = num(input.vy, -1, 1, 0), high = Math.max(0, S.agl - K.GEAR_H), down = S.load > 0;
  let vy = up > 0 ? 7 * up : up < 0 ? up * Math.min(7, 0.8 + 0.22 * high) : 0;              // slower and slower toward the ground
  if (up || down) S.hold = 0; else if (!S.hold && Math.abs(v.y) < 0.8) S.hold = S.p.y; if (S.hold) vy = clamp((S.hold - S.p.y) * 0.7, -1.5, 1.5);
  const most = K.VTOL * sigma * S.dmg.eng, need = down && up <= 0 ? 0.25 * M * K.G * ss(8, 40, along) : clamp((M * (K.G + 2.2 * (vy - v.y)) - FY) / Math.max(0.6, m11), 0, most);
  S.lift = slide(S.lift || 0, most > 0 ? need / most : 0, 1.6 * dt); const J = S.lift * most * h;
  const push = clamp(M * 1.3 * (S.jv - along) - (FX * fx + FZ * fz), -3.6 * M, 4.5 * M), room = Math.max(0.15 * most, Math.sqrt(Math.max(0, most * most - J * J))), a = clamp(push, -Math.min(room, 3.6 * M), room) * h * (down && up <= 0 && Math.abs(S.jv) < 1 ? 0 : 1);
  FX += m01 * J + fx * a; FY += m11 * J; FZ += m21 * J + fz * a;
  // hold the nose a little up and lean into turns and side steps
  const fast = ss(12, 60, Math.abs(along)), turn = num(input.vr, -1, 1, 0) * Math.min(0.6, 5 / Math.max(1, Math.abs(along))), lean = clamp(Math.atan(along * turn / K.G) + 0.055 * (num(input.vs, -1, 1, 0) * 9 * (1 - fast) - side), -mix(0.26, 0.7, fast), mix(0.26, 0.7, fast)) * (down ? 0 : 1);
  const pitch = Math.asin(clamp(-m12, -1, 1)), bank = Math.atan2(-m10, m11), k = down ? 0.25 : 1;
  MX = MX * (1 - h) + h * k * K.IX * (5 * (mix(0.035, 0.12, fast) - pitch) - 4 * w3(S.w.x)); MY = MY * (1 - h) + h * K.IY * 3 * (-turn - w3(S.w.y)); MZ = MZ * (1 - h) + h * k * K.IZ * (-6 * (lean - bank) - 4.5 * w3(S.w.z));
}
const w3 = x => clamp(x, -3, 3);

// ---------- one step of 1/120 s ----------
let good = null, goodIn = 0;                               // last sound state, in case a number breaks
function step(S, input, world) {
  if (S.crashed) return S;
  K = S.spec;
  // Pugachev's cobra. cob 1: limiter off, the nose swings up past vertical while the plane flies on and brakes hard; 2: the nose drops back
  if (S.cobT > 0) S.cobT -= K.DT;
  if (S.cob === 0 && input.cobra && K.COBRA && !(S.hov > 0) && S.cobT <= 0 && !S.onGround && S.dmg.pitch > 0.7 && Math.abs(S.alpha) < 0.6) { S.cob = 1; S.cobV = S.tas; S.cobH = 0; }
  else if (right(K) && S.cob === 1) { S.cobH += K.DT; if (!input.cobra && S.cobH > 0.25 || S.cobH > 5 || S.tas < 30) S.cob = 2; }
  else if (right(K) && S.cob === 2) { if (Math.abs(S.alpha) < 0.25) { S.cob = 0; S.cobT = 1; } }
  else if (S.cob === 1 && (!input.cobra && S.alpha > 0.5 || S.alpha > K.COBRA || S.tas < 14)) S.cob = 2;
  else if (S.cob === 2 && S.alpha < 0.3) { S.cob = 0; S.cobT = 2.5; }
  const dt = K.DT, p = S.p, v = S.v, w = S.w, q = S.q;

  S.thr = num(input.thr, 0, 1, S.thr);
  S.brake = num(input.brake, 0, 1, 0);
  if (K.CHUTE) { if (S.onGround && S.brake > 0.5 && S.thr < 0.05 && S.tas > 30) S.chute = Math.min(1, S.chute + K.DT / 1.2); else if (S.tas < 12 || S.thr > 0.3 || !S.onGround) S.chute = 0; }
  // Reversers: on the ground and in the air, with the power back. They need a moment to open and wind up
  S.rev = slide(S.rev || 0, input.rev && S.thr < 0.05 && !((S.hov || 0) > 0.1) ? num(input.revK, 0, 1, 1) : 0, K.DT / (input.rev ? S.onGround ? 2.2 : 1.1 : 0.7));
  S.trim = num(input.trim, -1, 1, S.trim);
  S.flapPos = slide(S.flapPos, num(input.flap, 0, 2, S.flapPos), 0.5 * dt);
  S.eng = slide(S.eng, S.thr, mix(K.SPOOL[0], K.SPOOL[1], ss(0.1, 0.35, S.eng)) * dt);   // big engines need seconds to wind up

  setMatrix(q);
  owx = m00 * w.x + m01 * w.y + m02 * w.z; owy = m10 * w.x + m11 * w.y + m12 * w.z; owz = m20 * w.x + m21 * w.y + m22 * w.z;
  FX = FY = FZ = MX = MY = MZ = 0;

  // air
  const ax = v.x - S.wind.x, ay = v.y, az = v.z - S.wind.z;
  const bx = m00 * ax + m10 * ay + m20 * az, by = m01 * ax + m11 * ay + m21 * az, bz = m02 * ax + m12 * ay + m22 * az;
  const V = Math.sqrt(bx * bx + by * by + bz * bz), Vf = Math.max(V, 8), fwd = Math.max(0, -bz);
  const sigma = sigmaAt(p.y), Q = 0.5 * K.RHO * sigma * V * V, QS = Q * K.S, ias = fwd * Math.sqrt(sigma);
  const alpha = V > 0.5 ? Math.atan2(-by, -bz) : 0, sb = V > 0.5 ? clamp(bx / V, -1, 1) : 0, sa = Math.sin(alpha);
  if (ias > K.VBREAK) return crash(S, 'Far too fast: the wings came off');

  const st = ss(K.ST[0], K.ST[1], alpha) + ss(K.ST[2], K.ST[3], -alpha); // 0 = air follows the wing, 1 = stalled
  // Airliner on its wheels with the power back: spoilers dump the lift
  const dump = K.liner && S.load > 0 && S.thr < 0.05 && S.contT > 0.3, mach = V / soundAt(p.y);
  const CL = ((K.CL0 + flapAt(K.FL, S.flapPos) + K.CLA * alpha) * (1 - st) + 1.1 * Math.sin(2 * alpha) * st) * (dump ? 0.35 : 1) * S.dmg.lift;
  world.ground(p.x, p.z, G);
  const agl = p.y - G.h;
  let ge = 16 * Math.max(0.5, agl + K.HWING) / K.B;
  ge *= ge; ge /= 1 + ge;                                  // less drag close to the ground
  const CD = (K.CD0 + flapAt(K.FD, S.flapPos) + K.KI * ge * CL * CL) * (1 - st) + (0.05 + 1.8 * sa * sa) * st + 0.4 * sb * sb +
    waveDrag(mach) + (K.KH && alpha > 0.2 ? K.KH * (alpha - 0.2) * (alpha - 0.2) : 0) + (dump ? 0.06 : 0) + (K.RETRACT ? 0.02 * S.gearPos : 0) + (K.AB ? K.AB * S.brake : 0) + (S.chute > 0 ? K.CHUTE * 0.6 * S.chute / K.S : 0) + S.dmg.drag;
  const T = S.dmg.eng * (S.rev > 0.01 ? -(K.REV || 0.36) * (S.onGround ? 1 : 1.7) * (K.TMIL || K.TS || 0) * sigma * S.rev * S.rev * ss(1.5, 14, fwd) :                 // at walking pace nothing is left: planes don't back up by themselves here
     thrust(S.eng, fwd, sigma, mach)) * (S.cob > 0 && right(K) ? 0.12 : 1) * (K.RAM ? 1 - 0.8 * ss(K.Vne, K.Vne * 1.25, ias) : 1);          // the SR-71's intakes choke in thick air: fast only up high

  const hover = K.VTOL ? vtol(S, input, ias, agl) : 0;
  if (S.dmg.hurt) {                                        // lift and thrust pull where the remaining wing and engines are
    const L = QS * CL, D = S.dmg;
    MX -= D.z * L; MZ += D.x * L; MY += D.engX * T;
    const push = Math.min(1, Q / 2500) * (K.arcade ? 0.5 : 1);                 // bent surfaces pull to one side and flutter
    MZ += push * K.IZ * Math.min(1, (K.PMAX || 2.5) / 2.5) * (4 * D.pull + 9 * D.shake); MX += push * K.IX * (1.6 * D.shake - 0.3 * Math.abs(D.pull));
  }

  let fbx = 0, fby = 0, fbz = -T * (1 - hover);
  if (V > 0.1) {
    const nx = bx / V, ny = by / V, nz = bz / V, flip = S.cob > 0 && right(K), l = QS * CL / (Math.sqrt(ny * ny + nz * nz) || 1) * (flip ? 0.25 : 1), d = QS * CD * (flip ? 0.14 : 1);          // the arcade cobra keeps most of its speed
    fbx = -nx * d - QS * K.CYB * sb;
    fby = -nz * l - ny * d;
    fbz += ny * l - nz * d;
  }
  FX = m00 * fbx + m01 * fby + m02 * fbz; FY = m10 * fbx + m11 * fby + m12 * fbz; FZ = m20 * fbx + m21 * fby + m22 * fbz;

  if (K.fbw) {
    S.e = num(input.e, -1, 1, 0); S.a = num(input.a, -1, 1, 0); S.r = num(input.r, -1, 1, 0);
    fbw(S, V, QS, alpha, sb, ias, CL, S.load > 0, input.nz == null ? null : num(input.nz, -(K.GPUSH || K.GMIN), K.GMAX, 1));
    if (hover > 0) jets(S, input, hover, sigma);
  } else {
  // controls lose travel with speed, so a held key cannot overload the plane
  const vi = Math.max(ias, 1), eLim = Math.min(1, (K.VE / vi) * (K.VE / vi)), rLim = Math.min(1, 0.9 * (K.VE / vi) * (K.VE / vi));
  S.e = num(input.e, -1, 1, 0) * eLim;
  S.a = num(input.a, -1, 1, 0);
  S.r = num(input.r, -1, 1, 0) * rLim;
  const wash = Math.max(0, T) / 2.84, Qe = Q + 0.10 * wash, Qr = Q + 0.30 * wash; // the prop blows on the tail
  const pr = -w.z * K.B / (2 * Vf), yr = -w.y * K.B / (2 * Vf);                    // roll right, yaw right
  const tr = S.trim * (S.trim > 0 ? K.TRIM_UP : K.TRIM_DN);
  MX += K.S * K.C * (Q * (K.CM0 - K.CMA * (2 * S.dmg.pitch - 1) * sa - K.CMQ * w.x * K.C / (2 * Vf)) + Qe * S.dmg.pitch * clamp(K.CME * S.e + tr, -K.CMMAX, K.CMMAX));
  const Cl = -K.CLB * sb - K.CLP * (1 - 0.7 * st) * pr + K.CLR * yr + K.CLDA * S.dmg.roll * (1 - 0.6 * st) * S.a +
    st * 0.015 * clamp(sb * 5 + pr * 5 + 0.15, -1, 1);     // stalled: one wing drops first
  MZ -= QS * K.B * Cl;
  MY -= K.S * K.B * (Q * (K.CNB * (2 * S.dmg.fin - 1) * sb - K.CNR * yr - K.CNDA * S.a) + Qr * K.CNDR * S.dmg.yaw * S.r);
  }

  // wheels
  let load = 0, sink = 0, slopeY = 1, i, touchWater = false;
  const wasLoad = S.load > 0;
  if (K.RETRACT) S.gearPos = slide(S.gearPos, wasLoad || (input.gear ? input.gear > 0 : S.gearPos > 0.5) ? 1 : 0, (K.liner ? 0.35 : 0.7) * dt);
  if (agl < 12 + K.B * 0.6) {
    const mu = wasLoad ? rollFriction(S, world) : 0.03;
    for (i = 0; i < 3; i++) {
      const W = K.WHEELS[i];
      S.wheelLoad[i] = 0;
      if (S.gearPos < 0.95 || !S.dmg.legs[i]) continue;                      // legs still folded: the belly touches first
      point(S, W);
      world.ground(px, pz, G);
      const x = (G.h - py) * G.ny;
      if (x <= 0) continue;
      if (G.water) { touchWater = true; break; }
      const nx = G.nx, ny = G.ny, nz = G.nz, vn = vx * nx + vy * ny + vz * nz;
      const cg = -(v.x * nx + v.y * ny + v.z * nz);        // sink rate against this slope, before the ground pushes back
      if (cg > sink) sink = cg;
      if (ny < slopeY) slopeY = ny;
      const N = Math.max(0, (K.LEG_K * x * (1 + (x / K.LEG_X) * (x / K.LEG_X)) - K.LEG_C * vn) * (W.nose ? K.NOSE_K : 1)); // never pulls down
      S.wheelLoad[i] = N; load += N;
      // forward along the ground, then side = forward x normal (to the right)
      let fx = -m02, fy = -m12, fz = -m22, d = fx * nx + fy * ny + fz * nz;
      fx -= nx * d; fy -= ny * d; fz -= nz * d;
      d = 1 / (Math.sqrt(fx * fx + fy * fy + fz * fz) || 1);
      fx *= d; fy *= d; fz *= d;
      let sx = fy * nz - fz * ny, sy = fz * nx - fx * nz, sz = fx * ny - fy * nx;
      if (W.nose && S.r !== 0) {                           // at most 2.5 m/s2 sideways, so it cannot tip over
        const an = (K.TAILW ? -1 : 1) * S.r * Math.min(0.5, Math.atan(2.5 * K.BASE / Math.max(1, v.x * v.x + v.z * v.z))), c = Math.cos(an), s = Math.sin(an);
        const ox = fx, oy = fy, oz = fz;
        fx = ox * c + sx * s; fy = oy * c + sy * s; fz = oz * c + sz * s;
        sx = sx * c - ox * s; sy = sy * c - oy * s; sz = sz * c - oz * s;
      }
      const vf = vx * fx + vy * fy + vz * fz, vs = vx * sx + vy * sy + vz * sz;
      let Ff = -N * (mu + (W.nose ? 0 : K.MU_BRAKE * S.brake)) * clamp(vf / 0.1, -1, 1), Fs = -K.SIDE_C * vs;
      const f = Math.sqrt(Ff * Ff + Fs * Fs), max = K.MU * N;
      if (f > max) { Ff *= max / f; Fs *= max / f; }
      push(nx * N + fx * Ff + sx * Fs, ny * N + fy * Ff + sy * Fs, nz * N + fz * Ff + sz * Fs);
      if (!W.nose) S.spinV = vf / W.r;
    }
    if (touchWater) return crash(S, 'You came down in the water');
    if (K.TAILW && load > 0) MY -= K.IY * w.y * 1.6;         // the pilot's feet: a tail wheel plane wants to swing round on the ground

    // tail skid: springy, marks a tail strike
    point(S, K.TAIL);
    world.ground(px, pz, G);
    const tx = (G.h - py) * G.ny;
    if (tx > 0) {
      const vn = vx * G.nx + vy * G.ny + vz * G.nz;
      if (G.water) return crash(S, 'You came down in the water');
      if (vn < -4) return crash(S, 'The tail broke off');
      const N = Math.max(0, 15 * K.M * tx - 2.5 * K.M * vn), sx = vx - vn * G.nx, sy = vy - vn * G.ny, sz = vz - vn * G.nz;
      const k = -0.4 * N / Math.max(0.5, Math.sqrt(sx * sx + sy * sy + sz * sz));
      push(G.nx * N + sx * k, G.ny * N + sy * k, G.nz * N + sz * k);
      S.tail = 1;
    }
    // Parts of the body that lie on the ground (worked out by damage.js for the plane as it is now): they carry, dampen and rub
    if (S.scrape) for (i = 0; i < S.scrape.length; i++) {
      point(S, S.scrape[i]); world.ground(px, pz, G); const x = (G.h - py) * G.ny; if (x <= 0 || G.water) continue;
      const vn = vx * G.nx + vy * G.ny + vz * G.nz, N = clamp(K.M * K.G * x / 0.14 * 0.5 - 4.5 * K.M * vn, 0, 7 * K.M * K.G), sx = vx - vn * G.nx, sy = vy - vn * G.ny, sz = vz - vn * G.nz, k = -0.55 * N / Math.max(0.8, Math.sqrt(sx * sx + sy * sy + sz * sz));
      push(G.nx * N + sx * k, G.ny * N + sy * k, G.nz * N + sz * k); MX -= K.IX * w.x * 0.7; MY -= K.IY * w.y * 0.7; MZ -= K.IZ * w.z * 0.7;
    }
    for (i = 0; i < K.HULL.length; i++) {
      point(S, K.HULL[i]);
      world.ground(px, pz, G);
      if (py < G.h && (G.water || !broke(S, K.HULL[i], K.HULL[i].why, world))) return crash(S, G.water ? 'You came down in the water' : K.HULL[i].why);
    }
  } else { S.wheelLoad[0] = S.wheelLoad[1] = S.wheelLoad[2] = 0; }

  // On a carrier: the catapult takes the plane when the throttle is fully open, the wires stop it after a touch on the back half of the deck
  const port = agl < 60 ? world.airportInCell(cellOf(p.x), cellOf(p.z)) : null, ship = port && port.ship ? port : null; if (S.cat > 0) S.cat -= K.DT;
  if (ship && (load > 0 || S.wire)) {
    world.toLocal(ship, p.x, p.z, UV); const go = v.x * ship.fx + v.z * ship.fz, on = Math.cos((S.hdg - ship.hdg) / 57.29578) > 0.94;
    if (!wasLoad && load > 0 && S.airT > 1.2 && UV.u < 90 && on && go > 15) S.wire = 1;
    if (S.wire) { const a = Math.min(Math.max(0, go) / K.DT, 30 + go * 0.32); if (load <= 0) v.y -= 14 * K.DT; v.x -= ship.fx * a * K.DT; v.z -= ship.fz * a * K.DT; if (go < 1.5) S.wire = 0; }
    else if (S.thr > 0.85 && S.brake < 0.1 && on && go < K.VR * 1.3 && Math.abs(UV.v) < 20) { v.x += ship.fx * 36 * K.DT; v.z += ship.fz * 36 * K.DT; S.cat = 3; }
  } else if (!ship) S.wire = 0;
  if (S.cat > 0 && load <= 0) { const nose = S.pitch / 57.3; if (nose < 0.13 && w.x < 0.12) w.x += (0.12 - w.x) * (1 - Math.exp(-K.DT * 4)); if (v.y < 0) v.y *= 1 - K.DT * 2; }
  // Landing help: over an airfield with the wheels down the plane sinks more slowly the lower it is, levels its wings and holds the nose a little up
  const low = agl - K.GEAR_H;
  if (input.ease && load <= 0 && low < 45 && S.thr < 0.85 && v.y < 0.5 && v.y > -28 && !(S.hov > 0) && (!K.RETRACT || S.gearPos > 0.5) && world.padW(p.x, p.z) === 1) {
    if (ship && S.cat <= 0 && S.thr < 0.8 && low < 14) v.y += (-4.4 - v.y) * (1 - Math.exp(-K.DT * 4));          // no floating over a deck
    const most = ship ? -4.4 : -(0.9 + 0.17 * Math.max(0, low)), k = 1 - ss(8, 45, low), t = K.DT; if (v.y < most) v.y += (most - v.y) * (1 - Math.exp(-t * (2 + 5 * k)));
    const roll = S.bank / 57.3, nose = S.pitch / 57.3, best = Math.min(K.ROT * 0.45, 0.075); w.z += (roll * 1.6 - w.z) * k * (1 - Math.exp(-t * 6));
    if (low < 14) { const want = nose < best ? (best - nose) * 2 : nose > K.ROT * 0.8 ? (K.ROT * 0.8 - nose) * 2 : null; if (want !== null) w.x += (want - w.x) * k * (1 - Math.exp(-t * 5)); }
  }
  if (input.ease && load <= 0 && S.airT < 1.5 && S.contT === 0 && low < 2.5 && S.thr < 0.1 && S.tas < K.VFINAL * 1.05 && world.padW(p.x, p.z) === 1) v.y -= 5 * K.DT;          // light planes hop: the wings let go of the air sooner
  // on the wheels: no ground loop, the tail stays behind and the wings level
  if (input.ease && load > 0 && S.tas > 4) { const c = 1 - Math.exp(-K.DT * 9); w.y -= w.y * c * (1 - Math.min(1, Math.abs(S.r) * 1.5)); w.z += (S.bank / 57.3 * 2 - w.z) * c * 0.7; const sx = m00 * v.x + m10 * v.y + m20 * v.z; if (Math.abs(sx) < 12) { v.x -= m00 * sx * c * 0.25; v.z -= m20 * sx * c * 0.25; } }
  // touching down
  if (load > 0) {
    if (!wasLoad) {
      const limit = (world.padW(p.x, p.z) === 1 ? K.SINK_MAX : K.SINK_MAX_ROUGH) * (input.ease ? 1.8 : 1);
      if (sink > limit) return crash(S, `You came down too hard: ${sink.toFixed(1)} m/s`);
      if (S.pend) {
        if (S.airT > 0.25) S.pBounce++;
        if (sink > S.pSink) S.pSink = sink;
      } else if (S.airT > 0.8) firstTouch(S, world, sink);
    }
    S.airT = 0;
    S.contT += dt;
    if (S.pend && S.contT >= 2) gradeLanding(S);
  } else {
    S.airT += dt;
    S.contT = 0;
    if (S.airT > 3) { S.pend = 0; S.tail = 0; }            // went around
    S.spinV *= 1 - 0.4 * dt;
  }
  S.load = load;
  S.onGround = load > 0 || S.airT < 0.1;
  if (agl < 60) {
    const why = hitSomething(S, world);
    if (why) return crash(S, why);
  }

  // speeds first, then places with the new speeds
  S.g += ((FX * m01 + FY * m11 + FZ * m21) / (K.M * K.G) - S.g) * 0.1;
  v.x += FX / K.M * dt; v.y += (FY / K.M - K.G) * dt; v.z += FZ / K.M * dt;
  const wx = w.x, wy = w.y, wz = w.z;
  w.x += (MX - (K.IZ - K.IY) * wy * wz) / K.IX * dt;
  w.y += (MY - (K.IX - K.IZ) * wz * wx) / K.IY * dt;
  w.z += (MZ - (K.IY - K.IX) * wx * wy) / K.IZ * dt;
  // parked: stop, or it creeps for ever. On a slope only the brakes hold it
  if (load > 0.9 * K.M * K.G && S.thr < 0.02 && (slopeY > 0.9998 || S.brake > 0.5 && slopeY > 0.93) &&
    v.x * v.x + v.y * v.y + v.z * v.z < 0.0036 && w.x * w.x + w.y * w.y + w.z * w.z < 0.0001) v.x = v.y = v.z = w.x = w.y = w.z = 0;
  p.x += v.x * dt; p.y += v.y * dt; p.z += v.z * dt;
  const x = q.x, y = q.y, z = q.z, o = q.w, h = 0.5 * dt;
  q.x = x + h * (o * w.x + y * w.z - z * w.y);
  q.y = y + h * (o * w.y + z * w.x - x * w.z);
  q.z = z + h * (o * w.z + x * w.y - y * w.x);
  q.w = o - h * (x * w.x + y * w.y + z * w.z);
  const l = 1 / Math.sqrt(q.x * q.x + q.y * q.y + q.z * q.z + q.w * q.w);
  q.x *= l; q.y *= l; q.z *= l; q.w *= l;

  // shown values
  S.t += dt; S.mach = mach;
  // Blood leaves the head: a hard turn at 8 to 11 g, held for about 3 seconds, ends in a blackout (a plane loses speed in such a turn, so it must not take longer); then the pilot is out until it comes back.
  // Only in Normal: Arcade has no blackout
  const pull = S.g - (K.fighter && K.jet ? 5.7 : 3);
  const flick = S.cob > 0 || S.cobT > 1.2 && (pull > 0 || S.cobV >= 300), most = S.cobV >= 300 ? 1 : 0.56 + 0.34 * clamp((S.cobV - 220) / 80, 0, 1);      // a cobra darkens the view to about half; the faster it begins the darker, and from 300 m/s (1,080 km/h) on the pilot passes out
  S.dim = K.arcade ? 0 : clamp(S.dim + (flick ? S.dim < most ? Math.min(0.75, (most - S.dim) / dt) : 0 : pull > 0 ? pull * 0.066 : -0.24) * dt, 0, 1);
  if (S.dim >= 0.975 && !(S.out > 0)) S.out = S.dim = 1; else if (S.dim < 0.5) S.out = 0;
  S.ias = ias; S.tas = V; S.alpha = alpha; S.beta = Math.asin(sb);
  S.stall = V > 10 && !K.arcade ? (K.fbw ? ss(K.AMAX + 0.01, K.AMAX + 0.1, alpha) : ss(0.19, 0.28, alpha)) * (1 - (S.hov || 0)) : 0;            // rises a little before the wing lets go: horn from 0.05
  S.rpm += (600 + 1750 * Math.pow(S.eng, 0.7) + 6 * fwd - S.rpm) * Math.min(1, 3 * dt);
  S.wheelSpin += S.spinV * dt;
  show(S, world);

  if (!isFinite(p.x + p.y + p.z + v.x + v.y + v.z + w.x + w.y + w.z + q.x + q.y + q.z + q.w + S.g + S.rpm + S.wheelSpin)) {
    copy(good, S);
    S.w.x = S.w.y = S.w.z = 0;
    console.warn('Flight: a number broke, went back to the last good state');
  } else if (++goodIn >= 60) { goodIn = 0; copy(S, good); }
  return S;
}

function show(S, world) {
  setMatrix(S.q);
  world.ground(S.p.x, S.p.z, G);
  S.alt = S.p.y; S.agl = S.p.y - G.h; S.vs = S.v.y;        // agl: centre of gravity above ground, GEAR_H when parked
  S.hdg = (Math.atan2(-m02, m22) * DEG + 360) % 360;
  S.pitch = Math.asin(clamp(-m12, -1, 1)) * DEG;
  S.bank = Math.atan2(-m10, m11) * DEG;
}

// ---------- start positions ----------
function windOf(world, out) {
  const C = FS.C, h = C.hash2f(1, 5, world.seed), a = 2 * Math.PI * C.hash2f(2, 5, world.seed), s = 0.5 + 4 * h * h;
  out.x = Math.sin(a) * s; out.z = -Math.cos(a) * s;       // the way the air moves
  return out;
}
const WD = { x: 0, z: 0 };
function bestEnd(world, a) { windOf(world, WD); return WD.x * a.fx + WD.z * a.fz <= 0 ? 'A' : 'B'; }

function setAttitude(S, h, pitch) {                        // h, pitch in radians, wings level
  const sy = Math.sin(-h / 2), cy = Math.cos(h / 2), sx = Math.sin(pitch / 2), cx = Math.cos(pitch / 2);
  S.q.x = cy * sx; S.q.y = sy * cx; S.q.z = -sy * sx; S.q.w = cy * cx;
}
// Flying steadily at this indicated speed along track h: sets attitude, power and trim so that nothing jumps
function trimmed(S, h, ias, flap, slope) {
  const sigma = sigmaAt(S.p.y), V = ias / Math.sqrt(sigma), Q = 0.5 * K.RHO * ias * ias;
  const f = S.wind.x * Math.sin(h) - S.wind.z * Math.cos(h), r = S.wind.x * Math.cos(h) + S.wind.z * Math.sin(h);
  const crab = Math.asin(clamp(r / V, -1, 1)), gs = V * Math.cos(crab) + f, vs = -gs * slope, path = Math.asin(vs / V);
  const CL = K.M * K.G * Math.cos(path) / (Q * K.S), alpha = (CL - K.CL0 - K.FL[flap]) / K.CLA;
  const D = Q * K.S * (K.CD0 + K.FD[flap] + K.KI * CL * CL + waveDrag(V / soundAt(S.p.y)) + (K.RETRACT ? 0.02 * S.gearPos : 0)), T = Math.max(0, D + K.M * K.G * Math.sin(path));
  let lo = 0, hi = 1;
  for (let i = 0; i < 20; i++) { const mid = (lo + hi) / 2; if (thrust(mid, V, sigma, V / soundAt(S.p.y)) < T) lo = mid; else hi = mid; }
  S.thr = S.eng = hi;
  const cm = (K.CMA * Math.sin(alpha) - K.CM0) * Q / (Q + 0.10 * T / 2.84);
  S.trim = K.fbw ? 0 : clamp(cm > 0 ? cm / K.TRIM_UP : cm / K.TRIM_DN, -1, 1);
  S.flapPos = flap;
  setAttitude(S, h - crab, alpha + path);
  const c = V * Math.cos(path);
  S.v.x = Math.sin(h - crab) * c + S.wind.x; S.v.z = -Math.cos(h - crab) * c + S.wind.z; S.v.y = vs;
  S.ias = ias; S.tas = V; S.alpha = alpha; S.airT = 10;
  S.rpm = 600 + 1750 * Math.pow(S.eng, 0.7) + 6 * V;
}

// opts: {type = a key of SPECS, arcade, airport, end 'A'|'B' (left out: into the wind), mode 'runway'|'final'|'air', x, z, hdg (air without an airport)}
function create(world, opts) {
  opts = opts || {};
  const S = blank(), a = opts.airport || null, end = a && a.ship ? 'A' : opts.end || (a ? bestEnd(world, a) : 'A'), dir = end === 'B' ? -1 : 1;
  K = S.spec = (SPECS[opts.type] || SPECS.prop)[opts.arcade ? 1 : 0];
  S.gearPos = K.RETRACT && (opts.mode === 'air' || !a) ? 0 : 1;
  const h = (a ? a.hdg + (dir < 0 ? 180 : 0) : opts.hdg || 0) / DEG, at = { x: opts.x || 0, z: opts.z || 0 };
  windOf(world, S.wind);
  if (K.arcade) S.wind.x = S.wind.z = 0;
  S.g = 1;
  if (a && opts.mode !== 'final' && opts.mode !== 'air') {
    world.toWorld(a, a.ship ? -78 : dir * (30 - a.L / 2), 0, at);
    S.p.x = at.x; S.p.z = at.z; S.p.y = a.y + K.GEAR_H;
    setAttitude(S, h, K.PITCH0 || 0);
    S.brake = 1; S.rpm = 600; S.flapPos = K.FLAP_START || 0; S.onGround = true; S.load = K.M * K.G;
  } else if (a && opts.mode === 'final') {
    const out = 3000, slope = Math.tan(3 / DEG);
    world.toWorld(a, dir * (world.aimPoint(a) - a.L / 2 - out), 0, at);
    S.p.x = at.x; S.p.z = at.z; S.p.y = a.y + K.GEAR_H + out * slope;
    trimmed(S, h, K.VFINAL, K.FLAP_FINAL, slope);
  } else {
    if (a) world.toWorld(a, dir * (-a.L / 2 - (opts.back || 4000)), 0, at);
    world.ground(at.x, at.z, G);
    S.p.x = at.x; S.p.z = at.z; S.p.y = Math.max(G.h, a ? a.y : 0) + (opts.back === 2600 ? 600 : K.HAIR) + (opts.up || 0);
    trimmed(S, h, K.VAIR, 0, 0);
  }
  show(S, world);
  good = copy(S, good || blank());
  goodIn = 0;
  return S;
}
// Full thrust and the drag of steady level flight at height y and speed V, for the plane builder. No drag number helps when the wing cannot carry the weight
function level(spec, y, V) {
  const was = K; K = spec; const sigma = sigmaAt(y), mach = V / soundAt(y), QS = 0.5 * K.RHO * sigma * V * V * K.S, CL = K.M * K.G / QS, T = thrust(1, V, sigma, mach);
  const X = CL > K.CL0 + K.CLA * (K.AMAX || 0.24) ? Infinity : QS * (K.CD0 + K.KI * CL * CL + waveDrag(mach)); K = was; return [T, X];
}
function reset(S, world, opts) { return copy(create(world, opts), S); }

// Throttle needed to take off from a runway of L metres: reaches take-off speed after a bit more than half of it. 1 = everything
function takeOffPower(spec, L) {
  const was = K; K = spec; const v = K.VR * 0.65, a = K.VR * K.VR / (2 * Math.max(150, L * 0.55)), need = K.M * (a + 0.4) + 0.5 * 1.225 * v * v * K.S * 0.05; let t = 0.1;
  while (t < 1 && thrust(t, v, 1, v / 340) < need) t += 0.02; K = was; return Math.min(1, t);
}
FS.flight = { set about(v) { about = !!v; }, get about() { return about; }, K: PROP, takeOffPower, SPECS, create, reset, step, level, copy, lerp, bestEnd, crash, WHOLE, make, arcade, PROP, JET, LINER, set onStrike(f) { onStrike = f; } };
})();
