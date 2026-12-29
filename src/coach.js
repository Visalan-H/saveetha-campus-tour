import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BUS, BUS_LOT } from './site.js';
import { busCabin } from './bus-cabin.js';
import { makeCanvas, canvasTexture, rng } from './textures.js';
import { join, curve, spread, skin, smoothSeams, loft, pipe, turned, Parts, lacquer, clearGlass, fittingsMaterial, RUBBER, PLASTIC, GLOSS, CHROME, STEEL } from './loft.js';

// The yellow college coach. The yard and road photographs show a rounded shell
// with a black window band, horn mirrors, roof pods and tall rear lamps. Fine
// fittings are approximate. Local +Z is the front, +X the door side, in metres.
const HALF = BUS.length / 2, FRONT = 5.22, REAR = -5.35, AXLE = BUS.halfWheelbase, HUB = BUS_LOT.y + 0.5, ARCH = 0.575;
const SECTION = [[1.2, 0.4], [1.255, 0.58], [1.26, 1], [1.26, 1.62], [1.222, 2.72], [1.15, 2.93], [0.95, 3.07], [0.5, 3.135], [0, 3.16]];
const SIDE = 5;
// The passenger door, painted on the shell. The coach in use opens it for real.
const DOOR = { z0: 4.16, z1: 5.03, y0: 0.5, y1: 2.8 }, DOOR_MIDDLE = (DOOR.z0 + DOOR.z1) / 2;
const DOOR_SWING = 1.42;
const PASSENGER_ROWS = Array.from({ length: 10 }, (_, row) => -4.75 + row * 0.86);
const YELLOW = '#f2c60e', BLACK = '#0d1012';
const DENSITY = {
  near: { side: [1, 1, 2, 3, 3], roof: [2, 3, 3], along: 26, rings: 10, tyre: 32 },
  far: { side: [1, 1, 1, 1, 1], roof: [1, 1, 1], along: 5, rings: 5, tyre: 14 },
  distant: { side: [1, 1, 1, 1, 1], roof: [1, 1, 1], along: 3, rings: 3, tyre: 14 },
};

// Paint sheet in pixels: two sides, the roof, then both ends at a finer scale.
const SHEET = 2048, SCALE = SHEET / BUS.length, SIDE_H = 484, SIDE_TOP = 2.95, ROOF = [976, 112], ENDS = 1096, END_SCALE = 344, REAR_X = 1000;

// The nose curves in plan and the screen leans back.
function warp(g) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), w = THREE.MathUtils.clamp((z - FRONT + 1.2) / 1.2, 0, 1) ** 2;
    p.setZ(i, z + w * (0.09 * (1 - (x / 1.26) ** 2) - 0.11 * Math.max(0, y - 1.45)));
  }
  g.computeVertexNormals();
  return g;
}

// Adds a point where the outline crosses each height, so that a cut can follow it.
function crossing(line, heights) {
  const out = [...line];
  for (const y of heights) {
    const i = out.findIndex((p, k) => k && out[k - 1][1] < y && p[1] > y);
    if (i < 0) continue;
    const a = out[i - 1], b = out[i], t = (y - a[1]) / (b[1] - a[1]);
    out.splice(i, 0, a.map((v, k) => v + (b[k] - v) * t));
  }
  return out;
}

function coachShell(density, { door = false } = {}) {
  let side = spread(SECTION.slice(0, SIDE + 1), density.side);
  if (door) side = crossing(side, [DOOR.y0, DOOR.y1]);
  const roof = spread(SECTION.slice(SIDE), density.roof), parts = [], zs = [];
  // Rows gather towards the front, where the body curves.
  for (let i = 0; i <= density.along; i++) zs.push(REAR + (FRONT - REAR) * (1 - (1 - i / density.along) ** 1.35));
  if (door) zs.push(DOOR.z0, DOOR_MIDDLE, DOOR.z1);
  zs.sort((a, b) => a - b);
  const px = (v) => v / SHEET, down = (v) => 1 - v / SHEET;
  [1, -1].forEach((s, k) => parts.push(skin(zs.map((z) => side.map(([x, y]) => [s * x, y, z])),
    (i, j, p) => [px((HALF - s * p[2]) * SCALE), down(k * SIDE_H + (SIDE_TOP - p[1]) * SCALE)], s > 0)));
  const arch = [...roof.map(([x, y]) => [x, y]), ...roof.slice(0, -1).reverse().map(([x, y]) => [-x, y])];
  parts.push(skin(zs.map((z) => arch.map(([x, y]) => [x, y, z])), (i, j, p) => [px((HALF - p[2]) * SCALE), down(ROOF[0] + 4 + (p[0] / 2.4 + 0.5) * (ROOF[1] - 8))], true));
  const half = [...side.slice(0, -1), ...roof], loop = [...half.map(([x, y]) => [x, y]), ...half.slice(0, -1).reverse().map(([x, y]) => [-x, y])];
  loop.push(loop[0]);
  for (const rear of [false, true]) {
    const z = rear ? REAR : FRONT, depth = rear ? 0.1 : 0.14, rows = [];
    for (let k = 0; k <= density.rings; k++) {
      const r = Math.sin((1 - k / density.rings) * Math.PI / 2), bulge = depth * (1 - r ** 13) ** 0.5;
      rows.push(loop.map(([x, y]) => [x * r, 1.75 + (y - 1.75) * r, z + (rear ? -bulge : bulge)]));
    }
    parts.push(skin(rows, (i, j, p) => [px((rear ? REAR_X : 0) + ((rear ? -p[0] : p[0]) + 1.28) * END_SCALE), down(ENDS + (3.16 - p[1]) * END_SCALE)], !rear));
  }
  const g = warp(mergeGeometries(parts));
  smoothSeams(g);
  // Pressed sheet is never flat, so long reflections waver a little.
  const { position: p, normal: n } = g.attributes, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), z = p.getZ(i);
    v.fromBufferAttribute(n, i);
    v.y += 0.018 * Math.sin(z * 5.1 + y * 2.3);
    v.z += 0.012 * Math.sin(z * 3.3 + y * 4.7);
    v.normalize().toArray(n.array, i * 3);
  }
  return g;
}

// Finish colours: red lacquer, green roughness, blue the coach's own fade.
const PAINT = 'rgb(255,105,255)', SATIN = 'rgb(60,110,0)', FILM = 'rgb(255,20,0)', LENS = 'rgb(255,45,0)';

// The Saveetha Engineering College seal, drawn 200 units wide about the origin:
// a toothed ring, an open book with four science marks and a flame on its spine.
export function collegeSeal(ctx) {
  const shape = (colour, pts) => { ctx.fillStyle = colour; ctx.beginPath(); for (const [x, y] of pts) ctx.lineTo(x, y); ctx.closePath(); ctx.fill(); };
  const gear = (colour, tip, root, half) => {
    const pts = [];
    for (let k = 0; k < 24; k++) for (const [r, side] of [[root, -1], [tip, -1], [tip, 1], [root, 1]]) {
      const a = (k / 24) * Math.PI * 2 + side * half / r;
      pts.push([Math.sin(a) * r, -Math.cos(a) * r]);
    }
    shape(colour, pts);
  };
  gear('#8fbf3a', 100, 87, 8.5); gear('#1b98d5', 96, 83, 5.5);
  const glow = ctx.createRadialGradient(0, 0, 5, 0, 0, 82);
  glow.addColorStop(0, '#8fd6f3'); glow.addColorStop(1, '#1b98d5');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, 0, 82, 0, 7); ctx.fill();
  for (const s of [-1, 1]) {
    shape('#1476b4', [[0, 47], [s * 74, 34], [s * 74, 28], [0, 38]]);
    shape('#c9782f', [[0, -28], [s * 66, -46], [s * 66, 29], [0, 48]]);
    shape('#ffffff', [[s * 2, -25], [s * 63, -42], [s * 63, 27], [s * 2, 44]]);
  }
  ctx.strokeStyle = ctx.fillStyle = '#1c86c4'; ctx.lineWidth = 2.5;
  ctx.strokeRect(-53, -27, 22, 15); ctx.fillRect(-50, -9, 20, 4);
  for (const turn of [0, 1, 2]) { ctx.beginPath(); ctx.ellipse(-36, 13, 16, 6, turn * Math.PI / 3, 0, 7); ctx.stroke(); }
  shape('#1c86c4', [[20, -25], [30, -29], [52, -13], [44, -8]]);
  shape('#1c86c4', [[22, 12], [50, 2], [40, 22], [34, 14], [28, 28], [24, 28], [31, 15]]);
  ctx.fillStyle = '#c9782f'; ctx.beginPath(); ctx.moveTo(0, -40); ctx.bezierCurveTo(5, -26, 14, -20, 14, -8); ctx.arc(0, -8, 14, 0, Math.PI); ctx.bezierCurveTo(-14, -20, -5, -26, 0, -40); ctx.fill();
  ctx.fillRect(-1.6, 4, 3.2, 42);
  ctx.fillStyle = '#fff'; for (const y of [-12, -8, -4]) ctx.fillRect(-9, y, 18, 2);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const [words, y, size] of [['SAVEETHA', -66, 17], ['ENGINEERING COLLEGE', -52, 10.5], ['BE THE BEST', 58, 13], ['2001', 72, 12]]) { ctx.font = `bold ${size}px Arial`; ctx.fillText(words, 0, y); }
}

function coachPaint() {
  const c = makeCanvas(SHEET, SHEET), f = makeCanvas(SHEET / 2, SHEET / 2), ctx = c.getContext('2d'), fin = f.getContext('2d'), r = rng(256);
  const both = (draw, colour, finish) => {
    ctx.fillStyle = colour; draw(ctx);
    if (!finish) return;
    fin.save(); fin.scale(0.5, 0.5); fin.fillStyle = finish; draw(fin); fin.restore();
  };
  both((k) => k.fillRect(0, 0, SHEET, SHEET), YELLOW, PAINT);
  // A drawing board in metres: `at` maps a place on the body to a pixel.
  const board = (at, scale) => {
    const poly = (pts) => (k) => { k.beginPath(); for (const [u, v] of pts) k.lineTo(...at(u, v)); k.closePath(); k.fill(); };
    const rect = (u0, v0, u1, v1) => poly([[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
    const round = (u0, v0, u1, v1, rad) => (k) => {
      const [x0, y0] = at(u0, v1), [x1, y1] = at(u1, v0);
      k.beginPath(); k.roundRect(Math.min(x0, x1), y0, Math.abs(x1 - x0), y1 - y0, rad * scale); k.fill();
    };
    const disc = (u, v, rad) => (k) => { k.beginPath(); k.arc(...at(u, v), rad * scale, 0, 7); k.fill(); };
    const clear = (draw) => { ctx.globalCompositeOperation = 'destination-out'; draw(ctx); ctx.globalCompositeOperation = 'source-over'; };
    // A pane leaves a hole in the paint. The tinted glass shell sits behind it.
    const pane = (draw) => { both(draw, '#000', FILM); clear(draw); };
    // A shut line has a dark gap and a lit edge.
    const seam = (pts, width = 0.012) => {
      for (const [shift, colour] of [[0.009, 'rgba(255,246,190,.5)'], [0, 'rgba(46,32,6,.85)']]) {
        ctx.strokeStyle = colour; ctx.lineWidth = Math.max(1.4, width * scale); ctx.beginPath();
        for (const [u, v] of pts) { const [x, y] = at(u, v); ctx.lineTo(x + shift * scale, y + shift * scale); }
        ctx.stroke();
      }
    };
    const box = (u0, v0, u1, v1) => seam([[u0, v0], [u1, v0], [u1, v1], [u0, v1], [u0, v0]]);
    const text = (words, u, v, size, colour, { font = 'bold', gap = 0 } = {}) => {
      ctx.fillStyle = colour; ctx.font = `${font} ${size * scale}px Arial`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.letterSpacing = `${gap * scale}px`;
      ctx.fillText(words, ...at(u, v)); ctx.letterSpacing = '0px';
    };
    // A lamp: chrome bowl, bright centre, coloured lens.
    const lamp = (u, v, rad, colour) => {
      both(disc(u, v, rad * 1.16), '#7d8386', LENS);
      const [x, y] = at(u, v), g = ctx.createRadialGradient(x - rad * scale * 0.2, y - rad * scale * 0.25, 0, x, y, rad * scale);
      const base = new THREE.Color(colour), tone = (k) => '#' + base.clone().lerp(new THREE.Color(k > 0 ? '#fff' : '#000'), Math.abs(k)).getHexString();
      g.addColorStop(0, tone(0.75)); g.addColorStop(0.35, tone(0.12)); g.addColorStop(0.8, tone(-0.35)); g.addColorStop(1, tone(0.2));
      ctx.fillStyle = g; disc(u, v, rad)(ctx);
    };
    const crest = (u, v, rad) => {
      const [x, y] = at(u, v), size = rad * scale / 100;
      ctx.save(); ctx.translate(x, y); ctx.scale(size, size); collegeSeal(ctx); ctx.restore();
    };
    return { at, poly, rect, round, disc, pane, seam, box, text, lamp, crest };
  };

  for (const [k, s] of [[0, 1], [1, -1]]) {
    // Board u is the body's z on both sides, so text needs no mirroring.
    const at = (z, y) => [(HALF - s * z) * SCALE, k * SIDE_H + (SIDE_TOP - y) * SCALE], B = board(at, SCALE), door = s > 0;
    ctx.save(); ctx.beginPath(); ctx.rect(0, k * SIDE_H, SHEET, SIDE_H); ctx.clip();
    // Panels below the window band swell slightly and catch the sky.
    const swell = ctx.createLinearGradient(0, at(0, 1.7)[1], 0, at(0, 0.45)[1]);
    swell.addColorStop(0, 'rgba(120,76,0,.16)'); swell.addColorStop(0.12, 'rgba(255,240,150,.22)'); swell.addColorStop(0.55, 'rgba(255,240,150,0)'); swell.addColorStop(1, 'rgba(110,64,0,.28)');
    ctx.fillStyle = swell; ctx.fillRect(0, at(0, 1.72)[1], SHEET, 1.4 * SCALE);
    both(B.round(-5.16, 1.73, 5.2, 2.8, 0.09), BLACK, FILM);
    // Eight saloon windows, each with a slider bar.
    for (let i = 0; i < 8; i++) {
      const z0 = -5.02 + i * 1.135, z1 = z0 + 1.065;
      B.pane(B.round(z0, 1.8, z1, 2.72, 0.05));
      both(B.rect(z0, 2.42, z1, 2.445), BLACK, SATIN);
      both(B.rect((z0 + z1) / 2 - 0.014, 1.8, (z0 + z1) / 2 + 0.014, 2.43), '#1a1e20', SATIN);
      ctx.strokeStyle = 'rgba(120,130,135,.35)'; ctx.lineWidth = 1.2;
      ctx.strokeRect(Math.min(at(z0, 0)[0], at(z1, 0)[0]) + 1.5, at(0, 2.72)[1] + 1.5, 1.065 * SCALE - 3, 0.92 * SCALE - 3);
    }
    if (door) {
      both(B.rect(4.16, 0.5, 5.03, 2.8), BLACK, SATIN);
      both(B.rect(4.22, 0.53, 4.97, 1.62), YELLOW, PAINT);
      both(B.poly([[4.25, 1.66], [4.94, 1.66], [4.94, 1.3], [4.72, 1.18], [4.6, 0.72], [4.25, 0.72]]), BLACK, SATIN);
      B.pane(B.poly([[4.29, 1.62], [4.9, 1.62], [4.9, 1.34], [4.68, 1.22], [4.56, 0.76], [4.29, 0.76]]));
      B.pane(B.round(4.26, 1.72, 4.93, 2.62, 0.04));
      both(B.rect(4.26, 2.3, 4.93, 2.325), BLACK, SATIN);
      both(B.rect(4.3, 2.66, 4.9, 2.74), YELLOW, PAINT);
      B.seam([[4.15, 0.5], [4.15, 1.72]]); B.seam([[5.04, 0.5], [5.04, 1.72]]);
    } else {
      both(B.poly([[4.1, 1.45], [5.02, 1.55], [5.16, 1.75], [4.1, 1.75]]), BLACK, FILM);
      B.pane(B.poly([[4.18, 1.58], [4.98, 1.64], [5.06, 1.8], [5.02, 2.68], [4.18, 2.68]]));
      both(B.rect(4.6, 1.6, 4.63, 2.68), BLACK, SATIN);
      B.seam([[4.1, 0.55], [4.1, 1.45]]); B.seam([[5.04, 0.55], [5.04, 1.5]]);
    }
    // A red-orange belt line, the name and the crest.
    both(B.rect(-5.3, 1.535, 4.1, 1.575), '#d4541a', PAINT);
    both(B.rect(-5.3, 1.5, 4.1, 1.513), '#d4541a', PAINT);
    B.text('SAVEETHA UNIVERSITY', 0.25, 1.32, 0.235, '#1d2c50', { gap: 0.045 });
    B.crest(2.35, 1.31, 0.16);
    // Luggage flaps, fuel flap, engine grille and the slotted corner panel.
    const reach = AXLE - ARCH - 0.12;
    for (let i = 0; i < 4; i++) {
      const z0 = -reach + i * reach / 2;
      B.box(z0 + 0.03, 0.56, z0 + reach / 2 - 0.03, 1.12);
      both(B.round(z0 + reach / 4 - 0.07, 0.99, z0 + reach / 4 + 0.07, 1.045, 0.012), '#26231c', SATIN);
      both(B.rect(z0 + reach / 4 - 0.055, 1.022, z0 + reach / 4 + 0.055, 1.034), '#b9b6a6');
    }
    B.box(-5.12, 0.62, -4.3, 1.4);
    if (!door) for (let y = 0.72; y < 1.32; y += 0.05) both(B.rect(-5.02, y, -4.4, y + 0.026), '#2a2210', SATIN);
    B.seam([[-5.3, 1.17], [-AXLE - ARCH, 1.17]], 0.008); B.seam([[-reach, 1.17], [reach, 1.17]], 0.008);
    for (let row = 0; row < 5; row++) for (const z of [5.1, 5.19]) both(B.rect(z, 0.72 + row * 0.13, z + 0.045, 0.8 + row * 0.13), '#2a2210', SATIN);
    for (const z of [-4.75, -2.3, -0.6, 1.1, 2.75]) {
      both(B.round(z - 0.055, 1.185, z + 0.055, 1.225, 0.015), '#d8731c', LENS);
      both(B.rect(z - 0.03, 1.2, z + 0.02, 1.215), '#ffc071');
    }
    // Rivets and grime runs under the window band.
    ctx.fillStyle = 'rgba(80,52,4,.35)';
    for (let z = -5.2; z < 4; z += 0.17) for (const y of [1.66, 0.52]) B.disc(z, y, 0.0062)(ctx);
    for (let i = 0; i < 150; i++) {
      const z = -5.2 + r() * 10.2, [x, y] = at(z, 1.73), run = (0.06 + r() ** 2 * 0.5) * SCALE, g = ctx.createLinearGradient(0, y, 0, y + run);
      g.addColorStop(0, `rgba(82,58,22,${0.1 + r() * 0.17})`); g.addColorStop(1, 'rgba(82,58,22,0)');
      ctx.fillStyle = g; ctx.fillRect(x, y, 1 + r() * 2.4, run);
    }
    // Wheel openings.
    for (const z of [-AXLE, AXLE]) {
      const opening = (rad) => { const pts = []; for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI; pts.push([z + Math.cos(a) * rad, HUB + Math.sin(a) * rad]); } return B.poly([...pts, [z - rad, 0.3], [z + rad, 0.3]]); };
      both(opening(ARCH + 0.022), '#17150f', SATIN);
      ctx.globalCompositeOperation = 'destination-out'; opening(ARCH)(ctx); ctx.globalCompositeOperation = 'source-over';
    }
    ctx.restore();
  }

  // Roof: ribs across the sheet, settled dust and rust-brown water marks.
  ctx.fillStyle = 'rgba(176,146,104,.42)'; ctx.fillRect(0, ROOF[0], SHEET, ROOF[1]);
  for (let i = 0; i < 900; i++) { ctx.fillStyle = `rgba(${r() < 0.6 ? '112,84,48' : '220,200,160'},${0.05 + r() * 0.1})`; ctx.fillRect(r() * SHEET, ROOF[0] + r() * ROOF[1], 4 + r() * 60, 1 + r() * 5); }
  for (let z = 0; z < SHEET; z += SCALE * 1.05) { ctx.fillStyle = 'rgba(70,48,10,.5)'; ctx.fillRect(z, ROOF[0], 2.4, ROOF[1]); }
  fin.fillStyle = 'rgb(70,170,255)'; fin.fillRect(0, ROOF[0] / 2, SHEET / 2, ROOF[1] / 2);

  const face = (rear) => (x, y) => [(rear ? REAR_X : 0) + ((rear ? -x : x) + 1.28) * END_SCALE, ENDS + (3.16 - y) * END_SCALE];
  const mirror = (pts, s) => pts.map(([x, y]) => [s * x, y]);
  const both2 = (pts) => [...pts, ...mirror(pts, -1).reverse()];
  {
    const B = board(face(false), END_SCALE);
    const shade = ctx.createLinearGradient(0, B.at(0, 1.4)[1], 0, B.at(0, 0.4)[1]);
    shade.addColorStop(0, 'rgba(255,244,170,.3)'); shade.addColorStop(0.35, 'rgba(255,244,170,0)'); shade.addColorStop(0.62, 'rgba(120,72,0,.2)'); shade.addColorStop(0.66, 'rgba(255,240,150,.3)'); shade.addColorStop(1, 'rgba(100,60,0,.3)');
    ctx.fillStyle = shade; ctx.fillRect(0, B.at(0, 1.4)[1], 2.56 * END_SCALE, END_SCALE);
    // Screen surround, wiper panel and glass.
    both(B.poly(both2([[1.1, 2.95], [1.17, 2.86], [1.19, 1.62], [1.13, 1.42], [0.8, 1.32], [0.3, 1.28]])), BLACK, FILM);
    B.pane(B.poly(both2([[1.06, 2.9], [1.11, 2.82], [1.13, 1.7], [1.06, 1.56], [0.7, 1.49], [0.25, 1.47]])));
    const [bx, by] = B.at(-1.1, 2.9), blue = ctx.createLinearGradient(0, by, 0, by + 0.31 * END_SCALE);
    blue.addColorStop(0, '#2a559f'); blue.addColorStop(1, '#3a6cbd');
    both((k) => { if (k === ctx) k.fillStyle = blue; k.fillRect(bx, by, 2.2 * END_SCALE, 0.31 * END_SCALE); }, '#3a6cbd', FILM);
    B.crest(-0.87, 2.742, 0.125);
    B.text('SAVEETHA', -0.03, 2.74, 0.185, '#f5f7fa', { font: 'italic', gap: 0.04 });
    // The accreditation mark, a thin slanted box as on the real band.
    ctx.strokeStyle = '#f5f7fa'; ctx.lineWidth = 0.006 * END_SCALE; ctx.beginPath();
    for (const [x, y] of [[0.755, 2.635], [0.935, 2.635], [0.975, 2.862], [0.795, 2.862]]) ctx.lineTo(...B.at(x, y));
    ctx.closePath(); ctx.stroke();
    B.text('NAAC', 0.876, 2.823, 0.05, '#f5f7fa', { font: 'italic bold' });
    B.text('A', 0.866, 2.745, 0.115, '#f5f7fa', { font: 'italic bold' });
    B.text('Grade', 0.853, 2.667, 0.043, '#f5f7fa', { font: 'italic bold' });
    B.text('COLLEGE BUS', 0, 1.385, 0.062, '#eceff0', { gap: 0.02 });
    // Bright bow over a pair of slots, then the badge.
    both(B.poly(both2([[1.13, 1.33], [1.12, 1.28], [0.7, 1.175], [0.25, 1.14], [0.25, 1.175], [0.7, 1.215]])), '#c9ccc9', LENS);
    both(B.poly(both2([[1.04, 1.235], [0.98, 1.17], [0.66, 1.1], [0.25, 1.07], [0.25, 1.125], [0.68, 1.16]])), '#171510', SATIN);
    B.seam([[-0.82, 1.06], [-0.6, 0.98], [0.6, 0.98], [0.82, 1.06]]);
    both(B.disc(0, 1.03, 0.066), '#d5d8d8', LENS); both(B.disc(0, 1.03, 0.049), '#23282b', LENS); both(B.disc(0, 1.03, 0.026), '#c8cccd', LENS);
    // Plate with marks only, so no real vehicle is shown.
    both(B.round(-0.27, 0.8, 0.27, 0.92, 0.01), '#ee8a1e', SATIN);
    for (let i = 0; i < 10; i++) if (i !== 2 && i !== 6) both(B.rect(-0.235 + i * 0.047, 0.83, -0.2 + i * 0.047, 0.89), '#2b2118');
    both(B.poly(both2([[0.86, 0.72], [0.78, 0.57], [0.3, 0.55]])), '#13140f', SATIN);
    for (let y = 0.585; y < 0.71; y += 0.03) both(B.rect(-0.8, y, 0.8, y + 0.009), '#3c3b33');
    B.seam([[-1.2, 0.78], [-0.9, 0.75], [0.9, 0.75], [1.2, 0.78]]);
    for (const s of [-1, 1]) {
      both(B.poly(mirror([[0.68, 0.96], [0.82, 1.0], [1.22, 1.08], [1.23, 0.9], [1.1, 0.83], [0.8, 0.82]], s)), '#14181a', FILM);
      B.lamp(s * 0.81, 0.905, 0.058, '#dfe6e8'); B.lamp(s * 0.95, 0.93, 0.058, '#dfe6e8'); B.lamp(s * 1.08, 0.965, 0.048, '#e58a1f');
      B.lamp(s * 1.0, 0.62, 0.042, '#e8e4d2');
      both(B.round(s * 0.52 - 0.05, 0.47, s * 0.52 + 0.05, 0.52, 0.01), '#d8731c', LENS);
      both((k) => { k.beginPath(); k.ellipse(...B.at(s * 1.215, 2.42), 0.024 * END_SCALE, 0.09 * END_SCALE, 0, 0, 7); k.fill(); }, '#c02a16', LENS);
    }
  }
  {
    const B = board(face(true), END_SCALE);
    both(B.round(-0.98, 2.13, 0.98, 2.88, 0.1), BLACK, FILM);
    B.pane(B.round(-0.9, 2.2, 0.9, 2.82, 0.07));
    B.text('COLLEGE BUS', 0, 2.27, 0.1, '#eef1f1', { gap: 0.02 });
    B.box(-0.86, 1.02, 0.86, 2.06);
    both(B.rect(-0.76, 1.09, 0.76, 1.99), '#d9b01a');
    for (const s of [-1, 1]) {
      both(B.poly(mirror([[0.93, 1.94], [1.1, 1.99], [1.2, 1.9], [1.21, 1.06], [1.05, 0.98], [0.95, 1.06]], s)), '#12100f', FILM);
      B.lamp(s * 1.075, 1.79, 0.075, '#c41414'); B.lamp(s * 1.08, 1.6, 0.075, '#c41414'); B.lamp(s * 1.085, 1.41, 0.07, '#e38215'); B.lamp(s * 1.085, 1.23, 0.066, '#e9e6dd');
      both(B.round(s * 0.9 - 0.11, 0.6, s * 0.9 + 0.11, 0.655, 0.01), '#b5160f', LENS);
      both(B.disc(s * 1.1, 2.98, 0.03), '#c02a16', LENS);
    }
    B.seam([[-1.24, 0.93], [1.24, 0.93]]);
    for (let y = 0.71; y < 0.88; y += 0.038) both(B.rect(-0.62, y, 0.62, y + 0.02), '#241d0c', SATIN);
    both(B.round(-0.26, 0.55, 0.26, 0.67, 0.01), '#ee8a1e', SATIN);
    for (let i = 0; i < 10; i++) if (i !== 2 && i !== 6) both(B.rect(-0.23 + i * 0.047, 0.58, -0.195 + i * 0.047, 0.64), '#2b2118');
    for (let x = -1.15; x < 1.15; x += 0.23) both(B.rect(x, 0.455, x + 0.115, 0.495), '#c23413', LENS);
  }

  // Road dust, heaviest along the skirts. It also dulls the lacquer there.
  ctx.globalCompositeOperation = 'source-atop';
  for (const [top, height, x, w] of [[(SIDE_TOP - 1.15) * SCALE, 0.78 * SCALE, 0, SHEET], [SIDE_H + (SIDE_TOP - 1.15) * SCALE, 0.78 * SCALE, 0, SHEET], [ENDS + 2.1 * END_SCALE, 0.68 * END_SCALE, 0, SHEET]]) {
    const dust = ctx.createLinearGradient(0, top, 0, top + height);
    dust.addColorStop(0, 'rgba(158,122,80,0)'); dust.addColorStop(0.6, 'rgba(158,122,80,.2)'); dust.addColorStop(1, 'rgba(150,114,74,.62)');
    ctx.fillStyle = dust; ctx.fillRect(x, top, w, height);
    for (let i = 0; i < 5200; i++) {
      ctx.fillStyle = `rgba(118,84,48,${0.08 + r() * 0.24})`;
      ctx.fillRect(x + r() * w, top + height * (1 - r() ** 1.9 * 0.8), 1 + r() * 2, 1 + r() * 1.6);
    }
    const dull = fin.createLinearGradient(0, top / 2, 0, (top + height) / 2);
    dull.addColorStop(0, 'rgba(40,175,255,0)'); dull.addColorStop(1, 'rgba(40,175,255,.8)');
    fin.fillStyle = dull; fin.fillRect(x / 2, top / 2, w / 2, height / 2);
  }
  ctx.globalCompositeOperation = 'source-over';
  return lacquer(canvasTexture(c, { repeat: false, aniso: 8 }), canvasTexture(f, { repeat: false, srgb: false }), {
    alphaTest: 0.5, clearcoatRoughness: 0.05, shadowSide: THREE.DoubleSide,
  });
}

// Splits a shell into the body and the two door leaves, rear one first. All three
// share their points, so the shut door looks exactly like the painted one.
function cutDoor(shell) {
  const { uv } = shell.attributes, index = shell.index.array, sides = [[], [], []];
  for (let i = 0; i < index.length; i += 3) {
    let u = 0, v = 0;
    for (let k = 0; k < 3; k++) { u += uv.getX(index[i + k]) / 3; v += uv.getY(index[i + k]) / 3; }
    const z = HALF - u * SHEET / SCALE, y = SIDE_TOP - (1 - v) * SHEET / SCALE;
    const inDoor = z > DOOR.z0 && z < DOOR.z1 && y > DOOR.y0 && y < DOOR.y1;
    sides[inDoor ? (z < DOOR_MIDDLE ? 1 : 2) : 0].push(index[i], index[i + 1], index[i + 2]);
  }
  return sides.map((triangles) => {
    const part = new THREE.BufferGeometry();
    for (const name in shell.attributes) part.setAttribute(name, shell.attributes[name]);
    return part.setIndex(triangles);
  });
}

function coachWheel(parts, s, z, density) {
  const near = density === DENSITY.near, rear = z < 0;
  const put = (g, colour, o) => parts.add((s < 0 ? g.rotateY(Math.PI) : g).translate(s * (BUS.halfTrack - 0.08), HUB, z), colour, o);
  put(turned([[0.29, -0.13], [0.45, -0.135], [0.485, -0.12], [0.5, -0.09], [0.5, 0.09], [0.485, 0.12], [0.455, 0.135], [0.32, 0.128], [0.29, 0.11]], density.tyre), '#1b1b1b', RUBBER);
  if (near) for (const y of [-0.055, 0, 0.055]) put(turned([[0.5, y - 0.007], [0.5025, y], [0.5, y + 0.007]], density.tyre), '#0c0c0c', RUBBER);
  // Painted steel rim: a deep dish behind, a raised hub plate in front.
  const plate = rear ? -0.03 : 0.085;
  put(turned([[0.302, 0.112], [0.292, 0.118], [0.28, 0.1], [0.272, plate - 0.035], [0.235, plate], [0.15, plate + 0.012], [0, plate + 0.012]], density.tyre), '#d9ab15', { rough: [0.42, 0] });
  const hub = rear ? [[0.11, plate], [0.105, plate + 0.13], [0.085, plate + 0.15], [0, plate + 0.15]] : [[0.085, plate], [0.08, plate + 0.05], [0.055, plate + 0.062], [0, plate + 0.062]];
  put(turned(hub, near ? 18 : 8), rear ? '#5a4a26' : '#c39a18', { rough: [0.5, 0.2] });
  if (!near) return;
  for (let k = 0; k < 8; k++) {
    const a = (k + 0.5) / 8 * Math.PI * 2;
    put(new THREE.CircleGeometry(0.03, 12).rotateY(Math.PI / 2).translate(plate + 0.0075, Math.sin(a) * 0.2, Math.cos(a) * 0.2), '#0b0906', RUBBER);
  }
  for (let k = 0; k < 10; k++) {
    const a = k / 10 * Math.PI * 2;
    put(new THREE.CylinderGeometry(0.011, 0.012, 0.026, 6).rotateZ(-Math.PI / 2).translate(plate + 0.022, Math.sin(a) * 0.132, Math.cos(a) * 0.132), '#8b8778', STEEL);
  }
}

function curtain(s, z, width, height, folds, near) {
  const g = new THREE.PlaneGeometry(width, height, near ? folds * 4 : 1, 1).rotateY(s * Math.PI / 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setX(i, near ? Math.sin((p.getZ(i) / width + 0.5) * folds * Math.PI * 2) * 0.016 * (p.getY(i) < 0 ? 1.25 : 0.8) : 0);
  g.computeVertexNormals();
  return g.translate(s * 1.155, 2.255, z);
}

// Pale blue curtains, gathered between the windows and drawn on some.
function curtains() {
  const r = rng(77), list = [];
  for (const s of [-1, 1]) for (let i = 0; i < 8; i++) {
    const z = -5.02 + i * 1.135;
    if (r() < 0.3) list.push([s, z + 0.53, 1.04, 11]);
    else list.push([s, z + 0.1, 0.24, 4], [s, z + 0.96, 0.18 + r() * 0.24, 4]);
  }
  return list;
}

// The well inside the door. The photographs only show it shut, so the two treads
// split the height from the sill to the cabin floor evenly.
export const TREADS = [[1.08, 0.52], [0.83, 0.78]];
function entranceSteps(box) {
  const z = 4.6, length = 0.96;
  for (const [i, [x, y]] of TREADS.entries()) {
    const width = i ? 0.24 : 0.28;
    box(width, 0.04, length, x, y - 0.02, z, '#3b3e3d', RUBBER);
    box(0.02, 0.24, length, x - width / 2, y + 0.1, z, '#77756c');
    box(0.022, 0.03, length, x + width / 2 - 0.012, y - 0.012, z, '#d9a92b');
  }
  for (const end of [4.15, 5.09]) box(0.52, 1.3, 0.02, 0.95, 1.13, end, '#77756c');
}

function coachFittings(density, wheels) {
  const parts = new Parts(), near = density === DENSITY.near, distant = density === DENSITY.distant;
  const box = (w, h, d, x, y, z, colour, o = PLASTIC, tilt = 0) => parts.add(new THREE.BoxGeometry(w, h, d).rotateX(tilt).translate(x, y, z), colour, o);
  // Narrower under a real entrance, so it stays behind the first step.
  box(wheels ? 1.84 : 1.9, 0.26, BUS.length - 0.9, 0, 0.52, 0, '#0d0c0b', RUBBER);
  // Lining behind the paint, so the cabin has walls, floor and ceiling.
  if (wheels) {
    box(2.36, 0.06, 9.25, 0, 1.02, -0.525, '#4b4a46');
    box(1.89, 0.06, 1.05, -0.235, 1.02, 4.625, '#4b4a46');
    entranceSteps(box);
  } else if (!distant) box(2.36, 0.06, 10.3, 0, 1.02, 0, '#4b4a46');
  if (!distant) box(2.2, 0.03, 10, 0, 2.98, -0.1, '#c9c6bb');
  for (const s of [-1, 1]) {
    if (!distant) {
      box(0.02, 0.8, s > 0 ? 9.2 : 10, s * 1.215, 1.36, s > 0 ? -0.55 : -0.1, '#8d8a80');
      box(0.02, 0.2, 10, s * 1.165, 2.84, -0.1, '#b9b5a8');
      box(0.26, 0.05, 9.2, s * 1.02, 2.7, -0.55, '#6c6b66');
    }
    for (const z of [-AXLE, AXLE]) {
      if (wheels) {
        const rim = new Parts();
        coachWheel(rim, s, z, density);
        const x = s * (BUS.halfTrack - 0.08);
        const wheel = new THREE.Mesh(rim.build().translate(-x, -HUB, -z), wheels.material);
        wheel.position.set(x, HUB, z);
        wheels.group.add(wheel);
      } else coachWheel(parts, s, z, density);
      const liner = new THREE.CylinderGeometry(ARCH + 0.02, ARCH + 0.02, 0.44, near ? 20 : 10, 1, true, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2).rotateY(Math.PI / 2);
      parts.add(liner.translate(s * 1.03, HUB, z), '#0b0a09', RUBBER);
      box(0.02, 0.9, 1.2, s * 0.8, 0.62, z, '#0a0908', RUBBER);
      if (!near) continue;
      const lip = Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * Math.PI * 1.06 - 0.03 * Math.PI; return [s * 1.258, HUB + Math.sin(a) * (ARCH + 0.03), z + Math.cos(a) * (ARCH + 0.03)]; });
      parts.add(pipe(lip, 0.024, 7, 30), YELLOW, { rough: [0.32, 0] });
      box(0.34, 0.34, 0.015, s * 1.03, 0.4, z - 0.63, '#121110', RUBBER);
    }
  }
  if (!distant) box(2.3, 0.75, 0.04, 0, 1.4, REAR + 0.06, '#77746b');
  // Roof pods and hatches sit in the photographed order, from rear to front.
  const pod = (z, length, w, h) => loft([[3.13, z - length / 2, w * 0.86, 0.02, 4], [3.16, z - length / 2 + 0.12, w * 0.97, h * 0.7, 4], [3.17, z - length / 4, w, h, 4], [3.17, z + length / 4, w, h, 4], [3.15, z + length / 2 - 0.2, w * 0.96, h * 0.66, 4], [3.12, z + length / 2, w * 0.84, 0.02, 4]], { sides: near ? 24 : 10, steps: near ? 4 : 1 });
  parts.add(pod(-1.9, 2.7, 0.93, 0.17), '#dcb21c', { rough: [0.4, 0] });
  parts.add(pod(-4.1, 1.2, 0.8, 0.12), '#dcb21c', { rough: [0.4, 0] });
  for (const z of [1.15, 2.95]) box(0.92, 0.07, 0.72, 0, 3.185, z, '#17191a', PLASTIC);
  // Driver's end.
  if (wheels) box(1.52, 0.42, 0.5, -0.32, 1.34, 4.86, '#20272a');
  else if (!distant) {
    box(2.16, 0.42, 0.5, 0, 1.34, 4.86, '#20272a');
    box(0.95, 0.12, 0.36, -0.62, 1.6, 4.78, '#171c1f', PLASTIC, 0.35);
  }
  const seat = (x, z, colour) => {
    parts.add(loft([[1.42, z - 0.02, 0.2, 0.09, 3.4], [1.44, z + 0.2, 0.215, 0.085, 3.4], [1.42, z + 0.4, 0.2, 0.06, 3]], { sides: near ? 10 : 6, steps: near ? 2 : 1, x }), colour, RUBBER);
    const back = loft([[0, 1.46, 0.2, 0.05, 3.4], [0, 1.85, 0.215, 0.06, 3.4], [0, 2.2, 0.18, 0.045, 3]], { sides: near ? 10 : 6, steps: near ? 2 : 1 }).rotateX(-Math.PI / 2);
    parts.add(back.translate(x, 0, z - 0.06), colour, RUBBER);
    if (near && z < 4) parts.add(loft([[0, 2.1, 0.185, 0.052, 3], [0, 2.22, 0.18, 0.05, 3]], { sides: 10, steps: 1 }).rotateX(-Math.PI / 2).translate(x, 0, z - 0.055), '#c8d3d8', RUBBER);
  };
  if (!wheels && !distant) for (const z of PASSENGER_ROWS) for (const s of [-1, 1]) {
    for (const x of near ? [0.52, 0.95] : [0.74]) seat(s * x, z, '#2c4a86');
  }
  if (!distant) seat(-0.62, 4.05, '#23282c');
  for (const [s, z, width, folds] of distant ? [] : curtains()) parts.add(curtain(s, z, width, 0.92, folds, near), '#8fb9d2', RUBBER);
  // Horn mirrors reach forward from the roof corners.
  for (const s of [-1, 1]) {
    const horn = [[s * 1.02, 2.93, 4.72], [s * 1.26, 3.0, 5.02], [s * 1.4, 2.98, 5.34], [s * 1.42, 2.82, 5.5], [s * 1.42, 2.72, 5.51]];
    parts.add(pipe(horn, 0.066, near ? 12 : 6, near ? 26 : 8), YELLOW, { rough: [0.26, 0] });
    parts.add(loft([[2.74, 0.06, 0.05, 3], [2.68, 0.105, 0.075, 3.4], [2.46, 0.11, 0.08, 3.4], [2.28, 0.1, 0.07, 3.2], [2.24, 0.07, 0.04, 3]].map(([y, ...size]) => [0, -y, ...size]), { sides: near ? 14 : 8, steps: near ? 3 : 1 }).rotateX(Math.PI / 2).translate(s * 1.42, 0, 5.49), '#141618', GLOSS);
    parts.add(new THREE.PlaneGeometry(0.17, 0.36).rotateY(Math.PI).translate(s * 1.42, 2.47, 5.405), '#93a6b0', CHROME);
    if (!near) continue;
    box(0.03, 0.3, 0.006, s * 1.42 + 0.045, 2.47, 5.573, '#c9cdcc', GLOSS);
    parts.add(pipe([[s * 1.16, 1.62, 5.12], [s * 1.34, 1.6, 5.3], [s * 1.4, 1.72, 5.4]], 0.014, 6, 10), '#121416', PLASTIC);
    parts.add(loft([[1.68, 5.4, 0.075, 0.03, 3], [1.76, 5.41, 0.09, 0.035, 3], [1.84, 5.4, 0.07, 0.03, 3]], { sides: 10, steps: 2, x: s * 1.4 }), '#15181a', GLOSS);
    // Wiper arm and blade, parked low on the screen.
    const at = (x, y) => [x, y, FRONT + 0.165 + 0.09 * (1 - (x / 1.26) ** 2) - 0.11 * Math.max(0, y - 1.45)];
    parts.add(pipe([at(s * 0.16, 1.4), at(s * 0.5, 1.56), at(s * 0.72, 1.66)], 0.011, 6, 10), '#0d0f10', PLASTIC);
    parts.add(pipe([at(s * 0.3, 1.6), at(s * 0.72, 1.665), at(s * 1.02, 1.72)], 0.012, 5, 12), '#0a0b0c', RUBBER);
    box(0.13, 0.05, 0.09, s * 0.86, 3.135, 4.92, '#c5862a', GLOSS);
    box(0.13, 0.05, 0.09, s * 0.86, 3.13, REAR + 0.22, '#a3200f', GLOSS);
    parts.add(pipe([[s * 0.52, 0.66, 5.4], [s * 0.52, 0.645, 5.47], [s * 0.52, 0.615, 5.47], [s * 0.52, 0.6, 5.4]], 0.012, 6, 8), '#2b2924', STEEL);
  }
  if (!near) return parts.build();
  if (!wheels) {
    parts.add(new THREE.TorusGeometry(0.23, 0.017, 8, 28).rotateX(-1.05).translate(-0.62, 1.78, 4.6), '#101213', PLASTIC);
    parts.add(pipe([[-0.62, 1.78, 4.6], [-0.62, 1.5, 4.75]], 0.026, 8), '#15181a', PLASTIC);
  }
  // Door grab rail, rear ladder rail and the exhaust.
  parts.add(pipe([[1.268, 1.2, 4.11], [1.295, 1.23, 4.11], [1.295, 1.52, 4.11], [1.268, 1.55, 4.11]], 0.011, 6, 10), '#17191a', PLASTIC);
  parts.add(turned([[0.036, -0.16], [0.042, 0.05], [0.032, 0.05], [0.032, -0.16]], 14).rotateY(Math.PI / 2).translate(-0.86, 0.43, REAR - 0.03), '#77736c', STEEL);
  return parts.build();
}

// In the distance one dark shell behind the glass stands in for the cabin. The
// curtains lie on it. It ends above the wheel arches, so the wheels stay in view.
function distantFittings(shell) {
  const inside = shell.clone().scale(0.98, 0.985, 0.99).translate(0, 0.03, 0), { position } = inside.attributes;
  for (let i = 0; i < position.count; i++) position.setY(i, Math.max(1.2, position.getY(i)));
  const cabin = new Parts().add(inside, '#5f6c74', RUBBER);
  for (const [s, z, width] of curtains()) {
    const g = curtain(s, z, width, 0.92, 1, false), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setX(i, s * (1.244 - (p.getY(i) - 1.62) * 0.0345));
    cabin.add(g, '#7c9fb4', RUBBER);
  }
  return mergeGeometries([join(coachFittings(DENSITY.distant), 0.16), join(cabin.build())]);
}

let paint = null, tint = null;
export function coachMeshes(count, { level = 0, wheels } = {}) {
  const density = [DENSITY.near, DENSITY.far, DENSITY.distant][level], door = Boolean(wheels);
  // Unit tests build the shapes without a page to paint on.
  if (typeof document !== 'undefined') paint ??= coachPaint();
  const coat = paint ?? new THREE.MeshStandardMaterial(), shell = coachShell(density, { door });
  tint ??= clearGlass({ color: '#141c1d', opacity: 0.5 });
  coat.userData.parkingReflection = tint.userData.parkingReflection = 1;
  const inner = shell.clone().translate(0, -1.75, 0).scale(0.991, 0.993, 0.997).translate(0, 1.75, 0);
  const [body, ...leaves] = door ? cutDoor(shell) : [shell], [pane, ...panes] = door ? cutDoor(inner) : [inner];
  const glass = new THREE.InstancedMesh(join(pane), tint, count);
  glass.userData.cast = false;
  const material = wheels?.material ?? fittingsMaterial({ side: THREE.DoubleSide });
  const meshes = [new THREE.InstancedMesh(join(body), coat, count), new THREE.InstancedMesh(level === 2 ? distantFittings(shell) : join(coachFittings(density, wheels)), material, count), glass];
  if (door) meshes.leaves = leaves.map((leaf, i) => [new THREE.InstancedMesh(leaf, coat, 1), new THREE.InstancedMesh(doorLining(i), material, 1), new THREE.InstancedMesh(panes[i], tint, 1)]);
  return meshes;
}

// The inner frame and lower panel of one leaf, in the place where it is shut.
function doorLining(front) {
  const parts = new Parts(), z = (DOOR.z0 + DOOR.z1) / 2 + (front ? 1 : -1) * (DOOR.z1 - DOOR.z0) / 4, length = (DOOR.z1 - DOOR.z0) / 2;
  const box = (y0, y1, x, from, to, colour) => parts.add(new THREE.BoxGeometry(0.026, y1 - y0, to - from).translate(x, (y0 + y1) / 2, (from + to) / 2), colour, PLASTIC);
  box(0.53, 1.6, 1.222, z - length / 2 + 0.01, z + length / 2 - 0.01, '#3c4244');
  for (const [y0, y1] of [[1.58, 1.7], [2.3, 2.33], [2.62, 2.78]]) box(y0, y1, 1.232 - 0.024 * (y0 - 1.6), z - length / 2 + 0.01, z + length / 2 - 0.01, BLACK);
  for (const s of [-1, 1]) {
    const edge = z + s * (length / 2 - 0.018);
    box(1.6, 2.78, 1.212, edge - 0.012, edge + 0.012, BLACK);
  }
  parts.add(pipe([[1.2, 1.2, z], [1.155, 1.24, z], [1.155, 1.96, z], [1.19, 2, z]], 0.012, 8, 14), '#c9ccca', STEEL);
  return parts.build();
}

// Two hinged leaves that fold outwards against the rear of the doorway.
function coachDoor(leaves) {
  const hinge = new THREE.Group(), outer = new THREE.Group();
  hinge.name = 'bus-door';
  hinge.position.set(1.25, 0, DOOR.z0);
  outer.position.z = DOOR_MIDDLE - DOOR.z0;
  for (const mesh of leaves[0]) mesh.position.set(-1.25, 0, -DOOR.z0);
  for (const mesh of leaves[1]) mesh.position.set(-1.25, 0, -DOOR_MIDDLE);
  hinge.add(...leaves[0], outer);
  outer.add(...leaves[1]);
  return {
    hinge,
    // 0 is shut and 1 is folded away.
    open(amount) {
      hinge.rotation.y = DOOR_SWING * amount;
      outer.rotation.y = -2 * DOOR_SWING * amount;
    },
  };
}

export function movingCoach(parent) {
  const group = new THREE.Group(), body = new THREE.Group(), wheels = new THREE.Group();
  const meshes = coachMeshes(1, { wheels: { group: wheels, material: fittingsMaterial({ side: THREE.DoubleSide }) } });
  body.rotation.y = Math.PI;
  body.updateMatrix();
  const door = coachDoor(meshes.leaves), fixed = new THREE.Matrix4();
  for (const mesh of meshes.leaves.flat()) mesh.setMatrixAt(0, fixed);
  body.add(...meshes, wheels, door.hinge);
  const cabin = busCabin(body, PASSENGER_ROWS);
  group.add(body);
  for (const mesh of [...meshes, ...meshes.leaves.flat(), ...wheels.children]) mesh.receiveShadow = true;
  // Notices and contact shadows keep their fleet index across detail changes.
  const signs = ['coach-posters', 'coach-boards'].map((name) => parent.getObjectByName(name)).filter(Boolean);
  const shadow = parent.getObjectByName('coach-shadows');
  const transform = new THREE.Matrix4();
  let index;
  function place(mesh, matrix) {
    if (!mesh) return;
    mesh.setMatrixAt(index, matrix);
    mesh.instanceMatrix.needsUpdate = true;
  }
  return {
    group, door: door.open, painted: [meshes[0], ...meshes.leaves.map(([coat]) => coat)], inside: cabin.inside, mirrorMat: cabin.mirrorMat,
    take({ busIndex }) {
      index = busIndex;
      if (index === undefined) return;
      place(shadow, transform.makeScale(0, 0, 0));
      for (const sign of signs) sign.frustumCulled = false;
    },
    leave(matrix) {
      if (index === undefined) return;
      for (const mesh of [...signs, shadow]) {
        if (!mesh) continue;
        place(mesh, matrix);
        mesh.frustumCulled = true;
        mesh.boundingSphere = null;
      }
    },
    update(ride, dt = 0) {
      cabin.update(ride, dt);
      group.rotation.set(ride.tilt, ride.heading, -ride.lean, 'YXZ');
      if (index !== undefined) {
        group.updateMatrix();
        transform.multiplyMatrices(group.matrix, body.matrix);
        for (const sign of signs) place(sign, transform);
      }
      for (const wheel of wheels.children) {
        wheel.rotation.set(ride.roll, wheel.position.z > 0 ? ride.steer : 0, 0, 'YXZ');
      }
    },
  };
}

// Notices on the back panel. The artwork is made up and names only the college.
export function coachPosters(places) {
  const W = 512, H = 304, c = makeCanvas(W * 2, H * 2), ctx = c.getContext('2d'), r = rng(913);
  const looks = [['#f4f6f5', '#1d4f86', '#d8452c', 'ADMISSIONS OPEN'], ['#1c1f4b', '#f4c62c', '#f3f4f8', 'HACKATHON 24H'], ['#eef3ea', '#7a1f2b', '#2d7d62', 'RESEARCH EXPO'], ['#5b1f63', '#f7e7b0', '#f08a24', 'SPORTS MEET']];
  looks.forEach(([ground, ink, accent, title], i) => {
    ctx.save(); ctx.translate((i % 2) * W, Math.floor(i / 2) * H); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
    ctx.fillStyle = ground; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = accent; ctx.globalAlpha = 0.85;
    for (let k = 0; k < 7; k++) { ctx.beginPath(); ctx.arc(W * (0.72 + r() * 0.3), H * (0.35 + r() * 0.6), 14 + r() * 62, 0, 7); ctx.globalAlpha = 0.18 + r() * 0.4; ctx.fill(); }
    ctx.globalAlpha = 1; ctx.fillStyle = accent; ctx.fillRect(0, H - 34, W, 34);
    ctx.textAlign = 'left'; ctx.fillStyle = ink; ctx.font = 'bold 23px Arial'; ctx.fillText('SAVEETHA ENGINEERING COLLEGE', 22, 42);
    ctx.font = 'bold 50px Arial'; ctx.fillText(title.split(' ')[0], 22, 122); ctx.fillText(title.split(' ').slice(1).join(' '), 22, 174);
    ctx.globalAlpha = 0.7; for (let k = 0; k < 4; k++) ctx.fillRect(22, 196 + k * 16, 150 + r() * 120, 6);
    ctx.globalAlpha = 1; ctx.fillStyle = ground; ctx.font = 'bold 17px Arial'; ctx.fillText('THANDALAM, CHENNAI', 22, H - 11);
    ctx.restore();
  });
  // Sun fade and dust.
  ctx.fillStyle = 'rgba(222,196,150,.14)'; ctx.fillRect(0, 0, c.width, c.height);
  const mat = new THREE.MeshStandardMaterial({ map: canvasTexture(c, { repeat: false }), roughness: 0.42 }), g = new THREE.PlaneGeometry(1.5, 0.89).rotateY(Math.PI).translate(0, 1.54, REAR - 0.103);
  return sheetCopies(g, mat, places, 2, 2, (i) => (i * 7 + (i >> 2)) % 4, 'coach-posters');
}

// One mesh for all copies. Each copy shows its own cell of a shared picture sheet.
function sheetCopies(g, mat, places, columns, rows, cell, name) {
  mat.onBeforeCompile = (sh) => { sh.vertexShader = 'attribute vec2 notice;\n' + sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>\nvMapUv = vMapUv / vec2(${columns}., ${rows}.) + notice;`); };
  mat.customProgramCacheKey = () => name;
  g.setAttribute('notice', new THREE.InstancedBufferAttribute(new Float32Array(places.flatMap((_, i) => { const k = cell(i); return [(k % columns) / columns, 1 - (Math.floor(k / columns) + 1) / rows]; })), 2));
  const mesh = new THREE.InstancedMesh(g, mat, places.length);
  places.forEach(({ matrix }, i) => mesh.setMatrixAt(i, matrix));
  mesh.receiveShadow = true;
  mesh.name = name;
  return mesh;
}

// Route boards on the front glass, as in the campus photographs: a round number
// sticker just below the blue band on the door side, the place name low on the
// same side. Each sheet cell holds the name board above the sticker, in pixels.
const CELL = { w: 256, h: 160, name: 80, columns: 8 };
const NAME_BOARD = { x0: 0.36, x1: 0.98, y0: 1.69, y1: 1.885 }, STICKER = { x0: 0.76, x1: 0.97, y0: 2.345, y1: 2.555 };

// The boards follow the curve of the screen, a centimetre in front of it.
function screenPatch({ x0, x1, y0, y1 }, [u0, v0, u1, v1]) {
  const g = new THREE.PlaneGeometry(x1 - x0, y1 - y0, 6, 2).translate((x0 + x1) / 2, (y0 + y1) / 2, 0), { position: p, uv } = g.attributes;
  for (let i = 0; i < p.count; i++) {
    p.setZ(i, FRONT + 0.15 + 0.09 * (1 - (p.getX(i) / 1.26) ** 2) - 0.11 * Math.max(0, p.getY(i) - 1.45));
    uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0));
  }
  g.computeVertexNormals();
  return g;
}

export function routeBoardGeometry() {
  const split = 1 - CELL.name / CELL.h;
  return mergeGeometries([screenPatch(NAME_BOARD, [0, split, 1, 1]), screenPatch(STICKER, [0, 0, (CELL.h - CELL.name) / CELL.w, split])]);
}

// Long names go on two lines, split at the space nearest the middle.
export function boardLines(name) {
  const words = name.toUpperCase(), gaps = [...words.matchAll(/ /g)].map((m) => m.index);
  if (words.length <= 16 || !gaps.length) return [words];
  const at = gaps.reduce((a, b) => (Math.abs(b - words.length / 2) < Math.abs(a - words.length / 2) ? b : a));
  return [words.slice(0, at), words.slice(at + 1)];
}

export function coachBoards(places, routes) {
  const { w, h, name, columns } = CELL, mid = (h - name) / 2, rows = Math.ceil(places.length / columns);
  const c = makeCanvas(w * columns, h * rows), ctx = c.getContext('2d');
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const write = (words, x, y, width, size) => {
    ctx.font = `bold ${size}px Arial`;
    ctx.fillText(words, x, y, width);
  };
  routes.forEach((route, i) => {
    ctx.save(); ctx.translate((i % columns) * w, Math.floor(i / columns) * h);
    ctx.fillStyle = '#1f49ad'; ctx.fillRect(0, 0, w, name);
    ctx.strokeStyle = '#dfe6f2'; ctx.lineWidth = 3; ctx.strokeRect(5, 5, w - 10, name - 10);
    ctx.fillStyle = '#f7f9fc';
    const lines = boardLines(route.name), size = lines.length > 1 ? 30 : 40;
    lines.forEach((line, k) => write(line, w / 2, name / 2 + 2 + (k - (lines.length - 1) / 2) * 32, w - 26, size));
    if (route.number) {
      ctx.fillStyle = '#2a4a94'; ctx.beginPath(); ctx.arc(mid, name + mid, mid - 4, 0, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffffff';
      write(route.number, mid, name + mid + 2, mid * 2 - 22, 38);
    }
    ctx.restore();
  });
  const map = canvasTexture(c, { repeat: false, aniso: 8 });
  map.userData.fullSize = true; // Phones never fetch the larger copy, and the names have to stay readable.
  const mat = new THREE.MeshStandardMaterial({ map, roughness: 0.35, alphaTest: 0.5 });
  return sheetCopies(routeBoardGeometry(), mat, places, columns, rows, (i) => i, 'coach-boards');
}
