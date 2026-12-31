import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildBenchWalk, plantBenchWalk } from '../src/bench-walk.js';
import { buildFoodCourts } from '../src/food-courts.js';
import { pushOutOfObb } from '../src/collision.js';

const context = new Proxy({}, { get: (o, key) => o[key] ?? ((...a) => (key === 'measureText' ? { width: 10 } : key === 'getImageData' || key === 'createImageData' ? { data: new Uint8ClampedArray(a.at(-2) * a.at(-1) * 4) } : { addColorStop() {} })), set: (o, key, value) => { o[key] = value; return true; } });
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => context }) };
globalThis.Path2D ??= class { moveTo() {} lineTo() {} closePath() {} bezierCurveTo() {} quadraticCurveTo() {} arc() {} rect() {} };

const map = { image: {}, repeat: { set() {} }, clone() { return this; } };
const slot = { map, bump: null };

function walk(tier) {
  const scene = new THREE.Scene(), site = { obbs: [], kerbs: [], lamps: [] };
  buildBenchWalk(scene, {}, { tier }, site);
  return { scene, ...site };
}
function triangles(scene) {
  let count = 0;
  scene.traverse((o) => { if (o.isMesh) count += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1); });
  return count;
}
test('walk builds within budget and seats face the road', () => {
  for (const tier of ['low', 'high']) {
    const { scene, obbs, lamps } = walk(tier);
    assert.ok(scene.children.length <= 10);
    assert.ok(triangles(scene) < 70000);
    assert.equal(obbs.filter((o) => o.seat?.faceZ === 1).length, 13);
    assert.ok(obbs.every((o) => o.x > -180 && o.z + o.hv < 98));
    assert.equal(lamps.length, 5);
    const seat = obbs.find((o) => o.seat), p = { x: seat.x, z: seat.z };
    assert.equal(pushOutOfObb(p, .3, seat), true);
    assert.ok(Math.abs(p.z-seat.z) >= seat.hv);
    const plants = plantBenchWalk();
    assert.equal(plants.trees.length, plants.trunks.length);
    assert.ok(plants.trunks.every((t) => t.r >= .2 && t.r <= .3));
  }
  assert.ok(triangles(walk('low').scene) < triangles(walk('high').scene));
});
test('drums stand clear of benches and trees, on the road side', () => {
  const { obbs } = walk('high'), drums = obbs.filter((o) => o.hu === .44);
  assert.equal(drums.length, 3);
  for (const d of drums) {
    assert.ok(d.z > 96);
    for (const b of obbs) if (b.seat) assert.ok(Math.abs(b.x - d.x) > b.hu + d.hu);
    for (const t of plantBenchWalk().trunks) assert.ok(Math.abs(t.x - d.x) > t.r + d.hu);
  }
});
test('stall fence leaves both entries open and stops walkers elsewhere', () => {
  const scene = new THREE.Scene();
  const { obbs } = buildFoodCourts(scene, { paving: slot, paint: slot, concrete: slot });
  const fence = obbs.filter((o) => Math.abs(o.z-106.6) < .01 && o.hv === .05);
  assert.equal(fence.length, 3);
  for (const x of [-166, -176]) assert.ok(fence.every((o) => !pushOutOfObb({ x, z: 106.6 }, .3, o)));
  assert.ok(fence.some((o) => pushOutOfObb({ x: -159, z: 106.6 }, .3, o)));
});
test('stalls leave the spawn open and keep the truss under the roof sheet', () => {
  const scene = new THREE.Scene();
  const { obbs, circles } = buildFoodCourts(scene, { paving: slot, paint: slot, concrete: slot });
  const spawn = { x: -166, z: 110 };
  assert.ok(obbs.every((o) => !pushOutOfObb({ ...spawn }, .3, o)));
  assert.ok(circles.every((c) => Math.hypot(c.x - spawn.x, c.z - spawn.z) > c.r + .3));
  const stalls = scene.children.filter((o) => o.name.startsWith('road-food-'));
  assert.equal(stalls.length, 4);
  assert.ok(stalls.reduce((n, o) => n + triangles(o), 0) < 12000);
  const sheet = (z) => 3.9 - Math.abs(z - 115) * .08;
  const truss = scene.children.find((o) => o.material?.color?.getHex() === 0xe7e6dd).geometry.attributes.position;
  let checked = 0;
  for (let i = 0; i < truss.count; i++) {
    const x = truss.getX(i), y = truss.getY(i), z = truss.getZ(i);
    if (Math.abs(x + 166) > 19.2 || Math.abs(z - 115) > 7 || y < 2.9) continue;
    assert.ok(y < sheet(z), `truss above the sheet at ${x}, ${y}, ${z}`);
    checked++;
  }
  assert.ok(checked > 500);
});
test('the water drum and tub by the stall fence stop a walker on the shed side', () => {
  const { obbs } = buildFoodCourts(new THREE.Scene(), { paving: slot, paint: slot, concrete: slot });
  for (const x of [-160.4, -161.37]) assert.ok(obbs.some((o) => pushOutOfObb({ x, z: 107.1 }, .3, o) && o.maxY < 1));
});
