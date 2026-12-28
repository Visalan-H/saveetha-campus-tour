import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MeshBuilder, box, cap } from './geometry.js';
import { concreteMaterial, glowAtNight, mesh } from './materials.js';
import { canvasMap, wornConcrete, CONCRETE_TILE } from './roadside-textures.js';
import { paneWindows } from './window-depth.js';
import { rng } from './rng.js';
import { CONTEXT, PORCH_RAMP, PORCH_STEPS, lowRoadZ } from './site.js';
import { face, smallWindow, brickwork, cleanPaint, boxes, tanks } from './south-hostel.js';
import { corrugated, scatter } from './slope-foot.js';
import { buildShiftFront, rod, pot } from './shift-front.js';

// The brick block at the foot of the hostel road, with the Porunai name board at its east
// corner. A May 2026 walk and a March 2023 front photo show the front and the east end.
// Bays, floor heights and the porch are estimated from them, night photos of December 2026
// and a March 2026 satellite photo. No photo shows the west end or the back, so those are plain.
const PLOT = CONTEXT.find((b) => b.id === '5k');
const B = { west: PLOT.x - PLOT.w / 2, east: PLOT.x + PLOT.w / 2, north: PLOT.z - PLOT.d / 2, south: PLOT.z + PLOT.d / 2, h: PLOT.h };
const FLOOR = 3.4, BAYS = 17, BAY = (B.east - B.west) / BAYS;
const pier = (i) => B.west + i * BAY;
// Three bays in the middle make the entrance.
const DOOR = { from: pier(7), to: pier(10) }, PORCH = { south: B.south + 8.8, soffit: 6.45, top: 7.15 };
// West of the porch the December 2026 photos show three three-light windows, then two wider
// ones. Metres east of the west corner, estimated from the same photos.
export const WEST_WINDOWS = [[1.05, 4.1], [5.85, 8.9], [10.65, 13.7], [15.45, 19.6], [21.35, 25.5]].map(([a, b]) => ({ from: B.west + a, to: B.west + b }));
// The white columns under that half.
const WEST_COLUMNS = [92.22, 96.9, 106, 109.8, 113.4, 117.6];

const FRAME = '#e3e1d9', OLIVE = '#737e76', GREY = '#8b8f91', DARK = '#23272a';
const GLASS = ['#47555f', '#3f4d58', '#525f66', '#36424b', '#5a6366'];

// One small box, placed in the world.
const cube = (parts, x, y, z, w, h, d, color) => parts.bits.push({ at: [x, y, z], size: [w, h, d], yaw: 0, color });

function upperFront(parts, detail) {
  const { bit, pane, solid } = face('south', B, parts.bits, parts.panes), random = rng(5301);
  // `split` gives each light's share of the opening.
  const window = (from, to, y, split) => {
    const u = (from + to) / 2, w = to - from, clear = w - .08 * (split.length + 1);
    bit(u, y + .5, -.2, w, 1, .1, OLIVE);
    bit(u, y + 2.02, -.25, w, 2.06, .08, FRAME);
    let x = from + .08;
    for (const share of split) {
      pane(x + share * clear / 2, y + 2.02, -.2, share * clear, 1.94, .02, GLASS[Math.floor(random() * GLASS.length)]);
      x += share * clear + .08;
    }
    bit(u, y + .99, -.13, w + .06, .08, .18, FRAME);
    if (detail) bit(u, y + 2.5, -.18, w - .1, .05, .02, FRAME);
  };
  for (let f = 1; f < 4; f++) {
    const y = f * FLOOR;
    solid(parts.white, B.west, B.east, y + FLOOR - .35, y + FLOOR, -.3, .06);
    for (const { from, to } of WEST_WINDOWS) {
      const wide = to - from > 3.5;
      window(from, to, y, wide ? [.2, .6, .2] : [.27, .46, .27]);
      // Folds of the drawn curtains behind the middle light.
      if (detail) for (let k = -2; k <= 2; k++) bit((from + to) / 2 + k * .24, y + 2.02, -.188, .07, 1.9, .004, k % 2 ? '#343a3e' : '#2b3034');
    }
    for (let i = 7; i < BAYS; i++) if (f > 1 || i >= 10) window(pier(i) + .45, pier(i) + BAY - .45, y, [1 / 3, 1 / 3, 1 / 3]);
  }
  const brick = (from, to, low = FLOOR) => solid(parts.brick, from, to, low, B.h - .35, -.3, 0);
  WEST_WINDOWS.forEach((w, i) => brick(i ? WEST_WINDOWS[i - 1].to : B.west, w.from));
  brick(WEST_WINDOWS.at(-1).to, DOOR.from);
  for (let i = 7; i <= BAYS; i++) brick(Math.max(DOOR.from, pier(i) - .45), Math.min(B.east, pier(i) + .45), i === 8 || i === 9 ? PORCH.soffit : FLOOR);
  // A railing runs along the roof edge.
  for (let x = B.west + .2; x < B.east; x += 2.05) bit(x, B.h + .95, -.1, .05, .8, .05, GREY);
  for (const y of [1, 1.35]) bit(PLOT.x, B.h + y, -.1, PLOT.w - .4, .05, .05, GREY);
}

// A walk behind square white columns, with shutters and windows on the wall 2 m back.
function groundFront(parts, detail) {
  const { bit, pane, solid } = face('south', B, parts.bits, parts.panes);
  solid(parts.dark, B.west, DOOR.from, 0, 2.85, -2.1, -2);
  solid(parts.dark, DOOR.to, B.east, 0, 2.85, -2.1, -2);
  // The deep white slab over the walk.
  solid(parts.white, B.west, DOOR.from, 2.85, FLOOR, -2.1, .5);
  solid(parts.white, DOOR.to, B.east, 2.85, FLOOR, -2.1, .5);
  const column = (x) => solid(parts.white, Math.max(B.west, x - .22), Math.min(B.east, x + .22), 0, 2.85, -.44, 0);
  const shutter = (u) => {
    bit(u, 1.72, -1.99, 2.16, 1.66, .02, '#a4a8a3');
    bit(u, 1.72, -1.97, 2.04, 1.54, .02, '#6c716d');
    if (detail) for (let k = 0; k < 6; k++) bit(u, 1.1 + k * .25, -1.958, 2.02, .02, .004, '#5c615d');
  };
  const slot = (u) => pane(u, 1.7, -1.97, .6, 1.75, .02, DARK);
  WEST_COLUMNS.forEach(column);
  for (const u of [94.6, 98, 103.2, 108, 115.5]) shutter(u);
  for (const u of [93.05, 96.1, 102, 104.8, 109.4, 113.95, 117]) slot(u);
  for (let i = 10; i <= BAYS; i++) column(pier(i));
  for (let i = 10; i < BAYS; i++) {
    shutter(pier(i) + 1.55);
    slot(pier(i) + 3.2);
  }
}

// Glass two floors high between two brick piers, with the lit hall behind it.
function doorway(parts, detail) {
  const { bit, solid } = face('south', B, parts.bits, parts.panes), top = PORCH_STEPS.top;
  const { pane } = face('south', B, parts.bits, parts.hall);
  for (let i = 7; i < 10; i++) {
    const u = pier(i) + BAY / 2, w = (BAY - .8) / 3;
    for (let k = -1; k <= 1; k++) {
      pane(u + k * w, (top + 3.15) / 2, -.28, w - .08, 3.15 - top, .02, '#2c3338');
      pane(u + k * w, (3.55 + PORCH.soffit) / 2, -.28, w - .08, PORCH.soffit - 3.55, .02, '#323b42');
    }
    for (let k = 0; k <= 3; k++) bit(u + (k - 1.5) * w, (top + PORCH.soffit) / 2, -.26, .08, PORCH.soffit - top, .08, GREY);
    bit(u, top + 2.3, -.26, BAY - .8, .08, .08, GREY);
    // Frosted stripes across the lower glass, and downlights seen in the hall.
    if (detail) for (let k = 0; k < 4; k++) bit(u, top + .75 + k * .2, -.265, BAY - .9, .07, .004, '#aab4b6');
    for (const [dx, y] of [[-.9, 5.6], [.35, 5.9], [1.05, 5.5], [-.3, 2.75], [.8, 2.75]]) parts.lamps.push(new THREE.BoxGeometry(.08, .08, .02).translate(u + dx, y, B.south - .262));
  }
  // Dark crossed beams show through the upper middle bay.
  const z = B.south - .25, mid = PLOT.x;
  rod(parts.iron, [mid - 1.6, 4.5, z], [mid + 1.6, 6.1, z], .07);
  rod(parts.iron, [mid - 1.6, 6.1, z], [mid + 1.6, 4.9, z], .07);
  // Wooden diamonds hang along both ends of the hall.
  for (const u of [DOOR.from + 1, DOOR.to - 1]) for (const y of [1.55, 2.45, 4.35, 5.25]) {
    parts.wood.push(new THREE.BoxGeometry(.52, .52, .02).rotateZ(Math.PI / 4).scale(.85, 1.2, 1).translate(u, y, B.south - .25));
  }
  solid(parts.white, DOOR.from, DOOR.to, 3.2, 3.5, -.35, -.1);
  for (const i of [8, 9]) solid(parts.brick, pier(i) - .4, pier(i) + .4, top, PORCH.soffit, -.35, 0);
  // Door handles.
  for (const side of [-.14, .14]) bit(PLOT.x + side, top + 1.1, -.24, .05, .5, .05, '#d8dadc');
}

// White grid over grey-brown panels. The hostel block behind covers its north 5 m.
function eastEnd(parts) {
  const end = face('east', B, parts.bits, parts.panes), { bit, solid } = end;
  const lines = [B.north + 5, B.north + 9.35, B.north + 13.7, B.south - 2, B.south];
  for (const z of lines) solid(parts.white, z - .17, Math.min(B.south, z + .17), 0, B.h, 0, .09);
  for (let f = 0; f < 4; f++) {
    const y = f * FLOOR;
    solid(parts.white, B.north, B.south, y + FLOOR - .35, y + FLOOR, 0, .08);
    for (let k = 0; k + 1 < lines.length; k++) solid(parts.taupe, lines[k] + .17, lines[k + 1] - .17, y, y + FLOOR - .35, 0, .03);
    if (!f) continue;
    const u = (lines[1] + lines[2]) / 2;
    smallWindow(end, u - .4, y + 1.9, 1.5, 1.3, .03);
    // The small air conditioner units under the windows.
    bit(u + .9, y + .9, .2, .8, .52, .3, '#dedcd4');
    bit(u + 1.05, y + .9, .36, .38, .38, .02, '#565b5e');
    bit(u + .9, y + .6, .2, .9, .05, .36, '#6b6f70');
  }
  bit(B.south - .24, B.h / 2, .16, .12, B.h, .12, '#a3a39d');
  for (let y = 1; y < B.h; y += 2.2) bit(B.south - .24, y, .12, .2, .06, .1, '#6b6f70');
}

// The west end and the parts of the back that the hostels behind leave open.
function plainSides(parts) {
  for (const [name, spots] of [['west', [-17, -13, -9, -5].map((d) => B.south + d + 1)], ['north', [94, 127.5, 131.5]]]) {
    const side = face(name, B, parts.bits, parts.panes), [from, to] = name === 'west' ? [B.north, B.south] : [B.west, B.east];
    for (let f = 0; f < 4; f++) {
      side.solid(parts.white, from, to, f * FLOOR + FLOOR - .35, f * FLOOR + FLOOR, 0, .06);
      for (const u of spots) smallWindow(side, u, f * FLOOR + 1.7, 1.4, 1.3);
    }
  }
}

function roof(parts) {
  const { white, top } = parts, rim = .2, high = B.h + .55, h = B.h;
  cap(top, [[B.west, B.north], [B.east, B.north], [B.east, B.south], [B.west, B.south]], h + .02);
  box(white, B.west, B.east, h, high, B.north, B.north + rim);
  box(white, B.west, B.east, h, high, B.south - rim, B.south + .08);
  box(white, B.west, B.west + rim, h, high, B.north, B.south);
  box(white, B.east - rim, B.east, h, high, B.north, B.south);
  for (const x of [99, 113]) {
    box(white, x, x + 5.5, h, h + 2.7, B.north + 3, B.north + 8);
    box(white, x - .15, x + 5.65, h + 2.7, h + 2.82, B.north + 2.85, B.north + 8.15);
  }
}

// The porch slab on two tall round columns. Its ceiling is a grid of deep white beams, and
// each coffer steps up through terracotta to a dark square with crossed ribs.
function porch(parts, obbs) {
  const { white } = parts, { from: west, to: east } = DOOR, { soffit, top, south } = PORCH;
  box(white, west, east, soffit, top, B.south, south);
  box(white, west, east, top, top + .25, south - .18, south);
  const mid = (west + east) / 2, deepMid = (B.south + south) / 2;
  // The brown band round the slab.
  cube(parts, mid, soffit + .42, south + .01, east - west - .4, .4, .03, '#8d5c49');
  for (const x of [west - .01, east + .01]) cube(parts, x, soffit + .42, deepMid, .03, .4, south - B.south - .4, '#8d5c49');
  const across = 3, deep = 3, w = east - west - .6, d = south - B.south - .6, x0 = west + .3, z0 = B.south + .3;
  cube(parts, mid, soffit - .02, z0 + d / 2, w, .04, d, '#c4905f');
  for (let i = 0; i <= across; i++) cube(parts, x0 + i * w / across, soffit - .22, z0 + d / 2, .24, .44, d + .24, FRAME);
  for (let j = 0; j <= deep; j++) cube(parts, mid, soffit - .215, z0 + j * d / deep, w + .24, .43, .24, FRAME);
  const ring = (x, z, wide, long, band, y, h, color) => {
    for (const side of [-1, 1]) {
      cube(parts, x, y, z + side * (long - band) / 2, wide, h, band, color);
      cube(parts, x + side * (wide - band) / 2, y, z, band, h, long - 2 * band, color);
    }
  };
  const cw = w / across - .24, cd = d / deep - .24, dark = [cw - 1.3, cd - 1.3];
  for (let i = 0; i < across; i++) for (let j = 0; j < deep; j++) {
    const x = x0 + (i + .5) * w / across, z = z0 + (j + .5) * d / deep;
    ring(x, z, cw, cd, .42, soffit - .14, .2, '#b57c5a');
    ring(x, z, cw - .84, cd - .84, .23, soffit - .07, .1, '#d9c3ad');
    cube(parts, x, soffit - .05, z, dark[0], .03, dark[1], '#4a2b23');
    for (const turn of [-1, 1]) parts.bits.push({ at: [x, soffit - .08, z], size: [Math.hypot(...dark), .03, .07], yaw: turn * Math.atan2(dark[1], dark[0]), color: '#cdbfb0' });
  }
  for (const x of [west + 1, east - 1]) {
    const z = south - .8;
    parts.shafts.push(new THREE.CylinderGeometry(.4, .4, soffit, 28).translate(x, soffit / 2, z));
    for (const y of [.25, 2.3, 4.4, soffit - .1]) parts.shafts.push(new THREE.CylinderGeometry(.44, .44, .07, 28).translate(x, y, z));
    obbs.push({ x, z, hu: .4, hv: .4, ux: 1, uz: 0 });
  }
  // Flood lamps on the beams.
  for (const [i, j] of [[1, 1], [2, 2]]) parts.lamps.push(new THREE.BoxGeometry(.5, .1, .24).translate(x0 + i * w / across, soffit - .49, z0 + j * d / deep));
}

// Granite steps, a ramp on their west side and steel rails.
function approach(parts, obbs) {
  const { granite, steel } = parts, { west, east, front, tread, rise, count } = PORCH_STEPS;
  const zone = (x0, x1, z0, z1, extra) => obbs.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, hu: (x1 - x0) / 2, hv: (z1 - z0) / 2, ux: 1, uz: 0, ...extra });
  for (let k = 0; k < count; k++) {
    const z = front - k * tread;
    box(granite, west, east, k * rise, (k + 1) * rise, B.south, z, { su: 1.2 });
    cube(parts, (west + east) / 2, (k + 1) * rise - .02, z + .01, east - west, .035, .03, '#6f5650');
  }
  // A mat lies before the doors.
  cube(parts, PLOT.x, PORCH_STEPS.top + .01, B.south + .9, 2.4, .02, 1.1, '#4a3b36');
  const length = PORCH_RAMP.east - PORCH_RAMP.west;
  const wedge = new THREE.Shape([new THREE.Vector2(PORCH_RAMP.west, 0), new THREE.Vector2(PORCH_RAMP.east, 0), new THREE.Vector2(PORCH_RAMP.east, PORCH_STEPS.top)]);
  parts.ramp.push(new THREE.ExtrudeGeometry(wedge, { depth: PORCH_RAMP.front - PORCH_RAMP.back, bevelEnabled: false }).translate(0, 0, PORCH_RAMP.back));
  for (const z of [PORCH_RAMP.back + .08, PORCH_RAMP.front - .06]) {
    for (let k = 0; k <= 4; k++) {
      const x = PORCH_RAMP.west + .1 + k * (length - .2) / 4, y = PORCH_STEPS.top * (x - PORCH_RAMP.west) / length;
      rod(steel, [x, y, z], [x, y + .95, z]);
    }
    for (const up of [.5, .95]) rod(steel, [PORCH_RAMP.west + .1, up, z], [PORCH_RAMP.east - .1, PORCH_STEPS.top + up, z], .03);
  }
  zone(PORCH_RAMP.west + .1, PORCH_RAMP.east, PORCH_RAMP.front - .1, PORCH_RAMP.front - .02, { maxY: 1.9 });
  const foot = front, head = front - (count - 1) * tread;
  for (const x of [west + .12, (west + east) / 2, east - .12]) {
    rod(steel, [x, rise, foot - .15], [x, rise + .9, foot - .15]);
    rod(steel, [x, PORCH_STEPS.top, head - .15], [x, PORCH_STEPS.top + .9, head - .15]);
    rod(steel, [x, rise + .9, foot - .15], [x, PORCH_STEPS.top + .9, head - .15], .03);
  }
  // Potted plants stand beside the doors and at the foot of the steps.
  const random = rng(5311);
  for (const [x, z, y] of [[west - .45, front - .3, 0], [east + .45, front - .3, 0], [west + 1.3, B.south + .5, PORCH_STEPS.top], [east - 1.3, B.south + .5, PORCH_STEPS.top]]) {
    pot(parts, random, x, y, z);
    zone(x - .27, x + .27, z - .27, z + .27, {});
  }
}

// Navy board with the Tamil name on the left and the English one on the right.
function nameBoard() {
  return canvasMap(1024, 256, (c, r, w, h) => {
    c.fillStyle = '#2c3a58';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#f1efe6';
    c.textBaseline = 'middle';
    c.textAlign = 'left';
    c.font = 'bold 92px "Nirmala UI", "Noto Sans Tamil", Latha, sans-serif';
    c.fillText('பொருநை', 36, 84, 470);
    c.fillStyle = '#e8c53a';
    c.fillRect(40, 160, 320, 72);
    c.fillStyle = '#1d2433';
    c.textAlign = 'center';
    c.font = 'bold 27px Arial';
    c.fillText('AFFILIATED TO', 200, 183);
    c.fillText('ANNA UNIVERSITY', 200, 213);
    // The college emblem, a small sun.
    c.strokeStyle = c.fillStyle = '#e59a32';
    c.lineWidth = 6;
    for (let k = 0; k < 12; k++) {
      c.beginPath();
      c.moveTo(690 + Math.cos(k * .524) * 30, 72 + Math.sin(k * .524) * 30);
      c.lineTo(690 + Math.cos(k * .524) * 48, 72 + Math.sin(k * .524) * 48);
      c.stroke();
    }
    c.beginPath();
    c.arc(690, 72, 22, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#f1efe6';
    c.textAlign = 'right';
    c.font = 'bold 104px Arial';
    c.fillText('SEC', 986, 76);
    c.fillStyle = '#e8c53a';
    c.fillRect(756, 134, 230, 9);
    c.fillStyle = '#f1efe6';
    c.font = 'bold 86px Arial';
    c.fillText('Porunai', 986, 198);
    // Dust on the lower edge.
    for (let i = 0; i < 1400; i++) {
      c.fillStyle = i % 4 ? 'rgba(196,182,158,.14)' : 'rgba(20,22,28,.16)';
      c.fillRect(r() * w, h - r() ** 3 * h, 1 + r() * 3, 1 + r() * 3);
    }
  }, 5317, { repeat: false });
}

// The corrugated sheet tunnel at the east front corner, under the name board.
function tunnel(scene, parts, obbs) {
  const west = 154.5, east = 157.5, mouth = B.south + 1.2, back = B.south - 2, high = 2.6, long = mouth - back;
  const sheets = [
    corrugated(long, high).rotateY(Math.PI / 2).translate(west, high / 2, back + long / 2),
    corrugated(long, high).rotateY(Math.PI / 2).translate(east, high / 2, back + long / 2),
    corrugated(east - west + .2, long).rotateX(-Math.PI / 2).translate((west + east) / 2, high, back + long / 2),
  ];
  scene.add(mesh(mergeGeometries(sheets), new THREE.MeshStandardMaterial({ color: '#9aa0a2', roughness: .55, metalness: .35, side: THREE.DoubleSide }), { name: 'brick-hostel-tunnel' }));
  for (const x of [west, east]) {
    cube(parts, x, high / 2, mouth, .09, high, .09, '#2f3436');
    cube(parts, x, high - .06, back + long / 2, .08, .08, long, '#2f3436');
    obbs.push({ x, z: back + long / 2, hu: .08, hv: long / 2, ux: 1, uz: 0 });
    // A tube light runs along each side.
    cube(parts, x + (x === west ? .1 : -.1), high - .2, back + long / 2, .05, .05, 1.2, '#eef1e8');
  }
  const x = (west + east) / 2, y = 3.18;
  cube(parts, x, y, mouth + .02, 3.72, .99, .06, '#20293e');
  const map = nameBoard();
  const board = new THREE.PlaneGeometry(3.6, .9).translate(x, y, mouth + .056);
  scene.add(mesh(board, new THREE.MeshStandardMaterial({ map, color: map ? '#ffffff' : '#2c3a58', roughness: .55 }), { name: 'brick-hostel-sign', cast: false }));
  // The sheet roof reaches past the board.
  cube(parts, x, 3.74, mouth - .1, 3.9, .06, .75, '#7f8688');
}

// Worn concrete from the front to the road, and on past the east corner to the fence.
function forecourt(scene) {
  // Its south edge tucks just under the road.
  const edge = (x) => lowRoadZ(x) - 3.95;
  // It runs back under the slab to the wall.
  const corners = [[B.west, B.south - 2], [B.east, B.south - 2], [178, -139], [178, edge(178)], [B.west, edge(B.west)]];
  const g = new THREE.ShapeGeometry(new THREE.Shape(corners.map(([x, z]) => new THREE.Vector2(x, -z)))).rotateX(-Math.PI / 2).translate(0, .026, 0);
  const at = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, at.getX(i) / CONCRETE_TILE, at.getZ(i) / CONCRETE_TILE);
  const map = wornConcrete();
  const material = new THREE.MeshStandardMaterial({ map, color: new THREE.Color(map ? '#e8e2d6' : '#8f877a').multiplyScalar(1.4), roughness: .96, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
  scene.add(mesh(g, material, { name: 'brick-hostel-forecourt', cast: false }));
}

// Bushes east of the SHIFT door, a clipped hedge before the ramp and another at the east
// corner, each with a kerb. Metres.
const BEDS = [
  { from: 103.7, to: 108.2, z: B.south + .7, high: .9, rough: .06 },
  { from: 113.5, to: 118.6, z: B.south + 1.95, high: .8, rough: .05 },
  { from: 146, to: 154.2, z: B.south + .55, high: .56, rough: .045 },
];
function hedge(scene, q, obbs, kerbs) {
  const random = rng(5323);
  const greens = ['#33491f', '#3c5424', '#2c4019', '#47602b', '#54672e'].map((c) => new THREE.Color(c));
  const bodies = BEDS.map(({ from, to, z, high, rough }) => {
    const g = new THREE.BoxGeometry(to - from, high, .6, Math.round((to - from) * 4), 3, 3).translate((from + to) / 2, high / 2 + .02, z), at = g.attributes.position;
    const colour = new Float32Array(at.count * 3);
    for (let i = 0; i < at.count; i++) {
      // Corners of two sides share a spot, so the noise comes from the spot.
      const n = (k) => Math.sin(at.getX(i) * 91.3 + at.getY(i) * 47.7 * k + at.getZ(i) * 133.1) * rough;
      greens[Math.abs(Math.floor(n(2) * 997)) % greens.length].toArray(colour, i * 3);
      at.setXYZ(i, at.getX(i) + n(1), at.getY(i) * (1 + (at.getY(i) > .3 ? rough * 2.5 * Math.sin(at.getX(i) * 5.3) : 0)) + n(3), at.getZ(i) + n(5));
    }
    g.setAttribute('color', new THREE.BufferAttribute(colour, 3));
    g.computeVertexNormals();
    obbs.push({ x: (from + to) / 2, z, hu: (to - from) / 2, hv: .32, ux: 1, uz: 0, maxY: high + .06 });
    kerbs.push({ x: (from + to) / 2, z: z + .5, hu: (to - from) / 2, hv: .1, ux: 1, uz: 0, maxY: .18 });
    return g;
  });
  scene.add(mesh(mergeGeometries(bodies), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95 }), { name: 'brick-hostel-hedge' }));
  const leaf = new THREE.PlaneGeometry(.1, .065).rotateX(-Math.PI / 2);
  const count = { low: 0, mid: 900, high: 1800 }[q.tier];
  if (count) scatter(scene, 'brick-hostel-hedge-leaves', leaf, new THREE.MeshStandardMaterial({ roughness: .8, side: THREE.DoubleSide }), count, (i) => {
    const { from, to, z, high } = BEDS[i % BEDS.length], top = random() < .6;
    return { x: from + random() * (to - from), y: top ? high + .02 + random() * .09 : .12 + random() * (high - .1), z: top ? z + (random() - .5) * .6 : z + .31 + random() * .06, tilt: (random() - .5) * (top ? .9 : 2.6), color: greens[Math.floor(random() * greens.length)] };
  });
  return BEDS.map(({ from, to, z }) => box(new MeshBuilder(), from, to, 0, .18, z + .4, z + .6).build());
}

// Six cars stand nose in east of the porch, a few of them a little crooked. One is orange.
// The ground before the SHIFT door is open.
export const BRICK_CARS = [
  [133.4, '#a8acb0'], [137.5, '#d2691e'], [142.3, '#f2f2ef'], [145.9, '#2c2f33'], [150.4, '#d9dadb'], [153.6, '#f2f2ef'],
].map(([x, colour], i) => ({ x, z: B.south + 3.7 + .35 * Math.sin(i * 2.3), facing: -1, turn: .05 * Math.sin(i * 3.1), colour }));

export function buildBrickHostel(scene, tex, q, obbs, kerbs) {
  const detail = q.tier !== 'low';
  const parts = { bits: [], panes: [], hall: [], shafts: [], steel: [], iron: [], wood: [], lamps: [], ramp: [], pots: [], shrubs: [] };
  for (const name of ['white', 'brick', 'dark', 'taupe', 'top', 'granite', 'stone']) parts[name] = new MeshBuilder();
  // The body, set back behind the walk below and the window wall above.
  box(parts.white, B.west, B.east, 0, FLOOR, B.north, B.south - 2.1, { su: 7 });
  box(parts.white, DOOR.from, DOOR.to, 0, FLOOR, B.south - 2.1, B.south - .35);
  box(parts.white, B.west, B.east, FLOOR, B.h, B.north, B.south - .3, { su: 7 });
  for (const x of [B.west, B.east - .2]) box(parts.white, x, x + .2, 0, FLOOR, B.south - 2.1, B.south);
  upperFront(parts, detail);
  groundFront(parts, detail);
  doorway(parts, detail);
  eastEnd(parts);
  plainSides(parts);
  roof(parts);
  porch(parts, obbs);
  approach(parts, obbs);
  tunnel(scene, parts, obbs);
  buildShiftFront(scene, parts, obbs, B.south);
  forecourt(scene);
  const kerb = hedge(scene, q, obbs, kerbs);
  const add = (geometry, material, name, options) => scene.add(mesh(geometry, material, { name: `brick-hostel-${name}`, ...options }));
  add(parts.white.build(), cleanPaint(tex), 'walls');
  add(parts.brick.build(), brickwork(), 'brick');
  add(mergeGeometries(parts.shafts), concreteMaterial(tex, '#85878a', { paint: true }), 'columns');
  add(parts.dark.build(), concreteMaterial(tex, '#515a53', { paint: true }), 'back-wall');
  add(parts.stone.build(), concreteMaterial(tex, '#c9c2b4', { roughness: .55 }), 'door-stone');
  add(mergeGeometries(parts.iron), new THREE.MeshStandardMaterial({ color: '#1d2022', roughness: .5, metalness: .5 }), 'iron');
  add(mergeGeometries(parts.wood), new THREE.MeshStandardMaterial({ color: '#7a5436', roughness: .6 }), 'diamonds', { cast: false });
  add(mergeGeometries(parts.lamps), glowAtNight(new THREE.MeshStandardMaterial({ color: '#efece0', emissive: '#fff0d2' }), 6, .15), 'lamps', { cast: false });
  // Dark glass by day, a warm lit hall after dark.
  const warm = new THREE.MeshStandardMaterial({ roughness: .12, metalness: .35, emissive: '#e9ab62' });
  scene.add(boxes(parts.hall, glowAtNight(warm, .85), 'brick-hostel-hall'));
  add(parts.taupe.build(), concreteMaterial(tex, '#a18e77', { paint: true, bumpScale: .1 }), 'panels');
  add(parts.top.build(), concreteMaterial(tex, new THREE.Color('#efebe2').multiplyScalar(1.7), { paint: true }), 'roof', { cast: false });
  add(parts.granite.build(), concreteMaterial(tex, '#b18e83', { roughness: .45 }), 'steps');
  add(mergeGeometries(parts.ramp), concreteMaterial(tex, '#a4958c'), 'ramp');
  add(mergeGeometries(kerb), concreteMaterial(tex, '#bdb7aa'), 'kerb', { cast: false });
  add(mergeGeometries(parts.steel), new THREE.MeshStandardMaterial({ color: '#b7bdc1', roughness: .35, metalness: .7 }), 'rails');
  add(mergeGeometries(parts.pots), new THREE.MeshStandardMaterial({ color: '#8c4f36', roughness: .9 }), 'pots');
  add(mergeGeometries(parts.shrubs), new THREE.MeshStandardMaterial({ color: '#3f5a27', roughness: .95, flatShading: true }), 'pot-plants');
  add(tanks([[109, B.north + 4, '#222426'], [122, B.north + 4.5, '#e8e8e4'], [131, B.north + 4, '#222426']], B.h), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55 }), 'tanks');
  const glass = new THREE.MeshStandardMaterial({ roughness: .3 });
  paneWindows(glass);
  scene.add(boxes(parts.panes, glass, 'brick-hostel-windows'));
  const frames = new THREE.MeshStandardMaterial({ roughness: .8 });
  frames.userData.weathered = true;
  scene.add(boxes(parts.bits, frames, 'brick-hostel-frames'));
  // Lamp spots for the night light pool.
  return [{ x: PLOT.x, y: 5.6, z: B.south + 4.5, kind: 'porch' }, { x: 100.4, y: 2.45, z: B.south + 1, kind: 'porch' }];
}
