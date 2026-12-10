/**
 * Phase 58 `58.I` — the **field-line figure**'s block (`generators.fieldLines`): its defaults, ranges and clamps. Imports
 * nothing (the `generators/limitset/` and `generators/fourd/` rule — the Score and a bare-Node checker load it).
 *
 * The figure is the FIELD LINES of a few sources (`58.D20`, owner 2026-12-08): magnetic dipoles, electric charges, a
 * corona of small dipoles on a sphere, or a named formula field (backlog idea 29 merged into 24). Probe `p107d`.
 */

export type FieldKind = 'dipoles' | 'charges' | 'corona' | 'formula';
export type FormulaField = 'saddle' | 'vortexPair' | 'limitCycle';
export type FieldMotion = 'still' | 'precess' | 'orbit' | 'breathe';

export interface FieldLinesConfig {
  kind: FieldKind;
  /** Sources: dipoles 1–4, charges 2–6, corona 4–24 (small dipoles on the sphere); ignored by formula. */
  count: number;
  /** Field lines started per source (formula: in total / 8), 4–64. */
  lines: number;
  /** How far a line may run, as a multiple of the figure's radius, 0.5–4. */
  length: number;
  /** Particles flowing along their lines, in line-lengths per second (0 = still). 0–1. */
  flow: number;
  motion: FieldMotion;
  /** Cycles per second of the motion (0.01–0.5). */
  motionRate: number;
  /** The formula field (kind `formula` only). */
  formula: FormulaField;
}

export const FIELD_LINES_DEFAULTS: Readonly<FieldLinesConfig> = {
  kind: 'dipoles', count: 1, lines: 24, length: 2.5, flow: 0.08, motion: 'precess', motionRate: 0.05, formula: 'vortexPair',
};

export const FIELD_KINDS: readonly FieldKind[] = ['dipoles', 'charges', 'corona', 'formula'];
export const FORMULA_FIELDS: readonly FormulaField[] = ['saddle', 'vortexPair', 'limitCycle'];
export const FIELD_MOTIONS: readonly FieldMotion[] = ['still', 'precess', 'orbit', 'breathe'];
export const COUNT_RANGE: Readonly<Record<FieldKind, readonly [number, number]>> = {
  dipoles: [1, 4], charges: [2, 6], corona: [4, 24], formula: [1, 1],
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
  };
}
