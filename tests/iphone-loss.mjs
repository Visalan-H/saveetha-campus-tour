// A one-off look at iPhones that lose their graphics memory. It never goes to main.
import { DEVICES, api, checkExpiry, checkPlan } from './browserstack.mjs';

const { env } = process, wait = (ms) => new Promise((r) => setTimeout(r, ms));
const STATE = `const c = window.__campus || {}, b = document.body.dataset;
  return { at: Math.round(performance.now()), ready: !!c.ready, whole: b.whole, sharp: b.sharp, frames: c.frames, calls: c.calls, triangles: c.triangles, own: !!document.querySelector('script[src^=surface-photos]'), lost: window.__lost, errors: (c.errors || []).map((e) => e.slice(0, 160)) };`;
const LOSE = `const gl = document.getElementById('scene').getContext('webgl2'), x = gl.getExtension('WEBGL_lose_context'); if (!x) return false; x.loseContext(); setTimeout(() => x.restoreContext(), 1500); return true;`;

checkExpiry(env.BROWSERSTACK_STUDENT_UNTIL);
checkPlan(await api('https://api.browserstack.com/automate/plan.json', 'GET'));
let failed = false;
for (const [phone, side] of [['iPhone 13', 'main'], ['iPhone 13', 'fix'], ['iPhone 13', 'main'], ['iPhone 13', 'fix'], ['iPhone 13', 'fix'], ['iPhone 15', 'main'], ['iPhone 15', 'fix']]) {
  const { browserName, tiers, name, watch, ...device } = DEVICES.find((d) => d.name === phone);
  const call = async (method, path, body) => (await api('https://hub-cloud.browserstack.com/wd/hub' + path, method, body, path === '/session' ? 300_000 : 75_000))?.value;
  let path;
  try {
    const { sessionId } = await call('POST', '/session', { capabilities: { alwaysMatch: { browserName, 'bstack:options': { ...device, local: true, localIdentifier: env.TUNNEL_ID, idleTimeout: 90, projectName: 'Saveetha Campus Tour', buildName: env.GITHUB_SHA, sessionName: `Graphics loss, ${side}`, video: false, debug: false } } } });
    path = '/session/' + encodeURIComponent(sessionId);
    const run = (script) => call('POST', path + '/execute/sync', { script, args: [] });
    const settle = async () => { let s; for (const end = Date.now() + 90_000; Date.now() < end; await wait(2000)) { s = await run(STATE); if (s?.sharp === '1' || s?.errors.length) break; } return s; };
    await call('POST', path + '/url', { url: `http://bs-local.com:8000/${side}/?intro=0&focus=block&q=low` });
    const loaded = await settle();
    await wait(5000);
    console.log(`${phone} ${side} load ${JSON.stringify(loaded)}\n  5 s later ${JSON.stringify(await run(STATE))}`);
    if (!loaded?.errors.length) {
      const forced = await run(LOSE);
      await wait(8000);
      console.log(`${phone} ${side} forced loss ${forced} ${JSON.stringify(await run(STATE))}`);
    }
  } catch (error) { failed = true; console.error(`${phone} ${side} stopped: ${error.message}`); } finally { if (path) await call('DELETE', path).catch(() => {}); }
}
if (failed) process.exit(1);
