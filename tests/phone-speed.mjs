// A one-off test of what slows a real phone. It never goes to main.
// The served page is the released one with PROBE put in front of its scripts.
import { DEVICES, checkExpiry, checkPlan } from './browserstack.mjs';

// Three.js reports each scene and renderer to this object when it exists.
export const PROBE = `<script>
window.__probe = { scenes: [] };
window.__THREE_DEVTOOLS__ = { dispatchEvent({ detail }) { if (detail.isScene) __probe.scenes.push(detail); else if (detail.isWebGLRenderer) __probe.renderer = detail; } };
(() => {
  const p = window.__probe, hidden = new Set();
  const kind = (o) => {
    if (!o.isMesh) return null;
    if (o.name === 'coach' || o.name === 'two-wheelers' || (o.isInstancedMesh && o.geometry.attributes.finish)) return 'vehicles';
    if (o.isInstancedMesh && o.instanceColor && !o.name) return 'plants';
    return 'rest';
  };
  // The tour also makes small scenes for its effects. The campus is the fullest one.
  p.campus = () => p.scenes.reduce((a, b) => (b.children.length > a.children.length ? b : a));
  const show = () => { for (const o of hidden) o.layers.set(0); hidden.clear(); };
  // Hidden kinds move to an unused layer, so the shadow map and the lists of copies stay as they are.
  const hide = (kinds) => p.campus().traverse((o) => { if (o.layers.mask === 1 && kinds.includes(kind(o))) { o.layers.set(9); hidden.add(o); } });
  p.census = () => {
    const out = {};
    p.campus().traverse((o) => { const k = o.visible && kind(o); if (!k) return; const e = out[k] ??= [0, 0]; e[0]++; e[1] += (o.geometry.index?.count ?? o.geometry.attributes.position?.count ?? 0) / 3 * (o.isInstancedMesh ? o.count : 1); });
    return out;
  };
  const setups = {
    normal: () => {}, 'quarter pixels': () => p.ratio(p.full / 2), 'tiny picture': () => p.ratio(0.1),
    'no vehicles': () => hide(['vehicles']), 'no plants': () => hide(['plants']), 'no vehicles or plants': () => hide(['vehicles', 'plants']),
    'nothing drawn': () => hide(['vehicles', 'plants', 'rest']),
    'shadows every frame': () => { p.shadows = true; },
  };
  p.names = Object.keys(setups);
  p.lock = () => {
    const r = p.renderer, set = r.setPixelRatio.bind(r), draw = r.render.bind(r);
    p.full = Math.min(devicePixelRatio, 1.25);
    p.ratio = (v) => set(v);
    r.setPixelRatio = () => {};
    // Drawing time as the page sees it, without waiting for the graphics chip.
    r.render = (...a) => { if (p.shadows) r.shadowMap.needsUpdate = true; const t = performance.now(); draw(...a); p.cpu += performance.now() - t; };
    p.cpu = 0; p.ratio(p.full);
  };
  p.run = (name, ms) => {
    p.done = null; p.shadows = false; show(); p.ratio(p.full); setups[name]();
    const start = performance.now(); let from = 0, last = 0, seen = 0, gaps = [];
    const tick = (now) => {
      const drawn = __campus.frames;
      if (now - start > 1500 && drawn !== seen) { if (last) gaps.push(now - last); else { from = now; p.cpu = 0; } last = now; }
      seen = drawn;
      if (now - start < 1500 + ms) return requestAnimationFrame(tick);
      gaps.sort((a, b) => a - b);
      const n = gaps.length, at = (q) => Math.round(gaps[Math.min(n - 1, Math.floor(n * q))] * 10) / 10;
      p.done = { name, fps: Math.round(n * 10000 / (last - from)) / 10, middle: at(0.5), slow: at(0.95), cpu: Math.round(p.cpu / n * 10) / 10, calls: __campus.calls, tris: __campus.triangles };
    };
    requestAnimationFrame(tick);
  };
})();
</script>`;

const PLACES = {
  'walk, facing the college': 'mode=walk&focus=block',
  'walk, facing the parking': 'mode=walk&focus=block&at=333,-221.4,323,1.65,-221.4',
};
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function measure(request, { name, browserName, tiers, ...device }, { wait = pause, log = console.log, env = process.env } = {}) {
  const { sessionId } = await request('POST', '/session', { capabilities: { alwaysMatch: { browserName, 'bstack:options': {
    ...device, local: true, localIdentifier: env.TUNNEL_ID, idleTimeout: 90,
    projectName: 'Saveetha Campus Tour', buildName: env.GITHUB_SHA, sessionName: `Speed on ${name}`, video: false, debug: false,
  } } } });
  if (!sessionId) throw new Error('BrowserStack returned no session ID.');
  const path = '/session/' + encodeURIComponent(sessionId), run = (script, ...args) => request('POST', path + '/execute/sync', { script, args });
  const until = async (script, seconds) => {
    for (const end = Date.now() + seconds * 1000; Date.now() < end; await wait(1000)) { const value = await run(script); if (value) return value; }
    throw new Error('Timed out: ' + script.slice(0, 80));
  };
  try {
    for (const [place, query] of Object.entries(PLACES)) {
      await request('POST', path + '/url', { url: `http://bs-local.com:8000/?intro=0&q=mid&${query}` });
      await until("const c = window.__campus; if (c?.errors[0]) throw new Error(c.errors[0]); return c?.ready && (document.body.dataset.sharp === '1' || (document.querySelector('script[src^=surface-photos]') && c.photos));", 150);
      log(`${name}, ${place}: ${JSON.stringify(await run("__probe.lock(); return { saved: document.body.dataset.sharp === '1', size: [__probe.renderer.domElement.width, __probe.renderer.domElement.height], screen: devicePixelRatio, mode: __campus.mode, kinds: __probe.census() };"))}`);
      // The first setup runs again at the end, to show whether the phone slowed down from heat.
      for (const setup of [...await run('return __probe.names;'), 'normal']) {
        await run('__probe.run(arguments[0], 5000);', setup);
        await wait(6000);
        log(`  ${JSON.stringify(await until('return __probe.done;', 40))}`);
      }
    }
  } finally {
    await request('DELETE', path);
  }
}

if (import.meta.main) {
  const { api } = await import('./browserstack.mjs');
  if (process.argv.includes('--page')) { process.stdout.write((await import('node:fs')).readFileSync('index.html', 'utf8').replace('<head>', () => '<head>' + PROBE)); process.exit(0); }
  const { env } = process;
  checkExpiry(env.BROWSERSTACK_STUDENT_UNTIL);
  checkPlan(await api('https://api.browserstack.com/automate/plan.json', 'GET'));
  let failed = false;
  for (const name of ['Moto G71 5G', 'Galaxy S23']) {
    try {
      await measure(async (method, path, body) => (await api('https://hub-cloud.browserstack.com/wd/hub' + path, method, body, path === '/session' ? 300_000 : 75_000))?.value, DEVICES.find((d) => d.name === name));
    } catch (error) { failed = true; console.error(`${name} stopped: ${error.message}`); }
  }
  if (failed) process.exit(1);
}
