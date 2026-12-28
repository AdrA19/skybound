// Every plane except the first propeller plane, built from the tables in D. Axes as in plane.js: -Z forward, +X right, +Y up,
// origin = centre of gravity. Wheels, tips, nose and tail must match the entry of the same name in flight.js.
(function () {
  'use strict';
  const RAD = Math.PI / 180, O = [0, 0, 0];
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t;

  // ---------- tables ----------
  // body, ducts, canopy: rings [z, half width, bottom, top, roundness]. ducts may sit off the middle: {x, st}.
  // flats: thin surfaces, both sides, sections [x, y, front z, rear z, thickness].
  // wing: straight from section a to b; cuts [from x, to x, 'f' flap | 'a' aileron | 'b' both].
  // stab / canard: all-moving, turning about pivot z. fins: {x, y, cant, a, b: [height, front z, rear z, thickness], rud: [from, to, share]}.
  const D = {
    f16: {
      body: [[-8.95, 0.015, -0.14, -0.11, 2], [-8.6, 0.12, -0.25, 0.0, 2], [-7.9, 0.28, -0.42, 0.16, 2], [-7.0, 0.42, -0.54, 0.33, 2.1],
        [-6.4, 0.5, -0.6, 0.45, 2.2], [-5.6, 0.56, -0.63, 0.52, 2.4], [-4.4, 0.62, -0.64, 0.56, 2.6], [-3.3, 0.68, -0.65, 0.72, 2.6],
        [-2.6, 0.76, -0.66, 0.84, 2.5], [-1.2, 0.95, -0.68, 0.83, 2.5], [0.5, 1.02, -0.68, 0.8, 2.5], [2.4, 1.0, -0.66, 0.74, 2.4],
        [4.0, 0.86, -0.62, 0.68, 2.3], [5.2, 0.68, -0.58, 0.6, 2.1], [5.6, 0.6, -0.56, 0.58, 2]],
      radome: -7, mouth: 0.9,
      ducts: [{ x: 0, st: [[-4.4, 0.7, -1.34, -0.66, 2.8], [-4.25, 0.76, -1.4, -0.62, 2.8], [-2.8, 0.76, -1.42, -0.55, 2.8], [0, 0.74, -1.36, -0.5, 2.8], [2, 0.62, -1.12, -0.45, 2.5], [3.8, 0.42, -0.74, -0.4, 2.2]] }],
      canopy: [[-6.35, 0.03, 0.4, 0.47, 2], [-6.0, 0.24, 0.36, 0.78, 2.1], [-5.4, 0.37, 0.36, 1.1, 2.1], [-4.7, 0.42, 0.4, 1.27, 2.1], [-3.9, 0.41, 0.45, 1.2, 2.1], [-3.2, 0.34, 0.5, 1.0, 2.1], [-2.7, 0.2, 0.55, 0.84, 2]],
      eye: [0, 0.95, -4.72],
      flats: [[[0.5, 0.02, -4.9, 0, 0.05], [0.72, 0.02, -3.9, 0.4, 0.07], [1.0, 0.01, -1.9, 1, 0.09], [1.25, 0, -0.9, 1.2, 0.08]],
        [[0.4, -0.05, 2.6, 5.9, 0.3], [0.85, -0.05, 3.2, 5.8, 0.18]]],
      wing: { a: [0.6, 0, -1.5, 3.54, 0.18], b: [4.72, 0, 1.9, 2.95, 0.05], cuts: [[1.05, 3.5, 'b']], hinge: 0.79 },
      stab: { a: [0.8, -0.08, 4.15, 6.1, 0.09], b: [2.75, -0.4, 5.35, 6.4, 0.04], pivot: 5.15 },
      fins: [{ x: 0, y: 0.5, cant: 0, a: [0, 2.6, 5.5, 0.18], b: [2.58, 5.0, 6.1, 0.05], rud: [0.5, 2.05, 0.71] }, { x: 0.65, y: -0.3, cant: 152, a: [0, 3.4, 4.7, 0.05], b: [0.95, 3.9, 4.8, 0.03] }],
      jets: [[0, 0.01, 5.55, 0.6]], racks: [[4.82, 0, 2.2], [3.9, -0.38, 1.6], [2.95, -0.38, 1.4]], rails: 4.78, tanks: [[1.95, -0.62, 1.1, 4.4, 0.33]], look: ['#6B757B', '#929B9F', '#59626A', '#24525B'],
    },
    f22: {
      body: [[-10.2, 0.02, -0.2, -0.16, 1.8], [-9.4, 0.3, -0.4, 0.08, 1.7], [-8, 0.62, -0.55, 0.35, 1.7], [-6.5, 0.85, -0.65, 0.55, 1.8], [-5, 1.2, -0.78, 0.65, 2], [-3.4, 1.9, -0.9, 0.72, 2.4],
        [-1, 2.15, -0.95, 0.76, 2.6], [2, 2.1, -0.88, 0.7, 2.8], [5, 1.75, -0.66, 0.55, 3], [7, 1.3, -0.42, 0.4, 3], [7.6, 1.15, -0.32, 0.32, 3]],
      radome: -8.6, mouth: 0.88,
      ducts: [{ x: 1.45, st: [[-5.3, 0.42, -0.78, 0.22, 5], [-5.1, 0.47, -0.84, 0.28, 5], [-3, 0.55, -0.98, 0.3, 5], [0, 0.5, -0.95, 0.2, 5], [2.5, 0.3, -0.7, 0, 4]] }],
      canopy: [[-8.2, 0.03, 0.2, 0.3, 2], [-7.7, 0.3, 0.2, 0.72, 2], [-7, 0.44, 0.25, 1.1, 2], [-6.2, 0.48, 0.3, 1.27, 2], [-5.4, 0.45, 0.35, 1.15, 2], [-4.6, 0.3, 0.4, 0.86, 2], [-4.2, 0.12, 0.45, 0.7, 2]],
      eye: [0, 0.92, -6.35],
      flats: [[[1.0, 0.02, -5.4, 0, 0.06], [1.9, 0.02, -3.2, 2, 0.1], [2.3, 0, -1.9, 3, 0.1]], [[1.3, -0.05, 3, 7.6, 0.35], [1.75, -0.05, 4, 7.4, 0.2]]],
      wing: { a: [1.9, 0, -2.2, 5.2, 0.24], b: [6.8, 0, 2.2, 3.4, 0.06], cuts: [[2.3, 4.3, 'b'], [4.35, 6.2, 'a']], hinge: 0.82 },
      stab: { a: [1.6, 0, 4.7, 8.0, 0.13], b: [4.4, 0, 7.0, 8.4, 0.05], pivot: 6.4 },
      fins: [{ x: 1.7, y: 0.45, cant: 28, a: [0, 2.8, 6.6, 0.2], b: [2.9, 5.2, 6.9, 0.06], rud: [0.4, 2.4, 0.72] }],
      jets: [[-0.6, 0, 7.5, 0.5], [0.6, 0, 7.5, 0.5]], racks: [], look: ['#5F676B', '#7C8589', '#555C60', '#474E52'],
    },
    f15: {
      body: [[-10.8, 0.02, -0.15, -0.1, 2], [-9.8, 0.3, -0.4, 0.15, 2], [-8.4, 0.5, -0.55, 0.4, 2], [-7, 0.62, -0.65, 0.6, 2.2], [-5.2, 0.7, -0.72, 0.7, 2.4], [-3.5, 0.95, -0.78, 0.88, 2.8],
        [-1, 1.4, -0.82, 0.82, 3.5], [3, 1.5, -0.76, 0.7, 3.8], [6, 1.35, -0.65, 0.6, 3.6], [7.2, 1.2, -0.55, 0.5, 3.2]],
      radome: -8.9, mouth: 0.9,
      ducts: [{ x: 1.3, st: [[-4.8, 0.4, -0.95, 0.55, 7], [-4.5, 0.45, -1.02, 0.62, 7], [-2, 0.5, -1.02, 0.62, 6], [1, 0.42, -0.85, 0.5, 5], [3, 0.25, -0.6, 0.3, 4]] }],
      canopy: [[-8.3, 0.03, 0.3, 0.42, 2], [-7.8, 0.3, 0.3, 0.85, 2], [-7, 0.45, 0.35, 1.25, 2], [-6, 0.48, 0.4, 1.42, 2], [-5, 0.45, 0.45, 1.3, 2], [-4.2, 0.3, 0.55, 1.0, 2], [-3.6, 0.1, 0.65, 0.85, 2]],
      eye: [0, 1.08, -6.3],
      flats: [[[1.0, 0.25, -4.2, 0, 0.08], [1.75, 0.2, -2.6, 2.4, 0.12]], [[1.2, -0.05, 3.5, 8.4, 0.3], [1.85, -0.05, 4.4, 8.2, 0.16]]],
      wing: { a: [1.4, 0.15, -1.7, 4.4, 0.26], b: [6.5, 0.02, 3.1, 4.7, 0.07], cuts: [[1.9, 3.9, 'b'], [3.95, 5.7, 'a']], hinge: 0.8 },
      stab: { a: [1.7, -0.05, 5.3, 8.2, 0.12], b: [4.3, -0.05, 7.0, 8.6, 0.05], pivot: 6.9 },
      fins: [{ x: 1.7, y: 0.3, cant: 2, a: [0, 3.6, 7.2, 0.18], b: [3.4, 6.5, 7.7, 0.06], rud: [0.9, 2.5, 0.72] }],
      jets: [[-0.6, 0, 7.1, 0.54], [0.6, 0, 7.1, 0.54]], racks: [[3.4, -0.55, 1.6], [2.95, -0.55, 1.6], [1.55, -1.0, 0.4]], tanks: [[0, -1.42, 0.3, 5.6, 0.4]], look: ['#717C83', '#8C969B', '#6C767C', '#B98534'],
    },
    typhoon: {
      body: [[-8.8, 0.02, -0.12, -0.08, 2], [-7.9, 0.28, -0.38, 0.12, 2], [-6.6, 0.45, -0.52, 0.38, 2.1], [-5.2, 0.55, -0.6, 0.5, 2.3], [-3.5, 0.68, -0.66, 0.72, 2.5], [-1.5, 0.95, -0.76, 0.8, 2.8],
        [1.5, 1.1, -0.76, 0.72, 3], [4.5, 1.0, -0.62, 0.6, 3], [6, 0.9, -0.5, 0.5, 2.8]],
      radome: -7.2, mouth: 0.88,
      ducts: [{ x: 0, st: [[-4.6, 0.72, -1.22, -0.68, 3.2], [-4.4, 0.8, -1.3, -0.62, 3.2], [-2, 0.85, -1.38, -0.5, 3], [1, 0.8, -1.2, -0.4, 3], [3.5, 0.6, -0.8, -0.3, 2.6]] }],
      canopy: [[-6.7, 0.03, 0.3, 0.4, 2], [-6.2, 0.28, 0.3, 0.8, 2], [-5.4, 0.42, 0.35, 1.15, 2], [-4.6, 0.45, 0.4, 1.3, 2], [-3.8, 0.4, 0.48, 1.18, 2], [-3, 0.24, 0.6, 0.92, 2], [-2.6, 0.1, 0.65, 0.8, 2]],
      eye: [0, 0.98, -4.75], flats: [],
      wing: { a: [0.7, -0.35, -2.5, 4.7, 0.22], b: [5.5, -0.3, 3.8, 4.9, 0.05], cuts: [[1.3, 3.2, 'b'], [3.25, 4.9, 'b']], hinge: 0.86 },
      canard: { a: [0.5, 0.25, -5.7, -4.4, 0.08], b: [2.1, 0.1, -4.6, -4.1, 0.03], pivot: -4.9 },
      fins: [{ x: 0, y: 0.5, cant: 0, a: [0, 1.6, 5.3, 0.2], b: [3.1, 5.1, 6.1, 0.05], rud: [0.3, 2.6, 0.75] }],
      jets: [[-0.45, 0, 5.9, 0.42], [0.45, 0, 5.9, 0.42]], racks: [[5.55, -0.3, 4.2], [3.9, -0.68, 2.6], [2.7, -0.68, 1.6]], look: ['#7E878B', '#959EA1', '#747D82', '#8B2F2A'],
    },
    a320: {
      skin: 'liner', windows: [-12.4, 12.2, 0.53, 0.42], glassBand: [0.66, 1.18, -14.5], doors: [-13.3, 13.0, 0], colors: ['#E9EAE8', '#B9BEC0', '#24525B', '#E39A35'],
      body: [[-17.6, 0.05, -0.75, -0.62, 2], [-17.2, 0.55, -1.2, -0.1, 2], [-16.4, 1.05, -1.6, 0.55, 2], [-15.2, 1.55, -1.87, 1.3, 2], [-13.8, 1.88, -2.0, 1.85, 2], [-12, 1.98, -2.05, 2.05, 2],
        [-6, 1.98, -2.05, 2.05, 2], [0, 1.98, -2.05, 2.05, 2], [8, 1.98, -2.02, 2.05, 2], [13, 1.62, -1.15, 2.0, 2], [16, 1.1, -0.2, 1.85, 2], [18.5, 0.55, 0.6, 1.6, 2], [19.9, 0.2, 0.98, 1.36, 2]],
      eye: [-0.5, 0.95, -14.5], ducts: [{ x: 0, st: [[-6, 0.3, -2.1, -1.5, 3], [-4, 2.0, -2.2, -1.0, 3], [2.5, 2.0, -2.2, -1.0, 3], [5, 0.3, -2.08, -1.5, 3]] }],
      flats: [], wing: { a: [1.5, -1.25, -5.0, 2.8, 0.85], b: [16.9, 0.45, 2.7, 4.3, 0.18], list: [[1.5, -1.25, -5.0, 3.1, 0.85], [6.3, -0.72, -2.6, 2.75, 0.55], [16.9, 0.45, 2.7, 4.3, 0.18]], cuts: [[2.6, 11.5, 'f'], [11.8, 15.8, 'a']], hinge: 0.78 },
      stab: { a: [0.5, 0.95, 14.6, 18.2, 0.32], b: [6.2, 1.5, 17.2, 18.7, 0.12], pivot: 16.8 },
      fins: [{ x: 0, y: 1.5, cant: 0, a: [0, 12, 18.2, 0.5], b: [6.2, 17, 19.2, 0.16], rud: [0.6, 5.7, 0.72] }],
      pods: [[5.75, -1.78, -6.0, 4.4, 1.08]],
    },
    b747: {
      skin: 'liner', windows: [-26, 24, 0.55, 0.9, [-24.5, -11, 3.35]], glassBand: [3.2, 3.85, -24.9], doors: [-24.5, -7, 0.1, 22], colors: ['#ECECE9', '#AEB4B8', '#8B2F2A', '#B98534'],
      body: [[-31, 0.05, -1.3, -1.15, 2], [-30.3, 0.9, -2.1, -0.1, 2], [-28.8, 1.8, -2.8, 1.6, 2], [-26.8, 2.6, -3.15, 3.2, 2.1], [-24.5, 3.05, -3.3, 4.4, 2.2], [-20, 3.25, -3.35, 4.75, 2.2], [-13, 3.25, -3.35, 4.75, 2.2],
        [-8.5, 3.25, -3.35, 3.6, 2.05], [-5, 3.25, -3.35, 3.25, 2], [4, 3.25, -3.35, 3.25, 2], [12, 3.25, -3.35, 3.25, 2], [17, 3.2, -3.1, 3.25, 2], [26, 2.4, -1.4, 3.2, 2], [33, 1.3, 0.5, 2.9, 2], [37.5, 0.5, 1.7, 2.5, 2], [39, 0.15, 2.0, 2.3, 2]],
      eye: [-0.6, 3.35, -25.2], ducts: [{ x: 0, st: [[-11, 0.5, -3.4, -2.4, 3], [-7, 3.3, -3.6, -1.6, 3], [7, 3.3, -3.6, -1.6, 3], [12, 0.5, -3.4, -2.4, 3]] }],
      flats: [], wing: { a: [2.8, -1.7, -11, 6.5, 1.7], b: [32, 1.8, 12, 15.6, 0.32], list: [[2.8, -1.7, -11, 7.2, 1.7], [12.4, -0.55, -3.4, 6.9, 1.05], [32, 1.8, 12, 15.6, 0.32]], cuts: [[4.6, 20, 'f'], [21, 30, 'a']], hinge: 0.8 },
      stab: { a: [1.2, 1.6, 27, 35, 0.65], b: [11, 2.6, 34.2, 37.2, 0.22], pivot: 31.5 },
      fins: [{ x: 0, y: 2.6, cant: 0, a: [0, 24, 36, 0.9], b: [10.9, 34.5, 38, 0.3], rud: [1, 10, 0.72] }],
      pods: [[11.7, -2.65, -9.6, 5.6, 1.33], [20.8, -1.9, -2.6, 5.6, 1.33]],
    },
    sport: {
      skin: 'light', colors: ['#E8E6DE', '#C2402F', '#1F2A33', '#E39A35'],
      body: [[-2.15, 0.3, -0.28, 0.2, 2.3], [-2.0, 0.42, -0.42, 0.26, 2.6], [-1.4, 0.5, -0.5, 0.33, 2.8], [-0.6, 0.53, -0.53, 0.38, 2.8], [0.6, 0.52, -0.5, 0.42, 2.8], [1.6, 0.4, -0.36, 0.38, 2.5], [3, 0.2, -0.12, 0.3, 2.2], [4.15, 0.05, 0.06, 0.2, 2]],
      canopy: [[-0.85, 0.05, 0.25, 0.36, 2], [-0.55, 0.34, 0.25, 0.68, 2.2], [-0.05, 0.43, 0.25, 0.96, 2.2], [0.55, 0.42, 0.28, 0.98, 2.2], [1.2, 0.3, 0.3, 0.74, 2.1], [1.75, 0.1, 0.3, 0.46, 2]],
      eye: [0, 0.68, 0.25], flats: [], wing: { a: [0.4, -0.4, -0.75, 0.85, 0.2], b: [4.3, -0.1, -0.5, 0.6, 0.12], cuts: [[0.65, 2.1, 'f'], [2.15, 3.95, 'a']], hinge: 0.75 },
      stab: { a: [0.05, 0.12, 3.2, 4.1, 0.08], b: [1.5, 0.12, 3.45, 4.1, 0.05], pivot: 3.8 },
      fins: [{ x: 0, y: 0.15, cant: 0, a: [0, 2.95, 4.2, 0.1], b: [1.2, 3.75, 4.35, 0.05], rud: [0.1, 1.1, 0.55] }],
      props: [[0, 0, -2.2, 1]],
    },
    twin: {
      skin: 'light', windows: [-1.0, 1.35, 0.52, 0.34], glassBand: [0.56, 0.93, -0.85], colors: ['#ECEBE6', '#2C4A6B', '#2C4A6B', '#B98534'],
      body: [[-3.9, 0.03, -0.2, -0.1, 2], [-3.5, 0.25, -0.4, 0.12, 2.1], [-2.7, 0.45, -0.56, 0.35, 2.4], [-1.9, 0.58, -0.63, 0.5, 2.7], [-1.2, 0.64, -0.65, 0.98, 2.8], [-0.5, 0.66, -0.65, 1.08, 2.8], [1.2, 0.64, -0.62, 1.05, 2.7],
        [2.2, 0.5, -0.45, 0.85, 2.5], [3.6, 0.28, -0.1, 0.55, 2.2], [4.9, 0.08, 0.15, 0.4, 2]],
      eye: [-0.25, 0.68, -0.85], flats: [], ducts: [{ x: 1.85, st: [[-2.1, 0.3, -0.38, 0.2, 2.4], [-1.9, 0.36, -0.46, 0.25, 2.6], [-1.3, 0.38, -0.5, 0.27, 2.6], [0, 0.35, -0.45, 0.2, 2.4], [1.4, 0.08, -0.22, 0.02, 2]] }],
      wing: { a: [0.5, -0.42, -0.95, 1.0, 0.28], b: [5.75, 0, -0.3, 0.65, 0.13], cuts: [[0.75, 3.2, 'f'], [3.25, 5.2, 'a']], hinge: 0.76 },
      stab: { a: [0.08, 0.3, 3.9, 5.0, 0.11], b: [2.1, 0.3, 4.25, 5.0, 0.06], pivot: 4.65 },
      fins: [{ x: 0, y: 0.35, cant: 0, a: [0, 3.3, 5.1, 0.15], b: [1.75, 4.6, 5.35, 0.06], rud: [0.2, 1.6, 0.6] }],
      props: [[-1.85, -0.08, -2.15, 1.1], [1.85, -0.08, -2.15, 1.1]],
    },
  };

  // ---------- shape helpers ----------
  function ring(s, n, x0) {
    const [z, w, bot, top, e] = s, my = (top + bot) / 2, h = (top - bot) / 2, out = [];
    for (let i = 0; i < n; i++) {
      const t = i / n * Math.PI * 2, c = Math.cos(t), k = Math.sin(t);
      out.push([(x0 || 0) + Math.sign(c) * Math.pow(Math.abs(c), 2 / e) * w, my + Math.sign(k) * Math.pow(Math.abs(k), 2 / e) * h, z]);
    }
    return out;
  }
  const thick = f => Math.min(Math.sqrt(f / 0.12), 1) * (f < 0.45 ? 1 : 1 - Math.pow((f - 0.45) / 0.55, 1.6) * 0.96); // share of the full thickness along the chord
  const CH = [0, 0.012, 0.05, 0.14, 0.3, 0.5, 0.72, 0.9, 1];
  // Thin surface through sections [span, height, front z, rear z, thickness]; put(span, height, offset, z) gives the point
  function sheet(g, secs, c0, c1, put, o) {
    g.loft(secs.map(([a, b, le, te, t]) => {
      const up = [], low = [];
      for (const q of CH) { const f = mix(c0, c1, q), z = mix(le, te, f), h = t / 2 * thick(f); up.push(put(a, b, h, z)); low.push(put(a, b, -h, z)); }
      return up.concat(low.reverse());
    }), Object.assign({ capA: true, capB: true }, o));
  }
  const between = (a, b) => x => { const k = (x - a[0]) / (b[0] - a[0]); return a.map((v, i) => i ? mix(v, b[i], k) : x); };
  // A wing may have more sections than root and tip (W.list): kinked airliner wings, the ellipse of the Spitfire
  const span = W => { if (!W.list) return between(W.a, W.b); const L = W.list, f = L.slice(1).map((b, i) => between(L[i], b)); return x => { let i = 0; while (i < f.length - 1 && x > L[i + 1][0]) i++; return f[i](x); }; };
  const stops = (W, a, e) => [a, ...(W.list || []).map(q => q[0]).filter(x => x > a + 0.02 && x < e - 0.02), (a + e) / 2, e].sort((p, q) => p - q);
  const flat = (s, at) => (a, b, h, z) => [s * a - at[0], b + h - at[1], z - at[2]];
  // Fin: a = height along the fin, h = offset to the side
  const upright = (F, s, at) => { const c = Math.cos(F.cant * RAD), n = Math.sin(F.cant * RAD); return (a, b, h, z) => [s * F.x + s * n * a + c * h - at[0], F.y + c * a - s * n * h - at[1], z - at[2]]; };
  const finSec = F => { const f = between([F.a[0], 0, F.a[1], F.a[2], F.a[3]], [F.b[0], 0, F.b[1], F.b[2], F.b[3]]); return f; };
  const sides = F => F.x ? [-1, 1] : [1];

  // ---------- pictures ----------
  const uvTop = p => [(p[0] + 7) / 14, 1 - (p[2] + 11) / 20], uvPlain = () => [0.5, 0.985];
  function tex(cv, srgb) { const t = new THREE.CanvasTexture(cv); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = FS.quality === 'high' ? 8 : 4; return t; }
  const small = () => FS.quality === 'potato' || FS.quality === 'low';
  // patches: soft two-tone camouflage, as [x, z, size] on the upper side
  function panelSheet(n, patches) {                                                    // seams and grime seen from above, over the vertex colours
    const cv = document.createElement('canvas'); cv.width = cv.height = n;
    const g = cv.getContext('2d'), X = x => (x + 7) / 14 * n, Z = z => (z + 11) / 20 * n, rnd = i => FS.C.hash2f(i, 3, 733);
    g.fillStyle = '#fff'; g.fillRect(0, 0, n, n);
    for (let i = 0; i < 380; i++) {
      const w = (0.05 + 0.25 * rnd(i + 600)) * n / 14, l = (0.3 + 1.2 * rnd(i + 900)) * n / 20;
      g.fillStyle = `rgba(52,56,58,${(0.03 + 0.06 * rnd(i + 1200)).toFixed(3)})`; g.fillRect(X(rnd(i) * 14 - 7), Z(rnd(i + 300) * 19 - 10), w, l);
    }
    for (const [x, z, r] of patches || []) for (let q = 0; q < 5; q++) {
      const a = q * 2.4 + x, cx = X(x + Math.cos(a) * r * 0.45), cy = Z(z + Math.sin(a) * r * 0.7), R = r * n / 16, m = g.createRadialGradient(cx, cy, R * 0.55, cx, cy, R * 0.72);
      m.addColorStop(0, 'rgba(66,78,86,.34)'); m.addColorStop(1, 'rgba(66,78,86,0)'); g.fillStyle = m; g.beginPath(); g.ellipse(cx, cy, R, R * 1.25, 0, 0, 7); g.fill();
    }
    g.strokeStyle = 'rgba(30,34,37,.5)'; g.lineWidth = Math.max(1, n / 900);
    const line = (x0, z0, x1, z1) => { for (const s of [-1, 1]) { g.beginPath(); g.moveTo(X(s * x0), Z(z0)); g.lineTo(X(s * x1), Z(z1)); g.stroke(); } };
    for (const z of [-8.4, -7, -6.4, -3.1, -1.9, -0.4, 1.1, 2.4, 3.9, 5.2, 6.4]) line(0, z, 1.05, z);
    for (const x of [1.9, 2.7, 3.5, 4.2, 5.1]) line(x, -1.5 + x * 0.55, x, 3.2);
    line(1, 0.2, 6, 2.7); line(1, 1.6, 6, 3.1); line(0.45, -2.6, 0.45, 5.2);
    return tex(cv, true);
  }
  // Fuselage seen from the side, both sides alike. The top strip stays white: everything without a picture points there.
  function sideSheet(d) {
    const cv = document.createElement('canvas'), W = cv.width = small() ? 1024 : 2048, H = cv.height = W / 4, g = cv.getContext('2d');
    const b = extent(d), X = z => (z - b.z0) / (b.z1 - b.z0) * W, Y = y => H - (0.02 + 0.92 * (y - b.y0) / (b.y1 - b.y0)) * H;
    const [base, low, main, line] = d.colors, m = W / (b.z1 - b.z0), my = 0.92 * H / (b.y1 - b.y0), L = b.z1 - b.z0;
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
    g.fillStyle = base; g.fillRect(0, H * 0.05, W, H);
    if (d.skin === 'liner') {
      const h = b.y1 - b.y0, sweep = o => { g.beginPath(); g.moveTo(X(b.z0 + L * 0.6) + o, H); g.bezierCurveTo(X(b.z0 + L * 0.72) + o, H, X(b.z0 + L * 0.72) + o, Y(b.y1), X(b.z0 + L * 0.86) + o, 0); g.lineTo(W, 0); g.lineTo(W, H); g.closePath(); g.fill(); };
      g.fillStyle = low; g.fillRect(0, Y(b.y0 + h * 0.24), W, H);
      g.fillStyle = line; sweep(-W * 0.012); g.fillStyle = main; sweep(0);
    } else {
      g.fillStyle = main; g.beginPath(); g.moveTo(0, Y(0.02)); g.bezierCurveTo(W * 0.3, Y(-0.18), W * 0.6, Y(-0.1), W, Y(0.3)); g.lineTo(W, H); g.lineTo(0, H); g.fill();
      g.strokeStyle = line; g.lineWidth = 0.05 * my; g.beginPath(); g.moveTo(0, Y(0.08)); g.bezierCurveTo(W * 0.3, Y(-0.12), W * 0.6, Y(-0.04), W, Y(0.36)); g.stroke();
      g.strokeStyle = 'rgba(20,22,24,.4)'; g.lineWidth = 1.5; for (const k of [0.17, 0.62, 0.74, 0.86]) { g.beginPath(); g.moveTo(W * k, Y(b.y0)); g.lineTo(W * k, Y(b.y1 * 0.4)); g.stroke(); }
    }
    g.fillStyle = '#161C20';
    if (d.windows) {
      const [z0, z1, gap, y, deck] = d.windows, liner = d.skin === 'liner', w = liner ? 0.26 : 0.4, h = liner ? 0.38 : 0.36;
      const row = (a, c, yy) => { for (let z = a; z < c; z += gap) g.fillRect(X(z), Y(yy + h), w * m, h * my); };
      row(z0, z1, y); if (deck) row(deck[0], deck[1], deck[2]);
    }
    if (d.doors) {
      g.strokeStyle = 'rgba(30,34,37,.75)'; g.lineWidth = Math.max(1, W / 1200);
      const y = d.doors[2]; for (const z of [d.doors[0], d.doors[1], d.doors[3]]) if (z != null) g.strokeRect(X(z), Y(y + 1.35), 0.85 * m, 1.9 * my);
    }
    return tex(cv, true);
  }
  function extent(d) {
    let y0 = 1e9, y1 = -1e9; for (const s of d.body) { y0 = Math.min(y0, s[2]); y1 = Math.max(y1, s[3]); }
    return { z0: d.body[0][0], z1: d.body[d.body.length - 1][0], y0, y1 };
  }

  // ---------- materials ----------
  let M = null;
  // cut: { lo, hi } a box in the plane's own axes where the skin is left out, so that it does not stand in the cabin
  // pane: canopies that are only painted on the hull. The paint tells where: { c its colour, z from .. to, y above, keep: false the hull without it, true only the glass }
  function lit(o, rough, cut, pane) {
    const env = FS.sky.env, m = env ? new THREE.MeshStandardMaterial(Object.assign({ envMap: env, roughness: rough, metalness: 0 }, o)) : new THREE.MeshLambertMaterial(o);
    const L = m.userData.livery = { uLivA: { value: new THREE.Color() }, uLivB: { value: new THREE.Color() }, uLivC: { value: new THREE.Color() }, uLivM: { value: 0 }, uLivD: { value: new THREE.Color() }, uLivP: { value: new THREE.Vector4() }, uLivQ: { value: new THREE.Vector4() }, uLivE: { value: new THREE.Vector4() }, uLivN: { value: new THREE.Vector4() }, uLivJ: { value: new THREE.Vector4(0, 0, 0, 0) }, uLivG: { value: new THREE.Vector4(0, 0, 0, 0) } }, vert = '\n  vLp = position + aOff; vLn = normal.y;\n', pars = '\nvarying vec3 vLp;\nvarying float vLn;\n';
    return FS.sky.patchLit(m, { key: (cut ? 'jetcut' : 'jet') + (pane ? pane.keep ? 'glass' : 'open' : ''), uniforms: Object.assign({}, L, pane ? pane.uniforms : {}, cut ? { uCutLo: { value: cut.lo }, uCutHi: { value: cut.hi } } : {}), vertexPars: pars + 'attribute vec3 aOff;\n', vertexMain: vert,
      fragPars: pars + 'uniform vec3 uLivA, uLivB, uLivC, uLivD;\nuniform float uLivM;\nuniform vec4 uLivP, uLivQ, uLivE, uLivN, uLivJ, uLivG;\n' + LIVERY + (cut ? 'uniform vec3 uCutLo;\nuniform vec3 uCutHi;\n' : '') + (pane ? 'uniform vec3 uPaneC, uPaneT;\nuniform vec4 uPaneZ;\n' : ''), fragColor: (pane ? `
  if ((distance(diffuseColor.rgb, uPaneC) < uPaneZ.w && vLp.z > uPaneZ.x && vLp.z < uPaneZ.y && vLp.y > uPaneZ.z) != ${!!pane.keep}) discard;
${pane.keep ? '  diffuseColor.rgb = uPaneT;\n' : ''}` : '') + (cut ? '\n  if (all(greaterThan(vLp, uCutLo)) && all(lessThan(vLp, uCutHi))) discard;\n' : '') + `
  // Bare metal stays bare: the exhausts (uLivJ: place and radius), and the glass where it belongs to the skin (uLivG: eye, 1)
  bool bareL = uLivJ.w > 0.0 && vLp.z > uLivJ.z - 1.35 * uLivJ.w && length(vec2(abs(vLp.x) - uLivJ.x, vLp.y - uLivJ.y)) < 1.3 * uLivJ.w || uLivG.w > 0.5 && uLivG.w < 1.5 && abs(vLp.x) < 0.52 && vLp.y > uLivG.y - 0.12 && vLp.z > uLivG.z - 1.5 && vLp.z < uLivG.z + 1.0;
  if (uLivM > 0.5 && !bareL) {                    // new colours, but panel lines, rivets, dirt and everything black stay
    vec3 lw = vec3(0.2126, 0.7152, 0.0722); float lum = dot(diffuseColor.rgb, lw), mean = lum;
    #ifdef USE_MAP
      mean = dot(texture2D(map, vMapUv, 5.0).rgb, lw);
      #ifdef USE_COLOR
        mean *= dot(vColor.rgb, lw);
      #endif
    #endif
    float detail = clamp(lum / max(mean, 0.01), 0.6, 1.25), up = smoothstep(-0.45, 0.05, vLn); vec3 paint = mix(uLivB, uLivA, up);
    float bite = 0.0; vec3 jaw = vec3(0.0);
    if (uLivM > 3.5) livSpecial(vLp, up, paint, bite, jaw);
    else if (uLivM > 2.5) paint = mix(paint, uLivC, smoothstep(0.0, 0.03, sin(vLp.z * 1.5 + abs(vLp.x) * 1.1) - 0.45));
    else if (uLivM > 1.5) paint = mix(paint, uLivC, up * smoothstep(0.49, 0.52, livN(vLp * 0.62)));
    diffuseColor.rgb = mix(diffuseColor.rgb, paint * detail, max(smoothstep(0.012, 0.045, lum), uLivM > 3.5 && !(uLivG.w > 1.5 && vLp.z < uLivG.z + 2.6 && vLp.y > uLivG.y - 1.7) ? smoothstep(0.3, 0.7, lum / max(mean, 0.002)) : 0.0)); diffuseColor.rgb = mix(diffuseColor.rgb, jaw, bite);
  }
` });
  }
  const LIVERY = 'float livH(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }\nfloat livN(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(livH(i), livH(i + vec3(1, 0, 0)), f.x), mix(livH(i + vec3(0, 1, 0)), livH(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(livH(i + vec3(0, 0, 1)), livH(i + vec3(1, 0, 1)), f.x), mix(livH(i + vec3(0, 1, 1)), livH(i + vec3(1, 1, 1)), f.x), f.y), f.z); }\n' + `
// P: wing tips, tail height, stripe height, stripe half width. N: stripe reach, nose, back (all behind it), kind. Q: mouth, or the D-Day bands. E: eye
void livSpecial(vec3 p, float up, inout vec3 paint, inout float bite, inout vec3 jaw) {
  float ax = abs(p.x), k = uLivN.w;
  if (k > 0.5 && k < 1.5) paint = mix(paint, uLivC, up * smoothstep(0.49, 0.52, livN(p * 0.62)));
  else if (k > 1.5 && k < 2.5) { float w = sin(p.z * 3.4 + (livN(p * vec3(0.7, 1.4, 0.9)) - 0.5) * 7.0 + ax * 0.8); paint = mix(paint, uLivD, smoothstep(0.42, 0.52, w)); }
  else if (k > 3.5 && k < 4.5) { vec3 bar = mix(uLivC, uLivD, step(0.5, fract(p.z * 0.42))); if (p.z < -2.5) bar = vec3(0.012, 0.03, 0.1); paint = mix(bar, paint, smoothstep(0.0, 0.05, up)); }
  else if (k > 4.5 && k < 5.5) { float w = uLivQ.y, f = ax < 0.62 ? (p.z - uLivQ.z) / w : (ax - uLivQ.x) / w; if (f > 0.0 && f < 5.0) paint = mod(floor(f), 2.0) < 0.5 ? uLivC : uLivD; }
  if (abs(p.y - uLivP.z) < uLivP.w && ax < uLivN.x) paint = uLivC;
  if (ax > uLivP.x) paint = uLivC;
  if (p.y > uLivP.y) {
    if (k > 2.5 && k < 3.5) paint = mix(uLivC, uLivD, mod(floor(p.y * 3.2) + floor(p.z * 3.2), 2.0));
    else if (k > 5.5) { float f = mod(p.z * 0.9 + p.y * 0.6, 3.0); paint = f < 1.0 ? uLivA : f < 2.0 ? uLivC : uLivD; }
    else paint = uLivD;
  }
  if (p.z < uLivN.y || p.z > uLivN.z) paint = uLivD;
  if (uLivE.w > 0.5) {                          // shark: red mouth, white teeth with a black edge, and an eye. Keep the mouth above the gun and the wheel doors (paints.js): whatever lies at its height gets painted
    float t = (p.z - uLivQ.x) / (uLivQ.y - uLivQ.x);
    if (t > -0.3 && t < 1.0 && !(uLivE.w > 1.5 && t < 0.12 && ax < 0.24 && p.y < uLivQ.z - 0.45 * uLivQ.w)) {
      float s = clamp(t, 0.0, 1.0), h = uLivQ.w * pow(1.0 - s, 0.55), d = (p.y - uLivQ.z - uLivQ.w * 1.1 * s * s) / max(h, 0.001), e = abs(d);
      if (e < 1.12) { float tooth = 1.0 - abs(fract(t * 7.0 + (d < 0.0 ? 0.5 : 0.0)) - 0.5) * 2.0, gum = 1.0 - 0.66 * tooth; bite = 1.0; jaw = e > 1.0 ? vec3(0.008) : e > gum + 0.07 ? vec3(0.85, 0.85, 0.81) : e > gum - 0.03 ? vec3(0.02, 0.003, 0.003) : vec3(0.4, 0.012, 0.012); }
    }
    vec2 q = vec2(p.z - uLivE.x, p.y - uLivE.y) / uLivE.z; float r = length(q * vec2(0.72, 1.0)), brow = q.y + q.x * 0.35;
    if (r < 1.15 && brow < 0.62) { bite = 1.0; jaw = r > 0.95 || brow > 0.5 ? vec3(0.008) : length(q - vec2(-0.25, 0.0)) < 0.45 ? vec3(0.008) : vec3(0.85, 0.85, 0.8); }
  }
}
`;
  // [name, top, underside, second colour, 1 = plain | 2 = camouflage | 3 = stripes]
  const LIVERIES = { own: ['Standard'], white: ['White', '#E9EBEA', '#DDE1E1', '#E9EBEA', 1], winter: ['Winter camouflage', '#E4E8E8', '#C7CFD2', '#8E9BA1', 2], desert: ['Desert', '#C3A376', '#C9CCC6', '#8A6844', 2], jungle: ['Jungle', '#4F6138', '#A9AFA6', '#2E3A24', 2], night: ['Night black', '#17191B', '#141617', '#17191B', 1], navy: ['Navy blue', '#1F3A5F', '#C9CED0', '#1F3A5F', 1], aggressor: ['Blue aggressor', '#5F8FB8', '#A8BBC7', '#27415E', 2], display: ['Red display team', '#B3201C', '#B3201C', '#F1EFE8', 3], gold: ['Gold', '#C99A2E', '#B98A26', '#C99A2E', 1] };
  function livery(P, id) {
    const own = P.d && P.name !== undefined ? P.name : '', sp = ((FS.paints || {})[own] || {})[id], l = sp ? [sp.name, sp.A, sp.B, sp.C, 4] : LIVERIES[id] || LIVERIES.own;
    let v = null; if (sp) {
      const d = P.d, m = d.model, top = Math.max(...d.body.map(q => q[3])), low = Math.min(...d.body.map(q => q[2])), high = m ? m.hi[1] : top + (d.fin ? 2 : 1.5), half = (top - low) / 2, far = 1e6;
      const band = sp.band || (sp.liner ? [mix(low, top, 0.42), half * 0.09, 9] : sp.small ? [mix(low, top, 0.45), half * 0.13, 1.4] : [-far, 0, 0]), tail = sp.tail || (sp.liner || sp.small ? top + (high - top) * 0.12 : far);
      v = { P: [sp.tip || (sp.small ? d.wing.b[0] * 0.86 : far), tail, band[0], band[1]], N: [band[2], sp.nose || -far, sp.back || far, sp.kind ? 1 + ['camo', 'tiger', 'check', 'flag', 'dday', 'tail3'].indexOf(sp.kind) : 0], Q: sp.mouth || (sp.dday || [0, 1, 0]).concat(0), E: (sp.eye || [0, 0, 1]).concat(sp.mouth ? sp.gun ? 2 : 1 : 0) };
    }
    // The canopy gets a hint of the livery's own colour
    const panes = []; P.group.traverse(o => { if (o.isMesh && o.material.userData.pane) panes.push(o); });
    { if (!P.glass) { P.glass = clearGlass(0x5a6468); if (!(P.d && P.d.jets && P.d.skin !== 'liner')) P.glass.opacity = 0.22; } P.glass.color.set(sp ? sp.D && sp.D !== sp.A ? sp.D : sp.A : l[1] ? l[3] || l[1] : 0x5a6468); const h = { h: 0, s: 0, l: 0 }; P.glass.color.getHSL(h); P.glass.color.setHSL(h.h, Math.min(0.75, h.s * 1.1), clamp(h.l, 0.1, 0.22)); for (const o of panes) o.material = P.glass; if (P.paneT) P.paneT.value.copy(P.glass.color); }
    if (FS.cockpit.tint && P.dash) FS.cockpit.tint(l[1] || null);
    const J = P.d && P.d.jets && P.d.skin !== 'liner' ? P.d.jets[0] : null, seen = P.real && P.d.model && !P.d.model.parts.some(q => q.k === 'glass') && P.d.skin !== 'liner';
    P.group.traverse(o => { const m = o.isMesh && o.material, u = m && m.map && m.userData.livery; if (!u) return; u.uLivM.value = l[4] || 0; if (J) u.uLivJ.value.set(Math.abs(J[0]), J[1], J[2], J[3]); if (seen) u.uLivG.value.set(...P.d.eye, 1); else if (P.real && P.d.skin === 'liner') u.uLivG.value.set(...P.d.eye, 2);      // 2: airliners and transports keep their cockpit windows
      if (l[1]) { u.uLivA.value.set(l[1]); u.uLivB.value.set(l[2]); u.uLivC.value.set(l[3]); } if (v) { u.uLivD.value.set(sp.D); for (const k of 'PNQE') u['uLiv' + k].value.fromArray(v[k]); } });
  }
  // Afterburner: three thin shells of glowing gas, one in the other. Blue and bright at the exhaust, orange further out, with the bright
  // knots of a supersonic jet in the middle. It has no end faces: it starts inside the exhaust and fades to nothing
  const uFlame = { uT: { value: 0 }, uDay: { value: 1 } };
  const FNOISE = 'float fsH(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }\nfloat fsN(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(fsH(i), fsH(i + vec3(1, 0, 0)), f.x), mix(fsH(i + vec3(0, 1, 0)), fsH(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(fsH(i + vec3(0, 0, 1)), fsH(i + vec3(1, 0, 1)), f.x), mix(fsH(i + vec3(0, 1, 1)), fsH(i + vec3(1, 1, 1)), f.x), f.y), f.z); }\n';
  const FLAME = [FNOISE + `
attribute vec2 aU;
varying vec2 vA;
varying vec2 vU;
varying vec3 vN, vP;
varying float vD;
uniform float uT;
void main() {
  float u = aU.x, s = aU.y, a = position.x;
  vD = u * length(modelMatrix[2].xyz) / max(length(modelMatrix[0].xyz), 0.001);      // how far from the start, in nozzle radii: a short flame must keep narrow as long as a long one
  float swell = 0.9 + 0.22 * sin(min(u * 5.0, 1.0) * 3.1416) * s * smoothstep(0.55, 1.7, vD);
  float lash = fsN(vec3(cos(a) * 1.3, sin(a) * 1.3, u * 5.0 - uT * 7.0)) - 0.5;             // tongues that run down the flame
  float r = s * swell * pow(max(1.0 - u, 0.0), 0.62) * (1.0 + lash * (0.25 + 1.5 * u) * smoothstep(0.7, 1.6, vD)) * mix(0.8, 1.0, smoothstep(0.55, 1.7, vD));      // narrow in the nozzle, or it shines through the metal; wide behind it
  vec4 p = modelViewMatrix * vec4(cos(a) * r, sin(a) * r, u, 1.0);
  vN = normalize(normalMatrix * vec3(cos(a), sin(a), 0.0)); vP = p.xyz; vU = aU; vA = vec2(cos(a), sin(a));
  gl_Position = projectionMatrix * p;
}`, FNOISE + `
varying vec2 vU, vA;
varying vec3 vN, vP;
varying float vD;
uniform float uT, uDay;
void main() {
  float u = clamp(vU.x, 0.0, 1.0), core = 1.0 - smoothstep(0.35, 0.95, vU.y);
  float soft = pow(abs(dot(normalize(vN), normalize(vP))) + 0.0001, 1.8);
  // gas that streams backwards: broad billows and fine threads
  float big = fsN(vec3(vA * 1.6, u * 7.0 - uT * 9.0)), fine = fsN(vec3(vA * 4.0, u * 20.0 - uT * 21.0)), gas = 0.5 + 0.7 * big + 0.35 * (fine - 0.5);
  // shock diamonds: they stand still, get closer together and weaker further out
  float w = pow(u, 0.86) * 27.0 - 1.1, knot = pow(0.5 + 0.5 * cos(w), 7.0) * (1.0 - smoothstep(0.08, 0.6, u)) * smoothstep(0.02, 0.06, u);
  float fade = pow(1.0 - u, 1.7) * smoothstep(0.0, 0.025, u) * mix(1.0, 0.25 + 0.75 * smoothstep(0.35, 0.9, vD), smoothstep(0.6, 0.95, vU.y));
  vec3 c = mix(vec3(0.42, 0.5, 1.35), vec3(0.95, 0.42, 0.62), smoothstep(0.03, 0.2, u));      // blue at the nozzle, violet, orange, dull red
  c = mix(c, vec3(1.35, 0.5, 0.13), smoothstep(0.14, 0.42, u)); c = mix(c, vec3(0.7, 0.13, 0.03), smoothstep(0.5, 1.0, u + (big - 0.5) * 0.3));
  c = c * gas * mix(0.55, 1.25, core) + vec3(1.7, 1.2, 1.0) * knot * core * 1.7;
  c *= mix(1.0, smoothstep(0.12, 0.55, big + 0.35 * (1.0 - u)), smoothstep(0.3, 0.9, u));     // breaks up toward the end
  gl_FragColor = vec4(c * soft * fade * uDay, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`], GLOW = [`
varying vec2 vU;
void main() { vU = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`, `
varying vec2 vU;
uniform float uT, uDay;
void main() {
  float r = length(vU) / 0.86;
  gl_FragColor = vec4(mix(vec3(2.4, 1.5, 0.75), vec3(1.1, 0.24, 0.05), smoothstep(0.1, 0.9, r)) * (1.0 - smoothstep(0.75, 1.0, r)) * (0.95 + 0.05 * sin(uT * 8.0)) * uDay, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`];
  const flameMaterial = ([v, f]) => new THREE.ShaderMaterial({ uniforms: uFlame, vertexShader: v, fragmentShader: f, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, depthWrite: false, side: THREE.DoubleSide });
  // Canopy: nearly invisible, with a breath of colour and the sky mirrored in it
  const clearGlass = color => { const m = lit({ color, transparent: true, opacity: 0.5, depthWrite: false }, 0.04); m.userData.pane = true; return m; };
  let flameGeo = null, glowGeo = null;
  function flameShape() {
    if (flameGeo) return flameGeo; const A = 20, U = 22, pos = [], u = [], ix = [];
    [0.34, 0.68, 1].forEach((s, q) => { const o = pos.length / 3; for (let j = 0; j <= U; j++) for (let i = 0; i <= A; i++) { pos.push(i / A * Math.PI * 2, 0, 0); u.push(Math.pow(j / U, 1.3), s); if (i < A && j < U) { const k = o + j * (A + 1) + i; ix.push(k, k + 1, k + A + 2, k, k + A + 2, k + A + 1); } } });
    flameGeo = new THREE.BufferGeometry(); flameGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); flameGeo.setAttribute('aU', new THREE.Float32BufferAttribute(u, 2)); flameGeo.setIndex(ix); flameGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0.5), 1.2);
    return flameGeo;
  }
  const glowShape = () => glowGeo || (glowGeo = new THREE.CircleGeometry(0.86, 24));
  function materials() {
    if (M) return M;
    M = {
      panel: lit({ vertexColors: true, map: panelSheet(small() ? 512 : 1024) }, 0.5),
      parts: lit({ vertexColors: true }, 0.55),
      glass: clearGlass(0x5a6468),
      cabin: FS.sky.patchLit(new THREE.MeshLambertMaterial({ vertexColors: true }), { key: 'jet' }),
      flame: flameMaterial(FLAME), glow: flameMaterial(GLOW),
    };
    return M;
  }
  const CAMO = { f16: [[0.3, -5.2, 1.6], [-2.6, 1.2, 1.9], [2.8, 2.0, 1.6], [0.4, 3.6, 1.5]], f15: [[-0.3, -6, 1.8], [3.6, 2.6, 2.2], [-3.2, 1.6, 2.0], [-0.6, 0.2, 1.7], [1, 6.2, 1.8]] };
  // The paint of an own plane is drawn again when it was changed; the material stays, so nothing has to be compiled anew
  function ownSkin(name) { const d = D[name], m = M[name]; if (m && m.userData.d !== d) { m.map.dispose(); m.map = sideSheet(d); } const n = m || (M[name] = lit({ vertexColors: true, map: sideSheet(d) }, 0.32)); n.userData.d = d; return n; }
  const skin = (name, enemy) => D[name].skin && D[name].own ? ownSkin(name) : D[name].skin ? M[name] || (M[name] = lit({ vertexColors: true, map: sideSheet(D[name]) }, 0.32))
    : CAMO[name] && !enemy ? M['camo' + name] || (M['camo' + name] = lit({ vertexColors: true, map: panelSheet(small() ? 512 : 1024, CAMO[name]) }, 0.5)) : M.panel;
  const build = (...fns) => { const g = new FS.surfaces.Mesher(); for (const f of fns) f(g); return g.build(); };
  const shared = {};
  const once = (k, make) => shared[k] || (shared[k] = build(make));
  // Block mode: everything with paint on it is turned into blocks; glass, flames, lamps and signs stay
  let brick = 0.45; const solidMat = m => m === M.panel || m === M.parts || m === M.cabin || !!(m.map && 'livery' in m.userData) || !!m.userData.livery;
  function add(to, geo, mat, o) {
    if (FS.block && solidMat(mat) && !mat.transparent && !(o && o.smooth)) geo = FS.surfaces.blocky(geo, brick);
    const m = new THREE.Mesh(geo, mat); o = o || {};
    if (o.at) m.position.fromArray(o.at);
    m.castShadow = o.cast !== false; m.receiveShadow = true;
    if (o.order) m.renderOrder = o.order;
    to.add(m);
    return m;
  }
  function node(to, at) { const n = new THREE.Group(); n.position.fromArray(at); to.add(n); return n; }

  // ---------- one plane ----------
  // Extra rings between the ones in the table, on a curve that never overshoots them, so bodies are round and not faceted
  function smooth(st, k) {
    const n = st.length, out = [], m = st.map((_, i) => st[0].map((_, q) => {
      if (i === 0 || i === n - 1) return 0;
      const a = (st[i][q] - st[i - 1][q]) / (st[i][0] - st[i - 1][0]), b = (st[i + 1][q] - st[i][q]) / (st[i + 1][0] - st[i][0]);
      return a * b <= 0 ? 0 : 2 * a * b / (a + b);
    }));
    for (const [i, j] of [[0, 1], [n - 1, n - 2]]) m[i] = m[i].map((_, q) => 1.5 * (st[j][q] - st[i][q]) / (st[j][0] - st[i][0]) - 0.5 * m[j][q]);
    for (let i = 0; i < n - 1; i++) for (let s = 0; s < k; s++) {
      const t = s / k, h = st[i + 1][0] - st[i][0], a = (1 + 2 * t) * (1 - t) * (1 - t), b = t * (1 - t) * (1 - t), c = t * t * (3 - 2 * t), e = t * t * (t - 1);
      out.push(st[i].map((v, q) => q ? a * v + b * h * m[i][q] + c * st[i + 1][q] + e * h * m[i + 1][q] : mix(v, st[i + 1][0], t)));
    }
    out.push(st[n - 1]);
    return out;
  }
  const fine = d => d.fine || (d.fine = smooth(d.body, d.skin === 'liner' ? 4 : 3));
  // Ring at any z, and the point of the skin at a given height there (side = -1 left, 1 right), lifted off a little
  function stationAt(st, z) { let i = 0; while (i < st.length - 2 && st[i + 1][0] < z) i++; const a = st[i], b = st[i + 1], k = clamp((z - a[0]) / (b[0] - a[0]), 0, 1); return a.map((v, q) => mix(v, b[q], k)); }
  function onSkin(st, z, y, side, lift) {
    const [, w, bot, top, e] = stationAt(st, z), my = (top + bot) / 2, h = (top - bot) / 2, t = clamp((y - my) / h, -1, 1);
    const x = w * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t), e)), 1 / e), nx = Math.pow(x / w, e - 1) / w, ny = Math.sign(t) * Math.pow(Math.abs(t), e - 1) / h, l = Math.hypot(nx, ny) || 1;
    return [side * (x + nx / l * lift), my + t * h + ny / l * lift, z];
  }

  // Body rings, with two more where the cockpit opening starts and ends
  function rings(d) {
    if (!d.canopy) return fine(d);
    const out = fine(d).slice();
    for (const z of [d.eye[2] - 0.96, d.eye[2] + 0.75]) { const i = out.findIndex(s => s[0] > z), a = out[i - 1], b = out[i], k = (z - a[0]) / (b[0] - a[0]); out.splice(i, 0, a.map((v, q) => mix(v, b[q], k))); }
    return out;
  }
  // The skin over the cockpit is a mesh of its own (part = true), so that it can be left out when you sit inside
  function skinOf(g, d, C, part) {
    const n = d.skin === 'liner' ? 48 : 36, b = extent(d), c = d.canopy, cz0 = c ? c[1][0] - 0.1 : 0, cz1 = c ? c[c.length - 2][0] : 0;
    const deck = p => c && p[2] > cz0 && p[2] < cz1 && Math.abs(p[0]) < 0.46 && p[1] > 0.3;
    const uvS = p => [clamp((p[2] - b.z0) / (b.z1 - b.z0), 0, 1), 0.02 + 0.92 * (p[1] - b.y0) / (b.y1 - b.y0)];
    const st = rings(d), R = st.map(s => ring(s, n));
    const hole = (i, j) => c && st[i][0] > d.eye[2] - 0.97 && st[i + 1][0] < d.eye[2] + 0.76 && Math.abs(R[i][j][0]) < 0.47 && Math.abs(R[i][(j + 1) % n][0]) < 0.47 && R[i][j][1] > (st[i][2] + st[i][3]) / 2;
    g.loft(R, { capA: !part, capB: !part, pick: (i, j) => !!hole(i, j) === !!part, uv: d.skin ? uvS : uvTop, col: p => deck(p) ? C.dark : d.skin ? C.white : p[2] < d.radome ? C.nose : p[1] > 0.12 ? C.top : C.low });
  }
  function shell(g, d, C) {
    skinOf(g, d, C, false);
    const uv = d.skin ? uvPlain : uvTop, two = p => p[1] >= -0.02 ? C.top : C.low;
    for (const u of d.ducts || []) for (const s of u.x ? [-1, 1] : [1]) {
      g.loft(smooth(u.st, 3).map(q => ring(q, 28, s * u.x)), { capA: !d.mouth, capB: true, uv, col: d.skin === 'light' ? () => C.top : d.skin ? () => C.low : p => p[1] > 0.12 ? C.top : C.low });
      if (d.mouth) {
        const q = u.st[0], my = (q[2] + q[3]) / 2, h = (q[3] - q[2]) / 2 * d.mouth;
        const lip = (z, k) => ring([q[0] + z, q[1] * k, my - h * k / d.mouth, my + h * k / d.mouth, q[4]], 28, s * u.x);
        g.loft([lip(-0.012, 1), lip(-0.03, 0.965), lip(-0.012, 0.93)], { uv, col: () => C.nose });
        g.loft([lip(-0.01, 0.945), lip(0.0, 0.94)], { capA: true, uv, col: () => C.black });
      }
    }
    const W = d.wing, sec = span(W);
    for (const s of [-1, 1]) {
      const make = flat(s, O), o = { uv, col: d.skin ? () => C.wing : two };
      for (const f of d.flats) sheet(g, f, 0, 1, make, o);
      let x = W.a[0];
      for (const [a, e] of W.cuts) {
        if (a > x) sheet(g, stops(W, x, a).map(sec), 0, 1, make, o);
        sheet(g, stops(W, a, e).map(sec), 0, W.hinge - 0.004, make, o); x = e;
      }
      sheet(g, stops(W, x, W.b[0]).map(sec), 0, 1, make, o);
      if (d.rails) g.color('#4A5054').rod([s * d.rails, 0, 0.9], [s * d.rails, 0, 3.2], 0.05, 0.05, 8, { uv });
      for (const r of d.racks || []) if (r[1] < -0.2 && r[0] > 1.8) g.color('#7D868B').box(s * r[0] - 0.04, r[1] + 0.05, r[2] - 0.8, s * r[0] + 0.04, sec(r[0])[1], r[2] + 0.8);
      if (d.skin === 'liner' && !d.plainTips) sheet(g, [[W.b[0], W.b[1], W.b[2] + 0.4, W.b[3], W.b[4]], [W.b[0] + 0.35, W.b[1] + W.b[0] * 0.1, W.b[2] + 1.7, W.b[3] + 0.6, 0.08]], 0, 1, make, { uv, col: () => C.mark });
    }
    for (const F of d.fins) for (const s of sides(F)) {
      const f = finSec(F), put = upright(F, s, O), paint = d.skin ? C.fin : F.cant > 90 ? C.low : C.top, o = { uv, col: () => paint }, r = F.rud;
      if (!r) { sheet(g, [F.a[0], F.b[0]].map(f), 0, 1, put, o); continue; }
      sheet(g, [F.a[0], r[0]].map(f), 0, 1, put, o); sheet(g, [r[0], r[1]].map(f), 0, r[2] - 0.006, put, o); sheet(g, [r[1], F.b[0]].map(f), 0, 1, put, { uv, col: () => C.mark });
    }
  }
  function trimmings(g, d) {                                                  // nozzles, engine pods, legs of the pods
    const r = (x, y, z, k) => ring([z, k, y - k, y + k, 2], 24, x);
    const lin = FS.surfaces.lin, hot = lin('#5A4E45'), cool = lin('#2E3133'), pale = lin('#6E6963'), soot = lin('#15110F');
    for (const [x, y, z, k] of d.jets || []) {
      const ang = p => Math.atan2(p[1] - y, p[0] - x) / Math.PI * 16 + 32, R = (zz, kk) => { const a = []; for (let i = 0; i < 64; i++) { const t = i / 64 * Math.PI * 2, q = kk * (i % 4 === 0 ? 0.972 : 1); a.push([x + Math.cos(t) * q, y + Math.sin(t) * q, zz]); } return a; };
      g.loft([R(z - 0.05, k * 1.02), R(z + 0.12, k * 1.02), R(z + 0.14, k * 0.97), R(z + 0.5, k * 0.92), R(z + 0.82, k * 0.76)], { col: p => p[2] < z + 0.13 ? pale : Math.floor(ang(p) + 0.5) % 2 ? cool : hot });      // petals
      g.loft([R(z + 0.82, k * 0.755), R(z + 0.6, k * 0.68), R(z + 0.1, k * 0.74), R(z + 0.05, k * 0.74)], { inside: true, capB: false, col: () => soot });
      g.color('#1A1513').loft([r(x, y, z + 0.11, k * 0.75), r(x, y, z + 0.1, k * 0.75)], { capA: false, capB: false });
      const m = new THREE.Matrix4().makeTranslation(x, y, z + 0.12); g.at(m).color('#241C18').disc(0, 0, 0, k * 0.75, 28).color('#4B3A30').disc(0, 0, 0.01, k * 0.3, 20).at(null);
    }
    for (const [px, y, z, len, k, tail] of d.pods || []) for (const s of [-1, 1]) {
      const x = s * px, sec = span(d.wing)(px);
      g.color(d.airline === 9 ? d.colors[0] : '#DDE0E0').loft([r(x, y, z + 0.5, k * 0.8), r(x, y, z + 0.08, k * 0.86), r(x, y, z, k * 0.93), r(x, y, z + 0.12, k * 0.99), r(x, y, z + len * 0.35, k), r(x, y, z + len * 0.75, k * 0.86), r(x, y, z + len * 0.78, k * 0.78)]);
      g.color('#101315').loft([r(x, y, z + 0.6, k * 0.82), r(x, y, z + 0.64, k * 0.82)], { capA: true });
      g.color(d.airline === 9 ? d.colors[0] : '#C9CDCE').loft([r(x, y, z + 0.1, k * 0.915), r(x, y, z - 0.02, k * 0.955), r(x, y, z + 0.1, k * 1.0)]);            // bright lip
      g.color('#8C9294').box(x + s * k * 0.55, y + k * 0.72, z + len * 0.2, x + s * k * 0.58, y + k * 0.98, z + len * 0.45);     // strake
      g.color('#6A6E70').loft([r(x, y, z + len * 0.7, k * 0.72), r(x, y, z + len, k * 0.45), r(x, y, z + len * 1.18, k * 0.12)], { capA: true, capB: true });
      if (tail) { sheet(g.color(d.airline === 9 ? d.colors[0] : '#DDE0E0'), [[px - k * 0.8, y, z + len * 0.3, z + len * 1.0, 0.22], [stationAt(fine(d), z + len * 0.6)[1] * 0.6, y - k * 0.15, z + len * 0.2, z + len * 0.95, 0.26]], 0, 1, (a, b, h, zz) => [s * a, b + h, zz]); continue; }
      sheet(g.color(d.airline === 9 ? d.colors[0] : '#DDE0E0'), [[y + k * 0.8, 0, z + len * 0.25, z + len * 1.15, 0.3], [sec[1] - 0.05, 0, sec[2] + 0.3, sec[2] + (sec[3] - sec[2]) * 0.6, 0.3]], 0, 1, (a, b, h, zz) => [x + h, a, zz]);
    }
  }
  // ---------- details on the outside ----------
  // Dark window panes round the nose. band = [low edge, high edge, z where the side windows end]
  function windshield(g, d) {
    const st = fine(d), [y0, y1, zEnd] = d.glassBand, cuts = [[0.03, 0.34], [0.375, 0.66], [0.695, 0.97]];
    const frontZ = y => { let lo = st[0][0], hi = zEnd; for (let i = 0; i < 26; i++) { const m = (lo + hi) / 2; if (stationAt(st, m)[3] < y + 0.004) lo = m; else hi = m; } return hi; };
    const at = (u, y, s, lift) => { const z0 = frontZ(y); return onSkin(st, mix(z0, zEnd, u * u * 0.55 + u * 0.45), y, s, lift); };
    for (const s of [-1, 1]) for (const [a, b] of cuts) for (const [lift, grow, col] of [[0.008, 0.02, '#6F7679'], [0.016, 0, '#11171B']]) {
      g.color(col);
      const N = 6, U = i => mix(a - grow, b + grow, i / N), lo = y0 - grow * 1.2, hi = y1 + grow * 1.2;
      for (let i = 0; i < N; i++) for (let j = 0; j < 4; j++) { const a0 = mix(lo, hi, j / 4), a1 = mix(lo, hi, (j + 1) / 4), p = [at(U(i), a0, s, lift), at(U(i + 1), a0, s, lift), at(U(i + 1), a1, s, lift), at(U(i), a1, s, lift)]; for (const t of [[0, 1, 2], [0, 2, 3]]) g.poly((s > 0 ? [t[1], t[0], t[2]] : t).map(k => p[k])); }
    }
  }
  function extras(g, d, name) {
    const W = d.wing, sec = span(W), st = fine(d), ez = d.eye[2];
    const blade = (x, y, z, h, l, up) => { const t = up ? 1 : -1; g.loft([[0, 1], [0.6, 0.8], [1, 0.45]].map(([k, w]) => { const zz = z + k * l * 0.5; return [[x, y + t * k * h, zz], [x + 0.012 * l * 4 * w, y + t * k * h, zz + l * w * 0.5], [x, y + t * k * h, zz + l * w], [x - 0.012 * l * 4 * w, y + t * k * h, zz + l * w * 0.5]]; }), { capA: true, capB: true }); };
    if (d.glassBand) windshield(g, d);
    if (d.cone) { const [z, r] = d.cone; g.color('#4F6B54').rod([0, 0, z - r * 1.5], [0, 0, z + 0.5], 0.01, r * 0.62, 20); g.color('#0C0D0E').loft([ring([z + 0.02, r * 0.93, -r * 0.93, r * 0.93, 2], 24), ring([z + 0.04, r * 0.93, -r * 0.93, r * 0.93, 2], 24)], { capA: true }); }
    // fuel tanks under wing or body: [x, y, middle z, length, radius]
    for (const [tx, ty, tz, tl, tr] of d.tanks || []) for (const s of tx ? [-1, 1] : [1]) {
      const rows = [[0, 0.02], [0.06, 0.45], [0.16, 0.82], [0.32, 1], [0.62, 1], [0.82, 0.72], [0.94, 0.32], [1, 0.05]].map(([q, w]) => ring([tz + (q - 0.45) * tl, w * tr, ty - w * tr, ty + w * tr, 2], 18, s * tx));
      g.color(d.look ? d.look[1] : '#B4B9BB').loft(rows, { capA: true, capB: true }); for (const a of [0, 90, 180, 270]) { const c = Math.cos((a + 45) * RAD), n = Math.sin((a + 45) * RAD); g.rod([s * tx + c * tr * 0.5, ty + n * tr * 0.5, tz + tl * 0.36], [s * tx + c * tr * 1.5, ty + n * tr * 1.5, tz + tl * 0.5], 0.05, 0.02, 4); }
      const up = tx ? sec(tx)[1] : stationAt(st, tz)[2]; g.color('#7D868B').box(s * tx - 0.05, ty + tr * 0.7, tz - tl * 0.18, s * tx + 0.05, Math.max(up, ty + tr * 0.8), tz + tl * 0.2);
    }
    for (const [x, y, z, l, rr] of d.guns || []) for (const s of x ? [-1, 1] : [1]) g.color('#2A2D2F').rod([s * x, y, z - l], [s * x, y, z + 0.2], rr, rr * 1.25, 9);
    // exhaust stubs along the engine: [z of the first, how many, step, height]
    if (d.stacks) { const [z, n, step, y] = d.stacks; for (const s of [-1, 1]) for (let i = 0; i < n; i++) { const p = onSkin(st, z + i * step, y, s, -0.03), q = onSkin(st, z + i * step + step * 0.55, y - 0.03, s, 0.09); g.color('#4B3F36').rod(p, q, step * 0.2, step * 0.24, 7); } }
    if (d.scoops) for (const [x, st2] of d.scoops) for (const s of x ? [-1, 1] : [1]) { g.color(d.colors ? d.colors[1] : '#8E9498').loft(smooth(st2, 3).map(q => ring(q, 20, s * x)), { capB: true }); const q = st2[0], my = (q[2] + q[3]) / 2, h = (q[3] - q[2]) / 2 * 0.88; g.color('#0C0D0E').loft([ring([q[0] + 0.02, q[1] * 0.9, my - h, my + h, q[4]], 20, s * x), ring([q[0] + 0.05, q[1] * 0.9, my - h, my + h, q[4]], 20, s * x)], { capA: true }); }
    if (d.struts) { const [[bx, by, bz], x] = d.struts, q = sec(x); for (const s of [-1, 1]) g.color('#D9D7D0').rod([s * bx, by, bz], [s * x, q[1] - q[4] * 0.4, mix(q[2], q[3], 0.35)], 0.08, 0.08, 10, { long: [0, 0, 1], flat: 0.36 }); }
    if (d.jets) {
      const n = d.body[0], tip = [0, (n[2] + n[3]) / 2];
      g.color('#C5C9CA').rod([0, tip[1], n[0] - 0.75], [0, tip[1], n[0] + 0.05], 0.008, 0.022, 8);                                       // air data probe
      // canopy frame and the head-up display behind it
      if (d.canopy) g.color('#1A1C1E').box(-0.12, d.eye[1] - 0.24, ez - 0.95, 0.12, d.eye[1] - 0.12, ez - 0.78);
      for (const [z, u] of [[ez + 1.9, true], [1.5, false], [ez + 0.4, false]]) { const q = stationAt(st, z); g.color('#59626A'); blade(0, u ? q[3] - 0.02 : (!d.ducts[0] || d.ducts[0].x || z > 3 ? q[2] : Math.min(q[2], stationAt(d.ducts[0].st, clamp(z, d.ducts[0].st[0][0], 2))[2])) + 0.02, z, 0.2, 0.34, u); }
      // static wicks, pylons, fuel tank and coloured bands of the missiles are on the racks
      g.color('#1B1D1E'); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const q = sec(mix(W.b[0] * 0.72, W.b[0] * 0.97, i / 3)); g.rod([s * q[0], q[1], q[3] - 0.02], [s * q[0], q[1], q[3] + 0.16], 0.006, 0.003, 4); }
      // glowing-paint strips, black walkway edges
      g.color('#A9B28A'); for (const s of [-1, 1]) { const y = 0.14; for (let i = 0; i < 5; i++) { const z0 = ez - 1.9 + i * 0.2, a = onSkin(st, z0, y, s, 0.006), b = onSkin(st, z0 + 0.2, y, s, 0.006), a2 = onSkin(st, z0, y - 0.07, s, 0.006), b2 = onSkin(st, z0 + 0.2, y - 0.07, s, 0.006); g.poly(s > 0 ? [b2, a2, a, b] : [a2, b2, b, a]); } }
    }
    if (d.skin === 'liner') {
      const big = d.body[d.body.length - 1][0] - d.body[0][0] > 55, top = stationAt(st, 0)[3], z0 = d.body[0][0], len = d.body[d.body.length - 1][0] - z0;
      g.color('#D9DCDC'); for (const z of [z0 + len * 0.23, z0 + len * 0.39, z0 + len * 0.63]) blade(0, stationAt(st, z)[3] - 0.02, z, 0.38, 0.6, true); blade(0, stationAt(st, -6)[2] + 0.02, -6, 0.35, 0.55, false);
      g.ball([0, top + 0.02, 1.5], 0.42, 0.24, 1.6, 16, 8);                                                                              // satellite dome
      g.color('#B4BABD');                                                                                                                // fairings over the flap tracks
      if (!d.delta) for (const s of [-1, 1]) for (const k of big ? [0.2, 0.34, 0.5, 0.62] : [0.27, 0.45, 0.6]) { const q = sec(mix(W.a[0], W.b[0], k)), l = (q[3] - q[2]) * 0.36; g.ball([s * q[0], q[1] - q[4] * 0.42, q[3] - l * 0.35], l * 0.075, l * 0.11, l, 10, 10); }
      g.color('#1B1D1E'); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const q = sec(mix(W.b[0] * 0.7, W.b[0] * 0.98, i / 5)); g.rod([s * q[0], q[1], q[3]], [s * q[0], q[1], q[3] + 0.35], 0.012, 0.005, 4); }
      const e = d.body[d.body.length - 1]; g.color('#3A3D3F').rod([0, (e[2] + e[3]) / 2, e[0] - 0.1], [0, (e[2] + e[3]) / 2, e[0] + 0.12], e[1] * 0.8, e[1] * 0.7, 14);                       // tail turbine
    }
    if (d.skin === 'light') {
      const up = stationAt(st, 1.9); g.color('#2A2C2E'); blade(0, up[3] - 0.02, d.canopy ? 2.1 : 1.6, 0.26, 0.2, true);
      g.color('#3B3A38'); for (const [px, , pz] of d.props) for (const s of px ? [1] : [-1, 1]) g.rod([px + s * 0.16, -0.4, pz + 0.75], [px + s * 0.18, -0.62, pz + 1.05], 0.032, 0.032, 10);                         // exhaust
      g.color('#0C0D0E'); for (const [px, py, pz] of d.props) { const m = new THREE.Matrix4(), v = new THREE.Vector3(); for (const s of [-1, 1]) { m.makeRotationY(Math.PI).scale(v.set(0.085, 0.07, 1)).setPosition(px + s * 0.19, py + 0.02, pz + 0.035); g.at(m).disc(0, 0, 0, 1, 16).at(null); } }          // cooling inlets
    }
  }
  function canopyFrame(g, d) {
    const c = d.canopy, fr = q => ring(q, 28).filter(p => p[1] > q[2] + (q[3] - q[2]) * 0.25).map(p => [p[0] * 1.012, p[1] + 0.004, p[2]]);
    const arc = (q, rad) => { const a = fr(q).sort((u, v) => u[0] - v[0]); for (let i = 0; i < a.length - 1; i++) g.rod(a[i], a[i + 1], rad, rad, 5); };
    g.color(d.jets ? '#4A5155' : '#D9D7D0'); arc(stationAt(c, d.eye[2] + 0.62), 0.03); arc(stationAt(c, c[1][0] + 0.02), 0.02);
    for (const z of d.bars || []) arc(stationAt(c, d.eye[2] + z), 0.014);          // framed canopies of old planes
  }
  // Air brakes: panels that rise out of the skin. Airliners have them on the wing (also used to roll), fighters on the back.
  // Lowest skin at x, z: body, intakes and wing. Doors are cut to this shape.
  function under(d, x, z) {
    if (d.low) return d.low(x, z);
    const low = (st, x0) => { if (z < st[0][0] || z > st[st.length - 1][0]) return 9; const [, w, b, t, e] = stationAt(st, z), u = Math.abs(x - x0) / w; return u >= 1 ? 9 : (b + t) / 2 - (t - b) / 2 * Math.pow(1 - Math.pow(u, e), 1 / e); };
    let y = low(fine(d), 0); const ax = Math.abs(x), W = d.wing;
    for (const u of d.ducts || []) y = Math.min(y, low(u.st, u.x ? Math.sign(x || 1) * u.x : 0));
    if (ax > W.a[0] && ax < W.b[0]) { const q = span(W)(ax), f = (z - q[2]) / (q[3] - q[2]); if (f > 0.02 && f < 0.98) y = Math.min(y, q[1] - q[4] / 2 * thick(f)); }
    return y;
  }
  // A pair of doors over a hole in the belly: x0..x1 across, z0..z1 along. Shut they lie on the skin, open they hang down.
  function doors(P, d, x0, x1, z0, z1, paint) {
    const n = 7, xm = (x0 + x1) / 2, zs = Array.from({ length: n }, (_, i) => mix(z0, z1, i / (n - 1))), out = { hole: null, leaves: [] };
    const strip = (g, a, b, drop, o) => {                                           // seen from below, and from inside when open
      const m = 4, pt = (i, z) => { const x = mix(a, b, i / m), y = under(d, x, z); return y > 5 ? null : [x - o[0], y - drop - o[1], z - o[2]]; };
      for (let j = 0; j < n - 1; j++) for (let i = 0; i < m; i++) {
        const q = [pt(i, zs[j]), pt(i + 1, zs[j]), pt(i + 1, zs[j + 1]), pt(i, zs[j + 1])]; if (q.some(v => !v)) continue;
        for (const t of [[0, 1, 2], [0, 2, 3]]) { const c = t.map(k => q[k]); g.k = o[3]; g.poly(c); g.k = o[4]; g.poly(c.slice().reverse()); }
      }
    };
    const lin = FS.surfaces.lin, black = lin('#0B0D0E'), white = lin('#D9DBD6');
    out.hole = add(P.group, build(g => strip(g, x0, x1, 0.006, [0, 0, 0, black, black])), M.parts, { cast: false }); out.hole.visible = false;
    for (const s of [-1, 1]) {
      const e = s < 0 ? x0 : x1, y = under(d, mix(e, xm, 0.02), (z0 + z1) / 2), at = [e, y > 5 ? under(d, xm, (z0 + z1) / 2) : y, 0];
      const m = add(P.group, build(g => strip(g, Math.min(e, xm), Math.max(e, xm), 0.012, [at[0], at[1], 0, paint, white])), M.parts, { at, cast: false });
      if (P.real) {                                                                  // the outside keeps the paint of the plane
        const spots = []; for (const z of zs) for (let i = 0; i <= 4; i++) spots.push([mix(Math.min(e, xm), Math.max(e, xm), i / 4), z]);
        m.add(new THREE.Mesh(skinSheet(P, spots, 4, false, [at[0], at[1], 0], 0.016), M['real' + P.name]));
      }
      out.leaves.push({ m, s });
    }
    return out;
  }
  // A sheet of the plane's own skin, seen from outside: grid of [x, z] places, n + 1 wide; top or bottom side
  function skinSheet(P, spots, n, top, at, lift) {
    const pr = P.d.model.probe, pos = [], uv = [], col = [], ix = [], ok = [];
    for (const [x, z] of spots) { const q = pr(x, z); ok.push(!!q); const y = q ? (top ? q[1] + lift : q[0] - lift) : 0, k = q ? pr.paint(top ? q[3] : q[2]) : [0, 0, 1, 1, 1]; pos.push(x - at[0], y - at[1], z - at[2]); uv.push(k[0], k[1]); col.push(k[2], k[3], k[4]); }
    for (let i = 0; i + n + 2 < spots.length + 1; i++) { if (i % (n + 1) === n) continue; const a = i, b = i + 1, c = i + n + 2, d = i + n + 1; if (!ok[a] || !ok[b] || !ok[c] || !ok[d]) continue; const right = spots[b][0] > spots[a][0] === top; ix.push(...(right ? [a, c, b, a, d, c] : [a, b, c, a, c, d])); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
  }
  function swing(b, k) {                                                            // 0 shut, 1 open
    if (b.k === k) return; b.k = k; b.hole.visible = k > 0.01;
    for (const { m, s } of b.leaves) { m.rotation.z = s * k * 1.62; m.visible = k > 0.004; }
  }

  function brakePanels(P, d, C) {
    if (P.real) return realBrakes(P, d);
    const G = P.group, out = [], mat = M.parts;
    if (d.skin === 'liner') {
      const sec = span(d.wing);
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
        const x0 = mix(d.wing.a[0], d.wing.b[0], 0.2 + i * 0.12), x1 = mix(d.wing.a[0], d.wing.b[0], 0.2 + i * 0.12 + 0.108), A = sec(x0), B = sec(x1), f0 = 0.6, f1 = 0.755;
        const p = (q, f) => [s * q[0], q[1] + q[4] / 2 * thick(f) + 0.012, mix(q[2], q[3], f)], a = p(A, f0), b = p(B, f0), c = p(B, f1), e = p(A, f1), o = v => [v[0] - a[0], v[1] - a[1], v[2] - a[2]];
        const m = add(G, build(g => { g.color('#C3C8CA'); const q = [o(a), o(b), o(c), o(e)], up = s > 0 ? [q[3], q[2], q[1], q[0]] : q; g.poly(up); g.color('#A33A2C').poly(up.slice().reverse()); }), mat, { at: a, cast: false });
        out.push({ m, axis: new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).multiplyScalar(s).normalize(), s, most: 52 });
      }
    } else if (d.jets) {
      const z = d.eye[2] + 4.6, y = stationAt(fine(d), z)[3] + 0.01, w = 0.5, l = 2.1;
      const m = add(G, build(g => { g.color('#' + C).poly([[-w, 0, l], [w, 0, l], [w, 0, 0], [-w, 0, 0]]); g.color('#9A9F9C').poly([[-w, -0.01, 0], [w, -0.01, 0], [w, -0.01, l], [-w, -0.01, l]]).color('#C9CCCC').rod([0, -0.02, l * 0.55], [0, -0.75, l * 0.35], 0.03, 0.03, 6); }), mat, { at: [0, y, z], cast: false });
      out.push({ m, axis: new THREE.Vector3(1, 0, 0), s: 0, most: 55 });
      // and one on each side of the tail, hinged in front
      const zb = Math.min(...d.jets.map(j => j[2])) - 2.3, L = 1.25;
      for (const s of [-1, 1]) {
        const st = stationAt(fine(d), zb), y0 = mix(st[2], st[3], 0.22), y1 = mix(st[2], st[3], 0.62), pt = (z, y) => onSkin(fine(d), z, y, s, 0.012), at = pt(zb, (y0 + y1) / 2);
        const panel = add(G, build(g => {
          for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
            const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => pt(zb + L * a / 3, mix(y0, y1, b / 3)).map((v, k) => v - at[k])), f = s > 0 ? q.slice().reverse() : q;
            for (const t of [[0, 1, 2], [0, 2, 3]]) { const c = t.map(k => f[k]); g.color('#' + C).poly(c).color('#9A9F9C').poly(c.slice().reverse()); }
          }
          g.color('#C9CCCC').rod([-s * 0.02, 0, L * 0.6], [-s * 0.55, 0, L * 0.35], 0.03, 0.03, 6);
        }), mat, { at, cast: false });
        out.push({ m: panel, axis: new THREE.Vector3(0, s, 0), s: 0, most: 50 });
      }
    }
    return out;
  }
  function fanShape(k) {                                                       // turning fan of an airliner engine
    return g => {
      const a = g.k, n = 22, lin = FS.surfaces.lin, lead = lin('#8E979B'), dark = lin('#3B4145');
      for (let i = 0; i < n; i++) { const t = i / n * Math.PI * 2, u = (i + 0.72) / n * Math.PI * 2, r0 = k * 0.24, r1 = k * 0.81; g.k = i % 2 ? lead : dark; g.poly([[Math.cos(t) * r0, Math.sin(t) * r0, 0.02], [Math.cos(t) * r1, Math.sin(t) * r1, 0.02], [Math.cos(u) * r1, Math.sin(u) * r1, 0.1], [Math.cos(u) * r0, Math.sin(u) * r0, 0.1]].reverse()); }
      g.k = a; g.color('#2A2E31').rod([0, 0, -0.32], [0, 0, 0.08], k * 0.03, k * 0.26, 18);
      g.color('#F0F0EC'); for (let i = 0; i < 9; i++) { const t = i * 0.42, q = i / 9, z = -0.3 + q * 0.34, rr = k * (0.035 + 0.225 * (q + 0.02)) + 0.012; g.ball([Math.cos(t) * rr, Math.sin(t) * rr, z], 0.02 + 0.02 * q, 0.02 + 0.02 * q, 0.02, 6, 4); }     // white spiral
    };
  }

  // ---------- markings: one picture, cut into fields, laid on the skin. Text reads the right way round on both sides ----------
  const REG = i => 'N' + (100 + FS.C.hash2i(i, 5, 77) % 900) + 'FS', names = () => markNames || (markNames = Object.keys(D).filter(k => !D[k].own).concat('prop', OWN)), MH = 1024;
  // Planes from the builder come and go, the picture is drawn once: they share three marks, a registration and a tail code in dark or light
  const OWN = ['own', 'ownwar', 'owndark'];
  let markNames = null;
  function markSheet() {
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = MH; const g = cv.getContext('2d');
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const font = z => `700 ${z}px Bahnschrift, "Arial Narrow", Arial, sans-serif`;
    // field 0: round badge, 1: badge in grey
    [['#1F4E79', '#F2EFE6', '#E39A35'], ['#444C51', '#8E989D', '#444C51']].forEach((c, i) => { const x = 64 + i * 128; [[58, c[0]], [44, c[1]], [24, c[2]]].forEach(([q, f]) => { g.fillStyle = f; g.beginPath(); g.arc(x, 64, q, 0, 7); g.fill(); }); });
    // 2: warning triangle, 3: rescue arrow
    g.fillStyle = '#B83A2C'; g.beginPath(); g.moveTo(320, 12); g.lineTo(376, 112); g.lineTo(264, 112); g.fill(); g.fillStyle = '#F2EFE6'; g.font = font(20); g.fillText('DANGER', 320, 84); g.fillText('JET', 320, 104);
    g.fillStyle = '#D9B02E'; g.beginPath(); g.moveTo(392, 40); g.lineTo(460, 40); g.lineTo(460, 18); g.lineTo(506, 64); g.lineTo(460, 110); g.lineTo(460, 88); g.lineTo(392, 88); g.fill(); g.fillStyle = '#17191A'; g.font = font(24); g.fillText('RESCUE', 436, 65);
    // rows of text: airline names, registrations, tail codes
    const line = (s, x, y, w, h, col) => { g.fillStyle = col; g.font = font(h); g.fillText(s, x + w / 2, y + h * 0.56, w - 8); };
    line('JUNIPER AIR', 0, 128, 512, 84, '#24525B'); line('SAFFRON WORLD', 512, 128, 512, 84, '#8B2F2A');
    names().forEach((n, i) => { const x = (i % 4) * 256, y = 224 + Math.floor(i / 4) * 64, war = D[n] ? !D[n].skin : n === 'ownwar' || n === 'owndark', L = 'ABCDEFGHJKLMNPRSTUVW', q = FS.C.hash2i(i, 9, 78) >>> 0, dark = n === 'owndark' || D[n] && D[n].look && parseInt(D[n].look[0].slice(1, 3), 16) < 70; line(war ? `${L[q % 20]}${L[(q >>> 6) % 20]} ${String(q % 997).padStart(3, '0')}` : REG(i), x, y, 256, 60, dark ? '#8E979B' : war ? '#33393D' : '#1F2A33'); });
    g.fillStyle = 'rgba(40,44,47,.9)'; g.font = font(26); g.fillText('NO STEP', 600, 64); g.fillText('NO STEP', 760, 64);
    return tex(cv, true);
  }
  const FIELD = { badge: [0, 0, 128, 128], dim: [128, 0, 128, 128], danger: [256, 0, 128, 128], rescue: [384, 0, 128, 128], step: [540, 44, 120, 40], line0: [0, 128, 512, 92], line1: [512, 128, 512, 92] };
  const codeOf = name => { const d = D[name], i = names().indexOf(d && d.own ? OWN[!d.skin ? parseInt(d.look[0].slice(1, 3), 16) < 70 ? 2 : 1 : 0] : name); return [(i % 4) * 256, 224 + Math.floor(i / 4) * 64, 256, 62]; };
  function stick(g, f, nu, at, flip) {                                          // at(u, v): u 0..1 left to right for the reader, v 0..1 up
    const U = u => (f[0] + f[2] * u) / 1024, V = v => 1 - (f[1] + f[3] * (1 - v)) / MH;
    for (let i = 0; i < nu; i++) for (let j = 0; j < 2; j++) {
      const c = [[i / nu, j / 2], [(i + 1) / nu, j / 2], [(i + 1) / nu, (j + 1) / 2], [i / nu, (j + 1) / 2]], p = c.map(q => at(q[0], q[1])), uv = c.map(q => [U(q[0]), V(q[1])]);
      g.poly(flip ? p.slice().reverse() : p, 0, 0, 0, q => { const k = p.findIndex(o => o === q); return uv[k]; });
    }
  }
  // On the side of a body: middle z, height y, length, height
  function sideMark(g, st, f, z, y, l, h) { for (const s of [-1, 1]) stick(g, f, 8, (u, v) => onSkin(st, z + s * (0.5 - u) * l, y + (v - 0.5) * h, s, 0.012)); }
  function marks(g, d, name) {
    const st = fine(d), W = d.wing, sec = span(W), ez = d.eye[2], F = d.fins[0], fs = finSec(F);
    // on top of a wing, read from behind
    const onWing = (f, x, k, l, w, s) => stick(g, f, 2, (u, v) => { const xx = s * x + (u - 0.5) * l, q = sec(Math.abs(xx)), z = mix(q[2], q[3], k) + (0.5 - v) * w, t = clamp((z - q[2]) / (q[3] - q[2]), 0, 1); return [xx, q[1] + q[4] / 2 * thick(t) + 0.008, z]; });
    const onFin = (f, h, k, l, w) => { for (const s of sides(F)) for (const o of [-1, 1]) { const put = upright(F, s, O); stick(g, f, 2, (u, v) => { const hh = h + (v - 0.5) * w, q = fs(hh), z = mix(q[2], q[3], k) + o * (0.5 - u) * l, t = clamp((z - q[2]) / (q[3] - q[2]), 0, 1); return put(hh, 0, o * (q[4] / 2 * thick(t) + 0.008), z); }); } };
    const H = F.b[0];
    if (!d.skin) {
      onWing(FIELD.dim, W.b[0] * 0.62, 0.42, 0.95, 0.95, -1); onWing(FIELD.step, W.b[0] * 0.5, 0.72, 0.7, 0.23, 1); onWing(FIELD.step, W.b[0] * 0.5, 0.72, 0.7, 0.23, -1);
      onFin(codeOf(name), H * 0.55, 0.42, H * 0.36, H * 0.1);
      sideMark(g, st, FIELD.dim, ez + 1.6, 0.12, 0.52, 0.5); sideMark(g, st, FIELD.rescue, ez + 0.1, 0.2, 0.3, 0.2);
    } else if (d.skin === 'liner') {
      const e = extent(d), L = e.z1 - e.z0, R = Math.max(...d.body.map(q => q[1])), f = FIELD['line' + (d.airline || 0)];
      if (f) sideMark(g, st, f, e.z0 + 0.27 * L, 0.71 * R, 0.178 * L, 0.42 * R);
      sideMark(g, st, codeOf(name), e.z0 + 0.78 * L, 0.17 * R, 0.058 * L, 0.24 * R);
      onWing(codeOf(name), W.b[0] * 0.55, 0.45, W.b[0] * 0.27, W.b[0] * 0.06, -1); onFin(FIELD.badge, H * 0.52, 0.45, H * 0.4, H * 0.4);
    } else {
      const e = extent(d), z = mix(ez, e.z1, 0.53), q = stationAt(st, z), h = q[3] - q[2];
      sideMark(g, st, codeOf(name), z, q[2] + h * 0.56, h * 1.75, h * 0.38);
      onWing(codeOf(name), W.b[0] * 0.6, 0.45, W.b[0] * 0.4, W.b[0] * 0.1, -1); onFin(FIELD.badge, H * 0.55, 0.36, 0.36, 0.36);
    }
  }
  let markMat = null;
  const markings = () => markMat || (markMat = lit({ map: markSheet(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }, 0.45));

  // ---------- lights ----------
  let glowTex = null, bulbs = null;
  function glowOf() {
    if (!glowTex) {
      const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.15, 'rgba(255,255,255,.55)'); r.addColorStop(0.5, 'rgba(255,255,255,.1)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64);
      glowTex = new THREE.CanvasTexture(cv); bulbs = new THREE.SphereGeometry(1, 10, 7);
    }
    return glowTex;
  }
  // The flash of a gun: part of the plane, so it cannot lag behind or run ahead of it
  // Muzzle flash: tongues of burning gas along the barrel (three sheets that cross in it), a star of gas around the muzzle, and a soft glow. fire(size) gives it a new shape
  let blastGeo = null;
  function blastShape() {
    if (blastGeo) return blastGeo; const pos = [], uv = [], nor = [], ix = [], put = (p, n) => { const o = pos.length / 3; p.forEach(([x, y, z, u, v, k]) => { pos.push(x, y, z); uv.push(u, v, k); nor.push(...n); }); ix.push(o, o + 1, o + 2, o, o + 2, o + 3); };
    for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI, c = Math.cos(a) * 0.3, s = Math.sin(a) * 0.3; put([[-c, -s, 0.04, 0, -1, 0], [c, s, 0.04, 0, 1, 0], [c, s, -1, 1, 1, 0], [-c, -s, -1, 1, -1, 0]], [-Math.sin(a), Math.cos(a), 0]); }
    put([[-0.42, -0.42, -0.06, -1, -1, 1], [0.42, -0.42, -0.06, 1, -1, 1], [0.42, 0.42, -0.06, 1, 1, 1], [-0.42, 0.42, -0.06, -1, 1, 1]], [0, 0, 1]);
    const g = blastGeo = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aB', new THREE.Float32BufferAttribute(uv, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(ix); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, -0.5), 1); return g;
  }
  const BLAST = [`
attribute vec3 aB;
varying vec3 vB;
varying float vF;
void main() { vB = aB; vec4 p = modelViewMatrix * vec4(position, 1.0); vF = abs(dot(normalize(normalMatrix * normal), normalize(p.xyz))); gl_Position = projectionMatrix * p; }`, FNOISE + `
varying vec3 vB;
varying float vF;
uniform float uSeed, uLeft, uDim;
void main() {
  float heat, a;
  if (vB.z < 0.5) {                              // tongue: narrow at the barrel, swells, runs out in ragged tips
    float x = clamp(vB.x, 0.0, 1.0), n = fsN(vec3(x * 6.0 - uSeed * 3.0, vB.y * 2.2, uSeed * 7.0)), m = fsN(vec3(x * 15.0 + uSeed, vB.y * 6.0, uSeed * 3.0));
    float w = 0.1 + 1.55 * pow(x, 0.62) * pow(1.0 - x, 0.85) * (0.6 + 0.8 * fsN(vec3(x * 4.0, uSeed * 9.0, 1.0))), d = abs(vB.y) / max(w, 0.02) + (n - 0.5) * 0.75 + (m - 0.5) * 0.35;
    a = (1.0 - smoothstep(0.45, 1.0, d)) * (1.0 - smoothstep(0.55, 1.0, x + (n - 0.5) * 0.5)); heat = (1.0 - smoothstep(0.0, 0.62, d)) * (1.0 - smoothstep(0.1, 0.75, x)); a *= smoothstep(0.02, 0.35, vF);
  } else {                                       // star: jets through the slots of the flash hider
    float r = length(vB.xy), t = atan(vB.y, vB.x) + uSeed * 6.28, j = pow(abs(cos(t * 2.5)), 5.0) * (0.55 + 0.6 * fsN(vec3(cos(t) * 2.0, sin(t) * 2.0, uSeed * 5.0))), e = 0.24 + 0.72 * j;
    a = 1.0 - smoothstep(e * 0.25, e, r); heat = 1.0 - smoothstep(0.0, 0.42, r); a *= smoothstep(0.05, 0.6, vF);
  }
  vec3 c = mix(vec3(2.6, 0.62, 0.1), vec3(5.5, 2.9, 0.8), smoothstep(0.1, 0.55, heat)); c = mix(c, vec3(9.0, 7.6, 5.4), smoothstep(0.5, 1.0, heat));
  gl_FragColor = vec4(c * a * uLeft * uDim, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`];
  function flare(to) {
    const halo = haloOf(to), m = new THREE.Mesh(blastShape(), new THREE.ShaderMaterial({ uniforms: { uSeed: { value: 0 }, uLeft: { value: 1 }, uDim: { value: 1 } }, vertexShader: BLAST[0], fragmentShader: BLAST[1], transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, depthWrite: false, side: THREE.DoubleSide }));
    m.renderOrder = 7; m.visible = false; m.frustumCulled = false; m.userData.loose = halo.userData.loose = true; to.add(m); const U = m.material.uniforms;
    return { at(x, y, z) { m.position.set(x, y, z); halo.position.set(x, y, z - 0.15); },
      fire(big) { const k = 0.75 + Math.random() * 0.55; U.uSeed.value = Math.random() * 19; U.uDim.value = 0.55 + 0.45 * (FS.sky.night || 0); m.rotation.z = Math.random() * 6.28; m.scale.set((0.55 + 0.5 * big) * k, (0.55 + 0.5 * big) * k, (0.75 + 0.95 * big) * (0.7 + Math.random() * 0.6)); halo.material.rotation = Math.random() * 6.28; halo.scale.setScalar((0.5 + 0.65 * big) * k); m.visible = halo.visible = true; },
      left(t) { U.uLeft.value = 0.35 + 0.65 * t; halo.visible = m.visible = t > 0; } };
  }
  function haloOf(to) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowOf(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); s.material.color.setRGB(2.6, 1.5, 0.55); s.renderOrder = 7; s.visible = false; to.add(s);
    // Many guns sit inside the wing root or the nose: the glow is drawn a little nearer to the eye, so that the skin does not swallow it
    const v = new THREE.Vector3(), e = new THREE.Vector3(); s.onBeforeRender = (r, scene, cam) => { v.copy(s.position).applyMatrix4(to.matrixWorld); e.setFromMatrixPosition(cam.matrixWorld).sub(v); const d = e.length() || 1; v.addScaledVector(e, Math.min(1.5, d * 0.4) / d); s.matrixWorld.setPosition(v); };
    return s; }
  function lamp(to, hex, at, size) {                                            // a bulb and the glow around it
    glowOf();
    const n = node(to, at), b = new THREE.Mesh(bulbs, new THREE.MeshBasicMaterial({ color: hex })); b.scale.setScalar(size); n.add(b);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: hex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); s.scale.setScalar(size * 16); s.renderOrder = 6; n.add(s);
    n.userData.glow = s;
    return n;
  }
  function lampsOf(p, d, name) {
    const W = d.wing.b, k = d.skin === 'liner' ? (W[0] > 25 ? 0.13 : 0.09) : 0.035, mid = (W[2] * 0.7 + W[3] * 0.3), x = W[0] + (d.jets ? 0.06 : 0.02), F = d.fins[0], back = d.body[d.body.length - 1];
    const wide = d.skin === 'liner' && !d.plainTips ? 0.36 : 0;
    p.lamps = { nav: [lamp(p.group, 0xff2a1e, [-x - wide, W[1] + wide, mid], k), lamp(p.group, 0x22ff62, [x + wide, W[1] + wide, mid], k), lamp(p.group, 0xffffff, d.jets ? upright(F, 1, O)(F.b[0] * 0.97, 0, 0, F.b[2] + 0.03) : [0, (back[2] + back[3]) / 2, back[0] + 0.14], k)],
      strobe: [lamp(p.group, 0xffffff, [-x - wide, W[1] + wide, W[3] + 0.05], k), lamp(p.group, 0xffffff, [x + wide, W[1] + wide, W[3] + 0.05], k)],
      beacon: [lamp(p.group, 0xff2418, [0, stationAt(fine(d), 1.2)[3] + k * 0.6, d.jets ? 1.6 : 1.2], k * 1.1)] };
  }
  function shine(p, t) {
    if (!p.lamps) return;
    const night = FS.sky.night || 0, q = p.lamps;
    if (p.unlit) { for (const k in q) for (const n of q[k]) n.visible = false; return; } for (const n of q.nav) n.visible = true;
    for (const n of q.nav) n.userData.glow.material.opacity = 0.3 + 0.7 * night;
    for (const n of q.strobe) n.visible = t % 1.3 < 0.05 || (t % 1.3 > 0.12 && t % 1.3 < 0.17);
    for (const n of q.beacon) n.visible = t % 1.1 < 0.14;
  }

  // A plane from a real model. Its parts come sorted: body, glass, cabin, moving surfaces, legs, wheels
  const real = {};
  // Places on the upper skin of the right wing, from the body to near the tip: [x, y, z, chord there]. Real models are measured, others follow their table
  function wingTops(d) {
    if (d.tops) return d.tops; const out = d.tops = [], W = d.wing; if (!W || !Array.isArray(W.a)) return out;
    const tip = d.model ? d.model.tip[0] : W.b[0], from = Math.max(tip * 0.42, W.a[0]);
    for (let i = 0; i < 9; i++) {
      const u = i / 8 * 0.9, x = from + (tip - from) * u, t = (x - W.a[0]) / Math.max(0.1, W.b[0] - W.a[0]), c = d.chord ? d.chord(x) : null, z0 = c ? c[0] : mix(W.a[2], W.b[2], t), len = c ? c[1] - c[0] : mix(W.a[3], W.b[3], t);
      for (const f of [0.18, 0.36, 0.54]) { const z = z0 + len * f, y = c ? d.high(x, z) : -9; out.push([x, y > -8 ? y : mix(W.a[1], W.b[1], t) + 0.12, z, len]); }
    }
    return out;
  }
  // Second seat, metres behind and above the first
  // Where the pilot's eye really is in models that do not say so; null: the canopy is a closed, painted part of the hull, nobody can be seen
  const SEAT = { tu22m: null, tu160: null, h6: null, b1: [0, 1.78, -15.95], f4: [0, 0.6, -4.95], mirage: [0, 1.22, -4.35], f35: [0, 0.98, -5.05], sr71: [0, 0.8, -14.1], beaver: null, mig21: [0, 0.98, -3.45], f117: [0, 0.7, -4.95], spitfire: [0, 0.56, 0.7] };
  const REAR = { sr71: [1.85, 0.02], f14: [1.5, 0.06], f4: [1.42, 0.05] };
  // ---------- pilot and seat, measured from the eye: -z forward. modern: helmet with visor, mask and an ejection seat; otherwise leather cap, goggles and a plain seat ----------
  function headShape(g, modern) {
    const S = FS.cockpit;
    if (modern) {
      g.color('#C9CBC6').ball([0, 0.035, 0.005], 0.128, 0.132, 0.15, 20, 14); g.color('#B4B7B2').ball([0, 0.075, -0.03], 0.118, 0.085, 0.128, 18, 10);                  // shell and visor cover
      g.color('#0B0D0F').ball([0, 0.012, -0.045], 0.112, 0.066, 0.122, 18, 10); g.color('#8E938F'); for (const s of [-1, 1]) g.ball([s * 0.118, 0.0, 0.015], 0.024, 0.05, 0.05, 10, 8);
      g.color('#23282A').ball([0, -0.075, -0.105], 0.055, 0.058, 0.058, 12, 9).rod([0, -0.08, -0.14], [0, -0.085, -0.172], 0.03, 0.026, 10); g.color('#3B4246'); for (const s of [-1, 1]) g.rod([s * 0.045, -0.06, -0.12], [s * 0.118, -0.03, -0.01], 0.009, 0.009, 6);
      S.pipe(g.color('#4A5052'), [[0, -0.1, -0.165], [0.03, -0.17, -0.2], [0.08, -0.26, -0.17], [0.11, -0.34, -0.09]], 0.019); g.color('#C4483A').box(-0.02, 0.158, -0.07, 0.02, 0.164, 0.08);
    } else {
      g.color('#C08E6E').ball([0, -0.015, -0.035], 0.083, 0.11, 0.095, 16, 12).ball([0, -0.02, -0.13], 0.014, 0.02, 0.018, 8, 6); g.color('#5A3B24').ball([0, 0.03, 0.01], 0.103, 0.112, 0.118, 18, 12);
      for (const s of [-1, 1]) { g.color('#4A2F1C').ball([s * 0.095, -0.02, 0.01], 0.022, 0.042, 0.04, 10, 8); g.color('#2B2B2B').ball([s * 0.036, 0.0, -0.118], 0.034, 0.028, 0.018, 12, 8); g.color('#8FA6A8').ball([s * 0.036, 0.0, -0.127], 0.026, 0.021, 0.013, 12, 8); }
      g.color('#2B2B2B').box(-0.105, -0.012, -0.075, 0.105, 0.012, -0.03);
    }
    g.color(modern ? '#4B5542' : '#C08E6E').rod([0, -0.17, 0.03], [0, -0.07, 0.015], 0.056, 0.052, 10);
  }
  function crewShape(g, modern) {
    const S = FS.cockpit, suit = modern ? '#4E5A44' : '#6B5134', dark = modern ? '#343C2F' : '#4A3622', strap = modern ? '#8C8A72' : '#B9A77C', both = f => { for (const s of [-1, 1]) f(s); };
    if (modern) {                                              // ejection seat: rails, padded back, headrest box with the parachute, pan, pull handle
      S.soft(g.color('#2C3134'), -0.21, -0.82, 0.24, 0.21, 0.02, 0.36, 0.03); S.soft(g.color('#4B5145'), -0.18, -0.66, 0.17, 0.18, -0.1, 0.25, 0.035); S.soft(g.color('#3A4043'), -0.15, 0.0, 0.17, 0.15, 0.2, 0.37, 0.035); S.soft(g.color('#15181A'), -0.1, 0.02, 0.145, 0.1, 0.13, 0.18, 0.02);
      g.color('#6E7679'); both(s => g.box(s * 0.225 - 0.018, -0.86, 0.28, s * 0.225 + 0.018, 0.14, 0.33)); g.color('#C9A227'); both(s => g.box(s * 0.155 - 0.006, 0.05, 0.2, s * 0.155 + 0.006, 0.09, 0.33));
      S.soft(g.color('#2C3134'), -0.23, -0.86, -0.34, 0.23, -0.72, 0.26, 0.03); S.soft(g.color('#4B5145'), -0.19, -0.735, -0.32, 0.19, -0.69, 0.2, 0.02); both(s => S.soft(g.color('#2C3134'), s * 0.235 - 0.02, -0.8, -0.3, s * 0.235 + 0.02, -0.55, 0.22, 0.015));
      S.pipe(g.color('#D8B21F'), [[-0.05, -0.68, -0.31], [-0.045, -0.6, -0.335], [0.045, -0.6, -0.335], [0.05, -0.68, -0.31]], 0.012);
    } else {
      S.soft(g.color('#5C6358'), -0.21, -0.78, 0.2, 0.21, -0.1, 0.25, 0.03); S.soft(g, -0.21, -0.82, -0.26, 0.21, -0.72, 0.24, 0.03); S.soft(g.color('#5A3B24'), -0.18, -0.7, 0.15, 0.18, -0.16, 0.21, 0.03); S.soft(g.color('#3F4540'), -0.13, -0.06, 0.2, 0.13, 0.16, 0.24, 0.025);
    }
    g.color(suit).ball([0, -0.36, 0.05], 0.185, 0.2, 0.125, 16, 12).ball([0, -0.56, 0.05], 0.165, 0.16, 0.135, 14, 10);                                              // chest, hips
    both(s => {
      g.color(suit).ball([s * 0.185, -0.24, 0.06], 0.072, 0.07, 0.074, 12, 9).rod([s * 0.19, -0.25, 0.06], [s * 0.245, -0.48, -0.05], 0.058, 0.048, 10).ball([s * 0.245, -0.48, -0.05], 0.049, 0.049, 0.049, 10, 8).rod([s * 0.245, -0.48, -0.05], [s * 0.2, -0.52, -0.29], 0.046, 0.035, 10);
      g.color(modern ? '#5E6A52' : '#3B2616').ball([s * 0.195, -0.52, -0.335], 0.036, 0.036, 0.055, 10, 8);                                                          // gloves
      g.color(suit).rod([s * 0.09, -0.63, 0.0], [s * 0.13, -0.57, -0.42], 0.088, 0.066, 12).ball([s * 0.13, -0.57, -0.42], 0.067, 0.067, 0.067, 12, 9).rod([s * 0.13, -0.57, -0.42], [s * 0.12, -0.86, -0.62], 0.06, 0.045, 10);
      if (modern) S.soft(g.color(dark), s * 0.11 - 0.05, -0.56, -0.32, s * 0.11 + 0.05, -0.525, -0.16, 0.012);                                                       // map pocket of the g-suit
      S.pipe(g.color(strap), [[s * 0.07, -0.16, 0.1], [s * 0.085, -0.2, -0.04], [s * 0.075, -0.36, -0.085], [s * 0.04, -0.52, -0.085]], 0.016);
      g.rod([s * 0.19, -0.64, 0.02], [s * 0.03, -0.55, -0.1], 0.016, 0.016, 6);
    });
    if (modern) { S.soft(g.color(dark), -0.15, -0.47, -0.095, -0.03, -0.29, -0.03, 0.02); S.soft(g, 0.03, -0.47, -0.095, 0.15, -0.29, -0.03, 0.02); both(s => S.soft(g, s * 0.1 - 0.075, -0.21, -0.075, s * 0.1 + 0.075, -0.15, 0.12, 0.028)); }
    else { g.color('#D9C48F').ball([0, -0.17, 0.03], 0.1, 0.045, 0.09, 14, 8); both(s => S.soft(g.color('#D9C23A'), s * 0.09 - 0.045, -0.45, -0.1, s * 0.09 + 0.045, -0.2, -0.02, 0.03)); }       // fur collar and life vest
    g.color('#A8ADAE').box(-0.028, -0.555, -0.115, 0.028, -0.51, -0.095);
  }
  // How much lower the pilot must sit so that the helmet stays under the glass: height of glass and skin over nine places of the head. shells: [geometry, place]
  const spots = []; for (const x of [-0.095, 0, 0.095]) for (const z of [-0.115, -0.02, 0.09]) spots.push([x, z, 0.04 + 0.135 * Math.sqrt(Math.max(0, 1 - (x / 0.13) ** 2 - (z / 0.155) ** 2))]);
  function sink(shells, e) {
    const top = spots.map(() => 9); for (const [g, at] of shells) {
      const P = g.attributes.position, I = g.index, n = I ? I.count : P.count, [ax, ay, az] = at || [0, 0, 0], v = [0, 0, 0, 0, 0, 0, 0, 0, 0];
      for (let t = 0; t < n; t += 3) {
        for (let k = 0; k < 3; k++) { const i = I ? I.getX(t + k) : t + k; v[k * 3] = P.getX(i) + ax - e[0]; v[k * 3 + 1] = P.getY(i) + ay - e[1]; v[k * 3 + 2] = P.getZ(i) + az - e[2]; }
        if (Math.min(v[0], v[3], v[6]) > 0.1 || Math.max(v[0], v[3], v[6]) < -0.1 || Math.min(v[2], v[5], v[8]) > 0.1 || Math.max(v[2], v[5], v[8]) < -0.12) continue; const q = (v[5] - v[8]) * (v[0] - v[6]) + (v[6] - v[3]) * (v[2] - v[8]); if (Math.abs(q) < 1e-9) continue;
        spots.forEach(([x, z], i) => { const a = ((v[5] - v[8]) * (x - v[6]) + (v[6] - v[3]) * (z - v[8])) / q, b = ((v[8] - v[2]) * (x - v[6]) + (v[0] - v[6]) * (z - v[8])) / q; if (a < -0.001 || b < -0.001 || a + b > 1.001) return; const y = a * v[1] + b * v[4] + (1 - a - b) * v[7]; if (y > -0.3 && y < 1.2) top[i] = top[i] === 9 ? y : Math.max(top[i], y); });
      }
    }
    return clamp(Math.max(...spots.map(([, , h], i) => top[i] === 9 ? 0 : h + 0.025 - top[i])), 0, 0.42);
  }
  // The hindmost place of the hull in the middle of the plane (the model's own end is often the tip of a tailplane): brake parachute, white lamp
  function sternOf(m) {
    if (m.stern) return m.stern; let b = null; for (const q of m.parts) if (q.k === 'body') { const P = q.geo.attributes.position, [ax, ay, az] = q.at || [0, 0, 0]; for (let i = 0; i < P.count; i++) { const x = P.getX(i) + ax, z = P.getZ(i) + az; if (Math.abs(x) < 0.3 && (!b || z > b[2] + 0.001)) b = [0, P.getY(i) + ay, z]; } } return m.stern = b || m.end;
  }
  function crewOf(group, d, rear, name, shells) {
    const spec = FS.flight.SPECS[name], now = !!(d.jets || spec && spec[0].jet), w = now ? 'jet' : 'old', out = [], at = [d.eye, ...(rear ? [[d.eye[0], d.eye[1] + rear[1], d.eye[2] + rear[0]]] : [])];
    for (const e0 of at) { const low = shells ? sink(shells, e0) : 0, e = [e0[0], e0[1] - low, e0[2]]; (group.userData.sunk = group.userData.sunk || []).push(+low.toFixed(3)); out.push(add(group, once('crew' + w, g => crewShape(g, now)), M.cabin, { cast: false, at: e })); const h = add(group, once('head' + w, g => headShape(g, now)), M.cabin, { cast: false, at: e }); h.userData.head = true; out.push(h); }
    for (const m of out) { m.userData.loose = true; if (name === 'sr71') m.scale.setScalar(0.8); } return out;                 // a narrow cabin: the boots would stick out of the skin
  }
  function realShape(name) {                                   // the table of this plane with the places taken from the model
    if (real[name]) return real[name];
    const m = FS.models.get(name), D0 = D[name], d = real[name] = Object.assign({}, D0, { model: m });
    const nose0 = D0.body[0][0], len0 = D0.body[D0.body.length - 1][0] - nose0, k = (m.hi[2] - m.lo[2]) / len0;
    d.eye = D0.eyeAt || m.eye || (name === 'b1' ? [0, 1.78, -15.95] : null) || (D0.skin === 'liner' || !m.parts.some(p => p.k === 'glass') ? [D0.eye[0], D0.eye[1], m.lo[2] + (D0.eye[2] - nose0) * k] : D0.eye);
    if (m.jets && D0.jets) d.jets = D0.jets.map((j, i) => m.jets[i] || j);
    if (m.props.length) d.props = m.props.map(q => [...q.at, q.r / 0.86]);
    d.low = (x, z) => { const q = m.probe(x, z); return q ? q[0] : 9; }; d.high = (x, z) => { const q = m.probe(x, z); return q ? q[1] : -9; };
    // front and back edge of the wing at x
    d.chord = x => { let a = null, b = null; for (let z = m.lo[2] * 0.6; z < m.hi[2] * 0.62; z += 0.12) if (m.probe(x, z)) { if (a === null) a = z; b = z; } else if (a !== null && z - b > 1.2) break; return a === null ? null : [a, b]; };
    return d;
  }
  // Canopies painted on the hull: colour of the glass, z from .. to, above y
  const PAINTED = { f35: ['#866b42', -6.9, -4.5, 0.3], f4: ['#b5cad3', -7, -2.9, -0.1], mirage: ['#b8cad8', -5.75, -3.4, 0.6],
    j10: ['#9ba399', -6.75, -3.7, 0.55], jf17: ['#9ba497', -5.9, -3.3, 0.44], tejas: ['#91999f', -5.3, -2.7, 0.4], q5: ['#b6ced3', -4.6, -3, 0.38], f5: ['#b7cdd3', -4.5, -2.5, 0.25], miragef1: ['#bccad5', -6.1, -4.2, 0.33], mirage3: ['#b2cfd5', -6.3, -4.1, 0.3], mig25: ['#c6a44f', -7.3, -5.8, 0.6] };
  const paneOf = (name, keep, dim) => { const q = PAINTED[name], k = dim || 1; return { keep, uniforms: { uPaneC: { value: new THREE.Color(q[0]).multiplyScalar(k) }, uPaneT: { value: new THREE.Color(0x3a4245) }, uPaneZ: { value: new THREE.Vector4(q[1], q[2], q[3], 0.055 * k) } } }; };
  // Where the usual box around the pilot cuts something in half
  // Models with a closed deck under the glass: it is left out there, or the pilot sits in it up to the chest. [half width, from, to below the eye, ahead, behind]
  const DECK = { f15: [0.4, -1.3, -0.17, -1.55, 1.45], fa18: [0.36, -1.2, -0.2, -0.9, 1.5] };
  const CUTS = { b1: b => [[-3, -9, -99], [3, 9, b[1][2]]], mig29: b => { b[0][2] += 0.43; return b; }, mirage: b => { b[0][2] -= 3.4; b[1][0] = 1.3; b[1][1] += 1.2; return b; } };
  // The same picture without a livery: wheels, legs and the inside of the cabin keep their own colours
  function plainOf(id, m, enemy) { const k = 'plain' + id; if (!M[k]) { M[k] = lit(Object.assign({ vertexColors: true, map: m.map }, enemy ? { color: 0x8a7f74 } : {}), 0.6); M[k].userData.livery = null; } return M[k]; }
  function realBody(name, enemy) {
    const d = realShape(name), m = d.model; brick = clamp((m.hi[2] - m.lo[2]) / 42, 0.22, 2);
    const group = new THREE.Group(), p = { group, d, moving: [], flames: [], fans: [], real: true, name, hide: [] }, id = 'real' + name + (enemy ? '!' : '');
    const mat = M[id] || (M[id] = lit(Object.assign({ vertexColors: true, map: m.map }, enemy ? { color: 0x8a7f74 } : {}), d.skin === 'liner' ? 0.34 : 0.5));
    if (!enemy) {                                                // the cabin of an airliner reaches to the nose
      const e = d.eye, l = d.skin === 'liner'; p.cut = { lo: new THREE.Vector3(), hi: new THREE.Vector3(), box: l ? [[-3.6, -9, -99], [3.6, 9, e[2] + 1.8]] : (CUTS[name] || (d.wide ? CUTS.b1 : q => q))([[-0.8, e[1] - 1.5, e[2] - 1.45], [0.8, e[1] + 0.8, e[2] + 1.3]]) };
      if (d.skin === 'light') { p.cut.box[0][0] = -1.2; p.cut.box[1][0] = 1.2; }
    }
    const shell = enemy ? mat : lit({ vertexColors: true, map: m.map }, d.skin === 'liner' ? 0.34 : 0.5, p.cut, PAINTED[name] && paneOf(name, false));
    for (const q of m.parts) {
      if (q.k === 'leg' || q.k === 'wheel') continue;
      if (q.at && !q.geo.attributes.aOff) { const n = q.geo.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) a[i] = q.at[i % 3]; q.geo.setAttribute('aOff', new THREE.BufferAttribute(a, 3)); }       // moving parts take part in the pattern of the whole plane
      if (name === 'f35' && q.k === 'body' && !q.cut) { q.cut = true; q.geo = bare(q.geo); }
      const glass = q.k === 'glass', o = add(group, q.geo, q.k === 'cabin' ? plainOf(id, m, enemy) : glass ? (d.skin === 'liner' ? M.pane || (M.pane = lit({ color: 0x10161a }, 0.08)) : M.glass) : q.k === 'body' ? shell : mat, { at: q.at, cast: !glass, order: glass ? 7 : 0 });
      if (q.axis) p.moving.push({ m: o, axis: new THREE.Vector3().fromArray(q.axis), kind: q.k, s: q.s || 1 });
      if (glass || q.k === 'cabin') p.hide.push(o); if (glass && !PAINTED[name]) p.lid = o;
      if (q.k === 'body' && !enemy && PAINTED[name]) {             // glass over the hole in the hull, and a dark inside behind it
        const w = paneOf(name, true), pane = lit({ vertexColors: true, map: m.map, transparent: true, opacity: 0.5, depthWrite: false }, 0.04, null, w), dark = lit({ vertexColors: true, map: m.map, color: new THREE.Color(0.06, 0.06, 0.06), side: THREE.BackSide }, 0.9, null, paneOf(name, false, 0.06));
        pane.userData.livery = dark.userData.livery = null; p.paneT = w.uniforms.uPaneT; p.lid = add(group, q.geo, pane, { at: q.at, cast: false, order: 7, smooth: true }); const tub = add(group, q.geo, dark, { at: q.at, cast: false, smooth: true }); tub.receiveShadow = false; for (const x of [p.lid, tub]) { x.userData.loose = true; p.hide.push(x); }
      }
      if (q.k === 'body' && !enemy && d.skin !== 'liner' && !PAINTED[name] && m.parts.some(x => x.k === 'glass') && !m.parts.some(x => x.k === 'cabin')) {       // a hollow hull: dark inside, or you look through the windows at the ground
        const tub = add(group, q.geo, lit({ color: 0x14181a, side: THREE.BackSide }, 0.9), { at: q.at, cast: false, smooth: true }); tub.material.userData.livery = null; tub.receiveShadow = false; tub.userData.loose = true; p.hide.push(tub);
      }
      if (name === 'a10') {                                       // engine pods without an inner wall: dark inside, or you look through them from behind
        const o = add(group, pods(q.geo, q.at || [0, 0, 0]), lit({ color: 0x1b1f21, side: THREE.BackSide }, 0.9), { at: q.at, cast: false, smooth: true }); o.material.userData.livery = null; o.receiveShadow = false; o.userData.loose = true;
      }
      if (q.k === 'body' && !enemy) {                              // from the seat you look back into the open hull: only its inner side stops the eye there
        const e = d.eye[2] + (d.skin === 'liner' ? 1.8 : 0.42), m = lit({ color: 0x14181a, side: THREE.BackSide }, 0.9, { lo: new THREE.Vector3(-99, -99, -99), hi: new THREE.Vector3(99, 99, e) });
        p.back = add(group, q.geo, m, { at: q.at, cast: false, smooth: true }); p.back.receiveShadow = false; p.back.visible = false; p.back.userData.loose = true;
      }
    }
    const k = d.skin === 'liner' ? (m.tip[0] > 25 ? 0.13 : 0.09) : 0.035, [x, y, z] = m.tip, high = d.high(0, d.eye[2] + 5.5);
    p.lamps = { nav: [lamp(group, 0xff2a1e, [-x, y, z], k), lamp(group, 0x22ff62, [x, y, z], k), lamp(group, 0xffffff, (e => [e[0], e[1], e[2] + 0.02])(sternOf(m)), k)],
      strobe: [lamp(group, 0xffffff, [-x, y + 0.05, z + 0.1], k), lamp(group, 0xffffff, [x, y + 0.05, z + 0.1], k)], beacon: [lamp(group, 0xff2418, high > -9 ? [0, high + k * 0.6, d.eye[2] + 5.5] : [m.top[0], m.top[1] + k * 0.6, m.top[2]], k * 1.1)] };
    // lamps on wings that swing go with them
    for (const q of p.moving) if (q.kind === 'sweep') for (const l of [p.lamps.nav[q.s < 0 ? 0 : 1], p.lamps.strobe[q.s < 0 ? 0 : 1]]) { l.position.sub(q.m.position); q.m.add(l); }
    if (d.skin !== 'liner' && SEAT[name] !== null && (PAINTED[name] ? !enemy : m.parts.some(q => q.k === 'glass'))) p.crew = crewOf(group, SEAT[name] ? { eye: SEAT[name], jets: d.jets } : d, REAR[name], name, m.parts.filter(q => q.k === 'glass' || q.k === 'body').map(q => [q.geo, q.at]));
    engines(p, d, group); if (name === 'f35') nozzle(p);
    return p;
  }
  // ---------- F-35B ----------
  // The model's own nozzle has a slanted disc inside that cuts the fire in half: its triangles go, a jointed one takes its place
  // Only the triangles of the A-10's two engine pods
  function pods(geo, at) {
    const P = geo.attributes.position, I = geo.index, n = I ? I.count : P.count, keep = [], out = new THREE.BufferGeometry(), id = t => I ? I.getX(t) : t;
    const inside = i => { const x = Math.abs(P.getX(i) + at[0]), y = P.getY(i) + at[1], z = P.getZ(i) + at[2]; return x > 0.62 && x < 2.45 && y > 0.45 && y < 2.6 && z > 1.7 && z < 6; };
    for (let t = 0; t < n; t += 3) { const a = id(t), b = id(t + 1), c = id(t + 2); if (inside(a) && inside(b) && inside(c)) keep.push(a, b, c); }
    for (const k in geo.attributes) out.setAttribute(k, geo.attributes[k]); out.setIndex(keep); return out;
  }
  function bare(geo) {
    const P = geo.attributes.position.array, I = geo.index.array, keep = [], inside = i => Math.hypot(P[i * 3], P[i * 3 + 1]) < 0.525 && P[i * 3 + 2] > 4.1, out = new THREE.BufferGeometry();
    for (let t = 0; t < I.length; t += 3) if (!(inside(I[t]) && inside(I[t + 1]) && inside(I[t + 2]))) keep.push(I[t], I[t + 1], I[t + 2]);
    for (const n in geo.attributes) out.setAttribute(n, geo.attributes[n]); out.setIndex(new THREE.BufferAttribute(new I.constructor(keep), 1)); out.boundingSphere = geo.boundingSphere; out.boundingBox = geo.boundingBox;
    const turned = [], back = i => P[i * 3 + 2] > 3.3 && Math.abs(P[i * 3]) < 1.15; for (let t = 0; t < keep.length; t += 3) if (back(keep[t]) && back(keep[t + 1]) && back(keep[t + 2])) turned.push(keep[t], keep[t + 2], keep[t + 1]);
    const g = out.userData.inner = new THREE.BufferGeometry(), N = geo.attributes.normal, n = new Float32Array(N.count * 3); for (let i = 0; i < N.count; i++) { n[i * 3] = -N.getX(i); n[i * 3 + 1] = -N.getY(i); n[i * 3 + 2] = -N.getZ(i); } g.setAttribute('position', geo.attributes.position); g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.setIndex(new THREE.BufferAttribute(new I.constructor(turned), 1)); g.boundingSphere = geo.boundingSphere; g.boundingBox = geo.boundingBox;
    return out;
  }
  const ringZ = (z, r, n = 30, dz) => { const a = []; for (let i = 0; i < n; i++) { const t = i / n * Math.PI * 2; a.push([Math.cos(t) * r, Math.sin(t) * r, z + (dz ? dz(i) : 0)]); } return a; };
  // What you see in the exhaust: turbine blades, the tail cone, the ring and arms that hold the afterburner flame, a ribbed heat shield
  // loft() always faces outward, so walls seen from within are laid quad by quad, facing the axis. dz: the saw edge at the far end
  function innerWall(g, z0, r0, z1, r1, dz, cols) {
    const n = 30, a = ringZ(z0, r0, n), b = ringZ(z1, r1, n, dz); for (let i = 0; i < n; i++) { const j = (i + 1) % n; g.color(cols[(i >> 1) % cols.length]); for (const c of [[a[i], a[j], b[j], b[i]]]) { g.poly(c); g.poly(c.slice().reverse()); } }
  }
  function inside(g) {
    const q = (r, t, z) => [Math.cos(t) * r, Math.sin(t) * r, z], both = c => g.poly(c).poly(c.slice().reverse()), n = 36;
    g.color('#15130F').loft([ringZ(-0.03, 0.45), ringZ(-0.031, 0.02)], {});
    for (let i = 0; i < n; i++) { const t = i / n * Math.PI * 2, w = Math.PI * 2 / n; g.color(i & 1 ? '#8B7C69' : '#6E6255'); both([q(0.15, t, 0), q(0.43, t, 0), q(0.43, t + w * 0.72, 0.045), q(0.15, t + w * 0.72, 0.045)]); }
    g.color('#9A8D7C').loft([ringZ(0.0, 0.16), ringZ(0.06, 0.155), ringZ(0.15, 0.1), ringZ(0.21, 0.035), ringZ(0.22, 0.004)], {});
    g.color('#A2917A').loft([ringZ(0.1, 0.27), ringZ(0.135, 0.285)], {}).loft([ringZ(0.135, 0.285), ringZ(0.14, 0.265)], {}).loft([ringZ(0.14, 0.265), ringZ(0.1, 0.27)], {});
    for (let i = 0; i < 12; i++) { const t = i / 12 * Math.PI * 2, d = 0.028; g.color('#85786A'); both([q(0.15, t - d * 1.8, 0.11), q(0.435, t - d * 0.7, 0.11), q(0.435, t + d * 0.7, 0.135), q(0.15, t + d * 1.8, 0.135)]); }
    for (let i = 0; i < 4; i++) { const z = -0.03 + i * 0.077; innerWall(g, z, 0.448, z + 0.05, 0.443, 0, i & 1 ? ['#5E554B'] : ['#6F6558']); innerWall(g, z + 0.05, 0.443, z + 0.077, 0.45, 0, ['#2B2723']); }          // ribbed heat shield
    innerWall(g, 0.278, 0.445, 0.6, 0.388, i => i & 1 ? 0.09 : 0, ['#4B443D', '#5A5249']);                                                              // the petals from within
  }
  function nozzle(p) {
    const J = p.joints = [], tube = (g, z0, r0, z1, r1, out, inn) => { g.color(out).loft([ringZ(z0, r0), ringZ(z1, r1)], {}); innerWall(g, z0, r0 - 0.025, z1, r1 - 0.025, 0, [inn]); };
    // With the nozzle turned down you look into the tail: the hull gets an inner side, and a plate in its own shape closes it further in
    const hull = p.group.children.find(m => m.isMesh && m.geometry.userData.inner); if (hull) add(p.group, hull.geometry.userData.inner, M.dark || (M.dark = lit({ color: 0x1a1d1f }, 0.8)), { cast: false });
    add(p.group, build(g => { innerWall(g, 3.74, 0.54, 4.2, 0.525, 0, ['#24282A', '#1C1F21']); const z = 3.72, d = p.d, n = 16; g.color('#0E1011'); for (let i = 0; i < n; i++) { const a = -0.95 + 1.9 * i / n, b = a + 1.9 / n, l0 = d.low(a, z), h0 = d.high(a, z), l1 = d.low(b, z), h1 = d.high(b, z); if (Math.max(Math.abs(l0), Math.abs(l1), Math.abs(h0), Math.abs(h1)) < 5) g.poly([[a, l0, z], [b, l1, z], [b, h1, z], [a, h0, z]]); }
      g.color('#33383A'); for (let i = 0; i < 10; i++) { const t = i / 10 * Math.PI * 2; g.rod([Math.cos(t) * 0.52, Math.sin(t) * 0.52, 3.74], [Math.cos(t) * 0.52, Math.sin(t) * 0.52, 4.4], 0.02, 0.02, 5); } }), M.parts, { cast: false });
    let at = p.group; for (const [z, len, r0, r1, c] of [[4.12, 0.42, 0.5, 0.495, '#3C4144'], [0.4, 0.32, 0.49, 0.48, '#474C4F'], [0.3, 0, 0, 0, '']]) {
      at = node(at, [0, 0, z]); J.push(at);
      if (len) add(at, build(g => { tube(g, -0.06, r0, len, r1, c, '#17191A'); g.color('#2A2E30').loft([ringZ(len - 0.05, r1 + 0.012), ringZ(len, r1 + 0.012)], {}); }), M.parts);
      else add(at, build(g => {                                    // fifteen petals with pointed ends
        const n = 30, saw = i => i & 1 ? 0.09 : 0; g.color('#565B5E').loft([ringZ(-0.05, 0.478), ringZ(0.28, 0.462)], {}).color('#6B6863').loft([ringZ(0.28, 0.462), ringZ(0.6, 0.4, n, saw)], {});
        inside(g);
      }), M.parts);
    }
    p.heat = new THREE.Mesh(new THREE.CircleGeometry(0.42, 28), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); p.heat.position.z = 0.05; p.heat.userData.loose = true; J[2].add(p.heat);
    for (const f of p.flames) { J[2].add(f); f.position.set(0, 0, 0.06); f.userData.r = 0.41; }
  }
  // A piece of skin that opens. at: a point on its hinge
  function lid(P, x0, x1, z0, z1, at) {
    const n = 4, m = 5, spots = [], d = P.d, y = (x, z) => { const h = d.high(x, z); return h > -8 ? h : at[1]; };
    for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) spots.push([mix(x0, x1, i / n), mix(z0, z1, j / m)]);
    const o = add(P.group, build(g => { g.color('#D9DBD6'); for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const q = [spots[j * 5 + i], spots[j * 5 + i + 1], spots[j * 5 + i + 6], spots[j * 5 + i + 5]].map(([x, z]) => [x - at[0], y(x, z) + 0.012 - at[1], z - at[2]]); for (const t of [[0, 1, 2], [0, 2, 3]]) { const c = t.map(k => q[k]); g.poly(c); g.poly(c.slice().reverse()); } } }), M.parts, { at, cast: false });
    o.add(new THREE.Mesh(skinSheet(P, spots, n, true, at, 0.022), M['real' + P.name])); return o;
  }
  // Lift fan behind the pilot, its lid, the two small air doors, the doors in the belly
  function liftFan(P, paint) {
    const d = P.d, z = d.eye[2] + 2.55, R = 0.62, y = (x, q) => d.high(x, q) + 0.008, zb = z + R + 0.06;
    const fan = add(P.group, build(g => { const n = 28; for (let i = 0; i < n; i++) for (const [a, b, c] of [[0, 0.2, '#8C9194'], [0.2, 0.52, i & 1 ? '#4A4F52' : '#1C1F20'], [0.52, 0.86, i & 1 ? '#3A3F41' : '#141617'], [0.86, 1, '#23272A']]) { const at = (r, t) => { const x = Math.cos(t) * r * R, q = z + Math.sin(t) * r * R; return [x, y(x, q), q]; }, t0 = i / n * Math.PI * 2, t1 = (i + 1) / n * Math.PI * 2, q = [at(a, t0), at(a, t1), at(b, t1), at(b, t0)]; g.color(c); if (a) g.poly([q[0], q[1], q[2]]); g.poly([q[0], q[2], q[3]]); } }), M.parts, { cast: false });
    const top = lid(P, -0.66, 0.66, z - R - 0.06, zb, [0, d.high(0, zb), zb]), side = [-1, 1].map(s => ({ s, m: lid(P, s < 0 ? -0.5 : 0.02, s < 0 ? -0.02 : 0.5, zb + 0.12, zb + 0.95, [s * 0.5, d.high(s * 0.5, zb + 0.5), zb + 0.5]) }));
    const hole = add(P.group, build(g => { g.color('#0B0D0E'); for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const q = [[i, j], [i, j + 1], [i + 1, j + 1], [i + 1, j]].map(([a, b]) => { const x = -0.46 + a * 0.23, k = zb + 0.16 + b * 0.19; return [x, y(x, k), k]; }); g.poly(q); } }), M.parts, { cast: false });
    return { fan, top, side, hole, belly: doors(P, d, -0.55, 0.55, z - R, z + R, paint), tail: doors(P, d, -0.42, 0.42, 3.0, 4.05, paint), a: 0 };
  }
  function moveFan(P, S, dt, cockpit) {
    const F = P.vt, h = S.hov || 0, open = ease(h / 0.45), turn = 1.62 * ease((h - 0.25) / 0.75); F.a += (turn - F.a) * (1 - Math.exp(-dt * 5));
    if (P.heat) { const k = S.crashed ? 0 : clamp(S.eng, 0, 1); P.heat.material.color.setRGB(0.02 + 0.2 * k * k, 0.004 + 0.04 * k * k, 0.006 * k * k); }          // hot metal: hardly there at idle, dull red at full power
    for (const j of P.joints) j.rotation.x = F.a / 3;
    F.top.rotation.x = 1.15 * open; for (const q of F.side) q.m.rotation.z = -q.s * 1.35 * open; for (const m of [F.fan, F.hole, F.top, ...F.side.map(q => q.m)]) m.visible = h > 0.003;
    swing(F.belly, open); swing(F.tail, open);
  }
  // Four strips of skin that lift: air brakes and spoilers of the real models, cut to their shape
  // [x0, x1, z0, z1, under]: panels in metres, both sides when x0 > 0. Planes that are not listed have none
  const BRAKES = {
    f15: [[-0.55, 0.55, -3.6, -1.2]], su27: [[-0.6, 0.6, -4.6, -2.4]], typhoon: [[-0.4, 0.4, -2.2, -0.6]], fa18: [[-0.38, 0.38, 3.6, 5.2]], f14: [[-0.65, 0.65, 5.3, 6.6], [0.15, 0.6, 5.3, 6.5, 1]], mig29: [[-0.45, 0.45, 3.4, 4.8]],
    f16: [[0.62, 0.98, 4.7, 5.75], [0.62, 0.98, 4.7, 5.75, 1]], gripen: [[0.35, 0.72, 3.3, 4.5]], mirage: [[1.1, 1.8, -0.3, 0.6], [1.1, 1.8, -0.3, 0.6, 1]], mig21: [[-0.28, 0.28, -2.6, -1.3, 1], [0.2, 0.5, 1.6, 2.6, 1]], f4: [[1.5, 2.3, 0.6, 1.5, 1]], a10: [[5.6, 7.6, 0.72, 1.25], [5.6, 7.6, 0.72, 1.25, 1]],
  };
  function realBrakes(P, d) {
    const out = [], G = P.group, panel = (x0, x1, za, zb, most, s, red, below) => {
      const nx = 3, nz = 4, pt = (i, j) => { const u = i / nx, x = mix(x0, x1, u), z = mix(mix(za[0], za[1], u), mix(zb[0], zb[1], u), j / nz), y = below ? d.low(x, z) : d.high(x, z); return Math.abs(y) < 8.9 ? [x, y + (below ? -0.014 : 0.014), z] : null; }, q = [];
      for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const v = pt(i, j); if (!v) return; q.push(v); } const ys = q.map(v => v[1]); if (Math.max(...ys) - Math.min(...ys) > 0.5) return;
      const at = q[0], b = q[nx], m = add(G, build(g => { for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const f = [q[j * 4 + i], q[j * 4 + i + 1], q[j * 4 + i + 5], q[j * 4 + i + 4]].map(v => v.map((c, k) => c - at[k])); for (const t of [[0, 2, 1], [0, 3, 2]]) { const c = t.map(k => f[k]); if (x1 < x0 !== !!below) c.reverse(); g.color(red ? '#C3C8CA' : '#8B9498').poly(c); g.color(red ? '#A33A2C' : '#9A9F9C').poly(c.slice().reverse()); } } }), M.parts, { at, cast: false });
      { const spots = []; for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const u = i / nx; spots.push([mix(x0, x1, u), mix(mix(za[0], za[1], u), mix(zb[0], zb[1], u), j / nz)]); } m.add(new THREE.Mesh(skinSheet(P, spots, nx, !below, at, 0.018), M['real' + P.name])); }
      out.push({ m, axis: new THREE.Vector3(b[0] - at[0], b[1] - at[1], b[2] - at[2]).multiplyScalar(x1 > x0 !== !!below ? 1 : -1).normalize(), s, most });
      return true;
    };
    // the skin there may be too bent or have a hole: look around for the nearest place that is smooth enough
    const near = (x0, x1, z0, z1, below) => { for (const dz of [0, -0.4, 0.4, -0.8, 0.8, -1.2, 1.2, -1.7, 1.7, -2.3, 2.3]) for (const w of [1, 0.8, 0.62]) { const m = (x0 + x1) / 2, h = (x1 - x0) / 2 * w; if (panel(m - h, m + h, [z0 + dz, z0 + dz], [z1 + dz, z1 + dz], 50, 0, false, below)) return; } };
    if (d.skin === 'liner') { const B = d.model.tip[0]; for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const a = B * (0.24 + i * 0.1), b = a + B * 0.092, A = d.chord(s * a), E = d.chord(s * b); if (A && E) panel(s * a, s * b, [mix(A[0], A[1], 0.6), mix(E[0], E[1], 0.6)], [mix(A[0], A[1], 0.74), mix(E[0], E[1], 0.74)], 52, s, true); } }
    else for (const [x0, x1, z0, z1, below] of BRAKES[P.name] || []) for (const k of x0 > 0 ? [-1, 1] : [1]) near(k * x0, k * x1, z0, z1, below);
    return out;
  }

  function body(name, enemy) {
    materials();
    if (FS.models && FS.models.has(name)) return realBody(name, enemy);
    const d = D[name], id = name + (enemy ? '!' : ''), lin = FS.surfaces.lin, mat = skin(name, enemy);
    const look = enemy ? ['#4C4640', '#7F7A70', '#33302D', '#9E2B1F'] : d.look || ['#FFFFFF', '#B5BABC', '#FFFFFF', '#FFFFFF'];
    const C = { top: lin(look[0]), low: lin(look[1]), nose: lin(look[2]), mark: lin(look[3]), dark: lin('#1E2122'), black: lin('#0A0B0C'), white: [1, 1, 1] };
    if (d.colors) { C.wing = lin(d.skin === 'liner' && d.airline !== 9 ? '#C3C8CA' : d.colors[0]); C.fin = lin(d.colors[2]); C.mark = lin(d.colors[3]); if (d.skin === 'light') C.top = lin(d.colors[0]); }
    if (enemy && d.skin) C.wing = C.fin = lin('#7A2A22');
    brick = clamp((d.body[d.body.length - 1][0] - d.body[0][0]) / 42, 0.2, 2);
    const group = new THREE.Group(), p = { group, d, kind: name, moving: [], flames: [] };
    add(group, once(id, g => shell(g, d, C)), mat);
    if (d.jets || d.pods) add(group, once(name + 'eng', g => trimmings(g, d)), M.parts);
    add(group, once(name + 'more', g => extras(g, d, name)), M.parts);
    if (!enemy) p.marks = add(group, once(name + 'marks', g => marks(g, d, name)), markings(), { cast: false, order: 3 });
    lampsOf(p, d, name);
    p.fans = []; for (const [px, y, z, , k] of d.pods || []) for (const s of [-1, 1]) p.fans.push(add(group, once(name + 'fan', fanShape(k)), M.parts, { at: [s * px, y, z + 0.42], cast: false }));
    if (d.canopy) {
      const e = d.eye;
      // the deck under the canopy with a hole in it, and a dark cabin below, or the pilot sits in a filled plane
      const K = d.canopy, z0 = K[0][0], z1 = K[K.length - 1][0], mid = K.reduce((m, q) => q[1] > m[1] ? q : m), wide = Math.min(0.62, mid[1] * 0.74), a0 = Math.max(z0 + (z1 - z0) * 0.14, e[2] - 1.35), a1 = Math.min(z1 - (z1 - z0) * 0.16, e[2] + 1.0), B = d.body.reduce((m, q) => Math.abs(q[0] - e[2]) < Math.abs(m[0] - e[2]) ? q : m), floor = Math.max(B[2] + 0.07, e[1] - 1.25), roof = mid[2] + (mid[3] - mid[2]) * 0.35, rim = mid[2] + 0.04;
      const cutM = M[id + 'cut'] || (M[id + 'cut'] = lit({ vertexColors: true, map: mat.map }, 0.5, { lo: new THREE.Vector3(-wide, floor - 1, a0), hi: new THREE.Vector3(wide, roof + 1, a1) })), room = M.room || (M.room = lit({ color: 0x23282a, side: THREE.BackSide }, 0.95)); room.userData.livery = null;
      p.deck = add(group, once(id + 'deck', g => skinOf(g, d, C, true)), cutM); const tub = add(group, shared[id + 'tub'] || (shared[id + 'tub'] = new THREE.BoxGeometry(wide * 2, rim - floor, a1 - a0)), room, { at: [0, (floor + rim) / 2, (a0 + a1) / 2], cast: false, smooth: true }); tub.receiveShadow = false; tub.userData.loose = true; p.tub = tub;
      p.canopy = add(group, once(name + 'can', g => g.loft(d.canopy.map(s => ring(s, 24)))), M.glass, { cast: false, order: 7 });
      p.frame = add(group, once(name + 'frame', g => canopyFrame(g, d)), M.parts, { cast: false });
      [p.pilot, p.head] = crewOf(group, d, null, name);
    }
    // moving surfaces: kind, side, hinge axis
    const uv = d.skin ? uvPlain : null, top = d.skin ? C.wing : C.top, W = d.wing, sec = span(W);
    const move = (key, at, axis, kind, s, make, col, c0, c1, secs) => {
      const m = add(group, once(id + key, g => sheet(g, secs, c0, c1, make, { uv: uv || (q => uvTop([q[0] + at[0], 0, q[2] + at[2]])), col: () => col })), mat, { at });
      p.moving.push({ m, axis, kind, s });
    };
    W.cuts.forEach(([a, e, kind], i) => {
      for (const s of [-1, 1]) {
        const pt = x => { const q = sec(x); return new THREE.Vector3(s * x, q[1], mix(q[2], q[3], W.hinge)); }, A = pt(a), B = pt(e), at = A.toArray();
        move('w' + i + s, at, B.sub(A).multiplyScalar(s).normalize(), kind, s, flat(s, at), top, W.hinge, 1, stops(W, a, e).map(sec));
      }
    });
    for (const key of ['stab', 'canard']) if (d[key]) for (const s of [-1, 1]) {
      const q = d[key], at = [s * q.a[0], q.a[1], q.pivot];
      move(key + s, at, new THREE.Vector3(1, 0, 0), key, s, flat(s, at), top, 0, 1, [q.a, q.b]);
    }
    d.fins.forEach((F, i) => {
      if (F.rud) for (const s of sides(F)) {
        const f = finSec(F), put = upright(F, s, O), pt = h => { const q = f(h); return new THREE.Vector3().fromArray(put(h, 0, 0, mix(q[2], q[3], F.rud[2]))); }, A = pt(F.rud[0]), B = pt(F.rud[1]), at = A.toArray();
        move('r' + i + s, at, B.sub(A).normalize(), 'rud', s, upright(F, s, at), d.skin ? C.fin : C.top, F.rud[2], 1, [F.rud[0], F.rud[1]].map(f));
      }
    });
    engines(p, d, group);
    return p;
  }
  // flames, propellers, and what damage.js wants to know
  function engines(p, d, group) {
    const slits = ['f117', 'b2', 'b21'].includes(p.kind || p.name);                  // stealth bombers: thin slits, no round pipe and no flame to see
    if (p.real && p.name === 'a10') for (const x of [-1.45, 1.45]) add(group, shared.a10core || (shared.a10core = new THREE.CircleGeometry(0.66, 24)), new THREE.MeshBasicMaterial({ color: 0x07090a, side: THREE.DoubleSide }), { at: [x, 1.33, 2.86], cast: false });      // the model has nothing behind its fans
    if (d.jets && !slits) for (const [x, y, z, r] of d.jets) {
      const m = add(group, flameShape(), M.flame, { at: [x, y, z + (p.real && p.name === 'b1' ? 0.2 : -0.25) * r], cast: false, order: 6 }); p.flames.push(m); m.userData.flat = p.real && p.name === 'f22' ? 0.55 : 1;
      m.add(new THREE.Mesh(glowShape(), M.glow));                 // hot metal deep inside the exhaust
    }
    // Round exhausts get the inside of the F-35's: turbine, tail cone, flame ring, ribbed shield, petals. The F-22's are flat
    if (d.jets && !slits && d.skin !== 'liner' && p.name !== 'f35' && !(p.real && p.name === 'f22')) for (const [x, y, z, r] of d.jets) {
      const k = r / 0.45, deep = p.real && { f16: 0.2, f15: 0.16, mig21: 0.2, typhoon: 0.18 }[p.name] || 0.72;      // some models have a plate close behind the opening: there it is flatter
      add(group, once('burner', g => inside(g)), M.parts, { at: [x, y, z - 0.6 * k * deep - (deep < 0.5 ? 0 : 0.02)], cast: false }).scale.set(k, k, k * deep); if (deep < 0.5) for (const f of p.flames) f.position.z = z + 0.03;      // the glow lies in front of it
    }
    p.flames.forEach((m, i) => { m.userData.r = d.jets[i][3]; m.userData.loose = true; });
    for (const f of p.fans) f.userData.loose = true;
    p.eye = new THREE.Vector3().fromArray(d.eye);
    // for damage.js: where the engines, the pilot and the legs are
    p.rigInfo = () => ({ eye: p.eye, engines: d.jets ? d.jets.map(j => [j[0], j[1], j[2] - 0.6]) : d.pods ? d.pods.flatMap(q => [-1, 1].map(s => [s * q[0], q[1], q[2] + q[3] * 0.4])) : d.props.map(q => [q[0], q[1], q[2] + 0.4]), legs: (p.legs || []).map(l => l.n) });
    if (d.props) p.props = d.props.map(([x, y, z, k]) => { const q = FS.plane.propeller(d.blades); q.group.position.set(x, y, z); q.group.scale.setScalar(k); group.add(q.group); return q; });
    return p;
  }

  // stick, flaps 0..2, afterburner 0..1
  function pose(p, e, a, r, flap, burn, t) {
    shine(p, t);
    const delta = !p.d.stab, fighter = !!p.d.jets;
    for (const { m, axis, kind, s } of p.moving) {
      let v;
      if (kind === 'sweep') { m.quaternion.setFromAxisAngle(axis, s * (68 - (p.sweep ?? 20)) * RAD); continue; }      // the model has its wings swept back
      if (kind === 'f') v = flap * (p.d.skin === 'liner' ? 17 : 15);
      else if (kind === 'a') v = -s * a * 19;
      else if (kind === 'b') v = flap * 10 - s * a * 16 - (delta ? e * 14 : 0);
      else if (kind === 'stab') v = -e * 13 - (fighter ? s * a * 6 : 0);
      else if (kind === 'canard') v = e * 14;
      else v = r * 22;
      m.quaternion.setFromAxisAngle(axis, v * RAD);
    }
    uFlame.uT.value = t % 1000; uFlame.uDay.value = 0.5 + 0.7 * (FS.sky.night || 0);          // pale in sunlight, bright at night
    for (const m of p.flames) {
      const r = m.userData.r, k = p.rig; if (k && k.broken) { if (m.userData.whole !== k.whole) { m.userData.whole = k.whole; const j = p.d.jets && p.d.jets[p.flames.indexOf(m)]; m.userData.gone = !!j && !k.holds(j[0], j[1], j[2] - 0.35); } } else m.userData.gone = false; m.visible = burn > 0.02 && !m.userData.gone; if (m.userData.gone) continue;
      m.scale.set(r, r * m.userData.flat, r * (4 + 9.5 * burn) * (1 + 0.025 * Math.sin(t * 7.3) + 0.02 * Math.sin(t * 11.9)));
      if (FS.sky.heat && p.group.visible && !(p.cold > 0)) FS.sky.heat.push({ m, r, k: 0.45 + 0.55 * burn, len: r * (9 + 9 * burn) });       // the hot air behind it shimmers
    }
  }

  function missileShape(g) {
    g.color('#C9CDCE').rod([0, 0, -1.2], [0, 0, 1.45], 0.065, 0.065, 10);
    g.color('#5B6265').rod([0, 0, -1.45], [0, 0, -1.2], 0.02, 0.065, 10);
    g.color('#C29A2E').rod([0, 0, -0.62], [0, 0, -0.56], 0.0665, 0.0665, 10); g.color('#6B4A2A').rod([0, 0, 0.2], [0, 0, 0.26], 0.0665, 0.0665, 10);
    g.color('#A9AFB1');
    for (const [z0, z1, r] of [[-1.05, -0.8, 0.16], [1.05, 1.42, 0.22]]) g.box(-r, -0.006, z0, r, 0.006, z1).box(-0.006, -r, z0, 0.006, r, z1);
  }
  // ---------- weapons with their true measures: they hang under the planes and turn in the inventory ----------
  // l = length, r = radius of the body, fins = [front of the root, back, half span, how far the tip lies back], in metres from the nose. Hung as an X, as on the real rails
  const STORES = {
    'AIM-9 Sidewinder': { l: 3.0, r: 0.064, fins: [[0.36, 0.62, 0.19, 0.16], [2.5, 2.98, 0.315, 0.3]], tip: 0.1 }, 'AIM-120 AMRAAM': { l: 3.65, r: 0.089, fins: [[1.85, 2.35, 0.24, 0.42], [3.2, 3.5, 0.3, 0.2]], tip: 0.36 },
    'AIM-7 Sparrow': { l: 3.66, r: 0.1, fins: [[1.25, 1.75, 0.5, 0.42], [3.05, 3.45, 0.4, 0.3]], tip: 0.45 }, Skyflash: { l: 3.66, r: 0.1, fins: [[1.25, 1.75, 0.5, 0.42], [3.05, 3.45, 0.4, 0.3]], tip: 0.45 },
    'AIM-54 Phoenix': { l: 4.0, r: 0.19, fins: [[1.6, 3.25, 0.46, 1.1], [3.45, 3.85, 0.46, 0.1]], tip: 0.7 }, 'AGM-65 Maverick': { l: 2.49, r: 0.15, fins: [[0.95, 2.1, 0.36, 0.95], [2.2, 2.42, 0.3, 0.08]], tip: 0.14, eye: true },
    'R-73': { l: 2.93, r: 0.085, fins: [[0.3, 0.5, 0.19, 0.12], [0.55, 0.78, 0.2, 0.14], [2.4, 2.82, 0.255, 0.22]], tip: 0.14 }, 'K-13': { l: 2.83, r: 0.064, fins: [[0.36, 0.62, 0.2, 0.2], [2.35, 2.8, 0.28, 0.3]], tip: 0.1 },
    'R-27': { l: 4.08, r: 0.115, fins: [[0.75, 1.0, 0.2, 0.12], [1.5, 1.95, 0.39, -0.12], [3.35, 3.8, 0.385, 0.3]], tip: 0.5 }, 'Magic 2': { l: 2.75, r: 0.079, fins: [[0.32, 0.5, 0.16, 0.1], [0.55, 0.8, 0.22, 0.16], [2.3, 2.7, 0.33, 0.3]], tip: 0.14 },
    'Super 530D': { l: 3.8, r: 0.131, fins: [[1.5, 3.05, 0.31, 1.0], [3.35, 3.7, 0.45, 0.2]], tip: 0.55 }, 'MICA IR': { l: 3.1, r: 0.08, fins: [[1.0, 2.4, 0.16, 0.5], [2.7, 3.02, 0.28, 0.2]], tip: 0.12 },
    'AGM-84E SLAM': { l: 4.5, r: 0.17, fins: [[1.7, 2.3, 0.45, 0.3], [3.7, 4.15, 0.4, 0.25]], tip: 0.2, eye: true }, 'AGM-142 Have Nap': { l: 4.8, r: 0.265, fins: [[1.0, 1.4, 0.5, 0.2], [3.7, 4.6, 0.75, 0.5]], tip: 0.35, eye: true }, 'Kh-29T': { l: 3.9, r: 0.19, fins: [[0.5, 0.8, 0.36, 0.2], [2.4, 3.6, 0.5, 0.8]], tip: 0.25, eye: true },
    'B61 nuclear bomb': { l: 3.58, r: 0.17, fins: [[2.85, 3.5, 0.29, 0.4]], tip: 0.75 }, Meteor: { l: 3.65, r: 0.089, fins: [[3.2, 3.55, 0.31, 0.2]], tip: 0.4, inlets: true }, ASRAAM: { l: 2.9, r: 0.083, fins: [[2.55, 2.86, 0.225, 0.2]], tip: 0.1 }, 'IRIS-T': { l: 2.94, r: 0.064, fins: [[0.95, 2.2, 0.11, 0.4], [2.55, 2.9, 0.22, 0.2]], tip: 0.1 },
  };
  const KIND = { heat: 'AIM-9 Sidewinder', radar: 'AIM-120 AMRAAM', long: 'AIM-54 Phoenix', ground: 'AGM-65 Maverick', nuke: 'B61 nuclear bomb', tv: 'AGM-65 Maverick' }, storeOf = (kind, name) => STORES[name] || STORES[KIND[kind]];
  // Half the height and width it takes, hanging as an X
  const reach = (kind, name, kg) => { if (kind === 'bomb' || kind === 'laser') return (kind === 'laser' ? 0.25 : 0.2) * Math.cbrt((kg || 227) / 227) * 1.02; const q = storeOf(kind, name); return Math.max(q.r + 0.04, Math.max(...q.fins.map(f => f[2])) * 0.72); };
  function fin(g, a, z0, z1, r, half, back, thin) {                                        // one flat fin at angle a, both sides
    const c = Math.cos(a), s = Math.sin(a), u = -s * thin, v = c * thin, tipA = z0 + (back > 0 ? back : 0), tipB = Math.max(tipA + 0.05, back > 0 ? z1 : z1 + back), p = [[r, z0], [half, tipA], [half, tipB], [r, z1]].map(([d, z]) => [c * d, s * d, z]);
    g.poly(p.map(q => [q[0] + u, q[1] + v, q[2]]).reverse()); g.poly(p.map(q => [q[0] - u, q[1] - v, q[2]]));
  }
  function storeShape(g, kind, name) {
    const q = storeOf(kind, name), z = v => v - q.l / 2, land = kind === 'ground' || kind === 'tv', X = [0.25, 0.75, 1.25, 1.75].map(k => k * Math.PI), n = 14, ringAt = (v, r) => { const a = []; for (let i = 0; i < n; i++) { const t = i / n * Math.PI * 2; a.push([Math.cos(t) * r, Math.sin(t) * r, z(v)]); } return a; };
    g.color(q.eye || q.tip < 0.13 ? '#1E2427' : '#D9D5C8').loft([ringAt(0, q.eye ? q.r * 0.55 : 0.006), ringAt(q.tip * 0.4, q.r * (q.eye ? 0.86 : 0.55)), ringAt(q.tip, q.r)], {});
    g.color(land ? '#6B7257' : '#D3D7D6').loft([ringAt(q.tip, q.r), ringAt(q.l - 0.06, q.r)], {}).color('#3B4043').loft([ringAt(q.l - 0.06, q.r), ringAt(q.l, q.r * 0.8)], {}).color('#1A1D1F').poly(ringAt(q.l - 0.004, q.r * 0.81)).poly(ringAt(q.l - 0.004, q.r * 0.81).reverse());      // the tail is closed, seen from either side
    g.color('#54483C').poly(ringAt(q.l + 0.002, q.r * 0.5)).poly(ringAt(q.l + 0.002, q.r * 0.5).reverse());
    for (const [at, w, c] of [[q.tip + 0.05, 0.05, '#4A5154'], [q.l * 0.33, 0.05, '#C9A227'], [q.l * 0.62, 0.05, '#6B3F22']]) g.color(c).loft([ringAt(at, q.r + 0.0015), ringAt(at + w, q.r + 0.0015)], {});
    g.color(land ? '#7C8366' : '#AEB4B5'); for (const [a, b, half, back] of q.fins) for (const t of X) fin(g, t, z(a), z(b), q.r * 0.9, half, back, 0.006);
    if (q.inlets) for (const s of [-1, 1]) g.color('#C2C7C6').box(s * 0.1 - 0.045, -0.13, z(1.7), s * 0.1 + 0.045, -0.03, z(3.4)).color('#15181A').box(s * 0.1 - 0.038, -0.125, z(1.69), s * 0.1 + 0.038, -0.036, z(1.72));
  }
  function guidedShape(g) {                                                        // a plain bomb with a seeker, steering fins and a longer tail; 227 kg
    bombShape(g); g.color('#2A2F31').rod([0, 0, -1.62], [0, 0, -1.4], 0.03, 0.06, 12).color('#565E48').rod([0, 0, -1.4], [0, 0, -1.02], 0.06, 0.075, 12); g.color('#6D745A');
    for (const k of [0.25, 0.75, 1.25, 1.75]) { fin(g, k * Math.PI, -1.36, -1.14, 0.05, 0.19, 0.12, 0.006); fin(g, k * Math.PI, 0.62, 1.2, 0.07, 0.25, 0.34, 0.007); }
  }
  // Two pods with two machine guns each, for planes that have no guns of their own. busy: places along the wing that are taken
  function gunPods(G, name, low, chord, from, tip, busy) {
    materials();
    let x = from; for (let i = 0; i < 40 && busy.some(b => Math.abs(b - x) < 0.42); i++) x += 0.05; if (x > 0.85 * tip) x = from; const c = chord(x) || [-0.8, 0.8], z = c[0] + 0.25 * (c[1] - c[0]); let y = low(x, z); if (!(y < 8)) y = 0; const at = [], made = [];
    for (const s of [-1, 1]) {
      made.push(add(G, build(g => {
        const ring = (q, r) => { const a = []; for (let i = 0; i < 16; i++) { const t = i / 16 * Math.PI * 2; a.push([Math.cos(t) * r * 1.25, Math.sin(t) * r, q]); } return a; };
        g.color('#5B646A').loft([ring(-0.62, 0.05), ring(-0.5, 0.115), ring(-0.2, 0.13), ring(0.45, 0.13), ring(0.85, 0.03)], { capA: true, capB: true }).color('#7D868B').box(-0.03, 0.08, -0.25, 0.03, 0.3, 0.4);
        for (const q of [-0.07, 0.07]) g.color('#23272A').rod([q, 0, -0.98], [q, 0, -0.45], 0.022, 0.026, 10).color('#8A9194').rod([q, 0, -0.8], [q, 0, -0.55], 0.036, 0.036, 10).color('#060707').rod([q, 0, -0.985], [q, 0, -0.975], 0.013, 0.013, 8);
      }), M.parts, { at: [s * x, y - 0.27, z] })); for (const q of [-0.07, 0.07]) at.push([s * x + q, y - 0.27, z - 1.0]);
    }
    FS.arms.pods(name, at); return made;
  }
  // Gun pods for an enemy: it is built without racks
  function podsFor(p, name) {
    const d = p.d, K = FS.flight.SPECS[name][0], tip = p.real ? d.model.tip[0] : d.wing.b[0]; if (!d || !d.wing) return;
    p.guns = gunPods(p.group, name, (x, z) => under(d, x, z), x => p.real ? d.chord(x) : (t => t && [t[2], t[3]])(span(d.wing)(x)), Math.max(0.2 * tip, d.props && d.props.length ? Math.max(...d.props.map(q => Math.abs(q[0]) + q[3] * 0.86)) + 0.3 : 1), tip, [Math.abs(K.WHEELS[1].x)]);
  }
  const podShape = g => { const ring = (q, r) => { const a = []; for (let i = 0; i < 16; i++) { const t = i / 16 * Math.PI * 2; a.push([Math.cos(t) * r * 1.25, Math.sin(t) * r, q]); } return a; }; g.color('#5B646A').loft([ring(-0.62, 0.05), ring(-0.5, 0.115), ring(-0.2, 0.13), ring(0.45, 0.13), ring(0.85, 0.03)], { capA: true, capB: true }); for (const q of [-0.07, 0.07]) g.color('#23272A').rod([q, 0, -0.98], [q, 0, -0.45], 0.022, 0.026, 10); };
  const storeGeo = (kind, name) => kind === 'pod' ? once('gunpod', podShape) : kind === 'bomb' ? once('bomb', bombShape) : kind === 'laser' ? once('guided', guidedShape) : once('store' + (STORES[name] ? name : kind), g => storeShape(g, kind, name));
  // Guns, flares and the jammer have no body under the wing: these are for the inventory only
  function gunShape(g, mm, turning) {
    const k = mm / 20, L = 1.9;
    if (turning) { g.color('#8B9194'); for (let i = 0; i < 6; i++) { const t = i / 6 * Math.PI * 2, x = Math.cos(t) * 0.085 * k, y = Math.sin(t) * 0.085 * k; g.color('#747B7E').rod([x, y, -L / 2 - 0.1], [x, y, 0.25], 0.028 * k, 0.028 * k, 8).color('#0D0F10').rod([x, y, -L / 2 - 0.105], [x, y, -L / 2 - 0.098], 0.019 * k, 0.019 * k, 8); } g.color('#5B6265'); for (const z of [-0.85, -0.4, 0.02]) g.rod([0, 0, z], [0, 0, z + 0.05], 0.135 * k, 0.135 * k, 18); g.color('#7F878A').rod([0, 0, 0.2], [0, 0, 0.62], 0.17 * k, 0.17 * k, 18).color('#50575A').rod([0, 0, 0.62], [0, 0, 0.8], 0.15 * k, 0.1 * k, 18); g.color('#9A7B32').rod([0.02, -0.33 * k, 0.12], [0.02, -0.33 * k, 0.95], 0.2 * k, 0.2 * k, 18); }
    else { g.color('#747B7E').rod([0, 0, -1.05], [0, 0, 0.2], 0.036 * k, 0.05 * k, 14).color('#3C4245').rod([0, 0, -1.2], [0, 0, -1.02], 0.056 * k, 0.056 * k, 14).color('#0D0F10').rod([0, 0, -1.206], [0, 0, -1.198], 0.03 * k, 0.03 * k, 12); g.color('#7F878A').box(-0.09 * k, -0.1 * k, 0.15, 0.09 * k, 0.1 * k, 0.95).color('#50575A').box(-0.07 * k, 0.1 * k, 0.3, 0.07 * k, 0.15 * k, 0.75); g.color('#9A7B32'); for (let i = 0; i < 7; i++) g.rod([0.1 * k + i * 0.055 * k, -0.02 - i * i * 0.006, 0.38], [0.1 * k + i * 0.055 * k, -0.02 - i * i * 0.006, 0.66], 0.022 * k, 0.022 * k, 8); }
  }
  function flareShape(g) { g.color('#6F767A').box(-0.5, -0.28, -0.32, 0.5, 0.12, 0.32); for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) { const x = -0.38 + i * 0.19, z = -0.2 + j * 0.2, up = (i + j) % 3 === 0 ? 0.14 : 0; g.color('#D8D2BF').rod([x, 0.1, z], [x, 0.16 + up, z], 0.068, 0.068, 12).color((i + j) % 3 === 0 ? '#E86A2C' : '#A8352A').rod([x, 0.16 + up, z], [x, 0.18 + up, z], 0.07, 0.06, 12); } }
  function jamShape(g) { g.color('#8A9196').rod([0, 0, -0.9], [0, 0, 0.9], 0.2, 0.2, 18).color('#D8D3C4').rod([0, 0, -1.25], [0, 0, -0.9], 0.05, 0.2, 18).rod([0, 0, 0.9], [0, 0, 1.2], 0.2, 0.06, 18); g.color('#3C4245'); for (const z of [-0.6, 0, 0.6]) g.box(-0.03, 0.18, z - 0.07, 0.03, 0.42, z + 0.07); }
  const icon = (kind, name, mm, turning) => kind === 'gun' ? once('gun' + mm + (turning ? 'r' : ''), g => gunShape(g, mm, turning)) : kind === 'flare' ? once('flares', flareShape) : kind === 'jam' ? once('jam', jamShape) : storeGeo(kind, name);
  function bombShape(g) {                                                          // 227 kg; others are scaled
    const st = [[-1.12, 0.01], [-1.0, 0.07], [-0.75, 0.125], [-0.4, 0.138], [0.2, 0.138], [0.6, 0.1], [0.95, 0.055]], ringAt = ([z, r]) => { const a = []; for (let i = 0; i < 12; i++) { const t = i / 12 * Math.PI * 2; a.push([Math.cos(t) * r, Math.sin(t) * r, z]); } return a; };
    g.color('#4F5838').loft(st.map(ringAt), {}).poly(ringAt([0.945, 0.056])).poly(ringAt([0.945, 0.056]).reverse()); g.color('#C2A02E').rod([0, 0, -0.7], [0, 0, -0.64], 0.133, 0.134, 12);
    g.color('#454D33'); for (let i = 0; i < 4; i++) { const t = i / 4 * Math.PI * 2 + Math.PI / 4, c = Math.cos(t), s = Math.sin(t); for (const q of [[0, 1, 2, 3], [3, 2, 1, 0]]) { const p = [[c * 0.05, s * 0.05, 0.6], [c * 0.2, s * 0.2, 0.78], [c * 0.2, s * 0.2, 1.05], [c * 0.05, s * 0.05, 1.05]]; g.poly(q.map(k => p[k])); } }
  }
  const bomb = () => { materials(); return { geometry: once('bomb', bombShape), material: M.parts }; };
  const missile = () => { materials(); return { geometry: once('missile', missileShape), material: M.parts }; };

  // ---------- the player's own plane: adds legs, weapons and a cockpit ----------
  function tyre(g, r, w, x0) {
    const rg = (x, k) => { const a = []; for (let i = 0; i < 20; i++) { const q = i / 20 * Math.PI * 2; a.push([x0 + x, Math.cos(q) * k, Math.sin(q) * k]); } return a; };
    g.color('#202122').loft([rg(-w / 2, r * 0.6), rg(-w / 2, r * 0.9), rg(-w * 0.3, r), rg(w * 0.3, r), rg(w / 2, r * 0.9), rg(w / 2, r * 0.6)], { capA: true, capB: true });
    g.color('#C5C9CA').rod([x0 - w * 0.52, 0, 0], [x0 + w * 0.52, 0, 0], r * 0.55, r * 0.55, 12);
  }
  let t = 0;
  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), AX = new THREE.Vector3(1, 0, 0);
  // bare = for a look from outside only: without the cockpit, which takes most of the time
  function create(scene, name, bare) {
    const P = body(name), K = FS.flight.SPECS[name][0], d = P.d, G = P.group; P.name = name;
    P.legs = P.real ? K.WHEELS.map((w, i) => {                     // legs and wheels of the model; every axle turns by itself
      const m = d.model, l = m.parts.find(q => q.k === 'leg' && q.leg === i), W = m.parts.filter(q => q.k === 'wheel' && q.leg === i), at = l ? l.at : W.length ? [W[0].at[0], W[0].at[1] + 1, W[0].at[2]] : [w.x, w.y + 1, w.z], n = node(G, at);
      const bare = plainOf('real' + name, m); if (l) add(n, l.geo, bare); const wheels = W.map(q => add(n, q.geo, bare, { at: q.at.map((v, c) => v - at[c]) }));
      return { n, wheels, wheel: wheels[0] || n, y: at[1], fold: i ? (d.skin ? 0 : -80) : 85, side: i && d.skin ? Math.sign(w.x) * -85 : 0 };
    }) : K.WHEELS.map((w, i) => {
      const len = (-w.y - w.r) * (d.skin === 'light' && !K.RETRACT ? 0.62 : 0.55), at = [w.x * (d.skin === 'liner' ? 0.92 : d.skin ? 0.75 : 0.55), w.y + w.r + len, w.z - (i ? 0.1 : 0)];
      const n = node(G, at), end = [w.x - at[0], -len, w.z - at[2]], k = w.r / 0.33, pair = d.skin === 'liner' ? [-w.r * 0.62, w.r * 0.62] : [0];
      add(n, build(g => {
        g.color('#C9CCCC').rod([0, 0.15 * k, 0], end, 0.07 * k, 0.05 * k, 8);
        if (K.RETRACT) g.color('#8F9597').rod([0, 0, 0.35 * k], [end[0] * 0.7, end[1] * 0.7, end[2] * 0.7], 0.035 * k, 0.035 * k, 6);
      }), M.parts);
      const wheel = add(n, build(g => { for (const x of pair) tyre(g, w.r, w.r * (d.skin === 'liner' ? 0.75 : 0.66), x); }), M.parts, { at: end });
      add(n, build(g => {                                                       // links, brake line, doors, landing light; the 747 has a second pair of wheels
        g.color('#A8ADAE').rod([0, end[1] * 0.45, end[2] * 0.45 + 0.09 * k], [end[0] * 0.75, end[1] * 0.72, end[2] * 0.75 + 0.2 * k], 0.022 * k, 0.022 * k, 6).rod([end[0] * 0.75, end[1] * 0.72, end[2] * 0.75 + 0.2 * k], [end[0], end[1] * 0.95, end[2] + 0.06 * k], 0.022 * k, 0.022 * k, 6);
        g.color('#1B1D1E').rod([0.05 * k, 0, 0.05 * k], [end[0] + 0.05 * k, end[1] * 0.92, end[2] + 0.05 * k], 0.009 * k, 0.009 * k, 5);
        if (K.RETRACT && i && d.skin) { g.color('#D5D8D8'); const s = i ? Math.sign(w.x) : 0, l = len * 0.55; if (i) g.box(s * 0.2 * k - 0.012 * k, -l, -0.5 * k, s * 0.2 * k + 0.012 * k, 0.1 * k, 0.5 * k); else for (const q of [-1, 1]) g.box(q * 0.26 * k - 0.01 * k, -l * 0.6, -0.5 * k, q * 0.26 * k + 0.01 * k, 0.1 * k, 0.5 * k); }
        if (!i) g.color('#F4F2E6').rod([0, end[1] * 0.4, end[2] * 0.4 - 0.1 * k], [0, end[1] * 0.4, end[2] * 0.4 - 0.15 * k], 0.07 * k, 0.085 * k, 12);
        if (i && (name === 'b747' || d.bogie)) { const m = new THREE.Matrix4().makeTranslation(end[0], end[1], end[2] + w.r * 2.15); g.at(m); for (const x of pair) tyre(g, w.r, w.r * 0.75, x); g.at(null); g.color('#8F9597').rod(end, [end[0], end[1], end[2] + w.r * 2.15], 0.1, 0.1, 8); }
      }), M.parts);
      return { n, wheel, y: at[1], fold: i ? (d.skin ? 0 : -80) : 85, side: i && d.skin ? Math.sign(w.x) * -85 : 0 };
    });
    // wheel wells: where the leg swings through, as long and wide as the leg and its wheel
    const paint = FS.surfaces.lin(d.look ? d.look[1] : d.colors ? d.colors[0] : '#B5BABC');
    P.bays = K.RETRACT ? K.WHEELS.map((w, i) => {
      const l = P.legs[i], a = l.n.position, len = a.y - w.y + w.r, wide = w.r * (d.skin === 'liner' ? 1.5 : 1.15), back = i ? 1 : -1;
      if (l.side) { const s = Math.sign(w.x), x = [a.x + s * 0.1, a.x - s * Math.min(len, Math.abs(a.x) - 0.06)]; return doors(P, d, Math.min(...x), Math.max(...x), a.z - w.r * 1.3, a.z + w.r * (d.bogie || name === 'b747' ? 3.4 : 1.3), paint); }
      const z = [a.z - back * w.r * 0.5, a.z + back * len]; return doors(P, d, a.x - wide * 0.8, a.x + wide * 0.8, Math.min(...z), Math.max(...z), paint);
    }) : [];
    // Weapons: hung under the wings, or kept inside behind doors when the plane has a bay
    if (d.inside || d.jets && !(d.racks || []).length) { const z = d.wing.a[2] + (d.wing.a[3] - d.wing.a[2]) * 0.22; P.store = doors(P, d, -0.62, 0.62, z - 1.9, z + 1.9, paint); P.storeAt = z; }
    if (K.VTOL && P.real && name === 'f35') P.vt = liftFan(P, paint);
    // One pair of places for every two things on board (arms.js), from the outside in; in a bay they are out of sight.
    // Each place is as wide as what hangs there, keeps clear of its neighbour and of the wheels
    const tip = P.real ? d.model.tip[0] : d.wing.b[0], A = FS.arms && FS.arms.of(name, true), load = A && !P.store ? A.load : [], spots = [], free = [];
    for (const [kind, n, label, kg, where] of load) if (!where) for (let k = 0; k < Math.ceil(n / 2); k++) free.push({ kind, half: reach(kind, label, kg), x: 0 });
    if (free.length) {
      const gear = K.RETRACT ? Math.abs(K.WHEELS[1].x) : -9, wide = K.WHEELS[1].r * 0.7 + 0.12, end = (load.some(l => l[4] === 'tip') ? 0.8 : 0.88) * tip, need = free.reduce((q, f) => q + 2 * f.half + 0.14, 0), from = { b52: 3, f16: 2.3, gripen: 2.1, f4: 4.34 }[name] || Math.max(0.27 * tip, 1.15), air = free.length > 1 ? clamp((Math.min(end, from + free.length * 1.6) - from - need) / (free.length - 1), 0, 1.1) : 0;
      // F-16, Gripen and F-4: the models have fuel tanks further in
      let x = free.length > 1 ? from : Math.max(from, 0.45 * tip) - free[0].half;
      {                                                          // the inmost place starts where the wing is free of the body and the intakes
        const h = free[free.length - 1].half, c = P.real ? d.chord(from + h) || [-1, 1] : [d.wing.a[2], d.wing.a[3]], mid = mix(c[0], c[1], 0.3) + 0.3;
        for (let q = 0; q < 14; q++) { let jump = 0; for (const b of [-1.1, -0.6, 0, 0.6, 1.1]) { const u = under(d, x, mid + b), v = under(d, x + 2 * h, mid + b); if (u < 8) jump = Math.max(jump, (v < 8 ? v : under(d, x + 2 * h, mid)) - u); } if (jump < 0.3) break; x += 0.1; }
      }
      for (let i = free.length - 1; i >= 0; i--) { const f = free[i]; let c = x + f.half; if (Math.abs(c - gear) < wide + f.half) c = gear + wide + f.half; f.x = c; x = c + f.half + 0.14 + air; }
      const over = free[0].x + free[0].half - end; if (over > 0) for (const f of free) if (f.x > gear + wide) f.x -= over * (f.x - gear) / Math.max(free[0].x - gear, 0.1);
    }
    let pair = 0;
    for (const [kind, n, label, kg, where] of load) for (let q = 0; q < n; q++) {
      const s = q & 1 ? 1 : -1, k = q >> 1, own = Array.isArray(where) ? where[Math.min(k, where.length - 1)] : where, rail = own === 'tip', half = reach(kind, label, kg);
      let x = s * (rail ? tip : Array.isArray(own) ? own[0] : where ? 0.45 * tip : free[pair + k].x), z = 0;
      const t = P.real ? null : span(d.wing)(Math.min(Math.abs(x), d.wing.b[0])), c = t ? [t[2], t[3]] : d.chord(rail ? x * 0.97 : x) || [-1, 1];
      if (Array.isArray(own)) { z = own[1]; if (!own[0]) x = 0; if (!own[0]) z = s < 0 ? -3.2 : 1.6; } else if (rail) z = (P.real ? d.model.tip[2] : c[0]) + 0.2; else z = mix(c[0], c[1], 0.3) + 0.3;
      const big = kind === 'bomb' || kind === 'laser', y0 = rail ? (P.real ? d.model.tip[1] : t[1]) : under(d, x, z);
      let y = y0 > 8 ? -0.35 : y0; if (!rail) { const long = kind === 'bomb' || kind === 'laser' ? 1.2 : 1.9; for (let a = -1; a <= 1.01; a += 0.125) for (let b = -1; b <= 1; b += 0.2) { const u = under(d, x + a * half, z + b * long); if (u < 8 && u > y0 - (Array.isArray(own) ? own[0] ? 0.5 : 1 : 0.85)) y = Math.min(y, u); } }      // the lowest skin above it
      const deep = rail ? 0.02 : half + (big ? 0.12 : Array.isArray(own) && Math.abs(x) < 1.6 ? own[0] ? 0.03 : 0.2 : 0.08), at = [x + (rail ? s * 0.13 : 0), y - deep, z];
      const m = add(G, storeGeo(kind, label), M.parts, { at }); if (big) m.scale.setScalar(Math.cbrt((kg || 227) / 227));
      if (own === 'own') m.userData.own = true;
      if (!rail && own !== 'own' && y0 > 8) add(G, build(g => g.color(d.look && d.look[1] || '#7D868B').box(-0.5, -0.04, -0.6, 0.5, 0.04, 0.6)), M.parts, { at: [x - s * 0.5, at[1], z] });             // no skin above it: held at the side of the body
      if (!rail && own !== 'own' && y0 < 8) { const h = deep + (y0 > 8 ? 0 : y0 - y) + 0.04; (P.pylons = P.pylons || []).push(add(G, build(g => { const L = big ? 0.75 : 0.95, W = d.jets || d.pods ? 0.065 : 0.045, sole = (yy, b) => [[0, yy, b - L], [W, yy, b - L * 0.55], [W, yy, b + L * 0.35], [0, yy, b + L * 0.9], [-W, yy, b + L * 0.35], [-W, yy, b - L * 0.55]]; g.color(d.look && d.look[1] || '#7D868B').loft([sole(0.02, 0), sole(h, 0.12)], { capA: true, capB: true }); }), M.parts, { at })); }             // the pylon stays when the weapon has gone
      if (q === n - 1 && !where) pair += Math.ceil(n / 2);
      spots.push(m);
    }
    // The models show no guns on many jets: barrels in a small housing, exactly where the shells come out
    if (A && A.gun && !A.gun.pod && (d.jets || d.pods) && name !== 'a10') for (const q of FS.arms.parts(A.gun)) for (const [x, y, z] of q.at) add(G, build(g => {
      const k = q.mm / 20, R = 0.085 * Math.sqrt(k) + 0.03, rg = (zz, r) => { const a = []; for (let i = 0; i < 16; i++) { const t = i / 16 * Math.PI * 2; a.push([Math.cos(t) * r, Math.sin(t) * r, zz]); } return a; };
      g.color('#4A5054').loft([rg(0.1, R * 0.86), rg(0.16, R), rg(0.7, R), rg(1.5, 0.01)], {}).color('#0A0B0C').loft([rg(0.12, R * 0.85), rg(0.121, R * 0.85)], { capA: true });
      if (q.spin) for (let i = 0; i < 6; i++) { const t = i / 6 * Math.PI * 2, X = Math.cos(t) * 0.052, Y = Math.sin(t) * 0.052; g.color('#8A9194').rod([X, Y, 0], [X, Y, 0.3], 0.018, 0.018, 7).color('#060707').rod([X, Y, -0.003], [X, Y, 0.002], 0.011, 0.011, 7); }
      else g.color('#8A9194').rod([0, 0, -0.12], [0, 0, 0.3], 0.03 * k, 0.036 * k, 12).color('#060707').rod([0, 0, -0.124], [0, 0, -0.118], 0.018 * k, 0.018 * k, 10);
    }), M.parts, { at: [x, y, z], cast: false });
    if (A && A.gun && A.gun.pod) { const [x, y, z] = A.gun.at[0]; add(G, build(g => { g.color('#8A9196').rod([0, 0, 0.35], [0, 0, 3.6], 0.27, 0.27, 16).rod([0, 0, 0], [0, 0, 0.35], 0.14, 0.27, 16).rod([0, 0, 3.6], [0, 0, 4.4], 0.27, 0.06, 16); g.color('#2B2E30').rod([0, 0, -0.25], [0, 0, 0.05], 0.09, 0.09, 12); g.color('#7D868B').box(-0.05, 0.2, 1.2, 0.05, 0.75, 2.6); }), M.parts, { at: [x, y, z] }); }
    P.racks = spots;
    if (A && A.gun && !FS.arms.PLANES[name]) P.guns = gunPods(G, name, (x, z) => under(d, x, z), x => P.real ? d.chord(x) : (t => t && [t[2], t[3]])(span(d.wing)(x)), Math.max(0.2 * tip, d.props && d.props.length ? Math.max(...d.props.map(q => Math.abs(q[0]) + q[3] * 0.86)) + 0.3 : 1), tip, spots.map(m => Math.abs(m.position.x)).concat(Math.abs(K.WHEELS[1].x)));
    // where things hang, for combat.js: number i, counted through the whole load
    P.arms = P.racks.length ? { out: true, at: i => P.racks[clamp(i, 0, P.racks.length - 1)].position } : P.store ? { at: i => v3.set(i % 2 ? 0.32 : -0.32, under(d, 0.3, P.storeAt) - 0.25, P.storeAt - 0.6 + (i >> 1) % 3 * 0.6) } : undefined;
    // cockpit, placed from the pilot's eye
    P.brakes = brakePanels(P, d, (d.look ? d.look[0] : '#6B757B').slice(1));
    P.now = { e: 0, a: 0, r: 0, f: 0, b: 0, open: 1, hy: 0, hp: 0 };                  // what the moving parts show; they chase the controls
    P.dash = node(G, d.eye); P.dash.name = 'cockpit';
    P.inside = bare ? { update() {} } : FS.cockpit.create(name, P.dash);
    // Tail hook: a striped bar under the tail that swings down on the way in to a carrier (FS.hook)
    if (K.jet && !K.liner && d.body) {
      const z = d.model ? d.model.hi[2] * 0.62 : d.body[d.body.length - 1][0] * 0.62, y0 = d.low ? d.low(0, z) : -9, y = y0 > -8 && y0 < 8 ? y0 : -0.5, l = clamp((K.GEAR_H || 2) * 1.25, 1.8, 3.4), n = node(G, [0, y + 0.05, z]);
      P.hook = add(n, once('hook' + l.toFixed(1), g => { for (let i = 0; i < 6; i++) g.color(i & 1 ? '#1B1D1F' : '#E8E4D8').rod([0, 0, l * i / 6], [0, 0, l * (i + 1) / 6], 0.055, 0.055, 8); g.color('#4A4F52').box(-0.13, -0.16, l - 0.12, 0.13, 0.06, l + 0.12); }), M.parts, { cast: false }); P.hook.visible = false; P.hook.userData.loose = true; n.userData.loose = true;
    }
    G.visible = false;
    scene.add(G);
    P.update = (S, dt, cockpit) => update(P, S, dt, cockpit);
    return P;
  }

  const NOBOX = [[1, 1, 1], [-1, -1, -1]];
  const ease = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
  function update(P, S, dt, cockpit) {
    t += dt;
    const K = S.spec, G = P.group, d = P.d;
    G.position.set(S.p.x - FS.origin.x, S.p.y, S.p.z - FS.origin.z);
    G.quaternion.set(S.q.x, S.q.y, S.q.z, S.q.w);
    for (const f of P.fans) f.rotation.z -= dt * (S.crashed ? 0 : 3 + 22 * S.eng);
    // Hydraulics are quick but not instant
    const N = P.now, to = (k, v, rate) => { N[k] += (v - N[k]) * (1 - Math.exp(-dt * rate)); return N[k]; };
    to('e', S.e, 13); to('a', S.a, 13); to('r', S.r, 11); to('f', S.flapPos, 6);
    const landed = S.onGround && S.thr < 0.05 && S.tas > 8, lift = landed && K.liner ? 1 : !S.onGround && S.brake > 0 && K.AB ? 0.75 : 0;
    to('b', lift, lift > N.b ? 7 : 4);
    for (const q of P.brakes) { const k = clamp(N.b + (q.s && !S.onGround ? Math.max(0, q.s * N.a) * 0.45 : 0), 0, 1); q.m.quaternion.setFromAxisAngle(q.axis, -q.most * RAD * k); if (P.real) q.m.visible = k > 0.015; }          // shut, the skin of the model itself is there: no patch in another shade
    // canopy: open while parked with the engine off
    if (P.canopy) {
      const parked = S.onGround && S.tas < 0.5 && S.eng < 0.04 && !S.crashed; N.open += clamp((parked ? 1 : 0) - N.open, -dt * 0.55, dt * 0.35);
      const w = N.open * N.open * (3 - 2 * N.open) * (d.jets ? 0.62 : 0.5), c = d.canopy, hinge = v1.set(0, c[c.length - 1][2], c[c.length - 1][0]);
      for (const m of [P.canopy, P.frame]) { m.quaternion.setFromAxisAngle(AX, w); m.position.copy(hinge).sub(v2.copy(hinge).applyQuaternion(m.quaternion)); }
      to('hy', clamp(-S.a * 0.5 - S.r * 0.4, -0.8, 0.8), 5); to('hp', clamp(S.e * 0.35 + (S.g - 1) * -0.02, -0.4, 0.4), 5); P.head.rotation.set(N.hp, N.hy, 0);
    }
    P.sweep = 20 + 48 * ease(((S.mach || 0) - 0.65) / 0.3) * (S.onGround ? 0 : 1); P.sweep = P.sweepWas = (P.sweepWas ?? 20) + clamp(P.sweep - (P.sweepWas ?? 20), -dt * 7.5, dt * 7.5);       // 7.5 degrees a second
    pose(P, N.e, N.a, N.r, N.f, S.crashed || !K.TAB ? 0 : clamp((S.eng - 0.8) / 0.2, 0, 1), t);
    if (P.vt) moveFan(P, S, dt, cockpit);
    P.legs.forEach((l, i) => {
      // the nose leg leads, all ease in and out
      const g = S.gearPos, bay = P.bays[i];
      if (bay) swing(bay, l.side ? Math.min(ease(g / 0.22), 1 - ease((g - 0.84) / 0.16)) : ease(g / 0.22));      // doors first; those of airliners shut again behind the leg
      const u = K.RETRACT ? clamp((g - (i ? 0.2 : 0.14)) / 0.66, 0, 1) : 1, k = u * u * (3 - 2 * u), press = clamp((S.wheelLoad[i] || 0) / (K.LEG_K * (i ? 1 : K.NOSE_K)) * 0.75, 0, K.LEG_X * 1.8);
      l.n.visible = k > 0.03 && !(cockpit && i === 0 && d.jets);          // the nose leg would show through the floor
      l.n.rotation.set(l.fold * RAD * (1 - k), i === 0 && S.onGround ? -S.r * 0.35 : 0, l.side * RAD * (1 - k));
      l.n.position.y = l.y + press;
      if (l.wheels) for (const w of l.wheels) w.rotation.x = -S.wheelSpin; else l.wheel.rotation.x = -S.wheelSpin;
    });
    if (P.bays && P.bays[0] && d.jets) { const b = P.bays[0]; for (const { m } of b.leaves) m.visible = !cockpit && b.k > 0.004; b.hole.visible = !cockpit && b.k > 0.01; }   // nose doors, seen from the seat, too
    const left = FS.combat.armed ? FS.combat.missiles : 0;
    if (P.guns) for (const m of P.guns) m.visible = FS.combat.armed && !FS.combat.gunOff;
    for (let i = 0; i < P.racks.length; i++) P.racks[i].visible = FS.combat.armed && !P.racks[i].userData.own && FS.combat.hangs(i);
    if (P.store) {                                                              // the bay opens for a shot and shuts again
      if (P.was > left) P.bayT = 1.5; P.was = left; P.bayT = Math.max(0, (P.bayT || 0) - dt);
      P.bayK = clamp((P.bayK || 0) + (P.bayT > 0.35 ? dt * 7 : -dt * 2.4), 0, 1); swing(P.store, P.bayK);
    }
    if (K.CHUTE) {                                                              // brake parachute, trailing from the tail
      const c = S.chute || 0; if (c > 0 && !P.chute) { P.chute = add(G, once('chute', g => { const n = 16, R = [[0.3, 7.4], [1.2, 7.2], [1.9, 6.6], [2.1, 5.8]], cols = ['#E8E4D8', '#D9682A'].map(FS.surfaces.lin), p = (i, k) => { const t = i / n * Math.PI * 2; return [Math.cos(t) * R[k][0], Math.sin(t) * R[k][0], R[k][1]]; }; for (let k = 0; k < 3; k++) for (let i = 0; i < n; i++) { g.k = cols[(i >> 1) % 2]; const q = [p(i, k), p(i + 1, k), p(i + 1, k + 1), p(i, k + 1)]; g.poly(q); g.poly(q.slice().reverse()); } g.color('#CFCBBE'); for (let i = 0; i < n; i += 2) g.rod([0, 0, 0], p(i, 3), 0.015, 0.015, 3); }), M.parts, { at: P.real ? sternOf(d.model) : [0, 0.3, d.body[d.body.length - 1][0]] }); P.chute.userData.loose = true; }
      if (P.chute) { P.chute.visible = c > 0.02; const w = (0.15 + 0.85 * c) * (K.CHUTE > 60 ? 1.7 : 1) * (1 + 0.03 * Math.sin(t * 13)); P.chute.scale.set(w, w, (0.5 + 0.5 * c) * (K.CHUTE > 60 ? 1.6 : 1.2)); P.chute.rotation.set(0.05 * Math.sin(t * 3.1), 0.05 * Math.sin(t * 2.3), 0); }
    }
    if (P.props) for (const q of P.props) q.update(S.crashed ? 0 : S.rpm, dt, cockpit);
    P.dash.visible = !!cockpit;
    if (P.hook) { P.hookK = (P.hookK || 0) + ((FS.hook ? 1 : 0) - (P.hookK || 0)) * (1 - Math.exp(-dt * 2.5)); P.hook.visible = P.hookK > 0.03; P.hook.rotation.x = 0.72 * P.hookK; }
    P.unlit = !!FS.unlit;
    P.cold = S.eng > 0.12 && !S.crashed ? 0 : 1;
    if (P.cut) { const D = DECK[P.name], e = P.d.eye, b = cockpit ? P.cut.box : D ? [[-D[0], e[1] + D[1], e[2] + D[3]], [D[0], e[1] + D[2], e[2] + D[4]]] : NOBOX; P.cut.lo.fromArray(b[0]); P.cut.hi.fromArray(b[1]); }
    // After a hit the hull has a dark inside, to be seen through the holes. From the seat it would close round the pilot; there only wings and flaps keep it
    for (const m of P.group.children) for (const q of m.children) if (q.userData.hollow) q.visible = !cockpit || P.moving.some(o => o.m === m);
    if (P.back) P.back.visible = !!cockpit;
    if (P.real) for (const m of P.hide) m.visible = !cockpit && !(P.empty && m === P.lid);
    if (P.crew) { const k = 1 - Math.exp(-dt * 5), hy = clamp(-S.a * 0.5 - S.r * 0.4, -0.8, 0.8), hp = clamp(S.e * 0.35 + (S.g - 1) * -0.02, -0.4, 0.4); for (const m of P.crew) { m.visible = !cockpit && !P.empty; if (m.userData.head) { m.rotation.y += (hy - m.rotation.y) * k; m.rotation.x += (hp - m.rotation.x) * k; } } }
    if (P.pilot) P.pilot.visible = P.head.visible = P.frame.visible = P.canopy.visible = P.deck.visible = !cockpit; if (P.tub) P.tub.visible = !cockpit;  // a clean view out, and room for the cockpit
    if (P.pilot && P.empty) P.pilot.visible = P.head.visible = P.canopy.visible = P.frame.visible = false;     // ejected
    if (cockpit) P.inside.update(S, dt);
  }

  // Throws a plane from the builder away, with everything kept for the next one of that name. (own1 is not own10)
  function drop(P, name) {
    const mine = new RegExp('^' + name + '(?!\\d)'), keep = new Set([flameGeo, glowGeo, bulbs]);
    for (const k in shared) if (mine.test(k)) delete shared[k]; else keep.add(shared[k]);
    P.group.removeFromParent(); P.group.traverse(o => { if (o.isMesh && !keep.has(o.geometry)) o.geometry.dispose(); });
  }

  FS.craft = { gunPods, podsFor, D, wingTops, flare, LIVERIES, livery, icon, reach, under, create, drop, onSkin: (d, z, y, side, lift) => onSkin(fine(d), z, y, side, lift), wingAt: (d, x) => span(d.wing)(x), body, pose, missile, bomb, sideMark, codeOf, markings, build };
})();
