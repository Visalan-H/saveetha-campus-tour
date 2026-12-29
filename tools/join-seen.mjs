import { readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Puts the shares that save-seen.mjs made into the saved campus in `dir`: an index in
// walk.seen, and all names in stamp.json, so a later release keeps the files. Uses only
// Node. A share that is missing leaves its part of the campus drawn in full.
export function joinSeen(dir) {
  const parts = readdirSync(dir).filter((name) => /^part\d+\.json$/.test(name)), list = join(dir, 'stamp.json'), saved = JSON.parse(readFileSync(list, 'utf8'));
  if (!parts.length) throw new Error(`No lists in ${dir}`);
  const heads = parts.map((name) => JSON.parse(readFileSync(join(dir, name), 'utf8')));
  if (heads.some(({ stamp }) => stamp !== saved.stamp)) throw new Error('The lists belong to another campus');
  const tiles = Object.assign({}, ...heads.map((head) => head.tiles)), index = JSON.stringify({ ...heads[0], tiles });
  writeFileSync(join(dir, 'walk.seen'), index);
  saved.files = [...saved.files.filter(({ name }) => !name.endsWith('.seen')), { name: 'walk.seen', bytes: Buffer.byteLength(index) }, ...Object.entries(tiles).map(([name, [bytes]]) => ({ name: `${name}.seen`, bytes }))];
  writeFileSync(list, JSON.stringify(saved, null, 2) + '\n');
  for (const name of parts) rmSync(join(dir, name));
  return Object.keys(tiles).length;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  for (const dir of process.argv.slice(2)) console.log(`${dir}: ${joinSeen(dir)} tiles`);
}
