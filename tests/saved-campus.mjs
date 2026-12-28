import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { buildPage } from '../tools/page.mjs';
import { runPage } from '../tools/run-page.mjs';
import { saveTier, staleTiers } from '../tools/save-campus.mjs';

// Saves the campus, opens it and compares the picture with the one of the page that
// saved it. `--every` goes on to the other views, which each build a campus of their own.
const VIEWS = { opening: 'look=day', night: 'look=night', walk: 'look=day&mode=walk', gate: 'look=day&focus=ring' };
const OUT = 'tests/out/saved', LIMIT = 6;
const args = process.argv.slice(2), every = args.includes('--every');
const prepare = args.includes('--prepare'), compare = args.includes('--compare');
if (prepare && compare) throw new Error('Choose either --prepare or --compare');
const named = args.filter((arg) => !['--every', '--prepare', '--compare'].includes(arg));
const tiers = named.length ? named : ['high'];
// Four opening frames and five more with all areas present.
const compareFrame = 9;
const html = prepare ? null : await buildPage({ compareFrame });
mkdirSync(OUT, { recursive: true });

const script = (saved) => `
  const wait = (ready) => new Promise((done, fail) => {
    const late = performance.now() + 480000, t = setInterval(() => {
      const over = performance.now() > late;
      if (!over && !window.__campus?.errors.length && !ready()) return;
      clearInterval(t);
      if (over) fail(Error('Stuck at ' + JSON.stringify({ ...document.body.dataset, frames: window.__campus?.frames, seconds: Math.round(performance.now() / 1000) })));
      else done();
    }, 50);
  });
  await wait(() => document.body.dataset.ready === '1');
  const first = performance.now();
  await wait(() => ${saved ? "document.body.dataset.sharp === '1'" : 'window.__campus.photos'});
  const whole = performance.now();
  await wait(() => window.__campus.frames === ${compareFrame});
  const picture = await new Promise((done) => document.getElementById('scene').toBlob(done));
  await fetch('/save/picture', { method: 'POST', body: picture });
  const { colliders, calls, triangles } = window.__campus;
  return { first, whole, colliders, calls, triangles };`;

let failed = false;
for (const tier of tiers) for (const [name, query] of Object.entries(VIEWS).slice(0, every ? undefined : 1)) {
  const pictures = [], results = [];
  const baseline = `${OUT}/${tier}-opening.json`;
  for (const saved of [false, true]) {
    let png;
    const path = `${OUT}/${tier}-${name}-${saved ? 'saved' : 'built'}.png`;
    // Reuse the original reference frame and counters across the upload step.
    if (name === 'opening' && !saved && compare) {
      if (staleTiers([tier]).length) throw new Error('Missing or stale saved campus: ' + tier);
      png = readFileSync(path);
      results.push(JSON.parse(readFileSync(baseline, 'utf8')));
    } else if (name === 'opening' && !saved) await saveTier(tier, {
      compareFrame,
      before: `await fetch('/save/result', { method: 'POST', body: JSON.stringify(await (async () => { ${script(false)} })()) });`,
      keep: (file, body) => {
        if (file === 'picture') png = body;
        else if (file === 'result') results.push(JSON.parse(body));
        else return false;
        return true;
      },
    });
    else results.push(await runPage({ html, query: `q=${tier}&intro=0&capture=100000000&${query}${saved ? '' : '&saved=0'}`, script: script(saved), store: (_, body) => { png = body; } }).catch((error) => { throw new Error(`${tier} ${name}, ${saved ? 'saved' : 'built'}: ${error.message}`); }));
    if (!compare || name !== 'opening' || saved) writeFileSync(path, png);
    if (prepare) {
      writeFileSync(baseline, JSON.stringify(results[0]));
      break;
    }
    pictures.push(await sharp(png).removeAlpha().raw().toBuffer());
  }
  if (prepare) break;
  const [a, b] = pictures;
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]);
  const off = a.length === b.length ? sum / a.length : Infinity, seconds = results.map(({ first, whole }) => `${(first / 1000).toFixed(1)} s, whole ${(whole / 1000).toFixed(1)} s`);
  const ok = off < LIMIT && results[0].colliders === results[1].colliders && results[0].calls === results[1].calls;
  failed ||= !ok;
  console.log(`${ok ? 'ok' : 'NOT OK'} ${tier} ${name}: difference ${off.toFixed(2)} of 255; built ${seconds[0]}; saved ${seconds[1]}; colliders ${results.map((r) => r.colliders).join(' and ')}; draws ${results.map((r) => r.calls).join(' and ')}; triangles ${results.map((r) => r.triangles).join(' and ')}`);
}
if (failed) process.exitCode = 1;
