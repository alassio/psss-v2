/*
 * iteratedcheck — Phase 48: **the iterated-map figures — limit sets and flames.** Word order and counts, the
 * discreteness guard and the generated boundary, the sphere-radius limit, the gasket's endless flow, the flame's
 * affine handles, variations, random-genome filter and blend law, and the identity of every preset that does not use
 * them — every clause MEASURED on the shipped modules (`generators/limitset/`, `generators/flame/`), never on a sketch.
 *
 * ⚠️ **Every clause is run TWICE: on the shipped code (must pass) and on a SEEDED DEFECT (must fail).** A clause that
 * has never failed discharges nothing (rules §2). The seeds are textual mutations of the shipped module, written to
 * `checks/_tmp_iter_*.ts`, imported, and deleted (the modules are pure, so they load under bare Node).
 *
 * ⚠️ **Two of the spec's proposed seeds could not fail, and were REPLACED, not dropped** (the build record says so):
 *   - §D's "the flow built from `a` instead of `b`" — in the gasket BOTH generators are parabolic (trace 2), so `a^1 = a`
 *     maps the gasket onto itself exactly as `b^1` does. Seeded instead: the flow's matrix not reduced from the
 *     identity (`I + t·b` in place of `I + t·(b − I)`) — a map outside the group, which moves the set.
 *   - §I's "a default figure type of `limitset`" — every library preset STORES a registered type, so the default is
 *     never consulted on the library. Seeded instead: the figure source entering the limit-set branch whenever a block
 *     is present, whatever the type — which a dormant block (`36.2`) then exposes.
 *
 *   §A  word order: the counts of `48.D17`; consecutive particles stay close (the 99th-percentile step under its bound)
 *   §B  guard: the boundary re-derived at 64 slopes; a value AT the edge is refused; the Mixer's in-between snaps
 *   §C  sphere limit: half the nearest-neighbour distance; just above it two spheres overlap
 *   §D  the gasket's flow: `b¹` maps the gasket onto itself (the loop has no seam)
 *   §E  affine handles: matrix → handles → matrix to 1e-12 on 200 random transforms
 *   §F  variations: the registry total and labelled, the first 16 Phase 48's; none non-finite on a sample with the origin
 *   §G  random filter: accepts the prepared genomes, rejects a dot-like and a blank one
 *   §H  the cuburn law: both decks at 0 and 1; equal decks are the identity; a rotation keeps its determinant's sign
 *   §J  the flame: still when still (the fixed address), smooth when moving
 *   §L  Phase 52: the variations against flam3 / JWildfire transcriptions; `coefs` order; the camera y-down; xaos;
 *       opacity; the final transform not fed back; the .flame reader; the gradient; the Phase 48 law bit-identical
 *       refill: its share per second at any frame rate, no slot skipped, a renewed pose = a full build, no key at 0
 *       import health: a collapsed flame is found; a camera is distrusted only where the reader substituted
 *       colour: on a flame the Particle Index law reads the Flame colour
 *   §I  identity: a dormant limit-set or flame block changes nothing; the library's figure types are what they were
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
  const f = new URL(`_tmp_iter_${process.pid}_${tmpN++}.ts`, HERE);
  // The copy's relative imports are resolved against the ORIGINAL file (absolute URLs), so any src module can be seeded.
  const orig = new URL(rel, SRC);
  const out = text.replace(find, repl).replace(/from '(\.\.?\/[^']+)'/g, (_m, spec) => `from '${new URL(spec, orig).href}'`);
  writeFileSync(f, out);
  try { return await import(f.href); } finally { unlinkSync(f); }
}
/** Run `fn(M)` on the shipped module (must pass) and on the seeded one (must fail). */
async function clause(name, M, seed, fn) {
  const [ok, detail] = await fn(M);
  report(ok, name, detail);
  if (seed) {
    const S = await seed.load();
    let sok, sdetail = '';
    try { [sok, sdetail] = await fn(S); } catch (e) { sok = false; sdetail = `threw: ${String(e).slice(0, 80)}`; }
    calib++;
    report(!sok, `  CALIB ${seed.what} — seeded defect ${sok ? 'NOT caught' : 'caught'}`, sdetail ? `seeded: ${sdetail}` : '');
  }
}
const imp = (rel) => import(new URL(rel, SRC).href);

const G = await imp('generators/limitset/groups.ts');
const W = await imp('generators/limitset/words.ts');
const GU = await imp('generators/limitset/guard.ts');
const MB = await imp('generators/limitset/maskit-boundary.ts');
const MOB = await imp('generators/limitset/mobius.ts');
const GE = await imp('generators/flame/genome.ts');
const VA = await imp('generators/flame/variations.ts');
const PR = await imp('generators/flame/prepared.ts');
const LAWS = await imp('exploration/iterated-laws.ts');


// ════════════════════════════════════════════════════════════════════════════════════════════════
console.log('\n=== A. word order and counts ===\n');
{
  const WORDS = 'generators/limitset/words.ts';
  /** The 99th-percentile distance between consecutive word images, per kind (the stroke's continuity). */
  const steps = (Wm) => {
    const out = {};
    for (const [kind, gens, L] of [['necklace', G.necklaceGens([0.3, 2.0]), 8], ['gasket', G.gasketGens(0), 8]]) {
      const n = Wm.mobiusWordCount(L), xy = new Float64Array(2 * n), f = new Uint8Array(n), s = new Float32Array(n);
      Wm.enumerateMobiusWords(gens, L, 0, 0, xy, f, s);
      const d = [];
      for (let i = 1; i < n; i++) d.push(Math.hypot(xy[2 * i] - xy[2 * i - 2], xy[2 * i + 1] - xy[2 * i - 1]));
      out[kind] = Float64Array.from(d).sort()[Math.floor(0.99 * (d.length - 1))];
    }
    return out;
  };
  const shipped = steps(W);
  console.log(`  NOTE  measured 99th-percentile steps (depth 8): ${JSON.stringify(Object.fromEntries(Object.entries(shipped).map(([k, v]) => [k, +v.toExponential(3)])))}`);
  /*
   * The bound is on the 99th PERCENTILE of the step, never the median: most consecutive words are deep siblings that sit
   * close together in ANY order (measured: the median moved 3 %, under a scrambled order), so only the branch
   * transitions tell the orders apart. Measured at depth 8: shipped 0.027 (necklace) / 0.031 (gasket), the scrambled
   * order 0.058 / 0.052 (`phase48/t6-check-stats.mts`). The bound sits between them.
   */
  const BOUND = { necklace: 0.04, gasket: 0.04 };
  await clause('§A consecutive word images stay close (the 99th-percentile step under its bound, necklace and gasket)', W, {
    what: 'children enumerated in order i, i+1, i−1', load: () => mutant(WORDS, 'const CHILD_STEP = [1, 0, 3] as const;', 'const CHILD_STEP = [0, 1, 3] as const;'),
  }, (Wm) => {
    const s = steps(Wm);
    return [s.necklace < BOUND.necklace && s.gasket < BOUND.gasket, `necklace ${s.necklace.toExponential(3)}, gasket ${s.gasket.toExponential(3)} (bound ${BOUND.necklace})`];
  });
  // The look-ahead builds a pose in SLICES (subtrees under each word of length `prefixLevel`): every slicing must be
  // BIT-IDENTICAL to the one-shot build, or a moving figure jumps when a slice lands in the wrong place.
  await clause('§A sliced enumeration at every prefix level is bit-identical to the one-shot build (necklace and sphere dust)', W, {
    what: 'the prefix digits decoded least-significant first',
    load: () => mutant(WORDS, 'const place = Math.pow(3, P - j), cj = Math.floor(rem / place);',
      'const place = Math.pow(3, j - 2), cj = Math.floor(rem / place) % 3;'),
  }, (Wm) => {
    const bad = [];
    const L = 6, gens = G.necklaceGens([0.3, 2.0]), n = Wm.mobiusWordCount(L);
    const ref = new Float64Array(2 * n), f0 = new Uint8Array(n), s0 = new Float32Array(n);
    Wm.enumerateMobiusWords(gens, L, 0, 0, ref, f0, s0);
    for (const P of [2, 3, 4, 6]) {
      const xy = new Float64Array(2 * n), f = new Uint8Array(n), s = new Float32Array(n), slices = 4 * 3 ** (P - 1);
      for (let a = 0; a < slices; a += 5) Wm.enumerateMobiusWords(gens, L, 0, 0, xy, f, s, undefined, a, Math.min(slices, a + 5), P);
      if (!xy.every((v, i) => v === ref[i]) || !f.every((v, i) => v === f0[i])) bad.push(`necklace P${P}`);
    }
    const C = G.SPHERE_CENTRES.octahedron, k = 6, m = Wm.sphereWordCount(k, 5);
    const sref = new Float64Array(3 * m), g0 = new Uint8Array(m), h0 = new Float32Array(m);
    Wm.enumerateSphereWords(C, 0.6, 5, [0.05, 0.03, 0.02], sref, g0, h0);
    for (const P of [2, 3, 5]) {
      const xyz = new Float64Array(3 * m), g = new Uint8Array(m), h = new Float32Array(m), slices = k * (k - 1) ** (P - 1);
      for (let a = 0; a < slices; a += 7) Wm.enumerateSphereWords(C, 0.6, 5, [0.05, 0.03, 0.02], xyz, g, h, a, Math.min(slices, a + 7), P);
      if (!xyz.every((v, i) => v === sref[i])) bad.push(`spheres P${P}`);
    }
    return [bad.length === 0, `differ: [${bad}]`];
  });
  const counts = [];
  for (const L of [1, 4, 9]) counts.push(W.mobiusWordCount(L) === 4 * 3 ** (L - 1));
  for (const arr of ['tetrahedron', 'octahedron', 'cube']) {
    const k = G.sphereCount(arr);
    for (const L of [1, 3, 6]) counts.push(W.sphereWordCount(k, L) === k * (k - 1) ** (L - 1));
  }
  report(counts.every(Boolean), '§A word counts: 4·3^(L−1) and k·(k−1)^(L−1)', `${counts.filter(Boolean).length}/${counts.length}`);
  // the enumeration writes exactly the count it declares, with every first letter in range
  const n = W.mobiusWordCount(6), xy = new Float64Array(2 * n), f = new Uint8Array(n), s = new Float32Array(n);
  const wrote = W.enumerateMobiusWords(G.necklaceGens([0.3, 2.0]), 6, 0, 0, xy, f, s);
  report(wrote === n && Array.from(f).every((v) => v < 4), '§A the enumeration writes its declared count', `${wrote} of ${n}`);
}

// ════════════════════════════════════════════════════════════════════════════════════════════════
console.log('\n=== B. the discreteness guard and the generated boundary ===\n');
{
  // The probe's trace recursion (p105), ported: tr W_{p/q}(μ) down the Stern–Brocot tree, Newton to tr = 2.
  const add = (a, b) => [a[0] + b[0], a[1] + b[1]], sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
  const mul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
  const div = (a, b) => { const d = b[0] * b[0] + b[1] * b[1]; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; };
  const traceOf = (p, q, mu) => {
    let Lf = { p: 0, q: 1, t: [mu[1], -mu[0]], dt: [0, -1] }, R = { p: 1, q: 1, t: [mu[1], -mu[0] - 2], dt: [0, -1] }, D = { p: 1, q: 0, t: [2, 0], dt: [0, 0] };
    if (p === 0 && q === 1) return Lf;
    if (p === 1 && q === 1) return R;
    for (let g = 0; g < 400; g++) {
      const mp = Lf.p + R.p, mq = Lf.q + R.q;
      const M = { p: mp, q: mq, t: sub(mul(Lf.t, R.t), D.t), dt: sub(add(mul(Lf.dt, R.t), mul(Lf.t, R.dt)), D.dt) };
      if (mp === p && mq === q) return M;
      if (p * mq < mp * q) { D = R; R = M; } else { D = Lf; Lf = M; }
    }
    throw new Error('no path');
  };
  const cusp = (p, q) => {
    let best = null;
    for (const im0 of [2.4, 2.0, 1.7]) {
      let mu = [-2 * p / q, im0];
      for (let it = 0; it < 200; it++) {
        const { t, dt } = traceOf(p, q, mu);
        const step = div(sub(t, [2, 0]), dt), s = Math.hypot(step[0], step[1]);
        mu = sub(mu, s > 0.25 ? [step[0] * 0.25 / s, step[1] * 0.25 / s] : step);
        if (s < 1e-14) break;
      }
      const { t } = traceOf(p, q, mu);
      if (!(Math.hypot(t[0] - 2, t[1]) < 1e-8) || !Number.isFinite(mu[0]) || Math.abs(mu[0] + 2 * p / q) > 0.6) continue;
      if (best === null || mu[1] > best[1]) best = mu;
    }
    return best;
  };
  const gcd = (a, b) => (b === 0 ? a : gcd(b, a % b));
  const slopes = [];
  for (let q = 1; q <= 60; q++) for (let p = 0; p <= q; p++) if (gcd(p, q) === 1) slopes.push([p, q]);
  const sample = Array.from({ length: 64 }, (_, i) => slopes[Math.floor(i * (slopes.length - 1) / 63)]);
  const rederive = (B) => {
    let worst = 0, missing = 0;
    for (const [p, q] of sample) {
      const m = cusp(p, q);
      if (m === null) { missing++; continue; }
      let re = m[0]; if (re < -1) re += 2;
      let best = Infinity;
      for (let i = 0; i < B.length / 2; i++) best = Math.min(best, Math.hypot(B[2 * i] - re, B[2 * i + 1] - m[1]));
      worst = Math.max(worst, best);
    }
    return { worst, missing };
  };
  const r = rederive(MB.MASKIT_BOUNDARY);
  report(r.worst < 1e-9 && r.missing === 0, '§B the boundary data re-derives at 64 sampled slopes to 1e-9', `worst ${r.worst.toExponential(2)}, unconverged ${r.missing}`);
  const shifted = MB.MASKIT_BOUNDARY.map((v, i) => (i % 2 === 1 ? v + 1e-6 : v));
  const rs = rederive(shifted);
  calib++;
  report(!(rs.worst < 1e-9), '  CALIB boundary data shifted by 1e-6 in Im — seeded defect ' + (rs.worst < 1e-9 ? 'NOT caught' : 'caught'), `worst ${rs.worst.toExponential(2)}`);

  await clause('§B a value exactly AT the edge plus margin is refused; above is valid; below is lifted', GU, {
    what: 'a guard that tests ≥ the boundary instead of >',
    load: () => mutant('generators/limitset/guard.ts', 'mu[1] > boundaryAt(mu[0]) + MU_MARGIN', 'mu[1] >= boundaryAt(mu[0]) + MU_MARGIN'),
  }, (M) => {
    const xs = [-0.9, -0.5, 0, 0.3, 0.77];
    const at = xs.every((x) => !M.muValid([x, M.boundaryAt(x) + M.MU_MARGIN]));
    const above = xs.every((x) => M.muValid([x, M.boundaryAt(x) + M.MU_MARGIN + 1e-3]));
    const lifted = xs.every((x) => { const l = M.liftMu([x, 1.0]); return l.lifted && M.muValid(l.mu); });
    return [at && above && lifted, `at-edge refused ${at}, above valid ${above}, below lifted ${lifted}`];
  });

  // The Mixer's in-between: two valid shapes whose straight line dips below the edge (between two cusps).
  const a = { kind: 'necklace', mu: [-0.02, GU.boundaryAt(-0.02) + 0.02] }, b = { kind: 'necklace', mu: [0.62, GU.boundaryAt(0.62) + 0.02] };
  let dips = 0, bad = 0;
  for (let k = 1; k < 40; k++) {
    const t = k / 40;
    const lin = [a.mu[0] * (1 - t) + b.mu[0] * t, a.mu[1] * (1 - t) + b.mu[1] * t];
    if (!GU.muValid(lin)) dips++;
    if (!GU.muValid(LAWS.mixLimitSet(a, b, t).mu)) bad++;
  }
  const ends = JSON.stringify(LAWS.mixLimitSet(a, b, 0)) === JSON.stringify(a) && JSON.stringify(LAWS.mixLimitSet(a, b, 1)) === JSON.stringify(b);
  report(dips > 0 && bad === 0 && ends, '§B the Mixer\'s in-between snaps where the straight line leaves the valid region',
    `${dips} of 39 straight-line points invalid (the case exists); ${bad} mixed invalid; endpoints exact ${ends}`);
}

// ════════════════════════════════════════════════════════════════════════════════════════════════
console.log('\n=== C. the sphere-radius limit ===\n');
await clause('§C the radius limit is half the nearest-neighbour distance; just above it two spheres overlap', G, {
  what: 'the limit computed from the circumradius', load: () => mutant('generators/limitset/groups.ts', 'return best / 2;', 'return 1 / 2;'),
}, (M) => {
  const out = [];
  let ok = true;
  for (const arr of ['tetrahedron', 'octahedron', 'cube']) {
    const c = M.SPHERE_CENTRES[arr], k = c.length / 3;
    let nn = Infinity;
    for (let i = 0; i < k; i++) for (let j = i + 1; j < k; j++) nn = Math.min(nn, Math.hypot(c[3 * i] - c[3 * j], c[3 * i + 1] - c[3 * j + 1], c[3 * i + 2] - c[3 * j + 2]));
    const lim = M.sphereRadiusLimit(arr);
    const exact = Math.abs(lim - nn / 2) < 1e-12;
    const overlap = 2 * lim * 1.01 > nn && 2 * lim * 0.99 < nn;
    ok = ok && exact && overlap;
    out.push(`${arr} ${lim.toFixed(4)} (nn/2 ${(nn / 2).toFixed(4)})`);
  }
  return [ok, out.join(', ')];
});

// ════════════════════════════════════════════════════════════════════════════════════════════════
// The layout never draws a particle BETWEEN two words that are not neighbours on the set: sphere dust's consecutive
// words sit in different mirror spheres, and a straight-line blend between them filled the ball with chords (owner
// report 2026-11-23). Every particle of the dust must lie on the orthogonal sphere √(1 − r²).
await clause('§C every sphere-dust particle lies on the orthogonal sphere √(1 − r²) (no chords between words)',
  await imp('generators/limitset/layout.ts'), {
    what: 'the layout interpolating between every pair of consecutive words',
    load: () => mutant('generators/limitset/layout.ts', 'const f = gap2 <= near2 ? fr : (fr < 0.5 ? 0 : 1);', 'const f = fr;'),
  }, (Lm) => {
    const r = 0.62, L = 6, k = 6, n = W.sphereWordCount(k, L);
    const xyz = new Float64Array(3 * n), f = new Uint8Array(n), sc = new Float32Array(n), out = Lm.createLayout();
    W.enumerateSphereWords(G.SPHERE_CENTRES.octahedron, r, L, [0.05, 0.03, 0.02], xyz, f, sc);
    Lm.spreadWords(xyz, 3, n, f, sc, k, 12000, 1, 6, out);
    const R = Math.sqrt(1 - r * r);
    let worst = 0;
    for (let i = 0; i < 12000; i++) worst = Math.max(worst, Math.abs(Math.hypot(out.pos[3 * i], out.pos[3 * i + 1], out.pos[3 * i + 2]) - R));
    return [worst < 0.01, `worst distance from the sphere ${worst.toFixed(4)} (radius ${R.toFixed(3)})`];
  });

console.log('\n=== D. the gasket\'s endless flow ===\n');
await clause('§D b¹ maps the gasket\'s word images onto the gasket (the flow loops without a seam)', G, {
  what: 'the flow matrix not reduced from the identity (I + t·b)',
  load: () => mutant('generators/limitset/groups.ts', 'mob([1 + t * (b[0]! - 1), t * b[1]!], [t * b[2]!, t * b[3]!], [t * b[4]!, t * b[5]!], [1 + t * (b[6]! - 1), t * b[7]!])',
    'mob([1 + t * b[0]!, t * b[1]!], [t * b[2]!, t * b[3]!], [t * b[4]!, t * b[5]!], [1 + t * b[6]!, t * b[7]!])'),
}, (M) => {
  const L = 8, gens = M.gasketGens(0), n = W.mobiusWordCount(L);
  const P = new Float64Array(2 * n), Q = new Float64Array(2 * n), f = new Uint8Array(n), s = new Float32Array(n);
  W.enumerateMobiusWords(gens, L, 0, 0, P, f, s);
  W.enumerateMobiusWords(gens, L, 0, 0, Q, f, s, M.parabolicPower(gens[1], 1));
  /*
   * Nearest distances both ways through a grid hash, judged by their MEDIAN and 95th percentile — never the maximum: near
   * the tangency points the parabolic convergence is slow, so a few depth-8 words there are still far apart in ANY
   * correct flow. Measured at depth 8: shipped median 0 both ways, 95th percentile ≤ 5.6e-3; the seeded flow median
   * 0.04 (`phase48/t6-check-stats.mts`).
   */
  const h = 0.01;
  const nearest = (A, B) => {
    const m = new Map();
    for (let i = 0; i < B.length / 2; i++) { const k = `${Math.floor(B[2 * i] / h)},${Math.floor(B[2 * i + 1] / h)}`; (m.get(k) ?? m.set(k, []).get(k)).push(i); }
    const out = [];
    for (let i = 0; i < A.length / 2; i++) {
      const x = A[2 * i], y = A[2 * i + 1];
      if (!Number.isFinite(x) || Math.hypot(x, y) > 1.2) continue;   // the side of the packing at infinity is off-figure
      let best = Infinity;
      for (let r = 1; r <= 6 && best === Infinity; r++) {
        const cx = Math.floor(x / h), cy = Math.floor(y / h);
        for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) for (const j of m.get(`${cx + dx},${cy + dy}`) ?? []) best = Math.min(best, Math.hypot(B[2 * j] - x, B[2 * j + 1] - y));
      }
      out.push(Math.min(best, 0.1));
    }
    return Float64Array.from(out).sort();
  };
  const pc = (a, f) => a[Math.floor(f * (a.length - 1))];
  const qp = nearest(Q, P), pq = nearest(P, Q);
  const p50 = Math.max(pc(qp, 0.5), pc(pq, 0.5)), p95 = Math.max(pc(qp, 0.95), pc(pq, 0.95));
  return [p50 < 1e-3 && p95 < 0.01, `nearest distance median ${p50.toExponential(2)}, 95th percentile ${p95.toExponential(2)} (bounds 1e-3, 1e-2)`];
});

// ════════════════════════════════════════════════════════════════════════════════════════════════
console.log('\n=== E. affine handles ===\n');
await clause('§E matrix → handles → matrix round-trips to 1e-12 on 200 random transforms', GE, {
  what: 'shear applied before scale in one direction only', load: () => mutant('generators/flame/genome.ts', 'm01 = h.scaleX * h.shear', 'm01 = h.shear'),
}, (M) => {
  const r = M.rng(7);
  let worst = 0;
  for (let k = 0; k < 200; k++) {
    const t = { variation: 'linear', weight: 1, chance: 1, colour: 0, a: r() * 2 - 1, b: r() * 2 - 1, c: r() * 2 - 1, d: r() * 2 - 1, e: r() * 2 - 1, f: r() * 2 - 1 };
    const back = M.fromHandles(M.toHandles(t), t);
    for (const key of ['a', 'b', 'c', 'd', 'e', 'f']) worst = Math.max(worst, Math.abs(back[key] - t[key]));
  }
  return [worst < 1e-12, `worst ${worst.toExponential(2)}`];
});

// ════════════════════════════════════════════════════════════════════════════════════════════════
console.log('\n=== F. variations ===\n');
await clause('§F every registered variation is defined, labelled and finite on 10 000 points including the origin; the first 16 are Phase 48\'s', VA, {
  what: 'the guard removed from spherical', load: () => mutant('generators/flame/variations.ts', 'const r2 = Math.max(EPS, x * x + y * y); o[0] = x / r2;', 'const r2 = x * x + y * y; o[0] = x / r2;'),
}, (M) => {
  const names = M.VARIATION_NAMES;
  const o = new Float64Array(3);
  const bad = [];
  // a singular Möbius (all-zero, the defaults) divides by zero in every flame program; it is given the identity here
  // likewise a size-0 Modulus (flam3's default) wraps modulo 0 — degenerate everywhere, in flam3 too; it gets a size
  const P0 = { mobius: { re_a: 1, re_d: 1 }, modulus: { x: 1, y: 1 } };
  for (const v of names) {
    const def = M.VARIATION_DEFS[v];
    const P = { ...def.params, ...(P0[v] ?? {}) };
    def.precalc?.(P, { a: 1, b: 0.2, c: 0.3, d: 0, e: 1, f: -0.2 });
    let s = 7;
    const env = { rnd: () => { s = (s * 1664525 + 1013904223) >>> 0; return (s + 0.5) / 4294967296; } };
    for (let i = 0; i < 10000; i++) {
      const x = i === 0 ? 0 : Math.sin(i * 12.9898) * 3, y = i === 0 ? 0 : Math.cos(i * 78.233) * 3, z = i === 0 ? 0 : Math.sin(i * 3.7);
      def.fn(x, y, z, 0.8, P, env, o);
      if (!Number.isFinite(o[0]) || !Number.isFinite(o[1]) || !Number.isFinite(o[2])) { bad.push(v); break; }
    }
  }
  const P48 = ['linear', 'sinusoidal', 'spherical', 'swirl', 'horseshoe', 'polar', 'handkerchief', 'heart', 'disc', 'spiral',
    'hyperbolic', 'diamond', 'ex', 'julia', 'bubble', 'fisheye'];
  const total = names.length === Object.keys(M.VARIATION_DEFS).length && names.every((n) => typeof M.VARIATION_LABELS[n] === 'string')
    && JSON.stringify(M.ORIGINAL_VARIATIONS) === JSON.stringify(P48);
  return [total && bad.length === 0, `${names.length} variations, labelled and the 16 in order: ${total}; non-finite: [${bad}]`];
});

// ════════════════════════════════════════════════════════════════════════════════════════════════
console.log('\n=== G. the random-genome filter ===\n');
await clause('§G the filter accepts every prepared genome and rejects a dot-like and a blank one', GE, {
  what: 'the occupancy test disabled', load: () => mutant('generators/flame/genome.ts', 'if (occ < 0.08 * G * G)', 'if (false)'),
}, (M) => {
  const lin = (a, c, e, f) => ({ variation: 'linear', weight: 1, chance: 1, colour: 0, a, b: 0, c, d: 0, e, f });
  const prepared = PR.PREPARED_GENOMES.map((g) => [g.key, M.genomeReadsWell(g.genome)]);
  const accepted = prepared.every(([, r]) => r.ok);
  const dot = M.genomeReadsWell({ transforms: [lin(0, 0, 0, 0), lin(0, 0, 0, 0)] });
  // a line attractor: both maps collapse y and halve x — it fills a segment, ~64 of the 4 096 cells
  const blank = M.genomeReadsWell({ transforms: [lin(0.5, 0, 0, 0), lin(0.5, 0.5, 0, 0)] });
  return [accepted && !dot.ok && !blank.ok,
    `prepared accepted ${prepared.filter(([, r]) => r.ok).length}/${prepared.length}; dot-like ${dot.ok ? 'ACCEPTED' : `rejected (${dot.why})`}; blank ${blank.ok ? 'ACCEPTED' : `rejected (${blank.why})`}`];
});

// ════════════════════════════════════════════════════════════════════════════════════════════════
console.log('\n=== H. the cuburn blend law ===\n');
await clause('§H the blend reaches both decks at 0 and 1, is the identity on equal decks, and keeps a rotation\'s determinant sign', GE, {
  what: 'rotation + uniform-scale decomposition (destroys shear)',
  load: () => mutant('generators/flame/genome.ts', 'const r0 = lerpRow(A.a, A.b, B.a, B.b, t), r1 = lerpRow(A.d, A.e, B.d, B.e, t);',
    'const ang = lerpAngle(Math.atan2(A.d, A.a), Math.atan2(B.d, B.a), t), sc = lerp(Math.sqrt(Math.abs(A.a * A.e - A.b * A.d)), Math.sqrt(Math.abs(B.a * B.e - B.b * B.d)), t); const r0 = [sc * Math.cos(ang), -sc * Math.sin(ang)], r1 = [sc * Math.sin(ang), sc * Math.cos(ang)];'),
}, (M) => {
  const A = PR.GENOME_BY_KEY.spiralBloom.genome, B = PR.GENOME_BY_KEY.coralFlame.genome;
  const dist = (X, Y) => { let w = 0; X.transforms.forEach((t, i) => { const u = Y.transforms[i]; if (!u) return; for (const k of ['a', 'b', 'c', 'd', 'e', 'f']) w = Math.max(w, Math.abs(t[k] - u[k])); }); return w; };
  const e0 = dist(M.lerpGenome(A, B, 0), A), e1 = dist(M.lerpGenome(A, B, 1), B);
  const eq = Math.max(...[0.25, 0.5, 0.75].map((t) => dist(M.lerpGenome(A, A, t), A)));
  const rot = (th, s) => ({ variation: 'linear', weight: 1, chance: 1, colour: 0, a: s * Math.cos(th), b: -s * Math.sin(th), c: 0, d: s * Math.sin(th), e: s * Math.cos(th), f: 0 });
  let signFlips = 0;
  for (let k = 0; k <= 20; k++) {
    const m = M.lerpTransform(rot(0.3, 0.7), rot(2.9, 0.5), k / 20);
    if (!(m.a * m.e - m.b * m.d > 0)) signFlips++;
  }
  return [e0 < 1e-12 && e1 < 1e-12 && eq < 1e-12 && signFlips === 0,
    `t=0 ${e0.toExponential(1)}, t=1 ${e1.toExponential(1)}, equal decks ${eq.toExponential(1)}, determinant sign flips ${signFlips}`];
});
{
  // and the Mixer's endpoints are the decks EXACTLY (copies), the oracle `mixercheck` §C holds every law to
  const a = { genome: 'spiralBloom', transforms: PR.GENOME_BY_KEY.spiralBloom.genome.transforms };
  const b = { genome: 'coralFlame', transforms: PR.GENOME_BY_KEY.coralFlame.genome.transforms, motion: 'rotate' };
  const ok = JSON.stringify(LAWS.mixFlame(a, b, 0)) === JSON.stringify(a) && JSON.stringify(LAWS.mixFlame(a, b, 1)) === JSON.stringify(b);
  const mid = LAWS.mixFlame(a, b, 0.5);
  report(ok && mid.motion === 'rotate' && mid.genome === 'coralFlame', '§H the Mixer law: exact endpoints, categorical fields snap at 0.5',
    `endpoints exact ${ok}; at 0.5 genome ${mid.genome}, motion ${mid.motion}`);
}

// ════════════════════════════════════════════════════════════════════════════════════════════════
console.log('\n=== J. the flame holds still, and moves smoothly ===\n');
await clause('§J a still flame is bit-identical frame to frame; a rotating one moves < 5 % of its size per frame (p99)',
  await imp('generators/flame/figure.ts'), {
    what: 'each particle drawing fresh randoms every build (no fixed address — the chaos the owner saw)',
    // Phase 52: the step is `pickTransform` + `applyTransform` now; the seed is the same defect on the new path
    load: () => mutant('generators/flame/figure.ts', 'const kk = pickTransform(R, prev, addr(i, k, 4));',
      'const kk = pickTransform(R, prev, Math.random());'),
  }, (Fm) => {
    const FC = PR.GENOME_BY_KEY.spiralBloom.genome.transforms;
    const base = { genome: 'spiralBloom', transforms: FC, depthFromColour: 0, rotateTransform: 0, turnTime: 40,
      morphTo: 'coralFlame', morphTime: 50, route: 'flameGarden', routeTime: 120 };
    const N = 6000;
    const still = Fm.createFlameRuntime();
    Fm.stepFlame(still, { ...base, motion: 'off' }, 0, 1, N);
    const a = still.pos.slice();
    // a second runtime from scratch must draw the SAME flame (the address is a function of the index, not of a run)
    const again = Fm.createFlameRuntime();
    Fm.stepFlame(again, { ...base, motion: 'off' }, 5, 1, N);
    const sameStill = a.every((v, i) => v === again.pos[i]);
    const mv = Fm.createFlameRuntime();
    let t = 0;
    for (let f = 0; f < 120; f++) { Fm.stepFlame(mv, { ...base, motion: 'rotate' }, t, 1, N); t += 1 / 60; }
    const d = [];
    let prev = mv.pos.slice();
    for (let f = 0; f < 60; f++) {
      Fm.stepFlame(mv, { ...base, motion: 'rotate' }, t, 1, N); t += 1 / 60;
      for (let i = 0; i < N; i++) d.push(Math.hypot(mv.pos[3 * i] - prev[3 * i], mv.pos[3 * i + 1] - prev[3 * i + 1]));
      prev = mv.pos.slice();
    }
    d.sort((x, y) => x - y);
    const p99 = d[Math.floor(0.99 * (d.length - 1))];
    return [sameStill && p99 < 0.05, `still and reproducible ${sameStill}; rotating p99 per-frame step ${p99.toFixed(4)} of the half-size`];
  });

await clause('§J2 no frame of a moving flame moves much more than the others (the worst frame ≤ 4× the median frame)',
  await imp('generators/flame/figure.ts'), {
    what: 'every far mover switching at the same point of the glide (the 0.8 s pop the owner saw as stutter)',
    load: () => mutant('generators/flame/figure.ts', 'const second = u >= 0.05 + 0.9 * addr(i, 999, 6);', 'const second = u >= 0.5;'),
  }, (Fm) => {
    const c = { genome: 'coralFlame', transforms: PR.GENOME_BY_KEY.coralFlame.genome.transforms, depthFromColour: 0,
      motion: 'morph', rotateTransform: 0, turnTime: 40, morphTo: 'spiralBloom', morphTime: 50, route: 'flameGarden', routeTime: 120 };
    const N = 20000, rt = Fm.createFlameRuntime();
    let t = 0;
    for (let f = 0; f < 100; f++) { Fm.stepFlame(rt, c, t, 1, N); t += 1 / 60; }
    let prev = rt.pos.slice();
    const per = [];
    for (let f = 0; f < 120; f++) {
      Fm.stepFlame(rt, c, t, 1, N); t += 1 / 60;
      let sum = 0;
      for (let i = 0; i < N; i++) sum += Math.hypot(rt.pos[3 * i] - prev[3 * i], rt.pos[3 * i + 1] - prev[3 * i + 1]);
      per.push(sum / N);
      prev = rt.pos.slice();
    }
    const sorted = [...per].sort((x, y) => x - y), med = sorted[60], worst = sorted[119];
    return [worst <= 4 * med, `worst frame ${worst.toFixed(5)} vs median ${med.toFixed(5)} (${(worst / med).toFixed(1)}×)`];
  });

// The moving flame follows a SMOOTH curve through its poses: a straight glide kinks the velocity at every pose change
// (owner, 2026-11-25: "not showing completely smooth animation"; measured: an acceleration spike every 12 frames).
// ⚠️ The bound is 10×, not 4×: the Hermite curve makes the VELOCITY continuous (what a kink is), while its
// acceleration is piecewise linear and steps at each pose — invisible, and measured at 4.3× under this fast 40 s turn;
// a straight glide is ~10^12× (its acceleration is zero inside an interval and a spike at every pose).
// ⚠️ **40×, not 10× (2026-12-11): the 10× bound sat INSIDE the measurement's own noise and failed one `verify` in
// three.** Measured over 23 runs: 3.8×–13.7× (the legacy variations draw `Math.random` per frame, and `LEGACY_ENV`
// captures it at import, so the clause cannot seed it). The calibration below still separates by ~10^10.
await clause('§J3 a moving flame has no velocity kinks (the worst frame\'s acceleration ≤ 40× the median frame\'s)',
  await imp('generators/flame/figure.ts'), {
    what: 'a straight glide between two poses (linear weights)',
    load: () => mutant('generators/flame/figure.ts', 'const h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;',
      'const h00 = 1 - u, h10 = 0 * u3, h01 = u + 0 * u2, h11 = 0;'),
  }, (Fm) => {
    const c = { genome: 'spiralBloom', transforms: PR.GENOME_BY_KEY.spiralBloom.genome.transforms, depthFromColour: 0,
      motion: 'rotate', rotateTransform: 0, turnTime: 40, morphTo: 'coralFlame', morphTime: 50, route: 'flameGarden', routeTime: 120 };
    const N = 12000, rt = Fm.createFlameRuntime();
    let t = 0;
    for (let f = 0; f < 150; f++) { Fm.stepFlame(rt, c, t, 1, N); t += 1 / 60; }
    let p0 = rt.pos.slice(); Fm.stepFlame(rt, c, t, 1, N); t += 1 / 60;
    let p1 = rt.pos.slice();
    const acc = [];
    for (let f = 0; f < 90; f++) {
      Fm.stepFlame(rt, c, t, 1, N); t += 1 / 60;
      let sum = 0;
      for (let i = 0; i < N; i++) {
        const a = Math.hypot(rt.pos[3 * i] - 2 * p1[3 * i] + p0[3 * i], rt.pos[3 * i + 1] - 2 * p1[3 * i + 1] + p0[3 * i + 1]);
        if (a < 0.05) sum += a;   // the staggered switches are §J2's subject
      }
      acc.push(sum / N);
      p0 = p1; p1 = rt.pos.slice();
    }
    const s2 = [...acc].sort((x, y) => x - y), med = s2[45], worst = s2[89];
    return [worst <= 40 * med, `acceleration: worst ${worst.toExponential(2)} vs median ${med.toExponential(2)} (${(worst / med).toFixed(1)}×)`];
  });

// A motion's morph CROSS-FADES a differing variation: switching it at t = 0.5 made Coral Morph's flame jump between
// two frames (its box ±0.60 → ±1.92 in one second), so the frame could not fit it (owner: "starts in a zoom-in view").
await clause('§J4 a morph never jumps: the flame\'s size changes ≤ 15 % across every half second of the cycle',
  GE, {
    what: 'the variation switched at the midpoint (the Mixer\'s snap used in the motion)',
    load: () => mutant('generators/flame/genome.ts', 'if (a.variation !== b.variation && t > 0 && t < 1) {', 'if (false) {'),
  }, async (Gm) => {
    const A = PR.GENOME_BY_KEY.coralFlame.genome, B = PR.GENOME_BY_KEY.spiralBloom.genome;
    const half = (g) => {
      const s = Gm.sampleGenome(g, 600, 30, 10, 3);
      const xs = [], ys = [];
      for (let i = 0; i < s.length / 3; i++) { xs.push(s[3 * i]); ys.push(s[3 * i + 1]); }
      xs.sort((a, b) => a - b); ys.sort((a, b) => a - b);
      const q = (a, f) => a[Math.floor(f * (a.length - 1))];
      return Math.max(q(xs, 0.98) - q(xs, 0.02), q(ys, 0.98) - q(ys, 0.02)) / 2;
    };
    // the morph over 50 s with the cosine easing, sampled every half second through the midpoint region
    let worst = 0, at = 0;
    let prev = null;
    for (let tt = 10; tt <= 15.01; tt += 0.5) {
      const u = (1 - Math.cos(2 * Math.PI * tt / 50)) / 2;
      const h = half(Gm.morphGenome(A, B, u));
      if (prev !== null) { const r = Math.abs(Math.log(h / prev)); if (r > worst) { worst = r; at = tt; } }
      prev = h;
    }
    return [Math.exp(worst) - 1 <= 0.15, `largest size change in half a second ${(100 * (Math.exp(worst) - 1)).toFixed(0)} % (at ${at.toFixed(1)} s)`];
  });

console.log('\n=== K. heat from the figure ===\n');
// A material's `figure` heat IS the figure's own channel (a flame's Flame colour), so the flame's colour families reach
// the splat pass through temperature (where the field mappings fall back to Depth) and Fire's heat follows the flame.
await clause('§K under `figure` heat a flame\'s temperatures follow its Flame colour; a figure without a channel reads as `age`',
  await imp('generators/material.ts'), {
    what: 'the figure channel ignored (a constant heat)',
    load: () => mutant('generators/material.ts', 'heat = Math.min(1, Math.max(0, figureHeat![i] ?? 0)) * heatGain * heatScale;',
      'heat = 0.5 * heatGain * heatScale;'),
  }, async (Mm) => {
    const N = 4000;
    const mp = new Mm.MaterialProcessor(); mp.init(N);
    const vel = new Float32Array(N), pos = new Float32Array(N * 3), fig = new Float32Array(N);
    for (let i = 0; i < N; i++) fig[i] = (i * 0.618034) % 1;
    const cfg = { preset: 'Fire', splatRadius: 3, coreBrightness: 1, haloStrength: 1, falloffExponent: 2, thermalLag: 0.05,
      emissionIntensity: 1, heatMode: 'figure', heatGain: 1, blendMode: 'additive', colourRamp: 'fire', velocityStretch: 0 };
    for (let f = 0; f < 120; f++) mp.update(16.667, vel, pos, cfg, fig);
    const T = mp.getTemperatures?.() ?? mp.temperatures;
    let sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
    for (let i = 0; i < N; i++) { const x = fig[i], y = T[i]; sx += x; sy += y; sxx += x * x; syy += y * y; sxy += x * y; }
    const r = (N * sxy - sx * sy) / Math.sqrt((N * sxx - sx * sx) * (N * syy - sy * sy));
    // no channel: the fallback is `age`, so the temperatures are spread, never all cold
    const mp2 = new Mm.MaterialProcessor(); mp2.init(N);
    for (let f = 0; f < 120; f++) mp2.update(16.667, vel, pos, cfg, null);
    const T2 = mp2.getTemperatures?.() ?? mp2.temperatures;
    let hot = 0; for (let i = 0; i < N; i++) if (T2[i] > 0.3) hot++;
    return [r > 0.99 && hot > N * 0.2, `correlation with the flame colour ${Number.isFinite(r) ? r.toFixed(4) : 'n/a'}; without a channel ${(100 * hot / N).toFixed(0)} % above 0.3`];
  });

// ════════════════════════════════════════════════════════════════════════════════════════════════
console.log('\n=== L. Phase 52 — the flam3 model, the .flame reader, the gradient ===\n');
{
  const FF = await imp('generators/flame/flame-file.ts');
  const FIG = await imp('generators/flame/figure.ts');
  const FCF = await imp('generators/flame/config.ts');
  const PAL = await imp('presets/palettes.ts');
  /** A scripted uniform stream (the same draws for ours and the reference). */
  const stream = (seed) => { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return (s + 0.5) / 4294967296; }; };
  const xml = (xforms, extra = '') => `<flames><flame name="probe" size="100 100" center="0 0" scale="50">${xforms}${extra}</flame></flames>`;

  /*
   * §L1 — every new variation, and five originals for the atan2(x, y) convention, against an INDEPENDENT transcription of
   * flam3's `variations.c` (JWildfire's `*Func.java` for the 3-D ones), in flam3's own coefficient naming: the transform
   * is READ FROM XML (so the coefficient mapping is in the path), `c[i][j]` is flam3's `coefs` column i, row j.
   * The randomised variations draw from the same scripted stream in the same order.
   */
  const REF = {
    // originals (unweighted in ours: the caller multiplies — the reference adds weight · V)
    spherical: (x, y, z, w) => { const r2 = x * x + y * y + 1e-300; return [w * x / r2, w * y / r2, 0]; },
    swirl: (x, y, z, w) => { const r2 = x * x + y * y, s = Math.sin(r2), c = Math.cos(r2); return [w * (s * x - c * y), w * (c * x + s * y), 0]; },
    polar: (x, y, z, w) => [w * Math.atan2(x, y) / Math.PI, w * (Math.sqrt(x * x + y * y) - 1), 0],
    disc: (x, y, z, w) => { const a = Math.atan2(x, y) / Math.PI, r = Math.PI * Math.sqrt(x * x + y * y); return [w * a * Math.sin(r), w * a * Math.cos(r), 0]; },
    julia: (x, y, z, w, P, rnd) => { let a = 0.5 * Math.atan2(x, y); if (!(rnd() < 0.5)) a += Math.PI; const r = w * Math.sqrt(Math.sqrt(x * x + y * y)); return [r * Math.cos(a), r * Math.sin(a), 0]; },
    // flam3
    waves: (x, y, z, w, P, rnd, c) => [w * (x + c[1][0] * Math.sin(y / (c[2][0] * c[2][0] + 1e-10))), w * (y + c[1][1] * Math.sin(x / (c[2][1] * c[2][1] + 1e-10))), 0],
    popcorn: (x, y, z, w, P, rnd, c) => [w * (x + c[2][0] * Math.sin(Math.tan(3 * y))), w * (y + c[2][1] * Math.sin(Math.tan(3 * x))), 0],
    rectangles: (x, y, z, w, P) => [w * (P.x === 0 ? x : (2 * Math.floor(x / P.x) + 1) * P.x - x), w * (P.y === 0 ? y : (2 * Math.floor(y / P.y) + 1) * P.y - y), 0],
    pdj: (x, y, z, w, P) => [w * (Math.sin(P.a * y) - Math.cos(P.b * x)), w * (Math.sin(P.c * x) - Math.cos(P.d * y)), 0],
    fan2: (x, y, z, w, P) => {
      const dy = P.y, dx = Math.PI * (P.x * P.x + 1e-10), dx2 = 0.5 * dx;
      let a = Math.atan2(x, y); const r = w * Math.sqrt(x * x + y * y);
      const t = a + dy - dx * Math.trunc((a + dy) / dx);
      a = t > dx2 ? a - dx2 : a + dx2;
      return [r * Math.sin(a), r * Math.cos(a), 0];
    },
    curl: (x, y, z, w, P) => {
      const re = 1 + P.c1 * x + P.c2 * (x * x - y * y), im = P.c1 * y + 2 * P.c2 * x * y, r = w / (re * re + im * im);
      return [(x * re + y * im) * r, (y * re - x * im) * r, 0];
    },
    splits: (x, y, z, w, P) => [w * (x >= 0 ? x + P.x : x - P.x), w * (y >= 0 ? y + P.y : y - P.y), 0],
    mobius: (x, y, z, w, P) => {
      const ru = P.re_a * x - P.im_a * y + P.re_b, iu = P.re_a * y + P.im_a * x + P.im_b;
      const rv = P.re_c * x - P.im_c * y + P.re_d, iv = P.re_c * y + P.im_c * x + P.im_d, r = w / (rv * rv + iv * iv);
      return [r * (ru * rv + iu * iv), r * (iu * rv - ru * iv), 0];
    },
    radial_blur: (x, y, z, w, P, rnd) => {
      const g = w * (rnd() + rnd() + rnd() + rnd() - 2);
      const spin = Math.sin(P.angle * Math.PI / 2), zoom = Math.cos(P.angle * Math.PI / 2);
      const a = Math.atan2(y, x) + spin * g, rz = zoom * g - 1, ra = Math.sqrt(x * x + y * y);
      return [ra * Math.cos(a) + rz * x, ra * Math.sin(a) + rz * y, 0];
    },
    julian: (x, y, z, w, P, rnd) => {
      const t = Math.trunc(Math.abs(P.power) * rnd()), a = (Math.atan2(y, x) + 2 * Math.PI * t) / P.power;
      const r = w * Math.pow(x * x + y * y, P.dist / P.power / 2);
      return [r * Math.cos(a), r * Math.sin(a), 0];
    },
    blur: (x, y, z, w, P, rnd) => { const a = rnd() * 2 * Math.PI, r = w * rnd(); return [r * Math.cos(a), r * Math.sin(a), 0]; },
    gaussian_blur: (x, y, z, w, P, rnd) => { const a = rnd() * 2 * Math.PI, r = w * (rnd() + rnd() + rnd() + rnd() - 2); return [r * Math.cos(a), r * Math.sin(a), 0]; },
    // flam3 — the thirty of the follow-up, in flam3's helper names (sumsq, sqrt, atan = atan2(x,y), atanyx = atan2(y,x),
    // sina = x/sqrt, cosa = y/sqrt; EPS 1e-10; M_2_PI = 2/π; fmod keeps the dividend's sign, as JS % does)
    ...(() => {
      const EPS = 1e-10, M_2_PI = 2 / Math.PI, PI = Math.PI;
      const H = (x, y) => { const sumsq = x * x + y * y, sqrt = Math.sqrt(sumsq); return { sumsq, sqrt, atan: Math.atan2(x, y), atanyx: Math.atan2(y, x), sina: x / sqrt, cosa: y / sqrt }; };
      return {
        foci: (x, y, z, w) => { const expx = Math.exp(x) * 0.5, expnx = 0.25 / expx, tmp = w / (expx + expnx - Math.cos(y)); return [tmp * (expx - expnx), tmp * Math.sin(y), 0]; },
        cylinder: (x, y, z, w) => [w * Math.sin(x), w * y, 0],
        eyefish: (x, y, z, w) => { const r = (w * 2) / (H(x, y).sqrt + 1); return [r * x, r * y, 0]; },
        bipolar: (x, y, z, w, P) => {
          const h = H(x, y), t = h.sumsq + 1, x2 = 2 * x, ps = -(PI / 2) * P.shift;
          let yy = 0.5 * Math.atan2(2 * y, h.sumsq - 1) + ps;
          if (yy > PI / 2) yy = -PI / 2 + ((yy + PI / 2) % PI); else if (yy < -PI / 2) yy = PI / 2 - ((PI / 2 - yy) % PI);
          return [w * 0.25 * M_2_PI * Math.log((t + x2) / (t - x2)), w * M_2_PI * yy, 0];
        },
        loonie: (x, y, z, w) => { const r2 = H(x, y).sumsq, w2 = w * w; if (r2 < w2) { const r = w * Math.sqrt(w2 / r2 - 1); return [r * x, r * y, 0]; } return [w * x, w * y, 0]; },
        // Fractorium's log (`log_base`; flam3's is base e): w · ln(sumsq) · 0.5 / ln(base)
        log: (x, y, z, w, P) => [w * Math.log(H(x, y).sumsq) * (0.5 / Math.log(P.base ?? Math.E)), w * H(x, y).atanyx, 0],
        elliptic: (x, y, z, w) => {
          const tmp = H(x, y).sumsq + 1, x2 = 2 * x, xmax = 0.5 * (Math.sqrt(tmp + x2) + Math.sqrt(tmp - x2)), a = x / xmax;
          let b = 1 - a * a, ssx = xmax - 1; const ww = w / (PI / 2);
          b = b < 0 ? 0 : Math.sqrt(b); ssx = ssx < 0 ? 0 : Math.sqrt(ssx);
          return [ww * Math.atan2(a, b), y > 0 ? ww * Math.log(xmax + ssx) : -ww * Math.log(xmax + ssx), 0];
        },
        noise: (x, y, z, w, P, rnd) => { const tmpr = rnd() * 2 * PI, r = w * rnd(); return [x * r * Math.cos(tmpr), y * r * Math.sin(tmpr), 0]; },
        cross: (x, y, z, w) => { const s = x * x - y * y, r = w * Math.sqrt(1 / (s * s + EPS)); return [x * r, y * r, 0]; },
        square: (x, y, z, w, P, rnd) => { const a = w * (rnd() - 0.5); return [a, w * (rnd() - 0.5), 0]; },
        wedge: (x, y, z, w, P) => {
          const h = H(x, y); let r = h.sqrt, a = h.atanyx + P.swirl * r;
          const c = Math.floor((P.count * a + PI) * (1 / PI) * 0.5), comp = 1 - P.angle * P.count * (1 / PI) * 0.5;
          a = a * comp + c * P.angle; r = w * (r + P.hole);
          return [r * Math.cos(a), r * Math.sin(a), 0];
        },
        butterfly: (x, y, z, w) => { const wx = w * 1.3029400317411197908970256609023, y2 = y * 2, r = wx * Math.sqrt(Math.abs(y * x) / (EPS + x * x + y2 * y2)); return [r * x, r * y2, 0]; },
        scry: (x, y, z, w) => { const h = H(x, y), r = 1 / (h.sqrt * (h.sumsq + 1 / (w + EPS))); return [x * r, y * r, 0]; },
        lazysusan: (x0, y0, z, w, P) => {
          const x = x0 - P.x, y = y0 + P.y; let r = Math.sqrt(x * x + y * y);
          if (r < w) { const a = Math.atan2(y, x) + P.spin + P.twist * (w - r); r = w * r; return [r * Math.cos(a) + P.x, r * Math.sin(a) - P.y, 0]; }
          r = w * (1 + P.space / r); return [r * x + P.x, r * y - P.y, 0];
        },
        ngon: (x, y, z, w, P) => {
          const h = H(x, y), rf = Math.pow(h.sumsq, P.power / 2), b = 2 * PI / P.sides;
          let phi = h.atanyx - b * Math.floor(h.atanyx / b); if (phi > b / 2) phi -= b;
          let amp = P.corners * (1 / (Math.cos(phi) + EPS) - 1) + P.circle; amp /= (rf + EPS);
          return [w * x * amp, w * y * amp, 0];
        },
        juliascope: (x, y, z, w, P, rnd) => {
          const rN = Math.abs(P.power), cn = P.dist / P.power / 2, t = Math.trunc(rN * rnd()), h = H(x, y);
          const tmpr = (t & 1) === 0 ? (2 * PI * t + h.atanyx) / P.power : (2 * PI * t - h.atanyx) / P.power, r = w * Math.pow(h.sumsq, cn);
          return [r * Math.cos(tmpr), r * Math.sin(tmpr), 0];
        },
        auger: (x, y, z, w, P) => {
          const s = Math.sin(P.freq * x), t = Math.sin(P.freq * y);
          const dy = y + P.weight * (P.scale * s / 2 + Math.abs(y) * s), dx = x + P.weight * (P.scale * t / 2 + Math.abs(x) * t);
          return [w * (x + P.sym * (dx - x)), w * dy, 0];
        },
        polar2: (x, y, z, w) => { const p2v = w / PI; return [p2v * H(x, y).atan, p2v / 2 * Math.log(H(x, y).sumsq), 0]; },
        stripes: (x, y, z, w, P) => { const rx = Math.floor(x + 0.5), ox = x - rx; return [w * (ox * (1 - P.space) + rx), w * (y + ox * ox * P.warp), 0]; },
        whorl: (x, y, z, w, P) => { const h = H(x, y), r = h.sqrt, a = r < w ? h.atanyx + P.inside / (w - r) : h.atanyx + P.outside / (w - r); return [w * r * Math.cos(a), w * r * Math.sin(a), 0]; },
        modulus: (x, y, z, w, P) => {
          const xr = 2 * P.x, yr = 2 * P.y;
          const X = x > P.x ? -P.x + ((x + P.x) % xr) : x < -P.x ? P.x - ((P.x - x) % xr) : x;
          const Y = y > P.y ? -P.y + ((y + P.y) % yr) : y < -P.y ? P.y - ((P.y - y) % yr) : y;
          return [w * X, w * Y, 0];
        },
        cosh: (x, y, z, w) => [w * Math.cosh(x) * Math.cos(y), w * Math.sinh(x) * Math.sin(y), 0],
        perspective: (x, y, z, w, P) => {
          const ang = P.angle * PI / 2, vsin = Math.sin(ang), vfcos = P.dist * Math.cos(ang), t = 1 / (P.dist - y * vsin);
          return [w * P.dist * x * t, w * vfcos * y * t, 0];
        },
        csch: (x, y, z, w) => { const den = 2 / (Math.cosh(2 * x) - Math.cos(2 * y)); return [w * den * Math.sinh(x) * Math.cos(y), -w * den * Math.cosh(x) * Math.sin(y), 0]; },
        bent: (x, y, z, w) => [w * (x < 0 ? x * 2 : x), w * (y < 0 ? y / 2 : y), 0],
        power: (x, y, z, w) => { const h = H(x, y), r = w * Math.pow(h.sqrt, h.sina); return [r * h.cosa, r * h.sina, 0]; },
        curve: (x, y, z, w, P) => {
          const xl = Math.max(1e-20, P.xlength * P.xlength), yl = Math.max(1e-20, P.ylength * P.ylength);
          return [w * (x + P.xamp * Math.exp(-y * y / xl)), w * (y + P.yamp * Math.exp(-x * x / yl)), 0];
        },
        flux: (x, y, z, w, P) => {
          const xpw = x + w, xmw = x - w, avgr = w * (2 + P.spread) * Math.sqrt(Math.sqrt(y * y + xpw * xpw) / Math.sqrt(y * y + xmw * xmw));
          const avga = (Math.atan2(y, xmw) - Math.atan2(y, xpw)) * 0.5;
          return [avgr * Math.cos(avga), avgr * Math.sin(avga), 0];
        },
        rings2: (x, y, z, w, P) => {
          const h = H(x, y); let r = h.sqrt; const dx = P.val * P.val + EPS;
          r += -2 * dx * Math.trunc((r + dx) / (2 * dx)) + r * (1 - dx);
          return [w * h.sina * r, w * h.cosa * r, 0];
        },
        edisc: (x, y, z, w) => {
          const tmp = H(x, y).sumsq + 1, tmp2 = 2 * x, xmax = (Math.sqrt(tmp + tmp2) + Math.sqrt(tmp - tmp2)) * 0.5;
          const a1 = Math.log(xmax + Math.sqrt(xmax - 1)), a2 = -Math.acos(x / xmax), ww = w / 11.57034632;
          let snv = Math.sin(a1); const csv = Math.cos(a1); if (y > 0) snv = -snv;
          return [ww * Math.cosh(a2) * csv, ww * Math.sinh(a2) * snv, 0];
        },
      };
    })(),
    // JWildfire (3-D)
    hemisphere: (x, y, z, w) => { const r = w / Math.sqrt(x * x + y * y + 1); return [x * r, y * r, r]; },
    julia3D: (x, y, z, w, P, rnd) => {
      const ap = Math.abs(P.power), cp = (1 / P.power - 1) * 0.5, zz = z / ap, r2d = x * x + y * y, r = w * Math.pow(r2d + zz * zz, cp);
      const r2 = r * Math.sqrt(r2d), k = Math.trunc(rnd() * ap), a = (Math.atan2(y, x) + 2 * Math.PI * k) / P.power;
      return [r2 * Math.cos(a), r2 * Math.sin(a), r * zz];
    },
    curl3D: (x, y, z, w, P) => {
      const r2 = x * x + y * y + z * z, c2 = P.cx * P.cx + P.cy * P.cy + P.cz * P.cz;
      const r = w / (r2 * c2 + 2 * P.cx * x - 2 * P.cy * y + 2 * P.cz * z + 1);
      return [r * (x + P.cx * r2), r * (y - P.cy * r2), r * (z + P.cz * r2)];
    },
    linear3D: (x, y, z, w) => [w * x, w * y, w * z],
  };
  const PARAMS = {
    rectangles: { x: 0.37, y: 0.61 }, pdj: { a: 1.3, b: -2.1, c: 0.7, d: 2.9 }, fan2: { x: 0.8, y: 0.3 }, curl: { c1: 0.4, c2: -0.2 },
    splits: { x: 0.2, y: -0.15 }, mobius: { re_a: 1, im_a: 0.3, re_b: 0.2, im_b: -0.1, re_c: 0.4, im_c: 0.2, re_d: 1, im_d: -0.3 },
    radial_blur: { angle: 0.35 }, julian: { power: 5, dist: 1.4 }, julia3D: { power: 3 }, curl3D: { cx: 0.1, cy: 0.2, cz: -0.15 },
    // the follow-up's thirty: every parameter off its default, so a swapped or ignored one shows
    bipolar: { shift: 0.3 }, wedge: { angle: 0.4, hole: 0.1, count: 3, swirl: 0.2 },
    lazysusan: { space: 0.3, twist: 0.5, spin: 0.7, x: 0.1, y: -0.2 }, ngon: { sides: 6, power: 2.5, circle: 0.8, corners: 1.5 },
    juliascope: { power: 4, dist: 1.3 }, auger: { freq: 2, weight: 0.7, sym: 0.4, scale: 1.2 }, stripes: { space: 0.3, warp: 1.5 },
    whorl: { inside: 0.2, outside: 0.5 }, modulus: { x: 0.7, y: 0.9 }, perspective: { angle: 0.4, dist: 2 },
    curve: { xamp: 0.5, yamp: -0.4, xlength: 1.2, ylength: 0.8 }, flux: { spread: 0.6 }, rings2: { val: 0.6 }, log: { base: 2 },
  };
  await clause('§L1 every new variation (and five originals) equals an independent flam3 / JWildfire transcription at 400 points',
    VA, { what: 'waves reading the affine\'s d instead of its b', load: () => mutant('generators/flame/variations.ts', 'P.b = xf.b; P.e = xf.e;', 'P.b = xf.d; P.e = xf.e;') },
    (M) => {
      const bad = [];
      let worst = 0;
      const coefs = [0.83, -0.27, 0.31, 0.92, 0.17, -0.41];   // flam3 order: c[0] = (a, b), c[1] = (c, d), c[2] = (e, f)
      const c = [[coefs[0], coefs[1]], [coefs[2], coefs[3]], [coefs[4], coefs[5]]];
      for (const [v, ref] of Object.entries(REF)) {
        const w = 0.7;
        const P = PARAMS[v] ?? {};
        const ps = Object.entries(P).map(([k, val]) => ` ${v}_${k}="${val}"`).join('');
        const t = FF.parseFlameFile(xml(`<xform weight="1" color="0" coefs="${coefs.join(' ')}" ${v}="${w}"${ps}/>`))[0].config.transforms[0];
        const term = t.variations[0];
        if (term.name !== v) { bad.push(`${v}: read as ${term.name}`); continue; }
        const def = M.VARIATION_DEFS[v];
        const Pm = { ...def.params, ...(term.params ?? {}) };
        def.precalc?.(Pm, t);
        const o = new Float64Array(3);
        const pts = stream(17);
        for (let i = 0; i < 400; i++) {
          const x0 = pts() * 4 - 2, y0 = pts() * 4 - 2, z0 = pts() * 2 - 1;
          // OUR affine (the mapping under test) and flam3's, from the same coefficients
          const ax = t.a * x0 + t.b * y0 + t.c, ay = t.d * x0 + t.e * y0 + t.f;
          const fx = c[0][0] * x0 + c[1][0] * y0 + c[2][0], fy = c[0][1] * x0 + c[1][1] * y0 + c[2][1];
          const r1 = stream(1000 + i), r2 = stream(1000 + i);
          def.fn(ax, ay, z0, term.weight, Pm, { rnd: r1 }, o);
          const ours = def.unweighted ? [term.weight * o[0], term.weight * o[1], 0] : [o[0], o[1], o[2]];
          const want = ref(fx, fy, z0, w, P, r2, c);
          for (let q = 0; q < 3; q++) {
            const e = Math.abs(ours[q] - want[q]) / Math.max(1, Math.abs(want[q]));
            if (!(e <= 1e-9)) { if (!bad.some((b) => b.startsWith(v))) bad.push(`${v}[${q}] ${ours[q]} vs ${want[q]}`); }
            else worst = Math.max(worst, e);
          }
        }
      }
      return [bad.length === 0, `${Object.keys(REF).length} variations; worst ${worst.toExponential(1)}; off: [${bad.slice(0, 3).join('; ')}]`];
    });

  await clause('§L2 `coefs="a b c d e f"` reads as x\' = a·x + c·y + e, y\' = b·x + d·y + f (flam3\'s column order), `post` the same',
    FF, { what: 'the coefficients read row-major', load: () => mutant('generators/flame/flame-file.ts', 'a: ca!, b: cc!, c: ce!, d: cb!, e: cd!, f: cf!,', 'a: ca!, b: cb!, c: cc!, d: cd!, e: ce!, f: cf!,') },
    (M) => {
      const [a, b, c, d, e, f] = [0.9, 0.2, -0.3, 0.7, 0.11, -0.05];
      const [pa, pb, pc, pd, pe, pf] = [1.1, -0.4, 0.25, 0.8, -0.2, 0.3];
      const t = M.parseFlameFile(xml(`<xform weight="1" color="0" coefs="${a} ${b} ${c} ${d} ${e} ${f}" post="${pa} ${pb} ${pc} ${pd} ${pe} ${pf}" linear="1"/>`))[0].config.transforms[0];
      const R = GE.resolveGenome({ transforms: [t] });
      const out = new Float64Array(3);
      let worst = 0;
      for (const [x, y] of [[0.3, -0.7], [1.2, 0.4], [-0.9, -0.2]]) {
        GE.applyTransform(R.xf[0], x, y, 0, { rnd: () => 0.5 }, out);
        const u = a * x + c * y + e, v = b * x + d * y + f;
        const X = pa * u + pc * v + pe, Y = pb * u + pd * v + pf;
        worst = Math.max(worst, Math.abs(out[0] - X), Math.abs(out[1] - Y));
      }
      return [worst < 1e-12, `worst ${worst.toExponential(1)}`];
    });

  await clause('§L3 a flame\'s camera is y-DOWN (flam3\'s raster): a point above the centre in flame space draws BELOW it',
    FIG, { what: 'the camera\'s y flip removed', load: () => mutant('generators/flame/figure.ts', 'rt.pos[i * 3 + 1] = -(dx * sr + dy * cr) * k;', 'rt.pos[i * 3 + 1] = (dx * sr + dy * cr) * k;') },
    (M) => {
      // one contraction onto the point (0.3, 0.5); the camera centred on (0.3, 0.2), scale = height / 2 (one unit = one unit)
      const lin = { variation: 'linear', weight: 1, chance: 1, colour: 0, a: 0, b: 0, c: 0.3, d: 0, e: 0, f: 0.5, variations: [{ name: 'linear', weight: 1 }] };
      const cfg = FCF.resolveFlame({ genome: 'own', transforms: [lin, { ...lin }], motion: 'off', camera: { centre: [0.3, 0.2], scale: 50, height: 100, rotate: 0 } });
      const rt = M.createFlameRuntime();
      M.stepFlame(rt, cfg, 0, 1, 200);
      let mx = 0, my = 0;
      for (let i = 0; i < 200; i++) { mx += rt.pos[3 * i] / 200; my += rt.pos[3 * i + 1] / 200; }
      return [Math.abs(mx) < 1e-9 && Math.abs(my + 0.3) < 1e-9, `drawn at (${mx.toFixed(4)}, ${my.toFixed(4)}); want (0, −0.3)`];
    });

  await clause('§L4 xaos: a zero entry is NEVER taken, a non-zero one is (1e5 steps)',
    GE, { what: 'the xaos weights ignored', load: () => mutant('generators/flame/genome.ts', 's += Math.max(0, g.transforms[j]!.chance * (t.xaos[j] ?? 1));', 's += Math.max(0, g.transforms[j]!.chance);') },
    (M) => {
      const lin = (c) => ({ variation: 'linear', weight: 1, chance: 1, colour: 0, a: 0.5, b: 0, c, d: 0, e: 0.5, f: 0 });
      // after 0 never 0 again; after 1 never 2
      const g = { transforms: [{ ...lin(0), xaos: [0, 1, 1] }, { ...lin(1), xaos: [1, 1, 0] }, lin(-1)] };
      const R = M.resolveGenome(g);
      const r = stream(5);
      let prev = -1, forbidden = 0;
      const seen = new Set();
      for (let i = 0; i < 1e5; i++) {
        const k = M.pickTransform(R, prev, r());
        if ((prev === 0 && k === 0) || (prev === 1 && k === 2)) forbidden++;
        seen.add(`${prev}>${k}`);
        prev = k;
      }
      const allowed = ['0>1', '0>2', '1>0', '1>1', '2>0', '2>1', '2>2'].every((s) => seen.has(s));
      return [forbidden === 0 && allowed, `${forbidden} forbidden transitions; every allowed one taken: ${allowed}`];
    });

  const camId = { centre: [0, 0], scale: 50, height: 100, rotate: 0 };
  const T = (a, c, extra = {}) => ({ variation: 'linear', weight: 1, chance: 1, colour: 0, a, b: 0, c, d: 0, e: a, f: 0, variations: [{ name: 'linear', weight: 1 }], ...extra });
  await clause('§L5 a transform of opacity 0 is never DRAWN: no point lands in its image (x ≈ 10–11), while it still shapes the flame',
    FIG, { what: 'opacity ignored', load: () => mutant('generators/flame/figure.ts', 'visible = t.opacity >= 1 || addr(i, k, 7) < t.opacity;', 'visible = true;') },
    (M) => {
      const cfg = FCF.resolveFlame({ genome: 'own', transforms: [T(0.5, 0), T(0.1, 10, { opacity: 0 })], motion: 'off', camera: camId });
      const rt = M.createFlameRuntime();
      M.stepFlame(rt, cfg, 0, 1, 20000);
      let mx = -Infinity, shaped = 0;
      for (let i = 0; i < 20000; i++) { const x = rt.pos[3 * i]; mx = Math.max(mx, x); if (x > 2) shaped++; }
      return [mx < 8 && shaped > 1000, `max drawn x ${mx.toFixed(3)} (hidden image at ≥ 10); ${shaped} points beyond 2 (the hidden map's influence)`];
    });

  await clause('§L6 the final transform moves the DRAWN point only — it is never fed back into the iteration',
    FIG, { what: 'the final transform fed back', load: () => mutant('generators/flame/figure.ts', 'x = out[0]!; y = out[1]!; z = out[2]!; c = t.speed', 'if (R.final) applyTransform(R.final, out[0]!, out[1]!, out[2]!, ENV.at(i, k), out); x = out[0]!; y = out[1]!; z = out[2]!; c = t.speed') },
    (M) => {
      // the attractor of x/2 and x/2 + 1 is [0, 2]; the final adds 3 → drawn in [3, 5], mean 4 (fed back it would drift to ≥ 6)
      const cfg = FCF.resolveFlame({ genome: 'own', transforms: [T(0.5, 0), T(0.5, 1)], finalTransform: T(1, 3), motion: 'off', camera: camId });
      const rt = M.createFlameRuntime();
      M.stepFlame(rt, cfg, 0, 1, 20000);
      let lo = Infinity, hi = -Infinity, s = 0;
      for (let i = 0; i < 20000; i++) { const x = rt.pos[3 * i]; lo = Math.min(lo, x); hi = Math.max(hi, x); s += x; }
      const mean = s / 20000;
      return [lo > 2.99 && hi < 5.01 && Math.abs(mean - 4) < 0.05, `drawn x in [${lo.toFixed(3)}, ${hi.toFixed(3)}], mean ${mean.toFixed(3)}; want [3, 5], 4`];
    });

  await clause('§L7 the reader: names, xaos (`chaos`), opacity, colour speed (and `symmetry`), the final transform, the palette, and an unknown variation SUBSTITUTED and reported',
    FF, { what: 'a substituted variation not reported', load: () => mutant('generators/flame/flame-file.ts', '      substituted.add(base);\n', '') },
    (M) => {
      const hex = Array.from({ length: 256 }, (_, i) => [i, 255 - i, (i * 7) % 256].map((v) => v.toString(16).padStart(2, '0')).join('')).join('');
      const text = `<flames><flame name="Two &amp; One" size="200 100" center="0.5 -0.25" scale="40" zoom="1" rotate="30">`
        + `<xform weight="0.5" color="0.25" coefs="1 0 0 1 0 0" spherical="1" chaos="0 1"/>`
        + `<xform weight="2" color="1" symmetry="0.5" opacity="0.4" coefs="0.5 0 0 0.5 0.1 0" julian="0.8" julian_power="3" julian_dist="1" no_such_var="0.3"/>`
        + `<finalxform color="0" color_speed="0" coefs="1 0 0 1 0 0" bubble="1"/>`
        + `<palette count="256" format="RGB">${hex}</palette></flame></flames>`;
      const [f] = M.parseFlameFile(text);
      const [t0, t1] = f.config.transforms;
      const checks = {
        name: f.name.includes('Two'), xaos: JSON.stringify(t0.xaos) === '[0,1]', chance: t0.chance === 0.5 && t1.chance === 2,
        opacity: t1.opacity === 0.4 && t0.opacity === undefined, colorSpeed: t1.colorSpeed === 0.25,
        julian: t1.variations.some((v) => v.name === 'julian' && v.params?.power === 3),
        substituted: JSON.stringify(f.substituted) === '["no_such_var"]' && t1.variations.some((v) => v.name === 'linear' && v.weight === 0.3),
        final: f.config.finalTransform?.variations?.[0]?.name === 'bubble' && f.config.finalTransform.colorSpeed === 0,
        camera: f.config.camera?.centre?.[0] === 0.5 && f.config.camera.scale === 80 && f.config.camera.rotate === 30 && f.config.camera.height === 100,
        palette: f.palette === hex,
      };
      const off = Object.entries(checks).filter(([, ok]) => !ok).map(([k]) => k);
      return [off.length === 0, `wrong: [${off}]`];
    });

  await clause('§L8 the gradient palette: a flame\'s 256 colours reach the LUT in order, R G B (1536 hex digits)',
    PAL, { what: 'the channels read in the wrong order', load: () => mutant('presets/palettes.ts', 'data[i * 4] = parseInt(hex.slice(i * 6, i * 6 + 2), 16);', 'data[i * 4] = parseInt(hex.slice(i * 6 + 4, i * 6 + 6), 16);') },
    (M) => {
      const cols = Array.from({ length: 256 }, (_, i) => [i, 255 - i, (i * 37) % 256]);
      const hex = cols.map((c) => c.map((v) => v.toString(16).padStart(2, '0')).join('')).join('');
      const name = M.gradientPalette(hex);
      const lut = M.getPaletteLUT(name);
      let off = 0;
      for (let i = 0; i < 256; i++) for (let q = 0; q < 3; q++) if (lut?.[i * 4 + q] !== cols[i][q]) off++;
      return [M.isGradientPalette(name) && lut?.length === 1024 && off === 0, `${off} channel values off`];
    });

  await clause('§L9 a Phase 48 transform `{V, w}` steps BIT-identically to its law (1 − w)·A(p) + w·V(A(p)), all 16 originals',
    GE, { what: 'the linear complement rounded to float32 (a bit-level drift; the term ORDER cannot be seeded: IEEE addition commutes)', load: () => mutant('generators/flame/genome.ts', "return [{ name: 'linear', weight: 1 - t.weight }, { name: t.variation, weight: t.weight }];", "return [{ name: 'linear', weight: Math.fround(1 - t.weight) }, { name: t.variation, weight: t.weight }];") },
    (M) => {
      const out = new Float64Array(3), tmp = new Float64Array(3), v = new Float64Array(3);
      const diff = [];
      for (const name of VA.ORIGINAL_VARIATIONS) {
        const t = { variation: name, weight: 0.37, chance: 1, colour: 0.6, a: 0.71, b: -0.32, c: 0.12, d: 0.29, e: 0.83, f: -0.21 };
        const g = { transforms: [t] };
        const pts = stream(3);
        for (let i = 0; i < 500; i++) {
          const x = pts() * 4 - 2, y = pts() * 4 - 2, col = pts(), r2 = pts();
          M.flameStep(g, M.cumulativeChances(g), x, y, col, 0.1, r2, out, tmp);
          const ax = t.a * x + t.b * y + t.c, ay = t.d * x + t.e * y + t.f;
          VA.VARIATION_DEFS[name].fn(ax, ay, 0, 1, {}, { rnd: () => r2 }, v);
          const X = (1 - t.weight) * ax + t.weight * v[0], Y = (1 - t.weight) * ay + t.weight * v[1];
          if (!Object.is(out[0], X) || !Object.is(out[1], Y)) { diff.push(name); break; }
        }
      }
      return [diff.length === 0, `not bit-identical: [${diff}]`];
    });
  const ARTG = (await imp('generators/flame/artist-genomes.ts')).ARTIST_GENOMES;

  // ── Phase 52 follow-up: REFILL (a still flame renews a share of its points per second) ──
  const RG = ART_GJ();
  const refillCfg = (r) => FCF.resolveFlame({ genome: 'own', transforms: RG.genome.transforms, finalTransform: RG.genome.finalTransform, motion: 'off', camera: RG.camera, ...(r ? { refill: r } : {}) });
  /** run `frames` frames of `dtScale` each; return the share of slots whose drawn position changed, and the runtime */
  const refillRun = (M, r, frames, dtScale, N = 6000) => {
    const cfg = refillCfg(r);
    const rt = M.createFlameRuntime();
    M.stepFlame(rt, cfg, 0, 1, N);
    const before = Float64Array.from(rt.pos);
    for (let f = 1; f <= frames; f++) M.stepFlame(rt, cfg, (f * dtScale) / 60, dtScale, N);
    let moved = 0;
    for (let s = 0; s < N; s++) if (rt.pos[3 * s] !== before[3 * s] || rt.pos[3 * s + 1] !== before[3 * s + 1]) moved++;
    return { share: moved / N, rt, cfg, N };
  };
  function ART_GJ() { return ARTG.find((g) => g.key === 'tyrantwave-grand-julian-b'); }

  await clause('§L10 refill renews its share per SECOND at any frame rate (0.5 / s for 1 s: half the points moved, at 60 and at 30 fps)',
    FIG, { what: 'the refill phase advanced per FRAME, not per second', load: () => mutant('generators/flame/figure.ts', 'rt.refillPhase += refill * dt;', 'rt.refillPhase += refill / 60;') },
    (M) => {
      // a staggered renewal moves each slot once when its own phase point passes: over phase Δ = 0.5 that is HALF the
      // slots; a renewed slot can land on its old pixel only by chance, so "moved" ≈ 0.5 (the e-folding is not involved)
      const a = refillRun(M, 0.5, 60, 1), b = refillRun(M, 0.5, 30, 2);
      const ok = Math.abs(a.share - 0.5) < 0.04 && Math.abs(b.share - 0.5) < 0.04;
      return [ok, `moved after 1 s: ${(100 * a.share).toFixed(1)} % at 60 fps, ${(100 * b.share).toFixed(1)} % at 30 fps (want 50 ± 4)`];
    });

  await clause('§L10b the due-slot sweep never skips a slot: after 200 frames every slot\'s epoch equals its exact epoch',
    FIG, { what: 'the sweep window narrowed past its float guard', load: () => mutant('generators/flame/figure.ts', 'q = lowerBound(rt.refillAt, lo - EPS)', 'q = lowerBound(rt.refillAt, lo + 2e-3)') },
    (M) => {
      const { rt, N } = refillRun(M, 1.7, 200, 1);
      // the exact epoch of slot s is floor(phase + h_s); h_s is recovered from the sorted table (refillAt = 1 − h)
      const h = new Float64Array(N);
      for (let q = 0; q < N; q++) h[rt.refillOrder[q]] = 1 - rt.refillAt[q];
      let stale = 0;
      for (let s = 0; s < N; s++) if (rt.epoch[s] !== Math.floor(rt.refillPhase + h[s])) stale++;
      return [stale === 0 && rt.refillOrder.length === N, `${stale} stale slots of ${N} (phase ${rt.refillPhase.toFixed(3)})`];
    });

  await clause('§L11 a renewed pose equals a FULL build at the same phase, bit for bit, but for rare predecessor copies at the outlier edge',
    FIG, { what: 'a renewal rebuilt at its OLD address', load: () => mutant('generators/flame/figure.ts', 'buildRange(g, cum, P, s, s + 1, rt.epoch);', 'buildRange(g, cum, P, s, s + 1);') },
    (M) => {
      const { rt, cfg, N } = refillRun(M, 1.3, 90, 1);
      const fresh = M.createFlameRuntime();
      fresh.refillPhase = rt.refillPhase;
      M.stepFlame(fresh, cfg, 90 / 60, 0, N);   // dtScale 0: the full build only, no renewal step
      // ⚠️ measured: a handful of slots differ, and each is the OUTLIER rule — a full build measures its box from the new
      // pose, a renewal keeps the pose's box, so near the edge one side keeps a far point and the other takes its
      // predecessor's place (`t8-refill-diff.mts`). So: every slot equals the full build, OR one side is a predecessor
      // copy there — and those stay rare (≤ 0.2 %). A renewal at the wrong address differs on thousands of plain slots.
      const same = (a, s, b, q) => Object.is(a[3 * s], b[3 * q]) && Object.is(a[3 * s + 1], b[3 * q + 1]) && Object.is(a[3 * s + 2], b[3 * q + 2]);
      let copies = 0, plain = 0;
      for (let s = 0; s < N; s++) {
        if (same(rt.pos, s, fresh.pos, s)) continue;
        if (s > 0 && (same(rt.pos, s, rt.pos, s - 1) || same(fresh.pos, s, fresh.pos, s - 1))) copies++; else plain++;
      }
      return [plain === 0 && copies <= 0.002 * N, `${plain} slots differ outright, ${copies} at a predecessor copy (≤ ${0.002 * N} allowed) of ${N}`];
    });

  await clause('§L12 no refill is NO key: a flame without refill (or at 0) resolves without `refill`, so every existing preset is untouched',
    FCF, { what: 'refill written as 0 when absent', load: () => mutant('generators/flame/config.ts', '  if (rf > 0) out.refill = rf;\n', '  out.refill = rf;\n') },
    (M) => {
      const base = { genome: 'own', transforms: RG.genome.transforms, motion: 'off' };
      const a = M.resolveFlame(base), b = M.resolveFlame({ ...base, refill: 0 }), c = M.resolveFlame({ ...base, refill: 9 });
      return ['refill' in a === false && 'refill' in b === false && c.refill === M.FLAME_MAX_REFILL,
        `absent → ${'refill' in a ? a.refill : 'no key'}; 0 → ${'refill' in b ? b.refill : 'no key'}; 9 → ${c.refill} (ceiling ${M.FLAME_MAX_REFILL})`];
    });

  // ── Phase 52 follow-up: the import HEALTH check (`flame-health.ts`) ──
  const HE = await imp('generators/flame/flame-health.ts');
  const lin = (a, c, f) => ({ variation: 'linear', weight: 1, chance: 1, colour: 0, a, b: 0, c, d: 0, e: a, f, variations: [{ name: 'linear', weight: 1 }] });
  // a Sierpiński triangle (structure everywhere), and the same seen through a camera pointed far away
  const tri = [lin(0.5, 0, 0.5), lin(0.5, -0.43, -0.25), lin(0.5, 0.43, -0.25)];
  const away = { centre: [40, 40], scale: 50, height: 100, rotate: 0 };
  await clause('§L13 a flame that contracts onto a point is COLLAPSED; a Sierpiński triangle is not',
    HE, { what: 'the collapse test disabled', load: () => mutant('generators/flame/flame-health.ts', 'if (auto.cells < COLLAPSED_CELLS) verdict = \'collapsed\';', 'if (false) verdict = \'collapsed\';') },
    (M) => {
      const dot = M.flameHealth({ genome: 'own', transforms: [lin(0.01, 0.2, 0.1), lin(0.01, 0.2, 0.1)] }, true);
      const ok = M.flameHealth({ genome: 'own', transforms: tri }, true);
      return [dot.verdict === 'collapsed' && ok.verdict === 'ok', `dot: ${dot.verdict} (${dot.autoCells} cells); triangle: ${ok.verdict} (${ok.autoCells} cells)`];
    });
  await clause('§L14 a camera looking past the figure is OFF SCREEN only when the reader substituted — an unchanged flame keeps its framing',
    HE, { what: 'the camera distrusted even for an unchanged flame', load: () => mutant('generators/flame/flame-health.ts', 'else if (changed && cfg.camera', 'else if (cfg.camera') },
    (M) => {
      const changed = M.flameHealth({ genome: 'own', transforms: tri, camera: away }, true);
      const asDrawn = M.flameHealth({ genome: 'own', transforms: tri, camera: away }, false);
      const framed = M.flameHealth({ genome: 'own', transforms: tri, camera: { centre: [0, 0], scale: 40, height: 100, rotate: 0 } }, true);
      return [changed.verdict === 'offscreen' && asDrawn.verdict === 'ok' && framed.verdict === 'ok',
        `changed + camera away: ${changed.verdict}; unchanged + camera away: ${asDrawn.verdict}; changed + camera on it: ${framed.verdict}`];
    });

  // ── Phase 52 colour: the Particle Index law on a FLAME reads the Flame colour ──
  await clause('§L15 on a flame the Index colour law reads the FLAME COLOUR (× 255/256): each particle\'s colour is the gradient at its own structural coordinate, with drift',
    await imp('generators/lissajous.ts'),
    { what: 'the flame coordinate bypassed (the index i / N again)', load: () => mutant('generators/lissajous.ts', 'if (this.figFlameLive && this.figColour.length >= count) { this.writeFlameColours(count, pos, out); return; }', 'if (false) { this.writeFlameColours(count, pos, out); return; }') },
    (Lm) => {
      const N = 3000;
      const lut = new Uint8Array(256 * 4);
      for (let j = 0; j < 256; j++) { lut[4 * j] = j; lut[4 * j + 1] = 255 - j; lut[4 * j + 2] = (j * 7) % 256; lut[4 * j + 3] = 255; }
      const tri = [0, 1, 2].map((k) => ({ variation: 'linear', weight: 1, chance: 1, colour: k / 2, a: 0.5, b: 0, c: [0, -0.43, 0.43][k], d: 0, e: 0.5, f: [0.5, -0.25, -0.25][k] }));
      const cfg = { type: 'flame', particleCount: N, waveSpeed: 0.05, rotation: [0, 0, 0], angle: [0, 0, 0],
        waves: [{ speed: 0.05, axes: [0, 1, 2].map(() => ({ am: { base: 0, amplitude: 0, frequency: 0 }, fm: { base: 0, amplitude: 0, frequency: 0 }, phase: 0 })) }],
        colorBase: [128, 128, 128], colorAmp: [128, 128, 128], colorFreq: [1, 2, 3], colorShift: [0.6, 0.3, 0.15],
        designResolution: { width: 100, height: 100 }, flame: { genome: 'own', transforms: tri, motion: 'off' } };
      const g = new Lm.LissajousGenerator();
      g.init(cfg, { width: 640, height: 480 });
      g.setIndexPalette({ kind: 'lut', lut });
      // ⚠️ the colours of a frame are written at the clock BEFORE the frame advances it (true of every figure's index
      // colours) — so the law is evaluated at the previous `pos` (`t17-indexflame-debug.mts`: 0 off there, 5 655 at the new one)
      let pos = 0;
      for (let f = 0; f < 30; f++) { pos = g.pos; g.update(16.667); }
      const st = g.getState();
      const fc = g.figColour, K = 255 / 256;
      if (!g.figFlameLive || fc.length < N) return [false, 'the flame is not live in the generator'];
      let off = 0;
      for (let i = 0; i < N; i++) for (let c = 0; c < 3; c++) {
        let u = fc[i] * K * cfg.colorFreq[c] + (pos * cfg.colorShift[c]) / (Math.PI * 2) + g.indexHueShift; u -= Math.floor(u);
        if (!Object.is(st.colors[i * 3 + c], Math.fround(lut[Math.round(u * 255) * 4 + c] / 255))) off++;   // EXACT (the perf round's tables)
      }
      return [off === 0 && pos > 0, `${off} of ${3 * N} channel values off the law at the flame colour (pos ${pos.toFixed(3)})`];
    });

  // ── post-v1.29.0 perf round: the flame colour pass rounds without Math.round — exact at the half-way hazard too ──
  await clause('§L15b the flame Index colour is EXACTLY the law at every half-way point of the LUT rounding (x = n + ½ and its ulp neighbours, x = u · 255); the cosine table is the law bit for bit',
    await imp('generators/lissajous.ts'),
    // ⚠️ The seed is NOT "the rounded-up sum not corrected": measured, x = u · 255 never lands on the one hazard double
    // (½ − 2⁻⁵⁴; 0 hits in ±200 000 ulps of u) — that correction is the identity proof's completeness, and removing it
    // cannot fail here. Seeded instead: rounding by truncation, the half-way error a rewrite of the rounding makes.
    { what: 'the index truncated instead of rounded', load: () => mutant('generators/lissajous.ts', 'let r = (x + 0.5) | 0;', 'let r = x | 0;') },
    (Lm) => {
      const fn = Lm.LissajousGenerator.prototype.writeFlameColours;
      const lut = new Uint8Array(256 * 4);
      for (let j = 0; j < 1024; j++) lut[j] = (j * 37 + 11) & 255;
      // Coordinate 0, so u = frac(hue) exactly: hues whose x = u · 255 is the hazard (`Math.round(x)` ≠ `floor(x + ½)`).
      // ⚠️ In doubles that is ONE value, x = ½ − 2⁻⁵⁴ (above 1 the sum n + 1 − ulp is representable): searched by ulp steps
      // around ½ / 255, plus the exact-half and one-ulp-off neighbours of every n, which the law rounds up / down.
      const dv = new DataView(new ArrayBuffer(8));
      const step = (h, k) => { dv.setFloat64(0, h); dv.setBigInt64(0, dv.getBigInt64(0) + BigInt(k)); return dv.getFloat64(0); };
      const hues = [];
      for (let k = -400; k <= 400; k++) { const h = step(0.5 / 255, k); const x = h * 255; if (Math.round(x) !== Math.floor(x + 0.5)) hues.push(h); }
      const hazards = hues.length;
      for (let n = 1; n < 255; n += 7) for (const k of [-2, -1, 0, 1, 2]) hues.push(step((n + 0.5) / 255, k));
      const N = 64, fc = new Float32Array(N), out = new Float32Array(N * 3);
      let off = 0, n = 0;
      for (const hue of hues) {
        fn.call({ indexPalette: { kind: 'lut', lut }, figColour: fc, colorFreq: [1, 1, 1], colorShift: [0, 0, 0], indexHueShift: hue }, N, 1, out);
        for (let c = 0; c < 3; c++) { n++; let u = hue; u -= Math.floor(u); if (!Object.is(out[c], Math.fround(lut[Math.round(u * 255) * 4 + c] / 255))) off++; }
      }
      // the LUT branch on random coordinates with negative and large phases (the guarded integer floor, both sides of 0)
      const fc3 = new Float32Array(3000), out3 = new Float32Array(9000);
      for (let i = 0; i < 3000; i++) fc3[i] = i % 50 === 0 ? i % 2 : Math.random();
      for (const pos3 of [0.13, -57.3, 4.1e9]) {
        fn.call({ indexPalette: { kind: 'lut', lut }, figColour: fc3, colorFreq: [1, 2.5, 0.3], colorShift: [0.7, -1.3, 2.1], indexHueShift: -0.37 }, 3000, pos3, out3);
        for (let i = 0; i < 3000; i++) for (let c = 0; c < 3; c++) {
          n++;
          let u = fc3[i] * (255 / 256) * [1, 2.5, 0.3][c] + (pos3 * [0.7, -1.3, 2.1][c]) / (Math.PI * 2) - 0.37; u -= Math.floor(u);
          if (!Object.is(out3[i * 3 + c], Math.fround(lut[Math.round(u * 255) * 4 + c] / 255))) off++;
        }
      }
      // the cosine ('ab') branch — the per-entry table against the per-particle law, random coordinates
      const T = Float64Array.from({ length: 4096 }, (_, j) => Math.sin((2 * Math.PI * j) / 4096));
      const M2 = 3000, fc2 = new Float32Array(M2), out2 = new Float32Array(M2 * 3);
      for (let i = 0; i < M2; i++) fc2[i] = i % 50 === 0 ? i % 2 : Math.random();
      const ab = { kind: 'ab', base: [100, 50, 200], amp: [300, -120, 90] }, freq = [1, 2.5, 0.3], shift = [0.7, -1.3, 2.1];
      fn.call({ indexPalette: ab, figColour: fc2, colorFreq: freq, colorShift: shift, indexHueShift: 0.37 }, M2, 5.7, out2);
      let off2 = 0;
      for (let i = 0; i < M2; i++) for (let c = 0; c < 3; c++) {
        let u = fc2[i] * (255 / 256) * freq[c] + (5.7 * shift[c]) / (Math.PI * 2) + 0.37; u -= Math.floor(u);
        let v = ab.base[c] + T[Math.min(4095, Math.floor(u * 4096))] * ab.amp[c]; if (v < 0) v = 0; if (v > 255) v = 255;
        if (!Object.is(out2[i * 3 + c], Math.fround(v / 255))) off2++;
      }
      return [off === 0 && off2 === 0,
        `${hazards} hazard hue(s) (none reachable, see the seed) + ${hues.length - hazards} half-way neighbours, ${off} of ${n} LUT values off the law; ${off2} of ${3 * M2} cosine values off the law`];
    });

  // ── owner 2026-11-29: "you should not enable Density Refraction by default any more" ──
  {
    const B = (await imp('ui/synthesis-lab/flame-import-base.ts')).FLAME_IMPORT_BASE;
    const runsTransMap = (b) => b.overlay?.transMapEnabled === true || b.postProcessors?.transMap?.enabled === true
      || (Array.isArray(b.overlay?.transMapChain) && b.overlay.transMapChain.some((st) => st?.enabled === true));
    report(!runsTransMap(B) && B.overlay?.figureScale === 1,
      '§L16 the flame import base runs NO Trans Map (no Density Refraction by default) and frames at Figure Scale 1',
      `transMapEnabled ${B.overlay?.transMapEnabled}, chain ${JSON.stringify(B.overlay?.transMapChain ?? null)?.slice(0, 40)}, `
      + `postProcessors.transMap.enabled ${B.postProcessors?.transMap?.enabled}`);
    calib++;
    report(runsTransMap({ ...B, overlay: { ...B.overlay, transMapEnabled: true } }),
      '  CALIB a base with the look-B Trans Map back on — seeded defect caught by the test above');
  }
}

console.log('\n=== I. identity ===\n');
{
  const LIS = 'generators/lissajous.ts';
  const { createHash } = await import('node:crypto');
  const LS = await imp('generators/limitset/config.ts');
  const FC = await imp('generators/flame/config.ts');
  const base = { type: 'lissajous', particleCount: 1500, waveSpeed: 0.05, rotation: [0, 0, 0], angle: [0, 0, 0],
    waves: [{ speed: 0.05, axes: [0, 1, 2].map((q) => ({ am: { base: 0.6, amplitude: 0, frequency: 0 }, fm: { base: q + 1, amplitude: 0, frequency: 0 }, phase: 0 })) }],
    colorBase: [128, 128, 128], colorAmp: [128, 128, 128], colorFreq: [0.1, 0.1, 0.1], colorShift: [0.1, 0.1, 0.1],
    designResolution: { width: 100, height: 100 } };
  const hashRun = (Lm, cfg) => {
    const g = new Lm.LissajousGenerator();
    g.init(cfg, { width: 640, height: 480 });
    const h = createHash('sha256');
    for (let f = 0; f < 12; f++) { g.update(16.667); const s = g.getState(); h.update(Buffer.from(s.positions.buffer, s.positions.byteOffset, s.count * 12)); }
    return h.digest('hex').slice(0, 16);
  };
  await clause('§I a DORMANT limit-set or flame block changes nothing (a waves figure carrying both is bit-identical)', await imp(LIS), {
    what: 'the figure source entering the limit-set branch whenever a block is present',
    load: () => mutant(LIS, "this.figureType === 'limitset' && this.limitset !== null) {", 'this.limitset !== null) {'),
  }, (Lm) => {
    const plain = hashRun(Lm, base);
    const dormant = hashRun(Lm, { ...base, limitset: structuredClone(LS.LIMIT_SET_DEFAULTS), flame: FC.defaultFlame() });
    return [plain === dormant, `plain ${plain}, with dormant blocks ${dormant}`];
  });
  // The library: only the Phase 48 demos store the new types (every other preset is what it was — `48.D12`).
  const { PresetManager } = await imp('presets/manager.ts');
  const { loadLibrary } = await imp('presets/library.ts');
  const raw = readFileSync(new URL('../public/psss_presets.json', import.meta.url), 'utf8');
  const rawLib = JSON.parse(raw.slice(raw.indexOf('{')).replace(/;\s*$/, ''));
  const mgr = new PresetManager();
  loadLibrary(mgr, rawLib);
  const users = mgr.list().filter((n) => {
    const g = mgr.get(n)?.generators;
    return g?.type === 'limitset' || g?.type === 'flame' || g?.limitset !== undefined || g?.flame !== undefined;
  });
  const DEMOS = new Set(['Necklace Loop', 'Necklace Along the Edge', 'Necklace Breathing Pearls', 'Gasket Endless Flow',
    'Sphere Dust Octahedron', 'Flame Spiral Bloom', 'Flame Coral Morph', 'Flame Relief',
    // Phase 52 (`52.7`) — the structured flames
    'Flame Sierpinski Filled', 'Flame Sierpinski Carpet', 'Flame Hextile Gate', 'Flame Hextile Gosper',
    'Flame Hextile Triangles', 'Flame Sierpinski Spheres', 'Flame Sierpinski Kaleidoscope', 'Flame Sierpinski Inverted',
    'Flame Grand Julian', 'Flame Grand Julian Jewel', 'Flame Flipped Disc', 'Flame Square Tile',
    // Phase 54 (`54.11`) — the Fluid Feedback demo on Flame Grand Julian
    'Flame Grand Julian Marbled',
    // Phase 58 (`58.J`) — the Long Exposure demo on Flame Coral Morph
    'Flame Coral Morph Long Exposure']);
  const strays = users.filter((n) => !DEMOS.has(n));
  report(strays.length === 0, '§I only the Phase 48, 52, 54 and 58 demos carry a limit set or a flame', `${users.length} carriers; others: [${strays}]`);
}

// ════════════════════════════════════════════════════════════════════════════════════════════════
console.log('');
if (fail > 0) {
  console.log(`FAIL  iteratedcheck: ${pass} passed, ${fail} failed, ${calib} calibrated`);
  for (const f of failures) console.log(`   - ${f}`);
  process.exit(1);
}
console.log(`PASS  iteratedcheck: ${pass} passed, 0 failed, ${calib} calibrated`);
