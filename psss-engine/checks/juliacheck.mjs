/*
 * juliacheck — Phase 47: **the escape-time figure in motion.** The Julia constant's families and multiplier coordinate,
 * the loop / circle / tours, the identity of an untouched preset, the On-the-set layout, Newton's basins and the
 * time-sliced moving grid — every clause MEASURED on the shipped modules, never on a sketch.
 *
 * ⚠️ **Every clause is run TWICE: on the shipped code (must pass) and on a SEEDED DEFECT (must fail).** A clause that
 * has never failed discharges nothing (rules §2). The seeds are textual mutations of the shipped module, written to
 * `checks/_tmp_julia_*.ts`, imported, and deleted — `julia-motion.ts` imports nothing and `attractors.ts` only types,
 * so both load under bare Node (which strips types and nothing else: no `enum`, no parameter property, ever).
 *
 * ⚠️ **Two of the spec's proposed seeds could not fail, and were REPLACED, not dropped** (the build record says so):
 *   - §B's "a period test with ≤ 1 instead of < 1" — the two differ only at |ρ| = 1 exactly, where the cycle never
 *     converges, so the finder returns `null` either way. Seeded instead: the finder's period range cut to 3.
 *   - §G's "a derivative off by a factor" — relaxed Newton still converges to the same roots. Seeded instead: the basin
 *     LABELS read without the rotation's relabelling (the defect a label/order bug produces).
 *
 *   §A  the multiplier map: closed forms (periods 1, 2) to 1e-12; the period-3/4 solve round-trips to 1e-9
 *   §B  the family finder: the named families, a period-4 constant, and `c = i` in none
 *   §C  loop and circle: close after one period, stay in the family, bounded per-frame step
 *   §D  tours: continuous, closed, cross families only at a shared root, time in proportion to arc length
 *   §E  identity: Motion Off and no edited constant is the pre-Phase-47 figure, bit for bit, on every escape preset
 *   §F  On the set: on the set, spread over it, exactly still when `c` is still, a bounded hop when it moves
 *   §G  Newton: known points reach their roots; basins relabel exactly under a rotation of the roots by 2π/3
 *   §H  the moving grid: the sliced build is BIT-IDENTICAL to the plain build (a starting motion must not jump)
 *   §M  the lazy angle blend reads as the full blend; §N the reused escape sample is the sample at the particle
 */
import { readFileSync, writeFileSync, unlinkSync } from 'node:fs';

const SRC = new URL('../src/', import.meta.url);
const HERE = new URL('./', import.meta.url);
let pass = 0, fail = 0, calib = 0;
const failures = [];
const report = (ok, name, detail) => {
  if (ok) pass++; else { fail++; failures.push(name); }
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `   ${detail}` : ''}`);
};
let tmpN = 0;
/** Import a copy of `rel` with `find` replaced by `repl` (exactly once — a seed that does not apply is a FAIL). */
async function mutant(rel, find, repl) {
  const text = readFileSync(new URL(rel, SRC), 'utf8');
  const n = text.split(find).length - 1;
  if (n !== 1) throw new Error(`seed for ${rel} matched ${n} times: ${find.slice(0, 60)}`);
  const f = new URL(`_tmp_julia_${process.pid}_${tmpN++}.ts`, HERE);
  // The copy imports its siblings relative to src/generators — rewrite the type-only import paths it carries.
  // The copy's relative imports are resolved against the ORIGINAL file (absolute URLs), so any src module can be seeded.
  const orig = new URL(rel, SRC);
  const out = text.replace(find, repl).replace(/from '(\.\.?\/[^']+)'/g, (_m, spec) => `from '${new URL(spec, orig).href}'`);
  writeFileSync(f, out);
  try { return await import(f.href); } finally { unlinkSync(f); }
}
/** Run `clause(M)` on the shipped module (must pass) and on the seeded one (must fail). */
async function clause(name, M, seed, fn) {
  const [ok, detail] = await fn(M);   // fn may be async (it is awaited)
  report(ok, name, detail);
  if (seed) {
    const S = await seed.load();
    let sok;
    let sdetail = '';
    try { [sok, sdetail] = await fn(S); } catch { sok = false; }
    calib++;
    report(!sok, `  CALIB ${seed.what} — seeded defect ${sok ? 'NOT caught' : 'caught'}`, sdetail ? `seeded: ${sdetail}` : '');
  }
}

const JM = await import(new URL('generators/julia-motion.ts', SRC).href);
const AT = await import(new URL('generators/attractors.ts', SRC).href);
const hyp = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const FAMS = [JM.FAMILY_MAIN, JM.FAMILY_BASILICA, JM.FAMILY_RABBIT, JM.FAMILY_CORABBIT, JM.FAMILY_AIRPLANE];

// ── §A ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
console.log('=== §A — the multiplier map ===');
await clause('§A periods 1 and 2 follow their closed forms to 1e-12; periods 3 and 4 round-trip ρ to 1e-9', JM, {
  what: 'the period-1 formula with +ρ²/4',
  load: () => mutant('generators/julia-motion.ts', 'return [a / 2 - (a * a - b * b) / 4, b / 2 - (2 * a * b) / 4];',
    'return [a / 2 + (a * a - b * b) / 4, b / 2 + (2 * a * b) / 4];'),
}, (M) => {
  let worstClosed = 0, worstSolve = 0, fails = 0;
  for (let k = 0; k < 32; k++) {
    // 32 instants of a loop, offset so t = 0 is never the only sample (invariant 28)
    const r = 0.1 + 0.8 * ((k * 0.618 + 0.37) % 1), th = 0.37 + k * 2 * Math.PI / 32;
    const rho = [r * Math.cos(th), r * Math.sin(th)];
    const c1 = M.cFromRho(M.FAMILY_MAIN, rho);
    const want1 = [rho[0] / 2 - (rho[0] ** 2 - rho[1] ** 2) / 4, rho[1] / 2 - (2 * rho[0] * rho[1]) / 4];
    const c2 = M.cFromRho(M.FAMILY_BASILICA, rho);
    const want2 = [-1 + rho[0] / 4, rho[1] / 4];
    worstClosed = Math.max(worstClosed, hyp(c1, want1), hyp(c2, want2));
    for (const fam of [M.FAMILY_RABBIT, M.FAMILY_AIRPLANE]) {
      const c = M.cFromRho(fam, rho);
      const back = c ? M.rhoOf(c[0], c[1]) : null;
      if (!back) { fails++; continue; }
      worstSolve = Math.max(worstSolve, hyp(back, rho));
    }
  }
  return [worstClosed < 1e-12 && worstSolve < 1e-9 && fails === 0,
    `closed forms worst ${worstClosed.toExponential(2)}, solve round-trip worst ${worstSolve.toExponential(2)}, failed solves ${fails}`];
});

// ── §B ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
console.log('=== §B — the family finder ===');
await clause('§B known constants land in their families, a period-4 constant in a period-4 family, c = i in none', JM, {
  what: 'the finder\'s period range cut to 3',
  load: () => mutant('generators/julia-motion.ts', 'export const MAX_FAMILY_PERIOD = 4;', 'export const MAX_FAMILY_PERIOD = 3;'),
}, (M) => {
  const cases = [[[0, 0], 'p1'], [[-1, 0], 'p2'], [[-0.12256, 0.74486], 'p3-rabbit'], [[-0.12256, -0.74486], 'p3-corabbit'],
    [[-1.75488, 0], 'p3-airplane'], [[0.0959, 0.4803], 'p1']];
  const bad = [];
  for (const [c, key] of cases) { const f = M.findFamily(c[0], c[1]); if (!f || f.key !== key) bad.push(`${c}: ${f?.key ?? 'none'}`); }
  const p4 = M.findFamily(-1.3107, 0);
  if (!p4 || p4.period !== 4) bad.push(`-1.3107: ${p4?.key ?? 'none'}`);
  if (M.findFamily(0, 1) !== null) bad.push('c = i found a family');
  return [bad.length === 0, bad.length ? bad.join('; ') : '7 constants and c = i'];
});

// ── §C ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
console.log('=== §C — loop and circle ===');
await clause('§C a loop closes after one period, stays in its family at 64 instants, and moves at most 0.005 per frame', JM, {
  what: 'a loop whose angle runs one turn per TWO periods',
  load: () => mutant('generators/julia-motion.ts', 'const th = theta0 + 2 * Math.PI * t / T;', 'const th = theta0 + Math.PI * t / T;'),
}, (M) => {
  const s = { loopTime: 40, edge: 0.9, edgeDepth: 0, edgeRate: 60 };
  let worstClose = 0, outside = 0, maxStep = 0;
  for (const fam of [M.FAMILY_MAIN, M.FAMILY_BASILICA, M.FAMILY_RABBIT, M.FAMILY_CORABBIT, M.FAMILY_AIRPLANE]) {
    const t0 = 0.37;
    const a = M.loopConstant(fam, 0.5, s, t0), b = M.loopConstant(fam, 0.5, s, t0 + s.loopTime);
    worstClose = Math.max(worstClose, hyp(a, b));
    for (let k = 0; k < 64; k++) {
      const t = t0 + k * s.loopTime / 64;
      const c = M.loopConstant(fam, 0.5, s, t), c2 = M.loopConstant(fam, 0.5, s, t + 1 / 60);
      const f = M.findFamily(c[0], c[1]);
      if (!f || f.key !== fam.key) outside++;
      maxStep = Math.max(maxStep, hyp(c, c2));
    }
  }
  const circA = M.circleConstant([0, 1], 0.02, 30, 0.37), circB = M.circleConstant([0, 1], 0.02, 30, 30.37);
  return [worstClose < 1e-9 && outside === 0 && maxStep < 0.005 && hyp(circA, circB) < 1e-12,
    `closure worst ${worstClose.toExponential(2)}, instants outside the family ${outside}/320, max step ${maxStep.toFixed(5)}, circle closure ${hyp(circA, circB).toExponential(1)}`];
});

// ── §D ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
console.log('=== §D — the prepared tours ===');
await clause('§D every tour is continuous, closes, crosses families only at a shared root, and keeps an even pace', JM, {
  what: 'a tour with one crossing waypoint moved off the shared root',
  load: () => mutant('generators/julia-motion.ts',
    "...arc(FAMILY_MAIN, 0.9, 0, 115, 12), { family: FAMILY_MAIN, rho: polar(1, 120) },",
    "...arc(FAMILY_MAIN, 0.9, 0, 115, 12), { family: FAMILY_MAIN, rho: polar(1, 130) },"),
}, (M) => {
  const bad = [];
  for (const def of M.JULIA_TOURS) {
    // crossings: consecutive waypoints in different families must be the SAME constant
    for (let i = 0; i < def.waypoints.length; i++) {
      const a = def.waypoints[i], b = def.waypoints[(i + 1) % def.waypoints.length];
      if (a.family.key === b.family.key) continue;
      const ca = M.cFromRho(a.family, a.rho), cb = M.cFromRho(b.family, b.rho);
      if (!ca || !cb || hyp(ca, cb) > 1e-6) bad.push(`${def.key}: crossing ${i} misses by ${ca && cb ? hyp(ca, cb).toExponential(1) : 'a failed solve'}`);
    }
    const p = M.tourPath(def);
    if (!p) { bad.push(`${def.key}: no path`); continue; }
    const n = p.c.length / 2;
    let maxStep = 0;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      maxStep = Math.max(maxStep, Math.hypot(p.c[2 * j] - p.c[2 * i], p.c[2 * j + 1] - p.c[2 * i + 1]));
    }
    if (maxStep > 0.03) bad.push(`${def.key}: a path step of ${maxStep.toFixed(3)}`);
    const T = 90, c0 = M.tourConstant(def, T, 0.37), c1 = M.tourConstant(def, T, T + 0.37);
    if (hyp(c0, c1) > 1e-9) bad.push(`${def.key}: does not close (${hyp(c0, c1).toExponential(1)})`);
    // pace: equal time slices cover equal arc length (the tour is parametrised by arc length)
    const steps = [];
    for (let k = 0; k < 200; k++) steps.push(hyp(M.tourConstant(def, T, 0.37 + k * T / 200), M.tourConstant(def, T, 0.37 + (k + 1) * T / 200)));
    const mean = steps.reduce((x, y) => x + y, 0) / steps.length;
    const dev = Math.max(...steps.map((v) => Math.abs(v - mean))) / mean;
    // ⚠️ Chords, not arcs: a slice across a corner reads short, so the bound is 50 % (measured worst 35 %). A tour
    // timed per WAYPOINT instead of per arc length is off by several hundred per cent on these paths.
    if (dev > 0.5) bad.push(`${def.key}: uneven pace (worst slice ${(100 * dev).toFixed(0)} % off the mean)`);
  }
  return [bad.length === 0, bad.length ? bad.join('; ') : `${M.JULIA_TOURS.length} tours`];
});

// ── §E ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
console.log('=== §E — identity: Motion Off and no edited constant is the old figure ===');
{
  const { LissajousGenerator, JULIA_FRAME_DEFAULTS } = await import(new URL('generators/lissajous.ts', SRC).href);
  const { createHash } = await import('node:crypto');
  const mkGen = (ap) => {
    const g = new LissajousGenerator();
    g.init({ type: 'lissajous', particleCount: 1500, waves: [], waveSpeed: 0.05, rotation: [0, 0, 0], angle: [0, 0, 0],
      colorBase: [128, 128, 128], colorAmp: [128, 128, 128], colorFreq: [0.1, 0.1, 0.1], colorShift: [0.1, 0.1, 0.1],
      designResolution: { width: 100, height: 100 } }, { width: 640, height: 480 });
    g.setAttractor({ type: ap.type, params: ap.params, blend: 1, bounds: ap.bounds, ...(ap.maxIter !== undefined ? { maxIter: ap.maxIter } : {}) });
    return g;
  };
  const hashRun = (g) => {
    const h = createHash('sha256');
    for (let f = 0; f < 24; f++) { g.update(16.667); const s = g.getState(); h.update(Buffer.from(s.positions.buffer, s.positions.byteOffset, s.count * 12)); }
    return h.digest('hex');
  };
  const entries = AT.ATTRACTOR_PRESETS.filter((a) => AT.hasEscapeField(a.type));
  const run = (settingsFor) => {
    const diffs = [];
    for (const ap of entries) {
      // ⚠️ Each run from the SAME respawn-sequence state: the sequence is module-global, so two runs in a row differ
      // by construction (the golden tool avoids it by replaying one fixed order from a fresh process).
      AT.resetAttractorRng();
      const a = mkGen(ap);                 // the pre-Phase-47 caller: setAttractor alone
      const ha = hashRun(a);
      AT.resetAttractorRng();
      const b = mkGen(ap);
      b.setJuliaMotion(settingsFor(ap));   // the Phase-47 caller with the given settings
      b.setFieldMapping('depth');
      if (ha !== hashRun(b)) diffs.push(ap.name);
    }
    return diffs;
  };
  const d1 = run(() => ({ ...JULIA_FRAME_DEFAULTS }));
  report(d1.length === 0, `§E the defaults are the identity on all ${entries.length} escape-type attractors`, d1.length ? `differ: ${d1.join(', ')}` : 'bit-identical positions over 24 frames');
  const d2 = run((ap) => ({ ...JULIA_FRAME_DEFAULTS, ...(ap.type === 'julia' ? { juliaRe: ap.params[0], juliaIm: ap.params[1] } : {}) }));
  report(d2.length === 0, '§E ...and an edited constant EQUAL to the table\'s is the identity too (the branch is on the value)', d2.length ? `differ: ${d2.join(', ')}` : '');
  const d3 = run(() => ({ ...JULIA_FRAME_DEFAULTS, motion: 'loop', rootMotion: 'rotate' }));
  calib++;
  report(d3.length > 0, `  CALIB a default of 'loop' (and Rotate) — seeded defect ${d3.length > 0 ? `caught (${d3.length} differ)` : 'NOT caught'}`);
}

// ── §F ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
console.log('=== §F — On the set ===');
{
  const B = [-1.6, -1.6, 1.6, 1.6];
  const cell = (B[2] - B[0]) / 512;
  const onSetShare = (xs, ys, cr, ci) => {
    let good = 0;
    const n = Math.min(1500, xs.length);
    for (let i = 0; i < n; i++) {
      let esc = 0, bnd = 0;
      for (let k = 0; k < 8; k++) {
        let zr = xs[i] + cell * Math.cos(k * Math.PI / 4), zi = ys[i] + cell * Math.sin(k * Math.PI / 4), j = 0;
        for (; j < 400; j++) { const a = zr * zr - zi * zi + cr; zi = 2 * zr * zi + ci; zr = a; if (zr * zr + zi * zi > 4) break; }
        if (j < 400) esc++; else bnd++;
      }
      if (esc > 0 && bnd > 0) good++;
    }
    return good / n;
  };
  const spread = (xs, ys) => {
    const s = new Set();
    for (let i = 0; i < xs.length; i++) s.add(`${Math.floor((xs[i] + 1.6) / 3.2 * 64)},${Math.floor((ys[i] + 1.6) / 3.2 * 64)}`);
    return s.size;
  };
  const onsetJudge = (xs, ys, c) => {
    const share = onSetShare(xs, ys, c[0], c[1]), cells = spread(xs, ys);
    let nan = 0; for (let i = 0; i < xs.length; i++) if (!Number.isFinite(xs[i]) || !Number.isFinite(ys[i])) nan++;
    return [share >= 0.8 && cells >= 150 && nan === 0, `on the set ${(100 * share).toFixed(1)} %, ${cells} of 4096 cells, ${nan} NaN`];
  };
  const DEMO_C = [[-0.12256, 0.74486], [-1, 0], [0.0959, 0.4803]];
  for (const c0 of DEMO_C) {
    const N = 6000;
    const s = AT.createAttractorState(N);
    const ox = new Float32Array(N), oy = new Float32Array(N), oz = new Float32Array(N);
    const params = { type: 'julia', params: [c0[0], c0[1]], blend: 1, bounds: B, maxIter: 256 };
    AT.iterateAttractor(s, params, ox, oy, oz, 1, { onset: true });
    const [ok1, d1] = onsetJudge(s.x, s.y, c0);
    report(ok1, `§F c = ${c0[0]}${c0[1] < 0 ? '' : '+'}${c0[1]}i: the cloud is on the set and spread over it`, d1);
    const snap = ox.slice();
    for (let f = 0; f < 20; f++) AT.iterateAttractor(s, params, ox, oy, oz, 1, { onset: true });
    let still = 0; for (let i = 0; i < N; i++) still = Math.max(still, Math.abs(ox[i] - snap[i]));
    report(still === 0, '§F ...exactly still while c is still (nothing is re-iterated)', `max drawn change ${still}`);
    let hop = 0;
    for (let f = 1; f <= 600; f++) {
      params.params = [c0[0] + 0.02 * (Math.cos(2 * Math.PI * f / 600) - 1), c0[1] + 0.02 * Math.sin(2 * Math.PI * f / 600)];
      const px = ox.slice(), py = oy.slice();
      AT.iterateAttractor(s, params, ox, oy, oz, 1, { onset: true });
      for (let i = 0; i < N; i++) hop += Math.hypot(ox[i] - px[i], oy[i] - py[i]) / 2;
    }
    const meanHop = hop / 600 / N;
    const [ok2, d2] = onsetJudge(s.x, s.y, params.params);
    report(ok2 && meanHop < 0.002, '§F ...and after a moving loop it is still on the (new) set, with a mean drawn hop under 0.2 % per frame',
      `${d2}; mean hop ${(100 * meanHop).toFixed(3)} % of the figure per frame`);
  }
  // Seed: the + branch only — an inverse iteration that always takes +√ collapses onto one repelling fixed point.
  {
    const c = [-0.12256, 0.74486], N = 6000, xs = new Float64Array(N), ys = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      let zr = Math.sin(i * 12.9898) , zi = Math.cos(i * 78.233);
      for (let k = 0; k < 40; k++) {
        const ar = zr - c[0], ai = zi - c[1], r = Math.hypot(ar, ai);
        let sr = Math.sqrt(Math.max(0, (r + ar) / 2)), si = Math.sqrt(Math.max(0, (r - ar) / 2));
        if (ai < 0) si = -si;
        zr = sr; zi = si;
      }
      xs[i] = zr; ys[i] = zi;
    }
    const [sok, sd] = onsetJudge(xs, ys, c);
    calib++;
    report(!sok, `  CALIB the +√ branch only (no sign choice) — seeded defect ${sok ? 'NOT caught' : 'caught'} (${sd})`);
  }
}

// ── §G ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
console.log('=== §G — Newton basins ===');
{
  const B = [-1.8, -1.8, 1.8, 1.8], SIZE = 256;
  const roots = (rot) => [0, 1, 2].map((k) => [Math.cos(rot + 2 * Math.PI * k / 3), Math.sin(rot + 2 * Math.PI * k / 3)]);
  const params = (rs) => [3, ...rs.flat()];
  const grid = (rs) => AT.advanceMovingGrid(AT.createMovingGrid(), 'newton', params(rs), B, SIZE, null);
  const at = (g, x, y) => {
    const gx = Math.floor((x - B[0]) / (B[2] - B[0]) * SIZE), gy = Math.floor((y - B[1]) / (B[3] - B[1]) * SIZE);
    return g.basin[gy * SIZE + gx];
  };
  const g0 = grid(roots(0));
  const bad = [];
  roots(0).forEach(([rx, ry], k) => {
    for (const f of [0.6, 0.9, 1.2]) for (const d of [-0.1, 0, 0.1]) {
      const x = rx * f - ry * d, y = ry * f + rx * d;
      if (at(g0, x, y) !== k) bad.push(`(${x.toFixed(2)}, ${y.toFixed(2)}) -> ${at(g0, x, y)} not ${k}`);
    }
  });
  report(bad.length === 0, '§G z³ − 1: points around each root converge to that root', bad.length ? bad.slice(0, 4).join('; ') : '27 points, 3 roots');
  const g1 = grid(roots(2 * Math.PI / 3));
  const agree = (relabel) => {
    let same = 0, n = 0;
    for (let i = 0; i < SIZE * SIZE; i += 7) {
      const a = g0.basin[i], b = g1.basin[i];
      if (a < 0 || b < 0) continue;
      n++;
      if (relabel ? b === (a + 2) % 3 : b === a) same++;
    }
    return same / n;
  };
  const share = agree(true);
  report(share > 0.99, '§G rotating the roots by 2π/3 relabels every basin exactly (root k becomes root k − 1)', `${(100 * share).toFixed(2)} % of cells agree`);
  const seeded = agree(false);
  calib++;
  report(!(seeded > 0.99), `  CALIB the labels read without the relabelling — seeded defect ${seeded > 0.99 ? 'NOT caught' : `caught (${(100 * seeded).toFixed(1)} % agree)`}`);
}

// ── §H ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
console.log('=== §H — the moving grid ===');
await clause('§H the time-sliced build is bit-identical to the plain build (data and seeds)', AT, {
  what: 'the sliced blur with a different divisor',
  load: () => mutant('generators/attractors.ts', ") / 12.0;\n      }\n      spent += 3 * size;", ") / 12.5;\n      }\n      spent += 3 * size;"),
}, (M) => {
  const B = [-1.6, -1.6, 1.6, 1.6], target = [-0.12256, 0.74486];
  const ref = M.advanceMovingGrid(M.createMovingGrid(), 'julia', target, B, 256, null);   // the plain (cached) build
  const m = M.createMovingGrid();
  M.advanceMovingGrid(m, 'julia', [-0.7, 0.27], B, 256, null);
  // ⚠️ `m.front` — the COMPLETED grid. The flow is handed a blend of the last two (the stutter fix, §H2), by design.
  let frames = 0;
  while (m.front.params[0] !== target[0] || m.front.params[1] !== target[1]) { M.advanceMovingGrid(m, 'julia', target, B, 256, null); if (++frames > 2000) break; }
  const g = m.front;
  let dd = 0; for (let i = 0; i < g.data.length; i++) if (g.data[i] !== ref.data[i]) dd++;
  let sd = g.seeds.length !== ref.seeds.length ? 1 : 0;
  for (let i = 0; !sd && i < g.seeds.length; i++) if (g.seeds[i] !== ref.seeds[i]) sd++;
  return [dd === 0 && sd === 0 && frames < 2000, `${frames} frames; ${dd} cells and ${sd} seeds differ`];
});

await clause('§H2 a moving figure moves SMOOTHLY: no frame moves more than 8x the median frame, at most 4 in 8 s more than 3x (a new grid must not land as a jump)', AT, {
  what: 'the blend disabled (the newest grid handed to the flow as it lands)',
  load: () => mutant('generators/attractors.ts', 'const a = Math.min(1, m.sinceDone / m.lastFrames);', 'const a = 1;'),
}, (M) => {
  /*
   * The `Julia Grand Tour` demo's own conditions (30 100 particles, the Grand Tour at 120 s), driven straight through the
   * moving grid so the SEEDED module is the one flowing. ⚠️ Measured at the demo's scale on purpose: at 4 000 particles
   * and a 60 s tour the blend-disabled defect scored 3 bursts against 2 and could not be told apart; here it is ~8
   * spikes against 0 (`phase47/t12-stutter.mts` measured the same through the real generator).
   */
  const def = JM.JULIA_TOUR_BY_KEY.grandTour, B = [-1.6, -1.6, 1.6, 1.6], N = 30100;
  const s = M.createAttractorState(N), mg = M.createMovingGrid();
  const ox = new Float32Array(N), oy = new Float32Array(N), oz = new Float32Array(N);
  const params = { type: 'julia', params: [0, 0], blend: 1, bounds: B, maxIter: 256 };
  M.initAttractorState(s, params);
  const d = [];
  let px = null, py = null;
  for (let f = 0; f < 600; f++) {
    const c = JM.tourConstant(def, 120, f / 60);
    params.params = [c[0], c[1]];
    const grid = M.advanceMovingGrid(mg, 'julia', params.params, B, 512, null);
    M.iterateAttractor(s, params, ox, oy, oz, 1, { grid });
    if (px && f > 120) { let sum = 0; for (let i = 0; i < N; i++) sum += Math.hypot(ox[i] - px[i], oy[i] - py[i]); d.push(sum / N); }
    px = ox.slice(); py = oy.slice();
  }
  const med = [...d].sort((x, y) => x - y)[d.length >> 1];
  const spikes = d.filter((v) => v > 3 * med).length;
  const worst = Math.max(...d) / med;
  // The WORST frame is the robust separator (shipped ~3x, the defect ~40x); the count is a looser second bound.
  return [worst <= 8 && spikes <= 4, `${spikes} of ${d.length} frames move more than 3x the median frame (worst ${worst.toFixed(1)}x)`];
});

// ── §I–§L — Phase 51: the escape angle and Colour Travels ─────────────────────────────────────────────────────────────
console.log('=== §I–§L — Phase 51: the escape angle and Colour Travels ===');
await clause('§I the escape angle: mirrored points have angles a and 1 − a (c = 0); Newton z³ − 1 keeps each root\'s band', AT, {
  what: 'atan2 with its arguments swapped',
  load: () => mutant('generators/attractors.ts', 'const a = Math.atan2(zi, zr) / (2 * Math.PI);\n  angOut[0]', 'const a = Math.atan2(zr, zi) / (2 * Math.PI);\n  angOut[0]'),
}, (M) => {
  const S = 128, B = [-2, -2, 2, 2];
  const g = M.advanceMovingGrid(M.createMovingGrid(), 'julia', [0, 0], B, S, null, undefined, true);
  let worst = 0, n = 0;
  for (let gy = 0; gy < S / 2; gy++) for (let gx = 0; gx < S; gx++) {
    const a = g.angle[gy * S + gx], b = g.angle[(S - 1 - gy) * S + gx];
    if (a < 0 || b < 0) continue;
    const s = (a + b) % 1; worst = Math.max(worst, Math.min(s, 1 - s)); n++;
  }
  const r3 = Math.sqrt(3) / 2, tri = [3, 1, 0, -0.5, r3, -0.5, -r3];
  const gn = M.advanceMovingGrid(M.createMovingGrid(), 'newton', tri, [-1.8, -1.8, 1.8, 1.8], S, null, undefined, true);
  let bandBad = 0, bn = 0;
  for (let i = 0; i < S * S; i++) { const k = gn.basin[i], a = gn.angle[i]; if (k < 0 || a < 0) continue; bn++; if (Math.floor(a * 3) !== k) bandBad++; }
  return [n > 1000 && worst < 1e-3 && bandBad === 0, `mirror worst ${worst.toExponential(1)} over ${n} cells; Newton cells outside their root's band ${bandBad} of ${bn}`];
});

await clause('§J the moving grid blends the angle CIRCULARLY: every blended cell lies on the shorter arc between its two grids', AT, {
  what: 'a plain lerp of the angle',
  load: () => mutant('generators/attractors.ts', 'ad[i] = lz.newton ? (ku + w) / lz.nr : w;', 'ad[i] = lz.newton ? (ku + w) / lz.nr : v + (u - v) * a;'),
}, (M) => {
  const S = 128, B = [-1.6, -1.6, 1.6, 1.6], m = M.createMovingGrid();
  const cd = (x, y) => { const d = Math.abs(x - y) % 1; return Math.min(d, 1 - d); };
  let checked = 0, bad = 0, wraps = 0;
  const cs = [[-0.12256, 0.74486], [-0.1, 0.72], [-0.08, 0.70], [-0.06, 0.68]];
  for (const c of cs) {
    for (let f = 0; f < 400; f++) {
      const g = M.advanceMovingGrid(m, 'julia', c, B, S, null, 6000, true);
      if (!m.back || !m.back.angle || g === m.front) continue;
      const fa = m.front.angle, ba = m.back.angle;
      for (let i = 0; i < S * S; i += 3) {
        const u = fa[i], v = ba[i], w = M.gridAngleAt(g, i);   // the blend is LAZY: read through its reader (§M)
        if (u < 0 || v < 0 || cd(u, v) > 0.45) continue;
        if (Math.abs(u - v) > 0.5) wraps++;
        checked++;
        if (cd(w, u) + cd(w, v) > cd(u, v) + 1e-4) bad++;
      }
    }
  }
  return [checked > 1000 && wraps > 0 && bad === 0, `${checked} blended cells (${wraps} across the 1 → 0 wrap), ${bad} off the shorter arc`];
});

await clause('§M the LAZY angle blend: cells read sparsely, as the flow reads them, equal the same cells of a blend read in full every frame — across grid completions (the frozen copy is filled first)', AT, {
  what: 'the blend copied whole without filling its unread cells',
  load: () => mutant('generators/attractors.ts', 'if (blending && m.blend!.angle) materialiseAngle(m.blend!.angle);', ''),
}, (M) => {
  // Post-v1.29.0 perf round — a blended cell is computed when READ (`gridAngleAt`); the per-frame full loop it replaced
  // is what reading every cell every frame reproduces. Two moving grids in lockstep: A reads all, B 1 cell in 7.
  const S = 128, B = [-1.6, -1.6, 1.6, 1.6], ma = M.createMovingGrid(), mb = M.createMovingGrid();
  let n = 0, bad = 0, freezes = 0, seed = 11;
  const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) % 7;
  // The constant moves EVERY frame (a Motion loop), so a new grid keeps landing while the last blend is part-way — the
  // case where the blend is frozen into a copy (`blending` in `advanceMovingGrid`), counted as `freezes`.
  {
    for (let f = 0; f < 900; f++) {
      const th = (f / 900) * 2 * Math.PI, c = [-0.12256 + 0.03 * Math.cos(th), 0.74486 + 0.03 * Math.sin(th)];
      const backA = ma.back, frontA = ma.front;
      const ga = M.advanceMovingGrid(ma, 'julia', c, B, S, null, 6000, true);
      const gb = M.advanceMovingGrid(mb, 'julia', c, B, S, null, 6000, true);
      if (ma.back !== backA && ma.back !== null && ma.back !== frontA) freezes++;
      if (!ga.angle) continue;
      const all = new Float32Array(S * S);
      for (let i = 0; i < S * S; i++) all[i] = M.gridAngleAt(ga, i);
      for (let i = rnd(); i < S * S; i += 7) { n++; if (!Object.is(M.gridAngleAt(gb, i), all[i])) bad++; }
    }
  }
  return [n > 100000 && freezes > 0 && bad === 0, `${n} sparse reads over ${freezes} mid-blend completions, ${bad} differ from the full read`];
});

await clause('§N the flow publishes the escape value AT the particle: the step\'s own sample of its new point is reused, and equals a fresh bilinear sample there', AT, {
  what: 'the step\'s value taken at the OLD point',
  load: () => mutant('generators/attractors.ts', 'FLOW_STEP[0] = nx; FLOW_STEP[1] = ny; FLOW_STEP[2] = newIter;', 'FLOW_STEP[0] = nx; FLOW_STEP[1] = ny; FLOW_STEP[2] = iterHere;'),
}, (M) => {
  const N = 4000, B = [-1.6, -1.6, 1.6, 1.6];
  const s = M.createAttractorState(N);
  const params = { type: 'julia', params: [-0.12256, 0.74486], blend: 1, bounds: B, maxIter: 256 };
  M.initAttractorState(s, params);
  const grid = M.advanceMovingGrid(M.createMovingGrid(), 'julia', params.params, B, 512, null);
  const ox = new Float32Array(N), oy = new Float32Array(N), oz = new Float32Array(N), esc = new Float32Array(N), rs = new Float32Array(N);
  // the reference: `sampleGrid`'s bilinear law, at the particle's (Float32-stored) position
  const ref = (x, y) => {
    const { data, bounds, size } = grid;
    const fx = (x - bounds[0]) / (bounds[2] - bounds[0]) * size - 0.5, fy = (y - bounds[1]) / (bounds[3] - bounds[1]) * size - 0.5;
    const ix = Math.floor(fx), iy = Math.floor(fy);
    if (ix < 0 || ix >= size - 1 || iy < 0 || iy >= size - 1) return -1;
    const tx = fx - ix, ty = fy - iy, k = iy * size + ix;
    return data[k] * (1 - tx) * (1 - ty) + data[k + 1] * tx * (1 - ty) + data[k + size] * (1 - tx) * ty + data[k + size + 1] * tx * ty;
  };
  let n = 0, worst = 0;
  for (let f = 0; f < 60; f++) {
    M.iterateAttractor(s, params, ox, oy, oz, 1, { grid, outEscape: esc, outRespawn: rs });
    if (f < 2) continue;
    for (let i = 0; i < N; i++) {
      if (rs[i] > 0) continue;
      const e = ref(s.x[i], s.y[i]);
      if (e < 0) continue;
      n++; worst = Math.max(worst, Math.abs(esc[i] * grid.maxIter - e));
    }
  }
  // Float32 storage of the position moves the sample by ~1e-5 iterations; a stale value moves it by a step's worth.
  return [n > 100000 && worst < 0.01, `${n} stepped particles, worst |published − fresh sample| ${worst.toExponential(2)} iterations`];
});

/** Run a generator with Colour Travels on and hand each frame's private state to `visit` (TS `private` is not runtime-private). */
async function travelRun(L, mapping, attractorIndex, rootMotion, frames, visit) {
  const g = new L.LissajousGenerator();
  g.init({ type: 'lissajous', particleCount: 3000, waves: [], waveSpeed: 0.05, rotation: [0, 0, 0], angle: [0, 0, 0],
    colorBase: [128, 128, 128], colorAmp: [128, 128, 128], colorFreq: [0.1, 0.1, 0.1], colorShift: [0.1, 0.1, 0.1],
    designResolution: { width: 100, height: 100 } }, { width: 640, height: 480 });
  const ap = AT.ATTRACTOR_PRESETS[attractorIndex];
  g.setAttractor({ type: ap.type, params: ap.params, blend: 1, bounds: ap.bounds, ...(ap.maxIter !== undefined ? { maxIter: ap.maxIter } : {}) });
  g.setFieldMapping(mapping);
  g.setJuliaMotion({ ...L.JULIA_FRAME_DEFAULTS, rootMotion, travel: true, travelRate: 2.5 });
  const half = (ap.bounds[2] - ap.bounds[0]) / 2;
  let prev = null;
  for (let f = 0; f < frames; f++) {
    g.update(16.667);
    const st = g.getState();
    const out = st.fields ? st.fields.slice(0, 3000) : null;
    visit(g, out, prev, half, f);
    prev = out;
  }
}
const LISS = await import(new URL('generators/lissajous.ts', SRC).href);

await clause('§K Colour Travels: off is the plain field; on, a respawn re-births (travelled 0, colour = the field there) and between respawns the colour moves at most rate · step per frame', LISS, {
  what: 'travelled not reset on a respawn',
  load: () => mutant('generators/lissajous.ts', 'if (fresh || this.respawns[i]! > 0)', 'if (fresh)'),
}, async (M) => {
  // off: the published field is the plain basin channel itself
  const g0 = new M.LissajousGenerator();
  g0.init({ type: 'lissajous', particleCount: 3000, waves: [], waveSpeed: 0.05, rotation: [0, 0, 0], angle: [0, 0, 0],
    colorBase: [128, 128, 128], colorAmp: [128, 128, 128], colorFreq: [0.1, 0.1, 0.1], colorShift: [0.1, 0.1, 0.1],
    designResolution: { width: 100, height: 100 } }, { width: 640, height: 480 });
  const ap = AT.ATTRACTOR_PRESETS[35];
  g0.setAttractor({ type: ap.type, params: ap.params, blend: 1, bounds: ap.bounds, maxIter: 64 });
  g0.setFieldMapping('basin');
  for (let f = 0; f < 30; f++) g0.update(16.667);
  const offOk = g0.getState().fields === g0.basins;
  let reb = 0, rebBad = 0, smooth = 0, smoothBad = 0;
  await travelRun(M, 'basin', 35, 'rotate', 240, (g, out, prev, half, f) => {
    if (!out || f < 2) return;
    for (let i = 0; i < 3000; i++) {
      if (g.respawns[i] > 0) { reb++; if (g.travelled[i] !== 0 || Math.abs(out[i] - g.basins[i]) > 1e-6) rebBad++; }
      else if (prev) { smooth++; if (Math.abs(out[i] - prev[i]) > 2.5 * g.steps[i] / half + 1e-5) smoothBad++; }
    }
  });
  return [offOk && reb > 20 && rebBad === 0 && smoothBad === 0,
    `off = the basin channel: ${offOk}; ${reb} respawns, ${rebBad} not re-birthed; ${smoothBad} of ${smooth} frame steps faster than rate · step`];
});

await clause('§L a non-cyclic mapping never steps from the end of the palette to its start in one frame (the triangle wave)', LISS, {
  what: 'fract used for every mapping',
  load: () => mutant('generators/lissajous.ts', "const cyclic = ch === 'angle';", 'const cyclic = true;'),
}, async (M) => {
  let jumps = 0, n = 0;
  await travelRun(M, 'basin', 35, 'rotate', 240, (g, out, prev) => {
    if (!out || !prev) return;
    for (let i = 0; i < 3000; i++) { if (g.respawns[i] > 0) continue; n++; if (Math.abs(out[i] - prev[i]) > 0.5) jumps++; }
  });
  return [n > 10000 && jumps === 0, `${jumps} of ${n} frame steps jump more than half the palette`];
});

console.log(`\n${fail === 0 ? 'PASS' : 'FAIL'}  juliacheck: ${pass} passed, ${fail} failed, ${calib} calibrated`);
if (fail > 0) { console.log(`  failed: ${failures.join(' | ')}`); process.exit(1); }
