import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mesh, glowAtNight } from './materials.js';
import { canvasMap, gritAndLeaves, GRIT_TILE } from './roadside-textures.js';
import { corrugated, scatter } from './slope-foot.js';
import { SHOP_ROAD, ROW_TURN, rowPoint, rowBox } from './nursing-site.js';
import { rng } from './rng.js';

// Nalli Arangam, the tall white shed with its low porch on the shop road, after night photos
// of December 2026 and daytime walk panoramas. All sizes are estimates. Parts are laid out in
// the row frame: `s` metres along the road from the junction, `w` metres west of its middle.
const SHED = { s: [11, 36], w: [14, 42] };
const PORCH = { s: [15.5, 23.5], w: [8, 14], high: 3.6 };
// Parapet height over each stretch of the road front, stepped as in the day view.
const PARAPET = [[11, 15, 9.4], [15, 27.8, 8.6], [27.8, 36, 9]];
const FINS = [11.33, 15, 18.2, 21.4, 24.6, 27.8, 31, 35.67];
const PILLARS = [17.4, 21.2, 23.25];
const POLE = [16.9, 4.7];
const HOARDING = { s: 12.9, w: 6.6, wide: 3.2, low: 1.25, high: 3.65, turn: .42 };
const CHAIRS = [[14.8, 10.6], [14.75, 11.5]];
const WHITE = '#ffffff', CREAM = '#f3e6da', GREY = '#a7aaab', STEEL = '#767b80', ALUMINIUM = '#c6c9ca';

// Parts are built with local x as -w and local z as s.
const stand = (g) => g.rotateY(ROW_TURN).translate(SHOP_ROAD.line[0][0], 0, SHOP_ROAD.line[0][1]);

function painted(g, colour) {
  const c = new THREE.Color(colour), count = g.attributes.position.count, values = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) c.toArray(values, i * 3);
  return g.setAttribute('color', new THREE.BufferAttribute(values, 3));
}

const block = (s0, s1, y0, y1, w0, w1, colour = WHITE) =>
  painted(new THREE.BoxGeometry(w1 - w0, y1 - y0, s1 - s0).translate(-(w0 + w1) / 2, (y0 + y1) / 2, (s0 + s1) / 2), colour);

// Maps the stained paint so that its streaks hang from `top` and its red splash sits on the ground.
function weather(g, top) {
  const at = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (at.getX(i) + at.getZ(i)) / 9, Math.min(.999, at.getY(i) / top));
  return g;
}

function paintTexture() {
  return canvasMap(1024, 512, (c, r, w, h) => {
    c.fillStyle = '#eef0ee';
    c.fillRect(0, 0, w, h);
    const streak = (x, y, wide, long, alpha) => {
      c.globalAlpha = alpha;
      c.fillStyle = '#6f736f';
      c.fillRect(x, y, wide, long);
      c.fillRect(x + wide * .25, y + long, wide * .5, long * .5);
    };
    for (let i = 0; i < 230; i++) streak(r() * w, r() * 14, 2 + r() * 9, 14 + r() ** 2 * 150, .04 + r() * .11);
    for (let i = 0; i < 90; i++) streak(r() * w, 30 + r() * 380, 3 + r() * 18, 10 + r() * 60, .03 + r() * .05);
    for (let i = 0; i < 900; i++) {
      c.globalAlpha = .08 + r() * .25;
      c.fillStyle = r() < .7 ? '#a9603c' : '#8a6a4c';
      const rise = r() ** 3 * 46;
      c.fillRect(r() * w, h - rise - 3, 3 + r() * 14, rise + 3);
    }
    c.globalAlpha = 1;
  }, 6201);
}

// The sign on top and the welcome hoarding below it share one sheet.
function signTexture() {
  return canvasMap(2048, 512, (c, r) => {
    const blue = c.createLinearGradient(0, 0, 2048, 0);
    blue.addColorStop(0, '#2458b4');
    blue.addColorStop(.5, '#2f68c4');
    blue.addColorStop(1, '#31429a');
    c.fillStyle = blue;
    c.fillRect(0, 0, 2048, 262);
    c.strokeStyle = '#dfe6f2';
    c.lineWidth = 6;
    c.strokeRect(10, 10, 2028, 242);
    c.fillStyle = '#ffffff';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = 'bold 108px Georgia, "Times New Roman", serif';
    c.fillText('Nalli Arangam', 500, 134, 880);
    c.font = 'bold 96px "Nirmala UI", Latha, "Noto Sans Tamil", sans-serif';
    c.fillText('நல்லி அரங்கம்', 1530, 134, 880);
    c.beginPath();
    c.arc(1015, 131, 42, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#2f68c4';
    c.beginPath();
    c.arc(1015, 131, 22, 0, Math.PI * 2);
    c.fill();

    c.fillStyle = '#21459c';
    c.fillRect(0, 262, 340, 250);
    c.fillStyle = '#e8eaec';
    c.fillRect(10, 272, 320, 230);
    // Faded print and the creases of the stretched sheet, with no legible event.
    c.globalAlpha = .16;
    for (const [x, y, wide, high, colour] of [[34, 286, 270, 14, '#4a5f96'], [110, 326, 120, 62, '#c0504a'], [52, 410, 236, 9, '#56607a'], [62, 444, 214, 20, '#a8485a'], [40, 482, 90, 9, '#56607a']]) {
      c.fillStyle = colour;
      c.fillRect(x, y, wide, high);
    }
    c.fillStyle = '#7d858e';
    for (let x = 74; x < 330; x += 64) c.fillRect(x, 272, 2, 230);
    for (let y = 330; y < 502; y += 58) c.fillRect(10, y, 320, 2);
    c.globalAlpha = 1;
  }, 6203, { repeat: false });
}

// A flat face on the sign sheet; `rows` are pixel rows from the top of the sheet.
function sheet(wide, high, [x0, x1], [y0, y1]) {
  const g = new THREE.PlaneGeometry(wide, high), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (x0 + uv.getX(i) * (x1 - x0)) / 2048, 1 - (y1 - uv.getY(i) * (y1 - y0)) / 512);
  return g;
}

// A dark window on a road-facing (`face` 'e') or north-facing wall, with its grille.
function opening(parts, face, at, a0, a1, y0, y1, bars) {
  const slab = (b0, b1, c0, c1, deep, colour) => (face === 'e' ? block(b0, b1, c0, c1, at - deep, at, colour) : block(at - deep, at, c0, c1, b0, b1, colour));
  parts.glass.push(slab(a0, a1, y0, y1, .03, '#1d252c'));
  for (const [b0, b1, c0, c1] of [[a0, a1, y0, y0 + .06], [a0, a1, y1 - .06, y1], [a0, a0 + .06, y0, y1], [a1 - .06, a1, y0, y1]]) parts.metal.push(slab(b0, b1, c0, c1, .06, STEEL));
  if (!bars) return;
  const panes = Math.max(2, Math.round((a1 - a0) / .5));
  for (let i = 1; i < panes; i++) parts.metal.push(slab(a0 + (a1 - a0) * i / panes - .02, a0 + (a1 - a0) * i / panes + .02, y0, y1, .05, STEEL));
  parts.metal.push(slab(a0, a1, y0 + (y1 - y0) * .68, y0 + (y1 - y0) * .68 + .04, .05, STEEL));
}

// Outdoor unit on the road front, its fan facing the road.
function airUnit(parts, s, y) {
  const front = SHED.w[0] - .42;
  parts.metal.push(block(s - .5, s + .5, y, y + .72, front, SHED.w[0] - .08, '#d3cfc5'));
  for (const side of [-.36, .36]) parts.metal.push(block(s + side - .03, s + side + .03, y - .3, y, front + .06, SHED.w[0], STEEL));
  const fan = (g, colour, out) => painted(g.rotateY(Math.PI / 2).translate(-front + out, y + .36, s - .13), colour);
  parts.glass.push(fan(new THREE.CircleGeometry(.29, 20), '#23272a', .004));
  parts.metal.push(fan(new THREE.TorusGeometry(.29, .025, 4, 24), '#9a9c98', .012), fan(new THREE.CircleGeometry(.07, 10), '#9a9c98', .016));
}

function shed(parts, full) {
  const [s0, s1] = SHED.s, [w0, w1] = SHED.w;
  const wall = (g, top = 9.4) => parts.wall.push(weather(g, top));
  for (const [a, b, high] of PARAPET) {
    wall(block(a, b, 0, high, w0, w0 + .35), high);
    wall(block(a, b, high, high + .14, w0 - .1, w0 + .45, '#d9dbda'), 20);
  }
  wall(block(s0, s0 + .35, 0, 8.6, w0 + .35, w1, CREAM), 8.6);
  wall(block(s1 - .35, s1, 0, 8.6, w0 + .35, w1), 8.6);
  wall(block(s0 + .35, s1 - .35, 0, 8.6, w1 - .35, w1), 8.6);
  wall(block(s0 - .1, s0 + .45, 8.6, 8.74, w0 + .45, w1, '#d9dbda'), 20);
  wall(block(s1 - .45, s1 + .1, 8.6, 8.74, w0 + .45, w1, '#d9dbda'), 20);

  // Broad upright fins on the road front, each capped above the parapet.
  for (const s of FINS) {
    const high = PARAPET.find(([, b]) => s <= b)[2] + .3;
    wall(block(s - .33, s + .33, 0, high, w0 - .36, w0), high);
    wall(block(s - .4, s + .4, high, high + .14, w0 - .43, w0 + .1, '#cfd2d1'), 20);
  }
  FINS.slice(1).forEach((next, i) => {
    const a = FINS[i] + .33, b = next - .33, covered = a > PORCH.s[0] - 1 && b < PORCH.s[1] + 1;
    // High louvre slots sit clear of the porch roof.
    opening(parts, 'e', w0, a + .35, b - .35, 3.95, 4.65, false);
    for (let y = 4.05; y < 4.6; y += full ? .14 : .28) parts.metal.push(block(a + .35, b - .35, y, y + .05, w0 - .09, w0, ALUMINIUM));
    if (covered) return;
    opening(parts, 'e', w0, a + .3, b - .3, 1.05, 2.75, full);
    wall(block(a, b, 3.05, 3.17, w0 - .55, w0, '#c9ccca'), 20);
    wall(block(a + .2, b - .2, .93, 1.05, w0 - .14, w0, '#d4d6d4'), 20);
  });

  // The north front beside the side path: piers, a long sunshade and a grey box at the corner.
  for (const w of [17.8, 23, 28.2, 33.4, 38.6]) wall(block(s0 - .22, s0, 0, 8.6, w - .25, w + .25, '#fbf4ec'), 8.6);
  wall(block(s0 - .6, s0, 3.05, 3.17, w0, w1, '#c9c2bb'), 20);
  for (let w = 18.05; w < 38; w += 5.2) {
    opening(parts, 'n', s0, w + .7, w + 4, 1.05, 2.75, full);
    opening(parts, 'n', s0, w + 1.3, w + 3.4, 4.1, 4.85, full);
  }
  opening(parts, 'n', s0, 15, 16.9, 1.05, 2.75, full);
  wall(block(s0 - .85, s0, 5.5, 7.3, w0 - .36, 17.4, GREY), 7.3);
  wall(block(s0 - .95, s0, 7.3, 7.44, w0 - .46, 17.5, '#c3c6c6'), 20);

  // Rain pipes.
  for (const [s, w] of [[11.95, w0 - .05], [27.1, w0 - .05], [s0 - .06, 21], [s0 - .06, 36]]) parts.metal.push(block(s - .05, s + .05, .2, 8.3, w - .05, w + .05, '#8d9092'));
  for (const s of [12.45, 13.65, 24.15, 34.8]) airUnit(parts, s, .55);
}

// The brown sheet roof behind the parapet, its ridge running back from the road.
function roof(parts, full) {
  const [s0, s1] = [SHED.s[0] + .4, SHED.s[1] - .4], [w0, w1] = [SHED.w[0] + .5, SHED.w[1] - .4];
  const eave = 8.25, rise = 2, half = (s1 - s0) / 2, mid = (s0 + s1) / 2, slope = Math.hypot(half, rise), pitch = Math.atan2(rise, half);
  for (const side of [-1, 1]) {
    const g = full ? corrugated(w1 - w0, slope, .45, .04) : new THREE.PlaneGeometry(w1 - w0, slope);
    g.rotateX(pitch - Math.PI / 2);
    if (side < 0) g.rotateY(Math.PI);
    parts.metal.push(painted(g.translate(-(w0 + w1) / 2, eave + rise / 2, mid + side * half / 2), side < 0 ? '#8d6852' : '#83604b'));
  }
  parts.metal.push(block(mid - .14, mid + .14, eave + rise, eave + rise + .08, w0, w1, '#6f5040'));
  for (const w of [w0, w1]) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-w, eave, s0, -w, eave, s1, -w, eave + rise, mid], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, .5, 1], 2));
    g.setIndex(w === w0 ? [0, 2, 1] : [0, 1, 2]);
    g.computeVertexNormals();
    parts.metal.push(painted(g, '#765543'));
  }
}

function porch(parts, full) {
  const [s0, s1] = PORCH.s, [w0, w1] = PORCH.w, high = PORCH.high, back = 9.5;
  const wall = (g, top = high) => parts.wall.push(weather(g, top));
  // Deep fascia and roof slab on thick square pillars, the glass door set back in shade.
  wall(block(s0, s1, 2.85, high, w0, w1));
  wall(block(s0 - .15, s1 + .15, high, high + .13, w0 - .12, w1, '#d6d8d6'), 20);
  wall(block(s0, s1, 2.78, 2.85, w0 - .06, w0 + .2, '#cfd2d0'), 20);
  for (const s of PILLARS) wall(block(s - .25, s + .25, 0, 2.85, w0, w0 + .55));
  wall(block(s0, s1, 0, 2.85, back, back + .25, '#dfe1de'));
  for (const s of [s0, s1 - .25]) wall(block(s, s + .25, 0, 2.85, back + .25, w1));
  // The stepped white block at the north end.
  wall(block(s0 - .2, s0 + .85, 0, 4.15, w0 - .12, back + .1), 4.15);
  wall(block(s0 - .3, s0 + .95, 4.15, 4.28, w0 - .22, back + .2, '#d6d8d6'), 20);
  wall(block(s0 - .2, s0 + .5, 0, 3.75, back + .1, 10.7), 4.15);
  wall(block(s0, s1, 0, .09, w0, back, '#b7b3aa'), 20);

  opening(parts, 'e', back, 18.25, 20.35, .09, 2.45, false);
  for (const s of [18.25, 19.27, 20.31]) parts.metal.push(block(s, s + .05, .09, 2.45, back - .08, back, ALUMINIUM));
  parts.metal.push(block(18.25, 20.35, 2.45, 2.53, back - .08, back, ALUMINIUM), block(19.05, 19.09, .95, 1.35, back - .12, back - .08, STEEL), block(19.5, 19.54, .95, 1.35, back - .12, back - .08, STEEL));
  opening(parts, 'e', back, 21.7, 22.9, .95, 2.35, full);
  opening(parts, 'e', back, 16.5, 17.1, .95, 2.35, full);
  opening(parts, 'n', s0, 11.4, 13.2, 1.1, 2.6, full);
  // A tube light over the door.
  parts.lit.push(sheet(1.2, .07, [700, 760], [20, 30]).rotateY(Math.PI / 2).translate(-back + .1, 2.68, 19.3));
}

function hoarding(parts) {
  const { s, w, wide, low, high, turn } = HOARDING, face = (g) => g.rotateY(Math.PI / 2 + turn).translate(-w, 0, s);
  const board = sheet(wide, high - low, [0, 340], [262, 512]);
  parts.lit.push(face(board.translate(0, (low + high) / 2, .035)));
  parts.metal.push(painted(face(new THREE.BoxGeometry(wide, high - low, .05).translate(0, (low + high) / 2, 0)), '#3d4a6c'));
  for (const x of [-wide / 2 + .35, wide / 2 - .35]) parts.metal.push(painted(face(new THREE.CylinderGeometry(.04, .045, low + .3, 8).translate(x, (low + .3) / 2, -.03)), '#4a4d52'));
}

// A stack of white plastic chairs, seats facing the road.
function chairs(parts, [s, w], count) {
  for (let k = 0; k < count; k++) {
    const y = k * .1, x = -w - k * .012;
    const piece = (dx, py, dz, sx, sy, sz) => parts.metal.push(painted(new THREE.BoxGeometry(sx, sy, sz).translate(x + dx, y + py, s + dz), '#ecebe4'));
    piece(0, .44, 0, .46, .035, .46);
    for (const dz of [-.2, .2]) {
      piece(.19, .22, dz, .04, .44, .04);
      piece(-.21, .42, dz, .045, .84, .04);
      piece(0, .66, dz * 1.12, .42, .035, .05);
    }
    piece(-.22, .74, 0, .035, .2, .4);
  }
}

// Strap-leaf plants in the bare soil before the front.
function plants(scene, full) {
  const blades = mergeGeometries(Array.from({ length: full ? 13 : 6 }, (_, i) => {
    const long = .38 + .2 * ((i * 5) % 7) / 7, g = new THREE.PlaneGeometry(.045, long, 1, 3).translate(0, long / 2, 0), at = g.attributes.position;
    for (let k = 0; k < at.count; k++) {
      const t = at.getY(k) / long;
      at.setXYZ(k, at.getX(k) * (1 - t * .85), at.getY(k) - t * t * long * .4, at.getZ(k) + t * t * long * .75);
    }
    g.computeVertexNormals();
    return g.rotateY(i * 2.4);
  }));
  const random = rng(6207), spots = [];
  for (const [s0, s1, w0, w1, count] of [[14.2, 17.1, 6.4, 8, 26], [21.6, 24.4, 6.2, 7.8, 30], [11.3, 14, 7.8, 13, 16]]) {
    for (let i = 0; i < (full ? count : count / 3); i++) spots.push([s0 + random() * (s1 - s0), w0 + random() * (w1 - w0)]);
  }
  scatter(scene, 'nalli-plants', blades, new THREE.MeshStandardMaterial({ roughness: .8, side: THREE.DoubleSide }), spots.length, (i) => {
    return { ...rowPoint(...spots[i]), y: .02, scale: .75 + random() * .55, color: ['#4f6b30', '#5f7c38', '#6f8440', '#415a2a'][Math.floor(random() * 4)] };
  });
}

// Bare red soil, the concrete walk to the door and the path along the north wall.
function ground(scene, parts) {
  const patches = [[10.95, 17.4, 4, 14], [17.4, 21.2, 8, 9.5], [21.2, 24.6, 4, 14], [24.6, 36, 13.7, 14]];
  const soil = mergeGeometries(patches.map(([s0, s1, w0, w1]) => {
    const g = new THREE.PlaneGeometry(w1 - w0, s1 - s0).rotateX(-Math.PI / 2).translate(-(w0 + w1) / 2, .03, (s0 + s1) / 2), at = g.attributes.position;
    for (let i = 0; i < at.count; i++) g.attributes.uv.setXY(i, at.getX(i) / GRIT_TILE, at.getZ(i) / GRIT_TILE);
    return g;
  }));
  scene.add(mesh(stand(soil), new THREE.MeshStandardMaterial({ map: gritAndLeaves(), color: new THREE.Color('#d99a6c').multiplyScalar(1.5), roughness: 1, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }), { name: 'nalli-soil', cast: false }));
  for (const [s0, s1, w0, w1] of [[9.7, 10.95, 3.9, 42], [17.4, 21.2, 3.9, 8]]) parts.wall.push(weather(block(s0, s1, 0, .05, w0, w1, '#cbc6ba'), .1));
}

const TREES = [[15.7, 5.6, .9, .7], [23.8, 5.5, .95, 3.9], [8.6, 19, .42, 1.3], [8.5, 27, .46, 4.4], [8.7, 35, .4, 2.6]];
const trunkAt = ([s, w, scale, rot]) => ({ ...rowPoint(s, w), s: scale, rot });

export function buildNalli(scene, tex, q, { obbs, lamps }) {
  const full = q.tier !== 'low', parts = { wall: [], glass: [], metal: [], lit: [] };
  shed(parts, full);
  roof(parts, full);
  porch(parts, full);
  hoarding(parts);
  for (const [i, spot] of CHAIRS.entries()) chairs(parts, spot, full ? 6 - i : 2);
  const [ps, pw] = POLE;
  parts.metal.push(painted(new THREE.CylinderGeometry(.06, .09, 5.6, 8).translate(-pw, 2.8, ps), '#8f9392'), block(ps - .14, ps + .14, 0, .22, pw - .14, pw + .14, GREY), block(ps - .09, ps + .09, 2.2, 2.55, pw - .14, pw - .04, '#b9bcb8'));
  ground(scene, parts);

  // White paint on the foot of the tree by the hoarding.
  const [sleeveS, sleeveW, size] = TREES[0];
  const foot = new THREE.LatheGeometry([[.44, 0], [.36, .2], [.3, .5], [.27, .95]].map(([r, y]) => new THREE.Vector2(r * size, y)), 12).translate(-sleeveW, 0, sleeveS);
  parts.wall.push(weather(painted(foot, WHITE), 2));

  const add = (name, list, material, cast = true) => scene.add(mesh(stand(mergeGeometries(list)), material, { name, cast }));
  add('nalli-walls', parts.wall, new THREE.MeshStandardMaterial({ map: paintTexture(), vertexColors: true, roughness: .92 }));
  add('nalli-glass', parts.glass, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .22, metalness: .45 }), false);
  add('nalli-metal', parts.metal, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .62, metalness: .15, side: THREE.DoubleSide }));
  // The sign faces the road, on the fascia.
  parts.lit.push(sheet(7.05, .92, [0, 2048], [0, 262]).rotateY(Math.PI / 2).translate(-PORCH.w[0] + .14, 3.36, 19.92));
  const signs = signTexture();
  add('nalli-signs', parts.lit, glowAtNight(new THREE.MeshStandardMaterial({ map: signs, emissiveMap: signs, emissive: '#ffffff', roughness: .7 }), .45), false);
  plants(scene, full);

  obbs.push(rowBox(...SHED.s, ...SHED.w), rowBox(PORCH.s[0], PORCH.s[1], 9.5, PORCH.w[1]), rowBox(PORCH.s[0] - .2, PORCH.s[0] + .85, PORCH.w[0] - .12, 9.6));
  for (const s of PILLARS) obbs.push(rowBox(s - .25, s + .25, PORCH.w[0], PORCH.w[0] + .55));
  for (const [s, w] of CHAIRS) obbs.push({ ...rowBox(s - .26, s + .26, w - .28, w + .28), maxY: 1.3 });
  for (const side of [-1, 1]) {
    const reach = side * (HOARDING.wide / 2 - .35), s = HOARDING.s - Math.cos(HOARDING.turn) * reach, w = HOARDING.w + Math.sin(HOARDING.turn) * reach;
    obbs.push(rowBox(s - .08, s + .08, w - .08, w + .08));
  }
  obbs.push(rowBox(ps - .12, ps + .12, pw - .12, pw + .12));
  lamps.push({ ...rowPoint(19.3, 8.7), y: 2.6, kind: 'porch' });
}

export const plantNalli = () => ({
  trees: TREES.map(trunkAt),
  trunks: TREES.map(trunkAt).map(({ x, z, s }) => ({ x, z, r: .34 * s })),
  shrubs: [],
});
