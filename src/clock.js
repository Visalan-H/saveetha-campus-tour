// The planted clock on its tilted mound at the roundabout, with the slatted screen and the
// elephant arches round its high north back. The screen follows one night photo of December
// 2026. Its bearings, sizes, colours and the unseen north-east run are estimates.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { openBox } from './geometry.js';
import { concreteMaterial, glowAtNight, mesh } from './materials.js';
import { rng } from './rng.js';

// Approximate positions from the campus visual audit, in scene metres.
export const CLOCK = { x: 44, z: 239 };
const TILT = Math.tan(.3), MID = 2.25;
export const ISLAND_R = 7.78;
// Bearings are degrees from north, positive to the east. The arches stand on the north-west
// rim, listed from the viewer's right. The photo places them beside each other only.
export const SCREEN = { r: 7.04, end: 120, over: .32, foot: .26 };
export const ARCHES = [{ kind: 'elephant', at: -47, half: 8.2 }, { kind: 'door', at: -32.5, half: 6.3 }, { kind: 'elephant', at: -18, half: 8.2 }];
const rad = THREE.MathUtils.degToRad;
export const screenTop = (bearing) => MID + SCREEN.r * Math.cos(rad(bearing)) * TILT + SCREEN.over;
const around = (bearing, r, y = 0) => new THREE.Vector3(r * Math.sin(rad(bearing)), y, -r * Math.cos(rad(bearing)));

const COLOURS = {
  soil: '#4a3c2c', leaf: '#4f7a33', yellow: '#d6a81f', black: '#24231f', back: '#24201d', slat: '#b4aa9d',
  stone: '#6d645c', column: '#665b51', gold: '#bd9650', ivory: '#e8dfc4', red: '#a8342a', pedestal: '#a8713f',
};

// Paint one geometry and add it to a bucket. Uneven tone keeps carved and painted parts from
// reading as plastic.
function painter(seed) {
  const random = rng(seed), parts = [];
  const add = (geometry, colour, place, spread = .16) => {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    if (place) g.applyMatrix4(place);
    const base = new THREE.Color(COLOURS[colour]), p = g.attributes.position, tones = new Float32Array(p.count * 3);
    const tone = 1 + (random() - .5) * spread;
    for (let i = 0; i < p.count; i++) {
      // Dust and rain marks by position, so shared corners keep one shade.
      const stain = 1 + .09 * Math.sin(p.getX(i) * 7.3 + p.getZ(i) * 5.1) * Math.sin(p.getY(i) * 4.7);
      const k = tone * stain;
      tones.set([base.r * k, base.g * k, base.b * k], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(tones, 3));
    parts.push(g);
  };
  return { add, random, build: () => mergeGeometries(parts) };
}

const at = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => new THREE.Matrix4().compose(
  new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
// A ring or part of one, with half the faces on low quality.
const ring = (fine, r, tube, sides, steps, arc) => new THREE.TorusGeometry(r, tube, fine ? sides : 3, fine ? steps : Math.ceil(steps / 2), arc);

// A curved limb through `points` that thins from the first radius to the last.
function limb(points, from, to, along, sides) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const g = new THREE.TubeGeometry(curve, along, 1, sides), p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i <= along; i++) {
    const centre = curve.getPointAt(i / along), r = from + (to - from) * (i / along);
    for (let j = 0; j <= sides; j++) {
      const k = i * (sides + 1) + j;
      v.fromBufferAttribute(p, k).sub(centre).multiplyScalar(r).add(centre);
      p.setXYZ(k, v.x, v.y, v.z);
    }
  }
  g.computeVertexNormals();
  return { g, curve };
}

// One front-facing elephant on its block, in the arch's own frame: x to the viewer's right,
// z out from the screen.
function elephant(add, frame, fine) {
  const sides = fine ? 12 : 7, round = (r) => new THREE.SphereGeometry(r, fine ? 18 : r < .1 ? 5 : 10, fine ? 14 : r < .1 ? 4 : 7);
  const put = (g, colour, place = new THREE.Matrix4()) => add(g, colour, frame.clone().multiply(place), .08);
  put(box(1.02, .45, .46), 'pedestal', at(0, SCREEN.foot + .22, .34));
  put(box(1.1, .07, .52), 'pedestal', at(0, SCREEN.foot + .47, .34));
  const floor = SCREEN.foot + .5;
  const leg = new THREE.LatheGeometry([[.15, 0], [.155, .05], [.115, .16], [.12, .42], [.15, .62], [.17, .9]].map((p) => new THREE.Vector2(...p)), sides);
  for (const x of [-.24, .24]) {
    put(leg.clone(), 'stone', at(x, floor, .38));
    for (const y of [.12, .19]) put(ring(fine, .13, .022, 6, sides * 2), 'gold', at(x, floor + y, .38, Math.PI / 2));
    for (const dx of [-.085, 0, .085]) put(round(.045), 'ivory', at(x + dx, floor + .035, .515 - Math.abs(dx) * .3, 0, 0, 0, 1, .85, .7));
  }
  put(round(1), 'stone', at(0, 1.82, .2, 0, 0, 0, .4, .5, .2));
  put(round(1), 'stone', at(0, 2.36, .3, 0, 0, 0, .31, .38, .24));
  for (const x of [-.12, .12]) put(round(.16), 'stone', at(x, 2.62, .32, 0, 0, 0, 1, .9, .9));
  put(ring(fine, .36, .028, 6, 24, Math.PI), 'gold', at(0, 1.83, .36, 0, 0, Math.PI, 1, .8, 1));

  // Ears: a wavy edged leaf each side, with carved ribs fanning out from the head.
  for (const side of [-1, 1]) {
    const ear = new THREE.Shape();
    ear.moveTo(0, .34);
    ear.bezierCurveTo(.2, .5, .42, .34, .35, .16);
    ear.bezierCurveTo(.46, .04, .36, -.08, .31, -.12);
    ear.bezierCurveTo(.36, -.3, .18, -.4, .08, -.34);
    ear.quadraticCurveTo(-.02, -.22, 0, -.1);
    const flap = new THREE.ExtrudeGeometry(ear, { depth: .06, bevelThickness: .02, bevelSize: .02, bevelSegments: 1, curveSegments: fine ? 8 : 4 });
    const place = at(side * .24, 2.36, .24, 0, side < 0 ? Math.PI : 0, 0);
    const front = side < 0 ? -.075 : .085;
    put(flap, 'stone', side < 0 ? at(side * .24, 2.36, .3, 0, Math.PI, 0) : place);
    for (const [x, y] of [[.3, .27], [.36, .1], [.32, -.08], [.24, -.25], [.1, -.29]]) {
      put(limb([[.04, .02, front], [x * .6, y * .6 + .05, front * 1.25], [x, y, front]], .026, .012, fine ? 8 : 4, fine ? 5 : 3).g, 'gold', place);
    }
  }
  // Forehead plate and its red stone, then the eyes.
  const plate = new THREE.Shape([[0, -.2], [.1, .02], [.16, .16], [0, .24], [-.16, .16], [-.1, .02]].map((p) => new THREE.Vector2(...p)));
  put(new THREE.ExtrudeGeometry(plate, { depth: .025, bevelEnabled: false }), 'gold', at(0, 2.48, .515, -.12));
  put(round(.04), 'red', at(0, 2.55, .545));
  for (const x of [-.19, .19]) {
    put(round(.034), 'black', at(x, 2.37, .512));
    put(ring(fine, .05, .013, 5, 14, Math.PI), 'stone', at(x, 2.385, .512));
  }
  const trunk = limb([[0, 2.36, .46], [0, 2.02, .6], [0, 1.6, .6], [-.01, 1.25, .57], [.02, 1.08, .63], [.11, 1.07, .65], [.14, 1.17, .64]], .15, .04, fine ? 36 : 18, sides);
  put(trunk.g, 'stone');
  for (let i = 1; i < 9; i++) {
    const t = .18 + i * .07, p = trunk.curve.getPointAt(t), way = trunk.curve.getTangentAt(t);
    const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), way);
    put(ring(fine, .15 - .11 * t, .011, 4, sides * 2), i % 4 ? 'stone' : 'gold', new THREE.Matrix4().compose(p, turn, new THREE.Vector3(1, 1, 1)));
  }
  put(ring(fine, .085, .022, 6, 20), 'gold', at(.05, .99, .68));
  for (const s of [-1, 1]) {
    put(limb([[s * .15, 2.14, .44], [s * .24, 1.94, .6], [s * .28, 1.86, .68], [s * .25, 1.93, .72]], .055, .008, fine ? 14 : 8, 8).g, 'ivory');
    put(ring(fine, .055, .018, 5, 12), 'gold', at(s * .18, 2.08, .5, 1.1, s * .5));
  }
}

// A dark turned column with its base and capital.
function column(add, frame, x, fine) {
  const profile = [[.15, 0], [.15, .1], [.11, .14], [.14, .22], [.085, .28], [.075, 1.9], [.11, 1.96], [.075, 2.02], [.08, 2.14], [.15, 2.24], [.15, 2.3]];
  add(new THREE.LatheGeometry(profile.map((p) => new THREE.Vector2(...p)), fine ? 14 : 7), 'column', frame.clone().multiply(at(x, SCREEN.foot, .3)));
  add(box(.34, .09, .34), 'column', frame.clone().multiply(at(x, SCREEN.foot + 2.34, .3)));
  for (const y of [.55, 1.75]) add(ring(fine, .088, .016, 5, 14), 'gold', frame.clone().multiply(at(x, SCREEN.foot + y, .3, Math.PI / 2)));
}

// Half width and spring height of each opening, above the foot.
const OPENING = { elephant: [.65, 2.3], door: [.4, 1.85] };

// A round headed panel `half` wide either side, springing at `spring`.
function arched(half, spring, depth, curveSegments) {
  const shape = new THREE.Shape();
  shape.moveTo(-half, 0);
  shape.lineTo(half, 0);
  shape.lineTo(half, spring);
  shape.absarc(0, spring, half, 0, Math.PI);
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments });
}

function arches(add, lamps, fine) {
  for (const { kind, at: bearing, half } of ARCHES) {
    const frame = at(...around(bearing, SCREEN.r).toArray(), 0, Math.PI - rad(bearing), 0);
    const local = (g, colour, place = new THREE.Matrix4()) => add(g, colour, frame.clone().multiply(place));
    const wide = 2 * SCREEN.r * Math.sin(rad(half)), door = kind === 'door';
    const [inner, spring] = OPENING[kind];
    local(arched(inner, spring, .05, fine ? 24 : 10), door ? 'black' : 'red', at(0, SCREEN.foot, .03));
    local(ring(fine, inner + .06, .07, 6, fine ? 32 : 14, Math.PI), 'column', at(0, SCREEN.foot + spring, .1));
    local(ring(fine, inner + .17, .028, 5, fine ? 32 : 14, Math.PI), 'gold', at(0, SCREEN.foot + spring, .08));
    for (let i = 0; i <= 8; i++) {
      const a = i / 8 * Math.PI;
      local(new THREE.SphereGeometry(.035, fine ? 8 : 5, fine ? 6 : 4), 'gold', at(Math.cos(a) * (inner + .1), SCREEN.foot + spring + Math.sin(a) * (inner + .1), .15));
    }
    if (door) continue;
    for (const side of [-1, 1]) column(add, frame, side * (wide / 2 - .15), fine);
    elephant(add, frame, fine);
    lamps.white.push(new THREE.SphereGeometry(.05, 8, 6).applyMatrix4(frame.clone().multiply(at(.15 - wide / 2, SCREEN.foot + 2.44, .42))));
  }
}

// Thin upright slats on a dark backing, with a rail along the falling top. They stop on the
// heads of the arches.
function screen(add, fine) {
  const gap = (fine ? .14 : .21) / SCREEN.r * 180 / Math.PI, rail = [];
  for (let b = -SCREEN.end; b <= SCREEN.end + .01; b += gap) {
    let low = SCREEN.foot;
    for (const arch of ARCHES) {
      const d = rad(b - arch.at) * SCREEN.r, [inner, spring] = OPENING[arch.kind], outer = inner + .18;
      if (Math.abs(d) < outer) low = SCREEN.foot + spring + Math.sqrt(outer * outer - d * d);
    }
    const top = screenTop(b), turn = Math.PI - rad(b);
    rail.push(around(b, SCREEN.r, top));
    add(openBox(box(rad(gap) * SCREEN.r + .02, top - SCREEN.foot, .04), 2, 3), 'back', at(...around(b, SCREEN.r - .08, (top + SCREEN.foot) / 2).toArray(), 0, turn, 0), .06);
    if (top - low > .1) add(openBox(box(.055, top - low, .05), 2, 3, 5), 'slat', at(...around(b, SCREEN.r, (top + low) / 2).toArray(), 0, turn, 0), .22);
  }
  add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rail), fine ? 120 : 48, .06, 5), 'column');
}

// The yellow and black kerb, the soil behind it, low strap leaves and the coloured lamps.
function foot(add, random, lamps, fine) {
  add(new THREE.CylinderGeometry(7.55, 7.55, SCREEN.foot, fine ? 64 : 40), 'soil', at(0, SCREEN.foot / 2, 0));
  const blocks = 84;
  for (let i = 0; i < blocks; i++) {
    const b = i / blocks * 360;
    add(box(2 * Math.PI * 7.64 / blocks - .02, .34, .24), i % 2 ? 'black' : 'yellow', at(...around(b, 7.64, .17).toArray(), 0, Math.PI - rad(b), 0), .2);
  }
  const clear = (b) => !ARCHES.some((a) => Math.abs(((b + 540) % 360) - 180 - a.at) < a.half + 1);
  const blade = new THREE.BufferGeometry();
  blade.setAttribute('position', new THREE.Float32BufferAttribute([-.025, 0, 0, .025, 0, 0, 0, .24, .09, .025, 0, 0, -.025, 0, 0, 0, .24, .09, 0, .24, .09, .012, .27, .17, -.012, .27, .17, .012, .27, .17, 0, .24, .09, -.012, .27, .17], 3));
  blade.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(24), 2));
  blade.computeVertexNormals();
  for (let b = 0; b < 360; b += fine ? 3.5 : 8) {
    if (!clear(b)) continue;
    const centre = around(b + random() * 3, 7.24 + random() * .12, SCREEN.foot);
    for (let i = 0; i < (fine ? 11 : 6); i++) {
      const size = .8 + random() * .7;
      add(blade.clone(), 'leaf', at(...centre.toArray(), 0, random() * 6.283, 0, size, size, size), .35);
    }
  }
  for (let i = 0, b = -116; b <= 112; b += 12.5, i++) {
    if (!clear(b)) continue;
    const p = around(b, 7.4, SCREEN.foot + .09);
    add(new THREE.CylinderGeometry(.05, .07, .1, 8), 'black', at(p.x, p.y - .05, p.z));
    (i % 5 === 2 ? lamps.red : lamps.orange).push(new THREE.SphereGeometry(.075, 8, 6).translate(p.x, p.y + .02, p.z));
  }
}

function clockFace() {
  const canvas = document.createElement('canvas');
  const w = canvas.width = 1024, h = canvas.height = 1024, c = canvas.getContext('2d');
  c.fillStyle = '#426b35'; c.fillRect(0, 0, w, h);
  c.fillStyle = '#b64330'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = 'bold 76px Georgia';
  for (let n = 1; n <= 12; n++) { const a = n * Math.PI / 6; c.fillText(String(n), w / 2 + Math.sin(a) * w * .405, h / 2 - Math.cos(a) * h * .39); }
  // White arrows with a tail past the centre (drone view, 2023).
  c.fillStyle = '#eeeadd';
  for (const [turn, reach, tail, half] of [[-.33, .3, .1, 15], [2.4, .35, .13, 12]]) {
    c.save();
    c.translate(w / 2, h / 2);
    c.rotate(turn);
    c.beginPath();
    for (const [x, y] of [[-half * .6, tail * h], [half * .6, tail * h], [half, -reach * h], [half * 2.2, -reach * h], [0, -(reach + .06) * h], [-half * 2.2, -reach * h], [-half, -reach * h]]) c.lineTo(x, y);
    c.fill();
    c.restore();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

export function buildClock(tex, q) {
  const group = new THREE.Group(), fine = q.tier !== 'low';
  group.name = 'clock-roundabout';
  group.position.set(CLOCK.x, 0, CLOCK.z);
  const paint = painter(150), lamps = { orange: [], red: [], white: [] };
  foot(paint.add, paint.random, lamps, fine);
  screen(paint.add, fine);
  arches(paint.add, lamps, fine);
  const solid = concreteMaterial(tex, '#ffffff', { roughness: .72, bumpScale: .06 });
  solid.vertexColors = true;
  group.add(mesh(paint.build(), solid, { name: 'clock-screen' }));
  for (const [name, colour] of [['orange', '#ff9a3c'], ['red', '#ff2f22'], ['white', '#fff1d6']]) {
    const material = glowAtNight(new THREE.MeshStandardMaterial({ color: colour, emissive: colour, roughness: .4 }), 2.6);
    group.add(mesh(mergeGeometries(lamps[name]), material, { name: `clock-lamps-${name}`, cast: false }));
  }

  // The turf drum is tilted so the face looks south.
  const turfGeometry = new THREE.CylinderGeometry(6.7, 6.7, 1, 48);
  const positions = turfGeometry.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    positions.setY(i, positions.getY(i) > 0 ? MID - positions.getZ(i) * TILT : .1);
  }
  turfGeometry.computeVertexNormals();
  group.add(mesh(turfGeometry, new THREE.MeshStandardMaterial({ color: '#436d34', roughness: 1 }), { name: 'clock-turf' }));
  const face = new THREE.Mesh(new THREE.CircleGeometry(5.55, 48), new THREE.MeshStandardMaterial({ map: clockFace(), roughness: 1, side: THREE.DoubleSide }));
  face.name = 'clock-face';
  face.rotation.x = -Math.PI / 2 + .3;
  face.position.set(0, MID + .02, 0);
  group.add(face);
  return group;
}
