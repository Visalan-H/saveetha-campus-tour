import * as THREE from 'three';

// Startup work calls `await breathe()` between steps, so the page can draw and
// answer a touch meanwhile. A step that is still short goes on without a pause.
const STEP = 16;
let started = 0;
export function breathe() {
  if (performance.now() - started < STEP) return undefined;
  return new Promise((resume) => {
    // Browsers hold repeated timers back for 4 ms, but not messages.
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      started = performance.now();
      resume();
    };
    port2.postMessage(null);
  });
}

// The detail path draws into a linear target and the others to the screen.
// three.js builds screen shaders only for a target marked this way.
function onePixel(renderer, detail) {
  const pixel = new THREE.WebGLRenderTarget(1, 1);
  if (!detail) {
    pixel.isXRRenderTarget = true;
    pixel.texture.colorSpace = renderer.outputColorSpace;
  }
  return pixel;
}

// Compiles what `meshes` need while the page stays free. The driver works on many
// shaders side by side, as long as nothing asks for one before it is done.
export async function compileAhead(renderer, scene, camera, detail, meshes) {
  const pixel = onePixel(renderer, detail), seen = new Set(), waits = [];
  for (const o of meshes) {
    const key = [[].concat(o.material).map((m) => m.uuid), Boolean(o.isInstancedMesh), Boolean(o.instanceColor), o.receiveShadow].join();
    if (seen.has(key)) continue;
    seen.add(key);
    await breathe();
    // The mesh alone, without the children it may carry.
    const { children } = o;
    o.children = [];
    renderer.setRenderTarget(pixel);
    waits.push(renderer.compileAsync(o, camera, scene));
    renderer.setRenderTarget(null);
    o.children = children;
  }
  await Promise.all(waits);
  pixel.dispose();
}

// Resolves when the graphics card has finished all it was given. A hidden tab gets one
// timer a second and nobody sees it stop, so it goes on at once.
export async function idle(renderer) {
  if (document.hidden) return;
  const gl = renderer.getContext();
  const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  while (gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED) await new Promise((done) => setTimeout(done, 4));
  gl.deleteSync(fence);
}

// Splits `meshes` into batches of about `limit` bytes. What two meshes share counts once.
export function batches(meshes, limit) {
  const seen = new Set(), out = [];
  const size = (part, bytes) => {
    if (!part || seen.has(part)) return 0;
    seen.add(part);
    return bytes(part) || 0;
  };
  let room = 0;
  for (const o of meshes) {
    const { geometry: g } = o;
    let bytes = size(o.instanceMatrix, (a) => a.array.byteLength);
    for (const a of [g.index, ...Object.values(g.attributes)]) bytes += size(a, (x) => x.array.byteLength);
    for (const m of [].concat(o.material)) for (const t of Object.values(m)) if (t?.isTexture) bytes += size(t.source, ({ data }) => data?.width * data?.height * 4);
    if (!out.length || bytes > room) {
      out.push([]);
      room = limit;
    }
    out.at(-1).push(o);
    room -= bytes;
  }
  return out;
}

// Hands `meshes` with their surfaces to the graphics card in batches, without drawing
// the rest of the scene. Time says little about a batch, because a walker's own frames
// run in between, so the bytes set its size.
const AHEAD = 1, BATCH = 8e6;
export async function uploadAhead(renderer, scene, camera, detail, meshes) {
  const pixel = onePixel(renderer, detail), eye = camera.clone(), { shadowMap } = renderer;
  eye.layers.set(AHEAD);
  // Lights count towards a shader only when the camera sees their layer.
  scene.traverse((o) => { if (o.isLight) o.layers.enable(AHEAD); });
  for (const batch of batches(meshes, BATCH)) {
    const culled = batch.map((o) => o.frustumCulled), due = shadowMap.needsUpdate;
    for (const o of batch) {
      o.layers.set(AHEAD);
      o.frustumCulled = false;
    }
    shadowMap.needsUpdate = false;
    renderer.setRenderTarget(pixel);
    renderer.render(scene, eye);
    renderer.setRenderTarget(null);
    shadowMap.needsUpdate = due;
    batch.forEach((o, k) => {
      o.layers.mask = 0;
      o.frustumCulled = culled[k];
    });
    await idle(renderer);
  }
  pixel.dispose();
}
