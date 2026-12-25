import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// Round plastic tables in yellow and white, each with four moulded armchairs. Asked for by
// a contributor on 25 December 2026 with a catalogue picture of the shape. No campus
// photo shows them. Sizes are scaled for adults.
export const ROUND_TABLE = { r: .6, top: .75, chairs: 4, reach: .83, seat: .46, half: .22 };

const flat = (g) => (g.index ? g.toNonIndexed() : g);
const leg = (from, to, r0, r1) => {
  const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), d = b.clone().sub(a);
  return new THREE.CylinderGeometry(r1, r0, d.length(), 10)
    .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()))
    .translate(...a.lerp(b, .5).toArray());
};

// Tables on the strip beside Tree Canteen, in canteen coordinates.
export const STRIP_TABLES = [-10, -3, 4, 11].map((z) => ({ x: 14.35, z }));

// Where the chairs stand around a table, with the way each one faces.
const chairSpots = Array.from({ length: ROUND_TABLE.chairs }, (_, i) => {
  const a = Math.PI / 4 + i * 2 * Math.PI / ROUND_TABLE.chairs, nx = Math.cos(a), nz = Math.sin(a);
  return { x: nx * ROUND_TABLE.reach, z: nz * ROUND_TABLE.reach, faceX: -nx, faceZ: -nz };
});

// Shapes that stop a walker and seats to sit on, for a table at x, z on the footprint f.
export function roundTableColliders(f, { x, z }) {
  const { r, top, seat, half } = ROUND_TABLE, obbs = [];
  const world = (a, b) => ({ x: f.x + a * f.ux - b * f.uz, z: f.z + a * f.uz + b * f.ux });
  for (const c of chairSpots) {
    const faceX = c.faceX * f.ux - c.faceZ * f.uz, faceZ = c.faceX * f.uz + c.faceZ * f.ux, side = { ux: -faceZ, uz: faceX };
    // Shallower than the seat, so that people sit against the back and clear of the table.
    obbs.push({ ...world(x + c.x, z + c.z), hu: half, hv: .09, ...side, maxY: seat, surface: true, seat: { faceX, faceZ } });
    const back = half + .06;
    obbs.push({ ...world(x + c.x - c.faceX * back, z + c.z - c.faceZ * back), hu: .2, hv: .03, ...side, minY: seat, maxY: seat + .39 });
  }
  return { circles: [{ ...world(x, z), r, maxY: top, surface: true }], obbs };
}

// The parts of one chair, facing +z, as [colour, geometry].
function chair() {
  const { seat, half } = ROUND_TABLE, parts = [];
  // The seat tips back a little. It is a yellow square inside a white border.
  const tip = (g) => g.translate(0, -seat, 0).rotateX(-.07).translate(0, seat, 0);
  parts.push(['milk', tip(new RoundedBoxGeometry(half * 2, .035, half * 2, 2, .016).translate(0, seat - .0175, 0))]);
  parts.push(['sunny', tip(new RoundedBoxGeometry(half * 2 - .07, .014, half * 2 - .07, 2, .006).translate(0, seat - .002, 0))]);
  // A skirt under the seat stiffens the shell.
  parts.push(['sunny', tip(new THREE.BoxGeometry(half * 2 - .05, .05, .02).translate(0, seat - .05, half - .03))]);
  for (const s of [-1, 1]) parts.push(['sunny', tip(new THREE.BoxGeometry(.02, .05, half * 2 - .05).translate(s * (half - .03), seat - .05, 0))]);
  // The back leans out and carries a slot for lifting the chair.
  const shape = new THREE.Shape(), w = .2, h = .4, r = .08;
  shape.moveTo(-w + .03, 0);
  shape.lineTo(w - .03, 0);
  shape.lineTo(w, h - r);
  shape.quadraticCurveTo(w, h, w - r, h);
  shape.lineTo(-w + r, h);
  shape.quadraticCurveTo(-w, h, -w, h - r);
  shape.closePath();
  const slot = new THREE.Path();
  slot.absarc(-.06, h - .085, .02, Math.PI / 2, Math.PI * 1.5, false);
  slot.absarc(.06, h - .085, .02, -Math.PI / 2, Math.PI / 2, false);
  slot.closePath();
  shape.holes.push(slot);
  parts.push(['sunny', new THREE.ExtrudeGeometry(shape, { depth: .022, bevelEnabled: true, bevelThickness: .006, bevelSize: .006, bevelSegments: 1, curveSegments: 5 })
    .translate(0, 0, -.011).rotateX(-.3).translate(0, seat - .025, -half + .02)]);
  for (const s of [-1, 1]) for (const front of [-1, 1]) {
    parts.push(['sunny', leg([s * (half + .015), 0, front * (half + .02)], [s * (half - .045), seat - .03, front * (half - .05)], .015, .021)]);
  }
  // Armrests in yellow with a white border, low enough to slide under the table top.
  for (const s of [-1, 1]) {
    const x = s * (half + .035), y = seat + .19;
    parts.push(['milk', new RoundedBoxGeometry(.074, .022, .41, 2, .01).translate(x, y, -.07)]);
    parts.push(['sunny', new RoundedBoxGeometry(.048, .012, .384, 2, .005).translate(x, y + .009, -.07)]);
    parts.push(['sunny', leg([s * (half - .015), seat - .03, .13], [x, y - .008, .095], .019, .015)]);
  }
  return parts;
}

// Every part of one set, centred on the table, as [colour, geometry].
export function roundTableSet() {
  const { r, top } = ROUND_TABLE, parts = [];
  const rim = [[0, top - .05], [r - .03, top - .05], [r - .005, top - .04], [r, top - .022], [r - .006, top - .006], [r - .02, top], [r - .045, top]];
  parts.push(['milk', new THREE.LatheGeometry(rim.map(([x, y]) => new THREE.Vector2(x, y)), 40)]);
  parts.push(['sunny', new THREE.CylinderGeometry(r - .04, r - .04, .012, 40).translate(0, top - .004, 0)]);
  for (let i = 0; i < 4; i++) {
    const c = Math.cos(i * Math.PI / 2), s = Math.sin(i * Math.PI / 2);
    parts.push(['sunny', leg([c * .5, 0, s * .5], [c * .43, top - .045, s * .43], .026, .034)]);
  }
  for (const { x, z, faceX, faceZ } of chairSpots) {
    for (const [colour, g] of chair()) parts.push([colour, g.rotateY(Math.atan2(faceX, faceZ)).translate(x, 0, z)]);
  }
  return parts.map(([colour, g]) => [colour, flat(g)]);
}
