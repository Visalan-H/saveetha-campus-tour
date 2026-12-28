import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { campusRenderer } from './contact-shadows.js';
import { setupDaylight, capturePorch } from './daylight.js';
import { loadSurfacePhotos, applySurfacePhotos, photoSky } from './surface-photos.js';
import { LOOKS, LOOK_KEYS, applyLook, blankReflection, photographDay, restoreDay, savedDay } from './looks.js';
import { buildNightSky, interiorBulbs, createLightPool, createHeadlight } from './night.js';
import { buildSolai } from './solai.js';
import { captureParking } from './buses.js';
import { diningPoint } from './food-sites.js';
import { buildCampus } from './campus.js';
import { EDGE, fetchCampus, liveFiles, openCampus } from './campus-open.js';
import { captureCampus } from './campus-capture.js';
import { breathe, compileAhead, compileInLight, idle, likeScreen, uploadAhead } from './warm-up.js';
import { foliageDisturb } from './vegetation.js';
import { windTime } from './wind.js';
import { updateLawn, setBlades } from './lawn.js';
import { smoothShadows } from './soft-shadow.js';
import { updateNearby, setRange } from './nearby.js';
import { windowDepth } from './window-depth.js';
import { setupReport } from './report.js';
import { WalkControls, floorAt, STUN_DURATION } from './walk.js';
import { createWalkerAvatar } from './avatar.js';
import { createDropWalker } from './drop.js';
import { createBicycle } from './bicycle.js';
import { createDriftEffects } from './car-drift.js';
import { createDashCard } from './dash-card.js';
import { createGarage } from './vehicles.js';
import { createMovingShadow } from './moving-shadow.js';
import { buildAnimals } from './animals.js';
import { createStudents } from './students.js';
import { createSounds } from './sounds.js';
import { createCampusMap, nearestStand } from './map.js';
import { createOrders } from './canteen-orders.js';
import { createWashing } from './wash-area.js';
import { TOUR_STOPS, createGuidedTour } from './guided-tour.js';
import { benchLane } from './bench-works.js';
import { canStand } from './stand.js';
import { pickQuality, GraphicsGovernor, LEVELS, LEVEL_NAMES, levelSettings } from './quality.js';
import { Specks } from './specks.js';
import { YARD_LINK, BOUND, DOOR_ROUTE, SPAWN, BLOCK, DRIVE, drivePoint, COLLEGE_ENTRY, blockToWorld, worldToBlock, insideSeenFrom, interiorAt, ROADS, SIDE_ROAD, WALK, walkPoint, pavingRise } from './site.js';
import { move, resolve } from './collision.js';
import { bendGround, hitOnGround, projectOnGround } from './terrain.js';
import { createPhoneView, holdButtons, viewBox, viewSize } from './phone-view.js';
import { VIEWS, startsOnFoot, OBSTACLES, clampCamera, keepTargetInside, viewFov } from './views.js';

const $ = (id) => document.getElementById(id);
const status = (window.__campus = { ready: false, mode: 'loading', errors: [] });
window.addEventListener('error', (e) => status.errors.push(String(e.message)));
const consoleError = console.error.bind(console);
console.error = (...args) => {
  status.errors.push(args.map(String).join(' ').slice(0, 400));
  consoleError(...args);
};

const captureReportView = setupReport();
const params = new URLSearchParams(location.search);
if (params.get('raf') === 'timer') window.requestAnimationFrame = (cb) => setTimeout(() => cb(performance.now()), 16);
const mobile = matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad/i.test(navigator.userAgent);
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
// The graphics chip's name, read from a context that is dropped at once.
function graphicsChip() {
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return '';
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return name;
}
const stored = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
const store = (key, value) => { try { localStorage.setItem(key, value); } catch { /* storage blocked */ } };
const chosenGraphics = [params.get('q'), stored('campus-graphics')].find((level) => LEVELS.includes(level)) ?? null;
const q = pickQuality({
  mobile,
  dpr: window.devicePixelRatio || 1,
  cores: navigator.hardwareConcurrency || 4,
  memory: navigator.deviceMemory || 4,
  gpu: chosenGraphics ? '' : graphicsChip(),
  learned: stored('campus-graphics-learned'),
  override: chosenGraphics,
});
status.quality = q.tier;

// The build sets both. A page opened from disk builds its own campus.
const stamp = CAMPUS_STAMPS[q.tier], saving = params.has('save');
const saved = (SAVE_CAMPUS && saving) || location.protocol === 'file:' || params.get('saved') === '0' || params.get('photos') === '0' ? null : fetchCampus(q.tier, stamp, ['localhost', '127.0.0.1'].includes(location.hostname) ? undefined : liveFiles(q.tier, stamp));

const v3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);

// Starts over without the saved files. The page then builds its own campus.
let startingOver = false;
function buildInstead() {
  if (startingOver) return;
  startingOver = true;
  const again = new URL(location.href);
  again.searchParams.set('saved', '0');
  location.replace(again);
}

async function boot() {
  const pack = await saved;
  // Building blocks the page, so the picture of the sign has to be on screen first. It gets a second at most.
  await Promise.race([window.signPicture, new Promise((done) => setTimeout(done, 1000))]);
  // Neither picture has arrived, so the drawn sign takes over.
  if (!$('loader').style.length) $('loader').classList.remove('lit');
  await new Promise((done) => requestAnimationFrame(() => setTimeout(done)));
  setRange(q);
  windowDepth.value = q.tier !== 'low';
  const canvas = $('scene');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: q.antialias, powerPreference: 'high-performance', preserveDrawingBuffer: params.has('capture') });
  renderer.setPixelRatio(q.pixelRatio);
  const shape = viewSize();
  renderer.setSize(shape.width, shape.height);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  smoothShadows();
  bendGround();
  renderer.shadowMap.enabled = true;
  status.programs = renderer.info.programs;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = params.get('live') === '1';
  const aniso = Math.min(q.aniso, renderer.capabilities.getMaxAnisotropy());

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, shape.width / shape.height, 0.5, 4200);
  const { sun, sunDir, sky, fill } = setupDaylight(renderer, scene, { probe: !pack });
  const nightSky = buildNightSky();
  scene.add(nightSky);
  sun.shadow.mapSize.set(q.shadowMap, q.shadowMap);
  sun.shadow.radius = 2;
  const sc = sun.shadow.camera;
  let shadowFit = { x: 1e9, z: 1e9, half: 0 };
  const fitShadow = (x, z, half) => {
    if (shadowFit.x === x && shadowFit.z === z && shadowFit.half === half) return;
    shadowFit = { x, z, half };
    sun.target.position.set(x, 0, z);
    sun.position.copy(sun.target.position).addScaledVector(sunDir, 600);
    sc.left = -half;
    sc.right = half;
    sc.top = half;
    sc.bottom = -half;
    sc.near = 300;
    sc.far = 1000;
    sc.updateProjectionMatrix();
    const texel = (2 * half) / sun.shadow.mapSize.x;
    // Bias in world units follows map resolution. A fixed depth offset detached
    // shadows from the shallow steps and from bench legs at walking distance.
    sun.shadow.bias = -0.45 * texel / (sc.far - sc.near);
    sun.shadow.normalBias = texel * 1.5;
    renderer.shadowMap.needsUpdate = true;
  };

  // Re-run the current fit after the sun or moon moves.
  const refreshShadow = () => {
    const { x, z, half } = shadowFit;
    shadowFit = { x: 1e9, z: 1e9, half: 0 };
    if (half) fitShadow(x, z, half);
  };

  // Ultra on computers draws through a target of its own, which contact shading needs.
  // Reflections of the porch and the parking court belong to the surfaces it opened with.
  const canShade = !mobile && renderer.extensions.has('EXT_color_buffer_float'), reflects = canShade && q.tier === 'high';
  let detail = reflects;
  const renderCampus = campusRenderer(renderer, scene, camera, detail);
  const opened = pack && openCampus(pack, { scene, renderer, q, aniso });
  const { group: campus, world, interior, leafBurst, ...built } = opened ?? buildCampus(scene, q, aniso);
  const specks = new Specks(campus);
  const courts = ['court-galleries', 'middle-courts', 'small-courts'].map((name) => campus.getObjectByName(name));
  // The indoor food hall has photo references but no verified map position.
  let indoorHall;
  let relight = null;
  function selectSpace(key) {
    const inside = key === 'solai';
    if (look !== 'day' && Boolean(indoorHall?.group.visible) !== inside) relight?.(inside);
    if (inside && !indoorHall) {
      indoorHall = buildSolai();
      scene.add(indoorHall.group);
      indoorHall.bound = {minX:-12,maxX:12,minZ:-18,maxZ:18};
      indoorHall.indoors = true;
    }
    campus.visible = !inside;
    if (indoorHall) indoorHall.group.visible = inside;
    walk.world = inside ? indoorHall : world;
    renderer.shadowMap.needsUpdate = true;
  }

  // The dog blocks its own spot. A saved campus must leave that spot free for it.
  const fixedCircles = [...world.circles];
  const animals = buildAnimals(world, q, built.squirrels);
  const bicycle = createBicycle();
  const driftEffects = createDriftEffects(campus, { groundAt: (x, z) => floorAt(x, z) + pavingRise(x, z) });
  campus.add(animals.group, bicycle.group);
  const garage = createGarage(campus, { onChange: () => { renderer.shadowMap.needsUpdate = true; } });
  const movingShadow = createMovingShadow(campus, sun, sunDir);
  // Real lights cost every pixel, so phones keep only the glow.
  const pool = createLightPool(scene, q.tier === 'high' ? 12 : q.tier === 'mid' ? 6 : 0);
  const headlight = createHeadlight(campus);
  const lookCtx = { headlight, renderer, scene, sun, sunDir, sky, nightSky, fill, photo: renderCampus, pool, anchors: [...built.lamps, ...interiorBulbs()] };
  let savedLook = null;
  try { savedLook = localStorage.getItem('campus-look'); } catch { /* storage blocked */ }
  let look = LOOKS[params.get('look')] ? params.get('look') : LOOKS[savedLook] ? savedLook : 'day';
  if (opened) {
    lookCtx.dome = photoSky(opened.sky);
    scene.add(lookCtx.dome);
    restoreDay(opened.day, lookCtx);
  }
  if (params.get('focus') === 'solai') {
    if (opened) applyLook('day', lookCtx);
  } else if (opened || look !== 'day') applyLook(look, lookCtx);
  status.colliders = world.circles.length + world.boxes.length + world.obbs.length + world.arcs.length + world.polygons.length;
  status.beams = built.beams;

  const orbit = new OrbitControls(camera, canvas);
  // OrbitControls sets an inline cursor that overrides both pan and mouse look.
  canvas.style.removeProperty('cursor');
  orbit.enableDamping = true;
  orbit.dampingFactor = 0.07;
  orbit.enablePan = true;
  orbit.screenSpacePanning = false;
  function setPan(active) {
    orbit.mouseButtons.LEFT = active ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE;
    orbit.touches.ONE = active ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE;
    $('pan').setAttribute('aria-pressed',String(active));
    document.body.dataset.pan=String(active);
  }
  $('pan').onclick = () => {
    const active = document.body.dataset.pan !== 'true';
    setPan(active);
    showHint(active ? 'Drag to pan. Tap Pan again to orbit.' : 'Drag to orbit. Right-drag or use two fingers to pan.',3200);
  };
  orbit.minPolarAngle = 0.12;
  orbit.maxPolarAngle = 1.38;
  orbit.autoRotateSpeed = 0.15;
  let orbiting = false;
  orbit.addEventListener('start', () => {
    orbit.autoRotate = false;
    orbiting = true;
  });
  orbit.addEventListener('end', () => { orbiting = false; });

  const avatar = createWalkerAvatar('male');
  // The moving shadow covers the walker. The campus map would leave a stale one.
  avatar.group.traverse((o) => { o.castShadow = false; });
  scene.add(avatar.group);

  const walkActions = $('walk-actions');
  const walkToggles = $('walk-toggles');
  const perspective = $('perspective');
  const cam1stBtn = $('cam-1st');
  const cam3rdBtn = $('cam-3rd');
  const maleBtn = $('avatar-male');
  const femaleBtn = $('avatar-female');
  const sitBtn = $('sit');
  const sitLabel = $('sit-label');
  const turnSeatBtn = $('turn-seat');
  const turnSeatLabel = $('turn-seat-label');
  const strideBtn = $('stride');
  const rollBtn = $('roll');
  const dizzyEl = $('dizzy-stars');
  const dizzyStars = [...dizzyEl.querySelectorAll('svg')];

  const syncWalkUi = (thirdPerson) => {
    cam1stBtn.setAttribute('aria-pressed', String(!thirdPerson));
    cam3rdBtn.setAttribute('aria-pressed', String(thirdPerson));
  };
  const syncGenderUi = (gender) => {
    maleBtn.setAttribute('aria-pressed', String(gender === 'male'));
    femaleBtn.setAttribute('aria-pressed', String(gender === 'female'));
  };
  const updateDizzyOverlay = (timer, thirdPerson) => {
    const show = timer > 0 && !thirdPerson;
    dizzyEl.hidden = !show;
    if (!show) return;
    const progress = 1 - timer / STUN_DURATION;
    const fade = progress > 0.72 ? (1 - progress) / 0.28 : 1;
    const spin = progress * Math.PI * 5.5;
    const rx = Math.min(340, viewSize().width * 0.44);
    dizzyEl.style.opacity = fade.toFixed(2);
    for (let i = 0; i < dizzyStars.length; i++) {
      const a = spin + (i * Math.PI * 2) / dizzyStars.length;
      // Front arc (sin > 0) sweeps low and large across the upper brow;
      // back arc (sin < 0) shrinks and fades as it orbits behind the head.
      const depth = Math.sin(a);
      const x = Math.cos(a) * rx;
      const y = depth * 30;
      const scale = 0.55 + 0.65 * ((depth + 1) / 2);
      const alpha = 0.28 + 0.72 * ((depth + 1) / 2);
      dizzyStars[i].style.opacity = alpha.toFixed(2);
      dizzyStars[i].style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) rotate(${(a * 110).toFixed(0)}deg) scale(${scale.toFixed(2)})`;
    }
  };

  const sounds = createSounds($('sound'));
  const rideBtn = $('ride');
  const jumpBtnEl = $('jump');
  const jumpKey = jumpBtnEl.querySelector('kbd');
  const jumpLabel = jumpBtnEl.querySelector('span');
  const syncSeatUi = ({ near, seated, canTurn, facingTable }) => {
    sitBtn.hidden = !(near || seated);
    sitLabel.textContent = seated ? 'Stand' : 'Sit';
    sitBtn.title = seated ? 'Stand up (E)' : 'Sit down (E)';
    turnSeatBtn.hidden = !(seated && canTurn);
    turnSeatLabel.textContent = 'Turn';
    turnSeatBtn.title = facingTable ? 'Face outward (T)' : 'Turn around (T)';
  };

  const rideLabel = rideBtn.querySelector('span');
  const verb = (vehicle) => (vehicle?.spec.cabin ? 'Drive' : vehicle || !mobile ? 'Ride' : 'Cycle');
  // Naming the first few is enough. After that the button alone says it.
  let introduced = 0;
  const syncRideBtn = () => {
    rideBtn.hidden = mode !== 'walk' || view === 'solai';
    const spec = walk.ride ? walk.ride.spec : walk.nearVehicle?.spec;
    rideBtn.dataset.kind = spec?.cabin ? 'car' : spec?.motor ? 'bike' : 'cycle';
    rideBtn.toggleAttribute('data-near', !walk.ride && Boolean(walk.nearVehicle));
    if (!walk.ride) rideLabel.textContent = verb(walk.nearVehicle);
  };
  const walk = new WalkControls(camera, canvas, world, {
    bicycle,
    garage,
    onNearVehicle: (vehicle) => {
      syncRideBtn();
      if (walk.ride) return;
      rideBtn.title = `${vehicle ? `${verb(vehicle)} this ${vehicle.spec.name}` : 'Bicycle'} (B)`;
      if (!vehicle || introduced >= 3) return;
      introduced++;
      showHint(`${mobile ? `Tap ${verb(vehicle)}` : 'Press B'} to ${verb(vehicle).toLowerCase()} this ${vehicle.spec.name}.`, 3500);
    },
    onStep: (running) => sounds.step(running, Boolean(walk.room) || view === 'solai'),
    onHorn: () => {
      if (walk.ride) walk.ride.hornUntil = performance.now() + 240;
      sounds.horn(walk.ride?.spec.name);
      animals.honk();
    },
    onNoExit: () => showHint('There is no room to get off here. Move a little first.', 3500),
    onRide: (riding, refused) => {
      if (refused) { showHint('The bicycle stays outdoors. Step outside to ride.', 3500); return; }
      rideBtn.setAttribute('aria-pressed', String(riding));
      const spec = riding ? walk.ride.spec : null, engine = Boolean(spec?.motor);
      if (riding) {
        rideLabel.textContent = spec.cabin ? 'Get out' : 'Get off';
        rideBtn.title = `${rideLabel.textContent} (B)`;
        $('ride-title').textContent = `${spec.name[0].toUpperCase()}${spec.name.slice(1)} keys`;
        $('ride-go').textContent = engine ? 'Accelerate' : 'Pedal';
        $('ride-stop').textContent = engine ? 'Brake, then reverse' : 'Brake';
        $('ride-off').textContent = rideLabel.textContent;
      }
      const driving = Boolean(riding && spec?.cabin);
      jumpLabel.textContent = riding ? 'Horn' : 'Jump';
      jumpKey.textContent = driving ? 'H' : 'Space';
      jumpBtnEl.setAttribute('aria-keyshortcuts', driving ? 'KeyH' : 'Space');
      jumpBtnEl.title = driving ? 'Horn (H)' : riding ? 'Horn (Space)' : 'Jump (Space)';
      strideBtn.hidden = rollBtn.hidden = movesBtn.hidden = riding || mode !== 'walk';
      syncRideBtn();
      if (mobile) {
        jumpBtn.hidden = riding || mode !== 'walk';
        for (const id of ['go', 'brake', 'horn', 'steer', 'speed']) $(id).hidden = !riding;
        $('drift').hidden = !spec?.cabin;
        $('run').hidden = riding;
        setRunning(false);
        document.body.toggleAttribute('data-riding', riding);
      }
      closeMoves();
      $('ride-keys').hidden = !riding || mobile || Boolean(spec?.cabin);
      if (riding && mobile) showHint('Hold the right pedal to go. Steer with the arrows.', 5000);
      else hint.classList.remove('show');
    },
    stick: $('stick'),
    knob: $('knob'),
    avatar,
    onViewChange: syncWalkUi,
    onDizzy: updateDizzyOverlay,
    onSeatChange: syncSeatUi,
    onFoliage: (evt) => {
      if (evt.type === 'burst') leafBurst.burst(evt.x, evt.y, evt.z, evt);
      else if (evt.type === 'rustle') foliageDisturb.value.set(evt.x, evt.intensity, evt.z, 0);
    },
  });
  sitBtn.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    walk.toggleSit();
  });
  sitBtn.addEventListener('click', (e) => { if (e.detail === 0) walk.toggleSit(); });
  turnSeatBtn.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    walk.turnSeat();
  });
  turnSeatBtn.addEventListener('click', (e) => { if (e.detail === 0) walk.turnSeat(); });
  const jumpBtn = $('jump');
  jumpBtn.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    walk.jump();
  });
  jumpBtn.addEventListener('click', (e) => { if (e.detail === 0) walk.jump(); });
  strideBtn.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    walk.stride();
  });
  strideBtn.addEventListener('click', (e) => { if (e.detail === 0) walk.stride(); });
  rollBtn.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    walk.roll();
  });
  rollBtn.addEventListener('click', (e) => { if (e.detail === 0) walk.roll(); });
  // Browsers send no click for a second finger, and the other thumb may hold the stick or a pedal.
  if (mobile) rideBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    walk.toggleRide();
  });
  rideBtn.addEventListener('click', (e) => {
    if (mobile && e.detail) return;
    walk.toggleRide();
    canvas.focus({ preventScroll: true });
  });
  for (const [names, slide] of [[['left', 'right'], true], [['brake', 'go'], false], [['drift'], false]]) {
    holdButtons(names.map($), { slide, onPress: (index) => names.forEach((name, i) => walk.pedal(name, i === index)) });
  }
  const setRunning = (on) => {
    walk.running = on;
    $('run').setAttribute('aria-pressed', String(on));
  };
  $('run').addEventListener('pointerdown', (e) => {
    e.preventDefault();
    setRunning(!walk.running);
  });
  $('run').addEventListener('click', (e) => { if (e.detail === 0) setRunning(!walk.running); });
  $('horn').addEventListener('pointerdown', (e) => {
    e.preventDefault();
    walk.onHorn();
  });
  $('horn').addEventListener('click', (e) => { if (e.detail === 0) walk.onHorn(); });
  for (const el of [walkActions, $('steer')]) el.addEventListener('contextmenu', (e) => { if (mobile) e.preventDefault(); });
  const movesBtn = $('moves'), movesMenu = $('moves-menu');
  const closeMoves = () => {
    movesMenu.hidden = true;
    movesBtn.setAttribute('aria-expanded', 'false');
  };
  movesBtn.addEventListener('click', () => {
    movesMenu.hidden = !movesMenu.hidden;
    if (!movesMenu.hidden) hint.classList.remove('show');
    movesBtn.setAttribute('aria-expanded', String(!movesMenu.hidden));
  });
  for (const b of movesMenu.querySelectorAll('[data-move]')) b.addEventListener('click', () => {
    closeMoves();
    walk.startGesture(b.dataset.move);
    canvas.focus({ preventScroll: true });
  });
  for (const b of movesMenu.querySelectorAll('[data-act]')) b.addEventListener('click', () => {
    closeMoves();
    walk[b.dataset.act]();
    canvas.focus({ preventScroll: true });
  });
  canvas.addEventListener('pointerdown', closeMoves);
  for (const button of [cam1stBtn, cam3rdBtn, $('switch-camera')]) {
    button.addEventListener('click', event => {
      if (button.id === 'switch-camera') walk.toggleThirdPerson();
      else walk.setThirdPerson(button === cam3rdBtn);
      if (event.detail) canvas.focus({ preventScroll: true });
    });
  }
  const toggleGender = () => syncGenderUi(avatar.setGender(avatar.gender === 'female' ? 'male' : 'female'));
  maleBtn.addEventListener('click', () => syncGenderUi(avatar.setGender('male')));
  femaleBtn.addEventListener('click', () => syncGenderUi(avatar.setGender('female')));
  $('switch-avatar').addEventListener('click', toggleGender);
  window.addEventListener('keydown', (e) => {
    if (e.code !== 'KeyP' || e.repeat || e.altKey || e.ctrlKey || e.metaKey || mode !== 'walk' ||
      document.querySelector('dialog[open]') || e.target.closest?.('input,textarea,select,[contenteditable]')) return;
    toggleGender();
  });

  const walkBtn = $('walk');
  const aerialBtn = $('aerial');
  const hint = $('hint');
  const title = $('title');
  const subtitle = $('subtitle');
  const viewBtns = [...document.querySelectorAll('[data-view]')];
  const tour = $('tour');
  const explorer = $('explorer');
  const places = $('places');
  const stops = [...new Set([
    ...viewBtns.map(button => button.dataset.view),
    ...Array.from(places.options, option => option.value).filter(Boolean),
  ])];
  const pins = ['block','ring'].map(key => {
    const el = $('pin-'+key);
    el.onclick = () => goToView(key);
    const point = new THREE.Vector3(...VIEWS[key].target);
    point.y=30;
    return {el,point};
  });
  const anchor = new THREE.Vector3();
  let mode = 'intro', phoneView;
  let lastRoom = null;
  let flight = null;
  let dropped = false;
  let view = VIEWS[params.get('focus')] ? params.get('focus') : 'block';
  const lastAerial = {};
  selectSpace(view);

  // Hall coordinates belong to its own room, never to the outdoor campus.
  const walkStops = { ...SPAWN, solai: { x:0, z:15, look:{x:0,y:1.85,z:-12} } };
  const spawnFor = (key) => {
    const s = walkStops[key];
    return { pos: new THREE.Vector3(s.x, s.eye ?? 1.65, s.z), look: new THREE.Vector3(s.look.x, s.look.y, s.look.z) };
  };

  const applyFog = () => {
    const onFoot = mode === 'walk' || mode === 'tour';
    const f = onFoot ? VIEWS[view].walkFog || [140, 900] : VIEWS[view].fog;
    scene.fog.near = f[0] * LOOKS[look].haze;
    scene.fog.far = f[1] * LOOKS[look].haze;
    camera.near = onFoot ? 0.2 : 1;
    camera.updateProjectionMatrix();
  };

  const showHint = (text, ms = 7000) => {
    hint.textContent = text;
    hint.classList.add('show');
    clearTimeout(hint.timer);
    hint.timer = setTimeout(() => hint.classList.remove('show'), ms);
  };

  // Parts of a saved campus can still be on their way. A move to such a place waits
  // for them. A walker who gets there first stops at the edge. Returns true when it waits.
  let goal = null, afterwards = null, told = -Infinity;
  const offline = () => navigator.onLine === false;
  const tellWaiting = (ms = 60000) => showHint(offline() ? 'No internet. This place loads when you are back online.' : 'Loading this place. One moment.', ms);
  for (const change of ['online', 'offline']) window.addEventListener(change, () => { if (goal) tellWaiting(); });
  // Starting over needs a network, so without one the loaded parts stay.
  const giveUp = (spot, reach) => { if (opened.lost(spot, reach) && !offline()) buildInstead(); };
  if (opened) world.closed = (to, from) => {
    if (!opened.closed(to, from)) return false;
    giveUp(to, EDGE);
    if (performance.now() - told > 2000) {
      told = performance.now();
      tellWaiting(3000);
    }
    return true;
  };
  function letGo() {
    if (goal) hint.classList.remove('show');
    goal = afterwards = null;
  }
  function hold(spot, go) {
    letGo();
    if (!opened || opened.has(spot, 45)) return false;
    giveUp(spot, 45);
    goal = { x: spot.x, z: spot.z };
    afterwards = go;
    tellWaiting();
    return true;
  }
  function stillArriving() {
    if (!opened) return false;
    if (afterwards && opened.has(goal, 45)) {
      const go = afterwards;
      letGo();
      go();
    }
    const afoot = (mode === 'walk' || mode === 'tour') && view !== 'solai';
    // The edge keeps walkers out, so only one who starts inside such a place waits.
    const [spot, reach] = mode === 'walk' ? [walk.pos, EDGE - 7] : [camera.position, EDGE];
    if (!afoot || opened.has(spot, reach)) {
      if (!afterwards) letGo();
      else giveUp(goal, 45);
      return false;
    }
    giveUp(spot, reach);
    if (!goal) tellWaiting();
    if (!afterwards) goal = { x: spot.x, z: spot.z };
    return true;
  }

  const dropWalker = createDropWalker({ canvas, camera, scene, world, badge: $('drop-walker'), orbit, hint: showHint, onDrop: dropAt, onKeyboard: dropByKeyboard,
    onStart: () => { glide = null; tap = null; lastTap = null; } });

  function jumpTo(spot) {
    const { yaw } = walk, eye = floorAt(spot.x, spot.z) + 1.65;
    walk.disable();
    dropped = true;
    placeWalker({ pos: new THREE.Vector3(spot.x, eye, spot.z), look: new THREE.Vector3(spot.x - Math.sin(yaw), eye, spot.z - Math.cos(yaw)) });
    dropped = false;
    return true;
  }

  const campusMap = createCampusMap({
    button: $('map-near'),
    dialog: $('map-dialog'),
    onJump: ({ x, z }) => {
      const spot = nearestStand(x, z, (px, pz) => canStand(px, pz, floorAt(px, pz), world));
      if (!spot || mode !== 'walk') return false;
      return hold(spot, () => jumpTo(spot)) || jumpTo(spot);
    },
    onMiss: () => showHint('No open ground near there. Tap a road, path or lawn.', 3500),
  });
  const orders = createOrders({
    scene, camera, walk, avatar, sounds, dialog: $('menu-dialog'), button: $('order'), stage: $('canteen-scene'), soundButton: $('sound'), hint: showHint, reduceMotion,
  });
  const washing = createWashing({ scene, walk, avatar, sounds, button: $('wash'), hint: showHint, busy: () => Boolean(orders.filming) });
  $('menu-dialog').addEventListener('close', () => canvas.focus({ preventScroll: true }));
  const students = createStudents({ scene, q, world, camera, canvas, button: $('greet'), bubble: $('student-bubble') });
  window.addEventListener('keydown', (e) => {
    if (e.code !== 'KeyM' || e.repeat || e.altKey || e.ctrlKey || e.metaKey || mode !== 'walk' || view === 'solai') return;
    if (e.target.closest?.('input,select,textarea,dialog')) return;
    e.preventDefault();
    campusMap.open();
  });

  const guide = createGuidedTour({
    panel: $('tour-panel'),
    fade: $('tour-fade'),
    camera,
    floorAt,
    reduceMotion,
    onEnd: ({ x, z, yaw }) => {
      view = 'free';
      const eye = floorAt(x, z) + 1.65;
      dropped = true;
      placeWalker({ pos: new THREE.Vector3(x, eye, z), look: new THREE.Vector3(x - Math.sin(yaw), eye, z - Math.cos(yaw)) });
      dropped = false;
    },
  });
  function startTour() {
    if (mode !== 'aerial') return;
    if (explorer.matches(':popover-open')) explorer.hidePopover();
    lastAerial[view] = { pos: camera.position.clone(), target: orbit.target.clone() };
    if (view === 'solai') selectSpace('block');
    view = 'block';
    setMode('tour');
    guide.start();
  }
  $('tour-start').addEventListener('click', startTour);

  const setMode = (m) => {
    // Any other move replaces the one that was waiting.
    letGo();
    mode = m;
    tour.inert = m !== 'aerial' && m !== 'walk';
    if (view==='solai') {
      const roof=indoorHall.group.getObjectByName('solai-ceiling');
      if(roof) roof.visible=m==='walk';
      renderer.shadowMap.needsUpdate=true;
    }
    status.mode = m;
    status.view = view;
    document.body.dataset.mode = m;
    document.body.dataset.view = view;
    walkBtn.hidden = m !== 'aerial' || view !== 'solai';
    dropWalker.setActive(m === 'aerial' && view !== 'solai');
    aerialBtn.hidden = m !== 'walk';
    walkActions.hidden = m !== 'walk';
    perspective.hidden = m !== 'walk';
    walkToggles.hidden = m !== 'walk';
    jumpBtn.hidden = m !== 'walk';
    strideBtn.hidden = rollBtn.hidden = movesBtn.hidden = m !== 'walk';
    syncRideBtn();
    $('map-near').hidden = m !== 'walk' || view === 'solai';
    closeMoves();
    sounds.setActive(m === 'walk' || m === 'tour');
    orbit.enabled = m === 'aerial';
    interior.visible = m === 'walk' || m === 'flying' || m === 'tour';
    places.value = ['ring','both','block','free'].includes(view) ? '' : view;
    places.disabled = m!=='aerial' && m!=='walk';
    walkBtn.textContent = ['ring','block'].includes(view) ? 'Walk to entrance' : 'Walk here';
    title.textContent = VIEWS[view].title;
    const facingEntrance = m === 'walk' && !dropped && ['block', 'entrance'].includes(view);
    subtitle.textContent = facingEntrance ? 'Walk straight through the open doors' : VIEWS[view].sub;
    for (const b of viewBtns) b.setAttribute('aria-pressed', String(b.dataset.view === view));
    if (view==='solai') anchor.set(0, .3, 9);
    else if (walkStops[view]) anchor.set(walkStops[view].x, 0.3, walkStops[view].z);
    applyFog();
    hint.classList.remove('show');
    if (m === 'walk') canvas.focus({ preventScroll: true });
  };

  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
  const lookQuat = (pos, target) => {
    const m = new THREE.Matrix4().lookAt(pos, target, new THREE.Vector3(0, 1, 0));
    return new THREE.Quaternion().setFromRotationMatrix(m);
  };

  function flyTo(pos, quat, duration, via, done) {
    const from = camera.position.clone();
    const fromQ = camera.quaternion.clone();
    flight = {
      t: 0,
      duration: reduceMotion ? 0.001 : duration,
      step(dt) {
        this.t = Math.min(1, this.t + dt / this.duration);
        const k = ease(this.t);
        const a = from.clone().lerp(via, k);
        const b = via.clone().lerp(pos, k);
        camera.position.copy(a.lerp(b, k));
        camera.quaternion.slerpQuaternions(fromQ, quat, k);
        if (this.t >= 1) {
          flight = null;
          done();
        }
      },
    };
  }

  const aerialPose = (key) => {
    if (lastAerial[key]) return lastAerial[key];
    const target = v3(VIEWS[key].target);
    const pos = v3(VIEWS[key].pos);
    if (camera.aspect < 1) pos.sub(target).multiplyScalar(Math.min(1.85, 1 / camera.aspect)).add(target);
    return { pos, target };
  };

  function settleAerial(key) {
    const v = VIEWS[key];
    const pose = aerialPose(key);
    orbit.target.copy(pose.target);
    orbit.minDistance = v.min;
    orbit.maxDistance = v.max;
    orbit.update();
    fitShadow(v.shadow[0], v.shadow[1], v.shadow[2]);
    setMode('aerial');
  }

  function goToView(key) {
    if (!VIEWS[key] || mode === 'flying' || mode === 'intro' || mode === 'tour') return;
    if (explorer.matches(':popover-open')) explorer.hidePopover();
    if (mode === 'aerial' && key === view) { resetView(); return; }
    if (key !== 'free' && key !== 'solai' && hold(VIEWS[key].walkFirst ? spawnFor(key).pos : v3(VIEWS[key].target), () => goToView(key))) return;
    if (mode === 'aerial') lastAerial[view] = { pos: camera.position.clone(), target: orbit.target.clone() };
    if (key === 'free' && mode === 'aerial' && view !== 'solai') {
      // Free roam starts from where the camera already is.
      lastAerial.free = { pos: camera.position.clone(), target: orbit.target.clone() };
      view = key;
      settleAerial(key);
      showHint('Free roam: drag to rotate, scroll or pinch to zoom, right-drag or two fingers to pan. Double-click or double-tap any spot to circle around it.', 7000);
      return;
    }
    if (mode === 'walk') walk.disable();
    const fromWalk = mode === 'walk';
    const switchSpace = key==='solai' || view==='solai';
    view = key;
    if (VIEWS[key].walkFirst) {
      if (switchSpace) selectSpace(key);
      // Cut directly to enclosed spaces instead of flying through the roof.
      placeWalker(spawnFor(key));
      return;
    }
    if (switchSpace) {
      selectSpace(key);
      const pose=aerialPose(key);
      camera.position.copy(pose.pos);
      camera.quaternion.copy(lookQuat(pose.pos,pose.target));
      settleAerial(key);
      return;
    }
    setMode('flying');
    const both = VIEWS.both.shadow;
    fitShadow(both[0], both[1], both[2]);
    const pose = aerialPose(key);
    const via = camera.position.clone().lerp(pose.pos, 0.5);
    via.y = Math.max(pose.pos.y, camera.position.y) + (fromWalk ? 40 : 60);
    flyTo(pose.pos, lookQuat(pose.pos, pose.target), 3, via, () => settleAerial(key));
  }

  function placeWalker(s) {
    camera.position.copy(s.pos);
    camera.quaternion.copy(lookQuat(s.pos, s.look));
    fitShadow(s.pos.x, s.pos.z, 95);
    walk.enable();
    setMode('walk');
  }

  function enterWalk() {
    if (mode !== 'aerial') return;
    const s = spawnFor(walkStops[view] ? view : 'block');
    if (view !== 'solai' && hold(s.pos, enterWalk)) return;
    lastAerial[view] = { pos: camera.position.clone(), target: orbit.target.clone() };
    setMode('flying');
    if (VIEWS[view].walkFirst) {
      placeWalker(s);
      return;
    }
    const dir = s.pos.clone().sub(s.look).setY(0).normalize();
    const via = s.pos.clone().addScaledVector(dir, 30);
    via.y = Math.max(camera.position.y * 0.5, 22);
    fitShadow(s.pos.x, s.pos.z, 95);
    flyTo(s.pos, lookQuat(s.pos, s.look), 2.6, via, () => {
      walk.enable();
      setMode('walk');
    });
  }

  function leaveLoader(tapped = false) {
    $('loader').classList.add('done');
    phoneView.start(tapped).then(() => greetPhone());
    // The frames of the sign take memory that a phone needs for the campus.
    setTimeout(() => document.querySelector('#loader .scene')?.remove(), 1000);
  }

  function offerStart() {
    const start = $('start-walk');
    $('loader').querySelector('p').hidden = true;
    start.hidden = false;
    start.addEventListener('click', () => leaveLoader(true), { once: true });
    if (params.has('tapStart')) {
      document.body.dataset.startFrom = mode;
      start.click();
    }
  }

  const homeScreenTip = () => showHint('For a full screen, tap Share in Safari, then Add to Home Screen.', 9000);
  function greetPhone() {
    if (!mobile || mode !== 'walk') return;
    showHint('Walk with your left thumb. Drag on the right to look around.', 5000);
    let told = !phoneView.needsHomeScreen;
    try { told ||= localStorage.getItem('home-screen-tip') === '1'; } catch { /* storage blocked */ }
    if (told) return;
    setTimeout(() => {
      homeScreenTip();
      try { localStorage.setItem('home-screen-tip', '1'); } catch { /* storage blocked */ }
    }, 6000);
  }

  // Views with a spawn keep their old walk start; free roam starts at the orbit centre when open.
  function dropByKeyboard() {
    const { x, z } = orbit.target;
    if (!walkStops[view] && canStand(x, z, floorAt(x, z), world)) dropAt({ x, z });
    else enterWalk();
  }

  function dropAt({ x, z }) {
    if (mode !== 'aerial' || hold({ x, z }, () => dropAt({ x, z }))) return;
    lastAerial[view] = { pos: camera.position.clone(), target: orbit.target.clone() };
    const direction = new THREE.Vector3();
    camera.getWorldDirection(direction);
    direction.y = 0;
    if (direction.lengthSq() < 0.0001) direction.set(0, 0, -1);
    direction.normalize();
    const pos = new THREE.Vector3(x, floorAt(x, z) + 1.65, z);
    const target = pos.clone().add(direction);
    const via = camera.position.clone().lerp(pos, 0.5);
    via.y = Math.max(camera.position.y * 0.5, pos.y + 10);
    setMode('flying');
    fitShadow(x, z, 95);
    flyTo(pos, lookQuat(pos, target), 2.6, via, () => {
      walk.enable();
      dropped = true;
      setMode('walk');
      dropped = false;
    });
  }

  function enterAerial() {
    if (mode !== 'walk') return;
    walk.disable();
    setMode('flying');
    const pose = aerialPose(view);
    if (VIEWS[view].walkFirst) {
      camera.position.copy(pose.pos);
      camera.quaternion.copy(lookQuat(pose.pos,pose.target));
      settleAerial(view);
      (view === 'solai' ? walkBtn : $('drop-walker')).focus({ preventScroll: true });
      return;
    }
    const via = camera.position.clone().lerp(pose.pos, 0.5);
    via.y = Math.max(pose.pos.y, camera.position.y) + 20;
    flyTo(pose.pos, lookQuat(pose.pos, pose.target), 2.4, via, () => {
      settleAerial(view);
      (view === 'solai' ? walkBtn : $('drop-walker')).focus({ preventScroll: true });
    });
  }

  function resetView() {
    if (mode !== 'aerial') return;
    setPan(false);
    orbit.autoRotate = false;
    delete lastAerial[view];
    const home = aerialPose(view);
    setMode('flying');
    const via = camera.position.clone().lerp(home.pos, .5);
    via.y = Math.max(90, home.pos.y, camera.position.y);
    flyTo(home.pos, lookQuat(home.pos, home.target), 1.1, via, () => settleAerial(view));
  }
  $('reset').onclick = resetView;
  function rotateView(degrees) {
    orbit.autoRotate = false;
    // Apply the full step now so a pending turn cannot carry into another view.
    orbit.enableDamping = false;
    orbit.rotateLeft(THREE.MathUtils.degToRad(degrees));
    orbit.enableDamping = true;
  }
  $('orbit-left').onclick = () => rotateView(15);
  $('orbit-right').onclick = () => rotateView(-15);
  function zoom(factor) {
    orbit.autoRotate = false;
    camera.position.sub(orbit.target).multiplyScalar(factor).add(orbit.target);
    orbit.update();
  }
  // In free roam a double-click or double-tap glides the orbit centre to the
  // building, tree or ground under the pointer, so any of them can be circled.
  const ray = new THREE.Raycaster(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  let glide = null, tap = null, lastTap = null;
  function centreOn(clientX, clientY) {
    if (mode !== 'aerial' || view !== 'free') return;
    const { width, height } = viewSize();
    ray.setFromCamera(new THREE.Vector2((clientX / width) * 2 - 1, 1 - (clientY / height) * 2), camera);
    const shown = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
    const seen = hitOnGround(ray, camera, () => ray.intersectObjects(scene.children, true).find((h) => !h.object.isSky && shown(h.object))
      ?? ray.ray.intersectPlane(ground, new THREE.Vector3()));
    const hit = seen?.point ?? seen;
    if (!hit) return;
    hit.y = Math.max(0, hit.y);
    hit.x = Math.min(BOUND.maxX, Math.max(BOUND.minX, hit.x));
    hit.z = Math.min(BOUND.maxZ, Math.max(BOUND.minZ, hit.z));
    orbit.autoRotate = false;
    glide = { from: orbit.target.clone(), to: hit, t: 0 };
  }
  // Mice use the browser's own double-click; touch screens count two quick taps.
  canvas.addEventListener('dblclick', (e) => centreOn(e.clientX, e.clientY));
  canvas.addEventListener('pointerdown', (e) => { tap = e.pointerType === 'mouse' ? null : { x: e.clientX, y: e.clientY, t: performance.now() }; });
  canvas.addEventListener('pointerup', (e) => {
    if (e.pointerType === 'mouse') return;
    const now = performance.now();
    if (!tap || now - tap.t > 300 || Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 10) { tap = null; return; }
    if (lastTap && now - lastTap.t < 350 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 30) {
      lastTap = null;
      centreOn(e.clientX, e.clientY);
    } else lastTap = { x: e.clientX, y: e.clientY, t: now };
    tap = null;
  });
  const glideNext = new THREE.Vector3(), glideStep = new THREE.Vector3();
  function stepGlide(dt) {
    if (!glide) return;
    if (mode !== 'aerial' || view !== 'free') { glide = null; return; }
    glide.t = Math.min(1, glide.t + dt / (reduceMotion ? 0.001 : 0.7));
    glideNext.lerpVectors(glide.from, glide.to, ease(glide.t));
    camera.position.add(glideStep.subVectors(glideNext, orbit.target));
    orbit.target.copy(glideNext);
    if (glide.t >= 1) glide = null;
  }
  $('closer').onclick = () => zoom(.8);
  $('farther').onclick = () => zoom(1.25);
  $('previous').onclick = () => goToView(stops[(stops.indexOf(view) + stops.length - 1) % stops.length]);
  $('next').onclick = () => goToView(stops[(stops.indexOf(view) + 1) % stops.length]);
  places.addEventListener('keydown', event => event.stopPropagation());
  places.onchange = (e) => goToView(e.target.value);
  walkBtn.addEventListener('click', enterWalk);
  aerialBtn.addEventListener('click', enterAerial);
  for (const b of viewBtns) b.addEventListener('click', () => goToView(b.dataset.view));
  window.addEventListener('keydown', (e) => {
    const k = { Digit1: 'both', Digit2: 'ring', Digit3: 'block', Digit4: 'entrance', Digit0: 'free' }[e.code];
    if (k && !e.repeat) goToView(k);
  });

  const start = new THREE.Vector3(492, 199, -85);
  camera.position.copy(start);
  const onFoot = startsOnFoot(params, mobile, view);
  const introDone = () => {
    const shot = (params.get('cam') || '').split(',').map(Number);
    if (shot.length === 6 && shot.every(Number.isFinite)) {
      lastAerial[view] = { pos: new THREE.Vector3(shot[0], shot[1], shot[2]), target: new THREE.Vector3(shot[3], shot[4], shot[5]) };
      camera.position.copy(lastAerial[view].pos);
    }
    settleAerial(view);
    orbit.autoRotate = false;
    if (onFoot && walkStops[view]) {
      flight = null;
      const s = spawnFor(view);
      // Review captures can stand anywhere: at=x,z,lookX,lookY,lookZ.
      const at = (params.get('at') || '').split(',').map(Number);
      if (at.length === 5 && at.every(Number.isFinite)) {
        s.pos.set(at[0], 1.65, at[1]);
        s.look.set(at[2], at[3], at[4]);
      }
      placeWalker(s);
    }
    if (params.get('tour') === '1') { flight = null; if (mode === 'aerial') startTour(); }
  };
  const home = aerialPose(view);
  if (VIEWS[view].walkFirst || view==='solai' || opened || reduceMotion || params.get('report') === '1' || params.get('intro') === '0' || onFoot) {
    camera.position.copy(home.pos);
    camera.quaternion.copy(lookQuat(home.pos, home.target));
    introDone();
  } else {
    setMode('intro');
    const via = start.clone().lerp(home.pos, 0.6).add(new THREE.Vector3(60, 40, 0));
    flyTo(home.pos, lookQuat(home.pos, home.target), 2.1, via, introDone);
  }
  if (mode === 'intro') fitShadow(...VIEWS.both.shadow);

  // The captures attach reflection maps, so they run before the warm-up below.
  const reflect = () => {
    if (!reflects) return;
    updateNearby(camera.position, camera, true);
    const visible = campus.visible;
    campus.visible = true;
    capturePorch(renderer, scene, built.porch, blockToWorld(COLLEGE_ENTRY.originU + .65, 0), lookCtx.dome?.visible ? 2.6 : 1);
    captureParking(renderer, scene, campus);
    campus.visible = visible;
    renderer.shadowMap.needsUpdate = true;
  };
  // Saved files hold the reflections of the day.
  if (!opened) reflect();

  // Queue every shader before the first draw so the browser compiles them
  // together instead of stalling on each program in turn. The detail path
  // draws into a render target, which needs the linear, untonemapped variants.
  if (!opened) {
    const warm = detail ? new THREE.WebGLRenderTarget(1, 1) : null;
    renderer.setRenderTarget(warm);
    renderer.compile(scene, camera);
    renderer.setRenderTarget(null);
    warm?.dispose();
  }

  // While parts arrive, reflections of a new light miss them and need another take.
  let arriving = Boolean(opened), relit = look !== 'day', redraw = 0;

  // Day, golden hour and night. A short fade hides the light rebake.
  const fade = $('fade');
  const lookButtons = [...document.querySelectorAll('[data-look]')];
  const showLook = () => {
    status.look = look;
    document.body.dataset.look = look;
    for (const b of lookButtons) b.setAttribute('aria-pressed', String(b.dataset.look === look));
  };
  // Solai Hall has its own indoor light, so it looks the same at any hour.
  relight = (inside) => {
    applyLook(inside ? 'day' : look, lookCtx);
    refreshShadow();
    // The captures see the glass too. Until it has its new reflections it shows the new sky.
    if (reflects && !inside) for (const { material } of arrived()) if (material.isMeshStandardMaterial && material.envMap) material.envMap = scene.environment;
    if (!inside) reflect();
    if (arriving) relit = true;
  };
  const switchLook = (key) => {
    look = key;
    relight(view === 'solai');
    applyFog();
    showLook();
    try { localStorage.setItem('campus-look', key); } catch { /* storage blocked */ }
  };
  // Every light needs its own shaders. Made at the moment of the switch, they would freeze the page.
  const blank = blankReflection();
  const arrived = () => {
    const meshes = [];
    scene.traverse((o) => { if (o.material && o.layers.mask) meshes.push(o); });
    return meshes;
  };
  const prepareLook = (key) => {
    const meshes = arrived(), own = new Map();
    let sky;
    if (key !== 'day') meshes.push(...renderCampus.passes());
    return compileInLight(renderer, scene, camera, detail, meshes, (on) => {
      if (on) {
        sky = scene.environment;
        for (const { material } of meshes) if (material.isMeshStandardMaterial && material.envMap) own.set(material, material.envMap);
      }
      applyLook(on ? key : view === 'solai' ? 'day' : look, lookCtx, !on ? sky : key === 'day' ? savedDay().environment : blank);
      for (const [material, map] of own) material.envMap = on ? blank : map;
      if (!on) own.clear();
    });
  };
  let wanted = look;
  const setLook = async (key) => {
    if (!LOOKS[key] || key === wanted || fade.classList.contains('on')) return;
    wanted = key;
    if (key === look) return hint.classList.remove('show');
    let told = false;
    const slow = setTimeout(() => {
      told = true;
      showHint(`Getting ${LOOKS[key].label.toLowerCase()} ready. One moment.`, 60000);
    }, 400);
    try {
      await prepareLook(key);
    } catch (error) {
      console.warn('The light could not be prepared', error);
    }
    clearTimeout(slow);
    if (told && wanted === key) hint.classList.remove('show');
    // Another choice may have come in the meantime.
    if (wanted !== key || key === look) return;
    if (reduceMotion) return switchLook(key);
    fade.classList.add('on');
    setTimeout(() => {
      switchLook(key);
      requestAnimationFrame(() => requestAnimationFrame(() => fade.classList.remove('on')));
    }, 280);
  };
  for (const b of lookButtons) b.addEventListener('click', () => setLook(b.dataset.look));
  window.addEventListener('keydown', (e) => {
    if (e.code !== 'KeyL' || e.repeat || e.altKey || e.ctrlKey || e.metaKey || document.querySelector('dialog[open]') || e.target.closest?.('input,textarea,select,[contenteditable]')) return;
    setLook(LOOK_KEYS[(LOOK_KEYS.indexOf(wanted) + 1) % LOOK_KEYS.length]);
  });
  showLook();
  // Graphics level. Textures and planting are fixed when the tour opens. Everything else
  // here changes at once, so a visitor never waits for a reload.
  const governor = new GraphicsGovernor({ level: q.tier, auto: !chosenGraphics, dpr: window.devicePixelRatio || 1 });
  const graphicsButtons = [...document.querySelectorAll('[data-graphics]')], graphicsNow = $('graphics-now');
  let graphics = q.tier, steady = 0, second = 0;
  const showGraphics = () => {
    status.graphics = document.body.dataset.graphics = graphics;
    const pressed = governor.auto ? 'auto' : graphics;
    for (const b of graphicsButtons) b.setAttribute('aria-pressed', String(b.dataset.graphics === pressed));
    graphicsNow.textContent = `Graphics: ${governor.auto ? 'Auto, ' : ''}${LEVEL_NAMES[graphics]}${governor.fps ? `, ${Math.round(governor.fps)} fps` : ''}`;
  };
  const applyGraphics = ({ level, ratio }) => {
    // Resizing the canvas clears it, so this frame has to draw.
    redraw = 1;
    if (renderer.getPixelRatio() !== ratio) renderer.setPixelRatio(ratio);
    if (level === graphics) return;
    graphics = level;
    steady = 0;
    const next = levelSettings(level);
    setRange(next);
    setBlades(next.blades);
    renderCampus.setContact(next.contact);
    if (sun.shadow.mapSize.x !== next.shadowMap) {
      sun.shadow.mapSize.set(next.shadowMap, next.shadowMap);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
      refreshShadow();
    }
    showGraphics();
  };
  for (const b of graphicsButtons) b.addEventListener('click', () => {
    const pick = b.dataset.graphics;
    governor.auto = pick === 'auto';
    if (!governor.auto) governor.setLevel(pick);
    governor.rest(1);
    store('campus-graphics', pick);
    applyGraphics(governor);
    showGraphics();
    if (LEVELS.indexOf(governor.level) > LEVELS.indexOf(q.tier)) showHint('The finest textures and planting load the next time you open the tour.', 5000);
  });
  setBlades(q.blades);
  status.shaded = detail;
  showGraphics();
  // A tour that opened on a lighter level gets its contact shading later. The shaders for it
  // are made in the background, so the change freezes nothing. Auto first has to stay on Ultra.
  let shading = false;
  const startShading = async () => {
    if (detail || !canShade || shading || arriving || graphics !== 'high' || (governor.auto && steady < 10)) return;
    shading = true;
    try {
      await compileInLight(renderer, scene, camera, true, [...arrived(), ...renderCampus.prepare()], () => {});
      if (graphics !== 'high') return;
      detail = true;
      renderCampus.shade();
      mirrorTarget.dispose();
      mirrorTarget = makeMirror();
      redraw = 1;
      governor.rest(2);
    } catch (error) {
      console.warn('Contact shading could not be prepared', error);
    } finally {
      shading = false;
      status.shaded = detail;
    }
  };
  // Once a second: the readout, and the level that Auto will start from next time.
  const everySecond = (now) => {
    if (now - second < 1000) return;
    second = now;
    status.fps = Math.round(governor.fps);
    if (++steady === 20 && governor.auto) store('campus-graphics-learned', graphics);
    if (explorer.matches(':popover-open')) showGraphics();
    startShading();
  };
  const clock = new THREE.Clock();
  const proj = new THREE.Vector3();
  // Measured once per window size; the panels only have a size in aerial mode.
  let controlBoxes = null;
  function controlEdges() {
    if (controlBoxes) return controlBoxes;
    const boxes = [...document.querySelectorAll('.tools')].map(viewBox);
    if (boxes.every(box => box.width)) controlBoxes = boxes;
    return boxes;
  }

  function placeAnchor() {
    const { width: w, height: h } = viewSize();
    for (const {el,point} of pins) {
      el.hidden = mode !== 'aerial' || view !== 'both';
      if(el.hidden) continue;
      projectOnGround(proj.copy(point), camera);
      const x=(proj.x+1)*w/2, y=(1-proj.y)*h/2;
      el.hidden=proj.z>1 || y<110 || y>h-90 || x<15 || x>w-15;
      if(el.hidden) continue;
      // Slide a label left of any control it would cover; the 7 px pointer sits below it.
      const half = el.offsetWidth / 2, top = y - el.offsetHeight - 7, gap = 8;
      let left = Math.min(w-83,Math.max(83,x));
      for (const box of controlEdges()) {
        if (top < box.bottom + gap && y > box.top - gap && left - half < box.right + gap && left + half > box.left - gap) {
          left = box.left - gap - half;
        }
      }
      el.style.transform='translate('+left+'px,'+y+'px) translate(-50%,-100%)';
    }
    if (mode !== 'aerial' || walkBtn.hidden) return;
    projectOnGround(proj.copy(anchor), camera);
    let x = (proj.x * 0.5 + 0.5) * w;
    let y = (-proj.y * 0.5 + 0.5) * h;
    if (proj.z > 1) {
      x = w / 2;
      y = h - 70;
    }
    x = Math.min(Math.max(x, 80), w - 80);
    y = Math.min(Math.max(y, 150), h - 117);
    walkBtn.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
  }

  function followShadow() {
    if (mode === 'aerial' && view !== 'solai') {
      const {x,z}=orbit.target;
      const half=VIEWS[view].shadow[2];
      if(Math.hypot(x-shadowFit.x,z-shadowFit.z)>half*.45) fitShadow(Math.round(x),Math.round(z),half);
      return;
    }
    if (mode !== 'walk' && mode !== 'tour') return;
    const yaw = mode === 'tour' ? camera.rotation.y : walk.yaw;
    const fx = camera.position.x - Math.sin(yaw) * 30;
    const fz = camera.position.z - Math.cos(yaw) * 30;
    if (Math.hypot(fx - shadowFit.x, fz - shadowFit.z) > 35) fitShadow(Math.round(fx), Math.round(fz), 95);
  }

  const casters = [], footprint = { heading: 0, hu: 0, hv: 0 };
  function castMovingShadow() {
    const outdoors = mode === 'walk' && view !== 'solai' && !walk.room && !walk.upperGallery && (walk.ride || walk.thirdPerson);
    if (!outdoors) return movingShadow.update(renderer, null, walk.pos);
    const { ride, mount } = walk, box = ride?.spec.box;
    casters.length = 0;
    if (ride) casters.push(mount.group);
    if (!ride?.spec.cabin) casters.push(avatar.group);
    const paving = pavingRise(walk.pos.x, walk.pos.z);
    if (box) {
      footprint.heading = ride.heading;
      footprint.hu = box.hu * (ride.spec.cabin ? 0.86 : 0.3);
      footprint.hv = box.hv * 0.9;
    }
    movingShadow.update(renderer, casters, walk.pos, walk.ground + paving, box && footprint);
  }

  let coasted = 0;
  const interiorAtWorld = ({ x, z }) => {
    const { u, v } = worldToBlock(x, z);
    return interiorAt(u, v);
  };
  let lastYaw = walk.yaw;
  let lastPitch = walk.pitch;
  let moving = false;
  const CONTROL_PAUSE_MS = 150;
  let idleSince = null;
  function updateTourControls(now = performance.now()) {
    const walking = mode === 'walk' && Boolean(
      walk.held.size || walk.joy.x || walk.joy.y || walk.flight || walk.rolling?.remaining ||
      walk.yaw !== lastYaw || walk.pitch !== lastPitch
    );
    lastYaw = walk.yaw;
    lastPitch = walk.pitch;
    // Touch riders need Horn and Get off while a thumb holds the stick.
    const active = (walking && !(mobile && walk.ride)) || (mode === 'aerial' && (orbiting || Boolean(glide)));
    if (active) idleSince = null;
    if (active === moving) return;
    if (!active) {
      idleSince ??= now;
      if (now - idleSince < CONTROL_PAUSE_MS) return;
    }
    moving = active;
    tour.classList.toggle('moving', moving);
    if (moving) {
      if (explorer.matches(':popover-open')) explorer.hidePopover();
      if (tour.contains(document.activeElement)) canvas.focus({ preventScroll: true });
    }
  }

  // The lighter levels leave out the courtyards and rooms that the walls hide from a walker.
  function hideInside() {
    // The first frames show everything, so nothing waits for its shader later.
    const all = levelSettings(graphics).inside || mode === 'aerial' || (status.frames || 0) < 4;
    const seen = all ? { courts: true, rooms: true } : insideSeenFrom(camera.position.x, camera.position.y, camera.position.z);
    interior.visible = seen.rooms && mode !== 'aerial' && mode !== 'intro';
    if (courts[0].visible === seen.courts) return;
    for (const court of courts) court.visible = seen.courts;
    if (seen.courts) renderer.shadowMap.needsUpdate = true;
  }

  // Fixed frames are compared without waiting for a clock.
  const SHADOW_PAUSE = COMPARE_FRAME ? 0 : 1500;
  let shadowDue = Infinity;

  const dashCard = $('dash-card'), dash = createDashCard(dashCard), speed = $('speed').querySelector('b');
  const updateCarHud = (dt) => {
    // Phones show the speed alone. The dials would hide the road.
    if (mobile) {
      const kmh = walk.ride ? String(Math.round(Math.abs(walk.ride.speed) * 3.6)) : '0';
      if (speed.textContent !== kmh) speed.textContent = kmh;
      return;
    }
    const ride = mode === 'walk' && walk.ride?.spec.cabin && walk.thirdPerson ? walk.ride : null;
    dashCard.hidden = !ride;
    if (ride) dash.update(ride, dt);
  };

  // Live rear-view mirror pass for 1st-person car driving (center + side mirrors share one light 256x112 target).
  let mirrorCam = null;
  // The mirror has to draw with the shaders of the main view. Any other kind of target
  // makes the whole campus compile again, which froze the page on getting in.
  const makeMirror = () => {
    const target = new THREE.WebGLRenderTarget(256, 112, { depthBuffer: true, stencilBuffer: false });
    return detail ? target : likeScreen(renderer, target);
  };
  let mirrorTarget = makeMirror();
  const hangMirror = (mat) => {
    if (mat.map === mirrorTarget.texture) return;
    mat.map = mirrorTarget.texture;
    mat.toneMapped = detail;
    mat.onBeforeCompile = detail ? () => {} : (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', 'diffuseColor *= sRGBTransferEOTF(texture2D(map, vMapUv));');
    };
    mat.needsUpdate = true;
  };
  const mirrorRide = () => (mode === 'walk' && walk.ride?.spec.cabin && !walk.thirdPerson ? walk.ride : null);
  const updateCarMirrors = () => {
    const ride = mirrorRide();
    if (ride) walk.mount?.setDriverGender?.(avatar.gender);
    const mat = ride && walk.mount?.mirrorMat;
    if (!mat) return;
    mirrorCam ??= new THREE.PerspectiveCamera(56, 256 / 112, 0.25, 220);
    hangMirror(mat);
    const sin = Math.sin(ride.heading), cos = Math.cos(ride.heading);
    const carGroup = walk.mount.group, pos = carGroup.position;
    const px = pos.x + sin * 2.05, py = pos.y + 1.28, pz = pos.z + cos * 2.05;
    mirrorCam.position.set(px, py, pz);
    mirrorCam.lookAt(px + sin * 30, py - 0.35, pz + cos * 30);
    const prevVis = carGroup.visible, prevShadow = renderer.shadowMap.needsUpdate, prevTarget = renderer.getRenderTarget();
    carGroup.visible = false;
    // Without shadows the shaders would differ too, so the last shadows stay.
    renderer.shadowMap.needsUpdate = false;
    renderer.setRenderTarget(mirrorTarget);
    renderer.render(scene, mirrorCam);
    renderer.setRenderTarget(prevTarget);
    renderer.shadowMap.needsUpdate = prevShadow;
    carGroup.visible = prevVis;
  };

  function frame(now = performance.now()) {
    // Compare the same instant even if a download spans hundreds of animation ticks.
    if (COMPARE_FRAME && opened && status.frames >= 4 && document.body.dataset.sharp !== '1') return;
    const dt = COMPARE_FRAME ? 1 / 60 : Math.min(clock.getDelta(), 0.1);
    windTime.value += dt;
    nightSky.material.uniforms.time.value = windTime.value;
    pool.update(mode === 'aerial' ? orbit.target : camera.position);
    if (flight) flight.step(dt);
    else if (mode === 'aerial') {
      if (orbit.enabled) {
        stepGlide(dt);
        orbit.update(dt);
      }
      if (clampCamera(camera.position, view==='solai'||view==='theatre' ? [] : OBSTACLES)) orbit.update();
      // Clamp after the last orbit update: a damped pan keeps moving the target
      // inside update, so holding it here keeps every frame inside the campus.
      // Camera and target move together, so the view needs no further update.
      if (view !== 'solai') keepTargetInside(orbit.target, camera.position, BOUND);
    }
    const waits = stillArriving();
    if (!waits) guide.update(dt);
    // Nobody drives on behind the open map.
    if (!waits && !$('map-dialog').open) walk.update(dt);
    orders.update(dt, mode === 'walk' && view !== 'solai');
    washing.update(dt, mode === 'walk' && view !== 'solai');
    if (walk.gesture && walk.gesture.kind !== 'dance') animals.greet();
    const visitor = mode === 'walk' ? walk.pos : mode === 'tour' ? camera.position : null;
    if (view !== 'solai' && animals.update(dt, camera, visitor)) sounds.flap();
    students.update(dt, { visitor, ride: mode === 'walk' ? walk.ride : null, canTalk: mode === 'walk' && !orders.filming, outdoors: view !== 'solai' });
    if (visitor) {
      const indoors = view === 'solai' || Boolean(interiorAtWorld(visitor));
      sounds.update(visitor.x, visitor.z, indoors, windTime.value);
      if (mode === 'walk' && view !== 'solai') campusMap.update(walk.pos.x, walk.pos.z, walk.ride ? walk.ride.heading : walk.yaw);
      if (walk.ride && !walk.vehicle && !walk.ride.pedalling && Math.abs(walk.ride.speed) > 1.5) {
        coasted += Math.abs(walk.ride.speed) * dt;
        if (coasted > 0.45) { coasted = 0; sounds.freewheel(); }
      }
    }
    sounds.engine(mode === 'walk' ? walk.ride : null);
    updateCarHud(dt);
    headlight.update(mode === 'walk' ? walk.ride : null, walk.mount?.group);
    castMovingShadow();
    if (mode === 'walk') for (const turn of world.rotors) turn.update(dt, walk.pos);
    updateTourControls();
    leafBurst.update(dt);
    driftEffects.update(dt, mode === 'walk' ? walk.ride : null, walk.mount?.group.position, look);
    if (mode === 'walk' && walk.room !== lastRoom) {
      if (walk.room === 'lobby' && !lastRoom) showHint('Walk around reception to explore the modelled corridor. Room locations are approximate.', 7500);
      if (walk.room === 'corridor' && lastRoom==='lobby') showHint('Computer lab on your right. Classroom farther along on your left.', 5500);
      lastRoom = walk.room;
      document.body.dataset.currentRoom = walk.room || '';
      status.room = walk.room;
    }
    // A new level comes before the copies are chosen, because its shadows need them all.
    // Frames wait while the campus arrives or shaders are made, which says nothing about the chip.
    if (arriving || shading) governor.rest(2);
    const next = COMPARE_FRAME ? null : governor.sample(now);
    if (next) applyGraphics(next);
    everySecond(now);
    hideInside();
    updateLawn(camera.position);
    specks.update(camera.position, viewSize().height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))), levelSettings(graphics).speck);
    // A plant that changes detail keeps nearly the same shadow, so gather several changes
    // into one redraw. Doing it at each one made walking stutter every few steps.
    followShadow();
    if (now >= shadowDue) renderer.shadowMap.needsUpdate = true;
    if (renderer.shadowMap.needsUpdate) shadowDue = Infinity;
    // Shadows and the mirrors of a car also need what stands behind the camera.
    if (updateNearby(camera.position, camera, renderer.shadowMap.needsUpdate || renderer.shadowMap.autoUpdate || Boolean(mirrorRide()))) shadowDue = Math.min(shadowDue, now + SHADOW_PAUSE);
    placeAnchor();
    if (settled()) return;
    updateCarMirrors();
    renderCampus();
    captureReportView(canvas);
    status.frames = (status.frames || 0) + 1;
    status.calls = renderer.info.render.calls;
    status.triangles = renderer.info.render.triangles;
    status.pixelRatio = renderer.getPixelRatio();
    if (mode === 'walk') status.position = [camera.position.x, camera.position.z].map((v) => +v.toFixed(2));
    if (status.frames === 3) {
      status.ready = true;
      document.body.dataset.ready = '1';
      $('loader').classList.add('ready');
      // A phone that opens the plain link waits for a tap. Links to a place or a view open at once.
      if (onFoot && mobile && !params.has('mode') && !params.has('focus')) offerStart();
      else leaveLoader();
      if (params.has('shot')) $('loader').remove();
      if (autowalk && mode === 'walk') {
        if(params.has('jumpTest')){
          cam3rdBtn.click();
          const third = walk.thirdPerson && cam3rdBtn.getAttribute('aria-pressed') === 'true';
          cam1stBtn.click();
          canvas.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', bubbles: true }));
          updateTourControls();
          document.body.dataset.controlsOk = String(third && !walk.thirdPerson &&
            walkActions.getClientRects().length && tour.classList.contains('moving'));
          canvas.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW', bubbles: true }));
          const stoppedAt = performance.now();
          updateTourControls(stoppedAt);
          updateTourControls(stoppedAt + 100);
          const heldHidden = tour.classList.contains('moving');
          updateTourControls(stoppedAt + 200);
          document.body.dataset.restored = String(heldHidden && !tour.classList.contains('moving'));
          const toggleCamera = () => canvas.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyV', bubbles: true }));
          toggleCamera();
          const switched = walk.thirdPerson && cam3rdBtn.getAttribute('aria-pressed') === 'true';
          toggleCamera();
          const cameraKey = perspective.querySelector('kbd');
          document.body.dataset.cameraKey = String(switched && !walk.thirdPerson &&
            cam1stBtn.getAttribute('aria-pressed') === 'true' && cameraKey.textContent === 'V' && cameraKey.offsetWidth > 0);
          femaleBtn.click();
          const switchedFemale = femaleBtn.getAttribute('aria-pressed') === 'true' && maleBtn.getAttribute('aria-pressed') === 'false';
          canvas.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP', bubbles: true }));
          const avatarKey = walkToggles.querySelector('kbd');
          document.body.dataset.avatarToggle = String(walkToggles.getClientRects().length > 0 && switchedFemale &&
            maleBtn.getAttribute('aria-pressed') === 'true' && femaleBtn.getAttribute('aria-pressed') === 'false' &&
            avatarKey?.textContent === 'P' && avatarKey.offsetWidth > 0);
          // Synthetic clicks have no user activation for native pointer lock.
          const yaw = walk.yaw;
          canvas.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
          canvas.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
          canvas.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, movementX: 20 }));
          const looking = walk.yaw !== yaw && getComputedStyle(canvas).cursor === 'none';
          canvas.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', bubbles: true }));
          const stopped = walk.yaw;
          canvas.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, movementX: 20 }));
          document.body.dataset.mouseOk = String(looking && walk.yaw === stopped &&
            getComputedStyle(canvas).cursor !== 'none');
          walk.yaw = yaw;
          const base=camera.position.y;
          const space=new KeyboardEvent('keydown',{code:'Space',bubbles:true,cancelable:true});
          document.activeElement.dispatchEvent(space);
          walk.update(.32);
          const peak=camera.position.y-base;
          walk.update(.4);
          jumpBtn.dispatchEvent(new PointerEvent('pointerdown',{pointerType:'touch',button:0}));
          walk.update(.32);
          const tap=camera.position.y-base;
          walk.update(.4);
          document.body.dataset.jumpOk=String(space.defaultPrevented && !jumpBtn.hidden &&
            peak>.50 && tap>.50 && Math.abs(camera.position.y-base)<.001 && mode==='walk');
        }
        walk.held.add('f');
        // Records every room passed and the highest eye level, so a test can
        // prove the player walked in through the doors and back out again.
        const rooms = new Set();
        let eye = 0;
        const stride = (seconds) => {
          for (let i = 0; i < seconds * 20; i++) {
            walk.update(0.05);
            rooms.add(walk.room || 'outside');
            eye = Math.max(eye, camera.position.y);
          }
        };
        stride(autowalk);
        if (walkBack) {
          document.body.dataset.turned = [camera.position.x, camera.position.z].map((v) => v.toFixed(2)).join(',');
          walk.yaw += Math.PI;
          stride(walkBack);
        }
        walk.held.delete('f');
        document.body.dataset.rooms = [...rooms].join(',');
        document.body.dataset.eye = eye.toFixed(2);
        document.body.dataset.room = walk.room || 'outside';
        document.body.dataset.walked = [camera.position.x, camera.position.z].map((v) => v.toFixed(2)).join(',');
      }
      if (params.get('flow') === '1') {
        // Exercise the physical route using the same collision world as the player.
        // Students are left out, because they move and these checks jump along a fixed line.
        world.people = [];
        const p = {...SPAWN.ring};
        const path = [{x:0,z:93},{x:21,z:93},{x:21,z:102},{x:102,z:102},{x:102,z:0}];
        for(let i=1;i<=28;i++) {
          const a=i*Math.PI/72;
          path.push({x:102*Math.cos(a),z:-102*Math.sin(a)});
        }
        path.push(...YARD_LINK.slice(1),...[...SIDE_ROAD.line].reverse());
        for(let i=0;i<=10;i++) {
          const a=Math.PI/3+i*Math.PI/60;
          path.push(blockToWorld(37+48*Math.sin(a),48*Math.cos(a)));
        }
        path.push(SPAWN.block);
        let error=0;
        for(const point of path) {
          move(p,point.x-p.x,point.z-p.z,.35,world);
          error=Math.max(error,Math.hypot(p.x-point.x,p.z-point.z));
        }
        document.body.dataset.routeError=error.toFixed(3);
        const visitor={...SPAWN.secGate};
        const toDoors=DOOR_ROUTE.map(([u,v])=>blockToWorld(u,v));
        const route=[...toDoors,...toDoors.slice(0,-1).reverse()];
        for(let i=0;i<=30;i++) {
          const a=i*Math.PI/60;
          route.push(drivePoint(-a,DRIVE.R));
        }
        // Step onto the bench walk, follow it round the garden towards the doors,
        // then walk its full length back to the canteen end.
        const onWalk=(s,w)=>{ const p=walkPoint(s,w); return blockToWorld(p.u,p.v); };
        for(let s=WALK.run;s<WALK.end-.5;s+=.5) route.push(onWalk(s,benchLane(s)));
        for(let s=WALK.end-.5;s>0;s-=.5) route.push(onWalk(s,benchLane(s)));
        route.push(onWalk(0,benchLane(0)),onWalk(-.6,3.3));
        route.push(...[[-25,-51.5],[-36,-51.5],[-36,-64.4],[-66,-64.4]]
          .map(([u,v])=>blockToWorld(u,v)),SPAWN.secFood);
        // Cross between the tilted supports and return to the service aisle.
        route.push(diningPoint(-15,-4.4), diningPoint(15,-4.4),
          diningPoint(15,3), diningPoint(0,3), diningPoint(0,6.85), diningPoint(0,3),
          diningPoint(-15,3), diningPoint(-15,6.85), diningPoint(12,6.85));
        let deviation=0;
        for(const pt of route) {
          move(visitor,pt.x-visitor.x,pt.z-visitor.z,.35,world);
          deviation=Math.max(deviation,Math.hypot(visitor.x-pt.x,visitor.z-pt.z));
        }
        document.body.dataset.canteenError=deviation.toFixed(3);
        let tourError=0;
        for(const {path} of TOUR_STOPS) {
          const guest={...path[0]};
          for(const point of path) {
            move(guest,point.x-guest.x,point.z-guest.z,.35,world);
            tourError=Math.max(tourError,Math.hypot(guest.x-point.x,guest.z-point.z));
          }
        }
        document.body.dataset.tourError=tourError.toFixed(3);
        const blockedStops = Object.entries(SPAWN).filter(([,stop]) => {
          const test = resolve({...stop}, .35, world);
          return Math.hypot(test.x-stop.x, test.z-stop.z) > .01;
        });
        document.body.dataset.blockedStops = blockedStops.map(([name]) => name).join(',') || 'none';
        let accessError=0;
        const rampV = -(COLLEGE_ENTRY.rampX0 + COLLEGE_ENTRY.rampX1) / 2;
        const landingU = COLLEGE_ENTRY.originU + COLLEGE_ENTRY.landingEnd - .43;
        for(const route of [
          [[67,rampV],[landingU,rampV],[landingU,0],[59,0],[landingU,0],[landingU,rampV],[67,rampV]],
          [[39.3,0],[39.3,-2.5],[39.3,0],[38.1,0],[38.1,2.6],[38.1,0]],
          [[-43.3,-11.95],[-43.3,11],[-43.3,-11.95]]
        ]) {
          const visitor=blockToWorld(...route[0]);
          for(const point of route.slice(1)) {
            const goal=blockToWorld(...point);
            move(visitor,goal.x-visitor.x,goal.z-visitor.z,.35,world);
            accessError=Math.max(accessError,Math.hypot(goal.x-visitor.x,goal.z-visitor.z));
          }
        }
        document.body.dataset.accessError=accessError.toFixed(3);
        // In through the doors, round the lobby, down the corridor and back out.
        const indoor = [
          ...DOOR_ROUTE, [63,0], [55,0], [55,-5.9], [50.7,-5.9], [50.7,-5], [48,-5], [45,0],
          [39,0], [37,0], [34.3,0], [38,0], [45,0],
          [48,5], [50.7,5], [50.7,5.9], [55,5.9], [55,0], [60,0], ...DOOR_ROUTE.slice().reverse(),
        ].map(([u,v]) => blockToWorld(u,v));
        let lobbyError=0;
        const visited=new Set();
        for(const point of indoor) {
          move(p,point.x-p.x,point.z-p.z,.35,world);
          lobbyError=Math.max(lobbyError,Math.hypot(p.x-point.x,p.z-point.z));
          const l=worldToBlock(p.x,p.z);
          visited.add(interiorAt(l.u,l.v)||'outside');
        }
        document.body.dataset.lobbyError=lobbyError.toFixed(3);
        document.body.dataset.visited=[...visited].join(',');
        // The glass must stop a walker beside the doors.
        const wall={...blockToWorld(66,8)};
        const into=blockToWorld(50,8);
        move(wall,into.x-wall.x,into.z-wall.z,.35,world);
        const stopped=worldToBlock(wall.x,wall.z);
        document.body.dataset.glassStop=Math.hypot(stopped.u-BLOCK.drum.u,stopped.v-BLOCK.drum.v).toFixed(2);
        const settle = () => {
          while (flight) flight.step(0.05);
        };
        const seen = [mode];
        const startPosition = camera.position.clone();
        const radius = orbit.getDistance();
        // The loader is still fading this early and would swallow every tap.
        $('loader').remove();
        const controls = [...document.querySelectorAll('.tools')];
        const overlaps = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
        document.body.dataset.aerialClear = String(!walkActions.getClientRects().length &&
          !perspective.getClientRects().length && !aerialBtn.getClientRects().length && !walkToggles.getClientRects().length);
        let labelsClear = true;
        let turnsEveryTap = true;
        // Tap the arrow centres a full turn each way, as a finger would, so a label drawn over them is caught.
        for (const [id, sign] of [['orbit-left', -1], ['orbit-right', 1]]) {
          for (let i = 0; i < 24; i++) {
            placeAnchor();
            labelsClear &&= pins.every(({el}) => el.hidden ||
              controls.every(c => !overlaps(el.getBoundingClientRect(), c.getBoundingClientRect())));
            const before = orbit.getAzimuthalAngle();
            const box = $(id).getBoundingClientRect();
            document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)
              ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
            turnsEveryTap &&= sign * Math.sin(orbit.getAzimuthalAngle() - before) > .2 &&
              mode === 'aerial' && !flight && Math.abs(orbit.getDistance() - radius) < .001;
          }
        }
        const restored = camera.position.distanceTo(startPosition) < .001;
        const target = params.get('to');
        if (VIEWS[target]) {
          goToView(target);
          settle();
          seen.push(`${mode}:${view}`);
        }
        if (view === 'solai' || VIEWS[view].walkFirst) enterWalk();
        else $('drop-walker').click();
        settle();
        document.body.dataset.orbitOk = labelsClear && turnsEveryTap && restored && !$('orbit-left').getClientRects().length;
        seen.push(mode, camera.position.y.toFixed(2), camera.position.x.toFixed(0), camera.position.z.toFixed(0));
        enterAerial();
        settle();
        seen.push(mode, camera.position.y.toFixed(2));
        goToView('both');
        settle();
        seen.push(`${mode}:${view}`);
        document.body.dataset.flow = seen.join(',');
      }
    }
    if (status.frames === captureAt) document.body.dataset.capture = canvas.toDataURL('image/png');
    if (status.frames % 10 === 3) {
      Object.assign(document.body.dataset, {
        calls: status.calls,
        triangles: status.triangles,
        errors: status.errors.length,
        quality: q.tier,
        frames: status.frames,
        colliders: status.colliders,
      });
      if (status.errors.length) document.body.dataset.firstError = status.errors[0].slice(0, 300);
    }
    if (status.frames === (COMPARE_FRAME || stopAt)) renderer.setAnimationLoop(null);
  }
  const autowalk = Number(params.get('autowalk')) || 0;
  const walkBack = Number(params.get('back')) || 0;
  const captureAt = params.has('capture') ? Number(params.get('capture')) || 8 : -1;
  const stopAt = Number(params.get('frames')) || (captureAt > 0 ? captureAt : -1);
  // While the rest arrives, an unchanged picture is left alone. That frees the
  // graphics card for the work.
  const drawn = { at: new THREE.Vector3(), turn: new THREE.Quaternion() };
  const settled = () => {
    // A capture wants only the finished picture. Drawing each step in software takes over 20 minutes.
    if (captureAt > 0 && opened && status.frames > 3 && document.body.dataset.sharp !== '1') return true;
    if (!arriving || (status.frames || 0) < 4 || mode !== 'aerial' || flight) return false;
    if (!redraw && !renderer.shadowMap.needsUpdate && !document.querySelector('dialog[open]') && camera.position.distanceToSquared(drawn.at) < 1e-6 && camera.quaternion.angleTo(drawn.turn) < 1e-5) return true;
    redraw = 0;
    drawn.at.copy(camera.position);
    drawn.turn.copy(camera.quaternion);
    return false;
  };
  // A hidden tab draws nothing, and its campus still arrives.
  const nextDraw = () => new Promise((done) => {
    redraw = 1;
    requestAnimationFrame(() => setTimeout(done));
    setTimeout(done, 500);
  });
  async function openingView() {
    const first = [];
    scene.traverseVisible((o) => { if (o.material && o.layers.mask) first.push(o); });
    await Promise.all([opened.painted(), compileAhead(renderer, scene, camera, detail, first)]);
    status.photos = true;
    renderer.shadowMap.needsUpdate = true;
  }
  async function restOfCampus() {
    const ahead = new THREE.Vector3();
    await opened.whole({
      focus: () => {
        if (goal) return goal;
        if (mode === 'aerial' || mode === 'flying') return orbit.target;
        return camera.getWorldDirection(ahead).multiplyScalar(30).add(camera.position);
      },
      ready: async (meshes) => {
        // Shaders depend on what a mesh carries, so they wait for the shapes.
        await compileAhead(renderer, scene, camera, detail, meshes);
        await uploadAhead(renderer, scene, camera, detail, meshes);
        for (const o of meshes) {
          o.layers.set(0);
          // A shadow comes with its mesh, not after it.
          if (o.castShadow) renderer.shadowMap.needsUpdate = true;
        }
        specks.add(meshes);
        await nextDraw();
      },
      pause: breathe,
      trouble: () => { if (goal && !startingOver && !offline()) showHint('The connection is slow. Still trying to load this place.', 60000); },
    });
    if (relit) reflect();
    arriving = false;
    if (!opened.has(orbit.target, Infinity)) console.error('Parts of the saved campus could not be loaded');
    document.body.dataset.whole = '1';
    // A capture compares fixed frames and must not change meanwhile.
    if (captureAt < 0) await prepareRides();
    // Full-size surfaces are the largest download, so phones and saved data go without.
    if (!mobile && !navigator.connection?.saveData) {
      // Once they are here, the still picture waits again, so the swap takes a moment only.
      await opened.sharpen(() => {
        arriving = true;
        return idle(renderer);
      }).catch((error) => console.warn('Full-size surfaces unavailable', error));
      arriving = false;
    }
    document.body.dataset.sharp = '1';
    if (captureAt < 0) await prepareLooks();
  }
  // Gets the things ready that nobody sees at first, so their first use freezes nothing.
  async function prepareRides() {
    for (const { mirrorMat } of await garage.prepare(breathe)) if (mirrorMat) hangMirror(mirrorMat);
    // What the visitor sees has its shaders already.
    const fresh = arrived().filter((o) => [].concat(o.material).some((m) => !renderer.properties.get(m).currentProgram));
    await compileAhead(renderer, scene, camera, detail, fresh);
  }
  // Phones prepare another light when it is asked for, to spare their memory.
  async function prepareLooks() {
    if (!mobile) for (const key of LOOK_KEYS) if (key !== look) await prepareLook(key);
    document.body.dataset.prepared = '1';
  }
  // Photographed surfaces arrive after the first view. The generated ones stay if they cannot load.
  const photographed = opened || params.get('photos') === '0' ? Promise.resolve() : loadSurfacePhotos(q.tier).then((photos) => {
    if (!photos) return;
    applySurfacePhotos(photos, built.tex, scene);
    lookCtx.dome = photoSky(photos.sky);
    scene.add(lookCtx.dome);
    photographDay(look, lookCtx);
    reflect();
    governor.rest(3);
    status.photos = true;
  }).catch((error) => console.warn('Surface photos unavailable', error));
  if (opened) {
    try {
      await openingView();
    } catch (error) {
      // Nothing is on screen yet, so the page starts again and builds its own campus.
      console.warn('The saved campus did not open', error);
      buildInstead();
      return;
    }
  }
  if (captureAt > 0) await photographed;
  renderer.setAnimationLoop(frame);
  if (opened) restOfCampus().catch((error) => console.error('The rest of the campus did not load', error));
  if (SAVE_CAMPUS && saving) window.__saveCampus = async () => {
    await photographed;
    if (!status.photos || look !== 'day') throw new Error('Save the campus by day and with its photographs');
    renderer.setAnimationLoop(null);
    // The files hold every copy, also those outside this picture or too small for it.
    updateNearby(camera.position);
    specks.update(camera.position, 1, 0);
    return captureCampus({ campus: { group: campus, world: { ...world, circles: fixedCircles }, interior, ...built }, scene, renderer, sky: lookCtx.dome.material.uniforms.map.value, stamp, send: async (name, body) => {
      const { ok } = await fetch(`/save/${name}`, { method: 'POST', body });
      if (!ok) throw new Error(`Could not store ${name}`);
    } });
  };

  let turnTold = false;
  const fit = () => {
    controlBoxes = null;
    const { width, height } = viewSize();
    camera.aspect = width / height;
    camera.fov = viewFov(camera.aspect);
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
    redraw = 1;
  };
  phoneView = createPhoneView({ touch: mobile, onChange(sideways) {
    fit();
    if (!sideways) return $('turn-phone').classList.remove('show');
    if (turnTold) return;
    turnTold = true;
    $('turn-phone').querySelector('span').textContent = 'Turn your phone';
    $('turn-phone').classList.add('show');
    setTimeout(() => $('turn-phone').classList.remove('show'), 4500);
  } });
  if (mobile) {
    explorer.prepend(walkToggles, $('sound'), aerialBtn);
    const full = $('full-screen');
    const syncFull = () => { full.hidden = Boolean(document.fullscreenElement) || !(phoneView.canFill || phoneView.needsHomeScreen); };
    syncFull();
    document.addEventListener('fullscreenchange', syncFull);
    full.addEventListener('click', () => {
      explorer.hidePopover();
      if (phoneView.canFill) phoneView.fillScreen();
      else homeScreenTip();
    });
    aerialBtn.addEventListener('click', () => { if (explorer.matches(':popover-open')) explorer.hidePopover(); });
    $('report-open').addEventListener('click', phoneView.allowUpright);
    $('report-dialog').addEventListener('close', phoneView.keepLandscape);
  }
  status.blockCentre = [BLOCK.x, BLOCK.z];
  // The file-only companion asks for a single surface hit on demand.
  // No per-frame picking or photo metadata in the hosted tour.
  if (location.protocol === 'file:') {
    status.inspectPoint = (x,y) => {
      const rect=canvas.getBoundingClientRect();
      const ray=new THREE.Raycaster();
      ray.setFromCamera({x:2*(x-rect.left)/rect.width-1,y:1-2*(y-rect.top)/rect.height},camera);
      ray.near=camera.near;
      ray.far=1200;
      const targets=[];
      scene.traverseVisible(o=>{
        if(o.isMesh && !o.isSky && o.material?.visible!==false) targets.push(o);
      });
      const hit=hitOnGround(ray,camera,()=>ray.intersectObjects(targets,false)[0]);
      if(!hit) return null;
      const p=hit.point;
      const names=[];
      for(let obj=hit.object; obj; obj=obj.parent) if(obj.name) names.push(obj.name);
      const local=worldToBlock(p.x,p.z);
      return {point:p,local,names,room:interiorAt(local.u,local.v)};
    };
    status.referenceTargets=Object.fromEntries(Object.entries(VIEWS).map(([key,v])=>[key,v.target]));
  }
}

requestAnimationFrame(() =>
  setTimeout(() => {
    boot().catch((err) => {
      status.errors.push(String(err && err.stack ? err.stack : err));
      document.body.dataset.errors = String(status.errors.length);
      document.body.dataset.firstError = String(err && err.message).slice(0, 300);
      $('loader').classList.replace('lit', 'failed') || $('loader').classList.add('failed');
      $('loader').querySelector('p').textContent = 'This browser could not start the 3D view. Try a recent Chrome, Edge, Safari or Firefox.';
      throw err;
    });
  }, 30),
);
