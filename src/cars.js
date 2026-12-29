import * as THREE from 'three';
import { SEC_CAR_WHEELS } from './site.js';
import { cockpit, seatShapes } from './cockpit.js';
import { cut, hitAlong, outline, sink, stack, whole } from './shell.js';
import { join, clearGlass, curve, loft, pipe, turned, Parts, lacquer, fittingsMaterial, RUBBER, PLASTIC, GLOSS, CHROME, ALLOY } from './loft.js';

// Two ordinary small cars of the size parked on campus: a hatchback and a
// saloon. They copy no real model and carry no badge. Local +Z is the front and
// all sizes are metres. Outlines run from [front or side, height].
const WHEEL = 0.312, ARCH = 0.352, AXLE = SEC_CAR_WHEELS.halfWheelbase, TRACK = SEC_CAR_WHEELS.halfTrack - 0.075;
const { smoothstep } = THREE.MathUtils;

const SHAPES = {
  hatch: {
    // [height, front, back, half width, squareness, scale towards the middle]
    lower: [
      [0.19, 1.74, -1.7, 0.75, 5], [0.24, 1.82, -1.79, 0.81, 5], [0.34, 1.875, -1.86, 0.838, 5.3], [0.46, 1.89, -1.87, 0.846, 5.3],
      [0.58, 1.885, -1.86, 0.848, 5.3], [0.67, 1.87, -1.82, 0.842, 5.3], [0.75, 1.84, -1.795, 0.834, 5.3], [0.805, 1.79, -1.775, 0.82, 5.3],
      [0.832, 1.735, -1.755, 0.798, 5.3], [0.846, 1.735, -1.755, 0.798, 5.3, 0.94], [0.872, 1.735, -1.755, 0.798, 5.3, 0.75], [0.888, 1.735, -1.755, 0.798, 5.3, 0.45], [0.89, 1.735, -1.755, 0.798, 5.3, 0.02],
    ],
    lift: curve([[-1.87, 0.13], [-1, 0.105], [0, 0.075], [1, 0.06], [1.5, 0.012], [1.9, -0.035]]),
    upper: [
      [0.84, 1.2, -1.735, 0.785, 6], [0.95, 1.04, -1.715, 0.765, 6], [1.15, 0.735, -1.655, 0.712, 6], [1.33, 0.45, -1.565, 0.655, 6], [1.425, 0.27, -1.5, 0.618, 6],
      [1.468, 0.16, -1.455, 0.585, 6], [1.49, 0.02, -1.4, 0.53, 5.5], [1.503, 0.02, -1.4, 0.53, 5.5, 0.8], [1.514, 0.02, -1.4, 0.53, 5.5, 0.45], [1.516, 0.02, -1.4, 0.53, 5.5, 0],
    ],
    windscreen: [[0.69, 0.975], [0.545, 1.425]],
    rearGlass: [[0.6, 1.08], [0.52, 1.4]],
    side: [[0.8, 0.985], [0.36, 1.33], [0.17, 1.4], [-0.95, 1.4], [-1.24, 1.32], [-1.36, 1.13], [-1.3, 1.045]],
    pillars: [[-0.2, 0.05], [-1.0, 0.028]],
    doors: [
      [[0.9, 0.9], [0.92, 0.6], [0.86, 0.33], [-0.16, 0.31], [-0.16, 1.44], [0.14, 1.44], [0.85, 0.985]],
      [[-0.16, 0.31], [-0.8, 0.32], [-0.94, 0.6], [-1.1, 0.8], [-1.13, 1.3], [-1.02, 1.44], [-0.16, 1.44]],
    ],
    boot: [[0.64, 0.6], [0.68, 0.98], [0.57, 1.46]],
    tail: [[0.56, 0.79], [0.86, 0.76], [1.1, 0.83], [1.1, 0.95], [0.84, 0.965], [0.6, 0.925]],
    handles: [0.02, -0.9],
    rearShelf: -1.42,
  },
  saloon: {
    lower: [
      [0.19, 1.78, -1.8, 0.75, 5], [0.24, 1.86, -1.89, 0.81, 5], [0.34, 1.915, -1.955, 0.838, 5.3], [0.46, 1.93, -1.97, 0.846, 5.3],
      [0.58, 1.925, -1.965, 0.848, 5.3], [0.67, 1.91, -1.95, 0.842, 5.3], [0.75, 1.88, -1.94, 0.834, 5.3], [0.805, 1.83, -1.925, 0.82, 5.3],
      [0.832, 1.775, -1.89, 0.798, 5.3], [0.846, 1.775, -1.89, 0.798, 5.3, 0.94], [0.872, 1.775, -1.89, 0.798, 5.3, 0.75], [0.888, 1.775, -1.89, 0.798, 5.3, 0.45], [0.89, 1.775, -1.89, 0.798, 5.3, 0.02],
    ],
    lift: curve([[-1.97, 0.125], [-1.4, 0.13], [0, 0.075], [1, 0.06], [1.5, 0.012], [1.94, -0.035]]),
    upper: [
      [0.84, 1.2, -1.69, 0.785, 6], [0.95, 1.04, -1.61, 0.765, 6], [1.15, 0.735, -1.38, 0.712, 6], [1.33, 0.42, -1.12, 0.655, 6], [1.405, 0.26, -0.98, 0.622, 6],
      [1.448, 0.14, -0.86, 0.587, 6], [1.47, 0.0, -0.74, 0.53, 5.5], [1.48, 0.0, -0.74, 0.53, 5.5, 0.8], [1.488, 0.0, -0.74, 0.53, 5.5, 0.45], [1.49, 0.0, -0.74, 0.53, 5.5, 0],
    ],
    windscreen: [[0.69, 0.975], [0.545, 1.405]],
    rearGlass: [[0.66, 1.075], [0.53, 1.39]],
    side: [[0.8, 0.985], [0.36, 1.31], [0.17, 1.38], [-0.74, 1.38], [-0.96, 1.29], [-1.25, 1.07], [-1.2, 1.035]],
    pillars: [[-0.2, 0.05], [-0.97, 0.024]],
    doors: [
      [[0.9, 0.9], [0.92, 0.6], [0.86, 0.33], [-0.16, 0.31], [-0.16, 1.42], [0.14, 1.42], [0.85, 0.985]],
      [[-0.16, 0.31], [-0.8, 0.32], [-0.94, 0.6], [-1.1, 0.8], [-1.12, 1.1], [-0.88, 1.42], [-0.16, 1.42]],
    ],
    bootLid: -1.5,
    boot: [[0.62, 0.62], [0.66, 1.2]],
    tail: [[0.46, 0.77], [0.86, 0.74], [1.14, 0.81], [1.14, 0.92], [0.84, 0.925], [0.5, 0.885]],
    handles: [0.02, -0.88],
    rearShelf: -1.25,
  },
};
const NEAR = { around: 36, lower: 2, upper: 2, tyre: 22, fine: 0.045 }, FAR = { around: 22, lower: 1, upper: 1, tyre: 12, fine: 0.22 };
const BLACK = '#0c0d0e', TRIM = '#17191b';
// Lays the sections of an upright loft level.
const FLAT = Math.PI / 2;

// Adds the crease along the doors and the swell round the wheels.
function sculpt({ lift }) {
  return ([x, y, z]) => {
    const up = y + lift(z) * smoothstep(y, 0.5, 0.8);
    if (x < 0.5) return [x, up, z];
    const s = up - 0.735 + z * 0.022, crease = 0.013 * Math.exp(s < 0 ? s / 0.085 : -s / 0.022) * smoothstep(x, 0.72, 0.8);
    const swell = Math.min(...[-AXLE, AXLE].map((a) => Math.abs(Math.hypot(z - a, up - WHEEL) - ARCH)));
    return [x + crease + 0.017 * Math.exp(-((swell / 0.055) ** 2)) * smoothstep(x, 0.7, 0.8), up, z];
  };
}

const mirrored = (points) => outline([...points, ...points.map(([x, y]) => [-x, y]).reverse()]);

// Cuts the two shells into painted panels, black trim, lamps and glass.
function panels(shape, density) {
  const noseZ = shape.lower[3][1], tailZ = shape.lower[3][2];
  let lower = stack(shape.lower, { around: density.around, steps: density.lower, shape: sculpt(shape) });
  let upper = stack(shape.upper, { around: density.around, steps: density.upper });
  // The uncut shells show where a lamp or handle meets the body.
  const out = { shell: lower, roof: upper, black: [], glass: [], frontLamp: [], tailLamp: [], mesh: [] };
  const take = (soup, field) => cut(soup, field, density.fine);
  // Cars stay hollow: the bonnet deck stops where the cabin begins.
  const [, front, back, half] = shape.upper[1], ring = [];
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * Math.PI * 2, e = 2 / 6, c = Math.cos(a), s = Math.sin(a);
    ring.push([Math.sign(c) * Math.abs(c) ** e * (half - 0.004), (front + back) / 2 + Math.sign(s) * Math.abs(s) ** e * ((front - back) / 2 - 0.004)]);
  }
  const cabin = outline(ring);
  lower = take(lower, (x, y, z) => cabin(x, z))[1];
  upper = take(upper, (x, y) => y - 0.9)[1];
  for (const z of [-AXLE, AXLE]) lower = take(lower, (x, y, q) => Math.hypot(q - z, y - WHEEL) - ARCH)[1];

  out.door = lower;
  out.frame = upper;
  // Glass sits a little inside a black seal. The cabin lining runs up to the glass.
  const pane = (field, seal = 0.02) => {
    const [opening, rest] = take(upper, field), [glass, edge] = take(opening, (...p) => field(...p) + seal);
    out.glass.push(...sink(glass, -0.006));
    out.black.push(...edge);
    upper = rest;
    if (density === NEAR) [, out.frame] = take(out.frame, (...p) => field(...p) + seal - 0.004);
  };
  const screen = mirrored(shape.windscreen), rear = mirrored(shape.rearGlass), side = outline(shape.side);
  const middle = (shape.upper[1][1] + shape.upper[1][2]) / 2;
  pane((x, y, z) => (z > middle ? screen(x, y) : 1), 0.03);
  pane((x, y, z) => (z < middle ? rear(x, y) : 1), 0.03);
  const flank = (x, y, z) => (x > 0.45 ? side(z, y) : 1);
  pane((x, y, z) => Math.max(flank(x, y, z), ...shape.pillars.map(([at, w]) => w - Math.abs(z - at))));
  const [posts, roof] = take(upper, flank);
  out.black.push(...posts);
  upper = roof;

  // Shut lines are thin grooves with a black floor.
  const groove = (soup, field, width = 0.0032) => {
    const [near, away] = take(soup, (...p) => field(...p) - width), [panel, line] = take(near, (...p) => field(...p) + width);
    out.black.push(...sink(line, -0.0025));
    return [...away, ...panel];
  };
  for (const door of density === FAR ? [] : shape.doors) {
    const edge = outline(door), field = (x, y, z) => (x > 0.5 ? edge(z, y) : 1);
    lower = groove(lower, field);
    upper = groove(upper, field);
  }

  // Lamps wrap round the corners, so they are laid out along the bumper.
  const wrapF = (x, z) => x + (noseZ - z) * 0.9, wrapR = (x, z) => x + (z - tailZ) * 0.9;
  const window = (points, wrap, at) => { const edge = outline(points); return (x, y, z) => (z * at > 1.05 ? edge(wrap(x, z), y) : 1); };
  const part = (name, field, depth = 0, seal = 0) => {
    const [found, rest] = take(lower, field);
    lower = rest;
    if (!seal) { out[name].push(...sink(found, depth)); return; }
    const [body, edge] = take(found, (...p) => field(...p) + seal);
    out[name].push(...sink(body, depth));
    out.black.push(...edge);
  };
  part('frontLamp', window([[0.5, 0.645], [0.82, 0.645], [1.24, 0.745], [1.27, 0.785], [1.0, 0.782], [0.62, 0.725], [0.48, 0.7]], wrapF, 1), 0, 0.007);
  part('tailLamp', window(shape.tail, wrapR, -1), 0, 0.006);
  part('mesh', window([[-0.46, 0.71], [0.46, 0.71], [0.485, 0.66], [0.42, 0.635], [-0.42, 0.635]], wrapF, 1), -0.03);
  part('mesh', window([[-0.56, 0.46], [0.56, 0.46], [0.5, 0.3], [-0.5, 0.3]], wrapF, 1), -0.035);
  part('black', window([[0.61, 0.45], [0.84, 0.46], [0.81, 0.345], [0.65, 0.335]], wrapF, 1), -0.02);
  part('black', window([[-0.5, 0.4], [0.5, 0.4], [0.46, 0.27], [-0.46, 0.27]], wrapR, -1), -0.012);
  // Bumpers, bonnet and boot.
  if (density === NEAR) {
    lower = groove(lower, (x, y, z) => (z > 1.45 && x > 0.6 ? y - 0.63 - (noseZ - z) * 0.05 : 1));
    lower = groove(lower, (x, y, z) => (z < -1.3 ? y - 0.62 : 1));
    const bonnet = mirrored([[0.735, 0.4], [0.72, 1.2], [0.62, noseZ - 0.16]]);
    lower = groove(lower, (x, y, z) => (y > 0.76 && z > 0.8 ? bonnet(x, z) : 1));
    const boot = mirrored([[shape.boot[0][0], 0.624], ...shape.boot.slice(1)]);
    lower = groove(lower, (x, y, z) => (z < -1.5 && y > 0.6 ? boot(x, y) : 1));
    upper = groove(upper, (x, y, z) => (!shape.bootLid && z < middle ? boot(x, y) : 1));
    const flap = outline([[-1.2, 0.84], [-1.35, 0.84], [-1.35, 0.72], [-1.2, 0.72]]);
    lower = groove(lower, (x, y, z) => (x > 0.6 ? flap(z, y) : 1), 0.002);
  }
  part('black', (x, y) => y - 0.262);
  return { ...out, lower, upper };
}

// A plain five-spoke wheel. Its outer face looks along +X before it is turned.
function carWheel(parts, x, z, density) {
  const s = Math.sign(x), put = (g, colour, o) => parts.add((s < 0 ? g.rotateY(Math.PI) : g).translate(x, WHEEL, z), colour, o);
  put(turned([[0.2, -0.085], [0.285, -0.09], [0.304, -0.076], [0.312, -0.055], [0.312, 0.05], [0.304, 0.066], [0.284, 0.078], [0.236, 0.076], [0.224, 0.068]], density.tyre), '#17181a', RUBBER);
  if (density === FAR) {
    put(turned([[0.224, 0.068], [0.2, 0.045], [0.05, 0.06], [0, 0.062]], density.tyre), '#9da2a5', ALLOY);
    return;
  }
  for (const at of [-0.036, 0, 0.036]) put(turned([[0.3125, at - 0.004], [0.3135, at], [0.3125, at + 0.004]], density.tyre), '#08090a', RUBBER);
  put(turned([[0.226, 0.068], [0.219, 0.073], [0.212, 0.066], [0.203, 0.03], [0.198, -0.05]], density.tyre), '#c2c6c9', ALLOY);
  put(turned([[0.2, -0.045], [0, -0.045]], density.tyre), '#0d0e0f', RUBBER);
  put(turned([[0.135, -0.004], [0.135, -0.016], [0, -0.016]], density.tyre), '#77716b', { rough: [0.4, 0.7] });
  put(new THREE.BoxGeometry(0.05, 0.1, 0.075).translate(-0.01, 0.02, -0.115), '#3a3d40', ALLOY);
  for (let k = 0; k < 5; k++) for (const d of [-0.2, 0.2]) {
    const spoke = loft([[0.03, 0.058, 0.021, 0.013, 3.4], [0.11, 0.06, 0.016, 0.012, 3.4], [0.208, 0.062, 0.02, 0.011, 3.4]].map(([r, dx, t, w, e]) => [r, 0, t, w, e]), { sides: 8, steps: 2 });
    const p = spoke.attributes.position;
    for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getZ(i) + 0.043 + 0.012 * (p.getY(i) / 0.21) ** 2, p.getY(i), p.getX(i));
    spoke.computeVertexNormals();
    put(spoke.rotateX((k / 5) * Math.PI * 2 + d * 0.9), '#c9cdd0', ALLOY);
  }
  put(turned([[0.056, 0.03], [0.054, 0.07], [0.034, 0.078], [0.03, 0.074], [0, 0.074]], 20), '#b3b7ba', ALLOY);
}

function fittings(shape, density, cutUp, { wheels, seats, mirrors = true, distant = false }) {
  const parts = new Parts(), near = density === NEAR, { black, frontLamp, tailLamp, mesh, glass, lower } = cutUp;
  const box = (w, h, d, x, y, z, colour, o = PLASTIC) => parts.add(new THREE.BoxGeometry(w, h, d).translate(x, y, z), colour, o);
  const add = (soup, colour, finish) => soup.length && parts.add(whole(soup), colour, finish);
  const surface = (axis, a, b, sign) => hitAlong(cutUp.shell, axis, a, b, sign);
  add(black, BLACK, { rough: [0.42, 0] });
  add(sink(mesh, 0), '#08090a', PLASTIC);
  // Tail lamps: red with a clear reversing strip and an amber corner.
  const [upperHalf, lowerHalf] = cut(tailLamp, (x, y) => 0.845 - y), [strip, red] = cut(lowerHalf, (x, y) => 0.812 - y);
  add(upperHalf, '#8d0a10', GLOSS);
  add(red, '#5f070b', GLOSS);
  const [amber, clear] = cut(strip, (x) => 0.7 - x);
  // From far off the thin strips blend into the red.
  add(amber, distant ? '#5f070b' : '#c4661a', GLOSS);
  add(clear, distant ? '#5f070b' : '#d9d6d0', GLOSS);
  add(sink(frontLamp, near ? -0.05 : 0), near ? '#1c2023' : '#aeb9bf', near ? CHROME : GLOSS);
  if (!near) add(glass, '#11181a', GLOSS);

  box(1.34, 0.08, shape.lower[2][1] - shape.lower[2][2] - 0.5, 0, 0.24, 0, BLACK, RUBBER);
  for (const s of [-1, 1]) for (const z of [-AXLE, AXLE]) {
    if (wheels) carWheel(parts, s * TRACK, z, density);
    // Closed liner, so no daylight shows through the wheel opening.
    const liner = new THREE.CylinderGeometry(ARCH + 0.004, ARCH + 0.004, 0.26, near ? 24 : 10, 1, true, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2).rotateY(Math.PI / 2);
    parts.add(liner.translate(s * 0.635, WHEEL, z), '#090a0a', RUBBER);
    box(0.02, 0.42, 0.68, s * 0.51, 0.44, z, '#08090a', RUBBER);
  }
  if (!near) return parts.build();

  const nose = (x, y) => surface('z', Math.max(0.002, Math.abs(x)), y, 1), tail = (x, y) => surface('z', Math.max(0.002, Math.abs(x)), y, -1), flank = (z, y) => surface('x', z, y, 1);
  // Grille bars follow the curve of the bumper.
  const bar = (y, half, radius, colour, finish, inset = 0.012) => parts.add(pipe([-1, -0.5, 0, 0.5, 1].map((t) => [t * half, y, nose(t * half, y) - inset]), radius, 6, 14), colour, finish);
  bar(0.692, 0.45, 0.0055, '#c3c7ca', CHROME, 0.002);
  bar(0.668, 0.44, 0.004, '#2a2d30', GLOSS);
  bar(0.65, 0.42, 0.004, '#2a2d30', GLOSS);
  for (let k = 0; k < 5; k++) bar(0.328 + k * 0.028, 0.5 + k * 0.011, 0.0045, '#24272a', PLASTIC, 0.016);
  for (const s of [-1, 1]) {
    // Headlamp: a main and a dipped reflector, and a light strip on the brow.
    for (const [x, y, r] of [[0.585, 0.683, 0.03], [0.68, 0.692, 0.036]]) {
      const z = nose(x, y) - 0.014, bowl = turned([[r, 0], [r * 0.8, -0.018], [r * 0.4, -0.03], [0, -0.033]], 20).rotateY(-Math.PI / 2);
      parts.add(bowl.translate(s * x, y, z), '#dfe5e8', CHROME);
      parts.add(turned([[r + 0.004, -0.004], [r + 0.004, 0.003], [r, 0.003], [r, -0.004]], 20).rotateY(-Math.PI / 2).translate(s * x, y, z), '#8b9195', CHROME);
      parts.add(new THREE.SphereGeometry(r * 0.42, 12, 8).translate(s * x, y, z - 0.012), '#f4f7f8', GLOSS);
    }
    parts.add(pipe([[0.72, 0.726], [0.78, 0.744], [0.8, 0.757]].map(([x, y]) => [s * x, y, nose(x, y) - 0.012]), 0.006, 6, 8), '#f1f4f5', GLOSS);
    const fog = nose(0.615, 0.395);
    parts.add(turned([[0.031, -0.01], [0.034, 0.004], [0.028, 0.006], [0.02, -0.004], [0, -0.008]], 18).rotateY(-Math.PI / 2).translate(s * 0.615, 0.395, fog - 0.008), '#cfd6da', CHROME);
    // Door mirror: black mounting foot stays on the door; outer stalk and glass detach when articulated.
    parts.add(pipe([[s * 0.77, 0.985, 0.69], [s * 0.84, 0.995, 0.68]], 0.019, 8), TRIM, PLASTIC);
    if (mirrors) {
      parts.add(pipe([[s * 0.84, 0.995, 0.68], [s * 0.89, 1.02, 0.665]], 0.019, 8), TRIM, PLASTIC);
      parts.add(new THREE.CircleGeometry(1, 28).scale(0.068, 0.042, 1).rotateY(Math.PI).rotateY(s * 0.06).translate(s * 0.922, 1.047, 0.613), '#b9c6cd', { rough: [0.03, 1] });
    }
    for (const z of shape.handles) {
      const x = flank(z, 0.822);
      parts.add(new THREE.SphereGeometry(1, 16, 8).scale(0.004, 0.02, 0.062).translate(s * (x + 0.001), 0.822, z), BLACK, PLASTIC);
    }
    // Wipers rest along the bottom of the windscreen.
    const rest = (x) => [x, 0.988 + (1 - Math.abs(x) / 0.7) * 0.002, hitAlong(cutUp.roof, 'z', Math.max(0.002, Math.abs(x)), 0.99, 1) + 0.012];
    parts.add(pipe([rest(s * 0.3 - 0.22), rest(s * 0.3), rest(s * 0.3 + 0.26)], 0.006, 5, 8), TRIM, PLASTIC);
    parts.add(new THREE.SphereGeometry(1, 10, 6).scale(0.006, 0.011, 0.024).translate(s * (flank(0.96, 0.79) + 0.002), 0.79, 0.965), '#d4822a', GLOSS);
  }
  // Plates carry marks instead of characters, so no real vehicle is shown.
  for (const [y, sign] of [[0.525, 1], [shape.bootLid ? 0.84 : 0.72, -1]]) {
    const z = (sign > 0 ? nose(0.2, y) : tail(0.2, y)) + sign * 0.012;
    box(0.5, 0.115, 0.012, 0, y, z, '#1a1c1e');
    box(0.476, 0.095, 0.014, 0, y, z + sign * 0.001, '#e7e6df', { rough: [0.4, 0] });
    for (let i = 0; i < 9; i++) if (i !== 2 && i !== 6) box(0.028, 0.046, 0.002, -0.2 + i * 0.05, y, z + sign * 0.009, '#2a2c2e');
  }
  box(0.52, 0.02, 0.03, 0, shape.bootLid ? 0.915 : 0.795, tail(0.2, shape.bootLid ? 0.915 : 0.795) - 0.008, '#b9bdc0', CHROME);
  for (const s of [-1, 1]) box(0.13, 0.026, 0.008, s * 0.56, 0.47, tail(0.56, 0.47) + 0.001, '#8d0a10', GLOSS);
  const top = shape.upper.at(-1)[0], fin = shape.bootLid ? -0.82 : -1.18;
  parts.add(loft([[top - 0.03, fin, 0.03, 0.08, 2.4, FLAT], [top + 0.01, fin - 0.02, 0.02, 0.055, 2.2, FLAT], [top + 0.045, fin - 0.05, 0.006, 0.018, 2, FLAT]], { sides: 12, steps: 3 }), TRIM, GLOSS);
  parts.add(turned([[0.024, -0.09], [0.027, 0.02], [0.021, 0.02], [0.02, -0.09]], 14).rotateY(Math.PI / 2).translate(-0.5, 0.235, shape.lower[2][2] + 0.04), '#8f9294', CHROME);
  if (seats) seatShapes(parts);
  if (seats) for (const s of [-1, 1]) box(0.05, 0.58, 1.95, s * 0.7, 0.62, -0.2, '#2b2c2e', PLASTIC);
  return parts.build();
}

// Everything that takes the colour of the car.
function painted(shape, density, { lower, upper, shell }, { mirrors = true } = {}) {
  const parts = new Parts(), add = (g) => parts.add(g, '#ffffff');
  add(whole([...lower, ...upper]));
  if (density === NEAR) {
    for (const s of [-1, 1]) {
      if (mirrors) add(loft([[0.985, 0.665, 0.004, 0.004, 2.4, FLAT], [0.99, 0.665, 0.05, 0.03, 3.4, FLAT], [1.01, 0.668, 0.088, 0.045, 4.4, FLAT], [1.05, 0.668, 0.094, 0.047, 4.6, FLAT], [1.09, 0.66, 0.078, 0.036, 3.6, FLAT], [1.104, 0.655, 0.03, 0.012, 2.2, FLAT], [1.106, 0.655, 0.002, 0.002, 2.2, FLAT]], { sides: 18, steps: 3, x: s * 0.925 }));
      for (const z of shape.handles) {
        const x = hitAlong(shell, 'x', z, 0.822, 1);
        add(pipe([[s * (x - 0.004), 0.826, z - 0.085], [s * (x + 0.024), 0.828, z - 0.06], [s * (x + 0.026), 0.828, z + 0.05], [s * (x - 0.004), 0.826, z + 0.08]], 0.0105, 8, 12));
      }
    }
    if (!shape.bootLid) add(loft([[1.496, -1.3, 0.44, 0.01, 4], [1.482, -1.44, 0.5, 0.018, 4], [1.458, -1.55, 0.47, 0.008, 4]].map(([y, z, w, h, e]) => [y, z, w, h, e, 0]), { sides: 20, steps: 3 }));
  }
  const g = parts.build();
  g.deleteAttribute('color');
  g.deleteAttribute('finish');
  return g;
}

const built = {};
function build(kind, density) {
  const key = kind + (density === FAR ? ' far' : '');
  if (built[key]) return built[key];
  const shape = SHAPES[kind], cutUp = panels(shape, density);
  return built[key] = { shape, cutUp, paint: painted(shape, density, cutUp) };
}

let finishes;
const materials = () => finishes ??= {
  paint: lacquer(null, null, { roughness: 0.32, clearcoatRoughness: 0.025, shadowSide: THREE.DoubleSide, userData: { parkingReflection: 1 } }),
  trim: fittingsMaterial({ side: THREE.DoubleSide }),
  glass: clearGlass({ color: '#101719', opacity: 0.42, userData: { parkingReflection: 1 } }),
};

const panes = ({ glass, frontLamp }) => whole([...glass, ...frontLamp]);

// Returns the painted body first, because it takes the colour of each car.
export function carMeshes(count, hatch, { level = 0 } = {}) {
  const far = level > 0, distant = level > 1, density = far ? FAR : NEAR, { shape, cutUp, paint } = build(hatch ? 'hatch' : 'saloon', density), { paint: coat, trim, glass } = materials();
  const meshes = [[paint, coat], [fittings(shape, density, cutUp, { wheels: true, seats: true, distant }), trim]];
  if (!far) meshes.push([panes(cutUp), glass]);
  return meshes.map(([g, material]) => new THREE.InstancedMesh(join(g, distant ? 0.08 : 0), material, count));
}

// The same car in separate pieces, for driving. The wheels turn on their own
// axles and the cabin fills the shell for a driver looking out.
export function carPieces(kind) {
  const { shape, cutUp } = build(kind, NEAR), { paint: coat, trim, glass } = materials(), one = (g, material = trim) => new THREE.InstancedMesh(g, material, 1);
  const paintBody = painted(shape, NEAR, cutUp, { mirrors: false });
  const wheels = [-1, 1].flatMap((side) => {
    const parts = new Parts();
    carWheel(parts, side * TRACK, 0, NEAR);
    const g = parts.build().translate(-side * TRACK, -WHEEL, 0);
    return [AXLE, -AXLE].map((z) => ({ mesh: one(g), at: [side * TRACK, WHEEL, z], steers: z > 0 }));
  });
  const cabinData = cockpit(shape, cutUp, one);
  const mapUv = (g, u0, u1, v0, v1) => {
    const { uv } = g.attributes;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + (u1 - u0) * uv.getX(i), v0 + (v1 - v0) * uv.getY(i));
    return g;
  };
  // Articulated left (+X) and right (-X) door mirrors hinged at the mounting foot so scrapes bend and break them.
  const wingMirrors = {};
  for (const [key, s, u0, u1] of [['L', 1, 0.98, 0.48], ['R', -1, 0.52, 0.02]]) {
    const hx = s * 0.84, hy = 0.995, hz = 0.68;
    const pivot = new THREE.Group();
    pivot.position.set(hx, hy, hz);
    const capParts = new Parts();
    capParts.add(loft([[0.985, 0.665, 0.004, 0.004, 2.4, FLAT], [0.99, 0.665, 0.05, 0.03, 3.4, FLAT], [1.01, 0.668, 0.088, 0.045, 4.4, FLAT], [1.05, 0.668, 0.094, 0.047, 4.6, FLAT], [1.09, 0.66, 0.078, 0.036, 3.6, FLAT], [1.104, 0.655, 0.03, 0.012, 2.2, FLAT], [1.106, 0.655, 0.002, 0.002, 2.2, FLAT]], { sides: 18, steps: 3, x: s * 0.925 }), '#ffffff');
    const capGeo = capParts.build().translate(-hx, -hy, -hz);
    capGeo.deleteAttribute('color');
    capGeo.deleteAttribute('finish');
    const cap = one(capGeo, coat);
    const stalkParts = new Parts();
    stalkParts.add(pipe([[s * 0.84, 0.995, 0.68], [s * 0.89, 1.02, 0.665]], 0.019, 8), TRIM, PLASTIC);
    stalkParts.add(new THREE.CircleGeometry(1, 28).scale(0.068, 0.042, 1).rotateY(Math.PI).rotateY(s * 0.06).translate(s * 0.922, 1.047, 0.613), '#b9c6cd', { rough: [0.03, 1] });
    const stalk = one(stalkParts.build().translate(-hx, -hy, -hz));
    const live = new THREE.Mesh(
      mapUv(new THREE.CircleGeometry(1, 24).scale(0.066, 0.04, 1).rotateY(Math.PI).rotateY(s * 0.06).translate(s * 0.922 - hx, 1.047 - hy, 0.611 - hz), u0, u1, 0.18, 0.82),
      cabinData.mirrorMat,
    );
    live.visible = false;
    pivot.add(cap, stalk, live);
    wingMirrors[key] = { pivot, cap, live, home: [hx, hy, hz], sign: s };
  }
  return {
    wheels,
    hull: [one(paintBody, coat), one(fittings(shape, NEAR, cutUp, { wheels: false, seats: false, mirrors: false })), one(panes(cutUp), glass)],
    wingMirrors,
    ...cabinData,
  };
}
