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
test('walk builds within budget and seats face the lawn', () => {
  for (const tier of ['low', 'high']) {
    const { scene, obbs, lamps } = walk(tier);
    assert.ok(scene.children.length <= 10);
    assert.ok(triangles(scene) < 70000);
    assert.equal(obbs.filter((o) => o.seat?.faceZ === -1).length, 13);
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
test('stall fence leaves both entries open and stops walkers elsewhere', () => {
  const scene = new THREE.Scene();
  const { obbs } = buildFoodCourts(scene, { paving: slot, paint: slot, concrete: slot });
  const fence = obbs.filter((o) => Math.abs(o.z-106.6) < .01 && o.hv === .05);
  assert.equal(fence.length, 3);
  for (const x of [-166, -176]) assert.ok(fence.every((o) => !pushOutOfObb({ x, z: 106.6 }, .3, o)));
  assert.ok(fence.some((o) => pushOutOfObb({ x: -159, z: 106.6 }, .3, o)));
});
