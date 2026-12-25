import { readFileSync, writeFileSync } from 'node:fs';
import { buildPage } from './tools/page.mjs';

const html = await buildPage();
if (process.argv.includes('--check')) {
  const { checkPage } = await import('./tools/check-release.mjs');
  checkPage(html);
  if (readFileSync('index.html', 'utf8') !== html) {
    throw new Error('The standalone page is stale. Run npm run build and stage index.html.');
  }
  console.log('Standalone page matches the source and passes the asset checks.');
} else {
  writeFileSync('index.html', html);
  console.log(`index.html written, ${(html.length / 1024).toFixed(0)} KB`);
}
