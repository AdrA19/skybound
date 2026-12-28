// Joins vendor/ and src/ into one index.html. Usage: node build.mjs
import { createHash } from 'node:crypto';
import { readdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const read = f => readFileSync(join(root, f), 'utf8').replace(/\r\n/g, '\n');
const PARTS = ['core', 'flight', 'sky', 'surfaces', 'models', 'terrain', 'airport', 'ground', 'flora', 'rubble', 'plane', 'cockpit', 'cockpits', 'paints', 'craft', 'hangar', 'apron', 'arms', 'fleet', 'civil', 'builder', 'damage', 'nuke', 'combat', 'eject', 'map', 'missions', 'career', 'antiair', 'fun', 'radio', 'net', 'sound', 'ascii', 'main'];

const names = (list, sep) => list.split(',').map(s => s.trim()).filter(Boolean)
  .map(s => { const [a, b] = s.split(/\s+as\s+/); return b ? sep(a, b) : a; }).join(', ');
const must = (src, re, to) => { if (!re.test(src)) throw new Error('Three.js layout changed: ' + re); return src.replace(re, to); };

// Three ships as two ES modules. Turn them into two functions so everything fits in one classic script.
let core = must(read('vendor/three.core.js'), /^export \{([^}]*)\};?\s*$/m, (_, l) => `return { ${names(l, (a, b) => `${b}: ${a}`)} };`);
let mod = read('vendor/three.module.js');
mod = must(mod, /^import \{([^}]*)\} from '\.\/three\.core\.js';$/m, (_, l) => `const { ${names(l, (a, b) => `${a}: ${b}`)} } = CORE;`);
mod = must(mod, /^export \{[^}]*\} from '\.\/three\.core\.js';$/m, '');
mod = must(mod, /^export \{([^}]*)\};?\s*$/m, (_, l) => `return Object.assign({}, CORE, { ${names(l, (a, b) => `${b}: ${a}`)} });`);

const js = [
  `const THREE = (function () { 'use strict';\nconst CORE = (function () {\n${core}\n})();\n${mod}\n})();`,
  'const FS = {};',
  ...PARTS.map(p => `// ===== ${p}.js =====\n${read(`src/${p}.js`)}`),
].join('\n');

const tmp = join(tmpdir(), 'flight-sim-check.js');
writeFileSync(tmp, js);
execFileSync(process.execPath, ['--check', tmp], { stdio: 'inherit' });

const safe = js.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
const face = (family, file, weights) => `@font-face{font-family:"${family}";font-weight:${weights};font-display:block;src:url(data:font/woff2;base64,${readFileSync(join(root, 'vendor/fonts', file)).toString('base64')}) format("woff2")}`;
const fonts = face('Source Serif 4', 'source-serif-4-latin-opsz-normal.woff2', '200 900') + '\n' + face('JetBrains Mono', 'jetbrains-mono-latin-wght-normal.woff2', '100 800');
// Recordings go into the page as base64 in script tags the browser does not run. Files that are not there are left out.
const list = JSON.parse(read('vendor/audio/manifest.json')), at = f => join(root, 'vendor/audio', f);
const songs = list.songs.filter(s => existsSync(at(s.file))), sfx = Object.entries(list.sfx).filter(([, f]) => existsSync(at(f)));
const hold = (id, text) => `<script type="text/plain" id="${id}">${text}</script>`, b64 = f => readFileSync(at(f)).toString('base64');
const audio = [hold('audio-list', JSON.stringify({ songs: songs.map(({ title, mood }) => ({ title, mood })), sfx: sfx.map(([k]) => k) })),
  ...sfx.map(([k, f]) => hold('sfx-' + k, b64(f)))].join('\n');
console.log(`audio: ${songs.length}/${list.songs.length} songs, ${sfx.length}/${Object.keys(list.sfx).length} effects`);
const pics = JSON.parse(read('vendor/textures/layers.json')).flatMap(n => ['c', 'n'].map(k => [`tex-${n}-${k}`, readFileSync(join(root, 'vendor/textures', `${n}-${k}.webp`)).toString('base64')]));
for (const f of existsSync(join(root, 'vendor/models')) ? readdirSync(join(root, 'vendor/models')) : []) { const [k, e] = f.split('.'); if (e === 'bin' || e === 'webp') pics.push([(e === 'bin' ? 'model-' : 'paint-') + k, readFileSync(join(root, 'vendor/models', f)).toString('base64')]); }
// While the page still downloads, small scripts between the pieces move the bar of the loading screen. The songs come last, after the game: nothing waits for them
const total = pics.reduce((n, p) => n + p[1].length, 0); let sent = 0, step = 0;
const textures = pics.map(([id, d]) => { sent += d.length; const at = sent / total, tell = at - step > 0.04; if (tell) step = at; return hold(id, d) + (tell ? `<script>LOAD(${(0.02 + 0.38 * at).toFixed(3)})</script>` : ''); }).join('\n');
const music = songs.map((s, i) => hold('song-' + i, b64(s.file))).join('\n') + '\n<i hidden></i>';
const VERSION = '__VERSION_AND_SIZE____'; let html = read('src/page.tpl').replace('<!--AUDIO-->', () => audio + '\n' + textures).replace('<!--SONGS-->', () => music).replace('/*__FONTS__*/', () => fonts).replace('/*__SCRIPT__*/', () => safe);
// The version is a fingerprint of the content: the same game always has the same one. Behind it the size in bytes, both as long as the placeholder
html = must(html, new RegExp(VERSION), createHash('sha256').update(html).digest('hex').slice(0, 10) + ' ' + String(Buffer.byteLength(html)).padStart(11, '0'));
writeFileSync(join(root, 'index.html'), html);
console.log(`index.html ${(html.length / 1048576).toFixed(2)} MB, syntax ok`);
