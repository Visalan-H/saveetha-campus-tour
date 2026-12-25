import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { createWalkerAvatar } from './avatar.js';

// Invented students. A few nearest the camera use the walker's jointed figure,
// and the rest are low-polygon copies of it baked in a few poses. Every far body
// and head shares one batch, so a crowd costs one draw call.
const JOINTED = { low: 2, mid: 3, high: 5 };
const CAPACITY = 64;
// Metres from the camera. The second of each pair is where it lets go again.
const SHOW = 108, HIDE = 112;
const JOIN = 30, LEAVE = 34;
// How much nearer a newcomer must be to take a jointed figure from someone.
const KEEP = 1.5;

const POSES = 8;
// Metres. One cycle of `phase` carries the body STRIDE forward, and a foot stays
// down for half of it, so the planted foot travels back exactly as far.
const STRIDE = 1.4;
const THIGH = 0.4, SHIN = 0.37, SOLE = 0.0625;
const STAND_HIP = THIGH + SHIN + SOLE;
const NECK = 0.508, HEAD_CENTRE = 0.187, HEAD_SCALE = 1.07;
// Arm lengths to the wrist, and the shoulders' place on the torso.
const UPPER_ARM = 0.27, FOREARM = 0.26, SHOULDER_Y = 0.45;
const SHOULDER_X = { male: 0.186, female: 0.155 };
// The hip joint rides this far above the seat.
const SIT_HIP = 0.095;
// How far in front of a sitter's hips the plate rests. Table edges are 0.36 to 0.46 ahead.
const PLATE_AHEAD = 0.53;
// The seat and table heights the far figures are baked at.
const SEAT = 0.52, TABLE = 0.84;
const BAGS = [0x2b3f66, 0x74303a];

// Joint names of the left and right side, spelled out so no string is made per frame.
const SIDES = ['l', 'r'].map((side) => Object.fromEntries(['Thigh', 'Shin', 'Foot', 'ShPitch', 'ShYaw', 'ShRoll', 'Elbow'].map((name) => [name, side + name])));

// Six everyday outfits. A short sleeve shows skin below the elbow.
const LOOKS = [
  { skin: 0xa56e47, hair: 0x120e0d, male: { top: 0x2f5d8a, bottom: 0xa8916b, shoe: 0x4a3426, short: false }, female: { top: 0x8a2f45, bottom: 0x28344a, shoe: 0xd9d4c8 } },
  { skin: 0xc8936a, hair: 0x1c130e, male: { top: 0xe8e6de, bottom: 0x2a2c33, shoe: 0x1d1b1a, short: false }, female: { top: 0xd29a2e, bottom: 0xe6dfcf, shoe: 0x8a5a38 } },
  { skin: 0x8d5a3b, hair: 0x0e0c0c, male: { top: 0x8c2f2b, bottom: 0x3a567a, shoe: 0xd5d5d2, short: true }, female: { top: 0x1f7a78, bottom: 0x22242a, shoe: 0x3b2a20 } },
  { skin: 0xb9805a, hair: 0x14100e, male: { top: 0x7d8288, bottom: 0x23272f, shoe: 0xb9bcc0, short: true }, female: { top: 0xc4587a, bottom: 0x25324f, shoe: 0xf1efe9 } },
  { skin: 0x9a6340, hair: 0x0e0c0c, male: { top: 0x5f6b38, bottom: 0x3b3a3c, shoe: 0x2b211b, short: false }, female: { top: 0x6b5a96, bottom: 0x3f5f86, shoe: 0x2e2d33 } },
  { skin: 0xd09c72, hair: 0x24170f, male: { top: 0xc9892b, bottom: 0x27344f, shoe: 0x6b4a32, short: true }, female: { top: 0x3f7d46, bottom: 0xb9a88a, shoe: 0x5a3b2a } },
];
const GENDERS = ['male', 'female'];
const variantOf = (s) => (s.gender === 'female' ? LOOKS.length : 0) + s.look;

function palette(look, gender, out = {}) {
  const { skin, hair, [gender]: wear } = LOOKS[look];
  return Object.assign(out, { skin, hair, top: wear.top, accent: wear.top, sleeveInner: wear.short ? skin : wear.top, bottom: wear.bottom, shoe: wear.shoe });
}

const ease = (t) => t * t * (3 - 2 * t);
const mix = (a, b, t) => a + (b - a) * t;
const clamp01 = (v) => Math.min(1, Math.max(0, v || 0));

// Bends one leg so the ankle is `ahead` of the hip and `down` below it.
function legTo(out, key, ahead, down) {
  const reach = Math.min(Math.hypot(ahead, down), THIGH + SHIN);
  const knee = Math.acos(THREE.MathUtils.clamp((reach ** 2 - THIGH ** 2 - SHIN ** 2) / (2 * THIGH * SHIN), -1, 1));
  out[key.Thigh] = Math.atan2(ahead, down) + Math.atan2(SHIN * Math.sin(knee), THIGH + SHIN * Math.cos(knee));
  out[key.Shin] = -knee;
}

const wrist = new THREE.Vector3(), straight = new THREE.Vector3(), elbowAt = new THREE.Vector3(), hang = new THREE.Vector3(), cross = new THREE.Vector3();
const turn = new THREE.Quaternion(), swivel = new THREE.Quaternion(), angles = new THREE.Euler();

// Turns a point in body space, metres from the feet with -Z ahead, into torso space.
function inTorso(out, x, y, z, target) {
  const dy = y - out.hipY, c = Math.cos(out.torsoTilt), s = Math.sin(out.torsoTilt);
  return target.set(x - out.hipX, dy * c + z * s, z * c - dy * s);
}

// Moves one arm by `weight` towards the joints that put its wrist at a torso point.
function armTo(out, side, shoulder, point, weight) {
  const sign = side ? 1 : -1, key = SIDES[side];
  wrist.copy(point);
  wrist.x -= sign * shoulder;
  wrist.y -= SHOULDER_Y;
  const far = THREE.MathUtils.clamp(wrist.length(), 0.1, UPPER_ARM + FOREARM - 0.005);
  wrist.normalize();
  const bend = Math.acos(THREE.MathUtils.clamp((far ** 2 - UPPER_ARM ** 2 - FOREARM ** 2) / (2 * UPPER_ARM * FOREARM), -1, 1));
  turn.setFromUnitVectors(straight.set(0, -UPPER_ARM - FOREARM * Math.cos(bend), -FOREARM * Math.sin(bend)).normalize(), wrist);
  // Swing the elbow round to hang down and slightly outward.
  elbowAt.set(0, -1, 0).applyQuaternion(turn).projectOnPlane(wrist);
  hang.set(sign, -1, 0.25).projectOnPlane(wrist);
  turn.premultiply(swivel.setFromAxisAngle(wrist, Math.atan2(cross.crossVectors(elbowAt, hang).dot(wrist), elbowAt.dot(hang))));
  angles.setFromQuaternion(turn);
  out[key.ShPitch] = mix(out[key.ShPitch], angles.x, weight);
  out[key.ShYaw] = mix(out[key.ShYaw], angles.y, weight);
  out[key.ShRoll] = mix(out[key.ShRoll], angles.z, weight);
  out[key.Elbow] = mix(out[key.Elbow], bend, weight);
}

// Joint angles of a relaxed walk, blended from standing by `walking` 0..1 and
// tucked up by a jump of `lift` metres. Fills and returns `out`.
function stride(phase, walking, lift, out) {
  const turn = phase / (Math.PI * 2), tuck = Math.min(1, lift / 0.4), swing = Math.cos(phase) * walking;
  const hip = STAND_HIP + (0.801 - 0.026 * Math.cos(phase * 2) - STAND_HIP) * walking;
  out.hipX = out.hipZ = 0;
  out.hipY = hip;
  out.torsoTilt = -0.05 * walking;
  out.torsoYaw = 0.05 * swing;
  for (let side = 0; side < 2; side++) {
    const u = (((turn + side * 0.5) % 1) + 1) % 1, t = (u % 0.5) * 2;
    let ahead, height, toe;
    if (u < 0.5) {
      // Planted: straight back under the body, the ankle rising only where the leg runs out.
      ahead = STRIDE * (0.25 - u);
      height = Math.max(SOLE, hip - Math.sqrt((THIGH + SHIN) ** 2 - ahead ** 2));
      toe = Math.sign(ahead) * (height - SOLE) * 6;
    } else {
      ahead = STRIDE * 0.25 * -Math.cos(Math.PI * t);
      height = SOLE + 0.027 + 0.06 * Math.sin(Math.PI * t);
      toe = 0.16 * -Math.cos(Math.PI * t);
    }
    ahead *= walking;
    const key = SIDES[side], sign = side ? 1 : -1;
    legTo(out, key, ahead, hip - SOLE - (height - SOLE) * walking);
    out[key.Thigh] += tuck * (side ? 0.5 : 0.95);
    out[key.Shin] -= tuck * (side ? 1.2 : 1.6);
    out[key.Foot] = toe * walking;
    // Each arm swings against the leg on its own side.
    out[key.ShPitch] = sign * 0.3 * swing + tuck * 0.5;
    out[key.ShRoll] = sign * (0.09 + tuck * 0.5);
    out[key.Elbow] = 0.16 + 0.12 * walking + 0.08 * sign * swing + tuck * 0.5;
  }
  return out;
}

// Where a plate is, `y` above the feet and `z` in body space: held in front, or
// set down on the table as the student sits.
function plateSpot(p, hipY, target) {
  const down = ease(clamp01(p.sit * 2 - 1));
  return target.set(0, mix(hipY + 0.2, p.table, down), mix(-0.34, -PLATE_AHEAD, down));
}

const spot = new THREE.Vector3(), grip = new THREE.Vector3(), mouth = new THREE.Vector3();

// Every joint for what a student is doing. `p` holds walking 0..1, phase, lift,
// sit 0..1, seat and table (metres above the floor), food, eat, chat, female, and
// clock and id for the small movements of someone who is not walking.
function posture(p, out) {
  const sit = ease(p.sit), still = 1 - Math.max(p.walking, sit), seed = p.id * 2.4;
  stride(p.phase, p.walking, p.lift, out);
  out.hipZ = out.lShYaw = out.rShYaw = out.headNod = out.headTilt = 0;
  if (sit > 0) {
    const hip = p.seat + SIT_HIP;
    // The thigh slopes so the shin stands upright, and the feet hang from a high seat.
    const slope = THREE.MathUtils.clamp((hip - SOLE - SHIN) / THIGH, -0.55, 0.8);
    out.hipY = mix(out.hipY, hip, sit);
    for (const key of SIDES) {
      legTo(out, key, sit * THIGH * Math.sqrt(1 - slope ** 2), out.hipY - SOLE);
      out[key.Foot] = 0;
    }
    const lean = p.food ? -0.17 - 0.1 * ease(p.eat) : -0.06;
    // Leaning forward on the way down and up keeps the weight over the feet.
    out.torsoTilt = mix(out.torsoTilt, lean, sit) - 0.4 * Math.sin(Math.PI * sit);
    out.torsoYaw *= 1 - sit;
  }
  if (p.clock !== null) {
    const rest = 1 - p.walking, shift = Math.sin(p.clock * 0.45 + seed);
    out.torsoYaw += 0.05 * rest * Math.sin(p.clock * 0.3 + seed * 2);
    out.headNod = rest * 0.035 * Math.sin(p.clock * 1.1 + seed);
    out.headTilt = rest * (0.03 * Math.sin(seed) + 0.025 * Math.sin(p.clock * 0.7 + seed * 1.3));
    if (still > 0) {
      // Weight on one leg, with the other knee eased.
      const key = SIDES[shift > 0 ? 0 : 1], bend = 0.09 * Math.abs(shift) * still;
      out.hipX += 0.018 * shift * still;
      out[key.Thigh] += bend;
      out[key.Shin] -= bend * 2;
    }
  }
  const shoulder = SHOULDER_X[p.female ? 'female' : 'male'];
  if (sit > 0) {
    for (let side = 0; side < 2; side++) {
      inTorso(out, (side ? 1 : -1) * 0.13, p.seat + 0.19, -0.22, grip);
      armTo(out, side, shoulder, grip, sit);
    }
  }
  if (p.chat > 0 && !p.food) {
    const side = (p.id >> 1) & 1, t = p.clock ?? 0;
    const height = Math.max(out.hipY + 0.22, sit > 0 ? p.table + 0.14 : 0);
    inTorso(out, (side ? 1 : -1) * 0.17, height + 0.05 * Math.sin(t * 3 + seed), -0.3 + 0.03 * Math.cos(t * 2.2 + seed), grip);
    armTo(out, side, shoulder, grip, p.chat);
    out.headNod += 0.07 * p.chat * Math.sin(t * 2.3 + seed);
    out.headTilt += 0.05 * p.chat * Math.sin(t * 1.4 + seed);
  }
  if (p.food) {
    const down = ease(clamp01(p.sit * 2 - 1)), bite = ease(p.eat) * down;
    out.torsoYaw *= 0.2;
    plateSpot(p, out.hipY, spot);
    for (let side = 0; side < 2; side++) {
      const sign = side ? 1 : -1;
      // Under the rim while carried. Seated, one hand on the food and one beside it.
      inTorso(out, sign * mix(0.13, side ? 0.07 : 0.2, down), spot.y + mix(-0.01, 0.075, down), mix(spot.z + 0.05, side ? -0.45 : -0.42, down), grip);
      if (side) grip.lerp(mouth.set(0.05, 0.535, -0.19), bite);
      armTo(out, side, shoulder, grip, 1);
    }
    out.headNod -= 0.12 * down * (1 - bite);
  }
  return out;
}

// The poses baked for far figures: the walk, then standing, carrying, chatting and sitting.
const STILL = { walking: 0, phase: 0, lift: 0, sit: 0, seat: SEAT, table: TABLE, food: false, eat: 0, chat: 0, clock: null, id: 0 };
const walk = (i, of) => ({ walking: 1, phase: (i / of) * Math.PI * 2 });
const CARRY_POSES = 4;
const FAR = [
  ...Array.from({ length: POSES }, (_, i) => walk(i, POSES)),
  {},
  { chat: 1 },
  { sit: 1 },
  { sit: 1, chat: 1 },
  { sit: 1, food: true },
  { sit: 1, food: true, eat: 1 },
  { food: true },
  ...Array.from({ length: CARRY_POSES }, (_, i) => ({ ...walk(i, CARRY_POSES), food: true })),
].map((pose) => ({ ...STILL, ...pose }));
const STANDING = POSES, CHATTING = POSES + 1, SITTING = POSES + 2, EATING = POSES + 4, CARRYING = POSES + 6;
const stepOf = (phase, of) => ((Math.round((phase / (Math.PI * 2)) * of) % of) + of) % of;

// The baked pose nearest to what a student is doing.
function farPose(p) {
  if (p.sit >= 0.5) return p.food ? EATING + (p.eat >= 0.5 ? 1 : 0) : SITTING + (p.chat >= 0.5 ? 1 : 0);
  if (p.food) return p.walking < 0.5 ? CARRYING : CARRYING + 1 + stepOf(p.phase, CARRY_POSES);
  if (p.walking >= 0.5) return stepOf(p.phase, POSES);
  return p.chat >= 0.5 ? CHATTING : STANDING;
}

// The far figure, built on the same joints as the jointed one.
function lowFigure(gender) {
  const female = gender === 'female';
  const root = new THREE.Group();
  const joint = (parent, x, y, z = 0) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  };
  const part = (parent, geometry, key, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(geometry);
    mesh.userData.key = key;
    mesh.position.set(0, y, z);
    parent.add(mesh);
    return mesh;
  };
  const tube = (top, bottom, length, sides = 6) => new THREE.CylinderGeometry(top, bottom, length, sides, 1);
  const pelvis = joint(root, 0, STAND_HIP);
  part(pelvis, tube(0.124, 0.11, 0.15, 8).scale(1, 1, 0.72), 'bottom', -0.015);
  const legs = [-0.082, 0.082].map((x) => {
    const hip = joint(pelvis, x, 0), knee = joint(hip, 0, -THIGH), ankle = joint(knee, 0, -SHIN);
    part(hip, tube(0.078, 0.057, THIGH), 'bottom', -THIGH / 2);
    part(knee, tube(0.057, 0.048, SHIN), 'bottom', -SHIN / 2);
    part(ankle, new THREE.BoxGeometry(0.084, 0.06, 0.24), 'shoe', -SOLE + 0.03, -0.05);
    return { hip, knee, ankle };
  });
  const torso = joint(pelvis, 0, 0);
  const [waist, chest] = female ? [0.14, 0.158] : [0.162, 0.188];
  part(torso, tube(waist * 0.86, waist, 0.3, 8).scale(1, 1, 0.68), 'top', 0.07);
  part(torso, tube(chest, waist * 0.86, 0.22, 8).scale(1, 1, 0.64), 'top', 0.33);
  part(torso, tube(0.07, chest, 0.085, 8).scale(1, 1, 0.64), 'top', 0.482);
  const arms = [-1, 1].map((s) => {
    const shoulder = joint(torso, s * (female ? 0.155 : 0.186), 0.45), elbow = joint(shoulder, 0, -0.27);
    part(shoulder, new THREE.SphereGeometry(0.058, 6, 4), 'top');
    part(shoulder, tube(0.056, 0.044, 0.28), 'top', -0.14);
    part(elbow, tube(0.042, female ? 0.05 : 0.032, 0.24), female ? 'top' : 'sleeveInner', -0.12);
    part(elbow, new THREE.BoxGeometry(0.034, 0.09, 0.064), 'skin', -0.285);
    return { shoulder, elbow };
  });
  const head = joint(root, 0, 0);
  part(head, tube(0.045, 0.052, 0.12), 'skin', 0.04);
  part(head, new THREE.SphereGeometry(1, 10, 8).scale(0.076, 0.115, 0.094), 'skin', 0.175);
  // A cap tipped back, so it covers the nape and leaves the face.
  part(head, new THREE.SphereGeometry(1, 10, 5, 0, Math.PI * 2, 0, Math.PI * 0.52).rotateX(female ? 0.62 : 0.45).scale(0.088, female ? 0.13 : 0.133, 0.107), 'hair', 0.18, 0.006);
  if (female) part(head, tube(0.034, 0.008, 0.36).rotateX(-0.12), 'hair', 0.04, 0.13);
  return { root, head, pelvis, torso, legs, arms };
}

function poseFigure({ pelvis, torso, legs, arms }, j) {
  pelvis.position.set(j.hipX, j.hipY, 0);
  pelvis.rotation.y = j.torsoYaw * 0.35;
  torso.rotation.set(j.torsoTilt, j.torsoYaw * 0.65, 0);
  legs.forEach(({ hip, knee, ankle }, i) => {
    const key = SIDES[i];
    hip.rotation.x = j[key.Thigh];
    knee.rotation.x = j[key.Shin];
    ankle.rotation.x = j[key.Foot] - j[key.Thigh] - j[key.Shin];
  });
  arms.forEach(({ shoulder, elbow }, i) => {
    const key = SIDES[i];
    shoulder.rotation.set(j[key.ShPitch], j[key.ShYaw], j[key.ShRoll]);
    elbow.rotation.x = j[key.Elbow];
  });
}

// Merges a posed figure into one geometry, seen from `from`. `keys` names the
// colour of each run of corners as [key, count], so one shape serves every outfit.
function bake(from) {
  from.updateMatrixWorld(true);
  const back = from.matrixWorld.clone().invert(), local = new THREE.Matrix4(), keys = [], parts = [];
  from.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry.clone().applyMatrix4(local.multiplyMatrices(back, o.matrixWorld));
    g.deleteAttribute('uv');
    keys.push([o.userData.key, g.attributes.position.count]);
    parts.push(g);
  });
  const shape = mergeGeometries(parts);
  parts.forEach((g) => g.dispose());
  shape.setAttribute('color', new THREE.BufferAttribute(new Float32Array(shape.attributes.position.count * 3), 3));
  return { shape, keys };
}

const tint = new THREE.Color();
function dress({ shape, keys }, colors) {
  const { array } = shape.attributes.color;
  let at = 0;
  for (const [key, count] of keys) {
    tint.setHex(colors[key]);
    for (let k = 0; k < count; k++, at += 3) tint.toArray(array, at);
  }
  return shape;
}

// Paints every corner of a geometry one colour, ready to merge.
function painted(g, hex) {
  const color = new THREE.Color(hex), colors = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < colors.length; i += 3) color.toArray(colors, i);
  g.deleteAttribute('uv');
  return g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

function merge(parts) {
  const merged = mergeGeometries(parts);
  parts.forEach((g) => g.dispose());
  return merged;
}

// A steel plate with rice, two curries and a vada. The origin is under its middle.
function plateShape() {
  const heap = (r, high, x, z, hex) => painted(new THREE.SphereGeometry(r, 8, 3, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, high, 1).translate(x, 0.012, z), hex);
  return merge([
    painted(new THREE.CylinderGeometry(0.125, 0.105, 0.012, 16).translate(0, 0.006, 0), 0xc3c8ca),
    heap(0.06, 0.6, -0.025, -0.02, 0xf3efe2),
    heap(0.033, 0.45, 0.062, -0.025, 0xc4621d),
    heap(0.033, 0.45, 0.035, 0.055, 0x5d7a2c),
    painted(new THREE.TorusGeometry(0.02, 0.011, 5, 10).rotateX(Math.PI / 2).translate(-0.045, 0.022, 0.055), 0xa9702c),
  ]);
}

// A backpack on the torso joint, in shades of the colour each one is given.
function bagShape() {
  const strap = (x) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[x, 0.4, 0.14], [x, 0.49, 0.085], [x * 1.1, 0.515, -0.015], [x * 1.15, 0.43, -0.115], [x * 1.3, 0.25, -0.122], [x * 1.5, 0.15, -0.06], [x * 1.3, 0.14, 0.14]].map(([px, y, z]) => new THREE.Vector3(px, y, z))), 12, 0.013, 4);
  return merge([
    painted(new RoundedBoxGeometry(0.27, 0.34, 0.13, 1, 0.045).translate(0, 0.27, 0.185), 0xffffff),
    painted(new RoundedBoxGeometry(0.2, 0.15, 0.05, 1, 0.02).translate(0, 0.19, 0.262), 0xa8a8a8),
    // The rounded boxes carry no index, so the straps give up theirs.
    ...[-0.085, 0.085].map((x) => painted(strap(x).toNonIndexed(), 0x6c6c6c)),
  ]);
}

// One batch holding a body for every variant and pose, and a head for every variant.
function createCrowd() {
  const joints = {}, baked = GENDERS.map((gender) => {
    const figure = lowFigure(gender);
    // The head is placed by itself, so it can turn.
    figure.root.remove(figure.head);
    const poses = FAR.map((pose) => {
      poseFigure(figure, posture({ ...pose, female: gender === 'female' }, joints));
      return bake(figure.root);
    });
    return { poses, head: bake(figure.head) };
  });
  const total = (count) => LOOKS.length * baked.reduce((n, { poses, head }) => n + [...poses, head].reduce((m, { shape }) => m + count(shape), 0), 0);
  const batch = new THREE.BatchedMesh(CAPACITY * 2, total((g) => g.attributes.position.count), total((g) => g.index.count), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }));
  batch.name = 'student-crowd';
  batch.sortObjects = false;
  // Students roam, so a bounding sphere measured once would be wrong.
  batch.frustumCulled = false;
  const bodyIds = [], headIds = [];
  baked.forEach(({ poses, head }, g) => {
    for (let look = 0; look < LOOKS.length; look++) {
      const colors = palette(look, GENDERS[g]);
      bodyIds.push(poses.map((pose) => batch.addGeometry(dress(pose, colors))));
      headIds.push(batch.addGeometry(dress(head, colors)));
    }
    for (const { shape } of [...poses, head]) shape.dispose();
  });
  // Two instances per student: the body, then the head.
  for (let i = 0; i < CAPACITY * 2; i++) batch.setVisibleAt(batch.addInstance(headIds[0]), false);
  return { batch, bodyIds, headIds };
}

export function createStudentBodies(parent, q) {
  const group = new THREE.Group();
  group.name = 'students';
  parent.add(group);
  const limit = JOINTED[q.tier];

  const slots = Array.from({ length: limit }, () => {
    const colors = palette(0, 'male');
    const avatar = createWalkerAvatar('male', colors);
    avatar.group.name = 'student';
    avatar.group.traverse((o) => { o.castShadow = false; });
    group.add(avatar.group);
    return { avatar, colors, variant: 0, student: -1 };
  });
  const { batch, bodyIds, headIds } = createCrowd();
  const blobs = new THREE.InstancedMesh(new THREE.CircleGeometry(0.27, 14).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x1d241c, transparent: true, opacity: 0.26, depthWrite: false }), CAPACITY);
  blobs.name = 'student-shadows';
  blobs.frustumCulled = false;
  blobs.count = 0;
  // One plate and one bag per student who has one, packed to the front.
  const plain = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 });
  const [plates, bags] = [['student-plates', plateShape()], ['student-bags', bagShape()]].map(([name, shape]) => {
    const mesh = new THREE.InstancedMesh(shape, plain(), CAPACITY);
    mesh.name = name;
    mesh.frustumCulled = false;
    mesh.count = 0;
    return mesh;
  });
  const bagColors = BAGS.map((hex) => new THREE.Color(hex));
  bags.setColorAt(0, bagColors[0]);
  group.add(batch, blobs, plates, bags);

  const shown = new Uint8Array(CAPACITY), jointed = new Int8Array(CAPACITY).fill(-1), walking = new Float32Array(CAPACITY);
  const heads = new Float32Array(CAPACITY * 3);
  const picked = new Int16Array(limit), scores = new Float64Array(limit);
  const joints = {};
  const state = { x: 0, y: 0, z: 0, yaw: 0, speed: 0, runPhase: 0, flight: null, ground: 0, rolling: null, rollBlend: 0, joints };
  const doing = { ...STILL, female: false };
  const person = new THREE.Matrix4(), torso = new THREE.Matrix4(), part = new THREE.Matrix4(), point = new THREE.Vector3(), neck = new THREE.Vector3();
  const one = new THREE.Vector3(1, 1, 1), bend = new THREE.Euler(), quaternion = new THREE.Quaternion();
  const dummy = new THREE.Object3D();
  dummy.rotation.order = 'YXZ';
  let list = [], count = 0, clock = 0;

  function place(x, y, z, yaw, scale = 1, pitch = 0) {
    dummy.position.set(x, y, z);
    dummy.rotation.set(pitch, yaw, 0);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    return dummy.matrix;
  }

  // Hands the jointed figures to the nearest students, without swapping back and forth.
  function choose(students, camera) {
    let n = 0;
    for (let i = 0; i < count; i++) {
      const s = students[i], d = Math.hypot(camera.position.x - s.x, camera.position.z - s.z);
      shown[i] = d < (shown[i] ? HIDE : SHOW) ? 1 : 0;
      if (d >= (jointed[i] >= 0 ? LEAVE : JOIN)) continue;
      const score = jointed[i] >= 0 ? d - KEEP : d;
      if (n === limit && score >= scores[n - 1]) continue;
      let k = n < limit ? n++ : n - 1;
      for (; k > 0 && scores[k - 1] > score; k--) { scores[k] = scores[k - 1]; picked[k] = picked[k - 1]; }
      scores[k] = score;
      picked[k] = i;
    }
    for (const slot of slots) {
      let stays = false;
      for (let k = 0; k < n; k++) stays ||= picked[k] === slot.student;
      if (stays) continue;
      if (slot.student >= 0) jointed[slot.student] = -1;
      slot.student = -1;
      slot.avatar.group.visible = false;
    }
    for (let k = 0; k < n; k++) {
      const i = picked[k];
      if (jointed[i] >= 0) continue;
      const free = slots.findIndex((slot) => slot.student < 0);
      slots[free].student = i;
      jointed[i] = free;
    }
  }

  // The torso joint of the posed student in the world, for the head and the bag.
  function placeTorso(y, s) {
    person.copy(place(s.x, y, s.z, s.yaw));
    torso.compose(point.set(joints.hipX, joints.hipY, 0), quaternion.setFromEuler(bend.set(0, joints.torsoYaw * 0.35, 0)), one).premultiply(person);
    torso.multiply(part.compose(point.set(0, 0, 0), quaternion.setFromEuler(bend.set(joints.torsoTilt, joints.torsoYaw * 0.65, 0)), one));
  }

  function draw(i, s, dt) {
    walking[i] += ((s.state === 'talk' ? 0 : Math.min(1, s.speed / 0.6)) - walking[i]) * (1 - Math.exp(-8 * dt));
    const y = s.y + s.lift, variant = variantOf(s), slot = jointed[i] >= 0 ? slots[jointed[i]] : null;
    doing.sit = clamp01(s.sit);
    doing.walking = walking[i] * (1 - doing.sit);
    doing.phase = s.phase;
    doing.lift = s.lift;
    doing.seat = (s.seatY || 0) - s.y;
    // A sitter with no table holds the plate over the lap.
    doing.table = Math.max((s.tableY || 0) - s.y, doing.seat + 0.18);
    doing.food = Boolean(s.food);
    doing.eat = clamp01(s.eat);
    doing.chat = clamp01(s.chat);
    doing.female = s.gender === 'female';
    doing.clock = clock;
    doing.id = s.id;
    const far = Boolean(shown[i]) && !slot, pose = farPose(doing);
    // A far figure stands in its baked pose, shifted to the height of its seat.
    const rise = !slot && doing.sit >= 0.5 ? doing.seat - SEAT : 0;
    posture(slot ? doing : FAR[pose], joints);
    placeTorso(y + rise, s);
    point.set(0, NECK + HEAD_CENTRE, 0).applyMatrix4(torso).toArray(heads, i * 3);

    batch.setVisibleAt(i * 2, far);
    batch.setVisibleAt(i * 2 + 1, far);
    if (slot) {
      if (slot.variant !== variant) {
        slot.variant = variant;
        const gender = GENDERS[Math.floor(variant / LOOKS.length)];
        palette(variant % LOOKS.length, gender, slot.colors);
        slot.avatar.setGender(gender);
      }
      state.x = s.x;
      state.y = y;
      state.z = s.z;
      state.yaw = s.yaw;
      slot.avatar.update(state, dt);
      slot.avatar.head.rotation.y = s.headYaw;
      slot.avatar.group.visible = true;
    } else if (far) {
      batch.setGeometryIdAt(i * 2, bodyIds[variant][pose]);
      batch.setGeometryIdAt(i * 2 + 1, headIds[variant]);
      batch.setMatrixAt(i * 2, place(s.x, y + rise, s.z, s.yaw));
      neck.set(0, NECK, 0).applyMatrix4(torso);
      batch.setMatrixAt(i * 2 + 1, place(neck.x, neck.y, neck.z, s.yaw + s.headYaw, HEAD_SCALE, joints.torsoTilt));
    }
    // The blob moves under the legs as they reach forward from the seat.
    const ahead = 0.18 * doing.sit;
    blobs.setMatrixAt(i, place(s.x - Math.sin(s.yaw) * ahead, s.y + 0.02, s.z - Math.cos(s.yaw) * ahead, 0, shown[i] ? Math.max(0, 1 - s.lift / 3) : 0));
    if (!shown[i]) return;
    if (doing.food) {
      plateSpot(doing, joints.hipY + rise, spot).applyMatrix4(person.copy(place(s.x, y, s.z, s.yaw)));
      plates.setMatrixAt(plates.count++, place(spot.x, spot.y, spot.z, s.yaw));
    }
    if (s.bag) {
      // By pairs of ids, so both colours are worn by men and women alike.
      bags.setColorAt(bags.count, bagColors[(s.id >> 1) & 1]);
      bags.setMatrixAt(bags.count++, torso);
    }
  }

  return {
    group,
    // `students` are the records of student-minds.js, `dt` is in seconds.
    update(dt, students, camera) {
      list = students;
      clock += dt;
      const next = Math.min(students.length, CAPACITY);
      for (let i = next; i < count; i++) {
        batch.setVisibleAt(i * 2, false);
        batch.setVisibleAt(i * 2 + 1, false);
        shown[i] = 0;
        walking[i] = 0;
        if (jointed[i] >= 0) {
          slots[jointed[i]].student = -1;
          slots[jointed[i]].avatar.group.visible = false;
          jointed[i] = -1;
        }
      }
      count = blobs.count = next;
      choose(students, camera);
      plates.count = bags.count = 0;
      for (let i = 0; i < count; i++) draw(i, students[i], dt);
      blobs.instanceMatrix.needsUpdate = plates.instanceMatrix.needsUpdate = bags.instanceMatrix.needsUpdate = true;
      bags.instanceColor.needsUpdate = true;
    },
    // The middle of a student's head as last drawn, on level ground. Null if there is no such student.
    headAt(id, out) {
      for (let i = 0; i < count; i++) if (list[i].id === id) return out.fromArray(heads, i * 3);
      return null;
    },
  };
}
