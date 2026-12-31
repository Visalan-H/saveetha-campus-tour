import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildBikeYard, plantBikeYard } from '../src/bike-yard.js';
import { onShopRoad } from '../src/nursing-site.js';

const contains = (b, x, z, pad = 0) => {
  const dx = x - b.x, dz = z - b.z;
  return Math.abs(dx * b.ux + dz * b.uz) < b.hu + pad &&
    Math.abs(dz * b.ux - dx * b.uz) < b.hv + pad;
};
const triangles = (m) => (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3 * (m.count ?? 1);

for (const [tier, budget, least] of [['low', 35000, 14], ['high', 90000, 24]]) test('bike yard fits its budget and stays walkable on ' + tier, () => {
  const scene = new THREE.Group(), obbs = [], lamps = [];
  buildBikeYard(scene, {}, { tier }, { obbs, lamps });
  const solid = obbs.filter((b) => !b.surface);
  assert.equal(solid.some((b) => contains(b, -178.6, 135)), true, 'the fence stops a walker');
  for (let x = -180; x <= -177; x += .25) assert.equal(solid.some((b) => contains(b, x, 145, .3)), false, 'the opening is clear');
  for (let z = 130; z <= 160; z += .5) assert.equal(solid.some((b) => contains(b, -184.4, z, .3)), false, 'the aisle is clear');
  for (const b of obbs) assert.equal(onShopRoad(b.x, b.z), false);
  const bikes = scene.children.filter((m) => /motorcycle|scooter/.test(m.name));
  const parked = bikes.filter((m) => m.name.endsWith('-paint'));
  assert.equal(parked.length, 2, 'motorcycles and scooters');
  assert.ok(parked.reduce((n, m) => n + m.count, 0) >= least);
  const total = scene.children.reduce((n, m) => n + triangles(m), 0);
  assert.ok(total < budget, String(total));
  assert.ok(scene.children.length - bikes.length <= 8);
  assert.equal(lamps.length, 2);
  assert.equal(plantBikeYard().trees.length, plantBikeYard().trunks.length);
});
