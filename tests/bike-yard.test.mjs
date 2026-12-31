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

for (const tier of ['low', 'high']) test('yard keeps its entry and roads clear on ' + tier, () => {
  const scene = new THREE.Group(), obbs = [], lamps = [];
  buildBikeYard(scene, {}, { tier }, { obbs, lamps });
  assert.equal(obbs.some((b) => contains(b, -178.6, 135)), true);
  for (let x = -180; x <= -177; x += .25) assert.equal(obbs.some((b) => contains(b, x, 145, .3)), false);
  for (let z = 130; z <= 160; z++) assert.equal(obbs.some((b) => contains(b, -184.4, z, .3)), false);
  for (const b of obbs) assert.equal(onShopRoad(b.x, b.z), false);
  assert.equal(obbs.some((b) => contains(b, -102, 167.5, .4)), false);
  const bikes = scene.children.filter((m) => m.name === 'bike-yard-motorcycle' || m.name === 'bike-yard-scooter');
  assert.ok(bikes.reduce((n, m) => n + m.count, 0) >= 40);
  const triangles = scene.children.reduce((n, m) => n + (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3 * (m.count ?? 1), 0);
  assert.ok(triangles < 60000, String(triangles));
  assert.ok(scene.children.length - bikes.length <= 8);
  assert.equal(lamps.length, 2);
  assert.equal(plantBikeYard().trees.length, plantBikeYard().trunks.length);
});
