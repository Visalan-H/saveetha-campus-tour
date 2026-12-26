import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mesh } from './materials.js';
import { canvasMap } from './roadside-textures.js';
import { corrugated } from './slope-foot.js';
import { NOYYAL } from './site.js';

// Positions and dimensions of the temporary works are estimates.
export function buildNoyyalWorks(scene, obbs) {
  const parts = [], add = (g, color) => {
    if (g.index) g = g.toNonIndexed();
    const c = new THREE.Color(color), colors = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    parts.push(g);
  };
  const bar = (x, y, z, w, h, d, color) => add(new THREE.BoxGeometry(w, h, d).translate(x, y, z), color);
  const white = '#dddcd2', steel = '#777d79', green = '#346e51';
  // The two open leaves leave the middle of the gate clear.
  for (const x of [87, 91]) {
    bar(x, 1.55, -130, .16, 3.1, .18, white);
    obbs.push({ x, z: -130, hu: .1, hv: .1, ux: 1, uz: 0 });
    for (let i = 0; i < 6; i++) bar(x + (x === 87 ? .04 : -.04), 1.2, -130 - i * .21, .045, 2.35, .045, white);
    for (const y of [.08, 1.2, 2.35]) bar(x, y, -130.52, .06, .05, 1.08, white);
  }
  bar(89, 3.04, -130, 4.15, .2, .2, white);
  bar(89, 2.76, -130, 3.85, .48, .1, '#a43936');
  bar(91.5, .55, -129.6, .07, 1.1, .07, '#d3af35');
  bar(91.5, .85, -129.2, .07, .07, .85, '#d3af35');
  const sign = canvasMap(512, 100, (c, r, w, h) => {
    c.fillStyle = '#a43936'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = "bold 45px 'Nirmala UI', sans-serif"; c.fillText('நொய்யல்  Noyyal', w / 2, h / 2);
  }, 12, { repeat: false });
  scene.add(mesh(new THREE.PlaneGeometry(3.7, .4).translate(89, 2.76, -129.94), new THREE.MeshStandardMaterial({ map: sign, color: sign ? 'white' : '#a43936' }), { name: 'noyyal-gate-sign', cast: false }));
  // Shade sheets and their pipe frame stand outside the existing door steps.
  for (const x of [40.3, 46.5]) for (const z of [-156.8, -153.2]) {
    bar(x, 1.55, z, .06, 3.1, .06, steel);
    obbs.push({ x, z, hu: .05, hv: .05, ux: 1, uz: 0 });
  }
  for (const z of [-156.8, -155, -153.2]) bar(43.65, 3.1, z, 5.7, .06, .06, steel);
  for (const x of [40.3, 46.5]) bar(x, 3.1, -155, .06, .06, 3.6, steel);
  const net = new THREE.MeshStandardMaterial({ color: green, side: THREE.DoubleSide, transparent: true, opacity: .68, roughness: 1, depthWrite: false });
  const sheets = [new THREE.PlaneGeometry(5.7, 3.6).rotateX(-Math.PI / 2).translate(43.65, 3.08, -155)];
  for (const x of [40.3, 46.5]) sheets.push(new THREE.PlaneGeometry(3.6, 1.45).rotateY(Math.PI / 2).translate(x, .8, -155));
  scene.add(mesh(mergeGeometries(sheets), net, { name: 'noyyal-works-net', cast: false }));
  // A short fence keeps the established court approach open.
  add(corrugated(13, 2.8).translate(65, 1.4, -159.2), '#33403b');
  for (let x = 58.5; x <= 71.5; x += 2.6) bar(x, 1.4, -159.15, .09, 2.8, .09, '#aaa9a0');
  obbs.push({ x: 65, z: -159.2, hu: 6.5, hv: .08, ux: 1, uz: 0 });
  // Light scaffold beside the stair tower, kept off the paved court.
  for (const z of [-157, -158.5]) {
    for (const x of [49, 51, 53]) bar(x, 4, z, .05, 8, .05, steel);
    for (let y = 1; y <= 8; y++) bar(51, y, z, 4.1, .05, .05, steel);
  }
  for (const x of [49, 51, 53]) for (let y = 1; y <= 8; y += 2) bar(x, y, -157.75, .05, .05, 1.5, steel);
  scene.add(mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8, side: THREE.DoubleSide }), { name: 'noyyal-works' }));
}
