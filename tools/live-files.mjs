import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { campusStamp, TIERS } from './campus-stamp.mjs';

// Looks after the ready-made campus files on the project's GitHub page. Uses only Node,
// so it runs without installed packages.
export const BASE = 'https://visalan-h.github.io/saveetha-campus-tour/campus';
const PAGE = 'https://campus.visalan.me/';
const REPO = 'https://github.com/Visalan-H/saveetha-campus-tour.git';
const PAUSE = 15_000;
// Vercel stops a build at 45 minutes.
const LIMIT = 35 * 60_000;

// A changing query gets past a cached "not found".
async function download(fetch, url) {
  const response = await fetch(`${url}?t=${Date.now()}`, { signal: AbortSignal.timeout(60_000) });
  if (!response.ok) throw new Error(`${response.status} for ${url}`);
  return response;
}

// Holds a production release until the files for this source are up.
export async function waitForFiles({ env, stamps, fetch, sleep, now, head, log = console.log }) {
  if (env.VERCEL_ENV !== 'production') return;
  const commit = env.VERCEL_GIT_COMMIT_SHA, start = now();
  let waiting = false;
  for (;;) {
    const ready = await Promise.all(TIERS.map(async (tier) => {
      try {
        const response = await download(fetch, `${BASE}/${tier}/${stamps[tier]}/stamp.json`);
        return (await response.json()).stamp === stamps[tier];
      } catch { return false; }
    }));
    const missing = TIERS.filter((tier, i) => !ready[i]);
    if (!missing.length) break;
    if (!waiting) log(`Waiting for the campus files: ${missing.join(', ')}`);
    waiting = true;
    let latest;
    try { latest = await head(); } catch { /* The time limit still applies. */ }
    if (commit && latest && latest !== commit) throw new Error('A newer version is on its way, so this build stops here.');
    if (now() - start >= LIMIT) {
      throw new Error(`The campus files are still missing for: ${missing.join(', ')}. Rerun the Campus files workflow, then redeploy.`);
    }
    await sleep(PAUSE);
  }
  log('The campus files are up.');
}

export function readStamps(page) {
  const found = page.match(/\{low:"([0-9a-f]{12})",mid:"([0-9a-f]{12})",high:"([0-9a-f]{12})"\}/);
  if (!found) throw new Error('No campus stamps in the page');
  return { low: found[1], mid: found[2], high: found[3] };
}

async function keepTier(dir, tier, stamp, fetch) {
  const folder = join(dir, 'campus', tier, stamp);
  if (existsSync(folder)) return;
  const url = `${BASE}/${tier}/${stamp}`;
  const saved = await (await download(fetch, `${url}/stamp.json`)).json();
  if (saved.stamp !== stamp || !Array.isArray(saved.files) || !saved.files.length) throw new Error('Wrong stamp.json');
  const files = [];
  for (const { name, bytes } of saved.files) {
    // The same rule as safeFile in save-campus.mjs, which needs installed packages.
    if (!/^[a-z0-9.-]+$/.test(name) || name === '.' || name === '..' || name === 'stamp.json') throw new Error(`Invalid file name: ${name}`);
    const body = Buffer.from(await (await download(fetch, `${url}/${name}`)).arrayBuffer());
    if (body.length !== bytes) throw new Error(`Wrong size: ${name}`);
    files.push([name, body]);
  }
  // Nothing is written until every file has arrived whole.
  mkdirSync(folder, { recursive: true });
  for (const [name, body] of files) writeFileSync(join(folder, name), body);
  writeFileSync(join(folder, 'stamp.json'), JSON.stringify(saved, null, 2) + '\n');
}

// Publishing replaces the whole GitHub page, so this copies the files of the live page
// into the new one. A failure only warns, because it must never stop a release.
export async function keepFiles(dir, { fetch, log = console.log }) {
  let stamps;
  try {
    stamps = readStamps(await (await download(fetch, PAGE)).text());
  } catch (error) {
    log(`::warning::Could not keep the live campus files: ${error.message}`);
    return;
  }
  for (const tier of TIERS) {
    try {
      await keepTier(dir, tier, stamps[tier], fetch);
      log(`The live ${tier} files are kept.`);
    } catch (error) {
      log(`::warning::Could not keep the live ${tier} files: ${error.message}`);
    }
  }
}

async function main() {
  const [command, dir] = process.argv.slice(2);
  if (command === 'keep' && dir) return keepFiles(dir, { fetch });
  if (command !== 'wait') throw new Error('Use: live-files.mjs wait, or live-files.mjs keep <dir>');
  await waitForFiles({
    env: process.env,
    stamps: Object.fromEntries(TIERS.map((tier) => [tier, campusStamp(tier)])),
    fetch,
    sleep: (ms) => new Promise((done) => setTimeout(done, ms)),
    now: Date.now,
    head: () => execFileSync('git', ['ls-remote', REPO, 'refs/heads/main'], { encoding: 'utf8', timeout: 30_000 }).split('\t')[0],
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => { console.error(error.message); process.exitCode = 1; });
}
