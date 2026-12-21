/**
 * @file Phase 48 (`48.7`, `48.D8`) — **the hand-written laws of the two iterated-map blocks** (`generators.limitset`,
 * `generators.flame`): the Mixer's crossfade and the Randomiser's jitter. A non-`overlay` block gets no automatic law of
 * any kind (the Phase 36 lesson), so every rule here is a decision. Pure (bare-Node loadable).
 *
 * The crossfade:
 *   - **Exact at both ends** — `t ≤ 0` is deck A's block and `t ≥ 1` deck B's, copied (`mixercheck` §C's oracle). A
 *     flame's transforms go through handles in between, and handles do not round-trip a matrix bit-exactly.
 *   - **A key neither deck authors never appears**, and a key one deck lacks reads at its resolved default between
 *     the ends (the `39.A8` rule), so a partial block stays partial.
 *   - **Categorical fields SNAP at t = 0.5** (invariant 16): kind, sphere arrangement, motion mode, route, the genome's
 *     name, the morph target, the rotated transform — and **depth**, which changes the word count.
 *   - **`μ` lerps and SNAPS to the nearer deck where the in-between falls below the boundary** — the valid region is
 *     not convex (the cusps reach up into it), so a straight line between two valid values can cross it.
 *   - **A flame blends by the cuburn law**, transform by transform; a transform only one deck has fades in by its
 *     chance (`lerpGenome`).
 */
import type { FlameConfig, FourDConfig, LimitSetConfig } from '../core/interfaces.ts';
import { resolveLimitSet } from '../generators/limitset/config.ts';
import { muValid, liftMu } from '../generators/limitset/guard.ts';
import { sphereRadiusLimit } from '../generators/limitset/groups.ts';
import { resolveFlame } from '../generators/flame/config.ts';
import { FOURD_RANGES, resolveFourD } from '../generators/fourd/config.ts';
import { normaliseFieldLines, type FieldLinesConfig } from '../generators/fieldlines/config.ts';
import { normaliseChords, type ChordsConfig } from '../generators/chords/config.ts';
import { fromHandles, lerpGenome, toHandles } from '../generators/flame/genome.ts';

const LS_CATEGORICAL = new Set(['kind', 'spheres', 'motion', 'route', 'depth']);
const FL_CATEGORICAL = new Set(['genome', 'motion', 'morphTo', 'route', 'rotateTransform']);

const lerp = (x: number, y: number, t: number): number => x * (1 - t) + y * t;

/** The union-of-keys walk shared by both blocks: categorical snaps, numbers lerp, the rest follows the snap. */
function blendKeys<T extends object>(a: T, b: T, ra: T, rb: T, t: number, categorical: Set<string>,
  special: (k: string) => unknown | undefined): T {
  const out: Record<string, unknown> = {};
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  const A = a as Record<string, unknown>, B = b as Record<string, unknown>;
  const RA = ra as Record<string, unknown>, RB = rb as Record<string, unknown>;
  for (const k of keys) {
    const sp = special(k);
    if (sp !== undefined) { out[k] = sp; continue; }
    const va = RA[k], vb = RB[k];
    if (categorical.has(k) || typeof va !== 'number' || typeof vb !== 'number') {
      const win = t < 0.5 ? A : B;
      // the winner lacks the key: it stays absent, the block is the winner's
      if (k in win) out[k] = structuredClone(win[k]);
      continue;
    }
    out[k] = lerp(va, vb, t);
  }
  return out as T;
}

export function mixLimitSet(a: LimitSetConfig, b: LimitSetConfig, t: number): LimitSetConfig {
  if (t <= 0) return structuredClone(a);
  if (t >= 1) return structuredClone(b);
  const ra = resolveLimitSet(a).cfg, rb = resolveLimitSet(b).cfg;
  return blendKeys(a, b, ra, rb, t, LS_CATEGORICAL, (k) => {
    if (k !== 'mu') return undefined;
    const mu: [number, number] = [lerp(ra.mu[0], rb.mu[0], t), lerp(ra.mu[1], rb.mu[1], t)];
    return muValid(mu) ? mu : (t < 0.5 ? ra.mu : rb.mu).slice();
  });
}

export function mixFlame(a: FlameConfig, b: FlameConfig, t: number): FlameConfig {
  if (t <= 0) return structuredClone(a);
  if (t >= 1) return structuredClone(b);
  const ra = resolveFlame(a), rb = resolveFlame(b);
  return blendKeys(a, b, ra, rb, t, FL_CATEGORICAL, (k) => {
    if (k !== 'transforms') return undefined;
    return lerpGenome({ transforms: ra.transforms }, { transforms: rb.transforms }, t).transforms;
  });
}

/**
 * Phase 49 (`49.5`, `49.D27`) — **the 4-D figure block's laws.** The Mixer: projection, pattern, the turn plane, the motion,
 * the route, the fibre count and the torus count SNAP at the halfway point (invariant 16 — they change the figure's
 * structure); every other number blends linearly. Endpoints are the decks themselves (`mixercheck`).
 */
const FD_CATEGORICAL = new Set(['projection', 'motion', 'route', 'turnPlane']);
const FD_HOPF_CATEGORICAL = new Set(['pattern', 'fibres', 'tori']);

export function mixFourD(a: FourDConfig, b: FourDConfig, t: number): FourDConfig {
  if (t <= 0) return structuredClone(a);
  if (t >= 1) return structuredClone(b);
  const ra = resolveFourD(a), rb = resolveFourD(b);
  return blendKeys(a, b, ra, rb, t, FD_CATEGORICAL, (k) => {
    if (k !== 'hopf' || a.hopf === undefined || b.hopf === undefined) return undefined;
    return blendKeys(a.hopf, b.hopf, ra.hopf, rb.hopf, t, FD_HOPF_CATEGORICAL, () => undefined);
  });
}

/**
 * Phase 49 — the Randomiser's and Evolution's jitter: a VARIANT of the same 4-D figure. Latitude, spread and the motion
 * times move within the ranges. Nothing categorical rolls, and only the keys the block already authors are written.
 */
export function jitterFourD(c: FourDConfig, sigma: number, gauss: () => number): void {
  const r = resolveFourD(c);
  const R = FOURD_RANGES;
  const clamp = (v: number, rg: readonly [number, number]): number => Math.max(rg[0], Math.min(rg[1], v));
  if (c.hopf !== undefined) {
    if (c.hopf.latitude !== undefined) c.hopf.latitude = clamp(r.hopf.latitude + gauss() * sigma * 0.08, R.latitude);
    if (c.hopf.spread !== undefined) c.hopf.spread = clamp(r.hopf.spread + gauss() * sigma * 0.1, R.spread);
  }
  for (const k of ['flowTime', 'breatheTime', 'turnTime', 'routeTime'] as const) {
    if (c[k] !== undefined) c[k] = Math.max(4, r[k] * Math.exp(gauss() * sigma * 0.2));
  }
}

/**
 * The Randomiser's jitter (`48.7`): a VARIANT of the same figure, never a different one. A limit set moves `μ` inside
 * the valid region (lifted through the guard), its sphere radius inside the touching limit and its motion times; a
 * flame nudges each transform's handles and weight. ⚠️ **Nothing categorical rolls** — not the kind, not a variation,
 * not the genome: a different family reads as the Randomiser being broken (the curve's `36.D20` reasoning). Only the
 * keys the block already authors are written, so a jitter never materialises a default.
 */
export function jitterLimitSet(c: LimitSetConfig, sigma: number, gauss: () => number): void {
  const r = resolveLimitSet(c).cfg;
  if (c.mu !== undefined && r.kind === 'necklace') {
    c.mu = liftMu([r.mu[0] + gauss() * sigma * 0.15, r.mu[1] + gauss() * sigma * 0.05]).mu;
  }
  if (c.radius !== undefined && r.kind === 'spheres') {
    c.radius = Math.max(0.05, Math.min(sphereRadiusLimit(r.spheres), r.radius * (1 + gauss() * sigma * 0.05)));
  }
  for (const k of ['loopTime', 'breatheRate', 'flowTime', 'routeTime'] as const) {
    if (c[k] !== undefined) c[k] = Math.max(4, r[k] * Math.exp(gauss() * sigma * 0.2));
  }
}

export function jitterFlame(c: FlameConfig, sigma: number, gauss: () => number): void {
  if (!Array.isArray(c.transforms)) return;
  c.transforms = resolveFlame(c).transforms.map((tr) => {
    const h = toHandles(tr);
    const s = sigma * 0.06;
    const m = fromHandles({
      rotate: h.rotate + gauss() * s, scaleX: h.scaleX * (1 + gauss() * s), scaleY: h.scaleY * (1 + gauss() * s),
      shear: h.shear + gauss() * s, offsetX: h.offsetX + gauss() * s, offsetY: h.offsetY + gauss() * s,
    }, tr);
    return { ...m, weight: Math.max(0, Math.min(1, tr.weight + gauss() * s)) };
  });
}

/**
 * Phase 58 (`58.I`, `58.D21`) — the field-line figure's Mixer law: the categorical keys (kind, motion, formula, the source
 * count) switch at the midpoint; lines, length, flow and the motion rate blend. Both sides normalised first, so a blend
 * never writes a value the engine would not run.
 */
export function mixFieldLines(a: FieldLinesConfig, b: FieldLinesConfig, t: number): FieldLinesConfig {
  if (t <= 0) return structuredClone(a);
  if (t >= 1) return structuredClone(b);
  const ra = normaliseFieldLines(a), rb = normaliseFieldLines(b);
  const near = t < 0.5 ? ra : rb;
  const lerp = (x: number, y: number): number => x + (y - x) * t;
  return normaliseFieldLines({
    kind: near.kind, motion: near.motion, formula: near.formula, count: near.count,
    lines: Math.round(lerp(ra.lines, rb.lines)), length: lerp(ra.length, rb.length),
    flow: lerp(ra.flow, rb.flow), motionRate: lerp(ra.motionRate, rb.motionRate),
    // Phase 60 (`60.D21`, `60.D23`) — the double-slit fields: the slit count rounds (a structural count, like the
    // line count); the gap, the packet width, the breathings and the front blend; the rates blend (seconds).
    slits: Math.round(lerp(ra.slits, rb.slits)),
    gap: lerp(ra.gap, rb.gap), width: lerp(ra.width, rb.width),
    gapBreath: lerp(ra.gapBreath, rb.gapBreath), gapBreathRate: lerp(ra.gapBreathRate, rb.gapBreathRate),
    widthBreath: lerp(ra.widthBreath, rb.widthBreath), widthBreathRate: lerp(ra.widthBreathRate, rb.widthBreathRate),
    front: lerp(ra.front, rb.front),
  });
}

/**
 * Phase 58 — the Randomiser's and Evolution's jitter: a VARIANT of the same field (nothing categorical rolls): the line
 * count, length, flow and motion rate move within their ranges. Phase 60 (`60.D21`) — and the double-slit fields (the
 * slit count never rolls: it is categorical like the kind).
 */
export function jitterFieldLines(c: FieldLinesConfig, sigma: number, gauss: () => number): void {
  const r = normaliseFieldLines(c);
  const next = normaliseFieldLines({
    ...r,
    lines: Math.round(r.lines * (1 + 0.5 * sigma * gauss())),
    length: r.length * (1 + 0.5 * sigma * gauss()),
    flow: Math.max(0, r.flow + 0.1 * sigma * gauss()),
    motionRate: r.motionRate * (1 + 0.5 * sigma * gauss()),
    gap: r.gap * (1 + 0.5 * sigma * gauss()),
    width: r.width * (1 + 0.5 * sigma * gauss()),
    gapBreath: r.gapBreath * (1 + 0.5 * sigma * gauss()),
    gapBreathRate: r.gapBreathRate * (1 + 0.5 * sigma * gauss()),
    widthBreath: r.widthBreath * (1 + 0.5 * sigma * gauss()),
    widthBreathRate: r.widthBreathRate * (1 + 0.5 * sigma * gauss()),
    front: Math.max(0, r.front + 0.1 * sigma * gauss()),
  });
  Object.assign(c, next);
}

/**
 * Phase 60 (`60.A`, `60.D23`) — the string-art figure's Mixer law: the categorical keys (base, motion, the tour) switch
 * at the midpoint; the dot count and the structural counts round; the k range, the period, the dwell, the aspect, the
 * squarishness and the seam amplitude blend. Both sides normalised first, so a blend never writes a value the engine
 * would not run.
 */
export function mixChords(a: ChordsConfig, b: ChordsConfig, t: number): ChordsConfig {
  if (t <= 0) return structuredClone(a);
  if (t >= 1) return structuredClone(b);
  const ra = normaliseChords(a), rb = normaliseChords(b);
  const near = t < 0.5 ? ra : rb;
  const lerp = (x: number, y: number): number => x + (y - x) * t;
  const round = (x: number, y: number): number => Math.round(lerp(x, y));
  return normaliseChords({
    base: near.base, motion: near.motion, tour: [...near.tour],
    dots: round(ra.dots, rb.dots),
    aspect: lerp(ra.aspect, rb.aspect),
    sides: round(ra.sides, rb.sides),
    petals: round(ra.petals, rb.petals),
    squarish: lerp(ra.squarish, rb.squarish),
    lobes: round(ra.lobes, rb.lobes),
    seamAmp: lerp(ra.seamAmp, rb.seamAmp),
    rings: round(ra.rings, rb.rings),
    kMin: lerp(ra.kMin, rb.kMin),
    kMax: lerp(ra.kMax, rb.kMax),
    period: lerp(ra.period, rb.period),
    dwell: lerp(ra.dwell, rb.dwell),
  });
}

/**
 * Phase 60 — the Randomiser's and Evolution's jitter: a VARIANT of the same figure (nothing categorical rolls): the
 * dot count, the k range, the period, the dwell, the aspect, the squarishness and the seam amplitude move within
 * their ranges.
 */
export function jitterChords(c: ChordsConfig, sigma: number, gauss: () => number): void {
  const r = normaliseChords(c);
  const next = normaliseChords({
    ...r,
    dots: Math.round(r.dots * (1 + 0.5 * sigma * gauss())),
    kMin: r.kMin * (1 + 0.5 * sigma * gauss()),
    kMax: r.kMax * (1 + 0.5 * sigma * gauss()),
    period: r.period * (1 + 0.5 * sigma * gauss()),
    dwell: r.dwell * (1 + 0.5 * sigma * gauss()),
    aspect: r.aspect * (1 + 0.25 * sigma * gauss()),
    squarish: r.squarish * (1 + 0.25 * sigma * gauss()),
    seamAmp: r.seamAmp * (1 + 0.5 * sigma * gauss()),
  });
  Object.assign(c, next);
}
