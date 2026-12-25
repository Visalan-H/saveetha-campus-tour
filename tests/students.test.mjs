import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBenchPath } from '../src/bench-path.js';
import { moveAndDetect } from '../src/collision.js';
import { canStand } from '../src/stand.js';
import { createMinds } from '../src/student-minds.js';
import { floorAt } from '../src/walk.js';

const context = new Proxy({}, { get: (o, key) => o[key] ?? ((...a) => (key === 'measureText' ? { width: 10 } : key === 'getImageData' || key === 'createImageData' ? { data: new Uint8ClampedArray(a.at(-2) * a.at(-1) * 4) } : { addColorStop() {} })), set: (o, key, value) => { o[key] = value; return true; } });
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => context }) };
const { benchRoute, createCrowd, letPast } = await import('../src/students.js');

const world = { boxes: [], circles: [], arcs: [], obbs: [] };
buildBenchPath({ add() {}, environment: null }, world.obbs);
const free = (x, z) => canStand(x, z, floorAt(x, z), world, 0.2);
const run = (minds, seconds, around, each) => {
  for (let t = 0; t < seconds; t += 1 / 30) {
    minds.step(1 / 30, { visitor: null, vehicle: null, canStand: free, groundAt: floorAt, ...around });
    each?.(t);
  }
};

test('students cover the whole canteen walk without touching a seat, a ring or each other', () => {
  const minds = createMinds({ count: 5, route: benchRoute(), seed: 134 }), { students } = minds;
  const seen = students.map(() => new Set());
  let closest = Infinity;
  run(minds, 900, {}, () => {
    students.forEach((s, i) => {
      assert.ok(free(s.x, s.z), `student ${i} is inside something at ${s.x.toFixed(1)}, ${s.z.toFixed(1)}`);
      seen[i].add(Math.round(s.x / 10));
      for (let k = 0; k < i; k++) closest = Math.min(closest, Math.hypot(s.x - students[k].x, s.z - students[k].z));
    });
  });
  assert.ok(closest > 0.45, `closest pair ${closest.toFixed(2)} m`);
  const all = new Set(seen.flatMap((places) => [...places]));
  for (const places of seen) assert.ok(places.size >= all.size - 1, 'everyone walks both ways');
});

test('students stay spread out instead of queueing behind the slowest', () => {
  const minds = createMinds({ count: 5, route: benchRoute(), seed: 134 }), { students } = minds;
  let crowded = 0, looks = 0;
  run(minds, 900, {}, (t) => {
    if (t < 300) return;
    looks++;
    if (students.some((s) => students.filter((o) => Math.hypot(o.x - s.x, o.z - s.z) < 4).length > 2)) crowded++;
  });
  assert.ok(crowded / looks < 0.1, `three together ${(100 * crowded / looks).toFixed(0)}% of the time`);
});

test('a student pushed off the walk stands on the lower ground', () => {
  const minds = createMinds({ count: 1, route: benchRoute(), seed: 134 }), [s] = minds.students;
  let gap = 0;
  run(minds, 60, { visitor: { x: s.x, z: s.z } }, (t) => { if (t > 1) gap = Math.max(gap, s.speed < 0.01 ? Math.abs(s.y - floorAt(s.x, s.z)) : 0); });
  assert.ok(gap < 0.05, `feet ${gap.toFixed(2)} m off the ground`);
});

test('the visitor cannot walk through a student', () => {
  const p = { x: 0, z: 0 }, person = { x: 0.05, z: 3, r: 0.15 };
  let closest = Infinity;
  for (let i = 0; i < 60; i++) {
    const { hit } = moveAndDetect(p, 0, 0.1, 0.35, { boxes: [], circles: [], people: [person] });
    assert.equal(hit, false, 'no stumble');
    closest = Math.min(closest, Math.hypot(p.x - person.x, p.z - person.z));
  }
  assert.ok(closest > 0.499);
});

test('a student who will not move lets the visitor squeeze past, then turns solid again', () => {
  const p = { x: 0, z: 0 }, person = { x: 0, z: 1, r: 0.15, pressed: 0 };
  const open = { boxes: [], circles: [], people: [person] };
  const push = (seconds) => {
    for (let t = 0; t < seconds; t += 0.05) {
      moveAndDetect(p, 0, 0.08, 0.35, open);
      letPast([person], p, 0.05);
    }
  };
  push(1);
  assert.ok(p.z < 0.51, 'solid at first');
  push(2);
  assert.ok(p.z > 2, 'past after a moment');
  assert.equal(person.r, 0.15);
  person.pressed = 9;
  letPast([person], null, 0.05);
  assert.equal(person.r, 0.15, 'solid again once the visitor has gone');
});

test('each device gets its number of students, each with their own id and no twins in one place', () => {
  for (const [tier, count] of [['low', 10], ['mid', 25], ['high', 25]]) {
    const places = createCrowd(tier, []), all = places.flatMap((place) => place.students);
    assert.equal(all.length, count);
    assert.equal(new Set(all.map((s) => s.id)).size, count);
    for (const { students } of places) assert.equal(new Set(students.map((s) => s.gender + s.look)).size, students.length);
  }
});
