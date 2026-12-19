/**
 * Phase 58 `58.I` — the field-line figure AT A TIME: the lines resampled into the particle budget, the flow along them, and
 * the GLIDE between poses. Pure; imports nothing but its siblings.
 *
 * Phase 60 `60.D21` — the DOUBLE SLIT kind: the same runtime lays the slits' strands (`slits.ts` — they are shaped
 * like `fields.ts`' `Line`, so `layLines` is unchanged, and the deterministic seeds keep every strand its own across
 * poses). The kind's motions are its own: Gap / Width breathing resolves at the pose's time through the `34.4`
 * convention (`breathAt` — the shipped form of `resolveOp`, as `reachAt`), and the growing front is a LIGHT sweep
 * through `out.light` (`figureLight`, 60.D5) — never by moving particles. Motion (the sources' modes) has nothing to
 * move here: `sourcesAt`/`fieldAt` never run for the kind, so the pose cycle is the breathing alone, and the
 * Composer hides the Motion row for it (invariant 25).
 *
 * ⚠️ **A moving field never holds or steps (`58.D22`, the limit-set rule):** a pose costs 0.2–1.6 M field evaluations (probe
 * `p107d`), so it is rebuilt every `REBUILD_S` seconds and the particles GLIDE from the last pose to the next. Each particle
 * keeps its LINE (a fixed slot in the budget) and its arc-length parameter along it, so the glide moves every particle along
 * a coherent path; a line that reconnects (crosses a separatrix) simply changes shape over the glide instead of jumping.
 *
 * ⚠️ **Strand order:** particles are laid line by line, so neighbouring indices are neighbouring points on a line (trails,
 * ribbons and Neon Lines work as on the attractor strand). The budget is split between lines in proportion to their length.
 *
 * Output: model-space positions (±1, the figure's extent), and three colour channels in 0..1: the line (its index), the
 * source it left, and the field strength (log-normalised).
 */
import { normaliseFieldLines, type FieldLinesConfig } from './config.ts';
import { traceLines, type Line } from './fields.ts';
import { traceSlits, type SlitParams } from './slits.ts';

export const REBUILD_S = 0.25;
/** Frames a pose is traced over (`58.D22`). */
export const SLICES = 6;
/** The growing front's soft edge, as a fraction of a strand (`60.D21`): the light ramps over this much arc. */
export const FRONT_EDGE = 0.08;

/**
 * The `34.4` breathing convention — the shipped form of `resolveOp` (as `connections.reachAt` and the escape-time
 * edge breath): `base + depth·sin(2π·t/rate)` with the rate a PERIOD in seconds. ⚠️ At depth 0 (or a non-positive
 * rate) the base is returned EXACTLY — a branch, never a weight, and no clamp on the identity; otherwise the
 * RESOLVED value is clamped to the operator's own range, so a swing DWELLS at the bound.
 */
export function breathAt(base: number, depth: number, rate: number, t: number, lo: number, hi: number): number {
  if (depth === 0 || !(rate > 0)) return base;
  return Math.max(lo, Math.min(hi, base + depth * Math.sin((2 * Math.PI * t) / rate)));
}

/**
 * The double-slit kind's trace parameters at time `t` (the breathing resolved at that instant), or `null` while
 * another kind is live. The Length row maps to the module's window scale (twice its value — the default 2.5 lands
 * on the module default 5) and the Lines row IS the strand count (4–64): the budget `60.D22` puts on the kind,
 * measured by `familycheck` §E4. Exported: the Score pane samples the same parameters (`60.D21`).
 */
export function slitParamsAt(cfg: FieldLinesConfig, t: number): SlitParams | null {
  if (cfg.kind !== 'slits') return null;
  return {
    slits: cfg.slits,
    gap: breathAt(cfg.gap, cfg.gapBreath, cfg.gapBreathRate, t, 0, 50),
    width: breathAt(cfg.width, cfg.widthBreath, cfg.widthBreathRate, t, 0.01, 10),
    window: 2 * cfg.length,
    strands: cfg.lines,
  };
}

interface Pose { pos: Float64Array; line: Float32Array; source: Float32Array; strength: Float32Array; u: Float32Array }

/** Lay `lines` into `n` particles, line by line, each line's share in proportion to its length; `phase` shifts every
 * particle along its line by that fraction of the line (the flow). */
export function layLines(lines: Line[], n: number, phase: number): Pose {
  const pos = new Float64Array(n * 3), line = new Float32Array(n), source = new Float32Array(n), strength = new Float32Array(n), arc = new Float32Array(n);
  if (lines.length === 0 || n === 0) return { pos, line, source, strength, u: arc };

  let maxSrc = 0, lo = Infinity, hi = -Infinity;
  for (const l of lines) { maxSrc = Math.max(maxSrc, l.source); for (const m of l.mag) { if (m > 0) { const v = Math.log(m); lo = Math.min(lo, v); hi = Math.max(hi, v); } } }
  let k = 0;
  for (let li = 0; li < lines.length; li++) {
    const l = lines[li]!;
    // ⚠️ An EQUAL share per line (per seed), not one in proportion to its length: the share must not change between two
    // poses, or particles slide onto other lines as lines grow and shrink (`fieldlinecheck` §E).
    const cnt = Math.floor(n / lines.length) + (li < n % lines.length ? 1 : 0);
    const segs = l.pts.length / 3 - 1;
    for (let j = 0; j < cnt; j++) {
      // arc-length parameter in [0,1), shifted by the flow and wrapped (a line is a strand; it is not closed, so the wrap
      // re-enters at its start — the particles stream along it)
      let u = (j + 0.5) / cnt + phase;
      u -= Math.floor(u);
      arc[k] = u;   // the placement's arc parameter — the growing front lights by it (`60.D21`; the call sites pass phase 0)
      const f = u * segs, i0 = Math.min(segs - 1, Math.floor(f)), a = f - i0;
      const p0 = i0 * 3, p1 = p0 + 3;
      pos[k * 3] = l.pts[p0]! + (l.pts[p1]! - l.pts[p0]!) * a;
      pos[k * 3 + 1] = l.pts[p0 + 1]! + (l.pts[p1 + 1]! - l.pts[p0 + 1]!) * a;
      pos[k * 3 + 2] = l.pts[p0 + 2]! + (l.pts[p1 + 2]! - l.pts[p0 + 2]!) * a;
      line[k] = lines.length > 1 ? li / (lines.length - 1) : 0;
      source[k] = maxSrc > 0 ? l.source / maxSrc : 0;
      const m = l.mag[Math.min(l.mag.length - 1, i0)] ?? 0;
      strength[k] = m > 0 && hi > lo ? (Math.log(m) - lo) / (hi - lo) : 0;
      k++;
    }
  }
  return { pos, line, source, strength, u: arc };
}

/** The runtime: the current and next pose, the glide between them, the flow's phase. One per generator. */
export class FieldLinesFigure {
  private cfg: FieldLinesConfig = normaliseFieldLines(null);
  private key = '';
  private n = 0;
  private t = 0;
  private flowPhase = 0;
  private a: Pose | null = null;
  private b: Pose | null = null;
  private tA = 0;
  private lastEvals = 0;
  /** The blended output and its channels (views valid until the next `frame`). `light`: the growing front's sweep —
   * the neutral 1 everywhere while the front is off (31.D3: "absent means 1, NEVER 0"); published as `figureLight`
   * only while the front runs (`60.D21`, `60.D5`). */
  readonly out = { pos: new Float64Array(0), line: new Float32Array(0), source: new Float32Array(0), strength: new Float32Array(0), light: new Float32Array(0) };

  configure(c: Partial<FieldLinesConfig> | null | undefined, particleCount: number): void {
    const cfg = normaliseFieldLines(c);
    const key = JSON.stringify(cfg) + '|' + particleCount;
    if (key === this.key) return;
    const shapeChanged = !this.a || this.n !== particleCount || JSON.stringify({ ...cfg, flow: 0 }) !== JSON.stringify({ ...this.cfg, flow: 0 });
    this.cfg = cfg; this.key = key; this.n = particleCount;
    if (shapeChanged) { this.a = this.b = this.pending = null; this.building = null; }
  }

  /** The cost of the last pose built (field evaluations) — for the checker and the perf readout. */
  evals(): number { return this.lastEvals; }

  /**
   * The next pose is traced in SLICES (`58.D22`): one slice of the seeds per frame, so no single frame pays for a whole
   * pose (a formula pose costs ~16 ms in Node; a slice stays ~3 ms). With six slices the pose is ready within the
   * `REBUILD_S` interval at 24 fps and above; if it is not, the glide holds at the last pose instead of stepping.
   */
  private building: { t: number; lines: Line[]; next: number; total: number } | null = null;

  private poseNow(t: number): Pose {
    const p = slitParamsAt(this.cfg, t);
    if (p) {
      const r = traceSlits(p);
      this.lastEvals = r.evals;
      return layLines(r.strands, this.n, 0);
    }
    const r = traceLines(this.cfg, t);
    this.lastEvals = r.evals;
    return layLines(r.lines, this.n, 0);
  }

  private buildSlice(): void {
    const b = this.building;
    if (!b) return;
    const p = slitParamsAt(this.cfg, b.t);
    if (p) {
      // the slits kind: one slice of the STRANDS per frame — the same slicing rule, the same `SLICES` (`58.D22`).
      if (b.total < 0) b.total = traceSlits(p, 0, 0).total;
      const per = Math.max(1, Math.ceil(b.total / SLICES));
      const r = traceSlits(p, b.next, b.next + per);
      b.lines.push(...r.strands);
      this.lastEvals += r.evals;
      b.next += per;
      return;
    }
    if (b.total < 0) b.total = traceLines(this.cfg, b.t, 0.02, 0, 0).total;
    const per = Math.max(1, Math.ceil(b.total / SLICES));
    const r = traceLines(this.cfg, b.t, 0.02, b.next, b.next + per);
    b.lines.push(...r.lines);
    this.lastEvals += r.evals;
    b.next += per;
  }

  /** The pose being glided to, and when that glide started (seconds on the figure's clock). */
  private glideStart = 0;

  /**
   * Advance by `dt` seconds (the figure's clock) and write the blended pose into `out`.
   *
   * ⚠️ **The glide toward a pose starts only once that pose is COMPLETE** (it is traced in slices): the figure shows
   * `a → b` over `REBUILD_S` from the moment `b` is ready, while the next pose is already being traced; if the next one is
   * not ready when the glide ends, the figure HOLDS at `b` — it never jumps to a glide fraction that has already elapsed.
   */
  frame(dt: number): void {
    const step = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 0;
    this.t += step;
    this.flowPhase = (this.flowPhase + step * this.cfg.flow) % 1;
    // Phase 60 (`60.D21`) — the slits kind has no sources for Motion to move (`sourcesAt`/`fieldAt` never run for
    // it): its pose cycle IS the breathing, and the Motion row is hidden for the kind (invariant 25).
    const slits = this.cfg.kind === 'slits';
    const moving = slits ? this.cfg.gapBreath > 0 || this.cfg.widthBreath > 0 : this.cfg.motion !== 'still';
    if (!this.a) { this.a = this.poseNow(this.t); this.tA = this.t; this.b = null; this.building = null; }
    if (moving) {
      // trace the pose after the one being glided to (or the first target), a slice per frame
      if (!this.building && (this.b === null || this.pending === null)) {
        this.lastEvals = 0;
        this.building = { t: this.tA + REBUILD_S * (this.b ? 2 : 1), lines: [], next: 0, total: -1 };
      }
      if (this.building) {
        this.buildSlice();
        if (this.building.next >= this.building.total) {
          const p = layLines(this.building.lines, this.n, 0);
          this.building = null;
          if (this.b === null) { this.b = p; this.glideStart = this.t; } else this.pending = p;
        }
      }
      // the glide toward b has ended: b becomes a, and the pending pose (if ready) the next b
      if (this.b && this.t - this.glideStart >= REBUILD_S && this.pending) {
        this.a = this.b; this.b = this.pending; this.pending = null;
        this.tA += REBUILD_S; this.glideStart = this.t;
      }
    }
    const n = this.n;
    if (this.out.pos.length !== n * 3) {
      this.out.pos = new Float64Array(n * 3); this.out.line = new Float32Array(n);
      this.out.source = new Float32Array(n); this.out.strength = new Float32Array(n); this.out.light = new Float32Array(n);
    }
    const A = this.a!, B = this.b, w = moving && B ? Math.min(1, (this.t - this.glideStart) / REBUILD_S) : 0;
    const P = this.out.pos;
    for (let i = 0; i < n * 3; i++) P[i] = B ? A.pos[i]! + (B.pos[i]! - A.pos[i]!) * w : A.pos[i]!;
    this.out.line.set(A.line); this.out.source.set(A.source); this.out.strength.set(A.strength);
    // Phase 60 (`60.D21`) — the growing front: a LIGHT sweep along the strands (`figureLight`, 60.D5), never by
    // moving particles. The front phase restarts every `front` seconds; a particle lights by its arc position (its
    // placement `u`, blended like the positions, shifted by the flow's phase the way `applyFlow` shifts it), with
    // the soft edge `FRONT_EDGE`. Off: the neutral 1 (31.D3) — and `lissajous` publishes nothing, so the golden's
    // bit-identity clause holds.
    const L = this.out.light;
    if (slits && this.cfg.front > 0) {
      const phase = (this.t % this.cfg.front) / this.cfg.front;
      for (let i = 0; i < n; i++) {
        let u = A.u[i]!;
        if (B) u += (B.u[i]! - u) * w;
        u = (u + this.flowPhase) % 1;
        const d = (phase - u) / FRONT_EDGE + 1;
        L[i] = d >= 1 ? 1 : d <= 0 ? 0 : d;
      }
    } else L.fill(1);
    if (this.cfg.flow > 0) this.applyFlow();
  }
  private pending: Pose | null = null;

  /** The flow: each particle moves along its line by the flow's phase — re-laid from the blended positions of the line. */
  private applyFlow(): void {
    // A cheap, coherent flow: rotate each line's particle run by the phase (index shift within the run), so particles
    // stream along the strand while the pose glides. Runs are contiguous by construction (`layLines`).
    const n = this.n, P = this.out.pos, L = this.out.line;
    let start = 0;
    const tmp: number[] = [];
    while (start < n) {
      let end = start + 1;
      while (end < n && L[end] === L[start]) end++;
      const len = end - start, shift = Math.floor(this.flowPhase * len);
      if (shift > 0 && len > 1) {
        tmp.length = 0;
        for (let i = 0; i < len * 3; i++) tmp.push(P[start * 3 + i]!);
        for (let i = 0; i < len; i++) {
          const src = (i + shift) % len;
          P[(start + i) * 3] = tmp[src * 3]!; P[(start + i) * 3 + 1] = tmp[src * 3 + 1]!; P[(start + i) * 3 + 2] = tmp[src * 3 + 2]!;
        }
      }
      start = end;
    }
  }

  reset(): void { this.a = this.b = this.pending = null; this.building = null; this.t = 0; this.flowPhase = 0; this.key = ''; }
}
