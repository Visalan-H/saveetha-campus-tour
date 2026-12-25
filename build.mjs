import * as esbuild from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';

const result = await esbuild.build({
  entryPoints: ['src/main.js'],
  bundle: true,
  minify: true,
  format: 'iife',
  target: ['chrome90', 'safari15', 'firefox90'],
  write: false,
  legalComments: 'eof',
});

const js = result.outputFiles[0].text.replaceAll('</script', '<\\/script');
const template = readFileSync('src/index.html', 'utf8');
const [head, tail] = template.split('<!--APP-->');
if (tail === undefined) throw new Error('src/index.html has no <!--APP--> marker');
const guide = readFileSync('src/photo-walk.html', 'utf8');
const guideLiteral = JSON.stringify(guide).replaceAll('<', '\\u003c');
const html = `${head}<script>
if (new URLSearchParams(location.search).get('walk') === '1') {
  document.addEventListener('DOMContentLoaded', () => {
    document.open();
    document.write(${guideLiteral});
    document.close();
  }, {once:true});
} else {
  ${js}
}
</script>${tail}`;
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
