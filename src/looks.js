import * as THREE from 'three';
import { sunDirection, bakeEnvironment, HAZE } from './daylight.js';
import { setNight } from './materials.js';
import { leafGlow } from './vegetation.js';
import { dampGround } from './rain.js';

// Three times of day over Thandalam, and the hour after a shower. The sun path is
// the late-year Chennai one: mid-morning in the south-east, setting in the
// west-south-west. The moon stands where it would on a clear night a few days after full.
export const LOOKS = {
  // Day is the light set in setupDaylight, untouched.
  day: { label: 'Day', haze: 1, night: 0, lamps: 0, rooms: 0 },
  golden: {
    label: 'Golden hour',
    sun: { azimuth: 250, elevation: 10 },
    sunColor: '#ff9a50',
    sunIntensity: 5.6,
    fill: ['#7f93c4', '#5a4330', 0.12],
    env: 0.28,
    ground: '#4d3b26',
    // Thin haze and a low cap keep the sun from washing out whatever stands before it.
    sky: { turbidity: 3, rayleigh: 2.6, mie: 0.0025, g: 0.8, clouds: 0.35, density: 0.35 },
    fog: '#a0938d',
    haze: 2,
    exposure: 0.66,
    night: 0.35,
    lamps: 0.25,
    rooms: 0.6,
    post: { ao: 1, cap: 5, bloom: [0.08, 0.2, 3], tint: [1.05, 0.98, 0.9], saturation: 1.18, contrast: 1.1, lift: [0.01, 0.004, 0], vignette: 0.32, grain: 0.016 },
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
    post: { ao: 0.7, cap: 32, bloom: [0.55, 0.55, 0.85], tint: [0.94, 0.98, 1.06], saturation: 1.05, contrast: 1.06, lift: [0, 0.004, 0.012], vignette: 0.36, grain: 0.02 },
  },
  // Late afternoon as the clouds break. No lamps, so it shares the material shaders of the day.
  // The wet ground and puddles are for the look only and follow no survey.
  rain: {
    label: 'After rain',
    sun: { azimuth: 236, elevation: 27 },
    sunColor: '#ffd3a0',
    sunIntensity: 5.4,
    fill: ['#dfe0de', '#a8987a', 0.62],
    env: 0.2,
    ground: '#4a463a',
    sky: { turbidity: 7, rayleigh: 1.5, mie: 0.005, g: 0.8, clouds: 0.62, density: 0.6 },
    // Between the sky at the horizon beside the sun and away from it. High quality goes by direction.
    fog: new THREE.Color().setRGB(1.4, 1.53, 1.6),
    haze: 1,
    exposure: 0.62,
    toneMapping: THREE.ACESFilmicToneMapping,
    night: 0,
    lamps: 0,
    rooms: 0,
    post: {
      ao: 1, cap: 8, bloom: [0.07, 0.35, 2.6], tint: [1.03, 1, 0.96], saturation: 1.12, contrast: 1.08, lift: [0, 0.003, 0.008], vignette: 0.3, grain: 0.012,
      rain: { mist: 0.003, sky: '#93a5b6' },
    },
  },
};

export const LOOK_KEYS = Object.keys(LOOKS);

const SKY = { turbidity: 'turbidity', rayleigh: 'rayleigh', mieCoefficient: 'mie', mieDirectionalG: 'g', cloudCoverage: 'clouds', cloudDensity: 'density' };
let day = null, probe = null;

function dayLight({ renderer, scene, sun, sunDir, sky, fill }) {
  const u = sky.material.uniforms;
  day ??= {
    toneMapping: renderer.toneMapping, exposure: renderer.toneMappingExposure, sunDir: sunDir.clone(),
    sunColor: sun.color.clone(), sunIntensity: sun.intensity, fill: [fill.color.clone(), fill.groundColor.clone(), fill.intensity],
    sky: Object.fromEntries(Object.entries(SKY).map(([name, k]) => [k, u[name]?.value])),
    fog: scene.fog.color.clone(), environment: scene.environment, env: scene.environmentIntensity,
  };
  return day;
}

// A saved campus brings its day light along, so nothing is measured or baked on opening.
export const savedDay = () => day;
export function restoreDay(light, ctx) {
  Object.assign(dayLight(ctx), light);
}

// Has the shape of a baked reflection and no picture. Shaders depend on the shape alone.
export function blankReflection() {
  const blank = new THREE.CubeTexture([]);
  blank.isPMREMTexture = true;
  blank.mipmaps = [256, 128, 64, 32, 16, 8].map((width) => ({ width, height: width }));
  return blank;
}

// Day light measured from the sky photograph. The sun gives about three times
// the light of the open sky, and sunlit ground bounces the rest into the shade.
export function photographDay(key, ctx) {
  Object.assign(dayLight(ctx), {
    exposure: 0.84,
    sunColor: new THREE.Color('#fff0dc'),
    sunIntensity: 6.6,
    // Sunlit soil and walls warm the shade more than the baked sky alone does.
    fill: [new THREE.Color('#ffe8c4'), new THREE.Color('#e9cfa4'), 0.5],
    environment: bakeEnvironment(ctx.renderer, ctx.dome, '#8d8468').texture,
    env: 0.58,
    fog: new THREE.Color().setRGB(...HAZE),
    grade: { saturation: 1.08, contrast: 1.03 },
  });
  applyLook(key, ctx);
}

// `reflections` takes the place of a new sky reflection, which costs a moment to bake.
export function applyLook(key, ctx, reflections = null) {
  const { renderer, scene, sun, sunDir, sky, dome, nightSky, fill, photo, pool, headlight, anchors } = ctx;
  const look = LOOKS[key], isDay = key === 'day', night = key === 'night';
  const u = sky.material.uniforms;
  dayLight(ctx);
  const light = isDay ? day : look;
  renderer.toneMapping = isDay ? day.toneMapping : look.toneMapping ?? THREE.AgXToneMapping;
  renderer.toneMappingExposure = light.exposure;
  sunDir.copy(isDay ? day.sunDir : sunDirection(look.sun));
  sun.color.set(light.sunColor);
  sun.intensity = light.sunIntensity;
  fill.color.set(light.fill[0]);
  fill.groundColor.set(light.fill[1]);
  fill.intensity = light.fill[2];
  sky.visible = !night && !(isDay && dome);
  if (dome) dome.visible = isDay;
  nightSky.visible = night;
  if (night) nightSky.material.uniforms.moonDir.value.copy(sunDir);
  else {
    for (const [name, k] of Object.entries(SKY)) if (u[name]) u[name].value = light.sky[k];
    u.sunPosition.value.copy(sunDir);
  }
  if (reflections) scene.environment = reflections;
  else {
    probe?.dispose();
    probe = isDay ? null : bakeEnvironment(renderer, night ? nightSky : sky, look.ground);
    scene.environment = isDay ? day.environment : probe.texture;
  }
  scene.environmentIntensity = light.env;
  scene.fog.color.set(light.fog);
  setNight(look.night);
  leafGlow.value.fromArray(night ? [.05, .06, .035] : isDay && dome ? [.6, .66, .2] : [.2, .22, .1]);
  pool.setAnchors(anchors, { street: look.lamps, room: look.rooms, porch: look.lamps });
  headlight.setNight(night);
  photo.setLook(look.post, isDay ? day.grade : undefined, { sun, sunDir, sky });
  dampGround(scene, key === 'rain' && !photo.wets);
}
