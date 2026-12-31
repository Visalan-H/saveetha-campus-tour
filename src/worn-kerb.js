import * as THREE from 'three';
import { mesh } from './materials.js';
import { canvasMap } from './roadside-textures.js';
import { soft } from './hostel-road.js';
import { rng } from './rng.js';

// Eight painted stones in one drawing: four yellow above four black. The upper half of
// each tile is the top of the stone, the lower half its side.
const stonePaint = () => canvasMap(1024, 256, (c, r, w, h) => {
  const W = w / 4, H = h / 2;
  for (let row = 0; row < 2; row++) for (let k = 0; k < 4; k++) {
    const x = k * W, y = row * H;
    c.save();
    c.beginPath();
    c.rect(x, y, W, H);
    c.clip();
    c.fillStyle = row ? '#3a3834' : '#c79a35';
    c.fillRect(x, y, W, H);
    for (let i = 0; i < 26; i++) soft(c, x + r() * W, y + r() * H, 14 + r() * 50, 6 + r() * 20, i % 2 ? '172,158,132' : '62,54,42', .06 + r() * .1);
    // Paint has come off along the upper edge and at both ends, down to the concrete.
    for (let i = 0; i < 70; i++) {
      const edge = i % 3, px = edge === 2 ? (r() < .5 ? r() * 14 : W - r() * 14) : r() * W, py = edge === 2 ? r() * H : H / 2 + (r() - .5) * 15;
      c.fillStyle = ['#9b9282', '#aca391', '#857c6d'][i % 3];
      c.globalAlpha = .55 + r() * .4;
      c.beginPath();
      c.ellipse(x + px, y + py, 1.5 + r() * 9, 1 + r() * 4, r() * 3, 0, Math.PI * 2);
      c.fill();
    }
    c.globalAlpha = 1;
    // Tyre scuffs on the side and road dust along the foot.
    for (let i = 0; i < 5; i++) {
      c.fillStyle = `rgba(28,26,24,${.1 + r() * .16})`;
      c.fillRect(x + r() * W * .7, y + H * (.6 + r() * .2), 20 + r() * 90, 1 + r() * 3);
    }
    for (let i = 0; i < 40; i++) soft(c, x + r() * W, y + H, 10 + r() * 30, 6 + r() * 16, '142,124,98', .28);
    for (let i = 0; i < 160; i++) {
      c.fillStyle = i % 2 ? 'rgba(200,188,164,.35)' : 'rgba(40,36,30,.35)';
      c.fillRect(x + r() * W, y + r() * H, 1 + r() * 2, 1 + r() * 2);
    }
    c.restore();
  }
}, 2261, { repeat: false });

// The cross section in metres, from the foot of the front face over the top to the back,
// with how far down the tile each point lies.
const SECTION = [[.12, 0, 1], [.118, .165, .56], [.09, .198, .46], [-.09, .198, .04], [-.118, .165, .56], [-.12, 0, 1]];

// Cast kerb stones with rounded edges, each a little out of line. A stone is { x, z, yaw, dark }.
export function wornKerbs(scene, stones, name) {
  const pos = [], uv = [], random = rng(2262);
  const corner = ([x, y, z], u, v) => { pos.push(x, y, z); uv.push(u, v); };
  for (const { x, z, yaw, dark } of stones) {
    const turn = yaw + (random() - .5) * .035, cos = Math.cos(turn), sin = Math.sin(turn), sink = random() * .02, out = (random() - .5) * .022, half = .478 + random() * .012;
    const at = (along, across, y) => [x + along * cos + (across + out) * sin, Math.max(0, y - (y ? sink : 0)), z - along * sin + (across + out) * cos];
    const tile = Math.floor(random() * 4), u0 = (tile + .02) / 4, u1 = (tile + .98) / 4, V = (v) => 1 - ((dark ? 1 : 0) + .02 + v * .96) / 2;
    for (let i = 1; i < SECTION.length; i++) {
      const [w0, y0, v0] = SECTION[i - 1], [w1, y1, v1] = SECTION[i];
      const a = [at(-half, w0, y0), u0, V(v0)], b = [at(half, w0, y0), u1, V(v0)], c = [at(half, w1, y1), u1, V(v1)], d = [at(-half, w1, y1), u0, V(v1)];
      for (const p of [a, b, c, a, c, d]) corner(...p);
    }
    for (const end of [-1, 1]) for (let i = 1; i < SECTION.length - 1; i++) {
      const fan = [SECTION[0], SECTION[i], SECTION[i + 1]].map(([w, y]) => [at(end * half, w, y), u0 + .01 + (w + .12) * .2, V(1 - y * 2.2)]);
      for (const p of end < 0 ? fan : fan.reverse()) corner(...p);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  scene.add(mesh(g, new THREE.MeshStandardMaterial({ map: stonePaint(), roughness: .9 }), { name, cast: false }));
}
