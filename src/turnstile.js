// Rotor physics for the full-height canteen turnstiles (#54). Pure maths in the
// turnstile's own frame: hub at the origin, x across the cage, z along the passage.
// The footage never shows a lock, a detent or the angle per passage, so those parts
// are illustrative. The wing count is an estimate from the 15 Dec 2026 clips.
export const WING_COUNT = 3;
export const STEP = Math.PI * 2 / WING_COUNT;
const HALF_STEP = STEP / 2;
// Resting wings point at 0, 120 and 240 degrees, so a wing sits across the centre
// line of each pocket and straight walking through the cage is blocked.
export const REST = 0;

export const ROTOR = {
  hub: .07,
  wingLength: .68,
  wingHalf: .03,
  wall: .74,
  wallHalf: 55 * Math.PI / 180,
  // Body half-width used inside the cage. The walker's own 0.35 m circle cannot fit.
  body: .2,
  // The closed half is a fixed comb of flat bars west of this line that the wings pass
  // between. It is solid for walkers, so the only way in is the open pocket.
  comb: -.14,
  combDepth: .5,
};
const FAR = 1.5;
const SUBSTEP = .08;
const MAX_TURN = .35;
const LEVER = .3;
const TURN_EPS = 1e-9;

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function createRotor() {
  return { theta: REST, rest: REST, touch: false, locked: false };
}

// Applies a push to the rotor and returns the angle it actually turned. Once a
// passage is past half a step the ratchet allows forward travel only. Reaching a
// full step ends the passage and locks the rotor until the walker lets go.
function turn(rotor, want) {
  if (rotor.locked) return 0;
  const x = rotor.theta - rotor.rest;
  let lo = -STEP, hi = STEP;
  if (x > HALF_STEP) lo = x;
  else if (x < -HALF_STEP) hi = x;
  const next = Math.min(hi, Math.max(lo, x + want));
  rotor.theta = rotor.rest + next;
  if (Math.abs(next) >= STEP - TURN_EPS) {
    rotor.theta = rotor.rest + Math.sign(next) * STEP;
    rotor.rest = rotor.theta;
    rotor.locked = true;
  }
  return next - x;
}

function pushHub(p) {
  const lim = ROTOR.hub + ROTOR.body, d = Math.hypot(p.x, p.z);
  if (d >= lim) return false;
  if (d < 1e-6) { p.x = lim; return true; }
  p.x *= lim / d;
  p.z *= lim / d;
  return true;
}

const NEAR = { x: 0, z: 0 };

// Nearest point on the east (m 0) or west (m 1) curved panel; returns the distance.
function nearWall(x, z, m) {
  const mid = m * Math.PI, { wall, wallHalf } = ROTOR;
  const rel = wrap(Math.atan2(z, x) - mid);
  const a = Math.abs(rel) <= wallHalf ? mid + rel : mid + Math.sign(rel) * wallHalf;
  NEAR.x = wall * Math.cos(a);
  NEAR.z = wall * Math.sin(a);
  return Math.hypot(x - NEAR.x, z - NEAR.z);
}

// Nearest point on the fixed comb block; returns the distance.
function nearComb(x, z) {
  NEAR.x = Math.min(ROTOR.comb, Math.max(-.7, x));
  NEAR.z = Math.min(ROTOR.combDepth, Math.max(-ROTOR.combDepth, z));
  return Math.hypot(x - NEAR.x, z - NEAR.z);
}

// Fixed curved bars on the east and west sides of the cage.
function pushWalls(p) {
  const lim = ROTOR.body + .03;
  let moved = false;
  for (let m = 0; m < 2; m++) {
    const d = nearWall(p.x, p.z, m);
    if (d >= lim) continue;
    if (d < 1e-6) {
      p.x = NEAR.x * (1 + lim / ROTOR.wall);
      p.z = NEAR.z * (1 + lim / ROTOR.wall);
    } else {
      p.x = NEAR.x + (p.x - NEAR.x) / d * lim;
      p.z = NEAR.z + (p.z - NEAR.z) / d * lim;
    }
    moved = true;
  }
  return moved;
}

function pushComb(p) {
  const lim = ROTOR.body + .03, d = nearComb(p.x, p.z);
  if (d >= lim) return false;
  if (d < 1e-6) p.x = ROTOR.comb + lim;
  else {
    p.x = NEAR.x + (p.x - NEAR.x) / d * lim;
    p.z = NEAR.z + (p.z - NEAR.z) / d * lim;
  }
  return true;
}

function pushWings(rotor, p) {
  const { wingLength, wingHalf, body, wall } = ROTOR, lim = body + wingHalf;
  let moved = false;
  for (let k = 0, tries = 0; k < WING_COUNT; k++) {
    const phi = rotor.theta + k * STEP, dx = Math.cos(phi), dz = Math.sin(phi);
    const along = p.x * dx + p.z * dz, t = Math.min(wingLength, Math.max(0, along));
    const vx = p.x - t * dx, vz = p.z - t * dz, d = Math.hypot(vx, vz);
    if (d >= lim + .01) continue;
    rotor.touch = true;
    if (d >= lim) continue;
    const flank = along > 0 && along < wingLength + body && Math.hypot(p.x, p.z) < wall + body;
    if (flank) {
      // Yield sideways, away from the walker, as a free-spinning rotor does.
      const side = vz * dx - vx * dz >= 0 ? 1 : -1;
      const want = -side * Math.min(MAX_TURN, (lim - d) / Math.max(along, LEVER));
      if (Math.abs(turn(rotor, want)) > 1e-6 && tries++ < 6) {
        k--;
        continue;
      }
    }
    if (d < 1e-6) {
      p.x += -dz * lim;
      p.z += dx * lim;
    } else {
      p.x = t * dx + vx / d * lim;
      p.z = t * dz + vz / d * lim;
    }
    moved = true;
  }
  return moved;
}

function settle(rotor, p) {
  let moved = false;
  for (let pass = 0; pass < 4; pass++) {
    const hit = pushHub(p) | pushWalls(p) | pushComb(p) | pushWings(rotor, p);
    if (!hit) break;
    moved = true;
  }
  return moved;
}

// Gently guides open-side approaches around the hub into the pocket arc so walking
// straight through does not snag on the hub or fight the curved outer wall.
function guidePocket(rotor, p, stepZ) {
  if (rotor.locked || Math.abs(stepZ) < 1e-5) return;
  if (p.x <= -0.06 || p.x >= ROTOR.wall + 0.15 || Math.abs(p.z) >= 1.15) return;
  // Only funnel when heading into or through the cage (never pull back someone leaving).
  const inCage = Math.hypot(p.x, p.z) < ROTOR.wall + 0.2;
  if (!inCage && stepZ * p.z >= 0) return;
  const hubArc = Math.max(0, 1 - (p.z / 0.55) ** 2);
  const minX = 0.28 + 0.08 * hubArc;
  const maxX = 0.42;
  const k = Math.min(0.42, Math.abs(stepZ) * 2.2);
  if (p.x < minX) p.x += (minX - p.x) * k;
  else if (p.x > maxX) p.x += (maxX - p.x) * k;
}

// Moves a walker of the cage's body size from (fromX, fromZ) to p, both in the
// turnstile frame. Wings, hub and side bars are solid. A walker inside the cage who
// pushes a wing sideways turns the rotor. Returns true when p was pushed back.
export function stepRotor(rotor, fromX, fromZ, p) {
  const tx = p.x, tz = p.z;
  if (Math.hypot(tx, tz) > FAR && Math.hypot(fromX, fromZ) > FAR) return false;
  const n = Math.max(1, Math.ceil(Math.hypot(tx - fromX, tz - fromZ) / SUBSTEP));
  const dx = (tx - fromX) / n, dz = (tz - fromZ) / n;
  p.x = fromX;
  p.z = fromZ;
  for (let i = 0; i < n; i++) {
    p.x += dx;
    p.z += dz;
    guidePocket(rotor, p, dz);
    settle(rotor, p);
  }
  return p.x !== tx || p.z !== tz;
}

function clearOfWings(theta, px, pz, radius = ROTOR.body) {
  const lim = radius + ROTOR.wingHalf;
  for (let k = 0; k < WING_COUNT; k++) {
    const phi = theta + k * STEP, dx = Math.cos(phi), dz = Math.sin(phi);
    const t = Math.min(ROTOR.wingLength, Math.max(0, px * dx + pz * dz));
    if (Math.hypot(px - t * dx, pz - t * dz) < lim) return false;
  }
  return true;
}

// True when a point with the given radius touches the hub, a side panel, the comb or a
// wing. The third-person camera uses it so it never sits inside the cage bars.
export function rotorBlocks(rotor, x, z, radius) {
  if (Math.hypot(x, z) > FAR) return false;
  if (Math.hypot(x, z) < ROTOR.hub + radius) return true;
  if (nearWall(x, z, 0) < radius + .03 || nearWall(x, z, 1) < radius + .03 || nearComb(x, z) < radius + .03) return true;
  return !clearOfWings(rotor.theta, x, z, radius);
}

// Indexing detent, called once a frame with the walker in the turnstile frame.
// Without a push, the rotor eases to the nearest rest angle: back to the start of
// the passage before the half step, on to the next rest after it. The detent never
// drives a wing through the walker. Timing is illustrative.
export function settleRotor(rotor, dt, px, pz) {
  if (rotor.touch) {
    rotor.touch = false;
    return false;
  }
  // Letting go of the wing frees the ratchet lock, wherever the walker stands.
  rotor.locked = false;
  if (Math.hypot(px, pz) < ROTOR.wall) return false;
  const x = rotor.theta - rotor.rest;
  if (Math.abs(x) < 1e-7) return false;
  const target = Math.abs(x) > HALF_STEP ? Math.sign(x) * STEP : 0;
  const gap = target - x;
  const move = Math.sign(gap) * Math.min(Math.abs(gap), Math.max(Math.abs(gap) * (1 - Math.exp(-6 * dt)), 1.2 * dt));
  if (!clearOfWings(rotor.theta + move, px, pz)) return false;
  rotor.theta += move;
  if (Math.abs(target - (rotor.theta - rotor.rest)) < 1e-7) {
    rotor.theta = rotor.rest + target;
    rotor.rest = rotor.theta;
  }
  return true;
}

// Binds one rotor to a place in the world. `angle` is the canteen frame rotation,
// `view` any object with rotation.y, as a Three.js mesh has. The collision step
// takes world coordinates and moves the walker only when the turnstile pushes back.
export function createTurnstile(centre, angle, view) {
  const rotor = createRotor(), cos = Math.cos(angle), sin = Math.sin(angle);
  const at = { x: 0, z: 0 }, last = { x: 0, z: 0 };
  const local = (x, z, out) => {
    const dx = x - centre.x, dz = z - centre.z;
    out.x = dx * cos + dz * sin;
    out.z = dz * cos - dx * sin;
    return out;
  };
  const show = () => { view.rotation.y = -(angle + rotor.theta); };
  show();
  return {
    rotor,
    angle,
    view,
    cage: { ...centre, r: ROTOR.wall + .03 },
    turned: false,
    push(p, fromX, fromZ) {
      local(p.x, p.z, at);
      local(fromX, fromZ, last);
      const before = rotor.theta, pushed = stepRotor(rotor, last.x, last.z, at);
      this.turned = Math.abs(rotor.theta - before) > 1e-5;
      if (rotor.theta !== before) show();
      if (!pushed) return false;
      p.x = centre.x + at.x * cos - at.z * sin;
      p.z = centre.z + at.x * sin + at.z * cos;
      return true;
    },
    near(p) {
      local(p.x, p.z, at);
      return Math.hypot(at.x, at.z) < ROTOR.wall + 0.35;
    },
    blocks(p, radius) {
      local(p.x, p.z, at);
      return rotorBlocks(rotor, at.x, at.z, radius);
    },
    update(dt, pos) {
      const before = rotor.theta;
      local(pos.x, pos.z, at);
      settleRotor(rotor, dt, at.x, at.z);
      if (rotor.theta !== before) show();
    },
  };
}
