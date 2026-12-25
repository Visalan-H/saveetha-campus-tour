import * as THREE from 'three';
import { makeCanvas, cutout, ROAD_PAINT } from './textures.js';
import { groundPhotos } from './landscape.js';
import { HAZE } from './daylight.js';

// Where the sun stands in the sky photograph, as a share of its width.
const PHOTO_SUN = 0.595;
const SUN_AZIMUTH = 151;

// The pack sits beside the page. A script tag also works from a saved copy.
export function loadSurfacePhotos(tier) {
  return new Promise((done) => {
    const tag = document.createElement('script');
    tag.src = tier === 'low' ? 'surface-photos-lite.js' : 'surface-photos.js';
    tag.onload = () => done(globalThis.SURFACE_PHOTOS);
    tag.onerror = () => done(null);
    document.head.append(tag);
  }).then(async (pack) => {
    if (!pack) return null;
    delete globalThis.SURFACE_PHOTOS;
    const images = await Promise.all(Object.entries(pack).map(async ([name, data]) => {
      const image = new Image();
      await new Promise((done, fail) => {
        image.onload = done;
        image.onerror = fail;
        image.src = 'data:image/webp;base64,' + data;
      });
      return [name, image];
    }));
    return Object.fromEntries(images);
  });
}

function paint(image, w = image.width, h = image.height) {
  const canvas = makeCanvas(w, h);
  canvas.getContext('2d').drawImage(image, 0, 0, w, h);
  return canvas;
}

// `image` with its average colour moved to that of `like`.
function matchTone(image, like) {
  const read = (canvas) => canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
  const mean = ({ data }) => [0, 1, 2].map((k) => {
    let sum = 0;
    for (let i = k; i < data.length; i += 4) sum += data[i];
    return sum / (data.length / 4);
  });
  const canvas = paint(image), pixels = read(canvas), { data } = pixels, from = mean(pixels), to = mean(read(like));
  for (let i = 0; i < data.length; i += 4) for (let k = 0; k < 3; k++) data[i + k] += to[k] - from[k];
  canvas.getContext('2d').putImageData(pixels, 0, 0);
  return canvas;
}

// Every material keeps its texture object, so one swap reaches all of them.
// The photograph gets its own source. A clone may still hold the old one at its
// old size, and the driver rejects a larger image there.
export function swap(texture, image, mipmaps = []) {
  texture.dispose();
  texture.source = new THREE.TextureSource(image);
  texture.mipmaps = mipmaps;
  texture.needsUpdate = true;
}

function swapCutout(texture, image, cutoff) {
  const made = cutout(paint(image), cutoff);
  swap(texture, made.image, made.mipmaps);
}

function tile(image, colour = false) {
  const t = new THREE.Texture(image);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (colour) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

export function applySurfacePhotos(photos, tex, scene) {
  swapCutout(tex.leaves, photos.leaves, 0.4);
  swapCutout(tex.creeper, photos.leaves, 0.4);
  swapCutout(tex.flowers, photos.flowers, 0.4);
  swapCutout(tex.frond, photos.frond, 0.31);
  swap(tex.palmBark, photos.palmBark);
  swap(tex.treeBark, photos.treeBark);
  swap(tex.grass, photos.grass);

  // Keep the generated rain streaks and add photographed grain over them.
  for (const { map } of [tex.concrete, tex.paint, tex.weathered]) {
    const canvas = paint(map.image);
    const ctx = canvas.getContext('2d');
    ctx.globalCompositeOperation = 'multiply';
    ctx.drawImage(photos.plaster, 0, 0, canvas.width, canvas.height);
    swap(map, canvas);
  }

  // The drives keep their tone and take the grain of the photograph.
  for (const map of [tex.avenue, tex.drive]) swap(map, matchTone(photos.asphalt, map.image));

  // One road tile is 7 m by 16 m and the asphalt photograph covers 4 m.
  const road = makeCanvas(photos.asphalt.width, photos.asphalt.width * 2);
  const ctx = road.getContext('2d'), w = road.width / 2, h = road.height / 4;
  for (let y = 0; y < 4; y++) for (let x = 0; x < 2; x++) ctx.drawImage(photos.asphalt, x * w, y * h, w, h);
  // Lane paint from the generated tile, worn through where the stones stand proud.
  for (const [colour, x0, y0, wide, long] of ROAD_PAINT) {
    ctx.globalAlpha = 0.72;
    ctx.fillStyle = colour;
    ctx.fillRect(x0 * road.width, y0 * road.height, wide * road.width, long * road.height);
  }
  ctx.globalAlpha = 1;
  swap(tex.road, road);
  // Junctions are 10 m squares without lane paint.
  swap(tex.junction, paint(photos.asphalt));
  tex.junction.repeat.set(2.5, 2.5);

  // Cast concrete and cement take their fine grain from the plaster photograph.
  scene.traverse(({ material }) => {
    if (!material?.userData?.plasterGrain || material.defines?.PHOTO_GRAIN) return;
    const { repeat } = material.bumpMap;
    material.bumpMap = tile(photos.plaster);
    material.bumpMap.repeat.copy(repeat);
    material.defines = { ...material.defines, PHOTO_GRAIN: 1 };
    material.needsUpdate = true;
  });

  // Bush cores and the entrance glass take detail only when photographs exist.
  const cores = new Set();
  scene.traverse((o) => { if (o.material?.name === 'bush-core') cores.add(o.material); });
  for (const core of cores) {
    core.map = tile(photos.hedge, true);
    core.map.repeat.set(4, 2);
    core.color.set('#c4ccb4');
    core.needsUpdate = true;
  }

  const ground = scene.getObjectByName('ground').material;
  groundPhotos.soil.value = tile(photos.soil, true);
  ground.defines = { ...ground.defines, PHOTO_GROUND: 1 };
  ground.color.set('#ffffff');
  ground.normalMap = tile(photos.grassRelief);
  ground.normalScale.set(0.7, 0.7);
  ground.needsUpdate = true;
}

// The photograph covers the sky above the horizon. Stored values are
// (radiance / 4) ^ (1 / 2.2), so bright cloud edges keep their range.
// A saved campus gives its own texture, which is complete already.
export function photoSky(image) {
  const map = image.isTexture ? image : new THREE.Texture(image);
  if (!image.isTexture) {
    map.wrapS = THREE.RepeatWrapping;
    map.generateMipmaps = false;
    map.minFilter = THREE.LinearFilter;
    map.needsUpdate = true;
  }
  const dome = new THREE.Mesh(new THREE.SphereGeometry(3000, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { map: { value: map }, turn: { value: PHOTO_SUN - SUN_AZIMUTH / 360 } },
    vertexShader: `
      varying vec3 ray;
      void main() {
        ray = position;
        // Stay on the far plane, so the short-range light probe sees the sky too.
        gl_Position = (projectionMatrix * modelViewMatrix * vec4(position, 1.)).xyww;
      }
    `,
    fragmentShader: `
      varying vec3 ray;
      uniform sampler2D map;
      uniform float turn;
      void main() {
        vec3 d = normalize(ray);
        float u = atan(d.x, -d.z) / 6.2831853 + turn;
        vec3 c = pow(texture2D(map, vec2(u, clamp(asin(d.y) / 1.5707963, .004, .998))).rgb, vec3(2.2)) * 4.;
        // The photograph comes from dry highveld air. Coastal haze lifts the blue and whitens the horizon.
        c = mix(c * vec3(1.12, 1.62, 1.98), vec3(.55, .84, 1.12), .16);
        // At the horizon it equals the fog, so far ground runs into the sky without a line.
        c = mix(c, vec3(${HAZE.join(', ')}), .72 * exp(-max(d.y, 0.) * 7.) + .28 * exp(-max(d.y, 0.) * 45.));
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  }));
  dome.name = 'photo-sky';
  dome.isSky = true;
  // Drawn after the campus, so hidden sky costs nothing.
  dome.renderOrder = 1;
  dome.frustumCulled = false;
  return dome;
}
