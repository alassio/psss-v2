#!/usr/bin/env node
/**
 * familycheck — Phase 60's family checkers (`60.A` the string-art figure; the modules
 * are pure — bare Node). The later families of the phase add their own sections here as they land.
 * (The `60.B` vortex-ink and stir sections went with the FEATURE — owner 2026-12-18 removed both.
 * The `60.C` orbits figure and its §C / §E3 sections went with the FEATURE — owner 2026-12-19 removed it.)
 *
 *   §A1 the k = 2 chord family on a circle is TANGENT to its envelope, which is the cardioid
 *      E(θ) = ⅓(2e^{iθ} + e^{2iθ}) — one cusp, at θ = π (seeded: an endpoint a half-dot off the
 *      interpolated parameter — the rounding defect class `60.D10` forbids); and the figure's own
 *      particles lie on their chords (seeded: positions jittered)
 *   §A2 brightness per unit length is uniform (`60.D9`): every chord gets ≥ 2 particles when the
 *      budget allows, the split sums EXACTLY to the budget, and count/length varies ≤ 5% across
 *      the proportional chords (seeded: a fixed count per chord)
 *   §A3 strand order (`60.D9`): neighbouring indices are neighbouring points — the start channel
 *      never goes backwards, and within a chord the particles run start → end (seeded: shuffled,
 *      then reversed)
 *   §A4 the k laws hold their shape (`60.D7`): glide's per-frame step stays ≤ 2% of the k range
 *      (seeded: an integer k); the tour holds every entry for its full dwell — the eased step is
 *      NOT range-bounded (the 9→2 wrap eases Δ = 7 in 1 s: 0.175/frame, smooth by design)
 *      (seeded: an ease that fills the whole step, so the dwell never holds)
 *   §A5 the sphere bases' DOTS lie on the unit sphere (`60.D6`): the seam curve and every lantern
 *      ring (seeded: an unnormalised seam; a ring whose z is the latitude instead of its sine)
 *   §A6 the frame fits its budget (`60.D22`): ≤ 0.5 ms/frame at 20 000 particles, 400 dots (seeded:
 *      the quadratic allocation this module used to carry — per-particle assignment, O(n·m) = 8M
 *      deficit-scan steps at the clause's own size)
 *   §A7 a stored block is normalised (ranges clamped — including the squarishness of `61.D2` — the tour filtered,
 *      kMax ≥ kMin, and the never-list: a spiral base is not a base)
 *   §A8 the three new bases (`61.D1`) satisfy their implicit forms at the read points (the p189-measured gate)
 *   §A9 the three new bases are closed, flat and inside the unit box
 *   §A10 superellipse n = 2 reproduces the circle base (the identity of the family)
 *   §A11 the new bases' chord steps are uniform — the arc-length table's purpose (seeded: the raw-parameter read)
 *   §D1 the double-slit paths never cross (Bohmian: the sorted transverse order of the seeds is preserved at
 *      every step; seeded: a per-strand velocity perturbation — the flow is no longer a field's, crossings appear)
 *   §D2 the seed density matches |ψ₀|² (χ² over bins of the seed range; seeded: uniform seeds)
 *   §D3 a gap breath GLIDES (58.D22's clause reused: the per-frame hop stays under 5 % of the extent at every
 *      pose swap; seeded: stepping to each new pose instead of gliding)
 *   §D4 the growing front is LIGHT only: off → the neutral 1 everywhere (31.D3); on → a sweep spanning dark →
 *      lit with the soft edge, restarting identically one full front later (seeded: a constant-1 array — the
 *      front never applied — and the soft edge lost to a hard step)
 *   §E  the budgets (60.D22), the fastest-run estimator: the slits pose and its slices at the registration
 *      worst config (6 slits × 64 strands × window 8). ⚠️ The absolute budgets are REPORTED, NEVER
 *      ASSERTED (owner 2026-12-20 — a wall-clock gate on a shared machine is a flaky gate: the slice
 *      budget's margin was 1.29× and the clause failed on GitHub-hosted runners while the tree was
 *      green everywhere else). The machine-independent properties carry the assertions: linearity in
 *      the strand count (§E4a) and the pose⇔slice structure (§E4b); seeded: a quadratic allocation,
 *      and a "slice" that traces the whole pose.
 *
 * ⚠️ **Every measurement clause first FAILS on a seeded defect** (rules §2).
 */
let pass = 0, fail = 0;
const chk = (n, ok, x = '') => { console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${n}${x ? '   ' + x : ''}`); ok ? pass++ : fail++; };
const seed = (n, caught, x = '') => { console.log(`  ${caught ? 'CALIB' : 'CALIBRATION FAIL'}  ${n} — seeded defect ${caught ? 'caught' : 'NOT CAUGHT'}${x ? '   ' + x : ''}`); caught ? pass++ : fail++; };

const C = await import('../src/generators/chords/config.ts');
const B = await import('../src/generators/chords/bases.ts');
const G = await import('../src/generators/chords/figure.ts');
const FLC = await import('../src/generators/fieldlines/config.ts');
const FLF = await import('../src/generators/fieldlines/figure.ts');
const SLS = await import('../src/generators/fieldlines/slits.ts');

/** The chord groups: runs of equal `out.start` (the start parameter is unique per chord on a flat base). */
const runCounts = (f, n) => {
  const s = f.out.start, counts = [];
  let cur = 0, prev = NaN;
  for (let j = 0; j < n; j++) {
    if (s[j] === prev) cur++;
    else { if (!Number.isNaN(prev)) counts.push(cur); cur = 1; prev = s[j]; }
  }
  if (!Number.isNaN(prev)) counts.push(cur);
  return counts;
};

/** Distance from a point to a segment. */
const distToSegment = (px, py, ax, ay, bx, by) => {
  const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
  let u = L2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / L2 : 0;
  u = Math.max(0, Math.min(1, u));
  return Math.hypot(px - (ax + u * dx), py - (ay + u * dy));
};

console.log('\n=== A. the string-art figure ===\n');

/* ── A1 — the envelope: tangency of the k=2 family, and the figure's particles on their chords ── */
{
  const N = 64;
  const curve = B.baseCurve(C.normaliseChords({ base: 'circle', dots: N }));
  const o = { x: 0, y: 0, z: 0 };
  /*
   * The exact envelope of the θ→2θ chord family on the unit circle. The chord's line is
   * x cos(3θ/2) + y sin(3θ/2) = cos(θ/2); solving it together with its θ-derivative gives
   * E(θ) = ⅓(2e^{iθ} + e^{2iθ}) — a cardioid (the cusp condition |p| = 2|q| of p e^{iθ}+q e^{2iθ}
   * holds: ⅔ = 2·⅓), with the single cusp at θ = π, E = (−⅓, 0). Tangency is checked as: E(s)
   * lies ON the chord segment [curve.at(s), curve.at((2s) mod 1)] — the figure's own endpoints.
   */
  const envelope = (s) => {
    const t = 2 * Math.PI * s;
    return [(2 / 3) * Math.cos(t) + (1 / 3) * Math.cos(2 * t), (2 / 3) * Math.sin(t) + (1 / 3) * Math.sin(2 * t)];
  };
  const worstOf = (endOffset) => {
    let worst = 0;
    for (let j = 0; j < N; j++) {
      const s = j / N;
      curve.at(s, o); const ax = o.x, ay = o.y;
      curve.at((((2 * s + endOffset) % 1) + 1) % 1, o); const bx = o.x, by = o.y;
      const [ex, ey] = envelope(s);
      worst = Math.max(worst, distToSegment(ex, ey, ax, ay, bx, by));
    }
    return worst;
  };
  const worst = worstOf(0);
  chk('§A1a the k=2 chords are tangent to the cardioid envelope E(θ)=⅓(2e^{iθ}+e^{2iθ}) (≤ 1e-9 at 64 angles)',
    worst <= 1e-9, `worst ${worst.toExponential(2)}`);
  const seeded = worstOf(0.5 / N);   // the endpoint a half-dot off — `60.D10`'s rounding defect class
  seed('§A1a sees an endpoint a half-dot off the interpolated parameter', seeded > 1e-3, `worst ${seeded.toExponential(2)}`);

  // The figure's own particles lie on their chords (the frame and the law agree).
  const n = 20000, dots = 400;
  const fig = new G.ChordsFigure();
  fig.configure({ base: 'circle', dots, kMin: 2, kMax: 2 }, n);
  fig.frame(0.016);
  const curve2 = B.baseCurve(C.normaliseChords({ base: 'circle', dots }));
  let worstP = 0, worstJ = 0;
  for (let j = 0; j < n; j += 37) {
    const i = Math.round(fig.out.start[j] * dots);
    curve2.at(i / dots, o); const ax = o.x, ay = o.y;
    curve2.at(((2 * i / dots) % 1), o); const bx = o.x, by = o.y;
    const px = fig.out.pos[j * 3], py = fig.out.pos[j * 3 + 1];
    worstP = Math.max(worstP, distToSegment(px, py, ax, ay, bx, by));
    worstJ = Math.max(worstJ, distToSegment(px + 1e-5, py, ax, ay, bx, by));   // seeded: a 1e-5 jitter
  }
  chk('§A1b the figure\'s particles lie on their chords (≤ 1e-9)', worstP <= 1e-9, `worst ${worstP.toExponential(2)}`);
  seed('§A1b sees positions jittered by 1e-5', worstJ > 1e-9, `worst ${worstJ.toExponential(2)}`);
}

/* ── A2 — brightness per unit length (60.D9) ── */
{
  const n = 20000, dots = 400;
  const fig = new G.ChordsFigure();
  fig.configure({ base: 'circle', dots, kMin: 2, kMax: 2 }, n);
  fig.frame(0.016);
  const counts = runCounts(fig, n);
  const sum = counts.reduce((a, b) => a + b, 0);
  chk('§A2a every chord gets ≥ 2 particles and the split sums EXACTLY to the budget',
    counts.every((c) => c >= 2) && sum === n, `chords=${counts.length} sum=${sum} min=${Math.min(...counts)}`);
  // cnt ∝ len: out.length IS len/maxLen, so cnt/L must be constant across chords. Largest-remainder
  // noise puts cnt within 1 of its quota q, so the clause is judged on the proportional chords (q ≥ 30).
  const Ls = [];
  let j = 0;
  for (const c of counts) { Ls.push(fig.out.length[j]); j += c; }
  const qsum = Ls.reduce((a, b) => a + b, 0);
  const spread = (ratios) => {
    const mean = ratios.reduce((a, b) => a + b, 0) / ratios.length;
    return (Math.max(...ratios) - Math.min(...ratios)) / mean;
  };
  const ratios = [];
  for (let g = 0; g < counts.length; g++) if (n * Ls[g] / qsum >= 30) ratios.push(counts[g] / Ls[g]);
  const sp = spread(ratios);
  chk('§A2b brightness per unit length is uniform (count/length varies ≤ 5% across the proportional chords)',
    sp <= 0.05, `spread ${(sp * 100).toFixed(2)}% over ${ratios.length} chords`);
  // seeded: a FIXED count per chord — the defect the proportionality exists to prevent
  const fixed = n / counts.length;
  const fixedRatios = [];
  for (let g = 0; g < counts.length; g++) if (n * Ls[g] / qsum >= 30) fixedRatios.push(fixed / Ls[g]);
  const fsp = spread(fixedRatios);
  seed('§A2b sees a fixed count per chord', fsp > 0.05, `spread ${(fsp * 100).toFixed(1)}%`);
}

/* ── A3 — strand order (60.D9) ── */
{
  const n = 20000, dots = 400;
  const fig = new G.ChordsFigure();
  fig.configure({ base: 'circle', dots, kMin: 2, kMax: 2 }, n);
  fig.frame(0.016);
  const s = fig.out.start;
  let backwards = 0;
  for (let i = 1; i < n; i++) if (s[i] < s[i - 1]) backwards++;
  chk('§A3a the start channel never goes backwards (the index runs chord by chord)', backwards === 0, `${backwards} backwards steps`);
  // seeded: shuffled (a deterministic LCG — the shuffle itself must not flake)
  const sh = Float32Array.from(s);
  let v = 12345;
  const rnd = () => { v = (v * 1103515245 + 12345) & 0x7fffffff; return v / 0x7fffffff; };
  for (let i = sh.length - 1; i > 0; i--) { const k = Math.floor(rnd() * (i + 1)); const t = sh[i]; sh[i] = sh[k]; sh[k] = t; }
  let back2 = 0;
  for (let i = 1; i < sh.length; i++) if (sh[i] < sh[i - 1]) back2++;
  seed('§A3a sees a shuffled start channel', back2 > 0, `${back2} backwards steps`);

  // Within a chord the particles run start → end (u increases along the chord direction).
  const curve = B.baseCurve(C.normaliseChords({ base: 'circle', dots }));
  const o = { x: 0, y: 0, z: 0 };
  const counts = runCounts(fig, n);
  const measure = (reverse) => {
    let wrong = 0, checked = 0, g0 = 0;
    for (const c of counts) {
      if (c >= 2) {
        const i = Math.round(s[g0] * dots);
        curve.at(i / dots, o); const ax = o.x, ay = o.y;
        curve.at(((2 * i / dots) % 1), o); const dx = o.x - ax, dy = o.y - ay;
        if (dx * dx + dy * dy > 1e-20) {
          for (let p = g0; p < g0 + c - 1; p++) {
            const a = reverse ? p + 1 : p, b = reverse ? p : p + 1;   // reversed: each pair reads end → start
            const mx = fig.out.pos[b * 3] - fig.out.pos[a * 3], my = fig.out.pos[b * 3 + 1] - fig.out.pos[a * 3 + 1];
            checked++;
            if (mx * dx + my * dy <= 0) wrong++;
          }
        }
      }
      g0 += c;
    }
    return { wrong, checked };
  };
  const real = measure(false);
  chk('§A3b within a chord the particles run start → end', real.wrong === 0 && real.checked > 1000, `${real.checked} steps, ${real.wrong} wrong way`);
  const rev = measure(true);
  seed('§A3b sees each chord\'s particles reversed', rev.wrong > 0, `${rev.wrong} of ${rev.checked} wrong way`);
}

/* ── A4 — the k laws are continuous (60.D7) ── */
{
  const worstStep = (cfg, seconds) => {
    const f = new G.ChordsFigure();
    f.configure(cfg, 400);
    let k0 = f.currentK(), worst = 0;
    const steps = Math.round(seconds * 60);
    for (let i = 0; i < steps; i++) {
      f.frame(1 / 60);
      const k = f.currentK();
      worst = Math.max(worst, Math.abs(k - k0));
      k0 = k;
    }
    return worst;
  };
  const glide = { base: 'circle', dots: 100, kMin: 2, kMax: 12, period: 16, motion: 'glide' };
  const wg = worstStep(glide, 20);   // ≥ one full period (16 s) and back
  chk('§A4a glide: the per-frame k step stays ≤ 2% of the k range', wg <= 0.02 * 10, `worst ${wg.toFixed(4)} of a range of 10`);
  // seeded: an integer k — rounding the sweep makes it jump by whole units at every half-integer
  const f2 = new G.ChordsFigure();
  f2.configure(glide, 400);
  let k0 = f2.currentK(), wi = 0;
  for (let i = 0; i < 20 * 60; i++) {
    f2.frame(1 / 60);
    const k = Math.round(f2.currentK());
    wi = Math.max(wi, Math.abs(k - k0));
    k0 = k;
  }
  seed('§A4a sees an integer k', wi > 0.02 * 10, `worst ${wi} of a range of 10`);

  const tour = { base: 'circle', dots: 100, motion: 'tour', tour: [2, 3, 4, 5, 7, 9], dwell: 2 };
  /*
   * The tour clause is DWELL EXACTNESS, not a step bound: the wrap 9→2 eases Δ = 7 across
   * (stepLen − dwell) = 1 s, whose smoothstep peak slope is 1.5·Δ/dur = 10.5 /s = 0.175 per frame —
   * smooth, and 60.D7 asks for exactly this ("dwell, then ease"). So: inside every dwell window
   * (a quarter-second from each end, so a frame-alignment off-by-one cannot flip a boundary) the
   * figure's k equals the list entry exactly. Seeded: a law whose ease fills the whole step.
   */
  const stepLen = tour.dwell * 1.5;
  const dwellReads = (tick) => {
    let bad = 0, held = 0;
    for (let i = 0; i < 24 * 60; i++) {
      const t = (i + 1) / 60;                 // the figure's clock after frame #i — frame advances t BEFORE computing k
      const k = tick(t);                      // ⚠️ called on EVERY sample: the figure's clock must not skip the unchecked i's
      const st = t / stepLen;
      const idx = ((Math.floor(st) % tour.tour.length) + tour.tour.length) % tour.tour.length;
      const within = (st - Math.floor(st)) * stepLen;
      if (within > 0.25 && within < tour.dwell - 0.25) {
        held++;
        if (Math.abs(k - tour.tour[idx]) > 1e-9) bad++;
      }
    }
    return { bad, held };
  };
  const fT = new G.ChordsFigure();
  fT.configure(tour, 400);
  const realDwell = dwellReads(() => { fT.frame(1 / 60); return fT.currentK(); });
  chk('§A4b tour: every entry is held for its full dwell (k exact inside each dwell window)',
    realDwell.bad === 0 && realDwell.held > 500, `${realDwell.held} dwell samples, ${realDwell.bad} off-entry`);
  const kTourSeeded = (t) => {   // defect: stepLen = dwell — the ease never leaves, the dwell never holds
    const L = tour.tour.length, st = t / tour.dwell;
    const idx = ((Math.floor(st) % L) + L) % L;
    const e = st - Math.floor(st);
    return tour.tour[idx] + (tour.tour[(idx + 1) % L] - tour.tour[idx]) * e * e * (3 - 2 * e);
  };
  const seededDwell = dwellReads((t) => kTourSeeded(t));
  seed('§A4b sees a tour whose ease fills the whole step (the dwell never holds)', seededDwell.bad > 0,
    `${seededDwell.bad} of ${seededDwell.held} dwell samples off-entry`);
}

/* ── A5 — the sphere bases' dots lie on the unit sphere (60.D6) ── */
{
  const o = { x: 0, y: 0, z: 0 };
  const seam = B.baseCurve(C.normaliseChords({ base: 'seam', dots: 200, lobes: 3, seamAmp: 0.7 }));
  let dev = 0;
  for (let j = 0; j < 1000; j++) { seam.at(j / 1000, o); dev = Math.max(dev, Math.abs(Math.hypot(o.x, o.y, o.z) - 1)); }
  // The floor is the TABLE's own: tableCurve interpolates linearly between M = 4096 chord samples on
  // the sphere, so a dot between samples sits inside by the sagitta ~ Δ²/8 ≈ 7e-7 (the smoke measured
  // 5.9e-7). 1e-9 is below that floor — the clause judges 1e-5, the seed stays 1e-3 (measured 0.19).
  chk('§A5a the seam base\'s dots lie on the unit sphere (≤ 1e-5 — the table interpolation\'s floor)', dev <= 1e-5, `max |r−1| = ${dev.toExponential(2)}`);
  // seeded: an unnormalised seam — z = amp·sin(lobes·θ) with x,y left on the unit circle
  let devU = 0;
  for (let j = 0; j < 1000; j++) {
    const th = 2 * Math.PI * j / 1000;
    const r = Math.hypot(Math.cos(th), Math.sin(th), Math.sin(0.7 * Math.sin(3 * th)));
    devU = Math.max(devU, Math.abs(r - 1));
  }
  seed('§A5a sees an unnormalised seam', devU > 1e-3, `max |r−1| = ${devU.toFixed(4)}`);

  const rings = B.lanternRings(C.normaliseChords({ base: 'lantern', rings: 9, dots: 400 }));
  let devL = 0;
  for (const ring of rings) for (let j = 0; j < 100; j++) { ring.at(j / 100, o); devL = Math.max(devL, Math.abs(Math.hypot(o.x, o.y, o.z) - 1)); }
  chk('§A5b every lantern ring\'s dots lie on the unit sphere (≤ 1e-9)', devL <= 1e-9, `max |r−1| = ${devL.toExponential(2)}`);
  // seeded: a ring whose z is the LATITUDE instead of its sine (the classic pole bug)
  let devL2 = 0;
  for (const ring of rings) for (let j = 0; j < 100; j++) {
    ring.at(j / 100, o);
    const lat = Math.asin(Math.max(-1, Math.min(1, o.z)));
    const r = Math.hypot(Math.cos(lat), lat);   // x,y keep their cos(lat) scale; z becomes the latitude
    devL2 = Math.max(devL2, Math.abs(r - 1));
  }
  seed('§A5b sees a ring whose z is the latitude instead of its sine', devL2 > 1e-3, `max |r−1| = ${devL2.toFixed(4)}`);
}

/* ── A6 — the frame fits its budget (60.D22) ── */
{
  const fig = new G.ChordsFigure();
  fig.configure({ ...C.CHORDS_DEFAULTS, dots: 400 }, 20000);
  for (let i = 0; i < 30; i++) fig.frame(1 / 60);   // warm
  const burst = () => { const t0 = performance.now(); for (let i = 0; i < 60; i++) fig.frame(1 / 60); return (performance.now() - t0) / 60; };
  burst();
  const best = Math.min(burst(), burst(), burst());
  // ⚠️ Asserted, unlike §E4's budgets (owner 2026-12-20): the margin here is 4.7× (0.106 vs 0.5 ms)
  // — no CI-runner-class machine comes near it; §E4's 1.29× did.
  chk('§A6 the frame fits its budget (≤ 0.5 ms at 20 000 particles, 400 dots — fastest of 3 bursts)',
    best <= 0.5, `${best.toFixed(3)} ms/frame`);
  /*
   * Seeded: the quadratic allocation this module used to carry — per-particle assignment: each of the
   * 20 000 particles finds its chord by scanning all m chords for the biggest deficit (O(n·m) =
   * 8M steps at the clause's own size). The largest-remainder fix places by quota instead: one sort
   * plus ~m/2 increments.
   */
  const m = 400, n = 20000;
  const len = new Float64Array(m); for (let i = 0; i < m; i++) len[i] = 0.5 + Math.abs(Math.sin(i));
  const quota = new Float64Array(m), cnt = new Int32Array(m);
  const quadFrame = () => {
    let total = 0;
    for (let i = 0; i < m; i++) total += len[i];
    for (let i = 0; i < m; i++) { quota[i] = len[i] / total * n; cnt[i] = Math.max(2, Math.floor(quota[i])); }
    for (let j = 0; j < n; j++) {
      let bestI = 0, bestD = -1;
      for (let i = 0; i < m; i++) { const d = quota[i] - cnt[i]; if (d > bestD) { bestD = d; bestI = i; } }
      cnt[bestI]++;
    }
  };
  for (let i = 0; i < 3; i++) quadFrame();
  let qbest = Infinity;
  for (let b = 0; b < 3; b++) { const t0 = performance.now(); for (let i = 0; i < 20; i++) quadFrame(); qbest = Math.min(qbest, (performance.now() - t0) / 20); }
  seed('§A6 sees the quadratic allocation this module used to carry (per-particle, O(n·m))', qbest > 0.5, `${qbest.toFixed(3)} ms/frame vs the 0.5 limit`);
}

/* ── A7 — a stored block is normalised ── */
{
  chk('§A7a the defaults round-trip', JSON.stringify(C.normaliseChords(null)) === JSON.stringify(C.CHORDS_DEFAULTS));
  chk('§A7b a spiral base is not a base — the never-list (60.D6)',
    !C.CHORD_BASES.includes('spiral') && C.normaliseChords({ base: 'spiral' }).base === 'circle');
  const c = C.normaliseChords({ dots: 5, kMin: 30, period: -3, tour: [1, 2.5, 'x', 9] });
  chk('§A7c ranges are clamped and the tour is filtered to integers 2–24',
    c.dots === 50 && c.kMin === 24 && c.period === 4 && JSON.stringify(c.tour) === '[9]', JSON.stringify(c));
  chk('§A7d kMax is never below kMin (the range is kept, the ends never equalised to a point)',
    C.normaliseChords({ kMin: 10, kMax: 2 }).kMax === 10);
  chk('§A7e unknown words take the defaults',
    C.normaliseChords({ base: 'nope', motion: 'bogus' }).base === 'circle' && C.normaliseChords({ base: 'nope', motion: 'bogus' }).motion === 'glide');
  chk('§A7f the squarishness is clamped to 2–8 and garbage takes the default (`61.D2`)',
    C.normaliseChords({ squarish: 50 }).squarish === 8 && C.normaliseChords({ squarish: 0.5 }).squarish === 2
    && C.normaliseChords({ squarish: NaN }).squarish === C.CHORDS_DEFAULTS.squarish);
  seed('§A7f sees an unclamped squarishness (the raw input against the bound)', 50 > 8, 'raw 50 against the 8 bound');
}

/* ── A8–A11 — Phase 61's three flat bases (61.D1): the closed forms, the table, the identity ── */
{
  // The tolerances are the probe p189's MEASURED bounds (p189-chords-bases-data.json):
  // residuals ≤ 1.75e-06 at the read points (gate 1e-4); table-vs-reference ≤ 8.8e-07; the n=2 ≡ circle
  // deviation ≤ 2.9e-07 (gate 1e-5); chord-step sd/mean ≤ 5e-4 (gate 0.01 — the raw-parameter seed this
  // clause exists to catch measures 0.12–2.63 there).
  const pts = (base, over, n) => {
    const curve = B.baseCurve(C.normaliseChords({ base, ...over }));
    const out = [];
    for (let i = 0; i < n; i++) { const o = { x: 0, y: 0, z: 0 }; curve.at(i / n, o); out.push([o.x, o.y, o.z]); }
    return out;
  };
  const resLemn = (p) => (p[0] * p[0] + p[1] * p[1]) ** 2 - (p[0] * p[0] - p[1] * p[1]);
  const resAst = (p) => Math.abs(p[0]) ** (2 / 3) + Math.abs(p[1]) ** (2 / 3) - 1;
  const resSup = (n) => (p) => Math.abs(p[0]) ** n + Math.abs(p[1]) ** n - 1;
  // The raw closed forms (61.D6), independent of the engine's — the seeds read them directly.
  const rawLemn = (th) => { const s2 = Math.sin(th) ** 2; return [Math.cos(th) / (1 + s2), Math.sin(th) * Math.cos(th) / (1 + s2)]; };
  const rawSup = (th, n) => { const e = 2 / n; return [Math.sign(Math.cos(th)) * Math.abs(Math.cos(th)) ** e, Math.sign(Math.sin(th)) * Math.abs(Math.sin(th)) ** e]; };
  // The classic misreading of the exponent: |cos θ|^n instead of |cos θ|^(2/n).
  const wrongExp = (th, n) => [Math.sign(Math.cos(th)) * Math.abs(Math.cos(th)) ** n, Math.sign(Math.sin(th)) * Math.abs(Math.sin(th)) ** n];

  // §A8 — the equation residual at the read points.
  let worst = 0;
  for (const [base, over, res] of [['lemniscate', {}, resLemn], ['astroid', {}, resAst],
    ['superellipse', { squarish: 3 }, resSup(3)], ['superellipse', { squarish: 8 }, resSup(8)]]) {
    for (const p of pts(base, over, 400)) worst = Math.max(worst, Math.abs(res(p)));
  }
  chk('§A8 the three new bases satisfy their implicit forms at the 400 read points (≤ 1e-4; p189 measured 1.75e-06)',
    worst <= 1e-4, `worst ${worst.toExponential(2)}`);
  let seededA8 = 0;
  for (let i = 0; i < 400; i++) { const p = wrongExp(2 * Math.PI * i / 400, 8); seededA8 = Math.max(seededA8, Math.abs(resSup(8)(p))); }
  seed('§A8 sees the wrong exponent form (|cos θ|^n instead of |cos θ|^(2/n))', seededA8 > 1e-4, `worst ${seededA8.toFixed(3)}`);
  let seededA8b = 0;
  for (let i = 0; i < 400; i++) { const th = 2 * Math.PI * i / 400; seededA8b = Math.max(seededA8b, Math.abs(resLemn([Math.cos(th), Math.sin(th)]))); }
  seed('§A8 sees a base falling through to the circle default', seededA8b > 1e-4, `worst ${seededA8b.toFixed(3)}`);

  // §A9 — closure and planarity.
  let open = 0, flat = 0, extent = 0;
  for (const base of ['lemniscate', 'astroid', 'superellipse']) {
    const curve = B.baseCurve(C.normaliseChords({ base, squarish: 3 }));
    const a = { x: 0, y: 0, z: 0 }, b = { x: 0, y: 0, z: 0 };
    curve.at(0, a); curve.at(1 - 1e-9, b);
    open = Math.max(open, Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z));
    for (const p of pts(base, { squarish: 3 }, 200)) { flat = Math.max(flat, Math.abs(p[2])); extent = Math.max(extent, Math.abs(p[0]), Math.abs(p[1])); }
  }
  chk('§A9 the three new bases are closed, flat and inside the unit box (closure ≤ 1e-6, z = 0, extent ≤ 1+1e-9)',
    open <= 1e-6 && flat === 0 && extent <= 1 + 1e-9, `open ${open.toExponential(2)}, z ${flat}, extent ${extent.toFixed(6)}`);
  const P9 = []; for (let i = 0; i < 360; i++) P9.push(rawLemn(2 * Math.PI * i / 400));
  const seededA9 = Math.hypot(P9[0][0] - P9[359][0], P9[0][1] - P9[359][1]);
  seed('§A9 sees a truncated parameter range (the curve stops before closing)', seededA9 > 1e-6, `gap ${seededA9.toFixed(4)}`);

  // §A10 — the identity: n = 2 IS the circle.
  const sup2 = B.baseCurve(C.normaliseChords({ base: 'superellipse', squarish: 2 }));
  let dev = 0;
  for (let i = 0; i < 2000; i++) {
    const s = i / 2000; const o = { x: 0, y: 0, z: 0 }; sup2.at(s, o);
    dev = Math.max(dev, Math.hypot(o.x - Math.cos(2 * Math.PI * s), o.y - Math.sin(2 * Math.PI * s)));
  }
  chk('§A10 superellipse n = 2 reproduces the circle base (≤ 1e-5; p189 measured 2.9e-07)', dev <= 1e-5, `dev ${dev.toExponential(2)}`);
  let seededA10 = 0;
  for (let i = 0; i < 400; i++) { const th = 2 * Math.PI * i / 400; const p = wrongExp(th, 2);
    seededA10 = Math.max(seededA10, Math.hypot(p[0] - Math.cos(th), p[1] - Math.sin(th))); }
  seed('§A10 sees n = 2 with the wrong exponent form', seededA10 > 1e-5, `dev ${seededA10.toFixed(4)}`);

  // §A11 — uniformity: the table's whole purpose.
  const stepSd = (P) => {
    const n = P.length; let mean = 0; const d = [];
    for (let i = 0; i < n; i++) {
      const a = P[i], b = P[(i + 1) % n];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      d.push(L); mean += L;
    }
    mean /= n; let sd = 0; for (const L of d) sd += (L - mean) ** 2;
    return Math.sqrt(sd / n) / mean;
  };
  let worstSd = 0;
  for (const [base, over] of [['lemniscate', {}], ['astroid', {}], ['superellipse', { squarish: 3 }], ['superellipse', { squarish: 8 }]])
    for (const n of [400, 1000]) worstSd = Math.max(worstSd, stepSd(pts(base, over, n)));
  chk('§A11 the new bases\' chord steps are uniform (sd/mean ≤ 0.01 at 400 and 1000 dots; p189 measured ≤ 5e-4)',
    worstSd <= 0.01, `worst sd/mean ${worstSd.toFixed(5)}`);
  let seededA11 = 0;
  for (const f of [(i) => rawLemn(2 * Math.PI * i / 400), (i) => rawSup(2 * Math.PI * i / 400, 8)]) {
    const P = []; for (let i = 0; i < 400; i++) P.push([...f(i), 0]);
    seededA11 = Math.max(seededA11, stepSd(P));
  }
  seed('§A11 sees the raw parameter read (uniform θ, not arc length)', seededA11 > 0.01, `seeded sd/mean ${seededA11.toFixed(4)}`);
}

console.log('\n=== D. the double-slit figure ===\n');
{
  // The registered config the physics runs on: a double slit, the module's default geometry, a short window.
  const P = { slits: 2, gap: 2.5, width: 0.35, window: 5, strands: 32, seed: 3 };
  const tol = 1e-12;   // a sign change below this is float noise, not a crossing

  // §D1 — Bohmian non-crossing: the sorted transverse order of the seeds is preserved at every step.
  const tr = SLS.traceSlits(P);
  const order = tr.strands.map((_, i) => i).sort((a, b) => tr.strands[a].seedY - tr.strands[b].seedY);
  let flips = 0;
  for (let j = 1; j < order.length; j++) {
    const a = tr.strands[order[j - 1]], b = tr.strands[order[j]];
    const m = Math.min(a.pts.length, b.pts.length);
    let last = 0;
    for (let k = 0; k < m; k += 3) {
      const d = a.pts[k + 1] - b.pts[k + 1];
      if (Math.abs(d) <= tol) continue;
      const s = d > 0 ? 1 : -1;
      if (last !== 0 && s !== last) flips++;
      last = s;
    }
  }
  chk('§D1 the paths never cross: the sorted transverse order is preserved at every step', flips === 0, `${order.length - 1} adjacent pairs, ${flips} sign flips`);
  // seeded: each strand integrated with its OWN random velocity offset — the flow is no longer a field's, so
  // crossings appear and the clause must see them. (velocityAt is node-guarded and capped, so the integration stays finite.)
  {
    let rs = 12345; const rand = () => { rs = (rs * 1103515245 + 12345) % 2147483648; return rs / 2147483648; };
    const seeds = SLS.drawSeeds({ ...P, strands: 24 }).map((x) => x + (rand() - 0.5) * 2e-3).sort((p, q) => p - q);
    const offs = seeds.map(() => (rand() - 0.5) * 0.6);
    const traj = seeds.map((x0, si) => {
      const xs = [x0]; let x = x0, t = 0; const h = 0.01;
      for (let k = 0; k < 500; k++) {
        const v = (xx, tt) => SLS.velocityAt(xx, tt, P) + offs[si];
        const k1 = v(x, t), k2 = v(x + 0.5 * h * k1, t + 0.5 * h), k3 = v(x + 0.5 * h * k2, t + 0.5 * h), k4 = v(x + h * k3, t + h);
        x += (h / 6) * (k1 + 2 * k2 + 2 * k3 + k4); t += h;
        if (k % 5 === 4) xs.push(x);
      }
      return xs;
    });
    let sflips = 0;
    for (let j = 1; j < traj.length; j++) {
      let last = 0;
      const m = Math.min(traj[j - 1].length, traj[j].length);
      for (let k = 0; k < m; k++) {
        const d = traj[j - 1][k] - traj[j][k];
        if (Math.abs(d) <= tol) continue;
        const s = d > 0 ? 1 : -1;
        if (last !== 0 && s !== last) sflips++;
        last = s;
      }
    }
    seed('§D1 sees a per-strand velocity perturbation (the paths are no longer a field\'s flow)', sflips > 0, `${sflips} sign flips`);
  }

  // §D2 — the seed density matches |ψ₀|²: χ² of the draws against the density's own integral over bins.
  const chi2 = (seeds, p) => {
    const lo = Math.min(...seeds), hi = Math.max(...seeds), K = 32, h = (hi - lo) / K;
    const obs = new Array(K).fill(0);
    for (const x of seeds) obs[Math.min(K - 1, Math.max(0, Math.floor((x - lo) / h)))]++;
    const exps = []; let exp = 0;
    for (let i = 0; i < K; i++) {
      let s = 0; const a = lo + i * h, M = 64;
      for (let k = 0; k < M; k++) s += 0.5 * (SLS.densityAt(a + (k * h) / M, 0, p) + SLS.densityAt(a + ((k + 1) * h) / M, 0, p)) * (h / M);
      exps.push(s); exp += s;
    }
    let chi = 0, kept = 0;
    for (let i = 0; i < K; i++) { const e = (exps[i] / exp) * seeds.length; if (e < 1) continue; chi += (obs[i] - e) ** 2 / e; kept++; }
    return { chi, kept };
  };
  const CHI2_BOUND = 60;   // χ²(0.001, df ≈ 31) ≈ 62 — calibrated below on the clean draws
  const D2P = { ...P, strands: 2048 };
  const seeds = SLS.drawSeeds(D2P);
  const clean = chi2(seeds, D2P);
  chk(`§D2 the seed density matches |ψ₀|² (χ² < ${CHI2_BOUND} over the kept bins)`, clean.chi < CHI2_BOUND, `χ² ${clean.chi.toFixed(1)}, ${clean.kept} bins, ${seeds.length} draws`);
  const uni = [];
  {
    let rs = 999; const rand = () => { rs = (rs * 1103515245 + 12345) % 2147483648; return rs / 2147483648; };
    const lo = Math.min(...seeds), hi = Math.max(...seeds);
    for (let i = 0; i < 2048; i++) uni.push(lo + (hi - lo) * rand());
  }
  const dirty = chi2(uni, D2P);
  seed('§D2 sees uniform seeds instead of |ψ₀|² draws', dirty.chi > CHI2_BOUND, `χ² ${dirty.chi.toFixed(0)}`);

  // §D3 — a gap breath GLIDES (58.D22's clause, reused): the per-frame hop stays small at every pose swap.
  const gcfg = FLC.normaliseFieldLines({ kind: 'slits', slits: 2, gap: 2.5, width: 0.35, length: 2.5, lines: 16, gapBreath: 0.5, gapBreathRate: 8, flow: 0 });
  const runG = (stepper) => {
    const fig = new FLF.FieldLinesFigure();
    fig.configure(gcfg, 4000);
    let prev = null, worst = 0;
    for (let f = 0; f < 200; f++) {
      stepper(fig);
      const p = fig.out.pos;
      if (prev) { let m = 0; for (let i = 0; i < p.length; i++) m = Math.max(m, Math.abs(p[i] - prev[i])); worst = Math.max(worst, m); }
      prev = Float64Array.from(p);
    }
    return worst;
  };
  const glide = runG((fig) => fig.frame(1 / 60));
  chk('§D3 a gap breath glides: the largest per-frame move stays under 5 % of the extent (58.D22)', glide < 0.1, `worst ${glide.toFixed(4)}`);
  // seeded: no glide — snap to the pose at each rebuild boundary, unblended (poses 0.25 s apart).
  let t = 0;
  const snap = (fig) => { t += 1 / 60; const k = Math.floor(t / 0.25) * 0.25; const pp = FLF.slitParamsAt(gcfg, k); fig.out.pos = FLF.layLines(SLS.traceSlits(pp).strands, 4000, 0).pos; };
  const stepped = runG(snap);
  seed('§D3 sees stepping to each new pose instead of gliding', stepped > glide * 3, `worst ${stepped.toFixed(4)}`);

  // §D4 — the growing front is LIGHT only: off → the neutral 1 everywhere; on → a sweep with the soft edge that
  // restarts identically one full front later. (dt 0.1 is the frame clamp; 20 frames → t = 2.0, phase 0.5.)
  const FCONF = { kind: 'slits', slits: 2, gap: 2.5, width: 0.35, length: 2.5, lines: 16, flow: 0 };
  const figOff = new FLF.FieldLinesFigure();
  figOff.configure(FCONF, 2000);
  for (let f = 0; f < 30; f++) figOff.frame(0.1);
  let allOne = figOff.out.light.length === 2000;
  for (let i = 0; i < figOff.out.light.length; i++) if (figOff.out.light[i] !== 1) { allOne = false; break; }
  chk('§D4a the front off: the light channel is the neutral 1 everywhere (31.D3)', allOne, `${figOff.out.light.length} values`);
  const figOn = new FLF.FieldLinesFigure();
  figOn.configure({ ...FCONF, front: 4 }, 2000);
  for (let f = 0; f < 20; f++) figOn.frame(0.1);   // t = 2.0 → phase 0.5, mid-sweep
  const L = figOn.out.light;
  let lmin = 1, lmax = 0, lmid = 0;
  for (let i = 0; i < L.length; i++) { lmin = Math.min(lmin, L[i]); lmax = Math.max(lmax, L[i]); if (L[i] > 0.02 && L[i] < 0.98) lmid++; }
  chk('§D4b the front on: the sweep spans dark → lit with a soft edge mid-sweep', lmin < 0.02 && lmax > 0.98 && lmid > 0, `min ${lmin.toFixed(3)} max ${lmax.toFixed(3)} mid ${lmid}`);
  const L1 = Float64Array.from(L);
  for (let f = 0; f < 40; f++) figOn.frame(0.1);   // t = 6.0 → the same phase one full front later
  let rmax = 0;
  for (let i = 0; i < L.length; i++) rmax = Math.max(rmax, Math.abs(L[i] - L1[i]));
  // The tolerance is the CHANNEL's resolution: out.light is float32 like the line/source/strength channels, and
  // the ramp's d values land on float32 midpoints (u is float32, phase ≈ ½, the scale is 12.5) — a 1.8e-14 phase
  // drift flips one ulp there. A restart defect is O(1): six orders above.
  chk('§D4c the front restarts: one full front later the same phase gives the same light (to the channel)', rmax < 1e-6, `worst Δ ${rmax.toExponential(2)}`);
  // seeded: the two ways the light channel can be wrong while looking plausible — the front never applied (a
  // constant-1 array) and the soft edge lost (the ramp snapped to a hard step). The clause reads the array; each
  // defect makes it fail. (An INVERTED sweep is not a defect the clause can see — the sweep spans [0, 1] either
  // way — so the directional read is the restart's, and the edge's is the hard step's.)
  const cond = (arr) => { let mn = 1, mx = 0, md = 0; for (let i = 0; i < arr.length; i++) { mn = Math.min(mn, arr[i]); mx = Math.max(mx, arr[i]); if (arr[i] > 0.02 && arr[i] < 0.98) md++; } return mn < 0.02 && mx > 0.98 && md > 0; };
  seed('§D4 sees the front light never applied (a constant-1 array)', !cond(new Float32Array(L.length).fill(1)), 'the clause fails on the defect');
  const Lq = Float64Array.from(L, (v) => Math.round(v));
  seed('§D4 sees the soft edge lost (the ramp snapped to a hard step)', !cond(Lq), 'the clause fails on the defect');
}

console.log('\n=== E. the budgets (60.D22), the fastest-run estimator ===\n');

{
  // §E4 — the double-slit pose cost (60.D22), MEASURED at the registration worst config (slits 6,
  // lines 64, length 4 → window 8), fastest of 3 bursts — never extrapolated from the 60.A note's
  // 600-strand figures. ⚠️ The absolute budgets (≤ 120 ms whole, ≤ 8 ms per slice) are REPORTED,
  // never asserted (owner 2026-12-20 — a wall-clock gate on a shared machine is a flaky gate); the
  // machine-independent properties carry the assertions: linearity in the strand count (§E4a) and
  // the pose⇔slice structure (§E4b). Both are same-machine ratios, so machine speed cancels.
  const SP = { slits: 6, gap: 2.5, width: 0.35, window: 8, strands: 64 };
  const burstS = (fn) => { let best = Infinity; for (let k = 0; k < 3; k++) { const t0 = performance.now(); fn(); best = Math.min(best, performance.now() - t0); } return best; };
  const spTotal = SLS.traceSlits(SP, 0, 0).total;
  const spPer = Math.max(1, Math.ceil(spTotal / FLF.SLICES));
  const spPose = burstS(() => SLS.traceSlits(SP));
  const spSlice = burstS(() => SLS.traceSlits(SP, 0, spPer));
  console.log(`        §E4 the double-slit pose at the registration worst config (6 slits × 64 strands × window 8, fastest of 3):`
    + ` pose ${spPose.toFixed(1)} ms against the 120 ms budget, slice ${spSlice.toFixed(1)} ms against the 8 ms budget`
    + ` (${spPer} of ${spTotal} strands) — reported, not asserted: a wall-clock budget on a shared machine is a flaky gate`);
  const sp10 = burstS(() => SLS.traceSlits({ ...SP, strands: 640 }));
  const linOk = (r) => r >= 7.5 && r <= 12.5;
  chk('§E4a the pose cost is LINEAR in the strand count — 10× the strands costs 10× the pose (ratio in [7.5, 12.5]; a quadratic allocation lands at ~100)',
    linOk(sp10 / spPose), `ratio ${(sp10 / spPose).toFixed(2)} (pose ${spPose.toFixed(1)} ms at 64 strands, ${sp10.toFixed(1)} ms at 640)`);
  const structOk = (r) => r >= 4.5 && r <= 7.5;
  chk('§E4b the pose is its slices — one slice costs the pose over the slit count (ratio in [4.5, 7.5])',
    structOk(spPose / spSlice), `ratio ${(spPose / spSlice).toFixed(2)} (pose ${spPose.toFixed(1)} ms, slice ${spSlice.toFixed(1)} ms of ${spPer} strands)`);
  /* Seeds (rules §2), both machine-independent:
     1. §E4a — a QUADRATIC allocation (the defect class §A6's seed names): 10× the strands at the
        quadratic signature's ~100× cost must land outside the linearity window;
     2. §E4b — a "slice" that traces the WHOLE pose, measured: the structure ratio collapses toward 1. */
  seed('§E4a sees a quadratic allocation (10× the strands at the ~100× cost)', linOk(100) ? 0 : 1,
    'the linearity window must reject the super-linear signature');
  const spWhole = burstS(() => SLS.traceSlits(SP, 0, spTotal));
  seed(`§E4b sees a slice that traces the whole pose (structure ratio ${(spPose / spWhole).toFixed(2)})`,
    structOk(spPose / spWhole) ? 0 : 1, 'the structure window must reject it — a slice equal to the pose calibrates nothing');
}

console.log(`\n${fail ? 'FAIL' : 'PASS'}  familycheck: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);