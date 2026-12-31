// What shows from each patch of walking ground. seen-make.js writes the lists beside the
// saved campus, one file for each tile of patches and an index in walk.seen. Without
// them the page draws everything.

// The layer of what stays out of the picture. Shadows still take it in.
export const UNSEEN = 2;

// One bit for each object of the saved campus, then one for each place of each nearby set.
export const rowBytes = ({ objects, places }) => Math.ceil((objects + places.reduce((sum, n) => sum + n, 0)) / 8);
export const setBit = (row, i) => { row[i >> 3] |= 1 << (i & 7); };
export const hasBit = (row, i) => (row[i >> 3] >> (i & 7)) & 1;

// A tile file marks which patches have a list, then holds those lists. Neighbours see
// almost the same, so each list is saved as its difference from the one before.
export function packTile(rows) {
  const have = new Uint8Array(Math.ceil(rows.length / 8)), held = rows.filter((row, k) => row && (setBit(have, k), true)), size = held[0]?.length || 0;
  const out = new Uint8Array(have.length + size * held.length);
  out.set(have);
  held.forEach((row, k) => {
    for (let i = 0; i < size; i++) out[have.length + k * size + i] = row[i] ^ (k ? held[k - 1][i] : 0);
  });
  return out;
}

export function readTile(head, buffer) {
  const all = new Uint8Array(buffer), size = rowBytes(head), count = (head.tile + 2) ** 2, from = Math.ceil(count / 8), rows = Array(count).fill(null);
  let at = from;
  for (let k = 0; k < count; k++) if (hasBit(all, k)) {
    if (at > from) for (let i = 0; i < size; i++) all[at + i] ^= all[at + i - size];
    rows[k] = all.subarray(at, at += size);
  }
  if (at !== all.length) throw new Error('The lists of what shows are cut short');
  return rows;
}

// The tile that holds a patch, and where in it. Each tile is `tile` patches wide and also
// carries the patches around it.
export function placeIn({ tile }, i, k) {
  const a = Math.floor(i / tile), b = Math.floor(k / tile);
  return { name: `walk${a}x${b}`, at: (k - b * tile + 1) * (tile + 2) + i - a * tile + 1 };
}

export const patchAt = ({ x0, z0, size }, x, z) => [Math.floor((x - x0) / size), Math.floor((z - z0) / size)];

// What shows from a patch or from any patch around it. A visitor between two sampled
// spots sees past corners that neither spot sees past.
export function around({ tile }, rows, at, out) {
  out.fill(0);
  for (const k of [-tile - 2, 0, tile + 2]) for (let i = -1; i <= 1; i++) rows[at + k + i]?.forEach((v, n) => { out[n] |= v; });
  return out;
}

// Tiles this many metres ahead are fetched before the walker needs them.
const AHEAD = 30;

export class Sight {
  // `fetchTile(name)` resolves to the bytes of one tile.
  constructor(head, fetchTile, objects, sets) {
    const placed = new Set(sets.flatMap((s) => s.levels.flatMap((l) => l.meshes)));
    if (head.objects !== objects.length || head.places.join() !== sets.map((s) => s.places.length).join()) throw new Error('The lists of what shows belong to another campus');
    this.head = head;
    this.fetchTile = fetchTile;
    this.tiles = new Map();
    this.sets = sets;
    this.single = objects.map((o, i) => [o, i]).filter(([o]) => o.isMesh && !placed.has(o));
    this.row = new Uint8Array(rowBytes(head));
    this.now = null;
    this.patch = '';
  }

  // Holds the tiles around a spot and lets go of the rest. One that fails is tried again
  // after the walker has been away.
  hold(x, z) {
    const near = new Set();
    for (const a of [-AHEAD, 0, AHEAD]) for (const b of [-AHEAD, 0, AHEAD]) near.add(placeIn(this.head, ...patchAt(this.head, x + a, z + b)).name);
    for (const name of this.tiles.keys()) if (!near.has(name)) this.tiles.delete(name);
    for (const name of near) if (this.head.tiles[name] && !this.tiles.has(name)) {
      const tile = { rows: null };
      this.tiles.set(name, tile);
      this.fetchTile(name).then((buffer) => {
        tile.rows = readTile(this.head, buffer);
        this.patch = '';
      }).catch(() => {});
    }
  }

  // Leaves out what cannot show from the spot. Without one, too high up, or where no list
  // has arrived, everything is drawn. `height` is metres above the floor.
  update(spot, height) {
    const { head } = this;
    if (!spot || !(height >= head.low && height <= head.high)) {
      this.patch = '';
      this.show(null);
      return;
    }
    const [i, k] = patchAt(head, spot.x, spot.z), patch = `${i},${k}`;
    if (patch === this.patch) return;
    this.hold(spot.x, spot.z);
    this.patch = patch;
    const { name, at } = placeIn(head, i, k), rows = this.tiles.get(name)?.rows;
    this.show(rows?.[at] ? around(head, rows, at, this.row) : null);
  }

  show(row) {
    if (!row && !this.now) return;
    this.now = row;
    for (const [o, i] of this.single) o.layers.set(row && !hasBit(row, i) ? UNSEEN : 0);
    let from = this.head.objects;
    for (const set of this.sets) {
      set.show(row && Uint8Array.from(set.places, (_, i) => hasBit(row, from + i)));
      from += set.places.length;
    }
  }
}
