import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { campusStamp, safeFile, staleTiers, installTier } from '../tools/save-campus.mjs';

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'campus-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'src'));
  mkdirSync(join(root, 'campus'));
  writeFileSync(join(root, 'src', 'a.js'), 'one\ntwo\n');
  writeFileSync(join(root, 'surface-photos.js'), 'full');
  writeFileSync(join(root, 'surface-photos-lite.js'), 'lite');
  writeFileSync(join(root, 'package-lock.json'), JSON.stringify({ packages: { 'node_modules/three': { version: '1.0.0' } } }));
  return root;
}

test('stamp is stable, normalizes line endings, and tracks source and tier pack', (t) => {
  const root = fixture(t);
  const initial = campusStamp('low', root);
  assert.match(initial, /^[a-f0-9]{12}$/);
  assert.equal(campusStamp('low', root), initial);
  writeFileSync(join(root, 'src', 'a.js'), 'one\r\ntwo\r\n');
  assert.equal(campusStamp('low', root), initial);
  writeFileSync(join(root, 'src', 'a.js'), 'changed');
  assert.notEqual(campusStamp('low', root), initial);
  const full = campusStamp('high', root);
  writeFileSync(join(root, 'surface-photos.js'), 'updated');
  assert.notEqual(campusStamp('high', root), full);
});

test('rejects unsafe names and paths', (t) => {
  const root = fixture(t);
  for (const name of ['../escape', '..', '.', '/tmp/file', 'x\\y', 'A.bin', 'stamp.json', '']) assert.throws(() => safeFile(root, name));
  assert.equal(safeFile(root, 'model-1.bin'), join(root, 'model-1.bin'));
});

test('detects missing, stale and damaged files', (t) => {
  const root = fixture(t);
  assert.deepEqual(staleTiers(['low'], root), ['low']);
  const temp = join(root, 'campus', 'pending');
  mkdirSync(temp);
  writeFileSync(join(temp, 'part.bin'), 'abc');
  installTier(root, 'low', temp, [{ name: 'part.bin', bytes: 3 }], campusStamp('low', root));
  assert.deepEqual(staleTiers(['low'], root), []);
  writeFileSync(join(root, 'campus', 'low', 'part.bin'), 'x');
  assert.deepEqual(staleTiers(['low'], root), ['low']);
  writeFileSync(join(root, 'campus', 'low', 'part.bin'), 'abc');
  writeFileSync(join(root, 'src', 'a.js'), 'changed');
  assert.deepEqual(staleTiers(['low'], root), ['low']);
});

test('keeps the previous tier when incoming files fail validation', (t) => {
  const root = fixture(t);
  const destination = join(root, 'campus', 'low');
  mkdirSync(destination);
  writeFileSync(join(destination, 'old.bin'), 'old');
  const temp = join(root, 'campus', 'pending');
  mkdirSync(temp);
  writeFileSync(join(temp, 'new.bin'), 'new');
  assert.throws(() => installTier(root, 'low', temp, [{ name: 'new.bin', bytes: 4 }], 'stamp'));
  assert.equal(readFileSync(join(destination, 'old.bin'), 'utf8'), 'old');
  installTier(root, 'low', temp, [{ name: 'new.bin', bytes: 3 }], 'stamp');
  assert.equal(readFileSync(join(destination, 'new.bin'), 'utf8'), 'new');
});

test('Campus checks upload the phone preview before the full comparison', () => {
  const workflow = readFileSync(new URL('../.github/workflows/campus.yml', import.meta.url), 'utf8');
  const prepare = workflow.indexOf(' --prepare');
  const preview = workflow.indexOf('name: saved-campus-');
  const compare = workflow.indexOf(' --compare');
  assert.ok(prepare >= 0 && prepare < preview && preview < compare);
  assert.match(workflow.slice(preview, compare), /campus\//);
  assert.match(workflow.slice(compare), /workflow_dispatch.*--every/);
});
