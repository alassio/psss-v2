/**
 * @file Phase 49 (`49.D5`, `49.D17`) — **the Hopf fibration**: the fibres and the four patterns. Imports nothing at runtime.
 *
 * The fibre over the base point with latitude `η` and longitude `φ` is the great circle
 *   `(e^{i(s+φ)} sin η, e^{is} cos η)`, `s ∈ [0, 2π)`,
 * on the unit 3-sphere, written as `(x, y, z, w) = (sin η cos(s+φ), sin η sin(s+φ), cos η cos s, cos η sin s)`. Any two
 * distinct fibres are LINKED exactly once (`fourdcheck` §A measures the Gauss linking integral).
 *
 * ⚠️ **Latitude and Spread are in RADIANS** (`η ∈ (0, π/2)`): the default 0.80 is the Clifford torus (π/4 ≈ 0.785), and the
 * *Unfolding tori* route opens Spread to 1.2 (`49.D24`).
 */

export type HopfPattern = 'torus' | 'nested' | 'spiral' | 'rings';

export interface HopfShape {
  pattern: HopfPattern;
  /** Fibres per torus (One torus, Nested tori), along the spiral (Spiral), or the ring count (Rings, 2–6). */
  fibres: number;
  latitude: number;
  spread: number;
  tori: number;
  turns: number;
}

const TAU = 2 * Math.PI;
export const ETA_MIN = 0.02;
export const ETA_MAX = Math.PI / 2 - 0.02;
const clampEta = (e: number): number => Math.max(ETA_MIN, Math.min(ETA_MAX, e));

/** How many fibres the pattern draws in total. */
export function fibreTotal(h: HopfShape): number {
  if (h.pattern === 'nested') return Math.max(1, h.fibres) * Math.max(1, h.tori);
  if (h.pattern === 'rings') return Math.max(2, Math.min(6, h.fibres));
  return Math.max(1, h.fibres);
}

/**
 * The base point `(η, φ)` of fibre `f` of `fibreTotal(h)`. Fibre order runs along longitude within a torus and torus by
 * torus over latitude, so *Fibre* colour sweeps the figure in one direction.
 */
export function fibreBase(h: HopfShape, f: number, out: [number, number]): void {
  const F = fibreTotal(h);
  if (h.pattern === 'torus') {
    out[0] = clampEta(h.latitude); out[1] = (TAU * f) / F; return;
  }
  if (h.pattern === 'nested') {
    const per = Math.max(1, h.fibres), T = Math.max(1, h.tori);
    const t = Math.floor(f / per), k = f - t * per;
    out[0] = clampEta(T > 1 ? h.latitude + (t / (T - 1) - 0.5) * h.spread : h.latitude);
    // Each torus is offset by half a step in longitude, so the tori do not stack their fibres in one meridian.
    out[1] = (TAU * (k + (t % 2) * 0.5)) / per; return;
  }
  if (h.pattern === 'spiral') {
    const u = F > 1 ? f / (F - 1) : 0;
    out[0] = clampEta(h.latitude + (u - 0.5) * h.spread); out[1] = TAU * h.turns * u; return;
  }
  // Rings: a few single fibres, spread over latitude and evenly over longitude — every pair still linked once.
  const u = F > 1 ? f / (F - 1) : 0.5;
  out[0] = clampEta(h.latitude + (u - 0.5) * h.spread); out[1] = (TAU * f) / F;
}

/** The point at parameter `s` on the fibre over `(η, φ)`, into `p = [x, y, z, w]`. */
export function fibrePoint(eta: number, phi: number, s: number, p: Float64Array | number[]): void {
  const se = Math.sin(eta), ce = Math.cos(eta);
  p[0] = se * Math.cos(s + phi); p[1] = se * Math.sin(s + phi); p[2] = ce * Math.cos(s); p[3] = ce * Math.sin(s);
}

/**
 * Fills `out4` (4 floats per particle) with `N` particles spread evenly over the fibres in fibre order, each fibre a
 * stroke along its circle, advanced by `flowS` radians (Flow), and `fibre` with each particle's fibre value in [0, 1).
 */
export function hopfParticles(h: HopfShape, N: number, flowS: number, out4: Float64Array, fibre: Float32Array): void {
  const F = fibreTotal(h);
  const base: [number, number] = [0, 0];
  let i = 0;
  for (let f = 0; f < F && i < N; f++) {
    const n = Math.floor(((f + 1) * N) / F) - Math.floor((f * N) / F);
    fibreBase(h, f, base);
    const fv = (f + 0.5) / F;
    // `fibrePoint`, inlined with its `sin η`/`cos η` taken ONCE per fibre (they depend on the fibre alone): the same
    // statements on the same operands, bit-identical — two of the six trig calls per particle per frame saved.
    const phi = base[1], se = Math.sin(base[0]), ce = Math.cos(base[0]), nn = Math.max(1, n);
    for (let k = 0; k < n && i < N; k++, i++) {
      const s = (TAU * k) / nn + flowS;
      out4[i * 4] = se * Math.cos(s + phi); out4[i * 4 + 1] = se * Math.sin(s + phi);
      out4[i * 4 + 2] = ce * Math.cos(s); out4[i * 4 + 3] = ce * Math.sin(s);
      fibre[i] = fv;
    }
  }
}
