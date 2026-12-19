/**
 * Phase 60 `60.D21` — the DOUBLE SLIT kind of the field-line figure (`58.I`): the Bohmian paths behind a double slit
 * or a grating. Pure — it imports NOTHING (the pure-module rule of `limitset` and `fourd`: the Score and a bare-Node
 * checker load it by type stripping).
 *
 * The wave function is a sum of free Gaussian packets (ħ = m = 1), one per slit, at rest (k₀ = 0):
 * ψ(x, t) = Σ_j exp(−(x − c_j)² / (4·width²·σ)) / sqrt(width·σ),  σ = 1 + i·t/(2·width²),
 * the slits at c_j = (j − (slits−1)/2)·gap, symmetric about 0 — `slits` 2 (a double slit) to 6 (a grating). The
 * guidance velocity is Im(ψ′/ψ) with the derivative ANALYTIC: the common factor sqrt(width·σ) cancels in the ratio,
 * so with S = Σ_j exp(−(x − c_j)²/W), W = 4·width² + 2·i·t, and W⁻¹ = α − iβ (α = width²/Q, β = t/(2Q),
 * Q = 4·width⁴ + t²): v = Im(S′/S), each packet contributing E_j = e^{−α u²}(cos βu² + i sin βu²), u = x − c_j.
 *
 * Seeds are drawn from the INITIAL density |ψ₀|² by inverse-CDF quadrature (trapezoid over the packet tails) through
 * a deterministic PRNG — the same parameters give the same seeds, so a breathing glide keeps every strand its own.
 * Each path is RK4 over the time window. Geometry (`60.D21`): time → the strand's long axis (x ∈ [−1, 1]), the
 * transverse coordinate → y (÷ ySpan), z = 0 — flat; the figure's 3-D Rotation applies on top. ψ is left UNnormalised
 * (the probe's convention: ∫|ψ|² = slits·√(2π), a constant factor) — paths, draws and the log-scaled channels are
 * invariant under it; `NODE_FLOOR` is an absolute constant, far below any peak this family produces.
 *
 * ⚠️ Singularity guard (`60.D21`): a node is a zero of ψ, where Im(ψ′/ψ) is 0/0 and the phase is cancellation noise.
 * Two caps hold every step — the velocity never exceeds `velocityCap` (so no RK4 step moves further than cap·dt:
 * the step is capped), and a strand STOPS before |ψ|² falls under `NODE_FLOOR`, so the path never enters a node.
 * (For this wave family an exact zero needs a complex x — symmetric equal-width packets never cancel on the real
 * axis — and the band under the floor is ~1e-7 wide in seed space, so on reachable geometries the stop is a
 * backstop held in reserve; the gate fires wherever |ψ|² falls under the floor — e.g. at the antiphase locus of
 * two narrow packets, density ~1e-11 there — which probe `p187` verifies at that point.)
 *
 * The strands are shaped like the field lines' (`fields.ts`' `Line`) so `figure.ts`' `layLines` lays them out
 * unchanged: `mag` is |ψ|² at the point — the interference the strand passes through — and `source` the slit the
 * seed came from. Probes: `p109a` and `p110` (the idea, the grating follow-up), `p187` (this module's self-test
 * and images).
 */

export interface SlitParams {
  /** Slit count: 2 (a double slit) to 6 (a grating). */
  slits: number;
  /** Spacing of the adjacent slits (the slits sit symmetric about 0). */
  gap: number;
  /** The Gaussian packet width (ħ = m = 1). */
  width: number;
  /** The time window the paths run over, t ∈ [0, window]. */
  window: number;
  /** Paths (strands) to trace — one seed each. */
  strands: number;
  /** The PRNG seed of the draws (the same value → the same seeds). */
  seed?: number;
  /** The transverse half-range mapped to |y| = 1 (physical units); default: the fan's own reach. */
  ySpan?: number;
}

/** One traced path. `pts` interleaves x, y, z like a field-line strand; `mag` runs point for point with `pts`. */
export interface SlitStrand {
  /** Interleaved x, y, z in model space: time along x ∈ [−1, 1], the transverse coordinate over y, z = 0. */
  pts: number[];
  /** |ψ|² at each point — the interference the strand passes through (the field lines' strength channel). */
  mag: number[];
  /** The slit the seed came from (0..slits−1) — the field lines' source channel. */
  source: number;
  /** The seed's transverse position, physical units (before the y mapping). */
  seedY: number;
  /** True if the node guard ended the strand before the window's end (it never entered the node). */
  stopped: boolean;
}

/** One trace: the strands of a slice, the wave evaluations it cost, the whole's strand count, and the y mapping. */
export interface SlitTrace {
  strands: SlitStrand[];
  evals: number;
  total: number;
  ySpan: number;
}

/** The node floor: a strand stops before |ψ|² falls under this — nearer, the phase is cancellation noise. */
export const NODE_FLOOR = 1e-9;
/** The step target: steps ~ window / this, clamped to [MIN_STEPS, MAX_STEPS] — the step is capped both ways. */
export const STEP_TARGET_S = 0.01;

const MIN_STEPS = 256;
const MAX_STEPS = 4096;
/** The seed quadrature: CDF intervals over the domain, and how far past the outer slit the domain reaches. */
const SEED_GRID = 4096;
const SEED_TAIL = 6;
/** The default PRNG seed — a fixed constant, so a rebuild (a breathing pose) redraws the SAME quantiles. */
const SEED_BASE = 60;

const num = (v: unknown, lo: number, hi: number, d: number): number =>
  (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);

interface Resolved {
  slits: number; gap: number; width: number; win: number; strands: number; seed: number;
  centres: number[]; cMax: number; xd: number; spread: number; ySpan: number; vCap: number;
  steps: number; dt: number;
}

/** The parameters made safe (a stored block that never passed a slider reaches here; the config's own ranges live
 * in `config.ts`). The fallbacks are the probe's geometry — reached only on non-finite input. */
function resolve(p: SlitParams): Resolved {
  const slits = Math.round(num(p.slits, 2, 6, 2));
  const gap = num(p.gap, 0, 50, 2.5);
  const width = num(p.width, 0.01, 10, 0.35);
  const win = num(p.window, 0.05, 200, 5);
  const strands = Math.round(num(p.strands, 1, 200000, 64));
  const seed = Math.floor(num(p.seed, 0, 4294967295, SEED_BASE)) >>> 0;
  const half = (slits - 1) / 2;
  const centres: number[] = [];
  for (let j = 0; j < slits; j++) centres.push((j - half) * gap);
  const cMax = half * gap;
  // the fan's reach: a seed this far from a slit ends this far out at the window's end (the packet's spreading)
  const spread = width * Math.sqrt(1 + (win / (2 * width * width)) ** 2);
  const ySpan = num(p.ySpan, 1e-6, 1e6, cMax + spread);
  // the velocity cap: the fastest legitimate v is ~ (cMax + 4·width)/(4·width²) at the packet's tightest moment
  // (t = 2·width²), plus the late ballistic drift — generous, so it binds only on interference-minima noise
  const vCap = (3 * (cMax + 4 * width)) / (4 * width * width) + (4 * (cMax + spread)) / win;
  const steps = Math.min(MAX_STEPS, Math.max(MIN_STEPS, Math.ceil(win / STEP_TARGET_S)));
  return { slits, gap, width, win, strands, seed, centres, cMax, xd: cMax + SEED_TAIL * width, spread, ySpan, vCap, steps, dt: win / steps };
}

/** The velocity cap a configuration is traced under (the step bound: no step moves further than cap·dt). */
export function velocityCap(p: SlitParams): number { return resolve(p).vCap; }

/** mulberry32 — the draws' PRNG: deterministic, so the same parameters draw the same seeds. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** |S|² of the packet sum at (x, t) through the per-t constants (the density is this times 1/(width·|σ|)). */
function waveDensity(x: number, alpha: number, beta: number, centres: number[]): number {
  let sre = 0, sim = 0;
  for (let j = 0; j < centres.length; j++) {
    const u = x - centres[j]!;
    const u2 = u * u;
    const e = Math.exp(-alpha * u2);
    if (beta !== 0) { const b = beta * u2; sre += e * Math.cos(b); sim += e * Math.sin(b); } else sre += e;
  }
  return sre * sre + sim * sim;
}

/** S and S′ at (x, t): [S_re, S_im, S′_re, S′_im] into `o` (4 slots). The sqrt(width·σ) factor cancels in ψ′/ψ. */
function waveAt(x: number, alpha: number, beta: number, centres: number[], o: Float64Array): void {
  let sre = 0, sim = 0, spr = 0, spi = 0;
  for (let j = 0; j < centres.length; j++) {
    const u = x - centres[j]!;
    const u2 = u * u;
    const e = Math.exp(-alpha * u2);
    const b = beta * u2;
    const er = e * Math.cos(b), ei = e * Math.sin(b);
    const rr = -2 * alpha * u, ii = 2 * beta * u;   // −2u/W = −2αu + i·2βu
    spr += rr * er - ii * ei;
    spi += rr * ei + ii * er;
    sre += er; sim += ei;
  }
  o[0] = sre; o[1] = sim; o[2] = spr; o[3] = spi;
}

const SCRATCH = new Float64Array(4);

/** The guidance velocity Im(ψ′/ψ) at (x, t), under the guards: 0 below the node floor, else capped to ±vCap. */
export function velocityAt(x: number, t: number, p: SlitParams): number {
  const r = resolve(p);
  const Q = 4 * r.width ** 4 + t * t;
  const alpha = (r.width * r.width) / Q, beta = t / (2 * Q), iNorm = (2 * r.width) / Math.sqrt(Q);
  waveAt(x, alpha, beta, r.centres, SCRATCH);
  const o = SCRATCH;
  const den = o[0]! * o[0]! + o[1]! * o[1]!;
  if (!(den * iNorm >= NODE_FLOOR)) return 0;
  let v = (o[3]! * o[0]! - o[2]! * o[1]!) / den;
  return v > r.vCap ? r.vCap : v < -r.vCap ? -r.vCap : v;
}

/** |ψ(x, t)|² — the initial density the seeds are drawn from at t = 0. */
export function densityAt(x: number, t: number, p: SlitParams): number {
  const r = resolve(p);
  const Q = 4 * r.width ** 4 + t * t;
  const alpha = (r.width * r.width) / Q, beta = t / (2 * Q);
  return waveDensity(x, alpha, beta, r.centres) * ((2 * r.width) / Math.sqrt(Q));
}

/** The slit a seed belongs to — the packet whose |ψ₀|² dominates it (the nearest centre: |g_j|² is monotone in |u|). */
function groupOf(x: number, centres: number[]): number {
  let best = 0, bd = Infinity;
  for (let j = 0; j < centres.length; j++) {
    const d = Math.abs(x - centres[j]!);
    if (d < bd) { bd = d; best = j; }
  }
  return best;
}

/** The seeds of strands [from, to): inverse-CDF quadrature of |ψ₀|² over the packet tails, through the PRNG.
 * The draws run from the sequence's start (a slice redraws the skips), so a slice's seeds equal the whole's. */
function sampleSeeds(r: Resolved, from: number, to: number): number[] {
  const M = SEED_GRID, h = (2 * r.xd) / M;
  const alpha0 = 1 / (4 * r.width * r.width);
  const F = new Float64Array(M + 1);
  let acc = 0;
  let prev = waveDensity(-r.xd, alpha0, 0, r.centres) / r.width;
  for (let i = 1; i <= M; i++) {
    const cur = waveDensity(-r.xd + i * h, alpha0, 0, r.centres) / r.width;
    acc += 0.5 * (prev + cur) * h;
    F[i] = acc;
    prev = cur;
  }
  const total = acc > 0 ? acc : 1;
  for (let i = 0; i <= M; i++) F[i] = F[i]! / total;
  const rng = mulberry32(r.seed);
  const out: number[] = [];
  for (let i = 0; i < to; i++) {
    const u = rng();
    if (i < from) continue;
    let lo = 0, hi = M;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (F[mid]! < u) lo = mid + 1; else hi = mid; }
    const i0 = Math.max(0, lo - 1);
    const f0 = F[i0]!, f1 = F[i0 + 1]!;
    const xg = -r.xd + i0 * h;
    out.push(f1 > f0 ? xg + ((u - f0) / (f1 - f0)) * h : xg);
  }
  return out;
}

/** The seeds of a configuration — |ψ₀|² draws in strand order (physical units). */
export function drawSeeds(p: SlitParams): number[] {
  const r = resolve(p);
  return sampleSeeds(r, 0, r.strands);
}

/**
 * Trace the strands [from, to) of a configuration (the slicing `figure.ts` builds a pose in: one slice of the seeds
 * per frame, `60.D22`). Each strand: the seed from |ψ₀|², then RK4 steps of the guidance velocity over the window,
 * a point and its |ψ|² recorded per step; a step whose stage or landing falls under the node floor ends the strand
 * at its last safe point.
 */
export function traceSlits(p: SlitParams, from = 0, to = Infinity): SlitTrace {
  const r = resolve(p);
  const total = r.strands;
  const lo = Math.max(0, Math.min(total, Math.floor(num(from, 0, total, 0))));
  const hi = Math.max(lo, Math.min(total, Math.floor(num(to, 0, total, total))));
  const seeds = lo < hi ? sampleSeeds(r, lo, hi) : [];
  const centres = r.centres;
  const invWin = 2 / r.win, invYS = 1 / r.ySpan, vCap = r.vCap;
  const w = r.width, w2 = w * w, w4 = w2 * w2;
  const alpha0 = 1 / (4 * w2), iNorm0 = 1 / w;
  const o = SCRATCH;
  const strands: SlitStrand[] = [];
  let evals = 0;
  for (let i = lo; i < hi; i++) {
    const x0 = seeds[i - lo]!;
    let x = x0, t = 0, alpha = alpha0, beta = 0, iNorm = iNorm0;
    let stopped = false;
    const pts: number[] = [-1, x0 * invYS, 0];
    const mag: number[] = [waveDensity(x0, alpha, beta, centres) * iNorm];
    evals++;
    for (let k = 0; k < r.steps; k++) {
      const h = r.dt;
      const tm = t + h * 0.5, tn = t + h;
      const Qm = 4 * w4 + tm * tm, Qn = 4 * w4 + tn * tn;
      const aM = w2 / Qm, bM = tm / (2 * Qm), nM = (2 * w) / Math.sqrt(Qm);
      const aN = w2 / Qn, bN = tn / (2 * Qn), nN = (2 * w) / Math.sqrt(Qn);
      // stage 1 at (x, t) — the point already recorded, so its density is known safe; still checked (uniform)
      waveAt(x, alpha, beta, centres, o); evals++;
      let den = o[0]! * o[0]! + o[1]! * o[1]!;
      if (!(den * iNorm >= NODE_FLOOR)) { stopped = true; break; }
      let k1 = (o[3]! * o[0]! - o[2]! * o[1]!) / den;
      k1 = k1 > vCap ? vCap : k1 < -vCap ? -vCap : k1;
      // stage 2 at (x + h/2·k1, tm)
      waveAt(x + h * 0.5 * k1, aM, bM, centres, o); evals++;
      den = o[0]! * o[0]! + o[1]! * o[1]!;
      if (!(den * nM >= NODE_FLOOR)) { stopped = true; break; }
      let k2 = (o[3]! * o[0]! - o[2]! * o[1]!) / den;
      k2 = k2 > vCap ? vCap : k2 < -vCap ? -vCap : k2;
      // stage 3 at (x + h/2·k2, tm)
      waveAt(x + h * 0.5 * k2, aM, bM, centres, o); evals++;
      den = o[0]! * o[0]! + o[1]! * o[1]!;
      if (!(den * nM >= NODE_FLOOR)) { stopped = true; break; }
      let k3 = (o[3]! * o[0]! - o[2]! * o[1]!) / den;
      k3 = k3 > vCap ? vCap : k3 < -vCap ? -vCap : k3;
      // stage 4 at (x + h·k3, tn)
      waveAt(x + h * k3, aN, bN, centres, o); evals++;
      den = o[0]! * o[0]! + o[1]! * o[1]!;
      if (!(den * nN >= NODE_FLOOR)) { stopped = true; break; }
      let k4 = (o[3]! * o[0]! - o[2]! * o[1]!) / den;
      k4 = k4 > vCap ? vCap : k4 < -vCap ? -vCap : k4;
      // the step: every stage is within vCap, so |Δx| ≤ vCap·h — the step is capped
      const xn = x + (h / 6) * (k1 + 2 * k2 + 2 * k3 + k4);
      const dn = waveDensity(xn, aN, bN, centres) * nN; evals++;
      if (!(dn >= NODE_FLOOR)) { stopped = true; break; }
      x = xn; t = tn; alpha = aN; beta = bN; iNorm = nN;
      pts.push(-1 + t * invWin, x * invYS, 0);
      mag.push(dn);
    }
    // ⚠️ EVERY seed yields a strand, however short (fields.ts' rule): a stopped or one-point strand keeps its slot
    if (pts.length === 3) { pts.push(pts[0]!, pts[1]!, 0); mag.push(mag[0]!); }
    strands.push({ pts, mag, source: groupOf(x0, centres), seedY: x0, stopped });
  }
  return { strands, evals, total, ySpan: r.ySpan };
}