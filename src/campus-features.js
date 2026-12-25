import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BLOCK, blockObb, blockToWorld, SEC_SIGN, signPoint, SEC_FOUNTAIN, fountainPoint, SPRINKLERS } from './site.js';
import { windTime } from './wind.js';
import { rng } from './rng.js';
import { MeshBuilder, ringSolid } from './geometry.js';
import { concreteMaterial, glowAtNight, mesh } from './materials.js';

// Approximate positions from the campus visual audit, in scene metres.
export const CLOCK = { x: 44, z: 239, r: 7 };

function labelTexture(draw, width = 1024, height = 256) {
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const c = canvas.getContext('2d');
  draw(c, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function waterTexture(draw, size, repeatX, repeatY) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  draw(canvas.getContext('2d'), size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  return texture;
}

// A strip that follows `path`, from half a width behind it to half a width in front.
// Each point carries its heading h; y0 and y1 give the bottom and top there.
function sweep(path, width, y0, y1) {
  const position = [], normal = [], uv = [], index = [];
  const quad = (corners, normals, uvs) => {
    const i = position.length / 3;
    corners.forEach((p, k) => { position.push(...p); normal.push(...normals[k]); uv.push(...uvs[k]); });
    const [p, q, , s] = corners.map((v) => new THREE.Vector3(...v));
    const flip = q.sub(p).cross(s.sub(p)).dot(new THREE.Vector3(...normals[0])) < 0;
    index.push(...(flip ? [i, i + 2, i + 1, i, i + 3, i + 2] : [i, i + 1, i + 2, i, i + 2, i + 3]));
  };
  let along = 0;
  const rows = path.map((p, i) => {
    if (i) along += Math.hypot(p.x - path[i - 1].x, p.z - path[i - 1].z);
    const n = [-Math.sin(p.h), 0, Math.cos(p.h)], lo = y0(p), hi = y1(p);
    const at = (side, y) => [p.x + n[0] * side * width / 2, y, p.z + n[2] * side * width / 2];
    return { n, lo, hi, at, along };
  });
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1], b = rows[i];
    for (const side of [1, -1]) {
      const na = a.n.map((v) => v * side), nb = b.n.map((v) => v * side);
      quad([a.at(side, a.lo), b.at(side, b.lo), b.at(side, b.hi), a.at(side, a.hi)], [na, nb, nb, na],
        [[a.along, a.lo], [b.along, b.lo], [b.along, b.hi], [a.along, a.hi]]);
    }
    const up = [0, 1, 0], down = [0, -1, 0];
    quad([a.at(-1, a.hi), b.at(-1, b.hi), b.at(1, b.hi), a.at(1, a.hi)], [up, up, up, up],
      [[a.along, 0], [b.along, 0], [b.along, width], [a.along, width]]);
    if (a.lo > 0) quad([a.at(-1, a.lo), b.at(-1, b.lo), b.at(1, b.lo), a.at(1, a.lo)], [down, down, down, down],
      [[a.along, 0], [b.along, 0], [b.along, width], [a.along, width]]);
  }
  for (const [row, sign] of [[rows[0], -1], [rows.at(-1), 1]]) {
    const n = [row.n[2] * sign, 0, -row.n[0] * sign];
    quad([row.at(-1, row.lo), row.at(1, row.lo), row.at(1, row.hi), row.at(-1, row.hi)], [n, n, n, n],
      [[0, row.lo], [width, row.lo], [width, row.hi], [0, row.hi]]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}

const FOUNTAIN_JETS = 12;
const JET_RING = 1.02;
const ringPath = (r) => Array.from({ length: 49 }, (_, i) => {
  const a = i / 48 * Math.PI * 2;
  return { x: Math.cos(a) * r, z: Math.sin(a) * r, h: a + Math.PI / 2 };
});

// The four walls, each from its high end by the drum to its low end on the lawn.
const FOUNTAIN_WALLS = SEC_FOUNTAIN.wall.turns.map((h) => Array.from({ length: 13 }, (_, i) => {
  const { from, to, high, low } = SEC_FOUNTAIN.wall, t = i / 12, d = from + (to - from) * t;
  return { x: Math.cos(h) * d, z: Math.sin(h) * d, h, y: low + (high - low) * (1 - t) ** 1.6 };
}));

// Honed stone in six slabs for every four metres. UVs are in metres, and `course` is the
// height of one row of slabs.
function slabTexture(seed, [red, green, blue], course = 2) {
  const W = 1024, H = 512, metres = 4, r = rng(seed);
  const texture = labelTexture((c) => {
    for (let k = 0; k < 6; k++) {
      const tone = .92 + r() * .16;
      c.fillStyle = `rgb(${red * tone},${green * tone},${blue * tone})`;
      c.fillRect(k * W / 6, 0, W / 6 + 1, H);
    }
    for (let i = 0; i < 5200; i++) {
      const light = r() > .5;
      c.fillStyle = light ? `rgba(196,206,204,${.03 + r() * .1})` : `rgba(24,32,34,${.04 + r() * .12})`;
      c.beginPath();
      c.ellipse(r() * W, r() * H, 1 + r() * 9, .6 + r() * 2.4, r() * .5, 0, 7);
      c.fill();
    }
    // Damp and lime marks run down from the coping.
    for (let i = 0; i < 60; i++) {
      const x = r() * W, y = r() * H * .5, h = 40 + r() * 190, g = c.createLinearGradient(0, y, 0, y + h);
      g.addColorStop(0, `rgba(210,216,210,${.04 + r() * .1})`);
      g.addColorStop(1, 'rgba(210,216,210,0)');
      c.fillStyle = g;
      c.fillRect(x, y, 2 + r() * 9, h);
    }
    c.fillStyle = 'rgba(18,24,26,.6)';
    for (let k = 0; k < 6; k++) c.fillRect(k * W / 6, 0, 2.5, H);
    for (let y = course; y < 2; y += course) c.fillRect(0, H * (1 - y / 2), W, 2.5);
  }, W, H);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1 / metres, 1 / 2);
  return texture;
}

// Teal glass mosaic round the ledge.
function mosaicTexture() {
  const r = rng(94), cells = 32, size = 512, step = size / cells;
  const texture = labelTexture((c) => {
    c.fillStyle = '#23484a';
    c.fillRect(0, 0, size, size);
    for (let i = 0; i < cells; i++) for (let j = 0; j < cells; j++) {
      const l = .72 + r() * .5;
      c.fillStyle = `rgb(${26 * l},${112 * l},${112 * l})`;
      c.fillRect(i * step + 1, j * step + 1, step - 2, step - 2);
    }
  }, size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

export function fountainColliders() {
  const { pool, wall } = SEC_FOUNTAIN, centre = fountainPoint(0, 0), obbs = [];
  for (const path of FOUNTAIN_WALLS) for (let i = 3; i < path.length - 1; i += 3) {
    const a = path[i], b = path[i + 3], p = fountainPoint(a.x, a.z), q = fountainPoint(b.x, b.z), length = Math.hypot(q.x - p.x, q.z - p.z);
    obbs.push({ x: (p.x + q.x) / 2, z: (p.z + q.z) / 2, hu: length / 2, hv: wall.thick / 2,
      ux: (q.x - p.x) / length, uz: (q.z - p.z) / length, maxY: a.y });
  }
  return {
    obbs,
    // People can sit on the pool kerb. Everything inside it stays blocked.
    arcs: [{ ...centre, rIn: pool.r - pool.kerb, rOut: pool.r, mid: 0, half: Math.PI, maxY: pool.y, surface: true, seat: true }],
    circles: [{ ...centre, r: pool.r - pool.kerb - .1, noHeadHit: true }],
  };
}

const G = 9.81;

// Drops slow down near the top, so the plume thickens there as it does in
// nYcwBdBZhzE at 0:03 to 0:12. Heights are estimates from that clip.
function fountainDrops(surface) {
  const { drum, ledge, pool } = SEC_FOUNTAIN, r = rng(92), start = [], velocity = [], look = [];
  const drop = (x, y, z, height, spread, size, alpha) => {
    const up = Math.sqrt(2 * G * height), a = r() * Math.PI * 2, out = spread * Math.sqrt(r());
    start.push(x, y, z, (up + Math.sqrt(up * up + 2 * G * Math.max(0, y - surface))) / G);
    velocity.push(Math.cos(a) * out, up, Math.sin(a) * out);
    look.push(r(), size, alpha);
  };
  const jet = (x, z, y, height, count) => {
    for (let i = 0; i < count; i++) {
      const loose = r();
      drop(x, y, z, height * (1 - .3 * loose * loose), .04 + .3 * loose, .004 + r() * r() * .01, .35 + r() * .5);
    }
    // Fine mist hangs where the stream breaks up.
    for (let i = 0; i < count / 9; i++) drop(x, y, z, height * (.8 + r() * .18), .2, .08 + r() * .14, .03 + r() * .05);
  };
  for (let i = 0; i < FOUNTAIN_JETS; i++) {
    const a = i / FOUNTAIN_JETS * Math.PI * 2;
    jet(Math.cos(a) * JET_RING, Math.sin(a) * JET_RING, ledge.y + .16, 2.75 + .22 * Math.sin(i * 2.4), 520);
  }
  jet(0, 0, drum.y, 3.2, 900);
  // Splashes where the water lands in the pool.
  for (let i = 0; i < 420; i++) {
    const a = r() * Math.PI * 2, d = ledge.r + .04 + r() * r() * (pool.r - pool.kerb - ledge.r - .1);
    drop(Math.cos(a) * d, surface, Math.sin(a) * d, .03 + r() * .16, .3, .004 + r() * .008, .4 + r() * .5);
  }
  const drops = waterDrops(start, velocity, look);
  drops.name = 'fountain-jets';
  drops.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 2.4, 0), 3.4);
  return drops;
}

// Every drop is a quad on a ballistic path, stretched along its travel like a video frame
// blurs it. start holds the source and the flight time, look the phase, size and opacity.
// swing turns a source from side to side by that many radians.
function waterDrops(start, velocity, look, swing = 0) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('dropStart', new THREE.InstancedBufferAttribute(new Float32Array(start), 4));
  g.setAttribute('dropVelocity', new THREE.InstancedBufferAttribute(new Float32Array(velocity), 3));
  g.setAttribute('dropLook', new THREE.InstancedBufferAttribute(new Float32Array(look), 3));
  const material = new THREE.MeshLambertMaterial({ color: '#e9f1ec', transparent: true, depthWrite: false });
  material.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = windTime;
    sh.uniforms.uSwing = { value: swing };
    sh.vertexShader = `uniform float uTime, uSwing;
attribute vec4 dropStart;
attribute vec3 dropVelocity, dropLook;
varying vec3 vDrop;
` + sh.vertexShader.replace('#include <project_vertex>', `float age = fract(uTime / dropStart.w + dropLook.x) * dropStart.w;
// The way the source faced when this drop left it.
float turn = uSwing * sin((uTime - age) * .35 + dropStart.x);
vec3 launch = dropVelocity;
launch.xz = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * launch.xz;
vec3 speed = launch - vec3(0., ${G} * age, 0.);
transformed = dropStart.xyz + launch * age - vec3(0., ${G / 2} * age * age, 0.);
vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.);
vec2 travel = (modelViewMatrix * vec4(speed, 0.)).xy;
vec2 along = length(travel) > .001 ? normalize(travel) : vec2(0., 1.);
// Drops thinner than a pixel stay a pixel wide and fade instead.
float width = max(dropLook.y, -mvPosition.z * .0009);
vDrop = vec3(position.xy, dropLook.z * dropLook.y / width);
mvPosition.xy += vec2(along.y, -along.x) * position.x * width + along * position.y * (width + length(travel) * .011);
gl_Position = projectionMatrix * mvPosition;`);
    sh.fragmentShader = 'varying vec3 vDrop;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
diffuseColor.a *= vDrop.z * smoothstep(1., .15, length(vDrop.xy));`);
  };
  return new THREE.Mesh(g, material);
}

const DROPS_PER_SPRINKLER = { low: 160, mid: 360, high: 560 };

// Each head throws one thin arc about 2 m high and 6 m long that breaks into drops.
function buildSprinklers(tier) {
  const r = rng(134), group = new THREE.Group(), start = [], velocity = [], look = [], parts = [], top = .16;
  group.name = 'lawn-sprinklers';
  const part = (geometry, x, y, z, colour) => {
    const c = new THREE.Color(colour), count = geometry.attributes.position.count;
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => [c.r, c.g, c.b]).flat(), 3));
    parts.push(geometry.translate(x, y, z));
  };
  SPRINKLERS.forEach(({ x, z, aim }, i) => {
    part(new THREE.CylinderGeometry(.022, .028, top, 8), x, top / 2, z, '#17191a');
    part(new THREE.CylinderGeometry(.034, .03, .045, 8), x, top - .02, z, '#101112');
    if (i % 4 === 0) part(new THREE.CylinderGeometry(.05, .05, .13, 10), x + aim.z * .4, .065, z - aim.x * .4, '#c4561f');
    for (let n = 0; n < DROPS_PER_SPRINKLER[tier]; n++) {
      const loose = r() ** 2, up = Math.sqrt(2 * G * (1.75 - .5 * loose)), out = 5.1 - 1.9 * loose * r(), aside = (r() - .5) * (.12 + .7 * loose);
      start.push(x, top, z, (up + Math.sqrt(up * up + 2 * G * top)) / G);
      velocity.push(aim.x * out - aim.z * aside, up, aim.z * out + aim.x * aside);
      look.push(r(), .0022 + r() * r() * .0045, .3 + r() * .45);
    }
  });
  group.add(mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55 }), { name: 'sprinkler-heads' }));
  const drops = waterDrops(start, velocity, look, 1.15);
  drops.name = 'sprinkler-jets';
  drops.geometry.boundingSphere = new THREE.Box3().setFromPoints(SPRINKLERS.map((p) => new THREE.Vector3(p.x, 1, p.z))).getBoundingSphere(new THREE.Sphere());
  drops.geometry.boundingSphere.radius += 8;
  group.add(drops);
  return group;
}

function buildFountain() {
  const f = SEC_FOUNTAIN, { drum, ledge, pool, wall } = f, at = fountainPoint(0, 0);
  const group = new THREE.Group();
  group.name = 'sec-fountain';
  group.position.set(at.x, 0, at.z);
  group.rotation.y = Math.PI / 2 - BLOCK.a;
  const add = (geometry, material, name, cast = true) => group.add(mesh(geometry, material, { name, cast }));
  const each = (fn) => mergeGeometries(FOUNTAIN_WALLS.map(fn));

  const slate = new THREE.MeshPhysicalMaterial({ map: slabTexture(93, [104, 116, 117], .4), roughness: .42, clearcoat: .3, clearcoatRoughness: .35 });
  add(mergeGeometries([
    each((path) => sweep(path, wall.thick, () => 0, (p) => p.y - .05)),
    sweep(ringPath(drum.r - .1), .2, () => ledge.y, () => drum.y - .05),
  ]), slate, 'fountain-walls');
  const pale = new THREE.MeshStandardMaterial({ map: slabTexture(96, [198, 192, 178]), roughness: .6 });
  const nozzles = Array.from({ length: FOUNTAIN_JETS }, (_, i) => {
    const a = i / FOUNTAIN_JETS * Math.PI * 2;
    return new THREE.CylinderGeometry(.022, .032, .16, 8).translate(Math.cos(a) * JET_RING, ledge.y + .08, Math.sin(a) * JET_RING);
  });
  add(mergeGeometries([
    each((path) => sweep(path, wall.thick + .1, (p) => p.y - .05, (p) => p.y)),
    new THREE.CylinderGeometry(drum.r + .04, drum.r + .04, .05, 40).translate(0, drum.y - .025, 0),
    new THREE.CylinderGeometry(ledge.r + .04, ledge.r + .04, .05, 48).translate(0, ledge.y - .025, 0),
    ...nozzles,
  ]), pale, 'fountain-coping');
  add(sweep(ringPath(pool.r - pool.kerb / 2), pool.kerb, () => 0, () => pool.y), pale, 'fountain-kerb');
  const lawnEdge = new THREE.RingGeometry(f.r - .1, f.r, 72).rotateX(-Math.PI / 2).translate(0, .09, 0);
  const lawnSide = new THREE.CylinderGeometry(f.r, f.r, .09, 72, 1, true).translate(0, .045, 0);
  add(mergeGeometries([lawnEdge, lawnSide]), new THREE.MeshStandardMaterial({ color: '#b9a182', roughness: .9 }), 'fountain-lawn-edge', false);

  const tiles = mosaicTexture();
  tiles.repeat.set(12, .5);
  add(new THREE.CylinderGeometry(ledge.r, ledge.r, ledge.y - .05, 48, 1, true).translate(0, (ledge.y - .05) / 2, 0),
    new THREE.MeshPhysicalMaterial({ map: tiles, roughness: .2, clearcoat: .8, clearcoatRoughness: .1 }), 'fountain-mosaic', false);

  const ripples = waterTexture((c, n) => {
    c.fillStyle = 'rgb(128,128,255)';
    c.fillRect(0, 0, n, n);
    const r = rng(91);
    for (let i = 0; i < 260; i++) {
      const x = r() * n, y = r() * n, rad = 6 + r() * 26, tilt = r() * Math.PI;
      const g = c.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, `rgba(${128 + 40 * Math.cos(tilt)},${128 + 40 * Math.sin(tilt)},255,.55)`);
      g.addColorStop(1, 'rgba(128,128,255,0)');
      c.fillStyle = g;
      c.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
  }, 256, .55, .55);
  const surface = pool.y - .1;
  const water = mesh(new THREE.RingGeometry(ledge.r - .05, pool.r - pool.kerb + .02, 48).rotateX(-Math.PI / 2).translate(0, surface, 0), new THREE.MeshStandardMaterial({
    color: '#3b7a72', roughness: .06, metalness: .05, normalMap: ripples, normalScale: new THREE.Vector2(.35, .35),
  }), { name: 'fountain-water', cast: false });
  group.add(water);

  const drops = fountainDrops(surface);
  group.add(drops);

  rippleWater(water);
  return group;
}

// Advances the water with the shared wind clock while the fountain is drawn.
export function rippleWater(water) {
  const { offset } = water.material.normalMap;
  water.onBeforeRender = () => offset.set(windTime.value * .02, windTime.value * .03);
}

// Letter outlines in centimetres from the foot of the first letter, traced from ALlQaSZVbis
// at 0:01 to 0:05 and straightened to a front view. The two tails hang over the wall.
const WHITE_LETTERS = [
  `M50,95.3 C36.7,98.6 25.2,91.3 20.1,82.2 C16.5,75.3 17.4,67.1 21,60.8 L.6,59.1 C.6,46.8 3.6,39.3 2.4,31.8 C0,21.3 -.6,7.2 9.6,2.3 C15.6,1.6 27.6,2.6 33.7,6.7 C39.7,11.4 41.5,17.8 41.5,35.6 L57.3,37.9 L56.7,48.5 L40.6,47.1 L40.3,52.6 L55.8,53.7 L54.9,63.7 L38.2,62.6 C32.5,64.7 29.5,69.2 29.5,72.9 C29.8,79.8 36.7,83.7 47.9,84.1
   M12,50 L29.2,51.7 L29.2,45.7 C23.1,43.6 17.1,41.3 13.2,39.2
   M31.9,33.9 C23.1,34 15,28.6 11.4,20.9 C10.2,13.7 14.1,11.8 18,11.8 C26.1,12.2 31.9,20.9 31.9,33.9`,
  'M189,58 L202.4,57.6 L202.4,12 L243,12 L243,52 L256.6,52 L256.6,0 L189,0',
  'M262,56 L276,55.6 L276,12 L318.4,12 L318.4,50 L331.8,50 L331.8,-24.5 L320.5,-24.5 L318.4,0 L262,0',
];
const RED_LETTERS = [
  'M95.2,2.3 C77.7,6 60.4,20.5 59.7,40.9 C59.7,58.6 74.7,72.5 96.1,72.8 C111.4,72.5 120.7,66.9 125.6,59.8 C133,66.9 143.9,70 154.7,69.7 C174.4,68.4 184.4,53.4 183.8,34.6 C181.9,8 150.1,-22.6 113.9,-31.9 L109.3,-20.7 C131.5,-14.4 161,3.6 167.8,30 C172.5,47.2 163.2,55.6 151.6,55.4 C140.2,55.1 132.7,48.4 133.3,39.1 L134,13.7 L121,12 L117,38.3 C116.1,52.2 106.8,59.6 93,59.3 C79.9,58.8 73.8,48.7 74.1,38.7 C75.3,26.4 83.8,17.5 96.7,15.2',
  'M409.2,84.8 L409.2,59.7 L396.6,59.7 C394.7,67.6 387.8,71.6 381.9,70.9 C374.7,69.3 374.7,60.1 382.5,55.2 L400.6,44.5 C409.5,38.5 413.4,31.2 413.4,22.2 C412.8,7.4 401.6,-.7 389.7,-.5 C382.5,0 377.3,3.7 374.7,8 L374.7,0 L360.6,0 L360.6,29.4 L374.7,29.4 C376.6,19.1 382.5,14.1 388.1,14.7 C396.6,16.2 397.6,24.8 388.8,30.8 L372,41.4 C363.5,47.4 360.3,55.3 360.6,64.4 C361.3,77.5 371.1,84.7 381.5,84.7 C387.4,84.7 393,81.5 396.6,76.8 L396.6,84.8',
  'M420.7,83.2 L489.5,83.2 L489.5,57 L475,57 L475,69.5 L451,69.5 L451,50.5 L470.5,50.5 L470.5,35.4 L451,35.4 L451,13.8 L475,13.8 L475,26.2 L489.5,26.2 L489.5,0 L420.7,0 L420.7,13.8 L430.6,13.8 L430.6,69.5 L420.7,69.5',
  'M571,84.5 L571,57 L559.1,56.4 C554.7,65.6 547.9,70.8 539.4,70.8 C525.8,70.4 521.1,56.5 521.1,42.9 C521.4,26.6 528.5,16 539.4,15.8 C549.6,16.4 557.1,24.5 560.5,36.5 L573.8,30.5 C569.4,12.3 554.7,.6 537.7,.6 C515.7,1.6 499.8,20.1 499.8,43.8 C499.8,66.8 515.7,84.4 537.7,84.4 C546.9,84.4 554.3,81 559.1,76.6 L559.1,84.5',
];

// Reads the M, L and C commands above. The first outline is the letter, the rest are holes.
function letterShape(outline) {
  const [shape, ...holes] = outline.trim().split(/\s*M/).slice(1).map((part, k) => {
    const path = k ? new THREE.Path() : new THREE.Shape();
    for (const [, command, numbers] of ('M' + part).matchAll(/([MLC])([^MLC]+)/g)) {
      const n = numbers.trim().split(/[\s,]+/).map((value) => value / 100);
      if (command === 'M') path.moveTo(...n);
      else if (command === 'L') path.lineTo(...n);
      else path.bezierCurveTo(...n);
    }
    return path;
  });
  shape.holes = holes;
  return shape;
}

// Painted wall under the letters: cap shadow, rain marks, a dirty foot and a joint near the middle.
function signWallTexture() {
  return labelTexture((c, W, H) => {
    const r = rng(97);
    c.fillStyle = '#f1efe9';
    c.fillRect(0, 0, W, H);
    for (let i = 0; i < 260; i++) {
      const x = r() * W, y = r() * H, rad = 20 + r() * 110, g = c.createRadialGradient(x, y, 0, x, y, rad);
      const tone = r() > .5 ? '240,238,232' : '150,138,118';
      g.addColorStop(0, `rgba(${tone},${.02 + r() * .06})`);
      g.addColorStop(1, `rgba(${tone},0)`);
      c.fillStyle = g;
      c.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    for (let i = 0; i < 70; i++) {
      const x = r() * W, h = 20 + r() * 130, g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, `rgba(108,98,82,${.03 + r() * .1})`);
      g.addColorStop(1, 'rgba(108,98,82,0)');
      c.fillStyle = g;
      c.fillRect(x, 0, 1 + r() * 5, h);
    }
    const foot = c.createLinearGradient(0, H * .72, 0, H);
    foot.addColorStop(0, 'rgba(116,100,76,0)');
    foot.addColorStop(1, 'rgba(104,88,64,.22)');
    c.fillStyle = foot;
    c.fillRect(0, H * .72, W, H * .28);
    c.fillStyle = 'rgba(120,86,58,.3)';
    c.fillRect(W * .512 - 3, 0, 9, H);
    c.fillStyle = '#8d7f6b';
    c.fillRect(W * .512, 0, 3, H);
  }, 2048, 256);
}

function buildSecSign(colliders) {
  const { u, v, turn, width, depth, base, height } = SEC_SIGN, at = blockToWorld(u, v);
  const sign = new THREE.Group();
  sign.name = 'sirappu-sec';
  sign.rotation.y = Math.PI / 2 - BLOCK.a + turn;
  sign.position.set(at.x, 0, at.z);
  const cap = .06, lip = .03, thick = .09;
  sign.add(mesh(mergeGeometries([
    new THREE.BoxGeometry(width, base - cap, depth).translate(0, (base - cap) / 2, 0),
    new THREE.BoxGeometry(width + lip * 2, cap, depth + lip * 2).translate(0, base - cap / 2, 0),
  ]), new THREE.MeshStandardMaterial({ map: signWallTexture(), roughness: .85 }), { name: 'sec-sign-wall' }));

  // Box letters with metal sides and a thin metal rim round each acrylic face. The rim and
  // the thickness are estimates.
  const rim = .009, shapes = (outlines) => outlines.map(letterShape);
  const dot = new THREE.Shape().absarc(2.219, .755, .132, 0, Math.PI * 2);
  const rod = new THREE.Shape([[1.98, .56], [2.02, .56], [2.13, .665], [2.1, .69]].map((p) => new THREE.Vector2(...p)));
  const white = [...shapes(WHITE_LETTERS), dot], red = shapes(RED_LETTERS);
  const sides = mergeGeometries([
    new THREE.ExtrudeGeometry([...white, ...red], { depth: thick, bevelEnabled: false, curveSegments: 14 }),
    new THREE.ExtrudeGeometry(rod, { depth: .03, bevelEnabled: false }).translate(0, 0, .02),
  ]);
  const faces = (list) => new THREE.ExtrudeGeometry(list, {
    depth: .003, bevelThickness: .002, bevelSize: 0, bevelOffset: -rim, bevelSegments: 1, curveSegments: 14,
  }).translate(0, 0, thick);
  // The first letters stand a little clear of the wall on small feet.
  const feet = [.36, 1, 1.72].map((x) => new THREE.BoxGeometry(.03, .1, .04).translate(x, .05, .02));
  // The letters are lit from inside after dark (VOb93X4tP20, 4:27).
  const acrylic = (colour, glow) => glowAtNight(new THREE.MeshPhysicalMaterial({
    color: colour, emissive: glow, roughness: .38, clearcoat: .5, clearcoatRoughness: .2 }), .9);
  const metal = new THREE.MeshStandardMaterial({ color: '#c6cacc', roughness: .42, metalness: .35 });
  for (const [geometry, material, name] of [
    [sides, metal, 'sec-letter-sides'],
    [mergeGeometries(feet), metal, 'sec-letter-feet'],
    [faces(white), acrylic('#ffffff', '#ffffff'), 'sec-letters-white'],
    [faces(red), acrylic('#ea4a1d', '#e2401c'), 'sec-letters-red'],
  ]) {
    // They stand on the front edge of the cap, so the tails pass in front of it.
    const part = mesh(geometry, material, { name });
    part.position.set(.13 - width / 2, base, depth / 2 + lip - .02);
    sign.add(part);
  }
  const a = BLOCK.a - turn, box = (z0, z1) => ({
    ...blockToWorld(...signPoint(0, (z0 + z1) / 2)), hu: (z1 - z0) / 2, hv: width / 2, ux: Math.cos(a), uz: Math.sin(a) });
  colliders.obbs.push({ ...box(-depth / 2 - lip, depth / 2 + lip), maxY: base, surface: true });
  colliders.obbs.push({ ...box(depth / 2, depth / 2 + lip + thick), minY: base, maxY: height });
  return sign;
}

export function buildCampusFeatures(tex, q) {
  const group = new THREE.Group();
  group.name = 'campus-identity-and-inner-amphitheatre';
  const colliders = { circles: [], obbs: [], arcs: [] };
  const stone = new MeshBuilder(), band = new MeshBuilder();
  // Semicircle opens north; breaks form radial aisles and keep the central path open.
  const sectors = [[Math.PI / 2 + .08, 2.04], [2.18, 2.85], [3.43, 4.10], [4.24, 3 * Math.PI / 2 - .08]];
  for (let row = 0; row < 5; row++) {
    const inner = 10 + row * 2.15, outer = inner + 2.15, y = .22 + row * .24;
    for (const [th0, th1] of sectors) {
      ringSolid({ rIn: inner, rOut: outer, y0: 0, y1: y, th0, th1, faces: 'tiose', su: 1.3, sv: .5 }, stone);
      ringSolid({ rIn: inner, rOut: inner + .12, y0: y + .006, y1: y + .006, th0, th1, faces: 't' }, band);
      colliders.arcs.push({ x: 0, z: 0, rIn: inner, rOut: outer, mid: (th0 + th1) / 2, half: (th1 - th0) / 2, maxY: y, surface: true, seat: { inward: true } });
    }
  }
  group.add(mesh(stone.build(), concreteMaterial(tex, '#a7a49b', { roughness: .97 }), { name: 'inner-stone-seating' }));
  group.add(mesh(band.build(), concreteMaterial(tex, '#565953', { roughness: .95 }), { name: 'stone-tier-edges', cast: false }));

  // Tilted planted clock face and striped kerb: the clock is distinct from the fountain.
  const clock = new THREE.Group(); clock.position.set(CLOCK.x, 0, CLOCK.z);
  const kerb = new THREE.Mesh(new THREE.CylinderGeometry(7, 7, .38, 32), new THREE.MeshStandardMaterial({ color: '#d9d2b8', roughness: 1 }));
  kerb.position.y = .19; clock.add(kerb);
  const turfGeometry = new THREE.CylinderGeometry(6.7, 6.7, 1, 48);
  const positions = turfGeometry.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    const z = positions.getZ(i);
    positions.setY(i, positions.getY(i) > 0 ? 2.25 - z * Math.tan(.3) : .38);
  }
  turfGeometry.computeVertexNormals();
  const turf = new THREE.Mesh(turfGeometry, new THREE.MeshStandardMaterial({ color: '#436d34', roughness: 1 }));
  clock.add(turf);
  const faceTexture = labelTexture((c,w,h) => {
    c.fillStyle = '#426b35'; c.fillRect(0,0,w,h);
    c.fillStyle = '#b64330'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = 'bold 76px Georgia';
    for (let n=1;n<=12;n++) { const a=n*Math.PI/6; c.fillText(String(n),w/2+Math.sin(a)*w*.405,h/2-Math.cos(a)*h*.39); }
    c.strokeStyle = '#eeeadd'; c.lineCap = 'round'; c.lineWidth = 13;
    c.beginPath(); c.moveTo(w/2,h/2); c.lineTo(w/2+w*.19,h/2-h*.19); c.moveTo(w/2,h/2); c.lineTo(w/2-w*.07,h/2-h*.27); c.stroke();
  },1024,1024);
  const face = new THREE.Mesh(new THREE.CircleGeometry(5.55, 48), new THREE.MeshStandardMaterial({ map: faceTexture, roughness: 1, side: THREE.DoubleSide }));
  face.rotation.x = -Math.PI / 2 + .3; face.position.set(0,2.27,0); clock.add(face);
  group.add(clock); colliders.circles.push({ ...CLOCK });

  group.add(buildSecSign(colliders));
  group.add(buildFountain());
  group.add(buildSprinklers(q.tier));
  const fountain = fountainColliders();
  colliders.obbs.push(...fountain.obbs);
  colliders.circles.push(...fountain.circles);
  colliders.arcs.push(...fountain.arcs);
  return { group, colliders };
}
