import * as THREE from 'three';
import * as T from './textures.js';
import { buildRing } from './ring.js';
import { buildBlock } from './block.js';
import { buildAhs } from './ahs.js';
import { buildMedicalCollege, plantMedicalCollege } from './medical-college.js';
import { buildLandscape } from './landscape.js';
import { plantNursingSide } from './nursing-side.js';
import { plantLakeRoad } from './lake-road.js';
import { buildWashArea, washColliders } from './wash-area.js';
import { buildFoodCourts } from './food-courts.js';
import { buildCampusFeatures } from './campus-features.js';
import { buildTemple, buildEntranceArch } from './temple.js';
import { buildVegetation } from './vegetation.js';
import { settleFinishes, findBounceGlow } from './materials.js';
import { weatherAll } from './weather.js';
import { BOUND, SOUTH_LIMITS, SPRINKLERS, planSite, onRoadsideApproach, onFrontStrip, onNoyyalWay, inHospital } from './site.js';
import { drapeScene } from './terrain.js';
import { placeSquirrels } from './animals.js';

function campusTextures(size, aniso) {
  const tex = {
    concrete: T.concrete(size, aniso),
    paint: T.concrete(size, aniso, 17, { base: [252, 250, 244], dirt: 0.35 }),
    weathered: T.concrete(size, aniso, 23, { base: [200, 197, 188], dirt: 1.8 }),
    paving: T.paving(size, aniso),
    courtPavers: T.canvasTexture(T.interlockingPavers()),
    grass: T.grass(512, aniso),
    road: T.road(aniso),
    glass: T.glass(),
    frond: T.palmFrond(),
    leaves: T.leafCluster(71, false),
    flowers: T.leafCluster(72, true),
    creeper: T.leafCluster(71, false, true),
    palmBark: T.palmBark(),
    royalBark: T.royalBark(),
    treeBark: T.treeBark(),
    blob: T.blob(),
  };
  for (const surface of [tex.grass, tex.paving.map, tex.paving.bump]) {
    surface.wrapS = surface.wrapT = THREE.RepeatWrapping;
    surface.anisotropy = aniso;
  }
  return tex;
}

// Builds every fixed part of the campus into `scene`. The result is all that the
// rest of the tour knows about it, so a campus opened from files can stand in.
export function buildCampus(scene, q, aniso) {
  const tex = campusTextures(q.texture, aniso), start = scene.children.length;
  const ring = buildRing(tex);
  scene.add(ring.group);
  const block = buildBlock(tex, q);
  scene.add(block.group);
  scene.add(block.interior);
  const ahs = buildAhs(scene, tex, q);
  const medical = buildMedicalCollege(tex, q);
  scene.add(medical.group);
  const land = buildLandscape(scene, tex, q);
  const food = buildFoodCourts(scene, tex);
  scene.add(buildWashArea());
  const features = buildCampusFeatures(tex, q);
  scene.add(features.group);
  const temple = buildTemple(tex), arch = buildEntranceArch(tex);
  scene.add(temple.group, arch.group);
  const layout = planSite(q);
  // Keep the seeded planting lists intact while clearing the new road surface.
  for (const kind of ['palms', 'trees', 'shrubs', 'flowers', 'grass']) {
    layout[kind] = layout[kind].map(p => onRoadsideApproach(p.x, p.z) ? { ...p, hidden: true } : p);
  }
  // The front road's own trunks have their colliders in front-walk.js.
  layout.trunks = layout.trunks.filter(p => !onRoadsideApproach(p.x, p.z) && !onFrontStrip(p.x, p.z) && !onNoyyalWay(p.x, p.z, .6) && !inHospital(p.x, p.z, 4.5));
  layout.trees.push(...food.trees);
  plantLakeRoad(layout);
  plantMedicalCollege(layout);
  plantNursingSide(layout, q);
  const vegetation = buildVegetation(scene, tex, layout, q);
  drapeScene(scene);
  settleFinishes(scene);
  findBounceGlow(scene);
  if (q.tier !== 'low') {
    block.interior.removeFromParent();
    weatherAll(scene);
    scene.add(block.interior);
  }
  const group = new THREE.Group();
  group.add(...scene.children.slice(start));
  scene.add(group);
  const world = {
    rotors: food.turnstiles,
    circles: [...ring.colliders.circles, ...block.colliders.circles, ...ahs.circles, ...layout.trunks, ...food.circles, ...features.colliders.circles, ...medical.circles],
    boxes: [...land.colliders.boxes, ...food.boxes, ...SOUTH_LIMITS],
    obbs: [...ring.colliders.obbs, ...block.colliders.obbs, ...land.colliders.obbs, ...food.obbs, ...washColliders(), ...features.colliders.obbs, ...medical.obbs, ...ahs.obbs, ...temple.obbs, ...arch.obbs],
    arcs: [...ring.colliders.arcs, ...block.colliders.arcs, ...features.colliders.arcs, ...ahs.arcs],
    polygons: [...(land.colliders.polygons || [])],
    kerbs: [...(land.colliders.kerbs || [])],
    foliage: vegetation.foliage,
    sprinklers: SPRINKLERS,
    bound: BOUND,
  };
  return {
    group,
    porch: block.group,
    interior: block.interior,
    tex,
    world,
    lamps: land.lamps,
    beams: ring.beams,
    squirrels: placeSquirrels(world, layout.trees, q, vegetation.meshes.filter((m) => m.material.map === tex.treeBark)),
    leafBurst: vegetation.leafBurst,
    // Animals and vehicles join the group later and are not part of it.
    fixed: [...group.children],
  };
}
