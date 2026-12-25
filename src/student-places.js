import { rng } from './rng.js';
import { AVENUE_LENGTH, avenuePoint, blockToWorld } from './site.js';
import { JUMP_TIME, createDodger } from './student-dodge.js';
import { ease, settle, turnHead, yawTo } from './student-minds.js';

// Students who walk in at the main gate or stand chatting near the college doors.
// Distances in metres, speeds in m/s, times in seconds.

// Metres along the palm road from the college end, and to its side. The route passes
// between the open gate leaves, which leave 3 m, then keeps to one edge of the road.
const GATE_ROUTE = [[AVENUE_LENGTH + 10, -0.7], [AVENUE_LENGTH - 3, -0.7], [AVENUE_LENGTH - 10, -3], [8, -3]];

export function gateRoute() {
  // The road is flat.
  return GATE_ROUTE.map(([distance, side]) => ({ ...avenuePoint(distance, side), y: 0 }));
}

// Block coordinates on the forecourt: beside the way to the doors, clear of the drive and the bed.
const SPOTS = [{ u: 67, v: -19.5 }, { u: 72.5, v: -22.5 }];
const BETWEEN = 0.9;         // Friends stand this far apart.
const SPACE = 0.55;          // Closest two students come while moving.
const CROWDED = 1;           // A visitor this close to a spot moves its owner aside.
const ASIDE = 1.1;           // How far from the visitor the owner goes.
const NEAR = 0.5;            // A student never walks closer to the visitor than this.
const NOTICE = 4;
const PACE = 1.2;
const ANY = () => true;

export function createGroupMinds({ count, seed, firstId = 0 }) {
  const random = rng(seed);
  const dodger = createDodger(), { car, swept } = dodger;
  const students = [], minds = [], groups = [];
  let visitor = null, canStand = ANY, groundAt = null;

  for (const size of count > 3 ? [3, count - 3] : [count]) {
    if (!size) continue;
    const spot = SPOTS[groups.length], radius = BETWEEN / 2 / Math.sin(Math.PI / Math.max(2, size));
    const centre = blockToWorld(spot.u, spot.v);
    const group = { first: students.length, size, centre, speaker: 0, left: 2 + random() * 3 };
    const turned = random() * 2 * Math.PI;
    for (let k = 0; k < size; k++) {
      const i = students.length, a = turned + 2 * Math.PI * k / size;
      const x = centre.x + radius * Math.cos(a), z = centre.z + radius * Math.sin(a);
      minds.push({ group, x, z, ox: 0, oz: 0, fromX: x, fromZ: z, talk: 0, jump: JUMP_TIME });
      students.push({
        id: firstId + i, gender: i % 2 ? 'female' : 'male', look: Math.floor(random() * 6),
        x, y: 0, z, yaw: yawTo(centre.x - x, centre.z - z),
        speed: 0, phase: random() * 2 * Math.PI, lift: 0, headYaw: 0, chat: 0, state: 'chat',
      });
    }
    groups.push(group);
  }

  // The member whose spot the visitor is closest to, or -1 when nobody is crowded.
  function crowded(group) {
    let found = -1, best = CROWDED;
    if (visitor) for (let i = group.first; i < group.first + group.size; i++) {
      const d = Math.hypot(minds[i].x - visitor.x, minds[i].z - visitor.z);
      if (d < best) {
        found = i;
        best = d;
      }
    }
    return found;
  }

  // Walks towards an offset from the spot: away from the visitor, or home again.
  function walk(student, mind, aside, dt) {
    let gx = 0, gz = 0;
    if (aside) {
      const dx = mind.x - visitor.x, dz = mind.z - visitor.z, d = Math.hypot(dx, dz);
      const ax = d > 0.01 ? dx / d : 1, az = d > 0.01 ? dz / d : 0;
      // Straight away from the visitor, or to either side of that where something is in the way.
      for (let i = 0; i < 3; i++) {
        const sx = i ? (i === 1 ? -az : az) : ax, sz = i ? (i === 1 ? ax : -ax) : az;
        const x = visitor.x + sx * ASIDE, z = visitor.z + sz * ASIDE;
        if (!canStand(x, z)) continue;
        gx = x - mind.x;
        gz = z - mind.z;
        break;
      }
    }
    const dx = gx - mind.ox, dz = gz - mind.oz, far = Math.hypot(dx, dz);
    if (!far) return;
    const k = Math.min(1, PACE * dt / far);
    const x = student.x + dx * k, z = student.z + dz * k;
    if (swept(x, z) || !canStand(x, z)) return;
    if (visitor) {
      const to = Math.hypot(x - visitor.x, z - visitor.z);
      if (to < NEAR && to < Math.hypot(student.x - visitor.x, student.z - visitor.z)) return;
    }
    mind.ox += dx * k;
    mind.oz += dz * k;
  }

  // Parts two who came too close. Near a vehicle they part along its path, which keeps both clear of it.
  function part() {
    for (let i = 1; i < students.length; i++) {
      for (let k = 0; k < i; k++) {
        const s = students[i], o = students[k];
        let dx = s.x - o.x, dz = s.z - o.z, d = Math.hypot(dx, dz);
        if (d >= SPACE) continue;
        let push = SPACE - d;
        if (car.on) {
          const along = dx * car.fx + dz * car.fz, across = dz * car.fx - dx * car.fz;
          const way = along < 0 ? -1 : 1;
          push = Math.sqrt(Math.max(0, SPACE * SPACE - across * across)) - Math.abs(along);
          dx = car.fx * way;
          dz = car.fz * way;
          d = 1;
        }
        const x = dx / (d || 1) * push, z = dz / (d || 1) * push;
        if (!canStand(s.x + x, s.z + z)) continue;
        minds[i].ox += x;
        minds[i].oz += z;
        s.x += x;
        s.z += z;
      }
    }
  }

  // `other` is who the student looks at when no visitor is near.
  function act(student, mind, other, speaks, dt) {
    const threatened = student.state === 'dodge';
    mind.talk = Math.max(0, mind.talk - dt);
    const talking = !threatened && mind.talk > 0;
    const moving = Math.hypot(student.x - mind.fromX, student.z - mind.fromZ) > 0.2 * dt;
    student.state = threatened ? 'dodge' : talking ? 'talk' : moving ? 'walk' : 'chat';

    if (groundAt) student.y += (groundAt(student.x, student.z) - student.y) * ease(12, dt);
    dodger.leap(student, mind, dt);

    const { centre } = mind.group;
    let face = null;
    if (talking) {
      if (visitor) face = yawTo(visitor.x - student.x, visitor.z - student.z);
    } else if (!threatened) face = yawTo(centre.x - student.x, centre.z - student.z);
    settle(student, mind.fromX, mind.fromZ, threatened || student.lift > 0, face, dt);

    const near = visitor && (talking || Math.hypot(visitor.x - student.x, visitor.z - student.z) < NOTICE);
    turnHead(student, near ? visitor : other === student ? null : other, dt);
    student.chat += ((speaks && student.state === 'chat' ? 1 : 0) - student.chat) * ease(5, dt);
  }

  return {
    students,
    step(dt, around) {
      if (!(dt > 0)) return;
      visitor = around.visitor;
      canStand = around.canStand ?? ANY;
      groundAt = around.groundAt ?? null;
      dodger.read(around.vehicle);

      for (const group of groups) {
        group.left -= dt;
        if (group.left <= 0) {
          group.speaker = (group.speaker + 1) % group.size;
          group.left = 2 + random() * 3;
        }
        const aside = crowded(group);
        for (let i = group.first; i < group.first + group.size; i++) {
          const student = students[i], mind = minds[i];
          mind.fromX = student.x;
          mind.fromZ = student.z;
          student.state = swept(student.x, student.z) ? 'dodge' : 'chat';
          if (student.state === 'dodge') dodger.dodge(student, mind, dt, canStand);
          else if (mind.talk <= 0) walk(student, mind, i === aside, dt);
          student.x = mind.x + mind.ox;
          student.z = mind.z + mind.oz;
        }
      }
      part();

      for (const group of groups) {
        const speaker = students[group.first + group.speaker];
        const reply = students[group.first + (group.speaker + 1) % group.size];
        // The speaker looks at the next in turn, and everyone else at the speaker.
        for (let i = group.first; i < group.first + group.size; i++) {
          const speaks = students[i] === speaker;
          act(students[i], minds[i], speaks ? reply : speaker, speaks, dt);
        }
      }
    },
    talkTo(id, seconds) {
      const mind = minds[id - firstId];
      if (mind) mind.talk = seconds;
    },
  };
}
