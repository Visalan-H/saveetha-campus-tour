import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { concreteMaterial, mesh } from './materials.js';
import { paintedPlank, sandySoil, SAND_TILE } from './roadside-textures.js';
import { scatter, tinted } from './slope-foot.js';
import { GROVE_SOIL, GROVE_TREES, lowRoadZ } from './site.js';
import { rng } from './rng.js';
import { carMeshes } from './cars.js';
import { HOUSE_YARD, buildPaalaruHouse } from './paalaru-house.js';

// The layout follows a May 2026 walk. The house stands west of the grove with its porch to
// the south. Benches fill the ground beside its east wall in close rows that face a small
// shelter, and older ones stand along the road. Exact positions are estimates.
const SHELTER = { x: 134, z: -94.6 };
const ROWS = [[132.9, 134.9], [132.2, 134.2], [132, 133.9, 135.8], [132.2, 134.1, 136], [131.9, 133.8, 135.7], [132.1, 134, 135.9]];
export const GROVE_BENCHES = [
  ...[134.6, 144, 157, 171, 183, 192].map((x) => ({ x, z: lowRoadZ(x) + 7.8, yaw: Math.PI, color: '#744238' })),
  ...ROWS.flatMap((row, k) => row.map((x, i) => ({ x, z: -98 - k * 1.3 + .1 * Math.sin(i * 4 + k * 2.3), yaw: .07 * Math.sin(i * 2.7 + k * 1.9), color: '#97423a' }))),
];
const GROVE_CARS = [{ x: 145.6, z: -102.4, yaw: .3, color: '#e4e5e3' }, { x: 151, z: -101.6, yaw: .2, color: '#1f2326' }];

const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
function addBatch(scene, name, parts, material) {
  const geometry = mergeGeometries(parts.map((g) => g.index ? g.toNonIndexed() : g));
  scene.add(mesh(geometry, material, { name }));
}

function ground(scene, tex, q) {
  const { x0: left, x1: right, z0: north, z1: south } = HOUSE_YARD, [x0, x1] = GROVE_SOIL, shape = (points) => new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, -z)));
  const grove = shape([[right, lowRoadZ(x0) + 8.76], [x1, lowRoadZ(x1) + 8.76], [x1, -92], [right, -92]]), yard = shape([[left, north], [right, north], [right, south + 2], [left, south + 2]]);
  const geo = new THREE.ShapeGeometry([grove, yard]).rotateX(-Math.PI / 2).translate(0, .075, 0);
  const p = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / SAND_TILE, p.getZ(i) / SAND_TILE);
  const map = sandySoil();
  scene.add(mesh(geo, new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: .6, color: new THREE.Color(1.32, 1.29, 1.25), roughness: 1, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }), { name: 'grove-soil', cast: false }));
  // Dry leaves curl along the middle. They gather at the wall and round the tree feet, and a
  // few scraps of paper lie among them.
  const leaf = new THREE.BufferGeometry();
  leaf.setAttribute('position', new THREE.Float32BufferAttribute([-.08, .012, 0, 0, 0, .032, .08, .02, 0, -.08, .012, 0, .08, .02, 0, 0, .004, -.032], 3));
  leaf.computeVertexNormals();
  const random = rng(1581), tones = ['#8a6a48', '#a5835a', '#6f5138', '#b89a5c', '#7a5a45', '#94754f'], feet = [[130, -96], [132.6, -105.4], [141, -105], [136.7, -106.4], [148, -96], [156, -96], ...GROVE_TREES.map((t) => [t.x, t.z])];
  scatter(scene, 'grove-leaves', leaf, new THREE.MeshStandardMaterial({ roughness: .9, side: THREE.DoubleSide }), q.tier === 'low' ? 420 : 1900, (i) => {
    let x, z;
    if (i % 5 === 0) [x, z] = [HOUSE_YARD.x1 + .2 + random() ** 2 * 1.2, -106 + random() * 14];
    else if (i % 5 === 1) {
      const [fx, fz] = feet[Math.floor(random() * feet.length)], a = random() * 6.283, d = .35 + random() * 1.1;
      [x, z] = [fx + Math.cos(a) * d, Math.max(-105.8, fz + Math.sin(a) * d)];
    } else {
      // Most lie among the benches, as the walk shows.
      x = random() < .6 ? 130 + random() * 22 : 152 + random() * 50;
      z = lowRoadZ(x) + 9.1 + random() * 13.6;
    }
    return { x, z, y: .083, scale: .7 + random() * .9, tilt: (random() - .5) * .3, color: i % 41 === 0 ? '#dedcd4' : tones[Math.floor(random() * tones.length)] };
  });
  // A low kerb and a white water pipe part the soil from the strip along the road.
  const edge = [];
  for (let x = x0; x < x1; x += 4.2) {
    const length = Math.min(4.2, x1 - x), mid = x + length / 2, z = lowRoadZ(mid) + 8.72;
    edge.push(tinted(new THREE.BoxGeometry(length - .02, .15, .16).toNonIndexed().translate(mid, .075, z), () => '#918c82'));
    edge.push(tinted(new THREE.CylinderGeometry(.045, .045, length, 8).toNonIndexed().rotateZ(Math.PI / 2).translate(mid, .12, z + .16), () => '#dddbd3'));
  }
  const stone = concreteMaterial(tex, '#ffffff');
  stone.vertexColors = true;
  scene.add(mesh(mergeGeometries(edge), stone, { name: 'grove-kerb', cast: false }));
}

// A plank with eased edges, its length along x and its broad side up.
function plank(length, width, thick, bevel) {
  const w = width / 2 - bevel, h = thick / 2 - bevel, outline = new THREE.Shape([[-w, -h], [w, -h], [w, h], [-w, h]].map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(outline, { depth: length - 2 * bevel, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1 }).translate(0, 0, bevel - length / 2).rotateY(Math.PI / 2);
  // The brush lines of the paint run along the plank.
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i), (p.getY(i) + p.getZ(i)) * 2);
  return g;
}

// Cast concrete ends with a round head, a swept arm and an arched foot carry three planks
// for the seat and three for the back, each fixed by a sunken bolt.
function benches(scene, tex, q, obbs) {
  const detail = q.tier !== 'low', bevel = detail ? .012 : 0, slats = [], frames = [];
  const paint = (g) => tinted(g.index ? g.toNonIndexed() : g, () => '#ffffff'), bolt = (g) => tinted(g.toNonIndexed(), () => '#3a2320');
  for (const z of [-.085, .095, .275]) {
    slats.push(paint(plank(1.5, .165, .05, bevel).translate(0, .455, z)));
    if (detail) for (const x of [-.52, .52]) slats.push(bolt(new THREE.CylinderGeometry(.011, .011, .004, 6).translate(x, .4815, z)));
  }
  for (const y of [.67, .805, .94]) {
    const z = -.185 - .19 * (y - .6), tilt = Math.PI / 2 - .19;
    slats.push(paint(plank(1.5, .115, .045, bevel).rotateX(tilt).translate(0, y, z)));
    if (detail) for (const x of [-.52, .52]) slats.push(bolt(new THREE.CylinderGeometry(.011, .011, .004, 6).rotateX(tilt).translate(x, y, z + .024)));
  }
  const side = new THREE.Shape();
  side.moveTo(-.33, 0);
  side.lineTo(-.31, .3);
  side.lineTo(-.385, .97);
  side.absarc(-.305, 1.01, .085, Math.PI, 0, true);
  side.lineTo(-.235, .92);
  side.lineTo(-.19, .66);
  side.quadraticCurveTo(-.17, .43, .02, .43);
  side.lineTo(.33, .43);
  side.quadraticCurveTo(.245, .25, .35, .06);
  side.lineTo(.35, 0);
  side.lineTo(.14, 0);
  side.absellipse(0, 0, .14, .11, 0, Math.PI, false);
  side.lineTo(-.33, 0);
  // Rain and mud darken the feet.
  for (const x of [-.52, .52]) frames.push(tinted(new THREE.ExtrudeGeometry(side, { depth: .1 - 2 * bevel, bevelEnabled: detail, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: detail ? 8 : 4 }).rotateY(-Math.PI / 2).translate(x + .05 - bevel, 0, 0), (_, y) => y < .04 ? '#837a6e' : y < .45 ? '#c9c4ba' : '#e2dfd8'));
  const boards = new THREE.MeshStandardMaterial({ map: paintedPlank(), roughness: .42, vertexColors: true }), cast = concreteMaterial(tex, '#c9c5bd', { roughness: .95 });
  cast.vertexColors = true;
  const a = new THREE.InstancedMesh(mergeGeometries(slats), boards, GROVE_BENCHES.length), b = new THREE.InstancedMesh(mergeGeometries(frames), cast, GROVE_BENCHES.length);
  const matrix = new THREE.Matrix4(), quat = new THREE.Quaternion(), pos = new THREE.Vector3(), scale = new THREE.Vector3(1, 1, 1);
  GROVE_BENCHES.forEach(({ x, z, yaw, color }, i) => {
    matrix.compose(pos.set(x, z > -106 ? .06 : 0, z), quat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), scale);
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

// One car stands under the porch and two on the soil.
function parkedCars(scene, obbs) {
  const list = [{ x: 124.6, z: -91.4, yaw: Math.PI, color: '#6a1f28' }, ...GROVE_CARS];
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
  ground(scene, tex, q);
  benches(scene, tex, q, obbs);
  for (const { x, z, r } of GROVE_TREES) obbs.push({ x, z, hu: r, hv: r, ux: 1, uz: 0 });
  shelter(scene, obbs);
  buildPaalaruHouse(scene, tex, q, obbs);
  parkedCars(scene, obbs);
}
