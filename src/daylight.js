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

// Light scattered into a long view at the horizon of the sky photograph.
export const HAZE = [0.86, 0.97, 1.04];

// Fog goes through the camera curve like everything else, so it meets the sky
// at the same colour on every quality tier.
function exposeFog() {
  THREE.ShaderChunk.fog_fragment = THREE.ShaderChunk.fog_fragment.replace('gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );', `
    vec3 air = fogColor;
    #ifdef TONE_MAPPING
      air = linearToOutputTexel( vec4( toneMapping( sRGBTransferEOTF( vec4( air, 1. ) ).rgb ), 1. ) ).rgb;
    #endif
    gl_FragColor.rgb = mix( gl_FragColor.rgb, air, fogFactor );
    // Edge smoothing reads surfaces just past their rim, where a steep one can give
    // any number. One bad sample would otherwise turn its whole pixel black.
    gl_FragColor.rgb = min( max( gl_FragColor.rgb, 0. ), 60. );`);
}

// Coastal humidity whitens the horizon and greys distant trees fast, so the
// sky is hazier than a temperate clear day and the fog takes its horizon tone.
export function setupDaylight(renderer, scene) {
  exposeFog();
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

  // The reflection probe sees the sky over a ground of lawn and laterite, so
  // shaded undersides pick up a warm bounce instead of pure sky blue.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.add(sky);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(2500, 16).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#5a5438' }));
  ground.position.y = -1;
  envScene.add(ground);
  scene.environment = pmrem.fromScene(envScene, 0.02).texture;
  scene.environmentIntensity = 0.08;
  envScene.remove(ground);
  ground.geometry.dispose();
  ground.material.dispose();
  scene.add(sky);
  pmrem.dispose();

  // Pale paving and plaster bounce warm light into the covered galleries.
  // Give diffuse fill more weight than the blue sky probe in deep shade.
  const sun = new THREE.DirectionalLight('#fff2dd', 5.05);
  sun.castShadow = true;
  scene.add(sun, sun.target);
  const fill = new THREE.HemisphereLight('#f9faff', '#e6d9c4', 1.15);
  scene.add(fill);

  return { sun, sunDir, sky, fill, haze };
}

// Bake the reflection probe again for golden hour and night. Day keeps the one
// from setupDaylight.
export function bakeEnvironment(renderer, source, groundColor) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const { parent, visible } = source;
  source.visible = true;
  envScene.add(source);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(2500, 16).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: groundColor }));
  ground.position.y = -1;
  envScene.add(ground);
  const target = pmrem.fromScene(envScene, 0.02);
  ground.geometry.dispose();
  ground.material.dispose();
  pmrem.dispose();
  parent.add(source);
  source.visible = visible;
  return target;
}

// Capture the actual driveway, palms and shaded soffit. The sky-only
// environment cannot reflect nearby objects in the entrance windows. Runs again
// after the light changes.
let porch = null;
export function capturePorch(renderer, scene, group, point, strength = 1) {
  const floor = group.getObjectByName('porch-floor').material;
  const target = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType });
  const camera = new THREE.CubeCamera(.3, 4200, target);
  camera.position.set(point.x, 3.2, point.z);
  camera.update(renderer, scene);
  for (const name of ['porch-upper-glass', 'drum-entrance']) {
    const glass = group.getObjectByName(name).material;
    glass.envMap = target.texture;
    glass.envMapIntensity = (name === 'porch-upper-glass' ? .38 : .6) * strength;
    glass.roughness = .09;
    glass.needsUpdate = true;
  }
  floor.envMap = target.texture;
  floor.envMapIntensity = .7 * strength;
  floor.roughness = .24;
  floor.needsUpdate = true;
  porch?.dispose();
  porch = target;
}
