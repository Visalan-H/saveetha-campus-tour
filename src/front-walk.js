import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { openBox, rod as bar } from './geometry.js';
import { concreteMaterial, mesh, glowAtNight } from './materials.js';
import { canvasMap } from './roadside-textures.js';
import { roadSurface, soft, grained } from './hostel-road.js';
import { rng } from './rng.js';
import { FRONT_WALK as W, FRONT_TREES, FRONT_PALMS, frontWalkSpans } from './site.js';

// The front road, the covered walk on its west side and the narrow arcade on its east, from
// December 2026 night photos. Lamp glare falsifies colour there, so the daylight colours are
// estimates, and so is every size.
const BLUE = '#2f5f8c', GOLD = '#c79a45', CREAM = '#d6c194', PALE = '#c9c2b2', TERRACOTTA = '#a9482f';
const COLUMN_H = 3.2, BEAM_H = .5, EAVE = W.lift + COLUMN_H + BEAM_H, RISE = .85, BAY = 5.5;
const ROWS = [W.west + .35, W.east - .35];
const { road: ROAD, arcade: A, crossing: CROSSING } = W;
const WAYS = [A.library, A.door];
// The stretches of `from` to `to` left between the gaps, which run in order.
const around = (from, to, gaps) => [from, ...gaps.flat(), to].flatMap((v, i, all) => i % 2 ? [] : [[v, all[i + 1]]]);
const ARCADE_SPANS = around(W.from, W.to, WAYS);
const KERBS = [{ x: 39.85, gaps: [CROSSING] }, { x: 48.15, gaps: WAYS }];

// A coloured piece of a merged mesh. All share position, normal, uv and colour.
function tint(g, color) {
  const c = new THREE.Color(color), n = g.attributes.position.count;
  return g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat(), 3));
}
const block = (color, w, h, d, x, y, z) => tint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), color);
const rod = (color, from, to, r0, r1 = r0, sides = 6) => tint(bar(from, to, r0, sides, r1), color);
// A square post without its hidden ends.
const post = (...of) => openBox(block(...of), 2, 3);

function instances(geometry, material, spots, name, cast = true) {
  const m = new THREE.InstancedMesh(geometry, material, spots.length), at = new THREE.Matrix4(), turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), size = new THREE.Vector3();
  spots.forEach((p, i) => {
    m.setMatrixAt(i, at.compose(new THREE.Vector3(p.x, p.y, p.z), turn.setFromAxisAngle(up, p.yaw ?? 0), size.setScalar(p.s ?? 1)));
    if (p.color) m.setColorAt(i, new THREE.Color(p.color));
  });
  m.castShadow = cast;
  m.receiveShadow = true;
  m.name = name;
  m.computeBoundingSphere();
  return m;
}

// Column places along one span, evenly shared.
function stations([from, to], step = BAY) {
  const a = from + .25, b = to - .25, n = Math.max(1, Math.round((b - a) / step));
  return Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);
}

// Blue shaft with gold edges and a gold scrolled capital (8846 to 8856).
function column(detail) {
  const parts = [block(CREAM, .46, .16, .46, 0, .08, 0), post(BLUE, .38, .5, .38, 0, .41, 0), block(GOLD, .44, .07, .44, 0, .69, 0), post(BLUE, .26, 2.02, .26, 0, 1.73, 0)];
  for (const x of [-.13, .13]) for (const z of [-.13, .13]) parts.push(post(GOLD, .045, 2.02, .045, x, 1.73, z));
  parts.push(block(GOLD, .32, .08, .32, 0, 2.78, 0));
  parts.push(tint(new THREE.CylinderGeometry(.3, .17, .3, 8).translate(0, 2.97, 0), GOLD), block(GOLD, .56, .08, .56, 0, COLUMN_H - .04, 0));
  if (detail) for (const x of [-.22, .22]) for (const z of [-.22, .22]) {
    parts.push(tint(new THREE.TorusGeometry(.065, .03, 3, 6).rotateY(Math.atan2(x, z) + Math.PI / 2).translate(x, 3.04, z), GOLD));
  }
  // A gold rosette on the beam above, seen from both sides.
  for (const side of [-1, 1]) parts.push(tint(new THREE.CylinderGeometry(.17, .17, .04, 8).rotateZ(Math.PI / 2).translate(side * .15, COLUMN_H + .25, 0), GOLD));
  return mergeGeometries(parts);
}

// A turned gold baluster. Low quality keeps a plain square one.
function baluster(detail) {
  if (!detail) return post(GOLD, .11, .82, .11, 0, .41, 0);
  const profile = [[.05, 0], [.085, .3], [.035, .82]].map(([r, y]) => new THREE.Vector2(r, y));
  return tint(new THREE.LatheGeometry(profile, 4), GOLD);
}

function walk(paint, columns, balusters, obbs, space) {
  const railed = (x, from, to, y) => {
    paint.push(block(CREAM, .2, .1, to - from, x, y + .05, (from + to) / 2), block(GOLD, .16, .08, to - from, x, y + .97, (from + to) / 2));
    obbs.push({ x, z: (from + to) / 2, hu: .1, hv: (to - from) / 2, ux: 1, uz: 0 });
  };
  for (const span of frontWalkSpans()) for (const x of ROWS) {
    const at = stations(span);
    for (const [i, z] of at.entries()) {
      columns.push({ x, y: W.lift, z });
      obbs.push({ x, z, hu: .23, hv: .23, ux: 1, uz: 0 });
      if (!i) continue;
      const from = at[i - 1] + .23, to = z - .23, n = Math.floor((to - from) / space);
      railed(x, from, to, W.lift);
      for (let k = 0; k < n; k++) balusters.push({ x, y: W.lift + .1, z: from + (k + .5) * (to - from) / n });
    }
  }
  // The beam and roof run on over the crossing, held there by the columns at its edges.
  for (const x of ROWS) {
    const length = W.to - W.from, z = (W.from + W.to) / 2, y = W.lift + COLUMN_H;
    paint.push(block(BLUE, .24, BEAM_H, length, x, y + BEAM_H / 2, z), block(GOLD, .34, .08, length, x, y + .04, z), block(GOLD, .32, .06, length, x, y + BEAM_H - .03, z), block(GOLD, .27, .03, length, x, y + .15, z));
  }
}

// The arched white fabric, its ridge pipe and one curved light strip in each bay.
function roof(scene, detail) {
  const x0 = ROWS[0] - .25, x1 = ROWS[1] + .25, middle = (x0 + x1) / 2, half = (x1 - x0) / 2;
  const height = (x) => EAVE + RISE * (1 - ((x - middle) / half) ** 2);
  const bays = Math.round((W.to - W.from) / BAY), across = detail ? 12 : 6, along = detail ? 3 : 1, rows = bays * along;
  const g = new THREE.PlaneGeometry(x1 - x0, W.to - W.from, across, rows).rotateX(-Math.PI / 2).translate(middle, 0, (W.from + W.to) / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    // Between two ribs the fabric hangs a little.
    const t = (p.getZ(i) - W.from) / (W.to - W.from) * bays;
    p.setY(i, height(p.getX(i)) - .05 * Math.sin(Math.PI * (t - Math.floor(t))) ** 2);
  }
  g.computeVertexNormals();
  const fabric = new THREE.MeshStandardMaterial({ color: '#dedbd0', emissive: '#f2e6cf', roughness: .75, side: THREE.DoubleSide });
  scene.add(mesh(g, glowAtNight(fabric, .42, .14), { name: 'front-walk-roof' }));
  const arc = (z, y, r, sides) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => {
    const x = x0 + .1 + (x1 - x0 - .2) * i / 8;
    return new THREE.Vector3(x, height(x) + y, z);
  })), detail ? 16 : 8, r, sides);
  const strips = Array.from({ length: bays }, (_, i) => arc(W.from + (i + .5) * (W.to - W.from) / bays, -.11, .035, 4));
  const ribs = Array.from({ length: bays + 1 }, (_, i) => tint(arc(W.from + i * (W.to - W.from) / bays, -.05, .045, 4), '#bfbcb4'));
  const light = new THREE.MeshStandardMaterial({ color: '#d8d6ce', emissive: '#ffedbd', roughness: .5 });
  scene.add(mesh(mergeGeometries(strips), glowAtNight(light, 2.2, .06), { name: 'front-walk-lights', cast: false }));
  return [...ribs, rod('#b9b8b2', [middle, height(middle) - .13, W.from], [middle, height(middle) - .13, W.to], .06)];
}

// Terracotta slat benches on pale cast ends, their backs to the west balustrade.
function benches(paint, obbs) {
  const x = ROWS[0] + .65, y = W.lift;
  for (const z of [117, 126.5, 146, 154.5, 181, 190.5, 209, 218]) {
    for (const end of [-.78, .78]) paint.push(block(PALE, .56, .42, .13, x, y + .21, z + end), block(PALE, .13, .5, .13, x - .25, y + .62, z + end));
    for (const out of [-.14, .01, .16]) paint.push(block(TERRACOTTA, .12, .05, 1.7, x + out, y + .445, z));
    for (const up of [.6, .74, .88]) paint.push(block(TERRACOTTA, .05, .11, 1.7, x - .24, y + up, z));
    obbs.push({ x, z, hu: .28, hv: .85, ux: 1, uz: 0, maxY: y + .47, surface: true, seat: { faceX: 1, faceZ: 0, frontOnly: true } });
  }
}

// Cream and gold columns under a flat roof with a row of medallions on its edge (8857, 8858).
function arcade(paint, balusters, obbs, detail) {
  const posts = [A.west, A.east];
  for (const span of ARCADE_SPANS) {
    for (const [side, x] of posts.entries()) {
      const at = stations(span, 3.6);
      for (const [i, z] of at.entries()) {
        paint.push(block(CREAM, .36, .2, .36, x, .1, z), tint(new THREE.CylinderGeometry(.1, .13, 2.4, 6).translate(x, 1.4, z), side ? CREAM : GOLD), tint(new THREE.CylinderGeometry(.23, .11, .24, 6).translate(x, 2.72, z), GOLD), block(CREAM, .42, .1, .42, x, 2.89, z));
        obbs.push({ x, z, hu: .18, hv: .18, ux: 1, uz: 0 });
        // Only the road side is railed, so the forecourt behind stays open.
        if (side || !i) continue;
        const from = at[i - 1] + .18, to = z - .18, n = Math.floor((to - from) / (detail ? .38 : .46));
        paint.push(block(CREAM, .16, .09, to - from, x, .1, (from + to) / 2), block(CREAM, .14, .08, to - from, x, 1.02, (from + to) / 2));
        obbs.push({ x, z: (from + to) / 2, hu: .1, hv: (to - from) / 2, ux: 1, uz: 0 });
        for (let k = 0; k < n; k++) balusters.push({ x, y: .14, z: from + (k + .5) * (to - from) / n });
      }
    }
  }
  const length = W.to - W.from, z = (W.from + W.to) / 2, mid = (A.west + A.east) / 2;
  paint.push(block(CREAM, A.east - A.west + .6, .12, length, mid, 3.47, z));
  for (const x of posts) {
    paint.push(block('#b49b6c', .28, .42, length, x, 3.2, z), block(GOLD, .4, .07, length, x, 3, z), block(CREAM, .5, .09, length, x, 3.45, z));
  }
  for (let at = W.from + .5; at < W.to; at += detail ? 1 : 1.6) {
    paint.push(tint(new THREE.CylinderGeometry(.14, .14, .05, 6).rotateZ(Math.PI / 2).translate(A.west - .15, 3.2, at), CREAM), block('#8a6a35', .04, .09, .09, A.west - .18, 3.2, at));
  }
  // Notice boards in the bays, as plain colour blocks.
  for (const [at, w, color] of [[146, 1.3, '#8d2f62'], [177, 1.1, '#e4e2da'], [206.5, 1.2, '#2e5c9a'], [217.5, 1.4, '#e4e2da']]) {
    paint.push(block('#4c4a46', .07, 1.56, w + .1, A.east - .35, 1.55, at), block(color, .05, 1.46, w, A.east - .39, 1.55, at), block('#e2b63c', .02, .2, w * .8, A.east - .42, 1.2, at));
  }
}

// Painted peacocks stand round the foot of two royal palms (8849, 8857).
function peacock(paint, { x, z }) {
  const parts = [], feather = (angle, lean, length, y) => {
    const out = [Math.sin(angle), Math.cos(angle)];
    const g = new THREE.SphereGeometry(.5, 7, 5).scale(.3, length, .09).translate(0, length / 2, 0).rotateX(lean).rotateY(angle);
    parts.push(tint(g.translate(x + out[0] * .36, y, z + out[1] * .36), '#3f7a35'));
    const tip = [x + out[0] * (.4 + Math.sin(lean) * length * .8), y + Math.cos(lean) * length * .8, z + out[1] * (.4 + Math.sin(lean) * length * .8)];
    parts.push(tint(new THREE.SphereGeometry(.07, 6, 4).translate(...tip), '#d9802c'), tint(new THREE.SphereGeometry(.038, 5, 4).translate(tip[0] + out[0] * .055, tip[1], tip[2] + out[1] * .055), '#1f4f8f'));
  };
  for (let i = 0; i < 9; i++) feather(i * Math.PI * 2 / 9, .14 + .08 * (i % 2), 1.5 + .35 * (i % 3), .15);
  // Two birds face the road and the arcade.
  for (const side of [-1, 1]) {
    const bx = x + side * .55, blue = '#1d5b86';
    parts.push(tint(new THREE.SphereGeometry(.5, 9, 7).scale(.45, .55, .34).translate(bx, .62, z), blue));
    parts.push(rod(blue, [bx, .72, z], [bx + side * .12, 1.35, z], .09, .045), tint(new THREE.SphereGeometry(.075, 7, 5).translate(bx + side * .14, 1.39, z), blue), rod('#d8a33c', [bx + side * .19, 1.39, z], [bx + side * .3, 1.35, z], .025, .004));
  }
  // Waist high and more, as beside the road in 8857.
  for (const g of parts) paint.push(g.translate(-x, 0, -z).scale(1.3, 1.3, 1.3).translate(x, 0, z));
}

// Dark stone slabs in running bond, 1 m by 0.5 m, one drawing for every 4 m.
function slabs() {
  return canvasMap(512, 512, (c, r, w, h) => {
    c.fillStyle = '#8f8a80';
    c.fillRect(0, 0, w, h);
    for (let row = 0; row < 8; row++) for (let k = 0; k < 4; k++) {
      const x = (k + (row % 2) / 2) * w / 4, t = r() * 20;
      c.fillStyle = `rgb(${72 + t},${73 + t},${74 + t})`;
      for (const at of [x, x - w]) c.fillRect(at + 1, row * h / 8 + 1, w / 4 - 2, h / 8 - 2);
    }
    for (let i = 0; i < 150; i++) soft(c, r() * w, r() * h, 8 + r() * 40, 6 + r() * 30, i % 3 ? '30,30,30' : '160,150,130', .08 + r() * .08);
    for (let i = 0; i < 700; i++) {
      c.fillStyle = i % 9 ? 'rgba(20,20,20,.35)' : 'rgba(196,160,104,.8)';
      c.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2);
    }
  }, 4471);
}

// Flat ground with its drawing in world metres. `size` is the metres one drawing covers.
function slabTop(x0, x1, z0, z1, y, size) {
  const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, y, (z0 + z1) / 2);
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - size.x) / size.w, -(p.getZ(i) - ROAD.from) / size.d);
  return g;
}

function ground(scene, tex, q, paint, kerbs) {
  const west = 40, width = 8, length = ROAD.to - ROAD.from, size = { x: west, w: width, d: length };
  // Pale worn concrete with saw cuts. The arcade floor and the way across to the door share it.
  const concrete = [slabTop(west, west + width, ROAD.from, ROAD.to, .042, size), slabTop(A.west - .4, A.east + .5, W.from, W.to, .045, size),
    ...WAYS.map((way) => slabTop(48, A.west - .4, ...way, .044, size)), slabTop(W.west - 2, west, ...CROSSING, .046, size)];
  const road = new THREE.MeshStandardMaterial({ map: roadSurface(q, width, length, { line: false }), color: new THREE.Color('#f4f1ea').multiplyScalar(2.1), roughness: .93, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -12 });
  grained(road, tex, [2.4 / width, 2.4 / length], { depth: .15 });
  scene.add(mesh(mergeGeometries(concrete), road, { name: 'front-road', cast: false }));
  const tile = { x: 0, w: 4, d: 4 };
  const floor = frontWalkSpans().map(([a, b]) => slabTop(W.west, W.east, a, b, W.lift, tile));
  scene.add(mesh(mergeGeometries(floor), new THREE.MeshStandardMaterial({ map: slabs(), roughness: .5 }), { name: 'front-walk-floor', cast: false }));

  // Yellow and black painted blocks: the road kerbs and the edge of the raised floor.
  const painted = [], random = rng(4472);
  const run = (x0, z0, x1, z1, height, stop) => {
    const length = Math.hypot(x1 - x0, z1 - z0), n = Math.round(length / (q.tier === 'low' ? 1.1 : .85)), yaw = Math.atan2(x1 - x0, z1 - z0);
    for (let i = 0; i < n; i++) {
      const t = (i + .5) / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t;
      const color = new THREE.Color(i % 2 ? '#e3aa26' : '#232324').multiplyScalar(.85 + random() * .3);
      painted.push({ x, y: height / 2, z, yaw, color, size: [.26, height, length / n - .012] });
      if (stop) kerbs.push({ x, z, hu: .13, hv: length / n / 2, ux: 1, uz: 0, maxY: height });
    }
  };
  for (const { x, gaps } of KERBS) {
    for (const [from, to] of around(ROAD.from, 223, gaps)) run(x, from, x, to, .24, true);
  }
  for (const [from, to] of frontWalkSpans()) {
    for (const x of [W.west, W.east]) run(x, from, x, to, W.lift + .005, false);
    for (const z of [from, to]) run(W.west, z, W.east, z, W.lift + .005, false);
  }
  const unit = openBox(new THREE.BoxGeometry(), 3);
  const kerb = new THREE.InstancedMesh(unit, grained(new THREE.MeshStandardMaterial({ roughness: .8 }), tex, [.6, .6]), painted.length);
  const at = new THREE.Matrix4(), turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  painted.forEach((p, i) => {
    kerb.setMatrixAt(i, at.compose(new THREE.Vector3(p.x, p.y, p.z), turn.setFromAxisAngle(up, p.yaw), new THREE.Vector3(...p.size)));
    kerb.setColorAt(i, p.color);
  });
  kerb.receiveShadow = true;
  kerb.name = 'front-road-kerbs';
  kerb.computeBoundingSphere();
  scene.add(kerb);
  // Earth in the two planted beds.
  for (const [from, to] of [[ROAD.from, CROSSING[0]], [CROSSING[1], 223]]) paint.push(block('#4b3a29', 1.1, .09, to - from, 39.15, .045, (from + to) / 2));
  for (const [from, to] of around(ROAD.from, 223, WAYS)) paint.push(block('#4b3a29', 1.9, .1, to - from, 49.25, .05, (from + to) / 2));
}

// One tuft of spider plant: arching blades with a pale middle (8849, 8857).
function tuft(blades) {
  const random = rng(4473), parts = [];
  for (let i = 0; i < blades; i++) {
    const g = new THREE.PlaneGeometry(.05, 1, 1, 3), p = g.attributes.position, colors = [];
    const angle = i * 2.4, reach = .2 + random() * .24, lift = .22 + random() * .2;
    for (let k = 0; k < p.count; k++) {
      const t = p.getY(k) + .5, side = p.getX(k) * (1 - t * .85), out = t * reach;
      p.setXYZ(k, Math.sin(angle) * out + Math.cos(angle) * side, lift * Math.sin(t * 2.4), Math.cos(angle) * out - Math.sin(angle) * side);
      colors.push(...new THREE.Color(i % 3 ? '#5e8a34' : '#c3cc86').toArray());
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    g.computeVertexNormals();
    parts.push(g);
  }
  return mergeGeometries(parts);
}

// A leaning trunk that forks under the roof and passes through it.
function trunk() {
  const bark = '#584636';
  return mergeGeometries([rod(bark, [0, 0, 0], [.14, 2.3, .06], .17, .13, 8), rod(bark, [.14, 2.3, .06], [.2, 4.9, .1], .12, .08),
    rod(bark, [.1, 1.7, .04], [-.35, 3.5, -.25], .08, .06), rod(bark, [-.35, 3.5, -.25], [-.4, 4.8, -.5], .06, .045),
    block('#3b2f22', .8, .015, .8, 0, .008, 0)]);
}

export function buildFrontWalk(scene, tex, q, obbs, kerbs) {
  const detail = q.tier !== 'low', paint = [], columns = [], balusters = [];
  ground(scene, tex, q, paint, kerbs);
  walk(paint, columns, balusters, obbs, detail ? .34 : .42);
  paint.push(...roof(scene, detail));
  benches(paint, obbs);
  for (const { x, z, r } of [...FRONT_TREES, ...FRONT_PALMS]) obbs.push({ x, z, hu: r, hv: r, ux: 1, uz: 0 });
  arcade(paint, balusters, obbs, detail);
  for (const palm of FRONT_PALMS) if (palm.peacock) peacock(paint, palm);
  // A thin steel post and the speed board at the crossing (8855). Its words are left out.
  paint.push(rod('#c9c9c4', [ROWS[0], 0, (CROSSING[0] + CROSSING[1]) / 2], [ROWS[0], EAVE + .2, (CROSSING[0] + CROSSING[1]) / 2], .05));
  paint.push(block('#24549a', 1.7, .8, .06, 29.3, 1.1, CROSSING[0] + .4), tint(new THREE.CylinderGeometry(.27, .27, .02, 16).rotateX(Math.PI / 2).translate(29.3, 1.16, CROSSING[0] + .44), '#c23b2e'), tint(new THREE.CylinderGeometry(.19, .19, .02, 16).rotateX(Math.PI / 2).translate(29.3, 1.16, CROSSING[0] + .455), '#eeece4'));
  obbs.push({ x: ROWS[0], z: (CROSSING[0] + CROSSING[1]) / 2, hu: .06, hv: .06, ux: 1, uz: 0 }, { x: 29.3, z: CROSSING[0] + .4, hu: .85, hv: .08, ux: 1, uz: 0 });
  for (const x of [28.6, 30]) paint.push(rod('#c9a63a', [x, 0, CROSSING[0] + .4], [x, .75, CROSSING[0] + .4], .035));

  const painted = () => {
    const material = concreteMaterial(tex, '#ffffff', { paint: true, bumpScale: .04 });
    material.vertexColors = true;
    return material;
  };
  const gold = painted();
  gold.roughness = .55;
  scene.add(mesh(mergeGeometries(paint), painted(), { name: 'front-walk-paint' }));
  scene.add(instances(column(detail), gold, columns, 'front-walk-columns'));
  scene.add(instances(baluster(detail), gold, balusters, 'front-walk-balusters', false));
  const wood = grained(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95 }), tex, [.5, 1.2], { contrast: 3 });
  scene.add(instances(trunk(), wood, FRONT_TREES.map((t) => ({ x: t.x, y: W.lift, z: t.z, yaw: t.rot })), 'front-walk-trunks'));
  const random = rng(4474), plants = [], step = detail ? .65 : 1.2;
  for (let z = ROAD.from + .3; z < 222.7; z += step) {
    if (z > CROSSING[0] - .3 && z < CROSSING[1] + .3) continue;
    for (const x of [38.9, 39.4]) plants.push({ x: x + (random() - .5) * .25, y: .08, z: z + (random() - .5) * .2, yaw: random() * 6.28, s: (detail ? .95 : 1.3) + random() * .35 });
  }
  scene.add(instances(tuft(detail ? 7 : 5), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .7, side: THREE.DoubleSide }), plants, 'front-walk-spider-plants', false));
}
