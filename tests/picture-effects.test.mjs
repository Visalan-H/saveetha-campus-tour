import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { WebGLPrograms } from '../node_modules/three/src/renderers/webgl/WebGLPrograms.js';
import { campusRenderer } from '../src/contact-shadows.js';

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
