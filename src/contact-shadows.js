import * as THREE from 'three';
import { renderOnGround } from './terrain.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

// Contact shading at half size. Each pixel looks in its own direction, so the
// result is grainy until SOFT_CONTACT averages a 4 by 4 tile of the same surface.
function contactPass(depth, projection, resolution) {
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, format: THREE.RGFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
  const quad = new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms: { depth, projection, resolution },
    depthTest: false,
    depthWrite: false,
    vertexShader: `
      varying vec2 coord;
      void main() {
        coord = uv;
        gl_Position = vec4(position.xy, 0., 1.);
      }
    `,
    fragmentShader: `
      varying vec2 coord;
      uniform sampler2D depth;
      uniform mat4 projection;
      uniform vec2 resolution;

      vec3 viewPosition(vec2 uv) {
        float z = texture2D(depth, uv).r * 2. - 1.;
        float d = projection[3][2] / (z + projection[2][2]);
        return vec3((uv * 2. - 1.) * d / vec2(projection[0][0], projection[1][1]), -d);
      }

      float contact(vec3 p, vec3 normal) {
        // A short spiral in screen space covers chair legs at eye level and
        // roof edges from above. Reject distant surfaces across silhouettes.
        float radius = clamp(-p.z * .075, .38, 2.5);
        float pixels = min(48., radius * resolution.y * projection[1][1] / (-2. * p.z));
        // Sixteen turns in a 4 by 4 tile, so the blur averages one full set.
        ivec2 cell = ivec2(gl_FragCoord.xy) & 3;
        int order = ((cell.x ^ cell.y) & 1) * 8 + (cell.y & 1) * 4 + (((cell.x ^ cell.y) >> 1) & 1) * 2 + ((cell.y >> 1) & 1);
        float angle = 6.283185 * float(order) / 16.;
        vec2 direction = vec2(cos(angle), sin(angle));
        float occlusion = 0.;
        for (int i = 0; i < 12; i++) {
          float t = (float(i) + .5) / 12.;
          vec2 uv = coord + direction * (1. + t*t*pixels) / resolution;
          vec3 delta = viewPosition(uv) - p;
          float dist = max(length(delta), .0001);
          float facing = max(0., dot(normal, delta) / dist - .075);
          occlusion += facing * (1. - smoothstep(radius*.25, radius, dist));
          direction = mat2(-.73737, .67549, -.67549, -.73737) * direction;
        }
        return min(.56, occlusion * .17) * (1. - smoothstep(45., 125., -p.z));
      }

      void main() {
        vec3 p = viewPosition(coord);
        if (-p.z >= 125.) {
          gl_FragColor = vec4(0., min(-p.z, 60000.), 0., 1.);
          return;
        }
        // The nearer neighbour on each side gives a clean slope at silhouettes.
        vec2 px = 1. / resolution;
        vec3 l = viewPosition(coord - vec2(px.x, 0.)), r = viewPosition(coord + vec2(px.x, 0.));
        vec3 d = viewPosition(coord - vec2(0., px.y)), u = viewPosition(coord + vec2(0., px.y));
        vec3 dx = abs(l.z - p.z) < abs(r.z - p.z) ? p - l : r - p, dy = abs(d.z - p.z) < abs(u.z - p.z) ? p - d : u - p;
        gl_FragColor = vec4(contact(p, normalize(cross(dx, dy))), -p.z, 0., 1.);
      }
    `,
  }));
  return {
    target, material: quad.material,
    render(renderer, size) {
      target.setSize(Math.ceil(size.x / 2), Math.ceil(size.y / 2));
      renderer.setRenderTarget(target);
      quad.render(renderer);
    },
  };
}

const SOFT_CONTACT = `
      uniform sampler2D shade;
      float softContact(float z) {
        vec2 texel = 1. / vec2(textureSize(shade, 0)), corner = floor(coord / texel - .5) - 1.;
        float sum = 0., total = 0.;
        for (int i = 0; i < 16; i++) {
          vec2 s = texture2D(shade, (corner + vec2(i & 3, i >> 2) + .5) * texel).rg;
          float w = max(0., 1. - abs(s.g - z) / (.02 * z + .02)) + .0001;
          sum += s.r * w;
          total += w;
        }
        return sum / total;
      }
`;

// Reuse the colour pass depth. A second campus render is too costly for a
// laptop, and the low and mobile presets keep the direct rendering path.
export function campusRenderer(renderer, scene, camera, enabled) {
  let on = false, shaded = null, look = [null], close = true;
  const render = () => (on ? shaded() : renderOnGround(renderer, scene, camera));
  render.setLook = (...next) => {
    look = next;
    shaded?.setLook(...next);
  };
  render.setContact = (next) => {
    close = next;
    shaded?.setContact(next);
  };
  render.passes = () => shaded?.passes() ?? [];
  // Gets the shaded path ready and lists one mesh for each of its steps, to compile ahead.
  render.prepare = () => {
    shaded ??= shadedRenderer(renderer, scene, camera);
    shaded.setLook(...look);
    shaded.setContact(close);
    return shaded.steps();
  };
  // Draws with contact shading from now on.
  render.shade = () => {
    render.prepare();
    on = true;
    // The steps of one picture count together.
    renderer.info.autoReset = false;
  };
  if (enabled) render.shade();
  return render;
}

// three.js counts the attributes of a shape towards its shader. A full screen quad has these two.
let sheet = null;
const stepMeshes = (materials) => materials.map((material, i) => {
  const mesh = new THREE.Mesh(sheet ??= new THREE.PlaneGeometry().deleteAttribute('normal'), material);
  // The last step draws to the screen.
  mesh.userData.pass = i === materials.length - 1 ? 'screen' : 'target';
  return mesh;
});

function shadedRenderer(renderer, scene, camera) {
  const size = new THREE.Vector2();
  const target = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    depthTexture: new THREE.DepthTexture(1, 1),
    samples: 2,
  });
  const uniforms = {
    image: { value: target.texture },
    depth: { value: target.depthTexture },
    projection: { value: camera.projectionMatrix },
    resolution: { value: size },
    shade: { value: null },
    shaded: { value: true },
    saturation: { value: 1 },
    contrast: { value: 1 },
  };
  const contact = contactPass(uniforms.depth, uniforms.projection, uniforms.resolution);
  uniforms.shade.value = contact.target.texture;
  const composite = new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader: `
      varying vec2 coord;
      void main() {
        coord = uv;
        gl_Position = vec4(position.xy, 0., 1.);
      }
    `,
    fragmentShader: `
      varying vec2 coord;
      uniform sampler2D image, depth;
      uniform mat4 projection;
      uniform vec2 resolution;
      uniform float saturation, contrast;
      uniform bool shaded;

      vec3 viewPosition(vec2 uv) {
        float z = texture2D(depth, uv).r * 2. - 1.;
        float d = projection[3][2] / (z + projection[2][2]);
        return vec3((uv * 2. - 1.) * d / vec2(projection[0][0], projection[1][1]), -d);
      }

      ${SOFT_CONTACT}
      void main() {
        vec3 p = viewPosition(coord);
        vec3 light = texture2D(image, coord).rgb;
        if (shaded && -p.z < 125.) light *= 1. - softContact(-p.z);
        gl_FragColor = vec4(light, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        vec3 c = gl_FragColor.rgb;
        c = mix(vec3(dot(c, vec3(.2126, .7152, .0722))), c, saturation);
        c = (c - .5) * contrast + .5;
        // A lens darkens the corners a little, and a sensor adds fine grain.
        vec2 q = coord - .5;
        c *= 1. - .16 * dot(q, q) * 1.6;
        c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) * .014;
        gl_FragColor.rgb = clamp(c, 0., 1.);
      }
    `,
  }));
  let photo = null, graded = false, close = true;
  const render = () => {
    renderer.info.reset();
    if (graded) return photo.render();
    renderer.getDrawingBufferSize(size);
    target.setSize(size.x, size.y);
    renderer.setRenderTarget(target);
    renderOnGround(renderer, scene, camera);
    if (close) contact.render(renderer, size);
    renderer.setRenderTarget(null);
    composite.render(renderer);
  };
  // Day has no post settings and keeps the plain path above, with a light grade.
  render.setLook = (post, { saturation = 1, contrast = 1 } = {}) => {
    graded = Boolean(post);
    uniforms.saturation.value = saturation;
    uniforms.contrast.value = contrast;
    if (!post) return;
    photo ??= photographic(renderer, scene, camera);
    photo.setLook(post);
    photo.setContact(close);
  };
  // Lighter levels skip the shading passes but keep the same targets, so the graphics chip
  // has no new shaders to prepare when the level changes.
  render.setContact = (on) => {
    close = uniforms.shaded.value = on;
    photo?.setContact(on);
  };
  render.steps = () => [...stepMeshes([contact.material, composite.material]), ...(graded ? render.passes() : [])];
  // One mesh for each step that only golden hour and night draw, to compile ahead.
  render.passes = () => (photo ??= photographic(renderer, scene, camera)).passes();
  return render;
}

// Golden hour and night on the high tier: a multisampled HDR scene, contact
// shading, bloom from bright lamps and sky, then a colour grade.
function photographic(renderer, scene, camera) {
  const size = new THREE.Vector2();
  const target = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    depthTexture: new THREE.DepthTexture(1, 1),
    samples: 4,
  });
  const hdr = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.12, 0.5, 1.6);
  const uniforms = {
    image: { value: target.texture },
    depth: { value: target.depthTexture },
    projection: { value: camera.projectionMatrix },
    resolution: { value: size },
    shade: { value: null },
    strength: { value: 1 },
    shaded: { value: true },
    cap: { value: 32 },
  };
  const contact = contactPass(uniforms.depth, uniforms.projection, uniforms.resolution);
  uniforms.shade.value = contact.target.texture;
  const composite = new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader: `
      varying vec2 coord;
      void main() {
        coord = uv;
        gl_Position = vec4(position.xy, 0., 1.);
      }
    `,
    fragmentShader: `
      varying vec2 coord;
      uniform sampler2D image, depth;
      uniform mat4 projection;
      uniform vec2 resolution;
      uniform float strength, cap;
      uniform bool shaded;

      vec3 viewPosition(vec2 uv) {
        float z = texture2D(depth, uv).r * 2. - 1.;
        float d = projection[3][2] / (z + projection[2][2]);
        return vec3((uv * 2. - 1.) * d / vec2(projection[0][0], projection[1][1]), -d);
      }

      // Cavity: neighbours that fall away behind the surface mark a convex
      // edge, neighbours in front mark a crease. Lifting the first and
      // darkening the second makes hard box edges read as slightly rounded.
      float cavity(vec3 p, vec3 n) {
        vec2 px = 1.5 / resolution;
        vec3 l = viewPosition(coord - vec2(px.x, 0.)), r = viewPosition(coord + vec2(px.x, 0.));
        vec3 d = viewPosition(coord - vec2(0., px.y)), u = viewPosition(coord + vec2(0., px.y));
        float tol = .03 * -p.z;
        float k = 0.;
        if (abs(l.z - p.z) < tol && abs(r.z - p.z) < tol) k += dot((l + r) * .5 - p, n);
        if (abs(d.z - p.z) < tol && abs(u.z - p.z) < tol) k += dot((d + u) * .5 - p, n);
        float footprint = -p.z * 3. / (resolution.y * projection[1][1]);
        // Depth precision leaves small false responses on flat faces; only
        // a clear fold counts as an edge.
        float c = clamp(k / footprint, -1., 1.);
        return sign(c) * smoothstep(.35, .9, abs(c));
      }

      ${SOFT_CONTACT}
      void main() {
        vec3 p = viewPosition(coord);
        vec3 n = normalize(cross(dFdx(p), dFdy(p)));
        vec3 light = texture2D(image, coord).rgb;
        if (shaded && -p.z < 125.) {
          light *= 1. - softContact(-p.z) * strength;
          float c = -p.z >= 90. ? 0. : cavity(p, n) * (1. - smoothstep(30., 90., -p.z));
          light *= 1. + .22 * max(-c, 0.) - .18 * max(c, 0.);
        }
        // Cap the sun disc so its bloom stays a glow instead of a white-out.
        gl_FragColor = vec4(min(light, vec3(cap)), 1.);
      }
    `,
  }));
  const graded = {
    image: { value: hdr.texture },
    tint: { value: new THREE.Vector3(1, 1, 1) },
    lift: { value: new THREE.Vector3() },
    saturation: { value: 1 },
    contrast: { value: 1 },
    vignette: { value: 0 },
    grain: { value: 0 },
    time: { value: 0 },
  };
  const grade = new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms: graded,
    depthTest: false,
    depthWrite: false,
    vertexShader: `
      varying vec2 coord;
      void main() {
        coord = uv;
        gl_Position = vec4(position.xy, 0., 1.);
      }
    `,
    fragmentShader: `
      varying vec2 coord;
      uniform sampler2D image;
      uniform vec3 tint, lift;
      uniform float saturation, contrast, vignette, grain, time;
      void main() {
        // White balance in scene light, then the camera curve, then the grade.
        gl_FragColor = vec4(texture2D(image, coord).rgb * tint, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        vec3 c = gl_FragColor.rgb;
        c = mix(vec3(dot(c, vec3(.2126, .7152, .0722))), c, saturation);
        c = (c - .5) * contrast + .5;
        c += lift * (1. - c);
        vec2 q = coord - .5;
        c *= 1. - vignette * dot(q, q) * 1.6;
        c += (fract(sin(dot(gl_FragCoord.xy + time, vec2(12.9898, 78.233))) * 43758.5453) - .5) * grain;
        gl_FragColor = vec4(clamp(c, 0., 1.), 1.);
      }
    `,
  }));
  const render = () => {
    renderer.getDrawingBufferSize(size);
    if (size.x !== hdr.width || size.y !== hdr.height) {
      target.setSize(size.x, size.y);
      hdr.setSize(size.x, size.y);
      bloom.setSize(size.x, size.y);
    }
    renderer.setRenderTarget(target);
    renderOnGround(renderer, scene, camera);
    if (uniforms.shaded.value) contact.render(renderer, size);
    renderer.setRenderTarget(hdr);
    composite.render(renderer);
    if (bloom.strength > 0) bloom.render(renderer, null, hdr, 0, false);
    graded.time.value = (graded.time.value + 1.618) % 1000;
    renderer.setRenderTarget(null);
    grade.render(renderer);
  };
  const setLook = (look) => {
    uniforms.strength.value = look.ao;
    uniforms.cap.value = look.cap;
    [bloom.strength, bloom.radius, bloom.threshold] = look.bloom;
    graded.tint.value.fromArray(look.tint);
    graded.lift.value.fromArray(look.lift);
    graded.saturation.value = look.saturation;
    graded.contrast.value = look.contrast;
    graded.vignette.value = look.vignette;
    graded.grain.value = look.grain;
  };
  const passes = () => stepMeshes([contact.material, composite.material, bloom.materialHighPassFilter, ...bloom.separableBlurMaterials, bloom.compositeMaterial, bloom.blendMaterial, grade.material]);
  return { render, setLook, passes, setContact: (on) => { uniforms.shaded.value = on; } };
}
