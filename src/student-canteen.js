import { GATE, TURNSTILES } from './canteen-works.js';
import { diningPoint } from './food-sites.js';
import { SHOPS } from './menus.js';
import { rng } from './rng.js';
import { JUMP_TIME, createDodger } from './student-dodge.js';

// Students who eat at the Engineering Canteen. Positions below are dining frame
// metres (x along the shops, z towards the counters), speeds m/s, times seconds.
// Every walk runs one way, so nobody meets head on: in by the first turnstile,
// east along the counters, down a column, west along a table aisle, then north
// up the west edge and out by the second turnstile. Each aisle starts at its own
// column and the deeper one is further east, so the two never cross.
const CYCLE = 1.4;
const NOTICE = 5;
const HEAD_LIMIT = 1.1;
const NEAR = 0.5;            // Closest a walking student comes to the visitor.
const PERSON = 0.62;         // Sideways room left when passing the visitor.
const LOOK_AHEAD = 1.8;
const SIDESTEP = 1.2;
const FOLLOW = 0.8;          // Room kept to a walker ahead.
const CLOSE = 0.47;          // Room kept to anyone standing, and the least to a walker.
const PATIENCE = 6;          // How long a blocked student waits before doing something else.
const MERGE = 1.8;           // Room to wait for before stepping into a stream of walkers.
const SIT_TIME = 0.8;
const BITE = 4.5;            // One mouthful and the pause after it.
const SEAT_Y = 0.53, TABLE_Y = 0.84;

const PASSAGE = 1.5;         // From the gate line to where a passage starts and ends.
const LANE_X = -0.33;        // Across a cage, the open pocket is west of the hub.
const INSIDE = GATE.z - PASSAGE, OUTSIDE = GATE.z + PASSAGE;
// Where students wait outside, and the way back to it.
const HOME_Z = 11.4, RETURN_Z = 12.6, ROW_END = -15.15;
const COUNTER_LANE = 6.35, COUNTER_Z = 7.1, EXIT_LANE = 4.6, WEST = -14.6;
// Beyond the ordering film's customer spot and its camera moves.
const COUNTER_X = SHOPS.map((shop) => shop.x + 2.2);
// Benches clear of the film tables, with the aisle behind each and the column
// that leads to it. `side` is -1 for the bench on the far side from the counters.
const NEAR_AISLE = { z: 3.07, column: 10 }, FAR_AISLE = { z: -0.57, column: 14.8 };
const BENCHES = [
  { row: 1.25, side: 1, aisle: NEAR_AISLE },
  { row: 1.25, side: -1, aisle: FAR_AISLE },
  { row: -2.4, side: 1, aisle: FAR_AISLE },
];
const TABLES_X = [-12.6, -7.4, -2.6, 2.6, 7.4];
const HIPS = 0.74, APPROACH = 1.25, ALONG = 0.72;
const SEATS = BENCHES.flatMap(({ row, side, aisle }) => TABLES_X.flatMap((x, i) => [-ALONG, ALONG].map((dx) => ({
  table: `${row}/${i}`, side, x: x + dx, z: row + side * HIPS, stand: row + side * APPROACH, aisle,
}))));

const origin = diningPoint(0, 0), along = diningPoint(1, 0);
const UX = along.x - origin.x, UZ = along.z - origin.z;
const worldX = (x, z) => origin.x + x * UX - z * UZ;
const worldZ = (x, z) => origin.z + x * UZ + z * UX;
for (const seat of SEATS) seat.at = { x: worldX(seat.x, seat.z), z: worldZ(seat.x, seat.z) };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
const yawTo = (dx, dz) => Math.atan2(-dx, -dz);
const smooth = (t) => t * t * (3 - 2 * t);
const ANY = () => true;

export function createCanteenMinds({ count, seed, firstId = 0, rotors = [] }) {
  const random = rng(seed);
  const between = (a, b) => a + (b - a) * random();
  const dodger = createDodger(), { swept } = dodger;
  // The turnstile of each cage, and the student passing through it.
  const cages = TURNSTILES.map((x) => {
    const cx = worldX(x, GATE.z), cz = worldZ(x, GATE.z);
    return {
      x, cx, cz, holder: null,
      rotor: rotors.find((r) => Math.hypot(r.cage.x - cx, r.cage.z - cz) < 0.5) ?? null,
      entries: [INSIDE, OUTSIDE].map((z) => ({ x: worldX(x + LANE_X, z), z: worldZ(x + LANE_X, z) })),
    };
  });
  const students = [], minds = [];
  const point = { x: 0, z: 0 }, far = { x: 1e6, z: 1e6 };
  let visitor = null, canStand = ANY, groundAt = null;

  // A path is a short queue of points. `cage` marks the far end of a passage, and
  // `join` a point where the student steps into another stream and gives way.
  function clear(mind) {
    mind.at = mind.length = 0;
    mind.joining = mind.merging = false;
  }

  function go(mind, x, z, cage = -1, join = false) {
    const next = mind.path[mind.length++];
    next.x = worldX(x, z);
    next.z = worldZ(x, z);
    next.cage = cage;
    next.join = join;
  }

  const inCage = (cage, mind) => Math.hypot(mind.x - cage.cx, mind.z - cage.cz) < 1;
  const visitorNear = (p, reach) => !!visitor && Math.hypot(visitor.x - p.x, visitor.z - p.z) < reach;
  const cageBusy = (cage, reach = 1) => !!visitor
    && (cage.rotor?.near(visitor) || visitorNear(cage.entries[0], reach) || visitorNear(cage.entries[1], reach));
  // Whether the student is inside, or about to step out of, either cage.
  const atGate = (mind) => Math.min(
    Math.hypot(mind.x - cages[0].cx, mind.z - cages[0].cz),
    Math.hypot(mind.x - cages[1].cx, mind.z - cages[1].cz),
  ) < PASSAGE + 0.6;

  function turnedBack() {
    for (const mind of minds) if (mind.stage === 'leave' && !mind.out) return true;
    return false;
  }

  function release(mind) {
    for (const cage of cages) if (cage.holder === mind) cage.holder = null;
  }

  const taken = (key, value, but) => minds.some((m) => m !== but && m[key] === value);

  // Friends go in pairs and take the seat opposite or beside one another.
  function chooseSeat(mind, westOf = Infinity) {
    const open = (i) => !taken('seat', i, mind) && SEATS[i].x < westOf
      && !visitorNear(SEATS[i].at, 1.2);
    const friend = SEATS[minds[mind.index ^ 1]?.seat];
    // Otherwise a table of one's own, then any seat.
    const start = Math.floor(random() * SEATS.length);
    let own = -1, any = -1;
    for (let k = 0; k < SEATS.length; k++) {
      const i = (start + k) % SEATS.length, seat = SEATS[i];
      if (!open(i)) continue;
      // Beside or opposite, not across a corner.
      if (friend && seat.table === friend.table && (seat.side === friend.side || Math.abs(seat.x - friend.x) < 0.1)) return i;
      if (own < 0 && !minds.some((m) => m !== mind && SEATS[m.seat]?.table === seat.table)) own = i;
      if (any < 0) any = i;
    }
    return own < 0 ? any : own;
  }

  // Outbound, from the west edge or from a queue at the other cage.
  function toCage(mind, k) {
    mind.out = k;
    const x = cages[k].x + LANE_X;
    // A queue turning back goes straight across, away from those behind it.
    if (k) go(mind, x, EXIT_LANE);
    go(mind, x, INSIDE);
    go(mind, x, OUTSIDE, k);
    // Back along the far side of the waiting row, clear of the way in. The near
    // gate comes out under the row, so it goes round the east end and further
    // out, where nobody from the far gate walks the other way.
    const back = k ? RETURN_Z : RETURN_Z + 1;
    if (k) go(mind, x, back);
    else {
      go(mind, ROW_END, HOME_Z - 0.6);
      go(mind, ROW_END, back);
    }
    go(mind, mind.homeX, back);
    go(mind, mind.homeX, HOME_Z);
  }

  // Given a seat's aisle, goes west along it before turning north.
  function leave(mind, aisle, x) {
    mind.stage = 'leave';
    clear(mind);
    if (aisle !== undefined) {
      go(mind, Math.max(WEST + 0.9, x - 0.5), aisle, -1, true);
      go(mind, WEST + 0.9, aisle);
      go(mind, WEST, aisle, -1, true);
    }
    go(mind, WEST, EXIT_LANE);
    toCage(mind, 1);
  }

  function enter(mind, counter) {
    mind.stage = 'enter';
    mind.counter = counter;
    cages[0].holder = mind;
    clear(mind);
    const x = cages[0].x + LANE_X;
    go(mind, mind.homeX, HOME_Z - 0.8);
    go(mind, x, OUTSIDE);
    go(mind, x, INSIDE, 0);
    go(mind, x + 0.9, COUNTER_LANE);
    go(mind, COUNTER_X[counter] - 0.7, COUNTER_LANE);
    go(mind, COUNTER_X[counter], COUNTER_Z);
  }

  // From `x`, on the counter lane, to the seat by its aisle's column.
  function seek(mind, x) {
    const { x: seatX, stand, aisle } = SEATS[mind.seat];
    mind.stage = 'seek';
    clear(mind);
    go(mind, x + 0.6, COUNTER_LANE, -1, true);
    go(mind, aisle.column, COUNTER_LANE);
    go(mind, aisle.column, aisle.z);
    go(mind, seatX + 0.4, aisle.z);
    go(mind, seatX, stand);
  }

  function arrive(mind) {
    release(mind);
    if (mind.stage === 'enter') {
      mind.stage = 'counter';
      mind.timer = between(5, 10);
    } else if (mind.stage === 'seek') {
      mind.stage = 'settle';
      mind.fromX = mind.x + mind.ox;
      mind.fromZ = mind.z + mind.oz;
      mind.ox = mind.oz = 0;
    } else if (mind.stage === 'leave') {
      mind.stage = 'away';
      mind.timer = between(8, 20);
    }
  }

  // Whether stepping to (x, z) would crowd another student.
  function crowds(student, mind, x, z) {
    for (const other of minds) {
      if (other === mind) continue;
      const them = students[other.index];
      if (them.sit > 0) continue;
      const to = Math.hypot(x - them.x, z - them.z);
      if (to >= Math.hypot(student.x - them.x, student.z - them.z)) continue;
      if (to < CLOSE) return true;
      if (other.merging && !mind.merging && to < 1 && (them.x - student.x) * mind.fx + (them.z - student.z) * mind.fz > 0) return true;
      if (to >= FOLLOW || !them.speed) continue;
      const ahead = (them.x - student.x) * mind.fx + (them.z - student.z) * mind.fz > 0;
      const theirs = (student.x - them.x) * other.fx + (student.z - them.z) * other.fz > 0;
      // Two who see each other ahead are merging, and the later one gives way.
      if (ahead && (!theirs || other.index < mind.index)) return true;
    }
    return false;
  }

  // A side has to be near, and free both here and level with the visitor.
  function sideFree(mind, o, ahead) {
    const x = mind.x + mind.fz * o, z = mind.z - mind.fx * o, a = Math.max(0, ahead);
    return Math.abs(o) < 0.9 && canStand(x, z) && canStand(x + mind.fx * a, z + mind.fz * a);
  }

  // Sideways offset that passes the visitor, or false when neither side is free.
  function passBy(mind) {
    let goalX = 0, goalZ = 0;
    if (visitor) {
      const dx = visitor.x - mind.x, dz = visitor.z - mind.z;
      const ahead = dx * mind.fx + dz * mind.fz, side = dx * mind.fz - dz * mind.fx;
      if (ahead > -PERSON && ahead < LOOK_AHEAD && Math.abs(side) < PERSON) {
        const first = side > 0 ? side - PERSON : side + PERSON;
        let o = first;
        if (!sideFree(mind, o, ahead)) o = 2 * side - first;
        if (!sideFree(mind, o, ahead)) return false;
        goalX = mind.fz * o;
        goalZ = -mind.fx * o;
      }
    }
    mind.goalX = goalX;
    mind.goalZ = goalZ;
    return true;
  }

  // Whether someone is already where this student is about to step in.
  function busy(mind, at) {
    for (const other of minds) {
      const them = students[other.index];
      // Anyone held up is left out: waiting for them could last for ever.
      if (other === mind || other.joining || other.stuck >= PATIENCE || them.sit > 0) continue;
      // Someone queued behind is not in the stream being joined.
      const behind = other.fx * mind.fx + other.fz * mind.fz > 0.9
        && (them.x - mind.x) * mind.fx + (them.z - mind.z) * mind.fz < 0;
      if (!behind && Math.hypot(them.x - at.x, them.z - at.z) < MERGE) return true;
    }
    return false;
  }

  // Whether (x, z) would press in on the visitor.
  const closer = (student, x, z) => !!visitor && Math.hypot(x - visitor.x, z - visitor.z) < NEAR
    && Math.hypot(x - visitor.x, z - visitor.z) < Math.hypot(student.x - visitor.x, student.z - visitor.z);

  function dodging(student, mind) {
    if (!visitor || !(mind.goalX || mind.goalZ)) return false;
    const dx = visitor.x - student.x, dz = visitor.z - student.z;
    const ahead = dx * mind.fx + dz * mind.fz;
    return ahead > 0 && ahead < 1 && Math.abs(dx * mind.fz - dz * mind.fx) < NEAR;
  }

  // Steps sideways without going on, where there is room.
  function shift(student, mind, ox, oz) {
    const x = mind.x + ox, z = mind.z + oz;
    if (!canStand(x, z) || closer(student, x, z) || crowds(student, mind, x, z)) return;
    mind.ox = ox;
    mind.oz = oz;
  }

  function walk(student, mind, dt) {
    const next = mind.path[mind.at];
    const passing = next.cage >= 0 ? cages[next.cage] : null;
    const dx = next.x - mind.x, dz = next.z - mind.z;
    const left = Math.hypot(dx, dz);
    if (left > 0.05) {
      mind.fx = dx / left;
      mind.fz = dz / left;
    }
    // A queue the visitor holds up at the far gate turns back to the near one.
    if (mind.stage === 'leave' && mind.stuck > PATIENCE && mind.out === 1 && !(passing && inCage(passing, mind))
      && cageBusy(cages[1], 2.5) && !cages[0].holder && !cageBusy(cages[0])) {
      clear(mind);
      toCage(mind, 0);
      // Held from now, so nobody comes in while this student walks up to it.
      cages[0].holder = mind;
      mind.stuck = 0;
      return;
    }
    if (passing && !inCage(passing, mind) && (passing.holder && passing.holder !== mind || cageBusy(passing))) {
      mind.stuck += dt;
      return;
    }
    if (passing) passing.holder = mind;
    mind.joining = next.join && busy(mind, next);
    if (mind.joining) return;
    // Once on the way, the others give way until the step is done.
    if (next.join) mind.merging = true;
    next.join = false;

    // Nobody stops or swerves between the bars.
    if (!passing && !passBy(mind)) {
      blocked(mind, dt, left);
      return;
    }
    const sx = (passing ? 0 : mind.goalX) - mind.ox, sz = (passing ? 0 : mind.goalZ) - mind.oz;
    const k = Math.min(1, SIDESTEP * dt / (Math.hypot(sx, sz) || 1));
    let ox = mind.ox + sx * k, oz = mind.oz + sz * k;
    const step = Math.min(left, mind.pace * dt);
    const x = mind.x + mind.fx * step, z = mind.z + mind.fz * step;
    if (!passing) {
      // Walking on beside the path would hit something: come back to it first.
      if ((ox || oz) && !canStand(x + ox, z + oz)) {
        shift(student, mind, mind.ox * (1 - k), mind.oz * (1 - k));
        mind.stuck += dt;
        return;
      }
      // Gets out to the side before drawing level with the visitor.
      if (dodging(student, mind) || closer(student, x + ox, z + oz)) {
        shift(student, mind, ox, oz);
        blocked(mind, dt, left);
        return;
      }
    }
    if (!(passing && inCage(passing, mind)) && crowds(student, mind, x + ox, z + oz)) {
      // Sidestepping may be what is in the way, so try going straight on.
      if ((ox === mind.ox && oz === mind.oz) || crowds(student, mind, x + mind.ox, z + mind.oz)) {
        shift(student, mind, ox, oz);
        mind.stuck += dt;
        return;
      }
      ox = mind.ox;
      oz = mind.oz;
    }
    mind.ox = ox;
    mind.oz = oz;
    mind.stuck = 0;
    point.x = x;
    point.z = z;
    passing?.rotor?.push(point, mind.x, mind.z);
    mind.x = point.x;
    mind.z = point.z;
    if (Math.hypot(next.x - mind.x, next.z - mind.z) < (passing ? 0.3 : 0.02)) advance(mind);
  }

  function advance(mind) {
    if (mind.path[mind.at].cage >= 0) release(mind);
    mind.at++;
    mind.stuck = 0;
    mind.merging = false;
    if (mind.at === mind.length) arrive(mind);
  }

  // The visitor is in the way. After a while, give up on a destination close by.
  // Points on the way are never skipped: cutting a corner would cross a table.
  function blocked(mind, dt, left) {
    mind.stuck += dt;
    if (mind.stuck < PATIENCE || left > 1.3 || mind.at < mind.length - (mind.stage === 'seek' ? 2 : 1)) return;
    const seat = SEATS[mind.seat];
    if (mind.stage === 'seek') {
      // Someone is where this student meant to sit: try further west.
      mind.seat = chooseSeat(mind, seat.x - 1);
      if (mind.seat < 0 || SEATS[mind.seat].aisle !== seat.aisle) {
        mind.seat = -1;
        mind.food = false;
        leave(mind, seat.aisle.z, seat.x);
        return;
      }
      clear(mind);
      go(mind, SEATS[mind.seat].x, seat.aisle.z);
      go(mind, SEATS[mind.seat].x, SEATS[mind.seat].stand);
      mind.stuck = 0;
      return;
    }
    advance(mind);
  }

  // Puts the hips `k` of the way from where the student stood to the seat.
  function sitAt(student, mind, k) {
    const seat = SEATS[mind.seat], e = smooth(k);
    mind.x = mind.fromX + (seat.at.x - mind.fromX) * e;
    mind.z = mind.fromZ + (seat.at.z - mind.fromZ) * e;
    student.sit = k;
  }

  // Towards the table.
  const facing = (seat) => yawTo(UZ * seat.side, -UX * seat.side);

  function eating(student, mind, dt) {
    mind.timer -= dt;
    mind.bite = (mind.bite + dt) % BITE;
    const phase = mind.bite / 2.2;
    student.eat = mind.talk > 0 || phase >= 1 ? 0 : Math.sin(Math.PI * phase) ** 2;
    const friend = students[mind.index ^ 1];
    // Table talk comes and goes, in the pauses between mouthfuls.
    const chatting = friend?.sit === 1 && SEATS[minds[mind.index ^ 1].seat].table === SEATS[mind.seat].table
      ? Math.max(0, Math.sin(mind.clock * 0.35 + (mind.index >> 1))) : 0;
    student.chat += (chatting * (1 - student.eat) - student.chat) * ease(4, dt);
    if (mind.timer <= 0) {
      mind.stage = 'rise';
      mind.food = false;
      student.eat = student.chat = 0;
    }
  }

  function think(student, mind, dt) {
    const fromX = student.x, fromZ = student.z;
    const seated = student.sit > 0;
    const caged = (cages[0].holder === mind && inCage(cages[0], mind)) || (cages[1].holder === mind && inCage(cages[1], mind));
    const threatened = !seated && !caged && swept(fromX, fromZ);
    mind.talk = Math.max(0, mind.talk - dt);
    mind.clock += dt;
    let face = null;

    if (threatened) dodger.dodge(student, mind, dt, canStand);
    else if (mind.talk > 0 && !seated && !atGate(mind)) {
      if (visitor) face = yawTo(visitor.x - fromX, visitor.z - fromZ);
    } else if (mind.stage === 'away') {
      mind.timer -= dt;
      // In by the near gate, once it and a counter are free, and nobody who
      // turned back to it is still on the way out.
      if (mind.timer <= 0 && !cages[0].holder && !cageBusy(cages[0]) && !turnedBack()) {
        const start = Math.floor(random() * COUNTER_X.length);
        for (let k = 0; k < COUNTER_X.length; k++) {
          const counter = (start + k) % COUNTER_X.length;
          if (taken('counter', counter, mind)) continue;
          enter(mind, counter);
          break;
        }
      }
    } else if (mind.stage === 'counter') {
      face = yawTo(-UZ, UX);
      mind.timer -= dt;
      if (mind.timer <= 0) {
        const seat = chooseSeat(mind);
        if (seat >= 0) {
          const x = COUNTER_X[mind.counter];
          mind.seat = seat;
          mind.food = true;
          mind.counter = -1;
          seek(mind, x);
        }
      }
    } else if (mind.stage === 'settle') {
      face = facing(SEATS[mind.seat]);
      sitAt(student, mind, Math.min(1, student.sit + dt / SIT_TIME));
      if (student.sit === 1) {
        mind.stage = 'eat';
        mind.timer = between(90, 170);
        mind.bite = random() * BITE;
      }
    } else if (mind.stage === 'eat') eating(student, mind, dt);
    else if (mind.stage === 'rise') {
      // Stays seated while the visitor stands where the student would get up.
      point.x = mind.fromX;
      point.z = mind.fromZ;
      if (student.sit < 1 || !visitorNear(point, 2 * NEAR)) {
        sitAt(student, mind, Math.max(0, student.sit - dt / SIT_TIME));
        if (student.sit === 0) {
          const seat = SEATS[mind.seat];
          mind.seat = -1;
          leave(mind, seat.aisle.z, seat.x);
        }
      }
    } else walk(student, mind, dt);

    // Someone who jumped aside while standing still steps back.
    if (!threatened && (mind.stage === 'away' || mind.stage === 'counter') && (mind.ox || mind.oz)) {
      const k = Math.max(0, 1 - SIDESTEP * dt / Math.hypot(mind.ox, mind.oz));
      shift(student, mind, mind.ox * k, mind.oz * k);
    }

    student.x = mind.x + mind.ox;
    student.z = mind.z + mind.oz;
    student.y = groundAt ? groundAt(student.x, student.z) : 0;
    student.food = mind.food;
    dodger.leap(student, mind, dt);

    const dx = student.x - fromX, dz = student.z - fromZ;
    const moved = threatened || seated || student.sit > 0 || student.lift > 0 ? 0 : Math.hypot(dx, dz);
    student.speed = moved / dt;
    student.phase = (student.phase + moved / CYCLE * 2 * Math.PI) % (2 * Math.PI);
    if (moved > 0.2 * dt) face = yawTo(dx, dz);
    if (face !== null) student.yaw = wrap(student.yaw + wrap(face - student.yaw) * ease(8, dt));

    // Friends waiting outside talk while they are both there.
    const resting = mind.stage === 'away' && minds[mind.index ^ 1]?.stage === 'away';
    if (student.sit === 0) {
      const chatting = resting ? 0.5 + 0.5 * Math.sin(mind.clock * 0.9 + mind.index * 2) : 0;
      student.chat += (chatting - student.chat) * ease(4, dt);
    }
    student.state = threatened ? 'dodge' : mind.talk > 0 ? 'talk' : student.sit > 0 ? 'sit'
      : resting ? 'chat' : moved > 0 ? 'walk' : 'wait';

    let head = 0;
    if (visitor && Math.hypot(visitor.x - student.x, visitor.z - student.z) < NOTICE) {
      const to = wrap(yawTo(visitor.x - student.x, visitor.z - student.z) - student.yaw);
      // Someone behind the shoulder is out of sight, unless they have just spoken.
      if (Math.abs(to) < 2.2 || mind.talk > 0) head = Math.max(-HEAD_LIMIT, Math.min(HEAD_LIMIT, to));
    }
    student.headYaw += (head - student.headYaw) * ease(5, dt);
  }

  for (let i = 0; i < count; i++) {
    // One row of waiting places north of the gates, out of both gate paths.
    const homeX = -20.7 + i * 0.56;
    minds.push({
      index: i, stage: 'away', timer: 0, pace: between(1.05, 1.4), x: worldX(homeX, HOME_Z), z: worldZ(homeX, HOME_Z),
      homeX, ox: 0, oz: 0, goalX: 0, goalZ: 0, fx: 0, fz: 0, fromX: 0, fromZ: 0, at: 0, length: 0,
      path: Array.from({ length: 12 }, () => ({ x: 0, z: 0, cage: -1, join: false })),
      seat: -1, counter: -1, out: 0, joining: false, merging: false, food: false, talk: 0, stuck: 0, bite: 0, clock: random() * 20, jump: JUMP_TIME,
    });
    students.push({
      id: firstId + i, gender: i % 2 ? 'female' : 'male', look: Math.floor(random() * 6),
      x: minds[i].x, y: 0, z: minds[i].z, yaw: yawTo(UZ, -UX), speed: 0, phase: random() * 2 * Math.PI, lift: 0, headYaw: 0,
      state: 'wait', sit: 0, eat: 0, food: false, bag: false, chat: 0, seatY: SEAT_Y, tableY: TABLE_Y,
    });
  }

  // The canteen is already busy: most are eating, some are at the counters and
  // the rest are outside, coming at different times.
  const eaters = Math.ceil(count * 0.6), queuing = Math.min(COUNTER_X.length, Math.round(count * 0.2));
  minds.forEach((mind, i) => {
    const student = students[i];
    if (i < eaters) {
      mind.seat = chooseSeat(mind);
      const seat = SEATS[mind.seat];
      mind.stage = 'eat';
      mind.food = student.food = true;
      mind.timer = between(15, 160);
      mind.bite = random() * BITE;
      mind.fromX = worldX(seat.x, seat.stand);
      mind.fromZ = worldZ(seat.x, seat.stand);
      sitAt(student, mind, 1);
      student.yaw = facing(seat);
      student.state = 'sit';
    } else if (i < eaters + queuing) {
      mind.stage = 'counter';
      mind.counter = i - eaters;
      mind.timer = between(1, 8);
      mind.x = worldX(COUNTER_X[mind.counter], COUNTER_Z);
      mind.z = worldZ(COUNTER_X[mind.counter], COUNTER_Z);
      student.yaw = yawTo(-UZ, UX);
    } else mind.timer = (i - eaters - queuing) * 6;
    student.x = mind.x;
    student.z = mind.z;
  });

  return {
    students,
    step(dt, around) {
      if (!(dt > 0)) return;
      visitor = around.visitor;
      canStand = around.canStand ?? ANY;
      groundAt = around.groundAt ?? null;
      dodger.read(around.vehicle);
      for (let i = 0; i < count; i++) think(students[i], minds[i], dt);
      // The page only settles rotors for the visitor, and not from the air.
      for (const { rotor, holder } of cages) {
        if (rotor && !(visitor && rotor.near(visitor))) rotor.update(dt, holder ?? far);
      }
    },
    talkTo(id, seconds) {
      const mind = minds[id - firstId];
      if (mind) mind.talk = seconds;
    },
  };
}
