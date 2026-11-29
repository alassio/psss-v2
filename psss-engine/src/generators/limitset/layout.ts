/**
 * @file Phase 48 (`48.2`, `48.D6`, `48.D18`) — **words → particles.** Pure (bare-Node loadable).
 *
 * `Particle Number stays as set: the particles are spread evenly over the words in order` (owner, `48.D6`): particle
 * `i` sits at fractional word index `u = i · (W − 1)/(N − 1)`; between two words it lies on the segment joining them —
 * consecutive words are neighbours on the stroke, so this is a point ON the stroke, not a jump. Fewer particles than
 * words take every n-th word; more are placed between.
 *
 * Channels (`48.5`): **Word** — the word's first letter, `(letter + 0.5) / k`, nearest word; **Scale** — `log₂` of the
 * word image's size, equalised over the particles (17 quantiles, the Phase 47 law) so the palette's whole range is used.
 * ⚠️ A non-finite image (a pole) or one beyond `clip` takes its predecessor's position — the stroke stays unbroken.
 */

export interface LimitSetLayout {
  /** `N × 3`, in `[−1, 1]` (divided by `norm`). */
  pos: Float64Array;
  word: Float32Array;
  scale: Float32Array;
}

export function createLayout(): LimitSetLayout {
  return { pos: new Float64Array(0), word: new Float32Array(0), scale: new Float32Array(0) };
}

/**
 * Spread `count` word images (`dim` = 2 or 3, interleaved in `src`) over `N` particles into `out`. `letters` = the
 * alphabet size (4, or the sphere count).
 */
export function spreadWords(
  src: Float64Array, dim: 2 | 3, count: number, first: Uint8Array, scale: Float32Array, letters: number,
  N: number, norm: number, clip: number, out: LimitSetLayout,
): void {
  if (out.pos.length < N * 3) { out.pos = new Float64Array(N * 3); out.word = new Float32Array(N); out.scale = new Float32Array(N); }
  // clean the source in place: a pole or an escaped image takes its predecessor
  let lx = 0, ly = 0, lz = 0;
  for (let w = 0; w < count; w++) {
    const x = src[w * dim]!, y = src[w * dim + 1]!, z = dim === 3 ? src[w * dim + 2]! : 0;
    const bad = !Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z) || Math.hypot(x, y, z) > clip;
    if (bad) { src[w * dim] = lx; src[w * dim + 1] = ly; if (dim === 3) src[w * dim + 2] = lz; }
    else { lx = x; ly = y; lz = z; }
  }
  const inv = 1 / norm;
  const span = Math.max(0, count - 1);
  /*
   * ⚠️⚠️ **INTERPOLATE ONLY BETWEEN NEIGHBOURS ON THE SET, otherwise SNAP to the nearer word.** A particle between two
   * words is placed on the straight line between them — right along a necklace's stroke, where consecutive words are
   * close, and WRONG wherever the order jumps: across a necklace's root subtrees, and almost everywhere in sphere dust,
   * whose consecutive words differ by their OUTERMOST inversion and so sit in different mirror spheres. The first build
   * filled the dust's ball with straight chords (owner report, 2026-11-23: "a cloud clustered in cube shapes";
   * `phase48/t12-sphere-dust-points.mts`: |p| down to 0.19 where every point lies at √(1 − r²) = 0.785).
   * Neighbours: closer than min(8 × the median step of a sample, 0.05 × norm).
   */
  const steps: number[] = [];
  const sStride = Math.max(1, Math.floor(count / 2048));
  for (let w = 1; w < count; w += sStride) {
    let d2 = 0;
    for (let a = 0; a < dim; a++) { const d = src[w * dim + a]! - src[(w - 1) * dim + a]!; d2 += d * d; }
    steps.push(Math.sqrt(d2));
  }
  steps.sort((a, b) => a - b);
  const near = Math.min(8 * (steps.length > 0 ? steps[Math.floor(steps.length / 2)]! : 0), 0.05 * norm);
  const near2 = near * near;
  for (let i = 0; i < N; i++) {
    const u = N > 1 ? (i * span) / (N - 1) : 0;
    const w0 = Math.min(count - 1, Math.floor(u)), w1 = Math.min(count - 1, w0 + 1);
    let gap2 = 0;
    for (let a = 0; a < dim; a++) { const d = src[w1 * dim + a]! - src[w0 * dim + a]!; gap2 += d * d; }
    const fr = u - w0;
    const f = gap2 <= near2 ? fr : (fr < 0.5 ? 0 : 1);
    for (let a = 0; a < 3; a++) {
      const p0 = a < dim ? src[w0 * dim + a]! : 0, p1 = a < dim ? src[w1 * dim + a]! : 0;
      out.pos[i * 3 + a] = (p0 + (p1 - p0) * f) * inv;
    }
    const wn = f < 0.5 ? w0 : w1;
    out.word[i] = (first[wn]! + 0.5) / letters;
    out.scale[i] = scale[w0]! + (scale[w1]! - scale[w0]!) * f;
  }
  equalise(out.scale, N);
}

/** Histogram equalisation over 17 quantiles of a ≤ 2 048 sample (the Phase 47 field law), in place. */
export function equalise(v: Float32Array, N: number): void {
  if (N === 0) return;
  const stride = Math.max(1, Math.floor(N / 2048));
  const smp: number[] = [];
  for (let i = 0; i < N; i += stride) smp.push(v[i]!);
  smp.sort((a, b) => a - b);
  const Q = 16, q = new Float64Array(Q + 1);
  for (let j = 0; j <= Q; j++) q[j] = smp[Math.min(smp.length - 1, Math.round((j / Q) * (smp.length - 1)))]!;
  for (let i = 0; i < N; i++) {
    const t = v[i]!;
    if (t <= q[0]!) { v[i] = 0; continue; }
    if (t >= q[Q]!) { v[i] = 1; continue; }
    let lo = 0, hi = Q;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (q[mid]! <= t) lo = mid; else hi = mid; }
    const w = q[hi]! - q[lo]!;
    v[i] = (lo + (w > 1e-12 ? (t - q[lo]!) / w : 0)) / Q;
  }
}
