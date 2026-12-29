import { buildPage } from '../tools/page.mjs';
import { runPage } from '../tools/run-page.mjs';
import { staleTiers } from '../tools/save-campus.mjs';
import { secCars } from '../src/site.js';

// Gets into a car, switches to night and back to day in a saved campus. Shaders made at that moment
// freeze the page, so nearly all of them have to be there before.
const tier = process.argv[2] || 'low';
// The first ride needs one for the outline of its shadow, and two small ones for shadows
// that the held pictures below would have drawn. Night bakes its own sky and draws its
// shadows with about six small ones, however large the campus is.
// The day has been on screen before.
const MOST = { car: 4, night: 10, day: 2 };
if (staleTiers([tier]).length) throw new Error(`Missing or stale saved campus: ${tier}`);

// Between the first two cars of the parking court.
const [a, b] = secCars, x = (a.x + b.x) / 2, z = (a.z + b.z) / 2;
const at = [x, z, x - 4 * a.uz, 1.6, z + 4 * a.ux].map((n) => n.toFixed(2)).join();
const { car, night, day, shown, ready } = await runPage({
  html: await buildPage(),
  query: `q=${tier}&intro=0&look=day&mode=walk&at=${at}`,
  script: `
    const wait = (what, ready) => new Promise((done, fail) => {
      const late = performance.now() + 1100000, t = setInterval(() => {
        const over = performance.now() > late, broken = window.__campus.errors.length;
        if (!over && !broken && !ready()) return;
        clearInterval(t);
        if (over || broken) fail(Error('Stuck at ' + what + ': ' + JSON.stringify({ ...document.body.dataset, shaders: window.__campus.programs?.length, errors: window.__campus.errors })));
        else done();
      }, 50);
    });
    const { __campus: tour } = window, press = (id) => document.getElementById(id);
    const made = async (what, act, ready) => {
      const before = new Set(tour.programs);
      act();
      await wait(what, ready);
      const from = tour.frames;
      await wait(what + ', drawn', () => tour.frames > from + 3);
      return tour.programs.filter((p) => !before.has(p)).map((p) => p.name || p.type);
    };
    // Without a graphics card a picture takes seconds, and the loading lets each one go
    // first. Nothing here depends on the pictures in between, so they wait.
    await wait('the first picture', () => document.body.dataset.ready === '1');
    const draw = window.requestAnimationFrame, held = [];
    window.requestAnimationFrame = (step) => held.push(step);
    await wait('the campus', () => document.body.dataset.whole === '1');
    const shown = tour.programs.length;
    await wait('preparing', () => document.body.dataset.prepared === '1');
    window.requestAnimationFrame = draw;
    const from = tour.frames;
    for (const step of held) draw.call(window, step);
    await wait('the whole campus, drawn', () => tour.frames > from + 3);
    const ready = tour.programs.length;
    const car = await made('the car', () => press('ride').click(), () => press('ride').getAttribute('aria-pressed') === 'true' && press('ride-title').textContent === 'Car keys');
    const night = await made('night', () => document.querySelector('[data-look=night]').click(), () => document.body.dataset.look === 'night');
    const day = await made('day', () => document.querySelector('[data-look=day]').click(), () => document.body.dataset.look === 'day');
    return { car, night, day, shown, ready };`,
  store: () => {},
});
console.log(`${tier}: ${shown} shaders for the campus by day, ${ready} after the preparation`);
for (const [what, made] of Object.entries({ car, night, day })) {
  const ok = made.length <= MOST[what];
  console.log(`${ok ? 'ok' : 'NOT OK'} ${tier} ${what}: ${made.length} shaders made on first use${made.length ? ` (${made.join(', ')})` : ''}`);
  if (!ok) process.exitCode = 1;
}
