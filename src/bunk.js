import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { coachMeshes } from './coach.js';

// Dimensions and positions are estimates from the 2022 and May 2026 views.
export const BUNK = { booth: { x: 72.8, z: -92, w: 4, d: 4 }, canopy: { x: 83, z: -96, angle: -.61 } };

export function buildBunk(scene, obbs, q = { tier: 'high' }) {
  const boxes = [], roofs = [];
  function box(x, y, z, w, h, d, color, angle = 0) {
    const m = new THREE.Matrix4().makeRotationY(angle).scale(new THREE.Vector3(w, h, d)).setPosition(x, y, z);
    boxes.push([m, color]);
  }
  function solid(x, z, w, d, angle = 0) {
    obbs.push({ x, z, hu: w / 2, hv: d / 2, ux: Math.cos(angle), uz: -Math.sin(angle) });
  }
  function line(x1, z1, x2, z2, y, w, h, color) {
    const dx = x2 - x1, dz = z2 - z1, length = Math.hypot(dx, dz), angle = -Math.atan2(dz, dx);
    box((x1+x2)/2, y, (z1+z2)/2, length, h, w, color, angle);
  }
  // A hipped roof has a short ridge, not the point of a pyramid.
  function hip(x, z, length, width, y, rise, angle) {
    const a = length / 2, b = width / 2, ridge = Math.max(0, a - b);
    const p = [[-a,0,-b],[a,0,-b],[a,0,b],[-a,0,b],[-ridge,rise,0],[ridge,rise,0]];
    const faces = [0,4,5,0,5,1,1,5,2,2,5,4,2,4,3,3,4,0];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(faces.flatMap(i => p[i]), 3));
    g.computeVertexNormals(); g.rotateY(angle).translate(x,y,z); roofs.push(g);
  }
  const C = BUNK.canopy, ca = Math.cos(C.angle), sa = Math.sin(C.angle);
  const at = (u, v) => ({ x: C.x + ca*u + sa*v, z: C.z - sa*u + ca*v });
  const part = (u,y,v,w,h,d,color) => { const p=at(u,v); box(p.x,y,p.z,w,h,d,color,C.angle); };
  // Existing yard footprint stays fixed; the gate overlay sits over the existing road.
  box(86,.045,-96.5,32,.07,31,'#b1ada5');
  if (typeof document !== 'undefined') {
    const canvas=document.createElement('canvas'); canvas.width=canvas.height=256;
    const ctx=canvas.getContext('2d'); ctx.fillStyle='#b5b0a8'; ctx.fillRect(0,0,256,256);
    ctx.strokeStyle='#918e88'; ctx.lineWidth=1.3;
    for(let y=0;y<=256;y+=16) {
      ctx.beginPath();
      for(let x=0;x<=256;x+=8) ctx.lineTo(x,y+((x/8)%2)*3);
      ctx.stroke();
      for(let x=(y/16%2)*16;x<256;x+=32) { ctx.beginPath(); ctx.moveTo(x,y+3); ctx.lineTo(x+8,y+8); ctx.lineTo(x,y+16); ctx.stroke(); }
    }
    for(let i=0;i<70;i++) { const x=(i*83)%256,y=(i*137)%256; ctx.fillStyle=i%3?'rgba(86,80,72,.08)':'rgba(242,235,221,.12)'; ctx.fillRect(x,y,2+(i%5),1+(i%3)); }
    const map=new THREE.CanvasTexture(canvas); map.wrapS=map.wrapT=THREE.RepeatWrapping; map.repeat.set(12,12); map.colorSpace=THREE.SRGBColorSpace;
    const paving=new THREE.Mesh(new THREE.PlaneGeometry(32,31).rotateX(-Math.PI/2),new THREE.MeshStandardMaterial({map,roughness:1}));
    paving.position.set(86,.085,-96.5); paving.name='bunk-pavers'; paving.receiveShadow=true; scene.add(paving);
  }
  box(90,.09,-104,24,.025,3.5,'#c5c0b7');
  box(103.5,.1,-91.5,9,.035,8,'#bbb8b0');
  for (let x=100;x<108;x+=3) box(x,.125,-91.5,.025,.01,8,'#98958d');
  for (const [x,z,w,d] of [[104,-94,1.5,.55],[89,-101,1.2,.7],[77,-105,1.7,.6]]) box(x,.105,z,w,.002,d,'#918e87');
  const patch = new THREE.Shape();
  [[98.4,-90.2],[98.7,-90.5],[99.2,-90.42],[99.65,-90.1],[99.5,-89.8],[98.9,-89.75]].forEach(([x,z], i) => i ? patch.lineTo(x,z) : patch.moveTo(x,z));
  patch.closePath();
  const patchMesh = new THREE.Mesh(new THREE.ShapeGeometry(patch).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#918e87', roughness: 1, side: THREE.DoubleSide }));
  patchMesh.position.y = .106; patchMesh.name = 'bunk-apron-patch'; scene.add(patchMesh);
  // Long axis follows the satellite footprint. Two posts support the roof.
  part(0,.19,0,4.6,.32,.95,'#34343a');
  for (const u of [-2.4,2.4]) {
    part(u,.2,0,.55,.4,.55,'#c4bfb5'); part(u,1.76,0,.2,3.12,.2,'#26282d');
    const p=at(u,0); solid(p.x,p.z,.55,.55,C.angle);
  }
  part(0,3.13,0,8.5,.14,3,'#d0cbc1');
  part(0,3.23,0,8.55,.2,3.05,'#94443b');
  hip(C.x,C.z,8.5,3,3.3,.7,C.angle);
  for(let u=-3.8;u<=3.8;u+=q.tier==='low'?.5:.25) {
    for(const side of [-1,1]) {
      const p=at(u,side*.72), m=new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(side*Math.atan(.7/1.5),C.angle,0,'YXZ'));
      m.scale(new THREE.Vector3(.035,.035,1.58)).setPosition(p.x,3.66,p.z); boxes.push([m,'#8d4841']);
    }
    part(u,3.04,0,.055,.1,2.85,'#46433e');
  }
  part(0,1.35,0,.9,2.05,.5,'#e6e8e6');
  part(0,2.08,0,.92,.64,.54,'#24448c');
  part(0,.38,0,.92,.16,.54,'#b8443d');
  for (const v of [-.28,.28]) part(0,2.08,v,.48,.25,.025,'#a2b3b8');
  for (const u of [-.56,.56]) { part(u,1.2,0,.06,1.4,.06,'#292d2c'); part(u,.52,.2,.06,.06,.45,'#292d2c'); }
  solid(C.x,C.z,4.6,.95,C.angle);
  // Fire stand beside the island.
  for(const u of [-1.2,1.2]) part(u,1.05,1.25,.055,2.1,.055,'#9c342b');
  part(0,2.12,1.25,2.55,.1,.75,'#e4dfd4');
  for(const y of [.25,1.05]) { part(0,y,1.25,2.45,.06,.5,'#9c342b'); for(const u of [-.6,.6]) part(u,y+.21,1.25,.34,.4,.34,'#b63c30'); }
  const b=BUNK.booth;
  box(b.x,1.65,b.z,4,2.6,4,'#a85f50'); box(b.x,.18,b.z,4.2,.36,4.2,'#b97856');
  for(const dx of [-1.93,1.93]) for(const dz of [-1.93,1.93]) box(b.x+dx,1.67,b.z+dz,.2,2.65,.2,'#eee9e0');
  // Mortar courses remain subtle at a distance.
  for(let y=.5;y<2.9;y+=.25) { box(b.x,y,b.z+2.005,3.7,.015,.012,'#d3977f'); box(b.x+2.005,y,b.z,.012,.015,3.7,'#d3977f'); }
  for(const dz of [-2.02,2.02]) { box(b.x,1.65,b.z+dz,1.5,1.5,.05,'#eee9e0'); box(b.x,1.65,b.z+dz*1.02,1.3,1.3,.05,'#39494a'); box(b.x,1.65,b.z+dz*1.04,.06,1.3,.05,'#eee9e0'); }
  box(b.x+2.03,1.68,b.z+.9,.06,1.45,1.35,'#eee9e0'); box(b.x+2.07,1.68,b.z+.9,.04,1.25,1.15,'#39494a');
  box(b.x+2.04,1.25,b.z-.8,.06,2.25,.95,'#eee9e0'); box(b.x+2.08,1.73,b.z-.8,.04,.8,.72,'#39494a');
  box(b.x+2.4,.12,b.z-.8,.8,.24,1.25,'#aaa59b'); box(b.x+2.2,.25,b.z-.8,.4,.24,1.25,'#bbb6ac');
  box(b.x,3.02,b.z,5,.16,5,'#eee9e0'); hip(b.x,b.z,5,5,3.1,1.2,0);
  for(let x=-2.2;x<=2.2;x+=q.tier==='low'?.4:.2) for(const side of [-1,1]) {
    const span=2.5-Math.abs(x), m=new THREE.Matrix4().makeRotationX(side*Math.atan(1.2/2.5));
    m.scale(new THREE.Vector3(.035,.035,span*1.1)).setPosition(b.x+x,3.12+span*1.2/5,b.z+side*(2.5-span/2));
    boxes.push([m,'#975046']);
  }
  solid(b.x,b.z,4.2,4.2);
  // Fence panels follow the yard edge, leaving the eastern opening clear.
  function fence(x1,z1,x2,z2, wall = false) {
    const dx=x2-x1,dz=z2-z1,n=Math.ceil(Math.hypot(dx,dz)/2.8);
    if(wall) line(x1,z1,x2,z2,.35,.35,.7,'#a9a69e');
    for(let i=0;i<=n;i++) box(x1+dx*i/n,.98,z1+dz*i/n,.15,1.96,.15,'#aaa9a1');
    for(const y of [.25,1.78]) line(x1,z1,x2,z2,y,.035,.035,'#6f7a6e');
    const yaw=-Math.atan2(dz,dx), step=q.tier==='low'?.8:.4, length=Math.hypot(dx,dz);
    for(let u=step/2;u<length;u+=step) for(const tilt of [-.48,.48]) {
      const x=x1+dx*u/length,z=z1+dz*u/length;
      const m=new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0,yaw,tilt,'YXZ'));
      m.scale(new THREE.Vector3(.018,1.65,.018)).setPosition(x,1,z); boxes.push([m,'#758376']);
    }
    const angle=-Math.atan2(dz,dx); obbs.push({x:(x1+x2)/2,z:(z1+z2)/2,hu:Math.hypot(dx,dz)/2,hv:.08,ux:Math.cos(angle),uz:-Math.sin(angle)});
  }
  fence(70,-110,70,-82); fence(70,-82,96,-79,true); fence(85,-109.5,101,-95);
  for(let i=0;i<8;i++) box(72.5+i*.95,.2,-85,.9,.4,.32,i%2?'#e29a30':'#2f4a8a');
  for(let i=0;i<8;i++) box(72.5+i*.95,.2,-88,.9,.4,.32,i%2?'#2f4a8a':'#e29a30');
  for(let i=1;i<3;i++) for(const x of [72.5,79.15]) box(x,.2,-85-i,.32,.4,.95,(i+(x>75))%2?'#e29a30':'#2f4a8a');
  for(const z of [-85,-88]) solid(75.825,z,7.55,.32);
  for(const x of [72.5,79.15]) solid(x,-86.5,.32,3);
  box(76,2.6,-86,.09,5.2,.09,'#777b78'); box(76,5.23,-86,.45,.08,.25,'#e0dbcd');
  for(let i=0;i<12;i++) box(91+i*.8,.16,-111,.8,.3,.22,i%2?'#d2a42d':'#282a28');
  box(95.4,.12,-110.5,9,.18,1,'#546943');
  for(let i=0;i<15;i++) box(91.1+i*.62,.32,-110.5,.25,.35,.3,i%3?'#496b36':'#818d40');
  const material=new THREE.MeshStandardMaterial({ roughness:.91 });
  const batch=new THREE.InstancedMesh(new THREE.BoxGeometry(),material,boxes.length);
  boxes.forEach(([m,c],i)=>{ batch.setMatrixAt(i,m); batch.setColorAt(i,new THREE.Color(c)); });
  batch.name='bunk-parts'; batch.castShadow=batch.receiveShadow=true; scene.add(batch);
  const roof=new THREE.Mesh(mergeGeometries(roofs),new THREE.MeshStandardMaterial({color:'#925c54',roughness:.94,side:THREE.DoubleSide}));
  roof.name='bunk-roofs'; roof.castShadow=roof.receiveShadow=true; scene.add(roof);
  // Parking changes daily; positions are estimates that leave the gate clear.
  const buses=[{x:75,z:-104,heading:Math.PI/2},{x:90,z:-84,heading:Math.PI/2}];
  for(const m of coachMeshes(buses.length,{far:q.tier==='low'})) {
    buses.forEach((bus,i)=>m.setMatrixAt(i,new THREE.Matrix4().makeRotationY(bus.heading).setPosition(bus.x,0,bus.z)));
    m.name='bunk-coach'; m.castShadow=m.receiveShadow=true; scene.add(m);
  }
  for(const bus of buses) solid(bus.x,bus.z,2.6,11,bus.heading);
}
