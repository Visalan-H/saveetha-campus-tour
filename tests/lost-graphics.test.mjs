import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import * as THREE from 'three';
import { openCampus } from '../src/campus-open.js';
import { compileAhead } from '../src/warm-up.js';

// A graphics card that accepts everything and counts what it is given.
function card() {
  const canvas = Object.assign(new EventTarget(), { width: 8, height: 8, style: {} }), given = [], card = { canvas, given, lost: false, made: 0 };
  const answers = {
    canvas, given,
    getContextAttributes: () => ({ alpha: true }),
    getExtension: () => null,
    getSupportedExtensions: () => [],
    getShaderPrecisionFormat: () => ({ precision: 23, rangeMin: 127, rangeMax: 127 }),
    getParameter: (name) => (name === 'VERSION' ? 'WebGL 2.0' : name === 'SCISSOR_BOX' || name === 'VIEWPORT' ? [0, 0, 8, 8] : 4096),
    texSubImage2D: (...args) => { given.push(args); },
    isContextLost: () => card.lost,
    // Safari takes no shader from a lost card.
    createShader: () => {
      card.making?.(++card.made);
      return card.lost ? null : {};
    },
    shaderSource: (shader) => { if (!shader) throw new TypeError('no shader'); },
  };
  const gl = new Proxy(answers, { get: (own, name) => (name in own ? own[name] : /^[A-Z0-9_]+$/.test(name) ? name : () => ({})) });
  canvas.getContext = () => gl;
  return Object.assign(card, { gl });
}

test('the reflections survive a lost graphics context', async () => {
  const { canvas, gl, given } = card();
  const renderer = new THREE.WebGLRenderer({ canvas, context: gl });
  const size = 32, levels = 3, numbers = new Uint32Array(6 * (32 * 32 + 16 * 16 + 8 * 8)), packed = gzipSync(numbers);
  const empty = { images: [], materials: [], geometries: [], objects: [], areas: [], nearby: [], parked: [], turnstiles: [], world: {}, night: { glow: [], bounce: [], finishes: [] }, start: { x: 0, z: 0, radius: 1 } };
  const head = { ...empty, textures: [{ probe: size, levels, at: [0, packed.length] }], sky: 0, day: { plain: {} } };
  const opened = openCampus({ head, bytes: new Uint8Array(), paint: Promise.resolve(new Blob([packed])) }, { scene: new THREE.Scene(), renderer, aniso: 1 });
  await opened.painted();
  const first = given.splice(0).map((args) => args.slice(0, 6));
  assert.equal(first.length, 6 * levels);

  canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
  canvas.dispatchEvent(new Event('webglcontextrestored'));
  opened.restore();
  renderer.initTexture(opened.sky);
  assert.deepEqual(given.map((args) => args.slice(0, 6)), first);
  // Shaders read the number of blur levels and the size here.
  assert.deepEqual([opened.sky.mipmaps.length, opened.sky.mipmaps[0].width], [levels, size]);
});

test('shaders wait for a lost graphics card to come back', async () => {
  const phone = card(), { canvas, gl } = phone, renderer = new THREE.WebGLRenderer({ canvas, context: gl });
  const meshes = [new THREE.MeshBasicMaterial(), new THREE.MeshNormalMaterial()].map((material) => new THREE.Mesh(new THREE.BoxGeometry(), material));
  // The card goes while the second shader is made.
  phone.making = (count) => {
    if (count !== 2) return;
    phone.lost = true;
    setTimeout(() => {
      canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
      phone.lost = false;
      canvas.dispatchEvent(new Event('webglcontextrestored'));
    });
  };
  await compileAhead(renderer, new THREE.Scene(), new THREE.PerspectiveCamera(), false, meshes);
  assert.ok(meshes.every(({ material }) => renderer.properties.get(material).currentProgram));
});
