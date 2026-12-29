// What shows from each patch of walking ground. seen-make.js writes the lists into
// walk.seen beside the saved campus. A page without that file draws everything.

// The layer of what stays out of the picture. Shadows still take it in.
export const UNSEEN = 2;

// One bit for each object of the saved campus, then one for each place of each nearby set.
export const rowBytes = ({ objects, places }) => Math.ceil((objects + places.reduce((sum, n) => sum + n, 0)) / 8);
export const setBit = (row, i) => { row[i >> 3] |= 1 << (i & 7); };
export const hasBit = (row, i) => (row[i >> 3] >> (i & 7)) & 1;

// Neighbours see almost the same, so each patch is saved as its difference from the one before.
export function packSeen(head, rows) {
  const text = new TextEncoder().encode(JSON.stringify(head)), size = rowBytes(head), out = new Uint8Array(4 + text.length + size * rows.length);
  new DataView(out.buffer).setUint32(0, text.length, true);
  out.set(text, 4);
  rows.forEach((row, k) => {
    const at = 4 + text.length + k * size;
    for (let i = 0; i < size; i++) out[at + i] = row[i] ^ (k ? rows[k - 1][i] : 0);
  });
  return out;
}

export function readSeen(buffer) {
  const length = new DataView(buffer).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, length)));
  const size = rowBytes(head), bytes = new Uint8Array(buffer.slice(4 + length));
  if (bytes.length !== size * head.nx * head.nz) throw new Error('The lists of what shows are cut short');
  for (let i = size; i < bytes.length; i++) bytes[i] ^= bytes[i - size];
  return { head, rows: Array.from({ length: head.nx * head.nz }, (_, k) => bytes.subarray(k * size, (k + 1) * size)) };
}

// The patch under a spot, or -1 where the lists do not hold. The outermost patches lack
// neighbours, so they only lend their lists. `height` is metres above the floor.
export function patchAt({ x0, z0, nx, nz, size, low, high }, x, z, height) {
  const i = Math.floor((x - x0) / size), k = Math.floor((z - z0) / size);
  return i > 0 && k > 0 && i < nx - 1 && k < nz - 1 && height >= low && height <= high ? k * nx + i : -1;
}

// What shows from a patch or from any patch around it. A visitor between two sampled
// spots sees past corners that neither spot sees past.
export function around({ head: { nx }, rows }, patch, out = new Uint8Array(rows[0].length)) {
  out.fill(0);
  for (let k = -nx; k <= nx; k += nx) for (let i = -1; i <= 1; i++) rows[patch + k + i].forEach((v, at) => { out[at] |= v; });
  return out;
}

export class Sight {
  constructor(lists, objects, sets) {
    const { head } = lists, placed = new Set(sets.flatMap((s) => s.levels.flatMap((l) => l.meshes)));
    if (head.objects !== objects.length || head.places.join() !== sets.map((s) => s.places.length).join()) throw new Error('The lists of what shows belong to another campus');
    this.lists = lists;
    this.sets = sets;
    this.single = objects.map((o, i) => [o, i]).filter(([o]) => o.isMesh && !placed.has(o));
    this.row = new Uint8Array(lists.rows[0].length);
    this.patch = -1;
  }

  // Leaves out what cannot show from the spot. Without one everything is drawn.
  update(spot, height) {
    const patch = spot ? patchAt(this.lists.head, spot.x, spot.z, height) : -1;
    if (patch === this.patch) return;
    this.patch = patch;
    const row = patch < 0 ? null : around(this.lists, patch, this.row);
    for (const [o, i] of this.single) o.layers.set(row && !hasBit(row, i) ? UNSEEN : 0);
    let from = this.lists.head.objects;
    for (const set of this.sets) {
      set.show(row && Uint8Array.from(set.places, (_, i) => hasBit(row, from + i)));
      from += set.places.length;
    }
  }
}
