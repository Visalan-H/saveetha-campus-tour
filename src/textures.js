import * as THREE from 'three';
import { rng } from './rng.js';

export { rng };

// Periods are whole numbers of cells, so wrap with int32 remainders. Engines
// run a floating-point remainder far slower, and this lookup runs several
// times per sample for every texel of every generated texture.
export function valueNoise(seed, size = 256) {
  const r = rng(seed);
  const g = new Float32Array(size * size);
  for (let i = 0; i < g.length; i++) g[i] = r();
  return (x, y, wx, wy) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const fx = x - xi;
    const fy = y - yi;
    const mx = Math.min(wx, size) | 0;
    const my = Math.min(wy, size) | 0;
    let x0 = (xi | 0) % mx;
    let y0 = (yi | 0) % my;
    if (x0 < 0) x0 += mx;
    if (y0 < 0) y0 += my;
    const x1 = x0 + 1 === mx ? 0 : x0 + 1;
    const y1 = y0 + 1 === my ? 0 : y0 + 1;
    const a = g[y0 * size + x0];
    const b = g[y0 * size + x1];
    const c = g[y1 * size + x0];
    const d = g[y1 * size + x1];
    const u = fx * fx * (3 - 2 * fx);
    const v = fy * fy * (3 - 2 * fy);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
}

function fbm(n, u, v, fx, fy, oct) {
  let s = 0;
  let amp = 0.5;
  let norm = 0;
  for (let o = 0; o < oct; o++) {
    s += amp * n(u * fx, v * fy, fx, fy);
    norm += amp;
    amp *= 0.5;
    fx *= 2;
    fy *= 2;
  }
  return s / norm;
}

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function pixels(w, h, fn) {
  const c = canvas(w, h);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h);
  const d = img.data;
  const out = [0, 0, 0, 255];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      fn(x / w, y / h, out, x, y);
      const i = (y * w + x) * 4;
      d[i] = out[0];
      d[i + 1] = out[1];
      d[i + 2] = out[2];
      d[i + 3] = out[3];
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function tex(c, { srgb = true, repeat = true, aniso = 4 } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

function speckle(ctx, w, h, count, r, colorFn, sizeMin, sizeMax) {
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = colorFn(r());
    ctx.beginPath();
    ctx.arc(r() * w, r() * h, sizeMin + r() * (sizeMax - sizeMin), 0, Math.PI * 2);
    ctx.fill();
  }
}

// One tile spans about 3 m on walls. Every noise term uses whole periods so
// the tile repeats without a seam. Weathering is soot and rain run-off in
// thin vertical streaks, as on painted concrete after a few monsoons; the
// relief is fine grain and small pores, not lumps.
export function concrete(S, aniso, seed = 11, { base = [206, 198, 180], dirt = 1 } = {}) {
  const n1 = valueNoise(seed);
  const n2 = valueNoise(seed + 7);
  const n3 = valueNoise(seed + 13);
  const heights = new Float32Array(S * S);
  const map = pixels(S, S, (u, v, o, x, y) => {
    const m = fbm(n1, u, v, 4, 4, 4);
    const fine = fbm(n2, u, v, 96, 96, 2);
    const grain = n2(u * 256, v * 256, 256, 256);
    const run = n3(u * 22, v * 2, 22, 2) * 0.65 + n3(u * 57, v * 3, 57, 3) * 0.35;
    const streak = Math.min(1, Math.max(0, run - 0.5) * 3.2) * dirt;
    const blotch = Math.max(0, m - 0.6) * 1.6 * dirt;
    const soil = Math.min(0.55, streak * 0.4 + blotch * 0.35);
    const L = 0.93 + (m - 0.5) * 0.1 + (fine - 0.5) * 0.07 - streak * 0.05;
    o[0] = (base[0] * (1 - soil) + 118 * soil) * L;
    o[1] = (base[1] * (1 - soil) + 114 * soil) * L;
    o[2] = (base[2] * (1 - soil) + 102 * soil) * L;
    heights[y * S + x] = 0.55 + (grain - 0.5) * 0.4 + (fine - 0.5) * 0.25 + (m - 0.5) * 0.08;
  });
  const bump = pixels(S, S, (u, v, o, x, y) => {
    const h = Math.max(0, Math.min(1, heights[y * S + x])) * 255;
    o[0] = o[1] = o[2] = h;
  });
  const r = rng(seed + 3);
  const mctx = map.getContext('2d');
  const bctx = bump.getContext('2d');
  const pores = Math.floor((S * S) / 700);
  const k = S / 1024;
  for (let i = 0; i < pores; i++) {
    const x = r() * S;
    const y = r() * S;
    const rad = (0.35 + r() * r() * 1.1) * k + 0.2;
    mctx.fillStyle = `rgba(84,80,72,${0.12 + r() * 0.22})`;
    mctx.beginPath();
    mctx.arc(x, y, rad, 0, Math.PI * 2);
    mctx.fill();
    bctx.fillStyle = 'rgba(0,0,0,0.55)';
    bctx.beginPath();
    bctx.arc(x, y, rad, 0, Math.PI * 2);
    bctx.fill();
  }
  return { map: tex(map, { aniso }), bump: tex(bump, { srgb: false, aniso }) };
}

export function interlockingPavers() {
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 512;
  const c = canvas.getContext('2d');
  c.fillStyle = '#c6b49c'; c.fillRect(0,0,512,512);
  // Repeating staggered, dog-bone joints, drawn once rather than as individual stones.
  c.lineWidth = 2; c.strokeStyle = '#948576';
  for (let row=-1; row<17; row++) {
    const y=row*32, offset=(row%2)*32;
    for (let col=-1; col<9; col++) {
      const x=col*64+offset;
      c.beginPath(); c.moveTo(x,y); c.lineTo(x+24,y); c.lineTo(x+28,y+4);
      c.lineTo(x+36,y+4); c.lineTo(x+40,y); c.lineTo(x+64,y);
      c.lineTo(x+64,y+12); c.lineTo(x+60,y+16); c.lineTo(x+64,y+20);
      c.lineTo(x+64,y+32); c.lineTo(x+40,y+32); c.lineTo(x+36,y+28);
      c.lineTo(x+28,y+28); c.lineTo(x+24,y+32); c.lineTo(x,y+32);
      c.lineTo(x,y+20); c.lineTo(x+4,y+16); c.lineTo(x,y+12); c.closePath(); c.stroke();
    }
  }
  return canvas;
}

export function paving(S, aniso, seed = 21) {
  const n = valueNoise(seed);
  const n2 = valueNoise(seed + 5);
  const r = rng(seed);
  const cols = 4;
  const rows = 8;
  const tone = [];
  for (let i = 0; i < cols * rows; i++) tone.push([0.86 + r() * 0.22, r() * 0.06 - 0.03]);
  const grout = 2.5 / S;
  const slab = (u, v) => {
    const row = Math.floor(v * rows);
    const off = row % 2 ? 0.5 / cols : 0;
    const uu = (u + off) % 1;
    const col = Math.floor(uu * cols);
    const fu = uu * cols - col;
    const fv = v * rows - row;
    const edge = Math.min(fu / cols, (1 - fu) / cols, fv / rows, (1 - fv) / rows);
    return { id: row * cols + col, edge };
  };
  const heights = new Float32Array(S * S);
  const map = pixels(S, S, (u, v, o, x, y) => {
    const { id, edge } = slab(u, v);
    const [t, warm] = tone[id];
    const sp = fbm(n, u, v, 128, 128, 2);
    const stain = fbm(n2, u, v, 3, 3, 4);
    let L = t * (0.92 + (sp - 0.5) * 0.35) * (1 - Math.max(0, stain - 0.58) * 0.9);
    const isGrout = edge < grout;
    if (isGrout) L = 0.45;
    else if (edge < grout * 3) L *= 0.9;
    o[0] = 178 * L * (1 + warm);
    o[1] = 173 * L;
    o[2] = 164 * L * (1 - warm);
    heights[y * S + x] = isGrout ? 0.1 : 0.7 + (sp - 0.5) * 0.3;
  });
  const bump = pixels(S, S, (u, v, o, x, y) => {
    o[0] = o[1] = o[2] = heights[y * S + x] * 255;
  });
  return { map: tex(map, { aniso }), bump: tex(bump, { srgb: false, aniso }) };
}

export function grass(S, aniso, seed = 31) {
  const n = valueNoise(seed);
  const n2 = valueNoise(seed + 9);
  const map = pixels(S, S, (u, v, o) => {
    const m = fbm(n, u, v, 3, 3, 5);
    const blade = n2(u * 200, v * 60, 200, 60);
    const dry = Math.max(0, m - 0.6) * 2.2;
    const L = 0.75 + blade * 0.35 + (m - 0.5) * 0.3;
    o[0] = (62 * (1 - dry) + 128 * dry) * L;
    o[1] = (98 * (1 - dry) + 118 * dry) * L;
    o[2] = (38 * (1 - dry) + 58 * dry) * L;
  });
  return tex(map, { aniso });
}

export function road(aniso, seed = 41) {
  const W = 256;
  const H = 1024;
  const n = valueNoise(seed);
  const c = pixels(W, H, (u, v, o) => {
    const m = fbm(n, u, v, 8, 32, 4);
    const wear = Math.exp(-(((u - 0.3) / 0.06) ** 2)) + Math.exp(-(((u - 0.7) / 0.06) ** 2));
    const L = 0.85 + (m - 0.5) * 0.35 - wear * 0.08;
    o[0] = 70 * L;
    o[1] = 70 * L;
    o[2] = 72 * L;
  });
  const ctx = c.getContext('2d');
  const r = rng(seed);
  speckle(ctx, W, H, 9000, r, (t) => `rgba(${t > 0.5 ? '170,168,160' : '25,25,28'},0.5)`, 0.3, 1.1);
  ctx.fillStyle = 'rgba(232,230,222,0.9)';
  ctx.fillRect(W * 0.04, 0, W * 0.018, H);
  ctx.fillRect(W * 0.942, 0, W * 0.018, H);
  ctx.fillStyle = 'rgba(226,178,40,0.92)';
  ctx.fillRect(W * 0.49, H * 0.05, W * 0.02, H * 0.22);
  ctx.fillRect(W * 0.49, H * 0.55, W * 0.02, H * 0.22);
  return tex(c, { aniso });
}

export function glass(seed = 51) {
  const W = 1024;
  const H = 256;
  const bays = 6;
  const c = canvas(W, H);
  const rm = canvas(W, H);
  const ctx = c.getContext('2d');
  const rctx = rm.getContext('2d');
  const r = rng(seed);
  const bw = W / bays;
  const frame = 7;
  const spandrel = H * 0.16;
  const rmFill = (rough, metal, x, y, w, h) => {
    rctx.fillStyle = `rgb(0,${rough},${metal})`;
    rctx.fillRect(x, y, w, h);
  };
  for (let i = 0; i < bays; i++) {
    const x = i * bw;
    const g = ctx.createLinearGradient(0, 0, 0, H);
    const lit = r() < 0.15;
    g.addColorStop(0, lit ? '#5d584d' : '#3a454c');
    g.addColorStop(0.55, lit ? '#3d3932' : '#232b31');
    g.addColorStop(1, '#161b1f');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, bw, H);
    rmFill(16, 70, x, 0, bw, H);
    if (r() < 0.3) {
      const drop = H * (0.15 + r() * 0.5);
      const half = r() < 0.4;
      const bx = half ? x + (r() < 0.5 ? 0 : bw / 2) : x;
      const bwid = half ? bw / 2 : bw;
      ctx.fillStyle = r() < 0.5 ? '#8f8b82' : '#7d7f7a';
      ctx.fillRect(bx, 0, bwid, drop);
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      for (let y = 4; y < drop; y += 6) ctx.fillRect(bx, y, bwid, 1.5);
      rmFill(60, 90, bx, 0, bwid, drop);
    }
    ctx.fillStyle = '#4a4c4e';
    ctx.fillRect(x, H - spandrel, bw, spandrel);
    rmFill(190, 0, x, H - spandrel, bw, spandrel);
    ctx.fillStyle = '#8b9095';
    const bars = [
      [x, 0, frame, H],
      [x + bw - frame, 0, frame, H],
      [x + bw / 2 - frame / 2, 0, frame * 0.8, H - spandrel],
      [x, 0, bw, frame],
      [x, H * 0.28, bw, frame * 0.8],
      [x, H - spandrel - frame, bw, frame],
    ];
    for (const [bx, by, bwid, bh] of bars) {
      ctx.fillRect(bx, by, bwid, bh);
      rmFill(110, 210, bx, by, bwid, bh);
    }
  }
  return { map: tex(c), rm: tex(rm, { srgb: false }) };
}

// Build a cutout texture by hand: transparent texels take their colour from
// coarser levels, so edges never fade to black, and every level keeps the
// alpha coverage of the full-size image, so leaves don't thin out with distance.
function cutout(c, cutoff = 0.4) {
  const W = c.width;
  const H = c.height;
  const src = c.getContext('2d').getImageData(0, 0, W, H).data;
  const first = new Float32Array(W * H * 4);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const s = ((H - 1 - y) * W + x) * 4;
      const o = (y * W + x) * 4;
      const a = src[s + 3] / 255;
      first[o] = src[s] * a;
      first[o + 1] = src[s + 1] * a;
      first[o + 2] = src[s + 2] * a;
      first[o + 3] = a;
    }
  }
  const levels = [{ w: W, h: H, d: first }];
  for (let { w, h, d } = levels[0]; w > 1 || h > 1; ) {
    const nw = Math.max(1, w >> 1);
    const nh = Math.max(1, h >> 1);
    const n = new Float32Array(nw * nh * 4);
    for (let y = 0; y < nh; y++) {
      for (let x = 0; x < nw; x++) {
        for (const [sx, sy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
          const i = (Math.min(h - 1, y * 2 + sy) * w + Math.min(w - 1, x * 2 + sx)) * 4;
          for (let k = 0; k < 4; k++) n[(y * nw + x) * 4 + k] += d[i + k] / 4;
        }
      }
    }
    levels.push({ w: nw, h: nh, d: n });
    w = nw;
    h = nh;
    d = n;
  }
  const covered = (d, s) => {
    let k = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] * s > cutoff) k++;
    return k / (d.length / 4);
  };
  const target = covered(first, 1);
  const mips = new Array(levels.length);
  for (let l = levels.length - 1; l >= 0; l--) {
    const { w, h, d } = levels[l];
    let lo = 1;
    let hi = 1;
    if (l > 0 && target > 0) {
      hi = 16;
      for (let it = 0; it < 14; it++) {
        const mid = (lo + hi) / 2;
        if (covered(d, mid) < target) lo = mid;
        else hi = mid;
      }
    }
    const out = new Uint8Array(w * h * 4);
    const coarse = mips[l + 1];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const o = (y * w + x) * 4;
        const a = d[o + 3];
        if (a > 0.02) {
          for (let k = 0; k < 3; k++) out[o + k] = Math.min(255, d[o + k] / a);
        } else if (coarse) {
          const c = ((y >> 1) * coarse.width + (x >> 1)) * 4;
          for (let k = 0; k < 3; k++) out[o + k] = coarse.data[c + k];
        }
        out[o + 3] = Math.min(255, a * hi * 255);
      }
    }
    mips[l] = { data: out, width: w, height: h };
  }
  const t = new THREE.DataTexture(mips[0].data, W, H);
  t.mipmaps = mips;
  t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

const css = (c) => `rgb(${c.map((v) => Math.max(0, Math.min(255, Math.round(v)))).join(',')})`;

// Sunlit young leaves run yellow-green; old interior leaves are deep blue-green.
function leafTone(r, light, young = 0) {
  const g = (46 + 54 * light + r() * 18) * (1 + young * 0.2);
  return [g * (0.56 + 0.18 * young + r() * 0.1), g, g * (0.34 + r() * 0.08 - young * 0.1)];
}

function leaf(ctx, x, y, angle, l, w, tone, bend = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  for (const half of [-1, 1]) {
    const k = half > 0 ? 1.08 : 0.8;
    ctx.fillStyle = css(tone.map((v) => v * k));
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(l * 0.25, half * w, l * 0.7, half * w * 0.8 + bend, l, bend);
    ctx.lineTo(0, 0);
    ctx.fill();
  }
  ctx.strokeStyle = css(tone.map((v) => v * 1.22));
  ctx.lineWidth = Math.max(0.5, w * 0.12);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(l * 0.5, bend * 0.4, l * 0.94, bend);
  ctx.stroke();
  ctx.restore();
}

function twig(ctx, pts, width, color = '#5b4a36') {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.stroke();
}

// Mango, jamun and neem style spray: fans of long leaves at the twig ends.
function broadSpray(ctx, r, cx, cy, S, narrow) {
  for (let i = 0; i < 40; i++) {
    const a = r() * Math.PI * 2;
    const d = S * 0.3 * Math.sqrt(r());
    const l = S * (narrow ? 0.11 : 0.085) * (0.7 + r() * 0.5);
    leaf(ctx, cx + Math.cos(a) * d, cy + Math.sin(a) * d, r() * Math.PI * 2, l, l * (narrow ? 0.18 : 0.3), leafTone(r, 0.05 + r() * 0.2));
  }
  const knots = 9 + Math.floor(r() * 3);
  for (let j = 0; j < knots; j++) {
    const depth = j / knots;
    const a = r() * Math.PI * 2;
    const d = S * (0.06 + 0.24 * Math.sqrt(r()));
    const kx = cx + Math.cos(a) * d;
    const ky = cy + Math.sin(a) * d * 0.9;
    twig(ctx, [[cx + (r() - 0.5) * 20, cy + S * 0.2], [(cx + kx) / 2 + (r() - 0.5) * 14, (cy + ky) / 2], [kx, ky]], 1.6);
    const n = 7 + Math.floor(r() * 4);
    for (let i = 0; i < n; i++) {
      const la = a + (i / n - 0.5) * 3.4 + (r() - 0.5) * 0.6;
      const l = S * (narrow ? 0.13 : 0.1) * (0.75 + r() * 0.5);
      const w = l * (narrow ? 0.17 : 0.27) * (0.85 + r() * 0.3);
      const up = -Math.sin(la) * 0.5 + 0.5;
      const tone = leafTone(r, 0.15 + 0.55 * depth + 0.3 * up, r() < 0.15 ? 1 : 0);
      leaf(ctx, kx, ky, la, l, w, tone, (r() - 0.5) * w * 1.2);
    }
  }
}

// Rain tree and gulmohar: bipinnate fronds of tiny leaflets.
function fineSpray(ctx, r, cx, cy, S) {
  const fronds = 15;
  for (let j = 0; j < fronds; j++) {
    const depth = j / fronds;
    const a = r() * Math.PI * 2;
    const len = S * (0.18 + r() * 0.16);
    const sx = cx + Math.cos(a) * S * 0.08 * r();
    const sy = cy + Math.sin(a) * S * 0.08 * r();
    const curl = (r() - 0.5) * 0.6;
    twig(ctx, [[sx, sy], [sx + Math.cos(a + curl) * len, sy + Math.sin(a + curl) * len]], 0.9, '#62583e');
    const pinnae = 7;
    for (let p = 1; p <= pinnae; p++) {
      const t = p / (pinnae + 1);
      const px = sx + Math.cos(a + curl * t) * len * t;
      const py = sy + Math.sin(a + curl * t) * len * t;
      for (const side of [-1, 1]) {
        const pa = a + side * (0.9 + r() * 0.4);
        const pl = S * 0.075 * (1 - 0.4 * t) * (0.8 + r() * 0.4);
        const tone = leafTone(r, 0.25 + 0.5 * depth + 0.25 * r(), r() < 0.2 ? 1 : 0);
        for (let k = 0; k < 7; k++) {
          const u = (k + 0.5) / 7;
          const lx = px + Math.cos(pa) * pl * u;
          const ly = py + Math.sin(pa) * pl * u;
          for (const s2 of [-1, 1]) leaf(ctx, lx, ly, pa + s2 * 1.1 + (r() - 0.5) * 0.3, S * 0.022, S * 0.008, tone);
        }
      }
    }
  }
}

// Clipped hedge and ixora: small glossy leaves packed into a dense, ragged dome.
function shrubSpray(ctx, r, cx, cy, S) {
  const n = 260;
  for (let i = 0; i < n; i++) {
    const t = i / n;
    const a = r() * Math.PI * 2;
    const d = S * 0.4 * Math.sqrt(r()) * (0.85 + 0.15 * Math.sin(a * 5));
    const x = cx + Math.cos(a) * d;
    const y = cy + Math.sin(a) * d;
    const l = S * (0.045 + r() * 0.035);
    const tone = leafTone(r, 0.1 + 0.75 * t + 0.15 * (1 - (y - cy + S * 0.4) / (S * 0.8)), r() < 0.08 ? 1 : 0);
    leaf(ctx, x, y, a + (r() - 0.5) * 1.6, l, l * 0.38, tone);
  }
}

const BLOOMS = [
  { petals: ['#d8342c', '#e8502f', '#c9282a'], size: 0.022, head: 7, heads: 16 },
  { petals: ['#c2187a', '#d02a8a', '#a8156a'], size: 0.04, head: 3, heads: 22 },
  { petals: ['#f2c21c', '#e9b10f', '#f6d34a'], size: 0.045, head: 2, heads: 16 },
  { petals: ['#f3a0b6', '#fbe7ec', '#e8839f'], size: 0.035, head: 3, heads: 18 },
];

export function palmFrond(seed = 61) {
  const W = 128;
  const H = 512;
  const c = canvas(W, H);
  const ctx = c.getContext('2d');
  const r = rng(seed);
  const cx = W / 2;
  const leaflets = 66;
  for (const side of [-1, 1]) {
    for (let k = 0; k < leaflets; k++) {
      const t = (k + r() * .85) / leaflets;
      const y = H * (1 - t);
      const env = Math.sin(Math.PI * Math.min(1, 0.1 + t * 0.95)) * (0.75 + r() * 0.25);
      const len = (W / 2 - 3) * env;
      const rise = len * (.42 + r() * .8);
      const g = 82 + r() * 44;
      const yellow = t > 0.85 ? (t - 0.85) * 3 : 0;
      const color = css([g * 0.66 + yellow * 70, g + 8, g * 0.3 + r() * 12]);
      ctx.fillStyle = color;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1 + r() * 1.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx, y);
      ctx.quadraticCurveTo(cx + side * len * 0.5, y - rise * 0.2 - 4, cx + side * len, y - rise);
      ctx.quadraticCurveTo(cx + side * len * 0.45, y - rise * 0.35 + 5, cx, y + 6.5);
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.strokeStyle = '#8c9446';
  ctx.lineCap = 'round';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx, H);
  ctx.lineTo(cx, 0);
  ctx.stroke();
  return cutout(c, 0.31);
}

// A 2x2 atlas: two broadleaf sprays, a fine rain-tree spray and a dense hedge.
// With flowers, every cell is a hedge in a different bloom.
// With dusty, leaf tones are remapped to a pale grey-green ramp, for creeper.
export function leafCluster(seed = 71, flowers = false, dusty = false) {
  const S = 256;
  const c = canvas(S * 2, S * 2);
  const ctx = c.getContext('2d');
  const r = rng(seed);
  for (let cell = 0; cell < 4; cell++) {
    const cx = (cell % 2) * S + S / 2;
    const cy = Math.floor(cell / 2) * S + S / 2;
    ctx.save();
    ctx.beginPath();
    ctx.rect(cx - S / 2 + 4, cy - S / 2 + 4, S - 8, S - 8);
    ctx.clip();
    if (flowers || cell === 3) shrubSpray(ctx, r, cx, cy, S);
    else if (cell === 2) fineSpray(ctx, r, cx, cy, S);
    else broadSpray(ctx, r, cx, cy, S, cell === 1);
    if (flowers) {
      const b = BLOOMS[cell];
      for (let i = 0; i < b.heads; i++) {
        const a = r() * Math.PI * 2;
        const d = Math.sqrt(r()) * S * 0.34;
        const hx = cx + Math.cos(a) * d;
        const hy = cy + Math.sin(a) * d - S * 0.03;
        for (let k = 0; k < b.head * 3; k++) {
          const fa = r() * Math.PI * 2;
          const fd = r() * S * b.size * Math.sqrt(b.head);
          const fx = hx + Math.cos(fa) * fd;
          const fy = hy + Math.sin(fa) * fd;
          ctx.fillStyle = b.petals[Math.floor(r() * b.petals.length)];
          for (let p = 0; p < 4; p++) {
            const pa = (p / 4) * Math.PI * 2 + fa;
            ctx.beginPath();
            ctx.ellipse(fx + Math.cos(pa) * S * b.size * 0.4, fy + Math.sin(pa) * S * b.size * 0.4, S * b.size * 0.45, S * b.size * 0.28, pa, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }
    ctx.restore();
  }
  if (dusty) {
    const img = ctx.getImageData(0, 0, S * 2, S * 2);
    const d = img.data;
    for (let k = 0; k < d.length; k += 4) {
      if (!d[k + 3]) continue;
      const t = Math.min(1, Math.max(0, (d[k] * 0.3 + d[k + 1] * 0.59 + d[k + 2] * 0.11 - 35) / 95));
      d[k] = 82 + 70 * t;
      d[k + 1] = 90 + 70 * t;
      d[k + 2] = 58 + 48 * t;
    }
    ctx.putImageData(img, 0, 0);
  }
  return cutout(c);
}

export function grassBlades(seed = 81) {
  const W = 128;
  const H = 128;
  const c = canvas(W, H);
  const ctx = c.getContext('2d');
  const r = rng(seed);
  for (let i = 0; i < 46; i++) {
    const x = 6 + r() * (W - 12);
    const h = H * (0.45 + r() * 0.55);
    const lean = (r() - 0.5) * 40;
    const g = 64 + r() * 36;
    ctx.fillStyle = css([g * (0.78 + r() * 0.2), g + 8, g * 0.4 + r() * 10]);
    ctx.beginPath();
    ctx.moveTo(x - 2.2, H);
    ctx.quadraticCurveTo(x + lean * 0.3, H - h * 0.6, x + lean, H - h);
    ctx.quadraticCurveTo(x + lean * 0.3 + 1.5, H - h * 0.5, x + 2.2, H);
    ctx.fill();
  }
  return cutout(c, 0.45);
}

export function palmBark(seed = 91) {
  const W = 128;
  const H = 512;
  const n = valueNoise(seed);
  const c = pixels(W, H, (u, v, o) => {
    const m = fbm(n, u, v, 4, 16, 4);
    const ring = Math.pow(Math.abs(Math.sin(v * Math.PI * 18 + m * 2)), 18);
    const L = 0.78 + (m - 0.5) * 0.4 - ring * 0.18;
    o[0] = 150 * L;
    o[1] = 140 * L;
    o[2] = 124 * L;
  });
  return tex(c);
}

export function treeBark(seed = 95) {
  const W = 128;
  const H = 256;
  const n = valueNoise(seed);
  const c = pixels(W, H, (u, v, o) => {
    const m = fbm(n, u, v, 28, 5, 4);
    const L = .47 + m * .98 - .26 * Math.pow(Math.abs(Math.sin(u*96 + 8*m)), 10);
    o[0] = 98 * L;
    o[1] = 84 * L;
    o[2] = 70 * L;
  });
  return tex(c);
}

export { canvas as makeCanvas, tex as canvasTexture, cutout };

const rgb = (c, k = 1) => `rgb(${Math.round(c[0] * k)},${Math.round(c[1] * k)},${Math.round(c[2] * k)})`;

export function facade({
  seed = 1,
  wall,
  glass = [46, 58, 66],
  frame = [236, 234, 226],
  cols = 4,
  rows = 4,
  win = [0.2, 0.8, 0.22, 0.78],
  frameW = 5,
  mullions = 1,
  transom = true,
  chajja = false,
  blinds = 0.35,
  lit = 0.08,
  size = 512,
  stain = 0.25,
  nightLit = 0.45,
} = {}) {
  const W = size;
  const H = size;
  const n = valueNoise(seed);
  const c = pixels(W, H, (u, v, o) => {
    const m = fbm(n, u, v, 6, 6, 4);
    const streak = Math.max(0, n(u * 60, v * 3, 60, 3) - 0.55) * stain * 2;
    const L = 0.92 + (m - 0.5) * 0.16 - streak;
    o[0] = wall[0] * L;
    o[1] = wall[1] * L;
    o[2] = wall[2] * L;
  });
  const ctx = c.getContext('2d');
  const rm = canvas(W, H);
  const rctx = rm.getContext('2d');
  rctx.fillStyle = 'rgb(0,235,0)';
  rctx.fillRect(0, 0, W, H);
  // Rooms lit after dark. A separate stream keeps the daytime map unchanged.
  const em = canvas(W, H);
  const ectx = em.getContext('2d');
  ectx.fillStyle = '#000';
  ectx.fillRect(0, 0, W, H);
  const night = rng(seed + 977);
  const r = rng(seed + 1);
  const cw = W / cols;
  const ch = H / rows;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const x0 = col * cw + win[0] * cw;
      const x1 = col * cw + win[1] * cw;
      const y0 = row * ch + (1 - win[3]) * ch;
      const y1 = row * ch + (1 - win[2]) * ch;
      const w = x1 - x0;
      const h = y1 - y0;
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fillRect(x0 - 2, y0 - 2, w + 4, h + 6);
      const g = ctx.createLinearGradient(0, y0, 0, y1);
      const on = r() < lit;
      const k = 0.85 + r() * 0.3;
      g.addColorStop(0, on ? '#8c826c' : rgb(glass, 1.25 * k));
      g.addColorStop(0.6, on ? '#6b6250' : rgb(glass, 0.9 * k));
      g.addColorStop(1, rgb(glass, 0.62 * k));
      ctx.fillStyle = g;
      ctx.fillRect(x0, y0, w, h);
      rctx.fillStyle = 'rgb(0,22,200)';
      rctx.fillRect(x0, y0, w, h);
      const glow = night() < nightLit;
      if (glow) {
        // Tube lights read cool white, older fittings and curtains warm.
        const warm = night() < 0.5;
        const kk = 0.5 + night() * 0.5;
        const eg = ectx.createLinearGradient(0, y0, 0, y1);
        eg.addColorStop(0, rgb(warm ? [255, 206, 150] : [230, 240, 255], kk));
        eg.addColorStop(1, rgb(warm ? [236, 160, 96] : [176, 198, 236], kk * 0.75));
        ectx.fillStyle = eg;
        ectx.fillRect(x0, y0, w, h);
      }
      if (r() < blinds) {
        const drop = h * (0.2 + r() * 0.6);
        ctx.fillStyle = r() < 0.5 ? 'rgb(214,206,188)' : 'rgb(190,184,170)';
        ctx.fillRect(x0, y0, w, drop);
        rctx.fillStyle = 'rgb(0,140,60)';
        rctx.fillRect(x0, y0, w, drop);
        if (glow) {
          ectx.fillStyle = 'rgba(0,0,0,0.55)';
          ectx.fillRect(x0, y0, w, drop);
        }
      }
      ctx.fillStyle = rgb(frame);
      rctx.fillStyle = 'rgb(0,120,120)';
      const bars = [
        [x0 - frameW / 2, y0 - frameW / 2, w + frameW, frameW],
        [x0 - frameW / 2, y1 - frameW / 2, w + frameW, frameW],
        [x0 - frameW / 2, y0, frameW, h],
        [x1 - frameW / 2, y0, frameW, h],
      ];
      for (let mm = 1; mm <= mullions; mm++) bars.push([x0 + (w * mm) / (mullions + 1) - frameW * 0.35, y0, frameW * 0.7, h]);
      if (transom) bars.push([x0, y0 + h * 0.3, w, frameW * 0.7]);
      ectx.fillStyle = '#000';
      for (const [bx, by, bw, bh] of bars) {
        ctx.fillRect(bx, by, bw, bh);
        rctx.fillRect(bx, by, bw, bh);
        ectx.fillRect(bx, by, bw, bh);
      }
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fillRect(x0 - frameW, y1 + frameW / 2, w + frameW * 2, 3);
      if (chajja) {
        ctx.fillStyle = rgb(wall, 1.06);
        ctx.fillRect(x0 - cw * 0.06, y0 - ch * 0.09, w + cw * 0.12, ch * 0.05);
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.fillRect(x0 - cw * 0.04, y0 - ch * 0.04, w + cw * 0.08, ch * 0.07);
      }
    }
  }
  return { map: tex(c), rm: tex(rm, { srgb: false }), em: tex(em), layout: { cols, rows } };
}

export function solarPanel() {
  const W = 128;
  const H = 256;
  const c = canvas(W, H);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#b9bec4';
  ctx.fillRect(0, 0, W, H);
  const cols = 6;
  const rows = 10;
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      const x = 5 + (i * (W - 10)) / cols;
      const y = 5 + (j * (H - 10)) / rows;
      const g = ctx.createLinearGradient(x, y, x + 20, y + 24);
      g.addColorStop(0, '#26355a');
      g.addColorStop(1, '#141d36');
      ctx.fillStyle = g;
      ctx.fillRect(x + 1, y + 1, (W - 10) / cols - 2, (H - 10) / rows - 2);
    }
  }
  const t = tex(c, { repeat: false });
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

export function banner(text) {
  const W = 1024;
  const H = 128;
  const c = canvas(W, H);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ede6d6';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#ae1d21';
  ctx.font = 'bold 79px Arial, sans-serif';
  ctx.shadowColor = '#52291966';
  ctx.shadowOffsetY = 3;
  ctx.shadowBlur = 2;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, W / 2, H / 2 - 2, W - 60);
  return tex(c, { repeat: false });
}

export function groundMacro(seed = 141) {
  const S = 512;
  const n = valueNoise(seed);
  const n2 = valueNoise(seed + 3);
  const c = pixels(S, S, (u, v, o) => {
    const m = fbm(n, u, v, 5, 5, 5);
    const d = fbm(n2, u, v, 14, 14, 3);
    const dry = Math.min(1, Math.max(0, (m - 0.47) * 3.4 + (d - 0.5) * 0.9));
    const bare = Math.min(1, Math.max(0, (m - 0.6) * 5 + (d - 0.5) * 1.2));
    const k = 0.9 + d * 0.2;
    const f = [0.88 + dry * 0.34 + bare * 0.42, 1.0 + dry * 0.1 + bare * 0.14, 0.82 + dry * 0.12 + bare * 0.3];
    o[0] = Math.min(255, (f[0] * k * 255) / 2);
    o[1] = Math.min(255, (f[1] * k * 255) / 2);
    o[2] = Math.min(255, (f[2] * k * 255) / 2);
  });
  return tex(c);
}

export function blob() {
  const S = 64;
  const c = canvas(S, S);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgb(255,255,255)');
  g.addColorStop(0.45, 'rgb(150,150,150)');
  g.addColorStop(1, 'rgb(0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  const t = tex(c, { repeat: false, srgb: false });
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

export function curtainGlass(seed = 151, { bays = 8, open = 0.22, tint = [176, 190, 188] } = {}) {
  const W = 1024;
  const H = 256;
  const c = canvas(W, H);
  const ctx = c.getContext('2d');
  const rm = canvas(W, H);
  const rctx = rm.getContext('2d');
  const r = rng(seed);
  const bw = W / bays;
  const head = H * 0.14;
  rctx.fillStyle = 'rgb(0,150,40)';
  rctx.fillRect(0, 0, W, H);
  for (let i = 0; i < bays; i++) {
    const x = i * bw;
    const shut = r() > open;
    const fold = shut ? 1 : 0.15 + r() * 0.5;
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#647578');
    g.addColorStop(1, '#394a4e');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, bw, H);
    const cw = bw * fold;
    const cx = r() < 0.5 ? x : x + bw - cw;
    const k = 0.94 + r() * 0.08;
    for (let px = 0; px < cw; px++) {
      // Curtains read as soft, wide folds through the glazing, not narrow blinds.
      const ph = Math.sin((px / 25) * Math.PI * 2 + i * 1.7);
      const L = (0.94 + ph * 0.025) * k;
      ctx.fillStyle = `rgb(${Math.round(tint[0] * L)},${Math.round(tint[1] * L)},${Math.round(tint[2] * L)})`;
      ctx.fillRect(cx + px, head * 0.4, 1, H - head * 0.4);
    }
    rctx.fillStyle = 'rgb(0,175,20)';
    rctx.fillRect(cx, 0, cw, H);
    if (!shut) {
      rctx.fillStyle = 'rgb(0,86,215)';
      rctx.fillRect(x, 0, bw, H);
      rctx.fillStyle = 'rgb(0,175,20)';
      rctx.fillRect(cx, 0, cw, H);
    }
    const sheen = ctx.createLinearGradient(x, 0, x + bw, H);
    sheen.addColorStop(0, 'rgba(255,255,255,0.10)');
    sheen.addColorStop(0.5, 'rgba(255,255,255,0)');
    sheen.addColorStop(1, 'rgba(255,255,255,0.06)');
    ctx.fillStyle = sheen;
    ctx.fillRect(x, 0, bw, H);
  }
  // The projecting bands shade the top of each curtain wall bay.
  const shade = ctx.createLinearGradient(0, 0, 0, H);
  shade.addColorStop(0, 'rgba(15,29,31,.55)');
  shade.addColorStop(.22, 'rgba(21,39,42,.12)');
  shade.addColorStop(1, 'rgba(28,53,55,.02)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#657171';
  rctx.fillStyle = 'rgb(0,90,220)';
  const bars = [[0, 0, W, 3], [0, H - 3, W, 3]];
  for (let i = 0; i <= bays; i++) bars.push([i * bw - 1, 0, 2, H]);
  for (const [x, y, w, h] of bars) {
    ctx.fillRect(x, y, w, h);
    rctx.fillRect(x, y, w, h);
  }
  return { map: tex(c), rm: tex(rm, { srgb: false }) };
}

// Broad, lightly reflective panes at the recessed entrance. The substantial
// white columns are modelled separately; only fine glass joints belong here.
export function porchGlass() {
  const c = canvas(512, 256), ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#606357');
  g.addColorStop(.32, '#454d3f');
  g.addColorStop(.37, '#303932');
  g.addColorStop(.75, '#202820');
  g.addColorStop(1, '#383b2d');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 512, 256);
  // Muted reflections and the pale geometric frieze behind the upper panes.
  for (let x = 0; x < 512; x += 64) {
    ctx.fillStyle = x % 128 ? '#7b806b' : '#59675a';
    ctx.fillRect(x, 8, 64, 37);
    ctx.fillStyle = 'rgba(200,184,127,.36)';
    ctx.beginPath();
    ctx.moveTo(x, 8);
    ctx.lineTo(x+64, 45);
    ctx.lineTo(x, 45);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(219,226,211,.24)';
  for (let x = 0; x < 512; x += 128) ctx.fillRect(x, 0, 2, 256);
  return tex(c);
}

export function cladding(seed = 161, { base = [168, 166, 178], joint = 0.25, polish = false } = {}) {
  const W = 128;
  const H = 256;
  const n = valueNoise(seed);
  const r = rng(seed);
  const c = pixels(W, H, (u, v, o) => {
    const m = fbm(n, u, v, 4, 8, 3);
    const L = 0.9 + (m - 0.5) * 0.18;
    o[0] = base[0] * L;
    o[1] = base[1] * L;
    o[2] = base[2] * L;
  });
  const ctx = c.getContext('2d');
  if (polish) speckle(ctx, W, H, 2600, r, (t) => (t > 0.5 ? 'rgba(146,116,105,0.16)' : 'rgba(20,8,10,0.26)'), 0.3, 0.85);
  ctx.fillStyle = polish ? 'rgba(10,4,6,0.6)' : 'rgba(70,70,80,0.55)';
  const rows = Math.round(1 / joint);
  for (let k = 0; k < rows; k++) ctx.fillRect(0, (k * H) / rows, W, 2);
  ctx.fillRect(0, 0, 2, H);
  ctx.fillRect(W / 2, 0, 2, H);
  return tex(c);
}
