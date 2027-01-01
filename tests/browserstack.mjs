const env = process.env;

// Fixed viewpoint beside the fourth SEC car. The device runner has no Three.js install.
export const DRIVER_START = [583.55, -188.91, 585.19, 1.65, -188.70];

// The qualities the tour can pick by itself. Safari hides its memory size, so an iPhone always gets low.
const IPHONE = ['low'];
const ANDROID = ['low', 'mid'];
const COMPUTER = ['low', 'mid', 'high'];

export const DEVICES = [
  { name: 'Galaxy M32', browserName: 'chrome', deviceName: 'Samsung Galaxy M32', osVersion: '11.0', realMobile: true, tiers: ANDROID },
  { name: 'Moto G71 5G', browserName: 'chrome', deviceName: 'Motorola Moto G71 5G', osVersion: '11.0', realMobile: true, tiers: ANDROID },
  { name: 'Galaxy S23', browserName: 'chrome', deviceName: 'Samsung Galaxy S23', osVersion: '13.0', realMobile: true, tiers: ANDROID },
  { name: 'iPhone 13', browserName: 'safari', deviceName: 'iPhone 13', osVersion: '17', realMobile: true, tiers: IPHONE },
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

export async function testTour(request, { name, browserName, tiers, watch, slow, ...device }, wait = pause, routes = false) {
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
      if (routes && device.realMobile) {
        for (let pass = 1; pass <= 2; pass++) {
          for (const route of ['walk', 'drive']) {
            const label = `${route} ${pass}`;
            try {
              await readyView({ open, run, wait }, tier, route);
              if (route === 'drive') {
                const mirror = await request('POST', path + '/execute/async', {
                  script: `(${compareMirrors})(arguments[0], arguments[1])`, args: [pass],
                });
                if (!mirror || mirror.pageError) throw new Error(mirror?.pageError || 'No mirror result.');
                speeds[speeds.length - 1] += ` | parked ${pass}: live ${mirror.live} fps, frozen ${mirror.frozen} fps, mirror calls/frame ${mirror.calls}, pixel ratio ${mirror.minRatio}-${mirror.maxRatio}`;
              }
              const result = await request('POST', path + '/execute/async', {
                script: `(${measureRoute})(arguments[0], arguments[1])`, args: [route],
              });
              if (!result || result.pageError) throw new Error(result?.pageError || 'No route result.');
              speeds[speeds.length - 1] += ` | ${label}: ${result.fps} fps, p95 ${result.p95} ms, ${result.calls} calls, ${result.triangles} triangles`;
            } catch (error) {
              throw new Error(`${tier} ${label}: ${error.message} Before that: ${speeds.join(' | ')}.`);
            }
          }
        }
      }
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
async function readyView({ open, run, wait }, tier, route) {
  let query = 'intro=0&focus=block&q=' + tier;
  if (route) query += '&mode=walk';
  if (route === 'drive') query += '&at=' + DRIVER_START.join(',');
  await open(query);
  const script = `
    const tour = window.__campus;
    // WebDriver reserves value.error for protocol failures.
    if (!tour) return { pageError: 'the tour script did not start' };
    if (document.querySelector('script[src^=surface-photos]')) return { pageError: 'the page built its own campus instead of opening the ready-made one' };
    const scene = document.getElementById('scene');
    if (scene && !scene.contextEvents) {
      const counts = scene.contextEvents = { lost: 0, restored: 0 };
      scene.addEventListener('webglcontextlost', () => counts.lost++);
      scene.addEventListener('webglcontextrestored', () => counts.restored++);
    }
    const { whole, sharp } = document.body.dataset;
    return {
      pageError: tour.errors[0]?.replace(/\\s+/g, ' ').slice(0, 400),
      stage: sharp === '1' ? 'sharp' : whole === '1' ? 'whole' : tour.ready ? 'first view' : 'starting',
      context: scene?.contextEvents, ready: tour.ready && sharp === '1', quality: tour.quality, frames: tour.frames, at: performance.now(),
      drawn: tour.mode === '${route ? 'walk' : 'aerial'}' && tour.view === 'block' && tour.calls > 0 && tour.triangles > 0,
    };
  `;
  // A busy phone sometimes answers with nothing.
  const read = async () => {
    for (let tries = 5; tries > 0; tries--) {
      const answer = await run(script);
      if (answer) return answer;
      await wait(1500);
    }
    return { pageError: 'the browser gave no answer' };
  };
  const deadline = Date.now() + 90_000;
  let first = await read();
  while (!first.pageError && !first.ready && Date.now() < deadline) {
    await wait(1500);
    first = await read();
  }
  if (first.pageError || !first.ready || !first.drawn || first.quality !== tier) {
    const reason = first.pageError ?? (first.ready ? 'wrong view or quality' : LATE);
    const progress = first.stage ? ` ${first.stage}, ${first.frames ?? 0} frames.` : '';
    const events = first.context ? ` WebGL lost ${first.context.lost}, restored ${first.context.restored}.` : '';
    throw new Error(`The campus did not render: ${reason}.${progress}${events}`);
  }
  return { first, read };
}

async function renderTier(browser, tier) {
  const { first, read } = await readyView(browser, tier);
  await browser.wait(3000);
  const last = await read();
  if (last.pageError) throw new Error(`The campus broke: ${last.pageError}.`);
  return `${tier} ${Math.round((last.frames - first.frames) * 1000 / (last.at - first.at))} fps`;
}

// Compare the same parked cockpit in both orders. Suppress only the mirror's
// GPU submissions. Three.js still traverses the scene and prepares each draw.
export function compareMirrors(pass, done) {
  const tour = window.__campus, ride = document.getElementById('ride');
  const gl = document.getElementById('scene').getContext('webgl2');
  document.getElementById('cam-1st').click();
  ride.click();
  if (!gl || ride.dataset.kind !== 'car' || ride.getAttribute('aria-pressed') !== 'true') {
    return done({ pageError: 'Could not start the parked car comparison.' });
  }
  const original = { viewport: gl.viewport };
  let rear = false, freeze = false, draws = 0;
  gl.viewport = function (x, y, width, height) {
    // The shared rear-view texture is the only 256 by 112 target.
    rear = width === 256 && height === 112;
    original.viewport.call(gl, x, y, width, height);
  };
  for (const name of ['clear', 'drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) {
    original[name] = gl[name];
    gl[name] = function () {
      if (rear) {
        if (name !== 'clear') draws++;
        if (freeze) return;
      }
      original[name].apply(gl, arguments);
    };
  }

  const order = pass === 1 ? ['live', 'frozen'] : ['frozen', 'live'];
  const result = { minRatio: Infinity, maxRatio: 0 };
  let start, frame, phase = -1;
  const timeout = setTimeout(() => finish({ pageError: 'Parked comparison stalled.' }), 15000);
  let pending = requestAnimationFrame(sample);
  function finish(value) {
    clearTimeout(timeout);
    cancelAnimationFrame(pending);
    Object.assign(gl, original);
    done(value);
  }
  function sample(now) {
    if (tour.errors.length || tour.mode !== 'walk') {
      return finish({ pageError: tour.errors[0]?.replace(/\s+/g, ' ').slice(0, 400) || 'Left the car.' });
    }
    pending = requestAnimationFrame(sample);
    start ??= now;
    if (phase >= 0) {
      result.minRatio = Math.min(result.minRatio, tour.pixelRatio);
      result.maxRatio = Math.max(result.maxRatio, tour.pixelRatio);
    }
    if (now - start < (phase < 0 ? 2000 : 3000)) return;
    if (phase >= 0) {
      if (!draws || tour.frames === frame) return finish({ pageError: 'Missing mirror frames.' });
      result[order[phase]] = Math.round((tour.frames - frame) * 1000 / (now - start));
      if (!freeze) result.calls = Math.round(draws / (tour.frames - frame));
    }
    if (++phase === order.length) return finish(result);
    freeze = order[phase] === 'frozen';
    start = now;
    frame = tour.frames;
    draws = 0;
  }
}

// WebDriver runs this function in the page. Keep the clock and input on the phone.
function measureRoute(route, done) {
  const tour = window.__campus, ride = document.getElementById('ride');
  const key = (type) => window.dispatchEvent(new KeyboardEvent(type, { code: 'KeyW' }));
  const drive = route === 'drive';
  document.getElementById('cam-1st').click();
  const inCar = () => ride.dataset.kind === 'car' && ride.getAttribute('aria-pressed') === 'true';
  if (drive && !inCar()) return done({ pageError: 'Could not enter the parked car.' });

  const intervals = [];
  let start, origin, previous, frame = tour.frames, calls = 0, triangles = 0;
  const timeout = setTimeout(() => finish({ pageError: 'Route stalled.' }), 15000);
  let pending = requestAnimationFrame(sample);
  function finish(result) {
    cancelAnimationFrame(pending);
    clearTimeout(timeout);
    key('keyup');
    done(result);
  }
  function sample(now) {
    if (tour.errors.length || tour.mode !== 'walk' || (drive && !inCar())) {
      return finish({ pageError: tour.errors[0]?.replace(/\s+/g, ' ').slice(0, 400) || 'Left the route.' });
    }
    pending = requestAnimationFrame(sample);
    if (tour.frames === frame) return;
    frame = tour.frames;
    // Let the camera settle before counting movement from the driver's seat.
    if (!origin) {
      start ??= now;
      if (now - start < 1500) return;
      origin = tour.position;
      start = previous = now;
      key('keydown');
      return;
    }
    intervals.push(now - previous);
    previous = now;
    calls += tour.calls;
    triangles += tour.triangles;
    const distance = Math.hypot(tour.position[0] - origin[0], tour.position[1] - origin[1]);
    if (distance < (drive ? 8 : 6)) return;
    const n = intervals.length;
    intervals.sort((a, b) => a - b);
    finish({
      fps: Math.round(n * 1000 / (now - start)), p95: Math.round(intervals[Math.ceil(n * 0.95) - 1]),
      calls: Math.round(calls / n), triangles: Math.round(triangles / n),
    });
  }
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
      // Extra page loads share one student slot. Keep routine pushes short.
      const routes = (env.GITHUB_REF_NAME === 'test/route-fps' || process.argv.includes('--routes')) &&
        ['Galaxy M32', 'Moto G71 5G'].includes(device.name);
      const speeds = await testTour(request, device, pause, routes);
      console.log(`Passed on ${device.name}: ${speeds.join(' | ')}. Took ${Math.round((Date.now() - start) / 1000)} seconds.`);
    } catch (error) {
      failed ||= !device.watch;
      console.error(`${device.watch ? '::warning::' : ''}Failed on ${device.name} after ${Math.round((Date.now() - start) / 1000)} seconds: ${error.message}`);
    }
  }
  if (failed) process.exit(1);
}
