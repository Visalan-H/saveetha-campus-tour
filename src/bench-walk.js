import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mesh, glowAtNight } from './materials.js';
import { rng } from './rng.js';

// Positions and sizes are estimates from night photos of December 2026.
const BENCHES = [-177, -171.5, -166, -160.5, -155, -149.5, -144, -138.5, -133, -127.5, -122, -116.5, -114.5];
const TREES = [-174.2, -168.7, -163.2, -157.7, -152.2, -146.7, -141.2, -135.7, -130.2, -124.7, -119.2];
const tint = (g, color) => {
  const c = new THREE.Color(color), a = [];
  for (let i = 0; i < g.attributes.position.count; i++) a.push(c.r, c.g, c.b);
  g.setAttribute('color', new THREE.Float32BufferAttribute(a, 3));
  return g.index ? g.toNonIndexed() : g;
};
const box = (w, h, d, x, y, z, color) => tint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), color);
const cyl = (r, h, x, y, z, color, sides = 8) => tint(new THREE.CylinderGeometry(r, r, h, sides).translate(x, y, z), color);

export function buildBenchWalk(scene, tex, q, { obbs, kerbs, lamps }) {
  const parts = [], lights = [], detail = q.tier !== 'low';
  for (const x of BENCHES) {
    const z = 96.7;
    for (const dx of [-.78, .78]) {
      const shape = new THREE.Shape();
      shape.moveTo(-.35, 0); shape.lineTo(.35, 0); shape.lineTo(.32, .42);
      shape.quadraticCurveTo(.3, .62, .24, 1.02); shape.quadraticCurveTo(.15, 1.12, .09, 1.02);
      shape.lineTo(.12, .5); shape.lineTo(-.32, .5); shape.closePath();
      parts.push(tint(new THREE.ExtrudeGeometry(shape, { depth: .14, bevelEnabled: false }).rotateY(Math.PI / 2).translate(x + dx - .07, .05, z), '#b8b3a8'));
    }
    for (const dz of [-.22, -.04, .14]) parts.push(box(1.58, .055, .15, x, .51, z + dz, '#a23e35'));
    for (const y of [.66, .8, .94]) parts.push(box(1.58, .11, .055, x, y, z + .2, '#a23e35'));
    obbs.push({ x, z, hu: .85, hv: .36, ux: 1, uz: 0, maxY: .54, surface: true, seat: { faceX: 0, faceZ: -1, frontOnly: true } });
  }
  for (let x = -179.5; x < -112; x += 1) {
    parts.push(box(.98, .18, .22, x, .09, 92.4, '#89877e'));
    kerbs.push({ x, z: 92.4, hu: .49, hv: .11, ux: 1, uz: 0, maxY: .18 });
  }
  for (const x of TREES) {
    parts.push(box(.85, .025, .85, x, .063, 96.45, '#514332'));
  }
  for (const [x, color] of [[-173, '#a34236'], [-151, '#43804b'], [-129, '#a34236']]) {
    parts.push(cyl(.48, .4, x, .25, 93.25, color, 12), cyl(.37, .035, x, .46, 93.25, '#514332', 12));
    for (let i = 0; i < 5; i++) parts.push(tint(new THREE.ConeGeometry(.12, .42, 5).translate(x + .17 * Math.cos(i * 1.26), .68, 93.25 + .17 * Math.sin(i * 1.26)), '#507b35'));
    obbs.push({ x, z: 93.25, hu: .48, hv: .48, ux: 1, uz: 0, maxY: .45, surface: true });
  }
  for (const x of [-175, -150, -125]) {
    const z = 93.05;
    parts.push(cyl(.065, 7, x, 3.55, z, '#92948d'));
    parts.push(box(1.15, .07, .07, x, 7, z, '#92948d'));
    for (const dx of [-.52, .52]) lights.push(box(.32, .08, .2, x + dx, 6.94, z, '#f3eee0'));
    obbs.push({ x, z, hu: .08, hv: .08, ux: 1, uz: 0 });
    lamps.push({ x, y: 6.8, z, kind: 'street' });
  }
  for (const x of [-177, -155]) lamps.push({ x, y: 3.2, z: 112, kind: 'street' });
  const random = rng(9917), n = detail ? 550 : 160;
  for (let i = 0; i < n; i++) parts.push(box(.12, .008, .045, -179 + random() * 67, .067, 92.65 + random() * 4.5, i % 2 ? '#8c713f' : '#6b5638'));
  scene.add(mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9 }), { name: 'bench-walk-parts' }));
  scene.add(mesh(mergeGeometries(lights), glowAtNight(new THREE.MeshStandardMaterial({ vertexColors: true, emissive: '#fff0ce' }), 2), { name: 'bench-walk-lights', cast: false }));
}

export function plantBenchWalk() {
  const trees = TREES.map((x, i) => ({ x, z: 96.45, s: 1.05, rot: i * 1.7 }));
  return { trees, trunks: trees.map(({ x, z }) => ({ x, z, r: .24 })), shrubs: [] };
}
