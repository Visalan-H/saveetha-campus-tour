import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MeshBuilder, ringSolid, fan, box } from './geometry.js';
import * as T from './textures.js';
import { concreteMaterial, groundShade, mesh, glowAtNight } from './materials.js';

export function buildDrum(D, H, tex, roof) {
  const arc = { th0: Math.PI / 2 - D.half, th1: Math.PI / 2 + D.half, cx: D.u, cz: D.v };
  const at = (r, th) => [D.u + r * Math.sin(th), D.v + r * Math.cos(th)];
  const white = new MeshBuilder();
  const spandrel = new MeshBuilder();
  const curtain = new MeshBuilder();
  const shop = new MeshBuilder();
  const clerestory = new MeshBuilder();
  const stone = new MeshBuilder();
  const soffit = new MeshBuilder();
  const accents = [new MeshBuilder(), new MeshBuilder(), new MeshBuilder(), new MeshBuilder()];
  // The entrance photograph shows two recessed rows of glazing beneath
  // one porch ceiling. The first projecting ledge covers both rows.
  const slab = D.ledge - .25;
  const transom = D.ground - .35;
  // Continue the paved portico at grade alongside the raised entrance.
  ringSolid({rIn:D.entryR,rOut:D.colR+.3,y0:0,y1:.025,faces:'to',...arc},stone);
  const crownTop = H + 0.8;
  const sp = 0.9;
  const band = (D.crown - D.ledge - 0.3 - 3 * sp) / 4;
  const floors = [1, 2, 3].map((k) => D.ledge + 0.3 + k * band + (k - 0.5) * sp);

  ringSolid({ rIn: D.entryR, rOut: D.r, y0: slab, y1: D.ledge + .3, faces: 'tb', ...arc }, white);
  // The porch photograph shows shallow cross beams under the overhang.
  // Keep them above head height and merge them into one draw call.
  for (let v = -15; v <= 15; v += 5) {
    const u0 = D.u + Math.sqrt(Math.max(0, D.entryR ** 2 - v ** 2));
    const u1 = D.u + Math.sqrt(Math.max(0, (D.colR + .6) ** 2 - v ** 2));
    box(soffit, u0, u1, slab - .18, slab, v - .11, v + .11);
  }
  for (const u of [D.u + D.entryR + 1.8, D.u + D.entryR + 4.2]) {
    const v = Math.sqrt(Math.max(0, (D.colR + .6) ** 2 - (u - D.u) ** 2));
    box(soffit, u - .11, u + .11, slab - .18, slab, -v, v);
  }
  // The mid-level ledge projects only a little beyond the column faces.
  ringSolid({ rIn: D.r - 0.1, rOut: D.colR + 0.7, y0: D.ledge - 0.25, y1: D.ledge + 0.3, faces: 'tbose', ...arc }, white);
  ringSolid({ rIn: D.r - 0.5, rOut: D.colR + 1.05, y0: D.crown, y1: crownTop - 0.3, faces: 'tbiose', ...arc }, white);
  ringSolid({ rIn: D.r - 0.5, rOut: D.colR + 1.2, y0: crownTop - 0.3, y1: crownTop, faces: 'tbiose', ...arc }, white);
  for (const y of floors) ringSolid({ rIn: D.r - 0.1, rOut: D.r + 0.22, y0: y - sp / 2, y1: y + sp / 2, faces: 'tbo', ...arc }, spandrel);
  // The lowest upper-floor band changes colour across the face, visible in
  // the official cover and the 2026 aerial. The upper bands stay pale.
  const accentY = floors[0] - sp / 2;
  for (let i = 0; i < accents.length; i++) {
    const th0 = arc.th0 + (arc.th1 - arc.th0) * i / accents.length;
    const th1 = arc.th0 + (arc.th1 - arc.th0) * (i + 1) / accents.length;
    ringSolid({ rOut: D.r + 0.23, y0: accentY, y1: accentY + 0.48, faces: 'o', ...arc, th0, th1 }, accents[i]);
  }

  const bands = [[D.ledge + 0.3, floors[0] - sp / 2], [floors[0] + sp / 2, floors[1] - sp / 2], [floors[1] + sp / 2, floors[2] - sp / 2], [floors[2] + sp / 2, D.crown]];
  for (const [floor, [y0, y1]] of bands.entries()) {
    const first = curtain.uv.length;
    ringSolid({ rOut: D.r, y0, y1, faces: 'o', su: 12, sv: y1 - y0, vOffset: y0, ...arc }, curtain);
    // Vary the drawn curtains by whole panes, keeping the mullions aligned.
    for (let i = first; i < curtain.uv.length; i += 2) curtain.uv[i] += floor * 3 / 8;
  }

  ringSolid({ rOut: D.entryR, y0: transom, y1: slab, faces: 'o', su: 12, sv: slab - transom, vOffset: transom, ...arc }, clerestory);
  ringSolid({ rIn: D.entryR - .12, rOut: D.entryR + .22, y0: transom - .06, y1: transom + .35, faces: 'tbo', ...arc }, white);
  // The shopfront stops either side of the open entrance doors.
  const doorway = Math.asin(3.3 / D.entryR);
  for (const [th0, th1] of [[arc.th0, Math.PI / 2 - doorway], [Math.PI / 2 + doorway, arc.th1]]) {
    ringSolid({ rOut: D.entryR, y0: 0.45, y1: transom, faces: 'o', su: 12, sv: transom - 0.45, vOffset: 0.45, ...arc, th0, th1 }, shop);
    ringSolid({ rIn: D.entryR - .05, rOut: D.entryR + .05, y0: 0, y1: .45, faces: 'ot', ...arc, th0, th1 }, stone);
  }

  for (const side of [-1, 1]) {
    const th = Math.PI / 2 + side * doorway;
    ringSolid({ ...arc, rIn: D.entryR - .05, rOut: D.entryR + .36,
      y0: transom, y1: slab, th0: th - .012, th1: th + .012, faces: 'ose' }, white);
  }
  const step = (arc.th1 - arc.th0 - 0.12) / (D.columns - 1);
  const colTh = Array.from({ length: D.columns }, (_, i) => arc.th0 + 0.06 + i * step);
  for (let i = 0; i + 1 < colTh.length; i++) {
    if (i === (D.columns - 2) / 2) continue;
    const th = (colTh[i] + colTh[i + 1]) / 2;
    const r = D.entryR + 0.16;
    const w = 0.29 / r;
    ringSolid({ cx:D.u, cz:D.v, rIn: r - 0.4, rOut: r + 0.4, y0: 0.45, y1: slab, th0: th - w, th1: th + w, faces: 'ose', segments: 1, su: 1, sv: 1 }, white);
  }

  const roofPts = [];
  const rr = D.r - 0.4;
  const cut = Math.acos(Math.max(-1, Math.min(1, (D.backU - D.u) / rr)));
  for (let k = 0; k <= 40; k++) {
    const phi = -cut + (2 * cut * k) / 40;
    roofPts.push([D.u + rr * Math.cos(phi), D.v + rr * Math.sin(phi)]);
  }
  fan(roof, roofPts, H);

  const grey = [];
  const maroon = [];
  const cylinder = (h, y0, th, list) => {
    const g = new THREE.CylinderGeometry(0.5, 0.5, h, 20, 1, true);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setY(i, (uv.getY(i) * h) / 4.8);
    const [u, v] = at(D.colR, th);
    g.translate(u, y0 + h / 2, v);
    list.push(g);
  };
  for (const th of colTh) {
    cylinder(D.ledge - 0.25, 0, th, maroon);
    cylinder(D.crown - D.ledge - 0.3, D.ledge + 0.3, th, grey);
  }

  const paint = (c, o = {}) => concreteMaterial(tex, c, { paint: true, roughness: 0.78, ...o });
  const cg = T.curtainGlass();
  // Lit from inside after dark: the curtains glow warm through the glass.
  const curtainMat = glowAtNight(groundShade(new THREE.MeshStandardMaterial({ map: cg.map, roughnessMap: cg.rm, roughness: .92, envMapIntensity: .36, emissiveMap: cg.map, emissive: '#ffc58a' })), 1.6);
  const glazing = T.porchGlass();
  const shopMat = new THREE.MeshStandardMaterial({
    map: glazing, roughness: .38, envMapIntensity: .23,
    transparent: true, opacity: .53, depthWrite: false,
  });
  const upperGlass = glowAtNight(new THREE.MeshStandardMaterial({ map: glazing, roughness: .48, envMapIntensity: .19, emissiveMap: glazing, emissive: '#ffd6a8' }), 1.4);
  const porcelain = paint('#f6f4ee', { bumpScale: .07 });
  porcelain.emissive.set('#635f58');
  const greyMat = new THREE.MeshStandardMaterial({ map: T.cladding(161), roughness: 1, metalness: 0 });
  const maroonMat = groundShade(new THREE.MeshStandardMaterial({ map: T.cladding(163, { base: [73, 51, 47], joint: 0.2, polish: true }), roughness: .72, metalness: 0 }));

  const meshes = [
    mesh(white.build(), porcelain, { name: 'drum-ledges' }),
    mesh(soffit.build(), paint('#e2ddd2'), { name: 'porch-soffit-beams' }),
    mesh(spandrel.build(), paint('#ddd0ca'), { name: 'drum-spandrels' }),
    mesh(curtain.build(), curtainMat, { name: 'drum-glass', cast: false }),
    mesh(clerestory.build(), upperGlass, { name: 'porch-upper-glass', cast: false }),
    mesh(shop.build(), shopMat, { name: 'drum-entrance', cast: false }),
    mesh(stone.build(), concreteMaterial(tex, '#b3a296', { roughness: 1 }), { name: 'drum-steps', cast: false }),
    mesh(mergeGeometries(grey), greyMat, { name: 'drum-columns' }),
    mesh(mergeGeometries(maroon), maroonMat, { name: 'drum-columns-base' }),
  ];
  const accentColors = ['#c97b53', '#94b8ad', '#a7c1a8', '#c2c6a0'];
  accents.forEach((builder, i) => meshes.push(mesh(builder.build(), paint(accentColors[i]), { name: 'drum-colour-band', cast: false })));
  [...grey, ...maroon].forEach((c) => c.dispose());

  const panels = [];
  for (let u = D.u + 3; u < D.u + 9.2; u += 2.05) {
    for (let v = -3.9; v <= 3.9; v += 1.3) panels.push({ x: u, y: H + 0.32, z: D.v + v, yaw: 0 });
  }
  return { meshes, panels };
}
