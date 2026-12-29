import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
// Software drawing on a build machine takes minutes.
const TIMEOUT_MS = 1200000;
const BROWSERS = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'];

async function bodyOf(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  return Buffer.concat(chunks);
}

// Opens `html` in a headless browser and runs `script`, an async function body, in it.
// Resolves to what the script returns. `store(name, body)` receives posts to /save/<name>.
// With `quiet`, a page that posts nothing for that many milliseconds fails, and the total
// has no limit.
export async function runPage({ html, query, size = '1280,720', script, store, quiet }) {
  const browser = BROWSERS.filter(Boolean).find(existsSync);
  if (!browser) throw new Error('Chrome or Edge not found. Set CHROME to its executable.');
  let finish;
  const completed = new Promise((done, fail) => { finish = { done, fail }; });
  const post = (value) => `fetch('/complete', { method: 'POST', body: JSON.stringify(${value}) })`;
  const runner = `<script>(async () => { try { const result = await (async () => { ${script} })(); if (window.__campus?.errors?.length) throw Error(JSON.stringify(window.__campus.errors)); await ${post('{ result }')}; } catch (e) { await ${post("{ error: String(e?.stack || e) }")}; } })();</script>`;
  let timer;
  const watch = () => {
    clearTimeout(timer);
    timer = setTimeout(() => finish.fail(new Error(`Timed out after ${(quiet || TIMEOUT_MS) / 1000} seconds`)), quiet || TIMEOUT_MS);
  };
  const page = html.replace('</body>', () => `${runner}</body>`);
  const server = createServer(async (request, response) => {
    try {
      const { pathname } = new URL(request.url, 'http://localhost');
      if (request.method === 'POST' && pathname.startsWith('/save/')) {
        store(decodeURIComponent(pathname.slice(6)), await bodyOf(request));
        if (quiet) watch();
        response.writeHead(200).end('ok');
      } else if (request.method === 'POST' && pathname === '/complete') {
        const { error, result } = JSON.parse(await bodyOf(request));
        response.writeHead(200).end('ok');
        if (error) finish.fail(new Error(error));
        else finish.done(result);
      } else if (request.method === 'GET' && pathname === '/') {
        response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(page);
      } else if (request.method === 'GET' && /^\/(surface-photos(-lite)?\.js|campus\/(low|mid|high)\/[a-z0-9]+\.(shape|paint|seen))$/.test(pathname) && existsSync(join(ROOT, pathname))) {
        response.writeHead(200, { 'Content-Type': pathname.endsWith('.js') ? 'text/javascript' : 'application/octet-stream' }).end(readFileSync(join(ROOT, pathname)));
      } else response.writeHead(404).end();
    } catch (error) {
      response.writeHead(400).end(String(error));
      finish.fail(error);
    }
  });
  const profile = mkdtempSync(join(tmpdir(), 'campus-page-'));
  let child;
  try {
    await new Promise((done, fail) => {
      server.once('error', fail);
      server.listen(0, '127.0.0.1', done);
    });
    const flags = ['--headless=new', '--no-first-run', '--disable-extensions', `--user-data-dir=${profile}`, `--window-size=${size}`, '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', ...(process.env.SMOKE_GL === 'swiftshader' ? ['--use-gl=angle', '--use-angle=swiftshader'] : [])];
    child = spawn(browser, [...flags, `http://127.0.0.1:${server.address().port}/?${query}`], { stdio: 'ignore' });
    child.once('error', finish.fail);
    child.once('exit', (code) => finish.fail(new Error(`Browser exited too early (${code})`)));
    watch();
    return await completed;
  } finally {
    clearTimeout(timer);
    if (child?.pid && child.exitCode === null && child.signalCode === null) {
      child.kill();
      await new Promise((done) => child.once('exit', done));
    }
    server.closeAllConnections();
    await new Promise((done) => server.close(done));
    // Helpers of the browser may still write here. A leftover temporary folder is no failure.
    try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch (error) { console.warn(`Left ${profile} behind: ${error.code}`); }
  }
}
