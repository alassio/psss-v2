/**
 * @file Phase 49 (`49.D24`) — **the prepared routes** of the Hopf figure, each a closed path of its parameters over one
 * period. Imports nothing at runtime.
 *
 * Every route is a function of the phase `u ∈ [0, 1)` that returns to its start at `u = 1` (it CLOSES, `fourdcheck` §I), built
 * from `(1 − cos 2πu) / 2` — 0 → 1 → 0 with zero speed at the ends, so a loop never jerks at its seam.
 */

export interface HopfRoutePose { spread: number; turns: number; latitudeOffset: number; turnXW: number }

export interface FourDRoute {
  key: string;
  label: string;
  description: string;
}

const TAU = 2 * Math.PI;
const bump = (u: number): number => (1 - Math.cos(TAU * u)) / 2;

/** The ONE ordered list (the dropdown, the resolver and the checker read it). */
export const FOURD_ROUTES: readonly FourDRoute[] = [
  { key: 'unfoldingTori', label: 'Unfolding tori', description: 'Nested tori whose spread opens from 0.1 to 1.2 and closes again, turning in X-W.' },
  { key: 'spiralBloom', label: 'Spiral bloom', description: 'A spiral of fibres winding from 0 to 2 turns and back, breathing.' },
];

export const FOURD_ROUTE_BY_KEY: Readonly<Record<string, FourDRoute>> = Object.fromEntries(FOURD_ROUTES.map((r) => [r.key, r]));

export const DEFAULT_ROUTE = 'unfoldingTori';

/** A route at phase `u`. */
export function hopfRouteAt(key: string, u: number): HopfRoutePose {
  const b = bump(u);
  if (key === 'spiralBloom') return { spread: 0.9, turns: 2 * b, latitudeOffset: 0.25 * Math.sin(TAU * u), turnXW: 0 };
  // unfoldingTori: the spread opens and closes; the X-W turn makes one full turn per period (also closing: a whole turn).
  return { spread: 0.1 + 1.1 * b, turns: 1, latitudeOffset: 0, turnXW: u };
}
