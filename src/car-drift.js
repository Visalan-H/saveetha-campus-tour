import * as THREE from 'three';
import { inBusLot, onRoad, onLakeRoad, onPaved, PARKING } from './site.js';
import { wearLawn, wateredAt } from './lawn.js';

// Classifies the ground under a car's tires into sand, asphalt, or grass.
// Only watered lawns / garden turf count as green grass; bus lot and dry bare-soil grounds count as sand.
export function carSurfaceAt(x, z) {
  if (inBusLot(x, z, 2.5)) return 'sand';
  if (onRoad(x, z, 0.35) || onLakeRoad(x, z, 0.35) || onPaved(x, z, 0.25)) return 'asphalt';
  if (x >= PARKING.x0 && x <= PARKING.x1 && z >= PARKING.z0 && z <= PARKING.z1) return 'asphalt';
  return wateredAt(x, z) >= 0.15 ? 'grass' : 'sand';
}

const MAX_MARKS = 720;
const MAX_PUFFS = 220;
const MAX_BLADES = 180;
const REAR_AXLE = 1.24;
const HALF_TRACK = 0.72;

const SAND_PALETTE = [new THREE.Color('#dfc296'), new THREE.Color('#cfb080'), new THREE.Color('#be9c6b')];
const SOIL_PALETTE = [new THREE.Color('#5a4b32'), new THREE.Color('#6b5a3c'), new THREE.Color('#4a3e29')];
const BLADE_PALETTE = [new THREE.Color('#3b6e22'), new THREE.Color('#52822d'), new THREE.Color('#6c8d38'), new THREE.Color('#8c7f49')];
const SMOKE_PALETTE = [new THREE.Color('#d2d6da'), new THREE.Color('#bcc1c7'), new THREE.Color('#a7adb4')];

const MARK_COLORS = {
  asphalt: new THREE.Color('#131416'),
  grass: new THREE.Color('#544930'),
  sand: new THREE.Color('#9c7d52'),
};

// Soft feathered tire-scuff texture (uses RGBA alpha via map, not alphaMap, so edges fade smoothly to zero).
function makeMarkTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(64, 128);
  for (let y = 0; y < 128; y++) {
    const vy = Math.sin((y / 127) * Math.PI);
    const vFade = Math.pow(vy, 0.85);
    for (let x = 0; x < 64; x++) {
      const nx = (x / 63) * 2 - 1;
      const hFade = Math.max(0, 1 - nx * nx);
      const rib = 0.74 + 0.26 * Math.cos(nx * Math.PI * 3.5);
      const grain = 0.82 + 0.18 * Math.sin(x * 12.9898 + y * 78.233);
      const a = Math.min(1, vFade * Math.pow(hFade, 1.15) * rib * grain);
      const i = (y * 64 + x) * 4;
      img.data[i] = 255;
      img.data[i + 1] = 255;
      img.data[i + 2] = 255;
      img.data[i + 3] = Math.round(a * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

// Slender 3-blade grass tuft geometry so flying grass looks like real torn blades.
function makeGrassTuftGeometry() {
  const pos = [];
  const blades = [
    { x: 0, z: 0, h: 0.13, w: 0.009, leanX: 0.028, leanZ: 0.012, a: 0.2 },
    { x: -0.011, z: 0.007, h: 0.105, w: 0.008, leanX: -0.024, leanZ: 0.018, a: 1.9 },
    { x: 0.012, z: -0.006, h: 0.095, w: 0.008, leanX: 0.018, leanZ: -0.022, a: 3.7 },
  ];
  for (const b of blades) {
    const cx = Math.cos(b.a) * b.w, cz = Math.sin(b.a) * b.w;
    pos.push(
      b.x - cx, -0.03, b.z - cz,
      b.x + cx, -0.03, b.z + cz,
      b.x + b.leanX, b.h - 0.03, b.z + b.leanZ,
    );
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

// Pooled surface-aware drift marks (asphalt skids, thinned grass tracks, sand ruts) and flying particles.
export function createDriftEffects(scene, { groundAt }) {
  const dummy = new THREE.Object3D();
  const zeroScale = new THREE.Matrix4().makeScale(0, 0, 0);

  // Feathered ground skid / thinned-turf scuff mark ring buffer (Lambert so marks follow scene lighting).
  const markGeo = new THREE.PlaneGeometry(0.38, 0.78);
  markGeo.rotateX(-Math.PI / 2);
  const markTex = makeMarkTexture();
  const markMat = new THREE.MeshLambertMaterial({
    color: 0xffffff,
    ...(markTex ? { map: markTex } : {}),
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const marks = new THREE.InstancedMesh(markGeo, markMat, MAX_MARKS);
  marks.name = 'car-drift-marks';
  marks.frustumCulled = false;
  marks.count = 0;
  for (let i = 0; i < MAX_MARKS; i++) {
    marks.setMatrixAt(i, zeroScale);
    marks.setColorAt(i, MARK_COLORS.asphalt);
  }
  marks.instanceMatrix.needsUpdate = true;
  if (marks.instanceColor) marks.instanceColor.needsUpdate = true;
  scene.add(marks);

  // Soft billowing outward sand dust clouds, soil mist, and tire smoke puffs.
  const puffGeo = new THREE.SphereGeometry(0.18, 7, 6);
  const puffMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const puffs = new THREE.InstancedMesh(puffGeo, puffMat, MAX_PUFFS);
  puffs.name = 'car-drift-particles';
  puffs.frustumCulled = false;
  puffs.count = MAX_PUFFS;
  const pool = Array.from({ length: MAX_PUFFS }, () => ({
    life: 0, maxLife: 0.6, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
    size: 1, gravity: 1.5, grow: 1.5,
  }));
  for (let i = 0; i < MAX_PUFFS; i++) {
    puffs.setMatrixAt(i, zeroScale);
    puffs.setColorAt(i, SAND_PALETTE[0]);
  }
  puffs.instanceMatrix.needsUpdate = true;
  if (puffs.instanceColor) puffs.instanceColor.needsUpdate = true;
  scene.add(puffs);

  // Dedicated slender grass blades/tufts that ONLY spawn when drifting on green grass (Lambert for scene lighting).
  const bladeGeo = makeGrassTuftGeometry();
  const bladeMat = new THREE.MeshLambertMaterial({
    color: 0xffffff,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.9,
  });
  const blades = new THREE.InstancedMesh(bladeGeo, bladeMat, MAX_BLADES);
  blades.name = 'car-drift-blades';
  blades.frustumCulled = false;
  blades.count = MAX_BLADES;
  const bladePool = Array.from({ length: MAX_BLADES }, () => ({
    life: 0, maxLife: 0.65, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
    rx: 0, ry: 0, rz: 0, vrx: 0, vry: 0, vrz: 0, size: 1,
  }));
  for (let i = 0; i < MAX_BLADES; i++) {
    blades.setMatrixAt(i, zeroScale);
    blades.setColorAt(i, BLADE_PALETTE[0]);
  }
  blades.instanceMatrix.needsUpdate = true;
  if (blades.instanceColor) blades.instanceColor.needsUpdate = true;
  scene.add(blades);

  let markCursor = 0, markCount = 0, puffCursor = 0, bladeCursor = 0;
  let lastMarkX = 1e9, lastMarkZ = 1e9, emitCarry = 0, bladeCarry = 0;
  let activePuffs = 0, activeBlades = 0, lastLook = '';
  const LOOK_TINT = { day: 0xffffff, golden: 0xecd2b4, night: 0x2a313d };

  const stampMark = (x, z, yaw, surface, intensity) => {
    const y = groundAt(x, z) + 0.018;
    const width = surface === 'grass' ? 1.4 + intensity * 0.4 : surface === 'sand' ? 1.25 : 0.85 + intensity * 0.35;
    const length = 1.0 + intensity * 0.35;
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(width, 1, length);
    dummy.updateMatrix();
    marks.setMatrixAt(markCursor, dummy.matrix);
    marks.setColorAt(markCursor, MARK_COLORS[surface] || MARK_COLORS.asphalt);
    markCursor = (markCursor + 1) % MAX_MARKS;
    if (markCount < MAX_MARKS) {
      markCount++;
      marks.count = markCount;
    }
    marks.instanceMatrix.needsUpdate = true;
    if (marks.instanceColor) marks.instanceColor.needsUpdate = true;
  };

  const spawnPuff = (x, y, z, backX, backZ, sideX, sideZ, speed, intensity, surface) => {
    const p = pool[puffCursor];
    const palette = surface === 'sand' ? SAND_PALETTE : surface === 'grass' ? SOIL_PALETTE : SMOKE_PALETTE;
    const isSand = surface === 'sand';
    const isSmoke = surface === 'asphalt';
    // Spray outward along the slide direction as well as backward behind the rear tires.
    const outward = isSand ? (2.2 + speed * 0.24) * (0.65 + Math.random() * 0.6) * (0.6 + intensity * 0.65) : (Math.random() - 0.5) * 1.4;
    const spread = (Math.random() - 0.5) * (isSand ? 1.8 : 1.0);
    const kick = (isSand ? 1.6 + speed * 0.22 : 0.9 + speed * 0.08) * (0.65 + Math.random() * 0.55) * (0.55 + intensity * 0.6);
    p.maxLife = isSand ? 0.72 + Math.random() * 0.48 : isSmoke ? 0.6 + Math.random() * 0.35 : 0.45 + Math.random() * 0.25;
    p.life = p.maxLife;
    p.x = x + (Math.random() - 0.5) * 0.36;
    p.y = y + 0.1 + Math.random() * 0.12;
    p.z = z + (Math.random() - 0.5) * 0.36;
    p.vx = backX * kick + sideX * (outward + spread);
    p.vz = backZ * kick + sideZ * (outward + spread);
    p.vy = isSand ? 0.95 + intensity * 1.35 + Math.random() * 0.75 : isSmoke ? 0.75 + Math.random() * 0.7 : 0.65 + Math.random() * 0.55;
    p.size = isSand ? 1.35 + Math.random() * 1.35 : isSmoke ? 1.05 + Math.random() * 0.9 : 0.55 + Math.random() * 0.45;
    p.gravity = isSmoke ? -0.45 : isSand ? 1.35 : 4.2;
    p.grow = isSand ? 3.0 : isSmoke ? 2.2 : 0.8;
    puffs.setColorAt(puffCursor, palette[(Math.random() * palette.length) | 0]);
    if (puffs.instanceColor) puffs.instanceColor.needsUpdate = true;
    puffCursor = (puffCursor + 1) % MAX_PUFFS;
  };

  const spawnBlade = (x, y, z, backX, backZ, sideX, sideZ, speed, intensity) => {
    const b = bladePool[bladeCursor];
    const spread = (Math.random() - 0.5) * 3.0;
    const kick = (1.8 + speed * 0.22) * (0.55 + Math.random() * 0.7) * (0.5 + intensity * 0.7);
    b.maxLife = 0.52 + Math.random() * 0.42;
    b.life = b.maxLife;
    b.x = x + (Math.random() - 0.5) * 0.34;
    b.y = y + 0.05 + Math.random() * 0.08;
    b.z = z + (Math.random() - 0.5) * 0.34;
    b.vx = backX * kick + sideX * spread;
    b.vz = backZ * kick + sideZ * spread;
    b.vy = (1.55 + intensity * 2.1 + speed * 0.06) * (0.55 + Math.random() * 0.6);
    b.rx = Math.random() * Math.PI * 2;
    b.ry = Math.random() * Math.PI * 2;
    b.rz = Math.random() * Math.PI * 2;
    b.vrx = (Math.random() - 0.5) * 14;
    b.vry = (Math.random() - 0.5) * 12;
    b.vrz = (Math.random() - 0.5) * 14;
    b.size = 0.85 + Math.random() * 0.9;
    blades.setColorAt(bladeCursor, BLADE_PALETTE[(Math.random() * BLADE_PALETTE.length) | 0]);
    if (blades.instanceColor) blades.instanceColor.needsUpdate = true;
    bladeCursor = (bladeCursor + 1) % MAX_BLADES;
  };

  return {
    update(dt, ride, pos, look = 'day') {
      if (look !== lastLook) {
        lastLook = look;
        puffMat.color.setHex(LOOK_TINT[look] ?? LOOK_TINT.day);
      }
      if (ride && !ride.stalled && !ride.fallen && (ride.driftIntensity || 0) > 0.08 && pos) {
        const intensity = ride.driftIntensity;
        const speed = Math.abs(ride.speed);
        const h = ride.heading;
        const fwdX = -Math.sin(h), fwdZ = -Math.cos(h);
        const rightX = Math.cos(h), rightZ = -Math.sin(h);
        const isCar = Boolean(ride.spec.cabin);
        const rearDist = isCar ? REAR_AXLE : (ride.spec.wheelbase || 1.2) * 0.5;
        const rearX = pos.x - fwdX * rearDist, rearZ = pos.z - fwdZ * rearDist;
        const surface = carSurfaceAt(rearX, rearZ);
        const sides = isCar ? [-1, 1] : [0];
        const track = isCar ? HALF_TRACK : 0;

        // Stamp closely spaced feathered rear-tire marks (twin for cars, single centered tire for two-wheelers).
        const stepDist = Math.hypot(rearX - lastMarkX, rearZ - lastMarkZ);
        if (stepDist >= 0.2) {
          const slipYaw = h - (ride.driftAngle || 0) * 0.7;
          const steps = stepDist > 2.2 ? 1 : Math.min(4, Math.max(1, Math.round(stepDist / 0.22)));
          for (let s = 1; s <= steps; s++) {
            const t = steps === 1 ? 1 : s / steps;
            const cx = steps === 1 ? rearX : lastMarkX + (rearX - lastMarkX) * t;
            const cz = steps === 1 ? rearZ : lastMarkZ + (rearZ - lastMarkZ) * t;
            for (const side of sides) {
              const tx = cx + rightX * side * track;
              const tz = cz + rightZ * side * track;
              stampMark(tx, tz, slipYaw, surface, intensity * (isCar ? 1 : 0.78));
              if (surface === 'grass') wearLawn(tx, tz, isCar ? 1.15 : 0.85, (isCar ? 0.52 : 0.4) + intensity * 0.42);
            }
          }
          lastMarkX = rearX;
          lastMarkZ = rearZ;
        }

        const slideSign = Math.sign(ride.driftAngle || 1);
        const speedScale = Math.min(1.4, 0.5 + speed / 12) * (isCar ? 1 : 0.78);
        // Emit soft billowing sand clouds on sand, light soil mist on grass, and tire smoke on asphalt.
        const rate = (surface === 'sand' ? 48 : surface === 'grass' ? 16 : 22) * intensity * speedScale;
        emitCarry += rate * dt;
        const count = Math.min(8, Math.floor(emitCarry));
        emitCarry -= count;
        for (let i = 0; i < count; i++) {
          const side = sides[i % sides.length];
          const tx = rearX + rightX * side * track;
          const tz = rearZ + rightZ * side * track;
          spawnPuff(tx, groundAt(tx, tz), tz, -fwdX, -fwdZ, rightX * slideSign, rightZ * slideSign, speed, intensity, surface);
        }

        // Slender fluttering grass blades ONLY spawn on green grass.
        if (surface === 'grass') {
          bladeCarry += 60 * intensity * speedScale * dt;
          const bladeCount = Math.min(10, Math.floor(bladeCarry));
          bladeCarry -= bladeCount;
          for (let i = 0; i < bladeCount; i++) {
            const side = sides[i % sides.length];
            const tx = rearX + rightX * side * track;
            const tz = rearZ + rightZ * side * track;
            spawnBlade(tx, groundAt(tx, tz), tz, -fwdX, -fwdZ, rightX * slideSign, rightZ * slideSign, speed, intensity);
          }
        } else {
          bladeCarry = 0;
        }
      } else {
        emitCarry = 0;
        bladeCarry = 0;
      }

      // Advance soft dust / smoke puffs.
      let dirty = false, live = 0;
      for (let i = 0; i < MAX_PUFFS; i++) {
        const p = pool[i];
        if (p.life <= 0) continue;
        p.life -= dt;
        dirty = true;
        if (p.life <= 0) {
          puffs.setMatrixAt(i, zeroScale);
          continue;
        }
        live++;
        const u = 1 - p.life / p.maxLife;
        p.vy -= p.gravity * dt;
        const drag = Math.exp(-2.1 * dt);
        p.vx *= drag;
        p.vz *= drag;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        const fade = u < 0.15 ? u / 0.15 : 1 - (u - 0.15) / 0.85;
        const s = Math.max(0.01, p.size * (1 + p.grow * u) * fade);
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(s, s * 0.72, s);
        dummy.updateMatrix();
        puffs.setMatrixAt(i, dummy.matrix);
      }
      if (dirty || activePuffs > 0) {
        activePuffs = live;
        puffs.instanceMatrix.needsUpdate = true;
      }

      // Advance fluttering grass blade tufts.
      let bladeDirty = false, liveBlades = 0;
      for (let i = 0; i < MAX_BLADES; i++) {
        const b = bladePool[i];
        if (b.life <= 0) continue;
        b.life -= dt;
        bladeDirty = true;
        if (b.life <= 0) {
          blades.setMatrixAt(i, zeroScale);
          continue;
        }
        liveBlades++;
        const u = 1 - b.life / b.maxLife;
        b.vy -= 5.8 * dt;
        const drag = Math.exp(-2.8 * dt);
        b.vx *= drag;
        b.vz *= drag;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.z += b.vz * dt;
        b.rx += b.vrx * dt;
        b.ry += b.vry * dt;
        b.rz += b.vrz * dt;
        const fade = u < 0.1 ? u / 0.1 : u > 0.75 ? (1 - u) / 0.25 : 1;
        const s = Math.max(0.01, b.size * fade);
        dummy.position.set(b.x, b.y, b.z);
        dummy.rotation.set(b.rx, b.ry, b.rz);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        blades.setMatrixAt(i, dummy.matrix);
      }
      if (bladeDirty || activeBlades > 0) {
        activeBlades = liveBlades;
        blades.instanceMatrix.needsUpdate = true;
      }
    },
  };
}
