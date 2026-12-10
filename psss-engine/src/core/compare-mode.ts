/**
 * Phase 57 — **the Mixer's side-by-side compare: the protocol between the Lab (the parent) and its two halves** (each
 * the app itself in an `<iframe>`, `?compare=1`), the halves' frame clock and the seeded randomness. Imports nothing,
 * so a checker loads it under bare Node.
 *
 * ⚠️⚠️ **THE FRAME LOCK IS A FRAME COUNT, NOT A CLOCK READING (`57.D7`).** Both halves run in the parent's event loop
 * and so receive every animation frame together, but each document's `rAF` timestamp is its own reading relative to its
 * own time origin, coarsened per document — derive `dt` from it and two identical presets drift apart by microseconds a
 * frame. So in compare mode a half advances by ONE FIXED STEP per frame (`nominalMs`, the parent's measured refresh
 * interval) on a synthetic time line (`CompareClock.time`): every half computes the same `dt` from the same numbers,
 * bit for bit, and a frame the machine drops is dropped by both.
 *
 * ⚠️ **Events land on an agreed ABSOLUTE instant, never on a message's arrival** — a message can reach the two halves in
 * different frames. The parent picks an instant MID-WAY between two of its frames (`midFrameInstant`), so a frame
 * instant read a few microseconds apart in the two documents can never fall on different sides of it.
 */

/** The one shared seed (`57.D2`) — a constant, never `base + slot` (both halves must draw the same sequence). */
export const COMPARE_SEED = 0x5757c0de;
/** How far ahead the parent schedules a (re)start: time for both halves to receive the message and the preset. */
export const COMPARE_START_LEAD_MS = 450;
/** How far ahead a pause / resume is scheduled. */
export const COMPARE_PAUSE_LEAD_MS = 120;
/** The synthetic time line's origin — non-zero, because `lastTime === 0` is the engine's "first frame" sentinel. */
export const COMPARE_TIME_ORIGIN = 1000;

export type CompareSlot = 'A' | 'B';

/** Parent → half. */
export type CompareCommand =
  | { type: 'psss-compare-load'; preset: unknown; seed: number; nominalMs: number }
  | { type: 'psss-compare-restart'; startAt: number }
  | { type: 'psss-compare-pause'; at: number }
  | { type: 'psss-compare-resume'; at: number };

/** Half → parent. */
export type CompareReport =
  | { type: 'psss-compare-ready'; slot: CompareSlot }
  /** The preset arrived and is held — the parent sends the start instant only once BOTH halves are armed. */
  | { type: 'psss-compare-armed'; slot: CompareSlot }
  /** The frame instant a start / pause actually landed on — the parent checks the two agree (self-healing). */
  | { type: 'psss-compare-landed'; slot: CompareSlot; event: 'start' | 'pause'; abs: number; time: number }
  | { type: 'psss-compare-key'; key: string }
  | { type: 'psss-compare-click' };

export function isCompareCommand(m: unknown): m is CompareCommand {
  const t = (m as { type?: unknown } | null)?.type;
  return t === 'psss-compare-load' || t === 'psss-compare-restart' || t === 'psss-compare-pause' || t === 'psss-compare-resume';
}

export function isCompareReport(m: unknown): m is CompareReport {
  const t = (m as { type?: unknown } | null)?.type;
  return t === 'psss-compare-ready' || t === 'psss-compare-armed' || t === 'psss-compare-landed'
    || t === 'psss-compare-key' || t === 'psss-compare-click';
}

/** mulberry32 — a small, fast 32-bit PRNG, identical in every document that is given the same seed. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Replace `Math.random` with a seeded stream for the rest of this document's life (compare mode only), and return the
 * re-seed function — called with the shared seed immediately before each (re)start, so whatever a half drew while it
 * booted does not matter.
 */
export function installSeededRandom(seed: number = COMPARE_SEED): (seed: number) => void {
  let next = mulberry32(seed);
  Math.random = () => next();
  return (s: number) => { next = mulberry32(s); };
}

/**
 * An instant `leadMs` ahead, placed MID-WAY between two frames of a clock whose last frame was at `lastFrameAbs` with
 * interval `intervalMs` — so two documents' readings of one frame, a few microseconds apart, never straddle it.
 */
export function midFrameInstant(nowAbs: number, lastFrameAbs: number, intervalMs: number, leadMs: number): number {
  const target = nowAbs + leadMs;
  if (!(intervalMs > 0) || !Number.isFinite(lastFrameAbs)) return target;
  const k = Math.ceil((target - lastFrameAbs) / intervalMs);
  return lastFrameAbs + (k + 0.5) * intervalMs;
}

/** What a half does in one animation frame. */
export interface CompareFrame {
  /** Apply the preset (re-seeding first) BEFORE drawing this frame. */
  readonly start: boolean;
  /** A pause took effect at this frame (the half reports where it landed). */
  readonly pausedNow: boolean;
  /** Draw this frame (false: not started yet, or paused — the canvas keeps its last picture). */
  readonly run: boolean;
  /** The synthetic time to hand the frame body — the previous plus exactly one `nominalMs`. */
  readonly time: number;
}

/**
 * The half's frame clock: events scheduled at absolute instants, applied at the first frame at or after each, and a
 * synthetic time line advancing by exactly one fixed step per running frame. Pure — no DOM, no `performance`.
 */
export class CompareClock {
  private nominal = 16.667;
  private t = COMPARE_TIME_ORIGIN;
  private started = false;
  private paused = false;
  private readonly queue: { kind: 'start' | 'pause' | 'resume'; at: number }[] = [];

  setNominal(ms: number): void {
    if (ms > 0 && Number.isFinite(ms)) this.nominal = ms;
  }

  /** Schedule an event at an absolute instant (events are kept in time order). */
  schedule(kind: 'start' | 'pause' | 'resume', at: number): void {
    this.queue.push({ kind, at });
    this.queue.sort((a, b) => a.at - b.at);
  }

  /** Is the half drawing (started and not paused)? */
  get running(): boolean { return this.started && !this.paused; }
  get isPaused(): boolean { return this.paused; }
  get time(): number { return this.t; }
  get nominalMs(): number { return this.nominal; }

  /** One animation frame at absolute instant `abs`. */
  frame(abs: number): CompareFrame {
    let start = false, paused = false;
    while (this.queue.length > 0 && this.queue[0]!.at <= abs) {
      const e = this.queue.shift()!;
      if (e.kind === 'start') { start = true; this.started = true; this.paused = false; }
      else if (e.kind === 'pause') { if (this.started && !this.paused) { this.paused = true; paused = true; } }
      else this.paused = false;
    }
    if (!this.running) return { start, pausedNow: paused, run: false, time: this.t };
    this.t += this.nominal;
    return { start, pausedNow: paused, run: true, time: this.t };
  }
}
