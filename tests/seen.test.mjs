import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as THREE from 'three';
import { NearbyDetail, sets, updateNearby } from '../src/nearby.js';
import { UNSEEN, Sight, around, hasBit, packTile, placeIn, readTile, rowBytes, setBit } from '../src/seen.js';
import { judged, share, walkable } from '../src/seen-make.js';
import { joinSeen } from '../tools/join-seen.mjs';

// Tiles of three patches, each 4 m wide, so a tile file holds five by five.
const head = { stamp: 'abc', size: 4, tile: 3, x0: 0, z0: 0, low: .8, high: 3.9, objects: 3, places: [3], tiles: { walk0x0: [1, 'a'], walk1x0: [1, 'a'] } };
const row = (marks) => {
  const out = new Uint8Array(rowBytes(head));
  for (const i of marks) setBit(out, i);
  return out;
};
// Patches are named by their place in the campus. The rest of the tile has empty lists.
const tile = (a, marks, without = []) => packTile(Array.from({ length: 25 }, (_, n) => {
  const patch = `${a * 3 + n % 5 - 1},${Math.floor(n / 5) - 1}`;
  return without.includes(patch) ? null : row(marks[patch] || []);
})).buffer;
const mesh = () => new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 3);
const draw = (m) => { m.onBeforeRender(); return m.count; };
const shade = (m) => { m.onBeforeShadow(); return m.count; };
const settle = () => new Promise((done) => setTimeout(done));

function campus(t) {
  const before = sets.splice(0);
  t.after(() => sets.splice(0, sets.length, ...before));
  const near = mesh(), wall = new THREE.Mesh(), hut = new THREE.Mesh();
  const set = new NearbyDetail(null, [{ within: 10, meshes: [near] }], [0, 1, 2].map((x) => ({ matrix: new THREE.Matrix4().setPosition(x, 0, 0) })));
  return { near, wall, hut, set, objects: [wall, hut, near] };
}

// Stands at a spot and waits for the tiles.
async function stand(sight, x, z = 6, height = 1.65) {
  sight.update({ x, z }, height);
  await settle();
  sight.update({ x, z }, height);
}

test('a tile survives saving and a cut one is refused', () => {
  const rows = readTile(head, tile(0, { '0,0': [0, 5], '1,0': [1] }, ['2,0']));
  assert.deepEqual([0, 1, 5].map((i) => hasBit(rows[6], i)), [1, 0, 1]);
  assert.deepEqual([0, 1, 5].map((i) => hasBit(rows[7], i)), [0, 1, 0]);
  assert.equal(rows[8], null);
  assert.throws(() => readTile(head, tile(0, {}).slice(0, -1)), /cut short/);
});

test('every patch has one tile, and tiles share their edges', () => {
  assert.deepEqual(placeIn(head, 0, 0), { name: 'walk0x0', at: 6 });
  assert.deepEqual(placeIn(head, 2, 2), { name: 'walk0x0', at: 18 });
  assert.deepEqual(placeIn(head, 3, 2), { name: 'walk1x0', at: 16 });
});

test('a patch also shows what its neighbours show', () => {
  const out = around(head, readTile(head, tile(0, { '0,0': [0], '1,1': [4], '3,3': [2] }, ['-1,0'])), 6, new Uint8Array(1));
  assert.deepEqual([0, 2, 4].map((i) => hasBit(out, i)), [1, 0, 1]);
});

test('hidden things leave the picture, keep their shadows and come back', async (t) => {
  const { near, wall, hut, set, objects } = campus(t), sight = new Sight(head, async () => tile(0, { '1,1': [0, 5] }), objects, [set]);
  updateNearby(new THREE.Vector3());
  sight.update({ x: 6, z: 6 }, 1.65);
  assert.equal(hut.layers.mask, 1);
  await stand(sight, 6);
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

test('everything is drawn too high up, off the lists, and where a tile cannot be had', async (t) => {
  const { hut, set, objects } = campus(t);
  const sight = new Sight(head, async (name) => {
    if (name === 'walk1x0') throw new Error('gone');
    return tile(0, {}, ['1,1']);
  }, objects, [set]);
  for (const [x, height, mask] of [[2, 1.65, 1 << UNSEEN], [2, 5, 1], [2, 1.65, 1 << UNSEEN], [2, Number.NaN, 1], [6, 1.65, 1], [2, 1.65, 1 << UNSEEN], [14, 1.65, 1], [-50, 1.65, 1]]) {
    await stand(sight, x, 6, height);
    assert.equal(hut.layers.mask, mask, `${x} at ${height}`);
  }
});

test('tiles arrive before they are needed and far ones are let go', async (t) => {
  const { set, objects } = campus(t), asked = [], sight = new Sight(head, async (name) => { asked.push(name); return tile(0, {}); }, objects, [set]);
  await stand(sight, 6);
  assert.deepEqual(asked, ['walk0x0', 'walk1x0']);
  await stand(sight, 500);
  assert.equal(sight.tiles.size, 0);
});

test('a set with nothing to show costs no draw, and a moved vehicle always shows', async (t) => {
  const { near, set, objects } = campus(t), sight = new Sight(head, async () => tile(0, {}), objects, [set]);
  await stand(sight, 6);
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
  assert.throws(() => new Sight(head, null, objects.slice(1), [set]), /another campus/);
});

test('looks start only where a walker or the camera behind can be', () => {
  // A wall across x = 20 closes the far side off, apart from the patch the camera may reach.
  const world = { bound: { minX: 0, maxX: 47, minZ: 0, maxZ: 11 }, circles: [], boxes: [{ minX: 19, maxX: 21, minZ: -5, maxZ: 20 }] };
  const patches = walkable({ world, start: { x: 2, z: 2 }, floorAt: () => 0, head });
  assert.equal(patches.get('4,1').open.length > 0, true);
  assert.equal(patches.get('5,1').open.length, 0);
  assert.equal(patches.has('6,1'), false);
  assert.equal(patches.get('0,0').open.some(([x, z]) => x === patches.get('0,0').at[0] && z === patches.get('0,0').at[1]), true);
  const all = share(patches, head, [0, 1]), split = [0, 1, 2].flatMap((n) => share(patches, head, [n, 3]));
  assert.deepEqual(all, ['walk0x0', 'walk1x0']);
  assert.deepEqual(split, all);
});

test('shares join into one index that a later release keeps', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'seen-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const { tiles, ...rest } = head, write = (name, value) => writeFileSync(join(dir, name), JSON.stringify(value));
  write('stamp.json', { stamp: 'abc', files: [{ name: 'near.shape', bytes: 9 }, { name: 'walk9x9.seen', bytes: 1 }] });
  write('part1.json', { ...rest, tiles: { walk0x0: [5, 'a'] } });
  write('part3.json', { ...rest, tiles: { walk1x0: [6, 'b'] } });
  assert.equal(joinSeen(dir), 2);
  assert.deepEqual(readdirSync(dir).sort(), ['stamp.json', 'walk.seen']);
  const index = readFileSync(join(dir, 'walk.seen'), 'utf8');
  assert.deepEqual(JSON.parse(index), { ...rest, tiles: { walk0x0: [5, 'a'], walk1x0: [6, 'b'] } });
  assert.deepEqual(JSON.parse(readFileSync(join(dir, 'stamp.json'), 'utf8')).files, [{ name: 'near.shape', bytes: 9 }, { name: 'walk.seen', bytes: Buffer.byteLength(index) }, { name: 'walk0x0.seen', bytes: 5 }, { name: 'walk1x0.seen', bytes: 6 }]);
  write('part1.json', { ...rest, stamp: 'old', tiles });
  assert.throws(() => joinSeen(dir), /another campus/);
});
