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
// The browser or the graphics card sometimes stops during so much work. The next try waits
// for the card to recover and goes on from the tiles that are done. A tile that stops two
// tries gets no lists, so everything is drawn there.
const TRIES = 6, QUIET = 240000, REST = 60000;
if (staleTiers([tier]).length) throw new Error(`Missing or stale saved campus: ${tier}`);
const tiles = {}, tests = [], stopped = [], left = [], html = await buildPage({ save: true }), began = Date.now();
let now = null;

const work = () => runPage({
  html,
  query: `q=${tier}&intro=0&look=day&mode=walk&focus=block&hide=0&capture=100000000`,
  quiet: QUIET,
  store: (name, body) => {
    if (name === 'now') now = JSON.parse(body);
    else if (name === 'tests') tests.push(...JSON.parse(body));
    else {
      const packed = gzipSync(body, { level: 9 });
      writeFileSync(safeFile(dir, `${name}.seen`), packed);
      tiles[name] = [packed.length, createHash('sha256').update(packed).digest('hex').slice(0, 16)];
    }
  },
  script: `while (document.body.dataset.sharp !== '1') {
      if (document.body.dataset.whole !== '1' && !window.__makeSeen && performance.now() > 200000) throw Error('The saved campus did not open');
      await new Promise((r) => setTimeout(r, 100));
    }
    const post = (name, body) => fetch('/save/' + name, { method: 'POST', body });
    const dropped = new Promise((_, fail) => document.getElementById('scene').addEventListener('webglcontextlost', () => fail(Error('The graphics card dropped out'))));
    return Promise.race([dropped, window.__makeSeen({
      part: [${n} - 1, ${of}], skip: ${JSON.stringify([...Object.keys(tiles), ...left])}, ...${more},
      tell: (...where) => { post('now', JSON.stringify(where)); },
      save: async (name, body, tests) => { await post('tests', JSON.stringify(tests)); await post(name, body); },
    })]);`,
});

let head;
for (let turn = 1; !head; turn++) {
  try {
    head = await work();
  } catch (error) {
    if (turn === TRIES || !now) throw error;
    console.log(`Stopped in ${now.join(' at ')} with ${Object.keys(tiles).length} tiles done: ${error.message.split('\n')[0]}`);
    if (stopped.includes(now[0])) left.push(now[0]);
    stopped.push(now[0]);
    await new Promise((done) => setTimeout(done, REST));
  }
}
const sum = (key) => tests.reduce((all, test) => all + test[key], 0), bytes = Object.values(tiles).reduce((all, [size]) => all + size, 0);
console.log(`Made part ${n} of ${of} for ${tier}: ${Object.keys(tiles).length} tiles, ${(bytes / 1e6).toFixed(3)} MB in ${Math.round((Date.now() - began) / 1000)} s${left.length ? `, without ${left.join(', ')}` : ''}`);
console.log(`  ${tests.length} test spots show ${(100 * sum('shown') / tests.length).toFixed(1)}% of all things and miss ${sum('lost')} of ${sum('pixels')} pixels`);
for (const { at, lost, gone } of tests.filter((test) => test.lost).sort((a, b) => b.lost - a.lost).slice(0, 5)) console.log(`  ${at} misses ${lost}: ${gone.join(', ')}`);
if (!tests.length || sum('lost') > LIMIT * sum('pixels')) throw new Error('Too much would go missing from the picture');
writeFileSync(join(dir, `part${n}.json`), JSON.stringify({ ...head, tiles }));
