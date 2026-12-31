import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { concreteMaterial, glowAtNight, mesh } from './materials.js';
import { weather } from './weather.js';
import { valueNoise, fbm, canvasTexture, makeCanvas } from './textures.js';
import { tinted } from './slope-foot.js';
import { rng } from './rng.js';
import { BARE, BEDS, BED_RIM, BENCHES, BINS, HEDGE, HEDGES, PLANTERS, POSTS, STAR, TALL, gardenHeight, inside, moundHeight, toEdge } from './garden-site.js';

// Cuts a polygon into small tiles, so it can carry a mound or a change of colour.
function tiles(points, size, height, tone) {
  const xs = points.map((p) => p[0]), zs = points.map((p) => p[1]), position = [], color = [];
  const put = ([x, z]) => {
    position.push(x, height(x, z), z);
    color.push(...tone(x, z));
  };
  const cut = (shape, axis, limit, sign) => shape.flatMap((a, i) => {
    const b = shape[(i + 1) % shape.length], da = (a[axis] - limit) * sign, db = (b[axis] - limit) * sign, out = da >= 0 ? [a] : [];
    if (da >= 0 !== db >= 0) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
    return out;
  });
  for (let x = Math.min(...xs); x < Math.max(...xs); x += size) {
    const strip = cut(cut(points, 0, x, 1), 0, x + size, -1);
    if (strip.length < 3) continue;
    for (let z = Math.min(...zs); z < Math.max(...zs); z += size) {
      const cell = cut(cut(strip, 1, z, 1), 1, z + size, -1);
      if (cell.length < 3) continue;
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

// Square ribbed tiles, eight by eight in one drawing, each with its own shade.
function tilePicture() {
  const c = makeCanvas(256, 256), pen = c.getContext('2d'), random = rng(7719);
  pen.fillStyle = '#8f8a86';
  pen.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 64; i++) {
    const x = (i % 8) * 32, y = Math.floor(i / 8) * 32, v = Math.round(222 + random() * 33);
    pen.fillStyle = `rgb(${v},${v},${v})`;
    pen.fillRect(x + 1, y + 1, 31, 31);
    pen.fillStyle = 'rgba(60,50,45,.13)';
    for (let k = 4; k < 30; k += 5) pen.fillRect(x + k, y + 3, 2, 27);
  }
  return c;
}

// Pinkish red tiles, worn to grey cream mostly in the east, damp and dark along the walls.
function paving(tex, q) {
  const g = tiles(STAR, q.tier === 'low' ? 1.3 : .65, () => .05, (x, z) => {
    const wear = drift(x + 31, z - 17, 11) + .2 * smooth(-138, -112, x) + (drift(x, z, 3) - .5) * .25;
    const edge = Math.min(toEdge(STAR, x, z), ...BEDS.map((bed) => toEdge(bed.points, x, z)));
    const damp = smooth(.52, .66, drift(x - 8, z + 40, 14)) * .8 + (1 - smooth(.1, 1.1, edge)) * (.45 + drift(x, z + 9, 6));
    const tile = mix(linear('#c96b5f'), linear('#cfc3b0'), smooth(.65, .73, wear));
    return mix(tile, linear('#4a3a34'), Math.min(.6, damp * .5)).map((v) => v * (.96 + .28 * drift(x + 5, z + 5, 2.2)));
  });
  // One drawing covers 3.2 m, so a tile is 40 cm.
  const map = canvasTexture(tilePicture(), { aniso: tex.paving.map.anisotropy });
  const material = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: .85, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -10 });
  return mesh(scaleUV(g, 1 / 3.2), weather(material, { dust: 1.2 }), { name: 'star-garden-paving', cast: false });
}

// Dry leaves from the trees around, thickest along the kerbs.
function leaves(q) {
  const random = rng(4417), leaf = new THREE.PlaneGeometry(.1, .046, 2, 1).rotateX(-Math.PI / 2), spots = [], total = q.tier === 'low' ? 400 : 2200;
  for (const i of [1, 4]) leaf.attributes.position.setY(i, .012);
  leaf.computeVertexNormals();
  while (spots.length < total) {
    const x = -178 + random() * 72, z = 11 + random() * 68, near = BEDS.reduce((d, bed) => Math.min(d, toEdge(bed.points, x, z)), toEdge(STAR, x, z));
    if (inside(STAR, x, z) && !gardenHeight(x, z) && random() < .12 + .88 * Math.exp(-near * 1.8)) spots.push([x, z]);
  }
  const m = new THREE.InstancedMesh(leaf, new THREE.MeshStandardMaterial({ roughness: .9, side: THREE.DoubleSide }), total), at = new THREE.Object3D();
  spots.forEach(([x, z], i) => {
    at.position.set(x, .075, z);
    at.rotation.set((random() - .5) * .3, random() * 6.283, 0);
    at.scale.setScalar(.7 + random() * .9);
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

// A lumpy stone or clipped crown: a ball pushed in and out, one facet at a time.
function lump(x, y, z, sx, sy, sz, detail, rough, colours, seed) {
  const g = new THREE.IcosahedronGeometry(1, detail), at = g.attributes.position, bump = valueNoise(seed), values = [];
  const v = new THREE.Vector3();
  for (let i = 0; i < at.count; i++) {
    v.fromBufferAttribute(at, i);
    const n = fbm(bump, (v.x * .37 + v.y * .21 + 2) % 1, (v.z * .37 - v.y * .29 + 2) % 1, 6, 6, 3);
    v.multiplyScalar(1 + (n - .5) * rough * 2);
    at.setXYZ(i, v.x, v.y, v.z);
  }
  const random = rng(seed);
  for (let face = 0; face < at.count / 3; face++) {
    const c = linear(colours[Math.floor(random() * colours.length)]);
    for (let k = 0; k < 3; k++) values.push(...c);
  }
  g.computeVertexNormals();
  g.setAttribute('color', new THREE.Float32BufferAttribute(values, 3));
  g.scale(sx, sy, sz).translate(x, y, z);
  return g;
}

const round = BEDS.find((bed) => bed.id === 'round'), island = BEDS.find((bed) => bed.id === 'island');
const centre = ({ points }) => [0, 1].map((k) => points.reduce((sum, p) => sum + p[k], 0) / points.length);
const BARK = '#958f82', ROCKS = ['#5c5952', '#6a665d', '#514f4a', '#777267'], CLIPPED = ['#3f6a2e', '#4d7a34', '#355a28', '#5a8a3c'];

// A frangipani: a short thick trunk that forks twice into bare blunt limbs. Returns the tips
// where the leaf rosettes sit.
function frangipani(parts, x, z, size, seed) {
  const random = rng(seed), base = gardenHeight(x, z) - .05, fork = [x, base + .7 * size, z], tips = [];
  parts.push(rod([x, base, z], fork, .13 * size, .1 * size, BARK, 8));
  for (let i = 0; i < 3; i++) {
    const turn = i * 2.094 + random(), mid = [x + Math.sin(turn) * .55 * size, fork[1] + (.45 + random() * .3) * size, z + Math.cos(turn) * .55 * size];
    parts.push(rod(fork, mid, .085 * size, .062 * size, BARK));
    for (const side of [-.7, .7]) {
      const tip = [mid[0] + Math.sin(turn + side) * .42 * size, mid[1] + (.35 + random() * .35) * size, mid[2] + Math.cos(turn + side) * .42 * size];
      parts.push(rod(mid, tip, .056 * size, .042 * size, BARK));
      tips.push(tip, mid.map((v, k) => v + (tip[k] - v) * .55));
    }
  }
  return tips;
}

// Boulders, frangipani, block planters, benches, bins and lamp posts share one matte mesh.
function furnishings(q) {
  const parts = [], rosettes = [], low = q.tier === 'low', [cx, cz] = centre(round), soil = gardenHeight(cx, cz);
  // Large dark rough boulders in the middle of the round bed.
  [[0, .1, 1.15, .9, .8], [1.25, -.35, .7, .62, .75], [-1.15, .35, .8, .55, .6], [.15, -1.2, .6, .42, .5], [-.5, 1.25, .5, .34, .55]].forEach(([dx, dz, sx, sy, sz], i) =>
    parts.push(lump(cx + dx, soil + sy * .55, cz + dz, sx, sy, sz, low ? 1 : 3, .6, ROCKS, 601 + i)));
  for (const [dx, dz, size, seed] of [[-.9, -1, 1.35, 31], [1.5, .8, 1.15, 47], [-1.6, 1.1, .9, 53]]) rosettes.push(...frangipani(parts, cx + dx, cz + dz, size, seed));
  const [ix, iz] = centre(island);
  for (const [dx, dz, size, seed] of [[-4.6, -5, 1.1, 61], [1.4, 4.2, 1.2, 67]]) rosettes.push(...frangipani(parts, ix + dx, iz + dz, size, seed));
  PLANTERS.forEach(({ x, z, turn }, i) => {
    const box = [block(.86, .62, .86, 0, .31, 0, '#8f8b83'), block(.98, .08, .98, 0, .65, 0, '#a19d94'), block(.9, .1, .9, 0, .05, 0, '#5d594f'),
      lump(0, 1, 0, .34, .36, .34, low ? 1 : 3, .55, CLIPPED, 701 + i)];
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

// A tuft of bent strap leaves: the rosette of a frangipani, or a plant on the rim.
function tuft(blades) {
  const random = rng(911), position = [];
  for (let i = 0; i < blades; i++) {
    const turn = i * 2.4, lift = .25 + random() * .9, long = .75 + random() * .35, x = Math.sin(turn), z = Math.cos(turn), w = .12;
    const mid = [x * .55 * long, lift * .62 * long, z * .55 * long], end = [x * long, (lift * .9 - .3) * long, z * long];
    const left = [mid[0] + z * w, mid[1], mid[2] - x * w], right = [mid[0] - z * w, mid[1], mid[2] + x * w];
    position.push(0, 0, 0, ...right, ...left, ...left, ...right, ...end);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.computeVertexNormals();
  return g;
}

function foliage(q, rosettes) {
  const random = rng(2903), [cx, cz] = centre(round), low = q.tier === 'low';
  const spots = rosettes.map(([x, y, z]) => ({ x, y, z, s: .55 + random() * .18, colour: ['#3b6e30', '#4c8038', '#5d8f3e'][Math.floor(random() * 3)] }));
  const rim = low ? 18 : 46;
  for (let i = 0; i < rim; i++) {
    const turn = (i + random() * .5) / rim * 6.283, r = 2.55 + random() * .65, x = cx + Math.sin(turn) * r, z = cz + Math.cos(turn) * r;
    spots.push({ x, y: gardenHeight(x, z), z, s: .42 + random() * .2, colour: ['#aab878', '#97a963', '#bdc593', '#7f9650'][i % 4] });
  }
  PLANTERS.forEach(({ x, z }) => {
    for (let i = 0; i < (low ? 4 : 11); i++) {
      const turn = i * 2.4, up = random() - .35, r = .24 * Math.sqrt(1 - up * up);
      spots.push({ x: x + Math.sin(turn) * r, y: 1 + up * .34, z: z + Math.cos(turn) * r, s: .2, colour: ['#3f6a2e', '#4d7a34', '#5a8a3c'][i % 3] });
    }
  });
  const m = new THREE.InstancedMesh(tuft(low ? 9 : 16), new THREE.MeshStandardMaterial({ roughness: .75, side: THREE.DoubleSide }), spots.length), at = new THREE.Object3D();
  spots.forEach(({ x, y, z, s, colour }, i) => {
    at.position.set(x, y, z);
    at.rotation.set(0, random() * 6.283, 0);
    at.scale.setScalar(s);
    at.updateMatrix();
    m.setMatrixAt(i, at.matrix);
    m.setColorAt(i, new THREE.Color(colour));
  });
  return Object.assign(m, { name: 'star-garden-foliage', castShadow: true, receiveShadow: true });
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
  scene.add(paving(tex, q), leaves(q), lawns(tex), walls(tex, q), body, foliage(q, rosettes), lampHeads());
  const colliders = gardenColliders();
  obbs.push(...colliders.obbs);
  kerbs.push(...colliders.kerbs);
  return POSTS.map(({ x, z }) => ({ x, y: 6.8, z, kind: 'street' }));
}
