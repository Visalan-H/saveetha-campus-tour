import * as THREE from 'three';
import { BLOCK, COLLEGE_ENTRY, blockObb, blockToWorld, galleryObbs } from './site.js';
import { MeshBuilder, cap, rect, box, footprint, loopWalls, loopBand } from './geometry.js';
import { concreteMaterial, mesh, NIGHT } from './materials.js';
import { solarArray } from './ring.js';
import { buildDrum } from './drum.js';
import { entryDoors } from './entry.js';
import { buildInterior } from './interior.js';
import { buildCourtyards } from './courtyard.js';
import { GREY_COURT, REAR_COURT, rearPlanterRun } from './court-rear.js';
import { buildSmallCourts } from './court-small.js';
import { buildMiddleCourts } from './court-middle.js';

const PARAPET = 0.9;

// The orange flanks beside the drum are solid. The thin join between them is
// left open because the lobby corridor passes through it.
export function flankObbs() {
  return BLOCK.flanks.filter((f) => f.kind !== 'join').map((f) => blockObb(f.u0, f.u1, f.v0, f.v1));
}

// Window recesses face out from the perimeter. Each sill sits proud of the
// wall, so it casts a real shadow when seen along the side of the wing.
function wingWindows(group, loop, B) {
  const parts = [];
  for(const {a,b,kind} of loop) {
    if(kind==='join') continue;
    const len=Math.hypot(b[0]-a[0],b[1]-a[1]);
    if(len<2.4) continue;
    const dx=(b[0]-a[0])/len, dz=(b[1]-a[1])/len;
    const count=Math.max(1,Math.round(len/(kind==='orange'? 3.35:3.05)));
    const pitch=len/count;
    const w=Math.min(pitch*.67,kind==='orange'?1.27:1.92);
    const h=kind==='orange'?1.48:1.68;
    for(let i=0;i<count;i++) for(let k=0;k<B.floors;k++){
      // The orange end wall has alternating offset window rows in the
      // frontage photograph; the long white elevations retain aligned rows.
      const stagger = kind==='orange' && count>1 ? (k%2 ? .16 : -.16)*pitch : 0;
      const along=(i+.5)*pitch+stagger, y=k*B.floorH+1.83;
      const piece=(u,v,depth,width,height,thickness,color)=>{
        const x=a[0]+dx*(along+u)+dz*depth;
        const z=a[1]+dz*(along+u)-dx*depth;
        const m=new THREE.Matrix4().makeRotationY(-Math.atan2(dz,dx));
        m.scale(new THREE.Vector3(width,height,thickness)).setPosition(x,y+v,z);
        parts.push({m,color});
      };
      const shade=(k*17+i*13)%11;
      piece(0,0,.036,w,h,.06,shade<2?'#817f71':shade<5?'#384347':'#243136');
      for(const side of [-1,1]) piece(side*w/2,0,.105,.105,h+.1,.21,'#e6dfd1');
      piece(0,h/2,.165,w+.22,.11,.34,'#eae4d7');
      piece(0,-h/2,.115,w+.2,.12,.24,'#b2ada2');
      piece(0,0,.084,.046,h,.04,'#9faaa9');
      if(kind!=='orange') piece(0,h*.26,.085,w,.04,.045,'#939e9c');
    }
  }
  const windowMat=new THREE.MeshStandardMaterial({roughness:.74});
  // Dark panes are glass. After dark a seeded share of the rooms behind them glows.
  windowMat.onBeforeCompile=(sh)=>{
    sh.uniforms.uNight=NIGHT;
    sh.vertexShader='varying float vRoom;\n'+sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      vRoom = 0.;
      #if defined(USE_INSTANCING) && defined(USE_INSTANCING_COLOR)
        vec3 ip = instanceMatrix[3].xyz;
        float h = fract(sin(dot(floor(ip * .5), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
        float glass = step(dot(instanceColor, vec3(.3, .59, .11)), .25);
        vRoom = glass * step(.48, h) * (.55 + .45 * fract(h * 7.));
      #endif`);
    sh.fragmentShader='uniform float uNight;\nvarying float vRoom;\n'+sh.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
      totalEmissiveRadiance += mix(vec3(1., .84, .62), vec3(.86, .92, 1.), step(.75, vRoom)) * vRoom * uNight * 2.4;`);
  };
  windowMat.customProgramCacheKey=()=>'room-windows';
  const windows=new THREE.InstancedMesh(new THREE.BoxGeometry(),windowMat,parts.length);
  parts.forEach(({m,color},i)=>{windows.setMatrixAt(i,m); windows.setColorAt(i,new THREE.Color(color));});
  windows.name='wing-window-surrounds';
  windows.castShadow=windows.receiveShadow=true;
  group.add(windows);
}

// The block's own colliders: walls, flanks, garden rails, ramp rails, entrance
// pots and drum columns. They need no DOM, so tests check the set buildBlock uses.
export function blockColliders() {
  const B = BLOCK, D = B.drum, garden = B.courts[GREY_COURT];
  // The wing behind the drum holds the walkable corridor; the interior supplies its walls.
  const obbs = B.wings.filter((w) => !(w.u0 === 23 && w.u1 === 41))
    .flatMap(w=>w.u0===-70 ? galleryObbs() : [blockObb(w.u0,w.u1,w.v0,w.v1)]);
  obbs.push(...flankObbs());
  for(const v of [garden.v0+.45,garden.v1-.45])
    obbs.push(blockObb(garden.u0+1,garden.u1-1,v-.42,v+.42));
  const rearRun=rearPlanterRun(B.courts[REAR_COURT]);
  obbs.push(blockObb(rearRun.u0,rearRun.u1,rearRun.v0,rearRun.v1));
  for (const x of [COLLEGE_ENTRY.rampX0,COLLEGE_ENTRY.rampX1]) {
    const v=D.v-x;
    obbs.push({ ...blockObb(COLLEGE_ENTRY.originU+COLLEGE_ENTRY.landingEnd,COLLEGE_ENTRY.originU+COLLEGE_ENTRY.outerEnd,v-.05,v+.05), maxY: .55 });
  }
  const circles=[];
  for (const x of COLLEGE_ENTRY.potCenters) {
    circles.push({ ...blockToWorld(COLLEGE_ENTRY.originU + COLLEGE_ENTRY.potDepth, -x), r: .235, maxY: .62 });
  }
  for(let i=0;i<D.columns;i++){
    const phi=-D.half+.06+i*(2*D.half-.12)/(D.columns-1);
    circles.push({...blockToWorld(D.u+D.colR*Math.cos(phi),D.v+D.colR*Math.sin(phi)),r:.52});
  }
  return { obbs, circles };
}

export function buildBlock(tex, quality) {
  const B = BLOCK;
  const H = B.height;
  const group = new THREE.Group();
  group.name = 'curved-block';
  group.position.set(B.x, 0, B.z);
  group.rotation.y = -B.a;

  const roof = new MeshBuilder();
  const trim = new MeshBuilder();
  const fac = { su: 12, sv: 4 * B.floorH };
  const fp = footprint([...B.flanks, ...B.wings]);
  const perimeter = fp.loops.find(l=>l.some(e=>e.a[0]===-70));
  wingWindows(group,perimeter,B);
  const outer = new MeshBuilder(), ends = new MeshBuilder();
  const isJoin = (k) => k === 'join';
  for (const loop of fp.loops) {
    // The courtyard elevations are constructed as recessed open galleries.
    if (loop === perimeter) loopWalls(k=>isJoin(k)?null:k==='orange'?ends:outer, loop, 0, H, fac);
    loopBand(trim, loop, H, H + PARAPET, 0.3, 0.06, { bottom: false, skip: isJoin });
    loopBand(trim, loop, 3.2, 3.75, 0, 0.14, { inner: false, skip: isJoin });
  }
  for (const c of fp.cells) cap(roof, rect(c.u0, c.u1, c.v0, c.v1), H);

  const cores = [[-37, -33, 7, 5], [-37, 33, 7, 5], [-63, 0, 5, 8]];
  for (const [u, v, w, d] of cores) box(trim, u - w / 2, u + w / 2, H, H + 3.4, v - d / 2, v + d / 2, { faces: 'tnsew' });

  const panels = [];
  const D = B.drum;
  const nearCore = (u, v) => cores.some(([cu, cv, w, d]) => Math.abs(u - cu) < w / 2 + 1.6 && Math.abs(v - cv) < d / 2 + 1.2) || Math.hypot(u - D.u, v - D.v) > D.r - 1.6 && u > D.backU - 4;
  for (const w of B.wings) {
    if (!w.solar) continue;
    for (let v = w.v0 + 1.6; v < w.v1 - 1.2; v += 1.3) {
      if ((v - w.v0 - 1.6) % 7.8 > 6.4) continue;
      for (let u = w.u0 + 2; u < w.u1 - 1.6; u += 2.05) {
        if ((u - w.u0 - 2) % 14.35 > 12.2 || nearCore(u, v)) continue;
        panels.push({ x: u, y: H + 0.32, z: v, yaw: 0 });
      }
    }
  }

  const beds=[];
  group.add(buildCourtyards(B, tex, beds, quality));
  group.add(buildSmallCourts(B, tex, quality));
  const middle = buildMiddleCourts(tex, quality);
  group.add(middle.group);
  const drum = buildDrum(B.drum, H, tex, roof);
  panels.push(...drum.panels);

  const roofMat = concreteMaterial(tex, '#a55f46', { roughness: 0.93 });
  const trimMat = concreteMaterial(tex, '#f3eee4', { paint: true });

  group.add(mesh(outer.build(),concreteMaterial(tex,'#eae8dd',{paint:true}),{name:'outer-wings'}));
  group.add(mesh(ends.build(),concreteMaterial(tex,'#c9673b',{paint:true}),{name:'terracotta-ends'}));
  group.add(mesh(roof.build(), roofMat, { name: 'roof', cast: false }));
  group.add(mesh(trim.build(), trimMat, { name: 'parapets' }));
  for (const m of drum.meshes) group.add(m);
  group.add(solarArray(panels));

  const doors=entryDoors(true);
  doors.rotation.y=Math.PI/2;
  doors.position.set(COLLEGE_ENTRY.originU,.45,D.v);
  group.add(doors);
  const inside = buildInterior(tex);
  const shell = blockColliders();
  const circles=[...inside.colliders.circles,...beds,...shell.circles];
  return { group, interior: inside.group, colliders: { obbs: [...shell.obbs, ...inside.colliders.obbs, ...middle.colliders.obbs], circles, arcs: inside.colliders.arcs } };
}
