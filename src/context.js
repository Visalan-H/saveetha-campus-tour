import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CONTEXT, contextObb } from './site.js';
import { MeshBuilder, prism, cap, box } from './geometry.js';
import { solarArray } from './ring.js';
import * as T from './textures.js';
import { buildScadEnd } from './scad-end.js';
import { buildScadRows } from './scad-rows.js';
import { facadeMaterial, concreteMaterial, mesh } from './materials.js';
import { standLevel } from './terrain.js';

const FLOOR = 3.4;
const HOUSE_FLOOR = 3.3;

// Wall colour, window pattern and trim for each kind of neighbouring block.
// Colours follow the photos where one exists: cream and mustard on the block
// south of the pond, its pink east end, SCAD's grey frame, glass and red
// terraces, and white hostels. Everything else is a plain painted guess.
const STYLES = {
  cream: { wall: [218, 210, 192], trim: '#efe9dc', roof: '#a8a49b', core: true, ledges: true },
  white: { wall: [233, 232, 227], trim: '#f6f4ee', roof: '#b7b3aa', core: true, ledges: true },
  hostel: { wall: [236, 235, 230], trim: '#f6f5f0', roof: '#a7604a', core: true, ledges: false, win: [0.32, 0.68, 0.3, 0.7], cols: 5 },
  grey: { wall: [178, 177, 170], trim: '#cfcdc6', roof: '#8e8b85', ledges: true },
  concrete: { wall: [160, 157, 150], trim: '#b3afa7', roof: '#8a867e', win: [0.18, 0.82, 0.2, 0.8], glass: [52, 54, 54], blinds: 0 },
  mustard: { wall: [204, 146, 56], trim: '#e0b060', roof: '#a8a49b', win: [0.3, 0.7, 0.3, 0.72] },
  // The road and north sides of this one get their own fronts in hostel-road.js.
  pink: { wall: [214, 142, 134], trim: '#d9b0a8', roof: '#a8a49b', core: true },
  scad: { wall: [104, 108, 110], trim: '#ecebe6', roof: '#b25a40', win: [0.06, 0.94, 0.12, 0.9], glass: [70, 86, 92], frame: [70, 72, 74], blinds: 0.1 },
  house0: { wall: [232, 224, 204], trim: '#efe7d6', roof: '#a85a3e', ledges: true, house: true },
  house1: { wall: [226, 204, 194], trim: '#f1e5dc', roof: '#b0623f', ledges: true, house: true },
  house2: { wall: [238, 236, 228], trim: '#f4f2ea', roof: '#9c5a44', ledges: true, house: true },
};
const RED_ROOF = '#b0533b';

const styleKey = (b) => (b.style === 'house' ? `house${b.tone ?? 0}` : b.hostel ? 'hostel' : STYLES[b.style] ? b.style : 'cream');

// Neighbouring blocks are not surveyed. Footprints follow the March 2026
// imagery; storeys, stair cores, sunshades, roof tanks and colours follow the
// photos listed in site.js, or typical blocks nearby where none exists.
export function buildContext(scene, tex, q) {
  const walls = {};
  const roofs = {};
  const trims = {};
  const ledgeGeos = {};
  const local = { core: [], glass: [], tank: [], shedWall: [], shedBand: [], shedRoof: [], shedRoofBlue: [], skylight: [] };
  const panels = [];
  const obbs = [];
  const builder = (map, key) => (map[key] ||= new MeshBuilder());

  const cornersOf = (b) => {
    const o = contextObb(b);
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, c]) => [o.x + o.ux * o.hu * a - o.uz * o.hv * c, o.z + o.uz * o.hu * a + o.ux * o.hv * c]);
  };
  const place = (g, b) => {
    g.rotateY(b.rot).translate(b.x, 0, b.z);
    standLevel(g.attributes.position.array, cornersOf(b));
    return g;
  };
  // Every mesh here is made of buildings that already stand level on the slope.
  const addLevel = (m) => {
    m.userData.level = true;
    scene.add(m);
  };
  const put = (key, mb, b) => local[key].push(place(mb.build(), b));

  for (const [index, b] of CONTEXT.entries()) {
    if (b.gone) continue;
    const o = contextObb(b);
    const hu = b.w / 2, hv = b.d / 2;
    obbs.push(o);
    if (b.own) continue;
    if (b.style === 'shed' || b.style === 'blueshed') {
      shed(b, put, b.style === 'blueshed' ? 'shedRoofBlue' : 'shedRoof');
      continue;
    }
    const key = styleKey(b);
    const st = STYLES[key];
    const storey = st.house ? HOUSE_FLOOR : FLOOR;
    const vx = -o.uz, vz = o.ux;
    const corners = cornersOf(b);
    const cols = st.cols ?? 4;
    const wall = builder(walls, key), wallFrom = wall.pos.length;
    prism(wall, corners, 0, b.h, { su: st.house ? 2.6 * cols : 3 * cols, sv: 4 * storey });
    const roofColour = b.roof === 'red' ? RED_ROOF : st.roof;
    const roof = builder(roofs, roofColour), roofFrom = roof.pos.length;
    cap(roof, corners, b.h);

    // Parapet with a coping that overhangs the wall a little.
    const lip = st.house ? 0.25 : 0.4;
    const eaves = corners.map(([x, z]) => {
      const dx = x - o.x, dz = z - o.z;
      const u = dx * o.ux + dz * o.uz, v = dx * vx + dz * vz;
      return [x + Math.sign(u) * lip * o.ux + Math.sign(v) * lip * vx, z + Math.sign(u) * lip * o.uz + Math.sign(v) * lip * vz];
    });
    const trim = builder(trims, st.trim), trimFrom = trim.pos.length;
    prism(trim, eaves, b.h - 0.3, b.h + (b.terrace ? 1.1 : 0.9));
    for (let i = 0; i < 4; i++) {
      const k = (i + 1) % 4;
      cap(trim, [eaves[i], eaves[k], corners[k], corners[i]], b.h + (b.terrace ? 1.1 : 0.9));
    }
    for (const [part, from] of [[wall, wallFrom], [roof, roofFrom], [trim, trimFrom]]) standLevel(part.pos, corners, from);

    // Continuous sunshade over each window row and a plinth at the base.
    const ledges = new MeshBuilder();
    if (st.ledges) {
      const floors = Math.max(1, Math.round(b.h / storey));
      const out = st.house ? 0.3 : 0.45;
      for (let k = 0; k < floors; k++) {
        const y = k * storey + 2.62;
        if (y > b.h - 0.5) break;
        box(ledges, -hu - out, hu + out, y, y + 0.11, -hv - out, hv + out, { faces: 'tbnsew' });
      }
    }
    box(ledges, -hu - 0.08, hu + 0.08, 0, 0.55, -hv - 0.08, hv + 0.08, { faces: 'tnsew' });
    (ledgeGeos[st.trim] ||= []).push(place(ledges.build(), b));

    const side = index % 2 ? 1 : -1;
    const cu = (index % 3 - 1) * hu * 0.55;
    if (st.core && b.w > 24) {
      // Stair core on one long face, rising above the roof as a headroom box.
      const core = new MeshBuilder();
      box(core, cu - 2.2, cu + 2.2, 0, b.h + 3.1, side > 0 ? hv - 0.2 : -hv - 1.6, side > 0 ? hv + 1.6 : -hv + 0.2);
      box(core, cu - 2.6, cu + 2.6, b.h + 3.1, b.h + 3.3, side > 0 ? hv - 0.4 : -hv - 1.8, side > 0 ? hv + 1.8 : -hv + 0.4);
      put('core', core, b);
      const slit = new MeshBuilder();
      const face = side > 0 ? hv + 1.62 : -hv - 1.62;
      box(slit, cu - 0.45, cu + 0.45, 1.2, b.h - 0.6, face - 0.02, face + 0.02, { faces: side > 0 ? 's' : 'n' });
      put('glass', slit, b);
      const coreWorld = { x: b.x + Math.cos(b.rot) * cu + Math.sin(b.rot) * side * (hv + 0.7), z: b.z - Math.sin(b.rot) * cu + Math.cos(b.rot) * side * (hv + 0.7) };
      obbs.push({ ...coreWorld, hu: 2.2, hv: 0.9, ux: o.ux, uz: o.uz });
    } else if (st.house) {
      // Stair headroom box on the roof of each house.
      const head = new MeshBuilder();
      box(head, hu - 3.4, hu - 0.6, b.h, b.h + 2.5, -hv + 0.6, -hv + 3.6);
      put('core', head, b);
    }

    // Black plastic water tanks on a low stand, the common Indian roof detail.
    if (!b.terrace) {
      const tanks = [];
      const count = st.house ? 1 : 2 + (index % 3);
      const tu = st.house ? -hu * 0.4 : -cu * 0.6 + (index % 2 ? 4 : -4);
      for (let t = 0; t < count; t++) {
        tanks.push(new THREE.CylinderGeometry(0.72, 0.72, 1.35, 16).translate(tu + t * 1.8, b.h + 1.25, side * -hv * 0.35));
        tanks.push(new THREE.CylinderGeometry(0.2, 0.2, 0.12, 10).translate(tu + t * 1.8, b.h + 1.98, side * -hv * 0.35));
      }
      local.tank.push(place(mergeGeometries(tanks), b));
    }

    if (b.solar) {
      const c = Math.cos(b.rot), s = Math.sin(b.rot);
      for (let x = -hu + 2; x <= hu - 2; x += 2.04) for (let z = -hv + 2; z <= hv - 2; z += 1.3) {
        if (Math.abs(x - cu) < 4) continue;
        panels.push({ x: b.x + x * c + z * s, y: b.h + 0.4, z: b.z - x * s + z * c, yaw: b.rot });
      }
    }
  }

  const facadeTex = (key, seed) => {
    const st = STYLES[key];
    return T.facade({ seed, wall: st.wall, cols: st.cols ?? 4, frame: st.frame ?? [230, 228, 220], glass: st.glass, win: st.win ?? [0.2, 0.8, 0.25, 0.72], blinds: st.blinds ?? 0.2, size: st.house ? 256 : 512 });
  };
  Object.entries(walls).forEach(([key, mb], i) => addLevel(mesh(mb.build(), facadeMaterial(facadeTex(key, 41 + i * 7)), { name: `context-${key}` })));
  for (const [colour, mb] of Object.entries(roofs)) addLevel(mesh(mb.build(), concreteMaterial(tex, colour), { name: 'context-roofs', cast: false }));
  for (const [colour, mb] of Object.entries(trims)) {
    const geo = mergeGeometries([mb.build(), ...(ledgeGeos[colour] || [])]);
    addLevel(mesh(geo, concreteMaterial(tex, colour, { paint: true }), { name: 'context-trim' }));
  }
  const add = (key, mat, name) => local[key].length && addLevel(mesh(mergeGeometries(local[key]), mat, { name }));
  add('core', concreteMaterial(tex, '#e4dccb', { paint: true }), 'context-stair-cores');
  add('glass', new THREE.MeshStandardMaterial({ color: '#2a3439', roughness: 0.2, metalness: 0.6 }), 'context-stair-glazing');
  add('tank', new THREE.MeshStandardMaterial({ color: '#1d1e1f', roughness: 0.55 }), 'context-water-tanks');
  add('shedWall', new THREE.MeshStandardMaterial({ map: corrugated(), color: '#d9dcd9', roughness: 0.55, metalness: 0.35 }), 'context-shed');
  add('shedBand', new THREE.MeshStandardMaterial({ color: '#4f8dbf', roughness: 0.6, metalness: 0.2 }), 'context-shed-band');
  add('shedRoof', new THREE.MeshStandardMaterial({ map: corrugated(), color: '#b9bdbc', roughness: 0.5, metalness: 0.45 }), 'context-shed-roof');
  add('shedRoofBlue', new THREE.MeshStandardMaterial({ map: corrugated(), color: '#8fb6d8', roughness: 0.5, metalness: 0.35 }), 'context-shed-roof-blue');
  add('skylight', new THREE.MeshStandardMaterial({ color: '#dfe6e6', roughness: 0.3, metalness: 0.1 }), 'context-shed-skylights');
  if (panels.length) scene.add(solarArray(panels));
  obbs.push(...buildScadRows(scene, tex, q));
  obbs.push(...buildScadEnd(scene, tex));
  return obbs;
}

// A long portal-frame shed with a light blue base band and ridge skylights,
// like the large industrial roofs beside the college in R04.
function shed(b, put, roofKey) {
  const hu = b.w / 2, hv = b.d / 2, eave = b.h - Math.min(2.2, b.d * 0.12);
  const wall = new MeshBuilder();
  box(wall, -hu, hu, 0, eave, -hv, hv, { faces: 'nsew' });
  for (const s of [-1, 1]) {
    const gable = new MeshBuilder();
    const x = s * hu;
    const n = new THREE.Vector3(s, 0, 0);
    gable.quad([new THREE.Vector3(x, eave, -hv), new THREE.Vector3(x, eave, hv), new THREE.Vector3(x, b.h, 0.01), new THREE.Vector3(x, b.h, 0)], n, [[0, 0], [hv / 3, 0], [hv / 6, 0.7], [hv / 6, 0.7]]);
    put('shedWall', gable, b);
  }
  put('shedWall', wall, b);
  const band = new MeshBuilder();
  box(band, -hu - 0.03, hu + 0.03, 0, 1.4, -hv - 0.03, hv + 0.03, { faces: 'nsew' });
  box(band, -hu - 0.05, hu + 0.05, eave - 0.5, eave, -hv - 0.05, hv + 0.05, { faces: 'nsew' });
  put('shedBand', band, b);
  const roof = new MeshBuilder();
  for (const s of [-1, 1]) {
    const n = new THREE.Vector3(0, hv, s * (b.h - eave)).normalize();
    const pts = [[-hu - 0.6, eave - 0.1, s * (hv + 0.6)], [hu + 0.6, eave - 0.1, s * (hv + 0.6)], [hu + 0.6, b.h, 0], [-hu - 0.6, b.h, 0]].map((p) => new THREE.Vector3(...p));
    roof.quad(pts, n, [[0, 0], [b.w / 3, 0], [b.w / 3, hv / 3], [0, hv / 3]]);
  }
  put(roofKey, roof, b);
  if (b.w < 30) return;
  const sky = new MeshBuilder();
  for (let x = -hu + 4; x < hu - 4; x += 8) {
    for (const s of [-1, 1]) {
      const z0 = s * hv * 0.35, z1 = s * hv * 0.55;
      const y0 = b.h - (b.h - eave) * 0.35 + 0.03, y1 = b.h - (b.h - eave) * 0.55 + 0.03;
      const n = new THREE.Vector3(0, hv, s * (b.h - eave)).normalize();
      sky.quad([new THREE.Vector3(x, y0, z0), new THREE.Vector3(x + 3, y0, z0), new THREE.Vector3(x + 3, y1, z1), new THREE.Vector3(x, y1, z1)], n, [[0, 0], [1, 0], [1, 1], [0, 1]]);
    }
  }
  put('skylight', sky, b);
}

let corrugatedTexture = null;
function corrugated() {
  if (corrugatedTexture) return corrugatedTexture;
  const c = T.makeCanvas(64, 8);
  const ctx = c.getContext('2d');
  for (let x = 0; x < 64; x++) {
    const k = 200 + 40 * Math.sin((x / 64) * Math.PI * 8);
    ctx.fillStyle = `rgb(${k},${k},${k})`;
    ctx.fillRect(x, 0, 1, 8);
  }
  corrugatedTexture = T.canvasTexture(c);
  corrugatedTexture.repeat.set(1, 1);
  return corrugatedTexture;
}
