import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildAnanya, plantAnanya } from '../src/ananya.js';
import { ANANYA, POLE, onShopRoad } from '../src/nursing-site.js';
import { onRoad } from '../src/site.js';
import { resolveHit } from '../src/collision.js';

function built(tier) {
  const scene = new THREE.Scene(), obbs = [];
  buildAnanya(scene, {}, { tier }, { obbs, kerbs: [], lamps: [] });
  scene.updateMatrixWorld(true);
  let triangles = 0;
  for (const { geometry } of scene.children) triangles += (geometry.index ? geometry.index.count : geometry.attributes.position.count) / 3;
  return { scene, obbs, triangles };
}

test('builds on low and high within its budget, with less on low', () => {
  const low = built('low'), high = built('high');
  for (const { scene } of [low, high]) {
    assert.ok(scene.children.length <= 6);
    for (const m of scene.children) assert.ok(m.name.startsWith('ananya-') && m.geometry.attributes.position.array.every(Number.isFinite), m.name);
  }
  assert.ok(high.triangles <= 25000, `${high.triangles}`);
  assert.ok(low.triangles < high.triangles * .6, `${low.triangles}`);
});

test('everything solid or standing stays off the roads', () => {
  const { scene, obbs } = built('high'), point = new THREE.Vector3();
  for (const m of scene.children) {
    const at = m.geometry.attributes.position;
    for (let i = 0; i < at.count; i++) {
      point.fromBufferAttribute(at, i);
      // The raised arm may lean out over the lane.
      if (point.y < 2.6) assert.ok(!onRoad(point.x, point.z) && !onShopRoad(point.x, point.z), `${m.name} at ${point.x.toFixed(2)}, ${point.z.toFixed(2)}`);
    }
  }
  for (const b of [...obbs, ...plantAnanya().trunks]) assert.ok(!onRoad(b.x, b.z, .2) && !onShopRoad(b.x, b.z, .2), `${b.x}, ${b.z}`);
});

test('the shed, the post and the trunks stop a walker', () => {
  const { obbs } = built('high'), { trunks } = plantAnanya();
  const inside = (x, z) => resolveHit({ x, z }, .24, { circles: trunks, boxes: [], obbs });
  assert.ok(inside(ANANYA.x, ANANYA.z));
  assert.ok(inside(ANANYA.x, ANANYA.z + ANANYA.d / 2));
  assert.ok(inside(POLE.x, POLE.z));
  for (const trunk of trunks) assert.ok(inside(trunk.x, trunk.z));
  // The strip between the rubble edge and the road stays open.
  for (let x = ANANYA.x - 5; x <= POLE.x + 1; x += .5) assert.ok(!inside(x, 97.3), `blocked at ${x}`);
});

test('the arm rises to about 75 degrees and reaches over five metres up', () => {
  const things = built('high').scene.getObjectByName('ananya-things'), at = things.geometry.attributes.position;
  let top = 0, tip = 0;
  for (let i = 0; i < at.count; i++) if (at.getY(i) > top) [top, tip] = [at.getY(i), at.getX(i)];
  assert.ok(top > 6 && top < 6.6, `${top}`);
  assert.ok(Math.abs(Math.atan2(top - 1, tip - POLE.x) - 75 * Math.PI / 180) < .05);
});

test('each tree has its trunk', () => {
  const { trees, trunks } = plantAnanya();
  assert.equal(trees.length, 3);
  for (const tree of trees) assert.ok(trunks.some((t) => t.x === tree.x && t.z === tree.z));
});
