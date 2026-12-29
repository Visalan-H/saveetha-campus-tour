import * as THREE from 'three';

// Smooth curve through [position, value] keys that never overshoots a key.
export function curve(keys) {
  const n = keys.length, slope = [], m = [];
  for (let i = 0; i < n - 1; i++) slope.push((keys[i + 1][1] - keys[i][1]) / (keys[i + 1][0] - keys[i][0]));
  for (let i = 0; i < n; i++) {
    const a = slope[i - 1] ?? slope[i], b = slope[i] ?? slope[i - 1];
    m.push(a * b <= 0 ? 0 : 2 * a * b / (a + b));
  }
  return (x) => {
    if (x <= keys[0][0]) return keys[0][1];
    if (x >= keys[n - 1][0]) return keys[n - 1][1];
    let i = 0;
    while (x > keys[i + 1][0]) i++;
    const h = keys[i + 1][0] - keys[i][0], t = (x - keys[i][0]) / h, s = 1 - t;
    return keys[i][1] * (1 + 2 * t) * s * s + m[i] * h * t * s * s + keys[i + 1][1] * t * t * (3 - 2 * t) - m[i + 1] * h * t * t * s;
  };
}

// Samples a smooth line through [x, y] points. `cross` holds the number of
// steps after each point. The third value runs from 0 to 1 along the line.
export function spread(points, cross) {
  const xs = curve(points.map((p, i) => [i, p[0]])), ys = curve(points.map((p, i) => [i, p[1]])), out = [];
  cross.forEach((n, i) => { for (let k = 0; k < n; k++) out.push(i + k / n); });
  out.push(cross.length);
  return out.map((s) => [xs(s), ys(s), s / cross.length]);
}

// Joins equal-length rows of [x, y, z] points into one smooth surface.
export function skin(rows, uvAt, flip = false) {
  const across = rows[0].length, position = [], uv = [], index = [];
  rows.forEach((row, i) => row.forEach((p, j) => {
    position.push(...p);
    uv.push(...(uvAt ? uvAt(i / (rows.length - 1), j / (across - 1), p) : [j / (across - 1), i / (rows.length - 1)]));
  }));
  for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j + 1 < across; j++) {
    const a = i * across + j, b = a + across;
    index.push(...(flip ? [a, a + 1, b, b, a + 1, b + 1] : [a, b, a + 1, b, b + 1, a + 1]));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

// A rounded body along a spine. Each station gives [y, z, half width, half
// height, squareness, tilt]. Squareness 2 is an ellipse and 4 is nearly a box.
export function loft(stations, { sides = 16, steps = 4, x = 0 } = {}) {
  const at = [0, 0, 0, 0, 2, 0].map((fallback, k) => curve(stations.map((s, i) => [i, s[k] ?? fallback])));
  const last = stations.length - 1, rows = [];
  for (let i = 0; i <= last * steps; i++) {
    const t = i / steps, [y, z, w, h, e, tilt] = at.map((f) => f(t));
    rows.push(Array.from({ length: sides + 1 }, (_, j) => {
      const a = (j / sides) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      const px = Math.sign(c) * Math.abs(c) ** (2 / e) * w, py = Math.sign(s) * Math.abs(s) ** (2 / e) * h;
      return [x + px, y + py * Math.cos(tilt), z + py * Math.sin(tilt)];
    }));
  }
  const g = skin(rows, null, stations[last][1] > stations[0][1]);
  weldSeam(g, rows.length, sides + 1);
  return g;
}

function weldSeam(g, rows, across) {
  const n = g.attributes.normal, a = new THREE.Vector3(), b = new THREE.Vector3();
  for (let i = 0; i < rows; i++) {
    const p = i * across, q = p + across - 1;
    a.fromBufferAttribute(n, p).add(b.fromBufferAttribute(n, q)).normalize();
    n.setXYZ(p, a.x, a.y, a.z);
    n.setXYZ(q, a.x, a.y, a.z);
  }
}

// Averages normals wherever separate skins share a point.
export function smoothSeams(g) {
  const p = g.attributes.position, n = g.attributes.normal, sums = new Map();
  const key = (i) => `${Math.round(p.getX(i) * 2000)},${Math.round(p.getY(i) * 2000)},${Math.round(p.getZ(i) * 2000)}`;
  for (let i = 0; i < p.count; i++) {
    const k = key(i), s = sums.get(k) ?? new THREE.Vector3();
    sums.set(k, s.add(new THREE.Vector3().fromBufferAttribute(n, i)));
  }
  for (let i = 0; i < p.count; i++) {
    const s = sums.get(key(i));
    const l = s.length() || 1;
    n.setXYZ(i, s.x / l, s.y / l, s.z / l);
  }
}

// A pipe or cable through the given points.
export function pipe(points, radius, sides = 7, steps = points.length * 4) {
  const path = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
  return new THREE.TubeGeometry(path, points.length === 2 ? 1 : steps, radius, sides, false);
}

// Revolves [radius, offset] pairs around the axle, which lies along X.
export function turned(profile, sides = 28) {
  return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), sides).rotateZ(-Math.PI / 2);
}

// Merges parts with one colour each. Drops texture coordinates.
export class Parts {
  list = [];

  add(geometry, color, { rough } = {}) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    const tint = new THREE.Color(color), n = g.attributes.position.count, colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) tint.toArray(colors, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    // x holds roughness and y metalness for finishShader.
    const finish = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) finish.set(rough ?? [0.6, 0], i * 2);
    g.setAttribute('finish', new THREE.BufferAttribute(finish, 2));
    // Points where a surface closes have no direction of their own.
    const { normal } = g.attributes;
    for (let i = 0; i < n; i++) if (Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i)) < 0.01) normal.setXYZ(i, 0, 1, 0);
    g.deleteAttribute('uv');
    this.list.push(g);
    return this;
  }

  build() {
    const total = this.list.reduce((n, g) => n + g.attributes.position.count, 0), out = new THREE.BufferGeometry();
    for (const [name, size] of [['position', 3], ['normal', 3], ['color', 3], ['finish', 2]]) {
      const data = new Float32Array(total * size);
      let at = 0;
      for (const g of this.list) { data.set(g.attributes[name].array, at); at += g.attributes[name].array.length; }
      out.setAttribute(name, new THREE.BufferAttribute(data, size));
    }
    return out;
  }
}

// Shares corners between triangles, so a device works out each one once. With a
// `cell` size in metres it also moves corners in the same cell together and drops
// the triangles that leaves flat, which makes a shape for the distance.
export function join(g, cell = 0) {
  const from = g.index ? g.toNonIndexed() : g, names = Object.keys(from.attributes), count = from.attributes.position.count;
  const { position: p, normal: n } = from.attributes, spots = new Map(), corners = new Map(), spotOf = [], cornerOf = [];
  const group = (map, key, i) => {
    if (!map.has(key)) map.set(key, { id: map.size, own: [] });
    map.get(key).own.push(i);
    return map.get(key).id;
  };
  const values = (name, i) => Array.from({ length: from.attributes[name].itemSize }, (_, k) => from.attributes[name].getComponent(i, k));
  for (let i = 0; i < count; i++) {
    const at = values('position', i), facing = values('normal', i), rest = names.filter((name) => name !== 'position' && name !== 'normal').map((name) => values(name, i));
    spotOf.push(group(spots, (cell ? at.map((v) => Math.round(v / cell)) : at).join(), i));
    // Corners with different colours or directions stay apart, so edges stay crisp.
    const axis = facing.reduce((best, v, k) => (Math.abs(v) > Math.abs(facing[best]) + 1e-3 ? k : best), 0);
    cornerOf.push(group(corners, [spotOf[i], cell ? [axis, facing[axis] > 0] : facing, rest].join(), i));
  }
  const index = [], seen = new Set();
  for (let t = 0; t < count; t += 3) {
    const [a, b, c] = [spotOf[t], spotOf[t + 1], spotOf[t + 2]], low = Math.min(a, b, c);
    if (a === b || b === c || c === a) continue;
    const key = (a === low ? [a, b, c] : b === low ? [b, c, a] : [c, a, b]).join();
    if (cell && seen.has(key)) continue;
    seen.add(key);
    index.push(cornerOf[t], cornerOf[t + 1], cornerOf[t + 2]);
  }
  const middle = (attribute, own) => new THREE.Vector3(...[0, 1, 2].map((k) => own.reduce((sum, i) => sum + attribute.getComponent(i, k), 0) / own.length));
  const places = [...spots.values()].map(({ own }) => middle(p, own)), used = [...new Set(index)], order = new Map(used.map((id, k) => [id, k])), kept = [...corners.values()], out = new THREE.BufferGeometry();
  for (const name of names) {
    const { itemSize } = from.attributes[name], data = new Float32Array(used.length * itemSize);
    used.forEach((id, k) => {
      const { own } = kept[id];
      if (cell && name === 'position') places[spotOf[own[0]]].toArray(data, k * 3);
      else if (cell && name === 'normal') middle(n, own).normalize().toArray(data, k * 3);
      else data.set(values(name, own[0]), k * itemSize);
    });
    out.setAttribute(name, new THREE.BufferAttribute(data, itemSize));
  }
  return out.setIndex(index.map((id) => order.get(id)));
}

export const RUBBER = { rough: [0.82, 0] };
export const PLASTIC = { rough: [0.5, 0] };
export const GLOSS = { rough: [0.12, 0] };
export const CHROME = { rough: [0.16, 0.95] };
export const ALLOY = { rough: [0.34, 0.75] };
export const STEEL = { rough: [0.5, 0.6] };

// Sun glints on chrome and lacquer exceed what a reflection capture can store,
// and one such pixel turns the whole capture black.
const softenGlint = (shader) => {
  shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight = min(outgoingLight, vec3(24.));\n#include <opaque_fragment>');
};

// One material for every fitting: rubber, plastic, chrome and lenses differ per
// vertex, so a whole vehicle stays one draw call.
export function fittingsMaterial(options = {}) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, ...options });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute vec2 finish;\nvarying vec2 vFinish;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFinish = finish;');
    sh.fragmentShader = 'varying vec2 vFinish;\n' + sh.fragmentShader
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vFinish.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFinish.y;');
    softenGlint(sh);
  };
  mat.customProgramCacheKey = () => 'fittings';
  return mat;
}

// Paint with a clear lacquer. The finish map stores lacquer in red, roughness in
// green and, in blue, how much of the vehicle's own colour the surface takes.
export function lacquer(map, finish, options = {}) {
  const mat = new THREE.MeshPhysicalMaterial({
    map, roughnessMap: finish, clearcoatMap: finish, roughness: 1, metalness: 0,
    clearcoat: 1, clearcoatRoughness: 0.03, ...options,
  });
  mat.onBeforeCompile = (sh) => {
    softenGlint(sh);
    if (!finish) return;
    sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `
      #if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA ) || defined( USE_INSTANCING_COLOR )
        diffuseColor.rgb *= mix(vec3(1.), vColor.rgb, smoothstep(0., .35, texture2D(roughnessMap, vRoughnessMapUv).b));
      #endif`);
  };
  mat.customProgramCacheKey = () => (finish ? 'lacquer' : 'lacquer-plain');
  return mat;
}

// See-through glass. Its reflections stay solid where the glass itself is clear.
export function clearGlass(options) {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.04, transparent: true, depthWrite: false, ...options });
  mat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 shine = min(totalSpecular, vec3(8.));
      float sheen = clamp(max(shine.r, max(shine.g, shine.b)), 0., 1.), body = diffuseColor.a;
      diffuseColor.a += (1. - diffuseColor.a) * sheen;
      outgoingLight = (min(outgoingLight - totalSpecular, vec3(8.)) * body + shine) / max(diffuseColor.a, .001);
      #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'clear-glass';
  return mat;
}
