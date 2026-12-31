import { BEDS, STAR } from './garden-site.js';
import { COLLEGE, PORCH_LANE, ROW_BOXES, SHOP_ROAD } from './nursing-site.js';
import { AHS, BANK, BLOCK, BOUND, CONTEXT, LAKE_ROAD, PARKING, PAVED, HOSPITAL, hospitalRoad, porchDriveOutline, entranceBedOutline, MEDICAL, RING, ROADS, ROAD_W, SPAWN, headOutline, blockObb, blockToWorld, contextObb, ringWingObb } from './site.js';
import { FOOD_FOOTPRINTS } from './food-sites.js';
import { toView, viewBox } from './phone-view.js';

export const MAP_WIDTH = BOUND.maxX - BOUND.minX;
export const MAP_DEPTH = BOUND.maxZ - BOUND.minZ;
// Pixels per metre of the drawing both maps are cut from.
const DRAW_SCALE = 2;
// Metres from the centre to the edge of the corner map.
const NEAR_RADIUS = 62;

export const MAP_PLACES = [
  ['SEC', blockToWorld(BLOCK.drum.u, BLOCK.drum.v)],
  ['University', { x: 0, z: 62 }],
  ['Main gate', SPAWN.secGate],
  ['Engineering canteen', FOOD_FOOTPRINTS.find((f) => f.id === 'secFood')],
  ['Tree Canteen', FOOD_FOOTPRINTS.find((f) => f.id === 'treeCanteen')],
  ['AHS', AHS],
  ['Seating court', { x: 144, z: -84 }],
  ['Petrol bunk', { x: 85, z: -96 }],
  ['Clock', { x: 44, z: 239 }],
  ['Food stalls', FOOD_FOOTPRINTS.find((f) => f.id === 'roadFood')],
].map(([name, { x, z }]) => ({ name, x, z }));

export const worldToMap = (x, z) => ({ x: (x - BOUND.minX) / MAP_WIDTH, y: (z - BOUND.minZ) / MAP_DEPTH });
export const mapToWorld = (x, y) => ({ x: BOUND.minX + x * MAP_WIDTH, z: BOUND.minZ + y * MAP_DEPTH });

// Closest open spot to a tap, so tapping a building lands beside it.
export function nearestStand(x, z, stands, reach = 45) {
  if (stands(x, z)) return { x, z };
  for (let r = 1; r <= reach; r += 1) {
    const steps = Math.ceil(r * 4);
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r;
      if (stands(px, pz)) return { x: px, z: pz };
    }
  }
  return null;
}

// Shifts a label up or down when it would cover an earlier one, and drops it if
// there is still no room.
export function placeLabels(places, width, height, px, measure) {
  const placed = [];
  for (const place of places) {
    const at = worldToMap(place.x, place.z), half = measure(place.name) / 2 + px * 0.3;
    const x = Math.min(width - half, Math.max(half, at.x * width));
    for (const shift of [0, -1.3, 1.3, -2.6, 2.6]) {
      const y = at.y * height + shift * px;
      if (y < px || y > height - px) continue;
      if (placed.some((o) => Math.abs(o.x - x) < o.half + half && Math.abs(o.y - y) < px * 1.25)) continue;
      placed.push({ name: place.name, x, y, half });
      break;
    }
  }
  return placed;
}

function drawCampus() {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(MAP_WIDTH * DRAW_SCALE);
  canvas.height = Math.round(MAP_DEPTH * DRAW_SCALE);
  const g = canvas.getContext('2d');
  g.fillStyle = '#cfdcbd';
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.scale(DRAW_SCALE, DRAW_SCALE);
  g.translate(-BOUND.minX, -BOUND.minZ);
  // Site angles run from +z towards +x. Canvas angles run from +x towards +z.
  const sector = ({ x, z, r0, r1, mid, half }) => {
    const from = Math.PI / 2 - mid - half, to = Math.PI / 2 - mid + half;
    g.beginPath();
    g.arc(x, z, r1, from, to);
    g.arc(x, z, r0, to, from, true);
    g.closePath();
    g.fill();
  };
  const obb = ({ x, z, hu, hv, ux, uz }) => {
    g.beginPath();
    for (const [u, v] of [[-hu, -hv], [hu, -hv], [hu, hv], [-hu, hv]]) g.lineTo(x + ux * u - uz * v, z + uz * u + ux * v);
    g.closePath();
    g.fill();
  };
  const disc = (x, z, r) => { g.beginPath(); g.arc(x, z, r, 0, Math.PI * 2); g.fill(); };
  const strip = (a, b, w) => {
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(a.x, a.z);
    g.lineTo(b.x, b.z);
    g.stroke();
  };

  g.fillStyle = '#86b6c9';
  g.beginPath();
  for (const [x, z] of BANK) g.lineTo(x, z);
  g.closePath();
  g.fill();

  g.fillStyle = g.strokeStyle = '#e9e0cb';
  g.fillRect(PARKING.x0, PARKING.z0, PARKING.x1 - PARKING.x0, PARKING.z1 - PARKING.z0);
  for (const p of PAVED) {
    if (p.kind === 'rect') g.fillRect(p.x0, p.z0, p.x1 - p.x0, p.z1 - p.z0);
    else if (p.kind === 'disc') disc(p.x, p.z, p.r);
    else if (p.kind === 'annulus') sector(p);
    else if (p.kind === 'strip') strip(p.a, p.b, p.w);
    else if (p.kind === 'block') obb(blockObb(p.u0, p.u1, p.v0, p.v1));
    else if (p.kind === 'area') {
      g.beginPath();
      for (const line of [p, p.hole]) {
        line?.points.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z)));
        g.closePath();
      }
      g.fill('evenodd');
    }
  }
  g.beginPath();
  for (const outline of [porchDriveOutline(), entranceBedOutline()]) {
    outline.forEach(([u, v], i) => { const { x, z } = blockToWorld(u, v); if (i) g.lineTo(x, z); else g.moveTo(x, z); });
    g.closePath();
  }
  g.fill('evenodd');
  g.beginPath();
  for (const outline of [STAR, ...BEDS.map((bed) => bed.points)]) {
    outline.forEach(([x, z], i) => { if (i) g.lineTo(x, z); else g.moveTo(x, z); });
    g.closePath();
  }
  g.fill('evenodd');
  g.lineCap = 'round';
  g.strokeStyle = '#fffdf6';
  for (const road of ROADS.map(hospitalRoad)) {
    if (road.kind === 'line') strip(road.a, road.b, ROAD_W);
    else {
      g.lineWidth = ROAD_W;
      g.beginPath();
      g.arc(road.x, road.z, road.R, Math.PI / 2 - road.mid - road.half, Math.PI / 2 - road.mid + road.half);
      g.stroke();
    }
  }
  g.lineWidth = LAKE_ROAD.half * 1.5;
  g.lineJoin = 'round';
  g.beginPath();
  for (const [x, z] of LAKE_ROAD.line) g.lineTo(x, z);
  g.stroke();
  for (const { line, half } of [SHOP_ROAD, PORCH_LANE]) {
    g.lineWidth = half * 2;
    g.beginPath();
    for (const [x, z] of line) g.lineTo(x, z);
    g.stroke();
  }
  g.fillStyle = '#b9b3a4';
  for (const b of CONTEXT) if (!b.gone) obb(contextObb(b));
  ROW_BOXES.forEach(obb);
  for (const pts of [COLLEGE, ...MEDICAL.wings, MEDICAL.front.outline, MEDICAL.hall, MEDICAL.annex, ...HOSPITAL.masses.map((m) => m.pts), HOSPITAL.awning]) {
    g.beginPath();
    for (const [x, z] of pts) g.lineTo(x, z);
    g.fill();
  }
  disc(MEDICAL.core.x, MEDICAL.core.z, MEDICAL.core.r);
  for (const { x, z, r } of HOSPITAL.turrets) disc(x, z, r);
  g.fillStyle = '#d99a63';
  for (const f of FOOD_FOOTPRINTS) obb(f);
  g.fillStyle = '#7f9c93';
  sector({ x: RING.x, z: RING.z, r0: RING.rIn, r1: RING.rOut, mid: 0, half: RING.half });
  for (const th of RING.wings) obb(ringWingObb(th, RING.wingSteps[0][0], RING.wingSteps[2][1]));
  disc(AHS.x, AHS.z, AHS.r);
  g.fillStyle = '#d9702c';
  for (const w of BLOCK.wings) obb(blockObb(w.u0, w.u1, w.v0, w.v1));
  g.beginPath();
  for (const [u, v] of headOutline()) { const p = blockToWorld(u, v); g.lineTo(p.x, p.z); }
  g.fill();
  return canvas;
}

function drawWalker(g, x, y, yaw, size) {
  g.save();
  g.translate(x, y);
  g.rotate(-yaw);
  g.beginPath();
  g.moveTo(0, -size);
  g.lineTo(size * 0.72, size * 0.8);
  g.lineTo(0, size * 0.38);
  g.lineTo(-size * 0.72, size * 0.8);
  g.closePath();
  g.fillStyle = '#c62f2f';
  g.strokeStyle = '#fff';
  g.lineWidth = size * 0.22;
  g.lineJoin = 'round';
  g.stroke();
  g.fill();
  g.restore();
}

const labelFont = (px) => `650 ${px}px "Segoe UI", Roboto, sans-serif`;

function drawLabel(g, text, x, y, px) {
  g.font = labelFont(px);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = px * 0.32;
  g.strokeStyle = '#fffdf6';
  g.strokeText(text, x, y);
  g.fillStyle = '#123a2b';
  g.fillText(text, x, y);
}

export function createCampusMap({ button, dialog, onJump, onMiss }) {
  const near = button.querySelector('canvas'), far = dialog.querySelector('canvas');
  const nearG = near.getContext('2d'), farG = far.getContext('2d');
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  let campus = null, here = { x: 0, z: 0, yaw: 0 }, drawn = '', gpsDrawn = '', gpsAt = -Infinity;

  function drawFar() {
    const w = far.clientWidth, h = w * MAP_DEPTH / MAP_WIDTH;
    far.width = Math.round(w * ratio);
    far.height = Math.round(h * ratio);
    farG.drawImage(campus, 0, 0, far.width, far.height);
    const px = Math.max(10, Math.min(15, w / 46)) * ratio;
    farG.font = labelFont(px);
    for (const label of placeLabels(MAP_PLACES, far.width, far.height, px, (text) => farG.measureText(text).width)) {
      drawLabel(farG, label.name, label.x, label.y, px);
    }
    const p = worldToMap(here.x, here.z);
    drawWalker(farG, p.x * far.width, p.y * far.height, here.yaw, 11 * ratio);
  }

  function open() {
    campus ||= drawCampus();
    if (dialog.open) return;
    if (document.pointerLockElement) document.exitPointerLock();
    dialog.showModal();
    drawFar();
  }

  button.addEventListener('click', open);
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  far.addEventListener('click', (e) => {
    const box = viewBox(far), { x, y } = toView(e.clientX, e.clientY);
    const spot = mapToWorld((x - box.left) / box.width, (y - box.top) / box.height);
    dialog.close();
    if (!onJump(spot)) onMiss();
  });

  return {
    open,
    // Redraws only after a visible move, so standing still costs nothing.
    update(x, z, yaw) {
      here = { x, z, yaw };
      const size = near.clientWidth;
      if (!size) return;
      const key = `${size},${x.toFixed(1)},${z.toFixed(1)},${yaw.toFixed(2)}`;
      if (key === drawn) return;
      drawn = key;
      campus ||= drawCampus();
      const px = Math.round(size * ratio), zoom = px / (NEAR_RADIUS * 2);
      if (near.width !== px) near.width = near.height = px;
      nearG.fillStyle = '#cfdcbd';
      nearG.fillRect(0, 0, px, px);
      const k = zoom / DRAW_SCALE;
      nearG.drawImage(campus, px / 2 - (x - BOUND.minX) * zoom, px / 2 - (z - BOUND.minZ) * zoom, campus.width * k, campus.height * k);
      for (const place of MAP_PLACES) {
        if (Math.hypot(place.x - x, place.z - z) < NEAR_RADIUS * 0.85) {
          drawLabel(nearG, place.name, px / 2 + (place.x - x) * zoom, px / 2 + (place.z - z) * zoom, 10 * ratio);
        }
      }
      drawWalker(nearG, px / 2, px / 2, yaw, 9 * ratio);
    },
    // Live heading-up GPS view for the 1st-person car infotainment screen, reusing the campus map.
    drawGps(g, w, h, x, z, yaw, kmh = 0, now = performance.now()) {
      if (now - gpsAt < 100) return false;
      const key = `${x.toFixed(1)},${z.toFixed(1)},${yaw.toFixed(2)},${kmh}`;
      if (key === gpsDrawn) return false;
      gpsAt = now;
      gpsDrawn = key;
      campus ||= drawCampus();
      const rail = 44, topBar = 32;
      const mapW = w - rail, mapH = h - topBar;
      const cx = rail + mapW * 0.5, cy = topBar + mapH * 0.62;
      const zoom = mapW / (NEAR_RADIUS * 1.9);
      const k = zoom / DRAW_SCALE;

      g.save();
      g.beginPath();
      g.rect(rail, topBar, mapW, mapH);
      g.clip();
      g.fillStyle = '#cfdcbd';
      g.fillRect(rail, topBar, mapW, mapH);
      g.save();
      g.translate(cx, cy);
      g.rotate(yaw);
      g.drawImage(campus, -(x - BOUND.minX) * zoom, -(z - BOUND.minZ) * zoom, campus.width * k, campus.height * k);
      g.restore();

      // Upright landmark labels near the car.
      const cos = Math.cos(yaw), sin = Math.sin(yaw);
      let nearest = null, bestD = Infinity;
      for (const place of MAP_PLACES) {
        const dx = place.x - x, dz = place.z - z;
        const d = Math.hypot(dx, dz);
        if (d < bestD) { bestD = d; nearest = place.name; }
        if (d < NEAR_RADIUS * 0.95) {
          const sx = cx + (dx * cos - dz * sin) * zoom;
          const sy = cy + (dx * sin + dz * cos) * zoom;
          if (sx > rail + 18 && sx < w - 18 && sy > topBar + 12 && sy < h - 10) {
            drawLabel(g, place.name, sx, sy, 11);
          }
        }
      }
      drawWalker(g, cx, cy, 0, 11);
      g.restore();

      // Left bezel icon rail & slim top nav bar with nearest landmark + live km/h.
      g.fillStyle = '#0c1115';
      g.fillRect(0, 0, rail, h);
      g.fillRect(rail, 0, mapW, topBar);
      g.fillStyle = '#9aa8b2';
      for (let i = 0; i < 4; i++) {
        g.beginPath();
        g.arc(rail * 0.5, 52 + i * 44, 9, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = '#4db4ff';
      g.beginPath();
      g.arc(rail * 0.5, 52, 9, 0, Math.PI * 2);
      g.fill();
      g.font = '600 13px "Segoe UI", Roboto, sans-serif';
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      g.fillStyle = '#e5edf2';
      g.fillText(nearest || 'Campus GPS', rail + 12, topBar * 0.52);
      g.textAlign = 'right';
      g.font = '700 13px ui-monospace, monospace';
      g.fillStyle = '#93c5fd';
      g.fillText(`${kmh} km/h`, w - 12, topBar * 0.52);
      return true;
    },
  };
}
