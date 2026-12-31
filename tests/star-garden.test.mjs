import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { BEDS, BENCHES, BINS, PLANTERS, POSTS, STAR, TALL, gardenHeight, inside, onStar, toEdge } from '../src/garden-site.js';
import { buildStarGarden, gardenColliders } from '../src/star-garden.js';
import { move } from '../src/collision.js';

const context = new Proxy({}, { get: (_, key) => (key === 'createImageData' ? (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : () => context), set: () => true });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => context }) };
const tex = { grass: new THREE.Texture(), concrete: {}, paint: {}, paving: { map: new THREE.Texture() } };

const world = () => ({ circles: [], boxes: [], ...gardenColliders() });
const triangles = (m) => (m.geometry.index ?? m.geometry.attributes.position).count / 3 * (m.isInstancedMesh ? m.count : 1);

test('the star garden builds within its meshes and triangles, with fewer on low', () => {
  const totals = {};
  for (const tier of ['low', 'high']) {
    const scene = new THREE.Scene(), obbs = [], kerbs = [], lamps = buildStarGarden(scene, tex, { tier }, obbs, kerbs);
    assert.equal(lamps.length, POSTS.length);
    assert.ok(lamps.every((l) => l.kind === 'street' && l.y > 6));
    assert.ok(obbs.length && kerbs.length);
    assert.ok(scene.children.length <= 9, `${scene.children.length} meshes`);
    for (const m of scene.children) {
      assert.match(m.name, /^star-garden-/);
      assert.ok(m.geometry.attributes.position.array.every(Number.isFinite), `${m.name} has a broken vertex`);
    }
    totals[tier] = scene.children.reduce((sum, m) => sum + triangles(m), 0);
  }
  assert.ok(totals.low < totals.high * .7, `low ${totals.low}, high ${totals.high}`);
  assert.ok(totals.high < 80000, `${totals.high} triangles`);
});

test('a tall bed wall stops a walker on the paving', () => {
  const round = BEDS.find((bed) => bed.id === 'round'), [ax, az] = round.points[0], [bx, bz] = round.points[round.points.length / 2];
  const x = (ax + bx) / 2, z = (az + bz) / 2, start = { x: x + 5, z };
  assert.ok(onStar(start.x, start.z) && !gardenHeight(start.x, start.z));
  const stop = move({ ...start }, -5, 0, .35, world(), .25, { minY: 0, maxY: 1.7 });
  assert.ok(Math.hypot(stop.x - x, stop.z - z) > 3.6, 'the walker passed the wall');
});

test('soil behind a tall wall stays below its top, and no step between lawn and paving is hidden', () => {
  const tall = gardenColliders().obbs.filter((o) => o.hv === .11);
  for (const bed of BEDS) {
    for (let i = 0; i < bed.points.length; i++) {
      const [ax, az] = bed.points[i], [bx, bz] = bed.points[(i + 1) % bed.points.length];
      for (let t = .02; t < 1; t += .04) {
        const x = ax + (bx - ax) * t, z = az + (bz - az) * t;
        if (gardenHeightAt(bed, x, z) > .65) assert.ok(tall.some((o) => Math.abs((x - o.x) * o.ux + (z - o.z) * o.uz) <= o.hu + .5 && Math.abs((z - o.z) * o.ux - (x - o.x) * o.uz) < .3), `${bed.id} has a high open edge at ${x.toFixed(1)},${z.toFixed(1)}`);
      }
    }
  }
  assert.ok(tall.every((o) => o.maxY <= TALL.top + .11 && o.maxY > TALL.soil - .1));
});

test('furniture leaves the ways through open and posts stand in the beds', () => {
  for (const p of [...PLANTERS, ...BENCHES, ...BINS]) {
    assert.ok(inside(STAR, p.x, p.z), `spot off the paving at ${p.x.toFixed(1)},${p.z.toFixed(1)}`);
    assert.ok(BEDS.every((bed) => !inside(bed.points, p.x, p.z)), `spot inside a bed at ${p.x.toFixed(1)},${p.z.toFixed(1)}`);
  }
  for (const p of POSTS) assert.ok(BEDS.some((bed) => inside(bed.points, p.x, p.z) && toEdge(bed.points, p.x, p.z) > .5), `post outside the beds at ${p.x},${p.z}`);
  const w = world();
  // The way in from the road past the north side of the round bed, then its south side.
  const route = [[-108, 74], [-108.5, 68], [-113, 64], [-121, 63.5]];
  for (let i = 1; i < 4; i++) {
    const [ax, az] = route[i - 1], [x, z] = route[i], end = move({ x: ax, z: az }, x - ax, z - az, .35, w, .2, { minY: 0, maxY: 1.7 });
    assert.ok(Math.hypot(end.x - x, end.z - z) < .1, `blocked on the way to ${x},${z}`);
  }
  const south = move({ x: -112, z: 75 }, -9, -4, .35, w, .2, { minY: 0, maxY: 1.7 });
  assert.ok(Math.hypot(south.x + 121, south.z - 71) < 2, 'blocked south of the round bed');
});

function gardenHeightAt(bed, x, z) {
  const cx = bed.points.reduce((s, p) => s + p[0], 0) / bed.points.length, cz = bed.points.reduce((s, p) => s + p[1], 0) / bed.points.length;
  const d = Math.hypot(cx - x, cz - z), inx = x + (cx - x) / d * .05, inz = z + (cz - z) / d * .05;
  return inside(bed.points, inx, inz) ? gardenHeight(inx, inz) : 0;
}
