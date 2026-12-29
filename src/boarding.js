import * as THREE from 'three';
import { reach, riderPose } from './bicycle.js';

// Getting into and out of a campus bus as a short scene. Places are in the bus's own
// frame in metres: +X right, -Z ahead, height from the road. The door is on the left.
const DOOR = { x: -1.26, z: -4.55 };
const HIP = 0.78, STEP_TIME = 0.37, SIT_TIME = 1, RISE_TIME = 0.75, TURN_TIME = 0.8;
// Each footfall with its height, and how far the hips stay above it. The driver
// crosses the engine cover beside the seat, and stoops under the roof there.
const WAY = [[-1.75, 0, -4.55, HIP], [-1.09, 0.52, -4.52, HIP], [-0.84, 0.78, -4.48, HIP], [-0.6, 1.05, -4.44, 0.74],
  [-0.14, 1.53, -4.4, 0.42], [0.42, 1.05, -4.52, 0.72]];
const OUT = [...WAY.slice(1).reverse(), [-1.66, 0, -4.55, HIP], [-2.1, 0, -4.55, HIP]];
const { clamp, lerp } = THREE.MathUtils;
const smooth = (t) => { const k = clamp(t, 0, 1); return k * k * (3 - 2 * k); };
const turn = (from, to, k) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k;
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);

// The body and both feet `q` footfalls along a way. Each foot stays planted while the
// other one swings past it.
export function climbAt(way, q) {
  const last = way.length - 1, i = Math.min(last, Math.floor(q)), f = Math.min(1, q - i);
  const at = (k) => way[clamp(k, 0, last)], back = at(i - 1), here = at(i), next = at(i + 1);
  const curve = (k) => {
    const a = (back[k] + here[k]) / 2, b = (here[k] + next[k]) / 2;
    return lerp(lerp(a, here[k], f), lerp(here[k], b, f), f);
  };
  const rises = next[1] > back[1], up = smooth(rises ? f * 1.7 : f * 1.7 - 0.7), along = smooth(f * 1.25 - (rises ? 0.25 : 0));
  const swing = { x: lerp(back[0], next[0], along), y: lerp(back[1], next[1], up) + 0.1 * Math.sin(Math.PI * f), z: lerp(back[2], next[2], along) };
  const planted = { x: here[0], y: here[1], z: here[2] };
  return {
    x: curve(0), z: curve(2), hip: lerp(back[1] + back[3], here[1] + here[3], smooth(f)),
    left: i % 2 ? swing : planted, right: i % 2 ? planted : swing,
  };
}

// Joints that put the shoes where climbAt says, for a body that looks along `yaw`.
export function climbPose({ x, z, hip, left, right }, yaw, low = 0) {
  const leg = (foot) => reach(foot.y + 0.063 - hip, (foot.x - x) * Math.sin(yaw) + (foot.z - z) * Math.cos(yaw), 0.4, 0.37, 1);
  const [lThigh, lShin] = leg(left), [rThigh, rShin] = leg(right);
  return {
    hipX: 0, hipY: hip, hipZ: 0, torsoTilt: -0.12 - 0.55 * low, torsoYaw: 0, knees: 0, lThigh, lShin, rThigh, rShin, lFoot: 0, rFoot: 0,
    lShPitch: 0.12 + rThigh * 0.35, rShPitch: 0.12 + lThigh * 0.35, lShRoll: -0.2, rShRoll: 0.2, lElbow: 0.55, rElbow: 0.55, headNod: 0.1 * low,
  };
}

// The shortest way on foot round the bus to its door. `clear` tells whether a walker
// fits along a straight line. Null means that something stands in every way.
export function wayToDoor(from, spec, clear) {
  const { box } = spec, side = 1.9, end = box.hv + 0.45, goal = [WAY[0][0], WAY[0][2]];
  const fl = [-side, -end], fr = [side, -end], rl = [-side, end], rr = [side, end];
  const crosses = ([ax, az], [bx, bz]) => {
    for (let i = 0; i <= 24; i++) if (Math.abs(lerp(ax, bx, i / 24)) < 1.5 && Math.abs(lerp(az, bz, i / 24)) < box.hv) return true;
    return false;
  };
  let best = null;
  for (const corners of [[], [fl], [rl], [fr, fl], [rr, rl], [rr, fr, fl], [fr, rr, rl]]) {
    const points = [[from.x, from.z], ...corners, goal];
    let length = 0, open = true;
    for (let i = 1; i < points.length && open; i++) {
      length += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
      // Someone already beside the bus may start closer to it than the way keeps.
      open = (i === 1 && corners.length < 2 ? !crosses(points[i].map((v, k) => lerp(v, points[0][k], 0.6)), points[i]) : !crosses(points[i - 1], points[i])) && clear(points[i - 1], points[i]);
    }
    if (open && (!best || length < best.length)) best = { points, length };
  }
  return best;
}

function along({ points }, distance) {
  let left = distance;
  for (let i = 1; i < points.length; i++) {
    const [ax, az] = points[i - 1], dx = points[i][0] - ax, dz = points[i][1] - az, length = Math.hypot(dx, dz);
    if (left <= length || i === points.length - 1) {
      const k = length ? Math.min(1, left / length) : 1;
      return { x: ax + dx * k, z: az + dz * k, yaw: length > 0.05 ? Math.atan2(-dx, -dz) : null };
    }
    left -= length;
  }
}

class Boarding {
  // `start` is where the walker stood and looked. `room` measures how far a camera can
  // stand back from a spot, and `clear` whether a walker fits along a line.
  constructor({ entering, spec, start, camera, avatar, group, room, clear, follow, onCue }) {
    Object.assign(this, { entering, spec, start, camera, avatar, group, follow, onCue });
    this.room = (at, dx, dz, distance) => this.besideBus(at, dx, dz, room(at, dx, dz, distance));
    this.t = 0;
    this.runPhase = 0;
    this.door = 0;
    this.shot = null;
    this.shotAt = 0;
    this.pos = camera.position.clone();
    this.quat = camera.quaternion.clone();
    this.fromPos = this.pos.clone();
    this.fromQuat = this.quat.clone();
    this.fov = start.fov;
    this.goal = new THREE.Vector3();
    this.goalQuat = new THREE.Quaternion();
    this.watched = new THREE.Vector3();
    group.updateMatrixWorld(true);
    this.heading = start.heading;
    const local = group.worldToLocal(new THREE.Vector3(start.x, group.position.y, start.z));
    this.yaw = entering ? start.yaw - start.heading : 0;
    this.eyes = { yaw: entering ? start.look - start.heading : 0, pitch: entering ? start.pitch : spec.look };
    const world = (x, z) => group.localToWorld(new THREE.Vector3(x, 0, z));
    if (entering) {
      this.way = wayToDoor(local, spec, (a, b) => clear(world(...a), world(...b))) ?? { points: [[WAY[0][0], WAY[0][2]], [WAY[0][0], WAY[0][2]]], length: 0 };
      this.climb = clamp(this.way.length / 2.7, 0.7, 3.2);
      this.sit = this.climb + WAY.length * STEP_TIME;
      this.end = this.sit + SIT_TIME + 0.35;
      this.opens = this.climb - 0.65;
      this.shuts = this.sit + 0.65;
    } else {
      this.climb = RISE_TIME;
      this.ground = RISE_TIME + OUT.length * STEP_TIME;
      this.end = this.ground + TURN_TIME;
      this.opens = 0;
      this.shuts = this.ground;
    }
    this.cues = [[this.opens, 'open'], [this.shuts, 'shut'], ...(entering ? [[this.sit + SIT_TIME, 'start']] : [[-1, 'stop']])];
    const way = entering ? WAY : OUT;
    way.forEach((_, i) => this.cues.push([this.climb + (i + 0.9) * STEP_TIME, 'step']));
    this.cues.sort(([a], [b]) => a - b);
    this.standDoorCamera(world);
  }

  // A bus in use is no obstacle to its own driver, but a camera must stay out of it.
  besideBus(at, dx, dz, distance) {
    const { box } = this.spec;
    for (let d = 0.2; d <= distance; d += 0.2) {
      this.group.worldToLocal(spot.set(at.x + dx * d, this.group.position.y, at.z + dz * d));
      if (Math.abs(spot.x) < 1.62 && Math.abs(spot.z) < box.hv + 0.35) return Math.max(0.45, d - 0.2);
    }
    return distance;
  }

  // As far to the side of the doorway as the neighbours leave room for.
  standDoorCamera(world) {
    const door = world(WAY[0][0], WAY[0][2]);
    let best = null;
    for (const angle of [0.6, 0.8, 1, 1.2, -0.7, -1]) {
      const to = world(WAY[0][0] - Math.cos(angle), WAY[0][2] - Math.sin(angle)).sub(door), distance = this.room(door, to.x, to.z, 3.7);
      if (!best || distance > best.distance + 0.5) best = { distance, to };
    }
    this.doorCamera = door.addScaledVector(best.to, best.distance);
    this.doorCamera.y += 1.75;
  }

  // Where the body is now, in the bus's frame.
  move(dt) {
    const { t } = this;
    this.speed = 0;
    if (this.entering && t < this.climb) {
      const p = clamp(t / this.climb, 0, 1), k = lerp(p, smooth(p), 0.6), at = along(this.way, k * this.way.length);
      const run = this.way.length / this.climb > 3.6;
      if (this.way.length > 0.1) {
        this.runPhase += (k - (this.walked ?? 0)) * this.way.length * (run ? 2.6 : 3.2);
        this.speed = (run ? 1 : 0.6) * Math.min(1, 6 * Math.min(p, 1 - p) + 0.15);
      }
      this.walked = k;
      const goal = p > 0.85 || at.yaw === null ? -Math.PI / 2 : at.yaw;
      this.yaw = turn(this.yaw, goal, ease(9, dt));
      return { x: at.x, z: at.z, hip: 0.8, joints: null, lift: 1 - k };
    }
    const way = this.entering ? WAY : OUT, steps = clamp((t - this.climb) / STEP_TIME, 0, way.length);
    const body = climbAt(way, steps), low = 1 - smooth(Math.abs(body.x + 0.14) / 0.5);
    const seated = this.entering ? smooth((t - this.sit) / SIT_TIME) : 1 - smooth(t / RISE_TIME);
    // Into the bus, then to the front. On the way out, away from it and to the front again.
    const sideways = this.entering ? t < this.sit && -Math.PI / 2 : t > 0.25 && t < this.ground && Math.PI / 2;
    this.yaw = turn(this.yaw, sideways || 0, ease(sideways ? 9 : 6.5, dt));
    const joints = climbPose(body, this.yaw, low);
    if (seated > 0) {
      const { hip } = this.spec.seat, sat = { ...riderPose({ crank: 0, spec: this.spec }), hipZ: 0, lFoot: 0, rFoot: 0 };
      body.x = lerp(body.x, this.spec.eye.x, seated);
      body.z = lerp(body.z, hip.z, seated);
      body.hip = lerp(body.hip, hip.y, seated);
      for (const joint in sat) joints[joint] = lerp(joints[joint] ?? 0, sat[joint], seated);
    }
    return { ...body, joints, seated, lift: 0 };
  }

  // The view of each part of the scene, as [name, seconds to get there].
  shotNow(first) {
    const { t } = this;
    if (first) return ['eyes', 0.3];
    if (!this.entering) return t < this.ground - 0.15 ? ['door', 0.95] : ['behind', 0.9];
    return t < this.sit + 0.1 ? ['door', 0.8] : ['seat', 1.2];
  }

  look(from, x, y, z) {
    this.goal.copy(from);
    this.goalQuat.setFromRotationMatrix(matrix.lookAt(from, this.watched.set(x, y, z), up));
  }

  film(dt, body, at, first) {
    const [name, seconds] = this.shotNow(first), { group, t } = this;
    if (name !== this.shot) {
      // The scene opens from the view that the visitor had.
      this.shot = name;
      this.shotAt = this.t;
      this.fromPos.copy(this.pos);
      this.fromQuat.copy(this.quat);
      this.fromFov = this.fov;
    }
    if (name === 'behind') {
      const sin = Math.sin(this.heading), cos = Math.cos(this.heading);
      const distance = this.room(at, sin, cos, this.follow.distance);
      this.goal.set(at.x + sin * distance, at.y + this.follow.height, at.z + cos * distance);
      this.goalQuat.setFromEuler(angles.set(-0.14, this.heading, 0));
    } else if (name === 'door') {
      const middle = group.localToWorld(from.set(DOOR.x, 1.35, DOOR.z));
      // It follows the student to the bus, then settles on the doorway.
      const near = this.entering ? smooth((t - this.climb + 0.5) / 0.6) : 1, share = lerp(1, 0.45, near);
      this.look(this.doorCamera, lerp(middle.x, at.x, share), lerp(middle.y, at.y + body.hip + 0.35, share), lerp(middle.z, at.z, share));
    } else if (name === 'seat') {
      group.localToWorld(this.goal.copy(this.spec.eye));
      this.goalQuat.copy(group.quaternion).multiply(quat.setFromEuler(angles.set(this.spec.look, 0, 0)));
    } else {
      this.watch(dt, body);
      const seated = body.seated ?? 0, ahead = 0.07;
      group.localToWorld(this.goal.set(body.x - Math.sin(this.yaw) * ahead, body.hip + 0.82, body.z - Math.cos(this.yaw) * ahead)).lerp(group.localToWorld(from.copy(this.spec.eye)), seated);
      if (body.lift) this.goal.y = at.y + body.hip + 0.82;
      this.goalQuat.setFromEuler(angles.set(this.eyes.pitch, this.heading + this.eyes.yaw, 0));
    }
    const k = smooth((this.t - this.shotAt) / seconds);
    this.pos.copy(this.fromPos).lerp(this.goal, k);
    const through = this.detour(name);
    let turned = k;
    if (through) this.pos.addScaledVector(through.sub(from.copy(this.fromPos).lerp(this.goal, 0.5)), 4 * k * (1 - k));
    if (name === 'door' && this.entering) {
      // Moving round the bus, it keeps the student in the picture.
      this.goalQuat.setFromRotationMatrix(matrix.lookAt(this.pos, this.watched, up));
      turned = smooth((this.t - this.shotAt) / (seconds * 0.45));
    }
    this.quat.copy(this.fromQuat).slerp(this.goalQuat, turned);
    this.arrived = name === 'seat' ? k : name === 'eyes' ? body.seated ?? 0 : 0;
    this.camera.position.copy(this.pos);
    this.camera.quaternion.copy(this.quat);
    const wide = this.spec.cabFov, narrow = this.start.walkFov;
    const fov = name === 'eyes' ? lerp(narrow, wide, body.seated ?? 0) : name === 'seat' ? wide : name === 'door' ? narrow * 0.78 : narrow;
    this.camera.fov = this.fov = lerp(this.fromFov, fov, k);
    this.camera.updateProjectionMatrix();
  }

  // The camera goes through the open door to and from the seat, and round the nose of
  // the bus otherwise. Returns the middle of such a curve, or null for a straight move.
  detour(name) {
    const { box } = this.spec, a = this.group.worldToLocal(spot.copy(this.fromPos)), b = this.group.worldToLocal(from.copy(this.goal));
    if (name === 'eyes') return null;
    const inside = (p) => Math.abs(p.x) < 1.2 && Math.abs(p.z) < box.hv;
    if (inside(a) !== inside(b)) return this.group.localToWorld(spot.set(DOOR.x, 2, DOOR.z));
    for (let i = 1; i < 12; i++) {
      if (Math.abs(lerp(a.x, b.x, i / 12)) < 1.5 && Math.abs(lerp(a.z, b.z, i / 12)) < box.hv) return this.group.localToWorld(spot.set((a.x + b.x) / 2, 2.1, -box.hv - 2.4));
    }
    return null;
  }

  // Where the student looks in first person: ahead, the steps, then the road.
  watch(dt, { seated = 0 }) {
    const { t, eyes } = this;
    let yaw = this.yaw, pitch = -0.12;
    if (this.entering ? t > this.climb - 0.4 && t < this.sit : t > 0.3 && t < this.ground) pitch = -0.42;
    if (seated > 0.05) [yaw, pitch] = [this.entering ? 0 : this.yaw, lerp(pitch, this.spec.look, seated)];
    if (!this.entering && t > this.ground - 0.2) yaw = 0;
    eyes.yaw = turn(eyes.yaw, yaw, ease(5.5, dt));
    eyes.pitch += (pitch - eyes.pitch) * ease(5, dt);
    if (this.entering && seated > 0.9) [eyes.yaw, eyes.pitch] = [turn(eyes.yaw, 0, seated * 10 - 9), lerp(eyes.pitch, this.spec.look, seated * 10 - 9)];
  }

  // Moves everything on and returns what the avatar needs to know.
  step(dt, first) {
    this.t = Math.min(this.end, this.t + dt);
    const { t, group } = this;
    this.cues = this.cues.filter(([at, cue]) => at > t || (this.onCue?.(cue), false));
    this.door = smooth((t - this.opens) / 0.6) * (1 - smooth((t - this.shuts) / 0.7));
    group.updateMatrixWorld(true);
    const body = this.move(dt), at = group.localToWorld(new THREE.Vector3(body.x, 0, body.z));
    at.y = lerp(at.y, this.start.y, body.lift);
    this.film(dt, body, at, first);
    this.avatar.head.visible = !first;
    // The cab has its own seated driver for the view from the seat.
    this.cab = first ? !this.entering || (body.seated ?? 0) > 0 || t > this.climb : this.arrived > 0.6;
    this.driver = this.arrived > 0.86;
    this.done = t >= this.end;
    return { x: at.x, y: at.y, z: at.z, yaw: this.heading + this.yaw, speed: this.speed, runPhase: this.runPhase, joints: body.joints, ride: null };
  }

  finish() {
    this.avatar.head.visible = true;
  }
}
const up = new THREE.Vector3(0, 1, 0), matrix = new THREE.Matrix4(), spot = new THREE.Vector3(), from = new THREE.Vector3();
const angles = new THREE.Euler(0, 0, 0, 'YXZ'), quat = new THREE.Quaternion();

// Returns the function that starts a scene.
export function createBoarding({ avatar, onCue }) {
  return (options) => new Boarding({ ...options, avatar, onCue });
}
