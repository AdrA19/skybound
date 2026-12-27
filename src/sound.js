// Sound effects (recordings from vendor/audio, each with a made-in-code stand-in) and the music player.
(function () {
  'use strict';
  let ctx = null, master, noise, volume = 0.6, wasCrashed = false, wasGround = true, air = 0, lastGear = 1, lastFlap = 0;
  const N = {}, clips = {};                              // running loops, decoded recordings
  const ok = (v, d) => Number.isFinite(v) ? v : d;       // AudioParam throws on NaN
  const set = (p, v, tc) => p.setTargetAtTime(ok(v, 0), ctx.currentTime, tc || 0.05);
  const ready = () => ctx && ctx.state === 'running';
  const LIST = JSON.parse(document.getElementById('audio-list').textContent || '{"songs":[],"sfx":[]}');
  function bytes(id) {                                   // recordings sit in the page as base64 text
    const el = document.getElementById(id), s = atob(el.textContent), a = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
    el.remove();
    return a;
  }

  // ---------- set-up ----------
  function osc(type, to, gain) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; g.gain.value = gain; o.connect(g).connect(to); o.start();
    return { f: o.frequency, g: g.gain };
  }
  function hiss(type, freq, q) {
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noise; src.loop = true; f.type = type; f.frequency.value = freq; if (q) f.Q.value = q; g.gain.value = 0;
    src.connect(f).connect(g).connect(master); src.start(0, Math.random());
    return { f: f.frequency, g: g.gain, node: g };
  }
  function start() {                                     // only from a click or key press
    if (ctx) { ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { ctx = new AC(); } catch (e) { ctx = null; return; }
    const comp = ctx.createDynamicsCompressor();
    master = ctx.createGain(); master.gain.value = volume;
    N.ears = ctx.createBiquadFilter(); N.ears.type = 'lowpass'; N.ears.frequency.value = 20000;                    // hearing fades before sight does
    N.air = ctx.createBiquadFilter(); N.air.type = 'lowpass'; N.air.frequency.value = 20000;                       // between the ear and the own plane
    master.connect(N.ears).connect(comp).connect(ctx.destination);
    N.breath = null;
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    N.air.connect(master);
    // Propeller: blade beat with overtones, a second engine slightly off, and air chopped by the blades
    N.low = ctx.createBiquadFilter(); N.low.type = 'lowpass'; N.low.Q.value = 0.9;
    N.eng = ctx.createGain(); N.eng.gain.value = 0; N.low.connect(N.eng).connect(N.air);
    N.a = osc('sawtooth', N.low, 0.5); N.b = osc('sawtooth', N.low, 0.35); N.c = osc('triangle', N.low, 0.7);
    N.chop = hiss('bandpass', 700, 0.7);
    N.chopDepth = osc('sine', N.chop.node.gain, 0);
    // Jet: rumble (replaced by the recording when there is one), turbine whine, afterburner
    N.rumble = hiss('lowpass', 500); N.burn = hiss('lowpass', 180);
    N.whine = osc('sine', N.air, 0); N.whine2 = osc('triangle', N.air, 0);
    N.sea = hiss('lowpass', 420); N.wash = hiss('bandpass', 1500, 0.6); N.wind = hiss('bandpass', 500); N.roll = hiss('lowpass', 140); N.stall = hiss('lowpass', 60);
    N.breath = hiss('bandpass', 850, 1.2);
    N.motor = osc('sawtooth', N.air, 0); N.motor.f.value = 210;
    const hf = ctx.createBiquadFilter(); hf.type = 'bandpass'; hf.frequency.value = 900; hf.connect(master);
    N.horn = osc('square', hf, 0); N.horn.f.value = 430;

    for (const name of LIST.sfx) {
      ctx.decodeAudioData(bytes('sfx-' + name).buffer).then(b => {
        clips[name] = { b, at: loudStart(b) }; if (name === 'brrt') clips.brrt.loop = loopOf(b, BRRT[0], BRRT[1]);
        if (name === 'jet') {
          const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
          s.buffer = b; s.loop = true; f.type = 'lowpass'; g.gain.value = 0;
          s.connect(f).connect(g).connect(N.air); s.start();
          N.jet = { rate: s.playbackRate, f: f.frequency, g: g.gain };
        }
      }).catch(e => console.warn('sound ' + name + ' could not be read', e));
    }
  }
  function loudStart(b) {                                // seconds of silence before the sound begins
    const d = b.getChannelData(0); let max = 0;
    for (let i = 0; i < d.length; i += 8) max = Math.max(max, Math.abs(d[i]));
    for (let i = 0; i < d.length; i++) if (Math.abs(d[i]) > max * 0.25) return Math.max(0, i / b.sampleRate - 0.004);
    return 0;
  }

  // ---------- one-off sounds ----------
  // Distance: the sound arrives later (340 m/s), quieter, and the air takes the high tones out first. Everything started inside fn goes that way
  let bus = null, late = 0;
  const loss = d => 1 / (1 + Math.pow(d / 260, 1.35)), dull = d => 350 + 17000 * Math.exp(-d / 850);
  function from(d, fn) {
    if (!ready()) return; if (!(d > 25)) { fn(); return; } const v = loss(d); if (v < 0.006) return;
    const g = ctx.createGain(), f = ctx.createBiquadFilter(); g.gain.value = v; f.type = 'lowpass'; f.frequency.value = dull(d); f.connect(g).connect(master);
    bus = f; late = Math.min(d / 340, 14); try { fn(); } finally { bus = null; late = 0; } setTimeout(() => { f.disconnect(); g.disconnect(); }, 1000 * Math.min(d / 340, 14) + 9000);
  }
  function clip(name, vol, rate, len) {
    const c = clips[name];
    if (!c) return false;
    const s = ctx.createBufferSource(), g = ctx.createGain(), t = ctx.currentTime + late;
    s.buffer = c.b; s.playbackRate.value = rate || 1; g.gain.value = vol;
    if (len) { g.gain.setValueAtTime(vol, t + len * 0.5); g.gain.linearRampToValueAtTime(0, t + len); }
    s.connect(g).connect(bus || master); s.start(t, c.at); if (len) s.stop(t + len);
    return true;
  }
  function burst(freq, len, vol, type, to) {             // noise through a filter that can slide to another pitch
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime + late;
    s.buffer = noise; s.loop = true; f.type = type || 'bandpass'; f.frequency.setValueAtTime(freq, t);
    if (to) f.frequency.exponentialRampToValueAtTime(to, t + len);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
    s.connect(f).connect(g).connect(bus || master); s.start(t, Math.random()); s.stop(t + len);
  }
  function tone(type, f0, f1, len, vol, wait) {
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + late + (wait || 0);
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0008, t + len);
    o.connect(g).connect(bus || master); o.start(t); o.stop(t + len + 0.02);
  }
  const wide = (a, b) => a + (b - a) * Math.random();
  // A loop of single shots at the gun's real rate: 100 a second runs together into a buzz, 25 a second still hammers. Bigger shells sound deeper
  const guns = {};
  function rattle(mm, rate) {
    const sr = ctx.sampleRate, n = Math.max(6, Math.round(rate * 0.6)), len = Math.round(n / rate * sr), out = ctx.createBuffer(1, len, sr), o = out.getChannelData(0), c = clips.gun;
    const src = c ? c.b.getChannelData(0) : null, from = c ? c.at * c.b.sampleRate : 0, pitch = Math.min(1.7, Math.max(0.62, Math.sqrt(20 / mm))) * (c ? c.b.sampleRate / sr : 1), take = Math.min(len, Math.round((0.1 + mm * 0.004) * sr)); let top = 1e-4;
    for (let i = 0; i < n; i++) {
      const at = Math.round((i + (Math.random() - 0.5) * 0.06) / rate * sr) + len, loud = 0.85 + Math.random() * 0.3; let low = 0;
      for (let k = 0; k < take; k++) { const e = 1 - k / take; low += ((Math.random() * 2 - 1) - low) * 0.2; const x = src ? src[Math.floor(from + k * pitch)] || 0 : low * 2 * e; o[(at + k) % len] += x * e * e * loud; }
    }
    for (let k = 0; k < len; k++) top = Math.max(top, Math.abs(o[k])); for (let k = 0; k < len; k++) o[k] *= 0.95 / top;
    return out;
  }
  // The A-10's gun: 65 heavy shells a second melt into one raw, deep BRRRT. Every shot is a crack and a few short ringing tones, slightly uneven;
  // together they are driven hard, so that it growls instead of hammering
  function brrrt(o, sr) {
    const len = o.length, n = Math.round(len / sr * 65), step = len / n, take = Math.round(0.05 * sr), R = [[98, 0.02, 0.6], [196, 0.016, 0.8], [390, 0.013, 1], [720, 0.01, 1], [1300, 0.007, 0.85], [2400, 0.004, 0.55]];
    for (let i = 0; i < n; i++) {
      const at = Math.round(i * step + (Math.random() - 0.5) * 0.0011 * sr) + len, loud = 0.8 + Math.random() * 0.4, off = 0.97 + Math.random() * 0.06; let low = 0;
      for (let k = 0; k < take; k++) { const t = k / sr; let x = 0; for (const [f, d, a] of R) x += Math.sin(6.2832 * f * off * t) * a * Math.exp(-t / d); const w = Math.random() * 2 - 1; low += (w - low) * 0.35; x += w * 0.7 * Math.exp(-t / 0.0016) + low * 0.75 * Math.exp(-t / 0.012); o[(at + k) % len] += x * loud; }
    }
    let top = 1e-4; for (let k = 0; k < len; k++) { o[k] = Math.tanh(o[k] * 1.15); top = Math.max(top, Math.abs(o[k])); } for (let k = 0; k < len; k++) o[k] *= 0.95 / top;
  }
  // A piece of a recording (seconds from .. to) as an endless loop: brought to one loudness, cut where both ends sound most alike, ends blended
  function loopOf(b, from, to) {
    const sr = b.sampleRate, s = Math.round(from * sr), n = Math.round((to - from) * sr), x = new Float32Array(n), W = Math.round(0.05 * sr), H = Math.round(0.02 * sr); let top = 1e-4, gain = 1;
    for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let k = 0; k < n; k++) x[k] += (d[s + k] || 0) / b.numberOfChannels; }
    const e = new Float32Array(n + 1); for (let k = 0; k < n; k++) e[k + 1] = e[k] + x[k] * x[k]; const y = new Float32Array(n);
    for (let k = 0; k < n; k++) { const a = Math.max(0, k - H), z = Math.min(n, k + H), r = Math.sqrt((e[z] - e[a]) / (z - a)); gain = 1 / Math.max(r, 1e-3); y[k] = x[k] * gain; }
    let L = n - W, best = -2; for (let l = Math.round(n * 0.72); l <= n - W; l++) { let a = 0, p = 0, q = 0; for (let k = 0; k < W; k += 3) { const u = y[k], v = y[k + l]; a += u * v; p += u * u; q += v * v; } a /= Math.sqrt(p * q) + 1e-9; if (a > best) { best = a; L = l; } }
    const out = ctx.createBuffer(1, L, sr), o = out.getChannelData(0); for (let k = 0; k < L; k++) { const f = k < W ? k / W : 1; o[k] = f < 1 ? y[k] * f + y[k + L] * (1 - f) : y[k]; top = Math.max(top, Math.abs(o[k])); }
    for (let k = 0; k < L; k++) o[k] *= 0.95 / top; out.loud = gain * 0.95 / top; out.same = best; return out;          // loud: how much stronger than the recording at its end
  }
  // The A-10: a recording of the real gun. BRRT = where its long burst lies in the file
  const BRRT = [2.2, 2.74, 2.62];
  let brrtT = 0, brrtFrom = 0;
  // When it stops: the roar rolls back from the land, and the barrels run down
  function brrtEnd(v, held) {
    if (!ready()) return; const k = v * Math.min(1, 0.35 + held * 0.6), G = guns['30/65'];
    if (G && G.b.loud) { const s = ctx.createBufferSource(), g = ctx.createGain(), t = ctx.currentTime; s.buffer = clips.brrt.b; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1.05 * v * G.b.loud, t + 0.03); s.connect(g).connect(master); s.start(t, BRRT[2], 0.6); }      // the end of the real burst
 burst(520, 1.9, 0.75 * k, 'lowpass', 60); burst(210, 2.8, 0.7 * k, 'lowpass', 40); late = 0.28; burst(340, 1.7, 0.4 * k, 'lowpass', 50); late = 0; tone('sawtooth', 210, 55, 0.9, 0.035 * v);
  }
  let clock = 0, pulse = 0, crunched = 0, thumped = 0;

  // ---------- every frame ----------
  // away: metres from the ear to the plane, outside views only
  let own = 1;
  function update(S, dt, cockpit, away) {
    if (!ready()) return;
    const gone = cockpit ? 0 : Math.max(0, (away || 0) - 45); own = 1 / (1 + Math.pow(gone / 95, 1.25)); set(N.air.frequency, 900 + 19000 * Math.exp(-gone / 260), 0.1);
    const K = S.spec, jet = K.jet, live = (S.crashed ? 0 : 1) * own, inside = cockpit ? 0.6 : 1, p = Math.max(S.eng, 0.8 * (S.rev || 0));
    const burn = K.TAB ? Math.max(0, p - 0.8) * 5 : 0, blade = Math.max(8, ok(S.rpm, 700) / 30);
    set(N.a.f, blade); set(N.b.f, blade * (K.KIND === 'prop' && K.RETRACT ? 1.013 : 1.004)); set(N.c.f, blade / 2);
    set(N.low.frequency, (cockpit ? 240 : 480) + 1000 * p);
    set(N.eng.gain, jet ? 0 : live * (0.13 + 0.2 * p));
    set(N.chop.g, jet ? 0 : live * inside * (0.02 + 0.09 * p)); set(N.chopDepth.f, blade); set(N.chopDepth.g, jet ? 0 : live * inside * 0.07 * p);
    const roar = jet ? live * inside * (0.12 + 0.4 * p) : 0;
    if (N.jet) { set(N.jet.g, roar * 1.5); set(N.jet.rate, 0.7 + 0.5 * p + 0.15 * burn, 0.2); set(N.jet.f, 700 + 5000 * p); }
    set(N.rumble.g, N.jet ? roar * 0.25 : roar); set(N.rumble.f, 300 + 900 * p);
    set(N.burn.g, live * inside * 0.75 * burn); set(N.burn.f, 150 + 160 * burn);
    const w = K.liner ? 900 : 1500;                      // big fans whine lower and louder
    set(N.whine.f, w + 1900 * p, 0.15); set(N.whine2.f, (w + 1900 * p) * 0.5, 0.15);
    set(N.whine.g, jet ? live * inside * 0.011 * (1 - 0.6 * burn) : 0); set(N.whine2.g, jet && K.liner ? live * inside * 0.02 : 0);
    set(N.wind.f, Math.min(2400, 300 + S.ias * 8)); set(N.wind.g, live * inside * Math.min(0.32, S.ias * S.ias * (jet ? 6e-6 : 6e-5) * (1 + 1.5 * S.brake)));
    set(N.stall.g, live * Math.min(0.9, 1.2 * S.stall + Math.max(0, S.g - 5) * 0.06) * (S.onGround ? 0 : 1));      // shaking near the stall and in hard turns
    set(N.roll.g, S.onGround ? live * Math.min(0.5, Math.hypot(S.v.x, S.v.z) * 0.012) : 0);
    set(N.horn.g, S.stall > 0.05 && !S.onGround ? live * 0.5 : 0, 0.02);

    // The sea: long rollers, and the hiss of the foam a moment after each; louder on the beach than far out
    { const a = clock * 0.62, roll = Math.pow(0.5 + 0.5 * Math.sin(a + 0.7 * Math.sin(a * 0.37)), 2), foam = Math.pow(0.5 + 0.5 * Math.sin(a - 0.9 + 0.7 * Math.sin(a * 0.37)), 3), k = (cockpit ? 0.35 : 1) * FS.sound.sea; set(N.sea.g, k * (0.1 + 0.34 * roll), 0.25); set(N.wash.g, k * FS.sound.beach * (0.015 + 0.13 * foam), 0.2); }
    // the pilot under load: strained breathing, muffled ears, heartbeat
    clock += dt; const load = K.arcade ? 0 : Math.min(1, Math.max(0, S.g - 4) / 4) * live, beat = clock % 2.1;
    set(N.breath.g, load * (beat < 0.35 ? 0.5 : beat > 0.55 && beat < 1.0 ? 0.28 : 0)); set(N.breath.f, beat < 0.4 ? 1100 : 650);
    set(N.ears.frequency, 250 + 19000 * Math.pow(1 - S.dim, 3), 0.1);
    if (S.dim > 0.3 && (pulse -= dt) <= 0) { pulse = 0.75 - 0.3 * S.dim; tone('sine', 62, 40, 0.16, 0.7); tone('sine', 55, 36, 0.14, 0.45, 0.2); }

    // gear and flap motors, and the clunk when the legs lock
    const gear = S.gearPos, moving = gear !== lastGear, flaps = Math.abs(S.flapPos - lastFlap) > 1e-5;
    set(N.motor.g, live * (moving ? 0.05 : flaps ? 0.022 : 0)); set(N.motor.f, moving ? 130 : 260);
    if (moving && (gear === 0 || gear === 1)) { burst(160, 0.18, 0.7, 'lowpass'); burst(900, 0.05, 0.25); }
    lastGear = gear; lastFlap = S.flapPos;

    if (S.onGround && !wasGround && air > 0.6 && S.ias > 12) { burst(2600, 0.22, 0.4, 'bandpass', 1500); burst(1900, 0.16, 0.25); burst(80, 0.25, 0.7, 'lowpass'); }
    air = S.onGround ? 0 : air + dt; wasGround = S.onGround;
    if (S.crashed && !wasCrashed) {
      if (!clip('boom', 1)) { burst(260, 1.8, 1, 'lowpass', 50); burst(2200, 0.5, 0.5); }
      for (let i = 0; i < 4; i++) tone('triangle', wide(300, 1400), wide(150, 400), wide(0.2, 0.6), 0.12, 0.05 + i * 0.09);   // bits of metal
    }
    wasCrashed = !!S.crashed;
  }

  FS.sound = {
    start, update, sea: 0, beach: 0,          // how near the water is to the ear, 0..1, and the shore; set in main.js
    ringing() { if (ready()) { tone('sine', 4100, 4000, 5.5, 0.09); tone('sine', 5230, 5180, 4, 0.045); } },
    beep(freq, len) { if (ready()) { tone('square', freq, freq, len + 0.05, 0.07); tone('sine', freq * 2, freq * 2, len + 0.05, 0.05); } },
    // One kind of gun fires during this frame. rate = rounds per second, spin = 0..1 for rotary guns
    gun(mm, rate, spin) {
      if (!ready()) return; const key = `${mm}/${rate}`, t = ctx.currentTime, big = mm === 30 && rate === 65; let G = guns[key];
      if (big) { if (brrtT) clearTimeout(brrtT); else brrtFrom = t; const v = own; brrtT = setTimeout(() => { brrtT = 0; brrtEnd(v, t - brrtFrom); }, 95); }
      if (!G) { G = guns[key] = { b: big && clips.brrt ? clips.brrt.loop : big ? (() => { const b = ctx.createBuffer(1, Math.round(ctx.sampleRate * 2.4), ctx.sampleRate); brrrt(b.getChannelData(0), ctx.sampleRate); return b; })() : rattle(mm, rate), g: ctx.createGain(), s: null, until: 0 }; G.g.gain.value = 0; G.g.connect(master); }
      if (!G.s || t > G.until + 0.2) { if (G.s) { G.s.stop(); G.s.disconnect(); } G.s = ctx.createBufferSource(); G.s.buffer = G.b; G.s.loop = true; G.s.connect(G.g); G.s.start(t); }
      G.s.playbackRate.setValueAtTime(G.b.loud ? 0.8 + 0.2 * spin : 0.45 + 0.55 * spin, t); const a = G.g.gain; a.cancelScheduledValues(t); a.setValueAtTime((big ? 1.05 : Math.min(0.72, 0.34 + mm * 0.012)) * own, t); a.setTargetAtTime(0, t + 0.07, 0.03); G.until = t + 0.07; G.s.stop(t + 1);
    },
    whoosh(v, d) {                                       // missile leaving
      if (!ready() || v < 0.02) return; if (d > 25) { from(d, () => this.whoosh(v)); return; }
      const a = clip('missile', 0.8 * v), b = clip('launch', 0.5 * v);
      if (!a && !b) { burst(400, 1.6, 0.8 * v, 'bandpass', 2600); burst(120, 0.5, 0.8 * v, 'lowpass'); }
    },
    flare() { if (ready()) for (let i = 0; i < 3; i++) setTimeout(() => { if (ready()) { burst(500, 0.07, 0.5, 'lowpass'); burst(3500, 0.5, 0.12, 'highpass'); } }, i * 90); },
    boom(v, d) {
      if (!ready()) return; if (d > 25) { const k = v * (d < 900 ? 1.5 : 2.2); from(d, () => this.boom(d < 900 ? Math.max(k, 0.6) : Math.min(k, 0.5))); return; }
      const near = v > 0.55;
      if (!clip(near ? 'boom' : 'far', near ? v : Math.min(1, v * 1.6), wide(0.85, 1.1))) { burst(320, 1.9, 1.3 * v, 'lowpass', 45); if (near) burst(900, 0.5, 0.6 * v); }
      if (near) tone('sine', 90, 28, 0.7, 0.6 * v);      // the punch
    },
    // A nuclear bomb d metres away: a crack if it is near, then rumble for ten seconds
    nuke(d) { if (!ready()) return; const v = 1 / (1 + d / 7000); late = Math.min(d / 340, 25); burst(85, 11, 1.5 * v, 'lowpass', 28); burst(420, 1.6, 1.1 * v, 'lowpass', 55); tone('sine', 44, 20, 7, 0.9 * v); if (d < 4000) burst(1600, 0.3, 0.8 * v); late = 0; },
    // lightning d metres away: a crack when it is close, a long rumble later when it is far
    thunder(d) { if (!ready() || d > 14000) return; const v = 1 / (1 + d / 3500); late = Math.min(d / 340, 25); burst(110, 4.5, 1.0 * v, 'lowpass', 34); burst(520, 1.1, 0.55 * v, 'lowpass', 60); if (d < 1800) burst(2400, 0.22, 0.9 * v); late = 0; },
    thud(d) { if (d > 25) { from(d, () => this.thud()); return; } if (ready()) { burst(420, 0.14, 0.9, 'lowpass', 120); tone('triangle', wide(500, 900), 220, 0.18, 0.2); } },
    crunch() { if (!ready() || ctx.currentTime - crunched < 0.09) return; crunched = ctx.currentTime; burst(520, 0.25, 0.9, 'lowpass', 90); tone('triangle', wide(300, 900), wide(120, 260), 0.22, 0.25); burst(2600, 0.12, 0.35); },
    flak(v, d) { if (d > 25) { from(d, () => this.flak(v * 1.6)); return; } if (!ready() || !late && ctx.currentTime - thumped < 0.05) return; thumped = ctx.currentTime; burst(wide(170, 260), 0.35, 0.8 * v, 'lowpass', 60); if (v > 0.5) burst(1500, 0.08, 0.35 * v); },
    // somebody else's gun: a short rattle
    shots(d, mm) { from(Math.max(26, d), () => { for (let i = 0; i < 3; i++) burst(wide(500, 900) * 20 / mm, 0.07, 0.8, 'lowpass', 90); }); },
    // The nearest other plane: d metres away, closing with c m/s. Higher tone while it comes, lower when it leaves
    other(d, c, jet) {
      if (!ready()) return; if (!N.oth) { N.oth = hiss('bandpass', 400, 0.6); N.othT = osc('sawtooth', master, 0); }
      const v = d < 6000 ? loss(d * 0.75) : 0, pitch = 340 / Math.max(120, 340 - Math.max(-300, Math.min(200, c))); set(N.oth.g, v * (jet ? 0.8 : 0.25), 0.12); set(N.oth.f, (jet ? 520 : 300) * pitch * (0.4 + 0.6 * Math.exp(-d / 1500)), 0.12); set(N.othT.g, jet ? 0 : v * 0.16, 0.12); set(N.othT.f, 95 * pitch, 0.12);
    },
    alarm() { if (ready()) for (let i = 0; i < 6; i++) tone('square', i & 1 ? 980 : 1480, i & 1 ? 980 : 1480, 0.09, 0.09, i * 0.11); },      // a missile has left the ground
    release() { if (ready()) { tone('square', 240, 90, 0.05, 0.16); burst(300, 0.1, 0.6, 'lowpass', 90); } },                                       // the rack lets a missile go
    steam() { if (ready()) { burst(5200, 0.9, 0.22, 'highpass'); tone('square', 380, 330, 0.2, 0.08); tone('square', 380, 330, 0.2, 0.08, 0.26); } },
    click() { if (ready()) tone('sine', 700, 520, 0.05, 0.12); },
    reset(S) { air = 0; wasGround = true; wasCrashed = false; if (S) { lastGear = S.gearPos; lastFlap = S.flapPos; } },
    suspend() { if (ctx) ctx.suspend(); },
    volume(v) { volume = v; if (ctx) set(master.gain, v); },
  };

  // ---------- music: calm songs while flying, fast ones in a fight, faded into each other ----------
  const songs = LIST.songs.map((s, i) => ({ title: s.title, mood: s.mood, id: 'song-' + i, el: null, vol: 0 }));
  // The player's own songs: files of theirs, kept by the browser (IndexedDB) so that they are still there next time. Nothing leaves the computer
  let again = false, mixed = false, choice = 'game', base = null, changed = () => {};                 // choice: 'game' | 'mine' | 'both'
  const mine = [], TYPE = { m4a: 'audio/mp4', mp4: 'video/mp4', mp3: 'audio/mpeg' }, endOf = name => (/\.([a-z0-9]+)$/i.exec(name || '') || ['', ''])[1].toLowerCase();
  const entry = (title, file, key) => ({ title, file, key, mood: 'mine', el: null, vol: 0, bad: false });
  const open = () => new Promise((done, no) => { if (base) return done(base); if (typeof indexedDB === 'undefined') return no(new Error('no store')); const r = indexedDB.open('flight-sim-songs', 1); r.onupgradeneeded = () => r.result.createObjectStore('songs', { keyPath: 'key', autoIncrement: true }); r.onsuccess = () => done(base = r.result); r.onerror = () => no(r.error); });
  const work = async (way, f) => { const d = await open(); return new Promise((done, no) => { const t = d.transaction('songs', way), r = f(t.objectStore('songs')); t.oncomplete = () => done(r.result); t.onerror = t.onabort = () => no(t.error || r.error); }); };
  const all = () => songs.concat(mine), pool = mood => { const a = mine.filter(s => !s.bad), g = songs.filter(s => s.mood === mood && here(s)); return choice === 'game' || !a.length ? g : choice === 'mine' ? a : a.concat(g); };
  // The songs stand at the very end of the page: the game already runs while they still arrive
  const here = s => { if (s.el || s.file) return true; const e = document.getElementById(s.id); return !!e && (document.readyState !== 'loading' || !!e.nextElementSibling); };
  const last = {};
  let music = 0.4, now = null, on = false, broken = 0;
  function play(s) {
    if (!s) return;
    if (!s.el) {
      s.el = new Audio(s.url = URL.createObjectURL(s.file || new Blob([bytes(s.id)], { type: 'audio/mpeg' })));
      s.el.addEventListener('ended', () => { if (now !== s) return; if (again && s.file) { s.el.currentTime = 0; s.el.play().catch(() => {}); } else FS.music.next(); });
      s.el.addEventListener('error', () => { if (s.file) { s.bad = true; s.el = null; changed(); if (now === s) { now = null; const n = pickNext('calm'); if (n) play(n); } } else if (now === s && ++broken < songs.length) FS.music.next(); });
    }
    now = s; last[s.mood] = last.any = s;
    s.el.volume = 0; s.vol = 0;
    s.el.play().catch(e => { if (e.name === 'NotAllowedError') on = false; }); changed();            // the browser wants a click first: tried again on the next one
  }
  const pickNext = mood => { const l = pool(mood); if (mixed && choice !== 'game' && l.length > 1) { const r = l.filter(s => s !== now); return r[Math.floor(Math.random() * r.length)]; } const was = l.includes(last.any) ? last.any : last[mood]; return l.length ? l[(l.indexOf(was) + 1) % l.length] : songs.find(here); };
  const ORDER = 'flight-sim-song-order', keepOrder = () => { try { localStorage.setItem(ORDER, JSON.stringify(mine.map(s => s.key).filter(k => k !== null))); } catch (e) { /* private mode */ } };
  function sortMine() { try { const l = JSON.parse(localStorage.getItem(ORDER) || '[]'), at = s => { const i = l.indexOf(s.key); return i < 0 ? 1e6 : i; }; if (Array.isArray(l)) mine.sort((a, b) => at(a) - at(b)); } catch (e) { /* as they were added */ } }
  FS.music = {
    has: songs.length > 0, titles: songs.map(s => s.title),
    get title() { return now ? now.title : ''; },
    begin() {
      if (on || !all().some(here) || music <= 0) return;
      on = true;
      if (!now) { if (choice !== 'game' && mine.some(s => !s.bad)) { play(pickNext('calm')); return; } const l = songs.filter(s => s.mood === 'calm'); last.calm = l[Math.floor(Math.random() * l.length)]; play(pickNext('calm')); }
      else now.el.play().catch(() => { on = false; });
    },
    next() { if (on) play(pickNext(now && now.mood !== 'mine' ? now.mood : 'calm')); },
    // ---- the player's own songs ----
    get mine() { return mine.map(s => ({ title: s.title, bad: s.bad, now: s === now && on, song: s })); }, get own() { return !!now && now.mood === 'mine'; },
    onChange(f) { changed = f; },
    load() { return work('readonly', o => o.getAll()).then(l => { for (const r of l) if (r.file && !mine.some(s => s.key === r.key)) mine.push(entry(r.title, r.file, r.key)); sortMine(); changed(); }).catch(() => {}); },
    // the order the player dragged them into
    order(list) { mine.sort((a, b) => list.indexOf(a) - list.indexOf(b)); keepOrder(); changed(); }, set shuffle(v) { mixed = v; },
    // Returns {added, wrong: names that are no songs, lost: how many could not be kept for next time}
    async add(files) {
      const out = { added: 0, wrong: [], lost: 0 };
      for (const f of files) {
        const type = TYPE[endOf(f.name)]; if (!type) { out.wrong.push(f.name); continue; }
        const s = entry(f.name.replace(/\.[^.]+$/, '').slice(0, 90), new Blob([f], { type }), null); mine.push(s); out.added++;
        try { s.key = await work('readwrite', o => o.add({ title: s.title, file: s.file })); } catch (e) { out.lost++; }
      }
      keepOrder(); changed(); return out;
    },
    remove(s) { const i = mine.indexOf(s); if (i < 0) return; mine.splice(i, 1); const was = now === s; if (s.el) { s.el.pause(); URL.revokeObjectURL(s.url); } if (was) { now = null; if (on) play(pickNext('calm')); } if (s.key !== null) work('readwrite', o => o.delete(s.key)).catch(() => {}); changed(); },
    start(s) { if (music > 0) { on = true; if (now !== s) play(s); else s.el.play().catch(() => {}); } },
    set repeat(v) { again = v; },                            // the song of the playlist that plays starts over instead of making way for the next
    choose(c) { if (choice === c) return; choice = c; if (on && now && !pool(now.mood === 'mine' ? 'calm' : now.mood).includes(now)) play(pickNext('calm')); },
    volume(v) { music = v; if (v <= 0) { on = false; for (const s of all()) if (s.el) s.el.pause(); } },
    hush(yes) { if (now && now.el) { if (yes) now.el.pause(); else if (on) now.el.play().catch(() => { on = false; }); } },
    // mood 'calm' | 'fight'; quiet = in the menu
    update(dt, mood, quiet) {
      if (!on) return;
      if (now && now.mood !== 'mine' && choice !== 'mine' && now.mood !== mood && songs.some(s => s.mood === mood && here(s))) play(pickNext(mood));
      for (const s of all()) if (s.el) {
        const to = s === now ? music * (quiet ? 0.5 : 1) : 0;
        if (s.vol === to) continue;
        s.vol += Math.max(-0.5 * dt, Math.min(0.5 * dt, to - s.vol));
        s.el.volume = Math.max(0, Math.min(1, s.vol));
        if (s !== now && s.vol <= 0 && !s.el.paused) { s.el.pause(); s.el.currentTime = 0; }
      }
    },
  };
})();
