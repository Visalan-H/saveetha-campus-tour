import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { concreteMaterial, mesh, glowAtNight } from './materials.js';
import { gritAndLeaves, GRIT_TILE } from './roadside-textures.js';
import { standBikes } from './details.js';
import { rng } from './rng.js';
import { lowRoadZ } from './site.js';

// The road in front of the brick block, from a May 2026 walk: a red sheet fence and a
// container by the block, a dry verge before the tower that is going up, and across the
// road sandy earth with two-wheelers, benches and lamps under leaning trees. Where each
// thing stands is estimated. The trees and benches are placed by site.js.

// A sheet with upright ribs, facing +z and centred.
export function corrugated(width, height, pitch = .2, depth = .035) {
  const g = new THREE.PlaneGeometry(width, height, Math.max(4, Math.round(width / pitch) * 4), 4), at = g.attributes.position;
  for (let i = 0; i < at.count; i++) at.setZ(i, Math.sin((at.getX(i) / pitch) * Math.PI * 2) * depth);
  g.computeVertexNormals();
  return g;
}

// Many small copies, each with its own place, turn and colour.
export function scatter(scene, name, geometry, material, count, place, cast = false) {
  const m = new THREE.InstancedMesh(geometry, material, count), at = new THREE.Matrix4(), turn = new THREE.Quaternion(), euler = new THREE.Euler(0, 0, 0, 'YXZ'), size = new THREE.Vector3(), spot = new THREE.Vector3(), random = rng(9001);
  for (let i = 0; i < count; i++) {
    const { x, y, z, scale = 1, yaw = random() * 6.283, tilt = 0, roll = 0, color } = place(i);
    size.set(...(Array.isArray(scale) ? scale : [scale, scale, scale]));
    m.setMatrixAt(i, at.compose(spot.set(x, y, z), turn.setFromEuler(euler.set(tilt, yaw, roll)), size));
    m.setColorAt(i, new THREE.Color(color));
  }
  m.receiveShadow = true;
  m.castShadow = cast;
  m.name = name;
  scene.add(m);
}

// Paints a geometry one colour a vertex.
export function tinted(g, colour) {
  const at = g.attributes.position, values = new Float32Array(at.count * 3), c = new THREE.Color();
  for (let i = 0; i < at.count; i++) c.set(colour(at.getX(i), at.getY(i))).toArray(values, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(values, 3));
  return g;
}

// The fence runs back from the east corner of the block.
export const FENCE = [[158.2, -128.4], [176, -139], [196, -141.5]];
const FENCE_HIGH = 3.4;

function fence(scene, obbs) {
  const sheets = [], posts = [], random = rng(6101);
  // Sheets about a metre wide, each faded its own way, with grime along the foot.
  const tones = ['#b8443a', '#c0473a', '#a93d35', '#c65443', '#b8443a', '#bc6b5c'];
  for (let k = 0; k + 1 < FENCE.length; k++) {
    const [x0, z0] = FENCE[k], [x1, z1] = FENCE[k + 1], long = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / long, uz = (z1 - z0) / long;
    const count = Math.round(long / 1.1), wide = long / count, yaw = Math.atan2(-uz, ux);
    for (let i = 0; i < count; i++) {
      const tone = new THREE.Color(tones[Math.floor(random() * tones.length)]), high = FENCE_HIGH + (random() - .5) * .08, mid = (i + .5) * wide;
      const sheet = tinted(corrugated(wide - .01, high), (x, y) => tone.clone().lerp(new THREE.Color('#6d5a48'), Math.max(0, -y / high - .2) * (1.2 + .5 * Math.sin(x * 23))));
      sheets.push(sheet.rotateY(yaw).translate(x0 + ux * mid, high / 2, z0 + uz * mid));
      posts.push(new THREE.BoxGeometry(.08, FENCE_HIGH, .08).translate(x0 + ux * i * wide + uz * .1, FENCE_HIGH / 2, z0 + uz * i * wide - ux * .1));
    }
    obbs.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, hu: long / 2, hv: .1, ux, uz });
  }
  scene.add(mesh(mergeGeometries(sheets), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .65, metalness: .2, side: THREE.DoubleSide }), { name: 'slope-foot-fence' }));
  scene.add(mesh(mergeGeometries(posts), new THREE.MeshStandardMaterial({ color: '#4d4a47', roughness: .7, metalness: .4 }), { name: 'slope-foot-fence-posts' }));
}

// A twenty foot shipping container beside the fence.
function container(scene, obbs) {
  const [[x0, z0], [x1, z1]] = FENCE, long = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / long, uz = (z1 - z0) / long, yaw = Math.atan2(-uz, ux);
  const L = 6.06, H = 2.59, D = 2.44, x = x0 + ux * 7.3 - uz * 1.45, z = z0 + uz * 7.3 + ux * 1.45;
  const rust = (base) => (px, py) => new THREE.Color(base).lerp(new THREE.Color('#5a3a2a'), Math.max(0, Math.sin(px * 5.7 + py * 3.1) * Math.sin(px * 1.9 - py * 7.3) - .55) * 1.6);
  const panel = (w, h) => tinted(corrugated(w, h, .28, .04), rust('#8c2f2a'));
  const beam = (w, h, d, px, py, pz, color = '#6f2521') => tinted(new THREE.BoxGeometry(w, h, d), () => color).translate(px, py, pz);
  const parts = [
    panel(L - .2, H - .24).translate(0, H / 2, D / 2 - .05),
    panel(L - .2, H - .24).rotateY(Math.PI).translate(0, H / 2, .05 - D / 2),
    panel(D - .2, H - .24).rotateY(-Math.PI / 2).translate(.05 - L / 2, H / 2, 0),
    panel(L - .1, D - .1).rotateX(-Math.PI / 2).translate(0, H - .04, 0),
    tinted(new THREE.PlaneGeometry(D - .1, H - .1), rust('#842c28')).rotateY(Math.PI / 2).translate(L / 2 - .06, H / 2, 0),
  ];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(beam(.16, H, .16, sx * (L / 2 - .08), H / 2, sz * (D / 2 - .08)));
  for (const y of [.07, H - .07]) {
    for (const sz of [-1, 1]) parts.push(beam(L - .3, .14, .12, 0, y, sz * (D / 2 - .06)));
    for (const sx of [-1, 1]) parts.push(beam(.12, .14, D - .3, sx * (L / 2 - .06), y, 0));
  }
  // Lock rods and handles on the doors.
  for (const pz of [-.85, -.35, .35, .85]) parts.push(beam(.04, H - .2, .04, L / 2, H / 2, pz, '#b9b4ac'), beam(.05, .05, .3, L / 2 + .02, 1.1, pz - .1, '#b9b4ac'));
  parts.push(beam(.02, H - .2, .03, L / 2 - .04, H / 2, 0, '#3c1512'));
  const body = mergeGeometries(parts.map((g) => g.index ? g.toNonIndexed() : g));
  scene.add(mesh(body.rotateY(yaw).translate(x, 0, z), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .6, metalness: .25, side: THREE.DoubleSide }), { name: 'slope-foot-container' }));
  obbs.push({ x, z, hu: L / 2, hv: D / 2, ux, uz, maxY: H, surface: true });
}

// A strip of ground that follows the road, from `near` to `far` metres off its centre.
// `light` brightens the dark grit drawing to the pale dust of the walk.
function ground(scene, name, from, to, near, far, color, light, offset) {
  const g = new THREE.ShapeGeometry(new THREE.Shape([[from, near(from)], [to, near(to)], [to, far(to)], [from, far(from)]].map(([x, z]) => new THREE.Vector2(x, -z)))).rotateX(-Math.PI / 2).translate(0, .02, 0);
  const at = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, at.getX(i) / GRIT_TILE, at.getZ(i) / GRIT_TILE);
  const map = gritAndLeaves();
  const material = new THREE.MeshStandardMaterial({ map, color: new THREE.Color(color).multiplyScalar(light), roughness: 1, polygonOffset: true, polygonOffsetFactor: offset, polygonOffsetUnits: offset * 2 });
  scene.add(mesh(g, material, { name, cast: false }));
}

// A lumpy heap of spoil.
export function heap(x, z, rx, high, rz, color, seed) {
  const g = new THREE.SphereGeometry(1, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2), at = g.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const px = at.getX(i), py = at.getY(i), pz = at.getZ(i), lump = 1 + .14 * Math.sin(px * 7 + seed) * Math.sin(pz * 9 - seed) + .08 * Math.sin(px * 17 + pz * 13 + py * 11);
    at.setXYZ(i, px * lump * rx, py ** 1.3 * lump * high, pz * lump * rz);
  }
  g.computeVertexNormals();
  return tinted(g, (px, py) => new THREE.Color(color).multiplyScalar(.86 + .3 * Math.abs(Math.sin(px * 19 + py * 31 + seed)))).translate(x, 0, z);
}

// Earth and grey sand heaps, stacked cement blocks, cut brush and dry weeds.
function verge(scene, q, obbs) {
  const random = rng(6113), share = q.tier === 'low' ? .4 : 1;
  const heaps = [[193, -129.5, 3, 1, 2.2, '#b08a5c'], [206, -135, 4, 1.8, 3, '#97938a'], [216, -128, 2.2, .6, 1.6, '#a88a66']];
  scene.add(mesh(mergeGeometries(heaps.map(([x, z, rx, h, rz, color], i) => heap(x, z, rx, h, rz, color, i * 2.3))), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), { name: 'slope-foot-heaps' }));
  for (const [x, z, rx, high, rz] of heaps) obbs.push({ x, z, hu: rx * .75, hv: rz * .75, ux: 1, uz: 0, maxY: high * .7 });
  // Two stacks of hollow cement blocks, the top course part gone.
  const blocks = [];
  for (const [x, z, across, deep, high] of [[198.5, -126.5, 6, 3, 6], [202.5, -126.2, 3, 2, 3], [187.5, -135.5, 8, 4, 8]]) {
    for (let i = 0; i < across; i++) for (let j = 0; j < deep; j++) for (let k = 0; k < high; k++) {
      if (k === high - 1 && random() < .45) continue;
      blocks.push({ x: x + (i - across / 2) * .41 + (random() - .5) * .03, y: .1 + k * .2, z: z + (j - deep / 2) * .21 + (random() - .5) * .02, yaw: (random() - .5) * .06, color: ['#a5a197', '#9b978d', '#b1ada2'][Math.floor(random() * 3)] });
    }
    obbs.push({ x: x - .2, z: z - .1, hu: across * .21, hv: deep * .11, ux: 1, uz: 0, maxY: high * .2, surface: true });
  }
  scatter(scene, 'slope-foot-blocks', new THREE.BoxGeometry(.4, .19, .2), new THREE.MeshStandardMaterial({ roughness: 1 }), blocks.length, (i) => blocks[i], true);
  // Rubble lies round the heaps.
  scatter(scene, 'slope-foot-rubble', new THREE.DodecahedronGeometry(.09, 0), new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true }), Math.round(320 * share), (i) => {
    const [x, z, rx, , rz] = heaps[i % 3], a = random() * 6.283, d = .8 + random() * .7, k = .4 + random() ** 2 * 1.8;
    return { x: x + Math.cos(a) * rx * d, y: .04, z: z + Math.sin(a) * rz * d, scale: [k, k * .6, k], color: ['#9d968a', '#8d7a63', '#b5ac9b'][Math.floor(random() * 3)] };
  });
  // A pile of cut branches against the fence.
  const [bx, bz] = [181.5, -135.5];
  scatter(scene, 'slope-foot-brush', new THREE.CylinderGeometry(.018, .026, 1.5, 5).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ roughness: 1 }), Math.round(520 * share), () => {
    const a = random() * 6.283, d = Math.sqrt(random()), high = 1.25 * (1 - d * d);
    return { x: bx + Math.cos(a) * d * 2.4, y: .05 + random() * high, z: bz + Math.sin(a) * d * 1.5, roll: (random() - .5) * .8, color: ['#6b4a34', '#7d5a3e', '#54402f', '#8b6a48'][Math.floor(random() * 4)] };
  }, true);
  obbs.push({ x: bx, z: bz, hu: 2.1, hv: 1.3, ux: 1, uz: 0, maxY: 1.2 });
  // Dry weeds and young plants.
  const tuft = mergeGeometries(Array.from({ length: 9 }, (_, i) => new THREE.ConeGeometry(.02, .36, 3).translate(0, .18, 0).rotateZ(.25 + .45 * ((i * 7) % 9) / 9).rotateY(i * 2.4)));
  scatter(scene, 'slope-foot-weeds', tuft, new THREE.MeshStandardMaterial({ roughness: 1 }), Math.round(420 * share), () => {
    const x = 178 + random() * 46, near = lowRoadZ(x) - 4.3, z = near - random() ** 1.8 * 8, k = .5 + random() * 1.1;
    return { x, y: 0, z, scale: k, color: ['#6f7a3a', '#8a8a48', '#a59a62', '#55662c'][Math.floor(random() * 4)] };
  });
}

// Scooters and motorcycles stand side on to each other with their noses to the road.
function bikeRow(scene, q, obbs) {
  const random = rng(6121), bays = { motorcycle: [], scooter: [] };
  const colours = ['#1b1c1e', '#1b1c1e', '#1b1c1e', '#8f1d1f', '#24406e', '#c7c8c6', '#5b5f63', '#6a2732'];
  for (const [from, to] of [[107, 118], [127, 134], [148, 156], [162, 176], [186, 196], [201, 212]]) {
    for (let x = from; x < to; x += .84) {
      if (random() < { low: .6, mid: .45, high: .25 }[q.tier]) continue;
      const kind = random() < .42 ? 'scooter' : 'motorcycle';
      bays[kind].push({ x, z: lowRoadZ(x) + 5.25 + (random() - .5) * .18, yaw: Math.PI + (random() - .5) * .2, colour: colours[Math.floor(random() * colours.length)] });
    }
  }
  standBikes(scene, bays, obbs, .03);
}

// Thin grey posts with a flat round cap and two small spotlights under it.
function lampPosts(scene, obbs) {
  const steel = [], lenses = [], bulbs = [];
  for (const x of [121.5, 159, 198.5, 224]) {
    const z = lowRoadZ(x) + 4.45, high = 4.9;
    steel.push(new THREE.CylinderGeometry(.045, .07, high, 10).translate(x, high / 2, z));
    steel.push(new THREE.CylinderGeometry(.1, .12, .18, 10).translate(x, .09, z));
    steel.push(new THREE.CylinderGeometry(.56, .56, .06, 28).translate(x, high + .03, z));
    steel.push(new THREE.CylinderGeometry(.2, .5, .09, 28).translate(x, high + .1, z));
    for (const side of [-1, 1]) {
      steel.push(new THREE.CylinderGeometry(.11, .08, .24, 12).rotateX(-side * .9).translate(x, high - .36, z + side * .19));
      lenses.push(new THREE.CircleGeometry(.09, 12).rotateX(Math.PI / 2).rotateX(-side * .9).translate(x, high - .46, z + side * .28));
    }
    obbs.push({ x, z, hu: .1, hv: .1, ux: 1, uz: 0 });
    bulbs.push({ x, y: high - .4, z, kind: 'street' });
  }
  scene.add(mesh(mergeGeometries(steel), new THREE.MeshStandardMaterial({ color: '#86877f', roughness: .6, metalness: .3 }), { name: 'slope-foot-lamps' }));
  scene.add(mesh(mergeGeometries(lenses), glowAtNight(new THREE.MeshStandardMaterial({ color: '#dedfd7', roughness: .4, emissive: '#fff1d8' }), 10), { name: 'slope-foot-lenses', cast: false }));
  return bulbs;
}

// Dry leaves and grit, thickest against the kerbs.
function litter(scene, q) {
  const random = rng(6131), share = q.tier === 'low' ? .35 : 1;
  const leaf = new THREE.PlaneGeometry(.085, .04, 2, 1).rotateX(-Math.PI / 2);
  leaf.attributes.position.setY(1, .014);
  leaf.attributes.position.setY(4, .014);
  leaf.computeVertexNormals();
  const tones = ['#8a6a3a', '#6e4f2c', '#a58845', '#59452c', '#b09248'];
  // One in three lies in the road gutters, the rest on the sand under the trees.
  const spot = (i) => {
    const x = 104 + random() * 126, side = i % 6 === 0 ? -1 : 1;
    const off = i % 3 === 0 || side < 0 ? 3.45 + random() ** 2 * .4 : 4.2 + random() * 4.2;
    return { x, z: lowRoadZ(x) + side * off };
  };
  scatter(scene, 'slope-foot-leaves', leaf, new THREE.MeshStandardMaterial({ roughness: .9, side: THREE.DoubleSide }), Math.round(1800 * share), (i) => ({ ...spot(i), y: .045, scale: .6 + random() * .9, color: tones[Math.floor(random() * tones.length)] }));
  scatter(scene, 'slope-foot-grit', new THREE.TetrahedronGeometry(.022, 0), new THREE.MeshStandardMaterial({ roughness: 1 }), Math.round(900 * share), (i) => {
    const k = .4 + random() ** 3 * 2.4;
    return { ...spot(i), y: .04, scale: [k, k * .7, k], color: ['#8d8474', '#6f675b', '#a79a84'][Math.floor(random() * 3)] };
  });
}

export function buildSlopeFoot(scene, q, obbs) {
  fence(scene, obbs);
  container(scene, obbs);
  ground(scene, 'slope-foot-sand', 103, 231, (x) => lowRoadZ(x) + 4.02, (x) => lowRoadZ(x) + 8.8, '#e8d6b4', 1.7, -2);
  ground(scene, 'slope-foot-verge', 178, 224, (x) => lowRoadZ(x) - 3.98, () => -141.4, '#dcbf92', 1.45, -4);
  verge(scene, q, obbs);
  bikeRow(scene, q, obbs);
  litter(scene, q);
  return lampPosts(scene, obbs);
}
