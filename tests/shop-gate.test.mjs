import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildShopGate, plantShopGate } from '../src/shop-gate.js';
import { GATE_S, ROW, rowPoint } from '../src/nursing-site.js';
import { move } from '../src/collision.js';

for (const tier of ['low', 'high']) test(`shop gate geometry and passage on ${tier}`, () => {
  const scene = new THREE.Scene(), obbs = [];
  buildShopGate(scene, {}, { tier }, { obbs, kerbs: [], lamps: [] });
  assert.ok(scene.children.length <= 5);
  const triangles = scene.children.reduce((n, m) => n + (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3, 0);
  assert.ok(triangles < 25000, `${triangles} triangles`);
  assert.deepEqual(plantShopGate(), { trees: [], trunks: [], shrubs: [] });
  const world = { circles: [], boxes: [], obbs };
  for (const direction of [-1, 1]) {
    const open = rowPoint(GATE_S - 2 * direction, -1.8);
    move(open, ROW.ux * 4 * direction, ROW.uz * 4 * direction, .3, world);
    const end = rowPoint(GATE_S + 2 * direction, -1.8);
    assert.ok(Math.hypot(open.x - end.x, open.z - end.z) < .01);
    const closed = rowPoint(GATE_S - 2 * direction, 1.8);
    move(closed, ROW.ux * 4 * direction, ROW.uz * 4 * direction, .3, world);
    const gate = rowPoint(GATE_S, 1.8);
    assert.ok(((closed.x - gate.x) * ROW.ux + (closed.z - gate.z) * ROW.uz) * direction < 0);
    const car = rowPoint(GATE_S - 3 * direction, -1.8);
    move(car, ROW.ux * 6 * direction, ROW.uz * 6 * direction, 1.65, world);
    const carEnd = rowPoint(GATE_S + 3 * direction, -1.8);
    assert.ok(Math.hypot(car.x - carEnd.x, car.z - carEnd.z) < .01);
  }
});
