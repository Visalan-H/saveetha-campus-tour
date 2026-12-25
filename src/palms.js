import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);

// How many leaflets each frond side carries and how wide they are drawn, from
// arm's length to the far side of campus. Wider leaflets keep the same shade.
export const PALM_DETAIL = [
  { leaflets: 78, width: 0.042, bent: true, rib: 9, rings: 34, sides: 18 },
  { leaflets: 44, width: 0.12, bent: false, rib: 5, rings: 14, sides: 10 },
  { leaflets: 17, width: 0.36, bent: false, rib: 0, rings: 6, sides: 6 },
  { leaflets: 7, width: 0.8, bent: false, rib: 0, rings: 3, sides: 4 },
];

class Triangles {
  position = [];
  normal = [];
  color = [];

  add(points, normal, colors) {
    points.forEach((p, i) => {
      this.position.push(p.x, p.y, p.z);
      this.normal.push(normal.x, normal.y, normal.z);
      this.color.push(...colors[i]);
    });
  }

  build() {
    const g = new THREE.BufferGeometry();
    for (const name of ['position', 'normal', 'color']) g.setAttribute(name, new THREE.Float32BufferAttribute(this[name], 3));
    return g;
  }
}

// Decides every frond once, so all levels of detail share one silhouette.
// Plume palms arch out and hang almost straight down round the neck, in a darker green.
// `neck` is where the smooth green neck starts, as a share of the trunk. `tones` colour the
// newest, the full-grown and the oldest fronds.
export function palmPlan(r, { height, girth = 0.2, fronds = 20, reach = 3.4, lean = 0.1, plume = false, neck = 0.87,
  tones = plume ? ['#66784a', '#3c5035', '#5f5a3a'] : ['#7f9f49', '#4b6d31', '#6b6a35'] }) {
  const list = [];
  for (let f = 0; f < fronds; f++) {
    // Zero is the newest upright frond and one the oldest hanging frond.
    const age = (f + 0.5) / fronds;
    list.push({
      age, az: f * 2.39996 + r() * 0.35, elev: (plume ? 1.3 - age * 0.95 : 1.36 - age * 1.5) + (r() - 0.5) * 0.18,
      curl: (plume ? 2.15 : 1.3) + age * 0.35 + r() * 0.45, side: (r() - 0.5) * 0.5,
      length: reach * (0.82 + 0.18 * Math.sin(age * Math.PI) + r() * 0.16), seed: Math.floor(r() * 1e6),
    });
  }
  return { height, girth, list, plume, neck, tones, lean: (r() - 0.5) * 2 * lean, twist: r() * 6.28, seed: r() * 100 };
}

const hash = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };

function trunk(plan, detail) {
  const { height, girth, lean, twist, seed, plume, neck } = plan;
  const position = [], uv = [], color = [], index = [], { rings, sides } = detail;
  for (let i = 0; i <= rings; i++) {
    const t = i / rings, y = height * t - 0.12;
    // Swollen foot, a long even shaft, then the smooth green neck.
    const shaft = girth * (1 + 0.62 * Math.exp(-t * height / 0.42) + 0.13 * Math.sin(Math.min(1, t / 0.7) * Math.PI));
    const k = THREE.MathUtils.smoothstep(t, neck - 0.012, neck + 0.012);
    const green = girth * (0.98 + 0.12 * Math.sin((t - neck) / (1 - neck) * Math.PI) - 0.42 * Math.max(0, (t - neck) / (1 - neck)) ** 2);
    const rad = THREE.MathUtils.lerp(shaft, green, k);
    const cx = Math.cos(twist) * lean * height * t * t, cz = Math.sin(twist) * lean * height * t * t;
    for (let j = 0; j <= sides; j++) {
      const a = j / sides * Math.PI * 2, wobble = 1 + 0.025 * Math.sin(a * 3 + seed + t * 9);
      position.push(cx + Math.cos(a) * rad * wobble, y, cz + Math.sin(a) * rad * wobble);
      uv.push(j / sides, k ? 0.02 + t * 0.05 : t * height / 3.4);
      const damp = 0.74 + 0.26 * THREE.MathUtils.smoothstep(t * height, 0, 0.9);
      color.push(...(plume ? [[0.86, 0.46], [0.88, 0.55], [0.92, 0.36]] : [[0.86, 0.62], [0.88, 1.0], [0.92, 0.4]]).map(([a0, b0]) => THREE.MathUtils.lerp(a0 * damp, b0, k)));
    }
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < sides; j++) {
    const a = i * (sides + 1) + j, b = a + sides + 1;
    index.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

function crown(plan, detail) {
  const out = new Triangles(), { height, lean, twist, plume } = plan;
  const top = new THREE.Vector3(Math.cos(twist) * lean * height, height - 0.2, Math.sin(twist) * lean * height);
  const [fresh, deep, old] = plan.tones.map((tone) => new THREE.Color(tone)), c = new THREE.Color(), rib = new THREE.Color('#8f9a58');
  const steps = 26, p = new THREE.Vector3(), t0 = new THREE.Vector3(), d = new THREE.Vector3(), n = new THREE.Vector3(), w = new THREE.Vector3();
  for (const frond of plan.list) {
    const out2d = new THREE.Vector3(Math.cos(frond.az), 0, Math.sin(frond.az)), across = new THREE.Vector3(-out2d.z, 0, out2d.x);
    // Walk along the rib so its length stays true while it bends over.
    const spine = [], tangent = [];
    p.copy(top).addScaledVector(out2d, 0.09);
    p.y -= frond.age * 0.28;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, a = Math.max(-1.5, frond.elev - frond.curl * t ** (plume ? 0.85 : 1.35));
      t0.copy(out2d).multiplyScalar(Math.cos(a)).addScaledVector(UP, Math.sin(a)).addScaledVector(across, frond.side * t * 0.7).normalize();
      spine.push(p.clone());
      tangent.push(t0.clone());
      p.addScaledVector(t0, frond.length / steps);
    }
    const at = (t) => { const s = t * steps, i = Math.min(steps - 1, Math.floor(s)); return [spine[i].clone().lerp(spine[i + 1], s - i), tangent[i]]; };
    for (let i = 0; i < detail.rib; i++) {
      const [a] = at(i / detail.rib), [b, dir] = at((i + 1) / detail.rib), ra = 0.03 * (1 - i / detail.rib) + 0.004, rb = 0.03 * (1 - (i + 1) / detail.rib) + 0.004;
      n.crossVectors(across, dir).normalize();
      const tone = [rib.r, rib.g, rib.b], tones = [tone, tone, tone];
      for (const s of [-1, 1]) {
        const side = across.clone().multiplyScalar(s), low = n.clone().multiplyScalar(-1.2);
        const pts = [a.clone().addScaledVector(side, ra), a.clone().addScaledVector(low, ra), b.clone().addScaledVector(side, rb), b.clone().addScaledVector(low, rb)];
        out.add([pts[0], pts[1], pts[2]], side, tones);
        out.add([pts[2], pts[1], pts[3]], side, tones);
      }
      out.add([a.clone().addScaledVector(across, -ra), a.clone().addScaledVector(across, ra), b], n, tones);
    }
    const count = detail.leaflets;
    for (let k = 0; k < count; k++) for (const s of [-1, 1]) {
      const id = frond.seed + k * 2.7 + s * 0.37, j1 = hash(id), j2 = hash(id + 5.1), j3 = hash(id + 9.7);
      const t = 0.13 + 0.86 * (k + j1 * 0.9) / count, [base, dir] = at(t);
      n.crossVectors(across, dir).normalize();
      if (n.y < 0) n.negate();
      // Leaflets leave the rib all round, which gives the plume its depth.
      const roll = (j2 - 0.42) * (plume ? 3.1 : 2.3), length = (plume ? 0.82 : 1) * (0.3 + 0.52 * Math.sin(Math.min(1, t * 1.16) * Math.PI) ** 0.7) * (0.85 + 0.3 * j3);
      d.copy(dir).multiplyScalar(0.62 + 0.5 * t).addScaledVector(across, s * Math.cos(roll)).addScaledVector(n, Math.sin(roll) * 0.8).normalize();
      const tip = base.clone().addScaledVector(d, length);
      tip.y -= length * length * (0.6 + 0.6 * j1);
      const mid = base.clone().addScaledVector(d, length * 0.46);
      mid.y -= length * length * 0.1;
      w.crossVectors(d, UP);
      if (w.lengthSq() < 1e-3) w.copy(across);
      w.normalize().addScaledVector(n, (j3 - 0.5) * 0.9).normalize().multiplyScalar(detail.width / 2);
      const face = new THREE.Vector3().crossVectors(w, d).normalize();
      if (face.y < 0) face.negate();
      face.addScaledVector(out2d, 0.25).addScaledVector(UP, 0.35).normalize();
      c.copy(fresh).lerp(deep, Math.min(1, frond.age * 2.6 + 0.15)).lerp(old, Math.max(0, frond.age - 0.78) * 2.4 * j2);
      const shade = (0.5 + 0.5 * Math.min(1, t * 1.7)) * (0.78 + 0.4 * j3) * (1.08 - 0.3 * frond.age);
      const root = [c.r * shade * 0.7, c.g * shade * 0.7, c.b * shade * 0.7], body = [c.r * shade, c.g * shade, c.b * shade], end = [c.r * shade * 1.25, c.g * shade * 1.18, c.b * shade * 0.95];
      const l = mid.clone().add(w), q = mid.clone().sub(w);
      if (detail.bent) {
        out.add([base, l, q], face, [root, body, body]);
        out.add([l, tip, q], face, [body, end, body]);
      } else out.add([l.lerp(base, 0.55), tip, q.lerp(base, 0.55)], face, [body, end, body]);
    }
  }
  // The unopened spear at the centre.
  const spear = top.clone().setY(top.y + 1.5), tone = [fresh.r, fresh.g, fresh.b];
  for (let k = 0; k < 3; k++) {
    const a = k * 2.094, b = a + 2.094, q = (v) => top.clone().add(new THREE.Vector3(Math.cos(v) * 0.035, 0, Math.sin(v) * 0.035));
    out.add([q(a), spear, q(b)], new THREE.Vector3(Math.cos(a + 1.047), 0.2, Math.sin(a + 1.047)), [tone, tone, tone]);
  }
  return out.build();
}

export function palmGeometry(plan, level = 0) {
  const detail = PALM_DETAIL[level];
  return { trunk: trunk(plan, detail), fronds: crown(plan, detail) };
}
