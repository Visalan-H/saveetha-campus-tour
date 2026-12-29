import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { buildPage } from './page.mjs';
import { runPage } from './run-page.mjs';
import { staleTiers } from './save-campus.mjs';

// Adds the lists of what shows from each patch of walking ground to a saved campus.
// Needs a real graphics chip. Software drawing takes about two hundred times as long.
const AREAS = { entrance: [280, -270, 360, -190] };

const [tier = 'mid', area = 'entrance'] = process.argv.slice(2), dir = join('campus', tier);
if (staleTiers([tier]).length) throw new Error(`Missing or stale saved campus: ${tier}`);
let bytes;
const notes = await runPage({
  html: await buildPage({ save: true }),
  query: `q=${tier}&intro=0&look=day&mode=walk&focus=block&hide=0&capture=100000000`,
  store: (name, body) => { if (name === 'seen') bytes = body; },
  script: `while (document.body.dataset.sharp !== '1') {
      if (document.body.dataset.whole !== '1' && !window.__makeSeen && performance.now() > 300000) throw Error('The saved campus did not open');
      await new Promise((r) => setTimeout(r, 100));
    }
    const { bytes, notes } = await window.__makeSeen(${JSON.stringify(AREAS[area])});
    await fetch('/save/seen', { method: 'POST', body: bytes });
    return notes;`,
});
const packed = gzipSync(bytes, { level: 9 }), list = join(dir, 'stamp.json'), saved = JSON.parse(readFileSync(list, 'utf8'));
writeFileSync(join(dir, 'walk.seen'), packed);
saved.files = [...saved.files.filter((f) => f.name !== 'walk.seen'), { name: 'walk.seen', bytes: packed.length }];
writeFileSync(list, JSON.stringify(saved, null, 2) + '\n');
console.log([`Saved what shows for ${tier}, ${(packed.length / 1e6).toFixed(3)} MB`, ...notes].join('\n  '));
