/**
 * Phase 58 `58.I` — the **field-line figure**'s block (`generators.fieldLines`): its defaults, ranges and clamps. Imports
 * nothing (the `generators/limitset/` and `generators/fourd/` rule — the Score and a bare-Node checker load it).
 *
 * The figure is the FIELD LINES of a few sources (`58.D20`, owner 2026-12-08): magnetic dipoles, electric charges, a
 * corona of small dipoles on a sphere, or a named formula field (backlog idea 29 merged into 24). Probe `p107d`.
 * Phase 60 `60.D21` (owner 2026-12-18): a fifth kind — the DOUBLE SLIT, the Bohmian paths behind a double slit or a
 * grating (`slits.ts`); its own eight fields below are inert while another kind is live.
 */

export type FieldKind = 'dipoles' | 'charges' | 'corona' | 'formula' | 'slits';
export type FormulaField = 'saddle' | 'vortexPair' | 'limitCycle';
export type FieldMotion = 'still' | 'precess' | 'orbit' | 'breathe';

export interface FieldLinesConfig {
  kind: FieldKind;
  /** Sources: dipoles 1–4, charges 2–6, corona 4–24 (small dipoles on the sphere); ignored by formula and slits. */
  count: number;
  /** Field lines started per source (formula: in total / 8; slits: the strands themselves), 4–64. */
  lines: number;
  /** How far a line may run, as a multiple of the figure's radius, 0.5–4 (slits: the path window is twice this —
   * the module's own scale, its default 5 landing on the Length default). */
  length: number;
  /** Particles flowing along their lines, in line-lengths per second (0 = still). 0–1. */
  flow: number;
  motion: FieldMotion;
  /** Cycles per second of the motion (0.01–0.5). */
  motionRate: number;
  /** The formula field (kind `formula` only). */
  formula: FormulaField;
  // — Phase 60 `60.D21`: the double-slit kind's own fields (inert while another kind is live) —
  /** Slit count (kind `slits`): 2 a double slit, up to 6 a grating. */
  slits: number;
  /** Spacing of the adjacent slits, symmetric about the centre (kind `slits`). 0–50. */
  gap: number;
  /** The Gaussian packet width leaving each slit, ħ = m = 1 (kind `slits`). 0.01–10. */
  width: number;
  /** Gap breathing: how far the spacing swings from its value, in spacing units (kind `slits`; 0 = exact, `34.4`). 0–5. */
  gapBreath: number;
  /** Gap breathing: one full cycle in SECONDS (the `34.4` rate convention; kind `slits`). 2–120. */
  gapBreathRate: number;
  /** Width breathing: how far the packet width swings from its value (kind `slits`; 0 = exact). 0–1. */
  widthBreath: number;
  /** Width breathing: one full cycle in SECONDS (kind `slits`). 2–120. */
  widthBreathRate: number;
  /** The growing front (kind `slits`): the paths light outward from the slits over this many SECONDS through
   * `figureLight` (60.D5), then restart; 0 = off. Never by moving particles (60.D21). */
  front: number;
}

export const FIELD_LINES_DEFAULTS: Readonly<FieldLinesConfig> = {
  kind: 'dipoles', count: 1, lines: 24, length: 2.5, flow: 0.08, motion: 'precess', motionRate: 0.05, formula: 'vortexPair',
  slits: 2, gap: 2.5, width: 0.35, gapBreath: 0, gapBreathRate: 30, widthBreath: 0, widthBreathRate: 30, front: 0,
};

export const FIELD_KINDS: readonly FieldKind[] = ['dipoles', 'charges', 'corona', 'formula', 'slits'];
export const FORMULA_FIELDS: readonly FormulaField[] = ['saddle', 'vortexPair', 'limitCycle'];
export const FIELD_MOTIONS: readonly FieldMotion[] = ['still', 'precess', 'orbit', 'breathe'];
export const COUNT_RANGE: Readonly<Record<FieldKind, readonly [number, number]>> = {
  dipoles: [1, 4], charges: [2, 6], corona: [4, 24], formula: [1, 1], slits: [1, 1],
};

const num = (v: unknown, lo: number, hi: number, d: number): number =>
  (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);

/** A stored block made safe (an import that never passed a slider reaches this). */
export function normaliseFieldLines(c: Partial<FieldLinesConfig> | null | undefined): FieldLinesConfig {
  const d = FIELD_LINES_DEFAULTS;
  const kind = FIELD_KINDS.includes(c?.kind as FieldKind) ? c!.kind as FieldKind : d.kind;
  const [lo, hi] = COUNT_RANGE[kind];
  return {
    kind,
    count: Math.round(num(c?.count, lo, hi, Math.max(lo, Math.min(hi, d.count)))),
    lines: Math.round(num(c?.lines, 4, 64, d.lines)),
    length: num(c?.length, 0.5, 4, d.length),
    flow: num(c?.flow, 0, 1, d.flow),
    motion: FIELD_MOTIONS.includes(c?.motion as FieldMotion) ? c!.motion as FieldMotion : d.motion,
    motionRate: num(c?.motionRate, 0.01, 0.5, d.motionRate),
    formula: FORMULA_FIELDS.includes(c?.formula as FormulaField) ? c!.formula as FormulaField : d.formula,
    // Phase 60 `60.D21` — the double-slit fields (the geometry ranges are `slits.ts`' own resolve ranges; the breath
    // rates and the front are SECONDS — the `34.4` convention, as `reachRate` / `edgeRate`).
    slits: Math.round(num(c?.slits, 2, 6, d.slits)),
    gap: num(c?.gap, 0, 50, d.gap),
    width: num(c?.width, 0.01, 10, d.width),
    gapBreath: num(c?.gapBreath, 0, 5, d.gapBreath),
    gapBreathRate: num(c?.gapBreathRate, 2, 120, d.gapBreathRate),
    widthBreath: num(c?.widthBreath, 0, 1, d.widthBreath),
    widthBreathRate: num(c?.widthBreathRate, 2, 120, d.widthBreathRate),
    front: num(c?.front, 0, 120, d.front),
  };
}
