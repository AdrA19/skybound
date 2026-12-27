// How long does loading take, and where? Opens the real page in a hidden browser on the real graphics card: node tools/load.cjs . [quality] [render distance] [out.png] [seconds until the picture]
const fs = require('fs'), path = require('path'), os = require('os'), { spawn } = require('child_process');
const [,, root, quality = 'medium', sight = '1.5', out, shotAt = 3] = process.argv, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fs-load-'));
const probe = `<script>
try{localStorage.setItem('flight-sim',JSON.stringify(Object.assign(JSON.parse(localStorage.getItem('flight-sim')||'{}'),{pixel:${+(process.env.PIXEL||0)},quality:'${quality}',sight:${sight},plane:'${process.env.PLANE || 'prop'}'})))}catch(e){}
(()=>{const log=[],say=t=>log.push((performance.now()/1000).toFixed(1)+' s '+t);let was='',frames=0,worst=0,last=0,busy=0;window.addEventListener('error',e=>say('ERROR '+e.message));
const end=()=>{const g=document.createElement('canvas').getContext('webgl2'),x=g&&g.getExtension('WEBGL_debug_renderer_info');fetch('http://127.0.0.1:PORT/done',{method:'POST',mode:'no-cors',body:(x?g.getParameter(x.UNMASKED_RENDERER_WEBGL):'')+'\\n'+log.join('\\n')+'\\nframes '+frames+', longest '+worst.toFixed(0)+' ms, time in pictures over 100 ms: '+(busy/1000).toFixed(1)+' s\\n'+performance.getEntriesByType('mark').map(m=>'  '+m.name+' '+(m.startTime/1000).toFixed(2)).join('\\n')})};
new PerformanceObserver(l=>{for(const e of l.getEntries())if(e.duration>400)say('blocked for '+(e.duration/1000).toFixed(1)+' s, started '+(e.startTime/1000).toFixed(1))}).observe({type:'longtask',buffered:true});
const tick=t=>{frames++;if(last){worst=Math.max(worst,t-last);if(t-last>100)busy+=t-last}last=t;const s=document.getElementById('loadT'),b=document.getElementById('bGo'),q=document.getElementById('loadP'),n=(s?s.textContent:'gone')+' '+(q?Math.floor(parseInt(q.textContent)/10)*10+' %':'');if(n!==was){was=n;say(n)}if(b&&b.textContent==='Take off'){setTimeout(end,'${process.env.STILLS ? 1 : 0}'>0?26000:300);return}requestAnimationFrame(tick)};requestAnimationFrame(tick);setTimeout(()=>{say('GIVEN UP');end()},+'${process.env.MAX || 100}'*1000)})();
</script>`;
const html = fs.readFileSync(root + '/index.html', 'utf8').replace(/<head>|<meta charset[^>]*>/i, m => m + probe), exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(f => fs.existsSync(f));
let sent = '', kid, stop = null; const end = async t => { console.log(t); if (stop) await stop().catch(e => console.log('no profile:', e.message)); kid.kill(); setTimeout(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch (e) { /* still in use */ } process.exit(0); }, 700); };
const srv = require('http').createServer((q, r) => { if (q.method === 'POST') { let t = ''; q.on('data', d => t += d).on('end', () => { r.end(); end(t); }); } else { r.setHeader('content-type', 'text/html'); r.end(q.url === '/' ? sent : ''); } });
// PIXEL=4: pixel mode
// PROFILE=1: which functions take the time. FILE=1: opened from the disk, as by a double click
async function profile(port) {
  let page; for (let i = 0; i < 60 && !page; i++) { await new Promise(r => setTimeout(r, 100)); page = await fetch(`http://127.0.0.1:${port}/json`).then(r => r.json()).then(l => l.find(p => p.type === 'page')).catch(() => null); }
  const ws = new WebSocket(page.webSocketDebuggerUrl), wait = {}; let id = 0; await new Promise(r => { ws.onopen = r; }); ws.onmessage = e => { const m = JSON.parse(e.data); if (wait[m.id]) wait[m.id](m.result); };
  const ask = (method, params) => new Promise(r => { wait[++id] = r; ws.send(JSON.stringify({ id, method, params })); }); await ask('Profiler.enable'); await ask('Profiler.setSamplingInterval', { interval: 2000 }); await ask('Profiler.start'); await ask('Page.navigate', { url: where });
  // STILLS='[[2,"","a.png"],[20,"document.body.click()","b.png"]]' with PROFILE=1: after so many seconds run this and take a picture ("" = none)
  for (const [sec, code, file] of JSON.parse(process.env.STILLS || '[]')) setTimeout(async () => { if (code) { const r = await ask('Runtime.evaluate', { expression: code }); if (r && r.exceptionDetails) console.log('still:', r.exceptionDetails.exception.description); } if (file) { const r = await ask('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(file, Buffer.from(r.data, 'base64')); } }, sec * 1000);
  stop = async () => {
    if (process.env.STILLS) return; const { profile: p } = await ask('Profiler.stop'), by = new Map(p.nodes.map(n => [n.id, n])), self = {}, all = {}; for (const n of p.nodes) for (const c of n.children || []) by.get(c).up = n;
    p.samples.forEach((s, i) => { const ms = p.timeDeltas[i] / 1000, seen = new Set(); let n = by.get(s); const nm = q => `${q.callFrame.functionName || '(nameless)'}:${q.callFrame.lineNumber + 1}`; self[nm(n)] = (self[nm(n)] || 0) + ms; for (; n; n = n.up) { const k = nm(n); if (!seen.has(k)) { seen.add(k); all[k] = (all[k] || 0) + ms; } } });
    for (const [t, o] of [['by itself', self], ['with all it calls', all]]) console.log(t + ':\n' + Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, 45).map(([k, v]) => `  ${(v / 1000).toFixed(2)} s ${k}`).join('\n'));
  };
}
let where = '';
srv.listen(0, '127.0.0.1', () => { const port = srv.address().port, page = html.replace('127.0.0.1:PORT', '127.0.0.1:' + port); where = `http://127.0.0.1:${port}/`; if (process.env.FILE) { fs.writeFileSync(dir + '/page.html', page); where = 'file:///' + dir.replace(/\\/g, '/') + '/page.html'; } sent = page;
  const spy = process.env.PROFILE ? 9333 : 0; if (spy) profile(spy); kid = spawn(exe, [...(spy ? ['--remote-debugging-port=' + spy] : []), '--headless=new', '--use-angle=d3d11', '--enable-gpu', '--disable-extensions', '--no-first-run','--mute-audio', '--user-data-dir=' + dir, '--window-size=1600,900', spy ? 'about:blank' : where], { stdio: 'ignore' }); });
setTimeout(() => end('no answer'), (+(process.env.MAX || 100) + 12) * 1000);
