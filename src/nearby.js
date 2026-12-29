import * as THREE from 'three';

// Draws each copy of an object at the detail its distance needs. Every level
// holds its own instanced meshes, and copies move between levels as the viewer
// walks. Distances are metres from the viewer to the copy.
const STEP = 3, GONE = 255;
// Weaker devices swap vehicles to their simple shape sooner. Set before building.
export const vehicleReach = { value: 1 };
// Vehicles come in three shapes: 0 up close, 1 further off and 2 in the distance,
// where a pixel covers more than the detail the last one leaves out.
export const vehicleLevels = (near, build, shapes = [0, 1, 2]) => shapes.map((level) => ({
  within: [near * vehicleReach.value, 60 * Math.max(0.6, vehicleReach.value), Infinity][level], meshes: build(level),
}));
export const sets = [];

export class NearbyDetail {
  // `levels` runs from finest to coarsest as { meshes, within }. The last level
  // takes everything further away. Colours go to the first mesh of each level,
  // or to all of them when `tintAll` is set. Without a scene the meshes stay where they are.
  constructor(scene, levels, places, { tintAll = false, name } = {}) {
    this.levels = levels;
    this.places = places;
    this.tintAll = tintAll;
    this.at = new Uint8Array(places.length);
    this.bounds = new THREE.Sphere().setFromPoints(places.map((p) => new THREE.Vector3().setFromMatrixPosition(p.matrix)));
    this.seen = new THREE.Vector3(1e9, 0, 0);
    for (const { meshes } of levels) for (const m of meshes) {
      if (name) m.name = name;
      scene?.add(m);
    }
    this.fill();
    sets.push(this);
  }

  fill() {
    this.levels.forEach(({ meshes }, level) => {
      let n = 0;
      this.places.forEach(({ matrix, color }, i) => {
        if (this.at[i] !== level) return;
        meshes.forEach((m, k) => {
          m.setMatrixAt(n, matrix);
          if (color && (this.tintAll || k === 0)) m.setColorAt(n, color);
        });
        n++;
      });
      for (const m of meshes) {
        m.count = n;
        m.visible = n > 0;
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
        if (n) m.computeBoundingSphere();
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

  // Returns true when any copy changed level.
  update(eye) {
    if (this.seen.distanceToSquared(eye) < STEP * STEP) return false;
    this.seen.copy(eye);
    const last = this.levels.length - 1, away = eye.distanceTo(this.bounds.center) - this.bounds.radius;
    let changed = false;
    this.places.forEach(({ matrix: { elements: e } }, i) => {
      if (this.at[i] === GONE) return;
      let level = last;
      if (away < this.levels[last - 1]?.within) {
        const d = Math.hypot(e[12] - eye.x, e[13] - eye.y, e[14] - eye.z);
        level = this.levels.findIndex((l, k) => k === last || d < l.within);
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

export function updateNearby(eye) {
  let changed = false;
  for (const set of sets) changed = set.update(eye) || changed;
  return changed;
}
