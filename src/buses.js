import * as THREE from 'three';
import { BUS, BUS_LOT, LOT, SEC_COURT, treeBeds, SEC_CAR_WHEELS, busBays, secCars, secBikes, lotLocal, lotPoint } from './site.js';
import { coachMeshes, coachPosters, coachBoards } from './coach.js';
import { parkedRoutes } from './bus-routes.js';
import { parkVehicle, standMatrix, vehicleBox } from './vehicles.js';
import { NearbyDetail, vehicleReach } from './nearby.js';
import { makeCanvas, canvasTexture, valueNoise, rng } from './textures.js';

function contact(ctx, x, z, width, depth, opacity) {
  ctx.save();
  ctx.translate(x, z);
  ctx.scale(width, depth);
  const fade = ctx.createRadialGradient(0, 0, 0.22, 0, 0, 1);
  fade.addColorStop(0, 'rgba(29,21,16,' + opacity + ')');
  fade.addColorStop(1, 'rgba(29,21,16,0)');
  ctx.fillStyle = fade;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

// Everything on the ground here is drawn square to the bus rows, then turned with them.
function vehicleShadows(ctx, bays, wheels) {
  for (const { a: x, b: z, hu, hv } of bays) {
    for (const end of [-1, 1]) {
      contact(ctx, x, z + end * hv * 0.43, hu * 1.58, hv * 0.88, 0.9);
      for (const side of [-1, 1]) {
        contact(ctx, x + side * wheels.halfTrack, z + end * wheels.halfWheelbase, 0.48, 0.63, 0.94);
      }
    }
  }
}

function courtShadows() {
  const { a0: x0, a1: x1, b0: z0, b1: z1 } = SEC_COURT;
  const canvas = makeCanvas(256, 512);
  const ctx = canvas.getContext('2d');
  ctx.scale(canvas.width / (x1 - x0), canvas.height / (z1 - z0));
  ctx.translate(-x0, -z0);
  vehicleShadows(ctx, secCars, SEC_CAR_WHEELS);
  for (const { a: x, b: z } of secBikes) contact(ctx, x, z, 0.58, 1.4, 0.8);
  for (const { a: x, b: z } of treeBeds) contact(ctx, x, z, 5, 4, 0.42);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0),
    new THREE.MeshBasicMaterial({ map: canvasTexture(canvas, { repeat: false }), transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set((x0 + x1) / 2, 0.065, (z0 + z1) / 2);
  return shadow;
}

function sand() {
  const { a1: x1, b0: z0 } = BUS_LOT, outline = BUS_LOT.points.map(([x, z]) => lotLocal(x, z));
  const x0 = Math.min(...outline.map((p) => p.a)), z1 = Math.max(...outline.map((p) => p.b));
  const w = x1 - x0, d = z1 - z0;
  const canvas = makeCanvas(2048, 512);
  const ctx = canvas.getContext('2d');
  const noise = valueNoise(251);
  const random = rng(252);
  const pixels = ctx.createImageData(canvas.width, canvas.height);
  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      const i = (y * canvas.width + x) * 4;
      const grain = (random() - 0.5) * 16 + (noise(x / 9, y / 9, 256, 256) - 0.5) * 12;
      const shade = grain + (noise(x / 73, y / 55, 256, 256) - 0.5) * 34;
      pixels.data[i] = 180 + shade;
      pixels.data[i + 1] = 140 + shade;
      pixels.data[i + 2] = 102 + shade;
      pixels.data[i + 3] = 255;
    }
  }
  ctx.putImageData(pixels, 0, 0);
  ctx.scale(canvas.width / w, canvas.height / d);
  ctx.translate(-x0, -z0);
  // Faint paired wheel tracks turn from the aisle into individual bays.
  for (const { a: x, b: z, facing: dir } of busBays) {
    const turn = 9 + random() * 9;
    const run = 12 + random() * 5;
    for (const offset of [-0.95, 0.95]) {
      ctx.beginPath();
      ctx.moveTo(x + offset, z - dir * 4);
      ctx.quadraticCurveTo(x + offset, z + dir * run, x + turn, z + dir * (run - offset));
      ctx.strokeStyle = 'rgba(91,61,37,0.2)';
      ctx.lineWidth = 0.32;
      ctx.stroke();
      ctx.lineWidth = 0.12;
      ctx.strokeStyle = 'rgba(247,215,162,0.15)';
      ctx.stroke();
    }
  }
  // Broken parallel ruts in the centre, with coarser stones on the margins.
  for (let j = 0; j < 44; j++) {
    const x = 10 + random() * (x1 - 10);
    const z = (random() - 0.5) * 9;
    const span = 4 + random() * 21;
    const bend = random() * 2 - 1;
    for (const offset of [-0.93, 0.93]) {
      ctx.beginPath();
      ctx.moveTo(x, z + offset);
      ctx.quadraticCurveTo(x + span / 2, z + offset, x + span, z + offset + bend);
      ctx.lineWidth = 0.25;
      ctx.strokeStyle = 'rgba(87,55,35,0.1)';
      ctx.stroke();
    }
  }
  for (let i = 0; i < 3700; i++) {
    const x = x0 + random() * w, z = z0 + random() * d;
    const r = 0.04 + random() ** 5 * 0.19;
    ctx.fillStyle = random() < 0.7 ? 'rgba(76,53,39,0.26)' : 'rgba(247,219,178,0.48)';
    ctx.beginPath();
    ctx.ellipse(x, z, r, r * 0.53, random() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalCompositeOperation = 'destination-out';
  for (const [p, q] of BUS_LOT.worn) {
    const { a: ax, b: az } = lotLocal(p.x, p.z), { a: bx, b: bz } = lotLocal(q.x, q.z), steps = Math.hypot(bx - ax, bz - az) / .35;
    for (let k = 0; k <= steps; k++) {
      const x = ax + (bx - ax) * k / steps, z = az + (bz - az) * k / steps, r = .35 + random() ** 2 * 1.3 + noise(x * 4, z * 4, 256, 256) * .8;
      const bite = ctx.createRadialGradient(x, z, 0, x, z, r);
      bite.addColorStop(.35, 'rgba(0,0,0,.8)');
      bite.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = bite;
      ctx.fillRect(x - r, z - r, r * 2, r * 2);
    }
  }
  const geometry = new THREE.ShapeGeometry(new THREE.Shape(outline.map(({ a, b }) => new THREE.Vector2(a, -b))));
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) - x0) / w, (uv.getY(i) + z1) / d);
  geometry.rotateX(-Math.PI / 2).translate(0, BUS_LOT.y, 0);
  // A small repeating grain keeps close views sharp without a huge lot map.
  const size = 512;
  const grit = makeCanvas(size, size);
  const g = grit.getContext('2d');
  const grains = g.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const ripple = noise(x / 32, y / 16, 16, 32);
      const clump = noise(x / 4, y / 4, 128, 128);
      grains.data[i] = 110 + 55 * ripple + 52 * clump + 65 * random();
      grains.data[i + 3] = 255;
    }
  }
  g.putImageData(grains, 0, 0);
  for (let i = 0; i < 1200; i++) {
    const x = random() * size, y = random() * size;
    const r = 0.55 + random() ** 4 * 3.3;
    g.fillStyle = random() < 0.75 ? '#654535' : '#f8ecd4';
    g.beginPath();
    g.ellipse(x, y, r, r * 0.62, random() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  const gritMap = canvasTexture(grit, { srgb: false, aniso: 8 });
  gritMap.repeat.set(w / 5, d / 5);
  const lot = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
    map: canvasTexture(canvas, { repeat: false }), bumpMap: gritMap,
    bumpScale: 0.78, roughness: 1, transparent: true,
  }));
  // The same fine grain provides pigment and surface relief in direct sun.
  lot.material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      '#include <map_fragment>\n diffuseColor.rgb *= 0.19 + 1.01 * texture2D(bumpMap, vBumpMapUv).r;'
    );
  };
  lot.receiveShadow = true;
  return lot;
}

// The contact patches must leave the sand when a bus pulls away.
function coachShadows(places) {
  const canvas = makeCanvas(128, 256), ctx = canvas.getContext('2d');
  const { hu, hv } = busBays[0], width = hu * 3.2, depth = hv * 2.7;
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.scale(canvas.width / width, canvas.height / depth);
  vehicleShadows(ctx, [{ a: 0, b: 0, hu, hv }], BUS);
  const geometry = new THREE.PlaneGeometry(width, depth).rotateX(-Math.PI / 2).translate(0, BUS_LOT.y + 0.005, 0);
  const material = new THREE.MeshBasicMaterial({ map: canvasTexture(canvas, { repeat: false }), transparent: true, depthWrite: false });
  const mesh = new THREE.InstancedMesh(geometry, material, places.length);
  mesh.name = 'coach-shadows';
  mesh.renderOrder = 1;
  places.forEach(({ matrix }, i) => mesh.setMatrixAt(i, matrix));
  return mesh;
}

export function coachPlace(obbs, { x, z, heading, busIndex, color = new THREE.Color() }) {
  const spot = { x, y: 0, z, heading };
  const box = vehicleBox('bus', spot);
  if (busIndex !== undefined) box.busIndex = busIndex;
  obbs.push(box);
  return { ...spot, box, matrix: standMatrix('bus', spot).clone(), color };
}

export function parkCoaches(scene, places, name, detail) {
  const levels = detail.map((far) => ({ within: 26 * vehicleReach.value, meshes: coachMeshes(places.length, { far }) }));
  for (const { meshes } of levels) for (const m of meshes) {
    m.castShadow = m.userData.cast !== false;
    m.receiveShadow = true;
  }
  const set = new NearbyDetail(scene, levels, places, { name });
  places.forEach((place, i) => parkVehicle('bus', set, i, place));
}

export function addBusParking(scene, obbs) {
  const ground = new THREE.Group().add(sand(), courtShadows());
  ground.position.set(LOT.x, 0, LOT.z);
  ground.rotation.y = -LOT.turn;
  scene.add(ground);
  const places = busBays.map(({ x, z, facing }, busIndex) => {
    const heading = (facing > 0 ? Math.PI : 0) - LOT.turn;
    const fade = 0.9 + 0.1 * Math.sin(busIndex * 2.65);
    return coachPlace(obbs, { x, z, heading, busIndex, color: new THREE.Color(fade, fade, fade * 0.95) });
  });
  // Short sections, so the whole fleet is not drawn when only one end shows.
  const sections = new Map();
  places.forEach((place, i) => {
    const bay = busBays[i], key = Math.floor(bay.a / 42) * 2 + Number(bay.b > 0);
    if (!sections.has(key)) sections.set(key, []);
    sections.get(key).push(place);
  });
  for (const list of sections.values()) parkCoaches(scene, list, 'coach', [false, true]);
  if (places.length) scene.add(coachPosters(places), coachBoards(places, parkedRoutes(places.length)), coachShadows(places));
}

// On high quality, capture the aisle once for view-dependent reflections.
// The other presets use the existing sky environment.
let parking = null;
export function captureParking(renderer, scene, campus) {
  const target = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType });
  const camera = new THREE.CubeCamera(0.3, 4200, target);
  const spot = lotPoint(secCars[0].a, 0);
  camera.position.set(spot.x, 2.1, spot.z);
  camera.update(renderer, scene);
  for (const { material } of campus.children) {
    const intensity = material?.userData?.parkingReflection;
    if (!intensity) continue;
    material.envMap = target.texture;
    material.envMapIntensity = intensity;
    material.needsUpdate = true;
  }
  parking?.dispose();
  parking = target;
}
