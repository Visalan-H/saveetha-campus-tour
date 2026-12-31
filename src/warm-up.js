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

// three.js builds other shaders for a target than for the screen. Marked this way, a
// target takes the shaders of the screen, and holds colours as the screen shows them.
export function likeScreen(renderer, target) {
  target.isXRRenderTarget = true;
  target.texture.colorSpace = renderer.outputColorSpace;
  return target;
}

// The detail path draws into a linear target and the others to the screen.
function onePixel(renderer, detail) {
  const pixel = new THREE.WebGLRenderTarget(1, 1);
  return detail ? pixel : likeScreen(renderer, pixel);
}

// Meshes of one kind share their shaders.
export const kindOf = (o) => [[].concat(o.material).map((m) => m.uuid), Boolean(o.isInstancedMesh), Boolean(o.instanceColor), o.receiveShadow].join();

// One mesh for each kind of shader that `meshes` need.
function kinds(meshes) {
  const seen = new Map();
  for (const o of meshes) {
    const key = kindOf(o);
    if (!seen.has(key)) seen.set(key, o);
  }
  return [...seen.values()];
}

// Runs `compile` with the mesh alone, without the children it may carry. A step of the
// picture effects names its own target here.
function alone(renderer, pixel, o, compile) {
  const { children } = o;
  o.children = [];
  renderer.setRenderTarget(o.userData.pass === 'screen' ? null : pixel);
  try {
    return compile();
  } finally {
    renderer.setRenderTarget(null);
    o.children = children;
  }
}

// Runs `work` on a present graphics card. A phone short of memory can lose it for a
// moment, even halfway, and the work then starts again once it is back.
async function onCard(renderer, work) {
  const gl = renderer.getContext();
  for (;;) {
    if (gl.isContextLost()) await new Promise((back) => renderer.domElement.addEventListener('webglcontextrestored', back, { once: true }));
    try {
      return work();
    } catch (error) {
      if (!gl.isContextLost()) throw error;
    }
  }
}

// Compiles what `meshes` need while the page stays free. The driver works on many
// shaders side by side, as long as nothing asks for one before it is done.
export async function compileAhead(renderer, scene, camera, detail, meshes) {
  const pixel = onePixel(renderer, detail), waits = [];
  for (const o of kinds(meshes)) {
    await breathe();
    // Wrapped in a list, because a promise on its own would be waited for here.
    waits.push(...await onCard(renderer, () => [alone(renderer, pixel, o, () => renderer.compileAsync(o, camera, scene))]));
  }
  await Promise.all(waits);
  pixel.dispose();
}

// Compiles what `meshes` need in another light, while the page goes on in its own.
// `dress(true)` sets the other light and `dress(false)` brings the own one back. Both run
// within one step, so no picture shows it. A few shaders at a time leave the driver room.
const FEW = 8;
export async function compileInLight(renderer, scene, camera, detail, meshes, dress) {
  const pixel = onePixel(renderer, detail), left = kinds(meshes);
  while (left.length) {
    const programs = new Set(), until = performance.now() + STEP / 2;
    dress(true);
    try {
      do {
        const o = left.pop();
        // Picture effects are drawn outside the scene, so its lights stay out of their shaders.
        const materials = alone(renderer, pixel, o, () => renderer.compile(o, camera, o.userData.pass ? null : scene));
        for (const m of materials) programs.add(renderer.properties.get(m).currentProgram);
      } while (left.length && programs.size < FEW && performance.now() < until);
    } finally {
      dress(false);
    }
    for (const program of programs) {
      while (!program.isReady()) await new Promise((done) => setTimeout(done, 10));
      // three.js asks for these on first use, and that takes a moment for each.
      program.getUniforms();
      await breathe();
    }
    await new Promise((done) => setTimeout(done));
  }
  pixel.dispose();
}

// Resolves when the graphics card has finished all it was given. A hidden tab gets one
// timer a second and nobody sees it stop, so it goes on at once.
export async function idle(renderer) {
  if (document.hidden) return;
  const gl = renderer.getContext();
  const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  // A lost graphics card has nothing left to finish.
  if (!fence) return;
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
