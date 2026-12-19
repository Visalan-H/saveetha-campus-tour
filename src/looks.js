import * as THREE from 'three';
import { sunDirection, bakeEnvironment } from './daylight.js';
import { setNight } from './materials.js';

// Three times of day over Thandalam. The sun path is the late-year Chennai
// one: mid-morning in the south-east, setting in the west-south-west. The
// moon stands where it would on a clear night a few days after full.
export const LOOKS = {
  day: {
    label: 'Day',
    sun: { azimuth: 151, elevation: 52 },
    sunColor: '#fff1de',
    sunIntensity: 5.2,
    fill: ['#cfdcff', '#a89878', 0.22],
    env: 0.45,
    ground: '#5e5a3c',
    sky: { turbidity: 3.2, rayleigh: 1.8, mie: 0.004, g: 0.82, clouds: 0.32, density: 0.35 },
    fog: '#c3d0da',
    haze: 1.8,
    exposure: 0.58,
    night: 0,
    lamps: 0,
    rooms: 0.35,
    post: { ao: 1, bloom: [0.1, 0.4, 3.5], tint: [1, 1, 1], saturation: 1.18, contrast: 1.12, lift: [0, 0, 0], vignette: 0.22, grain: 0.012 },
  },
  golden: {
    label: 'Golden hour',
    sun: { azimuth: 250, elevation: 10 },
    sunColor: '#ff9a50',
    sunIntensity: 5.6,
    fill: ['#7f93c4', '#5a4330', 0.12],
    env: 0.28,
    ground: '#4d3b26',
    sky: { turbidity: 6, rayleigh: 2.6, mie: 0.008, g: 0.88, clouds: 0.35, density: 0.35 },
    fog: '#a0938d',
    haze: 2,
    exposure: 0.66,
    night: 0.35,
    lamps: 0.25,
    rooms: 0.6,
    post: { ao: 1, bloom: [0.2, 0.3, 3], tint: [1.05, 0.98, 0.9], saturation: 1.18, contrast: 1.1, lift: [0.01, 0.004, 0], vignette: 0.32, grain: 0.016 },
  },
  night: {
    label: 'Night',
    sun: { azimuth: 205, elevation: 48 },
    sunColor: '#9db4ff',
    sunIntensity: 0.32,
    fill: ['#2a3a66', '#141410', 0.18],
    env: 0.35,
    ground: '#0b0c0d',
    fog: '#433f4b',
    haze: 1,
    exposure: 1.6,
    night: 1,
    lamps: 1,
    rooms: 1,
    post: { ao: 0.7, bloom: [0.55, 0.55, 0.85], tint: [0.94, 0.98, 1.06], saturation: 1.05, contrast: 1.06, lift: [0, 0.004, 0.012], vignette: 0.36, grain: 0.02 },
  },
};

export const LOOK_KEYS = Object.keys(LOOKS);

export function applyLook(key, { renderer, scene, sun, sunDir, sky, nightSky, fill, photo, street, pool, anchors }) {
  const look = LOOKS[key];
  const night = key === 'night';
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = look.exposure;
  sunDir.copy(sunDirection(look.sun));
  sun.color.set(look.sunColor);
  sun.intensity = look.sunIntensity;
  fill.color.set(look.fill[0]);
  fill.groundColor.set(look.fill[1]);
  fill.intensity = look.fill[2];
  sky.visible = !night;
  nightSky.visible = night;
  if (night) nightSky.material.uniforms.moonDir.value.copy(sunDir);
  else {
    const u = sky.material.uniforms;
    u.turbidity.value = look.sky.turbidity;
    u.rayleigh.value = look.sky.rayleigh;
    u.mieCoefficient.value = look.sky.mie;
    u.mieDirectionalG.value = look.sky.g;
    if (u.cloudCoverage) u.cloudCoverage.value = look.sky.clouds;
    if (u.cloudDensity) u.cloudDensity.value = look.sky.density;
    u.sunPosition.value.copy(sunDir);
  }
  bakeEnvironment(renderer, scene, night ? nightSky : sky, look.ground);
  scene.environmentIntensity = look.env;
  scene.fog.color.set(look.fog);
  setNight(look.night);
  street.setLevel(look.lamps);
  pool.setAnchors(anchors, { street: look.lamps, room: look.rooms, porch: look.lamps });
  photo.setLook(look.post);
  return look;
}
