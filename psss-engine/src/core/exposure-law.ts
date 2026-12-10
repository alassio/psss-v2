/**
 * Phase 58 `58.A` / `58.B` — the LONG EXPOSURE's laws, as data and pure functions. **Imports nothing**, so
 * `checks/exposurecheck.mjs` loads it under bare Node and holds every law on synthetic input, and the GLSL in
 * `post-processors/long-exposure.ts` is written against these same constants (one owner of each number).
 *
 * The exposure is a trail measured in SECONDS of half-life instead of a per-frame survival: after `halfLife` seconds a
 * deposit keeps half its light. Shown through a LOG-DENSITY tone map with a black point (`58.D6`), the figure paints
 * veils, brush strokes and lace instead of saturating to white (probe `p106`).
 */

/** The Half-life control's range and default, in seconds (`58.D7`: the probe's useful value is ~4 s; 20 s ≈ a full exposure). */
export const EXPOSURE_HALF_LIFE_MIN = 0.5;
export const EXPOSURE_HALF_LIFE_MAX = 20;
export const EXPOSURE_HALF_LIFE_DEFAULT = 4;

/**
 * Trail on Top's default (owner 2026-12-08, after probe `xp`): how strongly the preset's ordinary trail is drawn over the
 * exposure. 0 = the veils alone; 0.5 = the figure's own look floating over its history; 1 = the original look dominant.
 */
export const TRAIL_ON_TOP_DEFAULT = 0.5;

/** The ordinary trail's display value laid over the exposure: `1 − e^{−x}` per channel, × the mix. */
export function trailOnTopValue(trail: number, top: number): number {
  return Math.min(1, Math.max(0, top)) * (1 - Math.exp(-Math.max(0, trail)));
}

/** Clamp a stored half-life into the control's range (an import that never passed the slider reaches this too). */
export function clampHalfLife(h: number): number {
  if (!Number.isFinite(h)) return EXPOSURE_HALF_LIFE_DEFAULT;
  return Math.min(EXPOSURE_HALF_LIFE_MAX, Math.max(EXPOSURE_HALF_LIFE_MIN, h));
}

/**
 * The per-frame survival for a frame of `dtSeconds`: `0.5^(dt/halfLife)`. ⚠️ **Seconds, never frames** — a frame-counted
 * survival would halve the exposure on a 120 Hz screen (the seeded defect `exposurecheck` §A holds).
 */
export function exposureSurvival(dtSeconds: number, halfLife: number): number {
  const dt = Number.isFinite(dtSeconds) && dtSeconds > 0 ? dtSeconds : 0;
  return Math.pow(0.5, dt / clampHalfLife(halfLife));
}

/** The statistics the log-density tone map is normalised by (`58.D6`): the lit pixels' p20 (floor), median and p99.7. */
export interface ExposureStats { floor: number; a: number; ref: number }

/** Fractions of the lit luminance distribution the three statistics are read at. */
export const EXPOSURE_FLOOR_Q = 0.2;
export const EXPOSURE_MEDIAN_Q = 0.5;
export const EXPOSURE_REF_Q = 0.997;
/** A pixel counts as lit above this fraction of the brightest one (the probe's rule). */
export const EXPOSURE_LIT_FRACTION = 1e-4;

let scratch = new Float32Array(4096);
/**
 * The statistics of a block of luminance values (`stride` components per value, the luminance in component 0) — the
 * 64² reduction the engine reads back. `null` when nothing is lit. ⚠️ A REUSED scratch sorted in place: this runs a few
 * times a second inside the frame loop (the `fluid-level.ts` rule against per-call garbage).
 */
export function exposureStats(data: ArrayLike<number>, stride: number): ExposureStats | null {
  let mx = 0;
  const n = Math.floor(data.length / stride);
  for (let i = 0; i < n; i++) { const v = data[i * stride]!; if (Number.isFinite(v) && v > mx) mx = v; }
  if (!(mx > 0)) return null;
  if (scratch.length < n) scratch = new Float32Array(n);
  let m = 0;
  for (let i = 0; i < n; i++) { const v = data[i * stride]!; if (Number.isFinite(v) && v > mx * EXPOSURE_LIT_FRACTION) scratch[m++] = v; }
  if (m === 0) return null;
  const lit = scratch.subarray(0, m);
  lit.sort();
  const at = (q: number): number => lit[Math.min(m - 1, Math.floor(q * (m - 1)))]!;
  const floor = at(EXPOSURE_FLOOR_Q);
  const a = Math.max(at(EXPOSURE_MEDIAN_Q), 1e-6);
  const ref = Math.max(at(EXPOSURE_REF_Q), floor + 1e-6);
  return { floor, a, ref };
}

/** One exponential step from `prev` toward `next` over `dtSeconds` with time constant `tauS` — the statistics' glide. */
export function glideStats(prev: ExposureStats | null, next: ExposureStats, dtSeconds: number, tauS: number): ExposureStats {
  if (!prev) return { ...next };
  const k = 1 - Math.exp(-Math.max(0, dtSeconds) / tauS);
  return {
    floor: prev.floor + (next.floor - prev.floor) * k,
    a: prev.a + (next.a - prev.a) * k,
    ref: prev.ref + (next.ref - prev.ref) * k,
  };
}

/**
 * The log-density value `v ∈ [0, 1]` of a luminance `L`: `log(1 + max(L − floor, 0)/a) / log(1 + (ref − floor)/a)`. ⚠️ **The
 * black point (`floor`) is the point**: without it the log map lifts the faint haze of a long exposure to grey (the probe's
 * `Rose` and `Kaleido Star`, and the seeded defect `exposurecheck` §C holds).
 */
export function logDensity(L: number, s: ExposureStats): number {
  if (!(L > s.floor)) return 0;
  const v = Math.log1p((L - s.floor) / s.a) / Math.log1p(Math.max(s.ref - s.floor, 1e-9) / s.a);
  return Math.min(1, Math.max(0, v));
}

/** `58.B` — the density colour's mix: 0 = the particles' own (log-mapped) colour, 1 = the palette sampled at `v`, × `v`. */
export function densityColourMix(own: readonly [number, number, number], palette: readonly [number, number, number], v: number, mix: number): [number, number, number] {
  const m = Math.min(1, Math.max(0, mix));
  return [0, 1, 2].map((i) => own[i]! * (1 - m) + palette[i]! * v * m) as [number, number, number];
}

/** The statistics' glide time constant, seconds (`58.D6`: smoothed over ~1 s so the picture never pumps). */
export const EXPOSURE_STATS_TAU_S = 1.0;
