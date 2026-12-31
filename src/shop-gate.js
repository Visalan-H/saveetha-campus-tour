import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { GATE_S, ROW, ROW_TURN, rowPoint } from './nursing-site.js';
import { canvasMap } from './roadside-textures.js';
import { rng } from './rng.js';

// Dimensions and the open position are estimates from night photos of December 2026.
const TOP = 2.1, CREST_END = 2.85;
// Crest rail above the leaf frame: [metres from the middle of the gate, metres of rise].
const STEPS = [[.45, .55], [1.3, .27], [1.85, .27], [2.45, .07], [CREST_END, .07]];
const STEEL = '#202124', SHEET = '#2e2f31', FENCE = '#4a4d4f', GREEN = '#66806f';
const GOLD = '#d9b450', OLD_GOLD = '#a58245', COPPER = '#a27c58', TARNISH = new THREE.Color('#5d4c30'), DUST = new THREE.Color('#8b8173');
// Pixel size of the sheet that holds the scrollwork and two worn lower panels.
const SHEET_W = 1024, SHEET_H = 512;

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
  const geometry = mergeGeometries(parts.map(([part, hex, dust = 0, chips = 0]) => {
    const g = part.index ? part.toNonIndexed() : part, p = g.attributes.position, colors = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const patch = .82 + .18 * Math.sin(x * 4.7 + z * 5.3 + y * 2.2) * Math.sin(y * 7.9 - x * 2.6 + z * 3.1);
      color.set(hex).lerp(DUST, dust * (.3 + .7 * Math.max(0, 1 - y / 1.2)) * patch).toArray(colors, i * 3);
    }
    // Flakes of paint are gone, one triangle at a time.
    for (let i = 0; chips && i < p.count; i += 3) {
      if (Math.abs(Math.sin(p.getX(i) * 913 + p.getY(i) * 571 + i * 7.3)) > chips) continue;
      for (let j = i; j < i + 3; j++) color.fromArray(colors, j * 3).lerp(TARNISH, .75).toArray(colors, j * 3);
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

// Grey scuffs, flakes, rust and road dust on the sheet below the bars.
function wornPanel(c, r, x, y, w, h) {
  c.save();
  c.beginPath();
  c.rect(x, y, w, h);
  c.clip();
  c.fillStyle = '#4a4947';
  c.fillRect(x, y, w, h);
  // `low` above 1 gathers the patches towards the foot.
  const patch = (n, colour, alpha, rx, ry, low = 1) => {
    c.fillStyle = colour;
    for (let i = 0; i < n; i++) {
      c.globalAlpha = alpha * (.4 + r() * .6);
      c.beginPath();
      c.ellipse(x + r() * w, y + h * (1 - r() ** low), 1 + r() * rx, 1 + r() * ry, r() - .5, 0, Math.PI * 2);
      c.fill();
    }
  };
  patch(70, '#6d6c68', .14, 60, 34);
  patch(40, '#242527', .18, 26, 45);
  patch(130, '#8d877b', .22, 26, 12, 2.6);
  patch(900, '#a9a498', .35, 2, 1.6, 1.8);
  patch(30, '#99978f', .45, 6, 3);
  patch(26, '#6a4128', .6, 6, 4, 3);
  c.lineWidth = 1.2;
  c.strokeStyle = '#c4c1b8';
  for (let i = 0; i < 90; i++) {
    const sx = x + r() * w, sy = y + r() * h;
    c.globalAlpha = .15 + r() * .3;
    c.beginPath();
    c.moveTo(sx, sy);
    c.lineTo(sx + (r() - .5) * 70, sy + (r() - .3) * 24);
    c.stroke();
  }
  // Dust packed along the foot, with a ragged upper edge.
  c.fillStyle = '#8b8173';
  for (const [depth, alpha] of [[.34, .24], [.2, .34], [.09, .6]]) {
    c.globalAlpha = alpha;
    c.beginPath();
    c.moveTo(x, y + h);
    for (let i = 0; i <= 24; i++) c.lineTo(x + w * i / 24, y + h * (1 - depth * (.55 + r() * .7)));
    c.lineTo(x + w, y + h);
    c.fill();
  }
  // The pressed border of the panel: a shadowed line and a lit one.
  c.lineWidth = 4;
  for (const [inset, ink, alpha] of [[20, '#1d1e20', .6], [24, '#85847e', .25]]) {
    c.globalAlpha = alpha;
    c.strokeStyle = ink;
    c.strokeRect(x + inset, y + inset, w - 2 * inset, h - 2 * inset);
  }
  c.restore();
}

// The pointed oval of gold scrollwork in the middle of each panel, and the lower sheets.
function sheetMap(q) {
  const scale = q.tier === 'low' ? .5 : 1;
  return canvasMap(SHEET_W * scale, SHEET_H * scale, (c, r) => {
    c.scale(scale, scale);
    for (const y of [0, 256]) wornPanel(c, r, 256, y, 768, 256);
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
    // Rubbed patches in the gilding.
    c.globalCompositeOperation = 'source-atop';
    c.fillStyle = '#5d4c30';
    for (let i = 0; i < 130; i++) {
      c.globalAlpha = .3 + r() * .5;
      c.fillRect(r() * 250, r() * 440, 2 + r() * 7, 2 + r() * 5);
    }
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = 1;
  }, 61, { repeat: false });
}

// Points a plane at one window of the sheet, given in its pixels from the top left.
function windowed(plane, x, y, w, h) {
  const uv = plane.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (x + uv.getX(i) * w) / SHEET_W, 1 - (y + (1 - uv.getY(i)) * h) / SHEET_H);
  return plane;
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

    black.push([box(1.7, .66, .024, 0, .445), SHEET, .55]);
    for (const y of [.21, .68]) b(1.52, .035, .05, 0, y, STEEL, .6);
    for (const x of [-.745, .745]) b(.035, .47, .05, x, .445, STEEL, .6);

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
      const tone = new THREE.Color(GOLD).lerp(TARNISH, random() * random() * .7);
      if (low) accents.push([disc(.045, .066, x, crestY(at), 6), tone], [disc(.017, .078, x, crestY(at), 6), OLD_GOLD]);
      else {
        // A rosette with a raised rim and a domed middle on both faces.
        const half = [[0, .05], [.012, .046], [.019, .034], [.031, .033], [.038, .043], [.046, .032]];
        const profile = [...half.map(([r, d]) => [r, -d]), ...half.reverse()].map(([r, d]) => new THREE.Vector2(r, d));
        accents.push([new THREE.LatheGeometry(profile, 9).rotateX(Math.PI / 2).translate(x, crestY(at), 0), tone, .1, .14]);
      }
    }

    if (!low) for (let i = 0; i < 9; i++) {
      const x = -.72 + i * .18, turn = i % 2 ? .4 : Math.PI + .4;
      for (const y of [.88, 2.01]) black.push([curl(.036, .008, x, y, 0, turn), STEEL]);
      if (Math.abs(offset + x) < CREST_END && rise(offset + x) > .16) black.push([curl(.032, .008, x, crestY(offset + x) - .095, 0, turn), STEEL]);
    }

    // Collars sit on every second bar around the medallion.
    const collar = (x, y) => accents.push([new THREE.CylinderGeometry(.018, .018, .075, 6).translate(x, y, 0), GOLD, .2, .2]);
    bars.forEach((x, i) => {
      if (i % 2 === 0 && Math.abs(x) < .66) for (const y of [1.25, 1.6]) collar(x, y);
      else if (Math.abs(x) < .2) for (const y of [1.12, 1.73]) collar(x, y);
    });
    for (const side of [-1, 1]) {
      const face = (g, y, z) => {
        if (side < 0) g.rotateY(Math.PI);
        medals.push(g.translate(0, y, side * z).rotateY(turn).translate(cx, 0, cz));
      };
      face(windowed(new THREE.PlaneGeometry(.31, .54), 0, 0, 256, 448), 1.425, .022);
      face(windowed(new THREE.PlaneGeometry(1.68, .65), 256, (offset > 0) === (side > 0) ? 0 : 256, 768, 256), .445, .0135);
      if (low) continue;
      // The boss and the four scrolls stand proud of the painted oval.
      const z = side * .034;
      accents.push([new THREE.SphereGeometry(.036, 8, 5).scale(1, 1.25, .45).translate(0, 1.425, z), GOLD, .1, .12]);
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
        accents.push([new THREE.TorusGeometry(.036, .008, 4, 8, Math.PI * 1.5).rotateZ(Math.atan2(sy, sx) - Math.PI * .75).translate(sx * .057, 1.425 + sy * .066, z), OLD_GOLD, .15, .12]);
      }
      for (const sy of [-1, 1]) accents.push([new THREE.ConeGeometry(.018, .075, 5).scale(1, sy, .5).translate(0, 1.425 + sy * .2, z), GOLD, .1]);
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
    steel.push([low ? box(.18, 2.26, .18, x, 1.13) : new RoundedBoxGeometry(.18, 2.26, .18, 1, .018).translate(x, 1.13, 0), STEEL, .5], [box(.22, .05, .22, x, 2.285), STEEL, .3]);
    for (const face of [-1, 1]) for (const y of [.42, 1.12, 1.82]) {
      steel.push([box(.15, .48, .02, x, y, face * .093), STEEL, .4]);
      const z = face * .107, oval = (g) => g.translate(-x, -y, 0).scale(1, 2.1, 1).translate(x, y, 0);
      gold.push([oval(new THREE.TorusGeometry(.051, .012, low ? 3 : 5, low ? 8 : 14).translate(x, y, z)), COPPER, .35, .2], [disc(.028, .02, x, y, 8, z), COPPER, .2, .2]);
      if (!low) for (const up of [-1, 1]) {
        gold.push([disc(.016, .018, x, y + up * .16, 6, z), COPPER, .35]);
        for (const side of [-1, 1]) gold.push([curl(.022, .008, x + side * .025, y + up * .06, z, up * side), COPPER, .35]);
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
  const medal = sheetMap(q), chain = chainMap();
  place(scene, 'medallions', mergeGeometries(medals), new THREE.MeshStandardMaterial({ map: medal, color: medal ? '#ffffff' : SHEET, alphaTest: .5, roughness: .55, metalness: .28 }));
  place(scene, 'mesh', mesh, new THREE.MeshStandardMaterial({ map: chain, color: chain ? '#ffffff' : GREEN, alphaTest: .28, side: THREE.DoubleSide, roughness: .7, metalness: .25 }));

  const collider = (s, w, hu, hv) => obbs.push({ ...rowPoint(s, w), hu, hv, ux: ROW.ux, uz: ROW.uz, maxY: 2.25 });
  collider(GATE_S, 1.8, .09, 1.8);
  collider(GATE_S + 1.8, -3.6, 1.8, .1);
  collider(GATE_S, 5.35, .07, 1.65);
  collider(GATE_S, -5.35, .07, 1.65);
}

export const plantShopGate = () => ({ trees: [], trunks: [], shrubs: [] });
