import * as THREE from 'three';

const _ab = new THREE.Vector3();
const _ac = new THREE.Vector3();

export class MeshBuilder {
  constructor() {
    this.pos = [];
    this.nor = [];
    this.uv = [];
  }

  quad(pts, normal, uvs) {
    const ns = Array.isArray(normal) ? normal : [normal, normal, normal, normal];
    const face = Array.isArray(normal) ? ns[0].clone().add(ns[1]).add(ns[2]).add(ns[3]) : normal;
    _ab.subVectors(pts[1], pts[0]);
    _ac.subVectors(pts[2], pts[0]);
    const order = _ab.cross(_ac).dot(face) >= 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
    for (const i of order) {
      this.pos.push(pts[i].x, pts[i].y, pts[i].z);
      this.nor.push(ns[i].x, ns[i].y, ns[i].z);
      this.uv.push(uvs[i][0], uvs[i][1]);
    }
  }

  get empty() {
    return this.pos.length === 0;
  }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}

export const cyl = (r, th, y, cx = 0, cz = 0) => new THREE.Vector3(cx + r * Math.sin(th), y, cz + r * Math.cos(th));
export const radial = (th) => new THREE.Vector3(Math.sin(th), 0, Math.cos(th));
export const tangent = (th) => new THREE.Vector3(Math.cos(th), 0, -Math.sin(th));

export function ringSolid(
  { rIn = 0, rOut, y0, y1, segments = 0, faces = 'tbio', th0 = 0, th1 = Math.PI * 2, su = 3, sv = 3, cx = 0, cz = 0, vOffset = 0 },
  builder = new MeshBuilder(),
) {
  const n = segments || Math.max(4, Math.ceil((Math.abs(th1 - th0) * rOut) / 2.2));
  const up = new THREE.Vector3(0, 1, 0);
  const down = new THREE.Vector3(0, -1, 0);
  const C = (r, th, y) => cyl(r, th, y, cx, cz);
  const V = (y) => (y - vOffset) / sv;
  for (let i = 0; i < n; i++) {
    const a = th0 + ((th1 - th0) * i) / n;
    const b = th0 + ((th1 - th0) * (i + 1)) / n;
    for (const [flag, r, sign] of [['o', rOut, 1], ['i', rIn, -1]]) {
      if (!faces.includes(flag) || r <= 0) continue;
      const na = radial(a).multiplyScalar(sign);
      const nb = radial(b).multiplyScalar(sign);
      builder.quad(
        [C(r, a, y0), C(r, b, y0), C(r, b, y1), C(r, a, y1)],
        [na, nb, nb, na],
        [[(a * r) / su, V(y0)], [(b * r) / su, V(y0)], [(b * r) / su, V(y1)], [(a * r) / su, V(y1)]],
      );
    }
    for (const [flag, y, nn] of [['t', y1, up], ['b', y0, down]]) {
      if (!faces.includes(flag)) continue;
      const p = [C(rIn, a, y), C(rOut, a, y), C(rOut, b, y), C(rIn, b, y)];
      builder.quad(p, nn, p.map((v) => [v.x / su, v.z / su]));
    }
  }
  for (const [flag, th, sign] of [['s', th0, -1], ['e', th1, 1], ['S', th0, 1], ['E', th1, -1]]) {
    if (!faces.includes(flag)) continue;
    const nn = tangent(th).multiplyScalar(sign * Math.sign(th1 - th0));
    builder.quad(
      [C(rIn, th, y0), C(rOut, th, y0), C(rOut, th, y1), C(rIn, th, y1)],
      nn,
      [[rIn / su, V(y0)], [rOut / su, V(y0)], [rOut / su, V(y1)], [rIn / su, V(y1)]],
    );
  }
  return builder;
}

export function arcLattice({ rOut, depth, mid = 0, half, y0, rows, rowH, bayW, beamW, uvScale = 3 }, builder = new MeshBuilder()) {
  const rIn = rOut - depth;
  const Rm = rOut - depth / 2;
  const arcLen = 2 * half * Rm;
  const n = Math.round(arcLen / bayW);
  const w = arcLen / n;
  const s0 = -arcLen / 2;
  const hw = beamW / 2;
  const k = 1 / uvScale;
  let beams = 0;
  const P = (r, sv, yv) => cyl(r, mid + sv / Rm, yv);
  for (let f = 0; f < rows; f++) {
    const yb = y0 + f * rowH;
    for (let i = 0; i < n; i++) {
      for (const dir of [1, -1]) {
        const sA = s0 + (dir > 0 ? i : i + 1) * w;
        const sB = sA + dir * w;
        const len = Math.hypot(sB - sA, rowH);
        const ns = -rowH / len;
        const ny = (sB - sA) / len;
        const ends = [[sA, yb], [sB, yb + rowH]];
        const L = ends.map(([sv, yv]) => [sv - ns * hw, yv - ny * hw]);
        const R = ends.map(([sv, yv]) => [sv + ns * hw, yv + ny * hw]);
        const pts = [L[0], R[0], R[1], L[1]];
        const uvs = pts.map(([sv, yv]) => [sv * k, yv * k]);
        builder.quad(pts.map(([sv, yv]) => P(rOut, sv, yv)), pts.map(([sv]) => radial(mid + sv / Rm)), uvs);
        builder.quad(pts.map(([sv, yv]) => P(rIn, sv, yv)), pts.map(([sv]) => radial(mid + sv / Rm).negate()), uvs);
        for (const [side, sign] of [[L, -1], [R, 1]]) {
          const th = mid + (side[0][0] + side[1][0]) / 2 / Rm;
          const nrm = tangent(th).multiplyScalar(ns * sign).add(new THREE.Vector3(0, ny * sign, 0)).normalize();
          builder.quad(
            [P(rIn, side[0][0], side[0][1]), P(rOut, side[0][0], side[0][1]), P(rOut, side[1][0], side[1][1]), P(rIn, side[1][0], side[1][1])],
            nrm,
            [[0, 0], [depth * k, 0], [depth * k, len * k], [0, len * k]],
          );
        }
        beams++;
      }
    }
  }
  builder.beams = beams;
  builder.bays = n;
  return builder;
}

export function prism(builder, corners, y0, y1, { su = 3, sv = 3, skip = [] } = {}) {
  let run = 0;
  const cx = corners.reduce((s, c) => s + c[0], 0) / corners.length;
  const cz = corners.reduce((s, c) => s + c[1], 0) / corners.length;
  for (let i = 0; i < corners.length; i++) {
    const a = corners[i];
    const b = corners[(i + 1) % corners.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (!skip.includes(i)) {
      let nx = (b[1] - a[1]) / len;
      let nz = -(b[0] - a[0]) / len;
      const mx = (a[0] + b[0]) / 2 - cx;
      const mz = (a[1] + b[1]) / 2 - cz;
      if (nx * mx + nz * mz < 0) {
        nx = -nx;
        nz = -nz;
      }
      const nrm = new THREE.Vector3(nx, 0, nz);
      builder.quad(
        [new THREE.Vector3(a[0], y0, a[1]), new THREE.Vector3(b[0], y0, b[1]), new THREE.Vector3(b[0], y1, b[1]), new THREE.Vector3(a[0], y1, a[1])],
        nrm,
        [[run / su, y0 / sv], [(run + len) / su, y0 / sv], [(run + len) / su, y1 / sv], [run / su, y1 / sv]],
      );
    }
    run += len;
  }
  return builder;
}

// Drops the hidden faces of a box, named in the order +x, -x, +y, -y, +z, -z.
export function openBox(g, ...faces) {
  return g.setIndex([...g.index.array].filter((_, i) => !faces.includes(Math.floor(i / 6))));
}

// A round bar from `a` to `b`, open at both ends, thinning to `r1`.
export function rod(a, b, r0, sides = 5, r1 = r0) {
  const from = new THREE.Vector3(...a), way = new THREE.Vector3(...b).sub(from), length = way.length();
  const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.normalize());
  return new THREE.CylinderGeometry(r1, r0, length, sides, 1, true).translate(0, length / 2, 0).applyQuaternion(turn).translate(...a);
}

export function cap(builder, corners, y, { su = 3, down = false } = {}) {
  const nrm = new THREE.Vector3(0, down ? -1 : 1, 0);
  const pts = corners.map((c) => new THREE.Vector3(c[0], y, c[1]));
  for (let i = 1; i + 1 < pts.length; i++) {
    const tri = [pts[0], pts[i], pts[i + 1], pts[i + 1]];
    builder.quad(tri, nrm, tri.map((v) => [v.x / su, v.z / su]));
  }
  return builder;
}

export function rect(u0, u1, v0, v1) {
  return [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
}

export function radialRect(th, ra, rb, hw) {
  const d = [Math.sin(th), Math.cos(th)];
  const t = [Math.cos(th), -Math.sin(th)];
  const P = (r, s) => [d[0] * r + t[0] * s, d[1] * r + t[1] * s];
  return [P(ra, -hw), P(ra, hw), P(rb, hw), P(rb, -hw)];
}

export function bendToArc(geo, { R, mid = 0, s0 = 0 }) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const s = s0 + p.getX(i);
    const r = R + p.getZ(i);
    const th = mid + s / R;
    p.setXYZ(i, r * Math.sin(th), p.getY(i), r * Math.cos(th));
  }
  geo.deleteAttribute('normal');
  geo.computeVertexNormals();
  return geo;
}

export function archBay({ width, height, opening, spring, crown, depth, curveSegments = 14 }) {
  const x0 = (width - opening) / 2;
  const x1 = x0 + opening;
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(x0, 0);
  shape.lineTo(x0, spring);
  shape.absellipse(width / 2, spring, opening / 2, crown - spring, Math.PI, 0, true);
  shape.lineTo(x1, 0);
  shape.lineTo(width, 0);
  shape.lineTo(width, height);
  shape.lineTo(0, height);
  shape.lineTo(0, 0);
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments });
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 3, uv.getY(i) / 3);
  return g;
}

export function footprint(rects) {
  const us = [...new Set(rects.flatMap((r) => [r.u0, r.u1]))].sort((a, b) => a - b);
  const vs = [...new Set(rects.flatMap((r) => [r.v0, r.v1]))].sort((a, b) => a - b);
  const kindAt = (i, j) => {
    if (i < 0 || j < 0 || i >= us.length - 1 || j >= vs.length - 1) return null;
    const u = (us[i] + us[i + 1]) / 2;
    const v = (vs[j] + vs[j + 1]) / 2;
    const hit = rects.find((r) => u > r.u0 && u < r.u1 && v > r.v0 && v < r.v1);
    return hit ? hit.kind : null;
  };
  const cells = [];
  for (let j = 0; j < vs.length - 1; j++) {
    let start = -1;
    for (let i = 0; i <= us.length - 1; i++) {
      const inside = i < us.length - 1 && kindAt(i, j) !== null;
      if (inside && start < 0) start = i;
      if (!inside && start >= 0) {
        cells.push({ u0: us[start], u1: us[i], v0: vs[j], v1: vs[j + 1] });
        start = -1;
      }
    }
  }
  const edges = [];
  for (let i = 0; i < us.length; i++) {
    for (let j = 0; j < vs.length - 1; j++) {
      const l = kindAt(i - 1, j);
      const r = kindAt(i, j);
      if ((l === null) === (r === null)) continue;
      const a = [us[i], vs[j]];
      const b = [us[i], vs[j + 1]];
      edges.push(r !== null ? { a: b, b: a, kind: r } : { a, b, kind: l });
    }
  }
  for (let j = 0; j < vs.length; j++) {
    for (let i = 0; i < us.length - 1; i++) {
      const d = kindAt(i, j - 1);
      const t = kindAt(i, j);
      if ((d === null) === (t === null)) continue;
      const a = [us[i], vs[j]];
      const b = [us[i + 1], vs[j]];
      edges.push(t !== null ? { a, b, kind: t } : { a: b, b: a, kind: d });
    }
  }
  const key = (p) => `${p[0]},${p[1]}`;
  const from = new Map(edges.map((e) => [key(e.a), e]));
  const used = new Set();
  const loops = [];
  for (const e0 of edges) {
    if (used.has(e0)) continue;
    const raw = [];
    let e = e0;
    while (e && !used.has(e)) {
      used.add(e);
      raw.push(e);
      e = from.get(key(e.b));
    }
    const merged = [];
    for (const s of raw) {
      const last = merged[merged.length - 1];
      const dir = (x) => [Math.sign(x.b[0] - x.a[0]), Math.sign(x.b[1] - x.a[1])];
      if (last && last.kind === s.kind && dir(last)[0] === dir(s)[0] && dir(last)[1] === dir(s)[1]) last.b = s.b;
      else merged.push({ a: [...s.a], b: [...s.b], kind: s.kind });
    }
    const f = merged[0];
    const l = merged[merged.length - 1];
    if (merged.length > 1 && l.kind === f.kind && Math.sign(l.b[0] - l.a[0]) === Math.sign(f.b[0] - f.a[0]) && Math.sign(l.b[1] - l.a[1]) === Math.sign(f.b[1] - f.a[1])) {
      f.a = l.a;
      merged.pop();
    }
    loops.push(merged);
  }
  return { cells, loops };
}

const inward = (e) => {
  const len = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]);
  return [-(e.b[1] - e.a[1]) / len, (e.b[0] - e.a[0]) / len];
};

export function offsetLoop(loop, d) {
  return loop.map((e, i) => {
    const prev = loop[(i + loop.length - 1) % loop.length];
    const n1 = inward(prev);
    const n2 = inward(e);
    const k = d / (1 + n1[0] * n2[0] + n1[1] * n2[1]);
    return [e.a[0] + (n1[0] + n2[0]) * k, e.a[1] + (n1[1] + n2[1]) * k];
  });
}

export function loopWalls(pick, loop, y0, y1, { su = 3, sv = 3, out = 0 } = {}) {
  const pts = out ? offsetLoop(loop, -out) : loop.map((e) => e.a);
  loop.forEach((e, i) => {
    const b = pick(e.kind);
    if (!b) return;
    const p = pts[i];
    const q = pts[(i + 1) % pts.length];
    const n = inward(e);
    const along = Math.abs(n[0]) > 0.5 ? 1 : 0;
    const nrm = new THREE.Vector3(-n[0], 0, -n[1]);
    const s = (pt) => pt[along] * (along === 1 ? -n[0] : n[1]) / su;
    b.quad(
      [new THREE.Vector3(p[0], y0, p[1]), new THREE.Vector3(q[0], y0, q[1]), new THREE.Vector3(q[0], y1, q[1]), new THREE.Vector3(p[0], y1, p[1])],
      nrm,
      [[s(p), y0 / sv], [s(q), y0 / sv], [s(q), y1 / sv], [s(p), y1 / sv]],
    );
  });
}

export function loopBand(builder, loop, y0, y1, dIn, dOut, { su = 3, top = true, bottom = true, inner = true, outer = true, skip = () => false } = {}) {
  const a = offsetLoop(loop, dIn);
  const b = offsetLoop(loop, -dOut);
  const up = new THREE.Vector3(0, 1, 0);
  const down = new THREE.Vector3(0, -1, 0);
  const V = (p, y) => new THREE.Vector3(p[0], y, p[1]);
  const uvT = (v) => [v.x / su, v.z / su];
  loop.forEach((e, i) => {
    if (skip(e.kind)) return;
    const j = (i + 1) % loop.length;
    const n = inward(e);
    const len = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]) / su;
    if (outer) builder.quad([V(b[i], y0), V(b[j], y0), V(b[j], y1), V(b[i], y1)], new THREE.Vector3(-n[0], 0, -n[1]), [[0, y0 / su], [len, y0 / su], [len, y1 / su], [0, y1 / su]]);
    if (inner) builder.quad([V(a[i], y0), V(a[j], y0), V(a[j], y1), V(a[i], y1)], new THREE.Vector3(n[0], 0, n[1]), [[0, y0 / su], [len, y0 / su], [len, y1 / su], [0, y1 / su]]);
    for (const [on, y, nn] of [[top, y1, up], [bottom, y0, down]]) {
      if (!on) continue;
      const p = [V(a[i], y), V(b[i], y), V(b[j], y), V(a[j], y)];
      builder.quad(p, nn, p.map(uvT));
    }
  });
  return builder;
}

export function fan(builder, pts, y, { su = 3, down = false } = {}) {
  const nrm = new THREE.Vector3(0, down ? -1 : 1, 0);
  const c = pts.reduce((s, p) => [s[0] + p[0] / pts.length, s[1] + p[1] / pts.length], [0, 0]);
  const C = new THREE.Vector3(c[0], y, c[1]);
  for (let i = 0; i < pts.length; i++) {
    const p = new THREE.Vector3(pts[i][0], y, pts[i][1]);
    const q = new THREE.Vector3(pts[(i + 1) % pts.length][0], y, pts[(i + 1) % pts.length][1]);
    const tri = [C, p, q, q];
    builder.quad(tri, nrm, tri.map((v) => [v.x / su, v.z / su]));
  }
  return builder;
}

export function box(builder, x0, x1, y0, y1, z0, z1, { su = 3, faces = 'tbnsew' } = {}) {
  const corners = rect(x0, x1, z0, z1);
  const skip = [];
  if (!faces.includes('n')) skip.push(0);
  if (!faces.includes('e')) skip.push(1);
  if (!faces.includes('s')) skip.push(2);
  if (!faces.includes('w')) skip.push(3);
  prism(builder, corners, y0, y1, { su, sv: su, skip });
  if (faces.includes('t')) cap(builder, corners, y1, { su });
  if (faces.includes('b')) cap(builder, corners, y0, { su, down: true });
  return builder;
}
