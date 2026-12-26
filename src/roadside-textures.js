import * as THREE from 'three';
import { rng } from './rng.js';

// Canvas textures for the roadside works. Nothing ships as an image file. The
// unit tests run without a DOM, so every maker returns null there.
const hasDom = typeof document !== 'undefined';

export function canvasMap(w, h, draw, seed = 61, { repeat = true, srgb = true } = {}) {
  if (!hasDom) return null;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d'), rng(seed), w, h);
  const map = new THREE.CanvasTexture(canvas);
  if (srgb) map.colorSpace = THREE.SRGBColorSpace;
  if (repeat) map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;
  return map;
}

export function speckle(base, dots, count, size) {
  return (c, r, w, h) => {
    c.fillStyle = base;
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < count; i++) {
      c.fillStyle = dots[Math.floor(r() * dots.length)];
      c.fillRect(r() * w, r() * h, 1 + r() * size, 1 + r() * size);
    }
  };
}

const blot = (c, r, w, h, n, colors, minR, maxR, alpha) => {
  for (let i = 0; i < n; i++) {
    c.fillStyle = colors[i % colors.length];
    c.globalAlpha = alpha * (.5 + r() * .5);
    const x = r() * w, y = r() * h, rx = minR + r() * (maxR - minR), ry = rx * (.45 + r() * .5), a = r() * Math.PI;
    // Draw the blot again across each edge so the tile repeats without a seam.
    for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) {
      c.beginPath();
      c.ellipse(x + ox, y + oy, rx, ry, a, 0, Math.PI * 2);
      c.fill();
    }
  }
  c.globalAlpha = 1;
};

const dryLeaves = (c, r, w, h, n, size) => {
  const tones = ['#b7974f', '#9c7638', '#7c5a34', '#c3a964'];
  for (let i = 0; i < n; i++) {
    c.fillStyle = tones[i % tones.length];
    c.beginPath();
    c.ellipse(r() * w, r() * h, size * (.5 + r() * .5), size * (.25 + r() * .2), r() * Math.PI, 0, Math.PI * 2);
    c.fill();
  }
};

// Dust and compacted clay around the December works. One map covers the
// straight yard, so the darker soil at each heap follows its footprint.
export function yardEarth(length, depth, heaps) {
  return canvasMap(1536, 448, (c, r, w, h) => {
    speckle('#ac8563', ['#987455', '#c3a37d', '#825d45'], 38000, 1.6)(c, r, w, h);
    blot(c, r, w, h, 450, ['#764c38', '#dfb681', '#854732'], 12, 80, .19);
    blot(c, r, w, h, 2300, ['#725542', '#f4d4a6'], 2, 12, .22);
    for (const { s, w: offset, rx, rz } of heaps) {
      c.save();
      c.translate(s * w / length, -offset * h / depth);
      c.scale(rx * w / length, rz * h / depth);
      const shade = c.createRadialGradient(0, 0, .5, 0, 0, 1.55);
      shade.addColorStop(0, 'rgba(58,30,16,.75)');
      shade.addColorStop(1, 'rgba(80,42,23,0)');
      c.fillStyle = shade;
      c.fillRect(-2, -2, 4, 4);
      c.restore();
    }
  }, 227, { repeat: false });
}

// Worn grey concrete of the walk with a faint square grid, dust and dry leaves
// (111433 11.25 and 12 s, 111523 0 s). One tile spans 2.4 m.
export const CONCRETE_TILE = 2.4;
export function wornConcrete() {
  return canvasMap(512, 512, (c, r, w, h) => {
    speckle('#928977', ['#857c6b', '#9f9684', '#7b7262'], 9000, 1.6)(c, r, w, h);
    blot(c, r, w, h, 60, ['#7d7464', '#a39a88', '#877760'], 20, 90, .22);
    c.fillStyle = 'rgba(70,62,52,.13)';
    for (let i = 0; i < 20; i++) {
      c.fillRect(i * w / 20, 0, 1.4, h);
      c.fillRect(0, i * h / 20, w, 1.4);
    }
    c.fillStyle = 'rgba(66,58,48,.4)';
    c.fillRect(0, 0, 3, h);
    dryLeaves(c, r, w, h, 7, 6);
  }, 419);
}

// Small square tiles, brownish pink, along the road side (111402 5 s, 111433 12 s).
export const STRIP_TILE = 1.2;
export function stripTiles() {
  return canvasMap(384, 384, (c, r, w, h) => {
    const n = 10, p = w / n, tones = ['#96867a', '#9c8c7e', '#8f8074', '#998a7c'];
    c.fillStyle = '#74695d';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      c.fillStyle = tones[Math.floor(r() * tones.length)];
      c.fillRect(i * p + 1.3, j * p + 1.3, p - 2.6, p - 2.6);
    }
    blot(c, r, w, h, 26, ['#8a7a6b', '#b9a894'], 16, 60, .25);
  }, 211);
}

// Brown garden soil, trodden flat, with dry leaves (111433 7 to 11.25 s). 4 m a tile.
export const SOIL_TILE = 4;
export function gardenSoil() {
  return canvasMap(1024, 1024, (c, r, w, h) => {
    speckle('#8f6a4c', ['#7d5a40', '#a07a59', '#6d4d37', '#a88663'], 42000, 2)(c, r, w, h);
    blot(c, r, w, h, 130, ['#74533b', '#a58160', '#80604a'], 20, 120, .2);
    dryLeaves(c, r, w, h, 130, 7);
  }, 431);
}

// Hand-painted yellow road line, broken where the paint has worn off.
export function wornLine() {
  return canvasMap(512, 32, (c, r, w, h) => {
    c.clearRect(0, 0, w, h);
    c.fillStyle = '#b89d62';
    c.fillRect(0, 3, w, h - 6);
    c.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 190; i++) {
      c.globalAlpha = .4 + r() * .6;
      c.beginPath();
      c.ellipse(r() * w, r() < .6 ? (r() < .5 ? 2 : h - 2) : r() * h, 2 + r() * 12, 1 + r() * 4, 0, 0, Math.PI * 2);
      c.fill();
    }
  }, 433);
}

// Orange-red laterite clay with dry cracks, tyre ruts and rubble. 3 m a tile.
export const CLAY_TILE = 3;
export function redClay() {
  return canvasMap(512, 512, (c, r, w, h) => {
    c.fillStyle = '#b87449';
    c.fillRect(0, 0, w, h);
    blot(c, r, w, h, 70, ['#cc8650', '#a65a36', '#d89a66', '#94502f'], 18, 70, .32);
    // Tyre ruts run along the walk.
    for (const y of [92, 118, 356, 382]) {
      c.fillStyle = 'rgba(88,44,26,.28)';
      c.fillRect(0, y, w, 8 + r() * 6);
    }
    c.strokeStyle = 'rgba(70,34,20,.5)';
    c.lineWidth = 1;
    for (let i = 0; i < 26; i++) {
      let x = r() * w, y = r() * h;
      c.beginPath();
      c.moveTo(x, y);
      for (let k = 0; k < 5; k++) {
        x += (r() - .5) * 40;
        y += (r() - .5) * 40;
        c.lineTo(x, y);
      }
      c.stroke();
    }
    const rubble = ['#8f8174', '#b2a28d', '#8b543b', '#786d61', '#b98c63'];
    for (let i = 0; i < 500; i++) {
      c.fillStyle = rubble[Math.floor(r() * rubble.length)];
      const s = 1 + r() * r() * 4;
      c.beginPath();
      c.ellipse(r() * w, r() * h, s, s * (.55 + r() * .4), r() * 3, 0, Math.PI * 2);
      c.fill();
    }
    for (let i = 0; i < 6000; i++) {
      c.fillStyle = r() < .5 ? 'rgba(60,28,16,.28)' : 'rgba(230,170,120,.25)';
      c.fillRect(r() * w, r() * h, 1.4, 1.4);
    }
  }, 223);
}

// Damp soil floor of the open trench: dark at the walls, lighter in the middle.
// The map runs 0 to 1 across the trench width (111402 2.5 s).
export function trenchFloor() {
  return canvasMap(256, 64, (c, r, w, h) => {
    c.fillStyle = '#c08a58';
    c.fillRect(0, 0, w, h);
    blot(c, r, w, h, 40, ['#a8703f', '#d3a06c'], 6, 30, .4);
    blot(c, r, w, h, 60, ['#b07a48', '#cf9c68', '#9c6a3e'], 4, 22, .5);
    for (let i = 0; i < 260; i++) {
      c.fillStyle = r() < .6 ? '#8d8983' : '#8a4a30';
      c.fillRect(r() * w, 8 + r() * (h - 16), 1 + r() * 4, 1 + r() * 3);
    }
  }, 227);
}

// Grey grit with dry leaves (111433 0 to 5 s). The pile uses a planar map, 4 m a tile.
export const GRIT_TILE = 4;
export function gritAndLeaves() {
  return canvasMap(512, 512, (c, r, w, h) => {
    c.fillStyle = '#8a857c';
    c.fillRect(0, 0, w, h);
    blot(c, r, w, h, 40, ['#9a958b', '#6f6b64', '#847d70'], 14, 60, .3);
    for (let i = 0; i < 9000; i++) {
      const k = r();
      c.fillStyle = k < .4 ? '#aaa59a' : k < .7 ? '#5b5750' : '#948a78';
      c.fillRect(r() * w, r() * h, 1 + r() * 2.2, 1 + r() * 2.2);
    }
    const leaves = ['#b99b3a', '#a7822c', '#8d6a2a', '#c8ad52'];
    for (let i = 0; i < 70; i++) {
      c.fillStyle = leaves[i % leaves.length];
      c.beginPath();
      c.ellipse(r() * w, r() * h, 5 + r() * 5, 2 + r() * 2, r() * Math.PI, 0, Math.PI * 2);
      c.fill();
    }
  }, 229);
}

// Flat concrete ring paint wrapped once round the ring. Chips show the grey
// cement under the paint, mostly along the rims (111433 5.0 s).
export function ringPaint(paint, chip = '#a39d90') {
  return canvasMap(256, 128, (c, r, w, h) => {
    c.fillStyle = paint;
    c.fillRect(0, 0, w, h);
    blot(c, r, w, h, 14, ['rgba(255,255,255,1)', 'rgba(0,0,0,1)'], 10, 40, .08);
    for (let i = 0; i < 140; i++) {
      const edge = r() < .65;
      const y = edge ? (r() < .5 ? r() * 14 : h - r() * 14) : r() * h;
      c.fillStyle = r() < .8 ? chip : 'rgba(60,50,40,.55)';
      c.fillRect(r() * w, y, 1 + r() * 5, 1 + r() * 3);
    }
    c.fillStyle = chip;
    c.fillRect(0, 0, w, 3);
    c.fillRect(0, h - 3, w, 3);
  }, 233);
}

// Green shade net, close mesh with a yellow edge band along the top.
export function sheerNet() {
  return canvasMap(256, 160, (c, r, w, h) => {
    c.clearRect(0, 0, w, h);
    c.fillStyle = 'rgba(26,132,96,.8)';
    c.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 5) {
      c.fillStyle = 'rgba(16,104,74,.3)';
      c.fillRect(x, 0, 1.3, h);
    }
    for (let y = 0; y < h; y += 5) {
      c.fillStyle = 'rgba(16,104,74,.25)';
      c.fillRect(0, y, w, 1.1);
    }
    c.fillStyle = 'rgba(232,200,60,.95)';
    c.fillRect(0, 0, w, 6);
    c.fillStyle = 'rgba(30,125,85,.85)';
    c.fillRect(0, h - 3, w, 3);
  }, 237);
}

// Weathered white plaster of the factory wall: rust and damp run down from the
// coping and rise from the foot (YumWrTOYGYM, 16:21). One tile spans 12 m.
export const WALL_TILE = 12;
export function stainedWall() {
  return canvasMap(1024, 360, (c, r, w, h) => {
    speckle('#d5d0c4', ['#c4beb0', '#e2ded4', '#b7b0a2'], 9000, 2)(c, r, w, h);
    blot(c, r, w, h, 60, ['#b9b2a4', '#e6e2d8', '#a79f90'], 20, 110, .22);
    for (let i = 0; i < 90; i++) {
      const x = r() * w, length = h * (.15 + r() * .6), top = c.createLinearGradient(0, 0, 0, length);
      top.addColorStop(0, i % 3 ? 'rgba(74,70,62,.4)' : 'rgba(150,92,48,.42)');
      top.addColorStop(1, 'rgba(110,90,66,0)');
      c.fillStyle = top;
      c.fillRect(x, 0, 2 + r() * 12, length);
    }
    const foot = c.createLinearGradient(0, h * .72, 0, h);
    foot.addColorStop(0, 'rgba(140,92,56,0)');
    foot.addColorStop(1, 'rgba(120,74,44,.62)');
    c.fillStyle = foot;
    c.fillRect(0, h * .72, w, h * .28);
    // Precast panel joints every 3 m.
    c.fillStyle = 'rgba(70,64,56,.5)';
    for (let x = 0; x < w; x += w / 4) c.fillRect(x, 0, 3, h);
  }, 311);
}

// Trodden sandy soil under trees, pale where feet pass and darker where damp stays.
export const SAND_TILE = 7;
export function sandySoil() {
  return canvasMap(1024, 1024, (c, r, w, h) => {
    speckle('#a89d90', ['#b9ae9f', '#978b7d', '#a1968a', '#c4b9a9', '#8b7f71'], 60000, 1.8)(c, r, w, h);
    blot(c, r, w, h, 90, ['#bcb1a2', '#8f8375', '#c3b8a8', '#998c7c'], 40, 150, .16);
    blot(c, r, w, h, 500, ['#7d7264', '#c8beae'], 2, 9, .22);
    // Short scuffs, twigs and grit.
    for (let i = 0; i < 260; i++) {
      const x = r() * w, y = r() * h, a = r() * 6.283, d = 6 + r() * 20;
      c.strokeStyle = r() < .7 ? 'rgba(112,100,86,.25)' : 'rgba(78,58,42,.6)';
      c.lineWidth = .8 + r() * 1.6;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
      c.stroke();
    }
  }, 1584);
}

// Painted planks. Brush lines and faint grain run along the board. The bench colour tints it.
export function paintedPlank() {
  return canvasMap(256, 256, (c, r, w, h) => {
    c.fillStyle = '#f0ebe8';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 160; i++) {
      c.fillStyle = r() < .6 ? `rgba(120,90,84,${.03 + r() * .07})` : `rgba(255,250,246,${.05 + r() * .1})`;
      c.fillRect(r() * w - 40, r() * h, 40 + r() * 200, .6 + r() * 1.6);
    }
  }, 1585);
}
