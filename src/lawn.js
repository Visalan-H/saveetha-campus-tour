import * as THREE from 'three';
import { blocked, LAWNS } from './site.js';
import { gardenHeight } from './garden-site.js';
import { rng } from './rng.js';

// Dry grass is a dull olive with straw-coloured patches a few metres wide. The sprinklers keep
// the avenue lawn a fresh green, as in R21. The ground and the blades share this, so they match.
export const TURF_TONE = `
// "thirst" rises towards bare soil, so grass turns to straw before it gives out.
vec3 turfTone(vec3 turf, vec2 xz, float thirst, float watered) {
  float a = texture2D(uMacro, xz / 23.).g, b = texture2D(uMacro, mat2(.6, .8, -.8, .6) * xz / 7.1).g;
  float straw = clamp(smoothstep(.4, .54, a * .6 + b * .4) * .5 + smoothstep(-.3, .04, thirst) * 1.3, 0., 1.6), light = dot(turf, vec3(.3, .6, .1));
  vec3 dry = mix(turf, light * vec3(1.12, 1.1, .42), .36);
  dry = mix(dry, light * vec3(1.62, 1.34, .66), straw * .42);
  vec3 fresh = mix(turf, light * mix(vec3(1.1, 2.1, .16), vec3(1.4, 2.15, .22), a), .85);
  return mix(dry, fresh, watered * .92) * (.86 + b * .3);
}
`;

// How well watered the lawn is at a spot, from 0 to 1. The ground shader and the blades each need it.
const metres = (n) => n.toFixed(3);
export const WATERED_AT = `
float wateredAt(vec2 p) {
  float wet = 0., t;
  vec2 d, l;
  ${LAWNS.map(({ a, b, full, end }) => `
  d = p - vec2(${metres(a.x)}, ${metres(a.z)}); l = vec2(${metres(b.x - a.x)}, ${metres(b.z - a.z)});
  t = clamp(dot(d, l) / dot(l, l), 0., 1.);
  wet = max(wet, 1. - smoothstep(${metres(full)}, ${metres(end)}, length(d - l * t)));`).join('')}
  return wet;
}
`;
export function wateredAt(x, z) {
  if (gardenHeight(x, z)) return .7;
  return Math.max(...LAWNS.map(({ a, b, full, end }) => {
    const lx = b.x - a.x, lz = b.z - a.z, dx = x - a.x, dz = z - a.z;
    const t = THREE.MathUtils.clamp((dx * lx + dz * lz) / (lx * lx + lz * lz), 0, 1);
    return 1 - THREE.MathUtils.smoothstep(Math.hypot(dx - lx * t, dz - lz * t), full, end);
  }));
}

// Grass blades around the walker. Square patches of blades recycle on a fixed
// grid, and each patch keeps its own turn, so walking never makes grass jump.
const TILE = 0.5;
const SIZES = { mid: { reach: 7.5, blades: 80 }, high: { reach: 12, blades: 120 } };

function patch(blades) {
  const r = rng(606), position = new Float32Array(blades * 9), root = new Float32Array(blades * 6);
  for (let i = 0; i < blades; i++) {
    const x = (r() - 0.5) * TILE * 1.1, z = (r() - 0.5) * TILE * 1.1, a = r() * 6.283, w = 0.0035 + r() * 0.004, h = 0.035 + r() ** 1.6 * 0.065;
    const lean = h * (0.25 + r() * 0.75), b = r() * 6.283;
    position.set([x - Math.cos(a) * w, -0.005, z - Math.sin(a) * w, x + Math.cos(a) * w, -0.005, z + Math.sin(a) * w, x + Math.cos(b) * lean, h, z + Math.sin(b) * lean], i * 9);
    // How far up the blade a corner sits, and the shade of this blade.
    const tone = 0.7 + r() * 0.65;
    root.set([0, tone, 0, tone, 1, tone], i * 6);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(blades * 9).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('blade', new THREE.BufferAttribute(root, 2));
  return g;
}

export let lawn = null;
let grown = true;

// The lighter graphics levels leave the blades out and keep the lawn below them.
export const setBlades = (on) => { grown = on; };

export function buildLawn(scene, grass, macro, macroSize, wind, q) {
  const size = SIZES[q.tier];
  if (!size) return;
  const cells = Math.ceil(size.reach / TILE), most = (cells * 2 + 1) ** 2, eye = { value: new THREE.Vector3() };
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide, envMapIntensity: 0.6 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uGrass: { value: grass }, uMacro: { value: macro }, uEye: eye, uTime: wind });
    sh.vertexShader = `attribute vec2 blade; attribute float watered; attribute float thin; uniform sampler2D uGrass, uMacro; uniform vec3 uEye; uniform float uTime; varying vec3 vTurf;${TURF_TONE}
      ${sh.vertexShader.replace('#include <begin_vertex>', `
      vec3 transformed = position;
      vec3 spot = (instanceMatrix * vec4(position.x, 0., position.z, 1.)).xyz;
      vec3 dry = texture2D(uMacro, spot.xz / ${macroSize.toFixed(1)} + .5).rgb, dry2 = texture2D(uMacro, spot.xz / ${(macroSize / 7).toFixed(1)}).rgb;
      // The same dry patches that the ground shader draws as bare soil.
      float worn = dry.r - dry.g * .84 + (dry2.r - .47) * .5;
      float cover = 1. - smoothstep(.0, .11, worn - .02 - watered * .6);
      float edge = 1. - smoothstep(${(size.reach * 0.62).toFixed(1)}, ${size.reach.toFixed(1)}, distance(spot.xz, uEye.xz));
      float grown = cover * edge * (.7 + .6 * watered) * (1. - thin * .84);
      // Bare patches keep their blades out of sight below the ground.
      transformed.y = transformed.y * grown - .03 * (1. - smoothstep(0., .1, grown));
      transformed.x += blade.x * sin(uTime * 1.7 + spot.x * .9 + spot.z * .6) * .008;
      vec3 turf = textureLod(uGrass, vec2(spot.x, -spot.z) / 5., 5.).rgb * vec3(.565, .93, .565);
      turf *= mix(vec3(1.16, 1.02, .92), vec3(.94, 1.04, .9), watered) * (.72 + dry2.g * .56);
      turf = turfTone(turf, spot.xz, worn - watered * .3 + thin * .45, watered * (1. - thin * .6));
      vTurf = turf * mix(.62, 1.55, blade.x) * blade.y * mix(vec3(1.), vec3(1.12, 1.04, .72), blade.x * fract(blade.y * 37.));`)}`;
    sh.fragmentShader = `varying vec3 vTurf;\n${sh.fragmentShader
      .replace('#include <color_fragment>', 'diffuseColor.rgb = vTurf;')
      // Both faces of a blade light like the lawn below it.
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'))}`;
  };
  mat.customProgramCacheKey = () => 'lawn';
  const mesh = new THREE.InstancedMesh(patch(size.blades), mat, most);
  const watered = new THREE.InstancedBufferAttribute(new Float32Array(most), 1);
  const thin = new THREE.InstancedBufferAttribute(new Float32Array(most), 1);
  mesh.geometry.setAttribute('watered', watered);
  mesh.geometry.setAttribute('thin', thin);
  Object.assign(mesh, { name: 'lawn-blades', receiveShadow: true, frustumCulled: false, visible: false, count: 0 });
  scene.add(mesh);
  lawn = { grass, macro, macroSize, mesh, cells, reach: size.reach, eye, watered, thin, seen: new Map(), worn: new Map(), at: null };
}

// Thins out 3D grass blades in cells touched by drifting tires.
export function wearLawn(x, z, radius = 0.9, amount = 0.45) {
  if (!lawn) return;
  const { worn } = lawn;
  const r = Math.ceil(radius / TILE), ci = Math.round(x / TILE), cj = Math.round(z / TILE), r2 = radius * radius;
  let changed = false;
  for (let i = ci - r; i <= ci + r; i++) for (let j = cj - r; j <= cj + r; j++) {
    const dx = i * TILE - x, dz = j * TILE - z, d2 = dx * dx + dz * dz;
    if (d2 > r2) continue;
    const falloff = 1 - Math.sqrt(d2) / radius;
    const id = i * 65536 + j;
    const prev = worn.get(id) || 0;
    const next = Math.min(1, prev + amount * falloff);
    if (next > prev + 0.01) {
      worn.set(id, next);
      changed = true;
    }
  }
  if (changed) lawn.at = null;
}

export function updateLawn(eye) {
  if (!lawn) return;
  const { mesh, cells, seen, worn, watered, thin } = lawn;
  mesh.visible = grown && eye.y < 9;
  if (!mesh.visible) return;
  lawn.eye.value.copy(eye);
  const ci = Math.round(eye.x / TILE), cj = Math.round(eye.z / TILE), key = `${ci},${cj}`;
  if (lawn.at === key) return;
  lawn.at = key;
  let n = 0;
  const { array } = mesh.instanceMatrix, r2 = (lawn.reach + TILE) ** 2;
  for (let i = ci - cells; i <= ci + cells; i++) for (let j = cj - cells; j <= cj + cells; j++) {
    const x = i * TILE, z = j * TILE;
    if ((x - eye.x) ** 2 + (z - eye.z) ** 2 > r2) continue;
    const id = i * 65536 + j;
    let wet = seen.get(id);
    if (wet === undefined) seen.set(id, wet = blocked(x, z, 0.32) ? -1 : wateredAt(x, z));
    if (wet < 0) continue;
    // Quarter turns by position hide the repeat.
    const turn = Math.abs(i * 7 + j * 13 + ((i * j) % 5)) % 4, c = [1, 0, -1, 0][turn], s = [0, 1, 0, -1][turn];
    array.set([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, x, gardenHeight(x, z), z, 1], n * 16);
    watered.array[n] = wet;
    thin.array[n] = worn.get(id) || 0;
    n++;
  }
  mesh.count = n;
  mesh.instanceMatrix.needsUpdate = watered.needsUpdate = thin.needsUpdate = true;
}
