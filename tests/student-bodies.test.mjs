import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createStudentBodies } from '../src/student-bodies.js';
import { figureShapes } from '../src/figure.js';

const student = (id, z, extra = {}) => ({ id, gender: id % 2 ? 'female' : 'male', look: id % 6, x: 0, y: 0, z, yaw: 0, speed: 0, phase: 0, lift: 0, headYaw: 0, state: 'walk', ...extra });
const cameraAt = (z) => ({ position: new THREE.Vector3(0, 1.6, z) });
function setup(tier = 'high') {
  const bodies = createStudentBodies(new THREE.Group(), { tier });
  const crowd = bodies.group.getObjectByName('student-crowd');
  return {
    bodies,
    crowd,
    jointed: () => bodies.group.children.filter((o) => o.name === 'student' && o.visible),
    far: () => Array.from({ length: 128 }, (_, i) => i).filter((i) => i % 2 === 0 && crowd.getVisibleAt(i)).map((i) => i / 2),
  };
}
// World points under the shoes of the one jointed figure on show.
function soles(figure) {
  figure.updateMatrixWorld(true);
  const shoes = [];
  figure.traverse((o) => { if (o.geometry === figureShapes().sole) shoes.push(o); });
  return shoes.map((shoe) => new THREE.Vector3(0, -0.4325, 0).applyMatrix4(shoe.matrixWorld));
}

test('only the nearest few are jointed, up to the tier limit', () => {
  const students = Array.from({ length: 25 }, (_, i) => student(i, -2 - i));
  for (const [tier, limit] of [['low', 2], ['mid', 3], ['high', 5]]) {
    const view = setup(tier);
    view.bodies.update(0.016, students, cameraAt(0));
    assert.deepEqual(view.jointed().map((o) => Math.round(-o.position.z) - 2).sort((a, b) => a - b), [...Array(limit).keys()]);
    assert.deepEqual(view.far(), [...Array(25).keys()].slice(limit));
  }
});

test('a jointed figure is not traded for a barely nearer student', () => {
  const view = setup('low');
  const students = [student(0, -5), student(1, -6), student(2, -7)];
  view.bodies.update(0.016, students, cameraAt(0));
  students[2].z = -5.5;
  view.bodies.update(0.016, students, cameraAt(0));
  assert.deepEqual(view.far(), [2]);
  students[2].z = -3;
  view.bodies.update(0.016, students, cameraAt(0));
  assert.deepEqual(view.far(), [1]);
});

test('students past sight are hidden, without flicker at the edge', () => {
  const view = setup(), students = [student(0, 0)];
  const at = (d) => { view.bodies.update(0.016, students, cameraAt(d)); return view.far().length; };
  assert.equal(at(111), 0);
  assert.equal(at(100), 1);
  assert.equal(at(111), 1);
  assert.equal(at(114), 0);
  assert.equal(at(111), 0);
});

test('a planted foot stays where it is while the body walks over it', () => {
  const view = setup(), walker = student(0, 0, { speed: 1.3 });
  for (let i = 0; i < 100; i++) view.bodies.update(0.05, [walker], cameraAt(3));
  let last = null;
  // The left foot is down for the first half of a cycle and the right for the second.
  for (let k = 1; k < 40; k++) {
    const turn = k / 40, side = turn < 0.5 ? 0 : 1;
    walker.phase = turn * Math.PI * 2;
    walker.z = -turn * 1.4;
    view.bodies.update(0.016, [walker], cameraAt(3));
    const foot = soles(view.jointed()[0])[side];
    if (last?.side === side) assert.ok(Math.hypot(foot.x - last.foot.x, foot.z - last.foot.z) < 0.012, `slid at ${turn}`);
    assert.ok(foot.y > -0.02 && foot.y < 0.05, `off the ground by ${foot.y}`);
    last = { side, foot };
  }
});

test('a standing student has both soles on the ground and a jump lifts them', () => {
  const view = setup(), walker = student(0, 0, { y: 2 });
  view.bodies.update(0.016, [walker], cameraAt(3));
  for (const foot of soles(view.jointed()[0])) assert.ok(Math.abs(foot.y - 2) < 0.01);
  const standing = view.bodies.headAt(0, new THREE.Vector3()).y;
  assert.ok(standing > 3.4 && standing < 3.7);
  walker.lift = 0.5;
  view.bodies.update(0.016, [walker], cameraAt(3));
  for (const foot of soles(view.jointed()[0])) assert.ok(foot.y > 2.5);
  assert.ok(view.bodies.headAt(0, new THREE.Vector3()).y > standing + 0.45);
});

test('heads turn, near and far', () => {
  const view = setup('low'), matrix = new THREE.Matrix4(), turn = new THREE.Euler(0, 0, 0, 'YXZ');
  const students = [student(0, -2, { headYaw: 0.8 }), student(1, -3), student(2, -50, { yaw: 0.3, headYaw: -0.6 })];
  view.bodies.update(0.016, students, cameraAt(0));
  const near = view.jointed().find((o) => o.position.z === -2);
  let head = null;
  near.traverse((o) => { if (o.geometry === figureShapes().head) head = o.parent; });
  assert.equal(head.rotation.y, 0.8);
  view.crowd.getMatrixAt(5, matrix);
  assert.ok(Math.abs(turn.setFromRotationMatrix(matrix.extractRotation(matrix)).y + 0.3) < 1e-5);
});

test('students can leave, and unknown ids have no head', () => {
  const view = setup('low');
  view.bodies.update(0.016, [student(7, -2), student(8, -3), student(9, -50)], cameraAt(0));
  assert.equal(view.bodies.headAt(3, new THREE.Vector3()), null);
  view.bodies.update(0, [], cameraAt(0));
  assert.equal(view.jointed().length, 0);
  assert.deepEqual(view.far(), []);
  assert.equal(view.bodies.headAt(7, new THREE.Vector3()), null);
});

// Corners of one student's figure in the world, jointed or far.
function corners(view) {
  const points = [], figure = view.jointed()[0];
  const add = (position, index, matrix) => points.push(new THREE.Vector3().fromBufferAttribute(position, index).applyMatrix4(matrix));
  if (figure) {
    figure.updateMatrixWorld(true);
    figure.traverseVisible((o) => { for (let i = 0; o.isMesh && i < o.geometry.attributes.position.count; i++) add(o.geometry.attributes.position, i, o.matrixWorld); });
  } else {
    const matrix = new THREE.Matrix4();
    for (const instance of [0, 1]) {
      const { vertexStart, vertexCount } = view.crowd.getGeometryRangeAt(view.crowd.getGeometryIdAt(instance));
      view.crowd.getMatrixAt(instance, matrix);
      for (let i = vertexStart; i < vertexStart + vertexCount; i++) add(view.crowd.geometry.attributes.position, i, matrix);
    }
  }
  return points;
}
const sitter = (id, extra) => student(id, 0, { sit: 1, seatY: 0.51, tableY: 0.84, state: 'sit', ...extra });
const things = (view, name) => {
  const mesh = view.bodies.group.getObjectByName(name), matrix = new THREE.Matrix4();
  return Array.from({ length: mesh.count }, (_, i) => { mesh.getMatrixAt(i, matrix); return new THREE.Vector3().setFromMatrixPosition(matrix); });
};

test('a sitter has both feet on the floor and rests on the seat, near and far', () => {
  // A far figure is baked at one seat height, so it is held to the canteen's own seats.
  for (const [from, seatY] of [[3, 0.45], [3, 0.55], [50, 0.5], [50, 0.53]]) {
    for (const gender of [0, 1]) {
      const view = setup();
      view.bodies.update(0.016, [sitter(gender, { seatY })], cameraAt(from));
      const points = corners(view);
      assert.ok(Math.abs(Math.min(...points.map((p) => p.y))) < 0.025, `soles ${Math.min(...points.map((p) => p.y))} ${from} ${gender} ${seatY}`);
      // Under the hips, behind the knees.
      const rump = Math.min(...points.filter((p) => Math.abs(p.z) < 0.04 && Math.abs(p.x) < 0.14).map((p) => p.y));
      assert.ok(Math.abs(rump - seatY) < 0.04, `hips ${rump - seatY} off the seat`);
    }
  }
});

test('nothing of a sitter passes through the table top', () => {
  // The nearest table edge is 0.36 ahead of the hips. Heading 0 looks along -z.
  const inTable = (p) => p.z < -0.36 && p.y < 0.838 && p.y > 0.75;
  for (const from of [3, 50]) {
    for (const extra of [{}, { chat: 1 }, { food: true }, { food: true, eat: 0.5 }, { food: true, eat: 1 }]) {
      for (const id of [0, 1, 2, 3]) {
        const view = setup();
        for (let i = 0; i < 8; i++) view.bodies.update(0.7, [sitter(id, extra)], cameraAt(from));
        const through = corners(view).filter(inTable);
        assert.equal(through.length, 0, `${JSON.stringify(extra)} id ${id} from ${from} ${JSON.stringify(through.slice(0, 3))}`);
      }
    }
  }
});

test('the seated head is lower, and sitting down is gradual', () => {
  const view = setup(), one = student(0, 0, { seatY: 0.51 });
  const headAt = (sit) => {
    one.sit = sit;
    view.bodies.update(0.016, [one], cameraAt(3));
    return view.bodies.headAt(0, new THREE.Vector3()).y;
  };
  const heights = Array.from({ length: 11 }, (_, i) => headAt(i / 10));
  assert.ok(heights[0] - heights[10] > 0.2);
  for (let i = 1; i < 11; i++) assert.ok(heights[i] < heights[i - 1] && heights[i - 1] - heights[i] < 0.09);
});

test('a plate is carried in front and then rests on the table', () => {
  for (const from of [3, 50]) {
    const view = setup(), one = student(0, 0, { food: true });
    view.bodies.update(0.016, [one, student(1, -1)], cameraAt(from));
    let [plate, ...rest] = things(view, 'student-plates');
    assert.equal(rest.length, 0);
    assert.ok(plate.z < -0.25 && plate.y > 0.9 && plate.y < 1.2);
    Object.assign(one, { sit: 1, seatY: 0.51, tableY: 0.84 });
    view.bodies.update(0.016, [one], cameraAt(from));
    [plate] = things(view, 'student-plates');
    assert.ok(Math.abs(plate.y - 0.84) < 0.001 && plate.z < -0.45);
    one.food = false;
    view.bodies.update(0.016, [one], cameraAt(from));
    assert.equal(things(view, 'student-plates').length, 0);
  }
});

test('only students with a bag wear one, and only while in sight', () => {
  const view = setup(), students = [student(0, -2), student(1, -3, { bag: true }), student(2, -200, { bag: true })];
  view.bodies.update(0.016, students, cameraAt(0));
  assert.equal(things(view, 'student-bags').length, 1);
  view.bodies.update(0.016, [], cameraAt(0));
  assert.equal(things(view, 'student-bags').length, 0);
});

test('friends standing still do not move as one', () => {
  const view = setup(), students = [student(0, -2), student(6, -3)];
  for (let i = 0; i < 30; i++) view.bodies.update(0.1, students, cameraAt(0));
  const [a, b] = view.jointed().map((figure) => figure.children[0].position.x);
  assert.ok(Math.abs(a - b) > 0.001);
});
