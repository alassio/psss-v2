/**
 * @file Phase 48 (`48.4`, `48.D15`–`48.D18`, `48.D21`) — **the limit-set config: defaults, ranges, clamps** — the one owner of
 * every bound. Pure (bare-Node loadable).
 */
import type { LimitSetConfig } from '../../core/interfaces.ts';
import { sphereCount, sphereRadiusLimit, type SphereArrangement } from './groups.ts';
import { liftMu } from './guard.ts';
import { MU_ROUTE_BY_KEY } from './routes.ts';

export const LIMIT_SET_DEFAULTS: LimitSetConfig = {
  kind: 'necklace', mu: [0.3, 2.0], depth: 9, spheres: 'octahedron', radius: 0.66,
  motion: 'off', loopTime: 40, loopRadius: 0.05, breatheDepth: 0.06, breatheRate: 30, flowTime: 20,
  route: 'alongTheEdge', routeTime: 90,
};

/** Word counts stay under ~250 000 (`48.D18`): the deepest level allowed per kind / arrangement. */
export function depthRange(kind: LimitSetConfig['kind'], spheres: SphereArrangement): [number, number] {
  if (kind !== 'spheres') return [4, 11];
  const k = sphereCount(spheres);
  let L = 3;
  while (k * Math.pow(k - 1, L) <= 250_000 && L < 11) L++;
  return [3, L];
}

const clamp = (v: number, lo: number, hi: number, d: number): number => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);

/** The config the engine runs: every field clamped; `μ` lifted above the boundary (`lifted` says so for the readout). */
export function resolveLimitSet(c: Partial<LimitSetConfig> | null | undefined): { cfg: LimitSetConfig; lifted: boolean } {
  const D = LIMIT_SET_DEFAULTS;
  const kind = c?.kind === 'gasket' || c?.kind === 'spheres' ? c.kind : 'necklace';
  const spheres = c?.spheres === 'tetrahedron' || c?.spheres === 'cube' ? c.spheres : 'octahedron';
  const [dLo, dHi] = depthRange(kind, spheres);
  const mu0: [number, number] = Array.isArray(c?.mu) && c!.mu.length === 2 ? [c!.mu[0], c!.mu[1]] : [D.mu[0], D.mu[1]];
  const lift = liftMu(mu0);
  const motionOk = (m: unknown): m is LimitSetConfig['motion'] =>
    m === 'off' || m === 'breathe' || (m === 'loop' && kind === 'necklace') || (m === 'route' && kind === 'necklace')
    || (m === 'flow' && kind === 'gasket');
  return {
    cfg: {
      kind, mu: lift.mu, depth: Math.round(clamp(c?.depth ?? D.depth, dLo, dHi, D.depth)), spheres,
      radius: clamp(c?.radius ?? D.radius, 0.05, sphereRadiusLimit(spheres), Math.min(D.radius, sphereRadiusLimit(spheres))),
      motion: motionOk(c?.motion) ? c!.motion! : 'off',
      loopTime: clamp(c?.loopTime ?? D.loopTime, 4, 600, D.loopTime),
      loopRadius: clamp(c?.loopRadius ?? D.loopRadius, 0.005, 0.5, D.loopRadius),
      breatheDepth: clamp(c?.breatheDepth ?? D.breatheDepth, 0, 0.5, D.breatheDepth),
      breatheRate: clamp(c?.breatheRate ?? D.breatheRate, 4, 600, D.breatheRate),
      flowTime: clamp(c?.flowTime ?? D.flowTime, 4, 600, D.flowTime),
      route: typeof c?.route === 'string' && MU_ROUTE_BY_KEY[c.route] ? c.route : D.route,
      routeTime: clamp(c?.routeTime ?? D.routeTime, 10, 900, D.routeTime),
    },
    lifted: lift.lifted,
  };
}
