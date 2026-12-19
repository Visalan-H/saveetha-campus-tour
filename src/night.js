import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ROADS, ROAD_W, SPAWN, BOUND, LOBBY, COLLEGE_ENTRY, AVENUE_START, AVENUE_LENGTH, avenuePoint, blockToWorld, onRoad, onPaved } from './site.js';
import { glowAtNight } from './materials.js';
import { rng } from './rng.js';

// Clear tropical night: deep blue zenith, a warm sodium glow from the city on
// the horizon, stars and a bright moon that also casts the night shadows.
export function buildNightSky() {
  const material = new THREE.ShaderMaterial({
    uniforms: { moonDir: { value: new THREE.Vector3(0, 1, 0) }, time: { value: 0 } },
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = (modelMatrix * vec4(position, 0.)).xyz;
        vec4 p = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.);
        gl_Position = p.xyww;
      }
    `,
    fragmentShader: `
      uniform vec3 moonDir;
      uniform float time;
      varying vec3 vDir;
      float hash(vec3 p) {
        p = fract(p * .3183099 + .1);
        p *= 17.;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }
      void main() {
        vec3 d = normalize(vDir);
        float h = max(d.y, 0.);
        vec3 col = mix(vec3(.022, .03, .055), vec3(.004, .007, .02), pow(h, .5));
        col += vec3(.05, .032, .022) * exp(-h * 9.);
        vec3 g = d * 260.;
        vec3 cell = floor(g);
        float s = hash(cell);
        float r = length(fract(g) - .5);
        float star = step(.985, s) * smoothstep(.42, .0, r) * smoothstep(.03, .25, h);
        float twinkle = .75 + .25 * sin(time * 1.7 + s * 300.);
        col += star * twinkle * (s - .985) * 160. * vec3(.85, .92, 1.);
        float m = dot(d, normalize(moonDir));
        col += vec3(1., .97, .9) * smoothstep(.99989, .99993, m) * 9.;
        col += vec3(.25, .3, .42) * pow(max(m, 0.), 400.) * .6 + vec3(.04, .05, .08) * pow(max(m, 0.), 12.);
        if (d.y < 0.) col = vec3(.026, .028, .04);
        gl_FragColor = vec4(col, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(3000, 48, 24), material);
  sky.name = 'night-sky';
  sky.frustumCulled = false;
  sky.isSky = true;
  sky.visible = false;
  return sky;
}

function pointsAlong(road, step) {
  const out = [];
  if (road.kind === 'line') {
    const len = Math.hypot(road.b.x - road.a.x, road.b.z - road.a.z);
    const dx = (road.b.x - road.a.x) / len, dz = (road.b.z - road.a.z) / len;
    for (let d = step / 2; d < len; d += step) out.push({ x: road.a.x + dx * d, z: road.a.z + dz * d, nx: -dz, nz: dx });
  } else {
    const len = 2 * road.half * road.R;
    for (let d = step / 2; d < len; d += step) {
      const a = road.mid - road.half + d / road.R;
      out.push({ x: road.x + Math.sin(a) * road.R, z: road.z + Math.cos(a) * road.R, nx: Math.sin(a), nz: Math.cos(a) });
    }
  }
  return out;
}

function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  // Close to inverse-square falloff from a lamp 7.6 m up, softened at the rim.
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    const k = Math.round(255 * (1 / (1 + (t * 3.2) ** 2) - 0.088 * t));
    g.addColorStop(t, `rgb(${k},${k},${k})`);
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

const POLE_H = 7.6;

// LED street lamps along every road, alternating sides, with a soft pool of
// light on the paving below each one. Lamp spacing and fittings are typical
// campus roads, not surveyed. `blocked(x, z)` rejects spots inside buildings.
export function buildStreetLights(blocked) {
  const r = rng(907);
  const lamps = [];
  // The palm avenue is paving rather than a road, but it is lit like one.
  const avenue = { kind: 'line', a: AVENUE_START, b: avenuePoint(AVENUE_LENGTH), campus: true };
  for (const road of [avenue, ...ROADS]) {
    pointsAlong(road, road.campus ? 24 : 30).forEach((p, i) => {
      const side = i % 2 ? 1 : -1;
      const off = ROAD_W / 2 + 0.8;
      const x = p.x + p.nx * off * side, z = p.z + p.nz * off * side;
      if (x < BOUND.minX + 4 || x > BOUND.maxX - 4 || z < BOUND.minZ + 4 || z > BOUND.maxZ - 4) return;
      // Poles stand on the verge, never on a road or a walkway.
      if (onRoad(x, z, 0.3) || onPaved(x, z, 0.5)) return;
      if (lamps.some((l) => Math.hypot(l.x - x, l.z - z) < 12)) return;
      if (Object.values(SPAWN).some((s) => Math.hypot(s.x - x, s.z - z) < 3)) return;
      if (blocked(x, z)) return;
      lamps.push({ x, z, yaw: Math.atan2(-p.nx * side, -p.nz * side) });
    });
  }

  const pole = mergeGeometries([
    new THREE.CylinderGeometry(0.06, 0.1, POLE_H, 8).translate(0, POLE_H / 2, 0),
    new THREE.CylinderGeometry(0.17, 0.2, 0.5, 8).translate(0, 0.25, 0),
    new THREE.BoxGeometry(0.07, 0.07, 1.5).translate(0, POLE_H - 0.05, 0.72),
    new THREE.BoxGeometry(0.34, 0.1, 0.62).translate(0, POLE_H - 0.06, 1.42),
  ]);
  const lens = new THREE.BoxGeometry(0.28, 0.02, 0.52).translate(0, POLE_H - 0.12, 1.42);
  const steel = new THREE.MeshStandardMaterial({ color: '#7b7f7c', roughness: 0.55, metalness: 0.6 });
  const led = glowAtNight(new THREE.MeshStandardMaterial({ color: '#f4f2ea', emissive: '#fff3df', roughness: 0.4 }), 14);
  const poolMat = new THREE.MeshBasicMaterial({
    color: '#ffd7a6', alphaMap: glowTexture(), transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -12, polygonOffsetUnits: -24,
  });
  const poolGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

  const group = new THREE.Group();
  group.name = 'street-lights';
  const poles = new THREE.InstancedMesh(pole, steel, lamps.length);
  const lenses = new THREE.InstancedMesh(lens, led, lamps.length);
  const pools = new THREE.InstancedMesh(poolGeo, poolMat, lamps.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const one = new THREE.Vector3(1, 1, 1);
  const bulbs = [];
  lamps.forEach((l, i) => {
    q.setFromAxisAngle(up, l.yaw);
    m.compose(new THREE.Vector3(l.x, 0, l.z), q, one);
    poles.setMatrixAt(i, m);
    lenses.setMatrixAt(i, m);
    const bx = l.x + Math.sin(l.yaw) * 1.42, bz = l.z + Math.cos(l.yaw) * 1.42;
    const size = 11 + r() * 2;
    m.compose(new THREE.Vector3(bx, 0.07, bz), q, new THREE.Vector3(size, 1, size));
    pools.setMatrixAt(i, m);
    bulbs.push({ x: bx, y: POLE_H - 0.4, z: bz, kind: 'street' });
  });
  poles.castShadow = true;
  poles.receiveShadow = true;
  pools.renderOrder = 3;
  pools.frustumCulled = false;
  group.add(poles, lenses, pools);
  return {
    group,
    bulbs,
    circles: lamps.map((l) => ({ x: l.x, z: l.z, r: 0.22 })),
    setLevel(level) {
      poolMat.opacity = 0.34 * level;
      pools.visible = level > 0;
    },
  };
}

// Ceiling panels in the lobby and corridor, as positions for the light pool.
export function interiorBulbs() {
  const out = [];
  for (const u of [43.5, 47.5, 51]) for (const v of [-5, 0, 5]) out.push({ ...blockToWorld(u, v), y: LOBBY.ceiling - 0.3, kind: 'room' });
  for (let u = 25.5; u < 41; u += 3.6) out.push({ ...blockToWorld(u, 0), y: LOBBY.corridor.ceiling - 0.25, kind: 'room' });
  // Downlights under the entrance canopy, over the steps.
  for (const v of [-6, 6]) out.push({ ...blockToWorld(COLLEGE_ENTRY.originU + 3.2, v), y: 4.6, kind: 'porch' });
  return out;
}

const KINDS = {
  street: { color: '#ffe2bd', intensity: 70, distance: 26 },
  room: { color: '#f3f6ff', intensity: 30, distance: 14 },
  porch: { color: '#ffe4c4', intensity: 14, distance: 12 },
};

// A fixed handful of real point lights follows the viewer: each one moves to
// one of the nearest bulbs, so the shader cost stays constant while every lamp
// close to the camera lights walls, trees and people's faces properly.
export function createLightPool(scene, count) {
  const lights = [];
  for (let i = 0; i < count; i++) {
    const light = new THREE.PointLight('#ffffff', 0, 20, 2);
    light.name = 'pool-light';
    scene.add(light);
    lights.push(light);
  }
  let anchors = [];
  let level = { street: 0, room: 0 };
  const last = new THREE.Vector3(1e9, 0, 0);
  return {
    count,
    setAnchors(list, levels) {
      anchors = list;
      level = levels;
      last.set(1e9, 0, 0);
    },
    update(focus) {
      if (!count || focus.distanceToSquared(last) < 9) return;
      last.copy(focus);
      const near = anchors
        .map((a) => ({ a, d: (a.x - focus.x) ** 2 + (a.z - focus.z) ** 2 + (a.y - focus.y) ** 2 * 0.25 }))
        .sort((p, q) => p.d - q.d);
      lights.forEach((light, i) => {
        const pick = near[i]?.a;
        const k = pick && KINDS[pick.kind];
        if (!k || !level[pick.kind]) {
          light.intensity = 0;
          return;
        }
        light.position.set(pick.x, pick.y, pick.z);
        light.color.set(k.color);
        light.distance = k.distance;
        light.intensity = k.intensity * level[pick.kind];
      });
    },
  };
}
