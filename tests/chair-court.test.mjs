import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildChairCourt, plantChairCourt } from '../src/chair-court.js';
import { CHAIR_COURT, onShopRoad } from '../src/nursing-site.js';
import { onRoad } from '../src/site.js';
import { moveAndDetect, seatAt } from '../src/collision.js';

function build(tier) {
  const scene = new THREE.Scene(), site = { obbs: [], kerbs: [], lamps: [] };
  buildChairCourt(scene, {}, { tier }, site);
  return { scene, ...site };
}
const triangles = (scene) => scene.children.reduce((sum, m) => sum + (m.geometry.index ?? m.geometry.attributes.position).count / 3 * (m.count ?? 1), 0);
const world = ({ obbs }) => ({ circles: plantChairCourt().trunks, boxes: [], obbs });

test('the court fits its mesh and triangle budget on every quality', () => {
  for (const [tier, limit] of [['low', 35000], ['high', 90000]]) {
    const { scene, lamps } = build(tier);
    assert.ok(scene.children.length <= 10);
    assert.ok(scene.children.every((m) => m.name.startsWith('chair-court-')));
    assert.ok(triangles(scene) < limit, `${tier}: ${triangles(scene)}`);
    assert.ok(lamps.length >= 2 && lamps.length <= 3);
  }
});

test('low quality keeps the colliders of high quality', () => {
  assert.deepEqual(build('low').obbs, build('high').obbs);
});

test('everything solid stays inside the court and off the roads', () => {
  const { obbs } = build('high');
  for (const { x, z } of [...obbs, ...plantChairCourt().trunks]) {
    assert.ok(x > CHAIR_COURT.x0 && x < CHAIR_COURT.x1 && z > CHAIR_COURT.z0 && z < CHAIR_COURT.z1 + .3);
    assert.ok(!onRoad(x, z, .2) && !onShopRoad(x, z, .2));
  }
});

test('a walker crosses from the front road to the north end and to the porch lane', () => {
  const solid = world(build('high'));
  for (const [from, to] of [[[-193.5, 97], [-193.5, 33]], [[-208, 76], [-193.5, 76]]]) {
    for (const off of [-.6, 0, .6]) {
      const across = from[0] === to[0] ? [off, 0] : [0, off], p = { x: from[0] + across[0], z: from[1] + across[1] };
      const { hit } = moveAndDetect(p, to[0] - from[0], to[1] - from[1], .3, solid, .2, { minY: 0, maxY: 1.7 });
      assert.equal(hit, false, `blocked at ${p.x}, ${p.z}`);
    }
  }
});

test('chairs and tables stop a walker, and every chair offers a seat facing its table', () => {
  const built = build('high'), solid = world(built);
  const chair = built.obbs.find((o) => o.seat), table = built.obbs.find((o) => o.maxY === .805);
  const p = { x: table.x, z: table.z + 4 };
  assert.ok(moveAndDetect(p, 0, -4, .3, solid, .1, { minY: 0, maxY: 1.7 }).hit);
  const seat = seatAt({ x: chair.x, z: chair.z }, .5, solid);
  // A seat at a table is sat on turned half round from its outward facing.
  const toTable = { x: table.x - chair.x, z: table.z - chair.z }, yaw = seat.yaw + Math.PI;
  assert.ok(-Math.sin(yaw) * toTable.x - Math.cos(yaw) * toTable.z > 0);
});

test('the canopy hangs above head height and thins on low', () => {
  const high = plantChairCourt({ tier: 'high' }).loose, low = plantChairCourt({ tier: 'low' }).loose;
  assert.ok(low.length < high.length * .6, `${low.length} of ${high.length}`);
  assert.ok([...high, ...low].every((leaf) => leaf.y > 2.4), 'a leaf clump hangs low');
});
