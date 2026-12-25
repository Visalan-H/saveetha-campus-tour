// `reach` scales how near plants and vehicles must be to show their finer shapes, `horizon` is
// where trees turn into their simplest shape, `shrubs` where shrubs end and `parked` where
// vehicles turn into a rough outline, all in metres. `speck` hides objects that would cover
// fewer pixels than this. `inside` keeps the block's courtyards and rooms while its walls
// hide them from a walker. Contact shading is the soft darkening where surfaces meet.
const TIERS = {
  low: { pixelRatio: 1, shadowMap: 1024, texture: 512, antialias: false, foliage: 0.45, grass: 900, aniso: 2, court: 0.35, reach: 0.4, vehicles: 0.3, horizon: 80, shrubs: 300, parked: 60, speck: 12, inside: false, contact: false, blades: false },
  mid: { pixelRatio: 1.25, shadowMap: 2048, texture: 1024, antialias: true, foliage: 0.75, grass: 2200, aniso: 4, court: 0.65, reach: 0.65, vehicles: 0.6, horizon: 150, shrubs: 450, parked: 100, speck: 6, inside: false, contact: false, blades: true },
  high: { pixelRatio: 1.75, shadowMap: 4096, texture: 1024, antialias: true, foliage: 1, grass: 4000, aniso: 8, court: 1, reach: 1, vehicles: 1, horizon: 320, shrubs: 900, parked: 200, speck: 2, inside: true, contact: true, blades: true },
};

// Lightest first. The keys are the ?q= values, the labels are what visitors see.
export const LEVELS = ['low', 'mid', 'high'];
export const LEVEL_NAMES = { low: 'Smooth', mid: 'Standard', high: 'Ultra' };
export const levelSettings = (level) => TIERS[level];

// Courtyard detail. court is the share of leaf clumps and cards to build. Low halves canvas textures.
export const courtScale = (q) => q?.court ?? 1;
export const courtTexScale = (q) => (q?.tier === 'low' ? 0.5 : 1);

// Chips that share the processor's memory, and software drawing. Thread count says nothing about these.
const SHARED_GPU = /Intel.*(HD|UHD|Iris)|Radeon(\(TM\))? Graphics|Vega \d+ |SwiftShader|llvmpipe|Basic Render/i;
const STRONG_GPU = /RTX|GTX 1[06]|Radeon RX|Apple M\d|Intel.*Arc/i;

// `gpu` is the graphics chip's name when the browser gives one. `learned` is the level that
// Auto settled on last time. `override` is a fixed choice and wins over both.
export function pickQuality({ mobile = false, dpr = 1, cores = 4, memory = 4, gpu = '', learned = null, override = null } = {}) {
  let tier;
  if (override && TIERS[override]) tier = override;
  else if (learned && TIERS[learned]) tier = learned;
  else if (mobile) tier = cores >= 8 && memory >= 6 ? 'mid' : 'low';
  else if (SHARED_GPU.test(gpu)) tier = 'low';
  else if (gpu && !STRONG_GPU.test(gpu)) tier = 'mid';
  else tier = cores >= 8 ? 'high' : 'mid';
  return { tier, ...TIERS[tier], pixelRatio: Math.min(dpr, TIERS[tier].pixelRatio) };
}

const WINDOW = 1000, GAP = 250, RATES = [60, 75, 90, 120], MIN_RATIO = 0.7;

// Watches the frame rate and picks the graphics level and resolution. Two slow seconds step
// down, a longer smooth stretch steps up. A step up that fails makes the next one wait twice
// as long, so the picture never flickers between two levels.
export class GraphicsGovernor {
  constructor({ level, auto = true, dpr = 1 }) {
    this.auto = auto;
    this.dpr = dpr;
    this.rate = RATES[0];
    this.fps = 0;
    this.patience = 8;
    this.sinceUp = Infinity;
    this.last = null;
    this.setLevel(level);
    this.rest(3);
  }

  get most() { return Math.min(this.dpr, TIERS[this.level].pixelRatio); }
  get least() { return Math.min(this.dpr, MIN_RATIO); }

  setLevel(level) {
    this.level = level;
    this.ratio = this.most;
  }

  // Ignores the next `windows` seconds, after anything that upsets the frame rate once.
  rest(windows = 1) {
    this.skip = windows;
    this.gaps = [];
    this.total = this.slow = this.smooth = 0;
  }

  // `now` is the frame's own time in milliseconds. Returns { level, ratio } when either changes.
  sample(now) {
    const gap = this.last === null ? 0 : now - this.last;
    this.last = now;
    // A hidden tab or a long pause says nothing about the graphics chip.
    if (gap <= 0) return null;
    if (gap > GAP && this.gaps.length === 0) return null;
    this.gaps.push(gap);
    this.total += gap;
    if (this.total < WINDOW) return null;
    const gaps = this.gaps.sort((a, b) => a - b);
    this.gaps = [];
    this.total = 0;
    // One or two long frames are a hitch, not a slow picture.
    const steady = gaps.length > 6 ? gaps.slice(0, -2) : gaps;
    this.fps = 1000 * steady.length / steady.reduce((a, b) => a + b, 0);
    // Frames wait for the screen, so the shortest gaps show how fast it refreshes.
    const shown = 1000 / gaps[Math.floor(gaps.length * 0.1)];
    this.rate = Math.max(this.rate, RATES.filter((r) => shown > r * 0.96).pop() ?? RATES[0]);
    this.sinceUp++;
    if (this.skip > 0) { this.skip--; return null; }
    this.slow = this.fps < this.rate * 0.8 ? this.slow + 1 : 0;
    this.smooth = this.fps > this.rate * 0.95 ? this.smooth + 1 : 0;
    if (this.slow >= 2) return this.stepDown();
    if (this.smooth >= this.patience) return this.stepUp();
    return null;
  }

  stepDown() {
    if (this.sinceUp < 20) this.patience = Math.min(240, this.patience * 2);
    this.sinceUp = Infinity;
    const lighter = this.auto && LEVELS[LEVELS.indexOf(this.level) - 1];
    // A lighter level costs less of the picture than a blurred one, so that comes first.
    if (lighter) this.setLevel(lighter);
    else if (this.ratio > this.least + 0.01) this.ratio = Math.max(this.least, this.ratio - 0.15);
    else { this.slow = 0; return null; }
    return this.changed();
  }

  stepUp() {
    const heavier = this.auto && LEVELS[LEVELS.indexOf(this.level) + 1];
    if (this.ratio < this.most - 0.01) this.ratio = Math.min(this.most, this.ratio + 0.15);
    else if (heavier) this.setLevel(heavier);
    else { this.smooth = 0; return null; }
    this.sinceUp = 0;
    return this.changed();
  }

  changed() {
    this.rest(1);
    return { level: this.level, ratio: this.ratio };
  }
}
