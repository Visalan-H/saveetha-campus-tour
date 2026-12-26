import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MeshBuilder, prism, cap, loopBand } from './geometry.js';
import { concreteMaterial, facadeMaterial, glowAtNight, mesh } from './materials.js';
import { canvasMap } from './roadside-textures.js';
import { paneWindows } from './window-depth.js';
import { solarArray } from './ring.js';
import { grained, soft } from './hostel-road.js';
import { boxes } from './south-hostel.js';
import { corrugated, tinted } from './slope-foot.js';
import { HOSPITAL } from './site.js';
import * as T from './textures.js';

// Saveetha Hospital. The plan is in site.js. Seen from above: the fan of wings, round ends,
// white floor rings, blue-grey bands, weathered roofs, solar rows, the red side awning. Seen
// at night in December 2026: the sign over a row of dark windows, the lit porch with light
// lines in its ceiling over a glazed hall, the tea stall and the palm lawn with its yellow and
// black kerbs. Heights, window spacing and daylight colours are estimates.
const F = HOSPITAL.floor;
const WHITE = '#e6e3da', BLUE = '#6c89a6', RAIL = '#4f6883', PARAPET = '#c9c7bf', DARK = '#262c31';
const GLASS = ['#2f383f', '#38424a', '#2a3137', '#414a50'];

const loopOf = (pts) => pts.map((a, i) => ({ a, b: pts[(i + 1) % pts.length], kind: i }));
const ring = (x, z, r, n) => Array.from({ length: n }, (_, i) => [x + Math.cos(i / n * Math.PI * 2) * r, z + Math.sin(i / n * Math.PI * 2) * r]);
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
// The turn that lays a box of length along x on the line from a to b.
const yawOf = (a, b) => Math.atan2(a[1] - b[1], b[0] - a[0]);
const inside = (pts, x, z, inset = 0) => pts.every((a, i) => {
  const b = pts[(i + 1) % pts.length];
  return ((b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0])) / Math.hypot(b[0] - a[0], b[1] - a[1]) > inset;
});

// Every mass and round end as an outline with a roof height. Roofs differ by a few
// centimetres so that overlapping ones do not flicker.
function volumes(segments) {
  return [
    ...HOSPITAL.masses.map((m, i) => ({ ...m, pts: m.pts, h: m.floors * F + i * .015 })),
    ...HOSPITAL.turrets.map((t, i) => ({ ...t, round: true, pts: ring(t.x, t.z, t.r, segments), h: t.floors * F + .55 + i * .015 })),
  ];
}
const roofAt = (list, x, z) => list.reduce((best, v) => (inside(v.pts, x, z) && (!best || v.h > best.h) ? v : best), null);
// Whether a point of a wall is buried in another part of the building.
const buried = (list, self, edge, y, at) => {
  const [x, z] = lerp(edge.a, edge.b, at), len = Math.hypot(edge.b[0] - edge.a[0], edge.b[1] - edge.a[1]);
  const px = x + (edge.b[1] - edge.a[1]) / len * .25, pz = z - (edge.b[0] - edge.a[0]) / len * .25;
  return list.some((v) => v !== self && v.h > y && inside(v.pts, px, pz));
};
const hiddenEdge = (list, self, edge, y) => [.08, .5, .92].every((at) => buried(list, self, edge, y, at));

function shell(list, parts, detail) {
  const { walls, roof, white, blue } = parts;
  for (const v of list) {
    const loop = loopOf(v.pts), floors = v.floors;
    prism(walls, v.pts, 0, v.h, { su: 12, sv: 4 * F, skip: loop.flatMap((e, i) => (hiddenEdge(list, v, e, v.h - .1) ? [i] : [])) });
    cap(roof, v.pts, v.h, { su: 1 });
    // The south face of the first front block is the hall wall behind the porch.
    const porch = (i, y) => v.name === 's1' && i === 3 && y < HOSPITAL.bay.soffit + .5;
    const skip = (y) => (i) => porch(i, y) || hiddenEdge(list, v, loop[i], y);
    for (let k = 0; k <= floors; k++) {
      const y = k * F, out = v.round ? .6 : .42;
      // A white floor ring that stands out all round, then a painted band under the windows.
      if (k) loopBand(white, loop, y - .2, y + .14, 0, k === floors ? .36 : out, { inner: false, skip: skip(y) });
      if (k === floors) break;
      loopBand(blue, loop, k ? y + .14 : .02, y + .92, 0, v.round ? .05 : .03, { inner: false, top: false, bottom: false, skip: skip(y + .5) });
      if (v.round && k) {
        loopBand(parts.rail, loop, y + .14, y + 1.04, .02, .46, { inner: false, bottom: false, top: false, skip: skip(y + .5) });
        if (detail) loopBand(white, loop, y + 1.04, y + 1.12, 0, .5, { inner: false, skip: skip(y + 1) });
      }
    }
    loopBand(parts.parapet, loop, v.h, v.h + .85, .28, .02, { bottom: false, skip: (i) => hiddenEdge(list, v, loop[i], v.h + .3) });
    // Short posts along the parapets, seen as a dotted edge from the drone.
    if (!detail || v.round) continue;
    for (const e of loop) {
      const n = Math.floor(Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]) / 4.2);
      for (let k = 1; k < n; k++) {
        if (buried(list, v, e, v.h + .3, k / n)) continue;
        const [x, z] = lerp(e.a, e.b, k / n);
        parts.bits.push({ at: [x, v.h + .75, z], size: [.45, 1.3, .45], yaw: yawOf(e.a, e.b), color: '#bab7ad' });
      }
    }
  }
}

// The upper floors that carry the sign over the porch. The face is concave.
function signBay(parts, detail) {
  const { back, front, soffit, top } = HOSPITAL.bay, [l, c, r] = front, n = detail ? 9 : 5;
  const bend = [2 * c[0] - (l[0] + r[0]) / 2, 2 * c[1] - (l[1] + r[1]) / 2];
  const face = (t) => lerp(lerp(l, bend, t), lerp(bend, r, t), t);
  const hall = (t) => lerp(back[0], back[1], t);
  const bit = (at, y, size, yaw, color) => parts.bits.push({ at: [at[0], y, at[1]], size, yaw, color });
  for (let i = 0; i < n; i++) {
    const a = face(i / n), b = face((i + 1) / n), quad = [hall(i / n), hall((i + 1) / n), b, a];
    prism(parts.parapet, quad, soffit, top, { skip: [0, ...(i < n - 1 ? [1] : []), ...(i ? [3] : [])] });
    cap(parts.roof, quad, top, { su: 1 });
    cap(parts.white, quad, soffit, { down: true });
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]), yaw = yawOf(a, b), mid = lerp(a, b, .5);
    // Outwards from this piece of the face.
    const out = (d) => [mid[0] + Math.sin(yaw) * d, mid[1] + Math.cos(yaw) * d];
    for (const [y, high, color, proud] of [[soffit + .18, .36, WHITE, .2], [8.35, .9, '#9aa0a3', .04], [9.55, .22, WHITE, .14], [12.85, .3, WHITE, .14], [14, .9, '#9aa0a3', .04], [15.2, .26, WHITE, .2], [top, .3, WHITE, .3], [top + .55, .8, PARAPET, .02]]) {
      bit(out(proud / 2), y, [len + .06, high, proud], yaw, color);
    }
    if (i && i < n - 1) {
      parts.panes.push({ at: [out(.06)[0], 11.2, out(.06)[1]], size: [len - .45, 2.5, .04], yaw, color: DARK });
      for (const side of [-.5, .5]) bit(lerp(a, b, .5 + side * (len - .45) / len).map((v, k) => v + [Math.sin(yaw), Math.cos(yaw)][k] * .12), 11.2, [.09, 2.62, .1], yaw, '#c4c5c1');
    }
    // Light lines in the porch ceiling.
    for (const depth of [.22, .52, .82]) {
      const p = lerp(hall((i + .5) / n), mid, depth), span = Math.hypot(...lerp(hall((i + 1) / n), b, depth).map((v, k) => v - lerp(hall(i / n), a, depth)[k]));
      parts.glow.push(new THREE.BoxGeometry(span * .96, .05, .2).rotateY(yaw).translate(p[0], soffit - .04, p[1]));
    }
  }
  // The glazed hall: white piers, tall glass, tan blinds in the upper row.
  const yaw = yawOf(back[0], back[1]), width = Math.hypot(back[1][0] - back[0][0], back[1][1] - back[0][1]), bays = 9, w = width / bays;
  const at = (t, d) => [hall(t)[0] + Math.sin(yaw) * d, hall(t)[1] + Math.cos(yaw) * d];
  bit(at(.5, .03), soffit / 2, [width, soffit, .06], yaw, '#d8d4c6');
  for (let i = 0; i <= bays; i++) bit(at(i / bays, .2), soffit / 2, [.45, soffit, .4], yaw, WHITE);
  for (let i = 0; i < bays; i++) {
    const [x, z] = at((i + .5) / bays, .1);
    for (const [y, high] of [[1.6, 3], [5.1, 2.6]]) {
      parts.panes.push({ at: [x, y, z], size: [w - .7, high, .04], yaw, color: GLASS[i % GLASS.length] });
      bit(at((i + .5) / bays, .15), y, [.07, high, .05], yaw, '#e4e2da');
    }
    bit(at((i + .5) / bays, .16), 5.8 - (i % 3) * .12, [w - .75, 1.15 + (i % 3) * .24, .05], yaw, '#a9835a');
  }
  bit(at(.5, .3), 3.35, [width, .3, .6], yaw, WHITE);
}

// Red letters on a grey parapet, bent along the concave face.
function sign(scene) {
  const draw = (ground, grime) => (c, r, w, h) => {
    c.fillStyle = ground;
    c.fillRect(0, 0, w, h);
    for (let i = 0; grime && i < 70; i++) soft(c, r() * w, r() * h, 8 + r() * 60, 4 + r() * 24, '96,92,84', .05 + r() * .08);
    c.fillStyle = '#c4202a';
    c.font = '700 118px Arial, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('SAVEETHA HOSPITALS', w / 2, h / 2 + 4, w - 70);
  };
  const map = canvasMap(1536, 192, draw('#cfcdc6', true), 733, { repeat: false }), lit = canvasMap(1536, 192, draw('#000000', false), 733, { repeat: false });
  const [l, c, r] = HOSPITAL.bay.front, bend = [2 * c[0] - (l[0] + r[0]) / 2, 2 * c[1] - (l[1] + r[1]) / 2];
  const face = (t) => lerp(lerp(l, bend, t), lerp(bend, r, t), t);
  const board = new MeshBuilder(), n = 10, from = .08, to = .92;
  for (let i = 0; i < n; i++) {
    const a = face(from + (to - from) * i / n), b = face(from + (to - from) * (i + 1) / n), yaw = yawOf(a, b);
    const nrm = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    const p = (q, y) => new THREE.Vector3(q[0] + nrm.x * .42, y, q[1] + nrm.z * .42);
    board.quad([p(a, 15.9), p(b, 15.9), p(b, 19.3), p(a, 19.3)], nrm, [[i / n, 0], [(i + 1) / n, 0], [(i + 1) / n, 1], [i / n, 1]]);
  }
  const material = new THREE.MeshStandardMaterial({ map, emissive: '#ffffff', emissiveMap: lit, roughness: .7 });
  scene.add(mesh(board.build(), glowAtNight(material, 2.2, .08), { name: 'hospital-sign' }));
}

// The tea stall under a sloping sheet awning at the foot of the right tower, and the red
// sheet awning along the north-east side.
function awnings(scene, parts, detail) {
  const bit = (x, y, z, w, h, d, color, yaw = 0) => parts.bits.push({ at: [x, y, z], size: [w, h, d], yaw, color });
  const sheets = [];
  const sheet = (long, deep, tilt, yaw, x, y, z, color) => {
    const tone = new THREE.Color(color), rust = new THREE.Color('#6d4a36');
    sheets.push(tinted(corrugated(long, deep, .3, .05), (u, v) => tone.clone().lerp(rust, Math.max(0, Math.sin(u * 1.7) * Math.sin(u * .53 + v)) * .35))
      .rotateX(-Math.PI / 2 + tilt).rotateY(yaw).translate(x, y, z));
  };
  sheet(10, 4.4, .2, 0, -78, 3.4, 289.4, '#8d7354');
  for (const x of [-82.6, -78, -73.4]) bit(x, 1.5, 291.4, .08, 3, .08, '#7b7e7a');
  bit(-77.6, .55, 290.3, 6.4, 1.1, .7, '#3f7d4a');
  bit(-77.6, 1.14, 290.3, 6.6, .08, .85, '#b9bcb6');
  bit(-77.4, 1.6, 288.1, 6.6, 3.2, .2, '#d9d3bf');
  if (detail) for (let i = 0; i < 42; i++) bit(-80.3 + (i % 14) * .43, 1.5 + Math.floor(i / 14) * .48, 288.3, .3, .34, .2, ['#d8a62f', '#b8412f', '#e2dccb', '#3d6f9e'][(i * 7) % 4]);
  bit(-79.6, 1.45, 290.3, .8, .55, .55, '#c9ccce');
  bit(-82.8, .5, 291.6, .6, 1, .6, '#2f7a58');
  bit(-72.9, .55, 291.3, .7, 1.1, .7, '#35424a');

  const [a, b, , d] = HOSPITAL.awning, yaw = yawOf(a, b), long = Math.hypot(b[0] - a[0], b[1] - a[1]), deep = Math.hypot(d[0] - a[0], d[1] - a[1]);
  const mid = lerp(a, b, .5), [mx, mz] = lerp(mid, [mid[0] + d[0] - a[0], mid[1] + d[1] - a[1]], .5);
  sheet(long, deep, -.17, yaw, mx, 4.2, mz, '#9b352c');
  const posts = [];
  for (let i = 0; i <= 8; i++) {
    const [x, z] = lerp(a, b, i / 8);
    bit(x, 1.9, z, .14, 3.8, .14, '#77787a');
    bit(x, 3.72, z, long / 8, .12, .1, '#6f2521', yaw);
    posts.push(ring(x, z, .14, 4));
  }
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .62, metalness: .3, side: THREE.DoubleSide });
  scene.add(mesh(mergeGeometries(sheets), material, { name: 'hospital-awnings' }));
  return posts;
}

// The drive round the north side, the porch apron, the drive round the lawn with its
// yellow and black kerbs, and a low green fence round the grass.
function grounds(scene, tex, parts, detail) {
  const paving = new MeshBuilder(), up = new THREE.Vector3(0, 1, 0);
  const flat = (builder, pts, y, su) => {
    const v = pts.map(([x, z]) => new THREE.Vector3(x, y, z));
    builder.quad(v, up, v.map((p) => [p.x / su, p.z / su]));
  };
  const kerb = (a, b, i) => parts.bits.push({ at: [(a[0] + b[0]) / 2, .1, (a[1] + b[1]) / 2], size: [Math.hypot(b[0] - a[0], b[1] - a[1]) - .03, .2, .26], yaw: yawOf(a, b), color: i % 2 ? '#e6b32c' : '#202122' });
  const drive = HOSPITAL.drive;
  for (let k = 0; k + 1 < drive.length; k++) {
    const a = drive[k], b = drive[k + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / len * 3.5, nz = (b[0] - a[0]) / len * 3.5;
    flat(paving, [[a[0] + nx, a[1] + nz], [b[0] + nx, b[1] + nz], [b[0] - nx, b[1] - nz], [a[0] - nx, a[1] - nz]], .045, 6);
    const round = ring(a[0], a[1], 3.5, 12);
    for (let i = 0; i < 12; i += 2) flat(paving, [a, round[i], round[i + 1], round[(i + 2) % 12]], .043, 6);
    for (const side of [-1, 1]) for (let s = .5, i = 0; s + 1 < len; s += 1, i++) {
      const at = (d) => [a[0] + (b[0] - a[0]) * d / len + nx * side * 1.04, a[1] + (b[1] - a[1]) * d / len + nz * side * 1.04];
      // Open where the model road comes in from the north.
      if (Math.abs(at(s)[0] + 102) > 5.5 || at(s)[1] > 177) kerb(at(s), at(s + 1), i);
    }
  }
  const l = HOSPITAL.lawn, turn = 56;
  const oval = (i, extra) => [l.x + Math.cos(i / turn * Math.PI * 2) * (l.rx + extra), l.z + Math.sin(i / turn * Math.PI * 2) * (l.rz + extra)];
  for (let i = 0; i < turn; i++) {
    flat(paving, [oval(i, 0), oval(i + 1, 0), oval(i + 1, l.drive), oval(i, l.drive)], .05, 6);
    kerb(oval(i, 0), oval(i + 1, 0), i);
    const [x, z] = oval(i, l.drive);
    // The outer kerb stops where the porch apron meets the drive.
    if (!(z < l.z - l.rz && x > -112 && x < -79)) kerb(oval(i, l.drive), oval(i + 1, l.drive), i);
  }
  flat(paving, [[-112.5, 270], [-79, 275], [-79, 292], [-112.5, 292]], .048, 6);
  // And the ground in front of the tea stall.
  flat(paving, [[-79, 286], [-72, 286], [-72, 293], [-79, 293]], .047, 6);
  const lawn = new MeshBuilder();
  for (let i = 0; i < turn; i += 2) flat(lawn, [[l.x, l.z], oval(i, -.1), oval(i + 1, -.1), oval(i + 2, -.1)], .09, 5);
  const posts = detail ? 56 : 28;
  for (let i = 0; i < posts; i++) {
    const a = oval(i * turn / posts, -.8), b = oval((i + 1) * turn / posts, -.8), yaw = yawOf(a, b), len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    parts.bits.push({ at: [a[0], .55, a[1]], size: [.07, 1, .07], yaw, color: '#3e6b4c' });
    for (const y of detail ? [.6, 1] : [1]) parts.bits.push({ at: [(a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2], size: [len, .045, .045], yaw, color: '#3e6b4c' });
  }
  scene.add(mesh(paving.build(), concreteMaterial(tex, '#8d8981'), { name: 'hospital-drive', cast: false }));
  scene.add(mesh(lawn.build(), new THREE.MeshStandardMaterial({ map: tex.grass, color: '#c6f7c6', roughness: .97 }), { name: 'hospital-lawn', cast: false }));
}

// Plant rooms, pale blue boxes, the skylight deck and the solar rows.
function roofs(scene, list, parts, q) {
  const detail = q.tier !== 'low';
  const bit = (x, y, z, w, h, d, color, yaw = 0) => parts.bits.push({ at: [x, y, z], size: [w, h, d], yaw, color });
  for (const [x, z, w, d, h, color] of [[-161, 248, 5, 3.4, 1.6, '#9fc4d2'], [-125.8, 226.6, 5.5, 3.6, 1.5, '#9fc4d2'], [-50.9, 237.5, 5, 3.6, 1.5, '#9fc4d2'], [-29, 259, 5, 3, 1.4, '#9fc4d2'],
    [-120, 245, 8, 7, 3, '#b8b3a8'], [-62, 253.8, 8, 7, 3, '#b8b3a8'], [-89, 236.5, 16, 4, 2.2, '#a7a298']]) {
    const y = roofAt(list, x, z)?.h;
    if (y) bit(x, y + h / 2, z, w, h, d, color, -.15);
  }
  const deck = list.find((v) => v.name === 'lights');
  for (let i = 0; i < (detail ? 75 : 0); i++) {
    const x = -103.5 + (i % 15) * 2.25 + (Math.floor(i / 15) % 2) * .5, z = 229 + Math.floor(i / 15) * 2.4 + (x + 103.5) * .15;
    if (inside(deck.pts, x, z, .9) && (i * 7) % 11 > 2) bit(x, deck.h + .1, z, 1, .2, 1, '#eef0ee', -.15);
  }
  const panels = [];
  for (const v of list.filter((v) => /^s\d/.test(v.name))) {
    const turn = (v.name === 's3' || v.name === 's6' ? -22 : -12) * Math.PI / 180, ux = Math.cos(turn), uz = Math.sin(turn);
    const [cx, cz] = v.pts.reduce((s, p) => [s[0] + p[0] / v.pts.length, s[1] + p[1] / v.pts.length], [0, 0]);
    for (let row = -8; row <= 8; row++) for (let k = -20; k <= 20; k++) for (const half of detail ? [-.62, .62] : [0]) {
      if (!detail && k % 3) continue;
      const along = k * 1.96, across = row * 5.6 + half, x = cx + ux * along - uz * across, z = cz + uz * along + ux * across;
      if (!inside(v.pts, x, z, detail ? 1.5 : 3) || roofAt(list, x, z) !== v) continue;
      if (detail) panels.push({ x, y: v.h + .5, z, yaw: -turn });
      else bit(x, v.h + .4, z, 5.7, .12, 2.3, '#46516a', -turn);
    }
  }
  if (panels.length) scene.add(solarArray(panels));
}

function roofMaterial(tex) {
  const map = canvasMap(1024, 1024, (c, r, w, h) => {
    c.fillStyle = '#a7a297';
    c.fillRect(0, 0, w, h);
    // Damp patches, pale repairs and dust, as on the slabs seen from the drone.
    for (let i = 0; i < 260; i++) soft(c, r() * w, r() * h, 10 + r() * 90, 8 + r() * 60, ['66,62,56', '58,56,52', '204,192,178', '150,118,102'][i % 4], .12 + r() * .3);
    for (let i = 0; i < 5000; i++) {
      c.fillStyle = `rgba(${r() < .5 ? '50,46,40' : '222,218,208'},${.15 + r() * .35})`;
      c.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 3);
    }
  }, 4127);
  map?.repeat.set(1 / 34, 1 / 34);
  return grained(new THREE.MeshStandardMaterial({ map, color: map ? '#ffffff' : '#a7a297', roughness: .94 }), tex, [3, 3]);
}

export function buildHospital(scene, tex, q, polygons) {
  const detail = q.tier !== 'low', list = volumes(detail ? 24 : 12);
  const parts = { walls: new MeshBuilder(), roof: new MeshBuilder(), white: new MeshBuilder(), blue: new MeshBuilder(), rail: new MeshBuilder(), parapet: new MeshBuilder(), bits: [], panes: [], glow: [] };
  shell(list, parts, detail);
  signBay(parts, detail);
  sign(scene);
  const posts = awnings(scene, parts, detail);
  grounds(scene, tex, parts, detail);
  roofs(scene, list, parts, q);

  // The window wall is drawn on a canvas, which the node tests do not have.
  const front = typeof document === 'undefined' ? new THREE.MeshStandardMaterial()
    : facadeMaterial(T.facade({ seed: 88, wall: [229, 227, 219], cols: 4, win: [.12, .88, .27, .74], blinds: .15, mullions: 2 }));
  scene.add(mesh(parts.walls.build(), front, { name: 'hospital-walls' }));
  scene.add(mesh(parts.roof.build(), roofMaterial(tex), { name: 'hospital-roofs', cast: false }));
  const trim = concreteMaterial(tex, '#ffffff', { paint: true });
  trim.vertexColors = true;
  const painted = [[parts.white, WHITE], [parts.blue, BLUE], [parts.rail, RAIL], [parts.parapet, PARAPET]]
    .map(([builder, color]) => tinted(builder.build(), () => color));
  scene.add(mesh(mergeGeometries(painted), trim, { name: 'hospital-trim' }));
  scene.add(boxes(parts.bits, new THREE.MeshStandardMaterial({ roughness: .86 }), 'hospital-details'));
  const glass = new THREE.MeshStandardMaterial({ roughness: .3 });
  paneWindows(glass);
  scene.add(boxes(parts.panes, glass, 'hospital-glazing'));
  const lamp = glowAtNight(new THREE.MeshStandardMaterial({ color: '#efeadb', emissive: '#ffe9bd', roughness: .5 }), 5, .5);
  scene.add(mesh(mergeGeometries(parts.glow), lamp, { name: 'hospital-porch-lights', cast: false }));

  for (const v of list) polygons.push({ points: v.round ? ring(v.x, v.z, v.r + .1, 8) : v.pts });
  for (const points of posts) polygons.push({ points });
}
