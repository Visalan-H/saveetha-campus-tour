import { TURNSTILES, GATE as canteenGate, buildYardWorks } from '../src/canteen-works.js';
import { createRotor, createTurnstile, stepRotor, settleRotor, rotorBlocks, ROTOR, STEP } from '../src/turnstile.js';
import { SMALL_COURTS } from '../src/court-small.js';
import { test } from 'node:test';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { pushOutOfCircle, pushOutOfBox, pushOutOfPolygon, pushOutOfArc, move, moveLongAndDetect, resolve, hasOverhead, ceilingHeightAt, surfaceHeightAt, foliageAt, sprinklerAt, kerbAt, seatAt, cameraClearDistance } from '../src/collision.js';
import { arcLattice, footprint } from '../src/geometry.js';
import { frontColumns } from '../src/drum.js';
import { BLOCK, headOutline, inHead, RING, SPAWN, blockToWorld, worldToBlock, BANK, inPond, planSite, CONTEXT, contextObb, ROADS, onRoad, onPaved, onParking, inYard, inBound, AHS, GALLERY, blockObb, SEC_SIGN, signPoint, signLocal, SEC_FOUNTAIN, fountainPoint, inOutline } from '../src/site.js';
import { pickQuality, FrameGovernor } from '../src/quality.js';
import { BOUND, SOUTH_LIMITS } from '../src/site.js';
import { LOBBY, interiorAt, COLLEGE_ENTRY, collegeEntryHeight, AVENUE_LENGTH, avenuePoint, PAVED, AVENUE_START } from '../src/site.js';
import { VIEWS } from '../src/views.js';
import { buildMiddleCourts, middleCourtHuts } from '../src/court-middle.js';
import { buildCourtyards } from '../src/courtyard.js';
import * as THREE from 'three';
import { LOOKS } from '../src/looks.js';
import { createLightPool, createHeadlight } from '../src/night.js';
import { NIGHT, glowAtNight, finishAfterDay, shadeAfterDay, setNight, groundShade } from '../src/materials.js';
import { weather } from '../src/weather.js';
import { buildBenchPath, shadeNetGeometry, NET_RUNS, BENCH, PORCH_SEAT, BENCH_S, PLACEMENT_BANNER, ENTRANCE_BANNER, WORKSHOP_BANNER, FAR_BANNER } from '../src/bench-path.js';
import { roadsideApproachGeometry } from '../src/landscape.js';
import { GRATE_S, benchLane, CONCRETE_RING, RING_STACKS, INSPECTION_BOXES, HEAPS, WORKS_TAPE } from '../src/bench-works.js';
import { blocked, WALK, WALK_BANDS, WALK_LIFT, CROSS_DRIVE, FACTORY_WALL, FORECOURT_EDGE, GARDEN_TREES, BED_PALMS, BED_BORDER, onRoadsideApproach, DOOR_ROUTE, entranceBedOutline, inEntranceBed, walkPoint, walkLocal, walkObb, onRoadsideWalk } from '../src/site.js';
import { BEDS, BED_RIM, HEDGE, HEDGES, STAR, gardenHeight, inside, onStar, toEdge } from '../src/garden-site.js';
import { gardenColliders } from '../src/star-garden.js';
import { STRIP_TABLES, ROUND_TABLE, roundTableColliders, roundTableSet } from '../src/round-tables.js';
import { diningPoint, treePoint, inFoodSite, FOOD_FOOTPRINTS } from '../src/food-sites.js';
import { treeSeats, ringSeats, SEAT_RING, PLANTER } from '../src/tree-canteen.js';
import { holdButtons } from '../src/phone-view.js';
import { WalkControls, floorAt, STANDING_HEIGHT, ROLL_EYE, SEATED_EYE, ROLL_DURATION, STRIDE_DURATION, STUMBLE_DURATION, STUN_DURATION, LEAF_HALO_DURATION, THIRD_PERSON_DIST, HIP_HEIGHT, JUMP_APEX } from '../src/walk.js';
import { createLeafBurst } from '../src/vegetation.js';
import { createWalkerAvatar } from '../src/avatar.js';
import { figureShapes } from '../src/figure.js';
import { canStand } from '../src/stand.js';
import { Box3, PerspectiveCamera, Vector3 } from 'three';
import { valueNoise } from '../src/textures.js';
import { rng } from '../src/rng.js';
import { swap } from '../src/surface-photos.js';
import { TEMPLE, ENTRANCE_ARCH, templeHeight } from '../src/site.js';
import { FRONT_WALK, onFrontStrip } from '../src/site.js';
import { buildFrontWalk } from '../src/front-walk.js';
import { buildTemple, buildEntranceArch } from '../src/temple.js';
import { BUS, BUS_LOT, SEC_COURT, divider, treeBeds, GATE, busBays, secCars, secBikes, inBusLot, SEC_CAR_BOUNDS } from '../src/site.js';
import { BUS_APRON, ENTRANCE_TREE, FOOTPATH, SIDE_ROAD, SIDE_WALL, bikeSlots } from '../src/site.js';
import { FORK_END, ISLAND_PALMS, ISLAND_SHRUBS, SOUTH_ROAD, inPalmIsland, lotLocal, lotPoint, southRoadPoint } from '../src/site.js';
import { carMeshes } from '../src/cars.js';
import { coachMeshes, routeBoardGeometry, boardLines } from '../src/coach.js';
import { join } from '../src/loft.js';
import { BUS_ROUTES, parkedRoutes } from '../src/bus-routes.js';
import { addBusParking } from '../src/buses.js';
import { bikeMeshes } from '../src/bikes.js';
import { NearbyDetail, sets, updateNearby } from '../src/nearby.js';
import { TREES, treePlan, treeGeometry } from '../src/foliage.js';
import { smoothShadows } from '../src/soft-shadow.js';
import { BIKE_CLIMB, CRUISE_SPEED, createBicycle, newRide, riderPose, stepRide } from '../src/bicycle.js';
import { MOVES } from '../src/moves.js';
import { SHOPS, SECTIONS, shopAt } from '../src/menus.js';
import { buildMeal } from '../src/meals.js';
import { BITES, BITE_TIME, eatStep, tableAhead } from '../src/canteen-orders.js';
import { SHOTS, SEAT_Z, scenePlan, shotAt } from '../src/canteen-scene.js';
import { WASH, WASH_REACH, WASH_SECONDS, tapNear, washColliders, washPoint, washPose } from '../src/wash-area.js';
import { GREETINGS, clipsFor, lineSeconds, prepFor } from '../src/canteen-talk.js';
import { CLIP_SECONDS } from '../src/canteen-clips.js';
import '../canteen-audio.js';
import { POSTER, posterPlace, trunkSection } from '../src/tree-posters.js';
import { alarmDistance, buildAnimals, placeSquirrels } from '../src/animals.js';
import { ambienceAt, createSounds, revsAt } from '../src/sounds.js';
import { VEHICLES, createGarage, parked, parkVehicle, vehicleBox, vehicleNear } from '../src/vehicles.js';
import { MAP_PLACES, mapToWorld, nearestStand, placeLabels, worldToMap } from '../src/map.js';
import { TOUR_STOPS, createTourRun } from '../src/guided-tour.js';
import { DROP, RISE_GLSL, bendGround, drape, groundRise, hitOnGround, projectOnGround, standLevel } from '../src/terrain.js';
import { createMovingShadow } from '../src/moving-shadow.js';
import { buildHostelRoad } from '../src/hostel-road.js';
import { buildSouthHostel, strips } from '../src/south-hostel.js';
import { buildNoyyal } from '../src/noyyal.js';
import { buildNoyyalWorks } from '../src/noyyal-works.js';
import { HOSTEL_ROAD, NOYYAL, hostelRoadLocal, hostelRoadPoint, besideHostelRoad, inNoyyalCourt, noyyalSand, onNoyyalWay } from '../src/site.js';
import { buildBrickHostel, BRICK_CARS, WEST_WINDOWS } from '../src/brick-hostel.js';
import { SHIFT_DOOR } from '../src/shift-front.js';
import { buildSlopeFoot, FENCE } from '../src/slope-foot.js';
import { parkCars } from '../src/landscape.js';
import { hostelStepHeight, lowRoadZ, onSlopeFoot, PORCH_RAMP, PORCH_STEPS, SLOPE_BENCHES, SLOPE_TREES } from '../src/site.js';
import { buildLakeRoad, plantLakeRoad } from '../src/lake-road.js';
import { lakeRoadHeight } from '../src/terrain.js';
import { LAKE_ROAD, LAKE_ROAD_LENGTH, lakeRoadPoint, onLakeRoad } from '../src/site.js';
import { buildHospital } from '../src/hospital.js';
import { HOSPITAL, hospitalRoad, inHospital } from '../src/site.js';

test('shared finish programs keep their own rounded material values', () => {
  const compile = (material) => {
    const shader = { uniforms: {}, vertexShader: '#include <project_vertex>', fragmentShader: 'vec4 diffuseColor = vec4( diffuse, opacity );\n#include <color_fragment>\n#include <roughnessmap_fragment>\n#include <normal_fragment_maps>' };
    material.onBeforeCompile(shader);
    return shader;
  };
  const ground = [groundShade(new THREE.MeshStandardMaterial()), groundShade(new THREE.MeshStandardMaterial(), { reach: 1.4, floor: .72 })];
  const groundShaders = ground.map(compile);
  assert.equal(ground[0].customProgramCacheKey(), ground[1].customProgramCacheKey());
  assert.equal(groundShaders[0].fragmentShader, groundShaders[1].fragmentShader);
  assert.deepEqual(groundShaders.map((s) => [s.uniforms.uGroundReach.value, s.uniforms.uGroundFloor.value]), [[2.6, .6], [1.4, .72]]);

  const finishes = [weather(new THREE.MeshStandardMaterial(), { boxes: [.4, .19, .2], dust: .5 }), weather(new THREE.MeshStandardMaterial(), { boxes: [.24, .46, .492], dust: 1 })];
  const shaders = finishes.map(compile);
  assert.equal(finishes[0].customProgramCacheKey(), finishes[1].customProgramCacheKey());
  assert.equal(shaders[0].vertexShader, shaders[1].vertexShader);
  assert.equal(shaders[0].fragmentShader, shaders[1].fragmentShader);
  assert.deepEqual(shaders.map((s) => [s.uniforms.uBox.value.toArray(), s.uniforms.uDust.value]), [[[.4, .19, .2], .5], [[.24, .46, .492], 1]]);
  assert.notEqual(finishes[0].customProgramCacheKey(), weather(new THREE.MeshStandardMaterial()).customProgramCacheKey());
});

test('SEC car mirrors and bumpers fit their collision boxes at both parking angles', () => {
  for (const hatch of [false, true]) {
    const parts = carMeshes(1, hatch);
    for (const angle of [-0.03, 0.03]) {
      for (const { geometry } of parts) {
        const rotated = geometry.clone().rotateY(angle);
        rotated.computeBoundingBox();
        for (const point of [rotated.boundingBox.min, rotated.boundingBox.max]) {
          assert.ok(Math.abs(point.x) <= SEC_CAR_BOUNDS.hu);
          assert.ok(Math.abs(point.z) <= SEC_CAR_BOUNDS.hv);
        }
      }
    }
  }
});

test('college buses stay inside their bay boxes and stand on the lot', () => {
  const { hu, hv } = busBays[0];
  for (const level of [0, 1, 2]) {
    const box = new THREE.Box3();
    for (const { geometry } of coachMeshes(1, { level })) box.union(new THREE.Box3().setFromBufferAttribute(geometry.attributes.position));
    assert.ok(Math.max(-box.min.x, box.max.x) <= hu, `width ${box.max.x}`);
    assert.ok(Math.max(-box.min.z, box.max.z) <= hv, `length ${box.min.z} ${box.max.z}`);
    assert.ok(Math.abs(box.min.y - BUS_LOT.y) < 0.02, `tyres at ${box.min.y}`);
  }
});

test('parked buses carry routes from the college list of July 2026', () => {
  const parked = parkedRoutes(busBays.length);
  assert.equal(parked.length, 85);
  assert.equal(new Set(parked).size, parked.length);
  // Every plain number, A and B has a bus, and no name-only route takes a bay from a numbered one.
  for (const r of BUS_ROUTES) if (/^\d+[AB]?$/.test(r.number)) assert.ok(parked.includes(r), r.name);
  assert.ok(parked.every((r) => r.number));
  // Spot checks against the list. Routes without a readable number there carry their name only.
  const number = (name) => BUS_ROUTES.find((r) => r.name === name).number;
  const listed = { 'Kanchipuram-1': '9', 'Kanchipuram-6': '9E', 'Kanchipuram-7': '9F', 'Redhills-II': '7E', Chengalpet: '26', Chrompet: '21C', Aminjikarai: '17', Poonamallee: '', Porur: '', Surapet: '' };
  for (const [name, value] of Object.entries(listed)) assert.equal(number(name), value, name);
  assert.equal(BUS_ROUTES.filter((r) => r.number).length, 115);
  // Only the two numbers the list itself repeats appear twice.
  const used = BUS_ROUTES.map((r) => r.number).filter(Boolean);
  assert.deepEqual(used.filter((n, i) => used.indexOf(n) !== i).sort(), ['14B', '8C']);
  assert.deepEqual(boardLines('Madhavaram Milk Colony'), ['MADHAVARAM', 'MILK COLONY']);
  assert.deepEqual(boardLines('GRT MV - Nagar-2'), ['GRT MV - NAGAR-2']);
});

test('route boards lie on the front glass, ahead of the shell at every detail level', () => {
  const board = routeBoardGeometry().attributes.position, ray = new THREE.Raycaster();
  for (const level of [0, 1, 2]) {
    const shell = new THREE.Mesh(coachMeshes(1, { level })[0].geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    for (let i = 0; i < board.count; i++) {
      ray.set(new THREE.Vector3(board.getX(i), board.getY(i), 9), new THREE.Vector3(0, 0, -1));
      const gap = board.getZ(i) - ray.intersectObject(shell)[0].point.z;
      assert.ok(gap > 0.004 && gap < 0.06, `level ${level} gap ${gap} at ${board.getX(i)}, ${board.getY(i)}`);
    }
  }
});

test('nothing covers the wheels of a bus at any detail level', () => {
  const ray = new THREE.Raycaster();
  for (const level of [0, 1, 2]) {
    const fittings = new THREE.Mesh(coachMeshes(1, { level })[1].geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), { color } = fittings.geometry.attributes;
    for (const s of [-1, 1]) for (const axle of [-BUS.halfWheelbase, BUS.halfWheelbase]) for (const [y, z] of [[0, 0], [0.2, 0.2], [0.2, -0.2], [0.38, 0], [0.45, 0]]) {
      ray.set(new THREE.Vector3(s * 3, BUS_LOT.y + 0.5 + y, axle + z), new THREE.Vector3(-s, 0, 0));
      // Tyres and rims are black, yellow or brown. The cabin behind the glass is the only blue part.
      const { a } = ray.intersectObject(fittings)[0].face;
      assert.ok(color.getZ(a) <= color.getX(a) + 1e-3, `level ${level}: the cabin covers a wheel at ${s}, ${axle + z}, ${y}`);
    }
  }
});

test('sharing corners keeps every triangle of a shape, and a coarse cell only moves corners within it', () => {
  const box = new THREE.BoxGeometry(2, 1, 1, 8, 4, 4), corners = (g) => { const f = g.index ? g.toNonIndexed() : g; return [...f.attributes.position.array, ...f.attributes.normal.array]; };
  const same = join(box.toNonIndexed());
  assert.deepEqual(corners(same), corners(box));
  assert.equal(same.attributes.position.count, box.attributes.position.count);
  const coarse = join(box, 0.5);
  assert.ok(coarse.index.count * 2 <= box.index.count, `${coarse.index.count} of ${box.index.count}`);
  coarse.computeBoundingBox();
  for (const [a, b] of [[coarse.boundingBox.max, [1, 0.5, 0.5]], [coarse.boundingBox.min, [-1, -0.5, -0.5]]]) assert.ok(a.toArray().every((v, i) => Math.abs(v - b[i]) < 0.25), a.toArray().join());
});

test('distant vehicles and trees use far fewer triangles', () => {
  const triangles = (list) => list.reduce((n, g) => n + (g.index?.count ?? g.attributes.position.count) / 3, 0);
  const count = (meshes) => triangles(meshes.map((m) => m.geometry));
  for (const [build, far] of [[(level) => coachMeshes(1, { level }), 4], [(level) => carMeshes(1, true, { level }), 3], [(level) => bikeMeshes('scooter', 1, { level }), 3]]) {
    const [near, middle, distant] = [0, 1, 2].map((level) => count(build(level)));
    assert.ok(middle * far < near, `${middle} of ${near}`);
    assert.ok(distant * 1.7 < middle, `${distant} of ${middle}`);
  }
  const plan = treePlan(rng(5), TREES[0]), levels = [0, 1, 2, 3].map((level) => triangles(Object.values(treeGeometry(plan, level))));
  for (let i = 1; i < 4; i++) assert.ok(levels[i] < levels[i - 1] * 0.6, `level ${i}: ${levels}`);
});

test('objects change detail as the walker approaches and never go missing', () => {
  const level = (within) => ({ within, meshes: [new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 3)] });
  const near = level(10), far = level(10), places = [0, 30, 60].map((x) => ({ matrix: new THREE.Matrix4().setPosition(x, 0, 0) }));
  new NearbyDetail(new THREE.Scene(), [near, far], places);
  const counts = () => [near.meshes[0].count, far.meshes[0].count];
  updateNearby(new THREE.Vector3(1, 0, 0));
  assert.deepEqual(counts(), [1, 2]);
  updateNearby(new THREE.Vector3(500, 0, 0));
  assert.deepEqual(counts(), [0, 3]);
  assert.equal(near.meshes[0].visible, false);
});

test('the smooth shadow filter replaces the noisy one in this Three.js release', () => {
  smoothShadows();
  const chunk = THREE.ShaderChunk.shadowmap_pars_fragment, body = chunk.slice(chunk.indexOf('float getShadow( sampler2DShadow'));
  assert.ok(body.includes('TENT_TAP(2, 2)'));
  assert.ok(!body.slice(0, body.indexOf('return mix')).includes('vogelDiskSample( 0'));
});

test('SEC bus parking reaches the gate approach with an open sandy aisle', () => {
  assert.ok(BUS_LOT.x1 < GATE.x && GATE.x - Math.max(...busBays.map(b => b.x)) < 40);
  assert.ok(secCars.length && secBikes.length);
  for (const { x, z, hu, hv } of busBays) {
    for (const dx of [-hu, hu]) for (const dz of [-hv, hv]) {
      assert.ok(inBusLot(x + dx, z + dz));
      assert.ok(!onPaved(x + dx, z + dz));
    }
  }
  assert.ok(busBays.every(b => b.b * b.facing < 0));
  const rows = [-1, 1].map(s => busBays.filter(b => b.b * s > 0)), [north, south] = rows.map(row => row.map(b => b.x));
  assert.ok(Math.min(...north) - Math.min(...south) > 45, 'the south row starts well before the north row');
  // First and last bus of each row on the March 2026 satellite view.
  for (const [row, ends] of [[rows[0], [[396, -214], [524, -198]]], [rows[1], [[337, -200], [515, -176]]]]) for (const [x, z] of ends) {
    assert.ok(row.some(b => Math.hypot(b.x - x, b.z - z) < 4), `a bus stands near ${x}, ${z}`);
  }
  assert.ok(inBusLot(345, -210) && !inBusLot(368, -217), 'sand meets the college road and leaves the wooded corner');
  const court = [...secBikes, ...secCars, ...treeBeds];
  for (const [i, bay] of court.entries()) {
    const { a, b, hu, hv } = bay;
    for (const da of [-hu, hu]) for (const db of [-hv, hv]) {
      const p = lotPoint(a + da, b + db);
      assert.ok(!inBusLot(p.x, p.z) && onPaved(p.x, p.z));
    }
    for (const other of court.slice(i + 1)) {
      assert.ok(Math.abs(a - other.a) >= hu + other.hu || Math.abs(b - other.b) >= hv + other.hv);
    }
  }
  const { trunks, grass } = planSite(pickQuality({ override: 'high' }));
  assert.ok(![...trunks, ...grass].some(p => p !== ENTRANCE_TREE && inBusLot(p.x, p.z) && !onPaved(p.x, p.z)));
  const world = { boxes: [], circles: trunks, obbs: [...busBays, ...secCars, ...secBikes, ...treeBeds, divider] };
  // Walks in the tilted frame of the bus rows, from one spot to another.
  const stroll = (from, to) => {
    const p = lotPoint(from.a, from.b), goal = lotPoint(to.a, to.b);
    move(p, goal.x - p.x, goal.z - p.z, 0.35, world);
    return lotLocal(p.x, p.z);
  };
  const near = (p, a, b) => assert.ok(Math.hypot(p.a - a, p.b - b) < 0.001, `${p.a}, ${p.b}`);
  assert.ok(treeBeds.every(b => trunks.some(t => t.x === b.x && t.z === b.z)));
  const end = divider.a - divider.hu - 0.35;
  near(stroll({ a: 10, b: 0 }, { a: BUS_LOT.a1, b: 0 }), end, 0);
  near(stroll({ a: end, b: 0 }, { a: 10, b: 0 }), 10, 0);
  const lane = SEC_COURT.a0 + 12;
  near(stroll({ a: lane, b: SEC_COURT.b0 }, { a: lane, b: SEC_COURT.b1 }), lane, SEC_COURT.b1);
  near(stroll({ a: lane, b: SEC_COURT.b1 }, { a: lane, b: SEC_COURT.b0 }), lane, SEC_COURT.b0);
  for (const bay of [busBays[0], secCars[0], secBikes[0]]) {
    const side = bay === secBikes[0] ? -1 : 1;
    const stop = stroll({ a: bay.a, b: bay.b + side * (bay.hv + 1) }, { a: bay.a, b: bay.b + side * (bay.hv - 1) });
    assert.ok(Math.abs(Math.abs(stop.b - bay.b) - bay.hv - 0.35) < 0.001);
  }
});

test('the straight engineering avenue is paved and clear between both planted verges',()=>{
  const lane=PAVED.filter(s=>s.surface==='avenue' && s.kind==='strip');
  assert.equal(lane.length,1);
  const {trunks,palms}=planSite(pickQuality({override:'low'}));
  const start=avenuePoint(0), end=avenuePoint(AVENUE_LENGTH);
  const dx=(end.x-start.x)/AVENUE_LENGTH, dz=(end.z-start.z)/AVENUE_LENGTH;
  for(let d=0;d<=AVENUE_LENGTH;d+=2){
    const p=avenuePoint(d);
    assert.ok(onPaved(p.x,p.z));
  }
  const coord=t=>[(t.x-start.x)*dx+(t.z-start.z)*dz,(t.z-start.z)*dx-(t.x-start.x)*dz];
  for(const t of trunks){
    const [d,v]=coord(t);
    if(d>=0 && d<=AVENUE_LENGTH)assert.ok(Math.abs(v)-t.r>=lane[0].w/2);
  }
  for(const side of [-1,1])assert.ok(palms.some(t=>{
    const [d,v]=coord(t);
    return t.royal && d>10 && d<70 && side*v>5 && side*v<8;
  }));
});

test('the palm island stands clear between two open roads from the gate to the doors', () => {
  const { palms, trees, courtPlants, trunks } = planSite(pickQuality({ override: 'high' }));
  const world = { boxes: [], circles: trunks, obbs: [...busBays, ...secCars, ...treeBeds, divider] };
  const mouth = blockToWorld(...DOOR_ROUTE[0]), beside = blockToWorld(89, 0), doors = DOOR_ROUTE.map(([u, v]) => blockToWorld(u, v));
  const length = Math.hypot(SOUTH_ROAD.b.x - SOUTH_ROAD.a.x, SOUTH_ROAD.b.z - SOUTH_ROAD.a.z);
  const south = [southRoadPoint(length), southRoadPoint(16), beside, blockToWorld(...DOOR_ROUTE[1])];
  for (const route of [[mouth, ...doors], [...south, ...doors.slice(1)]]) {
    const p = { ...SPAWN.secGate };
    for (const to of route) {
      for (let t = 0; t <= 1; t += .02) {
        const x = p.x + (to.x - p.x) * t, z = p.z + (to.z - p.z) * t;
        assert.ok(onRoad(x, z) || onPaved(x, z) || onRoadsideApproach(x, z), `paved at ${x.toFixed(1)}, ${z.toFixed(1)}`);
        assert.ok(!inPalmIsland(x, z), `off the island at ${x.toFixed(1)}, ${z.toFixed(1)}`);
      }
      move(p, to.x - p.x, to.z - p.z, .35, world);
      assert.ok(Math.hypot(p.x - to.x, p.z - to.z) < .01, `open road to ${to.x.toFixed(1)}, ${to.z.toFixed(1)}`);
    }
  }
  for (const p of ISLAND_PALMS) assert.ok(inPalmIsland(p.x, p.z, -p.r - .5) && courtPlants.palms.includes(p) && trunks.includes(p));
  for (const p of Object.values(ISLAND_SHRUBS).flat()) assert.ok(inPalmIsland(p.x, p.z, -1) && ISLAND_PALMS.every((q) => Math.hypot(p.x - q.x, p.z - q.z) > 1.2));
  assert.ok([...palms, ...trees].every((p) => p.hidden || !inPalmIsland(p.x, p.z)), 'only the planned palms stand on the island');
  assert.ok(!onPaved(366, -240) && onPaved(FORK_END.x, FORK_END.z - 1));
  // Road gaps in the trees on the March 2026 satellite view.
  for (const [x, z] of [[393, -250], [433, -240], [480, -234.5], [510, -228.5]]) assert.ok(onPaved(x, z, 1), `avenue at ${x}, ${z}`);
});

test('college entrance walking heights follow only the visible steps and ramp', () => {
  class Walker extends WalkControls { bind() {} }
  const camera = new PerspectiveCamera();
  const walker = new Walker(camera, null, {boxes:[],circles:[]}, {stick:{classList:{remove(){}}}});
  const e = COLLEGE_ENTRY;
  const sample = (x,z) => {
    const u=e.originU+z, v=BLOCK.drum.v-x, p=blockToWorld(u,v);
    camera.position.set(p.x, 1.65, p.z);
    walker.enable(); walker.update(0);
    assert.ok(Math.abs(walker.ground-collegeEntryHeight(u,v))<1e-9);
    return walker.ground;
  };
  assert.equal(sample(0,.5), LOBBY.floor);
  assert.equal(sample(0,2), LOBBY.floor);
  for(let i=1;i<e.risers;i++){
    const z=e.stepStart+(i-.5)*(e.outerEnd-e.stepStart)/(e.risers-1);
    assert.ok(Math.abs(sample(0,z)-LOBBY.floor*(1-i/e.risers))<1e-9);
  }
  assert.equal(sample(0,5), 0);
  const rampX=(e.rampX0+e.rampX1)/2;
  assert.ok(Math.abs(sample(rampX,(e.landingEnd+e.outerEnd)/2)-LOBBY.floor/2)<1e-9);
  assert.ok(Math.abs(sample(rampX,e.outerEnd))<1e-9);
  assert.equal(sample((e.rampX1+e.stepLeft)/2,.5), LOBBY.floor);
  assert.equal(sample(8,2), 0);
  assert.ok(e.rampX1 < e.stepLeft);
  for (const x of e.potCenters) {
    assert.equal(sample(x, e.potDepth), LOBBY.floor);
    assert.ok(x - .235 >= e.stepLeft && x + .235 <= e.stepRight);
    assert.ok(Math.abs(x) > 1.65 + .235);
  }
  assert.equal(sample(e.stepLeft + .1, e.stepStart - .1), LOBBY.floor);
});

test('jump works while running, blocks double jumps and lands on the local floor',()=>{
  class Walker extends WalkControls { bind() {} }
  for(const hz of [30,60,120]){
    const camera=new PerspectiveCamera();
    const w=new Walker(camera,null,{boxes:[],circles:[]},{stick:{classList:{remove(){}}}});
    assert.equal(w.jump(),false);
    camera.position.set(0,1.65,0);
    w.enable();
    w.run=true;
    w.held.add('f');
    assert.ok(w.jump());
    let peak=0;
    for(let i=0;i<hz;i++){
      w.update(1/hz);
      if(i===5) assert.equal(w.jump(),false);
      peak=Math.max(peak,camera.position.y);
    }
    assert.ok(Math.abs(peak-(1.65+JUMP_APEX))<.002 && Math.abs(w.pos.z+6.5)<.001);
    assert.equal(w.flight,null);
    w.held.clear();
    const start=SPAWN.upperGallery;
    camera.position.set(start.x,start.eye,start.z);
    w.enable();
    w.update(1/hz);
    assert.equal(w.ground,GALLERY_FLOOR);
    assert.ok(w.jump());
    w.disable();
    assert.equal(w.flight,null);
  }
});
import { onBuilding, GALLERY_FLOOR, inUpperGallery, galleryObbs } from '../src/site.js';

test('indoor stops are in separate rooms at lobby floor height',()=>{
  for(const key of ['classroom','lab']) {
    const stop=SPAWN[key], {u,v}=worldToBlock(stop.x,stop.z);
    assert.equal(interiorAt(u,v),key);
    assert.equal(interiorAt(u,0),'corridor');
    assert.equal(stop.eye,1.65+LOBBY.floor);
    assert.ok(VIEWS[key].walkFirst);
  }
});

test('the selector opens a protected first-floor gallery without an invented stair',()=>{
  const world={obbs:galleryObbs(),circles:[],boxes:[]};
  const start=SPAWN.upperGallery, p={x:start.x,z:start.z};
  const local=worldToBlock(p.x,p.z);
  assert.ok(VIEWS.upperGallery.walkFirst && inUpperGallery(local.u,local.v));
  assert.equal(start.eye,1.65+GALLERY_FLOOR);
  for(const goal of [blockToWorld(-60,0),blockToWorld(-57,0)])
    move(p,goal.x-p.x,goal.z-p.z,.35,world);
  const end=worldToBlock(p.x,p.z);
  assert.ok(inUpperGallery(end.u,end.v));
});

test('Tree Canteen has a clear aisle and its own stop behind the college', () => {
  const start=SPAWN.treeCanteen;
  assert.ok(VIEWS.treeCanteen && inFoodSite(start.x,start.z));
  for (const {x,z} of treeSeats) {
    const p=treePoint(x,z);
    assert.ok(inFoodSite(p.x,p.z) && !onBuilding(p.x,p.z,SEAT_RING.outer) && !inPond(p.x,p.z,SEAT_RING.outer));
    assert.ok(Math.hypot(start.x-p.x,start.z-p.z)>SEAT_RING.outer+.35);
    assert.ok(Math.abs(x+3.5)>SEAT_RING.outer+.35);
  }
  for (const key of ['secFood','cafe']) {
    assert.ok(Math.hypot(start.x-SPAWN[key].x,start.z-SPAWN[key].z)>5);
  }
});

test('Engineering Cafe stop faces its unit beside Sankar Catering', () => {
  const canteen=FOOD_FOOTPRINTS.find(f=>f.id==='secFood');
  const local=({x,z})=>({x:(x-canteen.x)*canteen.ux+(z-canteen.z)*canteen.uz,z:-(x-canteen.x)*canteen.uz+(z-canteen.z)*canteen.ux});
  const from=local(SPAWN.cafe), to=local(SPAWN.cafe.look);
  assert.ok(Math.abs(from.x)<canteen.hu && Math.abs(from.z)<canteen.hv);
  // Shop units are 6 m wide at x -12 to 12, counters at z 7.3; Sankar Catering is x 0.
  assert.ok(Math.abs(to.x+6)<.5 && Math.abs(from.x-to.x)<.5 && from.z<7 && to.z>7.3);
});

test('lobby view faces reception with both cabinet rows outside the door axis', () => {
  const { reception, displayV, potRow, potV } = LOBBY;
  const from = worldToBlock(SPAWN.lobby.x, SPAWN.lobby.z);
  const target = worldToBlock(SPAWN.lobby.look.x, SPAWN.lobby.look.z);
  assert.ok(from.u > reception.u1 && from.u < COLLEGE_ENTRY.originU);
  assert.ok(Math.abs(target.u - reception.u1) < .01 && Math.abs(target.v) < .01);
  assert.ok(potV > reception.half && potV < displayV);
  for (const side of [-1, 1]) {
    for (const u of potRow) {
      assert.equal(interiorAt(u, side * potV), 'lobby');
      assert.ok(Math.hypot(u - BLOCK.drum.u, displayV) < LOBBY.glassR);
    }
  }
});

test('college interior stops open at ground level in their intended rooms', () => {
  const {u,v}=worldToBlock(SPAWN.lobby.x,SPAWN.lobby.z);
  assert.equal(interiorAt(u,v),'lobby');
  assert.equal(SPAWN.lobby.eye,1.65+LOBBY.floor);
  assert.ok(VIEWS.lobby.walkFirst);
  const beds=[];
  const untextured={map:null,bump:null};
  const group=buildCourtyards(BLOCK,{paint:untextured,concrete:untextured},beds);
  for(const name of ['court-sandstone','court-bed-plants','court-ground-grime','court-paving','grey-court-paving','grey-gallery-fronts','orange-court-garden','court-condenser-housings','court-condenser-vents']){
    const positions=group.getObjectByName(name).geometry.getAttribute('position');
    assert.ok(positions.count>0 && positions.array.every(Number.isFinite),name);
  }
  const garden = group.getObjectByName('orange-court-edging').geometry.attributes.position;
  const center = BLOCK.courts.at(-1);
  const radii = new Set();
  for (let i = 0; i < garden.count; i++) {
    const r = Math.hypot(garden.getX(i) - center.u, garden.getZ(i) - center.v);
    if (r > .01) radii.add(r.toFixed(2));
  }
  // Both zigzag radii, with and without the 16 cm border, fit the planter collider.
  const bed = beds.find(b => {
    const p = worldToBlock(b.x, b.z);
    return Math.hypot(p.u - center.u, p.v - center.v) < .01;
  });
  assert.equal(radii.size, 4);
  assert.ok(Math.abs(Math.max(...radii) - bed.r) < .001);
  // Three raised beds in each of the two gardens, plus the rear plaza tree ring.
  assert.equal(beds.length,3*(BLOCK.courts.length-3)+1);
  for(const [key,court] of [['orangeCourt',BLOCK.courts.at(-1)],['greyCourt',BLOCK.courts[3]],['rearCourt',BLOCK.courts[0]]]) {
    const s=SPAWN[key], p=worldToBlock(s.x,s.z);
    assert.ok(VIEWS[key].walkFirst);
    assert.ok(p.u>court.u0 && p.u<court.u1 && p.v>court.v0 && p.v<court.v1);
    assert.ok(beds.every(b=>Math.hypot(s.x-b.x,s.z-b.z)>b.r+.35));
  }
  group.children.forEach(m=>{m.geometry.dispose();m.material.dispose();});
});

test('player is pushed out of a tree trunk', () => {
  const p = { x: 0.2, z: 0 };
  assert.equal(pushOutOfCircle(p, 0.35, { x: 0, z: 0, r: 0.4 }), true);
  assert.ok(Math.abs(Math.hypot(p.x, p.z) - 0.75) < 1e-9);
});

test('player standing exactly on a collider centre still gets out', () => {
  const p = { x: 3, z: 3 };
  pushOutOfCircle(p, 0.35, { x: 3, z: 3, r: 1 });
  assert.ok(Math.hypot(p.x - 3, p.z - 3) >= 1.35 - 1e-9);
});

test('box collider pushes from outside and from inside', () => {
  const box = { minX: 0, maxX: 4, minZ: 0, maxZ: 2 };
  const near = { x: -0.1, z: 1 };
  pushOutOfBox(near, 0.35, box);
  assert.ok(Math.abs(near.x + 0.35) < 1e-9);
  const inside = { x: 3.9, z: 1 };
  pushOutOfBox(inside, 0.35, box);
  assert.ok(Math.abs(inside.x - 4.35) < 1e-9);
  const clear = { x: -2, z: 1 };
  assert.equal(pushOutOfBox(clear, 0.35, box), false);
});

test('a fast move cannot tunnel through the building', () => {
  const world = { circles: [{ x: 0, z: 0, r: RING.rOut + 1.2 }], boxes: [], bound: { x: 0, z: 0, r: 175 } };
  const p = { x: 0, z: 110 };
  move(p, 0, -80, 0.35, world);
  assert.ok(Math.hypot(p.x, p.z) >= RING.rOut + 1.2 + 0.35 - 1e-6, `ended inside at ${p.x}, ${p.z}`);
});

test('the walk area has an outer edge', () => {
  const p = { x: 500, z: 0 };
  resolve(p, 0.35, { circles: [], boxes: [], bound: { x: 0, z: 0, r: 175 } });
  assert.ok(Math.abs(p.x - 174.65) < 1e-9);
});

test('lattice leaves both the ground arcade and the northern opening clear', () => {
  const b = arcLattice({rOut:RING.rOut, depth:.6, half:RING.half, y0:RING.floorH, rows:4, rowH:RING.floorH, bayW:4, beamW:.5});
  const p = b.build().attributes.position;
  assert.ok(p.count>100 && p.array.every(Number.isFinite));
  for(let i=0;i<p.count;i++){
    assert.ok(p.getY(i) > 2.7 && p.getY(i)<RING.height);
    assert.ok(Math.abs(Math.atan2(p.getX(i),p.getZ(i))) < RING.half + .02);
  }
});

test('college coordinates round trip including walk spawn', () => {
  const {u,v}=worldToBlock(SPAWN.block.x,SPAWN.block.z);
  const p=blockToWorld(u,v);
  assert.ok(Math.hypot(p.x-SPAWN.block.x,p.z-SPAWN.block.z)<1e-6);
  assert.ok(u>BLOCK.face.u+BLOCK.face.colR);
});

test('the college has two rear towers, a broad middle wing and a shallow curved front', () => {
  const covered = (u, v) => BLOCK.wings.some((w) => u > w.u0 && u < w.u1 && v > w.v0 && v < w.v1);
  assert.ok(!covered(-60, 0), 'gap between rear towers');
  for (const side of [-1, 1]) {
    assert.ok(covered(-60, side * 22), 'rear tower');
    assert.ok(covered(0, side * 45), 'middle wing');
    assert.ok(!covered(0, side * 47), 'outside the wing');
  }
  const front = headOutline();
  const depth = Math.max(...front.map(([u]) => u)) - BLOCK.head.end[0];
  assert.ok(Math.abs(depth - 7.4) < .3, 'depth from the outer ends of the curve');
  for (const well of SMALL_COURTS) {
    assert.ok(!covered((well.u0 + well.u1) / 2, (well.v0 + well.v1) / 2));
  }
});

test('the roof encloses five courtyards and two small light wells without filling their centres', () => {
  const {cells, loops} = footprint(BLOCK.wings);
  assert.equal(BLOCK.courts.length,5);
  assert.equal(loops.length,6+SMALL_COURTS.length);
  for (const c of BLOCK.courts) {
    assert.ok(!cells.some(r=>c.u>r.u0 && c.u<r.u1 && c.v>r.v0 && c.v<r.v1));
  }
});

test('every walk stop has room to move clear of trees at every quality tier', () => {
  for (const override of ['low', 'mid', 'high']) {
    const { trunks } = planSite(pickQuality({ override }));
    for (const [name, p] of Object.entries(SPAWN)) {
      assert.ok(trunks.every(t => Math.hypot(t.x - p.x, t.z - p.z) > 2), name + ' at ' + override);
    }
  }
});

test('water stays clear of tree trunks and all walk spawns',()=>{
  assert.ok(BANK.length>=8 && inPond(150,-250));
  for(const p of [...planSite(pickQuality({override:'high'})).trunks,...Object.values(SPAWN)]) assert.ok(!inPond(p.x,p.z));
});

const inBox = (x, z, o, pad) => {
  const dx = x - o.x, dz = z - o.z;
  return Math.abs(dx * o.ux + dz * o.uz) < o.hu + pad && Math.abs(-dx * o.uz + dz * o.ux) < o.hv + pad;
};
const footprintPoints = (b) => {
  const o = contextObb(b), pts = [];
  for (let a = -1; a <= 1.001; a += 0.125) for (let c = -1; c <= 1.001; c += 0.125) pts.push({ x: o.x + o.ux * o.hu * a - o.uz * o.hv * c, z: o.z + o.uz * o.hu * a + o.ux * o.hv * c });
  return pts;
};

test('surrounding blocks stay off roads, water, paving, the yard and the main buildings', () => {
  const clash = (x, z) => {
    const r = Math.hypot(x, z);
    if (r > RING.rIn - 2 && r < RING.roofOut + 2 && Math.abs(Math.atan2(x, z)) < RING.half + 0.05) return 'lattice';
    if (BLOCK.wings.some((w) => inBox(x, z, blockObb(w.u0, w.u1, w.v0, w.v1), 2))) return 'college';
    if (inHead(x, z, 2)) return 'college head';
    if (Math.hypot(x - AHS.x, z - AHS.z) < AHS.r + 6) return 'AHS';
    if (Math.hypot(x - GALLERY.x, z - GALLERY.z) < GALLERY.r + 2) return 'gallery';
    if (onRoad(x, z, 0.5)) return 'road';
    if (inPond(x, z, 1)) return 'pond';
    if (onPaved(x, z, 0.3) || onParking(x, z, 1)) return 'paving';
    if (inYard(x, z, 1)) return 'yard';
    return null;
  };
  for (const b of CONTEXT) {
    for (const p of footprintPoints(b)) assert.equal(clash(p.x, p.z), null, `block ${b.id} at ${p.x.toFixed(0)},${p.z.toFixed(0)}`);
    for (const [name, s] of Object.entries(SPAWN)) assert.ok(!inBox(s.x, s.z, contextObb(b), 3), `spawn ${name} inside block ${b.id}`);
  }
  assert.equal(new Set(CONTEXT.map((b) => b.id)).size, CONTEXT.length, 'block ids are unique');
});

test('no tree trunk stands inside a surrounding block', () => {
  const { trunks } = planSite(pickQuality({ override: 'high' }));
  const boxes = CONTEXT.map(contextObb);
  for (const t of trunks) assert.ok(!boxes.some((o) => inBox(t.x, t.z, o, 0.3)), `trunk at ${t.x.toFixed(1)},${t.z.toFixed(1)}`);
});

test('every road end joins another road or leaves the walk area', () => {
  const ends = (r) => r.kind === 'line' ? [r.a, r.b] : [-1, 1].map((k) => { const t = r.mid + k * r.half; return { x: r.x + Math.sin(t) * r.R, z: r.z + Math.cos(t) * r.R }; });
  // The college road and the short service road beside it end in the forecourt.
  const deadEnds = new Set([ROADS[5], ROADS[7]]);
  for (const [i, r] of ROADS.entries()) {
    if (deadEnds.has(r)) continue;
    for (const p of ends(hospitalRoad(r))) {
      const atDrive = HOSPITAL.drive.some(([x, z]) => Math.hypot(x - p.x, z - p.z) < 1);
      const atSideRoad = SIDE_ROAD.line.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 1);
      assert.ok(onRoad(p.x, p.z, .5, r) || atSideRoad || atDrive || !inBound(p.x, p.z, 5), `road ${i} ends loose at ${p.x.toFixed(0)},${p.z.toFixed(0)}`);
    }
  }
});

test('the side road runs clear from the drive to the hostel road, with the footpath beside the buses', () => {
  const { trunks } = planSite(pickQuality({ override: 'high' })), inRun = (p, o, pad) => inBox(p.x, p.z, o, pad);
  const hostel = ROADS[4].b, line = SIDE_ROAD.line, first = line[0], last = line.at(-1);
  assert.ok(onRoad(first.x, first.z) && onRoad(last.x, last.z), 'both ends meet a road');
  assert.ok(Math.hypot(last.x - hostel.x, last.z - hostel.z) < 6);
  for (const p of line) {
    assert.ok(!onBuilding(p.x, p.z, 3.5), `building beside ${p.x.toFixed(0)},${p.z.toFixed(0)}`);
    assert.ok(!trunks.some((t) => Math.hypot(t.x - p.x, t.z - p.z) < 3.6), `trunk on the road at ${p.x.toFixed(0)},${p.z.toFixed(0)}`);
    assert.ok(!SIDE_WALL.runs.some((run) => inRun(p, run, 3.8)));
    assert.ok(bikeSlots().every((b) => Math.hypot(b.x - p.x, b.z - p.z) > 4.6), 'the bikes stand off the road');
  }
  // Nothing but paving between the drive, the footpath and the road up to the avenue.
  for (let s = 2; s < FOOTPATH.to; s += .5) for (let w = 0; w < 7; w += .5) {
    if (s <= FOOTPATH.from && w > 3) continue;
    const p = southRoadPoint(s, w);
    assert.ok(onPaved(p.x, p.z) || onRoad(p.x, p.z), `gap at ${s},${w}`);
  }
  assert.ok(![...busBays].some((b) => [BUS_APRON, FOOTPATH].some(({ points }) => points.some(([x, z]) => inBox(x, z, b, .5)))), 'no bay stands on the paving');
  assert.ok(!SIDE_WALL.runs.some((run) => trunks.some((t) => inBox(t.x, t.z, run, .4))), 'no trunk stands in the wall');
  assert.ok(!onPaved(272, -201) && !onRoad(320, -160), 'the loose pavers and the diagonal road are gone');
});

test('quality tiers', () => {
  assert.equal(pickQuality({ mobile: true, dpr: 3, cores: 4, memory: 3 }).tier, 'low');
  const phone = pickQuality({ mobile: true, dpr: 3, cores: 8, memory: 8 });
  assert.equal(phone.tier, 'mid');
  assert.equal(phone.pixelRatio, 1.25);
  assert.equal(pickQuality({ dpr: 1, cores: 8 }).pixelRatio, 1);
  assert.equal(pickQuality({ override: 'low', cores: 16 }).tier, 'low');
  assert.equal(pickQuality({ override: 'bogus', cores: 4 }).tier, 'mid');
});

test('frame governor lowers resolution when frames drop and recovers', () => {
  const q = pickQuality({ dpr: 2, cores: 8 });
  const gov = new FrameGovernor(q);
  let r = null;
  for (let i = 0; i < 40; i++) r = gov.sample(1 / 20) ?? r;
  assert.ok(r < q.pixelRatio);
  let up = null;
  for (let i = 0; i < 200; i++) up = gov.sample(1 / 60) ?? up;
  assert.ok(up > r);
  assert.ok(gov.ratio <= q.maxPixelRatio);
});

const benchWorld = () => {
  const obbs = [], meshes = [];
  buildBenchPath({ add: mesh => meshes.push(mesh), environment: null }, obbs);
  return { obbs, meshes };
};
const walkPlan = tier => planSite(pickQuality({ override: tier })).trunks.map(t => ({ ...worldToBlock(t.x, t.z), r: t.r || 0 }));

test('bench yard is open to the new wall and the court huts fit inside the roofed block', async () => {
  const { blockColliders } = await import('../src/block.js');
  const world = { ...blockColliders(), boxes: [], arcs: [] };
  for (const [u, face] of [[0, -46.2], [25, -27.6], [35, -27.6], [42, -24]]) {
    const yard = blockToWorld(u, face - .7), wall = blockToWorld(u, face + .2);
    assert.equal(onBuilding(yard.x, yard.z), false, `yard at ${u}`);
    assert.equal(canStand(yard.x, yard.z, 0, world), true, `yard collider at ${u}`);
    assert.equal(onBuilding(wall.x, wall.z), true, `wall at ${u}`);
    assert.equal(canStand(wall.x, wall.z, 0, world), false, `wall collider at ${u}`);
  }
  const c = BLOCK.courts[1], huts = middleCourtHuts();
  assert.equal(huts.length, 4);
  for (const h of huts) {
    assert.ok(h.u - 3.25 >= c.u0 && h.u + 3.25 <= c.u1);
    assert.ok(h.v - 2.2 >= c.v0 && h.v + 2.2 <= c.v1);
  }
  const layout = planSite(pickQuality({ override: 'high' }));
  for (const t of GARDEN_TREES) {
    assert.ok(layout.trunks.includes(t) && layout.courtPlants.trees.includes(t));
    assert.equal(onBuilding(t.x, t.z, t.r), false);
    const { u, v } = worldToBlock(t.x, t.z), { s, w } = walkLocal(u, v);
    for (const h of HEAPS) assert.ok(Math.hypot((s - h.s) / (h.rx + t.r), (w - h.w) / (h.rz + t.r)) > 1);
  }
});

test('the tape separates the soil heaps from the benches and raised walk', () => {
  assert.ok(WORKS_TAPE.w < WALK_BANDS.ledge[0]);
  assert.ok(WORKS_TAPE.w < -BENCH.depth / 2);
  for (const heap of HEAPS) assert.ok(heap.w + heap.rz * 1.14 < WORKS_TAPE.w);
  for (const run of NET_RUNS) assert.ok(run.w + .26 < WORKS_TAPE.w);
});

test('the pavement carries a walker up and down at the straight and curved sections', () => {
  class Walker extends WalkControls { bind() {} }
  const { obbs, meshes } = benchWorld();
  const world = { boxes: [], circles: [], obbs, arcs: [] };
  const paving = meshes.find(m => m.name === 'roadside-walk-pavers');
  assert.ok(paving);
  const kerb = meshes.find(m => m.name === 'roadside-kerb');
  const edge = kerb.geometry.attributes.position;
  for (let i = 0; i < edge.count; i++) {
    const { u, v } = worldToBlock(edge.getX(i), edge.getZ(i));
    const { w } = walkLocal(u, v);
    assert.ok(w >= WALK_BANDS.kerb[0] - .001 && w <= WALK_BANDS.kerb[1] + .001);
    assert.ok(edge.getY(i) >= 0 && edge.getY(i) <= WALK_LIFT + 1e-6);
  }
  const positions = paving.geometry.attributes.position;
  for (let i = 0; i < positions.count; i++) assert.ok(Math.abs(positions.getY(i) - WALK_LIFT) < 1e-6);
  for (const s of [4, 23, 39, WALK.turn, WALK.end - 2]) {
    const outside = walkPoint(s, 3.2), inside = walkPoint(s, 1.65);
    const a = blockToWorld(outside.u, outside.v), b = blockToWorld(inside.u, inside.v);
    assert.equal(floorAt(a.x, a.z), 0);
    assert.equal(floorAt(b.x, b.z), WALK_LIFT);
    const camera = new PerspectiveCamera();
    camera.position.set(a.x, 1.65, a.z);
    const walker = new Walker(camera, null, world, { stick: { classList: { remove() {} } } });
    walker.enable();
    walker.yaw = Math.atan2(a.x - b.x, a.z - b.z);
    walker.held.add('f');
    for (let i = 0; i < 30; i++) walker.update(1 / 60);
    assert.equal(walker.ground, WALK_LIFT, `step up at ${s}`);
    assert.equal(walker.flight, null);
    walker.held.clear();
    walker.held.add('b');
    for (let i = 0; i < 45; i++) walker.update(1 / 60);
    assert.equal(walker.ground, 0, `step down at ${s}`);
    assert.equal(walker.flight, null);
  }
});

test('the road infill meets the lane for the whole walk', () => {
  const geometry = roadsideApproachGeometry();
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i += 2) {
    const kerb = worldToBlock(p.getX(i), p.getZ(i));
    const edge = worldToBlock(p.getX(i + 1), p.getZ(i + 1));
    const a = walkLocal(kerb.u, kerb.v), b = walkLocal(edge.u, edge.v);
    assert.ok(Math.abs(a.w - (WALK_BANDS.kerb[1] - .02)) < .001);
    assert.ok(b.w >= a.w);
    if (a.s > WALK.run && a.s < WALK.turn) assert.ok(b.w < 3, 'the road runs right beside the garden walk');
    if (edge.v > FORECOURT_EDGE - .2) assert.ok(a.s > WALK.turn, 'only the last straight borders the forecourt');
    else assert.ok(onRoad(p.getX(i + 1), p.getZ(i + 1)), `road gap at ${a.s}`);
  }
  geometry.dispose();
});

test('the walk follows the real road edge round the garden and ends at the orange wall', async () => {
  const before = walkPoint(WALK.run - 1e-6), after = walkPoint(WALK.run + 1e-6);
  assert.ok(Math.hypot(before.u - after.u, before.v - after.v) < 1e-5);
  assert.ok(before.h === 0 && after.h < 1e-6);
  for (const s of [0, 30, WALK.run, 80, WALK.turn, (WALK.turn + WALK.exit) / 2, WALK.exit, WALK.end]) {
    for (const w of [WALK_BANDS.ledge[0], 0, WALK_BANDS.kerb[1]]) {
      const p = walkPoint(s, w), back = walkLocal(p.u, p.v);
      assert.ok(Math.abs(back.s - s) < 1e-6 && Math.abs(back.w - w) < 1e-6);
    }
  }
  // Middle of the pale strip in block coordinates, read off the capture.
  for (const [u, v] of [[24.9, -56.1], [36, -56.3], [47.2, -54.4], [58.7, -49.9], [66.1, -44], [70.3, -38.6], [71.3, -33], [67.8, -26.5]]) {
    const { s, w } = walkLocal(u, v);
    assert.ok(s > 0 && s < WALK.end && Math.abs(w) < 2.1, `${w.toFixed(1)} m off the strip at ${u},${v}`);
  }
  for (const joint of [WALK.turn, WALK.exit]) {
    const a = walkPoint(joint - 1e-6), b = walkPoint(joint + 1e-6);
    assert.ok(Math.hypot(a.u - b.u, a.v - b.v) < 1e-5 && Math.abs(a.h - b.h) < 1e-5, 'no kink');
  }
  // The last straight stops at the orange wall, between its tip and the notch.
  const end = walkPoint(WALK.end), { tip, notch } = BLOCK.head;
  assert.ok(Math.hypot(end.u - (tip[0] + notch[0]) / 2, end.v + (tip[1] + notch[1]) / 2) < 3, 'the walk reaches the orange wall');
  const { blockColliders } = await import('../src/block.js');
  const world = { ...blockColliders(), boxes: [], arcs: [] };
  for (let s = 0; s <= WALK.end; s += .5) for (const w of [0, .82, 1.9]) {
    const p = walkPoint(s, w), c = blockToWorld(p.u, p.v);
    const clear = s < WALK.turn ? !onBuilding(c.x, c.z, .1) : canStand(c.x, c.z, WALK_LIFT, world);
    assert.ok(clear, `walk runs into the building at ${s}`);
  }
});

test('the yard stays open between the white block and the garden, with a paved drive beside it', () => {
  const layout = planSite(pickQuality({ override: 'high' }));
  const inYard = (u, v) => u > 20 && u < CROSS_DRIVE.u1 && v > -53.5 && v < -28;
  assert.ok(layout.trunks.every(t => { const { u, v } = worldToBlock(t.x, t.z); return !inYard(u, v); }), 'trunk in the yard');
  const drive = blockToWorld((CROSS_DRIVE.u0 + CROSS_DRIVE.u1) / 2, -40);
  assert.ok(onPaved(drive.x, drive.z));
  for (const s of [...BENCH_S, ...GRATE_S]) {
    const { u } = walkPoint(s, 0);
    assert.ok(u < CROSS_DRIVE.u0 - .5 || u > CROSS_DRIVE.u1 + .5, 'seat or grate blocks the cross drive');
  }
});

test('one grate fills each gap between garden seats and none lies under a seat', () => {
  for (const s of GRATE_S) assert.ok(BENCH_S.every(b => Math.abs(b - s) >= BENCH.length / 2 + .75 - 1e-9), `grate under a seat at ${s}`);
  const garden = BENCH_S.filter(s => s < WALK.turn);
  for (let i = 1; i < garden.length; i++) assert.equal(GRATE_S.filter(s => s > garden[i - 1] && s < garden[i]).length, 1);
  assert.ok(BENCH_S.every(s => s + BENCH.length / 2 < WALK.turn || s - BENCH.length / 2 > WALK.exit), 'no seat on the right turn');
  assert.ok(BENCH_S.every(s => s > WALK.yard), 'no seat beside the white block');
});

test('no planting that is drawn stands on a road', () => {
  const site = planSite(pickQuality({ override: 'high' }));
  for (const [name, list] of Object.entries({ ...site, courtTrees: site.courtPlants.trees })) {
    if (!Array.isArray(list)) continue;
    const bad = list.filter(p => !p.hidden && onRoad(p.x, p.z)).map(p => worldToBlock(p.x, p.z));
    assert.deepEqual(bad, [], name);
  }
});

test('the factory wall stands beyond the road, clear of trunks and buildings', () => {
  const { trunks } = planSite(pickQuality({ override: 'high' }));
  FACTORY_WALL.points.forEach(([u1, v1], i) => {
    if (!i) return;
    const [u0, v0] = FACTORY_WALL.points[i - 1], n = Math.ceil(Math.hypot(u1 - u0, v1 - v0));
    for (let k = 0; k <= n; k++) {
      const p = blockToWorld(u0 + (u1 - u0) * k / n, v0 + (v1 - v0) * k / n);
      assert.ok(!onRoad(p.x, p.z, .3), 'wall on the road');
      assert.ok(!CONTEXT.some(b => inBox(p.x, p.z, contextObb(b), .1)), 'wall in a building');
      assert.ok(trunks.every(t => Math.hypot(t.x - p.x, t.z - p.z) > .5), 'wall through a trunk');
    }
  });
});

test('benches lie on the walk and face its tangent, with a 0.45 m seat that blocks', () => {
  const { obbs } = benchWorld();
  const seats = obbs.filter(o => o.surface && o.seat?.canTurn);
  assert.equal(seats.length, BENCH_S.length);
  seats.forEach((o, i) => {
    assert.equal(o.maxY, WALK_LIFT + BENCH.top);
    assert.equal(BENCH.top, .45);
    const local = worldToBlock(o.x, o.z), onWalk = walkLocal(local.u, local.v);
    assert.ok(Math.abs(onWalk.w) < 1e-6 && Math.abs(onWalk.s - BENCH_S[i]) < 1e-6);
    const heading = BLOCK.a + walkPoint(BENCH_S[i]).h;
    assert.ok(Math.hypot(o.ux - Math.cos(heading), o.uz - Math.sin(heading)) < 1e-9);
  });
  assert.ok(seats.some(o => Math.atan2(o.uz, o.ux) - BLOCK.a > .1), 'some seats stand round the bend');
  const seat = seats[2], p = { x: seat.x - seat.ux * 3, z: seat.z - seat.uz * 3 };
  move(p, seat.ux * 3, seat.uz * 3, .35, { boxes: [], circles: [], obbs });
  assert.ok(Math.hypot(p.x - seat.x, p.z - seat.z) > BENCH.length / 2 + .3);
});

test('rings, inspection boxes and heaps block the walker', () => {
  const { obbs } = benchWorld();
  const stands = [
    ...RING_STACKS.map(r => [r.s, CONCRETE_RING.w]),
    ...INSPECTION_BOXES.s.map(s => [s, INSPECTION_BOXES.w]),
    ...HEAPS.map(h => [h.s, h.w]),
  ];
  for (const [s, w] of stands) {
    const c = walkObb(s, w, 0, 0), p = { x: c.x - c.ux * 4, z: c.z - c.uz * 4 };
    move(p, c.ux * 4, c.uz * 4, .35, { boxes: [], circles: [], obbs });
    assert.ok(Math.hypot(p.x - c.x, p.z - c.z) > .55, 'blocked at s=' + s);
  }
  const rings = obbs.filter(o => Math.abs(o.hu - (CONCRETE_RING.radius - .02)) < 1e-9);
  assert.equal(rings.length, RING_STACKS.length);
  const boxes = obbs.filter(o => Math.abs(o.hu - INSPECTION_BOXES.side / 2) < 1e-9);
  assert.equal(boxes.length, INSPECTION_BOXES.s.length);
  // Rings and boxes stop at their tops, so a head above them does not hit them.
  for (const o of [...rings, ...boxes]) assert.ok(o.surface && o.maxY > WALK_LIFT && o.maxY < WALK_LIFT + 1);
});

test('a walker passes every seat, ring and box along the bench walk', () => {
  const { obbs } = benchWorld();
  const world = { boxes: [], circles: [], obbs };
  // Narrowest gap across the walk beside each obstacle, seat edge to obstacle edge.
  const seatEdge = BENCH.depth / 2;
  assert.ok(CONCRETE_RING.w - CONCRETE_RING.radius - WALK_BANDS.ledge[0] > 1.2, 'room inside the rings');
  const nearBox = BENCH_S.filter(s => INSPECTION_BOXES.s.some(b => Math.abs(b - s) < BENCH.length / 2 + INSPECTION_BOXES.side / 2));
  if (nearBox.length) assert.ok(INSPECTION_BOXES.w - INSPECTION_BOXES.side / 2 - seatEdge > .85, 'room between seat and box');
  const at = s => { const q = walkPoint(s, benchLane(s)); return blockToWorld(q.u, q.v); };
  const p = at(WALK.end - .5);
  let error = 0;
  for (let s = WALK.end - .5; s > 0; s -= .25) {
    const t = at(s);
    move(p, t.x - p.x, t.z - p.z, .35, world);
    error = Math.max(error, Math.hypot(p.x - t.x, p.z - t.z));
  }
  assert.ok(error < .05, 'walker drifted ' + error.toFixed(3) + ' m off the lane');
});

test('the walk has no blocked stop from the canteenPath spawn, and keeps out of trees', () => {
  const { obbs } = benchWorld();
  const spawn = SPAWN.canteenPath, start = worldToBlock(spawn.x, spawn.z);
  const home = walkLocal(start.u, start.v);
  assert.ok(onRoadsideWalk(start.u, start.v));
  const p = { x: spawn.x, z: spawn.z };
  const world = { boxes: [], circles: [], obbs };
  assert.ok(obbs.every(o => {
    const dx = p.x - o.x, dz = p.z - o.z;
    return Math.abs(dx * o.ux + dz * o.uz) > o.hu + .35 || Math.abs(-dx * o.uz + dz * o.ux) > o.hv + .35;
  }));
  // Towards the entrance along the paver strip, then back to the canteen end on the road side.
  for (const [from, to, w] of [[home.s, WALK.end, home.w], [WALK.end, 0, 3.1], [0, WALK.end, 3.1]]) {
    const first = walkPoint(from, w), q = blockToWorld(first.u, first.v);
    const step = Math.sign(to - from) * .5;
    for (let s = from + step; step > 0 ? s < to + step : s > to + step; s += step) {
      const next = walkPoint(Math.min(Math.max(s, 0), WALK.end), w), n = blockToWorld(next.u, next.v);
      move(q, n.x - q.x, n.z - q.z, .35, world);
      assert.ok(Math.hypot(q.x - n.x, q.z - n.z) < .001, 'blocked at s=' + s.toFixed(1) + ' w=' + w);
    }
  }
  for (const tier of ['low', 'mid', 'high']) {
    for (const t of walkPlan(tier)) assert.ok(!onRoadsideWalk(t.u, t.v, .2), 'tree on the walk at ' + t.u.toFixed(1) + ',' + t.v.toFixed(1));
    const site = planSite(pickQuality({ override: tier }));
    for (const kind of ['shrubs', 'flowers', 'grass']) {
      for (const p of site[kind]) {
        const l = worldToBlock(p.x, p.z);
        assert.ok(p.hidden || !onRoadsideWalk(l.u, l.v), kind + ' on the walk at ' + l.u.toFixed(1) + ',' + l.v.toFixed(1));
      }
    }
  }
});

test('works and net stay clear of trunks and inside their bands', () => {
  const { meshes } = benchWorld();
  const trees = walkPlan('high').filter(t => {
    const l = walkLocal(t.u, t.v);
    return l.s > -3 && l.s < WALK.end + 3 && l.w > -9 && l.w < 3;
  });
  assert.ok(trees.length);
  for (const mesh of meshes) {
    if (!mesh.geometry || mesh.isInstancedMesh || mesh.geometry.attributes.position.count > 200000) continue;
    const points = mesh.geometry.attributes.position;
    // Net, tape and heap meshes carry block coordinates; paving ribbons carry world ones.
    if (!mesh.rotation.y) continue;
    for (let i = 0; i < points.count; i++) {
      const u = points.getX(i), v = points.getZ(i);
      assert.ok(trees.every(t => Math.hypot(u - t.u, v - t.v) > t.r - .01 || points.getY(i) > 2.2), 'mesh hits a trunk');
    }
  }
  const geometry = shadeNetGeometry();
  geometry.computeBoundingBox();
  assert.ok(geometry.boundingBox.min.y >= .05 && geometry.boundingBox.max.y < 2.3);
  const points = geometry.attributes.position;
  for (let i = 0; i < points.count; i++) {
    const l = walkLocal(points.getX(i), points.getZ(i));
    // Float32 vertex rounding grows when converting the inner bend back to arc length.
    const tolerance = 1e-5;
    const run = NET_RUNS.find(r => l.s >= r.ties[0][0] - tolerance && l.s <= r.ties.at(-1)[0] + tolerance);
    assert.ok(run, 'net outside its runs');
    assert.ok(l.w > run.w - .1 && l.w < run.w + .26);
  }
  geometry.dispose();
});

const ROW_BOARDS = [ENTRANCE_BANNER, WORKSHOP_BANNER, FAR_BANNER];
// Metres to the nearest angled orange wall beside the porch.
const orangeWallGap = (x, z) => {
  const { u, v } = worldToBlock(x, z), { root, tip, notch, end } = BLOCK.head;
  return Math.min(...[[root, tip], [tip, notch], [notch, end]].map(([a, b]) => {
    const du = b[0] - a[0], dv = b[1] - a[1];
    const t = Math.min(1, Math.max(0, ((u - a[0]) * du + (Math.abs(v) - a[1]) * dv) / (du * du + dv * dv)));
    return Math.hypot(u - a[0] - t * du, Math.abs(v) - a[1] - t * dv);
  }));
};

test('three boards stand behind the seats by the porch and one before the turn', () => {
  const { obbs, meshes } = benchWorld();
  const boards = meshes.filter(m => m.name === 'placement-banner');
  assert.equal(boards.length, 4);
  // In the December view the board and last seats sit to the right of the porch.
  const edge = FAR_BANNER.s + FAR_BANNER.width / 2;
  assert.ok(walkPoint(edge, FAR_BANNER.w).v < -10);
  assert.ok(walkPoint(BENCH_S.at(-1) + BENCH.length / 2).v < -10);
  for (const b of [...ROW_BOARDS, PLACEMENT_BANNER]) {
    const p = walkPoint(b.s, b.w), c = blockToWorld(p.u, p.v);
    assert.ok(boards.some(m => Math.hypot(m.position.x - c.x, m.position.z - c.z) < .001));
    assert.ok(obbs.some(o => Math.hypot(o.x - c.x, o.z - c.z) < .001));
    assert.ok(b.w < WALK_BANDS.ledge[0]);
  }
});

test('all boards stand behind the seats, parallel to the walk, print towards the path', () => {
  const { meshes } = benchWorld();
  for (const b of [PLACEMENT_BANNER, ...ROW_BOARDS]) {
    const p = walkPoint(b.s, b.w), c = blockToWorld(p.u, p.v);
    const board = meshes.find(m => m.name === 'placement-banner' && Math.hypot(m.position.x - c.x, m.position.z - c.z) < .001);
    const normal = { x: Math.sin(board.rotation.y), z: Math.cos(board.rotation.y) };
    const q = walkPoint(b.s, 1), eye = blockToWorld(q.u, q.v);
    const d = Math.hypot(eye.x - c.x, eye.z - c.z);
    assert.ok((normal.x * (eye.x - c.x) + normal.z * (eye.z - c.z)) / d > .99, `print turned away at s=${b.s}`);
    const h = BLOCK.a + walkPoint(b.s).h;
    assert.ok(Math.abs(normal.x * Math.cos(h) + normal.z * Math.sin(h)) < 1e-6);
  }
});

test('the red 36 LPA board stands two seats before the turn, every board clear of road, trees and building', () => {
  const b = PLACEMENT_BANNER, { obbs } = benchWorld();
  const before = BENCH_S.filter(s => s + BENCH.length / 2 < WALK.turn);
  assert.equal(b.s, before.at(-2));
  assert.ok(b.s + b.width / 2 < WALK.turn);
  assert.ok(b.width >= 2.5 && b.width <= 3);
  assert.equal(b.bottom, 1);
  for (const board of [PLACEMENT_BANNER, ...ROW_BOARDS]) {
    const p = walkPoint(board.s, board.w), c = blockToWorld(p.u, p.v);
    const banner = obbs.find(o => Math.hypot(o.x - c.x, o.z - c.z) < .001);
    const sides = [-1, 1].map(k => ({ x: banner.x + k * banner.ux * board.width / 2, z: banner.z + k * banner.uz * board.width / 2 }));
    for (const tier of ['low', 'high']) {
      const { trunks } = planSite(pickQuality({ override: tier }));
      for (const q of [{ x: banner.x, z: banner.z }, ...sides]) {
        // The outline of the college also covers the open porch, where the row ends.
        assert.ok(!onRoad(q.x, q.z) && (inHead(q.x, q.z, .3) || !onBuilding(q.x, q.z, .3)));
        assert.ok(orangeWallGap(q.x, q.z) > 1, 'banner hits the orange wall');
        assert.ok(trunks.every(t => {
          if (Math.hypot(t.x - q.x, t.z - q.z) > (t.r || 0) + .8) return true;
          // The palms and a lamp post stand close, but wholly behind the boards.
          const spot = worldToBlock(t.x, t.z);
          return walkLocal(spot.u, spot.v).w + t.r < board.w - .05;
        }), 'banner hits a trunk');
      }
    }
    const local = worldToBlock(banner.x, banner.z), at = walkLocal(local.u, local.v);
    assert.ok(Math.abs(at.s - board.s) < 1e-6 && Math.abs(at.w - board.w) < 1e-6);
  }
});

test('the boards run 44 LPA, workshop, dark board towards the orange wall', () => {
  let last = WALK.exit;
  for (const b of ROW_BOARDS) {
    assert.ok(b.s - b.width / 2 > last, 'boards overlap or reach into the turn');
    last = b.s + b.width / 2 + .3;
  }
  assert.ok(last < WALK.end);
});

test('the 44 LPA board stands after the right turn, behind seats', () => {
  const b = ENTRANCE_BANNER;
  assert.ok(b.s - b.width / 2 > WALK.exit);
  const after = BENCH_S.filter(s => s > WALK.exit);
  assert.equal(after.length, 4);
  for (let i = 1; i < 4; i++) assert.ok(after[i] - after[i - 1] - PORCH_SEAT.length > 1, 'a clear gap between seats');
  assert.ok(after.slice(0, 2).every(s => Math.abs(s - b.s) < BENCH.length / 2 + b.width / 2), 'behind the first two seats');
});

test('Sirappu SEC faces the drive on the palm island across from the benches', () => {
  const s = SEC_SIGN;
  assert.ok(signPoint(-s.width / 2, 0)[1] < -3, 'on the right as you face the doors');
  const centre = blockToWorld(s.u, s.v);
  assert.ok(blocked(centre.x, centre.z));
  for (const end of [-1, 1]) for (const side of [-1, 1]) {
    const [u, v] = signPoint(end * s.width / 2, side * s.depth / 2), p = blockToWorld(u, v);
    assert.ok(inEntranceBed(u, v), 'the whole wall stands inside the kerb');
    assert.ok(!onRoad(p.x, p.z) && !onPaved(p.x, p.z));
  }
});

test('a planted island fills the space before the centre column and the drive runs round both ends', () => {
  const columns = frontColumns(), [centre] = [...columns].sort((a, b) => Math.abs(a[1]) - Math.abs(b[1]));
  assert.ok(Math.abs(centre[1]) < .01, 'seven columns leave one in the middle');
  for (let u = centre[0] + 1; u < 80.5; u += .5) {
    const p = blockToWorld(u, 0);
    assert.ok(inEntranceBed(u, 0) && !onPaved(p.x, p.z) && !onRoad(p.x, p.z), `planted at ${u}`);
  }
  const outline = entranceBedOutline();
  outline.forEach(([u, v], i) => {
    const [nu, nv] = outline[(i + 1) % outline.length];
    assert.ok(Math.hypot(nu - u, nv - v) < 1.4, `the kerb line has no jump at ${u}, ${v}`);
  });
  for (const [u, v] of outline) for (const [cu, cv] of columns) assert.ok(Math.hypot(u - cu, v - cv) > .6, 'the kerb clears the columns');
  for (const v of [-15, 15, 18, 21]) for (let u = 64.5; u < 70; u += .5) {
    const p = blockToWorld(u, v);
    assert.ok(onPaved(p.x, p.z) || onRoadsideApproach(p.x, p.z), `the drive is open at ${u}, ${v}`);
  }
  for (const p of [...BED_PALMS, ...BED_BORDER]) {
    const { u, v } = worldToBlock(p.x, p.z);
    assert.ok(inEntranceBed(u, v, -.2), `${u}, ${v} is on the island`);
  }
  for (const p of BED_PALMS) {
    const { u, v } = worldToBlock(p.x, p.z);
    assert.ok(Math.hypot(u - SEC_FOUNTAIN.u, v - SEC_FOUNTAIN.v) > SEC_FOUNTAIN.r + p.r + .3);
    const [x, z] = signLocal(u, v);
    assert.ok(Math.abs(x) > SEC_SIGN.width / 2 + p.r || Math.abs(z) > SEC_SIGN.depth / 2 + p.r);
  }
});

test('visitors reach the steps on paving, and no start point faces a column', () => {
  const columns = frontColumns();
  for (let i = 1; i < DOOR_ROUTE.length; i++) for (let t = 0; t <= 1; t += .05) {
    const [a, b] = [DOOR_ROUTE[i - 1], DOOR_ROUTE[i]], u = a[0] + (b[0] - a[0]) * t, v = a[1] + (b[1] - a[1]) * t, p = blockToWorld(u, v);
    assert.ok(onRoad(p.x, p.z) || onPaved(p.x, p.z) || onRoadsideApproach(p.x, p.z), `paved at ${u}, ${v}`);
    assert.ok(columns.every((c) => Math.hypot(u - c[0], v - c[1]) > .9), `clear of the columns at ${u}, ${v}`);
  }
  const from = worldToBlock(SPAWN.entrance.x, SPAWN.entrance.z), look = worldToBlock(SPAWN.entrance.look.x, SPAWN.entrance.look.z);
  const length = Math.hypot(look.u - from.u, look.v - from.v);
  for (const [u, v] of columns) {
    const along = ((u - from.u) * (look.u - from.u) + (v - from.v) * (look.v - from.v)) / length;
    const aside = Math.abs((u - from.u) * (look.v - from.v) - (v - from.v) * (look.u - from.u)) / length;
    assert.ok(along < 0 || along > length || aside > 1.5, `column ${u}, ${v} blocks the view`);
  }
});

test('SEC fountain sits on the entrance lawn, clear of paths, building and trees', () => {
  const f = SEC_FOUNTAIN, rim = [], nearEnd = signPoint(-SEC_SIGN.width / 2, 0);
  assert.ok(f.v < 0 && Math.hypot(nearEnd[0] - f.u, nearEnd[1] - f.v) > f.r, 'between the letters and the centre of the island');
  const oldBasin = blockToWorld(70.6, -12);
  assert.ok(!blocked(oldBasin.x, oldBasin.z), 'old fountain footprint is free');
  for (let i = 0; i < 16; i++) rim.push(blockToWorld(f.u + f.r * Math.cos(i * Math.PI / 8), f.v + f.r * Math.sin(i * Math.PI / 8)));
  for (const p of [blockToWorld(f.u, f.v), ...rim]) assert.ok(!onPaved(p.x, p.z) && !onRoad(p.x, p.z) && !onBuilding(p.x, p.z, .3));
  const formerSign = blockToWorld(75, -12);
  assert.ok(!blocked(formerSign.x, formerSign.z), 'old sign footprint is free');
  const { trunks } = planSite(pickQuality({ override: 'high' }));
  const c = blockToWorld(f.u, f.v);
  assert.ok(blocked(c.x, c.z));
  assert.ok(trunks.every(t => Math.hypot(t.x - c.x, t.z - c.z) > f.r + (t.r || 0) + .3));
});

test('the sprinklers stand on open lawn and throw their water away from the avenue', async () => {
  const { SPRINKLERS } = await import('../src/site.js');
  const { trunks } = planSite(pickQuality({ override: 'high' }));
  const offRoad = (p) => Math.abs((p.x - AVENUE_START.x) * (GATE.z - AVENUE_START.z) - (p.z - AVENUE_START.z) * (GATE.x - AVENUE_START.x)) / AVENUE_LENGTH;
  assert.ok(SPRINKLERS.length > 24);
  for (const p of SPRINKLERS) {
    const lands = { x: p.x + p.aim.x * 6.3, z: p.z + p.aim.z * 6.3 };
    assert.ok(!blocked(p.x, p.z, .5) && trunks.every((t) => Math.hypot(t.x - p.x, t.z - p.z) > (t.r || 0) + .5));
    assert.ok(offRoad(lands) > offRoad(p) + 6);
  }
});

test('the fountain walls and pool stop walkers, and the pool kerb is a seat', async () => {
  const { fountainColliders } = await import('../src/campus-features.js');
  const world = { boxes: [], polygons: [], ...fountainColliders() }, span = { minY: 0, maxY: 1.7 };
  const dry = (p) => world.circles.every((c) => Math.hypot(c.x - p.x, c.z - p.z) >= c.r);
  for (const x of [-3.2, -2.4, -1.2, 0, 1.2, 2.4, 3.2]) {
    const front = fountainPoint(x, 3.5), back = fountainPoint(x, -3), p = { ...front }, q = { ...back };
    for (let i = 0; i < 60; i++) {
      move(p, (back.x - front.x) / 60, (back.z - front.z) / 60, .35, world, .25, span);
      move(q, (front.x - back.x) / 60, (front.z - back.z) / 60, .35, world, .25, span);
      assert.ok(dry(p) && dry(q), `no way into the water at ${x}`);
    }
  }
  assert.ok(!dry(fountainPoint(0, .5)));
  const by = fountainPoint(0, 2.8), seat = seatAt(by, 1, world);
  assert.equal(seat.y, .36);
  assert.ok(worldToBlock(seat.x, seat.z).u > SEC_FOUNTAIN.u + 1, 'on the road side of the water');
});

test('courtyard galleries leave no upward face in the roof plane', () => {
  const untextured = { map: null, bump: null };
  const group = buildCourtyards(BLOCK, { paint: untextured, concrete: untextured }, []);
  const g = group.getObjectByName('gallery-slabs-and-columns').geometry;
  const p = g.getAttribute('position'), n = g.getAttribute('normal');
  for (let i = 0; i < p.count; i++)
    assert.ok(!(Math.abs(p.getY(i) - BLOCK.height) < 1e-4 && n.getY(i) > .9), 'top face at roof height');
  group.children.forEach(m => { m.geometry.dispose(); m.material.dispose(); });
});

test('value noise wraps whole periods exactly like a true modulo, below zero too', () => {
  // The original lookup, kept as the reference so generated textures stay pixel identical.
  const grid = new Float32Array(256 * 256);
  const r = rng(5);
  for (let i = 0; i < grid.length; i++) grid[i] = r();
  const reference = (x, y, wx, wy) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const fx = x - xi;
    const fy = y - yi;
    const mx = Math.min(wx, 256);
    const my = Math.min(wy, 256);
    const x0 = ((xi % mx) + mx) % mx;
    const y0 = ((yi % my) + my) % my;
    const x1 = (x0 + 1) % mx;
    const y1 = (y0 + 1) % my;
    const a = grid[y0 * 256 + x0];
    const b = grid[y0 * 256 + x1];
    const c = grid[y1 * 256 + x0];
    const d = grid[y1 * 256 + x1];
    const u = fx * fx * (3 - 2 * fx);
    const v = fy * fy * (3 - 2 * fy);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  const noise = valueNoise(5);
  for (const period of [2, 3, 22, 57, 96, 256, 1024]) {
    for (let x = -600; x < 1200; x += 0.73) {
      const y = x * 0.61 + 0.13;
      assert.equal(noise(x, y, period, 60), reference(x, y, period, 60));
    }
  }
});

test('free roam lets the camera zoom close to any building and see the whole campus', () => {
  const f = VIEWS.free;
  assert.ok(f && f.min <= 10 && f.max >= VIEWS.both.max, 'free roam zoom range');
  assert.ok(!f.walkFirst && !SPAWN.free, 'free roam is an aerial view');
  assert.ok(f.fog[1] >= 1200, 'fog keeps distant buildings visible');
});

test('panning keeps the orbit centre inside the campus', async () => {
  const { keepTargetInside } = await import('../src/views.js');
  const { BOUND } = await import('../src/site.js');
  const inside = { x: 100, z: -50 }, cam = { x: 150, y: 80, z: 0 };
  assert.equal(keepTargetInside(inside, cam, BOUND), false);
  assert.deepEqual([inside, cam], [{ x: 100, z: -50 }, { x: 150, y: 80, z: 0 }]);
  const out = { x: BOUND.maxX + 300, z: BOUND.minZ - 40 }, cam2 = { x: out.x + 20, y: 60, z: out.z + 30 };
  assert.equal(keepTargetInside(out, cam2, BOUND), true);
  assert.deepEqual(out, { x: BOUND.maxX, z: BOUND.minZ });
  assert.deepEqual(cam2, { x: BOUND.maxX + 20, y: 60, z: BOUND.minZ + 30 }, 'the camera keeps its offset');
});

test('no shrubs or flowers stand on the palm avenue road', () => {
  const dx = (GATE.x - AVENUE_START.x) / AVENUE_LENGTH, dz = (GATE.z - AVENUE_START.z) / AVENUE_LENGTH;
  for (const override of ['low', 'high']) {
    const { shrubs, flowers } = planSite(pickQuality({ override }));
    for (const p of [...shrubs, ...flowers]) {
      const x = p.x - AVENUE_START.x, z = p.z - AVENUE_START.z;
      const along = x * dx + z * dz, across = -x * dz + z * dx;
      assert.ok(along < 0 || along > AVENUE_LENGTH || Math.abs(across) > 4.4, override + ' planting on the avenue at ' + along.toFixed(1) + ' m');
    }
  }
});

test('both orange walls beside the glass front are solid and the lobby corridor stays open', async () => {
  // The same colliders buildBlock registers, so dropping a wall there fails here.
  const { blockColliders } = await import('../src/block.js');
  const { obbs, circles } = blockColliders();
  const world = { circles, boxes: [], obbs, arcs: [] };
  const { root, tip, notch } = BLOCK.head;
  for (const side of [-1, 1]) {
    for (const [a, b] of [[root, tip], [tip, notch]]) {
      const du = b[0] - a[0], dv = b[1] - a[1], len = Math.hypot(du, dv);
      for (const t of [.1, .5, .9]) {
        const at = (out) => blockToWorld(a[0] + du * t - dv / len * out, side * (a[1] + dv * t + du / len * out));
        const p = at(1), q = at(-1);
        move(p, q.x - p.x, q.z - p.z, 0.3, world);
        assert.ok(Math.hypot(p.x - q.x, p.z - q.z) > 1, `walked through the orange wall at ${t} on side ${side}`);
      }
    }
  }
  // Walk from the lobby, through the join behind the head, down the corridor.
  const from = blockToWorld(50, 0), to = blockToWorld(36, 0), p = { ...from };
  for (let i = 0; i < 48; i++) {
    move(p, (to.x - from.x) / 48, (to.z - from.z) / 48, 0.3, world);
    const { u, v } = worldToBlock(p.x, p.z);
    assert.ok(['lobby', 'corridor'].includes(interiorAt(u, v)), 'left the lobby or corridor at ' + u.toFixed(1));
  }
  assert.ok(Math.hypot(p.x - to.x, p.z - to.z) < 0.01, 'the corridor is blocked');
});

test('the temple terrace and its east steps carry walkers up and down', () => {
  const t = TEMPLE, half = t.half * t.size, floor = t.floor * t.size, run = t.steps * t.tread * t.size;
  assert.equal(templeHeight(t.x, t.z), floor);
  assert.equal(templeHeight(t.x + half - 0.1, t.z + half - 0.1), floor);
  assert.equal(templeHeight(t.x - half - 1, t.z), 0);
  let last = floor;
  for (let d = 0.05; d < run; d += t.tread * t.size) {
    const h = templeHeight(t.x + half + d, t.z);
    assert.ok(h < last && h >= 0, 'step at ' + d.toFixed(2) + ' m');
    last = h;
  }
  assert.equal(templeHeight(t.x + half + run + 0.1, t.z), 0);
});

test('no trees or planting grow on the temple terrace or under the arches', () => {
  for (const override of ['low', 'high']) {
    const site = planSite(pickQuality({ override }));
    for (const p of [...site.trunks, ...site.shrubs, ...site.flowers, ...site.palms, ...site.trees]) {
      const half = TEMPLE.half * TEMPLE.size + 1;
      assert.ok(!(Math.abs(p.x - TEMPLE.x) < half && Math.abs(p.z - TEMPLE.z) < half), override + ' planting on the temple');
      assert.ok(!(Math.abs(p.x - ENTRANCE_ARCH.x) < 11 && Math.abs(p.z - ENTRANCE_ARCH.z) < ENTRANCE_ARCH.divider), override + ' planting on the gate or its divider');
    }
  }
});

test('temple and arch colliders keep spawns, the steps and the temple path clear', () => {
  const map = { map: null, bump: null };
  const tex = { concrete: map, paint: map };
  const world = { circles: [], boxes: [], obbs: [...buildTemple(tex).obbs, ...buildEntranceArch(tex).obbs], arcs: [] };
  const clear = (x, z) => { const p = { x, z }; resolve(p, 0.3, world); return Math.hypot(p.x - x, p.z - z) < 1e-6; };
  for (const [name, s] of Object.entries(SPAWN)) assert.ok(clear(s.x, s.z), name + ' spawn is inside a temple or arch collider');
  const t = TEMPLE;
  for (let x = t.x + 2; x < 40; x += 0.5) assert.ok(clear(x, t.z), 'blocked at ' + x);
  // Both carriageways run clear under the canopy, past the open gates.
  const a = ENTRANCE_ARCH;
  for (const x of [a.x - a.lane, a.x + a.lane]) for (let z = a.z - 12; z <= a.z + 12; z += 0.5) assert.ok(clear(x, z), 'gate lane blocked at ' + x + ',' + z);
  assert.ok(!clear(a.x, a.z), 'the divider is solid');
  for (const x of [a.x - a.lane, a.x + a.lane]) assert.ok(onRoad(x, a.z, 0), 'no road under the lane at ' + x);
});

test('floorAt gives the porch step, lobby, temple and gallery heights and 0 on open ground', () => {
  const z = RING.rWall + 0.1;
  assert.equal(floorAt(0, z), 0.42);
  assert.ok(Math.abs(floorAt(7.3, z) - 0.28) < 1e-9);
  assert.equal(interiorAt(BLOCK.drum.u, BLOCK.drum.v), 'lobby');
  const lobby = blockToWorld(BLOCK.drum.u, BLOCK.drum.v);
  assert.equal(floorAt(lobby.x, lobby.z), LOBBY.floor);
  assert.equal(floorAt(TEMPLE.x, TEMPLE.z), TEMPLE.floor * TEMPLE.size);
  assert.equal(floorAt(500, -300), 0);
  assert.equal(floorAt(500, -300, true), GALLERY_FLOOR);
});

test('canStand accepts open ground and rejects colliders, the outer edge and roof hits', () => {
  const world = { circles: [{ x: 10, z: 10, r: 1 }], boxes: [], bound: { minX: -50, maxX: 50, minZ: -50, maxZ: 50 } };
  assert.equal(canStand(0, 0, 0, world), true);
  assert.equal(canStand(0, 0, 0.2, world), true);
  assert.equal(canStand(10, 10, 0, world), false);
  assert.equal(canStand(10.5, 10, 0, world), false);
  assert.equal(canStand(80, 0, 0, world), false);
  assert.equal(canStand(0, 0, 6, world), false);
  const z = RING.rWall + 0.1;
  assert.equal(canStand(0, z, 0.42, { circles: [], boxes: [], bound: BOUND }), true);
  assert.equal(canStand(0, z, 0, { circles: [], boxes: [], bound: BOUND }), false);
});

test('hut aisles stay open and seat edges block walking at every detail level', () => {
  const tex = { paint: { map: null, bump: null }, leaves: null };
  const counts = [];
  for (const override of ['low', 'mid', 'high']) {
    const { group, colliders } = buildMiddleCourts(tex, pickQuality({ override }));
    const world = { ...colliders, boxes: [] };
    counts.push(group.getObjectByName('court4-hut-leaves').geometry.attributes.position.count);
    const seats = group.getObjectByName('court4-hut-seat-slabs').geometry.attributes.position;
    for (const { u, v } of middleCourtHuts()) {
      for (const side of [-1, 1]) {
        const start = blockToWorld(u - side * 3.5, v);
        const end = blockToWorld(u + side * 3.5, v);
        move(start, end.x - start.x, end.z - start.z, .3, world);
        assert.ok(Math.hypot(start.x - end.x, start.z - end.z) < 1e-6);
        // Approach the outer edge of the first slab from the side passage.
        let edge = 0;
        for (let i = 0; i < seats.count; i++) {
          const offset = side * (seats.getZ(i) - v);
          if (Math.abs(seats.getX(i) - u) < 3 && offset < 3) edge = Math.max(edge, offset);
        }
        const p = blockToWorld(u - 2, v + side * (edge + .28));
        resolve(p, .3, world);
        assert.ok(Math.abs(worldToBlock(p.x, p.z).v - v - side * (edge + .3)) < 1e-5);
      }
    }
  }
  assert.ok(counts[0] < counts[1] && counts[1] < counts[2]);
});

test('court 3 steps rise to the platform on both sides', async () => {
  const { middleCourtHeight } = await import('../src/court-middle.js');
  const c = BLOCK.courts[2];
  assert.equal(middleCourtHeight(c.u, c.v), 0);
  assert.ok(Math.abs(middleCourtHeight(c.u, c.v1 - .3) - .45) < 1e-9);
  assert.ok(Math.abs(middleCourtHeight(c.u, c.v0 + .3) - .45) < 1e-9);
  assert.equal(middleCourtHeight(c.u0 - 1, c.v), 0);
});

// Keep placement, scale and list order stable. Plant variants and the grass
// around trunk bases depend on the order as well as the coordinates.
const PLANT_HASHES = {
  low: {
    palms: 'a601c440db17dbbc',
    trees: 'f8d0e2b3f565ee8e',
    shrubs: '8f7604a96d6d26d7',
    flowers: 'ada7589028c9a631',
    grass: '36b13165c2883401',
    columns: '089cb16748b3138d',
    far: '9a4584970b7ef16a',
    trunks: '0cdf4629d9f78057',
  },
  mid: {
    palms: '6b727c651a19cf99',
    trees: '4cd63f8a1a9aaa45',
    shrubs: '836320163549acb2',
    flowers: '464629f0351bee3b',
    grass: '8ea534809d41cf35',
    columns: '089cb16748b3138d',
    far: '9614bde730c82719',
    trunks: 'd301f2b8c7828534',
  },
  high: {
    palms: '4e7bb4539830c6fa',
    trees: 'cb57122c22c733f5',
    shrubs: 'a4708bef4f360d25',
    flowers: '464629f0351bee3b',
    grass: 'ee04e61c4ed1dad8',
    columns: '089cb16748b3138d',
    far: '2b0294b76b898550',
    trunks: 'f30421cab043990f',
  },
};

const plantKey = (p) => [p.x, p.z, p.s, p.y, p.royal, p.r].map((n) => n === undefined ? '' : typeof n === 'number' ? n.toFixed(3) : n).join(',');
const plantHash = (list) => createHash('sha1').update(list.map(plantKey).join('|')).digest('hex').slice(0, 16);

for (const tier of ['low', 'mid', 'high']) {
  test(`campus planting stays stable at ${tier} quality`, () => {
    const site = planSite(pickQuality({ override: tier }));
    for (const [name, expected] of Object.entries(PLANT_HASHES[tier])) {
      assert.equal(plantHash(site[name]), expected, name);
    }
  });
}

test('height-threshold collisions clear jumped hurdles, rolled beams and pull 3rd-person camera clear of walls', () => {
  const lowHurdle = { minX: -2, maxX: 2, minZ: -1.5, maxZ: -1, maxY: 0.45 };
  const overheadBeam = { minX: -2, maxX: 2, minZ: -4.5, maxZ: -4, minY: 1.05 };
  const wallBehind = { minX: -3, maxX: 3, minZ: 1.8, maxZ: 2.4 };
  const world = { circles: [], boxes: [lowHurdle, overheadBeam, wallBehind], obbs: [], arcs: [] };

  // Standing walker is blocked by the low hurdle; jumping above maxY clears it.
  const groundWalker = { x: 0, z: 0 };
  move(groundWalker, 0, -2, 0.35, world, 0.25, { minY: 0, maxY: 1.72 });
  assert.ok(groundWalker.z > -1.0);
  const jumpingWalker = { x: 0, z: 0 };
  move(jumpingWalker, 0, -2, 0.35, world, 0.25, { minY: 0.5, maxY: 2.22 });
  assert.ok(Math.abs(jumpingWalker.z + 2) < 1e-6);

  // Standing walker is blocked by the overhead beam; rolling below minY passes under it.
  const standingAtBeam = { x: 0, z: -3 };
  move(standingAtBeam, 0, -2, 0.35, world, 0.25, { minY: 0, maxY: 1.72 });
  assert.ok(standingAtBeam.z > -4.0);
  const rollingAtBeam = { x: 0, z: -3 };
  move(rollingAtBeam, 0, -2, 0.35, world, 0.25, { minY: 0, maxY: 0.88 });
  assert.ok(Math.abs(rollingAtBeam.z + 5) < 1e-6);

  // Overhead check detects beam above a crouched walker and clears once past it.
  assert.equal(hasOverhead({ x: 0, z: -4.2 }, 0.35, world, 0.88, 1.72), true);
  assert.equal(hasOverhead({ x: 0, z: -6.0 }, 0.35, world, 0.88, 1.72), false);

  // 3rd-person camera ray pulls in before the wall behind the walker.
  const clearDist = cameraClearDistance({ x: 0, z: 0 }, 0, 1, THIRD_PERSON_DIST, 0.3, world, { minY: 0.5, maxY: 2.4 });
  assert.ok(clearDist < 1.8 && clearDist >= 0.45);
});

test('randomized jumps, 360 roll, 1st/3rd-person toggle, avatars and 0.5s dizzy stars work together', () => {
  class Walker extends WalkControls { bind() {} }
  const picks = [0.2, 0.8];
  let pickIndex = 0;
  const camera = new PerspectiveCamera();
  const avatar = createWalkerAvatar('male');
  const wall = { minX: -2, maxX: 2, minZ: -1.6, maxZ: -1.2 };
  const world = { circles: [], boxes: [wall], obbs: [], arcs: [] };
  const w = new Walker(camera, null, world, {
    stick: { classList: { remove() {} } },
    avatar,
    random: () => picks[pickIndex++ % picks.length],
  });

  camera.position.set(0, 1.65, 0);
  w.enable();
  assert.equal(avatar.group.visible, false);

  // Randomized jump styles alternate between tucked and hurdle.
  assert.equal(w.jump(), true);
  assert.equal(w.flight.style, 'tucked');
  // Triggering roll mid-jump fast-falls into a 360 roll on landing.
  assert.equal(w.roll(), true);
  for (let i = 0; i < 30; i++) w.update(1 / 60);
  assert.equal(w.flight, null);
  assert.ok(w.rolling !== null);
  assert.ok(camera.position.y < 1.65 && camera.position.y >= ROLL_EYE - 0.05);

  // Finish the roll and verify the second jump uses the hurdle style.
  for (let i = 0; i < 60; i++) w.update(1 / 60);
  assert.equal(w.rolling, null);
  assert.equal(w.jump(), true);
  assert.equal(w.flight.style, 'hurdle');
  for (let i = 0; i < 60; i++) w.update(1 / 60);

  // Toggle 3rd-person and switch avatar gender.
  assert.equal(w.toggleThirdPerson(), true);
  w.update(1 / 60);
  assert.equal(avatar.group.visible, true);
  assert.ok(camera.position.z > w.pos.z + 1);
  assert.equal(avatar.setGender('female'), 'female');

  // Hitting a knee/torso-height obstacle triggers wobble only (no stars).
  const lowBarrier = { minX: -2, maxX: 2, minZ: -1.6, maxZ: -1.2, maxY: 1.0 };
  w.world = { circles: [], boxes: [lowBarrier], obbs: [], arcs: [] };
  w.pos.x = 0;
  w.pos.z = 0;
  w.wobbleTimer = 0;
  w.starTimer = 0;
  w.stunCooldown = 0;
  w.held.add('f');
  for (let i = 0; i < 20 && w.wobbleTimer === 0; i++) w.update(1 / 30);
  assert.ok(w.wobbleTimer > 0 && w.wobbleTimer <= STUN_DURATION);
  assert.ok(w.hitPauseTimer > 0);
  assert.equal(w.starTimer, 0);
  assert.equal(avatar.dizzyHalo.visible, false);
  w.held.clear();
  for (let i = 0; i < 30; i++) w.update(1 / 30);

  // Running and jumping over a 0.58 m or 0.45 m stone bench or 0.78 m twin dustbin clears it cleanly.
  for (const obstacle of [
    { minX: -2, maxX: 2, minZ: -2.0, maxZ: -1.32, maxY: 0.58 },
    { minX: -2, maxX: 2, minZ: -2.0, maxZ: -1.32, maxY: 0.45 },
    { minX: -2, maxX: 2, minZ: -2.0, maxZ: -1.4, maxY: 0.78 },
  ]) {
    w.world = { circles: [], boxes: [obstacle], obbs: [], arcs: [] };
    w.pos.x = 0;
    w.pos.z = 0;
    w.run = true;
    w.held.add('f');
    assert.equal(w.jump(), true);
    for (let i = 0; i < 45; i++) w.update(1 / 60);
    assert.ok(w.pos.z < -2.2, `expected to clear ${obstacle.maxY}m obstacle, ended at z=${w.pos.z.toFixed(2)}`);
    w.held.clear();
    w.run = false;
  }

  // Hitting a head-height wall triggers both wobble and 0.5 s spinning dizzy stars.
  w.world = world;
  w.pos.x = 0;
  w.pos.z = 0;
  w.wobbleTimer = 0;
  w.starTimer = 0;
  w.stunCooldown = 0;
  w.held.add('f');
  for (let i = 0; i < 20 && w.starTimer === 0; i++) w.update(1 / 30);
  assert.ok(w.wobbleTimer > 0 && w.starTimer > 0 && w.starTimer <= STUN_DURATION);
  assert.equal(avatar.dizzyHalo.visible, true);
  w.held.clear();
  for (let i = 0; i < 20; i++) w.update(1 / 30);
  assert.equal(w.starTimer, 0);
  assert.equal(avatar.dizzyHalo.visible, false);
  assert.ok(ROLL_DURATION > 0);
});

test('a running jump lands on top of a concrete ring stack and is not pushed back', () => {
  class Walker extends WalkControls { bind() {} }
  const camera = new PerspectiveCamera();
  const top = 2 * CONCRETE_RING.height, half = CONCRETE_RING.radius - .02;
  const ring = { x: 0, z: -1.6, hu: half, hv: half, ux: 1, uz: 0, maxY: top, surface: true };
  const table = { x: 0, z: -1.6, hu: .7, hv: .7, ux: 1, uz: 0, maxY: .85, surface: true };
  for (const stand of [ring, table]) {
    const w = new Walker(camera, null, { circles: [], boxes: [], obbs: [stand], arcs: [] }, { stick: { classList: { remove() {} } } });
    camera.position.set(0, 1.65, 0);
    w.enable();
    w.run = true;
    w.held.add('f');
    assert.equal(w.jump(), true);
    let furthest = 0;
    for (let i = 0; i < 60; i++) {
      w.update(1 / 60);
      furthest = Math.min(furthest, w.pos.z);
      if (w.pos.z <= stand.z) w.held.clear();
    }
    assert.equal(w.flight, null);
    assert.ok(Math.abs(w.ground - stand.maxY) < 1e-6, `expected to land on ${stand.maxY} m, got ${w.ground}`);
    assert.ok(w.pos.z - furthest < .05, `pushed back ${(w.pos.z - furthest).toFixed(3)} m`);
  }
});

test('walker can jump from ground onto a canteen seat, then from the seat onto the table', () => {
  class Walker extends WalkControls { bind() {} }
  const camera = new PerspectiveCamera();
  const seat = { x: 0, z: -1.1, hu: 1.45, hv: 0.17, ux: 1, uz: 0, maxY: 0.53, surface: true };
  const table = { x: 0, z: -1.88, hu: 1.45, hv: 0.38, ux: 1, uz: 0, maxY: 0.84, surface: true };
  const world = { circles: [], boxes: [], obbs: [seat, table], arcs: [] };
  const w = new Walker(camera, null, world, { stick: { classList: { remove() {} } } });

  camera.position.set(0, 1.65, -0.35);
  w.enable();
  assert.equal(w.ground, 0);

  // Step 1: jump from ground onto the canteen seat (0.53 m).
  w.held.add('f');
  assert.equal(w.jump(), true);
  for (let i = 0; i < 24; i++) {
    w.update(1 / 60);
    if (w.pos.z <= -1.05) w.held.clear();
  }
  for (let i = 0; i < 30; i++) w.update(1 / 60);
  assert.equal(w.flight, null);
  assert.ok(Math.abs(w.ground - 0.53) < 1e-6, `expected to land on seat 0.53m, got ${w.ground}`);

  // Step 2: jump from the seat onto the canteen tabletop (0.84 m).
  w.held.add('f');
  assert.equal(w.jump(), true);
  for (let i = 0; i < 24; i++) {
    w.update(1 / 60);
    if (w.pos.z <= -1.85) w.held.clear();
  }
  for (let i = 0; i < 30; i++) w.update(1 / 60);
  assert.equal(w.flight, null);
  assert.ok(Math.abs(w.ground - 0.84) < 1e-6, `expected to land on table 0.84m, got ${w.ground}`);

  // Step 3: walk off the table and drop back smoothly to ground level (0 m).
  w.held.add('f');
  for (let i = 0; i < 45; i++) w.update(1 / 60);
  w.held.clear();
  for (let i = 0; i < 45; i++) w.update(1 / 60);
  assert.equal(w.flight, null);
  assert.equal(w.ground, 0);
});

// Walks a body along local z at lane x for n frames at walking pace, like the keyboard.
function turnstileWalk(rotor, lane, dir, frames, settle = true) {
  const p = { x: lane, z: -dir * 1.6 };
  for (let i = 0; i < frames; i++) {
    const x = p.x, z = p.z;
    p.z += dir * .053;
    stepRotor(rotor, x, z, p);
    if (settle) settleRotor(rotor, 1 / 60, p.x, p.z);
  }
  return p;
}

test('turnstile wings are solid until the walker turns the rotor', () => {
  for (const dir of [1, -1]) for (const lane of [0, .3]) {
    const rotor = createRotor();
    rotor.locked = true;
    const p = turnstileWalk(rotor, lane, dir, 200, false);
    assert.ok(p.z * dir < 0, 'walker stays on the entry side of the hub');
    assert.equal(rotor.theta, 0);
  }
});

test('a full crossing turns the rotor 120 degrees in either direction', () => {
  for (const dir of [1, -1]) {
    const rotor = createRotor(), p = turnstileWalk(rotor, .3, dir, 200);
    assert.ok(p.z * dir > 1, 'walker leaves on the far side');
    assert.ok(Math.abs(Math.abs(rotor.theta) - STEP) < 1e-6);
    assert.equal(rotor.rest, rotor.theta);
  }
});

test('the ratchet stops a reversal after half a step', () => {
  const rotor = createRotor(), p = { x: .3, z: -1.6 };
  let peak = 0;
  for (let i = 0; i < 80; i++) {
    const x = p.x, z = p.z;
    p.z += .053;
    stepRotor(rotor, x, z, p);
    peak = Math.max(peak, Math.abs(rotor.theta));
    if (peak > STEP * .6) break;
  }
  assert.ok(peak > STEP / 2 && peak < STEP);
  const held = rotor.theta;
  for (let i = 0; i < 40; i++) {
    const x = p.x, z = p.z;
    p.z -= .053;
    stepRotor(rotor, x, z, p);
    assert.ok(Math.abs(rotor.theta) >= Math.abs(held) - 1e-9);
  }
});

test('the detent returns an abandoned rotor to its rest angle', () => {
  const rotor = createRotor(), p = { x: .3, z: -1.6 };
  for (let i = 0; i < 28; i++) {
    const x = p.x, z = p.z;
    p.z += .053;
    stepRotor(rotor, x, z, p);
    settleRotor(rotor, 1 / 60, p.x, p.z);
  }
  assert.ok(rotor.theta > .1 && rotor.theta < STEP / 2);
  for (let i = 0; i < 240; i++) settleRotor(rotor, 1 / 60, 5, 5);
  assert.equal(rotor.theta, 0);
});

test('turnstile wings, hub and side bars never let the walker through', () => {
  let seed = 7;
  const random = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;
  const lim = ROTOR.body + ROTOR.wingHalf;
  for (let trial = 0; trial < 6; trial++) {
    const rotor = createRotor(), p = { x: random() - .5, z: -1.4 };
    let heading = random() * 6.28;
    for (let i = 0; i < 1500; i++) {
      if (i % 40 === 0) heading = random() * 6.28;
      const x = p.x, z = p.z;
      p.x += Math.cos(heading) * .053;
      p.z += Math.sin(heading) * .053;
      stepRotor(rotor, x, z, p);
      settleRotor(rotor, 1 / 60, p.x, p.z);
      assert.ok(Math.hypot(p.x, p.z) >= ROTOR.hub + ROTOR.body - 1e-6, 'hub is solid');
      for (let k = 0; k < 3; k++) {
        const phi = rotor.theta + k * STEP, dx = Math.cos(phi), dz = Math.sin(phi);
        const t = Math.min(ROTOR.wingLength, Math.max(0, p.x * dx + p.z * dz));
        if (Math.hypot(p.x, p.z) < 1.2) assert.ok(Math.hypot(p.x - t * dx, p.z - t * dz) >= lim - 1e-6, 'wing is solid');
      }
    }
  }
});

test('the scaffold stops walkers but leaves the Tree Canteen path open both ways', () => {
  const world = { boxes: [], obbs: [], circles: [] };
  buildYardWorks({
    box() {}, tube() {}, add() {}, transform: g => g, world: (x, z) => ({ x, z }),
    circles: world.circles,
    obstacle(x, z, w, d) {
      world.obbs.push({ x, z, hu: w / 2, hv: d / 2, ux: 1, uz: 0 });
    },
  });
  const p = { x: -13, z: 16 };
  move(p, 0, 5, .35, world);
  assert.ok(p.z < 18.2, 'stopped before the first rail');
  const path = { x: -21, z: 25 };
  move(path, 0, 5, .35, world);
  assert.equal(path.z, 30);
  move(path, 0, -5, .35, world);
  assert.equal(path.z, 25);
});

test('third-person camera stays outside moving bars throughout a crossing', () => {
  class Walker extends WalkControls { bind() {} }
  const angle = Math.PI / 6;
  for (const x of TURNSTILES) for (const dir of [1, -1]) {
    const turn = createTurnstile(diningPoint(x, canteenGate.z), angle + Math.PI, { rotation: {} });
    const world = { boxes: [], circles: [], obbs: [], rotors: [turn] };
    const camera = new PerspectiveCamera();
    const w = new Walker(camera, null, world, { stick: { classList: { remove() {} } } });
    const start = diningPoint(x - .26, canteenGate.z - dir * 1.6);
    camera.position.set(start.x, 1.65, start.z);
    w.enable();
    w.yaw = (dir === 1 ? Math.PI : 0) - angle;
    w.pitch = .55;
    w.setThirdPerson(true);
    w.update(0);
    w.held.add('f');
    for (let i = 0; i < 120; i++) {
      w.update(1 / 60);
      turn.update(1 / 60, w.pos);
      assert.equal(turn.blocks(camera.position, .02), false, `camera hit at frame ${i}`);
    }
    assert.ok(Math.hypot(w.pos.x - start.x, w.pos.z - start.z) > 4);
    assert.ok(w.camDist > 2, 'camera pulls back after the crossing');
  }
});

test('a turnstile bound to the world follows the walker through its rotated frame', () => {
  for (const [angle, quarter] of [[0, 0], [Math.PI / 6, 0], [Math.PI / 6, Math.PI]]) {
    const view = { rotation: { y: 0 } }, centre = { x: 40, z: -12 };
    const turn = createTurnstile(centre, angle + quarter, view);
    const cos = Math.cos(angle + quarter), sin = Math.sin(angle + quarter);
    const world = (lx, lz) => ({ x: centre.x + lx * cos - lz * sin, z: centre.z + lx * sin + lz * cos });
    const p = world(.3, -1.6);
    for (let i = 0; i < 200; i++) {
      const fromX = p.x, fromZ = p.z;
      p.x -= sin * .02;
      p.z += cos * .02;
      turn.push(p, fromX, fromZ);
      turn.update(1 / 60, p);
    }
    assert.ok(Math.abs(Math.abs(turn.rotor.theta) - STEP) < 1e-6);
    assert.ok(Math.abs(view.rotation.y + angle + quarter + turn.rotor.theta) < 1e-9);
  }
});

// Walks the body at the given heading (radians from +z) for a number of frames.
function turnstileHeading(rotor, p, heading, frames) {
  for (let i = 0; i < frames; i++) {
    const x = p.x, z = p.z;
    p.x += Math.sin(heading) * .053;
    p.z += Math.cos(heading) * .053;
    stepRotor(rotor, x, z, p);
    settleRotor(rotor, 1 / 60, p.x, p.z);
  }
}

// A walker who stops pushing can always find a way out of the cage.
function turnstileExit(rotor, p) {
  for (let k = 0; k < 24; k++) {
    const trial = { ...rotor }, at = { x: p.x, z: p.z };
    turnstileHeading(trial, at, k * Math.PI / 12, 240);
    if (Math.hypot(at.x, at.z) > 1.1) return true;
  }
  return false;
}

test('aiming at the closed half of a turnstile cannot trap the walker', () => {
  for (const dir of [1, -1]) for (const [heading, lane] of [[14 * Math.PI / 180, 0], [-14 * Math.PI / 180, 0], [0, -.3], [0, .3]]) {
    const rotor = createRotor(), h = dir === 1 ? heading : Math.PI - heading;
    const p = { x: lane - Math.sin(h) * 1.6, z: -dir * 1.6 };
    turnstileHeading(rotor, p, h, 240);
    assert.ok(turnstileExit(rotor, p), `exit from ${dir} ${heading} ${lane}`);
    assert.ok(p.x > ROTOR.comb || Math.abs(p.z) > ROTOR.combDepth, 'walker never enters the comb');
  }
});

test('no heading or offset leaves a walker inside the turnstile with no exit', () => {
  for (const dir of [1, -1]) for (let lane = -.7; lane <= .71; lane += .1) {
    for (let deg = -40; deg <= 40; deg += 10) {
      const rotor = createRotor(), heading = deg * Math.PI / 180, h = dir === 1 ? heading : Math.PI - heading;
      const p = { x: lane, z: -dir * 1.6 };
      turnstileHeading(rotor, p, h, 240);
      assert.ok(turnstileExit(rotor, p), `trapped at lane ${lane} heading ${deg} dir ${dir}`);
    }
  }
});

test('the third-person camera probe sees wings, hub, side bars and comb', () => {
  const rotor = createRotor();
  for (const [x, z] of [[.3, 0], [0, 0], [.74, 0], [-.4, .3]]) assert.ok(rotorBlocks(rotor, x, z, .3), `blocked at ${x},${z}`);
  assert.equal(rotorBlocks(rotor, 3, 3, .3), false);
});

test('off-center turnstile entries funnel smoothly through the open pocket and blend the push pose', () => {
  for (const dir of [1, -1]) for (const lane of [0, 0.15, 0.42]) {
    const rotor = createRotor();
    const p = turnstileWalk(rotor, lane, dir, 220);
    assert.ok(p.z * dir > 1.2, `lane ${lane} dir ${dir} should clear the cage, ended at z=${p.z.toFixed(2)}`);
    assert.ok(Math.abs(Math.abs(rotor.theta) - STEP) < 1e-6, `lane ${lane} dir ${dir} should finish a 120° turn`);
  }
  class Walker extends WalkControls { bind() {} }
  const angle = Math.PI / 6;
  const turn = createTurnstile(diningPoint(TURNSTILES[0], canteenGate.z), angle + Math.PI, { rotation: {} });
  const world = { boxes: [], circles: [], obbs: [], rotors: [turn] };
  const camera = new PerspectiveCamera();
  const w = new Walker(camera, null, world, { stick: { classList: { remove() {} } }, avatar: createWalkerAvatar('male') });
  const start = diningPoint(TURNSTILES[0] - 0.15, canteenGate.z - 1.5);
  camera.position.set(start.x, 1.65, start.z);
  w.enable();
  w.yaw = Math.PI - angle;
  w.setThirdPerson(true);
  w.update(0);
  w.held.add('f');
  let peakPush = 0;
  for (let i = 0; i < 120; i++) {
    w.update(1 / 60);
    turn.update(1 / 60, w.pos);
    peakPush = Math.max(peakPush, w.turnstilePush);
    assert.equal(turn.blocks(camera.position, 0.02), false, `camera hit bar at frame ${i}`);
  }
  assert.ok(peakPush > 0.25, `expected turnstile push pose to engage, peak was ${peakPush.toFixed(2)}`);
  assert.ok(Math.hypot(w.pos.x - start.x, w.pos.z - start.z) > 3.5);
});

test('hip-height jump lands on 0.73m drum stools and 0.85m tables, hurdles 0.95m dividers, and bonks ceilings', () => {
  class Walker extends WalkControls { bind() {} }
  const camera = new PerspectiveCamera();

  // Drum Food Court: ground -> 0.73 m round stool -> 0.85 m round table (cannot skip straight to 0.85 m).
  const stool = { x: 0, z: -1.1, r: 0.48, maxY: 0.73, surface: true };
  const table = { x: 0, z: -2.35, r: 0.7, maxY: 0.85, surface: true };
  const drumWorld = { circles: [stool, table], boxes: [], obbs: [], arcs: [], polygons: [] };
  const w = new Walker(camera, null, drumWorld, { stick: { classList: { remove() {} } } });


  // Jump from ground onto 0.73 m stool (<= HIP_HEIGHT), then onto 0.85 m table.
  assert.ok(stool.maxY <= HIP_HEIGHT);
  camera.position.set(0, 1.65, -0.2);
  w.enable();
  w.yaw = 0;
  w.held.add('f');
  assert.equal(w.jump(), true);
  for (let i = 0; i < 24; i++) {
    w.update(1 / 60);
    if (w.pos.z <= -1.05) w.held.clear();
  }
  for (let i = 0; i < 35; i++) w.update(1 / 60);
  assert.equal(w.flight, null);
  assert.ok(Math.abs(w.ground - 0.73) < 1e-6, `expected to land on 0.73m stool, got ${w.ground}`);

  w.held.add('f');
  assert.equal(w.jump(), true);
  for (let i = 0; i < 30; i++) {
    w.update(1 / 60);
    if (w.pos.z <= -2.3) w.held.clear();
  }
  for (let i = 0; i < 35; i++) w.update(1 / 60);
  assert.equal(w.flight, null);
  assert.ok(Math.abs(w.ground - 0.85) < 1e-6, `expected to land on 0.85m table, got ${w.ground}`);

  // Bus-stand divider (0.95 m, non-standable) is hurdled cleanly to the other side.
  const lowDivider = { x: 0, z: -1.6, hu: 3, hv: 0.16, ux: 1, uz: 0, maxY: 0.95 };
  w.world = { circles: [], boxes: [], obbs: [lowDivider], arcs: [], polygons: [] };
  camera.position.set(0, 1.65, -0.2);
  w.enable();
  w.run = true;
  w.held.add('f');
  assert.equal(w.jump(), true);
  for (let i = 0; i < 50; i++) w.update(1 / 60);
  w.held.clear();
  w.run = false;
  assert.ok(w.pos.z < -2.1, `expected to hurdle 0.95m divider, ended at z=${w.pos.z.toFixed(2)}`);
  assert.equal(w.ground, 0);

  // Upward ceiling / head-bonk check stops jump below an overhead collider and shows dizzy stars.
  const ceilingBox = { minX: -2, maxX: 2, minZ: -2, maxZ: 2, minY: 2.0, maxY: 2.4 };
  w.world = { circles: [], boxes: [ceilingBox], obbs: [], arcs: [], polygons: [] };
  camera.position.set(0, 1.65, 0);
  w.enable();
  assert.equal(ceilingHeightAt({ x: 0, z: 0 }, 0.35, w.world, STANDING_HEIGHT, 2.3), 2.0);
  assert.equal(w.jump(), true);
  let maxFeet = 0;
  let sawCeilingStars = false;
  for (let i = 0; i < 40; i++) {
    w.update(1 / 60);
    if (w.flight) maxFeet = Math.max(maxFeet, w.flight.height);
    if (w.starTimer > 0) sawCeilingStars = true;
  }
  assert.ok(maxFeet + STANDING_HEIGHT <= 2.0 + 1e-6, `head passed ceiling: ${(maxFeet + STANDING_HEIGHT).toFixed(3)}`);
  assert.equal(sawCeilingStars, true, 'bonking head on ceiling should trigger dizzy stars');

  // Waist-high elevated colliders (such as a chair back at minY 0.535..1.15) must not block jumps as ceilings.
  const chairBack = { x: 0, z: -0.3, hu: 0.6, hv: 0.05, ux: 1, uz: 0, minY: 0.535, maxY: 1.15 };
  w.world = { circles: [], boxes: [], obbs: [chairBack], arcs: [], polygons: [] };
  camera.position.set(0, 1.65, 0);
  w.enable();
  assert.equal(w.jump(), true);
  let chairJumpPeak = 0;
  for (let i = 0; i < 45; i++) {
    w.update(1 / 60);
    if (w.flight) chairJumpPeak = Math.max(chairJumpPeak, w.flight.height);
  }
  assert.ok(Math.abs(chairJumpPeak - JUMP_APEX) < 0.005, `chair back blocked jump as ceiling: peak=${chairJumpPeak.toFixed(3)}`);
  assert.equal(w.starTimer, 0);

  // Bumping into parked cars, bikes, or fountain water wobbles only (no head-hit stars halo).
  for (const worldCase of [
    { circles: [], boxes: [{ minX: -2, maxX: 2, minZ: -1.8, maxZ: -1.2, maxY: 1.55, noHeadHit: true }], obbs: [], arcs: [], polygons: [] },
    { circles: [], boxes: [], obbs: [{ x: 0, z: -1.5, hu: 2, hv: 0.3, ux: 1, uz: 0, maxY: 1.1 }], arcs: [], polygons: [] },
    { circles: [{ x: 0, z: -3.2, r: 2.0, noHeadHit: true }], boxes: [], obbs: [], arcs: [], polygons: [] },
  ]) {
    w.world = worldCase;
    camera.position.set(0, 1.65, 0);
    w.enable();
    w.held.add('f');
    for (let i = 0; i < 20 && w.wobbleTimer === 0; i++) w.update(1 / 30);
    assert.ok(w.wobbleTimer > 0, 'expected wobble on non-head collision');
    assert.equal(w.starTimer, 0, 'expected no dizzy stars on non-head collision');
    w.held.clear();
  }
});

test('arc surfaces (fountain rim, amphitheatre) and pond bank are walkable while inner water stays blocked', () => {
  // Fountain rim (0.58 m, r = 2.16..2.50) is standable; inner water (r = 2.0) blocks entry.
  const rim = { x: 0, z: 0, rIn: 2.16, rOut: 2.5, mid: 0, half: Math.PI, maxY: 0.58, surface: true };
  const fountainWater = { x: 0, z: 0, r: 2.0 };
  const fountainWorld = { circles: [fountainWater], boxes: [], obbs: [], arcs: [rim], polygons: [] };
  assert.equal(surfaceHeightAt({ x: 0, z: 2.35 }, 0.12, fountainWorld, 0.8), 0.58);
  const intoWater = { x: 0, z: 2.4 };
  move(intoWater, 0, -2.0, 0.35, fountainWorld, 0.25, { minY: 0.9, maxY: 2.62 });
  assert.ok(Math.hypot(intoWater.x, intoWater.z) >= 2.35 - 1e-6, 'fountain water must block even when airborne');

  // Pond convex polygon blocks entry into the water while allowing standing on the bank.
  const pondPoly = { points: BANK, inset: 0.33 };
  const pondWorld = { circles: [], boxes: [], obbs: [], arcs: [], polygons: [pondPoly] };
  const swimmer = { x: 150, z: -250 };
  assert.equal(pushOutOfPolygon(swimmer, 0.35, pondPoly), true);
  assert.ok(!inPond(swimmer.x, swimmer.z, -0.35), 'pushed out of pond water');
  // Jumping over the bank still cannot enter the pond water.
  const jumper = { x: 10, z: -250 };
  move(jumper, 40, -10, 0.35, pondWorld, 0.25, { minY: 0.9, maxY: 2.62 });
  assert.ok(!inPond(jumper.x, jumper.z, -0.35), 'airborne walker cannot enter pond water');
});

test('bushes slow movement, scatter leaves on brush-through, and show a leaves halo when jumping into tall bushes', () => {
  class Walker extends WalkControls { bind() {} }
  const camera = new PerspectiveCamera();
  const avatar = createWalkerAvatar('male');
  const lowBush = { x: 0, z: -1.6, y: 0, r: 0.75, maxY: 0.95, kind: 'flower', tall: false };
  const tallBush = { x: 0, z: -1.6, y: 0, r: 0.7, maxY: 1.75, kind: 'leaf', tall: true };

  // foliageAt skips a low bush when the walker jumps cleanly above it.
  assert.ok(foliageAt({ x: 0, z: -1.6 }, 0.35, { foliage: [lowBush] }, { minY: 0, maxY: 1.72 }) !== null);
  assert.equal(foliageAt({ x: 0, z: -1.6 }, 0.35, { foliage: [lowBush] }, { minY: 1.0, maxY: 2.72 }), null);

  // Measure open-ground walk distance for comparison.
  const openWorld = { circles: [], boxes: [], obbs: [], arcs: [], polygons: [], foliage: [] };
  const wOpen = new Walker(camera, null, openWorld, { stick: { classList: { remove() {} } } });
  camera.position.set(0, 1.65, 0);
  wOpen.enable();
  wOpen.held.add('f');
  for (let i = 0; i < 60; i++) wOpen.update(1 / 60);
  const openDist = -wOpen.pos.z;

  // Walking through a bush slows the walker with entry catch + branch drag, emits leaf bursts,
  // never triggers dizzy stars, and still lets the walker push all the way through.
  const events = [];
  const bushWorld = { circles: [], boxes: [], obbs: [], arcs: [], polygons: [], foliage: [lowBush] };
  const w = new Walker(camera, null, bushWorld, {
    stick: { classList: { remove() {} } },
    avatar,
    onFoliage: (evt) => events.push(evt),
  });
  camera.position.set(0, 1.65, 0);
  w.enable();
  w.held.add('f');
  for (let i = 0; i < 60; i++) w.update(1 / 60);
  const bushDist = -w.pos.z;
  assert.ok(bushDist < openDist * 0.85, `expected bush drag (${bushDist.toFixed(2)}m vs open ${openDist.toFixed(2)}m)`);
  assert.ok(bushDist > 1.0, `walker should still push through bush, only moved ${bushDist.toFixed(2)}m`);
  assert.equal(w.starTimer, 0);
  assert.ok(events.some((e) => e.type === 'burst' && e.kind === 'flower'));
  assert.ok(events.some((e) => e.type === 'rustle' && e.intensity > 0.5));
  // Continuing forward clears the bush completely.
  for (let i = 0; i < 60; i++) w.update(1 / 60);
  assert.ok(w.pos.z < -2.8 && !w.inBush, `expected to exit bush cleanly, ended at z=${w.pos.z.toFixed(2)}`);
  w.held.clear();

  // Jumping into a tall bush triggers the spinning leaves halo instead of dizzy stars.
  w.world = { circles: [], boxes: [], obbs: [], arcs: [], polygons: [], foliage: [tallBush] };
  camera.position.set(0, 1.65, -0.4);
  w.enable();
  w.setThirdPerson(true);
  w.run = true;
  w.held.add('f');
  assert.equal(w.jump(), true);
  let sawLeafHalo = false;
  for (let i = 0; i < 40; i++) {
    w.update(1 / 60);
    if (avatar.leafHalo.visible && !avatar.dizzyHalo.visible) sawLeafHalo = true;
  }
  assert.equal(sawLeafHalo, true, 'expected spinning leaves halo when jumping into a tall bush');
  assert.ok(w.leafHaloTimer > 0 && w.leafHaloTimer <= LEAF_HALO_DURATION);
  assert.equal(w.starTimer, 0);
  w.held.clear();
  w.run = false;

  // Pooled leaf burst spawns particles, animates them, and hides cleanly when expired.
  const fakeScene = { add() {} };
  const burst = createLeafBurst(fakeScene, 16);
  assert.equal(burst.mesh.visible, false);
  burst.burst(0, 0.8, 0, { kind: 'leaf', count: 6, dirX: 0, dirZ: -1 });
  assert.equal(burst.mesh.visible, true);
  assert.equal(burst.activeCount, 6);
  for (let i = 0; i < 120; i++) burst.update(1 / 60);
  assert.equal(burst.activeCount, 0);
  assert.equal(burst.mesh.visible, false);
});

test('tree beds are walkable around solid tree trunks that trigger dizzy stars on impact', () => {
  class Walker extends WalkControls { bind() {} }
  const camera = new PerspectiveCamera();
  const avatar = createWalkerAvatar('male');

  // Car-park tree bed: 0.24 m inner soil surface, 4 walkable 0.46 m perimeter curbs, solid 0.4 m center trunk.
  const hu = 1.6, hv = 1.35;
  const bedObbs = [
    { x: 0, z: -2.2, hu: hu - 0.16, hv: hv - 0.16, ux: 1, uz: 0, maxY: 0.24, surface: true },
    { x: -hu + 0.08, z: -2.2, hu: 0.08, hv, ux: 1, uz: 0, maxY: 0.46, surface: true },
    { x: hu - 0.08, z: -2.2, hu: 0.08, hv, ux: 1, uz: 0, maxY: 0.46, surface: true },
    { x: 0, z: -2.2 - hv + 0.08, hu: hu - 0.16, hv: 0.08, ux: 1, uz: 0, maxY: 0.46, surface: true },
    { x: 0, z: -2.2 + hv - 0.08, hu: hu - 0.16, hv: 0.08, ux: 1, uz: 0, maxY: 0.46, surface: true },
  ];
  const trunk = { x: 0, z: -2.2, r: 0.4 };
  const carParkWorld = { circles: [trunk], boxes: [], obbs: bedObbs, arcs: [], polygons: [] };
  const w = new Walker(camera, null, carParkWorld, { stick: { classList: { remove() {} } }, avatar });

  // Jump onto the front curb, step down onto the 0.24 m soil bed without getting ejected, and walk around the trunk.
  camera.position.set(0.95, 1.65, -0.45);
  w.enable();
  w.held.add('f');
  assert.equal(w.jump(), true);
  for (let i = 0; i < 15; i++) w.update(1 / 60);
  w.held.clear();
  for (let i = 0; i < 40; i++) w.update(1 / 60);
  assert.equal(w.flight, null);
  assert.ok(Math.abs(w.ground - 0.46) < 1e-6, `expected to land on 0.46m curb, got ${w.ground}`);
  w.held.add('f');
  for (let i = 0; i < 45; i++) w.update(1 / 60);
  w.held.clear();
  assert.ok(w.pos.z < -2.2 && Math.abs(w.ground - 0.24) < 1e-6, `expected to step onto 0.24m soil and walk around trunk, z=${w.pos.z.toFixed(2)}, ground=${w.ground}`);

  // Walking straight into the center tree trunk blocks movement and triggers dizzy stars.
  camera.position.set(0, 1.65 + 0.24, -1.35);
  w.enable();
  w.setThirdPerson(true);
  w.held.add('f');
  for (let i = 0; i < 20 && w.starTimer === 0; i++) w.update(1 / 30);
  assert.ok(w.starTimer > 0 && avatar.dizzyHalo.visible, 'expected tree trunk to trigger dizzy stars');
  assert.ok(Math.hypot(w.pos.x - trunk.x, w.pos.z - trunk.z) >= trunk.r + 0.35 - 1e-4);
  w.held.clear();

  // Tree Canteen octagonal pit: ground -> bench (0.575 m) -> raised soil bed (0.81 m) around 0.38 m trunk.
  const canteenWorld = {
    circles: [
      { x: 0, z: -2.8, r: SEAT_RING.outer, maxY: 0.575, surface: true },
      { x: 0, z: -2.8, r: PLANTER.r, maxY: PLANTER.top, surface: true },
      { x: 0, z: -2.8, r: 0.38 },
    ],
    boxes: [], obbs: [], arcs: [], polygons: [],
  };
  w.world = canteenWorld;
  camera.position.set(0.85, 1.65, -0.35);
  w.enable();
  w.held.add('f');
  assert.equal(w.jump(), true);
  for (let i = 0; i < 30; i++) {
    w.update(1 / 60);
    if (w.pos.z <= -1.05) w.held.clear();
  }
  for (let i = 0; i < 35; i++) w.update(1 / 60);
  assert.ok(Math.abs(w.ground - 0.575) < 1e-6, `expected to land on 0.575m bench ring, got ${w.ground}`);
  w.held.add('f');
  assert.equal(w.jump(), true);
  for (let i = 0; i < 30; i++) {
    w.update(1 / 60);
    if (w.pos.z <= -2.2) w.held.clear();
  }
  for (let i = 0; i < 35; i++) w.update(1 / 60);
  assert.ok(Math.abs(w.ground - 0.81) < 1e-6, `expected to land on 0.81m inner tree bed, got ${w.ground}`);
  w.held.add('f');
  for (let i = 0; i < 12; i++) w.update(1 / 60);
  w.held.clear();
  assert.ok(w.pos.z < -2.6 && Math.abs(w.ground - 0.81) < 1e-6, 'expected to walk around trunk on inner tree bed');
});

const openWorld = () => ({ circles: [], boxes: [], obbs: [], arcs: [], polygons: [], foliage: [], bound: BOUND });
class TestWalker extends WalkControls { bind() {} }
const testWalker = (world, options = {}) => new TestWalker(new PerspectiveCamera(), null, world, { stick: { classList: { remove() {} } }, ...options });
const steps = (walker, seconds) => { for (let i = 0; i < seconds * 60; i++) walker.update(1 / 60); };
const fakeBicycle = () => ({ parked: 0, update() {}, park() { this.parked++; } });

test('the soles of a standing visitor rest on the drawn ground', () => {
  const avatar = createWalkerAvatar('male'), walker = testWalker(openWorld(), { avatar });
  walker.setThirdPerson(true);
  const soles = () => {
    avatar.group.updateMatrixWorld(true);
    let lowest = Infinity;
    avatar.group.traverseVisible((o) => { if (o.isMesh) lowest = Math.min(lowest, new THREE.Box3().setFromObject(o, true).min.y); });
    return lowest;
  };
  for (const [place, { x, z }, drawn] of [
    ['college drive', SPAWN.block, 0.05], ['ring road', SPAWN.clock, 0.05], ['lawn', SPAWN.ring, 0], ['dining court', SPAWN.secFood, 0.055], ['bench walk', SPAWN.canteenPath, WALK_LIFT],
  ]) {
    walker.enable();
    Object.assign(walker.pos, { x, z });
    walker.ground = floorAt(x, z);
    steps(walker, 2);
    assert.ok(Math.abs(soles() - drawn) < 0.006, `${place}: soles at ${soles().toFixed(3)} m on a surface at ${drawn} m`);
  }
});

test('the bicycle speeds up, coasts, brakes and leans into its turns', () => {
  const ride = newRide(0), go = (input, seconds) => { for (let i = 0; i < seconds * 60; i++) stepRide(ride, { throttle: 0, steer: 0, sprint: false, ...input }, 1 / 60); };
  go({ throttle: 1 }, 4);
  assert.ok(Math.abs(ride.speed - CRUISE_SPEED) < 0.01, `cruises at ${ride.speed}`);
  go({ throttle: 1, sprint: true }, 2);
  assert.ok(ride.speed > CRUISE_SPEED + 1, 'Shift goes faster');
  go({ throttle: 1, steer: -1 }, 1);
  assert.ok(ride.heading > 0.3 && ride.lean > 0.2, 'left turns left and leans left');
  const before = ride.speed;
  go({}, 1);
  assert.ok(ride.speed < before && ride.speed > before - 3, 'it coasts when nobody pedals');
  go({ throttle: -1 }, 3);
  assert.ok(ride.speed < 0 && ride.speed > -1.5, 'braking ends in a slow walk backwards');
});

test('a rider keeps both shoes on the pedals and both hands on the grips', () => {
  for (let crank = 0; crank < 6.3; crank += 0.4) {
    const pose = riderPose({ crank });
    for (const [thigh, shin, phase] of [[pose.lThigh, pose.lShin, crank], [pose.rThigh, pose.rShin, crank + Math.PI]]) {
      const y = pose.hipY - 0.4 * Math.cos(thigh) - 0.43 * Math.cos(thigh + shin);
      const z = pose.hipZ - 0.4 * Math.sin(thigh) - 0.43 * Math.sin(thigh + shin);
      assert.ok(Math.hypot(y - (0.32 + Math.cos(phase) * 0.165), z - (0.095 - Math.sin(phase) * 0.165)) < 0.02, `shoe off the pedal at ${crank}`);
    }
    const pitch = pose.torsoTilt + pose.lShPitch;
    const y = pose.hipY + 0.45 * Math.cos(pose.torsoTilt) - 0.27 * Math.cos(pitch) - 0.27 * Math.cos(pitch + pose.lElbow);
    const z = pose.hipZ + 0.45 * Math.sin(pose.torsoTilt) - 0.27 * Math.sin(pitch) - 0.27 * Math.sin(pitch + pose.lElbow);
    assert.ok(Math.hypot(y - 1.03, z + 0.36) < 0.02, 'hand off the grip');
  }
});

test('the bicycle stand folds up for riding and reaches the ground when parked', () => {
  const bicycle = createBicycle(), stand = bicycle.group.getObjectByName('stand');
  const lowest = () => {
    bicycle.group.updateMatrixWorld(true);
    return new Box3().setFromObject(stand, true).min.y;
  };
  bicycle.update(0, 0, 0, newRide(0));
  assert.ok(lowest() > 0.25, `stand hangs at ${lowest()} m while riding`);
  bicycle.park();
  assert.ok(Math.abs(lowest()) < 0.03, `stand ends at ${lowest()} m when parked`);
  bicycle.update(0, 0, 0, newRide(0));
  assert.ok(lowest() > 0.25, 'it folds up again for the next ride');
});

test('riding stops at walls, steps and doors, and the bicycle stays outdoors', () => {
  const bicycle = fakeBicycle(), seen = [];
  const world = { ...openWorld(), boxes: [{ minX: 455, maxX: 456, minZ: -240, maxZ: -200 }] };
  const walker = testWalker(world, { bicycle, onRide: (riding, refused) => seen.push([riding, refused]) });
  walker.camera.position.set(440, 1.65, -222);
  walker.enable();
  walker.yaw = -Math.PI / 2;
  assert.equal(walker.toggleRide(), true);
  walker.held.add('f');
  steps(walker, 6);
  assert.ok(walker.pos.x < 455 && walker.pos.x > 452, `stopped by the wall at ${walker.pos.x}`);
  assert.ok(Math.abs(walker.ride.speed) < 1, 'the wall takes the speed away');
  assert.equal(walker.startGesture('wave'), false);
  assert.equal(walker.roll(), false);
  walker.toggleRide();
  assert.equal(walker.ride, null);
  assert.equal(bicycle.parked, 1);

  // Straight at the college steps and doors from the drive.
  const start = blockToWorld(80, 0), doors = blockToWorld(62, 0);
  walker.held.clear();
  Object.assign(walker.pos, start);
  walker.yaw = Math.atan2(start.x - doors.x, start.z - doors.z);
  walker.ground = 0;
  steps(walker, 0.1);
  walker.toggleRide();
  walker.held.add('f');
  let highest = 0;
  for (let i = 0; i < 600; i++) {
    const before = walker.ground;
    walker.update(1 / 60);
    highest = Math.max(highest, walker.ground - before);
    assert.equal(walker.room, null, 'the bicycle never goes indoors');
  }
  assert.ok(highest <= BIKE_CLIMB, `climbed ${highest} m at once`);
  assert.ok(Math.hypot(walker.pos.x - doors.x, walker.pos.z - doors.z) < 6, 'it reaches the entrance');

  walker.held.clear();
  walker.getOff();
  Object.assign(walker.pos, SPAWN.lobby);
  steps(walker, 1);
  assert.equal(walker.toggleRide(), false);
  assert.deepEqual(seen.at(-1), [false, true]);
});

// One parked vehicle at a place on the open drive, with its obstacle.
function parkedVehicle(kind, { x = 440, z = -222, heading = 0, ...options } = {}) {
  const world = openWorld(), box = vehicleBox(kind, { x, z, heading });
  const mesh = () => new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 1);
  const set = new NearbyDetail(new THREE.Scene(), [{ within: 10, meshes: [mesh()] }, { within: 10, meshes: [mesh()] }], [{ matrix: new THREE.Matrix4().setPosition(x, 0, z), color: new THREE.Color('#aa2222') }]);
  world.obbs.push(box);
  parkVehicle(kind, set, 0, { x, z, heading, box });
  const garage = createGarage(new THREE.Scene()), walker = testWalker(world, { bicycle: fakeBicycle(), garage, ...options });
  walker.camera.position.set(x + box.hu + 0.5, 1.65, z);
  walker.enable();
  steps(walker, 0.1);
  return { world, box, walker, drawn: () => set.levels.reduce((n, { meshes }) => n + meshes[0].count, 0), vehicle: vehicleNear(walker.pos) };
}

test('a drifting thumb never swaps the pedals but can slide between the arrows', () => {
  const pair = (slide) => {
    let held = -1;
    const buttons = [0, 86].map((left) => {
      const on = {};
      return {
        on, classList: { toggle() {} }, setPointerCapture() {},
        addEventListener: (type, run) => { on[type] = run; },
        getBoundingClientRect: () => ({ left, right: left + 70, top: 0, bottom: 70, width: 70, height: 70 }),
      };
    });
    holdButtons(buttons, { slide, onPress: (index) => { held = index; } });
    return (index, type, clientX, pointerId = 1) => {
      buttons[index].on[type]?.({ clientX, pointerId, button: 0, preventDefault() {} });
      return held;
    };
  };
  const pedals = pair(false), arrows = pair(true);
  assert.equal(pedals(1, 'pointerdown', 88), 1, 'Go is pressed near its edge');
  assert.equal(pedals(1, 'pointermove', 30), 1, 'Go stays down when the thumb drifts over Brake');
  assert.equal(pedals(0, 'pointerdown', 30, 2), 0, 'a second thumb can still brake');
  assert.equal(pedals(1, 'pointerup', 88), 0, 'lifting the first thumb keeps the brake');
  assert.equal(pedals(0, 'pointerup', 30, 2), -1, 'lifting the brake releases it');
  arrows(1, 'pointerdown', 100);
  assert.equal(arrows(1, 'pointermove', 78), 1, 'the gap changes nothing');
  assert.equal(arrows(1, 'pointermove', 40), 0, 'the thumb slides onto the other arrow');
});

test('touch pedals drive at full speed, brake first and never move the walker on foot', () => {
  const { walker } = parkedVehicle('hatch');
  walker.pedal('go', true);
  assert.equal(walker.pedals.go, false, 'no pedals on foot');
  walker.toggleRide();
  walker.joy.y = -1;
  walker.joy.x = 1;
  steps(walker, 1);
  assert.ok(walker.ride.speed === 0 && Math.abs(walker.ride.steer) < 1e-6, 'the walking stick does not drive');
  walker.pedal('go', true);
  walker.pedal('left', true);
  steps(walker, 1);
  assert.ok(walker.ride.throttle === 1 && walker.ride.boosting, 'the pedal stays fully down in a bend');
  assert.ok(walker.ride.steer > 0, 'the left arrow turns left');
  const { speed } = walker.ride;
  walker.pedal('brake', true);
  steps(walker, 0.2);
  assert.ok(walker.ride.speed < speed, 'the brake wins over the other pedal');
  walker.joy.x = walker.joy.y = 0;
  steps(walker, 3);
  assert.ok(walker.ride.speed < 0, 'a held brake reverses');
  walker.toggleRide();
  steps(walker, 4);
  assert.equal(walker.ride, null);
  assert.ok(Object.values(walker.pedals).every((down) => !down), 'getting out lifts every pedal');
});

test('the touch Drift button slides a moving car until the thumb lifts', () => {
  const { walker } = parkedVehicle('hatch');
  walker.toggleRide();
  walker.ride.speed = 7;
  walker.pedal('left', true);
  walker.pedal('drift', true);
  steps(walker, 2);
  assert.ok(walker.ride.driftIntensity > 0.3, 'the car keeps sliding without a thumb on Go');
  walker.pedal('drift', false);
  walker.pedal('left', false);
  steps(walker, 3);
  assert.ok(!walker.ride.handbrake && walker.ride.driftIntensity === 0, 'the slide ends');
  walker.ride.speed = 0;
  walker.pedal('drift', true);
  steps(walker, 1);
  assert.equal(walker.ride.speed, 0, 'Drift alone does not start a parked car');
});

test('each campus bus faces the aisle and takes its route board, notice and shadow to the new stop', (t) => {
  const scene = new THREE.Scene(), boxes = [], start = parked.length, before = sets.length;
  t.after(() => { parked.splice(start); sets.splice(before); });
  withCanvas(() => addBusParking(scene, boxes));
  const garage = createGarage(scene), fleet = parked.slice(start), world = { ...openWorld(), obbs: boxes };
  assert.equal(fleet.length, busBays.length);
  for (const bus of fleet) {
    const i = bus.box.busIndex, bay = busBays[i];
    assert.equal(bus.box, boxes[i]);
    const origin = { x: bus.x, z: bus.z, heading: bus.heading, y: 0 }, stop = { ...origin };
    const dx = -Math.sin(bus.heading), dz = -Math.cos(bus.heading);
    const mount = garage.take(bus);
    const shape = { ux: dx, uz: dz, reach: bus.spec.reach, radius: bus.spec.radius };
    // Stop a metre before the centre line to leave room for the opposite row.
    const travel = Math.abs(bay.b) - 1;
    assert.equal(moveLongAndDetect(stop, dx * travel, dz * travel, shape, world).hit, false);
    assert.ok(Math.abs(lotLocal(stop.x, stop.z).b + bay.facing) < 1e-6);
    mount.update(stop.x, 0, stop.z, newRide(bus.heading, bus.spec), 0);
    const matrix = new THREE.Matrix4();
    scene.getObjectByName('coach-posters').getMatrixAt(i, matrix);
    assert.ok(Math.abs(matrix.elements[12] - stop.x) < 0.001);
    const boards = scene.getObjectByName('coach-boards');
    const board = new THREE.Matrix4();
    boards.getMatrixAt(i, board);
    assert.ok(board.equals(matrix));
    mount.park();
    garage.leave(bus, stop);
    scene.getObjectByName('coach-shadows').getMatrixAt(i, matrix);
    assert.ok(Math.abs(matrix.elements[14] - stop.z) < 0.001);
    assert.equal(bus.box.z, stop.z);
    assert.equal(bay.z, origin.z);
    garage.leave(bus, origin);
    boards.getMatrixAt(i, board);
    assert.ok(Math.abs(board.elements[14] - origin.z) < 0.001);
  }
});

test('bus driver sees the instruments and road from the seat, even when boarding from the nose', () => {
  const { walker, vehicle } = parkedVehicle('bus', { x: 465 });
  walker.pos.z -= 6;
  walker.pos.x = vehicle.x;
  walker.pitch = -0.9;
  walker.setThirdPerson(false);
  withCanvas(() => walker.toggleRide());
  walker.camera.fov = walker.ride.spec.cabFov;
  walker.camera.aspect = 16 / 9;
  walker.camera.near = 0.2;
  walker.camera.updateProjectionMatrix();
  walker.update(1 / 60);
  const { group, mirrorMat } = walker.mount;
  assert.ok(mirrorMat?.isMaterial);
  const rim = group.getObjectByName('bus-wheel'), hands = group.getObjectByName('bus-hands');
  assert.ok(hands.visible);
  walker.camera.updateMatrixWorld();
  group.updateMatrixWorld(true);
  const project = (point) => point.project(walker.camera);
  const dial = project(group.getObjectByName('bus-instruments').getWorldPosition(new THREE.Vector3()));
  const road = project(new THREE.Vector3(vehicle.x, 0, vehicle.z - 20));
  assert.ok(Math.abs(dial.x) < 0.05 && dial.y > -0.85 && dial.y < road.y && road.y < 0.9);
  const ray = new THREE.Raycaster();
  ray.setFromCamera(road, walker.camera);
  assert.equal(ray.intersectObject(group).length, 0, 'clear view of the road over the instrument hood');
  ray.setFromCamera(dial, walker.camera);
  assert.equal(ray.intersectObject(group)[0].object.parent.name, 'bus-instruments');
  const lcd = group.getObjectByName('bus-speed').material.map;
  const fan = group.getObjectByName('bus-fan');
  assert.ok(fan, 'driver fan beside the windscreen');
  const fanPos = project(fan.getWorldPosition(new THREE.Vector3()));
  assert.ok(fanPos.x > 0.25 && fanPos.x < 1 && fanPos.y > 0.35 && fanPos.y < 1);
  const blades = fan.rotation.z;
  for (const dx of [-0.3, 0, 0.3]) {
    ray.set(walker.camera.position, new THREE.Vector3(dx, 0, -1).normalize());
    assert.equal(ray.intersectObject(group).length, 0, 'visor and fan clear the horizon');
  }
  const seats = group.getObjectByName('bus-passenger-seats');
  assert.equal(seats.count, 40);
  ray.set(walker.camera.position, new THREE.Vector3(0, 0, 1));
  const rear = ray.intersectObject(group);
  assert.equal(rear.length, 1, 'no solid panel across the rear window');
  assert.equal(rear[0].object.parent.name, 'bus-partition');
  assert.equal(rear[0].object.material.transparent, true);
  const idle = lcd.version;
  walker.pedal('left', true);
  walker.pedal('go', true);
  steps(walker, 0.4);
  assert.ok(Math.abs(rim.rotation.z) > 0.5);
  assert.ok(lcd.version > idle, 'speed display updates as the bus moves');
  assert.notEqual(fan.rotation.z, blades);
  walker.setThirdPerson(true);
  walker.update(1 / 60);
  assert.equal(hands.visible, false);
  assert.equal(fan.parent.visible, false);
  walker.getOff();
  vehicle.taken = true;
});

test('a bus can be boarded at the nose, steered and reversed with touch controls', () => {
  const { walker, vehicle, box } = parkedVehicle('bus', { x: 460 });
  assert.equal(vehicleNear({ x: box.x, z: box.z - box.hv - 0.5 }, [vehicle]), vehicle);
  assert.equal(vehicleNear({ x: box.x, z: box.z - box.hv - 2 }, [vehicle]), null);
  walker.toggleRide();
  walker.pedal('go', true);
  steps(walker, 1);
  walker.pedal('left', true);
  steps(walker, 1);
  assert.ok(walker.ride.heading > 0 && walker.ride.speed > 0);
  walker.liftPedals();
  walker.pedal('brake', true);
  steps(walker, 2);
  assert.ok(walker.ride.speed < 0);
  walker.toggleRide();
  steps(walker, 2);
  assert.equal(walker.ride, null);
  assert.equal(vehicleNear(walker.pos, [vehicle]), vehicle);
  vehicle.taken = true;
});

test('a visitor takes each parked vehicle and leaves it where the ride ends', () => {
  for (const kind of Object.keys(VEHICLES)) {
    const { box, walker, drawn, vehicle } = parkedVehicle(kind);
    assert.equal(walker.nearVehicle?.kind, kind);
    assert.equal(walker.toggleRide(), true);
    assert.equal(walker.ride.spec, VEHICLES[kind]);
    assert.equal(drawn(), 0, `the parked ${kind} is not drawn twice`);
    assert.equal(vehicleNear(vehicle), null, 'nobody else takes it meanwhile');
    walker.held.add('f');
    steps(walker, 3);
    walker.held.clear();
    assert.ok(walker.ride.speed > 5, `${kind} reaches ${walker.ride.speed} m/s`);

    walker.toggleRide();
    assert.ok(walker.ride, 'it brakes before anyone gets off');
    steps(walker, 4);
    assert.equal(walker.ride, null);
    assert.equal(drawn(), 1);
    assert.ok(vehicle.z < -232 && box.z === vehicle.z, `${kind} left at ${vehicle.z}`);
    assert.ok(Math.abs(box.maxY - VEHICLES[kind].box.maxY) < 0.1, 'its obstacle is back');
    const across = Math.abs((walker.pos.x - box.x) * box.ux + (walker.pos.z - box.z) * box.uz);
    assert.ok(across > box.hu, `stands ${across} m from the middle of the ${kind}`);
    vehicle.taken = true;
  }
});

test('the driver sits in the right-hand seat and shows only from outside', () => {
  const { walker, vehicle } = parkedVehicle('hatch');
  walker.avatar = createWalkerAvatar();
  walker.toggleRide();
  const { group } = walker.avatar, right = VEHICLES.hatch.eye.x;
  walker.setThirdPerson(true);
  steps(walker, 1);
  assert.equal(group.visible, true);
  const { heading } = walker.ride, dx = group.position.x - walker.pos.x, dz = group.position.z - walker.pos.z;
  assert.ok(Math.abs(dx * Math.cos(heading) - dz * Math.sin(heading) - right) < 0.05);
  walker.setThirdPerson(false);
  steps(walker, 1);
  assert.equal(group.visible, false);
  walker.getOff();
  vehicle.taken = true;
});

test('a car keeps its whole length out of walls', () => {
  const { world, walker, vehicle } = parkedVehicle('saloon');
  world.boxes.push({ minX: 430, maxX: 450, minZ: -241, maxZ: -240 });
  walker.toggleRide();
  walker.held.add('f');
  steps(walker, 5);
  const nose = walker.pos.z - VEHICLES.saloon.box.hv;
  assert.ok(nose > -240.1 && nose < -239, `nose stops at ${nose}`);
  assert.ok(Math.abs(walker.ride.speed) < 1);
  walker.held.clear();
  walker.getOff();
  vehicle.taken = true;
});

test('no part of a vehicle enters the lobby', () => {
  for (const kind of Object.keys(VEHICLES)) for (const turn of [-0.5, 0, 0.5]) {
    const start = blockToWorld(82, 0), doors = blockToWorld(62, 0);
    const heading = Math.atan2(start.x - doors.x, start.z - doors.z) + turn;
    const { walker, vehicle } = parkedVehicle(kind, { ...start, heading });
    walker.toggleRide();
    walker.held.add('f');
    for (let i = 0; i < 480; i++) {
      walker.update(1 / 60);
      const front = VEHICLES[kind].box.hv - 0.3, h = walker.ride.heading;
      const { u, v } = worldToBlock(walker.pos.x - Math.sin(h) * front, walker.pos.z - Math.cos(h) * front);
      assert.equal(interiorAt(u, v), null, `the ${kind} stays outdoors`);
    }
    walker.held.clear();
    vehicle.taken = true;
  }
});

test('two motorcycles never park through each other', () => {
  const { world, walker, box, vehicle } = parkedVehicle('motorcycle');
  world.obbs.push(vehicleBox('motorcycle', { x: 440, z: -230, heading: 0 }));
  walker.toggleRide();
  walker.held.add('f');
  steps(walker, 4);
  walker.held.clear();
  walker.getOff();
  assert.ok(box.z - box.hv > -229 - 0.05, `its front stops at ${box.z - box.hv}`);
  vehicle.taken = true;
});

test('getting off finds open ground or waits', () => {
  for (const kind of ['scooter', 'saloon']) {
    let refused = 0;
    const { world, walker, box, vehicle } = parkedVehicle(kind, { onNoExit: () => refused++ });
    const wall = (x, z, hx, hz) => ({ minX: 440 + x - hx, maxX: 440 + x + hx, minZ: -222 + z - hz, maxZ: -222 + z + hz });
    const side = box.hu + 0.3, end = box.hv + 0.3;
    walker.toggleRide();
    world.boxes.push(wall(-side, 0, 0.1, 4), wall(side, 0, 0.1, 4), wall(0, end, 3, 0.1));
    walker.toggleRide();
    assert.equal(walker.ride, null, 'the front is free');
    assert.ok(walker.pos.z < box.z - box.hv - walker.radius, `clear of the ${kind}`);

    walker.toggleRide();
    world.boxes.push(wall(0, -end, 3, 0.1));
    walker.toggleRide();
    assert.ok(walker.ride, 'nobody gets off into a wall');
    assert.equal(refused, 1);
    vehicle.taken = true;
  }
});

test('arriving where a vehicle stands puts the visitor beside it', () => {
  const { walker, box, vehicle } = parkedVehicle('saloon');
  walker.disable();
  walker.camera.position.set(box.x + 0.2, 1.65, box.z);
  walker.enable();
  assert.ok(Math.abs(walker.pos.x - box.x) >= box.hu + walker.radius);
  vehicle.taken = true;
});

test('a vehicle left on the raised walk is as tall as it looks, and its empty bay is open', () => {
  const { u, v } = walkPoint(5), { x, z } = blockToWorld(u, v), { world, walker, box, vehicle } = parkedVehicle('motorcycle');
  walker.toggleRide();
  assert.equal(canStand(440, -222, 0, world), true);
  Object.assign(walker.pos, { x, z });
  walker.ground = WALK_LIFT;
  walker.update(1 / 60);
  walker.getOff();
  assert.ok(box.maxY >= WALK_LIFT + VEHICLES.motorcycle.box.maxY);
  vehicle.taken = true;
});

test('vehicles stay out of turnstile cages', () => {
  const { world, walker, vehicle } = parkedVehicle('motorcycle');
  const gate = createTurnstile({ x: 440, z: -232 }, 0, { rotation: { y: 0 } });
  world.rotors = [gate];
  walker.toggleRide();
  walker.held.add('f');
  steps(walker, 4);
  walker.held.clear();
  assert.equal(gate.rotor.theta, 0);
  assert.ok(walker.pos.z - VEHICLES.motorcycle.box.hv > -232 + gate.cage.r - 0.05, `stops at ${walker.pos.z}`);
  vehicle.taken = true;
});

test('riders of motorcycles and scooters reach the grips', () => {
  for (const kind of ['motorcycle', 'scooter']) {
    const spec = VEHICLES[kind], { seat } = spec, avatar = createWalkerAvatar('male');
    const riding = { x: 0, y: 0, z: 0, yaw: 0, speed: 0, runPhase: 0, flight: null, ground: 0, rolling: null, rollBlend: 0, stunDuration: 0.5, ride: newRide(0, spec) };
    for (let i = 0; i < 80; i++) avatar.update(riding, 1 / 60);
    for (const side of ['left', 'right']) {
      const hand = avatar.hand(side, new Vector3());
      assert.ok(Math.hypot(hand.y - seat.grip.y, hand.z - seat.grip.z) < 0.09, `${kind} hand at ${hand.y}, ${hand.z}`);
    }
  }
});

test('two-wheeler speedometers follow road speed and reset at rest', () => {
  const garage = createGarage(new THREE.Scene());
  for (const kind of ['motorcycle', 'scooter']) {
    const spec = VEHICLES[kind], ride = newRide(0, spec);
    const mount = garage.take({ kind, spec, set: { take() {} }, box: {}, color: new THREE.Color() });
    const needle = mount.group.getObjectByName('speedometer');
    const angle = (speed) => {
      ride.speed = speed;
      mount.update(0, 0, 0, ride);
      return needle.rotation.z;
    };
    const rest = angle(0), moving = angle(6);
    assert.notEqual(rest, moving);
    assert.equal(moving, angle(-6));
    assert.equal(rest, angle(0));
  }
});

test('engine revs climb with speed and drop at each gear change', () => {
  const gears = [4, 8, 12];
  assert.equal(revsAt(0, gears), 0);
  assert.ok(revsAt(3.9, gears) > 0.9 && revsAt(4.1, gears) < 0.6);
  assert.equal(revsAt(30, gears), 1);
  assert.equal(revsAt(-3, gears), revsAt(3, gears));
});

test('nobody sits on a bicycle or rides off a bench', () => {
  const { w } = seatedWalker([testBench], { x: 0, z: -0.5 });
  w.bicycle = fakeBicycle();
  assert.equal(w.toggleRide(), true);
  w.update(1 / 60);
  assert.equal(w.nearSeat, null, 'no Sit button while riding');
  assert.equal(w.sit(), false);
  w.getOff();
  w.update(1 / 60);
  assert.equal(w.sit(), true);
  assert.equal(w.toggleRide(), false, 'stand up before riding');
  assert.equal(w.startGesture('dance'), false, 'no dancing on the bench');
  assert.equal(w.ride, null);
});

test('space and H sound the horn on a bicycle, and space still jumps on foot', () => {
  let toots = 0;
  const walker = testWalker(openWorld(), { bicycle: fakeBicycle(), onHorn: () => toots++ });
  walker.camera.position.set(440, 1.65, -222);
  walker.enable();
  walker.toggleRide();
  assert.equal(walker.jump(), false);
  assert.equal(toots, 1);
  walker.toggleRide();
  assert.equal(walker.jump(), true);
  assert.equal(toots, 1);
});

test('avatar moves step the view back, finish by themselves and stop when walking', () => {
  const walker = testWalker(openWorld(), { avatar: createWalkerAvatar('male') });
  walker.camera.position.set(440, 1.65, -222);
  walker.enable();
  for (const kind of Object.keys(MOVES)) {
    assert.equal(walker.startGesture(kind), true);
    assert.equal(walker.thirdPerson, true, 'the avatar is in view');
    steps(walker, MOVES[kind].duration + 0.1);
    assert.equal(walker.gesture, null);
    assert.equal(walker.thirdPerson, false, 'first person comes back');
  }
  walker.setThirdPerson(true);
  walker.startGesture('dance');
  walker.held.add('f');
  steps(walker, 0.1);
  assert.equal(walker.gesture, null);
  assert.equal(walker.thirdPerson, true, 'a view the visitor chose is kept');
  walker.held.clear();
  walker.startGesture('wave');
  assert.equal(walker.jump(), true);
  assert.equal(walker.gesture, null);
});

test('palms meet in front of the chest in a namaste', () => {
  const avatar = createWalkerAvatar('male');
  for (let i = 0; i < 80; i++) avatar.update({ x: 0, y: 0, z: 0, yaw: 0, speed: 0, runPhase: 0, flight: null, ground: 0, rolling: null, rollBlend: 0, stunDuration: 0.5, gesture: { kind: 'namaste', t: i / 60 } }, 1 / 60);
  avatar.group.updateMatrixWorld(true);
  const hands = ['left', 'right'].map((side) => avatar.hand(side, new Vector3()).toArray());
  assert.ok(Math.abs(hands[0][0] - hands[1][0]) < 0.09, 'palms touching');
  // The avatar turns round to face the camera, which sits at +z.
  for (const [, y, z] of hands) assert.ok(z > 0.2 && y > 1 && y < 1.35, `hand at ${y}, ${z}`);
});

test('pigeons ignore a stroll, scatter from a run or a horn, and land on open ground', () => {
  const layout = planSite(pickQuality({ override: 'low' })), camera = new PerspectiveCamera();
  assert.ok(alarmDistance(6.5) > alarmDistance(3.2));
  for (const horn of [false, true]) {
    const q = pickQuality({ override: 'low' }), world = openWorld(), animals = buildAnimals(world, q, placeSquirrels(world, layout.trees, q));
    assert.ok(animals.flocks.length >= 5 && animals.squirrels.length === 4 && animals.dogSpot);
    const flock = animals.flocks[0], { x, z } = flock.centre, visitor = { x: x + 14, z };
    camera.position.set(x, 2, z);
    const approach = (speed, stop) => { while (visitor.x > x + stop) { visitor.x -= speed / 60; animals.update(1 / 60, camera, visitor); } };
    approach(3, 7);
    assert.ok(flock.birds.every((b) => !b.from), 'a stroll at 7 m does not bother them');
    if (horn) { animals.honk(); assert.equal(animals.update(1 / 60, camera, visitor), 1); } else approach(6.5, 1);
    assert.ok(flock.birds.every((b) => b.from), 'the whole flock leaves');
    let top = 0;
    for (let i = 0; i < 60 * 9; i++) { animals.update(1 / 60, camera, null); top = Math.max(top, ...flock.birds.map((b) => b.y)); }
    assert.ok(top > 3, `flew ${top} m up`);
    for (const bird of flock.birds) {
      assert.equal(bird.from, null);
      assert.ok(bird.y < 0.1 && canStand(bird.x, bird.z, 0, world), 'landed on open ground');
      assert.ok(Math.hypot(bird.x - x, bird.z - z) > 6, 'landed somewhere else');
    }
  }
});

test('squirrels climb when someone comes near and return once it is quiet', () => {
  const q = pickQuality({ override: 'low' }), world = openWorld(), animals = buildAnimals(world, q, placeSquirrels(world, planSite(q).trees, q)), camera = new PerspectiveCamera();
  const squirrel = animals.squirrels[0], visitor = { x: squirrel.feed.x + 9, z: squirrel.feed.z };
  camera.position.set(squirrel.feed.x, 2, squirrel.feed.z);
  for (let i = 0; i < 120; i++) { visitor.x -= 3 / 60; animals.update(1 / 60, camera, visitor); }
  assert.notEqual(squirrel.state, 'feed');
  for (let i = 0; i < 60; i++) animals.update(1 / 60, camera, visitor);
  assert.equal(squirrel.state, 'hide');
  for (let i = 0; i < 60 * 12; i++) animals.update(1 / 60, camera, null);
  assert.equal(squirrel.state, 'feed');
});

test('standing at the exact centre of a curved wall keeps a real position', () => {
  const p = { x: 5, z: -3 };
  assert.equal(pushOutOfArc(p, 0.35, { x: 5, z: -3, rIn: 17.2, rOut: 17.7, mid: 0.1, half: 0.8 }), false);
  assert.deepEqual(p, { x: 5, z: -3 });
});

test('menu taps tick and jumps swish, only while the campus can be heard', () => {
  const made = [], listeners = {}, added = [];
  // Every audio node takes any setting or call, and the sources are counted.
  const node = (kind) => {
    if (kind) made.push(kind);
    const param = new Proxy({}, { get: () => () => {}, set: () => true });
    return new Proxy({}, { get: (_, key) => (['connect', 'start', 'stop'].includes(key) ? () => node() : param), set: () => true });
  };
  class AudioContext {
    state = 'running'; sampleRate = 8; currentTime = 1; destination = node();
    createBuffer() { return { getChannelData: () => new Float32Array(24) }; }
    createGain() { return node(); }
    createBiquadFilter() { return node(); }
    createStereoPanner() { return node(); }
    createOscillator() { return node('note'); }
    createBufferSource() { return node('noise'); }
  }
  const kept = { window: globalThis.window, document: globalThis.document };
  globalThis.window = { AudioContext, addEventListener: (type, run) => { listeners[type] = run; } };
  globalThis.document = { addEventListener() {}, head: { append: (tag) => added.push(tag) } };
  try {
    let press;
    const sounds = createSounds({ setAttribute() {}, addEventListener: (_, run) => { press = run; } });
    const heard = (run) => { made.length = 0; run(); return made.join(); };
    const tap = (menu, isTrusted = true) => () => listeners.click({ isTrusted, target: { closest: () => (menu ? {} : null) } });
    assert.equal(heard(tap(true)), '', 'nothing before the first walk');
    sounds.setActive(true);
    listeners.pointerup();
    assert.equal(heard(tap(true)), 'note');
    assert.equal(heard(tap(false)), '', 'walking and driving controls stay quiet');
    assert.equal(heard(tap(true, false)), '', 'a click made by the page is not a tap');
    assert.equal(heard(() => sounds.jump()), 'noise');
    sounds.setActive(false);
    assert.equal(heard(tap(true)) + heard(() => sounds.jump()), '', 'the sky view is silent');
    sounds.setActive(true);
    press();
    assert.equal(heard(tap(true)) + heard(() => sounds.jump()), '', 'muted');
    assert.equal(added.length, 0, 'no sound file is fetched');
  } finally { Object.assign(globalThis, kept); }
});

test('background sound follows the place', () => {
  const fountain = blockToWorld(SEC_FOUNTAIN.u, SEC_FOUNTAIN.v);
  assert.equal(ambienceAt(fountain.x, fountain.z).water, 1);
  assert.equal(ambienceAt(450, -222).water, 0);
  assert.ok(ambienceAt(450, -222).birds > ambienceAt(SPAWN.lobby.x, SPAWN.lobby.z, true).birds);
});

test('the campus map round-trips positions, finds open ground and keeps labels apart', () => {
  for (const p of [SPAWN.secGate, SPAWN.ring, SPAWN.treeCanteen]) {
    const m = worldToMap(p.x, p.z), back = mapToWorld(m.x, m.y);
    assert.ok(m.x > 0 && m.x < 1 && m.y > 0 && m.y < 1);
    assert.ok(Math.hypot(back.x - p.x, back.z - p.z) < 1e-9);
  }
  const world = { ...openWorld(), circles: [{ x: 440, z: -222, r: 5 }] };
  const spot = nearestStand(440, -222, (x, z) => canStand(x, z, 0, world));
  assert.ok(Math.abs(Math.hypot(spot.x - 440, spot.z + 222) - 6) < 0.01, 'a tap on a building lands beside it');
  assert.equal(nearestStand(0, 0, () => false), null);
  for (const [width, px] of [[900, 15], [320, 10]]) {
    const labels = placeLabels(MAP_PLACES, width, width * 0.756, px, (text) => text.length * px * 0.55);
    assert.ok(labels.length >= MAP_PLACES.length - 1, `${labels.length} labels at ${width}px`);
    labels.forEach((a, i) => labels.slice(i + 1).forEach((b) => assert.ok(Math.abs(a.x - b.x) >= a.half + b.half || Math.abs(a.y - b.y) >= px, `${a.name} covers ${b.name}`)));
  }
});

test('the guided tour visits every stop, carries on where it should and finishes', () => {
  TOUR_STOPS.forEach((stop, i) => {
    if (stop.cut) return;
    const last = TOUR_STOPS[i - 1].path.at(-1);
    assert.ok(Math.hypot(stop.path[0].x - last.x, stop.path[0].z - last.z) < 1e-6, `${stop.title} jumps without a fade`);
  });
  for (const still of [false, true]) {
    const run = createTourRun(TOUR_STOPS, { still }), seen = new Set();
    let seconds = 0, result = '', before = null;
    while (result !== 'finished' && seconds < 300) {
      seen.add(run.stop.title);
      result = run.step(1 / 60);
      const pose = run.pose();
      assert.ok(Number.isFinite(pose.x + pose.z + pose.yaw));
      if (before) assert.ok(Math.hypot(pose.x - before.x, pose.z - before.z) < 0.4, `jumped during ${run.stop.title}`);
      before = pose;
      if (result === 'arrived') { run.goTo(run.index + 1); before = null; }
      seconds += 1 / 60;
    }
    assert.equal(result, 'finished');
    assert.equal(seen.size, TOUR_STOPS.length);
    assert.ok(seconds > 40 && seconds < 150, `took ${seconds} s`);
  }
});

test('walker can sit on benches and rims, randomize lap/seat hands, turn toward tables, and stand cleanly', () => {
  class Walker extends WalkControls { bind() {} }
  const camera = new PerspectiveCamera();
  const avatar = createWalkerAvatar('male');
  const diningBench = { x: 0, z: -1.1, hu: 1.45, hv: 0.17, ux: 1, uz: 0, maxY: 0.53, surface: true, seat: { faceX: 0, faceZ: 1, canTurn: true } };
  const fountainRim = { x: 8, z: 0, rIn: 2.16, rOut: 2.5, mid: 0, half: Math.PI, maxY: 0.58, surface: true, seat: true };
  const world = { circles: [], boxes: [], obbs: [diningBench], arcs: [fountainRim], polygons: [] };

  // seatAt detects nearby dining bench and fountain rim, and returns null when far away.
  assert.equal(seatAt({ x: 0, z: -5 }, 0.72, world, 0), null);
  const rimSeat = seatAt({ x: 8, z: 2.75 }, 0.72, world, 0);
  assert.ok(rimSeat !== null && rimSeat.canTurn === false && Math.abs(rimSeat.y - 0.58) < 1e-6);

  const states = [];
  const picks = [0.2, 0.8];
  let pickIdx = 0;
  const w = new Walker(camera, null, world, {
    stick: { classList: { remove() {} } },
    avatar,
    onSeatChange: (s) => states.push(s),
    random: () => picks[pickIdx++ % picks.length],
  });

  // Approach dining bench: nearSeat activates contextual Sit button.
  camera.position.set(0, 1.65, -0.55);
  w.enable();
  w.update(1 / 60);
  assert.equal(states.at(-1).near, true);
  assert.equal(states.at(-1).seated, false);

  // Sit down: outward by default, lap hand pose (pick 0.2), canTurn enabled, eye lowers to seated height.
  assert.equal(w.toggleSit(), true);
  assert.equal(w.sitPose, 'lap');
  assert.equal(w.seated.facingTable, false);
  assert.equal(states.at(-1).seated, true);
  assert.equal(states.at(-1).canTurn, true);
  const outwardYaw = w.seated.yaw;
  for (let i = 0; i < 40; i++) w.update(1 / 60);
  assert.ok(Math.abs(camera.position.y - (0.53 + SEATED_EYE)) < 0.04, `expected seated eye ~${0.53 + SEATED_EYE}, got ${camera.position.y.toFixed(2)}`);

  // Turn toward table rotates 180 deg and updates state; turning again faces outward.
  assert.equal(w.turnSeat(), true);
  assert.equal(w.seated.facingTable, true);
  assert.ok(Math.abs(Math.abs(w.seated.yaw - outwardYaw) - Math.PI) < 1e-6);
  assert.equal(states.at(-1).facingTable, true);
  assert.equal(w.turnSeat(), true);
  assert.equal(w.seated.facingTable, false);

  // Moving forward stands up cleanly, and sitting again picks the 'seat' hand pose (pick 0.8).
  w.held.add('f');
  w.update(1 / 60);
  assert.equal(w.seated, null);
  w.held.clear();
  assert.equal(w.sit(), true);
  assert.equal(w.sitPose, 'seat');

  // Jumping while seated stands up into a hop.
  assert.equal(w.jump(), true);
  assert.equal(w.seated, null);
  assert.ok(w.flight !== null);
});

function seatedWalker(obbs, at, { thirdPerson = false, circles = [] } = {}) {
  class Walker extends WalkControls { bind() {} }
  const camera = new PerspectiveCamera();
  camera.position.set(at.x, 1.65, at.z);
  const avatar = createWalkerAvatar('male');
  const w = new Walker(camera, null, { circles, boxes: [], obbs, arcs: [], polygons: [] }, {
    stick: { classList: { remove() {} } }, avatar, random: () => 0.2,
  });
  w.enable();
  w.setThirdPerson(thirdPerson);
  w.update(0);
  return { w, camera, avatar };
}
test('a walker stops where the campus has not arrived, turns back, and goes on once it has', () => {
  const { w } = seatedWalker([], { x: 0, z: 0 });
  w.yaw = 0;
  w.world.closed = (to, from) => to.z < -2 && to.z < from.z;
  const walk = (key, seconds) => { w.held.add(key); for (let t = 0; t < seconds; t += 1 / 60) w.update(1 / 60); w.held.delete(key); };
  walk('f', 120);
  assert.ok(w.pos.z >= -2 && w.pos.z < -1.9, `stopped at ${w.pos.z}`);
  assert.equal(w.wobbleTimer, 0);
  walk('b', 1);
  assert.ok(w.pos.z > 0, 'walks back');
  delete w.world.closed;
  walk('f', 3);
  assert.ok(w.pos.z < -4, 'walks on');
});
test('a bench at a table is sat on facing the table, and T still turns outward', () => {
  const bench = { ...testBench, seat: { ...testBench.seat, table: true } };
  for (const thirdPerson of [false, true]) {
    const { w } = seatedWalker([bench], { x: 0, z: -.55 }, { thirdPerson });
    assert.equal(w.sit(), true);
    assert.equal(w.seated.facingTable, true);
    // The bench faces +z outward, so the table lies towards -z.
    assert.ok(-Math.cos(w.seated.yaw) < -.999);
    assert.ok(w.pos.z < bench.z, 'hips on the outer edge');
    w.turnSeat();
    assert.equal(w.seated.facingTable, false);
    assert.ok(-Math.cos(w.seated.yaw) > .999);
  }
});

const testBench = { x: 0, z: -1.1, hu: 1.45, hv: 0.17, ux: 1, uz: 0, maxY: 0.53, surface: true, seat: { faceX: 0, faceZ: 1, canTurn: true } };

test('sitting, turning and standing glide without a jump in the view or the avatar', () => {
  for (const thirdPerson of [false, true]) {
    const { w, camera, avatar } = seatedWalker([testBench], { x: 0, z: -0.5 }, { thirdPerson });
    const track = thirdPerson ? avatar.group.position : camera.position;
    const last = track.clone();
    for (const act of [() => w.sit(), () => w.turnSeat(), () => w.stand()]) {
      assert.equal(act(), true);
      for (let i = 0; i < 60; i++) {
        w.update(1 / 60);
        assert.ok(track.distanceTo(last) < 0.24, `view moved ${track.distanceTo(last).toFixed(2)} m in one frame`);
        last.copy(track);
      }
    }
    assert.ok(Math.abs(w.ground) < 1e-9 && Math.hypot(w.trail.x, w.trail.y, w.trail.z) < 1e-3);
  }
});

test('the first-person eye only sinks while sitting down', () => {
  const { w, camera } = seatedWalker([testBench], { x: 0, z: -0.5 });
  let last = camera.position.y;
  w.sit();
  for (let i = 0; i < 60; i++) {
    w.update(1 / 60);
    assert.ok(camera.position.y <= last + 1e-6);
    last = camera.position.y;
  }
});

test('a key still held from walking up does not cancel sitting', () => {
  const { w } = seatedWalker([testBench], { x: 0, z: -0.5 });
  w.held.add('f');
  w.sit();
  w.update(1 / 60);
  assert.ok(w.seated);
  w.held.clear();
  w.update(1 / 60);
  w.held.add('f');
  w.update(1 / 60);
  assert.equal(w.seated, null);
});

test('switching view drops a half-finished turn of the first-person view', () => {
  const { w } = seatedWalker([testBench], { x: 0, z: -0.5 });
  w.sit();
  w.update(1 / 60);
  w.toggleThirdPerson();
  w.toggleThirdPerson();
  const yaw = w.yaw;
  for (let i = 0; i < 30; i++) w.update(1 / 60);
  assert.equal(w.yaw, yaw);
});

test('seated shins hang clear of the seat and the soles reach the floor', () => {
  const stool = { x: 0, z: 0, r: 0.48, maxY: 0.73, surface: true, seat: { faceX: 1, faceZ: 0, canTurn: true } };
  const { w } = seatedWalker([], { x: 0.9, z: 0 }, { circles: [stool] });
  w.sit();
  for (const x of [1, -1]) {
    const shin = w.pos.x - Math.sin(w.seated.yaw) * 0.35;
    assert.ok(shin * x > stool.r + 0.05, `shin at ${shin.toFixed(2)} m is inside the stool`);
    w.turnSeat();
  }

  // Keep the soles near the floor on a bench and on a 0.24 m amphitheatre step.
  for (const maxY of [0.24, 0.45, 0.53]) {
    const { w, avatar } = seatedWalker([{ ...testBench, maxY }], { x: 0, z: -0.5 }, { thirdPerson: true });
    w.sit();
    for (let i = 0; i < 90; i++) w.update(1 / 60);
    avatar.group.updateMatrixWorld(true);
    let sole = Infinity;
    const box = new Box3();
    avatar.group.traverse((o) => { if (o.isMesh && o.visible) sole = Math.min(sole, box.setFromObject(o).min.y); });
    assert.ok(Math.abs(sole) < 0.04, `soles ${sole.toFixed(3)} m from the floor on a ${maxY} m seat`);
  }
});

test('hut seats are offered from the aisle and never through the mesh wall behind them', () => {
  const hutSeat = { ...testBench, seat: { faceX: 0, faceZ: 1, frontOnly: true } };
  const world = { circles: [], obbs: [hutSeat], arcs: [] };
  assert.ok(seatAt({ x: 0, z: -0.5 }, 0.72, world));
  assert.equal(seatAt({ x: 0, z: -1.7 }, 0.72, world), null);
});

// One Tree Canteen planter with its ring, at the origin.
const treeRing = {
  circles: [
    { x: 0, z: 0, r: SEAT_RING.outer, maxY: 0.575, surface: true },
    { x: 0, z: 0, r: PLANTER.r, maxY: PLANTER.top, surface: true },
    { x: 0, z: 0, r: 0.38 },
  ],
  obbs: ringSeats.map((s) => ({ x: s.x, z: s.z, hu: s.hu, hv: s.hv, ux: -s.nz, uz: s.nx, maxY: 0.575, surface: true, seat: { canTurn: true } })),
};

test('both legs fit between the Tree Canteen ring and planter, seated and through the turn', () => {
  // Distance from the axis across the octagon, so each flat side is one number.
  const across = (p) => {
    const a = Math.atan2(p.z, p.x);
    const side = Math.PI / 4;
    return Math.hypot(p.x, p.z) * Math.cos(a - Math.round(a / side) * side);
  };
  const flat = Math.cos(Math.PI / 8);
  const point = new Vector3();
  for (const s of ringSeats) {
    for (const along of [-0.6, 0, 0.6]) {
      const start = { x: s.x + s.nx * 0.65 - s.nz * along, z: s.z + s.nz * 0.65 + s.nx * along };
      const { w, avatar } = seatedWalker(treeRing.obbs, start, { thirdPerson: true, circles: treeRing.circles });
      const legs = [];
      avatar.group.traverse((o) => { if ([figureShapes().thigh, figureShapes().shin, figureShapes().shoe].includes(o.geometry)) legs.push(o); });
      assert.equal(legs.length, 6);
      assert.equal(w.sit(), true);
      for (let i = 0; i < 60; i++) w.update(1 / 60);
      for (const inward of [true, false]) {
        assert.equal(w.turnSeat(), true);
        for (let i = 0; i < 80; i++) {
          w.update(1 / 60);
          avatar.group.updateMatrixWorld(true);
          for (const leg of legs) {
            // Follow each limb end to end down its front, back and sides.
            leg.geometry.computeBoundingBox();
            const { min, max } = leg.geometry.boundingBox;
            for (let t = 0; t <= 1; t += 0.125) {
              for (const [px, pz] of [[0, min.z], [0, max.z], [min.x, 0], [max.x, 0]]) {
                leg.localToWorld(point.set(px, min.y + (max.y - min.y) * t, pz));
                const r = across(point);
                const gap = r - (point.y > 0.74 ? PLANTER.r : PLANTER.wall) * flat;
                assert.ok(point.y > PLANTER.top || gap > 0.05, `leg ${(gap * 100).toFixed(0)} cm from the planter`);
                const inBench = Math.min(r - SEAT_RING.inner * flat, SEAT_RING.outer * flat - r, 0.575 - point.y, point.y - 0.39);
                assert.ok(inBench < 0.03, `leg ${(inBench * 100).toFixed(0)} cm inside the bench`);
              }
            }
          }
        }
        const facing = -Math.sin(w.avatarYaw) * s.nx - Math.cos(w.avatarYaw) * s.nz;
        assert.ok(inward ? facing < -0.99 : facing > 0.99);
      }
    }
  }
});

test('a walker stepping off the planter never comes to rest in the leg gap', () => {
  for (let steps = 1; steps < 30; steps++) {
    const { w } = seatedWalker(treeRing.obbs, { x: 0, z: 1 }, { circles: treeRing.circles });
    w.ground = PLANTER.top;
    w.yaw = Math.PI;
    w.held.add('f');
    for (let i = 0; i < steps; i++) w.update(1 / 60);
    w.held.clear();
    for (let i = 0; i < 60; i++) w.update(1 / 60);
    const onPlanter = w.ground === PLANTER.top && w.pos.z <= PLANTER.r + 0.13;
    // Feet may overhang an edge by the same 0.12 m the walker is allowed on any top.
    const onRing = w.ground === 0.575 && w.pos.z > SEAT_RING.inner * Math.cos(Math.PI / 8) - 0.12;
    const onPaving = w.ground === 0 && w.pos.z > SEAT_RING.outer * Math.cos(Math.PI / 8);
    assert.ok(onPlanter || onRing || onPaving, `stopped at ${w.pos.z.toFixed(2)} m, ${w.ground} m up`);
  }
});

test('crossing road kerbs causes a light/strong micro-stumble, while jumping or Long Stride clears them cleanly', () => {
  class Walker extends WalkControls { bind() {} }
  const camera = new PerspectiveCamera();
  const avatar = createWalkerAvatar('male');
  const kerb = { x: 0, z: -1.4, hu: 3, hv: 0.12, ux: 1, uz: 0, maxY: 0.22 };
  const world = { circles: [], boxes: [], obbs: [], arcs: [], polygons: [], kerbs: [kerb] };

  // kerbAt detects kerb at foot level and skips it when feet are lifted above maxY.
  assert.ok(kerbAt({ x: 0, z: -1.4 }, 0.22, world, { minY: 0, maxY: 1.72 }) !== null);
  assert.equal(kerbAt({ x: 0, z: -1.4 }, 0.22, world, { minY: 0.25, maxY: 1.97 }), null);

  // Walking across a kerb triggers a light stumble (no stars) and continues smoothly past it.
  const w = new Walker(camera, null, world, { stick: { classList: { remove() {} } }, avatar });
  camera.position.set(0, 1.65, -0.4);
  w.enable();
  w.held.add('f');
  let walkStrength = 0;
  for (let i = 0; i < 60; i++) {
    w.update(1 / 60);
    if (w.stumbleTimer > 0) walkStrength = Math.max(walkStrength, w.stumbleStrength);
  }
  w.held.clear();
  assert.ok(walkStrength > 0.5 && walkStrength < 0.85, `expected light walk stumble, got ${walkStrength}`);
  assert.equal(w.starTimer, 0);
  assert.ok(w.pos.z < -2.2, `walker should continue past kerb, ended at z=${w.pos.z.toFixed(2)}`);

  // Sprinting across a kerb triggers a stronger stumble (strength 1) and keeps going.
  camera.position.set(0, 1.65, -0.4);
  w.enable();
  w.run = true;
  w.held.add('f');
  let sprintStrength = 0;
  for (let i = 0; i < 40; i++) {
    w.update(1 / 60);
    if (w.stumbleTimer > 0) sprintStrength = Math.max(sprintStrength, w.stumbleStrength);
  }
  w.held.clear();
  w.run = false;
  assert.equal(sprintStrength, 1);
  assert.ok(sprintStrength > walkStrength);
  assert.equal(w.starTimer, 0);
  assert.ok(w.pos.z < -2.6);

  // Long Stride (F) clears the kerb cleanly with zero stumble.
  camera.position.set(0, 1.65, -0.6);
  w.enable();
  w.held.add('f');
  assert.equal(w.stride(), true);
  let strideStumbled = false;
  for (let i = 0; i < 35; i++) {
    w.update(1 / 60);
    if (w.stumbleTimer > 0) strideStumbled = true;
  }
  w.held.clear();
  assert.equal(strideStumbled, false, 'Long Stride should clear kerb without stumbling');
  assert.ok(w.pos.z < -2.0);

  // Jumping (Space) also clears the kerb cleanly with zero stumble.
  camera.position.set(0, 1.65, -0.6);
  w.enable();
  w.held.add('f');
  assert.equal(w.jump(), true);
  let jumpStumbled = false;
  for (let i = 0; i < 45; i++) {
    w.update(1 / 60);
    if (w.stumbleTimer > 0) jumpStumbled = true;
  }
  w.held.clear();
  assert.equal(jumpStumbled, false, 'Jump should clear kerb without stumbling');
  assert.ok(STUMBLE_DURATION > 0 && STRIDE_DURATION > 0);
});

test('ornamental clipped plants resist movement, bend the walker sideways around the core, and straighten once clear', () => {
  class Walker extends WalkControls { bind() {} }
  const plant = { x: 0, z: -2.0, y: 0, r: 0.49, coreR: 0.26, maxY: 1.825, kind: 'leaf', tall: true, bend: true };
  const world = { circles: [], boxes: [], obbs: [], arcs: [], polygons: [], kerbs: [], foliage: [plant] };
  const camera = new PerspectiveCamera();
  const avatar = createWalkerAvatar('male');
  const bursts = [];
  const w = new Walker(camera, null, world, {
    stick: { classList: { remove() {} } },
    avatar,
    onFoliage: (evt) => { if (evt.type === 'burst') bursts.push(evt); },
  });
  camera.position.set(0.05, 1.65, -0.8);
  w.enable();
  w.setThirdPerson(true);
  w.held.add('f');

  const torso = avatar.group.children[0].children[0].children[2];
  let minCoreDist = Infinity;
  let maxBend = 0;
  let maxTorsoRoll = 0;
  for (let i = 0; i < 120; i++) {
    w.update(1 / 60);
    minCoreDist = Math.min(minCoreDist, Math.hypot(w.pos.x - plant.x, w.pos.z - plant.z));
    maxBend = Math.max(maxBend, Math.abs(w.bushBend));
    maxTorsoRoll = Math.max(maxTorsoRoll, Math.abs(torso.rotation.z));
  }
  w.held.clear();

  const coreReach = plant.coreR + w.radius;
  assert.ok(bursts.length > 0, 'brushing the plant should scatter foliage leaves');
  assert.ok(minCoreDist >= coreReach - 0.02, `walker penetrated plant core (${minCoreDist.toFixed(3)} < ${coreReach.toFixed(3)})`);
  assert.ok(maxBend > 0.35, `expected sideways bend while passing plant, got ${maxBend.toFixed(2)}`);
  assert.ok(maxTorsoRoll > 0.12, `expected avatar torso to roll sideways, got ${maxTorsoRoll.toFixed(2)}`);
  assert.ok(w.pos.z < plant.z - 0.9, `walker should clear past the plant and keep walking, ended at z=${w.pos.z.toFixed(2)}`);
  assert.ok(Math.abs(w.bushBend) < 0.08, `walker should straighten back up once clear, bend=${w.bushBend.toFixed(2)}`);

  // Jumping into the shrub while overlapping it vertically also keeps the walker outside the core with no landing snap.
  camera.position.set(0, 1.65, plant.z + 0.85);
  w.enable();
  w.held.add('f');
  assert.equal(w.jump(), true);
  let minJumpCoreDist = Infinity;
  let maxStep = 0;
  for (let i = 0; i < 90; i++) {
    const px = w.pos.x, pz = w.pos.z;
    w.update(1 / 60);
    maxStep = Math.max(maxStep, Math.hypot(w.pos.x - px, w.pos.z - pz));
    minJumpCoreDist = Math.min(minJumpCoreDist, Math.hypot(w.pos.x - plant.x, w.pos.z - plant.z));
  }
  w.held.clear();
  assert.ok(minJumpCoreDist >= coreReach - 0.02, `jumping penetrated plant core (${minJumpCoreDist.toFixed(3)} < ${coreReach.toFixed(3)})`);
  assert.ok(maxStep < 0.25, `unexpected single-frame snap while jumping past plant (${maxStep.toFixed(3)} m)`);
});

test('forward and backward kerb stumbles pitch the camera and torso in opposite directions', () => {
  class Walker extends WalkControls { bind() {} }
  const kerb = { x: 0, z: -1.4, hu: 3, hv: 0.12, ux: 1, uz: 0, maxY: 0.22 };
  const world = { circles: [], boxes: [], obbs: [], arcs: [], polygons: [], kerbs: [kerb] };

  const runStumble = (dirKey, startZ, thirdPerson) => {
    const camera = new PerspectiveCamera();
    const avatar = createWalkerAvatar('male');
    const w = new Walker(camera, null, world, { stick: { classList: { remove() {} } }, avatar });
    camera.position.set(0, 1.65, startZ);
    w.enable();
    if (thirdPerson) w.setThirdPerson(true);
    w.held.add(dirKey);
    let minCamPitch = Infinity, maxCamPitch = -Infinity;
    let minTorsoTilt = Infinity, maxTorsoTilt = -Infinity;
    let stumbleDir = 0;
    const torso = avatar.group.children[0].children[0].children[0];
    for (let i = 0; i < 55; i++) {
      w.update(1 / 60);
      if (w.stumbleTimer > 0) {
        stumbleDir = w.stumbleDir;
        minCamPitch = Math.min(minCamPitch, camera.rotation.x);
        maxCamPitch = Math.max(maxCamPitch, camera.rotation.x);
        minTorsoTilt = Math.min(minTorsoTilt, torso.rotation.x);
        maxTorsoTilt = Math.max(maxTorsoTilt, torso.rotation.x);
      }
    }
    w.held.clear();
    return { stumbleDir, minCamPitch, maxCamPitch, minTorsoTilt, maxTorsoTilt, endZ: w.pos.z };
  };

  // First-person camera pitches down on a forward toe-catch and up on a backward heel-catch.
  const fwdFp = runStumble('f', -0.6, false);
  const backFp = runStumble('b', -2.2, false);
  assert.equal(fwdFp.stumbleDir, 1);
  assert.equal(backFp.stumbleDir, -1);
  assert.ok(fwdFp.minCamPitch < -0.03, `forward stumble should pitch camera down, got ${fwdFp.minCamPitch}`);
  assert.ok(backFp.maxCamPitch > 0.03, `backward stumble should pitch camera up, got ${backFp.maxCamPitch}`);

  // Third-person avatar leans forward on a forward trip and rocks back on a backward heel-catch.
  const fwdTp = runStumble('f', -0.6, true);
  const backTp = runStumble('b', -2.2, true);
  assert.ok(fwdTp.minTorsoTilt < -0.15, `forward stumble should lean torso forward, got ${fwdTp.minTorsoTilt}`);
  assert.ok(backTp.maxTorsoTilt > 0.15, `backward stumble should rock torso back, got ${backTp.maxTorsoTilt}`);

  // Backward heel-catch checks momentum harder than a forward toe-catch.
  const fwdDist = Math.abs(fwdFp.endZ - (-0.6));
  const backDist = Math.abs(backFp.endZ - (-2.2));
  assert.ok(backDist < fwdDist, `backward stumble should slow the walker more (${backDist.toFixed(2)} vs ${fwdDist.toFixed(2)})`);
});

test('lawn sprinklers trigger an instinct dodge and quick dry on brief pass, and deeper exposure-based wetness when lingering', () => {
  class Walker extends WalkControls { bind() {} }
  const sprinkler = { x: 0, z: 0, aim: { x: 0, z: -1 } };
  const world = { circles: [], boxes: [], obbs: [], arcs: [], polygons: [], kerbs: [], sprinklers: [sprinkler] };

  // sprinklerAt detects hits along the water arc and misses outside the jet width.
  assert.ok(sprinklerAt({ x: 0, z: -3.0 }, 0.35, world, { minY: 0, maxY: 1.72 }) !== null);
  assert.equal(sprinklerAt({ x: 3.0, z: -3.0 }, 0.35, world, { minY: 0, maxY: 1.72 }), null);

  // Brief walk past the jet triggers an instinct flinch/dodge, light wetness, and dries within 3 s.
  const cam1 = new PerspectiveCamera();
  const av1 = createWalkerAvatar('female');
  const w1 = new Walker(cam1, null, world, { stick: { classList: { remove() {} } }, avatar: av1 });
  cam1.position.set(0.15, 1.65, -3.0);
  w1.enable();
  w1.setThirdPerson(true);
  let maxFlinch = 0;
  for (let i = 0; i < 25; i++) {
    w1.update(1 / 60);
    maxFlinch = Math.max(maxFlinch, Math.abs(w1.sprayFlinch));
  }
  const briefWet = w1.wetness;
  const shiftedAway = Math.abs(w1.pos.x - 0.15) > 0.12;
  assert.ok(maxFlinch > 0.4, `expected instinct flinch on first splash, got ${maxFlinch.toFixed(2)}`);
  assert.ok(shiftedAway, `expected instinct sidestep away from jet, ended at x=${w1.pos.x.toFixed(2)}`);
  assert.ok(briefWet > 0.08 && briefWet < 0.4, `expected light splash wetness, got ${briefWet.toFixed(2)}`);

  // Step out of the spray and confirm light dampness dries within 3 seconds.
  w1.pos.x = 4.0;
  for (let i = 0; i < 180; i++) w1.update(1 / 60);
  assert.equal(w1.wetness, 0, `light splash should dry within 3 s, left ${w1.wetness.toFixed(3)}`);

  // Standing/staying in the spray settles the flinch and builds much heavier wetness that dries slowly.
  const cam2 = new PerspectiveCamera();
  const av2 = createWalkerAvatar('female');
  const w2 = new Walker(cam2, null, world, { stick: { classList: { remove() {} } }, avatar: av2 });
  cam2.position.set(0, 1.65, -3.0);
  w2.enable();
  w2.setThirdPerson(true);
  for (let i = 0; i < 240; i++) {
    // Keep walker in the stream as if standing/chasing the water.
    w2.pos.x = 0;
    w2.pos.z = -3.0;
    w2.update(1 / 60);
  }
  const soakedWet = w2.wetness;
  assert.ok(soakedWet > 0.85, `staying in spray should soak avatar, got ${soakedWet.toFixed(2)}`);
  assert.ok(Math.abs(w2.sprayFlinch) < 0.05, `flinch should settle once staying in spray, got ${w2.sprayFlinch.toFixed(2)}`);

  // After 3 seconds out of the spray, a soaked walker is still clearly wet (proportional drying).
  w2.pos.x = 4.0;
  for (let i = 0; i < 180; i++) w2.update(1 / 60);
  assert.ok(w2.wetness > 0.5, `soaked avatar should still be wet after 3 s, got ${w2.wetness.toFixed(2)}`);
});

const kerbWalker = (kerbs, at, towards, lift = 0) => {
  class Walker extends WalkControls { bind() {} }
  const camera = new PerspectiveCamera();
  const w = new Walker(camera, null, { circles: [], boxes: [], obbs: [], arcs: [], polygons: [], kerbs }, { stick: { classList: { remove() {} } } });
  camera.position.set(at.x, 1.65 + lift, at.z);
  w.enable();
  w.yaw = Math.atan2(at.x - towards.x, at.z - towards.z);
  w.held.add('f');
  return w;
};
const countStumbles = (w, frames) => {
  let count = 0;
  for (let i = 0; i < frames; i++) {
    const before = w.stumbleTimer;
    w.update(1 / 60);
    if (w.stumbleTimer > before) count++;
  }
  return count;
};

test('a walker rounds the bend in both directions and sits on every seat after it', () => {
  const { obbs } = benchWorld();
  const spot = (s, w) => { const p = walkPoint(s, w); return blockToWorld(p.u, p.v); };
  const from = WALK.run - 4, to = WALK.end - 1;
  for (const [start, end] of [[from, to], [to, from]]) {
    const way = Math.sign(end - start), w = kerbWalker([], spot(start, benchLane(start)), spot(start + way, benchLane(start + way)), WALK_LIFT);
    w.world.obbs = obbs;
    let s = start;
    for (let i = 0; i < 2400 && (end - s) * way > .3; i++) {
      const next = spot(s + way * .8, benchLane(s + way * .8));
      w.yaw = Math.atan2(w.pos.x - next.x, w.pos.z - next.z);
      w.update(1 / 60);
      const at = worldToBlock(w.pos.x, w.pos.z);
      s = walkLocal(at.u, at.v).s;
    }
    assert.ok((end - s) * way <= .3, `stopped at ${s.toFixed(1)} m on the way to ${end.toFixed(1)} m`);
  }
  for (const s of BENCH_S.filter(s => s > WALK.run)) {
    const w = kerbWalker([], spot(s, .75), spot(s, 0), WALK_LIFT), seat = spot(s, 0);
    w.world.obbs = obbs;
    w.held.clear();
    w.update(1 / 60);
    assert.equal(w.sit(), true, `no seat offered at ${s.toFixed(1)} m`);
    for (let i = 0; i < 40; i++) w.update(1 / 60);
    assert.ok(Math.hypot(w.pos.x - seat.x, w.pos.z - seat.z) < BENCH.length / 2, `sat on another seat at ${s.toFixed(1)} m`);
  }
});

test('the roadside bench kerb trips a walker once in both directions, round every bend too', () => {
  const kerbs = [];
  buildBenchPath({ add() {}, environment: null }, [], kerbs);
  const spot = (s, w) => { const p = walkPoint(s, w); return blockToWorld(p.u, p.v); };
  for (let s = 1.5; s < WALK.end - 1.5; s += s > WALK.turn - 1 && s < WALK.exit + 1 ? 0.1 : 0.7) {
    const road = spot(s, 3.6), path = spot(s, 0.9), where = `at ${s.toFixed(1)} m`;
    assert.equal(countStumbles(kerbWalker(kerbs, road, path), 90), 1, `stepping up ${where}`);
    assert.equal(countStumbles(kerbWalker(kerbs, path, road, WALK_LIFT), 90), 1, `stepping down ${where}`);
    for (const move of ['stride', 'jump']) {
      for (const [from, to, lift] of [[road, path, 0], [path, road, WALK_LIFT]]) {
        const w = kerbWalker(kerbs, from, to, lift);
        assert.equal(countStumbles(w, 14), 0);
        assert.equal(w[move](), true);
        assert.equal(countStumbles(w, 76), 0, `${move} should clear the kerb ${where}`);
      }
    }
  }
  // Strolling along the middle of the path stays clear of its kerb.
  assert.equal(countStumbles(kerbWalker(kerbs, spot(5, 1.2), spot(12, 1.2), WALK_LIFT), 90), 0);
});

test('a bicycle rolls over a kerb with a subtle bump and without an on-foot stumble or Stride', () => {
  const kerb = { x: 0, z: -3, hu: 3, hv: 0.12, ux: 1, uz: 0, maxY: 0.22 };
  const w = kerbWalker([kerb], { x: 0, z: 0 }, { x: 0, z: -1 });
  w.bicycle = fakeBicycle();
  assert.equal(w.toggleRide(), true);
  assert.equal(w.stride(), false);
  let bumps = 0;
  let maxStrength = 0;
  let stumbles = 0;
  for (let i = 0; i < 180; i++) {
    const prevBump = w.ride.bump;
    const prevStumble = w.stumbleTimer;
    w.update(1 / 60);
    if (w.ride.bump > prevBump) bumps++;
    if (w.ride.bump > 0) maxStrength = Math.max(maxStrength, w.ride.bumpStrength);
    if (w.stumbleTimer > prevStumble) stumbles++;
  }
  assert.equal(stumbles, 0);
  assert.equal(bumps, 1, 'bicycle should register one subtle bump crossing the kerb');
  assert.ok(maxStrength >= 0.4 && maxStrength <= 1.15, `expected bounded bump strength, got ${maxStrength}`);
  assert.equal(w.starTimer, 0);
  assert.equal(w.striding, null);
  assert.ok(w.pos.z < -3.5, 'the ride should cross the kerb');
});

test('a bicycle climbs the raised roadside pavement kerb only with momentum and slows heavily', () => {
  const kerbs = [];
  buildBenchPath({ add() {}, environment: null }, [], kerbs);
  const spot = (s, w) => { const p = walkPoint(s, w); return blockToWorld(p.u, p.v); };
  const road = spot(5, 3.6), path = spot(5, 0.9);

  // Slow approach cannot mount the 0.32 m kerb and gets a light reject bump.
  const slow = kerbWalker(kerbs, spot(5, 2.7), path);
  slow.bicycle = fakeBicycle();
  assert.equal(slow.toggleRide(), true);
  slow.held.clear();
  let rejected = false;
  for (let i = 0; i < 90; i++) {
    if (!rejected) slow.ride.speed = 1.2;
    slow.update(1 / 60);
    if (slow.ride.bumpKind === 'reject' && slow.ride.bump > 0) rejected = true;
  }
  assert.equal(rejected, true, 'slow bike should get a reject bump at the raised kerb');
  assert.equal(slow.ground, 0, 'slow bike should stay on the road');

  // Cruising approach climbs onto the raised pavement with a heavy slowdown and smooth climbOffset.
  const fast = kerbWalker(kerbs, road, path);
  fast.bicycle = fakeBicycle();
  assert.equal(fast.toggleRide(), true);
  fast.ride.speed = 6;
  let climbed = false;
  let sawSmoothOffset = false;
  let speedDrop = 0;
  for (let i = 0; i < 35; i++) {
    const beforeSpeed = fast.ride.speed;
    fast.update(1 / 60);
    if (fast.ride.bumpKind === 'high' && fast.ride.bump > 0 && !climbed) {
      climbed = true;
      speedDrop = beforeSpeed - fast.ride.speed;
    }
    if (fast.ride.climbOffset < -0.05) sawSmoothOffset = true;
  }
  assert.equal(climbed, true, 'cruising bike should trigger a high kerb climb bump');
  assert.equal(sawSmoothOffset, true, 'climbing should ease vertically instead of snapping');
  assert.ok(speedDrop > 1.5, `expected heavy slowdown on high kerb, dropped ${speedDrop.toFixed(2)} m/s`);
  assert.ok(Math.abs(fast.ground - WALK_LIFT) < 0.01, `expected bike on pavement (${WALK_LIFT}), got ${fast.ground}`);
});

test('day changes nothing and golden hour and night fall back to it', () => {
  assert.deepEqual(LOOKS.day, { label: 'Day', haze: 1, night: 0, lamps: 0, rooms: 0 });
  const mat = glowAtNight(new THREE.MeshStandardMaterial({ color: '#687e68', emissive: '#fff6dc' }), 9, 1.4);
  finishAfterDay(mat, { color: '#3f5249', roughness: 0.05 });
  shadeAfterDay(mat, (m) => { m.onBeforeCompile = (sh) => { sh.uniforms.uLate = NIGHT; sh.fragmentShader += 'late'; }; });
  const { onBeforeCompile } = mat, compiled = { uniforms: {}, vertexShader: '', fragmentShader: '' };
  mat.onBeforeCompile(compiled);
  assert.deepEqual(compiled, { uniforms: { uLate: NIGHT }, vertexShader: '', fragmentShader: '' }, 'day keeps its shader but knows the later uniforms');
  const state = () => [mat.color.getHexString(), mat.roughness, mat.emissiveIntensity, mat.onBeforeCompile === onBeforeCompile];
  const day = state();
  assert.deepEqual(day, ['687e68', 1, 1.4, true]);
  setNight(LOOKS.night.night);
  assert.deepEqual(state(), ['3f5249', 0.05, 9, false]);
  setNight(LOOKS.day.night);
  assert.deepEqual(state(), day);
});

test('night lights only stand at lamps the campus already has', () => {
  const scene = new THREE.Scene(), pool = createLightPool(scene, 2);
  const lights = scene.children;
  assert.ok(lights.every((l) => !l.visible), 'day must not pay for hidden lights');
  pool.setAnchors([{ x: 5, y: 6, z: 7, kind: 'street' }], { street: 1, room: 1, porch: 1 });
  pool.update(new THREE.Vector3());
  assert.deepEqual(lights[0].position.toArray(), [5, 6 - DROP, 7], 'lights follow the lower ground');
  assert.ok(lights[0].intensity > 0 && lights[1].intensity === 0);
  pool.setAnchors([], { street: 0, room: 0, porch: 0 });
  assert.ok(lights.every((l) => !l.visible));
});

test('vehicles light the road at night and leave day alone', () => {
  const headlight = createHeadlight(new THREE.Group()), ride = newRide(0, VEHICLES.saloon), group = new THREE.Group();
  headlight.update(ride, group);
  assert.equal(headlight.beam.visible, false);
  headlight.setNight(true);
  headlight.update(null, undefined);
  assert.ok(headlight.beam.visible && headlight.beam.intensity === 0, 'ready before anyone rides');
  headlight.update(ride, group);
  assert.ok(headlight.beam.intensity > 0 && headlight.beam.target.position.z < headlight.beam.position.z);
  headlight.update(newRide(0), group);
  assert.equal(headlight.beam.intensity, 0, 'the bicycle has no lamp');
});

test('seven front columns stand on the shallow arc and no planting grows inside the head', () => {
  const columns = frontColumns();
  assert.equal(columns.length, 7);
  for (const [u, v] of columns) assert.ok(Math.abs(Math.hypot(u - BLOCK.face.u, v) - BLOCK.face.colR) < 1e-6);
  const site = planSite(pickQuality({ override: 'high' }));
  for (const name of ['palms', 'trees', 'shrubs', 'flowers', 'grass']) {
    const inside = site[name].filter((p) => !p.hidden && !p.y && inHead(p.x, p.z));
    assert.equal(inside.length, 0, name);
  }
});

test('a poster rests on the bark of a leaning, turned and scaled trunk', () => {
  const trunk = new THREE.CylinderGeometry(0.2, 0.25, 4, 7, 1, true).translate(0, 2, 0);
  trunk.applyMatrix4(new THREE.Matrix4().makeShear(0, 0, 0.1, 0.06, 0, 0));
  for (const s of [0.73, 0.97]) for (const rot of [0, 1.3, 4]) {
    const tree = { x: 40, z: -25, s, rot };
    for (const face of [{ x: 0, z: 1 }, { x: 0, z: -1 }, { x: 0.6, z: 0.8 }]) {
      const place = posterPlace(trunk, tree, face);
      let nearest = Infinity, left = Infinity, right = -Infinity;
      for (let y = POSTER.y - POSTER.h / 2; y <= POSTER.y + POSTER.h / 2 + 1e-9; y += POSTER.h / 8) {
        for (const p of trunkSection(trunk, tree, y)) {
          const dx = place.x - tree.x - p.x, dz = place.z - tree.z - p.z;
          nearest = Math.min(nearest, dx * face.x + dz * face.z - POSTER.thick / 2);
          left = Math.min(left, dx * face.z - dz * face.x);
          right = Math.max(right, dx * face.z - dz * face.x);
        }
      }
      assert.ok(Math.abs(nearest) < 0.01, `gap ${nearest.toFixed(3)} m`);
      assert.ok(Math.abs(left + right) < 0.02 && right < POSTER.w / 2, 'the trunk is centred behind the board');
      assert.ok(Math.abs(Math.sin(place.turn) - face.x) < 1e-9 && Math.abs(Math.cos(place.turn) - face.z) < 1e-9);
    }
  }
  assert.ok(POSTER.y - POSTER.h / 2 > PLANTER.top + 0.3, 'clear of the planter');
});

test('each canteen counter opens its own menu and nowhere else does', () => {
  assert.deepEqual(SHOPS.map((shop) => [shop.id, shop.items.length]), [['cassandra', 23], ['cafe', 151], ['sankar', 23], ['gg', 36]]);
  for (const shop of SHOPS) {
    for (const side of [-2, 0, 2]) assert.equal(shopAt(diningPoint(shop.x + side, 6.4)), shop);
    assert.equal(shopAt(diningPoint(shop.x, 4)), null);
  }
  assert.equal(shopAt(diningPoint(12, 6.4)), null, 'the closed bay sells nothing');
  assert.equal(shopAt(treePoint(0, 0)), null);
});

test('every dish has a price, a section and food that can be finished', () => {
  const kinds = SECTIONS.flatMap(([, list]) => list);
  const built = new Set();
  for (const shop of SHOPS) for (const item of shop.items) {
    assert.ok(item.name && Number.isInteger(item.price) && item.price > 0, item.name);
    assert.ok(kinds.includes(item.kind), `${item.name} has no section`);
    if (/chicken|egg|omelette/i.test(item.name)) assert.equal(item.veg, false, item.name);
    if (built.has(item.kind)) continue;
    built.add(item.kind);
    const meal = buildMeal(item);
    const size = new Box3().setFromObject(meal.group).getSize(new Vector3());
    assert.ok(Math.max(size.x, size.y, size.z) < 0.32, `${item.name} is ${size.toArray().map((n) => n.toFixed(2))} m`);
    for (const left of [1, 0.5, 0]) meal.show(left);
    meal.dispose();
  }
  assert.deepEqual([...built].sort(), [...kinds].sort());
});

test('a meal goes down one bite at a time and then ends', () => {
  const meal = { t: 0, left: 1, bite: 0 };
  let bites = 0, seconds = 0, done = false, last = 1;
  while (!done && seconds < 30) {
    const step = eatStep(meal, 1 / 60);
    bites += step.swallowed;
    done = step.done;
    assert.ok(meal.left <= last && meal.bite >= 0 && meal.bite <= 1);
    last = meal.left;
    seconds += 1 / 60;
  }
  assert.equal(bites, BITES);
  assert.equal(meal.left, 0);
  assert.ok(Math.abs(seconds - BITES * BITE_TIME) < 0.1);
});

test('food in hand keeps the walker off the bicycle and is set down at a table', () => {
  const table = { x: 0, z: -1.88, hu: 1.45, hv: 0.38, ux: 1, uz: 0, maxY: 0.84, surface: true };
  const { w, avatar } = seatedWalker([testBench, table], { x: 0, z: -0.5 }, { thirdPerson: true });
  let refused = 0;
  w.bicycle = {};
  w.onHandsFull = () => { refused++; };
  w.handsFull = true;
  assert.ok(!w.startGesture(Object.keys(MOVES)[0]) && !w.roll() && !w.toggleRide());
  assert.equal(refused, 3);

  assert.equal(tableAhead(w), null);
  assert.equal(w.sit(), true);
  if (!w.seated.facingTable) {
    assert.equal(tableAhead(w), null, 'nothing to set a plate on when facing outward');
    w.turnSeat();
  }
  for (let i = 0; i < 90; i++) w.update(1 / 60);
  const spot = tableAhead(w);
  assert.ok(spot && spot.y === 0.84 && Math.abs(spot.z - table.z) < table.hv, JSON.stringify(spot));

  // The right hand reaches the face at the top of a bite.
  const mouth = new Vector3(), low = new Vector3();
  w.carry = { side: 'right', hold: 1, reach: 0, bite: 0 };
  w.update(1 / 60);
  avatar.hand('right', low);
  w.carry = { ...w.carry, bite: 1 };
  w.update(1 / 60);
  avatar.hand('right', mouth);
  assert.ok(mouth.y - low.y > 0.3, `hand rises ${(mouth.y - low.y).toFixed(2)} m`);
});

test('an arm reaches exactly where it is sent, and as far as it can beyond that', () => {
  const avatar = createWalkerAvatar('male');
  const stand = { x: 12, y: 0, z: -7, yaw: 0.8, speed: 0, runPhase: 0, flight: null, ground: 0, rolling: null, rollBlend: 0, stunDuration: 1 };
  const found = new Vector3(), goal = new Vector3();
  for (const side of ['left', 'right']) for (const [x, y, z, near] of [[0.1, 1.3, -0.4, true], [0.3, 1.5, -0.3, true], [-0.05, 1.45, -0.2, true], [0.2, 1.2, -2, false]]) {
    avatar.update(stand, 0);
    goal.set(side === 'left' ? -x : x, y, z).applyAxisAngle(new Vector3(0, 1, 0), stand.yaw).add(new Vector3(stand.x, 0, stand.z));
    avatar.reach(side, goal);
    const miss = avatar.hand(side, found).distanceTo(goal);
    if (near) assert.ok(miss < 0.02, `${side} hand misses by ${miss.toFixed(3)} m`);
    else assert.ok(miss > 1 && Number.isFinite(miss));
  }
});

test('a canteen visit runs from the order to the last bite, with every line in Tamil', () => {
  const kinds = new Set();
  for (const shop of SHOPS) {
    assert.ok(GREETINGS[shop.id]);
    for (const item of shop.items) {
      const plan = scenePlan(item, BITES, BITE_TIME), ids = plan.map((step) => step.id);
      kinds.add(prepFor(item));
      for (const [first, then] of [['order', 'reply'], ['reply', 'prepare'], ['prepare', 'handover'], ['handover', 'walk'], ['walk', 'sit'], ['sit', 'first'], ['last', 'full']]) {
        assert.ok(ids.indexOf(first) >= 0 && ids.indexOf(first) < ids.indexOf(then), `${first} before ${then}`);
      }
      const eating = plan.filter((step) => step.eating).reduce((sum, step) => sum + step.seconds, 0);
      assert.ok(Math.abs(eating - BITES * BITE_TIME) < 1e-6);
      assert.ok(plan.reduce((sum, step) => sum + step.seconds, 0) < 42);
      for (const { shot, line } of plan) {
        assert.ok(SHOTS[shot], shot);
        if (line) assert.ok(/[\u0b80-\u0bff]/.test(line.ta) && line.say && line.en && ['anna', 'you'].includes(line.who), line.say);
      }
    }
  }
  assert.deepEqual([...kinds].sort(), ['blend', 'cook', 'pick', 'pour']);
});

test('the film camera stays off the tables and the walk to the seat is short and clear', () => {
  const tables = [-12.6, -7.4, -2.6, 2.6, 7.4, 12.6].flatMap((x) => [-7.4, -2.4, 1.25, 4.9].map((z) => ({ x, z })));
  for (const shop of SHOPS) {
    assert.ok(tables.some((t) => t.x === shop.table && t.z === 4.9) && Math.abs(shop.table - shop.x) < 3);
    const p = diningPoint(shop.table, SEAT_Z);
    assert.ok(Math.abs(p.x - diningPoint(shop.x, SEAT_Z).x) < 4);
    for (const name of Object.keys(SHOTS)) for (const k of [0, 0.5, 1]) {
      const { eye, look } = shotAt(name, k, shop.x, shop.table, { x: shop.x, z: SEAT_Z });
      assert.ok(eye[1] > 1 && eye[1] < 2.4 && Math.hypot(eye[0] - look[0], eye[2] - look[2]) > 0.7, name);
      for (const t of tables) assert.ok(eye[1] > 1.1 || Math.abs(eye[0] - t.x) > 1.5 || Math.abs(eye[2] - t.z) > 1, `${name} sits in a table`);
    }
  }
});

test('every line of a canteen visit has a real sound clip and time to be heard', () => {
  const used = new Set();
  const check = (line) => {
    for (const gender of ['male', 'female']) {
      const names = clipsFor(line, gender);
      assert.ok(names.length);
      for (const name of names) assert.ok(CANTEEN_CLIPS[name], `${name} has no clip`);
      assert.ok(names.reduce((sum, name) => sum + CLIP_SECONDS[name], 0) < lineSeconds(line), line.say);
      names.forEach((name) => used.add(name));
    }
  };
  for (const shop of SHOPS) {
    check(GREETINGS[shop.id]);
    for (const item of shop.items) for (const step of scenePlan(item, BITES, BITE_TIME)) if (step.line) {
      check(step.line);
      assert.ok(step.seconds >= lineSeconds(step.line) || step.eating, `${step.id} ends before ${item.name} is said`);
    }
  }
  const kitchen = ['fry', 'spatula', 'mixer', 'pour', 'packet', 'plate', 'glass', ...['crunch', 'soft', 'straw', 'sip'].flatMap((kind) => [0, 1, 2].map((turn) => `${kind}.${turn}`))];
  assert.deepEqual(Object.keys(CANTEEN_CLIPS), Object.keys(CLIP_SECONDS));
  assert.deepEqual(Object.keys(CLIP_SECONDS).filter((name) => !used.has(name)).sort(), kitchen.map((name) => `kitchen.${name}`).sort(), 'no clip is left over');
  for (const [name, seconds] of Object.entries(CLIP_SECONDS)) {
    const bytes = Buffer.from(CANTEEN_CLIPS[name], 'base64');
    assert.ok(seconds > 0.3 && seconds < 5 && bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0, `${name} is MP3`);
    if (/^kitchen\.\w+\.\d$/.test(name)) assert.ok(seconds < BITE_TIME, `${name} ends before the next bite`);
  }
});

test('a surface photograph never lands in the storage of a cloned texture', () => {
  const road = new THREE.Texture({ width: 8, height: 8 });
  const junction = road.clone();
  const version = road.version;
  swap(road, { width: 16, height: 16 });
  assert.notEqual(road.source, junction.source);
  assert.equal(road.image.width, 16);
  assert.equal(junction.image.width, 8);
  assert.ok(road.version > version, 'the new image uploads');
});

test('the college front keeps the storey heights measured from the front drive photo', () => {
  const { ledge, upper, spandrels, crown } = BLOCK.drum;
  // Metres in the photo fit, whose porch ledge also sits at 7.7 but whose crown is at 26.1.
  const fitted = [12.6, 16.76, 17.58, 19.63, 20.91, 24.35, 25.13], scale = (crown - ledge) / (26.1 - ledge);
  [upper, ...spandrels.flat()].forEach((y, i) => {
    assert.ok(Math.abs(y - (ledge + (fitted[i] - ledge) * scale)) < .3, `level ${i} at ${y}`);
  });
});

test('the ground steps down from the college to the SIMATS side', () => {
  for (const [name, { x, z }] of Object.entries({ entrance: SPAWN.entrance, drive: SPAWN.drive, canteen: SPAWN.canteenPath, gate: SPAWN.secGate })) {
    assert.equal(groundRise(x, z) || 0, 0, name);
  }
  for (const w of BLOCK.wings) for (const u of [w.u0, w.u1]) for (const v of [w.v0, w.v1]) {
    const p = blockToWorld(u, v);
    assert.ok(Math.abs(groundRise(p.x, p.z)) < 1e-9, `college wall at ${u}, ${v}`);
  }
  for (const [x, z] of [[0, 0], [238, -114], [SPAWN.ahs.x, SPAWN.ahs.z], ...BANK]) assert.equal(groundRise(x, z), -DROP);
  // The February 2023 video shows about 0.6 m in the first 20 m, then a steeper climb.
  assert.ok(Math.abs(groundRise(246, -182) - groundRise(246, -162) - .65) < .12);
  assert.ok(Math.abs(groundRise(250, -219) - groundRise(246, -162) - 3.2) < .1);
  // The climb is one straight ramp that ends at the junction, and the road does not tilt sideways.
  const along = (s, w = 0) => { const p = hostelRoadPoint(s, w); return groundRise(p.x, p.z); };
  for (const s of [70, 74, 78, 82]) assert.ok(Math.abs(along(s + 2) - along(s) - .274) < .01, `grade at ${s}`);
  assert.ok(Math.abs(along(87.6)) < 1e-9);
  for (const s of [50, 60, 70, 80]) assert.ok(Math.abs(along(s, 3.3) - along(s, -4)) < 1e-6, `tilt at ${s}`);
});

test('Tree Canteen, its table strip and the shed beside it stand on level ground', () => {
  for (let x = -17; x <= 18; x += .5) for (let z = -19; z <= 22; z += .5) {
    const p = treePoint(x, z);
    assert.ok(Math.abs(groundRise(p.x, p.z)) < 1e-9, `canteen at ${x}, ${z}`);
  }
  const shed = contextObb(CONTEXT.find(b => b.id === '6'));
  for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) {
    const x = shed.x + a * shed.hu * shed.ux - b * shed.hv * shed.uz, z = shed.z + a * shed.hu * shed.uz + b * shed.hv * shed.ux;
    assert.ok(Math.abs(groundRise(x, z)) < .02, `shed at ${a}, ${b}`);
  }
});

test('four yellow and white tables stand on the strip, each with four chairs to sit on', () => {
  const colours = new Set(roundTableSet().map(([colour]) => colour));
  assert.deepEqual([...colours].sort(), ['milk', 'sunny']);
  for (const [, g] of roundTableSet()) {
    g.computeBoundingBox();
    assert.ok(g.boundingBox.min.y > -.01 && g.boundingBox.max.y < .9);
    assert.ok(Math.max(...[g.boundingBox.min, g.boundingBox.max].flatMap(p => [Math.abs(p.x), Math.abs(p.z)])) < 1.3);
  }
  assert.equal(STRIP_TABLES.length, 4);
  const court = FOOD_FOOTPRINTS.find(f => f.id === 'treeCanteen');
  for (const spot of STRIP_TABLES) {
    const p = treePoint(spot.x, spot.z), { obbs, circles } = roundTableColliders(court, spot);
    assert.ok(Math.hypot(circles[0].x - p.x, circles[0].z - p.z) < 1e-9 && circles[0].r === ROUND_TABLE.r);
    const chairs = obbs.filter(o => o.seat);
    assert.equal(chairs.length, 4);
    for (const o of chairs) {
      const { faceX, faceZ } = o.seat, d = Math.hypot(p.x - o.x, p.z - o.z);
      assert.ok(((p.x - o.x) * faceX + (p.z - o.z) * faceZ) / d > .999, 'the chair faces its table');
      const from = { x: o.x - faceX * .7, z: o.z - faceZ * .7 };
      const w = seatedWalker(obbs, from, { circles }).w;
      assert.equal(w.sit(), true);
      assert.ok(Math.hypot(w.seated.x - o.x, w.seated.z - o.z) < .01);
      assert.ok(-Math.sin(w.seated.yaw) * faceX - Math.cos(w.seated.yaw) * faceZ > .999, 'the walker faces the table');
      assert.equal(w.seated.canTurn, false, 'the back of the chair stops a turn');
      for (let i = 0; i < 120; i++) w.update(1 / 60);
      assert.ok(Math.hypot(w.pos.x - p.x, w.pos.z - p.z) > ROUND_TABLE.r + .17, 'the walker sits clear of the table');
    }
  }
});

test('shaders and scripts share one ground height', () => {
  const body = RISE_GLSL.replace('float groundRise(vec2 p) {', '').replace(/}\s*$/, '')
    .replace(/float (\w+) =/g, 'const $1 =').replace(/\bp\.y/g, 'z').replace(/\bp\.x/g, 'x');
  const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
  const shader = new Function('x', 'z', 'max', 'sqrt', 'clamp', 'min', body);
  for (let x = -240; x <= 640; x += 7) for (let z = -400; z <= 260; z += 7) {
    assert.ok(Math.abs(shader(x, z, Math.max, Math.sqrt, clamp, Math.min) - groundRise(x, z)) < 1e-4, `${x}, ${z}`);
  }
});

test('long surfaces are cut to follow the slope', () => {
  const flat = new THREE.PlaneGeometry(8, 90).rotateX(-Math.PI / 2).translate(244, 0, -157), road = drape(flat);
  const p = road.attributes.position, height = (i) => groundRise(p.getX(i), p.getZ(i));
  let area = 0;
  for (let i = 0; i < p.count; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(p, i + k));
    area += b.clone().sub(a).cross(c.clone().sub(a)).y / 2;
    const middle = groundRise((a.x + b.x + c.x) / 3, (a.z + b.z + c.z) / 3);
    assert.ok(Math.abs(middle - (height(i) + height(i + 1) + height(i + 2)) / 3) < .01);
  }
  assert.ok(Math.abs(area - 720) < .01);
  const level = new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2);
  assert.equal(drape(level), level, 'level ground keeps its triangles');
});

test('a building stands level on the slope', () => {
  const hostel = CONTEXT.find((b) => b.id === '5j'), corners = [[221, -192], [239, -192], [239, -166], [221, -166]];
  assert.deepEqual([hostel.x, hostel.z], [230, -179]);
  const walls = corners.flatMap(([x, z]) => [x, 0, z]);
  standLevel(walls, corners);
  const lowest = Math.min(...corners.map(([x, z]) => groundRise(x, z)));
  for (let i = 0; i < walls.length; i += 3) assert.ok(Math.abs(walls[i + 1] + groundRise(walls[i], walls[i + 2]) - lowest) < 1e-6);
});

test('the tall hostel fills its footprint and stops the walker', () => {
  const scene = new THREE.Scene();
  buildSouthHostel(scene, { paint: {}, concrete: {} }, pickQuality({ override: 'low' }));
  const [slab, tower] = ['5b', '5m'].map((id) => CONTEXT.find((b) => b.id === id));
  const size = new THREE.Box3().setFromObject(scene.getObjectByName('south-hostel-walls'));
  assert.ok(size.min.x > slab.x - slab.w / 2 - .5 && size.max.x < slab.x + slab.w / 2 + .5);
  assert.ok(size.min.z > slab.z - slab.d / 2 - 1 && size.max.z < tower.z + tower.d / 2 + 1.5, 'only the canopy over the door stands out');
  assert.ok(tower.h > slab.h && size.max.y > tower.h, 'the stair tower rises above the roof');
  for (const [from, to] of [[13, 36], [49, 88]]) {
    const wall = strips('PsB|P', from, to);
    assert.ok(wall[0].from > from && wall.at(-1).to < to);
    for (let i = 1; i < wall.length; i++) assert.ok(wall[i].from > wall[i - 1].to, 'a column stands between two strips');
  }
  const p = { x: 42, z: -140 };
  move(p, 0, -40, .35, { circles: [], boxes: [], obbs: CONTEXT.map(contextObb), arcs: [], kerbs: [] });
  assert.ok(p.z > tower.z + tower.d / 2, `stopped at ${p.z}`);
});

test('the path to the Noyyal door is clear and its steps lead up to it', () => {
  const scene = new THREE.Scene(), obbs = [], kerbs = [], { trunks, palms, trees } = planSite(pickQuality({ override: 'high' }));
  buildNoyyal(scene, { paint: {}, concrete: {} }, pickQuality({ override: 'low' }), obbs, kerbs);
  const world = { circles: trunks, boxes: [], obbs: [...obbs, ...CONTEXT.map(contextObb)], arcs: [], kerbs }, { door, front, court, bed } = NOYYAL;
  const p = { x: 41.1, z: -116 };
  for (const [x, z] of [[41.1, -153.4], [door, front + 2]]) {
    move(p, x - p.x, z - p.z, .35, world);
    assert.ok(Math.hypot(p.x - x, p.z - z) < .01, `stopped at ${p.x.toFixed(1)},${p.z.toFixed(1)}`);
  }
  assert.deepEqual([2, 1.45, 1.1, .8].map((out) => hostelStepHeight(door, front + out)), [0, .1, .2, .3]);
  move(p, 0, -6, .35, world);
  assert.ok(p.z > front && p.z < front + .5, `stopped at ${p.z}`);
  for (const t of [...palms, ...trees, ...trunks]) assert.ok(t.hidden || !inNoyyalCourt(t.x, t.z, .4), `tree on the paving at ${t.x},${t.z}`);
  for (const [x, z] of bed.points) assert.ok(x > court.x0 && x < court.x1 && z > court.z0 && z < court.z1);
  assert.equal(noyyalSand(NOYYAL.yard.x0 - 1, -140), 0);
  assert.equal(noyyalSand(30, -140), 1);
});

test('picking and labels follow the bent ground', () => {
  const camera = new THREE.PerspectiveCamera(55, 1, .5, 4000);
  camera.position.set(246, 30, -120);
  camera.lookAt(260, 0, -215);
  camera.updateMatrixWorld();
  const spot = new THREE.Vector3(260, 0, -215), seen = projectOnGround(spot.clone(), camera);
  const ray = new THREE.Raycaster(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  ray.setFromCamera(seen, camera);
  const hit = hitOnGround(ray, camera, () => ray.ray.intersectPlane(ground, new THREE.Vector3()));
  assert.ok(hit.distanceTo(spot) < .3, `off by ${hit.distanceTo(spot)}`);
});

test('the hostel road is clear to walk and its walls stop the walker', () => {
  const scene = new THREE.Scene(), obbs = [], kerbs = [];
  buildHostelRoad(scene, { paint: {}, concrete: {} }, pickQuality({ override: 'low' }), obbs, kerbs);
  const grainMaterials = ['hostel-road', 'hostel-road-screen'].map((name) => scene.getObjectByName(name).material);
  const grainShaders = grainMaterials.map((material) => {
    const shader = { uniforms: {}, vertexShader: '', fragmentShader: '#include <map_fragment>' };
    material.onBeforeCompile(shader);
    return shader;
  });
  assert.equal(grainMaterials[0].customProgramCacheKey(), grainMaterials[1].customProgramCacheKey());
  assert.equal(grainShaders[0].fragmentShader, grainShaders[1].fragmentShader);
  assert.deepEqual(grainShaders.map((s) => s.uniforms.uGrainContrast.value), [2, 2.4]);
  const world = { circles: [], boxes: [], obbs: [...obbs, ...CONTEXT.map(contextObb)], arcs: [], kerbs };
  const { from, to } = HOSTEL_ROAD, walker = hostelRoadPoint(from, 0), top = hostelRoadPoint(to, 0);
  move(walker, top.x - walker.x, top.z - walker.z, .35, world);
  assert.ok(Math.hypot(walker.x - top.x, walker.z - top.z) < .01, 'nothing stands on the road');
  for (const side of [-9, 9]) {
    const start = hostelRoadPoint(60, 0), goal = hostelRoadPoint(60, side), p = { ...start };
    move(p, goal.x - start.x, goal.z - start.z, .35, world, .25, { minY: 1, maxY: 2.7 });
    const { w } = hostelRoadLocal(p.x, p.z);
    assert.ok(w > -4.1 && w < HOSTEL_ROAD.wall.side, `stopped at ${w}`);
  }
  const p = hostelRoadPoint(43, 2), back = hostelRoadLocal(p.x, p.z);
  assert.ok(Math.abs(back.s - 43) < 1e-9 && Math.abs(back.w - 2) < 1e-9);
});

test('no seeded plant grows on the hostel road or inside its walls', () => {
  for (const tier of ['low', 'mid', 'high']) {
    const site = planSite(pickQuality({ override: tier }));
    for (const name of ['palms', 'trees', 'shrubs', 'flowers', 'grass']) {
      assert.equal(site[name].filter((p) => !p.hidden && besideHostelRoad(p.x, p.z)).length, 0, `${tier} ${name}`);
    }
  }
});

test('the pylon stands on the grass and tall bushes grow from the ground behind the wall', () => {
  const { x, z, half } = HOSTEL_ROAD.pylon;
  for (let turn = 0; turn < 4; turn++) {
    const a = Math.PI / 4 + turn * Math.PI / 2 - .5, r = half * Math.SQRT2;
    const foot = [x + r * Math.cos(a), z + r * Math.sin(a)];
    assert.ok(!onRoad(...foot, .5), `foot at ${foot}`);
    assert.ok(hostelRoadLocal(...foot).w > HOSTEL_ROAD.wall.side + .5, 'behind the wall');
  }
  const bushes = planSite(pickQuality({ override: 'high' })).courtPlants.shrubs.filter((p) => {
    const { s, w } = hostelRoadLocal(p.x, p.z);
    return s > 50 && s < 72 && w > 7 && w < 11;
  });
  assert.ok(bushes.length >= 4);
  for (const p of bushes) {
    assert.ok(!p.y, 'a bush hangs in the air');
    assert.ok(1.05 * p.s > HOSTEL_ROAD.wall.height, 'a bush is hidden by the wall');
  }
});

test('the shadow of a walker on the slope starts at the feet', () => {
  const sunDir = new THREE.Vector3(-.925, .174, .337).normalize(), feet = hostelRoadPoint(75, 0);
  const walker = new THREE.Group().add(new THREE.Mesh(new THREE.BoxGeometry(.4, 1.7, .4), new THREE.MeshStandardMaterial()));
  let height;
  const renderer = {
    shadowMap: {}, getRenderTarget: () => null, getClearAlpha: () => 1, getClearColor: () => {},
    setRenderTarget() {}, setClearColor() {}, clear() {}, render(_, eye) { height = eye.position.y; },
  };
  createMovingShadow(new THREE.Scene(), new THREE.DirectionalLight(), sunDir).update(renderer, [walker], feet, 0);
  assert.ok(Math.abs(groundRise(feet.x + sunDir.x * 20, feet.z + sunDir.z * 20) - groundRise(feet.x, feet.z)) > .2, 'the eye must stand on other ground');
  assert.ok(Math.abs(height - (.9 + 20 * sunDir.y + groundRise(feet.x, feet.z))) < 1e-6);
});

// The brick hostel and the road in front of it, with every collider they add.
function slopeFoot() {
  const scene = new THREE.Scene(), tex = { paint: {}, concrete: {} }, q = pickQuality({ override: 'low' }), block = [], road = [], kerbs = [];
  buildBrickHostel(scene, tex, q, block, kerbs);
  const cars = parkCars(scene, BRICK_CARS, rng(6141), { y: .03 });
  buildSlopeFoot(scene, q, road);
  const benches = SLOPE_BENCHES.map((b) => ({ ...b, hu: 1.05, hv: .27, ux: 1, uz: 0 }));
  const world = { circles: SLOPE_TREES, boxes: [], obbs: [...CONTEXT.map(contextObb), ...block, ...cars, ...road, ...benches], arcs: [], kerbs };
  return { scene, world, block, cars, road, benches };
}

test('the brick hostel fills its footprint and stops the walker', () => {
  const { scene, world } = slopeFoot(), plot = CONTEXT.find((b) => b.id === '5k');
  const [west, east, north, south] = [plot.x - plot.w / 2, plot.x + plot.w / 2, plot.z - plot.d / 2, plot.z + plot.d / 2];
  const walls = new THREE.Box3().setFromObject(scene.getObjectByName('brick-hostel-walls'));
  assert.ok(walls.min.x > west - .2 && walls.max.x < east + .2 && walls.min.z > north - .2);
  assert.ok(walls.max.z < lowRoadZ(125) - 4, 'the porch stops short of the road');
  assert.ok(walls.max.y > plot.h && new THREE.Box3().setFromObject(scene.getObjectByName('brick-hostel-brick')).max.y > 13);
  // Where the walker starts, and how far north the hedge, steps, a column, the fence and a car let them get.
  for (const [what, x, from, limit] of [['hedge', 107, -122, south + .8], ['column', 120, -118, -121], ['fence', 164, -126], ['car', 137.5, -119.6, -124]]) {
    const p = { x, z: from };
    move(p, 0, -25, .35, world);
    // The fence runs aslant, so the walker slides along it and stays on its near side.
    const [[x0, z0], [x1, z1]] = FENCE;
    if (what === 'fence') assert.ok((p.x - x0) * (z0 - z1) + (p.z - z0) * (x1 - x0) > 0, `through the fence to ${p.x}, ${p.z}`);
    else assert.ok(p.z > limit, `${what} stopped the walker at ${p.z}`);
  }
});

test('the walker climbs the brick hostel steps and its ramp to the doors', () => {
  const { world } = slopeFoot(), { front, back, top } = PORCH_STEPS;
  const p = { x: 123.5, z: front + .5 };
  move(p, 0, -20, .35, world);
  assert.ok(p.z < back + .5 && Math.abs(hostelStepHeight(p.x, p.z) - top) < 1e-9, `stopped at ${p.z}`);
  const middle = (PORCH_RAMP.back + PORCH_RAMP.front) / 2, r = { x: PORCH_RAMP.west - .5, z: middle };
  move(r, 10, 0, .35, world);
  assert.ok(r.x > PORCH_RAMP.east && Math.abs(r.z - middle) < .4, `stopped at ${r.x}, ${r.z}`);
  let last = 0;
  for (let x = PORCH_RAMP.west; x < PORCH_RAMP.east; x += .25) {
    const y = hostelStepHeight(x, middle);
    assert.ok(y >= last && y - last < .05);
    last = y;
  }
});

test('the lower road stays clear and everything planted stands off it', () => {
  const { world, block, cars, road, benches } = slopeFoot();
  const p = { x: 238, z: lowRoadZ(238) };
  while (p.x > 92) {
    const x = Math.max(92, p.x - 2), before = p.x;
    move(p, x - p.x, lowRoadZ(x) - p.z, .35, world);
    assert.ok(p.x < before - .5 && Math.abs(p.z - lowRoadZ(p.x)) < .3, `held up at ${p.x}, ${p.z}`);
  }
  for (const o of [...block, ...cars, ...road, ...benches]) {
    const reach = Math.abs(o.hu * o.uz) + Math.abs(o.hv * o.ux);
    assert.ok(Math.abs(o.z - lowRoadZ(o.x)) - reach > 4, `something stands on the road at ${o.x}, ${o.z}`);
  }
  for (const t of SLOPE_TREES) assert.ok(t.z - lowRoadZ(t.x) - t.r > 4);
});

test('no seeded plant stands on the ground in front of the brick hostel', () => {
  const layout = planSite(pickQuality({ override: 'high' }));
  for (const list of [layout.palms, layout.trees, layout.trunks, layout.shrubs, layout.flowers, layout.grass]) {
    for (const p of list) assert.ok(p.hidden || !onSlopeFoot(p.x, p.z), `${p.x}, ${p.z}`);
  }
  assert.ok(SLOPE_TREES.every((t) => layout.courtPlants.trees.includes(t)));
});

function lakeRoadWorld(tier) {
  const q = pickQuality({ override: tier }), scene = new THREE.Scene(), obbs = [], kerbs = [], layout = planSite(q);
  plantLakeRoad(layout);
  buildHostelRoad(scene, { paint: {}, concrete: {} }, q, obbs, kerbs);
  const own = [];
  buildLakeRoad(scene, { paint: {}, concrete: {} }, q, own, kerbs);
  return { layout, own, world: { circles: layout.trunks, boxes: [], obbs: [...obbs, ...own, ...CONTEXT.map(contextObb)], arcs: [], kerbs } };
}
// The walker's line: the lane beside the parked row, then the middle of the track.
const lakeLane = (s) => lakeRoadPoint(s, lakeRoadPoint(s).x < LAKE_ROAD.ramp[0] ? 0 : -1);
const lakeSpan = (p, lift = 0) => ({ minY: floorAt(p.x, p.z) + lift, maxY: floorAt(p.x, p.z) + STANDING_HEIGHT });

test('the lake road walks from the slope top to the west bank without a block or a step', () => {
  const { world } = lakeRoadWorld('high'), walker = lakeLane(0), drawn = (p) => floorAt(p.x, p.z) + groundRise(p.x, p.z);
  let height = drawn(walker);
  for (let s = .5; s <= LAKE_ROAD_LENGTH; s += .5) {
    const next = lakeLane(s);
    move(walker, next.x - walker.x, next.z - walker.z, .35, world, .25, lakeSpan(walker));
    assert.ok(Math.hypot(walker.x - next.x, walker.z - next.z) < .01, `blocked at ${s} m`);
    assert.ok(Math.abs(drawn(walker) - height) < .12, `step of ${drawn(walker) - height} at ${s} m`);
    height = drawn(walker);
  }
  assert.ok(lakeRoadHeight(100, -227.5) > 3, 'a causeway over the low ground');
  assert.equal(floorAt(100, -227.5), lakeRoadHeight(100, -227.5));
});

test('the lake road walls hold a walker on the deck and keep one out from below', () => {
  const { world } = lakeRoadWorld('mid'), { half } = LAKE_ROAD;
  for (const x of [160, 130, 100, 60, 45]) {
    let s = 0;
    while (lakeRoadPoint(s).x > x) s += .25;
    for (const w of [-12, 9]) {
      const from = lakeLane(s), to = lakeRoadPoint(s, w), p = { ...from };
      move(p, to.x - from.x, to.z - from.z, .35, world, .25, lakeSpan(from, 1));
      assert.ok(onLakeRoad(p.x, p.z), `jumped off at x ${x} toward ${w}`);
    }
    for (const w of [half + 4, -half - 8]) {
      const from = lakeRoadPoint(s, w), to = lakeRoadPoint(s, 0), p = { ...from };
      move(p, to.x - from.x, to.z - from.z, .35, world, .25, { minY: 1, maxY: STANDING_HEIGHT });
      assert.ok(!onLakeRoad(p.x, p.z), `stepped up at x ${x} from ${w}`);
    }
  }
});

test('the lake road lane is free of trunks, bikes and buildings, clear of the pond and hostels', () => {
  const { own, world } = lakeRoadWorld('high'), { half, track, ramp: [foot] } = LAKE_ROAD;
  const buildings = { circles: [], boxes: [], obbs: CONTEXT.map(contextObb), arcs: [] };
  for (let s = 0; s <= LAKE_ROAD_LENGTH; s += .5) {
    const west = lakeRoadPoint(s).x < foot, edge = west ? track : half;
    for (const w of [-edge, 0, edge]) {
      const p = lakeRoadPoint(s, w);
      assert.ok(!inPond(p.x, p.z), `wet at ${s} m`);
      const clear = resolve(p, .5, buildings);
      assert.ok(Math.hypot(clear.x - p.x, clear.z - p.z) < 1e-6, `in a building at ${s} m`);
    }
    for (const w of west ? [-1.4, 0, 1.4] : [-half + .4, -1, .8]) {
      const p = lakeRoadPoint(s, w), free = resolve(p, .35, world);
      assert.ok(Math.hypot(free.x - p.x, free.z - p.z) < 1e-6, `something on the lane at ${s} m, ${w}`);
    }
  }
  const bikes = own.filter((o) => onLakeRoad(o.x, o.z));
  assert.ok(bikes.length >= 45 && bikes.length <= 60, `${bikes.length} bikes`);
  for (const o of bikes) assert.ok(Math.abs(o.maxY - lakeRoadHeight(o.x, o.z)) < 2 && groundRise(o.x, o.z) === -DROP, 'bikes stand on the deck over flat ground');
  const thinned = lakeRoadWorld('low').own.filter((o) => onLakeRoad(o.x, o.z)).length;
  assert.ok(thinned < bikes.length * .75, `low tier keeps ${thinned}`);
});

test('seeded plants give way to the lake road on every tier', () => {
  for (const tier of ['low', 'mid', 'high']) {
    const { layout } = lakeRoadWorld(tier);
    for (const name of ['palms', 'trees', 'shrubs', 'flowers', 'grass']) {
      assert.equal(layout[name].filter((p) => !p.hidden && onLakeRoad(p.x, p.z, .5)).length, 0, `${tier} ${name}`);
    }
    assert.equal(layout.trunks.filter((t) => onLakeRoad(t.x, t.z, t.r)).length, 0, `${tier} trunks`);
  }
});

test('walking and riding cross the top of the slope without a fall or a stop', () => {
  class Walker extends WalkControls { bind() {} }
  const { world } = lakeRoadWorld('mid');
  const at = (x) => { let s = 0; while (lakeRoadPoint(s).x > x) s += .25; return lakeRoadPoint(s, -1); };
  const start = at(186), end = at(160), yaw = Math.atan2(start.x - end.x, start.z - end.z);
  for (const riding of [false, true]) {
    const camera = new PerspectiveCamera();
    camera.position.set(start.x, 1.65 + floorAt(start.x, start.z), start.z);
    const walker = new Walker(camera, null, world, { stick: { classList: { remove() {} } } });
    walker.enable();
    walker.yaw = yaw;
    if (riding) {
      walker.bicycle = fakeBicycle();
      assert.equal(walker.toggleRide(), true);
    }
    walker.held.add('f');
    let drawn = walker.ground + groundRise(walker.pos.x, walker.pos.z);
    for (let i = 0; i < 900 && walker.pos.x > end.x; i++) {
      walker.update(1 / 60);
      assert.equal(walker.flight, null, `${riding ? 'ride' : 'walk'} left the deck at x ${walker.pos.x}`);
      const now = walker.ground + groundRise(walker.pos.x, walker.pos.z);
      assert.ok(Math.abs(now - drawn) < .05, `${riding ? 'ride' : 'walk'} jumped at x ${walker.pos.x}`);
      drawn = now;
    }
    assert.ok(walker.pos.x <= end.x, `${riding ? 'ride' : 'walk'} stopped at x ${walker.pos.x}`);
    assert.ok(Math.abs(walker.ground - floorAt(walker.pos.x, walker.pos.z)) < .05);
  }
});

// Last, because it changes the shared shader text.
test('the sky light bake keeps its flat box', () => {
  bendGround();
  assert.match(THREE.ShaderChunk.project_vertex, /groundRise/);
  assert.match(THREE.ShaderChunk.cube_vert, /gl_Position = projectionMatrix \* mvPosition/);
  assert.doesNotMatch(THREE.ShaderChunk.cube_vert, /project_vertex|groundRise/);
});

test('the star garden paths are open and stay off the ring road', () => {
  const { trunks } = planSite(pickQuality({ override: 'high' }));
  for (const t of trunks) assert.ok(!onStar(t.x, t.z, .3) || gardenHeight(t.x, t.z) > 0, `trunk on the paving at ${t.x.toFixed(1)},${t.z.toFixed(1)}`);
  for (const [x, z] of STAR) assert.ok(!onRoad(x, z, -.05) && !inFoodSite(x, z), `paving at ${x},${z} meets a road or a kiosk`);
  // The round island splits the way in from the road, with a path on both sides.
  for (const [x, z] of [[-107, 74], [-126, 63], [-126, 50], [-133, 37], [-131, 18], [-155, 50], [-174, 18]]) {
    assert.ok(onStar(x, z), `no paving at ${x},${z}`);
    assert.equal(floorAt(x, z), 0);
  }
});

test('the star garden lawns rise from their kerbs and carry the walker', () => {
  for (const bed of BEDS) {
    const [x, z] = bed.points[0], xs = bed.points.map((p) => p[0]), zs = bed.points.map((p) => p[1]);
    let top = 0;
    for (let i = 0; i < 400; i++) {
      const px = Math.min(...xs) + (i % 20 + .5) / 20 * (Math.max(...xs) - Math.min(...xs)), pz = Math.min(...zs) + (Math.floor(i / 20) + .5) / 20 * (Math.max(...zs) - Math.min(...zs));
      if (!inside(bed.points, px, pz)) continue;
      const h = gardenHeight(px, pz);
      assert.ok(h >= BED_RIM && h <= BED_RIM + bed.rise);
      top = Math.max(top, h);
      assert.equal(floorAt(px, pz), h);
    }
    assert.ok(top > BED_RIM + bed.rise * .4, `${bed.id} is flat`);
    assert.ok(toEdge(bed.points, x, z) < 1e-9);
  }
});

test('the hedges of the star garden stop a walker', () => {
  const { obbs } = gardenColliders();
  const [a, b] = HEDGES[2], x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2;
  const stop = move({ x: x - 4, z }, 8, 0, .35, { circles: [], boxes: [], obbs });
  assert.ok(stop.x < x - HEDGE.half);
});

test('every tap of the wash trough can be used, standing clear of the steel', () => {
  const world = { circles: [], boxes: [], obbs: washColliders(), arcs: [], polygons: [] };
  for (const tap of WASH.taps) {
    const near = tapNear(washPoint(tap + .1, 1));
    assert.equal(near.tap, tap);
    const p = { ...near.stand };
    resolve(p, .35, world);
    assert.ok(Math.hypot(p.x - near.stand.x, p.z - near.stand.z) < 1e-6, 'the wash spot is free');
    // The walker faces -sin(yaw), -cos(yaw), which must point at the spout.
    const dx = near.spout.x - near.stand.x, dz = near.spout.z - near.stand.z, far = Math.hypot(dx, dz);
    assert.ok(Math.abs(-Math.sin(near.yaw) - dx / far) < 1e-6 && Math.abs(-Math.cos(near.yaw) - dz / far) < 1e-6);
    // The spout pours inside the trough, over its flat base.
    assert.ok(WASH.spout.out < WASH.trough.flat - .05 && Math.abs(tap) < WASH.trough.length / 2);
  }
  assert.equal(tapNear(washPoint(0, WASH.trough.depth + WASH_REACH + .1)), null);
  assert.equal(tapNear(washPoint(0, -.6)), null, 'nobody washes from behind the wall');
  assert.equal(tapNear(SPAWN.secFood), null);
});

test('the tap runs only while the hands are under it', () => {
  assert.deepEqual([washPose(0).flow, washPose(0).reach], [0, 0]);
  assert.deepEqual([washPose(WASH_SECONDS).flow, washPose(WASH_SECONDS).reach], [0, 0]);
  assert.deepEqual([washPose(2).flow, washPose(2).reach], [1, 1]);
  for (let t = 0; t <= WASH_SECONDS; t += .05) if (washPose(t).flow > 0) assert.ok(washPose(t).reach > .5, `t ${t}`);
});

test('the clock screen stays on its island, falls away from the north and leaves the spawn free', async () => {
  const { buildClock, screenTop, CLOCK, ISLAND_R, ARCHES, SCREEN } = await import('../src/clock.js');
  const had = globalThis.document, canvas = new Proxy({}, { get: (o, key) => o[key] ?? (() => {}), set: (o, key, value) => { o[key] = value; return true; } });
  globalThis.document = { createElement: () => ({ getContext: () => canvas }) };
  const skin = new THREE.Texture();
  try {
    for (const tier of ['low', 'high']) {
      const clock = buildClock({ concrete: { map: skin, bump: skin } }, { tier });
      let meshes = 0, triangles = 0, reach = 0;
      clock.traverse((part) => {
        if (!part.isMesh) return;
        const { position } = part.geometry.attributes;
        meshes++;
        triangles += (part.geometry.index?.count ?? position.count) / 3;
        for (let i = 0; i < position.count; i++) reach = Math.max(reach, Math.hypot(position.getX(i), position.getZ(i)));
      });
      assert.ok(reach <= ISLAND_R + .001 && ISLAND_R <= 8, `${tier} reaches ${reach}`);
      assert.ok(meshes <= 6 && triangles < 60000, `${tier}: ${meshes} meshes, ${triangles} triangles`);
    }
  } finally {
    globalThis.document = had;
  }
  assert.ok(screenTop(0) > screenTop(-45) && screenTop(-45) > screenTop(-90) && screenTop(-90) > screenTop(-SCREEN.end));
  assert.ok(ARCHES.every((arch) => arch.at < 0 && arch.at > -60), 'the arches are on the north-west rim');
  const world = { circles: [{ x: CLOCK.x, z: CLOCK.z, r: ISLAND_R }], boxes: [], obbs: [], arcs: [], polygons: [] };
  const spawn = { x: SPAWN.clock.x, z: SPAWN.clock.z };
  resolve(spawn, .35, world);
  assert.deepEqual(spawn, { x: SPAWN.clock.x, z: SPAWN.clock.z });
  const stop = move({ x: CLOCK.x, z: CLOCK.z - 12 }, 0, 8, .35, world);
  assert.ok(CLOCK.z - stop.z >= ISLAND_R + .34);
});

// Runs `build` with a canvas that draws nothing.
function withCanvas(build) {
  const had = globalThis.document, blank = (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
  const known = { createImageData: blank, getImageData: (x, y, w, h) => blank(w, h), measureText: () => ({ width: 1 }), createLinearGradient: () => ({ addColorStop() {} }), createRadialGradient: () => ({ addColorStop() {} }) };
  globalThis.document = { createElement: () => ({ getContext: () => new Proxy(known, { get: (o, key) => o[key] ?? (() => {}), set: () => true }) }) };
  try {
    return build();
  } finally {
    globalThis.document = had;
  }
}

test('no lawn grows through the new paving', () => {
  const { apron, ramp } = NOYYAL;
  for (const [x, z] of [[60, 210], [70, 195], [-65, 173], [-10, 203], [(apron.x0 + apron.x1) / 2, (apron.z0 + apron.z1) / 2], [90, ramp.back - 2]]) assert.ok(blocked(x, z), `${x},${z}`);
});

test('the medical college stands clear of the front walk, the tower and the spawns, and stops a walker', async () => {
  const { MEDICAL, inMedical } = await import('../src/site.js');
  const { buildMedicalCollege, edges, solarRows, plantMedicalCollege, MEDICAL_PALMS } = await import('../src/medical-college.js');
  const shapes = [...MEDICAL.wings, MEDICAL.front.outline, MEDICAL.hall, MEDICAL.annex];
  for (const [x, z] of [...shapes.flat(), ...MEDICAL.court]) {
    assert.ok(x > 55.6 && z > 104 && z < BOUND.maxZ, `${x.toFixed(0)},${z.toFixed(0)}`);
    assert.ok(Math.hypot(x - AHS.x, z - AHS.z) > AHS.r + .6, 'clear of the tower');
  }
  for (const [name, s] of Object.entries(SPAWN)) assert.ok(!inMedical(s.x, s.z), name);
  for (const p of MEDICAL_PALMS) assert.ok(!inMedical(p.x, p.z), 'palm in a wall');
  const { obbs, circles } = withCanvas(() => buildMedicalCollege({ concrete: {}, paint: {} }, pickQuality({ override: 'low' })));
  for (const e of edges(MEDICAL.wings[0])) assert.ok(!inOutline((e.p[0] + e.q[0]) / 2 + e.nx * .1, (e.p[1] + e.q[1]) / 2 + e.nz * .1, MEDICAL.wings[0]), 'normals point out');
  const stop = move({ x: 60, z: 168 }, 40, 0, .35, { circles: [], boxes: [], obbs, arcs: [] });
  assert.ok(!inMedical(stop.x, stop.z) && stop.x < 90, `stopped at ${stop.x}`);
  // Round the end of the curved front and at the doors, the way in to the round core is shut.
  const world = { circles, boxes: [], obbs, arcs: [] }, middle = MEDICAL.core;
  for (const [x, z] of [[60.6, 212.1], [79.9, 217.1], [79.9, 200], [70, 206], [73, 200]]) {
    const p = move({ x, z }, middle.x - x, middle.z - z, .35, world);
    assert.ok(Math.hypot(p.x - middle.x, p.z - middle.z) > middle.r, `from ${x},${z} to ${p.x},${p.z}`);
  }
  // The doors are reached straight from the front walk.
  const walk = move({ x: 57, z: (MEDICAL.door.z0 + MEDICAL.door.z1) / 2 }, MEDICAL.door.x - 58.5, 0, .35, { circles: MEDICAL_PALMS, boxes: [], obbs, arcs: [] });
  assert.ok(walk.x > MEDICAL.door.x - 2);
  for (const { a, b } of solarRows()) for (const p of [a, b]) assert.ok(shapes.some((s) => inOutline(p[0], p[1], s)), 'panel off the roof');
  const layout = planSite(pickQuality({ override: 'high' })), seeded = layout.trees.length;
  plantMedicalCollege(layout);
  assert.equal(layout.trees.length, seeded, 'seeded planting keeps its list');
  for (const p of layout.trees) if (!p.hidden) assert.ok(!inMedical(p.x, p.z));
});

// Metres out from the tower's middle and to the right of someone facing its west door.
const atLibrary = (r, s) => {
  const a = -100 * Math.PI / 180;
  return { x: AHS.x + Math.sin(a) * r + Math.cos(a) * s, z: AHS.z + Math.cos(a) * r - Math.sin(a) * s };
};

test('the west entrance of the tower stops a walker everywhere but the steps and ramp to the door', async () => {
  const { entranceColliders, towerWall } = await import('../src/ahs.js');
  const world = { circles: [], boxes: [], obbs: entranceColliders(), arcs: [towerWall()] };
  // How far short of `r` metres a walker coming straight in at `s` stops.
  const short = (s, r) => {
    const from = atLibrary(34, s), to = atLibrary(r, s);
    const end = move({ ...from }, to.x - from.x, to.z - from.z, .35, world);
    return Math.hypot(end.x - to.x, end.z - to.z);
  };
  assert.ok(short(3.5, 21.4) < .05, 'up the ramp to the doors');
  assert.ok(short(1.2, 21.4) < .05, 'up the round steps to the doors');
  assert.ok(short(3.5, 19.5) > 1, 'doors');
  assert.ok(short(-.3, 22) > 1, 'column');
  assert.ok(short(-5, 24) > 3, 'stairs');
  assert.ok(short(6.8, 23) > .3, 'slanted wall');
  assert.ok(short(10, 26) > 2 && short(-10, 26) > 2, 'boards');
  assert.ok(short(14, 15) > 3 && short(-14, 15) > 3, 'tower wall');
  const height = (r, s) => floorAt(atLibrary(r, s).x, atLibrary(r, s).z);
  assert.equal(height(28, 3.5), 0);
  assert.ok(height(25.4, 3.5) > .1 && height(25.4, 3.5) < .35, 'the ramp climbs');
  for (const [r, y] of [[25, .15], [24.6, .3], [23.9, .45]]) assert.ok(Math.abs(height(r, 1) - y) < 1e-9, `step at ${r}`);
  assert.ok(Math.abs(height(21.5, 3.5) - .45) < 1e-9);
});

test('a walker goes from the front road through the arcade to the library door', async () => {
  const { entranceColliders, towerWall } = await import('../src/ahs.js');
  const { TOWER_TREES } = await import('../src/medical-college.js');
  const { world } = frontWalk();
  const all = { circles: TOWER_TREES, boxes: [], obbs: [...world.obbs, ...entranceColliders()], arcs: [towerWall()] };
  const from = atLibrary(44, 3.5), to = atLibrary(21.4, 3.5);
  assert.ok(from.x < FRONT_WALK.road.to && from.x < 48, 'starts on the road');
  const end = move({ ...from }, to.x - from.x, to.z - from.z, .35, all);
  assert.ok(Math.hypot(end.x - to.x, end.z - to.z) < .05, `stopped at ${end.x}, ${end.z}`);
});

test('the library entrance stays behind the arcade and clear of the medical college and planting', async () => {
  const { buildAhs, atTowerDoor } = await import('../src/ahs.js');
  const { plantMedicalCollege } = await import('../src/medical-college.js');
  const { inMedical } = await import('../src/site.js');
  const scene = new THREE.Scene(), untextured = { map: null, bump: null };
  withCanvas(() => buildAhs(scene, { concrete: untextured, paint: untextured }, pickQuality({ override: 'high' })));
  for (const name of ['ahs-entrance', 'ahs-approach', 'ahs-doors', 'ahs-rail-glass', 'ahs-steel', 'ahs-signs']) {
    const part = scene.getObjectByName(name), at = part.geometry.attributes.position, v = new THREE.Vector3();
    part.updateWorldMatrix(true, false);
    for (let i = 0; i < at.count; i++) {
      v.fromBufferAttribute(at, i).applyMatrix4(part.matrixWorld);
      assert.ok(v.x > 55.75 && !inMedical(v.x, v.z), `${name} at ${v.x.toFixed(2)}, ${v.z.toFixed(2)}`);
    }
  }
  const layout = planSite(pickQuality({ override: 'high' }));
  plantMedicalCollege(layout);
  for (const list of [layout.palms, layout.trees, layout.shrubs, layout.flowers, layout.grass]) for (const p of list) assert.ok(p.hidden || !atTowerDoor(p.x, p.z));
  assert.ok(!atTowerDoor(AHS.x, AHS.z - 24), 'the north side has its planting again');
});

const frontWalk = () => {
  const scene = new THREE.Scene(), obbs = [], untextured = { map: null, bump: null };
  buildFrontWalk(scene, { concrete: untextured, paint: untextured }, pickQuality({ override: 'high' }), obbs, []);
  return { scene, world: { circles: [], boxes: [], obbs } };
};

test('the covered walk is clear from end to end and across its crossing', () => {
  const { world } = frontWalk(), middle = (FRONT_WALK.west + FRONT_WALK.east) / 2;
  const along = move({ x: middle, z: FRONT_WALK.from - 2 }, 0, FRONT_WALK.to - FRONT_WALK.from + 4, .35, world);
  assert.ok(Math.abs(along.x - middle) < .01 && along.z > FRONT_WALK.to + 1.9);
  assert.equal(floorAt(middle, 140), FRONT_WALK.lift);
  const gap = (FRONT_WALK.crossing[0] + FRONT_WALK.crossing[1]) / 2;
  assert.equal(floorAt(middle, gap), 0);
  assert.ok(move({ x: middle, z: gap }, 10, 0, .35, world).x > middle + 9.9);
  // The steel post and the speed board at the crossing are solid.
  for (const z of [gap, FRONT_WALK.crossing[0] + .4]) assert.ok(move({ x: 27, z }, 6, 0, .35, world).x < 31, `z ${z}`);
  // The way from the road to the medical college door passes the arcade.
  assert.ok(move({ x: 46, z: (FRONT_WALK.arcade.door[0] + FRONT_WALK.arcade.door[1]) / 2 }, 12, 0, .35, world).x > 57.9);
});

test('the balustrades and columns of the front walk stop a walker', () => {
  const { world } = frontWalk();
  for (const z of [135, 140, 190]) {
    assert.ok(move({ x: 34.25, z }, 8, 0, .35, world).x < FRONT_WALK.east - .5, `east at ${z}`);
    assert.ok(move({ x: 46, z }, 10, 0, .35, world).x < FRONT_WALK.arcade.west - .3, `arcade at ${z}`);
  }
});

test('the front walk stays in its strip with no seeded planting in it', () => {
  const box = new THREE.Box3().setFromObject(frontWalk().scene);
  assert.ok(box.min.x >= 28 && box.max.x < 57 && box.min.z > 104 && box.max.z < 227, JSON.stringify(box));
  const site = planSite(pickQuality({ override: 'high' }));
  for (const list of [site.palms, site.trees, site.shrubs, site.flowers]) for (const p of list) assert.ok(p.hidden || !onFrontStrip(p.x, p.z), `${p.x.toFixed(1)},${p.z.toFixed(1)}`);
});

test('the west half of the brick block has three narrow windows and then two wide ones', () => {
  const widths = WEST_WINDOWS.map((w) => w.to - w.from);
  assert.deepEqual(widths.map((w) => w > 3.5), [false, false, false, true, true]);
  const plot = CONTEXT.find((b) => b.id === '5k');
  WEST_WINDOWS.forEach((w, i) => {
    assert.ok(w.from > (i ? WEST_WINDOWS[i - 1].to + 1 : plot.x - plot.w / 2 + .5), 'a brick pier stands before each window');
    assert.ok(w.to < PORCH_STEPS.west);
  });
});

test('the ground before the SHIFT door is open and its steps stop the walker', () => {
  const { world, cars } = slopeFoot(), plot = CONTEXT.find((b) => b.id === '5k'), south = plot.z + plot.d / 2;
  for (const car of cars) assert.ok(car.x > PORCH_STEPS.east, `a car stands west of the porch at ${car.x}`);
  const p = { x: SHIFT_DOOR, z: -121 };
  move(p, 0, -20, .35, world);
  assert.ok(p.z > south + 1.2 && p.z < south + 2, `stopped at ${p.z}`);
});

test('the SHIFT signs and door stay on the front of the brick block', () => {
  const { scene } = slopeFoot(), plot = CONTEXT.find((b) => b.id === '5k'), south = plot.z + plot.d / 2;
  for (const name of ['shift-signs', 'shift-fascia', 'door-stone']) {
    const at = new THREE.Box3().setFromObject(scene.getObjectByName(`brick-hostel-${name}`));
    assert.ok(at.min.x > plot.x - plot.w / 2 && at.max.x < plot.x + plot.w / 2, name);
    assert.ok(at.min.z > south - 2.2 && at.max.z < south + 2, `${name} reaches from ${at.min.z} to ${at.max.z}`);
  }
});

test('the gate beside the brick block leads over its ramp to the Noyyal door court', () => {
  const scene = new THREE.Scene(), obbs = [], kerbs = [], layout = planSite(pickQuality({ override: 'high' }));
  buildNoyyal(scene, { paint: {}, concrete: {} }, pickQuality({ override: 'low' }), obbs, kerbs);
  const trunks = layout.trunks.filter((t) => !onNoyyalWay(t.x, t.z, .6));
  const world = { circles: trunks, boxes: [], obbs: [...obbs, ...CONTEXT.map(contextObb)], arcs: [], kerbs };
  const p = { x: 90.6, z: -118 }, { front, door, ramp } = NOYYAL;
  for (const [x, z] of [[90.6, -132], [90, -141], [82, -151.2], [58, -151.2], [50, -152.5], [door, -152.5], [door, front + 2]]) {
    move(p, x - p.x, z - p.z, .35, world);
    assert.ok(Math.hypot(p.x - x, p.z - z) < .05, `stopped at ${p.x.toFixed(1)},${p.z.toFixed(1)} on the way to ${x},${z}`);
  }
  assert.deepEqual([ramp.front, -129.6, ramp.sill[0], -131.45, ramp.back].map((z) => +hostelStepHeight(90.6, z).toFixed(2)), [0, .09, .18, .09, 0]);
  for (const list of [layout.palms, layout.trees, layout.shrubs, layout.grass, layout.flowers]) {
    for (const t of list) assert.ok(t.hidden || !onNoyyalWay(t.x, t.z, .4), `plant on the way at ${t.x},${t.z}`);
  }
  // The closed leaf and the sheets beside the way stop the walker.
  for (const [from, dx, dz, held] of [[[89.1, -129], 0, -4, (q) => q.z > NOYYAL.gate.z], [[90.6, -134], 3, 0, (q) => q.x < 92]]) {
    const q = { x: from[0], z: from[1] };
    move(q, dx, dz, .35, world);
    assert.ok(held(q), `passed to ${q.x.toFixed(1)},${q.z.toFixed(1)}`);
  }
});

test('the Noyyal works stay in the yard, stop the walker and leave the hoarding open at both ends', () => {
  const scene = new THREE.Scene(), obbs = [];
  buildNoyyalWorks(scene, pickQuality({ override: 'low' }), obbs);
  const size = new THREE.Box3().setFromObject(scene), { x0, x1, z0, z1 } = NOYYAL.yard;
  assert.ok(size.min.x > x0 && size.max.x < x1 && size.min.z > z0 - .4 && size.max.z < z1, 'inside the yard');
  const world = { circles: [], boxes: [], obbs: [...obbs, ...CONTEXT.map(contextObb)], arcs: [], kerbs: [] };
  const stopped = { x: 22, z: -156 };
  move(stopped, 0, -4, .35, world);
  assert.ok(stopped.z > -157.6, 'the hoarding holds');
  for (const x of [14, 35]) {
    const q = { x, z: -156.5 };
    move(q, 0, -5, .35, world);
    assert.ok(Math.abs(q.z + 161.5) < .1, `closed at ${x}`);
  }
});

// The solar panels need a canvas, so only the low tier is built here.
function hospital() {
  const scene = new THREE.Scene(), polygons = [];
  buildHospital(scene, { paint: {}, concrete: {} }, pickQuality({ override: 'low' }), polygons);
  return { scene, world: { bound: BOUND, circles: [], boxes: SOUTH_LIMITS, obbs: CONTEXT.filter((b) => !b.gone).map(contextObb), arcs: [], polygons } };
}

test('the drive round the north of the hospital is clear and its walls stop the walker', () => {
  const { world } = hospital();
  for (const [x, z] of [[-102, 165], [-102, HOSPITAL.roadEnd], ...HOSPITAL.drive]) {
    const p = { x, z };
    resolve(p, .35, world);
    assert.ok(Math.hypot(p.x - x, p.z - z) < 1e-6 && inBound(x, z), `free at ${x} ${z}`);
  }
  // South into the central slab, and west into the east wings.
  assert.ok(move({ x: -90, z: 170 }, 0, 60, .35, world).z < 188);
  assert.ok(move({ x: 20, z: 258 }, -40, 0, .35, world).x > 4);
});

test('the hospital stays on its own ground and clears what is planted there', () => {
  const box = new THREE.Box3().setFromObject(hospital().scene);
  assert.ok(box.max.x < 14 && box.min.x > -206, `x ${box.min.x} to ${box.max.x}`);
  assert.ok(box.min.z > 168 && box.max.z < 332, `z ${box.min.z} to ${box.max.z}`);
  for (const tier of ['low', 'high']) {
    const site = planSite(pickQuality({ override: tier }));
    for (const list of [site.trees, site.palms, site.far, site.shrubs, site.grass, site.flowers]) {
      assert.ok(!list.some((p) => !p.hidden && inHospital(p.x, p.z)), 'nothing seeded grows through it');
    }
  }
  assert.ok(HOSPITAL.masses.every((m) => m.pts.every(([x, z]) => inHospital(x, z, .1))));
});

test('the model road stops at the hospital drive', () => {
  const road = ROADS.map(hospitalRoad).find((r) => r.a?.x === -102 && r.a.z === 102);
  assert.equal(road.b.z, HOSPITAL.roadEnd);
  assert.equal(ROADS.find((r) => r.a?.x === -102 && r.a.z === 102).b.z, 265, 'the planting still sees the old line');
});

test('the medical college porch covers a walkable drop-off on round columns', async () => {
  const { MEDICAL, inMedical, inOutline } = await import('../src/site.js');
  const { buildMedicalCollege, rounded, MEDICAL_PALMS } = await import('../src/medical-college.js');
  const { obbs, circles, group } = withCanvas(() => buildMedicalCollege({ concrete: {}, paint: {} }, pickQuality({ override: 'high' })));
  const world = { circles: [...circles, ...MEDICAL_PALMS], boxes: [], obbs, arcs: [] };
  const { porch, lawns, door } = MEDICAL;
  assert.ok(porch.under >= 7 && porch.x1 - porch.x0 >= 10);
  // From the arcade opening, under the porch, to the doors.
  for (const z of [209.5, 212, 213.5]) {
    const p = move({ x: 56, z }, door.x - 1 - 56, 0, .35, world);
    assert.ok(Math.hypot(p.x - door.x + 1, p.z - z) < .05, `stopped at ${p.x},${p.z}`);
  }
  for (const [x, z] of porch.columns) {
    const p = move({ x: x - 3, z }, 3, 0, .35, { circles, boxes: [], obbs: [], arcs: [] });
    assert.ok(Math.hypot(p.x - x, p.z - z) > porch.r, 'walked through a column');
  }
  const grass = lawns.map((pts) => rounded(pts, 3));
  for (const [x, z] of grass.flat()) assert.ok(x > 55.7 && (z < 208.5 || z > 215.5), `lawn in the way in at ${x},${z}`);
  // Each lawn's kerb stops a walker from the front walk, and most palms stand in the grass.
  for (const z of [198, 224]) assert.ok(move({ x: 56, z }, 6, 0, .35, world).x < 57, `walked over the lawn at ${z}`);
  assert.ok(MEDICAL_PALMS.filter((p) => grass.some((pts) => inOutline(p.x, p.z, pts))).length >= 7);
  for (const p of MEDICAL_PALMS) assert.ok(!inMedical(p.x, p.z) && porch.columns.every(([x, z]) => Math.hypot(p.x - x, p.z - z) > porch.r + p.r));
  // Nothing of the building hangs below head height between the columns.
  const trim = group.getObjectByName('medical-trim').geometry.attributes.position;
  for (let i = 0; i < trim.count; i++) {
    const x = trim.getX(i), y = trim.getY(i), z = trim.getZ(i);
    if (x > porch.x0 + 2 && x < porch.x1 - 4 && z > porch.z0 + 3 && z < porch.z1 - 3) assert.ok(y < .15 || y > porch.under, `${x},${y},${z} in the drop-off`);
  }
});

test('walk around the east hospital wing to the porch and back without opening the whole south edge', () => {
  const { world } = hospital();
  const path = [[44, 262], [11, 262], [11, 317], [-73, 317], [-73, 292], [-96, 292], [-96, 276]];
  for (const route of [path, [...path].reverse()]) {
    const p = { x: route[0][0], z: route[0][1] };
    for (const [x, z] of route.slice(1)) {
      move(p, x - p.x, z - p.z, .35, world);
      assert.ok(inBound(x, z) && Math.hypot(p.x - x, p.z - z) < .05, `stopped at ${p.x}, ${p.z}`);
    }
  }
  assert.ok(move({ x: 44, z: 260 }, 0, 20, .35, world).z < 264);
});

test('the hospital sign wall bulges over a porch the walker can cross to the hall', () => {
  const { scene, world } = hospital(), [west, middle, east] = HOSPITAL.bay.front;
  assert.ok(middle[1] > (west[1] + east[1]) / 2, 'bulges out');
  assert.ok(HOSPITAL.masses.filter((m) => /^s\d/.test(m.name)).every((m) => m.floors === 5), 'five storeys in front');
  const sign = new THREE.Box3().setFromObject(scene.getObjectByName('hospital-sign'));
  assert.ok(sign.min.y > HOSPITAL.bay.soffit && sign.max.y < HOSPITAL.bay.top, 'sign stays on its wall');
  const under = move({ x: -96, z: 290 }, 0, -30, .35, world);
  assert.ok(under.z > 274 && under.z < 278, `reached ${under.z}`);
  const { x, z, rz, drive } = HOSPITAL.lawn;
  const stop = move({ x, z: z + rz + drive / 2 }, 0, -drive, .35, world);
  assert.ok(stop.z > z + rz - 1 && stop.z < z + rz, 'the fence stops a walker beside the drive');
});

test('SCAD rows keep their collision footprints and the middle street open', async () => {
  const { buildScadRows } = await import('../src/scad-rows.js');
  const rows = CONTEXT.filter((b) => /^4[ns](\.|$)/.test(b.id));
  assert.equal(rows.length, 26);
  assert.ok(rows.every((b) => b.own && !b.gone));
  const obbs = rows.map(contextObb);
  const beds = buildScadRows(new THREE.Scene(), { paint: {}, concrete: {} }, pickQuality({ override: 'low' }));
  const world = { circles: [], boxes: [], obbs: [...obbs, ...beds], arcs: [] };
  const route = [[-130, -189], [-100, -185], [-70, -181], [-40, -177], [-15, -173]];
  for (const path of [route, [...route].reverse()]) {
    const p = { x: path[0][0], z: path[0][1] };
    for (const [x, z] of path.slice(1)) {
      move(p, x - p.x, z - p.z, .35, world);
      assert.ok(Math.hypot(p.x - x, p.z - z) < .1, `street blocked at ${p.x}, ${p.z}`);
    }
  }
  for (const b of rows.filter((entry) => !entry.id.includes('.'))) {
    const o = contextObb(b), p = { x: o.x - o.uz * (o.hv + 3), z: o.z + o.ux * (o.hv + 3) };
    move(p, o.uz * 5, -o.ux * 5, .35, world);
    assert.ok(Math.hypot(p.x - o.x, p.z - o.z) > o.hv, 'wall stops the walker');
  }
  for (const tier of ['low', 'high']) {
    const scene = new THREE.Scene(), at = new THREE.Matrix4();
    buildScadRows(scene, { paint: {}, concrete: {} }, pickQuality({ override: tier }));
    const triangles = scene.children.reduce((n, m) => n + (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3 * (m.isInstancedMesh ? m.count : 1), 0);
    assert.ok(scene.children.length <= 14 && triangles < (tier === 'low' ? 25000 : 80000), `${tier}: ${triangles}`);
    // Nothing solid stands where a walker can pass. The fold between two bays closes at the wall.
    const near = (x, z, y) => assert.ok(y > 3 || world.obbs.some((o) => Math.abs((x - o.x) * o.ux + (z - o.z) * o.uz) <= o.hu + .6 && Math.abs((z - o.z) * o.ux - (x - o.x) * o.uz) <= o.hv + .6), `${tier}: open to walkers at ${x}, ${y}, ${z}`);
    for (const m of scene.children.filter((entry) => entry.name.startsWith('scad-rows-'))) {
      const pos = m.geometry.attributes.position;
      if (m.isInstancedMesh) for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, at); near(at.elements[12], at.elements[14], at.elements[13]); }
      else for (let i = 0; i < pos.count; i++) near(pos.getX(i), pos.getZ(i), pos.getY(i));
    }
  }
});

test('the grey tower replaces its context block and its court bay stops a walker', async () => {
  const { buildGreyTower, TOWER, COURT_BAY } = await import('../src/grey-tower.js');
  const plot = CONTEXT.find((b) => b.id === '5i');
  assert.ok(plot.own);
  for (const tier of ['low', 'high']) {
    const scene = new THREE.Scene(), obbs = [contextObb(plot)];
    buildGreyTower(scene, { paint: {}, concrete: {} }, { tier }, obbs);
    const concrete = new THREE.Box3().setFromObject(scene.getObjectByName('grey-tower-concrete'));
    assert.ok(concrete.max.y >= TOWER.floor * TOWER.floors - .01);
    assert.ok(concrete.min.x >= TOWER.west - .3 && concrete.max.x <= TOWER.east + .3);
    const bay = new THREE.Box3().setFromObject(scene.getObjectByName('grey-tower-brick'));
    assert.ok(Math.abs(bay.max.z - COURT_BAY.south) < .01);
    const world = { circles: [], boxes: [], obbs, arcs: [], kerbs: [] };
    const p = { x: 205, z: -140 };
    move(p, 0, -10, .35, world);
    assert.ok(p.z > COURT_BAY.south, `walked into the bay at ${p.z}`);
    const along = { x: 190, z: -140 };
    move(along, 15, 0, .35, world);
    assert.ok(Math.abs(along.x - 205) < .05, 'court route stays open');
  }
});

test('grove benches and the house clear the road', async () => {
  const { GROVE_BENCHES } = await import('../src/bench-grove.js');
  const { GROVE_HOUSE } = await import('../src/paalaru-house.js');
  assert.ok(GROVE_BENCHES.length >= 14);
  for (let x = GROVE_HOUSE.x0; x <= GROVE_HOUSE.x1; x += 1) {
    for (let z = GROVE_HOUSE.z0; z <= GROVE_HOUSE.z1; z += 1) assert.ok(!onRoad(x, z, .2));
  }
  for (const b of GROVE_BENCHES) assert.ok(!onRoad(b.x, b.z, .5));
});

test('grove aisles and house gate remain walkable while walls stop the walker', async () => {
  const { buildBenchGrove, GROVE_BENCHES } = await import('../src/bench-grove.js');
  const old = globalThis.document;
  const context = new Proxy({}, { get: (o, k) => o[k] ?? (() => {}), set: (o, k, v) => { o[k] = v; return true; } });
  globalThis.document = { createElement: () => ({ getContext: () => context }) };
  try {
    const obbs = [], scene = new THREE.Scene();
    buildBenchGrove(scene, { concrete: {}, paint: {} }, pickQuality({ override: 'low' }), obbs);
    const world = { circles: [], boxes: [], obbs, arcs: [], kerbs: [] };
    const aisle = { x: 137.8, z: -107 };
    move(aisle, 0, 13, .3, world);
    assert.ok(aisle.z > -94.1, 'the lane beside the rows stays open');
    const between = { x: 137.8, z: -102.55 };
    move(between, -6.8, 0, .3, world);
    assert.ok(between.x < 131.1, 'a walker passes between two rows');
    const gate = { x: 122.2, z: -88 };
    move(gate, 0, -4, .3, world);
    assert.ok(gate.z < -91.9, 'the open gate allows entry');
    move(gate, 0, -8, .3, world);
    assert.ok(gate.z > -95.1, 'the house wall stops the walker');
    const fence = { x: 131, z: -100 };
    move(fence, -5, 0, .3, world);
    assert.ok(fence.x > 129.3, 'the fence stops the walker');
    const facing = GROVE_BENCHES.filter((b) => b.z > -106);
    assert.ok(facing.length > 14 && facing.every((b) => Math.abs(b.yaw) < .1), 'the rows face the shelter');
    assert.equal(obbs.filter((o) => o.seat).length, GROVE_BENCHES.length);
  } finally { globalThis.document = old; }
});

// The gate remains open and the visible booth, island and fence stop the walker.
test('petrol bunk buses are drivable and preserve access through the gate', async (t) => {
  const { buildBunk } = await import('../src/bunk.js');
  const scene = new THREE.Scene(), obbs = [];
  const start = parked.length, before = sets.length;
  t.after(() => { parked.splice(start); sets.splice(before); });
  buildBunk(scene, obbs, { tier: 'low' });
  const garage = createGarage(scene);
  assert.equal(parked.length - start, 2);
  for (const bus of parked.slice(start)) {
    assert.equal(garage.near({ x: bus.x, z: bus.z + 2 }), bus);
    const mount = garage.take(bus);
    assert.equal(scene.getObjectByName('bunk-coach').count, 1);
    mount.park();
    garage.leave(bus, { ...bus, y: 0 });
  }
  const world = { boxes: [], circles: [], obbs, arcs: [] };
  const p = { x: 105, z: -89 };
  for (const [x, z] of [[98, -89], [90, -89], [79, -89]]) {
    move(p, x - p.x, z - p.z, .35, world);
    assert.ok(Math.hypot(p.x-x,p.z-z) < .1, `gate route stopped at ${p.x}, ${p.z}`);
  }
  assert.ok(move({ x: 78, z: -92 }, -5, 0, .35, world).x > 75);
  assert.ok(move({ x: 83, z: -88 }, 0, -8, .35, world).z > -96);
  assert.ok(move({ x: 73, z: -75 }, 0, -10, .35, world).z > -82);
  assert.ok(move({ x: 75, z: -100 }, 0, -8, .35, world).z > -103);
  assert.ok(move({ x: 90, z: -89 }, 0, 6, .35, world).z < -85);
  assert.ok(move({ x: 77, z: -89 }, 0, 2, .35, world).z < -88);
  const road = move({ x: 110, z: -114 }, -50, 0, .35, world);
  assert.ok(road.x < 61, `road blocked at ${road.x}, ${road.z}`);
  assert.ok(scene.getObjectByName('bunk-roofs'));
});
