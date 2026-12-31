import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BIKE_YARD } from './nursing-site.js';
import { BIKE_COLOURS } from './details.js';
import { bikeMeshes, BIKE_PIVOTS } from './bikes.js';
import { standMatrix, vehicleBox } from './vehicles.js';
import { canvasMap } from './roadside-textures.js';
import { mesh, glowAtNight } from './materials.js';
import { rng } from './rng.js';

// Fence positions, the four metre opening and every size here are estimates from night
// photos of December 2026.
const FENCE = [[-178.6, 125, -178.6, 143], [-178.6, 147, -178.6, 167.5], [-178, 167.5, -108, 167.5]];
const TREES = [[-189, 128, .75], [-189, 151, .85], [-180, 163, .7]];
const LAMPS = [[-179.3, 133], [-179.3, 156.5], [-160, 166.9], [-128, 166.9]];
const RINGS = [[-179.5, 164.6], [-179.5, 165.9]];
const HEIGHT = 2;
// Side of one diamond-mesh texture tile. The wires stand about 6 cm apart.
const TILE = .085;
// Bikes left on the side stand keep their bars turned. One angle a kind, in radians.
// `front` picks the pieces of the far shape that steer, by the middle of each.
const STEER = {
  motorcycle: { turn: .42, front: (y, z) => z > .34 },
  scooter: { turn: -.34, front: (y, z) => (y > .9 && z > .34) || (y < .5 && z > .48) },
};
const DUST = new THREE.Color('#8f8270');

function paint(geometry, color) {
  const c = new THREE.Color(color), values = [];
  for (let i = 0; i < geometry.attributes.position.count; i++) values.push(c.r, c.g, c.b);
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(values, 3));
  return geometry;
}

const painted = (parts, name, roughness, options) =>
  mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness }), { name, ...options });

function yardMap(q) {
  const { x0, x1, z0, z1 } = BIKE_YARD, scale = q.tier === 'low' ? .5 : 1;
  return canvasMap(512 * scale, 2048 * scale, (c, r) => {
    const w = 512, h = 2048, px = w / (x1 - x0), pz = h / (z1 - z0);
    const blob = (x, y, rx, ry, color, alpha) => {
      c.globalAlpha = alpha;
      c.fillStyle = color;
      c.beginPath();
      for (let i = 0; i < 18; i++) {
        const a = i / 18 * Math.PI * 2, k = .6 + r() * .7;
        c.lineTo(x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k);
      }
      c.fill();
    };
    const specks = (x, y, rx, ry, n, colors) => {
      c.globalAlpha = .85;
      for (let i = 0; i < n; i++) {
        c.fillStyle = colors[Math.floor(r() * colors.length)];
        const size = 1 + r() * 2.6;
        c.fillRect(x + (r() - .5) * 2 * rx, y + (r() - .5) * 2 * ry, size, size * (.6 + r() * .6));
      }
    };
    c.scale(scale, scale);
    c.fillStyle = '#aeaba2';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) {
      c.globalAlpha = .35;
      c.fillStyle = ['#c4c1b7', '#989488', '#a8a093'][i % 3];
      c.fillRect(Math.floor(r() * 46) * 11.2, Math.floor(r() * 341) * 6, 11, 5.5);
    }
    // Zigzag joints: long wavy courses with staggered cross joints.
    c.globalAlpha = .7;
    c.strokeStyle = '#6f6b61';
    c.lineWidth = 1.3;
    c.beginPath();
    for (let row = 0; row * 6 < h; row++) {
      for (let k = 0; k * 5.6 <= w; k++) c[k ? 'lineTo' : 'moveTo'](k * 5.6, row * 6 + (k % 2) * 2.4);
      for (let x = (row % 2) * 5.6; x < w; x += 11.2) {
        c.moveTo(x, row * 6 + 1);
        c.lineTo(x, row * 6 + 7);
      }
    }
    c.stroke();
    for (let i = 0; i < 70; i++) blob(r() * w, r() * h, 15 + r() * 60, 20 + r() * 90, i % 2 ? '#77705f' : '#8d7760', .2);
    // Bare soil where pavers have gone: the west edge, the south end, under trees and a few holes.
    const bare = [];
    for (let y = 0; y < h; y += 55) bare.push([r() * 16, y, 24 + r() * 34, 45]);
    for (let x = 0; x < w; x += 50) bare.push([x, h - r() * 40, 45, 30 + r() * 55]);
    for (const [x, z] of TREES) bare.push([(x - x0) * px, (z - z0) * pz, 55, 60]);
    for (let i = 0; i < 9; i++) bare.push([60 + r() * (w - 80), r() * h, 14 + r() * 34, 18 + r() * 50]);
    for (const [x, y, rx, ry] of bare) {
      blob(x, y, rx * 1.25, ry * 1.25, '#857460', .6);
      blob(x, y, rx, ry, '#80614a', .95);
      specks(x, y, rx, ry, Math.round(rx * ry / 14), ['#b7aa93', '#5f4a39', '#a18a6c', '#d0c8b6']);
    }
    c.globalAlpha = .8;
    c.strokeStyle = '#a5935f';
    c.lineWidth = 1.2;
    c.beginPath();
    for (const [x, y, rx, ry] of bare) for (let i = 0; i < rx * ry / 45; i++) {
      const gx = x + (r() - .5) * rx * 1.8, gy = y + (r() - .5) * ry * 1.8;
      c.moveTo(gx, gy);
      c.lineTo(gx + (r() - .5) * 12, gy + (r() - .5) * 12);
    }
    c.stroke();
    c.globalAlpha = 1;
  }, 19613, { repeat: false });
}

// Each mip level is drawn afresh, so thin wires neither turn solid nor vanish with distance.
function chainMap() {
  const level = (size, width) => {
    const data = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const wire = width && ((x + y) % size < width || (x - y + size) % size < width);
      data.set([72, 104, 78, wire ? 255 : 0], (y * size + x) * 4);
    }
    return { data, width: size, height: size };
  };
  const mipmaps = [level(64, 4), level(32, 2), level(16, 1), level(8, 1), level(4, 1), level(2, 0), level(1, 0)];
  const map = new THREE.DataTexture(mipmaps[0].data, 64, 64, THREE.RGBAFormat);
  map.mipmaps = mipmaps;
  map.generateMipmaps = false;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}

function fence(scene, obbs, steel) {
  const screens = [], sides = 8;
  for (const [x0, z0, x1, z1] of FENCE) {
    const length = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / length, uz = (z1 - z0) / length;
    const x = (x0 + x1) / 2, z = (z0 + z1) / 2, yaw = Math.atan2(-uz, ux);
    const screen = new THREE.PlaneGeometry(length, HEIGHT - .1), uv = screen.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * length / TILE, uv.getY(i) * (HEIGHT - .1) / TILE);
    screens.push(screen.rotateY(yaw).translate(x, HEIGHT / 2 + .03, z));
    for (const [y, r] of [[HEIGHT, .028], [.12, .012]]) {
      steel.push(paint(new THREE.CylinderGeometry(r, r, length, 6, 1, true).rotateZ(Math.PI / 2).rotateY(yaw).translate(x, y, z), '#244f31'));
    }
    const n = Math.ceil(length / 2.8);
    for (let i = 0; i <= n; i++) {
      steel.push(paint(new THREE.CylinderGeometry(.048, .048, HEIGHT + .08, sides).translate(x0 + ux * length * i / n, (HEIGHT + .08) / 2, z0 + uz * length * i / n), '#244f31'));
    }
    obbs.push({ x, z, hu: length / 2, hv: .09, ux, uz, maxY: HEIGHT });
  }
  const map = chainMap();
  scene.add(mesh(mergeGeometries(screens), new THREE.MeshStandardMaterial({ map, alphaTest: .5, side: THREE.DoubleSide, roughness: .8 }), { name: 'bike-yard-fence-mesh', cast: false }));
}

// A white cloth thrown over the top rail of the east fence.
function cloth(scene) {
  // Each row is [distance from the rail towards the yard, height].
  const profile = [[-.07, 1.5], [-.065, 1.78], [-.05, 1.99], [0, 2.045], [.05, 1.99], [.075, 1.7], [.085, 1.35], [.09, 1.02]];
  const sheet = new THREE.PlaneGeometry(1, 1, 16, profile.length - 1), shades = [], at = sheet.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const u = i % 17 / 16, v = Math.floor(i / 17), [out, y] = profile[v], hang = Math.max(0, 2.045 - y);
    const wave = Math.sin(u * 19), fold = wave * .075 * Math.min(1, hang * 1.6), shade = 1 - (1 - wave) * .13 * Math.min(1, hang * 3);
    const hem = v === profile.length - 1 ? Math.sin(u * 11) * .05 - u * .12 : 0;
    shades.push(shade, shade, shade * .97);
    at.setXYZ(i, -178.6 - out - Math.sign(out) * Math.max(0, fold), y + hem, 153 + (u - .5) * (.72 - hang * .14));
  }
  sheet.setAttribute('color', new THREE.Float32BufferAttribute(shades, 3));
  sheet.computeVertexNormals();
  scene.add(mesh(sheet, new THREE.MeshStandardMaterial({ color: '#dedcd2', vertexColors: true, side: THREE.DoubleSide, roughness: 1 }), { name: 'bike-yard-cloth' }));
}

// Snaps a bike's far shape to a grid of `cell` metres and drops the triangles that close
// up. The copies never move, so the whole yard costs a few draw calls and no work per frame.
function thinned(geometry, cell, mirrors) {
  const at = geometry.attributes.position;
  const spots = new Map(), faces = new Set(), keep = [], points = [];
  for (let t = 0; t < at.count; t += 3) {
    // Mirror stalks are thinner than the grid, so the handlebars and above stay whole.
    // Without mirrors, their glass goes too, or it would float.
    const bottom = Math.min(at.getY(t), at.getY(t + 1), at.getY(t + 2)), high = mirrors && bottom > .96;
    if (!mirrors && bottom > 1.06) continue;
    const keys = [0, 1, 2].map((k) => {
      const p = [at.getX(t + k), at.getY(t + k), at.getZ(t + k)], key = p.map((v) => (high ? v.toFixed(4) : Math.round(v / cell))).join();
      if (!spots.has(key)) spots.set(key, p);
      return key;
    });
    const face = [...keys].sort().join('|');
    if (new Set(keys).size < 3 || faces.has(face)) continue;
    faces.add(face);
    keep.push(t, t + 1, t + 2);
    points.push(...keys.flatMap((key) => spots.get(key)));
  }
  const out = new THREE.BufferGeometry();
  for (const [name, { array, itemSize, normalized }] of Object.entries(geometry.attributes)) {
    const values = new array.constructor(keep.length * itemSize);
    keep.forEach((from, to) => values.set(array.subarray(from * itemSize, (from + 1) * itemSize), to * itemSize));
    out.setAttribute(name, new THREE.BufferAttribute(values, itemSize, normalized));
  }
  out.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  return out;
}

// Turns the separate pieces of the front end about the leaning steering head.
function steered(geometry, kind) {
  const out = geometry.clone(), at = out.attributes.position, { turn, front } = STEER[kind], { steer, rake } = BIKE_PIVOTS[kind];
  const ids = new Map(), parent = [], corner = [];
  const find = (i) => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]];
    return i;
  };
  // Corners in the same spot join their triangles into one piece.
  for (let i = 0; i < at.count; i++) {
    const key = [at.getX(i), at.getY(i), at.getZ(i)].map((v) => v.toFixed(4)).join();
    if (!ids.has(key)) ids.set(key, parent.push(parent.length) - 1);
    corner.push(ids.get(key));
    if (i % 3) parent[find(corner[i])] = find(corner[i - i % 3]);
  }
  const pieces = new Map();
  for (let i = 0; i < at.count; i++) {
    const id = find(corner[i]), y = at.getY(i), z = at.getZ(i);
    const piece = pieces.get(id) ?? pieces.set(id, { lo: [y, z], hi: [y, z] }).get(id);
    piece.lo = [Math.min(piece.lo[0], y), Math.min(piece.lo[1], z)];
    piece.hi = [Math.max(piece.hi[0], y), Math.max(piece.hi[1], z)];
  }
  const axis = new THREE.Vector3(0, Math.cos(rake), -Math.sin(rake)), pivot = new THREE.Vector3(...steer);
  const spin = new THREE.Quaternion().setFromAxisAngle(axis, turn), p = new THREE.Vector3(), normal = out.attributes.normal;
  for (let i = 0; i < at.count; i++) {
    const { lo, hi } = pieces.get(find(corner[i]));
    if (!front((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2)) continue;
    p.fromBufferAttribute(at, i).sub(pivot).applyQuaternion(spin).add(pivot);
    at.setXYZ(i, p.x, p.y, p.z);
    p.fromBufferAttribute(normal, i).applyQuaternion(spin);
    normal.setXYZ(i, p.x, p.y, p.z);
  }
  return out;
}

function bikes(scene, q, obbs) {
  const random = rng(19612), hue = rng(19615), age = rng(19616), low = q.tier === 'low', bays = { motorcycle: [], scooter: [] };
  const park = (x, z, heading) => {
    const kind = random() < .4 ? 'scooter' : 'motorcycle';
    const color = BIKE_COLOURS[Math.floor(hue() * BIKE_COLOURS.length)];
    // The draw below keeps every bike in its place. Lean and dust have their own.
    random();
    // A few stand nearly upright on the centre stand.
    const lean = age() < .18 ? (age() - .5) * .04 : -.08 - age() * .12;
    bays[kind].push({ x, y: .05, z, heading, color, lean, dust: age() ** 1.5 });
  };
  // Two loose rows, nosed away from the aisle between them. The low tier keeps every other
  // bike, because a coarser shape loses its tyres.
  let n = 0;
  for (const [x, heading, gaps] of [[-187.3, -Math.PI / 2, [[147.6, 153.4]]], [-181.6, Math.PI / 2, [[140, 149.5]]]]) {
    for (let z = 130.2; z < 160.5; z += 1.3 + random() * .35) {
      if (gaps.some(([a, b]) => z > a && z < b) || random() < .12) continue;
      const px = x + (random() - .5) * .45, turn = heading + (random() - .5) * .3;
      if (low && n++ % 2) continue;
      park(px, z, turn);
    }
  }
  park(-184.1, 127.2, .5);
  park(-182.6, 162.2, -2.2);
  for (const [kind, list] of Object.entries(bays)) {
    for (const [i, batch] of bikeMeshes(kind, list.length, { far: true }).entries()) {
      batch.geometry = thinned(steered(batch.geometry, kind), low ? .052 : .044, !low);
      list.forEach((bike, k) => {
        batch.setMatrixAt(k, standMatrix(kind, bike, bike.lean));
        // Road dust fades the paint and browns the black parts.
        const { dust } = bike;
        batch.setColorAt(k, i ? new THREE.Color().setRGB(1 + dust * .9, 1 + dust * .65, 1 + dust * .3) : new THREE.Color(bike.color).lerp(DUST, dust * .55));
      });
      batch.name = `bike-yard-${kind}-${i ? 'trim' : 'paint'}`;
      batch.castShadow = !low;
      batch.receiveShadow = true;
      scene.add(batch);
    }
    for (const bike of list) obbs.push(vehicleBox(kind, bike));
  }
}

// White mushroom lamps on posts about half as high again as the fence.
function lamps(scene, obbs, lights, steel) {
  const caps = [];
  for (const [x, z] of LAMPS) {
    steel.push(paint(new THREE.CylinderGeometry(.04, .055, 2.85, 8).translate(x, 1.425, z), '#b9bdb6'));
    caps.push(new THREE.SphereGeometry(.27, 12, 3, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, .65, 1).translate(x, 2.86, z));
    caps.push(new THREE.CylinderGeometry(.27, .1, .07, 12).translate(x, 2.825, z));
    obbs.push({ x, z, hu: .08, hv: .08, ux: 1, uz: 0, maxY: 3 });
  }
  for (const [x, z] of LAMPS.slice(1, 3)) lights.push({ x, y: 2.8, z, kind: 'street' });
  scene.add(mesh(mergeGeometries(caps), glowAtNight(new THREE.MeshStandardMaterial({ color: '#efeee6', emissive: '#fff0cd', roughness: .5 }), 3), { name: 'bike-yard-lamp-caps', cast: false }));
}

function concrete(scene, obbs) {
  const parts = [];
  for (const [x, z] of RINGS) {
    const wall = [[.36, 0], [.46, 0], [.46, .34], [.36, .34], [.36, .12]].map(([r, y]) => new THREE.Vector2(r, y));
    parts.push(paint(new THREE.LatheGeometry(wall, 16).translate(x, .05, z), '#6c7a66'));
    parts.push(paint(new THREE.CircleGeometry(.37, 16).rotateX(-Math.PI / 2).translate(x, .17, z), '#6b533f'));
    obbs.push({ x, z, hu: .46, hv: .46, ux: 1, uz: 0, maxY: .39, surface: true });
  }
  // The kerb along the south edge, in two metre stones of slightly different greys.
  const west = BIKE_YARD.x0, east = -108;
  for (let x = west, i = 0; x < east; x += 2, i++) {
    parts.push(paint(new THREE.BoxGeometry(1.97, .17, .3).translate(x + 1, .085, 168.15), ['#a5a298', '#98968d', '#b0ab9e'][i % 3]));
  }
  obbs.push({ x: (west + east) / 2, z: 168.15, hu: (east - west) / 2, hv: .15, ux: 1, uz: 0, maxY: .17, surface: true });
  scene.add(painted(parts, 'bike-yard-concrete', 1));
}

// Tufts of dry and green grass along the dirt edges and in the planters.
function tufts(scene, q) {
  if (q.tier === 'low') return;
  const random = rng(19614), parts = [];
  const tuft = (x, y, z, size) => {
    const color = ['#a1905a', '#b3a36e', '#7d8346', '#5f7438'][Math.floor(random() * 4)];
    for (let i = 0; i < 7; i++) {
      const blade = new THREE.BufferGeometry(), a = random() * Math.PI * 2, reach = size * (.3 + random());
      const bx = x + (random() - .5) * size, bz = z + (random() - .5) * size, side = .012;
      blade.setAttribute('position', new THREE.Float32BufferAttribute([
        bx - Math.sin(a) * side, y, bz + Math.cos(a) * side,
        bx + Math.sin(a) * side, y, bz - Math.cos(a) * side,
        bx + Math.cos(a) * reach, y + size * (.5 + random() * .7), bz + Math.sin(a) * reach,
      ], 3));
      blade.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
      parts.push(paint(blade, color));
    }
  };
  const clumps = (n, x, z, dx, dz, size) => {
    for (let i = 0; i < n; i++) tuft(x + (random() - .5) * dx, .05, z + (random() - .5) * dz, size * (.6 + random() * .8));
  };
  clumps(60, -189.6, 145.5, .7, 40, .15);
  clumps(45, -184.5, 165.3, 10, 1.3, .16);
  clumps(30, -178.95, 156, .35, 22, .11);
  clumps(60, -143, 167.9, 70, .25, .12);
  for (let i = 0; i < 4; i++) tuft(RINGS[0][0] + (i % 2 - .5) * .25, .17, RINGS[0][1] + (i > 1 ? .12 : -.12), .2);
  const grass = painted(parts, 'bike-yard-tufts', 1, { cast: false });
  grass.material.side = THREE.DoubleSide;
  scene.add(grass);
}

export function buildBikeYard(scene, tex, q, { obbs, lamps: lights }) {
  const { x0, x1, z0, z1 } = BIKE_YARD, map = yardMap(q), steel = [];
  const ground = new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, .051, (z0 + z1) / 2);
  scene.add(mesh(ground, new THREE.MeshStandardMaterial({ map, color: map ? '#ffffff' : '#a6a399', roughness: 1, polygonOffset: true, polygonOffsetFactor: -5 }), { name: 'bike-yard-paving', cast: false }));
  fence(scene, obbs, steel);
  cloth(scene);
  bikes(scene, q, obbs);
  lamps(scene, obbs, lights, steel);
  scene.add(painted(steel, 'bike-yard-steel', .7));
  concrete(scene, obbs);
  tufts(scene, q);
}

export const plantBikeYard = () => ({
  trees: TREES.map(([x, z, s], i) => ({ x, z, s, rot: i * 2 })),
  trunks: TREES.map(([x, z]) => ({ x, z, r: .2 })),
  shrubs: [],
});
