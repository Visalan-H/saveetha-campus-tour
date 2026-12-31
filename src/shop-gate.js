import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GATE_S, ROW, ROW_TURN, rowPoint } from './nursing-site.js';
import { canvasMap } from './roadside-textures.js';
import { rng } from './rng.js';

// Dimensions and the open position are estimates from night photos of December 2026.
const TOP = 2.1, CREST_END = 2.85;
// Crest rail above the leaf frame: [metres from the middle of the gate, metres of rise].
const STEPS = [[.45, .55], [1.3, .27], [1.85, .27], [2.45, .07], [CREST_END, .07]];
const STEEL = '#202124', SHEET = '#2e2f31', FENCE = '#4a4d4f', GREEN = '#66806f';
const GOLD = '#e8c04a', OLD_GOLD = '#b08a46', DUST = new THREE.Color('#8b8173');

function rise(x) {
  const u = Math.abs(x), i = STEPS.findIndex(([at]) => u <= at);
  if (i <= 0) return STEPS.at(i)[1];
  const [a, low] = STEPS[i - 1], [b, high] = STEPS[i], t = (u - a) / (b - a);
  return low + (high - low) * t * t * (3 - 2 * t);
}
const crestY = (x) => TOP + .06 + rise(x);

const box = (w, h, d, x, y, z = 0, sw = 1, sh = 1) => new THREE.BoxGeometry(w, h, d, sw, sh).translate(x, y, z);
const disc = (r, d, x, y, sides, z = 0) => new THREE.CylinderGeometry(r, r, d, sides).rotateX(Math.PI / 2).translate(x, y, z);
const curl = (r, tube, x, y, z, turn) => new THREE.TorusGeometry(r, tube, 3, 8, Math.PI * 1.6).rotateZ(turn).translate(x, y, z);

// Merges parts into one mesh. Dust gathers low down and in uneven patches.
function painted(scene, name, parts, material) {
  const color = new THREE.Color();
  const geometry = mergeGeometries(parts.map(([part, hex, dust = 0]) => {
    const g = part.index ? part.toNonIndexed() : part, p = g.attributes.position, colors = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const patch = .82 + .18 * Math.sin(x * 4.7 + z * 5.3 + y * 2.2) * Math.sin(y * 7.9 - x * 2.6 + z * 3.1);
      color.set(hex).lerp(DUST, dust * (.3 + .7 * Math.max(0, 1 - y / 1.2)) * patch).toArray(colors, i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return g;
  }));
  place(scene, name, geometry, material);
}

function place(scene, name, geometry, material) {
  const origin = rowPoint(GATE_S, 0);
  const object = new THREE.Mesh(geometry.rotateY(ROW_TURN).translate(origin.x, 0, origin.z), material);
  object.name = `shop-gate-${name}`;
  object.castShadow = object.receiveShadow = true;
  scene.add(object);
}

// The pointed oval of gold scrollwork in the middle of each panel.
function medallionMap() {
  return canvasMap(256, 448, (c) => {
    c.lineCap = c.lineJoin = 'round';
    const strokes = [
      [15, [0, -212, 16, -150, 112, -112, 104, 0]],
      [13, [0, -150, 70, -158, 92, -78, 46, -66], [46, -66, 14, -60, 16, -108, 46, -100]],
      [13, [104, -16, 76, -76, 14, -44, 26, -12], [26, -12, 40, 14, 74, -8, 56, -30]],
      [11, [0, -92, 24, -82, 30, -48, 0, -30]],
    ];
    for (const [extra, ink] of [[7, '#7a5a1c'], [0, '#dcb54c']]) {
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
        c.save();
        c.translate(128, 224);
        c.scale(sx, sy);
        c.strokeStyle = c.fillStyle = ink;
        for (const [width, ...curves] of strokes) {
          c.lineWidth = width + extra;
          c.beginPath();
          c.moveTo(curves[0][0], curves[0][1]);
          for (const [, , ...bend] of curves) c.bezierCurveTo(...bend);
          c.stroke();
        }
        for (const [x, y, r] of [[0, -205, 13], [108, 0, 12], [0, 0, 26], [44, -130, 9]]) {
          c.beginPath();
          c.arc(x, y, r + extra / 2, 0, Math.PI * 2);
          c.fill();
        }
        c.fillRect(0, -212, 8 + extra / 2, 212);
        c.restore();
      }
    }
  }, 61, { repeat: false });
}

function chainMap() {
  return canvasMap(128, 128, (c) => {
    c.strokeStyle = '#8fa896';
    c.lineWidth = 4;
    for (let k = -128; k <= 128; k += 32) for (const [from, to] of [[0, 128], [128, 0]]) {
      c.beginPath();
      c.moveTo(k, from);
      c.lineTo(k + 128, to);
      c.stroke();
    }
  });
}

export function buildShopGate(scene, tex, q, { obbs }) {
  const low = q.tier === 'low', steel = [], gold = [], medals = [], random = rng(196);
  const pitch = low ? .135 : .09, bars = Array.from({ length: Math.round(1.62 / pitch) + 1 }, (_, i) => -.81 + i * pitch);

  // One 1.8 m panel. `offset` is its middle when the gate is shut, `cx, cz, turn` where it stands.
  const leaf = (offset, cx, cz, turn) => {
    const black = [], accents = [];
    const b = (w, h, d, x, y, hex = STEEL, dust = .35) => black.push([box(w, h, d, x, y), hex, dust]);
    for (const x of [-.87, .87]) b(.06, TOP - .02, .065, x, (TOP + .06) / 2);
    for (const [y, h, d] of [[.08, .07, .065], [.79, .07, .065], [.97, .035, .045], [1.93, .035, .045], [TOP, .07, .065]]) b(1.8, h, d, 0, y);

    black.push([box(1.7, .66, .024, 0, .445, 0, low ? 4 : 16, low ? 2 : 8), SHEET, .72]);
    for (const y of [.21, .68]) b(1.52, .035, .05, 0, y, STEEL, .6);
    for (const x of [-.745, .745]) b(.035, .47, .05, x, .445, STEEL, .6);
    if (!low) for (let i = 0; i < 9; i++) {
      const tilt = (random() - .5) * 1.2;
      black.push([new THREE.BoxGeometry(.03 + random() * .12, .006, .027).rotateZ(tilt).translate((random() - .5) * 1.3, .14 + random() * .45, 0), '#77756e']);
    }

    for (const x of bars) {
      b(.022, TOP - .79, .022, x, (TOP + .79) / 2);
      const top = crestY(offset + x);
      if (Math.abs(offset + x) < CREST_END) b(.018, top - TOP, .018, x, (top + TOP) / 2, STEEL, 0);
    }

    const from = Math.max(-.9, -CREST_END - offset), to = Math.min(.9, CREST_END - offset), count = Math.ceil((to - from) / (low ? .18 : .075));
    for (let i = 0; i < count; i++) {
      const x0 = from + (to - from) * i / count, x1 = from + (to - from) * (i + 1) / count, y0 = crestY(offset + x0), y1 = crestY(offset + x1);
      black.push([new THREE.BoxGeometry(Math.hypot(x1 - x0, y1 - y0) + .012, .12, .048).rotateZ(Math.atan2(y1 - y0, x1 - x0)).translate((x0 + x1) / 2, (y0 + y1) / 2, 0), STEEL]);
    }
    for (const end of [-CREST_END, CREST_END]) if (Math.abs(end - offset) <= .9) b(.05, crestY(end) - TOP + .06, .048, end - offset, (crestY(end) + TOP) / 2);
    for (let i = 0; i <= 22; i++) {
      const at = -2.75 + i * .25, x = at - offset;
      if (x < -.9 || x >= .9) continue;
      accents.push([disc(.045, .066, x, crestY(at), low ? 6 : 12), GOLD], [disc(.017, .078, x, crestY(at), 6), OLD_GOLD]);
    }

    if (!low) for (let i = 0; i < 9; i++) {
      const x = -.72 + i * .18, turn = i % 2 ? .4 : Math.PI + .4;
      for (const y of [.88, 2.01]) black.push([curl(.036, .008, x, y, 0, turn), STEEL]);
      if (Math.abs(offset + x) < CREST_END && rise(offset + x) > .16) black.push([curl(.032, .008, x, crestY(offset + x) - .095, 0, turn), STEEL]);
    }

    // Collars sit on every second bar around the medallion.
    const collar = (x, y) => accents.push([new THREE.CylinderGeometry(.018, .018, .075, 6).translate(x, y, 0), GOLD]);
    bars.forEach((x, i) => {
      if (i % 2 === 0 && Math.abs(x) < .66) for (const y of [1.25, 1.6]) collar(x, y);
      else if (Math.abs(x) < .2) for (const y of [1.12, 1.73]) collar(x, y);
    });
    for (const side of [-1, 1]) {
      const plane = new THREE.PlaneGeometry(.31, .54);
      if (side < 0) plane.rotateY(Math.PI);
      medals.push(plane.translate(0, 1.425, side * .022).rotateY(turn).translate(cx, 0, cz));
    }
    for (const [list, parts] of [[steel, black], [gold, accents]]) for (const part of parts) {
      part[0].rotateY(turn).translate(cx, 0, cz);
      list.push(part);
    }
  };
  for (const offset of [-2.7, -.9]) leaf(offset, offset, 0, 0);
  // The east leaves stand open, swung on their post towards the hospital, so visitors can pass.
  for (const offset of [.9, 2.7]) leaf(offset, 3.6, 3.6 - offset, Math.PI / 2);

  for (const x of [-3.69, 3.69]) {
    steel.push([box(.18, 2.26, .18, x, 1.13), STEEL, .5], [box(.22, .05, .22, x, 2.285), STEEL, .3]);
    for (const face of [-1, 1]) for (const y of [.42, 1.12, 1.82]) {
      steel.push([box(.15, .48, .02, x, y, face * .093), STEEL, .4]);
      const z = face * .106, oval = (g) => g.translate(-x, -y, 0).scale(1, 2.1, 1).translate(x, y, 0);
      gold.push([oval(new THREE.TorusGeometry(.051, .01, 3, low ? 8 : 14).translate(x, y, z)), OLD_GOLD, .35], [disc(.028, .014, x, y, 8, z), OLD_GOLD, .2]);
      if (!low) for (const up of [-1, 1]) {
        gold.push([disc(.016, .014, x, y + up * .16, 6, z), OLD_GOLD, .35]);
        for (const side of [-1, 1]) gold.push([curl(.022, .007, x + side * .025, y + up * .06, z, up * side), OLD_GOLD, .35]);
      }
    }
  }

  // East of the road: a fence of plain square bars with a small shut gate in it.
  const fence = (w, h, d, x, y, z = 0) => steel.push([box(w, h, d, x, y, z), FENCE, .55]);
  for (const x of [3.83, 4.75, 5.8, 6.98]) fence(.085, 2.16, .085, x, 1.08);
  for (const y of [.14, 2.08]) fence(3.15, .06, .06, 5.4, y);
  for (let x = 3.96; x < 6.9; x += low ? .2 : .135) if (Math.abs(x - 4.75) > .09 && Math.abs(x - 5.8) > .09) fence(.032, 2.02, .032, x, 1.09);
  for (const x of [4.83, 5.72]) fence(.05, 1.96, .05, x, 1.06, .03);
  for (const y of [.2, 1.05, 2.02]) fence(.92, .05, .045, 5.275, y, .03);
  fence(.13, .09, .075, 5.65, 1.1, .03);

  // West of the road: chain mesh in a grey-green frame.
  for (const x of [-3.83, -5.4, -6.98]) steel.push([box(.07, 2.02, .07, x, 1.01), GREEN, .4]);
  for (const y of [.13, 1.95]) steel.push([box(3.15, .055, .055, -5.4, y), GREEN, .4]);
  const mesh = new THREE.PlaneGeometry(3.15, 1.8).translate(-5.4, 1.04, 0), uv = mesh.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 3.15 / .24, uv.getY(i) * 1.8 / .24);

  const metal = { vertexColors: true, roughness: .62, metalness: .3 };
  painted(scene, 'steel', steel, new THREE.MeshStandardMaterial(metal));
  painted(scene, 'gold', gold, new THREE.MeshStandardMaterial({ ...metal, roughness: .4, metalness: .45 }));
  const medal = medallionMap(), chain = chainMap();
  place(scene, 'medallions', mergeGeometries(medals), new THREE.MeshStandardMaterial({ map: medal, color: medal ? '#ffffff' : GOLD, alphaTest: .5, roughness: .45, metalness: .35 }));
  place(scene, 'mesh', mesh, new THREE.MeshStandardMaterial({ map: chain, color: chain ? '#ffffff' : GREEN, alphaTest: .28, side: THREE.DoubleSide, roughness: .7, metalness: .25 }));

  const collider = (s, w, hu, hv) => obbs.push({ ...rowPoint(s, w), hu, hv, ux: ROW.ux, uz: ROW.uz, maxY: 2.25 });
  collider(GATE_S, 1.8, .09, 1.8);
  collider(GATE_S + 1.8, -3.6, 1.8, .1);
  collider(GATE_S, 5.35, .07, 1.65);
  collider(GATE_S, -5.35, .07, 1.65);
}

export const plantShopGate = () => ({ trees: [], trunks: [], shrubs: [] });
