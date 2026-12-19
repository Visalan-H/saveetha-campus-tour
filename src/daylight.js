import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';

// Mid-morning in Chennai, late in the year: the sun stands about 49 degrees up
// in the south-east. North is -z and east is +x in world space.
const SUN = { azimuth: 151, elevation: 49 };

export function sunDirection({ azimuth, elevation } = SUN) {
  const az = THREE.MathUtils.degToRad(azimuth);
  const el = THREE.MathUtils.degToRad(elevation);
  return new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).normalize();
}

// Coastal humidity whitens the horizon and greys distant trees fast, so the
// sky is hazier than a temperate clear day and the fog takes its horizon tone.
export function setupDaylight(renderer, scene) {
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.55;

  const sunDir = sunDirection();
  const haze = new THREE.Color('#cbd2d3');
  scene.fog = new THREE.Fog(haze, 300, 1600);

  const sky = new Sky();
  sky.scale.setScalar(3000);
  const su = sky.material.uniforms;
  su.turbidity.value = 9;
  su.rayleigh.value = 1.6;
  su.mieCoefficient.value = 0.008;
  su.mieDirectionalG.value = 0.82;
  if (su.cloudCoverage) su.cloudCoverage.value = 0.24;
  if (su.cloudDensity) su.cloudDensity.value = 0.14;
  su.sunPosition.value.copy(sunDir);

  scene.add(sky);
  bakeEnvironment(renderer, scene, sky);
  scene.environmentIntensity = 0.08;

  // Pale paving and plaster bounce warm light into the covered galleries.
  // Give diffuse fill more weight than the blue sky probe in deep shade.
  const sun = new THREE.DirectionalLight('#fff2dd', 5.05);
  sun.castShadow = true;
  scene.add(sun, sun.target);
  const fill = new THREE.HemisphereLight('#f9faff', '#e6d9c4', 1.15);
  scene.add(fill);

  return { sun, sunDir, sky, fill, haze };
}

// The reflection probe sees the sky over a ground of lawn and laterite, so
// shaded undersides pick up a warm bounce instead of pure sky blue. Rebaked
// whenever the time of day changes.
export function bakeEnvironment(renderer, scene, source, groundColor = '#5a5438') {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const parent = source.parent;
  const visible = source.visible;
  source.visible = true;
  envScene.add(source);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(2500, 16).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: groundColor }));
  ground.position.y = -1;
  envScene.add(ground);
  const target = pmrem.fromScene(envScene, 0.02);
  ground.geometry.dispose();
  ground.material.dispose();
  pmrem.dispose();
  if (parent) parent.add(source);
  source.visible = visible;
  scene.userData.envTarget?.dispose();
  scene.userData.envTarget = target;
  scene.environment = target.texture;
}

// Capture the actual driveway, palms and shaded soffit. The sky-only
// environment cannot reflect nearby objects in the entrance windows.
// Called again after the light changes; the cube target is reused.
let porch = null;
export function capturePorch(renderer, scene, group, point) {
  if (!porch) {
    porch = new THREE.CubeCamera(.3, 4200, new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType }));
    porch.position.set(point.x, 3.2, point.z);
    for (const name of ['porch-upper-glass', 'drum-entrance']) {
      const glass = group.getObjectByName(name).material;
      glass.envMap = porch.renderTarget.texture;
      glass.envMapIntensity = name === 'porch-upper-glass' ? .38 : .6;
      glass.roughness = .09;
      glass.needsUpdate = true;
    }
  }
  porch.update(renderer, scene);
}
