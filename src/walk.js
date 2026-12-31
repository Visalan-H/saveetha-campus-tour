import { towerRampHeight } from './ahs.js';
import { RING, LOBBY, worldToBlock, interiorAt, inUpperGallery, GALLERY_FLOOR, collegeEntryHeight, templeHeight, hostelStepHeight, onRoadsideWalk, WALK_LIFT, pavingRise, surfaceRise, onLakeRoad, frontWalkHeight } from './site.js';
import { groundRise, lakeRoadHeight } from './terrain.js';
import * as THREE from 'three';
import { gardenHeight } from './garden-site.js';
import { moveAndDetect, moveLongAndDetect, resolve, hasOverhead, ceilingHeightAt, cameraClearDistance, surfaceHeightAt, foliageAt, sprinklerAt, kerbAt, seatAt, resolveHit } from './collision.js';
import { middleCourtHeight } from './court-middle.js';
import { MOVES } from './moves.js';
import { toView, viewSize } from './phone-view.js';
import { BIKE_CLIMB, BIKE_HIGH_KERB_SPEED, newRide, stepRide, triggerBikeBump, triggerBikeBrace, triggerBikeFall, bikeBumpLift, bikeBumpPitch, bikeBumpRoll, bikeBraceLean, bikeFallRoll, bikeFallDrop, carBrakeJerkPitch, triggerCarCrash, triggerMirrorHit, carCrashPitch, carCrashRoll, carCrashShake } from './bicycle.js';
import { carSurfaceAt } from './car-drift.js';

const KEYS = {
  KeyW: 'f', ArrowUp: 'f',
  KeyS: 'b', ArrowDown: 'b',
  KeyA: 'l', ArrowLeft: 'l',
  KeyD: 'r', ArrowRight: 'r',
};

const GRAVITY = 11.5;
export const JUMP_APEX = 0.65;
export const HIP_HEIGHT = 0.8;
const TAKEOFF = Math.sqrt(2 * GRAVITY * JUMP_APEX);
const FAST_FALL_SPEED = -10.5;

export const STANDING_HEIGHT = 1.72;
// The straight legs of the figure reach this far below its own floor.
const SOLE_DROP = 0.0325;
export const ROLL_HEIGHT = 0.88;
export const ROLL_EYE = 0.72;
export const SEATED_EYE = 0.86;
export const SEAT_REACH = 0.72;
// Hip to floor beyond the lip, clear of the seat by the walker's own radius.
const STEP_OFF = 0.46;
const KNEE_REACH = 0.4;
// Turning on a seat: lift the legs, swing round over the seat, lower them on the other side.
const LEG_LIFT_TIME = 0.24;
const SWIVEL_TIME = 0.5;
export const ROLL_DURATION = 0.62;
export const STRIDE_DURATION = 0.42;
export const STRIDE_CLEARANCE = 0.28;
export const STUMBLE_DURATION = 0.52;
export const STUMBLE_COOLDOWN = 0.9;
export const STUN_DURATION = 0.5;
export const LEAF_HALO_DURATION = 0.85;
export const HIT_PAUSE_DURATION = 0.14;
export const JUMP_TUCK_CLEARANCE = 0.35;
// A jump lands on anything it can tuck over, so it never ends inside a top.
const JUMP_LAND_REACH = JUMP_TUCK_CLEARANCE;
export const THIRD_PERSON_DIST = 3.4;
export const THIRD_PERSON_HEIGHT = 2.15;
const ON_FOOT = { distance: THIRD_PERSON_DIST, height: THIRD_PERSON_HEIGHT };

export function floorAt(x, z, upper = false) {
  const {u,v} = worldToBlock(x,z);
  let rise = upper ? GALLERY_FLOOR : 0;
  rise = Math.max(rise, collegeEntryHeight(u,v), templeHeight(x,z), hostelStepHeight(x,z), gardenHeight(x,z), lakeRoadHeight(x,z), frontWalkHeight(x,z), towerRampHeight(x,z), upper ? 0 : middleCourtHeight(u,v));
  if (!upper && onRoadsideWalk(u, v)) rise = Math.max(rise, WALK_LIFT);
  if (interiorAt(u, v)) rise = LOBBY.floor;
  for(let i=0;i<3;i++) {
    if(Math.abs(x)<7+i*.6 && z>=RING.rWall && z<RING.porch.z0+1.6+i*.6) {
      rise=.42-i*.14;
      break;
    }
  }
  return rise;
}

export class WalkControls {
  constructor(camera, dom, world, {
    stick,
    knob,
    eye = 1.65,
    radius = 0.35,
    avatar = null,
    onViewChange = null,
    onDizzy = null,
    onFoliage = null,
    bicycle = null,
    garage = null,
    onRide = null,
    onNoExit = null,
    onNearVehicle = null,
    onStep = null,
    onHorn = null,
    onSeatChange = null,
    onBoarding = null,
    random = Math.random,
  }) {
    this.camera = camera;
    this.dom = dom;
    this.world = world;
    this.stick = stick;
    this.knob = knob;
    this.eye = eye;
    this.radius = radius;
    this.avatar = avatar;
    this.onViewChange = onViewChange;
    this.onDizzy = onDizzy;
    this.onFoliage = onFoliage;
    this.bicycle = bicycle;
    // Parked vehicles to take, and the one in use. The bicycle needs neither.
    this.garage = garage;
    this.vehicle = null;
    this.nearVehicle = null;
    this.mount = null;
    this.onRide = onRide;
    this.onNoExit = onNoExit;
    this.onNearVehicle = onNearVehicle;
    this.onStep = onStep;
    this.onHorn = onHorn;
    // Starts the scene of getting into or out of a bus. Without it, both happen at once.
    this.boardBus = null;
    this.boarding = null;
    this.onBoarding = onBoarding;
    this.outsideView = false;
    // How far ahead of the camera drawing starts behind a bus. 0 keeps the usual 0.2 m.
    this.nearPlane = 0;
    this.ride = null;
    this.gesture = null;
    // Food in hand: what the avatar's arms do, and whether they are free.
    this.carry = null;
    this.handsFull = false;
    // Set while a scene walks the walker: { yaw, move }. An optional face turns the avatar
    // away from the view.
    this.autopilot = null;
    this.onHandsFull = null;
    this.onSeatChange = onSeatChange;
    this.random = random;
    this.enabled = false;
    this.yaw = 0;
    this.pitch = 0;
    this.pos = { x: 0, z: 0 };
    this.held = new Set();
    this.run = false;
    this.joy = { id: null, ox: 0, oy: 0, x: 0, y: 0 };
    this.pedals = { go: false, brake: false, drift: false, left: false, right: false };
    this.running = false;
    this.look = { id: null, x: 0, y: 0 };
    this.bob = 0;
    this.runPhase = 0;
    this.lastMoveSpeed = 0;
    this.room = null;
    this.flight = null;
    this.rolling = null;
    this.rollBlend = 0;
    this.queuedRoll = false;
    this.striding = null;
    this.strideBlend = 0;
    this.stumbleTimer = 0;
    this.stumbleStrength = 0;
    this.stumbleSide = 1;
    this.stumbleDir = 1;
    this.stumbleCooldown = 0;
    this.onKerb = false;
    this.turnstilePush = 0;
    this.thirdPerson = false;
    this.camDist = THIRD_PERSON_DIST;
    this.camY = null;
    this.wobbleTimer = 0;
    this.starTimer = 0;
    this.hitPauseTimer = 0;
    this.stunCooldown = 0;
    this.inBush = false;
    this.bushCatchTimer = 0;
    this.bushBurstCooldown = 0;
    this.leafHaloTimer = 0;
    this.bushRustle = 0;
    this.bushBend = 0;
    this.bushBendSide = 1;
    this.bushBendPlant = null;
    this.inSpray = false;
    this.sprayExposure = 0;
    this.sprayFlinch = 0;
    this.sprayFlinchTimer = 0;
    this.sprayFlinchSide = 1;
    this.sprayAwayX = 0;
    this.sprayAwayZ = 0;
    this.wetness = 0;
    this.wetLegs = 0;
    this.wetTorso = 0;
    this.wetHead = 0;
    this.resetSeat();
    this.avatarYaw = 0;
    this.bind();
  }

  bind() {
    window.addEventListener('keydown', (e) => {
      if (!this.enabled || e.target.closest?.('dialog')) return;
      if (e.code === 'Escape') this.dom.classList.remove('mouse-look');
      const inField = Boolean(e.target.closest?.('button,select,input,textarea,[contenteditable]'));
      if (e.code === 'Space') {
        if (inField || e.altKey || e.ctrlKey || e.metaKey) return;
        e.preventDefault();
        if (this.ride && Math.abs(this.ride.speed) >= 1.2) {
          this.handbrake = true;
          return;
        }
        if (!e.repeat && !(this.boarding && this.endBoarding())) this.jump();
        return;
      }
      if (e.code === 'KeyC' || e.code === 'ControlLeft' || e.code === 'ControlRight') {
        if (inField || e.altKey || e.metaKey) return;
        e.preventDefault();
        if (!e.repeat) this.roll();
        return;
      }
      if (e.code === 'KeyV') {
        if (inField || e.altKey || e.ctrlKey || e.metaKey) return;
        e.preventDefault();
        if (!e.repeat) this.toggleThirdPerson();
        return;
      }
      if (e.code === 'KeyB') {
        if (inField || e.altKey || e.ctrlKey || e.metaKey) return;
        e.preventDefault();
        if (!e.repeat) this.toggleRide();
        return;
      }
      if (e.code === 'KeyH' && this.ride) {
        if (inField || e.altKey || e.ctrlKey || e.metaKey) return;
        e.preventDefault();
        if (!e.repeat) this.onHorn?.();
        return;
      }
      const gesture = Object.keys(MOVES).find((kind) => MOVES[kind].key === e.code);
      if (gesture) {
        if (inField || e.altKey || e.ctrlKey || e.metaKey) return;
        e.preventDefault();
        if (!e.repeat) this.startGesture(gesture);
        return;
      }
      if (e.code === 'KeyE') {
        if (inField || e.altKey || e.ctrlKey || e.metaKey) return;
        e.preventDefault();
        if (!e.repeat) this.toggleSit();
        return;
      }
      if (e.code === 'KeyT') {
        if (inField || e.altKey || e.ctrlKey || e.metaKey) return;
        if (this.seated?.canTurn) {
          e.preventDefault();
          if (!e.repeat) this.turnSeat();
        }
        return;
      }
      if (e.code === 'KeyF') {
        if (inField || e.altKey || e.ctrlKey || e.metaKey) return;
        e.preventDefault();
        if (!e.repeat) this.stride();
        return;
      }
      if (KEYS[e.code]) {
        this.held.add(KEYS[e.code]);
        e.preventDefault();
      }
      if (e.key === 'Shift') this.run = true;
    });
    window.addEventListener('keyup', (e) => {
      if (KEYS[e.code]) this.held.delete(KEYS[e.code]);
      if (e.key === 'Shift') this.run = false;
      if (e.code === 'Space') this.handbrake = false;
    });
    window.addEventListener('blur', () => {
      this.dom.classList.remove('mouse-look');
      this.held.clear();
      this.run = false;
      this.liftPedals();
      this.handbrake = false;
    });

    this.dom.addEventListener('mousedown', (e) => {
      if (!this.enabled || e.button !== 0) return;
      this.dom.focus({preventScroll:true});
      // Keep looking inside the canvas if the browser declines pointer lock.
      this.dom.classList.add('mouse-look');
      if (document.pointerLockElement !== this.dom && this.dom.requestPointerLock) {
        try {
          const p = this.dom.requestPointerLock();
          if (p && p.catch) p.catch(() => {});
        } catch {}
      }
    });
    this.dom.addEventListener('blur', () => this.dom.classList.remove('mouse-look'));
    document.addEventListener('pointerlockchange', () => {
      if (document.pointerLockElement !== this.dom) this.dom.classList.remove('mouse-look');
    });
    document.addEventListener('mousemove', (e) => {
      if (!this.enabled) return;
      const fallback = e.target === this.dom && this.dom.classList.contains('mouse-look');
      if (document.pointerLockElement === this.dom || fallback) this.turn(e.movementX, e.movementY, 0.0022);
    });

    const opts = { passive: false };
    this.dom.addEventListener('touchstart', (e) => this.touchStart(e), opts);
    this.dom.addEventListener('touchmove', (e) => this.touchMove(e), opts);
    this.dom.addEventListener('touchend', (e) => this.touchEnd(e), opts);
    this.dom.addEventListener('touchcancel', (e) => this.touchEnd(e), opts);
  }

  turn(dx, dy, k) {
    this.yawGoal = null;
    this.yaw -= dx * k;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * k, -1.2, 1.25);
  }

  touchStart(e) {
    if (!this.enabled) return;
    e.preventDefault();
    for (const t of e.changedTouches) {
      const { x, y } = toView(t.clientX, t.clientY);
      if (!this.ride && x < viewSize().width / 2 && this.joy.id === null) {
        Object.assign(this.joy, { id: t.identifier, ox: x, oy: y, x: 0, y: 0 });
        this.stick.style.setProperty('--x', `${x - 52}px`);
        this.stick.style.setProperty('--y', `${y - 52}px`);
        this.stick.classList.add('on');
        this.knob.style.transform = 'translate(0px, 0px)';
      } else if (this.look.id === null) {
        Object.assign(this.look, { id: t.identifier, x, y });
      }
    }
  }

  touchMove(e) {
    if (!this.enabled) return;
    e.preventDefault();
    for (const t of e.changedTouches) {
      const { x, y } = toView(t.clientX, t.clientY);
      if (t.identifier === this.joy.id) {
        let dx = x - this.joy.ox;
        let dy = y - this.joy.oy;
        const len = Math.hypot(dx, dy);
        const max = 40;
        if (len > max) {
          dx = (dx / len) * max;
          dy = (dy / len) * max;
        }
        this.joy.x = dx / max;
        this.joy.y = dy / max;
        this.knob.style.transform = `translate(${dx}px, ${dy}px)`;
      } else if (t.identifier === this.look.id) {
        this.turn(x - this.look.x, y - this.look.y, 0.005);
        this.look.x = x;
        this.look.y = y;
      }
    }
  }

  touchEnd(e) {
    for (const t of e.changedTouches) {
      if (t.identifier === this.joy.id) {
        Object.assign(this.joy, { id: null, x: 0, y: 0 });
        this.stick.classList.remove('on');
        this.knob.style.transform = '';
      } else if (t.identifier === this.look.id) {
        this.look.id = null;
      }
    }
  }

  pedal(name, down) {
    this.pedals[name] = down && Boolean(this.ride);
  }

  liftPedals() {
    for (const name in this.pedals) this.pedals[name] = false;
  }

  enable() {
    const e = new THREE.Euler().setFromQuaternion(this.camera.quaternion, 'YXZ');
    this.yaw = e.y;
    this.pitch = e.x;
    this.pos.x = this.camera.position.x;
    this.pos.z = this.camera.position.z;
    if (!this.world.indoors) this.garage?.clear(this.pos, this.radius + 0.05);
    this.flight = null;
    this.rolling = null;
    this.rollBlend = 0;
    this.queuedRoll = false;
    this.striding = null;
    this.strideBlend = 0;
    this.stumbleTimer = 0;
    this.stumbleStrength = 0;
    this.stumbleDir = 1;
    this.stumbleCooldown = 0;
    this.onKerb = false;
    this.turnstilePush = 0;
    this.camDist = THIRD_PERSON_DIST;
    this.camY = null;
    this.wobbleTimer = 0;
    this.starTimer = 0;
    this.hitPauseTimer = 0;
    this.stunCooldown = 0;
    this.inBush = false;
    this.bushCatchTimer = 0;
    this.bushBurstCooldown = 0;
    this.leafHaloTimer = 0;
    this.bushRustle = 0;
    this.bushBend = 0;
    this.bushBendSide = 1;
    this.bushBendPlant = null;
    this.inSpray = false;
    this.sprayExposure = 0;
    this.sprayFlinch = 0;
    this.sprayFlinchTimer = 0;
    this.sprayFlinchSide = 1;
    this.sprayAwayX = 0;
    this.sprayAwayZ = 0;
    this.wetness = 0;
    this.wetLegs = 0;
    this.wetTorso = 0;
    this.wetHead = 0;
    this.resetSeat();
    this.avatarYaw = this.yaw;
    this.ground = this.camera.position.y - this.eye;
    const { u, v } = worldToBlock(this.pos.x, this.pos.z);
    this.upperGallery = inUpperGallery(u, v) && Math.abs(this.ground - GALLERY_FLOOR) < 0.1;
    this.enabled = true;
    if (this.avatar) this.avatar.group.visible = this.thirdPerson;
    this.onDizzy?.(0, this.thirdPerson);
    this._emitSeatState(true);
  }

  resetSeat() {
    this.seated = null;
    this.sitBlend = 0;
    this.sitTime = 0;
    this.sitPose = 'lap';
    this.sitDrop = 0;
    this.nearSeat = null;
    this.yawGoal = null;
    this.ignoreHeldMove = false;
    // What is drawn trails the walker by this much after sitting, turning or standing.
    this.trail = { x: 0, y: 0, z: 0 };
    // How far the figure stands above the walk height, so its soles rest on the drawn surface.
    this.footLift = 0;
    this.swivel = null;
    this.legLift = 0;
    this._seatKey = '';
  }

  // Puts the walker at a new spot at once and lets the view and avatar glide there.
  glideTo(x, y, z) {
    this.trail.x += this.pos.x - x;
    this.trail.y += this.ground - y;
    this.trail.z += this.pos.z - z;
    this.pos.x = x;
    this.pos.z = z;
    this.ground = y;
  }

  floorBelow(p, maxHeight) {
    return Math.max(floorAt(p.x, p.z, this.upperGallery), surfaceHeightAt(p, 0, this.world, maxHeight));
  }

  // Moves the hips to the edge on the facing side and measures how far the feet hang.
  settleOnSeat() {
    const s = this.seated;
    const fx = -Math.sin(s.yaw);
    const fz = -Math.cos(s.yaw);
    this.glideTo(s.x + fx * s.lean, s.y, s.z + fz * s.lean);
    s.drop = s.y - this.floorBelow({ x: this.pos.x + fx * KNEE_REACH, z: this.pos.z + fz * KNEE_REACH }, s.y - 0.05);
  }

  _emitSeatState(force = false) {
    const state = {
      near: Boolean(this.enabled && !this.seated && this.nearSeat),
      seated: Boolean(this.enabled && this.seated),
      canTurn: Boolean(this.enabled && this.seated?.canTurn),
      facingTable: Boolean(this.enabled && this.seated?.facingTable),
    };
    const key = `${state.near}|${state.seated}|${state.canTurn}|${state.facingTable}`;
    if (!force && key === this._seatKey) return;
    this._seatKey = key;
    this.onSeatChange?.(state);
  }

  sit() {
    if (!this.enabled || this.seated || this.ride || this.flight || this.rolling) return false;
    const seat = seatAt(this.pos, SEAT_REACH, this.world, this.ground);
    if (!seat) return false;
    this.stopGesture();
    this.sitPose = this.random() < 0.5 ? 'lap' : 'seat';
    // Benches at a table are sat on facing it, with T to turn outward.
    const yaw = seat.yaw + (seat.table ? Math.PI : 0);
    this.seated = { ...seat, yaw, baseYaw: seat.yaw, facingTable: seat.table, standPos: { x: this.pos.x, z: this.pos.z } };
    this.settleOnSeat();
    this.sitDrop = this.seated.drop;
    this.nearSeat = null;
    this.sitTime = 0;
    // A key or stick still held from walking up must be released before it can stand the walker up.
    this.ignoreHeldMove = true;
    // In 3rd-person keep the camera steady while the avatar turns smoothly;
    // in 1st-person ease the view smoothly toward the seat facing.
    this.yawGoal = this.thirdPerson ? null : yaw;
    this._emitSeatState();
    return true;
  }

  stand(jumpUp = false) {
    if (!this.seated) return false;
    const s = this.seated;
    this.seated = null;
    this.swivel = null;
    this.yawGoal = null;
    // Step off where the feet are, or back to where the walker came from if that is blocked.
    let spot = { x: this.pos.x - Math.sin(s.yaw) * STEP_OFF, z: this.pos.z - Math.cos(s.yaw) * STEP_OFF };
    let floor = this.floorBelow(spot, s.y);
    if (resolveHit({ ...spot }, this.radius, this.world, { minY: floor, maxY: floor + STANDING_HEIGHT })) {
      spot = s.standPos;
      floor = this.floorBelow(spot, s.y + 0.08);
    }
    this.glideTo(spot.x, floor, spot.z);
    this.nearSeat = seatAt(this.pos, SEAT_REACH, this.world, this.ground);
    this._emitSeatState();
    if (jumpUp) this.jump();
    return true;
  }

  toggleSit() {
    return this.seated ? this.stand() : this.sit();
  }

  turnSeat() {
    if (!this.enabled || !this.seated || !this.seated.canTurn) return false;
    this.seated.facingTable = !this.seated.facingTable;
    this.seated.yaw = this.seated.baseYaw + (this.seated.facingTable ? Math.PI : 0);
    this.settleOnSeat();
    const arc = Math.atan2(Math.sin(this.seated.yaw - this.avatarYaw), Math.cos(this.seated.yaw - this.avatarYaw));
    this.swivel = { progress: 0, yaw: this.avatarYaw, arc, trail: { ...this.trail } };
    if (!this.thirdPerson) this.yawGoal = this.seated.yaw;
    this._emitSeatState();
    return true;
  }

  startGesture(kind) {
    if (!this.enabled || !MOVES[kind] || this.flight || this.rolling || this.ride || this.seated || this.striding) return false;
    if (this.refuseHandsFull()) return false;
    // Nobody can see their own wave in first person, so step back for it.
    const stepBack = this.gesture ? this.gesture.stepBack : !this.thirdPerson;
    if (!this.thirdPerson) this.setThirdPerson(true);
    this.gesture = { kind, t: 0, stepBack };
    return true;
  }

  refuseHandsFull() {
    if (this.handsFull) this.onHandsFull?.();
    return this.handsFull;
  }

  stopGesture() {
    if (!this.gesture) return;
    const { stepBack } = this.gesture;
    this.gesture = null;
    if (stepBack && this.thirdPerson) this.setThirdPerson(false);
  }

  // Takes the parked vehicle beside the walker, or the bicycle when there is none.
  toggleRide() {
    if (this.boarding) return this.endBoarding();
    if (this.ride) {
      this.handbrake = false;
      // Nobody steps out of a moving car. It brakes first.
      if (!this.vehicle || Math.abs(this.ride.speed) < 1) return this.getOff();
      this.ride.stopping = true;
      return true;
    }
    if (!this.enabled || !this.bicycle || this.flight || this.rolling || this.seated) return false;
    if (this.refuseHandsFull()) return false;
    if (this.room || this.upperGallery || this.world.indoors) {
      this.onRide?.(false, true);
      return false;
    }
    this.stopGesture();
    this.striding = null;
    this.stumbleTimer = 0;
    this.vehicle = this.garage?.near(this.pos) ?? null;
    const start = this.standing();
    if (this.vehicle) {
      const { x, z, heading, spec } = this.vehicle;
      this.mount = this.garage.take(this.vehicle);
      this.ride = newRide(heading, spec);
      this.ride.damage = this.vehicle.damage || 0;
      this.ride.frontDamage = this.vehicle.frontDamage || 0;
      this.ride.rearDamage = this.vehicle.rearDamage || 0;
      this.ride.stalled = Boolean(this.vehicle.stalled);
      this.ride.hoodAngle = this.vehicle.hoodAngle || 0;
      this.ride.bootAngle = this.vehicle.bootAngle || 0;
      this.ride.mirrorL = this.vehicle.mirrorL || 0;
      this.ride.mirrorR = this.vehicle.mirrorR || 0;
      this.ride.smokeLevel = this.ride.stalled ? 1 : (this.ride.frontDamage > 0.3 ? (this.ride.frontDamage - 0.25) * 0.95 : 0);
      this.ride.rise = pavingRise(x, z);
      this.glideTo(x, floorAt(x, z), z);
      this.yawGoal = heading;
      if (this.vehicle.kind === 'bus') {
        // Everyone drives from the seat first. V still shows the bus from outside.
        this.outsideView = this.thirdPerson;
        if (this.boardBus && this.avatar) this.startBoarding(true, start);
        else this.sitAtWheel();
      }
    } else {
      this.mount = this.bicycle;
      this.ride = newRide(this.yaw);
      resolve(this.pos, this.ride.spec.radius, this.world, { minY: this.ground, maxY: this.ground + STANDING_HEIGHT });
    }
    this.seeVehicle(null);
    this.onRide?.(true, false);
    return true;
  }

  // The camera behind a bus hangs among the trees between the rows. Nothing between
  // it and the back of the bus is drawn, so that leaves do not fill the view. The
  // ground and the vehicles around stay whole.
  seePastLeaves({ box }) {
    const { x, z } = this.camera.position, sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const half = Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2) * this.camera.aspect * 1.1;
    let free = this.camDist - box.hv - 0.4;
    for (const o of this.world.obbs) {
      if (o === this.vehicle.box || Math.abs(o.x - x) > 18 || Math.abs(o.z - z) > 18) continue;
      let nearest = Infinity, left = true, right = true;
      for (const u of [-o.hu, o.hu]) for (const v of [-o.hv, o.hv]) {
        const dx = o.x + o.ux * u - o.uz * v - x, dz = o.z + o.uz * u + o.ux * v - z;
        const depth = -dx * sin - dz * cos, aside = dx * cos - dz * sin;
        nearest = Math.min(nearest, depth);
        left &&= aside < -half * depth;
        right &&= aside > half * depth;
      }
      if (!left && !right && nearest > -2 * o.hv) free = Math.min(free, nearest - 0.2);
    }
    const down = 0.14 - this.pitch + THREE.MathUtils.degToRad(this.camera.fov) / 2;
    const ground = down > 0.05 ? (this.camY - this.ground) / Math.sin(Math.min(down, Math.PI / 2)) * 0.8 : Infinity;
    this.setNearPlane(Math.min(free, ground));
  }

  setNearPlane(near) {
    if (near < 0.25) near = 0;
    if (Math.abs(near - this.nearPlane) < 0.05) return;
    this.nearPlane = near;
    this.camera.near = near || 0.2;
    this.camera.updateProjectionMatrix();
  }

  sitAtWheel() {
    if (this.thirdPerson) this.setThirdPerson(false);
    else this.faceBusWindshield();
  }

  // Where the walker stands and looks, before a scene moves them.
  standing() {
    return { x: this.pos.x, y: this.ground + this.footLift, z: this.pos.z, yaw: this.avatarYaw, look: this.yaw, pitch: this.pitch, fov: this.camera.fov };
  }

  startBoarding(entering, start) {
    const { spec, heading, rise } = this.ride, { x, z } = this.pos;
    this.mount.update(x, this.ground + rise, z, this.ride, 0);
    const span = { minY: this.ground + 0.3, maxY: this.ground + STANDING_HEIGHT };
    this.boarding = this.boardBus({
      entering, spec, start: { ...start, heading, walkFov: this.walkFov?.() ?? start.fov }, camera: this.camera, group: this.mount.group, follow: ON_FOOT,
      room: (at, dx, dz, distance) => cameraClearDistance(at, dx, dz, distance, 0.3, this.world, { minY: this.ground + 1.2, maxY: this.ground + 2.1 }),
      clear: (a, b) => !moveAndDetect({ x: a.x, z: a.z }, b.x - a.x, b.z - a.z, 0.2, this.world, 0.25, span).hit,
    });
    this.onBoarding?.(true);
  }

  // Runs at the end of the scene, or as soon as the visitor skips it.
  endBoarding() {
    const { entering } = this.boarding;
    this.dropBoarding();
    if (entering) this.sitAtWheel();
    else if (this.getOff(true)) {
      // The scene ended at this spot already, so nothing glides there from the seat.
      for (const axis of ['x', 'y', 'z']) this.trail[axis] = 0;
      this.camY = null;
    }
    return true;
  }

  dropBoarding() {
    if (!this.boarding) return;
    this.boarding.finish();
    this.boarding = null;
    this.mount?.door?.(0);
    this.onBoarding?.(false);
  }

  seeVehicle(vehicle) {
    if (vehicle === this.nearVehicle) return;
    this.nearVehicle = vehicle;
    this.onNearVehicle?.(vehicle);
  }

  getOff(now = false) {
    if (!this.ride) return false;
    this.handbrake = false;
    const { heading, spec, rise, damage, frontDamage, rearDamage, stalled, hoodAngle, bootAngle, mirrorL, mirrorR } = this.ride, { x, z } = this.pos;
    const exit = this.enabled ? this.exitSpot(heading, spec) : null;
    if (this.enabled && !exit) {
      this.ride.stopping = false;
      this.onNoExit?.(spec);
      return false;
    }
    const bus = this.vehicle?.kind === 'bus';
    if (bus && !now && exit?.byDoor && this.boardBus && this.avatar) {
      this.ride.stopping = false;
      this.liftPedals();
      const start = this.standing();
      if (this.outsideView && !this.thirdPerson) this.setThirdPerson(true);
      this.startBoarding(false, start);
      return true;
    }
    this.ride = null;
    this.liftPedals();
    this.yawGoal = null;
    this.mount.park();
    this.mount = null;
    if (exit && this.vehicle) this.glideTo(exit.x, this.ground, exit.z);
    else if (exit) Object.assign(this.pos, exit);
    if (this.vehicle) {
      this.vehicle.damage = damage || 0;
      this.vehicle.frontDamage = frontDamage || 0;
      this.vehicle.rearDamage = rearDamage || 0;
      this.vehicle.stalled = Boolean(stalled);
      if (bus && stalled) {
        // The next driver can start it again, dents and all.
        this.vehicle.stalled = false;
        this.vehicle.damage = Math.min(this.vehicle.damage, 0.4);
        this.vehicle.frontDamage = Math.min(this.vehicle.frontDamage, 0.3);
      }
      this.vehicle.hoodAngle = hoodAngle || 0;
      this.vehicle.bootAngle = bootAngle || 0;
      this.vehicle.mirrorL = mirrorL || 0;
      this.vehicle.mirrorR = mirrorR || 0;
      this.garage.leave(this.vehicle, { x, y: floorAt(x, z) + rise, z, heading });
      this.vehicle = null;
    }
    if (bus) {
      this.yaw = heading;
      this.pitch = 0;
      if (this.outsideView && !this.thirdPerson) this.setThirdPerson(true);
      this.outsideView = false;
    }
    this.onRide?.(false, false);
    return true;
  }

  // Open ground on the usual side, else the other side, behind or in front. A
  // bicycle folds away, so its rider needs no more room than the bicycle had.
  exitSpot(heading, { side, box, radius, door }) {
    const cos = Math.cos(heading), sin = Math.sin(heading), from = { ...this.pos };
    const span = { minY: this.ground, maxY: this.ground + STANDING_HEIGHT };
    const end = (box?.hv ?? radius) + this.radius + 0.1;
    let first = null;
    for (const [across, back] of [...(door ? [[side, door]] : []), [side, 0], [-side, 0], [0, end], [0, -end]]) {
      const spot = { ...from }, dx = cos * across + sin * back, dz = -sin * across + cos * back;
      moveAndDetect(spot, dx, dz, this.radius, this.world, 0.25, span);
      if (Math.hypot(spot.x - from.x - dx, spot.z - from.z - dz) < 0.05) return back && back === door ? { ...spot, byDoor: true } : spot;
      first ??= spot;
    }
    return box ? null : first;
  }

  jump() {
    if (!this.enabled) return false;
    if (this.ride) {
      this.onHorn?.();
      return false;
    }
    if (this.seated) return this.stand(true);
    if (this.flight) return false;
    this.stopGesture();
    if (this.rolling && hasOverhead(this.pos, this.radius, this.world, this.ground + ROLL_HEIGHT, this.ground + STANDING_HEIGHT)) {
      return false;
    }
    this.rolling = null;
    this.queuedRoll = false;
    this.striding = null;
    this.stumbleTimer = 0;
    const style = this.random() < 0.5 ? 'tucked' : 'hurdle';
    this.flight = { height: this.ground, takeoffY: this.ground, speed: TAKEOFF, style, jumped: true };
    return true;
  }

  roll() {
    if (!this.enabled || this.ride || this.refuseHandsFull()) return false;
    if (this.seated) this.stand();
    this.stopGesture();
    this.striding = null;
    if (this.flight) {
      this.flight.speed = Math.min(this.flight.speed, FAST_FALL_SPEED);
      this.queuedRoll = true;
      return true;
    }
    if (this.rolling) return false;
    this.rolling = { remaining: ROLL_DURATION, duration: ROLL_DURATION, progress: 0 };
    return true;
  }

  stride() {
    if (!this.enabled || this.ride || this.flight || this.rolling || this.striding) return false;
    if (this.seated) this.stand();
    this.stopGesture();
    this.stumbleTimer = 0;
    this.striding = { remaining: STRIDE_DURATION, duration: STRIDE_DURATION, progress: 0 };
    return true;
  }

  faceBusWindshield() {
    this.yaw = this.ride.heading;
    this.pitch = 0;
    this.yawGoal = null;
  }

  setThirdPerson(on) {
    this.thirdPerson = Boolean(on);
    this.yawGoal = null;
    if (!on && this.vehicle?.kind === 'bus') this.faceBusWindshield();
    if (this.avatar) this.avatar.group.visible = this.enabled && this.thirdPerson;
    this.onViewChange?.(this.thirdPerson);
    this.onDizzy?.(this.starTimer, this.thirdPerson);
    return this.thirdPerson;
  }

  toggleThirdPerson() {
    return this.setThirdPerson(!this.thirdPerson);
  }

  disable() {
    this.enabled = false;
    this.handbrake = false;
    this.dropBoarding();
    this.getOff(true);
    // Another view may have set its own distance already.
    if (this.nearPlane === this.camera.near) this.setNearPlane(0);
    this.nearPlane = 0;
    this.seeVehicle(null);
    this.stopGesture();
    this.flight = null;
    this.rolling = null;
    this.rollBlend = 0;
    this.queuedRoll = false;
    this.striding = null;
    this.strideBlend = 0;
    this.stumbleTimer = 0;
    this.stumbleStrength = 0;
    this.stumbleDir = 1;
    this.stumbleCooldown = 0;
    this.onKerb = false;
    this.turnstilePush = 0;
    this.camDist = THIRD_PERSON_DIST;
    this.camY = null;
    this.wobbleTimer = 0;
    this.starTimer = 0;
    this.hitPauseTimer = 0;
    this.stunCooldown = 0;
    this.inBush = false;
    this.bushCatchTimer = 0;
    this.bushBurstCooldown = 0;
    this.leafHaloTimer = 0;
    this.bushRustle = 0;
    this.bushBend = 0;
    this.bushBendSide = 1;
    this.bushBendPlant = null;
    this.inSpray = false;
    this.sprayExposure = 0;
    this.sprayFlinch = 0;
    this.sprayFlinchTimer = 0;
    this.sprayFlinchSide = 1;
    this.sprayAwayX = 0;
    this.sprayAwayZ = 0;
    this.wetness = 0;
    this.wetLegs = 0;
    this.wetTorso = 0;
    this.wetHead = 0;
    this.resetSeat();
    this.run = false;
    this.held.clear();
    this.dom?.classList.remove('mouse-look');
    Object.assign(this.joy, { id: null, x: 0, y: 0 });
    this.look.id = null;
    this.stick.classList.remove('on');
    if (this.avatar) this.avatar.group.visible = false;
    this.onDizzy?.(0, false);
    this.onFoliage?.({ type: 'rustle', x: this.pos.x, z: this.pos.z, intensity: 0 });
    this._emitSeatState(true);
    const doc = this.dom?.ownerDocument;
    if (doc && doc.pointerLockElement === this.dom) doc.exitPointerLock();
  }

  update(dt) {
    if (!this.enabled) return;
    const { brake, drift, left, right } = this.pedals;
    // One thumb cannot hold Go and Drift, so Drift keeps a moving car pulling.
    const go = this.pedals.go || (drift && this.ride.speed > 3.2);
    // A vehicle has its own buttons, so the stick is for walking only.
    const stick = this.ride ? { x: 0, y: 0 } : this.joy;
    let f = (this.held.has('f') ? 1 : 0) - (this.held.has('b') ? 1 : 0) - stick.y;
    if (go || brake) f = brake ? -1 : 1;
    let s = (this.held.has('r') ? 1 : 0) - (this.held.has('l') ? 1 : 0) + stick.x;
    if (left !== right) s = right ? 1 : -1;
    // A 360-degree parkour roll or long stride carries forward momentum even from a standstill.
    if ((this.rolling || this.striding) && Math.hypot(f, s) < 0.1) f = 0.85;
    if (this.autopilot) {
      f = this.autopilot.move ? 1 : 0;
      s = 0;
      this.yaw = this.autopilot.yaw;
      this.run = false;
    }
    // A vehicle keeps throttle and steering independent on both keyboard and touch.
    const mag = this.ride || go || brake ? 1 : Math.hypot(f, s);
    if (mag > 1) {
      f /= mag;
      s /= mag;
    }
    const sprint = this.run || (this.ride ? go : this.running);
    const pushLean = Boolean(this.run);
    if (this.boarding) f = s = 0;
    if (this.gesture) {
      this.gesture.t += dt;
      if (Math.hypot(f, s) > 0.1 || this.gesture.t >= MOVES[this.gesture.kind].duration) this.stopGesture();
    }
    if (this.ride?.stopping && this.ride.speed === 0) this.getOff();
    if (this.ride) {
      // Looking around stays free, and the view turns along with the vehicle.
      const surface = carSurfaceAt(this.pos.x, this.pos.z);
      this.yaw += stepRide(this.ride, { throttle: f, steer: s, sprint, pushLean, handbrake: Boolean(this.handbrake || drift), surface }, dt);
      if (!this.drag && this.look.id === null) {
        const off = Math.atan2(Math.sin(this.ride.heading - this.yaw), Math.cos(this.ride.heading - this.yaw));
        const followRate = (this.ride.driftIntensity || 0) > 0.1 ? 0.22 : 0.35;
        this.yaw += off * (1 - Math.exp(-followRate * Math.abs(this.ride.speed) * dt));
      }
      f = s = 0;
    }
    const baseSpeed = sprint || this.rolling ? 6.5 : 3.2;
    const strideBoost = this.striding ? 1.28 : 1;
    const stumbleFracNow = this.stumbleTimer > 0 ? this.stumbleTimer / STUMBLE_DURATION : 0;
    const backwardStumble = this.stumbleDir < 0;
    const stumbleDrag = stumbleFracNow > 0
      ? (stumbleFracNow > 0.65
        ? 1 - (backwardStumble ? 0.68 : 0.55) * this.stumbleStrength
        : 1 - (stumbleFracNow / 0.65) * (backwardStumble ? 0.34 : 0.25) * this.stumbleStrength)
      : 1;
    const speed = this.ride ? Math.abs(this.ride.speed) : baseSpeed * strideBoost * stumbleDrag;
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    const from = { x: this.pos.x, z: this.pos.z };
    const feetBefore = this.flight ? this.flight.height : this.ground;
    // Airborne knee-tuck or Long Stride lifts feet cleanly over low kerbs.
    const airLift = this.flight?.jumped && (feetBefore - this.flight.takeoffY) > 0.16 ? JUMP_TUCK_CLEARANCE : 0;
    const strideClear = this.striding ? Math.sin(this.striding.progress * Math.PI) * STRIDE_CLEARANCE : 0;
    const headHeight = STANDING_HEIGHT + (ROLL_HEIGHT - STANDING_HEIGHT) * (this.rolling ? 1 : this.rollBlend);
    const span = { minY: feetBefore + Math.max(airLift, strideClear), maxY: feetBefore + Math.max(headHeight, this.ride?.spec.box?.maxY ?? 0) };

    // Soft foliage resistance: pushing into a bush catches briefly, slows movement,
    // rustles branches and scatters leaves without hard-stopping or dizzying the walker.
    const bushHit = foliageAt(this.pos, this.radius, this.world, span);
    let bushDrag = 1;
    const along = this.ride ? Math.sign(this.ride.speed) : 0;
    // The middle of a car swings wide of its rear wheels in a turn, and slides sideways during a drift.
    const course = this.ride
      ? this.ride.heading + (this.ride.spec.cabin ? Math.atan(Math.tan(this.ride.steer) / 2) - (this.ride.driftAngle || 0) * 0.85 : -(this.ride.driftAngle || 0) * 0.72)
      : 0;
    const moveDirX = this.ride ? -Math.sin(course) * along : -sin * f + cos * s;
    const moveDirZ = this.ride ? -Math.cos(course) * along : -cos * f - sin * s;
    if (bushHit) {
      const bush = bushHit.bush;
      const isTallBush = Boolean(bush.tall) || (bush.maxY - (bush.y || 0)) >= 1.15;
      if (!this.inBush) {
        this.bushCatchTimer = 0.18;
        this.bushRustle = 1;
        this.bushBurstCooldown = 0.16;
        const burstY = Math.min(bush.maxY - 0.12, feetBefore + (this.flight ? 1.1 : 0.75));
        this.onFoliage?.({
          type: 'burst',
          x: this.pos.x,
          y: Math.max((bush.y || 0) + 0.25, burstY),
          z: this.pos.z,
          kind: bush.kind || 'leaf',
          count: this.flight && isTallBush ? 12 : 8,
          dirX: moveDirX,
          dirZ: moveDirZ,
        });
      }
      if (this.flight && isTallBush) {
        this.leafHaloTimer = LEAF_HALO_DURATION;
      }
      bushDrag = this.bushCatchTimer > 0 ? 0.34 : Math.max(0.38, 0.54 - bushHit.depth * 0.16);
      this.inBush = true;
    } else {
      this.inBush = false;
    }

    // Moving while seated stands the walker up so walking resumes immediately.
    const moving = Math.hypot(f, s) > 0.25;
    if (!moving) this.ignoreHeldMove = false;
    if (this.seated && moving && !this.ignoreHeldMove) this.stand();

    // Brief micro-pause right after colliding with an obstacle before continuing forward.
    const paused = this.hitPauseTimer > 0 || Boolean(this.seated);
    let dx = paused ? 0 : moveDirX * speed * bushDrag * dt;
    let dz = paused ? 0 : moveDirZ * speed * bushDrag * dt;
    const corePlant = bushHit?.bush.bend && !this.ride && !this.seated ? bushHit : null;
    const bendPlant = corePlant && !this.flight ? corePlant : null;
    let targetBushBend = 0;
    if (bendPlant) {
      const bush = bendPlant.bush;
      const mLen = Math.hypot(moveDirX, moveDirZ);
      const px = mLen > 1e-4 ? -moveDirZ / mLen : cos;
      const pz = mLen > 1e-4 ? moveDirX / mLen : -sin;
      if (this.bushBendPlant !== bush) {
        this.bushBendPlant = bush;
        this.bushBendSide = (bendPlant.nx * px + bendPlant.nz * pz) >= 0 ? 1 : -1;
      }
      // Steer smoothly sideways around the clipped plant while pushing through its outer leaves.
      if (dx || dz) {
        const moveLen = Math.hypot(dx, dz);
        const inward = -(dx * bendPlant.nx + dz * bendPlant.nz);
        if (inward > 0 || bendPlant.depth > 0.12) {
          const steer = Math.min(1.15, 0.45 + bendPlant.depth * 1.1);
          const sx = dx + px * this.bushBendSide * moveLen * steer;
          const sz = dz + pz * this.bushBendSide * moveLen * steer;
          const sLen = Math.hypot(sx, sz);
          if (sLen > 1e-5) {
            dx = (sx / sLen) * moveLen;
            dz = (sz / sLen) * moveLen;
          }
        }
      }
      const plantOnRight = (bush.x - this.pos.x) * cos - (bush.z - this.pos.z) * sin;
      const leanSign = Math.abs(plantOnRight) > 0.05 ? (plantOnRight > 0 ? -1 : 1) : this.bushBendSide;
      targetBushBend = Math.min(1, 0.35 + bendPlant.depth * 1.15) * leanSign;
    } else {
      this.bushBendPlant = null;
    }
    this.bushBend = dt > 0
      ? this.bushBend + (targetBushBend - this.bushBend) * (1 - Math.exp(-(targetBushBend ? 9 : 6.5) * dt))
      : targetBushBend;

    // Lawn sprinkler splash: brief contact triggers an instinct step/lean away and light
    // localized dampness (dries in ~2-3 s); staying in or chasing the spray settles the
    // flinch and builds deeper wetness that takes proportionally longer to dry.
    const sprayHit = !this.ride?.spec.cabin ? sprinklerAt(this.pos, this.radius, this.world, span) : null;
    if (sprayHit) {
      if (!this.inSpray && this.sprayExposure < 0.35) {
        this.sprayFlinchTimer = 0.48;
        const dotRight = sprayHit.awayX * cos - sprayHit.awayZ * sin;
        this.sprayFlinchSide = Math.abs(dotRight) > 0.1 ? Math.sign(dotRight) : 1;
        this.sprayAwayX = sprayHit.awayX;
        this.sprayAwayZ = sprayHit.awayZ;
      }
      this.inSpray = true;
      if (dt > 0) {
        this.sprayExposure = Math.min(8, this.sprayExposure + dt);
        const dose = (0.35 + 0.65 * sprayHit.intensity) * dt;
        const band = sprayHit.hitBand;
        if (band < 0.42) {
          this.wetLegs = Math.min(1, this.wetLegs + dose * 0.48);
          this.wetTorso = Math.min(1, this.wetTorso + dose * 0.1);
        } else if (band < 0.78) {
          this.wetTorso = Math.min(1, this.wetTorso + dose * 0.48);
          this.wetLegs = Math.min(1, this.wetLegs + dose * 0.18);
          this.wetHead = Math.min(1, this.wetHead + dose * 0.16);
        } else {
          this.wetHead = Math.min(1, this.wetHead + dose * 0.48);
          this.wetTorso = Math.min(1, this.wetTorso + dose * 0.32);
          this.wetLegs = Math.min(1, this.wetLegs + dose * 0.14);
        }
        // Water drips downward once upper clothes or hair get soaked.
        if (this.wetHead > 0.35) this.wetTorso = Math.min(1, this.wetTorso + (this.wetHead - 0.35) * 0.22 * dt);
        if (this.wetTorso > 0.35) this.wetLegs = Math.min(1, this.wetLegs + (this.wetTorso - 0.35) * 0.22 * dt);
        this.wetness = Math.max(this.wetLegs, this.wetTorso, this.wetHead);
      }
    } else {
      this.inSpray = false;
      if (dt > 0) {
        this.sprayExposure = Math.max(0, this.sprayExposure - dt * 0.65);
        const dry = (w) => (w > 0 ? Math.max(0, w - (0.042 + (1 - w) * 0.085) * dt) : 0);
        this.wetLegs = dry(this.wetLegs);
        this.wetTorso = dry(this.wetTorso);
        this.wetHead = dry(this.wetHead);
        this.wetness = Math.max(this.wetLegs, this.wetTorso, this.wetHead);
      }
    }
    if (this.sprayFlinchTimer > 0 && this.sprayExposure < 0.75 && !this.ride && !this.seated && !this.flight && dt > 0) {
      const flinchPush = Math.sin(Math.min(1, this.sprayFlinchTimer / 0.48) * Math.PI) * 1.25 * dt;
      dx += this.sprayAwayX * flinchPush;
      dz += this.sprayAwayZ * flinchPush;
    }
    if (dt > 0 && this.sprayFlinchTimer > 0) {
      this.sprayFlinchTimer = this.sprayExposure >= 0.75 ? 0 : Math.max(0, this.sprayFlinchTimer - dt);
    }
    const targetFlinch = this.sprayFlinchTimer > 0 ? this.sprayFlinchSide * Math.min(1, this.sprayFlinchTimer / 0.25) : 0;
    this.sprayFlinch = dt > 0
      ? this.sprayFlinch + (targetFlinch - this.sprayFlinch) * (1 - Math.exp(-(targetFlinch ? 14 : 7) * dt))
      : targetFlinch;
    let pushedRotor = false;
    if (this.seated) {
      this.sitTime += dt > 0 ? dt : 0;
      this.lastMoveSpeed = 0;
    } else if (dx || dz) {
      if (bushHit) {
        this.bushRustle = Math.max(this.bushRustle, 0.72 + bushHit.depth * 0.28);
        if (this.bushBurstCooldown <= 0) {
          this.bushBurstCooldown = 0.16;
          const bush = bushHit.bush;
          const burstY = Math.min(bush.maxY - 0.1, feetBefore + (this.flight ? 1.05 : 0.72));
          this.onFoliage?.({
            type: 'burst',
            x: this.pos.x,
            y: Math.max((bush.y || 0) + 0.25, burstY),
            z: this.pos.z,
            kind: bush.kind || 'leaf',
            count: 4,
            dirX: moveDirX,
            dirZ: moveDirZ,
          });
        }
      }
      const prevX = this.pos.x;
      const prevZ = this.pos.z;
      const { reach, radius } = this.ride?.spec ?? this;
      const { hit, headHit, rotorTurned, hitKind, hitEnd } = reach
        ? moveLongAndDetect(this.pos, dx, dz, { ux: -Math.sin(this.ride.heading), uz: -Math.cos(this.ride.heading), reach, radius }, this.world, 0.25, span)
        : moveAndDetect(this.pos, dx, dz, radius, this.world, 0.25, span);
      pushedRotor = rotorTurned;
      if (!this.ride && !this.seated) {
        // Keep the solid inner core active on the ground and during jumps while vertically overlapping.
        const hitAfter = foliageAt(this.pos, this.radius, this.world, span);
        const solidPlant = hitAfter?.bush.bend ? hitAfter.bush : corePlant?.bush;
        if (solidPlant) {
          const coreReach = (solidPlant.coreR || 0) + this.radius;
          const rx = this.pos.x - solidPlant.x;
          const rz = this.pos.z - solidPlant.z;
          const dist = Math.hypot(rx, rz);
          if (dist < coreReach) {
            const nx = dist > 1e-5 ? rx / dist : cos * this.bushBendSide;
            const nz = dist > 1e-5 ? rz / dist : -sin * this.bushBendSide;
            this.pos.x = solidPlant.x + nx * coreReach;
            this.pos.z = solidPlant.z + nz * coreReach;
          }
        }
      }
      // Ground that is still loading stops a walker without a knock.
      if (this.world.closed?.(this.pos, from)) {
        this.pos.x = prevX;
        this.pos.z = prevZ;
        if (this.ride) this.ride.speed = 0;
      }
      const speedBeforeHit = this.ride ? Math.abs(this.ride.speed) : 0;
      const stoppedByStep = this.ride ? this.holdBicycle(prevX, prevZ) : false;
      const intended = Math.hypot(dx, dz);
      const actual = Math.hypot(this.pos.x - prevX, this.pos.z - prevZ);
      const blocked = hit || stoppedByStep;
      if (blocked && intended > 1e-4 && actual < intended * 0.75 && this.stunCooldown <= 0 && !this.ride?.spec.cabin) {
        this.wobbleTimer = STUN_DURATION;
        if (headHit) this.starTimer = STUN_DURATION;
        this.hitPauseTimer = HIT_PAUSE_DURATION;
        this.stunCooldown = STUN_DURATION + 0.35;
      }
      if (this.ride && (this.ride.spec.cabin ? hit : blocked) && intended > 0) {
        const lost = Math.max(0, 1 - actual / intended);
        const impactSpeed = speedBeforeHit * lost;
        if (this.ride.spec.cabin) {
          if (!(impactSpeed >= 1.35 && triggerCarCrash(this.ride, impactSpeed, hitKind, hitEnd))) {
            this.ride.speed *= Math.min(1, actual / intended);
          }
        } else {
          const tipSide = Math.sign(this.ride.lean || this.ride.steer) || this.ride.bumpSide || 1;
          const wallScale = (!hitKind || hitKind === 'large') ? 1.2 : 1;
          const effectiveImpact = impactSpeed * wallScale;
          if (effectiveImpact >= 5.0 && triggerBikeFall(this.ride, tipSide, speedBeforeHit)) {
            this.wobbleTimer = STUN_DURATION * 0.7;
            // Small bounce-back away from the wall so the fallen bike settles clearly outside it.
            if (intended > 1e-4) {
              this.pos.x -= (dx / intended) * 0.32;
              this.pos.z -= (dz / intended) * 0.32;
            }
          } else if (effectiveImpact >= 1.25 && triggerBikeBrace(this.ride, tipSide, Math.min(1, effectiveImpact / 4.5))) {
            // Light bump: rider braces the tipping bike upright with their leg and keeps going.
          } else {
            this.ride.speed *= Math.min(1, actual / intended);
          }
        }
      }
      // Side wing mirrors project past the doors; brushing an obstacle bends and eventually breaks that mirror.
      if (this.ride?.spec.cabin && Math.abs(this.ride.speed) >= 1.1) {
        const h = this.ride.heading, fwdX = -Math.sin(h), fwdZ = -Math.cos(h), leftX = -Math.cos(h), leftZ = Math.sin(h);
        const mirrorSpan = { minY: this.ground + 0.85, maxY: this.ground + 1.25 };
        for (const [side, s] of [['L', 1], ['R', -1]]) {
          if ((side === 'L' ? this.ride.mirrorL : this.ride.mirrorR) >= 1) continue;
          const probe = { x: this.pos.x + fwdX * 0.66 + leftX * s * 0.96, z: this.pos.z + fwdZ * 0.66 + leftZ * s * 0.96 };
          if (resolveHit(probe, 0.16, this.world, mirrorSpan).hit) {
            triggerMirrorHit(this.ride, side, Math.abs(this.ride.speed));
          }
        }
      }
      const strides = Math.floor(this.bob / Math.PI);
      if (!this.ride) this.bob += intended * 2.2;
      if (!this.flight && !this.rolling && Math.floor(this.bob / Math.PI) > strides) this.onStep?.(speed > 4);
      this.runPhase += intended * (speed > 4 ? 2.6 : 3.2);
      this.lastMoveSpeed = Math.min(1, Math.hypot(f, s) * bushDrag * (speed > 4 ? 1 : 0.6));
      // Crossing a striped road/pavement kerb without jumping or striding triggers a brief micro-stumble.
      // Kerbs passed in the air, mid-stride or on the bicycle still count as touched, so landing on one is not a new trip.
      const onFoot = !this.ride && !this.flight && !this.striding && !this.rolling && !this.seated;
      const kerbRadius = this.ride?.spec.kerb ?? 0.22;
      const kerbHit = kerbAt(this.pos, kerbRadius, this.world, onFoot ? span : null);
      if (onFoot && kerbHit && !this.onKerb && this.stumbleCooldown <= 0) {
        const backward = f < -0.1;
        this.stumbleTimer = STUMBLE_DURATION;
        this.stumbleDir = backward ? -1 : 1;
        this.stumbleStrength = baseSpeed > 4 ? 1 : (backward ? 0.78 : 0.72);
        this.stumbleSide = -this.stumbleSide;
        this.stumbleCooldown = STUMBLE_COOLDOWN;
      } else if (this.ride && kerbHit && !this.onKerb) {
        // Raised pavement kerbs (maxY > 0.25) are handled in holdBicycle when climbing up;
        // rolling down off them triggers a light drop-off bump.
        if (kerbHit.maxY > 0.25) {
          if (this.ground > 0.1) triggerBikeBump(this.ride, 'drop');
        } else {
          triggerBikeBump(this.ride, 'low');
        }
      }
      this.onKerb = Boolean(kerbHit);
    } else {
      this.lastMoveSpeed = 0;
      if (!this.flight && !this.striding) this.onKerb = Boolean(kerbAt(this.pos, this.ride?.spec.kerb ?? 0.22, this.world, this.ride ? null : span));
    }
    if (dt > 0) {
      if (this.wobbleTimer > 0) this.wobbleTimer = Math.max(0, this.wobbleTimer - dt);
      if (this.starTimer > 0) this.starTimer = Math.max(0, this.starTimer - dt);
      if (this.hitPauseTimer > 0) this.hitPauseTimer = Math.max(0, this.hitPauseTimer - dt);
      if (this.stunCooldown > 0) this.stunCooldown = Math.max(0, this.stunCooldown - dt);
      if (this.stumbleTimer > 0) this.stumbleTimer = Math.max(0, this.stumbleTimer - dt);
      if (this.stumbleCooldown > 0) this.stumbleCooldown = Math.max(0, this.stumbleCooldown - dt);
      if (this.bushCatchTimer > 0) this.bushCatchTimer = Math.max(0, this.bushCatchTimer - dt);
      if (this.bushBurstCooldown > 0) this.bushBurstCooldown = Math.max(0, this.bushBurstCooldown - dt);
      if (this.leafHaloTimer > 0) this.leafHaloTimer = Math.max(0, this.leafHaloTimer - dt);
      if (this.bushRustle > 0) this.bushRustle = Math.max(0, this.bushRustle - dt * 2.2);
      if (this.striding) {
        this.striding.remaining = Math.max(0, this.striding.remaining - dt);
        this.striding.progress = Math.min(1, 1 - this.striding.remaining / this.striding.duration);
        if (this.striding.remaining <= 0) this.striding = null;
      }
    }
    this.onFoliage?.({ type: 'rustle', x: this.pos.x, z: this.pos.z, intensity: this.bushRustle });
    const bobY = Math.sin(this.bob) * 0.035 * Math.min(1, Math.hypot(f, s));
    const { x, z } = this.pos;
    const { u, v } = worldToBlock(x, z);
    this.room = interiorAt(u, v);
    if (this.ride && this.world.indoors) this.getOff();
    const prevGround = this.ground;
    const baseRise = floorAt(x, z, this.upperGallery);
    const surfaceCap = this.flight
      ? Math.max(this.flight.height, feetBefore) + (this.flight.jumped ? JUMP_LAND_REACH : 0.08)
      : prevGround + 0.08;
    const rise = this.seated
      ? this.seated.y
      : Math.max(baseRise, surfaceHeightAt(this.pos, 0.12, this.world, surfaceCap));
    // The lake road deck looks level while its height above the ground changes, so that
    // change is no step: a jump moves with it and nothing falls.
    const deck = onLakeRoad(from.x, from.z) && onLakeRoad(x, z);
    if (deck && this.flight) {
      this.flight.height += rise - prevGround;
      this.flight.takeoffY += rise - prevGround;
    }
    // Stepping off an elevated bench or tabletop lets gravity drop the walker smoothly.
    if (!deck && !this.seated && !this.flight && dt > 0 && prevGround - rise > 0.08) {
      this.flight = { height: prevGround, takeoffY: prevGround, speed: 0, style: 'tucked', jumped: false };
    }
    // Use world height so floor changes do not lift the player in midair.
    this.ground = rise;
    if (this.flight && dt > 0) {
      const fl = this.flight;
      let nextHeight = fl.height + (fl.speed - 0.5 * GRAVITY * dt) * dt;
      let nextSpeed = fl.speed - GRAVITY * dt;
      // Stop upward motion if the walker's head meets an overhead collider.
      if (fl.speed > 0 && nextHeight > fl.height) {
        const ceiling = ceilingHeightAt(this.pos, this.radius, this.world, fl.height + STANDING_HEIGHT, nextHeight + STANDING_HEIGHT);
        if (ceiling < nextHeight + STANDING_HEIGHT) {
          nextHeight = Math.max(fl.height, ceiling - STANDING_HEIGHT);
          nextSpeed = Math.min(0, nextSpeed);
          if (this.stunCooldown <= 0) {
            this.wobbleTimer = STUN_DURATION;
            this.starTimer = STUN_DURATION;
            this.stunCooldown = STUN_DURATION + 0.35;
          }
        }
      }
      fl.height = nextHeight;
      fl.speed = nextSpeed;
      if (fl.height <= rise) {
        this.flight = null;
        // Landing beside something taller, such as in a planter's leg gap, moves the walker clear of it.
        const spot = { ...this.pos };
        if (resolveHit(spot, this.radius, this.world, { minY: rise, maxY: rise + STANDING_HEIGHT })) this.glideTo(spot.x, rise, spot.z);
        if (this.queuedRoll) {
          this.queuedRoll = false;
          this.rolling = { remaining: ROLL_DURATION, duration: ROLL_DURATION, progress: 0 };
        }
      }
    }
    if (this.rolling && dt > 0) {
      this.rolling.remaining = Math.max(0, this.rolling.remaining - dt);
      this.rolling.progress = Math.min(1, 1 - this.rolling.remaining / this.rolling.duration);
      if (this.rolling.remaining <= 0) {
        const blocked = hasOverhead(this.pos, this.radius, this.world, rise + ROLL_HEIGHT, rise + STANDING_HEIGHT);
        if (!blocked) this.rolling = null;
      }
    }
    const targetRoll = this.rolling ? 1 : 0;
    this.rollBlend = dt > 0 ? this.rollBlend + (targetRoll - this.rollBlend) * (1 - Math.exp(-16 * dt)) : targetRoll;
    const targetStride = this.striding ? 1 : 0;
    this.strideBlend = dt > 0 ? this.strideBlend + (targetStride - this.strideBlend) * (1 - Math.exp(-16 * dt)) : targetStride;
    const targetSit = this.seated ? 1 : 0;
    const sitStep = dt > 0 ? 1 - Math.exp(-12 * dt) : 1;
    this.sitBlend += (targetSit - this.sitBlend) * sitStep;
    if (this.seated) this.sitDrop += (this.seated.drop - this.sitDrop) * sitStep;
    this.legLift = THREE.MathUtils.clamp(this.legLift + (this.swivel ? dt : -dt) / LEG_LIFT_TIME, 0, 1);
    let swung = 0;
    if (this.swivel && dt > 0) {
      if (this.legLift === 1) this.swivel.progress = Math.min(1, this.swivel.progress + dt / SWIVEL_TIME);
      swung = THREE.MathUtils.smoothstep(this.swivel.progress, 0, 1);
    }
    for (const axis of ['x', 'y', 'z']) this.trail[axis] = this.swivel ? this.swivel.trail[axis] * (1 - swung) : this.trail[axis] * (1 - sitStep);
    // Smoothly ease 1st-person view toward seat facing without snapping (cancelled on manual look).
    if (this.ride && this.yawGoal !== null) this.yawGoal = this.ride.heading;
    if (this.yawGoal !== null && (this.ride || !this.thirdPerson)) {
      const diff = Math.atan2(Math.sin(this.yawGoal - this.yaw), Math.cos(this.yawGoal - this.yaw));
      if (Math.abs(diff) < 0.005 || dt <= 0) {
        this.yaw = this.yawGoal;
        this.yawGoal = null;
      } else {
        this.yaw += diff * (1 - Math.exp(-9 * dt));
      }
    }
    const targetAvatarYaw = this.seated ? this.seated.yaw : this.autopilot?.face ?? this.yaw;
    const yawDiff = Math.atan2(Math.sin(targetAvatarYaw - this.avatarYaw), Math.cos(targetAvatarYaw - this.avatarYaw));
    if (dt <= 0) this.swivel = null;
    if (this.swivel) {
      this.avatarYaw = this.swivel.yaw + this.swivel.arc * swung;
      if (swung === 1) this.swivel = null;
    } else {
      this.avatarYaw = dt > 0 ? this.avatarYaw + yawDiff * (1 - Math.exp(-12 * dt)) : targetAvatarYaw;
    }
    this.nearSeat = !this.seated && !this.ride && !this.flight && !this.rolling
      ? seatAt(this.pos, SEAT_REACH, this.world, rise)
      : null;
    this._emitSeatState();
    this.seeVehicle(this.garage && !this.ride && !this.seated && !this.room && !this.world.indoors ? this.garage.near(this.pos) : null);

    const { trail } = this;
    const seenX = this.pos.x + trail.x;
    const seenZ = this.pos.z + trail.z;
    const strideLift = this.striding ? Math.sin(this.striding.progress * Math.PI) * 0.16 : 0;
    const currentFeet = (this.flight?.height ?? rise) + trail.y + strideLift + (this.ride?.climbOffset ?? 0);
    const stumbleFrac = this.stumbleTimer > 0 ? this.stumbleTimer / STUMBLE_DURATION : 0;
    const stumbleDip = stumbleFrac > 0 ? Math.sin(stumbleFrac * Math.PI) * this.stumbleStrength : 0;
    const bikeLift = this.ride ? bikeBumpLift(this.ride) + bikeFallDrop(this.ride) : 0;
    const bikePitch = this.ride ? bikeBumpPitch(this.ride) : 0;
    const bikeRoll = this.ride ? (this.ride.fallen ? bikeFallRoll(this.ride) : bikeBumpRoll(this.ride) + bikeBraceLean(this.ride)) : 0;
    const brakePitch = this.ride?.spec.cabin ? carBrakeJerkPitch(this.ride) : 0;
    const crashPitch = this.ride ? carCrashPitch(this.ride) : 0;
    const crashRoll = this.ride ? carCrashRoll(this.ride) : 0;
    const crashShake = this.ride ? carCrashShake(this.ride) : 0;
    const targetPush = pushedRotor && !this.ride && !this.flight && !this.rolling ? 1 : 0;
    this.turnstilePush = dt > 0
      ? this.turnstilePush + (targetPush - this.turnstilePush) * (1 - Math.exp(-(targetPush ? 14 : 8) * dt))
      : targetPush;
    const inTurnstile = Boolean(this.world.rotors?.some((r) => r.near?.(this.pos)));
    const spec = this.ride?.spec;
    if (this.thirdPerson) {
      const { distance, height } = spec?.follow ?? ON_FOOT;
      const camSpan = { minY: currentFeet + 0.5, maxY: currentFeet + height + 0.3 };
      const targetDist = cameraClearDistance(this.pos, sin, cos, distance, 0.3, this.world, camSpan);
      // Pull in immediately before walls/bars so the camera never clips; inside a turnstile,
      // ease out very gently so moving wings do not make the camera snap in and out.
      const outRate = inTurnstile ? 1.5 : 8;
      this.camDist = dt > 0 && targetDist > this.camDist
        ? this.camDist + (targetDist - this.camDist) * (1 - Math.exp(-outRate * dt))
        : targetDist;
      const targetCamY = Math.max(rise + 0.55, currentFeet + height - this.rollBlend * 0.42 - this.sitBlend * 0.48 - stumbleDip * (this.stumbleDir < 0 ? 0.1 : 0.08) + bikeLift * 0.4 - Math.sin(this.pitch) * this.camDist * 0.45);
      this.camY = this.camY === null || dt <= 0
        ? targetCamY
        : this.camY + (targetCamY - this.camY) * (1 - Math.exp(-12 * dt));
      this.camera.position.set(seenX + sin * this.camDist + crashShake * cos, this.camY + crashShake * 0.6, seenZ + cos * this.camDist - crashShake * sin);
      // The picture stands the camera on the ground below it, which may lie under the deck.
      if (deck) this.camera.position.y += groundRise(x, z) - groundRise(this.camera.position.x, this.camera.position.z);
      this.camera.rotation.set(THREE.MathUtils.clamp(this.pitch - 0.14 + this.rollBlend * 0.04 + brakePitch * 0.25 + crashPitch * 0.5, -1.2, 1.15), this.yaw, crashRoll * 0.45, 'YXZ');
    } else {
      this.camY = null;
      const baseEye = spec ? spec.eye.y : this.eye + (SEATED_EYE - this.eye) * this.sitBlend;
      const eyeH = baseEye + (ROLL_EYE - baseEye) * this.rollBlend;
      const wobbleFrac = this.wobbleTimer / STUN_DURATION;
      const headRoll = (wobbleFrac > 0 ? Math.sin(wobbleFrac * Math.PI * 5) * 0.045 * wobbleFrac : 0)
        + (stumbleFrac > 0 ? Math.sin(stumbleFrac * Math.PI * 2) * (this.stumbleDir < 0 ? 0.038 : 0.032) * this.stumbleStrength * this.stumbleSide : 0)
        - this.bushBend * 0.075
        - this.sprayFlinch * 0.065
        + (this.ride?.lean ?? 0) * 0.35 + bikeRoll * 0.4 + crashRoll * 0.85;
      // The seat is off the centre of a car and behind the bars of a bike.
      const { x: right, z: back } = spec?.eye ?? { x: 0, z: 0 }, turned = this.ride?.heading ?? 0;
      const eyeX = Math.cos(turned) * right + Math.sin(turned) * back, eyeZ = Math.cos(turned) * back - Math.sin(turned) * right;
      const nod = spec ? (spec.look ?? 0) + (deck ? 0 : this.ride.tilt * Math.cos(this.yaw - turned)) : 0;
      const sway = this.flight ? 0 : bobY * (1 - this.rollBlend) * (1 - this.sitBlend);
      // Forward toe-catch pitches the view down; backward heel-catch tilts it up.
      const stumblePitch = -stumbleDip * this.stumbleDir * (this.stumbleDir < 0 ? 0.075 : 0.065);
      this.camera.position.set(seenX + eyeX + crashShake * 0.5 * cos, eyeH + currentFeet + sway - stumbleDip * (this.stumbleDir < 0 ? 0.11 : 0.09) - Math.abs(this.bushBend) * 0.04 + bikeLift * 0.85 + crashShake * 0.4, seenZ + eyeZ - crashShake * 0.5 * sin);
      this.camera.rotation.set(THREE.MathUtils.clamp(this.pitch + nod + stumblePitch + Math.abs(this.sprayFlinch) * 0.04 + bikePitch * 0.5 + brakePitch * 0.45 + crashPitch * 0.85, -1.2, 1.25), this.yaw, headRoll, 'YXZ');
    }

    if (this.thirdPerson && this.vehicle?.kind === 'bus' && !this.boarding) this.seePastLeaves(spec);
    else if (this.nearPlane) this.setNearPlane(0);
    if (this.ride) {
      this.ride.rise += (pavingRise(x, z) - this.ride.rise) * (1 - Math.exp(-14 * dt));
      if (spec.cabin || deck || this.ride.tilt) {
        // A long body follows the slope between its axles. On the lake road every vehicle
        // does, which keeps it level in the picture where the ground drops away.
        const half = spec.wheelbase / 2, dx = -Math.sin(this.ride.heading) * half, dz = -Math.cos(this.ride.heading) * half;
        const slope = spec.cabin || deck ? Math.atan((floorAt(x + dx, z + dz) - floorAt(x - dx, z - dz)) / spec.wheelbase) : 0;
        const most = deck ? 0.4 : 0.16;
        this.ride.tilt += (THREE.MathUtils.clamp(slope, -most, most) - this.ride.tilt) * (1 - Math.exp(-9 * dt));
      }
      if (!this.boarding) this.mount.inside?.(!this.thirdPerson);
      this.mount.update(x, currentFeet - trail.y + this.ride.rise, z, this.ride, dt);
      // The driver sits four metres ahead of the pivot. Follow the full cab
      // transform on slopes and skip the walker's glide through the windscreen.
      if (!this.thirdPerson && this.vehicle?.kind === 'bus') {
        this.camera.position.copy(spec.eye).applyQuaternion(this.mount.group.quaternion).add(this.mount.group.position);
      }
    }
    const scene = this.boarding?.step(dt, !this.thirdPerson);
    if (scene) {
      this.mount.door?.(this.boarding.door);
      this.mount.inside?.(this.boarding.cab, this.boarding.driver);
      this.avatarYaw = scene.yaw;
    }
    // A bench or a step is drawn at its walk height, and a seat holds the hips instead of the soles.
    const footLift = Math.max(0, surfaceRise(x, z) - rise) + (this.ride || this.seated ? 0 : SOLE_DROP);
    this.footLift = dt > 0 ? this.footLift + (footLift - this.footLift) * (1 - Math.exp(-14 * dt)) : footLift;
    if (this.avatar) {
      const drives = spec?.cabin ? spec.eye.x : 0, facing = this.ride?.heading ?? 0;
      this.avatar.group.visible = scene ? !this.boarding.driver : this.thirdPerson;
      // A hidden rider still casts a shadow.
      if (!drives || this.thirdPerson || scene) {
        this.avatar.update({
          x: seenX + Math.cos(facing) * drives,
          y: currentFeet + (this.ride?.rise ?? this.footLift),
          z: seenZ - Math.sin(facing) * drives,
          yaw: this.ride ? this.ride.heading : this.avatarYaw,
          ride: this.ride,
          gesture: this.gesture,
          carry: this.carry,
          speed: this.lastMoveSpeed,
          runPhase: this.runPhase,
          flight: this.flight,
          ground: rise,
          rolling: this.rolling,
          rollBlend: this.rollBlend,
          strideProgress: this.striding ? this.striding.progress : 0,
          strideBlend: this.strideBlend,
          stumbleFrac,
          stumbleStrength: this.stumbleStrength,
          stumbleSide: this.stumbleSide,
          stumbleDir: this.stumbleDir,
          bushBend: this.bushBend,
          sprayFlinch: this.sprayFlinch,
          wetness: this.wetness,
          wetLegs: this.wetLegs,
          wetTorso: this.wetTorso,
          wetHead: this.wetHead,
          inSpray: this.inSpray,
          turnstilePush: this.turnstilePush,
          sitBlend: this.sitBlend,
          sitPose: this.sitPose,
          sitDrop: this.sitDrop,
          legLift: THREE.MathUtils.smoothstep(this.legLift, 0, 1),
          sitTime: this.sitTime,
          wobbleTimer: this.wobbleTimer,
          starTimer: this.starTimer,
          stunDuration: STUN_DURATION,
          leafHaloTimer: this.leafHaloTimer,
          leafHaloDuration: LEAF_HALO_DURATION,
          ...scene,
        }, dt);
      }
    }
    this.onDizzy?.(this.starTimer, this.thirdPerson);
    if (this.boarding?.done) this.endBoarding();
  }

  // Steps and doorways stop the bicycle where it was; raised roadside pavement kerbs
  // can be climbed with enough momentum (with heavier effort/slowdown), else they bump back.
  holdBicycle(prevX, prevZ) {
    const { x, z } = this.pos, { u, v } = worldToBlock(x, z);
    if (interiorAt(u, v)) {
      this.pos.x = prevX;
      this.pos.z = prevZ;
      this.ride.speed = 0;
      return true;
    }
    const { box, cabin } = this.ride.spec;
    // Along the lake road a change of height is no step, as for a walker.
    const stepTo = (px, pz) => (onLakeRoad(prevX, prevZ) && onLakeRoad(px, pz) ? 0 : floorAt(px, pz) - this.ground);
    if (box) {
      // Vehicles stop with their front at a doorway or a step, not halfway through
      // it. Two-wheelers can climb the raised pavement, and nothing higher.
      const nose = (box.hv - 0.15) * Math.sign(this.ride.speed), nx = x - Math.sin(this.ride.heading) * nose, nz = z - Math.cos(this.ride.heading) * nose;
      const ahead = worldToBlock(nx, nz);
      if (interiorAt(ahead.u, ahead.v) || stepTo(nx, nz) > WALK_LIFT + (cabin ? -0.05 : 0.02)) {
        this.pos.x = prevX;
        this.pos.z = prevZ;
        this.ride.speed = 0;
        return true;
      }
    }
    const step = stepTo(x, z);
    if (step <= BIKE_CLIMB) return false;
    if (!cabin && onRoadsideWalk(u, v) && step <= WALK_LIFT + 0.02) {
      if (Math.abs(this.ride.speed) >= BIKE_HIGH_KERB_SPEED) {
        this.ride.climbOffset -= step;
        triggerBikeBump(this.ride, 'high');
        this.onKerb = true;
        return false;
      }
      triggerBikeBump(this.ride, 'reject');
    }
    this.pos.x = prevX;
    this.pos.z = prevZ;
    this.ride.speed = 0;
    return true;
  }
}
