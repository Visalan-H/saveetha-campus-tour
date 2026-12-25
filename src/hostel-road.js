import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MeshBuilder, box } from './geometry.js';
import { concreteMaterial, mesh } from './materials.js';
import { canvasMap } from './roadside-textures.js';
import { paneWindows } from './window-depth.js';
import { standLevel } from './terrain.js';
import { rng } from './rng.js';
import { CONTEXT, HOSTEL_ROAD, hostelRoadPoint } from './site.js';

// The road that climbs from the hostels to the college: the pink hostel front and
// a pierced block wall on the west, a planted bed and a stained compound wall on the
// east, and the power pylon behind it. All from one 2023 video (QpLCxJm3eoY, 77 to
// 80 s). Sizes are estimated from the people in it.
const R = HOSTEL_ROAD;
const HEADING = Math.atan2(R.a.x - R.b.x, R.a.z - R.b.z);
// Road axes: x runs east across the road and z runs back down it.
const lay = (g) => g.rotateY(HEADING).translate(R.a.x, 0, R.a.z);
const block = (w0, w1, y0, y1, s0, s1) => new THREE.BoxGeometry(w1 - w0, y1 - y0, s1 - s0).translate((w0 + w1) / 2, (y0 + y1) / 2, -(s0 + s1) / 2);
const solid = (w0, w1, y0, y1, s0, s1, su = 3) => box(new MeshBuilder(), w0, w1, y0, y1, -s1, -s0, { su }).build();

// Keeps one bay of wall level where the ground climbs, like the steps in its base.
function levelAt(g, p) {
  standLevel(g.attributes.position.array, [[p.x, p.z]]);
  return g;
}

function zone(s0, s1, w0, w1, maxY) {
  const c = hostelRoadPoint((s0 + s1) / 2, (w0 + w1) / 2);
  return { ...c, hu: (w1 - w0) / 2, hv: (s1 - s0) / 2, ux: Math.cos(HEADING), uz: -Math.sin(HEADING), ...(maxY && { maxY }) };
}

// Fine grain for close views: the plaster photograph, multiplied over the drawn stains
// and used as relief. `metres` is the size of one tile.
export function grained(material, tex, metres, { depth = 1.6, contrast = 2 } = {}) {
  material.bumpMap = tex.concrete?.bump?.clone() ?? null;
  material.bumpScale = depth;
  if (material.bumpMap) material.bumpMap.repeat.set(1 / metres[0], 1 / metres[1]);
  material.userData.plasterGrain = true;
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (sh, renderer) => {
    before?.call(material, sh, renderer);
    sh.uniforms.uGrainContrast = { value: Number(contrast.toFixed(2)) };
    // Two sizes of the same photograph hide its repeat.
    sh.fragmentShader = 'uniform float uGrainContrast;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      #ifdef PHOTO_GRAIN
        vec3 grain = texture2D(bumpMap, vBumpMapUv).rgb * texture2D(bumpMap, mat2(.31, .06, -.06, .31) * vBumpMapUv + .37).rgb;
        diffuseColor.rgb *= pow(clamp(grain / vec3(.856, .835, .775), 0., 1.6), vec3(uGrainContrast));
      #endif`);
  };
  material.customProgramCacheKey = () => 'plaster-grain';
  return material;
}

// Browsers dither every gradient with the same dots, and hundreds of layered gradients
// add up to a woven pattern. So each stain is one gradient, drawn once and stamped.
const stamps = new Map();
function stamp(shape, color) {
  const key = shape + color;
  if (!stamps.has(key)) {
    const canvas = document.createElement('canvas'), n = canvas.width = canvas.height = 128, c = canvas.getContext('2d');
    const g = shape === 'spot' ? c.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2) : c.createLinearGradient(0, 0, 0, n);
    g.addColorStop(0, `rgb(${color})`);
    g.addColorStop(1, `rgba(${color},0)`);
    c.fillStyle = g;
    c.fillRect(0, 0, n, n);
    stamps.set(key, canvas);
  }
  return stamps.get(key);
}
const press = (c, shape, color, alpha, x, y, w, h) => {
  c.globalAlpha = alpha;
  c.drawImage(stamp(shape, color), x, y, w, h);
  c.globalAlpha = 1;
};
export const soft = (c, x, y, rx, ry, color, alpha) => press(c, 'spot', color, alpha, x - rx, y - ry, rx * 2, ry * 2);
const crack = (c, r, x, y, steps, dx, dy, width, alpha) => {
  c.strokeStyle = `rgba(38,34,30,${alpha})`;
  c.lineWidth = width;
  c.beginPath();
  c.moveTo(x, y);
  for (let i = 0; i < steps; i++) c.lineTo(x += dx + (r() - .5) * 9, y += dy + (r() - .5) * 9);
  c.stroke();
};

// The whole road in one drawing, so no stain repeats: grey brushed concrete, thin saw
// cuts, wheel paths, damp and dust along both edges, and a hand-painted line.
export function roadSurface(q, width, length, { line = true } = {}) {
  const W = q.tier === 'low' ? 512 : 1024, H = W * 4, across = W / width, along = H / length;
  return canvasMap(W, H, (c, r, w, h) => {
    c.fillStyle = '#8b8170';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 520; i++) soft(c, r() * w, r() * h, w * (.06 + r() * .2), w * (.1 + r() * .6), i % 2 ? '66,61,54' : '180,168,146', .03 + r() * .055);
    // The brush that finished the wet concrete ran along the road.
    for (let i = 0; i < 2600; i++) {
      c.fillStyle = i % 2 ? 'rgba(50,48,46,.05)' : 'rgba(206,198,182,.055)';
      c.fillRect(r() * w, r() * h, 1 + r() * 3, 40 + r() * 260);
    }
    for (const lane of [.3, .5, .72, .9]) for (let i = 0; i < 40; i++) soft(c, w * (lane + (r() - .5) * .05), r() * h, w * (.03 + r() * .05), w * (.8 + r() * 1.6), '48,44,40', .022);
    // Repairs and spills.
    for (let i = 0; i < 9; i++) {
      c.fillStyle = i % 2 ? 'rgba(60,57,53,.2)' : 'rgba(172,164,150,.2)';
      c.fillRect(r() * w * .8, r() * h, w * (.06 + r() * .16), w * (.08 + r() * .26));
    }
    for (let i = 0; i < 26; i++) soft(c, r() * w, r() * h, w * (.004 + r() * .012), w * (.004 + r() * .02), '30,27,24', .3);
    for (let i = 0; i < 1500; i++) {
      c.fillStyle = i % 3 ? 'rgba(40,37,33,.35)' : 'rgba(214,206,190,.4)';
      c.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2);
    }
    // Saw cuts, with dirt beside them and a few cracks that start there.
    const seam = w * .57;
    c.fillStyle = 'rgba(48,44,40,.2)';
    c.fillRect(seam - 5, 0, 11, h);
    c.fillStyle = 'rgba(40,36,32,.6)';
    c.fillRect(seam, 0, 2, h);
    for (let m = 3.2; m < length; m += 7.3) {
      const y = m * along;
      c.fillStyle = 'rgba(48,44,40,.16)';
      c.fillRect(0, y - 3, w, 8);
      c.fillStyle = `rgba(30,27,24,${.3 + r() * .3})`;
      c.fillRect(0, y, w, 1.6);
      crack(c, r, seam, y, 14 + r() * 22, (r() - .5) * 14, 5, 1.1, .5);
    }
    // Dust and washed soil gather along the wall and the kerb.
    for (let i = 0; i < 900; i++) {
      const side = i % 2, reach = w * (.015 + r() * .07);
      soft(c, side ? w - r() * reach : r() * reach, r() * h, reach, reach * (1 + r() * 4), i % 5 ? '126,114,96' : '58,50,42', .15);
    }
    // Tyres and feet have worn the yellow line down to the concrete in places.
    const x0 = .4 * across, thick = .15 * across;
    for (let y = 0; line && y < h; y += 2) {
      const worn = .5 + .3 * Math.sin(y * .011) + .2 * Math.sin(y * .047 + 1);
      for (let k = 0; k < 6; k++) if (r() < .62 + worn * .38) {
        c.fillStyle = `rgba(${196 + r() * 20},${144 + r() * 18},${52 + r() * 20},.85)`;
        c.fillRect(x0 + k * thick / 6 + Math.sin(y * .006) * 2, y, thick / 6 + .5, 2);
      }
    }
  }, 733, { repeat: false });
}

function surface(scene, tex, q) {
  const { west, east } = R.edge, width = east - west, length = R.to - R.from, g = new THREE.PlaneGeometry(width, length).rotateX(-Math.PI / 2);
  g.translate((west + east) / 2, .036, -(R.from + R.to) / 2);
  const material = grained(new THREE.MeshStandardMaterial({ map: roadSurface(q, width, length), roughness: .94, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -10 }), tex, [2.4 / width, 2.4 / length], { depth: .15 });
  scene.add(mesh(lay(g), material, { name: 'hostel-road', cast: false }));
  // A concrete cover sunk in a rough frame.
  const lid = (w0, w1, s0, s1, y) => new THREE.BoxGeometry(w1 - w0, .014, s1 - s0).translate((w0 + w1) / 2, y, -(s0 + s1) / 2);
  const cover = mergeGeometries([lid(.66, 1.56, 52.6, 53.4, .038), lid(.72, 1.5, 52.66, 53.34, .043)]);
  scene.add(mesh(lay(cover), grained(new THREE.MeshStandardMaterial({ color: '#6b665d', roughness: .95 }), tex, [.6, .6], { contrast: 3 }), { name: 'hostel-road-manhole', cast: false }));
}

// Loose things on the ground, each with its own turn. `place(i)` gives where and how big.
export function strew(scene, random, name, geometry, material, count, place) {
  const up = new THREE.Vector3(0, 1, 0), at = new THREE.Matrix4(), turn = new THREE.Quaternion(), tilt = new THREE.Quaternion(), size = new THREE.Vector3(), spot = new THREE.Vector3();
  const m = new THREE.InstancedMesh(geometry, material, count);
  for (let i = 0; i < count; i++) {
    const { x, z, y, scale, lean = 0, color } = place(i);
    turn.setFromAxisAngle(up, random() * 6.283).multiply(tilt.setFromAxisAngle(size.set(1, 0, 0), lean));
    m.setMatrixAt(i, at.compose(spot.set(x, y, z), turn, size.set(...scale)));
    m.setColorAt(i, new THREE.Color(color));
  }
  m.receiveShadow = true;
  m.name = name;
  scene.add(m);
  return m;
}

export function dryLeaf() {
  const leaf = new THREE.PlaneGeometry(.075, .034, 2, 1).rotateX(-Math.PI / 2);
  leaf.attributes.position.setY(1, .012);
  leaf.attributes.position.setY(4, .012);
  leaf.computeVertexNormals();
  return leaf;
}
export const LEAF_TONES = ['#8a6a3a', '#6e4f2c', '#a58845', '#59452c', '#7c7440'];

// Dry leaves, grit and a few loose blocks along the wall and the kerb.
function litter(scene, tex, q) {
  const random = rng(8841);
  const scatter = (name, geometry, material, count, place) => strew(scene, random, name, geometry, material, count, (i) => {
    const { s, w, ...rest } = place(i);
    return { ...hostelRoadPoint(s, w), ...rest };
  });
  const { west, east } = R.edge, share = q.tier === 'low' ? .35 : 1;
  // Most of it lies within a hand of the edge.
  const edge = () => { const near = random() ** 2.6 * 1.3; return random() < .5 ? west + .06 + near : east - .05 - near; };
  scatter('hostel-road-leaves', dryLeaf(), new THREE.MeshStandardMaterial({ roughness: .9, side: THREE.DoubleSide }), Math.round(900 * share), () => {
    const k = .6 + random() * .9;
    return { s: R.from + random() * (R.to - R.from), w: random() < .8 ? edge() : west + random() * (east - west), y: .046, scale: [k, k, k], lean: (random() - .5) * .3, color: LEAF_TONES[Math.floor(random() * 5)] };
  });
  scatter('hostel-road-grit', new THREE.DodecahedronGeometry(.016, 0), new THREE.MeshStandardMaterial({ roughness: 1 }), Math.round(700 * share), () => {
    const k = .4 + random() ** 3 * 2.2;
    return { s: R.from + random() * (R.to - R.from), w: edge(), y: .042, scale: [k, k * .7, k], color: ['#8d8474', '#6f675b', '#a79a84'][Math.floor(random() * 3)] };
  });
  // The video shows broken blocks at a step in the wall base.
  const blocks = [[61.2, .3, 0], [61.65, .36, .3], [61.4, .28, 1], [62.3, .5, .6], [69.4, .24, 1.2]];
  const rubble = scatter('hostel-road-blocks', new THREE.BoxGeometry(.4, .19, .2), grained(new THREE.MeshStandardMaterial({ roughness: 1 }), tex, [.7, .7], { contrast: 3 }), blocks.length, (i) => {
    const [s, w, lean] = blocks[i], k = i === 2 ? .7 : 1;
    return { s, w: west + w, y: i === 2 ? .3 : .12, scale: [k, k, k], lean: lean * .2, color: i % 2 ? '#a2978a' : '#b3aa9b' };
  });
  rubble.castShadow = true;
}

// Raw cement posts, a white base that steps up the climb, and cast panels with rows of
// small square holes, one level bay at a time.
function screenWall(plaster, blocks, posts, obbs) {
  const [from, to] = R.screen, bays = Math.round((to - from) / 2.4), bay = (to - from) / bays, face = R.edge.west - .1;
  for (let i = 0; i <= bays; i++) {
    const s = from + i * bay, first = i === 0, mid = hostelRoadPoint(s, face), half = first ? .3 : .17;
    posts.push(levelAt(lay(solid(face - half * 2, face + .03, -.5, first ? 3.2 : 2.85, s - half, s + half, 2)), mid));
    if (i === bays) break;
    const s0 = s + half, s1 = s + bay - .17, at = hostelRoadPoint((s0 + s1) / 2, face), level = (g) => levelAt(lay(g), at);
    plaster.push(level(solid(face - .3, face - .01, -.9, .78, s0, s1, 2)));
    const cols = 11, rows = 16, top = 2.62, x0 = face - .2, x1 = face - .07, pitch = (top - .78) / rows, web = .05;
    const parts = [];
    for (let k = 0; k <= cols; k++) { const c = s0 + (s1 - s0) * k / cols; parts.push(block(x0, x1 - .006, .78, top, c - web / 2, c + web / 2)); }
    // Each course is a separate casting, so a dark joint shows between two courses.
    for (let k = 0; k < rows; k++) {
      const y = .78 + pitch * k;
      parts.push(block(x0 + .004, x1, y + .004, y + .026, s0, s1), block(x0 + .004, x1, y + pitch - .026, y + pitch - .004, s0, s1));
    }
    blocks.push(level(mergeGeometries(parts)));
  }
  obbs.push(zone(from - .3, to + .17, face - .4, face, 2.85));
  // Plain wall end at the top of the climb.
  plaster.push(lay(solid(face - .3, face, -.5, 2.5, to + 1.2, R.end, 2)));
  obbs.push(zone(to + 1.2, R.end, face - .3, face, 2.5));
}

function lowWestSide(plaster, obbs) {
  const face = R.edge.west - .1, [from, to] = R.parapet;
  plaster.push(lay(solid(face - .28, face, -.4, .48, from, to, 2)));
  obbs.push(zone(from, to, face - .28, face, .48));
  // Concrete box for cables or valves, with a loose lid.
  plaster.push(levelAt(lay(solid(face - 1.5, face + .1, -.4, .72, R.box - .85, R.box + .85, 2)), hostelRoadPoint(R.box, face)));
  plaster.push(levelAt(lay(solid(face - 1.15, face - .25, .72, .79, R.box - .5, R.box + .5, 2)), hostelRoadPoint(R.box, face)));
  obbs.push(zone(R.box - .85, R.box + .85, face - 1.5, face + .1, .79));
  // Solid plastered base below the overhanging bay of the grey block.
  plaster.push(levelAt(lay(solid(face - .5, face, -.5, 2.2, 46.4, R.screen[0] - .26, 2)), hostelRoadPoint(48, face)));
  obbs.push(zone(46.4, R.screen[0] - .26, face - .5, face, 2.2));
}

// Pink-cream plaster on a wall of panels, drawn at full length. Rain has washed dirt
// down from the coping, and brown damp stands in the lower half of many panels.
const PANEL = 3.05;
export function compoundPlaster(q, length, height) {
  const W = q.tier === 'low' ? 2048 : 4096, H = W / 8, metre = W / length;
  return canvasMap(W, H, (c, r, w, h) => {
    c.fillStyle = '#e6cdac';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 500; i++) soft(c, r() * w, r() * h, h * (.08 + r() * .3), h * (.12 + r() * .45), i % 2 ? '172,134,102' : '244,224,198', .1 + r() * .1);
    for (let k = 0; k * PANEL < length; k++) {
      const x = k * PANEL * metre, wide = PANEL * metre, tone = r();
      c.fillStyle = tone < .5 ? `rgba(120,86,66,${.04 + tone * .16})` : `rgba(240,216,194,${(tone - .5) * .22})`;
      c.fillRect(x, 0, wide, h);
      // Damp climbs in tongues, so each stain is many narrow strokes.
      if (r() < .75) for (let i = 0, middle = x + wide * (.25 + r() * .5); i < 46; i++) {
        const y = h * (.36 + r() * .2), tall = h * (.12 + r() * .3);
        soft(c, middle + (r() - .5) * wide * .7, y + tall / 2, metre * (.03 + r() * .09), tall / 2, i % 3 ? '150,98,62' : '118,84,60', .15);
      }
    }
    for (let i = 0; i < 1500; i++) {
      const dark = i % 5;
      press(c, 'run', dark ? '96,76,64' : '246,230,214', dark ? .12 : .24, r() * w, 0, 1 + r() ** 2 * 9, h * (.08 + r() ** 2 * .85));
    }
    // Splashed soil and black algae above the planting.
    const foot = c.createLinearGradient(0, h * .72, 0, h);
    foot.addColorStop(0, 'rgba(84,62,44,0)');
    foot.addColorStop(1, 'rgba(84,62,46,.42)');
    c.fillStyle = foot;
    c.fillRect(0, h * .72, w, h);
    for (let i = 0; i < 700; i++) soft(c, r() * w, h * (.8 + r() * .22), metre * (.05 + r() * .3), h * (.02 + r() * .1), i % 3 ? '58,46,34' : '44,48,34', .24);
    for (let i = 0; i < 26; i++) crack(c, r, r() * w, h * r() * .7, 18 + r() * 26, (r() - .5) * 4, 7, 1.2, .4);
  }, 907, { repeat: false });
}

function eastSide(scene, tex, q, obbs, kerbs) {
  const { side, from, to, height } = R.wall, [bed0, bed1] = R.bed, wall = new MeshBuilder(), length = to - from;
  box(wall, side, side + .24, -.4, height, -to, -from, { faces: 'tnsew' });
  const g = wall.build(), { uv, position, normal } = g.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, Math.abs(normal.getX(i)) > .5 ? (-position.getZ(i) - from) / length : .002, position.getY(i) / height);
  scene.add(mesh(lay(g), grained(new THREE.MeshStandardMaterial({ map: compoundPlaster(q, length, height), color: new THREE.Color().setScalar(1.5), roughness: .96 }), tex, [2.8 / length, 2.8 / height], { depth: .5, contrast: 1.8 }), { name: 'hostel-road-wall' }));
  obbs.push(zone(from, to, side - .04, side + .24, height));
  // Bare cement piers, and a rough mortar cap laid by hand.
  const uneven = rng(5150), cement = [];
  for (let s = from; s <= to - .1; s += PANEL) cement.push(solid(side - .05, side + .02, -.4, height + .02, s, Math.min(to, s + .3), 2));
  for (let s = from; s < to - .01; s += .42) {
    const a = uneven() * .05, e = uneven() * .06, rise = .035 + uneven() * .05;
    cement.push(solid(side - .03 - a, side + .26 + e, height - .02 - uneven() * .05, height + rise, s, Math.min(to, s + .43), 2));
  }
  scene.add(mesh(lay(mergeGeometries(cement)), concreteMaterial(tex, '#ffeede', { paint: true, bumpScale: .16 }), { name: 'hostel-road-cement' }));

  // Two pale pipes on brackets along the foot of the wall.
  const pipes = [], pipe = (w, y, r, s0, s1) => new THREE.CylinderGeometry(r, r, s1 - s0, 8).rotateX(Math.PI / 2).translate(w, y, -(s0 + s1) / 2);
  pipes.push(pipe(side - .16, .46, .055, from + 1, 71), pipe(side - .12, .74, .04, from + 1, 66.5));
  for (let s = from + 2; s < 71; s += 3.2) pipes.push(block(side - .22, side, .38, .41, s - .02, s + .02), block(side - .2, side - .16, .03, .4, s - .02, s + .02));
  pipes.push(new THREE.CylinderGeometry(.055, .055, .9, 8).translate(side - .16, .9, -71), new THREE.CylinderGeometry(.04, .04, .56, 8).translate(side - .12, 1.02, -66.5));
  scene.add(mesh(lay(mergeGeometries(pipes.map((p) => p.toNonIndexed()))), grained(new THREE.MeshStandardMaterial({ color: '#c9ac98', roughness: .75 }), tex, [.5, .5], { contrast: 3 }), { name: 'hostel-road-pipes' }));

  // The kerb is plain cream at the bottom and striped higher up. Each stone sits a
  // little off its neighbours, and the paint has chipped along the edges.
  const stones = [], plain = 57, hand = rng(2207);
  for (let s = from; s < to - .01; s += .5) stones.push([s, s < plain ? '#b9a78f' : Math.round(s * 2) % 2 ? '#262421' : '#c98d1f']);
  const kerb = new THREE.InstancedMesh(new THREE.BoxGeometry(.24, .46, .492), grained(new THREE.MeshStandardMaterial({ map: chippedPaint(), roughness: .9 }), tex, [1, 1], { contrast: 2.6 }), stones.length);
  const matrix = new THREE.Matrix4(), turn = new THREE.Quaternion(), axis = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
  stones.forEach(([s, color], i) => {
    const p = hostelRoadPoint(s + .25, (R.edge.east + bed0) / 2 + (hand() - .5) * .016), shade = .82 + hand() * .3;
    turn.setFromAxisAngle(axis, HEADING + (hand() - .5) * .03);
    kerb.setMatrixAt(i, matrix.compose(new THREE.Vector3(p.x, .1 + (hand() - .5) * .014, p.z), turn, one));
    kerb.setColorAt(i, new THREE.Color(color).multiplyScalar(shade));
  });
  kerb.receiveShadow = kerb.castShadow = true;
  kerb.name = 'hostel-road-kerb';
  scene.add(kerb);
  for (let s = from; s < to; s += 5) kerbs.push(zone(s, Math.min(to, s + 5), R.edge.east, bed0, .33));

  // Dense dark ground cover, mounded between the kerb and the wall.
  const n = 4, rows = Math.ceil(length / .5), random = rng(617), cover = new THREE.PlaneGeometry(bed1 - bed0, length, n, rows).rotateX(-Math.PI / 2);
  cover.translate((bed0 + bed1) / 2, 0, -(from + to) / 2);
  const at = cover.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const across = i % (n + 1) / n;
    at.setY(i, .14 + .16 * Math.sin(Math.PI * Math.min(1, across * 1.15)) + random() * .07);
  }
  cover.computeVertexNormals();
  for (let i = 0; i < at.count; i++) cover.attributes.uv.setXY(i, at.getX(i) / 1.4, at.getZ(i) / 1.4);
  scene.add(mesh(lay(cover), new THREE.MeshStandardMaterial({ map: tex.grass, color: q.tier === 'low' ? '#6b8042' : '#1c2614', roughness: 1, envMapIntensity: .4 }), { name: 'hostel-road-bed', cast: false }));
  // A thick mat of narrow leaves, dark inside and lighter at the tips.
  const leaves = q.tier === 'high' ? 34 : q.tier === 'mid' ? 22 : 12, points = [], tones = [], normals = [];
  for (let k = 0; k < leaves; k++) {
    const a = random() * 6.283, b = random() * 6.283, d = Math.sqrt(random()) * .19, h = .05 + random() * .11, x = Math.cos(a) * d, z = Math.sin(a) * d, wide = .009 + random() * .011, lean = .05 + random() * .11;
    const [bx, bz] = [Math.cos(b), Math.sin(b)], light = .75 + random() * .7;
    points.push(x - bz * wide, 0, z + bx * wide, x + bz * wide, 0, z - bx * wide, x + bx * lean, h, z + bz * lean);
    tones.push(...[.22, .22, light].flatMap((v) => [v * .95, v, v * .8]));
    normals.push(...[0, 1, 2].flatMap(() => [bx * .35, .94, bz * .35]));
  }
  const clump = new THREE.BufferGeometry();
  clump.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  clump.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  clump.setAttribute('color', new THREE.Float32BufferAttribute(tones, 3));
  const material = new THREE.MeshStandardMaterial({ color: '#36431f', vertexColors: true, roughness: 1, side: THREE.DoubleSide, envMapIntensity: .25 });
  // Both faces of a leaf light like the mat around it.
  material.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0')); };
  material.customProgramCacheKey = () => 'hostel-road-cover';
  const count = Math.round(length * (bed1 - bed0) * { high: 42, mid: 24, low: 16 }[q.tier]), tufts = new THREE.InstancedMesh(clump, material, count), size = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    const across = random(), p = hostelRoadPoint(from + random() * length, bed0 + .03 + across * (bed1 - bed0 - .1)), k = .75 + random() * .6;
    matrix.compose(new THREE.Vector3(p.x, .12 + .15 * Math.sin(Math.PI * Math.min(1, across * 1.15)), p.z), turn.setFromAxisAngle(axis, random() * 6.283), size.set(k, k * (.8 + random() * .5), k));
    tufts.setMatrixAt(i, matrix);
    tufts.setColorAt(i, new THREE.Color().setScalar(.65 + random() * .6));
  }
  tufts.receiveShadow = true;
  tufts.name = 'hostel-road-cover';
  scene.add(tufts);
}

// Kerb paint with worn corners, chips and road dirt at the foot. White, so the colour
// of each stone tints it.
export function chippedPaint() {
  return canvasMap(128, 128, (c, r, w, h) => {
    c.fillStyle = '#f4f1ea';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) {
      const edge = r() ** 2 * 18, side = i % 4, k = r() * w;
      c.fillStyle = i % 3 ? 'rgba(150,140,126,.75)' : 'rgba(96,88,78,.7)';
      const [x, y] = side === 0 ? [k, edge] : side === 1 ? [k, h - edge] : side === 2 ? [edge, k] : [w - edge, k];
      c.beginPath();
      c.ellipse(x, y, 1 + r() * 6, 1 + r() * 4, r() * 3, 0, 6.283);
      c.fill();
    }
    for (let i = 0; i < 60; i++) soft(c, r() * w, h * (.75 + r() * .3), 6 + r() * 22, 4 + r() * 16, '74,62,48', .3);
  }, 411);
}

// A steel lattice tower. Its height and its arms are out of view, so they are typical
// sizes. The video shows overhead lines but not where they go, so none are drawn.
function pylon(scene, obbs) {
  const { x, z, half, height } = R.pylon, parts = [], waist = height * .66, ends = [1, .3, .16];
  const strut = (a, b, r) => {
    const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b), along = to.clone().sub(from);
    const g = new THREE.BoxGeometry(r, along.length(), r);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.normalize()));
    parts.push(g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2));
  };
  const wide = (y) => half * (y < waist ? 1 + (ends[1] - 1) * y / waist : ends[1] + (ends[2] - ends[1]) * (y - waist) / (height - waist));
  const corner = (y, k) => { const r = wide(y); return [[-r, y, -r], [r, y, -r], [r, y, r], [-r, y, r]][k % 4]; };
  const levels = [0];
  while (levels.at(-1) < height - .8) levels.push(Math.min(height, levels.at(-1) + Math.max(1.3, wide(levels.at(-1)) * 1.75)));
  levels.forEach((y, i) => {
    if (!i) return;
    const below = levels[i - 1];
    for (let k = 0; k < 4; k++) {
      strut(corner(below, k), corner(y, k), .13);
      strut(corner(below, k), corner(y, k + 1), .07);
      strut(corner(below, k + 1), corner(y, k), .07);
      strut(corner(y, k), corner(y, k + 1), .07);
    }
  });
  for (const y of [waist, waist + 3.4, waist + 6.8]) for (const side of [-1, 1]) {
    const tip = [side * 3.6, y + .3, 0], r = wide(y);
    for (const k of [-1, 1]) { strut([side * r, y, k * r], tip, .08); strut([side * r, y + 1.1, k * r], tip, .07); }
    for (let i = 0; i < 7; i++) parts.push(new THREE.CylinderGeometry(.13, .13, .07, 8).translate(tip[0], tip[1] - .25 - i * .15, 0));
  }
  const g = mergeGeometries(parts.map((p) => p.toNonIndexed())).rotateY(.5).translate(x, 0, z);
  scene.add(mesh(levelAt(g, R.pylon), new THREE.MeshStandardMaterial({ color: '#5d5f5e', roughness: .75 }), { name: 'hostel-road-pylon' }));
  const c = Math.cos(.5), s = Math.sin(.5);
  for (let k = 0; k < 4; k++) {
    const [px, , pz] = corner(0, k);
    obbs.push({ x: x + px * c + pz * s, z: z - px * s + pz * c, hu: .3, hv: .3, ux: 1, uz: 0 });
  }
}

const PINK = '#eaa298';
// One long side of the pink hostel: a deep slab at every floor, square piers, drain
// pipes and tall narrow windows with brown sashes that tilt open at the foot.
function hostelFront(b, { x, z, yaw, length }, { sheets, slabs, bits, panes, pipes }) {
  const FLOOR = 3.25, floors = Math.round(b.h / FLOOR), bays = Math.round(length / 3.2), bay = length / bays, random = rng(Math.round(length * 10));
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const corners = [-1, 1].flatMap((i) => [-1, 1].map((k) => [b.x + i * b.w / 2, b.z + k * b.d / 2]));
  const level = (g) => {
    g.rotateY(yaw).translate(x, 0, z);
    standLevel(g.attributes.position.array, corners);
    return g;
  };
  const bit = (list, u, y, out, w, h, d, color, tilt = 0) => {
    const at = [x + u * c + out * s, y, z - u * s + out * c];
    standLevel(at, corners);
    list.push({ at, size: [w, h, d], yaw, tilt, color });
  };
  sheets.push(level(box(new MeshBuilder(), -length / 2, length / 2, .5, b.h - .3, 0, .06, { faces: 'sew' }).build()));
  for (let f = 0; f < floors; f++) {
    const foot = f * FLOOR, top = foot + 2.72;
    slabs.push(level(box(new MeshBuilder(), -length / 2 - .1, length / 2 + .1, top, top + .13, 0, 1.05).build()));
    for (let k = 0; k < bays; k++) {
      const u = -length / 2 + (k + .5) * bay;
      bit(bits, u - bay / 2 + .2, foot + FLOOR / 2, .26, .4, FLOOR, .42, PINK);
      for (const [at, r] of [[-.82, .075], [.42, .06], [1.18, .075]]) if (random() < .9) bit(pipes, u + at, foot + FLOOR / 2, .17, r, FLOOR, r, PINK);
      for (const at of [-.42, .84]) {
        const y = foot + 1.62, open = random() < .7;
        bit(bits, u + at, y, .075, .72, 1.74, .05, '#5b4836');
        bit(panes, u + at, y + .02, .105, .6, 1.6, .02, '#171b1c');
        bit(bits, u + at, y - .4, open ? .27 : .13, .62, .82, .035, random() < .5 ? '#8a7350' : '#6f5a40', open ? -.42 : 0);
        bit(bits, u + at, y + .42, .13, .62, .05, .04, '#5b4836');
      }
    }
  }
}

function hostel(scene, tex) {
  const b = CONTEXT.find((c) => c.id === '5j'), parts = { sheets: [], slabs: [], bits: [], panes: [], pipes: [] };
  // The video shows the road side. The north side is not seen, so it repeats it.
  hostelFront(b, { x: b.x + b.w / 2, z: b.z, yaw: Math.PI / 2, length: b.d }, parts);
  hostelFront(b, { x: b.x, z: b.z - b.d / 2, yaw: Math.PI, length: b.w }, parts);
  const add = (m) => { m.userData.level = true; scene.add(m); };
  add(mesh(mergeGeometries(parts.sheets), concreteMaterial(tex, new THREE.Color(PINK).multiplyScalar(1.7), { paint: true }), { name: 'pink-hostel-front' }));
  add(mesh(mergeGeometries(parts.slabs), concreteMaterial(tex, '#ece3d6', { paint: true }), { name: 'pink-hostel-sunshades' }));
  const glass = new THREE.MeshStandardMaterial({ roughness: .25 }), painted = () => grained(new THREE.MeshStandardMaterial({ roughness: .8 }), tex, [1, 1], { depth: .6 });
  paneWindows(glass);
  for (const [list, geometry, material, name] of [[parts.panes, new THREE.BoxGeometry(), glass, 'pink-hostel-windows'],
    [parts.bits, new THREE.BoxGeometry(), painted(), 'pink-hostel-frames'],
    [parts.pipes, new THREE.CylinderGeometry(1, 1, 1, 8, 1, true), painted(), 'pink-hostel-pipes']]) {
    const m = new THREE.InstancedMesh(geometry, material, list.length), at = new THREE.Matrix4(), turn = new THREE.Quaternion(), e = new THREE.Euler();
    list.forEach((p, i) => {
      turn.setFromEuler(e.set(p.tilt, p.yaw, 0, 'YXZ'));
      m.setMatrixAt(i, at.compose(new THREE.Vector3(...p.at), turn, new THREE.Vector3(...p.size)));
      m.setColorAt(i, new THREE.Color(p.color));
    });
    m.castShadow = m.receiveShadow = true;
    // The video shows sound paint here, so skip the chipped edges.
    material.userData.weathered = true;
    m.name = name;
    scene.add(m);
  }
}

// The grey block south of the hostel pushes a bay with one dark window over the road edge.
function greyBay(scene, tex) {
  const s0 = 41.5, s1 = 48.9, face = R.edge.west - .15, mid = hostelRoadPoint((s0 + s1) / 2, face), level = (g) => levelAt(lay(g), mid);
  const add = (m) => { m.userData.level = true; scene.add(m); };
  add(mesh(level(solid(face - 2.6, face, 3, 7.4, s0, s1)), concreteMaterial(tex, '#c4c3bc', { paint: true }), { name: 'hostel-road-bay' }));
  const frame = [block(face - .02, face + .05, 4.1, 6.5, s0 + 1.1, s1 - 1.1)], glass = [];
  for (let k = 0; k < 3; k++) { const w = (s1 - s0 - 2.4) / 3, a = s0 + 1.2 + k * w; glass.push(block(face + .03, face + .06, 4.2, 6.4, a + .04, a + w - .04)); }
  add(mesh(level(mergeGeometries(frame)), new THREE.MeshStandardMaterial({ color: '#2b2826', roughness: .6 }), { name: 'hostel-road-bay-frame' }));
  add(mesh(level(mergeGeometries(glass)), new THREE.MeshStandardMaterial({ color: '#5d6a6a', roughness: .12, metalness: .6 }), { name: 'hostel-road-bay-glass' }));
}

// Creepers climb the legs of the pylon and hang from its lower braces.
function pylonCreepers(scene, tex) {
  const { x, z, half } = R.pylon, random = rng(3391), cards = [];
  for (let i = 0; i < 90; i++) {
    const y = random() ** 1.5 * 9.5, wide = half * (1 - .7 * y / 13.2), leg = Math.floor(random() * 4), along = random() < .6 ? random() * .25 : random();
    const [a, b] = [[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap((c, k, all) => (k === leg ? [c, all[(k + 1) % 4]] : []));
    const g = new THREE.PlaneGeometry(.7, .7 + random() * .8), cell = Math.floor(random() * 4);
    for (let k = 0; k < 4; k++) g.attributes.uv.setXY(k, (g.attributes.uv.getX(k) + cell % 2) / 2, (g.attributes.uv.getY(k) + (cell >> 1)) / 2);
    g.rotateX((random() - .5) * .9).rotateY(random() * 6.283);
    cards.push(g.translate((a[0] + (b[0] - a[0]) * along) * wide, y + .3, (a[1] + (b[1] - a[1]) * along) * wide));
  }
  const g = mergeGeometries(cards).rotateY(.5).translate(x, 0, z);
  const m = mesh(levelAt(g, R.pylon), new THREE.MeshStandardMaterial({ map: tex.creeper ?? tex.leaves, alphaTest: .4, side: THREE.DoubleSide, color: '#a9b38a', roughness: .85, envMapIntensity: .5 }), { name: 'hostel-road-creepers' });
  m.userData.level = true;
  scene.add(m);
}

// Torn cement sacks lie over the first posts, as in the video.
function sacks(scene) {
  const [from, to] = R.screen, bays = Math.round((to - from) / 2.4), bay = (to - from) / bays, face = R.edge.west - .1, random = rng(77), parts = [];
  for (const [i, wide, hang] of [[1, .95, .55], [2, .8, .3], [3, .6, .12]]) {
    const g = new THREE.PlaneGeometry(wide, .75, 7, 6).rotateX(-Math.PI / 2), { position } = g.attributes;
    for (let k = 0; k < position.count; k++) {
      const x = position.getX(k), z = position.getZ(k), out = Math.max(0, Math.abs(z) - .19), over = Math.max(0, Math.abs(x) - .19);
      position.setXYZ(k, x * (1 - out * .5) + (random() - .5) * .05, .05 + (random() - .5) * .07 - (out * 1.5 + over * .9) * (z > 0 ? hang * 1.7 : 1), z * (1 - out * .8) + (random() - .5) * .05);
    }
    g.computeVertexNormals();
    const s = from + i * bay;
    parts.push(levelAt(lay(g.rotateY(random() * .5).translate(face - .16, 2.88, -s)), hostelRoadPoint(s, face)));
  }
  const m = mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ color: '#a89c86', roughness: .95, side: THREE.DoubleSide, flatShading: true }), { name: 'hostel-road-sacks' });
  m.userData.level = true;
  scene.add(m);
}

export function buildHostelRoad(scene, tex, q, obbs, kerbs) {
  const plaster = [], blocks = [], posts = [];
  surface(scene, tex, q);
  litter(scene, tex, q);
  screenWall(plaster, blocks, posts, obbs);
  lowWestSide(plaster, obbs);
  const add = (m) => { m.userData.level = true; scene.add(m); };
  add(mesh(mergeGeometries(plaster), concreteMaterial(tex, '#fffaf0', { paint: true, bumpScale: .1 }), { name: 'hostel-road-plaster' }));
  add(mesh(mergeGeometries(posts), concreteMaterial(tex, '#f0ede4', { paint: true, bumpScale: .16 }), { name: 'hostel-road-posts' }));
  add(mesh(mergeGeometries(blocks), grained(new THREE.MeshStandardMaterial({ color: '#d8d4c8', roughness: .95 }), tex, [.9, .9], { contrast: 2.4 }), { name: 'hostel-road-screen' }));
  sacks(scene);
  // A green sheet leans in the gap at the end of the block wall.
  const sheet = new THREE.BoxGeometry(.03, 2.1, 1).rotateZ(.16).translate(R.edge.west - .02, 1.02, -(R.screen[1] + .72));
  scene.add(mesh(lay(sheet), new THREE.MeshStandardMaterial({ color: '#1f4a40', roughness: .6 }), { name: 'hostel-road-sheet' }));
  eastSide(scene, tex, q, obbs, kerbs);
  pylon(scene, obbs);
  pylonCreepers(scene, tex);
  hostel(scene, tex);
  greyBay(scene, tex);
}
