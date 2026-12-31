import test from 'node:test';
import assert from 'node:assert/strict';
import { DEVICES, checkExpiry, checkPlan, testTour } from './browserstack.mjs';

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
      return { error, ready: !stuck.includes(tier), drawn: true, quality: tier, frames: at * 0.03, at };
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
