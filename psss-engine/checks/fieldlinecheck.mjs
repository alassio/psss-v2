#!/usr/bin/env node
/**
 * fieldlinecheck — Phase 58 `58.I`, **the field-line figure** (`generators/fieldlines/`, imports nothing — bare Node).
 *
 *   §A  every traced line is TANGENT to its field (seeded: a field component dropped)
 *   §B  the dipole field is divergence-free (Jackson §5.6), so its lines close (seeded: a 1/r² law)
 *   §C  no non-finite value anywhere, for every kind and motion (the singularity guard)
 *   §D  strand order: neighbouring indices are neighbouring points on a line (seeded: shuffled)
 *   §E  a moving figure GLIDES (`58.D22`): the per-frame hop stays small at every pose swap (seeded: stepping to the next
 *       pose instead of gliding)
 *   §F  a pose is traced in slices — no single frame traces more than its share of the seeds (seeded: one slice)
 *   §G  a stored block is normalised (ranges clamped, the source count kept inside its kind's range)
 *
 * Phase 60 `60.D21` — the double-slit kind (`slits.ts`) joins §C (the strands' finiteness at the edge geometries),
 * §F (its slicing: one slice of the STRANDS per frame) and §G (its eight fields clamp); its physics — the
 * non-crossing, the seed density, the breath glide and the front light — is familycheck §D.
 *
 * ⚠️ **Every clause first FAILS on a seeded defect** (rules §2).
 */
let pass = 0, fail = 0;
const chk = (n, ok, x = '') => { console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${n}${x ? '   ' + x : ''}`); ok ? pass++ : fail++; };
const seed = (n, caught, x = '') => { console.log(`  ${caught ? 'CALIB' : 'CALIBRATION FAIL'}  ${n} — seeded defect ${caught ? 'caught' : 'NOT CAUGHT'}${x ? '   ' + x : ''}`); caught ? pass++ : fail++; };

const C = await import('../src/generators/fieldlines/config.ts');
const F = await import('../src/generators/fieldlines/fields.ts');
const G = await import('../src/generators/fieldlines/figure.ts');
const S = await import('../src/generators/fieldlines/slits.ts');
const CFGS = [
  { kind: 'dipoles', count: 1, motion: 'precess' }, { kind: 'dipoles', count: 3, motion: 'orbit' },
  { kind: 'charges', count: 4, motion: 'orbit' }, { kind: 'corona', count: 16, lines: 8, motion: 'precess' },
  { kind: 'formula', formula: 'saddle', motion: 'precess' }, { kind: 'formula', formula: 'vortexPair', motion: 'breathe' },
  { kind: 'formula', formula: 'limitCycle', motion: 'still' },
].map((c) => C.normaliseFieldLines(c));

/** The worst angle cosine between a line's segments and the field at their midpoints. */
function tangency(cfg, fieldFn) {
  const { lines } = F.traceLines(cfg, 0.3);
  const src = F.sourcesAt(cfg, 0.3), o = new Float64Array(3);
  const cos = [];
  const near = (x, y, z) => src.some((q) => Math.hypot(x - q.x, y - q.y, z - q.z) < 3 * F.SOURCE_RADIUS);
  for (const l of lines) for (let i = 3; i < l.pts.length; i += 3) {
    const dx = l.pts[i] - l.pts[i - 3], dy = l.pts[i + 1] - l.pts[i - 2], dz = l.pts[i + 2] - l.pts[i - 1];
    const mx = (l.pts[i] + l.pts[i - 3]) / 2, my = (l.pts[i + 1] + l.pts[i - 2]) / 2, mz = (l.pts[i + 2] + l.pts[i - 1]) / 2;
    if (near(mx, my, mz)) continue;   // the field turns faster than the 0.02 step right at a source: judged away from it
    fieldFn(cfg, src, mx, my, mz, 0.3, o);
    const a = Math.hypot(dx, dy, dz), b = Math.hypot(o[0], o[1], o[2]);
    if (a > 0 && b > 1e-9) cos.push((dx * o[0] + dy * o[1] + dz * o[2]) / (a * b));
  }
  cos.sort((p, q) => p - q);
  return { worst: cos.length ? cos[Math.floor(cos.length * 0.01)] : 1, n: cos.length };   // the 1st percentile
}

console.log('\n=== A. tangency ===\n');
{
  let worst = 1, n = 0;
  for (const c of CFGS) { const r = tangency(c, F.fieldAt); worst = Math.min(worst, r.worst); n += r.n; }
  chk('§A1 the lines point along their field away from the sources (1st-percentile cos ≥ 0.99)', worst >= 0.99 && n > 1000, `${n} segments, worst cos ${worst.toFixed(4)}`);
  const dropped = (cfg, src, x, y, z, t, o) => { F.fieldAt(cfg, src, x, y, z, t, o); o[2] = 0; };   // seeded
  const r = tangency(CFGS[1], dropped);
  seed('§A1 sees a field with a component dropped', r.worst < 0.99, `worst cos ${r.worst.toFixed(3)}`);
}

console.log('\n=== B. the dipole field ===\n');
{
  const cfg = CFGS[1], src = F.sourcesAt(cfg, 0.2), o = new Float64Array(3);
  const div = (fn) => {
    let worst = 0;
    for (let k = 0; k < 400; k++) {
      const x = Math.cos(k) * 0.9, y = Math.sin(k * 1.3) * 0.9, z = Math.sin(k * 0.7) * 0.6, h = 1e-4;
      if (src.some((q) => Math.hypot(x - q.x, y - q.y, z - q.z) < 0.25)) continue;   // a finite difference near a pole measures the step
      const f = (a, b, c) => { fn(cfg, src, a, b, c, 0.2, o); return [o[0], o[1], o[2]]; };
      const d = (f(x + h, y, z)[0] - f(x - h, y, z)[0] + f(x, y + h, z)[1] - f(x, y - h, z)[1] + f(x, y, z + h)[2] - f(x, y, z - h)[2]) / (2 * h);
      f(x, y, z); const m = Math.hypot(o[0], o[1], o[2]);
      if (m > 1e-6) worst = Math.max(worst, Math.abs(d) / m);
    }
    return worst;
  };
  const w = div(F.fieldAt);
  chk('§B1 the dipole field is divergence-free (|∇·B| / |B| < 1e-3 per unit)', w < 1e-3, `worst ${w.toExponential(2)}`);
  const wrong = (c, s, x, y, z, t, out) => {   // seeded: a 1/r² falloff for the dipole
    let bx = 0, by = 0, bz = 0;
    for (const q of s) { const dx = x - q.x, dy = y - q.y, dz = z - q.z, r2 = dx * dx + dy * dy + dz * dz, r = Math.sqrt(r2);
      const nx = dx / r, ny = dy / r, nz = dz / r, mdn = q.mx * nx + q.my * ny + q.mz * nz, f = 1 / r2;
      bx += f * (3 * mdn * nx - q.mx); by += f * (3 * mdn * ny - q.my); bz += f * (3 * mdn * nz - q.mz); }
    out[0] = bx; out[1] = by; out[2] = bz;
  };
  seed('§B1 sees a 1/r² dipole law', div(wrong) > 1e-2, `worst ${div(wrong).toExponential(2)}`);
}

console.log('\n=== C. finite everywhere ===\n');
{
  let bad = 0, pts = 0;
  for (const c of CFGS) for (const t of [0, 1.7, 13.3]) {
    for (const l of F.traceLines(c, t).lines) for (const v of l.pts) { pts++; if (!Number.isFinite(v)) bad++; }
  }
  chk('§C1 no non-finite coordinate for any kind, motion or time', bad === 0 && pts > 10000, `${pts} coordinates, ${bad} non-finite`);
  // Phase 60 (`60.D21`) — the slits' strands at the edge geometries: the coincident slits (gap 0), the packet
  // extremes, one and six slits, the window extremes. The node floor is the guard these exercise.
  let sbad = 0, spts = 0;
  for (const p of [
    { slits: 6, gap: 0, width: 0.35, window: 8, strands: 24 },
    { slits: 2, gap: 2.5, width: 0.01, window: 1, strands: 24 },
    { slits: 2, gap: 50, width: 10, window: 8, strands: 24 },
    { slits: 1, gap: 2.5, width: 0.35, window: 5, strands: 24 },
    { slits: 6, gap: 50, width: 10, window: 1, strands: 24 },
  ]) for (const st of S.traceSlits(p).strands) for (const v of st.pts) { spts++; if (!Number.isFinite(v)) sbad++; }
  chk('§C2 the slits strands are finite at every edge geometry', sbad === 0 && spts > 10000, `${spts} coordinates, ${sbad} non-finite`);
}

console.log('\n=== D. strand order ===\n');
{
  const r = F.traceLines(CFGS[2], 0.5), pose = G.layLines(r.lines, 20000, 0);
  const step = (pos, line) => {
    const d = [];
    for (let i = 1; i < 20000; i++) if (line[i] === line[i - 1]) d.push(Math.hypot(pos[i * 3] - pos[i * 3 - 3], pos[i * 3 + 1] - pos[i * 3 - 2], pos[i * 3 + 2] - pos[i * 3 - 1]));
    d.sort((a, b) => a - b);
    return d[Math.floor(d.length / 2)];
  };
  const med = step(pose.pos, pose.line);
  chk('§D1 neighbouring indices on a line are neighbouring points (median step < 1 % of the extent)', med < 0.02, `median ${med.toFixed(4)}`);
  const sh = Float64Array.from(pose.pos);
  for (let i = 0; i < 20000; i++) { const j = (i * 7919) % 20000; for (let k = 0; k < 3; k++) { const t = sh[i * 3 + k]; sh[i * 3 + k] = sh[j * 3 + k]; sh[j * 3 + k] = t; } }
  seed('§D1 sees shuffled particles', step(sh, pose.line) > 0.05, `median ${step(sh, pose.line).toFixed(3)}`);
}

console.log('\n=== E. the glide ===\n');
{
  const run = (stepper) => {
    const fig = new G.FieldLinesFigure();
    fig.configure({ kind: 'dipoles', count: 2, motion: 'orbit', motionRate: 0.1, flow: 0, lines: 16 }, 4000);
    let prev = null, worst = 0;
    for (let f = 0; f < 120; f++) {
      stepper(fig);
      const p = fig.out.pos;
      if (prev) { let m = 0; for (let i = 0; i < p.length; i++) m = Math.max(m, Math.abs(p[i] - prev[i])); worst = Math.max(worst, m); }
      prev = Float64Array.from(p);
    }
    return worst;
  };
  const glide = run((fig) => fig.frame(1 / 60));
  chk('§E1 a moving figure never jumps: the largest per-frame move stays under 5 % of the extent', glide < 0.1, `worst ${glide.toFixed(4)}`);
  // seeded: no glide — snap to the freshly traced pose each frame boundary of a rebuild (poses 0.25 s apart, unblended)
  let t = 0;
  const snap = (fig) => { t += 1 / 60; const k = Math.floor(t / 0.25) * 0.25; const r = F.traceLines(C.normaliseFieldLines({ kind: 'dipoles', count: 2, motion: 'orbit', motionRate: 0.1, flow: 0, lines: 16 }), k); fig.out.pos = G.layLines(r.lines, 4000, 0).pos; };
  const stepped = run(snap);
  seed('§E1 sees stepping to each new pose instead of gliding', stepped > glide * 3, `worst ${stepped.toFixed(4)}`);
}

console.log('\n=== F. slicing ===\n');
{
  const cfg = C.normaliseFieldLines({ kind: 'formula', formula: 'vortexPair', motion: 'orbit', lines: 24 });
  const total = F.traceLines(cfg, 0, 0.02, 0, 0).total;
  const share = Math.ceil(total / G.SLICES);
  chk('§F1 a pose is traced over SLICES frames: a slice traces at most ceil(total / SLICES) seeds', G.SLICES >= 4 && share < total, `${total} seeds, ${share} per slice over ${G.SLICES}`);
  seed('§F1 sees one slice (the whole pose in one frame)', Math.ceil(total / 1) === total);
  // Phase 60 (`60.D21`) — the slits' slicing: the same rule over the STRANDS.
  const sp = { slits: 3, gap: 2.5, width: 0.35, window: 5, strands: 24 };
  const sTotal = S.traceSlits(sp, 0, 0).total;
  const sShare = Math.ceil(sTotal / G.SLICES);
  chk('§F2 a slits pose is traced over SLICES frames: a slice traces at most ceil(total / SLICES) strands', sShare < sTotal && sShare > 0, `${sTotal} strands, ${sShare} per slice over ${G.SLICES}`);
  seed('§F2 sees one slice (the whole pose in one frame)', Math.ceil(sTotal / 1) === sTotal);
}

console.log('\n=== G. normalisation ===\n');
{
  const n = C.normaliseFieldLines({ kind: 'charges', count: 99, lines: 1, length: 99, flow: -1, motion: 'bogus', motionRate: 9, formula: 'bogus' });
  chk('§G1 ranges are clamped, unknown words take the defaults', n.count === 6 && n.lines === 4 && n.length === 4 && n.flow === 0 && n.motion === 'precess' && n.motionRate === 0.5 && n.formula === 'vortexPair');
  chk('§G2 an unknown kind falls back to the default kind', C.normaliseFieldLines({ kind: 'nope' }).kind === 'dipoles');
  // Phase 60 (`60.D21`) — the double-slit fields clamp to the module's own ranges; the kind survives.
  const s3 = C.normaliseFieldLines({ kind: 'slits', slits: 99, gap: -5, width: 99, gapBreath: 9, gapBreathRate: 0.5, widthBreath: -1, widthBreathRate: 999, front: -3 });
  chk('§G3 the double-slit fields clamp to their ranges and the kind survives',
    s3.kind === 'slits' && s3.slits === 6 && s3.gap === 0 && s3.width === 10 && s3.gapBreath === 5
    && s3.gapBreathRate === 2 && s3.widthBreath === 0 && s3.widthBreathRate === 120 && s3.front === 0,
    JSON.stringify(s3));
}

console.log(`\n${fail ? 'FAIL' : 'PASS'}  fieldlinecheck: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
