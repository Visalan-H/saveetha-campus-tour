import * as THREE from 'three';
import { freezeCampus, packShape } from './campus-save.js';
import { fingerprint } from './campus-open.js';
import { renderOnGround } from './terrain.js';
import { SPAWN } from './site.js';
import { VIEWS, viewFov } from './views.js';

// The browser half of saving: what the opening view shows, pictures and reflections.
const FIRST = 512, PROBE = 128, SHOWN = 60;

// Draws every mesh in a colour of its own and counts the pixels each one gets.
function shownFirst(renderer, scene, meshes, pose) {
  const W = 1280, H = 720, target = new THREE.WebGLRenderTarget(W, H), eye = new THREE.PerspectiveCamera(55, W / H, .5, 4200);
  const shown = new Map(), was = meshes.map((o) => [o, o.material, o.visible]), hidden = [], { fog } = scene;
  const clear = (o) => [].concat(o.material)[0].transparent, seeThrough = meshes.filter(clear);
  scene.traverse((o) => {
    if ((o.isSky || (o.isMesh && !meshes.includes(o))) && o.visible) hidden.push(o);
  });
  for (const o of hidden) o.visible = false;
  meshes.forEach((o, i) => {
    const [m] = [].concat(o.material), flat = new THREE.MeshBasicMaterial({ fog: false, toneMapped: false, side: m.side, map: m.alphaTest ? m.map : null, alphaTest: m.alphaTest });
    const id = new THREE.Vector3(((i + 1) & 255) / 255, ((i + 1) >> 8) / 255, 0);
    flat.onBeforeCompile = (sh) => {
      sh.uniforms.id = { value: id };
      sh.fragmentShader = 'uniform vec3 id;' + sh.fragmentShader.replace('#include <dithering_fragment>', 'gl_FragColor = vec4(id, 1.);');
    };
    flat.customProgramCacheKey = () => 'id';
    o.material = flat;
  });
  scene.fog = null;
  const look = (count) => {
    renderer.setRenderTarget(target);
    renderer.setClearColor(0, 1);
    renderer.clear();
    renderOnGround(renderer, scene, eye);
    const px = new Uint8Array(W * H * 4);
    renderer.readRenderTargetPixels(target, 0, 0, W, H, px);
    for (let i = 0; i < px.length; i += 4) {
      const o = meshes[px[i] + px[i + 1] * 256 - 1];
      if (o && count(o)) shown.set(o, (shown.get(o) || 0) + 1);
    }
  };
  // Wide and tall screens, and a little to either side for the first drag.
  for (const [aspect, turn] of [[W / H, 0], [.46, 0], [W / H, .12], [W / H, -.12]]) {
    const at = new THREE.Vector3(...pose.target), from = new THREE.Vector3(...pose.pos).sub(at).applyAxisAngle(new THREE.Vector3(0, 1, 0), turn);
    if (aspect < 1) from.multiplyScalar(1.85);
    eye.position.copy(from.add(at));
    eye.aspect = aspect;
    eye.fov = viewFov(aspect);
    eye.updateProjectionMatrix();
    eye.lookAt(at);
    // Things behind glass count, and so does the glass.
    for (const o of seeThrough) o.visible = false;
    look(() => true);
    for (const [o, , visible] of was) if (seeThrough.includes(o)) o.visible = visible;
    look((o) => seeThrough.includes(o));
  }
  for (const [o, material, visible] of was) {
    o.material.dispose();
    Object.assign(o, { material, visible });
  }
  for (const o of hidden) o.visible = true;
  scene.fog = fog;
  renderer.setRenderTarget(null);
  target.dispose();
  return shown;
}

// Shared-exponent colour, four bytes a texel, which graphics cards read as it is.
function shareExponent(px) {
  const out = new Uint32Array(px.length / 4), half = THREE.DataUtils.fromHalfFloat;
  for (let i = 0; i < out.length; i++) {
    const [r, g, b] = [0, 1, 2].map((k) => Math.min(65408, Math.max(0, half(px[i * 4 + k]) || 0))), top = Math.max(r, g, b);
    let e = Math.max(-16, Math.floor(Math.log2(top || 1e-9))) + 16, unit = 2 ** (e - 24);
    if (Math.floor(top / unit + .5) === 512) {
      e++;
      unit *= 2;
    }
    const q = (v) => Math.floor(v / unit + .5);
    out[i] = ((e << 27) | (q(b) << 18) | (q(g) << 9) | q(r)) >>> 0;
  }
  return out;
}

// Reads every blurred level of a reflection back from the graphics card.
function readProbe(renderer, generator, texture) {
  const map = texture.isPMREMTexture ? texture : generator.fromCubemap(texture).texture;
  const gl = renderer.getContext(), size = map.mipmaps[0].width, raw = renderer.properties.get(map).__webglTexture, frame = gl.createFramebuffer(), parts = [];
  const skip = Math.max(0, Math.log2(size / PROBE)), levels = map.mipmaps.length - skip;
  gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
  for (let l = skip; l < map.mipmaps.length; l++) for (let f = 0; f < 6; f++) {
    const n = size >> l, px = new Uint16Array(n * n * 4);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + f, raw, l);
    gl.readPixels(0, 0, n, n, gl.RGBA, gl.HALF_FLOAT, px);
    parts.push(shareExponent(px));
  }
  const error = gl.getError();
  gl.deleteFramebuffer(frame);
  renderer.resetState();
  if (error) throw new Error(`Reflection could not be read: ${error}`);
  return { probe: size >> skip, levels, parts };
}

class Pictures {
  blobs = [];
  size = 0;

  add(blob) {
    const at = this.size;
    this.blobs.push(blob);
    this.size += blob.size;
    return [at, blob.size];
  }
}

const webp = (canvas, quality) => canvas.convertToBlob({ type: 'image/webp', quality }).then((blob) => {
  if (blob.type !== 'image/webp') throw new Error('This browser cannot write WebP');
  return blob;
});
const rows = ({ data }) => {
  if (!(data instanceof Uint8Array || data instanceof Uint8ClampedArray)) throw new Error('Only 8-bit pictures can be saved');
  return data;
};

// One level below the other, with `pick` choosing what each pixel keeps.
function stack(levels, pick) {
  const c = new OffscreenCanvas(levels[0].width, levels.reduce((sum, l) => sum + l.height, 0)), x = c.getContext('2d');
  let y = 0;
  for (const l of levels) {
    const from = rows(l), to = new ImageData(l.width, l.height);
    for (let i = 0; i < from.length; i += 4) {
      pick(from, to.data, i);
      to.data[i + 3] = 255;
    }
    x.putImageData(to, 0, y);
    y += l.height;
  }
  return c;
}
const colour = (from, to, i) => { for (let k = 0; k < 3; k++) to[i + k] = from[i + k]; };
const cover = (from, to, i) => { for (let k = 0; k < 3; k++) to[i + k] = from[i + 3]; };

function halve(l) {
  const { width: wide } = l, width = wide >> 1, height = l.height >> 1, from = rows(l), data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) for (let k = 0; k < 4; k++) {
    const i = (y * 2 * wide + x * 2) * 4 + k;
    data[(y * width + x) * 4 + k] = (from[i] + from[i + 4] + from[i + wide * 4] + from[i + wide * 4 + 4]) / 4;
  }
  return { width, height, data };
}

async function savePicture(texture, entry, first, fine) {
  const { image } = texture, made = texture.mipmaps?.length > 0;
  const levels = made ? [...texture.mipmaps] : [image];
  const clear = levels[0].data && levels.some((l) => rows(l).some((v, i) => i % 4 === 3 && v < 255));
  if (clear || (made && levels[0].data)) {
    // Coverage has to survive in the distance, so these keep levels of their own.
    if (!made && texture.generateMipmaps) for (let l = levels[0]; l.width > 1 && l.height > 1;) levels.push(l = halve(l));
    const cut = levels.length > 3 ? Math.max(0, Math.ceil(Math.log2(levels[0].width / FIRST))) : 0;
    const save = async (to, some, quality) => ({ levels: some.map((l) => [l.width, l.height]), rgb: to.add(await webp(stack(some, colour), quality)), ...(clear && { a: to.add(await webp(stack(some, cover), .9)) }) });
    entry.small = await save(first, levels.slice(cut), cut ? .85 : .92);
    if (cut) entry.full = await save(fine, levels, .92);
    return;
  }
  const { width, height } = image, whole = new OffscreenCanvas(width, height), over = Math.max(width, height) / FIRST;
  if (image.data) whole.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(rows(image)), width, height), 0, 0);
  else whole.getContext('2d').drawImage(image, 0, 0);
  const best = await webp(whole, .92);
  if (over <= 1) {
    entry.small = { rgb: first.add(best) };
    return;
  }
  const less = new OffscreenCanvas(Math.max(1, Math.round(width / over)), Math.max(1, Math.round(height / over))), x = less.getContext('2d');
  x.imageSmoothingQuality = 'high';
  x.drawImage(whole, 0, 0, less.width, less.height);
  entry.small = { rgb: first.add(await webp(less, .85)) };
  entry.full = { rgb: fine.add(best) };
}

const gzip = (blob) => new Response(blob.stream().pipeThrough(new CompressionStream('gzip'))).blob();

// `send(name, blob)` stores one file. Returns what was stored, for the save tool.
export async function captureCampus({ campus, scene, renderer, sky, stamp, send }) {
  const meshes = [];
  for (const top of campus.fixed) top.traverse((o) => { if (o.isMesh) meshes.push(o); });
  if (meshes.length > 65535) throw new Error('Too many meshes to tell apart');
  const shown = shownFirst(renderer, scene, meshes, VIEWS.block);
  const { head, bytes, pictures, probes } = freezeCampus(campus, { near: (o) => shown.get(o) > SHOWN, start: SPAWN.block, isProbe: (t) => t.isRenderTargetTexture || t.isCubeTexture, sky, renderer, stamp });
  const near = new Pictures(), areas = head.areas.map(() => new Pictures()), fine = new Pictures(), home = ({ area }) => (area === undefined ? near : areas[area]);
  for (const { texture, entry } of pictures) await savePicture(texture, entry, home(entry), fine);
  const generator = new THREE.PMREMGenerator(renderer);
  for (const { texture, entry } of probes) {
    const { probe, levels, parts } = readProbe(renderer, generator, texture);
    Object.assign(entry, { probe, levels, at: home(entry).add(await gzip(new Blob(parts))) });
  }
  generator.dispose();
  const files = { 'near.paint': new Blob(near.blobs), 'fine.paint': new Blob(fine.blobs) };
  for (const i of head.areas.keys()) {
    files[`area${i}.shape`] = await gzip(new Blob(bytes.areas[i].parts));
    files[`area${i}.paint`] = new Blob(areas[i].blobs);
  }
  head.files = {};
  for (const [name, blob] of Object.entries(files)) head.files[name] = [blob.size, await fingerprint(blob)];
  files['near.shape'] = await gzip(packShape(head, bytes.near));
  for (const [name, blob] of Object.entries(files)) await send(name, blob);
  return JSON.stringify({
    files: Object.entries(files).map(([name, { size }]) => ({ name, bytes: size })),
    notes: [`${shown.size} of ${meshes.length} meshes in the opening view`, `${head.materials.length} finishes, ${head.materials.filter((m) => m.area === undefined).length} in the opening view`, ...['near', 'area', 'fine'].map((kind) => `${kind} ${(Object.entries(files).reduce((sum, [name, { size }]) => sum + (name.startsWith(kind) ? size : 0), 0) / 1e6).toFixed(2)} MB`), `${head.areas.length} areas, the shared one ${((files['area0.shape'].size + files['area0.paint'].size) / 1e6).toFixed(2)} MB`],
  });
}
