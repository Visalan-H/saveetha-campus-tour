import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { buildPage } from './page.mjs';
import { runPage } from './run-page.mjs';
import { safeFile, staleTiers } from './save-campus.mjs';

// Makes one machine's share of the lists of what shows from each patch of walking ground.
// Needs a saved campus and a real graphics chip. Software drawing takes about two hundred
// times as long. join-seen.mjs then puts the shares together.
const [tier = 'mid', n = '1', of = '1', more = '{}'] = process.argv.slice(2), dir = join('campus', tier);
// More than this share of the test pixels gone would be seen.
const LIMIT = 1e-4;
if (staleTiers([tier]).length) throw new Error(`Missing or stale saved campus: ${tier}`);
const tiles = {};
let bytes = 0;
// The browser or the graphics card sometimes stops during so much work. The next try waits
// for the card to recover and goes on from the tiles that are done.
const TRIES = 5, QUIET = 240000, REST = 60000;
async function make(left = TRIES) {
  try {
    return await runPage({
      html: await buildPage({ save: true }),
      query: `q=${tier}&intro=0&look=day&mode=walk&focus=block&hide=0&capture=100000000`,
      quiet: QUIET,
      store: (name, body) => {
        const packed = gzipSync(body, { level: 9 });
        writeFileSync(safeFile(dir, `${name}.seen`), packed);
        tiles[name] = [packed.length, createHash('sha256').update(packed).digest('hex').slice(0, 16)];
        bytes += packed.length;
      },
      script: `while (document.body.dataset.sharp !== '1') {
          if (document.body.dataset.whole !== '1' && !window.__makeSeen && performance.now() > 200000) throw Error('The saved campus did not open');
          await new Promise((r) => setTimeout(r, 100));
        }
        const dropped = new Promise((_, fail) => document.getElementById('scene').addEventListener('webglcontextlost', () => fail(Error('The graphics card dropped out'))));
        return Promise.race([dropped, window.__makeSeen({ part: [${n} - 1, ${of}], skip: ${JSON.stringify(Object.keys(tiles))}, ...${more}, save: (name, body) => fetch('/save/' + name, { method: 'POST', body }) })]);`,
    });
  } catch (error) {
    if (left <= 1) throw error;
    console.log(`Trying again with ${Object.keys(tiles).length} tiles done: ${error.message}`);
    await new Promise((done) => setTimeout(done, REST));
    return make(left - 1);
  }
}
const { head, lost, notes } = await make();
console.log([`Made part ${n} of ${of} for ${tier}, ${(bytes / 1e6).toFixed(3)} MB`, ...notes].join('\n  '));
if (lost > LIMIT) throw new Error('Too much would go missing from the picture');
writeFileSync(join(dir, `part${n}.json`), JSON.stringify({ ...head, tiles }));
