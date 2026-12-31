import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { concreteMaterial, glowAtNight, mesh } from './materials.js';
import { weather } from './weather.js';
import { valueNoise, fbm, canvasTexture, makeCanvas } from './textures.js';
import { tinted } from './slope-foot.js';
import { rng } from './rng.js';
import { BARE, BEDS, BED_RIM, BENCHES, BINS, HEDGE, HEDGES, PLANTERS, POSTS, STAR, TALL, gardenHeight, inside, moundHeight, toEdge } from './garden-site.js';

// Cuts a polygon into small tiles, so it can carry a mound or a change of colour.
function tiles(points, size, height, tone, flat = false) {
  const xs = points.map((p) => p[0]), zs = points.map((p) => p[1]), position = [], color = [];
  let shade;
  const put = ([x, z]) => {
    position.push(x, height(x, z), z);
    color.push(...shade ?? tone(x, z));
  };
  const cut = (shape, axis, limit, sign) => shape.flatMap((a, i) => {
    const b = shape[(i + 1) % shape.length], da = (a[axis] - limit) * sign, db = (b[axis] - limit) * sign, out = da >= 0 ? [a] : [];
    if (da >= 0 !== db >= 0) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
    return out;
  });
  const first = (list) => Math.floor(Math.min(...list) / size) * size;
  for (let x = first(xs); x < Math.max(...xs); x += size) {
    const strip = cut(cut(points, 0, x, 1), 0, x + size, -1);
    if (strip.length < 3) continue;
    for (let z = first(zs); z < Math.max(...zs); z += size) {
      const cell = cut(cut(strip, 1, z, 1), 1, z + size, -1);
      if (cell.length < 3) continue;
      if (flat) shade = tone(x + size / 2, z + size / 2);
      const faces = THREE.ShapeUtils.triangulateShape(cell.map((p) => new THREE.Vector2(...p)), []);
      for (const [a, b, c] of faces) {
        const [p, q, r] = [cell[a], cell[b], cell[c]], turn = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
        if (Math.abs(turn) > 1e-7) for (const v of turn < 0 ? [p, q, r] : [p, r, q]) put(v);
      }
    }
  }
  const g = new THREE.BufferGeometry(), normal = new Float32Array(position.length), uv = new Float32Array(position.length / 3 * 2), e = .25;
  for (let i = 0; i < position.length; i += 3) {
    const x = position[i], z = position[i + 2], n = new THREE.Vector3(height(x - e, z) - height(x + e, z), 2 * e, height(x, z - e) - height(x, z + e)).normalize();
    normal.set([n.x, n.y, n.z], i);
    uv.set([x, -z], i / 3 * 2);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  return g;
}

const scaleUV = (g, k) => {
  for (let i = 0, uv = g.attributes.uv; i < uv.count; i++) uv.setXY(i, uv.getX(i) * k, uv.getY(i) * k);
  return g;
};

const noise = valueNoise(5107);
const drift = (x, z, metres) => fbm(noise, ((x / metres) % 1 + 1) % 1, ((z / metres) % 1 + 1) % 1, 8, 8, 4);
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const linear = (hex) => new THREE.Color(hex).toArray();

// Square ribbed tiles, eight by eight in one drawing, each with its own slight shade.
function tilePicture() {
  const c = makeCanvas(256, 256), pen = c.getContext('2d'), random = rng(7719);
  pen.fillStyle = '#b4aeaa';
  pen.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 64; i++) {
    const x = (i % 8) * 32, y = Math.floor(i / 8) * 32, v = Math.round(238 + random() * 14);
    pen.fillStyle = `rgb(${v},${v},${v})`;
    pen.fillRect(x + 1, y + 1, 31, 31);
    pen.fillStyle = 'rgba(70,55,50,.1)';
    for (let k = 3; k < 30; k += 4) pen.fillRect(x + k, y + 2, 1, 29);
  }
  return c;
}

const RED = linear('#e0968e'), CREAM = linear('#ddd4c3');
// Where the tiles are cream grey: x, z, radius (drone film and imagery of March 2026).
const WORN = [[-112, 27, 7.5], [-128, 34, 5], [-126.5, 50, 4.5], [-125, 61, 4.5], [-139, 62, 3]];
const tileColour = (x, z) => (WORN.some(([a, b, r]) => Math.hypot(x - a, z - b) < r * (.75 + .5 * drift(x, z, 6))) ? CREAM : RED);

// A thin, ragged water stain on the paving along the foot of each bed wall.
function stains() {
  const position = [], color = [], uv = [];
  for (const { points } of BEDS) {
    const line = points.flatMap((a, i) => {
      const b = points[(i + 1) % points.length], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / .6);
      return Array.from({ length: n }, (_, k) => [a, b, k / n, (k + 1) / n]);
    });
    for (const [a, b, from, to] of line) {
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      let nx = (b[1] - a[1]) / length, nz = -(b[0] - a[0]) / length;
      const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
      if (inside(points, mx + nx * .2, mz + nz * .2)) { nx = -nx; nz = -nz; }
      const corner = (t, out) => {
        const x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t, wide = out && .12 + .45 * smooth(.35, .68, drift(x, z, 4));
        return { p: [x + nx * (.08 + wide), .053, z + nz * (.08 + wide)], c: tileColour(x, z).map((v) => v * (out ? .82 : .4)) };
      };
      const [p, q, r, t] = [corner(from, false), corner(to, false), corner(to, true), corner(from, true)];
      if (!inside(STAR, r.p[0], r.p[2]) || !inside(STAR, t.p[0], t.p[2])) continue;
      const up = (q.p[2] - p.p[2]) * (r.p[0] - p.p[0]) - (q.p[0] - p.p[0]) * (r.p[2] - p.p[2]) > 0;
      for (const v of up ? [p, q, r, p, r, t] : [p, r, q, p, t, r]) { position.push(...v.p); color.push(...v.c); uv.push(v.p[0], -v.p[2]); }
    }
  }
  const g = new THREE.BufferGeometry(), normal = new Float32Array(position.length);
  for (let i = 1; i < normal.length; i += 3) normal[i] = 1;
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  return g;
}

// Dusty pinkish brick red tiles with whole areas worn to cream grey.
function paving(tex, q) {
  const g = mergeGeometries([tiles(STAR, q.tier === 'low' ? 1.6 : .8, () => .05, tileColour, true), stains()]);
  // One drawing covers 3.2 m, so a tile is 40 cm.
  const map = canvasTexture(tilePicture(), { aniso: tex.paving.map.anisotropy });
  const material = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: .85, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -10 });
  return mesh(scaleUV(g, 1 / 3.2), weather(material, { dust: .6 }), { name: 'star-garden-paving', cast: false });
}

// Dry leaves from the trees around, thickest along the kerbs.
function leaves(q) {
  const random = rng(4417), leaf = new THREE.PlaneGeometry(.07, .034, 2, 1).rotateX(-Math.PI / 2), spots = [], total = q.tier === 'low' ? 400 : 2200;
  for (const i of [1, 4]) leaf.attributes.position.setY(i, .009);
  leaf.computeVertexNormals();
  while (spots.length < total) {
    const x = -178 + random() * 72, z = 11 + random() * 68, near = BEDS.reduce((d, bed) => Math.min(d, toEdge(bed.points, x, z)), toEdge(STAR, x, z));
    if (inside(STAR, x, z) && !gardenHeight(x, z) && random() < .12 + .88 * Math.exp(-near * 1.8)) spots.push([x, z]);
  }
  const m = new THREE.InstancedMesh(leaf, new THREE.MeshStandardMaterial({ roughness: .9, side: THREE.DoubleSide }), total), at = new THREE.Object3D();
  spots.forEach(([x, z], i) => {
    at.position.set(x, .075, z);
    at.rotation.set((random() - .5) * .3, random() * 6.283, 0);
    at.scale.setScalar(.75 + random() * .65);
    at.updateMatrix();
    m.setMatrixAt(i, at.matrix);
    m.setColorAt(i, new THREE.Color(['#8a6a3a', '#6e4f2c', '#a58845', '#59452c', '#7c7440'][i % 5]));
  });
  return Object.assign(m, { name: 'star-garden-leaves', receiveShadow: true });
}

// Multiplied over the green grass picture, so dry turf and soil lift the red and blue.
const GRASS = [.62, .72, .4], DRY = [1.25, .95, .7], SOIL = [2.7, 1.35, 2.1];

function lawns(tex) {
  const parts = BEDS.map((bed) => tiles(bed.points, .8, (x, z) => (inside(bed.points, x, z) || toEdge(bed.points, x, z) < .05 ? moundHeight(bed, x, z) : bed.rim), (x, z) => {
    const patchy = drift(x, z, 40), bare = Math.max(0, ...BARE.map(([a, b, r]) => 1 - Math.hypot(x - a, z - b) / r));
    const turf = mix(GRASS, DRY, smooth(.4, .62, patchy) * .85);
    return mix(turf, SOIL, bed.planted ? .55 : smooth(.08, .4, bare + (drift(x + 9, z, 16) - .5) * 1.1));
  }));
  const material = new THREE.MeshStandardMaterial({ map: tex.grass, vertexColors: true, roughness: 1, envMapIntensity: .7 });
  return mesh(scaleUV(mergeGeometries(parts), 1 / 4.3), material, { name: 'star-garden-lawns', cast: false });
}

// How far a wall's top stands above the soil beside it. The top of a tall wall comes to TALL.top.
const LIP = TALL.top - TALL.soil;
const wallTop = (bed, x, z) => moundHeight(bed, x, z) + LIP;

const CEMENT = linear('#c4c0b6'), STAIN = linear('#8f8a7f'), DAMP = linear('#6f6a5e');

// A grey cemented wall with a rounded top along a line. `top` gives its height at a point.
// Rain stains the top and damp darkens the foot, in patches.
function cemented(line, wide, top, closed, step) {
  const points = [], ends = closed ? [...line, line[0]] : line;
  for (let i = 0; i < ends.length - 1; i++) {
    const [ax, az] = ends[i], [bx, bz] = ends[i + 1], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / step));
    for (let k = 0; k < n; k++) points.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]);
  }
  if (!closed) points.push(ends.at(-1));
  const count = points.length, half = wide / 2, position = [], color = [], uv = [];
  const heading = (i) => {
    const [ax, az] = points[closed ? (i - 1 + count) % count : Math.max(0, i - 1)], [bx, bz] = points[closed ? (i + 1) % count : Math.min(count - 1, i + 1)];
    const length = Math.hypot(bx - ax, bz - az) || 1;
    return [-(bz - az) / length, (bx - ax) / length];
  };
  let run = 0;
  const rows = points.map(([x, z], i) => {
    if (i) run += Math.hypot(x - points[i - 1][0], z - points[i - 1][1]);
    const [nx, nz] = heading(i), h = top(x, z), blotch = drift(x * 1.7, z * 1.7, 5);
    const side = [[half, -.05], [half, .1], [half, h - .05], [half * .6, h]];
    const tones = [DAMP, mix(CEMENT, DAMP, smooth(.4, .65, blotch)), mix(CEMENT, STAIN, smooth(.38, .62, 1 - blotch)), STAIN];
    return [...side.map(([w, y], k) => ({ p: [x + nx * w, y, z + nz * w], c: tones[k], uv: [run / 3, y / 3] })),
      ...side.map(([w, y], k) => ({ p: [x - nx * w, y, z - nz * w], c: tones[k], uv: [run / 3, y / 3] })).reverse()];
  });
  const put = (v) => { position.push(...v.p); color.push(...v.c); uv.push(...v.uv); };
  for (let i = 0; i < count - (closed ? 0 : 1); i++) {
    const a = rows[i], b = rows[(i + 1) % count];
    for (let k = 0; k < a.length - 1; k++) for (const v of [a[k], b[k], b[k + 1], a[k], b[k + 1], a[k + 1]]) put(v);
  }
  if (!closed) for (const [row, flip] of [[rows[0], false], [rows.at(-1), true]]) {
    for (let k = 1; k < row.length - 1; k++) for (const v of flip ? [row[0], row[k + 1], row[k]] : [row[0], row[k], row[k + 1]]) put(v);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  g.computeVertexNormals();
  return g;
}

function walls(tex, q) {
  const step = q.tier === 'low' ? 1.6 : .7;
  const parts = BEDS.flatMap((bed) => [
    cemented(bed.points, .22, (x, z) => wallTop(bed, x, z), true, step),
    ...bed.walls.map((line) => cemented(line, .14, (x, z) => moundHeight(bed, x, z) + .14, false, step)),
  ]);
  const material = concreteMaterial(tex, '#ffffff', { roughness: .95 });
  material.vertexColors = true;
  return mesh(mergeGeometries(parts), material, { name: 'star-garden-edges' });
}

const solid = (g, colour) => tinted(g.index ? g.toNonIndexed() : g, () => colour);
const block = (w, h, d, x, y, z, colour) => solid(new THREE.BoxGeometry(w, h, d).translate(x, y, z), colour);
const rod = (from, to, thick, thin, colour, sides = 6) => {
  const a = new THREE.Vector3(...from), d = new THREE.Vector3(...to).sub(a), length = d.length();
  const g = new THREE.CylinderGeometry(thin, thick, length, sides, 1, true).translate(0, length / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate(a.x, a.y, a.z);
  return solid(g, colour);
};

// A boulder or clipped crown: a ball pushed in and out, smooth but rough, with flattened
// sides and dark cracks.
function lump([sx, sy, sz], detail, rough, sides, colour, seed) {
  const ball = new THREE.IcosahedronGeometry(1, detail);
  ball.deleteAttribute('uv');
  ball.deleteAttribute('normal');
  const g = mergeVertices(ball), at = g.attributes.position, bump = valueNoise(seed), random = rng(seed), values = [];
  const grain = (v, k) => (fbm(bump, ((v.x * .23 + v.y * .31) * k + 9) % 1, ((v.z * .29 - v.y * .17) * k + 9) % 1, 6, 6, 3) - .5);
  const flats = Array.from({ length: sides }, () => ({ n: new THREE.Vector3(random() - .5, random() - .5, random() - .5).normalize(), d: .66 + random() * .2 }));
  const v = new THREE.Vector3(), base = linear(colour);
  for (let i = 0; i < at.count; i++) {
    v.fromBufferAttribute(at, i);
    for (const { n, d } of flats) v.addScaledVector(n, -Math.max(0, v.dot(n) - d) * .9);
    const crack = sides && smooth(.05, 0, Math.abs(grain(v, 1.7))), mottle = 1 + grain(v, 3.1) * .9;
    v.multiplyScalar(1 + grain(v, 1) * rough + grain(v, 3.7) * rough * .35 - crack * .05);
    at.setXYZ(i, v.x * sx, v.y * sy, v.z * sz);
    values.push(...base.map((c) => c * mottle * (1 - crack * .6)));
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(values, 3));
  g.computeVertexNormals();
  return g.toNonIndexed();
}

const round = BEDS.find((bed) => bed.id === 'round'), island = BEDS.find((bed) => bed.id === 'island');
const centre = ({ points }) => [0, 1].map((k) => points.reduce((sum, p) => sum + p[k], 0) / points.length);
const BARK = '#857f75';
// Half sizes, offset from the middle of the round bed, how far each sinks, its lean and its tone.
const BOULDERS = [
  [[.8, .72, .55], 0, -.1, .62, .18, -.22, '#5e5349'],
  [[.66, .46, .5], .95, .35, .38, -.1, .55, '#524941'],
  [[.68, .66, .5], .15, 1.3, .52, .12, -.5, '#6b6056'],
  [[.56, .5, .46], .45, -1.2, .42, -.35, .12, '#584e45'],
];

// A frangipani: a short thick trunk that forks three times into blunt grey limbs. Returns
// the tips where the leaf rosettes sit.
function frangipani(parts, x, z, size, seed) {
  const random = rng(seed), base = gardenHeight(x, z) - .05, fork = [x, base + .6 * size, z], tips = [];
  parts.push(rod([x, base, z], fork, .15 * size, .11 * size, BARK, 7));
  const grow = (from, turn, reach, rise, thick) => {
    const to = [from[0] + Math.sin(turn) * reach * size, from[1] + rise * size, from[2] + Math.cos(turn) * reach * size];
    parts.push(rod(from, to, thick * size, thick * .78 * size, BARK));
    return to;
  };
  for (let i = 0; i < 3; i++) {
    const turn = i * 2.094 + random(), limb = grow(fork, turn, .36 + random() * .22, .3 + random() * .4, .098);
    for (const side of [-.75, .75]) {
      const branch = grow(limb, turn + side, .26 + random() * .2, .18 + random() * .4, .07);
      for (const split of [-.9, .9]) tips.push(grow(branch, turn + side + split, .16 + random() * .18, .1 + random() * .34, .05));
    }
  }
  return tips;
}

// Boulders, frangipani, block planters, benches, bins and lamp posts share one matte mesh.
function furnishings(q) {
  const parts = [], rosettes = [], low = q.tier === 'low', [cx, cz] = centre(round), soil = gardenHeight(cx, cz);
  // Large dark rough boulders in the middle of the round bed.
  BOULDERS.forEach(([half, dx, dz, up, leanX, leanZ, colour], i) =>
    parts.push(lump(half, low ? 3 : 7, .55, 6, colour, 601 + i).rotateX(leanX).rotateZ(leanZ).rotateY(i * 1.7).translate(cx + dx, soil + up, cz + dz)));
  for (const [dx, dz, size, seed] of [[-1.2, -1.45, 1.35, 31], [-.3, 1.9, 1.15, 47], [-1.9, .9, .9, 53]]) rosettes.push(...frangipani(parts, cx + dx, cz + dz, size, seed));
  const [ix, iz] = centre(island);
  for (const [dx, dz, size, seed] of [[-4.6, -5, 1.1, 61], [1.4, 4.2, 1.2, 67]]) rosettes.push(...frangipani(parts, ix + dx, iz + dz, size, seed));
  PLANTERS.forEach(({ x, z, turn }, i) => {
    const box = [block(.86, .62, .86, 0, .31, 0, '#8f8b83'), block(.98, .08, .98, 0, .65, 0, '#a19d94'), block(.9, .1, .9, 0, .05, 0, '#5d594f'),
      lump([.25, .28, .25], low ? 1 : 3, .7, 0, '#33572a', 701 + i).translate(0, 1, 0)];
    parts.push(...box.map((g) => g.rotateY(turn).translate(x, 0, z)));
  });
  for (const { x, z, turn } of BENCHES) {
    const bench = [];
    for (const dz of [-.13, .04, .21]) bench.push(block(1.6, .045, .15, 0, .45, dz, '#9c3328'));
    for (const y of [.66, .82]) bench.push(block(1.6, .12, .045, 0, y, -.24, '#a33a2d'));
    for (const dx of [-.68, .68]) bench.push(block(.09, .43, .5, dx, .215, .03, '#6f6a61'), block(.09, .48, .07, dx, .66, -.28, '#6f6a61'));
    parts.push(...bench.map((g) => g.rotateY(turn).translate(x, .05, z)));
  }
  for (const { x, z } of BINS) {
    parts.push(solid(new THREE.CylinderGeometry(.27, .22, .72, 12).translate(x, .41, z), '#2f7a43'), solid(new THREE.CylinderGeometry(.3, .3, .08, 12).translate(x, .81, z), '#245f34'),
      solid(new THREE.CylinderGeometry(.14, .14, .02, 10).translate(x, .86, z), '#14231a'));
  }
  for (const { x, z } of POSTS) {
    parts.push(rod([x, 0, z], [x, 7, z], .1, .055, '#8b9095', 8), rod([x - .48, 6.9, z], [x + .48, 6.9, z], .035, .035, '#8b9095'),
      solid(new THREE.CylinderGeometry(.17, .2, gardenHeight(x, z) + .2, 10).translate(x, (gardenHeight(x, z) + .2) / 2, z), '#77736b'));
    for (const dx of [-.48, .48]) parts.push(block(.34, .11, .2, x + dx, 6.93, z, '#5c6166'));
  }
  for (const g of parts) g.deleteAttribute('uv');
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9 });
  return { rosettes, body: mesh(mergeGeometries(parts), weather(material), { name: 'star-garden-furnishings' }) };
}

// Triangles with a shade each corner, multiplied by the colour of each instance.
function blades(build) {
  const position = [], color = [];
  build((...corners) => { for (const [p, shade] of corners) { position.push(...p); color.push(...shade); } });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  g.computeVertexNormals();
  return g;
}

// A frangipani rosette: long leaves folded along a pale middle rib, drooping at the tip.
const rosette = (count) => blades((tri) => {
  const random = rng(911), dark = [.85, .85, .85], edge = [1.1, 1.1, 1.05], pale = [2.6, 2.1, 1.7];
  for (let i = 0; i < count; i++) {
    const turn = i * 2.4, lift = .55 - i / count * .7 + random() * .2, long = .8 + random() * .3, x = Math.sin(turn), z = Math.cos(turn);
    const at = (out, up, side = 0) => [(x * out + z * side) * long, up * long, (z * out - x * side) * long];
    const root = at(0, 0), mid = at(.55, lift * .55), tip = at(1, lift * .9 - .38), left = at(.56, lift * .55 + .07, -.14), right = at(.56, lift * .55 + .07, .14);
    tri([root, dark], [mid, edge], [left, dark]);
    tri([root, dark], [right, dark], [mid, edge]);
    tri([left, dark], [mid, edge], [tip, dark]);
    tri([mid, edge], [right, dark], [tip, dark]);
    tri([at(.08, .02, -.012), pale], [at(.08, .02, .012), pale], [at(.55, lift * .55 + .012), pale]);
    tri([at(.55, lift * .55 + .012, -.012), pale], [at(.55, lift * .55 + .012, .012), pale], [at(.94, lift * .86 - .33), pale]);
  }
});

// A tuft of thin arching strap leaves with pale edges.
const straps = (count) => blades((tri) => {
  const random = rng(577), green = [.8, .85, .7], pale = [1.45, 1.4, 1.15];
  for (let i = 0; i < count; i++) {
    const turn = i * 2.4 + random() * .4, lift = .5 + random() * .9, long = .7 + random() * .45, x = Math.sin(turn), z = Math.cos(turn);
    const at = (t, side) => [(x * t * .9 + z * side) * long, (lift * t - lift * .85 * t * t) * long * 1.5, (z * t * .9 - x * side) * long];
    let last = [at(0, -.025), at(0, 0), at(0, .025)];
    for (const [t, wide] of [[.35, .04], [.7, .032], [1, .002]]) {
      const next = [at(t, -wide), at(t, 0), at(t, wide)];
      for (const k of [0, 1]) {
        const a = k ? green : pale, b = k ? pale : green;
        tri([last[k], a], [last[k + 1], b], [next[k + 1], b]);
        tri([last[k], a], [next[k + 1], b], [next[k], a]);
      }
      last = next;
    }
  }
});

function leafy(name, geometry, spots, random) {
  const m = new THREE.InstancedMesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .72, side: THREE.DoubleSide }), spots.length), at = new THREE.Object3D();
  spots.forEach(({ x, y, z, s, colour }, i) => {
    at.position.set(x, y, z);
    at.rotation.set((random() - .5) * .3, random() * 6.283, (random() - .5) * .3);
    at.scale.setScalar(s);
    at.updateMatrix();
    m.setMatrixAt(i, at.matrix);
    m.setColorAt(i, new THREE.Color(colour));
  });
  return Object.assign(m, { name, castShadow: true, receiveShadow: true });
}

function foliage(q, rosettes) {
  const random = rng(2903), [cx, cz] = centre(round), low = q.tier === 'low';
  const crowns = rosettes.map(([x, y, z]) => ({ x, y, z, s: .5 + random() * .16, colour: ['#305a2c', '#3c6a30', '#4a7836'][Math.floor(random() * 3)] }));
  PLANTERS.forEach(({ x, z }) => {
    for (let i = 0; i < (low ? 3 : 14); i++) {
      const turn = i * 2.4, up = random() - .35, r = .25 * Math.sqrt(1 - up * up);
      crowns.push({ x: x + Math.sin(turn) * r, y: 1 + up * .34, z: z + Math.cos(turn) * r, s: .22, colour: ['#3f6a2e', '#4d7a34', '#5a8a3c'][i % 3] });
    }
  });
  const rim = low ? 18 : 46, tufts = Array.from({ length: rim }, (_, i) => {
    const turn = (i + random() * .5) / rim * 6.283, r = 2.55 + random() * .65, x = cx + Math.sin(turn) * r, z = cz + Math.cos(turn) * r;
    return { x, y: gardenHeight(x, z), z, s: .55 + random() * .22, colour: ['#9fb04a', '#8a9e3e', '#b4bf5c', '#76903a'][i % 4] };
  });
  return [leafy('star-garden-rosettes', rosette(low ? 8 : 12), crowns, random), leafy('star-garden-straps', straps(low ? 9 : 16), tufts, random)];
}

function lampHeads() {
  const heads = POSTS.flatMap(({ x, z }) => [-.48, .48].map((dx) => new THREE.BoxGeometry(.28, .035, .16).translate(x + dx, 6.86, z)));
  const material = glowAtNight(new THREE.MeshStandardMaterial({ color: '#e9edf0', emissive: '#eef4ff' }), 6, .15);
  return mesh(mergeGeometries(heads), material, { name: 'star-garden-lamps', cast: false });
}

const wall = ([ax, az], [bx, bz], half) => {
  const length = Math.hypot(bx - ax, bz - az);
  return { x: (ax + bx) / 2, z: (az + bz) / 2, hu: length / 2, hv: half, ux: (bx - ax) / length, uz: (bz - az) / length };
};

const square = ({ x, z, turn }, hu, hv, maxY) => ({ x, z, hu, hv, ux: Math.cos(turn), uz: -Math.sin(turn), maxY });

// Bed edges that stand too high to step onto. A stretch of one height is one box.
const tallEdges = () => BEDS.flatMap((bed) => bed.points.flatMap((a, i) => {
  const b = bed.points[(i + 1) % bed.points.length], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / .5);
  const at = (k) => [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n];
  const heights = Array.from({ length: n }, (_, k) => wallTop(bed, ...at(k + .5)));
  const runs = [];
  for (let from = 0, to = 1; from < n; from = to++) {
    while (to < n && Math.abs(heights[to] - heights[from]) < .02) to++;
    if (heights[from] > .6) runs.push({ ...wall(at(from), at(to), .11), maxY: Math.max(...heights.slice(from, to)) });
  }
  return runs;
}));

export const gardenColliders = () => ({
  kerbs: BEDS.flatMap(({ points }) => points.map((a, i) => ({ ...wall(a, points[(i + 1) % points.length], .11), maxY: BED_RIM }))),
  obbs: [
    ...HEDGES.flatMap((line) => line.slice(1).map((b, i) => ({ ...wall(line[i], b, HEDGE.half), maxY: HEDGE.height }))),
    ...tallEdges(),
    ...PLANTERS.map((p) => square(p, .49, .49, 1.4)),
    ...BENCHES.map((p) => ({ ...square(p, .8, .28, .5), surface: true })),
    ...BINS.map((p) => square(p, .3, .3, .9)),
    ...POSTS.map((p) => square({ ...p, turn: 0 }, .2, .2, 7)),
  ],
});

// Returns the lamp heads for the light pool.
export function buildStarGarden(scene, tex, q, obbs, kerbs) {
  const { body, rosettes } = furnishings(q);
  scene.add(paving(tex, q), leaves(q), lawns(tex), walls(tex, q), body, ...foliage(q, rosettes), lampHeads());
  const colliders = gardenColliders();
  obbs.push(...colliders.obbs);
  kerbs.push(...colliders.kerbs);
  return POSTS.map(({ x, z }) => ({ x, y: 6.8, z, kind: 'street' }));
}
