// A one-off test of what slows a real phone. It never goes to main.
// The served page is the released one with PROBE put in front of its scripts.
import { DEVICES, checkExpiry, checkPlan } from './browserstack.mjs';

// Three.js reports each scene and renderer to this object when it exists.
export const PROBE = `<script>
window.__probe = { scenes: [] };
window.__THREE_DEVTOOLS__ = { dispatchEvent({ detail }) { if (detail.isScene) __probe.scenes.push(detail); else if (detail.isWebGLRenderer) __probe.renderer = detail; } };
(() => {
  const p = window.__probe, hidden = new Set(), swapped = new Map(), arrays = new Map(), copies = new Map();
  const parts = new Map();
  const kind = (o) => {
    if (!o.isMesh) return null;
    if (parts.has(o)) return parts.get(o);
    const m = Array.isArray(o.material) ? o.material[0] : o.material, g = o.geometry, tris = (g.index?.count ?? g.attributes.position?.count ?? 0) / 3;
    let k = 'rest';
    if (o.name === 'coach' || o.name === 'two-wheelers' || (o.isInstancedMesh && g.attributes.finish)) k = 'vehicles';
    else if (o.name === 'lawn-blades') k = 'lawn';
    else if (o.isInstancedMesh && o.instanceColor && !o.name) k = m.alphaTest ? 'leaves' : m.side === 2 ? 'fronds' : tris > 3000 ? 'vehicles' : 'trunks';
    parts.set(o, k);
    return k;
  };
  // The tour also makes small scenes for its effects. The campus is the fullest one.
  const size = (s) => { let n = 0; s.traverse(() => n++); return n; };
  p.campus = () => (p.found ??= p.scenes.map((s) => [size(s), s]).sort((x, y) => y[0] - x[0])[0][1]);
  const each = (test, change) => p.campus().traverse((o) => { if (o.isMesh && test(kind(o), o)) change(o); });
  const hide = (kinds) => each((k, o) => kinds.includes(k) && o.layers.mask === 1, (o) => { o.layers.set(9); hidden.add(o); });
  const swap = (make) => each((k) => k === 'leaves', (o) => {
    if (!copies.has(o.material)) copies.set(o.material, make(o.material));
    swapped.set(o, o.material); o.material = copies.get(o.material);
  });
  // Rewrites the list of copies of every mesh of these kinds. "pick" gets [index, metres ahead, metres away, metres aside].
  const relist = (kinds, pick) => {
    const e = p.eye.matrixWorld.elements;
    each((k, o) => kinds.includes(k) && o.isInstancedMesh, (o) => {
      const at = o.instanceMatrix.array, tone = o.instanceColor?.array;
      if (!arrays.has(o)) arrays.set(o, [at.slice(), tone?.slice(), o.count]);
      const [from, paint, count] = arrays.get(o);
      const list = pick(Array.from({ length: count }, (_, i) => { const x = from[i * 16 + 12] - e[12], z = from[i * 16 + 14] - e[14], n = Math.hypot(e[8], e[10]); const ahead = -(x * e[8] + z * e[10]) / n; return [i, ahead, Math.hypot(x, z), Math.abs(x * e[10] - z * e[8]) / n]; }));
      list.forEach(([i], n) => { at.set(from.subarray(i * 16, i * 16 + 16), n * 16); if (tone) tone.set(paint.subarray(i * 3, i * 3 + 3), n * 3); });
      o.count = list.length; o.instanceMatrix.needsUpdate = true; if (tone) o.instanceColor.needsUpdate = true;
    });
  };
  const show = () => {
    for (const o of hidden) o.layers.set(0);
    for (const [o, m] of swapped) o.material = m;
    for (const [o, [at, tone, count]] of arrays) { o.instanceMatrix.array.set(at); o.instanceMatrix.needsUpdate = true; if (tone) { o.instanceColor.array.set(tone); o.instanceColor.needsUpdate = true; } o.count = count; }
    hidden.clear(); swapped.clear(); arrays.clear(); copies.clear(); p.receive?.forEach((o) => { o.receiveShadow = true; }); p.receive = [];
  };
  p.census = () => { const out = {}; each(() => true, (o) => { if (!o.visible) return; const e = out[kind(o)] ??= [0, 0]; e[0]++; e[1] += Math.round((o.geometry.index?.count ?? o.geometry.attributes.position?.count ?? 0) / 3 * (o.isInstancedMesh ? o.count : 1)); }); return out; };
  const flat = (m) => { let Basic; each(() => !Basic, (o) => { if (o.material.isMeshBasicMaterial) Basic = o.material.constructor; }); return new Basic({ map: m.map, alphaTest: m.alphaTest, side: m.side, vertexColors: m.vertexColors, alphaToCoverage: m.alphaToCoverage }); };
  const setups = {
    normal: () => {}, 'no leaves': () => hide(['leaves']), 'no fronds': () => hide(['fronds']), 'no trunks': () => hide(['trunks']), 'no lawn': () => hide(['lawn']), 'no vehicles': () => hide(['vehicles']),
    'no plants': () => hide(['leaves', 'fronds', 'trunks', 'lawn']), 'no buildings or ground': () => hide(['rest']),
    'leaves without light': () => swap(flat),
    'leaves with hard edges': () => swap((m) => { const c = m.clone(); c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; c.alphaToCoverage = false; return c; }),
    'leaves without shadows on them': () => { p.receive = []; each((k, o) => k === 'leaves' && o.receiveShadow, (o) => { o.receiveShadow = false; p.receive.push(o); }); },
    'nearest leaves first': () => relist(['leaves', 'fronds', 'trunks'], (list) => list.sort((x, y) => x[2] - y[2])),
    'only plants in the picture': () => relist(['leaves', 'fronds', 'trunks'], (list) => list.filter(([, ahead, , aside]) => ahead > -8 && aside < ahead * 1.35 + 12)),
    'no plants past 200 m': () => relist(['leaves', 'fronds', 'trunks'], (list) => list.filter((c) => c[2] < 200)),
    'quarter pixels': () => p.ratio(p.full / 2),
  };
  p.names = Object.keys(setups);
  p.lock = () => {
    const r = p.renderer, set = r.setPixelRatio.bind(r), draw = r.render.bind(r);
    p.full = Math.min(devicePixelRatio, 1.25);
    p.ratio = (v) => set(v);
    r.setPixelRatio = () => {};
    // Drawing time as the page sees it, without waiting for the graphics chip.
    r.render = (...a) => { if (a[0] === p.campus() && a[1].isPerspectiveCamera) p.eye = a[1]; const t = performance.now(); draw(...a); p.cpu += performance.now() - t; };
    p.cpu = 0; p.ratio(p.full);
  };
  p.run = (name, ms) => {
    p.done = null; show(); p.ratio(p.full); setups[name]();
    const start = performance.now(); let from = 0, last = 0, seen = 0, gaps = [];
    const tick = (now) => {
      const drawn = __campus.frames; if (__campus.errors[0]) { p.done = { name, error: __campus.errors[0].slice(0, 300) }; return; }
      if (now - start > 3500 && drawn !== seen) { if (last) gaps.push(now - last); else { from = now; p.cpu = 0; } last = now; }
      seen = drawn;
      if (now - start < 3500 + ms) return requestAnimationFrame(tick);
      gaps.sort((a, b) => a - b);
      const n = gaps.length, at = (q) => Math.round(gaps[Math.min(n - 1, Math.floor(n * q))] * 10) / 10;
      p.done = { name, fps: Math.round(n * 10000 / (last - from)) / 10, middle: at(0.5), slow: at(0.95), cpu: Math.round(p.cpu / n * 10) / 10, calls: __campus.calls, tris: __campus.triangles };
    };
    requestAnimationFrame(tick);
  };
})();
</script>`;

const PLACES = {
  'walk, facing the college': 'mode=walk&focus=block&at=333,-221.4,313,3,-226',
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
        await wait(8000);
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
  for (const name of ['Moto G71 5G']) {
    try {
      await measure(async (method, path, body) => (await api('https://hub-cloud.browserstack.com/wd/hub' + path, method, body, path === '/session' ? 300_000 : 75_000))?.value, DEVICES.find((d) => d.name === name));
    } catch (error) { failed = true; console.error(`${name} stopped: ${error.message}`); }
  }
  if (failed) process.exit(1);
}
