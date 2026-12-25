import { rng } from './rng.js';
import { JUMP_TIME, MARGIN, createDodger } from './student-dodge.js';

// Distances in metres, speeds in m/s, times in seconds.
const LANE = 0.4;            // Each direction walks this far left of the route, unless a point sets its own `lane`.
const PASSING = 0.3;         // Where lanes are narrower than this, the two directions take turns.
const GAP = 0.8;             // Closest one walker follows another.
const CYCLE = 1.4;           // Ground covered by one stride cycle.
const PERSON = 0.65;         // Sideways room left when passing the visitor.
const NEAR = 0.5;            // A student never walks closer to the visitor than this.
const NOTICE = 5;
const HEAD_LIMIT = 1.1;
const SIDESTEP = 1.2;
const SIDE_LIMIT = 2;
const LOOK_AHEAD = 1.8;
const ANY = () => true;

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
export const yawTo = (dx, dz) => Math.atan2(-dx, -dz);

// Speed, stride and body turn after a step from (fromX, fromZ). A walking student
// faces the way they go, and one standing faces `face`, unless it is null.
export function settle(student, fromX, fromZ, still, face, dt) {
  const dx = student.x - fromX, dz = student.z - fromZ;
  const moved = still ? 0 : Math.hypot(dx, dz);
  student.speed = moved / dt;
  student.phase = (student.phase + moved / CYCLE * 2 * Math.PI) % (2 * Math.PI);
  if (moved > 0.2 * dt) face = yawTo(dx, dz);
  if (face !== null) student.yaw = wrap(student.yaw + wrap(face - student.yaw) * ease(8, dt));
}

// Eases the head towards `target`, or back to the front when it is null.
export function turnHead(student, target, dt) {
  let head = 0;
  if (target) {
    const to = wrap(yawTo(target.x - student.x, target.z - student.z) - student.yaw);
    // Someone behind the shoulder is out of sight.
    if (Math.abs(to) < 2.2) head = Math.max(-HEAD_LIMIT, Math.min(HEAD_LIMIT, to));
  }
  student.headYaw += (head - student.headYaw) * ease(5, dt);
}

// `firstId` keeps ids apart when several groups of students share the campus.
export function createMinds({ count, route, seed, firstId = 0, bags = false }) {
  const random = rng(seed);
  const ends = [0];
  for (let i = 1; i < route.length; i++) {
    ends.push(ends[i - 1] + Math.hypot(route[i].x - route[i - 1].x, route[i].z - route[i - 1].z));
  }
  const length = ends[ends.length - 1];
  // Stretches of route, in metres from its start, too narrow for two to pass.
  const narrows = [];
  route.forEach((point, i) => {
    if ((point.lane ?? LANE) >= PASSING) return;
    if (i && (route[i - 1].lane ?? LANE) < PASSING) narrows[narrows.length - 1].to = ends[i];
    else narrows.push({ from: ends[i], to: ends[i] });
  });

  // Both lanes and the two half turns form one loop, so nobody meets head on
  // and keeping order round the loop stops anyone walking through another.
  const radius = Math.min(LANE, length / 2);
  const leg = length - 2 * radius;
  const cap = Math.PI * radius;
  const loop = 2 * (leg + cap) || 1;
  const gap = Math.min(GAP, loop / (1.5 * count));

  const low = { x: 0, y: 0, z: 0 }, high = { x: 0, y: 0, z: 0 };
  // Point on the loop: position, forward (fx, fz) and left (fz, -fx).
  const lane = { x: 0, y: 0, z: 0, half: LANE, fx: 0, fz: -1 };
  const dodger = createDodger(), { car, swept } = dodger;
  const goal = { x: 0, z: 0 };
  let visitor = null, canStand = ANY, groundAt = null;

  function onRoute(s, out) {
    let i = 1;
    while (i < ends.length - 1 && ends[i] < s) i++;
    const a = route[i - 1], b = route[i];
    const k = Math.min(1, Math.max(0, (s - ends[i - 1]) / (ends[i] - ends[i - 1] || 1)));
    out.x = a.x + (b.x - a.x) * k;
    out.y = a.y + (b.y - a.y) * k;
    out.z = a.z + (b.z - a.z) * k;
    const wide = a.lane ?? LANE;
    out.half = wide + ((b.lane ?? LANE) - wide) * k;
  }

  // Metres along the route at loop position p, and whether that leg heads back.
  const goesBack = (p) => p >= leg + cap;
  const routeAt = (p) => {
    const q = goesBack(p) ? p - leg - cap : p, s = Math.min(length - radius, radius + q);
    return goesBack(p) ? length - s : s;
  };

  // Whether a step from p to next would meet someone inside a narrow stretch.
  function mustWait(p, next) {
    const s = routeAt(p), to = routeAt(next), back = goesBack(next);
    for (const { from, to: end } of narrows) {
      if (to < from || to > end || (s >= from && s <= end)) continue;
      for (const other of minds) {
        const at = routeAt(other.p);
        if (goesBack(other.p) !== back && at >= from && at <= end) return true;
      }
    }
    return false;
  }

  function onLoop(p) {
    const back = p >= leg + cap;
    const q = back ? p - leg - cap : p;
    const turning = q > leg;
    const s = turning ? (back ? radius : length - radius) : (back ? length - radius - q : radius + q);
    // The chord across a metre of route keeps the lane unbroken round a bend.
    onRoute(s - 0.5, low);
    onRoute(s + 0.5, high);
    const span = Math.hypot(high.x - low.x, high.z - low.z) || 1;
    const tx = (high.x - low.x) / span, tz = (high.z - low.z) / span;
    onRoute(s, lane);
    const angle = turning ? (q - leg) / radius : 0;
    const way = back ? -1 : 1;
    const left = way * (turning ? radius * Math.cos(angle) : Math.min(radius, lane.half)), on = way * radius * Math.sin(angle);
    lane.x += tz * left + tx * on;
    lane.z += -tx * left + tz * on;
    lane.fx = way * (tx * Math.cos(angle) - tz * Math.sin(angle));
    lane.fz = way * (tz * Math.cos(angle) + tx * Math.sin(angle));
  }

  // Whether moving from (ax, az) to (bx, bz) would enter the vehicle's path or crowd the visitor.
  function blocked(ax, az, bx, bz) {
    if (swept(bx, bz) && !swept(ax, az)) return true;
    if (!visitor) return false;
    const to = Math.hypot(bx - visitor.x, bz - visitor.z);
    return to < NEAR && to < Math.hypot(ax - visitor.x, az - visitor.z);
  }

  // Sets goal to the sideways offset that passes an obstacle of the given half
  // sizes, or returns false when neither side is free.
  function passBy(x, z, halfSide, halfAlong) {
    const dx = x - lane.x, dz = z - lane.z;
    const ahead = dx * lane.fx + dz * lane.fz;
    const side = dx * lane.fz - dz * lane.fx;
    if (ahead < -halfAlong || ahead > halfAlong + LOOK_AHEAD || Math.abs(side) >= halfSide) return true;
    // The left is the outer side, clear of people coming the other way.
    const left = side + halfSide, right = side - halfSide;
    const first = Math.abs(left) <= Math.abs(right) ? left : right;
    for (let i = 0; i < 2; i++) {
      const o = i ? left + right - first : first;
      const gx = lane.fz * o, gz = -lane.fx * o;
      if (Math.abs(o) <= SIDE_LIMIT && canStand(lane.x + gx, lane.z + gz)) {
        goal.x = gx;
        goal.z = gz;
        return true;
      }
    }
    return false;
  }

  function steer() {
    goal.x = 0;
    goal.z = 0;
    if (car.on && !car.moving) {
      // The vehicle's half sizes seen across and along the lane.
      const c = Math.abs(lane.fx * car.fx + lane.fz * car.fz), s = Math.abs(lane.fz * car.fx - lane.fx * car.fz);
      const across = car.hu * c + car.hv * s + MARGIN + 0.1, along = car.hv * c + car.hu * s + MARGIN;
      if (!passBy(car.x, car.z, across, along)) return false;
      if (goal.x || goal.z) return true;
    }
    return !visitor || passBy(visitor.x, visitor.z, PERSON, PERSON);
  }

  function think(student, mind, leader, dt) {
    onLoop(mind.p);
    const fromX = student.x, fromZ = student.z;
    const threatened = swept(fromX, fromZ);
    mind.talk = Math.max(0, mind.talk - dt);
    let state = 'walk', face = null;

    if (threatened) {
      state = 'dodge';
      dodger.dodge(student, mind, dt, canStand);
    } else if (mind.talk > 0) {
      state = 'talk';
      if (visitor) face = yawTo(visitor.x - fromX, visitor.z - fromZ);
    } else if (car.moving && swept(lane.x, lane.z)) {
      state = 'dodge';
    } else if (steer()) {
      const dx = goal.x - mind.ox, dz = goal.z - mind.oz;
      const far = Math.hypot(dx, dz);
      if (far > 0) {
        const k = Math.min(1, SIDESTEP * dt / far);
        const x = lane.x + mind.ox, z = lane.z + mind.oz;
        if (!blocked(x, z, x + dx * k, z + dz * k)) {
          mind.ox += dx * k;
          mind.oz += dz * k;
        }
      }
      let room = loop, hurry = 1;
      if (leader !== mind) {
        const ahead = (leader.p - mind.p + loop) % loop;
        room = ahead - gap;
        // Nobody overtakes, so an even spread keeps a queue from forming behind the slowest.
        hurry = Math.min(1.15, 0.5 + 0.5 * ahead * count / loop);
      }
      const step = Math.max(0, Math.min(mind.pace * hurry * dt, room));
      const x = lane.x + mind.ox, z = lane.z + mind.oz;
      const p = (mind.p + step) % loop;
      onLoop(p);
      if (!mustWait(mind.p, p) && !blocked(x, z, lane.x + mind.ox, lane.z + mind.oz)) mind.p = p;
      else onLoop(mind.p);
    }

    student.x = lane.x + mind.ox;
    student.z = lane.z + mind.oz;
    // A student who leaves the route steps down to the ground there.
    if (groundAt) student.y += (groundAt(student.x, student.z) - student.y) * ease(12, dt);
    else student.y = lane.y;
    student.state = state;

    dodger.leap(student, mind, dt);

    settle(student, fromX, fromZ, state === 'dodge' || student.lift > 0, face, dt);
    const near = visitor && Math.hypot(visitor.x - student.x, visitor.z - student.z) < NOTICE;
    turnHead(student, near ? visitor : null, dt);
  }

  const students = [], minds = [];
  for (let i = 0; i < count; i++) {
    const p = (i + 0.3 + random() * 0.4) * loop / count;
    onLoop(p);
    minds.push({ p, pace: 1.1 + random() * 0.4, ox: 0, oz: 0, talk: 0, jump: JUMP_TIME });
    students.push({
      id: firstId + i, gender: i % 2 ? 'female' : 'male', look: Math.floor(random() * 6),
      x: lane.x, y: lane.y, z: lane.z, yaw: yawTo(lane.fx, lane.fz),
      speed: 0, phase: random() * 2 * Math.PI, lift: 0, headYaw: 0, state: 'walk',
    });
    // Three in four carry a bag. No random draw, so nothing else about them changes.
    if (bags) students[i].bag = i % 4 !== 3;
  }

  return {
    students,
    step(dt, around) {
      if (!(dt > 0)) return;
      visitor = around.visitor;
      canStand = around.canStand ?? ANY;
      groundAt = around.groundAt ?? null;
      dodger.read(around.vehicle);
      for (let i = 0; i < count; i++) think(students[i], minds[i], minds[(i + 1) % count], dt);
    },
    talkTo(id, seconds) {
      const mind = minds[id - firstId];
      if (mind) mind.talk = seconds;
    },
  };
}
