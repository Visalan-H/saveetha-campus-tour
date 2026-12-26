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

// Matte-black analog RPM dial matching the 1st-person 3D dashboard.
function buildDial(root, { major, minor, label, red = 2, numeral }) {
  const at = (a, r) => [Math.cos(a) * r, Math.sin(a) * r];
  node('circle', { r: 40, fill: '#0a0b0d', stroke: '#454a52', 'stroke-width': 1.5 }, root);
  for (let i = 0; i <= major * minor; i++) {
    const f = i / (major * minor), a = START + f * SWEEP, big = i % minor === 0, hot = f >= red;
    const [x1, y1] = at(a, big ? 29 : 33), [x2, y2] = at(a, 37);
    node('line', { x1, y1, x2, y2, stroke: hot ? '#c53030' : big ? '#e5e7eb' : '#6b7280', 'stroke-width': big ? 1.5 : 0.8, 'stroke-linecap': 'round' }, root);
    if (!big) continue;
    const [tx, ty] = at(a, 21);
    const t = node('text', { x: tx, y: ty + 2.5, 'text-anchor': 'middle', fill: hot ? '#c53030' : '#d1d5db', 'font-size': 7.5, 'font-family': 'ui-monospace, monospace', 'font-weight': 700 }, root);
    t.textContent = numeral(i / minor);
  }
  const caption = node('text', { y: 29, 'text-anchor': 'middle', fill: '#6b7280', 'font-size': 6.5, 'font-weight': 600 }, root);
  caption.textContent = label;
  const needle = node('g', {}, root);
  node('path', { d: 'M-1.5 5 L0 -32 L1.5 5 Z', fill: '#dc2626' }, needle);
  node('circle', { r: 3.4, fill: '#26292e', stroke: '#6b7078', 'stroke-width': 1 }, needle);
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
  const tachoNeedle = buildDial($('dc-tacho'), { major: 8, minor: 2, label: 'x1000', red: 0.875, numeral: (i) => i });
  const place = (n, f) => n.setAttribute('transform', `rotate(${(((START + clamp01(f) * SWEEP) * 180) / Math.PI + 90).toFixed(1)})`);

  const els = {
    wheel: $('dc-wheel'), stalk: $('dc-stalk'), hornBg: $('dc-horn-bg'),
    gear: $('dc-gear'), kmh: $('dc-kmh'), arc: $('dc-speed-arc'),
    indL: $('dc-ind-l'), indR: $('dc-ind-r'),
    ledBrk: $('dc-led-brk'), ledEng: $('dc-led-eng'),
  };
  let shownSpeed = 0, shownRpm = 0, lastGear = '';

  return {
    update(ride, dt = 1 / 60, now = performance.now()) {
      const { kmh, gear, rpm } = carTelemetry(ride);
      const ease = 1 - Math.exp(-14 * dt);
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
