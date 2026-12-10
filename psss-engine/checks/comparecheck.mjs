#!/usr/bin/env node
/**
 * comparecheck — Phase 57, **the Mixer's side-by-side compare: what keeps two engine halves on the same frame.** Loaded
 * under bare Node (`core/compare-mode.ts` imports nothing; `flame/figure.ts` is pure).
 *
 *   §A  the frame clock: one FIXED step per running frame; start / pause / resume at the first frame at or after their
 *       instant; a paused clock does not advance; two clocks fed the same frames stay equal while their frame
 *       instants differ by a coarsening (seeded: a clock stepped by the measured interval drifts)
 *   §B  the mid-frame instant: never within a quarter interval of a frame boundary (seeded: the raw lead lands on one)
 *   §C  the flame build's pacing (`57.D10`): two runtimes of one moving flame, stepped on one synthetic time line but
 *       reading DIFFERENT clocks, stay identical while the pacing is frozen (seeded: unfrozen → they diverge). ⚠️ The
 *       browser could not calibrate this (`tests/19-mixer-compare.spec.ts` says why) — this clause is its calibration.
 *   §D  the seeded random stream: one seed, one sequence; a re-seed restarts it
 *
 * ⚠️ **Every clause first FAILS on a seeded defect** (rules §2).
 */
let pass = 0, fail = 0;
const chk = (n, ok, x = '') => { console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${n}${x ? '   ' + x : ''}`); ok ? pass++ : fail++; };
const seed = (n, caught, x = '') => { console.log(`  ${caught ? 'CALIB' : 'CALIBRATION FAIL'}  ${n} — seeded defect ${caught ? 'caught' : 'NOT CAUGHT'}${x ? '   ' + x : ''}`); caught ? pass++ : fail++; };

const C = await import('../src/core/compare-mode.ts');

// ── §A — the frame clock ──
console.log('\n=== A. the frame clock ===\n');
{
  /** Two halves fed one frame sequence whose instants differ by a per-document coarsening (0.5 ms). */
  const drive = (stepOf) => {
    const a = new C.CompareClock(), b = new C.CompareClock();
    a.setNominal(8.333); b.setNominal(8.333);
    a.schedule('start', 1000.4); b.schedule('start', 1000.4);
    a.schedule('pause', 1200.4); b.schedule('pause', 1200.4);
    a.schedule('resume', 1300.4); b.schedule('resume', 1300.4);
    let bad = 0, frames = 0, prevA = NaN, pausedSteady = true;
    for (let k = 0; k < 120; k++) {
      const abs = 900 + k * 8.333;
      const fa = stepOf(a, abs), fb = stepOf(b, abs + 0.5 * ((k % 3) - 1) / 3);
      frames++;
      if (fa.run !== fb.run || fa.time !== fb.time || fa.start !== fb.start) bad++;
      if (abs > 1210 && abs < 1290 && Number.isFinite(prevA) && fa.time !== prevA) pausedSteady = false;
      prevA = fa.time;
    }
    return { bad, frames, pausedSteady, a };
  };
  const ok = drive((c, abs) => c.frame(abs));
  chk('§A1 two clocks fed the same frames run identically (start, pause, resume, synthetic time)', ok.bad === 0, `${ok.bad} of ${ok.frames} frames differ`);
  chk('§A2 …and a paused clock does not advance', ok.pausedSteady);
  // seeded: a half that steps by its OWN measured interval (the frame instant) instead of the fixed step
  const drift = drive((c, abs) => { const f = c.frame(abs); return { ...f, time: f.run ? abs : f.time }; });
  seed('§A1 sees a half stepped by its own (coarsened) frame instants', drift.bad > 0, `${drift.bad} frames differ`);
}

// ── §B — the mid-frame instant ──
console.log('\n=== B. the mid-frame instant ===\n');
{
  let worst = Infinity;
  for (let i = 0; i < 2000; i++) {
    const interval = [8.333, 16.667, 6.944][i % 3], last = 5000 + i * 0.37, now = last + (i % 7) * 0.9;
    const t = C.midFrameInstant(now, last, interval, 450);
    const phase = ((t - last) % interval + interval) % interval;
    worst = Math.min(worst, Math.min(phase, interval - phase) / interval);
  }
  chk('§B1 the instant sits at least a quarter interval from every frame boundary', worst >= 0.25, `closest ${(worst * 100).toFixed(1)} % of an interval`);
  let worstRaw = Infinity;
  for (let i = 0; i < 2000; i++) {
    const interval = [8.333, 16.667, 6.944][i % 3], last = 5000 + i * 0.37, now = last + (i % 7) * 0.9;
    const t = now + 450;   // the seeded defect: the raw lead, not placed mid-frame
    const phase = ((t - last) % interval + interval) % interval;
    worstRaw = Math.min(worstRaw, Math.min(phase, interval - phase) / interval);
  }
  seed('§B1 sees the raw lead (an instant that can land on a frame boundary)', worstRaw < 0.25, `closest ${(worstRaw * 100).toFixed(1)} %`);
}

// ── §C — the flame pacing ──
console.log('\n=== C. the flame build\'s pacing (57.D10) ===\n');
{
  const F = await import('../src/generators/flame/figure.ts');
  const { readFileSync } = await import('node:fs');
  const { PresetManager } = await import('../src/presets/manager.ts');
  const { loadLibrary } = await import('../src/presets/library.ts');
  const legacy = readFileSync(new URL('../public/psss_presets.json', import.meta.url), 'utf8');
  const mgr = new PresetManager();
  loadLibrary(mgr, JSON.parse(legacy.slice(legacy.indexOf('{')).replace(/;\s*$/, '')));
  const p = mgr.get('Flame Coral Morph');
  chk('§C basis: a moving flame preset exists', !!p && p.generators.flame?.motion !== 'off', p ? `${p.metadata.name}, motion ${p.generators.flame?.motion}` : 'missing');
  const N = 30000;
  /** One runtime over 180 frames of one synthetic time line, reading a clock `slow` times the real one. */
  const run = (frozen, slow) => {
    F.FLAME_PACING.frozen = frozen;
    const real = performance.now.bind(performance);
    performance.now = () => real() * slow;
    try {
      const rt = F.createFlameRuntime();
      let t = 0;
      for (let f = 0; f < 180; f++) { t += 1 / 60; F.stepFlame(rt, p.generators.flame, t, 1, N); }
      return Float64Array.from(rt.pos);
    } finally { performance.now = real; F.FLAME_PACING.frozen = false; }
  };
  const diff = (a, b) => { let d = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) d++; return d; };
  const frozen = diff(run(true, 1), run(true, 0.3));
  chk('§C1 frozen: two runtimes reading different clocks build IDENTICAL flames', frozen === 0, `${frozen} of ${N * 3} coordinates differ`);
  const learning = diff(run(false, 1), run(false, 0.3));
  seed('§C1 sees the pacing learnt from each runtime\'s own clock', learning > 0, `${learning} of ${N * 3} coordinates differ`);
  chk('§C2 the normal app is untouched: the freeze is OFF unless a compare half sets it', F.FLAME_PACING.frozen === false);
}

// ── §D — the seeded random stream ──
console.log('\n=== D. the seeded random stream ===\n');
{
  const real = Math.random;
  try {
    const reseed = C.installSeededRandom(C.COMPARE_SEED);
    const s1 = Array.from({ length: 8 }, () => Math.random());
    reseed(C.COMPARE_SEED);
    const s2 = Array.from({ length: 8 }, () => Math.random());
    chk('§D1 one seed gives one sequence, and a re-seed restarts it', s1.every((v, i) => v === s2[i]) && s1.every((v) => v >= 0 && v < 1), s1.slice(0, 3).map((v) => v.toFixed(4)).join(' '));
    reseed(C.COMPARE_SEED + 1);
    const s3 = Array.from({ length: 8 }, () => Math.random());
    seed('§D1 sees a different seed (the halves would draw different sequences)', s3.some((v, i) => v !== s1[i]));
  } finally { Math.random = real; }
}

console.log(`\n${fail === 0 ? 'PASS' : 'FAIL'}  comparecheck: ${pass} passed, ${fail} failed\n`);
process.exit(fail === 0 ? 0 : 1);
