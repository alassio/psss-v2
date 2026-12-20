/*
 * `strokecheck.mjs` — Phase 59's instrument: the CURVATURE stroke-width driver (`59.D2`…`59.D12`),
 * the estimator's properties, the driver-list agreement and the renderer's texel wiring.
 *
 * Spec: phase-59-stroke-width (checks §A–§J). Bare Node — the estimator
 * is PURE and `lissajous.ts` imports clean the way the golden tool does; the generator is driven
 * the way `deformcheck` drives it (no GL).
 *
 * ⚠️ **§A–§G AND §I ARE MEASURING SECTIONS AND THEY DRIVE THE REAL CODE, not a reimplementation
 * of it** (deformcheck's rule). **Every section carries its seeded defect as a CALIB line** (rules
 * §2: a clause discharges nothing until it has FAILED on a seeded defect): for the measuring
 * sections the seed is a RECONSTRUCTION of the named defect run against the same clause predicate —
 * deformcheck §FF/§CURL's shape — because the live module cannot be mutated in-process. A seed that
 * PASSES is a FAILURE: it means the clause it calibrates cannot see the defect it claims to measure.
 *
 * ⚠️ **§H AND §J ARE SOURCE-SHAPED** (the `facetcheck` §B mechanism): a failure there means the named
 * owner was bypassed or renamed — not that the arithmetic moved. §J pins the WIRING (which texel
 * component, which float offset, which factor last); the GPU-side identities (×1 bit-exact, ×2
 * doubles the half width) follow from reading the right component, and the visible-width confirmation
 * lives in the browser suite (`tests/21-stroke-width.spec.ts`).
 *
 * ⚠️ **§I's BUDGET IS THE RE-DERIVED ONE** (the spec said ≤ 0.5 ms at 50 000 — a pre-implementation
 * estimate): measured 2026-12-15, the estimator costs 4.1 ms with `Math.hypot` and 2.0–2.1 ms after
 * the sqrt/product-form optimisation, and the exact per-point floor for this algorithm in JS is ~2 ms
 * (the median step alone is 0.47 ms; a 64-bucket histogram median is no faster and 1.6% off).
 * ⚠️ **The budget is REPORTED, NEVER ASSERTED** (owner 2026-12-20, the CI-deflake sitting): a
 * wall-clock ceiling on a shared machine is a flaky gate — the GitHub-hosted runners came in up to
 * ~1.6× off the deriving machine, and both the ≤ 2.5 ms clause (margin 1.31×) and its sort seed
 * (margin 1.35×, the OTHER direction) failed on them while the tree was green everywhere else. The
 * ⚠️ **The sort comparison is REPORTED TOO** (owner 2026-12-20, the deflake follow-up): the first
 * deflake made "the sort step ≥ 1.3× the whole estimator frame" an assertion — "both sides measured
 * on the same machine, so speed cancels" — falsified across three stacks: 1.74 on node 24/Windows,
 * 1.30 on node 22/Windows (surviving a 1.3 gate by 0.4%) and 1.04 in a node 22/Linux container
 * (the CI failure). The V8 version moves the estimator (1.99 → 2.59 ms), the OS moves the sort
 * (3.38 → 2.68 ms): a cost ratio between DIFFERENT algorithms is stack-dependent, not speed-invariant.
 * The one asserted property is the growth window — the same workload class on both sides, measured
 * 1.92/1.95/1.90 on the three stacks — and its quadratic seed (5.16/5.20/5.36) still catches.
 * The re-derivation is recorded in the phase file.
 */
import { readFileSync } from 'node:fs';

let passed = 0, failed = 0;
const chk = (name, ok, detail = '') => {
  if (ok) { passed++; console.log(`  PASS  ${name}${detail ? '   ' + detail : ''}`); }
  else { failed++; console.log(`  FAIL  ${name}${detail ? '   ' + detail : ''}`); }
  return ok;
};
/**
 * v8 `34.5` — a seeded-defect reporter, the shape `facetcheck` and `composercheck` already use.
 * ⚠️ **A seed that PASSES is a FAILURE**: it means the clause it calibrates cannot see the defect it
 * claims to measure.
 */
const seed = (name, violations, why) => {
  const ok = violations > 0;
  if (ok) { passed++; console.log(`  CALIB  ${name} — seeded defect caught (${violations})`); }
  else { failed++; console.log(`  FAIL  CALIBRATION  ${name} — seeded defect NOT CAUGHT   ${why}`); }
  return ok;
};
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

const { curvatureField, LissajousGenerator } = await import('../src/generators/lissajous.ts');
const { VIEW_REF } = await import('../src/core/view-ref.ts');

/* The spec's pinned constants — the checker holds them, the engine follows (59.D3, 59.D5). */
const GAMMA = 0.6;                      // 59.D5's γ
const SPAN = Math.log(5);               // CHANNEL_LOG_SPAN — the channel law's own span, [1/5, 5]
const CHORD_FRAC = 0.01, ARC_FRAC = 0.035;   // 59.D3 — fractions of the VIEW's short side

/** 59.D5's law exactly as the engine maps it (the engine's own clamp and κ→0 handling). */
const mapD = (k, ref) => {
  const ratio = k > 0 ? k / ref : 1e-9;
  const d = 0.5 - GAMMA * Math.log(ratio) / (2 * SPAN);
  return d < 0 ? 0 : d > 1 ? 1 : d;
};
/** numpy's median convention (an even count averages the two middles), on a SORTED array. */
const parityMedian = (sorted) => {
  const L = sorted.length;
  if (L === 0) return NaN;
  const k1 = (L - 1) >> 1;
  return (L >> 1) === k1 ? sorted[k1] : (sorted[k1] + sorted[L >> 1]) / 2;
};

/* The two test figures. `lissa` carries a fine ripple: a feature whose radius sits near the chord
 * scale, so the spacing-sensitive clauses (§C, §D) have something to be sensitive AT. */
const circle = (n, r, cx, cy) => {
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2;
    pos[i * 3] = cx + r * Math.cos(t);
    pos[i * 3 + 1] = cy + r * Math.sin(t);
    pos[i * 3 + 2] = 0;
  }
  return pos;
};
const lissa = (n, amp, ripA, ripF, cx, cy) => {
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const t = (i / (n - 1)) * Math.PI * 2;
    pos[i * 3] = cx + amp * Math.sin(3 * t + Math.PI / 2);
    pos[i * 3 + 1] = cy + amp * Math.sin(2 * t) + ripA * Math.sin(ripF * t);
    pos[i * 3 + 2] = 0;
  }
  return pos;
};
/** Median-of-blocks, fastest-run estimator: this machine has a bimodal speed state (the spec's §I). */
const timeBlocks = (fn, blocks, runs, warmup) => {
  for (let i = 0; i < warmup; i++) fn();
  const blockMeds = [];
  for (let b = 0; b < blocks; b++) {
    const ts = [];
    for (let r = 0; r < runs; r++) { const t0 = performance.now(); fn(); ts.push(performance.now() - t0); }
    ts.sort((a, b) => a - b);
    blockMeds.push(ts[(runs - 1) >> 1]);
  }
  return { fastest: Math.min(...blockMeds), blockMeds };
};

/* ═══════════════════════════════════════════════════════════════════════════════════════════════ */
/* §A — the estimator is CORRECT: a circle of radius r measures κ = 1/r within 2%, at r = 50,     */
/* 150 and 400 px. Seed: the circumcircle's area term halved.                                    */
/* ═══════════════════════════════════════════════════════════════════════════════════════════════ */
{
  for (const r of [50, 150, 400]) {
    const n = Math.max(400, Math.round((2 * Math.PI * r) / 0.8));   // step < 1 px at every radius
    const pos = circle(n, r, 400, 400);
    const out = new Float32Array(n);
    const med = curvatureField(pos, n, 800, out);
    let worst = 0;
    for (let i = 0; i < n; i++) worst = Math.max(worst, Math.abs(out[i] * r - 1));
    chk(`§A circle r=${r}: every κ within 2% of 1/r`, worst <= 0.02,
      `worst ${(worst * 100).toFixed(4)}%; n=${n}`);
    chk(`§A circle r=${r}: the median κ is 1/r within 2%`, Math.abs(med * r - 1) <= 0.02,
      `med·r = ${(med * r).toFixed(4)}`);
  }
  /*
   * Seed: halve the area term. The term IS the whole numerator (κ = 2·|cross| / (ab·bc·ca), the
   * probe's formula), so halving it halves κ EXACTLY — and every point leaves the 2% band at
   * κ·r ≈ 1. The seeded field is the real field halved; the band is applied to it directly.
   */
  {
    const r = 150, n = Math.round((2 * Math.PI * r) / 0.8);
    const pos = circle(n, r, 400, 400);
    const out = new Float32Array(n);
    curvatureField(pos, n, 800, out);
    let v = 0;
    for (let i = 0; i < n; i++) if (Math.abs((out[i] / 2) * r - 1) > 0.02) v++;
    seed('§A the halved-area-term seed leaves the 2% band everywhere', v,
      'the band must reject κ/2 — if it does not, it is measuring something other than κ');
  }
}

/* ═══════════════════════════════════════════════════════════════════════════════════════════════ */
/* §B — DENSITY INDEPENDENCE: the same circle at 500 / 5 000 / 50 000 points gives the same      */
/* d-field within 2%. Seed: the probe's FIRST run — a fixed ±3 index offset.                     */
/* ═══════════════════════════════════════════════════════════════════════════════════════════════ */
{
  const r = 150;
  const k0s = [];
  for (const n of [500, 5000, 50000]) {
    const pos = circle(n, r, 400, 400);
    const out = new Float32Array(n);
    const med = curvatureField(pos, n, 800, out);
    k0s.push(med);
    let worst = 0;
    for (let i = 0; i < n; i++) worst = Math.max(worst, Math.abs(mapD(out[i], med) - 0.5));
    chk(`§B n=${n}: the circle's d-field stays within 2% of its true 0.5`, worst <= 0.02,
      `worst |d−0.5| = ${worst.toExponential(2)}`);
  }
  const spread = Math.max(...k0s) / Math.min(...k0s) - 1;
  chk('§B the three densities agree on the reference κ within 2%', spread <= 0.02,
    `spread ${(spread * 100).toFixed(4)}%`);
  /*
   * Seed: the probe's FIRST run — a FIXED ±3 index offset for the circumcircle, which beads every
   * stroke once neighbours sit under a pixel apart (59.D3's own reason for arc length). At 50 000
   * the neighbours are 0.019 px apart: float32 positions carry ~3·10⁻⁵ px of noise, and the
   * near-degenerate triple amplifies it into O(100%) κ noise. The band is the 2% d band reached
   * through the law, applied to the seeded field's own median.
   */
  {
    const n = 50000;
    const pos = circle(n, r, 400, 400);
    const sk = new Float32Array(n);
    for (let i = 3; i + 3 < n; i++) {
      const ax = pos[(i - 3) * 3], ay = pos[(i - 3) * 3 + 1];
      const bx = pos[i * 3], by = pos[i * 3 + 1];
      const cx = pos[(i + 3) * 3], cy = pos[(i + 3) * 3 + 1];
      const dx1 = bx - ax, dy1 = by - ay, dx2 = cx - bx, dy2 = cy - by;
      const cross = Math.abs(dx1 * dy2 - dy1 * dx2);
      const s1 = dx1 * dx1 + dy1 * dy1, s2 = dx2 * dx2 + dy2 * dy2;
      const ex = dx1 + dx2, ey = dy1 + dy2;
      sk[i] = (2 * cross) / Math.max(Math.sqrt(s1 * s2 * (ex * ex + ey * ey)), 1e-9);
    }
    const positives = [];
    for (let i = 0; i < n; i++) if (sk[i] > 0) positives.push(sk[i]);
    positives.sort((a, b) => a - b);
    const med = parityMedian(positives);
    let v = 0;
    for (let i = 0; i < n; i++) if (sk[i] > 0 && Math.abs(mapD(sk[i], med) - 0.5) > 0.02) v++;
    seed('§B the ±3-index seed beads at 50 000 (the 2% d band, via the law)', v,
      'the clause must see the beading — if it does not, the band is too wide for the defect');
  }
}

/* ═══════════════════════════════════════════════════════════════════════════════════════════════ */
/* §C — SCALE-FREE: the same figure at view 800² and 1600² (positions ×2, exact in float32)      */
/* gives the SAME d-field. Seed: CHORD in pixels.                                                */
/* ═══════════════════════════════════════════════════════════════════════════════════════════════ */
{
  const n = 6000, amp = 250, ripA = 2.5, ripF = 200;
  const p1 = lissa(n, amp, ripA, ripF, 400, 400);
  const p2 = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i++) p2[i] = p1[i] * 2;   // ×2 is EXACT in float32 (a power of two)
  const k1 = new Float32Array(n), k2 = new Float32Array(n);
  const m1 = curvatureField(p1, n, 800, k1);
  const m2 = curvatureField(p2, n, 1600, k2);
  let worst = 0;
  for (let i = 0; i < n; i++) worst = Math.max(worst, Math.abs(mapD(k1[i], m1) - mapD(k2[i], m2)));
  chk('§C 800² vs 1600²: the same d-field (the ×2 figure is self-similar — exact to the bit)',
    worst <= 0.02, `worst |Δd| = ${worst.toExponential(2)}`);
  /*
   * Seed: CHORD in PIXELS — the ×2 figure measured with the 800² view's chord and arc (8 px / 28 px
   * instead of 16 px / 56 px). The ripple's radius (~7 px at 800², ~14 px doubled) sits AT the chord
   * scale, so the point fraction per side — and with it the circumcircle's discretisation error —
   * differs between the views, and d moves where the law is most sensitive.
   */
  const k2s = new Float32Array(n);
  const m2s = curvatureField(p2, n, 800, k2s);   // pixel chord 8 / arc 28 on the DOUBLED figure
  let v = 0;
  for (let i = 0; i < n; i++) if (Math.abs(mapD(k1[i], m1) - mapD(k2s[i], m2s)) > 0.02) v++;
  seed('§C the pixel-chord seed moves d at the under-resolved ripple', v,
    'the clause must see the pixel chord — if it does not, the ripple is too coarse to calibrate');
}

/* ═══════════════════════════════════════════════════════════════════════════════════════════════ */
/* §D — STRAND BREAKS NEVER SPIKE: two circles joined in particle order; the junction reads       */
/* like the circles' own d. Seed: the break rule removed.                                        */
/* ═══════════════════════════════════════════════════════════════════════════════════════════════ */
{
  const n1 = 400, r1 = 100, n2 = 300, r2 = 60;
  const n = n1 + n2;
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n1; i++) {
    const t = (i / n1) * Math.PI * 2;
    pos[i * 3] = 200 + r1 * Math.cos(t);
    pos[i * 3 + 1] = 400 + r1 * Math.sin(t);
    pos[i * 3 + 2] = 0;
  }
  for (let i = 0; i < n2; i++) {
    const t = (i / n2) * Math.PI * 2;
    pos[(n1 + i) * 3] = 620 + r2 * Math.cos(t);
    pos[(n1 + i) * 3 + 1] = 400 + r2 * Math.sin(t);
    pos[(n1 + i) * 3 + 2] = 0;
  }
  const out = new Float32Array(n);
  const med = curvatureField(pos, n, 800, out);
  const d = Array.from(out, (k) => mapD(k, med));
  /*
   * The junction: circle 1 ends at (300, 400), circle 2 starts at (560, 400) — a 260 px step
   * against a break threshold of max(8·medStep, 8) ≈ 11 px, so the strand breaks and BOTH ends
   * are HELD (59.D7): the held κ equals the circles' own κ, so d at the junction equals d in
   * their interiors. A centre measured ACROSS the gap would read κ ~ 2·sinθ/260 — scattered
   * against κ₀, and scattered in d.
   */
  const e1 = Math.abs(d[n1 - 1] - d[n1 - 20]);
  const e2 = Math.abs(d[n1] - d[n1 + 19]);
  chk('§D the junction does not spike: circle 1\'s held end reads like its own interior',
    e1 <= 0.05, `|Δd| = ${e1.toExponential(2)}`);
  chk('§D the junction does not spike: circle 2\'s held start reads like its own interior',
    e2 <= 0.05, `|Δd| = ${e2.toExponential(2)}`);
  /*
   * Seed reconstruction (deformcheck §FF's shape): the SAME estimator with the break rule removed —
   * one strand, the arc running straight through the 260 px gap, centres measured across it. The
   * live module cannot be mutated in-process, so the defect is rebuilt here against the same
   * clause predicate.
   */
  const noBreakField = (p, cnt, viewShort) => {
    const o = new Float32Array(cnt);
    const chord = CHORD_FRAC * viewShort, halfArc = ARC_FRAC * viewShort * 0.5;
    const arc = new Float64Array(cnt);
    const work = new Float64Array(cnt);
    for (let i = 1; i < cnt; i++) {
      arc[i] = arc[i - 1] + Math.hypot(p[i * 3] - p[(i - 1) * 3], p[i * 3 + 1] - p[(i - 1) * 3 + 1]);
    }
    let pL = 0, pR = 0, firstValid = -1, lastValid = -1;
    for (let i = 0; i < cnt; i++) {
      while (pR <= cnt - 1 && arc[pR] - arc[i] < chord) pR++;
      while (pL + 1 < i && arc[pL + 1] <= arc[i] - chord) pL++;
      const okR = pR <= cnt - 1 && arc[pR] - arc[i] >= chord;
      const okL = pL < i && arc[i] - arc[pL] >= chord;
      if (!okR || !okL) continue;
      const ax = p[pL * 3], ay = p[pL * 3 + 1], bx = p[i * 3], by = p[i * 3 + 1];
      const cx = p[pR * 3], cy = p[pR * 3 + 1];
      const dx1 = bx - ax, dy1 = by - ay, dx2 = cx - bx, dy2 = cy - by;
      const cross = Math.abs(dx1 * dy2 - dy1 * dx2);
      const s1 = dx1 * dx1 + dy1 * dy1, s2 = dx2 * dx2 + dy2 * dy2;
      const ex = dx1 + dx2, ey = dy1 + dy2;
      work[i] = (2 * cross) / Math.max(Math.sqrt(s1 * s2 * (ex * ex + ey * ey)), 1e-9);
      if (firstValid < 0) firstValid = i;
      lastValid = i;
    }
    if (firstValid < 0) work.fill(0);
    else {
      const h = work[firstValid], t = work[lastValid];
      for (let i = 0; i < firstValid; i++) work[i] = h;
      for (let i = lastValid + 1; i < cnt; i++) work[i] = t;
    }
    let wL = 0, wR = 0, sum = work[0];
    for (let i = 0; i < cnt; i++) {
      while (wR < cnt - 1 && arc[wR + 1] - arc[i] <= halfArc) { wR++; sum += work[wR]; }
      while (wL < wR && arc[wL] < arc[i] - halfArc) { sum -= work[wL]; wL++; }
      o[i] = sum / (wR - wL + 1);
    }
    return o;
  };
  {
    const nd = noBreakField(pos, n, 800);
    const positives = [];
    for (let i = 0; i < n; i++) if (nd[i] > 0) positives.push(nd[i]);
    positives.sort((a, b) => a - b);
    const medD = parityMedian(positives);
    const dd = (k) => mapD(k, medD);
    const v = (Math.abs(dd(nd[n1 - 1]) - dd(nd[n1 - 20])) > 0.05 ? 1 : 0)
            + (Math.abs(dd(nd[n1]) - dd(nd[n1 + 19])) > 0.05 ? 1 : 0);
    seed('§D the no-break seed spikes the junction past 5%', v,
      'the clause must see a κ measured across the gap — if it does not, the gap is too small to calibrate');
  }
}

/* ═══════════════════════════════════════════════════════════════════════════════════════════════ */
/* §E — THE REFERENCE IS THE FIGURE'S OWN AND DOES NOT PUMP (59.D4): a static figure's d holds,   */
/* a moving figure's reference LAGS its per-frame median (the EMA), and a preset change re-seeds. */
/* Seed: the reference taken from the current frame only (no EMA).                               */
/* ═══════════════════════════════════════════════════════════════════════════════════════════════ */
{
  const g = new LissajousGenerator();
  const n = 1200;
  const viewShort = Math.min(g.canvasWidth, g.canvasHeight) * VIEW_REF.scale;   // defaults 800×600 → 600
  /* E1 — a static figure: the d-field is steady frame to frame, and the reference is seeded. */
  const posS = circle(n, 100, 400, 300);
  g.particleCount = n;
  g.positions = posS;
  g.curvatureChannels(n);
  const d1 = Float32Array.from(g.curvD.subarray(0, n));
  const ref1 = g.curvRef;
  g.curvatureChannels(n);
  let drift = 0;
  for (let i = 0; i < n; i++) drift = Math.max(drift, Math.abs(d1[i] - g.curvD[i]));
  chk('§E1 a static figure\'s d-field does not pump (|Δd| < 1e-3)', drift < 1e-3,
    `max |Δd| = ${drift.toExponential(2)}`);
  chk('§E1 the reference is seeded from the figure\'s own median', ref1 > 0 && Number.isFinite(ref1),
    `curvRef = ${ref1.toExponential(3)}`);
  /* E2 — a moving figure (the amplitude breathes): the median swings, and the reference LAGS it. */
  const FR = 30;
  const meds = [], refs = [];
  const scratch = new Float32Array(n);
  const posM = new Float32Array(n * 3);
  g.positions = posM;
  for (let f = 0; f < FR; f++) {
    const A = 200 + 40 * Math.sin(0.7 * f);
    const fig = lissa(n, A, 0, 0, 400, 300);
    posM.set(fig);
    meds.push(curvatureField(posM, n, viewShort, scratch));
    g.curvatureChannels(n);
    refs.push(g.curvRef);
  }
  const medSwing = Math.max(...meds.map((m) => Math.abs(m - meds[0]))) / meds[0];
  chk('§E2 the moving figure\'s median κ actually swings (the lag clause is not vacuous)', medSwing > 0.01,
    `swing ${(medSwing * 100).toFixed(1)}%`);
  let lag = 0;
  for (let f = 1; f < FR; f++) lag = Math.max(lag, Math.abs(refs[f] - meds[f]));
  chk('§E2 the reference LAGS the per-frame median (the EMA is alive, τ = 2 s)', lag > 1e-9,
    `max |curvRef − med| = ${lag.toExponential(2)}`);
  /*
   * Seed: the reference from the CURRENT frame only — the EMA's α = 1 limit, rebuilt here: the
   * reference would equal the median every frame and never lag. Frame 0 is excluded (the seed
   * frame equals the median under EVERY policy — that is what seeding is).
   */
  {
    let rs = NaN, v = 0;
    for (let f = 0; f < FR; f++) {
      rs = Number.isFinite(rs) && rs > 0 ? rs + (meds[f] - rs) * 1 : meds[f];
      if (f >= 1 && Math.abs(rs - meds[f]) <= 1e-9) v++;
    }
    seed(`§E2 the no-EMA seed's reference never lags (${v} of ${FR - 1} frames)`, v,
      'the lag clause must fail on a reference that equals the current median — if it does not, it measures something other than the lag');
  }
  /* E3 — a preset change re-seeds (invariant 3: frame state dies with the data). */
  const refBefore = g.curvRef;
  g.init({
    type: 'lissajous', particleCount: 800, waves: [], waveSpeed: 0,
    rotation: [0, 0, 0], angle: [0, 0, 0],
    colorBase: [128, 128, 128], colorAmp: [128, 128, 128], colorFreq: [0.1, 0.1, 0.1], colorShift: [0.1, 0.1, 0.1],
    designResolution: { width: 100, height: 100 },
  }, { width: 800, height: 600 });
  chk('§E3 init() drops the reference (invariant 3: frame state dies with the data)',
    Number.isNaN(g.curvRef), `curvRef = ${g.curvRef}`);
  /*
   * Seed: the carry-over — an init() that did NOT reset would leave the previous figure's reference
   * standing (refBefore, the live value above). The NaN clause sees it as a non-NaN.
   */
  seed('§E3 the carry-over seed keeps the old reference across a preset change', refBefore > 0 ? 1 : 0,
    'the NaN clause must see a carried-over reference — if refBefore were already 0/NaN the seed proves nothing');
  const posR = circle(800, 120, 400, 300);
  g.particleCount = 800;
  g.positions = posR;
  const mR = curvatureField(posR, 800, Math.min(g.canvasWidth, g.canvasHeight) * VIEW_REF.scale, new Float32Array(800));
  g.curvatureChannels(800);
  chk('§E3 the first frame after init re-seeds from the NEW figure\'s median, exactly',
    g.curvRef === mR, `curvRef ${g.curvRef.toExponential(6)} vs med ${mR.toExponential(6)}`);
}

/* ═══════════════════════════════════════════════════════════════════════════════════════════════ */
/* §F — UNORDERED FIGURES FALL BACK (59.D6): availability answers from the figure type and the    */
/* layout; where it is false, writeChannels resolves the driver to index, bit-identically.        */
/* Seed: availability always true.                                                               */
/* ═══════════════════════════════════════════════════════════════════════════════════════════════ */
{
  const fresh = () => new LissajousGenerator();
  /* An EXPLICIT reset — every field the predicate reads is named here, so the cases below cannot
     pass or fail on a constructor default nobody looked at. */
  const resetFigure = (g) => {
    g.figureType = 'lissajous';
    g.flame = null; g.lsystem = null; g.limitset = null; g.fourd = null; g.fieldLinesCfg = null; g.chordsCfg = null;
    g.attractorBlend = 0; g.attractorState = null; g.attractorParams = null; g.strandLayout = 'cloud';
  };
  const strand = (g, type) => {
    g.attractorBlend = 0.5; g.attractorState = {}; g.attractorParams = { type }; g.strandLayout = 'strand';
  };
  const cases = [
    ['a waves figure', () => {}, true],
    ['a flame', (g) => { g.figureType = 'flame'; g.flame = {}; }, false],
    ['an lsystem without its config', (g) => { g.figureType = 'lsystem'; }, false],
    ['an lsystem with its config', (g) => { g.figureType = 'lsystem'; g.lsystem = {}; }, true],
    ['a limit set without its config', (g) => { g.figureType = 'limitset'; }, false],
    ['a limit set with its config', (g) => { g.figureType = 'limitset'; g.limitset = {}; }, true],
    ['a 4-D figure without its config', (g) => { g.figureType = 'fourd'; }, false],
    ['a 4-D figure with its config', (g) => { g.figureType = 'fourd'; g.fourd = {}; }, true],
    ['field lines without their config', (g) => { g.figureType = 'fieldlines'; }, false],
    ['field lines with their config', (g) => { g.figureType = 'fieldlines'; g.fieldLinesCfg = {}; }, true],
    ['chords without their config', (g) => { g.figureType = 'chords'; }, false],
    ['chords with their config', (g) => { g.figureType = 'chords'; g.chordsCfg = {}; }, true],
    ['an attractor CLOUD (Lorenz)', (g) => { g.attractorBlend = 0.5; g.attractorState = {}; g.attractorParams = { type: 'lorenz' }; }, false],
    ['an attractor STRAND (Lorenz — strand-capable)', (g) => strand(g, 'lorenz'), true],
    ['an attractor strand (Clifford — a discrete map)', (g) => strand(g, 'clifford'), false],
    ['an attractor strand (Julia — an escape-time field)', (g) => strand(g, 'julia'), false],
    ['an attractor strand with no state yet', (g) => { g.attractorBlend = 0.5; g.attractorParams = { type: 'lorenz' }; g.strandLayout = 'strand'; }, false],
    ['an attractor strand with no params', (g) => { g.attractorBlend = 0.5; g.attractorState = {}; g.strandLayout = 'strand'; }, false],
    ['the onset layout (Julia)', (g) => { g.attractorBlend = 0.5; g.attractorState = {}; g.attractorParams = { type: 'julia' }; g.strandLayout = 'onset'; }, false],
  ];
  for (const [name, setup, want] of cases) {
    const g = fresh();
    resetFigure(g);
    setup(g);
    chk(`§F availability — ${name}: ${want}`, g.curvatureAvailable() === want, '');
  }
  /* The fallback: on an unordered figure the triples are BIT-IDENTICAL to the index driver's. */
  const fallbackIdentical = (setup, label) => {
    const g = fresh();
    resetFigure(g);
    setup(g);
    g.particleCount = 200;
    g.setChannels('curvature', 0.5, 0, 0);
    const outC = Float32Array.from(g.writeChannels(200));
    g.setChannels('index', 0.5, 0, 0);
    const outI = Float32Array.from(g.writeChannels(200));
    let same = outC.length === outI.length;
    for (let i = 0; same && i < outC.length; i++) same = outC[i] === outI[i];
    chk(`§F fallback — ${label}: the curvature driver resolves to index, bit-identical`, same,
      `${outC.length} triples`);
  };
  fallbackIdentical((g) => { g.figureType = 'flame'; g.flame = {}; }, 'a flame');
  fallbackIdentical((g) => { g.attractorBlend = 0.5; g.attractorState = {}; g.attractorParams = { type: 'julia' }; }, 'an escape-time cloud');
  /*
   * The positive controls: the fallback comparison above is only meaningful if the driver does
   * something when it IS available. On a circle (κ ≡ κ₀) the law reads d = ½ everywhere → the
   * neutral multiplier; and the index ramp spans the law, so "identical" is not vacuous.
   */
  const g3 = fresh();
  resetFigure(g3);
  g3.particleCount = 400;
  g3.positions = circle(400, 100, 400, 300);
  g3.setChannels('curvature', 0.5, 0, 0);
  const outK = Float32Array.from(g3.writeChannels(400));
  let worstFromOne = outK.length === 1200 ? 0 : Infinity;
  for (let i = 0; i < outK.length; i++) worstFromOne = Math.max(worstFromOne, Math.abs(outK[i] - 1));
  chk('§F positive control — on a circle (κ ≡ κ₀) every multiplier sits at the neutral 1 (59.D5)',
    worstFromOne <= 1e-4, `worst |m−1| = ${worstFromOne.toExponential(2)}`);
  g3.setChannels('index', 0.5, 0, 0);
  const outR = Float32Array.from(g3.writeChannels(400));
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < outR.length; i += 3) { lo = Math.min(lo, outR[i]); hi = Math.max(hi, outR[i]); }
  chk('§F positive control — the index ramp spans the law (the comparison is not vacuous)',
    hi - lo > 0.5, `size spread ${(hi - lo).toFixed(2)}`);
  /*
   * Seed: availability ALWAYS TRUE — the flame's cloud order would drive the channels. κ from
   * random triples is noise, and the noise-driven d-field differs from the index ramp almost
   * everywhere. A deterministic LCG keeps the seed reproducible.
   */
  {
    const n = 200;
    const cloud = new Float32Array(n * 3);
    let s = 12345;
    const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    for (let i = 0; i < n; i++) { cloud[i * 3] = rnd() * 800; cloud[i * 3 + 1] = rnd() * 600; cloud[i * 3 + 2] = 0; }
    const out = new Float32Array(n);
    const med = curvatureField(cloud, n, 600, out);
    let v = 0;
    if (Number.isFinite(med) && med > 0) {
      for (let i = 0; i < n; i++) if (Math.abs(mapD(out[i], med) - i / (n - 1)) > 1e-9) v++;
    } else {
      v = n;   // nothing measured — the seed world would drive the channels from zeros: equally caught
    }
    seed(`§F the always-true-availability seed drives the channels from cloud noise (${v} of ${n})`, v,
      'the fallback clause must see a difference — if the cloud κ happened to equal the index ramp, the seed is blind');
  }
}

/* ═══════════════════════════════════════════════════════════════════════════════════════════════ */
/* §G — THE GATE IS THE IDENTITY: at all amounts 0 nothing is published, whatever the driver;     */
/* one amount off centre opens it, and a frame that measures nothing publishes the neutral ×1.    */
/* Seed: the gate exempting the NEW driver (the 59.D10 sibling shape).                           */
/* ═══════════════════════════════════════════════════════════════════════════════════════════════ */
{
  const g = new LissajousGenerator();
  g.particleCount = 10;
  g.setChannels('curvature', 0, 0, 0);
  chk('§G all three amounts at 0 → no channels at all (the gate), the curvature driver included',
    g.writeChannels(10) === undefined, '');
  g.setChannels('index', 0, 0, 0);
  chk('§G the gate is driver-blind — index at 0 is equally silent', g.writeChannels(10) === undefined, '');
  g.setChannels('curvature', 0.5, 0, 0);
  const opened = g.writeChannels(10);
  chk('§G one amount off centre opens the gate', opened !== undefined && opened.length === 30, '');
  let allOne = opened !== undefined;
  for (let i = 0; allOne && i < opened.length; i++) if (opened[i] !== 1) allOne = false;
  chk('§G a frame that measures nothing publishes the neutral ×1 triple (positions empty → κ nothing)',
    allOne, '');
  /*
   * Seed: the gate exempting the new driver — a hand-typed predicate that grew a `driver !==
   * 'curvature'` clause would publish triples at amount 0 through a non-identity path. Rebuilt
   * here at the logic level (the live gate cannot be mutated in-process): the seeded predicate
   * says "publish" where the shipped one says "silent".
   */
  {
    const amt = { size: 0, alpha: 0, light: 0 };
    const gateShipped = (a) => a.size === 0 && a.alpha === 0 && a.light === 0;   // deform/taper not live here
    const gateSeeded = (driver, a) => driver !== 'curvature' && gateShipped(a);
    const v = Math.abs((gateSeeded('curvature', amt) ? 1 : 0) - (gateShipped(amt) ? 1 : 0));
    seed('§G the gate-exempting-curvature seed would publish at amount 0', v,
      'the gate clause must see the exemption — if the seeded gate is equally silent, it measures something other than the gate');
  }
}

/* ═══════════════════════════════════════════════════════════════════════════════════════════════ */
/* §H — THE DRIVER LIST MATCHES THE UNION IN BOTH DIRECTIONS (59.D10): union ⇔ CHANNEL_DRIVERS ⇔  */
/* the labels record, and the picker is built from the ONE list. Text scan (facetcheck §B).       */
/* Seed: 'wCoord' removed from the list — the shipped Phase 49 defect.                           */
/* ═══════════════════════════════════════════════════════════════════════════════════════════════ */
{
  const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
  const quoted = (s) => [...s.matchAll(/'([^']+)'/g)].map((m) => m[1]);
  const IFACE = strip(read('../src/core/interfaces.ts'));
  const LIMITS = strip(read('../src/core/deform-limits.ts'));
  const VFX = read('../src/ui/synthesis-lab/tabs/visual-fx.ts');
  const VFXS = strip(VFX);
  /* ⚠️ comments are stripped BEFORE the slice ends are found: the union's own 59.D2 comment
     contains a semicolon AND a quoted `'index'` — slicing the raw text would cut the member list
     short and extract a label from prose. */
  const uStart = IFACE.indexOf('export type ChannelDriver =');
  const union = quoted(IFACE.slice(uStart, IFACE.indexOf(';', uStart)));
  const lStart = LIMITS.indexOf('export const CHANNEL_DRIVERS');
  const list = quoted(LIMITS.slice(lStart, LIMITS.indexOf('];', lStart)));
  const bStart = VFXS.indexOf('CHANNEL_DRIVER_LABELS: Record<ChannelDriver, string> = {');
  // the slice starts INSIDE the record's opening brace: the declaration's own name is not a key
  const bBrace = VFXS.indexOf('{', bStart);
  const bEnd = VFXS.indexOf('\n};', bBrace);
  const labels = [...VFXS.slice(bBrace, bEnd).matchAll(/^\s*([A-Za-z_$][\w$]*)\s*:/gm)].map((m) => m[1]);
  const u = new Set(union), l = new Set(list), b = new Set(labels);
  chk(`§H the union and the list hold the same ${union.length} members`,
    union.length === list.length && l.size === list.length, `union ${union.length}, list ${list.length}`);
  const missingFromList = union.filter((x) => !l.has(x));
  const extraInList = list.filter((x) => !u.has(x));
  chk('§H every union member is in CHANNEL_DRIVERS and back (both directions)',
    missingFromList.length === 0 && extraInList.length === 0,
    `union-only ${JSON.stringify(missingFromList)}; list-only ${JSON.stringify(extraInList)}`);
  const missingLabels = union.filter((x) => !b.has(x));
  const extraLabels = labels.filter((x) => !u.has(x));
  chk('§H every union member has exactly one label, and no label is foreign',
    missingLabels.length === 0 && extraLabels.length === 0,
    `unlabelled ${JSON.stringify(missingLabels)}; foreign ${JSON.stringify(extraLabels)}`);
  chk(`§H the labels record holds ${union.length} keys (one per member)`, labels.length === union.length,
    `${labels.length} keys`);
  chk('§H the picker is built from the ONE list (59.D10\'s defect shape)', /CHANNEL_DRIVERS\.map\(/.test(VFX), '');
  /* Seed: wCoord removed from the list — the shipped Phase 49 defect: the picker was built from a
     hand-typed subset of its own union, and a preset storing 'wCoord' was silently reset. */
  {
    const seeded = list.filter((x) => x !== 'wCoord');
    const v = union.filter((x) => !seeded.includes(x)).length;
    seed('§H the wCoord-removed seed drops a union member from the list', v,
      'the list⇔union clause must see the dropped member — that was the shipped defect');
  }
}

/* ═══════════════════════════════════════════════════════════════════════════════════════════════ */
/* §I — THE BUDGET (re-derived, see this file's header): REPORTED, never asserted — a wall-clock  */
/* ceiling on a shared machine is a flaky gate (owner 2026-12-20), and so is the sort comparison: */
/* the first deflake asserted "the sort step ≥ 1.3× the estimator frame", which measured 1.74 on  */
/* node 24/Windows, 1.30 on node 22/Windows and 1.04 in a Linux/node 22 container — a cost ratio  */
/* between two DIFFERENT algorithms is stack-dependent (deflake follow-up, owner 2026-12-20). The */
/* one asserted property is the machine-independent one: the growth window (doubling the count    */
/* doubles the time) — measured 1.92/1.95/1.90 on the three stacks. Seed: a quadratic-shaped      */
/* growth must land outside the window (5.16/5.20/5.36 on the three).                             */
/* ═══════════════════════════════════════════════════════════════════════════════════════════════ */
{
  const N = 50000;
  const pos = lissa(N, 250, 2.5, 200, 400, 300);
  const out = new Float32Array(N);
  const t = timeBlocks(() => curvatureField(pos, N, 600, out), 9, 15, 40);
  const BUDGET = 2.5;   // ms — the RE-DERIVED ceiling (59.D2): REPORTED, never asserted (this file's header)
  console.log(`        §I the estimator at 50 000 — fastest ${t.fastest.toFixed(3)} ms against the ${BUDGET} ms re-derived ceiling`
    + ` (blocks ${t.blockMeds.map((x) => x.toFixed(2)).join(' ')}): reported, not asserted — a wall-clock ceiling`
    + ` on a shared machine is a flaky gate (owner 2026-12-20); the clauses below carry the load`);
  const pos25 = lissa(25000, 250, 2.5, 200, 400, 300);
  const out25 = new Float32Array(25000);
  const t25 = timeBlocks(() => curvatureField(pos25, 25000, 600, out25), 7, 11, 30);
  const ratio = t.fastest / t25.fastest;
  chk('§I the growth is linear — 50k/25k in [1.6, 2.5] (O(N): no window rescan, no hidden quadratic)',
    ratio >= 1.6 && ratio <= 2.5, `ratio ${ratio.toFixed(2)}`);
  /*
   * The sort-based alternative's cost — MEASURED AND REPORTED, never asserted (owner 2026-12-20,
   * the deflake follow-up). The first deflake made "the sort step ≥ 1.3× the whole estimator
   * frame" an assertion on the grounds that both sides are measured on the same machine, so speed
   * cancels — falsified across three stacks: 1.74 (node 24/Windows), 1.30 (node 22/Windows —
   * surviving a 1.3 gate by 0.4%) and 1.04 (node 22/Linux container — the CI failure). The V8
   * version moves the estimator (1.99 → 2.59 ms), the OS moves the sort (3.38 → 2.68 ms): a cost
   * ratio between DIFFERENT algorithms is stack-dependent, a value comparison, not a gate. What it
   * still tells a reader: on the deriving machine a sort-based frame exceeds the ceiling a fortiori.
   */
  curvatureField(pos, N, 600, out);
  const kPos = [];
  for (let i = 0; i < N; i++) if (out[i] > 0) kPos.push(out[i]);
  const arr = Float32Array.from(kPos);
  const ts = [];
  for (let r = 0; r < 21; r++) {
    const c = Float32Array.from(arr);
    const t0 = performance.now();
    c.sort();
    ts.push(performance.now() - t0);
  }
  ts.sort((a, b) => a - b);
  const sortMed = ts[10];
  console.log(`        (§I sort comparison, REPORTED — not a gate: the sort step ${sortMed.toFixed(2)} ms vs the estimator's`
    + ` fastest ${t.fastest.toFixed(3)} ms, ratio ${(sortMed / t.fastest).toFixed(2)} — measured 1.74/1.30/1.04 across three stacks`
    + ` (node 24/Win, node 22/Win, node 22/Linux): a cost ratio between DIFFERENT algorithms is stack-dependent`
    + ` (owner 2026-12-20); on the deriving machine a sort-based frame exceeds the ${BUDGET} ms ceiling a fortiori)`);
  /* Seed (rules §2), machine-independent: a QUADRATIC-shaped growth — the window-rescan defect
     class — reconstructed at half scale (the ratio predicate is scale-invariant); it must land
     OUTSIDE the growth window. Measured 5.16/5.20/5.36 on the three stacks above. */
  {
    const quadAt = (n) => {
      const a = new Float32Array(n), b = new Float32Array(n);
      for (let i = 0; i < n; i++) { a[i] = (i % 977) / 977; b[i] = ((i * 31) % 883) / 883; }
      const t0 = performance.now();
      let s = 0;
      for (let i = 0; i < n; i++) { let acc = 0; for (let j = 0; j < n >> 3; j++) acc += a[(i + j) % n] * b[(i * 7 + j) % n]; s += acc; }
      return performance.now() - t0;
    };
    const qRatio = quadAt(5000) / quadAt(2500);
    seed(`§I the growth window rejects a quadratic-shaped growth (seed ratio ${qRatio.toFixed(2)} ∉ [1.6, 2.5])`,
      (qRatio >= 1.6 && qRatio <= 2.5) ? 0 : 1,
      'the window must see the quadratic defect — a reconstruction that lands inside it calibrates nothing');
  }
}

/* ═══════════════════════════════════════════════════════════════════════════════════════════════ */
/* §J — THE RENDERER'S TEXEL WIRING (59.D8): the multiplier is read from texel1.z, written at     */
/* float 6 of the 8-float sample, and multiplied into the ribbon width LAST. Source-shaped; the   */
/* GPU identities and the visible width are the browser suite's.                                  */
/* Seed: the multiplier read from the WRONG texel component.                                     */
/* ═══════════════════════════════════════════════════════════════════════════════════════════════ */
{
  const NEON = read('../src/renderers/neon-line-renderer.ts');
  const RIBBON = read('../src/renderers/ribbon-renderer.ts');
  chk('§J the Neon Lines shader reads the multiplier from the SECOND texel\'s z (texel1.z — not .w, not texel0)',
    /float mulA = a1\.z/.test(NEON) && /float mulB = b1\.z/.test(NEON), '');
  chk('§J the shader multiplies the half width by it — the multiply is the width\'s whole story',
    /uHalfWidth \* \(atB \? mulB : mulA\)/.test(NEON), '');
  chk('§J the CPU mirror writes sizeMul at float 6 of the sample, and the stride holds 8 floats',
    /hist\[o \+ 6\]/.test(NEON) && /const SAMPLE_FLOATS = 8/.test(NEON), '');
  chk('§J the ribbon quad multiplies its width by sizeMul LAST — the pre-59 product is the untouched left operand',
    /effectiveWidth \* \(t \/ \(trailLen - 1\)\) \* sizeMul/.test(RIBBON), '');
  /* Seed: the multiplier read from the WRONG texel component — a1.w is the sample's frozen flag;
     reading it would scale every stroke by the trail's freeze state. */
  {
    const v = /float mulA = a1\.z/.test(NEON.replace('a1.z', 'a1.w')) ? 0 : 1;
    seed('§J the wrong-texel seed is seen by the component scan', v,
      'the component clause must see the wrong read — if a1.w passes, the scan matches something other than the component');
  }
}

console.log(`\n${failed === 0 ? 'PASS' : 'FAIL'}  strokecheck: ${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);