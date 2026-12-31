import * as THREE from 'three';
import { mesh } from './materials.js';
import { gritAndLeaves, GRIT_TILE } from './roadside-textures.js';
import { onRoad } from './site.js';
import { SHOP_ROAD, PORCH_LANE, CHAIR_COURT, BENCH_WALK, PORCH, rowPoint, onShopRoad, onNursingSide } from './nursing-site.js';
import { buildNalli, plantNalli } from './nalli.js';
import { buildShopGate, plantShopGate } from './shop-gate.js';
import { buildShopRow, plantShopRow } from './shop-row.js';
import { buildAnanya, plantAnanya } from './ananya.js';
import { buildNursingCollege, plantNursingCollege } from './nursing-college.js';
import { buildChairCourt, plantChairCourt } from './chair-court.js';
import { buildBenchWalk, plantBenchWalk } from './bench-walk.js';
import { buildBikeYard, plantBikeYard } from './bike-yard.js';

const doorAt = (s) => { const p = rowPoint(s, 3.7); return [p.x, p.z]; };

// A flat strip along `line`, with mitred bends and texture in metres.
function ribbon({ line, half }) {
  const pos = [], uv = [], index = [];
  line.forEach(([x, z], i) => {
    const [ax, az] = line[Math.max(0, i - 1)], [bx, bz] = line[Math.min(line.length - 1, i + 1)], long = Math.hypot(bx - ax, bz - az);
    for (const side of [-1, 1]) {
      const px = x + (bz - az) / long * half * side, pz = z - (bx - ax) / long * half * side;
      pos.push(px, .036, pz);
      uv.push(px / 6, pz / 6);
    }
    if (i) index.push(2 * i - 2, 2 * i, 2 * i - 1, 2 * i - 1, 2 * i, 2 * i + 1);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

// Kerb openings: the college porch, the way into the chair court, and the doors of Nalli
// Arangam and the canteen.
const OPENINGS = [[PORCH_LANE.line[2][0] - 2.8, PORCH.z, 7], [-208.2, 76, 1.6], [...doorAt(19.5), 1.6], [...doorAt(46.7), 1.7]];

function kerbStones(scene, kerbs) {
  const stones = [];
  for (const { line, half } of [SHOP_ROAD, PORCH_LANE]) line.slice(1).forEach(([bx, bz], i) => {
    const [ax, az] = line[i], long = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / long, uz = (bz - az) / long;
    for (let s = .5; s < long; s++) for (const side of [-1, 1]) {
      const x = ax + ux * s + uz * (half + .12) * side, z = az + uz * s - ux * (half + .12) * side;
      if (onRoad(x, z, .1) || onShopRoad(x, z, -.05) || x > -170 || (x < -211 && z > 81 && z < 98) || OPENINGS.some(([ox, oz, r]) => Math.hypot(x - ox, z - oz) < r)) continue;
      stones.push({ x, z, yaw: -Math.atan2(uz, ux), color: stones.length % 4 < 2 ? '#f8bf30' : '#1c1d1e' });
    }
  });
  const m = new THREE.InstancedMesh(new THREE.BoxGeometry(.98, .2, .24).translate(0, .1, 0), new THREE.MeshStandardMaterial({ roughness: .85 }), stones.length);
  const spot = new THREE.Object3D();
  stones.forEach(({ x, z, yaw, color }, i) => {
    spot.position.set(x, 0, z);
    spot.rotation.y = yaw;
    spot.updateMatrix();
    m.setMatrixAt(i, spot.matrix);
    m.setColorAt(i, new THREE.Color(color));
    kerbs.push({ x, z, hu: .49, hv: .12, ux: Math.cos(yaw), uz: -Math.sin(yaw), maxY: .2 });
  });
  m.name = 'shop-road-kerbs';
  m.receiveShadow = true;
  scene.add(m);
}

// Bare earth and dry leaves under the trees, where the day photos show no lawn.
const EARTH = [[-262, 30], [-181, 30], [-181, 106], [-190, 106], [-190, 171], [-182, 178], [-190, 188], [-262, 188]];

function ground(scene, tex) {
  const flat = { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 };
  const earth = new THREE.ShapeGeometry(new THREE.Shape(EARTH.map(([x, z]) => new THREE.Vector2(x, -z)))).rotateX(-Math.PI / 2).translate(0, .015, 0), at = earth.attributes.position;
  for (let i = 0; i < at.count; i++) earth.attributes.uv.setXY(i, at.getX(i) / GRIT_TILE, at.getZ(i) / GRIT_TILE);
  scene.add(mesh(earth, new THREE.MeshStandardMaterial({ map: gritAndLeaves(), color: new THREE.Color(1.25, 1, .78), roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), { cast: false, name: 'nursing-side-earth' }));
  for (const [name, road] of [['shop-road', SHOP_ROAD], ['porch-lane', PORCH_LANE]]) {
    scene.add(mesh(ribbon(road), new THREE.MeshStandardMaterial({ map: tex.drive, roughness: .94, ...flat }), { cast: false, name }));
  }
  const pavers = new THREE.MeshStandardMaterial({ map: tex.courtPavers ?? null, color: new THREE.Color(1.02, 1.1, 1.24), roughness: .97, ...flat });
  for (const [name, { x0, x1, z0, z1 }] of [['chair-court-paving', CHAIR_COURT], ['bench-walk-paving', BENCH_WALK]]) {
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, .05, (z0 + z1) / 2), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) g.attributes.uv.setXY(i, p.getX(i) / 2, p.getZ(i) / 2);
    scene.add(mesh(g, pavers, { cast: false, name }));
  }
}

// Builds the corner and returns its lamps for the night lights.
export function buildNursingSide(scene, tex, q, obbs, kerbs) {
  const site = { obbs, kerbs, lamps: [] };
  ground(scene, tex);
  kerbStones(scene, kerbs);
  for (const build of [buildNalli, buildShopGate, buildShopRow, buildAnanya, buildNursingCollege, buildChairCourt, buildBenchWalk, buildBikeYard]) build(scene, tex, q, site);
  return site.lamps;
}

// Shade trees between the shop road and the car park. Night photos show trunks on both sides.
const VERGE = [[17, -7.4, 1], [26, -6.6, 1.15], [35, -8, .95], [44, -6.4, 1.1], [53, -7, 1]].map(([s, w, scale], i) => ({ ...rowPoint(s, w), s: scale, rot: i * 2.2, r: .28 }));

// Seeded plants here are hidden and keep their places in the lists, so no other plant
// changes. The corner's own plants go in after all random draws.
export function plantNursingSide(layout, q) {
  for (const [kinds, pad] of [[['palms', 'trees'], 1.5], [['shrubs', 'flowers', 'grass'], .4]]) for (const kind of kinds) {
    layout[kind] = layout[kind].map((p) => (onNursingSide(p.x, p.z, pad) ? { ...p, hidden: true } : p));
  }
  layout.trunks = layout.trunks.filter((p) => !onNursingSide(p.x, p.z, 1.5));
  layout.courtPlants.trees.push(...VERGE);
  layout.courtPlants.trunks.push(...VERGE);
  for (const plant of [plantNalli, plantShopGate, plantShopRow, plantAnanya, plantNursingCollege, plantChairCourt, plantBenchWalk, plantBikeYard]) {
    for (const [kind, list] of Object.entries(plant(q))) layout.courtPlants[kind].push(...list);
  }
}
