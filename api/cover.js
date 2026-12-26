import { createHash } from 'node:crypto';

const asset = 'https://github.com/user-attachments/assets/';
const pictures = {
  cover: { id: '7edd0144-9e70-47a3-8cfc-ca672d434990', type: 'image/jpeg', digest: '25c12f9dc335c22e8739b46267dc53769b366355f158ed6052e11f419304a498' },
  // Nine frames of the sign for the loading screen, one above the other.
  wide: { id: '24855c65-2c4c-414d-83ca-0c20fc78f7ef', type: 'image/webp', digest: '0636a47ad769ab9b016cd47546b882819cbdacb57be6a76c4ce4482c3b8e5216' },
  tall: { id: '7b175a89-9cdb-4885-b2ed-ec206adf4496', type: 'image/webp', digest: '79571a80c76c10a6cf9c0be6532c8fe2990dd59548ba4a5a3414671f3d9fd3ec' },
  // The unlit sign alone, small enough to arrive first.
  'wide-dark': { id: '0dd9ec12-ac80-40dc-9d1b-9b8f5b69233f', type: 'image/webp', digest: '527233fd687cb3d5528537cde7c0db365171291c52a685de75e1ff5c55747437' },
  'tall-dark': { id: '12bd74f9-f444-445e-8318-321b3678e75f', type: 'image/webp', digest: '30342ec9e28155f2dcf98a4e4168679c71be04ee3420466f552d3bb65e712dbf' },
};

// GitHub signs the README image URL temporarily. Cache the verified render instead.
async function loadPicture({ id, digest }) {
  const markdown = await fetch('https://api.github.com/markdown', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': 'Saveetha-Campus-Tour' },
    body: JSON.stringify({
      text: '![Engineering College](' + asset + id + ')',
      mode: 'gfm',
      context: 'Visalan-H/saveetha-campus-tour',
    }),
    signal: AbortSignal.timeout(5000),
  });
  if (!markdown.ok) throw new Error('GitHub image lookup failed');
  const url = (await markdown.text()).match(/<img [^>]*src="(https:\/\/private-user-images\.githubusercontent\.com\/[^"]+)"/)?.[1];
  if (!url) throw new Error('Missing cover URL');
  const image = await fetch(url, { signal: AbortSignal.timeout(5000) });
  const bytes = await image.arrayBuffer();
  if (!image.ok || createHash('sha256').update(new Uint8Array(bytes)).digest('hex') !== digest) {
    throw new Error('Unexpected cover image');
  }
  return bytes;
}

const loaded = {};
export default {
  async fetch(request) {
    if (!['GET', 'HEAD'].includes(request.method)) {
      return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
    }
    const name = new URL(request.url).searchParams.get('sign') ?? 'cover';
    if (!Object.hasOwn(pictures, name)) return new Response(null, { status: 404 });
    try {
      loaded[name] ??= loadPicture(pictures[name]);
      const bytes = await loaded[name];
      return new Response(request.method === 'HEAD' ? null : bytes, {
        headers: {
          'Content-Type': pictures[name].type,
          'Content-Length': String(bytes.byteLength),
          'Cache-Control': 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400',
        },
      });
    } catch {
      delete loaded[name];
      return new Response(null, { status: 502, headers: { 'Cache-Control': 'no-store' } });
    }
  },
};
