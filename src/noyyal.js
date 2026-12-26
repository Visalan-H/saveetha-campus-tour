import * as THREE from 'three';
import { buildNoyyalGate } from './noyyal-gate.js';
import { buildNoyyalWorks } from './noyyal-works.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { concreteMaterial, mesh } from './materials.js';
import { canvasMap, gardenSoil, SOIL_TILE } from './roadside-textures.js';
import { pavers } from './court-textures.js';
import { standBikes } from './details.js';
import { box, MeshBuilder } from './geometry.js';
import { NOYYAL, alongOutline, noyyalSand } from './site.js';
import { rng } from './rng.js';

// The Noyyal hostel door at the foot of the stair tower, and the ground in front of it. The
// door, its bay and the windows beside it follow a July 2023 video. Only the July sign is
// drawn, because a March 2023 video shows an older and wider one. The bikes stand where the
// March video shows them, and two scooters by the bush at the gate (December 2026).
const { door, front, court, bed, yard, path } = NOYYAL;
const DOOR = { half: 1.05, high: 2.4, sill: .3 };
const PALE = '#e9e6dd', STEEL = '#80827f', DARK = '#1f2325', GRILLE = '#4a4d4c';

const tinted = (g, color) => {
  const c = new THREE.Color(color), n = g.attributes.position.count, list = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(list, i * 3);
  return g.setAttribute('color', new THREE.BufferAttribute(list, 3));
};

// A dark steel window behind level bars. `open` swings one leaf out on that side.
function barredWindow({ bit, pane }, u, y, w, h, on, { open = 0, detail }) {
  pane(u, y, on + .01, w, h, .02, DARK);
  for (const side of [-1, 1]) {
    bit(u + side * w / 2, y, on + .03, .06, h + .06, .07, STEEL);
    bit(u, y + side * h / 2, on + .03, w, .06, .07, STEEL);
  }
  bit(u, y, on + .03, .05, h, .05, STEEL);
  bit(u, y - h / 2 - .06, on + .07, w + .2, .06, .16, PALE);
  if (detail) for (let k = 1; k < 8; k++) bit(u, y - h / 2 + k * h / 8, on + .05, w, .018, .018, '#a9aba8');
  if (open) bit(u + open * w / 2, y, on + .3, .05, h, .5, '#6f7473');
}

// The bottom two floors of the tower front, added to the lists of the hostel itself. Brick
// panels sit in white bands, and those right of the door are half a floor out of step.
export function noyyalFront({ white, brick }, side, floor, detail) {
  const { bit } = side, z = front, sign = 3.36;
  const panel = (x0, x1, y0, y1, out = .07) => box(brick, x0, x1, y0, y1, z, z + out);
  box(white, door - DOOR.half, door + DOOR.half, DOOR.high, 2 * floor, z - .35, z);
  box(white, door - DOOR.half, door + DOOR.half, 0, DOOR.sill, z - 2.4, z);
  // Brick piers beside the door, and one wide panel over the canopy.
  panel(42, door - DOOR.half, DOOR.sill, sign);
  panel(door + DOOR.half, 45.3, DOOR.sill, sign);
  panel(42, 45.3, 3.72, 2 * floor - .16);
  barredWindow(side, door, 5.15, 2.3, 1.4, .07, { open: -1, detail });
  for (const [y0, y1] of [[.15, 3.05], [3.7, 2 * floor - .16]]) {
    panel(36.15, 37.95, y0, y1);
    panel(38.45, 40.55, y0, y1);
  }
  barredWindow(side, 39, 2.45, .85, 1, .07, { detail });
  barredWindow(side, 39.3, 5.2, 1.3, 1.4, .07, { open: 1, detail });
  panel(46.5, 48.75, .15, 1.55);
  panel(46.5, 48.75, 2.4, 2 * floor - .16);
  barredWindow(side, 47.9, 3.7, 1.25, 1.4, .07, { open: -1, detail });
  // Canopy slab, with a thin dark drip line under its edge.
  box(white, 41.55, 45.75, 3.4, 3.53, z, z + 1.4);
  bit(door, 3.39, 1.36, 4.1, .02, .04, '#8d8a82');
  // Door frame, and a folding steel gate pushed to the right.
  for (const at of [-1, 1]) bit(door + at * (DOOR.half - .04), 1.35, -.1, .08, 2.1, .12, '#c9c8c2');
  bit(door, DOOR.high - .03, -.1, 2 * DOOR.half, .08, .12, '#c9c8c2');
  const bars = detail ? 9 : 4;
  for (let k = 0; k < bars; k++) bit(door + .15 + k * .82 / (bars - 1), 1.33, -.22 - (k % 2) * .05, .03, 2.04, .03, GRILLE);
  for (const y of [.36, .85, 1.35, 1.85, 2.32]) bit(door + .56, y, -.245, .84, .035, .03, GRILLE);
  // The passage behind it is dark, with a desk and a lit tube.
  for (const at of [-1, 1]) bit(door + at * (DOOR.half - .01), 1.35, -1.3, .02, 2.1, 2.1, '#5b5954');
  bit(door, DOOR.sill + .01, -1.3, 2 * DOOR.half, .02, 2.1, '#77736a');
  bit(door, DOOR.high - .01, -1.3, 2 * DOOR.half, .02, 2.1, '#5b5954');
  bit(door + .25, .75, -1.5, 1, .9, .5, '#33383b');
  bit(door - .3, 2.3, -1.9, 1.1, .05, .05, '#f6f5ee');
}

// Navy board: the river name in Tamil on the left, the college and the name on the right.
function signBoard() {
  return canvasMap(1024, 384, (c, r, w, h) => {
    const g = c.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#17123f');
    g.addColorStop(.6, '#241758');
    g.addColorStop(1, '#1a1346');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#f4f2ec';
    c.textBaseline = 'middle';
    c.textAlign = 'left';
    c.font = "700 124px 'Nirmala UI', 'Noto Sans Tamil', 'Tamil Sangam MN', sans-serif";
    c.fillText('நொய்யல்', 34, 112, 460);
    c.textAlign = 'right';
    c.font = "800 74px Arial, sans-serif";
    c.fillText('SEC', 984, 88);
    c.beginPath();
    c.arc(796, 86, 25, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#2b4a9c';
    c.beginPath();
    c.arc(796, 86, 14, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#c23a55';
    c.fillRect(772, 130, 212, 18);
    c.fillStyle = '#f4f2ec';
    c.font = "800 138px 'Arial Rounded MT Bold', 'Baloo 2', 'Trebuchet MS', sans-serif";
    c.fillText('Noyyal', 988, 274);
    c.fillStyle = '#d9d42c';
    c.beginPath();
    c.moveTo(0, 282);
    c.lineTo(238, 282);
    c.lineTo(262, 344);
    c.lineTo(0, 344);
    c.fill();
    c.fillStyle = '#1b1b1b';
    c.textAlign = 'left';
    c.font = '700 26px Arial, sans-serif';
    c.fillText('ANNA UNIVERSITY', 14, 322, 220);
    // Dust along the top edge and faint runs below it.
    for (let i = 0; i < 90; i++) {
      c.fillStyle = `rgba(190,180,160,${.03 + r() * .05})`;
      c.fillRect(r() * w, 0, 1 + r() * 4, h * (.08 + r() * .5));
    }
  }, 5301, { repeat: false });
}

// A flat shape cut from a closed line, with one map tile every `tile` metres.
function flat(points, y, tile) {
  const g = new THREE.ShapeGeometry(new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, -z)))).rotateX(-Math.PI / 2), { position, uv } = g.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, position.getX(i) / tile, -position.getZ(i) / tile);
  return g.translate(0, y, 0);
}
const overlay = (options, lift) => new THREE.MeshStandardMaterial({ roughness: .97, polygonOffset: true, polygonOffsetFactor: -lift, polygonOffsetUnits: -lift * 2, ...options });

// Sand trodden bare under the trees. The edge map thins it out into the grass.
function sand(scene) {
  const { x0, x1, z0, z1 } = yard, w = x1 - x0, d = z1 - z0;
  const map = gardenSoil(), alphaMap = canvasMap(512, 512, (c, r, cw, ch) => {
    const image = c.createImageData(cw, ch);
    for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) {
      const v = 255 * noyyalSand(x0 + (i + .5) * w / cw, z0 + (j + .5) * d / ch), at = (j * cw + i) * 4;
      image.data[at] = image.data[at + 1] = image.data[at + 2] = v;
      image.data[at + 3] = 255;
    }
    c.putImageData(image, 0, 0);
  }, 1, { repeat: false, srgb: false });
  map?.repeat.set(w / SOIL_TILE, d / SOIL_TILE);
  const g = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, .018, (z0 + z1) / 2);
  scene.add(mesh(g, overlay({ map, alphaMap, color: new THREE.Color(2, 2.1, 1.65), transparent: true, depthWrite: false }, 2), { name: 'noyyal-sand', cast: false }));
}

// Grey zigzag pavers. One map tile is 2.4 m, so a paver is 24 by 12 cm.
function paving(scene, q) {
  const { map, bump } = typeof document === 'undefined' ? {} : pavers({ k: q.tier === 'low' ? .5 : 1, cols: 10, rows: 20, dog: true, base: [204, 196, 178], seed: 5303, joint: [128, 114, 92], stain: .3, spread: .13 });
  const outlines = mergeGeometries([court, path].map((line) => flat(line.points, .034, 2.4)));
  scene.add(mesh(outlines, overlay({ map: map ?? null, bumpMap: bump ?? null, bumpScale: .8 }, 4), { name: 'noyyal-paving', cast: false }));
}

// Half-metre kerb stones, each a little out of line.
function kerbStones(scene, tex, kerbs) {
  const random = rng(5305), stones = [], up = new THREE.Vector3(0, 1, 0);
  const lay = (x, z, rot) => stones.push({ x: x + (random() - .5) * .02, z: z + (random() - .5) * .02, rot: rot + (random() - .5) * .03 });
  for (const { u, v, h } of alongOutline(bed.points, .5)) lay(u, v, -h);
  const run = (x0, z0, x1, z1) => {
    const length = Math.hypot(x1 - x0, z1 - z0), n = Math.round(length / .5), rot = -Math.atan2(z1 - z0, x1 - x0);
    for (let i = 0; i < n; i++) lay(x0 + (x1 - x0) * (i + .5) / n, z0 + (z1 - z0) * (i + .5) / n, rot);
    kerbs.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, hu: length / 2, hv: .07, ux: (x1 - x0) / length, uz: (z1 - z0) / length, maxY: .13 });
  };
  run(39.33, -120.4, 39.33, -146.5);
  run(39.33, -146.5, 35.6, -146.5);
  run(42.87, -120.4, 42.87, -143.6);
  run(42.87, -143.6, 57.4, -143.6);
  run(35.6, -155.62, 41.6, -155.62);
  run(45.7, -155.62, 51.4, -155.62);
  for (const { u, v, h } of alongOutline(bed.points, 2)) kerbs.push({ x: u, z: v, hu: 1, hv: .08, ux: Math.cos(h), uz: Math.sin(h), maxY: .17 });
  const m = new THREE.InstancedMesh(box(new MeshBuilder(), -.24, .24, -.1, .13, -.07, .07, { su: .6 }).build(), concreteMaterial(tex, '#d9d2c2'), stones.length), at = new THREE.Matrix4(), turn = new THREE.Quaternion();
  const size = new THREE.Vector3(1, 1, 1), spot = new THREE.Vector3(), shade = new THREE.Color();
  stones.forEach((s, i) => {
    m.setMatrixAt(i, at.compose(spot.set(s.x, random() * .012, s.z), turn.setFromAxisAngle(up, s.rot), size));
    m.setColorAt(i, shade.setScalar(.82 + random() * .22));
  });
  m.castShadow = m.receiveShadow = true;
  m.name = 'noyyal-kerbs';
  scene.add(m);
}

// The bed was planted just before the July video: bare soil and rows of young strap leaves.
function garden(scene, q) {
  scene.add(mesh(flat(bed.points, .08, SOIL_TILE), new THREE.MeshStandardMaterial({ map: gardenSoil(), color: new THREE.Color(1.6, 1.55, 1.15), roughness: 1 }), { name: 'noyyal-bed', cast: false }));
  const random = rng(5307), blades = [];
  for (let k = 0; k < 7; k++) {
    const a = k * 2.4, lean = .25 + .5 * random(), high = .16 + random() * .1, blade = new THREE.PlaneGeometry(.028, high, 1, 2).translate(0, high / 2, 0), p = blade.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, lean * p.getY(i) ** 2 / high * (1 + p.getY(i)));
    p.setX(0, 0);
    p.setX(1, 0);
    blades.push(blade.rotateY(a));
  }
  const tuft = mergeGeometries(blades);
  tuft.computeVertexNormals();
  const step = q.tier === 'low' ? .62 : .42, spots = [];
  for (let z = bed.z0 + .45; z < bed.z1 - .3; z += step) for (let x = bed.x0 + .45; x < bed.x1 - .3; x += step) {
    const spot = { x: x + (random() - .5) * .16, z: z + (random() - .5) * .16, s: .7 + random() * .7 };
    const corner = Math.max(0, bed.x0 + 1.8 - spot.x, spot.x - bed.x1 + 1.8), deep = Math.max(0, bed.z0 + 1.8 - spot.z, spot.z - bed.z1 + 1.8);
    if (Math.hypot(corner, deep) < 1.45 && random() < .9) spots.push(spot);
  }
  const m = new THREE.InstancedMesh(tuft, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .7 }), spots.length), at = new THREE.Matrix4(), turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), color = new THREE.Color();
  spots.forEach(({ x, z, s }, i) => {
    // A few older plants stand higher.
    const k = i % 41 === 7 ? s * 2.6 : s;
    m.setMatrixAt(i, at.compose(new THREE.Vector3(x, .08, z), turn.setFromAxisAngle(up, random() * 6.283), new THREE.Vector3(k, k, k)));
    m.setColorAt(i, color.setHSL(.19 + random() * .06, .55, .3 + random() * .12));
  });
  m.castShadow = q.tier !== 'low';
  m.receiveShadow = true;
  m.name = 'noyyal-seedlings';
  scene.add(m);
}

// Fire main on the wall, and a wooden bracket with a row of flower pots.
function fittings(scene) {
  const z = front + .16, parts = [], add = (g, color) => parts.push(tinted(g.toNonIndexed(), color)), red = '#c8321f';
  add(new THREE.CylinderGeometry(.055, .055, 2.7, 12).translate(40.28, 1.55, z), red);
  for (const y of [.35, 2.82]) add(new THREE.CylinderGeometry(.095, .095, .09, 12).translate(40.28, y, z), red);
  add(new THREE.CylinderGeometry(.055, .055, .3, 10).rotateX(Math.PI / 2).translate(40.28, 2.92, z - .12), red);
  add(new THREE.BoxGeometry(1.7, .05, .26).translate(47.7, 1.98, front + .2), '#4a3526');
  add(new THREE.BoxGeometry(.07, .07, .62).rotateX(-.8).translate(47.7, 1.76, front + .2), '#4a3526');
  for (let k = 0; k < 6; k++) {
    add(new THREE.CylinderGeometry(.11, .08, .17, 10).translate(47.03 + k * .27, 2.09, front + .2), k % 2 ? '#a8583a' : '#9c4d33');
    for (let j = 0; j < 5; j++) add(new THREE.ConeGeometry(.02, .24, 4).rotateZ((j - 2) * .4).translate(47.03 + k * .27 + (j - 2) * .045, 2.26, front + .2), j % 2 ? '#6d8a3c' : '#8a9a4a');
  }
  scene.add(mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55 }), { name: 'noyyal-fittings' }));
  const board = new THREE.BoxGeometry(2.3, .86, .06).translate(door, 2.9, front + .13);
  scene.add(mesh(board, new THREE.MeshStandardMaterial({ map: signBoard(), roughness: .45 }), { name: 'noyyal-sign' }));
}

function steps(scene, tex) {
  const b = new MeshBuilder();
  for (const s of NOYYAL.steps) box(b, s.west, s.east, 0, s.top, front, s.front, { su: 2 });
  scene.add(mesh(b.build(), concreteMaterial(tex, '#c3bcae'), { name: 'noyyal-steps' }));
}

// Motorcycles in loose groups on the sand, noses towards the path.
function bikes(scene, obbs) {
  const random = rng(5309), bays = { motorcycle: [], scooter: [] };
  const spots = [[37.9, -124.2], [38, -125.2], [37.7, -126.1], [37.8, -138.2], [37.6, -139.1], [37.9, -140.1], [37.5, -141], [37.7, -143.4], [36.4, -145.2], [82.4, -128.5], [81.2, -128.8]];
  const colours = ['#1b1c1e', '#8f1d1f', '#1b1c1e', '#24406e', '#1b1c1e', '#8f1d1f', '#5b5f63', '#1b1c1e', '#c7c8c6', '#c7c8c6', '#1b1c1e'];
  spots.forEach(([x, z], i) => bays[i % 4 === 3 || x > 80 ? 'scooter' : 'motorcycle'].push({ x, z, yaw: (x > 80 ? .35 : Math.PI / 2) + (random() - .5) * .5, colour: colours[i] }));
  standBikes(scene, bays, obbs, .03);
}

export function buildNoyyal(scene, tex, q, obbs, kerbs) {
  sand(scene);
  paving(scene, q);
  kerbStones(scene, tex, kerbs);
  garden(scene, q);
  steps(scene, tex);
  fittings(scene);
  bikes(scene, obbs);
  buildNoyyalGate(scene, q, obbs);
  buildNoyyalWorks(scene, q, obbs);
}
