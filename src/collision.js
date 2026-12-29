export function pushOutOfCircle(p, radius, c) {
  const dx = p.x - c.x;
  const dz = p.z - c.z;
  const min = radius + c.r;
  const d2 = dx * dx + dz * dz;
  if (d2 >= min * min) return false;
  const d = Math.sqrt(d2);
  if (d < 1e-6) {
    p.x = c.x + min;
    return true;
  }
  p.x = c.x + (dx / d) * min;
  p.z = c.z + (dz / d) * min;
  return true;
}

export function pushOutOfBox(p, radius, b) {
  const cx = Math.min(Math.max(p.x, b.minX), b.maxX);
  const cz = Math.min(Math.max(p.z, b.minZ), b.maxZ);
  const dx = p.x - cx;
  const dz = p.z - cz;
  const d2 = dx * dx + dz * dz;
  if (d2 > 1e-12) {
    if (d2 >= radius * radius) return false;
    const d = Math.sqrt(d2);
    p.x = cx + (dx / d) * radius;
    p.z = cz + (dz / d) * radius;
    return true;
  }
  const exits = [
    [p.x - b.minX, -1, 0],
    [b.maxX - p.x, 1, 0],
    [p.z - b.minZ, 0, -1],
    [b.maxZ - p.z, 0, 1],
  ].sort((a, b2) => a[0] - b2[0]);
  const [dist, sx, sz] = exits[0];
  p.x += sx * (dist + radius);
  p.z += sz * (dist + radius);
  return true;
}

export function keepInside(p, radius, bound) {
  if (bound.r === undefined) {
    const x = Math.min(Math.max(p.x, bound.minX + radius), bound.maxX - radius);
    const z = Math.min(Math.max(p.z, bound.minZ + radius), bound.maxZ - radius);
    if (x === p.x && z === p.z) return false;
    p.x = x;
    p.z = z;
    return true;
  }
  const d = Math.hypot(p.x - bound.x, p.z - bound.z);
  const max = bound.r - radius;
  if (d <= max) return false;
  p.x = bound.x + ((p.x - bound.x) / d) * max;
  p.z = bound.z + ((p.z - bound.z) / d) * max;
  return true;
}

export function pushOutOfObb(p, radius, o) {
  const dx = p.x - o.x;
  const dz = p.z - o.z;
  const local = { x: dx * o.ux + dz * o.uz, z: -dx * o.uz + dz * o.ux };
  if (!pushOutOfBox(local, radius, { minX: -o.hu, maxX: o.hu, minZ: -o.hv, maxZ: o.hv })) return false;
  p.x = o.x + local.x * o.ux - local.z * o.uz;
  p.z = o.z + local.x * o.uz + local.z * o.ux;
  return true;
}

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, limit) => Math.min(Math.max(v, -limit), limit);

export function pushOutOfArc(p, radius, a) {
  const dx = p.x - a.x;
  const dz = p.z - a.z;
  const d = Math.hypot(dx, dz);
  // Dead centre has no direction to be pushed in, and the ring is too far to touch.
  if (d < 1e-9 && a.rIn >= radius) return false;
  const rel = wrap(Math.atan2(dx, dz) - a.mid);
  const inAngle = Math.abs(rel) <= a.half;
  if (inAngle && d > a.rIn && d < a.rOut) {
    const toEdge = d * Math.sin(a.half - Math.abs(rel));
    const options = [
      [a.rOut - d, 'out'],
      [d - a.rIn, 'in'],
      [toEdge, 'edge'],
    ].sort((m, n) => m[0] - n[0]);
    const [dist, kind] = options[0];
    if (kind === 'edge') {
      const e = a.mid + Math.sign(rel) * a.half;
      const s = Math.sign(rel);
      p.x += s * Math.cos(e) * (dist + radius);
      p.z += -s * Math.sin(e) * (dist + radius);
    } else {
      const target = kind === 'out' ? a.rOut + radius : Math.max(a.rIn - radius, 0);
      p.x = a.x + (dx / d) * target;
      p.z = a.z + (dz / d) * target;
    }
    return true;
  }
  let cx;
  let cz;
  if (inAngle) {
    const rc = Math.min(Math.max(d, a.rIn), a.rOut);
    cx = (dx / d) * rc;
    cz = (dz / d) * rc;
  } else {
    const e = a.mid + Math.sign(rel) * a.half;
    const t = Math.min(Math.max(dx * Math.sin(e) + dz * Math.cos(e), a.rIn), a.rOut);
    cx = Math.sin(e) * t;
    cz = Math.cos(e) * t;
  }
  const ox = dx - cx;
  const oz = dz - cz;
  const od = Math.hypot(ox, oz);
  if (od >= radius || od < 1e-9) return false;
  p.x = a.x + cx + (ox / od) * radius;
  p.z = a.z + cz + (oz / od) * radius;
  return true;
}

export function pushOutOfPolygon(p, radius, poly) {
  const pts = poly.points;
  const inset = poly.inset || 0;
  let minDist = Infinity;
  let bestNx = 0;
  let bestNz = 0;
  for (let i = 0; i < pts.length; i++) {
    const [ax, az] = pts[i];
    const [bx, bz] = pts[(i + 1) % pts.length];
    const ex = bx - ax;
    const ez = bz - az;
    const len = Math.hypot(ex, ez);
    if (len < 1e-9) continue;
    const dIn = (ex * (p.z - az) - ez * (p.x - ax)) / len - inset;
    if (dIn <= -radius) return false;
    if (dIn < minDist) {
      minDist = dIn;
      bestNx = ez / len;
      bestNz = -ex / len;
    }
  }
  const push = minDist + radius;
  p.x += bestNx * push;
  p.z += bestNz * push;
  return true;
}

const HEAD_ZONE_HEIGHT = 0.35;

function overlapsHeight(collider, span) {
  // A vehicle in use leaves its old obstacle behind without any height.
  if (!span) return collider.maxY !== -Infinity;
  if (collider.maxY !== undefined && span.minY >= collider.maxY) return false;
  if (collider.minY !== undefined && span.maxY <= collider.minY) return false;
  return true;
}

function overlapsHead(collider, span) {
  if (collider.noHeadHit) return false;
  if (!span) return true;
  const headMinY = Math.max(span.minY, span.maxY - HEAD_ZONE_HEIGHT);
  if (collider.maxY !== undefined && headMinY >= collider.maxY) return false;
  if (collider.minY !== undefined && span.maxY <= collider.minY) return false;
  return true;
}

export function resolveImpact(p, radius, world, span) {
  let anyHit = false;
  let headHit = false;
  for (let pass = 0; pass < 3; pass++) {
    let hit = false;
    for (const c of world.circles) {
      if (overlapsHeight(c, span) && pushOutOfCircle(p, radius, c)) {
        hit = true;
        if (overlapsHead(c, span)) headHit = true;
      }
    }
    for (const b of world.boxes) {
      if (overlapsHeight(b, span) && pushOutOfBox(p, radius, b)) {
        hit = true;
        if (overlapsHead(b, span)) headHit = true;
      }
    }
    for (const o of world.obbs || []) {
      if (overlapsHeight(o, span) && pushOutOfObb(p, radius, o)) {
        hit = true;
        if (overlapsHead(o, span)) headHit = true;
      }
    }
    for (const a of world.arcs || []) {
      if (overlapsHeight(a, span) && pushOutOfArc(p, radius, a)) {
        hit = true;
        if (overlapsHead(a, span)) headHit = true;
      }
    }
    for (const poly of world.polygons || []) {
      if (overlapsHeight(poly, span) && pushOutOfPolygon(p, radius, poly)) {
        hit = true;
        if (overlapsHead(poly, span)) headHit = true;
      }
    }
    if (world.bound && keepInside(p, radius, world.bound)) {
      hit = true;
    }
    if (hit) anyHit = true;
    else break;
  }
  return { hit: anyHit, headHit };
}

export function resolveHit(p, radius, world, span) {
  return resolveImpact(p, radius, world, span).hit;
}

export function resolve(p, radius, world, span) {
  resolveImpact(p, radius, world, span);
  return p;
}

export function moveAndDetect(p, dx, dz, radius, world, maxStep = 0.25, span) {
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / maxStep));
  let hit = false;
  let headHit = false;
  let rotorTurned = false;
  const rotors = world.rotors;
  for (let i = 0; i < steps; i++) {
    const fromX = p.x;
    const fromZ = p.z;
    p.x += dx / steps;
    p.z += dz / steps;
    // A turnstile turns when pushed, so it resolves first. The fixed colliders then
    // settle the result and the turnstile checks it once more.
    if (rotors) for (const rotor of rotors) {
      rotor.push(p, fromX, fromZ);
      if (rotor.turned) rotorTurned = true;
    }
    // Bumping into a person only stops the walker. Walls come after, so nobody is pushed into one.
    if (world.people) for (const person of world.people) if (person.r) pushOutOfCircle(p, radius, person);
    const impact = resolveImpact(p, radius, world, span);
    if (rotors && impact.hit) for (const rotor of rotors) {
      rotor.push(p, p.x, p.z);
      if (rotor.turned) rotorTurned = true;
    }
    if (impact.hit) hit = true;
    if (impact.headHit) headHit = true;
  }
  return { hit, headHit, rotorTurned };
}

// Classifies whether a probe overlaps a large obstacle (walls, buildings, vehicles,
// world bounds) or only a small circular obstacle (trees, poles, turnstile cages).
function obstacleKindAt(p, radius, world, span) {
  const probe = { x: p.x, z: p.z };
  for (const b of world.boxes || []) if (overlapsHeight(b, span) && pushOutOfBox(probe, radius, b)) return 'large';
  for (const o of world.obbs || []) if (overlapsHeight(o, span) && pushOutOfObb(probe, radius, o)) return 'large';
  for (const a of world.arcs || []) if (overlapsHeight(a, span) && pushOutOfArc(probe, radius, a)) return 'large';
  for (const poly of world.polygons || []) if (overlapsHeight(poly, span) && pushOutOfPolygon(probe, radius, poly)) return 'large';
  if (world.bound && (p.x < world.bound.minX + radius || p.x > world.bound.maxX - radius || p.z < world.bound.minZ + radius || p.z > world.bound.maxZ - radius)) return 'large';
  for (const c of world.circles || []) if (overlapsHeight(c, span) && pushOutOfCircle(probe, radius, c)) return 'small';
  if (world.rotors) for (const { cage } of world.rotors) if (pushOutOfCircle(probe, radius, cage)) return 'small';
  return null;
}

// Moves something long, such as a car, whose nose points along (ux, uz). Circles
// cover both ends and the middle, with extra probes for long sides. Only
// walkers turn a turnstile, so to a vehicle the whole cage is solid.
export function moveLongAndDetect(p, dx, dz, { ux, uz, reach, radius }, world, maxStep = 0.25, span) {
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / maxStep)), probe = { x: 0, z: 0 };
  let hit = false;
  let hitKind = null;
  let hitEnd = 0;
  const offsets = reach > 2 * radius ? [reach, -reach, 0, reach / 2, -reach / 2] : [reach, -reach, 0];
  for (let i = 0; i < steps; i++) {
    p.x += dx / steps;
    p.z += dz / steps;
    for (const end of offsets) {
      const x = probe.x = p.x + ux * end, z = probe.z = p.z + uz * end;
      const kind = obstacleKindAt(probe, radius, world, span);
      let touched = resolveHit(probe, radius, world, span);
      if (world.rotors) for (const { cage } of world.rotors) touched = pushOutOfCircle(probe, radius, cage) || touched;
      if (!touched) continue;
      p.x += probe.x - x;
      p.z += probe.z - z;
      hit = true;
      if (kind === 'large') hitKind = 'large';
      else if (kind && !hitKind) hitKind = kind;
      if (!hitEnd && end !== 0) hitEnd = Math.sign(end);
    }
  }
  return { hit, headHit: false, rotorTurned: false, hitKind, hitEnd };
}

export function move(p, dx, dz, radius, world, maxStep = 0.25, span) {
  moveAndDetect(p, dx, dz, radius, world, maxStep, span);
  return p;
}

// Returns the lowest underside height (minY) of any elevated collider overlapping
// (p.x, p.z) within [minY, maxY], or Infinity when headroom is clear.
export function ceilingHeightAt(p, radius, world, minY, maxY) {
  const probe = { x: p.x, z: p.z };
  const span = { minY, maxY };
  let lowest = Infinity;
  for (const c of world.circles || []) {
    if (c.minY !== undefined && c.minY < lowest && overlapsHeight(c, span) && pushOutOfCircle({ ...probe }, radius, c)) {
      lowest = c.minY;
    }
  }
  for (const b of world.boxes || []) {
    if (b.minY !== undefined && b.minY < lowest && overlapsHeight(b, span) && pushOutOfBox({ ...probe }, radius, b)) {
      lowest = b.minY;
    }
  }
  for (const o of world.obbs || []) {
    if (o.minY !== undefined && o.minY < lowest && overlapsHeight(o, span) && pushOutOfObb({ ...probe }, radius, o)) {
      lowest = o.minY;
    }
  }
  for (const a of world.arcs || []) {
    if (a.minY !== undefined && a.minY < lowest && overlapsHeight(a, span) && pushOutOfArc({ ...probe }, radius, a)) {
      lowest = a.minY;
    }
  }
  for (const poly of world.polygons || []) {
    if (poly.minY !== undefined && poly.minY < lowest && overlapsHeight(poly, span) && pushOutOfPolygon({ ...probe }, radius, poly)) {
      lowest = poly.minY;
    }
  }
  return lowest;
}

// Returns true when an elevated collider overlaps [minY, maxY] above (p.x, p.z),
// so a rolling walker stays crouched until clear of overhead beams.
export function hasOverhead(p, radius, world, minY, maxY) {
  return ceilingHeightAt(p, radius, world, minY, maxY) < Infinity;
}

// Returns the highest walkable surface (seat, bench, tabletop, rim, tier) beneath (p.x, p.z)
// whose top is at or below maxHeight, so a walker can jump onto seats and tables.
export function surfaceHeightAt(p, radius, world, maxHeight) {
  let top = 0;
  for (const b of world.boxes || []) {
    if (!b.surface || b.maxY === undefined || b.maxY > maxHeight || b.maxY <= top) continue;
    if (p.x >= b.minX - radius && p.x <= b.maxX + radius && p.z >= b.minZ - radius && p.z <= b.maxZ + radius) {
      top = b.maxY;
    }
  }
  for (const o of world.obbs || []) {
    if (!o.surface || o.maxY === undefined || o.maxY > maxHeight || o.maxY <= top) continue;
    const dx = p.x - o.x;
    const dz = p.z - o.z;
    const lu = dx * o.ux + dz * o.uz;
    const lv = -dx * o.uz + dz * o.ux;
    if (Math.abs(lu) <= o.hu + radius && Math.abs(lv) <= o.hv + radius) {
      top = o.maxY;
    }
  }
  for (const c of world.circles || []) {
    if (!c.surface || c.maxY === undefined || c.maxY > maxHeight || c.maxY <= top) continue;
    if (Math.hypot(p.x - c.x, p.z - c.z) <= c.r + radius) {
      top = c.maxY;
    }
  }
  for (const a of world.arcs || []) {
    if (!a.surface || a.maxY === undefined || a.maxY > maxHeight || a.maxY <= top) continue;
    const dx = p.x - a.x;
    const dz = p.z - a.z;
    const d = Math.hypot(dx, dz);
    if (d < a.rIn - radius || d > a.rOut + radius) continue;
    const rel = Math.abs(wrap(Math.atan2(dx, dz) - a.mid));
    if (rel <= a.half || (d > 1e-6 && rel - a.half < Math.PI / 2 && d * Math.sin(rel - a.half) <= radius)) {
      top = a.maxY;
    }
  }
  return top;
}

function rotorBlocked(rotors, p, radius) {
  if (rotors) for (const rotor of rotors) if (rotor.blocks(p, radius)) return true;
  return false;
}

// Returns the strongest overlapping soft foliage zone (shrub or flower bush)
// for a walker at (p.x, p.z) with vertical span [minY, maxY], or null when clear.
export function foliageAt(p, radius, world, span) {
  let best = null;
  for (const f of world.foliage || []) {
    const baseY = f.y || 0;
    if (span && (span.minY >= f.maxY || span.maxY <= baseY)) continue;
    const dx = p.x - f.x;
    const dz = p.z - f.z;
    const reach = f.r + radius;
    const d2 = dx * dx + dz * dz;
    if (d2 >= reach * reach) continue;
    const d = Math.sqrt(d2);
    const depth = 1 - d / reach;
    if (!best || depth > best.depth) {
      best = {
        bush: f,
        depth,
        nx: d > 1e-6 ? dx / d : 1,
        nz: d > 1e-6 ? dz / d : 0,
      };
    }
  }
  return best;
}

// Hips rest this far behind the front edge of a seat, so the shins hang clear of it.
const SEAT_LIP = 0.08;

// Returns the first striped road/pavement kerb overlapping (p.x, p.z) below span.minY,
// or null when clear (jumping or long-striding lifts feet above kerb.maxY).
export function kerbAt(p, radius, world, span) {
  for (const k of world.kerbs || []) {
    if (span && span.minY >= k.maxY) continue;
    const dx = p.x - k.x;
    const dz = p.z - k.z;
    const bound = k.hu + k.hv + radius;
    if (dx * dx + dz * dz > bound * bound) continue;
    const lu = dx * k.ux + dz * k.uz;
    const lv = -dx * k.uz + dz * k.ux;
    if (Math.abs(lu) <= k.hu + radius && Math.abs(lv) <= k.hv + radius) return k;
  }
  return null;
}

// Finds the nearest sittable collider (bench, dining seat, tier, fountain rim) within
// reach of (p.x, p.z) at groundY. x and z lie on the seat's centre line. The hips go
// `lean` metres from there towards the facing, so turning round uses the other edge.
export function seatAt(p, reach, world, groundY = 0) {
  let best = null;
  let bestDist = Infinity;
  const offer = (dist, seat, x, y, z, fx, fz, lean) => {
    bestDist = dist;
    best = { x, y, z, yaw: Math.atan2(-fx, -fz), lean, canTurn: Boolean(seat.canTurn), table: Boolean(seat.table) };
  };
  const inReach = (c) => c.seat && c.maxY !== undefined && Math.abs(c.maxY - groundY) <= 1.05;

  for (const o of world.obbs || []) {
    if (!inReach(o)) continue;
    const dx = p.x - o.x;
    const dz = p.z - o.z;
    const lu = dx * o.ux + dz * o.uz;
    const lv = -dx * o.uz + dz * o.ux;
    const dist = Math.hypot(lu - clamp(lu, o.hu), lv - clamp(lv, o.hv));
    if (dist > reach || dist >= bestDist) continue;
    const alongU = o.hu >= o.hv;
    const su = alongU ? clamp(lu, Math.max(0, o.hu - 0.22)) : 0;
    const sv = alongU ? 0 : clamp(lv, Math.max(0, o.hv - 0.22));
    const side = (alongU ? lv : lu) >= 0 ? 1 : -1;
    const fx = o.seat.faceX ?? (alongU ? -o.uz : o.ux) * side;
    const fz = o.seat.faceZ ?? (alongU ? o.ux : o.uz) * side;
    // A seat backed by a wall is only offered from its open side.
    if (o.seat.frontOnly && dx * fx + dz * fz < 0) continue;
    offer(dist, o.seat, o.x + su * o.ux - sv * o.uz, o.maxY, o.z + su * o.uz + sv * o.ux, fx, fz, Math.min(o.hu, o.hv) - SEAT_LIP);
  }

  for (const c of world.circles || []) {
    if (!inReach(c)) continue;
    const dx = p.x - c.x;
    const dz = p.z - c.z;
    const d = Math.hypot(dx, dz);
    const dist = Math.max(0, d - c.r);
    if (dist > reach || dist >= bestDist) continue;
    const rx = d > 1e-6 ? dx / d : 0;
    const rz = d > 1e-6 ? dz / d : 1;
    offer(dist, c.seat, c.x, c.maxY, c.z, c.seat.faceX ?? rx, c.seat.faceZ ?? rz, c.r - SEAT_LIP);
  }

  for (const a of world.arcs || []) {
    if (!inReach(a)) continue;
    const dx = p.x - a.x;
    const dz = p.z - a.z;
    const d = Math.hypot(dx, dz);
    const rel = wrap(Math.atan2(dx, dz) - a.mid);
    if (Math.abs(rel) > a.half + 0.15) continue;
    const dist = Math.max(0, d - a.rOut, a.rIn - d);
    if (dist > reach || dist >= bestDist) continue;
    const ang = a.mid + clamp(rel, a.half);
    const rx = Math.sin(ang);
    const rz = Math.cos(ang);
    const sign = a.seat.inward ? -1 : 1;
    const rSeat = (a.rIn + a.rOut) / 2;
    offer(dist, a.seat, a.x + rx * rSeat, a.maxY, a.z + rz * rSeat, rx * sign, rz * sign, (a.rOut - a.rIn) / 2 - SEAT_LIP);
  }

  return best;
}

// Returns the strongest overlapping lawn sprinkler water jet for a walker at
// (p.x, p.z) with vertical span [minY, maxY], or null when dry.
export function sprinklerAt(p, radius, world, span) {
  let best = null;
  const feetY = span ? span.minY : 0;
  for (const s of world.sprinklers || []) {
    const dx = p.x - s.x;
    const dz = p.z - s.z;
    const along = dx * s.aim.x + dz * s.aim.z;
    if (along < -0.1 || along > 6.4) continue;
    const sideSigned = dx * -s.aim.z + dz * s.aim.x;
    const aside = Math.abs(sideSigned);
    const halfW = 0.22 + (Math.max(0, along) / 6.2) * 0.48 + radius;
    if (aside >= halfW) continue;
    // Matches the parabolic arc in buildSprinklers: top 0.16 m, up 5.86 m/s, out 5.1 m/s.
    const t = Math.max(0, along) / 5.1;
    const jetY = 0.16 + 5.86 * t - 4.9 * t * t;
    const minJetY = Math.max(0, jetY - 0.55 - (Math.max(0, along) / 6.2) * 0.5);
    const maxJetY = Math.max(0.25, jetY + 0.22);
    if (span && (span.minY >= maxJetY || span.maxY <= minJetY)) continue;
    const radial = 1 - aside / halfW;
    const endFade = along < 0.25 ? Math.max(0.35, (along + 0.1) / 0.35) : (along > 5.6 ? Math.max(0.25, (6.4 - along) / 0.8) : 1);
    const intensity = radial * endFade;
    if (!best || intensity > best.intensity) {
      // Escape direction: step sideways off the jet centerline (or back along -aim if dead-center).
      const sideSign = Math.abs(sideSigned) > 0.04 ? Math.sign(sideSigned) : 1;
      const sx = -s.aim.z * sideSign * 0.85 - s.aim.x * 0.52;
      const sz = s.aim.x * sideSign * 0.85 - s.aim.z * 0.52;
      const sLen = Math.hypot(sx, sz) || 1;
      best = {
        sprinkler: s,
        intensity,
        hitBand: Math.max(0, Math.min(1, (jetY - feetY) / 1.72)),
        awayX: sx / sLen,
        awayZ: sz / sLen,
      };
    }
  }
  return best;
}

// Steps along a horizontal ray behind the walker and returns the furthest
// unobstructed distance so a 3rd-person camera pulls in before walls.
export function cameraClearDistance(origin, dirX, dirZ, maxDist, radius, world, span, step = 0.2) {
  const probe = { x: origin.x, z: origin.z };
  const steps = Math.max(1, Math.ceil(maxDist / step));
  let clear = 0;
  for (let i = 1; i <= steps; i++) {
    const d = (maxDist * i) / steps;
    probe.x = origin.x + dirX * d;
    probe.z = origin.z + dirZ * d;
    // A rotating wing can pass closer than the normal 45 cm camera minimum.
    if (rotorBlocked(world.rotors, probe, radius)) return clear;
    if (resolveHit(probe, radius, world, span)) break;
    clear = d;
  }
  return Math.max(0.45, clear);
}
