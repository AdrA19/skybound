// Special liveries: each plane has its own, painted by the shader in craft.js (lit) from a few numbers in the plane's own axes (metres; z forward is minus).
// A top, B underside, C and D second colours. tip: wing ends beyond this x in C. tail: above this height in D. nose: in front of this z in D.
// band: [height, half width, reach to the side] stripe along the body in C. kind: camo (patches in C) | tiger (stripes in D) | check (tail in C and D squares) |
// flag (stripes under the wings) | dday (black and white bands: x on the wing, band width, z on the body) | tail3 (tail in A, C, D bars)
// mouth: [front z, corner z, height, half opening], eye: [z, height, radius], gun: a gun sticks out below the mouth and stays unpainted
(function () {
  'use strict';
  const S = {};
  const add = (keys, name, A, B, C, D, more) => { for (const k of keys.split(' ')) (S[k] = S[k] || {})['sp' + (Object.keys(S[k] || {}).length + 1)] = Object.assign({ name, A, B, C, D }, more); };
  // display teams and squadrons
  add('fa18', 'Blue Angels', '#0B2C74', '#0B2C74', '#F2B70C', '#0B2C74', { tip: 4.9, band: [0.42, 0.09, 1.5] });
  add('f16', 'Thunderbirds', '#F2F3F1', '#1C3F94', '#C4161C', '#C4161C', { tip: 3.7, band: [0.18, 0.12, 1.1], tail: 2.3, nose: -7.2 });
  add('a10', 'Shark mouth, Flying Tigers', '#6B757A', '#8A9499', '#6B757A', '#14181A', { gun: true, mouth: [-7.35, -4.9, 0.2, 0.24], eye: [-5.95, 0.75, 0.16], tail: 2.35 });
  add('a10', 'Shark mouth, green camouflage', '#58663F', '#7C8674', '#2F3B2A', '#14181A', { kind: 'camo', gun: true, mouth: [-7.35, -4.9, 0.2, 0.24], eye: [-5.95, 0.75, 0.16] });
  add('a10', 'Shark mouth, white', '#EEF0EE', '#E2E5E4', '#C4161C', '#C4161C', { gun: true, mouth: [-7.35, -4.9, 0.2, 0.24], eye: [-5.95, 0.75, 0.16], tail: 2.35 });
  add('f4', 'Shark mouth, Vietnam', '#6F7A4C', '#C9CBC2', '#8D6B45', '#14181A', { kind: 'camo', nose: -8.15, mouth: [-8.1, -6.35, -0.8, 0.2], eye: [-7.3, -0.27, 0.12] });
  add('f14', 'Black tails, yellow stripe', '#A9B0B3', '#C6CBCD', '#E3B51E', '#101214', { tail: 0.95, band: [0.1, 0.06, 1.3] });
  add('f15', 'Desert aggressor', '#C7A878', '#C9CCC6', '#7A5B3C', '#7A5B3C', { kind: 'camo' });
  add('f15', 'Tiger stripes', '#C58A1E', '#D9C9A0', '#C58A1E', '#15110C', { kind: 'tiger' });
  add('f22', 'Mirror coating', '#C3CACE', '#C3CACE', '#8D979C', '#8D979C', { tip: 6.1 });
  add('f35', 'Black and gold', '#17191B', '#17191B', '#C79A2B', '#C79A2B', { tail: 1.75, tip: 4.8, band: [0.35, 0.05, 1.2] });
  add('su27', 'Russian Knights', '#EEF1F3', '#2C61B5', '#C22026', '#1D4FA3', { band: [0.35, 0.13, 1.4], tail: 1.7, tip: 6.2, nose: -11.6 });
  add('mig29', 'Swifts', '#F0F2F3', '#2459B0', '#1D4FA3', '#1D4FA3', { band: [0.3, 0.14, 1.2], tail: 1.3, tip: 4.7 });
  add('mig21', 'Red and white squares', '#8C979D', '#A9B7C0', '#C4161C', '#F1F1EE', { kind: 'check', tail: 1.0, nose: -7.3 });
  add('mirage rafale gripen typhoon', 'Tiger Meet', '#E0A021', '#EAD9A8', '#E0A021', '#15110C', { kind: 'tiger' });
  add('typhoon', 'Union colours', '#17305F', '#17305F', '#F1F1EE', '#C4161C', { kind: 'tail3', tail: 1.0, tip: 4.5, band: [0.2, 0.12, 1.3], nose: -8.4 });
  add('f117', 'Farewell flag', '#1A1C1E', '#1A1C1E', '#B3202A', '#EDEDE8', { kind: 'flag' });
  add('sr71', 'Research plane, white stripes', '#17191B', '#17191B', '#E9EBEA', '#E9EBEA', { band: [0.15, 0.1, 1.2], tail: 2.6 });
  add('b2', 'Mirror grey', '#9CA6AB', '#9CA6AB', '#5B656A', '#5B656A', { tip: 23 });
  add('b1', 'European camouflage', '#4F5B47', '#3B4148', '#3B4148', '#2B3034', { kind: 'camo' });
  add('b52', 'Vietnam camouflage', '#6F7A4C', '#17191B', '#8D6B45', '#17191B', { kind: 'camo' });
  // propeller fighters
  add('spitfire mustang lightning', 'D-Day stripes', '#5C6648', '#A3ABAE', '#F1F1EE', '#101214', { kind: 'dday', dday: [1.75, 0.3, 2.3] });
  add('mustang', 'Red Tails', '#C5CACC', '#C5CACC', '#B3201C', '#B3201C', { back: 3.9, nose: -2.2, tip: 5.0 });
  add('mustang', 'Shark mouth', '#5C6648', '#A3ABAE', '#5C6648', '#101214', { mouth: [-2.9, -1.2, -0.32, 0.26], eye: [-1.8, 0.14, 0.11] });
  add('bf109', 'Yellow nose', '#6E7A80', '#A9BDC8', '#4E5A60', '#E3B51E', { kind: 'camo', nose: -1.5 });
  // big planes
  add('c130', 'Blue Angels transport', '#F1F3F3', '#0B2C74', '#F2B70C', '#0B2C74', { band: [0.2, 0.16, 2.4], tail: 5.4 });
  add('concorde', 'Tricolour tail', '#F3F4F3', '#F3F4F3', '#1D3F94', '#C4161C', { kind: 'tail3', tail: 2.4 });
  add('a320 b737 b747 b777 b787 a380 atr72 crj g650', 'Classic stripe, red tail', '#F3F4F3', '#B9C1C5', '#B3201C', '#B3201C', { liner: true });
  add('a320 b737 b747 b777 b787 a380 atr72 crj g650', 'Night sky, gold tail', '#14284B', '#14284B', '#D2A233', '#D2A233', { liner: true });
  add('sport twin sr22 caravan pc12 kingair extra beaver', 'Sunrise', '#F4F1E8', '#F4F1E8', '#E07A1F', '#B3201C', { small: true });
  add('extra sport', 'Tiger stripes', '#E0A021', '#EAD9A8', '#E0A021', '#15110C', { kind: 'tiger' });
  FS.paints = S;
})();
