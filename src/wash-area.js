import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FOOD_FOOTPRINTS, diningPoint } from './food-sites.js';
import { waterDrops } from './campus-features.js';
import { steelFinish } from './dining-materials.js';
import { figureShapes } from './figure.js';
import { pipe } from './loft.js';
import { rng } from './rng.js';

// Steel wash trough on a tiled wall, after a contributor photo (date and exact place unknown).
// The wall stands in canteen metres on the open end of the floor and faces the diners.
// `out` is measured from the wall face, `along` from its middle to the visitor's right.
// Sizes are estimates from the photo.
export const WASH = {
  x: 18, z: .4,
  wall: { length: 3.7, height: 2.75, thick: .2, tiled: 2.1 },
  trough: { length: 2.7, depth: .42, rim: .86, lip: .045, base: .5, flat: .28, back: 1.12 },
  spout: { out: .2, y: .99 },
  taps: [-1.04, -.52, 0, .52, 1.04],
};
// Metres in front of the trough at which the button appears.
export const WASH_REACH = 1.2;
export const WASH_SECONDS = 6;
// Hips stop short of the rim while the hands lean over it, so the solid part is narrower.
const SOLID = .33;
const STAND = SOLID + .36;
const DECK = .08;
const SIDE_VIEW = 1.05;

const canteen = FOOD_FOOTPRINTS.find((f) => f.id === 'secFood');
// Turns local Z, out from the wall, towards the diners.
const TURN = Math.atan2(-canteen.ux, -canteen.uz);
const smooth = (a, b, t) => THREE.MathUtils.smoothstep(t, a, b);
export const washPoint = (along, out) => diningPoint(WASH.x - out, WASH.z + along);

// The tap nearest to a walker in front of the trough, or null.
export function tapNear({ x, z }) {
  const dx = x - canteen.x, dz = z - canteen.z;
  const out = WASH.x - (dx * canteen.ux + dz * canteen.uz), along = -dx * canteen.uz + dz * canteen.ux - WASH.z;
  if (out < SOLID || out > WASH.trough.depth + WASH_REACH || Math.abs(along) > WASH.trough.length / 2 + .2) return null;
  const tap = WASH.taps.reduce((best, at) => Math.abs(at - along) < Math.abs(best - along) ? at : best);
  const stand = washPoint(tap, STAND), spout = washPoint(tap, WASH.spout.out);
  return { tap, stand, spout, yaw: Math.atan2(stand.x - spout.x, stand.z - spout.z) };
}

// How far the tap is open and the hands are under it, t seconds into a wash.
export function washPose(t, end = WASH_SECONDS) {
  const reach = smooth(0, .55, t) * (1 - smooth(end - .5, end, t));
  const flow = smooth(.35, .6, t) * (1 - smooth(end - .85, end - .6, t));
  return { reach, flow, rub: Math.sin(t * 9) * reach };
}

export function washColliders() {
  const { wall, trough } = WASH;
  const solid = (out, depth, length, maxY) => ({ ...washPoint(0, out), hu: depth / 2, hv: length / 2, ux: canteen.ux, uz: canteen.uz, maxY });
  return [
    solid(-wall.thick / 2, wall.thick, wall.length, wall.height),
    solid(SOLID / 2, SOLID, trough.length, trough.back),
  ];
}

// Large grey wall tiles with thin joints and faint stains. The photo shows brown ones; grey
// is the contributor's choice. One repeat is 1.2 x 1.4 m.
function tileMap() {
  const c = document.createElement('canvas'), r = rng(417), w = 512, h = 600;
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
    const l = .94 + r() * .1;
    g.fillStyle = `rgb(${196 * l},${198 * l},${196 * l})`;
    g.fillRect(i * w / 2, j * h / 2, w / 2, h / 2);
  }
  for (let i = 0; i < 1500; i++) {
    g.fillStyle = r() < .5 ? 'rgba(188,190,188,.07)' : 'rgba(52,54,55,.07)';
    g.fillRect(r() * w, r() * h, 2 + r() * 26, 1 + r() * 5);
  }
  g.fillStyle = 'rgba(98,101,102,.85)';
  for (let i = 0; i < 2; i++) {
    g.fillRect(i * w / 2, 0, 2, h);
    g.fillRect(0, i * h / 2, w, 2);
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;
  return map;
}

export function buildWashArea() {
  const { wall, trough: t, spout, taps } = WASH;
  const group = new THREE.Group(), parts = {};
  const foot = washPoint(0, 0), half = t.length / 2;
  group.name = 'wash-area';
  group.position.set(foot.x, 0, foot.z);
  group.rotation.y = TURN;
  const add = (key, g) => { (parts[key] ||= []).push(g.index ? g.toNonIndexed() : g); };
  const box = (key, w, h, d, x, y, z) => add(key, new THREE.BoxGeometry(w, h, d).translate(x, y, z));
  const rod = (key, r, from, to, sides = 12) => {
    const a = new THREE.Vector3(...from), along = new THREE.Vector3(...to).sub(a);
    const g = new THREE.CylinderGeometry(r, r, along.length(), sides);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.clone().normalize()));
    add(key, g.translate(...a.addScaledVector(along, .5).toArray()));
  };
  // Pushes an [out, height] outline along the wall.
  const extrude = (key, outline, length, x) => {
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(outline.map(([out, y]) => new THREE.Vector2(-out, y))), { depth: length, bevelEnabled: false });
    add(key, g.rotateY(Math.PI / 2).translate(x - length / 2, 0, 0));
  };

  // Grey tiles to head height with cream paint above, on the wall's front face only.
  box('paint', wall.length, wall.height, wall.thick, 0, wall.height / 2, -wall.thick / 2 - .012);
  const tiles = new THREE.PlaneGeometry(wall.length, wall.tiled).translate(0, wall.tiled / 2, 0);
  const { uv, position } = tiles.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, position.getX(i) / 1.2, position.getY(i) / 1.4);
  add('tile', tiles);
  box('grout', wall.length, .012, .012, 0, wall.tiled + .006, -.006);
  for (const s of [-1, 1]) box('grout', .012, wall.tiled, .012, s * (wall.length / 2 - .006), wall.tiled / 2, -.0065);

  // One folded sheet: back panel, narrow base, sloping front and a turned-down rim.
  const s = .012, inner = [[.012, t.back - s], [.012 + s, t.base + s], [t.flat - .004, t.base + s], [t.depth - s, t.rim - t.lip], [t.depth - s, t.rim]];
  extrude('steel', [[0, t.back], [0, t.base], [t.flat, t.base], [t.depth, t.rim - t.lip], [t.depth, t.rim], ...inner.reverse()], t.length, 0);
  box('steel', t.length + .03, .012, .05, 0, t.rim, t.depth - .012);
  box('steel', t.length + .03, t.lip, .01, 0, t.rim - t.lip / 2, t.depth + .012);
  box('steel', t.length + .03, .014, .035, 0, t.back, .018);
  for (const side of [-1, 1]) {
    const x = side * (half - .006);
    extrude('steel', [[0, t.rim], [0, t.base], [t.flat, t.base], [t.depth, t.rim - t.lip], [t.depth, t.rim]], .012, x);
    box('steel', .05, .012, t.depth, side * (half - .01), t.rim, t.depth / 2);
    // Flat bars bolt each end to the wall.
    const bar = side * (half + .035);
    box('steel', .045, t.back - t.base + .12, .008, bar, (t.back + t.base) / 2 - .05, .005);
    box('steel', .008, .045, t.depth - .05, side * (half + .012), t.rim - t.lip - .02, (t.depth - .05) / 2);
  }

  // Short bib taps through the back panel, each with a lever on top.
  const high = spout.y + .055;
  for (const x of taps) {
    rod('chrome', .026, [x, high, .012], [x, high, .022], 16);
    rod('chrome', .0125, [x, high, .02], [x, high, spout.out - .03]);
    rod('chrome', .019, [x, high, .085], [x, high, .135], 14);
    add('chrome', pipe([[x, high, spout.out - .04], [x, high - .004, spout.out - .012], [x, high - .022, spout.out], [x, spout.y, spout.out]], .0125, 12, 12));
    rod('chrome', .009, [x, high, .11], [x, high + .038, .11]);
    rod('chrome', .0065, [x - .034, high + .04, .11], [x + .034, high + .04, .11], 8);
  }

  // Ribbed waste hoses fall from the base into one grey pipe along the floor.
  const drain = { y: .16, out: .13, r: .038 };
  for (const x of [-1.05, -.1, .85]) {
    const bend = [[x, t.base + .01, .12], [x + .01, .42, .125], [x + .055, .3, .15], [x + .075, drain.y + .02, drain.out]];
    rod('chrome', .034, [x, t.base - .03, .12], [x, t.base, .12], 14);
    add('hose', pipe(bend, .021, 10, 20));
    const curve = new THREE.CatmullRomCurve3(bend.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
    for (let i = 1; i < 17; i++) {
      const rib = new THREE.TorusGeometry(.0215, .0035, 5, 12);
      rib.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), curve.getTangentAt(i / 17)));
      add('hose', rib.translate(...curve.getPointAt(i / 17).toArray()));
    }
    rod('pvc', drain.r + .009, [x + .02, drain.y, drain.out], [x + .13, drain.y, drain.out], 14);
  }
  rod('pvc', drain.r, [-half + .1, drain.y, drain.out], [half - .22, drain.y, drain.out], 14);
  rod('pvc', drain.r + .009, [half - .27, drain.y, drain.out], [half - .2, drain.y, drain.out], 14);
  rod('pvc', drain.r + .006, [-half + .08, drain.y, drain.out], [-half + .13, drain.y, drain.out], 14);
  rod('pvc', drain.r, [-half + .1, drain.y + .03, drain.out], [-half + .1, DECK, drain.out], 14);
  // Rough cement ledge below the pipe.
  box('cement', wall.length, .05, .34, 0, DECK + .025, .17);

  const steel = steelFinish();
  steel.color.setHex(0xf2f4f4);
  steel.metalness = .12;
  steel.roughness = .36;
  steel.side = THREE.DoubleSide;
  // Light bounced off the open floor reaches this shaded face. Night mode dims plain glow
  // like this by itself, but not glow from a map.
  const lit = (m, glow) => {
    m.emissive.setHex(glow);
    return m;
  };
  const materials = {
    steel: lit(steel, 0x56595a),
    chrome: new THREE.MeshStandardMaterial({ color: 0xe2e4e4, roughness: .24, metalness: .2 }),
    tile: lit(new THREE.MeshStandardMaterial({ map: tileMap(), roughness: .5 }), 0x565857),
    paint: lit(new THREE.MeshStandardMaterial({ color: 0xe9e2ca, roughness: .9 }), 0x4a463a),
    grout: new THREE.MeshStandardMaterial({ color: 0x5a5d5e, roughness: .8 }),
    hose: new THREE.MeshStandardMaterial({ color: 0xdcdcd6, roughness: .6 }),
    pvc: new THREE.MeshStandardMaterial({ color: 0x9a9f9f, roughness: .6 }),
    cement: new THREE.MeshStandardMaterial({ color: 0x8f8b82, roughness: .92 }),
  };
  for (const [key, list] of Object.entries(parts)) {
    const mesh = new THREE.Mesh(mergeGeometries(list), materials[key]);
    for (const g of list) g.dispose();
    // The brushed streaks run along the trough.
    if (key === 'steel') {
      const { position: p, uv: at } = mesh.geometry.attributes;
      for (let i = 0; i < at.count; i++) at.setXY(i, p.getX(i) * .37 + .5, p.getY(i) * 1.7 + p.getZ(i) * 1.7);
    }
    mesh.name = `wash-${key}`;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

const G = 9.81;
const BASIN = WASH.trough.base + .014;

// Water of one open tap. The origin lies under the spout, on the base of the trough.
function buildFlow() {
  const group = new THREE.Group(), r = rng(233), start = [], velocity = [], look = [];
  const fall = WASH.spout.y - BASIN, hands = fall - .13;
  const drop = (y, up, out, size, alpha) => {
    const a = r() * Math.PI * 2, speed = out * Math.sqrt(r());
    start.push((r() - .5) * .05, y, (r() - .5) * .07, (up + Math.sqrt(up * up + 2 * G * y)) / G);
    velocity.push(Math.cos(a) * speed, up, Math.sin(a) * speed);
    look.push(r(), size, alpha);
  };
  // Water breaks up on the hands, falls into the trough and splashes there.
  for (let i = 0; i < 260; i++) drop(hands - r() * .06, r() * .5, .15, .0035 + r() * .0045, .5 + r() * .45);
  for (let i = 0; i < 110; i++) drop(.004, .4 + r() * .6, .14, .0025 + r() * .003, .4 + r() * .4);
  const drops = waterDrops(start, velocity, look);
  drops.name = 'wash-drops';
  drops.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, fall / 2, 0), .7);
  const clear = new THREE.MeshStandardMaterial({ color: 0xf2fafa, roughness: .12, transparent: true, opacity: .74, depthWrite: false });
  const stream = new THREE.Mesh(new THREE.CylinderGeometry(.0125, .008, 1, 8, 1, true).translate(0, -.5, 0), clear);
  stream.position.y = fall;
  const ring = new THREE.RingGeometry(.86, 1, 28).rotateX(-Math.PI / 2);
  const rings = [0, 1, 2].map(() => {
    const m = new THREE.Mesh(ring, new THREE.MeshBasicMaterial({ color: 0xe9f5f5, transparent: true, depthWrite: false }));
    m.position.y = .004;
    group.add(m);
    return m;
  });
  group.add(drops, stream);
  group.visible = false;
  let clock = 0;
  return {
    group,
    show(flow, dt) {
      group.visible = flow > 0;
      if (!group.visible) return;
      clock += dt;
      stream.scale.set(.6 + .4 * flow, fall * flow, .6 + .4 * flow);
      drops.visible = flow > .8;
      rings.forEach((m, i) => {
        const k = (clock * 1.3 + i / 3) % 1;
        m.scale.setScalar(.02 + k * .07);
        m.material.opacity = (1 - k) * .4 * flow;
      });
    },
  };
}

// The visitor's own forearms, for the view through their eyes.
function buildOwnArms(avatar) {
  const shape = figureShapes(), { skin, sleeveInner, top } = avatar.materials;
  return ['left', 'right'].map((side) => {
    const arm = new THREE.Group();
    const forearm = new THREE.Mesh(shape.forearm, sleeveInner), flare = new THREE.Mesh(shape.flareSleeve, top);
    const hand = new THREE.Mesh(side === 'left' ? shape.handLeft : shape.handRight, skin);
    hand.position.y = -.26;
    // The sleeves run on past the elbow with the cuff in place, or a tall screen shows
    // where they end.
    for (const sleeve of [forearm, flare]) {
      sleeve.scale.y = 2.4;
      sleeve.position.y = .225 * 1.4;
    }
    arm.add(forearm, flare, hand);
    arm.visible = false;
    return { side, arm, forearm, flare };
  });
}

export function createWashing({ scene, walk, avatar, sounds, button, hint, busy }) {
  const flow = buildFlow(), arms = buildOwnArms(avatar);
  flow.group.rotation.y = TURN;
  scene.add(flow.group, ...arms.map(({ arm }) => arm));
  const wrist = new THREE.Vector3(), elbow = new THREE.Vector3(), ahead = new THREE.Vector3(), right = new THREE.Vector3();
  const down = new THREE.Vector3(0, -1, 0);
  let near = null, wash = null, active = false, told = false;

  const free = () => active && !busy() && !walk.seated && !walk.ride && !walk.flight && !walk.rolling && !walk.striding;

  function begin() {
    if (wash || !near || !free() || walk.refuseHandsFull()) return;
    walk.stopGesture();
    const { stand, yaw } = near;
    // In third person the view swings to one side, where the hands can be seen.
    const goal = yaw + (walk.thirdPerson ? SIDE_VIEW : 0);
    const turn = Math.atan2(Math.sin(goal - walk.yaw), Math.cos(goal - walk.yaw));
    // A key still held from walking up must be released before it can end the wash.
    wash = { ...near, t: 0, end: WASH_SECONDS, from: walk.yaw, turn, pitch: walk.pitch, held: true, steer: { yaw: walk.yaw, move: false, face: yaw } };
    walk.autopilot = wash.steer;
    hint('Washing your hands.', 900);
    walk.glideTo(stand.x, walk.ground, stand.z);
    flow.group.position.set(wash.spout.x, BASIN, wash.spout.z);
    const female = avatar.gender === 'female';
    for (const { forearm, flare } of arms) {
      forearm.visible = !female;
      flare.visible = female;
    }
  }

  function end(done) {
    if (walk.autopilot === wash.steer) walk.autopilot = null;
    if (active) walk.pitch = wash.pitch;
    wash = null;
    flow.show(0, 0);
    sounds.tap(false);
    for (const { arm } of arms) arm.visible = false;
    if (done) hint('Hands washed.', 2500);
  }

  // A second press closes the tap early.
  const finish = () => { wash.end = Math.min(wash.end, Math.max(wash.t, .6) + .9); };
  const use = () => { if (wash) finish(); else begin(); };

  function poseHands({ reach, rub }) {
    ahead.set(-Math.sin(wash.yaw), 0, -Math.cos(wash.yaw));
    right.set(-ahead.z, 0, ahead.x);
    for (const { side, arm } of arms) {
      const s = side === 'left' ? -1 : 1;
      // Wrists stop short of the water, so the fingers meet under it.
      wrist.set(wash.spout.x, WASH.spout.y - .1, wash.spout.z)
        .addScaledVector(ahead, -.1 + s * rub * .022).addScaledVector(right, s * .03);
      arm.visible = !walk.thirdPerson;
      if (walk.thirdPerson) {
        avatar.reach(side, wrist, reach);
        continue;
      }
      wrist.addScaledVector(ahead, -.3 * (1 - reach));
      wrist.y -= .35 * (1 - reach);
      elbow.copy(wrist).addScaledVector(ahead, -.21).addScaledVector(right, s * .13);
      elbow.y -= .07;
      arm.position.copy(elbow);
      arm.quaternion.setFromUnitVectors(down, wrist.sub(elbow).normalize());
      // The palms face each other.
      arm.rotateY(-s * .35);
    }
  }

  button.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    use();
  });
  button.addEventListener('click', (e) => { if (e.detail === 0) use(); });
  window.addEventListener('keydown', (e) => {
    if (e.code !== 'KeyJ' || e.repeat || e.altKey || e.ctrlKey || e.metaKey || !active) return;
    if (e.target.closest?.('input,select,textarea,dialog')) return;
    if (!wash && !near) return;
    e.preventDefault();
    use();
  });

  return {
    get washing() { return Boolean(wash); },
    // Runs after the walker, whose arms it moves.
    update(dt, walking) {
      active = walking;
      near = free() ? tapNear(walk.pos) : null;
      if (wash) {
        const pushing = walk.held.size > 0 || Math.hypot(walk.joy.x, walk.joy.y) > .2;
        if (!pushing) wash.held = false;
        if (!free() || walk.gesture || (pushing && !wash.held)) end(false);
      }
      if (wash) {
        wash.t += dt;
        const pose = washPose(wash.t, wash.end), k = smooth(0, .5, wash.t);
        wash.steer.yaw = wash.from + wash.turn * k;
        // Look down at the hands, then back up.
        walk.pitch = THREE.MathUtils.lerp(wash.pitch, walk.thirdPerson ? -.2 : -.9, pose.reach);
        poseHands(pose);
        flow.show(pose.flow, dt);
        sounds.tap(pose.flow > .3);
        if (wash.t >= wash.end) end(true);
      }
      button.hidden = !(near || wash);
      button.setAttribute('aria-pressed', String(Boolean(wash)));
      if (near && !told && !wash) {
        told = true;
        hint('Press J or tap Wash to wash your hands.', 4500);
      }
    },
  };
}
