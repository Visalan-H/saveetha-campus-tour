// A one-off test of what slows a real phone. It never goes to main.
// The served page is the released one with PROBE put in front of its scripts.
import { DEVICES, checkExpiry, checkPlan } from './browserstack.mjs';

// Three.js reports each scene and renderer to this object when it exists.
export const PROBE = String.raw`<script>
window.__probe = { scenes: [] };
window.__THREE_DEVTOOLS__ = { dispatchEvent({ detail }) { if (detail.isScene) __probe.scenes.push(detail); else if (detail.isWebGLRenderer) __probe.renderer = detail; } };
(() => {
  const p = window.__probe, swapped = new Map(), arrays = new Map(), copies = new Map(), added = [];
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
    for (const [o, m] of swapped) o.material = m;
    for (const [o, [at, tone, count]] of arrays) { o.instanceMatrix.array.set(at); o.instanceMatrix.needsUpdate = true; if (tone) { o.instanceColor.array.set(tone); o.instanceColor.needsUpdate = true; } o.count = count; }
    for (const o of added.splice(0)) { o.parent.remove(o); o.dispose(); }
    swapped.clear(); arrays.clear(); copies.clear();
  };
  p.census = () => { const out = {}; each(() => true, (o) => { if (!o.visible) return; const e = out[kind(o)] ??= [0, 0]; e[0]++; e[1] += Math.round((o.geometry.index?.count ?? o.geometry.attributes.position?.count ?? 0) / 3 * (o.isInstancedMesh ? o.count : 1)); }); return out; };
  const flat = (m) => { let Basic; each(() => !Basic, (o) => { if (o.material.isMeshBasicMaterial) Basic = o.material.constructor; }); return new Basic({ map: m.map, alphaTest: m.alphaTest, side: m.side, vertexColors: m.vertexColors, alphaToCoverage: m.alphaToCoverage }); };
  // The same leaf light with the costly parts taken out. Shine is a fitted average (.0044)
  // and one smooth sky reading serves both the soft light and the reflection.
  const LEAN = [
    '#undef RE_Direct', '#undef RE_IndirectDiffuse', '#undef RE_IndirectSpecular',
    '#define RE_Direct(l, a, n, b, c, m, r) r.directDiffuse += saturate(dot(n, l.direction)) * l.color * (m.diffuseContribution * .2986 + .0044)',
    '#define RE_IndirectDiffuse(e, a, n, b, c, m, r) r.indirectDiffuse += e * m.diffuseContribution * .3024',
    '#define RE_IndirectSpecular(d, e, f, a, n, b, c, m, r) r.indirectDiffuse += e * m.diffuseContribution * .3024; r.indirectSpecular += e * .0159', '',
  ].join('\n');
  const leaner = ({ sky = true, half = false, still = false } = {}) => (m) => {
    const c = m.clone();
    c.onBeforeCompile = (s, r) => {
      const plain = s.vertexShader;
      m.onBeforeCompile(s, r);
      if (still) s.vertexShader = plain;
      const put = (from, to) => { if (!s.fragmentShader.includes(from)) throw Error('Leaf shader has no ' + from); s.fragmentShader = s.fragmentShader.replace(from, () => to); };
      put('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + LEAN);
      put('#include <lights_physical_fragment>', 'PhysicalMaterial material;\nmaterial.diffuseContribution = diffuseColor.rgb;');
      put('#include <lights_fragment_begin>', '#undef STANDARD\n#include <lights_fragment_begin>\n#define STANDARD');
      put('#include <lights_fragment_maps>', sky ? '#ifdef USE_ENVMAP\niblIrradiance += getIBLIrradiance(geometryNormal);\n#endif' : '');
      if (half) { put('vec2 sprayTexel', 'highp vec2 sprayTexel'); put('void main() {', 'precision mediump float;\nvoid main() {'); }
    };
    c.customProgramCacheKey = () => m.customProgramCacheKey() + 'lean' + sky + half + still;
    return c;
  };
  // Trees past 200 m take the shape that the skyline trees already have.
  const triangles = (o) => (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3;
  const simpler = () => {
    let plain;
    each((k, o) => k === 'leaves' && !o.castShadow && !o.receiveShadow, (o) => { if (!plain || triangles(o) < triangles(plain)) plain = o; });
    const eye = p.eye.matrixWorld.elements, todo = [];
    each((k, o) => k === 'leaves' && o.visible && o.castShadow && o.layers.mask === 1 && triangles(o) >= 500 && triangles(o) <= 1000, (o) => {
      o.geometry.computeBoundingSphere();
      if (o.geometry.boundingSphere.radius > 2.5) todo.push(o);
    });
    p.simpler = [todo.length, 0, triangles(plain)];
    for (const o of todo) {
      const at = o.instanceMatrix.array, far = [], near = [];
      for (let i = 0; i < o.count; i++) (Math.hypot(at[i * 16 + 12] - eye[12], at[i * 16 + 14] - eye[14]) > 200 ? far : near).push(i);
      if (!far.length) continue;
      p.simpler[1] += far.length;
      const extra = new o.constructor(plain.geometry, o.material, far.length);
      extra.instanceColor = new o.instanceColor.constructor(new Float32Array(far.length * 3), 3);
      far.forEach((i, n) => { extra.instanceMatrix.array.set(at.subarray(i * 16, i * 16 + 16), n * 16); extra.instanceColor.array.set(o.instanceColor.array.subarray(i * 3, i * 3 + 3), n * 3); });
      extra.matrixAutoUpdate = false; extra.matrix.copy(o.matrix); extra.matrixWorld.copy(o.matrixWorld);
      o.parent.add(extra); added.push(extra);
      if (!arrays.has(o)) arrays.set(o, [at.slice(), o.instanceColor.array.slice(), o.count]);
      const [from, paint] = arrays.get(o);
      near.forEach((i, n) => { at.set(from.subarray(i * 16, i * 16 + 16), n * 16); o.instanceColor.array.set(paint.subarray(i * 3, i * 3 + 3), n * 3); });
      o.count = near.length; o.instanceMatrix.needsUpdate = true; o.instanceColor.needsUpdate = true;
    }
  };
  const setups = {
    normal: () => {},
    'leaves without light': () => swap(flat),
    'lean leaves': () => swap(leaner()),
    'lean leaves, no sky reading': () => swap(leaner({ sky: false })),
    'lean leaves, half precision': () => swap(leaner({ half: true })),
    'lean leaves, half precision, no wind': () => swap(leaner({ half: true, still: true })),
    'simpler far trees': () => simpler(),
    'lean leaves, half precision, simpler far trees': () => { simpler(); swap(leaner({ half: true })); },
    'no plants past 200 m': () => relist(['leaves', 'fronds', 'trunks'], (list) => list.filter((c) => c[2] < 200)),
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
  // Draws one still moment again with another setup, so nothing else differs between two pictures.
  p.picture = async (name) => {
    show(); setups[name]();
    p.renderer.render(p.campus(), p.eye);
    const canvas = p.renderer.domElement, blob = new Promise((done) => canvas.toBlob(done));
    return blob;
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
      p.done = { name, fps: Math.round(n * 10000 / (last - from)) / 10, middle: at(0.5), slow: at(0.95), cpu: Math.round(p.cpu / n * 10) / 10, simpler: name.includes('simpler') ? p.simpler : undefined, calls: __campus.calls, tris: __campus.triangles };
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

// Matched pictures from a build machine, which draws in software.
async function pictures() {
  const { mkdirSync, readFileSync, writeFileSync } = await import('node:fs');
  const { runPage } = await import('../tools/run-page.mjs');
  const { default: sharp } = await import('sharp');
  const html = readFileSync('index.html', 'utf8').replace('<head>', () => '<head>' + PROBE), out = 'tests/out/leaves', failed = [];
  mkdirSync(out, { recursive: true });
  const views = { college: Object.values(PLACES)[0], parking: Object.values(PLACES)[1], night: Object.values(PLACES)[0] + '&look=night' };
  for (const [view, query] of Object.entries(views)) {
    const files = {};
    try {
      const info = await runPage({ html, query: 'intro=0&q=mid&capture=100000&' + query, store: (name, body) => { files[name] = body; }, script: `
        const late = performance.now() + 900000, wait = async (ready) => { while (!ready()) { if (performance.now() > late) throw Error('Stuck at ' + JSON.stringify({ ...document.body.dataset, frames: window.__campus?.frames })); await new Promise((r) => setTimeout(r, 200)); } };
        await wait(() => (document.body.dataset.sharp === '1' || (document.querySelector('script[src^=surface-photos]') && __campus.photos)) && __probe.campus());
        __probe.lock();
        await wait(() => __probe.eye);
        const from = __campus.frames; await wait(() => __campus.frames > from + 2);
        __probe.renderer.setAnimationLoop(null);
        const names = __probe.names.filter((n) => !/without light|no sky|no wind|no plants/.test(n));
        for (const [i, name] of [...names, 'normal'].entries()) await fetch('/save/' + i, { method: 'POST', body: await __probe.picture(name) });
        return { names, simpler: __probe.simpler };` });
      console.log(view, JSON.stringify(info.simpler));
      const raw = async (b) => sharp(b).removeAlpha().raw().toBuffer(), base = await raw(files[0]);
      for (const [i, name] of [...info.names, 'normal again'].entries()) {
        const now = await raw(files[i]); let sum = 0, big = 0, lean = 0;
        for (let j = 0; j < base.length; j++) { const d = now[j] - base[j]; sum += Math.abs(d); lean += d; if (Math.abs(d) > 24) big++; }
        console.log(`  ${name}: mean ${(sum / base.length).toFixed(2)}, shift ${(lean / base.length).toFixed(2)}, over 24 levels ${(100 * big / base.length).toFixed(2)}%`);
        writeFileSync(`${out}/${view}-${name.replace(/[^a-z0-9]+/g, '-')}.png`, files[i]);
      }
    } catch (error) { failed.push(view); console.error(view, error.message); }
  }
  if (failed.length) process.exit(1);
}

if (import.meta.main) {
  if (process.argv.includes('--pictures')) { await pictures(); process.exit(0); }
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
