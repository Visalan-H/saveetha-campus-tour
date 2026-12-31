import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { glowAtNight, mesh } from './materials.js';
import { makeCanvas, canvasTexture } from './textures.js';
import { canvasMap, sandySoil, SAND_TILE } from './roadside-textures.js';
import { scatter } from './slope-foot.js';
import { SHOP_ROAD, SHOPS, ROW_TURN, rowPoint, rowBox } from './nursing-site.js';
import { rng } from './rng.js';

// The low white shops and the sheds behind them, after night photos of December 2026, public
// walk films and satellite imagery. Every height and width is an estimate. Geometry is built
// in the row frame: x = -w (the fronts face +x, the road), z = s.

const WHITE = '#e6e3d8', SHADE = '#b2afa5', GRIME = '#9a968a';
const FRAME = '#cfccc2', GREEN = '#5fae48', RUST = '#8a3a31', PLY = '#9a7152';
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

// Lime-washed plaster, one tile for every wall here: ten metres along and ten high, so the
// stains hang under the ledges at 3, 4.2 and 8.6 m and the red splash sits on the ground.
const PLASTER = 10;
const plasterMaps = {};
export function plasterMaterial(low) {
  const size = low ? 512 : 1024;
  plasterMaps[size] ??= canvasMap(size, size, (c, r) => {
    c.scale(size / 1024, size / 1024);
    c.fillStyle = '#f1f0ea';
    c.fillRect(0, 0, 1024, 1024);
    const y = (metres) => 1024 - metres * 1024 / PLASTER;
    // Draws again across the side edges so the tile repeats without a seam.
    const blob = (colour, alpha, x, at, rx, ry) => {
      c.fillStyle = colour;
      for (const grow of [1, .72, .45]) {
        c.globalAlpha = alpha / 2;
        for (const shift of [-1024, 0, 1024]) {
          c.beginPath();
          for (let i = 0; i <= 14; i++) {
            const a = i / 14 * Math.PI * 2, k = grow * (.75 + .5 * Math.abs(Math.sin(a * 3 + x + at)));
            c[i ? 'lineTo' : 'moveTo'](x + shift + Math.cos(a) * rx * k, at + Math.sin(a) * ry * k);
          }
          c.fill();
        }
      }
    };
    for (let i = 0; i < 70; i++) blob(r() < .5 ? '#ffffff' : '#d9d6cc', .16 + r() * .2, r() * 1024, r() * 1024, 30 + r() * 90, 20 + r() * 60);
    for (const ledge of [8.6, 4.2, 3.02]) {
      for (let i = 0; i < 30; i++) {
        const x = r() * 1024, long = 12 + r() ** 2 * 80;
        blob('#8a8c84', .05 + r() * .07, x, y(ledge) + long * .7, 5 + r() * 22, long);
        blob('#8a8c84', .06, x, y(ledge) + 5, 24 + r() * 34, 6);
      }
    }
    // The splash of red soil has a ragged upper edge, over a damp dark foot.
    for (const [high, colour, alpha] of [[.66, '#b4886a', .2], [.46, '#b4886a', .18], [.3, '#a06c4c', .3], [.11, '#5f4433', .45]]) {
      c.globalAlpha = alpha;
      c.fillStyle = colour;
      c.beginPath();
      c.moveTo(0, 1024);
      const first = y(high);
      c.lineTo(0, first);
      for (let x = 0; x < 1024; x += 64) c.quadraticCurveTo(x + 8 + r() * 48, y(high * (.4 + r() * 1.3)), x + 64, x < 960 ? y(high * (.7 + r() * .5)) : first);
      c.lineTo(1024, 1024);
      c.fill();
    }
    for (let i = 0; i < 260; i++) blob('#8f5f42', .1, r() * 1024, y(r() ** 2 * .6), 4 + r() * 12, 2 + r() * 5);
    c.globalAlpha = .2;
    c.strokeStyle = '#6d6a62';
    c.lineWidth = .9;
    for (let i = 0; i < 8; i++) {
      let x = r() * 1024, at = y(.4 + r() * 8);
      c.beginPath();
      c.moveTo(x, at);
      for (let k = 0; k < 7; k++) c.lineTo(x += (r() - .5) * 16, at += 4 + r() * 12);
      c.stroke();
    }
    c.globalAlpha = 1;
  }, 6201);
  return new THREE.MeshStandardMaterial({ map: plasterMaps[size], vertexColors: true, roughness: .93 });
}

// Maps plaster in metres. Flat slabs on the ground take the plain middle of the tile.
export function plasterUv(g) {
  g.computeBoundingBox();
  const at = g.attributes.position, uv = g.attributes.uv, flat = g.boundingBox.max.y < .2;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (at.getX(i) + at.getZ(i)) / PLASTER, flat ? .2 : Math.min(.999, at.getY(i) / PLASTER));
  return g;
}

// Window glass: three rooms half seen behind dusty panes, and one white cell for gloss paint.
const glassMaps = {};
export function glassMap(low) {
  const size = low ? 512 : 1024;
  glassMaps[size] ??= canvasMap(size, size / 4, (c, r) => {
    c.scale(size / 1024, size / 1024);
    c.fillStyle = '#ffffff';
    c.fillRect(0, 0, 1024, 256);
    for (let cell = 0; cell < 3; cell++) {
      const x = cell * 256, box = (colour, alpha, dx, dy, w, h) => { c.globalAlpha = alpha; c.fillStyle = colour; c.fillRect(x + dx, dy, w, h); };
      box('#27333a', 1, 0, 0, 256, 256);
      // Curtain folds, a shelf and a tube light inside.
      const from = [0, 150, 90][cell], wide = [104, 106, 70][cell];
      for (let k = 0; k < wide; k += 13) box(['#8d8674', '#6f7f86', '#93786a'][cell], .3 + .2 * (k % 26 ? 1 : 0), from + k, 0, 11, 200 - r() * 26);
      box('#6d6254', .5, 20 + cell * 40, 168, 120, 14);
      box('#514a40', .5, 40 + cell * 50, 182, 24, 74);
      box('#dfe6da', .32, 60 + cell * 30, 34, 80, 7);
      // The sky lies pale across the top, and dust gathers along the foot.
      for (let k = 0; k < 6; k++) box('#b7cbd8', .09, 0, 0, 256, 96 - k * 15);
      c.globalAlpha = .13;
      c.fillStyle = '#d6e4ee';
      c.beginPath();
      c.moveTo(x + 40, 0);
      c.lineTo(x + 120, 0);
      c.lineTo(x + 30, 256);
      c.lineTo(x, 256);
      c.lineTo(x, 110);
      c.fill();
      for (let k = 0; k < 5; k++) box('#a89478', .13, 0, 256 - 46 + k * 9, 256, 46 - k * 9);
    }
    c.globalAlpha = 1;
  }, 6207, { repeat: false });
  return glassMaps[size];
}

// Points a face at one cell of the glass map; cell 3 is plain paint.
export function glassUv(g, cell) {
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, cell === 3 ? .875 : (cell + .02 + uv.getX(i) * .96) / 4, cell === 3 ? .5 : uv.getY(i));
  return g;
}

export function tint(g, color, k = 1) {
  const c = new THREE.Color(color).multiplyScalar(k), values = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < values.length; i += 3) c.toArray(values, i);
  return g.setAttribute('color', new THREE.BufferAttribute(values, 3));
}

function merged(scene, name, parts, material, opts) {
  const g = mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)));
  g.applyMatrix4(new THREE.Matrix4().makeRotationY(ROW_TURN).setPosition(SHOP_ROAD.line[0][0], 0, SHOP_ROAD.line[0][1]));
  scene.add(mesh(g, material, { name, ...opts }));
}

// A block from s0 to s1 and w0 to w1.
function block(parts, color, s0, s1, w0, w1, y0, y1) {
  parts.push(tint(new THREE.BoxGeometry(w1 - w0, y1 - y0, s1 - s0).translate(-(w0 + w1) / 2, (y0 + y1) / 2, (s0 + s1) / 2), color));
}

// The same with its edges knocked off, for piers a visitor walks up to.
function pier(parts, color, s0, s1, w0, w1, y0, y1) {
  const g = new RoundedBoxGeometry(w1 - w0, y1 - y0, s1 - s0, 1, .035);
  parts.push(tint(g.translate(-(w0 + w1) / 2, (y0 + y1) / 2, (s0 + s1) / 2), color));
}

// Glass, frames, gates and gloss paint share one shiny material.
function gloss(parts, color, s0, s1, w0, w1, y0, y1, cell = 3) {
  block(parts, color, s0, s1, w0, w1, y0, y1);
  glassUv(parts.at(-1), cell);
}

// A window on the wall face at `w`: a frame standing proud of the glass, a sill and bars.
function windowPane(walls, shine, s0, s1, w, y0, y1, bars, cell) {
  gloss(shine, '#ffffff', s0, s1, w - .012, w + .02, y0, y1, cell);
  for (const y of [y0, y0 + (y1 - y0) * .7, y1]) gloss(shine, FRAME, s0 - .05, s1 + .05, w - .08, w, y - .03, y + .03);
  for (const s of [s0 - .025, (s0 + s1) / 2, s1 + .025]) gloss(shine, FRAME, s - .025, s + .025, w - .08, w, y0, y1);
  block(walls, '#d6d3c8', s0 - .12, s1 + .12, w - .2, w, y0 - .1, y0 - .03);
  if (!bars) return;
  const n = Math.max(3, Math.round((s1 - s0) / .16));
  for (let i = 1; i < n; i++) {
    const s = s0 + (s1 - s0) * i / n;
    gloss(shine, '#9a9a92', s - .008, s + .008, w - .11, w - .095, y0, y1);
  }
}

// One leaf of a white welded gate, hinged at (s, w) and turned `open` from the wall.
function grille(parts, s, w, wide, open, detail) {
  const leaf = [], n = detail ? 8 : 4;
  for (let i = 0; i <= n; i++) leaf.push(new THREE.BoxGeometry(.026, 2.35, .026).translate(0, 1.18, wide * i / n));
  for (const y of [.08, .55, 1.15, 1.75, 2.34]) leaf.push(new THREE.BoxGeometry(.034, .04, wide).translate(0, y, wide / 2));
  for (const g of leaf) parts.push(glassUv(tint(g.rotateY(open).translate(-w, 0, s), '#d8d6cc'), 3));
}

// A welded window guard that stands off the wall on short arms.
function guard(parts, s0, s1, w, y0, y1, detail) {
  const n = detail ? Math.round((s1 - s0) / .19) : 3;
  for (let i = 0; i <= n; i++) gloss(parts, '#dedcd2', s0 + (s1 - s0) * i / n - .012, s0 + (s1 - s0) * i / n + .012, w, w + .024, y0, y1);
  for (const y of [y0, y0 + (y1 - y0) / 3, y0 + (y1 - y0) * 2 / 3, y1]) {
    gloss(parts, '#dedcd2', s0, s1, w - .006, w + .03, y - .018, y + .018);
    for (const s of [s0, s1]) if (y === y0 || y === y1) gloss(parts, '#c4c1b6', s - .014, s + .014, w, BAY, y - .014, y + .014);
  }
}

// A rolled steel shutter: rounded slats, each a little different, dusty low down.
function shutter(parts, s0, s1, w, high, detail) {
  const pitch = detail ? .1 : .32, positions = [], colours = [], random = rng(5119), dust = new THREE.Color('#a8826a');
  const profile = [[0, -.008], [.18, .026], [.72, .03], [1, -.008]];
  for (let y = 0; y < high - .01; y += pitch) {
    const tone = new THREE.Color(RUST).multiplyScalar(.88 + random() * .24);
    for (let k = 0; k < 3; k++) {
      const [a, b] = [profile[k], profile[k + 1]].map(([t, out]) => ({ y: y + t * pitch, x: -w + out, c: tone.clone().lerp(dust, Math.max(0, 1 - (y + t * pitch) / .8) * .7 + (k === 2 ? .12 : 0)) }));
      for (const [p, s] of [[a, s0], [b, s0], [a, s1], [a, s1], [b, s0], [b, s1]]) {
        positions.push(p.x, p.y, s);
        colours.push(p.c.r, p.c.g, p.c.b);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(positions.length / 3 * 2), 2));
  g.computeVertexNormals();
  parts.push(glassUv(g, 3));
}

function airConditioner(parts, s, w, y, detail) {
  block(parts, '#c9c7bf', s - .3, s, w - .45, w + .45, y, y + .6);
  if (detail) parts.push(tint(new THREE.CircleGeometry(.22, 14).rotateY(Math.PI).translate(-(w - .1), y + .3, s - .305), '#3a3d3d'));
}

function shops(walls, shine, detail, obbs) {
  const [ms0, ms1] = SHOPS.msquare, [v0] = SHOPS.veera, [x0, x1] = SHOPS.xerox;
  // Recessed wall, deep fascia and grimy coping of both white blocks. The canteen door opens
  // into a room.
  block(walls, SHADE, ms0, ms1, BAY, BACK, 0, TOP);
  block(walls, WHITE, v0, 45.6, BAY, BACK, 0, TOP);
  block(walls, WHITE, 47.85, x1, BAY, BACK, 0, TOP);
  block(walls, WHITE, 45.6, 47.85, BAY, BACK, 2.6, TOP);
  block(walls, WHITE, 45.6, 47.85, 11.4, BACK, 0, 2.6);
  for (const [s0, s1] of [[ms0, ms1], [v0, x1]]) {
    block(walls, WHITE, s0, s1, FRONT - .08, BAY, 3, TOP);
    block(walls, GRIME, s0 - .06, s1 + .06, FRONT - .16, BAY + .05, TOP, TOP + .1);
    block(walls, '#b9b5a9', s0, s1, FRONT - .1, FRONT - .08, TOP - .16, TOP - .1);
  }
  const post = (s) => pier(walls, WHITE, s - .3, s + .3, FRONT - .14, BAY, 0, 3.12);
  // A boxed lintel stands out over each window bay.
  const lintel = (s0, s1) => pier(walls, WHITE, s0, s1, FRONT - .3, BAY, 2.55, 3.02);
  for (const [s0, s1] of [[25.5, 27.1], [27.6, 28.8], [32.55, 33.5], [43.5, 44.6]]) lintel(s0, s1);
  for (const s of [ms0 + .29, 27.35, 29.05, 32.3, ms1 - .29]) post(s);
  // The north end rises a little above the rest.
  block(walls, WHITE, ms0, ms0 + .5, FRONT - .12, BAY, TOP, TOP + .45);
  windowPane(walls, shine, 25.65, 26.95, BAY - .02, .95, 2.35, detail, 0);
  windowPane(walls, shine, 27.75, 28.65, BAY - .02, .55, 2.45, false, 1);
  windowPane(walls, shine, 32.7, 33.4, BAY - .02, .95, 2.35, detail, 2);
  guard(shine, 27.58, 28.84, FRONT - .06, .25, 2.5, detail);
  if (detail) guard(shine, 25.55, 27.05, BAY - .28, .9, 2.45, detail);
  // The deepest boxed lintel is over the door.
  pier(walls, WHITE, 29.35, 32, FRONT - .3, BAY, 2.45, 3.02);
  gloss(shine, FRAME, 29.7, 31.65, BAY - .12, BAY, 2.42, 2.52);
  for (const s of [29.72, 31.6]) gloss(shine, FRAME, s, s + .06, BAY - .12, BAY, 0, 2.45);
  grille(shine, 29.33, BAY - .2, 1.15, 0, detail);
  // The south leaf stands swung out, as the day film shows.
  const s = 32.02, w = BAY - .15, width = 1.15, angle = Math.PI / 2 + .25;
  grille(shine, s, w, width, angle, detail);
  const centre = rowPoint(s + Math.cos(angle) * width / 2, w - Math.sin(angle) * width / 2);
  obbs.push({ ...centre, ux: Math.sin(ROW_TURN + angle), uz: Math.cos(ROW_TURN + angle), hu: width / 2, hv: .017, maxY: 2.36 });
  airConditioner(walls, ms0, 9.6, 2.15, detail);
  airConditioner(walls, ms0, 11, 2.15, detail);

  // Canteen: green gloss door piers, a window bay to the north and a boarded one to the south.
  for (const s of [v0 + .29, 44.82, 50.35]) post(s);
  // Scuffs and red dust darken the paint low down.
  for (const s of [45.35, 48.1]) {
    for (const [y0, y1, color] of [[0, .14, '#6a4c36'], [.14, .42, '#647a45'], [.42, 3.12, GREEN]]) gloss(shine, color, s - .26, s + .26, FRONT - .14, BAY, y0, y1);
  }
  gloss(shine, GREEN, 45.6, 47.85, BAY - .06, BAY, 2.62, 3);
  windowPane(walls, shine, 43.7, 44.4, BAY - .02, .9, 2.3, detail, 1);
  block(walls, PLY, 48.55, 50, BAY - .08, BAY, 1.15, 2.45);
  block(walls, '#c2bdb0', 48.55, 50, BAY - .06, BAY, .2, 1.15);
  if (detail) for (const s of [49.02, 49.5]) block(walls, '#6f4a30', s, s + .015, BAY - .09, BAY - .08, 1.15, 2.45);

  // The room behind the door: tiled floor, dim side walls and ceiling.
  block(walls, '#9d978a', 45.6, 47.85, BAY - .1, 11.4, 0, .15);
  for (const s of [45.6, 47.81]) block(walls, '#777166', s, s + .04, BAY + .02, 11.4, .15, 2.6);
  block(walls, '#8b877c', 45.6, 47.85, BAY + .02, 11.4, 2.56, 2.6);
  // Aluminium frames: one leaf closed, the other folded back into the room.
  const alloy = '#b9bdbb';
  gloss(shine, alloy, 45.62, 47.83, BAY - .06, BAY + .02, 2.45, 2.55);
  for (const s of [45.62, 46.69, 47.77]) gloss(shine, alloy, s, s + .06, BAY - .05, BAY + .01, .15, 2.45);
  for (const y of [.15, 1.05]) gloss(shine, alloy, 45.68, 46.69, BAY - .04, BAY, y, y + .08);
  gloss(shine, '#4d5254', 46.52, 46.56, BAY - .09, BAY - .04, .95, 1.4);
  for (const y of [.17, 1.05, 2.33]) gloss(shine, alloy, 47.73, 47.77, BAY, BAY + .95, y, y + .08);
  gloss(shine, alloy, 47.73, 47.77, BAY + .91, BAY + .97, .17, 2.41);

  // Xerox shop: a rust-red roller shutter in its channels, under a drum box.
  for (const s of [x0 + .45, x1 - .25]) post(s);
  shutter(shine, 51.25, 54.5, BAY - .08, 2.5, detail);
  for (const s of [51.19, 54.48]) gloss(shine, '#6a605a', s, s + .08, BAY - .16, BAY, 0, 2.55);
  gloss(shine, '#8b5a4e', 51.25, 54.5, BAY - .13, BAY - .08, 0, .08);
  block(walls, '#77716a', 51.2, 54.55, BAY - .2, BAY, 2.5, 2.75);
  if (detail) {
    for (const s of [52.2, 53.5]) gloss(shine, '#c2b9a8', s, s + .09, BAY - .14, BAY - .09, .03, .09);
    // A machine and a carton left outside the shutter.
    pier(walls, '#d0d0c9', 53.55, 54.35, 7.75, 8.35, 0, .72);
    block(walls, '#45484a', 53.6, 54.3, 7.73, 7.75, .42, .62);
    pier(walls, '#9b7a50', 53.75, 54.2, 7.85, 8.3, .72, 1.05);
  }
}

// A step of red tiles at the canteen door, red pavers to both doors and the kerbed bed. Feet
// have worn the tiles pale where people walk in.
function forecourt(walls, ground, site, detail) {
  const tile = ['#a8604e', '#b47060', '#9a5646', '#ad6b59'], random = rng(4471);
  const worn = (s, w, centre) => new THREE.Color(tile[Math.floor(random() * 4)]).lerp(new THREE.Color('#c9a895'), Math.max(0, 1 - Math.abs(s - centre) / 1.1) * (.45 + random() * .4));
  for (let s = 45.6; s < 47.8; s += .366) for (let w = 7.55; w < 8.9; w += .333) walls.push(tint(new THREE.BoxGeometry(.323, .15, .356).translate(-(w + .161), .075, s + .178), worn(s + .18, w, 46.7), 1.1));
  site.obbs.push({ ...rowBox(45.6, 47.8, 7.55, 8.1), maxY: .15, surface: true });
  const pave = (s0, s1, w0, w1, centre) => {
    const ds = detail ? .3 : 1.1, dw = detail ? .2 : 1.1;
    for (let s = s0, row = 0; s < s1 - .05; s += ds, row++) for (let w = w0 - (row % 2) * dw / 2; w < w1 - .05; w += dw) {
      const a = Math.max(w0, w), b = Math.min(w1, w + dw - .015);
      ground.push(tint(new THREE.PlaneGeometry(b - a, Math.min(ds - .015, s1 - s)).rotateX(-Math.PI / 2).translate(-(a + b) / 2, .062, s + Math.min(ds, s1 - s) / 2), worn(s, w, centre), 2.1));
    }
  };
  pave(45, 48.6, 3.85, 7.55, 46.7);
  pave(29.6, 31.9, 3.85, BAY, 30.7);
  const kerb = (s0, s1, w0, w1) => {
    block(walls, '#77716a', s0, s1, w0, w1, 0, .18);
    site.kerbs.push({ ...rowBox(s0, s1, w0, w1), maxY: .18 });
  };
  for (const [s0, s1] of [[23.4, 29.45], [32.05, 34.4]]) {
    kerb(s0, s1, 4.35, 4.55);
    for (const s of [s0, s1 - .2]) kerb(s, s + .2, 4.55, 7.7);
  }
  // Dry leaves blown against the wall foot and into the corners of the step.
  for (let i = 0; detail && i < 220; i++) {
    const s = i % 4 ? 34.5 + random() * 20 : 45 + (i % 8 ? 0 : 3) + random() * .6;
    const w = i % 4 ? 7.95 - random() ** 3 * 1.4 : 7.5 - random() * .5;
    ground.push(tint(new THREE.CircleGeometry(.03 + random() * .035, 5).rotateX(-Math.PI / 2).scale(1, 1, .55).rotateY(random() * 6.283).translate(-w, .07, s), ['#a88a4c', '#8a6a38', '#b59a62'][i % 3], 2));
  }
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
    walls.push(tint(g.clone().translate(w === w0 ? -.02 : .02, 0, 0), WHITE));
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
  roof(roofs, walls, [s0, s1], w0 + .35, w1, 7.6, 9, '#8d6f55', [w1], detail);

  const [b0, b1, c0, c1] = SHOPS.blueShed;
  block(walls, WHITE, b0, b1, c0, c1, 0, 6.8);
  for (let s = b0; s <= b1; s += (b1 - b0) / 4) block(walls, '#efece2', s - .2, s + .2, c0 - .2, c0, 0, 6.8);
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
    fill('#0f2f66', 0, h - 22, w, 22);
    fill('#09183a', 0, h - 8, w, 8);
    // Eyelets and the cord that ties the sheet.
    for (let x = 14; x < w; x += 166) for (const y of [11, h - 15]) { dot('#c9ced4', x, y, 6); dot('#1b2230', x, y, 3); }
    // Long creases where the sheet hangs slack.
    for (let x = 90; x < w; x += 190) fill('rgba(255,255,255,.09)', x, 0, 26, h);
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
    // A sun-bleached photo of dishes, too faint to make out.
    c.globalAlpha = .16;
    for (let i = 0; i < 260; i++) dot(['#c9892f', '#8a4a22', '#e8e2cf', '#5f7d32', '#b23b28'][i % 5], 70 + random() * (w - 140), 14 + random() * (h - 28), 6 + random() * 26);
    c.globalAlpha = 1;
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
    // The lettering at this end cannot be read in the photos, so it stays as faint strokes.
    for (let x = 40; x < w * .42; x += 9 + random() * 9) fill('rgba(74,77,85,.35)', x, h * .36 + random() * 6, 3 + random() * 6, 10 + random() * 10);
    text('SENTHIL XEROX', 'bold 44px Arial, sans-serif', '#1c2455', w * .73, h / 2 + 2);
  });
  cell('veeraDoor', (w, h) => {
    // The back of the canteen room: a lit wall, and a steel counter.
    fill('#8f897a', 0, 0, w, h);
    fill('#b3ad9a', 0, 20, w, h * .5);
    fill('#f4f7e8', 40, 34, w - 90, 9);
    fill('#7e3a2c', 26, 62, 82, 40);
    for (let y = 68; y < 98; y += 8) fill('#e8dcc0', 34, y, 62, 3);
    fill('#aeb4b3', 0, h * .6, w, 14);
    fill('#636a6a', 0, h * .6 + 14, w, h * .2);
    for (const x of [30, 92]) fill('#cfd3d0', x, h * .53, 34, 20);
    fill('#5a5449', 0, h * .82, w, h * .18);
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

// A board at (s, w), facing the road. A slack printed sheet bellies out and dips along its foot.
function board(boards, name, s, w, y0, y1, long, slack = 0) {
  const [x, y, cw, ch] = CELLS[name], g = new THREE.PlaneGeometry(long, y1 - y0, slack ? 18 : 1, slack ? 4 : 1), uv = g.attributes.uv, at = g.attributes.position;
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i), v = uv.getY(i);
    if (slack) {
      at.setY(i, at.getY(i) - slack * (1 - v) * Math.abs(Math.sin(u * Math.PI * 3)));
      at.setZ(i, slack * (Math.sin(v * Math.PI) * .7 + .3 * Math.sin(u * 23)) * Math.sin(u * Math.PI));
    }
    uv.setXY(i, (x + u * cw) / 1024, 1 - (y + (1 - v) * ch) / 1024);
  }
  g.computeVertexNormals();
  boards.push(g.rotateY(Math.PI / 2).translate(-w, (y0 + y1) / 2, s));
}

function signs(scene, walls, site, detail) {
  const boards = [];
  board(boards, 'msquare', 30.4, 7.66, 3, 4.18, 5.4, .06);
  board(boards, 'veera', 46.7, 7.8, 3.3, 3.95, 3.45);
  board(boards, 'food', 46.7, 7.81, 2.95, 3.28, 2.9);
  board(boards, 'red', 52.7, 7.8, 2.95, 4.15, 4.1);
  board(boards, 'senthil', 52.7, 7.81, 2.6, 2.95, 4.1);
  board(boards, 'veeraDoor', 46.72, 11.38, .15, 2.56, 2.25);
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

// Smooth grey-brown bark with faint furrows, short cross marks and pale patches.
const barkMaps = {};
export function barkMaterial(low) {
  const size = low ? 128 : 256;
  barkMaps[size] ??= canvasMap(size, size * 2, (c, r) => {
    c.scale(size / 256, size / 256);
    c.fillStyle = '#7b6e60';
    c.fillRect(0, 0, 256, 512);
    const marks = (n, colours, alpha, w, h) => {
      for (let i = 0; i < n; i++) {
        c.globalAlpha = alpha * (.4 + r() * .6);
        c.fillStyle = colours[i % colours.length];
        const x = r() * 256, y = r() * 512, wide = w * (.4 + r()), high = h * (.4 + r());
        for (const ox of [-256, 0, 256]) for (const oy of [-512, 0, 512]) {
          c.beginPath();
          c.ellipse(x + ox, y + oy, wide, high, 0, 0, Math.PI * 2);
          c.fill();
        }
      }
    };
    marks(70, ['#aaa492', '#54473b', '#8e8274'], .6, 22, 40);
    marks(190, ['#43382e', '#584c40'], .65, 2.2, 26);
    marks(130, ['#4f443a', '#bab3a2'], .55, 7, 1.4);
    marks(500, ['#5c5146', '#b0a898'], .5, 1.8, 2.4);
    c.globalAlpha = 1;
  }, 6209);
  return new THREE.MeshStandardMaterial({ map: barkMaps[size], color: '#ffffff', roughness: .95, emissive: '#1d1813' });
}

const vec = (p) => new THREE.Vector3(...p);

// One tapered tube bent smoothly through `points`, with knots and, on a trunk, a flared foot.
// `until` stops it part way, which gives a sleeve that follows the same shape.
export function tube(points, radii, sides, rings, seed, { flare = false, until = 1, swell = 1 } = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map(vec), false, 'centripetal'), random = rng(seed);
  const knots = Array.from({ length: 3 }, () => ({ t: .08 + random() * .6, a: random() * 6.283, high: .25 + random() * .3 }));
  const positions = [], uvs = [], indices = [], along = new THREE.Vector3(), side = new THREE.Vector3(1, 0, 0), over = new THREE.Vector3();
  let run = 0, last = curve.getPoint(0);
  for (let i = 0; i <= rings; i++) {
    const ring = i / rings * until, centre = curve.getPoint(ring);
    run += centre.distanceTo(last);
    last = centre;
    along.copy(curve.getTangent(ring));
    side.addScaledVector(along, -side.dot(along)).normalize();
    over.crossVectors(along, side);
    const step = ring * (radii.length - 1), k = Math.min(radii.length - 2, Math.floor(step)), radius = THREE.MathUtils.lerp(radii[k], radii[k + 1], step - k);
    for (let j = 0; j <= sides; j++) {
      const a = j / sides * Math.PI * 2;
      let thick = swell + .05 * Math.sin(a * 3 + ring * 19 + seed) + .035 * Math.sin(a * 2 - ring * 41);
      for (const knot of knots) thick += knot.high * Math.exp(-(((ring - knot.t) / .03) ** 2)) * Math.max(0, Math.cos(a - knot.a)) ** 3;
      if (flare) thick += Math.exp(-Math.max(0, centre.y) / .17) * (.5 + .34 * Math.cos(a * 4 + seed));
      const r = radius * thick, x = Math.cos(a) * r, y = Math.sin(a) * r;
      positions.push(centre.x + side.x * x + over.x * y, centre.y + side.y * x + over.y * y, centre.z + side.z * x + over.z * y);
      uvs.push(j / sides * 2, run / 2);
    }
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < sides; j++) {
    const a = i * (sides + 1) + j, b = a + 1, c = a + sides + 1;
    indices.push(a, b, c, b, c + 1, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  const normal = g.attributes.normal;
  for (let i = 0; i <= rings; i++) {
    const a = i * (sides + 1), b = a + sides;
    over.fromBufferAttribute(normal, a).add(along.fromBufferAttribute(normal, b)).normalize();
    for (const at of [a, b]) normal.setXYZ(at, over.x, over.y, over.z);
  }
  return g;
}

// A leaning tree in the row frame: foot at (s, w), and each limb's end as (ds, dw, y).
const forkOf = ({ s, w }) => [-(w - LEAN), FORK, s + .15];
const tips = ({ s, w, forks }) => forks.map(([ds, dw, y]) => [-(w - LEAN + dw), y, s + ds]);
const knees = (tree, tip, i) => tip.map((v, k) => forkOf(tree)[k] + (v - forkOf(tree)[k]) * .5 + [.12, -.25, i ? .3 : -.3][k]);
const twig = ([x, y, z], i) => [x + (i ? .5 : -.6), y + 1.1, z + (i ? -.6 : .7)];

// The trunk runs on into the first limb, so no joint can open. The others start inside it.
const spine = (tree) => [[-tree.w, -.03, tree.s], [-(tree.w - LEAN * .2), FORK * .52, tree.s - .1], forkOf(tree), knees(tree, tips(tree)[0], 0), tips(tree)[0]];
const RADII = [.29, .24, .22, .14, .05];

export function treeParts(tree, low) {
  const sides = low ? 6 : 10, seed = Math.round(tree.s * 7), main = new THREE.CatmullRomCurve3(spine(tree).map(vec), false, 'centripetal');
  const inside = (t) => main.getPoint(t).toArray();
  const [x, y, z] = forkOf(tree), second = tips(tree)[1];
  const parts = [
    tube(spine(tree), RADII, sides, low ? 9 : 30, seed, { flare: true }),
    tube([inside(.4), knees(tree, second, 1), second], [.19, .13, .045], low ? 5 : 8, low ? 5 : 16, seed + 1),
    ...tips(tree).map((tip, i) => {
      const knee = knees(tree, tip, i), end = twig(knee, i);
      return tube([knee, knee.map((v, k) => (v + end[k]) / 2 + [.14, .08, -.1][k]), end], [.09, .06, .02], 5, low ? 2 : 7, seed + 2 + i);
    }),
  ];
  if (!low) parts.push(tube([inside(.46), [x + .55, y + 1.2, z - .5], [x + .75, y + 2.7, z - 1.1]], [.12, .08, .025], 7, 12, seed + 5));
  return parts;
}

// A sleeve of white wash on the foot of a tree, its top edge uneven.
export const whitewash = (tree, low) => tube(spine(tree), RADII, low ? 6 : 10, low ? 4 : 10, Math.round(tree.s * 7), { flare: true, until: .24, swell: 1.035 });

// Leaf clumps for a tree's crown, each with its base on a limb so its thin stems start inside
// the wood. Points are in the row frame.
export const crown = (tree) => tips(tree).flatMap((tip, i) => {
  const knee = knees(tree, tip, i);
  return [[tip, 2.4], [tip.map((v, k) => knee[k] + (v - knee[k]) * .55), 2], [twig(knee, i), 1.6]];
});

// Long narrow leaves from one root. Some stand, some have broken over, a few turn yellow.
export function strapClump(leaves) {
  const positions = [], colours = [], random = rng(318);
  for (let i = 0; i < leaves; i++) {
    const a = i / leaves * Math.PI * 2 + random() * 1.4, reach = .16 + random() * .34, high = .14 + random() * .38, broken = random() < .22;
    const dx = Math.cos(a), dz = Math.sin(a), wide = .016 + random() * .022;
    const tone = new THREE.Color(random() < .17 ? '#d8c95c' : ['#ffffff', '#c4d8b0', '#e4efc4', '#9fb590'][i % 4]);
    // Points along the blade as [reach, height, half width].
    const spine = broken ? [[0, 0, .6], [.35, .8, 1], [.62, .9, .9], [1.15, .08, .1]] : [[0, 0, .6], [.22, .62, 1], [.6, 1, .75], [1, .62 + random() * .3, .05]];
    for (let k = 0; k < 3; k++) {
      const edge = ([r, h, wf]) => [-1, 1].map((side) => [dx * reach * r - dz * wide * wf * side, high * h, dz * reach * r + dx * wide * wf * side]);
      const [p, q] = edge(spine[k]), [m, n] = edge(spine[k + 1]);
      for (const v of [p, q, n, p, n, m]) {
        positions.push(...v);
        const dim = .72 + .28 * Math.min(1, v[1] / .2);
        colours.push(tone.r * dim, tone.g * dim, tone.b * dim);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  g.computeVertexNormals();
  return g;
}

export const strapMaterial = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .65, side: THREE.DoubleSide });

function bedPlants(scene, low) {
  const spots = [], random = rng(2207);
  for (const [s0, s1] of [[23.75, 29.2], [32.35, 34.1]]) {
    for (let s = s0; s < s1; s += low ? .85 : .46) for (let w = 4.8; w < 7.55; w += low ? .9 : .55) {
      const at = rowPoint(s + (random() - .5) * .34, w + (random() - .5) * .3);
      if (Math.hypot(s - TREES[0].s, w - TREES[0].w) > .5 && random() > .08) spots.push({ x: at.x, y: .05, z: at.z, scale: .6 + random() * .75, tilt: (random() - .5) * .25, color: ['#5c7f36', '#6e9140', '#4b6c2c', '#86994a', '#77803c'][Math.floor(random() * 5)] });
    }
  }
  scatter(scene, 'shop-row-plants', strapClump(low ? 5 : 13), strapMaterial(), spots.length, (i) => spots[i]);
}

export function buildShopRow(scene, tex, q, site) {
  const detail = q.tier !== 'low', walls = [], shine = [], roofs = [], ground = [];
  shops(walls, shine, detail, site.obbs);
  sheds(walls, roofs, detail);
  forecourt(walls, ground, site, detail);
  soil(ground);
  signs(scene, walls, site, detail);

  merged(scene, 'shop-row-walls', walls.map((g) => plasterUv(g.index ? g.toNonIndexed() : g)), plasterMaterial(!detail));
  merged(scene, 'shop-row-gloss', shine, new THREE.MeshStandardMaterial({ map: glassMap(!detail), vertexColors: true, roughness: .26, metalness: .2, side: THREE.DoubleSide }));
  merged(scene, 'shop-row-roofs', roofs, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .62, metalness: .2, side: THREE.DoubleSide }));
  for (let i = 0; i < ground.length; i++) {
    const g = ground[i], at = g.attributes.position, uv = g.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, at.getX(k) / SAND_TILE, at.getZ(k) / SAND_TILE);
  }
  merged(scene, 'shop-row-ground', ground, new THREE.MeshStandardMaterial({ map: sandySoil(), vertexColors: true, roughness: 1, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }), { cast: false });
  merged(scene, 'shop-row-trunks', TREES.flatMap((tree) => treeParts(tree, !detail)), barkMaterial(!detail));
  bedPlants(scene, !detail);

  const [ms0, ms1] = SHOPS.msquare, [v0] = SHOPS.veera, [, x1] = SHOPS.xerox;
  // The fronts stand a little behind their nominal line, so the canteen step stays walkable.
  site.obbs.push(rowBox(ms0, ms1, FRONT + .1, BACK), rowBox(v0, x1, FRONT + .1, BACK), rowBox(...SHOPS.shed), rowBox(...SHOPS.blueShed));
  for (const [s, w] of [[46.7, 7.3], [30.7, 7.3]]) site.lamps.push({ ...rowPoint(s, w), y: 2.7, kind: 'porch' });
}

// The trunks above are this part's own. The crowns are leaf clumps.
export function plantShopRow() {
  const loose = [], trunkList = [], random = rng(733);
  for (const tree of TREES) {
    trunkList.push({ ...rowPoint(tree.s, tree.w), r: .3 });
    for (const [[x, y, z], s] of crown(tree)) loose.push({ ...rowPoint(z, -x), y, s: s * (.9 + random() * .2), rot: random() * 6.283 });
  }
  return { loose, trunks: trunkList };
}
