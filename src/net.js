// Playing with others, straight from browser to browser (WebRTC): no server, no account. One player hosts and hands out invite codes; the answer code comes back
// the same way (any chat will do). The host passes everything on, so guests only need to reach the host.
// Whoever shoots decides whether it hits; whoever is hit works out the damage. Every number from outside is checked before it is used
(function () {
  'use strict';
  const $ = id => document.getElementById(id), MOST = 7, ICE = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }], WAIT = 'skybound-join';
  const num = (v, m) => Number.isFinite(v) && Math.abs(v) <= m, nums = (a, n, m) => Array.isArray(a) && a.length === n && a.every(v => num(v, m)), word = (s, n) => String(s === undefined || s === null ? '' : s).replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n);
  let o = null, on = false, host = false, me = 1, fight = true, next = 2, sendT = 0, wait = null, code = '', back = '', state = '', by = 0, byT = 0; const links = new Map(), players = new Map();      // links: id -> {pc, ev, st}; players: id -> what is known of the others
  // ---------- codes ----------
  const b64 = u => { let s = ''; for (const b of u) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }, un64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const pump = async (u, S) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(S)).arrayBuffer());
  async function pack(q) { const u = new TextEncoder().encode(JSON.stringify(q)); return 'SKY' + (window.CompressionStream ? '1' + b64(await pump(u, new CompressionStream('deflate-raw'))) : '0' + b64(u)); }
  async function unpack(t) { t = String(t).replace(/\s+/g, ''); const i = t.indexOf('SKY'); if (i < 0 || t.length > 20000) throw new Error('code'); let u = un64(t.slice(i + 4)); if (t[i + 3] === '1') u = await pump(u, new DecompressionStream('deflate-raw')); if (u.length > 60000) throw new Error('code'); return JSON.parse(new TextDecoder().decode(u)); }
  const gathered = pc => new Promise(r => { if (pc.iceGatheringState === 'complete') return r(); const t = setTimeout(r, 3500); pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); r(); } }); });
  // ---------- connections ----------
  function wire(id, pc, ev, st) {
    const l = { id, pc, ev, st, up: false }; links.set(id, l); ev.onopen = () => { l.up = true; on = true; state = ''; back = ''; if (!host) send(ev, ['hello', o.name(), o.plane(), o.paint()]); draw(); }; for (const c of [ev, st]) c.onmessage = m => { try { if (typeof m.data === 'string' && m.data.length < 4000) got(id, JSON.parse(m.data)); } catch (e) { /* nonsense */ } };
    ev.onclose = () => lost(id); pc.onconnectionstatechange = () => { if (['failed', 'closed'].includes(pc.connectionState)) lost(id); }; return l;
  }
  function lost(id) {
    const l = links.get(id); if (!l) return; links.delete(id); try { l.pc.close(); } catch (e) { /* closed */ } if (host) { if (l.up) { gone(id); all(['bye', id]); } } else { for (const k of [...players.keys()]) gone(k); on = false; state = l.up ? 'The connection to the host is gone.' : 'No connection. Some networks do not let two games talk to each other. Try another one, for example a phone hotspot.'; o.quiet(false); } if (host && !links.size) { on = false; o.quiet(false); } draw();
  }
  const send = (c, m) => { try { if (c && c.readyState === 'open' && c.bufferedAmount < 200000) c.send(JSON.stringify(m)); } catch (e) { /* closing */ } };
  const all = (m, fast, but) => { for (const l of links.values()) if (l.up && l.id !== but) send(fast ? l.st : l.ev, m); };
  function newPc() { return new RTCPeerConnection({ iceServers: ICE }); }
  async function invite() {
    if (links.size >= MOST) { state = 'Eight players at most.'; draw(); return; } host = true; me = 1; if (wait) try { wait.pc.close(); } catch (e) { /* unused */ } state = 'Making the code…'; code = ''; draw();
    try { const pc = newPc(), ev = pc.createDataChannel('ev'), st = pc.createDataChannel('st', { ordered: false, maxRetransmits: 0 }); await pc.setLocalDescription(await pc.createOffer()); await gathered(pc); wait = { pc, ev, st, id: next++ }; code = await pack({ v: 1, id: wait.id, seed: o.seed, solo: o.solo(), hour: o.hour(), arcade: o.arcade(), fight, sdp: pc.localDescription.sdp }); state = 'Send this code to one friend, then paste the answer below.'; } catch (e) { state = 'This browser cannot connect to others.'; } draw();
  }
  async function answer(text) {
    if (!wait) { state = 'Make an invite code first.'; draw(); return; }
    try { const q = await unpack(text); if (q.id !== wait.id || typeof q.sdp !== 'string') throw new Error('other'); const w = wait; wait = null; wire(w.id, w.pc, w.ev, w.st); await w.pc.setRemoteDescription({ type: 'answer', sdp: q.sdp }); state = 'Connecting…'; code = ''; setTimeout(() => { const l = links.get(w.id); if (l && !l.up) { lost(w.id); state = 'No connection. Some networks do not let two games talk to each other. Try another one, for example a phone hotspot.'; draw(); } }, 20000); }
    catch (e) { state = 'That is not the answer to this invitation.'; } draw();
  }
  async function join(text) {
    try {
      const q = await unpack(text); if (q.v !== 1 || typeof q.sdp !== 'string' || !num(q.id, 1e6)) throw new Error('code'); const seed = word(q.seed, 60);
      if (seed !== o.seed || (q.solo === true) !== o.solo()) { try { sessionStorage.setItem(WAIT, text); } catch (e) { state = 'Open the world ' + seed + ' first.'; draw(); return; } o.world(seed, q.solo === true); return; }          // the same world for all: the page starts again with it and goes on by itself
      leave(); host = false; me = q.id; fight = q.fight !== false; o.rules(q.arcade === true, num(q.hour, 24) ? Math.abs(q.hour) : 12); state = 'Making the answer…'; draw();
      const pc = newPc(), got2 = {}; pc.ondatachannel = e => { got2[e.channel.label] = e.channel; if (got2.ev && got2.st) { const l = wire(1, pc, got2.ev, got2.st); if (got2.ev.readyState === 'open' && !l.up) got2.ev.onopen(); } };
      await pc.setRemoteDescription({ type: 'offer', sdp: q.sdp }); await pc.setLocalDescription(await pc.createAnswer()); await gathered(pc); back = await pack({ id: me, sdp: pc.localDescription.sdp }); state = 'Send this answer back to your friend. The game connects by itself once it is pasted there.';
    } catch (e) { state = 'That is not an invite code.'; } draw();
  }
  function leave() { for (const l of [...links.values()]) { links.delete(l.id); try { l.pc.close(); } catch (e) { /* closed */ } } if (wait) try { wait.pc.close(); } catch (e) { /* unused */ } wait = null; for (const k of [...players.keys()]) gone(k); const was = on; on = false; code = back = ''; state = ''; if (was) o.quiet(false); draw(); }
  // ---------- messages ----------
  // Only names of the NATO alphabet, each one once
  function meet(id, n, type, paint) { const p = players.get(id) || { id, kills: 0, deaths: 0 }; { const N = FS.fun.NATO, taken = q => q === o.name() || [...players.values()].some(x => x.id !== id && x.name === q); p.name = word(n, 16); if (!N.includes(p.name) || taken(p.name)) p.name = N.slice().reverse().find(q => !taken(q)); } p.type = FS.flight.SPECS[type] && FS.craft.D[type] ? type : 'f16'; p.paint = FS.craft.LIVERIES[paint] ? paint : 'own'; const is = players.has(id); players.set(id, p); FS.combat.peer(id, p, !fight); if (!is) o.say(p.name, 'joined'); draw(); }
  function gone(id) { const p = players.get(id); if (!p) return; players.delete(id); FS.combat.peerGone(id); o.say(p.name, 'left'); draw(); }
  function got(from, m) {
    if (!Array.isArray(m)) return; let [k, ...a] = m; if (k === 'by') { if (host) return; from = a[0]; m = a[1]; if (!num(from, 1e6) || !Array.isArray(m)) return; [k, ...a] = m; } else if (host && k !== 'hello') { if (k === 'hit' || k === 'mhit') { if (a[0] !== me) { const l = links.get(a[0]); if (l) send(l.ev, ['by', from, m]); return; } } else all(['by', from, m], k === 's', from); }
    if (k === 'hello' && host) { meet(from, a[0], a[1], a[2]); const l = links.get(from); send(l.ev, ['room', fight, [[1, o.name(), o.plane(), o.paint()], ...[...players.values()].filter(p => p.id !== from).map(p => [p.id, p.name, p.type, p.paint])]]); const p = players.get(from); all(['meet', from, p.name, p.type, p.paint], false, from); return; }
    if (k === 'room' && !host && from === 1) { fight = a[0] !== false; if (Array.isArray(a[1])) for (const q of a[1].slice(0, 8)) if (Array.isArray(q) && num(q[0], 1e6)) meet(q[0], q[1], q[2], q[3]); return; }
    if (k === 'meet' && !host && from === 1 && num(a[0], 1e6)) { meet(a[0], a[1], a[2], a[3]); return; } if (k === 'bye' && !host && from === 1) { gone(a[0]); return; }
    const p = players.get(from); if (!p) return;
    if (k === 's') { if (nums(a[0], 3, 3e6) && nums(a[1], 4, 1.01) && nums(a[2], 3, 3000) && num(a[3], 255)) FS.combat.peerState(from, a[0], a[1], a[2], a[3]); }
    else if (k === 'plane') meet(from, p.name, a[0], a[1]); else if (k === 'say') o.say(p.name, word(a[0], 160));
    else if (k === 'hit' && fight && a[0] === me && nums(a[1], 3, 60) && num(a[2], 4) && num(a[3], 12)) { by = from; byT = 12; FS.combat.hurtMe(a[1], Math.max(0.3, a[2]), Math.max(0, a[3])); } else if (k === 'mhit' && fight && a[0] === me) { by = from; byT = 20; FS.combat.hurtMe(null); }
    else if (k === 'msl' && fight && nums(a[1], 3, 3e6) && nums(a[2], 3, 1.5) && nums(a[3], 3, 3000)) FS.combat.peerMissile(from, a[0] === me, a[1], a[2], a[3]); else if (k === 'flare') FS.combat.peerFlare(from);
    else if (k === 'dead') { p.deaths++; FS.combat.peerDown(from); if (a[0] === me) { o.killed(p); } else { const q = players.get(a[0]); if (q) q.kills++; o.say(p.name, q ? `was shot down by ${q.name}` : 'crashed'); } draw(); }
  }
  // ---------- page ----------
  function draw() {
    const P = $('p-net'); if (!P || !o) return; const B = $('netB'); if (!B) return; B.textContent = ''; const add = (t, x, c) => { const e = document.createElement(t); if (x !== undefined) e.textContent = x; if (c) e.className = c; B.append(e); return e; }, btn = (t, c, f) => { const b = add('button', t, c); b.onclick = f; return b; };
    const area = (v, ro, label) => { const t = add('textarea'); t.value = v; t.readOnly = ro; t.rows = 4; t.spellcheck = false; t.setAttribute('aria-label', label); if (ro) t.onfocus = () => t.select(); return t; }, copy = v => { const b = btn('Copy the code', 'alt', async () => { try { await navigator.clipboard.writeText(v); b.textContent = 'Copied'; } catch (e) { b.textContent = 'Select it and copy by hand'; } }); };
    if (state) add('p', state, 'note');
    if (on) { add('h2', fight ? 'In this fight' : 'Flying together'); const l = add('ul', undefined, 'news'), li = t => { const e = document.createElement('li'); e.textContent = t; l.append(e); }; li(`${o.name()} (you), ${o.kills()} shot down`); for (const p of players.values()) li(`${p.name}, ${o.nameOf(p.type)}${fight ? `, ${p.kills} shot down` : ''}`); btn('Fly', 'go', () => o.fly(me, fight)); }
    if (!on && !back) { add('h2', 'Join a friend'); const t = area('', false, 'Invite code'); t.placeholder = 'Paste the invite code here'; btn('Join', 'go', () => join(t.value)); }
    if (back && !on) { add('h2', 'Your answer'); area(back, true, 'Answer code'); copy(back); }
    if ((host || !on) && !back) {
      add('h2', on ? 'Invite another friend' : 'Host a game'); if (!links.size) { const s = add('label', 'What do you want to do? ', 'set'), c = document.createElement('select'); for (const [v, n] of [['1', 'Fight each other'], ['0', 'Just fly together']]) { const q = document.createElement('option'); q.value = v; q.textContent = n; c.append(q); } c.value = fight ? '1' : '0'; c.onchange = () => { fight = c.value === '1'; if (wait) invite(); }; s.append(c); }
      if (code) { area(code, true, 'Invite code'); copy(code); add('p', 'Every friend needs a code of their own.'); const t = area('', false, 'Answer code'); t.placeholder = 'Paste the answer of your friend here'; btn('Connect', 'go', () => answer(t.value)); } else btn('Make an invite code', on ? 'alt' : 'go', invite);
    }
    if (on || back || code) btn('Leave', 'alt', leave);
  }
  FS.net = {
    get on() { return on; }, get fight() { return on && fight; }, get names() { return [...players.values()]; }, draw, leave, invite, answer, join, get codes() { return { code, back, state }; },
    create(opts) { o = opts; let t = ''; try { t = sessionStorage.getItem(WAIT) || ''; sessionStorage.removeItem(WAIT); } catch (e) { /* private mode */ } draw(); if (t) { o.open(); join(t); } },
    say(t) { all(['say', word(t, 160)]); }, plane() { if (on) all(['plane', o.plane(), o.paint()]); },
    hit(id, at, r, dmg) { if (on && fight) { const m = ['hit', id, at.map(v => +v.toFixed(2)), +r.toFixed(2), +dmg.toFixed(2)]; if (host) { const l = links.get(id); if (l) send(l.ev, m); } else all(m); } }, mhit(id) { if (on && fight) { const m = ['mhit', id]; if (host) { const l = links.get(id); if (l) send(l.ev, m); } else all(m); } },
    missile(id, p, d, v) { if (on && fight) all(['msl', id || 0, p, d, v]); }, flare() { if (on) all(['flare']); }, died() { if (on) { all(['dead', byT > 0 ? by : 0]); by = 0; } },
    // Twenty times a second: where you are. bits: 1 gun, 2 gear down, 4 burner, 8 on the ground
    tick(dt, S, flying, gun) {
      if (byT > 0) byT -= dt; if (!on) return; o.quiet(true); if (!flying || S.crashed || (sendT -= dt) > 0) return; sendT = 0.05; const f = v => Math.round(v * 100) / 100, g = v => Math.round(v * 1e4) / 1e4;
      all(['s', [f(S.p.x), f(S.p.y), f(S.p.z)], [g(S.q.x), g(S.q.y), g(S.q.z), g(S.q.w)], [f(S.v.x), f(S.v.y), f(S.v.z)], (gun ? 1 : 0) | (S.gearPos > 0.5 ? 2 : 0) | (S.thr > 0.95 ? 4 : 0) | (S.onGround ? 8 : 0)], true);
    },
  };
})();
