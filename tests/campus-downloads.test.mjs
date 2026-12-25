import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import vm from 'node:vm';
import * as THREE from 'three';
import { fetchCampus, fingerprint, liveFiles } from '../src/campus-open.js';
import { packShape } from '../src/campus-save.js';
import { NearbyDetail, recheckNearby, sets } from '../src/nearby.js';

const originalFetch = globalThis.fetch, originalCanvas = globalThis.OffscreenCanvas, originalTimeout = globalThis.setTimeout;
globalThis.OffscreenCanvas = class {};
const compressed = async (head) => gzipSync(Buffer.from(await packShape(head, { parts: [] }).arrayBuffer()));
const named = async (body) => [body.length, await fingerprint(new Blob([body]))];
const shape = await compressed({ stamp: 'one', files: { 'near.paint': await named('abc'), 'area0.shape': await named('ok'), 'area0.paint': await named('abc') } });
const reply = (body) => new Response(body);
const setup = (fetch) => {
  globalThis.fetch = fetch;
  globalThis.setTimeout = (fn, ms, ...args) => originalTimeout(fn, ms === 10000 ? 80 : ms === 500 ? 1 : ms, ...args);
};
const reset = () => { globalThis.fetch = originalFetch; globalThis.setTimeout = originalTimeout; };
const name = (url) => url.split('/').pop().split('?')[0];

test('a missing shape does not retry', async () => {
  const calls = [];
  setup(async (url) => { calls.push(name(url)); return name(url) === 'near.shape' ? new Response(null, { status: 404 }) : reply('abc'); });
  try {
    assert.equal(await fetchCampus('low', 'one'), null);
    assert.equal(calls.filter((n) => n === 'near.shape').length, 1);
  } finally { reset(); }
});

test('the live tour asks only for the folder of its own stamp', async () => {
  const calls = [];
  setup(async (url) => { calls.push(url); return new Response(null, { status: 404 }); });
  try {
    assert.equal(await fetchCampus('low', 'one', liveFiles('low', 'one')), null);
    assert.deepEqual([...new Set(calls)].sort(), ['near.paint', 'near.shape'].map((file) => `https://visalan-h.github.io/saveetha-campus-tour/campus/low/one/${file}?one`));
  } finally { reset(); }
});

test('a quiet connection aborts and succeeds on retry', async () => {
  let attempts = 0, aborted = false;
  setup(async (url, { signal }) => {
    if (name(url) !== 'near.shape') return reply('abc');
    if (++attempts > 1) return reply(shape);
    return new Response(new ReadableStream({ start(controller) {
      signal.addEventListener('abort', () => { aborted = true; controller.error(new Error('aborted')); });
    } }));
  });
  try {
    const campus = await fetchCampus('low', 'one');
    assert.ok(campus);
    assert.equal((await campus.paint).size, 3);
    assert.equal(attempts, 2);
    assert.ok(aborted);
  } finally { reset(); }
});

test('progress keeps a long download alive', async () => {
  let attempts = 0, aborted = false;
  setup(async (url, { signal }) => {
    if (name(url) !== 'near.shape') return reply('abc');
    attempts++;
    signal.addEventListener('abort', () => { aborted = true; });
    let i = 0;
    return new Response(new ReadableStream({ async pull(controller) {
      await new Promise((resolve) => originalTimeout(resolve, 30));
      if (i === 4) return controller.close();
      const end = Math.ceil(shape.length * ++i / 4);
      controller.enqueue(shape.subarray(Math.ceil(shape.length * (i - 1) / 4), end));
    } }));
  });
  try {
    const campus = await fetchCampus('low', 'one');
    assert.ok(campus);
    await campus.paint;
    assert.equal(attempts, 1);
    assert.equal(aborted, false);
  } finally { reset(); }
});

test('a shape with another stamp is refused', async () => {
  setup(async (url) => reply(name(url) === 'near.shape' ? shape : 'abc'));
  try { assert.equal(await fetchCampus('low', 'other'), null); } finally { reset(); }
});

test('files of another campus are refused, even at the same size', async () => {
  const calls = [];
  setup(async (url) => {
    const file = name(url);
    calls.push(file);
    return reply(file === 'near.shape' ? shape : file === 'area0.shape' ? 'ok' : file === 'near.paint' ? 'abd' : 'bad!');
  });
  try {
    const campus = await fetchCampus('low', 'one');
    assert.ok(campus);
    await assert.rejects(campus.paint, /another campus/);
    await assert.rejects(campus.area(0), /another campus/);
    assert.equal(calls.filter((n) => n === 'area0.paint').length, 3);
  } finally { reset(); }
});

test('a second thread reads the numbers of an area, and the page does it where there is none', async () => {
  // Two corners of three numbers in steps of a half, then the order of the corners.
  const zigzag = (v) => (v << 1) ^ (v >> 31), numbers = [2, 4, 6, 2, -4, 0], order = [0, 1], bytes = Buffer.from([...numbers, ...order].map(zigzag));
  const area = gzipSync(Buffer.concat([Buffer.from([2, 0, 0, 0]), Buffer.from('{}'), bytes]));
  const position = [6, 6, 1, 3, 2], index = [12, 2, 1, 1, 1], paint = Buffer.from('abc');
  const near = await compressed({ stamp: 'one', geometries: [{ area: 1, attrs: { position }, index }], objects: [{ area: 1, g: 0 }], files: { 'near.paint': await named('abc'), 'area1.shape': await named(area), 'area1.paint': await named('abc') } });
  const blobs = new Map(), { createObjectURL } = URL;
  let asked = 0;
  URL.createObjectURL = (blob) => { blobs.set('blob:one', blob); return 'blob:one'; };
  globalThis.Worker = class {
    constructor(url) {
      const inside = vm.createContext({ Response, DecompressionStream, Uint8Array, Uint32Array, Float32Array, Int32Array, postMessage: (data) => this.onmessage({ data }) });
      this.ready = blobs.get(url).text().then((text) => vm.runInContext(text, inside)).then(() => inside);
    }
    async postMessage(data) { asked++; (await this.ready).onmessage({ data }); }
  };
  setup(async (url) => reply(name(url) === 'near.shape' ? near : name(url) === 'area1.shape' ? area : paint));
  try {
    const campus = await fetchCampus('low', 'one'), { made } = await campus.area(1);
    assert.equal(asked, 1);
    assert.deepEqual([[...made.get(6)], [...made.get(12)]], [[1, 2, 3, 2, 0, 3], [0, 1]]);
  } finally {
    reset();
    delete globalThis.Worker;
    URL.createObjectURL = createObjectURL;
  }
});

test('nearby detail keeps the fine level while the simple one is on its way', () => {
  const mesh = () => new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 1), fine = mesh(), simple = mesh();
  simple.layers.mask = 0;
  const detail = new NearbyDetail(null, [{ meshes: [fine], within: 20 }, { meshes: [simple], within: Infinity }], [{ matrix: new THREE.Matrix4() }]);
  detail.update(new THREE.Vector3(50, 0, 0));
  assert.deepEqual([fine.count, simple.count], [1, 0]);
  simple.layers.mask = 1;
  recheckNearby();
  detail.update(new THREE.Vector3(50, 0, 0));
  assert.deepEqual([fine.count, simple.count], [0, 1]);
  sets.splice(sets.indexOf(detail), 1);
});

test('nearby detail waits for a finer level and rechecks it', () => {
  const geometry = new THREE.BoxGeometry(), material = new THREE.MeshBasicMaterial();
  const fine = new THREE.InstancedMesh(geometry, material, 1), simple = new THREE.InstancedMesh(geometry, material, 1);
  fine.layers.mask = 0;
  const detail = new NearbyDetail(null, [{ meshes: [fine], within: 20 }, { meshes: [simple], within: Infinity }], [{ matrix: new THREE.Matrix4() }]);
  try {
    const eye = new THREE.Vector3(1, 0, 0);
    assert.equal(detail.update(eye), true);
    assert.deepEqual([fine.count, simple.count], [0, 1]);
    fine.layers.mask = 1;
    assert.equal(detail.update(eye), false);
    recheckNearby();
    assert.equal(detail.update(eye), true);
    assert.deepEqual([fine.count, simple.count], [1, 0]);
  } finally {
    sets.splice(sets.indexOf(detail), 1);
    geometry.dispose();
    material.dispose();
  }
});

process.on('exit', () => { globalThis.OffscreenCanvas = originalCanvas; });
