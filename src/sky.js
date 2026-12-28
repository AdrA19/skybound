// Light, sky, haze, clouds, water, airport lights. Everything far away fades into fsSky().
(function () {
  'use strict';

  const TILE = 16384, CLOUD_Y = 1700, V3 = THREE.Vector3;
  const v3 = (x, y, z) => ({ value: new V3(x, y, z) });

  // Shadow map sizes (0 = none), half width of the near box in metres, puffs per cloud, water detail 0..3.
  const LEVELS = {
    high: { near: 2048, half: 60, wide: 2048, puffs: 20, water: 3, shade: true, env: true, post: true, samples: 4, cast: true },
    medium: { near: 2048, half: 60, wide: 1536, puffs: 14, water: 3, shade: true, env: true, post: true, samples: 2, cast: true },
    low: { near: 1024, half: 14, wide: 0, puffs: 7, water: 1, shade: true, env: true, post: false, cast: false },
    potato: { near: 0, half: 14, wide: 0, puffs: 0, water: 0, shade: false, env: false, post: false, cast: false },
  };
  let L = LEVELS.medium;
  function readLevel() {
    L = LEVELS[FS.quality] || LEVELS.medium;
    if (FS.fx === false) L = { near: 0, half: 14, wide: 0, puffs: Math.min(L.puffs, 7), water: 0, shade: false, env: false, post: false, cast: false };
  }

  // One set of uniforms, shared by reference with every material.
  const U = {
    uSunDir: v3(0, 1, 0),      // direction to the light in use: sun by day, moon by night
    uSunCol: v3(3, 3, 3),      // its colour x strength
    uGlowDir: v3(0, 1, 0),     // always the sun
    uMoonDir: v3(0, 1, 0),
    uZenith: v3(0.1, 0.26, 0.58), uHorizon: v3(0.44, 0.57, 0.7), uGlow: v3(0, 0, 0),
    uDisc: v3(0, 0, 0), uAmb: v3(1, 1, 1), uCloudFog: v3(0.6, 0.6, 0.6),
    uNight: { value: 0 }, uTime: { value: 0 }, uCamH: { value: 0 },
    uBeta: { value: 1.1e-4 }, uHazeH: { value: 2500 }, uViewR: { value: 24000 },
    uInCloud: { value: 0 }, uMirror: { value: null }, uMirrorM: { value: new THREE.Matrix4() }, uMirrorOn: { value: 0 }, uResY: { value: 1080 }, uCloudY: { value: CLOUD_Y },
    uOrigin: { value: new THREE.Vector2() }, uDrift: { value: new THREE.Vector2() },
    uFlash: { value: new THREE.Vector3() }, uStorm: { value: 0 }, uLid: { value: 0 }, uCover: { value: null }, uSkyNoise: { value: null },
    uEye: v3(0, 0, 0),         // the real camera; in the shadow pass cameraPosition is the light
    uLow: { value: 0 },        // 1 = sun near the horizon
    uPost: { value: 0 },       // 1 = drawing into the HDR target, 0 = straight to the screen
    uExposure: { value: 1 },
  };

  // ---------- shared GLSL ----------
  const GLSL_HAZE = `
uniform vec3 uSunDir, uSunCol, uGlowDir, uZenith, uHorizon, uGlow, uAmb, uCloudFog;
uniform float uNight, uTime, uCamH, uBeta, uHazeH, uViewR, uInCloud, uLow;
vec3 fsSky(vec3 rd) {
  float up = max(rd.y, 0.0);
  float mu = max(dot(rd, uGlowDir), 0.0);
  float m2 = mu * mu;
  float m6 = m2 * m2 * m2;
  float m64 = m6 * m2; m64 *= m64; m64 *= m64; m64 *= m64;
  vec3 c = mix(uHorizon, uZenith, 1.0 - exp(-up * 4.5));
  // With a low sun the far side of the sky is darker and bluer.
  c *= 1.0 - vec3(0.5, 0.38, 0.2) * (uLow * (0.5 - 0.5 * dot(rd, uGlowDir)));
  c += uGlow * (0.35 * m6 + 0.5 * m64) * exp(-up * 3.0);
  return mix(c, uCloudFog, uInCloud);
}
float fsTau(vec3 rel) {
  float x = rel.y / uHazeH;
  float k = abs(x) < 0.001 ? 1.0 : (1.0 - exp(-x)) / x;
  float e = min(length(rel.xz) / uViewR, 1.0);
  e *= e;
  return uBeta * length(rel) * exp(-uCamH / uHazeH) * k + 5.0 * e * e * e;
}
vec3 fsHaze(vec3 col, vec3 rel) {
  vec3 tr = exp(-fsTau(rel) * vec3(0.75, 1.0, 1.4));
  return mix(fsSky(rel / max(length(rel), 0.001)), col, tr);
}
`;
  const GLSL_LIT = GLSL_HAZE + `
uniform vec2 uOrigin;
varying vec3 vRel;
varying vec3 vW;
`;
  const GLSL_SHADE = `
uniform sampler2D uCover;
uniform vec2 uDrift;
uniform float uCloudY;
float fsCloudShade() {
  vec2 q = vW.xz + uSunDir.xz / max(uSunDir.y, 0.12) * max(uCloudY - vW.y, 0.0) - uDrift;
  float below = 1.0 - smoothstep(uCloudY - 100.0, uCloudY + 300.0, vW.y);
  return 1.0 - 0.65 * below * textureLod(uCover, q / ${TILE}.0, 0.0).r;
}
`;
  // Map 0 is sharp and close to the plane, map 1 (high only) is wide, for trees and buildings.
  const GLSL_SHADOW = `
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
float fsBoxEdge(vec2 c) {
  vec2 q = abs(c - 0.5) * 2.0;
  return 1.0 - smoothstep(0.85, 0.99, max(q.x, q.y));
}
float fsShadow() {
  float edge = fsBoxEdge(vDirectionalShadowCoord[ 0 ].xy);
  float res = 1.0;
  #if NUM_DIR_LIGHT_SHADOWS > 1
  if (edge < 1.0) {
    DirectionalLightShadow s1 = directionalLightShadows[ 1 ];
    float edge1 = fsBoxEdge(vDirectionalShadowCoord[ 1 ].xy);
    if (edge1 > 0.0) res = getShadow(directionalShadowMap[ 1 ], s1.shadowMapSize, s1.shadowIntensity * edge1, s1.shadowBias, s1.shadowRadius, vDirectionalShadowCoord[ 1 ]);
  }
  #endif
  if (edge > 0.0) {
    DirectionalLightShadow s0 = directionalLightShadows[ 0 ];
    float res0 = getShadow(directionalShadowMap[ 0 ], s0.shadowMapSize, s0.shadowIntensity, s0.shadowBias, s0.shadowRadius, vDirectionalShadowCoord[ 0 ]);
    res = mix(res, res0, edge);
  }
  return res;
}
#endif
`;
  // Replaces Three's loop over directional lights: one sun, with cloud shade and both shadow maps.
  const GLSL_SUN = `
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
  getDirectionalLightInfo( directionalLights[ 0 ], directLight );
  directLight.color *= fsCloud;
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
  if ( receiveShadow ) directLight.color *= fsShadow();
  #endif
  RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif
`;
  const LIT_UNIFORMS = ['uSunDir', 'uSunCol', 'uGlowDir', 'uZenith', 'uHorizon', 'uGlow', 'uAmb', 'uCloudFog', 'uNight', 'uTime',
    'uCamH', 'uBeta', 'uHazeH', 'uViewR', 'uInCloud', 'uLow', 'uCover', 'uDrift', 'uOrigin', 'uCloudY', 'uEye', 'uMirror', 'uMirrorM', 'uMirrorOn'];

  // ---------- patchLit ----------
  function put(src, token, text, before) {
    if (src.indexOf(token) < 0) { console.warn('sky.js: "' + token + '" not found in a Three.js shader'); return src; }
    return src.replace(token, () => before ? text + '\n' + token : token + '\n' + text);
  }

  // opts: vertexPars, vertexMain, fragPars, fragColor, fragNormal, key, plus:
  // uniforms {name:{value}}, pull (toward the eye), fragOut (after lighting, before haze),
  // cast: true or {fragPars, fragColor} makes mat.userData.depthMaterial for the shadow pass.
  // Craters near the camera: the ground, runways and roads leave these circles open (x, z from FS.origin, radius squared), rubble.js puts the bowl in
  const PIT = { n: { value: 0 }, at: { value: Array.from({ length: 12 }, () => new THREE.Vector3()) } };
  // Land burnt by a nuclear bomb: x, z from FS.origin, radius
  const BURN = { n: { value: 0 }, at: { value: Array.from({ length: 3 }, () => new THREE.Vector3()) } };
  function patchLit(mat, opts) {
    const o = opts || {};
    mat.fog = false;
    mat.onBeforeCompile = shader => {
      for (const n of LIT_UNIFORMS) shader.uniforms[n] = U[n];
      if (o.uniforms) for (const n in o.uniforms) shader.uniforms[n] = o.uniforms[n];

      let vs = shader.vertexShader, fs = shader.fragmentShader;
      vs = put(vs, 'void main() {', 'uniform vec2 uOrigin;\nuniform vec3 uEye;\nvarying vec3 vRel;\nvarying vec3 vW;\n' + (o.vertexPars || ''), true);
      if (o.vertexMain) vs = put(vs, '#include <begin_vertex>', o.vertexMain);
      // v * M is transpose(M) * v: view space back to world axes, still relative to the camera.
      vs = put(vs, '#include <project_vertex>', `
vRel = mvPosition.xyz * mat3(viewMatrix);
vW = vRel + cameraPosition + vec3(uOrigin.x, 0.0, uOrigin.y);
` + (o.pull ? `
mvPosition.xyz *= 1.0 - 0.003 * smoothstep(50.0, 2000.0, length(mvPosition.xyz));
gl_Position = projectionMatrix * mvPosition;
` : ''));

      const lit = fs.indexOf('#include <lights_fragment_begin>') >= 0;
      fs = put(fs, 'void main() {', GLSL_LIT + (L.shade ? GLSL_SHADE : '') + (lit && L.near ? GLSL_SHADOW : '') + (o.fragPars || ''), true);
      const ash = o.pits ? '\nfor (int i = 0; i < 3; i++) { if (i >= uBurnN) break; float bd = length(vW.xz - uOrigin - uBurn[i].xy) / max(uBurn[i].z, 1.0); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.022, 0.019, 0.017) + diffuseColor.rgb * 0.1, 0.96 * (1.0 - smoothstep(0.62, 1.0, bd + 0.09 * sin(atan(vW.z - uOrigin.y - uBurn[i].y, vW.x - uOrigin.x - uBurn[i].x) * 9.0)))); }' : '';
      if (o.pits) { shader.uniforms.uBurnN = BURN.n; shader.uniforms.uBurn = BURN.at; shader.uniforms.uPitN = PIT.n; shader.uniforms.uPit = PIT.at; fs = put(fs, 'void main() {', 'uniform int uPitN, uBurnN;\nuniform vec3 uPit[12], uBurn[3];\n', true); fs = put(fs, '#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nfor (int i = 0; i < 12; i++) { if (i >= uPitN) break; vec2 pd = vW.xz - uOrigin - uPit[i].xy; if (dot(pd, pd) < uPit[i].z) discard; }'); }
      if (o.fragColor || ash) fs = put(fs, '#include <color_fragment>', (o.fragColor || '') + ash);
      if (o.fragNormal) fs = put(fs, '#include <normal_fragment_maps>', o.fragNormal);
      if (lit) {
        let lights = THREE.ShaderChunk.lights_fragment_begin;
        const a = lights.indexOf('#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )'), b = lights.indexOf('#if ( NUM_RECT_AREA_LIGHTS > 0 )');
        if (a < 0 || b < a) console.warn('sky.js: sun light code not found, clouds and shadows are off');
        else lights = lights.slice(0, a) + GLSL_SUN + lights.slice(b);
        fs = fs.replace('#include <lights_fragment_begin>', () => 'float fsCloud = ' + (L.shade ? 'fsCloudShade()' : '1.0') + ';\n' + lights);
      }
      // Before tone mapping on purpose: Three's own fog comes after it.
      fs = put(fs, '#include <opaque_fragment>', (o.fragOut || '') + '\ngl_FragColor.rgb = fsHaze(gl_FragColor.rgb, vRel);');
      shader.vertexShader = vs;
      shader.fragmentShader = fs;
    };
    const key = ['fs', o.pits ? 'pits' : '', o.key || '', o.pull ? 'p' : '', o.vertexPars, o.vertexMain, o.fragPars, o.fragColor, o.fragNormal, o.fragOut].join('|');
    mat.customProgramCacheKey = () => key;
    if (o.cast) {
      const c = o.cast === true ? {} : o.cast;
      const depth = depthLit({ key: o.key, uniforms: o.uniforms, vertexPars: o.vertexPars, vertexMain: o.vertexMain, fragPars: c.fragPars, fragColor: c.fragColor });
      if (depth) mat.userData.depthMaterial = depth;
    }
    return mat;
  }

  // Shadow version of a material that moves its own vertices. FS_DEPTH is defined in it.
  function depthLit(o) {
    if (!L.cast) return null;
    const mat = new THREE.MeshDepthMaterial();
    mat.onBeforeCompile = shader => {
      shader.uniforms.uOrigin = U.uOrigin;
      shader.uniforms.uEye = U.uEye;
      if (o.uniforms) for (const n in o.uniforms) shader.uniforms[n] = o.uniforms[n];
      let vs = shader.vertexShader, fs = shader.fragmentShader;
      vs = put(vs, 'void main() {', '#define FS_DEPTH\nuniform vec2 uOrigin;\nuniform vec3 uEye;\n' + (o.vertexPars || ''), true);
      if (o.vertexMain) vs = put(vs, '#include <begin_vertex>', o.vertexMain);
      if (o.fragPars) fs = put(fs, 'void main() {', '#define FS_DEPTH\n' + o.fragPars, true);
      if (o.fragColor) fs = put(fs, '#include <map_fragment>', o.fragColor);
      shader.vertexShader = vs;
      shader.fragmentShader = fs;
    };
    const key = ['fsd', o.key || '', o.vertexPars, o.vertexMain, o.fragPars, o.fragColor].join('|');
    mat.customProgramCacheKey = () => key;
    return mat;
  }

  // ---------- terrain and water ----------
  // The swell: x = height in metres, yz = slope to the east and south. p: world place, h: height of the ground (below 0: depth), d: metres from the eye.
  // The near mesh really rises and sinks with it; near the shore it flattens and the breakers (fsSurf) take over
  const GLSL_SWELL = `
vec3 fsWave(vec2 p, vec2 dir, float len, float a, float speed) { float k = 6.2832 / len, s = dot(p, dir) * k + uTime * speed; float c = 0.5 + 0.5 * sin(s); return a * vec3(c * c * 2.0 - 0.75, dir * (2.0 * c * cos(s) * k)); }
vec3 fsSwell(vec2 p, float h, float d) {
  p = mod(p, 8192.0); float deep = smoothstep(-0.4, -5.0, h), near = 1.0 - smoothstep(900.0, 3200.0, d), fine = 1.0 - smoothstep(220.0, 900.0, d); if (deep * near <= 0.0) return vec3(0.0);
  vec2 q = p + 7.0 * vec2(sin(p.y * 0.0123), sin(p.x * 0.0107));
  vec3 s = fsWave(q, vec2(0.8, 0.6), 61.0, 0.42, 0.95) + fsWave(q, vec2(0.96, -0.28), 37.0, 0.26, 1.2) + fine * (fsWave(q, vec2(0.28, 0.96), 19.0, 0.13, 1.75) + fsWave(q, vec2(-0.6, 0.8), 11.3, 0.07, 2.3));
  return s * (deep * near);
}
`;
  // The two long waves of fsSwell in numbers, for what floats: metres above the calm sea far from the shore
  function swell(x, z) {
    if (!(L.water > 1)) return 0; const m = v => v - 8192 * Math.floor(v / 8192), px = m(x), pz = m(z), qx = px + 7 * Math.sin(pz * 0.0123), qz = pz + 7 * Math.sin(px * 0.0107), t = U.uTime.value;
    const w = (dx, dz, len, a, v) => { const c = 0.5 + 0.5 * Math.sin((qx * dx + qz * dz) * 6.2832 / len + t * v); return a * (c * c * 2 - 0.75); }; return w(0.8, 0.6, 61, 0.42, 0.95) + w(0.96, -0.28, 37, 0.26, 1.2);
  }
  const GLSL_WATER_FLAT = `
vec3 fsWater(vec3 lit, vec3 rel, vec2 p, float h, float shade) {
  vec3 v = rel / max(length(rel), 0.001);
  return mix(lit, fsSky(vec3(v.x, abs(v.y), v.z)), 0.03 + 0.55 * pow(1.0 - clamp(-v.y, 0.0, 1.0), 4.0));
}
`;
  // uMirror: the world upside down, drawn by mirrorPass; its alpha is 0 where there is only sky
  // FS_WATER 1: one layer of waves. 2: three layers, gusts, sun glint that widens. 3: foam as well.
  const GLSL_WATER = GLSL_SWELL + `
uniform sampler2D uSkyNoise;
// Breakers: lines of foam that follow the depth and roll toward the beach, thick at the front, torn behind. h: depth below 0
float fsSurf(vec2 p, float h, float d) {
  float zone = smoothstep(-3.4, -1.9, h) * smoothstep(0.12, -0.1, h) * (1.0 - smoothstep(900.0, 2600.0, d)); if (zone <= 0.0) return 0.0;
  float lod = max(log2(d * 0.02 + 0.0001), 0.0), n = textureLod(uSkyNoise, p / 230.0, max(lod - 3.0, 0.0)).b, tear = textureLod(uSkyNoise, p / 19.0 + vec2(uTime * 0.008, 0.0), lod).b, s = fract(-h * 0.62 + uTime * -0.095 + n * 1.7);
  float line = smoothstep(0.0, 0.07, s) * (1.0 - smoothstep(0.1, 0.62, s)); line *= mix(1.0, smoothstep(0.36, 0.62, tear), smoothstep(0.06, 0.3, s));
  return zone * line * (0.55 + 0.45 * smoothstep(-2.4, -0.6, h));
}
#ifndef FS_NOMIRROR
uniform sampler2D uMirror;
uniform mat4 uMirrorM;
uniform float uMirrorOn;
#endif
vec3 fsWater(vec3 lit, vec3 rel, vec2 p, float h, float shade) {
  float d = length(rel);
  vec3 v = rel / max(d, 0.001);
  float lod = max(log2(d * 0.005 + 0.0001) + 1.0, 0.0);
  float t = uTime;
  vec3 w1 = textureLod(uSkyNoise, p / 64.0 + vec2(t * 0.013, t * 0.009), lod).rgb;
  #if FS_WATER > 1
  vec3 w2 = textureLod(uSkyNoise, p.yx / 32.0 + vec2(-t * 0.017, t * 0.021), lod + 1.0).rgb;
  vec3 w3 = textureLod(uSkyNoise, p / 512.0 - vec2(t * 0.002, t * 0.003), max(lod - 3.0, 0.0)).rgb;
  float gust = smoothstep(0.3, 0.7, textureLod(uSkyNoise, p / 4096.0 + vec2(t * 0.0004, 0.0), 1.0).b);
  vec2 w = (w1.xy + w2.xy + w3.xy) * 2.0 - 3.0;
  #else
  float gust = 0.5;
  vec2 w = (w1.xy * 2.0 - 1.0) * 1.7;
  #endif
  vec3 sw = fsSwell(p, h, d);
  // Ruffled patches are duller, calm ones mirror the sky.
  float amp = 0.16 * mix(0.5, 1.25, gust) / (1.0 + d / 1500.0);
  vec3 n = normalize(vec3(w.x * amp - sw.y * 1.5, 1.0, w.y * amp - sw.z * 1.5));
  float fres = 0.02 + 0.98 * pow(1.0 - clamp(dot(n, -v), 0.0, 1.0), 5.0);
  vec3 r = reflect(v, n);
  r.y = abs(r.y);
  vec3 hv = normalize(uSunDir - v + vec3(0.0, 0.0001, 0.0));
  float e = mix(mix(800.0, 350.0, gust), 60.0, smoothstep(200.0, 6000.0, d));
  float hf = 0.02 + 0.98 * pow(1.0 - clamp(dot(hv, -v), 0.0, 1.0), 5.0);
  vec3 far = fsSky(r); float part = min(fres, mix(0.8, 0.6, gust));
  if (uMirrorOn > 0.0) {
    vec4 q = uMirrorM * vec4(vW.x - uOrigin.x, 0.0, vW.z - uOrigin.y, 1.0);
    vec2 uv = q.xy / max(q.w, 0.001) + n.xz * vec2(0.22, 0.5) * (0.35 + 0.65 * exp(-d / 400.0));
    vec2 edge = smoothstep(vec2(0.0), vec2(0.04), uv) * smoothstep(vec2(0.0), vec2(0.04), 1.0 - uv);
    vec4 m = textureLod(uMirror, clamp(uv, 0.002, 0.998), 0.0); float k = m.a * edge.x * edge.y * uMirrorOn * mix(1.0, 0.22, smoothstep(-0.8, -7.0, h)); far = mix(far, m.rgb, k); part = mix(part, min(1.0, part * 1.5 + 0.1), k);
  }
  vec3 c = mix(lit * (1.0 + 0.5 * clamp(sw.x, -0.5, 1.0)), far, part);
  c += uSunCol * (pow(max(dot(n, hv), 0.0), e) * (e * 0.04 + 0.3) * hf * shade);
  #if FS_WATER > 1
  float crest = smoothstep(0.6, 1.0, sw.x) * smoothstep(0.52, 0.7, textureLod(uSkyNoise, p / 23.0 + vec2(t * 0.01, 0.0), lod + 1.0).b * 0.55 + textureLod(uSkyNoise, p.yx / 6.1, lod + 3.0).b * 0.45) * smoothstep(0.3, 0.85, gust) * (1.0 - smoothstep(500.0, 1600.0, d)), surf = clamp(fsSurf(p, h, d) + 0.6 * crest, 0.0, 1.0);
  c = mix(c, (uSunCol * max(uSunDir.y, 0.0) * shade * 0.75 + uAmb * 0.85) * 0.34, surf * 0.88);
  #endif
  #if FS_WATER > 2
  float foam = smoothstep(-0.9, -0.05, h) * smoothstep(0.45, 0.7, w1.z) * (1.0 - smoothstep(800.0, 3000.0, d));
  foam += 0.12 * smoothstep(0.75, 1.0, gust) * smoothstep(0.7, 0.8, w1.z * 0.6 + w2.z * 0.5) * (1.0 - smoothstep(500.0, 2000.0, d));
  c += (uSunCol * max(uSunDir.y, 0.0) * shade + uAmb) * (0.14 * foam);
  #endif
  return c;
}
`;

  function makeTerrainMaterial() {
    const surf = FS.surfaces, morph = (FS.terrain && FS.terrain.morph) || [2.2, 2.8];
    const uniforms = Object.assign(L.water ? { uSkyNoise: U.uSkyNoise } : {}, surf.terrainUniforms || {});
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    return patchLit(mat, {
      key: 'terrain', uniforms, pits: true,
      vertexPars: `
attribute vec2 aH;
attribute vec4 aN;
attribute vec4 aNP;
attribute vec4 aM;
varying vec4 vMask;
varying vec4 vTN;
varying float vHgt;
${L.water > 1 ? 'uniform float uTime;\n' + GLSL_SWELL : ''}`,
      vertexMain: `
float tileSize = length(modelMatrix[0].xyz);
vec3 tileAt = (modelMatrix * vec4(position.x, 0.0, position.z, 1.0)).xyz;
tileAt.y = max(aH.x, 0.0);
float tileMorph = smoothstep(${morph[0].toFixed(2)} * tileSize, ${morph[1].toFixed(2)} * tileSize, distance(tileAt, cameraPosition));
vHgt = mix(aH.x, aH.y, tileMorph);
vTN = mix(aN, aNP, tileMorph);
vMask = aM;
transformed = vec3(position.x, max(vHgt, 0.0) + position.y * tileSize * 0.03, position.z);
${L.water > 1 ? 'if (vHgt < -0.4) { vec3 seaAt = (modelMatrix * vec4(position.x, 0.0, position.z, 1.0)).xyz; float seaD = distance(seaAt, cameraPosition); transformed.y += fsSwell(seaAt.xz + uOrigin, vHgt, seaD).x * (1.0 - smoothstep(350.0, 900.0, seaD)); }' : ''}
`,
      fragPars: `
varying vec4 vMask;
varying vec4 vTN;
varying float vHgt;
${surf.terrainGLSL}
${L.water ? '#define FS_WATER ' + L.water + GLSL_WATER : GLSL_WATER_FLAT}`,
      fragColor: `
vec3 fsN = normalize(vTN.xyz);
float fsDist = length(vRel);
float fsSlope = length(fsN.xz) / max(fsN.y, 0.05);
vec3 fsAlbedo = vec3(0.1);
float fsRough = 1.0;
vec3 fsNOut = fsN;
terrainSurface(vec3(vW.x, vHgt, vW.z), fsN, vMask, fsSlope, fsDist, fsAlbedo, fsRough, fsNOut);
fsAlbedo *= clamp(1.0 - 0.45 * vTN.w, 0.5, 1.4);   // hollows darker, ridges lighter
float fsRun = ${L.water > 1 ? '(1.0 - smoothstep(600.0, 1500.0, fsDist)) * (0.17 + 0.2 * sin(uTime * 0.6 + 2.2 * sin(vW.x * 0.021) + 1.9 * sin(vW.z * 0.018)))' : '0.0'};      // the last of each wave runs up the sand and back
float fsWet = 1.0 - smoothstep(-0.1, 0.1, vHgt - fsRun);
fsAlbedo *= 1.0 - 0.42 * smoothstep(0.75, 0.3, vHgt) * step(0.0001, abs(fsRun));                            // and leaves it dark
vec3 fsBody = mix(vec3(0.012, 0.045, 0.06), vec3(0.07, 0.16, 0.14), exp(min(vHgt, 0.0) * 0.35));
diffuseColor.rgb = mix(fsAlbedo, fsBody, fsWet);
`,
      fragNormal: `
normal = normalize((viewMatrix * vec4(mix(fsNOut, vec3(0.0, 1.0, 0.0), fsWet), 0.0)).xyz);
`,
      fragOut: `
if (fsWet > 0.0) gl_FragColor.rgb = mix(gl_FragColor.rgb, fsWater(gl_FragColor.rgb, vRel, vW.xz, vHgt, fsCloud), fsWet);
`,
    });
  }

  // Block mode: one colour per block, made by the workers (aC, last number 1 = water); aB height, aN which way the face looks
  function makeBlockMaterial() {
    return patchLit(new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide }), {
      key: 'blocks', pits: true, vertexPars: '\nattribute float aB;\nattribute vec4 aN;\nattribute vec4 aC;\nvarying vec4 vBC;\nvarying vec3 vBN;\n',
      vertexMain: '\nvBC = aC; vBN = aN.xyz;\ntransformed = vec3(position.x, aB, position.z);\n', fragPars: '\nvarying vec4 vBC;\nvarying vec3 vBN;\n',
      fragColor: '\n  diffuseColor.rgb = vBC.rgb * vBC.rgb;\n  if (vBC.a > 0.5) { vec2 bq = floor(vW.xz / 16.0); float bs = fract(sin(dot(bq, vec2(12.9898, 78.233))) * 43758.5); diffuseColor.rgb *= 0.86 + 0.28 * abs(fract(bs + uTime * 0.12) * 2.0 - 1.0); }\n',
      fragNormal: '\n  normal = normalize((viewMatrix * vec4(vBN, 0.0)).xyz);\n' });
  }

  // ---------- textures made at start ----------
  const rnd = (x, y, s) => FS.C.hash2i(x, y, s) / 4294967296;

  // RG = wave slope, B = soft noise. Repeats at its edges.
  function makeNoise() {
    const N = 256, M = N - 1, data = new Uint8Array(N * N * 4), sin = new Float32Array(N);
    for (let i = 0; i < N; i++) sin[i] = Math.sin(i / N * 2 * Math.PI);
    const waves = [];
    for (let i = 0; i < 26; i++) {
      const a = rnd(i, 1, 91) * 2 * Math.PI, k = 2 + 20 * Math.pow(i / 25, 1.3);
      const kx = Math.round(Math.cos(a) * k), kz = Math.round(Math.sin(a) * k), len = Math.hypot(kx, kz) || 1;
      waves.push([kx, kz, Math.floor(rnd(i, 2, 91) * N), kx / len, kz / len]);
    }
    const lattice = (x, y, per, s) => {
      const fx = x / N * per, fy = y / N * per, ix = Math.floor(fx), iy = Math.floor(fy);
      let tx = fx - ix, ty = fy - iy; tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
      const jx = (ix + 1) % per, jy = (iy + 1) % per;
      const a = rnd(ix, iy, s), b = rnd(jx, iy, s), c = rnd(ix, jy, s), d = rnd(jx, jy, s);
      return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
    };
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let sx = 0, sz = 0;
      for (const w of waves) { const s = sin[(w[0] * x + w[1] * y + w[2]) & M]; sx += s * w[3]; sz += s * w[4]; }
      const f = lattice(x, y, 6, 11) * 0.45 + lattice(x, y, 14, 12) * 0.28 + lattice(x, y, 34, 13) * 0.17 + lattice(x, y, 80, 14) * 0.1;
      const o = (y * N + x) * 4;
      data[o] = Math.max(0, Math.min(255, 127.5 + sx * 16));
      data[o + 1] = Math.max(0, Math.min(255, 127.5 + sz * 16));
      data[o + 2] = Math.max(0, Math.min(255, ((f - 0.5) * 1.5 + 0.5) * 255));
      data[o + 3] = 255;
    }
    const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.UnsignedByteType);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true; t.needsUpdate = true;
    return t;
  }

  // ---------- clouds ----------
  const CELLS = 8, MAX_PUFFS = 6000;                          // below 8192: sortClouds packs the number into 13 bits
  // Weather: every flight starts clear. After DRY seconds it rains for RAIN seconds, then the next DRY seconds begin; they do not run while it rains (user's wish).
  // The storm needs BUILD seconds to cover the sky (front 0 clear .. 1 closed) and starts to gather before the first drop
  const DRY = 300, RAIN = 300, BUILD = 60, fill = []; let front = 0, goal = 0, wait = DRY, raining = false;
  let clouds, cloudMesh, puffP, puffQ, puffCount = 0, sortKeys, tmpP, tmpQ, sinceSort = 1e9, builtOX = 0, builtOZ = 0, builtDX = 0, builtDZ = 0;

  // Clouds of one repeating 16 km square. The same puffs draw the map that darkens the ground.
  function makeClouds(perCloud) {
    const N = 256, cover = new Uint8Array(N * N), m = TILE / N, list = [];
    for (let j = 0; j < CELLS; j++) for (let i = 0; i < CELLS; i++) {
      if (rnd(i, j, 21) < 0.08) continue;
      const cell = TILE / CELLS, cx = (i + 0.2 + 0.6 * rnd(i, j, 22)) * cell, cz = (j + 0.2 + 0.6 * rnd(i, j, 23)) * cell;
      const R = 320 + 620 * rnd(i, j, 24), H = R * (0.45 + 0.4 * rnd(i, j, 25)), puffs = [];
      for (let k = 0; k < perCloud; k++) {
        const id = j * CELLS + i, a = k * 2.39996 + rnd(id, k, 26), q = Math.sqrt((k + 0.4) / perCloud);
        const up = H * (1 - q * q) * rnd(id, k, 27), r = R * (0.5 - 0.18 * q) * (0.8 + 0.4 * rnd(id, k, 28));
        const p = { x: Math.cos(a) * q * R, y: up + r * 0.35, z: Math.sin(a) * q * R, r, h: Math.min(1, (up + r * 0.35) / (H + R * 0.2)), s: rnd(id, k, 29) };
        puffs.push(p);
        const px = (cx + p.x) / m, pz = (cz + p.z) / m, pr = r / m, n = Math.ceil(pr);
        for (let y = -n; y <= n; y++) for (let x = -n; x <= n; x++) {
          const ix = Math.floor(px) + x, iz = Math.floor(pz) + y;
          const d = Math.hypot(ix + 0.5 - px, iz + 0.5 - pz) / pr;
          if (d >= 1) continue;
          const o = ((iz % N + N) % N) * N + (ix % N + N) % N;
          cover[o] = Math.max(cover[o], Math.min(1, (1 - d) * 1.8) * 255);
        }
      }
      list.push({ x: cx, z: cz, R, H, puffs });
    }
    const t = new THREE.DataTexture(cover, N, N, THREE.RedFormat, THREE.UnsignedByteType);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
    U.uCover.value = t;
    clouds = list;
    fill.length = 0; const G = 18;        // what closes the gaps when a storm builds up
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) fill.push({ x: (i + rnd(i, j, 41)) * TILE / G, z: (j + rnd(i, j, 42)) * TILE / G, y: 60 + 190 * rnd(i, j, 43), r: 1200 + 400 * rnd(i, j, 44), h: 0.1 + 0.3 * rnd(i, j, 45), s: rnd(i, j, 46) });

    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    puffP = new THREE.InstancedBufferAttribute(new Float32Array(MAX_PUFFS * 4), 4);
    puffQ = new THREE.InstancedBufferAttribute(new Float32Array(MAX_PUFFS * 4), 4);
    puffP.setUsage(THREE.DynamicDrawUsage); puffQ.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iP', puffP); g.setAttribute('iQ', puffQ);
    g.instanceCount = 0;
    sortKeys = new Float64Array(MAX_PUFFS); tmpP = new Float32Array(MAX_PUFFS * 4); tmpQ = new Float32Array(MAX_PUFFS * 4);

    const mat = new THREE.ShaderMaterial({
      uniforms: pick(HAZE_UNIFORMS.concat('uSkyNoise', 'uFlash', 'uStorm')), transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
      vertexShader: `
attribute vec4 iP;
attribute vec4 iQ;   // seed, height 0..1, fade, lit by the sun 0..1
varying vec3 vRel;
varying vec2 vUv;
varying vec3 vRt;
varying vec3 vUp;
varying vec3 vD;
varying vec4 vA;
void main() {
  vec3 c = (modelMatrix * vec4(iP.xyz, 1.0)).xyz - cameraPosition;
  float dist = max(length(c), 1.0);
  vD = c / dist;
  vRt = normalize(vec3(-vD.z + 0.0001, 0.0, vD.x));
  vUp = cross(vRt, vD);
  vUv = position.xy;
  vA = vec4(iQ.xy, iQ.z * smoothstep(iP.w * 0.25, iP.w * 1.2, dist), iQ.w);
  vRel = c + (vRt * position.x + vUp * (position.y * 0.85)) * iP.w;
  gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * vRel, 1.0);
  if (vA.z < 0.004) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
}`,
      fragmentShader: GLSL_HAZE + `
uniform sampler2D uSkyNoise;
uniform vec3 uFlash;
uniform float uStorm;
varying vec3 vRel;
varying vec2 vUv;
varying vec3 vRt;
varying vec3 vUp;
varying vec3 vD;
varying vec4 vA;
void main() {
  float r2 = dot(vUv, vUv);
  if (r2 > 1.0) discard;
  float f = textureLod(uSkyNoise, vUv * 0.16 + vA.x * vec2(7.3, 3.1), 1.0).b * 0.65
          + textureLod(uSkyNoise, vUv * 0.45 + vA.x * vec2(2.7, 9.1), 1.0).b * 0.35;
  ${L.puffs > 12 ? 'f = f * 0.8 + 0.2 * textureLod(uSkyNoise, vUv * 1.3 + vA.x * vec2(5.1, 1.7), 1.0).b;' : ''}
  float a = smoothstep(0.0, 0.42, 1.0 - sqrt(r2) - 0.6 * f) * vA.z;
  // Cumulus has a flat, ragged base.
  a *= smoothstep(-50.0, 60.0, vRel.y + uCamH - ${CLOUD_Y}.0 - (f - 0.5) * 140.0);
  if (a < 0.004) discard;
  vec3 n = normalize(vRt * vUv.x + vUp * vUv.y - vD * sqrt(1.0 - r2));
  float l = dot(n, uSunDir) * 0.5 + 0.5;
  float q = clamp(0.55 * vA.w + 0.45 * l + (f - 0.5) * 0.3, 0.0, 1.0);
  float hgt = clamp(vA.y + vUv.y * 0.25, 0.0, 1.0);
  // Light dies off quickly inside: white where the sun hits, grey underneath.
  vec3 col = uSunCol * (0.3 * exp(-2.3 * (1.0 - q)) * mix(0.75, 1.0, hgt));
  col += uAmb * (0.318 * mix(vec3(0.5, 0.52, 0.58), vec3(1.05), hgt));
  float mu = max(dot(normalize(vRel), uSunDir), 0.0);
  col += uSunCol * (0.22 * pow(mu, 12.0) * (1.0 - a));
  if (uStorm > 0.0) {                            // storm: grey, dark below, lit up from inside where the lightning is
    col = mix(col, vec3(dot(col, vec3(0.3, 0.55, 0.15))) * vec3(0.96, 1.0, 1.06), 0.85 * uStorm);
    col *= mix(vec3(1.0), mix(vec3(0.42), vec3(0.9), hgt * hgt) * (0.7 + 0.6 * f), uStorm);
    vec2 away = (vRel.xz - uFlash.xy) / 2600.0;
    col += vec3(0.75, 0.82, 1.0) * uFlash.z * exp(-dot(away, away)) * (0.35 + 0.65 * f) * (1.1 - 0.7 * hgt);
  }
  gl_FragColor = vec4(fsHaze(col, vRel), a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    });
    cloudMesh = new THREE.Mesh(g, mat);
    cloudMesh.frustumCulled = false;
    cloudMesh.renderOrder = 5;
    return cloudMesh;
  }

  // Far to near. Runs four times a second; between runs the whole mesh just drifts.
  function sortClouds(cam) {
    const NEAR = 11000, FAR = 15500, dx0 = U.uDrift.value.x, dz0 = U.uDrift.value.y, sun = U.uSunDir.value;
    let n = 0;
    for (let c = 0; c < clouds.length; c++) {
      const cl = clouds[c];
      let x0 = cl.x + dx0 - cam.x, z0 = cl.z + dz0 - cam.z;
      x0 -= Math.round(x0 / TILE) * TILE; z0 -= Math.round(z0 / TILE) * TILE;
      for (let i = 0; i < 4; i++) {
        const x = i & 1 ? x0 - Math.sign(x0 || 1) * TILE : x0, z = i & 2 ? z0 - Math.sign(z0 || 1) * TILE : z0;
        const d = Math.sqrt(x * x + z * z);
        if (d > FAR) continue;
        const fade = Math.min(1, (FAR - d) / (FAR - NEAR));
        for (let k = 0; k < cl.puffs.length && n < MAX_PUFFS; k++) {
          const p = cl.puffs[k], px = x + p.x, py = CLOUD_Y + p.y, pz = z + p.z, ey = py - cam.y;
          tmpP[n * 4] = px + cam.x - FS.origin.x; tmpP[n * 4 + 1] = py; tmpP[n * 4 + 2] = pz + cam.z - FS.origin.z; tmpP[n * 4 + 3] = p.r * (1 + 0.3 * front);
          // How far the puff sits toward the sun inside its cloud: the far side lies in shade.
          const lit = 0.5 + 0.5 * (p.x * sun.x + (p.y - cl.H * 0.5) * sun.y + p.z * sun.z) / (cl.R * 0.85);
          tmpQ[n * 4] = p.s; tmpQ[n * 4 + 1] = p.h; tmpQ[n * 4 + 2] = fade; tmpQ[n * 4 + 3] = lit < 0 ? 0 : lit > 1 ? 1 : lit;
          sortKeys[n] = Math.floor(40000 - Math.min(39000, Math.sqrt(px * px + ey * ey + pz * pz))) * 8192 + n;
          n++;
        }
      }
    }
    if (front > 0.02) for (const p of fill) {
      const show = Math.min(1, front * 1.9 - p.s * 0.9); if (show < 0.02) continue;
      let x0 = p.x + dx0 - cam.x, z0 = p.z + dz0 - cam.z; x0 -= Math.round(x0 / TILE) * TILE; z0 -= Math.round(z0 / TILE) * TILE;
      for (let i = 0; i < 4 && n < MAX_PUFFS; i++) {
        const x = i & 1 ? x0 - Math.sign(x0 || 1) * TILE : x0, z = i & 2 ? z0 - Math.sign(z0 || 1) * TILE : z0, d = Math.sqrt(x * x + z * z); if (d > FAR) continue;
        const py = CLOUD_Y + p.y, ey = py - cam.y; tmpP[n * 4] = x + cam.x - FS.origin.x; tmpP[n * 4 + 1] = py; tmpP[n * 4 + 2] = z + cam.z - FS.origin.z; tmpP[n * 4 + 3] = p.r;
        tmpQ[n * 4] = p.s; tmpQ[n * 4 + 1] = p.h; tmpQ[n * 4 + 2] = show * Math.min(1, (FAR - d) / (FAR - NEAR)); tmpQ[n * 4 + 3] = 0.4;
        sortKeys[n] = Math.floor(40000 - Math.min(39000, Math.sqrt(d * d + ey * ey))) * 8192 + n; n++;
      }
    }
    sortKeys.fill(Infinity, n);
    sortKeys.sort();
    const P = puffP.array, Q = puffQ.array;
    for (let i = 0; i < n; i++) {
      const j = sortKeys[i] % 8192;
      P[i * 4] = tmpP[j * 4]; P[i * 4 + 1] = tmpP[j * 4 + 1]; P[i * 4 + 2] = tmpP[j * 4 + 2]; P[i * 4 + 3] = tmpP[j * 4 + 3];
      Q[i * 4] = tmpQ[j * 4]; Q[i * 4 + 1] = tmpQ[j * 4 + 1]; Q[i * 4 + 2] = tmpQ[j * 4 + 2]; Q[i * 4 + 3] = tmpQ[j * 4 + 3];
    }
    puffP.needsUpdate = puffQ.needsUpdate = true;
    puffCount = cloudMesh.geometry.instanceCount = n;
    builtOX = FS.origin.x; builtOZ = FS.origin.z; builtDX = dx0; builtDZ = dz0;
  }

  let inCloud = 0;
  function updateClouds(dt, cam, S) {
    if (!cloudMesh) return; cloudMesh.visible = !FS.sky.indoor;
    const w = S && S.wind, D = U.uDrift.value;
    if (w && Number.isFinite(w.x + w.z)) { D.x = mod(D.x + w.x * dt, TILE); D.y = mod(D.y + w.z * dt, TILE); }
    sinceSort += dt;
    if (sinceSort > 0.25 || builtOX !== FS.origin.x || builtOZ !== FS.origin.z || Math.abs(D.x - builtDX) > 500 || Math.abs(D.y - builtDZ) > 500) {
      sinceSort = 0; sortClouds(cam);
    }
    cloudMesh.position.set(D.x - builtDX, 0, D.y - builtDZ);
    let want = 0;
    if (cam.y > CLOUD_Y - 400 && cam.y < CLOUD_Y + 1700) {
      const P = puffP.array, x = cam.x - FS.origin.x - cloudMesh.position.x, z = cam.z - FS.origin.z - cloudMesh.position.z;
      for (let i = 0; i < puffCount; i++) {
        const a = P[i * 4] - x, b = (P[i * 4 + 1] - cam.y) * (puffQ.array[i * 4 + 3] < 0.45 ? 3.4 : 1), c = P[i * 4 + 2] - z, r = P[i * 4 + 3];
        const q = (1 - Math.sqrt(a * a + b * b + c * c) / (r * 0.8)) * puffQ.array[i * 4 + 2];
        if (q > want) want = q;
      }
    }
    inCloud += (Math.min(1, want * 2.5) - inCloud) * Math.min(1, dt * 4);
    U.uInCloud.value = inCloud < 0.002 ? 0 : inCloud * (0.92 - 0.34 * front);          // in the wide lid of a storm not all is white: shapes stay
    U.uBeta.value = 1.1e-4 / Math.max(1, ((FS.terrain && FS.terrain.viewRadius) || 24000) / 24000) + inCloud * inCloud * (0.012 - 0.0095 * front);
  }

  // ---------- storm: lightning, thunder and rain below the closed sky ----------
  let bolt = null, rain = null, wet = 0; const rainOff = new THREE.Vector3(), rainFar = new THREE.Vector3();
  function makeStorm(scene) {
    bolt = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 8, 12), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    bolt.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(40 * 18), 3).setUsage(THREE.DynamicDrawUsage)); bolt.frustumCulled = false; bolt.visible = false; bolt.renderOrder = 6; scene.add(bolt);
    // Every drop is a thin strip that faces the camera, bright in its middle and fading at both ends. Two shells: near ones, and more and finer ones further out
    const n = 6400, P = new Float32Array(n * 12), E = new Float32Array(n * 12), I = new Uint32Array(n * 6); for (let i = 0; i < n; i++) { const a = [Math.random(), Math.random(), Math.random()], far = i > n * 0.4 ? 1 : 0, big = 0.6 + Math.random() * 0.8; for (let k = 0; k < 4; k++) { P.set(a, i * 12 + k * 3); E[i * 12 + k * 3] = k >> 1; E[i * 12 + k * 3 + 1] = k & 1 ? 1 : -1; E[i * 12 + k * 3 + 2] = far * 2 + big; } I.set([0, 1, 2, 2, 1, 3].map(q => q + i * 4), i * 6); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aE', new THREE.BufferAttribute(E, 3)); g.setIndex(new THREE.BufferAttribute(I, 1));
    rain = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uOff: { value: rainOff }, uOff2: { value: rainFar }, uWay: { value: new THREE.Vector3() }, uA: { value: 0 }, uCol: { value: new THREE.Color() } },
      vertexShader: `
attribute vec3 aE;
uniform vec3 uOff, uOff2, uWay;
varying vec2 vE;
varying float vK;
void main() {
  float far = step(2.0, aE.z), big = aE.z - far * 2.0, box = mix(46.0, 120.0, far); vec3 p = (fract(position + mix(uOff, uOff2, far)) - 0.5) * box, w = uWay * big * mix(1.0, 1.7, far), q = p + w * aE.x; float d = length(p);
  vec3 s = normalize(cross(w + vec3(0.0001), p)); q += s * aE.y * max(0.006 * big, d * mix(0.0013, 0.0009, far));
  vE = vec2(aE.x * 2.0 - 1.0, aE.y); vK = smoothstep(3.0, 7.0, d) * (1.0 - smoothstep(box * 0.34, box * 0.5, d)) * mix(1.0, 0.6, far);      // none inside the cabin
  gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * q, 1.0);
}`, fragmentShader: `
uniform float uA;
uniform vec3 uCol;
varying vec2 vE;
varying float vK;
void main() { float a = (1.0 - vE.x * vE.x) * (1.0 - vE.y * vE.y * 0.8); gl_FragColor = vec4(uCol * (0.8 + 0.5 * a), uA * vK * a); }` }));
    rain.frustumCulled = false; rain.visible = false; rain.renderOrder = 8; scene.add(rain); makeGlass(scene);
  }
  // ---------- water on the canopy: drops land on the glass, sit there, grow and run ----------
  // A shell round the pilot's head, further away than frames and panel, so those cover it. Each drop shows the world upside down, as real ones do. On the ground
  // water runs down; in flight the wind drives it back over the glass from the middle of the windscreen
  let glass = null, glassWet = 0;
  function makeGlass(scene) {
    const uniforms = { uWet: { value: 0 }, uRun: { value: 0 }, uFast: { value: 0 }, uClock: { value: 0 }, uAxis: { value: new THREE.Matrix3() } }; for (const n of HAZE_UNIFORMS) uniforms[n] = U[n];
    glass = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({ uniforms, side: THREE.BackSide, transparent: true, depthWrite: false,
      vertexShader: `
varying vec3 vP;
varying vec3 vView;
void main() { vP = position; vec4 w = modelMatrix * vec4(position, 1.0); vView = w.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: GLSL_HAZE + `
uniform float uWet, uRun, uFast, uClock;
varying vec3 vP;
varying vec3 vView;
vec4 h4(vec2 p) { vec4 q = fract(vec4(p.xyxy) * vec4(0.1031, 0.1030, 0.0973, 0.1099)); q += dot(q, q.wzxy + 33.33); return fract((q.xxyz + q.yzzw) * q.zywx); }
// best: offset from the middle of the drop, 1 at its edge; strength
void take(vec2 o, float r, float a, inout vec3 best) { float d = length(o) / r; if (d < 1.0 && a > best.z) best = vec3(o / r, a); }
// Drops that sit where they landed: every place gets a new one now and then
void beads(vec2 p, float size, float share, float seed, inout vec3 best) {
  vec2 c = p / size, i = floor(c); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 k = i + vec2(float(x), float(y)); vec4 h = h4(k + seed); float t = uClock * (0.05 + 0.1 * h.w) + h.z * 7.0, n = floor(t), f = fract(t); vec4 g = h4(k + seed + n * 17.31); if (g.x > share) continue;
    float grow = smoothstep(0.0, 0.03, f), life = grow * (1.0 - smoothstep(0.8, 1.0, f)), r = size * (0.13 + 0.27 * g.w * g.w) * life; vec2 o = (c - k - 0.22 - 0.56 * g.yz) * size; o.x *= 1.0 + 0.14 * sin(g.w * 40.0); o += r * 0.1 * vec2(sin(o.y / max(r, 0.0001) * 1.9 + g.y * 9.0), cos(o.x / max(r, 0.0001) * 1.7 + g.z * 9.0)); take(o, max(r, 0.0001), 0.95, best);
  }
}
// Running drops: a = across, b = along the way they run. A head with a thin wet track behind it that breaks into beads
float runs(vec2 p, float wide, float len, float share, float speed, float seed, inout vec3 best) {
  float col = floor(p.x / wide), track = 0.0; vec4 q = h4(vec2(col, seed)); float b = p.y / len - uClock * speed * (0.55 + 0.9 * q.x) + q.y * 9.0, row = floor(b), f = fract(b); vec4 h = h4(vec2(col, row) + seed); if (h.x > share) return 0.0;
  float mid = (col + 0.5 + 0.28 * (h.y - 0.5)) * wide + wide * 0.13 * sin(p.y / len * 9.0 + h.z * 6.0) * (1.0 - uFast), head = 0.72 + 0.2 * h.z, x = p.x - mid, r = wide * (0.12 + 0.14 * h.w); take(vec2(x, (f - head) * len * mix(0.8, 0.42, uFast)), r, 1.0, best);
  float behind = clamp((head - f) / 0.6, 0.0, 1.0); if (f < head) { track = (1.0 - smoothstep(r * 0.35, r * 0.75, abs(x))) * (1.0 - behind) * (1.0 - behind); float k = f * 26.0; vec2 o = vec2(x + r * 0.3 * sin(floor(k) * 7.0), (fract(k) - 0.5) * len / 26.0); if (h4(vec2(floor(k), col + row)).x > 0.45) take(o, r * 0.42 * (1.0 - behind), 0.9, best); }
  return track;
}
void main() {
  vec3 n = normalize(vP), v = normalize(vView); if (n.y < -0.62) discard;
  vec3 best = vec3(0.0); float film = 0.0; vec2 flat_ = vec2(atan(n.x, -n.z), asin(clamp(n.y, -1.0, 1.0)));
  vec3 A = normalize(vec3(0.0, -0.22, -1.0)), R = vec3(1.0, 0.0, 0.0), T = cross(R, A); float th = acos(clamp(dot(n, A), -1.0, 1.0)), ph = atan(dot(n, R), dot(n, T)); vec2 wind = vec2(ph * max(0.35, sin(th)) , th), fall = vec2(flat_.x, -flat_.y);
  float calm = 1.0 - 0.75 * uFast; beads(flat_ * vec2(max(0.4, cos(flat_.y)), 1.0), 0.058, 0.5 * uWet * calm, 3.0, best); beads(flat_ * vec2(max(0.4, cos(flat_.y)), 1.0) + 7.7, 0.024, 0.42 * uWet * calm, 11.0, best);
  vec2 lane = uRun > 0.5 ? vec2(ph * 0.55, th) : fall; film += runs(lane, 0.075, 0.95, 0.75 * uWet, mix(0.1, 0.9, uFast), 5.0, best); film += runs(lane + 3.1, 0.041, 0.6, 0.6 * uWet, mix(0.06, 1.3, uFast), 9.0, best);
  // the moment a drop hits: a small ring that opens and is gone
  float spl = 0.0; { vec2 c = flat_ / 0.11, i = floor(c); float t = uClock * 2.6 + h4(i).x, f = fract(t); vec4 g = h4(i + floor(t) * 3.7); if (g.x < 0.4 * uWet) { float d = length(c - i - 0.25 - 0.5 * g.yz) * 0.11, r = 0.004 + 0.022 * f; spl = (1.0 - smoothstep(0.0, 0.0035, abs(d - r))) * (1.0 - f) * (1.0 - f); } }
  vec3 side = normalize(cross(v, vec3(0.0, 1.0, 0.0001))), up = cross(side, v); float a = 0.0; vec3 col = vec3(0.0);
  if (best.z > 0.0) {
    float d = length(best.xy); vec2 o = best.xy; vec3 look = normalize(v - side * o.x * 1.3 + up * (0.12 - (uRun > 0.5 ? dot(o, vec2(sin(ph), cos(ph))) : -o.y) * 1.7)); vec3 sky = fsSky(vec3(look.x, abs(look.y), look.z)), land = uAmb * vec3(0.12, 0.14, 0.10) + sky * 0.3; col = mix(land, sky * 1.05, smoothstep(-0.12, 0.16, look.y));
    col *= 1.0 - 0.45 * smoothstep(0.6, 1.0, d); col += (uSunCol * 0.12 + sky * 0.9) * smoothstep(0.3, 0.05, length(o - vec2(-0.32, 0.4))); a = smoothstep(1.0, 0.8, d) * 0.92;
  }
  vec3 mist = fsSky(vec3(v.x, abs(v.y) + 0.1, v.z)); float thin = clamp(film * 0.22 + spl * 0.5, 0.0, 0.5) * uWet; col = mix(mist * 1.1, col, a / max(a + thin * (1.0 - a), 0.0001)); a = a + thin * (1.0 - a); if (a < 0.004) discard;
  gl_FragColor = vec4(col, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` }));
    glass.frustumCulled = false; glass.visible = false; glass.renderOrder = 9; scene.add(glass);
  }
  // p: the eye (scene), q: how the plane lies, r: how far away the shell stands, speed in m/s; on: in the seat
  function canopy(on, p, q, r, speed, dt) {
    if (!glass) return; const to = on ? wet : 0; glassWet += (to - glassWet) * Math.min(1, dt * (to > glassWet ? 0.7 : 0.12)); glass.visible = on && glassWet > 0.02; if (!glass.visible) return;
    glass.position.copy(p); glass.quaternion.copy(q); glass.scale.setScalar(r); const u = glass.material.uniforms, fast = Math.max(0, Math.min(1, (speed - 18) / 70)); u.uWet.value = glassWet; u.uRun.value = speed > 22 ? 1 : 0; u.uFast.value = fast; u.uClock.value = (u.uClock.value + dt) % 4000;
  }
  function strike(x, z, cam) {                             // a jagged ribbon that faces the camera, with a few branches
    const A = bolt.geometry.attributes.position, g = { h: 0, nx: 0, ny: 1, nz: 0, water: false }, X = x, Z = z; if (FS.worldNow) FS.worldNow.ground(X, Z, g);
    const top = CLOUD_Y + 60, low = Math.max(0, g.h), l = Math.hypot(X - cam.x, Z - cam.z) || 1, rx = -(Z - cam.z) / l, rz = (X - cam.x) / l, wide = Math.max(3, l * 0.0011); let n = 0;
    const bit = (a, b, w) => { if (n >= 40) return; const o = n++ * 18, q = (i, p, s) => { A.array[o + i * 3] = p[0] + rx * w * s - FS.origin.x; A.array[o + i * 3 + 1] = p[1]; A.array[o + i * 3 + 2] = p[2] + rz * w * s - FS.origin.z; }; q(0, a, -1); q(1, a, 1); q(2, b, 1); q(3, a, -1); q(4, b, 1); q(5, b, -1); };
    const path = (p, end, k, w, down) => { for (let i = 1; i <= k; i++) { const t = i / k, j = i < k ? 90 : 0, q = [p[0] + (end[0] - p[0]) / (k - i + 1) + (Math.random() - 0.5) * j, p[1] + (end[1] - p[1]) / (k - i + 1), p[2] + (end[2] - p[2]) / (k - i + 1) + (Math.random() - 0.5) * j]; bit(p, q, w * (1 - 0.5 * t)); if (down && Math.random() < 0.25) path(q, [q[0] + (Math.random() - 0.5) * 700, q[1] - 350 - Math.random() * 300, q[2] + (Math.random() - 0.5) * 700], 4, w * 0.45, false); p = q; } };
    path([X + (Math.random() - 0.5) * 300, top, Z + (Math.random() - 0.5) * 300], [X, low, Z], 16, wide, true); bolt.geometry.setDrawRange(0, n * 6); A.needsUpdate = true; bolt.userData.left = 0.32;
    if (FS.sound && FS.sound.thunder) FS.sound.thunder(l);
  }
  const bang = { x: 0, z: 0, on: 0, wait: 2 };
  // k 0: a clear sky and a new start of the clock (every flight begins so); 1: storm at once and for good (for pictures)
  function setStorm(k) { front = goal = k; wait = k ? 1e9 : DRY; raining = false; gloom = k; bang.on = 0; bang.wait = 2; wet = k; sinceSort = 1e9; if (hemi) shut(gloom); }
  function updateStorms(dt, cam, S) {
    if (!rain) return; const ramp = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, inside = !!FS.sky.indoor;
    if (!inside && wait < 1e8) { wait -= dt; if (wait <= BUILD * (raining ? 0.22 : 0.76)) goal = raining ? 0 : 1; if (wait <= 0) { raining = !raining; wait = raining ? RAIN : DRY; } }
    if (!inside) front += Math.max(-dt / BUILD, Math.min(dt / BUILD, goal - front));
    const above = ramp(CLOUD_Y + 100, CLOUD_Y + 900, cam.y), F = U.uFlash.value; U.uStorm.value = inside ? 0 : front * (1 - 0.75 * above);
    if (front > 0.85 && !inside && dt > 0 && (bang.wait -= dt) <= 0) {
      const a = Math.random() * 6.283, d = 1500 + 9500 * Math.random(); bang.x = cam.x + Math.cos(a) * d; bang.z = cam.z + Math.sin(a) * d; bang.wait = 3 + Math.random() * 11; bang.on = 0.7;
      if (Math.random() < 0.6) strike(bang.x, bang.z, cam); else if (FS.sound && FS.sound.thunder) FS.sound.thunder(d + 2500);
    }
    bang.on = Math.max(0, bang.on - dt); const k = bang.on > 0 ? bang.on / 0.7 * (0.55 + 0.45 * Math.sin(bang.on * 47)) : 0; F.set(bang.x - cam.x, bang.z - cam.z, k);
    const light = inside ? 0 : k * Math.max(0, 1 - Math.hypot(F.x, F.y) / 11000), close = inside ? 0 : ramp(0.25, 1, front) * (1 - ramp(CLOUD_Y, CLOUD_Y + 500, cam.y)); gloom += (close - gloom) * Math.min(1, dt * 0.9); if (inside) gloom = 0; U.uLid.value = gloom; shut(gloom);
    hemi.intensity = 1 + 2.2 * light * (0.35 + 0.65 * (sky.night || 0));
    if (bolt.userData.left > 0) { bolt.userData.left -= dt; bolt.visible = bolt.userData.left > 0 && Math.sin(bolt.userData.left * 60) > -0.6; } else bolt.visible = false;
    const want = FS.sky.indoor || cam.y > CLOUD_Y + 80 ? 0 : ramp(0.72, 0.95, front); wet += (want - wet) * Math.min(1, dt * 1.5); rain.visible = wet > 0.02; U.uBeta.value += wet * 1.5e-4; if (!rain.visible) return;
    const v = S && S.v || { x: 0, y: 0, z: 0 }, w = S && S.wind || { x: 0, z: 0 }, wx = w.x - v.x, wy = -13 - v.y, wz = w.z - v.z, l = Math.hypot(wx, wy, wz), s = Math.min(0.03, 1.2 / l); rain.material.uniforms.uWay.value.set(wx * s, wy * s, wz * s);
    rainFar.set((rainFar.x + wx * dt / 120) % 1, (rainFar.y + wy * dt / 120) % 1, (rainFar.z + wz * dt / 120) % 1); rainOff.set((rainOff.x + wx * dt / 46) % 1, (rainOff.y + wy * dt / 46) % 1, (rainOff.z + wz * dt / 46) % 1); rain.material.uniforms.uA.value = 0.62 * wet; rain.material.uniforms.uCol.value.copy(hemi.color).multiplyScalar(1.0).addScalar(0.05);
  }

  // ---------- sky, stars, plane reflections ----------
  const HAZE_UNIFORMS = ['uSunDir', 'uSunCol', 'uGlowDir', 'uZenith', 'uHorizon', 'uGlow', 'uAmb', 'uCloudFog', 'uNight', 'uTime',
    'uCamH', 'uBeta', 'uHazeH', 'uViewR', 'uInCloud', 'uLow'];
  function pick(names) { const o = {}; for (const n of names) o[n] = U[n]; return o; }
  const mod = (a, n) => ((a % n) + n) % n;

  function makeSky() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    const mat = new THREE.ShaderMaterial({
      uniforms: pick(HAZE_UNIFORMS.concat('uDisc', 'uMoonDir', 'uSkyNoise', 'uPost', 'uLid')), depthWrite: false,
      vertexShader: `
varying vec3 vDir;
void main() {
  vec3 v = vec3(position.x / projectionMatrix[0][0], position.y / projectionMatrix[1][1], -1.0);
  vDir = v * mat3(viewMatrix);
  gl_Position = vec4(position.xy, 1.0, 1.0);
}`,
      fragmentShader: GLSL_HAZE + `
uniform vec3 uDisc, uMoonDir;
uniform float uPost, uLid;
uniform sampler2D uSkyNoise;
varying vec3 vDir;
void main() {
  vec3 rd = normalize(vDir);
  vec3 c = fsSky(rd);
  float clear = 1.0 - uInCloud;
  float up = smoothstep(-0.02, 0.0, rd.y);
  float s = dot(rd, uGlowDir);
  ${FS.block ? `vec3 qa = normalize(cross(uGlowDir, vec3(0.0, 1.0, 0.01))), qb = cross(uGlowDir, qa); float sq = step(max(abs(dot(rd, qa)), abs(dot(rd, qb))), 0.022) * step(0.0, s);        // a square sun` : ''}
  c += uDisc * ((${FS.block ? 'sq' : 'smoothstep(0.99990, 0.99994, s)'} + 0.03 * pow(max(s, 0.0), 700.0)) * up * clear);
  float m = dot(rd, uMoonDir);
  float moon = smoothstep(0.99991, 0.99994, m);
  c += vec3(0.75, 0.8, 0.9) * ((0.5 * moon + 0.012 * pow(max(m, 0.0), 300.0)) * uNight * up * clear);
  vec2 p = rd.xz / (max(rd.y, 0.0) + 0.12);
  float n = textureLod(uSkyNoise, p * vec2(0.05, 0.11) + uTime * 0.0002, 0.0).b * 0.65
          + textureLod(uSkyNoise, p * vec2(0.17, 0.31) + uTime * 0.0003, 1.0).b * 0.35;
  float ci = smoothstep(0.5, 0.95, n) * smoothstep(0.03, 0.3, rd.y) * 0.4 * clear;
  c = mix(c, uSunCol * 0.2 + uAmb * 0.25, ci);
  ${L.puffs ? '' : `// No cloud meshes at this level: paint them on the sky.
  vec2 cp = rd.xz / max(rd.y, 0.05);${FS.block ? ' cp = (floor(cp * 7.0) + 0.5) / 7.0;' : ''}
  float cn = textureLod(uSkyNoise, cp * 0.09 + uTime * 0.0003, 0.0).b * 0.7 + textureLod(uSkyNoise, cp * 0.31 + uTime * 0.0004, 0.0).b * 0.3;
  c = mix(c, uSunCol * 0.2 + uAmb * 0.27, ${FS.block ? 'step(0.6, cn)' : 'smoothstep(0.52, 0.7, cn)'} * smoothstep(0.04, 0.22, rd.y) * 0.85);`}
  // Below a storm there is no open sky between the clouds: grey, uneven, and it covers sun, moon and stars
  c = mix(c, uAmb * (0.1 + 0.09 * n), uLid * smoothstep(0.0, 0.16, rd.y));
  gl_FragColor = vec4(c, 1.0 - uPost);   // alpha 0 marks open sky for the sun shafts
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) * (1.0 - uPost) / 255.0;
}`,
    });
    const mesh = new THREE.Mesh(g, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 100;   // last of the solid things, so only open sky costs anything
    return mesh;
  }

  let stars;
  function makeStars() {
    const N = 1500, pos = new Float32Array(N * 3), br = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const y = rnd(i, 0, 31), a = rnd(i, 1, 31) * 2 * Math.PI, r = Math.sqrt(1 - y * y);
      pos[i * 3] = Math.cos(a) * r; pos[i * 3 + 1] = y; pos[i * 3 + 2] = Math.sin(a) * r;
      br[i] = 0.15 + 0.85 * Math.pow(rnd(i, 2, 31), 4);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aB', new THREE.BufferAttribute(br, 1));
    const mat = new THREE.ShaderMaterial({
      uniforms: pick(['uNight', 'uInCloud', 'uLid', 'uResY', 'uPost', 'uExposure']), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
      vertexShader: `
attribute float aB;
uniform float uNight, uInCloud, uLid, uResY;
varying float vB;
void main() {
  vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
  gl_Position = vec4(p.xy, p.w, p.w);
  gl_PointSize = max((1.2 + 1.6 * aB) * uResY / 1080.0, 1.0);
  vB = aB * uNight * uNight * (1.0 - uInCloud) * (1.0 - uLid) * smoothstep(0.02, 0.25, position.y);
}`,
      fragmentShader: `
uniform float uPost, uExposure;
varying float vB;
void main() {
  gl_FragColor = vec4(0.85, 0.9, 1.0, uPost > 0.5 ? pow(vB, 2.2) * 1.5 / uExposure : vB);
}`,
    });
    stars = new THREE.Points(g, mat);
    stars.frustumCulled = false; stars.renderOrder = -10; stars.visible = false;
    return stars;
  }

  let envScene, pmrem, envTarget = null, envElev = 1e9;
  function bakeEnv() {
    if (!envScene) {
      envScene = new THREE.Scene();
      envScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 24, 16), new THREE.ShaderMaterial({
        uniforms: pick(HAZE_UNIFORMS), side: THREE.BackSide, depthWrite: false,
        vertexShader: `
varying vec3 vP;
void main() {
  vP = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
        fragmentShader: GLSL_HAZE + `
varying vec3 vP;
void main() {
  vec3 d = normalize(vP);
  vec3 ground = (uSunCol * max(uSunDir.y, 0.0) + uAmb) * vec3(0.032, 0.036, 0.02);
  gl_FragColor = vec4(mix(ground, fsSky(d), smoothstep(-0.12, 0.0, d.y)), 1.0);
}`,
      })));
      pmrem = new THREE.PMREMGenerator(renderer);
    }
    const old = envTarget;
    envTarget = pmrem.fromScene(envScene, 0, 0.1, 100, { size: 64 });
    sky.env = envTarget.texture;
    if (!old) return;
    const swap = m => { if (m && m.envMap === old.texture) m.envMap = sky.env; };
    scene.traverse(o => { if (Array.isArray(o.material)) o.material.forEach(swap); else swap(o.material); });
    old.dispose();
  }

  // ---------- time of day ----------
  // sun height in degrees | zenith | horizon | glow at the sun | light | sky light factor | exposure | night
  const DAY = [
    [-90, 0.007, 0.012, 0.028, 0.016, 0.024, 0.045, 0, 0, 0, 0.32, 0.42, 0.62, 10, 2.2, 1],
    [-14, 0.007, 0.012, 0.028, 0.016, 0.024, 0.045, 0, 0, 0, 0.32, 0.42, 0.62, 10, 2.2, 1],
    [-6, 0.02, 0.035, 0.09, 0.16, 0.1, 0.12, 0.25, 0.08, 0.04, 0, 0, 0, 4, 1.6, 0.85],
    [-2, 0.05, 0.09, 0.22, 0.45, 0.27, 0.22, 0.6, 0.25, 0.1, 0, 0, 0, 3, 1.3, 0.5],
    [0, 0.07, 0.14, 0.32, 0.58, 0.42, 0.34, 0.9, 0.4, 0.16, 0.35, 0.15, 0.06, 2.6, 1.15, 0.3],
    [8, 0.1, 0.22, 0.48, 0.56, 0.5, 0.46, 0.6, 0.35, 0.18, 2.5, 1.6, 0.85, 2.4, 1, 0],
    [25, 0.1, 0.26, 0.58, 0.44, 0.57, 0.7, 0.22, 0.17, 0.11, 3.4, 3, 2.45, 2.4, 0.95, 0],
    [55, 0.09, 0.26, 0.62, 0.42, 0.58, 0.76, 0.12, 0.11, 0.09, 3.7, 3.5, 3.15, 2.4, 0.9, 0],
    [90, 0.09, 0.26, 0.62, 0.42, 0.58, 0.76, 0.12, 0.11, 0.09, 3.7, 3.5, 3.15, 2.4, 0.9, 0],
  ];
  const row = new Float64Array(16);
  const LAT = 45 * Math.PI / 180, DEC = 12 * Math.PI / 180;

  // Sun: morning in the east (+x), noon in the south (+z).
  function applyHour(hour) {
    sky.hour = hour;
    const H = (hour - 12) / 12 * Math.PI, cosD = Math.cos(DEC), sinD = Math.sin(DEC);
    const sun = U.uGlowDir.value.set(-cosD * Math.sin(H), Math.sin(LAT) * sinD + Math.cos(LAT) * cosD * Math.cos(H),
      Math.sin(LAT) * cosD * Math.cos(H) - Math.cos(LAT) * sinD);
    const el = Math.asin(Math.max(-1, Math.min(1, sun.y))) * 180 / Math.PI;
    U.uMoonDir.value.set(-sun.x, Math.max(-sun.y, 0.3), -sun.z).normalize();

    let i = 0;
    while (i < DAY.length - 2 && el > DAY[i + 1][0]) i++;
    const A = DAY[i], B = DAY[i + 1], t = Math.max(0, Math.min(1, (el - A[0]) / (B[0] - A[0])));
    for (let k = 0; k < 16; k++) row[k] = A[k] + (B[k] - A[k]) * t;

    const day = el > -4;       // both lights are at zero here, so nobody sees the swap
    U.uSunDir.value.copy(day ? sun : U.uMoonDir.value);
    U.uZenith.value.set(row[1], row[2], row[3]);
    U.uHorizon.value.set(row[4], row[5], row[6]);
    U.uGlow.value.set(row[7], row[8], row[9]);
    U.uSunCol.value.set(row[10], row[11], row[12]);
    U.uDisc.value.copy(U.uSunCol.value).multiplyScalar(day ? 6 : 0).addScaledVector(U.uGlow.value, day ? 1.5 : 0);
    const amb = U.uAmb.value.set(0.6 * row[1] + 0.5 * row[4], 0.6 * row[2] + 0.5 * row[5], 0.6 * row[3] + 0.5 * row[6]).multiplyScalar(row[13]);
    U.uNight.value = sky.night = row[15];
    U.uCloudFog.value.copy(amb).multiplyScalar(0.3).addScaledVector(U.uSunCol.value, 0.12);
    U.uLow.value = Math.max(0, Math.min(1, (24 - el) / 20)) * (1 - row[15]);
    U.uExposure.value = row[14];
    if (!renderer) return;
    renderer.toneMappingExposure = row[14];
    dirLight.color.setRGB(row[10], row[11], row[12]);
    hemi.color.setRGB(amb.x, amb.y, amb.z);
    const b = 0.09 * Math.max(0, U.uSunDir.value.y);
    hemi.groundColor.setRGB(amb.x * 0.2 + row[10] * b, amb.y * 0.22 + row[11] * b, amb.z * 0.15 + row[12] * b * 0.6);
    stars.visible = row[15] > 0.05;
    sky.elevation = el; for (const n of DIM) BASE[n].copy(U[n].value); BASE.dir.copy(dirLight.color); BASE.hemi.copy(hemi.color); shut(gloom);
  }
  // Under a thunderstorm the sky closes: no sun, no rays, grey instead of blue. g: 0 open .. 1 shut; always worked out from the light of the hour
  const DIM = ['uSunCol', 'uDisc', 'uGlow', 'uZenith', 'uHorizon', 'uAmb', 'uCloudFog'], BASE = { dir: new THREE.Color(), hemi: new THREE.Color() }; for (const n of DIM) BASE[n] = new THREE.Vector3(); let gloom = 0;
  function shut(g) {
    const grey = (n, k, tone) => { const b = BASE[n], l = (b.x * 0.3 + b.y * 0.55 + b.z * 0.15) * tone; U[n].value.set(b.x + (l * 0.92 - b.x) * k, b.y + (l * 0.98 - b.y) * k, b.z + (l * 1.08 - b.z) * k); };
    U.uSunCol.value.copy(BASE.uSunCol).multiplyScalar(1 - 0.95 * g); U.uDisc.value.copy(BASE.uDisc).multiplyScalar(1 - g); U.uGlow.value.copy(BASE.uGlow).multiplyScalar(1 - 0.92 * g);
    grey('uZenith', g, 0.5); grey('uHorizon', g, 0.52); grey('uAmb', g, 0.62); grey('uCloudFog', g, 0.55); if (!dirLight) return;
    dirLight.color.copy(BASE.dir).multiplyScalar(1 - 0.95 * g); const l = (BASE.hemi.r + BASE.hemi.g + BASE.hemi.b) / 3 * 0.62; hemi.color.copy(BASE.hemi).lerp(tint.setRGB(l * 0.95, l, l * 1.06), g);
  }
  const tint = new THREE.Color();

  let target = 16.5, first = true;
  function setHour(h) {
    target = mod(+h || 0, 24);
    if (first) { first = false; applyHour(target); if (L.env) bakeEnv(); envElev = sky.elevation; }
  }

  function updateHour(dt) {
    let d = target - sky.hour;
    if (d > 12) d -= 24; else if (d < -12) d += 24;
    if (d !== 0) {
      // About three seconds to a new time; at once while the game is paused.
      const step = dt > 0 ? Math.max(Math.abs(d) * dt * 1.2, dt * 0.15) : 24;
      applyHour(Math.abs(d) <= step ? target : mod(sky.hour + Math.sign(d) * step, 24));
    }
    if (L.env && sky.hour === target && Math.abs(sky.elevation - envElev) > 4) { envElev = sky.elevation; bakeEnv(); }
  }

  // ---------- lights and the shadow box ----------
  let scene, renderer, dirLight, wideLight, hemi, spot, big = true, landing = false, clock = 0, tick = 0, wideOX = NaN, wideOZ = NaN;
  const ax = new V3(), ay = new V3(), az = new V3(), UP = new V3(0, 1, 0), tv = new V3(), tq = new THREE.Quaternion(), buf = new THREE.Vector2();

  function create(sc, rn) {
    scene = sc; renderer = rn;
    readLevel();
    big = L.half > 14;
    scene.fog = null;
    U.uSkyNoise.value = makeNoise();

    // The first shadow caster is map 0 in GLSL_SHADOW, so keep this order.
    dirLight = new THREE.DirectionalLight(0xffffff, 1);
    dirLight.castShadow = L.near > 0;
    dirLight.shadow.mapSize.set(L.near || 1, L.near || 1);
    dirLight.shadow.radius = 1.5;
    scene.add(dirLight, dirLight.target);
    if (L.wide) {
      // Black: it only provides the second shadow map.
      wideLight = new THREE.DirectionalLight(0x000000, 1);
      wideLight.castShadow = true;
      wideLight.shadow.mapSize.set(L.wide, L.wide);
      wideLight.shadow.radius = 1.2;
      wideLight.shadow.autoUpdate = false;
      wideLight.shadow.needsUpdate = true;
      scene.add(wideLight, wideLight.target);
    }
    hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1);
    scene.add(hemi);
    if (FS.quality !== 'potato') {
      spot = new THREE.SpotLight(0xfff2dc, 0, 500, 14 * Math.PI / 180, 0.6, 1.2);
      scene.add(spot, spot.target);
    }
    scene.add(makeSky(), makeStars());
    if (L.puffs) { scene.add(makeClouds(L.puffs)); makeStorm(scene); }
    applyHour(target);
    if (L.post) startPost();
  }

  // Moves a light so that its square shadow box is centred on tv, in whole texels so edges do not crawl.
  // lift = metres above the box centre that can still cast, drop = metres below it that can receive.
  function placeBox(light, half, lift, drop, bias, normalBias) {
    const sh = light.shadow, c = sh.camera, dir = U.uSunDir.value, h = Math.max(dir.y, 0.06);
    const slant = Math.min(6000, half * Math.sqrt(Math.max(0, 1 - dir.y * dir.y)) / h);   // ground at the box edge
    const D = slant + Math.min(3000, lift / h), far = D + slant + Math.min(6000, drop / h) + 50;
    // Same axes as lookAt() builds.
    az.copy(dir); ax.crossVectors(UP, az).normalize(); ay.crossVectors(az, ax);
    const texel = 2 * half / sh.mapSize.x, px = tv.dot(ax), py = tv.dot(ay);
    tv.addScaledVector(ax, Math.round(px / texel) * texel - px).addScaledVector(ay, Math.round(py / texel) * texel - py);
    light.target.position.copy(tv);
    light.position.copy(tv).addScaledVector(dir, D);
    c.left = c.bottom = -half; c.right = c.top = half; c.near = 0.5; c.far = far;
    c.updateProjectionMatrix();
    sh.normalBias = normalBias;
    sh.bias = -bias / far;
  }

  function updateShadow(S, camera) {
    if (!L.near) { dirLight.position.copy(U.uSunDir.value); dirLight.target.position.set(0, 0, 0); return; }
    const agl = Math.max(0, S.agl || 0);
    if (L.half > 14) big = big ? agl < 110 : agl < 90;
    // The plane and its shadow share one spot in the map, so the shadow on the ground works at any height.
    tv.set(S.p.x - FS.origin.x, S.p.y, S.p.z - FS.origin.z);
    if (big) placeBox(dirLight, L.half, 40, agl + 30, 0.05, L.half / L.near * 1.2);
    else { const h = Math.max(14, S.spec.B * 0.62); placeBox(dirLight, h, h + 1, agl + 100, 0.02 * h / 14, 0.015 * h / 14); }   // big planes need a bigger box

    if (!wideLight) return;
    // Trees and buildings: centred on the ground ahead of the camera, redrawn every third frame.
    const fade = 1 - Math.max(0, Math.min(1, (agl - 700) / 400)), moved = wideOX !== FS.origin.x || wideOZ !== FS.origin.z;
    wideLight.shadow.intensity = fade;
    if ((fade > 0 && ++tick % 3 === 0) || moved) {
      const e = camera ? camera.matrixWorld.elements : null;
      tv.y = S.p.y - agl;
      if (e) { const l = Math.hypot(e[8], e[10]) || 1; tv.x -= e[8] / l * 250; tv.z -= e[10] / l * 250; }
      placeBox(wideLight, 450, 60, 150, 0.3, 0.3);
      wideLight.shadow.needsUpdate = true;
      wideOX = FS.origin.x; wideOZ = FS.origin.z;
    }
  }

  function updateLanding(S) {
    if (!spot) return;
    const on = landing && !S.crashed;
    spot.intensity = on ? 260 * (0.25 + 0.75 * U.uNight.value) : 0;
    if (!on) return;
    tq.set(S.q.x, S.q.y, S.q.z, S.q.w);
    tv.set(0, -0.3, -1.8).applyQuaternion(tq);
    spot.position.set(S.p.x - FS.origin.x + tv.x, S.p.y + tv.y, S.p.z - FS.origin.z + tv.z);
    tv.set(0, -0.05, -1).applyQuaternion(tq);
    spot.target.position.copy(spot.position).addScaledVector(tv, 30);
  }

  function update(dt, cam, S, camera) {
    U.uEye.value.set(cam.x - FS.origin.x, cam.y, cam.z - FS.origin.z);
    clock = (clock + dt) % 3600;
    U.uTime.value = clock;
    U.uCamH.value = Math.max(0, cam.y);
    U.uOrigin.value.set(mod(FS.origin.x, TILE), mod(FS.origin.z, TILE));
    U.uResY.value = renderer.getDrawingBufferSize(buf).y || 1080;
    const r = FS.terrain && FS.terrain.viewRadius;
    if (r > 0) U.uViewR.value += (r - U.uViewR.value) * Math.min(1, dt * 0.7);
    updateHour(dt);
    updateClouds(dt, cam, S); updateStorms(dt, cam, S);
    if (S) { updateShadow(S, camera); updateLanding(S); }
  }

  // ---------- HDR picture (high level only) ----------
  // Scene in linear light -> glow, sun shafts -> tone mapping and sRGB, once, in the last pass.
  let post = null;
  const QUAD = `
varying vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;
  const pass = (uniforms, fragmentShader, extra) => new THREE.ShaderMaterial(Object.assign({
    uniforms, vertexShader: QUAD, fragmentShader: 'varying vec2 vUv;\n' + fragmentShader, depthTest: false, depthWrite: false,
  }, extra));

  function startPost() {
    if (!renderer.extensions.has('EXT_color_buffer_float') && !renderer.extensions.has('EXT_color_buffer_half_float')) return;
    const target = (samples, depthBuffer) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples, depthBuffer });
    const tex = () => ({ value: null }), vec2 = () => ({ value: new THREE.Vector2() });
    const quad = new THREE.Mesh(new THREE.BufferGeometry(), null), sc = new THREE.Scene();
    quad.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    quad.frustumCulled = false;
    sc.add(quad);
    post = {
      w: 0, h: 0, checked: false, sc, quad, cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1),
      main: target(L.samples, true), glow: [target(0, false), target(0, false), target(0, false), target(0, false)], rays: target(0, false),
      // Quarter size. rgb = what shines, a = how much open sky.
      pick: pass({ tSrc: tex(), uTexel: vec2(), uExposure: U.uExposure }, `
uniform sampler2D tSrc;
uniform vec2 uTexel;
uniform float uExposure;
vec4 tap(vec2 o) {
  vec4 c = textureLod(tSrc, vUv + o * uTexel, 0.0);
  return vec4(clamp(c.rgb, 0.0, 30.0), clamp(c.a, 0.0, 1.0));
}
vec4 shine(vec4 c) {
  float m = max(c.r, max(c.g, c.b));
  float w = (0.12 + smoothstep(1.2, 3.5, m * uExposure)) / (1.0 + 0.25 * m);
  return vec4(c.rgb * w, 1.0 - c.a);
}
void main() {
  gl_FragColor = 0.25 * (shine(tap(vec2(-1.0, -1.0))) + shine(tap(vec2(1.0, -1.0))) + shine(tap(vec2(-1.0, 1.0))) + shine(tap(vec2(1.0, 1.0))));
}`),
      down: pass({ tSrc: tex(), uTexel: vec2() }, `
uniform sampler2D tSrc;
uniform vec2 uTexel;
void main() {
  gl_FragColor = 0.25 * (textureLod(tSrc, vUv + vec2(-1.0, -1.0) * uTexel, 0.0) + textureLod(tSrc, vUv + vec2(1.0, -1.0) * uTexel, 0.0)
    + textureLod(tSrc, vUv + vec2(-1.0, 1.0) * uTexel, 0.0) + textureLod(tSrc, vUv + vec2(1.0, 1.0) * uTexel, 0.0));
}`),
      up: pass({ tSrc: tex(), uTexel: vec2() }, `
uniform sampler2D tSrc;
uniform vec2 uTexel;
void main() {
  vec3 c = textureLod(tSrc, vUv, 0.0).rgb * 2.0;
  c += textureLod(tSrc, vUv + vec2(-1.0, -1.0) * uTexel, 0.0).rgb + textureLod(tSrc, vUv + vec2(1.0, -1.0) * uTexel, 0.0).rgb;
  c += textureLod(tSrc, vUv + vec2(-1.0, 1.0) * uTexel, 0.0).rgb + textureLod(tSrc, vUv + vec2(1.0, 1.0) * uTexel, 0.0).rgb;
  gl_FragColor = vec4(c / 6.0, 1.0);
}`, { transparent: true, blending: THREE.AdditiveBlending }),
      // God rays: walks from each pixel all the way to the sun and counts open sky on the way (beyond the edge it goes on as at the edge). What stands before the sun (clouds, hills,
      // trees, planes) throws long dark streaks between them
      shaft: pass({ tSrc: tex(), uSunUv: vec2(), uAspect: { value: 1 }, uOut: { value: 0 } }, `
uniform sampler2D tSrc;
uniform vec2 uSunUv;
uniform float uAspect, uOut;      // uOut: 0 sun in the picture, 1 far outside it
void main() {
  vec2 to = uSunUv - vUv;
  to *= mix(1.0, min(1.0, 0.8 / max(length(to * vec2(uAspect, 1.0)), 0.001)), uOut);      // outside: only as far as the clouds and hills in the picture
  vec2 stp = to / 36.0;
  vec2 p = vUv + stp * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float sum = 0.0, all = 0.0, fade = 1.0;
  for (int i = 0; i < 36; i++) {
    vec2 r = (p - uSunUv) * vec2(uAspect, 1.0);
    vec2 inside = step(vec2(0.0), p) * step(p, vec2(1.0));
    float w = mix(exp(-dot(r, r) * 14.0) + 0.05, 1.0, uOut);
    sum += mix(0.6, textureLod(tSrc, clamp(p, 0.002, 0.998), 0.0).a, max(inside.x * inside.y, uOut)) * w; all += w;
    p += stp;
  }
  vec2 far = (vUv - uSunUv) * vec2(uAspect, 1.0);
  float open = sum / all, d = length(far);
  float e = length((vUv - clamp(uSunUv, 0.0, 1.0)) * vec2(uAspect, 1.0));       // from the edge where the light comes in
  vec2 side = vec2(0.62 * smoothstep(0.15, 1.0, open), 0.75 * (1.0 - open)) * exp(-e * 0.95);
  gl_FragColor = vec4(mix(vec2(open * open * open * (0.42 * exp(-d * 1.7) + 0.4 * exp(-d * d * 16.0)), (1.0 - open) * exp(-d * 1.2)), side, uOut), 0.0, 1.0);       // r: light, g: shade in the streaks
}`),
      last: pass({ tSrc: tex(), tGlow: tex(), tRays: tex(), uTexel: vec2(), uRayCol: { value: new V3() }, uShade: { value: 0 }, uTherm: { value: 0 }, uHeatN: { value: 0 }, uHeatT: { value: 0 }, uHeatA: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) }, uHeatB: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) } }, `
uniform sampler2D tSrc, tGlow, tRays;
uniform vec2 uTexel;
uniform vec3 uRayCol;
uniform float uShade, uHeatT, uTherm;
uniform int uHeatN;
uniform vec4 uHeatA[6], uHeatB[6];      // A: from, to (height of the picture = 1); B: radius there and there, strength
float hH(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float hN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hH(i), hH(i + vec2(1, 0)), f.x), mix(hH(i + vec2(0, 1)), hH(i + vec2(1, 1)), f.x), f.y); }
// Hot air bends the light: behind every exhaust the picture shimmers, streaming away with the gas
vec2 shimmer(vec2 uv) {
  vec2 sum = vec2(0.0); float asp = uTexel.y / uTexel.x; vec2 p = vec2(uv.x * asp, uv.y);
  for (int i = 0; i < 6; i++) {
    if (i >= uHeatN) break;
    vec2 a = uHeatA[i].xy, d = uHeatA[i].zw - a; float l = max(length(d), 0.0001); vec2 e = d / l, q = p - a; float along = dot(q, e), t = clamp(along / l, 0.0, 1.0), r = mix(uHeatB[i].x, uHeatB[i].y, t), side = dot(q, vec2(-e.y, e.x)), out1 = max(0.0, max(-along, along - l));
    float k = exp(-(side * side + out1 * out1 * 2.0) / (r * r) * 1.1) * (1.0 - 0.75 * t) * uHeatB[i].z; if (k < 0.01) continue;
    vec2 g = vec2(along / r * 1.5 - uHeatT * 6.0, side / r * 2.0);
    sum += (vec2(hN(g), hN(g + 17.3)) - 0.5 + 0.5 * (vec2(hN(g * 2.3 + 5.1), hN(g * 2.3 + 41.7)) - 0.5)) * k * min(r * 0.42, 0.016);
  }
  return vec2(sum.x / asp, sum.y);
}
void main() {
  vec2 hu = uHeatN > 0 ? vUv + shimmer(vUv) : vUv;
  vec3 c = max(textureLod(tSrc, hu, 0.0).rgb, vec3(0.0));
  // Crisper edges: a little of the difference to the neighbours, never more than a quarter of their brightness.
  vec3 near = 0.25 * (max(textureLod(tSrc, hu + vec2(uTexel.x, 0.0), 0.0).rgb, vec3(0.0)) + max(textureLod(tSrc, hu - vec2(uTexel.x, 0.0), 0.0).rgb, vec3(0.0))
    + max(textureLod(tSrc, hu + vec2(0.0, uTexel.y), 0.0).rgb, vec3(0.0)) + max(textureLod(tSrc, hu - vec2(0.0, uTexel.y), 0.0).rgb, vec3(0.0)));
  c = max(c + 0.45 * clamp(c - near, -0.25 * near, 0.25 * near), vec3(0.0));
  c += textureLod(tGlow, vUv, 0.0).rgb * 0.07;
  vec2 ray = 0.25 * (textureLod(tRays, vUv + vec2(-1.5, -1.5) * uTexel, 0.0).rg + textureLod(tRays, vUv + vec2(1.5, -1.5) * uTexel, 0.0).rg
    + textureLod(tRays, vUv + vec2(-1.5, 1.5) * uTexel, 0.0).rg + textureLod(tRays, vUv + vec2(1.5, 1.5) * uTexel, 0.0).rg);
  c = c * (1.0 - uShade * ray.y) + uRayCol * ray.x;
  vec2 q = vUv - 0.5;
  c *= 1.0 - 0.22 * dot(q, q);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  float grey = dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  if (uTherm > 0.5) {                           // heat picture: cold sky dark, land in greys, everything that burns white
    float cold = 1.0 - clamp(textureLod(tSrc, hu, 0.0).a, 0.0, 1.0), warm = smoothstep(0.9, 3.0, max(c.r - c.b * 0.5, 0.0)), t = mix(0.06 + 0.85 * grey, 0.05 + 0.16 * grey, cold);
    t = clamp((t - 0.05) * 1.25, 0.0, 1.0) + warm; gl_FragColor.rgb = min(vec3(0.92, 0.5, 1.25) * t + vec3(0.2, 0.55, 0.0) * smoothstep(0.75, 1.3, t), vec3(1.0)); return;
  }
  vec3 graded = clamp(mix(vec3(grey), gl_FragColor.rgb, 1.15), 0.0, 1.0);
  graded = mix(graded, graded * graded * (3.0 - 2.0 * graded), 0.2);          // a bit more contrast
  graded += vec3(0.022, 0.006, -0.022) * (grey - 0.42);                       // warm lights, cool shadows
  gl_FragColor.rgb = clamp(graded, 0.0, 1.0);
  gl_FragColor.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
}`),
    };
    sizePost();
    U.uPost.value = 1;
  }

  function sizePost() {
    renderer.getDrawingBufferSize(buf);
    const w = Math.max(16, buf.x), h = Math.max(16, buf.y);
    if (w === post.w && h === post.h) return;
    post.w = w; post.h = h;
    post.main.setSize(w, h);
    post.glow.forEach((t, i) => t.setSize(Math.max(1, w >> (i + 2)), Math.max(1, h >> (i + 2))));
    post.rays.setSize(Math.max(1, w >> 2), Math.max(1, h >> 2));
  }

  function runPass(mat, src, out) {
    const u = mat.uniforms;
    u.tSrc.value = src.texture;
    if (u.uTexel) u.uTexel.value.set(1 / src.width, 1 / src.height);
    post.quad.material = mat;
    renderer.setRenderTarget(out);
    renderer.render(post.sc, post.cam);
  }

  // ---------- mirror: land, trees, buildings, ships and planes seen from under the water, drawn small, every second picture, only with water ahead ----------
  let mir = null, mirT = 0, mirSee = 0;
  function waterAhead(cam) {
    const w = FS.world; if (!w || cam.position.y > 900) return false; const e = cam.matrixWorld.elements, h = Math.atan2(-e[8], e[10]); let n = 0;
    for (const a of [-0.5, -0.17, 0.17, 0.5]) for (const d of [120, 350, 900, 2000]) if (w.H(cam.position.x + FS.origin.x + Math.sin(h + a) * d, cam.position.z + FS.origin.z - Math.cos(h + a) * d) < 0) n++;
    return n > 0;
  }
  function mirrorPass(sc, cam) {
    if (!FS.mirror || !post || U.uInCloud.value > 0.5) { U.uMirrorOn.value = 0; return; }
    if (mirT++ % 20 === 0) mirSee = waterAhead(cam) ? 1 : 0;
    U.uMirrorOn.value += (mirSee * Math.min(1, Math.max(0, (900 - cam.position.y) / 300)) - U.uMirrorOn.value) * 0.12; if (!mirSee && U.uMirrorOn.value < 0.02) { U.uMirrorOn.value = 0; return; }
    if (mirT % 2 && mir && mir.done) return;
    const W = Math.max(64, Math.round(post.w * 0.4)), H = Math.max(36, Math.round(post.h * 0.4));
    if (!mir) mir = { t: new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, depthBuffer: true }), c: new THREE.PerspectiveCamera(), p: new THREE.Vector4(), q: new THREE.Vector4(), a: new V3(), b: new V3() };
    if (mir.t.width !== W || mir.t.height !== H) mir.t.setSize(W, H);
    const c = mir.c, E = cam.matrixWorld.elements; c.fov = cam.fov; c.aspect = cam.aspect; c.near = cam.near; c.far = Math.min(cam.far, 9000); c.updateProjectionMatrix();
    c.position.set(cam.position.x, -cam.position.y, cam.position.z); c.up.set(E[4], -E[5], E[6]).negate(); mir.a.set(-E[8], E[9], -E[10]); mir.b.copy(c.position).add(mir.a); c.up.negate(); c.lookAt(mir.b); c.updateMatrixWorld(); c.matrixWorldInverse.copy(c.matrixWorld).invert();
    // the picture comes out mirrored left to right: the water looks it up with the same matrix, so that does not matter
    U.uMirrorM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    // near plane = just above the water (Lengyel), so nothing below it is drawn
    const n = mir.a.set(0, 1, 0).transformDirection(c.matrixWorldInverse), at = mir.b.set(c.position.x, 0.15, c.position.z).applyMatrix4(c.matrixWorldInverse), P = c.projectionMatrix.elements, pl = mir.p.set(n.x, n.y, n.z, -at.dot(n)), q = mir.q;
    q.set((Math.sign(pl.x) + P[8]) / P[0], (Math.sign(pl.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]); pl.multiplyScalar(2 / pl.dot(q)); P[2] = pl.x; P[6] = pl.y; P[10] = pl.z + 1; P[14] = pl.w; c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    const sh = renderer.shadowMap.autoUpdate, on = U.uMirrorOn.value, high = U.uCamH.value; renderer.shadowMap.autoUpdate = false; U.uMirrorOn.value = 0; U.uMirror.value = null; renderer.setRenderTarget(mir.t); renderer.render(sc, c); renderer.setRenderTarget(null);
    renderer.shadowMap.autoUpdate = sh; U.uMirrorOn.value = on; U.uCamH.value = high; U.uMirror.value = mir.t.texture; mir.done = true;
  }

  function drawPost(sc, camera) {
    const p = post, G = p.glow, auto = renderer.autoClear, onError = renderer.debug.onShaderError;
    sizePost(); if (p.checked) mirrorPass(sc, camera);
    renderer.setRenderTarget(p.main);
    if (!p.checked) {
      const gl = renderer.getContext();
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('HDR target not supported');
    }
    renderer.render(sc, camera);

    // Where is the sun on the screen?
    const e = camera.projectionMatrix.elements;
    tv.copy(U.uGlowDir.value).transformDirection(camera.matrixWorldInverse);
    // With the sun beside or above you the light comes in from that edge of the picture; only with the sun right behind you it fades away
    let ray = 0;
    const kind = FS.rays === undefined ? 2 : FS.rays;                 // 2 from the side too, 1 only with the sun in or near the picture, 0 none
    if (kind && tv.z < (kind > 1 ? 0.93 : -0.05)) {
      const side = tv.z < -0.3 ? 1 : 0.954 / Math.max(0.001, Math.hypot(tv.x, tv.y)), z = Math.max(0.3, -tv.z), x = 0.5 + 0.5 * tv.x * side * e[0] / z, y = 0.5 + 0.5 * tv.y * side * e[5] / z;
      const out = Math.max(0, Math.abs(x - 0.5) - 0.5, Math.abs(y - 0.5) - 0.5);
      p.shaft.uniforms.uSunUv.value.set(x, y);
      p.shaft.uniforms.uAspect.value = p.w / p.h;
      const off = kind > 1 ? Math.min(1, out / 0.5) : 0; p.shaft.uniforms.uOut.value = off;
      ray = (kind > 1 ? (1 - 0.25 * off) * Math.min(1, (0.93 - tv.z) / 0.4) : Math.max(0, 1 - out / 0.55)) * Math.max(0, Math.min(1, (sky.elevation + 1) / 4)) * (1 - U.uInCloud.value) * (1 - gloom);
    }
    p.last.uniforms.uShade.value = 0.62 * ray; p.last.uniforms.uRayCol.value.copy(U.uSunCol.value).multiplyScalar(ray * (0.24 + 0.22 * Math.max(0, Math.min(1, (28 - sky.elevation) / 24))));          // strongest while the sun is low

    // Hot air behind the exhausts, as strips on the screen. From in front the plane itself hides it
    const L = p.last.uniforms, once = new Set(), hot = heat.filter(h => !once.has(h.m) && once.add(h.m) && h.m.parent && h.m.parent.visible !== false); let hn = 0; L.uHeatT.value = performance.now() / 1000 % 600;
    for (const h of hot) { tv.setFromMatrixPosition(h.m.matrixWorld); h.d = tv.distanceTo(camera.position); } hot.sort((a, b) => a.d - b.d);
    for (const h of hot) {
      if (hn > 5 || h.d > 1500) break; const M = h.m.matrixWorld.elements, x = M[12], y = M[13], z = M[14], s = Math.hypot(M[8], M[9], M[10]) || 1, dx = M[8] / s, dy = M[9] / s, dz = M[10] / s;
      const front = ((x - camera.position.x) * dx + (y - camera.position.y) * dy + (z - camera.position.z) * dz) / Math.max(h.d, 1), k = h.k * Math.max(0, Math.min(1, (0.75 - front) / 0.4)); if (k < 0.02) continue;
      const spot = (q, v) => { tv.set(x + dx * q, y + dy * q, z + dz * q).applyMatrix4(camera.matrixWorldInverse); if (tv.z > -0.6) return 0; v[0] = (0.5 - 0.5 * tv.x * e[0] / tv.z) * e[5] / e[0]; v[1] = 0.5 - 0.5 * tv.y * e[5] / tv.z; return 0.5 * e[5] / -tv.z; }, A = [0, 0], B = [0, 0], ka = spot(h.r * 0.8, A);
      let far = h.len, kb = spot(far, B); while (!kb && far > h.r * 1.5) { far *= 0.6; kb = spot(far, B); } if (!ka || !kb || ka * h.r < 0.0015) continue;
      L.uHeatA.value[hn].set(A[0], A[1], B[0], B[1]); L.uHeatB.value[hn].set(Math.min(0.5, h.r * 1.5 * ka), Math.min(0.5, h.r * 3 * kb), k, 0); hn++;
    }
    L.uHeatN.value = hn;
    let bad = false;
    try {
      if (!p.checked) renderer.debug.onShaderError = () => { bad = true; };
      runPass(p.pick, p.main, G[0]);
      if (ray > 0.001 || !p.checked) runPass(p.shaft, G[0], p.rays);
      for (let i = 1; i < 4; i++) runPass(p.down, G[i - 1], G[i]);
      renderer.autoClear = false;
      for (let i = 3; i > 0; i--) runPass(p.up, G[i], G[i - 1]);
      renderer.autoClear = auto;
      p.last.uniforms.tGlow.value = G[0].texture;
      p.last.uniforms.tRays.value = p.rays.texture;
      runPass(p.last, p.main, null);
    } finally {
      renderer.autoClear = auto;
      renderer.debug.onShaderError = onError;
    }
    if (bad) throw new Error('a post shader did not compile');
    p.checked = true;
  }

  function stopPost(why) {
    console.warn('sky.js: drawing without the HDR step.', why);
    const p = post;
    post = null;
    U.uPost.value = 0;
    renderer.setRenderTarget(null);
    for (const t of [p.main, p.rays, ...p.glow]) t.dispose();
  }

  const heat = [];                                             // filled anew for every picture by craft.js
  function render(rn, sc, camera) {
    try { renderAll(rn, sc, camera); } finally { heat.length = 0; }
  }
  function renderAll(rn, sc, camera) {
    if (post) {
      try { drawPost(sc, camera); return; } catch (err) { stopPost(err); }
    }
    rn.setRenderTarget(null);
    rn.render(sc, camera);
  }

  // A second, small picture on top of the finished one, seen by camera c, at x, y (from the lower left) with size w, h in page pixels.
  // With the HDR step it is drawn into a target of its own, and only when fresh is set; otherwise straight onto the screen
  let inset = null;
  let kept = null; const at0 = new THREE.Vector2();
  function small(rn, sc, c, x, y, w, h, fresh) {
    { const k = rn.getPixelRatio(); x = Math.round(x * k) / k; y = Math.round(y * k) / k; w = Math.floor(w * k + 0.01) / k; h = Math.floor(h * k + 0.01) / k; }          // whole pixels, or every repeat is a little blurred
    const auto = rn.autoClear, sh = rn.shadowMap.autoUpdate, high = U.uCamH.value, look = () => { rn.shadowMap.autoUpdate = false; U.uCamH.value = Math.max(0, c.position.y); rn.render(sc, c); rn.shadowMap.autoUpdate = sh; U.uCamH.value = high; };
    if (post) {
      const k = rn.getPixelRatio(), W = Math.max(16, Math.round(w * k)), H = Math.max(16, Math.round(h * k));
      if (!inset) {
        inset = { t: new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, depthBuffer: true }), sc: new THREE.Scene() };
        inset.sc.add(new THREE.Mesh(post.quad.geometry, pass({ tSrc: { value: inset.t.texture } }, 'uniform sampler2D tSrc;\nvoid main() {\n  gl_FragColor = vec4(texture2D(tSrc, vUv).rgb, 1.0);\n  #include <tonemapping_fragment>\n  #include <colorspace_fragment>\n}'))); inset.sc.children[0].frustumCulled = false;
      }
      if (inset.t.width !== W || inset.t.height !== H) { inset.t.setSize(W, H); fresh = true; }
      if (fresh) { rn.setRenderTarget(inset.t); look(); rn.setRenderTarget(null); }
    }
    rn.autoClear = false; rn.setScissorTest(true); rn.setScissor(x, y, w, h); rn.setViewport(x, y, w, h);
    if (post) rn.render(inset.sc, post.cam);
    else {                                                     // no effects: the finished picture is copied, and shown again until the next fresh one
      const k = rn.getPixelRatio(), W = Math.max(8, Math.round(w * k)), H = Math.max(8, Math.round(h * k));
      if (!kept) { const m = new THREE.ShaderMaterial({ uniforms: { t: { value: null } }, depthTest: false, depthWrite: false, toneMapped: false, vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'uniform sampler2D t; varying vec2 v; void main() { gl_FragColor = vec4(texture2D(t, v).rgb, 1.0); }' }), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); q.frustumCulled = false; kept = { sc: new THREE.Scene(), m, t: null }; kept.sc.add(q); }
      if (!kept.t || kept.t.image.width !== W || kept.t.image.height !== H) { if (kept.t) kept.t.dispose(); kept.t = new THREE.FramebufferTexture(W, H); kept.t.generateMipmaps = false; kept.t.minFilter = kept.t.magFilter = THREE.NearestFilter; kept.t.colorSpace = THREE.NoColorSpace; kept.m.uniforms.t.value = kept.t; fresh = true; }
      if (fresh) { rn.clear(true, true, false); look(); rn.copyFramebufferToTexture(kept.t, at0.set(Math.round(x * k), Math.round(y * k))); } else rn.render(kept.sc, c);
    }
    rn.setScissorTest(false); rn.getSize(buf); rn.setViewport(0, 0, buf.x, buf.y); rn.autoClear = auto;
  }

  // Like renderer.compileAsync, but for the target that render() really draws to.
  function compile(rn, sc, camera) {
    const jobs = [], one = new THREE.BufferGeometry(), extra = mats => { const s = new THREE.Scene(); for (const m of mats) s.add(new THREE.Mesh(post ? post.quad.geometry : one, m)); return s; };
    try {
      if (post) rn.setRenderTarget(post.main);
      jobs.push(rn.compileAsync(sc, camera));
      if (post && !post.checked) {                             // the steps after the picture, and what throws shadows with its own shader
        const depth = new Set(); sc.traverse(o => { if (o.customDepthMaterial) depth.add(o.customDepthMaterial); });
        rn.setRenderTarget(post.glow[0]); jobs.push(rn.compileAsync(extra([post.pick, post.shaft, post.down, post.up, ...depth]), post.cam)); rn.setRenderTarget(null); jobs.push(rn.compileAsync(extra([post.last]), post.cam));
      }
    } finally { rn.setRenderTarget(null); }
    return Promise.all(jobs);
  }

  // ---------- airport lights ----------
  const T_EDGE = 0, T_PAPI = 1, T_FLASH = 2, T_BEACON = 3, T_APP = 4;
  let lightMat = null;
  function airportLightMaterial() {
    if (lightMat) return lightMat;
    lightMat = new THREE.ShaderMaterial({
      uniforms: pick(HAZE_UNIFORMS.concat('uResY', 'uPost', 'uExposure')), transparent: true, premultipliedAlpha: true, depthWrite: false, toneMapped: false,
      vertexShader: GLSL_HAZE + `
uniform float uResY;
attribute vec3 aCol;
attribute vec4 aP;   // type, value, facing along local z (-1, 0, 1), glow radius in metres
varying vec3 vCol;
varying float vA;
void main() {
  vec3 rel = (modelMatrix * vec4(position, 1.0)).xyz - cameraPosition;
  float d = max(length(rel), 1.0);
  float on = 1.0;
  float vis = mix(0.2, 1.0, uNight);
  vCol = aCol;
  if (abs(aP.z) > 0.5) {
    vec3 fw = normalize((modelMatrix * vec4(0.0, 0.0, aP.z, 0.0)).xyz);
    on = smoothstep(0.05, 0.3, dot(fw, -rel / d));
  }
  if (aP.x > 3.5) {
    vis = mix(0.55, 1.0, uNight);
  } else if (aP.x > 2.5) {
    float t = fract(uTime * 0.2) * 2.0;
    float q = fract(t);
    on = smoothstep(0.0, 0.06, q) * (1.0 - smoothstep(0.08, 0.2, q));
    vCol = mix(vec3(1.0, 1.0, 0.95), vec3(0.2, 1.0, 0.45), step(1.0, t));
    vis = mix(0.35, 1.0, uNight);
  } else if (aP.x > 1.5) {
    on *= 1.0 - smoothstep(0.02, 0.1, fract(uTime * 0.8 - aP.y));
    vis = mix(0.6, 1.0, uNight);
  } else if (aP.x > 0.5) {
    float a = degrees(atan(-rel.y, length(rel.xz)));
    vCol = mix(vec3(1.0, 0.06, 0.03), vec3(1.0, 1.0, 0.96), smoothstep(aP.y - 0.04, aP.y + 0.04, a));
    vis = 1.0;
  }
  float small = 2.6 * uResY / 1080.0;
  float px = aP.w * projectionMatrix[1][1] * uResY / d;
  float dim = px < small ? pow(px / small, 0.33) : 1.0;
  vA = on * vis * dim * exp(-fsTau(rel) * 0.6);
  gl_PointSize = clamp(px, small, small * 8.0);
  vec3 mv = mat3(viewMatrix) * rel * (1.0 - 0.004 * smoothstep(100.0, 2000.0, d));
  gl_Position = projectionMatrix * vec4(mv, 1.0);
  if (vA < 0.01) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
}`,
      fragmentShader: `
uniform float uPost, uExposure;
varying vec3 vCol;
varying float vA;
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  float r = dot(q, q);
  if (r > 1.0) discard;
  float core = 1.0 - smoothstep(0.1, 0.4, r);
  float a = vA * max(core, 0.45 * (1.0 - r) * (1.0 - r));
  vec3 c = mix(vCol, vec3(1.0), core * 0.2);
  // These colours are meant for the screen; the HDR path needs them linear.
  if (uPost > 0.5) c = pow(c, vec3(2.2)) * (1.2 / uExposure);
  gl_FragColor = vec4(c * a, a * 0.9);
}`,
    });
    return lightMat;
  }

  // Local axes of the airport: -Z = along the runway (u), +X = right (v).
  function makeAirportLights(a, layout, world) {
    const pos = [], col = [], par = [], g = {};
    const W = [1, 0.93, 0.78], G = [0.15, 1, 0.4], R = [1, 0.1, 0.06], B = [0.25, 0.4, 1];
    const add = (u, v, y, c, type, value, face, size) => { pos.push(v, y, -u); col.push(c[0], c[1], c[2]); par.push(type, value, face, size); };
    const L2 = a.L / 2, W2 = a.W / 2, h = a.hdg * Math.PI / 180, sh = Math.sin(h), ch = Math.cos(h);
    const ground = (u, v) => {
      if (!world) return 0;
      world.ground(a.x + sh * u + ch * v, a.z - ch * u + sh * v, g);
      return Number.isFinite(g.h) ? g.h - a.y : 0;
    };
    if (a.lit) {
      const n = Math.max(2, Math.round(a.L / 60));
      for (let i = 0; i <= n; i++) {
        const u = -L2 + a.L * i / n;
        add(u, -(W2 + 1.5), 0.4, W, T_EDGE, 0, 0, 0.5);
        add(u, W2 + 1.5, 0.4, W, T_EDGE, 0, 0, 0.5);
      }
      for (const e of [-1, 1]) {          // e = -1: end A
        const face = -e, m = Math.max(3, Math.round(a.W / 5));
        for (let i = 0; i <= m; i++) {
          const v = -W2 + a.W * i / m;
          add(e * (L2 + 2), v, 0.35, G, T_EDGE, 0, face, 0.5);
          add(e * (L2 + 1), v, 0.35, R, T_EDGE, 0, -face, 0.5);
        }
        // Without the world only the flat pad is safe to put lights on.
        const rows = a.cls >= 2 ? (world ? 7 : 1) : a.cls === 1 && a.paved ? 1 : 0;
        for (let k = 1; k <= rows; k++) {
          const u = e * (L2 + 60 * k);
          for (let i = -2; i <= 2; i++) add(u, i * 1.5, ground(u, 0) + 1, W, T_APP, 0, face, 0.55);
          if (rows > 1) add(u, 0, ground(u, 0) + 1.5, [1, 1, 1], T_FLASH, (rows - k) * 0.06, face, 1.1);
          if (k === 5) for (const s of [-1, 1]) for (let i = 2; i <= 4; i++) add(u, s * i * 3, ground(u, 0) + 1, W, T_APP, 0, face, 0.55);
        }
      }
      if (layout && layout.rects) for (const r of layout.rects) if (r.kind === 'taxi') {
        const u0 = Math.min(r.u0, r.u1), u1 = Math.max(r.u0, r.u1), v0 = Math.min(r.v0, r.v1), v1 = Math.max(r.v0, r.v1);
        const along = u1 - u0 > v1 - v0, len = along ? u1 - u0 : v1 - v0, c = Math.max(1, Math.round(len / 45));
        for (let i = 0; i <= c; i++) {
          const s = len * i / c;
          for (const side of [0, 1]) {
            const u = along ? u0 + s : side ? u1 + 1 : u0 - 1, v = along ? (side ? v1 + 1 : v0 - 1) : v0 + s;
            if (Math.abs(v) > W2 + 5) add(u, v, 0.3, B, T_EDGE, 0, 0, 0.3);
          }
        }
      }
      const tower = layout && layout.boxes && (layout.boxes.find(b => b.kind === 'tower') || layout.boxes[0]);
      if (tower) add(tower.u, tower.v, tower.h + 2, W, T_BEACON, 0, 0, 2.2);
    }
    const LIMITS = [3.5, 3.17, 2.83, 2.5];   // from the runway outwards
    if (layout && layout.papi) for (const p of layout.papi) {
      const s = Math.sign(p.v) || -1, face = p.end === 'B' ? -1 : 1;
      for (let i = 0; i < 4; i++) add(p.u, p.v + s * i * 5, 0.6, W, T_PAPI, LIMITS[i], face, 0.9);
    }
    if (!pos.length) return new THREE.Group();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('aCol', new THREE.Float32BufferAttribute(col, 3));
    geo.setAttribute('aP', new THREE.Float32BufferAttribute(par, 4));
    const pts = new THREE.Points(geo, airportLightMaterial());
    pts.renderOrder = 4;       // under the clouds
    return pts;
  }

  const sky = {
    canopy, get wet() { return wet; }, get cloud() { return inCloud; }, swell, GLSL_SWELL, U, PIT, BURN, GLSL_HAZE, HAZE_UNIFORMS, patchLit, depthLit, create, update, render, heat, small,
    // heat picture on or off; false when this quality has no last step that could do it
    thermal(on) { if (post) post.last.uniforms.uTherm.value = on ? 1 : 0; return !!post; }, compile, setHour, makeTerrainMaterial, makeBlockMaterial, makeAirportLights,
    setLanding(on) { landing = !!on; },
    hour: 16.5, night: 0, elevation: 0, env: null,
  };
  sky.storm = setStorm; FS.sky = sky;
})();
