/**
 * @file Phase 48 (`48.3`, `48.D23`, `48.D26`, `48.D8`) — **the flame genome**: its transforms, the affine ↔ handles
 * decomposition, the cuburn interpolation, and the random genome with its rejection filter. Pure (bare-Node loadable).
 *
 * A transform maps `p` by its affine `[[a, b], [d, e]]·p + (c, f)`, then (Phase 52, `52.D5`, flam3's model) the weighted
 * SUM of its variation terms (pre terms before, post terms after, then the post-affine); it is chosen with probability ∝
 * *Chance* (× the previous transform's xaos row); a particle's flame colour moves towards the transform's *Colour* by its
 * colour speed (0.5 by default — Phase 48's halfway rule). A Phase 48 `{variation V, weight w}` IS `{linear: 1 − w, V: w}`.
 *
 * **Handles** (`48.D23`): `A₂ₓ₂ = R(rotate) · [[scaleX, scaleX·shear], [0, scaleY]]` — a rotation, then the upper-triangular
 * part of the QR decomposition. Exact both ways (`iteratedcheck` §E); a negative determinant is carried by `scaleY`.
 *
 * **cuburn interpolation** (`48.D8`, research §5.6): each ROW of the 2×2 part as angle and magnitude (the angle on its
 * shorter arc), offsets linear, weight/chance/colour linear, the variation snapping at the halfway point; a transform
 * one deck lacks blends in from chance 0. It never passes a degenerate matrix on the way for a rotation.
 */
import { VARIATION_DEFS, ORIGINAL_VARIATIONS, type Variation, type VarDef, type VarEnv } from './variations.ts';
import type { FlameTransformConfig, FlameVariationTerm } from '../../core/interfaces.ts';

/** A flame transform — the format's own type (`FlameTransformConfig`). */
export type FlameTransform = FlameTransformConfig;

export interface FlameGenome { transforms: FlameTransform[]; finalTransform?: FlameTransform | null }

export interface AffineHandles { rotate: number; scaleX: number; scaleY: number; shear: number; offsetX: number; offsetY: number }

export function toHandles(t: FlameTransform): AffineHandles {
  const sx = Math.hypot(t.a, t.d);
  const rot = Math.atan2(t.d, t.a);
  const cs = Math.cos(rot), sn = Math.sin(rot);
  // Rᵀ · [b, e] = [sx·shear, scaleY]
  const u0 = cs * t.b + sn * t.e, u1 = -sn * t.b + cs * t.e;
  return { rotate: rot, scaleX: sx, scaleY: u1, shear: sx > 1e-12 ? u0 / sx : 0, offsetX: t.c, offsetY: t.f };
}

export function fromHandles(h: AffineHandles, base: FlameTransform): FlameTransform {
  const cs = Math.cos(h.rotate), sn = Math.sin(h.rotate);
  const m00 = h.scaleX, m01 = h.scaleX * h.shear, m11 = h.scaleY;
  return { ...base, a: cs * m00, b: cs * m01 - sn * m11, d: sn * m00, e: sn * m01 + cs * m11, c: h.offsetX, f: h.offsetY };
}

const lerp = (x: number, y: number, t: number): number => x + (y - x) * t;
function lerpAngle(x: number, y: number, t: number): number {
  let d = y - x;
  d -= 2 * Math.PI * Math.round(d / (2 * Math.PI));
  return x + d * t;
}
/** One row `(p, q)` of the 2×2 part, blended as angle and magnitude. */
function lerpRow(p0: number, q0: number, p1: number, q1: number, t: number): [number, number] {
  const a = lerpAngle(Math.atan2(q0, p0), Math.atan2(q1, p1), t);
  const m = lerp(Math.hypot(p0, q0), Math.hypot(p1, q1), t);
  return [m * Math.cos(a), m * Math.sin(a)];
}

/** Phase 52 — does a transform use the flam3 term model (or carry any Phase 52 field)? */
const isTermForm = (t: FlameTransform): boolean =>
  t.variations !== undefined || t.post !== undefined || t.colorSpeed !== undefined || t.opacity !== undefined || t.xaos !== undefined;

/**
 * A transform's terms in flam3's model. ⚠️ **The Phase 48 pair `{V, w}` IS `{linear: 1 − w, V: w}`** (`52.D5`) — and a
 * motion's legacy cross-fade (`variation2`) is `{linear: 1 − w − w2, V: w, V2: w2}` — written in exactly the operand
 * order the Phase 48 step used, so a legacy genome steps BIT-identically.
 */
export function termsOf(t: FlameTransform): FlameVariationTerm[] {
  if (t.variations !== undefined) return t.variations;
  const m = t as MorphTransform;
  if (m.variation2 !== undefined) {
    const w = t.weight, w2 = m.weight2 ?? 0;
    return [{ name: 'linear', weight: 1 - w - w2 }, { name: t.variation, weight: w }, { name: m.variation2, weight: w2 }];
  }
  return [{ name: 'linear', weight: 1 - t.weight }, { name: t.variation, weight: t.weight }];
}

const IDENT = [1, 0, 0, 0, 1, 0] as const;
const lerpTerms = (A: FlameVariationTerm[], B: FlameVariationTerm[], t: number): FlameVariationTerm[] => {
  const key = (v: FlameVariationTerm): string => `${v.stage ?? 'main'}:${v.name}`;
  const out: FlameVariationTerm[] = [];
  const seen = new Set<string>();
  for (const v of [...A, ...B]) {
    const k = key(v);
    if (seen.has(k)) continue;
    seen.add(k);
    const a = A.find((u) => key(u) === k), b = B.find((u) => key(u) === k);
    const def = VARIATION_DEFS[v.name];
    const pnames = new Set([...Object.keys(a?.params ?? {}), ...Object.keys(b?.params ?? {})]);
    const params: Record<string, number> = {};
    for (const p of pnames) {
      const pa = a?.params?.[p] ?? def?.params[p] ?? 0, pb = b?.params?.[p] ?? def?.params[p] ?? 0;
      params[p] = pa * (1 - t) + pb * t;
    }
    out.push({ name: v.name, weight: (a?.weight ?? 0) * (1 - t) + (b?.weight ?? 0) * t,
      ...(pnames.size ? { params } : {}), ...(v.stage && v.stage !== 'main' ? { stage: v.stage } : {}) });
  }
  return out;
};

/** The affine's two rows by cuburn's law — ONE place for both blends (the legacy and the term form), so the law cannot drift. */
function lerpRows(A: FlameTransform, B: FlameTransform, t: number): [[number, number], [number, number]] {
  const r0 = lerpRow(A.a, A.b, B.a, B.b, t), r1 = lerpRow(A.d, A.e, B.d, B.e, t);
  return [r0, r1];
}

/** The term-form blend (flam3's interpolation: every variation weight and parameter lerped; affine by cuburn rows). */
function lerpTermTransform(A: FlameTransform, B: FlameTransform, t: number): FlameTransform {
  const [r0, r1] = lerpRows(A, B, t);
  const pa = A.post ?? IDENT, pb = B.post ?? IDENT;
  const n = Math.max(A.xaos?.length ?? 0, B.xaos?.length ?? 0);
  return {
    variation: t < 0.5 ? A.variation : B.variation, weight: lerp(A.weight, B.weight, t),
    chance: lerp(A.chance, B.chance, t), colour: lerp(A.colour, B.colour, t),
    a: r0[0], b: r0[1], d: r1[0], e: r1[1], c: lerp(A.c, B.c, t), f: lerp(A.f, B.f, t),
    variations: lerpTerms(termsOf(A), termsOf(B), t),
    ...(A.post || B.post ? { post: pa.map((v, i) => lerp(v, pb[i]!, t)) as [number, number, number, number, number, number] } : {}),
    ...(A.colorSpeed !== undefined || B.colorSpeed !== undefined ? { colorSpeed: lerp(A.colorSpeed ?? 0.5, B.colorSpeed ?? 0.5, t) } : {}),
    ...(A.opacity !== undefined || B.opacity !== undefined ? { opacity: lerp(A.opacity ?? 1, B.opacity ?? 1, t) } : {}),
    ...(n ? { xaos: Array.from({ length: n }, (_, i) => lerp(A.xaos?.[i] ?? 1, B.xaos?.[i] ?? 1, t)) } : {}),
  };
}

export function lerpTransform(A: FlameTransform, B: FlameTransform, t: number): FlameTransform {
  if (isTermForm(A) || isTermForm(B)) return lerpTermTransform(A, B, t);
  const [r0, r1] = lerpRows(A, B, t);
  return {
    variation: t < 0.5 ? A.variation : B.variation,
    weight: lerp(A.weight, B.weight, t), chance: lerp(A.chance, B.chance, t), colour: lerp(A.colour, B.colour, t),
    a: r0[0], b: r0[1], d: r1[0], e: r1[1], c: lerp(A.c, B.c, t), f: lerp(A.f, B.f, t),
  };
}

/** The cuburn blend of two genomes; a transform only one side has fades in (or out) through chance 0. */
export function lerpGenome(A: FlameGenome, B: FlameGenome, t: number): FlameGenome {
  const n = Math.max(A.transforms.length, B.transforms.length);
  const out: FlameTransform[] = [];
  for (let i = 0; i < n; i++) {
    const a = A.transforms[i], b = B.transforms[i];
    if (a && b) out.push(lerpTransform(a, b, t));
    else if (a) out.push({ ...a, chance: a.chance * (1 - t) });
    else if (b) out.push({ ...b, chance: b.chance * t });
  }
  const fa = A.finalTransform ?? null, fb = B.finalTransform ?? null;
  const final = fa && fb ? lerpTransform(fa, fb, t) : (t < 0.5 ? fa : fb);
  return final ? { transforms: out, finalTransform: final } : { transforms: out };
}

/** A deterministic `[0, 1)` generator (mulberry32). */
export function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ════════════════════════════════════════════════════════════════════════════════════════════════════════════════
// Phase 52 (`52.D5`, `52.3`) — the RESOLVED genome: terms bound to their definitions and parameters, post-affines,
// colour speeds, opacities, the xaos distributions, the final transform. Built once per genome (cached by identity).
// ════════════════════════════════════════════════════════════════════════════════════════════════════════════════

export interface RTerm { def: VarDef; w: number; P: Record<string, number> }
export interface RTransform {
  a: number; b: number; c: number; d: number; e: number; f: number;
  post: readonly number[] | null;
  colour: number; speed: number; opacity: number;
  pre: RTerm[]; main: RTerm[]; postv: RTerm[];
  flatten: boolean;
}
export interface ResolvedGenome {
  xf: RTransform[];
  final: RTransform | null;
  /** `cums[0]`: the plain distribution; `cums[k + 1]`: after transform `k` (xaos) — the same array when there is none */
  cums: Float64Array[];
}

function resolveTransform(t: FlameTransform): RTransform {
  const pre: RTerm[] = [], main: RTerm[] = [], postv: RTerm[] = [];
  let flatten = false;
  for (const v of termsOf(t)) {
    const def = VARIATION_DEFS[v.name] ?? VARIATION_DEFS.linear;
    if (v.name === 'flatten') { flatten = true; continue; }
    const P: Record<string, number> = { ...def.params, ...(v.params ?? {}) };
    def.precalc?.(P, t);
    const term = { def, w: v.weight, P };
    (v.stage === 'pre' ? pre : v.stage === 'post' ? postv : main).push(term);
  }
  return {
    a: t.a, b: t.b, c: t.c, d: t.d, e: t.e, f: t.f, post: t.post ?? null, colour: t.colour,
    speed: t.colorSpeed ?? 0.5, opacity: t.opacity ?? 1, pre, main, postv, flatten,
  };
}

export function cumulativeChances(g: FlameGenome): Float64Array {
  const c = new Float64Array(g.transforms.length);
  let s = 0;
  for (let i = 0; i < c.length; i++) { s += Math.max(0, g.transforms[i]!.chance); c[i] = s; }
  return c;
}

const RESOLVED = new WeakMap<FlameGenome, ResolvedGenome>();
export function resolveGenome(g: FlameGenome): ResolvedGenome {
  const hit = RESOLVED.get(g);
  if (hit) return hit;
  const plain = cumulativeChances(g);
  const anyXaos = g.transforms.some((t) => t.xaos !== undefined);
  const cums = [plain];
  for (const t of g.transforms) {
    if (!anyXaos || t.xaos === undefined) { cums.push(plain); continue; }
    const c = new Float64Array(g.transforms.length);
    let s = 0;
    for (let j = 0; j < c.length; j++) { s += Math.max(0, g.transforms[j]!.chance * (t.xaos[j] ?? 1)); c[j] = s; }
    cums.push(c);
  }
  const r: ResolvedGenome = { xf: g.transforms.map(resolveTransform), final: g.finalTransform ? resolveTransform(g.finalTransform) : null, cums };
  RESOLVED.set(g, r);
  return r;
}

const VO = new Float64Array(3);
/** Apply one resolved transform to `(x, y, z)`: affine → pre terms → the sum of the main terms → post terms → post-affine. */
export function applyTransform(t: RTransform, x: number, y: number, z: number, env: VarEnv, out: Float64Array): void {
  let ax = t.a * x + t.b * y + t.c, ay = t.d * x + t.e * y + t.f, az = z;
  for (const m of t.pre) {
    m.def.fn(ax, ay, az, m.w, m.P, env, VO);
    let vx = VO[0]!, vy = VO[1]!, vz = VO[2]!;
    if (m.def.unweighted) { vx *= m.w; vy *= m.w; vz *= m.w; }
    if (m.def.prePostSum) { ax += vx; ay += vy; az += vz; } else { ax = vx; ay = vy; if (m.def.dims === 3) az = vz; }
  }
  let px = 0, py = 0, pz = 0;
  for (const m of t.main) {
    m.def.fn(ax, ay, az, m.w, m.P, env, VO);
    if (m.def.unweighted) { px += m.w * VO[0]!; py += m.w * VO[1]!; }
    else { px += VO[0]!; py += VO[1]!; pz += VO[2]!; }
  }
  if (t.flatten) pz = 0;
  for (const m of t.postv) {
    m.def.fn(px, py, pz, m.w, m.P, env, VO);
    let vx = VO[0]!, vy = VO[1]!, vz = VO[2]!;
    if (m.def.unweighted) { vx *= m.w; vy *= m.w; vz *= m.w; }
    if (m.def.prePostSum) { px += vx; py += vy; pz += vz; } else { px = vx; py = vy; if (m.def.dims === 3) pz = vz; }
  }
  if (t.post) {
    const q = t.post;
    const qx = q[0]! * px + q[1]! * py + q[2]!;
    py = q[3]! * px + q[4]! * py + q[5]!;
    px = qx;
  }
  out[0] = px; out[1] = py; out[2] = pz;
}

/** Pick the transform after `prev` (−1: none) for the uniform `r1`. */
export function pickTransform(R: ResolvedGenome, prev: number, r1: number): number {
  const cum = R.cums[prev + 1] ?? R.cums[0]!;
  const total = cum[cum.length - 1]!;
  let k = 0;
  const pick = r1 * total;
  while (k < cum.length - 1 && cum[k]! <= pick) k++;
  return k;
}

/** A random-number source whose FIRST draw is a given value (the Phase 48 step's one random, for bit-exactness). */
export class FirstThen implements VarEnv {
  private first = 0; private used = false; private next: () => number;
  constructor(next: () => number) { this.next = next; }
  reset(first: number): this { this.first = first; this.used = false; return this; }
  rnd = (): number => { if (!this.used) { this.used = true; return this.first; } return this.next(); };
}

const T3 = new Float64Array(3);
const LEGACY_ENV = new FirstThen(Math.random);
/**
 * One chaos-game step of `(x, y, colour)` under `g` (no xaos memory, no z — the Phase 48 entry point, kept for the filter,
 * the Score's oracle and the checker); writes `out[0..2] = x, y, colour`. `cum` is accepted for compatibility.
 */
export function flameStep(g: FlameGenome, _cum: Float64Array, x: number, y: number, col: number, r1: number, r2: number,
  out: Float64Array, _tmp: Float64Array): void {
  const R = resolveGenome(g);
  const k = pickTransform(R, -1, r1);
  const t = R.xf[k]!;
  applyTransform(t, x, y, 0, LEGACY_ENV.reset(r2), T3);
  out[0] = T3[0]!; out[1] = T3[1]!;
  out[2] = t.speed * t.colour + (1 - t.speed) * col;
}

/**
 * A transform in the middle of a MOTION's morph between two genomes whose variations differ: `weight` is the first
 * variation's share and `weight2` the second's. Never stored in a preset (the Mixer keeps its own law: a variation
 * SNAPS at t = 0.5, invariant 16).
 */
export interface MorphTransform extends FlameTransform { variation2?: Variation; weight2?: number }

/**
 * ⚠️⚠️ **THE MOTION'S BLEND (Morph, Route): a variation that differs is CROSS-FADED, never switched.** `lerpGenome` snaps
 * each transform's variation at t = 0.5 (the Mixer's categorical law), and in a motion that is a JUMP: Coral Morph's
 * flame changed shape between two frames at its midpoint — its box leapt from ±0.60 to ±1.92 in one second
 * (`phase48/t23-coral-frame.mts`). Here both bends act, `(1 − t)·w_A` and `t·w_B` (flam3's variation sum), so the
 * flame is continuous in `t`; at t = 0 and 1 it is exactly `A` and `B`. Phase 52 — term-form transforms blend by the
 * flam3 interpolation (`lerpTermTransform`), which IS this cross-fade for every term.
 */
export function morphGenome(A: FlameGenome, B: FlameGenome, t: number): FlameGenome {
  const n = Math.max(A.transforms.length, B.transforms.length);
  const out: MorphTransform[] = [];
  for (let i = 0; i < n; i++) {
    const a = A.transforms[i], b = B.transforms[i];
    if (a && b) {
      if (isTermForm(a) || isTermForm(b)) { out.push(lerpTermTransform(a, b, t)); continue; }
      const m = lerpTransform(a, b, t) as MorphTransform;
      if (a.variation !== b.variation && t > 0 && t < 1) {
        m.variation = a.variation; m.weight = (1 - t) * a.weight;
        m.variation2 = b.variation; m.weight2 = t * b.weight;
      }
      out.push(m);
    } else if (a) out.push({ ...a, chance: a.chance * (1 - t) });
    else if (b) out.push({ ...b, chance: b.chance * t });
  }
  const fa = A.finalTransform ?? null, fb = B.finalTransform ?? null;
  const final = fa && fb ? lerpTermTransform(fa, fb, t) : (t < 0.5 ? fa : fb);
  return final ? { transforms: out, finalTransform: final } : { transforms: out };
}

/**
 * A fixed-seed chaos game of `n` walkers × `steps` (the last `keep` recorded): the filter's sample, the Score's
 * picture and the checker's oracle. Returns interleaved `x, y, colour` (non-finite points dropped).
 */
export function sampleGenome(g: FlameGenome, n: number, steps: number, keep: number, seed: number): Float64Array {
  const r = rng(seed), cum = cumulativeChances(g), out = new Float64Array(3), tmp = new Float64Array(2);
  const res: number[] = [];
  for (let i = 0; i < n; i++) {
    let x = r() * 2 - 1, y = r() * 2 - 1, c = r();
    for (let s = 0; s < steps; s++) {
      flameStep(g, cum, x, y, c, r(), r(), out, tmp);
      x = out[0]!; y = out[1]!; c = out[2]!;
      if (!Number.isFinite(x) || !Number.isFinite(y) || Math.abs(x) > 1e6 || Math.abs(y) > 1e6) break;
      if (s >= steps - keep) res.push(x, y, c);
    }
  }
  return Float64Array.from(res);
}

/** The `48.D26` filter: occupancy ≥ 8 % of a 64×64 grid, not 90 % of points in 1 % of the cells, extent ≥ 0.1, finite. */
export function genomeReadsWell(g: FlameGenome): { ok: boolean; why: string } {
  const s = sampleGenome(g, 600, 40, 20, 12345);
  const n = s.length / 3;
  if (n < 2000) return { ok: false, why: 'diverges' };
  // the robust extent: the 2nd–98th percentile box
  const xs: number[] = [], ys: number[] = [];
  for (let i = 0; i < n; i++) { xs.push(s[3 * i]!); ys.push(s[3 * i + 1]!); }
  xs.sort((a, b) => a - b); ys.sort((a, b) => a - b);
  const q = (a: number[], f: number): number => a[Math.floor(f * (a.length - 1))]!;
  const x0 = q(xs, 0.02), x1 = q(xs, 0.98), y0 = q(ys, 0.02), y1 = q(ys, 0.98);
  const ext = Math.max(x1 - x0, y1 - y0);
  if (!(ext >= 0.1) || !Number.isFinite(ext)) return { ok: false, why: 'dot-like' };
  const G = 64, cells = new Uint32Array(G * G);
  for (let i = 0; i < n; i++) {
    const gx = Math.floor((s[3 * i]! - x0) / ext * G), gy = Math.floor((s[3 * i + 1]! - y0) / ext * G);
    if (gx >= 0 && gx < G && gy >= 0 && gy < G) cells[gy * G + gx]!++;
  }
  let occ = 0;
  const counts = Array.from(cells).filter((v) => v > 0).sort((a, b) => b - a);
  occ = counts.length;
  if (occ < 0.08 * G * G) return { ok: false, why: 'blank' };
  let top = 0;
  for (let i = 0; i < Math.ceil(0.01 * G * G) && i < counts.length; i++) top += counts[i]!;
  if (top > 0.9 * n) return { ok: false, why: 'collapsed' };
  return { ok: true, why: '' };
}

/** A random genome of 2–4 transforms from `seed` (not yet filtered). */
export function randomGenome(seed: number): FlameGenome {
  const r = rng(seed);
  const n = 2 + Math.floor(r() * 3);
  const transforms: FlameTransform[] = [];
  for (let i = 0; i < n; i++) {
    const h: AffineHandles = {
      rotate: (r() * 2 - 1) * Math.PI, scaleX: 0.35 + r() * 0.55, scaleY: (0.35 + r() * 0.55) * (r() < 0.2 ? -1 : 1),
      shear: (r() * 2 - 1) * 0.4, offsetX: (r() * 2 - 1) * 0.9, offsetY: (r() * 2 - 1) * 0.9,
    };
    const base: FlameTransform = {
      // ⚠️ Phase 48's 16 only — the larger set would change every random genome a seed produces
      variation: ORIGINAL_VARIATIONS[Math.floor(r() * ORIGINAL_VARIATIONS.length)]!, weight: 0.4 + r() * 0.6,
      chance: 0.3 + r(), colour: i / Math.max(1, n - 1), a: 1, b: 0, c: 0, d: 0, e: 1, f: 0,
    };
    transforms.push(fromHandles(h, base));
  }
  return { transforms };
}

/** *New random genome* (`48.D5`): up to 40 candidates from `seed`; the first that reads well, or `null` (keep the last good one). */
export function newRandomGenome(seed: number): { genome: FlameGenome | null; tries: number; seed: number } {
  for (let k = 0; k < 40; k++) {
    const g = randomGenome(seed + k * 7919);
    if (genomeReadsWell(g).ok) return { genome: g, tries: k + 1, seed: seed + k * 7919 };
  }
  return { genome: null, tries: 40, seed };
}
