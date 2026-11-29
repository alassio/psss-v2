/**
 * @file Phase 47 (`47.3`) — **the Julia constant in motion: families, the multiplier coordinate, loops, circles and tours.**
 *
 * ⚠️⚠️ **IMPORTS NOTHING AND MUST KEEP DOING SO.** `checks/juliacheck.mjs` loads this module under bare Node, which strips
 * types only: no `enum`, no class, no constructor parameter property, no runtime import.
 *
 * ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
 * THE IDEA
 * ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
 *
 * The Mandelbrot set is made of hyperbolic COMPONENTS ("families"): inside one, the Julia set's topology never changes.
 * Each component has a **multiplier coordinate** `ρ` — the derivative of `F^p` around the attracting `p`-cycle — which is
 * a conformal isomorphism of the component onto the unit disc (Douady–Hubbard–Sullivan; Levin, DOI
 * 10.1007/s11856-009-0030-0). So a path in `ρ` that stays inside `|ρ| < 1` **provably** stays inside the family, and a
 * circle in `ρ` is a seamless loop of one topology. `ρ = 0` is the family's nucleus, `|ρ| → 1` its edge, and the families
 * touch at their ROOTS (`ρ = 1` of the child = `ρ = e^{2πi p/q}` of the parent), which is where a tour crosses.
 *
 * - **Reading `ρ` from a constant is exact:** iterate to the attracting cycle and multiply `2z` around it.
 * - **Going back (`ρ` → `c`):** periods 1 and 2 have closed forms; periods 3 and 4 are solved by Newton in two complex
 *   unknowns `(z, c)` on `{F^p(z,c) = z, ∂F^p/∂z = ρ}` (Heiland-Allen, *Interior coordinates in the Mandelbrot set*),
 *   MARCHED from the nucleus (`ρ = 0`, `z = 0`) to the target in small steps, so the result is a deterministic function
 *   of `(family, ρ)` with no state carried between frames.
 *
 * Every function guards its arithmetic: a non-finite or non-converged result returns `null`, and callers keep their
 * previous constant (`47.3`).
 */

/** A complex number as `[re, im]`. */
export type Cx = [number, number];

export type JuliaMotion = 'off' | 'loop' | 'circle' | 'tour';
export const JULIA_MOTIONS: readonly JuliaMotion[] = ['off', 'loop', 'circle', 'tour'];

/** A hyperbolic component the finder can name. */
export interface JuliaFamily {
  /** A stable key: `p1`, `p2`, `p3-rabbit`, `p3-corabbit`, `p3-airplane`, or `p4@<re>,<im>` for a period-4 family. */
  key: string;
  period: number;
  /** The component's centre (where `ρ = 0`). */
  nucleus: Cx;
  /** The human name, as the readout prints it. */
  name: string;
}

/** The highest period the finder and the multiplier coordinate cover (`47.D12`). */
export const MAX_FAMILY_PERIOD = 4;

const P3_RABBIT: Cx = [-0.12256116687665, 0.74486176661974];
const P3_AIRPLANE: Cx = [-1.75487766624669, 0];

export const FAMILY_MAIN: JuliaFamily = { key: 'p1', period: 1, nucleus: [0, 0], name: 'the main cardioid' };
export const FAMILY_BASILICA: JuliaFamily = { key: 'p2', period: 2, nucleus: [-1, 0], name: 'the basilica' };
export const FAMILY_RABBIT: JuliaFamily = { key: 'p3-rabbit', period: 3, nucleus: P3_RABBIT, name: 'the rabbit' };
export const FAMILY_CORABBIT: JuliaFamily = { key: 'p3-corabbit', period: 3, nucleus: [P3_RABBIT[0], -P3_RABBIT[1]], name: 'the co-rabbit' };
export const FAMILY_AIRPLANE: JuliaFamily = { key: 'p3-airplane', period: 3, nucleus: P3_AIRPLANE, name: 'the airplane' };

const NAMED_FAMILIES: readonly JuliaFamily[] = [FAMILY_MAIN, FAMILY_BASILICA, FAMILY_RABBIT, FAMILY_CORABBIT, FAMILY_AIRPLANE];

const finite = (v: number): boolean => Number.isFinite(v);

// ── the attracting cycle ─────────────────────────────────────────────────────────────────────────────────────────────

/**
 * The attracting cycle of `z → z² + c`, if it has period ≤ `MAX_FAMILY_PERIOD`: `{ period, rho, z }` with `rho` the
 * multiplier (`|rho| < 1`) and `z` a point of the cycle. `null` when there is none (the constant lies in no family the
 * finder covers, or outside the Mandelbrot set).
 */
export function attractingCycle(cre: number, cim: number): { period: number; rho: Cx; z: Cx } | null {
  if (!finite(cre) || !finite(cim)) return null;
  let zr = 0, zi = 0;
  // Settle: 4 000 steps reach the cycle well inside a family; near its edge convergence slows (|ρ| → 1), which is
  // why the test below is a period check with a tolerance rather than an exact equality.
  for (let i = 0; i < 4000; i++) {
    const nr = zr * zr - zi * zi + cre;
    zi = 2 * zr * zi + cim;
    zr = nr;
    if (zr * zr + zi * zi > 16) return null;
  }
  for (let p = 1; p <= MAX_FAMILY_PERIOD; p++) {
    let wr = zr, wi = zi;
    let mr = 1, mi = 0;
    for (let k = 0; k < p; k++) {
      // multiplier *= 2w
      const tr = 2 * (mr * wr - mi * wi);
      mi = 2 * (mr * wi + mi * wr);
      mr = tr;
      const nr = wr * wr - wi * wi + cre;
      wi = 2 * wr * wi + cim;
      wr = nr;
    }
    const d = Math.hypot(wr - zr, wi - zi);
    if (d < 1e-7 && Math.hypot(mr, mi) < 1) {
      return { period: p, rho: [mr, mi], z: [zr, zi] };
    }
  }
  return null;
}

/** The family a constant lies in, or `null` ("no family within period 4"). */
export function findFamily(cre: number, cim: number): JuliaFamily | null {
  const cyc = attractingCycle(cre, cim);
  if (cyc === null) return null;
  if (cyc.period === 1) return FAMILY_MAIN;
  if (cyc.period === 2) return FAMILY_BASILICA;
  // Periods 3 and 4 have several components; identify by the nucleus reached by marching ρ → 0 from this constant.
  const nucleus = nucleusOf(cyc.period, [cre, cim], cyc.z, cyc.rho);
  if (nucleus === null) return null;
  for (const f of NAMED_FAMILIES) {
    if (f.period === cyc.period && Math.hypot(f.nucleus[0] - nucleus[0], f.nucleus[1] - nucleus[1]) < 1e-6) return f;
  }
  const key = `p${cyc.period}@${nucleus[0].toFixed(6)},${nucleus[1].toFixed(6)}`;
  return { key, period: cyc.period, nucleus, name: `a period-${cyc.period} family` };
}

/** The family's multiplier coordinate `ρ` at a constant inside it (exact: the cycle's multiplier). */
export function rhoOf(cre: number, cim: number): Cx | null {
  const cyc = attractingCycle(cre, cim);
  return cyc === null ? null : cyc.rho;
}

// ── ρ → c ────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Period 1, exact: `c = ρ/2 − ρ²/4`. */
function cMain(rho: Cx): Cx {
  const [a, b] = rho;
  return [a / 2 - (a * a - b * b) / 4, b / 2 - (2 * a * b) / 4];
}

/** Period 2, exact: `c = −1 + ρ/4`. */
function cBasilica(rho: Cx): Cx {
  return [-1 + rho[0] / 4, rho[1] / 4];
}

/**
 * One Newton step for `{G = F^p(z,c) − z = 0, H = ∂_z F^p(z,c) − ρ = 0}` in `(z, c)`. Returns the new `(z, c)` or `null`.
 * Derivatives by forward accumulation along the orbit:
 *   F_{k+1} = F_k² + c;  A = ∂z F: A_{k+1} = 2 F_k A_k;  B = ∂c F: B_{k+1} = 2 F_k B_k + 1;
 *   D = ∂z A: D_{k+1} = 2 (A_k² + F_k D_k);  E = ∂c A: E_{k+1} = 2 (B_k A_k + F_k E_k).
 */
function newtonStep(p: number, z: Cx, c: Cx, rho: Cx): { z: Cx; c: Cx } | null {
  let fr = z[0], fi = z[1];
  let ar = 1, ai = 0, br = 0, bi = 0, dr = 0, di = 0, er = 0, ei = 0;
  for (let k = 0; k < p; k++) {
    // D' = 2 (A² + F D)
    const ndr = 2 * ((ar * ar - ai * ai) + (fr * dr - fi * di));
    const ndi = 2 * ((2 * ar * ai) + (fr * di + fi * dr));
    // E' = 2 (B A + F E)
    const ner = 2 * ((br * ar - bi * ai) + (fr * er - fi * ei));
    const nei = 2 * ((br * ai + bi * ar) + (fr * ei + fi * er));
    // A' = 2 F A ; B' = 2 F B + 1
    const nar = 2 * (fr * ar - fi * ai), nai = 2 * (fr * ai + fi * ar);
    const nbr = 2 * (fr * br - fi * bi) + 1, nbi = 2 * (fr * bi + fi * br);
    // F' = F² + c
    const nfr = fr * fr - fi * fi + c[0], nfi = 2 * fr * fi + c[1];
    fr = nfr; fi = nfi; ar = nar; ai = nai; br = nbr; bi = nbi; dr = ndr; di = ndi; er = ner; ei = nei;
  }
  // Residuals
  const gr = fr - z[0], gi = fi - z[1];
  const hr = ar - rho[0], hi = ai - rho[1];
  // Jacobian [[∂G/∂z, ∂G/∂c], [∂H/∂z, ∂H/∂c]] = [[A − 1, B], [D, E]]
  const j11r = ar - 1, j11i = ai, j12r = br, j12i = bi, j21r = dr, j21i = di, j22r = er, j22i = ei;
  // det = j11 j22 − j12 j21
  const detr = (j11r * j22r - j11i * j22i) - (j12r * j21r - j12i * j21i);
  const deti = (j11r * j22i + j11i * j22r) - (j12r * j21i + j12i * j21r);
  const den = detr * detr + deti * deti;
  if (!(den > 1e-300)) return null;
  // inverse * residual:  dz = ( j22 g − j12 h)/det ;  dc = (−j21 g + j11 h)/det
  const nzr = (j22r * gr - j22i * gi) - (j12r * hr - j12i * hi);
  const nzi = (j22r * gi + j22i * gr) - (j12r * hi + j12i * hr);
  const ncr = -(j21r * gr - j21i * gi) + (j11r * hr - j11i * hi);
  const nci = -(j21r * gi + j21i * gr) + (j11r * hi + j11i * hr);
  const dzr = (nzr * detr + nzi * deti) / den, dzi = (nzi * detr - nzr * deti) / den;
  const dcr = (ncr * detr + nci * deti) / den, dci = (nci * detr - ncr * deti) / den;
  const out = { z: [z[0] - dzr, z[1] - dzi] as Cx, c: [c[0] - dcr, c[1] - dci] as Cx };
  if (!finite(out.z[0]) || !finite(out.z[1]) || !finite(out.c[0]) || !finite(out.c[1])) return null;
  return out;
}

/** March `ρ` along a straight line from `(z0, c0, rho0)` to `rho1` in `steps` steps, Newton-refining each. */
function march(p: number, z0: Cx, c0: Cx, rho0: Cx, rho1: Cx, steps: number): { z: Cx; c: Cx } | null {
  let z = z0, c = c0;
  for (let s = 1; s <= steps; s++) {
    const t = s / steps;
    const rho: Cx = [rho0[0] + (rho1[0] - rho0[0]) * t, rho0[1] + (rho1[1] - rho0[1]) * t];
    for (let it = 0; it < 12; it++) {
      const next = newtonStep(p, z, c, rho);
      if (next === null) return null;
      const moved = Math.hypot(next.c[0] - c[0], next.c[1] - c[1]) + Math.hypot(next.z[0] - z[0], next.z[1] - z[1]);
      z = next.z; c = next.c;
      if (moved < 1e-14) break;
    }
  }
  return { z, c };
}

/** The nucleus of the period-`p` family containing `c`, by marching `ρ` to 0 from the constant's own cycle. */
function nucleusOf(p: number, c: Cx, z: Cx, rho: Cx): Cx | null {
  const r = march(p, z, c, rho, [0, 0], 24);
  return r === null ? null : r.c;
}

/**
 * The constant at multiplier coordinate `ρ` (`|ρ| < 1`) in a family. Deterministic and stateless: periods 1–2 exactly,
 * periods 3–4 by marching from the nucleus. `null` if the solve fails (callers keep their previous constant).
 */
export function cFromRho(family: JuliaFamily, rho: Cx): Cx | null {
  if (!finite(rho[0]) || !finite(rho[1])) return null;
  if (family.period === 1) return cMain(rho);
  if (family.period === 2) return cBasilica(rho);
  const steps = Math.max(8, Math.ceil(Math.hypot(rho[0], rho[1]) * 32));
  const r = march(family.period, [0, 0], family.nucleus, [0, 0], rho, steps);
  return r === null ? null : r.c;
}

// ── loop, circle ─────────────────────────────────────────────────────────────────────────────────────────────────────

export interface LoopSettings {
  /** Seconds per full turn of `ρ` around its family's centre. */
  loopTime: number;
  /** `|ρ|`: 0 = the family's calm centre, towards 1 = its fluffy edge. Clamped to `[0, 126/128]` (the slider's last stop). */
  edge: number;
  /** How far `edge` swells and settles (± this much). */
  edgeDepth: number;
  /** Seconds per breath of `edge`; 0 = still. */
  edgeRate: number;
}

/** The loop's constant at time `t` (seconds), starting from the angle `theta0` of the constant's own `ρ`. */
export function loopConstant(family: JuliaFamily, theta0: number, s: LoopSettings, t: number): Cx | null {
  const T = s.loopTime > 0 ? s.loopTime : 1;
  const breathe = s.edgeRate > 0 && s.edgeDepth !== 0 ? s.edgeDepth * Math.sin(2 * Math.PI * t / s.edgeRate) : 0;
  const r = Math.max(0, Math.min(0.984375, s.edge + breathe));
  const th = theta0 + 2 * Math.PI * t / T;
  return cFromRho(family, [r * Math.cos(th), r * Math.sin(th)]);
}

/** The circle's constant at time `t`: `c₀ + R·e^{2πit/T}` (any constant; the topology may change along the way). */
export function circleConstant(c0: Cx, radius: number, loopTime: number, t: number): Cx {
  const T = loopTime > 0 ? loopTime : 1;
  const a = 2 * Math.PI * t / T;
  return [c0[0] + radius * Math.cos(a), c0[1] + radius * Math.sin(a)];
}

// ── tours ────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** A tour waypoint: a family and a multiplier coordinate in it. Consecutive waypoints in different families must be the
 * SAME constant (a shared root), so the path is continuous where it crosses. */
export interface TourWaypoint { family: JuliaFamily; rho: Cx; }

export interface TourDef {
  key: string;
  label: string;
  waypoints: readonly TourWaypoint[];
}

const polar = (r: number, deg: number): Cx => [r * Math.cos(deg * Math.PI / 180), r * Math.sin(deg * Math.PI / 180)];

/** An arc of waypoints in one family, at radius `r`, from angle `a0` to `a1` degrees. */
function arc(family: JuliaFamily, r: number, a0: number, a1: number, n: number): TourWaypoint[] {
  const out: TourWaypoint[] = [];
  for (let k = 0; k <= n; k++) out.push({ family, rho: polar(r, a0 + (a1 - a0) * k / n) });
  return out;
}

/** The root crossing between a parent at angle `deg` and its child: parent ρ = e^{i·deg} ↔ child ρ = 1. */
function cross(parent: JuliaFamily, deg: number, child: JuliaFamily, toChild: boolean): TourWaypoint[] {
  const a: TourWaypoint = { family: parent, rho: polar(1, deg) };
  const b: TourWaypoint = { family: child, rho: [1, 0] };
  return toChild ? [a, b] : [b, a];
}

/** The four prepared tours (`47.D20`). Every tour closes. */
export const JULIA_TOURS: readonly TourDef[] = [
  {
    key: 'loopToBasilica', label: 'Loop to Basilica',
    waypoints: [
      ...arc(FAMILY_MAIN, 0.9, 0, 170, 17), { family: FAMILY_MAIN, rho: polar(0.97, 180) },
      ...cross(FAMILY_MAIN, 180, FAMILY_BASILICA, true),
      { family: FAMILY_BASILICA, rho: polar(0.9, 10) }, ...arc(FAMILY_BASILICA, 0.9, 10, 350, 34), { family: FAMILY_BASILICA, rho: [1, 0] },
      ...cross(FAMILY_MAIN, 180, FAMILY_BASILICA, false).slice(1),
      { family: FAMILY_MAIN, rho: polar(0.97, 180) }, ...arc(FAMILY_MAIN, 0.9, 190, 360, 17),
    ],
  },
  {
    key: 'basilicaToRabbit', label: 'Basilica to Rabbit',
    waypoints: [
      { family: FAMILY_BASILICA, rho: polar(0.6, 0) }, ...arc(FAMILY_BASILICA, 0.9, 0, 350, 35), { family: FAMILY_BASILICA, rho: [1, 0] },
      { family: FAMILY_MAIN, rho: polar(1, 180) }, { family: FAMILY_MAIN, rho: polar(0.9, 170) }, ...arc(FAMILY_MAIN, 0.9, 170, 125, 5),
      { family: FAMILY_MAIN, rho: polar(1, 120) }, { family: FAMILY_RABBIT, rho: [1, 0] },
      { family: FAMILY_RABBIT, rho: polar(0.9, 10) }, ...arc(FAMILY_RABBIT, 0.9, 10, 350, 34), { family: FAMILY_RABBIT, rho: [1, 0] },
      { family: FAMILY_MAIN, rho: polar(1, 120) }, ...arc(FAMILY_MAIN, 0.9, 125, 170, 5), { family: FAMILY_MAIN, rho: polar(1, 180) },
      { family: FAMILY_BASILICA, rho: [1, 0] }, { family: FAMILY_BASILICA, rho: polar(0.6, 0) },
    ],
  },
  {
    key: 'rabbitAndCorabbit', label: 'Rabbit and Co-rabbit',
    waypoints: [
      { family: FAMILY_RABBIT, rho: polar(0.5, 0) }, ...arc(FAMILY_RABBIT, 0.9, 0, 350, 35), { family: FAMILY_RABBIT, rho: [1, 0] },
      { family: FAMILY_MAIN, rho: polar(1, 120) }, ...arc(FAMILY_MAIN, 0.9, 120, 240, 12), { family: FAMILY_MAIN, rho: polar(1, 240) },
      { family: FAMILY_CORABBIT, rho: [1, 0] }, ...arc(FAMILY_CORABBIT, 0.9, 10, 350, 34), { family: FAMILY_CORABBIT, rho: [1, 0] },
      { family: FAMILY_MAIN, rho: polar(1, 240) }, ...arc(FAMILY_MAIN, 0.9, 240, 120, 12), { family: FAMILY_MAIN, rho: polar(1, 120) },
      { family: FAMILY_RABBIT, rho: [1, 0] }, { family: FAMILY_RABBIT, rho: polar(0.5, 0) },
    ],
  },
  {
    key: 'grandTour', label: 'Grand Tour of the Families',
    waypoints: [
      ...arc(FAMILY_MAIN, 0.9, 0, 115, 12), { family: FAMILY_MAIN, rho: polar(1, 120) },
      { family: FAMILY_RABBIT, rho: [1, 0] }, ...arc(FAMILY_RABBIT, 0.9, 10, 350, 34), { family: FAMILY_RABBIT, rho: [1, 0] },
      { family: FAMILY_MAIN, rho: polar(1, 120) }, ...arc(FAMILY_MAIN, 0.9, 125, 175, 5), { family: FAMILY_MAIN, rho: polar(1, 180) },
      { family: FAMILY_BASILICA, rho: [1, 0] }, ...arc(FAMILY_BASILICA, 0.9, 10, 350, 34), { family: FAMILY_BASILICA, rho: [1, 0] },
      { family: FAMILY_MAIN, rho: polar(1, 180) }, ...arc(FAMILY_MAIN, 0.9, 185, 235, 5), { family: FAMILY_MAIN, rho: polar(1, 240) },
      { family: FAMILY_CORABBIT, rho: [1, 0] }, ...arc(FAMILY_CORABBIT, 0.9, 10, 350, 34), { family: FAMILY_CORABBIT, rho: [1, 0] },
      { family: FAMILY_MAIN, rho: polar(1, 240) }, ...arc(FAMILY_MAIN, 0.9, 245, 360, 12),
    ],
  },
];

export const JULIA_TOUR_BY_KEY: Record<string, TourDef> = (() => {
  const o: Record<string, TourDef> = {};
  for (const t of JULIA_TOURS) o[t.key] = t;
  return o;
})();

/** A tour sampled into a closed polyline of constants, parametrised by arc length (cached per tour key). */
export interface TourPath { c: Float64Array; s: Float64Array; length: number; }

const tourCache: Record<string, TourPath> = {};

/** Sample a tour: each waypoint pair is subdivided in `ρ` (inside one family) and solved; a family change is a shared root. */
export function tourPath(def: TourDef): TourPath | null {
  const hit = tourCache[def.key];
  if (hit !== undefined) return hit;
  const pts: number[] = [];
  const wp = def.waypoints;
  for (let i = 0; i < wp.length; i++) {
    const a = wp[i]!;
    const b = wp[(i + 1) % wp.length]!;
    if (a.family.key !== b.family.key) continue; // a root crossing: the next segment starts at the same constant
    const n = 8;
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const rho: Cx = [a.rho[0] + (b.rho[0] - a.rho[0]) * t, a.rho[1] + (b.rho[1] - a.rho[1]) * t];
      // `ρ` exactly on the unit circle is the family's edge (a root): solve just inside it, where the map is defined.
      const m = Math.hypot(rho[0], rho[1]);
      const safe: Cx = m > 0.999 ? [rho[0] * 0.999 / m, rho[1] * 0.999 / m] : rho;
      const c = cFromRho(a.family, safe);
      if (c === null) return null;
      pts.push(c[0], c[1]);
    }
  }
  const n = pts.length / 2;
  if (n < 3) return null;
  const c = new Float64Array(pts);
  const s = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    s[i + 1] = s[i]! + Math.hypot(c[2 * j]! - c[2 * i]!, c[2 * j + 1]! - c[2 * i + 1]!);
  }
  const out: TourPath = { c, s, length: s[n]! };
  tourCache[def.key] = out;
  return out;
}

/** The tour's constant at time `t` (seconds), one full tour per `tourTime`, timed by arc length (closes: c(T) = c(0)). */
export function tourConstant(def: TourDef, tourTime: number, t: number): Cx | null {
  const path = tourPath(def);
  if (path === null || !(path.length > 0)) return null;
  const T = tourTime > 0 ? tourTime : 1;
  const frac = ((t / T) % 1 + 1) % 1;
  const target = frac * path.length;
  const n = path.c.length / 2;
  // binary search the segment
  let lo = 0, hi = n;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (path.s[mid]! <= target) lo = mid; else hi = mid;
  }
  const i = lo, j = (lo + 1) % n;
  const seg = path.s[i + 1]! - path.s[i]!;
  const u = seg > 0 ? (target - path.s[i]!) / seg : 0;
  return [path.c[2 * i]! + (path.c[2 * j]! - path.c[2 * i]!) * u, path.c[2 * i + 1]! + (path.c[2 * j + 1]! - path.c[2 * i + 1]!) * u];
}

// ── the effective constant ───────────────────────────────────────────────────────────────────────────────────────────

/** Everything the generator needs to resolve this frame's constant. */
export interface JuliaMotionSettings {
  motion: JuliaMotion;
  loopTime: number;
  edge: number;
  edgeDepth: number;
  edgeRate: number;
  circleRadius: number;
  tour: string;
  tourTime: number;
}

export const JULIA_MOTION_DEFAULTS: JuliaMotionSettings = {
  motion: 'off', loopTime: 40, edge: 0.8, edgeDepth: 0, edgeRate: 60, circleRadius: 0.02, tour: 'grandTour', tourTime: 90,
};

/**
 * This frame's constant for a base constant `c0` (the preset's, or the edited one) and the motion settings, at time `t`.
 * `off` returns `c0` itself (the identity branch, `47.D10`). A loop on a constant in no family falls back to `c0` (the UI
 * disables Loop there with its reason). Any failed solve returns `c0`.
 */
export function effectiveConstant(c0: Cx, s: JuliaMotionSettings, t: number): Cx {
  if (s.motion === 'off') return c0;
  if (s.motion === 'circle') return circleConstant(c0, s.circleRadius, s.loopTime, t);
  if (s.motion === 'tour') {
    const def = JULIA_TOUR_BY_KEY[s.tour];
    const c = def ? tourConstant(def, s.tourTime, t) : null;
    return c ?? c0;
  }
  const fam = findFamily(c0[0], c0[1]);
  const rho0 = fam ? rhoOf(c0[0], c0[1]) : null;
  if (fam === null || rho0 === null) return c0;
  const c = loopConstant(fam, Math.atan2(rho0[1], rho0[0]), s, t);
  return c ?? c0;
}
