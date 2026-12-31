import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mesh, glowAtNight } from './materials.js';
import { scatter, tinted } from './slope-foot.js';
import { canvasMap } from './roadside-textures.js';
import { rng } from './rng.js';

// Positions and sizes are estimates from night photos of December 2026 and a daytime walk film.
const BENCHES = [-177, -171.5, -166, -160.5, -155, -149.5, -144, -138.5, -133, -127.5, -122, -116.5, -114.5];
const TREES = [-174.2, -168.7, -163.2, -157.7, -152.2, -146.7, -141.2, -135.7, -130.2, -124.7, -119.2];
// Open painted drums stand between a bench and a tree, on the road side.
// The second number picks the paint: 0 red, 1 green.
const DRUMS = [[-169.95, 0], [-147.95, 1], [-125.95, 0]];
const BENCH_Z = 96.7, TREE_Z = 96.45, DRUM_Z = 96.85, SOIL = '#554232', HUMP_X = -170;

// One sheet for the whole walk, as [x, y, width, height] windows in pixels: plain grain
// that takes a vertex colour, cast concrete, two painted drums and three red slats.
const SHEET_W = 1024, SHEET_H = 512;
const GRAIN = [0, 0, 256, 256], CONCRETE = [256, 0, 256, 256], PAINTED = [[512, 0, 256, 256], [768, 0, 256, 256]];
const SLATS = [256, 336, 416].map((y) => [0, y, 1024, 80]);

// Moves the 0 to 1 texture coordinates of a part into one window of the sheet.
function windowed(g, [x, y, w, h]) {
  const uv = g.attributes.uv, fit = (v) => Math.min(1, Math.max(0, v));
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (x + 3 + fit(uv.getX(i)) * (w - 6)) / SHEET_W, 1 - (y + 3 + (1 - fit(uv.getY(i))) * (h - 6)) / SHEET_H);
  return g;
}

function sheetMap(q) {
  const scale = q.tier === 'low' ? .5 : 1;
  return canvasMap(SHEET_W * scale, SHEET_H * scale, (c, r) => {
    c.scale(scale, scale);
    const within = ([x, y, w, h], base, draw) => {
      c.save();
      c.beginPath();
      c.rect(x, y, w, h);
      c.clip();
      c.fillStyle = base;
      c.fillRect(x, y, w, h);
      // Ragged patches. `low` above 1 gathers them towards the foot of the window.
      draw((n, color, alpha, rx, ry = rx, low = 1) => {
        c.fillStyle = color;
        for (let i = 0; i < n; i++) {
          const cx = x + r() * w, cy = y + h * (1 - r() ** low);
          c.globalAlpha = alpha * (.4 + r() * .6);
          c.beginPath();
          for (let k = 0; k < 7; k++) {
            const a = k / 7 * Math.PI * 2, far = .5 + r() * .8;
            c.lineTo(cx + Math.cos(a) * rx * far, cy + Math.sin(a) * ry * far);
          }
          c.fill();
        }
      }, x, y, w, h);
      c.restore();
    };
    within(GRAIN, '#f1f1ef', (patch) => {
      patch(40, '#c9c7c0', .4, 24);
      patch(1400, '#a9a7a0', .7, 2);
      patch(500, '#ffffff', .8, 2);
    });
    // Weathered grey-brown cast concrete: pits, pale lime, rain runs and a damp foot.
    within(CONCRETE, '#847c6f', (patch) => {
      patch(22, '#7d7465', .18, 46);
      patch(16, '#999286', .18, 36);
      patch(30, '#5d5549', .18, 3, 40);
      patch(900, '#686156', .5, 1.2);
      patch(250, '#a8a193', .4, 1.2);
      patch(90, '#5c4c3a', .5, 18, 9, 3.5);
      patch(36, '#4f5436', .45, 12, 6, 4);
    });
    // Faded drum paint, scraped down to the concrete, with soil splashed up the foot.
    PAINTED.forEach((win, i) => within(win, ['#8f524b', '#58705c'][i], (patch) => {
      patch(34, ['#a8736a', '#7c8f7e'][i], .35, 9, 26);
      patch(16, ['#6f3c36', '#3f5646'][i], .35, 4, 46);
      patch(26, '#8d867a', .85, 4, 9);
      patch(90, '#9b9486', .8, 1.6, 3);
      patch(500, '#57514a', .5, 1, 1.8);
      patch(90, '#6d5a43', .55, 6, 12, 3.5);
    }));
    // Dark, dull red slats. The bottom strip of each window is the worn edge.
    SLATS.forEach((win) => within(win, '#6c322e', (patch, x, y, w, h) => {
      patch(18, '#83443c', .4, 80, 14);
      patch(12, '#4d2320', .45, 90, 11);
      for (let i = 0; i < 150; i++) {
        c.globalAlpha = .12 + r() * .22;
        c.fillStyle = i % 3 ? '#4e2320' : '#8b4f44';
        c.fillRect(x + r() * w, y + r() * h, 20 + r() * 150, 1 + r() * 1.4);
      }
      patch(24, '#8c7d70', .6, 8, 3);
      patch(40, '#a3907e', .4, 2.5, 1.5);
      const edge = y + h * .83;
      c.globalAlpha = 1;
      c.fillStyle = '#90584a';
      c.fillRect(x, edge, w, h);
      c.globalAlpha = .65;
      c.fillStyle = '#8e7a66';
      for (let i = 0; i < 90; i++) c.fillRect(x + r() * w, edge + r() * h * .17, 5 + r() * 34, 2 + r() * 8);
    }));
    c.globalAlpha = 1;
  }, 9923, { repeat: false });
}

// Gives a part one colour a vertex, over the plain grain of the sheet.
function paint(g, color) {
  const out = g.index ? g.toNonIndexed() : g;
  return windowed(tinted(out, () => color), GRAIN);
}
const box = (w, h, d, x, y, z, color) => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), color);
const tube = (from, to, r0, r1, color, sides) => {
  const a = new THREE.Vector3(...from), dir = new THREE.Vector3(...to).sub(a), g = new THREE.CylinderGeometry(r1, r0, dir.length(), sides);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize()));
  return paint(g.translate(...a.addScaledVector(dir, .5).toArray()), color);
};

// A flat ragged patch of soil or moss.
function blob(random, x, y, z, rx, rz, color, points = 11) {
  const rim = Array.from({ length: points }, (_, i) => {
    const a = i / points * Math.PI * 2, far = .65 + random() * .55;
    return new THREE.Vector2(Math.cos(a) * rx * far, Math.sin(a) * rz * far);
  });
  return paint(new THREE.ShapeGeometry(new THREE.Shape(rim)).rotateX(-Math.PI / 2).translate(x, y, z), color);
}

// A slat running along x with chamfered edges. The chamfers show the worn strip of the sheet.
function slat(length, high, deep, win) {
  const h = high / 2, d = deep / 2, c = .008, l = length / 2;
  const ring = [[c - h, -d], [h - c, -d], [h, c - d], [h, d - c], [h - c, d], [c - h, d], [-h, d - c], [-h, c - d]];
  const pos = [], uv = [];
  const add = (x, [y, z], v) => { pos.push(x, y, z); uv.push(x / length + .5, v); };
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % 8], [v0, v1] = i % 2 ? [0, .15] : [.2, 1];
    for (const [x, p, v] of [[-l, a, v0], [-l, b, v1], [l, a, v0], [l, a, v0], [-l, b, v1], [l, b, v1]]) add(x, p, v);
  });
  for (let i = 1; i < 7; i++) for (const [x, order] of [[l, [0, i, i + 1]], [-l, [0, i + 1, i]]]) for (const k of order) add(x, ring[k], .5);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(pos.map(() => 1), 3));
  g.computeVertexNormals();
  return windowed(g, win);
}

// One bench, facing +z towards the road: two cast concrete ends with a rolled head, an arm
// and an arched foot, carrying dark red slats on the seat and on a leaning back.
function benchGeometry(detail) {
  const bevel = detail ? .012 : 0, parts = [], side = new THREE.Shape();
  side.moveTo(-.34, 0);
  side.quadraticCurveTo(-.27, .2, -.3, .4);
  side.quadraticCurveTo(-.33, .65, -.43, .93);
  side.absarc(-.367, .945, .065, Math.PI, 0, true);
  side.quadraticCurveTo(-.28, .72, -.21, .62);
  side.lineTo(.27, .62);
  side.absarc(.29, .585, .038, Math.PI / 2, -Math.PI / 2, true);
  side.quadraticCurveTo(.19, .5, .25, .34);
  side.quadraticCurveTo(.28, .2, .37, .07);
  side.lineTo(.37, 0);
  side.lineTo(.17, 0);
  side.absellipse(.0, 0, .17, .15, 0, Math.PI, false);
  side.lineTo(-.34, 0);
  const gap = new THREE.Path();
  gap.moveTo(-.19, .5);
  gap.lineTo(.2, .5);
  gap.quadraticCurveTo(.17, .56, .2, .575);
  gap.lineTo(-.17, .575);
  gap.lineTo(-.19, .5);
  side.holes.push(gap);
  for (const x of [-.72, .72]) {
    let end = new THREE.ExtrudeGeometry(side, { depth: .09 - 2 * bevel, bevelEnabled: detail, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: detail ? 8 : 3 });
    end.rotateY(-Math.PI / 2).translate(x + .045 - bevel, 0, 0);
    end = end.index ? end.toNonIndexed() : end;
    const at = end.attributes.position, uv = end.attributes.uv;
    // The offset along x keeps the narrow faces of an end from smearing one column of the sheet.
    for (let i = 0; i < at.count; i++) uv.setXY(i, (at.getZ(i) + .45) / .85 + (at.getX(i) - x) * 1.3, at.getY(i) / 1.02);
    parts.push(windowed(tinted(end, () => '#ffffff'), CONCRETE));
    parts.push(slat(.5, .035, .075, SLATS[1]).rotateY(Math.PI / 2).translate(x, .65, .05));
  }
  [-.13, .04, .21].forEach((z, i) => parts.push(slat(1.43, .045, .15, SLATS[i]).translate(0, .45, z)));
  [.6, .73, .86].forEach((y, i) => {
    const lean = .3;
    parts.push(slat(1.43, .11, .035, SLATS[(i + 2) % 3]).rotateX(-lean).translate(0, y, -.23 - (y - .55) * lean));
  });
  return mergeGeometries(parts);
}

// Two rough concrete rings, one on the other, hollow, with soil and dead leaves inside.
function drum(parts, random, x, green, detail) {
  [0, .285].forEach((base, ring) => {
    const profile = [[.446, 0], [.462, .016], [.462, .258], [.448, .274], [.394, .274], [.382, .262], [.382, 0]].map(([r, y]) => new THREE.Vector2(r, y));
    const g = new THREE.LatheGeometry(profile, detail ? 26 : 12).toNonIndexed(), at = g.attributes.position, uv = g.attributes.uv;
    // The lathe writes six vertices a face, one segment of the profile after another.
    const face = (i) => Math.floor(i / 6) % (profile.length - 1);
    const colors = [];
    for (let i = 0; i < at.count; i++) {
      const px = at.getX(i), py = at.getY(i), pz = at.getZ(i), turn = Math.atan2(px, pz);
      const rough = 1 + .013 * Math.sin(turn * 7 + py * 31 + ring) + .009 * Math.sin(turn * 17 - py * 13);
      at.setXYZ(i, px * rough, py + .006 * Math.sin(turn * 11 + ring * 2) * (py > .2), pz * rough);
      const outer = face(i) < 3;
      uv.setXY(i, outer ? uv.getX(i) : (turn / Math.PI + 1) % 1, outer ? (base + py) / .56 : .45 + py);
      colors.push(...(outer ? [1, 1, 1] : face(i) < 5 ? [.92, .92, .9] : [.42, .4, .36]));
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    // The outer faces take the paint, the rim and the inside bare concrete.
    for (let i = 0; i < at.count; i += 6) {
      const win = face(i) < 3 ? PAINTED[green] : CONCRETE;
      for (let k = i; k < i + 6; k++) {
        uv.setXY(k, (win[0] + 3 + uv.getX(k) * (win[2] - 6)) / SHEET_W, 1 - (win[1] + 3 + (1 - Math.min(1, uv.getY(k))) * (win[3] - 6)) / SHEET_H);
      }
    }
    g.computeVertexNormals();
    parts.push(g.rotateY(random() * 6.3).translate(x + (ring ? .014 : 0), .05 + base, DRUM_Z - (ring ? .008 : 0)));
  });
  parts.push(blob(random, x, .17, DRUM_Z, .34, .34, SOIL));
  if (detail) for (let i = 0; i < 16; i++) {
    const a = random() * 6.3, r = random() * .28;
    const leaf = new THREE.CircleGeometry(.035 + random() * .025, 4).scale(1, .45, 1).rotateX(-Math.PI / 2 + (random() - .5) * .5).rotateY(a);
    parts.push(paint(leaf.translate(x + Math.cos(a) * r, .182 + random() * .02, DRUM_Z + Math.sin(a) * r), i % 3 ? '#8c713f' : '#5f6b35'));
  }
}

// The worn speed hump: a rounded back, broken into short lengths, with ragged ends and only
// flecks of the old yellow left under the dust.
function hump(random, detail) {
  const profile = [[-.25, 0], [-.2, .036], [-.11, .064], [0, .075], [.11, .064], [.2, .036], [.25, 0]];
  const pos = [], colors = [], color = new THREE.Color();
  const from = 98.45, to = 105.75, step = detail ? .146 : .365, n = Math.round((to - from) / step);
  let worn = 0;
  const rows = Array.from({ length: n + 1 }, (_, i) => {
    if (i % (detail ? 5 : 2) === 0) worn = random();
    const broken = i === 0 || i === n ? .12 : i < 3 || i > n - 3 ? .45 + random() * .3 : .86 + random() * .18;
    const joint = detail && i % 5 === 0 ? .6 : 1;
    return { z: from + i * step, broken: broken * joint, shift: (random() - .5) * .03, worn };
  });
  for (let i = 0; i < n; i++) for (let k = 0; k + 1 < profile.length; k++) {
    const a = rows[i], b = rows[i + 1], paintLeft = a.worn > .55 && random() < .5;
    color.set(paintLeft ? (random() < .5 ? '#ab9a68' : '#96906f') : ['#5b5852', '#6d6a62', '#7e786b'][Math.floor(random() * 3)]);
    for (const [row, j] of [[a, k], [b, k], [a, k + 1], [a, k + 1], [b, k], [b, k + 1]]) {
      const [x, y] = profile[j];
      pos.push(HUMP_X + x * (.8 + .2 * row.broken) + row.shift, .038 + y * row.broken, row.z);
      colors.push(color.r, color.g, color.b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(pos.filter((_, i) => i % 3 !== 2), 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return windowed(g, GRAIN);
}

function lampPost(parts, lights, x, detail) {
  const z = 93.05, steel = '#8d9089', sides = detail ? 10 : 6;
  parts.push(tube([x, 0, z], [x, 6.7, z], .1, .055, steel, sides), tube([x, 0, z], [x, .55, z], .14, .12, '#5d605b', sides));
  for (const s of [-1, 1]) {
    parts.push(tube([x, 6.55, z], [x + s * .3, 6.95, z], .035, .03, steel, 6), tube([x + s * .3, 6.95, z], [x + s * .65, 7.02, z], .03, .03, steel, 6));
    parts.push(box(.42, .09, .22, x + s * .82, 7.03, z, '#60635f'));
    lights.push(box(.34, .03, .17, x + s * .82, 6.97, z, '#f6f1e2'));
  }
}

export function buildBenchWalk(scene, tex, q, { obbs, kerbs, lamps }) {
  const parts = [], lights = [], detail = q.tier !== 'low', random = rng(9917);

  const map = sheetMap(q), surface = () => new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: .82 });
  const benches = new THREE.InstancedMesh(benchGeometry(detail), surface(), BENCHES.length);
  // Each bench has faded its own way and sits a little off true.
  const age = rng(9931), spot = new THREE.Object3D();
  BENCHES.forEach((x, i) => {
    spot.position.set(x, .05, BENCH_Z + (age() - .5) * .03);
    spot.rotation.y = (age() - .5) * .045;
    spot.updateMatrix();
    benches.setMatrixAt(i, spot.matrix);
    const tone = .78 + age() * .34, dust = (age() - .5) * .12;
    benches.setColorAt(i, new THREE.Color().setRGB(tone * (1 + dust), tone, tone * (1 - dust)));
    // Soil and damp under each bench, darkest at the feet.
    parts.push(blob(age, x, .061, BENCH_Z, .82, .4, '#6b5f50', 17));
    obbs.push({ x, z: BENCH_Z, hu: .78, hv: .34, ux: 1, uz: 0, maxY: .52, surface: true, seat: { faceX: 0, faceZ: 1, frontOnly: true } });
  });
  benches.name = 'bench-walk-benches';
  benches.castShadow = benches.receiveShadow = true;
  scene.add(benches);

  for (let x = -179.5; x < -112; x += 1) {
    parts.push(box(.97, .18, .22, x, .09 - random() * .012, 92.4, random() < .5 ? '#6f6d66' : '#7b7971'));
    kerbs.push({ x, z: 92.4, hu: .49, hv: .11, ux: 1, uz: 0, maxY: .18 });
  }
  // Bare earth between the pavers and the road kerb.
  parts.push(box(68, .02, .7, -146, .045, 97.75, '#6a543f'));
  // Soil and moss gathered against the kerb and along the road edge of the pavers.
  for (let x = -179.6; x < -112.4; x += detail ? .62 : 1.9) {
    parts.push(blob(random, x, .062 + random() * .002, 92.58, .45, .07 + random() * .1, random() < .45 ? '#56613a' : '#6b5640', 8));
    if (detail && random() < .6) parts.push(blob(random, x + .3, .062, 97.36, .4, .05 + random() * .09, '#6a543f', 8));
  }
  for (const x of TREES) {
    parts.push(box(.82, .02, .82, x, .056, TREE_Z, SOIL));
    // Edge stones laid a little askew, two to a side.
    for (const s of [-1, 1]) for (const half of [-1, 1]) for (const [w, d, dx, dz] of [[.47, .075, half * .24, s * .445], [.075, .4, s * .445, half * .205]]) {
      const g = new THREE.BoxGeometry(w, .07, d).rotateY((random() - .5) * .08).rotateZ((random() - .5) * .05);
      parts.push(paint(g.translate(x + dx, .062 + random() * .014, TREE_Z + dz + (random() - .5) * .02), random() < .2 ? '#6f7355' : random() < .5 ? '#8b877d' : '#77736a'));
    }
    // Soil that has washed over the stones and onto the pavers.
    parts.push(blob(random, x, .061, TREE_Z - .06, .74, .66, '#775d42', 17));
    for (let i = 0; i < (detail ? 2 : 0); i++) {
      const a = random() * 6.3;
      parts.push(blob(random, x + Math.cos(a) * .52, .064 + i * .001, TREE_Z + Math.sin(a) * .44, .24 + random() * .24, .15 + random() * .17, i ? '#604a36' : SOIL, 9));
    }
    if (detail) parts.push(blob(random, x + (random() - .5) * .6, .101, TREE_Z + (random() < .5 ? -.43 : .43), .17, .09, SOIL, 9));
  }
  for (const [x, green] of DRUMS) {
    drum(parts, random, x, green, detail);
    obbs.push({ x, z: DRUM_Z, hu: .44, hv: .44, ux: 1, uz: 0, maxY: .63 });
  }
  for (const x of [-175, -150, -125]) {
    lampPost(parts, lights, x, detail);
    obbs.push({ x, z: 93.05, hu: .1, hv: .1, ux: 1, uz: 0 });
    lamps.push({ x, y: 6.8, z: 93.05, kind: 'street' });
  }
  for (const x of [-172, -155]) lamps.push({ x, y: 2.9, z: 112, kind: 'street' });
  // Speed hump across the road, in line with the white cabinet of the food stalls.
  parts.push(hump(random, detail));
  kerbs.push({ x: HUMP_X, z: 102.1, hu: .225, hv: 3.7, ux: 1, uz: 0, maxY: .105 });
  // Paper cups left by the seats.
  if (detail) for (const [x, z] of [[-170.4, 95.9], [-154.1, 96.1], [-143.2, 95.6], [-126.6, 96]]) {
    parts.push(paint(new THREE.CylinderGeometry(.036, .026, .095, 8).translate(x, .1, z), '#e6e2d8'));
  }
  // The paving is drawn with a depth offset. Soil and litter lying on it need a larger one.
  const onPaving = (material, by) => Object.assign(material, { polygonOffset: true, polygonOffsetFactor: by, polygonOffsetUnits: by });
  scene.add(mesh(mergeGeometries(parts), onPaving(surface(), -5), { name: 'bench-walk-parts' }));
  scene.add(mesh(mergeGeometries(lights), glowAtNight(new THREE.MeshStandardMaterial({ vertexColors: true, emissive: '#fff0ce' }), 2), { name: 'bench-walk-lights', cast: false }));

  // One pointed leaf, 9 cm long, for the litter on the pavers.
  const leaf = new THREE.BufferGeometry();
  leaf.setAttribute('position', new THREE.Float32BufferAttribute([-.045, 0, 0, 0, 0, .022, .045, .008, 0, -.045, 0, 0, .045, .008, 0, 0, 0, -.022], 3));
  leaf.computeVertexNormals();
  const fallen = detail ? 1600 : 220, dry = ['#8c713f', '#6b5638', '#a58a52', '#77683a', '#5f6b35'];
  scatter(scene, 'bench-walk-leaves', leaf, onPaving(new THREE.MeshStandardMaterial({ roughness: .9, side: THREE.DoubleSide }), -6), fallen, (i) => {
    // Most gather round the tree pits and against the kerb.
    const near = i % 3;
    const x = near === 0 ? TREES[i % TREES.length] + (random() - .5) * 1.9 : -179 + random() * 66;
    const z = near === 0 ? TREE_Z - .9 + random() * 1.6 : near === 1 ? 92.53 + random() ** 3 * .8 : 93 + random() * 5;
    return { x, z, y: .067, scale: .6 + random() * .5, tilt: (random() - .5) * .25, color: dry[Math.floor(random() * dry.length)] };
  });
}

export function plantBenchWalk() {
  const trees = TREES.map((x, i) => ({ x, z: TREE_Z, s: 1.05, rot: i * 1.7 }));
  return { trees, trunks: trees.map(({ x, z }) => ({ x, z, r: .24 })) };
}
