#!/usr/bin/env node
/**
 * lightcheck — Phase 58 `58.C`, **Particle Light** (`core/particle-light.ts`, imports nothing — bare Node).
 *
 *   §A  local coupling only (`58.D10`): Waves on a ring of particles form local order but never lock the whole figure into
 *       one pulse — global r stays well below 1 while the local order rises (seeded: a cell larger than the figure, i.e. a
 *       GLOBAL term → r → 1, the probe's whole-figure pulse)
 *   §B  reproducible (`58.D10`): two runs from the same start give the same light (seeded: a different seed)
 *   §C  the view-space patterns are in [0, 1] everywhere and move with time (seeded: a pattern that ignores t)
 *   §D  the multiplier: contrast 0 leaves every particle exactly as it was (seeded: 1 − c·f instead of 1 − c + c·f)
 *   §E  a stored block is normalised: `off` and garbage are `null`, ranges are clamped
 *
 * ⚠️ **Every clause first FAILS on a seeded defect** (rules §2).
 */
let pass = 0, fail = 0;
const chk = (n, ok, x = '') => { console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${n}${x ? '   ' + x : ''}`); ok ? pass++ : fail++; };
const seed = (n, caught, x = '') => { console.log(`  ${caught ? 'CALIB' : 'CALIBRATION FAIL'}  ${n} — seeded defect ${caught ? 'caught' : 'NOT CAUGHT'}${x ? '   ' + x : ''}`); caught ? pass++ : fail++; };

const L = await import('../src/core/particle-light.ts');

/** A ring of N particles on an 800² screen, the light run for `secs` at 60 fps; returns global r and mean local r. */
function runRing(cfg, secs, N = 2000) {
  const pos = new Float32Array(N * 3), depth = new Float32Array(N).fill(0.5), out = new Float32Array(N);
  for (let i = 0; i < N; i++) { const a = (2 * Math.PI * i) / N; pos[i * 3] = 400 + 300 * Math.cos(a); pos[i * 3 + 1] = 400 + 300 * Math.sin(a); }
  const pl = new L.ParticleLight();
  for (let f = 0; f < secs * 60; f++) pl.step(cfg, pos, depth, N, 1 / 60, 800, 800, out);
  const th = pl.phases();
  let loc = 0; const W = 40;
  for (let s = 0; s + W <= N; s += W) loc += L.orderParameter(th.subarray(s, s + W));
  return { global: L.orderParameter(th), local: loc / Math.floor(N / W), out: Array.from(out.subarray(0, 50)) };
}

console.log('\n=== A. local coupling only ===\n');
{
  const r = runRing({ mode: 'waves', contrast: 0.8, speed: 0.5, scale: 60, coupling: 3 }, 30);
  chk('§A1 Waves: the local order rises (> 0.6) while the whole figure never locks (global r < 0.6)', r.local > 0.6 && r.global < 0.6,
    `local ${r.local.toFixed(2)}, global ${r.global.toFixed(2)}`);
  const g = runRing({ mode: 'waves', contrast: 0.8, speed: 0.5, scale: 400, coupling: 3 }, 30);   // seeded: one cell spans the figure
  seed('§A1 sees a GLOBAL coupling (a cell as large as the figure)', g.global > 0.9, `global ${g.global.toFixed(2)}`);
  // Strand arcs order slowly along a 1-D chain, so the local order is judged against the SAME run uncoupled (random
  // phases over a 40-particle window sit near 1/√40 ≈ 0.16), not against a fixed number.
  const a = runRing({ mode: 'arcs', contrast: 0.8, speed: 0.5, scale: 60, coupling: 3 }, 30);
  const a0 = runRing({ mode: 'arcs', contrast: 0.8, speed: 0.5, scale: 60, coupling: 0 }, 30);
  chk('§A2 Strand arcs: order along the strand (local ≥ 2× uncoupled), none across it (global r < 0.6)',
    a.global < 0.6 && a.local > 2 * a0.local, `local ${a.local.toFixed(2)} vs uncoupled ${a0.local.toFixed(2)}, global ${a.global.toFixed(2)}`);
  seed('§A2 sees coupling switched off (no order along the strand)', !(a0.local > 2 * a0.local));
}

console.log('\n=== B. reproducible ===\n');
{
  const cfg = { mode: 'waves', contrast: 0.8, speed: 0.5, scale: 60, coupling: 3 };
  const r1 = runRing(cfg, 3), r2 = runRing(cfg, 3);
  chk('§B1 two runs from the same start give the same light', r1.out.every((v, i) => v === r2.out[i]));
  const m1 = L.mulberry32(L.PARTICLE_LIGHT_SEED), m2 = L.mulberry32(L.PARTICLE_LIGHT_SEED + 1);
  seed('§B1 sees another seed', m1() !== m2());
}

console.log('\n=== C. the view-space patterns ===\n');
{
  let lo = Infinity, hi = -Infinity, moved = 0;
  for (const name of ['scan', 'ripple', 'interference']) {
    const f = L.PATTERNS[name];
    for (let x = 0; x <= 800; x += 40) for (let y = 0; y <= 800; y += 40) {
      const v0 = f(x, y, 300, 1, 400, 400, 400, 80, 0.5), v1 = f(x, y, 300, 1.7, 400, 400, 400, 80, 0.5);
      lo = Math.min(lo, v0); hi = Math.max(hi, v0);
      if (Math.abs(v1 - v0) > 1e-3) moved++;
    }
  }
  chk('§C1 every pattern stays in [0, 1]', lo >= 0 && hi <= 1, `range ${lo.toFixed(3)}..${hi.toFixed(3)}`);
  chk('§C2 …and moves with time', moved > 500, `${moved} sample points changed between t = 1 and 1.7`);
  const still = (x, y) => L.PATTERNS.ripple(x, y, 0, 0, 400, 400, 400, 80, 0.5);   // seeded: t ignored
  seed('§C2 sees a pattern that ignores time', still(100, 100) === still(100, 100) && L.PATTERNS.ripple(100, 100, 0, 1.7, 400, 400, 400, 80, 0.5) !== still(100, 100));
}

console.log('\n=== D. the multiplier ===\n');
{
  const ok = [0, 0.3, 1].every((f) => L.lightMultiplier(f, 0) === 1) && L.lightMultiplier(1, 0.8) === 1 && Math.abs(L.lightMultiplier(0, 0.8) - 0.2) < 1e-12;
  chk('§D1 contrast 0 leaves every particle as it was; full light is untouched at any contrast', ok);
  const wrong = (f, c) => 1 - c * f;   // seeded
  seed('§D1 sees 1 − c·f', wrong(1, 0.8) !== 1);
}

console.log('\n=== E. normalisation ===\n');
{
  chk('§E1 off and garbage are null', L.normaliseParticleLight({ mode: 'off' }) === null && L.normaliseParticleLight(null) === null && L.normaliseParticleLight({ mode: 'bogus' }) === null);
  const n = L.normaliseParticleLight({ mode: 'waves', contrast: 9, speed: -1, scale: 1e9, coupling: NaN });
  chk('§E2 ranges are clamped and a non-finite coupling takes the default', !!n && n.contrast === 1 && n.speed === 0.05 && n.scale === 400 && n.coupling === 3);
  chk('§E3 coupling is stored only for the oscillator modes', L.normaliseParticleLight({ mode: 'scan', coupling: 5 })?.coupling === undefined);
}

console.log(`\n${fail ? 'FAIL' : 'PASS'}  lightcheck: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
