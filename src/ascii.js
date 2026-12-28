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
  FS.ascii = {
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
