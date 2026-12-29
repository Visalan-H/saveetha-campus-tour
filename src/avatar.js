import * as THREE from 'three';
import { figureShapes } from './figure.js';
import { moveBlend, movePose } from './moves.js';
import { riderPose, bikeBumpLift, bikeBumpPitch, bikeBumpRoll, bikeBraceLean, bikeFallRoll, bikeFallDrop } from './bicycle.js';

const PALETTES = {
  male: {
    skin: 0xb8835c,
    hair: 0x0e0c0c,
    top: 0x4d7c3f, // sap green oversized tee
    sleeveInner: 0xf8fafc, // white full sleeves
    accent: 0x3b6230,
    bottom: 0x232a36, // dark denim
    shoe: 0xb9bcc0,
  },
  female: {
    skin: 0xc6936c,
    hair: 0x0e0c0c,
    top: 0xf8fafc, // white shirt
    sleeveInner: 0xf8fafc,
    accent: 0xe2e8f0,
    bottom: 0x232a36, // dark denim
    shoe: 0xf8fafc,
  },
};

function makeStarGeometry(outerR = 0.068, innerR = 0.03) {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = (i * Math.PI) / 5 + Math.PI / 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return new THREE.ShapeGeometry(shape);
}

function makeLeafGeometry(len = 0.11, wid = 0.055) {
  const shape = new THREE.Shape();
  shape.moveTo(0, -len * 0.5);
  shape.quadraticCurveTo(wid, -len * 0.05, 0, len * 0.55);
  shape.quadraticCurveTo(-wid, -len * 0.05, 0, -len * 0.5);
  return new THREE.ShapeGeometry(shape, 5);
}

// Limb lengths the seated pose solves against, matching the meshes below.
const THIGH = 0.4;
const SHIN_TO_SOLE = 0.4325;
const UPPER_ARM = 0.27;
const FOREARM = 0.26;
const SHOULDER = 0.45;
const SIT_HIP = 0.095;
// Thigh angle that carries the soles over the seat while turning round on it.
const LIFTED_SLOPE = -1.12;

// Arms resting beside the hips.
const SEAT_ARM = { shoulder: -0.16, elbow: 0.18, spread: 0.26 };

// Right-arm joints that bring the hand under a plate or glass, down to the food
// and up to the mouth. The left arm mirrors yaw and roll.
const HOLD_ARM = { ShPitch: 0.29, ShYaw: 0.89, ShRoll: 0.32, Elbow: 1.43 };
const DIP_ARM = { ShPitch: 0.71, ShYaw: 1.35, ShRoll: 0.31, Elbow: 1.03 };
const MOUTH_ARM = { ShPitch: 1.5, ShYaw: 1.47, ShRoll: 0.71, Elbow: 1.56 };

// Builds a student with articulated two-segment arms and legs, male and female
// outfits, and a halo of spinning dizzy stars on obstacle hits.
export function createWalkerAvatar(initialGender = 'male', palette = null) {
  const group = new THREE.Group();
  group.name = 'walker-avatar';
  group.visible = false;

  const mats = {
    skin: new THREE.MeshStandardMaterial({ roughness: 0.58, metalness: 0 }),
    // The face shades its own lips and eye sockets on top of the skin colour.
    face: new THREE.MeshStandardMaterial({ roughness: 0.56, metalness: 0, vertexColors: true }),
    eyes: new THREE.MeshStandardMaterial({ roughness: 0.22, metalness: 0, vertexColors: true }),
    hair: new THREE.MeshStandardMaterial({ roughness: 0.48, metalness: 0 }),
    sole: new THREE.MeshStandardMaterial({ color: 0xe6e3db, roughness: 0.75, metalness: 0 }),
    top: new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0 }),
    sleeveInner: new THREE.MeshStandardMaterial({ roughness: 0.78, metalness: 0 }),
    accent: new THREE.MeshStandardMaterial({ roughness: 0.72, metalness: 0 }),
    bottom: new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0 }),
    shoe: new THREE.MeshStandardMaterial({ roughness: 0.68, metalness: 0.05 }),
    star: new THREE.MeshBasicMaterial({ color: 0xfde047, side: THREE.DoubleSide }),
    leaf: new THREE.MeshBasicMaterial({ color: 0x52a33a, side: THREE.DoubleSide }),
    drop: new THREE.MeshBasicMaterial({ color: 0xdbeafe, transparent: true, opacity: 0.72, depthWrite: false }),
  };
  const baseColors = {
    skin: new THREE.Color(),
    top: new THREE.Color(),
    sleeveInner: new THREE.Color(),
    accent: new THREE.Color(),
    bottom: new THREE.Color(),
    shoe: new THREE.Color(),
  };
  const wetTint = new THREE.Color(0x5f7384);
  const workColor = new THREE.Color();

  const shape = figureShapes();
  const place = (parent, geometry, material, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  };

  const pivot = new THREE.Group();
  pivot.position.y = 0.8;
  group.add(pivot);

  const body = new THREE.Group();
  pivot.add(body);

  function buildLeg(xOff) {
    const hip = new THREE.Group();
    hip.position.set(xOff, 0, 0);
    place(hip, shape.thigh, mats.bottom);
    const knee = new THREE.Group();
    knee.position.y = -0.4;
    place(knee, shape.shin, mats.bottom);
    const ankle = new THREE.Group();
    ankle.position.y = -0.37;
    knee.add(ankle);
    place(ankle, shape.shoe, mats.shoe, 0, 0.37);
    place(ankle, shape.sole, mats.sole, 0, 0.37);

    hip.add(knee);
    body.add(hip);
    return { hip, knee, ankle };
  }

  const leftLeg = buildLeg(-0.082);
  const rightLeg = buildLeg(0.082);

  const torso = new THREE.Group();
  body.add(torso);

  place(body, shape.pelvis, mats.bottom);
  const chest = place(torso, shape.chestMale, mats.top);
  place(torso, shape.collar, mats.accent, 0, 0.526, 0.01);

  function buildArm(xOff) {
    const shoulder = new THREE.Group();
    shoulder.position.set(xOff, 0.45, 0);

    // Male: loose short sleeve over a full white sleeve.
    const teeSleeve = place(shoulder, shape.teeSleeve, mats.top);
    const upper = place(shoulder, shape.longSleeve, mats.sleeveInner);
    const elbow = new THREE.Group();
    elbow.position.y = -0.27;
    const forearm = place(elbow, shape.forearm, mats.sleeveInner);
    // Female: full-length white sleeve that widens from elbow to wrist.
    const flareSleeve = place(elbow, shape.flareSleeve, mats.top);
    const hand = place(elbow, xOff < 0 ? shape.handLeft : shape.handRight, mats.skin, 0, -0.26);

    shoulder.add(elbow);
    torso.add(shoulder);
    return { shoulder, elbow, hand, teeSleeve, flareSleeve, upper, forearm };
  }

  const leftArm = buildArm(-0.26);
  const rightArm = buildArm(0.26);

  const headGroup = new THREE.Group();
  headGroup.position.y = 0.508;
  headGroup.scale.setScalar(1.07);
  torso.add(headGroup);

  place(headGroup, shape.neck, mats.skin);
  place(headGroup, shape.head, mats.face);
  place(headGroup, shape.lids, mats.face);
  place(headGroup, shape.eyes, mats.eyes);
  const hair = place(headGroup, shape.hairMale, mats.hair);

  // Female ponytail tied at the back of the crown.
  const ponytail = new THREE.Group();
  ponytail.position.set(0, 0.225, 0.112);
  place(ponytail, shape.band, mats.accent);
  place(ponytail, shape.tail, mats.hair);
  headGroup.add(ponytail);

  // Spinning golden stars orbiting above the head for 0.5 s on obstacle hits.
  const dizzyHalo = new THREE.Group();
  dizzyHalo.name = 'dizzy-stars';
  dizzyHalo.position.y = 0.45;
  dizzyHalo.visible = false;
  const starGeo = makeStarGeometry();
  const starMeshes = [];
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI * 2) / 4;
    const star = new THREE.Mesh(starGeo, mats.star);
    star.position.set(Math.cos(angle) * 0.28, 0, Math.sin(angle) * 0.28);
    dizzyHalo.add(star);
    starMeshes.push(star);
  }
  headGroup.add(dizzyHalo);

  // Spinning green leaves orbiting above the head when jumping into tall bushes.
  const leafHalo = new THREE.Group();
  leafHalo.name = 'leaf-halo';
  leafHalo.position.y = 0.45;
  leafHalo.visible = false;
  const leafGeo = makeLeafGeometry();
  const leafMeshes = [];
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI * 2) / 4;
    const leaf = new THREE.Mesh(leafGeo, mats.leaf);
    leaf.position.set(Math.cos(angle) * 0.29, 0, Math.sin(angle) * 0.29);
    leafHalo.add(leaf);
    leafMeshes.push(leaf);
  }
  headGroup.add(leafHalo);

  // Subtle falling water droplets shown on the avatar while wet from lawn sprinklers.
  const dropGroup = new THREE.Group();
  dropGroup.visible = false;
  let dropClock = 0;
  const dropGeo = new THREE.OctahedronGeometry(0.014, 0);
  dropGeo.scale(0.65, 1.5, 0.65);
  const drops = Array.from({ length: 10 }, (_, i) => {
    const m = new THREE.Mesh(dropGeo, mats.drop);
    const a = (i / 10) * Math.PI * 2;
    m.userData = { a, r: 0.14 + (i % 3) * 0.045, phase: i * 0.37, band: i % 3 };
    dropGroup.add(m);
    return m;
  });
  body.add(dropGroup);

  let gender = 'male';
  function setGender(next) {
    gender = next === 'female' ? 'female' : 'male';
    const pal = palette || PALETTES[gender];
    baseColors.skin.setHex(pal.skin);
    baseColors.top.setHex(pal.top);
    baseColors.sleeveInner.setHex(pal.sleeveInner);
    baseColors.accent.setHex(pal.accent);
    baseColors.bottom.setHex(pal.bottom);
    baseColors.shoe.setHex(pal.shoe);
    mats.skin.color.copy(baseColors.skin);
    mats.face.color.copy(baseColors.skin);
    mats.hair.color.setHex(pal.hair);
    mats.top.color.copy(baseColors.top);
    mats.sleeveInner.color.copy(baseColors.sleeveInner);
    mats.accent.color.copy(baseColors.accent);
    mats.bottom.color.copy(baseColors.bottom);
    mats.shoe.color.copy(baseColors.shoe);

    const isFemale = gender === 'female';
    ponytail.visible = isFemale;
    // Male: loose tee. Female: fitted white shirt.
    chest.geometry = isFemale ? shape.chestFemale : shape.chestMale;
    hair.geometry = isFemale ? shape.hairFemale : shape.hairMale;
    leftArm.shoulder.position.x = isFemale ? -0.155 : -0.186;
    rightArm.shoulder.position.x = isFemale ? 0.155 : 0.186;

    for (const arm of [leftArm, rightArm]) {
      arm.teeSleeve.visible = !isFemale;
      arm.flareSleeve.visible = isFemale;
      arm.forearm.visible = !isFemale;
      // Both have full-length white sleeves: fitted under the male tee, flared at the cuff for female.
      arm.upper.material = mats.sleeveInner;
      arm.forearm.material = mats.sleeveInner;
    }
    return gender;
  }

  setGender(initialGender);

  const mix = (a, b, t) => a + (b - a) * t;
  const gripTarget = new THREE.Vector3(), steerAxis = new THREE.Vector3(), steerCentre = new THREE.Vector3();
  const reachTo = new THREE.Vector3(), reachArm = new THREE.Vector3(), reachPole = new THREE.Vector3(), reachCross = new THREE.Vector3();
  const reachTurn = new THREE.Quaternion(), reachSwing = new THREE.Quaternion();
  const pose = {
    speed: 0,
    hipX: 0,
    hipY: 0.8,
    hipZ: 0,
    torsoTilt: 0,
    torsoYaw: 0,
    lThigh: 0,
    rThigh: 0,
    lShin: 0,
    rShin: 0,
    lShPitch: 0,
    rShPitch: 0,
    lShRoll: -0.12,
    rShRoll: 0.12,
    lShYaw: 0,
    rShYaw: 0,
    lElbow: 0.12,
    rElbow: 0.12,
    knees: 0,
    headNod: 0,
    headTilt: 0,
    landSquash: 0,
    wasAirborne: false,
  };

  function update(state, dt = 1 / 60) {
    const {
      x,
      y,
      z,
      yaw,
      speed,
      runPhase,
      flight,
      ground,
      rolling,
      rollBlend,
      strideProgress = 0,
      strideBlend = 0,
      stumbleFrac = 0,
      stumbleStrength = 0,
      stumbleSide = 1,
      stumbleDir = 1,
      bushBend = 0,
      sprayFlinch = 0,
      wetness = 0,
      wetLegs = 0,
      wetTorso = 0,
      wetHead = 0,
      inSpray = false,
      turnstilePush = 0,
      sitBlend = 0,
      sitPose = 'lap',
      sitDrop = 0.5,
      legLift = 0,
      sitTime = 0,
      wobbleTimer = 0,
      starTimer = 0,
      stunDuration,
      leafHaloTimer = 0,
      leafHaloDuration = 0.85,
      ride = null,
      gesture = null,
      carry = null,
      joints = null,
    } = state;

    group.position.set(x, y + (ride ? bikeBumpLift(ride) + bikeFallDrop(ride) : 0), z);
    const rideRoll = ride ? (ride.fallen ? bikeFallRoll(ride) : ride.lean + bikeBumpRoll(ride) + bikeBraceLean(ride)) : 0;
    group.rotation.set(ride ? bikeBumpPitch(ride) : 0, yaw, rideRoll, 'YXZ');

    const step = dt > 0 ? Math.min(dt, 0.05) : 0;
    const damp = (rate) => (step > 0 ? 1 - Math.exp(-rate * step) : 1);
    // Sitting already eases in and out, so the joints follow it without a second lag.
    const kLimb = mix(damp(18), 1, sitBlend);
    const kMove = damp(12);

    // Trigger a soft landing cushion squash right as the avatar touches down.
    const airborne = Boolean(flight);
    if (pose.wasAirborne && !airborne && !rolling) pose.landSquash = 1;
    pose.wasAirborne = airborne;
    pose.landSquash = Math.max(0, pose.landSquash - step * 6.5);
    pose.speed = mix(pose.speed, Math.min(1, speed), kMove);

    const runS = Math.sin(runPhase);
    const runC = Math.cos(runPhase);
    const moveAmt = pose.speed;
    const wobbleFrac = stunDuration > 0 ? Math.max(0, wobbleTimer / stunDuration) : 0;
    const starFrac = stunDuration > 0 ? Math.max(0, starTimer / stunDuration) : 0;
    const stunWobble = wobbleFrac > 0 ? Math.sin(wobbleFrac * Math.PI * 6) * 0.16 * wobbleFrac : 0;

    // Base idle / energetic Subway Surfers run stride.
    let hipX = runS * 0.04 * moveAmt + stunWobble * 0.3;
    let hipY = 0.8 - pose.landSquash * 0.09 + Math.abs(runS) * 0.055 * moveAmt;
    let torsoTilt = -0.18 * moveAmt - pose.landSquash * 0.1 + wobbleFrac * 0.26;
    let torsoYaw = runS * 0.15 * moveAmt + stunWobble;
    let bodyRoll = 0;
    let rollShiftY = 0;

    let lThigh = runS * 0.85 * moveAmt;
    let rThigh = -runS * 0.85 * moveAmt;
    let lShin = -(Math.max(0, -runC) * 0.95 + 0.08) * moveAmt;
    let rShin = -(Math.max(0, runC) * 0.95 + 0.08) * moveAmt;

    let lShPitch = -runS * 0.88 * moveAmt;
    let rShPitch = runS * 0.88 * moveAmt;
    let lShRoll = -0.12 - wobbleFrac * 0.3;
    let rShRoll = 0.12 + wobbleFrac * 0.3;
    let lElbow = (1.15 + Math.max(0, -runS) * 0.35) * moveAmt + 0.12;
    let rElbow = (1.15 + Math.max(0, runS) * 0.35) * moveAmt + 0.12;

    if (flight) {
      const airH = Math.max(0, flight.height - ground);
      const apex = Math.min(1, airH / 0.53);
      const fall = Math.max(0, Math.min(1, -flight.speed / 6));
      hipX = 0;
      hipY = 0.82;
      if (flight.style === 'tucked') {
        // Subway Surfers playful spring-hop: both knees tucked, arms thrown up & wide.
        torsoTilt = -0.1 - fall * 0.14;
        torsoYaw = 0.1 * apex;
        lThigh = 1.25 * apex;
        lShin = -1.65 * apex;
        rThigh = 0.55 * apex;
        rShin = -1.35 * apex;
        lShPitch = 2.35 * apex - fall * 0.6;
        rShPitch = 2.15 * apex - fall * 0.55;
        lShRoll = -0.58 * apex;
        rShRoll = 0.58 * apex;
        lElbow = 0.7 * apex;
        rElbow = 0.8 * apex;
      } else {
        // Temple Run stretched hurdle stride: lead knee high, trail leg back, opposite arm driving up.
        torsoTilt = -0.22 - fall * 0.12;
        torsoYaw = -0.14 * apex;
        lThigh = 1.15 * apex;
        lShin = -0.95 * apex;
        rThigh = -0.72 * apex;
        rShin = -0.85 * apex;
        lShPitch = -0.75 * apex;
        rShPitch = 1.85 * apex - fall * 0.5;
        lShRoll = -0.35 * apex;
        rShRoll = 0.35 * apex;
        lElbow = 0.8 * apex;
        rElbow = 0.5 * apex;
      }
    }

    let stumbleRoll = 0;
    if (stumbleFrac > 0 && !flight && !rolling && sitBlend < 0.05) {
      const arc = Math.sin(stumbleFrac * Math.PI) * stumbleStrength;
      stumbleRoll = Math.sin(stumbleFrac * Math.PI * 3) * 0.24 * stumbleStrength * stumbleSide;
      hipX += arc * 0.09 * stumbleSide;
      if (stumbleDir < 0) {
        // Backward heel-catch: rock torso back, throw arms forward/up for balance, catch leg steps back.
        hipY -= arc * 0.19;
        torsoTilt += arc * 0.44;
        torsoYaw -= arc * 0.26 * stumbleSide;
        lShPitch += arc * 1.15;
        rShPitch += arc * 0.95;
        lShRoll -= arc * 0.52;
        rShRoll += arc * 0.52;
        lElbow += arc * 0.3;
        rElbow += arc * 0.3;
        if (stumbleSide > 0) {
          lThigh += arc * 0.58;
          lShin -= arc * 0.78;
          rThigh -= arc * 0.55;
          rShin -= arc * 0.35;
        } else {
          rThigh += arc * 0.58;
          rShin -= arc * 0.78;
          lThigh -= arc * 0.55;
          lShin -= arc * 0.35;
        }
      } else {
        // Expressive toe-catch forward lurch, arm balance-flare and recovery step readable from behind.
        hipY -= arc * 0.16;
        torsoTilt -= arc * 0.52;
        torsoYaw += arc * 0.3 * stumbleSide;
        lShPitch += arc * 0.85;
        rShPitch += arc * 0.65;
        lShRoll -= arc * 0.68;
        rShRoll += arc * 0.68;
        lElbow += arc * 0.45;
        rElbow += arc * 0.45;
        if (stumbleSide > 0) {
          lThigh -= arc * 0.75;
          lShin -= arc * 1.05;
          rThigh += arc * 0.65;
        } else {
          rThigh -= arc * 0.75;
          rShin -= arc * 1.05;
          lThigh += arc * 0.65;
        }
      }
    }

    if (Math.abs(bushBend) > 0.01 && !flight && !rolling && sitBlend < 0.05) {
      // Smoothly lean sideways away from an ornamental plant while brushing leaves aside.
      const absBend = Math.abs(bushBend);
      stumbleRoll -= bushBend * 0.38;
      hipX += bushBend * 0.08;
      hipY -= absBend * 0.06;
      torsoTilt -= absBend * 0.14;
      torsoYaw += bushBend * 0.28;
      if (bushBend > 0) {
        // Bending right (plant on left): left arm shields/brushes leaves, right arm balances.
        lShPitch += absBend * 0.72;
        lElbow += absBend * 0.65;
        lShRoll -= absBend * 0.25;
        rShRoll += absBend * 0.35;
      } else {
        // Bending left (plant on right): right arm shields/brushes leaves, left arm balances.
        rShPitch += absBend * 0.72;
        rElbow += absBend * 0.65;
        rShRoll += absBend * 0.25;
        lShRoll -= absBend * 0.35;
      }
    }

    if (Math.abs(sprayFlinch) > 0.01 && !flight && !rolling && sitBlend < 0.05) {
      // Quick instinct recoil and arm shield away from a sudden sprinkler splash.
      const absF = Math.abs(sprayFlinch);
      stumbleRoll -= sprayFlinch * 0.22;
      torsoTilt += absF * 0.14;
      torsoYaw += sprayFlinch * 0.24;
      if (sprayFlinch > 0) {
        lShPitch += absF * 1.15;
        lElbow += absF * 1.25;
        lShRoll -= absF * 0.2;
      } else {
        rShPitch += absF * 1.15;
        rElbow += absF * 1.25;
        rShRoll += absF * 0.2;
      }
    }

    if (strideBlend > 0.01 && !flight && !rolling) {
      // Athletic low step-over: lead leg reaches over the kerb, trail leg extends back.
      const arc = Math.sin(strideProgress * Math.PI);
      hipY = mix(hipY, 0.78 + arc * 0.04, strideBlend);
      torsoTilt = mix(torsoTilt, -0.22 * arc, strideBlend);
      torsoYaw = mix(torsoYaw, -0.16 * arc, strideBlend);
      lThigh = mix(lThigh, 1.05 * arc, strideBlend);
      lShin = mix(lShin, -0.38 * arc, strideBlend);
      rThigh = mix(rThigh, -0.78 * arc, strideBlend);
      rShin = mix(rShin, -0.52 * arc, strideBlend);
      lShPitch = mix(lShPitch, -0.75 * arc, strideBlend);
      rShPitch = mix(rShPitch, 1.15 * arc, strideBlend);
      lElbow = mix(lElbow, 0.65 * arc + 0.15, strideBlend);
      rElbow = mix(rElbow, 0.85 * arc + 0.15, strideBlend);
    }

    if (rollBlend > 0.01) {
      // Subway Surfers 360-degree forward tucked parkour roll around hip-centered pivot.
      const p = rolling ? Math.max(0, Math.min(1, rolling.progress)) : 1;
      const eased = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      bodyRoll = -eased * Math.PI * 2 * rollBlend;
      rollShiftY = -0.18 * rollBlend;
      hipX = mix(hipX, 0, rollBlend);
      hipY = mix(hipY, 0.44, rollBlend);
      torsoTilt = mix(torsoTilt, -0.35, rollBlend);
      torsoYaw = mix(torsoYaw, 0, rollBlend);
      lThigh = mix(lThigh, 1.65, rollBlend);
      rThigh = mix(rThigh, 1.55, rollBlend);
      lShin = mix(lShin, -2.15, rollBlend);
      rShin = mix(rShin, -2.1, rollBlend);
      const dive = Math.sin(p * Math.PI);
      lShPitch = mix(lShPitch, 1.45 + dive * 0.25, rollBlend);
      rShPitch = mix(rShPitch, 1.45 + dive * 0.25, rollBlend);
      lShRoll = mix(lShRoll, -0.22, rollBlend);
      rShRoll = mix(rShRoll, 0.22, rollBlend);
      lElbow = mix(lElbow, 1.1 + dive * 0.3, rollBlend);
      rElbow = mix(rElbow, 1.1 + dive * 0.3, rollBlend);
    }

    if (sitBlend > 0.01) {
      const breath = Math.sin(sitTime * 2.1);
      // Slope the thighs so the soles meet the floor, or let the feet hang from a high seat.
      const slope = Math.asin(THREE.MathUtils.clamp((SIT_HIP + sitDrop - SHIN_TO_SOLE) / THIGH, -0.55, 0.48));
      const thigh = Math.PI / 2 - mix(slope, LIFTED_SLOPE, legLift);
      hipX = mix(hipX, 0, sitBlend);
      // Rest hips directly on top of the seat surface (group.position.y = seat.y).
      hipY = mix(hipY, SIT_HIP + breath * 0.006, sitBlend);
      torsoTilt = mix(torsoTilt, 0.05 + breath * 0.018 + legLift * 0.26, sitBlend);
      torsoYaw = mix(torsoYaw, 0, sitBlend);
      lThigh = mix(lThigh, thigh, sitBlend);
      rThigh = mix(rThigh, thigh, sitBlend);
      lShin = mix(lShin, -thigh, sitBlend);
      rShin = mix(rShin, -thigh, sitBlend);
      let { shoulder, elbow, spread } = SEAT_ARM;
      if (sitPose === 'lap') {
        // Bend both arms so the hands rest on top of the sloping thighs.
        const ahead = 0.2;
        const down = SHOULDER + ahead * Math.tan(slope) - 0.1 / Math.cos(slope);
        const reach = Math.min(Math.hypot(ahead, down), UPPER_ARM + FOREARM - 0.005);
        elbow = Math.PI - Math.acos((UPPER_ARM ** 2 + FOREARM ** 2 - reach ** 2) / (2 * UPPER_ARM * FOREARM));
        shoulder = Math.atan2(ahead, down) - Math.acos((UPPER_ARM ** 2 + reach ** 2 - FOREARM ** 2) / (2 * UPPER_ARM * reach));
        spread = -0.14;
      }
      // Hands go to the seat for balance while the legs are up.
      shoulder = mix(shoulder, SEAT_ARM.shoulder, legLift);
      elbow = mix(elbow, SEAT_ARM.elbow, legLift);
      spread = mix(spread, SEAT_ARM.spread, legLift);
      lShPitch = mix(lShPitch, shoulder, sitBlend);
      rShPitch = mix(rShPitch, shoulder, sitBlend);
      lShRoll = mix(lShRoll, -spread, sitBlend);
      rShRoll = mix(rShRoll, spread, sitBlend);
      lElbow = mix(lElbow, elbow, sitBlend);
      rElbow = mix(rElbow, elbow, sitBlend);
    }

    if (turnstilePush > 0.01 && !flight && !rolling && !ride && sitBlend < 0.05) {
      torsoTilt -= 0.08 * turnstilePush;
      rShPitch = mix(rShPitch, 1.15, turnstilePush);
      rShRoll = mix(rShRoll, -0.08, turnstilePush);
      rElbow = mix(rElbow, 0.55, turnstilePush);
      lShPitch = mix(lShPitch, 0.45, turnstilePush);
      lElbow = mix(lElbow, 0.75, turnstilePush);
    }

    // Smoothly damp every joint toward its target pose so run, jump, landing, and roll blend like Subway Surfers.
    pose.hipX = mix(pose.hipX, hipX, kLimb);
    pose.hipY = mix(pose.hipY, hipY, kLimb);
    pose.torsoTilt = mix(pose.torsoTilt, torsoTilt, kLimb);
    pose.torsoYaw = mix(pose.torsoYaw, torsoYaw, kLimb);
    pose.lThigh = mix(pose.lThigh, lThigh, kLimb);
    pose.rThigh = mix(pose.rThigh, rThigh, kLimb);
    pose.lShin = mix(pose.lShin, lShin, kLimb);
    pose.rShin = mix(pose.rShin, rShin, kLimb);
    pose.lShPitch = mix(pose.lShPitch, lShPitch, kLimb);
    pose.rShPitch = mix(pose.rShPitch, rShPitch, kLimb);
    pose.lShRoll = mix(pose.lShRoll, lShRoll, kLimb);
    pose.rShRoll = mix(pose.rShRoll, rShRoll, kLimb);
    pose.lElbow = mix(pose.lElbow, lElbow, kLimb);
    pose.rElbow = mix(pose.rElbow, rElbow, kLimb);

    // Joints the walk cycle leaves alone ease back to rest by themselves.
    for (const joint of ['hipZ', 'knees', 'lShYaw', 'rShYaw', 'headNod', 'headTilt']) pose[joint] = mix(pose[joint], 0, kLimb);
    // Damping would drag the shoes off the pedals, so a rider is posed directly.
    let braceSplayL = 0, braceSplayR = 0, braceTorsoRoll = 0;
    if (ride) {
      Object.assign(pose, riderPose(ride));
      if (!ride.spec.cabin && ride.fallen) {
        // Rider tumbles sideways off the seat onto the ground beside the fallen bike.
        const down = Math.min(1, Math.abs(bikeFallRoll(ride)) / 1.25);
        const s = ride.fallSide || 1;
        pose.hipX -= s * down * 0.42;
        pose.hipY -= down * 0.26;
        pose.torsoTilt = mix(pose.torsoTilt, 0.25, down);
        pose.torsoYaw = mix(pose.torsoYaw, -s * 0.5, down);
        pose.lThigh = mix(pose.lThigh, 0.35 + s * 0.25, down);
        pose.rThigh = mix(pose.rThigh, 0.35 - s * 0.25, down);
        pose.lShin = mix(pose.lShin, -0.45, down);
        pose.rShin = mix(pose.rShin, -0.45, down);
        pose.lShPitch = mix(pose.lShPitch, 0.9, down);
        pose.rShPitch = mix(pose.rShPitch, 0.85, down);
        pose.lShRoll = mix(pose.lShRoll, -0.65, down);
        pose.rShRoll = mix(pose.rShRoll, 0.65, down);
        pose.lElbow = mix(pose.lElbow, 0.4, down);
        pose.rElbow = mix(pose.rElbow, 0.4, down);
      } else if (!ride.spec.cabin && ride.brace > 0) {
        // Light bump save: extend the tipped-side leg down onto the ground to catch and push the bike upright.
        const k = Math.min(1, Math.abs(bikeBraceLean(ride)) / 0.42);
        const s = ride.braceSide || 1;
        braceTorsoRoll = -s * k * 0.28;
        if (s > 0) {
          pose.lThigh = mix(pose.lThigh, 0.16, k);
          pose.lShin = mix(pose.lShin, -0.18, k);
          braceSplayL = -k * 0.46;
        } else {
          pose.rThigh = mix(pose.rThigh, 0.16, k);
          pose.rShin = mix(pose.rShin, -0.18, k);
          braceSplayR = k * 0.46;
        }
      } else if (!ride.spec.cabin && (ride.speed < -0.04 || (ride.reversing && ride.speed <= 0.05))) {
        // Two-wheelers have no reverse gear: paddle backwards slowly with alternating legs on the ground.
        const rev = Math.min(1, Math.max(Math.abs(ride.speed) / 0.35, ride.reversing ? 0.65 : 0));
        const phase = ride.roll * 2.4;
        const stepL = Math.sin(phase);
        const stepR = -stepL;
        const liftL = Math.max(0, Math.cos(phase));
        const liftR = Math.max(0, -Math.cos(phase));
        pose.lThigh = mix(pose.lThigh, 0.22 + stepL * 0.26, rev);
        pose.rThigh = mix(pose.rThigh, 0.22 + stepR * 0.26, rev);
        pose.lShin = mix(pose.lShin, -0.22 - liftL * 0.34, rev);
        pose.rShin = mix(pose.rShin, -0.22 - liftR * 0.34, rev);
        braceSplayL = -0.26 * rev;
        braceSplayR = 0.26 * rev;
        braceTorsoRoll = -stepL * 0.06 * rev;
      }
    }
    // A passer-by brings their own stride, with lFoot and rFoot as each shoe's pitch from level.
    if (joints) Object.assign(pose, joints);
    let spin = 0;
    if (gesture) {
      const target = movePose(gesture.kind, gesture.t), blend = moveBlend(gesture.kind, gesture.t);
      for (const joint in target) if (joint in pose) pose[joint] = mix(pose[joint], target[joint], blend);
      // Turn round to face the camera behind the walker.
      spin = blend * Math.PI + (target.spin || 0);
    }

    if (carry && !ride) {
      const arm = (side, joints, weight) => {
        for (const joint in joints) {
          const key = side[0] + joint, mirrored = side === 'left' && (joint === 'ShYaw' || joint === 'ShRoll');
          pose[key] = mix(pose[key], mirrored ? -joints[joint] : joints[joint], weight);
        }
      };
      arm(carry.side, HOLD_ARM, carry.hold);
      if (carry.side === 'right') arm('right', MOUTH_ARM, carry.bite);
      else {
        arm('right', DIP_ARM, carry.reach);
        arm('right', MOUTH_ARM, carry.reach * carry.bite);
      }
    }

    pivot.position.set(pose.hipX, pose.hipY, pose.hipZ);
    pivot.rotation.set(bodyRoll, pose.torsoYaw * 0.35 + spin, 0);
    body.position.y = rollShiftY;

    torso.rotation.set(pose.torsoTilt, pose.torsoYaw * 0.65, stunWobble * 0.45 + stumbleRoll + braceTorsoRoll);
    leftLeg.hip.rotation.set(pose.lThigh, 0, -pose.knees + braceSplayL);
    leftLeg.knee.rotation.x = pose.lShin;
    rightLeg.hip.rotation.set(pose.rThigh, 0, pose.knees + braceSplayR);
    rightLeg.knee.rotation.x = pose.rShin;
    const onRest = ride?.spec?.seat?.foot && !ride.fallen;
    leftLeg.ankle.rotation.x = onRest ? -pose.lThigh - pose.lShin : joints ? joints.lFoot - pose.lThigh - pose.lShin : 0;
    rightLeg.ankle.rotation.x = onRest ? -pose.rThigh - pose.rShin : joints ? joints.rFoot - pose.rThigh - pose.rShin : 0;

    headGroup.rotation.set(pose.headNod, 0, pose.headTilt);
    leftArm.shoulder.rotation.set(pose.lShPitch, pose.lShYaw, pose.lShRoll);
    leftArm.elbow.rotation.x = pose.lElbow;
    rightArm.shoulder.rotation.set(pose.rShPitch, pose.rShYaw, pose.rShRoll);
    rightArm.elbow.rotation.x = pose.rElbow;

    if (onRest) {
      const { grip, pivots } = ride.spec.seat;
      // The avatar faces -Z, opposite to the steering assembly.
      steerCentre.set(0, pivots.steer[1], -pivots.steer[2]);
      steerAxis.set(0, Math.cos(pivots.rake), Math.sin(pivots.rake));
      for (let side = -1; side <= 1; side += 2) {
        gripTarget.set(side * grip.x, grip.y, grip.z).sub(steerCentre).applyAxisAngle(steerAxis, ride.steer).add(steerCentre);
        avatar.reach(side < 0 ? 'left' : 'right', group.localToWorld(gripTarget));
      }
    }

    if (ponytail.visible) {
      ponytail.rotation.x = 0.16 + Math.abs(runS) * 0.26 * moveAmt;
      ponytail.rotation.z = -runS * 0.14 * moveAmt;
    }

    // Exposure-based wet look: damp fabric darkens noticeably and picks up sheen, hair/skin turn glossy.
    const dampColor = (mat, base, w, darken, cool) => {
      const k = w > 0 ? Math.pow(Math.min(1, w), 0.72) : 0;
      workColor.copy(base).multiplyScalar(1 - k * darken);
      if (cool > 0) workColor.lerp(wetTint, k * cool);
      mat.color.copy(workColor);
    };
    dampColor(mats.top, baseColors.top, wetTorso, 0.5, 0.14);
    dampColor(mats.sleeveInner, baseColors.sleeveInner, wetTorso, 0.48, 0.14);
    dampColor(mats.accent, baseColors.accent, wetTorso, 0.48, 0.12);
    dampColor(mats.bottom, baseColors.bottom, wetLegs, 0.52, 0);
    dampColor(mats.shoe, baseColors.shoe, wetLegs, 0.44, 0.1);
    dampColor(mats.skin, baseColors.skin, wetHead, 0.14, 0);
    mats.face.color.copy(mats.skin.color);
    mats.top.roughness = 0.82 - wetTorso * 0.58;
    mats.sleeveInner.roughness = 0.78 - wetTorso * 0.54;
    mats.accent.roughness = 0.72 - wetTorso * 0.48;
    mats.bottom.roughness = 0.85 - wetLegs * 0.58;
    mats.shoe.roughness = 0.68 - wetLegs * 0.44;
    mats.hair.roughness = 0.48 - wetHead * 0.36;
    mats.skin.roughness = 0.58 - wetHead * 0.36;
    mats.face.roughness = 0.56 - wetHead * 0.36;

    dropGroup.visible = wetness > 0.14;
    if (dropGroup.visible) {
      mats.drop.opacity = Math.min(0.82, (wetness - 0.14) * 0.85 + (inSpray ? 0.2 : 0));
      const fallRate = inSpray ? 2.4 : 1.15 + wetness * 0.9;
      dropClock += Math.max(0, dt) * fallRate;
      for (const d of drops) {
        const { a, r, phase, band } = d.userData;
        const bandWet = band === 0 ? wetHead : band === 1 ? wetTorso : wetLegs;
        d.visible = bandWet > 0.14;
        if (!d.visible) continue;
        const cycle = (dropClock + phase) % 1;
        const topY = band === 0 ? 0.62 : band === 1 ? 0.38 : -0.05;
        d.position.set(Math.cos(a) * r, topY - cycle * 0.55, Math.sin(a) * r);
        const s = 0.6 + bandWet * 0.65;
        d.scale.setScalar(s);
      }
    }

    // 0.5 s spinning dizzy stars halo right above the head (head hits only).
    dizzyHalo.visible = starFrac > 0;
    if (dizzyHalo.visible) {
      const progress = 1 - starFrac;
      dizzyHalo.rotation.y = progress * Math.PI * 5.5;
      const scale = progress > 0.75 ? (1 - progress) / 0.25 : 1;
      for (let i = 0; i < starMeshes.length; i++) {
        const star = starMeshes[i];
        star.position.y = Math.sin(progress * Math.PI * 8 + i * 1.5) * 0.035;
        star.rotation.y = -dizzyHalo.rotation.y;
        star.rotation.z = progress * Math.PI * 4 + i;
        star.scale.setScalar(Math.max(0.01, scale));
      }
    }

    // Spinning green leaves halo above the head when jumping into tall bushes (instead of stars).
    const leafFrac = leafHaloDuration > 0 ? Math.min(1, Math.max(0, leafHaloTimer / leafHaloDuration)) : 0;
    leafHalo.visible = !dizzyHalo.visible && leafFrac > 0;
    if (leafHalo.visible) {
      const progress = 1 - leafFrac;
      leafHalo.rotation.y = progress * Math.PI * 4.5;
      const scale = progress > 0.75 ? (1 - progress) / 0.25 : 1;
      for (let i = 0; i < leafMeshes.length; i++) {
        const leaf = leafMeshes[i];
        leaf.position.y = Math.sin(progress * Math.PI * 6 + i * 1.6) * 0.045;
        leaf.rotation.x = 0.55 + Math.sin(progress * Math.PI * 8 + i) * 0.35;
        leaf.rotation.y = -leafHalo.rotation.y + i * 0.8;
        leaf.rotation.z = Math.cos(progress * Math.PI * 5 + i) * 0.5;
        leaf.scale.setScalar(Math.max(0.01, scale));
      }
    }
  }

  const avatar = {
    group,
    dizzyHalo,
    leafHalo,
    get gender() { return gender; },
    setGender,
    update,
    head: headGroup,
    torso,
    materials: mats,
    // Bends one arm so its hand meets a world position, as far as the arm is long.
    // Call it after update, which puts the arm back into the ordinary pose.
    reach(side, target, weight = 1) {
      const { shoulder, elbow } = side === 'left' ? leftArm : rightArm;
      torso.updateWorldMatrix(true, false);
      torso.worldToLocal(reachTo.copy(target)).sub(shoulder.position);
      const far = THREE.MathUtils.clamp(reachTo.length(), 0.1, UPPER_ARM + FOREARM - 0.005);
      reachTo.normalize();
      const bend = Math.acos(THREE.MathUtils.clamp((far * far - UPPER_ARM ** 2 - FOREARM ** 2) / (2 * UPPER_ARM * FOREARM), -1, 1));
      const straight = reachArm.set(0, -UPPER_ARM - FOREARM * Math.cos(bend), -FOREARM * Math.sin(bend)).normalize();
      reachTurn.setFromUnitVectors(straight, reachTo);
      // Swing the elbow round to hang down and slightly outward.
      const joint = reachArm.set(0, -1, 0).applyQuaternion(reachTurn).projectOnPlane(reachTo);
      const hang = reachPole.set(side === 'left' ? -0.6 : 0.6, -1, 0.25).projectOnPlane(reachTo);
      const swing = Math.atan2(reachCross.crossVectors(joint, hang).dot(reachTo), joint.dot(hang));
      reachTurn.premultiply(reachSwing.setFromAxisAngle(reachTo, swing));
      shoulder.quaternion.slerp(reachTurn, weight);
      elbow.rotation.x = mix(elbow.rotation.x, bend, weight);
    },
    // World position of a hand in the pose last drawn.
    hand(side, target) {
      const { hand } = side === 'left' ? leftArm : rightArm;
      hand.updateWorldMatrix(true, false);
      return target.setFromMatrixPosition(hand.matrixWorld);
    },
  };
  return avatar;
}
