import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { liveFiles } from '../src/campus-open.js';
import { BASE, keepFiles, readStamps, waitForFiles } from '../tools/live-files.mjs';

const stamps = { low: 'a'.repeat(12), mid: 'b'.repeat(12), high: 'c'.repeat(12) };
const page = `x={low:"${stamps.low}",mid:"${stamps.mid}",high:"${stamps.high}"};`;
const parts = (url) => url.split('?')[0].slice(BASE.length + 1).split('/');
const stampReply = (url) => Response.json({ stamp: parts(url)[1] });

// Runs the wait on a pretend clock, so no test waits for real.
function run({ fetch, head = async () => 'mine', env = { VERCEL_ENV: 'production', VERCEL_GIT_COMMIT_SHA: 'mine' } }) {
  let time = 0, pauses = 0;
  const lines = [];
  const done = waitForFiles({ env, stamps, fetch, head, log: (line) => lines.push(line), now: () => time, sleep: async (ms) => { time += ms; pauses++; } });
  return { done, lines, pauses: () => pauses };
}

test('the tool looks where the tour looks', () => {
  assert.equal(liveFiles('low', 'one'), `${BASE}/low/one`);
});

test('only a production build waits', async () => {
  const wait = run({ env: {}, fetch: async () => assert.fail('asked for a file') });
  await wait.done;
  assert.deepEqual(wait.lines, []);
});

test('files that are already up let the release go at once', async () => {
  const wait = run({ fetch: async (url) => stampReply(url) });
  await wait.done;
  assert.equal(wait.pauses(), 0);
});

test('waits through misses and network errors', async () => {
  let asked = 0;
  const wait = run({ fetch: async (url) => {
    asked++;
    if (asked <= 3) return new Response(null, { status: 404 });
    if (asked <= 6) throw new Error('offline');
    return stampReply(url);
  }, head: async () => { throw new Error('no git'); } });
  await wait.done;
  assert.equal(wait.pauses(), 2);
  assert.equal(wait.lines.length, 2);
});

test('a wrong stamp does not count', async () => {
  const wait = run({ fetch: async (url) => parts(url)[0] === 'mid' ? Response.json({ stamp: 'old' }) : stampReply(url) });
  await assert.rejects(wait.done, /missing for: mid\. Rerun the Campus files workflow, then redeploy/);
  assert.equal(wait.pauses(), 35 * 4);
});

test('a newer main stops the build', async () => {
  const wait = run({ fetch: async () => new Response(null, { status: 404 }), head: async () => 'newer' });
  await assert.rejects(wait.done, /newer version/);
  assert.equal(wait.pauses(), 0);
});

test('reads the stamps out of the built page', () => {
  const found = readStamps(readFileSync(new URL('../index.html', import.meta.url), 'utf8'));
  assert.deepEqual(Object.keys(found), ['low', 'mid', 'high']);
});

// A pretend site: the live page and the saved files of each quality.
const site = (files) => async (url) => {
  if (!url.startsWith(BASE)) return new Response(page);
  const [tier, stamp, name] = parts(url);
  if (tier === 'mid') return new Response(null, { status: 404 });
  return name === 'stamp.json' ? Response.json({ stamp, files }) : new Response('abc');
};
const keep = async (dir, files) => {
  const lines = [];
  await keepFiles(dir, { fetch: site(files), log: (line) => lines.push(line) });
  return lines.filter((line) => line.startsWith('::warning'));
};
const temporary = () => mkdtempSync(join(tmpdir(), 'live-files-'));

test('keeps the live files and goes on past a missing quality', async () => {
  const dir = temporary();
  const warnings = await keep(dir, [{ name: 'near.shape', bytes: 3 }]);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /mid.*404/);
  for (const tier of ['low', 'high']) assert.deepEqual(readdirSync(join(dir, 'campus', tier, stamps[tier])).sort(), ['near.shape', 'stamp.json']);
  assert.ok(!existsSync(join(dir, 'campus', 'mid')));
});

test('leaves a folder that is already there', async () => {
  const dir = temporary();
  const folder = join(dir, 'campus', 'low', stamps.low);
  mkdirSync(folder, { recursive: true });
  await keep(dir, [{ name: 'near.shape', bytes: 3 }]);
  assert.deepEqual(readdirSync(folder), []);
});

test('writes nothing for a bad name or a wrong size', async () => {
  for (const file of [{ name: '../out', bytes: 3 }, { name: 'stamp.json', bytes: 3 }, { name: 'near.shape', bytes: 4 }]) {
    const dir = temporary();
    assert.equal((await keep(dir, [file])).length, 3);
    assert.ok(!existsSync(join(dir, 'campus')));
  }
});

test('an unreachable live page only warns', async () => {
  const lines = [];
  await keepFiles(temporary(), { fetch: async () => { throw new Error('offline'); }, log: (line) => lines.push(line) });
  assert.match(lines[0], /^::warning::.*offline/);
});
