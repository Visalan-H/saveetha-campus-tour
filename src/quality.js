const TIERS = {
  low: { pixelRatio: 1, shadowMap: 1024, texture: 512, antialias: false, foliage: 0.45, grass: 900, aniso: 2, court: 0.35, reach: 0.6, vehicles: 0.3 },
  mid: { pixelRatio: 1.25, shadowMap: 2048, texture: 1024, antialias: true, foliage: 0.75, grass: 2200, aniso: 4, court: 0.65, reach: 0.65, vehicles: 0.6 },
  high: { pixelRatio: 1.75, shadowMap: 4096, texture: 1024, antialias: true, foliage: 1, grass: 4000, aniso: 8, court: 1, reach: 1, vehicles: 1 },
};

// Courtyard detail. court is the share of leaf clumps and cards to build. Low halves canvas textures.
export const courtScale = (q) => q?.court ?? 1;
export const courtTexScale = (q) => (q?.tier === 'low' ? 0.5 : 1);

export function pickQuality({ mobile = false, dpr = 1, cores = 4, memory = 4, override = null } = {}) {
  let tier;
  if (override && TIERS[override]) tier = override;
  else if (mobile) tier = cores >= 8 && memory >= 6 ? 'mid' : 'low';
  else tier = cores >= 8 ? 'high' : 'mid';
  const t = TIERS[tier];
  return {
    tier,
    ...t,
    pixelRatio: Math.min(dpr, t.pixelRatio),
    minPixelRatio: Math.min(dpr, 0.7),
    maxPixelRatio: Math.min(dpr, t.pixelRatio),
  };
}

export class FrameGovernor {
  constructor(q, { low = 42, high = 57, window = 1.5 } = {}) {
    this.q = q;
    this.ratio = q.pixelRatio;
    this.low = low;
    this.high = high;
    this.window = window;
    this.t = 0;
    this.frames = 0;
  }

  sample(dt) {
    this.t += dt;
    this.frames++;
    if (this.t < this.window) return null;
    const fps = this.frames / this.t;
    this.t = 0;
    this.frames = 0;
    let next = this.ratio;
    if (fps < this.low) next = Math.max(this.q.minPixelRatio, this.ratio - 0.15);
    else if (fps > this.high) next = Math.min(this.q.maxPixelRatio, this.ratio + 0.1);
    if (Math.abs(next - this.ratio) < 1e-3) return null;
    this.ratio = next;
    return next;
  }
}
