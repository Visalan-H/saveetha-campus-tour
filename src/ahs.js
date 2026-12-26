import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MeshBuilder } from './geometry.js';
import * as T from './textures.js';
import { facadeMaterial, concreteMaterial, mesh } from './materials.js';
import { AHS, GALLERY } from './site.js';
import { weather } from './weather.js';
import { signs, painted } from './medical-college.js';

const DEG = Math.PI / 180;
const SIDES = 16;
const APOTHEM = AHS.r;
// Two recessed balcony bays. The aerials from 2023 and 2024 show a V notch at
// each, with a round white roof feature beside it. Angles use x = sin(a), z = cos(a).
const NOTCHES = [{ a: -176 * DEG, w: 24 * DEG, depth: 5 }, { a: -23 * DEG, w: 18 * DEG, depth: 5 }];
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
export function buildAhs(scene, tex) {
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

  // Floor bands run round the outline and into each notch.
  for (let k = 1; k <= levels; k++) {
    const y = k * storey;
    const top = k === levels;
    band(blue, plan, y - (top ? 0.55 : 0.34), y, top ? 0.65 : 0.28);
  }

  for (const n of NOTCHES) {
    const L = at(n.a - n.w, rho(n.a - n.w));
    const R = at(n.a + n.w, rho(n.a + n.w));
    const A = at(n.a, rho(n.a) - n.depth);
    const sv = storey * 4;
    wallQuads(dark, [L, A, R], 0, H, { su: bay * 4, sv, open: true, inward: false });
    for (let k = 1; k < levels; k++) {
      const y = k * storey;
      slab(blue, [L, A, R], y - 0.3, y);
      rail(white, L, A, y, 1.05);
      rail(white, A, R, y, 1.05);
    }
    // Air conditioner units on the bay walls, as the night photos show on most floors.
    for (let k = 1; k < levels; k++) {
      for (const [P, Q, t] of [[L, A, .72], [A, R, .2], [L, A, .84], [A, R, .34]]) {
        if ((k * 7 + Math.round(t * 50)) % 3 === 0) continue;
        const nx = -(Q[1] - P[1]), nz = Q[0] - P[0], len = Math.hypot(nx, nz);
        acs.push(new THREE.BoxGeometry(.85, .55, .32).rotateY(Math.atan2(nx, nz))
          .translate(P[0] + (Q[0] - P[0]) * t + nx / len * .18, k * storey + 1.9, P[1] + (Q[1] - P[1]) * t + nz / len * .18));
      }
    }
    const pipe = new THREE.CylinderGeometry(0.32, 0.32, H + 0.6, 12).translate(A[0], (H + 0.6) / 2, A[1]);
    pipes.push(pipe);
    slab(parapet, [L, A, R], H - 0.3, H + 0.02);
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

  const entrance = buildEntrance(tex, group);
  scene.add(group);
  scene.add(buildGallery(tex));
  // The seating tiers and centre plinth block walkers; the east and west entries stay open.
  const g = GALLERY;
  const arcs = [Math.PI, 0].map((mid) => ({ x: g.x, z: g.z, rIn: g.r - 2.6, rOut: g.r - 0.1, mid, half: Math.PI / 2 - SEAT_GAP }));
  arcs.push(towerWall());
  return { circles: [{ x: g.x, z: g.z, r: 1.3 }], obbs: entrance, arcs };
}

// The library door at the foot of the north bay, after night photos of December 2026 and a
// 2025 day photo of the health sciences block board. The roof shows bays on the north and
// south-south-west only, and only the north one has room for the drive, so the face is
// likely but not proven. `s` runs to the right of someone facing the door. Sizes are estimates.
function doorFrame() {
  const a = NOTCHES[0].a, out = [Math.sin(a), Math.cos(a)], along = [Math.cos(a), -Math.sin(a)];
  return { a, along, spot: (r, s) => [out[0] * r + along[0] * s, out[1] * r + along[1] * s] };
}

// The ramp climbs from `foot` metres out to the doors in even treads.
const RAMP = { foot: 25, tread: .55, count: 10, s0: -1.6, s1: 1.8, low: .07, rise: .038 };
const DOOR = { r: 19.4, s: -.2, half: 2.5 };

// The same frame for a point of the world: metres out from the tower's middle and `s`.
function doorLocal(x, z) {
  const { a, along } = doorFrame(), dx = x - AHS.x, dz = z - AHS.z;
  return { r: dx * Math.sin(a) + dz * Math.cos(a), s: dx * along[0] + dz * along[1] };
}

export function towerRampHeight(x, z) {
  if (Math.hypot(x - AHS.x, z - AHS.z) > RAMP.foot + 2) return 0;
  const { r, s } = doorLocal(x, z), tread = Math.ceil((RAMP.foot - r) / RAMP.tread);
  return s >= RAMP.s0 && s <= RAMP.s1 && tread > 0 && tread <= RAMP.count ? RAMP.low + tread * RAMP.rise : 0;
}

// No road kerb crosses the foot of the steps and the ramp.
export function atTowerDoor(x, z) {
  const { r, s } = doorLocal(x, z);
  return r > 20 && r < 30 && s > -6 && s < 2.2;
}

function buildEntrance(tex, tower) {
  const { a, spot } = doorFrame();
  const paint = painted(), paving = new MeshBuilder(), glass = [];
  const block = (color, r0, r1, s0, s1, y0, y1) => paint.prism(color, [spot(r0, s0), spot(r0, s1), spot(r1, s1), spot(r1, s0)], y0, y1);
  const pane = (r, s, y, w, h) => {
    const [x, z] = spot(r, s);
    glass.push(new THREE.PlaneGeometry(w, h).rotateY(a).translate(x, y + h / 2, z));
  };
  const white = '#e9e8e2', steel = '#8d9498', step = '#a9a69d';

  slab(paving, [spot(18.4, -11), spot(25, -11), spot(25, 11), spot(18.4, 11)], .02, .07);
  // White portal two storeys high, the canopy over the doors and the glazing above it.
  block(white, 22.4, 23.6, -7, -5.8, 0, 7.4);
  block(white, 22.4, 23.6, 3.2, 6.6, 0, 7.4);
  block(white, 22.4, 23.6, -5.8, 3.2, 6.5, 7.4);
  block(white, 19, 23.2, -5.8, 3.2, 3.35, 3.7);
  pane(19.4, -1.3, 3.75, 8.8, 2.7);
  for (const s of [-4, -1.3, 1.4]) block(white, 19.4, 19.55, s - .05, s + .05, 3.7, 6.5);
  pane(DOOR.r, DOOR.s, .07, 2 * DOOR.half, 3);
  for (const s of [-2.7, -.2, 2.3]) block(steel, 19.4, 19.55, s - .05, s + .05, 0, 3.1);
  pane(23.62, 4.9, .9, 2.3, 2.9);
  // Steps on the left climb to the mezzanine.
  for (let i = 0; i < 19; i++) block(step, 25 - (i + 1) * .3, 25 - i * .3, -5.6, -2.4, 0, (i + 1) * .18);
  // The ramp in the middle, with a steel rail on each side.
  for (let i = 0; i < RAMP.count; i++) block(step, RAMP.foot - (i + 1) * RAMP.tread, RAMP.foot - i * RAMP.tread, RAMP.s0, RAMP.s1, 0, RAMP.low + (i + 1) * RAMP.rise);
  for (const s of [RAMP.s0, RAMP.s1]) {
    for (let i = 0; i <= 5; i++) block(steel, 24.9 - i, 24.96 - i, s - .03, s + .03, 0, 1 + i * .069);
    for (let i = 0; i < 10; i++) block(steel, 24.96 - (i + 1) * .5, 24.96 - i * .5, s - .03, s + .03, .97 + i * .035, 1.04 + i * .035);
  }
  // Yellow barrier and the black and yellow kerbs under the two banner boards.
  for (const s of [12.2, 14.2]) block('#c9b896', 24.4, 24.48, s, s + .08, 0, 1.3);
  block('#d9a514', 24.4, 24.46, 12.3, 14.2, .35, 1.15);
  for (const s0 of [-11, 7]) for (let i = 0; i < 8; i++) block(i % 2 ? '#d2a81f' : '#2c2c2a', 24.1, 24.75, s0 + i * .5, s0 + (i + 1) * .5, 0, .24);

  const boards = [
    { text: 'LIBRARY', ground: '#b3231f', ink: '#fff', w: 2.6, h: .46, at: spot(19.65, -.2), y: 2.72 },
    { text: 'SAVEETHA', sub: 'HEALTH SCIENCES BLOCK', ground: '#e8c33a', ink: '#7a1d18', w: 4, h: 2.7, at: spot(24.4, -9), y: .3, lean: -.07 },
    { text: 'SAVEETHA', blocks: ['#c8405a', '#3b5c9c', '#8b4a8f'], ground: '#dfe3ea', ink: '#23386a', w: 4, h: 2.7, at: spot(24.4, 9), y: .3, lean: -.07 },
  ];

  tower.add(mesh(paint.build(), paint.material(tex), { name: 'ahs-entrance' }));
  tower.add(mesh(paving.build(), concreteMaterial(tex, '#c4bfb2'), { name: 'ahs-approach', cast: false }));
  tower.add(mesh(mergeGeometries(glass), paint.glass(), { name: 'ahs-doors', cast: false }));
  tower.add(signs('ahs-signs', boards.map((b) => ({ ...b, yaw: a }))));
  return entranceColliders();
}

// The tower stops a walker all round except on the ramp, which leads in to the doors.
export function towerWall() {
  const middle = NOTCHES[0].a + (RAMP.s0 + RAMP.s1) / 2 / APOTHEM, open = (RAMP.s1 - RAMP.s0) / 2 / APOTHEM;
  return { x: AHS.x, z: AHS.z, rIn: DOOR.r - 1.5, rOut: APOTHEM + .6, mid: middle + Math.PI, half: Math.PI - open };
}

// The boards, the barrier, the steps, the ramp rails and the doors stop a walker.
export function entranceColliders() {
  const { spot, along } = doorFrame();
  const collider = (r, s, hu, hv) => {
    const [x, z] = spot(r, s);
    return { x: AHS.x + x, z: AHS.z + z, hu, hv, ux: along[0], uz: along[1] };
  };
  return [collider(24.4, -9, 2, .2), collider(24.4, 9, 2, .2), collider(24.4, 13.2, 1.1, .2), collider(22.6, -4, 1.6, 2.6),
    collider(22.8, -1.6, .05, 2.6), collider(22.8, 1.8, .05, 2.6),
    collider(DOOR.r, DOOR.s, DOOR.half, .1)];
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
    pts.push({ a: wrap(n.a - n.w), p: Object.assign(at(n.a - n.w, rho(n.a - n.w)), { notch: true, edge: true }) });
    pts.push({ a: wrap(n.a), p: Object.assign(at(n.a, rho(n.a) - n.depth), { notch: true }) });
    pts.push({ a: wrap(n.a + n.w), p: Object.assign(at(n.a + n.w, rho(n.a + n.w)), { notch: true, edge: true }) });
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
function band(b, pts, y0, y1, d) {
  const out = pts.map((p, i) => {
    const prev = pts[(i + pts.length - 1) % pts.length];
    const next = pts[(i + 1) % pts.length];
    const n1 = norm([-(p[1] - prev[1]), p[0] - prev[0]]);
    const n2 = norm([-(next[1] - p[1]), next[0] - p[0]]);
    const m = norm([n1[0] + n2[0], n1[1] + n2[1]]);
    const k = d / Math.max(0.35, m[0] * n1[0] + m[1] * n1[1]);
    return [p[0] + m[0] * k, p[1] + m[1] * k];
  });
  wallQuads(b, out, y0, y1, { su: 4, sv: 4 });
  for (let i = 0; i < pts.length; i++) {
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
