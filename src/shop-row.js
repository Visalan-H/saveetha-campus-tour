import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { concreteMaterial, glowAtNight, mesh } from './materials.js';
import { makeCanvas, canvasTexture } from './textures.js';
import { sandySoil, SAND_TILE } from './roadside-textures.js';
import { scatter } from './slope-foot.js';
import { SHOP_ROAD, SHOPS, ROW_TURN, rowPoint, rowBox } from './nursing-site.js';
import { rng } from './rng.js';

// The low white shops and the sheds behind them, after night photos of December 2026, public
// walk films and satellite imagery. Every height and width is an estimate. Geometry is built
// in the row frame: x = -w (the fronts face +x, the road), z = s.

const WHITE = '#e6e3d8', GRIME = '#8f8b80', SOIL_STAIN = new THREE.Color('#8a5233');
const DARK = '#1d2427', FRAME = '#cfccc2', GREEN = '#3f9e2f', RUST = '#8e3027', PLY = '#9a6a42';
const FRONT = 8, BAY = 9, BACK = 14, TOP = 4.2;

// Leaning trees between the shops and the road: foot, and the two limbs' offsets (ds, dw, y).
const TREES = [
  { s: 27.4, w: 5.3, forks: [[-1.4, -1.1, 4.8], [1.2, .5, 5.2]] },
  { s: 36.8, w: 6.6, forks: [[-1, .9, 5.1], [1.5, -1.2, 4.7]] },
  { s: 41.6, w: 5.2, forks: [[-1.6, -.3, 4.9], [1.1, -1.3, 5.6]] },
  { s: 53.2, w: 5.4, forks: [[-.7, -1.5, 5.3], [1.6, .4, 4.8]] },
  { s: 58.6, w: 7.2, forks: [[-1.3, -.8, 5], [1.4, .8, 5.4]] },
  { s: 69, w: 6, forks: [[-1.2, -1, 4.8], [1.3, .6, 5.2]] },
  { s: 79.5, w: 5.6, forks: [[-1.5, .4, 5.1], [1, -1.1, 4.7]] },
];
const LEAN = .55, FORK = 2.3;

// Wall paint turns red-brown towards the foot, unevenly, where rain splashes the soil up.
function paint(g, color) {
  const at = g.attributes.position, values = new Float32Array(at.count * 3), base = new THREE.Color(color), c = new THREE.Color();
  for (let i = 0; i < at.count; i++) {
    const y = at.getY(i), patch = .6 + .4 * Math.sin(at.getX(i) * 4.3 + at.getZ(i) * 2.9);
    const k = y < .32 ? .95 * patch : y < 1.15 ? .55 * patch * (1.15 - y) : 0;
    c.copy(base).lerp(SOIL_STAIN, k).toArray(values, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(values, 3));
  return g;
}

function merged(scene, name, parts, material, opts) {
  const g = mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)));
  g.applyMatrix4(new THREE.Matrix4().makeRotationY(ROW_TURN).setPosition(SHOP_ROAD.line[0][0], 0, SHOP_ROAD.line[0][1]));
  scene.add(mesh(g, material, { name, ...opts }));
}

// A block from s0 to s1 and w0 to w1. Tall blocks are cut low down so the stain can fade.
function block(parts, color, s0, s1, w0, w1, y0, y1) {
  const cuts = [y0, ...[.3, 1.15].filter((y) => y > y0 + .05 && y < y1 - .05), y1];
  for (let i = 1; i < cuts.length; i++) {
    parts.push(paint(new THREE.BoxGeometry(w1 - w0, cuts[i] - cuts[i - 1], s1 - s0).translate(-(w0 + w1) / 2, (cuts[i] + cuts[i - 1]) / 2, (s0 + s1) / 2), color));
  }
}

// A dark window with a frame and upright bars, flat against the wall face at `w`.
function windowPane(parts, s0, s1, w, y0, y1, bars) {
  block(parts, DARK, s0, s1, w - .02, w + .02, y0, y1);
  for (const y of [y0, (y0 + y1) / 2, y1]) block(parts, FRAME, s0 - .04, s1 + .04, w - .07, w - .02, y - .03, y + .03);
  const n = bars ? Math.max(2, Math.round((s1 - s0) / .22)) : 2;
  for (let i = 0; i <= n; i++) {
    const s = s0 + (s1 - s0) * i / n;
    block(parts, FRAME, s - .018, s + .018, w - .09, w - .05, y0, y1);
  }
}

// One leaf of a white barred gate, hinged at (s, w) and turned `open` from the wall.
function grille(parts, s, w, wide, open, detail) {
  const leaf = [], n = detail ? 9 : 5;
  for (let i = 0; i <= n; i++) leaf.push(new THREE.BoxGeometry(.03, 2.35, .03).translate(0, 1.18, wide * i / n));
  for (const y of [.08, .75, 1.55, 2.34]) leaf.push(new THREE.BoxGeometry(.04, .05, wide).translate(0, y, wide / 2));
  for (const g of leaf) parts.push(paint(g.rotateY(open).translate(-w, 0, s), '#dddbd2'));
}

function airConditioner(parts, s, w, y, detail) {
  block(parts, '#c9c7bf', s - .3, s, w - .45, w + .45, y, y + .6);
  if (detail) parts.push(paint(new THREE.CircleGeometry(.22, 14).rotateY(Math.PI).translate(-(w - .1), y + .3, s - .305), '#3a3d3d'));
}

function shops(walls, detail) {
  const [ms0, ms1] = SHOPS.msquare, [v0] = SHOPS.veera, [x0, x1] = SHOPS.xerox;
  // Recessed wall, deep fascia and grimy coping of both white blocks.
  for (const [s0, s1] of [[ms0, ms1], [v0, x1]]) {
    block(walls, WHITE, s0, s1, BAY, BACK, 0, TOP);
    block(walls, WHITE, s0, s1, FRONT - .08, BAY, 3, TOP);
    block(walls, GRIME, s0 - .06, s1 + .06, FRONT - .16, BAY + .05, TOP, TOP + .1);
    block(walls, '#b9b5a9', s0, s1, FRONT - .1, FRONT - .08, TOP - .16, TOP - .1);
  }
  const pilaster = (s, color = WHITE, w = FRONT - .14) => block(walls, color, s - .26, s + .26, w, BAY, 0, 3.12);
  // A boxed lintel stands out over each window bay.
  const lintel = (s0, s1) => block(walls, WHITE, s0, s1, FRONT + .05, BAY, 2.55, 3);
  for (const [s0, s1] of [[25.5, 27.1], [27.6, 28.8], [32.55, 33.5], [43.5, 44.6]]) lintel(s0, s1);
  for (const s of [ms0 + .25, 27.35, 29.05, 32.3, ms1 - .25]) pilaster(s);
  // The north end rises a little above the rest.
  block(walls, WHITE, ms0, ms0 + .5, FRONT - .12, BAY, TOP, TOP + .45);
  windowPane(walls, 25.65, 26.95, BAY - .02, .95, 2.35, detail);
  block(walls, '#cfccc0', 25.55, 27.05, BAY - .16, BAY, .85, .95);
  windowPane(walls, 27.75, 28.65, BAY - .02, .55, 2.45, detail);
  windowPane(walls, 32.7, 33.4, BAY - .02, .95, 2.35, detail);
  if (detail) grille(walls, 27.62, FRONT + .25, 1.16, 0, detail);
  block(walls, '#d6d3c8', 29.3, 32.05, BAY - .14, BAY, 2.42, 2.8);
  grille(walls, 29.33, BAY - .2, 1.15, 0, detail);
  // The south leaf stands swung out, as the day film shows.
  grille(walls, 32.02, BAY - .15, 1.15, Math.PI / 2 + .25, detail);
  airConditioner(walls, ms0, 9.6, 2.15, detail);
  airConditioner(walls, ms0, 11, 2.15, detail);

  // Canteen: green door pillars, a window bay to the north and a boarded one to the south.
  for (const s of [v0 + .25, 44.85, 50.35]) pilaster(s);
  for (const s of [45.35, 48.1]) pilaster(s, GREEN);
  block(walls, GREEN, 45.6, 47.85, BAY - .06, BAY, 2.62, 3);
  windowPane(walls, 43.7, 44.4, BAY - .02, .9, 2.3, detail);
  block(walls, PLY, 48.55, 50, BAY - .08, BAY, 1.15, 2.45);
  block(walls, '#c2bdb0', 48.55, 50, BAY - .06, BAY, .2, 1.15);
  if (detail) for (const s of [49.02, 49.5]) block(walls, '#6f4a30', s, s + .015, BAY - .09, BAY - .08, 1.15, 2.45);

  // Xerox shop: a rust-red roller shutter.
  for (const s of [x0 + .45, x1 - .25]) pilaster(s);
  const slats = detail ? 24 : 8, high = 2.5 / slats;
  for (let i = 0; i < slats; i++) block(walls, i % 2 ? RUST : '#7a2820', 51.25, 54.5, BAY - (i % 2 ? .1 : .07), BAY, i * high, (i + 1) * high);
  block(walls, '#5e5a55', 51.2, 54.55, BAY - .18, BAY, 2.5, 2.75);
  if (detail) {
    // A machine and a carton left outside the shutter.
    block(walls, '#d8d8d2', 53.55, 54.35, 7.75, 8.35, 0, .72);
    block(walls, '#333638', 53.6, 54.3, 7.73, 7.75, .42, .62);
    block(walls, '#9b7a50', 53.75, 54.2, 7.85, 8.3, .72, 1.05);
  }
}

// A step of red tiles at the canteen door, red pavers to both doors and the kerbed bed.
function forecourt(walls, ground, site, detail) {
  const tile = ['#b4604a', '#c27158', '#a4503c', '#b96a55'], random = rng(4471);
  for (let s = 45.6; s < 47.8; s += .366) for (let w = 7.55; w < 8.9; w += .333) walls.push(tint(new THREE.BoxGeometry(.323, .15, .356).translate(-(w + .161), .075, s + .178), tile[Math.floor(random() * 4)], 1.15));
  site.obbs.push({ ...rowBox(45.6, 47.8, 7.55, 8.1), maxY: .15, surface: true });
  const pave = (s0, s1, w0, w1) => {
    const ds = detail ? .3 : 1.1, dw = detail ? .2 : 1.1;
    for (let s = s0, row = 0; s < s1 - .05; s += ds, row++) for (let w = w0 - (row % 2) * dw / 2; w < w1 - .05; w += dw) {
      const a = Math.max(w0, w), b = Math.min(w1, w + dw - .015);
      ground.push(tint(new THREE.PlaneGeometry(b - a, Math.min(ds - .015, s1 - s)).rotateX(-Math.PI / 2).translate(-(a + b) / 2, .062, s + Math.min(ds, s1 - s) / 2), tile[Math.floor(random() * 4)], 2.2));
    }
  };
  pave(45, 48.6, 3.85, 7.55);
  pave(29.6, 31.9, 3.85, BAY);
  const kerb = (s0, s1, w0, w1) => {
    block(walls, '#77716a', s0, s1, w0, w1, 0, .18);
    site.kerbs.push({ ...rowBox(s0, s1, w0, w1), maxY: .18 });
  };
  for (const [s0, s1] of [[23.4, 29.45], [32.05, 34.4]]) {
    kerb(s0, s1, 4.35, 4.55);
    for (const s of [s0, s1 - .2]) kerb(s, s + .2, 4.55, 7.7);
  }
}

function tint(g, color, k = 1) {
  const c = new THREE.Color(color).multiplyScalar(k), values = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < values.length; i += 3) c.toArray(values, i);
  return g.setAttribute('color', new THREE.BufferAttribute(values, 3));
}

// Bare red soil from the road kerb back to the sheds.
function soil(ground) {
  const [s0, s1, w0, w1] = [23, 84, 3.85, BACK];
  const g = new THREE.PlaneGeometry(w1 - w0, s1 - s0, 5, 30).rotateX(-Math.PI / 2).translate(-(w0 + w1) / 2, .052, (s0 + s1) / 2);
  ground.push(tint(g, '#bd7a55'));
}

// One slope of pressed sheet from the eaves a-b up to the ridge c-d. Every second rib stands proud.
function slope(color, a, b, c, d, rib) {
  const n = 2 * Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / rib / 2), positions = [];
  const at = (from, to, i) => [0, 1, 2].map((k) => from[k] + (to[k] - from[k]) * i / n + (k === 1 && i % 2 ? .06 : 0));
  for (let i = 0; i < n; i++) positions.push(...at(a, b, i), ...at(c, d, i), ...at(a, b, i + 1), ...at(a, b, i + 1), ...at(c, d, i), ...at(c, d, i + 1));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(positions.length / 3 * 2), 2));
  g.computeVertexNormals();
  return tint(g, color);
}

// A sheet roof ridged from the road to the back, with a closed gable at each listed w.
function roof(roofs, walls, [s0, s1], w0, w1, eaves, ridge, color, gables, detail) {
  const mid = (s0 + s1) / 2, rib = detail ? .32 : 1.4;
  for (const s of [s0 - .25, s1 + .25]) roofs.push(slope(color, [-w0 + .2, eaves, s], [-w1 - .2, eaves, s], [-w0 + .2, ridge, mid], [-w1 - .2, ridge, mid], rib));
  for (const w of gables) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-w, eaves, s0, -w, eaves, s1, -w, ridge, mid], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(6), 2));
    g.computeVertexNormals();
    roofs.push(tint(g, color, .85));
    walls.push(paint(g.clone().translate(w === w0 ? -.02 : .02, 0, 0), WHITE));
  }
}

function sheds(walls, roofs, detail) {
  // The second tall shed: white fins and a stepped parapet towards the road.
  const [s0, s1, w0, w1] = SHOPS.shed, heights = [7.8, 8.6, 9.4, 8.6, 7.8], wide = (s1 - s0) / heights.length;
  block(walls, WHITE, s0, s1, w0 + .35, w1, 0, 7.6);
  heights.forEach((h, i) => {
    const s = s0 + i * wide;
    block(walls, WHITE, s, s + wide, w0, w0 + .35, 0, h);
    block(walls, GRIME, s, s + wide, w0 - .05, w0 + .4, h, h + .12);
  });
  for (let i = 0; i <= heights.length; i++) {
    const s = Math.min(s1 - .3, Math.max(s0 + .3, s0 + i * wide)), h = Math.max(heights[i - 1] ?? 0, heights[i] ?? 0);
    block(walls, '#efece2', s - .3, s + .3, w0 - .35, w0, 0, h + .35);
  }
  // Only the parts beside the low shops show a window. Estimated.
  for (const s of [40.3, 56.4]) windowPane(walls, s, s + 1.6, w0 - .02, 1.1, 2.4, detail);
  roof(roofs, walls, [s0, s1], w0 + .35, w1, 7.6, 9, '#8d6f55', [w1], detail);

  const [b0, b1, c0, c1] = SHOPS.blueShed;
  block(walls, WHITE, b0, b1, c0, c1, 0, 6.8);
  for (let s = b0; s <= b1; s += (b1 - b0) / 4) block(walls, '#efece2', s - .2, s + .2, c0 - .2, c0, 0, 6.8);
  // Window spacing on this front is an estimate.
  for (let i = 0; i < 4; i++) windowPane(walls, b0 + 1.7 + i * 5, b0 + 3.3 + i * 5, c0 - .02, 1.1, 2.4, false);
  roof(roofs, walls, [b0, b1], c0, c1, 6.8, 8.2, '#4f86bd', [c0, c1], detail);
}

// Every sign, door picture and poster shares one sheet: [x, y, width, height] in pixels.
const CELLS = {
  msquare: [0, 0, 1024, 226], veera: [0, 232, 1024, 192], food: [0, 430, 768, 90], red: [0, 528, 768, 216], senthil: [0, 752, 768, 66],
  veeraDoor: [780, 430, 244, 270], msDoor: [780, 708, 220, 300], menu: [0, 826, 90, 196], yellow: [104, 826, 260, 190],
};

function signSheet() {
  const canvas = makeCanvas(1024, 1024), c = canvas.getContext('2d'), random = rng(905);
  const fill = (color, x, y, w, h) => { c.fillStyle = color; c.fillRect(x, y, w, h); };
  const text = (words, font, color, x, y) => { c.font = font; c.fillStyle = color; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(words, x, y); };
  const dot = (color, x, y, r) => { c.fillStyle = color; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); };
  const cell = (name, draw) => { const [x, y, w, h] = CELLS[name]; c.save(); c.translate(x, y); c.beginPath(); c.rect(0, 0, w, h); c.clip(); draw(w, h); c.restore(); };

  cell('msquare', (w, h) => {
    fill('#1c4f9c', 0, 0, w, h);
    for (let i = 0; i < 90; i++) dot(`rgba(150,205,255,${.07 + random() * .16})`, random() * w, random() * h, 6 + random() * 30);
    fill('#0f2f66', 0, h - 10, w, 10);
    text('DIGITAL MSQUARE', 'bold 92px Georgia, serif', '#ffffff', w / 2, 78);
    text('Xerox • DTP • Scaning • Spiral Binding', 'bold 46px Arial, sans-serif', '#ffffff', w / 2, 166);
  });
  cell('veera', (w, h) => {
    fill('#e9e8e1', 0, 0, w, h);
    fill('#8d8c86', 0, 0, w, 6);
    fill('#8d8c86', 0, h - 6, w, 6);
    text('VEERA CANTEEN', 'bold 104px Georgia, serif', '#1d2147', w / 2, h / 2 + 4);
  });
  cell('food', (w, h) => {
    fill('#cfcabd', 0, 0, w, h);
    for (let i = 0; i < 70; i++) dot(['#c9892f', '#8a4a22', '#e8e2cf', '#5f7d32', '#b23b28'][i % 5], 90 + random() * (w - 180), 18 + random() * (h - 36), 8 + random() * 18);
  });
  cell('red', (w, h) => {
    fill('#c4151c', 0, 0, w, h);
    c.fillStyle = '#f6f2ee';
    c.beginPath();
    c.moveTo(0, h * .84);
    c.bezierCurveTo(w * .3, h * .55, w * .55, h * 1.05, w, h * .42);
    c.lineTo(w, h * .56);
    c.bezierCurveTo(w * .6, h * 1.14, w * .3, h * .72, 0, h * .98);
    c.fill();
    // Two tumblers of a dark drink and a plate of snacks, without any brand.
    for (const [x, y] of [[70, 34], [132, 52]]) {
      fill('#efe9de', x - 4, y - 4, 52, 112);
      fill('#4a1d12', x, y + 18, 44, 86);
      fill('#f3ece0', x + 8, y + 24, 8, 70);
    }
    dot('#efe9de', 250, 120, 48);
    for (let i = 0; i < 14; i++) dot(['#c9892f', '#a86a26', '#d9a441'][i % 3], 222 + random() * 56, 100 + random() * 36, 13);
  });
  cell('senthil', (w, h) => {
    fill('#efeee8', 0, 0, w, h);
    text('Design & DTP', 'bold 30px Arial, sans-serif', '#4a4d55', w * .24, h / 2);
    text('SENTHIL XEROX', 'bold 44px Arial, sans-serif', '#1c2455', w * .73, h / 2 + 2);
  });
  cell('veeraDoor', (w, h) => {
    fill('#1e5a2c', 0, 0, w, h);
    for (const x of [12, w / 2 + 6]) {
      fill('#c9d8b8', x, 12, w / 2 - 18, h - 20);
      fill('#f4e9bd', x, 12, w / 2 - 18, h * .3);
      fill('#5d6a58', x, h * .62, w / 2 - 18, h * .34);
      fill('#2b332c', x + 20, h * .46, 34, h * .24);
      fill('#f2f2ec', x + 26, h * .32, 54, 34);
      fill('#1e5a2c', x, h * .56, w / 2 - 18, 8);
    }
    for (const x of [w / 2 - 18, w / 2 + 12]) fill('#d9dcd6', x, h * .5, 6, 46);
  });
  cell('msDoor', (w, h) => {
    fill('#c8c9c6', 0, 0, w, h);
    fill('#1d3438', 12, 12, w - 24, h - 18);
    fill('#b9c9b4', w * .56, 30, w * .32, h * .5);
    fill('#c8c9c6', w / 2 - 5, 12, 10, h);
    text('A/C', 'bold 44px Arial, sans-serif', '#f4f6f6', w * .28, h * .2);
    fill('#e9ece9', w * .14, h * .46, w * .28, 16);
  });
  cell('menu', (w, h) => {
    fill('#ded9d6', 0, 0, w, h);
    fill('#b3356a', 0, 0, w, 24);
    for (let y = 34; y < h - 6; y += 18) { fill(y % 36 ? '#8d3b5c' : '#54566a', 8, y, 30 + random() * 36, 8); dot('#b4622c', w - 16, y + 4, 7); }
  });
  cell('yellow', (w, h) => {
    fill('#f7e32a', 0, 0, w, h);
    text('XEROX', 'bold 72px Arial, sans-serif', '#15140f', w / 2, h * .36);
    fill('#15140f', 62, h * .7, 110, 20);
    c.beginPath();
    c.moveTo(166, h * .62);
    c.lineTo(214, h * .7 + 10);
    c.lineTo(166, h * .88);
    c.fill();
  });
  return canvasTexture(canvas, { repeat: false });
}

// A flat board at (s, w), facing the road.
function board(boards, name, s, w, y0, y1, long) {
  const [x, y, cw, ch] = CELLS[name], g = new THREE.PlaneGeometry(long, y1 - y0), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (x + uv.getX(i) * cw) / 1024, 1 - (y + (1 - uv.getY(i)) * ch) / 1024);
  boards.push(g.rotateY(Math.PI / 2).translate(-w, (y0 + y1) / 2, s));
}

function signs(scene, walls, site, detail) {
  const boards = [];
  board(boards, 'msquare', 30.4, 7.8, 2.95, 4.1, 5.2);
  board(boards, 'veera', 46.7, 7.8, 3.3, 3.95, 3.45);
  board(boards, 'food', 46.7, 7.81, 2.95, 3.28, 2.9);
  board(boards, 'red', 52.7, 7.8, 2.95, 4.15, 4.1);
  board(boards, 'senthil', 52.7, 7.81, 2.6, 2.95, 4.1);
  board(boards, 'veeraDoor', 46.72, BAY - .02, .15, 2.62, 2.2);
  board(boards, 'msDoor', 30.66, BAY - .03, .02, 2.42, 1.75);
  if (detail) {
    board(boards, 'menu', 44.85, FRONT - .02, 1.75, 2.95, .46);
    // The yellow standing board by the print shop door.
    board(boards, 'yellow', 33.5, 5.4, .75, 1.65, 1.25);
    block(walls, '#2a2a28', 33.47, 33.53, 5.42, 5.48, 0, 1.6);
    site.obbs.push(rowBox(32.9, 34.1, 5.36, 5.5));
  }
  const map = signSheet();
  merged(scene, 'shop-row-signs', boards, glowAtNight(new THREE.MeshStandardMaterial({ map, emissive: '#ffffff', emissiveMap: map, roughness: .6, side: THREE.DoubleSide }), .55), { cast: false });
}

// A limb from a to b in the row frame, thinner at the far end.
function limb(a, b, r0, r1, sides) {
  const from = new THREE.Vector3(...a), along = new THREE.Vector3(...b).sub(from), long = along.length();
  const g = new THREE.CylinderGeometry(r1, r0, long, sides, 1, true).translate(0, long / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.normalize()));
  return g.translate(from.x, from.y, from.z);
}

// Where each tree's limbs end, for the crowns.
const tips = ({ s, w, forks }) => forks.map(([ds, dw, y]) => [-(w - LEAN + dw), y, s + ds]);

const forkOf = ({ s, w }) => [-(w - LEAN), FORK, s + .15];
const knees = (tree, tip, i) => tip.map((v, k) => forkOf(tree)[k] + (v - forkOf(tree)[k]) * .5 + [.12, -.25, i ? .3 : -.3][k]);
const twig = ([x, y, z], i) => [x + (i ? .5 : -.6), y + 1.1, z + (i ? -.6 : .7)];

function trunks(scene, tex, q) {
  const sides = q.tier === 'low' ? 6 : 10, parts = [];
  for (const tree of TREES) {
    const foot = [-tree.w, 0, tree.s], fork = forkOf(tree);
    const bend = [-(tree.w - LEAN * .25), FORK * .55, tree.s - .12];
    parts.push(limb(foot, bend, .34, .27, sides), limb(bend, fork, .28, .24, sides), limb([foot[0], -.02, foot[2]], [foot[0], .4, foot[2]], .52, .31, sides));
    tips(tree).forEach((tip, i) => {
      const knee = knees(tree, tip, i);
      parts.push(limb(fork, knee, .21, .16, sides), limb(knee, tip, .17, .07, sides));
      parts.push(limb(knee, twig(knee, i), .09, .03, 6));
    });
  }
  merged(scene, 'shop-row-trunks', parts, new THREE.MeshStandardMaterial({ map: tex.treeBark ?? null, color: '#f6e3cd', roughness: .95, emissive: '#2a211b' }));
}

// Long narrow leaves arching from one root.
function strapClump(leaves) {
  const positions = [], random = rng(318);
  for (let i = 0; i < leaves; i++) {
    const a = i / leaves * Math.PI * 2 + random() * .6, reach = .22 + random() * .18, high = .22 + random() * .2;
    const dx = Math.cos(a), dz = Math.sin(a), sx = -dz * .028, sz = dx * .028;
    const mx = dx * reach * .5, mz = dz * reach * .5, tip = [dx * reach, high * .55, dz * reach];
    positions.push(-sx * .5, 0, -sz * .5, sx * .5, 0, sz * .5, mx + sx, high, mz + sz, -sx * .5, 0, -sz * .5, mx + sx, high, mz + sz, mx - sx, high, mz - sz, mx - sx, high, mz - sz, mx + sx, high, mz + sz, ...tip);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.computeVertexNormals();
  return g;
}

function bedPlants(scene, low) {
  const spots = [], random = rng(2207);
  for (const [s0, s1] of [[23.75, 29.2], [32.35, 34.1]]) {
    for (let s = s0; s < s1; s += low ? .85 : .46) for (let w = 4.8; w < 7.55; w += low ? .9 : .55) {
      const at = rowPoint(s + (random() - .5) * .2, w + (random() - .5) * .2);
      if (Math.hypot(s - TREES[0].s, w - TREES[0].w) > .45) spots.push({ x: at.x, y: .06, z: at.z, scale: .75 + random() * .55, color: ['#5f8a2e', '#75a23a', '#4d7628', '#8aae45'][Math.floor(random() * 4)] });
    }
  }
  scatter(scene, 'shop-row-plants', strapClump(low ? 6 : 11), new THREE.MeshStandardMaterial({ roughness: .65, side: THREE.DoubleSide }), spots.length, (i) => spots[i]);
}

export function buildShopRow(scene, tex, q, site) {
  const detail = q.tier !== 'low', walls = [], roofs = [], ground = [];
  shops(walls, detail);
  sheds(walls, roofs, detail);
  forecourt(walls, ground, site, detail);
  soil(ground);
  signs(scene, walls, site, detail);

  const plaster = concreteMaterial(tex, '#ffffff', { paint: true });
  plaster.vertexColors = true;
  merged(scene, 'shop-row-walls', walls, plaster);
  merged(scene, 'shop-row-roofs', roofs, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .62, metalness: .2, side: THREE.DoubleSide }));
  for (let i = 0; i < ground.length; i++) {
    const g = ground[i], at = g.attributes.position, uv = g.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, at.getX(k) / SAND_TILE, at.getZ(k) / SAND_TILE);
  }
  merged(scene, 'shop-row-ground', ground, new THREE.MeshStandardMaterial({ map: sandySoil(), vertexColors: true, roughness: 1, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }), { cast: false });
  trunks(scene, tex, q);
  bedPlants(scene, !detail);

  const [ms0, ms1] = SHOPS.msquare, [v0] = SHOPS.veera, [, x1] = SHOPS.xerox;
  // The fronts stand a little behind their nominal line, so the canteen step stays walkable.
  site.obbs.push(rowBox(ms0, ms1, FRONT + .1, BACK), rowBox(v0, x1, FRONT + .1, BACK), rowBox(...SHOPS.shed), rowBox(...SHOPS.blueShed));
  for (const [s, w] of [[46.7, 7.3], [30.7, 7.3]]) site.lamps.push({ ...rowPoint(s, w), y: 2.7, kind: 'porch' });
}

// The trunks above are this part's own. The crowns are leaf clumps set on their limbs.
export function plantShopRow() {
  const loose = [], trunkList = [], random = rng(733);
  const at = new THREE.Matrix4().makeRotationY(ROW_TURN).setPosition(SHOP_ROAD.line[0][0], 0, SHOP_ROAD.line[0][1]), v = new THREE.Vector3();
  for (const tree of TREES) {
    trunkList.push({ ...rowPoint(tree.s, tree.w), r: .3 });
    const clump = ([x, y, z], s) => {
      v.set(x, 0, z).applyMatrix4(at);
      loose.push({ x: v.x, z: v.z, y, s: s * (.9 + random() * .2), rot: random() * 6.283 });
    };
    tips(tree).forEach((tip, i) => {
      for (const [dx, dy, dz, s] of [[0, -.7, 0, 2.3], [-.9, .1, .8, 1.7], [.7, .3, -.9, 1.6]]) clump([tip[0] + dx, tip[1] + dy, tip[2] + dz], s);
      const [x, y, z] = twig(knees(tree, tip, i), i);
      clump([x, y - .5, z], 1.1);
    });
  }
  return { loose, trunks: trunkList };
}
