/**
 * @file Phase 55 — **"Effects follow Speed": the re-timing laws.** Pure: imports nothing, so `checks/speedcheck.mjs` loads it
 * in bare Node.
 *
 * Speed (`overlay.speedFactor`) slows or speeds the FIGURE; everything that accumulates or fades from frame to frame counts
 * FRAMES (the trail, each warp's per-frame displacement, Fluid Feedback's loop, the dye field, Time Warp, the echo). With the
 * switch on, those advance by the animation step `s = speedFactor` per frame (`55.D2`: frame-locked). The laws below are the
 * EXACT re-timing of a per-frame operation applied `s` times:
 *   - a retention `r` (keep this much per frame)      → `r^s`
 *   - a blend weight `a` (mix this much in per frame)  → `1 − (1 − a)^s`
 *   - a displacement `x` (move this far per frame)     → `x · s`        (first order for the multiplicative zoom styles)
 * and the trail's BRIGHTNESS is held by `accumulationRatio` (`55.D20`).
 *
 * ⚠️ **Off is a BRANCH, never a step of 1 (`55.D9`).** Callers keep the pre-55 statement and use these only when the step is
 * non-null; `s = 1` here is the identity mathematically, which is not the same thing as "today" in a loop that compounds it.
 */

/** A per-frame retention applied `s` times. `s = 0` keeps everything (the freeze). */
export function retimeRetention(r: number, s: number): number {
  return Math.pow(Math.max(0, r), Math.max(0, s));
}

/** A per-frame blend weight applied `s` times: `1 − (1 − a)^s`. `s = 0` blends nothing. */
export function retimeBlend(a: number, s: number): number {
  const k = Math.max(0, Math.min(1, a));
  return 1 - Math.pow(1 - k, Math.max(0, s));
}

/**
 * `55.D20` — the exposure compensation for the trail. The figure deposits once per frame; with the retention re-timed to
 * `d^s`, a static point settles at `deposit / (1 − d^s)` instead of `deposit / (1 − d)`, so the image is scaled by
 *   k = (1 − d^s) / (1 − d)
 * before grading. `d = 0` (no trail) gives 1 — nothing accumulates; `d ≥ 1` (no fading) falls back to `s`.
 */
export function accumulationRatio(d: number, s: number): number {
  const dd = Math.max(0, d), ss = Math.max(0, s);
  if (dd >= 1) return ss;
  return (1 - Math.pow(dd, ss)) / (1 - dd);
}
