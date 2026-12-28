import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rng } from './rng.js';
import { PLANTING_BOUND, onRoad, inBound } from './site.js';
import { finishAfterDay } from './materials.js';
import { buildTreePosters } from './tree-posters.js';
import { windTime } from './wind.js';
import { NearbyDetail } from './nearby.js';
import { palmPlan, palmGeometry } from './palms.js';
import { TREES, OPEN_TREES, SPRAY, treePlan, treeGeometry, bushGeometry, lilyGeometry, vineGeometry, spireGeometry, sprayTexture, keepCover } from './foliage.js';

// Light that passes through thin leaves.
export const leafGlow = { value: new THREE.Vector3(.2, .22, .1) };
// Shared walker foliage disturbance: (walkerX, intensity 0..1, walkerZ, unused).
export const foliageDisturb = { value: new THREE.Vector4(0, 0, 0, 0) };

function addSway(mat, strength, from = 0, { disturb = false, transmit = true } = {}) {
  mat.onBeforeCompile = (sh) => {
    // Transmission through thin leaves, including the shaded underside of fronds.
    // Real leaves lie at every angle, so a flat card must not flash white in the sun.
    if (transmit) {
      sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>',
        // Light inside a crown has already passed through other leaves, which take the blue.
        'outgoingLight += diffuseColor.rgb * leafGlow - reflectedLight.indirectDiffuse * vec3(-.06, 0., .38) - reflectedLight.indirectSpecular * .5 - reflectedLight.directSpecular * .7;\n#include <opaque_fragment>').replace('void main() {', 'uniform vec3 leafGlow;\nvoid main() {');
      sh.uniforms.leafGlow = leafGlow;
    }
    sh.uniforms.uTime = windTime;
    if (disturb) sh.uniforms.uDisturb = foliageDisturb;
    const disturbDecl = disturb ? 'uniform vec4 uDisturb;\n' : '';
    const disturbCode = disturb
      ? `
        vec2 dVec = instanceMatrix[3].xz - uDisturb.xz;
        float dDist = length(dVec);
        float dNear = max(0.0, 1.0 - dDist / 2.2) * uDisturb.y;
        vec2 dDir = dDist > 0.001 ? dVec / dDist : vec2(1.0, 0.0);
        float dBend = max(position.y, 0.0) * dNear;
        transformed.xz += dDir * dBend * 0.28 + vec2(sin(uTime * 22.0 + ph * 3.0), cos(uTime * 19.0 + ph * 2.3)) * dBend * 0.14;
        transformed.y -= dBend * 0.06;`
      : '';
    sh.vertexShader = 'uniform float uTime;\n' + disturbDecl + sh.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      #ifdef USE_INSTANCING
        float swayH = max(position.y - ${from.toFixed(2)}, 0.0);
        float ph = instanceMatrix[3].x * 0.21 + instanceMatrix[3].z * 0.17;
        float sw = swayH * swayH * ${strength.toFixed(5)};
        transformed.x += sin(uTime * 1.3 + ph) * sw;
        transformed.z += cos(uTime * 1.05 + ph * 1.3) * sw * 0.7;
        transformed.y += sin(uTime * 2.1 + ph + position.x) * sw * 0.15;${disturbCode}
      #endif`,
    );
  };
  mat.customProgramCacheKey = () => `sway${strength}${from}${disturb ? 'd' : ''}${transmit ? 't' : ''}`;
  return mat;
}

const LEAF_COLORS = [0x3e6e2b, 0x4f8435, 0x659a3e, 0x2f5a22];
const FLOWER_COLORS = [0xd9586a, 0xe8b339, 0xe97843, 0x4f8435, 0x659a3e];

// One pooled InstancedMesh for flying/fluttering leaves and petals when brushing bushes.
export function createLeafBurst(scene, capacity = 54) {
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.055);
  shape.quadraticCurveTo(0.048, -0.01, 0, 0.06);
  shape.quadraticCurveTo(-0.048, -0.01, 0, -0.055);
  const geo = new THREE.ShapeGeometry(shape, 4);
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78, side: THREE.DoubleSide });
  const mesh = new THREE.InstancedMesh(geo, mat, capacity);
  mesh.name = 'foliage-leaf-burst';
  mesh.frustumCulled = false;
  mesh.visible = false;
  scene.add(mesh);

  const pool = Array.from({ length: capacity }, () => ({
    active: false, age: 0, life: 1,
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
    rx: 0, ry: 0, rz: 0, vrx: 0, vry: 0, vrz: 0,
    flutter: 0.4, phase: 0, baseScale: 1,
  }));
  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();
  let cursor = 0;
  let activeCount = 0;

  function burst(x, y, z, { kind = 'leaf', count = 6, dirX = 0, dirZ = 0, spread = 0.45 } = {}) {
    const palette = kind === 'flower' ? FLOWER_COLORS : LEAF_COLORS;
    for (let i = 0; i < count; i++) {
      const slot = pool[cursor];
      if (!slot.active) activeCount++;
      const angle = Math.random() * Math.PI * 2;
      const radial = 0.25 + Math.random() * 0.9;
      slot.active = true;
      slot.age = 0;
      slot.life = 0.85 + Math.random() * 0.65;
      slot.x = x + (Math.random() - 0.5) * spread;
      slot.y = y + (Math.random() - 0.35) * 0.45;
      slot.z = z + (Math.random() - 0.5) * spread;
      slot.vx = Math.cos(angle) * radial + dirX * (0.45 + Math.random() * 0.55);
      slot.vy = 0.85 + Math.random() * 1.15;
      slot.vz = Math.sin(angle) * radial + dirZ * (0.45 + Math.random() * 0.55);
      slot.rx = Math.random() * Math.PI * 2;
      slot.ry = Math.random() * Math.PI * 2;
      slot.rz = Math.random() * Math.PI * 2;
      slot.vrx = (Math.random() - 0.5) * 10;
      slot.vry = (Math.random() - 0.5) * 10;
      slot.vrz = (Math.random() - 0.5) * 10;
      slot.flutter = 0.35 + Math.random() * 0.55;
      slot.phase = Math.random() * Math.PI * 2;
      slot.baseScale = 0.75 + Math.random() * 0.65;
      tmpColor.setHex(palette[Math.floor(Math.random() * palette.length)]);
      mesh.setColorAt(cursor, tmpColor);
      cursor = (cursor + 1) % capacity;
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.visible = true;
  }

  function update(dt) {
    if (activeCount <= 0 || dt <= 0) return;
    const drag = Math.exp(-3.1 * dt);
    let alive = 0;
    for (let i = 0; i < capacity; i++) {
      const p = pool[i];
      if (!p.active) {
        dummy.scale.setScalar(0);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        continue;
      }
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        dummy.scale.setScalar(0);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        continue;
      }
      alive++;
      p.vx *= drag;
      p.vz *= drag;
      p.vy = Math.max(-0.9, p.vy - 2.3 * dt);
      p.x += (p.vx + Math.sin(p.age * 8.5 + p.phase) * p.flutter) * dt;
      p.y = Math.max(0.04, p.y + p.vy * dt);
      p.z += (p.vz + Math.cos(p.age * 7.2 + p.phase) * p.flutter) * dt;
      if (p.y > 0.045) {
        p.rx += p.vrx * dt;
        p.ry += p.vry * dt;
        p.rz += p.vrz * dt;
      }
      const frac = p.age / p.life;
      const fade = frac > 0.7 ? (1 - frac) / 0.3 : 1;
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(p.rx, p.ry, p.rz);
      dummy.scale.setScalar(p.baseScale * Math.max(0.001, fade));
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    activeCount = alive;
    mesh.instanceMatrix.needsUpdate = true;
    if (alive === 0) mesh.visible = false;
  }

  return { mesh, burst, update, get activeCount() { return activeCount; } };
}

function alphaDepth(map, alphaTest = 0.5) {
  return new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest });
}

const Z = new THREE.Vector3(0, 0, 1);
const UP = new THREE.Vector3(0, 1, 0);
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function randomUnit(r, out = new THREE.Vector3()) {
  do out.set(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1);
  while (out.lengthSq() > 1 || out.lengthSq() < 0.01);
  return out.normalize();
}

// Leaf cards clustered around branch tips. Each card mostly faces out of the
// crown, so few are seen edge-on, and its normals bend toward the crown shell
// so the whole tree shades as one soft mass while each clump stays visible.
export function leafCards(r, clumps, crown, { cards, size, cells, upBias = 0.5, tint = [1, 1, 1], facing = 0.65, light = 1, innerShade = 0.42, low = false }) {
  const parts = [];
  const p = new THREE.Vector3();
  const d = new THREE.Vector3();
  const v = new THREE.Vector3();
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const q = new THREE.Quaternion();
  for (const c of clumps) {
    for (let i = 0; i < cards; i++) {
      do p.set(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1);
      while (p.lengthSq() > 1);
      p.multiply(c.rad).add(c.p);
      d.copy(p).sub(crown.center).divide(crown.radii);
      if (d.lengthSq() < 1e-4) d.copy(UP);
      d.normalize().multiplyScalar(facing).addScaledVector(randomUnit(r, v), 1 - facing).normalize();
      const s = size * (0.7 + 0.6 * r());
      // A shallow V fold keeps a card from vanishing into a sliver edge-on.
      const g = new THREE.PlaneGeometry(s, s * (0.85 + 0.3 * r()), low ? 1 : 2, 1);
      if (!low) for (const k of [1, 4]) g.attributes.position.setZ(k, s * 0.2);
      const cell = cells[Math.floor(r() * cells.length)];
      const uv = g.attributes.uv;
      for (let k = 0; k < uv.count; k++) uv.setXY(k, ((cell % 2) + uv.getX(k)) / 2, (1 - Math.floor(cell / 2) + uv.getY(k)) / 2);
      g.rotateZ(r() * Math.PI * 2);
      g.applyQuaternion(q.setFromUnitVectors(Z, d));
      g.translate(p.x, p.y, p.z);
      const pos = g.attributes.position;
      const nor = g.attributes.normal;
      const col = new Float32Array(pos.count * 3);
      const jitter = 0.86 + r() * 0.24;
      const hue = (r() - 0.5) * 0.12;
      for (let k = 0; k < pos.count; k++) {
        v.fromBufferAttribute(pos, k);
        a.copy(v).sub(crown.center).divide(crown.radii);
        const e = Math.min(1.2, a.length());
        b.copy(v).sub(c.p).divide(c.rad).normalize();
        a.normalize().multiplyScalar(0.7).addScaledVector(b, 0.3);
        a.y += upBias;
        a.normalize();
        nor.setXYZ(k, a.x, a.y, a.z);
        const h = Math.min(1, Math.max(0, (v.y - crown.center.y) / crown.radii.y * 0.5 + 0.5));
        const shade = (innerShade + (1 - innerShade) * smooth(0.2, 1, e)) * (0.74 + 0.36 * h) * jitter * light;
        col[k * 3] = tint[0] * shade * (1 + hue);
        col[k * 3 + 1] = tint[1] * shade;
        col[k * 3 + 2] = tint[2] * shade * (1 - hue);
      }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      parts.push(g);
    }
  }
  return mergeGeometries(parts);
}

// Campus photographs always end in trees, so close the gaps outside the
// boundary. Filler only: these stand past the walkable area and avoid roads.
function skyline() {
  const r = rng(733), out = [];
  const { minX, maxX, minZ, maxZ } = PLANTING_BOUND;
  const w = maxX - minX, d = maxZ - minZ;
  for (const [gap, step] of [[34, 8], [75, 9], [130, 11]]) {
    const W = w + gap * 2, D = d + gap * 2, round = 2 * (W + D);
    for (let s = 0; s < round; s += step * (.7 + r() * .6)) {
      const side = s < W ? [s, 0] : s < W + D ? [W, s - W] : s < 2 * W + D ? [s - W - D, D] : [0, s - 2 * W - D];
      const x = minX - gap + side[0] + (r() - .5) * 14, z = minZ - gap + side[1] + (r() - .5) * 14;
      if (onRoad(x, z, 5)) continue;
      out.push({ x, z, y: -.8 - r() * 1.4, s: 1 + r() * .75, sy: .95 + r() * .9, rot: r() * 6.283 });
    }
  }
  return out;
}

class Forest {
  constructor(scene) {
    this.scene = scene;
    this.meshes = [];
  }

  add(geometry, material, transforms, opts = {}) {
    this.addLevels([{ parts: [[geometry, material, opts]] }], transforms);
  }

  // Each level lists [geometry, material, options] parts and how near it applies. One batch
  // holds a whole species, because the cost of a draw matters more than its size.
  addLevels(levels, transforms) {
    if (!transforms.length) return;
    const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    const places = transforms.map((t) => {
      q.setFromAxisAngle(up, t.rot || 0);
      const v = Math.sin(t.x * 15.7 + t.z * 7.1), light = 0.9 + 0.16 * Math.cos(t.z * 3.7 + t.x);
      return {
        matrix: new THREE.Matrix4().compose(new THREE.Vector3(t.x, t.y || 0, t.z), q, new THREE.Vector3(t.s, t.sy || t.s, t.s)),
        color: new THREE.Color(light * (1 + 0.12 * v), light, light * (1 - 0.1 * v)),
      };
    });
    const built = levels.map(({ parts, within, limit }) => ({
      within,
      limit,
      meshes: parts.map(([geometry, material, { shadow = true, receive = true, depth = null } = {}]) => {
        const m = new THREE.InstancedMesh(geometry, material, transforms.length);
        m.castShadow = shadow;
        m.receiveShadow = receive;
        if (depth) m.customDepthMaterial = depth;
        this.meshes.push(m);
        return m;
      }),
    }));
    new NearbyDetail(this.scene, built, places, { tintAll: true });
  }
}

export function buildVegetation(scene, tex, layout, q) {
  const r = rng(404);
  const forest = new Forest(scene);
  const low = q.tier === 'low';

  const palmBarkMat = new THREE.MeshStandardMaterial({ map: tex.palmBark, vertexColors: true, roughness: 0.95 });
  const royalBarkMat = new THREE.MeshStandardMaterial({ map: tex.royalBark, vertexColors: true, roughness: 0.85 });
  const frondMat = addSway(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, vertexColors: true, roughness: 0.56 }), 0.0016, 6);
  const spray = sprayTexture(q.aniso);
  const leafDepth = alphaDepth(spray, 0.42);
  // Bushes also rustle when the walker brushes past. Tall crowns only sway.
  const sprayMat = (from, options) => {
    const mat = addSway(new THREE.MeshStandardMaterial({ map: spray, alphaTest: 0.42, side: THREE.DoubleSide, vertexColors: true, roughness: 0.78 }), 0.0006, from, options);
    const sway = mat.onBeforeCompile, key = mat.customProgramCacheKey();
    mat.onBeforeCompile = (shader) => { sway(shader); keepCover(shader); };
    mat.customProgramCacheKey = () => `${key}spray`;
    return mat;
  };
  const leafMat = sprayMat(2), shrubLeafMat = sprayMat(0, { disturb: true });
  const barkMat = new THREE.MeshStandardMaterial({ map: tex.treeBark, color: '#f6e3cd', roughness: 0.95, emissive: '#403329', emissiveIntensity: 0.13 });
  for (const mat of [frondMat, leafMat, shrubLeafMat]) {
    mat.envMapIntensity = 0.5;
  }
  // A plain alpha test leaves a hard, shimmering fringe on leaf edges.
  if (q.antialias) for (const mat of [leafMat, shrubLeafMat]) mat.alphaToCoverage = true;

  // Shapes draw from their own seed, so editing one plant never moves another.
  const shape = rng(405);
  // Low quality skips the finest level.
  // Trees keep a very simple shape beyond the horizon range. Shrubs are too small to see there.
  const levels = (build, near, far, simplest = 2) => [0, 1, 2, 3].slice(low ? 1 : 0, simplest + 1).map((k) => ({ parts: build(k), within: [near, far][k], limit: k === 2 && simplest > 2 ? 'horizon' : undefined }));
  const plantPalms = (plan, list, bark = palmBarkMat) => forest.addLevels(levels((k) => {
    const g = palmGeometry(plan, k);
    return [[g.trunk, bark], [g.fronds, frondMat]];
  }, 34, 95, 3), list);

  const variants = 4;
  const palmBuckets = Array.from({ length: variants }, () => []);
  const royals = [];
  layout.palms.forEach((p, i) => {
    const palm = { ...p, rot: r() * Math.PI * 2, s: p.s || 0.85 + r() * 0.35 };
    if (!p.hidden) (p.royal ? royals : palmBuckets[i % variants]).push(palm);
  });
  const avenue = royals.map((p) => ({ ...p, sy: p.s * (0.92 + r() * 0.16), rot: r() * Math.PI * 2 }));
  // Hand-placed palms keep their own size and turn, so the seeded ones do not change.
  const placed = (layout.courtPlants?.palms ?? []).map((p) => ({ ...p, sy: p.sy ?? p.s }));
  avenue.push(...placed.filter((p) => !p.full));
  // R22 and R25 show the palm island with shorter trunks and long full fronds. Trunk height is
  // scaled from the bus beside them and allows for some years of growth.
  plantPalms(palmPlan(rng(407), { height: 7.6, girth: 0.23, fronds: 24, reach: 4.1, lean: 0.03, neck: 0.78, tones: ['#5f7d3c', '#2f4c28', '#55552f'] }), placed.filter((p) => p.full), royalBarkMat);
  plantPalms(palmPlan(shape, { height: 11.2, girth: 0.23, fronds: 15, reach: 3.5, lean: 0.03, plume: true }), avenue, royalBarkMat);
  palmBuckets.forEach((list, v) => plantPalms(palmPlan(shape, { height: 9 + v * 1.6, girth: 0.17 + v * 0.012 }), list));

  const openShape = rng(406);
  const treePlans = [...TREES.map((spec) => treePlan(shape, spec)), ...OPEN_TREES.map((spec) => treePlan(openShape, spec))];
  const treeBuckets = treePlans.map(() => []);
  layout.trees.forEach((p, i) => {
    const tree = { ...p, rot: r() * Math.PI * 2, s: (p.s || 0.8 + r() * 0.5) * (0.9 + r() * 0.2) };
    if (!p.hidden) treeBuckets[i % TREES.length].push(tree);
  });
  // Court plants carry their own rotation, so they take no random draws and move nothing else.
  layout.courtPlants?.trees.forEach((p, i) => treeBuckets[p.open ? TREES.length + i % OPEN_TREES.length : i % TREES.length].push(p));
  const trunks = treePlans.map((plan, v) => {
    const built = levels((k) => {
      const g = treeGeometry(plan, k);
      return [[g.trunk, barkMat], [g.canopy, leafMat, { depth: leafDepth }]];
    }, 24, 80, 3);
    forest.addLevels(built, treeBuckets[v]);
    return built[0].parts[0][0];
  });
  buildTreePosters(scene, treeBuckets.flatMap((list, v) => list.filter((tree) => tree.poster).map((tree) => ({ tree, trunk: trunks[v] }))));

  // Mast trees (Polyalthia): a narrow drooping cone of long wavy leaves.
  forest.addLevels(levels((k) => {
    const g = spireGeometry(shape, k);
    return [[g.trunk, barkMat], [g.canopy, leafMat, { depth: leafDepth }]];
  }, 28, 80), layout.columns.map((p) => ({ ...p, rot: r() * Math.PI * 2 })));

  const horizon = treeGeometry(treePlans[2], 3), quiet = { shadow: false, receive: false };
  const backdrop = [{ parts: [[horizon.trunk, barkMat, quiet], [horizon.canopy, leafMat, quiet]] }];
  forest.addLevels(backdrop, layout.far.map((p) => ({ ...p, rot: r() * Math.PI * 2 })).filter((p) => !p.hidden));
  forest.addLevels(backdrop, low ? [] : skyline().filter((p) => !inBound(p.x, p.z, -4.5)));

  // Photographs show clipped balls around the lattice building and loose bushes elsewhere.
  const clippedAt = (p) => p.clipped || Math.hypot(p.x, p.z) < 135;
  const plantBushes = (spec, list, mat = shrubLeafMat) => {
    const seed = Math.floor(shape() * 1e6), { tint = [1, 1, 1], thin = 1 } = spec;
    const shapes = levels((k) => {
      const g = bushGeometry(rng(seed), spec, k), color = g.canopy.attributes.color;
      for (let i = 0; i < color.count; i++) color.setXYZ(i, color.getX(i) * tint[0], color.getY(i) * tint[1], color.getZ(i) * tint[2]);
      g.canopy.scale(1, 1, thin);
      const parts = [[g.canopy, mat, { depth: leafDepth, shadow: k < 2 }]];
      if (g.wood) parts.push([g.wood, barkMat, { shadow: false }]);
      return parts;
    }, 16, 48);
    shapes[shapes.length - 1].limit = 'shrubs';
    forest.addLevels([...shapes, { parts: [] }], list);
  };
  // A dense inner mass under the leaf cards, so a clipped shrub reads as solid
  // foliage instead of loose cards with sky or lawn showing through.
  const core = (center, radii) => {
    const g = new THREE.SphereGeometry(1, low ? 8 : 14, low ? 5 : 9);
    const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const n = 0.86 + 0.14 * Math.sin(p.getX(k) * 9.1 + p.getZ(k) * 7.3) * Math.cos(p.getY(k) * 6.7);
      p.setXYZ(k, p.getX(k) * radii.x * n, Math.max(p.getY(k) * radii.y * n, -center.y + 0.02), p.getZ(k) * radii.z * n);
    }
    const nor = g.attributes.normal;
    for (let k = 0; k < p.count; k++) {
      const v = new THREE.Vector3(p.getX(k) / radii.x, p.getY(k) / radii.y + 0.35, p.getZ(k) / radii.z).normalize();
      nor.setXYZ(k, v.x, v.y, v.z);
    }
    return g.translate(center.x, center.y, center.z);
  };
  const coreMat = addSway(
    new THREE.MeshStandardMaterial({ name: 'bush-core', color: '#2b4120', roughness: 0.95 }),
    0.0004,
    0,
    { disturb: true, transmit: false },
  );
  // Hidden entries still take their random draws, so plants elsewhere keep their scale and rotation.
  const withRot = (list) => list.map((p) => ({ ...p, rot: r() * Math.PI * 2, s: p.s || 0.8 + r() * 0.5 })).filter((p) => !p.hidden);
  const lowShrubs = withRot(layout.shrubs.filter((_, i) => i % 2)).concat(layout.courtPlants?.shrubs ?? []);
  const tallShrubs = withRot(layout.shrubs.filter((_, i) => !(i % 2)));
  const flowerList = withRot(layout.flowers);
  for (const [list, loose, clipped, centre, radii] of [
    [lowShrubs, { radii: 0.86, height: 1.1 }, { radii: 0.74, height: 0.98 }, [0, 0.46, 0], [0.62, 0.42, 0.62]],
    [tallShrubs, { radii: 0.74, height: 1.6 }, { radii: 0.6, height: 1.5 }, [0, 0.72, 0], [0.48, 0.66, 0.48]],
  ]) {
    const balls = list.filter(clippedAt), free = list.filter((p) => !clippedAt(p));
    [0, 1].forEach((v) => plantBushes({ ...loose, kind: v ? SPRAY.pongam : SPRAY.shrub, warm: v ? 1.04 : 0.98 }, free.filter((_, i) => i % 2 === v)));
    plantBushes({ ...clipped, kind: SPRAY.shrub, clipped: true }, balls);
    forest.add(core(new THREE.Vector3(...centre), new THREE.Vector3(...radii)), coreMat, balls);
  }
  [SPRAY.ixora, SPRAY.bougainvillea, SPRAY.allamanda].forEach((kind, v) => plantBushes({ radii: 0.8, height: 1.05, kind }, flowerList.filter((_, i) => i % 3 === v)));
  // The entrance island: dark shrubs, bright green ones, a clipped hedge, a purple border
  // and spider lilies.
  const { loose: bedShrubs = [], bright = [], hedge = [], hedgerow = [], border = [], lilies = [], balls = [], vines = [], blossom = [] } = layout.courtPlants ?? {};
  plantBushes({ radii: 0.9, height: 1.35, kind: SPRAY.pongam, warm: 1.02 }, bedShrubs);
  plantBushes({ radii: 0.8, height: 1.3, kind: SPRAY.pongam, warm: 1.1, tint: [1.9, 1.75, 0.9] }, bright);
  plantBushes({ radii: 0.78, height: 0.95, kind: SPRAY.shrub, clipped: true, thin: 0.62, fine: 2.3, tint: [2, 1.65, 2.9] }, hedge);
  forest.add(core(new THREE.Vector3(0, 0.44, 0), new THREE.Vector3(0.64, 0.42, 0.38)), coreMat, hedge);
  plantBushes({ radii: 0.66, height: 0.36, kind: SPRAY.shrub, clipped: true, tint: [0.95, 0.2, 2.6], thin: 0.42 }, border);
  forest.add(lilyGeometry(rng(97)), addSway(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, vertexColors: true, roughness: 0.6 }), 0.0008), lilies);
  // A clipped ball on bare stems and a palm wrapped in money plant, behind the SEC letters.
  plantBushes({ radii: 1.05, height: 1.9, kind: SPRAY.pongam, clipped: true, fine: 1.9, lift: 1.75, tint: [1.9, 1.75, 0.9] }, balls);
  forest.add(core(new THREE.Vector3(0, 2.66, 0), new THREE.Vector3(0.9, 0.84, 0.9)), coreMat, balls);
  forest.add(vineGeometry(rng(98)), addSway(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, vertexColors: true, roughness: 0.42 }), 0.0006), vines);
  // The long hedges round the star garden come last, so the plants above keep their shapes.
  plantBushes({ radii: 0.74, height: 1.02, kind: SPRAY.shrub, clipped: true, thin: 0.66, fine: 2.2, tint: [2.5, 2.3, 1] }, hedgerow);
  forest.add(core(new THREE.Vector3(0, 0.46, 0), new THREE.Vector3(0.62, 0.46, 0.38)), coreMat, hedgerow);
  // Yellow-orange flower heads high in a few crowns. They sway as crowns do, not as bushes.
  plantBushes({ radii: 3, height: 2.4, kind: SPRAY.allamanda, tint: [2.3, 1.35, 0.5] }, blossom, leafMat);

  // Soft foliage zones for bush resistance, rustling and leaf bursts (no RNG draws).
  forest.foliage = [
    ...lowShrubs.map((p) => ({ x: p.x, z: p.z, y: p.y || 0, r: 0.75 * p.s, maxY: (p.y || 0) + 1.05 * p.s, kind: 'leaf', tall: false })),
    ...[...bedShrubs, ...bright].map((p) => ({ x: p.x, z: p.z, y: p.y || 0, r: 0.8 * p.s, maxY: (p.y || 0) + 1.35 * p.s, kind: 'leaf', tall: true })),
    ...hedge.map((p) => ({ x: p.x, z: p.z, y: 0, r: 0.55, maxY: 0.95, kind: 'leaf', tall: false })),
    ...lilies.map((p) => ({ x: p.x, z: p.z, y: 0, r: 0.6 * p.s, maxY: 0.6 * p.s, kind: 'leaf', tall: false })),
    ...balls.map((p) => ({ x: p.x, z: p.z, y: p.y || 0, r: 0.98 * p.s, coreR: 0.52 * p.s, maxY: (p.y || 0) + 3.65 * p.s, kind: 'leaf', tall: true, bend: true })),
    ...tallShrubs.map((p) => ({ x: p.x, z: p.z, y: p.y || 0, r: 0.6 * p.s, maxY: (p.y || 0) + 1.63 * p.s, kind: 'leaf', tall: true })),
    ...flowerList.map((p) => ({ x: p.x, z: p.z, y: p.y || 0, r: 0.72 * p.s, maxY: (p.y || 0) + 1.05 * p.s, kind: 'flower', tall: false })),
  ];
  forest.leafBurst = createLeafBurst(scene);

  // Soft contact darkening where stems meet the ground; the shadow map does the rest.
  const blobGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const blobMat = new THREE.MeshBasicMaterial({ color: '#141a0c', alphaMap: tex.blob, transparent: true, opacity: 0.38, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -10, polygonOffsetUnits: -20 });
  const blobs = [
    ...layout.shrubs.filter((p) => !p.hidden).map((p) => ({ x: p.x, z: p.z, y: 0.09, s: 2.1 * (p.s || 1), sy: 1 })),
    ...layout.flowers.filter((p) => !p.hidden).map((p) => ({ x: p.x, z: p.z, y: 0.09, s: 2 * (p.s || 1), sy: 1 })),
    ...layout.palms.filter((p) => !p.hidden).map((p) => ({ x: p.x, z: p.z, y: 0.1, s: 1.5 * (p.s || 1), sy: 1 })),
    ...layout.trees.filter((p) => !p.hidden).map((p) => ({ x: p.x, z: p.z, y: 0.1, s: 2.6 * (p.s || 1), sy: 1 })),
    ...[...bedShrubs, ...bright, ...hedge, ...lilies, ...balls].map((p) => ({ x: p.x, z: p.z, y: (p.y || 0) + 0.09, s: 2 * p.s, sy: 1 })),
    ...layout.columns.map((p) => ({ x: p.x, z: p.z, y: 0.1, s: 2.4 * (p.s || 1), sy: 1 })),
    ...(layout.courtPlants?.trees ?? []).map((p) => ({ x: p.x, z: p.z, y: 0.1, s: 2.6 * p.s, sy: 1 })),
  ];
  forest.add(blobGeo, blobMat, blobs, { shadow: false, receive: false });
  for (const m of forest.meshes) if (m.material === blobMat) m.renderOrder = 3;

  return forest;
}
