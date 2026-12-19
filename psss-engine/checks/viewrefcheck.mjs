#!/usr/bin/env node
/**
 * viewrefcheck — **2D Image Rotation's view reference** (`core/view-ref.ts`): while the finished image rotates, the
 * engine renders a SQUARE canvas as large as the view's diagonal and the page rotates and clips it, so every subsystem
 * that sizes itself from the canvas reads the VIEW through `VIEW_REF` instead. This holds the figure half of that
 * promise under bare Node — the figure lands on the SAME view pixels (relative to the centre) on the enlarged canvas.
 *
 *   §A  every library preset, through BOTH routes the browser takes: `init` at the square (a preset that boots with the
 *       rotation on) and `init` at the view followed by `resize` to the square (switching it on). Mean shift of the
 *       on-view points ≤ 0.01 px. A preset whose figure RESAMPLES AT RANDOM (two runs at the same size differ — the
 *       escape-time sets) cannot be compared point for point; its on-view RMS spread must agree within 1 % instead.
 *   §B  seeded: a subsystem ignoring `sumScale` (the perspective — the defect this file was written after: `resize()`
 *       recomputed it from the canvas and the figure shrank 3.5 % in the browser), or ignoring `sx`/`sy` (the fit)
 *   §C  `setViewRef` is the exact identity when the canvas IS the view (every factor 1, so no preset moves by a bit —
 *       the golden hash holds the rest); it reports a change, and `resizeAll` rebuilds on it (the square keeps its
 *       size when the panel turns from portrait to landscape, so a size-only guard would skip the refit)
 *
 * ⚠️ **NOT covered here, and stated in the technical manual:** the fixed 512² simulations (fluid, physarum, dye) and
 * the pixel-sized quantities (particle size, bloom, the dye's injection radius) are deliberately NOT referenced.
 * ⚠️ **Every clause first FAILS on a seeded defect** (rules §2).
 */
import { readFileSync } from 'node:fs';

let pass = 0, fail = 0, calib = 0;
const chk = (n, ok, x = '') => { console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${n}${x ? '   ' + x : ''}`); ok ? pass++ : fail++; };
const seed = (n, caught, x = '') => { console.log(`  ${caught ? 'CALIB' : 'CALIBRATION FAIL'}  ${n} — seeded defect ${caught ? 'caught' : 'NOT CAUGHT'}${x ? '   ' + x : ''}`); caught ? calib++ : fail++; };

const { LissajousGenerator } = await import('../src/generators/lissajous.ts');
const { ATTRACTOR_PRESETS } = await import('../src/generators/attractors.ts');
const { loadLibrary } = await import('../src/presets/library.ts');
const { PresetManager } = await import('../src/presets/manager.ts');
const { resolveFigureType } = await import('../src/generators/figure-types.ts');
const { VIEW_REF, setViewRef } = await import('../src/core/view-ref.ts');

const legacy = readFileSync(new URL('../public/psss_presets.json', import.meta.url), 'utf8');
const mgr = new PresetManager();
loadLibrary(mgr, JSON.parse(legacy.slice(legacy.indexOf('{')).replace(/;\s*$/, '')));
const all = mgr.list().map((n) => mgr.get(n));
// One run per distinct FIGURE: many presets differ only in overlays the generator never reads (a 2.5× saving).
const figKey = (p) => JSON.stringify([p.generators, p.fractal ?? null, p.overlay?.attractorIndex ?? -1, p.overlay?.attractorBlend ?? null, p.metadata.designResolution ?? null]);
const seen = new Set(), presets = all.filter((p) => { const k = figKey(p); if (seen.has(k)) return false; seen.add(k); return true; });

const VIEW = { width: 640, height: 800 }, BIG = { width: 1024, height: 1024 };
const FRAMES = 6;

/**
 * The figure's positions over FRAMES frames. `via`: 'init' = built at `size`; 'resize' = built at the VIEW and resized
 * to `size` after one frame (the browser switching the rotation on); 'plain' = built at the view, one extra frame (the
 * 'resize' route's reference, frame-aligned). `tamper` runs after each `setViewRef` (the seeded defects).
 */
function run(p, size, via, tamper) {
  const ov = p.overlay ?? {}, idx = ov.attractorIndex ?? -1;
  const g = new LissajousGenerator();
  const at = via === 'init' ? size : VIEW;
  setViewRef(at.width, at.height, VIEW.width, VIEW.height); tamper?.();
  g.init({
    type: resolveFigureType(p.generators.type, p.generators ?? {}).type,
    particleCount: p.generators.particleCount ?? 500,
    ...(p.generators.lsystem !== undefined ? { lsystem: p.generators.lsystem } : {}),
    ...(p.generators.fieldLines !== undefined ? { fieldLines: p.generators.fieldLines } : {}),
    ...(p.generators.chords !== undefined ? { chords: p.generators.chords } : {}),   // Phase 60
    waves: p.generators.waves ?? [], waveSpeed: p.generators.waveSpeed ?? 0.05,
    rotation: p.generators.rotation ?? [0, 0, 0], angle: p.generators.angle ?? [0, 0, 0],
    colorBase: p.generators.colorBase ?? [128, 128, 128], colorAmp: p.generators.colorAmp ?? [128, 128, 128],
    colorFreq: p.generators.colorFreq ?? [0.1, 0.1, 0.1], colorShift: p.generators.colorShift ?? [0.1, 0.1, 0.1],
    designResolution: p.metadata.designResolution ?? { width: 100, height: 100 },
  }, at);
  if (p.fractal) g.setAttractor({ type: p.fractal.type, params: p.fractal.params, blend: p.fractal.blend, bounds: p.fractal.bounds });
  else if (idx >= 0) {
    const ap = ATTRACTOR_PRESETS[idx];
    g.setAttractor({ type: ap.type, params: ap.params, blend: ov.attractorBlend ?? 0.6, bounds: ap.bounds, ...(ap.maxIter !== undefined ? { maxIter: ap.maxIter } : {}) });
  }
  if (via !== 'init') {
    g.update(16.667);
    if (via === 'resize') { setViewRef(size.width, size.height, VIEW.width, VIEW.height); tamper?.(); g.resize(size.width, size.height, true); }
  }
  const out = [];
  for (let f = 0; f < FRAMES; f++) { g.update(16.667); const s = g.getState(); out.push({ P: Float32Array.from(s.positions.subarray(0, s.count * 3)), W: size.width, H: size.height }); }
  setViewRef(1, 1, 1, 1);
  return out;
}

/** Mean shift of the points that land in (or near) the view, relative to each canvas's centre; and each run's RMS spread. */
function compare(a, b) {
  let sum = 0, n = 0, sa = 0, sb = 0, na = 0, nb = 0;
  const inView = (x, y) => Math.abs(x) <= VIEW.width / 2 + 40 && Math.abs(y) <= VIEW.height / 2 + 40;
  for (let f = 0; f < a.length; f++) {
    const A = a[f].P, B = b[f].P;
    if (A.length !== B.length) return { mean: Infinity, rmsA: 0, rmsB: 0 };
    for (let i = 0; i < A.length; i += 3) {
      const parkedA = A[i] === 0 && A[i + 1] === 0, parkedB = B[i] === 0 && B[i + 1] === 0;   // unwritten / culled slots
      const ax = A[i] - a[f].W / 2, ay = A[i + 1] - a[f].H / 2, bx = B[i] - b[f].W / 2, by = B[i + 1] - b[f].H / 2;
      if (!parkedA && Number.isFinite(ax + ay) && inView(ax, ay)) { sa += ax * ax + ay * ay; na++; }
      if (!parkedB && Number.isFinite(bx + by) && inView(bx, by)) { sb += bx * bx + by * by; nb++; }
      if (parkedA !== parkedB) { sum += 1e3; n++; continue; }   // parked in one run only: a real difference
      if (parkedA || !Number.isFinite(ax + ay + bx + by) || !inView(ax, ay)) continue;
      sum += Math.hypot(ax - bx, ay - by); n++;
    }
  }
  return { mean: n ? sum / n : 0, rmsA: na ? Math.sqrt(sa / na) : 0, rmsB: nb ? Math.sqrt(sb / nb) : 0 };
}
const same = (a, b) => a.every((f, k) => f.P.length === b[k].P.length && f.P.every((v, i) => Object.is(v, b[k].P[i]) || (Number.isNaN(v) && Number.isNaN(b[k].P[i]))));

console.log('\n=== A. the figure lands on the same view pixels on the enlarged canvas ===\n');
const t0 = Date.now();
const bad = { init: [], resize: [] }, random = [], randomBad = [];
for (const p of presets) {
  const plainInit = run(p, VIEW, 'init');
  if (!same(plainInit, run(p, VIEW, 'init'))) {
    // resamples at random: the spread must agree (both routes)
    const r1 = compare(plainInit, run(p, BIG, 'init')), r2 = compare(run(p, VIEW, 'plain'), run(p, BIG, 'resize'));
    random.push(p.metadata.name);
    for (const r of [r1, r2]) if (!(Math.abs(r.rmsB / r.rmsA - 1) <= 0.01)) randomBad.push(`${p.metadata.name} rms ${r.rmsA.toFixed(1)} vs ${r.rmsB.toFixed(1)}`);
    continue;
  }
  const ri = compare(plainInit, run(p, BIG, 'init'));
  if (!(ri.mean <= 0.01)) bad.init.push(`${p.metadata.name} (${ri.mean.toFixed(3)} px)`);
  const rr = compare(run(p, VIEW, 'plain'), run(p, BIG, 'resize'));
  if (!(rr.mean <= 0.01)) bad.resize.push(`${p.metadata.name} (${rr.mean.toFixed(3)} px)`);
}
const nDet = presets.length - random.length;
chk(`§A1 booting ON (init at the square): all ${nDet} deterministic figures (of ${all.length} presets) land within 0.01 px`, bad.init.length === 0, bad.init.slice(0, 5).join(', ') || `${nDet} presets`);
chk(`§A2 switching ON (init at the view, then resize): all ${nDet} land within 0.01 px`, bad.resize.length === 0, bad.resize.slice(0, 5).join(', ') || `${nDet} presets`);
chk('§A3 the presets that resample at random keep their spread within 1 % on both routes', randomBad.length === 0, randomBad.slice(0, 4).join('; ') || `${random.length} presets`);
// ⚠️ The random set is the escape-time figures (15 when written). A much larger set means the same-size reference
// itself went nondeterministic, and §A1/§A2 would then be comparing almost nothing.
chk('§A4 the random-resampling set stays small (the point-for-point comparison still covers the library)', random.length <= 30, `${random.length} of ${presets.length} figures`);
console.log(`  (${((Date.now() - t0) / 1000).toFixed(1)} s)`);

console.log('\n=== B. seeded: a subsystem that ignores part of the reference ===\n');
{
  const probe = all.filter((p) => ['Cylinder', 'Quader', 'Pipes', 'Lorenz Twin Lobes Interference'].includes(p.metadata.name));
  const worst = (tamper) => Math.max(...probe.map((p) => compare(run(p, VIEW, 'plain'), run(p, BIG, 'resize', tamper)).mean));
  const s1 = worst(() => { VIEW_REF.sumScale = 1; }), s2 = worst(() => { VIEW_REF.sx = 1; VIEW_REF.sy = 1; });
  seed('§B1 the perspective read from the CANVAS (sumScale ignored — the shipped resize() defect)', s1 > 0.01, `${s1.toFixed(2)} px`);
  seed('§B2 the fit read from the CANVAS (sx / sy ignored)', s2 > 0.01, `${s2.toFixed(2)} px`);
  chk('§B3 the probe set is the four named presets (a renamed one must not shrink the calibration)', probe.length === 4, `${probe.length}`);
}

console.log('\n=== C. the identity, the change flag, the guard ===\n');
{
  setViewRef(1, 1, 1, 1);
  const c1 = setViewRef(1920, 1080, 1920, 1080);
  chk('§C1 canvas = view: every factor exactly 1, and no change reported', VIEW_REF.scale === 1 && VIEW_REF.sumScale === 1 && VIEW_REF.sx === 1 && VIEW_REF.sy === 1 && c1 === false, JSON.stringify(VIEW_REF));
  const c2 = setViewRef(1024, 1024, 640, 800), c3 = setViewRef(1024, 1024, 800, 640);
  chk('§C2 a turned view under the SAME square reports a change (so resizeAll must refit)', c2 === true && c3 === true && VIEW_REF.sx === 800 / 1024, JSON.stringify(VIEW_REF));
  setViewRef(1, 1, 1, 1);
  const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const guard = /const viewChanged = setViewRef\([^;]+;[\s\S]{0,2500}?if \(w !== canvas\.width \|\| h !== canvas\.height \|\| viewChanged\) \{[\s\S]{0,200}?generator\.resize\(w, h, viewChanged\)/.test(main);
  chk('§C3 resizeAll rebuilds on a view change, and forces the generator\'s refit', guard);
  seed('§C3 calibration: the guard without `|| viewChanged` does not match', !/if \(w !== canvas\.width \|\| h !== canvas\.height \|\| viewChanged\)/.test(main.replace('|| viewChanged) {', ') {')));
}

console.log(`\n${fail ? 'FAIL' : 'PASS'}  viewrefcheck: ${pass} passed, ${fail} failed, ${calib} calibrated`);
process.exitCode = fail ? 1 : 0;
