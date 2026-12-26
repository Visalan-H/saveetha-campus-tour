import * as THREE from 'three';
import { MeshBuilder, box } from './geometry.js';
import { concreteMaterial, mesh } from './materials.js';
import { brickwork, cleanPaint } from './south-hostel.js';
import { standLevel } from './terrain.js';

// The May 2026 south view shows fourteen unfinished floors. Dimensions are estimates.
// The north and end faces are unknown and use a simpler version of the frame.
export const TOWER = { west: 161, east: 221, north: -170, south: -147, floor: 3.35, floors: 14 };
export const COURT_BAY = { west: 198, east: 212, north: -150, south: -144, height: 16.75 };

export function buildGreyTower(scene, tex, q, obbs) {
  const concrete = new MeshBuilder(), white = new MeshBuilder(), infill = new MeshBuilder();
  const dark = new MeshBuilder(), brick = new MeshBuilder(), steel = new MeshBuilder(), cage = new MeshBuilder();
  const { west, east, north, south, floor, floors } = TOWER;
  const put = (b, x, y, z, w, h, d, faces = 'tbnsew') => box(b, x - w / 2, x + w / 2, y, y + h, z - d / 2, z + d / 2, { faces });
  const height = floors * floor;
  // The south face has shallow block bays and deeper open loggias.
  const step = (east - west) / 17, wingStart = west + 14 * step;
  const slotLeft = west + 9 * step, slotRight = west + 10 * step;
  put(infill, (west + wingStart) / 2, 0, south - 2.1, wingStart - west, height, .3);
  put(infill, (wingStart + east) / 2, 0, south - 6.6, east - wingStart, height - .55, .3);
  put(infill, (west + east) / 2, 0, north + .3, east - west, height, .6);
  for (let i = 0; i <= 17; i++) {
    const x = west + i * step, z = i > 14 ? south - 4.5 : south - .24;
    put(white, x, 0, z, .45, 4 * floor, .48, 'nsew');
    put(concrete, x, 4 * floor, z, .45, height - 4 * floor - (i > 14 ? .55 : 0), .48, 'nsew');
    if (q.tier !== 'low' || i % 2 === 0) put(concrete, x, 0, north + .24, .35, height, .48, 'nsew');
  }
  for (let f = 0; f < floors; f++) {
    const y = f * floor, frame = f < 4 ? white : concrete;
    for (const [a, b, z] of [[west, slotLeft, south], [slotRight, wingStart, south], [wingStart, east, south - 4.5]]) {
      put(frame, (a + b) / 2, y, z - .9, b - a, f < 4 ? .45 : .55, 1.8);
    }
    if (f < 4) put(frame, (slotLeft + slotRight) / 2, y, south - .9, slotRight - slotLeft, .35, 1.8);
    put(concrete, (west + east) / 2, y, north + .3, east - west, .3, .6);
    for (let i = 0; i < 17; i++) {
      if (i === 9 && f >= 4) continue;
      const cx = west + (i + .5) * step, z = i >= 14 ? south - 4.5 : south;
      const enclosed = f < 4 ? i % 4 !== 0 : i % 2 === 0;
      if (enclosed) {
        put(infill, cx, y + .35, z - .55, step - .45, 2.75, .3);
        if (f < 4) put(dark, cx, y + 1, z - .38, step - .9, 1.5, .04);
        else for (const dx of [-.65, .65]) put(dark, cx + dx, y + 1.75, z - .38, .8, .8, .04);
      } else {
        put(infill, cx, y + .35, z - .35, step - .45, .9, .3);
        put(infill, cx, y + .35, z - 2, step - .45, 2.75, .25);
        put(dark, cx, y + 1.05, z - 1.84, 1, 1.65, .04);
      }
    }
    for (const x of [west, east]) {
      put(infill, x, y + .35, (north + south - 4.5) / 2, .4, 2.75, south - 4.5 - north);
      for (const z of [-166, -161, -156]) put(dark, x + (x === west ? -.23 : .23), y + 1.65, z, .04, .85, 1.1);
      put(concrete, x, y, (north + south - 4.5) / 2, .5, .35, south - 4.5 - north);
    }
  }
  put(white, (west + east) / 2, 2 * floor - .28, south + .06, east - west, .56, .42);
  put(dark, (slotLeft + slotRight) / 2, 4 * floor, south - 1.85, step - .15, height - 4 * floor, .12);
  // The end wing steps back; the exposed return wall closes the recess.
  put(infill, wingStart + .15, 4 * floor, south - 2.25, .3, height - 4 * floor - .55, 4.5);
  for (let i = 0; i <= 17; i++) for (const dz of [-.15, -.4]) {
    const z = south + dz - (i > 14 ? 4.5 : 0);
    put(steel, west + i * step + .08 * Math.sin(i * 3 + dz), height - (i > 14 ? .55 : 0), z, .045, .7 + (i % 5) * .28, .045);
  }
  // Lattice masts and cage follow the visible south elevation.
  for (const x of [174, 185]) {
    for (const dx of [-.3, .3]) put(steel, x + dx, 0, south + 1.15, .08, height + 2, .08);
    for (let y = 0; y < height + 2; y += 1.15) put(steel, x, y, south + 1.15, .68, .07, .08);
    for (let y = 0; y < height + 1; y += 1.15) {
      const z = south + 1.2, a = new THREE.Vector3(x - .3, y, z), b = new THREE.Vector3(x + .3, y + 1.15, z);
      steel.quad([a, b, b.clone().add(new THREE.Vector3(.07, 0, 0)), a.clone().add(new THREE.Vector3(.07, 0, 0))], new THREE.Vector3(0, 0, 1), [[0, 0], [1, 1], [1, 1], [0, 0]]);
    }
  }
  put(cage, 185, 28, south + 1.25, 1.8, 2.3, 1.25);
  for (const x of [201, 202.8, 204.6, 207, 208.8, 210.6]) {
    put(steel, x, 0, south + .8, .07, 24, .07);
    for (let y = 1; y < 24; y += 2) put(steel, x + .85, y, south + .8, 1.7, .06, .07);
  }
  // Five-storey brick bay stands in front of the frame.
  const b = COURT_BAY;
  put(brick, (b.west + b.east) / 2, 0, (b.north + b.south) / 2, b.east - b.west, b.height, b.south - b.north);
  for (let f = 0; f < 5; f++) {
    const y = f * floor;
    put(white, 205, y, b.south + .02, 14, .38, .25);
    for (const x of [198, 202.6, 207.4, 212]) put(white, x, y, b.south + .02, .42, floor, .25);
    put(dark, 205, y + .65, b.south + .17, 2.7, 2.05, .12);
    for (const x of [203.38, 206.62]) put(white, x, y + .38, b.south + .48, .45, 2.4, .85);
    put(dark, 205, y + .65, b.south + .9, 2.7, 2.05, .12);
    put(white, 205, y + 2.75, b.south + .55, 3.45, .18, 1.2);
  }
  obbs.push({ x: 205, z: -145.5, hu: 7, hv: 1.5, ux: 1, uz: 0 });
  const add = (builder, material, name) => {
    if (builder.empty) return;
    const geometry = builder.build();
    standLevel(geometry.attributes.position.array, [[west, north], [east, north], [west, COURT_BAY.south], [east, COURT_BAY.south]]);
    const part = mesh(geometry, material, { name: `grey-tower-${name}` });
    part.userData.level = true;
    scene.add(part);
  };
  add(concrete, concreteMaterial(tex, '#cbc4c1'), 'concrete');
  add(white, cleanPaint(tex), 'white');
  add(infill, concreteMaterial(tex, '#c3bcb9'), 'infill');
  add(dark, new THREE.MeshStandardMaterial({ color: '#44484a', roughness: .85 }), 'openings');
  add(brick, brickwork(), 'brick');
  add(steel, new THREE.MeshStandardMaterial({ color: '#4a4642', roughness: .9 }), 'steel');
  add(cage, new THREE.MeshStandardMaterial({ color: '#438780', roughness: .8 }), 'cage');
}
