import * as THREE from 'three';
import { fbm, valueNoise } from './textures.js';

// Dust, rain streaks, faded paint and worn edges for plain coloured surfaces.
// Everything reads one small tiling noise at world positions, so neighbours
// never repeat each other and nothing needs its own texture.
const SIZE = 256;
let grain = null;

function weatherNoise() {
  if (grain) return grain;
  const patches = valueNoise(311), stains = valueNoise(312), fine = valueNoise(313), data = new Uint8Array(SIZE * SIZE * 4);
  const spread = (v) => Math.round(255 * Math.min(1, Math.max(0, (v - 0.5) * 1.9 + 0.5)));
  for (let y = 0, i = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++, i += 4) {
    const u = x / SIZE, v = y / SIZE;
    data[i] = spread(fbm(patches, u, v, 4, 4, 4));
    data[i + 1] = spread(fbm(stains, u, v, 16, 16, 3));
    data[i + 2] = spread(fbm(fine, u, v, 64, 64, 2));
    data[i + 3] = 255;
  }
  grain = new THREE.DataTexture(data, SIZE, SIZE);
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
  grain.magFilter = THREE.LinearFilter;
  grain.minFilter = THREE.LinearMipmapLinearFilter;
  grain.generateMipmaps = true;
  grain.anisotropy = 4;
  grain.needsUpdate = true;
  return grain;
}

// `boxes` marks instanced unit boxes, whose corners lose their paint first.
export function weather(mat, { boxes = false, dust = 1 } = {}) {
  const prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    sh.uniforms.uGrain = { value: weatherNoise() };
    sh.uniforms.uDust = { value: Number(dust.toFixed(2)) };
    if (boxes) sh.uniforms.uBox = { value: new THREE.Vector3(...boxes.map((n) => Number(n.toFixed(3)))) };
    sh.vertexShader = `varying vec3 vStands;\n${boxes ? 'uniform vec3 uBox;\nvarying vec3 vBox, vBoxSize;\n' : ''}` + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      mat4 stands = modelMatrix;
      #ifdef USE_INSTANCING
        stands = modelMatrix * instanceMatrix;
      #endif
      vStands = (stands * vec4(transformed, 1.)).xyz;
      ${boxes ? `
      vBoxSize = vec3(length(stands[0].xyz), length(stands[1].xyz), length(stands[2].xyz)) * uBox;
      vBox = position / uBox * vBoxSize;` : ''}`);
    sh.fragmentShader = `uniform sampler2D uGrain;\nuniform float uDust;\nvarying vec3 vStands;\n${boxes ? 'varying vec3 vBox, vBoxSize;\n' : ''}` + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 faces = inverseTransformDirection(normalize(vNormal) * (gl_FrontFacing ? 1. : -1.), viewMatrix);
        float upright = 1. - smoothstep(.35, .75, abs(faces.y));
        // Walls run at every angle, so the sideways axis is one that no wall is square to.
        vec2 laid = mix(vStands.xz, vec2(vStands.x * .88 + vStands.z * .61, vStands.y), step(.5, upright));
        float patchy = texture2D(uGrain, laid * .021).r * .6 + texture2D(uGrain, laid * .13 + .37).r * .4;
        float specks = texture2D(uGrain, laid * .9).b;
        float runs = texture2D(uGrain, vec2(laid.x * .34, laid.y * .028)).g * upright;
        diffuseColor.rgb *= mix(.8, 1.1, patchy) * mix(.93, 1.07, specks) * (1. - .2 * smoothstep(.55, .85, runs));
        // Wind lays soil on level tops, and rain splashes it up the lowest half metre.
        float soiled = uDust * (upright * .5 * exp(-max(vStands.y, 0.) * 5.) + (1. - upright) * step(0., faces.y) * .2) * smoothstep(.15, .8, patchy * .6 + specks * .4);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.33, .25, .17), soiled);
        ${boxes ? `
        if (min(vBoxSize.x, min(vBoxSize.y, vBoxSize.z)) > .1) {
          vec3 inset = vBoxSize * .5 - abs(vBox);
          float edge = min(max(inset.x, inset.y), min(max(inset.y, inset.z), max(inset.x, inset.z)));
          float worn = texture2D(uGrain, laid * .6 + .19).g * .6 + texture2D(uGrain, laid * 1.7).r * .4 + .26 * exp(-edge * 28.) - .1 * smoothstep(.1, .4, edge);
          float bare = smoothstep(.74, .79, worn);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.36, .33, .29) * mix(.8, 1.15, specks), bare * .85);
          // Round the hard corner a little by catching less paint there.
          diffuseColor.rgb *= 1. - .25 * exp(-edge * 90.);
        }` : ''}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor + (patchy - .5) * .2 + soiled * .4, .05, 1.);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        #ifndef USE_BUMPMAP
        {
          float height = specks * .0011 + patchy * .004;
          vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), ax = cross(py, normal), ay = cross(normal, px);
          float area = dot(px, ax) * faceDirection;
          if (abs(area) > 1e-9) normal = normalize(abs(area) * normal - sign(area) * (dFdx(height) * ax + dFdy(height) * ay));
        }
        #endif`);
  };
  mat.customProgramCacheKey = () => `weather${Boolean(boxes)}${prevKey}`;
  mat.userData.weathered = true;
  mat.needsUpdate = true;
  return mat;
}

// Weathers every plain opaque surface under `root`. Textured, glazed, shiny and
// flat-shaded ones keep their own finish.
export function weatherAll(root) {
  const seen = new Set();
  root.traverse((o) => {
    const m = o.material;
    if (!m?.isMeshStandardMaterial || seen.has(m)) return;
    seen.add(m);
    if (m.isMeshPhysicalMaterial || (m.map && !m.userData.concrete) || m.userData.weathered || m.transparent || m.alphaTest || m.flatShading || m.emissiveMap) return;
    if (m.roughness < 0.4 || m.metalness > 0.5 || m.side === THREE.DoubleSide) return;
    const { type, parameters: p } = o.geometry;
    weather(m, { boxes: o.isInstancedMesh && type === 'BoxGeometry' && [p.width, p.height, p.depth] });
  });
  return seen.size;
}
