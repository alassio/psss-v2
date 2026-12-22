/**
 * fourdcheck — v8 Phase 49, **the 4-D figure** — the Hopf fibration (`generators/fourd/`), loaded under bare Node. (The
 * quaternion kind and its clauses were removed with it, owner 2026-12-03.)
 *
 *   §A  Hopf fibres lie on the unit 3-sphere, and any two distinct fibres are LINKED once (Gauss linking integral ±1)
 *   §B  stereographic: a projected fibre away from the pole is a circle (fit residual < 1e-9)
 *   §C  the pole guard: a fibre turned through the pole stays finite and STRICTLY inside R (a hard clip lands on R)
 *   §D  the rotation copy equals the 4-D stage's statements (read from `lissajous.ts`) to 1e-12
 *   §I  the routes: continuous, closing, finite
 *   §J  identity: no default is `fourd`; only the declared demos carry the type; the copied constants equal their owners
 *
 * Every clause first FAILS on a seeded defect (a MUTANT of the shipped module, written to `checks/_tmp_*` and deleted after,
 * or a mutated input).
 */
import { readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => readFileSync(join(ROOT, f), 'utf8').replace(/\r\n/g, '\n');
let pass = 0, fail = 0, calibFail = 0;
const chk = (n, ok, x = '') => { console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${n}${x ? '   ' + x : ''}`); ok ? pass++ : fail++; };
const seed = (n, caught) => { console.log(`  ${caught ? 'CALIB' : 'CALIBRATION FAIL'}  ${n} — seeded defect ${caught ? 'caught' : 'NOT CAUGHT'}`); if (!caught) calibFail++; };

const H = await import('../src/generators/fourd/hopf.ts');
const R4 = await import('../src/generators/fourd/rotate4.ts');
const RT = await import('../src/generators/fourd/routes.ts');
const CF = await import('../src/generators/fourd/config.ts');
const FG = await import('../src/generators/fourd/figure.ts');

const tmpFiles = [];
/** A mutant of a fourd module; relative sibling imports are re-pointed at the real files. */
async function mutant(file, name, edits) {
  let s = read(`src/generators/fourd/${file}`).replace(/from '\.\/([\w-]+\.ts)'/g, "from '../src/generators/fourd/$1'")
    .replace(/from '\.\.\/\.\.\/core\//g, "from '../src/core/");
  for (const [a, b] of edits) {
    if (s.split(a).length !== 2) throw new Error(`mutant ${name}: anchor not unique: ${a}`);
    s = s.replace(a, b);
  }
  const f = join(ROOT, 'checks', `_tmp_fourd_${name}.ts`);
  writeFileSync(f, s);
  tmpFiles.push(f);
  return import(pathToFileURL(f).href);
}

const TAU = 2 * Math.PI;
/** Gauss linking number of two closed polygons (arrays of [x,y,z]). */
function linking(a, b) {
  let s = 0;
  const n = a.length, m = b.length;
  for (let i = 0; i < n; i++) {
    const p = a[i], dp = a[(i + 1) % n].map((v, k) => v - p[k]);
    for (let j = 0; j < m; j++) {
      const q = b[j], dq = b[(j + 1) % m].map((v, k) => v - q[k]);
      const r = [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
      const d = Math.hypot(...r);
      const cx = dp[1] * dq[2] - dp[2] * dq[1], cy = dp[2] * dq[0] - dp[0] * dq[2], cz = dp[0] * dq[1] - dp[1] * dq[0];
      s += (r[0] * cx + r[1] * cy + r[2] * cz) / (d * d * d);
    }
  }
  return s / (4 * Math.PI);
}
const fibreCurve = (pointFn, eta, phi, M = 240) => {
  const out = [];
  const p = [0, 0, 0, 0], o = [0, 0, 0];
  for (let k = 0; k < M; k++) { pointFn(eta, phi, (TAU * k) / M, p); R4.stereographicRaw(p, o, 0); out.push([o[0], o[1], o[2]]); }
  return out;
};

try {
// ---------------------------------------------------------------------------------------------------------------- §A
console.log('§A — Hopf fibres: on the 3-sphere, linked once');
{
  let off = 0;
  const p = [0, 0, 0, 0];
  for (let k = 0; k < 2000; k++) { H.fibrePoint(0.1 + 1.3 * Math.random(), TAU * Math.random(), TAU * Math.random(), p); off = Math.max(off, Math.abs(Math.hypot(...p) - 1)); }
  chk('§A1 every fibre point lies on the unit 3-sphere (|p| = 1 to 1e-12)', off < 1e-12, off.toExponential(2));
  const patterns = ['torus', 'nested', 'spiral', 'rings'];
  const bad = [];
  for (const pattern of patterns) {
    const h = { pattern, fibres: pattern === 'rings' ? 4 : 6, latitude: 0.8, spread: 0.6, tori: 2, turns: 1 };
    const F = H.fibreTotal(h), b0 = [0, 0], b1 = [0, 0];
    for (const [f0, f1] of [[0, 1], [0, F - 1], [1, Math.floor(F / 2)]]) {
      if (f0 === f1) continue;
      H.fibreBase(h, f0, b0); H.fibreBase(h, f1, b1);
      const L = linking(fibreCurve(H.fibrePoint, b0[0], b0[1]), fibreCurve(H.fibrePoint, b1[0], b1[1]));
      if (!(Math.abs(Math.abs(L) - 1) < 0.05)) bad.push(`${pattern} ${f0}-${f1}: ${L.toFixed(3)}`);
    }
  }
  chk('§A2 any two distinct fibres of every pattern are linked once (Gauss integral ±1 to 0.05)', bad.length === 0, bad.join('; '));
  // Seeded: both components given the phase s + φ — fibres over one latitude then coincide, and no linking number is ±1.
  const wrong = (eta, phi, s, q) => { const se = Math.sin(eta), ce = Math.cos(eta); q[0] = se * Math.cos(s + phi); q[1] = se * Math.sin(s + phi); q[2] = ce * Math.cos(s + phi); q[3] = ce * Math.sin(s + phi); };
  const Lw = linking(fibreCurve(wrong, 0.8, 0), fibreCurve(wrong, 0.8, 1.2));
  seed('§A2 vs both components phased s + φ', !(Math.abs(Math.abs(Lw) - 1) < 0.05));
}

// ---------------------------------------------------------------------------------------------------------------- §B
console.log('§A4 — the particle layout is the fibre law, bit for bit');
{
  // Post-v1.29.0 perf round — `hopfParticles` inlines `fibrePoint` with sin η / cos η taken once per fibre: every
  // particle must equal `fibreBase` + `fibrePoint` exactly (the same statements on the same operands), every pattern.
  const law = (M, h, N, flowS) => {
    const out = new Float64Array(N * 4), fib = new Float32Array(N);
    M.hopfParticles(h, N, flowS, out, fib);
    const F = M.fibreTotal(h), b = [0, 0], p = [0, 0, 0, 0];
    let i = 0, off = 0;
    for (let f = 0; f < F && i < N; f++) {
      const n = Math.floor(((f + 1) * N) / F) - Math.floor((f * N) / F);
      M.fibreBase(h, f, b);
      for (let k = 0; k < n && i < N; k++, i++) {
        M.fibrePoint(b[0], b[1], (TAU * k) / Math.max(1, n) + flowS, p);
        for (let c = 0; c < 4; c++) if (!Object.is(out[i * 4 + c], p[c])) off++;
        if (!Object.is(fib[i], Math.fround((f + 0.5) / F))) off++;
      }
    }
    return off;
  };
  const run = (M) => { let off = 0;
    for (const pattern of ['torus', 'nested', 'spiral', 'rings']) for (const [N, s] of [[5000, 0.3], [4999, -2.7], [37, 11]])
      off += law(M, { pattern, fibres: 23, latitude: 0.8, spread: 1.2, tori: 3, turns: 2.5 }, N, s);
    return off; };
  const off = run(H);
  chk('§A4 hopfParticles = fibreBase + fibrePoint for every particle, bit for bit (4 patterns, 3 counts)', off === 0, `${off} values differ`);
  const bad = await mutant('hopf.ts', 'swapsc', [['se = Math.sin(base[0]), ce = Math.cos(base[0])', 'se = Math.cos(base[0]), ce = Math.sin(base[0])']]);
  seed('§A4 vs sin η and cos η swapped in the per-fibre hoist', run(bad) > 0);
}

console.log('§B — stereographic: circles stay circles');
{
  const residual = (pts) => {
    // the circle through three points, then every point's distance from it (in its plane and from the centre)
    const [a, b, c] = [pts[0], pts[Math.floor(pts.length / 3)], pts[Math.floor((2 * pts.length) / 3)]];
    const ab = b.map((v, i) => v - a[i]), ac = c.map((v, i) => v - a[i]);
    const n = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]];
    const n2 = n[0] ** 2 + n[1] ** 2 + n[2] ** 2;
    const ab2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2, ac2 = ac[0] ** 2 + ac[1] ** 2 + ac[2] ** 2;
    // circumcentre = a + (|u|² (v × w) + |v|² (w × u)) / (2|w|²), with u = ab, v = ac, w = u × v
    const cross = (x, y) => [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
    const vw = cross(ac, n), wu = cross(n, ab);
    const cen = [0, 1, 2].map((i) => a[i] + (ab2 * vw[i] + ac2 * wu[i]) / (2 * n2));
    const r = Math.hypot(a[0] - cen[0], a[1] - cen[1], a[2] - cen[2]);
    const nn = Math.sqrt(n2);
    let worst = 0;
    for (const p of pts) {
      const d = [p[0] - cen[0], p[1] - cen[1], p[2] - cen[2]];
      const inPlane = Math.abs((d[0] * n[0] + d[1] * n[1] + d[2] * n[2]) / nn);
      worst = Math.max(worst, inPlane / r, Math.abs(Math.hypot(...d) - r) / r);
    }
    return worst;
  };
  let worst = 0;
  for (const [eta, phi] of [[0.4, 0], [0.8, 1], [1.2, 2.5]]) worst = Math.max(worst, residual(fibreCurve(H.fibrePoint, eta, phi, 120)));
  chk('§B1 a projected fibre away from the pole is a circle (relative residual < 1e-9)', worst < 1e-9, worst.toExponential(2));
  const persp = [];
  const p = [0, 0, 0, 0], o = [0, 0, 0];
  for (let k = 0; k < 120; k++) { H.fibrePoint(0.8, 1, (TAU * k) / 120, p); R4.perspective4(p, o, 0, 3, 0.25, 1); persp.push([...o]); }
  seed('§B1 vs the perspective formula used for Stereographic', residual(persp) > 1e-9);
}

// ---------------------------------------------------------------------------------------------------------------- §C
console.log('§C — the pole guard');
{
  const Rg = 3;
  const run = (projectFn) => {
    let outside = 0, nonFinite = 0, onR = 0, maxStep = 0;
    const p = [0, 0, 0, 0], o = [0, 0, 0];
    const prev = new Map();
    for (let f = 0; f <= 400; f++) {
      const rot = R4.rot4((f / 400) * 0.5, 0, 0);   // half a turn in X-W: the fibre passes through the pole
      for (let k = 0; k < 64; k++) {
        H.fibrePoint(0.8, 0.3, (TAU * k) / 64, p);
        R4.applyRot4(p, rot);
        projectFn(p, o);
        const r = Math.hypot(...o);
        if (!o.every(Number.isFinite)) nonFinite++;
        if (r > Rg + 1e-12) outside++;
        if (r >= Rg * (1 - 1e-12)) onR++;
        const q = prev.get(k);
        if (q && r < Rg * 0.5 && Math.hypot(...q) < Rg * 0.5) maxStep = Math.max(maxStep, Math.hypot(o[0] - q[0], o[1] - q[1], o[2] - q[2]));
        prev.set(k, [...o]);
      }
    }
    return { outside, nonFinite, onR, maxStep };
  };
  const ok = run((p, o) => R4.stereographic4(p, o, 0, Rg));
  chk('§C1 through the pole every point stays finite and strictly inside R; the motion is continuous away from it',
    ok.nonFinite === 0 && ok.outside === 0 && ok.onR === 0 && ok.maxStep < 0.1, JSON.stringify(ok));
  const clip = run((p, o) => { R4.stereographicRaw(p, o, 0); const r = Math.hypot(...o); if (!(r <= Rg)) { const s = Rg / r; o[0] *= s; o[1] *= s; o[2] *= s; } });
  seed('§C1 vs a hard clip instead of tanh', clip.onR > 0 || clip.nonFinite > 0);
}

// ---------------------------------------------------------------------------------------------------------------- §D
console.log('§D — the rotation copy');
{
  // The stage's three statements, read from the shipped generator — never retyped here.
  const gen = read('src/generators/lissajous.ts');
  const lines = [/let k = x \* cxw - w \* sxw; w = x \* sxw \+ w \* cxw; x = k;/, /k = y \* cyw - w \* syw; w = y \* syw \+ w \* cyw; y = k;/,
    /k = z \* czw - w \* szw; w = z \* szw \+ w \* czw; z = k;/].map((re) => gen.match(re)?.[0]);
  chk('§D0 the stage\'s three rotation statements are found in lissajous.ts', lines.every(Boolean));
  const stage = new Function('x', 'y', 'z', 'w', 'cxw', 'sxw', 'cyw', 'syw', 'czw', 'szw', `${lines.join('\n')}\nreturn [x, y, z, w];`);
  const cmp = (applyFn) => {
    let worst = 0;
    for (let n = 0; n < 1000; n++) {
      const a = [Math.random(), Math.random(), Math.random()].map((v) => v * 2 - 1);
      const p = [0, 0, 0, 0].map(() => Math.random() * 4 - 2);
      const r = R4.rot4(a[0], a[1], a[2]);
      const want = stage(p[0], p[1], p[2], p[3], r.cxw, r.sxw, r.cyw, r.syw, r.czw, r.szw);
      const got = [...p]; applyFn(got, r);
      worst = Math.max(worst, ...want.map((v, i) => Math.abs(v - got[i])));
    }
    return worst;
  };
  const w = cmp(R4.applyRot4);
  chk('§D1 rotate4 equals the 4-D stage to 1e-12 on 1 000 random points and angles', w < 1e-12, w.toExponential(2));
  const M = await mutant('rotate4.ts', 'yw-first', [[
    `  let k = x * r.cxw - w * r.sxw; w = x * r.sxw + w * r.cxw; x = k;
  k = y * r.cyw - w * r.syw; w = y * r.syw + w * r.cyw; y = k;`,
    `  let k = y * r.cyw - w * r.syw; w = y * r.syw + w * r.cyw; y = k;
  k = x * r.cxw - w * r.sxw; w = x * r.sxw + w * r.cxw; x = k;`]]);
  seed('§D1 vs Y-W before X-W', cmp(M.applyRot4) > 1e-12);
}

// ---------------------------------------------------------------------------------------------------------------- §I
console.log('§I — the routes');
{
  const check = (atFn, keys, field) => {
    const bad = [];
    for (const k of keys) {
      let maxStep = 0, finite = true;
      let prev = field(atFn(k, 0));
      for (let s = 1; s <= 2000; s++) {
        const cur = field(atFn(k, s / 2000));
        if (!cur.every(Number.isFinite)) finite = false;
        maxStep = Math.max(maxStep, Math.hypot(...cur.map((v, i) => v - prev[i])));
        prev = cur;
      }
      const closes = Math.hypot(...field(atFn(k, 0)).map((v, i) => v - field(atFn(k, 0.9999999))[i])) < 1e-5;
      if (!finite || !closes || maxStep > 0.02) bad.push(`${k}: step ${maxStep.toFixed(4)} closes ${closes}`);
    }
    return bad;
  };
  const hopfKeys = RT.FOURD_ROUTES.map((r) => r.key);
  const hField = (r) => [r.spread, r.turns, r.latitudeOffset, Math.sin(TAU * r.turnXW), Math.cos(TAU * r.turnXW)];
  const bad = check(RT.hopfRouteAt, hopfKeys, hField);
  chk('§I1 every route is continuous, closes, and keeps its values finite', bad.length === 0 && hopfKeys.length === 2, bad.join('; '));
  // Seeded: a route with one waypoint swapped — the second half starting from the far end.
  const swapped = (key, u) => (u < 0.5 ? RT.hopfRouteAt(key, u) : RT.hopfRouteAt(key, u - 0.5));
  seed('§I1 vs a route with a waypoint swapped', check(swapped, ['unfoldingTori'], hField).length > 0);
}

// ---------------------------------------------------------------------------------------------------------------- §J
console.log('§J — identity and the copied constants');
{
  const FT = await import('../src/generators/figure-types.ts');
  const identityOk = (def, reg) => def !== 'fourd' && reg.fourd?.selectable === true && reg[def] !== undefined;
  chk('§J1 the default figure type is not fourd (and the type is registered, selectable)', identityOk(FT.DEFAULT_FIGURE_TYPE, FT.FIGURE_TYPE_BY_KEY));
  seed('§J1 vs a default figure type of fourd', !identityOk('fourd', FT.FIGURE_TYPE_BY_KEY));
  const att = read('src/generators/attractors.ts');
  const dl = read('src/core/deform-limits.ts');
  const num = (src, name) => { const m = src.match(new RegExp(`const ${name} = ([^;]+);`)); return m ? Function(`return ${m[1]}`)() : NaN; };
  chk('§J2 the copied constants equal their owners (view distance, min-den fraction)',
    num(dl, 'W_VIEW_DISTANCE') === FG.FOURD_VIEW_DISTANCE && num(dl, 'W_MIN_DEN_FRACTION') === FG.FOURD_MIN_DEN_FRACTION);
  const legacy = readFileSync(join(ROOT, 'public', 'psss_presets.json'), 'utf8');
  const { loadLibrary } = await import('../src/presets/library.ts');
  const { PresetManager } = await import('../src/presets/manager.ts');
  const mgr = new PresetManager();
  loadLibrary(mgr, JSON.parse(legacy.slice(legacy.indexOf('{')).replace(/;\s*$/, '')));
  const DEMOS = ['Hopf Torus Flow', 'Hopf Nested Turn', 'Hopf Spiral Breathing', 'Hopf Linked Rings', 'Hopf Unfolding Tori', 'Hopf Woven Net',
    // Phase 58 (`58.J`) — the Particle Light Waves and Angle demos, built on Hopf Torus Flow
    'Hopf Torus Flow Waves', 'Hopf Torus Flow Angle',
    // Phase 62 (`62.5`) — the dispersion demo, built on Hopf Torus Flow (archive phase62 make-demos.mts):
    // it inherits the parent's fourd type; the demo's own change is the dispersion pair.
    'Hopf Torus Flow Prism'];
  const carriers = mgr.list().filter((n) => mgr.get(n).generators?.type === 'fourd' || mgr.get(n).generators?.fourd !== undefined);
  chk('§J3 only the declared demos carry the 4-D type or block', carriers.every((n) => DEMOS.includes(n)), carriers.filter((n) => !DEMOS.includes(n)).join(', '));
  chk('§J4 every declared demo exists and is a 4-D figure', DEMOS.every((d) => mgr.get(d)?.generators?.type === 'fourd'),
    DEMOS.filter((d) => mgr.get(d)?.generators?.type !== 'fourd').join(', '));
}
} finally {
  for (const f of tmpFiles) { try { unlinkSync(f); } catch { /* gone */ } }
}

console.log(`\nfourdcheck: ${pass} passed, ${fail} failed${calibFail ? `, ${calibFail} CALIBRATION FAILURES` : ''}`);
process.exit(fail > 0 || calibFail > 0 ? 1 : 0);
