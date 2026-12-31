import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GATE_S, ROW, ROW_TURN, rowPoint } from './nursing-site.js';

// Dimensions and the open position are estimates from night photos of December 2026.
export function buildShopGate(scene, tex, q, { obbs }) {
  const black = [], gold = [], grey = [], green = [];
  const box = (list, w, h, d, x, y, z, angle = 0) => list.push(new THREE.BoxGeometry(w, h, d).rotateY(angle).translate(x, y, z));
  const leaf = (cx, cz, turn, offset) => {
    const pieces = [], accents = [];
    const b = (w, h, d, x, y, z = 0) => box(pieces, w, h, d, x, y, z);
    b(1.74, .66, .045, 0, .37);
    for (const x of [-.87, .87]) b(.065, 2.08, .065, x, 1.08);
    for (const y of [.08, .71, 1.95]) b(1.8, .06, .065, 0, y);
    const topAt = (x) => 2.02 + .28 * (1 - Math.abs((offset + x) / 3.6));
    for (let i = 0; i < 12; i++) {
      const x = -.78 + i * .13, y = topAt(x), next = topAt(x + .13);
      pieces.push(new THREE.BoxGeometry(.14, .045, .055).rotateZ(Math.atan2(next - y, .13)).translate(x + .065, (y + next) / 2, 0));
    }
    for (let i = 0; i <= 12; i++) {
      const x = -.78 + i * .13, top = topAt(x);
      b(.025, top - .72, .025, x, (top + .72) / 2);
      for (const y of [1.13, 1.48]) box(accents, .065, .08, .07, x, y, 0);
      accents.push(new THREE.CylinderGeometry(.045, .045, .075, 8).rotateX(Math.PI / 2).translate(x, top, 0));
    }
    for (const radius of [.16, .24]) accents.push(new THREE.TorusGeometry(radius, .018, 4, q.tier === 'low' ? 8 : 16).translate(0, 1.3, .05));
    for (const side of [-1, 1]) accents.push(new THREE.TorusGeometry(.08, .014, 4, 10, Math.PI * 1.5).rotateZ(side * .7).translate(side * .08, 1.3, .06));
    for (const g of pieces) black.push(g.rotateY(turn).translate(cx, 0, cz));
    for (const g of accents) gold.push(g.rotateY(turn).translate(cx, 0, cz));
  };
  leaf(-2.7, 0, 0, -2.7);
  leaf(-.9, 0, 0, -.9);
  // The east leaves stand open as a choice for visitors.
  leaf(3.6, .9, Math.PI / 2, .9);
  leaf(3.6, 2.7, Math.PI / 2, 2.7);
  for (const x of [-3.65, 3.65]) {
    box(black, .22, 2.25, .22, x, 1.125, 0);
    for (const y of [.45, 1.15, 1.8]) box(gold, .13, .35, .235, x, y, 0);
  }
  // Grey barred pedestrian gate at the west, mesh fence at the east.
  for (let x = -7; x <= -3.8; x += .18) box(grey, .035, 2.05, .035, x, 1.025, 0);
  for (const y of [.08, 1.95]) box(grey, 3.3, .06, .07, -5.35, y, 0);
  for (const x of [-7, -5.65, -3.75]) box(grey, .09, 2.15, .09, x, 1.075, 0);
  for (const y of [.2, 1.8]) box(grey, 1.28, .045, .1, -6.33, y, .025);
  box(grey, .06, 1.65, .1, -5.72, 1, .025);
  for (const y of [.1, 1.9]) box(green, 3.3, .07, .07, 5.35, y, 0);
  for (const x of [3.75, 7]) box(green, .08, 2, .08, x, 1, 0);
  for (let x = 3.85; x < 7; x += q.tier === 'low' ? .25 : .13) box(green, .018, 1.8, .018, x, 1, 0);
  for (let y = .2; y < 1.9; y += q.tier === 'low' ? .25 : .13) box(green, 3.15, .018, .018, 5.35, y, 0);
  const origin = rowPoint(GATE_S, 0);
  for (const [name, parts, color] of [['steel', black, '#202122'], ['gold', gold, '#c7a13e'], ['bars', grey, '#777c7c'], ['mesh', green, '#708477']]) {
    const geometry = mergeGeometries(parts.map((g) => g.index ? g.toNonIndexed() : g));
    geometry.rotateY(ROW_TURN).translate(origin.x, 0, origin.z);
    const object = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: .7, metalness: .35 }));
    object.name = `shop-gate-${name}`;
    object.castShadow = true;
    object.receiveShadow = true;
    scene.add(object);
  }
  const collider = (s, w, hu, hv) => obbs.push({ ...rowPoint(s, w), hu, hv, ux: ROW.ux, uz: ROW.uz, maxY: 2.25 });
  collider(GATE_S, 1.8, .09, 1.8);
  collider(GATE_S + 1.8, -3.6, 1.8, .1);
  collider(GATE_S, 5.35, .07, 1.65);
  collider(GATE_S, -5.35, .07, 1.65);
}

export const plantShopGate = () => ({ trees: [], trunks: [], shrubs: [] });
