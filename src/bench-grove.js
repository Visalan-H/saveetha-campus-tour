import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { concreteMaterial, mesh } from './materials.js';
import { gritAndLeaves, GRIT_TILE } from './roadside-textures.js';
import { corrugated, scatter } from './slope-foot.js';
import { lowRoadZ } from './site.js';
import { rng } from './rng.js';

// The house footprint and front direction are estimates from the 2026 walk.
// It is narrower and further south than the first satellite estimate to clear the road and trees.
export const GROVE_HOUSE = { x0: 116, x1: 128, z0: -103, z1: -93, height: 10.2 };
export const GROVE_BENCHES = [
  ...[144, 157, 171, 183, 192].map((x) => ({ x, z: lowRoadZ(x) + 7.8, yaw: Math.PI })),
  ...[-105, -101.5, -97.5].flatMap((z, row) => [164, 169, 174, 179].map((x, i) =>
    ({ x: x + .13 * Math.sin(i * 2 + row), z: z + .12 * Math.sin(i * 3), yaw: .04 * Math.sin(i * 2.3 + row) }))),
];

const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
function addBatch(scene, name, parts, material) {
  const geometry = mergeGeometries(parts.map((g) => g.index ? g.toNonIndexed() : g));
  scene.add(mesh(geometry, material, { name }));
}
function ground(scene, q) {
  const x0 = 140, x1 = 203, points = [[x0, lowRoadZ(x0) + 8.9], [x1, lowRoadZ(x1) + 8.9], [x1, -92], [x0, -92]];
  const geo = new THREE.ShapeGeometry(new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, -z)))).rotateX(-Math.PI / 2).translate(0, .025, 0);
  const p = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / GRIT_TILE, p.getZ(i) / GRIT_TILE);
  const mat = new THREE.MeshStandardMaterial({ map: gritAndLeaves(), color: '#ffffff', emissive: '#55504c', emissiveIntensity: .38, roughness: 1, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
  scene.add(mesh(geo, mat, { name: 'grove-soil', cast: false }));
  const random = rng(1581), count = q.tier === 'low' ? 240 : 700;
  scatter(scene, 'grove-leaves', new THREE.PlaneGeometry(.12, .055).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide }), count, () => {
    const x = 141 + random() * 61, z0 = lowRoadZ(x) + 9.05;
    return { x, z: z0 + random() * (-92.2 - z0), y: .045, scale: .5 + random(), color: ['#78644a', '#957d5c', '#625341'][Math.floor(random() * 3)] };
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
  const a = new THREE.InstancedMesh(shape(slats), new THREE.MeshStandardMaterial({ color: '#963d30', roughness: .8 }), GROVE_BENCHES.length);
  const b = new THREE.InstancedMesh(shape(frames), concreteMaterial(tex, '#aaa59e', { roughness: .95 }), GROVE_BENCHES.length);
  const matrix = new THREE.Matrix4(), quat = new THREE.Quaternion(), pos = new THREE.Vector3(), scale = new THREE.Vector3(1, 1, 1);
  GROVE_BENCHES.forEach(({ x, z, yaw }, i) => {
    matrix.compose(pos.set(x, 0, z), quat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), scale);
    a.setMatrixAt(i, matrix); b.setMatrixAt(i, matrix);
    obbs.push({ x, z, hu: .75, hv: .27, ux: Math.cos(yaw), uz: -Math.sin(yaw), maxY: .5, surface: true, seat: { canTurn: true } });
  });
  for (const [m, name] of [[a, 'grove-bench-slats'], [b, 'grove-bench-frames']]) { m.name = name; m.castShadow = m.receiveShadow = true; scene.add(m); }
}

function shelter(scene, obbs) {
  const x = 195, z = -99.7, steel = [], roof = [];
  for (const dx of [-2, 2]) for (const dz of [-1.6, 1.6]) {
    steel.push(box(.075, 2.8, .075, x + dx, 1.4, z + dz));
    obbs.push({ x: x + dx, z: z + dz, hu: .06, hv: .06, ux: 1, uz: 0 });
  }
  for (const side of [-1, 1]) roof.push(corrugated(4.5, 2.15, .16, .025).rotateX(-Math.PI / 2 + side * .34).translate(x, 3.12, z + side * .95));
  addBatch(scene, 'grove-shelter-posts', steel, new THREE.MeshStandardMaterial({ color: '#5e493f', roughness: .86, metalness: .2 }));
  addBatch(scene, 'grove-shelter-roof', roof, new THREE.MeshStandardMaterial({ color: '#794a3e', roughness: .85, metalness: .15, side: THREE.DoubleSide }));
}

function house(scene, tex, obbs) {
  const pale = [], grey = [], dark = [], rail = [], tile = [], gold = [];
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
    dark.push(box(.04, 2.4, 4.3, 126.08, y + 1.2, -97.7));
    for (const h of [.35, .65, .95]) rail.push(box(.06, .045, 4.4, 127.8, y + h, -97.7));
    for (const z of [-99.9, -97.7, -95.5]) rail.push(box(.06, 1.05, .06, 127.8, y + .5, z));
  }
  dark.push(box(.06, 2.5, 3.6, 126.09, 1.3, -97.7));
  // Low boundary and open gate on the grove side.
  for (const [z, length] of [[-101.7, 2.6], [-94.1, 2.2]]) {
    grey.push(box(.23, .5, length, 129.1, .25, z));
    for (let dz = -length / 2 + .15; dz < length / 2; dz += .28) {
      rail.push(box(.035, 1.1, .035, 129.1, 1.05, z + dz));
      gold.push(new THREE.ConeGeometry(.055, .13, 4).translate(129.1, 1.67, z + dz));
    }
    rail.push(box(.05, .05, length, 129.1, 1.5, z));
    obbs.push({ x: 129.1, z, hu: .12, hv: length / 2, ux: 1, uz: 0 });
  }
  // Red tiled lean-to over the door and porch.
  tile.push(new THREE.BoxGeometry(2.8, .16, 8.2).rotateZ(-.28).translate(128.3, 3.25, -98));
  for (let z = -102; z <= -94; z += .18) tile.push(box(2.7, .045, .035, 128.3, 3.34, z).rotateZ(-.002));
  pale.push(box(.2, 3, .2, 129.25, 1.5, -95), box(.2, 3, .2, 129.25, 1.5, -101));
  const signCanvas = document.createElement('canvas');
  signCanvas.width = 512; signCanvas.height = 96;
  const ctx = signCanvas.getContext('2d');
  ctx.fillStyle = '#202020'; ctx.fillRect(0, 0, 512, 96);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 34px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('PAALARU RESIDENCY', 256, 60);
  const signMap = new THREE.CanvasTexture(signCanvas); signMap.colorSpace = THREE.SRGBColorSpace;
  const sign = mesh(new THREE.PlaneGeometry(1.9, .36).rotateY(Math.PI / 2).translate(128.08, 4.45, -101.7), new THREE.MeshStandardMaterial({ map: signMap }), { name: 'grove-house-sign' });
  scene.add(sign);
  const materials = [
    ['grove-house-plaster', pale, new THREE.MeshStandardMaterial({ color: '#e6e4df', roughness: .9 })],
    ['grove-house-grey', grey, concreteMaterial(tex, '#8d9092', { roughness: .95 })],
    ['grove-house-windows', dark, new THREE.MeshStandardMaterial({ color: '#303d40', roughness: .55 })],
    ['grove-house-metal', rail, new THREE.MeshStandardMaterial({ color: '#454b49', roughness: .55, metalness: .55 })],
    ['grove-house-tiles', tile, new THREE.MeshStandardMaterial({ color: '#a34138', roughness: .9 })],
    ['grove-house-finials', gold, new THREE.MeshStandardMaterial({ color: '#b99b43', roughness: .55, metalness: .5 })],
  ];
  for (const [name, parts, material] of materials) addBatch(scene, name, parts, material);
  obbs.push({ x: 121, z: -98, hu: 5, hv: 5, ux: 1, uz: 0 });
}

export function buildBenchGrove(scene, tex, q, obbs) {
  ground(scene, q);
  benches(scene, tex, obbs);
  shelter(scene, obbs);
  house(scene, tex, obbs);
}
