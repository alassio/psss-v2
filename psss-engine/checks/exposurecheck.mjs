#!/usr/bin/env node
/**
 * exposurecheck — Phase 58, **the long exposure's laws** (`core/exposure-law.ts`, imports nothing — bare Node).
 *
 *   §A  the half-life → survival law is in SECONDS: one half-life of frames at 60 Hz and at 120 Hz both leave 0.5
 *       (seeded: a frame-counted survival halves the exposure on a 120 Hz screen); Effects follow Speed's step `s` re-times
 *       it exactly (`k(dt)^s = k(dt·s)`); out-of-range half-lives are clamped
 *   §B  the statistics: floor = p20, a = median, ref = p99.7 of the LIT values (seeded: unlit values counted — the median
 *       collapses to the background)
 *   §C  the log-density map: 0 at and below the floor, 1 at ref, monotone (seeded: no black point — faint haze maps above 0,
 *       the probe's grey wash)
 *   §D  the density colour's mix: 0 = the particles' own colour bit-exact, 1 = the palette × v (seeded: the mix applied
 *       twice)
 *
 * ⚠️ **Every clause first FAILS on a seeded defect** (rules §2).
 */
let pass = 0, fail = 0;
const chk = (n, ok, x = '') => { console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${n}${x ? '   ' + x : ''}`); ok ? pass++ : fail++; };
const seed = (n, caught, x = '') => { console.log(`  ${caught ? 'CALIB' : 'CALIBRATION FAIL'}  ${n} — seeded defect ${caught ? 'caught' : 'NOT CAUGHT'}${x ? '   ' + x : ''}`); caught ? pass++ : fail++; };

const L = await import('../src/core/exposure-law.ts');

console.log('\n=== A. the half-life → survival law ===\n');
{
  const after = (hz, survival) => { let v = 1; const n = Math.round(4 * hz); for (let i = 0; i < n; i++) v *= survival(1 / hz); return v; };
  const law = (dt) => L.exposureSurvival(dt, 4);
  const v60 = after(60, law), v120 = after(120, law);
  chk('§A1 one half-life (4 s) leaves 0.5 at 60 Hz and at 120 Hz', Math.abs(v60 - 0.5) < 1e-9 && Math.abs(v120 - 0.5) < 1e-9, `60 Hz ${v60.toFixed(6)}, 120 Hz ${v120.toFixed(6)}`);
  const frames = () => Math.pow(0.5, 1 / (4 * 60));   // seeded: a per-FRAME survival tuned for 60 Hz
  const s120 = after(120, frames);
  seed('§A1 sees a frame-counted survival', Math.abs(s120 - 0.5) > 0.1, `120 Hz leaves ${s120.toFixed(3)}`);
  let worst = 0;
  for (const s of [0, 0.25, 0.5, 1, 2, 3.7]) for (const dt of [1 / 30, 1 / 60, 1 / 144]) {
    worst = Math.max(worst, Math.abs(Math.pow(L.exposureSurvival(dt, 3), s) - L.exposureSurvival(dt * s, 3)));
  }
  chk('§A2 Effects follow Speed: k(dt)^s equals k(dt·s)', worst < 1e-12, `worst ${worst.toExponential(2)}`);
  chk('§A3 half-lives are clamped into 0.5–20 s, a non-finite one to the default',
    L.clampHalfLife(0.01) === L.EXPOSURE_HALF_LIFE_MIN && L.clampHalfLife(999) === L.EXPOSURE_HALF_LIFE_MAX && L.clampHalfLife(NaN) === L.EXPOSURE_HALF_LIFE_DEFAULT);
  chk('§A4 a non-positive or non-finite dt keeps everything (survival 1)', L.exposureSurvival(0, 4) === 1 && L.exposureSurvival(NaN, 4) === 1 && L.exposureSurvival(-1, 4) === 1);
}

console.log('\n=== B. the statistics ===\n');
{
  // 4096 values: 60 % background (0), 40 % lit, spread 1..100; stride 4 like the GPU read-back
  const n = 4096, data = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) data[i * 4] = i < n * 0.6 ? 0 : 1 + 99 * ((i - n * 0.6) / (n * 0.4));
  const s = L.exposureStats(data, 4);
  chk('§B1 floor / median / ref are the lit values\' p20 / p50 / p99.7', !!s && Math.abs(s.floor - 20.8) < 1 && Math.abs(s.a - 50.5) < 1 && s.ref > 99, s ? `floor ${s.floor.toFixed(1)}, a ${s.a.toFixed(1)}, ref ${s.ref.toFixed(1)}` : 'null');
  chk('§B2 nothing lit → null', L.exposureStats(new Float32Array(64), 4) === null);
  // seeded: the statistic taken over ALL values (background included)
  const all = [...data.filter((_, i) => i % 4 === 0)].sort((a, b) => a - b);
  const median = all[Math.floor(0.5 * (all.length - 1))];
  seed('§B1 sees the background counted into the statistic', Math.abs(median - (s?.a ?? 0)) > 10, `the all-values median is ${median}`);
  const g = L.glideStats({ floor: 0, a: 1, ref: 2 }, { floor: 1, a: 3, ref: 6 }, 1, 1);
  chk('§B3 the statistics glide toward a new read (one time constant ≈ 63 %)', Math.abs(g.a - (1 + 2 * (1 - Math.exp(-1)))) < 1e-12);
}

console.log('\n=== C. the log-density map ===\n');
{
  const st = { floor: 0.5, a: 2, ref: 50 };
  const ok0 = L.logDensity(0.2, st) === 0 && L.logDensity(0.5, st) === 0;
  const ok1 = Math.abs(L.logDensity(50, st) - 1) < 1e-12 && L.logDensity(500, st) === 1;
  let mono = true, prev = -1;
  for (let x = 0; x < 60; x += 0.25) { const v = L.logDensity(x, st); if (v < prev - 1e-15) mono = false; prev = v; }
  chk('§C1 0 at and below the black point, 1 at ref and above, monotone between', ok0 && ok1 && mono);
  const noFloor = (x) => Math.log1p(x / st.a) / Math.log1p(st.ref / st.a);   // seeded: the probe's first law
  seed('§C1 sees a log map without a black point (faint haze above 0)', noFloor(0.4) > 0.05, `haze 0.4 → ${noFloor(0.4).toFixed(3)}`);
}

console.log('\n=== D. the density colour\'s mix ===\n');
{
  const own = [0.3, 0.6, 0.9], pal = [1, 0.5, 0.1];
  const m0 = L.densityColourMix(own, pal, 0.7, 0), m1 = L.densityColourMix(own, pal, 0.7, 1);
  chk('§D1 mix 0 is the particles\' own colour, bit-exact', m0[0] === own[0] && m0[1] === own[1] && m0[2] === own[2]);
  chk('§D2 mix 1 is the palette × v', Math.abs(m1[0] - 0.7) < 1e-12 && Math.abs(m1[1] - 0.35) < 1e-12 && Math.abs(m1[2] - 0.07) < 1e-12);
  const twice = L.densityColourMix(L.densityColourMix(own, pal, 0.7, 0.5), pal, 0.7, 0.5);   // seeded
  const once = L.densityColourMix(own, pal, 0.7, 0.5);
  seed('§D2 sees the mix applied twice', Math.abs(twice[0] - once[0]) > 1e-3);
}

console.log('\n=== D2. Trail on Top ===\n');
{
  chk('§D3 Trail on Top 0 adds nothing; the default is 0.5; a bright trail saturates at the mix, never above it',
    L.trailOnTopValue(5, 0) === 0 && L.TRAIL_ON_TOP_DEFAULT === 0.5 && L.trailOnTopValue(1e9, 0.5) <= 0.5 && L.trailOnTopValue(1e9, 0.5) > 0.499);
  const raw = (x, top) => top * x;   // seeded: the trail added linearly (a bright trail drives the sum far past white)
  seed('§D3 sees a linear trail', raw(5, 0.5) > 1);
}

console.log('\n=== E. paper and ink (58.H) ===\n');
{
  const P = await import('../src/post-processors/paper-ink.ts');
  const paper = 0.96;
  chk('§E1 a black pixel is plain paper (the Reel\'s black transition is a paper pause, not a dark flash)', P.paperInkValue(paper, 0, 0.1, 3) === paper);
  const dense = P.paperInkValue(paper, 1, 0.1, 3), denser = P.paperInkValue(paper, 2, 0.1, 3);
  chk('§E2 brighter figure → denser ink, exponentially (Beer–Lambert)', denser < dense && Math.abs(denser / paper - (dense / paper) ** 2) < 1e-12,
    `d = 1 → ${dense.toFixed(4)}, d = 2 → ${denser.toFixed(4)}`);
  const linear = (pp, d, ink, k) => pp * Math.max(0, 1 - k * d * (1 - ink));   // seeded: a linear ink
  seed('§E2 sees a LINEAR ink (it clips to black instead of saturating)', linear(paper, 2, 0.1, 3) === 0);
  chk('§E3 an ink that reflects everything leaves the paper', P.paperInkValue(paper, 5, 1, 3) === paper);
  const n = P.normalisePaperInk({ paper: 'bogus', ink: 'bogus', density: 99 });
  chk('§E4 a stored block is normalised (unknown paper / ink → the defaults, density clamped)', !!n && n.paper === 'warm' && n.ink === 'blueblack' && n.density === 8);
}

console.log('\n=== F. the mandala layer (58.F) ===\n');
{
  const M = await import('../src/post-processors/mandala-layer.ts');
  const cfg = { strength: 0.25, folds: 7, scale: 0.12, drift: 0.05 };
  let lo = Infinity, hi = -Infinity;
  for (let x = -400; x <= 400; x += 25) for (let y = -400; y <= 400; y += 25) { const v = M.mandalaValue(x, y, 3, cfg, 800); lo = Math.min(lo, v); hi = Math.max(hi, v); }
  chk('§F1 the pattern stays in [0, 1] and spans it (rosettes, not a flat wash)', lo >= 0 && hi <= 1 && hi - lo > 0.8, `range ${lo.toFixed(3)}..${hi.toFixed(3)}`);
  // the deposit law: strength·(1 − d) per frame into a trail keeping d settles at exactly `strength`
  const settle = (d, gain) => { let v = 0; for (let i = 0; i < 40000; i++) v = v * d + gain; return v; };   // 0.999^40000 ≈ 4e-18: settled
  const ok = [0, 0.5, 0.9, 0.98, 0.999].every((d) => Math.abs(settle(d, 0.25 * (1 - d)) - 0.25) < 1e-3);
  chk('§F2 drawn at strength × (1 − survival), the layer settles at Strength whatever the trail length', ok);
  seed('§F2 sees the layer drawn at full strength every frame (50× at d = 0.98)', settle(0.98, 0.25) > 10, `settles at ${settle(0.98, 0.25).toFixed(1)}`);
  chk('§F3 strength 0 or a garbage block is off (null)', M.normaliseMandala({ strength: 0 }) === null && M.normaliseMandala(null) === null);

  // the colours (owner): own palette, colour by pattern / angle / radius, colour drift
  const C = M.mandalaColourCoord, mv = 800;
  let exact = true;
  for (let x = -400; x <= 400; x += 50) for (let y = -400; y <= 400; y += 50) { const v = M.mandalaValue(x, y, 3, cfg, mv); if (C(v, x, y, cfg, mv, 0) !== v) exact = false; }
  chk('§F4 the default colouring with no drift looks the palette up by the pattern value EXACTLY (an existing mandala is untouched)', exact);
  const ang = { ...cfg, colourBy: 'angle' };
  const seam = Math.abs(C(0.5, -100, 1e-6, ang, mv, 0) - C(0.5, -100, -1e-6, ang, mv, 0));
  chk('§F5 Angle: no seam where the angle wraps (left of the centre)', seam < 1e-3, `jump ${seam.toExponential(1)}`);
  const naive = (x, y) => Math.min(1, Math.max(0, Math.atan2(y, x) / Math.PI + 1));   // seeded: the same coordinate, unmirrored (the LUT clamps)
  seed('§F5 sees a seam when the palette is not mirrored', Math.abs(naive(-100, 1e-6) - naive(-100, -1e-6)) > 0.5);
  const rad = { ...cfg, colourBy: 'radius' };
  let mono = true; for (let r = 1; r < 0.25 * mv; r += 5) if (!(C(0.5, r + 5, 0, rad, mv, 0) > C(0.5, r, 0, rad, mv, 0))) mono = false;
  chk('§F6 Radius: the colour climbs steadily from the centre over its first pass (a quarter of the shorter side)', mono && Math.abs(C(0.5, 0.25 * mv, 0, rad, mv, 0) - 1) < 1e-9);
  const moved = C(0.3, 10, 10, cfg, mv, 0.25) !== C(0.3, 10, 10, cfg, mv, 0);
  const wraps = [0.1, 0.7, 1.3].every((u) => Math.abs(M.mirrorRamp(u + 2) - M.mirrorRamp(u)) < 1e-12);
  chk('§F7 Colour Drift moves the colours, and its phase wraps every 2 passes without a jump', moved && wraps);
  const n1 = M.normaliseMandala({ strength: 0.3, colourBy: 'bogus', colourDrift: 99, palette: '' });
  const n0 = M.normaliseMandala({ strength: 0.3 });
  chk('§F8 a stored block is normalised (unknown Colour By and an empty palette dropped, the drift clamped to ±12) and a block without colours gains none',
    !!n1 && !('colourBy' in n1) && !('palette' in n1) && n1.colourDrift === 12 && !!n0 && !('colourBy' in n0) && !('palette' in n0) && !('colourDrift' in n0),
    JSON.stringify(n1));
}

console.log('\n=== G. no GPU round trips on the per-frame path (performance round 2026-12-11) ===\n');
{
  // ⚠️ A blend-function / equation `getParameter` is a SYNCHRONOUS round trip to the GPU process: measured 50–140 µs apiece in
  // Edge on the Radeon 8060S (bindings, viewport, `isEnabled`: ≤ 0.7 µs). The exposure's `save()` ran six of them three or
  // four times a frame (its CPU section read 2.8–6.7 ms); the mandala six once.
  const { readFileSync } = await import('node:fs');
  const src = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const BLENDQ = /getParameter\(\s*gl\.BLEND_(SRC|DST|EQUATION)/;
  const files = ['post-processors/long-exposure.ts', 'post-processors/mandala-layer.ts'];
  const hits = files.filter((f) => BLENDQ.test(src(f)));
  chk('§G1 neither the exposure nor the mandala queries the blend function or equation (a GPU round trip each)', hits.length === 0, hits.join(', ') || 'none');
  seed('§G1 sees a re-added blend query', BLENDQ.test(src(files[0]) + '\nconst x = gl.getParameter(gl.BLEND_SRC_RGB);'));
  // The mandala leaves the blend FUNCTION additive on the contract that the next draw sets its own: in main.ts nothing may
  // draw between `mandalaLayer.draw(` and the particle pass's `gl.blendFunc(`.
  const main = src('main.ts');
  const DRAW = /drawArrays|drawElements|\.render\(|renderOverlay\(|\.present\(|\.draw\(/;
  const between = (m) => { const i = m.indexOf('mandalaLayer.draw('); const j = m.indexOf('gl.blendFunc(', i); return i < 0 || j < 0 ? null : m.slice(m.indexOf('\n', i), j); };
  const gap = between(main);
  chk('§G2 nothing draws between the mandala and the particle pass\'s own blendFunc (the contract that lets it skip the query)',
    gap !== null && !DRAW.test(gap), gap === null ? 'anchors NOT FOUND' : `${gap.split('\n').length} lines between`);
  const seeded = main.replace('mandalaLayer.draw(', 'mandalaLayer.draw(').replace(/(perfHud\?\.end\('mandala'\);)/, '$1\n      ribbonRenderer.render(state);');
  seed('§G2 sees a draw inserted after the mandala', (() => { const g = between(seeded); return g !== null && DRAW.test(g); })());
  chk('§G3 the mandala keeps the blend EQUATION at FUNC_ADD (the engine\'s global invariant)', /gl\.blendEquation\(gl\.FUNC_ADD\)/.test(src(files[1])));
}

console.log(`\n${fail ? 'FAIL' : 'PASS'}  exposurecheck: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
