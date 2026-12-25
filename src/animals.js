import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SPAWN, blockToWorld, onRoad, pavingRise } from './site.js';
import { inFoodSite, treePoint } from './food-sites.js';
import { canStand } from './stand.js';
import { floorAt } from './walk.js';
import { rng } from './rng.js';

const DRAW_DISTANCE = 110;
const FLIGHT_SPEED = 7.5;
const HORN_REACH = 16;

// Illustrative wildlife near places people stop. These are not recorded sightings.
const FLOCKS = [
  blockToWorld(74, -5), { x: 0, z: -7 }, { x: 0, z: 93 }, { x: 143, z: -80 },
  { x: SPAWN.secFood.x, z: SPAWN.secFood.z }, { x: SPAWN.drumFood.x, z: SPAWN.drumFood.z }, { x: 50, z: 257 },
];
const SQUIRREL_STOPS = [SPAWN.block, SPAWN.canteenPath, SPAWN.court, SPAWN.grounds, SPAWN.treeCanteen, SPAWN.ring, SPAWN.clock, SPAWN.gallery];

// How close a walker gets before pigeons take off. Strolling past barely bothers them.
export const alarmDistance = (speed) => (speed > 4.5 ? 5 : speed > 0.4 ? 1.8 : 0.9);

const paint = (geometry, hex) => {
  const c = new THREE.Color(hex), count = geometry.attributes.position.count, colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) c.toArray(colors, i * 3);
  return geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
};
const ball = (x, y, z, sx, sy, sz, hex, detail = 8) => paint(new THREE.SphereGeometry(1, detail, Math.ceil(detail * 0.7)).scale(sx, sy, sz).translate(x, y, z), hex);

// All animals face -z, like the walker.
function pigeonGeometry() {
  const leg = (x) => paint(new THREE.CylinderGeometry(0.006, 0.006, 0.07, 4).translate(x, 0.035, 0.005), 0xb5524a);
  return mergeGeometries([
    ball(0, 0.125, 0.01, 0.062, 0.06, 0.12, 0x8d98a5), ball(0, 0.175, -0.095, 0.036, 0.05, 0.036, 0x4d6b66),
    ball(0, 0.222, -0.118, 0.03, 0.03, 0.034, 0x5d6875), ball(0, 0.12, 0.15, 0.036, 0.013, 0.07, 0x59626d),
    paint(new THREE.ConeGeometry(0.009, 0.03, 5).rotateX(-Math.PI / 2).translate(0, 0.217, -0.163), 0x2e2f31), leg(-0.025), leg(0.025),
  ]);
}

function wingGeometry(side) {
  const inner = paint(new THREE.SphereGeometry(1, 7, 5).scale(0.09, 0.011, 0.07).translate(side * 0.085, 0, 0), 0xa3adb8);
  const outer = paint(new THREE.SphereGeometry(1, 7, 5).scale(0.085, 0.008, 0.05).translate(side * 0.21, 0, 0.02), 0x4a525c);
  return mergeGeometries([inner, outer]);
}

// The Indian palm squirrel has three pale stripes down its back.
function squirrelGeometry() {
  const stripes = [-0.018, 0, 0.018].map((x) => ball(x, 0.093, 0.01, 0.005, 0.012, 0.07, 0xe9dcc0, 6));
  return mergeGeometries([
    ball(0, 0.06, 0.01, 0.034, 0.04, 0.085, 0x8a7355), ball(0, 0.083, -0.088, 0.025, 0.025, 0.035, 0x7d674b), ...stripes,
    ball(-0.015, 0.108, -0.078, 0.008, 0.01, 0.006, 0x6b573f, 5), ball(0.015, 0.108, -0.078, 0.008, 0.01, 0.006, 0x6b573f, 5),
    ball(0, 0.085, 0.13, 0.024, 0.026, 0.075, 0x9c8a70), ball(0, 0.115, 0.2, 0.02, 0.024, 0.05, 0xb4a68e),
    ...[[-0.025, -0.05], [0.025, -0.05], [-0.028, 0.06], [0.028, 0.06]].map(([x, z]) => ball(x, 0.018, z, 0.01, 0.02, 0.018, 0x6f5b41, 5)),
  ]);
}

const FUR = 0xb98a55, PALE = 0xe2cba4, NOSE = 0x2a211b;
function dogBody() {
  return mergeGeometries([
    ball(0, 0.15, 0.06, 0.145, 0.14, 0.3, FUR, 12), ball(0, 0.17, -0.18, 0.125, 0.135, 0.15, FUR, 10), ball(0, 0.1, -0.2, 0.1, 0.09, 0.13, PALE, 8),
    ball(0.11, 0.12, 0.25, 0.09, 0.12, 0.14, FUR, 9), ball(-0.11, 0.12, 0.25, 0.09, 0.12, 0.14, FUR, 9),
    ...[-1, 1].flatMap((s) => [ball(s * 0.08, 0.035, -0.38, 0.035, 0.033, 0.14, PALE, 7), ball(s * 0.17, 0.035, 0.16, 0.035, 0.033, 0.12, PALE, 7)]),
  ]);
}
function dogHead() {
  return mergeGeometries([
    ball(0, 0, -0.06, 0.088, 0.082, 0.1, FUR, 10), ball(0, -0.028, -0.165, 0.045, 0.04, 0.075, PALE, 8), ball(0, -0.008, -0.238, 0.018, 0.015, 0.014, NOSE, 6),
    ...[-1, 1].flatMap((s) => [ball(s * 0.086, 0.012, -0.03, 0.022, 0.068, 0.045, 0x7f5a35, 7), ball(s * 0.042, 0.026, -0.142, 0.011, 0.007, 0.007, NOSE, 5)]),
  ]);
}

// Dining courts have their own paving at the same height as the paths.
const groundAt = (x, z) => (inFoodSite(x, z) ? 0.055 : pavingRise(x, z));

function openSpot(world, x, z) {
  return floorAt(x, z) === 0 && canStand(x, z, 0, world);
}

function placeFlocks(world, count) {
  const r = rng(2026);
  return FLOCKS.map((centre) => {
    // Each flock moves between a few open landing places around its centre.
    const patches = [centre];
    for (let tries = 0; tries < 120 && patches.length < 4; tries++) {
      const a = r() * Math.PI * 2, d = 12 + r() * 10, p = { x: centre.x + Math.sin(a) * d, z: centre.z + Math.cos(a) * d };
      if (openSpot(world, p.x, p.z) && !onRoad(p.x, p.z)) patches.push(p);
    }
    const landing = (patch) => {
      for (let tries = 0; tries < 24; tries++) {
        const a = r() * Math.PI * 2, d = 0.4 + r() * 2.4, p = { x: patch.x + Math.sin(a) * d, z: patch.z + Math.cos(a) * d };
        if (openSpot(world, p.x, p.z)) return { ...p, y: groundAt(p.x, p.z) };
      }
      return null;
    };
    const birds = [];
    for (let i = 0; i < count; i++) {
      const spots = patches.map(landing);
      if (spots.every(Boolean)) birds.push({ spots, x: spots[0].x, y: spots[0].y, z: spots[0].z, yaw: r() * 6.28, clock: r() * 9, from: null, t: 0, delay: 0 });
    }
    return { centre, birds, patch: 0, patches: patches.length };
  }).filter((flock) => flock.birds.length && flock.patches > 1);
}

// Finds each squirrel a tree and reads its bark, so the trunks must stand already.
export function placeSquirrels(world, trees, q, bark = []) {
  const chosen = [], count = q.tier === 'low' ? 4 : 8;
  for (const stop of SQUIRREL_STOPS) {
    if (chosen.length >= count) break;
    const near = trees.filter((t) => !t.hidden && Math.hypot(t.x - stop.x, t.z - stop.z) < 32 && !chosen.some((c) => c.tree === t))
      .sort((a, b) => Math.hypot(a.x - stop.x, a.z - stop.z) - Math.hypot(b.x - stop.x, b.z - stop.z));
    for (const tree of near) {
      const facing = Math.atan2(stop.x - tree.x, stop.z - tree.z);
      const feed = [0, 0.7, -0.7, 1.4, -1.4].map((off) => ({ x: tree.x + Math.sin(facing + off) * 3, z: tree.z + Math.cos(facing + off) * 3 }))
        .find((p) => openSpot(world, p.x, p.z));
      if (!feed) continue;
      const out = Math.atan2(feed.x - tree.x, feed.z - tree.z);
      const profile = bark.length ? barkProfile(bark, tree, out) : BARK_HEIGHTS.map(() => 0.25);
      if (profile.length < 3 || Math.max(...profile) > 0.9) continue;
      const trunk = profile[0] + 0.03, climb = BARK_HEIGHTS[profile.length - 1];
      chosen.push({ tree, feed, out, trunk, profile, climb, rise: groundAt(feed.x, feed.z), base: { x: tree.x + Math.sin(out) * trunk, z: tree.z + Math.cos(out) * trunk }, state: 'feed', t: 0, clock: chosen.length * 1.7, rest: 0 });
      break;
    }
  }
  return chosen;
}

// Trunks lean and taper, so read the bark's distance from the tree centre at a few heights.
const BARK_HEIGHTS = [0.12, 0.7, 1.3, 1.9, 2.5];
function barkProfile(bark, tree, out) {
  const ray = new THREE.Raycaster(), from = new THREE.Vector3(), towards = new THREE.Vector3(-Math.sin(out), 0, -Math.cos(out)), profile = [];
  ray.far = 2.3;
  for (const y of BARK_HEIGHTS) {
    ray.set(from.set(tree.x + Math.sin(out) * 2.2, y, tree.z + Math.cos(out) * 2.2), towards);
    const hit = ray.intersectObjects(bark, false)[0];
    if (!hit) break;
    profile.push(2.2 - hit.distance);
  }
  return profile;
}

export function buildAnimals(world, q, placed) {
  const low = q.tier === 'low';
  const group = new THREE.Group();
  group.name = 'animals';
  const flocks = placeFlocks(world, low ? 5 : 9), squirrels = placed.map((s) => ({ ...s }));
  const birdTotal = flocks.reduce((n, f) => n + f.birds.length, 0);
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  const shade = new THREE.MeshBasicMaterial({ color: 0x1d241c, transparent: true, opacity: 0.26, depthWrite: false });
  const instanced = (geometry, count, mat = material) => {
    const mesh = new THREE.InstancedMesh(geometry, mat, Math.max(1, count));
    mesh.count = count;
    // Animals roam, so a bounding sphere measured once would be wrong.
    mesh.frustumCulled = false;
    group.add(mesh);
    return mesh;
  };
  const bodies = instanced(pigeonGeometry(), birdTotal);
  const wings = [instanced(wingGeometry(-1), birdTotal), instanced(wingGeometry(1), birdTotal)];
  const runners = instanced(squirrelGeometry(), squirrels.length);
  const shadows = instanced(new THREE.CircleGeometry(1, 12).rotateX(-Math.PI / 2), birdTotal + squirrels.length + 1, shade);

  const dogSpot = [[-6.2, 11.5], [6.2, 11.5], [-7.5, 8], [7.5, 8], [0, 15], [-9, 13]].map(([x, z]) => treePoint(x, z)).find((p) => openSpot(world, p.x, p.z));
  const dog = new THREE.Group(), dogHeadGroup = new THREE.Group(), dogTail = new THREE.Group();
  dog.name = 'campus-dog';
  const body = new THREE.Mesh(dogBody(), material), tail = new THREE.Mesh(ball(0, 0, 0.13, 0.026, 0.026, 0.15, FUR, 7), material);
  dogHeadGroup.add(new THREE.Mesh(dogHead(), material));
  dogTail.position.set(0, 0.13, 0.33);
  dogTail.add(tail);
  dog.add(body, dogHeadGroup, dogTail);
  dog.visible = Boolean(dogSpot);
  if (dogSpot) {
    dog.position.set(dogSpot.x, groundAt(dogSpot.x, dogSpot.z), dogSpot.z);
    dog.rotation.y = Math.atan2(dogSpot.x - SPAWN.treeCanteen.x, dogSpot.z - SPAWN.treeCanteen.z);
    // Low enough to jump over.
    world.circles.push({ x: dogSpot.x, z: dogSpot.z, r: 0.3, maxY: 0.32 });
  }
  group.add(dog);
  let awake = 0, delight = 0, clock = 0;

  const root = new THREE.Object3D(), wing = new THREE.Object3D(), spot = new THREE.Object3D(), result = new THREE.Matrix4();
  root.rotation.order = wing.rotation.order = 'YXZ';
  const shadow = (i, x, z, size, height) => {
    spot.position.set(x, 0.1, z);
    spot.scale.setScalar(size * Math.max(0, 1 - height / 3));
    spot.updateMatrix();
    shadows.setMatrixAt(i, spot.matrix);
  };

  function takeOff(flock, walker) {
    // Leave for the landing place farthest from whoever came running.
    let best = -1, far = -1;
    flock.birds[0].spots.forEach((s, i) => {
      const d = Math.hypot(s.x - walker.x, s.z - walker.z);
      if (i !== flock.patch && d > far) { far = d; best = i; }
    });
    flock.patch = best;
    for (const bird of flock.birds) {
      if (bird.from) continue;
      bird.from = { x: bird.x, z: bird.z };
      bird.t = 0;
      bird.delay = Math.hypot(bird.x - walker.x, bird.z - walker.z) * 0.05 + (bird.clock % 1) * 0.18;
    }
  }

  function stepBird(bird, goal, dt) {
    bird.clock += dt;
    if (!bird.from) return 0;
    if (bird.delay > 0) { bird.delay -= dt; return 0; }
    const dx = goal.x - bird.from.x, dz = goal.z - bird.from.z, length = Math.hypot(dx, dz) || 1;
    bird.t = Math.min(1, bird.t + (dt * FLIGHT_SPEED) / (length + 5));
    const k = bird.t * bird.t * (3 - 2 * bird.t);
    // Swing wide of the straight line so the flock spreads out in the air.
    const bow = Math.sin(k * Math.PI) * (1.5 + (bird.spots[0].x * 7 % 1) * 2.5);
    bird.x = bird.from.x + dx * k - (dz / length) * bow;
    bird.z = bird.from.z + dz * k + (dx / length) * bow;
    bird.y = Math.sin(Math.PI * Math.pow(bird.t, 0.75)) * (3.6 + (bird.clock % 1) * 0.02);
    bird.yaw = Math.atan2(-dx, -dz);
    if (bird.t >= 1) { bird.from = null; bird.y = goal.y; return 0; }
    return 1;
  }

  function drawBird(i, bird, flying) {
    const strut = flying ? 0 : Math.max(0, Math.sin(bird.clock * 0.7 + bird.spots[0].z)), peck = flying ? 0 : Math.max(0, Math.sin(bird.clock * 5.5)) * (strut > 0.35 ? 1 : 0);
    root.position.set(bird.x, bird.y, bird.z);
    root.rotation.set(flying ? 0.25 * Math.cos(bird.t * Math.PI) : -peck * 0.62, bird.yaw + (flying ? 0 : Math.sin(bird.clock * 0.23) * 0.9), 0);
    root.updateMatrix();
    bodies.setMatrixAt(i, root.matrix);
    const beat = Math.sin(bird.clock * 34) * 0.95 + 0.15;
    for (const [w, side] of [[wings[0], -1], [wings[1], 1]]) {
      wing.position.set(side * (flying ? 0.035 : 0.05), 0.15, flying ? 0 : -0.03);
      wing.rotation.set(0, flying ? 0 : -side * 1.42, flying ? side * beat : side * -0.25);
      wing.scale.setScalar(flying ? 1 : 0.72);
      wing.updateMatrix();
      w.setMatrixAt(i, result.multiplyMatrices(root.matrix, wing.matrix));
    }
    shadow(i, bird.x, bird.z, 0.13, bird.y);
  }

  function stepSquirrel(s, i, walker, dt) {
    s.clock += dt;
    const distance = walker ? Math.hypot(walker.x - s.feed.x, walker.z - s.feed.z) : 99;
    if (s.state === 'feed' && distance < 5 && walker.speed > 0.4) { s.state = 'flee'; s.t = 0; }
    const dash = 3 - s.trunk;
    if (s.state === 'flee') {
      s.t += dt * 5.5;
      if (s.t >= dash + s.climb) { s.state = 'hide'; s.t = dash + s.climb; s.rest = 5; }
    } else if (s.state === 'hide') {
      s.rest = distance < 8 ? 5 : s.rest - dt;
      if (s.rest <= 0) s.state = 'return';
    } else if (s.state === 'return') {
      s.t -= dt * 1.8;
      if (s.t <= 0) { s.state = 'feed'; s.t = 0; }
    }
    if (s.t <= dash) {
      const k = s.t / dash, moving = s.state === 'flee' || s.state === 'return';
      root.position.set(s.feed.x + (s.base.x - s.feed.x) * k, moving ? Math.abs(Math.sin(s.t * 7)) * 0.06 : s.rise * (1 - k), s.feed.z + (s.base.z - s.feed.z) * k);
      const nibble = moving ? 0 : 0.35 + Math.sin(s.clock * 9) * 0.04 * (Math.sin(s.clock * 0.8) > 0 ? 1 : 0);
      root.rotation.set(nibble, s.state === 'return' ? s.out + Math.PI : s.state === 'flee' ? s.out : s.out + 1.3 + Math.sin(s.clock * 0.4), 0);
    } else {
      // Belly to the bark, nose up on the way up and down on the way back.
      const height = s.t - dash;
      let i = 1;
      while (i < s.profile.length - 1 && BARK_HEIGHTS[i] < height) i++;
      const k = Math.min(1, Math.max(0, (height - BARK_HEIGHTS[i - 1]) / (BARK_HEIGHTS[i] - BARK_HEIGHTS[i - 1])));
      const off = s.profile[i - 1] + (s.profile[i] - s.profile[i - 1]) * k + 0.02;
      root.position.set(s.tree.x + Math.sin(s.out) * off, height + 0.1, s.tree.z + Math.cos(s.out) * off);
      root.rotation.set(s.state === 'return' ? -Math.PI / 2 : Math.PI / 2, s.state === 'return' ? s.out + Math.PI : s.out, 0);
    }
    root.updateMatrix();
    runners.setMatrixAt(i, root.matrix);
    shadow(birdTotal + i, root.position.x, root.position.z, 0.11, root.position.y);
  }

  function stepDog(walker, dt) {
    const distance = walker ? Math.hypot(walker.x - dogSpot.x, walker.z - dogSpot.z) : 99;
    delight = Math.max(0, delight - dt);
    const goal = distance < 4.5 ? 1 : 0;
    awake += (goal - awake) * (1 - Math.exp(-(goal ? 3.5 : 0.7) * dt));
    const breath = Math.sin(clock * (1.7 + awake)) * 0.02;
    body.scale.set(1 + breath, 1 + breath * 1.4, 1);
    // Asleep the chin rests on the paws. Awake the head lifts and follows you.
    let turn = 0;
    if (walker && awake > 0.02) {
      const to = Math.atan2(dogSpot.x - walker.x, dogSpot.z - walker.z) - dog.rotation.y;
      turn = Math.max(-1.1, Math.min(1.1, Math.atan2(Math.sin(to), Math.cos(to)))) * awake;
    }
    dogHeadGroup.position.set(0.02, 0.115 + awake * 0.2, -0.31 - awake * 0.02);
    dogHeadGroup.rotation.set(awake * 0.12, turn, (1 - awake) * 0.16);
    const wag = awake * (delight > 0 ? 0.75 : 0.35);
    dogTail.rotation.set(awake * 0.5 - 0.1, (1 - awake) * 1.1 + Math.sin(clock * (delight > 0 ? 17 : 9)) * wag, 0);
    shadow(birdTotal + squirrels.length, dogSpot.x, dogSpot.z, 0.42, 0);
  }

  const last = { x: 0, z: 0, known: false }, walker = { x: 0, z: 0, speed: 0 };
  let speed = 0, settled = false, honked = false;
  // Pass no position while nobody is on foot.
  function update(dt, camera, position = null) {
    clock += dt;
    const step = position && last.known ? Math.hypot(position.x - last.x, position.z - last.z) : 0;
    // A jump on the map is not running.
    speed = dt > 0 && step < 3 ? speed + (step / dt - speed) * (1 - Math.exp(-10 * dt)) : 0;
    last.known = Boolean(position);
    if (position) {
      walker.x = last.x = position.x;
      walker.z = last.z = position.z;
      walker.speed = speed;
    }
    const near = (p) => !settled || Math.hypot(camera.position.x - p.x, camera.position.z - p.z) < DRAW_DISTANCE;
    let i = 0, changed = false, startled = 0;
    for (const flock of flocks) {
      const visible = near(flock.centre), grounded = flock.birds.every((b) => !b.from);
      if (visible && position && grounded && flock.birds.some((b) => Math.hypot(b.x - walker.x, b.z - walker.z) < (honked ? HORN_REACH : alarmDistance(speed)))) {
        takeOff(flock, walker);
        startled++;
      }
      for (const bird of flock.birds) {
        if (visible || !grounded) {
          drawBird(i, bird, stepBird(bird, bird.spots[flock.patch], dt));
          changed = true;
        }
        i++;
      }
    }
    squirrels.forEach((s, k) => {
      if (!near(s.feed)) return;
      stepSquirrel(s, k, position && walker, dt);
      changed = true;
    });
    if (dogSpot && near(dogSpot)) { stepDog(position && walker, dt); changed = true; }
    if (changed) for (const mesh of [bodies, ...wings, runners, shadows]) mesh.instanceMatrix.needsUpdate = true;
    settled = true;
    honked = false;
    return startled;
  }
  return { group, flocks, squirrels, dogSpot, update, honk() { honked = true; }, greet() { if (awake > 0.4) delight = 4; }, get dogAwake() { return awake; } };
}
