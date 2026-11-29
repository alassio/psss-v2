/**
 * @file Phase 48 (`48.4`, `48.D20`, `48.D21`) — **the limit-set figure at a given time**: the motion resolved to a pose,
 * the pose enumerated and spread over the particles, and — while it moves — the NEXT pose built in slices and glided to.
 * Pure (bare-Node loadable).
 *
 * ⚠️⚠️ **A moving limit set NEVER holds its positions and never steps.** Re-enumerating every frame costs 5.5 ms at depth 9
 * and 41 ms at depth 11 (measured, `phase48/t4-cost.mts`), over `48.D20`'s 3 ms; Phase 47's Grand Tour stuttered
 * exactly when a stepped result was handed to the figure. So the pose `F` frames AHEAD is built a slice of word subtrees
 * per frame, and the figure GLIDES from the previous pose to the newest one meanwhile — every particle keeps its word,
 * and a deforming limit set never swaps two words' places (research §5.4), so the glide is the motion itself.
 * A still figure is enumerated once and cached (by its resolved pose).
 */
import type { LimitSetConfig } from '../../core/interfaces.ts';
import { gasketGens, necklaceGens, parabolicPower, SPHERE_CENTRES, sphereCount, sphereRadiusLimit, type SphereArrangement } from './groups.ts';
import { liftMu } from './guard.ts';
import { createLayout, spreadWords, type LimitSetLayout } from './layout.ts';
import { MU_ROUTE_BY_KEY, muRouteAt } from './routes.ts';
import { enumerateMobiusWords, enumerateSphereWords, mobiusWordCount, sphereWordCount } from './words.ts';
import type { Mob } from './mobius.ts';

export interface LimitSetPose {
  kind: LimitSetConfig['kind'];
  mu: [number, number];
  loosen: number;
  flowT: number;
  spheres: SphereArrangement;
  radius: number;
  depth: number;
}

const TAU = 2 * Math.PI;

/** The pose at time `t` (seconds), the motion of `48.D21` applied to an already-RESOLVED config. */
export function poseAt(c: LimitSetConfig, t: number): LimitSetPose {
  let mu: [number, number] = [c.mu[0], c.mu[1]];
  let loosen = 0, flowT = 0, radius = c.radius;
  if (c.kind === 'necklace') {
    if (c.motion === 'loop') mu = [c.mu[0] + c.loopRadius * (Math.cos(TAU * t / c.loopTime) - 1), c.mu[1] + c.loopRadius * Math.sin(TAU * t / c.loopTime)];
    else if (c.motion === 'breathe') mu = [c.mu[0], c.mu[1] + c.breatheDepth * Math.sin(TAU * t / c.breatheRate)];
    else if (c.motion === 'route') { const r = MU_ROUTE_BY_KEY[c.route]; if (r) mu = muRouteAt(r, c.routeTime, t); }
    mu = liftMu(mu).mu;
  } else if (c.kind === 'gasket') {
    if (c.motion === 'breathe') loosen = c.breatheDepth * (1 - Math.cos(TAU * t / c.breatheRate)) / 2;
    else if (c.motion === 'flow') flowT = ((t / c.flowTime) % 1 + 1) % 1;
  } else if (c.motion === 'breathe') {
    radius = Math.max(0.05, Math.min(sphereRadiusLimit(c.spheres), c.radius + c.breatheDepth * Math.sin(TAU * t / c.breatheRate)));
  }
  return { kind: c.kind, mu, loosen, flowT, spheres: c.spheres, radius, depth: c.depth };
}

export function wordCount(p: LimitSetPose): number {
  return p.kind === 'spheres' ? sphereWordCount(sphereCount(p.spheres), p.depth) : mobiusWordCount(p.depth);
}

/**
 * The normalising radius: 1 for every kind. The Grandma normalisation's limit sets lie in the unit disc, and sphere dust
 * lies ON the sphere orthogonal to every mirror sphere, of radius √(1 − r²) — inside the unit ball at any radius
 * (measured, `phase48/t7-sphere-extent.mts`: octahedron r 0.21 → 0.977, r 0.707 → 0.707). ⚠️ It was `1 + limit`,
 * which drew the dust ~1.7× too small: a bound on the MIRRORS, not on the dust. A breath therefore shrinks the dust as it
 * really shrinks — the normalisation is per kind, never per pose, so the figure does not re-fit itself while it moves.
 */
function normFor(_p: LimitSetPose): number {
  return 1;
}

interface Build { pose: LimitSetPose; roots: number; prefix: number; done: number; count: number; src: Float64Array; first: Uint8Array; scale: Float32Array; gens: Mob[] | null; post: Mob | undefined }

export interface LimitSetRuntime {
  /** the pose glided FROM, the newest complete pose, and the displayed blend */
  A: LimitSetLayout; B: LimitSetLayout; out: LimitSetLayout;
  key: string;
  build: Build | null;
  /** frames per look-ahead pose, frames since the newest pose completed */
  F: number; since: number;
  dtEma: number;
  N: number;
}

export function createLimitSetRuntime(): LimitSetRuntime {
  return { A: createLayout(), B: createLayout(), out: createLayout(), key: '', build: null, F: 1, since: 0, dtEma: 1 / 60, N: 0 };
}

const poseKey = (p: LimitSetPose, N: number): string =>
  `${p.kind}|${p.mu[0]}|${p.mu[1]}|${p.loosen}|${p.flowT}|${p.spheres}|${p.radius}|${p.depth}|${N}`;

/**
 * `slicesWanted`: the build is cut into at least this many slices (the prefix level is the smallest that gives them), so
 * one frame's share is a small subtree and not a whole root's quarter of the words. 1 = the root subtrees.
 */
function startBuild(p: LimitSetPose, slicesWanted = 1): Build {
  const count = wordCount(p);
  const k = p.kind === 'spheres' ? sphereCount(p.spheres) : 4;
  const branch = k - 1;
  let prefix = 1, roots = k;
  while (roots < slicesWanted && prefix < p.depth) { prefix++; roots *= branch; }
  const gens = p.kind === 'necklace' ? necklaceGens(p.mu) : p.kind === 'gasket' ? gasketGens(p.loosen) : null;
  const post = p.kind === 'gasket' && p.flowT > 0 && gens ? parabolicPower(gens[1]!, p.flowT) : undefined;
  return {
    pose: p, roots, prefix, done: 0, count, gens, post,
    src: new Float64Array(count * (p.kind === 'spheres' ? 3 : 2)), first: new Uint8Array(count), scale: new Float32Array(count),
  };
}

/** Enumerate `n` more root subtrees of the build; returns true when it is complete. */
function advanceBuild(b: Build, n: number): boolean {
  const to = Math.min(b.roots, b.done + n);
  const p = b.pose;
  if (p.kind === 'spheres') enumerateSphereWords(SPHERE_CENTRES[p.spheres], p.radius, p.depth, [0.05, 0.03, 0.02], b.src, b.first, b.scale, b.done, to, b.prefix);
  else enumerateMobiusWords(b.gens!, p.depth, 0, 0, b.src, b.first, b.scale, b.post, b.done, to, b.prefix);
  b.done = to;
  return b.done >= b.roots;
}

function finish(b: Build, N: number, into: LimitSetLayout): void {
  const p = b.pose;
  spreadWords(b.src, p.kind === 'spheres' ? 3 : 2, b.count, b.first, b.scale, p.kind === 'spheres' ? sphereCount(p.spheres) : 4,
    N, normFor(p), 6 * normFor(p), into);
}

function copyLayout(from: LimitSetLayout, to: LimitSetLayout, N: number): void {
  if (to.pos.length < N * 3) { to.pos = new Float64Array(N * 3); to.word = new Float32Array(N); to.scale = new Float32Array(N); }
  to.pos.set(from.pos.subarray(0, N * 3)); to.word.set(from.word.subarray(0, N)); to.scale.set(from.scale.subarray(0, N));
}

/**
 * Frames per look-ahead pose: the estimated enumeration cost over a ~1.5 ms per-frame slice (≥ 1, ≤ 96). The rate is
 * MEASURED (`phase48/t10-step-profile.mts`): 0.5–0.7 µs per word enumerated, so 1 250 words per ms is the slow
 * end. ⚠️ The first model (`words / 5000 + 1` over 2 ms) under-counted ~4×: depth 7 rebuilt its whole pose EVERY frame
 * (2.6 ms) and depth 9 spent 4.5 ms a frame, over `48.D20`'s 3 ms. The spread on the completing frame is not sliced.
 */
function framesFor(p: LimitSetPose): number {
  const ms = wordCount(p) / 1250 + 0.3;
  // ≤ 96 frames (1.6 s at 60 Hz): the look-ahead is built for `t + F·dt`, so a longer F is a coarser glide, never a lag.
  return Math.max(1, Math.min(96, Math.ceil(ms / 1.5)));
}

/**
 * The figure this frame (`t` the motion clock, `dt` the frame in seconds). Returns the displayed layout (`N × 3` in
 * `[−1, 1]`, the Word and Scale channels). A still config is enumerated once per change; a moving one glides.
 */
export function stepLimitSet(rt: LimitSetRuntime, c: LimitSetConfig, t: number, dt: number, N: number): LimitSetLayout {
  if (dt > 0 && dt < 0.5) rt.dtEma += (dt - rt.dtEma) * 0.1;
  const now = poseAt(c, t);
  const key = poseKey(now, N);
  if (c.motion === 'off' || N !== rt.N || rt.key === '') {
    if (key !== rt.key || N !== rt.N) {
      const b = startBuild(now);
      advanceBuild(b, b.roots);
      finish(b, N, rt.B);
      copyLayout(rt.B, rt.A, N);
      copyLayout(rt.B, rt.out, N);
      rt.key = key; rt.N = N; rt.build = null; rt.since = 0;
    }
    if (c.motion === 'off') return rt.out;
  }
  // moving: build the pose F frames ahead in slices, glide A → B meanwhile
  if (rt.build === null) {
    rt.F = framesFor(now);
    // ⚠️ At least 4 slices per frame of the budget, so a frame's share is a small subtree (the root-only slicing put a
    // quarter of a depth-11 necklace — ~35 ms — into one frame).
    rt.build = startBuild(poseAt(c, t + rt.F * rt.dtEma), 4 * rt.F);
  }
  const perFrame = Math.ceil(rt.build.roots / rt.F);
  if (advanceBuild(rt.build, perFrame)) {
    copyLayout(rt.B, rt.A, N);
    finish(rt.build, N, rt.B);
    rt.build = null;
    rt.since = 0;
  } else {
    rt.since++;
  }
  const a = Math.min(1, (rt.since + 1) / rt.F);
  const out = rt.out, A = rt.A, B = rt.B;
  for (let i = 0; i < N * 3; i++) out.pos[i] = A.pos[i]! + (B.pos[i]! - A.pos[i]!) * a;
  for (let i = 0; i < N; i++) { out.word[i] = B.word[i]!; out.scale[i] = A.scale[i]! + (B.scale[i]! - A.scale[i]!) * a; }
  rt.key = key;
  return out;
}
