/**
 * Phase 60 `60.A` — the string-art figure AT TIME: the times table's chords laid into the particle budget, and the
 * multiplier k(t) by the motion (`60.D7`). Pure; imports nothing but its siblings (config, bases).
 *
 * ⚠️ **Strand order (`60.D9`):** chords are generated sorted by start index and each chord's particles run from its
 * start dot to its end point — neighbouring indices are neighbouring points (trails, Ribbons and Neon Lines work as
 * on the field lines). Particles per chord ∝ its length, so every chord has the same brightness per unit length —
 * at least 2 per chord when the budget allows it (short chords would otherwise glow brighter and the envelope would
 * vanish); the budget is the preset's Particle Number and wins when it cannot honour both.
 *
 * ⚠️ **k is CONTINUOUS (`60.D10`):** the chord from dot i goes to the base point at parameter (k·i/dots) mod 1 —
 * interpolated along the base, never rounded to a dot — so the envelope flows instead of jumping.
 *
 * Output: model-space positions (flat bases z = 0, sphere bases on the unit sphere), and two colour channels in
 * 0..1: chordStart (the start dot's base parameter) and chordLength (the chord's length, normalised by the longest).
 */
import { normaliseChords, type ChordsConfig } from './config.ts';
import { baseCurve, lanternRings, lanternRingDots, type BaseCurve, type LanternRing } from './bases.ts';

export class ChordsFigure {
  private cfg: ChordsConfig = normaliseChords(null);
  private key = '';
  private shapeKey = '';
  private n = 0;
  private t = 0;
  private curve: BaseCurve | null = null;
  private rings: LanternRing[] | null = null;
  private ringDots: number[] | null = null;
  private numChords = 0;
  // Grow-only scratch (invariant 3: it dies with `reset()`, and is never allocated per frame).
  private ax = new Float64Array(0); private ay = new Float64Array(0); private az = new Float64Array(0);
  private bx = new Float64Array(0); private by = new Float64Array(0); private bz = new Float64Array(0);
  private len = new Float64Array(0);
  private startDot = new Float64Array(0);
  private cnt = new Int32Array(0);
  private quota = new Float64Array(0);
  private deficit = new Float64Array(0);
  private order = new Int32Array(0);
  /** The blended output and its channels (views valid until the next `frame`). */
  readonly out = { pos: new Float64Array(0), start: new Float32Array(0), length: new Float32Array(0) };

  configure(c: Partial<ChordsConfig> | null | undefined, particleCount: number): void {
    const cfg = normaliseChords(c);
    const key = JSON.stringify(cfg) + '|' + particleCount;
    if (key === this.key) return;
    // Phase 61 (`61.4`): `squarish` is a shape key like the rest — a field missing from this list is a curve that
    // never rebuilds when its slider moves: the control would move the config and read inert (invariant 13).
    const shape = JSON.stringify([cfg.base, cfg.aspect, cfg.sides, cfg.petals, cfg.squarish, cfg.lobes, cfg.seamAmp, cfg.rings, cfg.dots]);
    if (shape !== this.shapeKey) {
      this.shapeKey = shape;
      if (cfg.base === 'lantern') {
        this.rings = lanternRings(cfg);
        this.ringDots = lanternRingDots(cfg);
        this.curve = null;
        let m = 0;
        for (const d of this.ringDots) m += d;
        this.numChords = m;
      } else {
        this.curve = baseCurve(cfg);
        this.rings = null;
        this.ringDots = null;
        this.numChords = cfg.dots;
      }
      this.ensureScratch(this.numChords);
    }
    this.cfg = cfg;
    this.key = key;
    this.n = particleCount;
    if (this.out.pos.length < particleCount * 3) this.out.pos = new Float64Array(particleCount * 3);
    if (this.out.start.length < particleCount) this.out.start = new Float32Array(particleCount);
    if (this.out.length.length < particleCount) this.out.length = new Float32Array(particleCount);
  }

  /** The multiplier k(t) — public for the checker (the glide-continuity clause reads positions; this reads the law). */
  currentK(): number { return this.kAt(this.t); }

  /** Advance by `dt` seconds (the figure's clock — Speed) and write the frame into `out`. */
  frame(dt: number): void {
    const step = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 0;
    this.t += step;
    const n = this.n;
    if (this.numChords === 0 || n <= 0) {
      // Nothing to draw: the arrays stay as they are (the caller reads `out` only after a configured frame).
      if (this.out.pos.length > 0) this.out.pos.fill(0, 0, n * 3);
      return;
    }
    const maxLen = this.buildChords(this.kAt(this.t));
    this.allocate(this.numChords, n);
    let w = 0;
    for (let i = 0; i < this.numChords; i++) {
      const c = this.cnt[i]!;
      const s = this.startDot[i]!;
      const ln = maxLen > 0 ? this.len[i]! / maxLen : 0;
      for (let j = 0; j < c; j++) {
        const u = (j + 0.5) / c;
        this.out.pos[w * 3] = this.ax[i]! + (this.bx[i]! - this.ax[i]!) * u;
        this.out.pos[w * 3 + 1] = this.ay[i]! + (this.by[i]! - this.ay[i]!) * u;
        this.out.pos[w * 3 + 2] = this.az[i]! + (this.bz[i]! - this.az[i]!) * u;
        this.out.start[w] = s;
        this.out.length[w] = ln;
        w++;
      }
    }
    // The budget is exact (`allocate`), but a stale tail must never read as a particle (invariant 7).
    if (w < n) {
      this.out.pos.fill(0, w * 3, n * 3);
      this.out.start.fill(0, w, n);
      this.out.length.fill(0, w, n);
    }
  }

  /**
   * The multiplier at time t (`60.D7`). Glide: kMin → kMax → kMin, a cosine ease, there and back over `period`.
   * Tour: k lingers `dwell` seconds on each entry of the list, then eases (smoothstep over half a dwell) to the next.
   */
  private kAt(t: number): number {
    const c = this.cfg;
    if (c.motion === 'tour' && c.tour.length > 0) {
      const L = c.tour.length;
      const stepLen = c.dwell * 1.5;               // dwell + the ease (half a dwell)
      const st = t / stepLen;
      const idx = ((Math.floor(st) % L) + L) % L;
      const fr = st - Math.floor(st);
      const within = fr * stepLen;
      if (within < c.dwell) return c.tour[idx]!;
      let e = (within - c.dwell) / (stepLen - c.dwell);
      e = Math.min(1, Math.max(0, e));
      e = e * e * (3 - 2 * e);                     // smoothstep — the ease in
      const a = c.tour[idx]!, b = c.tour[(idx + 1) % L]!;
      return a + (b - a) * e;
    }
    const ph = (t / c.period) % 1;
    return c.kMin + (c.kMax - c.kMin) * 0.5 * (1 - Math.cos(2 * Math.PI * ph));
  }

  /**
   * Split the budget `n` over the `m` chords ∝ their lengths (`60.D9`), at least 2 a chord when the budget allows,
   * the sum EXACTLY n. The guarantee is tried at 2, then 1, then 0: when the sum of the guaranteed floors overshoots
   * the budget, the budget wins and the level drops (a chord may end at 0 only when n < m). Within a level the
   * largest-remainder rule fixes the rounding in ONE sort (O(m log m), no per-frame allocation), so the split is
   * deterministic: ties go to the lower index.
   *
   * Level 0 always resolves (Σ floor(q) ≤ n, and each remainder deficit is < 1, so `need ≤ m`): the loop's last
   * level can never overshoot, and there is no code after it.
   */
  private allocate(m: number, n: number): void {
    let total = 0;
    for (let i = 0; i < m; i++) total += this.len[i]!;
    const equal = total <= 0;
    if (equal) total = m;
    const levels = n >= 2 * m ? [2, 1, 0] : n >= m ? [1, 0] : [0];
    for (const minPer of levels) {
      let sum = 0;
      for (let i = 0; i < m; i++) {
        const q = equal ? n / m : (this.len[i]! / total) * n;
        this.quota[i] = q;
        const c = Math.max(minPer, Math.floor(q));
        this.cnt[i] = c;
        sum += c;
      }
      if (sum > n) continue;               // the guarantee overshoots the budget → drop a level
      for (let i = 0; i < m; i++) {
        this.deficit[i] = this.quota[i]! - this.cnt[i]!;
        this.order[i] = i;
      }
      const need = n - sum;
      if (need > 0) {
        this.order.sort(this.byDeficit);
        for (let j = 0; j < need; j++) this.cnt[this.order[j]!]!++;
      }
      return;
    }
  }

  /** The comparator for the largest-remainder sort: biggest deficit first, ties to the lower index (deterministic). */
  private readonly byDeficit = (a: number, b: number): number => {
    const d = this.deficit[b]! - this.deficit[a]!;
    return d !== 0 ? d : a - b;
  };

  /**
   * Build every chord's endpoints into the scratch at multiplier k (`frame` and `sampleScore` share this builder, so
   * the diagram can never disagree with the figure). Returns the longest chord's length.
   */
  private buildChords(k: number): number {
    const o = { x: 0, y: 0, z: 0 };
    let w = 0;
    let maxLen = 0;
    if (this.rings !== null && this.ringDots !== null) {
      for (let r = 0; r < this.rings.length; r++) {
        const ring = this.rings[r]!;
        const nr = this.ringDots[r]!;
        const kr = k + ring.kOffset;
        for (let j = 0; j < nr; j++) {
          ring.at(j / nr, o);
          const ax = o.x, ay = o.y, az = o.z;
          ring.at((kr * j / nr) % 1, o);
          const dx = o.x - ax, dy = o.y - ay, dz = o.z - az;
          const L = Math.sqrt(dx * dx + dy * dy + dz * dz);
          this.ax[w] = ax; this.ay[w] = ay; this.az[w] = az;
          this.bx[w] = o.x; this.by[w] = o.y; this.bz[w] = o.z;
          this.len[w] = L; this.startDot[w] = j / nr;
          w++;
          if (L > maxLen) maxLen = L;
        }
      }
    } else if (this.curve !== null) {
      const N = this.numChords;
      for (let i = 0; i < N; i++) {
        this.curve.at(i / N, o);
        const ax = o.x, ay = o.y, az = o.z;
        // ⚠️ `60.D10`: the end is the base point at parameter (k·i/N) mod 1 — interpolated along the base, NEVER a dot.
        this.curve.at((k * i / N) % 1, o);
        const dx = o.x - ax, dy = o.y - ay, dz = o.z - az;
        const L = Math.sqrt(dx * dx + dy * dy + dz * dz);
        this.ax[w] = ax; this.ay[w] = ay; this.az[w] = az;
        this.bx[w] = o.x; this.by[w] = o.y; this.bz[w] = o.z;
        this.len[w] = L; this.startDot[w] = i / N;
        w++;
        if (L > maxLen) maxLen = L;
      }
    }
    return maxLen;
  }

  /**
   * Phase 60 (`60.A`) — the Score's sample ("the base and a few chords"): the base curve sampled densely, plus a few
   * evenly spaced chords sampled along their length, at the CURRENT k — through `buildChords`, the figure's own
   * builder. Call after `configure` (the particle count may be 0; `t` stays wherever it is).
   */
  sampleScore(baseSamples: number, chordCount: number, perChord: number): Float64Array {
    const out: number[] = [];
    const o = { x: 0, y: 0, z: 0 };
    if (this.rings !== null) {
      for (const ring of this.rings) {
        for (let j = 0; j < baseSamples; j++) { ring.at(j / baseSamples, o); out.push(o.x, o.y, o.z); }
      }
    } else if (this.curve !== null) {
      for (let j = 0; j < baseSamples; j++) { this.curve.at(j / baseSamples, o); out.push(o.x, o.y, o.z); }
    }
    this.buildChords(this.kAt(this.t));
    const m = this.numChords;
    const step = Math.max(1, Math.floor(m / Math.max(1, chordCount)));
    for (let i = 0; i < m; i += step) {
      const ax = this.ax[i]!, ay = this.ay[i]!, az = this.az[i]!;
      const dx = this.bx[i]! - ax, dy = this.by[i]! - ay, dz = this.bz[i]! - az;
      for (let q = 0; q < perChord; q++) {
        const u = perChord <= 1 ? 0.5 : q / (perChord - 1);
        out.push(ax + dx * u, ay + dy * u, az + dz * u);
      }
    }
    return Float64Array.from(out);
  }

  /** Frame state dies with the resource (invariant 3): the clock, the caches and the keys all reset; the scratch stays grow-only. */
  reset(): void {
    this.t = 0;
    this.key = '';
    this.shapeKey = '';
    this.curve = null;
    this.rings = null;
    this.ringDots = null;
    this.numChords = 0;
    this.n = 0;
  }

  private ensureScratch(m: number): void {
    if (this.ax.length >= m) return;
    this.ax = new Float64Array(m); this.ay = new Float64Array(m); this.az = new Float64Array(m);
    this.bx = new Float64Array(m); this.by = new Float64Array(m); this.bz = new Float64Array(m);
    this.len = new Float64Array(m);
    this.startDot = new Float64Array(m);
    this.cnt = new Int32Array(m);
    this.quota = new Float64Array(m);
    this.deficit = new Float64Array(m);
    this.order = new Int32Array(m);
  }
}