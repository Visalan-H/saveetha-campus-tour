import * as THREE from 'three';
import { facadeWindows } from './window-depth.js';

// 0 by day, 1 at full night. Shaders read it as a uniform and lit materials
// listed in nightGlow scale their emissive intensity by it.
export const NIGHT = { value: 0 };
export const nightGlow = [];

export function glowAtNight(mat, intensity, day = 0) {
  nightGlow.push({ mat, intensity, day });
  mat.emissiveIntensity = day;
  return mat;
}

// Finishes that only golden hour and night use. Day keeps its own values.
export const finishes = [];
export function finishAfterDay(mat, props) {
  finishes.push({ mat, props, day: Object.fromEntries(Object.keys(props).map((k) => [k, mat[k]?.isColor ? mat[k].clone() : mat[k]])) });
}

// Shader changes that golden hour and night use, so day compiles without them.
export function shadeAfterDay(mat, change) {
  const { onBeforeCompile } = mat, key = mat.customProgramCacheKey();
  change(mat);
  const after = { onBeforeCompile: mat.onBeforeCompile, customProgramCacheKey: mat.customProgramCacheKey };
  mat.customProgramCacheKey = () => key;
  // Three.js keeps a compiled shader but drops its uniforms when a material changes
  // look, so day registers the later ones too.
  mat.onBeforeCompile = (sh, r) => {
    after.onBeforeCompile.call(mat, { uniforms: sh.uniforms, vertexShader: '', fragmentShader: '' }, r);
    onBeforeCompile.call(mat, sh, r);
  };
  finishAfterDay(mat, after);
}

// Some finishes carry a small constant emissive as stand-in bounce light.
// It reads as a glow after dark, so those fade as night falls.
export const bounce = [];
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
  for (const { mat, intensity, day } of nightGlow) mat.emissiveIntensity = day + (intensity - day) * level;
  for (const { mat, props, day } of finishes) {
    for (const [k, v] of Object.entries(level > 0 ? props : day)) {
      if (mat[k]?.isColor) mat[k].set(v);
      else mat[k] = v;
    }
    mat.needsUpdate = true;
  }
  for (const { mat, intensity } of bounce) mat.emissiveIntensity = intensity * (1 - 0.85 * level);
}

export function groundShade(mat, { reach = 2.6, floor = 0.6 } = {}) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    sh.uniforms.uGroundReach = { value: Number(reach.toFixed(3)) };
    sh.uniforms.uGroundFloor = { value: Number(floor.toFixed(3)) };
    sh.vertexShader = 'varying float vGroundY;\n' + sh.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      #ifdef USE_INSTANCING
        vGroundY = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).y;
      #else
        vGroundY = (modelMatrix * vec4(transformed, 1.0)).y;
      #endif`,
    );
    sh.fragmentShader = 'uniform float uGroundReach, uGroundFloor;\nvarying float vGroundY;\n' + sh.fragmentShader.replace(
      'vec4 diffuseColor = vec4( diffuse, opacity );',
      `vec4 diffuseColor = vec4( diffuse, opacity );
      diffuseColor.rgb *= mix(uGroundFloor, 1.0, smoothstep(0.0, uGroundReach, vGroundY));`,
    );
  };
  mat.customProgramCacheKey = () => 'ground';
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
    }),
  );
  if (!t.em) return mat;
  facadeWindows(mat, t.layout);
  finishAfterDay(mat, { emissiveMap: t.em, emissive: '#ffffff' });
  return glowAtNight(mat, 2.4);
}

export function concreteMaterial(tex, color, { roughness = 0.9, paint = false, bumpScale = paint ? 0.055 : 0.13 } = {}) {
  const t = paint ? tex.paint : tex.concrete;
  const mat = groundShade(
    new THREE.MeshStandardMaterial({
      map: t.map,
      bumpMap: t.bump,
      bumpScale,
      color,
      roughness,
      metalness: 0,
    }),
  );
  mat.userData.concrete = true;
  return drainLevels(mat);
}

// Rain only streaks walls. Roofs and floors blur the streaks of the map away and
// take their grain from the relief instead.
function drainLevels(mat) {
  const prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `
      float level = smoothstep(.7, .9, abs(inverseTransformDirection(normalize(vNormal), viewMatrix).y));
      diffuseColor *= texture2D(map, vMapUv, level * 7.);
      diffuseColor.rgb *= mix(1., .72 + .5 * texture2D(bumpMap, vMapUv * 1.7).r, level);`);
  };
  mat.customProgramCacheKey = () => `drained${prevKey}`;
  return mat;
}

export function mesh(geo, mat, { cast = true, receive = true, name } = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = cast;
  m.receiveShadow = receive;
  if (name) m.name = name;
  return m;
}

// A box with a sign on one face draws once per face. Faces that share a material become one draw.
export function joinFaces(root) {
  root.traverse((o) => {
    if (!o.isMesh || !Array.isArray(o.material) || !o.geometry.index) return;
    const { geometry: g, material } = o, used = [...new Set(g.groups.map(({ materialIndex }) => material[materialIndex]))];
    if (used.length === g.groups.length) return;
    const index = [], joined = g.clone();
    joined.clearGroups();
    used.forEach((m, k) => {
      const start = index.length;
      for (const { start: from, count, materialIndex } of g.groups) {
        if (material[materialIndex] === m) for (let i = from; i < from + count; i++) index.push(g.index.getX(i));
      }
      joined.addGroup(start, index.length - start, k);
    });
    joined.setIndex(index);
    o.geometry = joined;
    o.material = used;
  });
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
