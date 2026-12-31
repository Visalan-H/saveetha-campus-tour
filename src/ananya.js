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
const BLUE = '#69a6cd', SHADE = '#3d6e90', RUST = '#80563a';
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

// The sheet's own texture covers this much of a wall from side to side, and its whole height.
const SHEET_W = 1.2;

// Faded paint over the ribs, multiplied with the wall's blue: a soft highlight on each crest,
// shade in each trough, dents, screws that weep rust and a rusted, splashed foot.
const sheetMap = (low) => {
  const size = low ? 256 : 512;
  return canvasMap(size, size, (c, random) => {
    c.scale(size / 512, size / 512);
    const rib = 512 / 6;
    for (let i = 0; i < 6; i++) {
      const shade = c.createLinearGradient(i * rib, 0, (i + 1) * rib, 0);
      for (const [at, tone] of [[0, '#d9dee2'], [.25, '#ffffff'], [.34, '#e8ecee'], [.75, '#a9b0b6'], [1, '#d9dee2']]) shade.addColorStop(at, tone);
      c.fillStyle = shade;
      c.fillRect(i * rib, 0, rib + 1, 512);
    }
    const blot = (x, y, rx, ry, ink) => {
      c.fillStyle = ink;
      c.beginPath();
      c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      c.fill();
    };
    for (let i = 0; i < 26; i++) blot(20 + random() * 472, random() * 420, 8 + random() * 24, 14 + random() * 50, i % 2 ? 'rgba(90,104,112,.08)' : 'rgba(255,255,255,.22)');
    for (let i = 0; i < 7; i++) {
      const x = 30 + random() * 450, y = 200 + random() * 240, r = 9 + random() * 14;
      blot(x, y - r * .25, r, r * .55, 'rgba(70,86,98,.2)');
      blot(x, y + r * .35, r * .9, r * .4, 'rgba(255,255,255,.4)');
    }
    for (const y of [34, 250, 446]) for (let i = 0; i < 6; i += 2) {
      const x = i * rib + rib * .25, run = 16 + random() ** 2 * 90;
      c.fillStyle = 'rgba(150,84,40,.42)';
      c.fillRect(x - 2, y, 4, run * .45);
      c.fillStyle = 'rgba(150,84,40,.2)';
      c.fillRect(x - 1.5, y + run * .45, 3, run * .55);
      blot(x, y, 4, 3, '#5c4a40');
    }
    c.fillStyle = 'rgba(150,100,64,.28)';
    c.fillRect(0, 452, 512, 60);
    for (let i = 0; i < 110; i++) blot(10 + random() * 492, 474 + random() * 34 - random() ** 3 * 40, 3 + random() * 14, 3 + random() * 11, i % 3 ? 'rgba(138,74,36,.55)' : 'rgba(112,88,66,.5)');
  }, 7305);
};

const uvs = (g, at) => {
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, ...at(p.getX(i), p.getY(i)));
  return g;
};
// Parts without ribs take one plain column of the sheet, so they keep only its rust foot.
const plain = (g) => uvs(g, (x, y) => [.012, y / HIGH]);

// A ribbed sheet from the ground up, with a few knocks in it on high.
function sheet(width, height, colour, random, detail) {
  const g = new THREE.PlaneGeometry(width, height, Math.round(width / .2) * 4, detail ? 7 : 1), at = g.attributes.position;
  const dents = Array.from({ length: detail ? 4 : 0 }, () => [(random() - .5) * width * .9, (random() - .6) * height * .8, .025 + random() * .03]);
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i), y = at.getY(i);
    let z = Math.sin(x / .2 * Math.PI * 2) * .025;
    for (const [dx, dy, deep] of dents) z -= deep * Math.exp(-((x - dx) ** 2 + (y - dy) ** 2) / .03);
    at.setZ(i, z);
  }
  g.computeVertexNormals();
  uvs(g, (x, y) => [(x + width / 2) / SHEET_W, (y + height / 2) / height]);
  // Rust climbs the foot unevenly, over the paint.
  const base = new THREE.Color(colour), rust = new THREE.Color(RUST), phase = random() * 6;
  return tinted(g.translate(0, height / 2, 0), (x, y) => base.clone().lerp(rust, y < .05 ? .55 + .35 * Math.sin(x * 4.7 + phase) * Math.sin(x * 1.9) : 0));
}

function walls(parts, detail) {
  const random = rng(7301);
  // The front, south to north: ribbed sheet, a door of two smooth leaves and the strip between them.
  parts.push(sheet(3, HIGH, BLUE, random, detail).translate(LEFT + 1.5, 0, FRONT));
  parts.push(plain(box(3, HIGH, .04, LEFT + 4.5, HIGH / 2, FRONT - .02, '#72accf')));
  for (const [u0, u1] of [[3.02, 3.9], [4.24, 5.96]]) {
    // Each leaf is its own sheet in an angle iron frame, with two stiffeners and hinges.
    const x = LEFT + (u0 + u1) / 2, w = u1 - u0;
    parts.push(plain(box(w - .08, 1.84, .03, x, .98, FRONT + .015, '#83b4cd')));
    for (const side of [-1, 1]) parts.push(plain(box(.045, 1.9, .05, x + side * (w / 2 - .02), .98, FRONT + .03, SHADE)));
    parts.push(plain(box(w, .045, .055, x, 1.93, FRONT + .03, SHADE)), plain(box(w, .09, .05, x, .07, FRONT + .03, RUST)));
    for (const y of [.62, 1.34]) parts.push(plain(box(w - .08, .025, .042, x, y, FRONT + .024, SHADE)));
    for (const y of [.34, 1.62]) parts.push(plain(box(.09, .07, .03, x - w / 2 + .05, y, FRONT + .06, '#5b4f46')));
  }
  parts.push(plain(box(.04, .16, .04, LEFT + 3.8, 1.05, FRONT + .065, '#3b3a38')), plain(box(.07, .09, .03, LEFT + 3.72, .95, FRONT + .05, '#8a7a4a')));
  // The back and the ends lean with the roof.
  const back = sheet(ANANYA.w, LOW, BLUE, random, false).rotateY(Math.PI).translate(0, 0, BACK);
  const ends = [-1, 1].map((side) => {
    const g = sheet(ANANYA.d, HIGH, side < 0 ? '#5f9ac2' : BLUE, random, detail && side < 0).rotateY(side * Math.PI / 2).translate(side * ANANYA.w / 2, 0, 0);
    const at = g.attributes.position;
    for (let i = 0; i < at.count; i++) at.setY(i, at.getY(i) * (LOW + (HIGH - LOW) * (at.getZ(i) - BACK) / ANANYA.d) / HIGH);
    g.computeVertexNormals();
    return g;
  });
  parts.push(back, ...ends);
  const slope = Math.atan2(HIGH - LOW, ANANYA.d);
  parts.push(paint(corrugated(ANANYA.w + .3, ANANYA.d + .3, .2, .025).rotateX(-Math.PI / 2 + slope), '#7d98a8').translate(0, (HIGH + LOW) / 2 + .05, 0));
  // Angle iron at the corners and along the eaves, and the roof's fixing screws.
  for (const side of [-1, 1]) for (const [z, h] of [[FRONT, HIGH], [BACK, LOW]]) parts.push(plain(box(.07, h, .07, side * ANANYA.w / 2, h / 2, z, SHADE)));
  parts.push(plain(box(ANANYA.w + .06, .07, .06, 0, HIGH, FRONT + .02, SHADE)), plain(box(ANANYA.w + .06, .07, .06, 0, LOW, BACK - .02, SHADE)));
  if (detail) for (let x = LEFT + .25; x < LEFT + 3; x += .4) for (const y of [.16, 1.2, 2.22]) parts.push(plain(box(.022, .022, .014, x, y, FRONT + .032, '#4d423c')));
}

// One canvas holds the sign across its top, the poster strip below it on the left and the
// stall's picture board beside that.
const ATLAS = { w: 1024, h: 1024, sign: [0, 0, 1024, 292], poster: [0, 304, 144, 720], red: [160, 304, 640, 704] };
const signMap = (low) => canvasMap(low ? ATLAS.w / 2 : ATLAS.w, low ? ATLAS.h / 2 : ATLAS.h, (c, random) => {
  if (low) c.scale(.5, .5);
  const disc = (x, y, rx, ry, colour, turn = 0) => {
    c.fillStyle = colour;
    c.beginPath();
    c.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
    c.fill();
  };
  c.fillStyle = '#e4e6d4';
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
  // The stall's printed photo menu, faded: six soft pictures of food and no words.
  const [rx, ry, rw, rh] = ATLAS.red;
  c.fillStyle = '#96544a';
  c.fillRect(rx, ry, rw, rh);
  c.fillStyle = '#c9b48e';
  c.fillRect(rx + 30, ry + 24, rw - 60, 74);
  const soft = (x, y, r, inner, outer) => {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, inner);
    g.addColorStop(.7, inner);
    g.addColorStop(1, outer);
    c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  };
  const foods = [['#b9763c', '#e2c58c'], ['#d9bd74', '#8f9a58'], ['#9c4a30', '#d29a5a'], ['#e6dcc0', '#b98a48'], ['#7d8c4c', '#d7c79a'], ['#c4873e', '#8c5434']];
  foods.forEach(([main, side], i) => {
    const x = rx + 30 + (i % 2) * 300, y = ry + 122 + Math.floor(i / 2) * 188;
    c.fillStyle = i % 3 ? '#b7a98e' : '#a6a58f';
    c.fillRect(x, y, 280, 168);
    soft(x + 140, y + 88, 76, '#d8d0bc', 'rgba(216,208,188,0)');
    soft(x + 122, y + 80, 52, main, 'rgba(150,110,70,0)');
    soft(x + 178, y + 102, 36, side, 'rgba(160,140,90,0)');
    for (let k = 0; k < 16; k++) disc(x + 92 + random() * 110, y + 52 + random() * 70, 5 + random() * 9, 3 + random() * 6, k % 2 ? main : side, random() * 3);
  });
  // Sun has bleached the whole board, and the flex has creased.
  c.fillStyle = 'rgba(226,212,188,.26)';
  c.fillRect(rx, ry, rw, rh);
  c.lineWidth = 5;
  for (const [y0, y1, ink] of [[190, 232, 'rgba(255,245,225,.3)'], [430, 396, 'rgba(70,36,28,.2)']]) {
    c.strokeStyle = ink;
    c.beginPath();
    c.moveTo(rx, ry + y0);
    c.quadraticCurveTo(rx + rw / 2, ry + y0 + 26, rx + rw, ry + y1);
    c.stroke();
  }
  // Dust over the sign and the strip.
  c.globalAlpha = .13;
  for (let i = 0; i < 70; i++) disc(random() * 1024, random() < .5 ? 250 + random() * 40 : 300 + random() * 724, 4 + random() * 18, 3 + random() * 8, '#6d5538');
  c.globalAlpha = 1;
  // Creases and eyelets of the flex sheet that carries the shop's name.
  for (const x of [170, 420, 760]) {
    c.fillStyle = 'rgba(70,70,50,.09)';
    c.fillRect(x, 0, 14, 292);
    c.fillStyle = 'rgba(255,255,255,.35)';
    c.fillRect(x + 14, 0, 8, 292);
  }
  for (const x of [20, 512, 1004]) for (const y of [20, 272]) disc(x, y, 9, 9, '#77746a');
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

// A tied sack of cloth: full and creased low down, gathered at a tie with a loose mouth above.
function sack(x, z, r, high, colour, seed, low) {
  const profile = [[.02, 0], [.8, .01], [1, .14], [.97, .36], [.86, .56], [.62, .72], [.24, .83], [.2, .87], [.34, .95], [.28, 1]];
  const g = new THREE.LatheGeometry(profile.map(([px, py]) => new THREE.Vector2(px, py)), low ? 10 : 20), at = g.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const px = at.getX(i), py = at.getY(i), pz = at.getZ(i), a = Math.atan2(pz, px);
    // Folds run up into the tie, and the sack sags to one side.
    const fold = 1 + (.04 + .2 * Math.max(0, py - .5)) * Math.sin(a * 7 + seed + py * 4) + .08 * Math.sin(a * 3 - seed + py * 9);
    at.setXYZ(i, px * r * fold + .12 * r * Math.sin(seed) * py, py * high * (1 + .05 * Math.sin(a * 2 + seed)), pz * r * fold);
  }
  g.computeVertexNormals();
  const base = new THREE.Color(colour);
  const cloth = tinted(g, (px, py) => base.clone().multiplyScalar((.72 + .3 * Math.min(1, py / high * 2.4)) * (.93 + .1 * Math.sin(px * 90) * Math.sin(py * 70))));
  const tie = paint(new THREE.TorusGeometry(r * .24, .013, 4, low ? 6 : 10).rotateX(Math.PI / 2).translate(.11 * r * Math.sin(seed), high * .855, 0), '#6a5a42');
  return merged([cloth, tie]).translate(x, 0, z);
}

// The small stall at the north end, with its picture board.
const STALL = { x: ANANYA.w / 2 + .75, z: FRONT - .35, w: 1.1, d: .6 };

function stock(parts, low, obbs) {
  // Sacks of coconut husk by the south end of the shed and against the sheet.
  parts.push(sack(LEFT - .3, FRONT + .75, .4, .66, '#5d8f76', 1.7, low), sack(LEFT - .15, FRONT + .2, .2, .86, '#bdbdad', 4.1, low));
  parts.push(sack(LEFT - .85, FRONT + .55, .27, .5, '#54805a', 2.9, low), sack(LEFT + 2.15, FRONT + .3, .2, .62, '#8aa893', 5.3, low));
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
  const tone = () => ['#9d988d', '#857f72', '#aba596', '#8f8577', '#a59a86'][Math.floor(random() * 5)];
  // `sunk` is the share of a stone's height that shows above the soil.
  const lay = (x, z, wide, high, long, sunk) => parts.push(paint(stone.clone().scale(wide, high, long).rotateX((random() - .5) * .5).rotateY(random() * 3.14).rotateZ((random() - .5) * .5).translate(x, high * sunk, z), tone()));
  for (let z = EDGE.north; z < EDGE.south;) {
    const long = low ? .3 + random() * .6 : .09 + random() ** 1.5 * .22;
    lay(laneEdge(z + long / 2) - .38 + (random() - .5) * .22, z + long / 2, .05 + random() * .08, .035 + random() * .055, long * .58, .25 + random() * .3);
    z += long;
  }
  if (low) return;
  for (let i = 0; i < 130; i++) {
    const r = .015 + random() ** 2 * .055, z = EDGE.north + random() * (EDGE.south - EDGE.north);
    lay(laneEdge(z) - .3 - random() ** 1.4 * .9, z, r, r * .6, r, .3);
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
  walls(shed, !low);
  const map = sheetMap(low);
  scene.add(mesh(turned(merged(shed)), new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: .42, metalness: .3, side: THREE.DoubleSide }), { name: 'ananya-shed' }));
  obbs.push(collider(0, 0, ANANYA.w / 2, ANANYA.d / 2, HIGH));

  // The flex sags a little between its ties.
  const flex = new THREE.PlaneGeometry(1.8, .51, 12, 3), at = flex.attributes.position, uv = flex.attributes.uv;
  const [sx, sy, sw, sh] = ATLAS.sign;
  for (let i = 0; i < at.count; i++) at.setZ(i, .014 * Math.sin(at.getX(i) * 7) * Math.sin(at.getY(i) * 5 + 1));
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (sx + uv.getX(i) * sw) / ATLAS.w, 1 - (sy + (1 - uv.getY(i)) * sh) / ATLAS.h);
  flex.computeVertexNormals();
  const boards = [
    flex.translate(LEFT + 5.05, 2.14, FRONT + .08),
    board(ATLAS.poster, .34, 1.86).translate(LEFT + 4.07, .96, FRONT + .035),
    board(ATLAS.red, 1, 1.1).translate(STALL.x, .7, STALL.z + STALL.d / 2 + .05),
  ];
  scene.add(mesh(turned(mergeGeometries(boards)), new THREE.MeshStandardMaterial({ map: signMap(low), roughness: .7 }), { name: 'ananya-signs', cast: false }));
  for (const x of [4.15, 5.95]) for (const y of [1.89, 2.39]) things.push(bar([LEFT + x, y, FRONT + .085], [LEFT + x + (x > 5 ? .09 : -.09), y + (y > 2 ? .06 : -.06), FRONT + .05], .006, '#5a564c', .006, 3));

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
