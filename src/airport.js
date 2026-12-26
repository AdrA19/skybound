// Airports: runway, taxiways and apron as one flat mesh with markings drawn in the shader, buildings,
// windsock, parked planes and grass close to the runway. The ground plan comes from W.layout in core.js.
// Local axes of the group: -Z = along the runway (u), +X = right of it (v), y = 0 is the pad.
(function () {
  'use strict';
  const RAD = Math.PI / 180;
  const KIND = { runway: 0, taxi: 1, stub: 2, apron: 3, grass: 4, line: 5 };
  const LIFT = 0.02;            // pavement above the pad; further away the shader pulls it toward the eye

  // ---------- runway numbers: a distance picture of the digits, 6.1 m wide and 18.3 m high ----------
  const SCALE = 5.9, CW = 64, CH = 128, MX = 14, MY = 10;
  const DIGITS = [
    [[0.75, 2.25, 0.75, 16.05, 2.25, 17.55, 3.85, 17.55, 5.35, 16.05, 5.35, 2.25, 3.85, 0.75, 2.25, 0.75, 0.75, 2.25]],
    [[1.6, 15.4, 3.2, 17.3, 3.2, 0.75]],
    [[0.75, 14.6, 0.75, 16.05, 2.25, 17.55, 3.85, 17.55, 5.35, 16.05, 5.35, 11.6, 0.75, 3.4, 0.75, 0.75, 5.35, 0.75]],
    [[0.75, 15, 0.75, 16.05, 2.25, 17.55, 3.85, 17.55, 5.35, 16.05, 5.35, 10.8, 3.95, 9.4, 2.4, 9.4], [3.95, 9.4, 5.35, 8, 5.35, 2.25, 3.85, 0.75, 2.25, 0.75, 0.75, 2.25, 0.75, 3.4]],
    [[4.3, 0.75, 4.3, 17.55, 0.75, 6.6, 0.75, 5.2, 5.35, 5.2]],
    [[5.35, 17.55, 0.75, 17.55, 0.75, 10.4, 3.85, 10.4, 5.35, 8.9, 5.35, 2.25, 3.85, 0.75, 2.25, 0.75, 0.75, 2.25, 0.75, 3.3]],
    [[5.35, 15, 5.35, 16.05, 3.85, 17.55, 2.25, 17.55, 0.75, 16.05, 0.75, 2.25, 2.25, 0.75, 3.85, 0.75, 5.35, 2.25, 5.35, 8.7, 3.85, 10.2, 0.75, 10.2]],
    [[0.75, 17.55, 5.35, 17.55, 5.35, 15.8, 2.3, 0.75]],
    [[2.25, 9.4, 0.75, 10.9, 0.75, 16.05, 2.25, 17.55, 3.85, 17.55, 5.35, 16.05, 5.35, 10.9, 3.85, 9.4, 2.25, 9.4, 0.75, 7.9, 0.75, 2.25, 2.25, 0.75, 3.85, 0.75, 5.35, 2.25, 5.35, 7.9, 3.85, 9.4]],
    [[0.75, 3.3, 0.75, 2.25, 2.25, 0.75, 3.85, 0.75, 5.35, 2.25, 5.35, 16.05, 3.85, 17.55, 2.25, 17.55, 0.75, 16.05, 0.75, 9.6, 2.25, 8.1, 5.35, 8.1]],
  ];
  function makeDigits() {
    const W = CW * 5, H = CH * 2, data = new Uint8Array(W * H);
    DIGITS.forEach((paths, n) => {
      const seg = [];
      for (const p of paths) for (let i = 0; i + 3 < p.length; i += 2) {
        const dx = p[i + 2] - p[i], dy = p[i + 3] - p[i + 1], l = Math.hypot(dx, dy);
        seg.push([(p[i] + p[i + 2]) / 2, (p[i + 1] + p[i + 3]) / 2, dx / l, dy / l, l / 2 + 0.7]);
      }
      const ox = (n % 5) * CW, oy = Math.floor(n / 5) * CH;
      for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
        const px = (x + 0.5 - MX) / SCALE, py = (y + 0.5 - MY) / SCALE;
        let best = 9;
        for (const s of seg) {
          const ax = px - s[0], ay = py - s[1];
          const a = Math.abs(ax * s[2] + ay * s[3]) - s[4], b = Math.abs(ay * s[2] - ax * s[3]) - 0.75;
          const d = Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0);
          if (d < best) best = d;
        }
        data[(oy + y) * W + ox + x] = Math.max(0, Math.min(255, Math.round((0.5 - best / 4) * 255)));
      }
    });
    const t = new THREE.DataTexture(data, W, H, THREE.RedFormat, THREE.UnsignedByteType);
    t.magFilter = t.minFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    return t;
  }

  // ---------- pavement ----------
  const uDigits = { value: null };
  const PAVE_VERT = `
attribute vec4 aP;
attribute float aK;
varying vec4 vP;
varying float vK;
`;
  // vP: along, across (metres), half width, distance to the end of the piece
  const paveFrag = () => {
    const s = FS.surfaces, col = s.glCol;
    return s.glsl.hash() + s.glsl.box + s.glsl.tile() + `
uniform sampler2D uDigits;
uniform vec4 uRunway;
uniform vec3 uEnds;
varying vec4 vP;
varying float vK;
float gRough;
vec4 fsPavement() {
  vec2 fw = max(vec2(length(vec2(dFdx(vP.x), dFdy(vP.x))), length(vec2(dFdx(vP.y), dFdy(vP.y)))), vec2(0.01));
  float px = max(fw.x, fw.y);
  float kind = floor(vK + 0.5);
  float layer = kind == 3.0 ? 7.0 : (kind == 4.0 ? 0.0 : 6.0);
  vec4 grain = fsTex(vec3(vP.xy * 0.25, layer));
  vec4 stain = fsTex(vec3(vP.y * 0.11, vP.x * 0.023, 4.0));
  vec4 patchy = fsTex(vec3(vP.xy * 0.017, 8.0));
  vec4 streak = fsTex(vec3(vP.x / 80.0, vP.y * 0.7, 4.0));

  // Runway: q.x = metres past the threshold, q.y = metres right of the centreline, seen by the landing pilot.
  float halfL = uRunway.x * 0.5;
  float halfW = uRunway.y * 0.5;
  float cls = uRunway.z;
  bool farEnd = vP.x > 0.0;
  vec2 q = vec2(halfL - abs(vP.x), farEnd ? -vP.y : vP.y);
  float ay = abs(q.y);
  float numAt = cls > 1.5 ? 64.0 : 12.0;
  int num = int((farEnd ? uEnds.y : uEnds.x) + 0.5);
  int tens = num / 10;
  int digit = num;
  float left = -3.05;
  if (num > 9) {
    digit = q.y < 0.0 ? tens : num - tens * 10;
    left = q.y < 0.0 ? -8.4 : 2.3;
  }
  vec2 c = vec2(q.y - left, q.x - numAt);
  vec2 cell = vec2(float(digit - (digit / 5) * 5), float(digit / 5));
  vec2 duv = (cell * vec2(${CW}.0, ${CH}.0) + vec2(${MX}.0, ${MY}.0) + clamp(c, vec2(-1.0), vec2(7.1, 19.3)) * ${SCALE}) / vec2(${CW * 5}.0, ${CH * 2}.0);
  float ink = (texture2D(uDigits, duv).r - 0.5) * 4.0;
  float fine = max(sqrt(fw.x * fw.y), 0.02);
  ink = mix(clamp(ink / fine + 0.5, 0.0, 1.0), 0.4, smoothstep(1.5, 5.0, fine));
  ink *= fsBox(c.x, -0.2, 6.3, fw.y) * fsBox(c.y, -0.2, 18.5, fw.x);

  float age = uRunway.w;
  float wear = (grain.g - 0.5) * 0.8 + (stain.g - 0.5) * 0.7 + (patchy.g - 0.5) * 0.6;
  vec3 tar = mix(${col('#505153')}, ${col('#75736D')}, clamp(age + (patchy.g - 0.5) * 0.5, 0.0, 1.0));
  vec3 base = tar;
  float white = 0.0;
  float yellow = 0.0;
  float fray = 0.5;
  gRough = 0.92;

  if (kind < 3.0) {
    ivec2 lane = ivec2(floor(vec2((vP.y + 90.0) / 7.5, vP.x / 140.0)));
    base *= 0.96 + 0.09 * hash2f(lane, 51u);
    base *= 1.0 - 0.32 * fsDash(vP.y, 7.5, 0.07, fw.y);
    base *= 1.0 - 0.3 * fsDash(vP.x + (stain.g - 0.5) * 6.0, 23.0, 0.07, fw.x);
  }
  if (kind == 0.0) {
    float lineAt = numAt + 30.3;
    white = max(ink, fsDash(q.x - lineAt, 61.0, 36.6, fw.x) * fsBox(q.x, lineAt, 20000.0, fw.x) * fsBox(q.y, -0.23, 0.23, fw.y));
    float hot = smoothstep(40.0, 180.0, q.x) * (1.0 - smoothstep(260.0, 520.0, q.x));
    float bandA = (ay - 1.5) / 1.3;
    float band = exp(-bandA * bandA);
    if (cls > 1.5) {
      float bars = cls > 2.5 ? 6.0 : 4.0;
      white += fsDash(ay - 1.75, 3.5, 1.75, fw.y) * fsBox(ay, 1.75, 0.75 + 3.5 * bars, fw.y) * fsBox(q.x, 6.1, 51.8, fw.x);
      white += fsBox(ay, halfW - 1.5, halfW - 0.6, fw.y);
      float inner = cls > 2.5 ? 11.0 : 7.0;
      white += fsBox(q.x, uEnds.z, uEnds.z + 45.7, fw.x) * fsBox(ay, inner, inner + (cls > 2.5 ? 9.1 : 5.0), fw.y);
      hot = smoothstep(80.0, 260.0, q.x) * (1.0 - smoothstep(420.0, 850.0, q.x));
      if (cls > 2.5) {
        float bar = fsDash(ay - 11.0, 3.3, 1.8, fw.y);
        white += bar * fsBox(ay, 11.0, 20.8, fw.y) * fsBox(q.x, 152.0, 174.9, fw.x);
        white += bar * fsBox(ay, 11.0, 17.5, fw.y) * (fsBox(q.x, 457.0, 479.9, fw.x) + fsBox(q.x, 610.0, 632.9, fw.x));
        white += bar * fsBox(ay, 11.0, 14.2, fw.y) * (fsBox(q.x, 762.0, 784.9, fw.x) + fsBox(q.x, 914.0, 936.9, fw.x));
        float bandB = (ay - 4.8) / 1.7;
        band += 0.8 * exp(-bandB * bandB);
      }
    }
    base *= 1.0 + wear;
    white = clamp(white, 0.0, 1.0) * mix(0.6, 0.94, smoothstep(0.32, 0.6, grain.g * 0.6 + patchy.g * 0.4));
    base = mix(base, ${col('#D3D2CB')}, white);
    float rubber = hot * band * smoothstep(0.32, 0.66, streak.g) * 0.62;
    base = mix(base, ${col('#1F1F20')}, rubber);
    gRough = 0.92 - 0.25 * white - 0.15 * rubber;
  } else if (kind < 3.0) {
    base *= 1.05 + wear;
    yellow = fsBox(vP.y, -0.1, 0.1, fw.y);
    if (kind == 2.0) {
      // Hold line: two solid bars on the taxiway side, two broken ones on the runway side.
      float h = abs(vP.x) - (halfW + 30.0);
      float solid = fsBox(h, 1.2, 1.5, fw.x) + fsBox(h, 1.8, 2.1, fw.x);
      float broken = (fsBox(h, 0.0, 0.3, fw.x) + fsBox(h, 0.6, 0.9, fw.x)) * fsDash(vP.y, 1.8, 0.9, fw.y);
      yellow = max(yellow, solid + broken);
    }
  } else if (kind == 3.0) {
    vec2 slab = floor(vP.xy / 6.0);
    base = ${col('#96938A')} * (0.95 + 0.1 * hash2f(ivec2(slab), 52u)) * (1.0 + wear * 0.9);
    base *= 1.0 - 0.35 * max(fsDash(vP.x, 6.0, 0.06, fw.x), fsDash(vP.y, 6.0, 0.06, fw.y));
    base = mix(base, ${col('#4A4843')}, smoothstep(0.6, 0.8, stain.g) * 0.35);
    gRough = 0.88;
  } else if (kind == 4.0) {
    float path = vP.y / 4.5;
    base = ${col('#6F7A48')} * (1.0 + 0.07 * (fsDash(vP.y, 10.0, 5.0, fw.y) * 2.0 - 1.0)) * (1.0 + wear * 0.9);
    base = mix(base, ${col('#7F7455')}, exp(-path * path) * (0.25 + 0.5 * smoothstep(0.4, 0.62, stain.g)));
    base = mix(base, ${col('#D3D2CB')}, 0.9 * fsDash(vP.x, 60.0, 4.0, fw.x) * fsBox(ay, halfW - 1.3, halfW - 0.6, fw.y));
    fray = 3.0;
    gRough = 1.0;
  }
  base = mix(base, ${col('#C99A24')}, clamp(yellow, 0.0, 1.0) * 0.85);

  // Grass creeps in from the edge.
  // Sides and ends each by their own pixel size: far away a pixel is many metres long but still narrow, and big pixels must not melt the runway
  float edge = min((vP.z - abs(vP.y)) / max(fray, fw.y), vP.w / max(fray, fw.x));
  float a = smoothstep(0.0, 1.0, clamp(edge + (grain.g - 0.5) * 1.4, 0.0, 1.0));
  if (kind == 5.0) {
    base = ${col('#C99A24')};
    a = 0.85 * fsBox(vP.y, -0.09, 0.09, fw.y);
  }
  return vec4(base, a);
}
`;
  };
  function pavementMaterial(a, world) {
    const good = FS.surfaces.full();
    const m = good ? new THREE.MeshStandardMaterial({ metalness: 0 }) : new THREE.MeshLambertMaterial();
    // CustomBlending with transparent = false: blended edges, but still drawn with the solid things.
    m.blending = THREE.CustomBlending;
    m.depthWrite = false;       // pieces lie on top of each other in drawing order
    m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -4;
    const age = 0.15 + 0.7 * FS.C.hash2f(a.cx, a.cz, 61);
    return FS.sky.patchLit(m, {
      key: good ? 'pave' : 'pavePlain', pull: true, pits: true,
      uniforms: FS.surfaces.tileUniforms({
        uDigits, uRunway: { value: new THREE.Vector4(a.L, a.W, a.cls, age) },
        uEnds: { value: new THREE.Vector3(a.numA, a.numB, world.aimPoint(a)) },
      }),
      vertexPars: PAVE_VERT, vertexMain: '\n  vP = aP;\n  vK = aK;\n',
      fragPars: paveFrag(), fragColor: '\n  diffuseColor = fsPavement();\n',
      fragNormal: good ? '\n  roughnessFactor = gRough;\n' : '',
    });
  }

  function pavementGeometry(a, lay) {
    const P = [], A = [], K = [], I = [];
    // One rectangle, cut into cells of at most 50 m. along = 'u' or 'v': which way its centreline runs.
    function piece(kind, u0, v0, u1, v1, along, openEnds) {
      const nu = 2 * Math.ceil((u1 - u0) / 100), nv = 2 * Math.ceil((v1 - v0) / 100), first = P.length / 3;
      const um = (u0 + u1) / 2, vm = (v0 + v1) / 2;
      for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
        const u = u0 + (u1 - u0) * i / nu, v = v0 + (v1 - v0) * j / nv;
        P.push(v, 0, -u);
        const run = along === 'u';
        const end = run ? (u1 - u0) / 2 - Math.abs(u - um) : (v1 - v0) / 2 - Math.abs(v - vm);
        A.push(run ? u : v, run ? v - vm : u - um, (run ? v1 - v0 : u1 - u0) / 2, openEnds ? 99 : end);
        K.push(kind);
      }
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
        const k = first + i * (nv + 1) + j, b = k + nv + 1;  // k: (u,v)  b: (u+,v)  k+1: (u,v+)  b+1: (u+,v+)
        I.push(k, b + 1, b, k, k + 1, b + 1);                // counter-clockwise from above
      }
    }
    const by = kind => lay.rects.filter(r => r.kind === kind), s = a.side, over = 1.5;
    // Neighbours only touch, so each piece reaches a little under the one drawn after it.
    for (const r of by('apron')) piece(KIND.apron, r.u0, r.v0 - (s > 0 ? over : 0), r.u1, r.v1 + (s > 0 ? 0 : over), 'u');
    const taxi = by('taxi'), stub = r => r.u1 - r.u0 < r.v1 - r.v0;
    for (const r of taxi) if (!stub(r)) piece(KIND.taxi, r.u0, r.v0, r.u1, r.v1, 'u');
    for (const r of taxi) if (stub(r)) piece(KIND.stub, r.u0, r.v0 - over, r.u1, r.v1 + over, 'v', true);
    for (const r of by('runway')) piece(a.paved ? KIND.runway : KIND.grass, r.u0, r.v0, r.u1, r.v1, 'u');
    // Yellow lines that join a stub to the taxiway behind it, and lead to the stands.
    const line = (u0, v0, u1, v1) => piece(KIND.line, u0, v0, u1, v1, u1 - u0 > v1 - v0 ? 'u' : 'v', true);
    for (const r of taxi) if (stub(r)) {
      const um = (r.u0 + r.u1) / 2, far = s > 0 ? r.v1 : r.v0, len = a.cls === 1 ? 14 : (r.u1 - r.u0) / 2;
      line(um - 0.3, Math.min(far, far + s * len), um + 0.3, Math.max(far, far + s * len));
    }
    if (a.paved) for (const t of lay.stands) {
      line(t.u - 0.3, Math.min(t.v + s * 4, t.v - s * 18), t.u + 0.3, Math.max(t.v + s * 4, t.v - s * 18));
      line(t.u - 1.5, t.v + s * 4 - 0.3, t.u + 1.5, t.v + s * 4 + 0.3);
    }
    const g = new THREE.BufferGeometry(), N = new Float32Array(P.length);
    for (let i = 1; i < N.length; i += 3) N[i] = 1;
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    g.setAttribute('aP', new THREE.Float32BufferAttribute(A, 4));
    g.setAttribute('aK', new THREE.Float32BufferAttribute(K, 1));
    g.setIndex(I);
    return g;
  }

  // ---------- buildings: front faces +Z, w along X, d along Z, base at y = 0 ----------
  function gableFront(g, w, d, e, h, type) {       // ridge runs away from the front
    const X = w / 2, Z = d / 2;
    g.poly([[-X, 0, Z], [X, 0, Z], [X, e, Z], [0, h, Z], [-X, e, Z]], type);
    g.poly([[X, 0, -Z], [-X, 0, -Z], [-X, e, -Z], [0, h, -Z], [X, e, -Z]], type);
    g.poly([[X, 0, Z], [X, 0, -Z], [X, e, -Z], [X, e, Z]], type);
    g.poly([[-X, 0, -Z], [-X, 0, Z], [-X, e, Z], [-X, e, -Z]], type);
  }
  function gableFrontRoof(g, w, d, e, h, type) {
    const X = w / 2 + 0.25, Z = d / 2 + 0.3, y = e - 0.02;
    g.poly([[X, y, Z], [X, y, -Z], [0, h + 0.08, -Z], [0, h + 0.08, Z]], type);
    g.poly([[-X, y, -Z], [-X, y, Z], [0, h + 0.08, Z], [0, h + 0.08, -Z]], type);
  }
  function ridgeAcross(g, w, d, e, h, wall, roof, type) {   // ridge runs along the front
    const X = w / 2, Z = d / 2, o = 0.35, low = e - o * (h - e) / Z;
    g.color(wall);
    g.poly([[-X, 0, Z], [X, 0, Z], [X, e, Z], [-X, e, Z]], type);
    g.poly([[X, 0, -Z], [-X, 0, -Z], [-X, e, -Z], [X, e, -Z]], type);
    g.poly([[X, 0, Z], [X, 0, -Z], [X, e, -Z], [X, h, 0], [X, e, Z]], type);
    g.poly([[-X, 0, -Z], [-X, 0, Z], [-X, e, Z], [-X, h, 0], [-X, e, -Z]], type);
    g.color(roof);
    g.poly([[-X - o, low, Z + o], [X + o, low, Z + o], [X + o, h, 0], [-X - o, h, 0]], 1);
    g.poly([[X + o, low, -Z - o], [-X - o, low, -Z - o], [-X - o, h, 0], [X + o, h, 0]], 1);
  }
  function prism(g, n, r0, y0, r1, y1, type) {
    const p = (i, r, y) => { const t = (i + 0.5) / n * Math.PI * 2; return [Math.cos(t) * r, y, Math.sin(t) * r]; };
    for (let i = 0; i < n; i++) g.poly([p(i + 1, r0, y0), p(i, r0, y0), p(i, r1, y1), p(i + 1, r1, y1)], type);
    const top = [], low = [];
    for (let i = 0; i < n; i++) { top.push(p(n - i, r1, y1)); low.push(p(i, r0, y0)); }
    g.poly(top, 0); g.poly(low, 0);
  }
  const STEEL = ['#A9ACA8', '#8396A0', '#B5A98C', '#8F5C50', '#7E8A7C'], ROOF = ['#7C7F7E', '#66706F', '#8A8478'];
  const MAKE = {
    hangar(g, b, r) {
      const W = FS.surfaces.WALL, e = b.h * 0.74, X = b.w * 0.39, Z = b.d / 2, H = b.h * 0.64, open = r > 0.55;
      g.color(STEEL[Math.floor(r * 97) % STEEL.length]);
      gableFront(g, b.w, b.d, e, b.h, W.steel);
      g.color(ROOF[Math.floor(r * 53) % ROOF.length]);
      gableFrontRoof(g, b.w, b.d, e, b.h, W.steel);
      g.color('#C3C4BF').box(-X, 0, Z, open ? 0 : X, H, Z + 0.15, W.door);
      if (open) g.color('#15171A').box(0, 0, Z, X, H - 0.1, Z + 0.03);
      g.color('#6B6D6B').box(-b.w * 0.47, H, Z, b.w * 0.47, H + 0.35, Z + 0.3);
    },
    thangar(g, b, r) {
      const n = Math.max(2, Math.round(b.w / 12.5)), bay = b.w / n, W = FS.surfaces.WALL;
      ridgeAcross(g, b.w, b.d, b.h * 0.82, b.h, STEEL[Math.floor(r * 71) % STEEL.length], ROOF[1], W.steel);
      for (let i = 0; i < n; i++) {
        const x = -b.w / 2 + bay * (i + 0.5);
        g.color(i % 4 === 2 ? '#B0B2AE' : '#C6C7C2').box(x - bay * 0.44, 0, b.d / 2, x + bay * 0.44, b.h * 0.7, b.d / 2 + 0.1, W.door);
      }
    },
    shed(g, b) { ridgeAcross(g, b.w, b.d, b.h * 0.7, b.h, '#A59C88', '#6B6A66', 1); g.color('#55524C').box(-0.5, 0, b.d / 2, 0.5, 2.1, b.d / 2 + 0.08); },
    terminal(g, b) {
      const W = FS.surfaces.WALL, X = b.w / 2, Z = b.d / 2, h = b.h - 0.6;
      g.color('#BDB8AC').box(-X, 0, -Z, X, h, Z, W.windows);
      const big = b.h > 6, gx = X * 0.62;
      g.color('#8C9698').box(-gx, 0.4, Z, gx, h - 0.5, Z + 0.35, W.glass);
      g.color('#8D8B84').box(-X - 0.5, h, -Z - 0.5, X + 0.5, b.h, Z + (big ? 3 : 1.2), 0, 0);
      if (big) for (let x = -gx; x <= gx + 0.1; x += gx / 3) g.box(x - 0.15, 0, Z + 2.4, x + 0.15, h, Z + 2.7);
      g.color('#77787A');
      for (let i = 0; i < (big ? 4 : 1); i++) g.box(-X * 0.6 + i * X * 0.4, b.h, -Z * 0.4, -X * 0.6 + i * X * 0.4 + 2.2, b.h + 1.3, -Z * 0.4 + 2);
    },
    tower(g, b) {
      const W = FS.surfaces.WALL, s = b.w * 0.3, y = b.h - 5;
      g.color('#B9B6AD').box(-s, 0, -s, s, y, s);
      g.color('#8F9698').box(-s * 0.35, 2.5, s, s * 0.35, y - 1, s + 0.06, W.glass);
      g.color('#A09E97');
      prism(g, 8, b.w * 0.34, y - 1.4, b.w * 0.52, y, 0);
      prism(g, 8, b.w * 0.56, y, b.w * 0.56, y + 0.25, 0);
      g.color('#9AA2A2');
      prism(g, 8, b.w * 0.42, y + 0.25, b.w * 0.5, y + 3.4, W.glass);
      g.color('#7F8182');
      prism(g, 8, b.w * 0.56, y + 3.4, b.w * 0.52, y + 3.8, 0);
      const t = () => [0, 9, 0];
      g.color('#C24A33').rod([0.6, y + 3.8, 0], [0.6, b.h + 1.6, 0], 0.05, 0.04, 5, { t });
      g.color('#C9CAC6').rod([-0.8, y + 3.8, 0.4], [-0.8, b.h, 0.4], 0.35, 0.35, 8, { t });
    },
    fuel(g, b) {
      const t = () => [0, 9, 0], X = b.w / 2 - 0.4, r = Math.min(b.d * 0.2, b.h * 0.3);
      g.color('#8D8B84').box(-b.w / 2, 0, -b.d / 2, b.w / 2, 0.25, b.d / 2);
      for (const z of [-b.d * 0.24, b.d * 0.24]) {
        g.color('#C9CBC7').rod([-X, 0.7 + r, z], [X, 0.7 + r, z], r, r, 14, { t });
        g.color('#777873').box(-X * 0.6 - 0.2, 0.25, z - r * 0.7, -X * 0.6 + 0.2, 0.9, z + r * 0.7).box(X * 0.6 - 0.2, 0.25, z - r * 0.7, X * 0.6 + 0.2, 0.9, z + r * 0.7);
      }
      g.color('#A8422F').box(b.w / 2 + 0.6, 0, -0.35, b.w / 2 + 1.3, 1.7, 0.35);
    },
  };
  function buildingsGeometry(a, lay) {
    const g = new FS.surfaces.Mesher(), m = new THREE.Matrix4(), hash = FS.C.hash2f;
    if (a.base) return g.build();                  // the buildings of a base can break: ground.js draws them
    lay.boxes.forEach((b, i) => {
      // rot is where the front points, as a heading from the runway; the models here face +Z.
      m.makeRotationY(Math.PI - b.rot * RAD).setPosition(b.v, 0, -b.u);
      g.at(m);
      (MAKE[b.kind] || MAKE.shed)(g, b, hash(a.cx * 31 + i, a.cz, 67));
    });
    g.at(null).color('#D8D8D2');
    for (const p of lay.papi) for (let i = 0; i < 4; i++) {
      const v = p.v + Math.sign(p.v) * i * 5;
      g.box(v - 0.35, 0.2, -p.u - 0.3, v + 0.35, 0.6, -p.u + 0.3);
    }
    const w = lay.windsock;
    if (w) g.color('#D6D6D0').rod([w.v, 0, -w.u], [w.v, 6, -w.u], 0.07, 0.05, 6, { t: () => [0, 9, 0] });
    return g.build();
  }

  // ---------- windsock: hangs along -Z from its mouth ----------
  let sockGeo = null, tint = null;
  function tintMaterial() {
    return tint || (tint = FS.sky.patchLit(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { key: 'tint' }));
  }
  function sock() {
    if (!sockGeo) {
      const g = new FS.surfaces.Mesher();
      for (let i = 0; i < 5; i++) {
        g.color(i & 1 ? '#D9D8D2' : '#CB5F2C').rod([0, 0, -0.1 - i * 0.68], [0, 0, -0.1 - (i + 1) * 0.68], 0.42 - i * 0.05, 0.37 - i * 0.05, 10, { capA: false, capB: false });
      }
      sockGeo = g.build();
    }
    const m = new THREE.Mesh(sockGeo, tintMaterial());
    m.rotation.order = 'YXZ';
    return m;
  }

  // ---------- grass around the camera: the best cue for height just before touchdown ----------
  const GRASS_R = 150, RECTS = 8;
  let grass = null;
  function makeGrass() {
    const g = new FS.surfaces.Mesher(), up = [0, 1, 0], low = FS.surfaces.lin('#4E5A32'), top = FS.surfaces.lin('#8A8F5A');
    for (let i = 0; i < 6; i++) {
      const a = i * 2.4, r = 0.05 + 0.05 * (i % 3), x = Math.cos(a) * r, z = Math.sin(a) * r, h = 0.6 + 0.4 * ((i * 7 % 5) / 4);
      const dx = Math.cos(a + 1.3) * 0.03, dz = Math.sin(a + 1.3) * 0.03;
      const k = [g.vert([x - dx, 0, z - dz], up, null, null, low), g.vert([x + dx, 0, z + dz], up, null, null, low),
        g.vert([x * 3.2, h, z * 3.2], up, null, null, top)];
      g.I.push(k[0], k[1], k[2]);
    }
    const src = g.build(), geo = new THREE.InstancedBufferGeometry(), n = FS.quality === 'high' ? 9000 : 4500, d = new Float32Array(n * 3);
    for (const k of ['position', 'normal', 'color']) geo.setAttribute(k, src.attributes[k]);
    geo.setIndex(src.index);
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) d[i * 3 + k] = FS.C.hash2f(i, k, 71);
    geo.setAttribute('aG', new THREE.InstancedBufferAttribute(d, 3));
    geo.instanceCount = n;
    const uCam = { value: new THREE.Vector2() }, uPad = { value: new THREE.Vector2() }, uRect = { value: [] };
    for (let i = 0; i < RECTS; i++) uRect.value.push(new THREE.Vector4());
    const mat = FS.sky.patchLit(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), {
      key: 'grass', pits: true, uniforms: { uCam, uPad, uRect },
      vertexPars: `
attribute vec3 aG;
uniform vec2 uCam;
uniform vec2 uPad;
uniform vec4 uRect[${RECTS}];
`,
      vertexMain: `
  {
    // The field of tufts wraps around the camera, so each tuft stays where it is on the ground.
    vec2 at = aG.xy * ${GRASS_R}.0;
    at = uCam + mod(at - uCam, vec2(${GRASS_R}.0)) - vec2(${GRASS_R / 2}.0);
    float size = (0.16 + 0.3 * aG.z * aG.z) * (1.0 - smoothstep(${GRASS_R * 0.3}.0, ${GRASS_R * 0.49}, distance(at, uCam)));
    vec2 uv2d = vec2(-at.y, at.x);
    if (abs(uv2d.x) > uPad.x || abs(uv2d.y) > uPad.y) size = 0.0;
    for (int i = 0; i < ${RECTS}; i++) {
      vec4 r = uRect[i];
      if (uv2d.x > r.x && uv2d.y > r.y && uv2d.x < r.z && uv2d.y < r.w) size = 0.0;
    }
    transformed = transformed * size + vec3(at.x, 0.0, at.y);
    vColor.rgb *= 0.8 + 0.4 * fract(aG.z * 17.0);
  }
`,
      fragNormal: '\n  normal = normalize(vNormal);\n',
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false; mesh.visible = false; mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = true;
    return { mesh, uCam, uPad, uRect, id: '' };
  }
  function moveGrass(cam, a) {
    const near = a && cam.y - a.y < 90;
    let u = 0, v = 0;
    if (near) {
      const dx = cam.x - a.x, dz = cam.z - a.z;
      u = dx * a.fx + dz * a.fz; v = dx * a.rx + dz * a.rz;
    }
    const on = near && Math.abs(u) < a.L / 2 + 200 && Math.abs(v) < 360;
    grass.mesh.visible = !!on;
    if (!on) return;
    if (grass.id !== a.id) {
      grass.id = a.id;
      const rects = world.layout(a).rects;
      for (let i = 0; i < RECTS; i++) {
        const r = rects[i], q = grass.uRect.value[i];
        if (r) q.set(r.u0 - 0.6, r.v0 - 0.6, r.u1 + 0.6, r.v1 + 0.6); else q.set(1, 1, 0, 0);
      }
      grass.uPad.value.set(a.L / 2 + 85, 235);
    }
    grass.uCam.value.set(v, -u);
    grass.mesh.position.set(a.x - FS.origin.x, a.y, a.z - FS.origin.z);
    grass.mesh.rotation.y = -a.hdg * RAD;
  }

  // ---------- building, moving and dropping airports ----------
  let scene = null, world = null, far = 20000, close = 8000, parked = 0;
  const have = new Map(), near = [];
  let lookT = 0, clock = 0;

  // One step per frame, so a new airport never costs a visible hitch.
  const STEPS = [
    e => {
      const m = new THREE.Mesh(pavementGeometry(e.a, e.lay), pavementMaterial(e.a, world));
      m.position.y = LIFT; m.renderOrder = 1; m.receiveShadow = true;
      e.pave = m; e.group.add(m);
    },
    e => { e.lights = FS.sky.makeAirportLights(e.a, e.lay, world); e.group.add(e.lights); },
    e => {
      const m = new THREE.Mesh(buildingsGeometry(e.a, e.lay), FS.surfaces.wallMaterial(0));
      m.castShadow = m.receiveShadow = true;
      e.detail = new THREE.Group(); e.town = m;
      e.detail.add(m); e.group.add(e.detail);
      if (e.lay.windsock) { e.sock = sock(); e.sock.position.set(e.lay.windsock.v, 5.8, -e.lay.windsock.u); e.detail.add(e.sock); }
    },
    e => {
      if (!parked || !FS.plane || !FS.plane.parked) return;
      const spots = [], up = FS.flight.K.GEAR_H + (e.a.paved ? LIFT : 0);
      e.lay.stands.forEach((t, i) => {
        if (FS.C.hash2f(e.a.cx * 17 + i, e.a.cz, 73) > parked) return;
        spots.push(new THREE.Matrix4().makeRotationY(-t.rot * RAD).setPosition(t.v, up, -t.u));
      });
      if (spots.length) { e.planes = FS.plane.parked(spots); e.detail.add(e.planes); }
    },
  ];
  const DETAIL = 2;             // from this step on only when close

  function drop(e) {
    scene.remove(e.group);
    if (e.pave) { e.pave.geometry.dispose(); e.pave.material.dispose(); }
    if (e.town) e.town.geometry.dispose();
    if (e.lights && e.lights.geometry) e.lights.geometry.dispose();
    if (e.planes) e.planes.children.forEach(m => m.dispose && m.dispose());
    have.delete(e.a.id);
  }

  // Aircraft carrier. x = to the right, -z = the bow, y = 0 is the deck, 19.5 m above the water
  let shipGeo = null;
  function shipGeometry() {
    if (shipGeo) return shipGeo; const g = new FS.surfaces.Mesher(), grey = '#6F787E', dark = '#3A3F43', white = '#DDDDD6', yellow = '#C9A93A', b = (c, x0, y0, z0, x1, y1, z1) => g.color(c).box(x0, y0, z0, x1, y1, z1);
    for (let k = 0; k < 7; k++) b(grey, -19 + k * 2.4, -22, -140 - k * 4, 19 - k * 2.4, -4, -136 - k * 4 + (k ? 0 : 4));          // the bow, narrower step by step
    b(grey, -19, -22, -136, 19, -4, 150); b('#7A2F2A', -19.2, -23, -137, 19.2, -19, 151); b(grey, -29, -9, -120, 26, -3.4, 140); b(grey, -33, -3.4, -165, 33, -0.4, 165); b(dark, -33, -0.4, -165, 33, 0, 165);
    for (const z of [-70, 20, 95]) b('#23282B', 32.6, -11, z - 13, 33.2, -4, z + 13);                                              // lifts
    const y = 0.05, line = (c, x0, z0, x1, z1) => b(c, x0, 0, z0, x1, y, z1);
    line(white, -13, -160, -12.4, 160); line(white, 12.4, -160, 13, 160); for (let z = 155; z > -160; z -= 16) line(yellow, -0.35, z - 9, 0.35, z); line(white, -12.4, 161, 12.4, 162.5);
    for (let k = 0; k < 4; k++) b('#17191A', -16, 0, 108 - k * 13, 16, 0.09, 108.4 - k * 13);                                       // arrestor wires
    for (const x of [-5.2, 5.2]) line('#8D8F8A', x - 0.25, -160, x + 0.25, 60); for (const x of [-9, 9]) line(white, x - 1.4, 118, x + 1.4, 150);
    for (const [x, c] of [[-27, 6], [-21, 8]]) { line(white, x - 2.2, -140, x - 1.2, -128); line(white, x + 1.2, -140, x + 2.2, -128); line(white, x - 1.2, -140, x + 1.2, -139); line(white, x - 1.2, -134.5, x + 1.2, -133.5); line(white, x - 1.2, -129, x + 1.2, -128); }
    b(grey, 21, 0, -45, 31, 9, 1); b(grey, 22, 9, -40, 30.5, 15, -6); b('#1F2629', 21.7, 11, -41, 30.8, 13.4, -5); b(grey, 23, 15, -34, 30, 20, -14); b(dark, 25, 20, -27, 28, 30, -21); b(grey, 23.4, 24, -25, 29.6, 24.6, -23); b(white, 21.6, 1.5, -38, 21.9, 6.5, -30);
    for (const [x, z, t] of [[-26, -95, 0], [-26, -72, 0], [-26, -49, 0], [-26, 30, 0], [25, 55, 1], [25, 78, 1], [25, 101, 1]]) {   // parked jets with folded wings
      b('#8A9198', x - 0.8, 1.5, z - 6.5, x + 0.8, 3, z + 5); b('#7A8188', x - 3, 2, z - 1.5, x + 3, 2.3, z + 3.5); b('#6A7178', x - 3.1, 2.2, z - 1, x - 2.8, 4.8, z + 2.6); b('#6A7178', x + 2.8, 2.2, z - 1, x + 3.1, 4.8, z + 2.6); b('#6A7178', x - 0.15, 3, z + 3, x + 0.15, 5.6, z + 5.6); b('#20272B', x - 0.5, 3, z - 4, x + 0.5, 3.7, z - 1.6); for (const q of [-1.3, 1.1]) b('#20272B', x + q, 0, z + 1, x + q + 0.3, 1.6, z + 1.8);
    }
    return shipGeo = g.build();
  }

  FS.airports = {
    create(s, w) {
      scene = s; world = w;
      const q = FS.quality;
      far = Math.min(20000, (FS.terrain && FS.terrain.viewRadius) || 20000);
      close = q === 'potato' ? 3500 : q === 'low' ? 5500 : 8000;
      parked = q === 'high' ? 0.8 : q === 'medium' ? 0.6 : q === 'low' ? 0.3 : 0;
      uDigits.value = makeDigits();
      if (q === 'high' || q === 'medium') { grass = makeGrass(); scene.add(grass.mesh); }
    },

    update(cam, S, dt) {
      if (!world) return;
      clock += dt;
      if (--lookT <= 0) {
        lookT = 20;
        world.airportsNear(cam.x, cam.z, far, near);
        for (const a of near) if (!have.has(a.id)) {
          const group = new THREE.Group();
          group.rotation.y = -a.hdg * RAD;
          scene.add(group);
          have.set(a.id, { a, lay: world.layout(a), group, step: a.ship ? STEPS.length : 0, d: 0 });
          if (a.ship) { const m = new THREE.Mesh(shipGeometry(), FS.surfaces.wallMaterial(0)); m.castShadow = m.receiveShadow = true; group.add(m); }
        }
      }
      let next = null;
      for (const e of have.values()) {
        e.d = Math.hypot(e.a.x - cam.x, e.a.z - cam.z);
        if (e.d > far * 1.15) { drop(e); continue; }
        e.group.position.set(e.a.x - FS.origin.x, e.a.y, e.a.z - FS.origin.z);
        if (e.detail) e.detail.visible = e.d < close * 1.1;
        if (e.planes) e.planes.visible = e.d < 2500;
        if (e.step < STEPS.length && (e.step < DETAIL || e.d < close) && (!next || e.d < next.d)) next = e;
        if (e.sock && e.d < 3000) {
          const wx = S.wind ? S.wind.x : 0, wz = S.wind ? S.wind.z : 0, sp = Math.hypot(wx, wz);
          e.sock.rotation.y = Math.atan2(-wx, -wz) + e.a.hdg * RAD + 0.12 * Math.sin(clock * 1.7);
          e.sock.rotation.x = -1.35 * Math.max(0, 1 - sp / 8) + 0.05 * Math.sin(clock * 3.1);
        }
      }
      if (next) STEPS[next.step++](next);
      if (grass) moveGrass(cam, near.find(a => !a.ship) || null);
    },
  };
})();
