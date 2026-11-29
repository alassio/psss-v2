/**
 * @file Phase 48 (`48.D15`) — **the discreteness guard**: a Necklace's `μ` must lie ABOVE the Maskit slice's boundary
 * (plus a margin), where the group is discrete and free and its limit set a necklace; below it the "limit set" is no
 * longer a fractal curve. The map's drag, the number fields, the motion, the Mixer's in-between and a loaded preset all
 * go through `liftMu`. Pure (bare-Node loadable).
 */
import { MASKIT_BOUNDARY } from './maskit-boundary.ts';
import type { Cx } from './mobius.ts';

export const MU_MARGIN = 0.01;

/** `Re μ` wrapped into `[−1, 1)` (the slice has period 2). */
export function wrapRe(re: number): number {
  const w = ((re + 1) % 2 + 2) % 2 - 1;
  return w;
}

/** The boundary's `Im μ` at `Re μ` (wrapped), by linear interpolation of the generated polyline. */
export function boundaryAt(re: number): number {
  const x = wrapRe(re);
  const B = MASKIT_BOUNDARY, n = B.length / 2;
  let lo = 0, hi = n - 1;
  if (x <= B[0]!) return B[1]!;
  if (x >= B[2 * (n - 1)]!) return B[2 * (n - 1) + 1]!;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (B[2 * mid]! <= x) lo = mid; else hi = mid; }
  const x0 = B[2 * lo]!, x1 = B[2 * hi]!, y0 = B[2 * lo + 1]!, y1 = B[2 * hi + 1]!;
  return x1 > x0 ? y0 + (y1 - y0) * (x - x0) / (x1 - x0) : Math.max(y0, y1);
}

/** Is `μ` valid (strictly above the boundary plus the margin)? */
export function muValid(mu: Cx): boolean {
  return Number.isFinite(mu[0]) && Number.isFinite(mu[1]) && mu[1] > boundaryAt(mu[0]) + MU_MARGIN;
}

/** `μ` lifted onto the valid region if it is below it (the real part is kept); a valid `μ` is returned as is. */
export function liftMu(mu: Cx): { mu: Cx; lifted: boolean } {
  if (!Number.isFinite(mu[0]) || !Number.isFinite(mu[1])) return { mu: [0, 2.2], lifted: true };
  if (muValid(mu)) return { mu, lifted: false };
  return { mu: [mu[0], boundaryAt(mu[0]) + MU_MARGIN + 1e-6], lifted: true };
}
