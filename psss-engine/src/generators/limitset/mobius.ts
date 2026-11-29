/**
 * @file Phase 48 (`48.2`) — **complex 2×2 (Möbius) arithmetic for the limit sets.** Pure: no runtime import, no class,
 * no `enum`, no constructor parameter property (the checker and the Score load it under bare Node).
 *
 * A Möbius map is a `Float64Array(8)`: `[aRe, aIm, bRe, bIm, cRe, cIm, dRe, dIm]` for `z ↦ (az + b)/(cz + d)`.
 */

export type Cx = [number, number];
export type Mob = Float64Array;

export function mob(a: Cx, b: Cx, c: Cx, d: Cx): Mob {
  return Float64Array.of(a[0], a[1], b[0], b[1], c[0], c[1], d[0], d[1]);
}

/** `out = A · B` (out may not alias A or B). */
export function mobMul(out: Mob, A: Mob, B: Mob): void {
  const m = (i: number, j: number, k: number, l: number, re: boolean): number => re
    ? A[i]! * B[k]! - A[j]! * B[l]! : A[i]! * B[l]! + A[j]! * B[k]!;
  // a' = a·a + b·c ; b' = a·b + b·d ; c' = c·a + d·c ; d' = c·b + d·d
  const ar = m(0, 1, 0, 1, true) + m(2, 3, 4, 5, true), ai = m(0, 1, 0, 1, false) + m(2, 3, 4, 5, false);
  const br = m(0, 1, 2, 3, true) + m(2, 3, 6, 7, true), bi = m(0, 1, 2, 3, false) + m(2, 3, 6, 7, false);
  const cr = m(4, 5, 0, 1, true) + m(6, 7, 4, 5, true), ci = m(4, 5, 0, 1, false) + m(6, 7, 4, 5, false);
  const dr = m(4, 5, 2, 3, true) + m(6, 7, 6, 7, true), di = m(4, 5, 2, 3, false) + m(6, 7, 6, 7, false);
  out[0] = ar; out[1] = ai; out[2] = br; out[3] = bi; out[4] = cr; out[5] = ci; out[6] = dr; out[7] = di;
}

/** The inverse of a determinant-1 map: `[[d, −b], [−c, a]]`. */
export function mobInv(M: Mob): Mob {
  return Float64Array.of(M[6]!, M[7]!, -M[2]!, -M[3]!, -M[4]!, -M[5]!, M[0]!, M[1]!);
}

/** `M(z)` into `out`; a non-finite image (a pole) writes NaN. */
export function mobApply(M: Mob, zr: number, zi: number, out: Float64Array, o: number): void {
  const nr = M[0]! * zr - M[1]! * zi + M[2]!, ni = M[0]! * zi + M[1]! * zr + M[3]!;
  const dr = M[4]! * zr - M[5]! * zi + M[6]!, di = M[4]! * zi + M[5]! * zr + M[7]!;
  const den = dr * dr + di * di;
  out[o] = (nr * dr + ni * di) / den;
  out[o + 1] = (ni * dr - nr * di) / den;
}

/** `|M′(z)| = 1 / |cz + d|²` — the local scale of the map at `z` (how deep in the nesting the image sits). */
export function mobScale(M: Mob, zr: number, zi: number): number {
  const dr = M[4]! * zr - M[5]! * zi + M[6]!, di = M[4]! * zi + M[5]! * zr + M[7]!;
  return 1 / (dr * dr + di * di);
}

const cmul = (a: Cx, b: Cx): Cx => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const cdiv = (a: Cx, b: Cx): Cx => { const d = b[0] * b[0] + b[1] * b[1]; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; };
const csqrt = (a: Cx): Cx => {
  const r = Math.hypot(a[0], a[1]);
  const re = Math.sqrt(Math.max(0, (r + a[0]) / 2)), im = Math.sqrt(Math.max(0, (r - a[0]) / 2));
  return [re, a[1] < 0 ? -im : im];
};

/**
 * **Grandma's recipe** (*Indra's Pearls*, Box 21): the two-generator group with `tr a = ta`, `tr b = tb`, and
 * `tr ab = (ta·tb − √(ta²tb² − 4(ta² + tb²)))/2`. Returns `[a, b, A, B]` (`A = a⁻¹`, `B = b⁻¹`) — the letter order the
 * word enumeration uses (the inverse of letter `i` is `i + 2`). With `tb = 2` and `ta = −iμ` it is the Maskit group in
 * a normalisation whose limit set is BOUNDED (the Maskit matrices themselves repeat it along the real axis).
 */
export function grandma(ta: Cx, tb: Cx): Mob[] {
  const ta2 = cmul(ta, ta), tb2 = cmul(tb, tb), tatb = cmul(ta, tb);
  const disc = csqrt([cmul(ta2, tb2)[0] - 4 * (ta2[0] + tb2[0]), cmul(ta2, tb2)[1] - 4 * (ta2[1] + tb2[1])]);
  const tab: Cx = [(tatb[0] - disc[0]) / 2, (tatb[1] - disc[1]) / 2];
  const tabtb = cmul(tab, tb);
  const z0 = cdiv(cmul([tab[0] - 2, tab[1]], tb), [tabtb[0] - 2 * ta[0] - 2 * tab[1], tabtb[1] - 2 * ta[1] + 2 * tab[0]]);
  const tatab = cmul(ta, tab);
  const half: Cx = [ta[0] / 2, ta[1] / 2];
  const a12 = cdiv([tatab[0] - 2 * tb[0], tatab[1] - 2 * tb[1] + 4], cmul([2 * tab[0] + 4, 2 * tab[1]], z0));
  const a21 = cdiv(cmul([tatab[0] - 2 * tb[0], tatab[1] - 2 * tb[1] - 4], z0), [2 * tab[0] - 4, 2 * tab[1]]);
  const a = mob(half, a12, a21, half);
  const b = mob([tb[0] / 2, tb[1] / 2 - 1], [tb[0] / 2, tb[1] / 2], [tb[0] / 2, tb[1] / 2], [tb[0] / 2, tb[1] / 2 + 1]);
  return [a, b, mobInv(a), mobInv(b)];
}
