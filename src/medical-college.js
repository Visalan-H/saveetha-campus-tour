import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MeshBuilder, cap } from './geometry.js';
import * as T from './textures.js';
import { facadeMaterial, concreteMaterial, glowAtNight, groundShade, mesh } from './materials.js';
import { scatter } from './slope-foot.js';
import { rng } from './rng.js';
import { AHS, MEDICAL, inMedical, inOutline } from './site.js';
import { atTowerDoor } from './ahs.js';

// Saveetha Medical College after the March 2026 satellite view, two 2025 drone films, one
// night photo of December 2026 from across the front road and two edited daytime photos of
// the front and porch. Footprint, roof layout and paint order are seen. Six floors and
// every size on the ground are estimates.
const FLOOR = 3.4;
const WING_H = 6 * FLOOR;
const HALL_H = 17.5;
const ANNEX_H = 7;
const BLUE = '#008cff', TRIM = '#e6e6e0', CREAM = '#e3d6b4', ROOF = '#8f8a80', DARK = '#262b2e';
const YELLOW = '#ffc81e', TAN = '#e59a58', CORAL = '#f4603e', ORANGE = '#ff9526', GREEN = '#4cab3c', WHITE = '#f4f1e6';
const PANEL = '#f6c445', CHARCOAL = '#343c45', TERRACOTTA = '#c9583a';

// A lighter or darker coat of one paint. Uneven coats keep large walls from looking moulded,
// and darker ones stand for the shade light alone does not give.
const coat = (color, k) => '#' + new THREE.Color(color).multiplyScalar(k).getHexString();

// The curved front's paint, floor by floor from the first, each list from the bottom up:
// stripes beside the windows, the ledge over them, then the bands up to the next sill. The
// last bands are the parapet. Floors behind the porch are read from its side photo.
const PAINT = [
  { row: [TAN, GREEN], ledge: WHITE, over: [WHITE, TAN, CORAL] },
  { row: [WHITE, GREEN], ledge: WHITE, over: [ORANGE, WHITE] },
  { row: [ORANGE, CORAL, GREEN, ORANGE], ledge: YELLOW, over: [YELLOW, WHITE, ORANGE, GREEN] },
  { row: [ORANGE, GREEN], ledge: WHITE, over: [CORAL, TAN, YELLOW] },
  { row: [WHITE, GREEN], ledge: WHITE, over: [CORAL, TAN, YELLOW] },
];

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

  // Walls with a window bay every 3 m, a band at each floor and a pale parapet.
  const shell = (pts, h, { into = wing, band = BLUE, inward = false, from = 0 } = {}) => {
    let run = 0;
    for (let e of edges(pts)) {
      if (inward) e = { ...e, nx: -e.nx, nz: -e.nz };
      wall(into, e.p, e.q, from, h, new THREE.Vector3(e.nx, 0, e.nz), 12, 4 * FLOOR, run);
      run += e.len;
      const [down, up, deep] = band === BLUE ? [.5, .5, .3] : [.22, .1, .22];
      for (let y = Math.max(FLOOR, from); y < h - 1; y += FLOOR) strip(band, e, y - down, y + up, deep);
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

  // The curved west front: open at the ground, striped floors above with a ledge over each
  // row of windows. Each of its flat faces holds one pair of windows.
  const arc = MEDICAL.front.arc(MEDICAL.front.r), inner = MEDICAL.front.arc(MEDICAL.front.r - 2.6);
  const faces = 8, bend = edges([...MEDICAL.front.arc(MEDICAL.front.r, faces), ...MEDICAL.front.arc(11).reverse()]);
  // A flat patch of paint just off one face, between two shares of its length.
  const patch = (color, { p, q: r, nx, nz }, from, to, y0, y1) => {
    const [s, t] = [from, to].map((k) => [p[0] + (r[0] - p[0]) * k + nx * .04, p[1] + (r[1] - p[1]) * k + nz * .04]);
    wall(paint.tone(color), s, t, y0, y1, new THREE.Vector3(nx, 0, nz));
  };
  const fade = rng(5173);
  const bands = (colors, e, from, to, y0, y1) => colors.forEach((color, k) =>
    patch(coat(color, [.95, 1, 1.03][Math.floor(fade() * 3)]), e, from, to, y0 + (y1 - y0) * k / colors.length, y0 + (y1 - y0) * (k + 1) / colors.length));
  for (const [i, e] of bend.entries()) {
    const curved = i < faces;
    if (!curved && i !== faces && i !== bend.length - 1) continue;
    wall(front, e.p, e.q, FLOOR + .5, WING_H, new THREE.Vector3(e.nx, 0, e.nz), curved ? 4 * e.len : 12, 4 * FLOOR);
    bands([YELLOW], e, 0, 1, FLOOR + .5, FLOOR + .82);
    PAINT.forEach(({ row, ledge, over }, k) => {
      const y = (k + 1) * FLOOR, top = k === PAINT.length - 1;
      if (curved) for (const [from, to] of [[0, .2], [.8, 1]]) {
        bands(row, e, from, to, y + .82, y + 2.4);
        patch(coat(row.at(-1), .72), e, from, to, y + 2.4, y + 2.62);
      }
      strip(ledge, e, y + 2.62, y + 2.86, curved ? .75 : .2);
      bands(over, e, 0, 1, y + 2.86, top ? WING_H + 1.1 : y + FLOOR + .82);
    });
    strip(PAINT.at(-1).over.at(-1), e, WING_H - .25, WING_H + 1.1, .02);
  }
  // A pale pipe column closes each end of the curve, and painted beams bow from it to the
  // wing beside it at every floor.
  const horn = [bend[0].p, bend[faces - 1].q];
  for (const [side, to] of [[0, [84.6, 191]], [1, [82.6, 226]]]) {
    const [x, z] = horn[side];
    paint.prism('#c9ccce', ring(x - .35, z, .32), 0, WING_H + 1.1);
    circles.push({ x: x - .35, z, r: .32 });
    const bow = [(x + to[0]) / 2 - 2.2, (z + to[1]) / 2];
    const at = (t) => [0, 1].map((k) => (1 - t) ** 2 * [x, z][k] + 2 * t * (1 - t) * bow[k] + t * t * to[k]);
    for (const [k, color] of [TAN, YELLOW, YELLOW, WHITE, GREEN].entries()) {
      const y = (k + 1) * FLOOR + 2.6;
      for (let j = 0, n = low ? 4 : 8; j < n; j++) {
        const [a, b] = [at(j / n), at((j + 1) / n)], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const w = [-(b[1] - a[1]) / len * .22, (b[0] - a[0]) / len * .22];
        paint.prism(color, [[a[0] - w[0], a[1] - w[1]], [b[0] - w[0], b[1] - w[1]], [b[0] + w[0], b[1] + w[1]], [a[0] + w[0], a[1] + w[1]]], y, y + .4, true);
      }
    }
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

  // Lit entrance: wide glass doors in a white frame under a wall of yellow panels.
  const mid = (door.z0 + door.z1) / 2, wide = door.z1 - door.z0, deep = core.x - MEDICAL.front.r + 2.6;
  glass.push(new THREE.PlaneGeometry(wide - .6, 3.1).rotateY(-Math.PI / 2).translate(door.x, 1.7, mid));
  for (let i = 0; i <= 6; i++) {
    const z = door.z0 + .3 + (wide - .6) * i / 6;
    block(i % 3 ? '#9aa1a4' : TRIM, door.x - .08, door.x + .02, z - .05, z + .05, 0, 3.25);
  }
  for (const z of [door.z0, door.z1]) block(TRIM, door.x - .15, deep + .2, z - .3, z + .3, 0, 4.1);
  block('#d9a514', door.x - .2, door.x - .1, mid - .2, mid + 3, .7, 1.25);
  const face = door.x - .2, panels = [door.z0 - 1, door.z1 + 1.6];
  block(PANEL, face, deep + .2, ...panels, 3.25, MEDICAL.porch.under + .3);
  const uneven = rng(5174);
  for (let z = panels[0]; z < panels[1] - .1; z += 1.7) {
    for (const [y0, y1] of [[3.8, 5.66], [5.7, 6.55]]) {
      wall(paint.tone(coat(PANEL, .95 + .08 * uneven())), [face - .006, z + .02], [face - .006, Math.min(z + 1.68, panels[1])], y0, y1, new THREE.Vector3(-1, 0, 0));
    }
  }
  // The joints between the panels, and the shade where the wall meets the porch roof.
  for (let z = panels[0] + 1.7; z < panels[1] - 1; z += 1.7) block('#9a7a2a', face - .012, face, z - .02, z + .02, 3.8, MEDICAL.porch.under);
  block('#9a7a2a', face - .012, face, ...panels, 5.66, 5.7);
  wall(paint.tone(coat(PANEL, .66)), [face - .008, panels[0]], [face - .008, panels[1]], 6.55, MEDICAL.porch.under, new THREE.Vector3(-1, 0, 0));
  for (const z of [mid - 4, mid, mid + 4]) {
    block(TRIM, face - .05, face, z - .85, z + .85, 5.75, 6.85);
    block(DARK, face - .07, face - .05, z - .75, z + .75, 5.83, 6.77);
  }
  block('#1d2740', face - .12, face, mid - 3.4, mid + 3.4, 3.34, 3.84);
  logo(paint, face - .03, 4.9, mid - 4.6, low ? 12 : 28);
  // The yellow and white shop front to the left of the doors.
  const shop = door.z0 - 7.2;
  block(TRIM, door.x + .3, door.x + 3.6, shop, door.z0 - .3, 0, 4.1);
  block('#8d9093', door.x + .22, door.x + .3, shop, door.z0 - .3, 0, .75);
  glass.push(new THREE.PlaneGeometry(5.8, 1.7).rotateY(-Math.PI / 2).translate(door.x + .28, 2.1, shop + 3.4));
  block('#d9a514', door.x - .15, door.x + .3, shop + .4, shop + 6.4, .75, 1.25);
  block('#d9a514', door.x + .1, door.x + .3, shop + .2, shop + 6.6, 3.05, 3.4);
  for (const z of [shop + .5, shop + 3.4, shop + 6.3]) block(DARK, door.x + .2, door.x + .3, z - .04, z + .04, 1.25, 2.95);
  // The shop and the doors stop a walker as one block, back to the wall behind them.
  obbs.push({ x: (door.x + deep) / 2, z: (shop + door.z1 + .3) / 2, hu: (deep - door.x) / 2 + .2, hv: (door.z1 + .3 - shop) / 2, ux: 1, uz: 0 });

  const boards = [
    { text: 'SAVEETHA MEDICAL COLLEGE', ground: coat(PANEL, 1.22), ink: '#fff', w: 9, h: 1.3, at: [face - .03, mid + 1], y: 4.25, yaw: -Math.PI / 2 },
    { text: 'Serve to Excel', ground: coat(PANEL, 1.22), ink: '#fff', w: 3.2, h: .45, at: [face - .035, mid + 3.8], y: 3.85, yaw: -Math.PI / 2 },
    { text: 'SAVEETHA', blocks: ['#e2a524', '#d8d4e8', '#e2a524'], ground: '#5b2a7a', ink: '#fff', w: 1.6, h: 3.2, at: [69, door.z0 - 11], y: .25, yaw: -Math.PI / 2 },
    { blocks: ['#3b5c9c', '#7f8fa8', '#3b5c9c'], ground: '#e7e9ec', ink: '#23386a', w: 2.4, h: 2.6, at: [70, door.z1 + 6], y: .6, yaw: -Math.PI / 2 },
    { blocks: ['#6a7a8c', '#a4553f', '#3b5c9c'], ground: '#dde1e6', ink: '#23386a', w: 2, h: 2.6, at: [72.5, door.z1 + 10], y: .6, yaw: -Math.PI / 2 },
  ];
  for (const b of boards.slice(2)) {
    const [x, z] = b.at;
    for (const s of [-.4, .4]) block(DARK, x + .03, x + .09, z + s * b.w - .03, z + s * b.w + .03, 0, b.y + .2);
    obbs.push({ x, z, hu: b.w / 2, hv: .15, ux: 0, uz: 1 });
  }

  // Paved forecourt from the arcade to the doors.
  flat(paving, new THREE.Shape(MEDICAL.court.map(([x, z]) => new THREE.Vector2(x, -z))), .05);
  porch(paint, low, obbs, circles, glass);
  lawns(group, paint, low, obbs);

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

  // The tour's light dulls paint, so this building's is lifted.
  const lift = new THREE.Color().setScalar(1.22);
  const facade = (seed, wallColor, extra) => facadeMaterial(T.facade({ seed, wall: wallColor, glass: [44, 56, 66], frame: [226, 228, 228], cols: 4, rows: 4, win: [.24, .76, .22, .74], mullions: 1, transom: false, blinds: .25, stain: .04, ...extra }), { color: lift });
  // Smooth paint: the shared weathering gives it grain, dust and faint rain marks, without the
  // upright streaks of the plaster texture.
  const trim = groundShade(new THREE.MeshStandardMaterial({ color: lift, vertexColors: true, roughness: .88 }));
  group.add(mesh(wing.build(), facade(61, [236, 238, 240]), { name: 'medical-wings' }));
  group.add(mesh(front.build(), facade(62, [236, 232, 220], { win: [.21, .79, .24, .74] }), { name: 'medical-front' }));
  group.add(mesh(paint.build(), trim, { name: 'medical-trim' }));
  group.add(mesh(paving.build(), concreteMaterial(tex, '#c2bcae'), { name: 'medical-forecourt', cast: false }));
  const doorGlass = paint.glass();
  // Deep under the porch the glass shows a dark room by day.
  doorGlass.color.set('#1b252b');
  group.add(mesh(mergeGeometries(glass), doorGlass, { name: 'medical-doors', cast: false }));
  group.add(signs('medical-signs', boards));
  return { group, obbs, circles };
}

const ring = (x, z, r, n = 8) => Array.from({ length: n }, (_, i) => [x + r * Math.cos(i / n * Math.PI * 2), z + r * Math.sin(i / n * Math.PI * 2)]);

// The porch: a flat roof with a band of red and white diamonds over a charcoal beam, on
// round columns, above a red brick drop-off.
function porch(paint, low, obbs, circles, glass) {
  const { x0, x1, z0, z1, under, columns, r } = MEDICAL.porch;
  const block = (color, a, b, c, d, y0, y1, below = false) => paint.prism(color, [[a, c], [b, c], [b, d], [a, d]], y0, y1, below);
  // The ceiling is painted darker than the front, with darker sides to its beams.
  block('#aaa28f', x0 + .4, x1, z0 + .4, z1 - .4, under + .35, under + 1.5, true);
  for (let x = x0 + 4; x < x1 - 2; x += 4) block('#948c7a', x - .2, x + .2, z0 + .4, z1 - .4, under, under + .35, true);
  for (const z of [z0 + 6.7, z1 - 6.7]) block('#948c7a', x0 + .4, x1, z - .18, z + .18, under + .08, under + .35, true);
  // Ceiling lamps, lit after dark.
  for (let x = x0 + 2; x < x1 - 2; x += 4) {
    for (const z of [z0 + 3.4, (z0 + z1) / 2, z1 - 3.4]) glass.push(new THREE.PlaneGeometry(.45, .45).rotateX(Math.PI / 2).translate(x, under + .34, z));
  }
  for (const [a, b, c, d] of [[x0 + .06, x0 + .4, z0 + .06, z1 - .06], [x0 + .4, x1, z0 + .06, z0 + .4], [x0 + .4, x1, z1 - .4, z1 - .06]]) {
    block(TERRACOTTA, a, b, c, d, under + .5, under + 1.7);
  }
  // The two charcoal beams round the three open sides, their edges chamfered except at low.
  const cut = low ? 0 : .09;
  for (const [y0, y1] of [[under, under + .5], [under + 1.7, under + 2]]) {
    rim(paint.tone(CHARCOAL), MEDICAL.porch, [[-.4, y0], [-cut, y0], [0, y0 + cut], [0, y1 - cut], [-cut, y1], [-.4, y1], [-.4, y0]]);
  }
  // White diamonds along the three outer faces.
  for (const [from, to, out] of [[[x0, z1], [x0, z0], [-1, 0]], [[x0, z0], [x1, z0], [0, -1]], [[x1, z1], [x0, z1], [0, 1]]]) {
    const len = Math.hypot(to[0] - from[0], to[1] - from[1]), n = Math.round(len / 1.2), half = len / n / 2;
    for (let i = 0; i < n; i++) {
      const at = (d, y) => new THREE.Vector3(from[0] + (to[0] - from[0]) * d / len + out[0] * .02, y, from[1] + (to[1] - from[1]) * d / len + out[1] * .02);
      const mid = (2 * i + 1) * half, pts = [at(mid - half, under + 1.1), at(mid, under + .5), at(mid + half, under + 1.1), at(mid, under + 1.7)];
      paint.tone(WHITE).quad(pts, new THREE.Vector3(out[0], 0, out[1]), [[0, .5], [.5, 0], [1, .5], [.5, 1]]);
    }
  }
  // Columns pale yellow below, charcoal above with yellow lines.
  for (const [x, z] of columns) {
    const n = low ? 10 : 16;
    cap(paint.tone('#6c3a2e'), ring(x, z, r + .3, n), .09);
    paint.prism('#8f8262', ring(x, z, r + .04, n), 0, .25);
    paint.prism('#f5d57a', ring(x, z, r, n), .25, 3.9);
    paint.prism(CHARCOAL, ring(x, z, r, n), 3.9, under + .35);
    for (const y of [1.3, 2.6]) paint.prism('#a58e50', ring(x, z, r + .008, n), y, y + .03);
    // Rounded collars where the two colours meet and on the plinth.
    if (!low) {
      for (const [color, y, out] of [['#a58e50', 3.9, .045], ['#8f8262', .25, .04]]) {
        for (const [from, to, y0, y1] of [[r, r + out, y - .06, y - .02], [r + out, r + out, y - .02, y + .03], [r + out, r, y + .03, y + .07]]) {
          band(paint.tone(color), x, z, from, to, y0, y1, n);
        }
      }
    }
    for (let k = 0; k < 4; k++) {
      const t = k * Math.PI / 2 + Math.PI / 4;
      paint.prism(YELLOW, ring(x + (r - .02) * Math.cos(t), z + (r - .02) * Math.sin(t), .05, 4), 3.9, under);
    }
    circles.push({ x, z, r });
  }
  // Red brick drop-off. Each brick has its own tone, over dark joints. Low quality lays it
  // as one sheet.
  const random = rng(5171), edge = x1 - 2.2;
  const lay = (color, a, b, c, d, y) => cap(paint.tone(color), [[a, c], [b, c], [b, d], [a, d]], y);
  lay(low ? '#ab5943' : '#6f4a3d', x0, edge, z0, z1, .062);
  if (low) return;
  for (let x = x0, row = 0; x < edge - .1; x += .3, row++) {
    for (let z = z0 - (row % 2) * .3; z < z1 - .05; z += .6) {
      lay(['#b4604a', '#a9553f', '#bb6a52', '#9e4f3c'][Math.floor(random() * 4)], x + .012, Math.min(x + .288, edge), Math.max(z, z0) + .012, Math.min(z + .588, z1), .074);
    }
  }
}

// A moulding run round the porch's three open sides. Each profile point is how far inside
// the edge it lies, as a negative number, and its height.
function rim(builder, { x0, x1, z0, z1 }, profile) {
  const line = (d, y) => [[x1, z1 + d], [x0 - d, z1 + d], [x0 - d, z0 - d], [x1, z0 - d]].map(([x, z]) => new THREE.Vector3(x, y, z));
  const outward = [[0, 1], [-1, 0], [0, -1]];
  for (let i = 0; i + 1 < profile.length; i++) {
    const [d0, y0] = profile[i], [d1, y1] = profile[i + 1], a = line(d0, y0), b = line(d1, y1);
    outward.forEach(([ox, oz], k) => {
      const n = new THREE.Vector3(ox * (y1 - y0), d0 - d1, oz * (y1 - y0)).normalize();
      builder.quad([a[k], a[k + 1], b[k + 1], b[k]], n, [[0, 0], [1, 0], [1, 1], [0, 1]]);
    });
  }
}

// One ring of an upright round moulding, from one radius to another.
function band(builder, x, z, r0, r1, y0, y1, n) {
  const low = ring(x, z, r0, n), high = ring(x, z, r1, n);
  low.forEach((p, i) => {
    const j = (i + 1) % n, t = (i + .5) / n * Math.PI * 2;
    const normal = new THREE.Vector3(Math.cos(t) * (y1 - y0), r0 - r1, Math.sin(t) * (y1 - y0)).normalize();
    builder.quad([new THREE.Vector3(p[0], y0, p[1]), new THREE.Vector3(low[j][0], y0, low[j][1]), new THREE.Vector3(high[j][0], y1, high[j][1]), new THREE.Vector3(high[i][0], y1, high[i][1])], normal, [[0, 0], [1, 0], [1, 1], [0, 1]]);
  });
}

// The round logo on the porch wall, which faces west: four looped leaves that cross one
// another inside a white circle.
function logo(paint, x, y, z, n) {
  const loop = (color, depth, cu, cv, turn, [a, b], [c, d]) => {
    const at = (t, ru, rv) => {
      const u = ru * Math.cos(t), v = rv * Math.sin(t);
      return new THREE.Vector3(x - depth, y + cv + u * Math.sin(turn) + v * Math.cos(turn), z + cu + u * Math.cos(turn) - v * Math.sin(turn));
    };
    for (let i = 0; i < n; i++) {
      const [s, t] = [i, i + 1].map((k) => k / n * Math.PI * 2);
      const pts = [at(s, a, b), at(t, a, b), at(t, c, d), at(s, c, d)];
      paint.tone(color).quad(pts, new THREE.Vector3(-1, 0, 0), pts.map((v) => [v.z, v.y]));
    }
  };
  loop('#f4f1e6', 0, 0, 0, 0, [.72, .72], [.66, .66]);
  ['#2f9e44', '#d8323c', '#2457c5', '#f08c1a'].forEach((color, k) => {
    const turn = Math.PI / 4 + k * Math.PI / 2;
    loop(color, .004 * (k + 1), .25 * Math.cos(turn), .25 * Math.sin(turn), turn + .35, [.37, .27], [.2, .11]);
  });
}

// A closed outline with its corners cut again and again until it runs as one curve.
export function rounded(pts, times) {
  for (let k = 0; k < times; k++) {
    pts = pts.flatMap((p, i) => {
      const q = pts[(i + 1) % pts.length];
      return [.25, .75].map((s) => [p[0] + (q[0] - p[0]) * s, p[1] + (q[1] - p[1]) * s]);
    });
  }
  return pts;
}

// Lawns with a yellow and black kerb that turns along their curve, and inside it a low dark
// red hedge of loose leaves over dark earth.
function lawns(group, paint, low, obbs) {
  const random = rng(5172), clumps = [];
  for (const outline of MEDICAL.lawns) {
    const pts = rounded(outline, low ? 2 : 3), sides = edges(pts);
    const round = sides.reduce((s, e) => s + e.len, 0);
    // The point a distance along the edge, moved in from it.
    const at = (d, inward) => {
      let left = ((d % round) + round) % round, i = 0;
      while (left > sides[i].len) left -= sides[i++].len;
      const e = sides[i], f = sides[(i + 1) % sides.length], k = left / e.len;
      const b = sides[(i + sides.length - 1) % sides.length];
      const [from, to] = [[b, e], [e, f]].map(([m, o]) => [(m.nx + o.nx) / 2, (m.nz + o.nz) / 2]);
      return [0, 1].map((j) => e.p[j] + (e.q[j] - e.p[j]) * k - inward * (from[j] + (to[j] - from[j]) * k));
    };
    flat(paint.tone('#5c9a34'), new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z))), .09);
    const blocks = 2 * Math.round(round / (low ? 2.4 : 1.2)), piece = round / blocks;
    for (let i = 0; i < blocks; i++) {
      const [s, t] = [i * piece, (i + 1) * piece], tone = i % 2 ? DARK : YELLOW;
      paint.prism(tone, [at(s, 0), at(t, 0), at(t, .25), at(s, .25)], 0, .26);
      cap(paint.tone('#35261c'), [at(s, .25), at(t, .25), at(t, 1.05), at(s, 1.05)], .1);
    }
    for (let d = 0; d < round; d += low ? .6 : .26) {
      const [x, z] = at(d, .65 + (random() - .5) * .3);
      clumps.push({ x, z, high: .35 + random() * .15, turn: random() * 6.283, tone: ['#4a1a30', '#5a1a2b', '#3d1428', '#632433', '#321a24'][Math.floor(random() * 5)] });
    }
    for (const e of edges(rounded(outline, 2))) {
      obbs.push({ x: (e.p[0] + e.q[0]) / 2, z: (e.p[1] + e.q[1]) / 2, hu: e.len / 2, hv: .12, ux: (e.q[0] - e.p[0]) / e.len, uz: (e.q[1] - e.p[1]) / e.len });
    }
  }
  const leaves = new THREE.MeshStandardMaterial({ roughness: .8, side: THREE.DoubleSide });
  scatter(group, 'medical-hedge', clump(low ? 5 : 12, low ? .24 : .13), leaves, clumps.length, (i) => {
    const c = clumps[i];
    return { x: c.x, y: .1, z: c.z, yaw: c.turn, scale: [1, c.high, 1], color: c.tone };
  });
}

// A tuft of pointed leaves about half a metre across and one unit high, each tipped its own way.
function clump(count, size) {
  const random = rng(5175), leaves = new MeshBuilder();
  for (let i = 0; i < count; i++) {
    const a = i * 2.4, out = .24 * Math.sqrt((i + .5) / count), mid = new THREE.Vector3(out * Math.cos(a), .25 + random() * .65, out * Math.sin(a));
    const along = new THREE.Vector3(Math.cos(a + random()), .2 + random() * .9, Math.sin(a + random())).normalize().multiplyScalar(size);
    const across = new THREE.Vector3(-along.z, 0, along.x).setLength(size * .55);
    const pts = [mid.clone().sub(along), mid.clone().add(across), mid.clone().add(along), mid.clone().sub(across)];
    // Up and outwards, so the tuft shades as one rounded bush.
    leaves.quad(pts, new THREE.Vector3(Math.cos(a) * .5, 1, Math.sin(a) * .5).normalize(), [[0, 0], [1, 0], [1, 1], [0, 1]]);
  }
  return leaves.build();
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
export const MEDICAL_PALMS = [[60, 190], [63, 196], [61, 201], [59, 219], [60, 221], [63, 227], [67, 184], [66, 234], [59, 205], [59.5, 227]]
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
