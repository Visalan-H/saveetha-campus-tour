import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { createWalkerAvatar } from '../src/avatar.js';
import { climbAt, climbPose, createBoarding, wayToDoor } from '../src/boarding.js';
import { coachMeshes } from '../src/coach.js';
import { NearbyDetail } from '../src/nearby.js';
import { BOUND } from '../src/site.js';
import { createGarage, parked, parkVehicle, vehicleBox, vehicleNear, VEHICLES } from '../src/vehicles.js';
import { WalkControls } from '../src/walk.js';

class Walker extends WalkControls { bind() {} }
const BUS = VEHICLES.bus;

// The dials are painted on a canvas, which Node does not have.
const blank = (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const gradient = () => ({ addColorStop() {} });
const drawn = { createImageData: blank, getImageData: (x, y, w, h) => blank(w, h), measureText: () => ({ width: 1 }), createLinearGradient: gradient, createRadialGradient: gradient };
globalThis.document = { createElement: () => ({ getContext: () => new Proxy(drawn, { get: (o, key) => o[key] ?? (() => {}), set: () => true }) }) };

function atBus({ from = [-1.95, -2], third = true, scenes = true, others = [], kind = 'bus', x = 440 } = {}) {
  // Only this test's own vehicle is parked.
  parked.length = 0;
  const z = -222, box = vehicleBox(kind, { x, z, heading: 0 });
  const world = { circles: [], boxes: [], obbs: [...others.map(([dx, dz]) => vehicleBox('bus', { x: x + dx, z: z + dz, heading: 0 })), box], arcs: [], polygons: [], foliage: [], bound: BOUND };
  const mesh = () => new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 1);
  const set = new NearbyDetail(new THREE.Scene(), [{ within: 10, meshes: [mesh()] }], [{ matrix: new THREE.Matrix4().setPosition(x, 0, z), color: new THREE.Color('#aa2222') }]);
  parkVehicle(kind, set, 0, { x, z, heading: 0, box });
  const avatar = createWalkerAvatar('male'), camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.2, 800), cues = [], shown = [];
  const walker = new Walker(camera, null, world, {
    stick: { classList: { remove() {} } }, garage: createGarage(new THREE.Scene()), avatar,
    bicycle: { group: new THREE.Group(), update() {}, park() {} }, onBoarding: (on) => shown.push(on),
  });
  camera.position.set(x + from[0], 1.65, z + from[1]);
  walker.enable();
  walker.setThirdPerson(third);
  if (scenes) walker.boardBus = createBoarding({ avatar, onCue: (cue) => cues.push(cue) });
  walker.update(1 / 60);
  return { walker, avatar, camera, world, box, cues, shown, vehicle: vehicleNear(walker.pos) };
}

function play(walker, each) {
  let seconds = 0;
  while (walker.boarding) {
    walker.update(1 / 60);
    seconds += 1 / 60;
    each?.(seconds);
    assert.ok(seconds < 14, 'the scene ends by itself');
  }
  return seconds;
}

test('a student walks through the open door and drives from the seat', () => {
  const { walker, avatar, camera, cues, shown, vehicle } = atBus();
  walker.toggleRide();
  const door = walker.mount.group.getObjectByName('bus-door'), { group } = walker.mount, seen = new THREE.Vector3();
  let crossed = false;
  const seconds = play(walker, () => {
    assert.equal(walker.ride?.speed, 0, 'the bus waits');
    if (!avatar.group.visible) return;
    group.worldToLocal(seen.copy(avatar.group.position));
    if (Math.abs(seen.x + 1.26) < 0.12) {
      crossed = true;
      assert.ok(seen.z > -5.03 && seen.z < -4.16, 'through the doorway');
      assert.ok(Math.abs(door.rotation.y) > 1, 'the door is open');
    }
  });
  assert.ok(crossed && seconds > 3 && seconds < 6, `${seconds.toFixed(1)} s`);
  assert.deepEqual([...new Set(cues)], ['open', 'step', 'shut', 'start']);
  assert.deepEqual(shown, [true, false]);
  assert.equal(walker.thirdPerson, false, 'the drive starts from the seat');
  assert.equal(door.rotation.y, 0);
  walker.update(1 / 60);
  assert.ok(camera.position.distanceTo(new THREE.Vector3().copy(BUS.eye).applyMatrix4(group.matrixWorld)) < 0.05);
  // Getting out brings the student to the door and gives the outside view back.
  cues.length = 0;
  walker.toggleRide();
  assert.ok(walker.ride && walker.boarding);
  let before = null;
  assert.ok(play(walker, () => { if (walker.boarding) before = camera.position.clone(); }) < 5);
  walker.update(1 / 60);
  assert.ok(camera.position.distanceTo(before) < 0.4, 'the view does not jump when the scene ends');
  assert.equal(walker.ride, null);
  assert.equal(walker.thirdPerson, true);
  assert.equal(avatar.head.visible, true);
  assert.deepEqual([...new Set(cues)], ['stop', 'open', 'step', 'shut']);
  assert.ok(Math.hypot(walker.pos.x - vehicle.x - BUS.side, walker.pos.z - vehicle.z - BUS.door) < 0.05);
  walker.disable();
});

test('the scene can be skipped at any moment, in either view, and ends the same way', () => {
  for (const third of [true, false]) for (const moment of [0, 0.4, 1.2, 2.2, 3, 3.8]) {
    const { walker, avatar, vehicle } = atBus({ third });
    walker.toggleRide();
    for (let t = 0; t < moment; t += 1 / 30) walker.update(1 / 30);
    walker.toggleRide();
    assert.equal(walker.boarding, null);
    assert.equal(walker.ride?.spec, BUS);
    assert.equal(walker.thirdPerson, false);
    assert.equal(avatar.head.visible, true);
    walker.pedal('go', true);
    for (let t = 0; t < 1; t += 1 / 30) walker.update(1 / 30);
    assert.ok(walker.ride.speed > 1, 'and the bus drives');
    walker.liftPedals();
    walker.ride.speed = 0;
    walker.toggleRide();
    walker.update(1 / 30);
    walker.toggleRide();
    assert.equal(walker.ride, null);
    assert.equal(walker.thirdPerson, third);
  }
});

test('leaving the walk in the middle of the scene puts the bus back', () => {
  const { walker, avatar, shown, vehicle } = atBus();
  walker.toggleRide();
  for (let i = 0; i < 100; i++) walker.update(1 / 30);
  walker.disable();
  assert.equal(walker.boarding, null);
  assert.equal(walker.ride, null);
  assert.equal(vehicle.taken, false);
  assert.equal(avatar.head.visible, true);
  assert.equal(shown.at(-1), false);
});

test('only buses play the scene, and without it both ways take no time', () => {
  const plain = atBus({ scenes: false });
  plain.walker.toggleRide();
  assert.equal(plain.walker.boarding, null);
  assert.equal(plain.walker.thirdPerson, false);
  plain.walker.toggleRide();
  assert.equal(plain.walker.ride, null);
  assert.equal(plain.walker.thirdPerson, true);
  const car = atBus({ kind: 'saloon', from: [1.6, 0] });
  car.walker.toggleRide();
  assert.equal(car.walker.ride.spec, VEHICLES.saloon);
  assert.equal(car.walker.boarding, null);
  car.walker.disable();
});

test('the way to the door goes round the bus from every side and stops at a blocked line', () => {
  const free = () => true;
  for (const from of [[-1.9, 4], [-1.9, -5], [0, -6.2], [1.9, -3], [1.9, 5], [0, 6.2]]) {
    const { points } = wayToDoor({ x: from[0], z: from[1] }, BUS, free);
    for (let i = 1; i < points.length; i++) for (let k = 0; k <= 40; k++) {
      const [x, z] = points[i].map((v, axis) => points[i - 1][axis] + (v - points[i - 1][axis]) * k / 40);
      assert.ok(Math.abs(x) > 1.27 || Math.abs(z) > 5.5, `${from}: ${x.toFixed(2)},${z.toFixed(2)}`);
    }
  }
  const ahead = wayToDoor({ x: 1.9, z: 0 }, BUS, free), round = wayToDoor({ x: 1.9, z: 0 }, BUS, ([, a], [, b]) => a > -5.7 && b > -5.7);
  assert.ok(ahead.points.every(([, z]) => z < 0.01) && round.points.some(([, z]) => z > 5));
  assert.equal(wayToDoor({ x: 1.9, z: 0 }, BUS, () => false), null);
});

test('each shoe rests on its step while the other one swings', () => {
  const way = [[-1.75, 0, 0, 0.78], [-1.09, 0.52, 0, 0.78], [-0.84, 0.78, 0, 0.78], [-0.6, 1.05, 0, 0.74]];
  for (let q = 0; q <= way.length; q += 0.05) {
    const body = climbAt(way, q), pose = climbPose(body, -Math.PI / 2), i = Math.min(3, Math.floor(q)), planted = i % 2 ? body.right : body.left;
    assert.ok(Math.abs(planted.x - way[i][0]) < 1e-9 && planted.y === way[i][1]);
    const [thigh, shin] = i % 2 ? [pose.rThigh, pose.rShin] : [pose.lThigh, pose.lShin];
    const ankle = body.hip - 0.4 * Math.cos(thigh) - 0.37 * Math.cos(thigh + shin);
    if (Math.hypot(planted.x - body.x, planted.y + 0.063 - body.hip) < 0.768) assert.ok(Math.abs(ankle - planted.y - 0.063) < 0.01, `${q.toFixed(2)}: ${(ankle - planted.y).toFixed(3)}`);
  }
});

test('a stalled bus starts again for the next driver, and a car does not', () => {
  for (const [kind, from, stays] of [['bus', [-1.95, -2], false], ['saloon', [1.6, 0], true]]) {
    const { walker, vehicle } = atBus({ kind, from, scenes: false });
    walker.toggleRide();
    Object.assign(walker.ride, { damage: 1, frontDamage: 0.9, stalled: true });
    walker.toggleRide();
    walker.update(1 / 60);
    walker.toggleRide();
    assert.equal(walker.ride.stalled, stays, kind);
    walker.pedal('go', true);
    for (let i = 0; i < 60; i++) walker.update(1 / 60);
    assert.equal(walker.ride.speed > 1, !stays, kind);
    walker.disable();
  }
});

test('the view from behind skips the leaves up to the bus, but never cuts another vehicle open', () => {
  const alone = atBus({ scenes: false });
  alone.walker.toggleRide();
  alone.walker.setThirdPerson(true);
  for (let i = 0; i < 60; i++) alone.walker.update(1 / 60);
  assert.ok(alone.camera.near > 4 && alone.camera.near < alone.walker.camDist - BUS.box.hv);
  alone.walker.setThirdPerson(false);
  alone.walker.update(1 / 60);
  assert.equal(alone.camera.near, 0.2);
  alone.walker.disable();
  const close = atBus({ scenes: false, others: [[4.3, 6]] });
  close.walker.toggleRide();
  close.walker.setThirdPerson(true);
  for (let i = 0; i < 60; i++) close.walker.update(1 / 60);
  assert.ok(close.camera.near < 1, `${close.camera.near}`);
  close.walker.disable();
  assert.equal(close.camera.near, 0.2);
});

test('the shut door of the coach in use fills the hole in its side exactly', () => {
  const wheels = { group: new THREE.Group(), material: new THREE.MeshBasicMaterial() }, [body, , glass] = coachMeshes(1, { wheels }), { leaves } = coachMeshes(1, { wheels });
  const area = (g) => {
    const p = g.attributes.position, at = [0, 1, 2].map(() => new THREE.Vector3()), t = new THREE.Triangle(...at);
    let sum = 0;
    for (let i = 0; i < g.index.count; i += 3) {
      at.forEach((v, k) => v.fromBufferAttribute(p, g.index.getX(i + k)));
      sum += t.getArea();
    }
    return sum;
  };
  // The nose curves back above the sill, so each leaf is a little under its flat size.
  for (const [whole, parts] of [[body, leaves.map(([coat]) => coat)], [glass, leaves.map(([, , pane]) => pane)]]) {
    for (const leaf of parts) assert.ok(Math.abs(area(leaf.geometry) - 0.435 * 2.3) < 0.09, 'half of the doorway');
    assert.ok(area(whole.geometry) > 90);
  }
});

test('the skip button stays in reach while the scene hides the other controls', () => {
  const page = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
  const hidden = page.match(/body\.filming :is\(([^)]*)\)/)[1].split(', ');
  assert.ok(hidden.includes('.tour') && !hidden.includes('#skip-boarding'));
  const tour = page.slice(page.indexOf('<div class="tour"'), page.indexOf('<button id="map-near"'));
  const before = tour.slice(0, tour.indexOf('id="skip-boarding"'));
  assert.equal(before.match(/<div\b/g).length, before.match(/<\/div>/g).length, 'outside the hidden panel');
});
