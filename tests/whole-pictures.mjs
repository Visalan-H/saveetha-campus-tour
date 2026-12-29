// Matched pictures with and without the hidden things. It never goes to main.
import { mkdirSync, writeFileSync } from 'node:fs';
import { buildPage } from '../tools/page.mjs';
import { runPage } from '../tools/run-page.mjs';

const SPOTS = { entrance: '333,-221.4,323,1.65,-221.4', buses: '400,-222,450,1.5,-195', cars: '540,-215,580,1,-175', court: '45,50,20,1.6,20', middle: '200,-20,150,2,-60', road: '-120,-285,-60,2,-285' };
const html = await buildPage();
mkdirSync('tests/out/walk', { recursive: true });
const all = [['entrance', SPOTS.entrance, 'day'], ['entrance-rain', SPOTS.entrance, 'rain'], ['buses-rain', SPOTS.buses, 'rain'], ['court-rain', SPOTS.court, 'rain'], ['road', SPOTS.road, 'day']];
for (const [name, at, look] of all) for (const hide of [0, 1]) {
  let body;
  const info = await runPage({ html, query: `intro=0&q=mid&mode=walk&focus=block&at=${at}&hide=${hide}&look=${look}&capture=100000`, store: (_, b) => { body = b; }, script: `
    while (document.body.dataset.sharp !== '1') await new Promise((r) => setTimeout(r, 100));
    await new Promise((r) => setTimeout(r, 4000));
    const from = __campus.frames; while (__campus.frames < from + 6) await new Promise((r) => setTimeout(r, 50));
    const picture = await new Promise((done) => document.getElementById('scene').toBlob(done));
    await fetch('/save/picture', { method: 'POST', body: picture });
    return { sight: document.body.dataset.sight, calls: __campus.calls, triangles: __campus.triangles };` });
  writeFileSync(`tests/out/walk/${name}-${hide}.png`, body);
  console.log(name, hide ? 'only what shows' : 'everything', JSON.stringify(info));
}
