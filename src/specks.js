import * as THREE from 'three';

// Hides fixed objects that would cover only a few pixels. They cost a full draw call each and
// nobody can see them. Moving objects and plants look after themselves.
const STEP = 2;

export class Specks {
  constructor(root) {
    this.seen = new THREE.Vector3(1e9, 0, 0);
    this.scale = this.pixels = 0;
    this.items = [];
    const meshes = [];
    root.updateMatrixWorld(true);
    root.traverse((o) => { if (o.isMesh && o.layers.mask) meshes.push(o); });
    this.add(meshes);
  }

  // A mesh without layers is still on its way and has no shape, so it joins once it is here.
  add(meshes) {
    for (const o of meshes) {
      if (o.isSky || o.isSkinnedMesh || !o.frustumCulled || o.userData.levels) continue;
      if (o.isInstancedMesh) { if (!o.boundingSphere) o.computeBoundingSphere(); }
      else if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      const { center, radius } = (o.isInstancedMesh ? o.boundingSphere : o.geometry.boundingSphere).clone().applyMatrix4(o.matrixWorld);
      if (radius > 0) this.items.push({ mesh: o, center, radius, hidden: false });
    }
    this.seen.set(1e9, 0, 0);
  }

  // `scale` is the height in pixels of something one metre tall, one metre away.
  update(eye, scale, pixels) {
    if (scale === this.scale && pixels === this.pixels && this.seen.distanceToSquared(eye) < STEP * STEP) return;
    this.seen.copy(eye);
    this.scale = scale;
    this.pixels = pixels;
    for (const item of this.items) {
      const away = item.center.distanceTo(eye) - item.radius, size = away > 0 ? 2 * item.radius * scale / away : Infinity;
      // It comes back a little later than it goes, so it cannot blink at the limit.
      const hidden = size < pixels * (item.hidden ? 1.2 : 1);
      if (hidden === item.hidden) continue;
      item.hidden = hidden;
      if (hidden) item.mesh.layers.disable(0);
      else item.mesh.layers.enable(0);
    }
  }
}
