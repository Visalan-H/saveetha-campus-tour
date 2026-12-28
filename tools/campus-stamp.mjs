import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const TIERS = ['low', 'mid', 'high'];

// Names a state of the source. Saved campus files carry it, and the page takes only
// files with its own stamp.
export function campusStamp(tier, root = ROOT) {
  const hash = createHash('sha256').update(tier);
  function add(name) {
    const content = readFileSync(join(root, name), 'utf8').replace(/\r\n/g, '\n');
    hash.update(`${Buffer.byteLength(name)}:${name}:${Buffer.byteLength(content)}:`).update(content);
  }
  function walk(dir) {
    for (const entry of readdirSync(join(root, dir), { withFileTypes: true }).sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)) {
      const name = `${dir}/${entry.name}`;
      if (entry.isDirectory()) walk(name);
      else if (entry.isFile()) add(name);
      else throw new Error(`Unsupported source entry: ${name}`);
    }
  }
  walk('src');
  const version = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8')).packages['node_modules/three'].version;
  hash.update(`three:${version}`);
  add(tier === 'low' ? 'surface-photos-lite.js' : 'surface-photos.js');
  return hash.digest('hex').slice(0, 12);
}
