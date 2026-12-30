import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { WebGLPrograms } from '../node_modules/three/src/renderers/webgl/WebGLPrograms.js';
import { campusRenderer } from '../src/contact-shadows.js';
import { coverReach, dampGround, groundFocus, placeMirror, tooLow } from '../src/rain.js';
import { LOOKS } from '../src/looks.js';

test('the picture effects of night are prepared with the shaders that draw them', () => {
  let target = null;
  const renderer = {
    info: {},
    shadowMap: { enabled: true, type: THREE.PCFShadowMap },
    toneMapping: THREE.ACESFilmicToneMapping,
    outputColorSpace: THREE.SRGBColorSpace,
    getRenderTarget: () => target,
    state: { buffers: { depth: { getReversed: () => false } } },
  };
  const capabilities = { precision: 'highp', logarithmicDepthBuffer: false };
  const programs = new WebGLPrograms(renderer, { get: () => null }, { has: () => true }, capabilities, {}, { numPlanes: 0, numIntersection: 0 });
  const noLights = new Proxy({}, { get: () => [] });
  const scene = new THREE.Scene();
  const key = (mesh) => programs.getProgramCacheKey(programs.getParameters(mesh.material, noLights, [], scene, mesh, []));

  const passes = campusRenderer(renderer, scene, new THREE.PerspectiveCamera(), true).passes();
  assert.ok(passes.length > 5);
  for (const pass of passes) {
    target = pass.userData.pass === 'screen' ? null : new THREE.WebGLRenderTarget(1, 1);
    assert.equal(key(pass), key(new FullScreenQuad(pass.material)._mesh));
  }
});

test('a puddle shows what stands above it, mirrored at the height of the water', () => {
  const camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.2, 4200), mirror = new THREE.PerspectiveCamera(), matrix = new THREE.Matrix4();
  camera.position.set(12, 1.65, 30);
  camera.lookAt(4, 1, 2);
  camera.updateMatrixWorld();
  const lift = -3.2, level = -3.17, eye = new THREE.Vector3(12, 1.65 + lift, 30);
  placeMirror(mirror, camera, lift, level, matrix);
  // A lamp and the spot on the water where its reflection reaches the eye.
  const lamp = new THREE.Vector3(3, 2.4, -6), below = lamp.clone().setY(2 * level - lamp.y);
  const spot = eye.clone().lerp(below, (eye.y - level) / (eye.y - below.y));
  const seen = lamp.clone().project(mirror), looked = new THREE.Vector4(spot.x, spot.y, spot.z, 1).applyMatrix4(matrix);
  assert.ok(Math.abs(spot.y - level) < 1e-9);
  assert.ok(Math.abs(looked.x / looked.w - (seen.x / 2 + 0.5)) < 1e-6 && Math.abs(looked.y / looked.w - (seen.y / 2 + 0.5)) < 1e-6);
  // Nothing under the water may show in it.
  assert.ok(lamp.clone().project(mirror).z > -1);
  assert.ok(new THREE.Vector3(6, level - 0.5, 8).project(mirror).z < -1);
});

test('the reflection reaches past every edge of the picture', () => {
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 500), mirror = new THREE.PerspectiveCamera(), matrix = new THREE.Matrix4();
  camera.position.set(0, 1.65, 0);
  camera.lookAt(0, 1.2, -10);
  camera.updateMatrixWorld();
  // The water lies 3 cm above the ground, so the ground at the edge looks just outside.
  placeMirror(mirror, camera, 0, 0.03, matrix);
  for (const x of [-1, 0, 1]) {
    const down = new THREE.Vector3(x, -1, 0.5).unproject(camera).sub(camera.position);
    const spot = down.multiplyScalar(-camera.position.y / down.y).add(camera.position);
    const seen = new THREE.Vector4(spot.x, 0.03, spot.z, 1).applyMatrix4(matrix);
    for (const at of [seen.x / seen.w, seen.y / seen.w]) assert.ok(at > 0.02 && at < 0.98, `${at} at ${x}`);
  }
});

test('puddles leave out low copies and keep the ones placed high', () => {
  const copies = (shape, ...places) => {
    const mesh = new THREE.InstancedMesh(shape, new THREE.MeshBasicMaterial(), places.length);
    places.forEach(([y, size], i) => mesh.setMatrixAt(i, new THREE.Matrix4().makeScale(size, size, size).setPosition(0, y, 0)));
    mesh.updateMatrixWorld();
    return mesh;
  };
  const frame = new THREE.BoxGeometry(1, 1, 0.1), bush = new THREE.BoxGeometry(1, 2, 1).translate(0, 1, 0);
  assert.equal(tooLow(copies(frame, [0.6, 1], [12, 1])), false, 'window frames of an upper floor');
  assert.equal(tooLow(copies(frame, [0.6, 1])), true);
  assert.equal(tooLow(copies(bush, [0, 0.5], [0, 0.7])), true, 'a tall shape placed small');
  const raised = copies(frame, [0.6, 1]);
  raised.position.y = 9;
  raised.updateMatrixWorld();
  assert.equal(tooLow(raised), false);
});

test('the area that knows its roofs follows the view and stays near a walker', () => {
  const camera = new THREE.PerspectiveCamera(), out = new THREE.Vector3();
  camera.position.set(0, 1.65, 0);
  camera.lookAt(0, 1.65, -10);
  assert.ok(groundFocus(camera, 25, out).distanceTo(new THREE.Vector3(0, 0, -25)) < 1e-6, 'level view');
  camera.position.set(0, 40, 0);
  camera.lookAt(30, 0, 0);
  assert.ok(groundFocus(camera, 200, out).distanceTo(new THREE.Vector3(30, 0, 0)) < 1e-6, 'view from above');
  assert.deepEqual([1.65, 100, 900].map(coverReach), [80, 220.00000000000003, 420]);
});

test('after rain shares the shaders of the day and leaves its ground as it was', () => {
  const { night, lamps, rooms, toneMapping, post } = LOOKS.rain;
  assert.deepEqual([night, lamps, rooms, toneMapping], [0, 0, 0, THREE.ACESFilmicToneMapping]);
  for (const key of ['day', 'golden', 'night']) assert.equal(LOOKS[key].post?.rain, undefined);
  assert.ok(post.rain.mist > 0);
  const road = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color: '#808080', roughness: 0.92 }));
  const wall = new THREE.Mesh(road.geometry, new THREE.MeshStandardMaterial({ color: '#808080', roughness: 0.92 }));
  road.name = 'roads';
  const scene = new THREE.Scene().add(road, wall), state = ({ material: m }) => [m.color.getHexString(), m.roughness, m.version];
  const before = state(road);
  dampGround(scene, true);
  dampGround(scene, true);
  assert.ok(road.material.color.r < wall.material.color.r && road.material.roughness < 0.6);
  assert.deepEqual(state(wall), before);
  dampGround(scene, false);
  assert.deepEqual(state(road), before, 'and no shader is made again');
});
