import * as THREE from 'three';
import { sets, updateNearby, recheckNearby } from './nearby.js';
import { around, packTile, patchAt, placeIn, rowBytes, setBit, hasBit } from './seen.js';
import { resolveHit } from './collision.js';
import { renderOnGround } from './terrain.js';

// Looks around from every patch of walking ground and writes down what shows. It draws the
// saved campus with each object in a colour of its own and reads the picture back.
const WIDE = 1400, ABOVE = [1.4, 3.2], REACH = [.8, 3.5];
const AROUND = [[0, 0], [0, 1], [0, 2], [0, 3]], EVERY = [...AROUND, [1, 0], [-1, 0]];
// Above that reach the camera can look over the upper corridor floors.
// Neighbours see what lies right above and below a patch, so its own looks go around only.

// This many looks may wait for the graphics card at once.
const WAITING = 4;

// Glass, water and moving things hide nothing and are never left out.
const solid = (m) => !m.transparent && m.depthWrite && m.depthTest && m.colorWrite && !m.isShaderMaterial && !(m.transmission > 0);

const plain = (o) => [].concat(o.material).every(solid);

// Soft shade under a plant is see-through at every detail, so no look can find it.
export const judged = (set) => set.levels.every(({ meshes }) => meshes.some(plain));

// The object's own material with its number in place of its colour, so bends, sway and
// holes in leaves stay as they are.
function numbered(material, first) {
  const m = material.clone();
  m.onBeforeCompile = (s, r) => {
    material.onBeforeCompile(s, r);
    if (!s.vertexShader.includes('void main() {')) throw new Error('A shader has no plain main function');
    s.uniforms.firstNumber = { value: first };
    s.vertexShader = 'flat out highp int copyHere;\n' + s.vertexShader.replace('void main() {', 'void main() {\n#ifdef USE_INSTANCING\ncopyHere = gl_InstanceID;\n#else\ncopyHere = 0;\n#endif\n');
    const end = s.fragmentShader.lastIndexOf('}');
    s.fragmentShader = `flat in highp int copyHere;\nuniform highp int firstNumber;\n${s.fragmentShader.slice(0, end)}
      highp int numberHere = firstNumber + copyHere;
      gl_FragColor = vec4(float(numberHere & 255), float((numberHere >> 8) & 255), float((numberHere >> 16) & 255), 255.) / 255.;\n}`;
  };
  m.customProgramCacheKey = () => `${material.customProgramCacheKey()}numbered`;
  m.alphaToCoverage = false;
  return m;
}

// The patches a walker's camera can come to, each with spots to look from: the one nearest
// its middle, then the one furthest from that, which may lie behind a hedge. Someone walks
// a metre at a time from `start` wherever nothing is in the way, and the camera may stand
// one patch further.
export function walkable({ world, start, floorAt, head }) {
  const { minX, maxX, minZ, maxZ } = world.bound, wide = maxX - minX + 1, tried = new Set(), spots = new Map(), todo = [[Math.round(start.x), Math.round(start.z)]];
  const middle = (i, k) => [head.x0 + (i + .5) * head.size, head.z0 + (k + .5) * head.size];
  // Only the few things that reach into a patch can be in the way there.
  const near = (i, k) => {
    const [x, z] = middle(i, k), none = { circles: [], boxes: [] };
    return Object.fromEntries(['circles', 'boxes', 'obbs', 'arcs', 'polygons'].map((kind) => [kind, (world[kind] || []).filter((c) => resolveHit({ x, z }, head.size * .71 + .3, { ...none, [kind]: [c] }))]));
  };
  while (todo.length) {
    const [x, z] = todo.pop(), key = (z - minZ) * wide + x - minX;
    if (x < minX || x > maxX || z < minZ || z > maxZ || tried.has(key)) continue;
    tried.add(key);
    const [i, k] = patchAt(head, x, z), patch = `${i},${k}`, floor = floorAt(x, z);
    if (!spots.has(patch)) spots.set(patch, { open: [], things: near(i, k) });
    const { open, things } = spots.get(patch);
    if (resolveHit({ x, z }, .3, things, { minY: floor + .7, maxY: floor + 1.7 })) continue;
    open.push([x, z]);
    todo.push([x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1]);
  }
  const out = new Map();
  for (const [patch, { open }] of spots) if (open.length) {
    const [i, k] = patch.split(',').map(Number), [x, z] = middle(i, k), away = (p, from) => Math.hypot(p[0] - from[0], p[1] - from[1]);
    const at = open.reduce((a, b) => (away(b, [x, z]) < away(a, [x, z]) ? b : a));
    out.set(patch, { i, k, open, at, corner: open.reduce((a, b) => (away(b, at) > away(a, at) ? b : a)) });
  }
  for (const { i, k } of [...out.values()]) for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) {
    const patch = `${i + a},${k + b}`;
    if (!out.has(patch)) out.set(patch, { i: i + a, k: k + b, open: [], at: middle(i + a, k + b) });
  }
  return out;
}

// Gives each of `of` machines neighbouring tiles with about as many patches as the others.
export function share(patches, head, [n, of], only) {
  const tiles = new Map();
  for (const { i, k, open } of patches.values()) {
    const { name } = placeIn(head, i, k), x = head.x0 + i * head.size, z = head.z0 + k * head.size;
    if (!only || (x >= only[0] && z >= only[1] && x < only[2] && z < only[3])) tiles.set(name, (tiles.get(name) || 0) + (open.length ? 1 : 0));
  }
  const walked = [...tiles].filter(([, count]) => count).sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true })), total = walked.reduce((sum, [, count]) => sum + count, 0);
  let before = 0;
  return walked.filter(([, count]) => {
    const mine = Math.floor(before / total * of) === n;
    before += count;
    return mine;
  }).map(([name]) => name);
}

// Machine `part` = [n, of] makes its share of the tiles and hands each to `save(name, bytes)`.
// `tries` random spots then test the lists.
export async function makeSeen({ renderer, scene, objects, world, start, floorAt, stamp, save, part = [0, 1], size = 8, metres = 80, only, skip = [], tries = 60 }) {
  const setOf = new Map(sets.flatMap((s, k) => s.levels.flatMap((l, level) => l.meshes.map((m) => [m, [k, level]]))));
  const places = sets.map((s) => s.places.length), starts = places.map((_, k) => objects.length + places.slice(0, k).reduce((a, b) => a + b, 0));
  const head = { stamp, size, tile: metres / size, x0: world.bound.minX, z0: world.bound.minZ, low: REACH[0], high: REACH[1], objects: objects.length, places };
  const begun = performance.now(), patches = walkable({ world, start, floorAt, head }), names = share(patches, head, part, only).filter((name) => !skip.includes(name)), found = performance.now();
  const index = new Map(objects.map((o, i) => [o, i])), drawn = [], hidden = [], known = new Set();
  let next = 1;
  scene.traverseVisible((o) => {
    if (o.isMesh && index.has(o) && plain(o)) {
      drawn.push({ o, first: next, material: o.material });
      next += o.isInstancedMesh ? o.instanceMatrix.count : 1;
      if (!setOf.has(o)) known.add(index.get(o));
    } else if (o.isMesh || o.isPoints || o.isLine || o.isSprite) hidden.push([o, o.layers.mask]);
  });
  // A mesh of a nearby set is invisible while no copy is at its level.
  for (const [o] of setOf) if (!o.visible && plain(o)) {
    drawn.push({ o, first: next, material: o.material });
    next += o.instanceMatrix.count;
  }
  if (next > 0xffffff) throw new Error('Too many copies to number');
  for (const d of drawn) d.o.material = Array.isArray(d.material) ? d.material.map((m) => numbered(m, d.first)) : numbered(d.material, d.first);
  for (const [o] of hidden) o.layers.set(9);
  // Which bit each colour stands for. Copies in a set change places as their detail changes.
  let bits;
  const number = () => {
    // Looks that still wait for the card keep the numbers they were drawn with.
    bits = new Int32Array(next).fill(-1);
    const at = sets.map((s) => {
      const lists = s.levels.map(() => []);
      s.at.forEach((level, i) => lists[level]?.push(i));
      return lists;
    });
    for (const { o, first } of drawn) {
      const set = setOf.get(o);
      if (set) at[set[0]][set[1]].forEach((place, k) => { bits[first + k] = starts[set[0]] + place; });
      else for (let k = 0; k < (o.isInstancedMesh ? o.count : 1); k++) bits[first + k] = index.get(o);
    }
  };
  const refused = new Set(), before = renderer.debug.onShaderError;
  renderer.debug.onShaderError = (gl, program, vs, fs) => refused.add([gl.getProgramInfoLog(program), gl.getShaderInfoLog(vs), gl.getShaderInfoLog(fs)].join(' '));
  const { background } = scene, target = new THREE.WebGLRenderTarget(WIDE, WIDE), spare = Array.from({ length: WAITING }, () => new Uint8Array(WIDE * WIDE * 4)), free = [];
  const eye = new THREE.PerspectiveCamera(90, 1, .5, 4200), counts = new Uint32Array(next);
  scene.background = null;
  renderer.shadowMap.needsUpdate = false;
  const buffer = () => (spare.length ? spare.pop() : new Promise((done) => free.push(done)));
  // Calls `found(bit, pixels)` for all that shows from a spot, with `turn` for test views.
  // Resolves once everything is drawn, to a promise of the finished counts.
  let failed = null;
  const look = async (x, y, z, turn, sides, found) => {
    const counting = [];
    for (const [up, side] of sides) {
      const pixels = await buffer();
      eye.position.set(x, y, z);
      if (updateNearby(eye.position)) number();
      eye.rotation.set(up * Math.PI / 2, side * Math.PI / 2 + turn, 0, 'YXZ');
      renderer.setRenderTarget(target);
      renderer.setClearColor(0, 0);
      renderer.clear();
      renderOnGround(renderer, scene, eye);
      const means = bits;
      counting.push(renderer.readRenderTargetPixelsAsync(target, 0, 0, WIDE, WIDE, pixels).then(() => {
        const colours = new Uint32Array(pixels.buffer);
        counts.fill(0);
        for (let i = 0; i < colours.length; i++) counts[colours[i] & 0xffffff]++;
        for (let i = 1; i < next; i++) if (counts[i]) found(means[i], counts[i]);
      }).catch((error) => { failed ??= error; }).finally(() => {
        if (free.length) free.shift()(pixels);
        else spare.push(pixels);
      }));
    }
    if (failed) throw new Error(`The graphics card gave no picture: ${failed}`);
    if (refused.size) throw new Error(`The graphics card refused a shader: ${[...refused][0].slice(0, 500)}`);
    return { counted: Promise.all(counting) };
  };
  recheckNearby();
  // What was never drawn cannot be judged, so it always shows.
  const always = new Uint8Array(rowBytes(head));
  objects.forEach((_, n) => { if (!known.has(n)) setBit(always, n); });
  sets.forEach((s, n) => { if (!judged(s)) s.places.forEach((_, p) => setBit(always, starts[n] + p)); });
  const rows = new Map(), held = [];
  const rowOf = async ({ i, k, at, corner }) => {
    const name = `${i},${k}`;
    if (rows.has(name)) return;
    const row = always.slice();
    rows.set(name, row);
    for (const [[x, z], h] of [...ABOVE.map((above) => [at, above]), ...(corner ? [[corner, ABOVE[0]]] : [])]) {
      counting.push((await look(x, floorAt(x, z) + h, z, 0, AROUND, (bit) => setBit(row, bit))).counted);
    }
  };
  let counting = [];
  const wide = head.tile + 2;
  for (const name of names) {
    const [a, b] = name.slice(4).split('x').map(Number), inTile = Array.from({ length: wide * wide }, (_, n) => patches.get(`${a * head.tile + n % wide - 1},${b * head.tile + Math.floor(n / wide) - 1}`));
    for (const patch of inTile) if (patch) await rowOf(patch);
    await Promise.all(counting);
    if (failed) throw new Error(`The graphics card gave no picture: ${failed}`);
    counting = [];
    await save(name, packTile(inTile.map((patch) => (patch ? rows.get(`${patch.i},${patch.k}`) : null))));
    held.push(...inTile.filter((patch) => patch?.open.length && placeIn(head, patch.i, patch.k).name === name));
  }
  const made = performance.now(), missed = [], one = new Uint8Array(rowBytes(head));
  let shown = 0, all = 0;
  const random = ((n) => () => (n = n * 16807 % 2147483647) / 2147483647)(7), total = objects.length + places.reduce((a, b) => a + b, 0);
  for (let n = 0; n < tries && held.length; n++) {
    const { i, k, open } = held[Math.floor(random() * held.length)], [x, z] = open[Math.floor(random() * open.length)], h = REACH[0] + random() * (REACH[1] - REACH[0]);
    const row = around({ tile: 1 }, [-1, 0, 1].flatMap((b) => [-1, 0, 1].map((a) => rows.get(`${i + a},${k + b}`))), 4, one).slice(), lost = new Map();
    await (await look(x, floorAt(x, z) + h, z, random() * 6, EVERY, (bit, count) => { if (!hasBit(row, bit)) lost.set(bit, (lost.get(bit) || 0) + count); })).counted;
    for (let i = 0; i < total; i++) shown += hasBit(row, i);
    all += total;
    missed.push([[...lost.values()].reduce((a, b) => a + b, 0), +x.toFixed(1), +z.toFixed(1), +h.toFixed(2), ...[...lost].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([bit, count]) => `${objects[bit]?.name || (bit < objects.length ? 'object' : 'place')} ${bit}: ${count}`)]);
  }
  for (const { o, material } of drawn) {
    for (const m of [].concat(o.material)) m.dispose();
    o.material = material;
  }
  for (const [o, mask] of hidden) o.layers.mask = mask;
  scene.background = background;
  renderer.debug.onShaderError = before;
  renderer.setRenderTarget(null);
  target.dispose();
  missed.sort((a, b) => b[0] - a[0]);
  const views = tries * EVERY.length * WIDE * WIDE, lost = missed.reduce((sum, [n]) => sum + n, 0);
  return {
    head, lost: lost / views,
    notes: [`${names.length} tiles, ${rows.size} of ${patches.size} patches in ${((made - found) / 1000).toFixed(0)} s, after ${((found - begun) / 1000).toFixed(0)} s to find them`, `${(100 * shown / all).toFixed(1)}% of ${total} things shown on average, ${known.size} single objects judged`,
      `${tries} test spots missed ${lost} of ${views} pixels`, ...missed.slice(0, 6).filter(([n]) => n).map((m) => m.join(', '))],
  };
}
