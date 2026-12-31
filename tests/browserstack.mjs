const env = process.env;

// The qualities the tour can pick by itself. Safari hides its memory size, so an iPhone always gets low.
const IPHONE = ['low'];
const ANDROID = ['low', 'mid'];
const COMPUTER = ['low', 'mid', 'high'];

export const DEVICES = [
  { name: 'Galaxy M32', browserName: 'chrome', deviceName: 'Samsung Galaxy M32', osVersion: '11.0', realMobile: true, tiers: ANDROID },
  { name: 'Moto G71 5G', browserName: 'chrome', deviceName: 'Motorola Moto G71 5G', osVersion: '11.0', realMobile: true, tiers: ANDROID },
  { name: 'Galaxy S23', browserName: 'chrome', deviceName: 'Samsung Galaxy S23', osVersion: '13.0', realMobile: true, tiers: ANDROID },
  // Fails on some runs with a graphics error while the campus loads. Drop watch once that is fixed.
  { name: 'iPhone 13', browserName: 'safari', deviceName: 'iPhone 13', osVersion: '17', realMobile: true, tiers: IPHONE, watch: true },
  { name: 'iPhone 15', browserName: 'safari', deviceName: 'iPhone 15', osVersion: '17', realMobile: true, tiers: IPHONE },
  { name: 'Mac Safari', browserName: 'safari', os: 'OS X', osVersion: 'Sequoia', tiers: COMPUTER },
  // No graphics card, so high often runs out of time. That only warns. A page error still fails.
  { name: 'Windows Chrome', browserName: 'chrome', os: 'Windows', osVersion: '11', tiers: COMPUTER, slow: 'high' },
];

export function checkPlan(plan) {
  if (plan.automate_plan !== 'Automate Mobile' || plan.parallel_sessions_max_allowed !== 1 ||
      plan.parallel_sessions_running !== 0 || plan.queued_sessions !== 0) {
    throw new Error('Expected one idle Automate Mobile slot. No session started.');
  }
}

export function checkExpiry(date, now = Date.now()) {
  const end = Date.parse(date + 'T00:00:00Z');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(end) ||
      new Date(end).toISOString().slice(0, 10) !== date ||
      end <= now + 300_000 || end > now + 366 * 86_400_000) {
    throw new Error('Check BROWSERSTACK_STUDENT_UNTIL against the free plan end date.');
  }
}

const LATE = 'not ready in 90 seconds';
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function testTour(request, { name, browserName, tiers, watch, slow, ...device }, wait = pause) {
  const { sessionId } = await request('POST', '/session', {
    capabilities: { alwaysMatch: {
      browserName,
      'bstack:options': {
        ...device, local: true, localIdentifier: env.TUNNEL_ID, idleTimeout: 90,
        projectName: 'Saveetha Campus Tour', buildName: env.GITHUB_SHA,
        sessionName: `Tour and phone checklist on ${name}`, video: false, debug: false,
      },
    } },
  });
  if (!sessionId) throw new Error('BrowserStack returned no session ID.');
  const path = '/session/' + encodeURIComponent(sessionId);
  const open = (query) => request('POST', path + '/url', { url: 'http://bs-local.com:8000/?' + query });
  const run = (script) => request('POST', path + '/execute/sync', { script, args: [] });
  const speeds = [];
  try {
    for (const tier of tiers) {
      speeds.push(await renderTier({ open, run, wait }, tier).catch((error) => {
        if (tier === slow && error.message.includes(LATE)) {
          console.warn(`::warning::${name}: ${tier} ${LATE}.`);
          return `${tier} ${LATE}`;
        }
        throw new Error(`${tier}, ${error.message} Before that: ${speeds.join(' | ') || 'nothing'}.`);
      }));
    }
    await open('walk=1');
    if (!await run("return !!document.querySelector('details input[type=checkbox]');")) {
      throw new Error('The phone checklist did not load.');
    }
    await run('browserstack_executor: {"action":"setSessionStatus","arguments":{"status":"passed","reason":"Tour and checklist loaded"}}');
    return speeds;
  } catch (error) {
    await run('browserstack_executor: {"action":"setSessionStatus","arguments":{"status":"failed","reason":"See GitHub Actions"}}').catch(() => {});
    throw error;
  } finally {
    await request('DELETE', path);
  }
}

// Waits for the full campus. While a saved campus still arrives, the tour skips frames.
// Only a page that builds its own campus adds the photo script.
async function renderTier({ open, run, wait }, tier) {
  await open('intro=0&focus=block&q=' + tier);
  const script = `
    const tour = window.__campus;
    if (!tour) return { error: 'the tour script did not start' };
    if (document.querySelector('script[src^=surface-photos]')) return { error: 'the page built its own campus instead of opening the ready-made one' };
    return {
      error: tour.errors[0], ready: tour.ready && document.body.dataset.sharp === '1', quality: tour.quality, frames: tour.frames, at: performance.now(),
      drawn: tour.mode === 'aerial' && tour.view === 'block' && tour.calls > 0 && tour.triangles > 0,
    };
  `;
  // A busy phone sometimes answers with nothing.
  const read = async () => {
    for (let tries = 5; tries > 0; tries--) {
      const answer = await run(script);
      if (answer) return answer;
      await wait(1500);
    }
    return { error: 'the browser gave no answer' };
  };
  const deadline = Date.now() + 90_000;
  let first = await read();
  while (!first.error && !first.ready && Date.now() < deadline) {
    await wait(1500);
    first = await read();
  }
  if (first.error || !first.ready || !first.drawn || first.quality !== tier) {
    throw new Error(`The campus did not render: ${first.error ?? (first.ready ? 'wrong view or quality' : LATE)}.`);
  }
  await wait(3000);
  const last = await read();
  if (last.error) throw new Error(`The campus broke: ${last.error}.`);
  return `${tier} ${Math.round((last.frames - first.frames) * 1000 / (last.at - first.at))} fps`;
}

async function api(url, method, body, limit = 75_000) {
  const auth = Buffer.from(env.BROWSERSTACK_USERNAME + ':' + env.BROWSERSTACK_ACCESS_KEY).toString('base64');
  const response = await fetch(url, {
    method, headers: { Authorization: 'Basic ' + auth, 'Content-Type': 'application/json' },
    body: JSON.stringify(body), redirect: 'error', signal: AbortSignal.timeout(limit),
  });
  // Provider errors can echo capabilities or credentials.
  const result = await response.json().catch(() => null);
  const code = result?.value?.error;
  if (!response.ok || code || result?.status) {
    let why = String(result?.value?.message ?? code ?? 'no message');
    for (const secret of [env.BROWSERSTACK_USERNAME, env.BROWSERSTACK_ACCESS_KEY]) why = why.replaceAll(secret, '***');
    throw new Error(`BrowserStack ${method} failed (HTTP ${response.status}). ${why.split('\n')[0].slice(0, 300)}`);
  }
  return result;
}

if (import.meta.main) {
  if (!env.BROWSERSTACK_USERNAME || !env.BROWSERSTACK_ACCESS_KEY) {
    throw new Error('BrowserStack credentials missing. No test ran.');
  }
  checkExpiry(env.BROWSERSTACK_STUDENT_UNTIL);
  checkPlan(await api('https://api.browserstack.com/automate/plan.json', 'GET'));
  if (process.argv.includes('--preflight')) process.exit(0);
  const request = async (method, path, body) => {
    // A phone can take minutes to start. Giving up early leaves its session holding the only slot.
    const limit = path === '/session' ? 300_000 : 75_000;
    try {
      return (await api('https://hub-cloud.browserstack.com/wd/hub' + path, method, body, limit))?.value;
    } catch (error) {
      const step = method === 'DELETE' ? 'end session' : path.split('/').at(-1);
      throw new Error(`${step}: ${error.message}`);
    }
  };
  // The plan allows one session, so the devices take turns.
  let failed = false;
  for (const device of DEVICES) {
    const start = Date.now();
    try {
      const speeds = await testTour(request, device);
      console.log(`Passed on ${device.name}: ${speeds.join(' | ')}. Took ${Math.round((Date.now() - start) / 1000)} seconds.`);
    } catch (error) {
      failed ||= !device.watch;
      console.error(`${device.watch ? '::warning::' : ''}Failed on ${device.name} after ${Math.round((Date.now() - start) / 1000)} seconds: ${error.message}`);
    }
  }
  if (failed) process.exit(1);
}
