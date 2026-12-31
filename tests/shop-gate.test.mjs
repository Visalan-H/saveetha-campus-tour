import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildShopGate, plantShopGate } from '../src/shop-gate.js';
import { GATE_S, ROW, rowPoint } from '../src/nursing-site.js';
import { move } from '../src/collision.js';

function build(tier) {
  const scene = new THREE.Scene(), obbs = [];
  buildShopGate(scene, {}, { tier }, { obbs, kerbs: [], lamps: [] });
  const triangles = scene.children.reduce((n, m) => n + (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3, 0);
  return { scene, obbs, triangles };
}
// Vertices of one mesh as metres along the road, west of its middle, and up.
function points(scene, name) {
  const p = scene.getObjectByName(`shop-gate-${name}`).geometry.attributes.position, origin = rowPoint(GATE_S, 0);
  return Array.from({ length: p.count }, (_, i) => {
    const dx = p.getX(i) - origin.x, dz = p.getZ(i) - origin.z;
    return { s: dx * ROW.ux + dz * ROW.uz, w: dz * ROW.ux - dx * ROW.uz, y: p.getY(i) };
  });
}

for (const tier of ['low', 'high']) test(`shop gate geometry and passage on ${tier}`, () => {
  const { scene, obbs, triangles } = build(tier);
  assert.ok(scene.children.length <= 5);
  assert.ok(scene.children.every((m) => m.name.startsWith('shop-gate-')));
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

test('the crest steps up to the middle and the open half leaves the road clear', () => {
  const { scene } = build('high'), steel = points(scene, 'steel');
  const top = (from, to) => Math.max(...steel.filter((p) => Math.abs(p.s) < .2 && p.w > from && p.w < to).map((p) => p.y));
  assert.ok(top(0, .4) > top(1.5, 1.8) + .2);
  assert.ok(top(1.5, 1.8) > top(2.6, 2.8) + .15);
  for (const name of ['steel', 'gold']) assert.ok(!points(scene, name).some((p) => p.w < -.1 && p.w > -3.4), `${name} blocks the road`);
  // The tall middle of the swung leaves is at the far end from their post.
  const swung = steel.filter((p) => p.w < -3.45 && p.w > -3.75 && p.y > 2.5);
  assert.ok(swung.length && swung.every((p) => p.s > 1.8));
});

test('low detail is cheaper', () => {
  assert.ok(build('low').triangles < build('high').triangles * .7);
});
