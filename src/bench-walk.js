import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mesh, glowAtNight } from './materials.js';
import { scatter, tinted } from './slope-foot.js';
import { rng } from './rng.js';

// Positions and sizes are estimates from night photos of December 2026 and a daytime walk film.
const BENCHES = [-177, -171.5, -166, -160.5, -155, -149.5, -144, -138.5, -133, -127.5, -122, -116.5, -114.5];
const TREES = [-174.2, -168.7, -163.2, -157.7, -152.2, -146.7, -141.2, -135.7, -130.2, -124.7, -119.2];
// Round painted drums stand on the lawn side of the walk, each with a small plant.
const PLANTERS = [[-173, '#9d4a45'], [-151, '#3f7a55'], [-129, '#9d4a45']];
const BENCH_Z = 96.7, TREE_Z = 96.45, PLANTER_Z = 93.25, SOIL = '#554232';

const paint = (g, color) => tinted(g.index ? g.toNonIndexed() : g, () => color);
const box = (w, h, d, x, y, z, color) => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), color);
const tube = (from, to, r0, r1, color, sides) => {
  const a = new THREE.Vector3(...from), dir = new THREE.Vector3(...to).sub(a), g = new THREE.CylinderGeometry(r1, r0, dir.length(), sides);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize()));
  return paint(g.translate(...a.addScaledVector(dir, .5).toArray()), color);
};

// One bench, facing +z towards the road: two cast concrete ends with a rolled head, an arm
// and an arched foot, carrying dark red slats on the seat and on a leaning back.
function benchGeometry(detail) {
  const bevel = detail ? .012 : 0, parts = [], side = new THREE.Shape();
  side.moveTo(-.34, 0);
  side.quadraticCurveTo(-.27, .2, -.3, .4);
  side.quadraticCurveTo(-.33, .65, -.43, .93);
  side.absarc(-.367, .945, .065, Math.PI, 0, true);
  side.quadraticCurveTo(-.28, .72, -.21, .62);
  side.lineTo(.27, .62);
  side.absarc(.29, .585, .038, Math.PI / 2, -Math.PI / 2, true);
  side.quadraticCurveTo(.19, .5, .25, .34);
  side.quadraticCurveTo(.28, .2, .37, .07);
  side.lineTo(.37, 0);
  side.lineTo(.17, 0);
  side.absellipse(.0, 0, .17, .15, 0, Math.PI, false);
  side.lineTo(-.34, 0);
  const gap = new THREE.Path();
  gap.moveTo(-.19, .5);
  gap.lineTo(.2, .5);
  gap.quadraticCurveTo(.17, .56, .2, .575);
  gap.lineTo(-.17, .575);
  gap.lineTo(-.19, .5);
  side.holes.push(gap);
  for (const x of [-.72, .72]) {
    const end = new THREE.ExtrudeGeometry(side, { depth: .09 - 2 * bevel, bevelEnabled: detail, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: detail ? 8 : 3 });
    end.rotateY(-Math.PI / 2).translate(x + .045 - bevel, 0, 0);
    parts.push(tinted(end.index ? end.toNonIndexed() : end, (_, y) => y < .07 ? '#6f685c' : y < .42 ? '#a39e93' : '#bbb6ab'));
    parts.push(box(.075, .035, .5, x, .65, .05, '#5f2723'));
  }
  for (const [z, color] of [[-.13, '#6f2c27'], [.04, '#79332c'], [.21, '#672823']]) parts.push(box(1.42, .045, .15, 0, .45, z, color));
  for (const [y, color] of [[.6, '#6b2a25'], [.73, '#77312b'], [.86, '#6f2c27']]) {
    const lean = .3, g = new THREE.BoxGeometry(1.42, .11, .035).rotateX(-lean).translate(0, y, -.23 - (y - .55) * lean);
    parts.push(paint(g, color));
  }
  return mergeGeometries(parts);
}

function planter(parts, x, color, detail) {
  // Outer wall with a groove, a pale rim and the soil a little below it.
  const profile = [[.45, 0], [.45, .27], [.43, .29], [.46, .31], [.46, .58], [.39, .58], [.39, .48], [0, .48]].map(([r, y]) => new THREE.Vector2(r, y));
  const g = new THREE.LatheGeometry(profile, detail ? 24 : 14).toNonIndexed(), at = g.attributes.position;
  const colors = new Float32Array(at.count * 3), c = new THREE.Color();
  for (let i = 0; i < at.count; i += 3) {
    const r = (Math.hypot(at.getX(i), at.getZ(i)) + Math.hypot(at.getX(i + 1), at.getZ(i + 1)) + Math.hypot(at.getX(i + 2), at.getZ(i + 2))) / 3;
    const y = (at.getY(i) + at.getY(i + 1) + at.getY(i + 2)) / 3;
    c.set(y > .47 && r < .3 ? SOIL : y > .47 && r < .44 ? '#8f8a81' : color);
    for (let j = 0; j < 3; j++) c.toArray(colors, (i + j) * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  parts.push(g.translate(x, .05, PLANTER_Z));
}

function lampPost(parts, lights, x, detail) {
  const z = 93.05, steel = '#8d9089', sides = detail ? 10 : 6;
  parts.push(tube([x, 0, z], [x, 6.7, z], .1, .055, steel, sides), tube([x, 0, z], [x, .55, z], .14, .12, '#5d605b', sides));
  for (const s of [-1, 1]) {
    parts.push(tube([x, 6.55, z], [x + s * .3, 6.95, z], .035, .03, steel, 6), tube([x + s * .3, 6.95, z], [x + s * .65, 7.02, z], .03, .03, steel, 6));
    parts.push(box(.42, .09, .22, x + s * .82, 7.03, z, '#60635f'));
    lights.push(box(.34, .03, .17, x + s * .82, 6.97, z, '#f6f1e2'));
  }
}

export function buildBenchWalk(scene, tex, q, { obbs, kerbs, lamps }) {
  const parts = [], lights = [], detail = q.tier !== 'low', random = rng(9917);

  const benches = new THREE.InstancedMesh(benchGeometry(detail), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .75 }), BENCHES.length);
  BENCHES.forEach((x, i) => {
    benches.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, .05, BENCH_Z));
    obbs.push({ x, z: BENCH_Z, hu: .78, hv: .34, ux: 1, uz: 0, maxY: .52, surface: true, seat: { faceX: 0, faceZ: 1, frontOnly: true } });
  });
  benches.name = 'bench-walk-benches';
  benches.castShadow = benches.receiveShadow = true;
  scene.add(benches);

  for (let x = -179.5; x < -112; x += 1) {
    parts.push(box(.98, .18, .22, x, .09, 92.4, random() < .5 ? '#6f6d66' : '#7b7971'));
    kerbs.push({ x, z: 92.4, hu: .49, hv: .11, ux: 1, uz: 0, maxY: .18 });
  }
  // Bare earth between the pavers and the road kerb.
  parts.push(box(68, .02, .7, -146, .045, 97.75, '#6a543f'));
  for (const x of TREES) {
    parts.push(box(.82, .02, .82, x, .056, TREE_Z, SOIL));
    for (const s of [-1, 1]) parts.push(box(.96, .07, .07, x, .07, TREE_Z + s * .445, '#8b877d'), box(.07, .07, .82, x + s * .445, .07, TREE_Z, '#8b877d'));
  }
  for (const [x, color] of PLANTERS) {
    planter(parts, x, color, detail);
    obbs.push({ x, z: PLANTER_Z, hu: .44, hv: .44, ux: 1, uz: 0, maxY: .63, surface: true });
  }
  for (const x of [-175, -150, -125]) {
    lampPost(parts, lights, x, detail);
    obbs.push({ x, z: 93.05, hu: .1, hv: .1, ux: 1, uz: 0 });
    lamps.push({ x, y: 6.8, z: 93.05, kind: 'street' });
  }
  for (const x of [-172, -155]) lamps.push({ x, y: 2.9, z: 112, kind: 'street' });
  // Paper cups left by the seats.
  if (detail) for (const [x, z] of [[-170.4, 95.9], [-154.1, 96.1], [-143.2, 95.6], [-126.6, 96]]) {
    parts.push(paint(new THREE.CylinderGeometry(.036, .026, .095, 8).translate(x, .1, z), '#e6e2d8'));
  }
  scene.add(mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9 }), { name: 'bench-walk-parts' }));
  scene.add(mesh(mergeGeometries(lights), glowAtNight(new THREE.MeshStandardMaterial({ vertexColors: true, emissive: '#fff0ce' }), 2), { name: 'bench-walk-lights', cast: false }));

  // One pointed leaf, 9 cm long. It serves the litter on the pavers and the planter shrubs.
  const leaf = new THREE.BufferGeometry();
  leaf.setAttribute('position', new THREE.Float32BufferAttribute([-.045, 0, 0, 0, 0, .022, .045, .008, 0, -.045, 0, 0, .045, .008, 0, 0, 0, -.022], 3));
  leaf.computeVertexNormals();
  const fallen = detail ? 1100 : 220, green = detail ? 260 : 70, dry = ['#8c713f', '#6b5638', '#a58a52', '#77683a', '#5f6b35'], fresh = ['#3f6b2b', '#55822f', '#6b9438', '#365c27'];
  scatter(scene, 'bench-walk-leaves', leaf, new THREE.MeshStandardMaterial({ roughness: .9, side: THREE.DoubleSide }), fallen + green * PLANTERS.length, (i) => {
    if (i < fallen) {
      // Most gather round the tree pits and along the two edges.
      const near = i % 3;
      const x = near === 0 ? TREES[i % TREES.length] + (random() - .5) * 1.9 : -179 + random() * 66;
      const z = near === 0 ? TREE_Z - .9 + random() * 1.6 : near === 1 ? 92.6 + random() ** 2 * 1.4 : 93 + random() * 5;
      return { x, z, y: .062, scale: .6 + random() * .5, tilt: (random() - .5) * .25, color: dry[Math.floor(random() * dry.length)] };
    }
    const [x] = PLANTERS[Math.floor((i - fallen) / green)], a = random() * 6.283, r = Math.sqrt(random()) * .42;
    const high = .58 + random() * .38 * (1 - (r / .5) ** 2);
    return { x: x + Math.cos(a) * r, z: PLANTER_Z + Math.sin(a) * r, y: high, scale: detail ? 1.3 + random() * .7 : 2.4, tilt: (random() - .5) * 1.4, roll: (random() - .5) * 1.4, color: fresh[Math.floor(random() * fresh.length)] };
  });
}

export function plantBenchWalk() {
  const trees = TREES.map((x, i) => ({ x, z: TREE_Z, s: 1.05, rot: i * 1.7 }));
  return { trees, trunks: trees.map(({ x, z }) => ({ x, z, r: .24 })) };
}
