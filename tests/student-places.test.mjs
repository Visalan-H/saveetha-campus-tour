import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMinds } from '../src/student-minds.js';
import { createGroupMinds, gateRoute } from '../src/student-places.js';
import {
  AVENUE_LENGTH, DOOR_ROUTE, GATE, avenuePoint, collegeEntryHeight, inEntranceBed, onPorchDrive,
  onRoadsideApproach, planSite, worldToBlock,
} from '../src/site.js';

const context = new Proxy({}, { get: (o, key) => o[key] ?? ((...a) => (key === 'measureText' ? { width: 10 } : key === 'getImageData' || key === 'createImageData' ? { data: new Uint8ClampedArray(a.at(-2) * a.at(-1) * 4) } : { addColorStop() {} })), set: (o, key, value) => { o[key] = value; return true; } });
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => context }) };
globalThis.Path2D ??= class { moveTo() {} lineTo() {} closePath() {} rect() {} arc() {} ellipse() {} quadraticCurveTo() {} bezierCurveTo() {} };
const { Scene } = await import('three');
const T = await import('../src/textures.js');
const { blockColliders } = await import('../src/block.js');
const { buildLandscape } = await import('../src/landscape.js');
const { buildCampusFeatures } = await import('../src/campus-features.js');
const { buildEntranceArch } = await import('../src/temple.js');
const { pickQuality } = await import('../src/quality.js');
const { canStand } = await import('../src/stand.js');
const { floorAt } = await import('../src/walk.js');

// Everything solid along the palm road and round the doors, gathered as the tour does.
const q = pickQuality({ override: 'low' }), leaf = T.leafCluster(71, false);
const tex = {
  concrete: T.concrete(64, 1), paint: T.concrete(64, 1), weathered: T.concrete(64, 1), paving: T.paving(64, 1), courtPavers: T.canvasTexture(T.interlockingPavers()),
  grass: T.grass(64, 1), road: T.road(1), glass: T.glass(), frond: T.palmFrond(), leaves: leaf, flowers: leaf, creeper: leaf, palmBark: T.palmBark(), royalBark: T.royalBark(), treeBark: T.treeBark(), blob: T.blob(),
};
const block = blockColliders(), land = buildLandscape(new Scene(), tex, q).colliders, features = buildCampusFeatures(tex, q).colliders;
const built = {
  circles: [...block.circles, ...features.circles, ...planSite(q).trunks.filter((p) => !onRoadsideApproach(p.x, p.z))],
  boxes: land.boxes,
  obbs: [...block.obbs, ...land.obbs, ...features.obbs, ...buildEntranceArch(tex).obbs],
  arcs: [...(block.arcs ?? []), ...(features.arcs ?? [])],
  polygons: land.polygons ?? [],
};
// Only what stands near the students, so that ten minutes of them stay quick to check.
const places = [...gateRoute(), ...createGroupMinds({ count: 5, seed: 1 }).students];
for (let d = 0; d < AVENUE_LENGTH + 10; d += 5) places.push(avenuePoint(d));
const near = (c) => places.some((p) => Math.hypot(c.x - p.x, c.z - p.z) < 25 + (c.r ?? c.rOut ?? Math.hypot(c.hu, c.hv)));
const world = { ...built, circles: built.circles.filter(near), obbs: built.obbs.filter(near) };
const free = (x, z, radius = 0.25) => canStand(x, z, floorAt(x, z), world, radius);
const DT = 1 / 20;
const apart = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const turn = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
const yawTo = (from, to) => Math.atan2(from.x - to.x, from.z - to.z);
const finite = (s) => [s.x, s.y, s.z, s.yaw, s.speed, s.phase, s.lift, s.headYaw, s.chat ?? 0].every(Number.isFinite);

function run(minds, seconds, around = {}, each = () => {}) {
  const state = { visitor: null, vehicle: null, canStand: free, groundAt: floorAt, ...around }, v = state.vehicle;
  for (let t = 0; t < seconds; t += DT) {
    if (v) {
      v.x -= Math.sin(v.heading) * v.speed * DT;
      v.z -= Math.cos(v.heading) * v.speed * DT;
    }
    minds.step(DT, state);
    each(t);
  }
}

// Every student is clear of solid things and of each other.
function sound(students, gap = 0.45) {
  students.forEach((s, i) => {
    assert.ok(finite(s), 'finite');
    assert.ok(free(s.x, s.z), `student ${s.id} is inside something at ${s.x.toFixed(1)}, ${s.z.toFixed(1)}`);
    for (let k = 0; k < i; k++) assert.ok(apart(s, students[k]) > gap, `students ${k} and ${i} overlap`);
  });
}

const gate = (count = 5) => createMinds({ count, route: gateRoute(), seed: 135, firstId: 20, bags: true });
const groups = (count = 5) => createGroupMinds({ count, seed: 136, firstId: 30 });

test('the gate route runs from outside the gate along the road edge to the college end', () => {
  const route = gateRoute();
  const out = (p) => (p.x - GATE.x) * (GATE.x - avenuePoint(0).x) + (p.z - GATE.z) * (GATE.z - avenuePoint(0).z);
  assert.ok(out(route[0]) > 0, 'starts outside');
  assert.ok(apart(route.at(-1), avenuePoint(0)) < 15, 'ends near the college');
  // Halfway along the road it hugs one edge.
  const minds = createMinds({ count: 1, route, seed: 1 }), [s] = minds.students;
  run(minds, 600, {}, () => {
    if (apart(s, avenuePoint(AVENUE_LENGTH / 2)) < 20) {
      const side = Math.abs((s.x - avenuePoint(0).x) * (GATE.z - avenuePoint(0).z) - (s.z - avenuePoint(0).z) * (GATE.x - avenuePoint(0).x)) / AVENUE_LENGTH;
      assert.ok(side > 2 && side < 4, `${side.toFixed(1)} m from the middle`);
    }
  });
});

test('gate students walk ten minutes both ways without touching anything or each other', () => {
  const minds = gate(), { students } = minds;
  const reached = students.map(() => ({ gate: false, college: false }));
  run(minds, 600, {}, () => {
    sound(students);
    students.forEach((s, i) => {
      reached[i].gate ||= apart(s, GATE) < 4;
      reached[i].college ||= apart(s, avenuePoint(9)) < 4;
    });
  });
  assert.ok(reached.every((r) => r.gate && r.college), 'everyone walks the whole road');
});

test('gate students get out of the way of a car on the road and walk on', () => {
  const minds = gate(), { students } = minds;
  let jumps = 0;
  for (let pass = 0; pass < 20; pass++) {
    run(minds, 7);
    // A car comes up behind one of them, close to their edge of the road.
    const s = students[pass % students.length], at = (s.x - avenuePoint(0).x) * (GATE.x - avenuePoint(0).x) / AVENUE_LENGTH + (s.z - avenuePoint(0).z) * (GATE.z - avenuePoint(0).z) / AVENUE_LENGTH;
    if (at > AVENUE_LENGTH - 20) continue;
    const from = avenuePoint(at - 14, -2), to = avenuePoint(at, -2);
    const vehicle = { x: from.x, z: from.z, heading: yawTo(from, to), speed: 7, hu: 0.9, hv: 2 };
    run(minds, 4, { vehicle }, () => {
      // Two passing each other can jump to the same place, so only walls and the car are checked here.
      sound(students, -1);
      if (students.some((o) => o.lift > 0.1)) jumps++;
      for (const o of students) {
        const dx = o.x - vehicle.x, dz = o.z - vehicle.z, sin = Math.sin(vehicle.heading), cos = Math.cos(vehicle.heading);
        assert.ok(Math.abs(dx * cos - dz * sin) > vehicle.hu + 0.15 || Math.abs(dx * sin + dz * cos) > vehicle.hv + 0.15, `${o.id} struck`);
      }
    });
  }
  run(minds, 10, {}, () => sound(students));
  assert.ok(jumps > 20, 'students jumped');
  assert.ok(students.every((s) => s.state === 'walk' && s.speed > 0.5), 'all walk on');
});

test('bags are given to most students without changing who they are', () => {
  const plain = createMinds({ count: 8, route: gateRoute(), seed: 5 }).students;
  const bagged = createMinds({ count: 8, route: gateRoute(), seed: 5, bags: true }).students;
  assert.ok(plain.every((s) => !s.bag));
  assert.ok(bagged.filter((s) => s.bag).length > 4 && bagged.some((s) => !s.bag));
  assert.deepEqual(bagged.map(({ bag, ...rest }) => rest), plain);
});

test('groups stand on open forecourt, facing each other, with room to pass', () => {
  for (const [count, sizes] of [[5, [3, 2]], [2, [2]]]) {
    const minds = groups(count), { students } = minds;
    run(minds, 3);
    assert.deepEqual(students.map((s) => s.id), Array.from({ length: count }, (_, i) => 30 + i));
    let first = 0;
    for (const size of sizes) {
      const group = students.slice(first, first += size);
      const middle = { x: group.reduce((sum, s) => sum + s.x, 0) / size, z: group.reduce((sum, s) => sum + s.z, 0) / size };
      for (const s of group) {
        const { u, v } = worldToBlock(s.x, s.z);
        assert.ok(onRoadsideApproach(s.x, s.z) && !onPorchDrive(u, v, 0.5) && !inEntranceBed(u, v, 0.5) && !collegeEntryHeight(u, v));
        for (let i = 1; i < DOOR_ROUTE.length; i++) {
          const [a, b] = [DOOR_ROUTE[i - 1], DOOR_ROUTE[i]], du = b[0] - a[0], dv = b[1] - a[1];
          const k = Math.max(0, Math.min(1, ((u - a[0]) * du + (v - a[1]) * dv) / (du * du + dv * dv)));
          assert.ok(Math.hypot(u - a[0] - du * k, v - a[1] - dv * k) > 2, 'off the way to the doors');
        }
        for (const o of group) if (o !== s) assert.ok(apart(s, o) > 0.79 && apart(s, o) < 1.01, `${apart(s, o)} apart`);
        assert.ok(turn(s.yaw, yawTo(s, middle)) < 0.1, 'faces the group');
      }
      // A walker 0.9 m wide can go all the way round.
      const reach = Math.max(...group.map((s) => apart(s, middle))) + 0.25 + 0.45;
      for (let a = 0; a < 2 * Math.PI; a += 0.2) assert.ok(free(middle.x + Math.cos(a) * reach, middle.z + Math.sin(a) * reach, 0.45));
    }
  }
});

test('talk passes round each group while the others look at the speaker', () => {
  const minds = groups(), { students } = minds;
  const spoke = new Set();
  let looked = 0, listening = 0;
  run(minds, 600, {}, (t) => {
    sound(students, 0.75);
    assert.ok(students.every((s) => s.state === 'chat' && s.speed === 0));
    for (const group of [students.slice(0, 3), students.slice(3)]) {
      const talking = group.filter((s) => s.chat > 0.6);
      assert.ok(talking.length <= 1, 'one talks at a time');
      if (!talking.length || t < 1) continue;
      spoke.add(talking[0].id);
      for (const s of group) if (s !== talking[0]) {
        listening++;
        if (turn(s.yaw + s.headYaw, yawTo(s, talking[0])) < 0.25) looked++;
      }
    }
  });
  assert.equal(spoke.size, 5);
  assert.ok(looked / listening > 0.8, `${(100 * looked / listening).toFixed(0)}% looking`);
});

test('a near visitor gets looks and one walking in moves only the nearest aside', () => {
  const minds = groups(), { students } = minds;
  run(minds, 2);
  const spots = students.map(({ x, z }) => ({ x, z })), s = students[0];
  const beside = { x: s.x - Math.sin(s.yaw + 0.8) * 2.5, z: s.z - Math.cos(s.yaw + 0.8) * 2.5 };
  run(minds, 2, { visitor: beside });
  assert.ok(turn(s.yaw + s.headYaw, yawTo(s, beside)) < 0.25, 'looks at the visitor');

  const visitor = { x: spots[0].x - Math.sin(s.yaw) * 0.3, z: spots[0].z - Math.cos(s.yaw) * 0.3 };
  run(minds, 3, { visitor }, () => sound(students));
  assert.ok(apart(s, spots[0]) > 0.4 && apart(s, visitor) > 0.8, 'stepped aside');
  students.slice(1).forEach((o, i) => assert.ok(apart(o, spots[i + 1]) < 0.05, 'the rest stay'));
  run(minds, 3, {}, () => sound(students));
  students.forEach((o, i) => assert.ok(apart(o, spots[i]) < 0.02, 'back on the spot'));
});

test('a vehicle from any side makes a group jump clear and come back', () => {
  for (const count of [5, 2]) {
    for (let heading = 0; heading < 2 * Math.PI; heading += Math.PI / 4) {
      const minds = groups(count), { students } = minds;
      const spots = students.map(({ x, z }) => ({ x, z }));
      const aim = spots[heading < Math.PI ? 0 : count - 1];
      const vehicle = { x: aim.x + Math.sin(heading) * 12, z: aim.z + Math.cos(heading) * 12, heading, speed: 6, hu: 0.9, hv: 2 };
      let lift = 0;
      run(minds, 4, { vehicle }, () => {
        sound(students);
        for (const s of students) {
          const dx = s.x - vehicle.x, dz = s.z - vehicle.z, sin = Math.sin(heading), cos = Math.cos(heading);
          assert.ok(Math.abs(dx * cos - dz * sin) > vehicle.hu + 0.15 || Math.abs(dx * sin + dz * cos) > vehicle.hv + 0.15, 'struck');
          lift = Math.max(lift, s.lift);
        }
      });
      assert.ok(lift > 0.1, 'jumped');
      run(minds, 5, {}, () => sound(students));
      students.forEach((s, i) => assert.ok(apart(s, spots[i]) < 0.02 && s.lift === 0 && s.state === 'chat', `${s.id} returned`));
    }
  }
});

test('talking turns a student to the visitor and ignores other ids', () => {
  const minds = groups(), { students } = minds;
  run(minds, 2);
  const s = students[1], visitor = { x: s.x + Math.sin(s.yaw) * 1.5, z: s.z + Math.cos(s.yaw) * 1.5 };
  minds.talkTo(s.id, 3);
  minds.talkTo(0, 3);
  minds.talkTo(99, 3);
  run(minds, 2.5, { visitor });
  assert.equal(s.state, 'talk');
  assert.ok(turn(s.yaw, yawTo(s, visitor)) < 0.05 && s.chat < 0.01);
  assert.ok(students.every((o) => o === s || o.state === 'chat'));
  run(minds, 2);
  assert.equal(s.state, 'chat');
});

test('the same seed gives the same groups, and an empty one is harmless', () => {
  const a = groups(), b = groups();
  run(a, 30);
  run(b, 30);
  assert.deepEqual(a.students, b.students);
  const none = groups(0);
  none.step(DT, { visitor: null, vehicle: null });
  assert.deepEqual(none.students, []);
});
