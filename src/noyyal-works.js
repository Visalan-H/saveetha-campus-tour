import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rod } from './geometry.js';
import { mesh } from './materials.js';
import { canvasMap } from './roadside-textures.js';
import { fabricTexture, weaveTexture } from './canteen-textures.js';
import { corrugated, heap, scatter } from './slope-foot.js';
import { painter } from './noyyal-gate.js';
import { rng } from './rng.js';

// Building works round the Noyyal door in the December 2026 night photos: a net shelter over
// the steps, a sheet hoarding, pipe scaffold, a concrete mixer, sand, rubble and a safety
// board. They are temporary, so remove this file and its one call when the works end. What
// stands there is seen. Where it stands, its size and its daylight colour are estimates.
const STEEL = '#4c4e4d';
const SHELTER = { x0: 40.6, x1: 46.7, z0: -156.9, z1: -153.3, h: 3.12 };
// The hoarding is open at both ends, so the ground behind it can still be walked.
const HOARDING = { x0: 15, x1: 34, z: -157.6, h: 3.2 };
const SCAFFOLDS = [{ x0: 49.4, x1: 54.8, h: 16 }, { x0: 29, x1: 34.4, h: 8 }];
const HEAPS = [[27.4, -154.4, 2.1, 1.15, 1.6, '#9b9284'], [32.6, -155.7, 1.5, .8, 1.1, '#8d7456'], [23.6, -155.6, 1.3, .55, 1, '#7f7a70']];
const MIXER = { x: 31.2, z: -152.4, turn: .35 };

const block = (x, y, z, w, h, d) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

// A net or sheet panel between two edges, sagging and ragged, mapped one tile every `tile` metres.
function panel(wide, high, tile, sag, seed) {
  const random = rng(seed), g = new THREE.PlaneGeometry(wide, high, 14, 8), at = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i), y = at.getY(i), edge = Math.abs(y) > high / 2 - .01 ? random() * .1 : 0;
    at.setXYZ(i, x, y - edge * Math.sign(y), sag * (Math.sin(x * 2.7 + seed) * Math.sin(y * 3.3 + 1) + (random() - .5) * .6));
    uv.setXY(i, x / tile, y / tile);
  }
  g.computeVertexNormals();
  return g;
}

// Green net on a pipe frame: a roof before the door and hanging sheets beside it.
function shelter(scene, add, obbs) {
  const { x0, x1, z0, z1, h } = SHELTER, mid = (x0 + x1) / 2;
  for (const x of [x0, x1]) for (const z of [z0 + .3, -155, z1]) {
    add(rod([x, 0, z], [x, h + .1, z], .03), STEEL);
    obbs.push({ x, z, hu: .05, hv: .05, ux: 1, uz: 0 });
  }
  for (const z of [z0 + .3, -155.6, -154.4, z1]) add(rod([x0 - .2, h, z], [x1 + .2, h, z], .025), STEEL);
  for (const x of [x0, x0 + 2.03, x0 + 4.07, x1]) add(rod([x, h, z0], [x, h, z1 + .2], .025), STEEL);
  // Roof first, then the two sides, then a sheet either side of the way in.
  const roof = panel(x1 - x0 + .3, z1 - z0 + .2, .9, .09, 1).rotateX(-Math.PI / 2).translate(mid, h + .06, (z0 + z1) / 2);
  const sheets = [roof];
  for (const [x, high, seed] of [[x0, 2.05, 2], [x1, 1.85, 3]]) {
    sheets.push(panel(z1 - z0 - .5, high, .9, .06, seed).rotateY(Math.PI / 2).translate(x, high / 2 + .08, (z0 + z1) / 2 + .2));
    obbs.push({ x, z: (z0 + z1) / 2 + .2, hu: .05, hv: (z1 - z0 - .5) / 2, ux: 1, uz: 0 });
  }
  for (const [from, to, seed] of [[x0 - 1.8, x0, 4], [x1, x1 + 1.9, 5]]) {
    const x = (from + to) / 2;
    sheets.push(panel(to - from, 1.75, .9, .05, seed).translate(x, .95, z1));
    for (const at of [from, to]) add(rod([at, 0, z1], [at, 2, z1], .025), STEEL);
    for (const y of [.1, 1.85]) add(rod([from, y, z1], [to, y, z1], .018), STEEL);
    obbs.push({ x, z: z1, hu: (to - from) / 2, hv: .05, ux: 1, uz: 0 });
  }
  const draw = typeof document !== 'undefined';
  const cloth = new THREE.MeshStandardMaterial({ map: draw ? fabricTexture() : null, color: '#2f8a62', side: THREE.DoubleSide, transparent: true, opacity: .86, roughness: 1, depthWrite: false });
  scene.add(mesh(mergeGeometries(sheets), cloth, { name: 'noyyal-works-net', cast: false }));
  const cord = new THREE.MeshStandardMaterial({ map: draw ? weaveTexture(.05) : null, color: '#14281f', side: THREE.DoubleSide, alphaTest: .45, roughness: 1 });
  // Only the roof shows its knotted cords, on a finer grid than the cloth.
  const knots = roof.clone().translate(0, .006, 0), uv = knots.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 5, uv.getY(i) * 5);
  scene.add(mesh(knots, cord, { name: 'noyyal-works-cords', cast: false }));
}

// Tall dark ribbed sheets on pale posts, dusty along the foot, with struts behind.
function hoarding(add, obbs) {
  const { x0, x1, z, h } = HOARDING, random = rng(5431), count = Math.round((x1 - x0) / 1.2), wide = (x1 - x0) / count;
  for (let i = 0; i < count; i++) {
    const x = x0 + (i + .5) * wide, high = h + (random() - .5) * .12;
    add(corrugated(wide - .06, high).translate(x, high / 2, z), ['#2b3634', '#26302f', '#323b3a'][i % 3], .2);
    add(corrugated(wide - .06, .3).translate(x, .17, z + .012), '#5a5347', .3);
  }
  for (let i = 0; i <= count; i++) {
    const x = x0 + i * wide;
    add(rod([x, 0, z + .05], [x, h + .15, z + .05], .04), '#a9a99d', .25);
    if (i % 2 === 0) add(rod([x, h * .7, z - .04], [x, 0, z - 1], .025), '#6f706a');
  }
  obbs.push({ x: (x0 + x1) / 2, z, hu: (x1 - x0) / 2, hv: .12, ux: 1, uz: 0 });
}

// Pipe scaffold against the hostel front, two metres a lift, with some planks and braces.
function scaffold(add, obbs, { x0, x1, h }, seed) {
  const random = rng(seed), back = -168.75, front = -167.4, bays = Math.round((x1 - x0) / 1.8), bay = (x1 - x0) / bays;
  const tones = [STEEL, '#66584a', '#5b5e5d'], tone = () => tones[Math.floor(random() * tones.length)];
  for (const z of [back, front]) {
    for (let i = 0; i <= bays; i++) add(rod([x0 + i * bay, 0, z], [x0 + i * bay, h + .4 + random() * .9, z], .042), tone());
    for (let y = 1; y <= h; y++) add(rod([x0 - .2, y, z], [x1 + .2 + random() * .3, y, z], y % 2 ? .024 : .034, 4), tone());
  }
  for (let y = 2; y <= h; y += 2) {
    for (let i = 0; i <= bays; i++) add(rod([x0 + i * bay, y, back], [x0 + i * bay, y, front + .15], .022, 4), tone());
    const i = Math.floor(random() * bays);
    add(block(x0 + (i + .5) * bay, y + .05, (back + front) / 2, bay, .05, .9), '#7a6247', .3);
    add(rod([x0 + i * bay, y - 2, front], [x0 + (i + 1) * bay, y, front], .016, 4), tone());
  }
  obbs.push({ x: (x0 + x1) / 2, z: (back + front) / 2, hu: (x1 - x0) / 2 + .1, hv: (front - back) / 2 + .1, ux: 1, uz: 0 });
}

// A tilting drum on a green frame, with a yellow hand wheel and a raised feed hopper.
function mixer(add, obbs) {
  const { x, z, turn } = MIXER, green = '#3f8a55';
  const put = (g, color, spread) => add(g.rotateY(turn).translate(x, 0, z), color, spread);
  for (const side of [-.55, .55]) {
    put(block(0, .42, side, 2.1, .1, .09), green, .2);
    for (const at of [-.55, .5]) put(rod([at, .42, side], [at * .35, 1.55, side], .045), green, .2);
    put(new THREE.TorusGeometry(.27, .085, 6, 14).translate(-.75, .35, side * 1.25), '#1b1b1b');
    put(new THREE.CylinderGeometry(.09, .09, .08, 8).rotateX(Math.PI / 2).translate(-.75, .35, side * 1.25), '#777067');
  }
  put(block(.95, .22, 0, .1, .44, 1.1), green, .2);
  // The drum is a fat barrel with an open mouth, tipped towards the front.
  const barrel = [[0, -.55], [.4, -.52], [.62, -.15], [.6, .15], [.4, .52], [.34, .52]].map(([r, y]) => new THREE.Vector2(r, y));
  put(new THREE.LatheGeometry(barrel, 18).rotateZ(-.75).translate(.05, 1.02, 0), '#4d5048', .15);
  put(new THREE.CircleGeometry(.34, 14).rotateX(-Math.PI / 2).translate(0, .3, 0).rotateZ(-.75).translate(.05, 1.02, 0), '#17150f');
  put(new THREE.TorusGeometry(.63, .035, 5, 22).rotateX(Math.PI / 2).rotateZ(-.75).translate(.05, 1.02, 0), '#6a5a45');
  put(new THREE.TorusGeometry(.3, .025, 5, 16).translate(-.2, .95, .66), '#c9a434', .2);
  for (let k = 0; k < 3; k++) put(rod([-.2 - .3 * Math.cos(k * 1.05), .95 - .3 * Math.sin(k * 1.05), .66], [-.2 + .3 * Math.cos(k * 1.05), .95 + .3 * Math.sin(k * 1.05), .66], .012), '#c9a434');
  // The hopper widens upwards on its two arms.
  put(new THREE.CylinderGeometry(.66, .32, .55, 4, 1, true).rotateY(Math.PI / 4).translate(-.55, 1.92, 0), '#343733', .2);
  for (const side of [-.3, .3]) put(rod([-.2, 1.4, side * 1.6], [-.55, 1.8, side], .035), green, .2);
  obbs.push({ x, z, hu: 1.1, hv: .75, ux: Math.cos(turn), uz: -Math.sin(turn) });
}

// Sand and spoil heaps, brick bats, broken concrete and a short stack of blocks.
function spoil(scene, add, q, obbs) {
  HEAPS.forEach(([x, z, rx, high, rz, color], i) => {
    add(heap(x, z, rx, high, rz, color, 3 + i * 1.7), color, .05);
    obbs.push({ x, z, hu: rx * .65, hv: rz * .65, ux: 1, uz: 0, maxY: high * .7 });
  });
  const random = rng(5441);
  for (let k = 0; k < 4; k++) for (let i = 0; i < 4 - (k > 1 ? k - 1 : 0); i++) add(block(20.3 + i * .42 + random() * .04, .1 + k * .2, -154.2 + random() * .04, .4, .19, .2), '#9f9b91', .2);
  obbs.push({ x: 20.9, z: -154.2, hu: .85, hv: .12, ux: 1, uz: 0, maxY: .8, surface: true });
  scatter(scene, 'noyyal-works-rubble', new THREE.DodecahedronGeometry(.1, 0), new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true }), { low: 70, mid: 260, high: 380 }[q.tier], (i) => {
    const [x, z, rx, , rz] = HEAPS[i % 3], a = random() * 6.283, d = .8 + random() * .65, k = .25 + random() ** 2 * 1.3;
    return { x: x + Math.cos(a) * rx * d, y: .04, z: Math.max(HOARDING.z + .2, z + Math.sin(a) * rz * d), scale: [k, k * .55, k * .8], tilt: random() - .5, color: ['#9d968a', '#8d7a63', '#b5ac9b', '#8c4a34', '#6e6a62'][Math.floor(random() * 5)] };
  });
}

// The safety board on a pipe frame. Only its two large words are drawn.
function safetyBoard(scene, add, obbs) {
  const x = 55.8, z = -156.4, wide = 1.5, turn = -.25;
  const map = canvasMap(384, 512, (c, r, w, h) => {
    c.fillStyle = '#e4e8e2';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#2f7f86';
    c.fillRect(0, h * .36, w, h * .64);
    c.fillStyle = '#1d3f5c';
    c.textAlign = 'center';
    c.font = 'bold 56px "Nirmala UI", "Noto Sans Tamil", Latha, sans-serif';
    c.fillText('பாதுகாப்பு', w / 2, 76, w - 30);
    c.font = 'bold 54px Arial, sans-serif';
    c.fillText('SAFETY FIRST', w / 2, 150, w - 30);
    for (const [left, color] of [[30, '#d8dcd2'], [214, '#c7d6d2']]) {
      c.fillStyle = color;
      for (let row = 0; row < 5; row++) c.fillRect(left, 222 + row * 46, 90 + r() * 45, 14);
    }
    for (let i = 0; i < 500; i++) {
      c.fillStyle = 'rgba(120,100,70,.14)';
      c.fillRect(r() * w, h - r() ** 2 * h, 1 + r() * 3, 2 + r() * 6);
    }
  }, 5443, { repeat: false });
  const face = new THREE.PlaneGeometry(wide, 2).rotateY(turn).translate(x, 1.35, z);
  scene.add(mesh(face, new THREE.MeshStandardMaterial({ map, color: map ? '#ffffff' : '#2f7f86', roughness: .6, side: THREE.DoubleSide }), { name: 'noyyal-works-board' }));
  for (const at of [-wide / 2 - .03, wide / 2 + .03]) {
    const px = x + at * Math.cos(turn), pz = z - at * Math.sin(turn);
    add(rod([px, 0, pz - .03], [px, 2.45, pz - .03], .028), STEEL);
  }
  obbs.push({ x, z, hu: wide / 2 + .08, hv: .08, ux: Math.cos(turn), uz: -Math.sin(turn) });
}

export function buildNoyyalWorks(scene, q, obbs) {
  const parts = [], add = painter(parts, 5421);
  shelter(scene, add, obbs);
  hoarding(add, obbs);
  SCAFFOLDS.forEach((s, i) => scaffold(add, obbs, s, 5433 + i));
  mixer(add, obbs);
  spoil(scene, add, q, obbs);
  safetyBoard(scene, add, obbs);
  scene.add(mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .82, side: THREE.DoubleSide }), { name: 'noyyal-works' }));
}
