import * as THREE from 'three';
import { NIGHT, nightGlow, finishes, bounce } from './materials.js';
import { sets } from './nearby.js';
import { parked } from './vehicles.js';
import { lawn } from './lawn.js';
import { savedDay } from './looks.js';
import { LIVE, DRAW_HOOKS, REBUILT } from './campus-open.js';

// Writes the finished campus to files that campus-open.js reads. Anything the files
// cannot hold stops the save, so a new kind of object never goes missing in silence.

const STEP = { position: 2048, uv: 8192, uv1: 8192 }, FINE = 4096, PLACED = 8192;
// Shapes with this many corners are piles of leaves. Two millimetres and a shade less do for them.
const PILE = 100000, ROUGH = { position: 512, normal: 128, color: 256 };
// Distant parts are saved by area, in squares of CELL metres. Larger ones go together in
// area 0, and so does all from squares with only a FEW corners to draw.
const CELL = 90, WIDE = 65, FEW = 4000;
// All that stands within this many metres of the walk start comes with the opening view.
const AROUND = 50;
const LIBRARY = { MeshStandardMaterial: 'physical', MeshPhysicalMaterial: 'physical', MeshBasicMaterial: 'basic', MeshLambertMaterial: 'lambert', MeshPhongMaterial: 'phong', MeshDepthMaterial: 'depth' };
const TEXTURE = ['name', 'wrapS', 'wrapT', 'rotation', 'colorSpace', 'anisotropy', 'minFilter', 'magFilter', 'generateMipmaps', 'flipY', 'channel', 'matrixAutoUpdate'];
const NOT_SAVED = new Set(['uuid', 'version', 'type', 'userData', 'onBeforeCompile', 'customProgramCacheKey', '_listeners']);

// Whole numbers, as differences from the entry before, split into byte planes for gzip.
class Bytes {
  parts = [];
  size = 0;

  put(ints, size, step) {
    const n = ints.length, d = new Uint32Array(n);
    let top = 0;
    for (let i = 0; i < n; i++) {
      const v = ints[i] - (i >= size ? ints[i - size] : 0) | 0;
      top |= d[i] = (v << 1) ^ (v >> 31);
    }
    const planes = top >>> 24 ? 4 : top >>> 16 ? 3 : top >>> 8 ? 2 : 1, out = new Uint8Array(n * planes), at = this.size;
    for (let p = 0; p < planes; p++) for (let i = 0; i < n; i++) out[p * n + i] = d[i] >>> (8 * p);
    this.parts.push(out);
    this.size += out.length;
    return step ? [at, n, planes, size, step] : [at, n, planes, size];
  }

  scaled(array, size, step) {
    const ints = new Int32Array(array.length);
    for (let i = 0; i < ints.length; i++) {
      const v = Math.round(array[i] * step);
      if (!(Math.abs(v) < 2 ** 31)) throw new Error(`Number out of range: ${array[i]}`);
      ints[i] = v;
    }
    return this.put(ints, size, step);
  }
}

// World data must be plain, because a copy of it has to behave the same.
function plain(v, path) {
  if (v === null || typeof v !== 'object') {
    if (typeof v === 'function' || Number.isNaN(v)) throw new Error(`Cannot save ${path}`);
    return v === Infinity ? '+inf' : v === -Infinity ? '-inf' : v;
  }
  if (Array.isArray(v)) return v.map((x, i) => plain(x, `${path}.${i}`));
  if (Object.getPrototypeOf(v) !== Object.prototype) throw new Error(`Cannot save ${path}, a ${v.constructor.name}`);
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plain(x, `${path}.${k}`)]));
}

const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const all = (attribute) => Float64Array.from({ length: attribute.count * attribute.itemSize }, (_, i) => attribute.getComponent(Math.floor(i / attribute.itemSize), i % attribute.itemSize));

// `near(mesh)` tells what the opening view shows, and `start` is where a walk begins. `isProbe(texture)` marks reflections,
// and `sky` is the sky texture. Pictures and reflections are listed for the caller to add.
export function freezeCampus(campus, { near, start, isProbe, sky, renderer = null, stamp = '' }) {
  if (NIGHT.value !== 0) throw new Error('Save the campus by day');
  campus.group.updateMatrixWorld(true);
  const bytes = { near: new Bytes(), areas: [new Bytes()] };
  const head = { stamp, texts: [], images: [], textures: [], materials: [], geometries: [], objects: [] };
  const seen = { text: new Map(), image: new Map(), texture: new Map(), material: new Map(), geometry: new Map(), object: new Map() };
  const pictures = [], probes = [], areas = [{}];
  // The area whose objects are being written, or null for the opening view.
  let area = null;
  const users = new Map(), making = [];
  const use = (entry) => {
    if (!users.has(entry)) users.set(entry, { areas: new Set(), parents: new Set() });
    if (making.length) users.get(entry).parents.add(making.at(-1));
    else users.get(entry).areas.add(area);
  };
  const once = (map, key, list, make) => {
    if (!map.has(key)) {
      // The number is taken first, because making one entry can add others.
      map.set(key, list.length);
      const entry = {};
      list.push(entry);
      making.push(entry);
      Object.assign(entry, make(entry));
      making.pop();
    }
    use(list[map.get(key)]);
    return map.get(key);
  };
  const text = (s) => {
    if (!seen.text.has(s)) seen.text.set(s, head.texts.push(s) - 1);
    return seen.text.get(s);
  };

  const texture = (t) => once(seen.texture, t, head.textures, (entry) => {
    if (isProbe(t)) {
      probes.push({ texture: t, entry });
      return {};
    }
    const image = once(seen.image, t.mipmaps?.length ? t.source : t.source.data, head.images, (e) => {
      pictures.push({ texture: t, entry: e });
      return {};
    });
    return { image, props: { ...Object.fromEntries(TEXTURE.map((k) => [k, t[k]])), repeat: t.repeat.toArray(), offset: t.offset.toArray(), center: t.center.toArray(), ...(!t.matrixAutoUpdate && { matrix: t.matrix.toArray() }) } };
  });

  const value = (v, path) => {
    if (v === undefined || v === null) return null;
    if (typeof v !== 'object') return plain(v, path);
    if (v.isTexture) return { tex: texture(v) };
    for (const is of ['Vector2', 'Vector3', 'Vector4', 'Color', 'Euler', 'Matrix3', 'Matrix4']) if (v[`is${is}`]) return { is, v: v.toArray() };
    if (Array.isArray(v)) return v.map((x, i) => value(x, `${path}.${i}`));
    if (ArrayBuffer.isView(v)) return { floats: [...v] };
    if (Object.getPrototypeOf(v) !== Object.prototype) throw new Error(`Cannot save ${path}, a ${v.constructor.name}`);
    return { plain: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, value(x, `${path}.${k}`)])) };
  };
  const live = new Map(Object.entries(LIVE).map(([name, u]) => [u, name]));
  const shader = (m, hook) => {
    const { vertexShader, fragmentShader } = THREE.ShaderLib[LIBRARY[m.type]], sh = { uniforms: {}, vertexShader, fragmentShader, defines: {} };
    hook.call(m, sh, renderer);
    if (Object.keys(sh.defines).length) throw new Error(`Shader defines on ${m.name || m.type}`);
    return { vs: text(sh.vertexShader), fs: text(sh.fragmentShader), uniforms: Object.fromEntries(Object.entries(sh.uniforms).map(([k, u]) => [k, live.has(u) ? { live: live.get(u) } : { value: value(u.value, k) }])) };
  };
  const material = (m) => once(seen.material, m, head.materials, () => {
    if (!LIBRARY[m.type]) throw new Error(`Cannot save a ${m.type}`);
    const fresh = new m.constructor(), props = {};
    for (const k of Object.keys(m)) {
      if (NOT_SAVED.has(k)) continue;
      const v = value(m[k], k);
      if (JSON.stringify(v) !== JSON.stringify(value(fresh[k], k))) props[k] = v;
    }
    if (Object.keys(m.userData).length) props.userData = { plain: Object.fromEntries(Object.entries(m.userData).map(([k, x]) => [k, value(x, k)])) };
    return { type: m.type, props, ...(Object.hasOwn(m, 'onBeforeCompile') && { shader: shader(m, m.onBeforeCompile) }) };
  });

  // Small shapes drawn large need finer steps, so each geometry knows its largest use.
  const largest = new Map(), scale = new THREE.Vector3(), matrix = new THREE.Matrix4();
  const note = (o, m) => largest.set(o.geometry, Math.max(largest.get(o.geometry) || 1, ...scale.setFromMatrixScale(m).toArray()));
  const homes = new Map();
  const geometry = (g) => once(seen.geometry, g, head.geometries, () => {
    const home = homes.get(g), file = home === null ? bytes.near : bytes.areas[home], names = [], each = {}, columns = [];
    if (Object.keys(g.morphAttributes).length) throw new Error('Cannot save shapes that morph');
    for (const [name, a] of Object.entries(g.attributes)) {
      if (a.isInstancedBufferAttribute) each[name] = file.scaled(all(a), a.itemSize, FINE);
      else names.push(name);
    }
    const finer = 2 ** Math.ceil(Math.log2(largest.get(g) || 1));
    const step = g.attributes.position.count > PILE ? { ...STEP, ...ROUGH } : STEP;
    const steps = names.map((n) => (n === 'position' ? step.position * finer : step[n] || FINE)), sizes = names.map((n) => g.attributes[n].itemSize);
    names.forEach((n, a) => {
      const from = all(g.attributes[n]);
      for (let c = 0; c < sizes[a]; c++) columns.push(Int32Array.from({ length: g.attributes[n].count }, (_, i) => Math.round(from[i * sizes[a] + c] * steps[a])));
    });
    // Corners that round to the same numbers become one.
    const count = g.index ? g.index.count : g.attributes.position.count, index = new Int32Array(count), met = new Map(), kept = [];
    for (let i = 0; i < count; i++) {
      const v = g.index ? g.index.getX(i) : i;
      let key = '';
      for (const column of columns) key += `${column[v]},`;
      let to = met.get(key);
      if (to === undefined) {
        met.set(key, to = kept.length);
        kept.push(v);
      }
      index[i] = to;
    }
    let column = 0;
    const attrs = {};
    names.forEach((n, a) => {
      const size = sizes[a], ints = new Int32Array(kept.length * size);
      for (let c = 0; c < size; c++) kept.forEach((v, i) => { ints[i * size + c] = columns[column + c][v]; });
      attrs[n] = file.put(ints, size, steps[a]);
      column += size;
    });
    const { start, count: some } = g.drawRange, ball = g.boundingSphere;
    return {
      ...(home !== null && { area: home }), attrs, index: file.put(index, 1), ...(Object.keys(each).length && { each }),
      ...(g.isInstancedBufferGeometry && { copies: g.instanceCount === Infinity ? '+inf' : g.instanceCount }),
      ...(g.groups.length && { groups: g.groups.map((x) => [x.start, x.count, x.materialIndex]) }),
      ...((start || some !== Infinity) && { range: [start, some === Infinity ? '+inf' : some] }),
      ...(ball && { sphere: [...ball.center.toArray(), ball.radius] }),
    };
  });

  const placed = new Set(sets.flatMap((s) => s.levels.flatMap((l) => l.meshes))), list = [];
  (function walk(children, p) {
    for (const child of children) {
      if (REBUILT.includes(child.name)) continue;
      const i = list.push({ o: child, p }) - 1;
      seen.object.set(child, i);
      head.objects.push({});
      walk(child.children, i);
    }
  })(campus.fixed, -1);
  for (const { o } of list) if (o.isMesh) {
    note(o, o.matrixWorld);
    if (o.isInstancedMesh) for (let i = 0; i < o.count; i++) {
      o.getMatrixAt(i, matrix);
      note(o, matrix.premultiply(o.matrixWorld));
    }
  }
  const object = ({ o, p }) => {
    if (!o.isMesh && o.type !== 'Group' && o.type !== 'Object3D') throw new Error(`Cannot save a ${o.type}`);
    if (Object.hasOwn(o, 'onBeforeRender') && !DRAW_HOOKS[o.name]) throw new Error(`Cannot save the draw hook of ${o.name}`);
    const d = { p, name: o.name || undefined, hidden: o.visible ? undefined : 1 };
    if (o.matrixAutoUpdate) {
      if (o.position.lengthSq()) d.at = o.position.toArray();
      if (o.rotation.x || o.rotation.y || o.rotation.z) d.turn = o.rotation.toArray();
      if (!same(o.scale.toArray(), [1, 1, 1])) d.scale = o.scale.toArray();
    } else d.matrix = o.matrix.toArray();
    const data = Object.entries(o.userData).filter(([, v]) => typeof v !== 'object');
    if (data.length) d.data = Object.fromEntries(data);
    if (!o.isMesh) return d;
    Object.assign(d, { cast: o.castShadow ? 1 : undefined, receive: o.receiveShadow ? 1 : undefined, order: o.renderOrder || undefined, loose: o.frustumCulled ? undefined : 1 });
    if (area !== null) d.area = area;
    d.g = geometry(o.geometry);
    d.m = Array.isArray(o.material) ? o.material.map(material) : material(o.material);
    if (o.customDepthMaterial) d.depth = material(o.customDepthMaterial);
    if (!o.isInstancedMesh) return d;
    d.room = o.instanceMatrix.count;
    d.n = o.count;
    // Sets of nearby detail place their own copies again.
    if (placed.has(o)) return d;
    const file = area === null ? bytes.near : bytes.areas[area];
    d.im = file.scaled(o.instanceMatrix.array, 16, PLACED);
    if (o.instanceColor) d.ic = file.scaled(o.instanceColor.array, o.instanceColor.itemSize, FINE);
    return d;
  };
  // Every object finds its area first, so a shape that two areas share goes to area 0.
  const cells = new Map(), ball = new THREE.Sphere(), setOf = new Map(sets.flatMap((s) => s.levels.flatMap((l) => l.meshes.map((m) => [m, s]))));
  const box = new THREE.Box3(), eye = new THREE.Vector3(start.x, 1.65, start.z);
  const byStart = (o) => {
    const owner = o.isInstancedMesh ? o : o.geometry;
    if (!owner.boundingBox) owner.computeBoundingBox();
    return box.copy(owner.boundingBox).applyMatrix4(o.matrixWorld).distanceToPoint(eye) < AROUND;
  };
  const simplest = new Set(sets.flatMap((s) => s.levels.at(-1).meshes));
  const spots = ({ places }) => places.flatMap(({ matrix: { elements: e } }) => [Math.round(e[12]), Math.round(e[14])]);
  const setBy = (s) => spots(s).some((x, i, all) => i % 2 === 0 && Math.hypot(x - start.x, all[i + 1] - start.z) < AROUND);
  const areaOf = (o) => {
    if (!o.isMesh || near(o)) return null;
    const set = setOf.get(o);
    if (set ? simplest.has(o) && setBy(set) : byStart(o)) return null;
    // Finer levels of the same plant travel together. Until they come, the simple level stands in.
    if (set && !simplest.has(o)) {
      const level = set.levels.find(({ meshes }) => meshes.includes(o)), key = level.meshes[0].geometry.uuid;
      if (!cells.has(key)) cells.set(key, { finer: { within: level.within, spots: [] }, sets: new Set(), shapes: new Set() });
      const cell = cells.get(key);
      if (!cell.sets.has(set)) cell.finer.spots.push(...spots(set));
      cell.sets.add(set);
      cell.shapes.add(o.geometry);
      return cell;
    }
    if (set) ball.copy(set.bounds);
    else {
      const owner = o.isInstancedMesh ? o : o.geometry, field = owner.boundingSphere;
      if (!field) owner.computeBoundingSphere();
      ball.copy(owner.boundingSphere).applyMatrix4(o.matrixWorld);
      owner.boundingSphere = field;
    }
    if (!(ball.radius < WIDE)) return 0;
    const key = `${Math.floor(ball.center.x / CELL)},${Math.floor(ball.center.z / CELL)}`;
    if (!cells.has(key)) cells.set(key, { box: new THREE.Box2(), shapes: new Set() });
    const cell = cells.get(key), { x, z } = ball.center, r = ball.radius;
    cell.box.expandByPoint(new THREE.Vector2(x - r, z - r)).expandByPoint(new THREE.Vector2(x + r, z + r));
    cell.shapes.add(o.geometry);
    return cell;
  };
  const found = list.map(({ o }) => areaOf(o));
  const uses = new Map();
  for (const { shapes } of cells.values()) for (const g of shapes) uses.set(g, (uses.get(g) || 0) + 1);
  for (const cell of cells.values()) {
    const corners = [...cell.shapes].reduce((sum, g) => sum + (uses.get(g) > 1 ? 0 : g.attributes.position.count), 0);
    cell.at = corners < FEW ? 0 : areas.push(cell) - 1;
    if (cell.at) bytes.areas.push(new Bytes());
  }
  const areaBy = found.map((cell) => cell?.at ?? cell);
  list.forEach(({ o }, i) => {
    if (!o.isMesh) return;
    const g = o.geometry, now = areaBy[i];
    if (!homes.has(g)) homes.set(g, now);
    else if (homes.get(g) !== now) homes.set(g, homes.get(g) === null || now === null ? null : 0);
  });
  // Shapes that the opening shares are written with it, so it goes first.
  for (area of [null, ...areas.keys()]) list.forEach((entry, i) => {
    if (areaBy[i] === area) head.objects[i] = object(entry);
  });

  // The opening light needs its reflections and sky at once. Later finishes can wait.
  area = null;
  head.day = value(savedDay(), 'day');
  head.sky = texture(sky);
  area = 0;
  const id = (o) => {
    if (!seen.object.has(o)) throw new Error(`Not part of the campus: ${o.name}`);
    return seen.object.get(o);
  };
  const { rotors, ...world } = campus.world;
  Object.assign(head, {
    world: plain(world, 'world'), lamps: plain(campus.lamps, 'lamps'), beams: campus.beams,
    squirrels: plain(campus.squirrels.map((s) => ({ ...s, tree: { x: s.tree.x, z: s.tree.z } })), 'squirrels'),
    porch: id(campus.porch), interior: id(campus.interior),
    turnstiles: rotors.map(({ cage, angle, view }) => ({ x: cage.x, z: cage.z, angle, view: id(view) })),
    nearby: sets.map(({ levels, places, tintAll }) => ({
      tintAll, levels: levels.map(({ meshes, within }) => ({ within: within === Infinity ? '+inf' : within, meshes: meshes.map(id) })),
      matrices: bytes.near.scaled(places.flatMap((p) => p.matrix.elements), 16, PLACED),
      ...(places[0]?.color && { colors: bytes.near.scaled(places.flatMap((p) => p.color.toArray()), 3, FINE) }),
    })),
    parked: parked.map(({ kind, set, index, x, z, heading, box }) => {
      const at = world.obbs.indexOf(box);
      if (at < 0) throw new Error('A parked vehicle has no obstacle');
      return [kind, sets.indexOf(set), index, x, z, heading, at];
    }),
    ...(lawn && { lawn: { grass: texture(lawn.grass), macro: texture(lawn.macro), size: lawn.macroSize } }),
  });
  const used = ({ mat }) => seen.material.has(mat);
  const side = (props) => value(Object.fromEntries(Object.entries(props).filter(([, v]) => typeof v !== 'function')), 'finish');
  head.night = {
    glow: nightGlow.filter(used).map(({ mat, intensity, day }) => [material(mat), intensity, day]),
    bounce: bounce.filter(used).map(({ mat, intensity }) => [material(mat), intensity]),
    finishes: finishes.filter(used).map(({ mat, props, day }) => ({ m: material(mat), props: side(props), day: side(day), ...(props.onBeforeCompile && { shaders: [shader(mat, props.onBeforeCompile), shader(mat, day.onBeforeCompile)] }) })),
  };
  // A picture goes where its finishes go, or to area 0 when several areas need it.
  const homeOf = (entry, met = new Set()) => {
    const { areas: direct, parents } = users.get(entry);
    for (const a of direct) met.add(a);
    for (const p of parents) homeOf(p, met);
    return met.has(null) ? null : met.size > 1 ? 0 : [...met][0];
  };
  for (const entry of [...head.materials, ...head.textures, ...head.images]) {
    const home = homeOf(entry);
    if (home !== null) entry.area = home;
  }
  head.areas = areas.map(({ box: b, finer }) => finer ?? (b ? [b.min.x, b.min.y, b.max.x, b.max.y] : null));
  head.start = { x: start.x, z: start.z, reach: AROUND };
  return { head, bytes, pictures, probes };
}

// The description and shapes of one file, before gzip.
export function packShape(head, bytes) {
  const text = new TextEncoder().encode(JSON.stringify(head));
  return new Blob([new Uint32Array([text.length]), text, ...bytes.parts]);
}
