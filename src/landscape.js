import { carMeshes } from './cars.js';
import { windTime } from './wind.js';
import { NearbyDetail, vehicleReach } from './nearby.js';
import { weather } from './weather.js';
import { parkVehicle, standMatrix, vehicleBox } from './vehicles.js';
import { buildLawn, TURF_TONE, WATERED_AT } from './lawn.js';
import { inFoodSite } from './food-sites.js';
import { campusDetails } from './grounds.js';
import { buildBenchPath } from './bench-path.js';
import { buildHostelRoad } from './hostel-road.js';
import { buildBrickHostel, BRICK_CARS } from './brick-hostel.js';
import { buildGreyTower } from './grey-tower.js';
import { buildSlopeFoot } from './slope-foot.js';
import { buildBenchGrove } from './bench-grove.js';
import { buildSouthHostel } from './south-hostel.js';
import { buildFrontWalk } from './front-walk.js';
import { buildNoyyal } from './noyyal.js';
import { BIKE_YARD, SHOP_CARS } from './nursing-site.js';
import { wornKerbs } from './worn-kerb.js';
import { buildNursingSide } from './nursing-side.js';
import { buildStarGarden } from './star-garden.js';
import { onStar } from './garden-site.js';
import { buildLakeRoad } from './lake-road.js';
import { buildHospital } from './hospital.js';
import { atTowerDoor } from './ahs.js';
import { campusFurniture } from './details.js';
import { buildContext } from './context.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rng } from './rng.js';
import { solarArray } from './ring.js';
import * as T from './textures.js';
import { MeshBuilder, ringSolid, prism, cap } from './geometry.js';
import { CLOCK } from './clock.js';
import { facadeMaterial, concreteMaterial, mesh, glowAtNight, finishAfterDay } from './materials.js';
import {
  RING, BLOCK, headOutline, ROADS, ROAD_W, JUNCTIONS, PARKING, PAVED, HOSPITAL, hospitalRoad, inHospital, MEDICAL, CONTEXT, BOUND, BANK, LOT, PALM_ISLAND, SOUTH_ROAD, SIDE_ROAD, FOOTPATH, FORK_END, southRoadPoint, inBusLot,
  blockToWorld, worldToBlock, onRoadsideWalk, contextObb, onRoad, onPaved, ringWingObb, secCars,
  WALK, WALK_BANDS, walkPoint, roadsideRoadEdge, onRoadsideApproach, besideHostelRoad, inNoyyalCourt, onNoyyalWay,
  PORCH_EXIT, roadEdgeAt, alongOutline, entranceBedOutline, inEntranceBed, onPorchDrive, porchDriveOutline, onLakeRoad, FRONT_ROAD, onFrontStrip,
} from './site.js';

function overlay(mat, units) {
  mat.polygonOffset = true;
  mat.polygonOffsetFactor = -units;
  mat.polygonOffsetUnits = -units * 2;
  return mat;
}

function worldUV(geo, scale) {
  const p = geo.attributes.position;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    uv[i * 2] = p.getX(i) / scale;
    uv[i * 2 + 1] = -p.getZ(i) / scale;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

function flatQuad(cx, cz, w, d, rot, y) {
  const g = new THREE.PlaneGeometry(w, d);
  g.rotateX(-Math.PI / 2);
  g.rotateY(rot);
  g.translate(cx, y, cz);
  return g;
}

// Filled when the surface photographs arrive.
export const groundPhotos = { soil: { value: null } };

function macroGround(mat, macro, size) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uMacro = { value: macro };
    sh.uniforms.uSoil = groundPhotos.soil;
    sh.vertexShader = 'varying vec2 vWorldXZ;\n' + sh.vertexShader.replace(
      '#include <project_vertex>',
      '#include <project_vertex>\nvWorldXZ = (modelMatrix * vec4(transformed, 1.0)).xz;',
    );
    sh.fragmentShader = 'uniform sampler2D uMacro, uSoil;\nvarying vec2 vWorldXZ;\n' + TURF_TONE + WATERED_AT + sh.fragmentShader.replace(
      '#include <map_fragment>',
      `#include <map_fragment>
      vec3 macro = texture2D(uMacro, vWorldXZ / ${size.toFixed(1)} + 0.5).rgb;
      vec3 macro2 = texture2D(uMacro, vWorldXZ / ${(size / 7).toFixed(1)}).rgb;
      vec3 second = texture2D(map, mat2(.47,.63,-.63,.47)*vMapUv).rgb;
      #ifndef PHOTO_GROUND
      diffuseColor.rgb = mix(diffuseColor.rgb,second,0.48) * mix(vec3(1.),macro*2.,.65) * mix(vec3(1.0), macro2 * 2.0, 0.28);
      #endif
      // The maintained palm lawns are greener than the dry perimeter plots.
      float lawn=wateredAt(vWorldXZ);
      #ifdef PHOTO_GROUND
        // Watered lawn along the avenue and on the palm island. Elsewhere the grass dries out and bare soil shows through.
        float worn = macro.r - macro.g * .84 + (macro2.r - .47) * .5;
        float height = dot(second, vec3(.33));
        float bare = smoothstep(.02, .16, worn - height * .25 - lawn * .6 + .03);
        vec3 soil = mix(texture2D(uSoil, vWorldXZ / 3.1).rgb, texture2D(uSoil, mat2(.8,.6,-.6,.8) * vWorldXZ / 7.3).rgb, .45);
        vec3 turf = mix(diffuseColor.rgb, second, .4) * mix(vec3(1.16, 1.02, .92), vec3(.94, 1.04, .9), lawn) * (.72 + macro2.g * .56);
        diffuseColor.rgb = mix(turfTone(turf, vWorldXZ, worn - lawn * .3, lawn), soil, bare);
      #else
        diffuseColor.rgb *= mix(vec3(1.),vec3(.51,1.16,.44),lawn);
      #endif`,
    );
  };
  mat.customProgramCacheKey = () => 'macroGround';
  return mat;
}

function aoDecal(scene, q) {
  const x0 = BOUND.minX - 20;
  const z0 = BOUND.minZ - 20;
  const w = BOUND.maxX - BOUND.minX + 40;
  const d = BOUND.maxZ - BOUND.minZ + 40;
  const S = q.tier === 'low' ? 1024 : 2048;
  const k = S / Math.max(w, d);
  const c = T.makeCanvas(S, S);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, S, S);
  const off = S * 2;
  ctx.shadowColor = '#fff';
  ctx.shadowOffsetX = off;
  ctx.fillStyle = '#fff';
  const P = (x, z) => [(x - x0) * k - off, (z - z0) * k];
  const poly = (pts, blur) => {
    ctx.shadowBlur = blur * k;
    ctx.beginPath();
    pts.forEach(([x, z], i) => (i ? ctx.lineTo(...P(x, z)) : ctx.moveTo(...P(x, z))));
    ctx.closePath();
    ctx.fill();
  };
  const sector = (r0, r1, a0, a1, blur) => {
    const pts = [];
    const n = 120;
    for (let i = 0; i <= n; i++) {
      const a = a0 + ((a1 - a0) * i) / n;
      pts.push([Math.sin(a) * r1, Math.cos(a) * r1]);
    }
    for (let i = n; i >= 0; i--) {
      const a = a0 + ((a1 - a0) * i) / n;
      pts.push([Math.sin(a) * r0, Math.cos(a) * r0]);
    }
    poly(pts, blur);
  };
  const { drum, head } = BLOCK, groundFloor = [head.root, head.tip, head.notch];
  for (let i = 0; i <= 24; i++) {
    const a = (1 - i / 12) * 1.2;
    groundFloor.push([drum.u + drum.entryR * Math.cos(a), drum.v + drum.entryR * Math.sin(a)]);
  }
  groundFloor.push(...[head.notch, head.tip, head.root].map(([u, v]) => [u, -v]));
  for (let pass = 0; pass < 2; pass++) {
    const blur = pass ? 1.2 : 4;
    sector(RING.rIn - 0.3, RING.rWall + 0.4, -RING.half, RING.half, blur);
    for (const th of RING.wings) {
      const o = ringWingObb(th, RING.wingSteps[0][0], RING.wingSteps[2][1]);
      const vx = -o.uz;
      const vz = o.ux;
      poly([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [o.x + o.ux * o.hu * a + vx * o.hv * b, o.z + o.uz * o.hu * a + vz * o.hv * b]), blur);
    }
    for (const w of BLOCK.wings) poly([[w.u0, w.v0], [w.u1, w.v0], [w.u1, w.v1], [w.u0, w.v1]].map(([u, v]) => { const p = blockToWorld(u, v); return [p.x, p.z]; }), blur);
    // The porch stands open, so only the recessed ground floor darkens the drive.
    poly(groundFloor.map(([u, v]) => { const p = blockToWorld(u, v); return [p.x, p.z]; }), blur);
    for (const b of CONTEXT) {
      if (b.gone) continue;
      const o = contextObb(b);
      poly([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, bb]) => [o.x + o.ux * o.hu * a - o.uz * o.hv * bb, o.z + o.uz * o.hu * a + o.ux * o.hv * bb]), blur);
    }
    for (const m of HOSPITAL.masses) poly(m.pts, blur);
    for (const pts of [...MEDICAL.wings, MEDICAL.front.outline, MEDICAL.hall, MEDICAL.annex]) poly(pts, blur);
  }
  const t = T.canvasTexture(c, { srgb: false, repeat: false });
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  const geo = flatQuad(x0 + w / 2, z0 + d / 2, w, d, 0, 0.09);
  const scaleU = w / Math.max(w, d);
  const scaleV = d / Math.max(w, d);
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * scaleU, 1 - (1 - uv.getY(i)) * scaleV);
  const mat = overlay(new THREE.MeshBasicMaterial({ color: '#0f1408', alphaMap: t, transparent: true, opacity: 0.62, depthWrite: false }), 8);
  const m = new THREE.Mesh(geo, mat);
  m.renderOrder = 2;
  m.name = 'contact-shadow';
  scene.add(m);
}

function roadMeshes(scene, tex, kerbZones) {
  const roadMat = weather(overlay(new THREE.MeshStandardMaterial({ map: tex.road, roughness: 0.92 }), 3));
  const geos = [];
  const drives = [];
  for (const road of ROADS.map(hospitalRoad)) {
    if (road === FRONT_ROAD) continue; // front-walk.js lays it in pale concrete.
    const group = road.campus || road === ROADS[3] ? drives : geos;
    if (road.kind === 'line') {
      const len = Math.hypot(road.b.x - road.a.x, road.b.z - road.a.z);
      const g = new THREE.PlaneGeometry(ROAD_W, len);
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i), (uv.getY(i) * len) / 16);
      g.rotateX(-Math.PI / 2);
      g.rotateY(Math.atan2(road.b.x - road.a.x, road.b.z - road.a.z));
      g.translate((road.a.x + road.b.x) / 2, 0.03, (road.a.z + road.b.z) / 2);
      group.push(g);
    } else {
      const seg = 140;
      const pos = [];
      const uvs = [];
      const idx = [];
      const len = 2 * road.half * road.R;
      for (let i = 0; i <= seg; i++) {
        const a = road.mid - road.half + (2 * road.half * i) / seg;
        for (const [rad, u] of [[road.R + ROAD_W / 2, 0], [road.R - ROAD_W / 2, 1]]) {
          pos.push(road.x + Math.sin(a) * rad, 0.03, road.z + Math.cos(a) * rad);
          uvs.push(u, ((i / seg) * len) / 16);
        }
        if (i < seg) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      group.push(g.toNonIndexed());
    }
  }
  const roads = new THREE.Mesh(mergeGeometries(geos.map((g) => (g.index ? g.toNonIndexed() : g))), roadMat);
  roads.receiveShadow = true;
  roads.name = 'roads';
  scene.add(roads);
  tex.drive = tex.grass.clone();
  tex.drive.source = new THREE.TextureSource(T.driveGrain());
  tex.drive.needsUpdate = true;
  const driveSurface = new THREE.MeshStandardMaterial({ map: tex.drive, roughness: 0.94 });
  const driveGeometry = mergeGeometries(drives.map(g=>worldUV(g.index?g.toNonIndexed():g,6)));
  const driveway = new THREE.Mesh(driveGeometry, weather(overlay(driveSurface,3.5)));
  driveway.receiveShadow = true;
  scene.add(driveway);

  // The December walk frames show a lighter surface beside these benches.
  const paleConcrete = () => {
    const mat = concreteMaterial(tex, '#e8e0cf');
    mat.emissive.set('#8d8678');
    mat.emissiveIntensity = .7;
    return mat;
  };
  const approach = new THREE.Mesh(worldUV(roadsideApproachGeometry().toNonIndexed(), 6), overlay(paleConcrete(), 4));
  approach.receiveShadow = true;
  approach.name = 'bench-road-concrete';
  scene.add(approach);
  // The same light floor runs on under the porch roof (104623, 18 to 42 s). It has no slope
  // bias, which would lift it through the entrance steps.
  const porch = new THREE.Mesh(worldUV(porchDriveGeometry(), 6), paleConcrete());
  porch.receiveShadow = true;
  porch.name = 'porch-drive';
  scene.add(porch);

  const plain = tex.junction = tex.road.clone();
  plain.repeat.set(0.07, 0.2);
  plain.offset.set(0.1, 0);
  plain.needsUpdate = true;
  const patchMat = overlay(new THREE.MeshStandardMaterial({ map: plain, roughness: 0.92 }), 5);
  // The clock circle and both roads into it are one pale surface.
  const patches = JUNCTIONS.filter((j) => Math.hypot(j.x - CLOCK.x, j.z - CLOCK.z) > 13).map((j) => flatQuad(j.x, j.z, ROAD_W + 3.2, ROAD_W + 3.2, j.dir, 0.035));
  const pm = new THREE.Mesh(mergeGeometries(patches), patchMat);
  pm.receiveShadow = true;
  scene.add(pm);

  const kerbs = [];
  const near = (x, z) => JUNCTIONS.some((j) => Math.hypot(x - j.x, z - j.z) < ROAD_W);
  const walkKerb = (x, z) => { const l = worldToBlock(x, z); return onRoadsideWalk(l.u, l.v, .4); };
  const addKerb = (x, z, rot, road, i) => {
    const l = worldToBlock(x, z);
    if (inEntranceBed(l.u, l.v, .5)) return; // The island has its own closed kerb.
    if (x>70 && x<82 && Math.abs(z+112)<1) return;
    if (near(x, z) || onRoad(x, z, -0.3, road) || onPaved(x, z, 0.4) || inBusLot(x, z, .5) || walkKerb(x, z) || onRoadsideApproach(x, z) || onParkingEdge(x, z) || besideHostelRoad(x, z) || inNoyyalCourt(x, z, .3) || onNoyyalWay(x, z, .3) || onStar(x, z, .4) || onLakeRoad(x, z, .3) || onFrontStrip(x, z) || inHospital(x, z) || atTowerDoor(x, z)) return;
    const yardKerb = x >= 66 && x <= 112 && z >= -120 && z <= -75;
    kerbs.push({ x, z, rot, c: i % 2 ? (yardKerb || road.campus || road===ROADS[3] ? '#f8bf30' : '#efede6') : '#1c1d1e' });
  };
  for (const road of ROADS.map(hospitalRoad)) {
    if (road === FRONT_ROAD) continue;
    if (road.kind === 'line') {
      const len = Math.hypot(road.b.x - road.a.x, road.b.z - road.a.z);
      const dx = (road.b.x - road.a.x) / len;
      const dz = (road.b.z - road.a.z) / len;
      const rot = Math.atan2(dx, dz) + Math.PI / 2;
      for (let s = 0.5, i = 0; s < len; s += 1, i++) {
        for (const sgn of [-1, 1]) addKerb(road.a.x + dx * s + dz * (ROAD_W / 2 + 0.12) * sgn, road.a.z + dz * s - dx * (ROAD_W / 2 + 0.12) * sgn, rot, road, i);
      }
    } else {
      for (const rad of [road.R - ROAD_W / 2 - 0.12, road.R + ROAD_W / 2 + 0.12]) {
        const n = Math.round(2 * road.half * rad);
        for (let i = 0; i < n; i++) {
          const a = road.mid - road.half + (2 * road.half * (i + 0.5)) / n;
          addKerb(road.x + Math.sin(a) * rad, road.z + Math.cos(a) * rad, a, road, i);
        }
      }
    }
  }
  const exitFrom = BLOCK.head.end[0] + 1.3;
  const exitKerb = Array.from({ length: Math.floor(roadEdgeAt(PORCH_EXIT) - exitFrom + .5) }, (_, i) => ({ u: exitFrom + i, v: PORCH_EXIT + .12, h: 0 }));
  for (const line of [alongOutline(entranceBedOutline(), 1), exitKerb]) line.forEach(({ u, v, h }, i) => {
    kerbs.push({ ...blockToWorld(u, v), rot: -BLOCK.a - h, c: i % 2 ? '#f8bf30' : '#1c1d1e' });
  });
  alongOutline(PALM_ISLAND.points, 1).forEach(({ u, v, h }, i) => kerbs.push({ x: u, z: v, rot: -h, c: i % 2 ? '#f8bf30' : '#1c1d1e' }));
  // Far side of the south road, from the avenue to where the buses drive in.
  const { a, b, w } = SOUTH_ROAD, length = Math.hypot(b.x - a.x, b.z - a.z), side = w / 2 + .12;
  for (let s = Math.hypot(FORK_END.x - southRoadPoint(0, w / 2).x, FORK_END.z - southRoadPoint(0, w / 2).z) - .5, i = 0; s > FOOTPATH.from; s--, i++) {
    const p = southRoadPoint(s, side);
    kerbs.push({ ...p, rot: -Math.atan2(b.z - a.z, b.x - a.x), c: i % 2 ? '#f8bf30' : '#1c1d1e' });
  }
  // The side road has plain pale kerbs (R04). The wall side is open along the sand.
  for (const [k, line] of SIDE_ROAD.sides.entries()) for (const { x: px, z: pz, dx, dz } of line) {
    const out = k ? -.12 : .12, x = px - dz * out, z = pz + dx * out, l = worldToBlock(x, z);
    if (onPorchDrive(l.u, l.v, .6) || onRoad(x, z, .4) || inBusLot(x, z, .8)) continue;
    kerbs.push({ x, z, rot: -Math.atan2(dz, dx), c: '#b9b3a3' });
  }
  // The painted stones of the front road beside the bench walk are worn (night photos of December 2026).
  const isWorn = (k) => k.x < -107 && k.z > 97 && k.z < 107, bright = kerbs.filter((k) => !isWorn(k));
  wornKerbs(scene, kerbs.filter(isWorn).map((k) => ({ x: k.x, z: k.z, yaw: k.rot, dark: k.c === '#1c1d1e' })), 'front-road-kerbs');
  const km = new THREE.InstancedMesh(new THREE.BoxGeometry(0.98, 0.2, 0.24), new THREE.MeshStandardMaterial({ roughness: 0.8 }), bright.length);
  const m4 = new THREE.Matrix4();
  const qq = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const one = new THREE.Vector3(1, 1, 1);
  const col = new THREE.Color();
  bright.forEach((k, i) => {
    qq.setFromAxisAngle(up, k.rot);
    km.setMatrixAt(i, m4.compose(new THREE.Vector3(k.x, 0.1, k.z), qq, one));
    km.setColorAt(i, col.set(k.c));
  });
  kerbs.forEach((k) => {
    kerbZones.push({ x: k.x, z: k.z, hu: 0.49, hv: 0.12, ux: Math.cos(k.rot), uz: -Math.sin(k.rot), maxY: 0.2 });
  });
  km.receiveShadow = true;
  km.computeBoundingSphere();
  scene.add(km);
  return kerbs.length;
}

export function roadsideApproachGeometry() {
  const positions = [], uv = [], indices = [];
  const count = Math.ceil(WALK.end / .5);
  for (let i = 0; i <= count; i++) {
    const s = WALK.end * i / count;
    // Runs a little under the road, so no lawn shows between them.
    for (const w of [WALK_BANDS.kerb[1] - .02, roadsideRoadEdge(s) + .35]) {
      const p = walkPoint(s, w), c = blockToWorld(p.u, p.v);
      positions.push(c.x, .031, c.z);
      uv.push(w / 8, s / 16);
    }
    if (i < count) {
      const a = i * 2;
      indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

export function porchDriveGeometry() {
  const world = (points) => points.map(([u, v]) => { const p = blockToWorld(u, v); return new THREE.Vector2(p.x, -p.z); });
  const shape = new THREE.Shape(world(porchDriveOutline()));
  shape.holes.push(new THREE.Path(world(entranceBedOutline())));
  return new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2).translate(0, .05, 0);
}

function stripToBasics(g) {
  const n = new THREE.BufferGeometry();
  for (const a of ['position', 'normal', 'uv']) n.setAttribute(a, g.attributes[a]);
  return n;
}

const onParkingEdge = (x, z) => x > PARKING.x0 - 0.5 && x < PARKING.x1 + 0.5 && z > PARKING.z0 - 1.5 && z < PARKING.z0 + 2;

function pavedMeshes(scene, tex) {
  const base = { map: tex.paving.map, bumpMap: tex.paving.bump, bumpScale: .18, roughness: 0.92 };
  const grey = overlay(new THREE.MeshStandardMaterial({ ...base }), 4);
  const red = overlay(new THREE.MeshStandardMaterial({ ...base, color: '#d79c86' }), 6);
  const sets = { grey: [], red: [], block: [] };
  for (const s of PAVED) {
    if(s.surface)continue; // The grounds supply these smooth surfaces.
    let g;
    if (s.kind === 'rect') g = flatQuad((s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2, s.x1 - s.x0, s.z1 - s.z0, 0, 0.05);
    else if (s.kind === 'disc') g = new THREE.CircleGeometry(s.r, 48).rotateX(-Math.PI / 2).translate(s.x, 0.05, s.z);
    else if (s.kind === 'annulus') {
      const b = ringSolid({ rIn: s.r0, rOut: s.r1, y0: 0.05, y1: 0.05, faces: 't', th0: s.mid - s.half, th1: s.mid + s.half, su: 1 });
      g = b.build();
    } else if (s.kind === 'strip') {
      const dx = s.b.x - s.a.x, dz = s.b.z - s.a.z;
      g = flatQuad((s.a.x + s.b.x) / 2, (s.a.z + s.b.z) / 2, s.w, Math.hypot(dx, dz), Math.atan2(dx, dz), 0.05);
    } else if (s.kind === 'block') {
      const c = blockToWorld((s.u0 + s.u1) / 2, (s.v0 + s.v1) / 2);
      g = flatQuad(c.x, c.z, s.u1 - s.u0, s.v1 - s.v0, -BLOCK.a, 0.05);
    } else if (s.kind === 'area') {
      g = new THREE.ShapeGeometry(new THREE.Shape(s.points.map(([x, z]) => new THREE.Vector2(x, -z)))).rotateX(-Math.PI / 2).translate(0, 0.05, 0);
    }
    worldUV(g, 2.9);
    if (g.index) g = g.toNonIndexed();
    // No slope bias under the college. It can lift the ground through steps and flower beds.
    const surface = s.kind === 'block' ? 'block' : s.tint === 'red' ? 'red' : 'grey';
    sets[surface].push(g);
  }
  for (const [k, mat] of [['grey', grey], ['red', red], ['block', new THREE.MeshStandardMaterial(base)]]) {
    const m = new THREE.Mesh(mergeGeometries(sets[k].map(stripToBasics)), mat);
    m.receiveShadow = true;
    m.name = `paving-${k}`;
    scene.add(m);
  }
}

function parking(scene, tex) {
  const P = PARKING;
  const w = P.x1 - P.x0;
  const d = P.z1 - P.z0;
  const ppm = 8;
  const c = T.makeCanvas(Math.round(w * ppm), Math.round(d * ppm));
  const ctx = c.getContext('2d');
  const n = rng(9);
  ctx.fillStyle = '#4a4b4d';
  ctx.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < 26000; i++) {
    ctx.fillStyle = n() < 0.5 ? 'rgba(160,158,150,0.35)' : 'rgba(20,20,22,0.35)';
    ctx.fillRect(n() * c.width, n() * c.height, 1.2, 1.2);
  }
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = 'rgba(25,25,25,0.12)';
    ctx.beginPath();
    ctx.ellipse(n() * c.width, n() * c.height, 10 + n() * 40, 6 + n() * 20, n() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(236,234,226,0.85)';
  const stalls = [];
  for (const [za, zb] of P.rows) {
    for (let x = P.x0 + 2; x + 2.6 <= P.x1 - 2; x += 2.6) {
      if (inFoodSite(x + 1.3, (za + zb) / 2, 2.6)) continue;
      if (!onRoad(x + 1.3, (za + zb) / 2, 1.5)) ctx.fillRect((x - P.x0) * ppm, (za - P.z0) * ppm, 1.2, (zb - za) * ppm);
      stalls.push({ x: x + 1.3, z: (za + zb) / 2, facing: za < 115 || (za > 126 && za < 133) || (za > 145 && za < 152) ? 1 : -1 });
    }
  }
  ctx.fillStyle = '#6f8a4a';
  for (const z of P.islands) ctx.fillRect(0, (z - 1 - P.z0) * ppm, c.width, 2 * ppm);
  const t = T.canvasTexture(c, { repeat: false });
  const lot = new THREE.Mesh(flatQuad((P.x0 + P.x1) / 2, (P.z0 + P.z1) / 2, w, d, 0, 0.04), overlay(new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 }), 3));
  lot.receiveShadow = true;
  scene.add(lot);

  const r = rng(31);
  // The road south from the ring road crosses the lot as a clear aisle.
  const parked = stalls.filter(() => r() < 0.62).filter((s) => !onRoad(s.x, s.z, 1.5) && s.x > BIKE_YARD.x1 + 1.5);

  const random = rng(253);
  return [
    ...parkCars(scene, parked, r, { jitter: 0.2 }),
    // The court cars stand on the paving, which sits at 0.05 m like every PAVED surface.
    ...parkCars(scene, secCars, random, { y: 0.05 }),
  ];
}

export function parkCars(scene, parked, r, { y = 0, jitter = 0 }) {
  const palette = ['#f2f2ef', '#d9dadb', '#a8acb0', '#3a3d42', '#8c1f22', '#1f3a66', '#f2f2ef', '#c7c9cb', '#5c6168', '#efe9dc'];
  const boxes = [], places = { hatch: [], saloon: [] };
  parked.forEach((s, i) => {
    const kind = i % 3 === 1 ? 'hatch' : 'saloon', heading = (s.facing > 0 ? Math.PI : 0) + (r() - 0.5) * 0.06 - (s.turn ?? 0);
    const spot = { x: s.x + (r() - 0.5) * jitter, y, z: s.z, heading };
    // A spot may name its own colour. It still takes a draw, so the others keep theirs.
    const pick = palette[Math.floor(r() * palette.length)];
    places[kind].push({ ...spot, matrix: standMatrix(kind, spot).clone(), color: new THREE.Color(s.colour ?? pick) });
  });
  for (const kind of ['hatch', 'saloon']) {
    const list = places[kind], levels = [false, true].map((far) => ({ within: 24 * vehicleReach.value, meshes: carMeshes(list.length, kind === 'hatch', { far }) }));
    for (const { meshes } of levels) for (const m of meshes) m.castShadow = m.receiveShadow = true;
    const set = new NearbyDetail(scene, levels, list);
    list.forEach((spot, i) => {
      const box = vehicleBox(kind, spot);
      boxes.push(box);
      parkVehicle(kind, set, i, { ...spot, box });
    });
  }
  return boxes;
}

// The slim twin floodlights set into the entrance palm bed in reference 001.
function entranceLights(scene, obbs) {
  const steel = [], lenses = [], bulbs = [];
  // The first one stands behind the bench row, clear of the walk.
  for (const a of [-1,-.14,.32,.86]) {
    const p = blockToWorld(BLOCK.drum.u+32*Math.cos(a),32*Math.sin(a));
    const yaw = Math.PI/2 - BLOCK.a - a;
    steel.push(new THREE.CylinderGeometry(.052,.095,6.4,10).translate(p.x,3.2,p.z));
    steel.push(new THREE.CylinderGeometry(.16,.2,.43,10).translate(p.x,.22,p.z));
    const part = (w,h,d,x,y,z) => new THREE.BoxGeometry(w,h,d)
      .rotateX(.35).translate(x,y,z).rotateY(yaw).translate(p.x,0,p.z);
    steel.push(part(1.12,.075,.08,0,6.21,0));
    for (const x of [-.32,.32]) {
      steel.push(part(.46,.34,.14,x,6.45,0));
      lenses.push(part(.39,.26,.025,x,6.42,.07));
    }
    obbs.push({ ...p,hu:.17,hv:.17,ux:1,uz:0 });
    bulbs.push({ x:p.x, y:6.2, z:p.z, kind:'street' });
  }
  scene.add(mesh(mergeGeometries(steel), new THREE.MeshStandardMaterial({color:'#787b73',roughness:.66}),{name:'entrance-lighting'}));
  scene.add(mesh(mergeGeometries(lenses), glowAtNight(new THREE.MeshStandardMaterial({color:'#dedfd7',roughness:.48,emissive:'#fff1d8'}),12),{name:'lamp-lenses'}));
  return bulbs;
}

function addPond(scene, tex, obbs, polygons) {
  const outline = new THREE.Shape(BANK.map(([x,z]) => new THREE.Vector2(x,-z)));
  const plane = new THREE.ShapeGeometry(outline).rotateX(-Math.PI/2);
  worldUV(plane, 13);
  const ripples = tex.paving.bump.clone();
  ripples.repeat.set(0.45, 3);
  const water = new THREE.Mesh(plane, new THREE.MeshStandardMaterial({
    color: '#687e68', roughness: 0.24, metalness: 0.12, bumpMap: ripples, bumpScale: 0.05,
  }));
  // Away from midday the still water turns dark and mirrors the low sky.
  finishAfterDay(water.material, { color: '#3f5249', roughness: 0.05, metalness: 0, bumpScale: 0.012, envMapIntensity: 1.8 });
  water.position.y = .044;
  water.receiveShadow = true;
  scene.add(water);
  const edges = [];
  BANK.forEach(([x,z],i) => {
    const [xx,zz] = BANK[(i+1)%BANK.length];
    const length = Math.hypot(xx-x,zz-z);
    const cx = (x+xx)/2, cz = (z+zz)/2;
    const angle = Math.atan2(zz-z,xx-x);
    edges.push(new THREE.BoxGeometry(length+.22,.32,.65).rotateY(-angle).translate(cx,.08,cz));
    // Concrete pond bank (0.24 m tall, 0.65 m wide) is jumpable and walkable; water inside stays blocked.
    obbs.push({ x:cx,z:cz,hu:length/2+.12,hv:.33,ux:Math.cos(angle),uz:Math.sin(angle),maxY:.24,surface:true });
  });
  polygons.push({ points: BANK, inset: 0.33, noHeadHit: true });
  scene.add(mesh(mergeGeometries(edges),concreteMaterial(tex,'#ab9e83'),{name:'pond-bank'}));
}

export function buildLandscape(scene, tex, q) {
  const grassTex = tex.grass;
  grassTex.repeat.set(1, 1);
  const groundGeo = new THREE.PlaneGeometry(9000, 9000);
  groundGeo.rotateX(-Math.PI / 2);
  worldUV(groundGeo, 5);
  const macro = T.groundMacro();
  const ground = new THREE.Mesh(groundGeo, macroGround(new THREE.MeshStandardMaterial({ map: grassTex, color: '#c6f7c6', roughness: 0.97 }), macro, 900));
  ground.position.set((BOUND.minX + BOUND.maxX) / 2, 0, (BOUND.minZ + BOUND.maxZ) / 2);
  ground.receiveShadow = true;
  ground.name = 'ground';
  scene.add(ground);
  buildLawn(scene, grassTex, macro, 900, windTime, q);

  pavedMeshes(scene, tex);
  const kerbZones = [];
  const kerbCount = roadMeshes(scene, tex, kerbZones);
  const carBoxes = parking(scene, tex);
  const obbs = buildContext(scene, tex, q);
  const polygons = [];
  addPond(scene,tex,obbs,polygons);
  const lamps = [...entranceLights(scene,obbs), ...campusDetails(scene,obbs,tex,kerbZones,q)];
  buildBenchPath(scene,obbs,kerbZones);
  buildHostelRoad(scene, tex, q, obbs, kerbZones);
  buildSouthHostel(scene, tex, q);
  buildNoyyal(scene, tex, q, obbs, kerbZones);
  buildFrontWalk(scene, tex, q, obbs, kerbZones);
  lamps.push(...buildBrickHostel(scene, tex, q, obbs, kerbZones));
  buildGreyTower(scene, tex, q, obbs);
  const brickCars = [...parkCars(scene, BRICK_CARS, rng(6141), { y: .03 }), ...parkCars(scene, SHOP_CARS, rng(6142), { y: .036 })];
  lamps.push(...buildSlopeFoot(scene, q, obbs));
  buildBenchGrove(scene, tex, q, obbs);
  lamps.push(...buildStarGarden(scene, tex, q, obbs, kerbZones));
  lamps.push(...buildNursingSide(scene, tex, q, obbs, kerbZones));
  buildLakeRoad(scene, tex, q, obbs, kerbZones);
  buildHospital(scene, tex, q, polygons);
  const furniture = campusFurniture(scene, obbs);
  aoDecal(scene, q);

  return { colliders: { boxes: [], obbs: [...carBoxes, ...brickCars, ...obbs], polygons, kerbs: kerbZones }, kerbCount, furniture, lamps };
}
