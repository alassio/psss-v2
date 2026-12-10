/**
 * @file Phase 48 (`48.4`, `48.D24`, `48.D7`) — **the flame figure at a given time.** Pure (bare-Node loadable).
 *
 * ⚠️⚠️ **EVERY PARTICLE HAS A FIXED ADDRESS** — its own `K` transform choices and variation randoms (a hash of its index
 * and the step) applied to its own seed point: `p_i = f_{a1}(f_{a2}(… f_{aK}(x0_i)))`. With iid choices that IS the chaos
 * game after `K` steps, so the particles sample the flame's density — but each particle has ONE place on it: exactly
 * still while the genome is still, and moving continuously when the genome moves (the limit set's words, for a flame).
 * ⚠️ The first build ran the chaos game as a discrete map — a share of the particles stepped each frame and the drawn
 * position chased the map state — and that hopped every particle across the whole flame: with Motion OFF, 96–98 % moved
 * more than 1 % of the figure's size per frame (median 7–11 %), and the drawn positions, caught mid-chase, smeared the
 * filaments into a cloud (owner, 2026-11-23: *"just fast paced chaos"*; `phase48/t14`, `t15`, `flame-compare.png`).
 * Fixed address, measured: still under Off; under Rotate the median per-frame step 0.0004–0.0008 of the half-size.
 *
 * ⚠️ **A full build costs ~60 ns per particle-step**, so a MOVING flame never rebuilds in one frame: the next pose, one
 * interval after the newest, is built a slice of particles per frame, and the figure is drawn along a smooth curve
 * through the last poses (see `FlameRuntime`; the Grand Tour stutter lesson — never hold, never step). A non-finite
 * address takes its predecessor's point (invariant 12).
 *
 * The genome this frame: the config's own (`Off`); one transform turning (`Rotate a transform`, one turn per *Turn
 * Time*); a back-and-forth cuburn morph to another genome (variations CROSS-FADED, `morphGenome`) (`Morph between genomes`); or a closed chain of genomes, each
 * morphing into the next (`Route`, `48.D22`). Framed by the pose's own 2nd–98th percentile box when still, and by ONE
 * box enclosing the whole cycle when moving (`cycleBox`), so the figure never zooms or slides with its motion — unless
 * the genome's size really changes by more than 2.5× over the cycle (a morph to a much bigger flame), when the frame is
 * a periodic Catmull–Rom through the boxes of 16 phases of the cycle (4 per leg on a Route; `frameAt`) — a smooth zoom
 * that follows the size, never the per-pose jump.
 */
import type { FlameConfig } from '../../core/interfaces.ts';
import { applyTransform, cumulativeChances, fromHandles, morphGenome, pickTransform, resolveGenome, toHandles, type FlameGenome } from './genome.ts';
import { GENOME_BY_KEY, GENOME_ROUTE_BY_KEY } from './prepared.ts';

const TAU = 2 * Math.PI;
/** Phase 48 — the address length: the steps from a particle's seed to its place on the flame. */
// 12, not 20: fidelity to the density is the same (`t17`: 0.93 / 0.93) at 60 % of the cost, so poses come sooner.
export const FLAME_ADDRESS_STEPS = 12;
/** Measured build cost per particle-step (ms), the slow end (`t15`): sizes the look-ahead's slices. */
const MS_PER_STEP = 7e-5;
/**
 * Phase 57 (`57.D10`) — `frozen` holds the build's pacing at `MS_PER_STEP` instead of learning it from
 * `performance.now()`. Set ONLY by a compare half (`?compare=1`): two instances measuring their own timing would pace
 * their builds differently and an A = B comparison would drift. Off everywhere else — the normal app is unchanged.
 */
export const FLAME_PACING = { frozen: false };

export function genomeAt(c: FlameConfig, t: number): FlameGenome {
  const base: FlameGenome = c.finalTransform ? { transforms: c.transforms, finalTransform: c.finalTransform } : { transforms: c.transforms };
  if (c.motion === 'rotate') {
    const k = Math.min(c.rotateTransform, c.transforms.length - 1);
    const h = toHandles(c.transforms[k]!);
    const ts = c.transforms.slice();
    ts[k] = fromHandles({ ...h, rotate: h.rotate + TAU * t / c.turnTime }, c.transforms[k]!);
    return base.finalTransform ? { transforms: ts, finalTransform: base.finalTransform } : { transforms: ts };
  }
  if (c.motion === 'morph') {
    const to = GENOME_BY_KEY[c.morphTo];
    return to ? morphGenome(base, to.genome, (1 - Math.cos(TAU * t / c.morphTime)) / 2) : base;
  }
  if (c.motion === 'route') {
    const r = GENOME_ROUTE_BY_KEY[c.route];
    if (!r || r.genomes.length === 0) return base;
    const m = r.genomes.length;
    const ph = (((t / c.routeTime) % 1) + 1) % 1 * m;
    const i = Math.floor(ph), u = ph - i;
    const s = u * u * (3 - 2 * u);   // ease each leg, so the chain lingers on each genome
    const A = GENOME_BY_KEY[r.genomes[i % m]!]!.genome, B = GENOME_BY_KEY[r.genomes[(i + 1) % m]!]!.genome;
    return morphGenome(A, B, s);
  }
  return base;
}

/** A particle's fixed random number for step `k` (salted per use), in `[0, 1)`. */
function addr(i: number, k: number, salt: number): number {
  let h = (Math.imul(i, 0x9E3779B1) ^ Math.imul(k + 1, 0x85EBCA77) ^ Math.imul(salt, 0xC2B2AE3D)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7FEB352D) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x846CA68B) >>> 0;
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** One pose: raw positions `x, y`, the flame colour, its normalising box, and the motion time it shows. */
/** Phase 52 — `z` (the 3-D variations' depth) and `hasZ` (any non-zero: only then is z drawn — a flat pose stays bit-exact). */
interface FlamePose { xy: Float64Array; col: Float32Array; z: Float32Array; hasZ: boolean; cx: number; cy: number; half: number; T: number }
interface FlameBuild { g: FlameGenome; cum: Float64Array; done: number; into: FlamePose; F: number }

export interface FlameRuntime {
  /** Phase 52 — refill: the renewal phase (renewals so far, frame-rate independent) and each slot's epoch */
  refillPhase: number;
  epoch: Int32Array;
  /** the slots sorted by their renewal point `1 − h_s` (built once per particle count), and those points */
  refillOrder: Int32Array;
  refillAt: Float64Array;
  /**
   * ⚠️ **A RING OF TIME-STAMPED POSES, drawn through a SMOOTH CURVE** (cubic Hermite through four consecutive poses), never
   * a straight glide between two: a straight glide kinks the velocity at every pose change — measured on Spiral Bloom,
   * zero acceleration inside each interval and a spike every 12 frames (`t22-frame-and-kinks.mts`; owner: *"not showing
   * completely smooth animation"*). Each pose shows the motion at its own time `T`; the DISPLAY time `td` advances with
   * the clock and stays two poses behind the newest, so the curve always has its four points.
   */
  poses: FlamePose[];
  build: FlameBuild | null;
  /** `false` forces a full rebuild on the next step (a new genome, `setFlame`) */
  warm: boolean;
  key: string;
  F: number; dtEma: number; N: number;
  /** the display time (motion clock, s) */
  td: number;
  /**
   * ⚠️ A SPARE pose buffer: the pose leaving the ring is the next build's target, so a moving flame allocates NOTHING
   * per pose — the ring of 1 MB poses turned over every half second, and the browser's collector cost a 260 ms frame
   * (measured: none on Cylinder or a necklace, one per run on every flame demo).
   */
  spare: FlamePose | null;
  /** the measured build cost (ms per particle-step, EMA) — sizes the slices, so a costlier genome (a morph's two
   * variations) still keeps its ~1.5 ms a frame */
  msPerStep: number;
  /** output: `N × 3` in about `[−1, 1]`, and the flame colour per particle */
  pos: Float64Array; colour: Float32Array;
}

const emptyPose = (): FlamePose => ({ xy: new Float64Array(0), col: new Float32Array(0), z: new Float32Array(0), hasZ: false, cx: 0, cy: 0, half: 1, T: 0 });

export function createFlameRuntime(): FlameRuntime {
  return { poses: [], build: null, warm: false, key: '', F: 1, dtEma: 1 / 60, N: 0, td: 0, spare: null, msPerStep: MS_PER_STEP,
    pos: new Float64Array(0), colour: new Float32Array(0), refillPhase: 0, epoch: new Int32Array(0), refillOrder: new Int32Array(0), refillAt: new Float64Array(0) };
}

function sizePose(p: FlamePose, N: number): void {
  if (p.xy.length !== N * 2) { p.xy = new Float64Array(N * 2); p.col = new Float32Array(N); p.z = new Float32Array(N); }
}

/**
 * The particle's random source for one step: the FIRST draw is the step's Phase 48 random (`addr(i, k, 5)` — bit-exact
 * for a legacy genome), further draws (the blurs, julian's root…) are their own address slots.
 */
class AddrEnv {
  i = 0; k = 0; n = 0;
  at(i: number, k: number): this { this.i = i; this.k = k; this.n = 0; return this; }
  rnd = (): number => { const n = this.n++; return n === 0 ? addr(this.i, this.k, 5) : addr(this.i, this.k, 5 + 16 * n); };
}
const ENV = new AddrEnv();
const BR_OUT = new Float64Array(3), BR_FO = new Float64Array(3);
/** Phase 52 — refill: epoch `e` of slot `s` is address `s + e·REFILL_STRIDE` (past any particle count; epoch 0 = the slot). */
const REFILL_STRIDE = 1 << 20;
/** Extra steps a particle may take to end on a transform it may show (opacity < 1), from its own address. */
const OPACITY_EXTRA = 16;

/**
 * Addresses `from`..`to` of genome `g` into `p` (Phase 52: xaos — each step's transform from the previous one's row; z;
 * opacity — a particle ending on a transform it may not show keeps stepping; the final transform moves the DRAWN point
 * only). ⚠️ A Phase 48 genome takes exactly the old path: one transform per step from `addr(i, k, 4)`, its one random
 * `addr(i, k, 5)`, colour halfway — bit-exact.
 */
function buildRange(g: FlameGenome, _cum: Float64Array, p: FlamePose, from: number, to: number, ids?: Int32Array): void {
  const R = resolveGenome(g);
  const out = BR_OUT, fo = BR_FO;
  let anyZ = p.hasZ;
  for (let s = from; s < to; s++) {
    // the SLOT `s` is where the point is stored; its ADDRESS `i` is the slot itself, or (refill) the slot's current epoch
    const i = ids ? s + ids[s]! * REFILL_STRIDE : s;
    let x = addr(i, -1, 1) * 2 - 1, y = addr(i, -1, 2) * 2 - 1, z = 0, c = addr(i, -1, 3), ok = true, prev = -1;
    let visible = true;
    for (let k = 0; k < FLAME_ADDRESS_STEPS + OPACITY_EXTRA; k++) {
      if (k >= FLAME_ADDRESS_STEPS && visible) break;
      const kk = pickTransform(R, prev, addr(i, k, 4));
      const t = R.xf[kk]!;
      applyTransform(t, x, y, z, ENV.at(i, k), out);
      x = out[0]!; y = out[1]!; z = out[2]!; c = t.speed * t.colour + (1 - t.speed) * c; prev = kk;
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z) || Math.abs(x) > 1e4 || Math.abs(y) > 1e4) { ok = false; break; }
      visible = t.opacity >= 1 || addr(i, k, 7) < t.opacity;
    }
    if (ok && !visible) ok = false;   // never landed on a transform it may show: it takes its predecessor's place
    let dx = x, dy = y, dz = z, dc = c;
    if (ok && R.final) {
      applyTransform(R.final, x, y, z, ENV.at(i, FLAME_ADDRESS_STEPS + OPACITY_EXTRA), fo);
      dx = fo[0]!; dy = fo[1]!; dz = fo[2]!; dc = R.final.speed * R.final.colour + (1 - R.final.speed) * c;
      if (!Number.isFinite(dx) || !Number.isFinite(dy) || !Number.isFinite(dz)) ok = false;
    }
    if (ok) { p.xy[2 * s] = dx; p.xy[2 * s + 1] = dy; p.col[s] = dc; p.z[s] = dz; if (dz !== 0) anyZ = true; }
    else if (s > 0) { p.xy[2 * s] = p.xy[2 * s - 2]!; p.xy[2 * s + 1] = p.xy[2 * s - 1]!; p.col[s] = p.col[s - 1]!; p.z[s] = p.z[s - 1]!; }
    else { p.xy[0] = 0; p.xy[1] = 0; p.col[0] = 0.5; p.z[0] = 0; }
  }
  p.hasZ = anyZ;
}

/** The pose's 2nd–98th percentile box over a ≤ 2 048 sample. */
function measureBox(p: FlamePose, N: number): void {
  const stride = Math.max(1, Math.floor(N / 2048));
  const xs: number[] = [], ys: number[] = [];
  for (let i = 0; i < N; i += stride) { xs.push(p.xy[2 * i]!); ys.push(p.xy[2 * i + 1]!); }
  xs.sort((a, b) => a - b); ys.sort((a, b) => a - b);
  const q = (a: number[], f: number): number => a[Math.floor(f * (a.length - 1))]!;
  const x0 = q(xs, 0.02), x1 = q(xs, 0.98), y0 = q(ys, 0.02), y1 = q(ys, 0.98);
  const half = Math.max(x1 - x0, y1 - y0) / 2;
  p.cx = (x0 + x1) / 2; p.cy = (y0 + y1) / 2; p.half = Number.isFinite(half) && half > 0 ? half : 1;
}

/**
 * After the box: a point beyond 4 half-sizes takes its predecessor's place, like a diverged one. ⚠️ A far outlier is
 * invisible on its own but moves across the screen between two poses (measured under Rotate: one particle moved 0.92 of
 * the half-size in a frame) — a flame's density is concentrated, so such a point is not part of the picture.
 */
function dropOutliers(p: FlamePose, N: number): void {
  const lim = 4 * p.half;
  for (let i = 0; i < N; i++) {
    if (Math.abs(p.xy[2 * i]! - p.cx) <= lim && Math.abs(p.xy[2 * i + 1]! - p.cy) <= lim) continue;
    if (i > 0) { p.xy[2 * i] = p.xy[2 * i - 2]!; p.xy[2 * i + 1] = p.xy[2 * i - 1]!; p.col[i] = p.col[i - 1]!; p.z[i] = p.z[i - 1]!; }
    else { p.xy[0] = p.cx; p.xy[1] = p.cy; p.z[0] = 0; }
  }
}

function fullPose(g: FlameGenome, N: number, T: number, ids?: Int32Array): FlamePose {
  const p = emptyPose();
  sizePose(p, N);
  buildRange(g, cumulativeChances(g), p, 0, N, ids);
  measureBox(p, N);
  dropOutliers(p, N);
  p.T = T;
  return p;
}

/** Phase 52 — refill: slot `s`'s epoch at the runtime's phase, staggered by the slot's own hashed offset. */
const epochOf = (rt: FlameRuntime, s: number): number => Math.floor(rt.refillPhase + addr(s, -2, 9));
function epochsAt(rt: FlameRuntime, N: number): void {
  if (rt.epoch.length !== N) rt.epoch = new Int32Array(N);
  for (let s = 0; s < N; s++) rt.epoch[s] = epochOf(rt, s);
}
/** Phase 52 — refill: the slots in the order they renew within one phase unit (sorted by `1 − h_s`). */
function refillOrderFor(rt: FlameRuntime, N: number): void {
  if (rt.refillOrder.length === N) return;
  const at = new Float64Array(N);
  for (let s = 0; s < N; s++) at[s] = 1 - addr(s, -2, 9);
  const order = Int32Array.from({ length: N }, (_, s) => s).sort((a, b) => at[a]! - at[b]!);
  const sorted = new Float64Array(N);
  for (let q = 0; q < N; q++) sorted[q] = at[order[q]!]!;
  rt.refillOrder = order; rt.refillAt = sorted;
}
/** The first index of `rt.refillAt` at or above `v`. */
function lowerBound(a: Float64Array, v: number): number {
  let lo = 0, hi = a.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (a[m]! < v) lo = m + 1; else hi = m; }
  return lo;
}
/**
 * Phase 52 — refill: rebuild ONLY the slots whose epoch moved this frame (≈ rate · dt · N of them), each at its new
 * address; one that fails or lands beyond the pose's box takes its predecessor's place, as in a full build. The DUE
 * slots are those whose renewal point lies in `[frac(ph0), frac(ph1))` (wrapping) — swept in the sorted order, widened by
 * a hair and confirmed against the exact epoch, so a float edge can neither skip nor double a slot. A step of a whole
 * phase unit or more (a stall) re-checks every slot.
 */
function renewSlots(rt: FlameRuntime, g: FlameGenome, N: number, ph0: number): void {
  const P = rt.poses[0]!;
  if (rt.epoch.length !== N) { epochsAt(rt, N); return; }
  const cum = cumulativeChances(g), lim = 4 * P.half;
  const renew = (s: number): void => {
    const e = epochOf(rt, s);
    if (e === rt.epoch[s]) return;
    rt.epoch[s] = e;
    buildRange(g, cum, P, s, s + 1, rt.epoch);
    if (Math.abs(P.xy[2 * s]! - P.cx) > lim || Math.abs(P.xy[2 * s + 1]! - P.cy) > lim) {
      if (s > 0) { P.xy[2 * s] = P.xy[2 * s - 2]!; P.xy[2 * s + 1] = P.xy[2 * s - 1]!; P.col[s] = P.col[s - 1]!; P.z[s] = P.z[s - 1]!; }
      else { P.xy[0] = P.cx; P.xy[1] = P.cy; P.z[0] = 0; }
    }
  };
  const ph1 = rt.refillPhase;
  if (ph1 - ph0 >= 1) { for (let s = 0; s < N; s++) renew(s); return; }
  refillOrderFor(rt, N);
  const EPS = 1e-9;
  const f0 = ph0 - Math.floor(ph0), f1 = ph1 - Math.floor(ph1);
  const sweep = (lo: number, hi: number): void => {
    for (let q = lowerBound(rt.refillAt, lo - EPS); q < N && rt.refillAt[q]! <= hi + EPS; q++) renew(rt.refillOrder[q]!);
  };
  if (f1 >= f0) sweep(f0, f1);
  else { sweep(f0, 1); sweep(0, f1); }
}

/**
 * ⚠️⚠️ **THE FRAME OF A MOVING FLAME IS A SMOOTH FUNCTION OF ITS MOTION TIME — never a per-pose re-fit, never a lagging
 * follower.** Per-pose framing zoomed and slid the WHOLE flame with a swinging arm (`t18`: the box grew 14 % in 0.8 s
 * while the particles barely moved). A follower that eased toward the pose's box LAGGED it: on Coral Morph up to 39 %
 * of the particles fell outside the view while the flame grew (owner: *"starts in a zoom-in view inside the flame"*;
 * `t22`). Now the box of a small sample (1 000 addresses) is measured at fixed phases of the cycle, once per setting:
 * when its size stays within `CYCLE_SPREAD_MAX` over the cycle, ONE box encloses them all (the figure never zooms);
 * otherwise the frame is the phase boxes (16; 4 per genome on a route) interpolated smoothly in time (periodic Catmull–Rom, the size in log space), so
 * it fits the flame at every instant with no lag.
 */
const CYCLE_SAMPLE = 1000;
const CYCLE_SPREAD_MAX = 2.5;
interface Box { cx: number; cy: number; half: number }
interface CycleFrames { key: string; period: number; phases: Box[]; union: Box; spread: number }
let cycleCache: CycleFrames | null = null;
function cycleFrames(c: FlameConfig): CycleFrames {
  const key = JSON.stringify(c);
  if (cycleCache !== null && cycleCache.key === key) return cycleCache;
  const period = c.motion === 'rotate' ? c.turnTime : c.motion === 'morph' ? c.morphTime : c.routeTime;
  const legs = c.motion === 'route' ? (GENOME_ROUTE_BY_KEY[c.route]?.genomes.length ?? 1) : 1;
  const count = c.motion === 'route' ? 4 * legs : 16;
  const p = emptyPose();
  sizePose(p, CYCLE_SAMPLE);
  const phases: Box[] = [];
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, hMin = Infinity, hMax = 0;
  for (let k = 0; k < count; k++) {
    const g = genomeAt(c, (k / count) * period);
    buildRange(g, cumulativeChances(g), p, 0, CYCLE_SAMPLE);
    measureBox(p, CYCLE_SAMPLE);
    phases.push({ cx: p.cx, cy: p.cy, half: p.half });
    hMin = Math.min(hMin, p.half); hMax = Math.max(hMax, p.half);
    x0 = Math.min(x0, p.cx - p.half); x1 = Math.max(x1, p.cx + p.half);
    y0 = Math.min(y0, p.cy - p.half); y1 = Math.max(y1, p.cy + p.half);
  }
  const half = Math.max(x1 - x0, y1 - y0) / 2;
  cycleCache = { key, period, phases, spread: hMin > 0 ? hMax / hMin : Infinity,
    union: { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, half: Number.isFinite(half) && half > 0 ? half : 1 } };
  return cycleCache;
}

/** Periodic Catmull–Rom through the phase boxes at motion time `t` (the size in log space). */
function frameAt(cf: CycleFrames, t: number): Box {
  if (cf.spread <= CYCLE_SPREAD_MAX) return cf.union;
  const n = cf.phases.length;
  const ph = ((((t / cf.period) % 1) + 1) % 1) * n;
  const k = Math.floor(ph), u = ph - k;
  const P = (j: number): Box => cf.phases[((k + j) % n + n) % n]!;
  const cr = (a: number, b: number, c: number, d: number): number =>
    b + 0.5 * u * (c - a + u * (2 * a - 5 * b + 4 * c - d + u * (3 * (b - c) + d - a)));
  const p0 = P(-1), p1 = P(0), p2 = P(1), p3 = P(2);
  return {
    cx: cr(p0.cx, p1.cx, p2.cx, p3.cx), cy: cr(p0.cy, p1.cy, p2.cy, p3.cy),
    half: Math.exp(cr(Math.log(p0.half), Math.log(p1.half), Math.log(p2.half), Math.log(p3.half))),
  };
}

/** Frames per look-ahead pose: the measured build cost over a ~1.5 ms per-frame slice (≥ 1, ≤ 96). */
function framesFor(N: number, msPerStep = MS_PER_STEP): number {
  return Math.max(1, Math.min(96, Math.ceil(N * FLAME_ADDRESS_STEPS * msPerStep / 1.5)));
}

const genomeKey = (g: FlameGenome): string => JSON.stringify(g.transforms) + (g.finalTransform ? JSON.stringify(g.finalTransform) : '');
/** Phase 52 (`52.D3`) — the flame camera's units → our `[−1, 1]`: its scale in pixels per unit, over half its image height. */
const camK = (cam: NonNullable<FlameConfig['camera']>): number => cam.scale / (cam.height / 2);

/** The flame this frame. `dtScale` = frame time / 16.667 ms (the attractor convention); `t` the motion clock (s). */
export function stepFlame(rt: FlameRuntime, c: FlameConfig, t: number, dtScale: number, N: number): FlameRuntime {
  const dt = Math.max(0, dtScale) / 60;
  if (dt > 0 && dt < 0.5) rt.dtEma += (dt - rt.dtEma) * 0.1;
  if (rt.pos.length !== N * 3) { rt.pos = new Float64Array(N * 3); rt.colour = new Float32Array(N); rt.warm = false; }
  const moving = c.motion !== 'off';
  const depth = c.depthFromColour;

  if (!moving) {
    const now = genomeAt(c, t);
    const key = `${genomeKey(now)}|${N}`;
    const refill = c.refill ?? 0;
    if (!rt.warm || rt.N !== N || key !== rt.key || rt.poses.length !== 1) {
      if (refill > 0) {
        epochsAt(rt, N);
        rt.poses = [fullPose(now, N, t, rt.epoch)];
      } else rt.poses = [fullPose(now, N, t)];
      rt.build = null; rt.warm = true; rt.N = N; rt.key = key;
    } else if (refill > 0 && dt > 0 && dt < 0.5) {
      // ⚠️ the PHASE advances by rate × dt — a rate change speeds it up, never jumps every point at once
      const ph0 = rt.refillPhase;
      rt.refillPhase += refill * dt;
      renewSlots(rt, now, N, ph0);
    }
    const P = rt.poses[0]!;
    if (c.camera) {
      const k = camK(c.camera), cr = Math.cos(-c.camera.rotate * Math.PI / 180), sr = Math.sin(-c.camera.rotate * Math.PI / 180);
      const [ox, oy] = c.camera.centre;
      for (let i = 0; i < N; i++) {
        const dx = P.xy[2 * i]! - ox, dy = P.xy[2 * i + 1]! - oy;
        rt.pos[i * 3] = (dx * cr - dy * sr) * k;
        rt.pos[i * 3 + 1] = -(dx * sr + dy * cr) * k;   // flam3's raster is y-DOWN; ours is y-up
        rt.pos[i * 3 + 2] = depth * (P.col[i]! - 0.5) * 2 + (P.hasZ ? P.z[i]! * k : 0);
        rt.colour[i] = P.col[i]!;
      }
      return rt;
    }
    const inv = 1 / Math.max(1e-6, P.half);
    for (let i = 0; i < N; i++) {
      rt.pos[i * 3] = (P.xy[2 * i]! - P.cx) * inv;
      rt.pos[i * 3 + 1] = (P.xy[2 * i + 1]! - P.cy) * inv;
      // ⚠️ z only when the pose has any: adding a zero would turn a `-0` depth into `+0` (a bit-level change)
      rt.pos[i * 3 + 2] = P.hasZ ? depth * (P.col[i]! - 0.5) * 2 + P.z[i]! * inv : depth * (P.col[i]! - 0.5) * 2;
      rt.colour[i] = P.col[i]!;
    }
    return rt;
  }

  // ---- moving ----
  rt.F = framesFor(N, rt.msPerStep);
  const interval = rt.F * rt.dtEma;
  if (!rt.warm || rt.N !== N || rt.poses.length === 0) {
    // the first frame (or a new genome / count): ONE full pose; the next two are built in slices while it holds
    // (~2 intervals), never three full builds in one frame (215–475 ms measured)
    rt.poses = [fullPose(genomeAt(c, t), N, t)];
    rt.build = null; rt.warm = true; rt.N = N; rt.td = t; rt.spare = null;
  } else if (rt.poses.length >= 3) {
    /*
     * ⚠️⚠️ **THE DISPLAY HOLDS A TARGET LAG — 2 intervals behind the build front — by a gentle pace control (±30 %),
     * never by a clamp.** The curve needs a pose on each side of the displayed interval, so the display must stay a
     * full interval clear of the newest; a hard clamp at that limit made a stop-and-go at each pose, and running up to
     * the newest left the last interval without its fourth point, so each arriving pose kinked the tangent (both
     * measured as paired acceleration spikes, `t22`). The build rate drifts (a route reaches costlier genomes), and a
     * pace that eases by a few per cent absorbs it invisibly.
     */
    // ⚠️ The lead counts the pose UNDER CONSTRUCTION by its progress: the newest complete pose alone is a sawtooth (it
    // jumps by an interval at each arrival), and a pace that follows a sawtooth jerks once per pose (measured).
    const newest = rt.poses[rt.poses.length - 1]!.T;
    const ahead = rt.build !== null ? (rt.build.into.T - newest) * (rt.build.done / Math.max(1, N)) : 0;
    const lead = newest + ahead - rt.td;
    const pace = Math.max(0.7, Math.min(1.3, 1 + 0.5 * (lead - 2 * interval) / Math.max(1e-6, interval)));
    rt.td += dt * pace;
  }
  // build the next pose a slice per frame, one interval after the newest
  if (rt.build === null) {
    const T = rt.poses[rt.poses.length - 1]!.T + interval;
    const g = genomeAt(c, T);
    const into = rt.spare ?? emptyPose();
    rt.spare = null;
    sizePose(into, N);
    into.T = T;
    // the build keeps THIS frame count to its end: a count recomputed mid-build made it arrive late (stop-and-go)
    rt.build = { g, cum: cumulativeChances(g), done: 0, into, F: rt.F };
  }
  const b = rt.build;
  const to = Math.min(N, b.done + Math.ceil(N / b.F));
  const t0 = performance.now();
  buildRange(b.g, b.cum, b.into, b.done, to);
  const spent = performance.now() - t0;
  if (!FLAME_PACING.frozen && to > b.done && spent > 0 && spent < 200) {
    rt.msPerStep += (spent / ((to - b.done) * FLAME_ADDRESS_STEPS) - rt.msPerStep) * 0.05;
  }
  b.done = to;
  if (b.done >= N) {
    measureBox(b.into, N);
    dropOutliers(b.into, N);
    rt.poses.push(b.into);
    if (rt.poses.length > 5) rt.spare = rt.poses.shift()!;
    rt.build = null;
  }
  rt.key = `${genomeKey(genomeAt(c, t))}|${N}`;

  // the display time stays inside the curve: never before the oldest pose, never past the newest (with fewer
  // than two poses — the warm start — it holds the first)
  const ps = rt.poses.length >= 2 ? rt.poses : [rt.poses[0]!, rt.poses[0]!];
  rt.td = Math.max(ps[0]!.T, Math.min(rt.td, ps[ps.length - 1]!.T));
  let k = 0;
  while (k < ps.length - 2 && ps[k + 1]!.T <= rt.td) k++;
  const P1 = ps[k]!, P2 = ps[k + 1]!, P0 = ps[k > 0 ? k - 1 : k]!, P3 = ps[Math.min(ps.length - 1, k + 2)]!;
  const span = Math.max(1e-9, P2.T - P1.T);
  /*
   * ⚠️ NON-UNIFORM tangents: the intervals between poses vary (the slices follow the MEASURED build rate), and a uniform
   * `(P2 − P0) / 2` then mismatches the velocity at every pose — measured: acceleration spikes at each pose again. The
   * velocity at P1 is `(P2 − P0) / (T2 − T0)`, scaled into this interval's parameter by `T2 − T1`.
   */
  const s1 = P1 === P0 ? 0 : span / Math.max(1e-9, P2.T - P0.T);
  const s2 = P3 === P2 ? 0 : span / Math.max(1e-9, P3.T - P1.T);
  const u = Math.min(1, Math.max(0, (rt.td - P1.T) / span));
  const u2 = u * u, u3 = u2 * u;
  const h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;

  const cam = c.camera;
  const fr = cam ? { cx: cam.centre[0], cy: cam.centre[1], half: 1 / camK(cam) } : frameAt(cycleFrames(c), rt.td);
  const inv = 1 / Math.max(1e-6, fr.half);
  const cr = cam ? Math.cos(-cam.rotate * Math.PI / 180) : 1, sr = cam ? Math.sin(-cam.rotate * Math.PI / 180) : 0;
  const zOn = P1.hasZ || P2.hasZ;
  /*
   * ⚠️ **A particle whose neighbouring poses are far apart SWITCHES instead of following the curve**, at ITS OWN point of
   * the interval (a hash of its index). Over one interval ~1–9 % of the particles land somewhere else on the flame (the
   * address amplifies the genome's change): following them drew streaks ACROSS the figure, and switching them all at once
   * was a stutter (1 000–4 400 on ONE frame every 0.8 s, `t20`). A far pose on EITHER side drops that side's tangent, so
   * a jump never makes the curve overshoot.
   */
  const jump2 = (0.15 * fr.half) * (0.15 * fr.half);
  for (let i = 0; i < N; i++) {
    const x1 = P1.xy[2 * i]!, y1 = P1.xy[2 * i + 1]!, x2 = P2.xy[2 * i]!, y2 = P2.xy[2 * i + 1]!;
    const dx = x2 - x1, dy = y2 - y1;
    let x: number, y: number, col: number;
    if (dx * dx + dy * dy > jump2) {
      const second = u >= 0.05 + 0.9 * addr(i, 999, 6);
      x = second ? x2 : x1; y = second ? y2 : y1; col = second ? P2.col[i]! : P1.col[i]!;
    } else {
      const x0 = P0.xy[2 * i]!, y0 = P0.xy[2 * i + 1]!, x3 = P3.xy[2 * i]!, y3 = P3.xy[2 * i + 1]!;
      const near0 = (x1 - x0) * (x1 - x0) + (y1 - y0) * (y1 - y0) <= jump2;
      const near3 = (x3 - x2) * (x3 - x2) + (y3 - y2) * (y3 - y2) <= jump2;
      const m1x = near0 && s1 > 0 ? (x2 - x0) * s1 : dx, m1y = near0 && s1 > 0 ? (y2 - y0) * s1 : dy;
      const m2x = near3 && s2 > 0 ? (x3 - x1) * s2 : dx, m2y = near3 && s2 > 0 ? (y3 - y1) * s2 : dy;
      x = h00 * x1 + h10 * m1x + h01 * x2 + h11 * m2x;
      y = h00 * y1 + h10 * m1y + h01 * y2 + h11 * m2y;
      col = P1.col[i]! + (P2.col[i]! - P1.col[i]!) * u;
    }
    const zz = zOn ? P1.z[i]! + (P2.z[i]! - P1.z[i]!) * u : 0;
    if (cam) {
      const dx = x - fr.cx, dy = y - fr.cy;
      rt.pos[i * 3] = (dx * cr - dy * sr) * inv;
      rt.pos[i * 3 + 1] = -(dx * sr + dy * cr) * inv;
      rt.pos[i * 3 + 2] = depth * (col - 0.5) * 2 + zz * inv;
    } else {
      rt.pos[i * 3] = (x - fr.cx) * inv;
      rt.pos[i * 3 + 1] = (y - fr.cy) * inv;
      rt.pos[i * 3 + 2] = zOn ? depth * (col - 0.5) * 2 + zz * inv : depth * (col - 0.5) * 2;
    }
    rt.colour[i] = col;
  }
  return rt;
}
