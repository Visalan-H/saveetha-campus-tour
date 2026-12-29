import * as THREE from 'three';
import { sets, updateNearby, recheckNearby } from './nearby.js';
import { around, packSeen, patchAt, rowBytes, setBit, hasBit } from './seen.js';
import { renderOnGround } from './terrain.js';

// Looks around from every patch of walking ground and writes down what shows. It draws the
// saved campus with each object in a colour of its own and reads the picture back.
const WIDE = 1400, GRID = 4, ABOVE = [1.4, 3.2], REACH = [.8, 3.9];
const AROUND = [[0, 0], [0, 1], [0, 2], [0, 3]], EVERY = [...AROUND, [1, 0], [-1, 0]];
// Neighbours see what lies right above and below a patch, so its own looks go around only.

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

// `area` is [x0, z0, x1, z1] in metres. `tries` random spots then test the lists.
export async function makeSeen({ renderer, scene, objects, floorAt, stamp, area: [x0, z0, x1, z1], tries = 60 }) {
  const setOf = new Map(sets.flatMap((s, k) => s.levels.flatMap((l, level) => l.meshes.map((m) => [m, [k, level]]))));
  const places = sets.map((s) => s.places.length), starts = places.map((_, k) => objects.length + places.slice(0, k).reduce((a, b) => a + b, 0));
  const head = { stamp, size: GRID, x0, z0, nx: Math.ceil((x1 - x0) / GRID), nz: Math.ceil((z1 - z0) / GRID), low: REACH[0], high: REACH[1], objects: objects.length, places };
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
  const bits = new Int32Array(next).fill(-1);
  const number = () => {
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
  const { background } = scene, target = new THREE.WebGLRenderTarget(WIDE, WIDE), pixels = new Uint8Array(WIDE * WIDE * 4), colours = new Uint32Array(pixels.buffer);
  const eye = new THREE.PerspectiveCamera(90, 1, .5, 4200), counts = new Uint32Array(next);
  scene.background = null;
  renderer.shadowMap.needsUpdate = false;
  // Calls `found(bit, pixels)` for all that shows from a spot, with `turn` for test views.
  const look = (x, y, z, turn, sides, found) => {
    eye.position.set(x, y, z);
    if (updateNearby(eye.position)) number();
    for (const [up, side] of sides) {
      eye.rotation.set(up * Math.PI / 2, side * Math.PI / 2 + turn, 0, 'YXZ');
      renderer.setRenderTarget(target);
      renderer.setClearColor(0, 0);
      renderer.clear();
      renderOnGround(renderer, scene, eye);
      renderer.readRenderTargetPixels(target, 0, 0, WIDE, WIDE, pixels);
      counts.fill(0);
      for (let i = 0; i < colours.length; i++) counts[colours[i] & 0xffffff]++;
      for (let i = 1; i < next; i++) if (counts[i]) found(bits[i], counts[i]);
    }
    if (refused.size) throw new Error(`The graphics card refused a shader: ${[...refused][0].slice(0, 500)}`);
  };
  recheckNearby();
  const started = performance.now(), rows = [];
  for (let k = 0; k < head.nz; k++) for (let i = 0; i < head.nx; i++) {
    const row = new Uint8Array(rowBytes(head)), x = x0 + (i + .5) * GRID, z = z0 + (k + .5) * GRID;
    // What was never drawn here cannot be judged, so it always shows.
    objects.forEach((_, n) => { if (!known.has(n)) setBit(row, n); });
    sets.forEach((s, n) => { if (!judged(s)) s.places.forEach((_, p) => setBit(row, starts[n] + p)); });
    for (const h of ABOVE) look(x, floorAt(x, z) + h, z, 0, AROUND, (bit) => setBit(row, bit));
    rows.push(row);
    if (i === 0) await new Promise((done) => setTimeout(done));
  }
  const made = performance.now(), missed = [];
  let shown = 0, all = 0;
  const random = ((n) => () => (n = n * 16807 % 2147483647) / 2147483647)(7), total = objects.length + places.reduce((a, b) => a + b, 0);
  for (let n = 0; n < tries; n++) {
    const x = x0 + GRID + random() * (head.nx - 2) * GRID, z = z0 + GRID + random() * (head.nz - 2) * GRID, h = REACH[0] + random() * (REACH[1] - REACH[0]);
    const row = around({ head, rows }, patchAt(head, x, z, h)), lost = new Map();
    look(x, floorAt(x, z) + h, z, random() * 6, EVERY, (bit, count) => { if (!hasBit(row, bit)) lost.set(bit, (lost.get(bit) || 0) + count); });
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
  const views = tries * EVERY.length * WIDE * WIDE;
  return {
    bytes: packSeen(head, rows),
    notes: [`${rows.length} patches in ${((made - started) / 1000).toFixed(0)} s`, `${(100 * shown / all).toFixed(1)}% of ${total} things shown on average, ${known.size} single objects judged`,
      `${tries} test spots missed ${missed.reduce((sum, [n]) => sum + n, 0)} of ${views} pixels`, ...missed.slice(0, 6).filter(([n]) => n).map((m) => m.join(', '))],
  };
}
