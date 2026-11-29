/**
 * @file Phase 48 (`48.2`, `48.D17`, `48.D18`) — **the words, enumerated IN ORDER.** Pure (bare-Node loadable).
 *
 * Every reduced word of length `L` over `[a, b, A, B]` (the inverse of letter `i` is `i + 2`), enumerated depth-first with
 * the children of letter `i` in the cyclic order `i+1, i, i−1` — the *Indra's Pearls* ordering, which makes consecutive
 * words NEIGHBOURS on the limit set, so the images of one seed point trace it as one continuous stroke (the round-2
 * probe measured a median neighbour gap of 0.0013). `4 · 3^(L−1)` words. Each word is the prefix product
 * `W = g₁ g₂ … g_L`, and the particle is `W(z₀)`.
 *
 * Sphere dust: words over `k` inversions with no letter twice in a row, children in ascending order skipping the
 * parent (the probe's order), each node the inversion of its parent's point — `k · (k−1)^(L−1)` words.
 *
 * ⚠️ The DFS keeps one matrix per level in preallocated scratch: no per-word allocation, so a moving figure can
 * re-enumerate every frame without feeding the collector (invariant 8).
 */
import { mobApply, mobMul, mobScale, type Mob } from './mobius.ts';

export function mobiusWordCount(L: number): number {
  return 4 * Math.pow(3, L - 1);
}

export function sphereWordCount(k: number, L: number): number {
  return k * Math.pow(k - 1, L - 1);
}

/**
 * The children of letter `l` in the cyclic order `l+1, l, l−1` (mod 4) — ONE owner, read by the prefix decoding and the
 * depth-first walk alike (two copies of the order would let a slice and the walk disagree in silence).
 */
const CHILD_STEP = [1, 0, 3] as const;

/**
 * The images `W(z₀)` of every word of length `L`, in order: `xy` (interleaved, `2 × count`), the first letter of each word
 * (`first`, `count`) and `log₂` of the word's local scale at `z₀` (`scale`, `count`). Returns the word count.
 * `post` (optional) is applied to every image — the gasket's parabolic flow.
 */
export function enumerateMobiusWords(
  gens: readonly Mob[], L: number, z0r: number, z0i: number,
  xy: Float64Array, first: Uint8Array, scale: Float32Array, post?: Mob, rootFrom = 0, rootTo = 4, prefixLevel = 1,
): number {
  const stack = new Float64Array((L + 1) * 8);
  const letter = new Int8Array(L + 1);
  const child = new Int8Array(L + 1);          // which of the 3 (or 4 at the root) children is being visited
  const scratch = new Float64Array(8);
  const img = new Float64Array(2);
  // Phase 48 (`48.D20`) — ONE root subtree at a time if asked (the moving figure builds its next pose in slices):
  // each root owns `count / 4` consecutive words, so a slice writes its own range.
  /*
   * Phase 48 — SLICES at `prefixLevel` (`P`): slice `s` is the subtree under the `s`-th word of length `P` in enumeration
   * order (`4 · 3^(P−1)` slices, `3^(L−P)` words each), so a slice writes its own consecutive range and a big depth can
   * be built in many small pieces. `P = 1` is the root subtrees (the original slicing, `rootFrom`/`rootTo` as before).
   * ⚠️ Four root subtrees were too coarse: depth 11 built a quarter of 177 147 words in ONE frame (~35 ms).
   */
  const P = Math.max(1, Math.min(L, Math.floor(prefixLevel)));
  const perSlice = Math.pow(3, L - P), perRootSlices = Math.pow(3, P - 1);
  let n = rootFrom * perSlice;
  const leaf = (M: Mob, f: number): void => {
    let s = mobScale(M, z0r, z0i);
    let Mp: Mob = M;
    if (post) { mobMul(scratch, post, M); Mp = scratch; s = mobScale(Mp, z0r, z0i); }
    mobApply(Mp, z0r, z0i, img, 0);
    xy[2 * n] = img[0]!; xy[2 * n + 1] = img[1]!;
    first[n] = f;
    scale[n] = s > 0 && Number.isFinite(s) ? Math.log2(s) : -60;
    n++;
  };
  for (let sl = rootFrom; sl < rootTo; sl++) {
    // level 1: the generator itself; levels 2..P: the slice's prefix, decoded from its index (base 3, most significant first)
    const r = Math.floor(sl / perRootSlices);
    let rem = sl - r * perRootSlices;
    stack.set(gens[r]!, 8);
    letter[1] = r;
    for (let j = 2; j <= P; j++) {
      const place = Math.pow(3, P - j), cj = Math.floor(rem / place);
      rem -= cj * place;
      const k = (letter[j - 1]! + CHILD_STEP[cj]!) % 4;
      mobMul(stack.subarray(j * 8, j * 8 + 8), stack.subarray((j - 1) * 8, (j - 1) * 8 + 8), gens[k]!);
      letter[j] = k;
    }
    if (P === L) { leaf(stack.subarray(L * 8, L * 8 + 8), r); continue; }
    let depth = P;
    child[P] = 0;
    while (depth >= P) {
      if (child[depth]! >= 3) { depth--; if (depth >= P) child[depth]!++; continue; }
      const l = letter[depth]!;
      const k = (l + CHILD_STEP[child[depth]!]!) % 4;
      const d = depth + 1;
      mobMul(stack.subarray(d * 8, d * 8 + 8), stack.subarray(depth * 8, depth * 8 + 8), gens[k]!);
      letter[d] = k;
      if (d === L) { leaf(stack.subarray(d * 8, d * 8 + 8), r); child[depth]!++; continue; }
      depth = d;
      child[d] = 0;
    }
  }
  return n - rootFrom * perSlice;
}

/**
 * Sphere dust: every word of length `L` over `k` inversions (centres `c`, `k × 3`, common radius `r`) applied to the
 * seed point, in order. `xyz` (`3 × count`), `first`, and `log₂` of the accumulated scale (the product of `r²/|v|²`).
 */
export function enumerateSphereWords(
  c: readonly number[], r: number, L: number, seed: readonly number[],
  xyz: Float64Array, first: Uint8Array, scale: Float32Array, rootFrom = 0, rootTo = -1, prefixLevel = 1,
): number {
  const k = c.length / 3;
  // Phase 48 — slices at `prefixLevel`, as for the Möbius words: `k · (k−1)^(P−1)` slices of `(k−1)^(L−P)` words.
  const P = Math.max(1, Math.min(L, Math.floor(prefixLevel)));
  const perRootSlices = Math.pow(k - 1, P - 1);
  const to = rootTo < 0 ? k * perRootSlices : rootTo;
  const perRoot = Math.pow(k - 1, L - P);
  const pt = new Float64Array((L + 1) * 3);
  const sc = new Float64Array(L + 1);
  const letter = new Int8Array(L + 1);
  const child = new Int8Array(L + 1);
  const r2 = r * r;
  let n = rootFrom * perRoot;
  const invert = (from: number, to: number, j: number): void => {
    const vx = pt[from * 3]! - c[3 * j]!, vy = pt[from * 3 + 1]! - c[3 * j + 1]!, vz = pt[from * 3 + 2]! - c[3 * j + 2]!;
    const q = vx * vx + vy * vy + vz * vz;
    const f = r2 / q;
    pt[to * 3] = c[3 * j]! + f * vx; pt[to * 3 + 1] = c[3 * j + 1]! + f * vy; pt[to * 3 + 2] = c[3 * j + 2]! + f * vz;
    sc[to] = sc[from]! + Math.log2(f);
  };
  pt[0] = seed[0]!; pt[1] = seed[1]!; pt[2] = seed[2]!; sc[0] = 0;
  for (let sl = rootFrom; sl < to; sl++) {
    const rt = Math.floor(sl / perRootSlices);
    let rem = sl - rt * perRootSlices;
    invert(0, 1, rt);
    letter[1] = rt;
    for (let j = 2; j <= P; j++) {
      const place = Math.pow(k - 1, P - j), cj = Math.floor(rem / place);
      rem -= cj * place;
      const parent = letter[j - 1]!;
      const q = cj < parent ? cj : cj + 1;   // ascending, skipping the parent
      invert(j - 1, j, q);
      letter[j] = q;
    }
    const emit = (d: number): void => {
      xyz[3 * n] = pt[d * 3]!; xyz[3 * n + 1] = pt[d * 3 + 1]!; xyz[3 * n + 2] = pt[d * 3 + 2]!;
      first[n] = rt; scale[n] = sc[d]!; n++;
    };
    if (P === L) { emit(L); continue; }
    let depth = P;
    child[P] = 0;
    while (depth >= P) {
      if (child[depth]! >= k - 1) { depth--; if (depth >= P) child[depth]!++; continue; }
      const parent = letter[depth]!;
      const j = child[depth]! < parent ? child[depth]! : child[depth]! + 1;   // ascending, skipping the parent
      const d = depth + 1;
      invert(depth, d, j);
      letter[d] = j;
      if (d === L) { emit(d); child[depth]!++; continue; }
      depth = d;
      child[d] = 0;
    }
  }
  return n - rootFrom * perRoot;
}
