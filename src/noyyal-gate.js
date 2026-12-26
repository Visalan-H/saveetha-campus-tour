import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { glowAtNight, mesh } from './materials.js';
import { canvasMap, wornConcrete, CONCRETE_TILE } from './roadside-textures.js';
import { scatter } from './slope-foot.js';
import { NOYYAL } from './site.js';
import { rng } from './rng.js';

// The way in to Noyyal beside the brick block: a white grille gate under a red name board,
// a low ramp, a folding barrier and a weedy bush to the west. Sizes are estimates from
// night photos of December 2026. The lamps hide much of the top of the gate.
const { gate, ramp, apron } = NOYYAL;
const WHITE = '#d9d8cf', RED = '#9e2f33';

// Colours a part with a little unevenness, ready to merge with others.
export function painter(parts, seed) {
  const random = rng(seed), color = new THREE.Color();
  return (g, hex, spread = .12) => {
    if (g.index) g = g.toNonIndexed();
    g.deleteAttribute('uv');
    const count = g.attributes.position.count, list = new Float32Array(count * 3);
    color.set(hex).multiplyScalar(1 - spread / 2 + random() * spread);
    for (let i = 0; i < count; i++) color.toArray(list, i * 3);
    parts.push(g.setAttribute('color', new THREE.BufferAttribute(list, 3)));
  };
}

// A round bar from one point to another.
export function rod(a, b, radius, sides = 5) {
  const from = new THREE.Vector3(...a), way = new THREE.Vector3(...b).sub(from), length = way.length();
  const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.normalize());
  return new THREE.CylinderGeometry(radius, radius, length, sides, 1, true).translate(0, length / 2, 0).applyQuaternion(turn).translate(...a);
}

const block = (x, y, z, w, h, d) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

// The closed leaf carries crossing flat bars inside a tube frame.
function leaf(add, x0, x1, z) {
  const low = .12, high = 2.32;
  for (const x of [x0, x1]) add(rod([x, low, z], [x, high, z], .028), WHITE);
  for (const y of [low, 1.15, high]) add(rod([x0, y, z], [x1, y, z], .028), WHITE);
  for (const slope of [1, -1]) for (let c = -2.4; c < 3.6; c += .26) {
    // The line y = low + c + slope * (x - x0), cut to the frame.
    const at = (y) => x0 + (y - low - c) / slope;
    const from = Math.max(x0, Math.min(at(low), at(high))), to = Math.min(x1, Math.max(at(low), at(high)));
    if (to - from > .05) add(rod([from, low + c + slope * (from - x0), z], [to, low + c + slope * (to - x0), z], .011, 3), WHITE);
  }
}

function frame(add, obbs) {
  const { x0, x1, z } = gate, mid = (x0 + x1) / 2, split = x0 + 1.4;
  for (const x of [x0, x1]) {
    add(block(x, 1.6, z, .16, 3.2, .18), WHITE);
    add(block(x, .2, z, .2, .4, .22), '#8f8a7c');
    obbs.push({ x, z, hu: .1, hv: .11, ux: 1, uz: 0 });
  }
  add(block(mid, 3.11, z, x1 - x0 + .16, .18, .2), WHITE);
  // A flat sheet roof over the way in, on two back posts.
  add(block(mid, 3.27, z - .5, x1 - x0 + .5, .09, 1.7), '#b9bcb6');
  for (const x of [x0, x1]) add(rod([x, 0, z - 1.3], [x, 3.25, z - 1.3], .04), WHITE);
  add(rod([split, 0, z], [split, 2.4, z], .045), WHITE);
  leaf(add, x0 + .1, split - .05, z);
  obbs.push({ x: (x0 + split) / 2, z, hu: (split - x0) / 2, hv: .07, ux: 1, uz: 0 });
  // The other leaf stands open, swung back against the sheet fence.
  const open = [];
  leaf(painter(open, 5411), 0, 1.3, 0);
  add(mergeGeometries(open).rotateY(Math.PI / 2).translate(x1 - .12, 0, z - .1), WHITE);
  obbs.push({ x: x1 - .12, z: z - .75, hu: .05, hv: .65, ux: 1, uz: 0 });
}

// Grey sheets inside the gate, on the brick block's side.
function sideFence(add, obbs) {
  const x = gate.x1 + .2, random = rng(5413);
  for (let z = gate.z - .2; z > -137; z -= .9) {
    add(block(x + (random() - .5) * .02, 1.1, z - .45, .04, 2.2, .86), '#8f9594', .2);
    add(block(x - .05, 1.15, z, .06, 2.3, .06), '#6d716f');
  }
  obbs.push({ x, z: (gate.z - 137.2) / 2, hu: .08, hv: (gate.z + 137.2) / 2, ux: 1, uz: 0 });
}

// A poured ramp up to the sill and down again, matching the walk height.
function ramps(add) {
  const { west, east, front, sill, back, top } = ramp;
  const side = new THREE.Shape([[-front, 0], [-sill[0], top], [-sill[1], top], [-back, 0]].map(([u, y]) => new THREE.Vector2(u, y)));
  add(new THREE.ExtrudeGeometry(side, { depth: east - west, bevelEnabled: false }).rotateY(Math.PI / 2).translate(west, .01, 0), '#8d8a82', .05);
}

// A folding tube barrier left leaning beside the ramp, its yellow paint worn.
function barrier(add, obbs) {
  const x = gate.x1 + .05, z = -128.55;
  for (const at of [-.5, .5]) {
    add(rod([x + at, 0, z + .3], [x + at * .9, 1.05, z], .025), '#b9953a', .3);
    add(rod([x + at, 0, z - .25], [x + at * .9, 1.05, z], .025), '#8c7438', .3);
  }
  for (const [y, out] of [[1.05, 0], [.72, .1], [.3, .21]]) add(rod([x - .46, y, z + out], [x + .46, y, z + out], .022), '#c4a043', .3);
  obbs.push({ x, z, hu: .55, hv: .3, ux: 1, uz: 0, maxY: 1.05 });
}

// A castor-like shrub: broad leaves of seven points on thin stems.
const CLUMPS = [[83.1, -131.3, 1.4, 1.9], [85, -131.2, 1.7, 2.5], [86.7, -130.9, 1.35, 1.9], [87.4, -131.8, .8, 1.3], [82.2, -130.6, .7, .9]];
function bush(scene, add, q, obbs) {
  const random = rng(5415);
  add(block(84.7, .05, -131.3, 6.6, .1, 3.2), '#57432f');
  for (let x = 81.4; x < 88; x += .55) add(block(x + .27, .09, -129.65 + (random() - .5) * .04, .52, .2, .16), '#9b968a', .25);
  for (const [x, z, r, h] of CLUMPS) {
    for (let i = 0; i < 12; i++) add(rod([x, 0, z], [x + (random() - .5) * r * 1.6, h * (.55 + random() * .4), z + (random() - .5) * r], .012, 3), '#5d6a34');
  }
  // Dry litter and scraps along the foot.
  for (let i = 0; i < 46; i++) {
    const s = .04 + random() * .08;
    add(block(81.6 + random() * 6.6, .13, -129.95 + random() * .55, s, .015, s * .7), i % 5 ? '#8a7048' : '#c9c6ba', .3);
  }
  obbs.push({ x: 84.8, z: -131.2, hu: 3.3, hv: 1.55, ux: 1, uz: 0 });
  const points = Array.from({ length: 14 }, (_, i) => {
    const a = i * Math.PI / 7, r = i % 2 ? .36 : 1;
    return new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r);
  });
  const blade = new THREE.ShapeGeometry(new THREE.Shape(points)).rotateX(-Math.PI / 2);
  const tones = ['#2f4a1e', '#3b5a24', '#48682a', '#567334', '#2a401b', '#6a7a36'];
  scatter(scene, 'noyyal-gate-bush', blade, new THREE.MeshStandardMaterial({ roughness: .78, side: THREE.DoubleSide }), { low: 800, mid: 1500, high: 2200 }[q.tier], (i) => {
    const [x, z, r, h] = CLUMPS[[0, 1, 1, 2, 1, 0, 2, 3, 4][i % 9]];
    // Most leaves sit near the outside of a clump, and some fill its middle.
    const a = random() * 6.283, up = random(), reach = Math.sqrt(1 - up * up) * (i % 4 ? .7 + random() * .35 : random() * .7);
    return { x: x + Math.cos(a) * r * reach, y: .15 + up * h * (.9 + random() * .15), z: z + Math.sin(a) * r * reach * .85, scale: (q.tier === 'low' ? .23 : .17) + random() * .1, tilt: (random() - .5) * .9, roll: (random() - .5) * .9, color: tones[Math.floor(random() * tones.length)] };
  }, q.tier !== 'low');
}

// Red board, the river name in Tamil and then in English.
function nameBoard() {
  return canvasMap(1024, 192, (c, r, w, h) => {
    c.fillStyle = RED;
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#f3efe8';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = 'bold 96px "Nirmala UI", "Noto Sans Tamil", Latha, sans-serif';
    c.fillText('நொய்யல்', w * .27, h / 2, w * .46);
    c.font = 'bold 100px Arial, sans-serif';
    c.fillText('Noyyal', w * .74, h / 2, w * .42);
    for (let i = 0; i < 700; i++) {
      c.fillStyle = i % 3 ? 'rgba(200,180,150,.14)' : 'rgba(40,10,10,.18)';
      c.fillRect(r() * w, h - r() ** 3 * h, 1 + r() * 4, 1 + r() * 5);
    }
  }, 5417, { repeat: false });
}

function sign(scene) {
  const { x0, x1, z } = gate, mid = (x0 + x1) / 2, width = x1 - x0 - .18, map = nameBoard();
  const face = new THREE.PlaneGeometry(width, .56), faces = mergeGeometries([face.clone().translate(mid, 2.71, z + .04), face.rotateY(Math.PI).translate(mid, 2.71, z - .04)]);
  scene.add(mesh(faces, new THREE.MeshStandardMaterial({ map, color: map ? '#ffffff' : RED, roughness: .55 }), { name: 'noyyal-gate-sign', cast: false }));
  // Light strips round the opening. The photos show the frame lit at night.
  const strips = [block(mid, 2.4, z + .02, width, .04, .09), block(mid, 3.0, z + .02, width, .04, .09), ...[x0 + .1, x1 - .1].map((x) => block(x, 1.3, z + .06, .035, 2.2, .035))];
  scene.add(mesh(mergeGeometries(strips), glowAtNight(new THREE.MeshStandardMaterial({ color: '#e9ecea', emissive: '#f4f8ff', roughness: .4 }), 3.5), { name: 'noyyal-gate-lamps', cast: false }));
}

// Worn concrete from the road up to the gate, as open ground.
function ground(scene) {
  const { x0, x1, z0, z1 } = apron;
  const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, .028, (z0 + z1) / 2);
  const at = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, at.getX(i) / CONCRETE_TILE, at.getZ(i) / CONCRETE_TILE);
  const map = wornConcrete();
  const material = new THREE.MeshStandardMaterial({ map, color: new THREE.Color(map ? '#d5d0c6' : '#857e73').multiplyScalar(1.2), roughness: .96, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
  scene.add(mesh(g, material, { name: 'noyyal-gate-ground', cast: false }));
}

export function buildNoyyalGate(scene, q, obbs) {
  const parts = [], add = painter(parts, 5419);
  ground(scene);
  frame(add, obbs);
  sideFence(add, obbs);
  ramps(add);
  barrier(add, obbs);
  bush(scene, add, q, obbs);
  scene.add(mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8 }), { name: 'noyyal-gate' }));
  sign(scene);
}
