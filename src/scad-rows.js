import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CONTEXT, contextObb } from './site.js';
import { MeshBuilder, box } from './geometry.js';
import { concreteMaterial, mesh } from './materials.js';
import { standLevel } from './terrain.js';
import { palmGeometry, palmPlan } from './palms.js';
import { rng } from './rng.js';

// The footprints are estimates from aerial imagery. The four lower floors and
// the open concrete work above follow the 2026 street views and 2022 aerial.
export function buildScadRows(scene, tex, q) {
  const parts = { white: [], dark: [], glass: [], deck: [], concrete: [], steel: [] };
  const add = (key, builder, b) => {
    if (builder.empty) return;
    const g = builder.build().rotateY(b.rot).translate(b.x, 0, b.z);
    const o = contextObb(b);
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [o.x + u * o.hu * o.ux - v * o.hv * o.uz, o.z + u * o.hu * o.uz + v * o.hv * o.ux]);
    standLevel(g.attributes.position.array, corners);
    parts[key].push(g);
  };
  for (const b of CONTEXT.filter((entry) => /^4[ns](\.|$)/.test(entry.id))) {
    const bay = b.id.includes('.'), index = bay ? Number(b.id.split('.')[1]) - 1 : -1;
    const white = b.id.startsWith('4n') ? index % 4 !== 1 : index % 4 === 0;
    const frame = new MeshBuilder(), glass = new MeshBuilder(), deck = new MeshBuilder(), upper = new MeshBuilder(), steel = new MeshBuilder();
    const x = b.w / 2, z = b.d / 2, floor = 3.4, top = floor * 4;
    box(glass, -x + .18, x - .18, .3, top - .3, -z + .18, z - .18);
    for (let f = 0; f <= 4; f++) {
      const y = f * floor;
      box(frame, -x, x, Math.max(0, y - .25), y + .17, -z, z);
    }
    const spacing = bay ? 2 : Math.ceil(b.w / 4.1);
    for (let i = 0; i <= spacing; i++) {
      const px = -x + (2 * x * i) / spacing;
      for (const pz of [-z, z]) box(frame, px - .18, px + .18, 0, top, pz - .18, pz + .18);
    }
    for (const px of [-x, x]) for (const pz of [-z, z]) box(frame, px - .18, px + .18, 0, top, pz - .18, pz + .18);
    box(deck, -x + .15, x - .15, top + .18, top + .27, -z + .15, z - .15);
    if (bay) {
      // Open tiers step down near the ends. Their slabs retain visible undersides.
      const levels = Math.min(3, 1 + Math.min(index, 11 - index));
      const a = x - 1.3, c = z - 1.3;
      for (let f = 0; f <= levels; f++) {
        const y = top + .27 + f * floor;
        box(upper, -a, a, y, y + .5, -c, c);
      }
      for (const side of [-1, 1]) box(upper, -a, a, top + .77 + levels * floor, top + 1.25 + levels * floor, side * c - .15, side * c + .15);
      for (const px of [-a + .22, a - .22]) for (const pz of [-c + .22, c - .22]) {
        box(upper, px - .22, px + .22, top + .27, top + .27 + levels * floor, pz - .22, pz + .22);
        if (q.tier !== 'low') box(steel, px - .025, px + .025, top + .52 + levels * floor, top + 1.25 + levels * floor, pz - .025, pz + .025);
      }
    }
    if (!bay) {
      for (let f = 0; f <= 3; f++) {
        const y = top + .27 + f * floor;
        box(upper, -x, x, y, y + .5, -z + 1, z - 1);
      }
      for (let i = 0; i <= 12; i++) {
        const px = -x + 2 * x * i / 12;
        for (const pz of [-z + 1.2, z - 1.2]) box(upper, px - .23, px + .23, top, top + 10.47, pz - .23, pz + .23);
      }
    }
    add(white ? 'white' : 'dark', frame, b);
    add('glass', glass, b);
    add('deck', deck, b);
    add('concrete', upper, b);
    add('steel', steel, b);
  }
  // The centre remains a work area in the newer street view.
  const street = CONTEXT.find((entry) => entry.id === '4n');
  for (const [name, width, height, colour] of [['earth', 17, .04, '#a88f78'], ['paving', 4.5, .06, '#d2c5ad']]) {
    const geo = new THREE.BoxGeometry(119, .04, width).rotateY(street.rot).translate(-80, height, -181.4);
    scene.add(mesh(geo, concreteMaterial(tex, colour), { name: `scad-street-${name}`, cast: false }));
  }
  const beds = new MeshBuilder(), palmTrunks = [], palmFronds = [], obstacles = [];
  const plan = palmPlan(rng(159), { height: 4.3, girth: .13, fronds: 10, reach: 1.8 });
  const palm = palmGeometry(plan, q.tier === 'low' ? 2 : 1);
  const angle = street.rot, ux = Math.cos(angle), uz = -Math.sin(angle);
  for (const along of [-43, -19, 6, 30, 49]) for (const side of [-1, 1]) {
    const x = -80 + along * ux - side * 8 * uz, z = -181.4 + along * uz + side * 8 * ux;
    const bed = new MeshBuilder();
    box(bed, -1.7, 1.7, .02, .38, -.65, .65);
    const g = bed.build().rotateY(angle).translate(x, 0, z);
    beds.pos.push(...g.attributes.position.array);
    beds.nor.push(...g.attributes.normal.array);
    beds.uv.push(...g.attributes.uv.array);
    palmTrunks.push(palm.trunk.clone().translate(x, .35, z));
    palmFronds.push(palm.fronds.clone().translate(x, .35, z));
    obstacles.push({ x, z, hu: 1.7, hv: .65, ux, uz });
  }
  scene.add(mesh(beds.build(), concreteMaterial(tex, '#c4bdb0'), { name: 'scad-planters' }));
  scene.add(mesh(mergeGeometries(palmTrunks), new THREE.MeshStandardMaterial({ color: '#826f58', vertexColors: true, roughness: .95 }), { name: 'scad-palm-trunks' }));
  scene.add(mesh(mergeGeometries(palmFronds), new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .8 }), { name: 'scad-palm-fronds' }));
  const materials = {
    white: concreteMaterial(tex, '#d9dad5', { paint: true }),
    dark: concreteMaterial(tex, '#555b5d', { paint: true }),
    glass: new THREE.MeshStandardMaterial({ color: '#495858', roughness: .35, metalness: .25 }),
    deck: concreteMaterial(tex, '#b5624a', { paint: true }),
    concrete: concreteMaterial(tex, '#aaa9a2'),
    steel: new THREE.MeshStandardMaterial({ color: '#745e51', roughness: .85 }),
  };
  for (const [key, geometries] of Object.entries(parts)) {
    if (!geometries.length) continue;
    const m = mesh(mergeGeometries(geometries), materials[key], { name: `scad-rows-${key}` });
    m.userData.level = true;
    scene.add(m);
  }
  return obstacles;
}
