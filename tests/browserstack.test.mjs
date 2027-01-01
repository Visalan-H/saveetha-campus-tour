import test from 'node:test';
import { runInNewContext } from 'node:vm';
import assert from 'node:assert/strict';
import { DEVICES, checkExpiry, checkPlan, compareMirrors, testTour } from './browserstack.mjs';

test('require a valid student end date within one year and time to finish', () => {
  const now = Date.parse('2026-01-01T23:59:00Z');
  checkExpiry('2026-12-31', now);
  for (const end of [undefined, '', '2026-01-01', '2026-01-02', '2026-02-30', '2028-01-01']) {
    assert.throws(() => checkExpiry(end, now));
  }
});

const plan = {
  automate_plan: 'Automate Mobile',
  parallel_sessions_max_allowed: 1,
  parallel_sessions_running: 0,
  queued_sessions: 0,
};

test('only an idle single-session mobile plan qualifies', () => {
  checkPlan(plan);
  for (const change of [
    { automate_plan: 'Free Trial' }, { parallel_sessions_max_allowed: 2 },
    { parallel_sessions_running: 1 }, { queued_sessions: 1 }, { queued_sessions: undefined },
  ]) assert.throws(() => checkPlan({ ...plan, ...change }));
});

// Answers like a browser that draws 30 frames each second. Stuck qualities never finish loading.
function fakeBrowser(error, stuck = []) {
  const calls = [], opened = [];
  let tier, at = 0;
  return {
    calls, opened,
    request: async (method, path, body) => {
      calls.push([method, path]);
      if (path === '/session') return { sessionId: 'one', asked: opened.push(body.capabilities.alwaysMatch) };
      if (path.endsWith('/url')) tier = new URL(body.url).searchParams.get('q');
      if (!body?.script?.includes('__campus')) return true;
      at += 1000;
      return { pageError: error, ready: !stuck.includes(tier), drawn: true, quality: tier, frames: at * 0.03, at };
    },
  };
}
const noWait = async () => {};

test('load each graphics setting, then the checklist, in one session', async () => {
  const { calls, request } = fakeBrowser();
  assert.deepEqual(await testTour(request, DEVICES.at(-1), noWait), ['low 30 fps', 'mid 30 fps', 'high 30 fps']);
  assert.equal(calls.filter(([, path]) => path === '/session').length, 1);
  assert.equal(calls.filter(([, path]) => path.endsWith('/url')).length, 4);
  assert.deepEqual(calls.at(-1), ['DELETE', '/session/one']);
});

test('report a page error and still end the session', async () => {
  const { calls, request } = fakeBrowser('shader failed');
  await assert.rejects(testTour(request, DEVICES[0], noWait), /^Error: low, .*render: shader failed/);
  assert.equal(calls.filter(([, path]) => path.endsWith('/url')).length, 1);
  assert.deepEqual(calls.at(-1), ['DELETE', '/session/one']);
});

test('fail when the campus draws but never finishes loading', async (t) => {
  t.mock.timers.enable({ apis: ['Date'] });
  const { calls, request } = fakeBrowser(undefined, ['low']);
  const wait = async (ms) => t.mock.timers.tick(ms);
  await assert.rejects(testTour(request, DEVICES[0], wait), /^Error: low, .*render: not ready in 90 seconds/);
  assert.deepEqual(calls.at(-1), ['DELETE', '/session/one']);
});

test('only warn when the Windows computer runs out of time on high', async (t) => {
  t.mock.timers.enable({ apis: ['Date'] });
  const warn = t.mock.method(console, 'warn', () => {});
  const wait = async (ms) => t.mock.timers.tick(ms);
  const [mac, windows] = DEVICES.slice(-2);
  const { calls, request } = fakeBrowser(undefined, ['high']);
  assert.deepEqual(await testTour(request, windows, wait), ['low 30 fps', 'mid 30 fps', 'high not ready in 90 seconds']);
  assert.equal(calls.filter(([, path]) => path.endsWith('/url')).length, 4, 'the checklist still loads');
  assert.match(warn.mock.calls[0].arguments[0], /^::warning::Windows Chrome: high not ready/);

  await assert.rejects(testTour(fakeBrowser(undefined, ['mid']).request, windows, wait), /mid, .*not ready in 90 seconds/);
  await assert.rejects(testTour(fakeBrowser(undefined, ['high']).request, mac, wait), /high, .*not ready in 90 seconds/);
  await assert.rejects(testTour(fakeBrowser('shader failed').request, { ...windows, tiers: ['high'] }, wait), /high, .*shader failed/);
});

test('devices load only the qualities the tour picks for them', async () => {
  for (const device of DEVICES) {
    const { opened, request } = fakeBrowser();
    const speeds = await testTour(request, device, noWait);
    assert.equal(speeds.length, !device.realMobile ? 3 : device.browserName === 'safari' ? 1 : 2, device.name);
    assert.ok(!('tiers' in opened[0]['bstack:options']) && !('watch' in opened[0]['bstack:options']) && !('slow' in opened[0]['bstack:options']));
  }
  assert.deepEqual(DEVICES.filter((d) => !d.realMobile).map((d) => d.name), ['Mac Safari', 'Windows Chrome']);
});

test('phone benchmarks repeat both routes at each quality and keep the aerial result', async () => {
  const browser = fakeBrowser();
  const routes = [];
  const request = async (method, path, body) => {
    if (!path.endsWith('/execute/async')) return browser.request(method, path, body);
    if (body.script.includes('compareMirrors')) return { live: 15, frozen: 22, calls: 80, minRatio: 0.7, maxRatio: 0.7 };
    routes.push(body.args[0]);
    return { fps: 20, p95: 80, calls: 210, triangles: 350000 };
  };
  const results = await testTour(request, DEVICES[1], noWait, true);
  assert.deepEqual(routes, ['walk', 'drive', 'walk', 'drive', 'walk', 'drive', 'walk', 'drive']);
  assert.match(results[0], /^low 30 fps/);
  assert.match(results[0], /parked 1: live 15 fps, frozen 22 fps/);
  assert.match(results[1], /mid 30 fps.*drive 2: 20 fps, p95 80 ms, 210 calls, 350000 triangles/);
});

test('the page counts drawn frames, includes a long pause and releases the key on a stall', async () => {
  const browser = fakeBrowser();
  const inputs = [];
  const request = async (method, path, body) => {
    if (!path.endsWith('/execute/async')) return browser.request(method, path, body);
    if (body.script.includes('compareMirrors')) return { live: 15, frozen: 22, calls: 80, minRatio: 0.7, maxRatio: 0.7 };
    const route = body.args[0];
    const tour = { mode: 'walk', frames: 0, position: [0, 0], errors: [], calls: 150, triangles: 8000 };
    let tick, timeout, result;
    const button = { click() {}, dataset: { kind: 'car' }, getAttribute: () => 'true' };
    const page = {
      window: { __campus: tour, dispatchEvent: (event) => inputs.push(event.type) },
      document: { getElementById: () => button },
      KeyboardEvent: class { constructor(type) { this.type = type; } },
      setTimeout: (callback) => { timeout = callback; }, clearTimeout() {},
      requestAnimationFrame: (callback) => { tick = callback; }, cancelAnimationFrame() {},
      arguments: [route, (value) => { result = value; }],
    };
    runInNewContext(body.script, page);
    tour.frames++;
    tick(0);
    tour.frames++;
    tick(1500);
    tick(1550);
    if (route === 'drive') timeout();
    else {
      for (let i = 1; i <= 10; i++) {
        tour.frames++;
        tour.position = [i * 0.6, 0];
        tick(1500 + i * 100 + (i === 10 ? 250 : 0));
      }
    }
    return result;
  };
  await assert.rejects(testTour(request, DEVICES[0], noWait, true),
    /drive 1: Route stalled.*walk 1: 8 fps, p95 350 ms, 150 calls, 8000 triangles/);
  assert.deepEqual(inputs, ['keydown', 'keyup', 'keydown', 'keyup']);
  assert.deepEqual(browser.calls.at(-1), ['DELETE', '/session/one']);
});

test('keep shader details and loading progress separate from WebDriver errors', async () => {
  const browser = fakeBrowser();
  const events = {};
  const scene = { addEventListener(type, listener) { events[type] = listener; } };
  const tour = { errors: [], frames: 18, mode: 'walk', quality: 'mid', ready: true };
  const page = {
    window: { __campus: tour }, performance: { now: () => 1000 },
    document: { body: { dataset: { whole: '1' } }, querySelector: () => null, getElementById: () => scene },
  };
  const request = async (method, path, body) => {
    if (!body?.script?.includes('__campus')) return browser.request(method, path, body);
    const read = () => runInNewContext('(() => {' + body.script + '})()', page);
    read();
    events.webglcontextlost?.();
    events.webglcontextrestored?.();
    tour.errors.push('THREE.WebGLProgram: Shader Error 0\n\nMaterial Type: MeshStandardMaterial\nProgram Info Log: link failed');
    const result = read();
    if (result.error) throw new Error('WebDriver error field used for a page failure');
    return result;
  };
  await assert.rejects(testTour(request, DEVICES[0], noWait),
    /Shader Error 0 Material Type: MeshStandardMaterial Program Info Log: link failed.*whole.*18 frames.*lost 1.*restored 1/);
});

test('parked mirror comparison keeps the main view live and restores WebGL', () => {
  for (const pass of [1, 2]) {
    let step, result, rear = 0, front = 0;
    const draw = () => { rear++; };
    const gl = {
      viewport() {}, clear() {}, drawArrays() { front++; }, drawElements: draw,
      drawArraysInstanced() {}, drawElementsInstanced() {},
    };
    const tour = { frames: 0, errors: [], mode: 'walk', pixelRatio: 0.7 };
    const ride = { click() {}, dataset: { kind: 'car' }, getAttribute: () => 'true' };
    const page = {
      window: { __campus: tour },
      document: { getElementById: (id) => id === 'scene' ? { getContext: () => gl } : ride },
      requestAnimationFrame: (fn) => { step = fn; }, cancelAnimationFrame() {},
      setTimeout() {}, clearTimeout() {},
      pass, done: (r) => { result = r; },
    };
    runInNewContext('(' + compareMirrors + ')(pass, done)', page);
    for (let ms = 0; ms < 12000 && !result; ms += 50) {
      gl.viewport(0, 0, 256, 112);
      gl.drawElements();
      gl.viewport(0, 0, 800, 400);
      gl.drawArrays();
      tour.frames++;
      step(ms);
    }
    assert.equal(result.live, 20);
    assert.equal(result.frozen, 20);
    assert.equal(result.calls, 1);
    assert.equal(result.minRatio, 0.7);
    assert.equal(result.maxRatio, 0.7);
    assert.equal(rear, front - 60);
    assert.equal(front, tour.frames);
    assert.equal(gl.drawElements, draw);
  }
});
