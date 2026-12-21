/**
 * Phase 60 `60.A` — the **string-art figure**'s block (`generators.chords`): its defaults, ranges and clamps. Imports
 * nothing (the `generators/limitset/` and `generators/fourd/` rule — the Score and a bare-Node checker load it).
 *
 * The figure is a TIMES TABLE of chords on a base curve (`60.D6`, owner 2026-12-17): dot i joins the point k·i along
 * the base — on a circle k = 2 draws the cardioid's envelope, k = 3 the nephroid's, and the integer shapes tour.
 * Probes: `p109c` (the flat bases) and `p110b` (the sphere bases).
 */

export type ChordsBase = 'circle' | 'ellipse' | 'polygon' | 'rose' | 'lemniscate' | 'superellipse' | 'astroid' | 'seam' | 'lantern';
export type ChordsMotion = 'glide' | 'tour';

export interface ChordsConfig {
  base: ChordsBase;
  /** Dots on the base — the base's resolution, 50–1000 (`60.D10`). */
  dots: number;
  /** Ellipse: the height/width ratio, 0.25–1 (1 = a circle). */
  aspect: number;
  /** Polygon: sides, 3–8 (`60.D6`, dots evenly along the perimeter). */
  sides: number;
  /** Rose: petals p, 2–7 (`60.D6`, r = cos(pθ)). */
  petals: number;
  /** Superellipse: the squarishness exponent n, 2–8 — n = 2 IS the circle, n → 8 the rounded rectangle (`61.D2`;
   *  the probe's default is 3, `p189`). Continuous, never rounded (the aspect/seamAmp pattern). */
  squarish: number;
  /** Seam: the latitude lobes (1–6) and their amplitude (lat = seamAmp·sin(2π·s·lobes)) — the tennis-ball curve, `p110b`. */
  lobes: number;
  seamAmp: number;
  /** Lantern: the latitude rings, 3–16 (the probe's default is 9, `p110b`). */
  rings: number;
  motion: ChordsMotion;
  /** Glide: the multiplier sweeps between these — a cosine ease, there and back over `period` (`60.D7`). */
  kMin: number;
  kMax: number;
  /** Glide: seconds for the there-and-back sweep, on the figure's clock (Speed). */
  period: number;
  /** Tour: the integer multipliers to visit, each lingered over `dwell` (`60.D7`; default 2, 3, 4, 5, 7, 9). */
  tour: number[];
  /** Tour: seconds the multiplier lingers near each entry before easing to the next (the ease itself is half a dwell). */
  dwell: number;
}

export const CHORDS_DEFAULTS: Readonly<ChordsConfig> = {
  base: 'circle', dots: 400, aspect: 0.6, sides: 6, petals: 5, squarish: 3, lobes: 2, seamAmp: 0.5, rings: 9,
  motion: 'glide', kMin: 2, kMax: 12, period: 16, tour: [2, 3, 4, 5, 7, 9], dwell: 2,
};

export const CHORD_BASES: readonly ChordsBase[] = ['circle', 'ellipse', 'polygon', 'rose', 'lemniscate', 'superellipse', 'astroid', 'seam', 'lantern'];
export const CHORD_MOTIONS: readonly ChordsMotion[] = ['glide', 'tour'];
/**
 * ⚠️ `60.D6` (probe): the FIRST sphere attempt — dots along a Fibonacci spiral — gave a shapeless tangle: that index
 * order lacks the regular structure the envelopes come from. **Never re-propose a spiral base.** The bases above are
 * the whole list — the six of `60.D6` plus the three flat ones of `61.D1` (owner 2026-12-21: lemniscate,
 * superellipse, astroid; the Lissajous candidate was DROPPED at proposal — "too much equal to our normal figures");
 * `normaliseChords` rejects anything else.
 */

const num = (v: unknown, lo: number, hi: number, d: number): number =>
  (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);

/** A stored block made safe (an import that never passed a slider reaches this). */
export function normaliseChords(c: Partial<ChordsConfig> | null | undefined): ChordsConfig {
  const d = CHORDS_DEFAULTS;
  const base = CHORD_BASES.includes(c?.base as ChordsBase) ? c!.base as ChordsBase : d.base;
  const motion = CHORD_MOTIONS.includes(c?.motion as ChordsMotion) ? c!.motion as ChordsMotion : d.motion;
  // The tour list: integers 2–24 kept in author order (k = 1 degenerates every chord to a point); anything else → the default list.
  let tour = Array.isArray(c?.tour)
    ? (c!.tour as unknown[]).filter((v): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 2 && v <= 24)
    : [];
  tour = tour.length > 0 ? [...new Set(tour)] : [...d.tour];
  const kMin = num(c?.kMin, 1.5, 24, d.kMin);
  const kMax = num(c?.kMax, 1.5, 24, d.kMax);
  return {
    base,
    dots: Math.round(num(c?.dots, 50, 1000, d.dots)),
    aspect: num(c?.aspect, 0.25, 1, d.aspect),
    sides: Math.round(num(c?.sides, 3, 8, d.sides)),
    petals: Math.round(num(c?.petals, 2, 7, d.petals)),
    squarish: num(c?.squarish, 2, 8, d.squarish),
    lobes: Math.round(num(c?.lobes, 1, 6, d.lobes)),
    seamAmp: num(c?.seamAmp, 0.1, 1, d.seamAmp),
    rings: Math.round(num(c?.rings, 3, 16, d.rings)),
    motion,
    kMin,
    // A kMax below the kMin would sweep an empty range backwards — the range is kept, the ends never equalised to a point.
    kMax: Math.max(kMin, kMax),
    period: num(c?.period, 4, 120, d.period),
    tour,
    dwell: num(c?.dwell, 0.25, 10, d.dwell),
  };
}