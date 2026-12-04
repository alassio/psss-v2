/**
 * @file Phase 49 (`49.2`, `49.D14`–`49.D18`) — **the 4-D figure runtime**: this frame's layout from a resolved config and the
 * clock. Imports nothing at runtime but its own siblings (bare-Node loadable: the Score and `fourdcheck`).
 *
 * The 4-D figure is the **Hopf fibration** (the quaternion Julia kind was removed by the owner on 2026-12-03 — not attractive
 * enough to keep). Its fibres are a closed form every frame (`hopf.ts`), rotated in 4-D (4D Spin + Turn) and projected HERE
 * (`49.D14`); the synthetic-`w` stage is skipped for this type.
 *
 * The output is the CURVE's buffer contract (`lsysPts`): `pos`, 3 floats per particle in about `[−1, 1]`, which the generator
 * scales by the curve's design fraction — so every model-space operator, 3-D Symmetry and the camera rotation apply after it
 * unchanged.
 */
import type { FourDConfig } from '../../core/interfaces.ts';
import { applyRot4, perspective4, rot4, stereographic4 } from './rotate4.ts';
import { hopfParticles, type HopfShape } from './hopf.ts';
import { hopfRouteAt } from './routes.ts';

const TAU = 2 * Math.PI;
/** The stage's Perspective constants (`core/deform-limits.ts` `W_VIEW_DISTANCE`, `W_MIN_DEN_FRACTION`; `fourdcheck` holds them). */
export const FOURD_VIEW_DISTANCE = 3;
export const FOURD_MIN_DEN_FRACTION = 0.25;
/** The pole guard's radius (`49.D16`): 3 figure half-extents of the output. */
export const POLE_GUARD_R = 3;
/** The output scale: the unit 3-sphere's stereographic image fits about [−1, 1]. */
export const HOPF_FIT = 0.32;

/** The pose at time `t` (seconds on the figure clock): the moving parameters, after Motion and Route. */
export interface FourDPose {
  hopf: HopfShape;
  flowS: number;
  /** extra rotation, turns, added to 4D Spin */
  turn: [number, number, number];
}

export function poseAt(cfg: FourDConfig, t: number): FourDPose {
  const h: HopfShape = { ...cfg.hopf };
  const turn: [number, number, number] = [0, 0, 0];
  let flowS = 0;
  const m = cfg.motion;
  if (m === 'turn') turn[cfg.turnPlane === 'xw' ? 0 : cfg.turnPlane === 'yw' ? 1 : 2] = t / cfg.turnTime;
  else if (m === 'flow') flowS = (TAU * t) / cfg.flowTime;
  else if (m === 'breathe') h.latitude += cfg.breatheDepth * Math.sin((TAU * t) / cfg.breatheTime);
  else if (m === 'route') {
    const r = hopfRouteAt(cfg.route, ((t / cfg.routeTime) % 1 + 1) % 1);
    if (cfg.route === 'unfoldingTori') h.pattern = 'nested';
    if (cfg.route === 'spiralBloom') h.pattern = 'spiral';
    h.spread = r.spread; h.turns = r.turns; h.latitude += r.latitudeOffset; turn[0] += r.turnXW;
  }
  return { hopf: h, flowS, turn };
}

export interface FourDLayout {
  pos: Float64Array;
  fibre: Float32Array;
  /** the fourth coordinate after rotation, `(w + 1) / 2` — exact on the unit 3-sphere */
  w: Float32Array;
}

export interface FourDRuntime {
  out: FourDLayout;
  h4: Float64Array;
  p4: Float64Array;
}

export function createFourDRuntime(): FourDRuntime {
  return { out: { pos: new Float64Array(0), fibre: new Float32Array(0), w: new Float32Array(0) }, h4: new Float64Array(0), p4: new Float64Array(4) };
}

function ensure(rt: FourDRuntime, N: number): void {
  if (rt.out.pos.length < N * 3) {
    rt.out = { pos: new Float64Array(N * 3), fibre: new Float32Array(N), w: new Float32Array(N) };
    rt.h4 = new Float64Array(N * 4);
  }
}

function project(cfg: FourDConfig, p: Float64Array, out: Float64Array, o: number): void {
  if (cfg.projection === 'perspective') {
    perspective4(p, out, o, FOURD_VIEW_DISTANCE, FOURD_MIN_DEN_FRACTION, 1);
    out[o] = out[o]! * 0.6; out[o + 1] = out[o + 1]! * 0.6; out[o + 2] = out[o + 2]! * 0.6;
  } else {
    // Scale into output units first, so the guard's radius is in figure half-extents.
    stereographic4(p, out, o, POLE_GUARD_R / HOPF_FIT);
    out[o] = out[o]! * HOPF_FIT; out[o + 1] = out[o + 1]! * HOPF_FIT; out[o + 2] = out[o + 2]! * HOPF_FIT;
  }
}

/**
 * One frame's layout. `t` is the figure clock (seconds; it advances with Speed — `49.D30`), `spin` the 4D Spin angles in
 * turns. `_dtFrames` is kept for the call sites' shape (a closed form needs no step).
 */
export function stepFourD(rt: FourDRuntime, cfg: FourDConfig, t: number, _dtFrames: number, N: number,
  spin: readonly [number, number, number]): FourDLayout {
  ensure(rt, N);
  const out = rt.out;
  const pose = poseAt(cfg, t);
  const R = rot4(spin[0] + pose.turn[0], spin[1] + pose.turn[1], spin[2] + pose.turn[2]);
  const p = rt.p4;
  hopfParticles(pose.hopf, N, pose.flowS, rt.h4, out.fibre);
  for (let i = 0; i < N; i++) {
    p[0] = rt.h4[i * 4]!; p[1] = rt.h4[i * 4 + 1]!; p[2] = rt.h4[i * 4 + 2]!; p[3] = rt.h4[i * 4 + 3]!;
    applyRot4(p, R);
    // On the unit 3-sphere the rotated w is exactly in [−1, 1]: no normalisation needed, so the colour cannot breathe.
    out.w[i] = (p[3]! + 1) / 2;
    project(cfg, p, out.pos, i * 3);
  }
  return out;
}
