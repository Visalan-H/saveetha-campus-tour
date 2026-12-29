import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const CRUISE_SPEED = 8;
export const SPRINT_SPEED = 11;
export const RIDER_EYE = 1.72;
export const BIKE_RADIUS = 0.55;
// A kerb or step higher than this stops the bicycle, in metres.
export const BIKE_CLIMB = 0.12;

const WHEELBASE = 1.04, WHEEL = 0.33;
const GEAR = 4.2; // Metres travelled for one turn of the pedals.
const CRANK = { y: 0.3, z: 0.05, arm: 0.165 };
const HIP = { y: 0.93, z: 0.2 };
const GRIP_AT = { y: 1.03, z: -0.36 };
const LEAN_ON_STAND = 0.14;
export const BIKE_BUMP_DURATION = 0.46;
export const BIKE_BUMP_COOLDOWN = 0.65;
export const BIKE_HIGH_KERB_SPEED = 2.2;
export const CAR_CRASH_COOLDOWN = 0.42;
export const MIRROR_HIT_COOLDOWN = 0.55;
export const BIKE_BRACE_DURATION = 0.85;
export const BIKE_FALL_DURATION = 2.4;
export const BIKE_OVERLEAN_LIMIT = 0.72;

// How the bicycle rides. Every other vehicle fills in the same fields. Speeds
// are m/s, pushes m/s2 and lengths metres. Rider positions have -Z in front.
export const BICYCLE = {
  name: 'bicycle', cruise: CRUISE_SPEED, sprint: SPRINT_SPEED, push: 3.6, fade: 0, brake: 9, coast: 0.9, back: 1.3,
  // Sideways grip in m/s2. It widens the turn as the bicycle speeds up.
  grip: 7, wheelbase: WHEELBASE, lock: 0.7, turn: 9, lean: 0.85, wheel: WHEEL,
  radius: BIKE_RADIUS, kerb: 0.45, bounce: 1, side: -0.6,
  eye: { x: 0, y: RIDER_EYE, z: 0 },
  seat: { hip: HIP, grip: GRIP_AT, tilt: -0.36, nod: 0.26 },
};

export const newRide = (heading, spec = BICYCLE) => ({
  spec, heading, speed: 0, surge: 0, stopping: false, tilt: 0, steer: 0, lean: 0, crank: 0, roll: 0, rise: 0, pedalling: false,
  bump: 0, bumpDuration: BIKE_BUMP_DURATION, bumpStrength: 0, bumpDir: 1, bumpSide: 1,
  bumpKind: 'low', bumpCooldown: 0, climbOffset: 0,
  braking: false, reversing: false, brakeJerk: 0, brakeJerkStrength: 0, brakeSpeed: 0,
  throttle: 0, boosting: false, hornUntil: 0,
  damage: 0, frontDamage: 0, rearDamage: 0, stalled: false, stallFlare: 0, crash: 0, crashDuration: 0.48, crashStrength: 0, crashDir: 1, crashSide: 1,
  crashCooldown: 0, hoodAngle: 0, bootAngle: 0, smokeLevel: 0,
  mirrorL: 0, mirrorR: 0, mirrorCooldownL: 0, mirrorCooldownR: 0, mirrorJoltL: 0, mirrorJoltR: 0,
  driftAngle: 0, driftIntensity: 0, handbrake: false,
  brace: 0, braceDuration: BIKE_BRACE_DURATION, braceSide: 1, braceStrength: 0,
  fallen: false, fallTimer: 0, fallElapsed: 0, fallSide: 1, fallRoll: 0, fallDrop: 0, wheelSpin: 0, leanStrain: 0,
});

// Light two-wheeler bump: tips the bike sideways while the rider plants a foot to brace it back upright.
export function triggerBikeBrace(ride, side = 1, strength = 0.75) {
  if (!ride || ride.spec.cabin || ride.fallen || ride.brace > 0.35) return false;
  ride.brace = BIKE_BRACE_DURATION;
  ride.braceDuration = BIKE_BRACE_DURATION;
  ride.braceSide = side >= 0 ? 1 : -1;
  ride.braceStrength = THREE.MathUtils.clamp(strength, 0.35, 1);
  ride.speed *= 0.32;
  return true;
}

// High-speed impact or excessive sideways lean: drops the bike onto its side while the wheels keep free-spinning.
export function triggerBikeFall(ride, side = 1, impactSpeed = 0) {
  if (!ride || ride.spec.cabin || ride.fallen) return false;
  const spinSpeed = Math.max(Math.abs(ride.speed), impactSpeed, 3.2);
  ride.fallen = true;
  ride.fallTimer = BIKE_FALL_DURATION;
  ride.fallElapsed = 0;
  ride.fallSide = side >= 0 ? 1 : -1;
  ride.fallRoll = ride.lean || 0;
  ride.fallDrop = 0;
  ride.wheelSpin = THREE.MathUtils.clamp(spinSpeed / (ride.spec.wheel || 0.3), 10, 42);
  ride.speed = 0;
  ride.brace = 0;
  ride.leanStrain = 0;
  return true;
}

export function bikeBraceLean(ride) {
  if (!ride || ride.brace <= 0) return 0;
  const u = 1 - ride.brace / (ride.braceDuration || BIKE_BRACE_DURATION);
  // Quick sideways tip, brief hold as the leg catches the weight, then smooth heave back upright.
  const tip = u < 0.3 ? Math.sin((u / 0.3) * (Math.PI / 2)) : Math.cos(((u - 0.3) / 0.7) * (Math.PI / 2));
  return tip * 0.44 * ride.braceStrength * ride.braceSide;
}

export function bikeFallRoll(ride) {
  return ride?.fallRoll || 0;
}

export function bikeFallDrop(ride) {
  return ride?.fallDrop || 0;
}

// Records a glancing scrape on the left ('L') or right ('R') side wing mirror.
// Light hits bend the mirror inward; cumulative damage >= 1 breaks it off.
export function triggerMirrorHit(ride, side, impactSpeed) {
  if (!ride?.spec.cabin || impactSpeed < 1.1) return false;
  const isLeft = side === 'L';
  const dmgKey = isLeft ? 'mirrorL' : 'mirrorR';
  const cdKey = isLeft ? 'mirrorCooldownL' : 'mirrorCooldownR';
  const joltKey = isLeft ? 'mirrorJoltL' : 'mirrorJoltR';
  if ((ride[dmgKey] || 0) >= 1 || (ride[cdKey] || 0) > 0) return false;
  const speedNorm = THREE.MathUtils.clamp((impactSpeed - 1) / 11, 0.15, 1);
  const delta = 0.28 + speedNorm * 0.34;
  ride[dmgKey] = Math.min(1, (ride[dmgKey] || 0) + delta);
  ride[cdKey] = MIRROR_HIT_COOLDOWN;
  ride[joltKey] = 0.38;
  return true;
}

// Smooth damped nose-dip and rebound pitch (rad) when a car brakes hard to a sudden halt.
export function carBrakeJerkPitch(ride) {
  if (!ride || ride.brakeJerk <= 0) return 0;
  const u = 1 - ride.brakeJerk / 0.42;
  return -Math.sin(u * Math.PI * 2) * Math.exp(-u * 3.4) * 0.058 * ride.brakeJerkStrength;
}

// Speed (km/h), gear label and normalized RPM (0..1) for the third-person car HUD.
export function carTelemetry(ride) {
  if (!ride) return { kmh: 0, gear: 'N', rpm: 0.14 };
  const abs = Math.abs(ride.speed);
  const kmh = Math.round(abs * 3.6);
  if (ride.speed < -0.15) return { kmh, gear: 'R', rpm: Math.min(1, 0.22 + (abs / (ride.spec.back || 3.5)) * 0.65) };
  if (abs < 0.18) return { kmh: 0, gear: 'N', rpm: 0.14 };
  const gears = ride.spec.motor?.gears ?? [5, 9, 14, 22];
  let idx = gears.findIndex((g) => abs < g);
  if (idx < 0) idx = gears.length - 1;
  const low = idx > 0 ? gears[idx - 1] * 0.78 : 0;
  const high = gears[idx];
  const rpm = THREE.MathUtils.clamp(0.18 + ((abs - low) / Math.max(1, high - low)) * 0.78, 0.16, 1);
  return { kmh, gear: String(idx + 1), rpm };
}

// Records a car collision against a tree/pole ('small') or wall/building ('large').
// Scales recoil, suspension jolt, cumulative body damage, hood lift and smoke by speed and obstacle size.
export function triggerCarCrash(ride, impactSpeed, hitKind = 'large', hitEnd = 1) {
  if (!ride?.spec.cabin || ride.crashCooldown > 0 || impactSpeed < 1.35) return false;
  const surfaceScale = hitKind === 'small' ? 0.68 : 1.22;
  const speedFactor = THREE.MathUtils.clamp((impactSpeed - 1.1) / 13.5, 0.14, 1.35);
  const severity = THREE.MathUtils.clamp(speedFactor * surfaceScale, 0.12, 1);
  const deltaDamage = THREE.MathUtils.clamp(severity * 0.62, 0.12, 0.72);
  if (hitEnd < 0) ride.rearDamage = Math.min(1, (ride.rearDamage || 0) + deltaDamage);
  else ride.frontDamage = Math.min(1, (ride.frontDamage || 0) + deltaDamage);
  ride.damage = Math.min(1, (ride.frontDamage || 0) + (ride.rearDamage || 0));
  if (ride.damage >= 1) ride.stalled = true;
  const duration = 0.36 + severity * 0.26;
  ride.crash = duration;
  ride.crashDuration = duration;
  ride.crashStrength = severity;
  ride.crashDir = Math.sign(ride.speed) || hitEnd || 1;
  ride.crashSide = -ride.crashSide;
  ride.crashCooldown = CAR_CRASH_COOLDOWN;
  // Bounce back gently on impact rather than sliding silently to zero, and cancel active drift slip.
  ride.speed = -ride.crashDir * Math.min(3.5, impactSpeed * (0.2 + 0.14 * severity));
  ride.driftAngle = 0;
  ride.driftIntensity = 0;
  ride.handbrake = false;
  // Front hits puff engine steam/smoke; rear hits only add exhaust smoke once heavily damaged.
  if (hitEnd >= 0) {
    ride.smokeLevel = Math.min(1, Math.max(ride.smokeLevel, 0.28 + severity * 0.45, ride.frontDamage * 0.9));
  } else if (ride.stalled || ride.rearDamage > 0.55) {
    ride.smokeLevel = Math.min(1, Math.max(ride.smokeLevel, 0.25 + ride.rearDamage * 0.45));
  }
  return true;
}

export function carCrashPitch(ride) {
  if (!ride || ride.crash <= 0) return 0;
  const u = 1 - ride.crash / (ride.crashDuration || 0.48);
  return -Math.sin(u * Math.PI * 2.5) * Math.exp(-u * 2.6) * 0.085 * ride.crashStrength * ride.crashDir;
}

export function carCrashRoll(ride) {
  if (!ride || ride.crash <= 0) return 0;
  const u = 1 - ride.crash / (ride.crashDuration || 0.48);
  return Math.sin(u * Math.PI * 3.5) * Math.exp(-u * 2.8) * 0.055 * ride.crashStrength * ride.crashSide;
}

export function carCrashShake(ride) {
  if (!ride || ride.crash <= 0) return 0;
  const u = 1 - ride.crash / (ride.crashDuration || 0.48);
  return Math.sin(u * Math.PI * 5) * Math.exp(-u * 3.2) * 0.045 * ride.crashStrength;
}

// Triggers a realistic hit -> slowdown -> rise-and-fall bump when rolling across a kerb.
// kind: 'low' (road kerb/speed breaker), 'high' (climbing raised pavement), 'drop' (riding off), 'reject' (too slow for high kerb).
export function triggerBikeBump(ride, kind = 'low') {
  if (!ride || ride.bumpCooldown > 0) return false;
  const speed = Math.abs(ride.speed);
  if (kind !== 'reject' && speed < 0.35) return false;
  const strength = kind === 'reject'
    ? 0.6
    : Math.min(1.15, Math.max(0.4, speed / CRUISE_SPEED)) * ride.spec.bounce;
  const duration = kind === 'high' ? 0.56 : kind === 'reject' ? 0.28 : kind === 'drop' ? 0.38 : BIKE_BUMP_DURATION;
  ride.bump = duration;
  ride.bumpDuration = duration;
  ride.bumpStrength = strength;
  ride.bumpDir = Math.sign(ride.speed) || 1;
  ride.bumpSide = -ride.bumpSide;
  ride.bumpKind = kind;
  ride.bumpCooldown = kind === 'reject' ? 0.45 : BIKE_BUMP_COOLDOWN;
  if (kind === 'high') ride.speed *= 1 - 0.55 * Math.min(1, strength);
  else if (kind === 'reject') ride.speed *= 0.25;
  else if (kind === 'drop') ride.speed *= 1 - 0.12 * Math.min(1, strength);
  else ride.speed *= 1 - 0.34 * Math.min(1, strength);
  return true;
}

// Vertical rise and fall (m) as front then rear wheel roll over a kerb, with a light touchdown settle.
export function bikeBumpLift(ride) {
  if (!ride || ride.bump <= 0) return 0;
  const dur = ride.bumpDuration || BIKE_BUMP_DURATION;
  const u = 1 - ride.bump / dur;
  if (ride.bumpKind === 'reject') return Math.sin(u * Math.PI) * 0.035 * ride.bumpStrength;
  if (ride.bumpKind === 'drop') {
    const bounce = u < 0.65 ? -Math.sin((u / 0.65) * Math.PI) * 0.045 : Math.sin(((u - 0.65) / 0.35) * Math.PI) * 0.018;
    return bounce * ride.bumpStrength;
  }
  const scale = ride.bumpKind === 'high' ? 1.35 : 1;
  const front = u < 0.52 ? Math.sin((u / 0.52) * Math.PI) : 0;
  const rear = u > 0.34 && u < 0.9 ? Math.sin(((u - 0.34) / 0.56) * Math.PI) : 0;
  const settle = u > 0.82 ? -Math.sin(((u - 0.82) / 0.18) * Math.PI) * 0.016 : 0;
  return (front * 0.13 + rear * 0.095 + settle) * scale * ride.bumpStrength;
}

// Frame pitch (rad): nose lifts as the front tyre climbs, then dips as the rear tyre crests and drops.
export function bikeBumpPitch(ride) {
  if (!ride || ride.bump <= 0) return 0;
  const dur = ride.bumpDuration || BIKE_BUMP_DURATION;
  const u = 1 - ride.bump / dur;
  if (ride.bumpKind === 'reject') return Math.sin(u * Math.PI) * 0.08 * ride.bumpStrength * ride.bumpDir;
  if (ride.bumpKind === 'drop') return -Math.sin(u * Math.PI) * 0.1 * ride.bumpStrength * ride.bumpDir;
  const scale = ride.bumpKind === 'high' ? 1.35 : 1;
  const front = u < 0.5 ? Math.sin((u / 0.5) * Math.PI) : 0;
  const rear = u > 0.42 && u < 0.96 ? Math.sin(((u - 0.42) / 0.54) * Math.PI) : 0;
  return (front * 0.18 - rear * 0.13) * scale * ride.bumpStrength * ride.bumpDir;
}

// Slight damped lean twitch as the tyres absorb an uneven kerb edge.
export function bikeBumpRoll(ride) {
  if (!ride || ride.bump <= 0) return 0;
  const dur = ride.bumpDuration || BIKE_BUMP_DURATION;
  const u = 1 - ride.bump / dur;
  const amp = ride.bumpKind === 'high' ? 0.075 : ride.bumpKind === 'reject' ? 0.035 : 0.055;
  return Math.sin(u * Math.PI * 2.5) * (1 - u) * amp * ride.bumpStrength * ride.bumpSide;
}

// Advances the ride by one frame. Turning left is a negative steer input.
export function stepRide(ride, { throttle, steer, sprint, pushLean = Boolean(sprint), handbrake = false, surface = 'asphalt' }, dt) {
  const { spec, speed: before } = ride;
  if (ride.bump > 0) ride.bump = Math.max(0, ride.bump - dt);
  if (ride.bumpCooldown > 0) ride.bumpCooldown = Math.max(0, ride.bumpCooldown - dt);
  if (ride.brakeJerk > 0) ride.brakeJerk = Math.max(0, ride.brakeJerk - dt);
  if (ride.crash > 0) ride.crash = Math.max(0, ride.crash - dt);
  if (ride.crashCooldown > 0) ride.crashCooldown = Math.max(0, ride.crashCooldown - dt);
  if (ride.mirrorCooldownL > 0) ride.mirrorCooldownL = Math.max(0, ride.mirrorCooldownL - dt);
  if (ride.mirrorCooldownR > 0) ride.mirrorCooldownR = Math.max(0, ride.mirrorCooldownR - dt);
  if (ride.mirrorJoltL > 0) ride.mirrorJoltL = Math.max(0, ride.mirrorJoltL - dt);
  if (ride.mirrorJoltR > 0) ride.mirrorJoltR = Math.max(0, ride.mirrorJoltR - dt);
  if (ride.brace > 0) ride.brace = Math.max(0, ride.brace - dt);
  if (!spec.cabin && ride.fallen) {
    ride.speed = 0;
    ride.pedalling = false;
    ride.braking = false;
    ride.reversing = false;
    ride.surge *= Math.exp(-8 * dt);
    ride.steer *= Math.exp(-6 * dt);
    // Bike is stopped on the ground while the wheels continue free-spinning smoothly down.
    ride.roll += ride.wheelSpin * dt;
    ride.wheelSpin *= Math.exp(-0.95 * dt);
    ride.fallElapsed += dt;
    const recoverBoost = ride.fallElapsed > 0.95 && throttle > 0.2 ? 1.8 : 1;
    ride.fallTimer = Math.max(0, ride.fallTimer - dt * recoverBoost);
    const gettingUp = ride.fallTimer < 0.55;
    const targetRoll = gettingUp ? 0 : ride.fallSide * 1.38;
    const targetDrop = gettingUp ? 0 : 0.12;
    const ease = 1 - Math.exp(-(gettingUp ? 7.5 : 10) * dt);
    ride.fallRoll += (targetRoll - ride.fallRoll) * ease;
    ride.fallDrop += (targetDrop - ride.fallDrop) * ease;
    if (ride.fallTimer <= 0) {
      ride.fallen = false;
      ride.fallRoll = 0;
      ride.fallDrop = 0;
      ride.lean = 0;
      ride.wheelSpin = 0;
    }
    return 0;
  }
  if (spec.cabin) {
    const front = ride.frontDamage || 0;
    const rear = ride.rearDamage || 0;
    const crashPop = ride.crash > 0 ? Math.sin((1 - ride.crash / (ride.crashDuration || 0.48)) * Math.PI) * 0.14 * ride.crashStrength : 0;
    // Front hood only lifts from front damage; rear hits pop the rear boot lid instead.
    const baseHood = front > 0.08 ? (ride.stalled && front >= 0.45 ? 0.72 : 0.05 + front * 0.52) : 0;
    const targetHood = Math.min(0.82, baseHood + (front > 0 && ride.crashDir > 0 ? crashPop : 0));
    ride.hoodAngle = dt > 0 ? ride.hoodAngle + (targetHood - ride.hoodAngle) * (1 - Math.exp(-10 * dt)) : targetHood;
    const baseBoot = rear > 0.08 ? (ride.stalled && rear >= 0.45 ? 0.68 : 0.06 + rear * 0.48) : 0;
    const targetBoot = Math.min(0.76, baseBoot + (rear > 0 && ride.crashDir < 0 ? crashPop : 0));
    ride.bootAngle = dt > 0 ? ride.bootAngle + (targetBoot - ride.bootAngle) * (1 - Math.exp(-10 * dt)) : targetBoot;
    const baseSmoke = ride.stalled ? 1 : (front > 0.3 ? (front - 0.25) * 0.95 : 0);
    if (ride.smokeLevel > baseSmoke && dt > 0) {
      ride.smokeLevel = Math.max(baseSmoke, ride.smokeLevel - dt * 0.14);
    } else if (ride.smokeLevel < baseSmoke) {
      ride.smokeLevel = baseSmoke;
    }
    const cranking = ride.stalled && !ride.stopping && Math.abs(throttle) > 0.1;
    if (dt > 0) {
      ride.stallFlare = cranking
        ? Math.min(1, ride.stallFlare + dt * 2.8)
        : Math.max(0, ride.stallFlare - dt * 0.85);
    }
  }
  if (ride.climbOffset) {
    ride.climbOffset *= Math.exp(-11 * dt);
    if (Math.abs(ride.climbOffset) < 0.002) ride.climbOffset = 0;
  }
  const dur = ride.bumpDuration || BIKE_BUMP_DURATION;
  const bumpClimb = ride.bumpKind === 'high' && ride.bump > dur * 0.45
    ? 0.2
    : ride.bump > dur * 0.65 ? 0.35 : 1;
  const top = sprint ? spec.sprint : spec.cruise;
  ride.throttle = throttle;
  ride.boosting = Boolean(sprint);
  const slow = (rate) => (Math.sign(ride.speed) * Math.max(0, Math.abs(ride.speed) - rate * dt)) || 0;
  const ebrake = Boolean(handbrake && !ride.stalled && !ride.stopping && !ride.fallen);
  ride.handbrake = ebrake;
  ride.braking = Boolean((ride.stopping && ride.speed > 0.25) || (throttle < -0.1 && ride.speed > 0.25) || (throttle > 0.1 && ride.speed < -0.25) || (ebrake && ride.speed > 0.25));
  ride.pedalling = !ride.stopping && !ride.stalled && throttle > 0.1 && ride.speed < top + 0.2;
  if (ride.stopping || ride.stalled) ride.speed = slow(spec.brake);
  else if (ebrake && Math.abs(steer) < 0.15) ride.speed = slow(spec.brake * 1.15);
  else if (throttle > 0.1) {
    if (ride.speed < 0) ride.speed = Math.min(0, ride.speed + spec.brake * dt);
    else {
      const goal = top * throttle;
      // An engine pulls less as it nears its top speed.
      const push = spec.push * (1 - spec.fade * Math.max(0, ride.speed) / top);
      ride.speed = ride.speed < goal
        ? Math.min(goal, ride.speed + push * bumpClimb * dt)
        : Math.max(goal, ride.speed - (spec.drag ?? spec.coast) * 2 * dt);
      if (ebrake && ride.speed > 4.5) ride.speed = Math.max(4.5, ride.speed - 2.6 * dt);
    }
  } else if (throttle < -0.1) {
    const revPush = spec.cabin ? spec.push : spec.push * 0.45;
    ride.speed = ride.speed > 0 ? Math.max(0, ride.speed - spec.brake * dt) : Math.max(-spec.back, ride.speed - revPush * dt);
  } else ride.speed = slow(ebrake ? spec.brake * 0.75 : spec.coast);
  ride.reversing = ride.speed < -0.15 || (throttle < -0.1 && ride.speed <= 0.1);
  if (spec.cabin) {
    if (ride.braking) ride.brakeSpeed = Math.max(ride.brakeSpeed, Math.abs(before));
    else if (Math.abs(ride.speed) > 0.6) ride.brakeSpeed = 0;
    if (before > 0.02 && ride.speed <= 0.02 && ride.brakeSpeed >= 2.2) {
      ride.brakeJerk = 0.42;
      ride.brakeJerkStrength = THREE.MathUtils.clamp(ride.brakeSpeed / 11, 0.35, 1);
      ride.brakeSpeed = 0;
    }
  }
  if (dt > 0) ride.surge += ((ride.speed - before) / dt - ride.surge) * (1 - Math.exp(-7 * dt));

  // Surface-aware drifting: handbrake kicks the rear out on cars and two-wheelers; fast cornering on sand/grass also slides.
  let driftRateBoost = 1;
  {
    const surfaceGrip = surface === 'sand' ? 0.62 : surface === 'grass' ? 0.74 : 1;
    const absSpeed = Math.abs(ride.speed);
    const steering = Math.abs(steer) > 0.15;
    const powerSlide = !ride.stalled && !ride.fallen && ride.speed > (spec.cabin ? 7.8 : 8.8) * surfaceGrip && Math.abs(steer) > 0.5;
    const drifting = !ride.stalled && !ride.fallen && ride.speed > 3.2 && ((ebrake && steering) || powerSlide);
    let targetSlip = 0;
    if (drifting) {
      const speedNorm = THREE.MathUtils.clamp((absSpeed - 3) / 11, 0.25, 1);
      const cap = spec.cabin ? 0.62 : 0.44;
      const maxSlip = ebrake ? (spec.cabin ? 0.56 : 0.42) : (surface === 'sand' ? 0.4 : surface === 'grass' ? 0.34 : 0.26);
      targetSlip = -Math.sign(steer) * Math.min(1, Math.abs(steer)) * maxSlip * speedNorm / Math.sqrt(surfaceGrip);
      targetSlip = THREE.MathUtils.clamp(targetSlip, -cap, cap);
      driftRateBoost = ebrake ? (spec.cabin ? 1.34 : 1.24) : 1.14;
    }
    const slipEase = 1 - Math.exp(-(drifting ? 6.2 : 5.4) * dt);
    ride.driftAngle = dt > 0 ? ride.driftAngle + (targetSlip - ride.driftAngle) * slipEase : targetSlip;
    if (Math.abs(ride.driftAngle) < 0.004 && !drifting) ride.driftAngle = 0;
    ride.driftIntensity = THREE.MathUtils.clamp((Math.abs(ride.driftAngle) - 0.06) / (spec.cabin ? 0.34 : 0.26), 0, 1) *
      THREE.MathUtils.clamp((absSpeed - 2.4) / 5.5, 0, 1);
  }

  const limit = Math.min(spec.lock, Math.atan((spec.grip * spec.wheelbase) / Math.max(1, ride.speed ** 2)));
  ride.steer += (-steer * limit - ride.steer) * (1 - Math.exp(-spec.turn * dt));
  const rate = ((ride.speed * Math.tan(ride.steer)) / spec.wheelbase) * driftRateBoost;
  ride.heading += rate * dt;
  let extraLean = 0;
  let leanScale = spec.lean;
  if (!spec.cabin) {
    const steeringHard = Math.abs(steer) >= 0.65 && ride.speed > 4.5;
    const hardTurn = Boolean(pushLean) && Math.abs(steer) >= 0.65 && ride.speed > spec.cruise * 1.04;
    if (spec.motor) {
      // Normal turns use a modest everyday lean; long-holding a turn leans deeper, and +Shift pushes to the limit.
      leanScale = 0.48;
      ride.turnHold = dt > 0
        ? (steeringHard ? Math.min(1, (ride.turnHold || 0) + dt * 0.85) : Math.max(0, (ride.turnHold || 0) - dt * 2.8))
        : (ride.turnHold || 0);
      const longPress = Math.max(0, (ride.turnHold - 0.35) / 0.65);
      extraLean += Math.sign(ride.lean || -steer || 1) * longPress * 0.18;
    }
    ride.leanStrain = dt > 0
      ? (hardTurn ? Math.min(1, ride.leanStrain + dt * 0.42 * (ride.speed / spec.cruise)) : Math.max(0, ride.leanStrain - dt * 2.2))
      : ride.leanStrain;
    extraLean += Math.sign(ride.lean || -steer || 1) * ride.leanStrain * (spec.motor ? 0.5 : 0.36);
  }
  const driftRoll = spec.cabin ? ride.driftAngle * 0.14 : 0;
  ride.lean += ((Math.atan((ride.speed * rate) / 9.8) * leanScale + driftRoll + extraLean) - ride.lean) * (1 - Math.exp(-8 * dt));
  if (!spec.cabin && Math.abs(ride.lean) >= BIKE_OVERLEAN_LIMIT && ride.speed > 4.5) {
    triggerBikeFall(ride, Math.sign(ride.lean), ride.speed);
    return 0;
  }
  ride.roll += (ride.speed * dt) / spec.wheel;
  if (ride.pedalling) ride.crank += (Math.max(1.6, ride.speed) * dt * Math.PI * 2) / GEAR;
  return rate * dt;
}

// Angles of a two-part limb hanging from a joint so its end reaches (dy, dz).
export function reach(dy, dz, upper, lower, bend) {
  const d = Math.min(upper + lower - 0.002, Math.hypot(dy, dz)), aim = Math.atan2(-dz, -dy);
  const a = Math.acos(Math.min(1, (upper * upper + d * d - lower * lower) / (2 * upper * d)));
  const b = Math.PI - Math.acos(Math.max(-1, Math.min(1, (upper * upper + lower * lower - d * d) / (2 * upper * lower))));
  return [aim + a * bend, -b * bend];
}

// Keeps the shoes on the pedals or footrests and the hands on the grips.
export function riderPose({ crank, spec = BICYCLE }) {
  const { hip, grip, foot, tilt, nod, knees = 0, elbows = 0 } = spec.seat;
  // Motor riders bend at the ankle, 63 mm above the sole.
  const leg = (phase) => (foot
    ? reach(foot.y + 0.063 - hip.y, foot.z - hip.z, 0.4, 0.37, 1)
    : reach(CRANK.y + Math.cos(phase) * CRANK.arm + 0.02 - hip.y, CRANK.z + 0.045 - Math.sin(phase) * CRANK.arm - hip.z, 0.4, 0.43, 1));
  const [lThigh, lShin] = leg(crank), [rThigh, rShin] = leg(crank + Math.PI);
  const shoulder = { y: hip.y + 0.45 * Math.cos(tilt), z: hip.z + 0.45 * Math.sin(tilt) };
  const [arm, elbow] = reach(grip.y - shoulder.y, grip.z - shoulder.z, 0.27, 0.27, -1);
  return {
    hipX: 0, hipY: hip.y, hipZ: hip.z, torsoTilt: tilt, torsoYaw: 0, lThigh, rThigh, lShin, rShin, knees,
    lShPitch: arm - tilt, rShPitch: arm - tilt, lShRoll: -elbows, rShRoll: elbows, lElbow: elbow, rElbow: elbow, headNod: nod,
  };
}

function tube(a, b, r) {
  const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b), along = to.clone().sub(from);
  const g = new THREE.CylinderGeometry(r, r, along.length(), 7);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.normalize()));
  return g.translate(...from.add(to).multiplyScalar(0.5).toArray());
}

const paint = (geometry, hex) => {
  const c = new THREE.Color(hex), count = geometry.attributes.position.count, colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) c.toArray(colors, i * 3);
  return geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
};

function wheelGeometry() {
  const parts = [paint(new THREE.TorusGeometry(WHEEL - 0.02, 0.02, 7, 26).rotateY(Math.PI / 2), 0x1b1c1e),
    paint(new THREE.TorusGeometry(WHEEL - 0.045, 0.009, 5, 26).rotateY(Math.PI / 2), 0xb9bec2),
    paint(new THREE.CylinderGeometry(0.024, 0.024, 0.09, 8).rotateZ(Math.PI / 2), 0x8f959a)];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2, r = WHEEL - 0.045;
    parts.push(paint(tube([i % 2 ? 0.02 : -0.02, 0, 0], [0, Math.cos(a) * r, Math.sin(a) * r], 0.0025), 0xc4c9cc));
  }
  return mergeGeometries(parts);
}

const STAND_DOWN = new THREE.Vector3(-0.14, -0.3, 0.06);
const STAND_FOLDED = new THREE.Quaternion().setFromUnitVectors(STAND_DOWN.clone().normalize(), new THREE.Vector3(-0.08, 0.05, 1).normalize());

// A plain city bicycle. It illustrates riding and does not copy a campus bicycle.
export function createBicycle() {
  const metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0 });
  const group = new THREE.Group();
  group.name = 'bicycle';
  group.visible = false;
  const add = (parent, geometry) => {
    const mesh = new THREE.Mesh(geometry, metal);
    mesh.castShadow = false;
    parent.add(mesh);
    return mesh;
  };
  const FRAME = 0x1f6f63, DARK = 0x24272a, STEEL = 0xaab0b4;
  const rear = [0, WHEEL, WHEELBASE / 2], crank = [0, CRANK.y, CRANK.z], seat = [0, 0.78, 0.2], head = [0, 0.8, -0.31];
  add(group, mergeGeometries([
    paint(tube(crank, seat, 0.017), FRAME), paint(tube(crank, [0, 0.66, -0.35], 0.021), FRAME),
    paint(tube(seat, head, 0.018), FRAME), paint(tube([0, 0.64, -0.355], [0, 0.88, -0.29], 0.022), FRAME),
    ...[-0.05, 0.05].flatMap((x) => [
      paint(tube([x, rear[1], rear[2]], [x * 0.6, crank[1], crank[2]], 0.01), FRAME),
      paint(tube([x, rear[1], rear[2]], [x * 0.5, seat[1], seat[2]], 0.009), FRAME),
      paint(tube([x * 1.6, 0.72, 0.3], [x * 1.6, 0.72, 0.7], 0.007), STEEL),
      paint(tube([x, rear[1], rear[2]], [x * 1.6, 0.72, 0.66], 0.006), STEEL)]),
    paint(tube(seat, [0, 0.86, 0.215], 0.013), STEEL),
    paint(new THREE.SphereGeometry(1, 10, 6).scale(0.085, 0.032, 0.13).translate(0, 0.88, 0.22), DARK),
    paint(new THREE.TorusGeometry(WHEEL + 0.025, 0.012, 4, 14, Math.PI * 0.8).rotateY(-Math.PI / 2).rotateX(0.2).translate(...rear), FRAME),
    paint(new THREE.CylinderGeometry(0.095, 0.095, 0.008, 18).rotateZ(Math.PI / 2).translate(0.055, CRANK.y, CRANK.z), STEEL),
  ]));
  // The stand swings back along the frame for riding and down to hold a parked bicycle.
  const stand = add(group, paint(tube([0, 0, 0], STAND_DOWN.toArray(), 0.008), STEEL));
  stand.name = 'stand';
  stand.position.set(-0.06, 0.32, 0.3);
  const wheel = wheelGeometry();
  const rearWheel = add(group, wheel);
  rearWheel.position.set(...rear);

  const steering = new THREE.Group();
  steering.position.set(0, 0, -WHEELBASE / 2 + 0.12);
  group.add(steering);
  const front = -0.12;
  add(steering, mergeGeometries([
    ...[-0.05, 0.05].map((x) => paint(tube([x, WHEEL, front], [x * 0.7, 0.68, 0.045], 0.011), FRAME)),
    paint(tube([0, 0.86, 0.09], [0, 0.98, 0.1], 0.013), STEEL),
    paint(tube([-0.17, 0.99, 0.08], [0.17, 0.99, 0.08], 0.012), STEEL),
    ...[-1, 1].flatMap((s) => [paint(tube([s * 0.17, 0.99, 0.08], [s * 0.27, 1.02, 0.12], 0.012), STEEL),
      paint(tube([s * 0.2, 1.0, 0.09], [s * 0.3, 1.025, 0.15], 0.018), DARK)]),
    paint(new THREE.SphereGeometry(0.028, 9, 6).translate(-0.12, 1.02, 0.08), 0xd8b24a),
    paint(new THREE.TorusGeometry(WHEEL + 0.025, 0.012, 4, 14, Math.PI * 0.6).rotateY(-Math.PI / 2).rotateX(-0.35).translate(0, WHEEL, front), FRAME),
    paint(new THREE.CylinderGeometry(0.042, 0.03, 0.06, 10).rotateX(Math.PI / 2).translate(0, 0.86, -0.02), 0xf4efdc),
  ]));
  const frontWheel = add(steering, wheel);
  frontWheel.position.set(0, WHEEL, front);

  const pedals = new THREE.Group();
  pedals.position.set(...crank);
  group.add(pedals);
  const pedalPads = [];
  for (const s of [-1, 1]) {
    add(pedals, paint(tube([s * 0.075, 0, 0], [s * 0.075, s * CRANK.arm, 0], 0.01), STEEL));
    const pad = add(pedals, paint(new THREE.BoxGeometry(0.09, 0.02, 0.085), DARK));
    pad.position.set(s * 0.12, s * CRANK.arm, 0);
    pedalPads.push(pad);
  }

  return {
    group,
    update(x, y, z, ride) {
      group.visible = true;
      stand.quaternion.copy(STAND_FOLDED);
      group.position.set(x, y + bikeBumpLift(ride) + bikeFallDrop(ride), z);
      group.rotation.set(ride.tilt + bikeBumpPitch(ride), ride.heading, ride.fallen ? bikeFallRoll(ride) : ride.lean + bikeBumpRoll(ride) + bikeBraceLean(ride), 'YXZ');
      steering.rotation.y = ride.steer;
      rearWheel.rotation.x = frontWheel.rotation.x = -ride.roll;
      // The left pedal is at the top when the rider's left foot is, crank angle 0.
      pedals.rotation.x = Math.PI - ride.crank;
      for (const pad of pedalPads) pad.rotation.x = -pedals.rotation.x;
    },
    park() {
      stand.quaternion.identity();
      group.rotation.z = LEAN_ON_STAND;
      steering.rotation.y = 0.35;
    },
  };
}
