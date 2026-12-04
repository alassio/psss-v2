/**
 * @file Phase 49 (`49.D14`–`49.D16`) — **the 4-D rotation and the two projections of a 4-D figure.** Imports nothing at runtime
 * (the Score and `fourdcheck` load it under bare Node).
 *
 * ⚠️⚠️ **A DELIBERATE SECOND COPY of the 4-D stage's rotation in `lissajous.ts`** (the `wScale > 0` block): the same three
 * plane rotations in the same ORDER — X-W, then Y-W, then Z-W; the order is part of the contract, 4-D rotations do not
 * commute — with the angles in TURNS. A 4-D figure has a REAL fourth coordinate, so the synthetic-`w` stage is skipped for
 * it and this copy runs inside the figure source instead. `fourdcheck` §D holds the two equal to 1e-12 (the `triBasis`
 * precedent: a second copy is honest only while an instrument holds it to the first).
 */

const TAU = 2 * Math.PI;

/** The three angles' cosines and sines, hoisted out of the per-particle loop. */
export interface Rot4 { cxw: number; sxw: number; cyw: number; syw: number; czw: number; szw: number }

export function rot4(xwTurns: number, ywTurns: number, zwTurns: number): Rot4 {
  return {
    cxw: Math.cos(xwTurns * TAU), sxw: Math.sin(xwTurns * TAU),
    cyw: Math.cos(ywTurns * TAU), syw: Math.sin(ywTurns * TAU),
    czw: Math.cos(zwTurns * TAU), szw: Math.sin(zwTurns * TAU),
  };
}

/** Rotates `p = [x, y, z, w]` in place: X-W, then Y-W, then Z-W — the stage's own statements, verbatim. */
export function applyRot4(p: Float64Array | number[], r: Rot4): void {
  let x = p[0]!, y = p[1]!, z = p[2]!, w = p[3]!;
  let k = x * r.cxw - w * r.sxw; w = x * r.sxw + w * r.cxw; x = k;
  k = y * r.cyw - w * r.syw; w = y * r.syw + w * r.cyw; y = k;
  k = z * r.czw - w * r.szw; w = z * r.szw + w * r.czw; z = k;
  p[0] = x; p[1] = y; p[2] = z; p[3] = w;
}

/**
 * `49.D15` — **Perspective**: the 4-D stage's own divide, `d / max(minDen, d − w)`, with `d = viewDistance · h` and the
 * floor `minDen = minDenFraction · d` (the stage's magnification bound, never an epsilon). `h` is the figure's half-extent
 * in the units of `p` (1 for points on the unit 3-sphere).
 */
export function perspective4(p: Float64Array | number[], out: Float64Array | number[], o: number, viewDistance: number,
  minDenFraction: number, h: number): void {
  const d = viewDistance * h;
  const proj = d / Math.max(minDenFraction * d, d - p[3]!);
  out[o] = p[0]! * proj; out[o + 1] = p[1]! * proj; out[o + 2] = p[2]! * proj;
}

/**
 * `49.D15`/`49.D16` — **Stereographic** from the pole `w = 1` of the unit 3-sphere, `(x, y, z) / (1 − w)` — circles stay
 * circles — with the POLE GUARD: a circle through the pole projects to a line through infinity, so the radius is
 * compressed smoothly, `r' = R · tanh(r / R)`. A hard clip would make particles jump while the figure turns; `tanh` is
 * continuous and keeps every point finite and inside `R` (`fourdcheck` §C).
 */
export function stereographic4(p: Float64Array | number[], out: Float64Array | number[], o: number, R: number): void {
  // `1 − w` underflows to 0 exactly at the pole; a tiny floor keeps the direction, and tanh then saturates at R.
  const den = Math.max(1e-12, 1 - p[3]!);
  const x = p[0]! / den, y = p[1]! / den, z = p[2]! / den;
  const r = Math.sqrt(x * x + y * y + z * z);
  const s = r > 1e-12 ? (R * Math.tanh(r / R)) / r : 1;
  out[o] = x * s; out[o + 1] = y * s; out[o + 2] = z * s;
}

/** Stereographic WITHOUT the guard — the formula alone, for `fourdcheck` §B's circle fit away from the pole. */
export function stereographicRaw(p: Float64Array | number[], out: Float64Array | number[], o: number): void {
  const den = 1 - p[3]!;
  out[o] = p[0]! / den; out[o + 1] = p[1]! / den; out[o + 2] = p[2]! / den;
}
