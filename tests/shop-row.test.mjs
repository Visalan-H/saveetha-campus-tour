import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildShopRow, plantShopRow } from '../src/shop-row.js';
import { rowPoint, onShopRoad } from '../src/nursing-site.js';
import { resolve, surfaceHeightAt } from '../src/collision.js';

// Canvas textures only need to be made here, not seen.
const image = (w = 1, h = 1) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const context = new Proxy({}, {
  get: (target, key) => target[key] ?? ((...a) => (key === 'createImageData' ? image(...a) : key === 'getImageData' ? image(a[2], a[3]) : key === 'measureText' ? { width: 1 } : { addColorStop() {} })),
  set: (target, key, value) => ((target[key] = value), true),
});
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => context }) };

function build(tier) {
  const scene = new THREE.Scene(), site = { obbs: [], kerbs: [], lamps: [] };
  buildShopRow(scene, { paint: {}, concrete: {} }, { tier }, site);
  const triangles = scene.children.reduce((sum, m) => sum + (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3 * (m.isInstancedMesh ? m.count : 1), 0);
  return { scene, ...site, triangles };
}
const walk = (obbs, s, w) => {
  const p = new THREE.Vector3(rowPoint(s, w).x, 0, rowPoint(s, w).z), before = p.clone();
  resolve(p, .3, { circles: [], boxes: [], obbs, arcs: [], polygons: [] }, { minY: .2, maxY: 1.7 });
  return p.distanceTo(before);
};

test('the row builds within budget on both tiers, with less on low', () => {
  const low = build('low'), high = build('high');
  for (const { scene, triangles } of [low, high]) {
    assert.ok(scene.children.length <= 10);
    assert.ok(scene.children.every((m) => m.name.startsWith('shop-row-')));
    assert.ok(triangles < 60000, `${triangles}`);
    for (const m of scene.children) assert.ok(m.geometry.attributes.position.array.every(Number.isFinite), m.name);
  }
  assert.ok(low.triangles < high.triangles * .7);
});

test('nothing solid or planted stands on the shop road', () => {
  const { obbs, kerbs, lamps } = build('high'), { trunks } = plantShopRow();
  for (const b of [...obbs, ...kerbs]) {
    for (const u of [-b.hu, 0, b.hu]) for (const v of [-b.hv, b.hv]) assert.ok(!onShopRoad(b.x + u * b.ux - v * b.uz, b.z + u * b.uz + v * b.ux));
  }
  for (const t of trunks) assert.ok(!onShopRoad(t.x, t.z, t.r));
  assert.ok(lamps.length <= 2);
});

test('walls stop a walker and the canteen step can be climbed', () => {
  const { obbs } = build('high');
  for (const s of [30, 46.7, 52.7]) assert.ok(walk(obbs, s, 8.2) > 0, `shop at ${s}`);
  assert.ok(walk(obbs, 50, 20) > 0 && walk(obbs, 74, 20) > 0);
  assert.ok(walk(obbs, 31.76, 7.76) > 0, 'the open grille stops a walker');
  assert.equal(walk(obbs, 30.8, 7.76), 0, 'the approach beside the grille stays open');
  assert.equal(walk(obbs, 46.7, 7.7), 0);
  assert.equal(surfaceHeightAt(rowPoint(46.7, 7.8), 0, { obbs }, .5), .15);
  assert.equal(walk(obbs, 38.5, 9), 0, 'the gap between the two blocks stays open');
});
