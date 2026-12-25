import * as THREE from 'three';
import { BANK, BLOCK, hostelRoadLocal, LAKE_ROAD, onLakeRoad } from './site.js';

// The college stands higher than the SIMATS side. The road beside the pink hostel
// starts gently, then climbs about 1 in 7 to a clear edge at the college junction. The
// vanishing lines of a February 2023 video give 0.6 m in the first 20 m and 1.6 to
// 3.2 m in all. A maintainer who walks it calls it steep, so this takes the top of that
// range. The rest of the step follows a coarse elevation map and is a guess.
//
// Walking, collisions, vehicles and saved places all work on level ground, where
// height counts from the local ground. Only the drawing bends: the shaders below
// lower each vertex by groundRise() at its own x and z. So nothing here needs to
// know about the slope, and new objects follow it without extra code.
export const DROP = 3.2;
// Metres down from the top edge: a steep part, then a gentle part, joined by short bends.
const STEEP = 19, GENTLE = 20, LENGTH = STEEP + GENTLE, BEND = 1.5;
const G2 = .6 / GENTLE, G1 = (DROP - .6) / STEEP;
// The top edge crosses the hostel road squarely, `top` metres along it. East of the road
// wall it turns to run along the college, `out` metres from the centre of the block.
// The west edge runs north past the back towers, above the pond. There the level ground
// reaches further out, under Tree Canteen and the blue shed beside it, because their
// paving is flat (contributor who eats there, 25 December 2026). The outline is a guess.
const EDGE = { top: 86, out: 66.5, turn: [6.5, 24] }, WEST = { from: 184, width: 14 }, SHORE = { from: 1, widths: [10, 10, 10, 3.5] };
// Level ground as least u, least v and greatest v in college coordinates.
const TERRACES = [[-104, -31, 36], [-155.5, 10, 36]], EASE = .6;
const SIN = Math.sin(BLOCK.a), COS = Math.cos(BLOCK.a);

// Only the four banks nearest the college matter. West of them all is low. The blue
// shed stands 5 m from the last one, so that bank is steep.
const banks = [7, 6, 5, 4].map((i) => {
  const [ax, az] = BANK[i], [bx, bz] = BANK[i + 1], len = Math.hypot(bx - ax, bz - az);
  const nx = (bz - az) / len, nz = -(bx - ax) / len;
  return [nx, nz, -(nx * ax + nz * az)];
});

// Metres south of the top edge.
function below(x, z) {
  const { s, w } = hostelRoadLocal(x, z), road = EDGE.top - s;
  const lawn = ((z - BLOCK.z) * COS - (x - BLOCK.x) * SIN - EDGE.out) / COS;
  const t = Math.min(1, Math.max(0, (w - EDGE.turn[0]) / (EDGE.turn[1] - EDGE.turn[0])));
  return road + (lawn - road) * t * t * (3 - 2 * t);
}

// Below 0 on the high ground, above 1 on the low ground. With a `reach` in metres,
// the most that the step could be anywhere that near.
function step(x, z, reach = 0) {
  // The turn of the edge makes the ground change up to 2.4 times as fast.
  const south = (below(x, z) + reach * 2.4) / LENGTH, u = (x - BLOCK.x) * COS + (z - BLOCK.z) * SIN, v = (z - BLOCK.z) * COS - (x - BLOCK.x) * SIN;
  const past = TERRACES.map(([u0, v0, v1]) => Math.hypot(Math.max(0, u0 - u), Math.max(0, v0 - v, v - v1)) - EASE);
  const west = (Math.min(WEST.from - x, ...past) + reach) / WEST.width;
  const corner = south > 0 && west > 0 ? Math.hypot(south, west) : Math.max(south, west);
  const shore = Math.max(...banks.map(([nx, nz, d], i) => (nx * x + nz * z + d - SHORE.from - reach) / SHORE.widths[i]));
  return Math.max(corner, 1 - shore);
}

const SOFT = BEND / LENGTH;
const touchesSlope = (x, z, reach) => step(x, z, -reach) < 1 + SOFT && step(x, z, reach) > -SOFT;

// 0 before a bend and a straight line after it.
const bendAt = (d) => (Math.min(BEND, Math.max(-BEND, d)) + BEND) ** 2 / (4 * BEND) + Math.max(d - BEND, 0);

// Height of the ground, 0 at the college and -DROP on the SIMATS side.
export function groundRise(x, z) {
  const d = step(x, z) * LENGTH;
  if (d <= -BEND) return 0;
  if (d >= LENGTH + BEND) return -DROP;
  return (G1 - G2) * bendAt(d - STEEP) + G2 * bendAt(d - LENGTH) - G1 * bendAt(d);
}

// The lake road is a causeway. It keeps the level of the college and then ramps down evenly to
// the low ground, so its height above the ground beside it grows where that ground falls away.
export function deckHeight(x, z) {
  const [foot, top] = LAKE_ROAD.ramp;
  return Math.max(0, -DROP * Math.min(1, Math.max(0, (top - x) / (top - foot))) - groundRise(x, z));
}
export const lakeRoadHeight = (x, z) => (onLakeRoad(x, z) ? deckHeight(x, z) : 0);

const f = (n) => n.toFixed(6);
const ORIGIN = hostelRoadLocal(0, 0), EAST = hostelRoadLocal(1, 0), NORTH = hostelRoadLocal(0, 1);
const plane = (k) => `p.x * ${f(EAST[k] - ORIGIN[k])} + p.y * ${f(NORTH[k] - ORIGIN[k])} + ${f(ORIGIN[k])}`;
const bendGlsl = (d) => `(clamp(${d}, -${f(BEND)}, ${f(BEND)}) + ${f(BEND)}) * (clamp(${d}, -${f(BEND)}, ${f(BEND)}) + ${f(BEND)}) / ${f(4 * BEND)} + max(${d} - ${f(BEND)}, 0.)`;
export const RISE_GLSL = `
float groundRise(vec2 p) {
  float road = ${f(EDGE.top)} - (${plane('s')});
  float lawn = ((p.y - ${f(BLOCK.z)}) * ${f(COS)} - (p.x - ${f(BLOCK.x)}) * ${f(SIN)} - ${f(EDGE.out)}) / ${f(COS)};
  float turn = clamp((${plane('w')} - ${f(EDGE.turn[0])}) / ${f(EDGE.turn[1] - EDGE.turn[0])}, 0., 1.);
  float south = (road + (lawn - road) * turn * turn * (3. - 2. * turn)) / ${f(LENGTH)};
  float u = (p.x - ${f(BLOCK.x)}) * ${f(COS)} + (p.y - ${f(BLOCK.z)}) * ${f(SIN)};
  float v = (p.y - ${f(BLOCK.z)}) * ${f(COS)} - (p.x - ${f(BLOCK.x)}) * ${f(SIN)};
  ${TERRACES.map(([u0, v0, v1], i) => `float a${i} = max(0., ${f(u0)} - u);
  float b${i} = max(0., max(${f(v0)} - v, v - ${f(v1)}));`).join('\n  ')}
  float west = ${TERRACES.reduce((least, _, i) => `min(${least}, sqrt(a${i} * a${i} + b${i} * b${i}) - ${f(EASE)})`, `${f(WEST.from)} - p.x`)} / ${f(WEST.width)};
  float corner = min(south, west) > 0. ? sqrt(south * south + west * west) : max(south, west);
  float shore = ${banks.map(([nx, nz, d], i) => `(p.x * ${f(nx)} + p.y * ${f(nz)} + ${f(d - SHORE.from)}) / ${f(SHORE.widths[i])}`).reduce((a, b) => `max(${a}, ${b})`)};
  float d = clamp(max(corner, 1. - shore) * ${f(LENGTH)}, -${f(BEND)}, ${f(LENGTH + BEND)});
  return ${f(G1 - G2)} * (${bendGlsl(`(d - ${f(STEEP)})`)}) + ${f(G2)} * (${bendGlsl(`(d - ${f(LENGTH)})`)}) - ${f(G1)} * (${bendGlsl('d')});
}
`;

const sphere = new THREE.Sphere();
let bent = false;
// Bends every built-in material, in the picture and in the shadow maps. Call it
// before the first render, because compiled shaders do not change.
export function bendGround() {
  if (bent) return;
  bent = true;
  const chunks = THREE.ShaderChunk;
  chunks.common += `\n#ifndef GROUND_RISE\n#define GROUND_RISE\n${RISE_GLSL}#endif\n`;
  // The sky light bake looks out from the middle of a small box. That box must stay
  // around the camera, so it keeps the flat version.
  chunks.cube_vert = chunks.cube_vert.replace('#include <project_vertex>', chunks.project_vertex);
  chunks.project_vertex = `
    vec4 onGround = vec4(transformed, 1.);
    #ifdef USE_BATCHING
      onGround = batchingMatrix * onGround;
    #endif
    #ifdef USE_INSTANCING
      onGround = instanceMatrix * onGround;
    #endif
    vec4 mvPosition = modelViewMatrix * onGround;
    // Shadows need the same height again below, and it is the costliest part of a vertex.
    #define GROUND_LIFT
    float groundLift = groundRise((modelMatrix * onGround).xz);
    mvPosition.xyz += viewMatrix[1].xyz * groundLift;
    gl_Position = projectionMatrix * mvPosition;
  `;
  chunks.worldpos_vertex = chunks.worldpos_vertex.replace('worldPosition = modelMatrix * worldPosition;', `$&
    // Water drops place themselves and never reach the code above.
    #ifdef GROUND_LIFT
      worldPosition.y += groundLift;
    #else
      worldPosition.y += groundRise(worldPosition.xz);
    #endif`);
  // Bounds are kept on level ground, so shift them the same way before culling.
  const inside = THREE.Frustum.prototype.intersectsSphere;
  THREE.Frustum.prototype.intersectsSphere = function intersectsSphere({ center, radius }) {
    sphere.center.copy(center);
    sphere.center.y += groundRise(center.x, center.z);
    sphere.radius = radius + Math.min(DROP, radius * .6);
    return inside.call(this, sphere);
  };
}

// Draws with the camera standing on the bent ground, then puts it back. A camera far
// from its subject takes the ground under the subject instead, given as `foot`.
export function renderOnGround(renderer, scene, camera, foot = camera.position) {
  const { y } = camera.position;
  camera.position.y += groundRise(foot.x, foot.z);
  renderer.render(scene, camera);
  camera.position.y = y;
  camera.updateMatrixWorld();
}

// Projects a point to where the picture shows it.
export function projectOnGround(point, camera) {
  point.y += groundRise(point.x, point.z) - groundRise(camera.position.x, camera.position.z);
  return point.project(camera);
}

// Finds what the picture shows along a ray from the camera. The scene stays level,
// so shift the ray until the hit and the shift agree.
export function hitOnGround(ray, camera, cast) {
  const { origin } = ray.ray, { y } = origin, lift = groundRise(camera.position.x, camera.position.z);
  let hit = null;
  for (let i = 0; i < 4; i++) {
    const next = cast();
    if (!next) break;
    hit = next;
    const p = hit.point ?? hit, shifted = y + lift - groundRise(p.x, p.z);
    if (Math.abs(shifted - origin.y) < .01) break;
    origin.y = shifted;
  }
  return hit;
}

// Stands a rigid building level on the slope, with its floor at the lowest corner.
// `positions` holds x, y, z triples. Such a mesh sets `userData.level`, because
// drape() would bend it again.
export function standLevel(positions, corners, from = 0) {
  const level = Math.min(...corners.map(([x, z]) => groundRise(x, z)));
  for (let i = from; i < positions.length; i += 3) positions[i + 1] += level - groundRise(positions[i], positions[i + 2]);
}

// Long triangles are cut along these lines, given as x and z factors and an offset.
// Every surface uses the same lines, so a road and the ground below it bend together.
// Straight parts of the climb need few lines, its bends need them close together.
const downs = [...[0, STEEP, LENGTH].flatMap((at) => [-1.5, -.75, 0, .75, 1.5].map((k) => at + k)), 4, 7, 10, 13, 16, 24, 29, 34];
const alongRoad = (k, value) => [EAST[k] - ORIGIN[k], NORTH[k] - ORIGIN[k], ORIGIN[k] - value];
const alongCollege = (out) => [-SIN, COS, BLOCK.x * SIN - BLOCK.z * COS - out];
const acrossCollege = (u) => [COS, SIN, -BLOCK.x * COS - BLOCK.z * SIN - u];
// Metres out from the terraces where their ramp bends.
const outs = [0, .6, 1.2, 4, 7, 8, 11, 14, 15.2];
const LINES = [
  ...downs.map((d) => alongRoad('s', EDGE.top - d)),
  ...downs.map((d) => alongCollege(EDGE.out + d * COS)),
  ...[6.5, 9, 11.5, 14, 16.5, 19, 21.5, 24].map((w) => alongRoad('w', w)),
  // The steep bank above the pond.
  ...Array.from({ length: 39 }, (_, i) => alongCollege(30 + i)),
  ...[36.5, 37.5, 38.5, 39.5, 40.5].map(alongCollege),
  ...TERRACES.flatMap(([u0, v0]) => outs.flatMap((d) => [acrossCollege(u0 - d), alongCollege(v0 - d)])),
  ...Array.from({ length: 33 }, (_, i) => [1, 0, -(WEST.from - WEST.width - 1 + i)]),
];

// Cuts long triangles so that they can follow the bend. Returns the same geometry
// when nothing needs a cut.
export function drape(geometry, matrix = new THREE.Matrix4()) {
  const { index, attributes } = geometry, { elements: e } = matrix, { position } = attributes;
  const corner = (i) => (index ? index.getX(i) : i), count = index ? index.count : position.count;
  const spot = (x, y, z) => [e[0] * x + e[4] * y + e[8] * z + e[12], e[2] * x + e[6] * y + e[10] * z + e[14]];
  const at = (i) => spot(position.getX(i), position.getY(i), position.getZ(i));
  const cuts = [], kept = [];
  for (let i = 0; i < count; i += 3) {
    const tri = [corner(i), corner(i + 1), corner(i + 2)], spots = tri.map(at), [[x, z]] = spots;
    const reach = Math.max(...spots.map(([a, b]) => Math.hypot(a - x, b - z)));
    (reach > 1.5 && touchesSlope(x, z, reach) ? cuts : kept).push(...tri);
  }
  if (!cuts.length) return geometry;

  // A corner is one flat list of every attribute, position first.
  const names = ['position', ...Object.keys(attributes).filter((n) => n !== 'position')], sizes = names.map((n) => attributes[n].itemSize);
  const read = (i) => names.flatMap((n, k) => Array.from({ length: sizes[k] }, (_, c) => attributes[n].getComponent(i, c)));
  const added = [];
  for (let i = 0; i < cuts.length; i += 3) {
    let shapes = [[read(cuts[i]), read(cuts[i + 1]), read(cuts[i + 2])]];
    for (const [lx, lz, d] of LINES) {
      shapes = shapes.flatMap((shape) => {
        const side = shape.map(([x, y, z]) => { const [wx, wz] = spot(x, y, z); return wx * lx + wz * lz + d; });
        if (Math.min(...side) > -1e-3 || Math.max(...side) < 1e-3) return [shape];
        const halves = [[], []];
        shape.forEach((v, k) => {
          const next = (k + 1) % shape.length, from = side[k], to = side[next];
          if (from >= 0) halves[0].push(v);
          if (from <= 0) halves[1].push(v);
          if (from * to >= 0) return;
          const t = from / (from - to), cross = v.map((value, c) => value + (shape[next][c] - value) * t);
          halves[0].push(cross);
          halves[1].push(cross);
        });
        return halves;
      });
    }
    for (const shape of shapes) for (let k = 2; k < shape.length; k++) added.push(shape[0], shape[k - 1], shape[k]);
  }

  const draped = new THREE.BufferGeometry();
  let from = 0;
  names.forEach((n, k) => {
    const size = sizes[k], array = new Float32Array((kept.length + added.length) * size);
    kept.forEach((v, i) => { for (let c = 0; c < size; c++) array[i * size + c] = attributes[n].getComponent(v, c); });
    added.forEach((v, i) => { for (let c = 0; c < size; c++) array[(kept.length + i) * size + c] = v[from + c]; });
    draped.setAttribute(n, new THREE.BufferAttribute(array, size));
    from += size;
  });
  return draped;
}

// Drapes every fixed mesh that reaches the slope.
export function drapeScene(scene) {
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.isSky || o.userData.level || o.geometry.groups.length) return;
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
    sphere.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld);
    if (touchesSlope(sphere.center.x, sphere.center.z, sphere.radius)) o.geometry = drape(o.geometry, o.matrixWorld);
  });
}
