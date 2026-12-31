import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildNursingCollege, plantNursingCollege } from '../src/nursing-college.js';
import { COLLEGE, PORCH_LANE, ANANYA } from '../src/nursing-site.js';
import { inOutline } from '../src/site.js';
import { surfaceHeightAt } from '../src/collision.js';

function build(tier) {
  const scene = new THREE.Scene(), site = { obbs: [], kerbs: [], lamps: [] };
  buildNursingCollege(scene, {}, { tier }, site);
  const triangles = scene.children.reduce((n, m) => n + (m.geometry.index ?? m.geometry.attributes.position).count / 3, 0);
  return { scene, triangles, ...site };
}
const solidAt = (obbs, x, z) => obbs.some((b) => !b.surface && Math.abs((x - b.x) * b.ux + (z - b.z) * b.uz) < b.hu + .3 && Math.abs((z - b.z) * b.ux - (x - b.x) * b.uz) < b.hv + .3);

test('the college builds within its budget on both ends', () => {
  for (const [tier, most] of [['high', 110000], ['low', 45000]]) {
    const { scene, triangles, lamps } = build(tier);
    assert.ok(scene.children.length <= 12, `${scene.children.length} meshes`);
    assert.ok(triangles <= most, `${tier}: ${triangles} triangles`);
    assert.ok(scene.children.every((m) => m.name.startsWith('nursing-')));
    assert.ok(scene.children.every((m) => m.geometry.attributes.position.array.every(Number.isFinite)));
    assert.equal(lamps.length, 2);
  }
});

test('it stays off the lane, the sugarcane shed and the front road', () => {
  const { scene } = build('high');
  // The dust apron is flat and frays out over the edge of the lane. All else stays off it.
  const apron = scene.getObjectByName('nursing-apron'), dust = new THREE.Box3().setFromObject(apron);
  assert.ok(dust.max.y < .05 && apron.material.transparent);
  assert.ok(dust.max.x > PORCH_LANE.line[1][0] - PORCH_LANE.half && dust.max.x < PORCH_LANE.line[1][0] - 1);
  scene.remove(apron);
  const box = new THREE.Box3().setFromObject(scene);
  assert.ok(box.max.x <= -213.9, `east ${box.max.x}`);
  assert.ok(box.max.z < 96.5, `south ${box.max.z}`);
  for (const [x, z] of COLLEGE) assert.ok(x <= -214.5 && Math.hypot(x - ANANYA.x, z - ANANYA.z) > 4);
  assert.ok(box.max.x < PORCH_LANE.line[1][0] - PORCH_LANE.half);
});

test('walls stop a walker and the porch is open to walk under', () => {
  const { obbs } = build('high');
  // The round end and the pointed end are solid.
  for (const [x, z] of [[-219.8, 45], [-219.9, 81.8]]) assert.ok(solidAt(obbs, x, z), `${x},${z}`);
  // From the end of the lane under the canopy to the doors.
  for (let t = 0; t <= 1; t += .02) assert.ok(!solidAt(obbs, -212 - 9 * t, 66 + 3.5 * t), `porch path ${t}`);
  assert.equal(surfaceHeightAt({ x: -218, z: 68 }, .3, { boxes: [], obbs, circles: [], arcs: [] }, .5), .12);
});

test('plants keep out of the porch and the lane', () => {
  const { trees, trunks, shrubs } = plantNursingCollege({ tier: 'high' });
  assert.equal(trees.length, trunks.length);
  for (const { x, z, r } of trunks) {
    assert.ok(!inOutline(x, z, COLLEGE), 'tree inside college');
    assert.ok(Math.abs(x - ANANYA.x) > ANANYA.d / 2 + r || Math.abs(z - ANANYA.z) > ANANYA.w / 2 + r, 'tree inside shed');
  }
  for (const p of [...trees, ...shrubs]) {
    assert.ok(p.x < -214.5 && Math.hypot(p.x + 220.8, p.z - 68) > 8, `${p.x},${p.z}`);
  }
});
