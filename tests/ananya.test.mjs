import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildAnanya, plantAnanya } from '../src/ananya.js';
import { ANANYA, POLE, COLLEGE, onShopRoad } from '../src/nursing-site.js';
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
      assert.ok(!onRoad(point.x, point.z) && !onShopRoad(point.x, point.z), `${m.name} at ${point.x.toFixed(2)}, ${point.z.toFixed(2)}`);
    }
  }
  for (const b of [...obbs, ...plantAnanya().trunks]) assert.ok(!onRoad(b.x, b.z, .2) && !onShopRoad(b.x, b.z, .2), `${b.x}, ${b.z}`);
});

test('the shed stands clear of the lane and the college, its front to the east', () => {
  const { scene } = built('high'), box = new THREE.Box3().setFromObject(scene.getObjectByName('ananya-signs'));
  assert.ok(box.min.x > ANANYA.x + ANANYA.d / 2, 'sign on the east face');
  const shed = new THREE.Box3().setFromObject(scene.getObjectByName('ananya-shed'));
  assert.ok(shed.max.z - shed.min.z > 5.9 && shed.max.x - shed.min.x < 3.5);
  assert.ok(!onShopRoad(ANANYA.x + ANANYA.d / 2, ANANYA.z + ANANYA.w / 2, 1));
  const corner = COLLEGE.find(([, z]) => z === 82);
  assert.ok(shed.min.x > corner[0] && shed.min.z > corner[1]);
});

test('the shed, the stall, the post and the trunks stop a walker', () => {
  const { obbs } = built('high'), { trunks } = plantAnanya();
  const inside = (x, z) => resolveHit({ x, z }, .24, { circles: trunks, boxes: [], obbs });
  assert.ok(inside(ANANYA.x, ANANYA.z));
  for (const end of [-2.9, 2.9]) assert.ok(inside(ANANYA.x, ANANYA.z + end));
  assert.ok(inside(ANANYA.x + 1.15, ANANYA.z - ANANYA.w / 2 - .75), 'stall');
  assert.ok(inside(POLE.x, POLE.z));
  for (const trunk of trunks) assert.ok(inside(trunk.x, trunk.z));
  // The corner by the front road stays bare and open.
  for (let x = -219; x <= -215; x += .5) for (const z of [96, 97]) assert.ok(!inside(x, z), `blocked at ${x}, ${z}`);
});

test('the arm rises to about 75 degrees and leans south', () => {
  const things = built('high').scene.getObjectByName('ananya-things'), at = things.geometry.attributes.position;
  let top = new THREE.Vector3();
  for (let i = 0; i < at.count; i++) if (at.getY(i) > top.y) top.fromBufferAttribute(at, i);
  assert.ok(top.y > 6 && top.y < 6.6, `${top.y}`);
  assert.ok(Math.abs(Math.atan2(top.y - 1, top.z - POLE.z) - 75 * Math.PI / 180) < .05, `${top.z}`);
});

test('each tree has its trunk', () => {
  const { trees, trunks } = plantAnanya();
  assert.equal(trees.length, 3);
  for (const tree of trees) assert.ok(trunks.some((t) => t.x === tree.x && t.z === tree.z));
});
