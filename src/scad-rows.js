import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SCAD_PAVING, SCAD_ROWS, contextObb } from './site.js';
import { MeshBuilder, box, cap, prism } from './geometry.js';
import { concreteMaterial, mesh } from './materials.js';
import { boxes } from './south-hostel.js';
import { paneWindows } from './window-depth.js';
import { pavers } from './court-textures.js';
import { gardenSoil, SOIL_TILE } from './roadside-textures.js';
import { FrondBuilder, frondMaterial } from './court-weather.js';
import { rng } from './rng.js';

// The two rows of the architecture school. Three glazed floors fold in and out along the
// whole front, and three bare concrete floors stand back above a red terrace. The shape
// follows a 2022 drone photo of the south row. The white frames on the street follow a May
// 2026 video. Floor heights are typical, not measured. No photo shows the north side of
// the north row.
//
// Each row is drawn in its own frame: `s` runs along it, `t` across it towards the front.
const FLOOR = 4, TERRACE = 3 * FLOOR, OPEN = 3.5, ROOF = TERRACE + 3 * OPEN;
const BACK = -5, SETBACK = 4.4, BEAM = .9;
const WHITE = '#e4e4df', CHARCOAL = '#5b6062', GLASS = ['#2b3536', '#303b3b', '#263032', '#35403f'], BLINDS = ['#7d7e68', '#87866f', '#74765f'];

// One straight piece of wall from a to b. `u` runs along it and `out` away from the building.
function wall(a, b) {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / length, dt = (b[1] - a[1]) / length;
  const at = (u, out) => [a[0] + dx * u - dt * out, a[1] + dt * u + dx * out];
  const bar = (builder, u0, u1, y0, y1, out0, out1, { top = true, bottom = true, su = 3 } = {}) => {
    const corners = [at(u0, out0), at(u1, out0), at(u1, out1), at(u0, out1)];
    prism(builder, corners, y0, y1, { su, sv: su, skip: [0] });
    if (top) cap(builder, corners, y1, { su });
    if (bottom) cap(builder, corners, y0, { su, down: true });
  };
  return { length, at, bar, yaw: Math.atan2(-dt, dx) };
}

// The folded front of a row, from its west end to its east end. The points lie on the
// outer corners of the turned bays that stop a walker.
function foldedFront({ half, step, reach }) {
  const points = [[-half - reach + step / 2, 12]];
  for (let i = 0; i < 12; i++) {
    const s = -half + (i + .5) * step;
    points.push([s, 12 + reach]);
    if (i < 11) points.push([s + step / 2, 12 + reach - step / 2]);
  }
  points.push([half + reach - step / 2, 12]);
  return points;
}

// A floor between a folded edge and the straight back wall.
function floorPlate(builder, front, y, down = false) {
  for (let i = 0; i + 1 < front.length; i++) {
    const [a, b] = [front[i], front[i + 1]];
    cap(builder, [a, b, [b[0], BACK + .1], [a[0], BACK + .1]], y, { down });
  }
}

function glazedWall(row, a, b, frame, count, { blinds, plain }) {
  const { length, at, bar, yaw } = wall(a, b), { parts, random, detail } = row, bay = length / count;
  for (let f = 0; f <= 3; f++) bar(frame, -.1, length + .1, f ? f * FLOOR - .7 : 0, f ? f * FLOOR + (f < 3 ? .2 : 0) : .3, -.32, .02, { bottom: f > 0 });
  for (let k = 0; k <= count; k++) bar(frame, k * bay - .26, k * bay + .26, 0, TERRACE, -.32, .14, { bottom: false, top: false });
  for (let k = 0; k < count; k++) for (let f = 0; f < 3; f++) {
    const shut = !plain && random() < blinds, y0 = f * FLOOR + (f ? .2 : .3), y1 = (f + 1) * FLOOR - .7, wide = bay - .52;
    const [s, t] = at((k + .5) * bay, -.27), tones = shut ? BLINDS : GLASS;
    parts.panes.push({ at: [s, (y0 + y1) / 2, t], size: [wide, y1 - y0, .06], yaw, color: tones[Math.floor(random() * tones.length)] });
    if (!detail) continue;
    // Thin joints between the sheets of glass.
    const lights = Math.max(2, Math.round(wide / 1.3));
    for (let j = 1; j < lights; j++) {
      const u = k * bay + .26 + wide * j / lights;
      bar(parts.metal, u - .02, u + .02, y0, y1, -.24, -.2, { top: false, bottom: false });
    }
  }
}

// The terrace: a painted band along its edge, red tiles behind it and a stub post on
// every column.
function terrace({ parts, detail }, front) {
  for (let i = 0; i + 1 < front.length; i++) {
    const { length, bar } = wall(front[i], front[i + 1]);
    bar(parts.white, -.12, length + .12, TERRACE, TERRACE + .62, -.3, .2);
    for (const u of detail ? [0, length / 2] : [0]) bar(parts.concrete, u - .24, u + .24, TERRACE + .6, TERRACE + 1.15, -.42, .06, { bottom: false });
  }
  floorPlate(parts.deck, front, TERRACE + .12);
}

function openFloors(row, front) {
  const { parts, detail } = row, ends = [front[0], front.at(-1)];
  for (let level = 1; level <= 3; level++) {
    const y = TERRACE + level * OPEN;
    floorPlate(parts.concrete, front, y - .22, true);
    floorPlate(level < 3 ? parts.concrete : parts.deck, front, y + .02);
  }
  const edge = (a, b, stands) => {
    const { length, at, bar } = wall(a, b);
    for (let level = 1; level <= 3; level++) {
      const y = TERRACE + level * OPEN;
      bar(parts.concrete, -.1, length + .1, y - .55, y + (level < 3 ? .5 : .16), -.2, .1);
    }
    for (const u of stands) {
      bar(parts.concrete, u - .24, u + .24, TERRACE, ROOF, -.44, .04, { top: false, bottom: false });
      bar(parts.concrete, u - .24, u + .24, ROOF, ROOF + .75, -.44, .04, { bottom: false });
      if (!detail) continue;
      // Steel left standing for a floor that was not built.
      for (const [du, out] of [[-.16, -.36], [.16, -.36], [-.16, -.04], [.16, -.04]]) {
        const [s, t] = at(u + du, out);
        box(parts.metal, s - .016, s + .016, ROOF + .7, ROOF + 1.5 + .25 * Math.sin(s * 7 + out * 9), t - .016, t + .016, { faces: 'nsew' });
      }
    }
  };
  for (let i = 0; i + 1 < front.length; i++) {
    const length = Math.hypot(front[i + 1][0] - front[i][0], front[i + 1][1] - front[i][1]);
    edge(front[i], front[i + 1], [0, length / 2]);
  }
  const depth = ends[1][1] - BACK;
  edge(ends[1], [ends[1][0], BACK], [0, depth / 3, depth * 2 / 3]);
  edge([ends[0][0], BACK], ends[0], [0, depth / 3, depth * 2 / 3]);
  // Bare columns inside, and a back wall that is bricked up in some bays only.
  const west = ends[0][0], span = ends[1][0] - west, bays = 24, w = span / bays;
  for (let k = 1; k < bays; k++) for (const t of detail ? [.5, 5.5] : [3]) {
    box(parts.concrete, west + k * w - .22, west + k * w + .22, TERRACE, ROOF - .2, t - .22, t + .22, { faces: 'nsew' });
  }
  edge([ends[1][0], BACK], [west, BACK], Array.from({ length: bays }, (_, k) => k * w));
  for (let k = 0; k < bays; k++) for (let level = 0; level < 3; level++) {
    if (row.random() < .5) continue;
    const y = TERRACE + level * OPEN;
    box(parts.concrete, west + k * w + .2, west + (k + 1) * w - .2, y, y + OPEN - .5, BACK + .06, BACK + .26, { faces: 'ns' });
  }
}

// High walls along the back of the roof, stair heads with a dark opening, and water tanks.
function roofWorks({ parts, half }) {
  for (const [from, to, stair, tank] of [[-half + 1, -half * .52, -half * .72, -half * .62], [-half * .2, half * .16, -half * .1, null], [half * .46, half - 1, half * .78, half * .54]]) {
    box(parts.concrete, from, to, ROOF, ROOF + 2.3, BACK + .05, BACK + .3);
    for (const s of [from, to]) box(parts.concrete, s - .12, s + .12, ROOF, ROOF + 2.3, BACK + .3, BACK + 3.4);
    box(parts.concrete, stair - 2.4, stair + 2.4, ROOF, ROOF + 2.7, BACK + .3, BACK + 5);
    box(parts.deck, stair - 2.6, stair + 2.6, ROOF + 2.7, ROOF + 2.86, BACK + .2, BACK + 5.3);
    box(parts.metal, stair - 1.7, stair + 1.7, ROOF + .05, ROOF + 2.1, BACK + 4.98, BACK + 5.03, { faces: 's' });
    if (tank === null) continue;
    for (const [r0, r1, y0, y1] of [[1.1, 1.1, 0, 2], [1.1, .4, 2, 2.35]]) parts.tanks.push(new THREE.CylinderGeometry(r1, r0, y1 - y0, 18).translate(tank, ROOF + .3 + (y0 + y1) / 2, BACK + 2));
  }
}

function buildRow(row, spine) {
  const { parts, half, step } = row, north = spine.id === '4n', front = foldedFront(row);
  const streetFrame = parts.white, frontFrame = north ? parts.white : parts.dark;
  const last = front.length - 1;
  for (let i = 0; i < last; i++) {
    // The bay beside the raised end is painted white.
    glazedWall(row, front[i], front[i + 1], i >= last - 2 ? parts.white : frontFrame, 2, { blinds: north ? .45 : .08 });
  }
  const right = [[half, 9.85], [half, BACK]], left = [[-half, BACK], [-half, 9.85]];
  glazedWall(row, front[last], right[0], parts.white, 1, { blinds: 0 });
  glazedWall(row, ...right, parts.white, 4, { blinds: .2 });
  glazedWall(row, ...left, frontFrame, 4, { blinds: .2 });
  glazedWall(row, left[1], front[0], frontFrame, 1, { blinds: 0 });
  glazedWall(row, right[1], left[0], streetFrame, 36, { blinds: .4 });
  terrace(row, [left[0], left[1], ...front, right[0], right[1]]);
  openFloors(row, front.slice(1, -1).map(([s, t], i, list) => [i === 0 ? -half + step * .3 : i === list.length - 1 ? half - step * .3 : s, t - SETBACK]));
  roofWorks(row);
}

const overlay = (options, lift) => new THREE.MeshStandardMaterial({ roughness: .97, polygonOffset: true, polygonOffsetFactor: -lift, polygonOffsetUnits: -lift * 2, ...options });

// A flat shape in world metres, with one map tile every `tile` metres.
function flat(points, y, tile) {
  const g = new THREE.ShapeGeometry(new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, -z)))).rotateX(-Math.PI / 2), { position, uv } = g.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, position.getX(i) / tile, -position.getZ(i) / tile);
  return g.translate(0, y, 0);
}
const oval = (s, t, rs, rt, n = 28) => Array.from({ length: n }, (_, i) => [s + rs * Math.cos(i * 2 * Math.PI / n), t + rt * Math.sin(i * 2 * Math.PI / n)]);

// A low areca palm. Long fronds arch out of a short clump, and shorter ones fill its foot.
function lowPalm(fronds, [x, z], random, detail) {
  const count = detail ? 13 : 7, size = 1.8 + random() * .7;
  for (let k = 0; k < count; k++) {
    const outer = k / count, shade = .95 + random() * .5, foot = new THREE.Vector3(x + (random() - .5) * .5, .6 + (1 - outer) * .5, z + (random() - .5) * .5);
    fronds.frond(foot, k * 2.4 + random() * .4, 1.35 - outer * .85, size * (1 - outer * .3), size * (detail ? .17 : .24), .4 + random() * .3, [shade * .9, shade * 1.04, shade * .55], detail ? 3 : 2);
  }
}

export function buildScadRows(scene, tex, q) {
  const detail = q.tier !== 'low', obstacles = [], placed = {}, panes = [], ground = { brick: [], soil: [] };
  const keep = (key, geometry) => (placed[key] ??= []).push(geometry);
  const fronds = new FrondBuilder(), grow = rng(1592);
  for (const layout of SCAD_ROWS) {
    const { spine, place } = layout, turn = (g) => g.rotateY(spine.rot).translate(spine.x, 0, spine.z);
    const parts = { white: new MeshBuilder(), dark: new MeshBuilder(), concrete: new MeshBuilder(), deck: new MeshBuilder(), metal: new MeshBuilder(), panes: [], tanks: [] };
    buildRow({ ...layout, parts, detail, random: rng(spine.id === '4n' ? 1590 : 1591) }, spine);
    for (const key of ['white', 'dark', 'concrete', 'deck', 'metal']) if (!parts[key].empty) keep(key, turn(parts[key].build()));
    for (const g of parts.tanks) keep('metal', turn(g.toNonIndexed()));
    for (const p of parts.panes) {
      const [x, z] = place(p.at[0], p.at[2]);
      panes.push({ ...p, at: [x, p.at[1], z], yaw: p.yaw + spine.rot });
    }
    // The end walls close the gap that the turned bays leave beside the back block.
    const o = contextObb(spine);
    for (const side of [-1, 1]) {
      const [x, z] = place(side * (layout.half - 2), 7.4);
      obstacles.push({ x, z, hu: 2, hv: 2.45, ux: o.ux, uz: o.uz });
    }
    // A raised bed fills every fold of the front, inside a ring of red brick.
    const kerb = new MeshBuilder();
    for (let i = 0; i < 11; i++) {
      const s = -layout.half + (i + 1) * layout.step, t = 18.3, [x, z] = place(s, t);
      for (const [rs, rt, y0, y1] of detail ? [[3.5, 1.75, 0, .34], [3.05, 1.35, .34, .62]] : [[3.3, 1.55, 0, .62]]) {
        const line = oval(s, t, rs, rt, detail ? 24 : 14);
        prism(kerb, line, y0, y1);
        cap(kerb, line, y1);
      }
      ground.brick.push(flat(oval(s, t, 5.9, 3.9).map((p) => place(...p)), .05, 2.4));
      ground.soil.push(flat(oval(s, t, 2.8, 1.12, 16).map((p) => place(...p)), .64, SOIL_TILE));
      obstacles.push({ x, z, hu: 3.3, hv: 1.6, ux: o.ux, uz: o.uz });
      for (const ds of detail ? [-1.9, -.7, .6, 1.8] : [-1.2, 1.1]) lowPalm(fronds, place(s + ds, t - .1 + .7 * Math.sin(i * 5 + ds * 3)), grow, detail);
    }
    keep('kerbs', turn(kerb.build()));
  }
  const finish = {
    white: concreteMaterial(tex, WHITE, { paint: true }),
    dark: concreteMaterial(tex, CHARCOAL, { paint: true }),
    concrete: concreteMaterial(tex, new THREE.Color('#c4c2bb').multiplyScalar(1.15)),
    deck: concreteMaterial(tex, '#cf8068', { paint: true }),
    metal: new THREE.MeshStandardMaterial({ color: '#24282a', roughness: .7 }),
    kerbs: concreteMaterial(tex, '#c2c1bb'),
  };
  for (const [key, list] of Object.entries(placed)) scene.add(mesh(mergeGeometries(list), finish[key], { name: `scad-rows-${key}` }));
  const glass = new THREE.MeshStandardMaterial({ roughness: .3 });
  paneWindows(glass);
  scene.add(boxes(panes, glass, 'scad-rows-glass'));
  scene.add(mesh(fronds.build(), frondMaterial(tex.frond), { name: 'scad-plants' }));
  const tiles = (seed, base, joint) => typeof document === 'undefined' ? { map: null, bump: null } : pavers({ k: detail ? 1 : .5, cols: 10, rows: 20, dog: true, base, seed, joint, stain: .3, spread: .13 });
  const beige = tiles(1593, [206, 192, 160], [128, 114, 92]), red = tiles(1594, [168, 96, 72], [112, 78, 62]);
  scene.add(mesh(mergeGeometries(SCAD_PAVING.map((line) => flat(line.points, .03, 2.4))), overlay({ color: new THREE.Color(1.5, 1.5, 1.45), map: beige.map, bumpMap: beige.bump, bumpScale: .8 }, 3), { name: 'scad-paving', cast: false }));
  scene.add(mesh(mergeGeometries(ground.brick), overlay({ color: new THREE.Color(1.3, 1.25, 1.2), map: red.map, bumpMap: red.bump, bumpScale: .8 }, 5), { name: 'scad-brick-rings', cast: false }));
  scene.add(mesh(mergeGeometries(ground.soil), new THREE.MeshStandardMaterial({ map: gardenSoil(), roughness: 1 }), { name: 'scad-bed-soil', cast: false }));
  return obstacles;
}
