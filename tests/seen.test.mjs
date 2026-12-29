import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { NearbyDetail, sets, updateNearby } from '../src/nearby.js';
import { UNSEEN, Sight, around, hasBit, packSeen, patchAt, readSeen, rowBytes, setBit } from '../src/seen.js';
import { judged } from '../src/seen-make.js';

const head = { stamp: 'abc', size: 4, x0: 0, z0: 0, nx: 5, nz: 5, low: .8, high: 3.9, objects: 3, places: [3] };
const lists = (marks) => {
  const rows = Array.from({ length: 25 }, (_, k) => {
    const row = new Uint8Array(rowBytes(head));
    for (const i of marks[k] || []) setBit(row, i);
    return row;
  });
  return readSeen(packSeen(head, rows).buffer);
};
const mesh = () => new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 3);
const draw = (m) => { m.onBeforeRender(); return m.count; };
const shade = (m) => { m.onBeforeShadow(); return m.count; };

function campus(t) {
  const before = sets.splice(0);
  t.after(() => sets.splice(0, sets.length, ...before));
  const near = mesh(), wall = new THREE.Mesh(), hut = new THREE.Mesh();
  const set = new NearbyDetail(null, [{ within: 10, meshes: [near] }], [0, 1, 2].map((x) => ({ matrix: new THREE.Matrix4().setPosition(x, 0, 0) })));
  return { near, wall, hut, set, objects: [wall, hut, near] };
}

test('the lists survive saving and a cut file is refused', () => {
  const { rows } = lists({ 6: [0, 5], 7: [1] });
  assert.deepEqual([0, 1, 5].map((i) => hasBit(rows[6], i)), [1, 0, 1]);
  assert.deepEqual([0, 1, 5].map((i) => hasBit(rows[7], i)), [0, 1, 0]);
  assert.throws(() => readSeen(packSeen(head, rows.slice(1)).buffer), /cut short/);
});

test('lists hold only inside their area and near the floor', () => {
  assert.equal(patchAt(head, 6, 6, 1.65), 6);
  assert.equal(patchAt(head, 2, 6, 1.65), -1);
  assert.equal(patchAt(head, 18, 6, 1.65), -1);
  assert.equal(patchAt(head, -50, 6, 1.65), -1);
  assert.equal(patchAt(head, 6, 6, 5), -1);
  assert.equal(patchAt(head, 6, 6, Number.NaN), -1);
});

test('a patch also shows what its neighbours show', () => {
  const row = around(lists({ 6: [0], 12: [4], 24: [2] }), 6);
  assert.deepEqual([0, 2, 4].map((i) => hasBit(row, i)), [1, 0, 1]);
});

test('hidden things leave the picture, keep their shadows and come back', (t) => {
  const { near, wall, hut, set, objects } = campus(t), sight = new Sight(lists({ 6: [0, 5] }), objects, [set]);
  updateNearby(new THREE.Vector3());
  sight.update({ x: 6, z: 6 }, 1.65);
  assert.equal(wall.layers.mask, 1);
  assert.equal(hut.layers.mask, 1 << UNSEEN);
  assert.equal(draw(near), 1);
  assert.equal(near.instanceMatrix.array[12], 2);
  assert.equal(shade(near), 3);
  sight.update(null);
  assert.equal(hut.layers.mask, 1);
  assert.equal(draw(near), 3);
  assert.deepEqual([12, 28, 44].map((i) => near.instanceMatrix.array[i]), [0, 1, 2]);
});

test('a set with nothing to show costs no draw, and a moved vehicle always shows', (t) => {
  const { near, set, objects } = campus(t), sight = new Sight(lists({}), objects, [set]);
  sight.update({ x: 6, z: 6 }, 1.65);
  assert.equal(near.layers.mask, 1 << UNSEEN);
  assert.equal(shade(near), 3);
  set.take(1);
  set.put(1, new THREE.Matrix4().setPosition(9, 0, 0));
  assert.equal(near.layers.mask, 1);
  assert.equal(draw(near), 1);
  assert.equal(near.instanceMatrix.array[12], 9);
});

test('soft shade under plants is never judged by what shows', () => {
  const level = (...clear) => ({ meshes: clear.map((transparent) => ({ material: { transparent, depthWrite: true, depthTest: true, colorWrite: true } })) });
  assert.equal(judged({ levels: [level(true)] }), false);
  assert.equal(judged({ levels: [level(false, true), level(false)] }), true);
  assert.equal(judged({ levels: [level(false), level(true)] }), false);
});

test('lists of another campus are refused', (t) => {
  const { set, objects } = campus(t);
  assert.throws(() => new Sight(lists({}), objects.slice(1), [set]), /another campus/);
});
