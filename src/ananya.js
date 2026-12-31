import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rod } from './geometry.js';
import { mesh } from './materials.js';
import { canvasMap, gritAndLeaves, GRIT_TILE } from './roadside-textures.js';
import { corrugated, tinted } from './slope-foot.js';
import { ANANYA, POLE, PORCH_LANE } from './nursing-site.js';
import { rng } from './rng.js';

// The blue sheet shed of a sugarcane and coconut shop, its picture stall and the raised
// barrier on the west side of the porch lane, from night photos of December 2026. Sizes and
// spots are estimates.

// The shed and its things are built facing +z, with the origin at the shed's middle, and
// then turned a quarter to face east: local +x is north.
const world = (x, z) => ({ x: ANANYA.x + z, z: ANANYA.z - x });
const turned = (g) => g.rotateY(Math.PI / 2).translate(ANANYA.x, 0, ANANYA.z);
const collider = (x, z, hu, hv, maxY) => ({ ...world(x, z), hu, hv, ux: 0, uz: -1, maxY });
const LEFT = -ANANYA.w / 2, FRONT = ANANYA.d / 2, BACK = -ANANYA.d / 2;
const POST = { x: ANANYA.z - POLE.z, z: POLE.x - ANANYA.x };
const HIGH = 2.4, LOW = 2.28;
const BLUE = '#2f86cf', SHADE = '#1f5f9c', RUST = '#7a4f34';
const ARM = { length: 5.5, rise: 75 * Math.PI / 180, pivot: 1 };

// Trees with thin trunks whose crowns meet over the shed. The first is the thick one
// between the shed and the barrier.
const TREES = [
  { x: LEFT - 2.4, z: .6, s: .95, rot: .8 },
  { x: LEFT + .8, z: FRONT + .65, s: 1.05, rot: 3.9 },
  { x: LEFT - .9, z: -1.1, s: 1, rot: 2.2 },
];

const paint = (g, colour) => tinted(g, () => colour);
const box = (w, h, d, x, y, z, colour) => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), colour);
const bar = (a, b, r, colour, r1 = r, sides = 6) => paint(rod(a, b, r, sides, r1), colour);
const flat = (g) => (g.index ? g.toNonIndexed() : g);
const merged = (parts) => mergeGeometries(parts.map(flat));

// A ribbed sheet from `y0` up, its foot eaten by rust and splashed with dirt.
function sheet(width, height, colour, random) {
  // Troughs are darker, so the ribs read in flat light too.
  const rib = (x) => 1 + .16 * Math.sin(x / .2 * Math.PI * 2);
  const foot = .5, base = new THREE.Color(colour), rust = new THREE.Color(RUST), phase = random() * 6;
  const lower = tinted(corrugated(width, foot, .2, .025), (x, y) => {
    const bite = .5 + .5 * Math.sin(x * 7.3 + phase) * Math.sin(x * 2.1 - phase);
    return base.clone().lerp(rust, Math.max(0, Math.min(.85, (.02 - y) * 2.6 + bite * .45 - .2))).multiplyScalar(rib(x));
  }).translate(0, foot / 2, 0);
  const upper = tinted(corrugated(width, height - foot, .2, .025), (x) => base.clone().multiplyScalar(rib(x) * (.95 + .09 * Math.abs(Math.sin(x * 2.6 + phase)))))
    .translate(0, foot + (height - foot) / 2, 0);
  return merged([lower, upper]);
}

function walls(parts) {
  const random = rng(7301);
  // The front, south to north: ribbed sheet, a door of two smooth leaves and the strip between them.
  parts.push(sheet(3, HIGH, BLUE, random).translate(LEFT + 1.5, 0, FRONT));
  parts.push(box(3, HIGH, .04, LEFT + 4.5, HIGH / 2, FRONT - .02, '#3792da'));
  for (const [u0, u1] of [[3.02, 3.9], [4.24, 5.96]]) {
    const x = LEFT + (u0 + u1) / 2, w = u1 - u0;
    parts.push(box(w - .08, 1.84, .03, x, .98, FRONT + .015, '#3d9be2'));
    for (const side of [-1, 1]) parts.push(box(.04, 1.9, .05, x + side * (w / 2 - .02), .98, FRONT + .025, SHADE));
    parts.push(box(w, .04, .05, x, 1.93, FRONT + .025, SHADE), box(w, .08, .045, x, .07, FRONT + .025, RUST));
  }
  parts.push(box(.04, .16, .04, LEFT + 3.8, 1.05, FRONT + .05, '#3b3a38'));
  // The back and the ends lean with the roof.
  const back = sheet(ANANYA.w, LOW, BLUE, random).rotateY(Math.PI).translate(0, 0, BACK);
  const ends = [-1, 1].map((side) => {
    const g = sheet(ANANYA.d, HIGH, side < 0 ? '#2b7cc2' : BLUE, random).rotateY(side * Math.PI / 2).translate(side * ANANYA.w / 2, 0, 0);
    const at = g.attributes.position;
    for (let i = 0; i < at.count; i++) at.setY(i, at.getY(i) * (LOW + (HIGH - LOW) * (at.getZ(i) - BACK) / ANANYA.d) / HIGH);
    g.computeVertexNormals();
    return g;
  });
  parts.push(back, ...ends);
  const slope = Math.atan2(HIGH - LOW, ANANYA.d);
  parts.push(paint(corrugated(ANANYA.w + .3, ANANYA.d + .3, .2, .025).rotateX(-Math.PI / 2 + slope), '#5f86a6').translate(0, (HIGH + LOW) / 2 + .05, 0));
  // Angle iron at the corners and along the eaves.
  for (const side of [-1, 1]) for (const [z, h] of [[FRONT, HIGH], [BACK, LOW]]) parts.push(box(.07, h, .07, side * ANANYA.w / 2, h / 2, z, SHADE));
  parts.push(box(ANANYA.w + .06, .07, .06, 0, HIGH, FRONT + .02, SHADE), box(ANANYA.w + .06, .07, .06, 0, LOW, BACK - .02, SHADE));
}

// One canvas holds the sign across its top, the poster strip below it on the left and the
// stall's picture board beside that.
const ATLAS = { w: 1024, h: 1024, sign: [0, 0, 1024, 292], poster: [0, 304, 144, 720], red: [160, 304, 640, 704] };
const signMap = () => canvasMap(ATLAS.w, ATLAS.h, (c, random) => {
  const disc = (x, y, rx, ry, colour, turn = 0) => {
    c.fillStyle = colour;
    c.beginPath();
    c.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
    c.fill();
  };
  c.fillStyle = '#e9ecd6';
  c.fillRect(0, 0, 1024, 292);
  c.fillStyle = '#d5e2b4';
  c.fillRect(0, 232, 1024, 60);
  // Coconuts on the left, cane on the right.
  for (const [x, y, r] of [[62, 118, 44], [126, 130, 40], [94, 76, 38]]) {
    disc(x, y, r, r * 1.08, '#5d8a2c');
    disc(x - r * .3, y - r * .3, r * .35, r * .3, '#8cb34a');
  }
  for (let i = 0; i < 4; i++) {
    const x = 905 + i * 28;
    c.strokeStyle = i % 2 ? '#6f9a34' : '#86a83c';
    c.lineWidth = 15;
    c.beginPath();
    c.moveTo(x, 210);
    c.lineTo(x + 14, 40);
    c.stroke();
    for (let k = 1; k < 4; k++) disc(x + 14 * k / 4, 210 - 170 * k / 4, 10, 4, '#4d6b22');
    disc(x + 26, 34, 34, 8, '#4f7f2a', -.6 + i * .3);
  }
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = '#a2261f';
  c.font = 'bold 150px Arial, sans-serif';
  c.fillText('ANANYA', 522, 118);
  c.fillStyle = '#23301f';
  c.font = 'bold 54px Arial, sans-serif';
  c.fillText('SUGARCANE AND COCONUT SHOP', 512, 254);
  c.strokeStyle = '#4c6a2c';
  c.lineWidth = 8;
  c.strokeRect(4, 4, 1016, 284);

  const [px, py, pw, ph] = ATLAS.poster;
  c.fillStyle = '#dce3cf';
  c.fillRect(px, py, pw, ph);
  for (let i = 0; i < 130; i++) {
    const x = px + 20 + random() * (pw - 40), y = py + 20 + random() * (ph - 40), r = 8 + random() * 16;
    disc(x, y, r, r, ['#6e9440', '#a7bd6c', '#4c6e35', '#f2f1e4', '#c8b06a'][Math.floor(random() * 5)]);
  }
  c.fillStyle = '#f1f0e6';
  for (const y of [30, 250, 500]) c.fillRect(px + 14, py + y, pw - 28, 48);
  // The red board of the stall: pale round pictures and no readable words.
  const [rx, ry, rw, rh] = ATLAS.red;
  c.fillStyle = '#b02a27';
  c.fillRect(rx, ry, rw, rh);
  for (const [x, y, r] of [[.3, .24, .17], [.72, .2, .11], [.58, .48, .2], [.2, .56, .1]]) {
    disc(rx + x * rw, ry + y * rh, r * rw, r * rw, '#ecdcc0');
    disc(rx + x * rw, ry + y * rh, r * rw * .55, r * rw * .55, '#d59a62');
  }
  c.fillStyle = '#ecdcc0';
  c.fillRect(rx + 40, ry + rh * .72, rw - 80, 46);
  c.fillRect(rx + 90, ry + rh * .85, rw - 180, 30);
  // Dust over the sign and the strip.
  c.globalAlpha = .13;
  for (let i = 0; i < 70; i++) disc(random() * 1024, random() < .5 ? 250 + random() * 40 : 300 + random() * 724, 4 + random() * 18, 3 + random() * 8, '#6d5538');
  c.globalAlpha = 1;
}, 7302, { repeat: false });

// A flat board showing one region of the sign sheet.
function board([x, y, w, h], width, height) {
  const g = new THREE.PlaneGeometry(width, height), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (x + uv.getX(i) * w) / ATLAS.w, 1 - (y + (1 - uv.getY(i)) * h) / ATLAS.h);
  return g;
}

// A white moulded chair facing +z, its feet at the origin.
function chair(low) {
  const white = '#e9e7df', parts = [box(.44, .035, .42, 0, .44, 0, white)];
  for (const s of [-1, 1]) {
    for (const f of [-1, 1]) parts.push(bar([s * .25, 0, f * .23], [s * .19, .44, f * .18], .022, white, .03, 5));
    parts.push(bar([s * .2, .44, -.19], [s * .19, .84, -.28], .022, white, .022, 5));
    if (!low) parts.push(box(.05, .025, .4, s * .25, .64, -.03, white), bar([s * .23, .44, .15], [s * .25, .64, .14], .018, white));
  }
  parts.push(box(.42, .11, .025, 0, .79, -.27, white));
  if (!low) for (const x of [-.09, 0, .09]) parts.push(box(.05, .3, .018, x, .6, -.235, white));
  return merged(parts);
}

// A tied sack, lumpy and slumped.
function sack(x, z, r, high, colour, seed) {
  const g = new THREE.SphereGeometry(1, 14, 10), at = g.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const px = at.getX(i), py = at.getY(i), pz = at.getZ(i), lump = 1 + .13 * Math.sin(px * 6 + seed) * Math.sin(pz * 7 + py * 5);
    at.setXYZ(i, px * r * lump, Math.max(-.8, py) * high / 2 * lump, pz * r * lump);
  }
  g.computeVertexNormals();
  const base = new THREE.Color(colour);
  return tinted(g, (px, py) => base.clone().multiplyScalar(.85 + .25 * Math.abs(Math.sin(px * 31 + py * 23)))).translate(x, high * .4, z);
}

// The small stall at the north end, with its picture board.
const STALL = { x: ANANYA.w / 2 + .75, z: FRONT - .35, w: 1.1, d: .6 };

function stock(parts, low, obbs) {
  // Sacks of coconut husk by the south end of the shed and against the sheet.
  parts.push(sack(LEFT - .3, FRONT + .75, .42, .55, '#4fa88a', 1.7), sack(LEFT - .15, FRONT + .2, .2, .75, '#cfd0c4', 4.1));
  parts.push(sack(LEFT - .85, FRONT + .55, .26, .4, '#5d9a62', 2.9), sack(LEFT + 2.15, FRONT + .3, .19, .52, '#8fc3a8', 5.3));
  obbs.push({ ...collider(LEFT - .45, FRONT + .55, .65, .5, .5), surface: true });

  const { x, z, w, d } = STALL;
  parts.push(box(w, .85, d, x, .425, z, '#cfc8b8'), box(w + .08, .05, d + .08, x, .875, z, '#8d877b'));
  for (const s of [-1, 1]) for (const f of [-1, 1]) parts.push(box(.05, 2, .05, x + s * (w / 2 - .03), 1, z + f * (d / 2 - .03), '#55585c'));
  parts.push(box(w + .3, .06, d + .4, x, 2.02, z + .08, '#3c4655'), box(w - .1, .5, .04, x, 1.55, z - d / 2 + .05, '#9a5a44'));
  obbs.push(collider(x, z, w / 2, d / 2, 2));

  // White chairs piled at the foot of the barrier.
  const seat = chair(low);
  for (let i = 0; i < 2; i++) parts.push(seat.clone().rotateY(-.4).translate(POST.x + .75, i * .085, POST.z - .15));
  parts.push(seat.clone().rotateX(-.75).rotateY(.5).translate(POST.x + .2, .2, POST.z + .45));
  obbs.push({ ...collider(POST.x + .75, POST.z - .15, .27, .27, .55), surface: true });
}

function litter(parts, low) {
  const random = rng(7303), pick = (list) => list[Math.floor(random() * list.length)];
  // Cut coconut shells, most in front of the ribbed sheet.
  const shell = new THREE.SphereGeometry(1, low ? 6 : 9, low ? 3 : 5, 0, Math.PI * 2, 0, Math.PI * .62);
  for (let i = 0; i < (low ? 16 : 70); i++) {
    const r = .06 + random() * .05, x = LEFT - .4 + random() ** .8 * 3.1, z = FRONT + .15 + random() * .85;
    parts.push(paint(shell.clone().scale(r, r * 1.15, r).rotateX(random() * 2.6 - 1.3).rotateY(random() * 6.3).translate(x, r * .6, z), pick(['#7c8f3f', '#a9a15c', '#8a6b42', '#c9bd93'])));
  }
  if (low) return;
  for (let i = 0; i < 120; i++) {
    const x = LEFT - 4 + random() * 11, z = FRONT + .1 + random() * .9;
    parts.push(paint(new THREE.PlaneGeometry(.04 + random() * .09, .03 + random() * .06).rotateX(-Math.PI / 2).rotateY(random() * 6.3).translate(x, .03 + random() * .02, z), pick(['#e4e2da', '#c5b58a', '#6f8a4a', '#b9bcc0'])));
  }
}

// The west edge of the porch lane at `z`.
function laneEdge(z) {
  const [[ax, az], [bx, bz]] = PORCH_LANE.line;
  return (z > bz ? bx + (ax - bx) * (z - bz) / (az - bz) : bx) - PORCH_LANE.half;
}
// The rubble ends here, short of the bare corner by the front road.
const EDGE = { north: 81.6, south: 94.4 };

// A broken concrete edge keeps the bare soil off the lane.
function rubble(parts, low) {
  const random = rng(7304), stone = new THREE.DodecahedronGeometry(1, 0);
  for (let z = EDGE.north; z < EDGE.south;) {
    const long = .25 + random() * (low ? .9 : .5), high = .08 + random() * .07;
    const tone = ['#9d988d', '#8a857b', '#aaa498'][Math.floor(random() * 3)];
    const x = laneEdge(z + long / 2) - .38 + (random() - .5) * .12;
    parts.push(paint(stone.clone().scale(.13 + random() * .07, high, long * .58).rotateY((random() - .5) * .25).translate(x, high * .55, z + long / 2), tone));
    z += long;
  }
  if (low) return;
  for (let i = 0; i < 90; i++) {
    const r = .02 + random() ** 2 * .07, z = EDGE.north + random() * (EDGE.south - EDGE.north);
    parts.push(paint(stone.clone().scale(r, r * .6, r).rotateY(random() * 6).translate(laneEdge(z) - .55 - random() * .6, r * .4, z), '#948b7a'));
  }
}

function barrier(parts, obbs) {
  const { x, z } = POST, { length, rise, pivot } = ARM, ux = -Math.cos(rise), uy = Math.sin(rise);
  const along = (s, side = 0) => [x + ux * s, pivot + uy * s, z + side];
  // The arm points up and south, over the dirt track that it closes when lowered.
  const count = 13;
  for (let i = 0; i < count; i++) {
    const g = new THREE.BoxGeometry(length / count, .09 - .025 * i / count, .05).rotateZ(-rise).translate(...along((i + .5) * length / count, .1));
    parts.push(paint(g, i % 2 ? '#c4332c' : '#e8e6df'));
  }
  // The short end carries the counterweight.
  parts.push(bar(along(-.55, .1), along(0, .1), .035, '#4a4c4d'));
  parts.push(paint(new THREE.BoxGeometry(.3, .24, .18).rotateZ(-rise).translate(...along(-.48, .1)), '#3d3f40'));
  parts.push(box(.16, pivot + .1, .12, x, (pivot + .1) / 2, z, '#8f9294'), box(.3, .04, .28, x, .02, z, '#77797a'));
  parts.push(bar([x, pivot, z - .09], [x, pivot, z + .16], .03, '#34363a'));
  // A pale cabinet beside the post.
  parts.push(box(.6, .66, .42, x - .55, .33, z - .25, '#cfcdc4'), box(.64, .04, .46, x - .55, .68, z - .25, '#b4b1a8'));
  obbs.push(collider(x, z, .14, .14, 2), { ...collider(x - .55, z - .25, .32, .23, .7), surface: true });
}

// Extra crooked stems round the tree trunks.
function stems(low) {
  const [by, , left] = TREES, parts = [];
  const stem = (tree, dx, dz, high, r) => {
    const spot = (k, up, bend) => [tree.x + dx * k + bend, high * up, tree.z + dz * k - bend * .6];
    const points = [spot(.2, 0, 0), spot(.45, .34, .09), spot(.6, .66, -.07), spot(1, 1, .05)];
    for (let i = 0; i < 3; i++) parts.push(rod(points[i], points[i + 1], r * (1 - i * .2), low ? 5 : 9, r * (.8 - i * .2)));
  };
  stem(by, .12, .05, 3, .19);
  stem(by, -.8, -.3, 3.4, .07);
  stem(by, .7, -.8, 3.1, .055);
  stem(left, .9, .3, 3.3, .08);
  stem(left, -.7, .5, 2.9, .06);
  return merged(parts);
}

function soil(scene) {
  const lane = [EDGE.north, 84, 90, 94, 97.6].map((z) => [laneEdge(z) - .15, z]);
  const edge = [[-219.2, EDGE.north], ...lane, [-219.6, 97.4], [-220.2, 91], [-219.3, 87]];
  const g = new THREE.ShapeGeometry(new THREE.Shape(edge.map(([x, z]) => new THREE.Vector2(x, -z)))).rotateX(-Math.PI / 2).translate(0, .025, 0);
  const at = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, at.getX(i) / GRIT_TILE, at.getZ(i) / GRIT_TILE);
  const material = new THREE.MeshStandardMaterial({ map: gritAndLeaves(), color: '#c9a988', roughness: 1, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
  scene.add(mesh(g, material, { name: 'ananya-soil', cast: false }));
}

export function buildAnanya(scene, tex, q, { obbs }) {
  const low = q.tier === 'low', shed = [], things = [];
  walls(shed);
  scene.add(mesh(turned(merged(shed)), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .6, side: THREE.DoubleSide }), { name: 'ananya-shed' }));
  obbs.push(collider(0, 0, ANANYA.w / 2, ANANYA.d / 2, HIGH));

  const boards = [
    board(ATLAS.sign, 1.8, .51).translate(LEFT + 5.05, 2.14, FRONT + .065),
    board(ATLAS.poster, .34, 1.86).translate(LEFT + 4.07, .96, FRONT + .035),
    board(ATLAS.red, 1, 1.1).translate(STALL.x, .7, STALL.z + STALL.d / 2 + .05),
  ];
  scene.add(mesh(turned(mergeGeometries(boards)), new THREE.MeshStandardMaterial({ map: signMap(), roughness: .7 }), { name: 'ananya-signs', cast: false }));

  stock(things, low, obbs);
  litter(things, low);
  barrier(things, obbs);
  // A thin pipe stands against the sheet.
  things.push(bar([LEFT + .85, 0, FRONT + .45], [LEFT + .9, 2.3, FRONT + .08], .025, '#26282a'));
  // The rubble follows the lane, so it joins after the turn.
  const ground = [turned(merged(things))];
  rubble(ground, low);
  scene.add(mesh(merged(ground), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8, side: THREE.DoubleSide }), { name: 'ananya-things' }));
  scene.add(mesh(turned(stems(low)), new THREE.MeshStandardMaterial({ map: tex.treeBark ?? null, color: '#cdbba6', roughness: .95 }), { name: 'ananya-stems' }));
  soil(scene);
}

export const plantAnanya = () => ({
  trees: TREES.map(({ x, z, ...tree }) => ({ ...tree, ...world(x, z), open: true })),
  trunks: TREES.map(({ x, z }) => ({ ...world(x, z), r: .22 })),
  shrubs: [],
});
