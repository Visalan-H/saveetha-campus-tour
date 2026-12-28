import * as esbuild from 'esbuild';
import { readFileSync } from 'node:fs';
import { campusStamp, TIERS } from './campus-stamp.mjs';

// The standalone page. With `save` it can also write the campus to files.
export async function buildPage({ save = false, compareFrame = 0 } = {}) {
  const result = await esbuild.build({
    entryPoints: ['src/main.js'],
    bundle: true,
    minify: true,
    format: 'iife',
    target: ['chrome90', 'safari15', 'firefox90'],
    write: false,
    legalComments: 'eof',
    define: { COMPARE_FRAME: String(compareFrame), SAVE_CAMPUS: String(save), CAMPUS_STAMPS: JSON.stringify(Object.fromEntries(TIERS.map((tier) => [tier, campusStamp(tier)]))) },
  });

  const js = result.outputFiles[0].text.replaceAll('</script', '<\\/script');
  const template = readFileSync('src/index.html', 'utf8');
  const [head, tail] = template.split('<!--APP-->');
  if (tail === undefined) throw new Error('src/index.html has no <!--APP--> marker');
  const guide = readFileSync('src/photo-walk.html', 'utf8');
  const guideLiteral = JSON.stringify(guide).replaceAll('<', '\\u003c');
  return `${head}<script>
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
}
