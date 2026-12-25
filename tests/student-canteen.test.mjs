import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { GATE, TURNSTILES } from '../src/canteen-works.js';
import { buildFoodCourts } from '../src/food-courts.js';
import { diningPoint } from '../src/food-sites.js';
import { SHOPS } from '../src/menus.js';
import { canStand } from '../src/stand.js';
import { createCanteenMinds } from '../src/student-canteen.js';
import { createTurnstile } from '../src/turnstile.js';
import { floorAt } from '../src/walk.js';

const context = new Proxy({}, { get: (o, key) => o[key] ?? ((...a) => (key === 'measureText' ? { width: 10 } : key === 'getImageData' || key === 'createImageData' ? { data: new Uint8ClampedArray(a.at(-2) * a.at(-1) * 4) } : { addColorStop() {} })), set: (o, key, value) => { o[key] = value; return true; } });
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => context }) };
globalThis.Path2D ??= class { moveTo() {} lineTo() {} closePath() {} bezierCurveTo() {} quadraticCurveTo() {} arc() {} rect() {} };

const map = { image: {}, repeat: { set() {} }, clone() { return this; } };
const slot = { map, bump: null };
const world = buildFoodCourts(new Scene(), { paving: slot, paint: slot, concrete: slot });
const free = (x, z) => canStand(x, z, floorAt(x, z), world, 0.2);
const origin = diningPoint(0, 0), along = diningPoint(1, 0);
const local = (p) => ({
  x: (p.x - origin.x) * (along.x - origin.x) + (p.z - origin.z) * (along.z - origin.z),
  z: (p.z - origin.z) * (along.x - origin.x) - (p.x - origin.x) * (along.z - origin.z),
});

const make = (count, rotors = gates()) => createCanteenMinds({ count, seed: 134, firstId: 20, rotors });
// Fresh turnstiles each time, since a rotor keeps its angle.
function gates() {
  const angle = Math.atan2(along.z - origin.z, along.x - origin.x) + Math.PI;
  return TURNSTILES.map((x) => createTurnstile(diningPoint(x, GATE.z), angle, { rotation: {} }));
}
function run(minds, seconds, around = {}, each = () => {}) {
  const calm = { visitor: null, vehicle: null, canStand: free, groundAt: floorAt, ...around };
  for (let i = 0; i < seconds * 30; i++) {
    minds.step(1 / 30, calm);
    each(i / 30);
  }
}

// Inside a cage the bars are the turnstile's own physics, not the fixed colliders.
for (const count of [4, 10]) {
  test(`${count} students eat and leave for 20 minutes without touching anything`, () => {
    const rotors = gates(), minds = make(count, rotors), { students } = minds;
    const ate = new Set(), left = new Set(), was = students.map((s) => local(s).z);
    const turns = rotors.map((t) => ({ t, theta: t.rotor.theta, count: 0 }));
    let seated = 0, frames = 0;
    run(minds, 1200, {}, () => {
      frames++;
      students.forEach((s, i) => {
        assert.ok([s.x, s.y, s.z, s.yaw, s.speed, s.phase, s.sit, s.eat, s.chat, s.headYaw].every(Number.isFinite));
        const at = local(s);
        if (s.sit === 0) assert.ok(free(s.x, s.z), `student ${i} inside something at ${at.x.toFixed(2)}, ${at.z.toFixed(2)}`);
        if (s.sit === 1) {
          seated++;
          if (s.eat > 0.9) ate.add(i);
        }
        // Northwards across the gate line is the way out.
        if (at.x < -15 && was[i] < GATE.z && at.z >= GATE.z) left.add(i);
        was[i] = at.z;
        for (let k = 0; k < i; k++) {
          const other = students[k], apart = Math.hypot(s.x - other.x, s.z - other.z);
          assert.ok(apart >= (s.sit === 1 && other.sit === 1 ? 0.5 : 0.4), `${i} and ${k} are ${apart.toFixed(2)} m apart at ${at.x.toFixed(2)}, ${at.z.toFixed(2)}`);
        }
      });
      for (const turn of turns) {
        if (turn.t.rotor.rest !== turn.theta) turn.count++;
        turn.theta = turn.t.rotor.rest;
      }
    });
    assert.equal(ate.size, count, 'everyone eats');
    assert.equal(left.size, count, 'everyone leaves');
    assert.ok(turns.every((turn) => turn.count >= count), `gates turned ${turns.map((t) => t.count)}`);
    assert.ok(seated / frames > count * 0.4, `only ${(seated / frames).toFixed(1)} seated at once`);
  });
}

test('the canteen starts busy and film seats and customer spots stay free', () => {
  const minds = make(10), { students } = minds;
  assert.ok(students.filter((s) => s.sit === 1 && s.food).length >= 5);
  assert.equal(students[0].id, 20);
  run(minds, 600, {}, () => {
    for (const s of students) {
      const at = local(s);
      for (const shop of SHOPS) {
        assert.ok(Math.hypot(at.x - shop.x, at.z - 7) > 1.5 || s.speed > 0, 'stood on a film customer spot');
        assert.ok(s.sit === 0 || Math.abs(at.x - shop.table) > 1.5 || at.z < 3.9, 'sat at a film table');
      }
    }
  });
});

test('the same seed and steps give the same movement', () => {
  const a = make(6), b = make(6);
  run(a, 90);
  run(b, 90);
  assert.deepEqual(a.students, b.students);
});

test('a student never enters a cage the visitor stands at', () => {
  for (const x of TURNSTILES) {
    const minds = make(10), visitor = diningPoint(x, GATE.z);
    const cage = world.turnstiles.find((t) => Math.hypot(t.cage.x - visitor.x, t.cage.z - visitor.z) < 0.5);
    let entered = 0;
    const before = minds.students.map(() => false);
    run(minds, 400, { visitor }, () => {
      minds.students.forEach((s, i) => {
        const inside = Math.hypot(s.x - cage.cage.x, s.z - cage.cage.z) < 0.7;
        if (inside && !before[i]) entered++;
        before[i] = inside;
      });
    });
    assert.equal(entered, 0, `cage at ${x}`);
  }
});

test('with the visitor outside the way out, students still leave by the other gate', () => {
  const minds = make(10), visitor = diningPoint(TURNSTILES[1], GATE.z + 1.5);
  const was = minds.students.map((s) => local(s).z);
  let left = 0;
  run(minds, 900, { visitor }, () => {
    minds.students.forEach((s, i) => {
      const at = local(s);
      if (at.x < -15 && was[i] < GATE.z && at.z >= GATE.z) left++;
      was[i] = at.z;
    });
  });
  assert.ok(left > 20, `only ${left} left`);
});

test('standing students make way for the visitor and seated ones turn their heads', () => {
  const minds = make(10), { students } = minds, visitor = diningPoint(-5, 3.07);
  run(minds, 300, { visitor }, () => {
    for (const s of students) if (s.sit === 0) assert.ok(Math.hypot(s.x - visitor.x, s.z - visitor.z) > 0.45);
  });
  const seated = students.find((s) => s.sit === 1);
  const beside = { x: seated.x - Math.sin(seated.yaw + 0.8), z: seated.z - Math.cos(seated.yaw + 0.8) };
  minds.talkTo(seated.id, 3);
  minds.talkTo(999, 3);
  const { x, z, yaw } = seated;
  run(minds, 2, { visitor: beside });
  assert.deepEqual([seated.x, seated.z, seated.yaw, seated.sit, seated.state], [x, z, yaw, 1, 'talk']);
  assert.ok(seated.headYaw > 0.5);
});

test('students jump out of the way of a vehicle and come back', () => {
  const minds = make(4), student = minds.students.find((s) => s.sit === 0);
  const { x, z } = student;
  const vehicle = { x: student.x, z: student.z + 2, heading: 0, speed: 5, hu: 0.4, hv: 1 };
  let jumped = 0;
  run(minds, 0.6, { vehicle }, () => { jumped = Math.max(jumped, student.lift); });
  assert.ok(jumped > 0.2);
  assert.ok(Math.hypot(student.x - x, student.z - z) > 0.4);
  run(minds, 2);
  assert.ok(Math.hypot(student.x - x, student.z - z) < 0.05);
});
