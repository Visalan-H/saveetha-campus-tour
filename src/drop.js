import * as THREE from 'three';
import { canStand } from './stand.js';
import { hitOnGround } from './terrain.js';

export function createDropWalker({ canvas, camera, scene, world, badge, onDrop, onKeyboard, orbit, hint, onStart }) {
  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const groundHit = new THREE.Vector3();
  const material = new THREE.MeshBasicMaterial({ color: 0x29b65c, side: THREE.DoubleSide, depthTest: false });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.75, 32), material);
  ring.rotation.x = -Math.PI / 2;
  ring.renderOrder = 999;
  ring.visible = false;
  scene.add(ring);
  // While dragging, a copy of the badge figure hangs from the pointer like a map person icon.
  const ghost = badge.querySelector('svg').cloneNode(true);
  ghost.classList.add('drop-ghost');
  ghost.style.display = 'none';
  document.body.append(ghost);
  let active = false, armed = false, drag = null, legal = false, consumedTap = 0;

  function reset() {
    drag = null;
    armed = false;
    ghost.style.display = 'none';
    badge.classList.remove('lifted');
    ring.visible = false;
    badge.setAttribute('aria-pressed', 'false');
    orbit.enabled = active;
  }

  function pick(x, y) {
    const rect = canvas.getBoundingClientRect();
    if (x < rect.left || x >= rect.right || y < rect.top || y >= rect.bottom) {
      ring.visible = false;
      return false;
    }
    pointer.set((x - rect.left) / rect.width * 2 - 1, 1 - (y - rect.top) / rect.height * 2);
    ray.setFromCamera(pointer, camera);
    const shown = (object) => {
      for (let o = object; o; o = o.parent) if (!o.visible) return false;
      return true;
    };
    const hit = hitOnGround(ray, camera, () => ray.intersectObjects(scene.children, true).find(h => h.object !== ring && !h.object.isSky && shown(h.object))
      ?? ray.ray.intersectPlane(ground, groundHit));
    const point = hit?.point ?? hit;
    if (!point) { ring.visible = false; return false; }
    legal = canStand(point.x, point.z, point.y, world);
    ring.position.set(point.x, point.y + 0.06, point.z);
    // Grow with distance so the ring stays about the same size on screen.
    ring.scale.setScalar(Math.max(1, camera.position.distanceTo(point) * 0.04));
    material.color.setHex(legal ? 0x29b65c : 0xe04444);
    ring.visible = true;
    return true;
  }

  function finish(x, y) {
    const valid = pick(x, y) && legal;
    const point = valid ? { x: ring.position.x, z: ring.position.z } : null;
    reset();
    if (point) onDrop(point);
    else hint("Can't walk here.");
  }

  badge.addEventListener('pointerdown', (e) => {
    if (!active || e.button !== 0) return;
    e.preventDefault();
    if (armed) { reset(); return; }
    onStart();
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
    badge.setPointerCapture(e.pointerId);
    orbit.enabled = false;
  });
  badge.addEventListener('pointermove', (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 8) drag.moved = true;
    if (!drag.moved) return;
    badge.classList.add('lifted');
    ghost.style.display = 'block';
    ghost.style.transform = `translate(${e.clientX - 20}px, ${e.clientY - 38}px)`;
    pick(e.clientX, e.clientY);
  });
  badge.addEventListener('pointerup', (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    if (drag.moved) finish(e.clientX, e.clientY);
    else {
      drag = null;
      armed = true;
      badge.setAttribute('aria-pressed', 'true');
      hint('Tap a place to start walking.');
    }
  });
  badge.addEventListener('pointercancel', reset);
  // Keyboard activation has no pointer position, so the caller picks the spot.
  badge.addEventListener('click', (e) => {
    if (!active || e.detail !== 0) return;
    reset();
    onKeyboard();
  });
  canvas.addEventListener('pointerdown', (e) => {
    if (!active || !armed) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);
  canvas.addEventListener('pointerup', (e) => {
    if (!active || !armed) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    consumedTap = performance.now();
    finish(e.clientX, e.clientY);
  }, true);
  canvas.addEventListener('dblclick', (e) => {
    if (armed || performance.now() - consumedTap < 500) e.stopImmediatePropagation();
  }, true);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && (armed || drag)) reset();
  });
  return {
    get markerVisible() { return ring.visible; },
    setActive(on) { active = on; badge.hidden = !on; reset(); },
  };
}
