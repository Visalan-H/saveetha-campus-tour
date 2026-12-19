import * as THREE from 'three';

// 0 by day, 1 at full night. Shaders read it as a uniform and lit materials
// listed in nightGlow scale their emissive intensity by it.
export const NIGHT = { value: 0 };
export const nightGlow = [];

export function glowAtNight(mat, intensity) {
  nightGlow.push({ mat, intensity });
  mat.emissiveIntensity = 0;
  return mat;
}

// Some finishes carry a small constant emissive as stand-in bounce light.
// It reads as a glow after dark, so those fade as night falls.
const bounce = [];
export function findBounceGlow(root) {
  const lit = new Set(nightGlow.map((g) => g.mat));
  const seen = new Set();
  root.traverse((o) => {
    for (const m of [].concat(o.material || [])) {
      if (!m?.emissive || m.emissiveMap || seen.has(m) || lit.has(m)) continue;
      seen.add(m);
      if (m.emissive.getHex() !== 0) bounce.push({ mat: m, intensity: m.emissiveIntensity });
    }
  });
}

export function setNight(level) {
  NIGHT.value = level;
  for (const { mat, intensity } of nightGlow) mat.emissiveIntensity = intensity * level;
  for (const { mat, intensity } of bounce) mat.emissiveIntensity = intensity * (1 - 0.85 * level);
}

export function groundShade(mat, { reach = 2.6, floor = 0.6 } = {}) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    sh.vertexShader = 'varying float vGroundY;\n' + sh.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      #ifdef USE_INSTANCING
        vGroundY = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).y;
      #else
        vGroundY = (modelMatrix * vec4(transformed, 1.0)).y;
      #endif`,
    );
    sh.fragmentShader = 'varying float vGroundY;\n' + sh.fragmentShader.replace(
      'vec4 diffuseColor = vec4( diffuse, opacity );',
      `vec4 diffuseColor = vec4( diffuse, opacity );
      diffuseColor.rgb *= mix(${floor.toFixed(3)}, 1.0, smoothstep(0.0, ${reach.toFixed(3)}, vGroundY));`,
    );
  };
  mat.customProgramCacheKey = () => `ground${reach}${floor}`;
  return mat;
}

// Painted windows get depth. For every glass texel the shader traces the view
// ray into a 4.2 m deep room behind that pane and shades whichever surface it
// meets: back wall, side wall, floor or ceiling. Rooms shift with the camera
// like real ones, and the pane itself turns smooth so it reflects the sky.
// One room per window cell; the facade texture packs cols x rows cells per tile.
function roomWindows(mat, { cols, rows }) {
  const prev = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, r) => {
    prev?.(sh, r);
    sh.uniforms.uCells = { value: new THREE.Vector2(cols, rows) };
    sh.uniforms.uNight = NIGHT;
    sh.fragmentShader = 'uniform vec2 uCells;\nuniform float uNight;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      {
        float glass = smoothstep(.55, .7, texelMetalness.b) * (1. - smoothstep(.1, .25, texelRoughness.g));
        vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
        vec2 s0 = dFdx(vMapUv), s1 = dFdy(vMapUv);
        float det = s0.x * s1.y - s1.x * s0.y;
        if (glass > 0. && abs(det) > 1e-10) {
          // Metres per unit of texture u and v, from screen derivatives.
          vec3 dPdu = (q0 * s1.y - q1 * s0.y) / det;
          vec3 dPdv = (q1 * s0.x - q0 * s1.x) / det;
          vec3 rd = normalize(-vViewPosition);
          vec3 wall = normalize(vNormal) * faceDirection;
          vec3 dir = vec3(
            dot(rd, dPdu) / dot(dPdu, dPdu) * uCells.x,
            dot(rd, dPdv) / dot(dPdv, dPdv) * uCells.y,
            max(dot(rd, -wall), 1e-3) / 4.2);
          vec2 cell = fract(vMapUv) * uCells;
          vec3 o = vec3(fract(cell), 0.);
          vec3 ts = (step(0., dir) - o) / dir;
          float t = min(min(ts.x, ts.y), ts.z);
          vec3 h = o + dir * t;
          vec2 id = floor(cell) + floor(vMapUv) * uCells;
          float rnd = fract(sin(dot(id, vec2(12.9898, 78.233))) * 43758.5453);
          vec3 paint = mix(vec3(.86, .83, .76), vec3(.72, .78, .82), step(.5, rnd));
          vec3 tone;
          if (t == ts.z) tone = paint * (.78 + .22 * h.y) * (h.y < .3 ? .45 + .3 * rnd : 1.);
          else if (t == ts.x) tone = paint * .55;
          else if (dir.y < 0.) tone = vec3(.36, .31, .26) * (.7 + .3 * rnd);
          else tone = vec3(.9) * (1. + .9 * step(abs(h.x - .5), .14) * step(abs(h.z - .5), .2) * uNight);
          tone *= 1. - .5 * h.z;
          // Daylight leaves rooms dim behind the glass; after dark only the
          // lit ones glow. A furniture band runs along each back wall.
          vec3 inside = tone * ((1. - uNight) * vec3(.075, .072, .066) + totalEmissiveRadiance * .4);
          totalEmissiveRadiance = mix(totalEmissiveRadiance, inside, glass);
          // Tinted, coated glazing: little diffuse, a strong sky reflection.
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.16, .19, .21), glass);
          roughnessFactor = mix(roughnessFactor, .04, glass);
          metalnessFactor = mix(metalnessFactor, .85, glass);
        }
      }`);
  };
  mat.customProgramCacheKey = () => 'rooms' + prevKey;
  return mat;
}

export function facadeMaterial(t, { envMapIntensity = 1, color = '#ffffff' } = {}) {
  const mat = groundShade(
    new THREE.MeshStandardMaterial({
      map: t.map,
      roughnessMap: t.rm,
      metalnessMap: t.rm,
      roughness: 1,
      // The packed map distinguishes glazing and frames from plaster, but
      // neither is bare metal. Keep the variation without metallic facades.
      metalness: 0.25,
      color,
      envMapIntensity,
      emissiveMap: t.em ?? null,
      emissive: t.em ? '#ffffff' : '#000000',
    }),
  );
  if (t.layout) roomWindows(mat, t.layout);
  return t.em ? glowAtNight(mat, 2.4) : mat;
}

export function concreteMaterial(tex, color, { roughness = 0.9, paint = false, bumpScale = paint ? 0.055 : 0.13 } = {}) {
  const t = paint ? tex.paint : tex.concrete;
  return groundShade(
    new THREE.MeshStandardMaterial({
      map: t.map,
      bumpMap: t.bump,
      bumpScale,
      color,
      roughness,
      metalness: 0,
    }),
  );
}

export function mesh(geo, mat, { cast = true, receive = true, name } = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = cast;
  m.receiveShadow = receive;
  if (name) m.name = name;
  return m;
}

// Paint, plastic, stone and cladding are dielectrics. A part-metal value on
// them tints reflections with the base colour and reads as a plastic sheen
// under the sky probe. True metals and the glass stand-ins keep their values,
// and so do materials that drive metalness from a map.
export function settleFinishes(root) {
  const seen = new Set();
  root.traverse((o) => {
    const list = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of list) {
      if (!m || seen.has(m) || !m.isMeshStandardMaterial || m.isMeshPhysicalMaterial) continue;
      seen.add(m);
      if (m.metalnessMap || m.transparent) continue;
      if (m.metalness > 0 && m.metalness < 0.5) {
        m.metalness = 0;
        m.roughness = Math.max(m.roughness, 0.42);
        m.needsUpdate = true;
      }
    }
  });
  return seen.size;
}
