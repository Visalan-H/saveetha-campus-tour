import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { concreteMaterial, mesh } from './materials.js';
import { gritAndLeaves, GRIT_TILE } from './roadside-textures.js';
import { scatter } from './slope-foot.js';
import { GROVE_SOIL, GROVE_TREES, lowRoadZ } from './site.js';
import { rng } from './rng.js';
import { carMeshes } from './cars.js';

// The layout follows a May 2026 walk. The house stands west of the grove with its porch to
// the south. Benches fill the ground beside its east wall in close rows that face a small
// shelter, and older ones stand along the road. Exact positions are estimates.
export const GROVE_HOUSE = { x0: 118.2, x1: 128.2, z0: -105, z1: -93, height: 10.2 };
const SHELTER = { x: 134, z: -94.6 };
const ROWS = [[132.9, 134.9], [132.2, 134.2], [132, 133.9, 135.8], [132.2, 134.1, 136], [131.9, 133.8, 135.7], [132.1, 134, 135.9]];
export const GROVE_BENCHES = [
  ...[134.6, 144, 157, 171, 183, 192].map((x) => ({ x, z: lowRoadZ(x) + 7.8, yaw: Math.PI, color: '#744238' })),
  ...ROWS.flatMap((row, k) => row.map((x, i) => ({ x, z: -98 - k * 1.3 + .1 * Math.sin(i * 4 + k * 2.3), yaw: .07 * Math.sin(i * 2.7 + k * 1.9), color: '#a63a2f' }))),
];
const GROVE_CARS = [{ x: 145.6, z: -102.4, yaw: .3, color: '#e4e5e3' }, { x: 151, z: -101.6, yaw: .2, color: '#1f2326' }];

const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
function addBatch(scene, name, parts, material) {
  const geometry = mergeGeometries(parts.map((g) => g.index ? g.toNonIndexed() : g));
  scene.add(mesh(geometry, material, { name }));
}
function ground(scene, q) {
  const [x0, x1] = GROVE_SOIL, points = [[x0, lowRoadZ(x0) + 8.76], [x1, lowRoadZ(x1) + 8.76], [x1, -92], [x0, -92]];
  const geo = new THREE.ShapeGeometry(new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, -z)))).rotateX(-Math.PI / 2).translate(0, .075, 0);
  const p = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / GRIT_TILE, p.getZ(i) / GRIT_TILE);
  const mat = new THREE.MeshStandardMaterial({ map: gritAndLeaves(), color: '#ffffff', emissive: '#55504c', emissiveIntensity: .38, roughness: 1, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
  scene.add(mesh(geo, mat, { name: 'grove-soil', cast: false }));
  const random = rng(1581), count = q.tier === 'low' ? 240 : 700;
  scatter(scene, 'grove-leaves', new THREE.PlaneGeometry(.12, .055).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide }), count, () => {
    const x = 130 + random() * 72, z0 = lowRoadZ(x) + 9.05;
    return { x, z: z0 + random() * (-92.2 - z0), y: .09, scale: .5 + random(), color: ['#78644a', '#957d5c', '#625341'][Math.floor(random() * 3)] };
  });
}

function benches(scene, tex, obbs) {
  const slats = [], frames = [];
  for (let i = 0; i < 3; i++) {
    slats.push(box(1.5, .055, .15, 0, .47, -.16 + i * .17));
    slats.push(box(1.5, .14, .055, 0, .68 + i * .16, -.27));
  }
  // Cut-out arch and rounded back posts on the two cast concrete ends.
  const outline = new THREE.Shape();
  outline.moveTo(-.34, 0); outline.lineTo(-.34, .4); outline.lineTo(-.3, 1.03);
  outline.quadraticCurveTo(-.22, 1.16, -.14, 1.03); outline.lineTo(-.14, .52);
  outline.quadraticCurveTo(-.08, .42, .27, .42); outline.lineTo(.31, 0);
  outline.lineTo(.16, 0); outline.quadraticCurveTo(0, .23, -.16, 0); outline.closePath();
  for (const x of [-.58, .58]) frames.push(new THREE.ExtrudeGeometry(outline, { depth: .12, bevelEnabled: false, curveSegments: 6 }).rotateY(Math.PI / 2).translate(x - .06, 0, 0));
  const shape = (parts) => mergeGeometries(parts.map((g) => g.index ? g.toNonIndexed() : g));
  const a = new THREE.InstancedMesh(shape(slats), new THREE.MeshStandardMaterial({ roughness: .62 }), GROVE_BENCHES.length);
  const b = new THREE.InstancedMesh(shape(frames), concreteMaterial(tex, '#aaa59e', { roughness: .95 }), GROVE_BENCHES.length);
  const matrix = new THREE.Matrix4(), quat = new THREE.Quaternion(), pos = new THREE.Vector3(), scale = new THREE.Vector3(1, 1, 1);
  GROVE_BENCHES.forEach(({ x, z, yaw, color }, i) => {
    matrix.compose(pos.set(x, 0, z), quat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), scale);
    a.setMatrixAt(i, matrix); b.setMatrixAt(i, matrix);
    a.setColorAt(i, new THREE.Color(color));
    obbs.push({ x, z, hu: .75, hv: .27, ux: Math.cos(yaw), uz: -Math.sin(yaw), maxY: .5, surface: true, seat: { canTurn: true } });
  });
  for (const [m, name] of [[a, 'grove-bench-slats'], [b, 'grove-bench-frames']]) { m.name = name; m.castShadow = m.receiveShadow = true; scene.add(m); }
}

// One slope of a hipped sheet roof. Every second line stands proud, as pressed sheet does.
function ribbedSlope(a, b, ridgeA, ridgeB, rise = .95) {
  const n = 2 * Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / .17), positions = [];
  const at = (i, up) => {
    const t = i / n, [p, q] = up ? [ridgeA, ridgeB] : [a, b];
    return [p[0] + (q[0] - p[0]) * t, (up ? rise : 0) + (i % 2) * .035, p[1] + (q[1] - p[1]) * t];
  };
  for (let i = 0; i < n; i++) positions.push(...at(i, 0), ...at(i, 1), ...at(i + 1, 0), ...at(i + 1, 0), ...at(i, 1), ...at(i + 1, 1));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.computeVertexNormals();
  return g;
}

function shelter(scene, obbs) {
  const { x, z } = SHELTER, steel = [], roof = [];
  for (const dz of [-1.1, 1.1]) steel.push(box(2.6, .05, .05, x, .95, z + dz), box(3, .07, .1, x, .04, z + dz));
  for (const dx of [-1.3, 1.3]) for (const dz of [-1.1, 1.1]) {
    steel.push(box(.075, 2.8, .075, x + dx, 1.4, z + dz));
    obbs.push({ x: x + dx, z: z + dz, hu: .06, hv: .06, ux: 1, uz: 0 });
  }
  const eave = [[-1.8, -1.5], [1.8, -1.5], [1.8, 1.5], [-1.8, 1.5]], ridge = [[-.55, 0], [.55, 0], [.55, 0], [-.55, 0]];
  for (let side = 0; side < 4; side++) roof.push(ribbedSlope(eave[side], eave[(side + 1) % 4], ridge[side], ridge[(side + 1) % 4]).translate(x, 2.75, z));
  addBatch(scene, 'grove-shelter-posts', steel, new THREE.MeshStandardMaterial({ color: '#5e493f', roughness: .86, metalness: .2 }));
  addBatch(scene, 'grove-shelter-roof', roof, new THREE.MeshStandardMaterial({ color: '#794a3e', roughness: .85, metalness: .15, side: THREE.DoubleSide }));
}

// The house is drawn with its front to +x and then turned to face south. The turn also
// swaps left and right, so the triangles change their winding.
const HOUSE_TURN = new THREE.Matrix4().set(0, 0, 1, 221.2, 0, 1, 0, 0, 1, 0, 0, -221, 0, 0, 0, 1);
function turned(g) {
  const flat = g.index ? g.toNonIndexed() : g;
  flat.applyMatrix4(HOUSE_TURN);
  for (const { array, itemSize } of Object.values(flat.attributes)) for (let i = 0; i < array.length; i += itemSize * 3) for (let k = 0; k < itemSize; k++) {
    const second = i + itemSize + k, third = second + itemSize, value = array[second];
    array[second] = array[third];
    array[third] = value;
  }
  return flat;
}

function house(scene, tex, blocks) {
  const obbs = { push: (o) => blocks.push({ ...o, x: o.z + 221.2, z: o.x - 221, hu: o.hv, hv: o.hu }) };
  const pale = [], grey = [], dark = [], rail = [], tile = [], gold = [], silver = [], brown = [], lilac = [];
  // Swept earth and pavers cover the forecourt without changing the paved path.
  const earth = new THREE.PlaneGeometry(13, 20).rotateX(-Math.PI / 2).translate(123, .035, -96.4);
  scene.add(mesh(earth, new THREE.MeshStandardMaterial({ color: '#ada399', roughness: 1 }), { name: 'grove-house-earth', cast: false }));
  tile.push(box(4.8, .035, 6, 128.5, .06, -97));
  // A recessed middle bay leaves deep balcony openings on the east-facing front.
  pale.push(box(10, 10.2, 10, 121, 5.1, -98));
  for (const z of [-102.65, -93.35]) pale.push(box(2, 10.2, .7, 127, 5.1, z));
  for (const y of [.16, 3.42, 6.72, 10.06]) pale.push(box(2.1, .28, 9.2, 127, y, -98));
  grey.push(box(.06, 9.4, 2.1, 126.04, 5, -101.4));
  for (const y of [1.7, 5, 8.3]) for (const z of [-101.4, -95]) {
    dark.push(box(.05, 1.6, 1.35, 126.08, y, z));
    pale.push(box(.14, .12, 1.65, 126.13, y - .88, z), box(.14, .12, 1.65, 126.13, y + .88, z));
    for (const dz of [-.8, .8]) pale.push(box(.14, 1.75, .12, 126.13, y, z + dz));
  }
  for (const y of [3.6, 6.9]) {
    brown.push(box(.06, 2.25, .95, 126.08, y + 1.13, -99.1));
    dark.push(box(.06, 1.35, 1.35, 126.08, y + 1.5, -96.8));
    for (const h of [.3, .54, .78, 1.02]) silver.push(box(.055, .04, 4.4, 127.84, y + h, -97.7));
    for (const z of [-99.9, -97.7, -95.5]) silver.push(box(.055, 1.05, .055, 127.84, y + .5, z));
  }
  dark.push(box(.06, 2.5, 3.6, 126.09, 1.3, -97.7));
  // Windows and sills face the road and rear.
  for (const x of [118, 122, 125]) for (const y of [1.65, 4.95, 8.25]) for (const z of [-103.03, -92.97]) {
    dark.push(box(1.4, 1.45, .06, x, y, z));
    pale.push(box(1.7, .13, .28, x, y - .8, z), box(1.7, .1, .2, x, y + .8, z));
  }
  grey.push(box(10, .35, .07, 121, 3.25, -103.05), box(10, .35, .07, 121, 3.25, -92.95));
  for (const x of [116.3, 125.5]) grey.push(box(.09, 9.5, .09, x, 4.75, -103.1));
  // Low boundary and open gate on the grove side.
  for (const [z, length] of [[-101.7, 2.6], [-94.1, 2.2]]) {
    grey.push(box(.23, .5, length, 129.1, .25, z));
    for (let dz = -length / 2 + .15; dz < length / 2; dz += .28) {
      rail.push(box(.035, 1.1, .035, 129.1, 1.05, z + dz));
      gold.push(new THREE.ConeGeometry(.055, .13, 4).translate(129.1, 1.67, z + dz));
    }
    rail.push(box(.05, .05, length, 129.1, 1.5, z));
    for (let dz = -length / 2 + .25; dz < length / 2; dz += .42) rail.push(new THREE.TorusGeometry(.12, .012, 5, 10).rotateY(Math.PI / 2).translate(129.1, 1.34, z + dz));
    obbs.push({ x: 129.1, z, hu: .12, hv: length / 2, ux: 1, uz: 0 });
  }
  // A stained wall with ironwork runs along both sides of the plot.
  for (const z of [-103.8, -91.9]) {
    grey.push(box(13.2, .85, .23, 122.6, .42, z));
    rail.push(box(13.2, .05, .05, 122.6, 1.75, z), box(13.2, .04, .04, 122.6, .98, z));
    for (let x = 116.1; x < 129.1; x += .28) {
      rail.push(box(.03, 1.05, .03, x, 1.35, z));
      gold.push(new THREE.ConeGeometry(.04, .12, 4).translate(x, 1.92, z));
    }
    obbs.push({ x: 122.6, z, hu: 6.6, hv: .12, ux: 1, uz: 0 });
  }
  // The side towards the benches has a lilac ground floor.
  lilac.push(box(10, 3.1, .03, 121, 1.6, -92.99));
  // Both gate leaves fold back beside the opening.
  for (const z of [-100.35, -95.25]) {
    rail.push(box(1.65, .05, .05, 129.9, 1.5, z));
    for (let x = 129.15; x < 130.7; x += .25) rail.push(box(.035, 1.3, .035, x, .85, z));
    obbs.push({ x: 129.9, z, hu: .83, hv: .06, ux: 1, uz: 0 });
  }
  // The porch projects four metres; its roof and fascia sit on square columns.
  const roof = (depth, width, x, z, height) => {
    const back = x - depth / 2, front = x + depth / 2, end = width / 2;
    const roofGeo = new THREE.BufferGeometry();
    roofGeo.setAttribute('position', new THREE.Float32BufferAttribute([
      back, height + .4, z - end + .6, back, height + .4, z + end - .6, front, height - .4, z + end,
      back, height + .4, z - end + .6, front, height - .4, z + end, front, height - .4, z - end,
      back, height + .4, z - end + .6, front, height - .4, z - end, back, height - .05, z - end,
      back, height + .4, z + end - .6, back, height - .05, z + end, front, height - .4, z + end,
    ], 3));
    roofGeo.computeVertexNormals();
    roofGeo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(24), 2));
    tile.push(roofGeo);
    for (let dz = -width / 2 + .12; dz < width / 2; dz += .22) tile.push(new THREE.BoxGeometry(depth, .05, .045).rotateZ(-.2).translate(x, height + .11, z + dz));
    pale.push(box(.14, .23, width, x + depth / 2, height - .36, z));
  };
  roof(4, 6.4, 128, -97.1, 3.2);
  roof(2.3, 2.6, 127.15, -101.6, 2.9);
  pale.push(box(.3, 2.8, .3, 129.8, 1.4, -94.2), box(.3, 2.8, .3, 129.8, 1.4, -100));
  for (const z of [-94.2, -100]) obbs.push({ x: 129.8, z, hu: .15, hv: .15, ux: 1, uz: 0 });
  const signCanvas = document.createElement('canvas');
  signCanvas.width = 512; signCanvas.height = 96;
  const ctx = signCanvas.getContext('2d');
  ctx.fillStyle = '#202020'; ctx.fillRect(0, 0, 512, 96);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 34px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('PAALARU RESIDENCY', 256, 60);
  const signMap = new THREE.CanvasTexture(signCanvas); signMap.colorSpace = THREE.SRGBColorSpace;
  const sign = mesh(new THREE.PlaneGeometry(1.9, .36).translate(119.5, 4.45, -92.92), new THREE.MeshStandardMaterial({ map: signMap }), { name: 'grove-house-sign' });
  scene.add(sign);
  const colour = (list, value) => {
    const c = new THREE.Color(value);
    for (const g of list) {
      const values = new Float32Array(g.attributes.position.count * 3);
      for (let i = 0; i < values.length; i += 3) c.toArray(values, i);
      g.setAttribute('color', new THREE.BufferAttribute(values, 3));
    }
  };
  colour(dark, '#303d40'); colour(brown, '#72544a'); colour(lilac, '#b5afc0');
  colour(rail, '#454b49'); colour(silver, '#bfc5c5');
  const materials = [
    ['grove-house-plaster', pale, new THREE.MeshStandardMaterial({ color: '#e6e4df', roughness: .9 })],
    ['grove-house-grey', grey, concreteMaterial(tex, '#8d9092', { roughness: .95 })],
    ['grove-house-windows', [...dark, ...brown, ...lilac], new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .7 })],
    ['grove-house-metal', [...rail, ...silver], new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55, metalness: .55 })],
    ['grove-house-tiles', tile, new THREE.MeshStandardMaterial({ color: '#a34138', roughness: .9, side: THREE.DoubleSide })],
    ['grove-house-finials', gold, new THREE.MeshStandardMaterial({ color: '#b99b43', roughness: .55, metalness: .5 })],
  ];
  for (const [name, parts, material] of materials) addBatch(scene, name, parts.map(turned), material);
  obbs.push({ x: 121, z: -98, hu: 5, hv: 5, ux: 1, uz: 0 });
}

// One car stands under the porch and two on the soil.
function parkedCars(scene, obbs) {
  const list = [{ x: 124.2, z: -93, yaw: Math.PI, color: '#702528' }, ...GROVE_CARS];
  carMeshes(list.length, true, { far: true }).forEach((car, part) => {
    list.forEach(({ x, z, yaw, color }, i) => {
      car.setMatrixAt(i, new THREE.Matrix4().makeRotationY(yaw).setPosition(x, x < 130 ? .08 : .03, z));
      if (!part) car.setColorAt(i, new THREE.Color(color));
    });
    car.name = 'grove-cars';
    car.castShadow = car.receiveShadow = true;
    scene.add(car);
  });
  for (const { x, z, yaw } of list) obbs.push({ x, z, hu: .85, hv: 1.8, ux: Math.cos(yaw), uz: -Math.sin(yaw) });
}

export function buildBenchGrove(scene, tex, q, obbs) {
  ground(scene, q);
  benches(scene, tex, obbs);
  for (const { x, z, r } of GROVE_TREES) obbs.push({ x, z, hu: r, hv: r, ux: 1, uz: 0 });
  shelter(scene, obbs);
  house(scene, tex, obbs);
  parkedCars(scene, obbs);
}
