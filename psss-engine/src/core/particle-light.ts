/**
 * Phase 58 `58.C` — **Particle Light** (backlog ideas 22 + 23): each particle's BRIGHTNESS driven by coupled oscillators
 * (Waves, Strand arcs) or by a light pattern fixed in view space that the figure turns through (Scan, Ripple,
 * Interference). Pure; it imports only `view-ref.ts`, itself import-free — `checks/lightcheck.mjs` holds every law under bare Node; `main.ts` calls
 * `step()` once per frame after the figure's screen positions are known (stage 4) and multiplies the result into the
 * packed lightness channel the point / splat pass already reads (v8 31.2).
 *
 * Decisions: one mode at a time (`58.D9`); NO unison end state — the waves stay local (`58.D10`); brightness only
 * (`58.D11`); the patterns move by themselves on the figure's clock, fixed in VIEW space (`58.D12`). Probes: `p107b`,
 * `p107c`.
 */
import { VIEW_REF } from './view-ref.ts';   // 2D Image Rotation: the view, not the canvas

export type ParticleLightMode = 'off' | 'waves' | 'arcs' | 'scan' | 'ripple' | 'interference';
export const PARTICLE_LIGHT_MODES: readonly ParticleLightMode[] = ['off', 'waves', 'arcs', 'scan', 'ripple', 'interference'];

export interface ParticleLightConfig {
  mode: ParticleLightMode;
  /** 0–1: how deep the light swings (0 = no effect, 1 = from black to full). */
  contrast: number;
  /** Cycles per second of the oscillators / the sweep (0.05–3). */
  speed: number;
  /** Pixels: the coupling reach (waves), the band width (scan) or the wavelength (ripple, interference). 10–400. */
  scale: number;
  /** Waves and arcs only: the coupling strength (0–8). */
  coupling?: number;
}

export const PARTICLE_LIGHT_DEFAULTS: Readonly<Required<ParticleLightConfig>> = {
  mode: 'off', contrast: 0.8, speed: 0.5, scale: 60, coupling: 3,
};
export const PARTICLE_LIGHT_RANGES = {
  contrast: [0, 1], speed: [0.05, 3], scale: [10, 400], coupling: [0, 8],
} as const;

const clamp = (v: number, lo: number, hi: number, d: number): number => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);

/** A stored block made safe (an import that never passed a slider reaches this). `null` = absent / off. */
export function normaliseParticleLight(c: Partial<ParticleLightConfig> | null | undefined): ParticleLightConfig | null {
  if (!c || typeof c !== 'object') return null;
  const mode = PARTICLE_LIGHT_MODES.includes(c.mode as ParticleLightMode) ? c.mode as ParticleLightMode : 'off';
  if (mode === 'off') return null;
  const d = PARTICLE_LIGHT_DEFAULTS, r = PARTICLE_LIGHT_RANGES;
  const out: ParticleLightConfig = {
    mode,
    contrast: clamp(c.contrast ?? d.contrast, r.contrast[0], r.contrast[1], d.contrast),
    speed: clamp(c.speed ?? d.speed, r.speed[0], r.speed[1], d.speed),
    scale: clamp(c.scale ?? d.scale, r.scale[0], r.scale[1], d.scale),
  };
  if (mode === 'waves' || mode === 'arcs') out.coupling = clamp(c.coupling ?? d.coupling, r.coupling[0], r.coupling[1], d.coupling);
  return out;
}

/** The seeded stream (mulberry32) — the light is reproducible: one preset looks the same every time (`58.D10`). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const PARTICLE_LIGHT_SEED = 0x5eed1e17;

/** The brightness multiplier of a light value `f ∈ [0,1]` at contrast `c`: `1 − c + c·f` (1 = untouched). */
export const lightMultiplier = (f: number, c: number): number => 1 - c + c * f;

/** The order parameter r = |mean e^{iθ}| of a set of phases (0 = incoherent, 1 = in step) — the probe's measure. */
export function orderParameter(theta: ArrayLike<number>, n = theta.length): number {
  let sx = 0, sy = 0;
  for (let i = 0; i < n; i++) { sx += Math.cos(theta[i]!); sy += Math.sin(theta[i]!); }
  return n > 0 ? Math.hypot(sx, sy) / n : 0;
}

/** The view-space light patterns (`58.D12`): a value in [0,1] at a point (x, y px, z px) at time t. Exported for the checker. */
export const PATTERNS = {
  /** A band of width `w` swept back and forth through the figure along an axis that slowly turns. */
  scan(x: number, y: number, z: number, t: number, cx: number, cy: number, R: number, w: number, speed: number): number {
    const ang = 0.6 + 0.15 * t * speed;
    const nx = Math.cos(ang), ny = Math.sin(ang) * 0.8, nz = Math.sin(ang) * 0.6;
    const d = (x - cx) * nx + (y - cy) * ny + z * nz - R * Math.sin(2 * Math.PI * speed * 0.25 * t);
    return Math.exp(-(d * d) / (w * w));
  },
  /** Rings spreading from a source that orbits slowly. */
  ripple(x: number, y: number, z: number, t: number, cx: number, cy: number, R: number, lambda: number, speed: number): number {
    const sx = cx + 0.35 * R * Math.cos(0.2 * t), sy = cy + 0.35 * R * Math.sin(0.2 * t);
    const r = Math.hypot(x - sx, y - sy, z);
    return 0.5 * (1 + Math.cos((2 * Math.PI * r) / lambda - 2 * Math.PI * speed * t));
  },
  /** Two such sources: bright where their waves agree, dark where they cancel. */
  interference(x: number, y: number, z: number, t: number, cx: number, cy: number, R: number, lambda: number, speed: number): number {
    const a = 0.2 * t, k = (2 * Math.PI) / lambda, w = 2 * Math.PI * speed * t;
    const r1 = Math.hypot(x - (cx + 0.35 * R * Math.cos(a)), y - (cy + 0.35 * R * Math.sin(a)), z);
    const r2 = Math.hypot(x - (cx - 0.35 * R * Math.cos(a)), y - (cy - 0.35 * R * Math.sin(a)), z);
    return 0.5 + 0.25 * (Math.cos(k * r1 - w) + Math.cos(k * r2 - w));
  },
};

/**
 * The runtime: the oscillators' phases and natural rates (seeded), and the per-frame step. One instance in `main.ts`.
 * ⚠️ **Local coupling only** (`58.D10`): Waves couple each particle to the MEAN FIELD of its own and the eight surrounding
 * grid cells (cell = Scale px; O(N), not O(N²)); Arcs to its index neighbours i±1, i±2. Neither has a global term, so
 * the figure never settles into one whole-figure pulse (`lightcheck` §A2 holds that on a ring).
 */
export class ParticleLight {
  private theta = new Float32Array(0);
  private omega = new Float32Array(0);
  private n = 0;
  private time = 0;
  private cellX = new Float32Array(0);
  private cellY = new Float32Array(0);
  private cellN = new Float32Array(0);
  private cellOf = new Int32Array(0);
  /** Each cell's 3×3 neighbourhood sums (Waves), and each particle's cos/sin of its phase (both modes) — see `step()`. */
  private boxX = new Float32Array(0);
  private boxY = new Float32Array(0);
  private boxN = new Float32Array(0);
  private cosT = new Float32Array(0);
  private sinT = new Float32Array(0);

  /** Forget the phases (a preset change, a mode change): the next step re-seeds them. */
  reset(): void { this.n = 0; this.time = 0; }

  /** The phases, for the checker and the test hook (a view, not a copy). */
  phases(): Float32Array { return this.theta.subarray(0, this.n); }

  private seed(n: number, speed: number): void {
    if (this.theta.length < n) { this.theta = new Float32Array(n); this.omega = new Float32Array(n); this.cellOf = new Int32Array(n); }
    const rnd = mulberry32(PARTICLE_LIGHT_SEED);
    for (let i = 0; i < n; i++) {
      this.theta[i] = rnd() * 2 * Math.PI;
      // natural rates spread ±15 % around Speed (Box–Muller), so phase waves form and drift instead of freezing
      const u = Math.max(1e-9, rnd()), v = rnd();
      this.omega[i] = 2 * Math.PI * speed * (1 + 0.15 * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v));
    }
    this.n = n;
  }

  /**
   * One frame: advance the light by `dt` seconds (the figure's clock) and write each particle's brightness multiplier
   * into `out[i]`. `pos` is the screen position array (stride 3, x and y in px), `depth` the normalised depth (0 near).
   */
  step(cfg: ParticleLightConfig, pos: ArrayLike<number>, depth: ArrayLike<number>, count: number,
    dt: number, width: number, height: number, out: Float32Array): void {
    const n = Math.min(count, out.length);
    const step = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 0;
    this.time += step;
    const t = this.time, c = cfg.contrast;
    const cx = width / 2, cy = height / 2, R = 0.5 * Math.min(width, height) * VIEW_REF.scale, zs = Math.min(width, height) * VIEW_REF.scale;
    if (cfg.mode === 'scan' || cfg.mode === 'ripple' || cfg.mode === 'interference') {
      const f = PATTERNS[cfg.mode];
      for (let i = 0; i < n; i++) {
        const x = pos[i * 3]!, y = pos[i * 3 + 1]!;
        out[i] = Number.isFinite(x) && Number.isFinite(y) ? lightMultiplier(f(x, y, (depth[i] ?? 0.5) * zs, t, cx, cy, R, cfg.scale, cfg.speed), c) : 1;
      }
      return;
    }
    if (this.n !== n) this.seed(n, cfg.speed);
    const th = this.theta, om = this.omega, K = cfg.coupling ?? PARTICLE_LIGHT_DEFAULTS.coupling;
    /*
     * ⚠️ **THE COUPLING TERM WITHOUT `hypot`, `atan2` OR A THIRD TRIG CALL** (performance round 2026-12-11: the `light`
     * section read 3.4–3.5 ms of CPU a frame). Kuramoto's `K·r·sin(ψ − θ)` with the mean field `r·e^{iψ} = (Σcos, Σsin)/n`
     * is, by `sin(ψ − θ) = sin ψ cos θ − cos ψ sin θ`, EXACTLY `K·(Σsin·cos θ − Σcos·sin θ)/n` — so each particle needs only
     * its own cos/sin, computed once. (Waves' old `min(1, m/cnt)` clamp is the identity: a mean of unit vectors never
     * exceeds 1.) The update ORDER is unchanged: Arcs stays sequential (a particle sees its already-updated neighbours —
     * the cached cos/sin are refreshed as it updates), Waves stays simultaneous (cell sums from the frame's start).
     */
    if (this.cosT.length < n) { this.cosT = new Float32Array(n); this.sinT = new Float32Array(n); }
    const CT = this.cosT, ST = this.sinT;
    if (cfg.mode === 'arcs') {
      for (let i = 0; i < n; i++) { CT[i] = Math.cos(th[i]!); ST[i] = Math.sin(th[i]!); }
      for (let i = 0; i < n; i++) {
        let sx = 0, sy = 0;
        for (let j = i - 2; j <= i + 2; j++) { if (j < 0 || j >= n || j === i) continue; sx += CT[j]!; sy += ST[j]!; }
        th[i] = th[i]! + step * (om[i]! + K * (sy * CT[i]! - sx * ST[i]!) / 4);
        CT[i] = Math.cos(th[i]!); ST[i] = Math.sin(th[i]!);
      }
    } else {
      // waves: the local mean field of a uniform grid (cell = Scale px), its own cell and the eight around it — summed
      // ONCE per cell into a 3×3 box (a few hundred cells), not once per particle (thousands, nine reads each)
      const cell = Math.max(4, cfg.scale);
      const gw = Math.max(1, Math.ceil(width / cell)), gh = Math.max(1, Math.ceil(height / cell)), cells = gw * gh;
      if (this.cellX.length < cells) {
        this.cellX = new Float32Array(cells); this.cellY = new Float32Array(cells); this.cellN = new Float32Array(cells);
        this.boxX = new Float32Array(cells); this.boxY = new Float32Array(cells); this.boxN = new Float32Array(cells);
      }
      const CX = this.cellX, CY = this.cellY, CN = this.cellN, BX = this.boxX, BY = this.boxY, BN = this.boxN;
      CX.fill(0, 0, cells); CY.fill(0, 0, cells); CN.fill(0, 0, cells);
      for (let i = 0; i < n; i++) {
        const x = pos[i * 3]!, y = pos[i * 3 + 1]!;
        if (!(x >= 0 && x < width && y >= 0 && y < height)) { this.cellOf[i] = -1; continue; }
        const k = Math.floor(y / cell) * gw + Math.floor(x / cell);
        this.cellOf[i] = k;
        const ci = Math.cos(th[i]!), si = Math.sin(th[i]!);
        CT[i] = ci; ST[i] = si;
        CX[k] = CX[k]! + ci; CY[k] = CY[k]! + si; CN[k] = CN[k]! + 1;
      }
      for (let gy = 0; gy < gh; gy++) {
        for (let gx = 0; gx < gw; gx++) {
          let sx = 0, sy = 0, cnt = 0;
          for (let dy = -1; dy <= 1; dy++) {
            const yy = gy + dy; if (yy < 0 || yy >= gh) continue;
            for (let dx = -1; dx <= 1; dx++) {
              const xx = gx + dx; if (xx < 0 || xx >= gw) continue;
              sx += CX[yy * gw + xx]!; sy += CY[yy * gw + xx]!; cnt += CN[yy * gw + xx]!;
            }
          }
          const k = gy * gw + gx;
          BX[k] = sx; BY[k] = sy; BN[k] = cnt;
        }
      }
      for (let i = 0; i < n; i++) {
        const k = this.cellOf[i]!;
        if (k < 0) { th[i] = th[i]! + step * om[i]!; continue; }
        const cnt = BN[k]!;
        th[i] = th[i]! + step * (om[i]! + (cnt > 0 ? K * (BY[k]! * CT[i]! - BX[k]! * ST[i]!) / cnt : 0));
      }
    }
    for (let i = 0; i < n; i++) {
      let a = th[i]! % (2 * Math.PI); if (a < 0) a += 2 * Math.PI; th[i] = a;
      out[i] = lightMultiplier(0.5 * (1 + Math.cos(a)), c);
    }
  }
}
