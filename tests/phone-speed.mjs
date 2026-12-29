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
    for (const [o, mask] of gone.splice(0)) o.layers.mask = mask;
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
  const gone = [];
  const away = (o) => { gone.push([o, o.layers.mask]); o.layers.set(9); };
  // Draws every solid object in a colour of its own and reads back which ones reach the screen.
  // Glass, water, sky and moving bodies hide nothing here and always stay.
  p.see = (nearby = true) => {
    show();
    const r = p.renderer, scene = p.campus(), solid = [], other = [];
    let Target;
    scene.traverseVisible((o) => {
      if (o.isLight && o.shadow?.map) Target ??= o.shadow.map.constructor;
      if (!(o.isMesh || o.isPoints || o.isLine || o.isSprite) || !o.layers.test(p.eye.layers)) return;
      const list = [].concat(o.material);
      (o.isMesh && !o.isSkinnedMesh && !o.isBatchedMesh && list.every((m) => !m.transparent && m.depthWrite && m.depthTest && m.colorWrite && !m.isShaderMaterial && !(m.transmission > 0)) ? solid : other).push(o);
    });
    if (!Target) throw Error('No shadow map to copy the picture target from');
    const put = (text, from, to) => { if (!text.includes(from)) throw Error('Shader has no ' + from); return text.replace(from, () => to); };
    const tag = (m, first) => {
      const c = m.clone();
      c.onBeforeCompile = (s, x) => {
        m.onBeforeCompile(s, x);
        s.uniforms.firstId = { value: first };
        s.vertexShader = 'flat out highp int seenId;\n' + put(s.vertexShader, 'void main() {', 'void main() {\n#ifdef USE_INSTANCING\nseenId = gl_InstanceID;\n#else\nseenId = 0;\n#endif\n');
        const end = s.fragmentShader.lastIndexOf('}');
        s.fragmentShader = 'flat in highp int seenId;\nuniform highp int firstId;\n' + s.fragmentShader.slice(0, end) + 'highp int idHere = firstId + seenId;\ngl_FragColor = vec4(float(idHere & 255), float((idHere >> 8) & 255), float((idHere >> 16) & 255), 255.) / 255.;\n}';
      };
      c.customProgramCacheKey = () => m.customProgramCacheKey() + 'seen';
      c.alphaToCoverage = false;
      return c;
    };
    let next = 1;
    const ids = [], materials = solid.map((o) => o.material), masks = other.map((o) => o.layers.mask);
    for (const o of solid) {
      ids.push(next);
      o.material = Array.isArray(o.material) ? o.material.map((m) => tag(m, next)) : tag(o.material, next);
      next += o.isInstancedMesh ? Math.max(1, o.count) : 1;
    }
    for (const o of other) o.layers.set(9);
    const back = scene.background, stale = r.shadowMap.needsUpdate, auto = r.shadowMap.autoUpdate, before = r.getRenderTarget(), clear = r.getClearColor(scene.fog.color.clone()), alpha = r.getClearAlpha();
    const w = 1400, h = 1400, target = new Target(w, h), pixels = new Uint8Array(w * h * 4);
    scene.background = null; r.shadowMap.needsUpdate = false; r.shadowMap.autoUpdate = false;
    // A shader the phone refuses is named in the results, and its objects count as seen.
    const refused = new Map();
    r.debug.onShaderError = (gl, program, vs, fs) => {
      const log = [gl.getProgramInfoLog(program), gl.getShaderInfoLog(vs), gl.getShaderInfoLog(fs)].map((t) => (t || '').trim()).join(' | ');
      const line = +/ERROR: \d+:(\d+)/.exec(log)?.[1], bad = gl.getShaderParameter(vs, gl.COMPILE_STATUS) ? fs : vs;
      refused.set(program, log.slice(0, 300) + (line ? ' >> ' + gl.getShaderSource(bad).split(String.fromCharCode(10)).slice(line - 2, line + 1).join(' ') : ''));
    };
    r.setClearColor(0, 0); r.setRenderTarget(target);
    // The exact view first, then every direction from nine points up to 4 m around it.
    const seen = new Uint8Array(next), around = new Uint8Array(next);
    const look = (camera, into) => {
      r.clear(); r.render(scene, camera); r.readRenderTargetPixels(target, 0, 0, w, h, pixels);
      for (let i = 0; i < pixels.length; i += 4) if (pixels[i + 3]) into[pixels[i] | pixels[i + 1] << 8 | pixels[i + 2] << 16] = 1;
    };
    const clock = [performance.now()];
    look(p.eye, seen); clock.push(performance.now());
    const probe = p.eye.clone(), base = p.eye.getWorldPosition(p.eye.position.clone());
    probe.fov = 90; probe.aspect = 1; probe.updateProjectionMatrix();
    if (nearby) for (const [x, z] of [[0, 0], [4, 0], [-4, 0], [0, 4], [0, -4], [2.8, 2.8], [2.8, -2.8], [-2.8, 2.8], [-2.8, -2.8]]) for (let turn = 0; turn < 6; turn++) {
      probe.position.set(base.x + x, base.y, base.z + z);
      probe.rotation.set(turn < 4 ? 0 : turn === 4 ? Math.PI / 2 : -Math.PI / 2, turn < 4 ? turn * Math.PI / 2 : 0, 0, 'YXZ');
      probe.updateMatrixWorld(true);
      look(probe, around); clock.push(performance.now());
    }
    p.took = clock.slice(1).map((t, i) => Math.round(t - clock[i]));
    r.debug.onShaderError = null;
    const failed = solid.map((o) => [].concat(o.material).some((m) => refused.has(r.properties.get(m).currentProgram?.program)));
    r.setRenderTarget(before); r.setClearColor(clear, alpha);
    scene.background = back; r.shadowMap.needsUpdate = stale; r.shadowMap.autoUpdate = auto;
    solid.forEach((o, i) => { [].concat(o.material).forEach((m) => m.dispose()); o.material = materials[i]; });
    other.forEach((o, i) => { o.layers.mask = masks[i]; });
    target.dispose();
    const lists = (marks) => solid.map((o, i) => [o, Array.from({ length: o.isInstancedMesh ? o.count : 1 }, (_, n) => n).filter((n) => failed[i] || marks[ids[i] + n])]);
    p.shown = lists(seen); p.near = lists(seen.map((v, i) => v | around[i]));
    p.seen = { objects: solid.length, left: p.shown.filter(([, l]) => l.length).length, copies: next - 1, copiesLeft: p.shown.reduce((n, [, l]) => n + l.length, 0), nearObjects: p.near.filter(([, l]) => l.length).length, nearCopies: p.near.reduce((n, [, l]) => n + l.length, 0), always: other.length, refused: [...new Set(refused.values())], unsure: solid.flatMap((o, i) => failed[i] ? [o.name + ':' + [].concat(o.material)[0].type + ':' + [].concat(o.material)[0].name] : []).slice(0, 20) };
  };
  const onlySeen = (shown = p.shown) => {
    for (const [o, list] of shown) {
      if (!list.length) { away(o); continue; }
      // Bodies with paint of their own for each copy stay whole.
      if (!o.isInstancedMesh || list.length === o.count || Object.values(o.geometry.attributes).some((t) => t.isInstancedBufferAttribute)) continue;
      const at = o.instanceMatrix.array, tone = o.instanceColor?.array;
      arrays.set(o, [at.slice(), tone?.slice(), o.count]);
      list.forEach((i, n) => { at.copyWithin(n * 16, i * 16, i * 16 + 16); tone?.copyWithin(n * 3, i * 3, i * 3 + 3); });
      o.count = list.length; o.instanceMatrix.needsUpdate = true; if (tone) o.instanceColor.needsUpdate = true;
    }
  };
  const setups = {
    normal: () => {},
    'only what shows': () => onlySeen(),
    'only what shows, lean leaves': () => { onlySeen(); swap(leaner({ half: true })); },
    'what shows from anywhere within 4 m': () => onlySeen(p.near),
    'what shows from anywhere within 4 m, lean leaves': () => { onlySeen(p.near); swap(leaner({ half: true })); },
    'only what shows, quarter pixels': () => { onlySeen(); p.ratio(p.full / 2); },
    'no leaves': () => each((k) => k === 'leaves', away),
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

export async function measure(request, { name, browserName, tiers, ...device }, { places = PLACES, wait = pause, log = console.log, env = process.env } = {}) {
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
    for (const [place, query] of Object.entries(places)) {
      await request('POST', path + '/url', { url: `http://bs-local.com:8000/?intro=0&q=mid&${query}` });
      await until("const c = window.__campus; if (c?.errors[0]) throw new Error(c.errors[0]); return c?.ready && (document.body.dataset.sharp === '1' || (document.querySelector('script[src^=surface-photos]') && c.photos));", 150);
      log(`${name}, ${place}: ${JSON.stringify(await run("__probe.lock(); return { saved: document.body.dataset.sharp === '1', size: [__probe.renderer.domElement.width, __probe.renderer.domElement.height], screen: devicePixelRatio, mode: __campus.mode, kinds: __probe.census() };"))}`);
      await until('return !!__probe.eye;', 30);
      await run('setTimeout(() => { try { __probe.see(); } catch (e) { __probe.seen = String(e.stack || e); } }, 50);');
      await wait(20000);
      log(`  seen ${JSON.stringify(await until('return __probe.seen;', 120))}`);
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
        __probe.see(false);
        const names = __probe.names.filter((n) => !/quarter|no leaves|within/.test(n));
        for (const [i, name] of [...names, 'normal'].entries()) await fetch('/save/' + i, { method: 'POST', body: await __probe.picture(name) });
        return { names, seen: __probe.seen };` });
      console.log(view, JSON.stringify(info.seen));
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

// How long a build machine needs for one look.
async function bakeTime() {
  const { readFileSync } = await import('node:fs');
  const { runPage } = await import('../tools/run-page.mjs');
  const started = Date.now();
  const info = await runPage({ html: readFileSync('index.html', 'utf8').replace('<head>', () => '<head>' + PROBE), query: 'intro=0&q=mid&capture=100000&' + Object.values(PLACES)[0], store: () => {}, script: `
    const wait = async (ready) => { while (!ready()) await new Promise((r) => setTimeout(r, 200)); };
    await wait(() => document.querySelector('script[src^=surface-photos]') && __campus.photos && __probe.campus());
    __probe.lock(); await wait(() => __probe.eye); __probe.renderer.setAnimationLoop(null);
    const ready = Math.round(performance.now() / 1000), gl = __probe.renderer.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info');
    __probe.see(); const first = __probe.took; __probe.see();
    return { gpu: gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER), ready, seen: __probe.seen, first, second: __probe.took };` });
  console.log(JSON.stringify(info), Math.round((Date.now() - started) / 1000) + ' s in all');
}

if (import.meta.main) {
  if (process.argv.includes('--bake-time')) { await bakeTime(); process.exit(0); }
  if (process.argv.includes('--pictures')) { await pictures(); process.exit(0); }
  const { api } = await import('./browserstack.mjs');
  if (process.argv.includes('--page')) { process.stdout.write((await import('node:fs')).readFileSync('index.html', 'utf8').replace('<head>', () => '<head>' + PROBE)); process.exit(0); }
  const { env } = process;
  checkExpiry(env.BROWSERSTACK_STUDENT_UNTIL);
  checkPlan(await api('https://api.browserstack.com/automate/plan.json', 'GET'));
  let failed = false;
  // The phone's page crashes on a second visit, so each place gets a fresh one.
  for (const place of Object.entries(PLACES)) {
    const name = 'Moto G71 5G';
    try {
      await measure(async (method, path, body) => (await api('https://hub-cloud.browserstack.com/wd/hub' + path, method, body, path === '/session' ? 300_000 : 75_000))?.value, DEVICES.find((d) => d.name === name), { places: Object.fromEntries([place]) });
    } catch (error) { failed = true; console.error(`${name} stopped: ${error.message}`); }
  }
  if (failed) process.exit(1);
}
