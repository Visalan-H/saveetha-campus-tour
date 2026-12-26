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
  const height = floors * floor, bay = 3.45;
  // Recessed back walls leave space behind the columns and floor slabs.
  put(dark, (west + east) / 2, 0, south - 3.8, east - west, height, .3);
  put(infill, (west + east) / 2, 0, north + .3, east - west, height, .6);
  for (let i = 0; i <= 17; i++) {
    const x = west + i * (east - west) / 17;
    put(white, x, 0, south - .24, .38, 4 * floor, .48, 'nsew');
    put(concrete, x, 4 * floor, south - .24, .38, height - 4 * floor, .48, 'nsew');
    if (q.tier !== 'low' || i % 2 === 0) put(concrete, x, 0, north + .24, .35, height, .48, 'nsew');
  }
  for (let f = 0; f < floors; f++) {
    const y = f * floor, frame = f < 4 ? white : concrete;
    put(frame, (west + east) / 2, y, south - 1.7, east - west, .35, 3.4);
    put(concrete, (west + east) / 2, y, north + .3, east - west, .3, .6);
    for (let i = 0; i <= 17; i++) {
      const x = west + i * (east - west) / 17;
      if (i === 17 || i === 9) continue;
      const cx = x + (east - west) / 34;
      if (f < 4 || f % 2 === 0) {
        put(infill, cx, y + .35, south - 2.75, bay - .42, 2.65, .3);
        if (f < 4) put(dark, cx, y + 1.05, south - 2.57, bay - .9, 1.55, .06);
        else for (const dx of [-.68, .68]) put(dark, cx + dx, y + 1.75, south - 2.57, .85, .85, .06);
      } else put(infill, cx, y + .35, south - .8, bay - .42, .72, .3);
    }
    for (const x of [west, east]) put(concrete, x, y, (north + south) / 2, .5, .3, south - north);
  }
  put(white, (west + east) / 2, 2 * floor - .28, south + .06, east - west, .56, .42);
  put(dark, west + 9.5 * (east - west) / 17, 4 * floor, south - .65, 2.7, height - 4 * floor, .12);
  // A set-back end wing separates the last three bays from the main front.
  for (let f = 0; f < floors; f++) {
    const y = f * floor;
    put(concrete, 216, y, south - 1.3, 10, .32, .35);
    for (const x of [212, 215.3, 218.6, 221]) put(concrete, x, y, south - 1.3, .35, floor, .35);
    for (const x of [213.6, 217, 220]) put(infill, x, y + .35, south - 1.3, 2.7, 1.1, .35);
  }
  for (let i = 0; i <= 17; i++) for (const dz of [-.15, -.4])
    put(steel, west + i * (east - west) / 17, height, south + dz, .045, 1.4 + (i % 3) * .25, .045);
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
  if (q.tier !== 'low') for (const x of [207, 208.8, 210.6]) {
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
  add(concrete, concreteMaterial(tex, '#b6afb0'), 'concrete');
  add(white, cleanPaint(tex), 'white');
  add(infill, concreteMaterial(tex, '#aaa5a4'), 'infill');
  add(dark, new THREE.MeshStandardMaterial({ color: '#44484a', roughness: .85 }), 'openings');
  add(brick, brickwork(), 'brick');
  add(steel, new THREE.MeshStandardMaterial({ color: '#4a4642', roughness: .9 }), 'steel');
  add(cage, new THREE.MeshStandardMaterial({ color: '#438780', roughness: .8 }), 'cage');
}
