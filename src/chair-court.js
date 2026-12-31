import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mesh, glowAtNight } from './materials.js';
import { canvasMap } from './roadside-textures.js';
import { corrugated, scatter } from './slope-foot.js';
import { rng } from './rng.js';

// The shaded court of yellow chairs, from a night photo of December 2026 and public walk
// films. Every size and spot is an estimate. Walkways stay clear along x = -193.5 and from
// the porch lane along z = 76.
const TABLES = [
  [-196.2, 82.5], [-188, 82.5], [-201.3, 89], [-188.5, 88.3], [-184.8, 78.5], [-196.5, 70.5], [-188, 67],
  [-186, 55], [-196.5, 50], [-202, 50.5], [-196.5, 61.5], [-190.3, 41], [-197, 38.3], [-189.5, 53.5],
];
const PICNIC = [[-202, 81], [-201.8, 72.8], [-199.2, 78.2], [-201.8, 61.8], [-188.5, 43.5]];
const UMBRELLA = { x: -200.5, z: 66 };
// Tiled octagons: centre, radius, stretch along x, and the trees that stand in each.
const PLANTERS = [
  { x: -199.6, z: 56.8, r: 1.4, sx: 1.6, trees: [[-1.2, 0], [1, .3]] },
  { x: -188.5, z: 61, r: 1.25, sx: 1, trees: [[0, 0]] },
  { x: -190.3, z: 76, r: 1.05, sx: 1.15, trees: [[.1, 0]] },
  { x: -199, z: 44, r: 1.35, sx: 1.3, trees: [[0, 0]] },
  { x: -187.5, z: 47.5, r: 1.2, sx: 1, trees: [[0, 0]] },
];
// Trees that grow straight from the paving, and low maroon rings at the far end.
const BARE_TREES = [[-198.7, 85.8], [-191.2, 86.6]];
const RINGS = [[-201.4, 36.6], [-186, 36.6], [-185, 70]];
const SHED = { x0: -190.6, x1: -186, z0: 70, z1: 72.6, h: 2.9 };
const KIOSK = { x0: -185.4, x1: -182.9, z0: 71, z1: 73.2, h: 2.3 };
const SIGN = { x: -203.8, z: 69 };
const BOLLARDS = [[-204.4, 40], [-204.4, 55], [-204.4, 72], [-204.4, 87], [-199.8, 87.6], [-196.6, 91.3], [-190.6, 91.3]];
const KERB_Z = 92.25;

const YELLOW = '#f2ad0c', WHITE = '#e6e4da', STEEL = '#3b3f42', GREY = '#8d9293';

// Gives a geometry one vertex colour, or one computed for each point, ready to merge.
function paint(geometry, colour) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry, at = g.attributes.position, c = new THREE.Color();
  const values = new Float32Array(at.count * 3);
  for (let i = 0; i < at.count; i++) c.set(typeof colour === 'function' ? colour(at.getX(i), at.getY(i), at.getZ(i)) : colour).toArray(values, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(values, 3));
  return g;
}
const box = (w, h, d, x, y, z, colour) => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), colour);
const tube = (top, bottom, h, x, y, z, colour, sides = 8) => paint(new THREE.CylinderGeometry(top, bottom, h, sides).translate(x, y, z), colour);
// A straight member between two points.
function strut(a, b, thick, colour) {
  const from = new THREE.Vector3(...a), way = new THREE.Vector3(...b).sub(from), length = way.length();
  const g = new THREE.BoxGeometry(thick, length, thick);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.normalize()));
  return paint(g.translate(...from.addScaledVector(way, length / 2).toArray()), colour);
}

// A cast member seen from the side: a band along `points` [z, y], `wide` across.
function cast(points, thick, wide, x, steps) {
  const path = new THREE.SplineCurve(points.map(([z, y]) => new THREE.Vector2(z, y)));
  const line = path.getPoints(points.length > 2 ? steps : 1), left = [], right = [];
  line.forEach((p, i) => {
    const d = line[Math.min(line.length - 1, i + 1)].clone().sub(line[Math.max(0, i - 1)]).normalize();
    left.push(new THREE.Vector2(p.x - d.y * thick / 2, p.y + d.x * thick / 2));
    right.push(new THREE.Vector2(p.x + d.y * thick / 2, p.y - d.x * thick / 2));
  });
  const g = new THREE.ExtrudeGeometry(new THREE.Shape([...left, ...right.reverse()]), { depth: wide, bevelEnabled: false });
  return paint(g.rotateY(-Math.PI / 2).translate(x + wide / 2, 0, 0), YELLOW);
}

// One cast armchair facing +z: curved legs and looped arms in one frame, with a white
// slatted seat and back.
function chairShape(detail) {
  const parts = [], steps = detail ? 8 : 4;
  for (const side of [-1, 1]) {
    const x = side * .29;
    parts.push(
      // Front leg, then the swept rear leg that carries the seat.
      cast([[.19, .44], [.215, .22], [.25, 0]], .068, .064, x, steps),
      cast([[.11, .43], [-.06, .34], [-.21, .19], [-.34, 0]], .074, .064, x, steps),
      // The upright of the back.
      cast([[-.2, .38], [-.235, .62], [-.3, .87]], .068, .068, x, steps),
      // The arm runs forward, curls down and returns into the seat.
      cast([[-.245, .65], [0, .675], [.19, .665], [.265, .6], [.21, .54], [.09, .46], [-.04, .42]], .062, .08, x, steps + 4),
      cast([[-.22, .415], [.22, .43]], .06, .05, x, steps),
    );
    if (detail) for (const [z, y] of [[.19, .43], [-.215, .64], [-.21, .415]]) {
      parts.push(paint(new THREE.CircleGeometry(.014, 6).rotateY(side * Math.PI / 2).translate(x + side * .038, y, z), '#8a6208'));
    }
  }
  const seats = detail ? 6 : 2, backs = detail ? 5 : 2;
  for (let i = 0; i < seats; i++) parts.push(box(.53, .028, .42 / seats - .008, 0, .452, -.19 + (i + .5) * .42 / seats, WHITE));
  // The back slats hollow a little to take the sitter.
  for (let i = 0; i < backs; i++) {
    const height = .34 / backs, y = .53 + (i + .5) * height;
    const g = new THREE.BoxGeometry(.53, height - .007, .026, detail ? 4 : 1, 1, 1), at = g.attributes.position;
    for (let v = 0; v < at.count; v++) at.setZ(v, at.getZ(v) + (at.getX(v) / .265) ** 2 * .035);
    g.computeVertexNormals();
    parts.push(paint(g.translate(0, y, -.2 - (y - .5) * .27), WHITE));
  }
  parts.push(cast([[-.292, .855], [-.308, .9]], .05, .53, 0, 1));
  return mergeGeometries(parts);
}

// A round top with paint rubbed and stained, on a white post.
function tableShape(detail) {
  const worn = (x, y, z) => {
    const n = Math.sin(x * 13.1 + z * 7.7) * Math.sin(x * 5.3 - z * 17.9) + .5 * Math.sin(x * 29 + z * 23);
    return n > .55 ? '#8a6a24' : n > .2 ? '#d29410' : YELLOW;
  };
  const sides = detail ? 32 : 14, parts = [
    paint(new THREE.RingGeometry(.001, .6, sides, detail ? 7 : 2).rotateX(-Math.PI / 2).translate(0, .755, 0), worn),
    paint(new THREE.CylinderGeometry(.6, .57, .05, sides, 1, true).translate(0, .73, 0), YELLOW),
    paint(new THREE.CircleGeometry(.57, sides).rotateX(Math.PI / 2).translate(0, .705, 0), '#b98408'),
    tube(.085, .095, .7, 0, .35, 0, WHITE, detail ? 10 : 6),
    tube(.17, .2, .06, 0, .03, 0, WHITE, detail ? 12 : 8),
  ];
  if (detail) for (const x of [-.1, .1]) parts.push(tube(.022, .022, .012, x, .761, .04, '#6b6552', 6));
  return mergeGeometries(parts);
}

const facing = (yaw) => ({ ux: Math.cos(yaw), uz: -Math.sin(yaw) });

function chairSets(scene, material, detail, obbs) {
  const random = rng(19630), places = [], at = new THREE.Object3D();
  TABLES.forEach(([x, z], t) => {
    const turn = random() * 6.283, count = t % 5 === 3 ? 3 : 4;
    for (let i = 0; i < count; i++) {
      const a = turn + i * Math.PI / 2 + (random() - .5) * .25, reach = .9 + random() * .08;
      const cx = x + Math.sin(a) * reach, cz = z + Math.cos(a) * reach, yaw = a + Math.PI;
      places.push({ x: cx, z: cz, yaw: yaw + (random() - .5) * .18 });
      obbs.push({ x: cx, z: cz, hu: .3, hv: .3, ...facing(yaw), maxY: .516, surface: true, seat: { faceX: Math.sin(a), faceZ: Math.cos(a), table: true } });
    }
    obbs.push({ x, z, hu: .42, hv: .42, ux: 1, uz: 0, maxY: .805, surface: true });
  });
  const chairs = new THREE.InstancedMesh(chairShape(detail), material, places.length);
  places.forEach(({ x, z, yaw }, i) => {
    at.position.set(x, .05, z);
    at.rotation.set(0, yaw, 0);
    at.updateMatrix();
    chairs.setMatrixAt(i, at.matrix);
    chairs.setColorAt(i, new THREE.Color().setScalar(.88 + random() * .12));
  });
  const tables = new THREE.InstancedMesh(tableShape(detail), material, TABLES.length);
  TABLES.forEach(([x, z], i) => {
    at.position.set(x, .05, z);
    at.rotation.set(0, random() * 6.283, 0);
    at.updateMatrix();
    tables.setMatrixAt(i, at.matrix);
  });
  for (const [m, name] of [[chairs, 'chair-court-chairs'], [tables, 'chair-court-tables']]) {
    m.name = name;
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
  }
}

// Dark steel tables with their benches fixed to the same frame.
function picnicTables(parts, detail, obbs) {
  for (const [x, z] of PICNIC) {
    parts.push(box(1.6, .05, .72, x, .76, z, STEEL));
    for (const dz of [-.66, .66]) {
      parts.push(box(1.6, .045, .28, x, .46, z + dz, STEEL));
      obbs.push({ x, z: z + dz, hu: .8, hv: .14, ux: 1, uz: 0, maxY: .48, surface: true, seat: { faceX: 0, faceZ: Math.sign(dz), table: true, canTurn: true } });
    }
    for (const dx of [-.6, .6]) {
      parts.push(box(.06, .06, 1.5, x + dx, .42, z, STEEL));
      for (const dz of [-1, 1]) parts.push(strut([x + dx, 0, z + dz * .52], [x + dx, .75, z + dz * .2], detail ? .055 : .07, STEEL));
    }
    obbs.push({ x, z, hu: .8, hv: .36, ux: 1, uz: 0, maxY: .78, surface: true });
  }
}

// A grey steel umbrella: a square post, four braced arms and a tilted solar panel.
function umbrella(parts, obbs) {
  const { x, z } = UMBRELLA, tips = [[1.45, 0], [0, 1.45], [-1.45, 0], [0, -1.45]];
  parts.push(box(.15, 3.5, .15, x, 1.75, z, GREY), box(.55, .75, .55, x, .375, z, STEEL));
  tips.forEach(([dx, dz], i) => {
    const [ex, ez] = tips[(i + 1) % 4];
    parts.push(
      strut([x, 3.05, z], [x + dx, 3.05, z + dz], .09, GREY),
      strut([x, 2.45, z], [x + dx * .65, 3.02, z + dz * .65], .06, GREY),
      strut([x + dx, 3.05, z + dz], [x + ex, 3.05, z + ez], .06, GREY),
    );
  });
  const panel = (h, y, colour) => paint(new THREE.BoxGeometry(1.35, h, .8).translate(0, y, 0).rotateZ(.32).translate(x, 3.52, z), colour);
  parts.push(panel(.05, 0, '#c4c8cb'), panel(.012, .032, '#26344d'));
  obbs.push({ x, z, hu: .3, hv: .3, ux: 1, uz: 0 });
}

// An eight sided ring of wall with a capped rim and the soil inside.
function octagon({ x, z, r, sx = 1 }, high, sides, rim, soil) {
  const turn = sides === 8 ? Math.PI / 8 : 0, place = (g) => g.rotateY(turn).scale(sx, 1, 1).translate(x, 0, z);
  const flat = (inner, outer, y, colour) => paint(place(new THREE.RingGeometry(inner, outer, sides).rotateX(-Math.PI / 2).translate(0, y, 0)), colour);
  return {
    wall: place(new THREE.CylinderGeometry(r, r, high, sides, 1, true).translate(0, high / 2 + .05, 0)),
    top: [
      flat(r - .16, r + .05, high + .1, rim),
      paint(place(new THREE.CylinderGeometry(r + .05, r + .05, .06, sides, 1, true).translate(0, high + .07, 0)), rim),
      paint(place(new THREE.CylinderGeometry(r - .16, r - .16, .12, sides, 1, true).translate(0, high + .04, 0)), rim),
      flat(.001, r - .16, high + .02, (px, py, pz) => (Math.sin(px * 9.1 + pz * 4.3) > .35 ? '#9c805c' : soil)),
    ],
  };
}

function planters(scene, parts, detail, obbs) {
  const tiles = [];
  for (const planter of PLANTERS) {
    const { wall, top } = octagon(planter, .42, 8, '#55585a', '#8b6f4e');
    // One tile to every 30 cm of wall.
    const uv = wall.attributes.uv, around = Math.round(planter.r * (1 + planter.sx) * Math.PI / .3);
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * around, uv.getY(i) * .42 / .3);
    tiles.push(wall);
    parts.push(...top);
    obbs.push({ x: planter.x, z: planter.z, hu: planter.r * planter.sx * .93, hv: planter.r * .93, ux: 1, uz: 0, maxY: .52, surface: true });
  }
  for (const [x, z] of RINGS) {
    const { wall, top } = octagon({ x, z, r: .95 }, .3, detail ? 16 : 8, '#6d3a36', '#8b6f4e');
    parts.push(paint(wall, '#7c423b'), ...top);
    obbs.push({ x, z, hu: .9, hv: .9, ux: 1, uz: 0, maxY: .4, surface: true });
  }
  const map = canvasMap(128, 128, (c, random, w, h) => {
    c.fillStyle = '#e4e2db';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(120,118,112,.45)';
    for (let i = 0; i < 14; i++) {
      c.lineWidth = .6 + random() * 1.6;
      c.beginPath();
      const x = random() * w, y = random() * h;
      c.moveTo(x, y);
      c.quadraticCurveTo(x + 14, y + random() * 30 - 8, x + 20 + random() * 30, y + random() * 40 - 10);
      c.stroke();
    }
    c.fillStyle = 'rgba(92,76,56,.4)';
    c.fillRect(0, h - 16, w, 16);
    c.strokeStyle = '#8f8b81';
    c.lineWidth = 4;
    c.strokeRect(0, 0, w, h);
    // A small blue-grey motif in the middle of each tile.
    c.fillStyle = 'rgba(92,112,138,.55)';
    c.beginPath();
    c.arc(w / 2, h / 2, 11, 0, 6.283);
    c.fill();
  });
  scene.add(mesh(mergeGeometries(tiles), new THREE.MeshStandardMaterial({ map, color: map ? '#ffffff' : '#dcdad3', roughness: .45, side: THREE.DoubleSide }), { name: 'chair-court-tiles' }));
}

// Atlas cells as [left, top, width, height] of a 768 by 256 sheet.
const CELLS = { sign: [0, 0, 256, 192], poster: [256, 0, 256, 256], stripes: [512, 0, 256, 128] };
function atlas() {
  return canvasMap(768, 256, (c, random) => {
    c.fillStyle = '#1f3f8f';
    c.fillRect(0, 0, 256, 192);
    c.fillStyle = '#f4f6fa';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = 'bold 56px Arial';
    c.fillText('PONNI', 128, 48);
    c.fillText('HOSTEL', 128, 108);
    c.fillRect(48, 155, 134, 12);
    c.beginPath();
    c.moveTo(178, 143);
    c.lineTo(216, 161);
    c.lineTo(178, 179);
    c.closePath();
    c.fill();
    c.fillStyle = '#d9a514';
    c.fillRect(256, 0, 256, 256);
    // Painted leaves and food colours, with no lettering.
    const inks = ['#7a4a16', '#f1d04a', '#5d6b1e', '#a8461c', '#ecc12c'];
    for (let i = 0; i < 260; i++) {
      c.save();
      c.translate(272 + random() * 224, 16 + random() * 224);
      c.rotate(random() * 6.283);
      c.fillStyle = inks[Math.floor(random() * inks.length)];
      c.beginPath();
      c.ellipse(0, 0, 4 + random() * 14, 3 + random() * 5, 0, 0, 6.283);
      c.fill();
      c.restore();
    }
    for (let i = 0; i < 8; i++) {
      c.fillStyle = i % 2 ? '#6b3a12' : '#efbd1d';
      c.fillRect(512 + i * 32, 0, 32, 128);
    }
  }, 61, { repeat: false });
}
function card(width, height, cell) {
  const g = new THREE.PlaneGeometry(width, height), uv = g.attributes.uv, [x, y, w, h] = CELLS[cell];
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (x + uv.getX(i) * w) / 768, 1 - (y + (1 - uv.getY(i)) * h) / 256);
  return g;
}

// The grey sheet shed with its two fan holes, the striped kiosk beside it and the sign.
function buildings(scene, parts, detail, { obbs, lamps }) {
  const { x0, x1, z0, z1, h } = SHED, wide = x1 - x0, deep = z1 - z0, x = (x0 + x1) / 2, z = (z0 + z1) / 2;
  const sheet = (w, turn, px, pz) => paint((detail ? corrugated(w, h, .2, .025) : new THREE.PlaneGeometry(w, h)).rotateY(turn).translate(px, h / 2 + .05, pz), (vx, y) => (y < .45 ? '#8a877f' : '#b9bdbc'));
  parts.push(sheet(wide, 0, x, z1), sheet(wide, Math.PI, x, z0), sheet(deep, -Math.PI / 2, x0, z), sheet(deep, Math.PI / 2, x1, z));
  parts.push(box(wide + .2, .07, deep + .2, x, h + .08, z, '#8f9493'));
  for (const px of [x0, x1]) for (const pz of [z0, z1]) parts.push(box(.08, h, .08, px, h / 2, pz, '#6f7476'));
  for (const px of [x - .5, x + 1.3]) {
    const sides = detail ? 16 : 8, fy = 2.35;
    parts.push(paint(new THREE.CircleGeometry(.24, sides).translate(px, fy, z1 + .035), '#17191b'));
    parts.push(paint(new THREE.TorusGeometry(.25, .035, 4, sides).translate(px, fy, z1 + .045), '#d4d6d4'));
    for (let k = 0; k < 3; k++) parts.push(paint(new THREE.PlaneGeometry(.09, .2).translate(0, .11, 0).rotateZ(k * 2.094 + .4).translate(px, fy, z1 + .05), '#7d8284'));
  }
  // A barred doorway at the west end, a rail along the front and a water can by it.
  parts.push(box(.9, 2, .02, x0 + .75, 1.05, z1 + .035, '#34383a'), box(wide - 1.5, .05, .05, x + .7, 1, z1 + .09, '#55595b'));
  for (const px of [.45, .75, 1.05]) parts.push(box(.04, 2, .03, x0 + px, 1.05, z1 + .06, '#7d8284'));
  parts.push(tube(.14, .14, .42, x + 1.9, .26, z1 + .3, '#2457b8', 10), tube(.05, .09, .08, x + 1.9, .51, z1 + .3, '#2457b8', 10));
  obbs.push({ x, z: z + .2, hu: wide / 2, hv: deep / 2 + .2, ux: 1, uz: 0 });

  const k = KIOSK, kw = k.x1 - k.x0, kd = k.z1 - k.z0, kx = (k.x0 + k.x1) / 2, kz = (k.z0 + k.z1) / 2;
  parts.push(box(kw, k.h, kd - .05, kx, k.h / 2 + .05, kz - .025, '#a98a2c'), box(kw + .1, .08, kd + .1, kx, k.h + .1, kz, '#5c4a2a'));
  // The serving window with its ledge and a small black fan.
  parts.push(box(.9, .75, .02, kx + .65, 1.45, k.z1 + .02, '#20252a'), box(1, .05, .24, kx + .65, 1.06, k.z1 + .1, '#b9bcbe'));
  parts.push(tube(.16, .16, .05, 0, 0, 0, '#1a1b1d', 12).rotateX(Math.PI / 2).translate(kx + .1, 1.65, k.z1 + .06));
  obbs.push({ x: kx, z: kz, hu: kw / 2, hv: kd / 2, ux: 1, uz: 0 });
  // A glass snack case stands beside it on a steel frame.
  const gx = k.x1 + .45;
  parts.push(box(.66, .75, .5, gx, .43, k.z1 - .3, STEEL), box(.7, .8, .54, gx, 1.2, k.z1 - .3, '#9fbfc4'), box(.74, .06, .58, gx, 1.63, k.z1 - .3, '#c4c8cb'));
  obbs.push({ x: gx, z: k.z1 - .3, hu: .37, hv: .29, ux: 1, uz: 0 });

  const signs = [
    card(kw, k.h - .15, 'poster').translate(kx, k.h / 2 - .02, k.z1 + .006),
    card(kw + .3, .72, 'stripes').rotateX(-1.2).translate(kx, k.h + .06, k.z1 + .33),
    card(kw + .3, .17, 'stripes').translate(kx, k.h - .14, k.z1 + .665),
    card(.8, .6, 'sign').rotateY(Math.PI / 2).translate(SIGN.x + .06, 2.35, SIGN.z),
  ];
  const map = atlas();
  scene.add(mesh(mergeGeometries(signs), new THREE.MeshStandardMaterial({ map, color: map ? '#ffffff' : '#b98d1c', roughness: .7, side: THREE.DoubleSide }), { name: 'chair-court-signs' }));
  parts.push(box(.08, 2.65, .08, SIGN.x, 1.32, SIGN.z, GREY), box(.04, .64, .84, SIGN.x + .02, 2.35, SIGN.z, '#1f3f8f'), box(.04, .26, .55, SIGN.x + .05, 1.85, SIGN.z, '#2c4376'));
  obbs.push({ x: SIGN.x, z: SIGN.z, hu: .06, hv: .06, ux: 1, uz: 0 });

  // A floodlight on the shed's near corner and a tube under the awning.
  const lit = [new THREE.BoxGeometry(.34, .22, .04).translate(x0 + .35, h - .1, z1 + .17), new THREE.BoxGeometry(1.2, .05, .05).translate(kx, k.h - .1, k.z1 + .3)];
  parts.push(box(.42, .3, .12, x0 + .35, h - .1, z1 + .08, STEEL));
  const glow = new THREE.MeshStandardMaterial({ color: '#dfe3e6', emissive: '#f1f5ff', roughness: .4 });
  scene.add(mesh(mergeGeometries(lit), glowAtNight(glow, 4), { cast: false, name: 'chair-court-glow' }));
  lamps.push({ x: x0 + .35, y: h - .2, z: z1 + .8, kind: 'porch' }, { x: kx, y: k.h - .2, z: k.z1 + .6, kind: 'porch' });
}

// White cone bollards, and the yellow and black kerb along the road side.
function edge(parts, detail, { obbs, kerbs }) {
  for (const [x, z] of BOLLARDS) {
    parts.push(tube(.085, .15, .55, x, .325, z, '#dcdbd3', detail ? 10 : 6), tube(.17, .18, .07, x, .085, z, '#bcbab2', detail ? 10 : 6));
    if (detail) parts.push(tube(.1, .112, .08, x, .42, z, '#55585a', 10));
    obbs.push({ x, z, hu: .14, hv: .14, ux: 1, uz: 0, maxY: .62, surface: true });
  }
  for (let x = -204.5, i = 0; x < -182.4; x += 1, i++) {
    if (Math.abs(x + 193.5) < 1.6) continue;
    parts.push(box(.98, .17, .24, x, .085, KERB_Z, i % 2 ? '#202122' : '#e8b52a'));
    kerbs.push({ x, z: KERB_Z, hu: .49, hv: .12, ux: 1, uz: 0, maxY: .17 });
  }
}

// Fallen leaves, thickest round the trees.
function leaves(scene, low) {
  const leaf = new THREE.BufferGeometry();
  leaf.setAttribute('position', new THREE.Float32BufferAttribute([-.07, 0, 0, 0, .012, .03, .07, .008, 0, -.07, 0, 0, .07, .008, 0, 0, 0, -.03], 3));
  leaf.computeVertexNormals();
  const random = rng(19631), tones = ['#8a6a38', '#b09448', '#6f5130', '#7d8038', '#c2a85c'];
  const feet = [...PLANTERS, ...BARE_TREES.map(([x, z]) => ({ x, z }))];
  scatter(scene, 'chair-court-leaves', leaf, new THREE.MeshStandardMaterial({ roughness: .9, side: THREE.DoubleSide }), low ? 350 : 2200, (i) => {
    let x, z, y = .062;
    if (i % 4 === 0) {
      const p = PLANTERS[i / 4 % PLANTERS.length], a = random() * 6.283, d = Math.sqrt(random()) * (p.r - .25);
      [x, z, y] = [p.x + Math.cos(a) * d * p.sx, p.z + Math.sin(a) * d, .465];
    } else if (i % 4 === 1) {
      const f = feet[i % feet.length], a = random() * 6.283, d = (f.r ?? .2) * (f.sx ?? 1) + .2 + random() * 1.6;
      [x, z] = [f.x + Math.cos(a) * d, f.z + Math.sin(a) * d];
    } else {
      [x, z] = [-204.8 + random() * 22.6, 34.2 + random() * 57.6];
    }
    return { x, z, y, scale: .7 + random() * .8, tilt: (random() - .5) * .25, color: tones[Math.floor(random() * tones.length)] };
  });
}

export function buildChairCourt(scene, tex, q, site) {
  const detail = q.tier !== 'low', parts = [];
  const painted = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .62, side: THREE.DoubleSide });
  chairSets(scene, painted, detail, site.obbs);
  picnicTables(parts, detail, site.obbs);
  umbrella(parts, site.obbs);
  planters(scene, parts, detail, site.obbs);
  buildings(scene, parts, detail, site);
  edge(parts, detail, site);
  for (const g of parts) if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  scene.add(mesh(mergeGeometries(parts), painted, { name: 'chair-court-fittings' }));
  leaves(scene, !detail);
}

export function plantChairCourt() {
  // Old trees with leaning, forked trunks and high crowns. A few full ones close the shade.
  const roots = [
    ...PLANTERS.flatMap((p) => p.trees.map(([dx, dz]) => ({ x: p.x + dx, z: p.z + dz }))),
    ...BARE_TREES.map(([x, z]) => ({ x, z })),
    ...[RINGS[0], RINGS[1]].map(([x, z]) => ({ x, z })),
  ];
  const trees = roots.map((p, i) => ({ ...p, s: i % 3 === 1 ? 1.1 : 1.3 + .08 * (i % 2), rot: (i * 2.4) % 6.283, open: i % 3 !== 1 }));
  const trunks = roots.map((p) => ({ x: p.x, z: p.z, r: .24 }));
  const shrubs = PLANTERS.flatMap((p, i) => [-.55, .6].map((d, k) => ({ x: p.x + d * p.r * p.sx, z: p.z + (k ? -.3 : .35) * p.r, y: .42, s: .34 + .05 * ((i + k) % 3), rot: i + k * 2 })));
  return { trees, trunks, shrubs };
}
