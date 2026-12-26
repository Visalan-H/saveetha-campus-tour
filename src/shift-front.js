import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { box } from './geometry.js';
import { glowAtNight, mesh } from './materials.js';
import { canvasMap } from './roadside-textures.js';
import { rng } from './rng.js';

// The SHIFT door in the west half of the brick block, with the course banner west of it and
// the college direction board east of it. Night photos of December 2026 show them. Sizes and
// places are estimated from those photos. Metres.
export const SHIFT_DOOR = 100.4;
const FASCIA = { wide: 6.7, low: 2.62, side: .85, crown: 1.4, arch: 1.5 };

// A round bar from `a` to `b`.
export function rod(list, a, b, r = .025) {
  const from = new THREE.Vector3(...a), way = new THREE.Vector3(...b).sub(from), g = new THREE.CylinderGeometry(r, r, way.length(), 8);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.clone().normalize()));
  list.push(g.translate(...from.addScaledVector(way, .5).toArray()));
}

// A potted plant, `size` times the big ones at the porch.
export function pot(parts, random, x, y, z, size = 1) {
  parts.pots.push(new THREE.CylinderGeometry(.26 * size, .19 * size, .42 * size, 14).translate(x, y + .21 * size, z));
  for (let k = 0; k < 7; k++) {
    // The small pots along the front need fewer faces.
    const leaf = new THREE.IcosahedronGeometry((.13 + random() * .1) * size, size < 1 ? 0 : 1);
    parts.shrubs.push(leaf.translate(x + (random() - .5) * .3 * size, y + (.55 + random() * .35) * size, z + (random() - .5) * .3 * size));
  }
}

// All the lettering shares one canvas. Each entry is a rectangle of it in pixels.
const SHEET = 1024;
const CUT = { fascia: [0, 0, 1024, 214], banner: [0, 224, 640, 375], board: [0, 608, 600, 377], parking: [660, 224, 200, 130] };

function signSheet() {
  return canvasMap(SHEET, SHEET, (c, random) => {
    const words = (text, x, y, size, color, { max, font = 'Arial', weight = 'bold', align = 'center' } = {}) => {
      c.fillStyle = color;
      c.font = `${weight} ${size}px ${font}`;
      c.textAlign = align;
      c.textBaseline = 'middle';
      c.fillText(text, x, y, max);
    };
    const disc = (x, y, r, color) => {
      c.fillStyle = color;
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
    };
    const fill = (x, y, w, h, color) => {
      c.fillStyle = color;
      c.fillRect(x, y, w, h);
    };

    // The fascia: a plate with its fork and knife at each end, and the name under a chef's hat.
    fill(0, 0, 1024, 214, '#17191c');
    for (const x of [170, 854]) {
      disc(x, 148, 30, '#e8e6df');
      disc(x, 148, 23, '#17191c');
      disc(x, 148, 14, '#e8e6df');
      for (const dx of [-5, 0, 5]) fill(x - 50 + dx, 118, 2.5, 22, '#e8e6df');
      fill(x - 52, 138, 15, 5, '#e8e6df');
      fill(x - 47, 140, 5, 40, '#e8e6df');
      fill(x + 42, 118, 8, 62, '#e8e6df');
    }
    for (const [text, x] of [['SH', 462], ['FT', 578]]) {
      c.lineWidth = 7;
      c.strokeStyle = '#f4f1ea';
      c.font = 'bold 84px Arial';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.strokeText(text, x, 148);
      words(text, x, 148, 84, '#d9603c');
    }
    // A wheat sprig stands for the I.
    fill(517, 92, 6, 92, '#5f9a46');
    for (let k = 0; k < 5; k++) for (const side of [-1, 1]) disc(520 + side * 10, 92 + k * 15, 8, '#74ad52');
    for (const [x, y, r] of [[478, 52, 19], [498, 43, 22], [518, 54, 18]]) disc(x, y, r, '#3f9fd4');
    fill(476, 58, 44, 26, '#3f9fd4');
    fill(400, 194, 224, 6, '#3f9fd4');

    // The course banner. Blocks of colour stand for its pictures and small print.
    const [bx, by] = CUT.banner;
    fill(bx, by, 640, 375, '#f3efe6');
    words('SH', bx + 52, by + 38, 40, '#2f3f66');
    words('I', bx + 92, by + 38, 40, '#5f9a46');
    words('FT', bx + 128, by + 38, 40, '#2f3f66');
    fill(bx + 172, by + 26, 250, 9, '#4a5578');
    fill(bx + 172, by + 46, 180, 9, '#4a5578');
    disc(bx + 590, by + 38, 24, '#35508c');
    words('BAKING', bx + 172, by + 122, 74, '#6b3a1f', { max: 300 });
    words('Course', bx + 205, by + 182, 58, '#8a3b2a', { font: 'Georgia', weight: 'italic bold' });
    fill(bx + 390, by + 74, 225, 66, '#a62d4c');
    for (let k = 0; k < 3; k++) fill(bx + 410, by + 87 + k * 17, 180 - k * 14, 6, '#f1d9de');
    fill(bx + 16, by + 224, 280, 136, '#8b2f55');
    for (let k = 0; k < 6; k++) fill(bx + 32, by + 240 + k * 19, 150 + random() * 90, 6, '#e8cfda');
    // A frosted cake on its plate.
    disc(bx + 468, by + 262, 92, '#e2d3bd');
    fill(bx + 404, by + 222, 128, 74, '#7a4526');
    for (let k = 0; k < 9; k++) disc(bx + 412 + k * 14, by + 222 + random() * 8, 10, k % 3 ? '#f0e2cf' : '#b23b4a');
    fill(bx + 390, by + 320, 230, 34, '#35508c');

    // The direction board to the admission office.
    const [dx, dy] = CUT.board;
    const purple = c.createLinearGradient(dx, dy, dx + 600, dy + 377);
    purple.addColorStop(0, '#3d2a73');
    purple.addColorStop(1, '#7a2a7e');
    c.fillStyle = purple;
    c.fillRect(dx, dy, 600, 377);
    disc(dx + 185, dy + 40, 25, '#dfe6f4');
    disc(dx + 185, dy + 40, 15, '#3d5ca8');
    for (const [k, text] of ['SAVEETHA', 'ENGINEERING', 'COLLEGE'].entries()) words(text, dx + 185, dy + 90 + k * 40, 40, '#f4f2f8', { weight: 'normal', max: 300 });
    words('AUTONOMOUS', dx + 185, dy + 212, 27, '#f4f2f8');
    fill(dx + 78, dy + 231, 214, 32, '#e8b83a');
    words('ANNA UNIVERSITY', dx + 185, dy + 248, 22, '#22183f', { max: 200 });
    fill(dx + 380, dy + 98, 108, 22, '#ffffff');
    c.fillStyle = '#ffffff';
    c.beginPath();
    for (const [x, y] of [[478, 72], [532, 109], [478, 146]]) c.lineTo(dx + x, dy + y);
    c.fill();
    words('Way to', dx + 455, dy + 178, 24, '#f4f2f8', { weight: 'normal' });
    words('ADMISSION OFFICE', dx + 455, dy + 208, 25, '#f4f2f8', { max: 220 });
    words('EXCELLENCE IN PLACEMENTS', dx + 300, dy + 284, 21, '#f4f2f8');
    for (let k = 0; k < 4; k++) fill(dx + 30 + k * 145, dy + 303, 100, 17, '#d9d2ea');
    for (let k = 0; k < 6; k++) {
      fill(dx + 8 + k * 98, dy + 330, 90, 38, '#f4f2ee');
      fill(dx + 18 + k * 98, dy + 342, 40 + random() * 28, 14, ['#35508c', '#b23b4a', '#2f7f6a'][k % 3]);
    }

    const [px, py] = CUT.parking;
    fill(px, py, 200, 130, '#ecebe6');
    words('P NO', px + 100, py + 58, 58, '#22262a');
    fill(px + 40, py + 98, 120, 8, '#a83232');
  }, 5331, { repeat: false });
}

// Points a geometry's UVs, given from 0 to 1, at one rectangle of the sheet.
function onSheet(geometry, [x, y, w, h]) {
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (x + uv.getX(i) * w) / SHEET, 1 - (y + (1 - uv.getY(i)) * h) / SHEET);
  return geometry;
}

// A flat strip with a low arch over its middle.
function fasciaShape() {
  const half = FASCIA.wide / 2, { side, crown, arch } = FASCIA;
  const shape = new THREE.Shape();
  shape.moveTo(-half, 0).lineTo(half, 0).lineTo(half, side).lineTo(arch, side);
  // The control point stands as far over the crown as the crown does over the strip.
  shape.quadraticCurveTo(0, 2 * crown - side, -arch, side);
  return shape.lineTo(-half, side).lineTo(-half, 0);
}

function signs(scene, south) {
  const x = SHIFT_DOOR, out = south + .68;
  const front = new THREE.ShapeGeometry(fasciaShape(), 16), at = front.attributes.position;
  for (let i = 0; i < at.count; i++) front.attributes.uv.setXY(i, at.getX(i) / FASCIA.wide + .5, at.getY(i) / FASCIA.crown);
  const panel = (cut, w, h, px, y, z) => onSheet(new THREE.PlaneGeometry(w, h), CUT[cut]).translate(px, y, z);
  const sheet = [
    onSheet(front, CUT.fascia).translate(x, FASCIA.low, out + .006),
    panel('banner', 3.5, 2.05, 96.9, 1.4, south + .06),
    panel('board', 3.1, 1.95, 111.55, 1.86, south - .08),
    ...[98.45, 103.15].map((px) => panel('parking', .6, .39, px, 1.02, south + 1.62)),
  ];
  const map = signSheet();
  const material = new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: '#ffffff', color: map ? '#ffffff' : '#6d6a73', roughness: .55 });
  scene.add(mesh(mergeGeometries(sheet), glowAtNight(material, .4), { name: 'brick-hostel-shift-signs', cast: false }));
  const body = new THREE.ExtrudeGeometry(fasciaShape(), { depth: .18, bevelEnabled: false, curveSegments: 16 }).translate(x, FASCIA.low, out - .18);
  scene.add(mesh(body, new THREE.MeshStandardMaterial({ color: '#17191c', roughness: .6 }), { name: 'brick-hostel-shift-fascia' }));
}

export function buildShiftFront(scene, parts, obbs, south) {
  const x = SHIFT_DOOR, random = rng(5333);
  const bit = (px, y, out, w, h, d, color) => parts.bits.push({ at: [px, y, south + out], size: [w, h, d], yaw: 0, color });
  const zone = (from, to, back, front, extra) => obbs.push({ x: (from + to) / 2, z: south + (back + front) / 2, hu: (to - from) / 2, hv: (front - back) / 2, ux: 1, uz: 0, ...extra });
  const rise = .15, tread = .3, floor = 4 * rise;
  // The pale stone frame stands out from the dark wall, and the fascia rests over it.
  for (const side of [-1, 1]) box(parts.stone, x + side * 1.15 - .2, x + side * 1.15 + .2, 0, 2.85, south - 2.1, south - .08);
  box(parts.stone, x - .95, x + .95, 2.5, 2.85, south - 2.1, south - .08);
  box(parts.stone, x - .95, x + .95, 0, floor, south - 2.1, south - .1);
  bit(x, (floor + 2.5) / 2, -.34, 1.9, 2.5 - floor, .04, '#171c20');
  for (const dx of [-.93, 0, .93]) bit(x + dx, (floor + 2.5) / 2, -.31, .05, 2.5 - floor, .04, '#8b8f91');
  for (const dx of [-.12, .12]) bit(x + dx, floor + 1.05, -.27, .04, .45, .04, '#d8dadc');
  // Four steps with a black rail on each side.
  for (let k = 0; k < 4; k++) box(parts.granite, x - 1.15, x + 1.15, k * rise, (k + 1) * rise, south - .1, south - .1 + (4 - k) * tread);
  const head = south - .05, foot = south + 1.05;
  for (const px of [x - 1.2, x + 1.2]) {
    for (const [z, y] of [[head, floor], [(head + foot) / 2, floor / 2], [foot, 0]]) rod(parts.iron, [px, y, z], [px, y + .95, z]);
    for (const up of [.55, .95]) rod(parts.iron, [px, floor + up, head], [px, up, foot], .032);
  }
  zone(x - 1.35, x + 1.35, -.1, 1.15);
  // A tube light under the fascia.
  parts.lamps.push(new THREE.BoxGeometry(1.8, .05, .06).translate(x, FASCIA.low - .03, south + .55));
  // An empty black frame leans against the wall east of the door.
  for (const px of [102.1, 104.3]) rod(parts.iron, [px, 0, south - .5], [px, 2.25, south - .5], .03);
  rod(parts.iron, [102.1, 2.25, south - .5], [104.3, 2.25, south - .5], .03);
  // Two small parking boards on posts.
  for (const px of [98.45, 103.15]) {
    rod(parts.iron, [px, 0, south + 1.6], [px, .85, south + 1.6]);
    zone(px - .1, px + .1, 1.5, 1.7);
  }
  // The banner stands on two legs.
  for (const px of [95.3, 98.5]) rod(parts.iron, [px, 0, south + .04], [px, 2.4, south + .04], .03);
  zone(95.15, 98.65, -.05, .12);
  // Rows of small pots along the front, with fuller ones beside the steps.
  for (const px of [92.9, 93.8, 94.8, 95.6, 96.5, 97.4, 103.9, 104.7, 105.4, 106.3]) pot(parts, random, px + (random() - .5) * .2, 0, south + 1.3 + (random() - .5) * .15, .4 + random() * .14);
  for (const px of [98.8, 99.15, 101.65, 102.05]) pot(parts, random, px, 0, south + .9 + random() * .35, .65 + random() * .15);
  zone(92.7, 97.6, 1.15, 1.45, { maxY: .6 });
  // Dark stone planter blocks before the bushes and the board.
  for (const [px, wide, high] of [[108.85, 1.1, .5], [109.95, .5, .42]]) {
    bit(px, high / 2, .75, wide, high, .55, '#2f3133');
    zone(px - wide / 2, px + wide / 2, .47, 1.03);
  }
  // Three low steps with steel rails under the direction board.
  for (let k = 0; k < 3; k++) box(parts.granite, 110.55, 112.35, k * .12, (k + 1) * .12, south - .4, south + .7 - k * .3);
  for (const px of [110.5, 112.4]) {
    rod(parts.steel, [px, 0, south + .65], [px, .9, south + .65]);
    rod(parts.steel, [px, .36, south - .1], [px, 1.2, south - .1]);
    rod(parts.steel, [px, .9, south + .65], [px, 1.2, south - .1], .03);
  }
  zone(110.45, 112.45, -.4, .75);
  // A green bin and a concrete block stand by the east columns.
  bit(135.4, .55, .55, .7, 1.02, .72, '#2f6b45');
  bit(135.4, 1.1, .55, .76, .09, .8, '#25573a');
  zone(135, 135.8, .15, .95);
  bit(131.9, .17, .7, 1.3, .34, .5, '#8e8a82');
  zone(131.25, 132.55, .45, .95);
  signs(scene, south);
}
