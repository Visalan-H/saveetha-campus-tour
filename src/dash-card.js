import { carTelemetry } from './bicycle.js';

const NS = 'http://www.w3.org/2000/svg';
const START = Math.PI * 0.75, SWEEP = Math.PI * 1.5;
const GEAR_Y = { P: 174, R: 194, N: 214, D: 234 };
const clamp01 = (v) => Math.max(0, Math.min(1, v));

function node(tag, attrs, parent) {
  const n = document.createElementNS(NS, tag);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  parent?.appendChild(n);
  return n;
}

// Draws a chrome-rimmed dial with ticks and numerals and returns its needle group.
function buildDial(root, { major, minor, label, red = 2, numeral }) {
  const at = (a, r) => [Math.cos(a) * r, Math.sin(a) * r];
  node('circle', { r: 40, fill: 'url(#dc-dial)', stroke: 'url(#dc-chrome)', 'stroke-width': 3 }, root);
  node('circle', { r: 36.5, fill: 'none', stroke: '#ffffff18' }, root);
  for (let i = 0; i <= major * minor; i++) {
    const f = i / (major * minor), a = START + f * SWEEP, big = i % minor === 0, hot = f >= red;
    const [x1, y1] = at(a, big ? 27 : 31), [x2, y2] = at(a, 35);
    node('line', { x1, y1, x2, y2, stroke: hot ? '#f87171' : big ? '#e2e8f0' : '#64748b', 'stroke-width': big ? 1.6 : 0.8, 'stroke-linecap': 'round' }, root);
    if (!big) continue;
    const [tx, ty] = at(a, 20);
    const t = node('text', { x: tx, y: ty + 2.6, 'text-anchor': 'middle', fill: hot ? '#f87171' : '#cbd5e1', 'font-size': 7, 'font-family': 'ui-monospace, monospace', 'font-weight': 700 }, root);
    t.textContent = numeral(i / minor);
  }
  const caption = node('text', { y: 30, 'text-anchor': 'middle', fill: '#64748b', 'font-size': 6, 'font-weight': 700, 'letter-spacing': '.1em' }, root);
  caption.textContent = label;
  const needle = node('g', {}, root);
  node('path', { d: 'M-1.6 6 L0 -33 L1.6 6 Z', fill: '#ef4444', filter: 'url(#dc-glow)' }, needle);
  node('circle', { r: 4.2, fill: 'url(#dc-chrome)', stroke: '#0b1215' }, needle);
  node('path', { d: 'M-34 -14 A38 38 0 0 1 34 -14 L26 -4 A30 26 0 0 0 -26 -4Z', fill: 'url(#dc-glass)' }, root);
  return needle;
}

// A cockpit card that replaces the key list while driving a car. Gauges, pedals, wheel and lamps
// follow the ride, and pointing at a control names its key.
export function createDashCard(root) {
  const $ = (id) => root.querySelector(`#${id}`);
  const svg = root.querySelector('svg'), tip = $('dash-tip');
  const speedNeedle = buildDial($('dc-speedo'), { major: 8, minor: 2, label: 'km/h', numeral: (i) => i * 10 });
  const tachoNeedle = buildDial($('dc-tacho'), { major: 8, minor: 2, label: 'x1000 rpm', red: 0.8, numeral: (i) => i });
  const place = (n, f) => n.setAttribute('transform', `rotate(${(((START + clamp01(f) * SWEEP) * 180) / Math.PI + 90).toFixed(1)})`);
  const lamp = (id, on, lit, dark) => $(id).setAttribute('fill', on ? lit : dark);

  for (const part of root.querySelectorAll('.part')) {
    part.addEventListener('pointerenter', () => { svg.classList.add('focus'); part.classList.add('hot'); tip.textContent = part.dataset.tip; });
    part.addEventListener('pointerleave', () => { svg.classList.remove('focus'); part.classList.remove('hot'); tip.textContent = 'Hover a control'; });
  }

  const els = {
    wheel: $('dc-wheel'), gear: $('dc-gear'), kmh: $('dc-kmh'), bar: $('dc-bar'), pick: $('dc-gear-pick'),
    gas: $('dc-gas'), gasPad: $('dc-gas-pad'), brake: $('dc-brake'), brakePad: $('dc-brake-pad'),
    horn: $('dc-horn'), hornPad: $('dc-horn-pad'), boost: $('dc-boost'),
  };
  let shownSpeed = 0, shownRpm = 0, lastText = '';

  return {
    update(ride, dt = 1 / 60, now = performance.now()) {
      const { kmh, gear, rpm } = carTelemetry(ride);
      const ease = 1 - Math.exp(-14 * dt);
      shownSpeed += (kmh - shownSpeed) * ease;
      // The needle lifts a little with the engine, so an idling car is never perfectly still.
      const idle = ride.stalled ? 0 : 0.012 * Math.sin(now / 90);
      shownRpm += ((ride.stalled ? 0 : rpm) + idle - shownRpm) * ease;
      place(speedNeedle, shownSpeed / 80);
      place(tachoNeedle, shownRpm);

      const throttle = ride.throttle || 0, gas = throttle > 0.1 && !ride.stalled, brake = throttle < -0.1;
      const horn = now < (ride.hornUntil || 0), boost = Boolean(ride.boosting) && !ride.stalled;
      const lock = ride.spec.lock || 1;
      els.wheel.setAttribute('transform', `translate(180,206) rotate(${((ride.steer / lock) * 75).toFixed(1)})`);

      const text = ride.stalled ? 'OFF' : gear === 'N' || gear === 'R' ? gear : `D${gear}`;
      if (text !== lastText) {
        lastText = text;
        els.gear.textContent = text;
        els.gear.setAttribute('fill', ride.stalled ? '#f87171' : '#7dd3fc');
        els.pick.setAttribute('y', (GEAR_Y[gear === 'N' || gear === 'R' ? gear : 'D'] ?? 214) - 11);
      }
      els.kmh.textContent = `${Math.round(shownSpeed)} km/h`;
      els.bar.setAttribute('width', (6 + 54 * clamp01(shownSpeed / 80)).toFixed(1));
      lamp('dc-lamp-brake', Boolean(ride.braking) || (ride.stalled && Math.floor(now / 350) % 2 === 0), '#ff3b30', '#3b1111');
      lamp('dc-lamp-rev', gear === 'R', '#f8fafc', '#2a2f35');
      lamp('dc-lamp-horn', horn, '#fbbf24', '#3b2f0b');

      els.gasPad.setAttribute('transform', gas ? 'translate(0 3) scale(1 .94)' : '');
      els.brakePad.setAttribute('transform', brake ? 'translate(0 3)' : '');
      els.hornPad.setAttribute('fill', horn ? '#7a5a12' : 'url(#dc-cowl)');
      els.gas.classList.toggle('on', gas);
      els.brake.classList.toggle('on', brake);
      els.horn.classList.toggle('on', horn);
      els.boost.classList.toggle('on', boost);
    },
  };
}
