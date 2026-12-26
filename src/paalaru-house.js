import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MeshBuilder, box } from './geometry.js';
import { concreteMaterial, mesh } from './materials.js';
import { canvasMap } from './roadside-textures.js';
import { FrondBuilder, broadleafClump, frondMaterial } from './court-weather.js';
import { rng } from './rng.js';

// The Paalaru Residency house beside the bench grove, after a May 2026 walk that passes its
// south front and its east side. The position fits a March 2026 satellite picture. Sizes
// are estimates, and no photo shows the north and west sides.
export const GROVE_HOUSE = { x0: 114.6, x1: 128.2, z0: -105, z1: -92.6, height: 10.7 };
export const HOUSE_YARD = { x0: 113.4, x1: 129.3, z0: -105.6, z1: -88.4 };
const GATE = { x0: 121.1, x1: 125.9 };
const FLOOR = 3.3;
const WHITE = '#efede9', LILAC = '#b8b1c4', SLATE = '#8c959c', PALE_BLUE = '#b4c1c9', FRAME = '#868990', DARK = '#262b2e', CURTAIN = '#565650', BROWN = '#6b4638', STEEL = '#c6cbcc', IRON = '#2b3231', GOLD = '#c79a3a', TILE = '#9a353b';

// Every painted part shares one mesh, and `color` tints its corners.
function painter() {
  const parts = [];
  const add = (geometry, color) => {
    const g = geometry.index ? geometry.toNonIndexed() : geometry, c = new THREE.Color(color), n = g.attributes.position.count, tint = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(tint, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(tint, 3));
    parts.push(g);
  };
  const block = (color, x0, x1, y0, y1, z0, z1, faces) => add(box(new MeshBuilder(), x0, x1, y0, y1, z0, z1, { faces }).build(), color);
  return { add, block, build: () => mergeGeometries(parts) };
}

// A window set in a deep box that stands off the wall. `face` is south, east, north or west,
// `u` runs along the wall and `on` is where the wall surface lies.
function wallTools({ paint, dark }, detail) {
  const place = (tool, face, on) => (color, u0, u1, y0, y1, out0, out1) => {
    const side = face === 'south' || face === 'east' ? 1 : -1, near = Math.min(on + side * out0, on + side * out1), far = Math.max(on + side * out0, on + side * out1);
    if (face === 'south' || face === 'north') tool.block(color, u0, u1, y0, y1, near, far);
    else tool.block(color, near, far, y0, y1, u0, u1);
  };
  const window = (face, on, u, y, w, h, { deep = .4, frame = FRAME, shade = false, bars = detail } = {}) => {
    const solid = place(paint, face, on), pane = place(dark, face, on), a = u - w / 2, b = u + w / 2;
    pane(DARK, a, b, y, y + h, 0, .03);
    if (deep) for (const [u0, u1, y0, y1] of [[a - .1, a, y - .1, y + h + .1], [b, b + .1, y - .1, y + h + .1], [a, b, y - .1, y], [a, b, y + h, y + h + .1]]) solid(frame, u0, u1, y0, y1, 0, deep);
    if (shade) solid(WHITE, a - .25, b + .25, y + h + .12, y + h + .22, 0, .55);
    pane(CURTAIN, a + .06, a + w * .28, y + .04, y + h - .04, .03, .034);
    for (const at of [a + .03, u, b - .03]) pane('#d8d9d6', at - .025, at + .025, y, y + h, .03, .07);
    pane('#d8d9d6', a, b, y + h * .72, y + h * .72 + .04, .03, .07);
    if (bars) for (let k = 1; k < 6; k++) pane('#8d9294', a, b, y + k * h / 6, y + k * h / 6 + .015, .08, .095);
  };
  return { place, window };
}

function walls({ paint, dark, metal }, detail) {
  const { block } = paint, { place, window } = wallTools({ paint, dark }, detail), { x0, x1, z0, height } = GROVE_HOUSE;
  // From west to east: a wing set back, the block with the name, the balconies, the end wing.
  const wing = -94.4, name = -93.2, fins = -92.6, back = -94.8;
  block(WHITE, x0, x1, 0, height - .6, z0, back);
  block(WHITE, x0, 117.6, 0, height - .6, back, wing);
  block(WHITE, 117.6, 120.5, 0, height - .6, back, name);
  block(WHITE, 125.2, x1, 0, height - .6, back, name);
  for (const x of [120.5, 124.8]) block(WHITE, x, x + .4, FLOOR - .3, height, back, fins);
  // Parapet with a coping.
  for (const [a, b, c, d] of [[x0, x1, z0, z0 + .2], [x0, x0 + .2, z0, wing], [x1 - .2, x1, z0, name], [x0, 117.6, wing - .2, wing], [117.6, 120.5, name - .2, name], [125.2, x1, name - .2, name]]) {
    block(WHITE, a, b, height - .6, height, c, d);
    block('#d3d1cc', a - .05, b + .05, height, height + .07, c - .05, d + .05);
  }
  block('#c9c6bf', x0, x1, height - .62, height - .55, z0, back);
  // Balconies: floor slabs, soffits, doors, plants and four steel rails.
  for (const level of [1, 2]) {
    const y = level * FLOOR;
    block(WHITE, 120.9, 124.8, y - .3, y + .06, back, fins + .1);
    dark.block(BROWN, 121, 121.75, y + .06, y + 2.2, back, back + .05);
    dark.block(BROWN, 124, 124.7, y + .06, y + 2.2, back, back + .05);
    window('south', back, 122.85, y + .1, 1.2, 2.1, { deep: 0, bars: false });
    for (const h of [.32, .56, .8, 1.04]) metal.block(STEEL, 120.9, 124.8, y + h, y + h + .04, fins + .02, fins + .06);
    for (const x of [122.2, 123.5]) metal.block(STEEL, x, x + .05, y, y + 1.04, fins + .01, fins + .07);
  }
  block(WHITE, 120.5, 125.2, height - .55, height, back, fins + .1);
  // Splashed soil stains the foot of the front.
  for (const [a, b, front] of [[x0, 117.6, wing], [117.6, 118, name], [125.2, x1, name]]) block('#a0917c', a, b, .02, .62, front - .1, front + .015);
  // Bands of slate and pale blue between the windows.
  block(SLATE, x0 - .02, 117.62, 2.65, 3.3, wing - .1, wing + .03);
  block(SLATE, 125.6, x1 + .02, 6.1, 6.95, name - .1, name + .03);
  block(SLATE, x1 - .1, x1 + .03, 6.1, 6.95, back, name);
  block(PALE_BLUE, 117.58, 120.5, 6.7, height - .6, name - .1, name + .03);
  for (const [x, w] of [[115.4, .95], [116.8, .95]]) for (const [y, h] of [[1, 1.45], [4.25, 1.5], [7.55, 1.4]]) window('south', wing, x, y, w, h);
  window('south', name, 119.9, 4.6, .6, 1.2, { deep: .12 });
  window('south', name, 119, 7.6, 1.2, 1.2);
  window('south', name, 127, .95, 1.7, 1.6);
  window('south', name, 126.3, 4.2, .75, 1.5);
  window('south', name, 127.7, 4.2, .7, 1.5);
  window('south', name, 126.7, 7.5, 1.6, 1.4);
  // The open garage under the porch, and the front door.
  dark.block('#1c1f21', 120.6, 125.1, .1, 2.75, back, back + .04);
  block(LILAC, 122.7, 123.2, 0, 2.8, back, back + .35);
  dark.block(BROWN, 118.3, 119.4, .3, 2.5, name, name + .06);
  block('#a48d78', 118, 119.7, 0, .28, name, name + .9);
  // The side that faces the benches: lilac ground floor, shaded windows and drain pipes.
  const east = place(paint, 'east', x1);
  east(LILAC, z0, name, .02, 3.32, 0, .02);
  east('#8a8478', z0, name, .02, .4, .02, .025);
  east(WHITE, z0, name, 3.32, 3.42, 0, .06);
  for (const [z, w] of [[-103.6, .9], [-100.4, 1.3], [-97.5, .9], [-94.9, .8]]) for (const [y, h] of [[1.2, 1.35], [4.45, 1.4], [7.7, 1.3]]) window('east', x1, z, y, w, h, { deep: 0, shade: true });
  for (const z of [-102.1, -96.2]) metal.add(new THREE.CylinderGeometry(.055, .055, height - .5, 7).translate(x1 + .1, height / 2 - .2, z), '#b9b6bb');
  for (const [z, w] of [[-103, 1.2], [-99.5, 1.2]]) for (const y of [1, 4.3, 7.6]) window('west', x0, z, y, w, 1.35, { deep: .08, frame: WHITE, shade: true });
  for (const x of [116.6, 120, 123.4, 126.8]) for (const y of [1, 4.3, 7.6]) window('north', z0, x, y, 1.2, 1.35, { deep: .08, frame: WHITE, shade: true });
}

// One slope of pressed clay tiles, from the eave a-b up to the ridge c-d. Rolls run down the
// slope, and each course laps over the one below.
function tiles(paint, a, b, c, d, detail) {
  const length = Math.hypot(b[0] - a[0], b[2] - a[2]), slope = Math.hypot(d[0] - b[0], d[1] - b[1], d[2] - b[2]), columns = Math.ceil(length / (detail ? .075 : .2)), rows = Math.max(2, Math.round(slope / .34)), positions = [];
  const [p, q, r, s] = [a, b, c, d].map((v) => new THREE.Vector3(...v)), left = new THREE.Vector3(), right = new THREE.Vector3();
  const at = (i, v, lap) => {
    left.lerpVectors(p, r, v); right.lerpVectors(q, s, v);
    const spot = left.lerp(right, i / columns);
    return [spot.x, spot.y + [0, .035, .045, .035][i % 4] + lap, spot.z];
  };
  for (let j = 0; j < rows; j++) for (let i = 0; i < columns; i++) {
    const v0 = j / rows, v1 = (j + 1) / rows, A = at(i, v0, .035), B = at(i + 1, v0, .035), C = at(i + 1, v1, 0), D = at(i, v1, 0);
    positions.push(...A, ...B, ...C, ...A, ...C, ...D);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(positions.length / 3 * 2), 2));
  g.computeVertexNormals();
  paint.add(g, TILE);
}

function ridge(paint, from, to) {
  const a = new THREE.Vector3(...from), way = new THREE.Vector3(...to).sub(a), length = way.length();
  paint.add(new THREE.CylinderGeometry(.09, .09, length, 8).translate(0, length / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.normalize())).translate(...from), '#a83b41');
}

// A tiled canopy that leans on the wall, with sloped ends, a white fascia and a flat ceiling.
function canopy({ paint, tile }, { x0, x1, wall, eave, low, high }, detail) {
  const inset = (high - low) * .8, A = [x0, low, eave], B = [x1, low, eave], C = [x0 + inset, high, wall], D = [x1 - inset, high, wall];
  tiles(tile, A, B, C, D, detail);
  tiles(tile, [x0, low, wall], A, C, C, detail);
  tiles(tile, B, [x1, low, wall], D, D, detail);
  ridge(tile, A, C);
  ridge(tile, B, D);
  ridge(tile, C, D);
  paint.block(WHITE, x0 + .04, x1 - .04, low - .27, low + .01, wall, eave - .04);
}

function fence({ paint, metal }, detail, solid) {
  const { x0, x1, z0, z1 } = HOUSE_YARD, step = detail ? .16 : .34;
  const run = (ax, az, bx, bz) => {
    const along = Math.abs(bx - ax) > Math.abs(bz - az), from = along ? ax : az, to = along ? bx : bz, n = Math.round((to - from) / step);
    const bar = (tool, color, u0, u1, y0, y1, half) => along ? tool.block(color, u0, u1, y0, y1, az - half, az + half) : tool.block(color, ax - half, ax + half, y0, y1, u0, u1);
    bar(paint, '#77736a', from, to, 0, .34, .125);
    bar(paint, '#99958b', from, to, .34, .72, .12);
    bar(paint, '#6d6a62', from, to, .72, .8, .15);
    for (const y of [.92, 1.62, 1.86]) bar(metal, IRON, from, to, y, y + .035, .015);
    for (let k = 0; k <= n; k++) {
      const u = from + (to - from) * k / n, x = along ? u : ax, z = along ? az : u;
      metal.block(IRON, x - .009, x + .009, .78, 1.88, z - .009, z + .009, 'nsew');
      if (k % (detail ? 4 : 2)) continue;
      metal.add(new THREE.OctahedronGeometry(.055, 0).scale(.75, 1.5, .75).translate(x, 1.99, z), GOLD);
      if (detail && k < n) for (const side of [.3, .7]) {
        const v = u + step * 4 * side, ring = new THREE.TorusGeometry(.095, .009, 4, 10);
        metal.add((along ? ring : ring.rotateY(Math.PI / 2)).translate(along ? v : ax, 1.745, along ? az : v), IRON);
      }
    }
    solid((ax + bx) / 2, (az + bz) / 2, along ? (to - from) / 2 : .13, along ? .13 : (to - from) / 2);
  };
  run(x0, z0, x0, z1);
  run(x1, z0, x1, z1);
  run(x0, z1, GATE.x0, z1);
  run(GATE.x1, z1, x1, z1);
  // Two tall gate posts, and a leaf with an arched top folded in at each.
  for (const x of [GATE.x0, GATE.x1]) {
    metal.block('#25302e', x - .11, x + .11, 0, 2.15, z1 - .11, z1 + .11);
    metal.block('#1c2423', x - .02, x + .02, .12, .75, z1 - 2, z1 - .12);
    for (let k = 0; k < 13; k++) {
      const z = z1 - .2 - k * .145, top = 1.75 + .35 * Math.sin((k + 2) / 14 * Math.PI);
      metal.block(IRON, x - .01, x + .01, .75, top, z - .01, z + .01, 'nsew');
      metal.add(new THREE.OctahedronGeometry(.045, 0).scale(.7, 1.5, .7).translate(x, top + .06, z), GOLD);
    }
    solid(x, z1 - 1, .06, 1);
  }
}

export function buildPaalaruHouse(scene, tex, q, obbs) {
  const detail = q.tier !== 'low', tools = { paint: painter(), dark: painter(), metal: painter(), tile: painter() }, { x0, x1, z0, z1 } = GROVE_HOUSE;
  const solid = (x, z, hu, hv) => obbs.push({ x, z, hu, hv, ux: 1, uz: 0 });
  walls(tools, detail);
  canopy(tools, { x0: 120.2, x1: 128.7, wall: -92.7, eave: -89.2, low: 2.85, high: 4 }, detail);
  canopy(tools, { x0: 117.3, x1: 120.35, wall: -93.2, eave: -91.7, low: 2.85, high: 3.65 }, detail);
  for (const x of [120.7, 128]) {
    tools.paint.block(LILAC, x - .25, x + .25, 0, 2.6, -89.95, -89.45);
    solid(x, -89.7, .25, .25);
  }
  tools.paint.block('#b27264', 120, 128.6, .015, .05, -94.8, -88.5);
  tools.paint.block('#8e897f', 125.9, 128.9, 0, .22, -92.3, -91.3);
  fence(tools, detail, solid);
  solid((x0 + x1) / 2, (z0 - 94.8) / 2, (x1 - x0) / 2, (-94.8 - z0) / 2);
  for (const [a, b, front] of [[x0, 117.6, -94.4], [117.6, 120.5, -93.2], [125.2, x1, -93.2]]) solid((a + b) / 2, (front - 94.8) / 2, (b - a) / 2, (front + 94.8) / 2);

  const plaster = concreteMaterial(tex, '#ffffff', { paint: true });
  const layers = [
    ['walls', tools.paint, plaster],
    ['openings', tools.dark, new THREE.MeshStandardMaterial({ roughness: .3 })],
    ['ironwork', tools.metal, new THREE.MeshStandardMaterial({ roughness: .5, metalness: .35 })],
    ['tiles', tools.tile, new THREE.MeshStandardMaterial({ roughness: .55, side: THREE.DoubleSide })],
  ];
  for (const [name, tool, material] of layers) {
    material.vertexColors = true;
    scene.add(mesh(tool.build(), material, { name: `grove-house-${name}` }));
  }
  const sign = canvasMap(512, 128, (c, r, w, h) => {
    c.fillStyle = '#17191a'; c.fillRect(0, 0, w, h);
    c.strokeStyle = '#8d8f8f'; c.lineWidth = 3; c.strokeRect(5, 5, w - 10, h - 10);
    c.fillStyle = '#ecebe6'; c.font = '700 40px Georgia, serif'; c.textAlign = 'center';
    c.fillText('PAALARU RESIDENCY', w / 2, 78, w - 40);
  }, 1, { repeat: false });
  scene.add(mesh(new THREE.PlaneGeometry(1.5, .38).translate(118.6, 4.75, -93.14), new THREE.MeshStandardMaterial({ map: sign, roughness: .5 }), { name: 'grove-house-sign', cast: false }));
  // Pots on the balconies and a low bed beside the porch.
  const leaves = new FrondBuilder(), random = rng(1583);
  for (const y of [FLOOR, 2 * FLOOR]) for (const x of [121.9, 123.7, 124.5]) broadleafClump(leaves, x, y + .3, -93.1, .6 + random() * .3, random);
  for (let x = 126.1; x < 128.9; x += detail ? .35 : .8) broadleafClump(leaves, x, .2, -91.8 + random() * .2, .4 + random() * .2, random);
  scene.add(mesh(leaves.build(), frondMaterial(tex.frond), { name: 'grove-house-plants' }));
}
