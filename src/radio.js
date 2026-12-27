// Radio: write or speak to the nearest friendly base and to your wingmen. Only what lies within radar reach answers.
// ask(text) understands plain sentences by their words; nothing leaves the computer unless the player speaks (the browser turns speech into text)
(function () {
  'use strict';
  const REACH = 40000, $ = id => document.getElementById(id), WIND = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
  let o = null, open = false, ear = null, warned = false, talk = true; const wait = [];
  const km = d => (d / 1000).toFixed(d < 9950 ? 1 : 0), side = a => WIND[Math.round((((a % 360) + 360) % 360) / 45) % 8], pick = l => l[Math.floor(Math.random() * l.length)];
  // Named enemies, and other players you fight against: red
  const foe = who => FS.combat.ACES.concat(FS.combat.BOSSES).some(a => a.call === who) || !!FS.net && FS.net.fight && FS.net.names.some(p => p.name === who);
  function line(who, text, mine) {
    const L = $('radioL'); if (!L) return; const e = document.createElement('p'), b = document.createElement('b'); b.textContent = who + ': '; e.className = mine ? 'me' : foe(who) ? 'foe' : ''; e.append(b, text); L.append(e); while (L.children.length > 6) L.firstElementChild.remove(); setTimeout(() => { if (e.classList) e.classList.add('old'); }, 9000); $('radio').hidden = false;
  }
  const heard = t => { const n = $('radioN'); n.hidden = false; n.textContent = t; };
  // An answer comes a moment later, with a click, and is read out if the browser has a voice of its own
  function say(who, text, after) { wait.push([after === undefined ? 0.7 + Math.random() * 0.6 : after, who, text]); }
  function speak(text) {
    try { const y = window.speechSynthesis; if (!talk || !y || !window.SpeechSynthesisUtterance) return; const v = y.getVoices().filter(v => v.localService && /^en/i.test(v.lang)); if (!v.length) return; const u = new SpeechSynthesisUtterance(text); u.voice = v[0]; u.rate = 1.12; u.pitch = 0.85; u.volume = Math.min(1, o.vol() * 1.2); if (y.pending) y.cancel(); y.speak(u); } catch (e) { /* no voice */ }
  }
  // The nearest friendly field or carrier: { a, d, to } or null
  function base(r) { let best = null; const S = o.S(); for (const a of o.world.airportsNear(S.p.x, S.p.z, r, [])) if (a.ship || o.world.baseOf(a) === 'friend' && !FS.ground.isDown(a.id)) { const d = Math.hypot(a.x - S.p.x, a.z - S.p.z); if (!best || d < best.d) best = { a, d, to: Math.atan2(a.x - S.p.x, -(a.z - S.p.z)) * 180 / Math.PI }; } return best; }
  const WHAT = [
    ['hello', /^\W*(hi|hello|hey|radio check|anyone)\b(?!.*\b(send|need|where|land|help|enem))/], ['away', /\b(dismiss|send (them|him|the \w+|wing\w*|jets) (away|home|back)|go (home|away|back)|leave( me)?|return to base|rtb|break off|no more|not needed)\b/], ['landing', /\b(permission|request|clear\w*|can i|may i|want to|like to)\b.*\bland/], ['land', /\bland\b/],
    ['attack', /\b(attack|engage|kill|shoot|destroy|hit|fire|get (him|that|them)|my target)\b/], ['cover', /\b(cover|protect|defend|guard|follow|form|stay with|with me|join)\b/], ['help', /\b(wing\w*|help|back ?up|reinforce\w*|support|jets?|fighters?|escort|send|need)\b/],
    ['picture', /\b(enem\w+|bandits?|picture|contacts?|radar|threats?|hostile|see)\b/], ['way', /\b(where|way|heading|direction|vector|nearest|bearing|home|lost|base)\b/], ['status', /\b(status|report|how many|state|alive)\b/], ['hello', /\b(hi|hello|hey|radio check|check|anyone|copy|test)\b/], ['thanks', /\b(thanks?|thank you|good job|well done|nice)\b/],
  ];
  function ask(raw) {
    const text = String(raw || '').trim().slice(0, 160); if (!text) return ''; if (/\bgolden\W*eagle\b/i.test(text)) { line('You', text, true); o.secret(); say('Radio', 'Golden Eagle, we know that voice. Every hangar is open for you.', 0.5); return 'secret'; } line('You', text, true); o.beep(1100); if (FS.net && FS.net.on && (text[0] === '@' || !WHAT.some(w => w[1].test(text.toLowerCase())))) { FS.net.say(text.replace(/^@\s*/, '')); return 'chat'; } const t = text.toLowerCase(), hit = WHAT.find(w => w[1].test(t)), what = hit ? hit[0] : '', C = FS.combat, S = o.S(), mates = C.wing(), lead = mates[0] ? mates[0].call : '';
    // wingmen first: they hear you wherever you are
    if (['attack', 'cover', 'land', 'away', 'status', 'thanks'].includes(what) && mates.length) {
      if (what === 'thanks') { say(lead, pick(['Any time.', 'My pleasure.', 'You owe me one.'])); return what; }
      if (what === 'status') { for (const m of mates) say(m.call, `${m.name}, ${km(m.d)} km from you, ${m.doing}. ${m.kills} shot down.`); return what; }
      const r = C.order(what); say(lead, what === 'attack' ? r ? pick([`Copy, attacking the ${r}.`, `On the ${r}, going in.`]) : 'No target. Point your nose at one first.' : what === 'cover' ? pick(['Copy, staying close to you.', 'We have your back.']) : what === 'land' ? 'Copy, going home to land.' : pick(['Copy, breaking off. Good luck.', 'Going home. Call if you need us.'])); return what;
    }
    const b = base(REACH), far = b ? null : base(150000), who = b ? b.a.name || 'Carrier' : 'Radio';
    if (!b) { say('Radio', far ? `Only noise. No friendly base within ${REACH / 1000} km. The nearest is ${far.a.name || 'a carrier'}, ${km(far.d)} km ${side(far.to)}.` : 'Only noise. Nobody friendly is near.', 0.5); return 'none'; }
    if (['attack', 'cover', 'land', 'away', 'status'].includes(what)) { say(who, 'You have no wingmen in the air. Ask for some.'); return what; }
    if (what === 'help') {
      const one = /\b(one|1|a|single)\b (wing|jet|fighter)/.test(t), [n, from, , free] = C.summon(one ? 1 : 2, b.a);
      say(who, n > 0 ? `Copy. ${n === 1 ? 'One jet is' : 'Two jets are'} coming from ${from}.${free ? '' : ' They start when the runway is free.'}` : n === 0 ? 'You already have all the jets we can spare.' : 'Negative. We cannot send anyone on this flight.'); return what;
    }
    if (what === 'landing') { const w = C.shown && C.shown.wind, h = Math.round(b.a.hdg / 10) || 36, other = (h + 17) % 36 + 1, along = w ? w.x * b.a.fx + w.z * b.a.fz : -1, use = b.a.ship || along <= 0 ? h : other; o.target(b.a); say(who, `Cleared to land, runway ${String(use).padStart(2, '0')}, ${km(b.d)} km ${side(b.to)} of you. ${b.a.ship ? 'Hook down, watch the deck.' : 'Gear down, no rush.'}`); return what; }
    if (what === 'picture') { const l = C.enemies.filter(e => e.alive && e.how !== 'pass').map(e => ({ d: e.p.distanceTo(C.me.p), a: Math.atan2(e.p.x - S.p.x, -(e.p.z - S.p.z)) * 180 / Math.PI, y: e.p.y, e })).filter(q => q.d < REACH).sort((p, q) => p.d - q.d); for (const q of l) q.e.told = true; say(who, l.length ? `${l.length === 1 ? 'One enemy' : l.length + ' enemies'}. The nearest is ${km(l[0].d)} km ${side(l[0].a)}, ${Math.round(l[0].y / 100) * 100} metres high.` : 'Your sky is clear.'); return what; }
    if (what === 'way') { o.target(b.a); say(who, `We are ${km(b.d)} km ${side(b.to)} of you. Fly heading ${String(Math.round((b.to + 360) % 360)).padStart(3, '0')}.`); return what; }
    if (what === 'hello') { say(who, pick(['Loud and clear.', 'We hear you. What do you need?', 'Good to hear you up there.'])); return what; }
    if (what === 'thanks') { say(who, pick(['Any time.', 'Fly safe.'])); return what; }
    if (FS.net && FS.net.on) return '';
    say(who, 'Say again? Try: send wingmen, enemies, permission to land, or where is home.'); return '';
  }
  const QUICK = [['Send me two wingmen', 'Wingmen'], ['Attack my target', 'Attack'], ['Cover me', 'Cover me'], ['Wingmen, go home', 'Send away'], ['Any enemies near me?', 'Enemies'], ['Permission to land', 'Land'], ['Where is the nearest base?', 'Way home']];
  function show() { if (open) return; open = true; o.keys.clear(); $('radio').hidden = false; $('radioF').hidden = false; const b = base(REACH); $('radioW').textContent = b ? `${b.a.name || 'Carrier'}, ${km(b.d)} km` : 'No base in radar reach'; $('radioT').value = ''; $('radioT').focus(); }
  function hide() { if (!open) return; open = false; $('radioF').hidden = true; $('radioT').blur(); o.back(); }
  FS.radio = {
    ask, say, base, get open() { return open; }, show, hide, set talk(v) { talk = !!v; if (!talk && window.speechSynthesis) try { window.speechSynthesis.cancel(); } catch (e) { /* none */ } },
    create(opts) {
      o = opts; const Q = $('radioQ'); QUICK.forEach(([t, n], i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = `${i + 1} ${n}`; b.onclick = () => { ask(t); hide(); }; Q.append(b); });
      $('radioT').addEventListener('keydown', e => {
        e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); hide(); } else if (e.key === 'Enter') { e.preventDefault(); const t = $('radioT').value; if (t.trim()) ask(t); hide(); }
        else if (!$('radioT').value && /^[1-7]$/.test(e.key)) { e.preventDefault(); ask(QUICK[+e.key - 1][0]); hide(); }
      });
      $('radioT').addEventListener('blur', () => { if (open) hide(); }); Q.addEventListener('pointerdown', e => e.preventDefault());
    },
    // Hold to talk. The browser's own speech recognition: Chrome and Edge send the sound to their maker to turn it into text, so the first press only says so
    listen(on) {
      const R = window.SpeechRecognition || window.webkitSpeechRecognition; if (!on) { if (ear) try { ear.stop(); } catch (e) { /* over */ } return; }
      if (!R) { o.note('No voice here', 'This browser cannot listen. Use the written radio', 4); return; }
      if (!warned && !o.allowed()) { warned = true; o.note('Voice radio', 'Your browser sends your voice to Google or Microsoft to understand it. Press again if that is fine', 7); return; } o.allow(); if (ear) return;
      try {
        ear = new R(); ear.lang = 'en-US'; ear.interimResults = true; ear.maxAlternatives = 1; let said = ''; ear.onresult = e => { said = [...e.results].map(r => r[0] ? r[0].transcript : '').join(' ').replace(/\s+/g, ' ').trim(); heard(said || 'Listening'); }; ear.onerror = e => { o.note('Radio', e.error === 'not-allowed' ? 'The microphone is blocked for this page' : e.error === 'network' ? 'Voice needs the internet' : 'Nothing understood', 3); }; ear.onend = () => { ear = null; $('radio').classList.remove('on'); $('radioN').hidden = true; if (said) { const t = said; said = ''; ask(t); } };
        ear.start(); $('radio').hidden = false; $('radio').classList.add('on'); heard('Listening'); o.beep(900);
      } catch (e) { ear = null; }
    },
    tick(dt) { if (!wait.length) return; wait[0][0] -= dt; if (wait[0][0] <= 0) { const [, who, text] = wait.shift(); o.beep(700); line(who, text); speak(text); } },
    clear() { wait.length = 0; hide(); const L = $('radioL'); if (L) L.textContent = ''; },
  };
})();
