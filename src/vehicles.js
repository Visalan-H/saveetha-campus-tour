import * as THREE from 'three';
import { bikeBumpLift, bikeBumpPitch, bikeBumpRoll, carBrakeJerkPitch } from './bicycle.js';
import { gripArm } from './hands.js';
import { Parts, fittingsMaterial } from './loft.js';
import { bikePieces, BIKE_PIVOTS } from './bikes.js';
import { carPieces } from './cars.js';
import { pushOutOfObb } from './collision.js';
import { SEC_CAR_WHEELS } from './site.js';

// Parked motorcycles, scooters and cars that a visitor can take. Speeds and
// handling are chosen for the size of the campus and match no real model.
const TWO_WHEELER = {
  fade: 0.6, brake: 8, coast: 1.4, back: 1.2, grip: 7.5, lock: 0.6, turn: 6, lean: 0.95,
  radius: 0.42, reach: 0.55, kerb: 0.5, bounce: 0.7, side: -0.8, look: -0.33, follow: { distance: 4.1, height: 2.3 },
  box: { hu: 0.36, hv: 1, maxY: 1.1 }, stand: -0.11, motor: { idle: 34, top: 150, gears: [4, 7.5, 12, 20], volume: 0.16 },
};
const CAR = {
  name: 'car', cabin: true, cruise: 11, sprint: 18, push: 3.8, fade: 0.6, brake: 8, coast: 1.2, back: 3.5,
  // Tighter than a real car at walking pace, so every one can leave its bay.
  grip: 6, wheelbase: SEC_CAR_WHEELS.halfWheelbase * 2, lock: 1, turn: 4.5, lean: -0.1, wheel: 0.312,
  radius: 0.85, reach: 1.2, kerb: 1.4, bounce: 0.4, side: 1.4, look: -0.09, follow: { distance: 6.4, height: 2.6 },
  eye: { x: 0.36, y: 1.23, z: 0.13 }, lamps: { x: 0.62, r: 0.05, front: [0.6, 2], rear: [0.76, 2.06] }, box: { hu: 0.95, hv: 2.1, maxY: 1.55, noHeadHit: true }, stand: 0,
  // Seen from the driver's own seat, which `eye.x` moves to the right.
  seat: { pivots: { steer: [0, 0.86, 0.44], rake: 1.15 }, hip: { y: 0.6, z: 0.13 }, grip: { x: 0.17, y: 0.91, z: -0.42 }, foot: { y: 0.36, z: -0.55 }, tilt: 0.2, nod: -0.16, knees: 0.1 },
  motor: { idle: 26, top: 105, gears: [5, 9, 14, 22], volume: 0.11 },
};
export const VEHICLES = {
  motorcycle: {
    ...TWO_WHEELER, name: 'motorcycle', cruise: 11, sprint: 17, push: 4.4, wheelbase: 1.32, wheel: 0.3, eye: { x: 0, y: 1.49, z: 0.32 },
    lamps: { x: 0, r: 0.06, front: [0.88, 0.78], rear: [0.775, 0.91] },
    seat: { pivots: BIKE_PIVOTS.motorcycle, hip: { y: 0.923, z: 0.165 }, grip: { x: 0.3, y: 1.032, z: -0.345, sweep: 0.05 }, foot: { y: 0.343, z: 0.145 }, tilt: -0.34, nod: 0.31, knees: 0.34 },
  },
  scooter: {
    ...TWO_WHEELER, name: 'scooter', cruise: 9.5, sprint: 14, push: 3.6, wheelbase: 1.19, wheel: 0.225, eye: { x: 0, y: 1.48, z: 0.32 },
    lamps: { x: 0, r: 0.05, front: [0.98, 0.58], rear: [0.685, 0.91] },
    seat: { pivots: BIKE_PIVOTS.scooter, hip: { y: 0.903, z: 0.115 }, grip: { x: 0.285, y: 0.997, z: -0.395, sweep: 0.03 }, foot: { y: 0.33, z: -0.13 }, tilt: -0.32, nod: 0.29, knees: 0.06 },
  },
  hatch: CAR,
  saloon: CAR,
};

const HAND_REACH = 1.25;
export const parked = [];

// The collision box of a vehicle that stands at height `y` with its nose along
// `heading`, where 0 is -Z.
export function vehicleBox(kind, { x, y = 0, z, heading }) {
  const { box } = VEHICLES[kind];
  return { x, z, ux: Math.cos(heading), uz: -Math.sin(heading), ...box, maxY: y + box.maxY };
}

// Lists copy `index` of a NearbyDetail `set` as free to take. `box` is its entry
// among the obstacles. A vehicle in use keeps the box but gives it no height.
export function parkVehicle(kind, set, index, { x, z, heading, box }) {
  parked.push({ kind, spec: VEHICLES[kind], set, index, x, z, heading, box, color: set.places[index].color });
}

// The closest free vehicle within reach of someone on foot, or null.
export function vehicleNear({ x, z }, list = parked) {
  let best = null, nearest = HAND_REACH;
  for (const v of list) {
    const dx = x - v.x, dz = z - v.z;
    if (v.taken || dx * dx + dz * dz > 16) continue;
    const { ux, uz, hu, hv } = v.box, u = Math.abs(dx * ux + dz * uz) - hu, w = Math.abs(-dx * uz + dz * ux) - hv;
    const d = Math.hypot(Math.max(0, u), Math.max(0, w));
    if (d < nearest) [best, nearest] = [v, d];
  }
  return best;
}

// Moves `p` out of any parked vehicle it stands in.
export function clearOfVehicles(p, radius) {
  for (const { box } of parked) if (box.maxY > 0) pushOutOfObb(p, radius, box);
}

const add = (parent, meshes) => { for (const m of meshes) { m.receiveShadow = true; parent.add(m); } };

function bikeRig(kind) {
  const spec = VEHICLES[kind], { pieces, pivots, panel, needle } = bikePieces(kind), group = new THREE.Group(), body = new THREE.Group();
  // Shapes face +Z and riders face -Z.
  body.rotation.y = Math.PI;
  group.add(body);
  const at = {};
  for (const name of ['steer', 'front', 'rear', 'stand']) {
    at[name] = new THREE.Group();
    at[name].position.fromArray(pivots[name]);
    (name === 'front' ? at.steer : body).add(at[name]);
    add(at[name], pieces[name]);
  }
  add(body, pieces.frame);
  const arms = new Parts(), { grip } = spec.seat;
  for (const side of [-1, 1]) {
    gripArm(arms, {
      hand: [side * grip.x, grip.y, -grip.z], along: [1, 0, -side * grip.sweep / 0.12],
      elbow: [side * 0.36, grip.y - 0.175, -grip.z - 0.54], side, skin: '#b8835c', sleeve: '#f8fafc',
    });
  }
  const sleeves = new THREE.Mesh(arms.build(), fittingsMaterial());
  sleeves.position.copy(at.steer.position).negate();
  sleeves.visible = false;
  at.steer.add(panel, sleeves);
  at.front.position.sub(at.steer.position);
  const axis = new THREE.Vector3(0, Math.cos(pivots.rake), -Math.sin(pivots.rake));
  return {
    group,
    painted: [pieces.frame[0], pieces.steer[0]],
    update(ride) {
      group.rotation.set(ride.tilt + bikeBumpPitch(ride), ride.heading, ride.lean + bikeBumpRoll(ride), 'YXZ');
      at.steer.quaternion.setFromAxisAngle(axis, ride.steer);
      at.front.rotation.x = at.rear.rotation.x = ride.roll;
      at.stand.rotation.x = 1.35;
      needle.rotation.z = 2.2 - 4.4 * Math.min(1, Math.abs(ride.speed) * 3.6 / 100);
    },
    inside(on) { sleeves.visible = on; },
    spec,
  };
}

function carRig(kind) {
  const spec = VEHICLES[kind], { hull, wheels, cabin, arms, drive } = carPieces(kind), group = new THREE.Group();
  const chassis = new THREE.Group(), body = new THREE.Group();
  chassis.rotation.y = Math.PI;
  group.add(chassis);
  chassis.add(body, ...wheels.map(({ mesh, at }) => {
    mesh.position.fromArray(at);
    mesh.rotation.order = 'YXZ';
    mesh.receiveShadow = true;
    return mesh;
  }));
  add(body, hull);
  body.add(...cabin);

  // Active tail lights: bright red brake lamps and white reverse lamps flush with the rear bumper.
  const tailZ = kind === 'saloon' ? -1.965 : -1.87;
  const brakeGroup = new THREE.Group();
  const reverseGroup = new THREE.Group();
  const brakeMat = new THREE.MeshBasicMaterial({ color: 0xff1f1f });
  const brakeGlowMat = new THREE.MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: 0.42, depthWrite: false });
  const revMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  const lensGeo = new THREE.BoxGeometry(0.24, 0.085, 0.03);
  const glowGeo = new THREE.PlaneGeometry(0.42, 0.2);
  const revGeo = new THREE.BoxGeometry(0.11, 0.075, 0.03);
  for (const side of [-1, 1]) {
    const lens = new THREE.Mesh(lensGeo, brakeMat);
    lens.position.set(side * 0.62, 0.77, tailZ);
    const glow = new THREE.Mesh(glowGeo, brakeGlowMat);
    glow.position.set(side * 0.62, 0.77, tailZ - 0.025);
    glow.rotation.y = Math.PI;
    brakeGroup.add(lens, glow);
    const rev = new THREE.Mesh(revGeo, revMat);
    rev.position.set(side * 0.44, 0.76, tailZ);
    reverseGroup.add(rev);
  }
  brakeGroup.visible = reverseGroup.visible = false;
  body.add(brakeGroup, reverseGroup);

  return {
    group,
    painted: [hull[0]],
    update(ride) {
      group.rotation.set(ride.tilt + bikeBumpPitch(ride), ride.heading, 0, 'YXZ');
      // The body leans out of a bend, dips harder under braking, and settles with a halt jerk.
      const diveScale = ride.braking ? 0.0085 : 0.0055;
      const bodyPitch = -THREE.MathUtils.clamp(ride.surge * diveScale, -0.068, 0.032) + carBrakeJerkPitch(ride);
      body.rotation.set(bodyPitch, 0, -ride.lean, 'YXZ');
      brakeGroup.visible = Boolean(ride.braking);
      reverseGroup.visible = Boolean(ride.reversing);
      for (const { mesh, steers } of wheels) mesh.rotation.set(ride.roll, steers ? THREE.MathUtils.clamp(ride.steer, -0.62, 0.62) : 0, 0);
      drive(ride.steer, ride.speed);
    },
    inside(on) { arms.visible = on; },
    spec,
  };
}

const up = new THREE.Matrix4(), turn = new THREE.Quaternion(), tilt = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1), spot = new THREE.Vector3();

// Where a parked vehicle stands. Two-wheelers lean left onto their side stand.
export function standMatrix(kind, { x, y, z, heading }, lean = VEHICLES[kind].stand) {
  turn.setFromEuler(tilt.set(0, heading + Math.PI, lean, 'YXZ'));
  return up.compose(spot.set(x, y, z), turn, one);
}

// Hands out vehicles. One moving copy of each kind is built on first use.
export function createGarage(parent, { onChange } = {}) {
  const rigs = {};
  return {
    near: vehicleNear,
    clear: clearOfVehicles,
    take(v) {
      v.taken = true;
      v.set.take(v.index);
      v.box.maxY = -Infinity;
      const rig = rigs[v.kind] ??= (v.spec.cabin ? carRig : bikeRig)(v.kind);
      if (!rig.group.parent) parent.add(rig.group);
      for (const mesh of rig.painted) {
        mesh.setColorAt(0, v.color);
        mesh.instanceColor.needsUpdate = true;
      }
      onChange?.();
      return {
        group: rig.group,
        inside: rig.inside,
        update(x, y, z, ride) {
          rig.group.visible = true;
          rig.group.position.set(x, y + bikeBumpLift(ride), z);
          rig.update(ride);
        },
        park() { rig.group.visible = false; },
      };
    },
    leave(v, place) {
      v.taken = false;
      Object.assign(v, { x: place.x, z: place.z, heading: place.heading });
      Object.assign(v.box, vehicleBox(v.kind, place));
      v.set.put(v.index, standMatrix(v.kind, place));
      onChange?.();
    },
  };
}
