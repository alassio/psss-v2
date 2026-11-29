/**
 * @file Phase 48 (`48.2`, `48.D13`, `48.D16`, `48.D21`) — **the three limit-set kinds' groups.** Pure (bare-Node loadable).
 *
 * - **Necklace** — the Maskit slice: Grandma's recipe with `ta = −iμ`, `tb = 2` (`48.D13`).
 * - **Gasket** — Grandma's recipe at `ta = tb = 2` (the Apollonian gasket); *loosened* by `ta = 2 + ε` (`ε ≥ 0`), which
 *   pulls the tangent circles apart. Its **parabolic flow** is `b^t = I + t·(b − I)`, exact because `tr b = 2` makes
 *   `(b − I)² = 0`; `b¹ = b` maps the gasket onto itself, so the flow loops seamlessly (`48.D21`).
 * - **Sphere dust** — inversions in `k` equal spheres at the vertices of a regular polyhedron of circumradius 1
 *   (`48.D16`); the radius is limited to half the nearest-neighbour distance, where neighbours touch (the Schottky
 *   limit; `iteratedcheck` §C).
 */
import { grandma, mob, type Cx, type Mob } from './mobius.ts';

export type LimitSetKind = 'necklace' | 'gasket' | 'spheres';
export const LIMIT_SET_KINDS: readonly LimitSetKind[] = ['necklace', 'gasket', 'spheres'];

export type SphereArrangement = 'tetrahedron' | 'octahedron' | 'cube';
export const SPHERE_ARRANGEMENTS: readonly SphereArrangement[] = ['tetrahedron', 'octahedron', 'cube'];

export function necklaceGens(mu: Cx): Mob[] {
  return grandma([mu[1], -mu[0]], [2, 0]);   // ta = −iμ
}

export function gasketGens(loosen = 0): Mob[] {
  return grandma([2 + Math.max(0, loosen), 0], [2, 0]);
}

/** `b^t` for the gasket's parabolic `b` (`t` real): `I + t·(b − I)`. */
export function parabolicPower(b: Mob, t: number): Mob {
  return mob([1 + t * (b[0]! - 1), t * b[1]!], [t * b[2]!, t * b[3]!], [t * b[4]!, t * b[5]!], [1 + t * (b[6]! - 1), t * b[7]!]);
}

const S3 = 1 / Math.sqrt(3);
/** Unit-circumradius vertex sets, `k × 3` interleaved. */
export const SPHERE_CENTRES: Record<SphereArrangement, readonly number[]> = {
  tetrahedron: [S3, S3, S3, S3, -S3, -S3, -S3, S3, -S3, -S3, -S3, S3],
  octahedron: [1, 0, 0, -1, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 1, 0, 0, -1],
  cube: [S3, S3, S3, S3, S3, -S3, S3, -S3, S3, S3, -S3, -S3, -S3, S3, S3, -S3, S3, -S3, -S3, -S3, S3, -S3, -S3, -S3],
};

/** The largest radius at which no two spheres overlap: half the nearest-neighbour distance (`48.D16`). */
export function sphereRadiusLimit(arr: SphereArrangement): number {
  const c = SPHERE_CENTRES[arr], k = c.length / 3;
  let best = Infinity;
  for (let i = 0; i < k; i++) for (let j = i + 1; j < k; j++) {
    best = Math.min(best, Math.hypot(c[3 * i]! - c[3 * j]!, c[3 * i + 1]! - c[3 * j + 1]!, c[3 * i + 2]! - c[3 * j + 2]!));
  }
  return best / 2;
}

export function sphereCount(arr: SphereArrangement): number {
  return SPHERE_CENTRES[arr].length / 3;
}
