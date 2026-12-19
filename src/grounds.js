import { addBusParking } from './buses.js';
import { GATE, AVENUE_START, SEC_COURT, treeBeds, divider } from './site.js';
import {buildForecourt} from './route-landmarks.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { concreteMaterial, mesh, glowAtNight } from './materials.js';
import { rng } from './rng.js';

// One continuous plastered wall with a rounded worn coping, grey plaster stained
// by rain and a band of splashed sand at the foot. The sand band height is an estimate.
function dividerWall(tex) {
  const length = divider.hv * 2;
  const body = new THREE.BoxGeometry(divider.hu * 2, divider.height, length, 1, 4, 1);
  body.translate(divider.x, divider.height / 2, divider.z);
  const cap = new THREE.CylinderGeometry(divider.hu + 0.025, divider.hu + 0.025, length, 8, 1);
  cap.scale(1, 1, 0.35).rotateX(Math.PI / 2).translate(divider.x, divider.height, divider.z);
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
  const mat = concreteMaterial({ concrete: tex.weathered }, '#ffffff', { roughness: 0.95, bumpScale: 0.2 });
  mat.vertexColors = true;
  return mesh(geo, mat, { name: 'bus-court-divider' });
}

// Shared batches keep the park furniture and bus rows at a few draw calls.
export function campusDetails(scene, obbs, tex) {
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
  const spikes=[],lamps=[];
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
    gatePart(0,side*4.4,3.87,.3,.05,.3,'#34403e');
    gateLeaf(side);
    gatePart(0,side*8.5,.25,.32,.5,7.45,'#b7a28e',true);
    for(let i=0;i<38;i++) {
      gatePart(0,side*(4.8+i*.2),1.4,.042,1.9,.042,'#202525');
      spike(0,side*(4.8+i*.2),2.43);
    }
    for(const y of [.65,2.05,2.3]) gatePart(0,side*8.5,y,.07,.07,7.45,'#202525');
  }
  scene.add(mesh(mergeGeometries(lamps),glowAtNight(new THREE.MeshStandardMaterial({color:'#ffffff',emissive:'#fff6dc'}),9),{name:'gate-lamps',cast:false}));
  for(const side of [-1,1]) for(let s=-roadLength+5;s<11.5;s+=1) {
    const len=Math.min(1,11.5-s);
    gatePart(s+len/2,side*4.08,.12,len,.22,.2,Math.floor(s+roadLength)%2?'#d9a634':'#292923');
  }
  for(let i=0;i<20;i++) {
    const v=(i-9.5)*.38, color=i%2?'#d5aa36':'#292928';
    gatePart(-10,v,.085,.55,.09,.38,color);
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
  obbs.push({...chairAt,hu:.3,hv:.3,ux:dx,uz:dz});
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
  // The gate and palm avenue share a continuous fine-grained surface.
  const span=roadLength+25;
  const apron=new THREE.PlaneGeometry(span,8).rotateX(-Math.PI/2);
  // Mottled grey, without the rain streaks of the wall concrete texture.
  const grain=document.createElement('canvas');
  grain.width=grain.height=256;
  const gc=grain.getContext('2d'), random=rng(27);
  gc.fillStyle='#74726e'; gc.fillRect(0,0,256,256);
  for(let i=0;i<5000;i++) {
    gc.fillStyle=['#7e7c77','#6a6864','#605e5a','#797670'][i%4];
    gc.fillRect(random()*256,random()*256,1+random()*3,1+random()*3);
  }
  const grainMap=new THREE.CanvasTexture(grain);
  grainMap.colorSpace=THREE.SRGBColorSpace; grainMap.anisotropy=8;
  grainMap.wrapS=grainMap.wrapT=THREE.RepeatWrapping;
  const uv=apron.attributes.uv;
  for(let i=0;i<uv.count;i++) uv.setXY(i,uv.getX(i)*span/4,uv.getY(i)*2);
  const apronAt=at(25-span/2,0);
  apron.rotateY(angle).translate(apronAt.x,.058,apronAt.z);
  scene.add(mesh(apron,new THREE.MeshStandardMaterial({map:grainMap,color:'#ffefda',roughness:.96,
    polygonOffset:true,polygonOffsetFactor:-6,polygonOffsetUnits:-12}),{name:'gate-apron',cast:false}));
  function bench(x,z,facing) {
    for(let j=-2;j<=2;j++) piece(x,.5,z+j*.107,2.1,.07,.097,wood);
    for(const sign of [-1,1]) {
      for(const dz of [-.19,.19]) piece(x+.79*sign,.27,z+dz,.085,.49,.09,steel);
      piece(x+.79*sign,.74,z+.23*facing,.08,.75,.06,steel);
      piece(x+.79*sign,.41,z,.1,.09,.57,steel);
    }
    for(let j=0;j<3;j++) piece(x,.73+.15*j,z+.19*facing,2.1,.125,.055,wood);
    collision(x,z,2.1,.54);
  }
  for(const x of [-7,7]) bench(x,7,1);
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
  // Historical views show a paved open forecourt, red canopy and a
  // separate terracotta hipped-roof booth. Operation and brand are unknown.
  const yard=buildForecourt({x:86,z:-112,width:32,depth:31,kerb:false,drain:false,
    canopy:null,islands:null,kiosk:null,surface:'concrete',weathering:.5});
  scene.add(yard.group);
  // Fence on the back and west edges; leave the road-facing side open.
  for(let z=-111;z<=-82;z+=3) cylinder(70,1.05,z,.055,2.1,'#d7dfd7');
  for(let x=70;x<=100;x+=3) cylinder(x,1.05,-111.5,.055,2.1,'#d7dfd7');
  for(const y of [.3,1.85]) {
    piece(70,y,-96.7,.04,.04,29.5,'#4e8273');
    piece(85,y,-111.5,30,.04,.04,'#4e8273');
  }
  collision(70,-96.7,.16,29.5);
  collision(85,-111.5,30,.16);
  // Booth with white corner trim, dark windows and a hipped roof.
  piece(74,1.4,-91,4,2.8,4,'#cb694c');
  for(const dx of [-1.92,1.92]) for(const dz of [-1.92,1.92])
    piece(74+dx,1.4,-91+dz,.2,2.8,.2,'#eee8d8');
  for(const dz of [-2.01,2.01]) {
    piece(74,1.65,-91+dz,1.65,1.15,.06,'#ece9de');
    piece(74,1.65,-91+dz*1.01,1.42,.92,.07,'#30494b');
    piece(74,1.65,-91+dz*1.025,.07,.95,.04,'#ece9de');
  }
  piece(76.02,1.1,-91,.06,2.1,1.05,'#514b40');
  const hip = new THREE.ConeGeometry(3.35,1.05,4,1).rotateY(Math.PI/4).translate(74,3.36,-91);
  scene.add(mesh(hip,new THREE.MeshStandardMaterial({color:'#ba4b36',roughness:.85}),{name:'bunk-booth-roof'}));
  piece(74,2.86,-91,4.55,.18,4.55,'#eee5d7');
  collision(74,-91,4.3,4.3);
  // Flat red canopy on slender posts with one blue and white dispenser.
  piece(85,4.1,-96,10,.32,6,'#c74331');
  piece(85,3.91,-96,9.9,.08,5.9,'#eee8dc');
  for(const dx of [-4.35,4.35]) for(const dz of [-2.35,2.35]) {
    cylinder(85+dx,1.97,-96+dz,.095,3.94,'#364f4b');
    collision(85+dx,-96+dz,.25,.25);
  }
  piece(85,.18,-96,2.2,.32,3.8,'#b7b2a5');
  piece(85,1.19,-96,1.05,2.05,.72,'#eee9dc');
  piece(85,1.75,-95.62,1.07,.78,.06,'#245994');
  piece(85,1.78,-95.58,.68,.38,.03,'#c4d8df');
  piece(85.58,1.02,-95.95,.08,1.35,.08,'#242c2b');
  piece(85.6,.48,-95.95,.08,.08,.5,'#242c2b');
  collision(85,-96,2.2,3.8);
  addBusParking(scene, obbs, piece);
  obbs.push(divider, ...treeBeds);
  scene.add(dividerWall(tex));
  for (const { x, z, hu, hv } of treeBeds) {
    piece(x, 0.14, z, hu * 2, 0.2, hv * 2, '#725a42');
    for (const side of [-1, 1]) {
      piece(x + side * (hu - 0.08), 0.25, z, 0.16, 0.42, hv * 2, '#afa899');
      piece(x, 0.25, z + side * (hv - 0.08), hu * 2 - 0.32, 0.42, 0.16, '#afa899');
    }
  }
  // The compound wall starts where the gate railing ends, at 8.5 + 7.45 / 2 m.
  const wallStart = 12.2, wallEnd = SEC_COURT.z1 - GATE.z;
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
}
