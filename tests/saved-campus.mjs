import { mkdirSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { buildPage } from '../tools/page.mjs';
import { runPage } from '../tools/run-page.mjs';
import { saveTier } from '../tools/save-campus.mjs';

// Saves the campus, opens it and compares the picture with the one of the page that
// saved it. `--every` goes on to the other views, which each build a campus of their own.
const VIEWS = { opening: 'look=day', night: 'look=night', walk: 'look=day&mode=walk', gate: 'look=day&focus=ring' };
const OUT = 'tests/out/saved', LIMIT = 6;
const every = process.argv.includes('--every'), named = process.argv.slice(2).filter((arg) => arg !== '--every');
const tiers = named.length ? named : ['high'];
const html = await buildPage();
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
  const whole = performance.now(), { frames } = window.__campus;
  await wait(() => window.__campus.frames > frames + 4);
  const picture = await new Promise((done) => document.getElementById('scene').toBlob(done));
  await fetch('/save/picture', { method: 'POST', body: picture });
  const { colliders, calls, triangles } = window.__campus;
  return { first, whole, colliders, calls, triangles };`;

// Keep all later downloads pending so a finished campus cannot hide a blocked first step.
async function checkFirstStep(tier) {
  const result = await runPage({
    html: html.replace('<head>', `<head><script>
      const media = window.matchMedia.bind(window);
      window.matchMedia = (query) => query === '(pointer: coarse)' ? { matches: true } : media(query);
      const get = window.fetch;
      window.fetch = (url, options) => {
        if (!String(url).includes('/area')) return get(url, options);
        window.waitingForArea = true;
        return new Promise(() => {});
      };
    </script>`),
    query: `q=${tier}&intro=0&look=day`,
    size: '390,844',
    script: `
      const frame = () => new Promise(requestAnimationFrame);
      const deadline = performance.now() + 180000;
      while (!window.__campus?.ready && !window.__campus?.errors.length) {
        if (performance.now() > deadline) throw Error('Opening view did not load');
        await frame();
      }
      const tour = window.__campus;
      if (!window.waitingForArea) throw Error('Expected a saved campus with areas pending');
      document.getElementById('drop-walker').click();
      if (tour.mode !== 'walk') throw Error('Walk did not start immediately');
      for (let i = 0; i < 3 && !tour.position; i++) await frame();
      if (!tour.position) throw Error('No walking frame after entry');
      const [x, z] = tour.position, canvas = document.getElementById('scene');
      const touch = (type, clientY) => canvas.dispatchEvent(new TouchEvent(type, {
        cancelable: true, changedTouches: [new Touch({ identifier: 1, target: canvas, clientX: 60, clientY })],
      }));
      touch('touchstart', 500);
      touch('touchmove', 440);
      for (let i = 0; i < 12; i++) {
        await frame();
        if (Math.hypot(tour.position[0] - x, tour.position[1] - z) > .1) return tour.position;
      }
      throw Error('Touch did not move the walker before the rest arrived');`,
  });
  console.log(`ok ${tier} first touch moved the walker to ${result}`);
}

let failed = false;
for (const tier of tiers) for (const [name, query] of Object.entries(VIEWS).slice(0, every ? undefined : 1)) {
  const pictures = [], results = [];
  for (const saved of [false, true]) {
    let png;
    if (name === 'opening' && !saved) await saveTier(tier, {
      before: `await fetch('/save/result', { method: 'POST', body: JSON.stringify(await (async () => { ${script(false)} })()) });`,
      keep: (file, body) => {
        if (file === 'picture') png = body;
        else if (file === 'result') results.push(JSON.parse(body));
        else return false;
        return true;
      },
    });
    else results.push(await runPage({ html, query: `q=${tier}&intro=0&capture=100000000&${query}${saved ? '' : '&saved=0'}`, script: script(saved), store: (_, body) => { png = body; } }).catch((error) => { throw new Error(`${tier} ${name}, ${saved ? 'saved' : 'built'}: ${error.message}`); }));
    writeFileSync(`${OUT}/${tier}-${name}-${saved ? 'saved' : 'built'}.png`, png);
    pictures.push(await sharp(png).removeAlpha().raw().toBuffer());
  }
  const [a, b] = pictures;
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]);
  const off = a.length === b.length ? sum / a.length : Infinity, seconds = results.map(({ first, whole }) => `${(first / 1000).toFixed(1)} s, whole ${(whole / 1000).toFixed(1)} s`);
  const ok = off < LIMIT && results[0].colliders === results[1].colliders && results[0].calls === results[1].calls;
  failed ||= !ok;
  console.log(`${ok ? 'ok' : 'NOT OK'} ${tier} ${name}: difference ${off.toFixed(2)} of 255; built ${seconds[0]}; saved ${seconds[1]}; colliders ${results.map((r) => r.colliders).join(' and ')}; draws ${results.map((r) => r.calls).join(' and ')}; triangles ${results.map((r) => r.triangles).join(' and ')}`);
  if (name === 'opening' && tier !== 'high') await checkFirstStep(tier);
}
if (failed) process.exitCode = 1;
