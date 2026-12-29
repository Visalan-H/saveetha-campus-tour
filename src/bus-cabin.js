import * as THREE from 'three';
import { carTelemetry } from './bicycle.js';
import { gripArm, pressArm } from './hands.js';
import { fittingsMaterial, loft, Parts, pipe, PLASTIC, RUBBER, STEEL } from './loft.js';
import { canvasTexture, makeCanvas } from './textures.js';

// Estimated right-hand cab, in the coach's +Z forward frame. The fleet photos
// show the windscreen, but not the controls. Keep these clear of its lower edge.
export const BUS_WHEEL = { x: -0.62, y: 1.77, z: 4.69, radius: 0.225, tilt: 1.02 };
const CHARCOAL = '#25292c', TRIM = '#414748', BLACK = '#111516';
const W = BUS_WHEEL;

// Paint the scale once. Only the needles and the small gear window change.
function instruments() {
  const face = new THREE.Group();
  face.name = 'bus-instruments';
  face.position.set(W.x, 1.95, 5);
  face.rotation.set(0.32, Math.PI, 0);
  const material = new THREE.MeshBasicMaterial({ color: '#101617' });
  const sweep = 2.25;
  if (typeof document !== 'undefined') {
    const canvas = makeCanvas(960, 300), ctx = canvas.getContext('2d');
    ctx.fillStyle = '#0c1012';
    ctx.fillRect(0, 0, 960, 300);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const [x, top, label] of [[220, 30, 'RPM ×100'], [740, 120, 'km/h']]) {
      ctx.save();
      ctx.translate(x, 150);
      const dial = ctx.createRadialGradient(0, 0, 12, 0, 0, 144);
      dial.addColorStop(0, '#293639');
      dial.addColorStop(0.92, '#10171b');
      dial.addColorStop(1, '#84908e');
      ctx.fillStyle = dial;
      ctx.beginPath();
      ctx.arc(0, 0, 144, 0, 2 * Math.PI);
      ctx.fill();
      for (let i = 0; i <= 30; i++) {
        const a = (i / 15 - 1) * sweep, major = i % 5 === 0;
        ctx.fillStyle = x === 220 && i >= 25 ? '#ff784e' : '#e4f3ed';
        ctx.save();
        ctx.rotate(a);
        ctx.fillRect(-2, -131, major ? 5 : 3, major ? 19 : 9);
        ctx.restore();
        if (major) {
          ctx.font = 'bold 26px Arial';
          ctx.fillText(Math.round(i * top / 30), 93 * Math.sin(a), -93 * Math.cos(a));
        }
      }
      ctx.font = 'bold 19px Arial';
      ctx.fillStyle = '#a6c0be';
      ctx.fillText(label, 0, 68);
      ctx.restore();
    }
    material.map = canvasTexture(canvas, { repeat: false });
    material.color.set(0xffffff);
  }
  face.add(new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.15), material));
  const red = new THREE.MeshBasicMaterial({ color: '#ff5928' });
  const needles = [-0.13, 0.13].map((x) => {
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.068, 0.002).translate(0, 0.025, 0), red);
    hand.position.set(x, 0, 0.003);
    face.add(hand);
    const hub = new THREE.Mesh(new THREE.CircleGeometry(0.009, 20), new THREE.MeshBasicMaterial({ color: '#556063' }));
    hub.position.set(x, 0, 0.005);
    face.add(hub);
    return hand;
  });
  const readout = new THREE.MeshBasicMaterial({ color: '#121a18' });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.092, 0.055), readout);
  screen.name = 'bus-speed';
  screen.position.z = 0.002;
  face.add(screen);
  const lcd = typeof document !== 'undefined' && makeCanvas(192, 112);
  if (lcd) {
    readout.map = canvasTexture(lcd, { repeat: false });
    readout.color.set(0xffffff);
  }
  let lastSpeed, lastGear, lastLight;
  function update(ride) {
    const { kmh, rpm, gear } = carTelemetry(ride);
    needles[0].rotation.z = sweep * (1 - 2 * (ride.stalled ? 0 : rpm));
    needles[1].rotation.z = sweep * (1 - 2 * Math.min(1, kmh / 120));
    const light = ride.stalled ? 'STOP' : ride.braking ? 'BRAKE' : 'km/h';
    if (!lcd || (lastSpeed === kmh && lastGear === gear && lastLight === light)) return;
    lastSpeed = kmh;
    lastGear = gear;
    lastLight = light;
    const ctx = lcd.getContext('2d');
    ctx.fillStyle = '#192926';
    ctx.fillRect(0, 0, 192, 112);
    ctx.fillStyle = '#c4ebcc';
    ctx.font = 'bold 58px monospace';
    ctx.fillText(kmh, 10, 64);
    ctx.fillStyle = '#ffbf62';
    ctx.fillText(gear, 138, 64);
    ctx.font = 'bold 25px Arial';
    ctx.fillStyle = light === 'km/h' ? '#a4beb2' : '#ff7754';
    ctx.fillText(light, 12, 98);
    readout.map.needsUpdate = true;
  }
  return { face, update };
}

// Arrow Coach Builders, Companyprofile.pdf, pp. 19 and 28, and Interior/1.jpg.
// The undated aisle photos show multiple trims. Seat pitch and count stay
// aligned to the parked coach. Saveetha's exact upholstery is unconfirmed.
function passengerSeats(material, rows) {
  const parts = new Parts(), shell = '#c5ccce', blue = '#284e83';
  const handle = new THREE.Shape();
  handle.moveTo(-0.198, 1.98);
  handle.lineTo(-0.204, 2.142);
  handle.bezierCurveTo(-0.202, 2.247, 0.202, 2.247, 0.204, 2.142);
  handle.lineTo(0.198, 1.98);
  handle.closePath();
  for (const side of [-1, 1]) {
    const slot = new THREE.Path();
    slot.absellipse(side * 0.097, 2.133, 0.074, 0.033, 0, Math.PI * 2, false, -side * 0.15);
    handle.holes.push(slot);
    parts.add(pipe([[side * 0.154, 1.06, 0.04], [side * 0.154, 1.34, 0.04],
      [side * 0.154, 1.35, 0.31], [side * 0.154, 1.06, 0.31]], 0.016, 6, 6), '#979fa3', STEEL);
  }
  parts.add(new THREE.ExtrudeGeometry(handle, {
    depth: 0.032, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 1, curveSegments: 5,
  }).translate(0, 0, -0.11), shell);
  parts.add(loft([[1.4, -0.04, 0.194, 0.032, 4], [1.4, 0.18, 0.209, 0.043, 5],
    [1.4, 0.395, 0.2, 0.022, 4]], { sides: 8, steps: 1 }), shell);
  parts.add(loft([[1.46, -0.02, 0.18, 0.04, 4], [1.46, 0.23, 0.195, 0.059, 4],
    [1.45, 0.39, 0.185, 0.034, 4]], { sides: 10, steps: 1 }), blue, RUBBER);
  const back = (offset, width, depth) => loft([[0, 1.42, width * 0.93, depth, 4],
    [0.034, 1.76, width, depth, 4], [0.061, 2.006, width * 0.97, depth, 4],
    [0.065, 2.05, width * 0.83, depth * 0.8, 4]], { sides: 10, steps: 1 }).rotateX(-Math.PI / 2).translate(0, 0, offset);
  parts.add(back(-0.026, 0.206, 0.032), shell);
  parts.add(back(0.008, 0.181, 0.044), blue, RUBBER);
  const seats = new THREE.InstancedMesh(parts.build(), material, rows.length * 4);
  seats.name = 'bus-passenger-seats';
  const matrix = new THREE.Matrix4();
  let i = 0;
  for (const z of rows) for (const x of [-0.95, -0.52, 0.52, 0.95]) {
    seats.setMatrixAt(i++, matrix.makeTranslation(x, 0, z));
  }
  return seats;
}

// The driver equipment is built once for the active coach. Keep the fan at
// the outer pillar so the guard cannot obscure the forward view.
function driverEquipment(material) {
  const fixtures = new Parts(), rotor = new Parts();
  const fan = new THREE.Group();
  fan.position.set(-1.003, 2.514, 4.93);
  fan.rotation.set(0.2, -0.42, 0);
  const steel = '#7e8585';
  for (const radius of [0.045, 0.074, 0.098, 0.114]) {
    fixtures.add(new THREE.TorusGeometry(radius, 0.0024, 5, 32).translate(0, 0, -0.028), CHARCOAL, STEEL);
  }
  for (let i = 0; i < 10; i++) {
    const angle = i * Math.PI / 5;
    fixtures.add(pipe([[0, 0.02, -0.033], [0, 0.109, -0.026], [0, 0.115, 0.016]], 0.002, 5).rotateZ(angle), steel, STEEL);
  }
  fixtures.add(new THREE.TorusGeometry(0.115, 0.005, 7, 32).translate(0, 0, 0.014), CHARCOAL);
  fixtures.add(new THREE.CylinderGeometry(0.028, 0.028, 0.076, 18).rotateX(Math.PI / 2), BLACK);
  fixtures.add(pipe([[0, 0, 0.051], [0, 0.112, 0.063], [0.035, 0.21, 0.06]], 0.012), CHARCOAL);
  for (let i = 0; i < 3; i++) {
    rotor.add(new THREE.SphereGeometry(1, 12, 6).scale(0.03, 0.05, 0.006)
      .rotateY(0.32).translate(0, 0.057, 0).rotateZ(i * Math.PI * 2 / 3), '#515f65');
  }
  const blades = new THREE.Mesh(rotor.build(), material);
  blades.name = 'bus-fan';
  fan.add(new THREE.Mesh(fixtures.build(), material), blades);
  return { fan, blades };
}

function partition(material) {
  const parts = new Parts(), paint = '#b5bab9';
  const panel = (x, y, w, h, colour) => parts.add(new THREE.BoxGeometry(w, h, 0.045).translate(x, y, 3.69), colour);
  panel(-0.657, 1.486, 1.048, 0.87, paint);
  panel(-0.657, 2.836, 1.048, 0.25, paint);
  for (const x of [-1.147, -0.167]) panel(x, 2.308, 0.068, 0.812, CHARCOAL);
  for (const y of [1.926, 2.697]) panel(-0.657, y, 0.94, 0.03, BLACK);
  parts.add(pipe([[-0.116, 1.055, 3.69], [-0.116, 2.96, 3.69]], 0.024, 10), paint);
  const frame = new THREE.Mesh(parts.build(), material);
  frame.name = 'bus-partition';
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.914, 0.75), new THREE.MeshStandardMaterial({
    color: '#99b2b0', roughness: 0.12, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide,
  }));
  pane.position.set(-0.657, 2.312, 3.69);
  frame.add(pane);
  return frame;
}

function dashboard() {
  const parts = new Parts();
  const box = (x, y, z, w, h, d, colour, tilt = 0) =>
    parts.add(new THREE.BoxGeometry(w, h, d).rotateX(tilt).translate(x, y, z), colour, PLASTIC);
  // Padded dash and a recessed binnacle under a rolled sun hood.
  // It ends beside the engine cover and leaves the entrance steps clear.
  parts.add(loft([[1.55, 4.77, 0.76, 0.035, 5], [1.59, 4.86, 0.81, 0.15, 5],
    [1.62, 5.12, 0.82, 0.17, 5], [1.61, 5.3, 0.74, 0.09, 4]], { x: -0.32 }), TRIM, PLASTIC);
  box(W.x, 1.78, 5.155, 0.69, 0.4, 0.24, CHARCOAL);
  box(W.x, 1.95, 5.036, 0.535, 0.192, 0.061, BLACK, 0.32);
  parts.add(loft([[2.025, 4.951, 0.27, 0.009, 5], [2.03, 5.03, 0.3, 0.03, 5],
    [1.975, 5.22, 0.32, 0.067, 4]], { x: W.x }), CHARCOAL, RUBBER);
  for (const side of [-1, 1]) {
    box(W.x + side * 0.269, 1.89, 5.028, 0.025, 0.25, 0.11, CHARCOAL, 0.32);
    // Slatted vents and rocker banks flank the dials.
    const x = W.x + side * 0.414;
    box(x, 1.839, 5.02, 0.196, 0.244, 0.14, TRIM, 0.34);
    box(x, 1.91, 4.966, 0.148, 0.065, 0.019, BLACK, 0.34);
    for (let i = -2; i <= 2; i++) box(x, 1.911 + i * 0.011, 4.951 + i * 0.004, 0.14, 0.004, 0.014, '#697172', 0.34);
    for (let i = -1; i <= 1; i++) {
      const bx = x + i * 0.051;
      box(bx, 1.807, 4.923, 0.043, 0.067, 0.027, side === 1 && i === 0 ? '#9e3025' : BLACK, 0.46);
      box(bx, 1.822, 4.913, 0.019, 0.004, 0.005, '#d3d7c5');
    }
    const edge = side * 1.12;
    parts.add(pipe([[edge, 1.55, 5.17], [edge, 2.48, 5.088], [edge * 0.96, 2.88, 5.02]], 0.064, 12), '#77766d');
    parts.add(pipe([[edge * 0.94, 1.66, 5.225], [edge * 0.94, 2.76, 5.1]], 0.016), BLACK, RUBBER);
    box(side * 1.175, 2.23, 4.06, 0.054, 1.35, 0.052, CHARCOAL);
    box(side * 1.168, 2.79, 4.55, 0.08, 0.21, 1.04, '#b4b1a4');
    if (side < 0) box(-1.18, 1.723, 4.55, 0.084, 0.048, 1.05, CHARCOAL);
    // Window frames, overhead handrails and stanchions down the aisle.
    for (let i = 0; i <= 8; i++) {
      box(side * 1.19, 2.245, -5.055 + i * 1.135, 0.052, 0.99, 0.06, '#797970');
    }
    const railX = side * 0.398;
    parts.add(pipe([[railX, 2.68, -4.75], [railX, 2.68, 3.62]], 0.018, 10), '#bdc1bf');
    for (const y of [1.92, 2.055, 2.19]) {
      parts.add(pipe([[side * 1.161, y, -5.04], [side * 1.161, y, 4.04]], 0.009), '#c0c5c3', STEEL);
    }
    for (let i = 0; i < 9; i++) {
      const z = -4.35 + i * 0.86;
      box(railX, 2.624, z, 0.025, 0.12, 0.016, '#686969');
      parts.add(pipe([[railX, 2.57, z], [railX, 2.467, z - 0.058], [railX, 2.46, z + 0.058],
        [railX, 2.57, z]], 0.011, 6, 14), '#d7d8cc');
    }
    for (const z of [-4.75, -2.17, 0.41, 2.99, 3.62]) {
      parts.add(pipe([[railX, 2.68, z], [railX, 2.98, z]], 0.014), '#959792', STEEL);
    }
    parts.add(pipe([[W.x + side * 0.05, 1.7, 4.77], [W.x + side * 0.2, 1.74, 4.82]], 0.009), BLACK);
    parts.add(pipe([[W.x + side * 0.185, 1.74, 4.82], [W.x + side * 0.248, 1.76, 4.83]], 0.019), TRIM);
  }
  box(-1.185, 2.2, 4.615, 0.028, 0.98, 0.026, BLACK);
  box(-1.159, 1.682, 4.514, 0.078, 0.058, 0.811, BLACK);
  box(-1.135, 1.582, 4.474, 0.093, 0.082, 0.264, TRIM);
  parts.add(pipe([[-1.095, 1.585, 4.398], [-1.068, 1.601, 4.417],
    [-1.068, 1.601, 4.555]], 0.011), '#afb4b5', STEEL);
  // First-aid case above the entrance, clear of the door glass.
  box(1.074, 2.797, 4.529, 0.157, 0.199, 0.338, '#e6e6dc');
  box(0.993, 2.797, 4.529, 0.007, 0.137, 0.137, '#207554');
  box(0.988, 2.797, 4.529, 0.006, 0.096, 0.03, '#f1f4ea');
  box(0.988, 2.797, 4.529, 0.006, 0.03, 0.096, '#f1f4ea');
  box(0, 1.355, 5.169, 2.33, 0.64, 0.075, CHARCOAL);
  // Keep the 1.8 m rear window open between its inner reveals.
  box(0, 1.97, -5.272, 2.35, 0.46, 0.057, '#b7bbb6');
  box(0, 2.89, -5.272, 2.35, 0.14, 0.057, '#b7bbb6');
  for (const side of [-1, 1]) box(side * 1.04, 2.51, -5.272, 0.28, 0.62, 0.057, '#b7bbb6');
  for (let i = 0; i < 11; i++) box(0, 2.959, -5 + i * 0.86, 2.2, 0.016, 0.029, '#979b95');
  for (const x of [-0.285, 0.285]) box(x, 1.053, -0.69, 0.021, 0.006, 8.56, '#969996');
  for (const z of [-3.8, -1.22, 1.36, 3.94]) {
    box(0, 2.948, z, 0.24, 0.04, 0.7, '#75756e');
    box(0, 2.927, z, 0.21, 0.015, 0.66, '#eeeada');
  }
  box(0, 2.79, 5.052, 2.22, 0.34, 0.055, '#283444');
  box(0, 2.615, 5.047, 2.2, 0.028, 0.061, BLACK);
  box(0, 2.94, 4.78, 2.26, 0.1, 0.69, '#c0bcae');
  // Hinged sun visor, hinge sleeve and a louvred fresh-air inlet.
  box(W.x, 2.65, 4.968, 0.54, 0.214, 0.023, '#444944', -0.21);
  box(W.x, 2.549, 4.989, 0.54, 0.015, 0.028, BLACK);
  parts.add(pipe([[-0.925, 2.76, 4.945], [-0.314, 2.76, 4.945]], 0.012), '#a2a7a8', STEEL);
  for (const x of [-0.891, -0.347]) box(x, 2.763, 4.992, 0.045, 0.062, 0.117, BLACK);
  box(0.44, 2.782, 5.011, 0.42, 0.14, 0.04, BLACK);
  for (let i = 0; i < 6; i++) box(0.44, 2.73 + i * 0.021, 4.985, 0.39, 0.009, 0.021, '#929998', 0.38);
  // Passenger-side rail, engine cover, shifter and steering column.
  parts.add(pipe([[0.974, 1.08, 4.08], [0.974, 1.7, 4.08], [0.974, 1.852, 4.02],
    [0.965, 1.86, 3.72]], 0.022, 12), '#e1ac31');
  for (const y of [1.13, 1.57]) box(1.068, y, 4.08, 0.212, 0.042, 0.046, CHARCOAL);
  parts.add(pipe([[0.16, 1.55, 4.83], [0.16, 1.84, 4.76], [0.22, 1.89, 4.76],
    [0.4, 1.89, 4.76], [0.46, 1.8, 4.78], [0.46, 1.54, 4.84]], 0.019, 12), '#d6a334');
  parts.add(loft([[1.21, 3.62, 0.28, 0.14, 4], [1.27, 3.82, 0.32, 0.24, 5],
    [1.29, 4.7, 0.33, 0.24, 5], [1.25, 4.95, 0.3, 0.18, 4]], { x: 0.14 }), '#555853', RUBBER);
  parts.add(pipe([[-0.21, 1.23, 4.55], [-0.23, 1.55, 4.48], [-0.26, 1.64, 4.4]], 0.015), '#999a96', STEEL);
  parts.add(new THREE.SphereGeometry(0.046, 16, 10).translate(-0.26, 1.64, 4.4), BLACK, RUBBER);
  parts.add(pipe([[W.x, W.y, W.z], [W.x, 1.36, 4.95]], 0.062, 16), CHARCOAL);
  return parts.build();
}

function seatedDriver(material) {
  const parts = new Parts();
  for (const side of [-1, 1]) {
    const x = W.x + side * 0.11;
    parts.add(pipe([[x, 1.55, 4.105], [x, 1.56, 4.33], [x + side * 0.015, 1.54, 4.56]], 0.082, 14), '#283344');
    parts.add(pipe([[x + side * 0.015, 1.55, 4.56], [x, 1.38, 4.63], [x, 1.14, 4.71]], 0.062, 12), '#283344');
    parts.add(new THREE.SphereGeometry(1, 12, 8).scale(0.056, 0.053, 0.132).translate(x, 1.119, 4.78), BLACK, RUBBER);
  }
  return new THREE.Mesh(parts.build(), material);
}

function steeringWheel(material) {
  const column = new THREE.Group(), rim = new Parts(), hands = new THREE.Group();
  column.position.set(W.x, W.y, W.z);
  column.rotation.x = W.tilt;
  hands.name = 'bus-hands';
  rim.add(new THREE.TorusGeometry(W.radius, 0.017, 12, 64), BLACK, RUBBER);
  for (const angle of [0.1, Math.PI - 0.1, -Math.PI / 2]) {
    rim.add(new THREE.BoxGeometry(0.175, 0.044, 0.021).translate(0.134, 0, 0).rotateZ(angle), CHARCOAL);
    rim.add(new THREE.BoxGeometry(0.116, 0.006, 0.004).translate(0.132, 0, -0.012).rotateZ(angle), '#828884', STEEL);
  }
  rim.add(new THREE.CylinderGeometry(0.084, 0.078, 0.046, 32).rotateX(Math.PI / 2), CHARCOAL);
  rim.add(new THREE.CylinderGeometry(0.064, 0.069, 0.014, 32).rotateX(Math.PI / 2).translate(0, 0, -0.028), BLACK, RUBBER);
  rim.add(new THREE.TorusGeometry(0.03, 0.002, 8, 32).translate(0, 0, -0.036), '#9b9f9d', STEEL);
  const wheel = new THREE.Mesh(rim.build(), material);
  wheel.name = 'bus-wheel';
  const arm = (side, horn = false) => {
    const p = new Parts(), angle = 0.31;
    const elbow = new THREE.Vector3(side * 0.25, -0.114, -0.378).applyAxisAngle(new THREE.Vector3(1, 0, 0), -W.tilt);
    const options = { elbow: elbow.toArray(), skin: '#ad7450', sleeve: '#e2e7e9' };
    if (horn) pressArm(p, { ...options, palm: [0, 0, -0.038] });
    else gripArm(p, { ...options, side, hand: [side * Math.cos(angle) * W.radius, Math.sin(angle) * W.radius, 0],
      along: [-side * Math.sin(angle), Math.cos(angle), 0] });
    const mesh = new THREE.Mesh(p.build(), material);
    mesh.userData.elbow = elbow;
    return mesh;
  };
  const left = arm(1), right = arm(-1), press = arm(-1, true);
  const sleeves = new Parts();
  sleeves.add(new THREE.CylinderGeometry(0.059, 0.07, 1, 12).translate(0, 0.5, 0), '#e2e7e9');
  const sleeve = new THREE.Mesh(sleeves.build(), material), other = sleeve.clone();
  const shoulder = new THREE.Vector3(0.18, 1.95 - W.y, 4.095 - W.z).applyAxisAngle(new THREE.Vector3(1, 0, 0), -W.tilt);
  sleeve.position.copy(shoulder);
  other.position.copy(shoulder);
  other.position.x *= -1;
  const up = new THREE.Vector3(0, 1, 0), offset = new THREE.Vector3();
  function join(upper, lower) {
    offset.copy(lower.userData.elbow).applyQuaternion(lower.quaternion).sub(upper.position);
    upper.scale.y = offset.length();
    upper.quaternion.setFromUnitVectors(up, offset.normalize());
  }
  hands.add(left, right, press, sleeve, other);
  column.add(wheel, hands);
  function update(ride) {
    wheel.rotation.z = -ride.steer * 7;
    left.rotation.z = right.rotation.z = THREE.MathUtils.clamp(wheel.rotation.z, -0.43, 0.43);
    press.visible = performance.now() < (ride.hornUntil || 0);
    right.visible = !press.visible;
    join(sleeve, left);
    join(other, press.visible ? press : right);
  }
  return { column, hands, update };
}

export function busCabin(body, rows) {
  const material = fittingsMaterial({ side: THREE.DoubleSide });
  const panel = new THREE.Mesh(dashboard(), material), gauges = instruments(), steering = steeringWheel(material);
  const driver = seatedDriver(material);
  const { fan, blades } = driverEquipment(material);
  body.add(fan, partition(material), passengerSeats(material, rows));
  const mirror = new THREE.Group(), mirrorMat = new THREE.MeshBasicMaterial();
  mirror.position.set(-0.065, 2.451, 5.04);
  mirror.rotation.y = -0.21;
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.325, 0.135, 0.034), new THREE.MeshStandardMaterial({ color: BLACK }));
  const support = new THREE.Mesh(new THREE.BoxGeometry(0.023, 0.16, 0.025).translate(0, 0.135, 0), frame.material);
  const glass = new THREE.PlaneGeometry(0.308, 0.117).rotateY(Math.PI).translate(0, 0, -0.018);
  const uv = glass.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 1 - uv.getX(i), 0.07 + uv.getY(i) * 0.86);
  mirror.add(frame, support, new THREE.Mesh(glass, mirrorMat));
  body.add(panel, gauges.face, steering.column, mirror, driver);
  return {
    mirrorMat,
    inside(on, seated = on) {
      fan.visible = mirror.visible = gauges.face.visible = on;
      driver.visible = steering.hands.visible = seated;
    },
    update(ride, dt) {
      steering.update(ride);
      if (fan.visible && !ride.stalled) blades.rotation.z -= 17 * dt;
      if (gauges.face.visible) gauges.update(ride);
    },
  };
}
