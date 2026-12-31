import { SEC_FOUNTAIN, RING, blockToWorld, inPond, onBuilding } from './site.js';
import { CLIP_SECONDS } from './canteen-clips.js';
import { LINE_GAP } from './canteen-talk.js';

const STORE_KEY = 'campus-sound';
const KITCHEN = 0.8;
// A clip that arrives later than this no longer fits the scene.
const LATE = 0.6;
// Buttons that open or choose something. The walking and driving controls make their own sounds.
const MENU_BUTTONS = 'button:not(.action, #steer button), #moves, #order';
const fountain = blockToWorld(SEC_FOUNTAIN.u, SEC_FOUNTAIN.v);

const nearness = (distance, full, silent) => {
  const t = Math.min(1, Math.max(0, (silent - distance) / (silent - full)));
  return t * t;
};

// Loudness of each background sound at a spot, from 0 to 1.
export function ambienceAt(x, z, indoors = false) {
  const water = Math.max(nearness(Math.hypot(x - fountain.x, z - fountain.z), 3, 34), inPond(x, z, 6) ? 0.25 : 0);
  const court = Math.hypot(x, z) < RING.rIn;
  const birds = indoors ? 0.08 : onBuilding(x, z) ? 0.3 : court ? 0.7 : 1;
  const muffle = indoors ? 0.25 : 1;
  return { birds, water: water * muffle };
}

// How hard an engine turns at a speed, from 0 to 1. It drops at each gear change.
export function revsAt(speed, gears) {
  const v = Math.abs(speed), i = Math.max(0, gears.findIndex((top, k) => v < top || k === gears.length - 1));
  const low = i ? gears[i - 1] * 0.55 : 0;
  return Math.min(1, (v - low) / (gears[i] - low));
}

function readMuted() {
  try { return localStorage.getItem(STORE_KEY) === 'off'; } catch { return false; }
}

function noiseBuffer(ctx, seconds) {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate), data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

// Campus sounds are generated here. Only the canteen uses recorded clips, built into the page.
export function createSounds(button) {
  const Context = window.AudioContext || window.webkitAudioContext;
  let ctx = null, master, noise, water, muted = readMuted(), active = false;
  let nextBird = 0, level = { birds: 0, water: 0 }, sampled = 0;

  function build() {
    ctx = new Context();
    master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    noise = noiseBuffer(ctx, 3);

    water = ctx.createGain();
    water.gain.value = 0;
    water.connect(master);
    loop(900, 0.7, 'bandpass', 0.5).connect(water);
    loop(2600, 0.5, 'bandpass', 0.22).connect(water);
  }

  function loop(frequency, q, type, volume) {
    const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
    source.buffer = noise;
    source.loop = true;
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    gain.gain.value = volume;
    source.connect(filter).connect(gain);
    source.start();
    return gain;
  }

  function burst({ frequency, q = 1, type = 'bandpass', volume, seconds, delay = 0 }) {
    const at = ctx.currentTime + delay;
    const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
    source.buffer = noise;
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
    source.connect(filter).connect(gain).connect(master);
    source.start(at, Math.random() * 2, seconds + 0.05);
  }

  function tone(from, to, volume, seconds, delay = 0, pan = 0) {
    const at = ctx.currentTime + delay;
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(to, at + seconds);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(volume, at + seconds * 0.2);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
    osc.connect(gain);
    if (ctx.createStereoPanner) {
      const side = ctx.createStereoPanner();
      side.pan.value = pan;
      gain.connect(side).connect(master);
    } else gain.connect(master);
    osc.start(at);
    osc.stop(at + seconds + 0.05);
  }

  // Canteen scenes play short recorded clips, loaded and decoded the first time they are
  // needed. A script tag also works from a saved copy with the clips file beside it.
  const decoded = new Map();
  let clips = null;
  let kitchen = null, voice = null, cooking = null, line = 0;

  function loadClips() {
    clips ??= new Promise((done) => {
      const tag = document.createElement('script');
      tag.src = 'canteen-audio.js';
      tag.onload = () => done(globalThis.CANTEEN_CLIPS);
      tag.onerror = () => {
        tag.remove();
        clips = null;
        done(null);
      };
      document.head.append(tag);
    });
    return clips;
  }

  function clip(name) {
    if (!decoded.has(name)) decoded.set(name, loadClips().then((data) => {
      if (!data?.[name]) {
        decoded.delete(name);
        return null;
      }
      return ctx.decodeAudioData(Uint8Array.from(atob(data[name]), (c) => c.charCodeAt(0)).buffer).catch(() => null);
    }));
    return decoded.get(name);
  }

  function bus(volume) {
    const gain = ctx.createGain();
    gain.gain.value = volume;
    gain.connect(master);
    return gain;
  }

  function play(buffer, out, { at = ctx.currentTime, volume = 1, loop } = {}) {
    if (!buffer) return null;
    const source = ctx.createBufferSource(), gain = ctx.createGain();
    source.buffer = buffer;
    gain.gain.value = volume;
    source.connect(gain).connect(out);
    if (loop) {
      // The clip runs a little past its loop, so the seam is never heard.
      source.loop = true;
      source.loopStart = 0.1;
      source.loopEnd = 0.1 + loop;
    }
    source.start(at);
    if (loop) source.stop(at + 30);
    return source;
  }

  function effect(name, options) {
    kitchen ??= bus(KITCHEN);
    const out = kitchen, asked = ctx.currentTime;
    clip(name).then((buffer) => { if (out === kitchen && audible() && ctx.currentTime - asked < LATE) play(buffer, out, options); });
  }

  function release(gain, fade = 0.05) {
    if (!gain) return;
    gain.gain.cancelScheduledValues(ctx.currentTime);
    gain.gain.setTargetAtTime(0, ctx.currentTime, fade);
    setTimeout(() => gain.disconnect(), fade * 8000);
  }

  // What each way of getting food ready sounds like: one steady loop, and hits that repeat.
  const PREP = {
    cook: { loop: 'kitchen.fry', hit: 'kitchen.spatula', every: 2.42, first: 0.5, volume: 0.35 },
    blend: { loop: 'kitchen.mixer', volume: 0.6 },
    pour: { hit: 'kitchen.pour', every: 2.42, first: 0.1, volume: 1 },
    pick: { hit: 'kitchen.packet', every: 9, first: 0, volume: 1 },
  };

  // Air rushing past: noise that swells and fades as its pitch rises and falls.
  function swish() {
    const at = ctx.currentTime, source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
    source.buffer = noise;
    filter.type = 'bandpass';
    filter.Q.value = 1.1;
    filter.frequency.setValueAtTime(320, at);
    filter.frequency.exponentialRampToValueAtTime(1300, at + 0.2);
    filter.frequency.exponentialRampToValueAtTime(380, at + 0.55);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.3, at + 0.2);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.55);
    source.connect(filter).connect(gain).connect(master);
    source.start(at, Math.random() * 2, 0.6);
  }

  function birdCall(volume) {
    const base = 2100 + Math.random() * 1900, pan = Math.random() * 1.6 - 0.8, notes = 2 + Math.floor(Math.random() * 4);
    const rise = Math.random() < 0.5 ? 1.25 : 0.78;
    for (let i = 0; i < notes; i++) tone(base, base * rise, volume * (0.5 + Math.random() * 0.5), 0.09 + Math.random() * 0.06, i * 0.14, pan);
  }

  // A diesel knocks once for each firing, so its idle rattles instead of humming.
  function dieselKnock(motor, tone, noise) {
    const rate = ctx.createOscillator(), depth = ctx.createGain(), knock = ctx.createGain(), rattle = ctx.createBiquadFilter();
    rattle.type = 'bandpass';
    rattle.frequency.value = 1150;
    rattle.Q.value = 0.9;
    rate.type = 'sawtooth';
    rate.frequency.value = motor.idle;
    depth.gain.value = -0.5;
    knock.gain.value = 0.42;
    rate.connect(depth).connect(knock.gain);
    noise.connect(rattle).connect(knock).connect(tone);
    rate.start();
    return { rate, knock };
  }

  // The door, starter and air brakes of a bus. Compressed air is a hiss that thins out.
  function air(volume, seconds, delay = 0) {
    burst({ frequency: 2600, q: 0.5, type: 'highpass', volume, seconds, delay });
    burst({ frequency: 900, q: 0.8, volume: volume * 0.5, seconds: seconds * 0.5, delay });
  }
  const thud = (volume, delay) => {
    tone(105, 48, volume, 0.16, delay);
    burst({ frequency: 420, q: 0.9, volume: volume * 0.8, seconds: 0.08, delay });
  };
  const BUS = {
    step() { thud(0.2, 0); },
    open() { air(0.34, 0.55); thud(0.26, 0.05); thud(0.36, 0.56); },
    shut() { air(0.26, 0.5); thud(0.5, 0.66); air(0.18, 0.25, 0.7); },
    // The starter turns the engine over five times before it catches.
    start() {
      for (let i = 0; i < 5; i++) { tone(92, 58, 0.17, 0.11, i * 0.12); burst({ frequency: 760, q: 1.6, volume: 0.08, seconds: 0.09, delay: i * 0.12 }); }
      tone(38, 74, 0.3, 0.5, 0.58);
      burst({ frequency: 260, q: 0.7, volume: 0.3, seconds: 0.5, delay: 0.58 });
    },
    stop() { tone(46, 21, 0.26, 0.6); thud(0.16, 0.45); air(0.13, 0.7, 0.35); },
    brake() { air(0.28, 0.8); },
    release() { air(0.16, 0.35); },
  };
  let rolling = false;

  // Two rough tones and some hiss through one filter, which opens with the throttle.
  let engine = null;
  function startEngine(motor) {
    const out = ctx.createGain(), tone = ctx.createBiquadFilter(), hiss = ctx.createBufferSource(), breath = ctx.createGain();
    out.gain.value = 0;
    tone.type = 'lowpass';
    tone.Q.value = 1.4;
    tone.connect(out).connect(master);
    const pistons = ['sawtooth', 'square'].map((type) => {
      const note = ctx.createOscillator();
      note.type = type;
      note.connect(tone);
      note.start();
      return note;
    });
    hiss.buffer = noise;
    hiss.loop = true;
    breath.gain.value = 0.25;
    hiss.connect(breath).connect(tone);
    hiss.start();
    engine = { motor, out, tone, pistons, hiss, knock: motor.diesel ? dieselKnock(motor, tone, hiss) : null };
    // The starter of a bus runs first.
    engine.from = ctx.currentTime + (motor.diesel ? 0.55 : 0);
    rolling = false;
  }
  function stopEngine() {
    if (!engine) return;
    const { out, pistons, hiss, knock } = engine;
    release(out, 0.12);
    for (const source of [...pistons, hiss, ...(knock ? [knock.rate] : [])]) source.stop(ctx.currentTime + 0.9);
    engine = null;
  }

  // Electric horns hold two close notes.
  const HORNS = { bus: [277, 349, 0.75, 0.2], car: [415, 523, 0.42, 0.13], motorcycle: [430, 452, 0.3, 0.1], scooter: [520, 548, 0.24, 0.09] };
  function electricHorn([low, high, seconds, volume]) {
    const at = ctx.currentTime, reed = ctx.createBiquadFilter(), out = ctx.createGain();
    reed.type = 'lowpass';
    reed.frequency.value = 2600;
    out.gain.setValueAtTime(0.0001, at);
    out.gain.exponentialRampToValueAtTime(volume, at + 0.015);
    out.gain.setValueAtTime(volume, at + seconds - 0.05);
    out.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
    reed.connect(out).connect(master);
    for (const frequency of [low, high]) {
      const note = ctx.createOscillator();
      note.type = 'square';
      note.frequency.value = frequency;
      note.connect(reed);
      note.start(at);
      note.stop(at + seconds + 0.02);
    }
  }

  // One running tap, built the first time it is opened.
  let tap = null, tapOpen = false;
  function runTap(open) {
    if (!ctx || open === tapOpen) return;
    tapOpen = open;
    if (!tap) {
      tap = bus(0);
      loop(1500, 0.6, 'bandpass', 0.5).connect(tap);
      loop(4300, 0.7, 'bandpass', 0.35).connect(tap);
    }
    tap.gain.setTargetAtTime(open ? 0.2 : 0, ctx.currentTime, 0.08);
  }

  const audible = () => ctx && ctx.state === 'running' && active && !muted;
  const settle = () => master?.gain.setTargetAtTime(active && !muted ? 0.55 : 0, ctx.currentTime, 0.25);

  function sync() {
    button.setAttribute('aria-pressed', String(!muted));
    button.title = button.ariaLabel = muted ? 'Turn campus sounds on' : 'Mute campus sounds';
    settle();
  }

  // Browsers only allow sound after a tap or key press.
  function wake() {
    if (!Context || muted || !active) return;
    if (!ctx) build();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    settle();
  }
  for (const event of ['pointerup', 'keydown']) window.addEventListener(event, wake);
  // Heard on the way down to the button, so the tap that mutes the campus still ticks.
  window.addEventListener('click', ({ isTrusted, target }) => {
    if (isTrusted && audible() && target.closest?.(MENU_BUTTONS)) tone(1900, 1300, 0.1, 0.035);
  }, true);
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend().catch(() => {});
    else wake();
  });
  button.addEventListener('click', () => {
    muted = !muted;
    try { localStorage.setItem(STORE_KEY, muted ? 'off' : 'on'); } catch { /* Private windows can block storage. */ }
    wake();
    sync();
  });
  sync();

  return {
    get muted() { return muted; },
    get running() { return Boolean(audible()); },
    setActive(on) {
      if (active === on) return;
      active = on;
      settle();
    },
    update(x, z, indoors, now) {
      if (!audible()) return;
      if (now - sampled > 0.25) {
        sampled = now;
        level = ambienceAt(x, z, indoors);
        water.gain.setTargetAtTime(level.water * 0.32, ctx.currentTime, 0.4);
      }
      if (now > nextBird) {
        nextBird = now + 1.2 + Math.random() * 4.5;
        birdCall(0.05 * level.birds);
      }
    },
    step(running, indoors) {
      if (!audible()) return;
      const volume = (running ? 0.22 : 0.13) * (0.85 + Math.random() * 0.3);
      burst({ frequency: indoors ? 1500 : 620, q: 0.8, volume, seconds: indoors ? 0.05 : 0.09 });
      burst({ frequency: 140, type: 'lowpass', volume: volume * 1.5, seconds: 0.07 });
    },
    // A walker lands in another place at once.
    jump() {
      if (audible()) swish();
    },
    // Follows the engine of the vehicle in use, and falls silent without one.
    engine(ride) {
      const motor = ride?.spec.motor;
      if (engine && (!motor || motor !== engine.motor || !audible())) stopEngine();
      if (!motor || !audible()) return;
      if (!engine) startEngine(motor);
      const at = ctx.currentTime, revs = revsAt(ride.speed, motor.gears), load = ride.pedalling ? 1 : 0.4;
      const note = motor.idle + (motor.top - motor.idle) * revs;
      engine.pistons[0].frequency.setTargetAtTime(note, at, 0.05);
      engine.pistons[1].frequency.setTargetAtTime(note / 2, at, 0.05);
      engine.tone.frequency.setTargetAtTime(170 + 900 * revs * (0.4 + 0.6 * load), at, 0.07);
      if (engine.knock) {
        engine.knock.rate.frequency.setTargetAtTime(note, at, 0.05);
        engine.knock.knock.gain.setTargetAtTime(0.42 * (1 - 0.6 * revs), at, 0.1);
        // Air leaves the brakes as the bus comes to a stand, and as it moves off again.
        const speed = Math.abs(ride.speed);
        if (rolling && speed < 0.25) { rolling = false; BUS.brake(); }
        else if (!rolling && speed > 1.2) { rolling = true; BUS.release(); }
      }
      if (at < engine.from) return;
      const volume = ride.stalled && engine.knock ? 0 : motor.volume * (0.55 + 0.45 * load) * (0.6 + 0.4 * revs);
      engine.out.gain.setTargetAtTime(volume, at, 0.08);
    },
    // The door, steps, starter and brakes of a bus.
    bus(cue) {
      if (audible()) BUS[cue]?.();
    },
    // Two toots of a rubber-bulb horn, or the electric horn of a vehicle.
    horn(kind) {
      if (!audible()) return;
      if (HORNS[kind]) { electricHorn(HORNS[kind]); return; }
      for (const [delay, seconds] of [[0, 0.16], [0.21, 0.34]]) {
        const at = ctx.currentTime + delay, reed = ctx.createBiquadFilter(), out = ctx.createGain();
        reed.type = 'lowpass';
        reed.frequency.setValueAtTime(1700, at);
        reed.frequency.linearRampToValueAtTime(900, at + seconds);
        reed.Q.value = 3;
        out.gain.setValueAtTime(0.0001, at);
        out.gain.exponentialRampToValueAtTime(0.3, at + 0.02);
        out.gain.setValueAtTime(0.3, at + seconds * 0.7);
        out.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
        reed.connect(out).connect(master);
        for (const frequency of [311, 392]) {
          const note = ctx.createOscillator();
          note.type = 'sawtooth';
          note.frequency.setValueAtTime(frequency, at);
          note.frequency.linearRampToValueAtTime(frequency * 0.94, at + seconds);
          note.connect(reed);
          note.start(at);
          note.stop(at + seconds + 0.02);
        }
      }
    },
    // Gets clips ready early, so that a scene starts on time. The file can arrive before
    // the first tap has finished turning the sound on.
    load(names = []) {
      if (muted) return;
      loadClips();
      if (audible()) for (const name of names) clip(name);
    },
    // Starts the sound of getting food ready, and stops it again without a kind.
    prepare(kind) {
      release(cooking, 0.12);
      cooking = null;
      if (!kind || !audible()) return;
      const { loop, hit, every, first, volume } = PREP[kind];
      kitchen ??= bus(KITCHEN);
      const out = cooking = ctx.createGain(), at = ctx.currentTime;
      out.gain.setValueAtTime(0, at);
      out.gain.linearRampToValueAtTime(1, at + 0.2);
      out.connect(kitchen);
      if (loop) clip(loop).then((buffer) => { if (out === cooking) play(buffer, out, { loop: CLIP_SECONDS[loop], volume: kind === 'cook' ? 1 : volume }); });
      if (hit) clip(hit).then((buffer) => {
        if (out !== cooking) return;
        for (let t = first; t < 15; t += every) play(buffer, out, { at: ctx.currentTime + t, volume });
      });
    },
    tap: runTap,
    plate(drink) {
      if (audible()) effect(drink ? 'kitchen.glass' : 'kitchen.plate', { volume: 0.8 });
    },
    // One mouthful of soft, crunch, straw or sip. Each kind has three that take turns.
    bite(kind, turn) {
      if (audible()) effect(`kitchen.${kind}.${turn % 3}`);
    },
    // Speaks the clips of one line after each other, over a quieter kitchen.
    talk(names) {
      release(voice, 0.02);
      voice = null;
      if (!audible()) return;
      const out = voice = bus(1), mine = ++line, asked = ctx.currentTime;
      Promise.all(names.map(clip)).then((buffers) => {
        if (out !== voice || !audible() || ctx.currentTime - asked > LATE) return;
        let at = ctx.currentTime + 0.03;
        for (const buffer of buffers) {
          play(buffer, out, { at });
          at += (buffer?.duration || 0) + LINE_GAP;
        }
        if (!kitchen) return;
        kitchen.gain.setTargetAtTime(KITCHEN * 0.25, ctx.currentTime, 0.06);
        const quiet = kitchen;
        setTimeout(() => { if (mine === line && quiet === kitchen) kitchen.gain.setTargetAtTime(KITCHEN, ctx.currentTime, 0.15); }, (at - ctx.currentTime) * 1000);
      });
    },
    hush() {
      if (!ctx) return;
      for (const gain of [cooking, voice, kitchen]) release(gain);
      cooking = voice = kitchen = null;
    },
    freewheel() {
      if (audible()) burst({ frequency: 3400, q: 3, volume: 0.05, seconds: 0.02 });
    },
    flap() {
      if (!audible()) return;
      for (let i = 0; i < 9; i++) burst({ frequency: 900 + Math.random() * 500, volume: 0.13 * (1 - i / 11), seconds: 0.05, delay: i * 0.07 });
    },
  };
}
