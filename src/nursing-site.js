// Layout of the campus corner between the College of Nursing, the star garden and the
// hospital. It follows satellite imagery, night photos of December 2026 and public walk
// films. The tour's front road and car park stand a few metres off the real ones, so the
// shop road is bent to fit between them. Every size and spot is an estimate.

// The shop road leaves the west end of the front road and curves to the hospital drive.
export const SHOP_ROAD = { half: 3.6, line: [[-212, 102], [-200, 158], [-195, 174], [-186, 182], [-161, 184]] };
// The lane from the same junction to the porch of the College of Nursing.
export const PORCH_LANE = { half: 2.8, line: [[-212, 102], [-211, 84], [-211, 62]] };

// Frame of the straight part of the shop road: `s` metres from the junction towards the
// hospital and `w` metres west of the middle of the road.
const [from, to] = SHOP_ROAD.line, length = Math.hypot(to[0] - from[0], to[1] - from[1]);
export const ROW = { ux: (to[0] - from[0]) / length, uz: (to[1] - from[1]) / length };
export const rowPoint = (s, w) => ({ x: from[0] + ROW.ux * s - ROW.uz * w, z: from[1] + ROW.uz * s + ROW.ux * w });
// Rotation about y that turns local +z along the road and local -x to the west.
export const ROW_TURN = Math.atan2(ROW.ux, ROW.uz);
export const rowBox = (s0, s1, w0, w1) => ({ ...rowPoint((s0 + s1) / 2, (w0 + w1) / 2), hu: (s1 - s0) / 2, hv: (w1 - w0) / 2, ux: ROW.ux, uz: ROW.uz });

// The gate stands across the road just south of the junction.
export const GATE_S = 9;
// Tall sheds, with the low white shops along their road side.
export const NALLI = { shed: [11, 36, 14, 42], porch: [15.5, 23.5, 8, 14] };
export const SHOPS = { shed: [39, 61, 14, 42], blueShed: [64, 84, 13, 41], msquare: [25, 34, 8, 14], veera: [43, 50.5, 8, 14], xerox: [50.5, 55, 8, 14] };

// The shed faces east to the porch lane, so `w` runs north to south.
export const ANANYA = { x: -217.2, z: 85.6, w: 6, d: 3 };
export const POLE = { x: -216.4, z: 94 };

// Outer edge of the college, clockwise from its north-west end. The west end lies outside the walk area.
export const COLLEGE = [
  [-265.8, 19.7], [-252, 20.2], [-238, 22.3], [-228, 28], [-221.5, 36.5], [-219.8, 45], [-221.8, 53], [-228, 59.5], [-236, 63.5],
  [-241, 68.5], [-240, 73.5], [-235, 75], [-229.5, 73.5], [-219.7, 82], [-226, 86.8], [-234, 89.6], [-242.5, 89.8], [-265.8, 96],
];
export const PORCH = { x: -220.8, z: 68 };

export const CHAIR_COURT = { x0: -205, x1: -182, z0: 34, z1: 92 };
export const BENCH_WALK = { x0: -205, x1: -112, z0: 92.6, z1: 97.4 };
// The west end of the car park, taken over by two-wheelers.
export const BIKE_YARD = { x0: -190, x1: -179, z0: 125, z1: 166 };

const inRect = ({ x0, x1, z0, z1 }, x, z, pad) => x > x0 - pad && x < x1 + pad && z > z0 - pad && z < z1 + pad;
const nearLine = ({ line, half }, x, z, pad) => line.slice(1).some(([bx, bz], i) => {
  const [ax, az] = line[i], vx = bx - ax, vz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz)));
  return Math.hypot(x - ax - vx * t, z - az - vz * t) < half + pad;
});
const inBox = ({ x, z, hu, hv, ux, uz }, px, pz, pad) => {
  const dx = px - x, dz = pz - z;
  return Math.abs(dx * ux + dz * uz) < hu + pad && Math.abs(dz * ux - dx * uz) < hv + pad;
};
const inside = (points, x, z) => points.reduce((odd, [ax, az], i) => {
  const [bx, bz] = points.at(i - 1);
  return az > z !== bz > z && x < (bx - ax) * (z - az) / (bz - az) + ax ? !odd : odd;
}, false);

export const onShopRoad = (x, z, pad = 0) => x < -150 && x > -225 && (nearLine(SHOP_ROAD, x, z, pad) || nearLine(PORCH_LANE, x, z, pad));
export const onNursingPaving = (x, z, pad = 0) => x < -110 && x > -230 && (onShopRoad(x, z, pad) || inRect(CHAIR_COURT, x, z, pad) || inRect(BENCH_WALK, x, z, pad));

export const ROW_BOXES = [NALLI.shed, NALLI.porch, ...Object.values(SHOPS)].map((b) => rowBox(...b));
// Ground where the seeded plants give way. This corner brings its own.
export function onNursingSide(x, z, pad = 0) {
  if (x > -110 || x < -270 || z < 15 || z > 200) return false;
  return onNursingPaving(x, z, pad) || inRect(BIKE_YARD, x, z, pad) || inside(COLLEGE, x, z) || nearLine({ line: [...COLLEGE, COLLEGE[0]], half: 1.5 }, x, z, pad) ||
    Math.hypot(x - PORCH.x, z - PORCH.z) < 8 + pad || Math.hypot(x - ANANYA.x, z - ANANYA.z) < 5 + pad || ROW_BOXES.some((b) => inBox(b, x, z, 2 + pad));
}
