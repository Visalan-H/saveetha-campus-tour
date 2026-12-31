import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildNalli, plantNalli } from '../src/nalli.js';
import { pushOutOfObb } from '../src/collision.js';
import { SHOP_ROAD, ROW, rowPoint } from '../src/nursing-site.js';

const WALKER = .35;
function build(tier) {
  const scene = new THREE.Group(), site = { obbs: [], kerbs: [], lamps: [] };
  buildNalli(scene, {}, { tier }, site);
  return { scene, ...site };
}
const west = (x, z) => -(x - SHOP_ROAD.line[0][0]) * ROW.uz + (z - SHOP_ROAD.line[0][1]) * ROW.ux;
const along = (x, z) => (x - SHOP_ROAD.line[0][0]) * ROW.ux + (z - SHOP_ROAD.line[0][1]) * ROW.uz;
const blocked = (obbs, s, w) => obbs.some((o) => pushOutOfObb(rowPoint(s, w), WALKER, o));

test('Nalli Arangam keeps to its budget and stays off the road', () => {
  const triangles = {};
  for (const tier of ['low', 'high']) {
    const meshes = [], point = new THREE.Vector3(), copy = new THREE.Matrix4();
    triangles[tier] = 0;
    build(tier).scene.traverse((o) => { if (o.isMesh) meshes.push(o); });
    assert.ok(meshes.length <= 8, `${meshes.length} meshes`);
    for (const m of meshes) {
      const g = m.geometry, copies = m.isInstancedMesh ? m.count : 1;
      assert.ok(m.name.startsWith('nalli-'), m.name);
      triangles[tier] += (g.index ? g.index.count : g.attributes.position.count) / 3 * copies;
      for (let k = 0; k < copies; k++) {
        if (m.isInstancedMesh) m.getMatrixAt(k, copy); else copy.identity();
        for (let i = 0; i < g.attributes.position.count; i++) {
          point.fromBufferAttribute(g.attributes.position, i).applyMatrix4(copy);
          assert.ok(west(point.x, point.z) > SHOP_ROAD.half, `${m.name} reaches the road`);
          assert.ok(along(point.x, point.z) > 9 && along(point.x, point.z) < 38, `${m.name} leaves its plot`);
        }
      }
    }
  }
  assert.ok(triangles.high < 60000, `${triangles.high}`);
  assert.ok(triangles.low < triangles.high * .7, `${triangles.low} of ${triangles.high}`);
});

test('walls, pillars and hoarding legs stop a walker', () => {
  const { obbs } = build('high');
  for (const [s, w] of [[24, 30], [12, 15], [19, 11], [17.4, 8.3], [21.2, 8.3]]) assert.ok(blocked(obbs, s, w), `${s}, ${w}`);
  assert.equal(obbs.filter((o) => Math.max(o.hu, o.hv) < .1).length, 2);
});

test('the door, the side path and the road edge stay open', () => {
  const { obbs } = build('high');
  for (let w = 4; w <= 9; w += .25) assert.ok(!blocked(obbs, 19.3, w), `door at ${w}`);
  for (let w = 4; w <= 40; w += .5) assert.ok(!blocked(obbs, 10.1, w), `path at ${w}`);
  for (let s = 10; s <= 37; s += .5) assert.ok(!blocked(obbs, s, 4), `verge at ${s}`);
});

test('the corner trees have a trunk each', () => {
  const { trees, trunks, loose } = plantNalli();
  trees.forEach((tree, i) => assert.deepEqual([trunks[i].x, trunks[i].z], [tree.x, tree.z]));
  // The two trees before the porch are built by this part and wear leaf clumps.
  assert.equal(trunks.length, trees.length + 2);
  assert.ok(loose.length >= 12);
});
