import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { groundRise, RISE_GLSL } from './terrain.js';
import { SEC_FOUNTAIN, fountainPoint } from './site.js';

// The high quality picture just after a shower. Everything here works on the finished
// picture and its depth, so no material of the campus changes and the other looks
// neither draw nor load any of it.

// Paving that turns dark and shiny on low and mid, where no picture effects run.
const PAVED = new Set(['roads', 'porch-drive', 'bench-road-concrete', 'roadside-walk-pavers', 'front-road', 'front-walk-floor', 'hostel-road', 'footpath', 'court-paving', 'grey-court-paving', 'middle-court-paving', 'court3-paving', 'noyyal-paving', 'hospital-drive', 'medical-forecourt', 'brick-hostel-forecourt', 'bunk-apron-patch']);
const dry = new Map();
export function dampGround(scene, damp) {
  if (!damp) {
    for (const [mat, { color, roughness }] of dry) {
      mat.color.copy(color);
      mat.roughness = roughness;
    }
    dry.clear();
    return;
  }
  scene.traverse(({ name, material: mat }) => {
    if (!PAVED.has(name) || !mat?.isMeshStandardMaterial || dry.has(mat)) return;
    dry.set(mat, { color: mat.color.clone(), roughness: mat.roughness });
    mat.color.multiplyScalar(0.62);
    mat.roughness = 0.5;
  });
}

// Where the middle of the picture meets the ground, no further than `reach` metres away.
const ray = new THREE.Vector3();
export function groundFocus(camera, reach, out) {
  camera.getWorldDirection(ray);
  const flat = Math.hypot(ray.x, ray.z) || 1, { x, y, z } = camera.position;
  const away = Math.min(reach, ray.y < -0.01 ? y / -ray.y * flat : reach);
  return out.set(x + ray.x / flat * away, 0, z + ray.z / flat * away);
}

// Half the width of the square around the viewer that knows what stands under a roof.
export const coverReach = (height) => Math.min(420, Math.max(80, height * 2.2));

const TO_TEXTURE = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

// Sets `mirror` to see the campus as the level plane at `height` reflects `camera`, and
// `matrix` to take a point on that plane to its place in the reflected picture. The mirror
// sees a little past every side of the picture, because ripples and slopes look there too.
const MARGIN = 1.12;
const eye = new THREE.Vector3(), aim = new THREE.Vector3(), plane = new THREE.Plane(), edge = new THREE.Vector4(), corner = new THREE.Vector4();
export function placeMirror(mirror, camera, lift, height, matrix) {
  eye.setFromMatrixPosition(camera.matrixWorld);
  eye.y += lift;
  camera.getWorldDirection(aim).add(eye);
  mirror.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
  mirror.up.y *= -1;
  mirror.position.set(eye.x, 2 * height - eye.y, eye.z);
  mirror.lookAt(aim.x, 2 * height - aim.y, aim.z);
  mirror.updateMatrixWorld();
  mirror.projectionMatrix.copy(camera.projectionMatrix);
  mirror.projectionMatrix.elements[0] /= MARGIN;
  mirror.projectionMatrix.elements[5] /= MARGIN;
  matrix.copy(TO_TEXTURE).multiply(mirror.projectionMatrix).multiply(mirror.matrixWorldInverse);
  // Whatever lies below the water must not show in it, so the plane becomes the near
  // limit of the view (Lengyel, Oblique View Frustum Depth Projection and Clipping).
  plane.set(aim.set(0, 1, 0), -height).applyMatrix4(mirror.matrixWorldInverse);
  edge.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
  const e = mirror.projectionMatrix.elements;
  corner.set((Math.sign(edge.x) + e[8]) / e[0], (Math.sign(edge.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
  edge.multiplyScalar(2 / edge.dot(corner));
  e[2] = edge.x;
  e[6] = edge.y;
  e[10] = edge.z + 1;
  e[14] = edge.w;
  mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert();
}

const VERTEX = `
  varying vec2 coord;
  void main() {
    coord = uv;
    gl_Position = vec4(position.xy, 0., 1.);
  }
`;

// Shared by both passes: places in the campus, sunlight from the shadow map, and mist.
const PLACES = `
  varying vec2 coord;
  uniform sampler2D depth;
  uniform highp sampler2DShadow shadowMap;
  uniform mat4 projection, view, shadowMatrix;
  uniform vec2 resolution;
  uniform vec3 sunDir;

  vec3 viewPosition(vec2 uv) {
    float z = texture2D(depth, uv).r * 2. - 1.;
    float d = projection[3][2] / (z + projection[2][2]);
    return vec3((uv * 2. - 1.) * d / vec2(projection[0][0], projection[1][1]), -d);
  }

  // Places outside the shadow map count as sunlit.
  float sunlight(vec3 p) {
    vec4 c = shadowMatrix * vec4(p, 1.);
    vec3 s = c.xyz / c.w;
    if (any(lessThan(s, vec3(0.))) || any(greaterThan(s, vec3(1.)))) return 1.;
    return texture(shadowMap, vec3(s.xy, s.z - .0006));
  }
`;

// Light beams at half size: each pixel walks through the mist and asks the shadow map
// which steps the sun reaches. The start differs within a 4 by 4 tile, and the wet pass
// averages one full tile.
const BEAMS = `
  ${PLACES}
  uniform float mist, ground;
  void main() {
    vec3 p = viewPosition(coord);
    float far = min(-p.z, 60000.);
    vec3 eye = view[3].xyz, ray = (view * vec4(p, 1.)).xyz - eye;
    float reach = length(ray);
    ray /= reach;
    // Mist lies below TOP, so a view from above starts where it enters the layer.
    const float TOP = 34.;
    float from = 0., to = min(reach, 420.);
    float rise = eye.y - ground;
    if (rise > TOP) {
      from = ray.y < -.001 ? (TOP - rise) / ray.y : 1e9;
      to = min(reach, from + 420.);
    } else if (ray.y > .001) to = min(to, (TOP - rise) / ray.y);
    if (from >= to) {
      gl_FragColor = vec4(0., 1., far, 1.);
      return;
    }
    ivec2 cell = ivec2(gl_FragCoord.xy) & 3;
    int order = ((cell.x ^ cell.y) & 1) * 8 + (cell.y & 1) * 4 + (((cell.x ^ cell.y) >> 1) & 1) * 2 + ((cell.y >> 1) & 1);
    float start = (float(order) + .5) / 16., scattered = 0., through = 1., last = from;
    const int STEPS = 18;
    for (int i = 0; i < STEPS; i++) {
      // Short steps near the eye, where beams between trees are narrow.
      float t = (float(i) + start) / float(STEPS), at = from + (to - from) * t * (.35 + .65 * t);
      vec3 q = eye + ray * at;
      float thick = mist * exp(-max(q.y - ground, 0.) / 9.) * (at - last);
      float lost = exp(-thick);
      scattered += through * (1. - lost) * sunlight(q);
      through *= lost;
      last = at;
    }
    gl_FragColor = vec4(scattered, through, far, 1.);
  }
`;

const WET = `
  ${PLACES}
  ${RISE_GLSL}
  uniform sampler2D image, beams, mirror, cover;
  uniform mat4 mirrorMatrix;
  uniform vec3 coverArea;
  uniform vec3 sunColor, skyColor, fountain, fogColor;
  uniform vec2 pool, fogRange;
  uniform samplerCube horizon;
  uniform float level, time;

  float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * .1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y);
  }
  float clouds(vec2 p) {
    return noise(p) * .55 + noise(p * 2.13 + 7.1) * .28 + noise(p * 4.7 + 3.3) * .17;
  }

  // How open to the sky a place is: 0 below a roof at least \`gap\` metres up.
  float open(vec3 p, float gap) {
    vec2 at = (p.xz - coverArea.xy) / (2. * coverArea.z);
    if (max(abs(at.x), abs(at.y)) > .49) return 1.;
    vec2 uv = vec2(at.x + .5, .5 - at.y), texel = 1.2 / vec2(textureSize(cover, 0));
    float dry = 0.;
    for (int i = 0; i < 4; i++) {
      vec2 o = (vec2(i & 1, i >> 1) - .5) * 2. * texel;
      dry += step(p.y + gap, 90. - 130. * texture2D(cover, uv + o).r);
    }
    return 1. - dry * .25;
  }

  // Bright lines where ripples gather the light, as a sum of drifting bent waves.
  float caustic(vec2 p, float t) {
    float bright = 0.;
    for (int i = 0; i < 3; i++) {
      float k = float(i);
      p += .42 * vec2(sin(p.y * 1.35 + t * 1.1 + k * 2.1), cos(p.x * 1.55 - t * .9 + k * 1.3));
      float line = 1. - abs(sin(p.x * .95 + cos(p.y * 1.2 + t * .5 + k)));
      bright += line * line * line * line;
      p = mat2(.8, .6, -.6, .8) * p * 1.25;
    }
    return bright * bright;
  }

  // Sunlit mist and how much of the view comes through it.
  vec2 mistAt(float z) {
    vec2 texel = 1. / vec2(textureSize(beams, 0)), corner = floor(coord / texel - .5) - 1.;
    vec2 sum = vec2(0.);
    float total = 0.;
    for (int i = 0; i < 16; i++) {
      vec3 s = texture2D(beams, (corner + vec2(i & 3, i >> 2) + .5) * texel).rgb;
      float w = max(0., 1. - abs(s.b - z) / (.05 * z + .1)) + .0001;
      sum += s.rg * w;
      total += w;
    }
    return sum / total;
  }

  void main() {
    vec3 p = viewPosition(coord), light = texture2D(image, coord).rgb;
    float far = min(-p.z, 60000.);
    vec3 eye = view[3].xyz, place = (view * vec4(p, 1.)).xyz, ray = normalize(place - eye);
    float toSun = max(dot(ray, sunDir), 0.);

    // The campus comes with one colour of haze, and the sky has another in every direction.
    // Take the haze off the ground, and put it back in the colour of the sky above it.
    float hazy = texture2D(depth, coord).r < 1. ? smoothstep(fogRange.x, fogRange.y, far) : 0.;
    light = max(light - fogColor * hazy, 0.) / max(1. - hazy, .02);

    if (far < 700.) {
      // The nearer neighbour on each side gives a clean slope at silhouettes.
      vec2 px = 1. / resolution;
      vec3 l = viewPosition(coord - vec2(px.x, 0.)), r = viewPosition(coord + vec2(px.x, 0.));
      vec3 d = viewPosition(coord - vec2(0., px.y)), u = viewPosition(coord + vec2(0., px.y));
      vec3 dx = abs(l.z - p.z) < abs(r.z - p.z) ? p - l : r - p, dy = abs(d.z - p.z) < abs(u.z - p.z) ? p - d : u - p;
      vec3 normal = normalize(mat3(view) * cross(dx, dy));
      float base = groundRise(place.xz), h = place.y - base, sun = sunlight(place + normal * .06);
      float bright = dot(light, vec3(.2126, .7152, .0722));
      float green = smoothstep(.04, .22, (light.g - max(light.r, light.b)) / (light.g + .002));
      // Plants in warm or dim light turn olive, but never as pale as paving.
      float plant = max(green, smoothstep(.05, .16, (light.g - .5 * (light.r + light.b)) / (light.g + .002)));

      vec2 aside = place.xz - fountain.xz;
      float around = length(aside), water = step(pool.x, around) * step(around, pool.y) * step(abs(h - fountain.y), .07);

      float floorHere = smoothstep(.9, .975, normal.y) * step(-.4, h) * (1. - smoothstep(.3, .6, h));
      if (water > 0.) {
        // Sunlight gathered on the pool floor, seen through the bent view ray.
        vec3 down = refract(ray, vec3(0., 1., 0.), .752);
        vec2 bed = place.xz + down.xz / max(-down.y, .2) * .32;
        light += light * sunColor * caustic(bed * 5.2, time) * (.12 + .88 * sun) * .6;
        vec2 wave = vec2(noise(place.xz * 7. + time * 1.4), noise(place.zx * 7. - time * 1.2)) - .5;
        vec4 m = mirrorMatrix * vec4(place.x, level, place.z, 1.);
        vec3 seen = min(textureLod(mirror, m.xy / m.w + wave * .05, 1.5).rgb, vec3(6.));
        light = mix(light, seen, .02 + .98 * pow(1. - max(-ray.y, 0.), 5.));
      } else if (floorHere > 0.) {
        float wet = floorHere * open(place, 2.2);
        // Rain collects in shallow dips. Lawn drinks it and only darkens.
        float dip = clouds(place.xz * .23) + .1 * (noise(place.xz * 1.7) - .5);
        float puddle = smoothstep(.55, .6, dip) * (1. - plant) * wet;
        float film = wet * (1. - plant) * (.45 + .55 * smoothstep(.3, .56, dip));
        light *= mix(vec3(1.), mix(vec3(.5, .48, .46), vec3(.62, .68, .55), plant), wet * (.75 + .25 * smoothstep(.42, .55, dip)));

        float near = 1. - smoothstep(25., 130., far);
        vec2 wave = (vec2(noise(place.xz * 5. + time * .7), noise(place.zx * 5. - time * .6)) - .5) * near;
        vec2 grain = (vec2(noise(place.xz * 38.), noise(place.zx * 41.)) - .5) * near;
        vec4 m = mirrorMatrix * vec4(place.x, level, place.z, 1.);
        vec2 at = m.xy / m.w + mix(grain * vec2(.012, .05), wave * vec2(.004, .012), puddle);
        // Wet asphalt smears its reflection towards the viewer and still water does not.
        vec3 seen = vec3(0.);
        float blur = mix(3.6, .4, puddle), smear = mix(.045, .0015, puddle);
        for (int i = -2; i <= 2; i++) seen += min(textureLod(mirror, at + vec2(0., float(i) * smear), blur).rgb, vec3(7.));
        // The mirror lies at one height. Ground above or below it shows plain sky.
        float same = 1. - smoothstep(.25, .6, abs(base - level));
        same *= step(0., m.w);
        seen = mix(skyColor, seen * .2, same);
        float facing = max(-ray.y, 0.), shine = .02 + .98 * pow(1. - facing, 5.);
        light = mix(light, seen, clamp(max(puddle, film * .42) * shine, 0., 1.));
      } else {
        float ledge = step(abs(around - pool.x), .12) * step(fountain.y, h) * step(h, .6);
        // The same ripples throw moving light on the tiled wall beside them.
        if (ledge > 0.) light += light * sunColor * caustic(vec2(atan(aside.y, aside.x) * 9., h * 9.), time) * .35;
        // Leaves between the viewer and the sun let light through. The shadow map tells
        // how much foliage the light crossed: it asks again a little nearer to the sun.
        if (green > 0. && h > .3) {
          float thin = (sunlight(place + sunDir * .25) + sunlight(place + sunDir * .7) + sunlight(place + sunDir * 1.5) + sunlight(place + sunDir * 3.)) * .25;
          float phase = .12 + 1.5 * pow(toSun, 3.);
          light += green * thin * phase * sunColor * vec3(.30, .40, .045) * (.25 + .75 * smoothstep(0., .12, bright)) * .55;
        }
        // A thin film of water reflects the sky where a surface turns away.
        float bend = abs(l.z + r.z - 2. * p.z) + abs(d.z + u.z - 2. * p.z);
        float smoothHere = 1. - smoothstep(.004, .012, bend / far);
        float rim = pow(1. - clamp(dot(normal, -ray), 0., 1.), 4.) * smoothHere * (1. - plant) * (1. - smoothstep(40., 110., far));
        if (rim > .01) light += rim * open(place + normal * .3, 1.) * (skyColor * .3 + sunColor * .35 * pow(toSun, 4.));
      }
    }

    light = mix(light, min(textureCube(horizon, vec3(ray.x, .005, ray.z)).rgb, vec3(4.)), hazy);
    vec2 air = mistAt(far);
    // Mist sends most light onward, so beams glow towards the sun.
    float g = .72, phase = (1. - g * g) / pow(1. + g * g - 2. * g * dot(ray, sunDir), 1.5);
    light = light * air.y + sunColor * air.x * (.12 + .1 * min(phase, 9.)) + skyColor * (1. - air.y) * .42;
    gl_FragColor = vec4(min(light, vec3(40.)), 1.);
  }
`;

// Marks meshes that keep the rain off. Lights and the camera of the tour ignore it.
const ROOFS = 5, ANY = new THREE.Layers();
const holdsRain = (o) => o.isMesh && !o.isSky && !o.isSkinnedMesh && o.visible && o.layers.test(ANY) && ![].concat(o.material).some((m) => m.alphaTest > 0 || m.transparent || m.isShaderMaterial);

// Bushes, parked bikes and flat ground cost a third of the triangles of a reflection and
// hardly show in it. People stay, because they walk through the puddles. Copies count at
// the height where each one is placed, so window frames of upper floors stay too.
const LOW = { copies: 1.6, single: 0.3 };
const placed = new THREE.Matrix4(), middle = new THREE.Vector3(), halfSize = new THREE.Vector3();
export function tooLow(o) {
  if (!o.isMesh || o.isSky || o.isSkinnedMesh || o.name === 'student-crowd' || !o.layers.test(ANY)) return false;
  if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
  o.geometry.boundingBox.getCenter(middle);
  o.geometry.boundingBox.getSize(halfSize).multiplyScalar(0.5);
  const top = ({ elements: e }) => e[13] + e[1] * middle.x + e[5] * middle.y + e[9] * middle.z + Math.abs(e[1]) * halfSize.x + Math.abs(e[5]) * halfSize.y + Math.abs(e[9]) * halfSize.z;
  if (!o.isInstancedMesh) return top(o.matrixWorld) < LOW.single;
  for (let i = 0; i < o.count; i++) {
    o.getMatrixAt(i, placed);
    if (top(placed.premultiply(o.matrixWorld)) >= LOW.copies) return false;
  }
  return true;
}

export function createRain(renderer, scene, camera) {
  const half = { type: THREE.HalfFloatType };
  const mirrorTarget = new THREE.WebGLRenderTarget(1, 1, { ...half, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const beamTarget = new THREE.WebGLRenderTarget(1, 1, { ...half, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const wetTarget = new THREE.WebGLRenderTarget(1, 1, { ...half, depthBuffer: false });
  const coverTarget = new THREE.WebGLRenderTarget(1, 1, { depthTexture: new THREE.DepthTexture(1, 1), minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const mirror = new THREE.PerspectiveCamera(), above = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 130);
  above.up.set(0, 0, -1);
  above.layers.set(ROOFS);
  const solid = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, fog: false });
  const skyAround = new THREE.CubeCamera(1, 10000, new THREE.WebGLCubeRenderTarget(32, half));
  const centre = fountainPoint(0, 0), { ledge, pool } = SEC_FOUNTAIN;
  const places = {
    depth: { value: null },
    shadowMap: { value: null },
    projection: { value: camera.projectionMatrix },
    view: { value: new THREE.Matrix4() },
    shadowMatrix: { value: new THREE.Matrix4() },
    resolution: { value: new THREE.Vector2(1, 1) },
    sunDir: { value: new THREE.Vector3(0, 1, 0) },
  };
  const air = { ...places, mist: { value: 0 }, ground: { value: 0 } };
  const ground = {
    ...places,
    image: { value: null },
    beams: { value: beamTarget.texture },
    mirror: { value: mirrorTarget.texture },
    cover: { value: coverTarget.depthTexture },
    mirrorMatrix: { value: new THREE.Matrix4() },
    coverArea: { value: new THREE.Vector3(1e9, 0, 1) },
    sunColor: { value: new THREE.Vector3() },
    skyColor: { value: new THREE.Vector3() },
    horizon: { value: skyAround.renderTarget.texture },
    fogColor: { value: new THREE.Color() },
    fogRange: { value: new THREE.Vector2() },
    fountain: { value: new THREE.Vector3(centre.x, pool.y - 0.1, centre.z) },
    pool: { value: new THREE.Vector2(ledge.r, pool.r - pool.kerb) },
    level: { value: 0 },
    time: { value: 0 },
  };
  const pass = (uniforms, fragmentShader) => new FullScreenQuad(new THREE.ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader, depthTest: false, depthWrite: false }));
  const beams = pass(air, BEAMS), wet = pass(ground, WET);
  const focus = new THREE.Vector3(), seenFrom = new THREE.Matrix4();
  let sun = null, turn = 0, sinceCover = 0, stale = false, low = [];

  // Heights of roofs around the viewer, drawn from above. It stays until the viewer has
  // moved on, or the campus around has changed.
  function drawCover(changed) {
    const reach = coverReach(camera.position.y), area = ground.coverArea.value;
    groundFocus(camera, reach * 0.6, focus);
    const moved = Math.hypot(focus.x - area.x, focus.z - area.y) > area.z * 0.25 || reach > area.z * 1.3 || reach < area.z * 0.6;
    stale ||= changed;
    if (!moved && !(stale && ++sinceCover > 60)) return;
    sinceCover = 0;
    stale = false;
    coverTarget.setSize(1024, 1024);
    above.left = above.bottom = -reach;
    above.right = above.top = reach;
    above.position.set(focus.x, 90, focus.z);
    above.lookAt(focus.x, 0, focus.z);
    above.updateProjectionMatrix();
    area.set(focus.x, focus.z, reach);
    const roofs = [];
    low = [];
    const { shadowMap } = renderer, due = shadowMap.needsUpdate;
    scene.traverseVisible((o) => {
      if (tooLow(o)) low.push(o);
      if (!holdsRain(o)) return;
      o.layers.enable(ROOFS);
      roofs.push(o);
    });
    shadowMap.needsUpdate = false;
    scene.overrideMaterial = solid;
    renderer.setRenderTarget(coverTarget);
    renderer.render(scene, above);
    scene.overrideMaterial = null;
    shadowMap.needsUpdate = due;
    for (const o of roofs) o.layers.disable(ROOFS);
  }

  return {
    materials: [beams.material, wet.material],
    setLight(light, { mist, sky }) {
      sun = light.sun;
      places.sunDir.value.copy(light.sunDir);
      air.mist.value = mist;
      ground.sunColor.value.setFromColor(sun.color);
      ground.skyColor.value.setFromColor(new THREE.Color(sky));
      skyAround.update(renderer, light.sky);
      turn = 0;
    },
    // Before the campus itself is drawn: the roofs, and the reflection every other frame, or
    // every fourth while the viewer stands still. It keeps its own matrix, so an older one
    // still sits in the right place.
    prepare(size) {
      drawCover(renderer.shadowMap.needsUpdate);
      const { x, z } = camera.position;
      groundFocus(camera, 25, focus);
      camera.updateMatrixWorld();
      if (turn++ % (seenFrom.equals(camera.matrixWorld) ? 4 : 2)) return;
      seenFrom.copy(camera.matrixWorld);
      ground.level.value = groundRise(focus.x, focus.z) + 0.03;
      placeMirror(mirror, camera, groundRise(x, z), ground.level.value, ground.mirrorMatrix.value);
      mirrorTarget.setSize(Math.ceil(size.x / 2), Math.ceil(size.y / 2));
      renderer.setRenderTarget(mirrorTarget);
      // What a walker cannot see from here is out of the picture already, and stays so.
      const left = low.filter((o) => o.layers.isEnabled(0));
      for (const o of left) o.layers.disable(0);
      renderer.render(scene, mirror);
      for (const o of left) o.layers.enable(0);
    },
    // Takes the lit campus and gives it back wet, with mist and light beams.
    render(lit, size, time) {
      const { map, matrix } = sun.shadow;
      places.depth.value = lit.depth;
      places.shadowMap.value = map?.depthTexture ?? null;
      places.shadowMatrix.value.copy(matrix);
      places.resolution.value.copy(size);
      places.view.value.copy(camera.matrixWorld).elements[13] += groundRise(camera.position.x, camera.position.z);
      air.ground.value = groundRise(focus.x, focus.z);
      ground.image.value = lit.image;
      ground.time.value = time;
      ground.fogColor.value.copy(scene.fog.color);
      ground.fogRange.value.set(scene.fog.near, scene.fog.far);
      beamTarget.setSize(Math.ceil(size.x / 2), Math.ceil(size.y / 2));
      renderer.setRenderTarget(beamTarget);
      beams.render(renderer);
      wetTarget.setSize(size.x, size.y);
      renderer.setRenderTarget(wetTarget);
      wet.render(renderer);
      return wetTarget;
    },
  };
}
