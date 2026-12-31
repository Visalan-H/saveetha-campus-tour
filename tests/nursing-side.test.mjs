import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

// The campus paints its textures on canvases. Shapes, places and shaders do not
// depend on the pixels, so an empty canvas is enough here.
const nothing = () => new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : nothing()), apply: () => nothing(), set: () => true });
function canvas() {
  const c = { width: 300, height: 150, style: {} };
  const pixels = (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4).fill(255) });
  const own = { canvas: c, createImageData: pixels, getImageData: (x, y, w, h) => pixels(w, h), measureText: () => ({ width: 10 }) };
  const context = new Proxy(own, { get: (o, k) => (k in o ? o[k] : nothing()), set: (o, k, v) => { o[k] = v; return true; } });
  return Object.assign(c, { getContext: () => context });
}
globalThis.document ??= { createElement: canvas };
globalThis.createImageBitmap ??= async () => ({ width: 1, height: 1 });
globalThis.Path2D ??= function () { return nothing(); };

const { buildCampus } = await import('../src/campus.js');
const { pickQuality } = await import('../src/quality.js');
const { moveAndDetect, moveLongAndDetect } = await import('../src/collision.js');
const { SHOP_ROAD, rowPoint } = await import('../src/nursing-site.js');

const { world } = buildCampus(new THREE.Scene(), pickQuality({ override: 'high' }), 2);
// One gate leaf stands open, east of the middle.
const GATE = [3, 14].map((s) => rowPoint(s, -1.8)).map((p) => [p.x, p.z]);
const TO_HOSPITAL = [[-150, 102], [-207, 102], ...GATE, ...SHOP_ROAD.line.slice(1), [-152, 187]];
const BENCH_PATH = [[-206, 101], [-206, 95], [-181, 94.9], [-114, 94.9]];
const bothWays = (path) => [path, [...path].reverse()];
const TO_PORCH = [[-150, 102], [-211, 101], [-211, 70], [-218.5, 68]];

test('a walker cannot pass through the first tree beside the benches', () => {
  const p = { x: -174.2, z: 95 };
  const { hit } = moveAndDetect(p, 0, 2, .3, world, .1, { minY: .3, maxY: 1.75 });
  assert.ok(hit && p.z < 96);
});

test('a walker reaches the hospital drive, the college porch and the bench walk', () => {
  const span = { minY: .3, maxY: 1.75 };
  for (const route of [TO_HOSPITAL, TO_PORCH, BENCH_PATH].flatMap(bothWays)) {
    const p = { x: route[0][0], z: route[0][1] };
    for (const [x, z] of route.slice(1)) {
      const { hit } = moveAndDetect(p, x - p.x, z - p.z, .3, world, .25, span);
      assert.ok(!hit && Math.hypot(p.x - x, p.z - z) < .1, `stopped at ${p.x.toFixed(1)}, ${p.z.toFixed(1)} on the way to ${x}, ${z}`);
    }
  }
});

for (const route of bothWays(TO_HOSPITAL)) test('a car drives through the gate from ' + route[0], () => {
  const p = { x: route[0][0], z: route[0][1] };
  for (const [x, z] of route.slice(1)) {
    const dx = x - p.x, dz = z - p.z, long = Math.hypot(dx, dz);
    moveLongAndDetect(p, dx, dz, { ux: dx / long, uz: dz / long, reach: 1.4, radius: .95 }, world, .25, { minY: .3, maxY: 1.6 });
    assert.ok(Math.hypot(p.x - x, p.z - z) < .4, `stopped at ${p.x.toFixed(1)}, ${p.z.toFixed(1)} on the way to ${x.toFixed(1)}, ${z.toFixed(1)}`);
  }
});
