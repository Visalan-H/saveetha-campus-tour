import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MeshBuilder } from './geometry.js';
import { mesh, glowAtNight, finishAfterDay, groundShade } from './materials.js';
import { canvasMap } from './roadside-textures.js';
import { rng } from './rng.js';
import { COLLEGE, PORCH } from './nursing-site.js';

// Saveetha College of Nursing after satellite imagery, a public drone film, porch films and
// night photos of December 2026. Four floors are read from the stair windows. Every size is
// an estimate.
const FLOOR = 3.3, ROOF = 4 * FLOOR, PARAPET = ROOF + 1.1;
const BAY = 3.3, BAYS = 8, PX = 128 / BAY;
// The plaster atlas: plain walls fill the top three quarters, the columns and the porch
// ceiling share the bottom quarter. One wall tile is PLAIN_W by PLAIN_H metres.
const PLAIN_W = 22, PLAIN_H = 15, plainV = (y) => .25 + .75 * y / PLAIN_H;
// Ground in front of the porch, reaching a little onto the lane so the two blend.
const APRON = { x0: -224, x1: -212.2, z0: 55, z1: 81 };
const WHITE = '#e8e6de', SHADE = '#c9c7bf', PINK = '#b9707a', DARK = '#1b2024', GREY = '#8b8d8c';
const TEAL = '#2f9c8c', STEEL = '#a9adb0', WOOD = '#8d7a58', LEAF = '#3e6b31', CLAY = '#9a4a32', RED = '#c32a26', PAVING = '#a59e90';
// COLLEGE points from one corner to the next. A run of more than two points is a curve.
const RUNS = [[0, 1], [1, 12], [12, 13], [13, 14], [14, 16], [16, 17], [17, 18]];
const STAIRS = [2, 3], WEST = [0, 6];
const COURT = { x: -238.5, z: 42, rx: 4.5, rz: 9 };
// The porch faces 30 degrees south of east. Local +x runs to a visitor's right, +z out of the front.
const TURN = Math.PI / 3, HALF = 6.3, BACK = -3.25, FRONT = 3.25, BULGE = 1.1, CEIL = 3.45, FASCIA = 1.55;
const frontAt = (u) => FRONT + BULGE * (1 - (u / HALF) ** 2);
const porchPoint = (u, v) => ({ x: PORCH.x + u * Math.cos(TURN) + v * Math.sin(TURN), z: PORCH.z - u * Math.sin(TURN) + v * Math.cos(TURN) });
const porchBox = (u0, u1, v0, v1, maxY, more) => ({ ...porchPoint((u0 + u1) / 2, (v0 + v1) / 2), hu: (u1 - u0) / 2, hv: (v1 - v0) / 2, ux: Math.cos(TURN), uz: -Math.sin(TURN), maxY, ...more });

// The outline as runs of points about `step` metres apart, each with its distance round it.
function outline(step) {
  let s = 0;
  return RUNS.map(([from, to]) => {
    const knots = Array.from({ length: to - from + 1 }, (_, i) => COLLEGE[(from + i) % COLLEGE.length]).map(([x, z]) => new THREE.Vector3(x, 0, z));
    const curve = knots.length > 2 ? new THREE.CatmullRomCurve3(knots, false, 'centripetal') : new THREE.LineCurve3(...knots);
    const count = knots.length > 2 ? Math.ceil(curve.getLength() / step) : 1;
    const points = curve.getSpacedPoints(count);
    return points.slice(1).map((b, i) => {
      const a = points[i], length = a.distanceTo(b), ux = (b.x - a.x) / length, uz = (b.z - a.z) / length;
      // The outline runs clockwise seen from above, so (uz, -ux) points out of the building.
      const edge = { a, b, length, s, ux, uz, nx: uz, nz: -ux };
      s += length;
      return edge;
    });
  });
}

function wall(builder, { a, b, nx, nz }, y0, y1, u0, u1, v0, v1) {
  const at = (p, y) => new THREE.Vector3(p.x, y, p.z);
  builder.quad([at(a, y0), at(b, y0), at(b, y1), at(a, y1)], new THREE.Vector3(nx, 0, nz), [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
}

function painted(geometry, color) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  const c = new THREE.Color(color), n = g.attributes.position.count, colors = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) colors.set([c.r, c.g, c.b], 3 * i);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

const boxAt = (w, h, d, x, y, z, turn = 0) => new THREE.BoxGeometry(w, h, d).rotateY(turn).translate(x, y, z);
// A box lying along an outline edge, `out` metres proud of the wall, centred `s` metres along it.
function onWall(e, s, y, w, h, d, out) {
  return boxAt(w, h, d, e.a.x + e.ux * s + e.nx * out, y, e.a.z + e.uz * s + e.nz * out, Math.atan2(-e.uz, e.ux));
}

// A soft blot built from four faint ellipses, one inside the next.
function soft(c, x, y, rx, ry, rgb, alpha) {
  c.fillStyle = `rgba(${rgb},${alpha / 4})`;
  for (let k = 4; k > 0; k--) {
    c.beginPath();
    c.ellipse(x, y, rx * (.4 + k * .15), ry * (.4 + k * .15), 0, 0, 7);
    c.fill();
  }
}

// Broad rain stains and patches of newer lime on white plaster.
function weathered(c, r, w, h, count) {
  for (let i = 0; i < count; i++) {
    const rgb = r() > .35 ? '122,118,102' : '255,254,248';
    soft(c, r() * w, r() * h, 8 + r() * 46, 5 + r() * 22, rgb, .08 + r() * .1);
  }
}

// A stain that runs down from a ledge, widest at the top, with a ragged end.
function drip(c, r, x, y, width, long, alpha) {
  for (let i = 0; i < 5; i++) {
    const at = x + (r() - .5) * width, down = long * (.35 + r() * .65);
    soft(c, at, y + down * .4, width * (.07 + r() * .12), down * .6, '105,98,80', alpha * (.5 + r() * .5));
  }
}

// Brown splash off the ground, with an uneven top.
function splash(c, r, w, base, high) {
  for (let x = 0; x < w; x += high * .45) soft(c, x, base, high * (.4 + r() * .4), high * (.35 + r() * .8), '126,96,68', .24 + r() * .18);
}

// One window at (x, y) metres in a wall tile whose floor line is `base` pixels down.
function pane(c, r, x, base, y, w, h) {
  const left = x * PX, top = base - (y + h) * PX, wide = w * PX, tall = h * PX;
  drip(c, r, left + wide / 2, top + tall + 3, wide, 14 + r() * 22, .22);
  c.fillStyle = '#f1efe8';
  c.fillRect(left - 3, top - 3, wide + 6, tall + 7);
  c.fillStyle = ['#343f46', '#2d363c', '#3d4850'][Math.floor(r() * 3)];
  c.fillRect(left, top, wide, tall);
  c.fillStyle = 'rgba(150,170,182,.45)';
  c.fillRect(left + 1, top + tall * .08, wide / 2 - 2, tall * .26);
  if (r() < .35) {
    c.fillStyle = ['rgba(176,150,132,.75)', 'rgba(186,188,170,.7)', 'rgba(128,150,160,.7)'][Math.floor(r() * 3)];
    c.fillRect(left + (r() > .5 ? wide / 2 : 0), top + 2, wide * (.2 + r() * .3), tall * (.5 + r() * .45));
  }
  // An open leaf, seen edge on.
  if (r() < .1) {
    c.fillStyle = '#10161a';
    c.fillRect(left, top, wide / 2, tall);
    c.fillStyle = '#d9d7ce';
    c.fillRect(left + wide * .12, top, 3, tall);
  }
  // Shadow of the wall thickness, then the frame and the dust on the lower rail.
  c.fillStyle = 'rgba(0,0,0,.45)';
  c.fillRect(left, top, wide, 4);
  c.fillRect(left, top, 3, tall);
  c.fillStyle = '#d6d4cc';
  c.fillRect(left + wide / 2 - 1, top, 2.5, tall);
  c.fillRect(left, top + tall * .34, wide, 2);
  c.fillStyle = 'rgba(166,146,112,.5)';
  c.fillRect(left, top + tall - 3, wide, 3);
  c.fillStyle = 'rgba(70,66,54,.3)';
  c.fillRect(left - 3, top + tall + 4, wide + 6, 3);
}

function upperWall(c, r, w, h) {
  c.fillStyle = WHITE;
  c.fillRect(0, 0, w, h);
  weathered(c, r, w, h, 130);
  for (let floor = 1; floor <= 3; floor++) for (let bay = 0; bay < BAYS; bay++) {
    const x = bay * BAY, base = floor * 128;
    drip(c, r, (x + r() * BAY) * PX, base - 128, 18, 30 + r() * 40, .18);
    for (const at of [.25, 1.55]) pane(c, r, x + at, base, .95, 1.1, 1.5);
    c.fillStyle = PINK;
    c.globalAlpha = .65 + r() * .35;
    c.fillRect((x + 2.78) * PX, base - 2.5 * PX, .46 * PX, 1.65 * PX);
    c.globalAlpha = 1;
    soft(c, (x + 3) * PX, base - (1 + r() * 1.3) * PX, .22 * PX, .5 * PX, '232,224,216', r() * .5);
  }
}

function lowerWall(c, r, w, h) {
  c.fillStyle = WHITE;
  c.fillRect(0, 0, w, h);
  weathered(c, r, w, h, 50);
  c.fillStyle = 'rgba(128,120,104,.45)';
  c.fillRect(0, h - .3 * PX, w, .3 * PX);
  splash(c, r, w, h, .3 * PX);
  for (let bay = 0; bay < w / 128; bay++) for (const at of [.45, 1.95]) pane(c, r, bay * BAY + at, h, 1.45, .85, .9);
}

// Glass reflects the sky and plaster does not: roughness comes from the green channel.
const gloss = (floors, bays, windows, y, ww, wh) => (c, r, w, h) => {
  c.fillStyle = '#ffffff';
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#404040';
  for (let floor = 1; floor <= floors; floor++) for (let bay = 0; bay < bays; bay++) for (const at of windows) {
    c.fillRect((bay * BAY + at) * PX, floor * 128 - (y + wh) * PX, ww * PX, wh * PX);
  }
};

// Some rooms are lit after dark, drawn over the panes of the wall tiles.
const lit = (floors, bays, windows, y, ww, wh) => (c, r, w, h) => {
  c.fillStyle = '#000';
  c.fillRect(0, 0, w, h);
  for (let floor = 1; floor <= floors; floor++) for (let bay = 0; bay < bays; bay++) for (const at of windows) {
    if (r() > .3) continue;
    c.fillStyle = r() > .4 ? '#dfeaf2' : '#ffd9a0';
    c.globalAlpha = .55 + r() * .45;
    c.fillRect((bay * BAY + at) * PX, floor * 128 - (y + wh) * PX, ww * PX, wh * PX);
    c.globalAlpha = 1;
  }
};

function glazed(map, roughnessMap, glow, name) {
  const mat = groundShade(new THREE.MeshStandardMaterial({ name, map, roughnessMap, color: map ? '#ffffff' : WHITE, roughness: .92 }), { reach: 1.8, floor: .72 });
  if (!glow) return mat;
  finishAfterDay(mat, { emissiveMap: glow, emissive: '#ffffff' });
  return glowAtNight(mat, 1.5);
}

// Plain lime-washed walls, the porch columns and the porch ceiling. `windows` are the
// stair windows as [metres along the wall tile, sill height].
const plaster = (windows) => (c, r) => {
  const px = 1024 / PLAIN_W, py = 768 / PLAIN_H, at = (y) => 768 - y * py;
  c.fillStyle = '#e6e3da';
  c.fillRect(0, 0, 1024, 1024);
  weathered(c, r, 1024, 768, 190);
  for (let floor = 1; floor <= 4; floor++) {
    c.fillStyle = 'rgba(110,104,90,.2)';
    c.fillRect(0, at(floor * FLOOR), 1024, 2.5);
    for (let x = r() * 60; x < 1024; x += 40 + r() * 90) drip(c, r, x, at(floor * FLOOR), 12 + r() * 16, 18 + r() * 46, .13);
  }
  for (const [s, y] of windows) drip(c, r, s * px, at(y), 1.3 * px, 1.2 * py, .24);
  splash(c, r, 1024, 768, .42 * py);
  c.strokeStyle = 'rgba(96,90,78,.2)';
  c.lineWidth = 1;
  for (let i = 0; i < 16; i++) {
    let x = r() * 1024, y = r() * 740;
    c.beginPath();
    c.moveTo(x, y);
    for (let k = 0; k < 5; k++) c.lineTo(x += (r() - .5) * 22, y += 5 + r() * 14);
    c.stroke();
  }

  // Columns: a paint line at waist height, scuffs, chips and a dirty foot.
  c.fillStyle = '#e6e3da';
  c.fillRect(0, 768, 1024, 256);
  const foot = 1024, up = (y) => foot - y * 256 / CEIL;
  for (let i = 0; i < 24; i++) soft(c, r() * 512, up(r() * CEIL), 12 + r() * 40, 8 + r() * 30, '122,116,100', .07 + r() * .08);
  c.fillStyle = 'rgba(104,98,86,.4)';
  c.fillRect(0, up(1.1), 512, 2);
  for (let i = 0; i < 60; i++) {
    c.fillStyle = `rgba(84,72,58,${.25 + r() * .4})`;
    c.fillRect(r() * 512, up(r() * r() * 2.6), 2 + r() * 5, 1 + r() * 2);
  }
  splash(c, r, 512, foot, 22);
  c.fillStyle = 'rgba(92,74,56,.55)';
  c.fillRect(0, foot - 4, 512, 4);

  // Ceiling: warmer and darker than the walls, with a few damp rings.
  c.fillStyle = '#d5d0c4';
  c.fillRect(512, 768, 512, 256);
  for (let i = 0; i < 30; i++) soft(c, 560 + r() * 416, 800 + r() * 192, 8 + r() * 36, 5 + r() * 22, '138,124,98', .08 + r() * .14);
};

function roofCoat(c, r, w, h) {
  c.fillStyle = '#dedcd4';
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 70; i++) soft(c, r() * w, r() * h, 6 + r() * 34, 4 + r() * 18, r() > .5 ? '130,108,72' : '105,108,104', .03 + r() * .09);
}

// Dark red-brown floor tiles, about .2 m square, in pale grout.
function tiles(c, r) {
  c.fillStyle = '#7c6b62';
  c.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 8; x++) for (let y = 0; y < 8; y++) {
    const k = .84 + r() * .3;
    c.fillStyle = `rgb(${Math.round(86 * k)},${Math.round(49 * k)},${Math.round(45 * k)})`;
    c.fillRect(x * 32 + 1, y * 32 + 1, 30.4, 30.4);
  }
  for (let i = 0; i < 24; i++) soft(c, r() * 256, r() * 256, 10 + r() * 30, 8 + r() * 20, '178,156,124', .07 + r() * .12);
}

// Door and porch windows: a dim room behind, the sky across the glass and dust below.
function glassRoom(c, r) {
  c.fillStyle = '#26302f';
  c.fillRect(0, 0, 512, 512);
  soft(c, 130, 90, 120, 60, '150,166,160', .5);
  soft(c, 390, 130, 90, 110, '120,104,86', .5);
  c.fillStyle = 'rgba(16,14,12,.55)';
  c.fillRect(40, 250, 180, 134);
  c.fillRect(300, 210, 70, 174);
  for (let i = 0; i < 3; i++) {
    c.fillStyle = `rgba(196,214,222,${.08 + i * .03})`;
    c.beginPath();
    const x = 60 + i * 150;
    c.moveTo(x, 0); c.lineTo(x + 50 + i * 12, 0); c.lineTo(x - 70, 512); c.lineTo(x - 130, 512);
    c.fill();
  }
  for (let x = 0; x < 512; x += 24) {
    soft(c, x, 384, 30, 10 + r() * 16, '168,148,112', .3);
    soft(c, x, 512, 30, 8 + r() * 12, '168,148,112', .3);
  }
}

// The paving of the lane carried on to the porch: pale dust, sun patches, tyre lines
// and leaf litter. It is drawn in world metres and frays out at its edges.
function forecourt(c, r, w, h) {
  const { x0, x1, z0, z1 } = APRON;
  c.clearRect(0, 0, w, h);
  c.save();
  c.scale(w / (x1 - x0), h / (z1 - z0));
  c.translate(-x0, -z0);
  const dot = (x, z, rx, rz, turn = 0) => { c.beginPath(); c.ellipse(x, z, rx, rz, turn, 0, 7); c.fill(); };
  c.fillStyle = '#ae9f85';
  c.fillRect(x0 + 1.1, z0 + 3, x1 - x0 - 3.6, z1 - z0 - 5);
  for (let i = 0; i < 760; i++) {
    const x = x0 + .5 + r() * (x1 - x0 - 1), z = z0 + 1.2 + r() * (z1 - z0 - 2.4);
    const edge = Math.min(x - x0 - .5, (x1 - .2 - x) * .8, (z - z0 - 1.2) / 2.5, (z1 - 1.2 - z) / 1.6);
    if (edge > 1.1) continue;
    soft(c, x, z, .25 + r() * .6, .2 + r() * .5, '168,155,131', Math.min(1, .25 + edge));
  }
  for (let i = 0; i < 70; i++) soft(c, x0 + 1.4 + r() * (x1 - x0 - 3.4), z0 + 3 + r() * (z1 - z0 - 6), .4 + r() * 1.2, .3 + r() * .9, r() > .5 ? '190,174,142' : '138,126,104', .25 + r() * .25);
  c.fillStyle = 'rgba(88,80,66,.3)';
  for (let i = 0; i < 2600; i++) dot(x0 + 1 + r() * (x1 - x0 - 2.4), z0 + 2.5 + r() * (z1 - z0 - 5), .012 + r() * .025, .012 + r() * .02);
  c.fillStyle = 'rgba(208,198,176,.4)';
  for (let i = 0; i < 1400; i++) dot(x0 + 1 + r() * (x1 - x0 - 2.4), z0 + 2.5 + r() * (z1 - z0 - 5), .012 + r() * .02, .012 + r() * .016);
  // Sun through the leaves.
  for (let i = 0; i < 230; i++) soft(c, x0 + 2 + r() * (x1 - x0 - 3.5), z0 + 4 + r() * (z1 - z0 - 7), .12 + r() * .34, .09 + r() * .24, '242,220,174', .28 + r() * .42);
  // Two pairs of worn wheel tracks swinging in from the lane.
  for (const [from, bend, to] of [[[-212.4, 58], [-217.5, 66], [-214, 78.5]], [[-212.6, 61], [-216, 69], [-212.4, 76]]]) for (const off of [-.62, .62]) {
    for (const [width, rgba] of [[.34, 'rgba(96,86,70,.07)'], [.16, 'rgba(82,72,58,.09)']]) {
      c.strokeStyle = rgba;
      c.lineWidth = width;
      c.beginPath();
      c.moveTo(from[0] + off, from[1]);
      c.quadraticCurveTo(bend[0] + off, bend[1], to[0] + off, to[1]);
      c.stroke();
    }
  }
  // Damp dust and leaves gather along the porch tiles and round the columns.
  const edge = [];
  for (let u = -HALF - .2; u <= HALF + .2; u += .35) edge.push(porchPoint(u, frontAt(Math.max(-HALF, Math.min(HALF, u))) + .42));
  for (const p of edge) soft(c, p.x, p.z, .34, .34, '96,78,60', .34);
  const colours = ['#8a6a34', '#a98f45', '#6e5530', '#b7a257', '#7d5f3a'];
  const leaf = (x, z) => { c.fillStyle = colours[Math.floor(r() * colours.length)]; dot(x, z, .05 + r() * .05, .022 + r() * .022, r() * 3.1); };
  for (const p of edge) for (let i = 0; i < 3; i++) leaf(p.x + (r() - .3) * .7, p.z + (r() - .3) * .7);
  for (let i = 0; i < 340; i++) leaf(x0 + 1.4 + r() * (x1 - x0 - 3.2), z0 + 3 + r() * (z1 - z0 - 6));
  c.restore();
}

// The sign atlas is 1024 x 1024: the fascia in two rows, then the door letters, a notice
// frame and the red cross board.
const SIGN_FACE = "Optima, Candara, 'Gill Sans', 'Trebuchet MS', sans-serif";

// Three hexagon pictures of nurses at work, soft and out of focus.
function portraits(c) {
  for (const [x, y, ground, cloth] of [[140, 112, '#e7efec', '222,126,112'], [322, 72, '#cfe4e6', '96,140,158'], [308, 196, '#e4e9e2', '132,148,160']]) {
    const hex = (k) => {
      c.beginPath();
      for (let i = 0; i < 6; i++) c.lineTo(x + k * Math.cos(i * Math.PI / 3), y + k * .93 * Math.sin(i * Math.PI / 3));
      c.closePath();
    };
    c.save();
    c.fillStyle = '#f4f6f3';
    hex(106);
    c.fill();
    c.fillStyle = ground;
    hex(99);
    c.fill();
    c.clip();
    // Ward furniture out of focus, then a nurse in white bent over a patient. No face.
    soft(c, x - 40, y - 52, 46, 30, '150,176,178', .9);
    soft(c, x + 70, y - 8, 26, 60, '138,152,160', .9);
    soft(c, x - 6, y + 74, 100, 26, '150,158,150', 1);
    soft(c, x + 26, y + 46, 46, 62, '253,253,251', 3);
    soft(c, x + 52, y + 36, 13, 44, '128,144,154', 1.2);
    soft(c, x + 8, y + 30, 11, 34, '148,160,168', .9);
    soft(c, x + 16, y - 24, 23, 24, '52,40,36', 2);
    soft(c, x + 9, y - 12, 14, 14, '164,120,98', .9);
    soft(c, x + 15, y - 44, 22, 9, '246,246,244', 2);
    soft(c, x - 36, y + 42, 50, 20, cloth, 2);
    soft(c, x - 68, y + 30, 14, 13, '128,92,76', 1.2);
    soft(c, x - 16, y + 30, 28, 8, '168,124,100', 1.4);
    soft(c, x - 44, y + 54, 56, 14, '236,240,238', 1.6);
    c.restore();
  }
}

// The whole fascia, 2048 x 256.
function fascia(c, r) {
  c.fillStyle = TEAL;
  c.fillRect(0, 0, 2048, 256);
  for (let i = 0; i < 60; i++) soft(c, r() * 2048, r() * 256, 40 + r() * 130, 20 + r() * 60, r() > .5 ? '190,232,222' : '20,70,64', .05 + r() * .08);
  portraits(c);
  // Two curled flames on a green leaf.
  c.fillStyle = '#e8892c';
  c.beginPath();
  c.moveTo(556, 22);
  c.bezierCurveTo(652, 70, 660, 190, 570, 208);
  c.bezierCurveTo(470, 206, 462, 108, 530, 66);
  c.bezierCurveTo(506, 128, 520, 172, 562, 182);
  c.bezierCurveTo(612, 140, 600, 70, 556, 22);
  c.fill();
  c.fillStyle = '#f4b44a';
  c.beginPath();
  c.moveTo(560, 78);
  c.bezierCurveTo(606, 112, 604, 160, 566, 180);
  c.bezierCurveTo(530, 160, 530, 118, 560, 78);
  c.fill();
  c.fillStyle = '#8fc43f';
  c.beginPath();
  c.moveTo(512, 214); c.quadraticCurveTo(560, 204, 612, 214); c.quadraticCurveTo(562, 250, 512, 214);
  c.fill();
  c.fillStyle = '#ffffff';
  c.textBaseline = 'alphabetic';
  c.textAlign = 'left';
  c.font = `78px ${SIGN_FACE}`;
  c.fillText('SAVEETHA COLLEGE OF NURSING', 660, 122, 1170);
  c.fillStyle = '#e8a04a';
  c.fillRect(662, 140, 1166, 4);
  c.fillStyle = '#ffffff';
  c.font = `44px ${SIGN_FACE}`;
  c.fillText('Approved by Indian Nursing Council', 870, 194, 650);
  c.font = `30px ${SIGN_FACE}`;
  c.fillText('Nurse to Excel', 1640, 200, 180);
  c.fillStyle = '#e9ecf2';
  c.beginPath(); c.arc(1900, 126, 54, 0, 7); c.fill();
  c.fillStyle = '#2b4a8c';
  c.beginPath(); c.arc(1900, 126, 43, 0, 7); c.fill();
  c.fillStyle = '#e9ecf2';
  c.textAlign = 'center';
  c.font = `52px ${SIGN_FACE}`;
  c.fillText('A+', 1994, 144, 70);
  // Printed flex: seams, road dust running off the lower edge and a thin metal frame.
  for (const x of [455, 910, 1365, 1820]) {
    c.fillStyle = 'rgba(255,255,255,.16)';
    c.fillRect(x, 0, 2, 256);
    c.fillStyle = 'rgba(0,30,26,.2)';
    c.fillRect(x + 2, 0, 2, 256);
  }
  for (let x = 6; x < 2048; x += 9 + r() * 22) soft(c, x, 254, 9 + r() * 20, 5 + r() * r() * 30, '74,70,52', .1 + r() * .2);
  c.fillStyle = '#b9bcba';
  for (const [x, y, w, h] of [[0, 0, 2048, 5], [0, 251, 2048, 5], [0, 0, 6, 256], [2042, 0, 6, 256]]) c.fillRect(x, y, w, h);
}

function sign(c, r) {
  // Both rows draw the whole fascia with the same dice, each clipped to its half.
  for (const half of [0, 1]) {
    c.save();
    c.beginPath(); c.rect(0, half * 256, 1024, 256); c.clip();
    c.translate(-half * 1024, half * 256);
    fascia(c, rng(202));
    c.restore();
  }
  // The side face as a walk film shows it, with a square "29" mark.
  c.translate(0, 768);
  c.fillStyle = TEAL;
  c.fillRect(0, 0, 1024, 256);
  for (let i = 0; i < 30; i++) soft(c, r() * 1024, r() * 256, 40 + r() * 100, 20 + r() * 60, r() > .5 ? '190,232,222' : '20,70,64', .05 + r() * .08);
  c.fillStyle = '#f2f4f1';
  c.fillRect(110, 46, 150, 150);
  c.fillStyle = TEAL;
  c.textAlign = 'center';
  c.textBaseline = 'alphabetic';
  c.font = `bold 96px ${SIGN_FACE}`;
  c.fillText('29', 185, 154, 130);
  for (let x = 6; x < 1024; x += 9 + r() * 22) soft(c, x, 254, 9 + r() * 20, 5 + r() * r() * 30, '74,70,52', .1 + r() * .2);
  c.fillStyle = '#b9bcba';
  for (const [x, y, w, h] of [[0, 0, 1024, 5], [0, 251, 1024, 5], [0, 0, 6, 256], [1018, 0, 6, 256]]) c.fillRect(x, y, w, h);
  c.translate(0, -256);
  c.fillStyle = '#121416';
  c.fillRect(0, 0, 512, 256);
  c.fillStyle = '#f4f4f0';
  c.textAlign = 'center';
  c.textBaseline = 'alphabetic';
  c.font = `bold 150px ${SIGN_FACE}`;
  c.fillText('SCON', 256, 180, 420);
  c.fillStyle = '#3b3128';
  c.fillRect(512, 0, 200, 256);
  c.fillStyle = '#eee9da';
  c.fillRect(526, 14, 172, 228);
  c.fillStyle = '#c07a2c';
  c.beginPath(); c.ellipse(612, 66, 20, 30, 0, 0, 7); c.fill();
  c.fillStyle = '#55524a';
  for (let i = 0; i < 9; i++) c.fillRect(548 + r() * 14, 116 + i * 13, 100 + r() * 28, 4);
  // Red cross board by the walk.
  c.fillStyle = '#f2f1ec';
  c.fillRect(768, 0, 224, 256);
  c.fillStyle = RED;
  c.fillRect(854, 78, 52, 132);
  c.fillRect(814, 118, 132, 52);
  c.font = `bold 27px ${SIGN_FACE}`;
  c.fillText('YOUTH RED CROSS', 880, 46, 205);
}

// A vertical rectangle facing porch +z, showing the atlas pixels [x, y, w, h] of a
// `size` pixel square atlas.
function card(w, h, x, y, z, [px, py, pw, ph], size = 1024) {
  const g = new THREE.PlaneGeometry(w, h).translate(x, y, z), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (px + uv.getX(i) * pw) / size, 1 - (py + (1 - uv.getY(i)) * ph) / size);
  return g;
}

// A flat slab over the porch plan, its front edge following the curve `out` metres proud.
function porchSlab(y, out) {
  const points = [new THREE.Vector2(-HALF - out, -BACK)];
  for (let i = 0; i <= 16; i++) {
    const u = -HALF + i * HALF / 8;
    points.push(new THREE.Vector2(u * (1 + out / HALF), -(frontAt(u) + out)));
  }
  points.push(new THREE.Vector2(HALF + out, -BACK));
  return new THREE.ShapeGeometry(new THREE.Shape(points)).rotateX(-Math.PI / 2).translate(0, y, 0);
}

function building(runs, q, solid) {
  const low = q.tier === 'low', upper = new MeshBuilder(), lower = new MeshBuilder(), plain = new MeshBuilder(), tile = BAY * BAYS;
  const random = rng(2197), faded = new THREE.Color(PINK), bleached = new THREE.Color('#c6aaa6');
  runs.forEach((edges, run) => {
    const stair = STAIRS.includes(run), back = WEST.includes(run);
    for (const e of edges) {
      const u0 = e.s / tile, u1 = (e.s + e.length) / tile;
      if (stair || back) {
        wall(plain, e, 0, ROOF + .2, e.s / PLAIN_W, (e.s + e.length) / PLAIN_W, plainV(0), plainV(ROOF + .2));
      } else {
        wall(lower, e, 0, FLOOR, u0 * 2, u1 * 2, 0, 1);
        wall(upper, e, FLOOR, ROOF, u0, u1, 0, 1);
      }
      const top = stair ? PARAPET + .5 : PARAPET;
      solid(onWall(e, e.length / 2, (ROOF + top) / 2, e.length + .12, top - ROOF, .22, 0), WHITE);
      solid(onWall(e, e.length / 2, top + .025, e.length + .14, .05, .3, 0), SHADE);
      if (stair || back) continue;
      for (let floor = 1; floor <= 3; floor++) solid(onWall(e, e.length / 2, floor * FLOOR + 2.62, e.length + .14, .11, .5, .2), WHITE);
      solid(onWall(e, e.length / 2, FLOOR, e.length + .1, .22, .24, .06), SHADE);
    }
    if (low || stair || back) return;
    // Pink fins stand on the panels of the wall tile, and hoods over the ground windows.
    const first = edges[0].s, last = edges.at(-1).s + edges.at(-1).length;
    for (const e of edges) {
      const along = (offset, place) => {
        for (let s = Math.ceil((e.s - offset) / BAY) * BAY + offset; s < e.s + e.length; s += BAY) {
          if (s > first + .4 && s < last - .4) place(s - e.s);
        }
      };
      along(3.01, (s) => {
        for (let floor = 1; floor <= 3; floor++) solid(onWall(e, s, floor * FLOOR + 1.7, .46, 1.7, .22, .1), faded.clone().lerp(bleached, random()));
      });
      // Head, sill and jambs stand proud of each pane, so the glass reads as set back.
      for (const offset of [.8, 2.1]) along(offset, (s) => {
        for (let floor = 1; floor <= 3; floor++) {
          const sill = floor * FLOOR + .95;
          solid(onWall(e, s, sill - .05, 1.24, .07, .17, .07), SHADE);
          solid(onWall(e, s, sill + 1.56, 1.2, .08, .15, .06), WHITE);
          for (const side of [-.58, .58]) solid(onWall(e, s + side, sill + .75, .07, 1.52, .12, .05), WHITE);
        }
      });
      for (const offset of [.875, 2.375]) along(offset, (s) => {
        solid(onWall(e, s, 2.45, 1.15, .09, .4, .18), WHITE);
        solid(onWall(e, s, 1.4, 1, .07, .2, .08), SHADE);
      });
    }
  });
  // Stair windows, one to a floor, on both faces of the pointed end.
  for (const run of STAIRS) {
    const [e] = runs[run], s = run === 2 ? e.length * .7 : e.length * .5;
    for (let floor = 0; floor < 4; floor++) {
      solid(onWall(e, s, floor * FLOOR + 1.9, 1.15, .75, .08, .02), DARK);
      solid(onWall(e, s, floor * FLOOR + 2.36, 1.4, .1, .45, .2), WHITE);
      solid(onWall(e, s, floor * FLOOR + 1.45, 1.3, .08, .22, .1), SHADE);
    }
  }
  return { upper, lower, plain };
}

function roof(runs, q, solid, upper) {
  const shape = new THREE.Shape(runs.flat().map((e) => new THREE.Vector2(e.a.x, -e.a.z)));
  const sides = q.tier === 'low' ? 14 : 28;
  const oval = Array.from({ length: sides }, (_, i) => {
    const t = i / sides * Math.PI * 2;
    return new THREE.Vector3(COURT.x + COURT.rx * Math.cos(t), 0, COURT.z + COURT.rz * Math.sin(t));
  });
  shape.holes.push(new THREE.Path(oval.map((p) => new THREE.Vector2(p.x, -p.z))));
  const top = new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2).translate(0, ROOF, 0), p = top.attributes.position;
  for (let i = 0; i < p.count; i++) top.attributes.uv.setXY(i, p.getX(i) / 24, p.getZ(i) / 24);
  // The open court in the round end, with windows looking into it.
  let s = 0;
  oval.forEach((a, i) => {
    const b = oval[(i + 1) % oval.length], length = a.distanceTo(b), ux = (b.x - a.x) / length, uz = (b.z - a.z) / length;
    const e = { a, b, length, ux, uz, nx: -uz, nz: ux };
    wall(upper, e, FLOOR, ROOF, s / (BAY * BAYS), (s + length) / (BAY * BAYS), 0, 1);
    solid(onWall(e, length / 2, ROOF + .3, length + .08, .6, .2, 0), WHITE);
    s += length;
  });
  solid(new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2).scale(COURT.rx, 1, COURT.rz).translate(COURT.x, FLOOR, COURT.z), GREY);
  // Stair heads and the raised strips across the roof.
  for (const [x, z, w, d, h, turn] of [[-231, 56, 3.4, 4, 2.6, .5], [-226, 79, 4.2, 3.6, 2.8, .72], [-247, 57, 5, 4, 2.4, 0]]) {
    solid(boxAt(w, h, d, x, ROOF + h / 2, z, turn), WHITE);
    solid(boxAt(w + .4, .14, d + .4, x, ROOF + h + .07, z, turn), SHADE);
    solid(boxAt(1.1, .5, .1, x + Math.sin(turn) * d / 2, ROOF + h - .8, z + Math.cos(turn) * d / 2, turn), DARK);
  }
  for (const [x, z, long, turn] of [[-244, 26.5, 16, -.12], [-248, 38, 20, 0], [-248, 45, 20, 0], [-241, 80, 24, .5]]) solid(boxAt(long, .3, .5, x, ROOF + .15, z, turn), SHADE);
  return top;
}

function porch(q, solid) {
  const low = q.tier === 'low';
  // Parts below are in porch space and turned into place together.
  const place = (g) => g.rotateY(TURN).translate(PORCH.x, 0, PORCH.z);
  const add = (g, color) => solid(place(g), color);
  const plain = [], glass = [];
  // Moves a geometry's uvs into one region of the plaster atlas.
  const region = (g, uv) => {
    const out = g.index ? g.toNonIndexed() : g, at = out.attributes.uv;
    for (let i = 0; i < at.count; i++) at.setXY(i, ...uv(at.getX(i), at.getY(i)));
    plain.push(place(out));
  };
  for (const u of [-5.6, 5.6]) for (const v of [frontAt(u) - .4, -2.75]) {
    region(new THREE.CylinderGeometry(.27, .27, CEIL, low ? 10 : 18, 1, true).translate(u, CEIL / 2, v), (x, y) => [x * .5, y * .25]);
  }
  region(flip(porchSlab(CEIL, 0)), (x, y) => [.75 + x / 34, .125 + y / 100]);
  const front = new MeshBuilder();
  front.quad([[-HALF, 0], [2.3, 0], [2.3, CEIL], [-HALF, CEIL]].map(([u, y]) => new THREE.Vector3(u, y, BACK + .012)), new THREE.Vector3(0, 0, 1),
    [[0, plainV(0)], [8.6 / PLAIN_W, plainV(0)], [8.6 / PLAIN_W, plainV(CEIL)], [0, plainV(CEIL)]]);
  plain.push(place(front.build()));
  add(porchSlab(CEIL + .75, 0), SHADE);
  for (const v of [-1.2, 1.4]) add(boxAt(2 * HALF, .22, .3, 0, CEIL - .11, v), WHITE);
  for (const u of [-5.6, 0, 5.6]) add(boxAt(.3, .2, frontAt(u) - BACK, u, CEIL - .1, (frontAt(u) + BACK) / 2), WHITE);
  // Side faces of the roof edge: white on the left, the teal carries round the right.
  for (const [side, color] of [[-1, WHITE], [1, TEAL]]) add(boxAt(.14, FASCIA, frontAt(HALF) - BACK, side * HALF, CEIL + FASCIA / 2, (frontAt(HALF) + BACK) / 2), color);
  const flank = card(frontAt(HALF) - BACK, FASCIA, 0, 0, 0, [0, 768, 1024, 256]).rotateY(Math.PI / 2).translate(HALF + .075, CEIL + FASCIA / 2, (frontAt(HALF) + BACK) / 2);
  const face = new MeshBuilder(), steps = low ? 10 : 24;
  for (let i = 0; i < steps; i++) {
    const [u0, u1] = [i, i + 1].map((k) => -HALF + 2 * HALF * k / steps);
    const [v0, v1] = [frontAt(u0), frontAt(u1)];
    const normal = new THREE.Vector3(v0 - v1, 0, u1 - u0).normalize();
    const at = (u, v, y) => new THREE.Vector3(u, y, v);
    face.quad([at(u0, v0, CEIL), at(u1, v1, CEIL), at(u1, v1, CEIL + FASCIA), at(u0, v0, CEIL + FASCIA)], normal,
      (() => {
        const row = i < steps / 2 ? 0 : 1, a = 2 * i / steps - row, b = 2 * (i + 1) / steps - row, y = .75 - row * .25;
        return [[a, y], [b, y], [b, y + .25], [a, y + .25]];
      })());
    const long = Math.hypot(u1 - u0, v1 - v0), turn = Math.atan2(v0 - v1, u1 - u0);
    add(boxAt(long, FASCIA, .1, (u0 + u1) / 2, CEIL + FASCIA / 2, (v0 + v1) / 2 - .08, turn), WHITE);
    add(boxAt(long + .04, .09, .18, (u0 + u1) / 2, CEIL + FASCIA + .03, (v0 + v1) / 2 - .02, turn), SHADE);
  }

  // Entrance room behind the porch. Its right end stops short so the court behind shows through.
  add(boxAt(8.6, CEIL + .3, 10.75, -2, (CEIL + .3) / 2, BACK - 5.375), WHITE);
  add(boxAt(8.64, .42, .08, -2, .21, BACK + .02), GREY);
  for (const [u, w, px] of [[-4.75, 1.5, 0], [1.75, .7, 256]]) {
    for (const [dx, dy, wide, tall] of [[0, .64, w + .16, .08], [0, -.64, w + .16, .08], [-w / 2 - .04, 0, .08, 1.2], [w / 2 + .04, 0, .08, 1.2]]) add(boxAt(wide, tall, .16, u + dx, 1.85 + dy, BACK + .08), SHADE);
    add(boxAt(w + .24, .06, .22, u, 1.18, BACK + .11), GREY);
    add(boxAt(.05, 1.2, .04, u, 1.85, BACK + .1), STEEL);
    glass.push(place(card(w, 1.2, u, 1.85, BACK + .06, [px, 384, 256 * w / 1.5, 128], 512)));
  }
  // Dark glass doors, two steps and a hand rail.
  add(boxAt(3, 3, .1, -.7, 1.5, BACK + .04), '#2a211c');
  glass.push(place(card(2.4, 2.25, -.7, 1.37, BACK + .1, [0, 0, 512, 384], 512)));
  for (const u of [-1.9, -.7, .5]) add(boxAt(.07, 2.25, .09, u, 1.37, BACK + .13), '#4b5257');
  for (const y of [.28, 2.49]) add(boxAt(2.47, .07, .09, -.7, y, BACK + .13), '#4b5257');
  for (const u of [-.84, -.56]) add(boxAt(.05, .5, .08, u, 1.35, BACK + .2), STEEL);
  add(boxAt(3.4, .12, 1.2, -.7, .18, BACK + .6), CLAY);
  add(boxAt(3.2, .12, .7, -.7, .3, BACK + .35), CLAY);
  if (!low) {
    for (const u of [-5.9, -4.8, -3.7, -2.6]) add(boxAt(.06, 1, .06, u, .62, BACK + 1), STEEL);
    for (const y of [1.1, .65]) add(boxAt(3.4, .055, .055, -4.25, y, BACK + 1), STEEL);
    for (const [u, v] of [[-2.45, -2.75], [.95, -2.75], [1.45, -2.65], [2.6, -2.8]]) {
      add(new THREE.CylinderGeometry(.2, .14, .34, 10).translate(u, .29, v), CLAY);
      for (const [dx, y, dz, r] of [[0, .72, 0, .26], [.12, .6, .08, .17], [-.11, .92, -.05, .16]]) add(new THREE.IcosahedronGeometry(r, 0).translate(u + dx, y, v + dz), LEAF);
    }
    // Youth Red Cross board on its post at the edge of the porch.
    add(boxAt(.07, 1.9, .07, -7.2, .95, 2.9), '#2c2d2e');
    add(boxAt(.86, .98, .05, -7.2, 2.3, 2.88), STEEL);
  }
  // Reception desk and a white plastic chair.
  add(boxAt(2.4, .9, .7, 3.3, .57, -1.9), WOOD);
  add(boxAt(2.55, .07, .85, 3.3, 1.05, -1.9), '#4a3426');
  add(boxAt(2.2, .5, .02, 3.3, .6, -1.54), '#a8966c');
  add(boxAt(.5, .06, .48, 5, .55, -1.4), '#e9e9e4');
  add(boxAt(.5, .55, .06, 5, .88, -1.64), '#e9e9e4');
  for (const u of [4.78, 5.22]) for (const v of [-1.61, -1.19]) add(boxAt(.05, .43, .05, u, .33, v), '#e9e9e4');
  if (!low) for (const u of [4.76, 5.24]) add(boxAt(.06, .05, .44, u, .77, -1.38), '#e9e9e4');

  const cards = [face.build(), flank, card(1.5, .75, -.7, 2.78, BACK + .12, [0, 512, 512, 256]), card(.72, .92, 1.1, 1.75, BACK + .1, [512, 512, 200, 256])];
  if (!low) cards.push(card(.8, .92, -7.2, 2.3, 2.92, [768, 512, 224, 256]));
  // Tube lights on white battens under the beams.
  const lights = [[1.6, -1.02], [-2, 1.58], [2.8, 1.58]].map(([u, v]) => {
    add(boxAt(1.3, .06, .08, u, CEIL - .2, v), WHITE);
    return new THREE.CylinderGeometry(.028, .028, 1.22, 6).rotateZ(Math.PI / 2).translate(u, CEIL - .25, v).toNonIndexed();
  });
  if (!low) for (const [u, v] of [[1.2, 2.6], [5, 1.3]]) {
    lights.push(new THREE.OctahedronGeometry(.34).scale(.8, 1.35, .8).translate(u, 2.55, v));
    // The other points of the paper star.
    for (const [w, h, d] of [[1.7, .5, .5], [.5, .5, 1.7]]) lights.push(new THREE.OctahedronGeometry(.34).scale(w, h, d).translate(u, 2.55, v));
    add(boxAt(.015, CEIL - 3, .015, u, (CEIL + 3) / 2, v), GREY);
  }

  const floor = new THREE.Shape([[-HALF, BACK], [-HALF, FRONT + .2], [-3, frontAt(-3) + .35], [0, frontAt(0) + .4], [3, frontAt(3) + .35], [HALF, FRONT + .2], [HALF, BACK]].map(([u, v]) => new THREE.Vector2(u, -v)));
  const slab = new THREE.ExtrudeGeometry(floor, { depth: .12, bevelEnabled: false }).rotateX(-Math.PI / 2), uv = slab.attributes.uv, pos = slab.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / 1.6, pos.getZ(i) / 1.6);
  return { floor: place(slab), plain, glass: mergeGeometries(glass), sign: place(mergeGeometries(cards.map((g) => (g.index ? g.toNonIndexed() : g)))), lights: place(mergeGeometries(lights)) };
}

// Turns a flat geometry over: reversed winding and normals.
function flip(g) {
  g.index.array.reverse();
  const n = g.attributes.normal;
  for (let i = 0; i < n.count; i++) n.setY(i, -1);
  return g;
}

function colliders(runs, obbs) {
  runs.forEach((edges, run) => {
    if (WEST.includes(run)) return;
    for (let i = 0; i < edges.length; i += 3) {
      const a = edges[i].a, b = edges[Math.min(i + 2, edges.length - 1)].b, length = a.distanceTo(b);
      obbs.push({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, hu: length / 2 + .1, hv: .3, ux: (b.x - a.x) / length, uz: (b.z - a.z) / length, maxY: PARAPET });
    }
  });
  obbs.push(porchBox(-6.3, 2.3, BACK - 10.75, BACK + .1, CEIL));
  for (const u of [-5.6, 5.6]) for (const v of [frontAt(u) - .4, -2.75]) obbs.push(porchBox(u - .27, u + .27, v - .27, v + .27, CEIL));
  obbs.push(porchBox(2.05, 4.55, -2.3, -1.5, 1.1));
  obbs.push(porchBox(4.75, 5.25, -1.68, -1.16, 1.15));
  obbs.push(porchBox(-7.3, -7.1, 2.8, 3, 2.8));
  // The porch floor and door steps are walked on.
  obbs.push(porchBox(-HALF, HALF, BACK, FRONT + .35, .12, { surface: true }));
  obbs.push(porchBox(-2.4, 1, BACK, BACK + 1.2, .24, { surface: true }));
  obbs.push(porchBox(-2.3, .9, BACK, BACK + .7, .36, { surface: true }));
}

export function buildNursingCollege(scene, tex, q, { obbs, lamps }) {
  const low = q.tier === 'low', runs = outline(low ? 3 : 1.4), solids = [];
  const solid = (g, color) => solids.push(painted(g, color));
  const { upper, lower, plain } = building(runs, q, solid);
  const roofTop = roof(runs, q, solid, upper);
  const entrance = porch(q, solid);

  const scale = low ? .5 : 1;
  const drawn = (w, h, draw, seed, options) => canvasMap(w * scale, h * scale, (c, r) => { c.scale(scale, scale); draw(c, r, w, h); }, seed, options);
  const windows = drawn(128 * BAYS, 384, upperWall, 196);
  const windowGloss = drawn(128 * BAYS, 384, gloss(3, BAYS, [.25, 1.55], .95, 1.1, 1.5), 196, { srgb: false });
  const windowGlow = drawn(128 * BAYS, 384, lit(3, BAYS, [.25, 1.55], .95, 1.1, 1.5), 197);
  const small = drawn(512, 128, lowerWall, 198);
  const smallGloss = drawn(512, 128, gloss(1, 4, [.45, 1.95], 1.45, .85, .9), 198, { srgb: false });
  const smallGlow = drawn(512, 128, lit(1, 4, [.45, 1.95], 1.45, .85, .9), 199);
  const add = (geometry, material, name, options) => scene.add(mesh(geometry, material, { name, ...options }));
  add(upper.build(), glazed(windows, windowGloss, windowGlow, 'nursing-windows'), 'nursing-walls');
  add(lower.build(), glazed(small, smallGloss, smallGlow, 'nursing-small-windows'), 'nursing-ground-wall');
  const stairWindows = STAIRS.flatMap((run) => {
    const [e] = runs[run], s = (e.s + e.length * (run === 2 ? .7 : .5)) % PLAIN_W;
    return [0, 1, 2, 3].map((floor) => [s, floor * FLOOR + 1.45]);
  });
  const limewash = drawn(1024, 1024, plaster(stairWindows), 203);
  if (limewash) limewash.wrapT = THREE.ClampToEdgeWrapping;
  add(mergeGeometries([plain.build(), ...entrance.plain]), groundShade(new THREE.MeshStandardMaterial({ map: limewash, color: limewash ? '#ffffff' : WHITE, roughness: .92 }), { reach: 1.8, floor: .72 }), 'nursing-plaster');
  add(mergeGeometries(solids), groundShade(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .86 }), { reach: 1.8, floor: .75 }), 'nursing-solids');
  add(roofTop, new THREE.MeshStandardMaterial({ map: drawn(256, 256, roofCoat, 200), roughness: .95 }), 'nursing-roof', { cast: false });
  add(entrance.floor, new THREE.MeshStandardMaterial({ map: drawn(256, 256, tiles, 201), roughness: .7 }), 'nursing-porch-floor', { cast: false });
  add(entrance.glass, new THREE.MeshStandardMaterial({ map: drawn(512, 512, glassRoom, 204, { repeat: false }), roughness: .12 }), 'nursing-glass', { cast: false });
  const dust = drawn(512, 1024, forecourt, 205, { repeat: false }), { x0, x1, z0, z1 } = APRON;
  const apron = new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, .045, (z0 + z1) / 2);
  add(apron, new THREE.MeshStandardMaterial({ map: dust, color: dust ? '#ffffff' : PAVING, roughness: .97, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }), 'nursing-apron', { cast: false });
  const board = drawn(1024, 1024, sign, 202, { repeat: false });
  const signs = new THREE.MeshStandardMaterial({ map: board, color: board ? '#ffffff' : TEAL, roughness: .42, emissive: '#ffffff', emissiveMap: board });
  add(entrance.sign, glowAtNight(signs, .16), 'nursing-sign', { cast: false });
  const tube = new THREE.MeshStandardMaterial({ color: '#f1eee2', emissive: '#fff3d6', roughness: .5 });
  add(entrance.lights, glowAtNight(tube, 2.2, .04), 'nursing-porch-lights', { cast: false });
  for (const u of [-2.6, 3]) lamps.push({ ...porchPoint(u, .8), y: CEIL - .4, kind: 'porch' });
  colliders(runs, obbs);
}

export function plantNursingCollege(q) {
  const random = rng(2196), trees = [], trunks = [], shrubs = [];
  for (const [x, z, s] of [[-217, 31, .9], [-215.6, 48, .75], [-221, 57.5, .7], [-216.5, 88, .7], [-230.5, 87.5, .8]]) {
    trees.push({ x, z, s, rot: random() * 6.283 });
    trunks.push({ x, z, r: .2 });
  }
  // Low shrubs along the foot of the round end.
  for (const e of outline(2.3)[1]) {
    const x = e.a.x + e.nx * 1.15, z = e.a.z + e.nz * 1.15;
    if (e.a.z > 26 && e.a.z < 57 && x > -232) shrubs.push({ x, z, s: .55 + random() * .3, rot: random() * 6.283 });
  }
  return { trees, trunks, shrubs: q?.tier === 'low' ? shrubs.filter((_, i) => i % 2 === 0) : shrubs };
}
