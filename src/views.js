import { GATE as gate, blockToWorld } from './site.js';
function collegeStop(title,sub,u,v) {
  const p=blockToWorld(u,v), camera=blockToWorld(u+6,v+4);
  return {title,sub,walkFirst:true,target:[p.x,3,p.z],pos:[camera.x,53,camera.z],
    min:36,max:155,fog:[125,480],shadow:[p.x,p.z,60]};
}
import { FOOD_VIEWS } from './food-sites.js';

export const VIEWS = {
  canteenPath: collegeStop('Canteen walk','Benches round the garden beside the engineering wing · Estimated layout',56,-46),
  lobby: collegeStop('College lobby','Reception and trophy displays / Estimated layout',55,0),
  classroom: collegeStop('Classroom','Engineering College · Estimated layout',38,5),
  lab: collegeStop('Computer lab','Engineering College · Estimated layout',39,-5),
  upperGallery: collegeStop('First-floor gallery','Overlooks the rear plaza · Access route unverified',-43,-6),
  greyCourt: collegeStop('Grey garden courtyard','Engineering College · Court 2',-3,25),
  rearCourt: collegeStop('Rear plaza','Engineering College · Court 5',-34,0),
  orangeCourt: collegeStop('Orange courtyard','Engineering College · Orange wing',26,0),
  ...FOOD_VIEWS,
  solai: {title:'Solai Hall',sub:'Interior study  /  Location unverified',target:[0,0,0],pos:[14,29,32],min:12,max:80,fog:[80,200],shadow:[0,0,33]},
  theatre: {title:'Inner amphitheatre',sub:'University courtyard',target:[0,1,-8],pos:[-7,16,16],min:12,max:100,fog:[110,430],shadow:[0,-7,50]},
  clock: {title:'Clock roundabout',sub:'Main approach  /  Approximate location',target:[44,1,239],pos:[62,24,261],min:15,max:115,fog:[115,460],shadow:[44,239,50]},
  ahs: {title:'AHS building',sub:'Allied Health Sciences  /  Approximate location',target:[88,22,131],pos:[30,40,70],min:40,max:220,fog:[140,520],shadow:[88,131,70]},
  gallery: {title:'Open gallery',sub:'Round seating court north of the university',target:[58,1,-100],pos:[30,24,-135],min:14,max:120,fog:[115,430],shadow:[58,-100,40]},
  yard: {title:'Petrol bunk',sub:'University bus yard  /  Based on 2022 and 2026 footage',target:[85,1,-96],pos:[105,25,-136],min:14,max:130,fog:[115,430],shadow:[85,-96,52]},
  grounds: {title:'Shaded seating court',sub:'Campus paths',target:[144,1,-84],pos:[171,22,-71],min:18,max:125,fog:[115,430],shadow:[144,-84,55]},
  secGate: {title:'College entrance gate',walkFirst:true,sub:'Eastern approach · Distance estimated',target:[gate.x,2,gate.z],pos:[gate.x+27,13,gate.z+6],min:10,max:125,fog:[110,480],shadow:[gate.x,gate.z,65]},
  drive: {title:'Palm avenue',sub:'Palm island and bus parking',target:[366,4,-232],pos:[462,64,-164],min:48,max:285,fog:[165,630],shadow:[372,-222,114]},
  court: {title:'University courtyard',sub:'Inside the lattice',target:[0,4,0],pos:[0,47,-54],min:35,max:240,fog:[140,470],shadow:[0,0,88]},
  entrance: {title:'College entrance',sub:'Walk in to the lobby and corridor',target:[313,2,-234],pos:[352,24,-212],min:22,max:160,fog:[130,520],walkFog:[90,500],shadow:[313,-234,70]},
  wing: {title:'Rectangular wing',sub:'Saveetha Engineering College',target:[238,12,-238],pos:[246,42,-149],min:50,max:285,fog:[125,515],shadow:[244,-230,108]},
  both: {
    title: 'Saveetha campus',
    sub: 'Thandalam  /  Chennai',
    target: [130, 0, -125],
    pos: [383, 285, 135],
    min: 200,
    max: 900,
    fog: [460, 1050],
    shadow: [125, -125, 290],
  },
  // Free roam: the camera can circle, zoom and pan over the whole campus
  // instead of staying around one landmark.
  free: {
    title: 'Free roam',
    sub: 'Whole campus  /  Double-click a spot to circle it',
    target: [130, 0, -60],
    pos: [250, 170, 150],
    min: 8,
    max: 900,
    fog: [520, 1600],
    shadow: [130, -60, 130],
  },
  ring: {
    title: 'SIMATS Engineering',
    sub: 'University  /  Lattice building',
    target: [0, 6, 12],
    pos: [22, 53, 197],
    min: 95,
    max: 560,
    fog: [185, 690],
    walkFog: [90, 500],
    shadow: [0, 18, 118],
  },
  block: {
    title: 'Saveetha Engineering College',
    sub: 'Thandalam  /  Chennai',
    target: [265, 10, -261],
    pos: [312, 68, -119],
    min: 95,
    max: 560,
    fog: [185, 690],
    walkFog: [90, 500],
    shadow: [262, -250, 112],
  },
};

export const OBSTACLES = [
  { x: 0, z: 0, r: 84, h: 26 },
  { x: 255, z: -262, r: 82, h: 29 },
  { x: 88, z: 131, r: 28, h: 56 },
];

// Vertical field of view of the tour for a window shape.
export const viewFov = (aspect) => aspect < 0.8 ? 68 : 55;

// Keeps the orbit centre inside the campus. The camera moves by the same
// amount, so panning stops at the edge instead of drifting off the map.
export function keepTargetInside(target, pos, bound) {
  const x = Math.min(bound.maxX, Math.max(bound.minX, target.x));
  const z = Math.min(bound.maxZ, Math.max(bound.minZ, target.z));
  if (x === target.x && z === target.z) return false;
  pos.x += x - target.x;
  pos.z += z - target.z;
  target.x = x;
  target.z = z;
  return true;
}

export function clampCamera(pos, obstacles, minY = 4) {
  let moved = false;
  if (pos.y < minY) {
    pos.y = minY;
    moved = true;
  }
  for (const o of obstacles) {
    if (Math.hypot(pos.x - o.x, pos.z - o.z) < o.r && pos.y < o.h + 6) {
      pos.y = o.h + 6;
      moved = true;
    }
  }
  return moved;
}

export function startsOnFoot(params, mobile, view) {
  if (params.has('mode')) return params.get('mode') === 'walk';
  if (VIEWS[view].walkFirst) return true;
  return mobile && view === 'block' && !['focus', 'tour', 'cam', 'report', 'save', 'capture'].some((key) => params.has(key));
}
