import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { Color, PerspectiveCamera, Scene } from 'three';
import { BICYCLE, newRide, stepRide, carBrakeJerkPitch, carTelemetry, triggerCarCrash, triggerMirrorHit, triggerBikeBrace, triggerBikeFall, bikeBraceLean, bikeFallRoll, bikeFallDrop, carCrashPitch, carCrashShake } from '../src/bicycle.js';
import { WalkControls } from '../src/walk.js';
import { moveAndDetect, moveLongAndDetect } from '../src/collision.js';
import { rng } from '../src/rng.js';
import { BOUND, bikeSlots, LOT, lotPoint, PARKING, busBays, divider, secBikes, secCars, treeBeds } from '../src/site.js';
import { carSurfaceAt, createDriftEffects } from '../src/car-drift.js';
import { createGarage, parkVehicle, vehicleBox, vehicleNear, VEHICLES } from '../src/vehicles.js';
import { carPieces } from '../src/cars.js';
import { bikePieces } from '../src/bikes.js';
import { NIGHT } from '../src/materials.js';
import { createCampusMap } from '../src/map.js';
import { DRIVER_START } from './browserstack.mjs';

const EXIT_DISTANCE = 15;
const MAX_REVERSALS = 2;
const STEP = 0.25;
const POSITION_CELL = STEP;
const GRID_WIDTH = 2 * Math.ceil((EXIT_DISTANCE + STEP) / POSITION_CELL) + 1;
const HEADING_CELLS = 48;
const FULL_TURN = 2 * Math.PI;
const DIRECTIONS = [1, -1];

function parkedCarSpots() {
  const random = rng(253);
  return secCars.map(({ x, z, facing, turn }, index) => {
    const kind = index % 3 === 1 ? 'hatch' : 'saloon';
    const heading = (facing > 0 ? Math.PI : 0) + (random() - 0.5) * 0.06 - turn;
    // parkCars also draws an X offset and a paint colour for each car.
    random();
    random();
    return { x, z, heading, kind, label: `car ${index + 1}` };
  });
}

function parkedBikeSpots() {
  const random = rng(515);
  // The bus-side row uses the same random sequence before the court row.
  for (const _ of bikeSlots()) {
    if (random() < 0.24) continue;
    for (let draw = 0; draw < 4; draw++) random();
  }
  return secBikes.map(({ x, z }, index) => {
    const kind = random() < 0.38 ? 'scooter' : 'motorcycle';
    const heading = (random() - 0.5) * 0.26 - LOT.turn;
    random();
    return { x, z, heading, kind, label: `two-wheeler ${index + 1}` };
  });
}

const cars = parkedCarSpots();
const bikes = parkedBikeSpots();
const parked = [...cars, ...bikes].map((spot) => ({ spot, box: vehicleBox(spot.kind, spot) }));

function openWorld(obbs = []) {
  return { circles: [], boxes: [], obbs, arcs: [], polygons: [], foliage: [], bound: BOUND };
}

function parkingObstacles(start, reach, radius) {
  const boxes = [...busBays, ...treeBeds, divider, ...parked.filter(({ spot }) => spot !== start).map(({ box }) => box)];
  return boxes.filter(({ x, z, hu, hv }) =>
    Math.hypot(x - start.x, z - start.z) <= EXIT_DISTANCE + STEP + reach + radius + Math.hypot(hu, hv));
}

function stateKey({ x, z, heading, direction }, start) {
  const ix = Math.round((x - start.x) / POSITION_CELL);
  const iz = Math.round((z - start.z) / POSITION_CELL);
  const angle = Math.round(heading / FULL_TURN * HEADING_CELLS) % HEADING_CELLS;
  return ((ix * GRID_WIDTH + iz) * HEADING_CELLS + (angle + HEADING_CELLS) % HEADING_CELLS) * 2 + (direction > 0 ? 1 : 0);
}

function canExit(start) {
  const spec = VEHICLES[start.kind];
  const { reach = 0, radius, wheelbase } = spec;
  const world = openWorld(parkingObstacles(start, reach, radius));
  const ride = newRide(0, spec);
  // Settle steering at rest to get the low-speed limit from the game.
  stepRide(ride, { throttle: 0, steer: -1 }, 10);
  const turnPerStep = STEP * Math.tan(ride.steer) / wheelbase;
  const arcChord = turnPerStep ? STEP * Math.sin(turnPerStep / 2) / (turnPerStep / 2) : STEP;
  // The game offsets the course of a long vehicle from its nose direction.
  const courseOffset = reach ? Math.atan(Math.tan(ride.steer) / 2) : 0;
  const steering = [
    { turn: 0, offset: 0, chord: STEP },
    { turn: turnPerStep, offset: courseOffset, chord: arcChord },
    { turn: -turnPerStep, offset: -courseOffset, chord: arcChord },
  ];
  const seen = new Map();
  const buckets = Array.from({ length: Math.ceil(EXIT_DISTANCE / STEP) }, () => []);
  buckets[0].push({ ...start, direction: 0, reversals: 0 });
  let farthest = 0;

  // Follow states farthest from the bay first. A less costly visit can still
  // reopen a cell and use the remaining direction changes.
  while (farthest >= 0) {
    const current = buckets[farthest].pop();
    if (!current) {
      farthest--;
      continue;
    }
    if (seen.get(stateKey(current, start)) < current.reversals) continue;
    for (const direction of DIRECTIONS) {
      const reversals = current.reversals + Number(current.direction !== 0 && current.direction !== direction);
      if (reversals > MAX_REVERSALS) continue;
      for (const { turn, offset, chord } of steering) {
        const heading = current.heading + direction * turn;
        const ux = -Math.sin(heading), uz = -Math.cos(heading);
        const course = (current.heading + heading) / 2 + offset;
        const dx = -Math.sin(course) * direction * chord, dz = -Math.cos(course) * direction * chord;
        const end = { x: current.x + dx, z: current.z + dz, heading, direction, reversals };
        const key = stateKey(end, start);
        if (seen.get(key) <= reversals) continue;
        const probe = { x: current.x, z: current.z };
        const { hit } = reach
          ? moveLongAndDetect(probe, dx, dz, { ux, uz, reach, radius }, world)
          : moveAndDetect(probe, dx, dz, radius, world);
        if (hit) continue;
        const distance = Math.hypot(end.x - start.x, end.z - start.z);
        if (distance >= EXIT_DISTANCE) return true;
        const bucket = Math.floor(distance / STEP);
        seen.set(key, reversals);
        buckets[bucket].push(end);
        farthest = Math.max(farthest, bucket);
      }
    }
  }
  return false;
}

function blockedSpots(spots) {
  return spots.filter((spot) => !canExit(spot)).map(({ label }) => label);
}

test('a narrow post cannot pass through the side between the bus centre and bumper', () => {
  const { reach, radius } = VEHICLES.bus;
  const world = openWorld();
  world.circles.push({ x: radius + 0.15, z: -reach / 2, r: 0.1 });
  const pos = { x: 0, z: 0 };
  assert.ok(moveLongAndDetect(pos, 0.3, 0, { ux: 0, uz: -1, reach, radius }, world).hit);
  assert.ok(pos.x < 0.1);
});

test('the phone benchmark reaches the fourth car and has a clear straight exit', () => {
  const [x, z] = DRIVER_START;
  const start = cars[3];
  const list = parked.map(({ spot, box }) => ({ ...spot, box }));
  assert.equal(vehicleNear({ x, z }, list)?.label, start.label);
  const { reach, radius } = VEHICLES[start.kind];
  const ux = -Math.sin(start.heading), uz = -Math.cos(start.heading);
  const world = openWorld(parkingObstacles(start, reach, radius));
  assert.equal(moveLongAndDetect({ ...start }, 9 * ux, 9 * uz, { ux, uz, reach, radius }, world).hit, false);
});

test('every car can drive at least 15 m from its bay with at most two reversals', () => {
  assert.deepEqual(blockedSpots(cars), []);
});

test('every two-wheeler can drive at least 15 m from its place with at most two reversals', () => {
  assert.deepEqual(blockedSpots(bikes), []);
});

test('leaving a vehicle moves and rotates its collision box and changes where it can be found', () => {
  const kind = cars[0].kind;
  const start = { ...cars[0], y: 0.05 };
  const end = { ...start, x: start.x + EXIT_DISTANCE, heading: Math.PI / 2 };
  const box = vehicleBox(kind, start);
  const world = openWorld([box]);
  const set = { places: [{ color: new Color() }], take() {}, put() {} };
  const garage = createGarage(new Scene());
  parkVehicle(kind, set, 0, { ...start, box });
  const vehicle = garage.near(start);
  assert.ok(vehicle);

  garage.take(vehicle);
  assert.equal(garage.near(start), null);
  garage.leave(vehicle, end);

  assert.equal(world.obbs[0], vehicle.box);
  assert.deepEqual(box, {
    x: end.x,
    z: end.z,
    ux: Math.cos(end.heading),
    uz: -Math.sin(end.heading),
    ...VEHICLES[kind].box,
    maxY: end.y + VEHICLES[kind].box.maxY,
  });
  assert.equal(vehicle.heading, end.heading);
  assert.equal(garage.near(end), vehicle);
  assert.equal(garage.near(start), null);
});

function boxesOverlap(a, b) {
  // Rectangles are separate if either local axis of either box has a gap.
  const dx = b.x - a.x, dz = b.z - a.z;
  const axes = [[a.ux, a.uz], [-a.uz, a.ux], [b.ux, b.uz], [-b.uz, b.ux]];
  const extent = (box, x, z) =>
    box.hu * Math.abs(x * box.ux + z * box.uz) + box.hv * Math.abs(z * box.ux - x * box.uz);
  return axes.every(([x, z]) => Math.abs(dx * x + dz * z) < extent(a, x, z) + extent(b, x, z));
}

test('parked vehicle collision boxes start without overlaps', () => {
  for (const [index, a] of parked.entries()) {
    for (const b of parked.slice(index + 1)) {
      assert.ok(!boxesOverlap(a.box, b.box), `${a.spot.label} overlaps ${b.spot.label}`);
    }
  }
});

test('the cockpit card has every element the dash code looks up, and cars report their pedal input', () => {
  const page = readFileSync('src/index.html', 'utf8'), code = readFileSync('src/dash-card.js', 'utf8');
  const ids = [...code.matchAll(/\$\('([\w-]+)'\)/g)].map(([, id]) => id);
  assert.ok(ids.length >= 6, 'expected the dash code to look up its parts');
  for (const id of new Set(ids)) assert.ok(page.includes(`id="${id}"`), `missing #${id} in src/index.html`);
  const car = newRide(0, VEHICLES.saloon);
  stepRide(car, { throttle: 1, steer: 0, sprint: true }, 1 / 60);
  assert.equal(car.throttle, 1);
  assert.equal(car.boosting, true);
});

test('hard braking a car lights brake lamps, triggers a stopping jerk on halt, and reports speed/gear telemetry', () => {
  const car = newRide(0, VEHICLES.saloon);
  car.speed = 10;
  const cruise = carTelemetry(car);
  assert.equal(cruise.kmh, 36);
  assert.equal(cruise.gear, '3');
  assert.ok(cruise.rpm > 0.2 && cruise.rpm <= 1);

  // Brake hard from 10 m/s to a full stop.
  let sawBraking = false;
  let maxJerkPitch = 0;
  for (let i = 0; i < 120; i++) {
    stepRide(car, { throttle: -1, steer: 0, sprint: false }, 1 / 60);
    if (car.braking) sawBraking = true;
    maxJerkPitch = Math.max(maxJerkPitch, Math.abs(carBrakeJerkPitch(car)));
    if (car.speed <= 0 && car.brakeJerk > 0) {
      // Step a few frames into the jerk rebound.
      for (let j = 0; j < 10; j++) {
        stepRide(car, { throttle: 0, steer: 0, sprint: false }, 1 / 60);
        maxJerkPitch = Math.max(maxJerkPitch, Math.abs(carBrakeJerkPitch(car)));
      }
      break;
    }
  }
  assert.equal(sawBraking, true, 'car.braking should activate while braking');
  assert.ok(maxJerkPitch > 0.02, `hard braking to a halt should trigger a noticeable stopping jerk, got ${maxJerkPitch.toFixed(4)}`);

  // Reversing activates car.reversing and reports gear R.
  car.speed = 0;
  for (let i = 0; i < 20; i++) stepRide(car, { throttle: -1, steer: 0, sprint: false }, 1 / 60);
  assert.equal(car.reversing, true, 'car.reversing should activate in reverse');
  assert.equal(carTelemetry(car).gear, 'R');
});

test('car impacts scale by obstacle size and speed, accumulate damage/hood lift/smoke, and stall at breakdown', () => {
  const spec = VEHICLES.saloon;
  // moveLongAndDetect classifies circle obstacles (trees) as small and box/obb obstacles (buildings) as large.
  const treeWorld = { circles: [{ x: 0, z: -2.2, r: 0.4, maxY: 5 }], boxes: [], obbs: [], arcs: [], polygons: [], foliage: [] };
  const wallWorld = { circles: [], boxes: [{ minX: -4, maxX: 4, minZ: -3.2, maxZ: -2.0, maxY: 6 }], obbs: [], arcs: [], polygons: [], foliage: [] };
  const treeHit = moveLongAndDetect({ x: 0, z: 0 }, 0, -1.5, { ux: 0, uz: -1, reach: spec.reach, radius: spec.radius }, treeWorld);
  const wallHit = moveLongAndDetect({ x: 0, z: 0 }, 0, -1.5, { ux: 0, uz: -1, reach: spec.reach, radius: spec.radius }, wallWorld);
  assert.equal(treeHit.hit, true);
  assert.equal(treeHit.hitKind, 'small');
  assert.equal(wallHit.hit, true);
  assert.equal(wallHit.hitKind, 'large');

  // Same speed into a building causes more damage and stronger bounce than a small tree bump.
  const treeCar = newRide(0, spec);
  treeCar.speed = 6;
  assert.equal(triggerCarCrash(treeCar, 6, 'small', 1), true);
  const wallCar = newRide(0, spec);
  wallCar.speed = 6;
  assert.equal(triggerCarCrash(wallCar, 6, 'large', 1), true);
  assert.ok(wallCar.damage > treeCar.damage, `building impact (${wallCar.damage}) should exceed tree impact (${treeCar.damage})`);
  assert.ok(treeCar.speed < 0 && wallCar.speed < treeCar.speed, 'impact should bounce car back proportionally');
  assert.ok(treeCar.smokeLevel > 0.25 && wallCar.smokeLevel > treeCar.smokeLevel);

  // Step frames to verify hood lifts, shake/pitch activate, and repeated crashes accumulate to full stall.
  stepRide(treeCar, { throttle: 0, steer: 0, sprint: false }, 0.08);
  assert.ok(Math.abs(carCrashPitch(treeCar)) > 0 || Math.abs(carCrashShake(treeCar)) > 0);
  assert.ok(treeCar.hoodAngle > 0.02, `hood should lift slightly on bump, got ${treeCar.hoodAngle}`);

  // Repeated heavy hits push cumulative damage to 1, pop the hood wide open, and stall the engine.
  for (let hit = 0; hit < 4; hit++) {
    wallCar.crashCooldown = 0;
    wallCar.speed = 14;
    triggerCarCrash(wallCar, 14, 'large', 1);
  }
  assert.equal(wallCar.damage, 1);
  assert.equal(wallCar.stalled, true);

  // Rear-only bumps damage the rear and pop the boot lid without lifting the front hood.
  const rearCar = newRide(0, spec);
  rearCar.speed = -4;
  assert.equal(triggerCarCrash(rearCar, 4, 'large', -1), true);
  for (let i = 0; i < 30; i++) stepRide(rearCar, { throttle: 0, steer: 0, sprint: false }, 1 / 60);
  assert.equal(rearCar.frontDamage, 0, 'rear hit should not add front damage');
  assert.ok(rearCar.rearDamage > 0.1, 'rear hit should record rear damage');
  assert.equal(rearCar.hoodAngle, 0, 'rear-only bump should not open the front hood');
  assert.ok(rearCar.bootAngle > 0.05, `rear bump should pop the rear boot lid, got ${rearCar.bootAngle}`);
  for (let i = 0; i < 40; i++) stepRide(wallCar, { throttle: 1, steer: 0, sprint: true }, 1 / 60);
  assert.equal(wallCar.speed, 0, 'stalled car should no longer drive under throttle');
  assert.ok(wallCar.stallFlare > 0.7, `trying to drive a stalled car should flare fiery smoke/soot, got ${wallCar.stallFlare}`);
  for (let i = 0; i < 90; i++) stepRide(wallCar, { throttle: 0, steer: 0, sprint: false }, 1 / 60);
  assert.equal(wallCar.stallFlare, 0, 'stall flare should settle once throttle is released');
  assert.ok(wallCar.hoodAngle > 0.65, `stalled car hood should be fully popped open, got ${wallCar.hoodAngle}`);
  assert.equal(wallCar.smokeLevel, 1);

  // Denting a driven saloon must not mutate the shared geometry used by parked saloons.
  const parkedSnapshot = new Float32Array(carPieces('saloon').hull[0].geometry.attributes.position.array);
  const garage = createGarage(new Scene());
  const set = { places: [{ color: new Color(0xcccccc) }], take() {}, put() {} };
  const spot = { ...cars[0], y: 0 };
  const box = vehicleBox('saloon', spot);
  parkVehicle('saloon', set, 0, { ...spot, box });
  const vehicle = garage.near(spot);
  const mount = garage.take(vehicle);
  wallCar.stallFlare = 1;
  mount.update(spot.x, 0, spot.z, wallCar, 0.2);
  // Stalled breakdown smoke should spread wide like a cartoony explosion cloud without flooding back into the driver view,
  // and fireballs/sparks should render on top of the smoke (renderOrder >= 1).
  let maxSmokeSpan = 0;
  let minStalledSmokeZ = Infinity;
  let stalledVisiblePuffs = 0;
  let emberMeshes = 0;
  mount.group.traverse((o) => {
    if (o.isGroup && o.children.length === 24 && o.visible) {
      for (const p of o.children) {
        if (!p.visible) continue;
        stalledVisiblePuffs++;
        maxSmokeSpan = Math.max(maxSmokeSpan, Math.hypot(p.position.x, p.position.z));
        minStalledSmokeZ = Math.min(minStalledSmokeZ, p.position.z);
      }
    }
    if (o.isGroup && o.children.length === 20 && o.visible) {
      for (const m of o.children) {
        emberMeshes++;
        assert.ok(m.renderOrder >= 1, `fireballs and sparks should render on top of smoke, got renderOrder=${m.renderOrder}`);
      }
    }
  });
  assert.equal(stalledVisiblePuffs, 24, 'all 24 smoke puffs should be active when stalled');
  assert.equal(emberMeshes, 20, 'all 20 fireball and spark meshes should be active when cranking a stalled car');
  assert.ok(maxSmokeSpan > 0.9, `stalled breakdown smoke should burst wide (> 0.9 m), got ${maxSmokeSpan.toFixed(2)}`);
  assert.ok(minStalledSmokeZ > -0.75, `stalled smoke should not spread far back toward the driver (minZ=${minStalledSmokeZ.toFixed(2)})`);

  // Light-damage smoke (not stalled) should stay compact like main and not blow back into the 1st-person view while driving.
  const lightCar = newRide(0, spec);
  lightCar.damage = 0.35;
  lightCar.frontDamage = 0.35;
  lightCar.smokeLevel = 0.35;
  lightCar.speed = 0;
  mount.update(spot.x, 0, spot.z, lightCar, 0.2);
  let lightVisiblePuffs = 0;
  let maxLightRadius = 0;
  mount.group.traverse((o) => {
    if (o.isGroup && o.children.length === 24 && o.visible) {
      for (const p of o.children) {
        if (!p.visible) continue;
        lightVisiblePuffs++;
        maxLightRadius = Math.max(maxLightRadius, Math.hypot(p.position.x, p.position.z) + 0.18 * p.scale.x);
      }
    }
  });
  assert.equal(lightVisiblePuffs, 14, `light-damage smoke should use 14 puffs, got ${lightVisiblePuffs}`);
  assert.ok(maxLightRadius < 0.6, `light-damage smoke outer radius should stay compact (< 0.6 m), got ${maxLightRadius.toFixed(2)}`);

  lightCar.speed = 12;
  mount.update(spot.x, 0, spot.z, lightCar, 0.2);
  let minDrivingSmokeZ = Infinity;
  mount.group.traverse((o) => {
    if (o.isGroup && o.children.length === 24 && o.visible) {
      for (const p of o.children) {
        if (p.visible) minDrivingSmokeZ = Math.min(minDrivingSmokeZ, p.position.z);
      }
    }
  });
  assert.ok(minDrivingSmokeZ > -0.55, `driving smoke should stay ahead of the windshield (minZ=${minDrivingSmokeZ.toFixed(2)})`);
  const afterParked = carPieces('saloon').hull[0].geometry.attributes.position.array;
  assert.deepEqual(Array.from(afterParked), Array.from(parkedSnapshot), 'parked car geometry should stay untouched');

  // Near a tree beside a wall corner, moveLongAndDetect keeps using multi-pass resolveHit so the car does not sink in.
  const cornerWorld = {
    circles: [{ x: 0.9, z: -2.2, r: 0.45, maxY: 5 }],
    boxes: [{ minX: -4, maxX: 0.3, minZ: -3.5, maxZ: -2.0, maxY: 6 }],
    obbs: [], arcs: [], polygons: [], foliage: [],
  };
  const pos = { x: 0.2, z: -0.5 };
  moveLongAndDetect(pos, 0, -2.0, { ux: 0, uz: -1, reach: spec.reach, radius: spec.radius }, cornerWorld);
  const noseZ = pos.z - spec.reach;
  assert.ok(noseZ >= -2.0 + spec.radius - 0.05, `car nose sank into wall corner (noseZ=${noseZ.toFixed(2)})`);
});

test('releasing throttle brings cars to a smooth stop while bicycles keep coasting with momentum', () => {
  const car = newRide(0, VEHICLES.saloon);
  const bike = newRide(0, BICYCLE);
  car.speed = VEHICLES.saloon.cruise;
  bike.speed = BICYCLE.cruise;

  // Release throttle for 2 seconds.
  for (let i = 0; i < 120; i++) {
    stepRide(car, { throttle: 0, steer: 0, sprint: false }, 1 / 60);
    stepRide(bike, { throttle: 0, steer: 0, sprint: false }, 1 / 60);
  }
  assert.equal(car.speed, 0, `car should come to a stop within 2 s of releasing throttle, got ${car.speed.toFixed(2)}`);
  assert.ok(bike.speed > 5, `bicycle should keep coasting with momentum, got ${bike.speed.toFixed(2)}`);

  // Adding steering (W + A) while cruising does not brake the car sharply.
  const turning = newRide(0, VEHICLES.saloon);
  turning.speed = VEHICLES.saloon.cruise;
  const diag = Math.SQRT1_2;
  for (let i = 0; i < 15; i++) stepRide(turning, { throttle: diag, steer: -diag, sprint: false }, 1 / 60);
  assert.ok(turning.speed > 10.2, `W + A should ease gently rather than brake hard, got ${turning.speed.toFixed(2)}`);

  // Pressing W while reversing stops faster than letting go of S.
  const revBrake = newRide(0, VEHICLES.saloon);
  const revCoast = newRide(0, VEHICLES.saloon);
  revBrake.speed = revCoast.speed = -VEHICLES.saloon.back;
  for (let i = 0; i < 15; i++) {
    stepRide(revBrake, { throttle: 1, steer: 0, sprint: false }, 1 / 60);
    stepRide(revCoast, { throttle: 0, steer: 0, sprint: false }, 1 / 60);
  }
  assert.ok(Math.abs(revBrake.speed) < Math.abs(revCoast.speed), 'pressing W in reverse should brake faster than coasting');
});

test('handbrake drifting builds slip angle, varies by surface grip, recovers smoothly, and stamps drift effects', () => {
  const car = newRide(0, VEHICLES.saloon);
  car.speed = 11;
  for (let i = 0; i < 30; i++) {
    stepRide(car, { throttle: 1, steer: 1, sprint: false, handbrake: true, surface: 'asphalt' }, 1 / 60);
  }
  assert.ok(Math.abs(car.driftAngle) > 0.25, `handbrake + steer should build drift slip angle, got ${car.driftAngle.toFixed(3)}`);
  assert.ok(car.driftIntensity > 0.5, `drifting should report high driftIntensity, got ${car.driftIntensity.toFixed(3)}`);

  // Release handbrake and straighten out: slip recovers smoothly to zero.
  for (let i = 0; i < 90; i++) {
    stepRide(car, { throttle: 1, steer: 0, sprint: false, handbrake: false, surface: 'asphalt' }, 1 / 60);
  }
  assert.ok(Math.abs(car.driftAngle) < 0.02, `driftAngle should recover after releasing handbrake, got ${car.driftAngle.toFixed(3)}`);

  // Loose sand slides more readily than asphalt during a high-speed corner without handbrake.
  const onSand = newRide(0, VEHICLES.saloon);
  const onRoadCar = newRide(0, VEHICLES.saloon);
  onSand.speed = onRoadCar.speed = 7.5;
  for (let i = 0; i < 30; i++) {
    stepRide(onSand, { throttle: 1, steer: 1, sprint: false, handbrake: false, surface: 'sand' }, 1 / 60);
    stepRide(onRoadCar, { throttle: 1, steer: 1, sprint: false, handbrake: false, surface: 'asphalt' }, 1 / 60);
  }
  assert.ok(Math.abs(onSand.driftAngle) > Math.abs(onRoadCar.driftAngle) + 0.1, 'sand should break into a drift earlier than asphalt');

  // Surface classification distinguishes sand (bus lot & dry perimeter), asphalt (parking), and grass (watered lawn).
  const sandSpot = lotPoint(100, 0);
  assert.equal(carSurfaceAt(sandSpot.x, sandSpot.z), 'sand');
  assert.equal(carSurfaceAt((PARKING.x0 + PARKING.x1) / 2, (PARKING.z0 + PARKING.z1) / 2), 'asphalt');
  assert.equal(carSurfaceAt(370, -240), 'grass');

  // Crashing mid-drift cancels active slip; reversing never triggers a forward drift.
  const crashCar = newRide(0, VEHICLES.saloon);
  crashCar.speed = 11;
  crashCar.driftAngle = 0.45;
  crashCar.driftIntensity = 0.9;
  triggerCarCrash(crashCar, 11, 'large');
  assert.equal(crashCar.driftAngle, 0);
  assert.equal(crashCar.driftIntensity, 0);

  const revCar = newRide(0, VEHICLES.saloon);
  revCar.speed = -3.2;
  for (let i = 0; i < 20; i++) stepRide(revCar, { throttle: -1, steer: 1, sprint: false, handbrake: true, surface: 'sand' }, 1 / 60);
  assert.equal(revCar.driftIntensity, 0, 'reversing should not trigger forward drift effects');

  // Drift effects stamp tire marks across all surfaces and only emit grass blades on grass (never on sand).
  const scene = new Scene();
  const effects = createDriftEffects(scene, { groundAt: () => 0 });
  const driftCar = newRide(0, VEHICLES.saloon);
  driftCar.speed = 10;
  driftCar.driftAngle = 0.42;
  driftCar.driftIntensity = 0.85;
  for (let i = 0; i < 6; i++) effects.update(1 / 60, driftCar, { x: sandSpot.x + i * 0.3, y: 0, z: sandSpot.z });
  const bladeMesh = scene.getObjectByName('car-drift-blades');
  // Every blade matrix stays zero-scaled on sand.
  let nonZeroOnSand = 0;
  for (let i = 0; i < bladeMesh.count; i++) if (bladeMesh.instanceMatrix.array[i * 16] !== 0) nonZeroOnSand++;
  assert.equal(nonZeroOnSand, 0, 'sand drifts must never spawn grass blades');

  effects.update(1 / 60, driftCar, { x: (PARKING.x0 + PARKING.x1) / 2, y: 0, z: (PARKING.z0 + PARKING.z1) / 2 });
  for (let i = 0; i < 6; i++) effects.update(1 / 60, driftCar, { x: 370 + i * 0.3, y: 0, z: -240 });
  let nonZeroOnGrass = 0;
  for (let i = 0; i < bladeMesh.count; i++) if (bladeMesh.instanceMatrix.array[i * 16] !== 0) nonZeroOnGrass++;
  assert.ok(nonZeroOnGrass > 0, 'grass drifts should spawn grass blade tufts');
  const markMesh = scene.getObjectByName('car-drift-marks');
  const puffMesh = scene.getObjectByName('car-drift-particles');
  assert.ok(markMesh && markMesh.count >= 12, `expected drift tire marks stamped, got ${markMesh?.count}`);
  assert.equal(markMesh.material.type, 'MeshLambertMaterial', 'marks should use MeshLambertMaterial for scene lighting');
  assert.equal(bladeMesh.material.type, 'MeshLambertMaterial', 'grass blades should use MeshLambertMaterial for scene lighting');
  assert.equal(puffMesh.material.type, 'MeshBasicMaterial', 'dust puffs should keep flat MeshBasicMaterial');
  effects.update(1 / 60, null, null, 'night');
  assert.ok(puffMesh.material.color.r < 0.3 && puffMesh.material.color.g < 0.3, 'dust puffs should darken at night');
});

test('side scrapes bend left and right car mirrors independently and break them off cumulatively', () => {
  const car = newRide(0, VEHICLES.saloon);
  assert.equal(triggerMirrorHit(car, 'R', 0.5), false, 'very slow contact should not bend the mirror');
  assert.equal(triggerMirrorHit(car, 'R', 5), true, 'moderate right scrape should bend the right mirror');
  assert.ok(car.mirrorR > 0.25 && car.mirrorR < 1, `expected partial right mirror bend, got ${car.mirrorR}`);
  assert.equal(car.mirrorL, 0, 'right mirror scrape must leave the left mirror untouched');
  assert.equal(triggerMirrorHit(car, 'R', 5), false, 'cooldown should prevent instant multi-hit on the same frame');

  // Step past cooldown and hit again until the right mirror breaks off (>= 1).
  let hits = 0;
  while (car.mirrorR < 1 && hits < 5) {
    for (let i = 0; i < 40; i++) stepRide(car, { throttle: 0, steer: 0, sprint: false }, 1 / 60);
    triggerMirrorHit(car, 'R', 7);
    hits++;
  }
  assert.equal(car.mirrorR, 1, 'cumulative scrapes should break the right mirror off completely');
  assert.equal(triggerMirrorHit(car, 'R', 8), false, 'already-broken mirror should ignore further hits');

  // Driven car pieces expose articulated wing mirror pivots with painted caps and live 1st-person glass.
  const pieces = carPieces('saloon');
  assert.ok(pieces.wingMirrors?.L?.pivot && pieces.wingMirrors?.R?.pivot, 'expected articulated left and right wing mirrors');
  assert.ok(pieces.wingMirrors.L.cap && pieces.wingMirrors.R.cap, 'expected painted mirror caps');
  assert.ok(pieces.wingMirrors.L.live && pieces.wingMirrors.R.live, 'expected live 1st-person mirror glass');
});

test('1st-person car cluster stays coplanar in front of the dial sheet and exposes GPS hook', () => {
  const pieces = carPieces('saloon');
  const lit = pieces.cabin[1];
  const steering = pieces.cabin[2];
  const pivot = lit.children.find((c) => c.isGroup && Math.abs(c.rotation.y - Math.PI) < 0.01 && c.children.length > 0);
  assert.ok(pivot, 'expected dial pivot group in 1st-person car cockpit');
  assert.ok(pivot.rotation.x < 0, `dial pivot tilt (${pivot.rotation.x}) should match -DIALS.tilt so speedometer sits in front of the dial face`);
  // Project the top of the steering wheel rim from the driver's eye onto the dial plane:
  // it must clear the bottom of the "km/h" label so the full digital speedometer stays unobstructed.
  const eyeY = VEHICLES.saloon.eye.y;
  const eyeZ = -VEHICLES.saloon.eye.z;
  const rimTopY = steering.position.y + 0.174 * Math.cos(steering.rotation.x) + 0.0165;
  const rimTopZ = steering.position.z + 0.174 * Math.sin(steering.rotation.x);
  const projectedRimTopY = eyeY + (rimTopY - eyeY) * ((pivot.position.z - eyeZ) / (rimTopZ - eyeZ));
  const kmhBottomY = pivot.position.y + (0.5 - 132 / 256) * 0.097 + (0.5 - 201 / 256) * 0.086;
  assert.ok(
    projectedRimTopY < kmhBottomY - 0.005,
    `steering wheel rim top (${projectedRimTopY.toFixed(4)}) should clear km/h bottom (${kmhBottomY.toFixed(4)}) from the driver seat`,
  );
  const mapSource = readFileSync('src/map.js', 'utf8');
  assert.ok(mapSource.includes('drawGps('), 'campus map should expose drawGps for the car infotainment screen');

  // Infotainment GPS screen darkens at night via NIGHT.
  const dayR = pieces.gpsMat.color.r;
  try {
    NIGHT.value = 1;
    pieces.drive(0, 0);
    assert.ok(pieces.gpsMat.color.r < dayR * 0.3, `GPS screen should darken at night (day=${dayR.toFixed(3)}, night=${pieces.gpsMat.color.r.toFixed(3)})`);
    NIGHT.value = 0;
    pieces.drive(0, 0);
    assert.ok(Math.abs(pieces.gpsMat.color.r - dayR) < 1e-6, 'GPS screen should restore full brightness by day');
  } finally {
    NIGHT.value = 0;
    pieces.drive(0, 0);
  }

  // drawGps skips redraws when called again within 100 ms while moving.
  const stubCtx = new Proxy({}, { get: () => () => {} });
  const stubCanvas = () => ({ width: 0, height: 0, clientWidth: 100, getContext: () => stubCtx, addEventListener() {} });
  const stubEl = () => ({ querySelector: () => stubCanvas(), addEventListener() {} });
  const prevWin = globalThis.window, prevDoc = globalThis.document;
  globalThis.window = { devicePixelRatio: 1 };
  globalThis.document = { createElement: () => stubCanvas() };
  try {
    const map = createCampusMap({ button: stubEl(), dialog: stubEl(), onJump() { return true; }, onMiss() {} });
    assert.equal(map.drawGps(stubCtx, 384, 224, 0, 0, 0, 10, 1000), true, 'first drawGps call should render');
    assert.equal(map.drawGps(stubCtx, 384, 224, 2, 0, 0, 12, 1050), false, 'drawGps should skip redraws within 100 ms');
    assert.equal(map.drawGps(stubCtx, 384, 224, 4, 0, 0, 14, 1100), true, 'drawGps should redraw once 100 ms have elapsed');
  } finally {
    globalThis.window = prevWin;
    globalThis.document = prevDoc;
  }
});

test('two-wheelers expose live mirrors, brace upright on light bumps, and fall with spinning wheels on hard impacts or over-lean', () => {
  // Scooters and motorcycles expose two live 1st-person mirror panes and shared mirrorMat.
  for (const kind of ['motorcycle', 'scooter']) {
    const bp = bikePieces(kind);
    assert.ok(bp.mirrorMat && bp.mirrors?.children.length === 2, `expected 2 live mirror panes on ${kind}`);
  }

  // Light bump tips the bike sideways for a leg-brace catch, then recovers smoothly.
  const moto = newRide(0, VEHICLES.motorcycle);
  moto.speed = 5;
  assert.equal(triggerBikeBrace(moto, 1, 0.8), true);
  assert.ok(moto.speed < 2.5, 'light bump brace should slow the bike');
  let peakBrace = 0;
  for (let i = 0; i < 65; i++) {
    stepRide(moto, { throttle: 0.5, steer: 0, sprint: false }, 1 / 60);
    peakBrace = Math.max(peakBrace, Math.abs(bikeBraceLean(moto)));
  }
  assert.ok(peakBrace > 0.25, `expected visible sideways brace lean, got ${peakBrace.toFixed(3)}`);
  assert.equal(moto.brace, 0, 'brace should finish and allow normal riding');

  // High-speed fall stops forward motion, drops the bike on its side, and keeps wheels free-spinning.
  const scoot = newRide(0, VEHICLES.scooter);
  scoot.speed = 11;
  assert.equal(triggerBikeFall(scoot, -1, 11), true);
  assert.equal(scoot.fallen, true);
  assert.equal(scoot.speed, 0);
  const rollStart = scoot.roll;
  for (let i = 0; i < 30; i++) stepRide(scoot, { throttle: 0, steer: 0, sprint: false }, 1 / 60);
  assert.equal(scoot.speed, 0, 'fallen bike must not move forward');
  assert.ok(scoot.roll > rollStart + 4, `wheels should keep free-spinning while fallen, delta=${(scoot.roll - rollStart).toFixed(2)}`);
  assert.ok(Math.abs(bikeFallRoll(scoot)) > 1.1, `bike should tip onto its side, got ${bikeFallRoll(scoot).toFixed(2)}`);
  assert.ok(bikeFallDrop(scoot) >= 0, `fallen bike should rest on the ground surface without sinking, got ${bikeFallDrop(scoot).toFixed(2)}`);

  // Recover smoothly after fallTimer elapses.
  for (let i = 0; i < 160; i++) stepRide(scoot, { throttle: 0, steer: 0, sprint: false }, 1 / 60);
  assert.equal(scoot.fallen, false, 'bike should recover upright after the fall');
  assert.equal(bikeFallRoll(scoot), 0);

  // Sustained hard full-lock high-speed cornering pushes past the lean limit into a sideways fall after a longer hold.
  const fastBike = newRide(0, VEHICLES.motorcycle);
  fastBike.speed = VEHICLES.motorcycle.sprint;
  for (let i = 0; i < 30; i++) stepRide(fastBike, { throttle: 1, steer: 1, sprint: true }, 1 / 60);
  assert.equal(fastBike.fallen, false, 'over-lean fall should require more than a 0.5 s hold');
  for (let i = 0; i < 150 && !fastBike.fallen; i++) {
    stepRide(fastBike, { throttle: 1, steer: 1, sprint: true }, 1 / 60);
  }
  assert.equal(fastBike.fallen, true, 'excessive sideways lean at high speed should cause a low-side fall');
  assert.ok(fastBike.wheelSpin > 8, 'over-lean fall should preserve free-spinning wheel momentum');

  // Handbrake drifting on a two-wheeler builds slip angle and emits single-tire surface marks & sand dust.
  const driftBike = newRide(0, VEHICLES.motorcycle);
  driftBike.speed = 9.5;
  const driftScene = new Scene();
  const driftFx = createDriftEffects(driftScene, { groundAt: () => 0 });
  for (let i = 0; i < 30; i++) {
    stepRide(driftBike, { throttle: 1, steer: 1, sprint: false, handbrake: true, surface: 'sand' }, 1 / 60);
    driftFx.update(1 / 60, { x: 10 + i * 0.14, y: 0, z: 10 }, driftBike, { surface: 'sand', night: 0, golden: 0 });
  }
  assert.ok(driftBike.driftIntensity > 0.35, `expected two-wheeler drift intensity > 0.35, got ${driftBike.driftIntensity}`);
  assert.ok(Math.abs(driftBike.driftAngle) > 0.12, `expected two-wheeler drift angle > 0.12, got ${driftBike.driftAngle}`);
  assert.ok(driftScene.children.length > 0, 'two-wheeler drift should render tracks and sand dust');

  // Releasing throttle slows motorized two-wheelers cleanly to a halt, and reversing stays at a slow leg-push pace.
  const coastBike = newRide(0, VEHICLES.scooter);
  coastBike.speed = 9;
  for (let i = 0; i < 120; i++) stepRide(coastBike, { throttle: 0, steer: 0, sprint: false }, 1 / 60);
  assert.equal(coastBike.speed, 0, 'releasing throttle on a scooter should bring it to a smooth stop');
  for (let i = 0; i < 60; i++) stepRide(coastBike, { throttle: -1, steer: 0, sprint: false }, 1 / 60);
  assert.ok(coastBike.speed < 0 && coastBike.speed >= -0.8, `reversing a scooter should stay at slow leg-push speed, got ${coastBike.speed}`);
});

test('WalkControls keyboard and touch riding handle over-lean consistently and keep car step stops crash-free', () => {
  const prevWin = globalThis.window, prevDoc = globalThis.document;
  globalThis.window = { addEventListener() {}, removeEventListener() {} };
  globalThis.document = { addEventListener() {}, removeEventListener() {}, pointerLockElement: null };
  try {
    const dom = {
      addEventListener() {},
      classList: { remove() {}, toggle() {} },
      getBoundingClientRect: () => ({ width: 800, height: 600, left: 0, top: 0 }),
    };
    const openWorld = {
      circles: [], boxes: [], obbs: [], arcs: [], polygons: [], foliage: [], kerbs: [], seats: [], sprinklers: [],
      bound: { minX: -500, maxX: 500, minZ: -500, maxZ: 500 },
    };
    const makeWalk = (spec) => {
      const w = new WalkControls(new PerspectiveCamera(), dom, openWorld, {});
      w.enabled = true;
      w.pos = { x: 0, z: 0 };
      w.ground = 0;
      w.ride = newRide(0, spec);
      w.ride.speed = spec.sprint;
      w.mount = { inside() {}, update() {} };
      return w;
    };

    // Keyboard W + Shift + A must not normalize steer below the threshold, must not fall in 0.5 s, and falls on a sustained hold.
    const kb = makeWalk(VEHICLES.motorcycle);
    kb.held.add('f');
    kb.held.add('l');
    kb.run = true;
    for (let i = 0; i < 30; i++) kb.update(1 / 60);
    assert.equal(kb.ride.fallen, false, 'keyboard W + Shift + A should not fall in 0.5 s');
    assert.ok(kb.ride.turnHold > 0.3, `keyboard W + Shift + A should build held turn lean, got ${kb.ride.turnHold}`);
    for (let i = 0; i < 150 && !kb.ride.fallen; i++) kb.update(1 / 60);
    assert.equal(kb.ride.fallen, true, 'sustained keyboard W + Shift + A should trigger an over-lean fall');

    // Touch Go + Left reaches top speed and leans smoothly without falling from Go alone.
    const touch = makeWalk(VEHICLES.motorcycle);
    touch.pedals.go = true;
    touch.pedals.left = true;
    for (let i = 0; i < 180; i++) touch.update(1 / 60);
    assert.equal(touch.ride.fallen, false, 'touch Go + arrow alone should not cause an over-lean fall');
    assert.ok(touch.ride.turnHold > 0.5, 'touch Go + arrow should still build the same deeper held lean');

    // Cars stopped by a step (holdBicycle) must not take crash damage.
    const carWalk = makeWalk(VEHICLES.saloon);
    carWalk.ride.speed = 8;
    carWalk.holdBicycle = (px, pz) => {
      carWalk.pos.x = px;
      carWalk.pos.z = pz;
      carWalk.ride.speed = 0;
      return true;
    };
    carWalk.held.add('f');
    carWalk.update(1 / 60);
    assert.equal(carWalk.ride.damage, 0, 'car stopped by a step must not trigger crash damage');
  } finally {
    globalThis.window = prevWin;
    globalThis.document = prevDoc;
  }
});
