import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MeshBuilder, cap } from './geometry.js';
import * as T from './textures.js';
import { facadeMaterial, concreteMaterial, glowAtNight, mesh } from './materials.js';
import { rng } from './rng.js';
import { AHS, MEDICAL, inMedical, inOutline } from './site.js';
import { atTowerDoor } from './ahs.js';

// Saveetha Medical College after the March 2026 satellite view, two 2025 drone films and one
// night photo of December 2026 from across the front road. Footprint and roof layout are
// seen. Six floors, colours in daylight and every size on the ground are estimates.
const FLOOR = 3.4;
const WING_H = 6 * FLOOR;
const HALL_H = 17.5;
const ANNEX_H = 7;
const BLUE = '#6f93b8', TRIM = '#e6e6e0', CREAM = '#e3d6b4', ROOF = '#8f8a80', DARK = '#262b2e';

// Painted solid parts of one building share a mesh. Each colour is collected apart and
// written to the vertices.
export function painted() {
  const tones = new Map();
  const tone = (color) => tones.get(color) ?? tones.set(color, new MeshBuilder()).get(color);
  // Side walls and top of a convex four-cornered block.
  const prism = (color, corners, y0, y1, under = false) => {
    const b = tone(color);
    const cx = corners.reduce((s, c) => s + c[0] / corners.length, 0), cz = corners.reduce((s, c) => s + c[1] / corners.length, 0);
    corners.forEach((p, i) => {
      const q = corners[(i + 1) % corners.length];
      const n = new THREE.Vector3(q[1] - p[1], 0, p[0] - q[0]).normalize();
      if (n.x * ((p[0] + q[0]) / 2 - cx) + n.z * ((p[1] + q[1]) / 2 - cz) < 0) n.negate();
      wall(b, p, q, y0, y1, n);
    });
    cap(b, corners, y1);
    if (under) cap(b, corners, y0, { down: true });
  };
  return {
    tone,
    prism,
    build() {
      return mergeGeometries([...tones].filter(([, b]) => !b.empty).map(([color, b]) => {
        const g = b.build(), c = new THREE.Color(color), values = new Float32Array(g.attributes.position.count * 3);
        for (let i = 0; i < values.length; i += 3) c.toArray(values, i);
        return g.setAttribute('color', new THREE.BufferAttribute(values, 3));
      }));
    },
    material(tex) {
      const m = concreteMaterial(tex, '#ffffff', { paint: true });
      m.vertexColors = true;
      return m;
    },
    // Lit from inside after dark, as both entrances are in the night photos.
    glass: () => glowAtNight(new THREE.MeshStandardMaterial({ color: '#3a4a50', emissive: '#ffe6b8', roughness: .14, metalness: .5 }), .7),
  };
}

function wall(b, p, q, y0, y1, n, su = 3, sv = 3, run = 0) {
  const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
  b.quad(
    [new THREE.Vector3(p[0], y0, p[1]), new THREE.Vector3(q[0], y0, q[1]), new THREE.Vector3(q[0], y1, q[1]), new THREE.Vector3(p[0], y1, p[1])],
    n,
    [[run / su, y0 / sv], [(run + len) / su, y0 / sv], [(run + len) / su, y1 / sv], [run / su, y1 / sv]],
  );
}

// Each edge of an outline with the unit normal that points out of it.
export function edges(pts) {
  return pts.map((p, i) => {
    const q = pts[(i + 1) % pts.length], len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    let nx = (q[1] - p[1]) / len, nz = -(q[0] - p[0]) / len;
    if (inOutline((p[0] + q[0]) / 2 + nx * .05, (p[1] + q[1]) / 2 + nz * .05, pts)) { nx = -nx; nz = -nz; }
    return { p, q, len, nx, nz };
  });
}

// A board of lettering or colour blocks for each entry, all drawn on one canvas.
export function signs(name, list) {
  const W = 1024, ROW = 160;
  const canvas = T.makeCanvas(W, ROW * list.length), c = canvas.getContext('2d');
  const boards = list.map((s, i) => {
    const y = i * ROW, w = Math.min(W, Math.round(ROW * s.w / s.h));
    c.fillStyle = s.ground;
    c.fillRect(0, y, w, ROW);
    (s.blocks ?? []).forEach((color, k) => {
      c.fillStyle = color;
      c.fillRect(w * (.08 + k * .3), y + ROW * .45, w * .24, ROW * .42);
    });
    if (s.text) {
      c.fillStyle = s.ink;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      const high = s.sub || s.blocks ? ROW * .28 : ROW * .56;
      c.font = `700 ${Math.min(high, w * 1.5 / s.text.length)}px Arial, sans-serif`;
      c.fillText(s.text, w / 2, y + (s.sub || s.blocks ? ROW * .24 : ROW * .53));
      if (s.sub) {
        c.font = `600 ${Math.min(ROW * .16, w * 1.6 / s.sub.length)}px Arial, sans-serif`;
        c.fillText(s.sub, w / 2, y + ROW * .55);
      }
    }
    const g = new THREE.PlaneGeometry(s.w, s.h).translate(0, s.h / 2, 0);
    const uv = g.attributes.uv, top = 1 - y / canvas.height;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * w / W, top - (1 - uv.getY(k)) * ROW / canvas.height);
    return g.rotateX(s.lean ?? 0).rotateY(s.yaw).translate(s.at[0], s.y, s.at[1]);
  });
  const map = T.canvasTexture(canvas);
  const mat = glowAtNight(new THREE.MeshStandardMaterial({ map, emissive: '#ffffff', emissiveMap: map, roughness: .6, side: THREE.DoubleSide }), .35);
  return mesh(mergeGeometries(boards), mat, { name, cast: false });
}

export function buildMedicalCollege(tex, q) {
  const group = new THREE.Group();
  group.name = 'medical-college';
  const paint = painted(), obbs = [], circles = [], glass = [], paving = new MeshBuilder();
  const wing = new MeshBuilder(), front = new MeshBuilder();
  const random = rng(8858), low = q.tier === 'low';
  const { core, door } = MEDICAL;

  const block = (color, x0, x1, z0, z1, y0, y1) => paint.prism(color, [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], y0, y1);
  // A strip standing proud of one edge: floor bands, parapets and canopies.
  const strip = (color, { p, q: r, nx, nz }, y0, y1, deep) =>
    paint.prism(color, [p, r, [r[0] + nx * deep, r[1] + nz * deep], [p[0] + nx * deep, p[1] + nz * deep]], y0, y1, deep >= .3);
  const solid = ({ p, q: r, len }) => obbs.push({ x: (p[0] + r[0]) / 2, z: (p[1] + r[1]) / 2, hu: len / 2, hv: .25, ux: (r[0] - p[0]) / len, uz: (r[1] - p[1]) / len });

  // Walls with a window bay every 3 m, a blue band at each floor and a pale parapet.
  const shell = (pts, h, { into = wing, band = BLUE, inward = false, from = 0 } = {}) => {
    let run = 0;
    for (let e of edges(pts)) {
      if (inward) e = { ...e, nx: -e.nx, nz: -e.nz };
      wall(into, e.p, e.q, from, h, new THREE.Vector3(e.nx, 0, e.nz), 12, 4 * FLOOR, run);
      run += e.len;
      for (let y = Math.max(FLOOR, from); y < h - 1; y += FLOOR) strip(band, e, y - .22, y + .1, .22);
      strip(TRIM, e, h - .2, h + 1, .3);
      if (!inward) solid(e);
    }
  };

  for (const pts of MEDICAL.wings) shell(pts, WING_H);
  for (const pts of MEDICAL.wells) shell(pts, WING_H, { band: CREAM, inward: true });
  shell(MEDICAL.annex, ANNEX_H);
  shell(MEDICAL.hall, HALL_H);

  // Flat roofs, with the triangles left open.
  for (const [i, pts] of MEDICAL.wings.entries()) {
    const shape = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)));
    shape.holes.push(new THREE.Path(MEDICAL.wells[i].map(([x, z]) => new THREE.Vector2(x, -z))));
    flat(paint.tone(ROOF), shape, WING_H + .02);
    flat(paint.tone('#a69c86'), new THREE.Shape(MEDICAL.wells[i].map(([x, z]) => new THREE.Vector2(x, -z))), .08);
  }
  flat(paint.tone(ROOF), new THREE.Shape(MEDICAL.annex.map(([x, z]) => new THREE.Vector2(x, -z))), ANNEX_H);

  // The hall's vaulted roof in pale blue sheet, highest along its middle.
  const hall = MEDICAL.hall, apex = hall[0], rim = hall.slice(1);
  const along = [];
  for (let i = 0; i + 1 < rim.length; i++) for (let k = 0; k < 2; k++) along.push([0, 1].map((j) => rim[i][j] + (rim[i + 1][j] - rim[i][j]) * k / 2));
  along.push(rim.at(-1));
  const crown = (i, out) => HALL_H + 1 + 3.2 * Math.sin(Math.PI * i / (along.length - 1)) * (.35 + .65 * out);
  const on = (i, out) => new THREE.Vector3(apex[0] + (along[i][0] - apex[0]) * out, crown(i, out), apex[1] + (along[i][1] - apex[1]) * out);
  for (let i = 0; i + 1 < along.length; i++) {
    const tone = paint.tone(i % 2 ? '#a9c3d6' : '#9fbacf');
    for (let k = 0; k < 4; k++) {
      const pts = [on(i, k / 4), on(i, (k + 1) / 4), on(i + 1, (k + 1) / 4), on(i + 1, k / 4)];
      tone.quad(pts, new THREE.Vector3(0, 1, 0), pts.map((v) => [v.x / 3, v.z / 3]));
    }
    // Closes the gap between the eaves and the curve at the east end.
    const a = on(i, 1), b = on(i + 1, 1), n = new THREE.Vector3(b.z - a.z, 0, a.x - b.x).normalize();
    if (n.x < 0) n.negate();
    paint.tone(TRIM).quad([new THREE.Vector3(a.x, HALL_H + 1, a.z), new THREE.Vector3(b.x, HALL_H + 1, b.z), b, a], n, [[0, 0], [1, 0], [1, 1], [0, 1]]);
  }
  for (const [i, k] of [[0, rim.length], [along.length - 1, 1]]) {
    const end = i ? along[i] : along[0], e = end[1] - apex[1];
    const n = new THREE.Vector3(e, 0, apex[0] - end[0]).normalize();
    if (n.z * (k > 1 ? -1 : 1) < 0) n.negate();
    paint.tone(TRIM).quad([new THREE.Vector3(apex[0], HALL_H + 1, apex[1]), new THREE.Vector3(end[0], HALL_H + 1, end[1]), on(i, 1), on(i, 0)], n, [[0, 0], [1, 0], [1, 1], [0, 1]]);
  }

  // The round core: an open drum one floor above the wings, ringed inside and out.
  const round = (r, n = low ? 20 : 32) => Array.from({ length: n }, (_, i) => [core.x + r * Math.cos(i / n * Math.PI * 2), core.z + r * Math.sin(i / n * Math.PI * 2)]);
  for (const [r, inward] of [[core.r, false], [core.well, true]]) {
    let run = 0;
    for (let e of edges(round(r))) {
      if (inward) e = { ...e, nx: -e.nx, nz: -e.nz };
      wall(front, e.p, e.q, 0, core.h, new THREE.Vector3(e.nx, 0, e.nz), 12, 4 * FLOOR, run);
      run += e.len;
      for (let y = FLOOR; y < core.h; y += FLOOR) strip(CREAM, e, y - .2, y + .12, .35);
    }
  }
  circles.push({ x: core.x, z: core.z, r: core.r });
  const rimOut = round(core.r + .35), rimIn = round(core.well - .35);
  rimOut.forEach((p, i) => {
    const j = (i + 1) % rimOut.length;
    cap(paint.tone(TRIM), [p, rimOut[j], rimIn[j], rimIn[i]], core.h + .15);
  });

  // The curved west front: open at the ground, ringed floors above with deep sills.
  const arc = MEDICAL.front.arc(MEDICAL.front.r), inner = MEDICAL.front.arc(MEDICAL.front.r - 2.6);
  const bend = edges(MEDICAL.front.outline);
  let run = 0;
  for (const [i, e] of bend.entries()) {
    const curved = i < arc.length - 1, ends = i === arc.length - 1 || i === bend.length - 1;
    if (!curved && !ends) continue;
    wall(front, e.p, e.q, FLOOR + .5, WING_H, new THREE.Vector3(e.nx, 0, e.nz), 12, 4 * FLOOR, run);
    run += e.len;
    for (let y = FLOOR; y < WING_H - 1; y += FLOOR) {
      strip(CREAM, e, y - .1, y + .5, curved ? .75 : .2);
      if (curved) strip('#9c7457', e, y + .5, y + .66, .8);
    }
    strip(CREAM, e, WING_H - .25, WING_H + 1.1, .5);
  }
  const ground = edges([...inner, ...MEDICAL.front.arc(11).reverse()]);
  for (const [i, e] of ground.entries()) {
    if (i >= inner.length && i < ground.length - 1) continue;
    wall(front, e.p, e.q, 0, FLOOR + .5, new THREE.Vector3(e.nx, 0, e.nz), 12, 4 * FLOOR, i * e.len);
    solid(e);
  }
  for (const [i, [x, z]] of arc.entries()) if (i % 2 === 0 && (z < door.z0 - .5 || z > door.z1 + .5)) {
    block(TRIM, x + .1, x + .55, z - .22, z + .22, 0, FLOOR + .5);
    circles.push({ x: x + .33, z, r: .3 });
  }
  const roofShape = new THREE.Shape(MEDICAL.front.outline.map(([x, z]) => new THREE.Vector2(x, -z)));
  flat(paint.tone(ROOF), roofShape, WING_H + .02);

  // Lit entrance: glass doors in a white frame under a flat canopy with the college's name.
  const mid = (door.z0 + door.z1) / 2, wide = door.z1 - door.z0, deep = core.x - MEDICAL.front.r + 2.6;
  glass.push(new THREE.PlaneGeometry(wide - .6, 3.1).rotateY(-Math.PI / 2).translate(door.x, 1.7, mid));
  for (let i = 0; i <= 6; i++) {
    const z = door.z0 + .3 + (wide - .6) * i / 6;
    block(i % 3 ? '#9aa1a4' : TRIM, door.x - .08, door.x + .02, z - .05, z + .05, 0, 3.25);
  }
  for (const z of [door.z0, door.z1]) block(TRIM, door.x - .15, deep + .2, z - .3, z + .3, 0, 4.1);
  block('#d9a514', door.x - .2, door.x - .1, mid - .2, mid + 3, .7, 1.25);
  block(TRIM, door.x - 1.5, deep + .2, door.z0 - .6, door.z1 + .6, 4.1, 4.45);
  // The yellow and white shop front to the left of the doors.
  const shop = door.z0 - 7.2;
  block(TRIM, door.x + .3, door.x + 3.6, shop, door.z0 - .3, 0, 4.1);
  glass.push(new THREE.PlaneGeometry(5.8, 1.7).rotateY(-Math.PI / 2).translate(door.x + .28, 2.1, shop + 3.4));
  block('#d9a514', door.x - .15, door.x + .3, shop + .4, shop + 6.4, .75, 1.25);
  block('#d9a514', door.x + .1, door.x + .3, shop + .2, shop + 6.6, 3.05, 3.4);
  for (const z of [shop + .5, shop + 3.4, shop + 6.3]) block(DARK, door.x + .2, door.x + .3, z - .04, z + .04, 1.25, 2.95);
  // The shop and the doors stop a walker as one block, back to the wall behind them.
  obbs.push({ x: (door.x + deep) / 2, z: (shop + door.z1 + .3) / 2, hu: (deep - door.x) / 2 + .2, hv: (door.z1 + .3 - shop) / 2, ux: 1, uz: 0 });

  const boards = [
    { text: 'SAVEETHA MEDICAL COLLEGE', ground: '#1f3f86', ink: '#fff', w: 8.2, h: .7, at: [door.x - 1.53, mid], y: 3.42, yaw: -Math.PI / 2 },
    { text: 'Serve to Excel', ground: '#eef0ee', ink: '#1f3f86', w: 4.2, h: .75, at: [door.x - 1.53, mid + 2.6], y: 4.5, yaw: -Math.PI / 2 },
    { text: 'SAVEETHA', blocks: ['#e2a524', '#d8d4e8', '#e2a524'], ground: '#5b2a7a', ink: '#fff', w: 1.6, h: 3.2, at: [69, door.z0 - 11], y: .25, yaw: -Math.PI / 2 },
    { blocks: ['#3b5c9c', '#7f8fa8', '#3b5c9c'], ground: '#e7e9ec', ink: '#23386a', w: 2.4, h: 2.6, at: [70, door.z1 + 6], y: .6, yaw: -Math.PI / 2 },
    { blocks: ['#6a7a8c', '#a4553f', '#3b5c9c'], ground: '#dde1e6', ink: '#23386a', w: 2, h: 2.6, at: [72.5, door.z1 + 10], y: .6, yaw: -Math.PI / 2 },
  ];
  for (const b of boards.slice(2)) {
    const [x, z] = b.at;
    for (const s of [-.4, .4]) block(DARK, x + .03, x + .09, z + s * b.w - .03, z + s * b.w + .03, 0, b.y + .2);
    obbs.push({ x, z, hu: b.w / 2, hv: .15, ux: 0, uz: 1 });
  }

  // Paved forecourt from the arcade to the doors, with planters along the doors.
  flat(paving, new THREE.Shape(MEDICAL.court.map(([x, z]) => new THREE.Vector2(x, -z))), .05);
  for (let z = door.z0 - 1; z <= door.z1 + 1; z += 2.6) {
    if (Math.abs(z - mid) < 2.4) continue;
    block('#8a5a44', door.x - 3.1, door.x - 2.4, z - .35, z + .35, 0, .55);
    block('#3f6b2c', door.x - 3.05, door.x - 2.45, z - .3, z + .3, .55, .95);
    circles.push({ x: door.x - 2.75, z, r: .45 });
  }

  // Solar rows as long tilted sheets with a pale lower edge.
  for (const { a, b, side } of solarRows()) {
    const sheet = (color, from, to, y0, y1) => {
      const pts = [[a, from, y0], [b, from, y0], [b, to, y1], [a, to, y1]].map(([p, out, y]) => new THREE.Vector3(p[0] + side[0] * out, y, p[1] + side[1] * out));
      paint.tone(color).quad(pts, new THREE.Vector3(side[0] * .2, .98, side[1] * .2), pts.map((v) => [v.x / 3, v.z / 3]));
    };
    sheet('#3f4a5c', -.55, .5, WING_H + .75, WING_H + .45);
    sheet('#b9bec2', .5, .62, WING_H + .45, WING_H + .42);
  }

  // Roof plant: stair heads, water tanks, and rain pipes down the outer walls.
  for (const [x, z, w, d] of [[92.5, 188, 5, 4], [93, 230, 5, 4], [115, 186, 4, 3], [112, 240, 4, 3]]) {
    block(TRIM, x - w / 2, x + w / 2, z - d / 2, z + d / 2, WING_H, WING_H + 2.6);
    if (!low) for (const s of [-1, 1]) block('#1e2022', x + s - .7, x + s + .7, z - .7, z + .7, WING_H + 2.6, WING_H + 3.9);
  }
  if (!low) {
    for (const pts of MEDICAL.wings) {
      for (const e of edges(pts)) {
        for (let d = 2 + random() * 3; d < e.len - 1; d += 9 + random() * 4) {
          const x = e.p[0] + (e.q[0] - e.p[0]) * d / e.len + e.nx * .3, z = e.p[1] + (e.q[1] - e.p[1]) * d / e.len + e.nz * .3;
          block('#7d7f7a', x - .07, x + .07, z - .07, z + .07, 0, WING_H);
        }
      }
    }
  }

  const facade = (seed, wallColor, extra) => facadeMaterial(T.facade({ seed, wall: wallColor, glass: [44, 56, 66], frame: [226, 228, 228], cols: 4, rows: 4, win: [.24, .76, .22, .74], mullions: 1, transom: false, blinds: .25, stain: .2, ...extra }));
  group.add(mesh(wing.build(), facade(61, [214, 220, 224]), { name: 'medical-wings' }));
  group.add(mesh(front.build(), facade(62, [222, 208, 172], { win: [.2, .7, .2, .76] }), { name: 'medical-front' }));
  group.add(mesh(paint.build(), paint.material(tex), { name: 'medical-trim' }));
  group.add(mesh(paving.build(), concreteMaterial(tex, '#c2bcae'), { name: 'medical-forecourt', cast: false }));
  group.add(mesh(mergeGeometries(glass), paint.glass(), { name: 'medical-doors', cast: false }));
  group.add(signs('medical-signs', boards));
  return { group, obbs, circles };
}

// A horizontal face from a shape drawn in x and minus z.
function flat(builder, shape, y) {
  const g = new THREE.ShapeGeometry(shape).toNonIndexed(), p = g.attributes.position;
  for (let i = 0; i < p.count; i += 3) {
    const pts = [0, 1, 2, 2].map((k) => new THREE.Vector3(p.getX(i + k), y, -p.getY(i + k)));
    builder.quad(pts, new THREE.Vector3(0, 1, 0), pts.map((v) => [v.x / 3, v.z / 3]));
  }
}

// Rows of panels across each wing, at the angles the satellite view shows. Each row runs
// from `a` to `b` and leans towards `side`.
export function solarRows() {
  const rows = [], { core, wings, wells } = MEDICAL;
  const near = (x, z, pts, gap) => edges(pts).some((e) => {
    const t = Math.max(0, Math.min(1, ((x - e.p[0]) * (e.q[0] - e.p[0]) + (z - e.p[1]) * (e.q[1] - e.p[1])) / e.len ** 2));
    return Math.hypot(x - e.p[0] - (e.q[0] - e.p[0]) * t, z - e.p[1] - (e.q[1] - e.p[1]) * t) < gap;
  });
  const outlines = [[wings[0], -.24, 8, -30], [wings[1], -.34, 8, 30], [MEDICAL.front.outline, -1.57, -15, 0]];
  for (const [pts, turn, dx, dz] of outlines) {
    const ux = Math.cos(turn), uz = Math.sin(turn);
    const at = (u, v) => [core.x + dx + ux * u - uz * v, core.z + dz + uz * u + ux * v];
    const clear = ([x, z]) => inOutline(x, z, pts) && !near(x, z, pts, 1.2) && Math.hypot(x - core.x, z - core.z) > core.r + 1 &&
      !wells.some((w) => inOutline(x, z, w) || near(x, z, w, 1.2));
    for (let v = -30; v <= 30; v += 2.3) {
      let from = null;
      for (let u = -32; u <= 32; u++) {
        if (clear(at(u, v))) from ??= u;
        else if (from !== null) {
          if (u - 1 - from >= 4) rows.push({ a: at(from, v), b: at(u - 1, v), side: [-uz, ux] });
          from = null;
        }
      }
    }
  }
  return rows;
}

// Palms stand between the arcade and the building. The night photos show trees at both
// sides of the tower's door, which faces the front road. Positions are estimates.
export const MEDICAL_PALMS = [[60, 190], [63, 196], [61, 201], [64, 216], [60, 221], [63, 227], [67, 184], [66, 234], [69, 199], [69, 224]]
  .map(([x, z], i) => ({ x, z, s: .95 + .12 * Math.sin(i * 2.7), rot: i * 2.4, r: .3, royal: true }));
export const TOWER_TREES = [[AHS.x - 25.2, AHS.z - 18.7, 1.25], [AHS.x - 30, AHS.z + 8.9, 1.05]].map(([x, z, s], i) => ({ x, z, s, rot: i * 2, r: .35 }));

// The seeded planting keeps its lists. What stands in the building, on the forecourt or in
// the tower's doorway is only hidden.
export function plantMedicalCollege(layout) {
  const taken = (p) => inMedical(p.x, p.z) || inOutline(p.x, p.z, MEDICAL.court) || atTowerDoor(p.x, p.z);
  for (const kind of ['palms', 'trees', 'shrubs', 'flowers', 'grass']) layout[kind] = layout[kind].map((p) => (taken(p) ? { ...p, hidden: true } : p));
  layout.courtPlants.palms.push(...MEDICAL_PALMS);
  layout.courtPlants.trees.push(...TOWER_TREES);
  layout.trunks = [...layout.trunks.filter((p) => !taken(p)), ...MEDICAL_PALMS, ...TOWER_TREES];
}
