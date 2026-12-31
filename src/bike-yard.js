import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BIKE_YARD } from './nursing-site.js';
import { BIKE_COLOURS } from './details.js';
import { mesh, glowAtNight } from './materials.js';
import { rng } from './rng.js';

// Fence positions and the four metre opening are estimates from December 2026 views.
const FENCE = [[-178.6, 125, -178.6, 143], [-178.6, 147, -178.6, 167.5], [-178, 167.5, -108, 167.5]];
const TREES = [[-189, 128, .75], [-189, 151, .85], [-180, 163, .7]];

function chainTexture() {
  const size = 64, data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = (y * size + x) * 4;
    data[i] = 75; data[i + 1] = 112; data[i + 2] = 76;
    data[i + 3] = ((x + y) % 16 < 2 || (x - y + size) % 16 < 2) ? 255 : 0;
  }
  const map = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.magFilter = THREE.NearestFilter;
  map.needsUpdate = true;
  return map;
}

function fence(scene, obbs) {
  const screens = [], steel = [], walls = [];
  for (const [x0, z0, x1, z1] of FENCE) {
    const length = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / length, uz = (z1 - z0) / length;
    const x = (x0 + x1) / 2, z = (z0 + z1) / 2, yaw = Math.atan2(-uz, ux);
    const screen = new THREE.PlaneGeometry(length, 1.62), uv = screen.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * length / 2, uv.getY(i));
    screens.push(screen.rotateY(yaw).translate(x, 1.03, z));
    walls.push(new THREE.BoxGeometry(length, .22, .15).rotateY(yaw).translate(x, .11, z));
    steel.push(new THREE.CylinderGeometry(.035, .035, length, 6).rotateZ(Math.PI / 2).rotateY(yaw).translate(x, 1.86, z));
    const n = Math.ceil(length / 3);
    for (let i = 0; i <= n; i++) steel.push(new THREE.CylinderGeometry(.045, .045, 1.9, 6).translate(x0 + ux * length * i / n, .95, z0 + uz * length * i / n));
    obbs.push({ x, z, hu: length / 2, hv: .09, ux, uz, maxY: 1.9 });
  }
  scene.add(mesh(mergeGeometries(screens), new THREE.MeshStandardMaterial({ map: chainTexture(), alphaTest: .5, side: THREE.DoubleSide, roughness: .9 }), { name: 'bike-yard-fence-mesh', cast: false }));
  scene.add(mesh(mergeGeometries(steel), new THREE.MeshStandardMaterial({ color: '#32633b', roughness: .8 }), { name: 'bike-yard-fence-steel' }));
  scene.add(mesh(mergeGeometries(walls), new THREE.MeshStandardMaterial({ color: '#99978c', roughness: 1 }), { name: 'bike-yard-kerb' }));
  scene.add(mesh(new THREE.PlaneGeometry(1.5, .8).rotateY(Math.PI / 2).translate(-178.69, 1.22, 153), new THREE.MeshStandardMaterial({ color: '#deded4', side: THREE.DoubleSide, roughness: 1 }), { name: 'bike-yard-cloth' }));
}

function bikes(scene, q, obbs) {
  const random = rng(19612), bays = { motorcycle: [], scooter: [] };
  for (const x of [-187.4, -181.4]) for (let z = 130; z <= 160; z += 1.05) {
    if ((x < -185 && z > 148 && z < 153) || (x > -185 && z > 141 && z < 149)) continue;
    const kind = random() < .4 ? 'scooter' : 'motorcycle';
    bays[kind].push({ x, z, yaw: Math.PI / 2 + (random() - .5) * .12, color: BIKE_COLOURS[Math.floor(random() * BIKE_COLOURS.length)] });
  }
  for (const [kind, list] of Object.entries(bays)) {
    const parts = [
      new THREE.BoxGeometry(.32, .25, .95).translate(0, .68, -.12),
      new THREE.BoxGeometry(.25, .1, .65).translate(0, .84, -.34),
      new THREE.BoxGeometry(.4, .08, .07).translate(0, 1.03, .45),
      new THREE.BoxGeometry(.07, .7, .07).rotateX(-.25).translate(0, .68, .51),
      ...[-.62, .62].map((z) => new THREE.CylinderGeometry(.28, .28, .1, 10).rotateZ(Math.PI / 2).translate(0, .28, z)),
    ];
    if (kind === 'scooter') parts.push(new THREE.BoxGeometry(.32, .5, .16).translate(0, .55, .35));
    for (const [i, part] of parts.entries()) {
      const color = new THREE.Color(i === 0 || i === 6 ? '#ffffff' : '#292a2b');
      const values = [];
      for (let j = 0; j < part.attributes.position.count; j++) values.push(color.r, color.g, color.b);
      part.setAttribute('color', new THREE.Float32BufferAttribute(values, 3));
    }
    const batch = new THREE.InstancedMesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .7, metalness: .12 }), list.length), at = new THREE.Object3D();
    list.forEach((bike, i) => {
      at.position.set(bike.x, .05, bike.z); at.rotation.set(0, bike.yaw, -.1); at.updateMatrix();
      batch.setMatrixAt(i, at.matrix);
      batch.setColorAt(i, new THREE.Color(bike.color));
    });
    batch.name = 'bike-yard-' + kind; batch.castShadow = q.tier !== 'low'; scene.add(batch);
  }
  for (const [x, z0, z1] of [[-187.4, 129, 147.8], [-187.4, 153, 161], [-181.4, 129, 140.8], [-181.4, 149, 161]]) {
    obbs.push({ x, z: (z0 + z1) / 2, hu: 1, hv: (z1 - z0) / 2, ux: 1, uz: 0, maxY: 1.2 });
  }
}

function fixtures(scene, obbs, lamps, q) {
  const stone = [], metal = [], lenses = [];
  for (const [x, z] of TREES) {
    stone.push(new THREE.CylinderGeometry(.7, .7, .3, 12, 1, true).translate(x, .15, z));
    obbs.push({ x, z, hu: .7, hv: .7, ux: 1, uz: 0, maxY: .3, surface: true });
  }
  for (const [x, z, h] of [[-189, 138, .8], [-180, 135, .8], [-189, 160, .8], [-177, 169.5, 4.8], [-112, 169.5, 4.8]]) {
    const tall = h > 1, radius = tall ? .35 : .22;
    metal.push(new THREE.CylinderGeometry(.035, .05, h, 8).translate(x, h / 2, z));
    metal.push(new THREE.ConeGeometry(radius, tall ? .12 : .15, 12).translate(x, h + .04, z));
    lenses.push(new THREE.CylinderGeometry(radius * .8, radius * .8, .08, 12).translate(x, h - .03, z));
    obbs.push({ x, z, hu: .08, hv: .08, ux: 1, uz: 0, maxY: h });
    if (tall) lamps.push({ x, y: h, z, kind: 'street' });
  }
  scene.add(mesh(mergeGeometries(stone), new THREE.MeshStandardMaterial({ color: '#a6a49a', roughness: 1, side: THREE.DoubleSide }), { name: 'bike-yard-planters' }));
  scene.add(mesh(mergeGeometries(metal), new THREE.MeshStandardMaterial({ color: '#52605a', roughness: .8 }), { name: 'bike-yard-lamps' }));
  if (q.tier !== 'low') scene.add(mesh(mergeGeometries(lenses), glowAtNight(new THREE.MeshStandardMaterial({ color: '#ece8d7', emissive: '#fff0cd' }), 3), { name: 'bike-yard-lenses', cast: false }));
}

export function buildBikeYard(scene, tex, q, { obbs, lamps }) {
  const { x0, x1, z0, z1 } = BIKE_YARD;
  const ground = new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, .051, (z0 + z1) / 2);
  const pos = ground.attributes.position, uv = ground.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / 2, pos.getZ(i) / 2);
  scene.add(mesh(ground, new THREE.MeshStandardMaterial({ map: tex.courtPavers ?? null, color: '#a9a398', roughness: 1, polygonOffset: true, polygonOffsetFactor: -5 }), { name: 'bike-yard-paving', cast: false }));
  fence(scene, obbs);
  bikes(scene, q, obbs);
  fixtures(scene, obbs, lamps, q);
}

export const plantBikeYard = () => ({
  trees: TREES.map(([x, z, s], i) => ({ x, z, s, rot: i * 2 })),
  trunks: TREES.map(([x, z]) => ({ x, z, r: .2 })),
  shrubs: [],
});
