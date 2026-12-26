import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkPage, checkPaths } from '../tools/check-release.mjs';

test('allow a local file picker with no embedded image', () => {
  const html = 'Choose SEC-photos.bin data:image/jpeg;base64,';
  assert.doesNotThrow(() => checkPage(html));
});

test('reject unexpected images, research paths and embedded pack data', () => {
  for (const html of [
    'data:image/jpeg;base64,YWJk',
    'data:image/png;base64,YWJj',
    'local-references/archive.html',
    'data:application/octet-stream;base64,YWJj',
    '/9j/' + 'a'.repeat(1000),
  ]) {
    assert.throws(() => checkPage(html));
  }
});

test('keep research files and credentials out of task changes', () => {
  for (const path of ['src/new.jpg', 'picture.PNG', 'pack.bin', 'local-references/one.jpg', 'research-input/SEC-photos.bin',
    'config/.env.local', 'account.pem', 'tools/credentials.json', 'tests/out/shot.png']) {
    assert.throws(() => checkPaths([path]));
  }
  assert.doesNotThrow(() => checkPaths(['src/references.js', 'src/photo-walk.html']));
});

test('guide opens the tour report and the GitHub fallback matches the README', () => {
  const form = 'visual-report.yml';
  const url = 'https://github.com/Visalan-H/saveetha-campus-tour/issues/new?template=' + form;
  const template = readFileSync('.github/ISSUE_TEMPLATE/' + form, 'utf8');
  assert.match(template, /id: permission/);
  assert.match(readFileSync('src/photo-walk.html', 'utf8'), /href="\?report=1"/);
  for (const path of ['src/index.html', 'README.md']) {
    assert.ok(readFileSync(path, 'utf8').includes(url), path);
  }
});

test('the tour form starts without public credit, image sharing or GitHub handoff', () => {
  const page = readFileSync('src/index.html', 'utf8');
  assert.match(page, /id="report-credit"[^>]* hidden/);
  assert.match(page, /id="report-by-github"[^>]* hidden/);
  assert.match(page, /id="report-consent"[^>]* required/);
  assert.doesNotMatch(page, /id="report-(include|consent)"[^>]* checked/);
  assert.match(page, /id="report-toggle"[^>]*>Post from my GitHub account</);
});

test('the public tour preview rejects a substituted GitHub image', async (t) => {
  const page = readFileSync('src/index.html', 'utf8');
  const url = page.match(/property="og:image" content="([^"]+)"/)?.[1];
  assert.equal(url, 'https://campus.visalan.me/api/cover?v=2');
  const { default: cover } = await import('../api/cover.js');
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response('other image'));
  fetch.mock.mockImplementationOnce(async () =>
    new Response('<img src="https://private-user-images.githubusercontent.com/other.jpg">'));
  const response = await cover.fetch(new Request(url));
  assert.equal(fetch.mock.callCount(), 2);
  assert.equal(response.status, 502);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const unknown = await cover.fetch(new Request('https://campus.visalan.me/api/cover?sign=other'));
  assert.equal(unknown.status, 404);
  assert.equal(fetch.mock.callCount(), 2);
});

test('the aerial tour links to the student disclaimer and a close control', () => {
  const html = readFileSync('src/index.html', 'utf8');
  assert.match(html, /popovertarget="tour-info">[^]*?Unofficial student tour/);
  const info = html.match(/<section id="tour-info" popover[^]*?<\/section>/)?.[0];
  assert.match(info, /popovertarget="tour-info" popovertargetaction="hide"/);
  assert.match(info, /not officially affiliated with or endorsed by Saveetha Engineering College or SIMATS/);
});

test('the tour loader shows one sign, has a drawn spare and offers a start button', () => {
  const page = readFileSync('src/index.html', 'utf8');
  const loader = page.match(/<div id="loader">([\s\S]*?)<\/footer>/)?.[1];
  assert.ok(loader);
  assert.match(loader, /<strong>Saveetha Campus Tour<\/strong>/);
  assert.match(loader, /<p role="status">Loading&hellip;<\/p>/);
  assert.match(loader, /<button id="start-walk"[^>]* hidden>Start walking<\/button>/);
  assert.match(loader, /<div class="word" aria-hidden="true">/);
  assert.doesNotMatch(page, /--campus-cover|drive-walk\.png/);
  assert.match(page, /@media \(prefers-reduced-motion: no-preference\)\s*{\s*#loader/);

  // The loader repeats the outlines of the sign in the tour. Both must stay the same.
  const outlines = readFileSync('src/campus-features.js', 'utf8').replaceAll('\r', '').match(/const WHITE_LETTERS[^]*?\];\nconst RED_LETTERS[^]*?\];/)[0];
  const drawn = [...loader.matchAll(/ d="([^"]+)"/g)].map((m) => m[1]).sort();
  const sign = [...outlines.matchAll(/[`'](M[^`']+)[`']/g)].map((m) => m[1].replace(/\s+/g, ' ')).sort();
  assert.deepEqual(drawn, sign);
});

test('the drawn sign takes over only when both pictures fail', async () => {
  const page = readFileSync('src/index.html', 'utf8');
  const script = page.match(/<script>(\s*\/\/ Only one sign shows[^]*?)<\/script>/)[1];
  async function open(broken, innerWidth = 412) {
    const names = new Set(), styles = {}, window = {};
    const loader = {
      classList: { add: (...added) => added.forEach((name) => names.add(name)), remove: (name) => names.delete(name) },
      style: { setProperty: (name, value) => { styles[name] = value; } },
    };
    class Image {
      decode() { return broken.some((name) => this.src.includes('=' + name + '&')) ? Promise.reject(new Error('no picture')) : Promise.resolve(); }
    }
    const scope = { document: { getElementById: () => loader }, location: { protocol: 'https:', search: '' }, innerWidth, innerHeight: 900, Image, window, matchMedia: () => ({ addEventListener() {} }) };
    new Function(...Object.keys(scope), script)(...Object.values(scope));
    const atOnce = names.has('lit');
    await window.signPicture;
    return { atOnce, photo: names.has('lit'), pictures: Object.keys(styles).sort() };
  }
  assert.deepEqual(await open([]), { atOnce: true, photo: true, pictures: ['--dark', '--sign'] });
  assert.deepEqual(await open(['tall']), { atOnce: true, photo: true, pictures: ['--dark'] });
  assert.deepEqual(await open(['tall-dark']), { atOnce: true, photo: true, pictures: ['--sign'] });
  assert.deepEqual(await open(['tall', 'tall-dark']), { atOnce: true, photo: false, pictures: [] });
  assert.deepEqual(await open([], 900), { atOnce: false, photo: false, pictures: [] });
});
