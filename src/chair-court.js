import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rod } from './geometry.js';
import { mesh, glowAtNight } from './materials.js';
import { canvasMap } from './roadside-textures.js';
import { corrugated, scatter } from './slope-foot.js';
import { rng } from './rng.js';
import { wornKerbs } from './worn-kerb.js';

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
const RINGS = [[-201.4, 36.6], [-186, 36.6], [-184.3, 67.4]];
// The pale sheet wall with its round vents, and the snack kiosk that stands in front of it.
const SHED = { x0: -190.6, x1: -183.4, z0: 70, z1: 72.6, h: 3.1 };
const KIOSK = { x0: -186.5, x1: -184.1, z0: 72.65, z1: 74.4, h: 2.35 };
const SIGN = { x: -203.8, z: 69 };
const BOLLARDS = [[-204.4, 40], [-204.4, 55], [-204.4, 72], [-204.4, 87], [-199.8, 87.6], [-196.6, 91.3], [-190.6, 91.3]];
const KERB_Z = 92.25;

const YELLOW = '#eca90f', WHITE = '#e6e4da', STEEL = '#34383b', GREY = '#8d9293';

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

// Puts a geometry's texture inside one cell of a square sheet. `at` gives 0..1 in the cell.
function cellUv(g, [x, y, w, h], at) {
  const p = g.attributes.position, uv = g.attributes.uv, clamp = (v) => Math.max(0, Math.min(1, v));
  for (let i = 0; i < uv.count; i++) {
    const [u, v] = at(p.getX(i), p.getY(i), p.getZ(i), uv.getX(i), uv.getY(i));
    uv.setXY(i, (x + clamp(u) * w) / 512, 1 - (y + (1 - clamp(v)) * h) / 512);
  }
  return g;
}
const TOP = [4, 4, 248, 248], PANEL = [260, 4, 248, 248], FRAME = [4, 260, 504, 248];

// Grime and chipped paint, multiplied over the vertex colours: the table top, the white
// slats and the yellow frames.
function wearMap(low) {
  const size = low ? 256 : 512;
  return canvasMap(size, size, (c, random) => {
    c.scale(size / 512, size / 512);
    c.fillStyle = '#ffffff';
    c.fillRect(0, 0, 512, 512);
    const blots = (n, [x, y, w, h], ink, r0, r1, alpha) => {
      c.fillStyle = ink;
      for (let i = 0; i < n; i++) {
        const r = r0 + random() * (r1 - r0);
        c.globalAlpha = alpha * (.4 + random() * .6);
        c.beginPath();
        c.ellipse(x + r + random() * (w - 2 * r), y + r + random() * (h - 2 * r), r, r * (.35 + random() * .6), random() * 3.14, 0, 6.283);
        c.fill();
      }
      c.globalAlpha = 1;
    };
    blots(45, TOP, '#8a8a70', 8, 34, .2);
    // Grime gathers in patches where elbows and food rest.
    for (const [x, y, r] of [[78, 168, 62], [150, 196, 46], [168, 62, 50], [96, 108, 34], [196, 140, 40]]) {
      const soft = c.createRadialGradient(x, y, 0, x, y, r);
      soft.addColorStop(0, 'rgba(92,84,56,.5)');
      soft.addColorStop(1, 'rgba(92,84,56,0)');
      c.fillStyle = soft;
      c.fillRect(x - r, y - r, r * 2, r * 2);
    }
    blots(240, TOP, '#55503c', .5, 1.8, .7);
    blots(14, TOP, '#3c3428', 1.5, 4, .8);
    blots(10, TOP, '#fff8e0', 2, 8, .9);
    c.strokeStyle = 'rgba(96,74,40,.45)';
    c.lineWidth = 7;
    c.beginPath();
    c.arc(128, 128, 119, 0, 6.283);
    c.stroke();
    c.fillStyle = 'rgba(80,72,52,.8)';
    for (const x of [106, 150]) {
      c.beginPath();
      c.arc(x, 140, 5, 0, 6.283);
      c.fill();
    }
    c.fillStyle = '#f3f0e7';
    c.fillRect(256, 0, 256, 256);
    blots(34, PANEL, '#8d8573', 6, 28, .2);
    blots(90, PANEL, '#6a604c', .8, 3, .6);
    c.fillStyle = 'rgba(120,108,88,.3)';
    c.fillRect(256, 224, 256, 32);
    blots(60, FRAME, '#9a8560', 6, 24, .22);
    blots(130, FRAME, '#6a5530', .8, 3, .6);
  }, 19632, { repeat: false });
}

// A round member along a curve through `points`, tapering from `r0` to `r1`. Texture runs
// once round and every 1.5 m along.
function bent(points, r0, r1, segments, sides) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const g = new THREE.TubeGeometry(curve, segments, 1, sides), at = g.attributes.position, uv = g.attributes.uv;
  const long = curve.getLength(), centre = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i <= segments; i++) {
    curve.getPointAt(i / segments, centre);
    const r = r0 + (r1 - r0) * i / segments;
    for (let j = 0; j <= sides; j++) {
      const k = i * (sides + 1) + j;
      v.fromBufferAttribute(at, k).sub(centre).multiplyScalar(r).add(centre);
      at.setXYZ(k, v.x, v.y, v.z);
      uv.setXY(k, j / sides, i / segments * long / 1.5);
    }
  }
  return g;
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

// One cast armchair facing +z: curved legs and thick rounded arms in one frame, with a
// white slatted seat and back.
function chairShape(detail) {
  const parts = [], steps = detail ? 8 : 4;
  const frame = (g) => parts.push(cellUv(g, FRAME, (x, y, z) => [(z + .36) / .66 + x * .1, y / .92]));
  for (const side of [-1, 1]) {
    const x = side * .29;
    // Front leg, the swept rear leg that carries the seat, and the upright of the back.
    frame(cast([[.19, .44], [.215, .22], [.25, 0]], .076, .068, x, steps));
    frame(cast([[.11, .43], [-.06, .34], [-.21, .19], [-.34, 0]], .082, .068, x, steps));
    frame(cast([[-.2, .38], [-.235, .62], [-.3, .87]], .076, .072, x, steps));
    // The arm runs forward, curls down and returns into the seat.
    const arm = [[-.245, .65], [0, .678], [.19, .665], [.265, .6], [.21, .535], [.09, .46], [-.04, .42]];
    frame(detail ? paint(bent(arm.map(([z, y]) => [0, y, z]), .04, .036, 14, 6).scale(1.25, 1, 1).translate(x, 0, 0), YELLOW) : cast(arm, .07, .085, x, steps + 2));
    frame(cast([[-.22, .415], [.22, .43]], .065, .05, x, steps));
    if (detail) for (const [z, y] of [[.19, .43], [-.215, .64], [-.21, .415]]) {
      parts.push(paint(new THREE.CircleGeometry(.014, 6).rotateY(side * Math.PI / 2).translate(x + side * .051, y, z), '#8a6208'));
    }
  }
  const seats = detail ? 6 : 2, backs = detail ? 5 : 2;
  for (let i = 0; i < seats; i++) parts.push(cellUv(box(.53, .028, .42 / seats - .008, 0, .452, -.19 + (i + .5) * .42 / seats, WHITE), PANEL, (x, y, z) => [x / .53 + .5, (z + .19) / .42]));
  // The back slats hollow a little to take the sitter.
  for (let i = 0; i < backs; i++) {
    const height = .34 / backs, y = .53 + (i + .5) * height;
    const g = new THREE.BoxGeometry(.53, height - .007, .026, detail ? 4 : 1, 1, 1), at = g.attributes.position;
    for (let v = 0; v < at.count; v++) at.setZ(v, at.getZ(v) + (at.getX(v) / .265) ** 2 * .035);
    g.computeVertexNormals();
    parts.push(cellUv(paint(g.translate(0, y, -.2 - (y - .5) * .27), WHITE), PANEL, (px, py) => [px / .53 + .5, (py - .53) / .34]));
  }
  frame(cast([[-.292, .855], [-.308, .9]], .05, .53, 0, 1));
  return mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)));
}

// A round top with paint rubbed and stained, on a white post.
function tableShape(detail) {
  const sides = detail ? 32 : 14;
  const top = (g) => cellUv(g, TOP, (x, y, z) => [x / 1.2 + .5, z / 1.2 + .5]);
  const rest = (g) => cellUv(g, FRAME, (x, y, z, u) => [u, y]);
  const parts = [
    top(paint(new THREE.CircleGeometry(.6, sides).rotateX(-Math.PI / 2).translate(0, .755, 0), YELLOW)),
    rest(paint(new THREE.CylinderGeometry(.6, .57, .05, sides, 1, true).translate(0, .73, 0), YELLOW)),
    rest(paint(new THREE.CircleGeometry(.57, sides).rotateX(Math.PI / 2).translate(0, .705, 0), '#b98408')),
    rest(tube(.085, .095, .7, 0, .35, 0, WHITE, detail ? 10 : 6)),
    rest(tube(.17, .2, .06, 0, .03, 0, '#c9c4b4', detail ? 12 : 8)),
  ];
  return mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)));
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

// Black steel tables with their benches fixed to the same frame: flat slats with gaps between
// them, on tube legs.
function picnicTables(parts, detail, obbs) {
  const sides = detail ? 6 : 4, pipe = (a, b, r) => paint(rod(a, b, r, sides), STEEL);
  for (const [x, z] of PICNIC) {
    for (const k of detail ? [-2, -1, 0, 1, 2] : [-1, 1]) parts.push(box(1.6, .022, detail ? .122 : .34, x, .772, z + k * (detail ? .148 : .19), STEEL));
    for (const dz of [-.66, .66]) {
      for (const k of detail ? [-1, 1] : [0]) parts.push(box(1.6, .022, detail ? .122 : .28, x, .47, z + dz + k * .072, STEEL));
      obbs.push({ x, z: z + dz, hu: .8, hv: .14, ux: 1, uz: 0, maxY: .48, surface: true, seat: { faceX: 0, faceZ: Math.sign(dz), table: true, canTurn: true } });
    }
    for (const dx of [-.6, .6]) {
      parts.push(pipe([x + dx, .44, z - .78], [x + dx, .44, z + .78], .024), pipe([x + dx, .75, z - .34], [x + dx, .75, z + .34], .022));
      for (const dz of [-1, 1]) parts.push(pipe([x + dx, 0, z + dz * .54], [x + dx, .75, z + dz * .2], .027));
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

// Atlas cells as [left, top, width, height] of a 1024 by 512 sheet.
const CELLS = { sign: [0, 0, 256, 192], poster: [256, 0, 256, 256], stripes: [512, 0, 256, 128], sheet: [0, 256, 1024, 256] };
function atlas(low) {
  const half = low ? .5 : 1;
  return canvasMap(1024 * half, 512 * half, (c, random) => {
    c.scale(half, half);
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
    c.fillStyle = '#d2a526';
    c.fillRect(256, 0, 256, 256);
    // Painted leaves and food colours, with no lettering.
    const inks = ['#7a4a16', '#f1d04a', '#5d6b1e', '#a8461c', '#ecc12c'];
    for (let i = 0; i < 110; i++) {
      c.save();
      c.translate(272 + random() * 224, 16 + random() * 224);
      c.rotate(random() * 6.283);
      c.fillStyle = inks[Math.floor(random() * inks.length)];
      c.beginPath();
      c.ellipse(0, 0, 4 + random() * 14, 3 + random() * 5, 0, 0, 6.283);
      c.fill();
      c.restore();
    }
    c.strokeStyle = '#6a4a1c';
    c.lineWidth = 9;
    c.strokeRect(261, 5, 246, 246);
    for (const [r, ink] of [[36, '#efe4bc'], [30, '#3d2a1a']]) {
      c.fillStyle = ink;
      c.beginPath();
      c.arc(332, 138, r, 0, 6.283);
      c.fill();
    }
    for (let i = 0; i < 24; i++) {
      c.fillStyle = inks[i % inks.length];
      c.beginPath();
      c.ellipse(314 + random() * 36, 120 + random() * 36, 3 + random() * 6, 2 + random() * 4, random() * 3.14, 0, 6.283);
      c.fill();
    }
    for (let i = 0; i < 8; i++) {
      c.fillStyle = i % 2 ? '#7a4a22' : '#e2b73a';
      c.fillRect(512 + i * 32, 0, 32, 128);
    }
    // Pale sheet metal: faint ribs, broad grey stains, rust running from the screws and a
    // foot splashed with earth.
    c.fillStyle = '#d3d5d0';
    c.fillRect(0, 256, 1024, 256);
    for (let x = 0; x < 1024; x += 32) {
      c.fillStyle = 'rgba(110,118,116,.22)';
      c.fillRect(x, 256, 5, 256);
      c.fillStyle = 'rgba(255,255,255,.45)';
      c.fillRect(x + 5, 256, 4, 256);
    }
    const blot = (x, y, rx, ry, ink) => {
      c.fillStyle = ink;
      c.beginPath();
      c.ellipse(x, y, rx, ry, 0, 0, 6.283);
      c.fill();
    };
    for (let i = 0; i < 40; i++) blot(30 + random() * 964, 300 + random() * 160, 8 + random() * 30, 12 + random() * 34, i % 3 ? 'rgba(104,106,96,.08)' : 'rgba(245,246,240,.18)');
    for (const y of [268, 356]) for (let x = 18; x < 1024; x += 64) {
      const run = 8 + random() ** 2 * 74;
      c.fillStyle = 'rgba(146,88,44,.34)';
      c.fillRect(x - 1.5, y, 3, run * .5);
      c.fillStyle = 'rgba(146,88,44,.18)';
      c.fillRect(x - 1, y + run * .5, 2, run * .5);
      blot(x, y, 2.6, 2.6, '#6a5240');
    }
    c.fillStyle = 'rgba(128,96,64,.32)';
    c.fillRect(0, 480, 1024, 32);
    for (let i = 0; i < 150; i++) blot(8 + random() * 1008, 478 + random() * 26, 4 + random() * 12, 3 + random() * 9, 'rgba(122,88,58,.3)');
  }, 61, { repeat: false });
}
function card(g, cell) {
  const uv = g.attributes.uv, [x, y, w, h] = CELLS[cell];
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (x + uv.getX(i) * w) / 1024, 1 - (y + (1 - uv.getY(i)) * h) / 512);
  return g;
}
const flatCard = (width, height, cell) => card(new THREE.PlaneGeometry(width, height), cell);

// The pale sheet shed with its two round vents, the striped kiosk before it and the sign.
function buildings(scene, parts, detail, { obbs, lamps }) {
  const { x0, x1, z0, z1, h } = SHED, wide = x1 - x0, deep = z1 - z0, x = (x0 + x1) / 2, z = (z0 + z1) / 2;
  const sheet = (w, turn, px, pz) => card(detail ? corrugated(w, h, .25, .012) : new THREE.PlaneGeometry(w, h), 'sheet').rotateY(turn).translate(px, h / 2 + .05, pz);
  const signs = [sheet(wide, 0, x, z1), sheet(wide, Math.PI, x, z0), sheet(deep, -Math.PI / 2, x0, z), sheet(deep, Math.PI / 2, x1, z)];
  parts.push(box(wide + .24, .07, deep + .24, x, h + .08, z, '#8f9493'), box(wide + .28, .09, .03, x, h + .03, z1 + .13, '#787c79'));
  for (const px of [x0, x1]) for (const pz of [z0, z1]) parts.push(box(.08, h, .08, px, h / 2, pz, '#7b807f'));
  for (const px of [x0 + 3.05, x0 + 4.35]) {
    const sides = detail ? 16 : 8, fy = 2.8;
    parts.push(paint(new THREE.CircleGeometry(.2, sides).translate(px, fy, z1 + .025), '#202325'));
    parts.push(paint(new THREE.TorusGeometry(.21, .035, 4, sides).translate(px, fy, z1 + .035), '#e2e3de'));
    for (let k = 0; k < 4; k++) parts.push(paint(new THREE.PlaneGeometry(.06, .17).translate(0, .095, 0).rotateZ(k * 1.571 + .4).translate(px, fy, z1 + .04), '#8d9294'));
  }
  const k = KIOSK, kw = k.x1 - k.x0, kd = k.z1 - k.z0, kx = (k.x0 + k.x1) / 2, kz = (k.z0 + k.z1) / 2;
  // A barred doorway at the west end, a rail along the front and a water can by the kiosk.
  parts.push(box(.9, 2, .02, x0 + .75, 1.05, z1 + .025, '#34383a'), box(k.x0 - x0 - 1.6, .05, .05, (x0 + 1.4 + k.x0 - .2) / 2, 1, z1 + .06, '#55595b'));
  for (const px of [.45, .75, 1.05]) parts.push(box(.04, 2, .03, x0 + px, 1.05, z1 + .05, '#7d8284'));
  parts.push(tube(.14, .14, .42, k.x0 - .45, .26, z1 + .3, '#3a62a8', 10), tube(.05, .09, .08, k.x0 - .45, .51, z1 + .3, '#3a62a8', 10));
  obbs.push({ x, z: z + .2, hu: wide / 2, hv: deep / 2 + .2, ux: 1, uz: 0 });

  parts.push(box(kw, k.h, kd - .05, kx, k.h / 2 + .05, kz - .025, '#b09338'), box(kw + .1, .08, kd + .1, kx, k.h + .1, kz, '#5c4a2a'), box(kw + .04, .14, kd, kx, .12, kz, '#4a4236'));
  // The serving window with its ledge and a small black fan.
  parts.push(box(.9, .75, .02, kx + .65, 1.45, k.z1 + .02, '#20252a'), box(1, .05, .24, kx + .65, 1.06, k.z1 + .1, '#b9bcbe'));
  parts.push(tube(.16, .16, .05, 0, 0, 0, '#1a1b1d', 12).rotateX(Math.PI / 2).translate(kx + .1, 1.65, k.z1 + .06));
  obbs.push({ x: kx, z: kz, hu: kw / 2, hv: kd / 2, ux: 1, uz: 0 });
  // A glass snack case stands beside it on a steel frame.
  const gx = k.x1 + .45;
  parts.push(box(.66, .75, .5, gx, .43, k.z1 - .3, STEEL), box(.7, .8, .54, gx, 1.2, k.z1 - .3, '#9fbfc4'), box(.74, .06, .58, gx, 1.63, k.z1 - .3, '#c4c8cb'));
  for (const dx of [-.34, 0, .34]) parts.push(box(.025, .8, .02, gx + dx, 1.2, k.z1 - .02, '#d5d8da'));
  obbs.push({ x: gx, z: k.z1 - .3, hu: .37, hv: .29, ux: 1, uz: 0 });

  signs.push(
    flatCard(kw, k.h - .15, 'poster').translate(kx, k.h / 2 - .02, k.z1 + .006),
    flatCard(kw + .4, .72, 'stripes').rotateX(-1.2).translate(kx, k.h + .06, k.z1 + .33),
    flatCard(kw + .4, .2, 'stripes').translate(kx, k.h - .155, k.z1 + .665),
    flatCard(.8, .6, 'sign').rotateY(Math.PI / 2).translate(SIGN.x + .06, 2.35, SIGN.z),
  );
  const map = atlas(!detail);
  scene.add(mesh(mergeGeometries(signs), new THREE.MeshStandardMaterial({ map, color: map ? '#ffffff' : '#c6c8c3', roughness: .55, side: THREE.DoubleSide }), { name: 'chair-court-signs' }));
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
function edge(scene, parts, detail, { obbs, kerbs }) {
  const stones = [];
  for (const [x, z] of BOLLARDS) {
    parts.push(tube(.085, .15, .55, x, .325, z, '#dcdbd3', detail ? 10 : 6), tube(.17, .18, .07, x, .085, z, '#bcbab2', detail ? 10 : 6));
    if (detail) parts.push(tube(.1, .112, .08, x, .42, z, '#55585a', 10));
    obbs.push({ x, z, hu: .14, hv: .14, ux: 1, uz: 0, maxY: .62, surface: true });
  }
  for (let x = -204.5, i = 0; x < -182.4; x += 1, i++) {
    if (Math.abs(x + 193.5) < 1.6) continue;
    stones.push({ x, z: KERB_Z, yaw: 0, dark: i % 2 === 1 });
    kerbs.push({ x, z: KERB_Z, hu: .49, hv: .12, ux: 1, uz: 0, maxY: .2 });
  }
  wornKerbs(scene, stones, 'chair-court-kerbs');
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

// Old trees that fork low into smooth grey limbs. The limbs lean, kink and cross, and their
// tips carry the leaf clumps that close the canopy.
const PAIR = [PLANTERS[0].x - .1, PLANTERS[0].z];
function courtTrees() {
  const roots = [
    ...PLANTERS.flatMap((p) => p.trees.map(([dx, dz]) => ({ x: p.x + dx, z: p.z + dz }))),
    ...BARE_TREES.map(([x, z]) => ({ x, z })),
    ...RINGS.map(([x, z]) => ({ x, z })),
  ];
  return roots.map(({ x, z }, i) => {
    const random = rng(19640 + i * 7), span = (a, b) => a + random() * (b - a);
    // The two in the long planter lean across each other.
    const lean = i < 2 ? Math.atan2(PAIR[1] - z, PAIR[0] - x) + (i ? .25 : -.25) : span(0, 6.283);
    const out = i < 2 ? .75 : span(.3, .62), fork = span(1.15, 1.9);
    const top = [x + Math.cos(lean) * out, fork, z + Math.sin(lean) * out];
    const trunk = [[x, 0, z], [x + Math.cos(lean) * out * .3, fork * .52, z + Math.sin(lean) * out * .3 + span(-.08, .08)], top];
    const count = i % 4 === 1 ? 2 : 3;
    const limbs = Array.from({ length: count }, (_, k) => {
      const a = lean + k * 6.283 / count + span(-.5, .5), reach = span(2, 3.8), high = span(4.1, 5.6), kink = span(-.6, .6);
      const along = (f, up, side) => [top[0] + Math.cos(a) * reach * f - Math.sin(a) * side, fork + (high - fork) * up, top[2] + Math.sin(a) * reach * f + Math.cos(a) * side];
      return [along(0, -.06, 0), along(.2, .4, kink * .4), along(.55, .66, kink), along(1, 1, kink * .3)];
    });
    return { x, z, trunk, limbs, girth: span(.17, .23) };
  });
}

// Smooth pale bark with soft patches and thin rings.
function barkMap(low) {
  const size = low ? 128 : 256;
  return canvasMap(size, size * 2, (c, random, w, h) => {
    c.fillStyle = '#aaa69b';
    c.fillRect(0, 0, w, h);
    const tones = ['#8b867a', '#c6c3b7', '#76705f', '#b7b3a0'];
    for (let i = 0; i < 150; i++) {
      c.globalAlpha = .22 + random() * .3;
      c.fillStyle = tones[i % tones.length];
      c.beginPath();
      c.ellipse(random() * w, random() * h, w * (.02 + random() * .09), h * (.01 + random() * .05), 0, 0, 6.283);
      c.fill();
    }
    c.globalAlpha = .35;
    c.fillStyle = '#5e594c';
    for (let i = 0; i < 90; i++) c.fillRect(random() * w, random() * h, w * (.03 + random() * .1), 1.5);
    c.globalAlpha = 1;
  }, 19633);
}

function trunks(scene, detail) {
  const parts = [], sides = detail ? 9 : 5;
  for (const { trunk, limbs, girth } of courtTrees()) {
    const [foot] = trunk;
    parts.push(bent([[foot[0], -.02, foot[2]], [foot[0], .22, foot[2]], [foot[0] + (trunk[1][0] - foot[0]) * .5, .55, foot[2] + (trunk[1][2] - foot[2]) * .5]], girth * 1.75, girth, detail ? 4 : 2, sides));
    parts.push(bent(trunk, girth * 1.08, girth * .88, detail ? 7 : 3, sides));
    limbs.forEach((limb, k) => {
      parts.push(bent(limb, girth * .72, .035, detail ? 10 : 4, detail ? 7 : 4));
      if (detail) {
        // A thinner branch leaves each limb halfway and crosses toward its neighbour.
        const [, , mid, tip] = limb, a = k * 2.4 + foot[0];
        parts.push(bent([mid, [mid[0] + Math.cos(a) * .6, mid[1] + .35, mid[2] + Math.sin(a) * .6], [mid[0] + Math.cos(a) * 1.3, tip[1] + .2, mid[2] + Math.sin(a) * 1.3]], girth * .28, .02, 5, 5));
      }
    });
  }
  const map = barkMap(!detail);
  scene.add(mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ map, color: map ? '#c3bbad' : '#8f8b80', roughness: .85 }), { name: 'chair-court-trunks' }));
}

export function buildChairCourt(scene, tex, q, site) {
  const detail = q.tier !== 'low', parts = [];
  const painted = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .62, side: THREE.DoubleSide });
  const wear = wearMap(!detail);
  chairSets(scene, new THREE.MeshStandardMaterial({ map: wear, vertexColors: true, roughness: .55, side: THREE.DoubleSide }), detail, site.obbs);
  trunks(scene, detail);
  picnicTables(parts, detail, site.obbs);
  umbrella(parts, site.obbs);
  planters(scene, parts, detail, site.obbs);
  buildings(scene, parts, detail, site);
  edge(scene, parts, detail, site);
  for (const g of parts) if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  scene.add(mesh(mergeGeometries(parts), painted, { name: 'chair-court-fittings' }));
  leaves(scene, !detail);
}

// The trunks and limbs are this part's own. Each leaf clump starts on a limb, so the thin
// stems it brings stay inside the wood.
export function plantChairCourt(q) {
  const low = q?.tier === 'low', loose = [], random = rng(19634);
  const trees = courtTrees();
  const clump = ([x, y, z], size) => loose.push({ x, z, y: y - .08, s: size * (.88 + random() * .24), rot: random() * 6.283 });
  for (const { trunk, limbs } of trees) {
    for (const [, , mid, tip] of limbs) {
      clump(tip, low ? 3.1 : 2.7);
      if (!low) clump(mid, 2.1);
    }
    const [x, fork, z] = trunk[2];
    clump([x, Math.max(fork + 2.6, 4.4), z], low ? 3 : 2.5);
  }
  const trunkCircles = trees.map(({ x, z }) => ({ x, z, r: .24 }));
  const shrubs = PLANTERS.flatMap((p, i) => (low ? [-.55, .6] : [-.62, -.2, .25, .66]).map((d, k) => ({ x: p.x + d * p.r * p.sx, z: p.z + (k % 2 ? -.3 : .35) * p.r, y: .42, s: .26 + .07 * ((i + k) % 3), rot: i + k * 2 })));
  return { loose, trunks: trunkCircles, shrubs };
}
