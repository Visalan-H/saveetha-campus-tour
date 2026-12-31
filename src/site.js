import { FOOD_SPAWNS, inFoodSite } from './food-sites.js';
import { rng } from './rng.js';
import { onNursingPaving } from './nursing-site.js';
import { GARDEN_BALLS, GARDEN_SHRUBS, GARDEN_WOOD, HEDGES, ISLAND_TREES, alongLine, gardenBare, gardenHeight, inStarGarden } from './garden-site.js';
import { GREY_COURT, REAR_COURT, rearTreeSpot } from './court-rear.js';

const DEG = Math.PI / 180;

export function wrapAngle(a) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

const FLOOR_RING = 23 / 6;

export const RING = {
  x: 0,
  z: 0,
  floors: 6,
  floorH: FLOOR_RING,
  height: 23,
  rOut: 76,
  rLatIn: 75.4,
  rEdge: 73.4,
  rWall: 71,
  rIn: 56,
  roofOut: 76.7,
  half: 110 * DEG,
  bayW: 4,
  latticeRows: 5,
  parapet: 0.9,
  arcadeBay: 8,
  arcadeOpening: 6.2,
  apronOut: 82,
  wells: { r0: 61.5, r1: 68.5, w: 7, at: [-90, -54, -18, 18, 54, 90].map((d) => d * DEG) },
  wings: [-72, -36, 0, 36, 72].map((d) => d * DEG),
  wingHalfW: 6.5,
  wingSteps: [
    [56.2, 48, 6],
    [48, 41, 5],
    [41, 34, 4],
  ],
  porch: { x0: -9, x1: 9, z0: 76.1, z1: 89, y: 4.6, columns: [[-8.3, 88.3], [-3.6, 88.3], [3.6, 88.3], [8.3, 88.3], [-8.3, 81.5], [8.3, 81.5]] },
};

export const BLOCK = {
  x: 260,
  z: -265,
  a: 30 * DEG,
  floors: 7,
  floorH: 3.6,
  height: 25.2,
  // Outline traced from satellite captures of July and December 2024 at about
  // 0.29 m per pixel, then checked against two drone photos and issue #13.
  // Allow about 1 m. The front keeps its earlier position on the campus.
  wings: [
    // Two rear corner towers with a gap between them.
    [-65.2,-55.3,-34.8,-14.6], [-65.2,-55.3,14.6,34.8],
    [-55.3,-42.3,-27.6,27.6], [-42.3,-31.2,-27.6,-14.6], [-42.3,-31.2,14.6,27.6],
    [-31.2,-25.6,-24,-14.6], [-31.2,-25.6,14.6,24],
    // The wide middle block holds three courts in a row and two light wells.
    [-25.6,-11.8,-46.2,46.2],
    [-11.8,6,-46.2,-33], [-11.8,6,-17.4,-7.3], [-11.8,6,7.3,17.4], [-11.8,6,33,46.2],
    [6,12.4,-46.2,46.2],
    [12.4,18.4,-46.2,-24.3], [12.4,18.4,-17.9,17.9], [12.4,18.4,24.3,46.2],
    [18.4,19.4,-46.2,46.2],
    [19.4,33,-27.6,-14.6], [19.4,33,14.6,27.6],
    [33,36.5,-27.6,27.6,true], [36.5,47.2,-24,24,true],
  ].map(([u0,u1,v0,v1,lobby=false])=>({u0,u1,v0,v1,kind:'white',solar:true,lobby})),
  courts: [
    [-42.3,-25.6,-14.6,14.6], [-11.8,6,-33,-17.4], [-11.8,6,-7.3,7.3],
    [-11.8,6,17.4,33], [19.4,33,-14.6,14.6],
  ].map(([u0,u1,v0,v1])=>({u0,u1,v0,v1,u:(u0+u1)/2,v:(v0+v1)/2})),
  // Half of the head in front of the last wing, mirrored about v = 0. The orange
  // wall runs from the outer tip in to the notch, and the glass starts at the end.
  head: { root: [47.2, 24], tip: [49.6, 26], notch: [56.4, 18.7], end: [61.7, 22.3] },
  // Shallow arc of the glass front. r is the glass and colR the column centres.
  face: { u: 31.9, v: 0, r: 34.9, colR: 36.1, half: Math.asin(22.3 / 37.3), columns: 7 },
  // The recessed ground-floor glass keeps its own curve behind the columns. A storey of
  // blinds stands between the porch ledge and an upper ledge, with the maroon columns
  // running past it. Heights come from a camera fit to the front drive photo, scaled to
  // this roof. Allow about .3 m.
  drum: { u: 44, v: 0, half: 100 * DEG, ground: 4.2, ledge: 7.7, upper: 12, spandrels: [[15.55, 16.25], [18, 19.1], [22, 22.6]], crown: 23.6, entryR: 17.5 },
};

// Walkable ground floor behind the drum's doors, block coordinates. The floor
// sits level with the top entrance step. Layout is an assumption, see README.
export const LOBBY = {
  floor: 0.45,
  ceiling: BLOCK.drum.ledge - .28,
  reception: { u0: 51.7, u1: 52.55, half: 3.42 },
  displayV: 10.2,
  potRow: [52.96, 53.88, 54.8, 55.72, 56.64],
  potV: 9.32,
  back: 43.5,
  r: 17.3,
  glassR: BLOCK.drum.entryR - 0.08,
  corridor: { u0: 33.6, half: 1.4, ceiling: 3.4 },
};

// Entrance-local +z points out to the drive and +x points towards -v.
// The entrance footage shows several shallow risers. Dimensions are estimates.
export const COLLEGE_ENTRY = {
  originU: BLOCK.drum.u + BLOCK.drum.entryR + .08,
  stepLeft: -7.8,
  stepRight: 4.1,
  landingStart: -2.85,
  landingEnd: 1.85,
  stepStart: 2.75,
  risers: 5,
  potCenters: [-7.38, -6.8, -6.22, -5.64, -5.06, -4.48, -3.9, -2.34, 2.34],
  potDepth: .62,
  outerEnd: 4.35,
  rampX0: -9.35,
  rampX1: -7.95,
};

export function collegeEntryHeight(u, v) {
  const e = COLLEGE_ENTRY, x = -(v - BLOCK.drum.v), z = u - e.originU;
  if (x >= e.rampX0 && x <= e.stepRight && z >= e.landingStart && z <= e.landingEnd) return LOBBY.floor;
  if (x >= e.rampX0 && x <= e.rampX1 && z >= e.landingStart && z <= e.outerEnd) {
    return z <= e.landingEnd ? LOBBY.floor : LOBBY.floor * (e.outerEnd - z) / (e.outerEnd - e.landingEnd);
  }
  if (x >= e.stepLeft && x <= e.stepRight && z >= e.landingStart && z <= e.outerEnd) {
    const depth = (e.outerEnd-e.stepStart)/(e.risers-1);
    const down = Math.max(0, Math.ceil((z-e.stepStart)/depth));
    return LOBBY.floor * (1-down/e.risers);
  }
  return 0;
}

export const INTERIOR_ROOMS = {
  // The courtyard gallery backing extends to u=35.36.
  classroom: { u0: 35.52, u1: 42.8, v0: 1.4, v1: 10, door0: 37.4, door1: 38.8 },
  lab: { u0: 35.7, u1: 42.8, v0: -10, v1: -1.4, door0: 38.6, door1: 40 },
};
export function interiorAt(u, v) {
  for(const key in INTERIOR_ROOMS) {
    const r=INTERIOR_ROOMS[key];
    if(u>=r.u0 && u<=r.u1 && v>=r.v0 && v<=r.v1) return key;
  }
  if (u > LOBBY.back - 0.3 && Math.hypot(u - BLOCK.drum.u, v - BLOCK.drum.v) < LOBBY.glassR) return 'lobby';
  if (u > LOBBY.corridor.u0 && u <= LOBBY.back && Math.abs(v) < LOBBY.corridor.half) return 'corridor';
  return null;
}

// The photographed upper gallery is reached through the view selector. Its
// access route and full circuit are not established by the available footage.
export const GALLERY_FLOOR = BLOCK.floorH + .23;
export function inUpperGallery(u,v) {
  return u >= -44.65 && u <= -42.3 && Math.abs(v) <= 14.3;
}
export function galleryObbs() {
  return [
    blockObb(-55.3,-44.65,-27.6,27.6),
    blockObb(-44.65,-42.3,-27.6,-14.3),
    blockObb(-44.65,-42.3,14.3,27.6),
    blockObb(-42.42,-42.25,-14.3,14.3),
  ];
}

// Head outline from the last wing round the notch to the glass, on one side.
export const headSide = (side) => ['root', 'tip', 'notch', 'end'].map((k) => [BLOCK.head[k][0], side * BLOCK.head[k][1]]);
// Points along the glass front at radius r, from -v to +v.
function facePoints(r = BLOCK.face.colR + 1.2, n = 24) {
  const f = BLOCK.face;
  return Array.from({ length: n + 1 }, (_, i) => {
    const phi = f.half * (2 * i / n - 1);
    return [f.u + r * Math.cos(phi), f.v + r * Math.sin(phi)];
  });
}
// Whole head outline, wound from the -v root round the glass to the +v root.
export const headOutline = (r) => [...headSide(-1).slice(0, 3), ...facePoints(r), ...headSide(1).slice(0, 3).reverse()];

const cosB = Math.cos(BLOCK.a);
const sinB = Math.sin(BLOCK.a);

export function blockToWorld(u, v) {
  return { x: BLOCK.x + u * cosB - v * sinB, z: BLOCK.z + u * sinB + v * cosB };
}

export function worldToBlock(x, z) {
  const dx = x - BLOCK.x;
  const dz = z - BLOCK.z;
  return { u: dx * cosB + dz * sinB, v: -dx * sinB + dz * cosB };
}

export function blockObb(u0, u1, v0, v1) {
  const c = blockToWorld((u0 + u1) / 2, (v0 + v1) / 2);
  return { x: c.x, z: c.z, hu: (u1 - u0) / 2, hv: (v1 - v0) / 2, ux: cosB, uz: sinB };
}

// The vehicle drive continues around the glass front.
// The canteen side is a wider arc that meets the front at the avenue. It follows the
// road edge on the February 2017 satellite capture to about 2 m.
export const DRIVE = { u: 37, v: 0, R: 48, side: { u: 31.5, v: -9, R: 53.5 } };

// Point beside the drive, measured from its front towards +v. r counts from the
// centre of the +v arc, and the canteen side keeps the same distance to the road.
export const drivePoint = (a, r) => {
  const c = a < 0 ? DRIVE.side : DRIVE, d = r + c.R - DRIVE.R;
  return blockToWorld(c.u + d * Math.cos(a), c.v + d * Math.sin(a));
};

// Centre line of the bench walk: straight past the white block and the open yard,
// one wide arc round the garden, concentric with the drive, a right turn at the
// garden's front corner, then a last straight up to the orange wall beside the porch.
// Traced on the 2017 capture and checked against a construction-era drone view and
// the December clips. Allow about 2 m.
export const WALK = { u: DRIVE.side.u, v: DRIVE.side.v, r: 47.2, u0: -19.5, sweep: .95, turnR: 5.5, heading: 2.74, last: 14 };
WALK.run = WALK.u - WALK.u0;
// The right turn lies between the 36 LPA and 44 LPA boards (contributor, 20 December 2026).
WALK.turn = WALK.run + WALK.r * WALK.sweep;
WALK.exit = WALK.turn + WALK.turnR * (WALK.heading - WALK.sweep);
WALK.end = WALK.exit + WALK.last;
// Centre of the right turn.
const turnU = WALK.u + (WALK.r - WALK.turnR) * Math.sin(WALK.sweep);
const turnV = WALK.v - (WALK.r - WALK.turnR) * Math.cos(WALK.sweep);
// Arc length where the white block ends and the open yard behind the walk begins.
WALK.yard = 19.4 - WALK.u0;
// Concrete forecourt between the last straight and the planted bed by the doors (111523,
// 4.7 to 6 s). The bed edge is read off the porch columns, one bay from the orange wall.
export const FORECOURT_EDGE = -14;
// Planted island between the covered drive and the road (104606, and 104623 at 0 to 10 s
// and 33 to 37 s). Its kerb runs right behind the porch columns and along the road, and
// closes in a round end one bay from each outer column. Allow about 1 m.
export const ENTRANCE_BED = { tip: -FORECOURT_EDGE, nose: 5, inner: BLOCK.face.colR + .75 };
// The covered drive comes back out to the road between the island and this line. The clip
// shows a kerb there from the last column outwards. Its angle is an estimate.
export const PORCH_EXIT = 22.3;
// Walkable line from the end of the palm avenue, along the drive, in between two columns
// and up to the steps.
export const DOOR_ROUTE = [[77.7, -36], [81.5, -28], [83.9, -19.6], [69.8, -16.2], [66.6, -12.6], [65, -7.5], [66.6, -3.5], [66.6, 0]];

// Edge of the drive, as u at a given v: beside the planted bed, or with side 1 the outer one.
export function roadEdgeAt(v, side = -1) {
  const c = v < DRIVE.side.v ? DRIVE.side : DRIVE, r = c.R + side * ROAD_W / 2;
  return v < 0 && v >= DRIVE.side.v ? c.u + r : c.u + Math.sqrt(r * r - (v - c.v) ** 2);
}

// Kerb line of the island at a given v: u on the porch side, then on the road side. The
// right corner is cut straight in front of the SEC letters (ALlQaSZVbis at 0:05).
export function entranceBedEdges(v) {
  const { tip, nose, inner } = ENTRANCE_BED, f = BLOCK.face;
  const near = f.u + Math.sqrt(inner * inner - (v - f.v) ** 2), far = roadEdgeAt(v) - .12;
  const t = Math.min(1, Math.max(0, (Math.abs(v) - tip + nose) / nose)), round = Math.sqrt(1 - t * t);
  if (v < 0) {
    const cut = signKerb(v), gap = Math.max(0, 1 - Math.abs(far - cut) / 2);
    return [signKerb(-tip) + (near - signKerb(-tip)) * round, Math.min(far, cut) - gap * gap / 2];
  }
  const middle = (near + far) / 2, half = (far - near) / 2 * round;
  return [middle - half, middle + half];
}

// Closed kerb line, along the road and back behind the columns.
export function entranceBedOutline() {
  const { tip, nose } = ENTRANCE_BED, straight = tip - nose, end = [];
  for (let i = 0; i < 10; i++) end.push(straight + nose * Math.cos(i * Math.PI / 20));
  const vs = end.map((v) => -v);
  for (let v = -straight; v <= straight; v++) vs.push(v);
  vs.push(...end.reverse());
  return [...vs.map((v) => [entranceBedEdges(v)[1], v]), ...vs.slice(1, -1).reverse().map((v) => [entranceBedEdges(v)[0], v])];
}

// Points at even steps along a closed line, with the heading from +u towards +v.
export function alongOutline(points, step) {
  const sides = points.map((a, i) => {
    const b = points[(i + 1) % points.length];
    return { a, b, length: Math.hypot(b[0] - a[0], b[1] - a[1]) };
  });
  const total = sides.reduce((sum, side) => sum + side.length, 0), n = 2 * Math.round(total / step / 2), out = [];
  let i = 0, start = 0;
  for (let k = 0; k < n; k++) {
    const at = (k + .5) * total / n;
    while (at > start + sides[i].length) start += sides[i++].length;
    const { a, b, length } = sides[i], t = (at - start) / length;
    out.push({ u: a[0] + (b[0] - a[0]) * t, v: a[1] + (b[1] - a[1]) * t, h: Math.atan2(b[1] - a[1], b[0] - a[0]) });
  }
  return out;
}

export function inEntranceBed(u, v, pad = 0) {
  const { tip } = ENTRANCE_BED;
  if (Math.abs(v) >= tip + pad) return false;
  const [near, far] = entranceBedEdges(Math.max(-tip, Math.min(tip, v)));
  return u > near - pad && u < far + pad;
}

// Outline of the drive under the porch roof. It joins the forecourt on the canteen side,
// fills the corners round the island, and tucks under the road and the lobby.
export function porchDriveOutline() {
  const { notch, end } = BLOCK.head, road = [];
  for (let v = PORCH_EXIT; v > FORECOURT_EDGE; v--) road.push([roadEdgeAt(v) + .35, v]);
  const join = FORECOURT_EDGE - .15; // Overlaps the forecourt, so no ground shows between them.
  return [[notch[0], join], notch, [end[0], PORCH_EXIT], ...road, [roadEdgeAt(join) + .35, join]];
}

export function onPorchDrive(u, v, pad = 0) {
  const { notch, end } = BLOCK.head;
  if (v < FORECOURT_EDGE - pad || v > PORCH_EXIT + pad || u > roadEdgeAt(v) + pad) return false;
  const wall = notch[0] + Math.max(0, (v - notch[1]) / (end[1] - notch[1])) * (end[0] - notch[0]);
  return u > wall - pad && !inEntranceBed(u, v, -pad);
}
// Paved drive between the yard and the garden, block coordinates. Width estimated.
export const CROSS_DRIVE = { u0: 44.6, u1: 48.2, v0: -54, v1: -26.2 };
// Raised kerb beside the rings in 111433. Height above the ground is estimated.
export const WALK_LIFT = .32;

// Lateral bands across the walk, in metres outward (towards the road) from the
// seat centre line. The outer kerb follows the pavement.
export const WALK_BANDS = {
  soil: [-1.62, -.42], ledge: [-.42, .5], trench: [.5, .9], strip: [.9, 2.04], kerb: [2.04, 2.28],
};

// Block point and heading (radians from +u towards +v) at arc length s along
// the centre line and w metres outward.
export function walkPoint(s, w = 0) {
  if (s <= WALK.run) return { u: WALK.u0 + s, v: WALK.v - WALK.r - w, h: 0 };
  if (s <= WALK.turn) {
    const h = (s - WALK.run) / WALK.r, r = WALK.r + w;
    return { u: WALK.u + r * Math.sin(h), v: WALK.v - r * Math.cos(h), h };
  }
  const h = Math.min(WALK.heading, WALK.sweep + (s - WALK.turn) / WALK.turnR), r = WALK.turnR + w;
  const past = Math.max(0, s - WALK.exit);
  return { u: turnU + r * Math.sin(h) + past * Math.cos(h), v: turnV - r * Math.cos(h) + past * Math.sin(h), h };
}

export function walkLocal(u, v) {
  const du = u - WALK.u, dv = v - WALK.v;
  if (du <= 0) return { s: u - WALK.u0, w: -WALK.r - dv };
  const round = Math.atan2(du, -dv);
  if (round <= WALK.sweep) return { s: WALK.run + WALK.r * round, w: Math.hypot(du, dv) - WALK.r };
  const tu = u - turnU, tv = v - turnV, h = WALK.heading;
  const past = tu * Math.cos(h) + tv * Math.sin(h);
  if (past > 0) return { s: WALK.exit + past, w: tu * Math.sin(h) - tv * Math.cos(h) - WALK.turnR };
  return { s: WALK.turn + WALK.turnR * (Math.atan2(tu, -tv) - WALK.sweep), w: Math.hypot(tu, tv) - WALK.turnR };
}

const treesBeside = (list) => list.map(([s, w, scale], i) => {
  const p = walkPoint(s, w);
  return { ...blockToWorld(p.u, p.v), s: scale, r: .45, rot: i * 2.4, open: true };
});
// Large spreading trees with an `open` crown shade the seats and fill the garden in the
// 2025 walk and the college's own drone film. One dark tree stands beside the white
// block. Estimates.
export const GARDEN_TREES = treesBeside([
  [73.6, -3.2, 1.5], [82.2, -2.1, 1.6], [86.4, -3.6, 1.45], [91.4, -3.6, 1.6], [WALK.exit + 8.6, -4.6, 1.1],
  [76.5, -10, 1.45], [83.5, -10.5, 1.6], [90, -10, 1.5], [82.5, -17, 1.2], [90, -17, 1.05],
  [33, -4.4, 1.2],
]);
// Two royal palms stand between the boards, right behind the row by the porch (111523, 0 s).
export const ROW_PALMS = [[WALK.exit + 6.2, -1.5, .95], [WALK.exit + 9.2, -1.6, 1]].map(([s, w, scale], i) => {
  const p = walkPoint(s, w);
  return { ...blockToWorld(p.u, p.v), s: scale, r: .27, rot: i * 2.1, royal: true };
});
// Trees on the verge between the road and the factory wall. Spacing estimated.
export const VERGE_TREES = treesBeside([[16, 14.6, 1.2], [23, 13, 1.35], [30, 12.7, 1.2], [37, 13, 1.4], [44, 12.8, 1.25], [51, 13, 1.3]]);
// Tall stained wall of the factory across the road (YumWrTOYGYM, 16:21 and
// 8UjUCtYwEAo, 9:52), block coordinates. It ends where the films stop showing it.
// Its line and height are estimates.
export const FACTORY_WALL = {
  height: 4.2,
  points: [
    ...Array.from({ length: 13 }, (_, i) => walkPoint(WALK.run + WALK.r * .079 * (12 - i), 16.3)).map(({ u, v }) => [u, v]),
    [4, -72.5], [-17, -75.6],
  ],
};

// Collision box centred at arc length s and w metres outward, turned to the
// walk heading. hu runs along the walk and hv across it.
export function walkObb(s, w, hu, hv) {
  const p = walkPoint(s, w), c = blockToWorld(p.u, p.v), a = BLOCK.a + p.h;
  return { x: c.x, z: c.z, hu, hv, ux: Math.cos(a), uz: Math.sin(a) };
}

// True on the ledge, trench, paver strip and kerb, padded all round.
export function onRoadsideWalk(u, v, pad = 0) {
  const { s, w } = walkLocal(u, v);
  return s > -pad && s < WALK.end + pad && w > WALK_BANDS.ledge[0] - pad && w < WALK_BANDS.kerb[1] + pad;
}

// The garden behind the seats is bare soil.
function inBenchGarden(u, v) {
  const { s, w } = walkLocal(u, v);
  return u > CROSS_DRIVE.u1 && v < -BLOCK.head.notch[1] && s < WALK.end && w < 0;
}

// Seeded trees stay out of the garden, where the trees are placed by hand, and off the wall.
function besideBenchWalk(u, v) {
  const { s, w } = walkLocal(u, v);
  if (u > CROSS_DRIVE.u0 && s < WALK.end + 2 && w > -24 && w < WALK_BANDS.kerb[1]) return true;
  const { points } = FACTORY_WALL;
  return points.some(([a, b], i) => i && segDist(u, v, { x: points[i - 1][0], z: points[i - 1][1] }, { x: a, z: b }) < 1);
}

export function ringWingObb(th, ra, rb) {
  const rm = (ra + rb) / 2;
  return {
    x: RING.x + Math.sin(th) * rm,
    z: RING.z + Math.cos(th) * rm,
    hu: RING.wingHalfW,
    hv: (ra - rb) / 2,
    ux: Math.cos(th),
    uz: -Math.sin(th),
  };
}

const r6 = (u) => blockToWorld(u, 62);
const R6A = r6(-25);
const R6B = r6(150);
// The connecting road meets the college road where the walled road from the
// south arrives, seen on the 4 March 2026 imagery.
const R5B = r6(23);
const arcPt = (th, R) => ({ x: Math.sin(th) * R, z: Math.cos(th) * R });
// Keep the link outside the walled yard seen in March 2026 imagery, and west
// of the open gallery as the owner's marked map shows.
const turn = arcPt(160 * DEG, 102);
const corner = { x:turn.x, z:-116 };
const R5A = {x:238,z:-114};
// South of the link the walled road runs on to the east-west road. Its course
// past the farm plot is hidden by trees and is a guess.
const S0 = {x:221,z:2}, S1 = {x:257,z:14}, S2 = {x:257,z:102};
export const YARD_LINK = [turn,corner,R5A];
export const inYard = (x,z,pad=0) => x>=70-pad && x<=102+pad && z>=-112-pad && z<=-81+pad;

export const ROAD_W = 8;
// Owner's marked map, 13 December 2026, scaled against the lattice ring.
// The tower sits south of the ring road; the road to the south runs west of it.
export const AHS = { x: 88, z: 131, r: 22.9, floors: 12, floorH: 3.3 };
export const GALLERY = { x: 58, z: -100, r: 9 };
// Approximate bank traced from the satellite view, in campus metres.
// March 2026 aerial, local-references/hostels/map.jpg. Keep clockwise in x,z
// and convex so the bank half-plane tests also work with a vegetation buffer.
export const BANK = [[10,-256],[14,-293],[25,-302],[90,-314],[105,-312],
  [167,-271],[178,-259],[175,-241],[159,-233],[42,-237],[17,-243]];
export function inPond(x,z,pad=0) {
  return BANK.every(([a,b],i) => {
    const [c,d] = BANK[(i+1)%BANK.length];
    return (c-a)*(z-b)-(d-b)*(x-a) >= -pad*Math.hypot(c-a,d-b);
  });
}
// Four gaps in the trees on the March 2026 satellite view and the OpenStreetMap road lie on
// one straight line, good to about 5 m. The avenue follows it from the drive to the gate.
export const GATE = {x:602,z:-212.4};
export const AVENUE_START = blockToWorld(...DOOR_ROUTE[0]);
export const AVENUE_LENGTH = Math.hypot(GATE.x-AVENUE_START.x,GATE.z-AVENUE_START.z);
export function avenuePoint(distance,side=0) {
  const dx=(GATE.x-AVENUE_START.x)/AVENUE_LENGTH, dz=(GATE.z-AVENUE_START.z)/AVENUE_LENGTH;
  return {x:AVENUE_START.x+dx*distance-dz*side,z:AVENUE_START.z+dz*distance+dx*side};
}
const drive = blockToWorld(DRIVE.u, DRIVE.v);
const DRIVE_END = Math.PI / 6;
export const ROADS = [
  { kind: 'arc', x: 0, z: 0, R: 102, mid: Math.PI, half: Math.PI / 2 },
  { kind: 'line', a: { x: -102, z: 0 }, b: { x: -102, z: 102 } },
  { kind: 'line', a: { x: 102, z: 0 }, b: { x: 102, z: 102 } },
  { kind: 'line', a: { x: -235, z: 102 }, b: { x: -21, z: 102 } },
  { kind: 'line', a: R5A, b: R5B },
  { kind: 'line', a: R6A, b: R5B },
  // The drive runs to the porch exit, where the side road takes over.
  { kind: 'arc', ...drive, R: DRIVE.R, mid: Math.PI/2-BLOCK.a-DRIVE_END/2, half: DRIVE_END/2, campus: true },
  // Keep the back lane north of the tensile roof and its service apron.
  // These lengths keep the number of roadside trees, so planting keeps its random sequence.
  ...[[31.5,-62.5,6,-62.5],[6,-62.5,-17.9,-70],[-17.9,-70,-88,-70],[-88,-70,-88,-54]].reverse()
    .map(([u,v,x,z])=>({kind:'line',a:blockToWorld(u,v),b:blockToWorld(x,z),campus:true})),
  { kind: 'line', a: R5A, b: S0 },
  { kind: 'line', a: {x:-102,z:102}, b:{x:-102,z:265} },
  { kind: 'line', a: {x:44,z:102}, b:{x:44,z:227} },
  { kind: 'line', a: S0, b: S1 },
  { kind:'line', a:{x:21,z:102}, b:{x:165,z:102},campus:true },
  { kind:'line',a:turn,b:corner },
  { kind:'line',a:corner,b:R5A },
  { kind:'arc',x:0,z:102,R:21,mid:0,half:Math.PI/2,campus:true },
  { kind:'line', a:S1, b:S2 },
  { kind:'line', a:{x:165,z:102}, b:{x:645,z:102} },
  // The clock island is distinct from the fountain by the lattice entrance.
  { kind:'arc', x:44,z:239,R:12,mid:0,half:Math.PI,campus:true },
  { kind:'line',a:{x:44,z:251},b:{x:44,z:275},campus:true },
  // The approach splits into two carriageways around the gate divider. These
  // lanes get no roadside trees, so planting keeps its random sequence.
  ...[-1,1].flatMap((s)=>[[44,275,44+6.8*s,284],[44+6.8*s,284,44+6.8*s,304],[44+6.8*s,304,44,313]])
    .map(([ax,az,bx,bz])=>({kind:'line',a:{x:ax,z:az},b:{x:bx,z:bz},gate:true})),
  { kind:'line',a:{x:44,z:313},b:{x:44,z:330},gate:true },
  // The canteen side of the drive comes last, because planting picks roads by index.
  { kind: 'line', a: blockToWorld(DRIVE.u+DRIVE.R,0), b: blockToWorld(DRIVE.u+DRIVE.R,DRIVE.side.v), campus: true },
  { kind: 'arc', ...blockToWorld(DRIVE.side.u,DRIVE.side.v), R: DRIVE.side.R, mid: 3*Math.PI/4-BLOCK.a, half: Math.PI/4, campus: true },
];

// Signed distance to the edge of a closed line, above 0 inside. Far outside, it returns the
// distance to the box around the line, which is quicker and never too long.
function depthIn(line, x, z) {
  const { x0, x1, z0, z1, points } = line;
  const away = Math.max(x0 - x, x - x1, z0 - z, z - z1);
  if (away > 6) return -away;
  let inside = false, edge = Infinity;
  for (const [i, [ax, az]] of points.entries()) {
    const [bx, bz] = points[(i + 1) % points.length];
    edge = Math.min(edge, segDist(x, z, { x: ax, z: az }, { x: bx, z: bz }));
    if ((az > z) !== (bz > z) && x < ax + (z - az) / (bz - az) * (bx - ax)) inside = !inside;
  }
  return inside ? edge : -edge;
}
function closedLine(points) {
  const xs = points.map((p) => p[0]), zs = points.map((p) => p[1]);
  return { points, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
}

// Where the line through a and b meets the line through c and d.
function crossing([a, b], [c, d]) {
  const dx = b.x - a.x, dz = b.z - a.z, ex = d.x - c.x, ez = d.z - c.z;
  const t = ((c.x - a.x) * ez - (c.z - a.z) * ex) / (dx * ez - dz * ex);
  return { x: a.x + dx * t, z: a.z + dz * t };
}

// Points about 1 m apart on a smooth curve through the given ones, with the direction of travel.
function smoothLine(knots) {
  const out = [];
  for (let i = 0; i < knots.length - 1; i++) {
    const [p, a, b, q] = [knots[Math.max(0, i - 1)], knots[i], knots[i + 1], knots[Math.min(knots.length - 1, i + 2)]];
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z)), last = i === knots.length - 2;
    for (let k = 0; k < steps + last; k++) {
      const t = k / steps, at = (n) => a[n] + .5 * t * (b[n] - p[n] + t * (2 * p[n] - 5 * a[n] + 4 * b[n] - q[n] + t * (3 * (a[n] - b[n]) + q[n] - p[n])));
      out.push({ x: at('x'), z: at('z') });
    }
  }
  return out.map((point, i) => {
    const from = out[Math.max(0, i - 1)], to = out[Math.min(out.length - 1, i + 1)], length = Math.hypot(to.x - from.x, to.z - from.z);
    return { ...point, dx: (to.x - from.x) / length, dz: (to.z - from.z) / length };
  });
}

// Closed line through the corners, each cut by an arc of radius r.
function roundCorners(corners) {
  return corners.flatMap((p, i) => {
    const [a, b] = [corners.at(i - 1), corners[(i + 1) % corners.length]].map((q) => {
      const length = Math.hypot(q.x - p.x, q.z - p.z);
      return { x: (q.x - p.x) / length, z: (q.z - p.z) / length };
    });
    const half = Math.acos(a.x * b.x + a.z * b.z) / 2, cut = p.r / Math.tan(half), out = p.r / Math.sin(half) / (2 * Math.cos(half));
    const c = { x: p.x + (a.x + b.x) * out, z: p.z + (a.z + b.z) * out };
    const from = Math.atan2(p.z + a.z * cut - c.z, p.x + a.x * cut - c.x);
    const sweep = wrapAngle(Math.atan2(p.z + b.z * cut - c.z, p.x + b.x * cut - c.x) - from), steps = Math.ceil(Math.abs(sweep) / .15);
    return Array.from({ length: steps + 1 }, (_, k) => [c.x + p.r * Math.cos(from + sweep * k / steps), c.z + p.r * Math.sin(from + sweep * k / steps)]);
  });
}

// The road on the south side of the palm island. It leaves the avenue at the tip of the island
// and joins the drive beside the bus park. Trees hide its middle on the satellite view, so
// allow about 8 m there.
export const SOUTH_ROAD = { a: { x: 327.5, z: -209.9 }, b: { x: 400.4, z: -247.7 }, w: 7 };
const southLength = Math.hypot(SOUTH_ROAD.b.x - SOUTH_ROAD.a.x, SOUTH_ROAD.b.z - SOUTH_ROAD.a.z);
// side counts from the centre line towards the buses, as it does on the avenue.
export function southRoadPoint(distance, side = 0) {
  const { a, b } = SOUTH_ROAD, dx = (b.x - a.x) / southLength, dz = (b.z - a.z) / southLength;
  return { x: a.x + dx * distance - dz * side, z: a.z + dz * distance + dx * side };
}
const avenueLine = (side) => [avenuePoint(0, side), avenuePoint(AVENUE_LENGTH, side)];
const southLine = (side) => [southRoadPoint(0, side), southRoadPoint(southLength, side)];
export const AVENUE_W = 8;

// The palm island between those two roads: a lawn with a round end by the drive and a blunt tip
// down the avenue (R24 and R25 from the college roof, R22 from the tip). The two roads fix its
// size to about 5 m. The corner radii are read by eye.
const islandFront = (() => {
  const c = blockToWorld(DRIVE.side.u, DRIVE.side.v), r = DRIVE.side.R + ROAD_W / 2 + .3, turn = .3;
  const p = { x: c.x + r * Math.cos(turn), z: c.z + r * Math.sin(turn) };
  return [p, { x: p.x + Math.sin(turn), z: p.z - Math.cos(turn) }];
})();
const besideAvenue = avenueLine(AVENUE_W / 2 + .2), besideSouth = southLine(-SOUTH_ROAD.w / 2 - .2);
export const PALM_ISLAND = closedLine(roundCorners([
  { ...crossing(islandFront, besideAvenue), r: 9 }, { ...crossing(besideAvenue, besideSouth), r: 2 }, { ...crossing(besideSouth, islandFront), r: 9 },
]));
export const inPalmIsland = (x, z, pad = 0) => depthIn(PALM_ISLAND, x, z) > -pad;

// Outer edge of the drive in front of the island and the bus park, from one v to another.
const driveEdge = (from, to, over = 0) => Array.from({ length: Math.ceil(Math.abs(to - from)) + 1 }, (_, i) => {
  const v = from + (to - from) * i / Math.ceil(Math.abs(to - from)), p = blockToWorld(roadEdgeAt(v, 1) - over, v);
  return [p.x, p.z];
});
// Along the drive, where the south road's far kerb leaves it, in block coordinates.
const SOUTH_MOUTH = 24;
const flat = (p) => [p.x, p.z];
// Where the south road's far kerb meets the avenue.
export const FORK_END = crossing(avenueLine(AVENUE_W / 2), southLine(SOUTH_ROAD.w / 2));
// The road along the south side of the college, from the end of the drive to the road beside the
// pink hostel. R04 and the 2024 and 2026 satellite views show it bend away from the drive and
// follow the wall. Traced by eye, then moved up to 6 m to clear the porch exit and the corner of
// the last wing where the model stands. It starts on the drive, as wide as the drive, so no lawn
// shows between them, and ends at the junction patch.
export const SIDE_ROAD = (() => {
  const onDrive = (a) => blockToWorld(DRIVE.u + DRIVE.R * Math.cos(a), DRIVE.v + DRIVE.R * Math.sin(a));
  const line = smoothLine([onDrive(DRIVE_END - .3), onDrive(DRIVE_END - .15), onDrive(DRIVE_END), { x: 309, z: -202.4 }, { x: 301, z: -202.4 }, { x: 291, z: -205 }, { x: 279, z: -208.2 }, { x: 267, z: -209.6 }, { x: 257.5, z: -207 }, R5B]).filter((p) => Math.hypot(p.x - R5B.x, p.z - R5B.z) > 2);
  const sides = [-1, 1].map((side) => line.map(({ x, z, dx, dz }, i) => {
    const half = side * (7 + Math.min(1, Math.max(0, 2.2 - i / 12))) / 2;
    return { x: x + dz * half, z: z - dx * half, dx, dz };
  }));
  // The first side faces the college, the second one the wall.
  return { kind: 'area', surface: 'avenue', line, sides, ...closedLine([...sides[0], ...[...sides[1]].reverse()].map(flat)) };
})();

// The grey concrete footpath on the bus side of the south road (R24). Its painted kerb stops where
// the buses drive in, and the concrete opens out there. Its width and far end are read by eye.
export const FOOTPATH = { kind: 'area', surface: 'footpath', from: 14, to: 46, side: SOUTH_ROAD.w / 2 - .1, w: 3.5 };
Object.assign(FOOTPATH, closedLine([[FOOTPATH.from, 0], [FOOTPATH.to, 0], [FOOTPATH.to, FOOTPATH.w], [FOOTPATH.from, FOOTPATH.w]]
  .map(([s, w]) => flat(southRoadPoint(s, FOOTPATH.side + w)))));
export const BUS_APRON = { kind: 'area', surface: 'avenue', ...closedLine([
  // It runs under the road and the footpath, so no sand shows between them.
  ...driveEdge(26, SOUTH_MOUTH, .35), ...[southRoadPoint(FOOTPATH.to, FOOTPATH.side - 1.5), southRoadPoint(FOOTPATH.to, FOOTPATH.side + .3), southRoadPoint(FOOTPATH.from, FOOTPATH.side + .3), southRoadPoint(FOOTPATH.from, FOOTPATH.side + FOOTPATH.w),
    southRoadPoint(FOOTPATH.from + 5, FOOTPATH.side + FOOTPATH.w), { x: 340, z: -207.8 }, { x: 331, z: -203.6 }].map(flat),
]) };

// The plain wall between the college ground and the plots outside. Its shadow on the March 2026
// satellite view gives its line and a height of about 1.7 m. It stands about 2 m further out here,
// because the side road does. Trees hide it past the first buses, so it ends there. The short
// return to the hostel wall is a guess.
export const SIDE_WALL = { height: 1.7, half: .11, runs: [[254.2, -189.4], [257.2, -196.4], [303, -194.3], [318, -192.7], [336, -190.6]]
  .map(([x, z]) => ({ x, z })).flatMap((a, i, all) => {
    const b = all[i + 1];
    if (!b) return [];
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    return [{ a, b, x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, hu: length / 2, hv: .11, ux: (b.x - a.x) / length, uz: (b.z - a.z) / length }];
  }) };
const besideWall = (x, z, pad) => SIDE_WALL.runs.some(({ a, b }) => segDist(x, z, a, b) < SIDE_WALL.half + pad);

// Large trees between the side road and the college. The satellite views show one closed canopy,
// so the trunks are estimates.
const SIDE_TREES = [[271, -218.5, 1.2], [280, -216.5, 1.35], [289, -213.5, 1.3], [298, -211, 1.15], [265, -221.5, 1.05],
  // Behind the wall.
  [264, -191.5, 1.2], [275, -190, 1.35], [287, -189, 1.25], [299, -188.5, 1.3], [310, -187.2, 1.2], [321, -186, 1.15]]
  .map(([x, z, s], i) => ({ x, z, s, r: .42, rot: i * 2.4 }));
// One tree stands alone by the bus entrance in all three satellite views.
export const ENTRANCE_TREE = { x: 324, z: -200.2, s: .8, r: .42, rot: 2 };
// A coconut palm grows through the footpath (R24).
const FOOTPATH_PALM = { ...southRoadPoint(20, 6), s: .8, r: .3, rot: 1.2 };
// Low scrub in the soil under the trees and along the back of the footpath.
const SIDE_SHRUBS = [...[[284, -219], [276, -221], [293, -216.5], [285, -211.8], [303, -209.8], [272, -214.6], [294, -209.6], [267, -215.6]]
  .map(([x, z]) => ({ x, z })), ...[24, 26.2, 29, 31.5, 38, 42].map((s) => southRoadPoint(s, FOOTPATH.side + FOOTPATH.w + .5))]
  .map((p, i) => ({ ...p, s: .75 + .2 * Math.sin(i * 2.7), rot: i * 1.9 }));

// Everything paved round the island apart from the avenue.
const forkMouth = avenuePoint(3.6, AVENUE_W / 2);
export const FORK = { kind: 'area', surface: 'avenue', hole: PALM_ISLAND, ...closedLine([
  flat(FORK_END), flat(forkMouth), ...driveEdge(worldToBlock(forkMouth.x, forkMouth.z).v, SOUTH_MOUTH, .35),
]) };

// The road that climbs beside the pink hostel, from a February 2023 campus video.
// Lengths run north from its foot and sides run east from its centre line, in
// metres. Positions are read off the video and the March 2026 satellite photo.
// Allow 2 m. The south end of both sides is out of view, so where they start is a guess.
export const HOSTEL_ROAD = {
  a: R5A, b: R5B, from: 26, to: 81,
  edge: { west: -4, east: 3.3 },
  parapet: [33, 44], box: 45, screen: [49.2, 78], end: 81.5,
  bed: [3.55, 6.35], wall: { side: 6.4, from: 28, to: 77, height: 3.2 },
  pylon: { x: 257.2, z: -180.5, half: 1.9, height: 20 },
};
const climb = Math.hypot(R5B.x - R5A.x, R5B.z - R5A.z), climbX = (R5B.x - R5A.x) / climb, climbZ = (R5B.z - R5A.z) / climb;
export const hostelRoadPoint = (s, w = 0) => ({ x: R5A.x + climbX * s - climbZ * w, z: R5A.z + climbZ * s + climbX * w });
export function hostelRoadLocal(x, z) {
  const dx = x - R5A.x, dz = z - R5A.z;
  return { s: dx * climbX + dz * climbZ, w: dz * climbX - dx * climbZ };
}
// Tall bushes behind the wall, up to the pylon. The video shows only their tops. They
// grow from the ground, because the college side is open.
const WALL_BUSHES = Array.from({ length: 4 }, (_, i) =>
  ({ ...hostelRoadPoint(60.2 + i * 2.6, 10.4 + .4 * Math.sin(i * 3)), s: 3.6 + .4 * Math.sin(i * 4), rot: i * 2 }));
// True on the road, its walls and its planted bed, and under the pylon.
export function besideHostelRoad(x, z, pad = 0) {
  const { s, w } = hostelRoadLocal(x, z), h = HOSTEL_ROAD, t = h.pylon;
  return (s > h.from - pad && s < h.end + pad && w > -5.6 - pad && w < h.wall.side + .4 + pad) ||
    CONTEXT.some((b) => b.late && inObb(x, z, contextObb(b), pad)) || (Math.abs(x - t.x) < t.half + .5 + pad && Math.abs(z - t.z) < t.half + .5 + pad);
}

// The ground in front of the Noyyal hostel door. A March 2023 video walks the paved path
// between a sandy yard and the door. A July 2023 video shows the paved court, the clipped
// hedge and the new garden bed. The trees and the sand follow the February 2023 satellite
// photo, moved so that its stair tower meets ours. Sizes are estimated from the people in the
// videos. Allow 2 m.
export const NOYYAL = {
  door: 43.65, front: -157, hedge: -156.2,
  court: closedLine([[35.6, -155.6], [51.4, -155.6], [57.4, -153.4], [57.4, -143.6], [42.8, -143.6], [42.8, -119.8], [39.4, -119.8], [39.4, -146.5], [35.6, -146.5]]),
  // Three treads, the highest first (December 2026).
  steps: [{ west: 41.95, east: 45.35, front: -156.1, top: .3 }, { west: 41.85, east: 45.45, front: -155.75, top: .2 }, { west: 41.75, east: 45.55, front: -155.4, top: .1 }],
  bed: closedLine(roundCorners([[43.4, -151.6], [56, -151.6], [56, -147], [43.4, -147]].map(([x, z]) => ({ x, z, r: 1.8 })))),
  yard: { x0: 7, x1: 79, z0: -168.6, z1: -120.2 },
  // The gate beside the brick block (December 2026 night photos). The photos show the gate, the
  // open ground before it and the low ramp. The course of the path behind it is an estimate.
  gate: { x0: 88.4, x1: 91.6, z: -130.6 },
  ramp: { west: 89.85, east: 91.35, front: -129, sill: [-130.2, -130.9], back: -132, top: .18 },
  apron: { x0: 79, x1: 92, z0: -129.6, z1: -119.8 },
  path: closedLine([[91.1, -129.6], [91.1, -142.4], [82.5, -152.3], [57.4, -152.3], [57.4, -150.1], [81.5, -150.1], [88.9, -141.6], [88.9, -129.6]]),
};
export const inNoyyalCourt = (x, z, pad = 0) => depthIn(NOYYAL.court, x, z) > -pad;
// The path to the gate and the open ground before it. Nothing seeded is drawn there. The
// seeded trunks stay in the plan and campus.js drops their colliders.
export function onNoyyalWay(x, z, pad = 0) {
  const a = NOYYAL.apron;
  return depthIn(NOYYAL.path, x, z) > -pad || x > a.x0 - pad && x < a.x1 + pad && z > a.z0 - pad && z < a.z1 + pad;
}
// How much sand covers the grass, from 0 to 1. It thins out along a ragged edge.
export function noyyalSand(x, z) {
  const { x0, x1, z0, z1 } = NOYYAL.yard, inside = Math.min(x - x0, x1 - x, z - z0, z1 - z);
  if (inside <= 0) return 0;
  const ragged = 1.6 + 1.1 * Math.sin(x * .9 + z * .4) + .8 * Math.sin(z * 1.3 - x * .5) + .5 * Math.sin(x * 2.9 + 1) * Math.sin(z * 3.1);
  return Math.min(1, Math.max(0, (inside - Math.max(0, ragged)) / 1.6));
}
const NOYYAL_TREES = [
  [34.5, -148.6, 1.15], [24, -149, 1.35], [11.5, -150, .85], [11, -139, 1.2], [23, -133, .85], [36.4, -134.6, 1.25],
  [47.8, -132, 1.25], [55, -128, 1.15], [66, -129.5, 1.2], [71, -146, 1.35], [59.8, -148.6, 1.1],
].map(([x, z, s], i) => ({ x, z, s, r: .4, rot: i * 2.3, open: i % 3 === 0 }));
// Clipped hedge along the front, one clump a metre, with a gap for the steps.
const NOYYAL_HEDGE = Array.from({ length: 15 }, (_, i) => 36.5 + i * 1.02).filter((x) => x < 41.2 || x > 46)
  .map((x, i) => ({ x, z: NOYYAL.hedge, s: 1.12 + .05 * Math.sin(i * 2.2), rot: i % 2 * Math.PI }));

// Two small feathery trees stand in the bed near the top.
const BED_TREES = [[65.5, 5.2, .4], [70.4, 5.3, .46]].map(([s, w, scale]) =>
  ({ ...hostelRoadPoint(s, w), s: scale, r: .2, rot: s }));

// In the video the shade of large trees falls over the lower road from the east. The
// trees themselves are out of view, so their places are a guess.
const SHADE_TREES = [[31, 9.6, 1.25], [40.5, 9.9, 1.35], [50, 10.2, 1.2]].map(([s, w, scale], i) =>
  ({ ...hostelRoadPoint(s, w), s: scale, r: .45, rot: i * 2.1, open: true }));

// The granite steps and the ramp to the doors of the brick hostel (5k), whose front stands at `back`.
export const PORCH_STEPS = { west: 121, east: 129, back: -129, front: -122.6, tread: .32, rise: .15, count: 6, top: .9 };
export const PORCH_RAMP = { west: 113.4, east: PORCH_STEPS.west, back: -128.9, front: -127.5 };
// Height of the floor on the steps at the hostel doors, and 0 on the ground.
export function hostelStepHeight(x, z) {
  const s = PORCH_STEPS, r = PORCH_RAMP;
  if (x >= s.west && x <= s.east && z >= s.back && z < s.front) return Math.min(s.count, Math.ceil((s.front - z) / s.tread)) * s.rise;
  if (x >= r.west && x < r.east && z >= r.back && z <= r.front) return s.top * (x - r.west) / (r.east - r.west);
  const g = NOYYAL.ramp;
  if (x >= g.west && x <= g.east && z <= g.front && z >= g.back) return g.top * Math.min(1, (g.front - z) / (g.front - g.sill[0]), (z - g.back) / (g.sill[1] - g.back));
  return NOYYAL.steps.find((t) => x >= t.west && x <= t.east && z >= NOYYAL.front && z <= t.front)?.top ?? 0;
}

// The road below the hostel road passes the brick hostel block (5k). The block's parked cars
// stand on its north side, and a May 2026 walk shows leaning trees, two-wheelers and red
// benches along its south side. Positions come from that walk and a March 2026 satellite
// photo. Allow 2 m.
const LOW_ROAD = { a: corner, b: R5A };
export const lowRoadZ = (x) => LOW_ROAD.a.z + (LOW_ROAD.b.z - LOW_ROAD.a.z) * (x - LOW_ROAD.a.x) / (LOW_ROAD.b.x - LOW_ROAD.a.x);
// True on the ground north of the road that the forecourt, the red fence and the dry verge
// take. No seeded plant is drawn there.
export const onSlopeFoot = (x, z) => x > 92 && x < 225 && z < lowRoadZ(x) - 4 && z > (x < 158 ? -129.5 : x < 178 ? -141 : -127);
// The sandy strip under the trees across the road.
export const underSlopeTrees = (x, z) => x > 103 && x < 231 && z > lowRoadZ(x) + 4 && z < lowRoadZ(x) + 8.6;
// Thin leaning trunks just behind the kerb. Their crowns meet over the road. The gap is
// the court path and its sign.
export const SLOPE_TREES = [106, 112.5, 119, 125.5, 132, 147, 154, 160.5, 168, 180, 186, 194, 204, 214, 221, 229]
  .map((x, i) => ({ x, z: lowRoadZ(x) + 6.85 + .2 * Math.sin(i * 2.7), s: 1.2 + .15 * Math.sin(i * 1.9), r: .22, rot: i * 2.3, open: true }));
// Slat benches behind the two-wheelers, facing the road.
export const SLOPE_BENCHES = [109.5, 122.5, 129, 217].map((x) => ({ x, z: lowRoadZ(x) + 7.8 }));
// Swept soil under the grove, and the plot of the house beside it. Seeded trees keep their places.
export const GROVE_SOIL = [129.6, 203];
export const inGroveSoil = (x, z) => x >= 113.2 && x <= 203 && z >= lowRoadZ(x) + 8.9 && z <= (x < GROVE_SOIL[0] ? -86.4 : -92);
// Young trees with thin trunks between the older ones.
export const GROVE_TREES = [[143.4, -94.8], [154.6, -103.6], [158.4, -99.6], [163.6, -102.4], [170.4, -98], [176.8, -102.2], [184.6, -97.2], [191.4, -102.6]]
  .map(([x, z], i) => ({ x, z, s: .62 + .1 * Math.sin(i * 2.3), r: .12, rot: i * 1.7, open: true }));

// The tree-lined two-wheeler parking road on the south bank of the pond. It leaves the college
// road near the top of the slope, runs west above the water and turns north up the west bank.
// The line follows an April 2025 overhead drone view. No ground photo exists, so widths, walls
// and levels are estimates.
export const LAKE_ROAD = {
  line: [[222, -213], [205, -215.5], [182, -222], [165, -224.5], [140, -227], [96, -227.5], [18, -229],
    [12, -229.8], [8, -232], [6.2, -235.5], [5.5, -240], [4.5, -298]],
  // Half widths of the causeway deck and of the sandy track on the west bank.
  half: 3.4, track: 1.8,
  // The deck is level with the college east of the second x and meets the low ground at the first.
  ramp: [22, 62],
};
const lakeLegs = [];
export const LAKE_ROAD_LENGTH = LAKE_ROAD.line.slice(1).reduce((from, [x, z], i) => {
  const [ax, az] = LAKE_ROAD.line[i], length = Math.hypot(x - ax, z - az);
  lakeLegs.push({ from, length, a: { x: ax, z: az }, b: { x, z } });
  return from + length;
}, 0);
function onLakeLine(s) {
  const { from, length, a, b } = lakeLegs.findLast((leg) => leg.from <= s) ?? lakeLegs[0], t = (s - from) / length;
  return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
}
// `s` metres along the route and `w` across it, positive to the land side: south, then west.
export function lakeRoadPoint(s, w = 0) {
  const p = onLakeLine(s), a = onLakeLine(s - 1), b = onLakeLine(s + 1), length = Math.hypot(b.x - a.x, b.z - a.z);
  return { x: p.x + (b.z - a.z) / length * w, z: p.z - (b.x - a.x) / length * w };
}
export function onLakeRoad(x, z, pad = 0) {
  if (x < -pad || x > 226 + pad || z > -209 + pad || z < -302 - pad) return false;
  const reach = (x < LAKE_ROAD.ramp[0] ? LAKE_ROAD.track : LAKE_ROAD.half) + pad;
  return lakeLegs.some(({ a, b }) => segDist(x, z, a, b) < reach);
}

export const JUNCTIONS = [
  {x:44,z:227,dir:0}, {x:44,z:251,dir:0},
  { ...turn, dir:0 }, { ...corner, dir:0 },
  { x: -102, z: 102, dir: 0 },
  { x: 102, z: 102, dir: 0 },
  { x: 44, z: 102, dir: 0 },
  { x: R5A.x, z: R5A.z, dir: Math.atan2(R5B.x - R5A.x, R5B.z - R5A.z) },
  { x: R5B.x, z: R5B.z, dir: Math.atan2(R6B.x - R6A.x, R6B.z - R6A.z) },
  { ...S0, dir: Math.atan2(S1.x - S0.x, S1.z - S0.z) },
  { ...S1, dir: 0 },
  { ...S2, dir: 0 },
];

// Two-wheeler row against the wall, where the July 2024 satellite view shows a dark line of them.
export const BIKES = { a: { x: 289, z: -196.4 }, b: { x: 317, z: -194.3 }, step: .92 };
export const bikeSlots = () => {
  const { a, b, step } = BIKES, length = Math.hypot(b.x - a.x, b.z - a.z), out = [];
  for (let d = .7; d < length - .5; d += step) out.push({ x: a.x + (b.x - a.x) * d / length, z: a.z + (b.z - a.z) * d / length });
  return out;
};

// The bus rows and the car court share one tilted frame: `a` runs along the middle of the sand
// from the college end to the gate end, and `b` across it to the south. Both rows on the March
// 2026 satellite view (map-esri-world-imagery) tilt by 7 to 8 degrees and stand 23 m apart.
export const LOT = { x: 337, z: -211.2, turn: 7.5 * DEG };
const lotX = Math.cos(LOT.turn), lotZ = Math.sin(LOT.turn);
export const lotPoint = (a, b) => ({ x: LOT.x + a * lotX - b * lotZ, z: LOT.z + a * lotZ + b * lotX });
export const lotLocal = (x, z) => ({ a: (x - LOT.x) * lotX + (z - LOT.z) * lotZ, b: (z - LOT.z) * lotX - (x - LOT.x) * lotZ });
// A spot in that frame, with the direction its collision box runs in.
const onLot = (a, b) => ({ ...lotPoint(a, b), a, b, ux: lotX, uz: lotZ });

// SEC report #25 places sand almost to the gate. The satellite view shows the rows ending 50 m
// before that, so the far bays, the setbacks and the split between vehicle types are estimates.
// The sand runs up to the side road, past a wooded corner before the north row, and carries on
// as a strip between that road and the wall.
export const BUS_LOT = { a1: 234, b0: -18, b1: 18, row: 11.4, y: 0.055 };
const WOODED = [[357, -212], [370, -207.5], [379, -211.5]].map(([x, z]) => ({ x, z }));
const lotEnds = [[55, BUS_LOT.b0], [BUS_LOT.a1, BUS_LOT.b0], [BUS_LOT.a1, BUS_LOT.b1], [2, BUS_LOT.b1]].map(([a, b]) => lotPoint(a, b));
// Runs a little under the south road, so no lawn shows between them.
const roadside = southRoadPoint(26, SOUTH_ROAD.w / 2 - 1);
const strip = SIDE_ROAD.sides[1].filter((p) => p.x > 282).map(({ x, z }) => ({ x, z: z - .3 }));
const wallFoot = [{ x: 331, z: -191.5 }, { x: 318, z: -192.8 }, { x: 303, z: -194.4 }, { x: 282, z: -195.4 }];
Object.assign(BUS_LOT, closedLine([...[...strip].reverse(), ...driveEdge(26, SOUTH_MOUTH, .3).map(([x, z]) => ({ x, z })), roadside, ...WOODED, ...lotEnds, ...wallFoot].map(flat)));
// Edges that no paving or wall bounds. Grass and dust eat into them.
BUS_LOT.worn = [[roadside, WOODED[0]], [WOODED[0], WOODED[1]], [WOODED[1], WOODED[2]], [WOODED[2], lotEnds[0]], [lotEnds[2], lotEnds[3]], [lotEnds[3], wallFoot[0]], [wallFoot[3], strip.at(-1)]];
export const inBusLot = (x, z, pad = 0) => depthIn(BUS_LOT, x, z) >= -pad;

export const BUS = { width: 2.52, length: 10.9, height: 2.72, clearance: 0.44, halfTrack: 1.18, halfWheelbase: 3.54 };
export const BUS_BOX = { hu: BUS.width / 2 + 0.29, hv: BUS.length / 2 + 0.18, maxY: BUS.height + BUS.clearance + 0.17 };
export const busBays = [];
// The north row starts about 60 m after the south row, and few bays stand empty, as in the satellite view.
for (const [start, side, empty] of [[58, -1, [13, 22, 26, 27, 34]], [1.4, 1, [4, 24, 37, 38, 47]]]) {
  for (let a = start, i = 0; a < BUS_LOT.a1 - 2; a += 4.3, i++) {
    if (empty.includes(i)) continue;
    // The bay box covers the coach mirrors, which reach 1.54 m from the centre line.
    busBays.push({ ...onLot(a, side * BUS_LOT.row + Math.sin(i * 4) * 0.46), facing: -side, ...BUS_BOX });
  }
}
// Include the projecting mirrors and the small yaw variation in each bay.
export const SEC_CAR_WHEELS = { halfTrack: 0.81, halfWheelbase: 1.34 };
export const SEC_CAR_BOUNDS = { hu: 1.07, hv: 2.2 };
// The December clips show a plastered wall about waist high between the sand
// and the paved court, with raised tree beds on the court side. The wall height
// is estimated from people beside it. It runs the full court depth with no gaps.
export const SEC_COURT = { kind: 'area', a0: BUS_LOT.a1, a1: BUS_LOT.a1 + 24, b0: BUS_LOT.b0, b1: BUS_LOT.b0 + 48 };
Object.assign(SEC_COURT, closedLine([['a0', 'b0'], ['a1', 'b0'], ['a1', 'b1'], ['a0', 'b1']].map(([a, b]) => flat(lotPoint(SEC_COURT[a], SEC_COURT[b])))));
export const divider = {
  ...onLot(SEC_COURT.a0, (SEC_COURT.b0 + SEC_COURT.b1) / 2), height: 0.95,
  hu: 0.16, hv: (SEC_COURT.b1 - SEC_COURT.b0) / 2,
};
export const treeBeds = [];
export const secCars = [];
export const secBikes = [];
for (const offset of [3, 19, 35, 46]) {
  for (const dx of [3, 7, 21]) {
    treeBeds.push({ ...onLot(SEC_COURT.a0 + dx, SEC_COURT.b0 + offset), hu: 1.6, hv: 1.35 });
  }
}
for (const offset of [8, 24, 40]) {
  for (const dx of [2, 5, 8, 15, 18, 21]) {
    const i = secCars.length;
    secCars.push({ ...onLot(SEC_COURT.a0 + dx, SEC_COURT.b0 + offset + 0.3 * Math.sin(i * 2)),
      facing: i % 4 === 2 ? 1 : -1, turn: LOT.turn, ...SEC_CAR_BOUNDS });
  }
}
for (const offset of [16, 32]) {
  for (const start of [2, 16]) for (let i = 0; i < 5; i++) {
    secBikes.push({ ...onLot(SEC_COURT.a0 + start + i * 1.15, SEC_COURT.b0 + offset + 0.16 * Math.sin(i * 4)), hu: 0.5, hv: 1.1 });
  }
}

// Footpath from the connecting road to the seating court. Its course is assumed.
export const COURT_PATH = {a:{x:140,z:-112},b:{x:140,z:-92},w:3};

export const PARKING = { x0: -190, x1: -60, z0: 106, z1: 166, rows: [[108, 113], [120, 125], [127, 132], [139, 144], [146, 151], [158, 163]], islands: [126, 145] };

// Arulmigu Bala Murugan Temple, south-west of the clock roundabout beside the
// main approach. Google Maps places it south-west of the roundabout, and street
// photos from June 2022 and November 2026 show a raised granite terrace, small
// stone shrines and a tall statue on a pedestal. Size and height are estimates.
// Dimensions are in design metres and scaled by size; the steps face east.
export const TEMPLE = { x: 18, z: 252, size: 0.7, half: 13, floor: 1.2, steps: 8, tread: 0.35, stepHalf: 3 };
// SIMATS main gate: one connected shell canopy of pointed vaults over the
// approach, a tall vault over each carriageway and a lower one over the planted
// divider. Undersides are white. Shape from street photos: the college's
// Instagram post of 9 May 2025 and undated FindMyCollege and CollegeBatch
// gallery photos. Heights are scaled from a pedestrian in those photos.
// Position from Google Maps satellite imagery (Airbus/Maxar, 2026): the canopy
// crosses the approach about 55 m south of the clock roundabout, with the temple
// compound to its north-west, before the road meets the highway. The model is
// compressed around here, so allow about 10 m. It lies past the walkable edge.
// lane: carriageway centre from the road axis; divider: half length.
export const ENTRANCE_ARCH = { x: 44, z: 294, lane: 6.8, span: 8, rise: 9.6, midSpan: 4.4, midRise: 6.8, shell: 0.35, depth: 6, divider: 11 };

// Ground height on the temple terrace and its east steps, or 0 elsewhere.
export function templeHeight(x, z) {
  const t = TEMPLE, east = (x - t.x) / t.size, south = (z - t.z) / t.size;
  if (Math.abs(east) <= t.half && Math.abs(south) <= t.half) return t.floor * t.size;
  const out = east - t.half;
  if (out > 0 && out < t.steps * t.tread && Math.abs(south) <= t.stepHalf) {
    return t.floor * t.size * (t.steps - Math.ceil(out / t.tread)) / t.steps;
  }
  return 0;
}

export const PAVED = [
  SEC_COURT,
  {kind:'strip',a:AVENUE_START,b:avenuePoint(AVENUE_LENGTH+25),w:AVENUE_W,surface:'avenue'},
  FORK,
  SIDE_ROAD,
  BUS_APRON,
  FOOTPATH,
  {kind:'strip',a:avenuePoint(AVENUE_LENGTH+16,-68),b:avenuePoint(AVENUE_LENGTH+16,88),w:9},
  {kind:'block',u0:-20,u1:CROSS_DRIVE.u0,v0:-54,v1:-47.9},
  {kind:'block',u0:-26,u1:-19.5,v0:-66,v1:-47.9},
  {kind:'block',...CROSS_DRIVE},
  { kind: 'rect', x0: 126, x1: 161.5, z0: -94, z1: -74 },
  { kind: 'rect', x0: 137, x1: 141, z0: -74, z1: 98.5 },
  { kind: 'annulus', x: 0, z: 0, r0: 70.5, r1: RING.apronOut, mid: 0, half: RING.half + 0.06 },
  { kind: 'rect', x0: -9.5, x1: 9.5, z0: 75, z1: 90, tint: 'red' },
  { kind: 'rect', x0: -22, x1: 22, z0: 89, z1: 96, tint: 'red' },
  { kind: 'rect', x0: -6, x1: 6, z0: 126, z1: 182 },
  { kind:'rect',x0:-25,x1:-16,z0:81,z1:103,tint:'red' },
  { kind:'rect',x0:16,x1:25,z0:81,z1:103,tint:'red' },
  { kind:'annulus',x:0,z:0,r0:15,r1:18,mid:0,half:Math.PI/2 },
  { kind:'disc',x:0,z:0,r:10.1 },
  { kind:'annulus',x:0,z:0,r0:10,r1:21,mid:Math.PI,half:Math.PI/2 },
  { kind:'rect',x0:-3,x1:3,z0:13,z1:33 },
  { kind: 'rect', x0: -3, x1: 3, z0: -98.5, z1: -14 },
  { kind: 'rect', x0:-16,x1:16,z0:-2.4,z1:2.4 },
  { kind: 'rect', x0:-2.5,x1:2.5,z0:-15,z1:15 },
  { kind: 'block', u0: -74, u1: 21, v0: -48.2, v1: 48.2 },
  // Trees and bare soil fill the corner past the last wing on the south side.
  { kind: 'block', u0: 21, u1: 45, v0: -48.2, v1: 29 },
  { kind: 'strip', ...COURT_PATH },
  { kind: 'disc', x: GALLERY.x, z: GALLERY.z, r: GALLERY.r, tint: 'red' },
  // Path from the temple steps to the approach road.
  { kind: 'strip', a: { x: TEMPLE.x + (TEMPLE.half + TEMPLE.steps * TEMPLE.tread) * TEMPLE.size, z: TEMPLE.z }, b: { x: 40, z: TEMPLE.z }, w: 2.2 },
];

// The front road from the lattice to the clock, from December 2026 night photos taken under
// the west canopy. The satellite view shows the real road slanting by about 9 degrees. The
// model keeps its straight line, so every distance here is an estimate. Where the crossing
// lies along the walk is unknown.
export const FRONT_ROAD = ROADS.find((r) => r.kind === 'line' && r.a.x === 44 && r.a.z === 102);
export const FRONT_WALK = {
  west: 30, east: 38.5, lift: .18, from: 108, to: 222, crossing: [163, 169],
  road: { from: 106, to: 226 },
  // Openings for the medical college door and for the library door of the tower.
  arcade: { west: 52.2, east: 55.3, door: [209, 215], library: [118, 130] },
};
// Trees grow through the floor and roof, mostly along the west row. Royal palms stand in the
// east hedge. Spacing and every position are estimates.
export const FRONT_TREES = [[31.7, 113], [31.5, 122], [31.8, 131.5], [36.9, 135], [31.6, 141], [31.7, 151], [31.5, 158], [36.8, 173], [31.7, 176], [31.5, 186], [31.8, 195], [36.9, 199], [31.6, 204], [31.7, 214]]
  .map(([x, z], i) => ({ x, z, r: .22, rot: i * 2.4 }));
export const FRONT_PALMS = [112, 116, 131, 140, 149, 158, 174, 183, 196, 205, 219]
  .map((z, i) => ({ x: 49.4, z, r: .3, s: 1.02 + .08 * Math.sin(i * 2.1), sy: 1.05 + .1 * Math.sin(i * 1.3), rot: i * 1.9, peacock: z === 140 || z === 196 }));
export const FRONT_HEDGE = Array.from({ length: 135 }, (_, i) => ({ x: 48.95, z: 108.4 + i * .84, s: .8 + .06 * Math.sin(i * 1.7), rot: i * 2.4 }))
  .filter(({ z }) => [FRONT_WALK.arcade.library, FRONT_WALK.arcade.door].every(([a, b]) => z < a - .3 || z > b + .3));
export const frontWalkSpans = () => [[FRONT_WALK.from, FRONT_WALK.crossing[0]], [FRONT_WALK.crossing[1], FRONT_WALK.to]];
export function frontWalkHeight(x, z) {
  const { west, east, lift } = FRONT_WALK;
  return x >= west && x <= east && frontWalkSpans().some(([a, b]) => z >= a && z <= b) ? lift : 0;
}
// Everything between the west walk and the east arcade, cleared of seeded planting.
export const onFrontStrip = (x, z, pad = 0) => x > 29.5 - pad && x < 56 + pad && z > 106.5 - pad && z < 223 + pad;

// Surrounding blocks, traced by eye on Esri Wayback imagery captured 4 March
// 2026 (local-references/hostels/map.jpg and zoom-19 tiles of the same
// capture). Roofs lean in that image, so allow about 8 m. Storeys come from
// photos where one exists, otherwise they are guesses. No block is named.
// Each id matches a numbered area in the plan comparison. A `gone` block is no longer drawn
// and stops nobody. It only keeps the seeded planting as it was.
const rect = (id, x0, x1, z0, z1, h, style, extra) => ({ id, x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, h, rot: 0, style, ...extra });
const turned = (id, x, z, w, d, h, rot, style, extra) => ({ id, x, z, w, d, h, rot, style, ...extra });

// SCAD: two terraced rows whose bays step out in a saw-tooth to the south,
// after the 2022 drone photo 039. Rear rows stand about five storeys, the
// stepped bays about four.
function scadRow(id, a, b, bays) {
  const len = Math.hypot(b.x - a.x, b.z - a.z);
  const ux = (b.x - a.x) / len, uz = (b.z - a.z) / len;
  const rot = Math.atan2(-uz, ux);
  const row = [turned(id, (a.x + b.x) / 2, (a.z + b.z) / 2, len, 10, 19, rot, 'scad', { own: true })];
  for (let i = 0; i < bays; i++) {
    const t = ((i + 0.5) / bays) * len;
    row.push(turned(`${id}.${i + 1}`, a.x + ux * t - uz * 12, a.z + uz * t + ux * 12, 11.5, 11.5, 14.5 - (i % 2) * 3.4, rot + Math.PI / 4, 'scad', { own: true }));
  }
  return row;
}

// The plan labels two hostel sites. The western one shows as diamond-shaped
// clusters on the imagery. Only the eastern diamond falls near the walk area.
function diamond(id, cx, cz, half, h) {
  const side = half * Math.SQRT2;
  return [[1, -1], [-1, -1], [-1, 1], [1, 1]].map(([sx, sz], i) =>
    turned(`${id}.${i + 1}`, cx + (sx * half) / 2, cz + (sz * half) / 2, side + 8, 11, h, (sx * sz * Math.PI) / 4, 'white', { hostel: true }));
}

// Two-storey houses in the plotted layout east of campus. The imagery shows
// streets and plots, so houses fill each zone on a plot grid with gaps. Plot
// positions are approximate; the layout, not each house, is the evidence.
function village(id, zones, seed) {
  const r = rng(seed);
  const out = [];
  for (const [x0, x1, z0, z1, keep] of zones) {
    for (let x = x0 + 7; x < x1 - 5; x += 14) {
      for (let z = z0 + 7; z < z1 - 5; z += 16) {
        if (r() > keep) continue;
        const w = 9 + r() * 3, d = 10 + r() * 3;
        const hx = x + (r() - 0.5) * 2, hz = z + (r() - 0.5) * 2;
        const near = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2], [0, 0]];
        if (near.some(([a, b]) => onRoad(hx + a, hz + b, 2) || onPaved(hx + a, hz + b, 2))) continue;
        out.push(rect(`${id}.${out.length + 1}`, hx - w / 2, hx + w / 2, hz - d / 2, hz + d / 2, r() < 0.4 ? 9.6 : 6.6, 'house', { tone: Math.floor(r() * 3) }));
      }
    }
  }
  return out;
}

export const CONTEXT = [
  // 1. Solar-roofed blocks west of the lattice: two parallel bars joined by
  // red-roofed wings. Their east ends stop short of the model's ring road,
  // which runs outside the real one (see area 14).
  rect('1a', -159, -110, -74, -53, 13, 'cream', { solar: true }),
  rect('1b', -167, -108, -47, -31, 13, 'cream', { solar: true }),
  rect('1c', -165, -108, -21, -6, 13, 'cream', { solar: true }),
  rect('1d', -174, -166, -46, -5, 13, 'cream', { roof: 'red' }),
  rect('1e', -153, -141, -31, -21, 13, 'cream', { roof: 'red' }),
  rect('1f', -124, -112, -31, -21, 13, 'cream', { roof: 'red' }),
  // 2. Hostel site G-west, eastern diamond. G+8 floors per the 2020 report.
  ...diamond('2', -222, -36, 30, 30),
  // 3. Blocks north-west of the ring. 3a was under construction with a crane.
  rect('3a', -229, -205, -190, -142, 22, 'concrete'),
  rect('3b', -205, -167, -190, -176, 22, 'concrete'),
  rect('3c', -205, -167, -157, -142, 22, 'concrete'),
  rect('3d', -235, -192, -132, -103, 16, 'white'),
  rect('3e', -236, -184, -98, -82, 8, 'grey'),
  rect('3f', -54, -14, -127, -108, 12, 'white'),
  rect('3g', -100, -86, -93, -82, 6, 'cream', { roof: 'red' }),
  // 4. SCAD, the architecture school, two stepped rows.
  ...scadRow('4n', { x: -142, z: -224 }, { x: 0, z: -203 }, 12),
  ...scadRow('4s', { x: -150, z: -184 }, { x: -4, z: -163 }, 12),
  // 5. U1, the large unsigned block south of the pond. Cream north wing with
  // mustard bays toward the pond, white spine with taller stair towers, grey
  // service block west, pink east end (photos from October 2023).
  rect('5a', 18, 96, -217, -197, 26, 'cream'),
  ...[26, 44, 62, 80].map((x, i) => rect(`5a.${i + 1}`, x - 2.5, x + 2.5, -218.4, -216.6, 26, 'mustard')),
  // Drawn in south-hostel.js, with its stair tower 5m.
  rect('5b', 13, 88, -189, -169, 33, 'white', { own: true }),
  rect('5c', 96, 124, -210, -149, 30, 'white'),
  rect('5d', 124, 163, -206, -190, 26, 'white'),
  rect('5e', 124, 146, -190, -163, 22, 'white'),
  rect('5f', 136, 160, -163, -144, 18, 'white'),
  rect('5g', 163, 221, -201, -188, 24, 'cream'),
  rect('5h', 189, 221, -188, -172, 20, 'grey'),
  rect('5i', 161, 221, -170, -147, 24, 'concrete', { own: true }),
  rect('5j', 221, 239, -192, -166, 26, 'pink'),
  rect('5k', 92, 158, -149, -129, 13.6, 'grey', { own: true }),
  // 6. Light-blue roofed hall on the north-east bank of the pond.
  turned('6', 144, -304, 66, 20, 9, -0.585, 'blueshed'),
  // 7. Long grey sheds and the bus yard west of the pond.
  ...[[-54, -43, -301, -270], [-41, -30, -297, -249], [-28, -16, -294, -254], [-14, -2, -294, -254], [-37, -27, -329, -308], [-25, -15, -329, -308], [-12, 0, -342, -312], [2, 13, -342, -314]]
    .map(([x0, x1, z0, z1], i) => turned(`7.${i + 1}`, (x0 + x1) / 2, (z0 + z1) / 2, z1 - z0, x1 - x0, 6, Math.PI / 2, 'shed')),
  // 8. Factory and outbuildings north-east of the college, mostly beyond the walk edge.
  turned('8a', 305, -398, 110, 70, 15, -0.39, 'shed'),
  rect('8b', 197, 218, -404, -384, 9, 'white'),
  rect('8c', 233, 247, -381, -368, 8, 'white'),
  rect('8d', 247, 272, -372, -365, 8, 'white'),
  rect('8e', 285, 305, -353, -339, 8, 'white'),
  rect('8f', 355, 405, -355, -332, 8, 'grey'),
  rect('8g', 411, 433, -380, -363, 8, 'grey'),
  rect('8h', 331, 357, -326, -312, 12, 'white'),
  turned('8i', 398, -301, 84, 30, 20, -0.08, 'white'),
  // 9. Hostel site G-north, two courtyard units, beyond the walk edge.
  ...[[-17, 82], [88, 240]].flatMap(([x0, x1], k) => [
    rect(`9.${k * 4 + 1}`, x0, x1, -432, -417, 30, 'white', { hostel: true }),
    rect(`9.${k * 4 + 2}`, x0, x1, -496, -482, 30, 'white', { hostel: true }),
    rect(`9.${k * 4 + 3}`, x0, x0 + 14, -482, -432, 30, 'white', { hostel: true }),
    rect(`9.${k * 4 + 4}`, x1 - 14, x1, -482, -432, 30, 'white', { hostel: true }),
  ]),
  // 10. Buildings beside the walled road east of campus.
  rect('10a', 209, 227, -100, -84, 7, 'white'),
  rect('10b', 206, 246, 49, 90, 14, 'concrete'),
  // 11. Plotted houses east of campus. The old blocks here had no basis.
  ...village('11', [[268, 400, 42, 92, 0.8], [268, 415, -40, 32, 0.7], [345, 420, -100, -48, 0.6]], 91),
  ...[[359, 369, -128, -118], [412, 420, -132, -123], [276, 298, -113, -101]]
    .map(([x0, x1, z0, z1], i) => rect(`11n.${i + 1}`, x0, x1, z0, z1, 6.6, 'house', { tone: i % 3 })),
  // 12. Industrial sheds south of the east-west road.
  rect('12a', 155, 181, 108, 136, 14, 'white'),
  rect('12b', 198, 233, 108, 135, 10, 'blueshed'),
  rect('12c', 198, 241, 138, 169, 9, 'shed'),
  rect('12d', 262, 305, 108, 140, 10, 'shed'),
  turned('12e', 325.5, 141, 66, 37, 12, Math.PI / 2, 'shed'),
  rect('12f', 348, 391, 110, 145, 10, 'shed'),
  rect('12g', 348, 391, 147, 179, 10, 'shed'),
  rect('12h', 153, 236, 174, 215, 12, 'shed'),
  rect('12i', 251, 292, 186, 215, 9, 'cream', { roof: 'red' }),
  rect('12j', 303, 369, 191, 215, 9, 'shed'),
  // 13. South and south-west, beyond the walk edge.
  rect('13a', -85, 38, 202, 220, 25, 'cream', { gone: true }),
  rect('13b', -170, -125, 190, 212, 34, 'white', { gone: true }),
  rect('13c', -96, -60, 188, 206, 34, 'white', { gone: true }),
  // The planting still sees 13d, 13e and 13h. nursing-side.js draws what stands there.
  rect('13d', -234, -198, 150, 186, 8, 'blueshed', { gone: true }),
  // S-shaped white block south of G-west, its eastern curve only.
  rect('13e', -262, -228, 22, 66, 24, 'white', { gone: true }),
  rect('13h', -260, -222, 78, 95, 12, 'white', { gone: true }),
  // Replaced by MEDICAL, which medical-college.js draws.
  rect('13f', 72, 135, 160, 176, 16, 'cream', { solar: true, gone: true }),
  rect('13g', 108, 135, 176, 200, 16, 'cream', { solar: true, gone: true }),
  // Grey plastered block against the south end of the pink hostel, in the February
  // 2023 video. It comes out to the hostel road. Its height is a guess. Seeded
  // planting ignores a `late` block and hides what overlaps it, so nothing else moves.
  rect('5l', 221, 237.6, -165.4, -147, 24, 'concrete', { late: true }),
  rect('5m', 36, 49, -169, -157, 37, 'white', { own: true, late: true }),
];

// Saveetha Medical College, traced on the March 2026 satellite view at 6.88 pixels a metre.
// Its walls show on the east, so each roof point is moved 7.8 m east and 2.7 m north to
// stand on the ground. The lean is estimated from those walls. Allow 4 m.
const med = (px, py) => [35.4 + px / 6.88, 136.3 + py / 6.88];
const medLine = (pts) => pts.map(([px, py]) => med(px, py));
const CORE = med(405, 497);
// The curved west front faces the front road. Its angle runs from west, south positive.
const frontArc = (r, n = 10) => Array.from({ length: n + 1 }, (_, i) => {
  const t = (i / n - .5) * 1.32;
  return [CORE[0] - r * Math.cos(t), CORE[1] + r * Math.sin(t)];
});

export const MEDICAL = {
  core: { x: CORE[0], z: CORE[1], r: 12.8, well: 9, h: 23.4 },
  front: { r: 18.5, arc: frontArc, outline: [...frontArc(18.5), ...frontArc(11).reverse()] },
  wings: [
    medLine([[287, 138], [388, 131], [394, 165], [470, 158], [532, 177], [582, 207], [612, 175], [728, 238], [540, 412], [468, 455], [352, 462], [335, 362]]),
    medLine([[350, 535], [455, 540], [520, 600], [718, 780], [590, 860], [560, 842], [470, 856], [400, 842], [345, 868], [238, 832], [335, 590]]),
  ],
  // The open triangle inside each fan.
  wells: [medLine([[406, 232], [470, 236], [528, 268], [428, 346]]), medLine([[412, 655], [497, 748], [440, 762], [372, 758]])],
  // The hall under the pale blue roof, then the low block at its foot.
  hall: medLine([[468, 455], [612, 388], [632, 440], [642, 500], [632, 575], [600, 636], [478, 556]]),
  annex: medLine([[642, 466], [742, 472], [735, 562], [640, 570]]),
  // The lit entrance stands out from the middle of the west front.
  door: { x: CORE[0] - 19.6, z0: CORE[1] - 5.5, z1: CORE[1] + 5.5 },
  // The flat porch over the drop-off and its four round columns, after two daytime photos.
  // Its clear height and depth are estimates.
  porch: { x0: 64.6, x1: 76.6, z0: 198.4, z1: 218.6, under: 7, columns: [[65.4, 200], [65.4, 217.2], [73.9, 200], [73.9, 217.2]], r: .6 },
  // Hedged lawns in front of the porch, either side of the way in. Their corners are rounded
  // into one curve, as the porch photo shows round the drop-off. The outlines are estimates.
  lawns: [
    [[57, 188.6], [63.6, 188.6], [64.8, 197], [64.2, 202.5], [61.6, 207.6], [57, 207.6]],
    [[57, 216.2], [61.6, 216.2], [64.2, 221], [64.8, 226], [63.6, 231.4], [57, 231.4]],
  ],
  // Paving from the front walk's arcade to the doors.
  court: [[55.7, 188], [73, 188], [81, 196], [76, 202], [76, 215], [81, 222], [73, 232], [55.7, 232]],
};

export function inOutline(x, z, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[j];
    if ((az > z) !== (bz > z) && x < ax + (z - az) / (bz - az) * (bx - ax)) inside = !inside;
  }
  return inside;
}

export const inMedical = (x, z) => Math.hypot(x - MEDICAL.core.x, z - MEDICAL.core.z) < MEDICAL.core.r ||
  [...MEDICAL.wings, MEDICAL.front.outline, MEDICAL.hall, MEDICAL.annex].some((pts) => inOutline(x, z, pts));

// Saveetha Hospital, traced from a straight-down drone view and placed with the March 2026
// satellite view, which leans roofs about 5 m west. Allow about 6 m. A fan of wings around a
// central slab, round ends, and a solar deck to the south. Floor counts are estimates from
// drone views. The south front follows daylight photos, a distant drone view and December 2026
// night photos: a grey ground floor and four floors, with rear blocks about one floor higher. The
// depth of the front is the least certain part. `pts` run so that the inside is left of each edge.
const mass = (name, floors, ...pts) => ({ name, floors, pts });
const turret = (name, floors, x, z, r) => ({ name, floors, x, z, r });
export const HOSPITAL = {
  grounds: { minX: -206, maxX: 14, minZ: 168, maxZ: 332 },
  floor: 3.4,
  masses: [
    mass('centre', 6, [-113, 225], [-105.5, 183.5], [-60.5, 190], [-66, 232.5]),
    mass('lights', 5, [-107.5, 236], [-106, 226], [-70, 231.5], [-71.5, 241.5]),
    mass('w1a', 6, [-134.5, 192], [-119, 189.5], [-111, 217], [-129.5, 220.5]),
    mass('w1b', 6, [-129.5, 220.5], [-111, 217], [-112.5, 228.5], [-124, 231.5]),
    mass('w2a', 6, [-163, 200], [-144.5, 195], [-135, 221], [-150.5, 225.5]),
    mass('w2b', 6, [-150.5, 225.5], [-135, 221], [-124, 231.5], [-139, 236.5]),
    mass('w3a', 6, [-183, 220], [-169.5, 213], [-151.5, 229], [-166, 239]),
    mass('w3b', 6, [-166, 239], [-151.5, 229], [-139, 236.5], [-152, 246]),
    mass('w4a', 6, [-197.5, 235], [-184.5, 228.5], [-165, 241], [-179, 259.5]),
    mass('w4b', 6, [-179, 259.5], [-165, 241], [-154, 249], [-171.5, 268.5]),
    mass('round', 5, [-200, 225], [-197, 203.5], [-183.5, 202.5], [-179, 215.5]),
    mass('e1a', 6, [-63.5, 224], [-55, 200], [-37, 207.5], [-49, 229.5]),
    mass('e1b', 6, [-64.5, 234.5], [-63.5, 224], [-49, 229.5], [-51.5, 237.5]),
    mass('e2a', 6, [-46, 235.5], [-29, 212.5], [-13, 217.5], [-33, 248.5]),
    mass('e2b', 6, [-51.5, 237], [-46, 235.5], [-33, 248.5], [-41.5, 254.5]),
    mass('e3', 6, [-34.5, 249.5], [-12.5, 230], [0, 236.5], [-23, 260]),
    mass('e4', 6, [-31.5, 268.5], [-24.5, 259.5], [-0.5, 240.5], [7, 246.5], [2.5, 276], [-14, 289], [-24.5, 287]),
    // The solar deck and the front wings.
    mass('s1', 5, [-115, 272], [-107.5, 235.5], [-71, 241], [-75, 278]),
    mass('s2', 5, [-163, 268], [-139, 237.5], [-107.5, 235.5], [-115, 275], [-133, 286.5], [-162, 282]),
    mass('s3', 5, [-75, 278], [-71, 241], [-44.5, 253.5], [-23.5, 288.5], [-34.5, 303], [-60.5, 299]),
    mass('s4', 5, [-169.5, 259.5], [-152, 246], [-139, 237.5], [-163, 268]),
    mass('s5', 5, [-162, 282], [-133, 286.5], [-140.5, 296], [-157, 292.5]),
    mass('s6', 5, [-60.5, 299], [-34.5, 303], [-42.5, 310.5], [-57.5, 309]),
  ],
  turrets: [
    turret('nw', 6, -101, 185.5, 5), turret('ne', 6, -62.5, 191, 5), turret('sw', 6, -108, 226.5, 4.5), turret('se', 6, -67.5, 232, 4.5),
    turret('t1', 6, -120, 187.5, 6), turret('t2', 6, -158.5, 199.5, 5), turret('t3', 6, -172, 210.5, 5), turret('t4', 5, -176, 265.5, 5),
    turret('t5', 5, -185.5, 208, 6.5), turret('u1', 6, -49.5, 200, 6), turret('u2', 6, -17, 221, 6), turret('u3', 6, -5.5, 235, 5.5),
    turret('u4', 5, -17.5, 286.5, 6),
    // The two towers beside the sign, and the round ends of the front wings.
    turret('f1', 5, -112.5, 279, 4.5), turret('f2', 5, -79.5, 283, 4.5), turret('g1', 5, -140.5, 294.5, 5.5), turret('g2', 5, -56, 307.5, 5.5),
  ],
  // The overhang that carries the sign, over the porch. `back` is the glazed hall wall and
  // `front` the face that bulges out between the two towers, each from west to east.
  bay: { back: [[-108, 272.9], [-83, 276.8]], front: [[-107.5, 284], [-96, 287], [-84, 287]], soffit: 5.8, top: 16.5 },
  // Red-brown brick paving under the sign, from the daylight photo.
  porch: [[-108, 272.9], [-83, 276.8], [-84, 287], [-90, 288.8], [-103, 288.6], [-107.5, 284]],
  // The dark stepped fountain in the middle of the lawn. An estimate from an older photo;
  // the March 2026 satellite view still shows a pale spot there.
  fountain: { x: -97, z: 307, r: 3.6 },
  awning: [[-43, 195.5], [-16.5, 214], [-19, 217.5], [-44.5, 200]],
  // The drive round the north side, and the drive round the palm lawn in front.
  drive: [[-161, 184], [-102, 177], [-65, 173], [-35, 186], [-10, 203], [6, 219]],
  lawn: { x: -97, z: 307, rx: 14, rz: 11, drive: 7 },
  // The model road from the north stops where it meets the north drive.
  roadEnd: 177,
};
export function hospitalRoad(road) {
  return road.kind === 'line' && road.a.x === -102 && road.b.z === 265 ? { ...road, b: { x: -102, z: HOSPITAL.roadEnd } } : road;
}
const HOSPITAL_SHAPES = [...HOSPITAL.masses.map((m) => m.pts), HOSPITAL.awning].map(closedLine);
// The hospital and the ground laid round it.
export function inHospital(x, z, pad = 0) {
  const { minX, maxX, minZ, maxZ } = HOSPITAL.grounds;
  if (x > maxX + pad || x < minX - pad || z < minZ - pad || z > maxZ + pad) return false;
  const l = HOSPITAL.lawn;
  if (Math.hypot((x - l.x) / (l.rx + l.drive + pad), (z - l.z) / (l.rz + l.drive + pad)) < 1) return true;
  // The open forecourt between the front wings, so that the porch and sign show.
  if (x > -130 - pad && x < -66 + pad && z > 270 - pad && z < 307 + pad) return true;
  if (HOSPITAL.turrets.some((t) => Math.hypot(x - t.x, z - t.z) < t.r + .6 + pad)) return true;
  if (HOSPITAL.drive.slice(1).some(([bx, bz], i) => segDist(x, z, { x: HOSPITAL.drive[i][0], z: HOSPITAL.drive[i][1] }, { x: bx, z: bz }) < 3.5 + pad)) return true;
  return HOSPITAL_SHAPES.some((shape) => depthIn(shape, x, z) > -pad);
}

// Palms stand close on the front lawn, clear of the fountain (the day and night photos). The
// spots and heights are estimates.
export const HOSPITAL_PALMS = Array.from({ length: 22 }, (_, i) => {
  const { x, z, rx, rz } = HOSPITAL.lawn, a = i * 2.39996, out = .34 + Math.sqrt((i + .5) / 22) * .52;
  return { x: x + Math.cos(a) * out * rx, z: z + Math.sin(a) * out * rz, s: .62 + .14 * Math.sin(i * 7.3), rot: i * 1.7 };
});

// Clipped bushes just inside the lawn fence.
export const HOSPITAL_SHRUBS = Array.from({ length: 48 }, (_, i) => {
  const { x, z, rx, rz } = HOSPITAL.lawn, a = i / 48 * Math.PI * 2;
  return { x: x + Math.cos(a) * (rx - 2), z: z + Math.sin(a) * (rz - 2), s: .75 + .2 * Math.sin(i * 5.1), rot: i * 2.4, clipped: true };
});

export function contextObb(b) {
  return { x: b.x, z: b.z, hu: b.w / 2, hv: b.d / 2, ux: Math.cos(b.rot), uz: -Math.sin(b.rot) };
}

// The two rows of the architecture school in their own frames, `s` along a row and `t`
// across it towards the front. `reach` is half the diagonal of a turned bay.
export const SCAD_ROWS = ['4n', '4s'].map((id) => {
  const spine = CONTEXT.find((b) => b.id === id), bay = CONTEXT.find((b) => b.id === `${id}.1`), { ux, uz } = contextObb(spine);
  return { spine, half: spine.w / 2, step: spine.w / 12, reach: bay.w / Math.SQRT2, place: (s, t) => [spine.x + ux * s - uz * t, spine.z + uz * s + ux * t] };
});
// Pavers fill the street between the rows and the strip in front of the south row. The far
// edges are estimates from the 2022 drone photo.
export const SCAD_PAVING = SCAD_ROWS.map(({ half, place }, i) => {
  const far = [35.5, 24.5][i];
  return closedLine([[-half - 3, 4], [half + 9, 4], [half + 9, far], [-half - 3, far]].map((p) => place(...p)));
});
export const onScadPaving = (x, z, pad = 0) => SCAD_PAVING.some((line) => depthIn(line, x, z) > -pad);

// Keep the original sampling area so the hospital extension does not move seeded trees.
export const PLANTING_BOUND = { minX: -240, maxX: 645, minZ: -405, maxZ: 264 };
export const BOUND = { ...PLANTING_BOUND, maxZ: HOSPITAL.grounds.maxZ };
// Only the hospital grounds extend south of the old walking limit.
export const SOUTH_LIMITS = [
  { minX: BOUND.minX, maxX: HOSPITAL.grounds.minX, minZ: PLANTING_BOUND.maxZ, maxZ: BOUND.maxZ },
  { minX: HOSPITAL.grounds.maxX, maxX: BOUND.maxX, minZ: PLANTING_BOUND.maxZ, maxZ: BOUND.maxZ },
];

export const SPAWN = {
  classroom:{...blockToWorld(41.85,2.63),eye:1.65+LOBBY.floor,look:{...blockToWorld(36,6.8),y:1.73}},
  lab:{...blockToWorld(39.3,-2.5),eye:1.65+LOBBY.floor,look:{...blockToWorld(38.5,-6),y:1.68}},
  upperGallery:{...blockToWorld(-43.3,-11.95),eye:1.65+GALLERY_FLOOR,look:{...blockToWorld(-40.3,-4),y:5.15}},
  lobby: { ...blockToWorld(59.35,.15), eye:1.65+LOBBY.floor, look:{...blockToWorld(52.55,0),y:2.75} },
  greyCourt: { ...blockToWorld(4.2,27.6), look:{...blockToWorld(-11,20),y:7} },
  rearCourt: { ...blockToWorld(-30.5,-10), look:{...blockToWorld(-41.3,9),y:6} },
  orangeCourt: { ...blockToWorld(21.6,10), look:{...blockToWorld(31,-9),y:7} },
  ...FOOD_SPAWNS,
  clock: {x:44,z:256,look:{x:44,y:1,z:239}},
  theatre: {x:0,z:4,look:{x:0,y:1.5,z:-15}},
  yard: {x:97,z:-82,look:{x:82,y:2,z:-96}},
  ahs: { x: 85, z: 86, look: { x: 88, y: 19, z: 131 } },
  gallery: { x: 45, z: -112, look: { x: 58, y: 1, z: -100 } },
  grounds: { x: 156, z: -84, look: { x: 129, y: 2.7, z: -84 } },
  court: { x: 0, z: -21, look: { x: 0, y: 7, z: 36 } },
  secGate: { ...avenuePoint(AVENUE_LENGTH+11,.8), look: { ...avenuePoint(AVENUE_LENGTH,-1.7), y:1.8 } },
  canteenPath: (() => {
    // Same viewpoint as the 2025 walk film: garden seats on the left, road on the right.
    const from = walkPoint(94.6, 1.4), to = walkPoint(78, .8);
    return { ...blockToWorld(from.u, from.v), look: { ...blockToWorld(to.u, to.v), y: 1.3 } };
  })(),
  drive: { ...avenuePoint(65), look: { ...blockToWorld(44,0), y: 8 } },
  wing: { ...blockToWorld(26, 62), look: { ...blockToWorld(0, 46), y: 11 } },
  ring: { x: 0, z: 100, look: { x: 0, y: 19, z: 0 } },
  // Start where the drive runs in under the porch roof, with the doors in view between
  // two columns.
  entrance: { ...blockToWorld(69.8, -16.2), look: { ...blockToWorld(61, 1), y: 1.9 } },
  // On the road, looking over the planted island.
  block: (() => {
    const p = blockToWorld(85, 1.3);
    const c = blockToWorld(BLOCK.drum.u, 1.3);
    return { x: p.x, z: p.z, look: { x: c.x, y: 7, z: c.z } };
  })(),
};

function segDist(x, z, a, b) {
  const vx = b.x - a.x;
  const vz = b.z - a.z;
  const t = Math.max(0, Math.min(1, ((x - a.x) * vx + (z - a.z) * vz) / (vx * vx + vz * vz)));
  return Math.hypot(x - a.x - vx * t, z - a.z - vz * t);
}

function arcDist(x, z, r) {
  const dx = x - r.x;
  const dz = z - r.z;
  const rel = wrapAngle(Math.atan2(dx, dz) - r.mid);
  if (Math.abs(rel) <= r.half) return Math.abs(Math.hypot(dx, dz) - r.R);
  const e = r.mid + Math.sign(rel) * r.half;
  return Math.hypot(dx - Math.sin(e) * r.R, dz - Math.cos(e) * r.R);
}

export function roadDistance(x, z, road) {
  return road.kind === 'arc' ? arcDist(x, z, road) : segDist(x, z, road.a, road.b);
}

export function onRoad(x, z, pad = 0, skip = null) {
  for (const road of ROADS) {
    if (road === skip) continue;
    if (roadDistance(x, z, road) < ROAD_W / 2 + pad) return true;
  }
  return false;
}

// Where the concrete beside the walk stops, in metres outward: at the road, or at the
// planted bed on the forecourt side of the last straight.
export function roadsideRoadEdge(s) {
  const stops = (w) => {
    const p = walkPoint(s, w), c = blockToWorld(p.u, p.v);
    return p.v > FORECOURT_EDGE || onRoad(c.x, c.z, -.35);
  };
  let w = WALK_BANDS.kerb[1], step = .5;
  while (w < 35 && !stops(w)) w += step;
  // Close in on the edge so the concrete ends in a clean line.
  while (step > .002) {
    step /= 2;
    w += stops(w) ? -step : step;
  }
  return Math.max(w, WALK_BANDS.kerb[1]);
}

let roadsideEdges;
export function onRoadsideApproach(x, z) {
  const p = worldToBlock(x, z), { s, w } = walkLocal(p.u, p.v);
  if (s < 0 || s > WALK.end || w < WALK_BANDS.kerb[1] - .02) return false;
  if (!roadsideEdges) {
    const count = Math.ceil(WALK.end / .5);
    roadsideEdges = Array.from({ length: count + 1 }, (_, i) => roadsideRoadEdge(WALK.end * i / count));
  }
  const at = s / WALK.end * (roadsideEdges.length - 1), i = Math.floor(at), t = at - i;
  const edge = roadsideEdges[i] * (1 - t) + roadsideEdges[Math.min(i + 1, roadsideEdges.length - 1)] * t;
  return w <= edge;
}

function inObb(x, z, o, pad) {
  const dx = x - o.x;
  const dz = z - o.z;
  const u = dx * o.ux + dz * o.uz;
  const v = -dx * o.uz + dz * o.ux;
  return Math.abs(u) < o.hu + pad && Math.abs(v) < o.hv + pad;
}

function inSector(x, z, s, pad) {
  const dx = x - s.x;
  const dz = z - s.z;
  const d = Math.hypot(dx, dz);
  if (d < s.r0 - pad || d > s.r1 + pad) return false;
  const rel = Math.abs(wrapAngle(Math.atan2(dx, dz) - s.mid));
  return rel <= s.half + pad / Math.max(d, 1);
}

// The head in front of the last wing: inside the tips and behind the glass arc.
export function inHead(x, z, pad = 0) {
  const { u, v } = worldToBlock(x, z), f = BLOCK.face;
  return u > BLOCK.head.root[0] - pad && Math.abs(v) < BLOCK.head.tip[1] + pad &&
    Math.hypot(u - f.u, v - f.v) < f.colR + 1.2 + pad;
}

export function onBuilding(x, z, pad = 0, seeding = false) {
  if (inSector(x, z, { x: 0, z: 0, r0: RING.rIn, r1: RING.roofOut, mid: 0, half: RING.half }, pad)) return true;
  for (const th of RING.wings) {
    if (inObb(x, z, ringWingObb(th, RING.wingSteps[0][0], RING.wingSteps[2][1]), pad)) return true;
  }
  const p = RING.porch;
  if (x > p.x0 - pad && x < p.x1 + pad && z > p.z0 - pad && z < p.z1 + pad) return true;
  for (const w of BLOCK.wings) if (inObb(x, z, blockObb(w.u0, w.u1, w.v0, w.v1), pad)) return true;
  if (inHead(x, z, pad)) return true;
  for (const b of CONTEXT) if (!(seeding ? b.late : b.gone) && inObb(x, z, contextObb(b), pad)) return true;
  if (!seeding && inMedical(x, z)) return true;
  if (Math.hypot(x - AHS.x, z - AHS.z) < AHS.r + 4.5 + pad) return true;
  return false;
}

export function onParking(x, z, pad = 0) {
  const p = PARKING;
  return x > p.x0 - pad && x < p.x1 + pad && z > p.z0 - pad && z < p.z1 + pad;
}

export function onPaved(x, z, pad = 0) {
  const { u, v } = worldToBlock(x, z);
  return onPorchDrive(u, v, pad) || onLaidPaving(x, z, pad) || onNursingPaving(x, z, pad);
}

function onLaidPaving(x, z, pad) {
  for (const s of PAVED) {
    if (s.kind === 'rect' && x > s.x0 - pad && x < s.x1 + pad && z > s.z0 - pad && z < s.z1 + pad) return true;
    if (s.kind === 'disc' && Math.hypot(x - s.x, z - s.z) < s.r + pad) return true;
    if (s.kind === 'annulus' && inSector(x, z, s, pad)) return true;
    if (s.kind === 'strip' && segDist(x, z, s.a, s.b) < s.w / 2 + pad) return true;
    if (s.kind === 'area' && depthIn(s, x, z) > -pad && !(s.hole && depthIn(s.hole, x, z) >= pad)) return true;
    if (s.kind === 'block') {
      const l = worldToBlock(x, z);
      if (l.u > s.u0 - pad && l.u < s.u1 + pad && l.v > s.v0 - pad && l.v < s.v1 + pad) return true;
    }
  }
  return false;
}

// Roads and paving are drawn slightly above the lawn. Walk heights ignore this,
// so small things that stand on the ground add it to avoid sinking in.
export const pavingRise = (x, z) => (onRoad(x, z) || onPaved(x, z) || onParking(x, z) ? 0.05 : 0);
// Dining courts have their own paving at the same height as the paths.
export const surfaceRise = (x, z) => (inFoodSite(x, z) ? 0.055 : pavingRise(x, z));

// The letters cut across the right corner of the island as you face the doors, along the
// kerb (nYcwBdBZhzE, 0:03 to 0:12). Turn and position come from a camera fit to three porch
// columns in ALlQaSZVbis at 0:05, good to about 6 degrees and 1.5 m. Size estimated.
export const SEC_SIGN = { u: 75.9, v: -9.6, turn: .73, width: 6, depth: .5, base: .68, height: 1.66 };
// Local sign coordinates: x runs along the letters and z out of their faces.
export function signPoint(x, z) {
  const { u, v, turn } = SEC_SIGN, c = Math.cos(turn), s = Math.sin(turn);
  return [u + z * c - x * s, v - z * s - x * c];
}
export function signLocal(u, v) {
  const { turn } = SEC_SIGN, c = Math.cos(turn), s = Math.sin(turn), du = u - SEC_SIGN.u, dv = v - SEC_SIGN.v;
  return [-du * s - dv * c, du * c - dv * s];
}
// Kerb in front of the letters, as u at a given v.
function signKerb(v) {
  const [u0, v0] = signPoint(0, 1.1);
  return u0 + (v - v0) * Math.tan(SEC_SIGN.turn);
}

// The fountain stands beside the letters, just right of the centre column. A round stone drum
// rises from a teal ledge with jets on it, and four walls sweep down and outwards from there
// across a round pool. Seen from the doors in VOb93X4tP20 (3:48 to 3:51) and 104623, and from
// the road in nYcwBdBZhzE and the front drive photo. Position good to about 2 m, sizes to
// about 20%. r is the round lawn it stands on.
export const SEC_FOUNTAIN = {
  u: 75.1, v: -1.6, r: 3.9, drum: { r: .8, y: 1.2 }, ledge: { r: 1.22, y: .55 }, pool: { r: 2.4, y: .36, kerb: .28 },
  wall: { from: 1.3, to: 3.6, high: 1.15, low: .4, thick: .22, turns: [.25, .75, 1.25, 1.75].map((t) => t * Math.PI) },
};
// Local fountain coordinates: x runs towards -v and z towards the road.
export const fountainPoint = (x, z) => blockToWorld(SEC_FOUNTAIN.u + z, SEC_FOUNTAIN.v - x);

// Planting on the entrance island, block coordinates: a row of royal palms along the road
// kerb and spider lilies on the lawn. Behind the columns, facing the doors, stand dark
// loose shrubs on the left, bright green ones by the centre column, then a clipped hedge
// (104606, 104623 at 0 to 12 s and 33 to 37 s, and the front drive photo). Counts and gaps
// are estimates. The palms leave the SEC letters open to the road.
const bedSpots = (list) => list.map(([u, v, s], i) => ({ ...blockToWorld(u, v), s, rot: i * 2.4 }));
export const BED_PALMS = bedSpots([
  [79.8, -4.8, .74], [79.7, -1.9, .82], [79.7, 1.5, .76], [79.8, 4.7, .8], [79.6, 7.9, .74], [78.3, 11.2, .72],
  [73, -6.4, .8], [71.8, -6.7, .74], [71.4, -10.6, .72], [70.6, 2, .5],
]).map((p) => ({ ...p, r: .26, royal: true }));
export const BED_SHRUBS = {
  loose: bedSpots([[69.8, 3.2, 1.1], [69.7, 5, 1.2], [69.4, 6.7, 1.05], [69.1, 8.4, 1.15], [69, 10.1, 1], [69.6, 11.6, .9],
    [78.4, 3.2, 1.15], [75.2, -6.1, 1.2]]),
  bright: bedSpots([[70, .7, .8], [69.7, -.7, .9], [69.9, -2, .85], [69.7, -3.3, .9], [69.8, -4.6, .75], [71.7, 3.4, 1.6]]),
  balls: bedSpots([[73.7, -5.4, 1]]),
  vines: bedSpots([[71.8, -6.7, 1]]),
  hedge: [-6, -7.1, -8.2, -9.3, -10.4].map((v) => {
    const f = BLOCK.face, u = f.u + Math.sqrt((ENTRANCE_BED.inner + 1.3) ** 2 - v * v);
    return { ...blockToWorld(u, v), s: 1, rot: -BLOCK.a - Math.atan2(v, u - f.u) - Math.PI / 2 };
  }),
  lilies: bedSpots([[78.3, 8.6, 1], [78.6, 7.4, 1.15], [78.1, 6.7, 1.05], [78.6, 6, .95], [78.2, 5.3, .9]]),
};
// Low purple hedge just inside the kerb, one clump for each metre, and round the pool
// except on the road side. Only grass grows between the kerb and the SEC letters.
export const BED_BORDER = [
  ...alongOutline(entranceBedOutline(), 1)
    .filter(({ u, v }) => {
      const [x, z] = signLocal(u, v);
      return z < 0 || Math.abs(x) > SEC_SIGN.width / 2 + .6;
    }).map(({ u, v, h }) => ({ ...blockToWorld(u - Math.sin(h) * .42, v + Math.cos(h) * .42), h })),
  ...[-.25, .25, Math.PI - .25, Math.PI + .25, 1.5 * Math.PI - .25, 1.5 * Math.PI + .25]
    .map((h) => ({ ...fountainPoint(Math.cos(h) * 2.8, Math.sin(h) * 2.8), h })),
].map(({ x, z, h }, i) => ({ x, z, s: .95 + .1 * Math.sin(i * 1.9), rot: -BLOCK.a - h }));

function reservedForLandmark(x,z,pad=0) {
  if (Math.abs(x-85)<5+pad && z>82-pad && z<108+pad) return true;
  if (inFoodSite(x,z,pad) || Math.hypot(x-44,z-239)<8+pad) return true;
  if (Math.abs(x-TEMPLE.x)<TEMPLE.half*TEMPLE.size+4+pad && Math.abs(z-TEMPLE.z)<TEMPLE.half*TEMPLE.size+1.5+pad) return true;
  if (Math.abs(x-ENTRANCE_ARCH.x)<12+pad && Math.abs(z-ENTRANCE_ARCH.z)<ENTRANCE_ARCH.divider+1+pad) return true;
  if (Math.hypot(x,z)<(z<=0?21:10)+pad) return true;
  return false;
}

function onEntranceFeature(u, v, pad) {
  const [x, z] = signLocal(u, v);
  if (Math.abs(z) < SEC_SIGN.depth / 2 + pad && Math.abs(x) < SEC_SIGN.width / 2 + pad) return true;
  return Math.hypot(u - SEC_FOUNTAIN.u, v - SEC_FOUNTAIN.v) < SEC_FOUNTAIN.r + pad;
}

export function blocked(x, z, pad = 0) {
  const { u, v } = worldToBlock(x, z);
  return onEntranceFeature(u, v, pad) || onPorchDrive(u, v, pad) || onRoadsideApproach(x, z) || noyyalSand(x, z) > .4 || onSlopeFoot(x, z) || underSlopeTrees(x, z) || gardenBare(x, z, pad) || onLakeRoad(x, z, pad) || onFrontStrip(x, z, pad) || onNoyyalWay(x, z, pad) || inHospital(x, z, pad) || inOutline(x, z, MEDICAL.court) || unavailable(x, z, pad);
}

function unavailable(x, z, pad, seeding = false) {
  if (reservedForLandmark(x,z,pad) || inBusLot(x, z, pad)) return true;
  if (x > 258-pad && x < 302+pad && z > -154-pad && z < -126+pad) return true;
  return inYard(x,z,pad+1) || inPond(x,z,pad) || onBuilding(x, z, pad, seeding) || onRoad(x, z, pad) || onParking(x, z, pad) || onLaidPaving(x, z, pad);
}

// Watered lawns, along the avenue and on the palm island. Each is fully green up to `full` metres
// from its line and fades out by `end`.
export const LAWNS = [
  { a: AVENUE_START, b: GATE, full: 22, end: 36 },
  { a: { x: 352, z: -237 }, b: { x: 386, z: -244 }, full: 17, end: 26 },
];

// Planting on the palm island. R24 and R25 show royal palms about 4 m apart just inside the whole
// kerb and four small clipped balls on open grass. R22 shows two leafy bushes behind the tip.
export const ISLAND_PALMS = alongOutline(PALM_ISLAND.points, 4.1).map(({ u, v, h }, i) => ({
  x: u - Math.sin(h) * 1.7, z: v + Math.cos(h) * 1.7, s: 1 + .08 * Math.sin(i * 2.3), rot: i * 2.4, r: .32, royal: true, full: true,
}));
export const ISLAND_SHRUBS = {
  balls: [[354.5, -245.5, .5], [355, -235.5, .46], [361, -241, .48], [366.5, -238.5, .45]].map(([x, z, s], i) => ({ x, z, s, rot: i * 2 })),
  loose: [[374, -243.5, 2], [378.7, -244, 1]].map(([x, z, s], i) => ({ x, z, s, rot: i * 2 })),
};

// Pop-up sprinklers, one thin jet each. The owner confirmed them on the college lawn. Their look
// comes from 034-lawn-sprinklers, which was taken near the floral clock. The count, spacing and
// exact spots are estimates. aim is the unit way off the road.
export const SPRINKLERS = [-1, 1].flatMap((side) => Array.from({ length: 17 }, (_, i) => {
  const distance = 18 + i * 14 + (side > 0 ? 7 : 0), p = avenuePoint(distance, side * 9.2), q = avenuePoint(distance, side * 10.2);
  return { ...p, aim: { x: q.x - p.x, z: q.z - p.z } };
})).filter((p) => !blocked(p.x, p.z, .5));

const inside = (x, z, pad, b) => x > b.minX + pad && x < b.maxX - pad && z > b.minZ + pad && z < b.maxZ - pad;
export const inBound = (x, z, pad = 0) => inside(x, z, pad, PLANTING_BOUND) || inside(x, z, pad, HOSPITAL.grounds);

export function planSite(q) {
  const r = rng(77);
  // Separate stream for planting irregularity, so the base layout stays put.
  const j = rng(78);
  const wobble = (k) => (j() - 0.5) * k;
  const scale = q.foliage;
  const palms = [];
  const trees = [];
  const columns = [];
  const shrubs = [];
  const flowers = [];
  const grass = [];
  const trunks = [];

  // Keep the original planting gaps during generation so moving landmarks
  // doesn't change the random sequence elsewhere. Hide overlaps afterwards.
  const plantingGap = (x, z, pad) => {
    const { u, v } = worldToBlock(x, z);
    return (Math.abs(u - 75) < 3 + pad && Math.abs(v + 12) < 6 + pad) ||
      Math.hypot(u - 70.6, v + 12) < 3.5 + pad;
  };
  const spaced = (x, z, gap) => !trunks.some((c) => (c.x - x) ** 2 + (c.z - z) ** 2 < (c.r + gap) ** 2);
  const plant = (list, x, z, trunkR, extra = {}, { pad = 1.2, gap = 1.2, force = false } = {}) => {
    if (x > 256 && x < 304 && z > -156 && z < -124) return false;
    if (plantingGap(x, z, 1.5) || reservedForLandmark(x,z,1.5) || inYard(x,z,1.5)) return false;
    if (Math.abs(x)<26 && z>87 && z<131) return false;
    const local=worldToBlock(x,z);
    if(!force && Math.abs(x-GATE.x)<14 && Math.abs(z-GATE.z)<16) return false;
    if(segDist(x,z,AVENUE_START,GATE)<4.6) return false;
    if(local.u>-28 && local.u<29 && local.v>40 && local.v<61) return false;
    if (onRoadsideWalk(local.u, local.v, .2)) return false;
    if (!extra.royal && besideBenchWalk(local.u, local.v)) extra = { ...extra, hidden: true };
    if (!force && unavailable(x, z, pad, true)) return false;
    if (!spaced(x, z, trunkR + gap)) return false;
    list.push({ x, z, ...extra });
    trunks.push({ x, z, r: trunkR, hidden: extra.hidden });
    return true;
  };

  for (const s of [-1, 1]) {
    const dir = { x: -s * Math.SQRT1_2, z: -Math.SQRT1_2 };
    const nrm = { x: Math.SQRT1_2, z: -s * Math.SQRT1_2 };
    for (let row = -12; row <= 12; row++) {
      for (let k = -24; k <= 24; k++) {
        const ox = s * 55 + nrm.x * row * 7 + dir.x * k * 5.2;
        const oz = 66 + nrm.z * row * 7 + dir.z * k * 5.2;
        if (Math.abs(ox) < 16 || Math.abs(ox) > 97 || oz < 22 || oz > 97) continue;
        if (Math.hypot(ox, oz) < 85 || j() < 0.12) continue;
        plant(columns, ox + wobble(1.8), oz + wobble(1.8), 0.3, { s: 0.85 + r() * 0.3 }, { pad: 1.6, gap: 0.6 });
      }
    }
  }

  for (const sx of [-1,1]) for (const sz of [-1,1]) {
    plant(trees,sx*8,sz*8,.38,{s:.72},{gap:2});
    for(let j=0;j<17;j++) {
      const a=j*Math.PI/32;
      (j%4===0?flowers:shrubs).push({x:sx*(3+10*Math.cos(a)),z:sz*(3+10*Math.sin(a)),s:.64});
    }
  }
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2;
    const rad = 22 + (i % 3) * 7;
    const x = Math.sin(a) * rad;
    const z = Math.cos(a) * rad;
    if (r() < 0.5) plant(palms, x, z, 0.35, {}, { pad: 1.5 });
    else plant(trees, x, z, 0.45, { s: 0.75 + r() * 0.3 }, { pad: 2.5 });
  }

  for (let x = -14; x <= 14; x += 2.4) {
    if (Math.abs(x) < 7) continue;
    for (const z of [97.5]) shrubs.push({ x, z, s: 0.75 });
  }
  for (let x = -13; x <= 13; x += 3.1) if (Math.abs(x) > 7.5) flowers.push({ x, z: 98.4, s: 0.8 });
  for (const x of [-12, 12]) for (const z of [93.5]) plant(palms, x, z, 0.35, { s: 1.05 }, { force: true });

  for (let x = -228; x < 162; x += 13 / Math.max(scale, 0.6)) {
    for (const off of [-7.5, 7.5]) plant(palms, x + (off > 0 ? 6 : 0), 102 + off, 0.35, {}, { pad: 1.4 });
  }
  const lineTrees = (a, b, step, off) => {
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const dx = (b.x - a.x) / len;
    const dz = (b.z - a.z) / len;
    for (let d = 8; d < len - 8; d += step) {
      for (const sgn of [-1, 1]) {
        if (j() < 0.1) continue;
        const t = d + wobble(step * 0.35), o = off + wobble(2);
        const x = a.x + dx * t - dz * o * sgn;
        const z = a.z + dz * t + dx * o * sgn;
        if (r() < 0.55) plant(trees, x, z, 0.45, { s: 0.8 + r() * 0.35 }, { pad: 1.6 });
        else plant(palms, x, z, 0.35, {}, { pad: 1.4 });
      }
    }
  };
  lineTrees(ROADS[4].a, ROADS[4].b, 14, 9);
  lineTrees(R6A, R6B, 12, 9);
  lineTrees(ROADS[1].a, ROADS[1].b, 12, 8.5);
  lineTrees(ROADS[2].a, ROADS[2].b, 12, 8.5);
  for(const road of ROADS.slice(8,12)) lineTrees(road.a,road.b,9,8);
  for(const road of ROADS.slice(16)) if (road.kind === 'line' && !road.gate) lineTrees(road.a,road.b,12,8);
  for (const side of [-1,1]) {
    for(let z=133;z<181;z+=7) {
      plant(palms,side*8,z,.36,{s:.95},{gap:2});
      for(let j=0;j<4;j++) {
        const x=side*(15+j*10);
        plant(trees,x,z,.4,{s:1+r()*.25},{gap:3});
      }
    }
  }
  for (let i = 0; i < 40; i++) {
    const a = Math.PI / 2 + (i / 40) * Math.PI;
    for (const R of [111.5 + wobble(2.4)]) plant(r() < 0.5 ? palms : trees, Math.sin(a + wobble(0.03)) * R, Math.cos(a + wobble(0.03)) * R, 0.4, { s: 0.9 + r() * 0.3 }, { pad: 1.6 });
  }

  const d = BLOCK.drum;
  // Clipped shrub border inside the yellow and black kerb, with a break at the door.
  for (const x of COLLEGE_ENTRY.potCenters) {
    shrubs.push({ ...blockToWorld(COLLEGE_ENTRY.originU + COLLEGE_ENTRY.potDepth, -x), y: .79, s: .42 });
  }
  for(const side of [-1,1]) {
    for(let j=0;j<50;j++) {
      const a=side*(.108+j*.023);
      const p=drivePoint(a,42.9);
      shrubs.push({...p,s:.68+r()*.08});
    }
    // Flower row on the north verge at the college end of the avenue. Leave
    // the lamp post at 13 m clear. Both random draws happen
    // for every slot, so planting elsewhere keeps its random sequence.
    for(let i=0;i<16;i++){
      const distance=7+i*1.25, p=avenuePoint(distance,(5.1+r()*.4)*side), s=.8+r()*.15;
      if(side>0 || Math.abs(distance-13)<1) continue; // The palm island lies on the south side.
      (i%4 ? shrubs : flowers).push({...p,s});
    }
  }
  for (let i = -9; i <= 9; i++) {
    if (!i) continue;
    const phi = Math.sign(i) * (5 + Math.abs(i) * 8) * DEG;
    const rad = 30 + r()*1.1;
    const p = blockToWorld(d.u + Math.cos(phi) * rad, d.v + Math.sin(phi) * rad);
    plant(palms, p.x, p.z, 0.25, { royal:true, s: .82+r()*.28 }, { force: true, gap: 1 });
  }
  for (let i = 0; i < 70; i++) {
    const phi = -80 * DEG + r() * 160 * DEG;
    const rad = 25.8 + r() * 5.4;
    const p = blockToWorld(d.u + Math.cos(phi) * rad, d.v + Math.sin(phi) * rad);
    const l = worldToBlock(p.x, p.z);
    if (Math.abs(l.v) < 3.5 && l.u > 60) continue;
    const list = r() < 0.4 ? flowers : shrubs, s = 0.7 + r() * 0.3;
    if (!inHead(p.x, p.z, .8)) list.push({ x: p.x, z: p.z, s });
  }
  // Every court keeps the entries, order and spacing it had before the courts were rebuilt, so
  // plants elsewhere keep their variant, scale and random sequence. Courts that draw their own
  // planting hide these entries. New court plants go in courtPlants, after all random draws.
  const courtPlants = { trees: [], shrubs: [], trunks: [], palms: [...ROW_PALMS, ...BED_PALMS] };
  const orange = BLOCK.courts[4];
  for (const [ci, c] of BLOCK.courts.entries()) {
    const own = ci === REAR_COURT || ci === 1 || ci === 2;
    if(ci===REAR_COURT) {
      for(const u of [c.u0+.45,c.u1-.45]) for(let v=c.v0+1.5;v<c.v1-1.2;v+=.82)
        shrubs.push({...blockToWorld(u,v),y:.49,s:.54+.06*Math.sin(v*2),hidden:true});
      const t=rearTreeSpot(c), p=blockToWorld(t.u,t.v);
      courtPlants.trees.push({x:p.x,z:p.z,s:1.5,rot:1.9});
      courtPlants.trunks.push({x:p.x,z:p.z,r:.4});
    }
    // Low palms along the orange wall frame the circular garden in the tour.
    if(c===orange) {
      for(const v of [-11,-7,-3,3,7,11]){
        const p=blockToWorld(c.u1-1.35,v);
        plant(palms,p.x,p.z,.23,{s:.52+.055*Math.cos(v)},{force:true,gap:.65});
      }
    }
    const du0=(c.u1-c.u0)*.24, dv0=(c.v1-c.v0)*.24;
    for (const [du, dv] of [[-du0, -dv0], [du0, dv0], [0, 0]]) {
      const p = blockToWorld(c.u + du, c.v + dv);
      const centre=du===0;
      // The orange court's centre is an open lawn. Its tree and shrubs move to the second brick bed.
      const moved = c === orange && centre;
      const hidden = own || moved;
      plant(centre ? trees : palms, p.x, p.z, 0.35, { s: 0.85, ...(hidden && { hidden }) }, { force: true });
      if (moved) {
        const q = blockToWorld(c.u + du0, c.v + dv0), tx = q.x + .5, tz = q.z + .3;
        courtPlants.trees.push({ x: tx, z: tz, s: 0.85, rot: 0.6 });
        courtPlants.trunks.push({ x: tx, z: tz, r: 0.35 });
        for (let i = 0; i < 6; i++) {
          const a = i * Math.PI / 3 + c.u;
          courtPlants.shrubs.push({ x: q.x + .85 * Math.cos(a), z: q.z + .85 * Math.sin(a), y: .5, s: .56 + .08 * Math.sin(3 * a), rot: a });
        }
      }
      for(let i=0;i<6;i++) {
        const a=i*Math.PI/3+c.u;
        const radius=centre && c===BLOCK.courts.at(-1)?1.46:.58;
        const y=centre && ci===REAR_COURT?1.98:centre && radius>1?.1:.5;
        const hide = hidden || ci === GREY_COURT;
        shrubs.push({x:p.x+radius*Math.cos(a),z:p.z+radius*Math.sin(a),y,s:.56+.08*Math.sin(3*a),...(hide && {hidden:true})});
      }
    }
  }

  for (const { x, z } of treeBeds) plant(trees, x, z, 0.4, { s: 1.15 }, { force: true });
  for(const u of [29.5,20.5,12.5,3.5,-5.5,-13.5]) {
    const p=blockToWorld(u,-48.93);
    plant(trees,p.x,p.z,.32,{s:.85,...(u>19.4&&{hidden:true})},{force:true}); // The yard beyond the block is open.
  }
  for(const [s,v] of [[-9,-8],[-9,8],[-4,10],[3,11],[0,-18],[-4,-15],[-12,17],[8,17]]) {
    const p=avenuePoint(AVENUE_LENGTH+s,v);
    plant(trees,p.x,p.z,.42,{s:1.05},{force:true});
  }
  for(const s of [7.05,7.55]) for(let i=0;i<16;i++) shrubs.push({...avenuePoint(AVENUE_LENGTH+s,-13.6+i*.43),y:.3,s:.68});
  // The approach film shows closely spaced palms flanking a clipped verge.
  // Keep the crossings open and orient the avenues to the gate, not the drum.
  const afterIsland = Math.hypot(FORK_END.x - AVENUE_START.x, FORK_END.z - AVENUE_START.z) + 3;
  for(const side of [-1,1]) {
    for(let i=8;i<AVENUE_LENGTH-12;i+=7) {
      if(side>0 && i<afterIsland) continue;
      const p=avenuePoint(i,side*6.1);
      plant(palms,p.x,p.z,.32,{royal:true,s:1.09+.08*Math.sin(i)},{gap:2,pad:.65});
      const q=avenuePoint(i+3,side*11);
      if(i>76 || i%3===0) plant(trees,q.x,q.z,.42,{s:i>76?1.24:.82},{gap:2});
      for(let j=0;j<5;j++){
        const edge=avenuePoint(i+j*.78,side*4.66);
        if(!unavailable(edge.x,edge.z,.32, true)) shrubs.push({...edge,s:.48+.07*Math.sin(i+j)});
      }
    }
  }
  // R21 and VOb93X4tP20 at 4:14 show leafy trees and a few loose palms on the lawns outside the
  // college. The spots are estimates. The straight palm rows of R10 and R11 stand at the university.
  const loose = rng(79);
  for (const sign of [-1, 1]) for (let i = 0; i < 11; i++) {
    const p = avenuePoint(12 + i * 6 + loose() * 4, sign * (13.5 + loose() * 13)), size = loose();
    if (i % 3 === 1) plant(palms, p.x, p.z, .31, { royal: true, s: .95 + size * .18 }, { pad: 1, gap: 2 });
    else plant(trees, p.x, p.z, .42, { s: .95 + size * .4 }, { pad: 1, gap: 3 });
  }
  // Large trees fill the corner between the south road and the buses.
  for (const [x, z, s] of [[361, -217, 1.25], [371, -212.5, 1.35], [372, -221.5, 1.2], [381, -217.5, 1.3], [383, -227, 1.25], [392, -226, 1.2], [401, -231, 1.3]]) {
    plant(trees, x, z, .42, { s }, { pad: .6, gap: 3 });
  }
  for (let a = 8; a < BUS_LOT.a1 - 6; a += 7.5 + loose() * 5) {
    const p = lotPoint(a, BUS_LOT.b1 + 3 + loose() * 3);
    plant(trees, p.x, p.z, .42, { s: 1 + loose() * .4 }, { pad: 1, gap: 3 });
  }
  for(const x of [130,139,148,156]) for(const z of [-96,-72]){
    plant(trees,x,z,.45,{s:1.65},{pad:.65,gap:3});
  }
  for (let x = PARKING.x0 + 6; x < PARKING.x1 - 4; x += 9) {
    for (const z of PARKING.islands) {
      const s = 0.75 + r() * 0.2;
      if (!onRoad(x, z, 1)) plant(trees, x, z, 0.4, { s }, { force: true, gap: 2 });
    }
  }

  // Tree belts beside the water, along the drive and on the outer verges.
  for (let i=0;i<BANK.length;i++) {
    const [x,z]=BANK[i], [nx,nz]=BANK[(i+1)%BANK.length];
    const len=Math.hypot(nx-x,nz-z);
    for(let f=0;f<1;f+=5/len) {
      const offset=2+r()*4;
      plant(trees,x+(nx-x)*f+(nz-z)*offset/len,z+(nz-z)*f-(nx-x)*offset/len,
        0.42,{s:1+r()*0.6},{pad:1.6,gap:2.5});
    }
  }
  for(const side of [-1,1]) {
    for(let i=0;i<60;i++) {
      const p=blockToWorld(-76+r()*185,side*(52+r()*30));
      plant(trees,p.x,p.z,0.45,{s:1.1+r()*0.7},{pad:2,gap:4});
    }
    for(let i=0;i<16;i++) {
      const a=side*(0.36+i*0.072);
      const p=drivePoint(a,55);
      plant(i%3?palms:trees,p.x,p.z,0.38,{s:0.95+r()*0.3},{pad:1,gap:2});
    }
  }
  for(let j=0;j<4;j++) for(const s of [-1,1]){
    const angle=(j+.5)*Math.PI/4;
    for(let k=0;k<9;k++){
      const rad=5.5+k*.9;
      shrubs.push({x:s*rad*Math.sin(angle),z:107+rad*.74*Math.cos(angle),s:.55});
    }
  }
  const groves = Math.round(55 * scale + 26);
  for (let g = 0; g < groves; g++) {
    const gx = PLANTING_BOUND.minX + 20 + r() * (PLANTING_BOUND.maxX - PLANTING_BOUND.minX - 40);
    const gz = PLANTING_BOUND.minZ + 20 + r() * (PLANTING_BOUND.maxZ - PLANTING_BOUND.minZ - 40);
    const spread = 9 + r() * 16;
    const count = 5 + Math.floor(r() * 14);
    const palmy = r() < 0.25;
    for (let i = 0; i < count; i++) {
      const a = r() * Math.PI * 2;
      const rad = spread * Math.sqrt(r());
      const x = gx + Math.sin(a) * rad;
      const z = gz + Math.cos(a) * rad;
      if (palmy || r() < 0.12) plant(palms, x, z, 0.35, {}, { pad: 2.5, gap: 2.5 });
      else plant(trees, x, z, 0.45, { s: 0.85 + r() * 0.55 }, { pad: 4, gap: 3.2 });
    }
  }

  const far = [];
  const cx = (PLANTING_BOUND.minX + PLANTING_BOUND.maxX) / 2;
  const cz = (PLANTING_BOUND.minZ + PLANTING_BOUND.maxZ) / 2;
  for (let i = 0; i < Math.round(700 * scale + 150); i++) {
    const a = r() * Math.PI * 2;
    const rad = 360 + r() * 380;
    const x = cx + Math.sin(a) * rad * 1.05;
    const z = cz + Math.cos(a) * rad * 0.95;
    if (inside(x, z, -25, PLANTING_BOUND)) continue;
    far.push({ x, z, s: 1.1 + r() * 0.9 });
  }

  const nearLandmark = (x, z) => Math.hypot(x, z) < 135 || Math.hypot(x - BLOCK.x, z - BLOCK.z) < 125;
  for (let i = 0; i < 1400; i++) {
    const x = -130 + r() * 480;
    const z = -360 + r() * 500;
    if (!nearLandmark(x, z) || unavailable(x, z, 1.5, true) || !spaced(x, z, 1.2)) continue;
    (r() < 0.3 ? flowers : shrubs).push({ x, z });
    if (shrubs.length + flowers.length > 260 * scale + 120) break;
  }
  // Rough grass grows in patches at tree bases and lawn edges, not as evenly
  // spread single tufts.
  for (let i = 0; i < 30000 && grass.length < q.grass; i++) {
    const base = j() < 0.55 && trunks.length ? trunks[Math.floor(j() * trunks.length)] : null;
    const a = j() * Math.PI * 2;
    const cx = base ? base.x + Math.sin(a) * (0.9 + j() * 1.6) : -130 + j() * 480;
    const cz = base ? base.z + Math.cos(a) * (0.9 + j() * 1.6) : -360 + j() * 500;
    if (!nearLandmark(cx, cz) || plantingGap(cx, cz, .4) || unavailable(cx, cz, 0.4, true)) continue;
    const n = 4 + Math.floor(j() * 8);
    for (let k = 0; k < n; k++) {
      const x = cx + wobble(2.2), z = cz + wobble(2.2);
      if (plantingGap(x, z, .3) || unavailable(x, z, 0.3, true)) continue;
      grass.push({ x, z, s: 0.55 + j() * 0.6 });
    }
  }
  for (const side of [-1, 1]) {
    for (const u of LOBBY.potRow) {
      shrubs.push({ ...blockToWorld(u, side*LOBBY.potV), y: LOBBY.floor+.27, s: .31 });
    }
  }
  // Some decorative rows bypass plant(), including the courtyard flower beds.
  const clear = p => !plantingGap(p.x, p.z, .35) && !reservedForLandmark(p.x,p.z,.35);
  // Keep seeded slots so clearing the entrance bend leaves other plants unchanged.
  for (const list of [shrubs, grass, flowers]) for (const p of list) {
    const { u, v } = worldToBlock(p.x, p.z);
    if (onRoadsideWalk(u, v, .35) || onEntranceFeature(u, v, .75) || onRoad(p.x, p.z) || inBenchGarden(u, v) || besideHostelRoad(p.x, p.z) || inGroveSoil(p.x, p.z)) p.hidden = true;
  }
  for (const list of [palms, trees, trunks]) for (const p of list) {
    const { s, w } = hostelRoadLocal(p.x, p.z);
    // The video shows open sky behind the wall, so no tall tree stands there.
    if (besideHostelRoad(p.x, p.z, .8) || (s > 40 && s < 82 && w > 0 && w < 20)) p.hidden = true;
  }
  // Use explicit rotations so the yard does not shift plants elsewhere.
  courtPlants.trees.push(...GARDEN_TREES, ...VERGE_TREES, ...BED_TREES, ...SHADE_TREES, ...SLOPE_TREES, ...GROVE_TREES);
  courtPlants.trunks.push(...GARDEN_TREES, ...VERGE_TREES, ...ROW_PALMS, ...BED_PALMS, ...BED_TREES, ...SHADE_TREES);
  // The entrance island is planted by hand. The pots on the steps stay.
  const byDoors = (p) => {
    const { u, v } = worldToBlock(p.x, p.z);
    return !p.y && (inEntranceBed(u, v, .3) || onPorchDrive(u, v, .35));
  };
  for (const list of [palms, shrubs, grass, flowers]) for (const p of list) if (byDoors(p)) p.hidden = true;
  for (const t of trunks) if (byDoors(t)) t.hidden = true;
  // So is the palm island. Its grass is mown.
  for (const list of [palms, trees, shrubs, grass, flowers, trunks]) for (const p of list) if (inPalmIsland(p.x, p.z, .5)) p.hidden = true;
  courtPlants.palms.push(...ISLAND_PALMS);
  courtPlants.trunks.push(...ISLAND_PALMS);
  for (const list of [palms, trees, shrubs, grass, flowers, trunks]) for (const p of list) if (onSlopeFoot(p.x, p.z)) p.hidden = true;
  // So is the ground along the side road. The hedge of the drive stops at the porch exit.
  const byHand = [...SIDE_TREES, ENTRANCE_TREE, FOOTPATH_PALM];
  for (const list of [palms, trees, shrubs, grass, flowers, trunks]) for (const p of list) {
    const near = list === palms || list === trees || list === trunks ? 3.5 : .6;
    if (besideWall(p.x, p.z, .9) || onLaidPaving(p.x, p.z, .2) && !p.y && p.z > -222 && p.z < -190 && p.x > 246 && p.x < 380 || byHand.some((t) => Math.hypot(t.x - p.x, t.z - p.z) < near)) p.hidden = true;
  }
  courtPlants.trees.push(...SIDE_TREES, ENTRANCE_TREE);
  courtPlants.palms.push(FOOTPATH_PALM);
  courtPlants.shrubs.push(...SIDE_SHRUBS);
  courtPlants.trunks.push(...byHand);
  Object.assign(courtPlants, { ...BED_SHRUBS, border: BED_BORDER });
  for (const [name, list] of Object.entries(ISLAND_SHRUBS)) courtPlants[name] = [...courtPlants[name], ...list];
  courtPlants.shrubs.push(...WALL_BUSHES);
  for (const list of [palms, trees, shrubs, grass, flowers, trunks]) for (const p of list) if (inNoyyalCourt(p.x, p.z, .6)) p.hidden = true;
  for (const list of [palms, trees, shrubs, grass, flowers]) for (const p of list) if (onNoyyalWay(p.x, p.z, .6)) p.hidden = true;
  for (const list of [shrubs, grass, flowers]) for (const p of list) if (onScadPaving(p.x, p.z, .4)) p.hidden = true;
  // Crowns reach well past their trunks, so trees and palms stand further off.
  // The walk drops the trunks itself, because the planting test hashes their list.
  for (const list of [shrubs, grass, flowers]) for (const p of list) if (inHospital(p.x, p.z, 1.2)) p.hidden = true;
  for (const list of [palms, trees, far]) for (const p of list) if (inHospital(p.x, p.z, 4.5)) p.hidden = true;
  for (const p of far) if (inside(p.x, p.z, -4.5, HOSPITAL.grounds)) p.hidden = true;
  // Low quality plants every second spot inside the lawn fence.
  const every = q.tier === 'low' ? 2 : 1;
  courtPlants.palms.push(...HOSPITAL_PALMS.filter((_, i) => i % every === 0));
  courtPlants.shrubs.push(...HOSPITAL_SHRUBS.filter((_, i) => i % every === 0));
  courtPlants.trees.push(...NOYYAL_TREES);
  courtPlants.trunks.push(...NOYYAL_TREES);
  courtPlants.hedge = [...courtPlants.hedge, ...NOYYAL_HEDGE];
  // The star garden brings its own planting, and only that stands there.
  for (const list of [palms, trees, shrubs, flowers, grass, trunks]) for (const p of list) if (inStarGarden(p.x, p.z)) p.hidden = true;
  const inBed = ([x, z, s], i) => ({ x, z, y: gardenHeight(x, z) - .05, s, rot: i * 2.4 });
  courtPlants.shrubs.push(...GARDEN_BALLS.map(inBed).map((p) => ({ ...p, clipped: true })));
  courtPlants.loose = [...courtPlants.loose, ...GARDEN_SHRUBS.map(inBed)];
  courtPlants.hedgerow = HEDGES.flatMap((line) => alongLine(line, .85));
  const wood = GARDEN_WOOD.map(([x, z, s, i]) => ({ x, z, s, r: .3 * s, rot: i * 2.1 }));
  wood.push(...ISLAND_TREES.map(inBed).map((p) => ({ ...p, r: .15 })));
  courtPlants.trees.push(...wood);
  courtPlants.trunks.push(...wood);
  for (const [s, w, scale] of [[7.6, -2, 1.4], [8.4, -2.4, 1.1], [12.7, -2, 1.3], [14, -2.5, .8]]) {
    const p = walkPoint(s, w);
    courtPlants.shrubs.push({ ...blockToWorld(p.u, p.v), s: scale, rot: s });
  }
  // The front road and its two walks are planted by hand. The crowns above the west roof are
  // lifted onto the trunks that front-walk.js draws through it.
  for (const list of [palms, trees, shrubs, flowers, grass, columns]) for (const p of list) if (onFrontStrip(p.x, p.z)) p.hidden = true;
  courtPlants.trees.push(...FRONT_TREES.map(({ x, z, rot }) => ({ x, z, y: 3.4, s: .7, rot })));
  courtPlants.palms.push(...FRONT_PALMS);
  courtPlants.hedgerow.push(...FRONT_HEDGE);
  return { palms, trees, columns, shrubs: shrubs.filter(clear), flowers: flowers.filter(clear), grass, far, courtPlants, trunks: [...trunks.filter((t) => !t.hidden), ...courtPlants.trunks] };
}
