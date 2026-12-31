// The star garden west of the lattice building, traced on imagery of 4 March 2026
// (Esri Wayback) and checked against two drone films (BFugi7eIaVU at 11 s, Q11ZypTbeQc
// at 19 s). Heights and plant kinds are estimates.
//
// The ring road in the tour runs about 14 m outside the real one and would cut the east
// points of the star, so the whole garden stands SHIFT metres from its traced place.
const SHIFT = -11;
const at = ([x, z, ...rest]) => [x + SHIFT, z, ...rest];

// Pink and cream paving, clockwise from the north-west point. The two east points run on
// to the road edge, where the real garden meets a line of trees.
export const STAR = [
  [-164, 11.5], [-161, 12.3], [-159, 15.6], [-156.3, 20.2], [-154, 22.9], [-151.5, 25.6], [-149, 27.6], [-146, 29.1],
  [-143.4, 31.1], [-141, 33.7], [-139.4, 34.9], [-136, 34.8], [-133.6, 32.4], [-131, 29.6], [-128, 27], [-125.4, 25],
  [-124, 22.6], [-124.3, 19], [-123.4, 16.8], [-120, 15.1], [-116.5, 14.6], [-114.9, 16.5], [-115.5, 20], [-117, 24], [-119.4, 27.5],
  [-121.7, 30.4], [-118.9, 32.8], [-115.5, 33.5], [-111, 30.4], [-107.4, 27.9], [-103, 24], [-98.4, 20.2], [-95, 18.6], [-95, 22.6], [-97.6, 25.6],
  [-102, 28.7], [-103.6, 31], [-107, 35], [-109, 38], [-111, 42], [-112.5, 44.6], [-112.9, 51], [-112, 55], [-110, 58.6],
  [-101.6, 59.8], [-100.4, 62.4], [-101.2, 65], [-98.6, 68.4], [-95, 70.5], [-95, 76.5], [-99, 78.6], [-106.4, 78.6], [-109, 75],
  [-112.5, 70.6], [-114.4, 68.6], [-118.4, 66.4], [-123, 62.2], [-127, 60.5], [-130.6, 58.1], [-133.6, 55.2], [-135.5, 53.4], [-139, 54.7],
  [-144, 57.6], [-149, 60.2], [-151.5, 58.8], [-153.2, 56], [-150.2, 50.8], [-147.8, 48.4], [-147.2, 42], [-146.2, 36],
  [-145.6, 34.2], [-148.2, 32.2], [-152.2, 29.7], [-156, 26.7], [-158, 25.3], [-163.5, 24.6], [-166.5, 22], [-167.5, 19], [-167, 16], [-165.5, 13],
].map(at);

const round = (x, z, r, n = 18) => Array.from({ length: n }, (_, i) => [x + r * Math.sin(i * 2 * Math.PI / n), z + r * Math.cos(i * 2 * Math.PI / n)]);

// Grey cemented walls stand beside the paths at the island, the round bed and three bed
// corners (night photos of December 2026). `top` and the soil behind are estimates.
export const TALL = { top: .82, soil: .72 };

// Raised beds share their path side with the paving, as numbered points of STAR, and add
// corners on the hedge side. `rise` is how far the middle stands above the kerb. `walls`
// are the low white edges that cross the lawns, parallel to the paths.
const beside = (from, to, ...corners) => [...STAR.slice(from, to + 1), ...corners.map(at)];
export const BED_RIM = .26;
export const BEDS = [
  { id: 'north', rise: .5, points: beside(3, 15), tall: [STAR.slice(9, 12)] },
  { id: 'small', rise: .2, points: beside(23, 29) },
  { id: 'east', rise: .55, points: beside(36, 43, [-106.5, 59.1]), tall: [[...STAR.slice(41, 44), at([-106.5, 59.1])]],
    walls: [[[-106.6, 39.2], [-108.6, 43], [-110, 46], [-110.1, 51], [-109.2, 54.2]]] },
  { id: 'south', rise: .8, points: beside(53, 64, [-161.4, 62.9]), tall: [STAR.slice(59, 62)],
    walls: [[[-150, 62.6], [-143.4, 60.2], [-138.4, 57.4], [-135.7, 56.4], [-132, 60], [-127.8, 62.8], [-123.8, 64.8]], [[-143.6, 62.4], [-137.6, 60.2], [-135, 60.6], [-131, 63.6], [-126, 66.2]]] },
  { id: 'west', rise: .8, points: beside(64, 74, [-161.8, 62.4]),
    walls: [[[-153.6, 31.6], [-150.6, 34.6], [-150.3, 42], [-152.4, 47.6], [-154.4, 50.8], [-157.4, 55.6], [-158.2, 58.6]], [[-156.2, 33.6], [-153.4, 37], [-153.2, 42.6], [-155.4, 48.6], [-158.6, 53.6]]] },
  { id: 'island', rise: .45, rim: TALL.soil, planted: true, points: [[-135, 41], [-132.5, 39], [-129.6, 38.7], [-128, 40], [-123, 41], [-120, 42.5], [-118.3, 45], [-118.6, 50], [-118.8, 56], [-120.2, 58.6], [-122.2, 58.2], [-125, 55.3], [-128, 50.5], [-130, 48], [-133, 47], [-135.2, 45]].map(at) },
  { id: 'round', rise: .2, rim: TALL.soil, planted: true, points: round(-104.6, 69.4, 3.6, 40).map(at) },
].map(({ walls = [], tall = [], rim = BED_RIM, ...bed }) => ({ ...bed, tall, rim, walls: walls.map((line) => line.map(at)) }));

// Bare soil and sand on the lawns: x, z, radius.
export const BARE = [[-155.5, 39, 2.6], [-157.4, 46.6, 1.7], [-137, 59, 3.4], [-128.6, 63.4, 2], [-109.4, 49, 1.7], [-131.6, 42.4, 1.8], [-124.4, 49, 2.2]].map(at);

// Clipped hedges round the outside, about a metre high.
export const HEDGE = { half: .42, height: 1 };
export const HEDGES = [
  [[-155.2, 19.6], [-126.2, 24]], [[-115.4, 23.8], [-108.4, 26.4], [-101.6, 21.4]], [[-159.1, 26.8], [-162.6, 63.3]],
  [[-161.8, 63.7], [-113.9, 71.4]], [[-102.6, 31.6], [-105.6, 58]],
].map((line) => line.map(at));

// Round clipped bushes along the paths: x, z, size.
export const GARDEN_BALLS = [
  [-152.8, 22.9, .9], [-147.2, 27.1, .9], [-141.4, 31.4, .95], [-137.8, 33.4, .9], [-132.8, 30, 1], [-128.4, 26, .95], [-117.6, 29, .9], [-118, 31.4, 1.05], [-112.4, 30, .9],
  [-107.4, 37.6, .9], [-110.4, 43.6, 1.1], [-111.4, 48, .9], [-110.6, 54.2, 1], [-108.8, 57.4, .95],
  [-120.6, 66.4, .9], [-125.6, 62.8, 1.05], [-130.4, 59.8, .95], [-134.6, 57, .9], [-141, 57.6, 1], [-146.4, 60.4, 1.05],
  [-153.8, 58, 1.1], [-153.6, 53.6, .95], [-149.2, 46, 1], [-148.8, 39.4, .9], [-150.4, 33, 1], [-155.4, 28.6, .95],
  [-133.8, 41.6, .9], [-121, 43.6, .95], [-119.4, 53.6, .9], [-130.6, 46.4, 1],
].map(at);

// Tall growth on the island and the round bed.
export const GARDEN_SHRUBS = [
  [-126.4, 43, 1.7], [-124.2, 44, 1.9], [-122, 45.6, 1.6], [-126.6, 46, 1.8], [-124.8, 47, 1.5], [-121.4, 49, 1.7], [-122.4, 52.4, 1.8], [-121.4, 55.4, 1.6], [-120.6, 57.2, 1.1],
  [-133.4, 43.8, 1.5], [-131, 45, 1.3], [-128.4, 42, 1.4],
  [-133.6, 41.4, .9], [-126, 49.4, 1.2], [-124.2, 50.6, 1.5], [-123.4, 54.4, 1.2], [-119.8, 47, 1.2], [-119.8, 51.4, 1.3], [-125.6, 41.8, 1.1],
  [-104.6, 71.6, .7], [-106.6, 68, .6], [-102.6, 70.8, .6], [-104, 67.2, .6], [-106.2, 71, .6],
].map(at);

export const ISLAND_TREES = [[-124.6, 45.4, .5], [-122, 50.6, .56], [-131.8, 43.4, .4]].map(at);

// Broad crowns that close round the garden. Their spots are estimates.
export const GARDEN_WOOD = [
  // Behind the solar blocks.
  [-166, 1, 1.35], [-157, 4, 1.5], [-148, 1.5, 1.4], [-139, 5, 1.55], [-130, 2, 1.35], [-120.5, 6, 1.45], [-111, 3, 1.4], [-102, 6, 1.3], [-144, 11, 1.25], [-132, 11.5, 1.2], [-107, 12.5, 1.25],
  // West edge.
  [-168.6, 30, 1.3], [-170, 39, 1.45], [-168.4, 48, 1.3], [-170.4, 57, 1.5], [-168.6, 66, 1.35], [-171, 5, 1.4],
  // Between the garden and the south road.
  [-166, 76, 1.4], [-157.5, 79, 1.5], [-149, 76.5, 1.35], [-140, 79.5, 1.5], [-131, 77.5, 1.4], [-122, 80, 1.45], [-153, 87, 1.4], [-143.5, 88, 1.3], [-134, 87.5, 1.45], [-124.5, 88.5, 1.3], [-114.5, 86, 1.4],
  // Along the ring road.
  [-98.4, 32.6, 1.15], [-98.8, 41, 1.25], [-99.4, 49.5, 1.2],
].map(([x, z, s], i) => [x + SHIFT, z, s, i]);

export function inside(points, x, z) {
  let odd = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [ax, az] = points[i], [bx, bz] = points[j];
    if (az > z !== bz > z && x < (bx - ax) * (z - az) / (bz - az) + ax) odd = !odd;
  }
  return odd;
}

export function toEdge(points, x, z, closed = true) {
  let best = Infinity;
  for (let i = 0; i < points.length - (closed ? 0 : 1); i++) {
    const [ax, az] = points[i], [bx, bz] = points[(i + 1) % points.length], ex = bx - ax, ez = bz - az;
    const t = Math.min(1, Math.max(0, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez)));
    best = Math.min(best, Math.hypot(x - ax - ex * t, z - az - ez * t));
  }
  return best;
}

const box = (points, pad = 0) => {
  const xs = points.map((p) => p[0]), zs = points.map((p) => p[1]);
  return [Math.min(...xs) - pad, Math.max(...xs) + pad, Math.min(...zs) - pad, Math.max(...zs) + pad];
};
const inBox = ([x0, x1, z0, z1], x, z) => x >= x0 && x <= x1 && z >= z0 && z <= z1;
const starBox = box(STAR, 2), bedBoxes = BEDS.map((bed) => box(bed.points));

export const onStar = (x, z, pad = 0) => inBox(starBox, x, z) && (inside(STAR, x, z) || (pad > 0 && toEdge(STAR, x, z) < pad));

// Pavers, kerbs and the planted beds, where no loose grass grows.
export const gardenBare = (x, z, pad = 0) => onStar(x, z, pad) &&
  !BEDS.some((bed, i) => !bed.planted && inBox(bedBoxes[i], x, z) && inside(bed.points, x, z) && toEdge(bed.points, x, z) > pad);

// Smooth mound over a level rim. Behind a tall wall the soil banks up to it and falls away.
export const moundHeight = (bed, x, z) => {
  const t = Math.min(1, toEdge(bed.points, x, z) / 4.5);
  const bank = bed.tall.map((line) => TALL.soil - Math.max(0, toEdge(line, x, z, false) - .5) * .45);
  return Math.max(bed.rim + bed.rise * t * t * (3 - 2 * t), ...bank);
};

// Height of the bed under a point, or 0 beside it.
export function gardenHeight(x, z) {
  if (!inBox(starBox, x, z)) return 0;
  for (const [i, bed] of BEDS.entries()) if (inBox(bedBoxes[i], x, z) && inside(bed.points, x, z)) return moundHeight(bed, x, z);
  return 0;
}

// Seeded plants give way here. The garden brings its own.
const plot = [[-169, 8], [-95.6, 8], [-95.6, 80], [-169, 80]].map(at);
export const inStarGarden = (x, z) => inside(plot, x, z);

// Evenly spaced spots on a line, each turned to run along it.
export function alongLine([...points], step) {
  return points.slice(1).flatMap(([bx, bz], i) => {
    const [ax, az] = points[i], n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / step));
    return Array.from({ length: n }, (_, k) => ({ x: ax + (bx - ax) * (k + .5) / n, z: az + (bz - az) * (k + .5) / n, s: 1, rot: -Math.atan2(bz - az, bx - ax) }));
  });
}

// A spot beside one edge of an outline, `off` metres out on the paving side. `turn` faces
// local +z away from the edge.
export function besideEdge(points, i, t, off) {
  const [ax, az] = points[i], [bx, bz] = points[(i + 1) % points.length], length = Math.hypot(bx - ax, bz - az);
  let nx = (bz - az) / length, nz = -(bx - ax) / length;
  const x = ax + (bx - ax) * t, z = az + (bz - az) * t;
  if (inside(points, x + nx * .3, z + nz * .3) === (points !== STAR)) { nx = -nx; nz = -nz; }
  return { x: x + nx * off, z: z + nz * off, turn: Math.atan2(nx, nz) };
}

// Furniture seen in the photos. Each spot is an estimate.
export const PLANTERS = [[10, .5], [44, .5], [61, .45], [71, .55], [25, .5]].map(([i, t]) => besideEdge(STAR, i, t, .62));
export const BENCHES = [[4, .5], [38, .6], [58, .5], [68, .5]].map(([i, t]) => besideEdge(STAR, i, t, .5));
export const BINS = [besideEdge(STAR, 58, .95, .42), besideEdge(STAR, 4, .1, .42)];
// Twin-head posts about 7 m high, standing in the beds.
export const POSTS = [[-151, 27], [-117.8, 45], [-134, 65.5], [-163, 46], [-137.5, 45]].map(([x, z]) => ({ x, z }));
