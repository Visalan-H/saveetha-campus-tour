import { existsSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPage } from './page.mjs';
import { runPage } from './run-page.mjs';
import { campusStamp, TIERS } from './campus-stamp.mjs';

export { campusStamp };

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function requireTier(tier) {
  if (!TIERS.includes(tier)) throw new Error(`Unknown tier: ${tier}`);
}

export function safeFile(dir, name) {
  if (!/^[a-z0-9.-]+$/.test(name) || name === '.' || name === '..' || name === 'stamp.json') throw new Error(`Invalid file name: ${name}`);
  const path = resolve(dir, name);
  if (!path.startsWith(resolve(dir) + sep)) throw new Error(`Invalid file path: ${name}`);
  return path;
}

export function staleTiers(tiers = TIERS, root = ROOT) {
  return tiers.filter((tier) => {
    requireTier(tier);
    try {
      const dir = join(root, 'campus', tier);
      const saved = JSON.parse(readFileSync(join(dir, 'stamp.json'), 'utf8'));
      if (saved.stamp !== campusStamp(tier, root) || !Array.isArray(saved.files) || !saved.files.length) return true;
      return saved.files.some(({ name, bytes }) => !Number.isSafeInteger(bytes) || bytes < 0 || statSync(safeFile(dir, name)).size !== bytes);
    } catch { return true; }
  });
}

export function installTier(root, tier, temporary, files, stamp) {
  requireTier(tier);
  if (!Array.isArray(files) || !files.length) throw new Error('No saved files received');
  const names = new Set();
  for (const file of files) {
    const path = safeFile(temporary, file.name);
    if (names.has(file.name) || !Number.isSafeInteger(file.bytes) || file.bytes < 0 || statSync(path).size !== file.bytes) throw new Error(`Invalid saved file: ${file.name}`);
    names.add(file.name);
  }
  const received = readdirSync(temporary);
  if (received.length !== names.size || received.some((name) => !names.has(name))) throw new Error('Saved file list does not match received files');
  writeFileSync(join(temporary, 'stamp.json'), JSON.stringify({ stamp, files }, null, 2) + '\n');
  const destination = join(root, 'campus', tier);
  const backup = `${temporary}-previous`;
  const hadPrevious = existsSync(destination);
  if (hadPrevious) renameSync(destination, backup);
  try { renameSync(temporary, destination); } catch (error) {
    if (hadPrevious) renameSync(backup, destination);
    throw error;
  }
  if (hadPrevious) rmSync(backup, { recursive: true, force: true });
}

// Saves one tier. `before` runs in the finished page first, and `keep(name, body)` may
// take what it posts by returning true.
export async function saveTier(tier, { before = '', compareFrame = 0, keep = () => false } = {}) {
  const campus = join(ROOT, 'campus'), stamp = campusStamp(tier);
  mkdirSync(campus, { recursive: true });
  const temporary = mkdtempSync(join(campus, `.save-${tier}-`));
  try {
    const { files, notes } = await runPage({
      html: await buildPage({ save: true, compareFrame }),
      query: `save=1&q=${tier}&intro=0&look=day${before && '&capture=100000000'}`,
      script: `while (typeof window.__saveCampus !== 'function') await new Promise((r) => setTimeout(r, 100)); ${before} return JSON.parse(await window.__saveCampus());`,
      store: (name, body) => { if (!keep(name, body)) writeFileSync(safeFile(temporary, name), body, { flag: 'wx' }); },
    });
    if (campusStamp(tier) !== stamp) throw new Error('Source changed during save; retry');
    installTier(ROOT, tier, temporary, files, stamp);
    console.log([`Saved ${tier}: ${files.length} files`, ...notes].join('\n  '));
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
}

async function main() {
  const args = process.argv.slice(2);
  const check = args.includes('--check');
  const tiers = args.filter((arg) => arg !== '--check');
  const selected = tiers.length ? tiers : TIERS;
  for (const tier of selected) requireTier(tier);
  if (check) {
    const stale = staleTiers(selected);
    if (stale.length) throw new Error(`Missing or stale saved campus files: ${stale.join(', ')}`);
    console.log(`Saved campus files are current: ${selected.join(', ')}`);
  } else for (const tier of selected) await saveTier(tier);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => { console.error(error.message); process.exitCode = 1; });
}
