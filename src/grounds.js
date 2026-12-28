import { addBusParking } from './buses.js';
import { AVENUE_W, FOOTPATH, FORK_END, GATE, AVENUE_START, LOT, PAVED, SEC_COURT, SIDE_WALL, lotPoint, southRoadPoint, treeBeds, divider, SLOPE_BENCHES } from './site.js';
import { buildBunk } from './bunk.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { concreteMaterial, mesh, glowAtNight } from './materials.js';
import { weather } from './weather.js';
import { driveGrain } from './textures.js';

// One continuous plastered wall with a rounded worn coping, grey plaster stained
// by rain and a band of splashed sand at the foot. The sand band height is an estimate.
function plasterWall({ x, z, half, height, length, yaw }) {
  const body = new THREE.BoxGeometry(half * 2, height, length, 1, 4, 1);
  body.translate(0, height / 2, 0);
  const cap = new THREE.CylinderGeometry(half + 0.025, half + 0.025, length, 8, 1);
  cap.scale(1, 1, 0.35).rotateX(Math.PI / 2).translate(0, height, 0);
  const geo = mergeGeometries([body.toNonIndexed(), cap.toNonIndexed()]);
  const p = geo.attributes.position, n = geo.attributes.normal;
  const uv = new Float32Array(p.count * 2), colour = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const side = Math.abs(n.getX(i)) > 0.5;
    uv[i * 2] = (side || Math.abs(n.getY(i)) > 0.5 ? p.getZ(i) : p.getX(i)) / 3;
    uv[i * 2 + 1] = (Math.abs(n.getY(i)) > 0.5 ? p.getX(i) : p.getY(i)) / 3;
    const sand = 1 - Math.min(1, p.getY(i) / 0.3);
    colour.set([1.08 + 0.12 * sand, 1.06 + 0.02 * sand, 1.02 - 0.12 * sand], i * 3);
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(colour, 3));
  return geo.rotateY(yaw).translate(x, 0, z);
}

function plasterMaterial(tex) {
  const mat = concreteMaterial({ concrete: tex.weathered }, '#ffffff', { roughness: 0.95, bumpScale: 0.2 });
  mat.vertexColors = true;
  return mat;
}

// The footpath beside the south road, with a joint between slabs and its painted kerb (R24).
function footpath(scene, tex, piece, obbs) {
  const { from, to, side, w } = FOOTPATH, a = southRoadPoint(from), b = southRoadPoint(to), angle = -Math.atan2(b.z - a.z, b.x - a.x);
  const slab = new THREE.PlaneGeometry(to - from, w).rotateX(-Math.PI / 2), uv = slab.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (to - from) / 4, uv.getY(i) * w / 4);
  const middle = southRoadPoint((from + to) / 2, side + w / 2), mat = concreteMaterial(tex, '#c9c6bc', { roughness: .95 });
  Object.assign(mat, { polygonOffset: true, polygonOffsetFactor: -7, polygonOffsetUnits: -14 });
  scene.add(mesh(slab.rotateY(angle).translate(middle.x, .06, middle.z), mat, { name: 'footpath', cast: false }));
  for (let s = from + 2.4; s < to - 1; s += 2.4) {
    const p = southRoadPoint(s, side + w / 2);
    piece(p.x, .058, p.z, .035, .014, w - .1, '#77746b', angle);
  }
  // A pole with two small white boards stands by the kerb. R24 is too far off to read them.
  const pole = southRoadPoint(31, side + .8);
  piece(pole.x, 2.1, pole.z, .09, 4.2, .09, '#6d7270', angle);
  for (const y of [2.1, 2.95]) piece(pole.x, y, pole.z, .06, .7, .55, '#e8e9e3', angle);
  obbs.push({ ...pole, hu: .1, hv: .1, ux: 1, uz: 0 });
}

// Shared batches keep the park furniture and bus rows at a few draw calls.
export function campusDetails(scene, obbs, tex, kerbs = [], q) {
  const blocks=[],round=[];
  const piece=(x,y,z,w,h,d,color,angle=0,tilt=0)=>{
    const matrix=new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(tilt,angle,0,'YXZ'));
    matrix.scale(new THREE.Vector3(w,h,d)).setPosition(x,y,z);
    blocks.push([matrix,color]);
  };
  const collision=(x,z,w,d)=>obbs.push({x,z,hu:w/2,hv:d/2,ux:1,uz:0});
  const cylinder=(x,y,z,r,h,c)=>{
    const m=new THREE.Matrix4();
    m.scale(new THREE.Vector3(r,h,r)).setPosition(x,y,z);
    round.push([m,c]);
  };
  const wood='#a0432a', steel='#393f3f';
  // The gate is perpendicular to the straight approach; s increases outwards.
  const roadLength=Math.hypot(GATE.x-AVENUE_START.x,GATE.z-AVENUE_START.z);
  const dx=(GATE.x-AVENUE_START.x)/roadLength, dz=(GATE.z-AVENUE_START.z)/roadLength;
  const angle=-Math.atan2(dz,dx);
  const at=(s,v)=>({x:GATE.x+dx*s-dz*v,z:GATE.z+dz*s+dx*v});
  function gatePart(s,v,y,w,h,d,color,solid=false) {
    const p=at(s,v);
    piece(p.x,y,p.z,w,h,d,color,angle);
    if(solid) obbs.push({...p,hu:w/2,hv:d/2,ux:dx,uz:dz});
  }
  const spikes=[],lamps=[],bulbs=[];
  const spike=(s,v,y)=>{
    const p=at(s,v);
    spikes.push([new THREE.Matrix4().makeScale(.045,.17,.045).setPosition(p.x,y,p.z),'#1b2020']);
  };
  const iron='#171c1d';
  // Open leaves stand at an angle inside the pillars, clear of the walking line.
  const swing=.91;
  function gateLeaf(side) {
    const point=(t)=>[-.14-t*Math.cos(swing),side*(4.34-t*Math.sin(swing))];
    const a=at(...point(0)),b=at(...point(1));
    const ux=b.x-a.x,uz=b.z-a.z,yaw=Math.atan2(-uz,ux);
    const part=(t,y,w,h,color=iron,d=.055)=>{
      const p=at(...point(t));
      piece(p.x,y,p.z,w,h,d,color,yaw);
    };
    for(let i=0;i<=22;i++) {
      const t=.06+i*.16, end=i===0||i===22;
      part(t,1.24,end?.09:.038,2.24,iron,end?.09:.038);
      spike(...point(t),2.44);
    }
    for(const y of [.2,.76,1,1.76,2.02,2.3]) part(1.82,y,3.6,.06);
    // Two rows of pale open squares, as fixed to the confirmed gate.
    for(let i=0;i<22;i++) for(const y of [.88,1.89]) {
      const t=.14+i*.16;
      for(const e of [-.064,.064]) {
        part(t+e,y,.022,.15,'#e4e2d8',.07);
        part(t,y+e,.15,.022,'#e4e2d8',.07);
      }
    }
    part(3.5,.08,.12,.14,iron,.09);
    const middle=at(...point(1.82));
    obbs.push({...middle,hu:1.83,hv:.06,ux,uz});
  }
  for(const side of [-1,1]) {
    // Red masonry pillars with pale horizontal mortar bands.
    gatePart(0,side*4.4,1.55,.76,3.1,.76,'#a64c40',true);
    for(let y=.35;y<3;y+=.32) gatePart(0,side*4.4,y,.785,.028,.785,'#e2cbbb');
    gatePart(0,side*4.4,.15,.9,.3,.9,'#7d3b33');
    gatePart(0,side*4.4,3.13,.98,.14,.98,'#873d35');
    gatePart(0,side*4.4,3.25,1.08,.12,1.08,'#a64c40');
    gatePart(0,side*4.4,3.38,.3,.14,.3,'#34403e');
    const lamp=at(0,side*4.4);
    lamps.push(new THREE.SphereGeometry(.22,16,12).translate(lamp.x,3.64,lamp.z));
    bulbs.push({ x:lamp.x, y:3.64, z:lamp.z, kind:'street' });
    gatePart(0,side*4.4,3.87,.3,.05,.3,'#34403e');
    gateLeaf(side);
    gatePart(0,side*8.5,.25,.32,.5,7.45,'#b7a28e',true);
    for(let i=0;i<38;i++) {
      gatePart(0,side*(4.8+i*.2),1.4,.042,1.9,.042,'#202525');
      spike(0,side*(4.8+i*.2),2.43);
    }
    for(const y of [.65,2.05,2.3]) gatePart(0,side*8.5,y,.07,.07,7.45,'#202525');
  }
  scene.add(mesh(mergeGeometries(lamps),glowAtNight(new THREE.MeshStandardMaterial({color:'#ffffff',emissive:'#fff6dc'}),9,1.4),{name:'gate-lamps',cast:false}));
  const along=(p)=>(p.x-GATE.x)*dx+(p.z-GATE.z)*dz, across=(p)=>(p.z-GATE.z)*dx-(p.x-GATE.x)*dz;
  for(const side of [-1,1]) {
    // The palm island has its own kerb, so the south one starts where the two roads part.
    const startS = side < 0 ? -roadLength + 5 : along(FORK_END);
    for(let s=startS;s<11.5;s+=1) {
      const len=Math.min(1,11.5-s);
      gatePart(s+len/2,side*4.08,.12,len,.22,.2,Math.round(s-startS)%2?'#d9a634':'#292923');
    }
    kerbs.push({ ...at((startS + 11.5) / 2, side * 4.08), hu: (11.5 - startS) / 2, hv: 0.1, ux: dx, uz: dz, maxY: 0.23 });
  }
  // Painted speed humps, inside the gate and beside the palm island (R25).
  for(const s of [-10,22-roadLength]) {
    for(let i=0;i<20;i++) {
      const v=(i-9.5)*.38, color=i%2?'#d5aa36':'#292928';
      gatePart(s,v,.085,.55,.09,.38,color);
    }
    kerbs.push({ ...at(s, 0), hu: 0.275, hv: 3.8, ux: dx, uz: dz, maxY: 0.14 });
  }
  // Glazed guard booth on the right as visitors enter from outside.
  const salmon='#cc6f5b', trim='#a9493b', frame='#d9d8d0', glass='#2f464b';
  gatePart(-2,-7.7,1.3,4.2,2.6,3.6,salmon,true);
  gatePart(-2,-7.7,.11,4.34,.22,3.74,'#8c4438');
  gatePart(-2,-7.7,2.64,5,.12,4.5,trim);
  gatePart(-2,-7.7,2.74,4.86,.09,4.36,'#c4604e');
  gatePart(-2,-7.7,2.98,3.9,.4,3.3,salmon);
  gatePart(-2,-7.7,3.21,4.08,.09,3.48,trim);
  // Entrance face: a wide window with aluminium mullions above a tiled sill.
  gatePart(.11,-7.7,1.63,.04,1.5,3.24,frame);
  gatePart(.135,-7.7,1.63,.03,1.36,3.1,glass);
  for(let v=-9.25;v<=-6.1;v+=.775) gatePart(.16,v,1.63,.035,1.42,.05,frame);
  gatePart(.165,-7.7,1.98,.035,.05,3.14,frame);
  gatePart(.2,-7.7,.86,.2,.09,3.36,trim);
  // Lane face: a second window, then the door.
  gatePart(-2.75,-5.88,1.63,2.02,1.5,.04,frame);
  gatePart(-2.75,-5.855,1.63,1.88,1.36,.03,glass);
  for(const s of [-3.22,-2.75,-2.28]) gatePart(s,-5.83,1.63,.045,1.4,.03,frame);
  gatePart(-2.75,-5.82,1.98,1.9,.05,.03,frame);
  gatePart(-.82,-5.88,1.2,1.02,2.18,.04,frame);
  gatePart(-.82,-5.855,1.18,.86,2.06,.03,'#3a2b27');
  gatePart(-.82,-5.835,1.62,.66,.82,.02,glass);
  gatePart(-.52,-5.8,1.12,.05,.22,.05,frame);
  gatePart(-.82,-5.6,.09,1.2,.18,.6,'#8f8a80');
  // Outdoor cooling unit and the white plastic chair beside the booth.
  gatePart(-3.6,-5.72,2.36,.62,.36,.32,'#e5e4dd');
  gatePart(-3.66,-5.55,2.36,.34,.28,.02,'#697072');
  const chair='#ecebe4';
  gatePart(.85,-6.35,.45,.46,.06,.46,chair);
  gatePart(.64,-6.35,.74,.05,.52,.44,chair);
  for(const s of [.67,1.04]) for(const v of [-6.54,-6.16]) gatePart(s,v,.22,.05,.44,.05,chair);
  for(const v of [-6.56,-6.14]) gatePart(.83,v,.66,.4,.04,.05,chair);
  const chairAt=at(.85,-6.35);
  obbs.push({...chairAt,hu:.23,hv:.23,ux:dx,uz:dz,maxY:.48,surface:true,seat:{faceX:dx,faceZ:dz}});
  obbs.push({...at(.64,-6.35),hu:.03,hv:.22,ux:dx,uz:dz,minY:.48,maxY:1});
  // Trimmed hedge bed with a painted kerb below the billboard.
  gatePart(7.3,-10.4,.17,1.5,.33,7.25,'#817b68',true);
  gatePart(7.25,-10.4,.64,.82,.78,6.9,'#2c4320');
  for(let i=0;i<14;i++) gatePart(8.25,-13.65+i*.5,.11,.28,.22,.4,i%2?'#d5aa36':'#292928');
  const signAt=at(6,-10.4);
  const signCanvas=document.createElement('canvas');
  signCanvas.width=1024; signCanvas.height=512;
  const sc=signCanvas.getContext('2d');
  const sky=sc.createLinearGradient(0,0,1024,0);
  sky.addColorStop(0,'#10304f'); sky.addColorStop(1,'#1b6b99');
  sc.fillStyle=sky; sc.fillRect(0,0,1024,512);
  sc.textAlign='center';
  sc.strokeStyle='#dfeaf0'; sc.lineWidth=7;
  sc.beginPath(); sc.arc(512,62,34,0,Math.PI*2); sc.stroke();
  sc.fillStyle='#f4f7f8';
  sc.font='bold 92px Arial'; sc.fillText('SAVEETHA',512,183);
  sc.font='bold 61px Arial'; sc.fillText('ENGINEERING COLLEGE',512,253);
  sc.fillStyle='#c5453c'; sc.fillRect(372,277,280,48);
  sc.fillStyle='#ffffff'; sc.font='bold 33px Arial'; sc.fillText('AUTONOMOUS',512,313);
  sc.fillStyle='#f3f2ec'; sc.fillRect(36,354,570,82);
  sc.fillStyle='#24506f'; sc.font='bold 34px Arial';
  ['NAAC','NBA','NIRF'].forEach((label,i)=>sc.fillText(label,131+i*190,408));
  sc.fillStyle='#f0d23c'; sc.fillRect(632,354,356,82);
  sc.fillStyle='#1b2b38'; sc.font='bold 31px Arial';
  sc.fillText('AFFILIATED TO',810,388); sc.fillText('ANNA UNIVERSITY',810,424);
  sc.fillStyle='#f4f7f8'; sc.font='bold 30px Arial';
  sc.fillText('CHENNAI',512,484);
  const signMap=new THREE.CanvasTexture(signCanvas); signMap.colorSpace=THREE.SRGBColorSpace; signMap.anisotropy=8;
  const sign=new THREE.Mesh(new THREE.PlaneGeometry(7,3.5),new THREE.MeshStandardMaterial({map:signMap,side:THREE.DoubleSide}));
  sign.position.set(signAt.x,3.1,signAt.z); sign.rotation.y=Math.atan2(dx,dz); scene.add(sign);
  for(const v of [-12.8,-8]) gatePart(5.88,v,1.45,.12,2.9,.12,'#303a3d',true);
  // The gate, the palm avenue and the roads round the palm island share one fine-grained
  // surface. It starts at the edge of the drive.
  const from=3.6-roadLength;
  const outline=(line)=>line.points.map(([x,z])=>new THREE.Vector2(along({x,z}),-across({x,z})));
  const joined=PAVED.filter((s)=>s.kind==='area' && s.surface==='avenue').map((s)=>{
    const shape=new THREE.Shape(outline(s));
    if(s.hole) shape.holes.push(new THREE.Path(outline(s.hole)));
    return new THREE.ShapeGeometry(shape);
  });
  const apron=mergeGeometries([new THREE.PlaneGeometry(25-from,AVENUE_W).translate((25+from)/2,0,0),...joined]).rotateX(-Math.PI/2);
  // Pale worn concrete, as in R21, R22 and R25. The road gaps on the March 2026 satellite view
  // are just as light.
  const grainMap=tex.avenue=new THREE.CanvasTexture(driveGrain(27,['#a8a498','#b3aea1','#9c988c','#918d82','#ada89b']));
  grainMap.colorSpace=THREE.SRGBColorSpace; grainMap.anisotropy=8;
  grainMap.wrapS=grainMap.wrapT=THREE.RepeatWrapping;
  const uv=apron.attributes.uv, flat=apron.attributes.position;
  for(let i=0;i<uv.count;i++) uv.setXY(i,flat.getX(i)/4,-flat.getZ(i)/4);
  apron.rotateY(angle).translate(GATE.x,.058,GATE.z);
  scene.add(mesh(apron,weather(new THREE.MeshStandardMaterial({map:grainMap,color:'#ffefda',roughness:.96,
    polygonOffset:true,polygonOffsetFactor:-6,polygonOffsetUnits:-12})),{name:'gate-apron',cast:false}));
  // The benches along the lower road have cast concrete ends in place of the steel frame.
  function bench(x,z,facing,frame=steel,thick=1) {
    for(let j=-2;j<=2;j++) piece(x,.5,z+j*.107,2.1,.07,.097,wood);
    for(const sign of [-1,1]) {
      for(const dz of [-.19,.19]) piece(x+.79*sign,.27,z+dz,.085*thick,.49,.09*thick,frame);
      piece(x+.79*sign,.74,z+.23*facing,.08*thick,.75,.06*thick,frame);
      piece(x+.79*sign,.41,z,.1*thick,.09,.57,frame);
      // A knob tops each cast end behind the back.
      if(thick>1) piece(x+.79*sign,1.15,z+.23*facing,.19,.1,.13,frame);
    }
    for(let j=0;j<3;j++) piece(x,.73+.15*j,z+.19*facing,2.1,.125,.055,wood);
    collision(x,z,2.1,.54);
  }
  for(const x of [-7,7]) bench(x,7,1);
  for(const b of SLOPE_BENCHES) bench(b.x,b.z,1,'#9d978b',1.7);
  // R17, sheltered seating east of the university. The GPS fix is approximate.
  for(let x=135;x<=153;x+=4.5) for(const s of [-1,1]) {
    bench(x,-84+s*2.8,s);
    bench(x,-84+s*5.5,-s);
    piece(x,.78,-84+s*4.15,2.2,.1,.88,'#bf9480');
    for(const a of [-.74,.74]) piece(x+a,.4,-84+s*4.15,.17,.76,.6,'#776b62');
    collision(x,-84+s*4.15,2.2,.9);
  }
  piece(129,1.48,-84,4,2.92,6.5,'#e6d5ae');
  piece(131.03,1.82,-84,.1,1.52,5.1,'#342822');
  piece(131.26,1.01,-84,.58,.13,5.5,'#714431');
  for(const sign of [-1,1]){
    piece(129,3.44,-84+sign*1.93,5.8,.17,4.16,'#a04531',0,sign*.35);
    for(let j=0;j<28;j++) piece(126.2+j*.21,3.54,-84+sign*1.93,.047,.068,4.15,'#813124',0,sign*.35);
  }
  collision(129.2,-84,4.6,6.6);
  for(let z=-67;z<=92;z+=14) {
    cylinder(141.4,2.27,z,.065,4.55,steel);
    cylinder(141.4,4.55,z,.38,.14,'#f7ecce');
    cylinder(141.4,4.68,z,.43,.13,steel);
  }
  buildBunk(scene, obbs, q);
  addBusParking(scene, obbs);
  // Low bus-stand divider (0.95 m) is jump-overable and sittable on top (both sides).
  obbs.push({ ...divider, maxY: divider.height, seat: { canTurn: true } });
  const plaster = plasterMaterial(tex);
  scene.add(mesh(plasterWall({ ...divider, half: divider.hu, length: divider.hv * 2, yaw: -LOT.turn }), plaster, { name: 'bus-court-divider' }));
  scene.add(mesh(mergeGeometries(SIDE_WALL.runs.map((run) => plasterWall({ ...run, ...SIDE_WALL, length: run.hu * 2 + SIDE_WALL.half * 2, yaw: Math.atan2(run.ux, run.uz) }))), plaster, { name: 'side-wall' }));
  obbs.push(...SIDE_WALL.runs);
  footpath(scene, tex, piece, obbs);
  for (const { a, b, x, z, hu, hv, ux, uz } of treeBeds) {
    piece(x, 0.14, z, hu * 2, 0.2, hv * 2, '#725a42', -LOT.turn);
    // Inner soil bed (0.24 m) and 4 perimeter curbs (0.46 m) are walkable around the center tree trunk.
    obbs.push({ x, z, hu: hu - 0.16, hv: hv - 0.16, ux, uz, maxY: 0.24, surface: true });
    for (const side of [-1, 1]) {
      const end = lotPoint(a + side * (hu - 0.08), b), edge = lotPoint(a, b + side * (hv - 0.08));
      piece(end.x, 0.25, end.z, 0.16, 0.42, hv * 2, '#afa899', -LOT.turn);
      piece(edge.x, 0.25, edge.z, hu * 2 - 0.32, 0.42, 0.16, '#afa899', -LOT.turn);
      obbs.push({ ...end, hu: 0.08, hv, ux, uz, maxY: 0.46, surface: true });
      obbs.push({ ...edge, hu: hu - 0.16, hv: 0.08, ux, uz, maxY: 0.46, surface: true });
    }
  }
  // The compound wall starts where the gate railing ends, at 8.5 + 7.45 / 2 m.
  const wallStart = 12.2, wallEnd = across(lotPoint(SEC_COURT.a1, SEC_COURT.b1));
  const wallV = (wallStart + wallEnd) / 2, wallLength = wallEnd - wallStart;
  gatePart(0, wallV, 1.05, 0.3, 2.1, wallLength, '#a34937', true);
  for (const y of [0.34, 1.86, 2.12]) gatePart(0, wallV, y, 0.36, 0.14, wallLength, '#d4cbbb');
  // Fountain, stone rim and low clipped planting at the university arrival loop.
  cylinder(0,.21,107,5.1,.39,'#cbc2ac');
  cylinder(0,.425,107,4.7,.06,'#59807d');
  for(let i=0;i<3;i++){
    cylinder(0,.74+i*.53,107,1.8-i*.48,.56,'#9e9682');
    cylinder(0,1.02+i*.53,107,1.96-i*.48,.085,'#ded6bf');
  }
  collision(0,107,9.8,9.8);
  const leaves=[];
  for(let j=1;j<12;j++){
    if(j===6) continue;
    const angle=j*Math.PI/6;
    const x=13*Math.sin(angle),z=107+10*Math.cos(angle);
    leaves.push(new THREE.IcosahedronGeometry(.94,2).translate(x,.88,z));
    collision(x,z,1.35,1.35);
  }
  scene.add(mesh(mergeGeometries(leaves),new THREE.MeshStandardMaterial({color:'#49722e',roughness:.95}),{name:'topiary'}));
  for(const [geo,instances] of [[new THREE.BoxGeometry(),blocks],[new THREE.CylinderGeometry(1,1,1,32),round],[new THREE.ConeGeometry(1,1,6),spikes]]){
    const batch=new THREE.InstancedMesh(geo,new THREE.MeshStandardMaterial({roughness:.78}),instances.length);
    instances.forEach(([m,c],i)=>{batch.setMatrixAt(i,m);batch.setColorAt(i,new THREE.Color(c));});
    batch.castShadow=batch.receiveShadow=true;
    scene.add(batch);
  }
  return bulbs;
}
