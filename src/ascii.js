// ASCII mode: the finished picture is read back and drawn again as coloured letters. The size of a letter can be chosen.
// Each cell looks at its part of the picture: brightness picks the letter (measured by how much ink it has), a clear edge picks | / - \ instead.
(function () {
  'use strict';
  const RAMP = ' .\'`,:;-~=+*!?icvxzsjtfLJCYUXZOQ0mwqpdbkhao#%&8WMB@$', EDGE = '|/-\\', N = 48, GW = 36, GH = 60;
  let size = 0, shot = null, atlas = null, mat = null, scene = null, cam = null, broken = false; const V2 = () => new THREE.Vector2(), buf = V2(), zero = V2();
  // All letters in one row, from empty to full, then the four edges. Drawn at the size they are shown in: shrunk ones turn into blocks
  const sets = new Map(), last = ['', ''];          // the letters of the big picture and of the small ones
  let row = null; const fill = new Array(N + 4).fill(0);
  function letters(cw, ch) {
    const c = document.createElement('canvas'), draw = (g, sign, x, w, h) => { g.font = `700 ${h * 0.86}px "JetBrains Mono", Consolas, monospace`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.save(); g.beginPath(); g.rect(x, 0, w, h); g.clip(); g.fillText(sign, x + w / 2, h * 0.53); g.restore(); };
    if (!row) { c.width = GW; c.height = GH; const g = c.getContext('2d', { willReadFrequently: true }), ink = [...RAMP].map(sign => { g.clearRect(0, 0, GW, GH); draw(g, sign, 0, GW, GH); const d = g.getImageData(0, 0, GW, GH).data; let s = 0; for (let i = 3; i < d.length; i += 4) s += d[i]; return [s, sign]; }).sort((a, b) => a[0] - b[0]);
    const most = ink[ink.length - 1][0] || 1; row = []; for (let i = 0; i < N; i++) { const want = most * i / (N - 1); row.push(ink.reduce((a, b) => Math.abs(b[0] - want) < Math.abs(a[0] - want) ? b : a)[1]); } }
    const s = document.createElement('canvas'); s.width = cw * (N + 4); s.height = ch; const h = s.getContext('2d'); [...row, ...EDGE].forEach((sign, i) => draw(h, sign, i * cw, cw, ch));
    // how much of its cell each letter fills
    { const d = h.getImageData(0, 0, s.width, ch).data; for (let i = 0; i < N + 4; i++) { let sum = 0; for (let y = 0; y < ch; y++) for (let x = i * cw; x < (i + 1) * cw; x++) sum += d[(y * s.width + x) * 4 + 3]; fill[i] = sum / 255 / cw / ch; } }
    const t = new THREE.CanvasTexture(s); t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.NearestFilter; return t;
  }
  function create() {
    mat = new THREE.ShaderMaterial({
      uniforms: { tShot: { value: null }, tAbc: { value: null }, uRes: { value: V2() }, uCell: { value: V2() }, uFill: { value: fill } }, depthTest: false, depthWrite: false, toneMapped: false,
      vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `uniform sampler2D tShot, tAbc;
uniform vec2 uRes, uCell;
uniform float uFill[${N + 4}];
float lum(vec3 c) { return dot(c, vec3(0.3, 0.59, 0.11)); }
void main() {
  vec2 px = gl_FragCoord.xy, top = vec2(px.x, uRes.y - px.y), id = floor(top / uCell), in1 = fract(top / uCell);
  vec3 sum = vec3(0.0); float L[9];
  for (int j = 0; j < 3; j++) for (int i = 0; i < 3; i++) {
    vec3 part = vec3(0.0);
    for (int b = 0; b < 2; b++) for (int a = 0; a < 2; a++) { vec2 p = (id + (vec2(float(i), float(j)) + 0.25 + 0.5 * vec2(float(a), float(b))) / 3.0) * uCell; part += texture2D(tShot, vec2(p.x, uRes.y - p.y) / uRes).rgb; }
    part *= 0.25; sum += part; L[j * 3 + i] = lum(part);
  }
  vec3 c = sum / 9.0; float l = lum(c); c = clamp(mix(vec3(l), c, 1.12), 0.0, 1.0);
  float gx = L[2] + 2.0 * L[5] + L[8] - L[0] - 2.0 * L[3] - L[6], gy = L[6] + 2.0 * L[7] + L[8] - L[0] - 2.0 * L[1] - L[2], g = length(vec2(gx, gy));
  float k = floor(pow(clamp((l - 0.04) * 1.15, 0.0, 1.0), 0.95) * ${(N - 1).toFixed(1)} + 0.5);
  if (g > 0.34 + 0.4 * l) { float t = mod(atan(gy, gx) + 3.14159265, 3.14159265) / 3.14159265; k = ${N.toFixed(1)} + (t < 0.125 || t > 0.875 ? 0.0 : t < 0.375 ? 1.0 : t < 0.625 ? 2.0 : 3.0); }
  float ink = texture2D(tAbc, vec2((k + clamp(in1.x, 0.02, 0.98)) / ${(N + 4).toFixed(1)}, 1.0 - in1.y)).a;
  // The letter is brighter than the spot, its ground darker: together exactly as much light as in the normal picture
  float d = uFill[int(k + 0.5)], most = max(c.r, max(c.g, c.b)); vec3 light = pow(c, vec3(2.2)), sign = pow(c / max(most, 0.02) * mix(most, 1.0, 0.5), vec3(2.2)) * smoothstep(0.0, 0.06, most);
  float room = 0.75 * max(light.r, max(light.g, light.b)) / max(d * max(sign.r, max(sign.g, sign.b)), 1e-5); sign = max(sign * min(1.0, room), light);
  vec3 ground = max((light - d * sign) / max(1.0 - d, 0.05), 0.0);
  gl_FragColor = vec4(pow(mix(ground, sign, ink), vec3(1.0 / 2.2)), 1.0);
}` });
    scene = new THREE.Scene(); const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); q.frustumCulled = false; scene.add(q); cam = new THREE.Camera();
  }
  // ---------- the same for flat pictures: aiming marks, maps, icons, flags. One small WebGL canvas turns any drawing into letters ----------
  let flat = null; const abc = new Map();
  function flatten(src, w, h, cell) {
    if (flat === false) return null;
    if (!flat) {
      const c = document.createElement('canvas'), gl = c.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false }); if (!gl) { flat = false; return null; }
      const sh = (t, code) => { const s = gl.createShader(t); gl.shaderSource(s, code); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error('ASCII', gl.getShaderInfoLog(s)); return s; }, p = gl.createProgram();
      gl.attachShader(p, sh(gl.VERTEX_SHADER, 'attribute vec2 a; void main() { gl_Position = vec4(a, 0.0, 1.0); }'));
      gl.attachShader(p, sh(gl.FRAGMENT_SHADER, `precision highp float;
uniform sampler2D tSrc, tAbc; uniform vec2 uRes, uCell; uniform float uTop;
float lum(vec3 c) { return dot(c, vec3(0.3, 0.59, 0.11)); }
void main() {
  vec2 px = vec2(gl_FragCoord.x, uTop - gl_FragCoord.y), id = floor(px / uCell), in1 = fract(px / uCell);
  vec4 sum = vec4(0.0), best = vec4(0.0); vec2 mean = vec2(0.0); float xx = 0.0, yy = 0.0, xy = 0.0, W = 0.0, L[9];
  for (int j = 0; j < 3; j++) for (int i = 0; i < 3; i++) {
    vec4 part = vec4(0.0);
    for (int b = 0; b < 2; b++) for (int a = 0; a < 2; a++) {
      vec2 q = (vec2(float(i), float(j)) + 0.25 + 0.5 * vec2(float(a), float(b))) / 3.0; vec4 t = texture2D(tSrc, (id + q) * uCell / uRes);
      part += t; if (t.a > best.a) best = t; float w = t.a * t.a * t.a * t.a; W += w; mean += q * w; xx += q.x * q.x * w; yy += q.y * q.y * w; xy += q.x * q.y * w;          // a line on a faint ground still counts as a line
    }
    part *= 0.25; sum += part; L[j * 3 + i] = lum(part.rgb);
  }
  sum /= 9.0; float A = sum.a; if (best.a < 0.05) { gl_FragColor = vec4(0.0); return; }
  vec3 c = A > 0.85 ? sum.rgb / A : best.rgb / best.a; float l = lum(c), k, ink, most = max(c.r, max(c.g, c.b)); vec4 ground;
  if (A > 0.85) {                                            // a filled place, like the big picture
    float gx = L[2] + 2.0 * L[5] + L[8] - L[0] - 2.0 * L[3] - L[6], gy = L[6] + 2.0 * L[7] + L[8] - L[0] - 2.0 * L[1] - L[2], g = length(vec2(gx, gy));
    k = floor(clamp((l - 0.12) * 1.15, 0.0, 1.0) * ${(N - 1).toFixed(1)} + 0.5);
    if (g > 0.34 + 0.4 * l) { float t = mod(atan(gy, gx) + 3.14159265, 3.14159265) / 3.14159265; k = ${N.toFixed(1)} + (t < 0.125 || t > 0.875 ? 0.0 : t < 0.375 ? 1.0 : t < 0.625 ? 2.0 : 3.0); }
    ground = vec4(sum.rgb * 0.62, A); best.a = 1.0;
  } else {                                                   // a line: its direction picks the letter
    W = max(W, 0.00001); mean /= W; xx = xx / W - mean.x * mean.x; yy = yy / W - mean.y * mean.y; xy = xy / W - mean.x * mean.y;
    float far = sqrt((xx - yy) * (xx - yy) + 4.0 * xy * xy) / (xx + yy + 0.0001), t = 0.5 * atan(2.0 * xy, xx - yy) / 3.14159265;
    if (far > 0.4) k = ${N.toFixed(1)} + (abs(t) < 0.11 ? 2.0 : abs(t) > 0.39 ? 0.0 : t > 0.0 ? 3.0 : 1.0); else k = floor(clamp(sqrt(A) * (0.35 + 0.65 * l), 0.0, 1.0) * ${(N - 1).toFixed(1)} + 0.5);
    ground = vec4(sum.rgb * 0.45, max(A, best.a * 0.3) * 0.85); if (best.a > 0.3 && A < 0.6) ground = vec4(sum.rgb * 0.12, best.a * 0.68);          // dark behind a line, or it is lost in front of a cloud
  }
  ink = texture2D(tAbc, vec2((k + clamp(in1.x, 0.03, 0.97)) / ${(N + 4).toFixed(1)}, in1.y)).a * best.a;
  vec3 bright = c / max(most, 0.02) * mix(most, 1.0, 0.45) * smoothstep(0.0, 0.06, most); gl_FragColor = vec4(mix(ground.rgb, bright, ink), mix(ground.a, 1.0, ink));
}`));
      gl.linkProgram(p); gl.useProgram(p); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.bindAttribLocation(p, 0, 'a'); const at = gl.getAttribLocation(p, 'a'); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
      const U = {}; for (const n of ['tSrc', 'tAbc', 'uRes', 'uCell', 'uTop']) U[n] = gl.getUniformLocation(p, n); gl.uniform1i(U.tSrc, 0); gl.uniform1i(U.tAbc, 1);
      const tex = near => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); for (const [a, b] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, near ? gl.NEAREST : gl.LINEAR], [gl.TEXTURE_MAG_FILTER, near ? gl.NEAREST : gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, a, b); return t; };
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); flat = { c, gl, U, tex, src: tex(false) };
    }
    const { c, gl, U } = flat; if (gl.isContextLost()) return null; if (c.width < w || c.height < h) { c.width = Math.max(c.width, w); c.height = Math.max(c.height, h); }
    const ch = Math.max(5, Math.round(cell)), cw = Math.max(3, Math.round(ch * 0.6)), key = cw + ',' + ch; gl.activeTexture(gl.TEXTURE1); let a = abc.get(key);
    if (!a) { const t = letters(cw, ch); a = flat.tex(true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, t.image); t.dispose(); abc.set(key, a); } else gl.bindTexture(gl.TEXTURE_2D, a);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, flat.src); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.viewport(0, c.height - h, w, h); gl.disable(gl.BLEND); gl.uniform2f(U.uRes, w, h); gl.uniform2f(U.uCell, cw, ch); gl.uniform1f(U.uTop, c.height); gl.drawArrays(gl.TRIANGLES, 0, 3); return c;
  }
  // A second canvas to draw on in place of the real one. Its shapes arrive there as letters, words stay words
  const twins = new Map(), KEEP = ['font', 'textAlign', 'textBaseline', 'fillStyle', 'strokeStyle', 'globalAlpha', 'lineWidth', 'lineJoin'];
  function twin(cv) {
    let T = twins.get(cv); if (T) { if (T.c.width !== cv.width || T.c.height !== cv.height) { T.c.width = cv.width; T.c.height = cv.height; } return T; }
    const c = document.createElement('canvas'), g = c.getContext('2d'), said = []; c.width = cv.width; c.height = cv.height; T = { c, g, fresh: false }; twins.set(cv, T);
    for (const how of ['fillText', 'strokeText']) g[how] = (...a) => { const o = { how, a, m: g.getTransform() }; for (const k of KEEP) o[k] = g[k]; said.push(o); };
    const clear = g.clearRect; g.clearRect = function (...a) { T.fresh = true; clear.apply(g, a); };
    T.flush = cell => {
      const to = cv.getContext('2d'), pic = flatten(c, c.width, c.height, cell); T.fresh = false; to.save(); to.setTransform(1, 0, 0, 1, 0, 0); to.globalAlpha = 1; to.clearRect(0, 0, cv.width, cv.height); to.drawImage(pic || c, 0, 0, c.width, c.height, 0, 0, c.width, c.height);
      for (const o of said) { for (const k of KEEP) to[k] = o[k]; to.setTransform(o.m); if (o.how === 'fillText') { to.lineWidth = 3; to.lineJoin = 'round'; to.strokeStyle = 'rgba(8,12,13,.8)'; to.strokeText(...o.a); } to[o.how](...o.a); } said.length = 0; to.restore();
    };
    return T;
  }
  // Icons, logo, flags and photos of the menu: over each lies its picture in letters
  const over = new Map(); let ticking = 0;
  function put(el, src, w, h) {
    const o = over.get(el), c = o.c, k = window.devicePixelRatio || 1, W = Math.max(1, Math.round(w * k)), H = Math.max(1, Math.round(h * k)), s = document.createElement('canvas'); s.width = W; s.height = H; s.getContext('2d').drawImage(src, 0, 0, W, H);
    const pic = flatten(s, W, H, Math.max(5, Math.min(9, h / 6)) * k); if (c.width !== W) c.width = W; if (c.height !== H) c.height = H; const g = c.getContext('2d'); g.clearRect(0, 0, W, H); g.drawImage(pic || s, 0, 0, W, H, 0, 0, W, H);
  }
  function dress() {
    const on = size > 0 && !broken; for (const [el, o] of over) if (!on || !el.isConnected) { o.c.remove(); over.delete(el); } if (!on) { if (ticking) clearInterval(ticking); ticking = 0; return; }
    for (const el of document.querySelectorAll('.shell svg, .shell img, .shell canvas:not(.asc):not([data-asc])')) {
      const r = el.getBoundingClientRect(); let o = over.get(el); if (r.width < 5 || r.height < 5) { if (o) o.c.style.display = 'none'; continue; }
      if (!o) { o = { c: document.createElement('canvas'), key: '' }; o.c.className = 'asc'; o.c.setAttribute('aria-hidden', 'true'); over.set(el, o); } if (o.c.previousSibling !== el) el.after(o.c); o.c.style.display = '';
      const p = o.c.offsetParent; if (!p) continue; const q = p.getBoundingClientRect(), u = q.width / p.offsetWidth || 1, w = r.width / u, h = r.height / u; Object.assign(o.c.style, { left: `${(r.left - q.left) / u + p.scrollLeft - p.clientLeft}px`, top: `${(r.top - q.top) / u + p.scrollTop - p.clientTop}px`, width: `${w}px`, height: `${h}px` });
      if (el.tagName === 'CANVAS') { put(el, el, r.width, r.height); continue; }
      const look = getComputedStyle(el), key = [el.tagName === 'IMG' ? el.src.length + el.src.slice(-60) : el.outerHTML.length + el.outerHTML.slice(-80), look.color, look.stroke, look.fill, Math.round(r.width), Math.round(r.height)].join(); if (o.key === key) continue;
      if (el.tagName === 'IMG') { if (el.complete && el.naturalWidth) { o.key = key; put(el, el, r.width, r.height); } continue; }
      o.key = key; const copy = el.cloneNode(true), A = [el, ...el.querySelectorAll('*')], B = [copy, ...copy.querySelectorAll('*')]; A.forEach((a, i) => { const s = getComputedStyle(a); for (const k of ['fill', 'stroke', 'stroke-width', 'stroke-linecap', 'opacity']) B[i].style.setProperty(k, k === 'opacity' && !i ? 1 : s.getPropertyValue(k)); });
      copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); copy.setAttribute('width', r.width * 2); copy.setAttribute('height', r.height * 2); const im = new Image(); im.onload = () => { if (over.get(el) === o) put(el, im, r.width, r.height); }; im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(copy));
    }
  }
  FS.ascii = {
    twin,
    // the drawing surface for this canvas: its own, or the one for letters
    on2d(cv) { return size > 0 && !broken ? twin(cv).g : cv.getContext('2d'); },
    done(cv, cell) { if (size > 0 && !broken) twin(cv).flush(cell); },
    dress() { dress(); if (size > 0 && !ticking) ticking = setInterval(dress, 220); },
    get on() { return size > 0 && !broken; },
    set size(v) { size = v; broken = false; }, get size() { return size; },
    // After the whole picture of this frame has been drawn
    // rects: only these places of the page, with letters of their own size
    draw(rn, rects, own) {
      if (!size || broken) return;
      try {
        if (!mat) create(); rn.getDrawingBufferSize(buf); const w = buf.x, h = buf.y;
        if (!shot || shot.image.width !== w || shot.image.height !== h) { if (shot) shot.dispose(); shot = new THREE.FramebufferTexture(w, h); shot.minFilter = shot.magFilter = THREE.LinearFilter; shot.generateMipmaps = false; shot.colorSpace = THREE.NoColorSpace; }
        rn.setRenderTarget(null); rn.copyFramebufferToTexture(shot, zero); const k = rn.getPixelRatio(), ch = Math.max(5, Math.round((own || size) * k)), cw = Math.max(3, Math.round(ch * 0.6));          // whole pixels, or the letters make waves
        const key = cw + ',' + ch; let A = sets.get(key);
        if (!A) { for (const [q, o] of sets) if (q !== last[0] && q !== last[1]) { o.t.dispose(); sets.delete(q); } A = { t: letters(cw, ch), fill: fill.slice() }; sets.set(key, A); }
        last[rects ? 1 : 0] = key; mat.uniforms.tAbc.value = A.t; mat.uniforms.uFill.value = A.fill;
        mat.uniforms.tShot.value = shot; mat.uniforms.uRes.value.set(w, h); mat.uniforms.uCell.value.set(cw, ch);
        const auto = rn.autoClear, sh = rn.shadowMap.autoUpdate; rn.autoClear = false; rn.shadowMap.autoUpdate = false;
        if (rects) { rn.setScissorTest(true); for (const r of rects) { rn.setScissor(r.left, innerHeight - r.bottom, r.width, r.height); rn.render(scene, cam); } rn.setScissorTest(false); } else rn.render(scene, cam);
        rn.autoClear = auto; rn.shadowMap.autoUpdate = sh;
      } catch (e) { broken = true; console.error('ASCII mode', e); }
    },
  };
})();
