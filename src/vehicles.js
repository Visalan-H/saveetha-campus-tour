import * as THREE from 'three';
import { bikeBumpLift, bikeBumpPitch, bikeBumpRoll, bikeBraceLean, bikeFallRoll, bikeFallDrop, carBrakeJerkPitch, carCrashPitch, carCrashRoll } from './bicycle.js';
import { gripArm } from './hands.js';
import { Parts, fittingsMaterial } from './loft.js';
import { bikePieces, BIKE_PIVOTS } from './bikes.js';
import { carPieces } from './cars.js';
import { pushOutOfObb } from './collision.js';
import { BUS, BUS_BOX, SEC_CAR_WHEELS } from './site.js';
import { movingCoach } from './coach.js';
import { BUS_WHEEL } from './bus-cabin.js';

// Parked vehicles that a visitor can take. Speeds and
// handling are chosen for the size of the campus and match no real model.
const TWO_WHEELER = {
  fade: 0.6, brake: 8, coast: 5.6, drag: 1.1, back: 0.78, grip: 7.5, lock: 0.6, turn: 6, lean: 0.95,
  radius: 0.42, reach: 0.55, kerb: 0.5, bounce: 0.7, side: -0.8, look: -0.33, follow: { distance: 4.1, height: 2.3 },
  box: { hu: 0.36, hv: 1, maxY: 1.1 }, stand: -0.11, motor: { idle: 34, top: 150, gears: [4, 7.5, 12, 20], volume: 0.16 },
};
const CAR = {
  name: 'car', cabin: true, cruise: 11, sprint: 18, push: 3.8, fade: 0.6, brake: 8, coast: 6.8, drag: 1.2, back: 3.5,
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
  bus: {
    ...CAR, name: 'bus', cruise: 9, sprint: 13, push: 2.9, brake: 6, coast: 3, back: 2.5,
    wheelbase: BUS.halfWheelbase * 2, wheel: 0.5, lock: 0.88, turn: 3, grip: 4.5,
    box: BUS_BOX, radius: BUS_BOX.hu, reach: BUS_BOX.hv - BUS_BOX.hu, side: -BUS_BOX.hu - 0.55, door: -4.55,
    eye: { x: -BUS_WHEEL.x, y: 2.32, z: -4.13 }, look: -0.27, cabFov: 70, follow: { distance: 12, height: 4.8 },
    rearView: { height: 2.65, back: BUS_BOX.hv + 0.1 },
    seat: { ...CAR.seat, pivots: { steer: [0, BUS_WHEEL.y, BUS_WHEEL.z], rake: Math.PI / 2 - BUS_WHEEL.tilt }, hip: { y: 1.53, z: -4.2 },
      grip: { x: BUS_WHEEL.radius, y: BUS_WHEEL.y, z: -BUS_WHEEL.z }, foot: { y: 1.1, z: -4.72 } },
    lamps: { x: 0.94, r: 0.08, front: [0.89, BUS_BOX.hv], rear: [1.05, BUS_BOX.hv] },
    motor: { idle: 23, top: 66, gears: [3, 6, 9, 14], volume: 0.2, diesel: true },
  },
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
    if (v.taken || dx * dx + dz * dz > (v.box.hu + v.box.hv + HAND_REACH) ** 2) continue;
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
  const spec = VEHICLES[kind], { pieces, pivots, panel, needle, mirrors, mirrorMat } = bikePieces(kind), group = new THREE.Group(), body = new THREE.Group();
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
  at.steer.add(panel, sleeves, mirrors);
  at.front.position.sub(at.steer.position);
  const axis = new THREE.Vector3(0, Math.cos(pivots.rake), -Math.sin(pivots.rake));
  return {
    group,
    painted: [pieces.frame[0], pieces.steer[0]],
    mirrorMat,
    update(ride) {
      const roll = ride.fallen ? bikeFallRoll(ride) : ride.lean + bikeBumpRoll(ride) + bikeBraceLean(ride);
      group.rotation.set(ride.tilt + bikeBumpPitch(ride), ride.heading, roll, 'YXZ');
      at.steer.quaternion.setFromAxisAngle(axis, ride.steer);
      at.front.rotation.x = at.rear.rotation.x = ride.roll;
      at.stand.rotation.x = 1.35;
      needle.rotation.z = 2.2 - 4.4 * Math.min(1, Math.abs(ride.speed) * 3.6 / 100);
    },
    inside(on) { sleeves.visible = on; if (mirrors) mirrors.visible = on; },
    spec,
  };
}

function carRig(kind) {
  const spec = VEHICLES[kind], { hull, wheels, wingMirrors, cabin, arms, driverBody, setDriverGender, mirrors, mirrorMat, gps, drive } = carPieces(kind), group = new THREE.Group();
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
  if (wingMirrors) body.add(wingMirrors.L.pivot, wingMirrors.R.pivot);
  const mirrorFlight = { L: { broken: false, t: 0 }, R: { broken: false, t: 0 } };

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

  // Clone the painted shell geometry so dents only deform the driven car, never parked cars of the same model.
  hull[0].geometry = hull[0].geometry.clone();
  const shellPos = hull[0].geometry.attributes.position;
  const basePos = new Float32Array(shellPos.array);
  let appliedFront = 0, appliedRear = 0;
  function applyDents(frontDamage, rearDamage) {
    if (Math.abs(frontDamage - appliedFront) < 0.004 && Math.abs(rearDamage - appliedRear) < 0.004) return;
    appliedFront = frontDamage;
    appliedRear = rearDamage;
    const total = Math.min(1, frontDamage + rearDamage);
    const arr = shellPos.array;
    if (total <= 0.004) {
      arr.set(basePos);
      shellPos.needsUpdate = true;
      return;
    }
    for (let i = 0; i < arr.length; i += 3) {
      const bx = basePos[i], by = basePos[i + 1], bz = basePos[i + 2];
      let x = bx, y = by, z = bz;
      // Front bumper, nose and fenders crumple inward only from front impacts.
      if (frontDamage > 0.004 && bz > 1.05 && by < 0.94) {
        const frontW = THREE.MathUtils.smoothstep(bz, 1.05, 1.84);
        const ripple = Math.sin(bx * 11.5 + by * 7.2) * 0.55 + Math.cos(bx * 19.3 - bz * 9.4) * 0.45;
        z -= frontW * frontDamage * (0.14 + 0.06 * Math.abs(ripple));
        y += frontW * frontDamage * ripple * 0.032;
        x += frontW * frontDamage * ripple * 0.025 * Math.sign(bx || 1);
      }
      // Rear bumper and tail crumple inward from rear impacts.
      if (rearDamage > 0.004 && bz < -1.15 && by < 0.96) {
        const rearW = THREE.MathUtils.smoothstep(-bz, 1.15, 1.88);
        const ripple = Math.sin(bx * 10.8 + by * 7.8) * 0.55 + Math.cos(bx * 18.1 + bz * 8.6) * 0.45;
        z += rearW * rearDamage * (0.14 + 0.06 * Math.abs(ripple));
        y += rearW * rearDamage * ripple * 0.03;
        x += rearW * rearDamage * ripple * 0.024 * Math.sign(bx || 1);
      }
      // At heavier total damage, add side-panel dents along the flanks.
      if (total > 0.42 && Math.abs(bx) > 0.72 && by > 0.25 && by < 0.9 && bz > -1.35 && bz < 1.35) {
        const sideD = (total - 0.42) / 0.58;
        const dent = Math.max(0, Math.sin(bz * 5.2 + by * 6.4) * Math.cos(bz * 2.9));
        x -= Math.sign(bx) * sideD * dent * 0.055;
      }
      arr[i] = x;
      arr[i + 1] = y;
      arr[i + 2] = z;
    }
    shellPos.needsUpdate = true;
  }

  // Articulated front hood and rear boot lid; front hits pop the hood, rear hits pop the boot.
  const hoodMat = new THREE.MeshStandardMaterial({ roughness: 0.34, metalness: 0.22 });
  const bayMat = new THREE.MeshStandardMaterial({ color: 0x1a1d20, roughness: 0.9, metalness: 0.15 });
  const hoodPivot = new THREE.Group();
  hoodPivot.position.set(0, 0.9, 1.04);
  hoodPivot.visible = false;
  const hoodPanel = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.026, 0.72), hoodMat);
  hoodPanel.position.set(0, 0.005, 0.36);
  hoodPanel.rotation.x = 0.095;
  hoodPivot.add(hoodPanel);
  const engineBay = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.05, 0.66), bayMat);
  engineBay.position.set(0, 0.85, 1.4);
  engineBay.visible = false;
  const bootPivot = new THREE.Group();
  bootPivot.position.set(0, 0.9, kind === 'saloon' ? -1.36 : -1.48);
  bootPivot.visible = false;
  const bootLen = kind === 'saloon' ? 0.54 : 0.36;
  const bootPanel = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.026, bootLen), hoodMat);
  bootPanel.position.set(0, 0.005, -bootLen * 0.5);
  bootPanel.rotation.x = -0.1;
  bootPivot.add(bootPanel);
  const bootBay = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.05, bootLen * 0.9), bayMat);
  bootBay.position.set(0, 0.84, bootPivot.position.z - bootLen * 0.5);
  bootBay.visible = false;
  const sootMat = new THREE.MeshBasicMaterial({ color: 0x0b0c0e, transparent: true, opacity: 0.72, depthWrite: false });
  const sootPatch = new THREE.Mesh(new THREE.PlaneGeometry(1.18, 0.56), sootMat);
  sootPatch.rotation.x = -Math.PI / 2;
  sootPatch.position.set(0, 0.885, 1.46);
  sootPatch.visible = false;
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xff5a14, transparent: true, opacity: 0, depthWrite: false });
  const fireGlow = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.42), glowMat);
  fireGlow.rotation.x = -Math.PI / 2;
  fireGlow.position.set(0, 0.892, 1.46);
  fireGlow.visible = false;
  body.add(hoodPivot, engineBay, bootPivot, bootBay, sootPatch, fireGlow);

  // Pooled engine smoke puffs, cartoon fireballs, and radial sparks bursting from under the front hood.
  const smokeGroup = new THREE.Group();
  smokeGroup.position.set(0, 0.88, 1.52);
  smokeGroup.visible = false;
  const smokeGeo = new THREE.IcosahedronGeometry(0.18, 1);
  const smokeMat = new THREE.MeshBasicMaterial({ color: 0xcbd5e1, transparent: true, opacity: 0.45, depthWrite: false });
  const puffs = Array.from({ length: 24 }, (_, i) => {
    const m = new THREE.Mesh(smokeGeo, smokeMat);
    const angle = (i / 24) * Math.PI * 2 + (i % 3) * 0.37;
    const radial = 0.45 + (i % 4) * 0.22;
    m.userData = {
      phase: i / 24,
      lightPhase: i / 14,
      driftX: Math.sin(i * 2.3) * 0.22,
      driftZ: Math.cos(i * 1.9) * 0.16,
      dirX: Math.cos(angle) * radial,
      dirZ: Math.sin(angle) * radial * 0.82,
      baseX: Math.cos(angle) * 0.36,
      baseZ: Math.sin(angle) * 0.24,
      loft: 0.75 + (i % 5) * 0.16,
    };
    smokeGroup.add(m);
    return m;
  });
  const emberGroup = new THREE.Group();
  emberGroup.position.set(0, 0.9, 1.5);
  emberGroup.visible = false;
  const fireballGeo = new THREE.IcosahedronGeometry(0.22, 1);
  const fireballMats = [0xff3b14, 0xff8c1a, 0xffe047].map((color) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.92, depthWrite: false }));
  const fireballs = Array.from({ length: 8 }, (_, i) => {
    const m = new THREE.Mesh(fireballGeo, fireballMats[i % fireballMats.length]);
    m.renderOrder = 1;
    const angle = (i / 8) * Math.PI * 2 + 0.25;
    m.userData = { phase: i / 8, dirX: Math.cos(angle), dirZ: Math.sin(angle) * 0.85, loft: 0.65 + (i % 3) * 0.22 };
    emberGroup.add(m);
    return m;
  });
  const emberGeo = new THREE.OctahedronGeometry(0.075, 0);
  const emberMat = new THREE.MeshBasicMaterial({ color: 0xffc83d, transparent: true, opacity: 0.95, depthWrite: false });
  const embers = Array.from({ length: 12 }, (_, i) => {
    const m = new THREE.Mesh(emberGeo, emberMat);
    m.renderOrder = 1;
    const angle = (i / 12) * Math.PI * 2 + 0.15;
    m.userData = { phase: i / 12, dirX: Math.cos(angle), dirZ: Math.sin(angle) * 0.9, arc: 0.95 + (i % 4) * 0.22 };
    emberGroup.add(m);
    return m;
  });
  body.add(smokeGroup, emberGroup);
  let smokeClock = 0;

  return {
    group,
    painted: [hull[0], ...(wingMirrors ? [wingMirrors.L.cap, wingMirrors.R.cap] : [])],
    hoodMat,
    update(ride, dt = 1 / 60) {
      group.rotation.set(ride.tilt + bikeBumpPitch(ride) + carCrashPitch(ride), ride.heading, carCrashRoll(ride), 'YXZ');
      // The body leans out of a bend, dips harder under braking, and settles with a halt jerk.
      const diveScale = ride.braking ? 0.0085 : 0.0055;
      const bodyPitch = -THREE.MathUtils.clamp(ride.surge * diveScale, -0.068, 0.032) + carBrakeJerkPitch(ride);
      body.rotation.set(bodyPitch, 0, -ride.lean, 'YXZ');
      brakeGroup.visible = Boolean(ride.braking);
      reverseGroup.visible = Boolean(ride.reversing);
      for (const { mesh, steers } of wheels) mesh.rotation.set(ride.roll, steers ? THREE.MathUtils.clamp(ride.steer, -0.62, 0.62) : 0, 0);
      drive(ride.steer, ride.speed, ride);

      applyDents(ride.frontDamage || 0, ride.rearDamage || 0);
      const flare = ride.stallFlare || 0;
      const popped = (ride.hoodAngle || 0) > 0.015;
      hoodPivot.visible = engineBay.visible = popped;
      const bootPopped = (ride.bootAngle || 0) > 0.015;
      bootPivot.visible = bootBay.visible = bootPopped;
      sootPatch.visible = Boolean(ride.stalled) && popped;
      if (sootPatch.visible) sootMat.opacity = 0.84 + flare * 0.14;
      if (popped) {
        const rattle = ride.stalled ? Math.sin(smokeClock * (18 + flare * 20)) * (0.012 + flare * 0.025) : 0;
        hoodPivot.rotation.x = -(ride.hoodAngle + rattle);
      }
      if (bootPopped) {
        const rattle = ride.stalled ? Math.sin(smokeClock * (15 + flare * 16)) * (0.01 + flare * 0.02) : 0;
        bootPivot.rotation.x = ride.bootAngle + rattle;
      }

      const smoke = ride.smokeLevel || 0;
      smokeGroup.visible = smoke > 0.02;
      if (smokeGroup.visible) {
        smokeClock += Math.max(0, dt) * (0.7 + smoke * 0.85 + flare * 1.15);
        // Once stalled, keep a wide, billowy cartoon soot cloud permanently; cranking blows it wider with fireballs.
        const stalled = Boolean(ride.stalled);
        const shade = stalled ? 0.065 : THREE.MathUtils.lerp(0.84, 0.2, Math.min(1, ride.damage * 1.05)) * (1 - flare * 0.68);
        smokeMat.color.setRGB(shade + flare * 0.11, shade + flare * 0.03, shade + (stalled ? 0 : 0.03 * (1 - ride.damage) * (1 - flare)));
        smokeMat.opacity = stalled ? Math.min(0.95, 0.86 + flare * 0.09) : Math.min(0.86, smoke * 0.62 + flare * 0.24);
        const speedBack = THREE.MathUtils.clamp(ride.speed * 0.03, -0.22, 0.36);
        const wide = 1.15 + flare * 0.65;
        for (let i = 0; i < puffs.length; i++) {
          const p = puffs[i];
          const active = stalled || i < 14;
          p.visible = active;
          if (!active) continue;
          const { phase, lightPhase, driftX, driftZ, dirX, dirZ, baseX, baseZ, loft } = p.userData;
          if (stalled) {
            const u = (smokeClock + phase) % 1;
            const burst = Math.pow(u, 0.55);
            const dome = Math.sin(u * Math.PI);
            const backBase = baseZ < 0 ? baseZ * 0.35 : baseZ;
            const backDir = dirZ < 0 ? dirZ * 0.32 : dirZ;
            p.position.set(
              baseX + dirX * burst * wide,
              0.05 + burst * (0.85 + smoke * 0.75 + flare * 0.65) * loft,
              backBase + backDir * burst * wide - speedBack * u,
            );
            p.scale.setScalar((0.75 + dome * 1.65 + u * 0.45) * (1 + flare * 0.42));
          } else {
            const u = (smokeClock + lightPhase) % 1;
            const backDrift = driftZ < 0 ? driftZ * 0.55 : driftZ;
            p.position.set(
              driftX * u * 1.35,
              u * (0.85 + smoke * 0.85),
              backDrift * u - speedBack * u,
            );
            p.scale.setScalar((0.4 + u * 1.38) * (0.58 + smoke * 0.55));
          }
        }
      }

      // Bend articulated wing mirrors on side scrapes; tumble and detach when broken (damage >= 1).
      if (wingMirrors) {
        for (const [key, dmg, jolt] of [['L', ride.mirrorL || 0, ride.mirrorJoltL || 0], ['R', ride.mirrorR || 0, ride.mirrorJoltR || 0]]) {
          const m = wingMirrors[key], fl = mirrorFlight[key], s = m.sign;
          if (dmg < 1) {
            fl.broken = false;
            fl.t = 0;
            m.pivot.visible = true;
            m.pivot.position.fromArray(m.home);
            const wobble = jolt > 0 ? Math.sin((1 - jolt / 0.38) * Math.PI * 3) * (jolt / 0.38) * 0.28 : 0;
            m.pivot.rotation.set(dmg * 0.24, s * (dmg * 1.18 + wobble), -s * dmg * 0.34);
          } else {
            if (!fl.broken) {
              fl.broken = true;
              fl.t = jolt > 0 ? 0.001 : 1;
            }
            if (fl.t < 0.85) {
              fl.t += Math.max(0, dt);
              const t = fl.t;
              m.pivot.visible = true;
              m.pivot.position.set(m.home[0] + s * (0.28 * t), m.home[1] + 0.55 * t - 2.4 * t * t, m.home[2] - 1.8 * t);
              m.pivot.rotation.set(t * 7, s * (1.2 + t * 9), -s * t * 6);
            } else {
              m.pivot.visible = false;
            }
          }
        }
      }

      // Trying to drive a stalled car pops a wide, cartoony small-explosion burst of fireballs and sparks.
      const fiery = Boolean(ride.stalled) && flare > 0.04;
      fireGlow.visible = emberGroup.visible = fiery;
      if (fiery) {
        const pulse = 0.72 + 0.28 * Math.sin(smokeClock * 26);
        glowMat.opacity = flare * 0.82 * pulse;
        emberMat.opacity = Math.min(0.98, flare * 0.98);
        for (let i = 0; i < fireballMats.length; i++) fireballMats[i].opacity = Math.min(0.95, flare * 0.92);
        for (const fb of fireballs) {
          const { phase, dirX, dirZ, loft } = fb.userData;
          const u = (smokeClock * 1.45 + phase) % 1;
          const pop = Math.sin(u * Math.PI);
          const r = Math.pow(u, 0.5) * (0.72 + flare * 0.45);
          const backDir = dirZ < 0 ? dirZ * 0.45 : dirZ;
          fb.position.set(dirX * r, 0.08 + pop * (0.62 + flare * 0.45) * loft, backDir * r);
          fb.scale.setScalar(Math.max(0.15, (0.55 + pop * 1.45) * (0.8 + flare * 0.45)));
          fb.rotation.set(u * 4, u * 5, u * 3);
        }
        for (const e of embers) {
          const { phase, dirX, dirZ, arc } = e.userData;
          const u = (smokeClock * 1.9 + phase) % 1;
          const r = Math.pow(u, 0.65) * (0.95 + flare * 0.55);
          const backDir = dirZ < 0 ? dirZ * 0.45 : dirZ;
          e.position.set(dirX * r, 0.1 + u * (1.25 + flare * 0.65) * arc - 1.35 * u * u, backDir * r);
          e.scale.setScalar(Math.max(0.18, (1 - u * 0.72) * (0.85 + flare * 0.85)));
          e.rotation.set(u * 9, u * 7, 0);
        }
      }
    },
    inside(on) {
      arms.visible = on;
      if (driverBody) driverBody.visible = on;
      if (mirrors) mirrors.visible = on;
      if (wingMirrors) {
        wingMirrors.L.live.visible = on;
        wingMirrors.R.live.visible = on;
      }
    },
    setDriverGender,
    mirrorMat,
    gps,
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
  const rigOf = (kind) => {
    if (rigs[kind]) return rigs[kind];
    const rig = rigs[kind] = kind === 'bus' ? movingCoach(parent) : VEHICLES[kind].cabin ? carRig(kind) : bikeRig(kind);
    rig.group.visible = false;
    parent.add(rig.group);
    return rig;
  };
  const paint = ({ painted, hoodMat }, color) => {
    for (const mesh of painted) {
      mesh.setColorAt(0, color);
      mesh.instanceColor.needsUpdate = true;
    }
    hoodMat?.color.copy(color);
  };
  return {
    // Builds the moving copies before anyone asks for one, out of sight.
    async prepare(pause) {
      for (const kind of new Set(parked.map((v) => v.kind))) {
        await pause();
        if (!rigs[kind]) paint(rigOf(kind), parked.find((v) => v.kind === kind).color);
      }
      return Object.values(rigs);
    },
    near: vehicleNear,
    clear: clearOfVehicles,
    take(v) {
      v.taken = true;
      v.set.take(v.index);
      v.box.maxY = -Infinity;
      const rig = rigOf(v.kind);
      rig.take?.(v.box);
      paint(rig, v.color);
      onChange?.();
      return {
        group: rig.group,
        inside: rig.inside,
        door: rig.door,
        setDriverGender: rig.setDriverGender,
        mirrorMat: rig.mirrorMat,
        gps: rig.gps,
        update(x, y, z, ride, dt) {
          rig.group.visible = true;
          rig.group.position.set(x, y + bikeBumpLift(ride) + bikeFallDrop(ride), z);
          rig.update(ride, dt);
        },
        park() {
          rig.group.visible = false;
          rig.door?.(0);
        },
      };
    },
    leave(v, place) {
      v.taken = false;
      Object.assign(v, { x: place.x, z: place.z, heading: place.heading });
      Object.assign(v.box, vehicleBox(v.kind, place));
      const matrix = standMatrix(v.kind, place);
      v.set.put(v.index, matrix);
      rigs[v.kind]?.leave?.(matrix);
      onChange?.();
    },
  };
}
