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
const { freezeCampus, packShape } = await import('../src/campus-save.js');
const { EDGE, openCampus, readHead } = await import('../src/campus-open.js');
const { pickQuality } = await import('../src/quality.js');
const { photoSky } = await import('../src/surface-photos.js');
const { sets, vehicleReach } = await import('../src/nearby.js');
const { parked } = await import('../src/vehicles.js');
const { SPAWN } = await import('../src/site.js');
const { batches } = await import('../src/warm-up.js');
const { nightGlow, finishes, bounce, setNight } = await import('../src/materials.js');

const file = async (head, bytes) => readHead(await packShape(head, bytes).arrayBuffer());

test('a saved campus opens with the same shapes, places, finishes and obstacles', async () => {
  const q = pickQuality({ override: 'low' }), scene = new THREE.Scene();
  vehicleReach.value = q.vehicles;
  const built = buildCampus(scene, q, 2), sky = new THREE.Texture();
  const isNear = (o) => o.name === 'ground' || o.id % 3 === 0;
  const { head, bytes, pictures } = freezeCampus(built, { near: isNear, start: SPAWN.block, isProbe: () => false, sky });
  const before = { sets: sets.splice(0), parked: parked.splice(0), glow: nightGlow.splice(0), finishes: finishes.splice(0), bounce: bounce.splice(0) };
  assert.ok(pictures.length > 20);

  const near = await file(head, bytes.near), rest = await Promise.all(bytes.areas.map((b) => file({}, b)));
  assert.deepEqual(Object.keys(near.head), Object.keys(head));
  for (const e of near.head.images) e.small = { rgb: [0, 0] };
  const again = new THREE.Scene(), order = [], given = [], spot = { x: 0, z: 0 };
  let failed = 0, troubles = 0;
  const opened = openCampus({ ...near, area: async (i) => {
    order.push(i);
    if (i === 2 && !failed++) throw new Error('offline');
    return { bytes: rest[i].bytes, blob: new Blob([]) };
  } }, { scene: again, renderer: null, q, aniso: 2 });

  // What has not arrived stays out of sight without touching "visible".
  const late = [];
  opened.group.traverse((o) => { if (o.isMesh && !o.layers.mask) late.push(o); });
  assert.ok(late.length > 20);
  assert.ok(late.some((o) => !Object.keys(o.geometry.attributes).length));

  assert.ok(!opened.has(spot, 0));
  // A walk begins at once, and stops before places that are on their way.
  const { block } = SPAWN, step = (d) => ({ x: block.x, z: block.z + d });
  assert.ok(opened.has(block, 45) && !opened.closed(step(1), block));
  // A tap can start a walk anywhere a walker can already reach.
  assert.ok(opened.has(step(20)) && !opened.has(step(20), 45));
  assert.ok(!opened.has(step(29)));
  assert.ok(!opened.closed(step(27), step(26.9)) && opened.closed(step(29), step(28.9)) && !opened.closed(step(28.9), step(29)));
  await opened.whole({ focus: () => spot, ready: async (meshes) => { given.push(...meshes); for (const m of meshes) m.layers.mask = 1; }, pause: () => {}, trouble: () => { troubles++; } });
  assert.equal(given.length, late.length);
  // Shared parts come first, then the nearest area. A failed download is tried again.
  const away = (i) => { const { spots, within } = head.areas[i]; if (spots) return Math.max(0, Math.min(...spots.flatMap((x, k) => (k % 2 ? [] : Math.hypot(x - spot.x, spots[k + 1] - spot.z)))) - within); const [x0, z0, x1, z1] = head.areas[i]; return Math.hypot(Math.max(x0 - spot.x, 0, spot.x - x1), Math.max(z0 - spot.z, 0, spot.z - z1)); };
  assert.equal(order[0], 0);
  assert.equal(away(order[1]), Math.min(...head.areas.keys().filter((i) => i).map(away)));
  assert.deepEqual([troubles, order.filter((i) => i === 2).length, new Set(order).size], [1, 2, head.areas.length]);
  assert.ok(opened.has(spot, 1000) && !opened.lost(spot, 1000));

  // Finer plants come by kind and hold nobody up, so losing one kind changes nothing.
  const finer = head.areas.findIndex((a) => a?.spots), boxes = [...head.areas.keys()].filter((i) => Array.isArray(head.areas[i])), [gone, broken] = boxes;
  assert.ok(finer > 0 && boxes.length > 3);

  // An area that never comes, or that breaks on opening, holds up no other.
  const { setTimeout: later } = globalThis, partly = openCampus({ ...near, area: async (i) => {
    if (i === gone || i === finer) throw new Error('gone');
    return { bytes: i === broken ? null : rest[i].bytes, blob: new Blob([]) };
  } }, { scene: new THREE.Scene(), renderer: null, q, aniso: 2 });
  sets.splice(before.sets.length);
  parked.splice(before.parked.length);
  for (const list of [nightGlow, finishes, bounce]) list.splice(list.length / 2);
  globalThis.setTimeout = (go, ms, ...rest) => later(go, 0, ...rest);
  try {
    await partly.whole({ focus: () => spot, ready: async (meshes) => { for (const m of meshes) m.layers.mask = 1; }, pause: () => {}, trouble: () => {} });
  } finally {
    globalThis.setTimeout = later;
  }
  const middle = (i) => { const [x0, z0, x1, z1] = head.areas[i]; return { x: (x0 + x1) / 2, z: (z0 + z1) / 2 }; };
  assert.ok(partly.lost(middle(gone), 0) && partly.lost(middle(broken), 0) && !partly.has(middle(gone), 0));
  assert.ok(boxes.some((i) => partly.has(middle(i), 0)));

  const [px, pz] = head.areas[finer].spots;
  assert.equal(partly.lost({ x: px, z: pz }, 0), boxes.slice(0, 2).some((i) => { const [x0, z0, x1, z1] = head.areas[i]; return px >= x0 && px <= x1 && pz >= z0 && pz <= z1; }));

  // A place that has not arrived lets nobody closer and everybody away.
  const inside = middle(gone), far = { x: inside.x + 2000, z: inside.z }, at = (k) => ({ x: far.x + (inside.x - far.x) * k, z: far.z });
  let k = 0;
  while (!partly.closed(at(k + .0005), at(k))) k += .0005;
  assert.ok(partly.has(at(k), EDGE) && !partly.has(at(k + .0005), EDGE));
  assert.ok(!partly.closed(at(k), at(k + .0005)) && !partly.closed(at(k + .0005), at(k + .001)));
  assert.ok(!opened.closed(inside, far));

  const rebuilt = ['foliage-leaf-burst', 'lawn-blades'], flat = (group) => {
    const out = [];
    group.updateMatrixWorld(true);
    group.traverse((o) => { if (o !== group && !rebuilt.includes(o.name)) out.push(o); });
    return out;
  };
  const a = flat(built.group), b = flat(opened.group), p = new THREE.Vector3(), s = new THREE.Vector3(), m = new THREE.Matrix4(), n = new THREE.Matrix4();
  assert.equal(b.length, a.length);
  let corners = 0;
  a.forEach((o, i) => {
    const w = b[i];
    const kind = (x) => [x.name, x.visible, Boolean(x.isMesh), Boolean(x.isInstancedMesh), ...(x.isMesh ? [x.castShadow, x.receiveShadow, x.renderOrder, x.frustumCulled] : [])];
    assert.deepEqual(kind(w), kind(o));
    if (!o.isMesh) return;
    const count = (g) => (g.index ? g.index.count : g.attributes.position.count), at = (g, k) => (g.index ? g.index.getX(k) : k);
    assert.equal(count(w.geometry), count(o.geometry), o.name);
    assert.deepEqual(Object.keys(w.geometry.attributes).sort(), Object.keys(o.geometry.attributes).sort(), o.name);
    assert.deepEqual([w.geometry.groups, w.geometry.drawRange], [o.geometry.groups, o.geometry.drawRange]);
    if (o.isInstancedMesh) assert.equal(w.count, o.count, o.name);
    const copies = o.isInstancedMesh ? [0, o.count >> 1, o.count - 1].filter((k) => k >= 0 && k < o.count) : [-1];
    for (const copy of copies) {
      m.copy(o.matrixWorld);
      n.copy(w.matrixWorld);
      if (copy >= 0) {
        o.getMatrixAt(copy, m);
        w.getMatrixAt(copy, n);
        m.premultiply(o.matrixWorld);
        n.premultiply(w.matrixWorld);
        if (o.instanceColor) for (let c = 0; c < 3; c++) assert.ok(Math.abs(o.instanceColor.array[copy * 3 + c] - w.instanceColor.array[copy * 3 + c]) < .001, o.name);
      }
      for (let k = 0; k < count(o.geometry); k += 1 + (count(o.geometry) >> 6)) {
        p.fromBufferAttribute(o.geometry.attributes.position, at(o.geometry, k)).applyMatrix4(m);
        s.fromBufferAttribute(w.geometry.attributes.position, at(w.geometry, k)).applyMatrix4(n);
        assert.ok(p.distanceTo(s) < .006, `${o.name} moved ${p.distanceTo(s)} m`);
        corners++;
      }
    }
    const [mine, saved] = [o, w].map((x) => [].concat(x.material));
    saved.forEach((x, k) => {
      const y = mine[k];
      for (const key of Object.keys(y)) {
        if (typeof y[key] === 'number' && key !== 'version') assert.equal(x[key], y[key], `${o.name} ${key}`);
        if (y[key]?.isColor) assert.equal(x[key].getHex(), y[key].getHex());
        if (y[key]?.isTexture) assert.ok(x[key]?.isTexture, `${o.name} ${key}`);
      }
      assert.equal(Object.hasOwn(x, 'onBeforeCompile'), Object.hasOwn(y, 'onBeforeCompile'));
      assert.deepEqual(x.defines, y.defines);
    });
    assert.equal(Boolean(w.customDepthMaterial), Boolean(o.customDepthMaterial));
  });
  assert.ok(corners > 10000);

  const { rotors, ...world } = opened.world, { rotors: turned, ...was } = built.world;
  const text = (x) => JSON.stringify(x, (_, v) => (Math.abs(v) === Infinity ? String(v) : v));
  assert.equal(text(world), text(was));
  assert.deepEqual(rotors.map((r) => r.cage), turned.map((r) => r.cage));
  assert.deepEqual([opened.lamps, opened.beams], [built.lamps, built.beams]);
  assert.equal(built.squirrels.length, 4);
  assert.deepEqual(opened.squirrels, built.squirrels.map((s) => ({ ...s, tree: { x: s.tree.x, z: s.tree.z } })));
  for (const name of ['porch-floor', 'porch-upper-glass', 'drum-entrance']) assert.ok(opened.porch.getObjectByName(name), name);

  // Vehicles keep one box with the obstacles, so taking one clears its place.
  assert.equal(parked.length, before.parked.length);
  assert.ok(parked.every((v, i) => opened.world.obbs.includes(v.box) && v.kind === before.parked[i].kind && v.color.isColor));
  assert.equal(sets.length, before.sets.length);

  // Night reaches the saved finishes, and day comes back.
  assert.ok(nightGlow.length > 0 && nightGlow.length <= before.glow.length && bounce.length > 0 && finishes.length > 0);
  assert.equal(photoSky(opened.sky).material.uniforms.map.value, opened.sky);
  const glow = nightGlow.map((g) => g.mat.emissiveIntensity), keys = finishes.map((f) => f.mat.customProgramCacheKey());
  setNight(1);
  assert.ok(nightGlow.every((g) => g.mat.emissiveIntensity === g.intensity));
  setNight(0);
  assert.deepEqual([nightGlow.map((g) => g.mat.emissiveIntensity), finishes.map((f) => f.mat.customProgramCacheKey())], [glow, keys]);

});

test('meshes go to the graphics card in batches by size, and shared parts count once', () => {
  const shape = (bytes) => new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(bytes / 4), 3));
  const finish = new THREE.MeshBasicMaterial(), shared = shape(1200), mesh = (g) => new THREE.Mesh(g, finish);
  const small = Array.from({ length: 5 }, () => mesh(shared)), large = [mesh(shape(2400)), mesh(shape(12000)), mesh(shape(600))];
  assert.deepEqual(batches([...small, ...large], 3600).map((b) => b.length), [6, 1, 1]);
  assert.deepEqual(batches([], 3600), []);
});
