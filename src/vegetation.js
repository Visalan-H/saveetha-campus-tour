import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rng } from './textures.js';

export const windTime = { value: 0 };

function addSway(mat, strength, from = 0) {
  mat.onBeforeCompile = (sh) => {
    // Transmission through thin leaves, including the shaded underside of fronds.
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>',
      'outgoingLight += diffuseColor.rgb * vec3(.2,.22,.1);\n#include <opaque_fragment>');
    sh.uniforms.uTime = windTime;
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      #ifdef USE_INSTANCING
        float swayH = max(position.y - ${from.toFixed(2)}, 0.0);
        float ph = instanceMatrix[3].x * 0.21 + instanceMatrix[3].z * 0.17;
        float sw = swayH * swayH * ${strength.toFixed(5)};
        transformed.x += sin(uTime * 1.3 + ph) * sw;
        transformed.z += cos(uTime * 1.05 + ph * 1.3) * sw * 0.7;
        transformed.y += sin(uTime * 2.1 + ph + position.x) * sw * 0.15;
      #endif`,
    );
  };
  mat.customProgramCacheKey = () => `sway${strength}${from}`;
  return mat;
}

function alphaDepth(map, alphaTest = 0.5) {
  return new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest });
}

function colorize(geo, rgb) {
  const c = new Float32Array(geo.attributes.position.count * 3);
  for (let i = 0; i < c.length; i += 3) c.set(rgb, i);
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return geo;
}

function palmGeometry(r, height, royal = false) {
  const lean = (r() - 0.5) * 0.18;
  const rings = 18;
  const radial = 9;
  const trunk = [];
  const nor = [];
  const uv = [];
  const colors = [];
  const idx = [];
  const center = (t) => new THREE.Vector3(lean * height * t * t, height * t, lean * 0.3 * height * t * t);
  for (let i = 0; i <= rings; i++) {
    const t = i / rings;
    const c = center(t);
    const shaft = royal && t >= 0.89;
    const rad = shaft ? 0.19 + 0.04 * (1 - t) / 0.11 : (royal ? .68 : 1) * (0.2 + 0.1 * (1 - t) + 0.22 * Math.pow(1 - t, 8) + (t > 0.93 ? 0.06 : 0));
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      trunk.push(c.x + Math.cos(a) * rad, c.y, c.z + Math.sin(a) * rad);
      nor.push(Math.cos(a), 0.05, Math.sin(a));
      // Compress the bark pattern on the crownshaft for a smoother surface.
      uv.push(j / radial, shaft ? height * 0.89 / 3 + (t - 0.89) * 0.12 : (t * height) / 3);
      colors.push(...(shaft ? [0.7, 1.3, 0.55] : [1, 1, 1]));
    }
  }
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * (radial + 1) + j;
      const b = a + radial + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const tg = new THREE.BufferGeometry();
  tg.setAttribute('position', new THREE.Float32BufferAttribute(trunk, 3));
  tg.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  tg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  tg.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  tg.setIndex(idx);

  const top = center(1);
  const fronds = [];
  const count = (royal ? 27 : 20) + Math.floor(r() * 4);
  for (let f = 0; f < count; f++) {
    const dead = f < 3;
    const az = f * 2.39996 + r() * 0.25;
    const elev = dead ? -.85 + r() * .24 : -.47 + (f/count)*1.73 + r()*.15;
    const L = (dead ? 2.4 : 3.0) + r() * 1.3;
    const droop = dead ? 0.2 : (royal ? .56 : .43) + r() * 0.26;
    const dir = new THREE.Vector3(Math.cos(az) * Math.cos(elev), Math.sin(elev), Math.sin(az) * Math.cos(elev));
    const side = new THREE.Vector3(-Math.sin(az), 0, Math.cos(az));
    const segs = 9;
    const pos = [];
    const fu = [];
    const fi = [];
    const width = (dead ? 0.47 : 0.71) + r() * 0.2;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const p = top.clone().addScaledVector(dir, L * t * (1-.24*t*t));
      p.y -= droop * L * t * t * (.76+.24*t);
      p.y += (f/count-.5)*.63;
      p.addScaledVector(side, .37 * Math.sin(f * 12.6 + az) * t*t);
      const w = width * Math.min(1, 0.25 + t * 2.2) * (1 - t * 0.35);
      const fold = w * (.42 + .36*t + .14*Math.cos(f));
      const l = p.clone().addScaledVector(side, -w);
      l.y -= fold;
      const rr = p.clone().addScaledVector(side, w);
      rr.y -= fold;
      pos.push(l.x, l.y, l.z, p.x, p.y, p.z, rr.x, rr.y, rr.z);
      fu.push(0, t, 0.5, t, 1, t);
    }
    for (let i = 0; i < segs; i++) {
      const a = i * 3;
      const b = a + 3;
      fi.push(a, a + 1, b, b, a + 1, b + 1, a + 1, a + 2, b + 1, b + 1, a + 2, b + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(fu, 2));
    g.setIndex(fi);
    g.computeVertexNormals();
    const tint = dead ? [1.12, 0.62, 0.36] : [0.72 + r() * .44, .63 + .47*f/count, .7 + .26*r()];
    fronds.push(colorize(g.toNonIndexed(), tint));
  }
  return { trunk: tg, fronds: mergeGeometries(fronds) };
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

function canopyGeometry(r, { center, radii, ...opts }) {
  return leafCards(r, [{ p: center, rad: radii }], { center, radii }, opts);
}

function limb(wood, a, b, ra, rb, sides) {
  const delta = b.clone().sub(a);
  const len = delta.length();
  const g = new THREE.CylinderGeometry(rb, ra, len + Math.min(ra, 0.1), sides, 1, true);
  const uv = g.attributes.uv;
  const wrap = Math.max(1, Math.round((Math.PI * 2 * ra) / 0.45));
  for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * wrap, (uv.getY(k) * len) / 1.4);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, delta.normalize()));
  g.translate(...a.clone().lerp(b, 0.5).toArray());
  wood.push(g);
}

// Recursive branching: forks split two to four ways at uneven angles, limbs
// kink midway, spread outward and sag with length, so no two crowns match.
function shadeTree(r, { reach, trunk, levels, spread, cells, tint, size, low }) {
  const wood = [];
  const clumps = [];
  // Lift the first fork above head height; the outer twigs form the shade,
  // leaving clear space beneath the crown for paths and seating.
  const lens = [trunk * 1.55, reach * 0.44, reach * 0.32, reach * 0.24, reach * 0.18];
  const perp = (dir) => {
    const t = Math.abs(dir.y) < 0.9 ? UP : new THREE.Vector3(1, 0, 0);
    return new THREE.Vector3().crossVectors(dir, t).normalize();
  };
  function grow(a, dir, level, rad) {
    const len = lens[level] * (0.8 + r() * 0.4);
    const side = perp(dir).applyAxisAngle(dir, r() * Math.PI * 2);
    const mid = a.clone().addScaledVector(dir, len * 0.5).addScaledVector(side, len * (r() - 0.5) * 0.12);
    const end = a.clone().addScaledVector(dir, len).addScaledVector(side, len * (r() - 0.5) * 0.08);
    end.y -= level * len * 0.06;
    const tipRad = rad * 0.8;
    const sides = [7, 5, 4, 3, 3][level];
    if (!(low && level === levels)) {
      if (level === 0) limb(wood, new THREE.Vector3(a.x, -0.15, a.z), a.clone().setY(0.55), rad * 1.55, rad * 1.05, sides);
      if (level === levels) limb(wood, a, end, rad, tipRad, sides);
      else {
        limb(wood, level === 0 ? a.clone().setY(0.5) : a, mid, level === 0 ? rad * 1.05 : rad, rad * 0.9, sides);
        limb(wood, mid, end, rad * 0.9, tipRad, sides);
      }
    }
    if (level >= levels) {
      clumps.push({ p: end.clone().addScaledVector(dir, 0.35).add(new THREE.Vector3(0, 0.25, 0)), rad: new THREE.Vector3(1, 0.62, 1).multiplyScalar(size * 0.7) });
      return;
    }
    if (level >= levels - 1 && r() < 0.6) clumps.push({ p: mid.clone().add(new THREE.Vector3(0, 0.3, 0)), rad: new THREE.Vector3(0.8, 0.55, 0.8).multiplyScalar(size * 0.6) });
    const n = level === 0 ? 3 + (r() < 0.45 ? 1 : 0) : 2 + (r() < 0.3 ? 1 : 0);
    const base = r() * Math.PI * 2;
    const out = new THREE.Vector3(end.x, 0, end.z);
    for (let i = 0; i < n; i++) {
      const az = base + (i / n) * Math.PI * 2 + (r() - 0.5) * 1.3;
      const ang = spread[level] * (level === 0 ? 0.75 : 1) * (0.7 + r() * 0.6);
      const axis = perp(dir).applyAxisAngle(dir, az);
      const child = dir.clone().applyAxisAngle(axis, ang);
      if (out.lengthSq() > 0.01) child.addScaledVector(out.clone().normalize(), 0.22);
      child.y += level === 0 ? 0.12 : -0.04;
      child.normalize();
      grow(end, child, level + 1, rad * (n === 2 ? 0.72 : 0.62) * (0.9 + r() * 0.2));
    }
  }
  const lean = randomUnit(r).setY(0).multiplyScalar(0.07);
  grow(new THREE.Vector3(), UP.clone().add(lean).normalize(), 0, 0.22);
  const box = new THREE.Box3();
  for (const c of clumps) box.expandByPoint(c.p);
  const crown = { center: box.getCenter(new THREE.Vector3()), radii: box.getSize(new THREE.Vector3()).multiplyScalar(0.5).addScalar(size * 0.6) };
  return {
    trunk: mergeGeometries(wood),
    canopy: leafCards(r, clumps, crown, { cards: low ? 6 : 8, size: size * (low ? 1.2 : 1.05), cells, tint, upBias: 0.45, innerShade: 0.58, low }),
  };
}

// Mango and jamun: dense dark domes. Neem: lighter, open. Rain tree: wide fine umbrella.
const SPECIES = [
  { reach: 6.6, trunk: 2.3, spread: [0.62, 0.55, 0.5, 0.45], cells: [0], tint: [0.8, 0.92, 0.74], size: 1.75 },
  { reach: 6, trunk: 2.8, spread: [0.55, 0.6, 0.5, 0.45], cells: [1], tint: [0.98, 1.06, 0.8], size: 1.55 },
  { reach: 7.6, trunk: 2.6, spread: [0.85, 0.7, 0.55, 0.5], cells: [2], tint: [0.94, 1.02, 0.76], size: 1.9 },
  { reach: 6.2, trunk: 2.1, spread: [0.7, 0.6, 0.55, 0.5], cells: [0, 1], tint: [0.86, 0.98, 0.72], size: 1.7 },
  { reach: 7, trunk: 3, spread: [0.75, 0.62, 0.52, 0.45], cells: [2, 0], tint: [0.9, 1, 0.76], size: 1.8 },
];

class Forest {
  constructor(scene, cell = 220) {
    this.scene = scene;
    this.cell = cell;
    this.meshes = [];
  }

  add(geometry, material, transforms, opts = {}) {
    const cells = new Map();
    for (const t of transforms) {
      const key = `${Math.floor(t.x / this.cell)},${Math.floor(t.z / this.cell)}`;
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(t);
    }
    for (const list of cells.values()) this.addOne(geometry, material, list, opts);
  }

  addOne(geometry, material, transforms, { shadow = true, receive = true, depth = null } = {}) {
    if (!transforms.length) return null;
    const m = new THREE.InstancedMesh(geometry, material, transforms.length);
    const mat = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    transforms.forEach((t, i) => {
      q.setFromAxisAngle(up, t.rot || 0);
      mat.compose(new THREE.Vector3(t.x, t.y || 0, t.z), q, new THREE.Vector3(t.s, t.sy || t.s, t.s));
      m.setMatrixAt(i, mat);
      if (material.vertexColors) {
        const v = Math.sin(t.x*15.7 + t.z*7.1);
        const light = .9 + .16*Math.cos(t.z*3.7 + t.x);
        m.setColorAt(i, new THREE.Color(light*(1+.19*v), light, light*(1-.12*v)));
      }
    });
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
    m.castShadow = shadow;
    m.receiveShadow = receive;
    if (depth) m.customDepthMaterial = depth;
    this.scene.add(m);
    this.meshes.push(m);
    return m;
  }
}

export function buildVegetation(scene, tex, layout, q) {
  const r = rng(404);
  const forest = new Forest(scene);
  const low = q.tier === 'low';

  const palmBarkMat = new THREE.MeshStandardMaterial({ map: tex.palmBark, vertexColors: true, roughness: 0.95 });
  const frondMat = addSway(
    new THREE.MeshStandardMaterial({ map: tex.frond, alphaTest: 0.31, side: THREE.DoubleSide, vertexColors: true, roughness: 0.75 }),
    0.0016,
    6,
  );
  const frondDepth = alphaDepth(tex.frond, 0.31);
  const leafMat = addSway(
    new THREE.MeshStandardMaterial({ map: tex.leaves, alphaTest: 0.4, side: THREE.DoubleSide, vertexColors: true, roughness: 0.85 }),
    0.0006,
    2,
  );
  const flowerMat = new THREE.MeshStandardMaterial({ map: tex.flowers, alphaTest: 0.4, side: THREE.DoubleSide, vertexColors: true, roughness: 0.85 });
  const leafDepth = alphaDepth(tex.leaves, 0.4);
  const barkMat = new THREE.MeshStandardMaterial({ map: tex.treeBark, roughness: 0.95, emissive: '#403329', emissiveIntensity: 0.13 });
  const grassMat = addSway(
    new THREE.MeshStandardMaterial({ map: tex.blades, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.9 }),
    0.05,
    0,
  );
  for (const mat of [frondMat, leafMat, flowerMat]) {
    mat.envMapIntensity = 0.5;
  }
  // With multisampling, alpha to coverage softens cut-out leaf edges instead
  // of the hard, shimmering fringe of a plain alpha test.
  for (const mat of [frondMat, leafMat, flowerMat, grassMat]) mat.alphaToCoverage = q.antialias;

  const variants = 4;
  const palmVariants = [];
  for (let v = 0; v < variants; v++) palmVariants.push(palmGeometry(r, 9 + v * 1.6));
  const palmBuckets = Array.from({ length: variants }, () => []);
  const royals = [];
  layout.palms.forEach((p, i) => {
    const palm = { ...p, rot: r() * Math.PI * 2, s: p.s || 0.85 + r() * 0.35 };
    if (!p.hidden) (p.royal ? royals : palmBuckets[i % variants]).push(palm);
  });
  const royal = palmGeometry(r, 11.2, true);
  const avenue = royals.map((p) => ({ ...p, sy: p.s * (0.92 + r() * 0.16), rot: r() * Math.PI * 2 }));
  forest.add(royal.trunk, palmBarkMat, avenue);
  forest.add(royal.fronds, frondMat, avenue, { depth: frondDepth });
  palmBuckets.forEach((list, v) => {
    forest.add(palmVariants[v].trunk, palmBarkMat, list);
    forest.add(palmVariants[v].fronds, frondMat, list, { depth: frondDepth });
  });

  const treeVariants = SPECIES.map((sp) => shadeTree(r, { ...sp, levels: low ? 3 : 4, low }));
  const treeBuckets = treeVariants.map(() => []);
  layout.trees.forEach((p, i) => {
    const tree = { ...p, rot: r() * Math.PI * 2, s: (p.s || 0.8 + r() * 0.5) * (0.9 + r() * 0.2) };
    if (!p.hidden) treeBuckets[i % treeBuckets.length].push(tree);
  });
  // Court plants carry their own rotation, so they take no random draws and move nothing else.
  layout.courtPlants?.trees.forEach((p, i) => treeBuckets[i % treeBuckets.length].push(p));
  treeBuckets.forEach((list, v) => {
    forest.add(treeVariants[v].trunk, barkMat, list);
    forest.add(treeVariants[v].canopy, leafMat, list, { depth: leafDepth });
  });

  // Mast trees (Polyalthia): a narrow drooping cone of long wavy leaves.
  const colTrunk = new THREE.CylinderGeometry(0.1, 0.18, 6.4, 6, 1).translate(0, 3.2, 0);
  const colCanopy = canopyGeometry(r, { center: new THREE.Vector3(0, 5, 0), radii: new THREE.Vector3(1.35, 3.9, 1.35), cards: low ? 30 : 44, size: 1.5, cells: [1], upBias: 0.25, tint: [0.78, 0.92, 0.7], facing: 0.5, low });
  const cols = layout.columns.map((p) => ({ ...p, rot: r() * Math.PI * 2 }));
  forest.add(colTrunk, barkMat, cols);
  forest.add(colCanopy, leafMat, cols, { depth: leafDepth });

  const farTree = canopyGeometry(r, { center: new THREE.Vector3(0, 5.5, 0), radii: new THREE.Vector3(4.4, 3, 4.4), cards: 30, size: 3.4, cells: [0, 2], tint: [0.86, 0.98, 0.74], low });
  forest.add(new THREE.CylinderGeometry(0.16, 0.36, 5, 5).translate(0, 2.5, 0), barkMat, layout.far, { shadow: false, receive: false });
  forest.add(farTree, leafMat, layout.far.map((p) => ({ ...p, rot: r() * Math.PI * 2 })), { shadow: false, receive: false });

  const hedge = { cells: [3], upBias: 0.7, facing: 0.8, tint: [0.84, 0.96, 0.74], low };
  const shrub = canopyGeometry(r, { center: new THREE.Vector3(0, 0.55, 0), radii: new THREE.Vector3(0.8, 0.5, 0.8), cards: low ? 16 : 24, size: 0.7, ...hedge });
  const shrubTall = canopyGeometry(r, { center: new THREE.Vector3(0, 0.85, 0), radii: new THREE.Vector3(0.62, 0.78, 0.62), cards: low ? 16 : 24, size: 0.7, ...hedge, tint: [0.96, 1.04, 0.76] });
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
  const coreMat = new THREE.MeshStandardMaterial({ color: '#2b4120', roughness: 0.95 });
  const shrubCore = core(new THREE.Vector3(0, 0.48, 0), new THREE.Vector3(0.6, 0.4, 0.6));
  const tallCore = core(new THREE.Vector3(0, 0.78, 0), new THREE.Vector3(0.46, 0.64, 0.46));
  // Hidden entries still take their random draws, so plants elsewhere keep their scale and rotation.
  const withRot = (list) => list.map((p) => ({ ...p, rot: r() * Math.PI * 2, s: p.s || 0.8 + r() * 0.5 })).filter((p) => !p.hidden);
  const lowShrubs = withRot(layout.shrubs.filter((_, i) => i % 2)).concat(layout.courtPlants?.shrubs ?? []);
  const tallShrubs = withRot(layout.shrubs.filter((_, i) => !(i % 2)));
  forest.add(shrub, leafMat, lowShrubs, { depth: leafDepth });
  forest.add(shrubTall, leafMat, tallShrubs, { depth: leafDepth });
  forest.add(shrubCore, coreMat, lowShrubs);
  forest.add(tallCore, coreMat, tallShrubs);
  const blooms = [0, 1, 2].map((cell) => canopyGeometry(r, { center: new THREE.Vector3(0, 0.55, 0), radii: new THREE.Vector3(0.75, 0.5, 0.75), cards: low ? 16 : 22, size: 0.72, cells: [cell], upBias: 0.7, facing: 0.8, low }));
  const bloomBuckets = blooms.map(() => []);
  withRot(layout.flowers).forEach((p, i) => bloomBuckets[i % 3].push(p));
  blooms.forEach((g, i) => forest.add(g, flowerMat, bloomBuckets[i], { shadow: false }));
  forest.add(shrubCore, coreMat, bloomBuckets.flat().map((p) => ({ ...p, s: p.s * 0.95 })));

  const blade = new THREE.PlaneGeometry(0.62, 0.4);
  blade.translate(0, 0.19, 0);
  const tuft = mergeGeometries([0, 1, 2].map((k) => blade.clone().rotateY((k * Math.PI) / 3)));
  forest.add(tuft, grassMat, withRot(layout.grass.slice(0, q.grass)), { shadow: false });

  // Soft contact darkening where stems meet the ground; the shadow map does the rest.
  const blobGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const blobMat = new THREE.MeshBasicMaterial({ color: '#141a0c', alphaMap: tex.blob, transparent: true, opacity: 0.38, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -10, polygonOffsetUnits: -20 });
  const blobs = [
    ...layout.shrubs.filter((p) => !p.hidden).map((p) => ({ x: p.x, z: p.z, y: 0.09, s: 2.1 * (p.s || 1), sy: 1 })),
    ...layout.flowers.map((p) => ({ x: p.x, z: p.z, y: 0.09, s: 2 * (p.s || 1), sy: 1 })),
    ...layout.palms.filter((p) => !p.hidden).map((p) => ({ x: p.x, z: p.z, y: 0.1, s: 1.5 * (p.s || 1), sy: 1 })),
    ...layout.trees.filter((p) => !p.hidden).map((p) => ({ x: p.x, z: p.z, y: 0.1, s: 2.6 * (p.s || 1), sy: 1 })),
    ...layout.columns.map((p) => ({ x: p.x, z: p.z, y: 0.1, s: 2.4 * (p.s || 1), sy: 1 })),
    ...(layout.courtPlants?.trees ?? []).map((p) => ({ x: p.x, z: p.z, y: 0.1, s: 2.6 * p.s, sy: 1 })),
  ];
  forest.add(blobGeo, blobMat, blobs, { shadow: false, receive: false });
  for (const m of forest.meshes) if (m.material === blobMat) m.renderOrder = 3;

  return forest;
}
