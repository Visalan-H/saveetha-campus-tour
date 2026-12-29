import { carTelemetry } from './bicycle.js';

const NS = 'http://www.w3.org/2000/svg';
const START = Math.PI * 0.75, SWEEP = Math.PI * 1.5;
const clamp01 = (v) => Math.max(0, Math.min(1, v));

function node(tag, attrs, parent) {
  const n = document.createElementNS(NS, tag);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  parent?.appendChild(n);
  return n;
}

// Matte-black analog dial matching the 1st-person 3D dashboard.
function buildDial(root, { major, minor, label, red = 2, numeral, face = '#0a0b0d', ring = '#454a52', hub = '#26292e', hubStroke = '#6b7078', needleColor = '#dc2626' }) {
  const at = (a, r) => [Math.cos(a) * r, Math.sin(a) * r];
  node('circle', { r: 40, fill: face, stroke: ring, 'stroke-width': 1.8 }, root);
  for (let i = 0; i <= major * minor; i++) {
    const f = i / (major * minor), a = START + f * SWEEP, big = i % minor === 0, hot = f >= red;
    const [x1, y1] = at(a, big ? 29 : 33), [x2, y2] = at(a, 37);
    node('line', { x1, y1, x2, y2, stroke: hot ? '#e0533c' : big ? '#e5e7eb' : '#9ca3af', 'stroke-width': big ? 1.8 : 1, 'stroke-linecap': 'round' }, root);
    if (!big) continue;
    const [tx, ty] = at(a, 21);
    const t = node('text', { x: tx, y: ty + 2.5, 'text-anchor': 'middle', fill: hot ? '#e0533c' : '#e5e7eb', 'font-size': 7.5, 'font-family': 'ui-monospace, monospace', 'font-weight': 700 }, root);
    t.textContent = numeral(i / minor);
  }
  if (label) {
    const caption = node('text', { y: 29, 'text-anchor': 'middle', fill: '#6b7280', 'font-size': 6.5, 'font-weight': 600 }, root);
    caption.textContent = label;
  }
  const needle = node('g', {}, root);
  node('path', { d: 'M-1.5 5 L0 -32 L1.5 5 Z', fill: needleColor }, needle);
  node('circle', { r: 3.8, fill: hub, stroke: hubStroke, 'stroke-width': 1 }, needle);
  return needle;
}

// Compact fuel gauge matching the 2-wheeler 3D instrument pod.
function buildFuelDial(root) {
  const at = (a, r) => [Math.cos(a) * r, Math.sin(a) * r];
  node('circle', { r: 24, fill: '#262b33', stroke: '#d8dce2', 'stroke-width': 1.8 }, root);
  const a0 = -Math.PI * 0.82, a1 = -Math.PI * 0.18;
  for (let i = 0; i <= 6; i++) {
    const f = i / 6, a = a0 + f * (a1 - a0), big = i % 2 === 0, hot = i >= 5;
    const [x1, y1] = at(a, big ? 16.5 : 18.5), [x2, y2] = at(a, 21.5);
    node('line', { x1, y1, x2, y2, stroke: hot ? '#e0533c' : '#e5e7eb', 'stroke-width': big ? 1.8 : 1, 'stroke-linecap': 'round' }, root);
  }
  const e = node('text', { x: -11, y: 12, 'text-anchor': 'middle', fill: '#e5e7eb', 'font-size': 8.5, 'font-family': 'ui-monospace, monospace', 'font-weight': 700 }, root);
  e.textContent = 'E';
  const f = node('text', { x: 11, y: 12, 'text-anchor': 'middle', fill: '#e5e7eb', 'font-size': 8.5, 'font-family': 'ui-monospace, monospace', 'font-weight': 700 }, root);
  f.textContent = 'F';
  const needle = node('g', {}, root);
  node('path', { d: 'M-1.2 3 L0 -17 L1.2 3 Z', fill: '#f97316' }, needle);
  node('circle', { r: 3.6, fill: '#e5e7eb' }, needle);
  return needle;
}

function speedArcPath(f) {
  const c = Math.max(0.001, clamp01(f)), a0 = START, a1 = START + c * SWEEP, r = 35.5;
  const x0 = Math.cos(a0) * r, y0 = Math.sin(a0) * r, x1 = Math.cos(a1) * r, y1 = Math.sin(a1) * r;
  return `M${x0.toFixed(1)} ${y0.toFixed(1)} A${r} ${r} 0 ${c * SWEEP > Math.PI ? 1 : 0} 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`;
}

// Compact matte-black 3rd-person cockpit HUD matching the 1st-person 3D dashboard.
export function createDashCard(root) {
  const $ = (id) => root.querySelector(`#${id}`);
  const carSvg = $('dash'), bikeSvg = $('bike-dash');
  const tachoNeedle = buildDial($('dc-tacho'), { major: 8, minor: 2, label: 'x1000', red: 0.875, numeral: (i) => i });
  const bikeNeedle = buildDial($('bd-speed'), {
    major: 5, minor: 2, label: '', red: 0.8, numeral: (i) => i * 20,
    face: '#262b33', ring: '#d8dce2', hub: '#e5e7eb', hubStroke: '#d8dce2', needleColor: '#ef4423',
  });
  const fuelNeedle = buildFuelDial($('bd-fuel'));
  const place = (n, f) => n.setAttribute('transform', `rotate(${(((START + clamp01(f) * SWEEP) * 180) / Math.PI + 90).toFixed(1)})`);

  const els = {
    wheel: $('dc-wheel'), stalk: $('dc-stalk'), hornBg: $('dc-horn-bg'),
    gear: $('dc-gear'), kmh: $('dc-kmh'), arc: $('dc-speed-arc'),
    indL: $('dc-ind-l'), indR: $('dc-ind-r'),
    ledBrk: $('dc-led-brk'), ledEng: $('dc-led-eng'),
    bikeBar: $('bd-bar'), ledGrn: $('bd-led-grn'), ledAmb: $('bd-led-amb'), ledBlu: $('bd-led-blu'),
    bikeKeys: $('bike-keys'),
  };
  let shownSpeed = 0, shownRpm = 0, lastGear = '';

  return {
    update(ride, dt = 1 / 60, now = performance.now()) {
      const isCar = Boolean(ride.spec.cabin);
      carSvg.toggleAttribute('hidden', !isCar);
      bikeSvg.toggleAttribute('hidden', isCar);
      if (els.bikeKeys) els.bikeKeys.hidden = isCar;
      const ease = 1 - Math.exp(-14 * dt);

      if (!isCar) {
        const kmh = Math.abs(ride.speed) * 3.6;
        shownSpeed += (kmh - shownSpeed) * ease;
        place(bikeNeedle, shownSpeed / 100);
        const fuelJitter = Math.min(1, kmh / 40) * Math.sin(now / 140) * 1.4;
        fuelNeedle.setAttribute('transform', `rotate(${(22 + fuelJitter).toFixed(1)})`);
        const lock = ride.spec.lock || 0.6;
        els.bikeBar.setAttribute('transform', `translate(122,124) rotate(${((ride.steer / lock) * 7).toFixed(1)})`);
        const turnBlink = Math.abs(ride.steer) > 0.25 && Math.floor(now / 360) % 2 === 0;
        els.ledGrn.setAttribute('fill', turnBlink ? '#4ade80' : '#86efac');
        const warn = Boolean(ride.braking) || Boolean(ride.fallen) || (ride.driftIntensity || 0) > 0.2;
        els.ledAmb.setAttribute('fill', warn ? '#f59e0b' : '#fcd34d');
        const horn = now < (ride.hornUntil || 0);
        els.ledBlu.setAttribute('fill', horn || ride.boosting ? '#38bdf8' : '#93c5fd');
        return;
      }

      const { kmh, gear, rpm } = carTelemetry(ride);
      shownSpeed += (kmh - shownSpeed) * ease;
      const idle = ride.stalled ? 0 : 0.01 * Math.sin(now / 90);
      shownRpm += ((ride.stalled ? 0 : rpm) + idle - shownRpm) * ease;
      place(tachoNeedle, shownRpm);

      const lock = ride.spec.lock || 1;
      els.wheel.setAttribute('transform', `translate(122,136) rotate(${((ride.steer / lock) * 60).toFixed(1)})`);
      const ind = ride.indicator || 0;
      els.stalk.setAttribute('transform', `rotate(${-12 + ind * 16})`);
      const blink = Math.floor(now / 420) % 2 === 0;
      els.indL.setAttribute('fill', ind === -1 && blink ? '#d4a02c' : '#32363b');
      els.indR.setAttribute('fill', ind === 1 && blink ? '#d4a02c' : '#32363b');

      const text = ride.stalled ? 'OFF' : gear === 'N' || gear === 'R' ? gear : `D${gear}`;
      if (text !== lastGear) {
        lastGear = text;
        els.gear.textContent = text;
        els.gear.setAttribute('fill', ride.stalled ? '#c53030' : '#9ca3af');
      }
      els.kmh.textContent = String(Math.round(shownSpeed));
      els.arc.setAttribute('d', shownSpeed > 0.5 ? speedArcPath(shownSpeed / 80) : '');

      const brkOn = Boolean(ride.braking) || (ride.stalled && Math.floor(now / 350) % 2 === 0);
      els.ledBrk.setAttribute('stroke', brkOn ? '#c53030' : '#2a2d33');
      const dmg = ride.damage || 0;
      els.ledEng.setAttribute('stroke', ride.stalled || dmg >= 0.75 ? '#c53030' : dmg >= 0.35 ? '#c88a2b' : '#2a2d33');

      const horn = now < (ride.hornUntil || 0);
      els.hornBg.setAttribute('fill', horn ? '#2e333b' : '#1b1e23');
      els.hornBg.setAttribute('stroke', horn ? '#c5ccd6' : '#424750');
    },
  };
}
