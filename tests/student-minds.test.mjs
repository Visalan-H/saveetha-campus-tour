import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMinds } from '../src/student-minds.js';

const ROUTE = [{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -30 }];
const DT = 1 / 60;
const ANY = () => true;
const world = (more) => ({ visitor: null, vehicle: null, canStand: ANY, ...more });

function run(minds, seconds, state = world(), each = () => {}, dt = DT) {
  for (let t = 0; t < seconds; t += dt) {
    if (state.vehicle) {
      const v = state.vehicle;
      v.x -= Math.sin(v.heading) * v.speed * dt;
      v.z -= Math.cos(v.heading) * v.speed * dt;
    }
    minds.step(dt, state);
    each(t);
  }
}

const one = (seed = 1) => createMinds({ count: 1, route: ROUTE, seed });
const apart = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const turn = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
const finite = (s) => [s.x, s.y, s.z, s.yaw, s.speed, s.phase, s.lift, s.headYaw].every(Number.isFinite);
// Whether a student's body (0.2 m) overlaps the vehicle's footprint.
function struck(s, v) {
  const dx = s.x - v.x, dz = s.z - v.z, sin = Math.sin(v.heading), cos = Math.cos(v.heading);
  return Math.abs(dx * cos - dz * sin) < v.hu + 0.2 && Math.abs(-dx * sin - dz * cos) < v.hv + 0.2;
}
// A vehicle `gap` metres in front of the student, driving at them (or backing into them).
function towards(s, gap, speed, more) {
  const heading = speed < 0 ? s.yaw : s.yaw + Math.PI;
  return { x: s.x - Math.sin(s.yaw) * gap, z: s.z - Math.cos(s.yaw) * gap, heading, speed, hu: 0.4, hv: 1, ...more };
}

test('students start spread along the route, walking both ways at their own pace', () => {
  const minds = createMinds({ count: 5, route: ROUTE, seed: 7 });
  const before = minds.students.map((s) => s.z);
  run(minds, 1);
  const moved = minds.students.map((s, i) => s.z - before[i]);
  assert.ok(moved.some((d) => d > 0.3) && moved.some((d) => d < -0.3), 'both directions');
  assert.ok(Math.max(...before) - Math.min(...before) > 15, 'spread');
  for (const s of minds.students) {
    assert.ok(s.speed > 1.05 && s.speed < 1.55, `speed ${s.speed}`);
    assert.ok(['male', 'female'].includes(s.gender) && s.look >= 0 && s.look <= 5);
  }
  assert.equal(new Set(minds.students.map((s) => s.id)).size, 5);
  const again = createMinds({ count: 5, route: ROUTE, seed: 7 });
  run(again, 1);
  assert.deepEqual(again.students, minds.students);
});

test('a long walk keeps left, never overlaps and turns smoothly at the ends', () => {
  for (const seed of [1, 2, 3]) {
    const minds = createMinds({ count: 8, route: ROUTE, seed });
    const last = minds.students.map((s) => ({ ...s }));
    run(minds, 180, world(), () => {
      minds.students.forEach((s, i) => {
        assert.ok(finite(s));
        assert.ok(Math.abs(s.x) < 0.75 && s.z < 0.05 && s.z > -30.05, `strip ${s.x} ${s.z}`);
        assert.ok(turn(s.yaw, last[i].yaw) < 0.15, 'turn');
        assert.ok(apart(s, last[i]) < 0.05, 'jump');
        // Heading -z, the left side is -x. Heading +z it is +x.
        if (s.z < -2 && s.z > -28) assert.ok(s.x * Math.cos(s.yaw) < 0, 'left');
        Object.assign(last[i], s);
        for (let j = 0; j < i; j++) assert.ok(apart(s, minds.students[j]) > 0.5, 'overlap');
      });
    });
  }
});

test('height follows the route', () => {
  const route = [{ x: 0, y: 1, z: 0 }, { x: 0, y: 1, z: -10 }, { x: 0, y: 3, z: -20 }];
  const minds = createMinds({ count: 3, route, seed: 4 });
  run(minds, 40, world(), () => {
    for (const s of minds.students) assert.ok(Math.abs(s.y - (1 + Math.max(0, -s.z - 10) / 5)) < 0.1, `${s.y} at ${s.z}`);
  });
});

test('the head turns smoothly to a near visitor and back again', () => {
  const minds = one();
  const [s] = minds.students;
  const visitor = { x: s.x + 2, z: s.z - Math.cos(s.yaw) * 3 };
  let last = s.headYaw;
  const smooth = () => {
    assert.ok(Math.abs(s.headYaw - last) < 0.12 && Math.abs(s.headYaw) <= 1.1);
    last = s.headYaw;
  };
  run(minds, 0.5, world({ visitor }), smooth);
  assert.ok(Math.abs(s.headYaw) > 0.3);
  run(minds, 2, world(), smooth);
  assert.ok(Math.abs(s.headYaw) < 0.02);
});

test('a visitor in the way is walked round on standable ground', () => {
  const minds = one();
  const [s] = minds.students;
  const start = s.z, dir = -Math.cos(s.yaw);
  const visitor = { x: s.x, z: s.z + dir * 3 };
  const canStand = (x) => Math.abs(x) < 1.3;
  run(minds, 5, world({ visitor, canStand }), () => {
    assert.ok(apart(s, visitor) > 0.45, `near ${apart(s, visitor)}`);
    assert.ok(canStand(s.x));
  });
  assert.ok((s.z - start) * dir > 4, 'got past');
  assert.ok(Math.abs(Math.abs(s.x) - 0.4) < 0.05, 'back in lane');
});

test('with no free side the student stops and waits, then carries on', () => {
  const minds = one();
  const [s] = minds.students;
  const lane = s.x, dir = -Math.cos(s.yaw);
  const visitor = { x: lane, z: s.z + dir * 3 };
  const canStand = (x) => Math.abs(x - lane) < 0.1;
  run(minds, 5, world({ visitor, canStand }), () => assert.ok(apart(s, visitor) > 0.45 && canStand(s.x)));
  assert.equal(s.speed, 0);
  const stopped = s.z;
  run(minds, 2, world({ canStand }));
  assert.ok((s.z - stopped) * dir > 1.5);
});

for (const [name, speed] of [['driving at', 6], ['reversing at', -4]]) {
  test(`a student jumps clear of a vehicle ${name} them and walks back`, () => {
    const minds = one();
    const [s] = minds.students;
    const lane = s.x;
    const vehicle = towards(s, 12, speed);
    let lift = 0;
    run(minds, 4, world({ vehicle }), () => {
      assert.ok(!struck(s, vehicle));
      lift = Math.max(lift, s.lift);
    });
    assert.ok(lift > 0.1);
    run(minds, 4);
    assert.ok(Math.abs(Math.abs(s.x) - Math.abs(lane)) < 0.05 && s.lift === 0 && s.state === 'walk');
  });
}

test('a vehicle already on top of a student is cleared in one step', () => {
  const minds = one();
  const [s] = minds.students;
  const vehicle = towards(s, 1.3, 12);
  run(minds, 1, world({ vehicle }), () => assert.ok(!struck(s, vehicle)));
});

test('the jump takes the free side', () => {
  for (const free of [1, -1]) {
    const minds = one();
    const [s] = minds.students;
    const lane = s.x;
    const canStand = (x) => (x - lane) * free > -0.05;
    const vehicle = towards(s, 6, 5);
    run(minds, 2, world({ vehicle, canStand }), () => assert.ok(!struck(s, vehicle) && canStand(s.x)));
  }
});

test('a stopped vehicle on the path is never entered and is walked round', () => {
  const minds = one();
  const [s] = minds.students;
  const start = s.z, dir = -Math.cos(s.yaw);
  const vehicle = towards(s, 4, 0);
  run(minds, 8, world({ vehicle }), () => assert.ok(!struck(s, vehicle) && s.lift === 0));
  assert.ok((s.z - start) * dir > 6);
});

test('talking stops a student facing the visitor for the time given', () => {
  const minds = createMinds({ count: 2, route: ROUTE, seed: 3 });
  const [s] = minds.students;
  const visitor = { x: s.x + 1.5, z: s.z };
  const spot = { x: s.x, z: s.z };
  minds.talkTo(s.id, 3);
  run(minds, 2.8, world({ visitor }));
  assert.equal(s.state, 'talk');
  assert.equal(s.speed, 0);
  assert.ok(apart(s, spot) < 0.01);
  assert.ok(turn(s.yaw, Math.atan2(s.x - visitor.x, s.z - visitor.z)) < 0.05);
  run(minds, 1.2);
  assert.equal(s.state, 'walk');
  assert.ok(apart(s, spot) > 0.5);
});

test('a vehicle overrides talking', () => {
  const minds = one();
  const [s] = minds.students;
  minds.talkTo(s.id, 10);
  run(minds, 1);
  const vehicle = towards(s, 8, 6);
  let dodged = false;
  run(minds, 3, world({ vehicle }), () => {
    assert.ok(!struck(s, vehicle));
    dodged ||= s.state === 'dodge';
  });
  assert.ok(dodged);
  assert.equal(s.state, 'talk');
});

test('odd steps and short routes stay finite', () => {
  const short = [{ x: 0, y: 0, z: 0 }, { x: 0.5, y: 0, z: 0 }];
  for (const route of [ROUTE, short]) {
    const minds = createMinds({ count: 5, route, seed: 9 });
    const still = minds.students.map((s) => ({ ...s }));
    minds.step(0, world());
    assert.deepEqual(minds.students, still);
    const [s] = minds.students;
    run(minds, 20, world({ visitor: { x: s.x, z: s.z }, vehicle: towards(s, 0, 0) }), () => {
      minds.students.forEach((each) => assert.ok(finite(each)));
    }, 0.1);
  }
  createMinds({ count: 0, route: ROUTE, seed: 1 }).step(DT, world());
});
