import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MeshBuilder, rod } from './geometry.js';
import * as T from './textures.js';
import { facadeMaterial, concreteMaterial, mesh } from './materials.js';
import { AHS, GALLERY } from './site.js';
import { weather } from './weather.js';
import { signs, painted } from './medical-college.js';

const DEG = Math.PI / 180;
const SIDES = 16;
const APOTHEM = AHS.r;
// Recessed balcony bays. The aerials from 2023 and 2024 show a V notch with a round white
// roof feature on the north and south-south-west. June 2022 drone views show a third bay on
// the west, facing the front road, with the library door at its foot. Its width and depth
// are estimates. Angles use x = sin(a), z = cos(a).
const NOTCH = {
  north: { a: -176 * DEG, w: 24 * DEG, depth: 5 },
  west: { a: -100 * DEG, w: 18 * DEG, depth: 3 },
  southWest: { a: -23 * DEG, w: 18 * DEG, depth: 5 },
};
const NOTCHES = Object.values(NOTCH);
const DOOR_BAY = NOTCH.west;
// The door bay is open for its two lowest floors. Balconies start above its canopy.
const OPEN_FLOORS = 2;
const WELL = 13.6;
const DOME = 15.6;

// Keeps the ribs between the sides of a lathe sharp and its profile smooth.
function ribbed(lathe, sides, turn) {
  const g = lathe.toNonIndexed(), { position: p, normal: n } = g.attributes, step = Math.PI * 2 / sides;
  for (let i = 0; i < p.count; i += 3) {
    const x = p.getX(i) + p.getX(i + 1) + p.getX(i + 2), z = p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2);
    const a = turn + (Math.floor((Math.atan2(x, z) - turn) / step) + 0.5) * step;
    for (let k = i; k < i + 3; k++) {
      const out = Math.hypot(n.getX(k), n.getZ(k)) * Math.sign(n.getX(k) * p.getX(k) + n.getZ(k) * p.getZ(k) || 1);
      n.setXYZ(k, Math.sin(a) * out, n.getY(k), Math.cos(a) * out);
    }
  }
  return g;
}
const SEAT_GAP = 0.32;

// AHS tower, Saveetha College of Allied Health Sciences. The college photo
// shows a faceted grey tower with blue floor bands, a recessed bay of open
// balconies behind a white downpipe, eleven balcony rows above the ground
// floor and a thin projecting roof. Aerials from 2021 to 2024 show the same
// faceted outline, about 51 m across, around an open octagonal light well.
// The March 2026 aerial shows an orange octagonal dome built over that well.
// The dome's profile and the interior are guesses.
export function buildAhs(scene, tex, q) {
  const { x, z, floors, floorH } = AHS;
  const H = floors * floorH;
  const levels = floors;
  const storey = H / levels;
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.name = 'ahs';

  const plan = outline();
  const walls = new MeshBuilder();
  const well = new MeshBuilder();
  const blue = new MeshBuilder();
  const white = new MeshBuilder();
  const dark = new MeshBuilder();
  const bay = 3.3;
  const pipes = [];
  const tanks = [];
  const acs = [];
  const parapet = new MeshBuilder();
  wallQuads(walls, plan, 0, H, { su: 2.25 * 4, sv: storey * 4, skip: (i) => plan[i].notch && plan[(i + 1) % plan.length].notch });
  const octagon = polygon(8, WELL, Math.PI / 8);
  wallQuads(well, octagon, storey, H, { su: bay * 4, sv: storey * 4, inward: true });

  // Floor bands run round the outline and into each notch, but not across the open door.
  const acrossDoor = (i) => plan[i].bay === DOOR_BAY && plan[(i + 1) % plan.length].bay === DOOR_BAY;
  for (let k = 1; k <= levels; k++) {
    const y = k * storey;
    const top = k === levels;
    band(blue, plan, y - (top ? 0.55 : 0.34), y, top ? 0.65 : 0.28, k <= OPEN_FLOORS ? acrossDoor : undefined);
  }

  for (const n of NOTCHES) {
    const L = at(n.a - n.w, rho(n.a - n.w));
    const R = at(n.a + n.w, rho(n.a + n.w));
    const A = at(n.a, rho(n.a) - n.depth);
    const sv = storey * 4;
    const door = n === DOOR_BAY, first = door ? OPEN_FLOORS + 1 : 1, foot = door ? OPEN_FLOORS * storey : 0;
    wallQuads(dark, [L, A, R], foot, H, { su: bay * 4, sv, open: true, inward: false });
    for (let k = first; k < levels; k++) {
      const y = k * storey;
      slab(blue, [L, A, R], y - 0.3, y);
      rail(white, L, A, y, 1.05);
      rail(white, A, R, y, 1.05);
    }
    // Air conditioner units on the bay walls, as the night photos show on most floors.
    for (let k = first; k < levels; k++) {
      for (const [P, Q, t] of [[L, A, .72], [A, R, .2], [L, A, .84], [A, R, .34]]) {
        if ((k * 7 + Math.round(t * 50)) % 3 === 0) continue;
        const nx = -(Q[1] - P[1]), nz = Q[0] - P[0], len = Math.hypot(nx, nz);
        acs.push(new THREE.BoxGeometry(.85, .55, .32).rotateY(Math.atan2(nx, nz))
          .translate(P[0] + (Q[0] - P[0]) * t + nx / len * .18, k * storey + 1.9, P[1] + (Q[1] - P[1]) * t + nz / len * .18));
      }
    }
    const bottom = door ? CANOPY.top : 0;
    const pipe = new THREE.CylinderGeometry(0.32, 0.32, H + 0.6 - bottom, 12).translate(A[0], (H + 0.6 + bottom) / 2, A[1]);
    pipes.push(pipe);
    slab(parapet, [L, A, R], H - 0.3, H + 0.02);
    // The roof views show no round feature over the west bay.
    if (door) continue;
    const [tx, tz] = at(n.a, rho(n.a) - n.depth * 0.45);
    tanks.push(new THREE.SphereGeometry(2.4, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2).translate(tx, H + 1.4, tz));
    tanks.push(new THREE.CylinderGeometry(2.5, 2.5, 1.4, 24).translate(tx, H + 0.7, tz));
  }

  // Corner balconies with white rails at alternate outline corners.
  plan.forEach((p, i) => {
    if (p.notch || p.edge || i % 2) return;
    const a = Math.atan2(p[0], p[1]);
    for (let k = 1; k < levels; k++) {
      if ((k + i / 2) % 2) continue;
      const y = k * storey;
      const out = [Math.sin(a), Math.cos(a)];
      const tan = [Math.cos(a), -Math.sin(a)];
      const c = (r, s) => [p[0] + out[0] * r + tan[0] * s, p[1] + out[1] * r + tan[1] * s];
      const pts = [c(-0.2, -1.4), c(1.3, -1.4), c(1.3, 1.4), c(-0.2, 1.4)];
      slab(blue, pts, y - 0.28, y);
      rail(white, pts[1], pts[2], y, 1.0);
      rail(white, pts[0], pts[1], y, 1.0);
      rail(white, pts[2], pts[3], y, 1.0);
    }
  });

  // Roof: projecting slab, parapet and terrace around the light well.
  const roofShape = new THREE.Shape(plan.map(([px, pz]) => new THREE.Vector2(px, -pz)));
  roofShape.holes.push(new THREE.Path(octagon.map(([px, pz]) => new THREE.Vector2(px, -pz))));
  const terrace = new THREE.ShapeGeometry(roofShape).rotateX(-Math.PI / 2).translate(0, H + 0.02, 0);
  wallQuads(parapet, plan, H, H + 1.1, { su: 4, sv: 4 });
  wallQuads(parapet, plan, H, H + 1.1, { su: 4, sv: 4, inward: true, inset: 0.3 });
  wallQuads(parapet, octagon, H, H + 0.8, { su: 4, sv: 4 });

  const machine = new THREE.BoxGeometry(9.5, 3.6, 7.6).translate(17.5, H + 1.8, 0.5);

  const wallTex = T.facade({ seed: 41, wall: [196, 202, 208], glass: [44, 54, 62], frame: [240, 242, 244], cols: 4, rows: 4, win: [0.3, 0.66, 0.1, 0.86], mullions: 1, transom: true, blinds: 0.25, stain: 0.15 });
  const wellTex = T.facade({ seed: 43, wall: [214, 210, 200], glass: [50, 58, 62], frame: [236, 234, 226], win: [0.25, 0.75, 0.2, 0.8], blinds: 0.4 });
  const bayTex = T.facade({ seed: 45, wall: [150, 156, 162], glass: [26, 31, 37], frame: [196, 200, 204], cols: 3, rows: 4, win: [0.1, 0.9, 0.04, 0.78], mullions: 0, transom: false, blinds: 0.15, stain: 0.1 });
  const grey = concreteMaterial(tex, '#d6dde2', { paint: true });
  const blueMat = new THREE.MeshStandardMaterial({ color: '#69b6ec', roughness: 0.55 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#f4f6f7', roughness: 0.5 });

  group.add(mesh(walls.build(), facadeMaterial(wallTex), { name: 'ahs-walls' }));
  group.add(mesh(dark.build(), facadeMaterial(bayTex), { name: 'ahs-balcony-bays' }));
  group.add(mesh(well.build(), facadeMaterial(wellTex), { name: 'ahs-light-well', cast: false }));
  group.add(mesh(blue.build(), blueMat, { name: 'ahs-bands' }));
  group.add(mesh(mergeGeometries([white.build(), ...[...pipes, ...acs].map((g) => g.toNonIndexed())]), whiteMat, { name: 'ahs-rails' }));
  group.add(mesh(mergeGeometries([parapet.build(), terrace.toNonIndexed(), machine.toNonIndexed(), ...tanks.map((g) => g.toNonIndexed())]), grey, { name: 'ahs-roof-terrace' }));

  // Octagonal dome over the light well, with a lantern and gilded kalasam.
  const profile = [[DOME, 0], [DOME, 1.4], [DOME - 0.6, 1.4]];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    profile.push([(DOME - 0.6) * Math.cos(t * Math.PI / 2) ** 0.85 + 2.2 * t, 1.4 + 8.6 * Math.sin(t * Math.PI / 2) ** 1.15]);
  }
  profile.push([2.2, 12.2], [2.6, 12.2], [2.6, 12.5], [0.01, 14.4]);
  const dome = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 8, Math.PI / 8).translate(0, H + 0.8, 0);
  group.add(mesh(ribbed(dome, 8, Math.PI / 8), weather(new THREE.MeshStandardMaterial({ color: '#c4623d', roughness: 0.78, side: THREE.DoubleSide })), { name: 'ahs-dome' }));
  const gold = new THREE.MeshStandardMaterial({ color: '#c9a03c', metalness: 0.7, roughness: 0.35 });
  const kalasam = [
    new THREE.SphereGeometry(0.75, 16, 10).translate(0, H + 15.6, 0),
    new THREE.CylinderGeometry(0.25, 0.5, 0.5, 12).translate(0, H + 16.5, 0),
    new THREE.ConeGeometry(0.28, 1.4, 12).translate(0, H + 17.4, 0),
  ];
  group.add(mesh(mergeGeometries(kalasam), gold, { name: 'ahs-kalasam' }));

  const entrance = buildEntrance(tex, group, q?.tier !== 'low');
  scene.add(group);
  scene.add(buildGallery(tex));
  // The seating tiers and centre plinth block walkers; the east and west entries stay open.
  const g = GALLERY;
  const arcs = [Math.PI, 0].map((mid) => ({ x: g.x, z: g.z, rIn: g.r - 2.6, rOut: g.r - 0.1, mid, half: Math.PI / 2 - SEAT_GAP }));
  arcs.push(towerWall());
  return { circles: [{ x: g.x, z: g.z, r: 1.3 }], obbs: entrance, arcs };
}

// The library door at the foot of the west bay, facing the front road, after a day photo of the
// entrance (by June 2022) and night photos of December 2026. `r` is metres out from the
// tower's middle and `s` runs to the right of someone facing the door. Sizes are estimates.
function doorFrame() {
  const a = DOOR_BAY.a, out = [Math.sin(a), Math.cos(a)], along = [Math.cos(a), -Math.sin(a)];
  return { a, out, along, spot: (r, s) => [out[0] * r + along[0] * s, out[1] * r + along[1] * s] };
}

// The same frame for a point of the world.
function doorLocal(x, z) {
  const { out, along } = doorFrame(), dx = x - AHS.x, dz = z - AHS.z;
  return { r: dx * out[0] + dz * out[1], s: dx * along[0] + dz * along[1] };
}

// The back of the bay, the glass doors and the column in front of them.
const BACK = 18.8, DOOR = { r: 20.9, s0: .4, s1: 5.8 };
const COLUMN = { r: 23.4, s: -.3, radius: .34 };
// The left stair climbs from `foot` to a landing, and turns right up to the mezzanine.
const STAIR = { s0: -7.2, s1: -2.6, foot: 28.2, landing: 23.2, back: 20.8, height: 2.25, steps: 15, mezzanine: 3.3 };
// Three round-edged treads lead up to the doors, with a ramp to their right.
const PORCH = { s0: -2.4, s1: 2.4, fronts: [25.2, 24.8, 24.4], round: 1.4, rise: .15 };
const RAMP = { top: 23.4, foot: 27.4 };
// The slanted wall on the right, from beside the doors out to the canopy's edge.
const WING = { r0: 21, s0: 5.4, r1: 27, s1: 7.6, top: 7.3 };
const wingFace = (r) => WING.s0 + (r - WING.r0) * (WING.s1 - WING.s0) / (WING.r1 - WING.r0);
// The canopy's lattice slopes up from the column and the left wall to its outer edge.
const CANOPY = { inner: [22.6, -8, 5.7], column: [23.4, COLUMN.s, 6.15], left: [27, -8, 7.3], right: [27, 7.6, 7.3], corner: [22.6, 7.4, 6.2], top: 8 };

export function towerRampHeight(x, z) {
  if (Math.hypot(x - AHS.x, z - AHS.z) > RAMP.foot + 3) return 0;
  const { r, s } = doorLocal(x, z), top = PORCH.rise * PORCH.fronts.length;
  if (r < DOOR.r || s < PORCH.s0 || s > wingFace(r)) return 0;
  if (s > PORCH.s1) return top * Math.min(1, Math.max(0, (RAMP.foot - r) / (RAMP.foot - RAMP.top)));
  for (let i = PORCH.fronts.length - 1; i >= 0; i--) {
    const c = PORCH.round, dr = Math.max(0, r - PORCH.fronts[i] + c), ds = Math.max(0, Math.abs(s) - PORCH.s1 + c);
    if (r <= PORCH.fronts[i] && Math.hypot(dr, ds) <= c) return PORCH.rise * (i + 1);
  }
  return 0;
}

// No seeded plant or road kerb stands in front of the door.
export function atTowerDoor(x, z) {
  const { r, s } = doorLocal(x, z);
  return r > 19 && r < 35 && Math.abs(s) < 13;
}

// One tread of the porch: square at the back, with round corners at the front.
function tread(front) {
  const c = PORCH.round;
  const arc = (s, from) => Array.from({ length: 4 }, (_, i) => {
    const t = from + i * Math.PI / 6;
    return [front - c + c * Math.cos(t), s + c * Math.sin(t)];
  });
  return [[DOOR.r, PORCH.s0], ...arc(PORCH.s0 + c, -Math.PI / 2), ...arc(PORCH.s1 - c, 0), [DOOR.r, PORCH.s1]];
}

// Paint seen in shade: the tour's sun leaves this face unlit, so depth is painted in.
const shade = (color, k) => `#${new THREE.Color(color).multiplyScalar(k).getHexString()}`;

// Daylight that the pale paving bounces up into the porch, in proportion to each surface's
// own colour. The emissive fades after dark with the tour's other stand-in bounce light.
function bounced(mat) {
  const prev = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance *= diffuseColor.rgb;');
  };
  mat.customProgramCacheKey = () => `bounced${key}`;
  mat.emissive.set('#ffffff');
  mat.emissiveIntensity = .3;
  return mat;
}

function buildEntrance(tex, tower, detail) {
  const { a, spot } = doorFrame(), steelwork = [];
  const paint = painted(), paving = new MeshBuilder(), panes = new MeshBuilder(), rails = new MeshBuilder(), bars = [];
  const block = (color, r0, r1, s0, s1, y0, y1) => paint.prism(color, [spot(r0, s0), spot(r0, s1), spot(r1, s1), spot(r1, s0)], y0, y1, y0 > 0);
  const point = ([r, s, y]) => {
    const [x, z] = spot(r, s);
    return new THREE.Vector3(x, y, z);
  };
  // A flat face through three or four points of [r, s, y], seen from the side `towards`.
  const face = (builder, corners, towards) => {
    const p = corners.map(point);
    if (p.length === 3) p.push(p[2]);
    const n = new THREE.Vector3().subVectors(p[1], p[0]).cross(new THREE.Vector3().subVectors(p[2], p[0])).normalize();
    const [r, s, y] = towards, to = point([r, s, y]);
    if (n.dot(to) < 0) n.negate();
    builder.quad(p, n, p.map((v) => [(v.x + v.z) / 3, v.y / 3]));
  };
  const wash = (color, corners, towards) => face(paint.tone(color), corners, towards);
  const front = [1, 0, 0], up = [0, 0, 1], down = [0, 0, -1], right = [0, 1, 0], left = [0, -1, 0];
  const upright = (builder, r, s0, s1, y0, y1) => face(builder, [[r, s0, y0], [r, s1, y0], [r, s1, y1], [r, s0, y1]], front);
  const rodded = (from, to, radius) => rod(point(from).toArray(), point(to).toArray(), radius, detail ? 6 : 4);
  const bar = (color, from, to, radius = .035) => {
    const g = rodded(from, to, radius).toNonIndexed();
    const c = new THREE.Color(color), n = g.attributes.position.count;
    bars.push(g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat(), 3)));
  };
  const handrail = (from, to, radius = .035) => steelwork.push(rodded(from, to, radius));
  // A glass guard along a floor or a flight, given by its two ends: a pale green edge along
  // the glass, and a steel handrail on posts above it.
  const guard = (from, to) => {
    const lift = ([r, s, y], h) => [r, s, y + h];
    face(rails, [from, to, lift(to, .92), lift(from, .92)], from[0] === to[0] ? front : right);
    bar('#8fc4ba', lift(from, .92), lift(to, .92), .022);
    handrail(lift(from, 1.04), lift(to, 1.04), .045);
    for (let i = 0; i <= 3; i++) {
      const p = from.map((v, k) => v + (to[k] - v) * i / 3);
      handrail(p, lift(p, 1.04), .03);
    }
  };
  const white = '#f3f4f0', wall = '#dde2e3', grey = '#aab0b4', steel = '#8d9498', frame = '#e8ebea';
  const granite = '#8d7a80', yellow = '#e6c77f', stone = '#ddd7c8';

  slab(paving, [spot(BACK, -13), spot((32.2 + 13 * .174) / .985, -13), spot((32.2 - 13 * .174) / .985, 13), spot(BACK, 13)], .02, .07);

  // The inside of the bay: its back walls, its flat ceiling and two beams. It darkens with
  // depth, under the mezzanine and into the corners below the ceiling.
  const lining = (corners, towards, k) => wash(shade(wall, k), corners, towards);
  for (const [y0, y1, k] of [[0, 2.95, .5], [2.95, 5.6, .72], [5.6, 6.6, .58]]) {
    upright(paint.tone(shade(wall, k)), BACK, -7.2, 7.2, y0, y1);
    lining([[BACK, STAIR.s1, y0], [STAIR.back, STAIR.s1, y0], [STAIR.back, STAIR.s1, y1], [BACK, STAIR.s1, y1]], right, k);
  }
  for (const [y0, y1, k] of [[0, 5.6, .86], [5.6, 6.6, .7]]) {
    upright(paint.tone(shade(wall, k)), STAIR.back, -7.2, STAIR.s1, y0, y1);
    for (const [s, towards] of [[-7.15, right], [7.15, left]]) lining([[BACK, s, y0], [22.1, s, y0], [22.1, s, y1], [BACK, s, y1]], towards, k);
  }
  for (const [r0, r1, k] of [[BACK, 20.8, .62], [20.8, 23, .82]]) wash(shade(white, k), [[r0, -7.2, 6.6], [r0, 7.2, 6.6], [r1, 7.2, 6.6], [r1, -7.2, 6.6]], down);
  for (const s of [COLUMN.s, 3.4]) block(shade(white, .9), BACK, 23, s - .18, s + .18, 6.3, 6.6);

  // The column with its blue ring, up to the canopy.
  const sides = 12, round = (i, y) => [COLUMN.r + COLUMN.radius * Math.cos(i / sides * Math.PI * 2), COLUMN.s + COLUMN.radius * Math.sin(i / sides * Math.PI * 2), y];
  for (let i = 0; i < sides; i++) {
    const mid = (i + .5) / sides * Math.PI * 2;
    for (const [color, y0, y1] of [['#6f767b', 0, .35], ['#9aa1a6', .35, 4.4], ['#3fa0e0', 4.4, 5.1], ['#9aa1a6', 5.1, 5.75], ['#777e83', 5.75, CANOPY.column[2]]]) {
      wash(color, [round(i, y0), round(i + 1, y0), round(i + 1, y1), round(i, y1)], [Math.cos(mid), Math.sin(mid), 0]);
    }
  }

  // The canopy. Its underside is a white lattice pierced by rows of triangles.
  const mix = (p, q, t) => p.map((v, i) => v + (q[i] - v) * t);
  const under = (u, v, drop = 0) => {
    const p = mix(mix(CANOPY.inner, CANOPY.column, u), mix(CANOPY.left, CANOPY.right, u), v);
    return [p[0], p[1], p[2] - drop];
  };
  const cols = 13, rows = 6, depth = .34;
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const corner = (x, y) => under((i + x) / cols, (j + y) / rows);
    const [a0, a1, a2, a3] = [corner(0, 0), corner(1, 0), corner(1, 1), corner(0, 1)];
    // A white rib runs from the outer left corner to the column.
    if (Math.abs((j + .5) / rows - 1 + (i + .5) / cols) < .09) {
      wash(white, [a0, a1, a2, a3], down);
      continue;
    }
    for (const [n, cell] of [[a0, a1, a2], [a0, a2, a3]].entries()) {
      const middle = cell[0].map((_, k) => (cell[0][k] + cell[1][k] + cell[2][k]) / 3);
      const hole = cell.map((p) => mix(middle, p, .72));
      const top = hole.map(([r, s, y]) => [r, s, y + depth]);
      for (let e = 0; e < 3; e++) {
        const f = (e + 1) % 3;
        wash((i + j) % 3 ? white : '#eceee9', [cell[e], cell[f], hole[f], hole[e]], down);
        if (!detail) continue;
        const inwards = middle.map((v, k) => v - (hole[e][k] + hole[f][k]) / 2);
        wash(['#8b9396', '#666e73', '#b4b9b9'][e], [hole[e], hole[f], top[f], top[e]], inwards);
      }
      wash((i * 3 + j + n) % 4 ? '#41494f' : '#525a60', detail ? top : hole.map(([r, s, y]) => [r, s, y - .012]), down);
    }
  }
  wash(white, [CANOPY.column, CANOPY.right, CANOPY.corner], down);
  const over = ([r, s]) => [r, s, CANOPY.top];
  wash(white, [CANOPY.inner, CANOPY.left, over(CANOPY.left), over(CANOPY.inner)], left);
  wash(white, [CANOPY.right, CANOPY.corner, over(CANOPY.corner), over(CANOPY.right)], right);
  wash(wall, [over(CANOPY.inner), over(CANOPY.left), over(CANOPY.right), over(CANOPY.corner)], up);
  block('#bfe4f2', 26.95, 27.15, -8.1, 7.7, CANOPY.left[2], CANOPY.top + .1);

  // Wide dark steps with two yellow strips, a landing, and the flight up to the mezzanine.
  const rise = STAIR.height / STAIR.steps, going = (STAIR.foot - STAIR.landing) / STAIR.steps;
  const strips = [[-6.5, -5.9], [-3.9, -3.3]];
  for (let i = 0; i < STAIR.steps; i++) {
    const r1 = STAIR.foot - i * going, y = (i + 1) * rise;
    block(i % 3 ? granite : shade(granite, .9), r1 - going, r1, STAIR.s0, STAIR.s1, 0, y);
    if (detail) wash('#b7aaae', [[r1 + .004, STAIR.s0, y - .035], [r1 + .004, STAIR.s1, y - .035], [r1 + .004, STAIR.s1, y], [r1 + .004, STAIR.s0, y]], front);
    for (const [s0, s1] of strips) {
      wash(yellow, [[r1 - going, s0, y + .006], [r1 - going, s1, y + .006], [r1, s1, y + .006], [r1, s0, y + .006]], up);
      wash(yellow, [[r1 + .006, s0, y - rise], [r1 + .006, s1, y - rise], [r1 + .006, s1, y], [r1 + .006, s0, y]], front);
    }
  }
  block(granite, STAIR.back, STAIR.landing, STAIR.s0, STAIR.s1, 0, STAIR.height);
  const treads = 7, flight = (DOOR.s0 - STAIR.s1) / treads, climb = (STAIR.mezzanine - STAIR.height) / treads;
  for (let i = 0; i < treads; i++) {
    const s0 = STAIR.s1 + i * flight, y = STAIR.height + (i + 1) * climb;
    block(white, 21, 22.3, s0, s0 + flight, y - .4, y);
    wash(granite, [[21, s0, y + .006], [21, s0 + flight, y + .006], [22.3, s0 + flight, y + .006], [22.3, s0, y + .006]], up);
  }
  // The grey wall under that flight, and its return to the doors.
  wash(shade(grey, .82), [[22, STAIR.s1, 0], [22, DOOR.s0, 0], [22, DOOR.s0, STAIR.mezzanine - .4], [22, STAIR.s1, STAIR.height - .4]], front);
  wash(shade(grey, .66), [[DOOR.r, DOOR.s0, 0], [22, DOOR.s0, 0], [22, DOOR.s0, 2.95], [DOOR.r, DOOR.s0, 2.95]], right);
  guard([STAIR.foot, STAIR.s0, 0], [STAIR.landing, STAIR.s0, STAIR.height]);
  guard([STAIR.foot, STAIR.s1, 0], [STAIR.landing, STAIR.s1, STAIR.height]);
  guard([STAIR.landing, STAIR.s0, STAIR.height], [STAIR.back, STAIR.s0, STAIR.height]);
  guard([22.3, STAIR.s1, STAIR.height], [22.3, DOOR.s0, STAIR.mezzanine]);

  // The mezzanine across the bay, its glass rail and the glazing above.
  paint.prism('#e4e7e5', [spot(BACK, DOOR.s0), spot(BACK, 7.15), spot(22.4, wingFace(22.4)), spot(22.4, DOOR.s0)], 2.95, STAIR.mezzanine, true);
  guard([22.35, DOOR.s0, STAIR.mezzanine], [22.35, wingFace(22.35), STAIR.mezzanine]);
  upright(panes, BACK + .03, -2.4, 6.6, STAIR.mezzanine, 5.7);
  upright(panes, STAIR.back + .03, -6.7, -3, 3.3, 5.6);
  for (const [r, list, y1] of [[BACK + .06, [-.6, 1.2, 3, 4.8], 5.7], [STAIR.back + .06, [-6.7, -5.45, -4.2, -3], 5.6]]) {
    for (const s of list) handrail([r, s, 3.3], [r, s, y1], .04);
  }

  // What shows through the glass: a yellow ceiling over the stairs, and the library's floor,
  // columns and counter behind the doors.
  const inside = (color, r, s0, s1, y0, y1) => upright(paint.tone(color), r, s0, s1, y0, y1);
  inside('#c99a35', STAIR.back + .045, -6.6, -3.1, 5.05, 5.35);
  for (const s of [-6, -5, -4, -3.4]) inside('#f4efd8', STAIR.back + .05, s, s + .22, 4.85, 4.95);
  for (const y of [3.75, 4.15, 4.55]) inside('#6d7678', STAIR.back + .045, -6.6, -3.1, y, y + .05);
  inside('#7f8583', DOOR.r + .012, DOOR.s0, DOOR.s1, .45, .8);
  for (const s of [2.2, 4]) inside('#9ca3a4', DOOR.r + .016, s, s + .28, .8, 2.5);
  inside('#e4e2da', DOOR.r + .018, 4.7, 5.5, .45, 1.35);
  inside('#d8dcd8', DOOR.r + .018, .7, 1.45, 1.1, 1.18);
  for (const s of [.8, 1.3]) inside('#d8dcd8', DOOR.r + .018, s, s + .07, .45, 1.1);

  // Glass doors behind the column.
  upright(panes, DOOR.r, DOOR.s0, DOOR.s1, .45, 2.95);
  for (const s of [DOOR.s0, 1.7, 3.1, 4.5, DOOR.s1]) handrail([DOOR.r + .03, s, .45], [DOOR.r + .03, s, 2.95], .045);
  handrail([DOOR.r + .03, DOOR.s0, 2.55], [DOOR.r + .03, DOOR.s1, 2.55], .04);

  // The low steps and the striped ramp.
  PORCH.fronts.forEach((r, i) => paint.prism(i % 2 ? stone : '#ebe7dc', tread(r).map(([tr, s]) => spot(tr, s)), 0, PORCH.rise * (i + 1)));
  const height = PORCH.rise * PORCH.fronts.length;
  block(stone, DOOR.r, RAMP.top, PORCH.s1, 5.8, 0, height);
  const slope = (r) => height * (RAMP.foot - r) / (RAMP.foot - RAMP.top);
  for (let i = 0; i < 10; i++) {
    const r0 = RAMP.top + i * .4, r1 = r0 + .4;
    wash(i % 2 ? '#9a958c' : stone, [[r0, PORCH.s1, slope(r0)], [r0, wingFace(r0), slope(r0)], [r1, wingFace(r1), slope(r1)], [r1, PORCH.s1, slope(r1)]], up);
  }
  wash(stone, [[RAMP.top, PORCH.s1, 0], [RAMP.foot, PORCH.s1, 0], [RAMP.top, PORCH.s1, height]], left);

  // Contact shade on the paving at the foot of the column, the stairs and the slanted wall.
  const contact = '#8f8b81';
  wash(contact, [[COLUMN.r - .55, COLUMN.s - .55, .455], [COLUMN.r - .55, COLUMN.s + .55, .455], [COLUMN.r + .55, COLUMN.s + .55, .455], [COLUMN.r + .55, COLUMN.s - .55, .455]], up);
  for (const [s0, s1] of [[STAIR.s0 - .25, STAIR.s0], [STAIR.s1, STAIR.s1 + .18]]) {
    wash(contact, [[STAIR.back, s0, .075], [STAIR.back, s1, .075], [STAIR.foot, s1, .075], [STAIR.foot, s0, .075]], up);
  }

  // The slanted grey wall with two tilted windows. The lower one shows an orange room.
  paint.prism('#d3d9db', [spot(WING.r0, WING.s0), spot(WING.r1, WING.s1), spot(WING.r1, WING.s1 + 1.2), spot(WING.r0, WING.s0 + 2)], 0, WING.top);
  const onWing = (t, y, out) => {
    const r = WING.r0 + (WING.r1 - WING.r0) * t;
    return [r, wingFace(r) - out, y];
  };
  const window = (builder, corners, out) => face(builder, corners.map(([t, y]) => onWing(t, y, out)), left);
  const lower = [[.3, .7], [.93, .55], [.84, 3.5], [.3, 2.85]], upper = [[.3, 3.9], [.82, 4.3], [.9, 6.55], [.36, 5.6]];
  window(paint.tone('#46535b'), lower, .02);
  window(paint.tone('#e08a28'), [[.33, 1.5], [.88, 1.4], [.83, 3.3], [.33, 2.7]], .03);
  window(paint.tone('#8f561c'), [[.33, 2.55], [.84, 3.05], [.83, 3.3], [.33, 2.7]], .037);
  for (const t of [.42, .56, .7]) window(paint.tone('#2f6fb8'), [[t, .85], [t + .09, .85], [t + .09, 1.55], [t, 1.55]], .045);
  window(panes, upper, .02);
  window(paint.tone('#8d9490'), [[.36, 4.3], [.8, 4.7], [.81, 4.95], [.36, 4.55]], .03);
  for (const shape of [lower, upper]) shape.forEach(([t, y], i) => {
    const [t2, y2] = shape[(i + 1) % shape.length];
    bar(frame, onWing(t, y, .08), onWing(t2, y2, .08), .09);
    bar('#6d757a', onWing(t, y, .02), onWing(t2, y2, .02), .12);
  });

  // Yellow barrier and the black and yellow kerbs under the two banner boards.
  for (const s of [13.4, 15.4]) block('#c9b896', 29.5, 29.58, s, s + .08, 0, 1.3);
  block('#d9a514', 29.5, 29.56, 13.5, 15.4, .35, 1.15);
  for (const s0 of [-12, 8]) for (let i = 0; i < 8; i++) block(i % 2 ? '#d2a81f' : '#2c2c2a', 28.7, 29.35, s0 + i * .5, s0 + (i + 1) * .5, 0, .24);

  const red = { ground: '#c22a22', ink: '#fff' };
  const boards = [
    { ...red, text: 'SAVEETHA MEDICAL COLLEGE', w: 3.8, h: .34, at: spot(22.47, 3), y: 2.98 },
    { ...red, text: 'LIBRARY', w: 2.4, h: .4, at: spot(22.47, 3), y: 2.56 },
    { text: 'BOOK READING', ground: '#d9531e', ink: '#fff6c8', w: 2.3, h: .36, at: spot(21, 3), y: 4.75 },
    { text: 'SAVEETHA', sub: 'HEALTH SCIENCES BLOCK', ground: '#e8c33a', ink: '#7a1d18', w: 4, h: 2.7, at: spot(29, -10), y: .3, lean: -.07 },
    { text: 'SAVEETHA', blocks: ['#c8405a', '#3b5c9c', '#8b4a8f'], ground: '#dfe3ea', ink: '#23386a', w: 4, h: 2.7, at: spot(29, 10), y: .3, lean: -.07 },
  ];

  tower.add(mesh(mergeGeometries([paint.build(), ...bars]), bounced(paint.material(tex)), { name: 'ahs-entrance' }));
  tower.add(mesh(paving.build(), bounced(concreteMaterial(tex, '#d6d0c2')), { name: 'ahs-approach', cast: false }));
  tower.add(mesh(panes.build(), paint.glass(), { name: 'ahs-doors', cast: false }));
  const clear = new THREE.MeshStandardMaterial({ color: '#cfeaf0', roughness: .1, metalness: .3, transparent: true, opacity: .28, depthWrite: false, side: THREE.DoubleSide });
  tower.add(mesh(rails.build(), clear, { name: 'ahs-rail-glass', cast: false }));
  tower.add(mesh(mergeGeometries(steelwork), new THREE.MeshStandardMaterial({ color: '#c9ced1', metalness: .8, roughness: .34 }), { name: 'ahs-steel' }));
  tower.add(signs('ahs-signs', boards.map((b) => ({ ...b, yaw: a }))));
  return entranceColliders();
}

// The tower stops a walker all round except at the door bay, where the entrance does.
export function towerWall() {
  const open = 7.4 / APOTHEM;
  return { x: AHS.x, z: AHS.z, rIn: BACK + .5, rOut: APOTHEM + .6, mid: DOOR_BAY.a + Math.PI, half: Math.PI - open };
}

// The boards, the barrier, the stairs, the column, the slanted wall and the doors stop a walker.
export function entranceColliders() {
  const { spot, out, along } = doorFrame();
  const collider = (r, s, hu, hv, turn = [0, 1]) => {
    const [x, z] = spot(r, s);
    return { x: AHS.x + x, z: AHS.z + z, hu, hv, ux: out[0] * turn[0] + along[0] * turn[1], uz: out[1] * turn[0] + along[1] * turn[1] };
  };
  const run = WING.r1 - WING.r0, lean = WING.s1 - WING.s0, length = Math.hypot(run, lean);
  return [
    collider(29, -10, 2, .2), collider(29, 10, 2, .2), collider(29.54, 14.45, 1.05, .2),
    collider((STAIR.back + STAIR.foot) / 2, (STAIR.s0 + STAIR.s1) / 2, (STAIR.s1 - STAIR.s0) / 2, (STAIR.foot - STAIR.back) / 2),
    collider((DOOR.r + 22.1) / 2, (STAIR.s1 + DOOR.s0) / 2, (DOOR.s0 - STAIR.s1) / 2, (22.1 - DOOR.r) / 2),
    collider(COLUMN.r, COLUMN.s, COLUMN.radius, COLUMN.radius),
    collider((WING.r0 + WING.r1) / 2 - .7 * lean / length, (WING.s0 + WING.s1) / 2 + .7 * run / length, length / 2, .7, [run / length, lean / length]),
    collider(DOOR.r - .1, 1.5, 6, .12),
  ];
}

const at = (a, r) => [r * Math.sin(a), r * Math.cos(a)];
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

function rho(a) {
  const s = (2 * Math.PI) / SIDES;
  const f = ((a % s) + s) % s;
  return APOTHEM / Math.cos(f - s / 2);
}

function polygon(n, R, a0 = 0) {
  return Array.from({ length: n }, (_, i) => at(a0 + (i * 2 * Math.PI) / n, R));
}

// The faceted outline, ordered by angle, with a V cut into it at each notch.
function outline() {
  const s = (2 * Math.PI) / SIDES;
  const pts = [];
  for (let i = 0; i < SIDES; i++) {
    const a = wrap(i * s);
    if (NOTCHES.some((n) => Math.abs(wrap(a - n.a)) < n.w + 0.02)) continue;
    pts.push({ a, p: at(a, rho(a)) });
  }
  for (const n of NOTCHES) {
    pts.push({ a: wrap(n.a - n.w), p: Object.assign(at(n.a - n.w, rho(n.a - n.w)), { notch: true, edge: true, bay: n }) });
    pts.push({ a: wrap(n.a), p: Object.assign(at(n.a, rho(n.a) - n.depth), { notch: true, bay: n }) });
    pts.push({ a: wrap(n.a + n.w), p: Object.assign(at(n.a + n.w, rho(n.a + n.w)), { notch: true, edge: true, bay: n }) });
  }
  return pts.sort((u, v) => u.a - v.a).map((q) => q.p);
}

// Vertical quads along a loop of points ordered by increasing angle. The face
// normal points away from the centre, or towards it with inward.
function wallQuads(b, pts, y0, y1, { su = 3, sv = 3, inward = false, open = false, skip = () => false, inset = 0 } = {}) {
  let run = 0;
  const n = open ? pts.length - 1 : pts.length;
  for (let i = 0; i < n; i++) {
    let a = pts[i];
    let c = pts[(i + 1) % pts.length];
    const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
    if (!skip(i)) {
      let nx = -(c[1] - a[1]) / len;
      let nz = (c[0] - a[0]) / len;
      if (inward) {
        nx = -nx;
        nz = -nz;
      }
      if (inset) {
        a = [a[0] + nx * inset, a[1] + nz * inset];
        c = [c[0] + nx * inset, c[1] + nz * inset];
      }
      b.quad(
        [new THREE.Vector3(a[0], y0, a[1]), new THREE.Vector3(c[0], y0, c[1]), new THREE.Vector3(c[0], y1, c[1]), new THREE.Vector3(a[0], y1, a[1])],
        new THREE.Vector3(nx, 0, nz),
        [[run / su, y0 / sv], [(run + len) / su, y0 / sv], [(run + len) / su, y1 / sv], [run / su, y1 / sv]],
      );
    }
    run += len;
  }
}

// A band that stands proud of the outline by d, with top, bottom and face.
function band(b, pts, y0, y1, d, skip = () => false) {
  const out = pts.map((p, i) => {
    const prev = pts[(i + pts.length - 1) % pts.length];
    const next = pts[(i + 1) % pts.length];
    const n1 = norm([-(p[1] - prev[1]), p[0] - prev[0]]);
    const n2 = norm([-(next[1] - p[1]), next[0] - p[0]]);
    const m = norm([n1[0] + n2[0], n1[1] + n2[1]]);
    const k = d / Math.max(0.35, m[0] * n1[0] + m[1] * n1[1]);
    return [p[0] + m[0] * k, p[1] + m[1] * k];
  });
  wallQuads(b, out, y0, y1, { su: 4, sv: 4, skip });
  for (let i = 0; i < pts.length; i++) {
    if (skip(i)) continue;
    const j = (i + 1) % pts.length;
    for (const [y, ny] of [[y1, 1], [y0, -1]]) {
      const q = [pts[i], out[i], out[j], pts[j]].map(([px, pz]) => new THREE.Vector3(px, y, pz));
      b.quad(q, new THREE.Vector3(0, ny, 0), q.map((v) => [v.x / 4, v.z / 4]));
    }
  }
}

function slab(b, pts, y0, y1) {
  const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
  const cz = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  for (const [y, ny] of [[y1, 1], [y0, -1]]) {
    for (let i = 1; i + 1 < pts.length; i++) {
      const q = [pts[0], pts[i], pts[i + 1], pts[i + 1]].map(([px, pz]) => new THREE.Vector3(px, y, pz));
      b.quad(q, new THREE.Vector3(0, ny, 0), q.map((v) => [v.x / 4, v.z / 4]));
    }
  }
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const c = pts[(i + 1) % pts.length];
    const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
    let nx = -(c[1] - a[1]) / len;
    let nz = (c[0] - a[0]) / len;
    if (nx * ((a[0] + c[0]) / 2 - cx) + nz * ((a[1] + c[1]) / 2 - cz) < 0) {
      nx = -nx;
      nz = -nz;
    }
    b.quad([new THREE.Vector3(a[0], y0, a[1]), new THREE.Vector3(c[0], y0, c[1]), new THREE.Vector3(c[0], y1, c[1]), new THREE.Vector3(a[0], y1, a[1])], new THREE.Vector3(nx, 0, nz), [[0, 0], [len / 4, 0], [len / 4, 0.1], [0, 0.1]]);
  }
}

// Top rail, mid rail and balusters every 1.2 m, both faces drawn.
function rail(b, p, q, y, h) {
  const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
  const d = [(q[0] - p[0]) / len, (q[1] - p[1]) / len];
  const n = [-d[1], d[0]];
  const bar = (s0, s1, ya, yb, t) => {
    const A = [p[0] + d[0] * s0, p[1] + d[1] * s0];
    const B = [p[0] + d[0] * s1, p[1] + d[1] * s1];
    for (const sgn of [1, -1]) {
      const o = [n[0] * t * sgn, n[1] * t * sgn];
      b.quad([new THREE.Vector3(A[0] + o[0], ya, A[1] + o[1]), new THREE.Vector3(B[0] + o[0], ya, B[1] + o[1]), new THREE.Vector3(B[0] + o[0], yb, B[1] + o[1]), new THREE.Vector3(A[0] + o[0], yb, A[1] + o[1])], new THREE.Vector3(n[0] * sgn, 0, n[1] * sgn), [[0, 0], [1, 0], [1, 1], [0, 1]]);
    }
    const top = [[A, 1], [B, 1], [B, -1], [A, -1]].map(([[px, pz], sg]) => new THREE.Vector3(px + n[0] * t * sg, yb, pz + n[1] * t * sg));
    b.quad(top, new THREE.Vector3(0, 1, 0), [[0, 0], [1, 0], [1, 1], [0, 1]]);
  };
  bar(0, len, y + h - 0.08, y + h, 0.05);
  bar(0, len, y + h * 0.5 - 0.03, y + h * 0.5 + 0.03, 0.025);
  for (let s = 0.05; s < len; s += 1.2) bar(s, s + 0.06, y, y + h, 0.03);
}

function norm([px, pz]) {
  const l = Math.hypot(px, pz) || 1;
  return [px / l, pz / l];
}

// Open gallery: a round, pink-paved court with two tiers of stone seating and
// entries east and west. The aerial shows the paving and ring only; tier
// heights and the central plinth are guesses.
function buildGallery(tex) {
  const { x, z, r } = GALLERY;
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.name = 'gallery';
  const stone = concreteMaterial(tex, '#c9b9a2');
  const tiers = [];
  for (const [r0, r1, h] of [[r - 2.6, r - 1.4, 0.42], [r - 1.4, r - 0.1, 0.84]]) {
    for (const mid of [Math.PI / 2, -Math.PI / 2]) tiers.push(annulus(r0, r1, mid - Math.PI / 2 + SEAT_GAP, mid + Math.PI / 2 - SEAT_GAP, h));
  }
  g.add(mesh(mergeGeometries(tiers), stone, { name: 'gallery-tiers' }));
  g.add(mesh(new THREE.CylinderGeometry(1.1, 1.3, 0.7, 24).translate(0, 0.35, 0), stone));
  g.add(mesh(new THREE.SphereGeometry(0.9, 16, 10).translate(0, 1.2, 0), new THREE.MeshStandardMaterial({ color: '#4d7a34', roughness: 0.95 })));
  return g;
}

function annulus(r0, r1, a0, a1, h) {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, r1, a0, a1, false);
  shape.absarc(0, 0, r0, a1, a0, true);
  return new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false, curveSegments: 32 }).rotateX(-Math.PI / 2).toNonIndexed();
}
