/**
 * @file Phase 54 — **Fluid Feedback's Drive × Focus, its level and its loop looks: the ONE resolver.** Pure: imports nothing
 * at runtime, so `checks/fluidcheck.mjs` loads it in bare Node.
 *
 * TransMap style 6 warps the TRAIL IMAGE by the shared fluid velocity field ("the current", `fluid-advection.ts`). Before
 * Phase 54 one quantity — the figure's wake — decided both WHICH WAY and WHERE the picture flows, at a strength that was the
 * preset's own (measured spread ≈ 77× at equal settings, phase file → P1). This module adds, on the READ side only:
 *   - the LEVEL (`level: 'auto'`): the current divided by its own slow 95th-percentile level and multiplied by `L_REF`, the
 *     median of the library's live presets — so Amplify 1 means "a typical preset's strength" everywhere;
 *   - the TIMEBASE (`timebase: 'seconds'`): Trail Persist per SECOND, converted per frame;
 *   - the DRIVE: the wake turned by `wakeAngle`, or a steady push (gravity / fountain / drain) that exists where the figure
 *     is still;
 *   - the FOCUS: one source (everywhere, motion, stillness, brightness, depth, hue) × one optional shape (spot, waterline,
 *     ring), each shape position breathing by `… Wobble` / `… Rate`;
 *   - three LOOK terms inside the loop (crispness, flow hue, thick/thin), weighted by Focus × the local flow.
 *
 * ⚠️⚠️ **NEUTRAL IS A BRANCH, NEVER A VALUE NEAR ONE (`54.D9`).** `isLegacy()` is the one predicate; when it holds, the
 * shader takes the pre-54 expression VERBATIM (`uFbNew == 0`) and no new uniform is read. An absent key resolves to its
 * neutral, so every pre-54 preset and export is legacy without a migration. Proven bit for bit by
 * `tests/15-fluid-baseline.spec.ts`.
 *
 * ⚠️⚠️ **NOTHING HERE WRITES THE SHARED CURRENT (`54.D10`).** Fluid Advection, the liquid pool and the dye field read the
 * same field; every term below acts on what Fluid Feedback READS, inside the chain shader's `flOff`.
 *
 * ⚠️ **The keys are FLAT inside `overlay.fluidFeedback` (`54.D14`)** — `cloneChain` / `chainFromOverlay` copy the block with
 * one spread, so a nested object would be shared between a layer and its copy. The Focus group (`focus…`, `shape…`) is
 * resolved by its own `focusOf()`, which names no fluid key, so another layer type can carry the same group later (`54.D11`).
 */

/** The Drive: what pushes the picture. */
export type FluidDrive = 'wake' | 'gravity' | 'fountain' | 'drain';
/** The Focus source: where the push is strong. */
export type FocusSource = 'everywhere' | 'motion' | 'stillness' | 'brightness' | 'depth' | 'hue';
/** The optional Focus shape, multiplied with the source (`54.D4`). */
export type FocusShape = 'none' | 'spot' | 'waterline' | 'ring';

/** The Phase 54 keys of `overlay.fluidFeedback`. Every one is optional; absent = neutral. */
export interface FluidFeedbackExt {
  /** `'legacy'` = the preset's own strength (pre-54); `'auto'` = levelled to `L_REF` (`54.3`). */
  level?: 'legacy' | 'auto';
  /** `'frames'` = Trail Persist per frame (pre-54); `'seconds'` = per second at any frame rate (`54.4`). */
  timebase?: 'frames' | 'seconds';
  drive?: FluidDrive;
  /** Degrees the wake is turned before it pushes: 0 along the motion, 180 against it, ±90 sideways. */
  wakeAngle?: number;
  /** Gravity / fountain / drain speed, in screen heights per second. */
  dripSpeed?: number;
  /** Gravity direction in degrees: 0 = down the screen, positive turns clockwise. */
  dripAngle?: number;
  /**
   * Steady drives only (owner 2026-11-30): the figure's wake ADDED on top of the steady push. 1 = a typical wake (the level
   * `L_REF`) moves the picture as far as the steady push does; 0 = the pure steady drive.
   */
  wakeMix?: number;
  /** Steady drives only: the steady push's DIRECTION turned toward the local wake, its strength kept. 0 = straight. */
  wakeBend?: number;
  focus?: FocusSource;
  focusInvert?: boolean;
  /** 0 = a hard threshold … 1 = a wide soft ramp. */
  focusSoftness?: number;
  /** Hue source: the centre hue in degrees, and the window's half-width in degrees. */
  focusHue?: number;
  focusHueWidth?: number;
  shape?: FocusShape;
  /** Shape centre (spot, ring) / the waterline's height (`shapeY`), in screen fractions; 0,0 = top-left. */
  shapeX?: number;
  shapeY?: number;
  /** Spot / ring radius as a fraction of the shorter screen side. */
  shapeSize?: number;
  shapeSoftness?: number;
  shapeInvert?: boolean;
  /** Phase 53 naming (`54.D5`): an amount is `… Wobble` (screen fraction), a speed `… Rate` (cycles per second, shown as a period). */
  shapeXWobble?: number;
  shapeXRate?: number;
  shapeYWobble?: number;
  shapeYRate?: number;
  /** Loop looks (`54.6`), 0 = off. */
  crispness?: number;
  /** Hue turns per second in flowing pixels — a stream's colour encodes its AGE. */
  flowHue?: number;
  /** Brighten where the current converges, darken where it spreads. */
  thickThin?: number;
}

/**
 * `L_REF` — the median, over the library's live style-6 presets, of the current's slow level at Amplify 1, weight 1, in the
 * engine's OWN statistic (`FluidLevel`: the 95th-percentile |field| of a 64² downsample, UV per frame). The owner's P2
 * verdict (2026-11-30): *"same as current default"* — a typical preset at Amplify 1 looks like today's typical preset.
 * Measured 2026-11-30 over the 14 live presets (levels 0.0026 … 0.185, a factor ≈ 71; median 0.012497). ⚠️ Re-measure
 * whenever `FluidLevel`'s statistic changes; P1's full-resolution median was 0.0144 — a different statistic.
 */
export const L_REF = 0.0125;

/**
 * The sign of screen-DOWN in the trail texture's v: +1 when v grows down the screen, -1 when it grows up. ⚠️ MEASURED, not
 * assumed (phase file → the orientation probe) — gravity's direction, the waterline and the shape centres all depend on it,
 * and the main view and the preview tiles read this ONE constant.
 */
// Measured from the code (2026-11-30): `hdr-particle.ts` draws with `ndc.y = -ndc.y`, so the trail's v grows UP the screen.
export const FLUID_UV_DOWN: 1 | -1 = -1;

export const FLUID_FEEDBACK_NEUTRAL: Required<FluidFeedbackExt> = {
  level: 'legacy', timebase: 'frames', drive: 'wake', wakeAngle: 0, dripSpeed: 1, dripAngle: 0, wakeMix: 0, wakeBend: 0,
  focus: 'everywhere', focusInvert: false, focusSoftness: 0.5, focusHue: 0, focusHueWidth: 45,
  shape: 'none', shapeX: 0.5, shapeY: 0.5, shapeSize: 0.35, shapeSoftness: 0.5, shapeInvert: false,
  shapeXWobble: 0, shapeXRate: 0.05, shapeYWobble: 0, shapeYRate: 0.05,
  crispness: 0, flowHue: 0, thickThin: 0,
};

/**
 * The SLIDER keys and their ranges — ONE owner for the panel's tracks, the Mixer's blend and the Randomiser's bounds
 * (`54.D15`). The pre-54 four are here too, with the ranges `setFluidFeedback` already clamps to. Pickers and switches are
 * not here: they snap and are never mutated (`54.D7`).
 */
export const FLUID_FEEDBACK_SLIDERS = {
  persist: { min: 0.90, max: 0.99, step: 0.01 },
  amplify: { min: 1, max: 10, step: 0.1 },
  fieldDecay: { min: 0.95, max: 0.999, step: 0.001 },
  glowBoost: { min: 0, max: 2, step: 0.05 },
  wakeAngle: { min: -180, max: 180, step: 1 },
  dripSpeed: { min: 0, max: 6, step: 0.01 },
  dripAngle: { min: -180, max: 180, step: 1 },
  wakeMix: { min: 0, max: 2, step: 0.01 },
  wakeBend: { min: 0, max: 1, step: 0.01 },
  focusSoftness: { min: 0, max: 1, step: 0.01 },
  focusHue: { min: 0, max: 360, step: 1 },
  focusHueWidth: { min: 5, max: 180, step: 1 },
  shapeX: { min: 0, max: 1, step: 0.01 },
  shapeY: { min: 0, max: 1, step: 0.01 },
  shapeSize: { min: 0.02, max: 1.5, step: 0.01 },
  shapeSoftness: { min: 0, max: 1, step: 0.01 },
  shapeXWobble: { min: 0, max: 0.5, step: 0.01 },
  shapeXRate: { min: 0.005, max: 2, step: 0.005 },
  shapeYWobble: { min: 0, max: 0.5, step: 0.01 },
  shapeYRate: { min: 0.005, max: 2, step: 0.005 },
  crispness: { min: 0, max: 1, step: 0.01 },
  flowHue: { min: 0, max: 4, step: 0.01 },
  thickThin: { min: 0, max: 1, step: 0.01 },
} as const;
export type FluidFeedbackSliderKey = keyof typeof FLUID_FEEDBACK_SLIDERS;

/** Which slider keys the Randomiser may nudge on this block (`54.D15`): the old four only on a levelled layer; a new slider
 *  only where its picker makes it read. */
export function mutableSliders(r: Required<FluidFeedbackExt>): FluidFeedbackSliderKey[] {
  const k: FluidFeedbackSliderKey[] = [];
  if (r.level === 'auto') k.push('persist', 'amplify', 'fieldDecay', 'glowBoost');
  if (r.drive === 'wake' && r.wakeAngle !== 0) k.push('wakeAngle');
  if (r.drive !== 'wake') k.push('dripSpeed');
  if (r.drive === 'gravity') k.push('dripAngle');
  if (r.drive !== 'wake' && r.wakeMix > 0) k.push('wakeMix');
  if (r.drive !== 'wake' && r.wakeBend > 0) k.push('wakeBend');
  if (r.focus !== 'everywhere') k.push('focusSoftness');
  if (r.focus === 'hue') k.push('focusHue', 'focusHueWidth');
  if (r.shape !== 'none') k.push('shapeSize', 'shapeSoftness');
  if (r.shapeXWobble > 0) k.push('shapeXWobble', 'shapeXRate');
  if (r.shapeYWobble > 0) k.push('shapeYWobble', 'shapeYRate');
  if (r.crispness > 0) k.push('crispness');
  if (r.flowHue > 0) k.push('flowHue');
  if (r.thickThin > 0) k.push('thickThin');
  return k;
}

/** The Phase 54 keys, in one list — the export gate, the Mixer rules and `fluidcheck` all read THIS, never a copy. */
export const FLUID_FEEDBACK_EXT_KEYS = Object.keys(FLUID_FEEDBACK_NEUTRAL) as (keyof FluidFeedbackExt)[];

const DRIVES: readonly FluidDrive[] = ['wake', 'gravity', 'fountain', 'drain'];
const SOURCES: readonly FocusSource[] = ['everywhere', 'motion', 'stillness', 'brightness', 'depth', 'hue'];
const SHAPES: readonly FocusShape[] = ['none', 'spot', 'waterline', 'ring'];
export const FLUID_DRIVES = DRIVES;
export const FOCUS_SOURCES = SOURCES;
export const FOCUS_SHAPES = SHAPES;

const num = (v: unknown, d: number, lo: number, hi: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d;
const pick = <T extends string>(v: unknown, list: readonly T[], d: T): T => (list.includes(v as T) ? (v as T) : d);
const bool = (v: unknown, d: boolean): boolean => (typeof v === 'boolean' ? v : d);

/** The Focus group alone (`54.D11`): reads only `focus…` / `shape…` keys. */
export function focusOf(b: Partial<FluidFeedbackExt> | undefined) {
  const n = FLUID_FEEDBACK_NEUTRAL;
  return {
    focus: pick(b?.focus, SOURCES, n.focus),
    focusInvert: bool(b?.focusInvert, n.focusInvert),
    focusSoftness: num(b?.focusSoftness, n.focusSoftness, 0, 1),
    focusHue: num(b?.focusHue, n.focusHue, 0, 360),
    focusHueWidth: num(b?.focusHueWidth, n.focusHueWidth, 5, 180),
    shape: pick(b?.shape, SHAPES, n.shape),
    shapeX: num(b?.shapeX, n.shapeX, 0, 1),
    shapeY: num(b?.shapeY, n.shapeY, 0, 1),
    shapeSize: num(b?.shapeSize, n.shapeSize, 0.02, 1.5),
    shapeSoftness: num(b?.shapeSoftness, n.shapeSoftness, 0, 1),
    shapeInvert: bool(b?.shapeInvert, n.shapeInvert),
    shapeXWobble: num(b?.shapeXWobble, n.shapeXWobble, 0, 0.5),
    shapeXRate: num(b?.shapeXRate, n.shapeXRate, 0.005, 2),
    shapeYWobble: num(b?.shapeYWobble, n.shapeYWobble, 0, 0.5),
    shapeYRate: num(b?.shapeYRate, n.shapeYRate, 0.005, 2),
  };
}
export type ResolvedFocus = ReturnType<typeof focusOf>;

/** Every Phase 54 key resolved, clamped to its range, absent = neutral. */
export function fluidFeedbackOf(b: Partial<FluidFeedbackExt> | undefined): Required<FluidFeedbackExt> {
  const n = FLUID_FEEDBACK_NEUTRAL;
  return {
    level: b?.level === 'auto' ? 'auto' : 'legacy',
    timebase: b?.timebase === 'seconds' ? 'seconds' : 'frames',
    drive: pick(b?.drive, DRIVES, n.drive),
    wakeAngle: num(b?.wakeAngle, n.wakeAngle, -180, 180),
    dripSpeed: num(b?.dripSpeed, n.dripSpeed, 0, 6),
    dripAngle: num(b?.dripAngle, n.dripAngle, -180, 180),
    wakeMix: num(b?.wakeMix, n.wakeMix, 0, 2),
    wakeBend: num(b?.wakeBend, n.wakeBend, 0, 1),
    ...focusOf(b),
    crispness: num(b?.crispness, n.crispness, 0, 1),
    flowHue: num(b?.flowHue, n.flowHue, 0, 4),
    thickThin: num(b?.thickThin, n.thickThin, 0, 1),
  };
}

/**
 * ⚠️ **THE ONE "IS THIS THE PRE-54 SHADER PATH" PREDICATE (`54.D9`).** True exactly when every READ-SIDE key is neutral. The
 * timebase is NOT part of it — it changes the trail decay on the CPU, never the shader — and a neutral that is merely CLOSE
 * (a wake angle of 1e-9) is NOT legacy: the branch is taken on identity, not tolerance.
 */
export function isLegacyRead(r: Required<FluidFeedbackExt>): boolean {
  return r.level === 'legacy' && r.drive === 'wake' && r.wakeAngle === 0 && r.focus === 'everywhere' && r.shape === 'none'
    && r.crispness === 0 && r.flowHue === 0 && r.thickThin === 0;
}

/**
 * Trail Persist for THIS frame. `'frames'` returns `persist` itself (identity — the pre-54 value, untouched); `'seconds'`
 * reads the authored value as the retention per 1/60 s and converts it, so a 30 fps machine keeps what a 60 fps one keeps per
 * second. Exact at 60 fps.
 */
export function persistForFrame(persist: number, timebase: 'frames' | 'seconds', dtMs: number): number {
  if (timebase === 'frames') return persist;
  const frames = Math.max(0, Math.min(6, dtMs / (1000 / 60)));
  return Math.pow(persist, frames);
}

/** One breathing shape coordinate at time `tSec` (Phase 53's `base + sin · depth`, clamped; depth 0 returns the base). */
export function breathe(base: number, wobble: number, rateHz: number, tSec: number): number {
  if (wobble === 0) return base;
  return Math.max(0, Math.min(1, base + Math.sin(2 * Math.PI * rateHz * tSec) * wobble));
}

/** Everything the chain shader's Phase 54 terms read, as plain numbers (`trans-map.ts` uploads them; `fluidcheck` holds them). */
export interface FluidFeedbackUniforms {
  fbNew: 0 | 1;
  gain: number;
  lRef: number;
  drive: number;
  wakeRot: [number, number];
  drip: [number, number];
  dripRadial: number;
  focus: number;
  focusP: [number, number, number, number];
  shape: number;
  shapeP: [number, number, number, number];
  shapeQ: [number, number];
  look: [number, number, number];
  /** Steady drives: (Wake Mix, Wake Bend). */
  wakeMix: [number, number];
}

/** The uniforms of the pre-54 path: `fbNew` 0, and nothing else is read. */
export const LEGACY_UNIFORMS: FluidFeedbackUniforms = {
  fbNew: 0, gain: 1, lRef: L_REF, drive: 0, wakeRot: [1, 0], drip: [0, 0], dripRadial: 0, focus: 0,
  focusP: [0, 0.5, 0, 0.125], shape: 0, shapeP: [0.5, 0.5, 0.35, 0.5], shapeQ: [0, 1], look: [0, 0, 0], wakeMix: [0, 0],
};

/** A fresh scratch for `fluidFeedbackUniforms(…, out)` — one per caller, allocated ONCE (invariant 8). */
export function makeFluidFeedbackUniforms(): FluidFeedbackUniforms {
  return { ...LEGACY_UNIFORMS, wakeRot: [1, 0], drip: [0, 0], focusP: [0, 0.5, 0, 0.125], shapeP: [0.5, 0.5, 0.35, 0.5],
    shapeQ: [0, 1], look: [0, 0, 0], wakeMix: [0, 0] };
}

/**
 * One frame's uniforms. `levelGain` is `FluidLevel.gainFor(L_REF)` (null while the level is unknown — the frame then uses gain
 * 1, i.e. the preset's own strength, rather than an infinity); `tSec` drives the shape breathing; `downSign` is +1 when the
 * trail texture's v grows DOWN the screen, -1 when it grows up (measured, `trans-map.ts` states which).
 */
export function fluidFeedbackUniforms(
  r: Required<FluidFeedbackExt>, levelGain: number | null, dtMs: number, tSec: number, downSign: 1 | -1,
  out: FluidFeedbackUniforms = makeFluidFeedbackUniforms(),
  /** Phase 55 — Effects follow Speed's animation step; non-null WINS over the Timebase (`55.D4`). */
  animStep: number | null = null,
): FluidFeedbackUniforms {
  if (isLegacyRead(r)) return LEGACY_UNIFORMS;
  /*
   * ⚠️ **THE STEADY PUSH AND THE HUE TURN COUNT THE SAME CLOCK AS THE TRAIL** (owner report 2026-11-30: a small repeated
   * jitter on a Gravity layer). Under `'frames'` the trail decays once per frame whatever the frame took, so a push scaled by
   * the frame's duration made every long frame (a GC pause) a visible jerk — further moved, once faded. So under `'frames'`
   * these use a fixed 1/60 s step (a hitch merely delays the motion, as it delays the current, which also counts frames);
   * under `'seconds'` both the trail and the push follow the real `dt`.
   */
  const stepMs = animStep !== null ? Math.max(0, animStep) * 1000 / 60
    : r.timebase === 'seconds' ? Math.max(0, Math.min(100, dtMs)) : 1000 / 60;
  const a = r.wakeAngle * Math.PI / 180;
  const drip = dripPerFrame(r.dripSpeed, r.dripAngle, stepMs, downSign);
  out.fbNew = 1;
  out.gain = r.level === 'auto' && levelGain !== null && Number.isFinite(levelGain) ? levelGain : 1;
  out.lRef = L_REF;
  out.drive = DRIVES.indexOf(r.drive);
  out.wakeRot[0] = Math.cos(a); out.wakeRot[1] = Math.sin(a);
  out.drip[0] = drip[0]; out.drip[1] = drip[1];
  out.dripRadial = r.dripSpeed * stepMs / 1000;
  out.focus = SOURCES.indexOf(r.focus);
  out.focusP[0] = r.focusInvert ? 1 : 0; out.focusP[1] = r.focusSoftness; out.focusP[2] = r.focusHue / 360; out.focusP[3] = r.focusHueWidth / 360;
  out.shape = SHAPES.indexOf(r.shape);
  out.shapeP[0] = breathe(r.shapeX, r.shapeXWobble, r.shapeXRate, tSec);
  out.shapeP[1] = breathe(r.shapeY, r.shapeYWobble, r.shapeYRate, tSec);
  out.shapeP[2] = r.shapeSize; out.shapeP[3] = r.shapeSoftness;
  out.shapeQ[0] = r.shapeInvert ? 1 : 0; out.shapeQ[1] = downSign;
  out.look[0] = r.crispness; out.look[1] = r.flowHue * stepMs / 1000; out.look[2] = r.thickThin;
  if (animStep !== null) { out.look[0] *= animStep; out.look[2] *= animStep; }   // per-frame looks, re-timed
  out.wakeMix[0] = r.drive === 'wake' ? 0 : r.wakeMix; out.wakeMix[1] = r.drive === 'wake' ? 0 : r.wakeBend;
  return out;
}

/** The period a `… Rate` shows, in seconds. */
export function ratePeriodSeconds(rateHz: number): number {
  return rateHz > 0 ? 1 / rateHz : Infinity;
}

/**
 * The per-frame Drive push for the steady drives, in UV per frame — screen HEIGHTS per second converted with `dt`, and with
 * the canvas aspect so "down" is down whatever the shape. Returns [x, y] in UV (y measured in the trail texture's own
 * orientation, which `uvDownSign` states).
 */
export function dripPerFrame(speed: number, angleDeg: number, dtMs: number, uvDownSign: 1 | -1): [number, number] {
  const perFrame = speed * Math.max(0, Math.min(100, dtMs)) / 1000;
  const a = angleDeg * Math.PI / 180;
  return [-Math.sin(a) * perFrame, Math.cos(a) * perFrame * uvDownSign];
}
