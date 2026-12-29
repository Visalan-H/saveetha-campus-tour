// Matched pictures with and without the hidden things. It never goes to main.
import { mkdirSync, writeFileSync } from 'node:fs';
import { buildPage } from '../tools/page.mjs';
import { runPage } from '../tools/run-page.mjs';

const SPOTS = { parking: '333,-221.4,323,1.65,-221.4', college: '333,-221.4,313,3,-226', left: '300,-240,320,2,-250', far: '345,-205,320,3,-235' };
const html = await buildPage();
mkdirSync('tests/out/walk', { recursive: true });
for (const [name, at] of Object.entries(SPOTS)) for (const hide of [0, 1]) {
  let body;
  const info = await runPage({ html, query: `intro=0&q=mid&mode=walk&focus=block&at=${at}&hide=${hide}&capture=100000`, store: (_, b) => { body = b; }, script: `
    while (document.body.dataset.sharp !== '1') await new Promise((r) => setTimeout(r, 100));
    const from = __campus.frames; while (__campus.frames < from + 6) await new Promise((r) => setTimeout(r, 50));
    const picture = await new Promise((done) => document.getElementById('scene').toBlob(done));
    await fetch('/save/picture', { method: 'POST', body: picture });
    return { sight: document.body.dataset.sight, calls: __campus.calls, triangles: __campus.triangles };` });
  writeFileSync(`tests/out/walk/${name}-${hide}.png`, body);
  console.log(name, hide ? 'only what shows' : 'everything', JSON.stringify(info));
}
