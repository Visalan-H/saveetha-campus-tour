import * as THREE from 'three';

// Draws each copy of an object at the detail its distance needs. Every level
// holds its own instanced meshes, and copies move between levels as the viewer
// walks. Distances are metres from the viewer to the copy.
const STEP = 3, GONE = 255, TURN = Math.cos(0.1);
// Scales every distance while the tour runs, when the graphics level changes. `horizon`,
// `shrubs` and `parked` are the levels' own limits in metres, for shapes that only matter from afar.
const range = { reach: 1, vehicles: 1, horizon: 320, shrubs: 900, parked: 200 };
export const sets = [];

// Copies outside the picture are left out of the batches. The picture used here is wider than
// the real one, so a turn of up to TURN needs no new batches and nothing appears late.
const planes = Array.from({ length: 4 }, () => new THREE.Vector3()), from = new THREE.Vector3(), facing = new THREE.Vector3(0, 0, 0), heading = new THREE.Vector3();
const MARGIN = 0.2, side = new THREE.Vector3(), up = new THREE.Vector3();
let everything = true, lens = 0;
function widen(camera) {
  from.copy(camera.position);
  facing.copy(heading);
  lens = camera.projectionMatrix.elements[0];
  side.setFromMatrixColumn(camera.matrixWorld, 0);
  up.setFromMatrixColumn(camera.matrixWorld, 1);
  const { fov, aspect } = camera, tall = THREE.MathUtils.degToRad(fov / 2), wide = Math.atan(Math.tan(tall) * aspect);
  [[side, wide], [side, -wide], [up, tall], [up, -tall]].forEach(([axis, half], i) => {
    const angle = Math.min(Math.abs(half) + MARGIN, 1.5), sign = Math.sign(half);
    planes[i].copy(facing).multiplyScalar(Math.sin(angle)).addScaledVector(axis, -sign * Math.cos(angle));
  });
}
// The slope moves things up to a few metres from where they are kept, hence the slack.
const inPicture = (e, radius) => everything || planes.every((n) => n.x * (e[12] - from.x) + n.y * (e[13] - from.y) + n.z * (e[14] - from.z) > -radius - STEP - 3.5);

export class NearbyDetail {
  // `levels` runs from finest to coarsest as { meshes, within }. The last level
  // takes everything further away. Colours go to the first mesh of each level,
  // or to all of them when `tintAll` is set. `scale` names the range that
  // stretches `within`, and `limit` a range in metres that replaces it. Without a
  // scene the meshes stay where they are, and `size` is the reach of the largest shape
  // when the shapes themselves are still on their way.
  constructor(scene, levels, places, { tintAll = false, name, size } = {}) {
    this.levels = levels;
    this.places = places;
    this.tintAll = tintAll;
    this.at = new Uint8Array(places.length);
    this.bounds = new THREE.Sphere().setFromPoints(places.map((p) => new THREE.Vector3().setFromMatrixPosition(p.matrix)));
    this.seen = new THREE.Vector3(1e9, 0, 0);
    this.size = size ?? Math.max(0, ...levels.flatMap(({ meshes }) => meshes.map(({ geometry: g }) => {
      if (!g.boundingSphere) g.computeBoundingSphere();
      return g.boundingSphere.center.length() + g.boundingSphere.radius;
    })));
    this.sizes = places.map(({ matrix }) => this.size * matrix.getMaxScaleOnAxis());
    this.bounds.radius += Math.max(0, ...this.sizes);
    for (const { meshes } of levels) for (const m of meshes) {
      if (name) m.name = name;
      m.userData.levels = true;
      scene?.add(m);
    }
    this.fill();
    sets.push(this);
  }

  fill() {
    this.levels.forEach(({ meshes }, level) => {
      let n = 0;
      this.places.forEach(({ matrix, color }, i) => {
        if (this.at[i] !== level || !inPicture(matrix.elements, this.sizes[i])) return;
        meshes.forEach((m, k) => {
          m.setMatrixAt(n, matrix);
          if (color && (this.tintAll || k === 0)) m.setColorAt(n, color);
        });
        n++;
      });
      for (const m of meshes) {
        m.count = n;
        m.visible = n > 0;
        if (!n) continue;
        for (const a of [m.instanceMatrix, m.instanceColor]) if (a) {
          a.clearUpdateRanges();
          a.addUpdateRange(0, n * a.itemSize);
          a.needsUpdate = true;
        }
        m.boundingSphere = this.bounds;
      }
    });
  }

  // Takes one copy away while something else draws it, then puts it down again.
  take(i) {
    this.at[i] = GONE;
    this.fill();
  }

  put(i, matrix) {
    this.places[i].matrix.copy(matrix);
    this.bounds.expandByPoint(new THREE.Vector3().setFromMatrixPosition(matrix));
    this.bounds.radius += this.sizes[i];
    this.at[i] = 0;
    this.fill();
  }

  // The nearest level to `level` that is not still on its way, simpler ones first.
  arrived(level) {
    const here = (k) => this.levels[k]?.meshes.every((m) => m.layers.mask), { length } = this.levels;
    for (let k = level; k < length; k++) if (here(k)) return k;
    for (let k = level - 1; k >= 0; k--) if (here(k)) return k;
    return undefined;
  }

  update(eye) {
    if (this.seen.distanceToSquared(eye) < STEP * STEP) return false;
    this.seen.copy(eye);
    const last = this.levels.length - 1, reach = this.levels.map(({ within, limit, scale = 'reach' }) => (limit ? range[limit] : within * range[scale])), away = eye.distanceTo(this.bounds.center) - this.bounds.radius;
    let changed = false;
    this.places.forEach(({ matrix: { elements: e } }, i) => {
      if (this.at[i] === GONE) return;
      let level = last;
      if (away < reach[last - 1]) {
        const d = Math.hypot(e[12] - eye.x, e[13] - eye.y, e[14] - eye.z);
        level = reach.findIndex((most, k) => k === last || d < most);
      }
      level = this.arrived(level) ?? this.at[i];
      if (this.at[i] === level) return;
      this.at[i] = level;
      changed = true;
    });
    if (changed) this.fill();
    return changed;
  }
}

// Looks at every copy again on the next update, for when more levels have arrived.
export function recheckNearby() {
  for (const set of sets) set.seen.set(1e9, 0, 0);
}

// Takes effect at the next update.
export function setRange({ reach, vehicles, horizon, shrubs, parked }) {
  Object.assign(range, { reach, vehicles, horizon, shrubs, parked });
  recheckNearby();
}

// Returns true when any copy changed level. With a `camera`, copies outside its picture are
// left out until it turns. `all` keeps them, for frames that also draw shadows.
export function updateNearby(eye, camera, all = false) {
  let changed = false;
  if (!camera) everything = true;
  for (const set of sets) changed = set.update(eye) || changed;
  if (!camera) return changed;
  camera.updateMatrixWorld();
  camera.getWorldDirection(heading);
  const turned = heading.dot(facing) < TURN || from.distanceToSquared(eye) > STEP * STEP || lens !== camera.projectionMatrix.elements[0];
  if (all ? everything : !turned && !everything) return changed;
  if (turned) widen(camera);
  everything = all;
  for (const set of sets) set.fill();
  return changed;
}

// Adds the outline that stands in for parked vehicles far away.
export function withRough(levels, cell) {
  const far = levels[levels.length - 1];
  return [...levels.slice(0, -1), { ...far, limit: 'parked' }, { meshes: roughMeshes(far.meshes, cell) }];
}

// Number of a point on a grid, unique within a few hundred metres.
const gridKey = (from, i, per) => (Math.round(from.getX(i) * per) + 2048) * 16777216 + (Math.round(from.getY(i) * per) + 2048) * 4096 + Math.round(from.getZ(i) * per) + 2048;

const roughShapes = new WeakMap();
function roughShape(shape, cell) {
  if (roughShapes.has(shape)) return roughShapes.get(shape);
  const { index, attributes } = shape, { position, normal, color } = attributes;
  const count = index ? index.count : position.count, first = new Map(), corners = [];
  // The first corner found with this place, facing and colour stands for all of them.
  const shared = (i, place) => {
    const facing = gridKey(normal, i, 1), tone = color ? gridKey(color, i, 3) : 0;
    const key = `${place},${facing},${tone}`;
    if (!first.has(key)) first.set(key, i);
    return first.get(key);
  };
  for (let i = 0; i < count; i += 3) {
    const a = index ? index.getX(i) : i, b = index ? index.getX(i + 1) : i + 1, c = index ? index.getX(i + 2) : i + 2;
    const pa = gridKey(position, a, 1 / cell), pb = gridKey(position, b, 1 / cell), pc = gridKey(position, c, 1 / cell);
    if (pa !== pb && pb !== pc && pc !== pa) corners.push(shared(a, pa), shared(b, pb), shared(c, pc));
  }
  const geometry = new THREE.BufferGeometry(), done = new Set(), kept = [];
  for (let i = 0; i < corners.length; i += 3) {
    const key = corners.slice(i, i + 3).sort((p, q) => p - q).join();
    if (done.has(key)) continue;
    done.add(key);
    kept.push(corners[i], corners[i + 1], corners[i + 2]);
  }
  for (const [name, from] of Object.entries(attributes)) {
    const array = new Float32Array(kept.length * from.itemSize);
    kept.forEach((v, i) => { for (let c = 0; c < from.itemSize; c++) array[i * from.itemSize + c] = from.getComponent(v, c); });
    geometry.setAttribute(name, new THREE.BufferAttribute(array, from.itemSize));
  }
  roughShapes.set(shape, geometry);
  return geometry;
}

// A rough copy of instanced meshes for objects a few pixels tall. Corners that share a `cell`
// of space, a facing and a colour become one, and triangles that collapse are left out.
export const roughMeshes = (meshes, cell) => meshes.map((mesh) => {
  const rough = new THREE.InstancedMesh(roughShape(mesh.geometry, cell), mesh.material, mesh.instanceMatrix.count);
  rough.userData = { ...mesh.userData };
  return rough;
});
