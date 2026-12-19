import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

// Reuse the colour pass depth. A second campus render is too costly for a
// laptop, and the low and mobile presets keep the direct rendering path.
// The detail path is a small photographic pipeline: multisampled HDR scene,
// contact shading, bloom from bright lamps and sky, then a colour grade.
export function campusRenderer(renderer, scene, camera, enabled) {
  if (!enabled) {
    const render = () => renderer.render(scene, camera);
    render.setLook = () => {};
    return render;
  }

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
    strength: { value: 1 },
  };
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
      uniform float strength;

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
        float angle = 6.283185 * fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711,.00584))));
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

      void main() {
        vec3 p = viewPosition(coord);
        vec3 n = normalize(cross(dFdx(p), dFdy(p)));
        vec3 light = texture2D(image, coord).rgb;
        if (-p.z < 125.) {
          light *= 1. - contact(p, n) * strength;
          float c = cavity(p, n) * (1. - smoothstep(30., 90., -p.z));
          light *= 1. + .22 * max(-c, 0.) - .18 * max(c, 0.);
        }
        // Cap the sun disc so its bloom stays a glow instead of a white-out.
        gl_FragColor = vec4(min(light, vec3(32.)), 1.);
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
  renderer.info.autoReset = false;
  const render = () => {
    renderer.info.reset();
    renderer.getDrawingBufferSize(size);
    if (size.x !== hdr.width || size.y !== hdr.height) {
      target.setSize(size.x, size.y);
      hdr.setSize(size.x, size.y);
      bloom.setSize(size.x, size.y);
    }
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(hdr);
    composite.render(renderer);
    if (bloom.strength > 0) bloom.render(renderer, null, hdr, 0, false);
    graded.time.value = (graded.time.value + 1.618) % 1000;
    renderer.setRenderTarget(null);
    grade.render(renderer);
  };
  render.setLook = (look) => {
    uniforms.strength.value = look.ao;
    [bloom.strength, bloom.radius, bloom.threshold] = look.bloom;
    graded.tint.value.fromArray(look.tint);
    graded.lift.value.fromArray(look.lift);
    graded.saturation.value = look.saturation;
    graded.contrast.value = look.contrast;
    graded.vignette.value = look.vignette;
    graded.grain.value = look.grain;
  };
  return render;
}
