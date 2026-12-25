import * as THREE from 'three';
import { NIGHT, nightGlow, finishes, bounce } from './materials.js';
import { NearbyDetail, recheckNearby } from './nearby.js';
import { parkVehicle } from './vehicles.js';
import { createTurnstile } from './turnstile.js';
import { createLeafBurst, foliageDisturb, leafGlow } from './vegetation.js';
import { windTime } from './wind.js';
import { buildLawn } from './lawn.js';
import { rippleWater } from './campus-features.js';
import { liftShade } from './drum.js';

// Opens a campus that campus-save.js wrote. Everything the opening view shows sits in the
// "near" files. The rest arrives area by area, nearest first.

// Shader values that the running tour changes. Saved materials join these again by name.
export const LIVE = { wind: windTime, disturb: foliageDisturb, night: NIGHT, leaf: leafGlow };
// Work that a mesh does just before it is drawn, by mesh name.
export const DRAW_HOOKS = { 'fountain-water': rippleWater, 'lobby-shade': liftShade };
// Built again on opening, because they move all the time and cost little.
export const REBUILT = ['foliage-leaf-burst', 'lawn-blades'];

const MATERIALS = { MeshStandardMaterial: THREE.MeshStandardMaterial, MeshPhysicalMaterial: THREE.MeshPhysicalMaterial, MeshBasicMaterial: THREE.MeshBasicMaterial, MeshLambertMaterial: THREE.MeshLambertMaterial, MeshPhongMaterial: THREE.MeshPhongMaterial, MeshDepthMaterial: THREE.MeshDepthMaterial };
const VALUES = { Vector2: THREE.Vector2, Vector3: THREE.Vector3, Vector4: THREE.Vector4, Color: THREE.Color, Euler: THREE.Euler, Matrix3: THREE.Matrix3, Matrix4: THREE.Matrix4 };

const gunzip = (blob) => new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();

// Walkers stop this many metres before an area that has not arrived.
export const EDGE = 22;

const STALLED = 10000, TRIES = 4, wait = (ms) => new Promise((done) => setTimeout(done, ms));

// The start of a file's SHA-256, or an empty text where the browser has none.
export async function fingerprint(blob) {
  if (!globalThis.crypto?.subtle) return '';
  const sum = new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()));
  return [...sum.subarray(0, 8)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Every file must be the one its description names, so parts of two releases never mix.
async function verify(blob, name, [size, print]) {
  const own = blob.size === size ? await fingerprint(blob) : null;
  if (own !== '' && own !== print) throw new Error(`${name} belongs to another campus`);
  return blob;
}

// Downloads one file. A connection that goes quiet is dropped and tried again.
async function download(url, named, tries = 3) {
  for (let left = tries; ; left--) {
    const stop = new AbortController();
    let quiet;
    const alive = () => {
      clearTimeout(quiet);
      quiet = setTimeout(() => stop.abort(), STALLED);
    };
    try {
      alive();
      const response = await fetch(url, { signal: stop.signal });
      // A missing file stays missing, so the page can go on without it at once.
      if (!response.ok) left = 1;
      if (!response.ok) throw new Error(`${url}: ${response.status}`);
      const parts = [], reader = response.body.getReader();
      for (let step; !(step = await reader.read()).done;) {
        parts.push(step.value);
        alive();
      }
      const blob = new Blob(parts);
      return named ? await verify(blob, url, named) : blob;
    } catch (error) {
      if (left <= 1) throw error;
      await wait(500);
    } finally {
      clearTimeout(quiet);
    }
  }
}

// The live tour keeps its files on the project's GitHub page, in a folder for each stamp.
// A page that is newer than the files finds none and builds its own campus.
export const liveFiles = (tier, stamp) => `https://visalan-h.github.io/saveetha-campus-tour/campus/${tier}/${stamp}`;

// Fetches the saved campus for `tier`, or gives null when the page has to build its own.
export async function fetchCampus(tier, stamp, base = `campus/${tier}`) {
  if (!stamp || typeof DecompressionStream === 'undefined' || typeof OffscreenCanvas === 'undefined') return null;
  const get = (name, named) => download(`${base}/${name}?${stamp}`, named);
  try {
    const paint = get('near.paint');
    paint.catch(() => {});
    const pack = readHead(await gunzip(await get('near.shape')));
    if (pack.head.stamp !== stamp) return null;
    const { files } = pack.head;
    return {
      ...pack,
      paint: paint.then((blob) => verify(blob, 'near.paint', files['near.paint'])),
      area: async (i) => {
        const [shape, blob] = await Promise.all(['shape', 'paint'].map((kind) => get(`area${i}.${kind}`, files[`area${i}.${kind}`])));
        return { ...await unpack(shape, numbersOf(pack.head, i)), blob };
      },
      fine: () => get('fine.paint', files['fine.paint']),
    };
  } catch {
    return null;
  }
}

// A saved file starts with the length of its description, then the description.
export function readHead(buffer) {
  const length = new DataView(buffer).getUint32(0, true), bytes = new Uint8Array(buffer);
  const head = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + length)), (_, v) => (v === '+inf' ? Infinity : v === '-inf' ? -Infinity : v));
  return { head, bytes: bytes.subarray(4 + length) };
}

// Whole numbers travel as differences from the entry before, split into byte planes.
export function readNumbers(bytes, [at, n, planes, size, step], whole = false) {
  const p = bytes.subarray(at, at + n * planes), out = whole ? new Uint32Array(n) : new Float32Array(n), last = new Int32Array(size), k = whole ? 1 : 1 / step;
  for (let i = 0, c = 0; i < n; i++) {
    let v = p[i];
    if (planes > 1) v |= p[n + i] << 8;
    if (planes > 2) v |= p[2 * n + i] << 16;
    if (planes > 3) v |= p[3 * n + i] << 24;
    last[c] = last[c] + ((v >>> 1) ^ -(v & 1)) | 0;
    out[i] = last[c] * k;
    if (++c === size) c = 0;
  }
  return out;
}

// Lists the numbers in the file of area `i`, each with whether they are whole.
function numbersOf({ geometries, objects }, i) {
  const out = [];
  for (const d of geometries) if (d.area === i) out.push(...[...Object.values(d.attrs), ...Object.values(d.each || {})].map((at) => [at, false]), [d.index, true]);
  for (const d of objects) if (d.area === i) for (const at of [d.im, d.ic]) if (at) out.push([at, false]);
  return out;
}

// Reading the numbers of an area takes long on a phone, so a second thread does it.
let helper, asked = 0;
const answers = new Map();
function startHelper() {
  const work = async ({ data: [id, blob, list] }) => {
    try {
      const bytes = new Uint8Array(await new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
      const made = list.map(([at, whole]) => read(bytes, at, whole));
      postMessage([id, made], made.map((a) => a.buffer));
    } catch {
      postMessage([id]);
    }
  };
  const url = URL.createObjectURL(new Blob([`const read = ${readNumbers};onmessage = ${work}`], { type: 'text/javascript' }));
  helper = new Worker(url);
  helper.onmessage = ({ data: [id, made] }) => {
    answers.get(id)(made);
    answers.delete(id);
  };
  helper.onerror = () => {
    helper = null;
    for (const answer of answers.values()) answer();
    answers.clear();
  };
}

// Gives the numbers by their place in the file, or the plain bytes where no second thread runs.
async function unpack(blob, list) {
  if (helper === undefined) try { startHelper(); } catch { helper = null; }
  const made = helper && await new Promise((done) => {
    answers.set(++asked, done);
    helper.postMessage([asked, blob, list]);
  });
  return made ? { made: new Map(list.map(([at], k) => [at[0], made[k]])) } : { bytes: new Uint8Array(await gunzip(blob)) };
}

function fillGeometry(geometry, numbers, d) {
  for (const [name, a] of Object.entries(d.attrs)) geometry.setAttribute(name, new THREE.BufferAttribute(numbers(a), a[3]));
  for (const [name, a] of Object.entries(d.each || {})) geometry.setAttribute(name, new THREE.InstancedBufferAttribute(numbers(a), a[3]));
  const index = numbers(d.index, true);
  geometry.clearGroups();
  geometry.setIndex(new THREE.BufferAttribute(geometry.attributes.position.count < 65536 ? new Uint16Array(index) : index, 1));
  for (const g of d.groups || []) geometry.addGroup(...g);
  if (d.range) geometry.setDrawRange(...d.range);
  geometry.boundingSphere = d.sphere ? new THREE.Sphere(new THREE.Vector3(...d.sphere), d.sphere[3]) : null;
}

function fillInstances(mesh, numbers, d) {
  if (d.im) mesh.instanceMatrix.array.set(numbers(d.im));
  if (d.ic) mesh.instanceColor = new THREE.InstancedBufferAttribute(numbers(d.ic), d.ic[3]);
  mesh.boundingSphere = null;
}

export function openCampus({ head, bytes, paint, area, fine }, { scene, renderer, q, aniso }) {
  const images = head.images.map((d) => ({ ...d, users: [] }));
  const textures = head.textures.map((d) => {
    if (d.probe) {
      const t = new THREE.CubeTexture([]);
      t.isPMREMTexture = true;
      t.mipmaps = Array.from({ length: d.levels }, (_, i) => ({ width: d.probe >> i, height: d.probe >> i }));
      return t;
    }
    const t = new THREE.Texture();
    for (const [k, v] of Object.entries(d.props)) {
      if (Array.isArray(v)) t[k].fromArray(v);
      else t[k] = v;
    }
    t.anisotropy = Math.min(aniso, t.anisotropy);
    t.userData.up = t.flipY;
    t.flipY = false;
    images[d.image].users.push(t);
    return t;
  });

  const read = (v) => {
    if (v === null || typeof v !== 'object') return v;
    if (Array.isArray(v)) return v.map(read);
    if (v.tex !== undefined) return textures[v.tex];
    if (v.is) return new VALUES[v.is]().fromArray(v.v);
    if (v.floats) return new Float32Array(v.floats);
    return Object.fromEntries(Object.entries(v.plain).map(([k, x]) => [k, read(x)]));
  };
  const shader = ({ vs, fs, uniforms }) => {
    const own = Object.fromEntries(Object.entries(uniforms).map(([k, u]) => [k, u.live ? LIVE[u.live] : { value: read(u.value) }]));
    return {
      onBeforeCompile: (sh) => {
        sh.vertexShader = head.texts[vs];
        sh.fragmentShader = head.texts[fs];
        Object.assign(sh.uniforms, own);
      },
      customProgramCacheKey: () => `saved${vs}-${fs}`,
    };
  };
  const materials = head.materials.map((d) => {
    const m = new MATERIALS[d.type]();
    for (const [k, v] of Object.entries(d.props)) {
      const value = read(v);
      if (value !== null && v.is && m[k]) m[k].copy(value);
      else m[k] = value;
    }
    return d.shader ? Object.assign(m, shader(d.shader)) : m;
  });

  const early = (at, whole) => readNumbers(bytes, at, whole);
  const geometries = head.geometries.map((d) => {
    const g = d.copies ? new THREE.InstancedBufferGeometry() : new THREE.BufferGeometry();
    if (d.copies) g.instanceCount = d.copies;
    if (d.area === undefined) fillGeometry(g, early, d);
    return g;
  });
  const material = (m) => (Array.isArray(m) ? m.map((i) => materials[i]) : materials[m]);
  const group = new THREE.Group(), waiting = head.areas.map(() => []);
  const objects = [];
  for (const d of head.objects) {
    let o;
    if (d.g === undefined) o = new THREE.Group();
    else if (d.room === undefined) o = new THREE.Mesh(geometries[d.g], material(d.m));
    else {
      o = new THREE.InstancedMesh(geometries[d.g], material(d.m), d.room);
      o.count = d.n;
      if (d.area === undefined) fillInstances(o, early, d);
    }
    objects.push(o);
    o.name = d.name || '';
    if (d.at) o.position.fromArray(d.at);
    if (d.turn) o.rotation.fromArray(d.turn);
    if (d.scale) o.scale.fromArray(d.scale);
    if (d.matrix) {
      o.matrixAutoUpdate = false;
      o.matrix.fromArray(d.matrix);
    }
    o.visible = !d.hidden;
    o.castShadow = Boolean(d.cast);
    o.receiveShadow = Boolean(d.receive);
    o.renderOrder = d.order || 0;
    o.frustumCulled = !d.loose;
    Object.assign(o.userData, d.data);
    if (d.depth !== undefined) o.customDepthMaterial = materials[d.depth];
    // No camera or ray meets a mesh without layers, and "visible" stays free for the tour.
    if (d.area !== undefined) {
      o.layers.mask = 0;
      waiting[d.area].push([o, d]);
    }
    DRAW_HOOKS[d.name]?.(o);
    (d.p < 0 ? group : objects[d.p]).add(o);
  }
  scene.add(group);

  const sets = head.nearby.map(({ levels, matrices, colors, tintAll }) => {
    const at = readNumbers(bytes, matrices), tone = colors && readNumbers(bytes, colors);
    const places = Array.from({ length: at.length / 16 }, (_, i) => ({ matrix: new THREE.Matrix4().fromArray(at, i * 16), color: tone ? new THREE.Color().fromArray(tone, i * 3) : undefined }));
    return new NearbyDetail(null, levels.map(({ meshes, within }) => ({ within, meshes: meshes.map((i) => objects[i]) })), places, { tintAll });
  });
  const { world } = head;
  for (const [kind, set, index, x, z, heading, box] of head.parked) parkVehicle(kind, sets[set], index, { x, z, heading, box: world.obbs[box] });
  world.rotors = head.turnstiles.map(({ x, z, angle, view }) => createTurnstile({ x, z }, angle, objects[view]));

  const night = head.night;
  for (const [m, intensity, day] of night.glow) nightGlow.push({ mat: materials[m], intensity, day });
  for (const [m, intensity] of night.bounce) bounce.push({ mat: materials[m], intensity });
  for (const { m, props, day, shaders } of night.finishes) {
    const both = [props, day].map((side, i) => ({ ...read(side), ...(shaders && shader(shaders[i])) }));
    finishes.push({ mat: materials[m], props: both[0], day: both[1] });
  }
  if (head.lawn) buildLawn(group, textures[head.lawn.grass], textures[head.lawn.macro], head.lawn.size, windTime, q);

  const paintAll = async (blob, home, pause) => {
    for (const [i, d] of head.textures.entries()) if (d.probe && d.area === home) await fillProbe(renderer, textures[i], d, blob);
    const mine = images.filter((e) => e.area === home);
    // The opening waits for every picture anyway. Later ones leave room for frames.
    if (home === undefined) await Promise.all(mine.map((e) => paintImage(blob, e, e.small)));
    else for (const e of mine) {
      await paintImage(blob, e, e.small);
      await pause();
    }
  };
  const missing = new Set(head.areas.keys()), lost = new Set();
  const away = (i, { x, z }) => {
    const { spots, within } = head.areas[i];
    if (spots) return spots.reduce((least, sx, k) => (k % 2 ? least : Math.min(least, Math.max(0, Math.hypot(sx - x, spots[k + 1] - z) - within))), Infinity);
    const [x0, z0, x1, z1] = head.areas[i];
    return Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1));
  };

  // Metres to the nearest area still on its way. Finer plants hold nobody up. The start of
  // the walk came with the opening view, and elsewhere no place is complete without area 0.
  const { start } = head;
  const gap = (spot) => {
    let least = missing.has(0) ? -1 : Infinity;
    for (const i of missing) if (i && !head.areas[i].spots) least = Math.min(least, away(i, spot));
    return Math.max(least, start.reach - Math.hypot(spot.x - start.x, spot.z - start.z));
  };

  return {
    group, world,
    porch: objects[head.porch], interior: objects[head.interior],
    lamps: head.lamps, beams: head.beams, squirrels: head.squirrels,
    leafBurst: createLeafBurst(group),
    day: read(head.day), sky: textures[head.sky],
    // Resolves once the surfaces of the opening view are in place.
    painted: () => paint.then((blob) => paintAll(blob)),
    // Tells whether everything within `reach` metres of a spot stands.
    has: (spot, reach = EDGE) => !missing.size || gap(spot) > reach,
    // Tells whether a step leads towards an area that is on its way. Steps back stay free.
    closed: (to, from) => missing.size > 0 && gap(to) < EDGE && gap(to) < gap(from),
    // Tells whether something there could not be had, however often it was tried.
    lost: (spot, reach = EDGE) => [...lost].some((i) => !i || (!head.areas[i].spots && away(i, spot) <= reach)),
    // Brings the rest, nearest to `focus()` first. `ready(meshes)` lets the meshes appear,
    // and `trouble()` hears about failed tries. An area that fails holds up no other.
    async whole({ focus, ready, pause, trouble }) {
      const install = async (i, { bytes: rest, made, blob }) => {
        const numbers = (at, whole) => made?.get(at[0]) ?? readNumbers(rest, at, whole);
        for (const [k, d] of head.geometries.entries()) if (d.area === i) {
          fillGeometry(geometries[k], numbers, d);
          await pause();
        }
        for (const [o, d] of waiting[i]) if (d.room !== undefined) fillInstances(o, numbers, d);
        await paintAll(blob, i, pause);
        await ready(waiting[i].map(([o]) => o));
        missing.delete(i);
        recheckNearby();
      };
      // Areas are put in place one at a time, and area 0 holds what others share.
      let turn = Promise.resolve(), shared;
      const bring = async (i) => {
        for (let tried = 1; tried <= TRIES; tried++) {
          try {
            const parts = await area(i);
            if (i) await shared;
            if (lost.has(0)) break;
            const mine = turn.then(() => install(i, parts));
            turn = mine.catch(() => {});
            return await mine;
          } catch {
            trouble();
            // Time without a network does not count as a try.
            do await wait(tried * 2000); while (globalThis.navigator?.onLine === false);
          }
        }
        lost.add(i);
      };
      const left = new Set([...missing].filter((i) => i));
      const worker = async () => {
        while (left.size) {
          // Each distance can scan hundreds of plants. Measure each area at most once.
          const spot = focus();
          let i, nearest = Infinity;
          for (const candidate of left) {
            const distance = away(candidate, spot);
            if (i === undefined || distance < nearest) {
              i = candidate;
              nearest = distance;
              if (!nearest) break;
            }
          }
          left.delete(i);
          await bring(i);
        }
      };
      shared = bring(0);
      await Promise.all([shared, worker(), worker()]);
    },
    // Swaps in the full-size surfaces, one a pause. Each goes to the graphics card at once.
    async sharpen(pause) {
      const blob = await fine();
      for (const e of images) if (e.full) {
        await paintImage(blob, e, e.full);
        for (const t of e.users) renderer.initTexture(t);
        await pause();
      }
    },
  };
}

const bitmap = (blob, up) => createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none', imageOrientation: up ? 'flipY' : 'from-image' });
const part = (blob, [at, n]) => blob.slice(at, at + n, 'image/webp');
async function pixels(blob) {
  const b = await bitmap(blob), c = new OffscreenCanvas(b.width, b.height), x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(b, 0, 0);
  return x.getImageData(0, 0, b.width, b.height).data;
}

function fill(t, source, mipmaps = []) {
  // The driver rejects a larger picture in the place of a small one.
  if (t.version) t.dispose();
  t.source = source;
  t.mipmaps = mipmaps;
  t.needsUpdate = true;
}

async function paintImage(blob, { users }, d) {
  if (!users.length) return;
  if (!d.levels) {
    for (const up of [true, false]) {
      const some = users.filter((t) => t.userData.up === up);
      if (!some.length) continue;
      const source = new THREE.TextureSource(await bitmap(part(blob, d.rgb), up));
      for (const t of some) fill(t, source);
    }
    return;
  }
  // Cutouts keep colour under their clear parts, so colour and coverage travel apart.
  const [rgb, a] = await Promise.all([pixels(part(blob, d.rgb)), d.a && pixels(part(blob, d.a))]), wide = d.levels[0][0];
  let y = 0;
  const levels = d.levels.map(([width, height]) => {
    const data = new Uint8Array(width * height * 4);
    for (let r = 0; r < height; r++) {
      const from = (y + r) * wide * 4;
      data.set(rgb.subarray(from, from + width * 4), r * width * 4);
      if (a) for (let i = 0; i < width; i++) data[(r * width + i) * 4 + 3] = a[from + i * 4];
    }
    y += height;
    return { data, width, height };
  });
  for (const t of users) {
    t.isDataTexture = true;
    fill(t, new THREE.TextureSource(levels[0]), levels.length > 1 ? levels : []);
  }
}

// Reflections come blurred already, one level for each roughness.
async function fillProbe(renderer, t, d, blob) {
  const all = new Uint32Array(await gunzip(blob.slice(d.at[0], d.at[0] + d.at[1]))), sizes = t.mipmaps;
  let at = 0;
  const levels = Array.from({ length: d.levels }, (_, l) => Array.from({ length: 6 }, () => {
    const n = d.probe >> l;
    return new THREE.DataTexture(all.subarray(at, at += n * n), n, n, THREE.RGBFormat, THREE.UnsignedInt5999Type);
  }));
  Object.assign(t, { image: levels[0], mipmaps: levels.slice(1).map((image) => ({ image })), format: THREE.RGBFormat, type: THREE.UnsignedInt5999Type, flipY: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, needsUpdate: true });
  renderer.initTexture(t);
  // three.js reads the number of blur levels here and must not convert the map again.
  t.mipmaps = sizes;
  t.isRenderTargetTexture = true;
}
