import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MeshBuilder, ringSolid, cap, prism, rect } from './geometry.js';
import { BLOCK, COLLEGE_ENTRY, headOutline } from './site.js';
import * as T from './textures.js';
import { rng } from './rng.js';
import { clearGlass } from './loft.js';
import { concreteMaterial, groundShade, mesh, glowAtNight, finishAfterDay, NIGHT } from './materials.js';

// Sunlit paving throws light up on the outer porch ceiling. It fades towards the
// glass, and every surface that faces down shows the change.
function porchLight(mat, D, F = BLOCK.face) {
  const before = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, renderer) => {
    before(sh, renderer);
    sh.vertexShader = 'varying vec2 vPorch;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vPorch = vec2(length(position.xz - vec2(${D.u.toFixed(2)}, ${D.v.toFixed(2)})), position.y < ${(D.ledge + .4).toFixed(2)} ? max(0., -normal.y) : 0.);`);
    sh.fragmentShader = 'varying vec2 vPorch;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', `
      float bounce = smoothstep(${D.entryR.toFixed(2)}, ${(F.u + F.colR - D.u + 1).toFixed(2)}, vPorch.x);
      outgoingLight *= mix(vec3(1.), mix(vec3(.62, .62, .63), vec3(1.02, 1.07, 1.2), bounce), vPorch.y);
      #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => key + 'porch';
}

// From out in the sun the lobby looks dim behind its glass (ALlQaSZVbis, 0:01). The shade
// lifts as the visitor comes near, like eyes that adjust, and it is gone after dark.
function lobbyShade(arc, height) {
  const builder = new MeshBuilder();
  ringSolid({ ...arc, rOut: BLOCK.drum.entryR - .07, y0: .45, y1: height, faces: 'o' }, builder);
  const shade = mesh(builder.build(), new THREE.MeshBasicMaterial({ color: '#141a18', transparent: true, depthWrite: false }), { name: 'lobby-shade', cast: false, receive: false });
  shade.renderOrder = -1;
  liftShade(shade);
  return shade;
}

export function liftShade(shade) {
  const eye = new THREE.Vector3(), { u, v, entryR } = BLOCK.drum;
  shade.onBeforeRender = (renderer, scene, camera) => {
    shade.worldToLocal(eye.setFromMatrixPosition(camera.matrixWorld));
    const away = Math.hypot(eye.x - u, eye.z - v) - entryR;
    shade.material.opacity = .68 * THREE.MathUtils.smoothstep(away, 2, 9) * (1 - NIGHT.value);
  };
}

// Column centres along the glass front. The photos show seven.
export function frontColumns() {
  const f = BLOCK.face, half = f.half - .015;
  return Array.from({ length: f.columns }, (_, i) => {
    const phi = half * (2 * i / (f.columns - 1) - 1);
    return [f.u + f.colR * Math.cos(phi), f.v + f.colR * Math.sin(phi)];
  });
}

// The notches make the footprint concave. A centre fan would cross the side walls.
function frontSlab(builder, radius, height, down = false) {
  const outline = headOutline(radius);
  const points = outline.map(([u, v]) => new THREE.Vector2(u, v));
  for (const triangle of THREE.ShapeUtils.triangulateShape(points, [])) {
    cap(builder, triangle.map((i) => outline[i]), height, { down });
  }
}

// Clean white paint for walls and ceilings that the porch roof keeps dry (104623).
export function porchPaint() {
  const mat = new THREE.MeshStandardMaterial({ color: '#e9e7e2', roughness: .62, emissive: '#4c4b49' });
  mat.userData.weathered = true;
  porchLight(mat, BLOCK.drum);
  return mat;
}

// Polished slabs under the porch roof, with an ochre field stepping round the foot of the
// entrance steps (104623, 30 to 40 s). Slab size and the width of the ochre are estimates.
function porchFloor(quality) {
  const f = BLOCK.face, r = f.colR + .55, half = 19.4, u0 = BLOCK.head.notch[0], u1 = f.u + r, tile = .6;
  const px = quality.tier === 'low' ? 24 : 48, canvas = T.makeCanvas(Math.round((u1 - u0) * px), Math.round(half * 2 * px)), ctx = canvas.getContext('2d'), n = rng(977);
  const { originU, outerEnd, stepLeft, stepRight } = COLLEGE_ENTRY, foot = originU + outerEnd;
  for (let v = -half; v < half; v += tile) for (let u = u0; u < u1; u += tile) {
    // The field is narrow by the ramp and widens past the far end of the steps.
    const wide = .5 + 1.5 * THREE.MathUtils.smoothstep(-v, stepLeft, stepRight), aside = Math.max(0, -stepRight - v, v + stepLeft);
    const ochre = Math.hypot(Math.max(0, u + tile / 2 - foot), aside) < wide, k = .97 + n() * .05;
    ctx.fillStyle = `rgb(${(ochre ? [176, 139, 92] : [190, 184, 172]).map((c) => Math.round(c * k)).join(' ')})`;
    ctx.fillRect((u - u0) * px, (v + half) * px, tile * px + 1, tile * px + 1);
  }
  ctx.fillStyle = 'rgb(120 108 92 / .22)';
  for (let v = 0; v < half * 2; v += tile) ctx.fillRect(0, v * px, canvas.width, 1);
  for (let u = 0; u < u1 - u0; u += tile) ctx.fillRect(u * px, 0, 1, canvas.height);
  const map = T.canvasTexture(canvas, { repeat: false, aniso: quality.aniso });
  const shape = new THREE.Shape([[u0, -half], [u0, half]].map(([u, v]) => new THREE.Vector2(u, -v)));
  const end = Math.asin(half / r);
  for (let i = 0; i <= 24; i++) {
    const phi = end * (1 - i / 12);
    shape.lineTo(f.u + r * Math.cos(phi), -(f.v + r * Math.sin(phi)));
  }
  const g = new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2).translate(0, .06, 0), p = g.attributes.position;
  g.setAttribute('uv', new THREE.Float32BufferAttribute(Array.from({ length: p.count }, (_, i) => [(p.getX(i) - u0) / (u1 - u0), 1 - (p.getZ(i) + half) / (half * 2)]).flat(), 2));
  const mat = new THREE.MeshStandardMaterial({ map, roughness: .5, emissive: '#5e5a52', emissiveIntensity: .3 });
  mat.userData.weathered = true;
  return mesh(g, mat, { name: 'porch-floor', cast: false });
}

// D is the recessed ground-floor glass. The floors above follow BLOCK.face.
export function buildDrum(D, H, tex, roof, quality) {
  const F = BLOCK.face;
  const face = { th0: Math.PI / 2 - F.half, th1: Math.PI / 2 + F.half, cx: F.u, cz: F.v };
  const arc = { th0: Math.PI / 2 - D.half, th1: Math.PI / 2 + D.half, cx: D.u, cz: D.v };
  const white = new MeshBuilder(), dry = new MeshBuilder();
  const spandrel = new MeshBuilder();
  const curtain = new MeshBuilder();
  const shop = new MeshBuilder();
  const clerestory = new MeshBuilder();
  const stone = new MeshBuilder();
  const soffit = new MeshBuilder();
  const blinds = new MeshBuilder();
  // The entrance photograph shows two recessed rows of glazing beneath
  // one porch ceiling. The first projecting ledge covers both rows.
  const slab = D.ledge - .25;
  const transom = D.ground - .35;
  const crownTop = H + 0.8;
  const upperTop = D.upper + .35;

  frontSlab(dry, F.colR + .3, slab, true);
  ringSolid({ rIn: F.r, rOut: F.colR + 1.2, y0: slab, y1: D.crown, faces: 'se', ...face }, white);
  // Deep white beams fan out from the glass to the columns, crossed by one curved beam
  // (104606, 104623 at 33 to 39 s). Their depth is an estimate.
  const deep = .42;
  for (const [i, [u, v]] of frontColumns().entries()) {
    const k = i - (F.columns - 1) / 2, a = k * .48, from = Math.abs(k) === 3 ? [BLOCK.head.notch[0], Math.sign(k) * BLOCK.head.notch[1]] : [D.u + D.entryR * Math.cos(a), D.v + D.entryR * Math.sin(a)];
    const du = u - from[0], dv = v - from[1], length = Math.hypot(du, dv), c = du / length, s = dv / length;
    const beam = rect(0, length, -.17, .17).map(([x, z]) => [from[0] + x * c - z * s, from[1] + x * s + z * c]);
    prism(soffit, beam, slab - deep, slab);
    cap(soffit, beam, slab - deep, { down: true });
  }
  const cross = Math.asin(18.4 / (F.colR - 3.2));
  ringSolid({ rIn: F.colR - 3.35, rOut: F.colR - 3.05, y0: slab - deep, y1: slab, faces: 'bio', cx: F.u, cz: F.v, th0: Math.PI / 2 - cross, th1: Math.PI / 2 + cross }, soffit);
  // Each ledge is a thin white lip over a beige band set back between the columns.
  ringSolid({ rIn: F.r - .1, rOut: F.colR + .62, y0: D.ledge + .1, y1: D.ledge + .3, faces: 'tbose', ...face }, white);
  ringSolid({ rIn: F.r - .1, rOut: F.colR + .3, y0: slab, y1: D.ledge + .1, faces: 'ose', ...face }, spandrel);
  ringSolid({ rIn: F.r - .1, rOut: F.colR + .75, y0: D.upper, y1: upperTop, faces: 'tbose', ...face }, white);
  ringSolid({ rIn: F.r - .1, rOut: F.colR + .1, y0: D.upper - .65, y1: D.upper, faces: 'bose', ...face }, spandrel);
  ringSolid({ rIn: F.r - 0.5, rOut: F.colR + 1.05, y0: D.crown, y1: crownTop - 0.3, faces: 'tbiose', ...face }, white);
  ringSolid({ rIn: F.r - 0.5, rOut: F.colR + 1.2, y0: crownTop - 0.3, y1: crownTop, faces: 'tbiose', ...face }, white);
  for (const [y0, y1] of D.spandrels) ringSolid({ rIn: F.r - 0.1, rOut: F.r + 0.34, y0, y1, faces: 'tbo', ...face }, spandrel);
  // The lowest upper-floor band changes colour across the face, visible in
  // the official cover and the 2026 aerial, one colour to a bay from the canteen side.
  // The upper bands stay pale.
  const [low] = D.spandrels, accents = [['#8b9455', [2]], ['#4fa38f', [3, 4]], ['#d97a45', [5]]].map(([colour, bays]) => {
    const builder = new MeshBuilder(), bay = (face.th1 - face.th0) / (F.columns - 1);
    for (const i of bays) ringSolid({ rOut: F.r + .35, y0: low[0], y1: low[0] + .4, faces: 'o', ...face, th0: face.th0 + i * bay, th1: face.th0 + (i + 1) * bay }, builder);
    return [colour, builder];
  });

  const edges = [upperTop, ...D.spandrels.flat(), D.crown];
  const rows = [[D.ledge + .3, D.upper - .65, blinds], ...[0, 2, 4, 6].map((i) => [edges[i], edges[i + 1], i ? blinds : curtain])];
  for (const [floor, [y0, y1, builder]] of rows.entries()) {
    const first = builder.uv.length;
    ringSolid({ rOut: F.r, y0, y1, faces: 'o', su: 12, sv: y1 - y0, vOffset: y0, ...face }, builder);
    // Vary the drawn curtains by whole panes, keeping the mullions aligned.
    for (let i = first; i < builder.uv.length; i += 2) builder.uv[i] += floor * 3 / 8;
  }

  ringSolid({ rOut: D.entryR, y0: transom, y1: slab, faces: 'o', su: 12, sv: slab - transom, vOffset: transom, ...arc }, clerestory);
  ringSolid({ rIn: D.entryR - .12, rOut: D.entryR + .22, y0: transom - .06, y1: transom + .35, faces: 'tbo', ...arc }, dry);
  // The shopfront stops either side of the open entrance doors.
  const doorway = Math.asin(3.3 / D.entryR);
  for (const [th0, th1] of [[arc.th0, Math.PI / 2 - doorway], [Math.PI / 2 + doorway, arc.th1]]) {
    ringSolid({ rOut: D.entryR, y0: 0.45, y1: transom, faces: 'o', su: 12, sv: transom - 0.45, vOffset: 0.45, ...arc, th0, th1 }, shop);
    ringSolid({ rIn: D.entryR - .05, rOut: D.entryR + .05, y0: 0, y1: .45, faces: 'ot', ...arc, th0, th1 }, stone);
  }

  for (const side of [-1, 1]) {
    const th = Math.PI / 2 + side * doorway;
    ringSolid({ ...arc, rIn: D.entryR - .05, rOut: D.entryR + .36,
      y0: transom, y1: slab, th0: th - .012, th1: th + .012, faces: 'ose' }, dry);
  }
  // White piers between the shopfront panes, clear of the doorway.
  const piers = 7, step = (arc.th1 - arc.th0 - 0.12) / piers;
  for (let i = 0; i < piers; i++) {
    if (i === (piers - 1) / 2) continue;
    const th = arc.th0 + 0.06 + (i + .5) * step;
    const r = D.entryR + 0.16;
    const w = 0.29 / r;
    ringSolid({ cx:D.u, cz:D.v, rIn: r - 0.4, rOut: r + 0.4, y0: 0.45, y1: slab, th0: th - w, th1: th + w, faces: 'ose', segments: 1, su: 1, sv: 1 }, dry);
  }

  // Slim aluminium posts and one rail divide both rows of porch glazing.
  const frame = new MeshBuilder(), post = 0.025 / D.entryR, span = 1.5 / D.entryR;
  for (let th = arc.th0 + span / 2; th < arc.th1; th += span) {
    const door = Math.abs(th - Math.PI / 2) < doorway + post;
    ringSolid({ ...arc, rIn: D.entryR - .05, rOut: D.entryR + .045, y0: door ? transom : 0.45, y1: slab, th0: th - post, th1: th + post, faces: 'ose', segments: 1 }, frame);
  }
  for (const [th0, th1] of [[arc.th0, Math.PI / 2 - doorway], [Math.PI / 2 + doorway, arc.th1]]) {
    for (const y of [0.45, 2.55]) ringSolid({ ...arc, rIn: D.entryR - .04, rOut: D.entryR + .035, y0: y, y1: y + .05, th0, th1, faces: 'tbo' }, frame);
  }

  frontSlab(roof, F.r - 0.4, H);

  const grey = [];
  const maroon = [];
  const cylinder = (h, y0, [u, v], list) => {
    const g = new THREE.CylinderGeometry(0.5, 0.5, h, 40, 1, true);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setY(i, (uv.getY(i) * h) / 4.8);
    g.translate(u, y0 + h / 2, v);
    list.push(g);
  };
  for (const spot of frontColumns()) {
    cylinder(D.upper, 0, spot, maroon);
    cylinder(D.crown - .45 - upperTop, upperTop, spot, grey);
    cylinder(.45, D.crown - .45, spot, maroon);
  }

  const paint = (c, o = {}) => concreteMaterial(tex, c, { paint: true, roughness: 0.78, ...o });
  const cg = T.curtainGlass();
  // Lit from inside after dark: the curtains glow warm through the glass.
  const [curtainMat, blindMat] = [[{ map: cg.map, normalMap: cg.relief }, 1.6], [{ map: T.blindGlass() }, .55]].map(([cloth, glow]) => {
    const mat = glowAtNight(groundShade(new THREE.MeshPhysicalMaterial({
      ...cloth, roughness: .95, clearcoat: 1, clearcoatRoughness: .02,
      clearcoatNormalMap: cg.tilt, envMapIntensity: .8,
    })), glow);
    finishAfterDay(mat, { emissiveMap: cloth.map, emissive: '#ffc58a' });
    return mat;
  });
  const glazing = T.porchGlass();
  const shopMat = clearGlass({ color: '#25312e', opacity: .4 });
  const upperGlass = glowAtNight(new THREE.MeshPhysicalMaterial({ map: glazing, roughness: .6, clearcoat: 1, clearcoatRoughness: .03, envMapIntensity: .8 }), 1.4);
  finishAfterDay(upperGlass, { emissiveMap: glazing, emissive: '#ffd6a8' });
  const porcelain = paint('#f6f4ee', { bumpScale: .07 });
  porcelain.emissive.set('#635f58');
  porchLight(porcelain, D);
  const sheltered = porchPaint();
  const greyMat = new THREE.MeshPhysicalMaterial({ map: T.cladding(161), roughness: .55, clearcoat: .35, clearcoatRoughness: .3 });
  const maroonMat = groundShade(new THREE.MeshPhysicalMaterial({ map: T.cladding(163, { base: [74, 42, 37], joint: 1 / 3, polish: true }), roughness: .5, clearcoat: 1, clearcoatRoughness: .09 }));

  const meshes = [
    mesh(white.build(), porcelain, { name: 'drum-ledges' }),
    mesh(dry.build(), sheltered, { name: 'porch-white' }),
    mesh(soffit.build(), sheltered, { name: 'porch-soffit-beams' }),
    porchFloor(quality),
    mesh(spandrel.build(), paint('#ddd0ca'), { name: 'drum-spandrels' }),
    mesh(curtain.build(), curtainMat, { name: 'drum-glass', cast: false }),
    mesh(blinds.build(), blindMat, { name: 'drum-blinds', cast: false }),
    mesh(clerestory.build(), upperGlass, { name: 'porch-upper-glass', cast: false }),
    lobbyShade(arc, transom),
    mesh(shop.build(), shopMat, { name: 'drum-entrance', cast: false }),
    mesh(frame.build(), new THREE.MeshStandardMaterial({ color: '#a4a9aa', roughness: .42, metalness: .5 }), { name: 'porch-frames', cast: false }),
    mesh(stone.build(), concreteMaterial(tex, '#b3a296', { roughness: 1 }), { name: 'drum-steps', cast: false }),
    mesh(mergeGeometries(grey), greyMat, { name: 'drum-columns' }),
    mesh(mergeGeometries(maroon), maroonMat, { name: 'drum-columns-base' }),
  ];
  for (const [colour, builder] of accents) meshes.push(mesh(builder.build(), paint(colour), { name: 'drum-colour-band', cast: false }));
  [...grey, ...maroon].forEach((c) => c.dispose());

  const panels = [];
  for (let u = D.u + 5; u < D.u + 11.2; u += 2.05) {
    for (let v = -3.9; v <= 3.9; v += 1.3) panels.push({ x: u, y: H + 0.32, z: D.v + v, yaw: 0 });
  }
  return { meshes, panels };
}
