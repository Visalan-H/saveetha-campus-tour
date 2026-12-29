import * as THREE from 'three';
import { join, skin, loft, pipe, turned, Parts, lacquer, fittingsMaterial, RUBBER, PLASTIC, GLOSS, CHROME, ALLOY, STEEL } from './loft.js';

// A commuter motorcycle and a step-through scooter, the two kinds that fill the
// campus parking photographs. Local +Z is the front and all sizes are metres.
const LENS = { rough: [0.07, 0] }, VINYL = { rough: [0.58, 0] }, CASTING = { rough: [0.48, 0.55] };
const BLACK = '#141517', DARK = '#26282b', SILVER = '#c3c7ca';

// The shapes below put the silencer on +X. A bike carries it on its right, which
// is -X when the front is +Z, so every finished part is mirrored.
function mirrored(g) {
  for (const { array } of [g.attributes.position, g.attributes.normal]) for (let i = 0; i < array.length; i += 3) array[i] = -array[i];
  // Swap two corners of each triangle, so the outside stays outside.
  for (const { array, itemSize } of Object.values(g.attributes)) for (let i = 0; i < array.length; i += itemSize * 3) {
    for (let k = i + itemSize; k < i + itemSize * 2; k++) [array[k], array[k + itemSize]] = [array[k + itemSize], array[k]];
  }
  return g;
}

// Each builder fills two part lists: `paint` takes the colour of the bike and
// `trim` holds the rest. `fine` is 1 up close and 0 far away. Wheels, steering
// and stand keep lists of their own, because they move on a bike in use.
class Bike {
  groups = {};

  constructor(fine) { this.fine = fine; this.to('frame'); }
  to(name) { this.group = this.groups[name] ??= { paint: new Parts(), trim: new Parts() }; return this; }
  get paint() { return this.group.paint; }
  get trim() { return this.group.trim; }
  sides(n) { return this.fine ? n : Math.max(5, Math.round(n * 0.5)); }
  shell(stations, options = {}) { this.paint.add(loft(stations, { sides: this.sides(20), steps: this.fine ? 3 : 1, ...options }), '#ffffff', { rough: [0.3, 0] }); }
  body(stations, colour, finish, options = {}) { this.trim.add(loft(stations, { sides: this.sides(16), steps: this.fine ? 3 : 1, ...options }), colour, finish); }
  tube(points, radius, colour, finish, n = 8) { this.trim.add(pipe(points, radius, this.sides(n), this.fine ? points.length * 3 : points.length * 2), colour, finish); }
  round(profile, x, y, z, colour, finish, n = 24) { this.trim.add(turned(profile, this.sides(n)).translate(x, y, z), colour, finish); }
  box(w, h, d, x, y, z, colour, finish, rx = 0) { this.trim.add(new THREE.BoxGeometry(w, h, d).rotateX(rx).translate(x, y, z), colour, finish); }
  // Tight shoulder and recessed flank on a pressed panel. Close both ends.
  panel(stations) {
    const rows = stations.map(([z, low, high, w, inset = 0]) => {
      const side = [[0, 1], [0.64, 0.98], [0.89, 0.89], [1, 0.7], [1, 0.67], [0.96, 0.61],
        [0.93, 0.38, inset], [0.86, 0.1, inset], [0.73, 0.02], [0, 0]];
      const half = side.map(([x, y, cut = 0]) => [x * w - cut, low + y * (high - low), z]);
      return [...half, ...half.slice(0, -1).reverse().map(([x, y]) => [-x, y, z])];
    });
    const cap = (row) => row.map(() => [0, (row[0][1] + row[9][1]) / 2, row[0][2]]);
    this.paint.add(skin([cap(rows[0]), ...rows, cap(rows.at(-1))], null, true), '#ffffff');
  }

  lamp(x, y, z, w, h, colour, front = 1, tilt = 0) {
    const layer = (size, depth, tint, finish) => {
      const rows = [[0, -0.042, w, h, 3.6], [0, 0, w, h, 3.6], [0, 0.008, w * 0.92, h * 0.92, 3], [0, 0.013, 0, 0]];
      const g = loft(rows, { sides: this.sides(20), steps: 1 }).scale(size, size, 1);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * (1 + 0.19 * p.getY(i) / h));
      this.trim.add(g.rotateY(front < 0 ? Math.PI : 0).rotateX(tilt).translate(x, y, z + front * depth), tint, finish);
    };
    layer(1.09, -0.008, BLACK, GLOSS);
    layer(1, 0, colour, LENS);
    if (!this.fine || front < 0) return;
    layer(0.89, 0.004, '#939fa9', CHROME);
    for (let i = -4; i <= 4; i++) {
      const vane = new THREE.BoxGeometry(w * 0.074, h * (1.35 - Math.abs(i) * 0.09), 0.003);
      this.trim.add(vane.rotateZ(-i * 0.061).translate(i * w * 0.17, 0, 0.017 - Math.abs(i) * 0.001).rotateX(tilt).translate(x, y, z), '#e3eaee', CHROME);
    }
    this.trim.add(new THREE.SphereGeometry(0.018, 12, 6).translate(x, y, z + 0.017), '#fff9df', LENS);
  }

  wheel(z, r, w, rim, { disc = false } = {}) {
    const n = 32, h = w / 2, at = r - rim;
    this.round([[rim, -h * 0.8], [rim + at * 0.45, -h], [r - 0.02, -h * 0.86], [r - 0.004, -h * 0.4], [r, 0], [r - 0.004, h * 0.4], [r - 0.02, h * 0.86], [rim + at * 0.45, h], [rim, h * 0.8]], 0, r, z, '#1a1b1d', RUBBER, n);
    this.round([[rim, -h * 0.8], [rim + 0.006, -h * 0.82], [rim - 0.012, -h * 0.5], [rim - 0.018, 0], [rim - 0.012, h * 0.5], [rim + 0.006, h * 0.82], [rim, h * 0.8]], 0, r, z, '#3a3d40', ALLOY, n);
    this.round([[0, -h * 1.1], [0.05, -h * 1.1], [0.062, -h * 0.5], [0.062, h * 0.5], [0.05, h * 1.1], [0, h * 1.1]], 0, r, z, '#8b8f92', CASTING, 18);
    const spoke = loft([[0, 0.03, 0.012, 0.02, 3], [0, rim * 0.6, 0.009, 0.013, 3], [0, rim, 0.011, 0.019, 3]],
      { sides: this.sides(8), steps: 1 });
    for (let k = 0; k < 5; k++) {
      this.trim.add(spoke.clone().rotateX(k * Math.PI * 2 / 5).translate(0, r, z), '#4a4d50', ALLOY);
    }
    if (this.fine) {
      for (const side of [-1, 1]) {
        this.round([[rim - 0.008, 0], [rim, 0], [rim, 0.002]], side * h * 0.81, r, z, SILVER, ALLOY, n);
      }
      // One strip per shoulder groove, batched into a single wheel surface.
      const points = [];
      for (let i = 0; i < 40; i++) for (const side of [-1, 1]) {
        for (const corner of [0, 1, 2, 2, 1, 3]) {
          const outer = corner & 1, radius = outer ? r - 0.012 : r + 0.001;
          const a = i * Math.PI / 20 + (outer * 0.014 + (corner >> 1) * 0.006) / r;
          points.push(side * h * (outer ? 0.64 : 0.035), r + radius * Math.cos(a), z + radius * Math.sin(a));
        }
      }
      const tread = new THREE.BufferGeometry();
      tread.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
      tread.computeVertexNormals();
      this.trim.add(tread, '#07080a', RUBBER);
    }
    if (disc) this.round([[0.075, 0.004], [0.115, 0.004], [0.115, -0.004], [0.075, -0.004], [0.075, 0.004]], h + 0.022, r, z, '#a9adb0', CHROME, 28);
  }

  // A curved guard that follows the tyre from angle a0 to a1, measured from +Z.
  guard(parts, z, r, y, half, a0, a1, colour, finish) {
    const rows = [], n = this.fine ? 18 : 7, across = this.fine ? 10 : 4;
    for (let i = 0; i <= n; i++) {
      const a = a0 + (a1 - a0) * i / n, taper = 1 - 0.25 * Math.abs(i / n * 2 - 1) ** 3;
      rows.push(Array.from({ length: across + 1 }, (_, j) => {
        const b = (j / across * 2 - 1) * 1.45, d = r - (1 - Math.cos(b)) * 0.05;
        return [Math.sin(b) * half * taper, y + Math.sin(a) * d, z + Math.cos(a) * d];
      }));
    }
    parts.add(skin(rows, null, true), colour, finish);
  }

  mirrors(x, y, z, bar) {
    this.mirrorPos = [x, y, z];
    for (const s of [-1, 1]) {
      this.tube([[s * bar, y - 0.2, z], [s * (bar + 0.03), y - 0.08, z + 0.02], [s * x, y - 0.015, z + 0.01]], 0.005, BLACK, PLASTIC, 6);
      const shell = new THREE.SphereGeometry(1, this.sides(16), this.fine ? 8 : 4, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2);
      this.trim.add(shell.scale(0.066, 0.042, 0.03).translate(s * x, y, z), BLACK, PLASTIC);
      // The glass bulges, so it mirrors a wide sweep from the paving to the sky.
      const mirror = new THREE.RingGeometry(0, 1, this.sides(20), this.fine ? 6 : 1).rotateY(Math.PI);
      const at = mirror.attributes.position, out = mirror.attributes.normal, n = new THREE.Vector3();
      for (let i = 0; i < at.count; i++) out.setXYZ(i, ...n.set(at.getX(i) * 0.3, at.getY(i) * 0.3 + 0.06, -1).normalize());
      this.trim.add(mirror.scale(0.062, 0.038, 1).translate(s * x, y, z - 0.001), '#dfe6ea', { rough: [0.02, 1] });
    }
  }

  grips(half, y, z, sweep) {
    for (const s of [-1, 1]) {
      this.tube([[s * (half - 0.12), y, z], [s * half, y - 0.005, z - sweep]], 0.017, BLACK, RUBBER, 10);
      this.tube([[s * (half - 0.14), y, z + 0.03], [s * (half - 0.08), y - 0.004, z + 0.055], [s * (half - 0.005), y - 0.012, z + 0.045]], 0.0055, SILVER, ALLOY, 6);
      if (this.fine) {
        this.box(0.022, 0.012, 0.016, s * (half - 0.155), y + 0.021, z - 0.009, s > 0 ? '#bb2c20' : '#727a81', PLASTIC);
        this.box(0.024, 0.01, 0.012, s * (half - 0.155), y, z - 0.02, DARK, PLASTIC);
      }
      this.box(0.05, 0.045, 0.05, s * (half - 0.155), y, z + 0.005, BLACK, PLASTIC);
    }
  }

  // The scale faces the rider. Its local +Y points up the dash.
  cluster(y, z) {
    if (!this.fine) return;
    const face = new Parts();
    const disc = (x, y, r, depth, colour) => face.add(new THREE.CircleGeometry(r, 32).translate(x, y, depth), colour);
    const dial = (x, r, span, count) => {
      disc(x, 0, r, 0.001, SILVER);
      disc(x, 0, r - 0.003, 0.002, '#101822');
      for (let i = 0; i <= count; i++) {
        const major = i % 2 === 0, angle = span * (0.5 - i / count);
        const tick = new THREE.PlaneGeometry(major ? 0.003 : 0.0015, r * (major ? 0.18 : 0.1));
        face.add(tick.translate(0, r * 0.79, 0.003).rotateZ(angle).translate(x, 0, 0), i > count * 0.8 ? '#ff542f' : '#f2f6ee');
      }
      disc(x, 0, 0.006, 0.006, SILVER);
    };
    face.add(loft([[0, 0, 0, 0], [0, 0, 0.113, 0.065, 4], [0, -0.025, 0.12, 0.069, 4],
      [0, -0.085, 0.087, 0.046, 3], [0, -0.086, 0, 0]], { sides: 24, steps: 1 }), BLACK, PLASTIC);
    // Seven-segment labels keep the scale legible without a canvas texture.
    const strokes = { 0: 'abcdef', 1: 'bc', 2: 'abdeg', 4: 'bcfg', 6: 'acdefg', 8: 'abcdefg' };
    const digits = [];
    const digit = (x, y, value) => {
      for (const stroke of strokes[value]) {
        const i = 'abcdefg'.indexOf(stroke), horizontal = i % 3 === 0;
        const cx = x + [0, 2, 2, 0, -2, -2, 0][i] * 0.001;
        const cy = y + [4, 2, -2, -4, -2, 2, 0][i] * 0.001;
        const w = horizontal ? 0.002 : 0.0005, h = horizontal ? 0.0005 : 0.002;
        digits.push(cx - w, cy - h, 0.004, cx + w, cy - h, 0.004, cx + w, cy + h, 0.004,
          cx + w, cy + h, 0.004, cx - w, cy + h, 0.004, cx - w, cy - h, 0.004);
      }
    };
    for (let i = 0; i <= 5; i++) {
      const a = 2.2 - i * 0.88, x = -0.036 - Math.sin(a) * 0.034, y = Math.cos(a) * 0.034;
      const label = String(i * 20);
      for (let j = 0; j < label.length; j++) digit(x + (j - (label.length - 1) / 2) * 0.006, y, label[j]);
    }
    const labels = new THREE.BufferGeometry();
    labels.setAttribute('position', new THREE.Float32BufferAttribute(digits, 3));
    labels.computeVertexNormals();
    face.add(labels, '#eef3ed');
    dial(-0.036, 0.058, 4.4, 20);
    dial(0.064, 0.031, 2.4, 8);
    face.add(new THREE.PlaneGeometry(0.003, 0.024).translate(0, 0.01, 0.004).rotateZ(-0.4).translate(0.064, 0, 0), '#ff6024');
    for (const x of [0.049, 0.079]) {
      for (const y of [-0.009, -0.013, -0.017]) {
        if (x > 0.064 && y === -0.017) continue;
        face.add(new THREE.PlaneGeometry(0.005, 0.001).translate(x, y, 0.004), SILVER);
      }
      face.add(new THREE.PlaneGeometry(0.001, 0.009).translate(x - 0.002, -0.013, 0.004), SILVER);
    }
    for (const [i, colour] of ['#49d993', '#ffa520', '#51abff'].entries()) disc(0.042 + i * 0.02, -0.04, 0.006, 0.003, colour);
    // Bake the scale into the steering trim, including on parked bikes.
    // Pre-mirror the labels so the final reflection keeps them readable.
    const mount = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.94, Math.PI, 0));
    mount.setPosition(0, y, z);
    this.trim.list.push(mirrored(face.build().applyMatrix4(mount)));
    this.dial = mount.multiply(new THREE.Matrix4().makeTranslation(-0.036, 0, 0.005));
  }

  // Plates carry marks instead of characters, so no real vehicle is shown.
  plate(y, z, tilt, front = -1) {
    const put = (g, colour) => this.trim.add((front < 0 ? g.rotateY(Math.PI) : g).rotateX(tilt).translate(0, y, z), colour, { rough: [0.45, 0] });
    put(new THREE.BoxGeometry(0.21, 0.1, 0.004), '#e8e7e0');
    if (!this.fine) return;
    for (let row = 0; row < 2; row++) for (let k = 0; k < 4; k++) put(new THREE.PlaneGeometry(0.024, 0.03).translate(-0.06 + k * 0.04, 0.021 - row * 0.042, 0.0035), '#2a2c2e');
  }

  // Coil spring around a damper.
  shock(x, a, b) {
    this.tube([[x, ...a], [x, ...b]], 0.012, SILVER, CHROME, 8);
    if (!this.fine) return this.tube([[x, ...a], [x, ...b]], 0.024, DARK, STEEL, 6);
    const from = new THREE.Vector3(x, ...a), d = new THREE.Vector3(x, ...b).sub(from), points = [];
    const u = new THREE.Vector3(1, 0, 0), v = new THREE.Vector3().crossVectors(d, u).normalize();
    for (let i = 0; i <= 72; i++) {
      const t = i / 72, p = t * Math.PI * 18;
      points.push(from.clone().addScaledVector(d, 0.14 + t * 0.7).addScaledVector(u, Math.cos(p) * 0.025).addScaledVector(v, Math.sin(p) * 0.025));
    }
    this.trim.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 108, 0.0055, 5), '#b8242a', PLASTIC);
    this.tube([[x, a[0] + (b[0] - a[0]) * 0.84, a[1] + (b[1] - a[1]) * 0.84], [x, ...b]], 0.024, DARK, STEEL, 8);
  }

  build(names = Object.keys(this.groups)) {
    return ['paint', 'trim'].map((kind) => {
      const parts = new Parts();
      for (const name of names) parts.list.push(...this.groups[name][kind].list);
      return mirrored(parts.build());
    });
  }
}

function motorcycle(fine) {
  const b = new Bike(fine), axle = 0.66, r = 0.3;
  b.to('front').wheel(axle, r, 0.082, 0.222, { disc: true });
  b.to('rear').wheel(-axle, r, 0.1, 0.215);
  b.to('steer');
  // Forks, clamps and front guard.
  for (const s of [-1, 1]) {
    b.tube([[s * 0.078, r, axle + 0.01], [s * 0.078, 0.6, axle - 0.095]], 0.024, '#7d8184', CASTING, 12);
    b.tube([[s * 0.078, 0.56, axle - 0.082], [s * 0.078, 0.97, axle - 0.225]], 0.0165, SILVER, CHROME, 10);
    b.tube([[s * 0.066, 0.43, axle - 0.03], [s * 0.06, 0.61, axle - 0.03]], 0.006, DARK, STEEL, 6);
  }
  for (const [y, z] of [[0.79, axle - 0.165], [0.95, axle - 0.22]]) b.box(0.21, 0.03, 0.07, 0, y, z, DARK, CASTING, -0.34);
  b.guard(b.paint, axle, r + 0.023, r, 0.062, 0.46, 2.8, '#ffffff', { rough: [0.3, 0] });
  b.box(0.03, 0.09, 0.05, 0.075, r + 0.07, axle - 0.09, DARK, CASTING);
  // Headlamp in a small painted fairing with a smoked visor.
  b.shell([[0.88, axle + 0.045, 0.086, 0.085, 3], [0.883, axle + 0.02, 0.102, 0.1, 3], [0.905, axle - 0.06, 0.105, 0.11, 2.8], [0.94, axle - 0.13, 0.105, 0.098, 3], [0.95, axle - 0.22, 0.065, 0.06]]);
  b.lamp(0, 0.88, axle + 0.056, 0.088, 0.064, '#dfe6e9', 1, 0.1);
  b.body([[0.965, axle + 0.02, 0.09, 0.018, 3], [1.045, axle - 0.03, 0.105, 0.014, 3], [1.11, axle - 0.115, 0.093, 0.001, 3]], '#17191b', GLOSS);
  b.body([[0.985, axle - 0.1, 0.085, 0.012, 3], [1.02, axle - 0.13, 0.1, 0.035, 3], [1.01, axle - 0.19, 0.08, 0.03, 3], [1.0, axle - 0.2, 0.01, 0.01]], BLACK, PLASTIC);
  // Bar, grips and cables.
  b.tube([[-0.24, 1.035, 0.37], [-0.14, 1.03, 0.41], [-0.07, 0.985, 0.44], [0.07, 0.985, 0.44], [0.14, 1.03, 0.41], [0.24, 1.035, 0.37]], 0.011, BLACK, STEEL, 8);
  b.cluster(1.055, 0.477);
  b.grips(0.36, 1.035, 0.37, 0.05);
  b.mirrors(0.33, 1.235, 0.39, 0.215);
  for (const s of [-1, 1]) b.tube([[s * 0.2, 1.03, 0.41], [s * 0.15, 1.02, 0.52], [s * 0.05, 0.9, 0.5], [s * 0.03, 0.74, 0.4]], 0.0045, BLACK, PLASTIC, 5);
  for (const s of [-1, 1]) {
    b.tube([[s * 0.09, 0.83, axle - 0.05], [s * 0.18, 0.83, axle - 0.05]], 0.007, BLACK, PLASTIC, 6);
    b.body([[0.83, axle - 0.005, 0.026, 0.017], [0.83, axle - 0.03, 0.034, 0.022], [0.83, axle - 0.08, 0.012, 0.01]], '#d9801f', LENS, { x: s * 0.2 });
  }
  b.to('frame');
  for (const s of [-1, 1]) {
    b.tube([[s * 0.06, 0.73, -0.82], [s * 0.16, 0.73, -0.82]], 0.007, BLACK, PLASTIC, 6);
    b.body([[0.73, -0.78, 0.012, 0.01], [0.73, -0.82, 0.034, 0.022], [0.73, -0.85, 0.026, 0.017]], '#d9801f', LENS, { x: s * 0.18 });
  }
  // Tank with knee recesses, side panels and tail.
  b.panel([[0.423, 0.74, 0.89, 0.055], [0.35, 0.71, 0.948, 0.122], [0.23, 0.705, 0.967, 0.145],
    [0.14, 0.718, 0.965, 0.138, 0.015], [0.04, 0.73, 0.92, 0.112, 0.026], [-0.09, 0.746, 0.834, 0.09, 0.012]]);
  b.round([[0, 0], [0.03, 0], [0.032, 0.006], [0.028, 0.012], [0, 0.013]], 0, 0, 0, SILVER, CHROME, 18);
  b.trim.list.at(-1).rotateZ(Math.PI / 2).rotateX(-0.03).translate(0, 0.963, 0.2);
  b.panel([[0.015, 0.62, 0.724, 0.095], [-0.075, 0.51, 0.737, 0.122], [-0.19, 0.535, 0.746, 0.134],
    [-0.34, 0.662, 0.752, 0.123], [-0.39, 0.702, 0.75, 0.111]]);
  b.box(0.179, 0.085, 0.37, 0, 0.72, -0.145, BLACK, PLASTIC);
  b.shell([[0.735, -0.3, 0.09, 0.03], [0.745, -0.45, 0.115, 0.05, 2.6], [0.785, -0.7, 0.09, 0.05, 2.6], [0.815, -0.86, 0.055, 0.032, 2.4], [0.82, -0.88, 0.02, 0.01]]);
  b.body([[0.79, 0.0, 0.05, 0.02], [0.805, -0.06, 0.105, 0.045, 2.8], [0.795, -0.25, 0.14, 0.05, 3], [0.797, -0.37, 0.145, 0.05, 5], [0.832, -0.455, 0.143, 0.054, 5], [0.835, -0.6, 0.132, 0.05, 5], [0.85, -0.76, 0.085, 0.035, 2.6], [0.85, -0.8, 0.02, 0.01]], '#17181a', VINYL);
  for (const s of [-1, 1]) b.tube([[s * 0.12, 0.79, -0.52], [s * 0.135, 0.84, -0.64], [s * 0.1, 0.875, -0.85], [0, 0.88, -0.89]], 0.011, DARK, STEEL, 8);
  b.lamp(0, 0.775, -0.885, 0.07, 0.036, '#b3121b', -1, -0.2);
  // Rear guard, plate and frame.
  b.guard(b.trim, -axle, r + 0.055, r, 0.07, 1.25, 3.0, BLACK, PLASTIC);
  if (fine) b.tube([[0, 0.593, -0.76], [0, 0.675, -0.811], [0, 0.737, -0.852]], 0.042, BLACK, PLASTIC);
  b.box(0.12, 0.2, 0.012, 0, 0.665, -0.862, BLACK, PLASTIC, 0.35);
  b.plate(0.61, -0.894, 0.35);
  b.tube([[0, 0.82, 0.42], [0, 0.62, 0.33], [0, 0.3, 0.2], [0, 0.25, 0.05]], 0.021, BLACK, STEEL);
  b.tube([[0, 0.76, 0.35], [0, 0.72, 0], [0, 0.7, -0.35], [0, 0.72, -0.75]], 0.022, BLACK, STEEL);
  for (const s of [-1, 1]) {
    b.tube([[s * 0.08, 0.34, -0.12], [s * 0.095, r, -axle]], 0.019, BLACK, STEEL);
    b.tube([[s * 0.06, 0.7, -0.2], [s * 0.07, 0.4, -0.1]], 0.015, BLACK, STEEL);
    b.shock(s * 0.115, [r + 0.01, -axle + 0.03], [0.66, -0.47]);
    b.tube([[s * 0.1, 0.33, -0.14], [s * 0.2, 0.33, -0.16]], 0.013, BLACK, RUBBER);
    b.tube([[s * 0.09, 0.42, -0.42], [s * 0.19, 0.43, -0.42]], 0.012, BLACK, RUBBER);
  }
  // Engine: crankcase with round side covers, finned barrel and head.
  b.body([[0.37, 0.17, 0.08, 0.07], [0.35, 0.12, 0.11, 0.115, 3], [0.35, -0.08, 0.115, 0.115, 3], [0.38, -0.15, 0.08, 0.06]], '#5b5f62', CASTING);
  for (const [x, y, z, q] of [[0.115, 0.34, 0.05, 0.095], [0.115, 0.35, -0.08, 0.06], [-0.115, 0.34, 0.05, 0.085]]) {
    const s = Math.sign(x);
    b.round([[0, 0.035 * s], [q * 0.8, 0.032 * s], [q, 0.015 * s], [q, -0.01 * s]], x, y, z, '#898d90', CASTING, 22);
  }
  const fins = fine ? 9 : 4;
  for (let k = 0; k < fins; k++) b.trim.add(new THREE.BoxGeometry(0.17, 0.007, 0.15).translate(0, 0.46 + k * 0.17 / fins, 0).rotateX(0.2), '#75797c', CASTING);
  b.trim.add(new THREE.BoxGeometry(0.12, 0.2, 0.11).translate(0, 0.53, 0).rotateX(0.2), '#47494c', CASTING);
  b.trim.add(new THREE.BoxGeometry(0.14, 0.07, 0.13).translate(0, 0.655, 0).rotateX(0.2), '#6b6f72', CASTING);
  b.body([[0.6, -0.06, 0.03, 0.03], [0.6, -0.1, 0.075, 0.075, 3], [0.6, -0.22, 0.075, 0.075, 3], [0.6, -0.25, 0.04, 0.04]], BLACK, PLASTIC);
  b.tube([[0.02, 0.6, 0.19], [0.05, 0.56, 0.27], [0.09, 0.4, 0.29], [0.12, 0.24, 0.17], [0.13, 0.21, -0.05], [0.14, 0.24, -0.25]], 0.019, '#8d8378', CHROME, 12);
  b.body([[0.24, -0.22, 0.02, 0.02], [0.25, -0.28, 0.045, 0.045], [0.3, -0.62, 0.052, 0.052], [0.335, -0.86, 0.046, 0.046], [0.337, -0.88, 0.026, 0.026]], DARK, STEEL, { x: 0.155 });
  b.body([[0.263, -0.32, 0.006, 0.02, 3], [0.278, -0.4, 0.01, 0.036, 3], [0.305, -0.6, 0.01, 0.036, 3], [0.325, -0.78, 0.005, 0.02, 3]], SILVER, CHROME, { x: 0.199 });
  b.body([[0.33, -0.1, 0.012, 0.03, 3], [0.33, -0.2, 0.014, 0.05, 3], [0.32, -0.62, 0.014, 0.05, 3], [0.31, -0.72, 0.012, 0.03, 3]], BLACK, PLASTIC, { x: -0.115 });
  b.tube([[0.132, 0.35, -0.075], [0.163, 0.37, -0.1], [0.166, 0.5, -0.17]], 0.009, SILVER, ALLOY);
  b.tube([[0.16, 0.5, -0.17], [0.224, 0.5, -0.17]], 0.013, BLACK, RUBBER);
  b.tube([[0, 0.56, 0.08], [0, 0.53, 0.01], [0, 0.56, -0.09]], 0.037, DARK, CASTING);
  b.box(0.16, 0.046, 0.16, 0, 0.68, 0.14, DARK, CASTING, 0.2);
  if (fine) {
    for (const [z, y] of [[-0.4, 0.278], [-0.714, 0.32]]) b.round([[0, 0], [0.007, 0], [0.007, 0.005]], 0.21, y, z, DARK, STEEL, 8);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 6; i++) {
        const a = Math.PI * i / 3;
        b.round([[0, 0], [0.007, 0], [0.007, 0.007 * s]], s * 0.142, 0.34 + 0.067 * Math.sin(a), 0.05 + 0.067 * Math.cos(a), DARK, STEEL, 8);
      }
      b.round([[0, 0], [0.047, 0], [0.049, -0.009 * s]], s * 0.153, 0.34, 0.05, '#565b60', CASTING);
      b.tube([[s * 0.09, 0.47, -0.38], [s * 0.08, 0.67, -0.55]], 0.014, DARK, STEEL);
      b.tube([[s * 0.08, 0.48, 0.035], [s * 0.08, 0.66, 0.073]], 0.009, SILVER, CASTING);
    }
    b.trim.add(new THREE.CircleGeometry(0.023, 16).rotateY(Math.PI).translate(0.155, 0.337, -0.881), BLACK, RUBBER);
  }
  // Side stand on the left, so the parked bike leans on it.
  b.to('stand').tube([[-0.1, 0.26, -0.02], [-0.2, 0.08, 0.05], [-0.235, 0.026, 0.075]], 0.011, BLACK, STEEL);
  return b;
}

function scooter(fine) {
  const b = new Bike(fine), front = 0.61, rear = -0.58, r = 0.225;
  b.to('front').wheel(front, r, 0.09, 0.142);
  b.to('rear').wheel(rear, r, 0.09, 0.142);
  b.to('steer');
  b.guard(b.paint, front, r + 0.015, r, 0.068, 0.63, 2.59, '#ffffff', { rough: [0.3, 0] });
  for (const s of [-1, 1]) b.tube([[s * 0.065, r, front], [s * 0.066, 0.42, front - 0.04]], 0.018, DARK, STEEL, 8);
  b.to('frame');
  // Leg shield: painted outside, dark plastic inside.
  // Apron height, half width and nose depth. Both skins meet along the edge.
  const profile = [[0.29, 0.159, 0.423], [0.39, 0.173, 0.467], [0.49, 0.184, 0.56],
    [0.57, 0.21, 0.59], [0.72, 0.237, 0.568], [0.805, 0.231, 0.53],
    [0.85, 0.195, 0.505], [0.88, 0.09, 0.473], [0.955, 0.067, 0.457]];
  const apron = (inner) => profile.map(([y, w, z]) => {
    const half = [[0, 0], [0.08, 0.012], [0.66, 0.066], [0.93, 0.103], [1, 0.14]];
    const row = half.map(([x, d]) => [w * x, y, inner ? 0.347 + x * 0.024 : Math.max(0.378, z - d)]);
    row.at(-1)[2] = 0.371;
    return [...row.slice(1).reverse().map(([x, y, z]) => [-x, y, z]), ...row];
  });
  const outside = apron(false), inside = apron(true);
  b.paint.add(skin(outside.slice(2), null, true), '#ffffff');
  b.trim.add(skin(outside.slice(0, 3), null, true), DARK, PLASTIC);
  b.trim.add(skin(inside), '#34373a', PLASTIC);
  for (const i of [0, outside.length - 1]) b.trim.add(skin([outside[i], inside[i]]), DARK, PLASTIC);
  b.body([[0.658, 0.47, 0.139, 0.096, 5], [0.65, 0.318, 0.13, 0.087, 5], [0.65, 0.316, 0, 0]], DARK, PLASTIC);
  b.box(0.214, 0.024, 0.04, 0, 0.733, 0.333, BLACK, RUBBER);
  b.box(0.085, 0.009, 0.008, 0, 0.705, 0.315, SILVER, ALLOY);
  for (const side of [-1, 1]) {
    const indicator = [[0.076, 0.666, 0.546], [0.151, 0.742, 0.5], [0.199, 0.797, 0.443]];
    for (const [radius, depth, tint] of [[0.028, 0, BLACK], [0.019, 0.006, '#ff9b29']]) {
      const rows = indicator.map(([x, y, z], i) => {
        const r = i === 1 ? radius : radius * 0.28;
        return [[side * (x - r), y + r, z + depth], [side * x, y, z + depth + 0.007], [side * (x + r), y - r, z + depth]];
      });
      b.trim.add(skin(rows), tint, LENS);
    }
  }
  b.to('steer');
  b.shell([[0.988, 0.555, 0.125, 0.061, 4], [0.991, 0.516, 0.151, 0.068, 4],
    [1, 0.447, 0.186, 0.063, 3], [1, 0.39, 0.126, 0.057, 4], [1, 0.355, 0, 0]]);
  b.lamp(0, 0.988, 0.561, 0.116, 0.05, '#dfe6e9', 1, 0.12);
  b.body([[1.043, 0.574, 0.123, 0.004], [1.05, 0.535, 0.144, 0.008, 3], [1.048, 0.482, 0.12, 0.006]], DARK, GLOSS);
  b.body([[1.055, 0.45, 0.05, 0.008], [1.06, 0.42, 0.085, 0.018, 3], [1.045, 0.37, 0.075, 0.015, 3], [1.04, 0.36, 0.01, 0.005]], BLACK, GLOSS);
  b.tube([[-0.24, 1.0, 0.41], [0, 0.99, 0.43], [0.24, 1.0, 0.41]], 0.012, BLACK, STEEL);
  for (const s of [-1, 1]) b.tube([[s * 0.19, 1, 0.42], [s * 0.145, 0.967, 0.412], [0, 0.915, 0.425]], 0.005, BLACK, PLASTIC, 5);
  b.cluster(1.056, 0.362);
  b.grips(0.345, 1.0, 0.41, 0.03);
  b.mirrors(0.32, 1.2, 0.42, 0.2);
  b.tube([[0, 0.42, 0.55], [0, 0.95, 0.42]], 0.03, DARK, STEEL);
  b.to('frame');
  // Floorboard with rubber strips.
  b.body([[0.34, 0.446, 0.132, 0.04, 5], [0.292, 0.36, 0.165, 0.035, 8], [0.292, 0.04, 0.165, 0.035, 8], [0.306, -0.09, 0.14, 0.036, 5], [0.31, -0.11, 0, 0]], '#2b2e30', PLASTIC);
  if (fine) for (let k = -2; k <= 2; k++) b.box(0.03, 0.006, 0.36, k * 0.055, 0.327, 0.2, BLACK, RUBBER);
  // A narrow central tub sits behind the rider's calves. The flanks sweep
  // back from the floor rails, with a return lip over the dark tub.
  b.body([[0.326, 0.029, 0, 0], [0.47, -0.021, 0.094, 0.166, 3, -0.24],
    [0.525, -0.092, 0.124, 0.215, 4], [0.554, -0.24, 0.143, 0.19, 4],
    [0.613, -0.49, 0.157, 0.145, 4], [0.668, -0.697, 0.139, 0.093, 3],
    [0.69, -0.853, 0.091, 0.056, 3], [0.69, -0.868, 0, 0]], DARK, PLASTIC);
  for (const side of [-1, 1]) {
    const sections = [
      [0.397, 0.287, 0.409, 0.164], [0.342, 0.269, 0.346, 0.169], [0.048, 0.269, 0.345, 0.169],
      [-0.038, 0.283, 0.382, 0.159], [-0.115, 0.308, 0.572, 0.146], [-0.186, 0.35, 0.697, 0.163],
      [-0.337, 0.418, 0.729, 0.193], [-0.542, 0.511, 0.749, 0.188], [-0.704, 0.598, 0.744, 0.154],
      [-0.81, 0.686, 0.735, 0.105],
    ];
    const rows = sections.map(([z, low, high, w]) => {
      const shape = [[-0.047, 0.08], [-0.014, 0], [-0.006, 0.4], [0, 0.59], [-0.001, 0.62],
        [-0.018, 0.94], [-0.033, 1], [-0.065, 0.98], [-0.065, 0.1], [-0.047, 0.08]];
      return shape.map(([dx, t]) => [side * (w + dx), low + (high - low) * t, z]);
    });
    for (const end of [rows[0], rows.at(-1)]) {
      b.paint.add(skin([end, end.map(() => end[0])]), '#ffffff');
    }
    b.paint.add(skin(rows, null, side < 0), '#ffffff');
    if (fine) {
      b.tube(rows.slice(4).map((row) => row[3]), 0.003, SILVER, ALLOY, 5);
      b.tube(rows.slice(4).map((row) => row[6]), 0.005, BLACK, RUBBER, 5);
    }
  }
  if (fine) for (let i = 0; i < 5; i++) {
    const z = -0.31 - i * 0.032;
    b.box(0.013, 0.063, 0.016, -0.19, 0.51 + i * 0.015, z, BLACK, PLASTIC, -0.46);
  }
  b.body([[0.745, 0.06, 0.05, 0.02], [0.765, 0.01, 0.115, 0.05, 2.8], [0.775, -0.18, 0.145, 0.055, 3], [0.775, -0.33, 0.155, 0.058, 3], [0.8, -0.5, 0.14, 0.058, 3], [0.795, -0.68, 0.1, 0.045, 2.6], [0.785, -0.74, 0.02, 0.01]], '#1b1c1e', VINYL);
  b.tube([[-0.13, 0.74, -0.55], [-0.135, 0.775, -0.72], [-0.08, 0.79, -0.87], [0.08, 0.79, -0.87], [0.135, 0.775, -0.72], [0.13, 0.74, -0.55]], 0.0125, SILVER, ALLOY, 10);
  b.lamp(0, 0.685, -0.88, 0.085, 0.04, '#b3121b', -1, -0.25);
  for (const s of [-1, 1]) b.trim.add(new THREE.SphereGeometry(1, b.sides(12), fine ? 8 : 4).scale(0.032, 0.024, 0.02).rotateY(s * 0.6).translate(s * 0.115, 0.68, -0.842), '#d9801f', LENS);
  b.guard(b.trim, rear, r + 0.06, r, 0.065, 1.2, 3.25, BLACK, PLASTIC);
  b.box(0.12, 0.17, 0.01, 0, 0.543, -0.83, BLACK, PLASTIC, 0.3);
  b.plate(0.51, -0.852, 0.3);
  // Drive casing on the left, silencer on the right.
  b.body([[0.26, -0.12, 0.03, 0.05], [0.25, -0.2, 0.045, 0.085, 2.8], [0.24, -0.42, 0.045, 0.075, 2.8], [0.235, -0.58, 0.045, 0.09, 2.4], [0.235, -0.68, 0.02, 0.03]], '#5f6366', CASTING, { x: -0.105 });
  b.round([[0, -0.012], [0.06, -0.01], [0.066, 0.004]], -0.155, 0.25, -0.24, '#85898c', CASTING, 20);
  b.body([[0.3, -0.12, 0.05, 0.05], [0.31, -0.2, 0.08, 0.09, 3], [0.31, -0.4, 0.07, 0.08, 3], [0.3, -0.46, 0.03, 0.03]], '#3b3e41', CASTING);
  b.tube([[0.05, 0.25, -0.18], [0.1, 0.18, -0.24], [0.125, 0.2, -0.38]], 0.017, '#7d766d', CHROME, 10);
  b.body([[0.215, -0.36, 0.02, 0.02], [0.22, -0.41, 0.05, 0.058], [0.265, -0.7, 0.05, 0.058], [0.29, -0.84, 0.042, 0.05], [0.292, -0.86, 0.015, 0.015]], '#2b2d2f', STEEL, { x: 0.13 });
  b.body([[0.255, -0.44, 0.006, 0.03, 3], [0.265, -0.5, 0.01, 0.042, 3], [0.29, -0.68, 0.01, 0.04, 3], [0.3, -0.74, 0.005, 0.025, 3]], '#9da1a4', CHROME, { x: 0.178 });
  if (fine) {
    b.round([[0, 0], [0.048, 0], [0.056, 0.01]], -0.155, 0.235, rear, DARK, CASTING, 18);
    for (let i = 0; i < 5; i++) b.box(0.012, 0.006, 0.09, -0.152, 0.218 + i * 0.014, -0.393, DARK, CASTING);
    b.tube([[0, 0.46, -0.71], [0, 0.495, -0.805], [0, 0.54, -0.829]], 0.021, DARK, PLASTIC);
  }
  b.shock(-0.1, [r + 0.02, rear + 0.02], [0.5, -0.46]);
  b.to('stand').tube([[-0.08, 0.24, -0.1], [-0.19, 0.07, -0.03], [-0.225, 0.025, 0]], 0.01, BLACK, STEEL);
  return b;
}

function pointer() {
  return new THREE.BoxGeometry(0.003, 0.051, 0.001).translate(0, 0.019, 0);
}

function parkedBike(kind, far) {
  const bike = (kind === 'scooter' ? scooter : motorcycle)(far ? 0 : 1);
  if (!far) {
    const needle = pointer().rotateZ(2.2).applyMatrix4(bike.dial).toNonIndexed();
    bike.to('steer').trim.add(mirrored(needle), '#ff4615');
  }
  return bike.build();
}

const built = {};
let finishes;
const materials = () => finishes ??= {
  paint: lacquer(null, null, { roughness: 0.35, side: THREE.DoubleSide, clearcoatRoughness: 0.05, userData: { parkingReflection: 1 } }),
  trim: fittingsMaterial({ side: THREE.DoubleSide }),
};

// Returns the painted panels first, because they take the colour of each bike.
export function bikeMeshes(kind, count, { level = 0 } = {}) {
  const shape = built[kind + level] ??= parkedBike(kind, level > 0).map((g) => join(g, level > 1 ? 0.1 : 0)), { paint, trim } = materials();
  return [new THREE.InstancedMesh(shape[0], paint, count), new THREE.InstancedMesh(shape[1], trim, count)];
}

// Where the wheels, the steering head and the side stand turn. `rake` is how
// far the steering axis leans back.
export const BIKE_PIVOTS = {
  motorcycle: { front: [0, 0.3, 0.66], rear: [0, 0.3, -0.66], steer: [0, 0.95, 0.44], stand: [0.1, 0.26, -0.02], rake: 0.34 },
  scooter: { front: [0, 0.225, 0.61], rear: [0, 0.225, -0.58], steer: [0, 0.95, 0.42], stand: [0.08, 0.24, -0.1], rake: 0.24 },
};

// The same bike in separate pieces, for riding. Each moving piece is centred
// on its own pivot, and only the first mesh of the frame and steering is painted.
export function bikePieces(kind) {
  const bike = (kind === 'scooter' ? scooter : motorcycle)(1), { paint, trim } = materials(), pivots = BIKE_PIVOTS[kind], pieces = {};
  for (const name of Object.keys(bike.groups)) {
    const at = pivots[name] ?? [0, 0, 0];
    pieces[name] = bike.build([name]).map((g, i) => [g, i ? trim : paint]).filter(([g]) => g.attributes.position.count)
      .map(([g, material]) => new THREE.InstancedMesh(g.translate(-at[0], -at[1], -at[2]), material, 1));
  }
  const panel = new THREE.Group();
  panel.applyMatrix4(bike.dial);
  panel.position.sub(new THREE.Vector3(...pivots.steer));
  const needle = new THREE.Mesh(pointer(), new THREE.MeshBasicMaterial({ color: '#ff4615' }));
  needle.name = 'speedometer';
  panel.add(needle);
  // Live 1st-person rear-view mirror panes sitting 2 mm in front of the static oval mirror glass.
  const mirrorMat = new THREE.MeshBasicMaterial({ color: '#eef3f5' });
  const mirrors = new THREE.Group();
  mirrors.visible = false;
  if (bike.mirrorPos) {
    const [mx, my, mz] = bike.mirrorPos;
    const [sx, sy, sz] = pivots.steer;
    const mapUv = (g, u0, u1, v0, v1) => {
      const { uv } = g.attributes;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + (u1 - u0) * uv.getX(i), v0 + (v1 - v0) * uv.getY(i));
      return g;
    };
    for (const [s, u0, u1] of [[-1, 0.52, 0.02], [1, 0.98, 0.48]]) {
      const pane = new THREE.Mesh(
        mapUv(new THREE.CircleGeometry(1, 24).scale(0.06, 0.036, 1).rotateY(Math.PI).translate(s * mx - sx, my - sy, mz - 0.003 - sz), u0, u1, 0.18, 0.82),
        mirrorMat,
      );
      mirrors.add(pane);
    }
  }
  return { pieces, pivots, panel, needle, mirrors, mirrorMat };
}
