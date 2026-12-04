/**
 * @file Phase 49 (`49.2`, `49.D26`) — **the 4-D figure config: defaults, ranges, clamps** — the one owner of every bound.
 * Pure (bare-Node loadable). The figure is the Hopf fibration (the quaternion kind was removed, owner 2026-12-03); a stored
 * block with words this resolver no longer knows falls back to its defaults.
 */
import type { FourDConfig } from '../../core/interfaces.ts';
import { ETA_MAX, ETA_MIN } from './hopf.ts';
import { DEFAULT_ROUTE, FOURD_ROUTE_BY_KEY } from './routes.ts';

export const FOURD_DEFAULTS: FourDConfig = {
  projection: 'stereographic',
  hopf: { pattern: 'torus', fibres: 24, latitude: 0.8, spread: 0.4, tori: 3, turns: 1 },
  motion: 'off',
  flowTime: 20, breatheDepth: 0.4, breatheTime: 30, turnTime: 60, turnPlane: 'xw',
  route: DEFAULT_ROUTE, routeTime: 90,
};

/** The slider ranges — one owner for the UI, the resolver's clamps, the Mixer's bounds and the checker. */
export const FOURD_RANGES = {
  fibres: [1, 96], rings: [2, 6], latitude: [ETA_MIN, ETA_MAX], spread: [0, 1.5], tori: [1, 8], turns: [0, 4],
  flowTime: [4, 600], breatheDepth: [0, 0.75], breatheTime: [4, 600], turnTime: [4, 600], routeTime: [10, 900],
} as const;

/** The motion modes (`49.D8`). */
export const FOURD_MOTIONS: readonly FourDConfig['motion'][] = ['off', 'flow', 'breathe', 'turn', 'route'];

const clamp = (v: unknown, r: readonly [number, number], d: number): number =>
  (typeof v === 'number' && Number.isFinite(v) ? Math.max(r[0], Math.min(r[1], v)) : d);

/** The config the engine runs: every field present and clamped; an unknown word falls back to its default. */
export function resolveFourD(c: Partial<FourDConfig> | null | undefined): FourDConfig {
  const D = FOURD_DEFAULTS, R = FOURD_RANGES;
  const projection: FourDConfig['projection'] = c?.projection === 'perspective' ? 'perspective' : 'stereographic';
  const h = c?.hopf;
  const pattern = h?.pattern === 'nested' || h?.pattern === 'spiral' || h?.pattern === 'rings' ? h.pattern : 'torus';
  const fibresR = pattern === 'rings' ? R.rings : R.fibres;
  const motion: FourDConfig['motion'] = FOURD_MOTIONS.includes(c?.motion as FourDConfig['motion']) ? c!.motion! : 'off';
  const route = typeof c?.route === 'string' && FOURD_ROUTE_BY_KEY[c.route] ? c.route : DEFAULT_ROUTE;
  return {
    projection,
    hopf: {
      pattern,
      fibres: Math.round(clamp(h?.fibres, fibresR, pattern === 'rings' ? 4 : D.hopf.fibres)),
      latitude: clamp(h?.latitude, R.latitude, D.hopf.latitude),
      spread: clamp(h?.spread, R.spread, D.hopf.spread),
      tori: Math.round(clamp(h?.tori, R.tori, D.hopf.tori)),
      turns: clamp(h?.turns, R.turns, D.hopf.turns),
    },
    motion,
    flowTime: clamp(c?.flowTime, R.flowTime, D.flowTime),
    breatheDepth: clamp(c?.breatheDepth, R.breatheDepth, D.breatheDepth),
    breatheTime: clamp(c?.breatheTime, R.breatheTime, D.breatheTime),
    turnTime: clamp(c?.turnTime, R.turnTime, D.turnTime),
    turnPlane: c?.turnPlane === 'yw' || c?.turnPlane === 'zw' ? c.turnPlane : 'xw',
    route,
    routeTime: clamp(c?.routeTime, R.routeTime, D.routeTime),
  };
}
