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
const BAY = 3.3, BAYS = 8, PX = 96 / BAY;
const WHITE = '#e8e6de', SHADE = '#c9c7bf', PINK = '#b9707a', DARK = '#1b2024', GREY = '#8b8d8c';
const TEAL = '#2f9c8c', STEEL = '#a9adb0', WOOD = '#8d7a58', LEAF = '#3e6b31', CLAY = '#9a4a32', RED = '#c32a26', PAVING = '#a59e90';
const UP = new THREE.Vector3(0, 1, 0);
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

function stains(c, r, w, h, count) {
  for (let i = 0; i < count; i++) {
    c.fillStyle = `rgba(95,88,70,${.03 + r() * .06})`;
    c.fillRect(r() * w, r() * h, 1 + r() * 3, 6 + r() * 26);
  }
}

// One window at (x, y) metres in a wall tile whose floor line is `base` pixels down.
function pane(c, x, base, y, w, h) {
  const top = base - (y + h) * PX;
  c.fillStyle = '#f4f3ee';
  c.fillRect(x * PX - 2, top - 2, w * PX + 4, h * PX + 5);
  c.fillStyle = '#232b31';
  c.fillRect(x * PX, top, w * PX, h * PX);
  c.fillStyle = '#56646c';
  c.fillRect(x * PX + 1, top + 1, w * PX / 2 - 2, h * PX * .3);
  c.fillStyle = '#d9d8d2';
  c.fillRect((x + w / 2) * PX - 1, top, 2, h * PX);
  c.fillRect(x * PX, top + h * PX * .34, w * PX, 1.5);
}

function upperWall(c, r, w, h) {
  c.fillStyle = WHITE;
  c.fillRect(0, 0, w, h);
  stains(c, r, w, h, 260);
  for (let floor = 1; floor <= 3; floor++) for (let bay = 0; bay < BAYS; bay++) {
    const x = bay * BAY, base = floor * 96;
    for (const at of [.25, 1.55]) pane(c, x + at, base, .95, 1.1, 1.5);
    c.fillStyle = PINK;
    c.fillRect((x + 2.78) * PX, base - 2.5 * PX, .46 * PX, 1.65 * PX);
    c.fillStyle = 'rgba(70,70,60,.22)';
    c.fillRect(x * PX, base - .93 * PX, 2.7 * PX, 2);
  }
}

function lowerWall(c, r, w, h) {
  c.fillStyle = WHITE;
  c.fillRect(0, 0, w, h);
  stains(c, r, w, h, 120);
  c.fillStyle = '#a19d92';
  c.fillRect(0, h - .35 * PX, w, .35 * PX);
  for (let i = 0; i < 700; i++) {
    c.fillStyle = `rgba(130,92,60,${r() * .16})`;
    c.fillRect(r() * w, h - r() * r() * 30, 1 + r() * 4, 1 + r() * 3);
  }
  for (let bay = 0; bay < w / 96; bay++) for (const at of [.45, 1.95]) pane(c, bay * BAY + at, h, 1.45, .85, .9);
}

// Some rooms are lit after dark, drawn over the panes of the wall tiles.
const lit = (floors, bays, windows, y, ww, wh) => (c, r, w, h) => {
  c.fillStyle = '#000';
  c.fillRect(0, 0, w, h);
  for (let floor = 1; floor <= floors; floor++) for (let bay = 0; bay < bays; bay++) for (const at of windows) {
    if (r() > .3) continue;
    c.fillStyle = r() > .4 ? '#dfeaf2' : '#ffd9a0';
    c.globalAlpha = .55 + r() * .45;
    c.fillRect((bay * BAY + at) * PX, floor * 96 - (y + wh) * PX, ww * PX, wh * PX);
    c.globalAlpha = 1;
  }
};

function glazed(map, glow, name) {
  const mat = groundShade(new THREE.MeshStandardMaterial({ name, map, color: map ? '#ffffff' : WHITE, roughness: .9 }), { reach: 1.8, floor: .72 });
  if (!glow) return mat;
  finishAfterDay(mat, { emissiveMap: glow, emissive: '#ffffff' });
  return glowAtNight(mat, 1.5);
}

function roofCoat(c, r, w, h) {
  c.fillStyle = '#dedcd4';
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 70; i++) {
    c.fillStyle = `rgba(${r() > .5 ? '130,108,72' : '105,108,104'},${.02 + r() * .06})`;
    c.beginPath();
    c.ellipse(r() * w, r() * h, 6 + r() * 34, 4 + r() * 18, r() * 3, 0, 7);
    c.fill();
  }
}

function tiles(c, r, w, h) {
  c.fillStyle = '#5b3029';
  c.fillRect(0, 0, w, h);
  for (let x = 0; x < 8; x++) for (let y = 0; y < 8; y++) {
    const k = .88 + r() * .24;
    c.fillStyle = `rgb(${136 * k},${66 * k},${52 * k})`;
    c.fillRect(x * 32 + 1, y * 32 + 1, 30, 30);
  }
}

// The sign atlas is 2048 x 512: the fascia above, the door letters and a notice frame below.
function sign(c, r, w) {
  c.fillStyle = TEAL;
  c.fillRect(0, 0, w, 256);
  stains(c, r, w, 256, 90);
  // Photo collage at the left end, drawn as plain figures.
  for (const [x, y, coat, skin] of [[120, 80, '#f2f2ee', '#a8714f'], [235, 172, '#dfe8ee', '#8d5a3c'], [350, 80, '#f2f2ee', '#b98060']]) {
    c.fillStyle = '#eef1ee';
    c.beginPath();
    for (let i = 0; i < 6; i++) c.lineTo(x + 76 * Math.cos(i * Math.PI / 3), y + 76 * Math.sin(i * Math.PI / 3));
    c.fill();
    c.fillStyle = coat === '#f2f2ee' ? '#7fb8c4' : '#e59a8a';
    c.fillRect(x - 38, y + 12, 76, 46);
    c.fillStyle = coat;
    c.fillRect(x - 24, y, 48, 58);
    c.fillStyle = '#241c19';
    c.beginPath(); c.arc(x, y - 24, 24, 0, 7); c.fill();
    c.fillStyle = skin;
    c.beginPath(); c.arc(x, y - 16, 18, 0, 7); c.fill();
  }
  // Leaf and flame emblem.
  c.fillStyle = '#e8892c';
  c.beginPath();
  c.moveTo(560, 24);
  c.bezierCurveTo(650, 92, 648, 196, 560, 206);
  c.bezierCurveTo(470, 196, 478, 108, 560, 24);
  c.fill();
  c.strokeStyle = TEAL;
  c.lineWidth = 13;
  c.beginPath(); c.moveTo(584, 74); c.quadraticCurveTo(522, 130, 566, 204); c.stroke();
  c.fillStyle = '#8fc43f';
  c.beginPath(); c.ellipse(560, 224, 52, 12, 0, 0, 7); c.fill();
  c.fillStyle = '#ffffff';
  c.textBaseline = 'alphabetic';
  c.font = '500 80px sans-serif';
  c.fillText('SAVEETHA COLLEGE OF NURSING', 660, 122, 1180);
  c.fillStyle = '#e8a04a';
  c.fillRect(662, 140, 1176, 5);
  c.fillStyle = '#ffffff';
  c.font = '42px sans-serif';
  c.fillText('Approved by Indian Nursing Council', 830, 204, 680);
  c.font = 'italic 28px sans-serif';
  c.fillText('Nurse to Excel', 1640, 204, 200);
  c.fillStyle = '#e9ecf2';
  c.beginPath(); c.arc(1918, 120, 58, 0, 7); c.fill();
  c.fillStyle = '#2b4a8c';
  c.beginPath(); c.arc(1918, 120, 45, 0, 7); c.fill();
  c.fillStyle = '#e9ecf2';
  c.font = 'bold 40px sans-serif';
  c.textAlign = 'center';
  c.fillText('A+', 2002, 132);
  c.fillStyle = '#121416';
  c.fillRect(0, 256, 512, 256);
  c.fillStyle = '#f4f4f0';
  c.font = 'bold 150px sans-serif';
  c.fillText('SCON', 256, 436, 420);
  c.fillStyle = '#3b3128';
  c.fillRect(512, 256, 200, 256);
  c.fillStyle = '#eee9da';
  c.fillRect(526, 270, 172, 228);
  c.fillStyle = '#c07a2c';
  c.beginPath(); c.ellipse(612, 322, 20, 30, 0, 0, 7); c.fill();
  c.fillStyle = '#55524a';
  for (let i = 0; i < 9; i++) c.fillRect(548 + r() * 14, 372 + i * 13, 100 + r() * 28, 4);
  // Red cross board by the walk.
  c.fillStyle = '#f2f1ec';
  c.fillRect(768, 256, 224, 256);
  c.fillStyle = RED;
  c.fillRect(854, 334, 52, 132);
  c.fillRect(814, 374, 132, 52);
  c.font = 'bold 27px sans-serif';
  c.fillText('YOUTH RED CROSS', 880, 302, 205);
}

// A vertical rectangle facing porch +z, showing the atlas pixels [x, y, w, h].
function card(w, h, x, y, z, [px, py, pw, ph]) {
  const g = new THREE.PlaneGeometry(w, h).translate(x, y, z), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (px + uv.getX(i) * pw) / 2048, 1 - (py + (1 - uv.getY(i)) * ph) / 512);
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
  const low = q.tier === 'low', upper = new MeshBuilder(), lower = new MeshBuilder(), tile = BAY * BAYS;
  runs.forEach((edges, run) => {
    const stair = STAIRS.includes(run), back = WEST.includes(run);
    for (const e of edges) {
      const u0 = e.s / tile, u1 = (e.s + e.length) / tile;
      if (stair || back) {
        solid(onWall(e, e.length / 2, (ROOF + .2) / 2, e.length, ROOF + .2, .06, -.03), WHITE);
      } else {
        wall(lower, e, 0, FLOOR, u0 * 2, u1 * 2, 0, 1);
        wall(upper, e, FLOOR, ROOF, u0, u1, 0, 1);
      }
      const top = stair ? PARAPET + .5 : PARAPET;
      solid(onWall(e, e.length / 2, (ROOF + top) / 2, e.length + .12, top - ROOF, .22, 0), WHITE);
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
        for (let floor = 1; floor <= 3; floor++) solid(onWall(e, s, floor * FLOOR + 1.7, .46, 1.7, .22, .1), PINK);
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
  return { upper, lower };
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
  const column = (u, v) => {
    add(new THREE.CylinderGeometry(.27, .27, CEIL, low ? 10 : 18).translate(u, CEIL / 2, v), WHITE);
    add(new THREE.CylinderGeometry(.3, .32, .34, low ? 10 : 18).translate(u, .17, v), SHADE);
  };
  for (const u of [-5.6, 5.6]) for (const v of [frontAt(u) - .4, -2.75]) column(u, v);
  add(flip(porchSlab(CEIL, 0)), WHITE);
  add(porchSlab(CEIL + .75, 0), SHADE);
  for (const v of [-1.2, 1.4]) add(boxAt(2 * HALF, .22, .3, 0, CEIL - .11, v), WHITE);
  for (const u of [-5.6, 0, 5.6]) add(boxAt(.3, .2, frontAt(u) - BACK, u, CEIL - .1, (frontAt(u) + BACK) / 2), WHITE);
  // Side faces of the roof edge: white on the left, the teal carries round the right.
  for (const [side, color] of [[-1, WHITE], [1, TEAL]]) add(boxAt(.14, FASCIA, frontAt(HALF) - BACK, side * HALF, CEIL + FASCIA / 2, (frontAt(HALF) + BACK) / 2), color);
  const face = new MeshBuilder(), steps = low ? 10 : 24;
  for (let i = 0; i < steps; i++) {
    const [u0, u1] = [i, i + 1].map((k) => -HALF + 2 * HALF * k / steps);
    const [v0, v1] = [frontAt(u0), frontAt(u1)];
    const normal = new THREE.Vector3(v0 - v1, 0, u1 - u0).normalize();
    const at = (u, v, y) => new THREE.Vector3(u, y, v);
    face.quad([at(u0, v0, CEIL), at(u1, v1, CEIL), at(u1, v1, CEIL + FASCIA), at(u0, v0, CEIL + FASCIA)], normal,
      [[i / steps, .5], [(i + 1) / steps, .5], [(i + 1) / steps, 1], [i / steps, 1]]);
    const long = Math.hypot(u1 - u0, v1 - v0), turn = Math.atan2(v0 - v1, u1 - u0);
    add(boxAt(long, FASCIA, .1, (u0 + u1) / 2, CEIL + FASCIA / 2, (v0 + v1) / 2 - .08, turn), WHITE);
    add(boxAt(long + .04, .09, .18, (u0 + u1) / 2, CEIL + FASCIA + .03, (v0 + v1) / 2 - .02, turn), SHADE);
  }

  // Entrance room behind the porch. Its right end stops short so the court behind shows through.
  add(boxAt(8.6, CEIL + .3, 10.75, -2, (CEIL + .3) / 2, BACK - 5.375), WHITE);
  add(boxAt(8.64, .42, .08, -2, .21, BACK + .02), GREY);
  for (const [u, w] of [[-4.75, 1.5], [1.75, .7]]) {
    add(boxAt(w + .16, 1.36, .08, u, 1.85, BACK + .03), SHADE);
    add(boxAt(w, 1.2, .08, u, 1.85, BACK + .06), DARK);
    add(boxAt(.06, 1.2, .04, u, 1.85, BACK + .11), STEEL);
  }
  // Dark glass doors, two steps and a hand rail.
  add(boxAt(3, 3, .1, -.7, 1.5, BACK + .04), '#2a211c');
  add(boxAt(2.4, 2.25, .06, -.7, 1.37, BACK + .11), DARK);
  for (const u of [-1.9, -.7, .5]) add(boxAt(.06, 2.25, .05, u, 1.37, BACK + .16), '#4b5257');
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

  // Bare paving from the porch out to the end of the lane.
  const apron = new THREE.Shape([[-214, 59], [-214, 76.5], [-220.5, 76.5], [-222, 62], [-220, 59]].map(([x, z]) => new THREE.Vector2(x, -z)));
  solid(new THREE.ShapeGeometry(apron).rotateX(-Math.PI / 2).translate(0, .045, 0), PAVING);

  const cards = [face.build(), card(1.5, .75, -.7, 2.78, BACK + .12, [0, 256, 512, 256]), card(.72, .92, 1.1, 1.75, BACK + .1, [512, 256, 200, 256])];
  if (!low) cards.push(card(.8, .92, -7.2, 2.3, 2.92, [768, 256, 224, 256]));
  const lights = [[1.6, -.2], [-2, 2.2]].map(([u, v]) => boxAt(2.2, .05, .09, u, CEIL - .25, v).toNonIndexed());
  if (!low) for (const [u, v] of [[1.2, 2.6], [5, 1.3]]) {
    lights.push(new THREE.OctahedronGeometry(.34).scale(.8, 1.35, .8).translate(u, 2.55, v));
    // The other points of the paper star.
    for (const [w, h, d] of [[1.7, .5, .5], [.5, .5, 1.7]]) lights.push(new THREE.OctahedronGeometry(.34).scale(w, h, d).translate(u, 2.55, v));
    add(boxAt(.015, CEIL - 3, .015, u, (CEIL + 3) / 2, v), GREY);
  }

  const floor = new THREE.Shape([[-HALF, BACK], [-HALF, FRONT + .2], [-3, frontAt(-3) + .35], [0, frontAt(0) + .4], [3, frontAt(3) + .35], [HALF, FRONT + .2], [HALF, BACK]].map(([u, v]) => new THREE.Vector2(u, -v)));
  const slab = new THREE.ExtrudeGeometry(floor, { depth: .12, bevelEnabled: false }).rotateX(-Math.PI / 2), uv = slab.attributes.uv, pos = slab.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / 1.6, pos.getZ(i) / 1.6);
  return { floor: place(slab), sign: place(mergeGeometries(cards.map((g) => (g.index ? g.toNonIndexed() : g)))), lights: place(mergeGeometries(lights)) };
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
  const { upper, lower } = building(runs, q, solid);
  const roofTop = roof(runs, q, solid, upper);
  const entrance = porch(q, solid);

  const scale = low ? .5 : 1;
  const drawn = (w, h, draw, seed, options) => canvasMap(w * scale, h * scale, (c, r) => { c.scale(scale, scale); draw(c, r, w, h); }, seed, options);
  const windows = drawn(96 * BAYS, 288, upperWall, 196);
  const windowGlow = drawn(96 * BAYS, 288, lit(3, BAYS, [.25, 1.55], .95, 1.1, 1.5), 197);
  const small = drawn(384, 96, lowerWall, 198);
  const smallGlow = drawn(384, 96, lit(1, 4, [.45, 1.95], 1.45, .85, .9), 199);
  const add = (geometry, material, name, options) => scene.add(mesh(geometry, material, { name, ...options }));
  add(upper.build(), glazed(windows, windowGlow, 'nursing-windows'), 'nursing-walls');
  add(lower.build(), glazed(small, smallGlow, 'nursing-small-windows'), 'nursing-ground-wall');
  add(mergeGeometries(solids), groundShade(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .86 }), { reach: 1.8, floor: .75 }), 'nursing-solids');
  add(roofTop, new THREE.MeshStandardMaterial({ map: drawn(256, 256, roofCoat, 200), roughness: .95 }), 'nursing-roof', { cast: false });
  add(entrance.floor, new THREE.MeshStandardMaterial({ map: drawn(256, 256, tiles, 201), roughness: .7 }), 'nursing-porch-floor', { cast: false });
  const board = drawn(2048, 512, sign, 202, { repeat: false });
  const signs = new THREE.MeshStandardMaterial({ map: board, color: board ? '#ffffff' : TEAL, roughness: .7, emissive: '#ffffff', emissiveMap: board });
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
