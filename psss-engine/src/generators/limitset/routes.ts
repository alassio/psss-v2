/**
 * @file Phase 48 (`48.D22`) — **the three prepared `μ`-routes for a Necklace**, as data. Each is a closed polyline in
 * the `μ`-plane, sampled once, timed by ARC LENGTH so *Route Time* is its period; every point is lifted by the guard
 * (`liftMu`). Pure (bare-Node loadable).
 *
 * - *Along the edge* — just above the boundary from `Re μ = −1` to `1`, and back a little higher: the necklace changes
 *   character pearl by pearl along the slice.
 * - *Into the cusp* — down towards the `μ = 2i` cusp and back out: the pearls swell and pinch.
 * - *Pearl drift* — a slow loop through the region of large pearls.
 */
import { boundaryAt, liftMu } from './guard.ts';
import type { Cx } from './mobius.ts';

export interface MuRoute { key: string; label: string; points: readonly Cx[] }

function edge(): Cx[] {
  const out: Cx[] = [];
  for (let k = 0; k <= 40; k++) { const x = -0.98 + 1.96 * k / 40; out.push([x, boundaryAt(x) + 0.06]); }
  for (let k = 40; k >= 0; k--) { const x = -0.98 + 1.96 * k / 40; out.push([x, boundaryAt(x) + 0.14]); }
  return out;
}
function cusp(): Cx[] {
  const out: Cx[] = [];
  for (let k = 0; k <= 20; k++) { const t = k / 20; out.push([0.45 * (1 - t) + 0.02 * t, 2.35 * (1 - t) + 2.03 * t]); }
  for (let k = 0; k <= 20; k++) { const t = k / 20; out.push([0.02 * (1 - t) - 0.45 * t, 2.03 * (1 - t) + 2.35 * t]); }
  return out;
}
function drift(): Cx[] {
  const out: Cx[] = [];
  for (let k = 0; k < 48; k++) { const a = 2 * Math.PI * k / 48; out.push([0.25 * Math.cos(a), 2.32 + 0.16 * Math.sin(a)]); }
  return out;
}

export const MU_ROUTES: readonly MuRoute[] = [
  { key: 'alongTheEdge', label: 'Along the edge', points: edge() },
  { key: 'intoTheCusp', label: 'Into the cusp', points: cusp() },
  { key: 'pearlDrift', label: 'Pearl drift', points: drift() },
];
export const MU_ROUTE_BY_KEY: Record<string, MuRoute> = (() => {
  const o: Record<string, MuRoute> = {};
  for (const r of MU_ROUTES) o[r.key] = r;
  return o;
})();

const cache = new Map<string, { s: Float64Array; len: number }>();
function arc(r: MuRoute): { s: Float64Array; len: number } {
  const hit = cache.get(r.key);
  if (hit) return hit;
  const n = r.points.length, s = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) {
    const a = r.points[i]!, b = r.points[(i + 1) % n]!;
    s[i + 1] = s[i]! + Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  const out = { s, len: s[n]! };
  cache.set(r.key, out);
  return out;
}

/** The route's `μ` at time `t` (seconds), one round per `period`; closes exactly (`μ(period) = μ(0)`). */
export function muRouteAt(r: MuRoute, period: number, t: number): Cx {
  const { s, len } = arc(r);
  const n = r.points.length;
  const T = period > 0 ? period : 1;
  const target = (((t / T) % 1) + 1) % 1 * len;
  let lo = 0, hi = n;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (s[mid]! <= target) lo = mid; else hi = mid; }
  const a = r.points[lo]!, b = r.points[(lo + 1) % n]!;
  const seg = s[lo + 1]! - s[lo]!;
  const u = seg > 0 ? (target - s[lo]!) / seg : 0;
  return liftMu([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]).mu;
}
