import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FOOD_FOOTPRINTS } from './food-sites.js';
import { buildTreeCanteen, treeSeats, ringSeats, SEAT_RING, PLANTER } from './tree-canteen.js';
import { buildCanteenWorks } from './canteen-works.js';
import { STRIP_TABLES, roundTableColliders, roundTableSet } from './round-tables.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { rng } from './rng.js';
import { diningFloor, membraneMap, pavingDetail, enamel, tileRoof, tableFinish, steelFinish } from './dining-materials.js';

// Broad light from the roadside and the open end, evaluated in canteen
// coordinates before batching. Darken the shaft where it meets the drum.
function shadeSupport(g, frame) {
  const {position, normal} = g.attributes;
  const colors = new Float32Array(position.count*3);
  for (let i=0; i<position.count; i++) {
    const y = position.getY(i);
    const side = -.52*normal.getX(i)-.85*normal.getZ(i);
    const sky = Math.max(0, .5+.5*side);
    const light = .34 + 1.92*sky**1.6;
    const contact = frame ? .3+.55*Math.min(1,y/.4) :
      y<.2 ? .53 : y>2.55 && y<2.9 ? .64 : 1;
    const bounce = Math.max(0,-normal.getY(i));
    colors[3*i] = contact*(light*1.08+.2*bounce);
    colors[3*i+1] = contact*(light+.11*bounce);
    colors[3*i+2] = contact*(light*(.84+.16*sky)+.05*bounce);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors,3));
}

// The layouts interpret photographic evidence within approximate search footprints.
export function buildFoodCourts(scene, tex) {
  const circles=[], boxes=[], obbs=[], trees=[], turnstiles=[];
  const materials={
    paving:0xc7c2b5, white:0xe7e6dd, fabric:0xf0eee5, steel:0x696e6d,
    dark:0x343632, wood:0x826b53, wall:0xd5c8b0, roof:0x99735e,
    glass:0x36443f, maroon:0x8d4d45, green:0x477b4a, blue:0x527b8e,
    red:0xb86651, yellow:0xb7a654, shutter:0x65615a, counter:0xb6aaa0, awning:0x765546,
    orange:0xb83821, window:0x63716e, lamp:0xffedd2,
    frame:0xdedcd3, block:0x8f8b82, sunny:0xffc000, milk:0xf1eee4
  };
  const mats=Object.fromEntries(Object.entries(materials).map(([k,color])=>[k,new THREE.MeshStandardMaterial({color,roughness:.85,side:THREE.DoubleSide})]));
  mats.paving.map=tex.paving.map;
  // Warm daylight transmitted by the canopy fabric, visible from below.
  mats.fabric.emissive.setHex(0x97866b);
  mats.lamp.emissive.setHex(0x433932);
  mats.milk.roughness=.5;
  // Blue sky light turns yellow plastic mustard under the trees. A little warmth keeps it yellow.
  mats.sunny.emissive.setHex(0x482800);
  Object.assign(mats.window,{transparent:true,opacity:.45,depthWrite:false,roughness:.32});
  const all={};
  const add=(key,g)=>{(all[key] ||= []).push(g);};
  for(const f of FOOD_FOOTPRINTS) {
    const angle=Math.atan2(f.uz,f.ux);
    const world=(x,z)=>({x:f.x+x*f.ux-z*f.uz,z:f.z+x*f.uz+z*f.ux});
    const transform=g=>g.rotateY(-angle).translate(f.x,0,f.z);
    const box=(key,w,h,d,x,y,z,rx=0)=>add(key,transform(new THREE.BoxGeometry(w,h,d).rotateX(rx).translate(x,y,z)));
    const cyl=(key,r,h,x,y,z)=>add(key,transform(new THREE.CylinderGeometry(r,r,h,10).translate(x,y,z)));
    const obstacle=(x,z,w,d,extra)=>obbs.push({...world(x,z),hu:w/2,hv:d/2,ux:f.ux,uz:f.uz,...extra});
    const faceDir=(lx,lz)=>({faceX:lx*f.ux-lz*f.uz,faceZ:lx*f.uz+lz*f.ux});
    const post=(x,z,h=3.5)=>{cyl('steel',.085,h,x,h/2,z);circles.push({...world(x,z),r:.12});};
    const table=(x,z,len=3.3)=>{
      box('wood',len,.09,.78,x,.79,z);
      for(const dx of [-len*.37,len*.37]) for(const dz of [-.28,.28]) box('steel',.06,.75,.06,x+dx,.39,z+dz);
      for(const dz of [-.85,.85]) {box('wood',len,.08,.35,x,.47,z+dz);for(const dx of [-len*.37,len*.37]) box('steel',.06,.45,.06,x+dx,.23,z+dz);}
      obstacle(x,z,len,.78,{maxY:.84,surface:true});
      for(const dz of [-.85,.85]) obstacle(x,z+dz,len,.35,{maxY:.51,surface:true,seat:{...faceDir(0,Math.sign(dz)),canTurn:true,table:true}});
    };
    const stall=(x,z,w=5,d=3.2)=>{
      box('wall',w,2.8,.15,x,1.4,z+d/2); box('wall',.15,2.8,d,x-w/2,1.4,z); box('wall',.15,2.8,d,x+w/2,1.4,z);
      box('dark',w-.25,1.65,.06,x,1.8,z+d/2-.1); box('wall',w,1,.5,x,.5,z-d/2+.25); box('white',w,.1,.65,x,1.05,z-d/2+.2);
      box('roof',w+.4,.12,d+.65,x,3.05,z,.13);
      for(let i=0;i<7;i++) box('wood',w+.4,.025,.025,x,3.29-i*.055,z-1.5+i*.48);
      // Recessed service area, header, display shelves and steel food containers.
      const front=z-d/2;
      box('maroon',w-.15,.43,.18,x,2.66,front);
      box('steel',w-.4,.08,.42,x,1.67,front+.86);
      box('glass',w*.35,.45,.38,x-w*.22,1.32,front+.28);
      for(const dx of [-.39,-.21,.21,.39]) box('steel',.045,1.6,.055,x+w*dx,1.83,front+.04);
      for(const dx of [.05,.16,.27]){
        cyl('steel',.16,.31,x+dx*w,1.26,front+.25);
        cyl('white',.17,.04,x+dx*w,1.43,front+.25);
      }
      obstacle(x,z,w,d);
    };
    const canopy=(x,z,w,d,y=3.6,peak=1.5)=>{
      // A stretched membrane droops between the high mast and the eaves.
      const g=new THREE.PlaneGeometry(w,d,24,24).rotateX(-Math.PI/2);
      const pos=g.attributes.position;
      for (let i=0;i<pos.count;i++){
        const u=2*pos.getX(i)/w, v=2*pos.getZ(i)/d;
        const rho=Math.max(Math.abs(u),Math.abs(v));
        const crown=Math.pow(1-rho,2.1);
        pos.setY(i,y+peak*crown-.26*(u*u+v*v-2*u*u*v*v));
      }
      g.computeVertexNormals();g.translate(x,0,z);add('fabric',transform(g.toNonIndexed()));
      cyl('steel',.08,peak+.22,x,y+peak/2,z);
      for(const dx of [-1,1]) for(const dz of [-1,1]){
        const start=new THREE.Vector3(x,y+.04,z);
        const end=new THREE.Vector3(x+dx*(w/2-.18),y-.05,z+dz*(d/2-.18));
        const delta=end.clone().sub(start);
        const beam=new THREE.CylinderGeometry(.04,.04,delta.length(),6);
        beam.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize()));
        beam.translate(...start.lerp(end,.5).toArray());add('steel',transform(beam));
      }
      for(const dx of [-w/2+.18,w/2-.18]) for(const dz of [-d/2+.18,d/2-.18]) post(x+dx,z+dz,y);
      box('steel',w,.09,.09,x,y,z-d/2);box('steel',w,.09,.09,x,y,z+d/2);
    };
    if(f.id==='treeCanteen') {
      const court=buildTreeCanteen();
      court.position.set(f.x,0,f.z);
      court.rotation.y=-angle;
      scene.add(court);
      for(const {x,z} of treeSeats) {
        const p=world(x,z);
        // Posters face up and down the walking aisles.
        trees.push({...p,s:.85+.12*Math.sin(x+z),poster:{x:-f.uz,z:f.ux}});
        // Outer bench ring (0.575 m) and inner raised bed (0.81 m) are walkable around the solid tree trunk.
        circles.push({...p,r:SEAT_RING.outer,maxY:.575,surface:true});
        circles.push({...p,r:PLANTER.r,maxY:PLANTER.top,surface:true});
        for(const s of ringSeats) {
          const n=faceDir(s.nx,s.nz);
          obbs.push({...world(x+s.x,z+s.z),hu:s.hu,hv:s.hv,ux:-n.faceZ,uz:n.faceX,maxY:.575,surface:true,seat:{canTurn:true}});
        }
        circles.push({...p,r:.38});
      }
      obstacle(0,-17.1,22,3.6);
      // Narrow tables along the shed side, clear of both central aisles.
      for(const z of [-7,0,7,14]) {
        for(const side of [-1,0,1]) {
          const height=side ? .48 : .81;
          box('dark',side ? .32 : .72,.07,2.5,10.65+side*.72,height,z);
          for(const dz of [-.95,.95]) box('steel',.08,height,.08,10.65+side*.72,height/2,z+dz);
        }
        obstacle(10.65,z,.72,2.5,{maxY:.85,surface:true});
        for(const side of [-1,1]) obstacle(10.65+side*.72,z,.32,2.5,{maxY:.52,surface:true,seat:{...faceDir(side,0),canTurn:true,table:true}});
      }
      box('paving',12,.06,3,0,.023,20.5);
      // Blue sheet awning along the white wing in the food-court drone shot.
      box('paving',3,.06,36,-13.5,.023,0);
      box('blue',3.2,.105,23,-13.32,3.24,4.5);
      for(let z=-6.9;z<16;z+=.26) box('steel',3.18,.033,.032,-13.32,3.305,z);
      for(const z of [-6.8,-1.2,4.5,10.2,15.8]) {
        post(-11.94,z,3.2);
        box('steel',3.08,.1,.075,-13.38,3.14,z);
      }
      box('steel',.13,.18,23,-11.79,3.15,4.5);
      // Paved strip alongside the court, toward the hall, with round tables.
      box('paving',5,.06,31,14.5,.019,1);
      for(const spot of STRIP_TABLES) {
        for(const [key,g] of roundTableSet()) add(key,transform(g.translate(spot.x,0,spot.z)));
        const table=roundTableColliders(f,spot);
        circles.push(...table.circles);
        obbs.push(...table.obbs);
      }
    } else if(f.id==='secFood') {
      // Engineering canteen. Engineering Cafe is the unit beside Sankar Catering.
      const tube=(k,a,b,r=.04)=>{
        const v=new THREE.Vector3(...a), delta=new THREE.Vector3(...b).sub(v);
        const g=new THREE.CylinderGeometry(r,r,delta.length(),r>.12?20:7);
        g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),delta.clone().normalize()));
        g.translate(...v.addScaledVector(delta,.5).toArray());
        if (k==='post' || k==='frame') shadeSupport(g,k==='frame');
        add(k,transform(g));
      };
      const floor = diningFloor();
      mats.post = new THREE.MeshStandardMaterial({
        map:enamel(tex.paint.map), bumpMap:tex.paint.bump, bumpScale:.002, vertexColors:true, roughness:.81
      });
      mats.frame.vertexColors = true;
      mats.tabletop = tableFinish();
      mats.frame.map = mats.post.map;
      mats.tile = tileRoof();
      mats.sankar = new THREE.MeshStandardMaterial({map:tex.paint.map,color:0xbe3030,roughness:.67});
      mats.truss = new THREE.MeshStandardMaterial({
        color:0x997862, map:tex.paint.map, roughness:.8, emissive:0x36281d
      });
      mats.serving = steelFinish();
      mats.orange.map = tex.paint.map;
      mats.orange.color.setHex(0xe55234);
      const cloth = membraneMap(tex.concrete.map);
      mats.membrane = new THREE.MeshStandardMaterial({
        map:cloth, emissiveMap:cloth, emissive:0x9b8a70, roughness:1, side:THREE.DoubleSide
      });
      const detail = pavingDetail(tex.concrete.map);
      mats.dining = new THREE.MeshStandardMaterial({
        map:floor.map, aoMap:detail, aoMapIntensity:.64, bumpMap:detail, bumpScale:.004, roughness:.94
      });
      box('dining',48,.08,22,6,.04,0);
      for(const x of [-10,0,10,20,28]){
        for(const z of x>10?[-5]:[-5,5]){
          const w=x===28?6:10;
          const shopSide = z>0;
          const slope = shopSide ? 0 : .32;
          const neck = shopSide ? 5.86 : 3.55;
          const axis = y => z+(y-neck)*slope;
          const shaft = (key, radius, low, high) =>
            tube(key,[x,low,axis(low)],[x,high,axis(high)],radius);
          const g=new THREE.PlaneGeometry(w,10,32,32).rotateX(-Math.PI/2);
          const p=g.attributes.position;
          for(let i=0;i<p.count;i++){
            const u=p.getX(i)*2/w,v=p.getZ(i)/5;
            const t=Math.min(1,Math.max(0,(Math.hypot(u,v)-.116)/.884));
            // The shop roof rises above the radial steel ties. The road
            // side instead drains into the wide collars.
            const sag=shopSide ? 1-Math.max(Math.abs(u),Math.abs(v)) : (1-t)**2.7;
            p.setY(i,4.85-(4.85-neck+slope*p.getZ(i))*sag+.22*(u*v)**2);
          }
          g.computeVertexNormals();
          add('membrane',transform(g.toNonIndexed().translate(x,0,z)));
          if (shopSide) {
            // Above the shop row the diagonal mast lands on the eaves.
            // Its upper end meets the raised fabric peak, clear of diners.
            const joint = [x,4.17,5.85];
            tube('truss',[x,3.03,7.35],joint,.09);
            tube('truss',joint,[x,neck,5],.08);
            for (const dx of [-w/2,w/2]) {
              for (const edge of [0,7.6]) {
                const end = [x+dx,4.4,edge];
                tube('truss',joint,end,.046);
                tube('truss',[x,neck-.08,5],end,.039);
              }
            }
          } else {
            shaft('post',.155,.01,2.85);
            shaft('post',.625,2.68,3.58);
            shaft('post',.638,2.66,2.69);
            shaft('steel',.62,2.7,2.725);
            shaft('post',.65,3.48,3.55);
            shaft('steel',.17,.08,.18);
            floor.shade(x,axis(.08)+.19,.94,1.35);
            floor.shade(x,axis(.08),.36,.38);
            obstacle(x,axis(.9),.32,.32+Math.abs(slope)*1.8);
          }
          box('truss',w,.09,.09,x,4.85,z-5);
          box('truss',.09,.09,10,x-w/2,4.85,z);
          // The photographed perimeter has inclined masts above the fabric,
          // tied back to the roof edge. Keep them outside the walking route.
          if(z===-5 && x!==28){
            tube('truss',[x-w/2,4.85,z-5],[x-w/2+1.25,6.65,z-3.8],.045);
            tube('truss',[x-w/2+1.25,6.65,z-3.8],[x-w/2+3.1,4.85,z-5],.025);
          }
          // Paired chords and diagonals make the exposed perimeter truss legible.
          box('truss',w,.065,.065,x,4.4,z-5);
          box('truss',.065,.065,10,x-w/2,4.4,z);
          for(let k=0;k<10;k++){
            const a=k%2?4.85:4.4, b=k%2?4.4:4.85;
            tube('truss',[x-w/2+k*w/10,a,z-5],[x-w/2+(k+1)*w/10,b,z-5],.026);
            tube('truss',[x-w/2,a,z-5+k],[x-w/2,b,z-4+k],.026);
          }
          for(const side of [-1,1]){
            const lx=x+side*w*.31,lz=z-3.25;
            tube('dark',[lx,shopSide?5.08:4.95,lz],[lx,4.08,lz],.012);
            const bell=new THREE.CylinderGeometry(.075,.195,.17,12);
            add('dark',transform(bell.translate(lx,4.02,lz)));
            cyl('lamp',.153,.012,lx,3.93,lz);
          }
          if (shopSide && x===10) {
            box('truss',.09,.09,10,15,4.85,5);
            box('truss',.065,.065,10,15,4.4,5);
          }
        }
      }
      // The exposed edge catches more daylight than the counter side.
      const slab = (x, height, depth, centre, thickness) => {
        const g = new RoundedBoxGeometry(2.9,thickness,depth,1,.009).translate(x,height,centre);
        const {position,normal} = g.attributes;
        const colors = new Float32Array(position.count*3);
        for (let i=0; i<position.count; i++) {
          const uv = g.attributes.uv;
          uv.setXY(i,uv.getX(i)+x*.17,uv.getY(i)*depth/.76+centre*.28);
          const sky = (10-position.getZ(i))/20;
          const end = Math.abs(position.getX(i))/15;
          const light = (.52+sky*sky+end**3*.48)*(normal.getY(i)>0 ? 1 : .64);
          colors.set([light,light*.98,light*.94],3*i);
        }
        g.setAttribute('color',new THREE.BufferAttribute(colors,3));
        add('tabletop',transform(g));
      };
      for(const x of [-12.6,-7.4,-2.6,2.6,7.4,12.6])for(const z of [-7.4,-2.4,1.25,4.9]){
        floor.tableShadow(x,z);
        slab(x,.81,.76,z,.055);
        for (const dz of [-.21,.21]) tube('steel',[x-1.28,.765,z+dz],[x+1.28,.765,z+dz],.022);
        for(const side of [-1,1]){
          slab(x,.49,.34,z+side*.78,.075);
          tube('frame',[x-1.15,.43,z+side*.78],[x+1.15,.43,z+side*.78],.035);
          for(const dx of [-1,1]){
            const bends = [[.32,.77],[.15,.39],[.14,.22],[.3,.13],[.65,.13],[.78,.21],[.82,.45]];
            const curve = new THREE.CatmullRomCurve3(bends.map(([offset,y]) =>
              new THREE.Vector3(x+dx,y,z+side*offset)));
            const frame = new THREE.TubeGeometry(curve,10,.032,6,false);
            shadeSupport(frame,true);
            add('frame',transform(frame));
          }
        }
        obstacle(x,z,2.9,.76,{maxY:.84,surface:true});
        for(const side of [-1,1]) obstacle(x,z+side*.78,2.9,.34,{maxY:.53,surface:true,seat:{...faceDir(0,side),canTurn:true,table:true}});
      }
      // A continuous row of service bays, beneath one low brown pitched awning.
      box('wall',30,3,.18,0,1.5,10.5);
      box('wall',.18,3,3,-15,1.5,9);
      box('wall',.18,3,3,15,1.5,9);
      // Overlapping courses on the shop roof, rising away from the fascia.
      box('awning',30.4,.14,3.95,0,3.63,8.92,-.34);
      const tiles = new THREE.PlaneGeometry(30.4,3.95);
      tiles.rotateX(-Math.PI/2-.34).translate(0,3.705,8.89);
      add('tile',transform(tiles));
      box('awning',30.4,.28,.16,0,2.91,7.05);
      const stock = rng(110718);
      for(const x of [-12,-6,0,6,12]){
        const trim=x===-12?'orange':x===0?'sankar':'dark';
        const open=x===-12 || x===0 || x===6;
        // The maintainer places Engineering Cafe beside Sankar Catering (#38).
        const cafe=x===-6;
        box(x===-12 || x===0 ? trim : 'wall',5.9,.98,.48,x,.52,7.62);
        box(trim,5.95,.16,.22,x,2.76,7.32);
        for(const dx of open || cafe ? [-2.93,2.93] : [-2.93,0,2.93]) box(trim,.105,1.78,.12,x+dx,1.87,7.31);
        box('serving',5.9,.08,.65,x,1.04,7.55);
        box('dark',5.9,.025,.08,x,.993,7.37);
        box('dark',5.9,.085,.055,x,.12,7.36);
        for (let i=1; i<5; i++) box(trim,.014,.8,.015,x-2.95+i*1.18,.57,7.374);
        box('dark',5.85,2.18,.1,x,1.92,10.32);
        floor.shade(x,7.4,4,.86);
        if (open) {
          box('dark',5.86,.08,3,x,2.84,8.83);
          // The glass leaves a gap in the middle to hand food through.
          for (const dx of [-2.03,2.03]) box('window',1.66,1.25,.018,x+dx,1.71,7.9);
          for (const dx of [-2.86,2.86]) box('dark',.09,1.86,2.9,x+dx,1.94,8.9);
          // Keep the opening clear between the two shelf stacks.
          for (const dx of [-1.95,1.95]) {
            for (let row=0; row<3; row++) {
              const y=1.12+row*.41;
              box('wood',1.67,.045,.46,x+dx,y,9.78);
              for (let i=0; i<7; i++) {
                const h=.13+stock()*.2;
                const color=['maroon','yellow','wall','wood'][Math.floor(stock()*4)];
                const px=x+dx-.66+i*.22;
                if (i%3===row) {
                  cyl(color,.078,h,px,y+.02+h/2,9.74);
                  cyl('counter',.08,.02,px,y+.025+h,9.74);
                } else {
                  box(color,.17,h,.2,px,y+.02+h/2,9.74);
                  box('counter',.125,h*.34,.004,px,y+.02+h*.57,9.638);
                }
              }
            }
          }
          for (const dx of [-2.32,-1.78,1.55,2.06]) {
            const h=.18+stock()*.19;
            cyl('serving',.15,h,x+dx,1.08+h/2,7.66);
            cyl('dark',.154,.016,x+dx,1.08+h,7.66);
            cyl('serving',.16,.025,x+dx,1.1+h,7.66);
            cyl('dark',.035,.034,x+dx,1.13+h,7.66);
          }
        } else if (cafe) {
          // A storefront photo (date unknown) shows an open counter, a steel and
          // glass display case and an orange fruit mural with shelves inside.
          box('dark',5.86,.08,3,x,2.84,8.83);
          for (const dx of [-2.86,2.86]) box('dark',.09,1.86,2.9,x+dx,1.94,8.9);
          box('steel',1.7,.06,.62,x+1.9,1.11,7.62);
          box('window',1.66,.5,.58,x+1.9,1.37,7.62);
          box('steel',1.7,.04,.62,x+1.9,1.64,7.62);
          for (const [dx,h] of [[-2.3,.3],[-1.75,.24],[-1.2,.3]]) {
            cyl('serving',.15,h,x+dx,1.08+h/2,7.66);
            cyl('dark',.154,.016,x+dx,1.08+h,7.66);
          }
          for (const y of [1.45,1.95]) box('wood',4.8,.045,.3,x,y,10.1);
          const mural=document.createElement('canvas');mural.width=1024;mural.height=320;
          const art=mural.getContext('2d');
          const warm=art.createLinearGradient(0,0,0,320);
          warm.addColorStop(0,'#f2b43c');warm.addColorStop(1,'#e27a24');
          art.fillStyle=warm;art.fillRect(0,0,1024,320);
          for(let i=0;i<14;i++){
            const u=40+i*72, v=120+70*Math.sin(i*1.7), r=24+10*Math.abs(Math.cos(i*2.3));
            art.fillStyle=['#c6283a','#7eb342','#f7d34a','#d9462b'][i%4];
            art.beginPath();art.arc(u,v,r,0,2*Math.PI);art.fill();
          }
          art.fillStyle='#d79a2a';art.beginPath();art.ellipse(300,190,40,66,0,0,2*Math.PI);art.fill();
          art.fillStyle='#4f8a34';
          for(const d of [-22,0,22]){art.beginPath();art.moveTo(300,128);art.lineTo(300+d,66);art.lineTo(306+d*.6,128);art.fill();}
          const map=new THREE.CanvasTexture(mural);map.colorSpace=THREE.SRGBColorSpace;
          scene.add(new THREE.Mesh(transform(new THREE.PlaneGeometry(5.66,1.78).rotateY(Math.PI).translate(x,1.92,10.26)),
            new THREE.MeshStandardMaterial({map,roughness:.85})));
        } else {
          box('window',5.84,1.68,.035,x,1.85,7.35);
          for(let y=1.12;y<2.5;y+=.13) box('steel',5.62,.018,.025,x,y,10.25);
        }
        obstacle(x,9,5.95,3);
      }
      // Facing the counters, local x decreases from GG towards the gate.
      // The photograph establishes the order but not the individual widths.
      function shopSign(x, width, shop) {
        const catering = shop==='sankar';
        const fascia = document.createElement('canvas');
        fascia.width = 1024;
        fascia.height = 128;
        const label = fascia.getContext('2d');
        const finish = label.createLinearGradient(0,0,0,128);
        const burgundy = shop!=='cassandra';
        finish.addColorStop(0,burgundy ? '#351321' : '#843322');
        finish.addColorStop(.28,burgundy ? '#66203c' : '#cb5036');
        finish.addColorStop(1,burgundy ? '#48152b' : '#a53828');
        label.fillStyle = finish;
        label.fillRect(0, 0, 1024, 128);
        label.textAlign = 'center';
        label.shadowColor = '#240e0b';
        label.shadowBlur = 6;
        label.shadowOffsetY = 4;
        if (shop==='gg') {
          label.fillStyle='#191c38';
          for (const u of [0,846]) label.fillRect(u,0,178,128);
          label.fillStyle='#f1d199';
          label.font='italic bold 81px Georgia';
          label.fillText('GG',285,85,183);
          label.font='bold 59px Arial';
          label.fillText('RESTAURANT',600,85,433);
          label.fillStyle='#f3e5c8';
          label.font='italic 17px Georgia';
          label.fillText('Once you try it, you will love it',626,110,380);
          for (const u of [89,935]) {
            label.fillStyle='#b02132';
            label.fillRect(u-76,22,152,54);
            label.fillStyle='#fff6ea';
            label.font='italic bold 34px Arial';
            label.fillText('CAMPA',u,62);
            label.font='bold 15px Arial';
            label.fillText('GG RESTAURANT',u,111);
          }
        } else if (catering) {
          label.fillStyle='#ffda39';
          label.font='900 77px Arial';
          label.fillText('SANKAR CATERING',524,79,810);
          label.fillStyle='#fff9ed';
          label.font='bold 72px Georgia';
          label.fillText('S',56,70);
          label.fillStyle='#ffcc38';
          label.fillText('C',58,116);
          label.shadowBlur=0;
          label.shadowOffsetY=0;
          label.font='bold 16px Arial';
          ['TIFFIN','LUNCH','DINNER','CHINESE','BIRIYANI'].forEach((meal,i)=>{
            const u=110+i*165;
            label.fillStyle='#fff1ec';
            label.fillRect(u,92,159,28);
            label.fillStyle='#73182a';
            label.fillText(meal,u+79,112);
          });
          for (const u of [961,1002]) for (const v of [35,91]) {
            label.beginPath();
            label.arc(u,v,20,0,Math.PI*2);
            label.fillStyle='#fff7e7';
            label.fill();
            label.beginPath();
            label.arc(u,v,15,0,Math.PI*2);
            label.fillStyle=v===35?'#d08838':'#a79c51';
            label.fill();
          }
        } else if (shop==='cafe') {
          // Yellow board with red lettering and the menu line, as photographed.
          label.shadowBlur=0;
          label.shadowOffsetY=0;
          const board=label.createLinearGradient(0,0,1024,128);
          board.addColorStop(0,'#f6dc4a');
          board.addColorStop(1,'#e9c02f');
          label.fillStyle=board;
          label.fillRect(0,0,1024,128);
          label.fillStyle='#c42d3c';
          for (let i=0; i<6; i++) {
            const a=i*Math.PI/3;
            label.beginPath();
            label.arc(52+11*Math.cos(a),40+11*Math.sin(a),9,0,Math.PI*2);
            label.fill();
          }
          label.font='bold 66px Georgia';
          label.fillText("ENGINEER'S",335,70,480);
          label.fillStyle='#a92638';
          label.font='bold 52px Georgia';
          label.fillText("Cafe's Corner",790,68,380);
          label.fillStyle='#4a3520';
          label.font='bold 19px Arial';
          label.fillText('JUICES  |  SANDWITCH  |  CAKES  |  ICE CREAM  |  BURGER  |  TEA  |  COFFEE',512,112,980);
        } else {
          label.fillStyle = '#fff1dc';
          label.font = '83px Arial';
          label.fillText('Cassandra', 535, 93);
          label.beginPath();
          label.arc(184,64,62,0,2*Math.PI);
          label.fill();
          label.strokeStyle = '#732c1a';
          label.lineWidth = 6;
          label.beginPath();
          label.arc(184,64,37,.68,3.56);
          label.stroke();
          label.beginPath();
          label.ellipse(184,64,28,9,.3,0,Math.PI*2);
          label.stroke();
          label.fillStyle='#60723b';
          label.beginPath();
          label.ellipse(202,42,19,8,-.78,0,Math.PI*2);
          label.fill();
          label.fillStyle='#fff1dc';
          for (const u of [860,946]) {
            label.fillRect(u-33,31,66,66);
            label.fillStyle = '#bd642a';
            label.beginPath();
            label.ellipse(u,65,22,12,0,0,Math.PI*2);
            label.fill();
            label.fillStyle = '#543524';
            label.beginPath();
            label.arc(u,66,23,0,Math.PI);
            label.fill();
            label.fillStyle = '#fff1dc';
          }
        }
        const map = new THREE.CanvasTexture(fascia);
        map.colorSpace = THREE.SRGBColorSpace;
        const panel = new THREE.PlaneGeometry(width,.74).rotateY(Math.PI).translate(x,2.67,6.88);
        scene.add(new THREE.Mesh(transform(panel), new THREE.MeshStandardMaterial({map,emissiveMap:map,emissive:0xffffff,emissiveIntensity:catering ? .94 : .36,roughness:.68})));
      }
      shopSign(-12,5.96,'cassandra');
      shopSign(-6,5.96,'cafe');
      shopSign(0,6,'sankar');
      shopSign(6,5.96,'gg');
      const skirt = document.createElement('canvas');
      skirt.width = 1024;
      skirt.height = 144;
      const print = skirt.getContext('2d');
      print.fillStyle='#39231d';
      print.fillRect(0,0,1024,144);
      print.fillStyle='#eed09b';
      print.fillRect(0,0,1024,30);
      print.fillStyle='#432421';
      print.font='bold 22px Arial';
      for (let i=0; i<5; i++) print.fillText('GG RESTAURANT',i*205+5,23);
      print.textAlign='center';
      print.font='bold 48px Georgia';
      print.fillStyle='#f7e4b9';
      print.fillText('LIFE',512,98);
      // Small food panels on the lower counter, simplified at walking scale.
      const foodColors=['#ca8341','#7f4922','#b96533','#e4b865'];
      for (let i=0; i<12; i++) {
        const x=38+i*69+(i>=6?188:0);
        for (const y of [61,114]) {
          print.strokeStyle='#dfba83';
          print.strokeRect(x-31,y-24,62,48);
          print.fillStyle='#ebd8b6';
          print.beginPath();
          print.ellipse(x,y,24,18,0,0,Math.PI*2);
          print.fill();
          for (let j=0; j<46; j++) {
            const angle=stock()*Math.PI*2, r=Math.sqrt(stock());
            print.fillStyle=foodColors[Math.floor(stock()*4)];
            print.fillRect(x+18*r*Math.cos(angle)-2,y+13*r*Math.sin(angle)-2,5,5);
          }
        }
      }
      const skirtMap=new THREE.CanvasTexture(skirt);
      skirtMap.colorSpace=THREE.SRGBColorSpace;
      const skirtFace=new THREE.PlaneGeometry(5.87,.86).rotateY(Math.PI).translate(6,.56,7.35);
      scene.add(new THREE.Mesh(transform(skirtFace),new THREE.MeshStandardMaterial({
        map:skirtMap,roughness:.76,emissiveMap:skirtMap,emissive:0x59534b
      })));
      // Scalloped flower strings visible across the Sankar window.
      for (let i=0; i<6; i++) {
        const x = i-3;
        const strand = new THREE.QuadraticBezierCurve3(
          new THREE.Vector3(x,2.32,7.16),new THREE.Vector3(x+.5,1.52,7.13),
          new THREE.Vector3(x+1,2.32,7.16));
        add('orange',transform(new THREE.TubeGeometry(strand,16,.032,5,false)));
        for (let j=1; j<12; j+=2) {
          const p=strand.getPoint(j/12);
          cyl('yellow',.04,.066,p.x,p.y,p.z);
        }
      }
      // Construction yard west of Cassandra, from the 15 Dec 2026 clips (#54).
      // Every size and position below is an estimate from handheld video.
      turnstiles.push(...buildCanteenWorks({add,box,tube,obstacle,transform,circles,world,scene,mats,angle}));
      // Temporary hoarding, no assumed shops on the two construction plots.
      for(let i=0;i<12;i++)box('green',.11,2.15,.98,-34,1.1,12+i);
      obstacle(-34,17.5,.15,12);
    } else if(f.id==='roadFood') {
      // Shed, fence and kiosks follow night photos of December 2026; sizes are estimates.
      box('paving',39,.08,15,0,.04,0);
      const painted=[], glow=[], net=[], signs=[];
      const paint=(g,color)=>{
        const c=new THREE.Color(color), n=g.index?g.toNonIndexed():g;
        const values=new Float32Array(n.attributes.position.count*3);
        for(let i=0;i<values.length;i+=3) c.toArray(values,i);
        n.setAttribute('color',new THREE.BufferAttribute(values,3));
        painted.push(transform(n));
      };
      const block=(color,w,h,d,x,y,z)=>paint(new THREE.BoxGeometry(w,h,d).translate(x,y,z),color);
      const rail=(color,r,len,x,y,z,flat)=>paint(new THREE.CylinderGeometry(r,r,len,8).rotateZ(flat?Math.PI/2:0).translate(x,y,z),color);

      // Chain mesh on round green posts with a top rail, open at the two entries.
      for (const [a,b] of [[-19,-12],[-8,-2],[2,19]]) {
        const bays=Math.ceil((b-a)/2.4);
        for (let i=0; i<=bays; i++) rail('#3f8a62',.035,1.84,a+(b-a)*i/bays,.92,-8.4);
        for (const y of [.12,1.8]) rail('#3f8a62',.024,b-a,(a+b)/2,y,-8.4,true);
        const g=new THREE.PlaneGeometry(b-a,1.68).translate((a+b)/2,.96,-8.4), uv=g.attributes.uv;
        for (let i=0; i<uv.count; i++) uv.setXY(i,uv.getX(i)*(b-a)/.12,uv.getY(i)*14);
        net.push(transform(g));
        obstacle((a+b)/2,-8.4,b-a,.1);
      }

      // A low-pitched sheet roof with its light steel truss underneath.
      const roofY=z=>3.9-Math.abs(z)*.08;
      const beam=(a,b,t=.05)=>{
        const from=new THREE.Vector3(...a), to=new THREE.Vector3(...b);
        const g=new THREE.BoxGeometry(t,t,from.distanceTo(to));
        g.lookAt(to.clone().sub(from)); g.translate(...from.add(to).multiplyScalar(.5).toArray());
        add('white',transform(g));
      };
      for (const side of [-1,1]) {
        const g=new THREE.PlaneGeometry(29.6,6.7).rotateX(-Math.PI/2).translate(4.3,0,side*3.35);
        const p=g.attributes.position;
        for (let i=0; i<p.count; i++) p.setY(i,roofY(p.getZ(i)));
        g.computeVertexNormals(); add('block',transform(g));
      }
      const frames=[-10,-4,4,10,18];
      for (const z of [-5.8,5.2]) {
        for (const x of frames) post(x,z,3.0);
        const top=roofY(z)-.06, low=3.0;
        beam([-10.4,top,z],[19,top,z],.07); beam([-10.4,low,z],[19,low,z],.07);
        for (let x=-10.4, i=0; x<18.6; x+=.7, i++) beam([x,i%2?top:low,z],[Math.min(19,x+.7),i%2?low:top,z],.035);
      }
      for (const x of frames) {
        beam([x,3.0,-5.8],[x,3.0,5.2]);
        for (const side of [-1,1]) beam([x,roofY(0)-.06,0],[x,roofY(6.7)-.06,side*6.7]);
        for (const z of [-4,-2,0,2,4]) beam([x,3.0,z],[x,roofY(z)-.06,z],.035);
        for (const [a,b] of [[-4,-2],[-2,0],[2,0],[4,2]]) beam([x,3.0,a],[x,roofY(b)-.06,b],.035);
      }
      for (const z of [-5.75,-1.6,2.6]) for (const x of [-7,1,7,14]) {
        glow.push(transform(new THREE.BoxGeometry(1.2,.06,.06).translate(x,2.93,z)));
        block('#55595a',1.3,.05,.11,x,2.98,z);
      }

      for (const x of [-6,6.8,13.6]) for (const z of [-2.6,1.2]) {
        box('dark',3.2,.08,.75,x,.79,z);
        for (const dx of [-1.2,1.2]) box('steel',.07,.75,.07,x+dx,.4,z);
        obstacle(x,z,3.2,.75,{maxY:.84,surface:true});
        for (const dz of [-.8,.8]) {
          box('dark',3.2,.07,.3,x,.48,z+dz);
          for (const dx of [-1.2,1.2]) { box('steel',.06,.45,.06,x+dx,.25,z+dz); box('steel',.05,.05,.8,x+dx,.3,z+dz/2); }
          obstacle(x,z+dz,3.2,.3,{maxY:.52,surface:true,seat:{...faceDir(0,Math.sign(dz)),canTurn:true,table:true}});
        }
      }

      // Two shut kiosks west of the shed: a blue one with its name board and a brown one.
      for (const [x,w,body,shutter] of [[-13,4.2,'#1f6fbd','#2a80c8'],[-17.1,3.5,'#6b4434','#80503a']]) {
        block(body,w,2.55,2.5,x,1.35,-4.6);
        block('#2b3033',w+.3,.1,3,x,2.72,-4.75);
        block(shutter,w-.5,1.4,.05,x,1.7,-5.87);
        for (let y=1.08; y<2.36; y+=.14) block(body,w-.5,.02,.03,x,y,-5.9);
        block('#c9c7bd',w-.2,.07,.3,x,.99,-5.98);
        for (const dx of [-.5,.5]) block(body,.09,1.45,.1,x+dx*(w-.3),1.7,-5.9);
        obstacle(x,-4.6,w,2.5);
        for (const dx of [-.8,.8]) block('#4a4f52',.07,.55,.07,x+dx,3.0,-5.9);
      }
      // White cabinet by the fence.
      block('#d8d9d3',.95,1.75,.5,3.4,.96,-7.55);
      block('#777b7a',.04,1.55,.02,3.4,.96,-7.81);
      obstacle(3.4,-7.55,.95,.5);
      // Tied green sacks at the west end.
      for (const [x,z,s] of [[-18.3,-7.4,1],[-17.55,-7.6,.85],[-17.9,-6.8,.9]]) {
        paint(new THREE.SphereGeometry(.38,10,7).scale(s,.85*s,s).translate(x,.36*s,z),'#2f8c68');
        paint(new THREE.ConeGeometry(.13*s,.24*s,7).translate(x,.76*s,z),'#3b9a75');
        obstacle(x,z,.65*s,.65*s,{maxY:.7*s,surface:true});
      }

      // One sheet of lettering: the two name boards on top, the safety board below.
      const plate=(w,h,x,y,z,u0,v0,u1,v1)=>{
        const g=new THREE.PlaneGeometry(w,h), uv=g.attributes.uv;
        for (let i=0; i<uv.count; i++) uv.setXY(i,u0+uv.getX(i)*(u1-u0),v0+uv.getY(i)*(v1-v0));
        signs.push(transform(g.rotateY(Math.PI).translate(x,y,z)));
      };
      plate(2.5,1.0,-13,3.45,-5.94,0,.5,.625,1);
      plate(1.9,.95,-17.1,3.45,-5.94,.625,.5,1,1);
      for (const x of [-6,12.4]) plate(.62,.5,x,1.4,-8.46,0,0,.3,.5);
      let lettering=null;
      if (typeof document !== 'undefined') {
        const canvas=document.createElement('canvas'); canvas.width=1024; canvas.height=512;
        const c=canvas.getContext('2d'); c.textAlign='center'; c.textBaseline='middle';
        c.fillStyle='#24308c'; c.fillRect(0,0,640,256);
        c.strokeStyle='#8f9ad8'; c.lineWidth=8; c.strokeRect(12,12,616,232);
        c.fillStyle='#f4f4f8'; c.font='bold 68px sans-serif'; c.fillText('வீரா கேட்டரிங்',320,88,580);
        c.font='bold 62px sans-serif'; c.fillText('VEERA CATERING',320,186,590);
        // The red board's lettering cannot be read, so it stays as pale bars.
        c.fillStyle='#8e2a2c'; c.fillRect(640,0,384,256);
        c.fillStyle='#d9b9b4'; c.fillRect(690,62,284,46); c.fillRect(730,146,204,30);
        c.fillStyle='#f2cf1d'; c.fillRect(0,256,307,256);
        c.fillStyle='#1c1c1a'; c.beginPath(); c.arc(153,342,62,0,Math.PI*2); c.fill();
        c.fillStyle='#f2cf1d'; c.beginPath(); c.arc(153,342,34,0,Math.PI*2); c.fill();
        c.fillStyle='#1c1c1a'; c.font='bold 34px sans-serif'; c.fillText('FOR YOUR SAFETY',153,458,290);
        lettering=new THREE.CanvasTexture(canvas); lettering.colorSpace=THREE.SRGBColorSpace; lettering.anisotropy=8;
      }

      // Diamond mesh cut out of one tile; each wire is about 8 mm thick.
      const size=32, texels=new Uint8Array(size*size*4);
      for (let y=0; y<size; y++) for (let x=0; x<size; x++) {
        const wire=(x+y)%size<3 || (x-y+size)%size<3;
        texels.set([255,255,255,wire?255:0],4*(y*size+x));
      }
      const weave=new THREE.DataTexture(texels,size,size);
      Object.assign(weave,{wrapS:THREE.RepeatWrapping,wrapT:THREE.RepeatWrapping,magFilter:THREE.LinearFilter,minFilter:THREE.LinearMipmapLinearFilter,generateMipmaps:true,anisotropy:8,needsUpdate:true});
      for (const [name,geos,material,cast] of [
        ['painted',painted,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.7}),true],
        ['tubes',glow,new THREE.MeshBasicMaterial({color:0xf2f5ff}),false],
        ['mesh',net,new THREE.MeshStandardMaterial({map:weave,color:0x4f9a72,alphaTest:.12,side:THREE.DoubleSide,roughness:.6}),false],
        ['signs',signs,new THREE.MeshStandardMaterial(lettering?{map:lettering,emissiveMap:lettering,emissive:0x3a3a3a,roughness:.6}:{color:0x24308c}),false],
      ]) {
        const joined=new THREE.Mesh(mergeGeometries(geos),material);
        geos.forEach(g=>g.dispose());
        joined.name='road-food-'+name; joined.castShadow=cast; joined.receiveShadow=true; scene.add(joined);
      }
    } else if(f.id==='drumFood') {
      box('paving',19,.08,15,0,.04,0);
      for(const x of [-9,9]) for(const z of [-7,7]) post(x,z,3.5);
      const net=new THREE.PlaneGeometry(18,14,20,16).rotateX(-Math.PI/2);
      const pos=net.attributes.position;
      for(let i=0;i<pos.count;i++) pos.setY(i,3.55-.44*(1-(pos.getX(i)/9)**2)*(1-(pos.getZ(i)/7)**2));
      net.computeVertexNormals();add('green',transform(net));
      mats.green.transparent=true;mats.green.opacity=.77;
      for(const z of [-7,7]) box('steel',18,.07,.07,0,3.53,z);
      for(const x of [-9,9]) box('steel',.07,.07,14,x,3.53,0);
      for(const x of [-5,0,5]) for(const z of [-3,3]) {
        cyl('wood',.7,.1,x,.8,z);cyl('steel',.07,.75,x,.4,z);
        for(const dx of [-1.25,1.25]) {cyl(x===0?'blue':x<0?'red':'yellow',.47,.68,x+dx,.34,z);cyl('dark',.48,.06,x+dx,.7,z);}
        circles.push({...world(x,z),r:.7,maxY:.85,surface:true});
        for(const dx of [-1.25,1.25]) circles.push({...world(x+dx,z),r:.48,maxY:.73,surface:true,seat:{...faceDir(Math.sign(dx),0),canTurn:true,table:true}});
      }
      stall(0,6,6,2);
    } else {
      box('paving',23,.08,9,0,.04,0);
      for(const x of [-7,0,7]) stall(x,2,6,4);
      for(const x of [-7,0,7]) {box('blue',6,.35,.08,x,3.1,-.04);box('steel',5.8,.06,.08,x,2.65,-.05);}
    }
  }
  for(const [key,geos] of Object.entries(all)) {
    const merged=mergeGeometries(geos); geos.forEach(g=>g.dispose());
    if(!merged) throw new Error('Could not merge food court geometry for '+key);
    if(key==='paving'){
      const {position,uv}=merged.attributes;
      for(let i=0;i<uv.count;i++) uv.setXY(i,position.getX(i)/3,-position.getZ(i)/3);
    }
    const mesh=new THREE.Mesh(merged,mats[key]);mesh.castShadow=key!=='paving' && key!=='dining';mesh.receiveShadow=true;scene.add(mesh);
  }
  return {circles,boxes,obbs,trees,turnstiles};
}
