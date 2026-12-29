// A one-off phone test of drawing only what shows. It never goes to main.
import { DEVICES, api, checkExpiry, checkPlan } from './browserstack.mjs';

const { env } = process, wait = (ms) => new Promise((r) => setTimeout(r, ms));
const START = 'intro=0&q=mid&mode=walk&focus=block&at=333,-221.4,323,1.65,-221.4';
const MEASURE = `window.__speed = null; const [walk, ms] = arguments, key = (type) => document.getElementById('scene').dispatchEvent(new KeyboardEvent(type, { code: 'KeyW', bubbles: true }));
  if (walk) key('keydown');
  const from = [...__campus.position], start = performance.now(), gaps = []; let seen = __campus.frames, last = 0, calls = 0, tris = 0, path = 0, spot = from;
  const tick = (now) => {
    const { frames, position } = __campus;
    if (frames !== seen) { if (last) { gaps.push(now - last); calls += __campus.calls; tris += __campus.triangles; } last = now; seen = frames; path += Math.hypot(position[0] - spot[0], position[1] - spot[1]); spot = position; }
    if (now - start < ms) return requestAnimationFrame(tick);
    if (walk) key('keyup');
    const n = gaps.length, total = gaps.reduce((a, b) => a + b, 0); gaps.sort((a, b) => a - b);
    window.__speed = { fps: +(n * 1000 / total).toFixed(1), middle: Math.round(gaps[n >> 1]), slow: Math.round(gaps[Math.floor(n * .95)]), worst: Math.round(gaps[n - 1]), calls: Math.round(calls / n), tris: Math.round(tris / n), metres: +path.toFixed(1), from, to: spot, errors: __campus.errors };
  };
  requestAnimationFrame(tick);`;

checkExpiry(env.BROWSERSTACK_STUDENT_UNTIL);
checkPlan(await api('https://api.browserstack.com/automate/plan.json', 'GET'));
const { browserName, tiers, name, ...device } = DEVICES.find((d) => d.name === 'Moto G71 5G');
let failed = false;
for (const hide of [0, 1]) {
  const call = async (method, path, body) => (await api('https://hub-cloud.browserstack.com/wd/hub' + path, method, body, path === '/session' ? 300_000 : 75_000))?.value;
  const { sessionId } = await call('POST', '/session', { capabilities: { alwaysMatch: { browserName, 'bstack:options': { ...device, local: true, localIdentifier: env.TUNNEL_ID, idleTimeout: 90, projectName: 'Saveetha Campus Tour', buildName: env.GITHUB_SHA, sessionName: `Walk, hide ${hide}`, video: true, debug: false } } } });
  const path = '/session/' + encodeURIComponent(sessionId), run = (script, ...args) => call('POST', path + '/execute/sync', { script, args });
  const until = async (script, seconds) => { for (const end = Date.now() + seconds * 1000; Date.now() < end; await wait(1000)) { const v = await run(script); if (v) return v; } throw new Error('Timed out: ' + script + JSON.stringify(await run('return [document.body.dataset, __campus.errors];'))); };
  try {
    await call('POST', path + '/url', { url: `http://bs-local.com:8000/?${START}&hide=${hide}` });
    await until("return document.body.dataset.sharp === '1';", 200);
    console.log(`${name}, ${hide ? 'only what shows' : 'everything'}: lists ${await run('return document.body.dataset.sight;')}`);
    await wait(4000);
    for (const [walk, ms] of [[false, 8000], [true, 12000], [false, 6000]]) {
      await run(MEASURE, walk, ms);
      await wait(ms);
      console.log(`  ${walk ? 'walking' : 'standing'} ${JSON.stringify(await until('return window.__speed;', 30))}`);
    }
  } catch (error) { failed = true; console.error(`stopped: ${error.message}`); } finally { await call('DELETE', path); }
}
if (failed) process.exit(1);
