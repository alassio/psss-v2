/**
 * @file Phase 48 (`48.3`) / Phase 52 (`52.2`, `52.D6`) — **the flame variations**: the nonlinear bends a transform applies
 * after its affine. Pure (bare-Node loadable).
 *
 * Every definition is flam3's (`flame-sources/flam3-src/variations.c`) or, for the 3-D ones and the plugin ones
 * flam3 lacks, JWildfire's (`flame-sources/jwildfire-src/`) — held to them by `iteratedcheck`. flam3's angle
 * convention is `atan2(x, y)` (not `atan2(y, x)`) for the original 16; `radial_blur` and `julian` use `atan2(y, x)`.
 *
 * ⚠️⚠️ **The original 16 keep their Phase 48 arithmetic EXACTLY and are UNWEIGHTED** (`V(p)`; the caller multiplies by the
 * weight) — every existing flame preset stays bit-identical (`52.0`'s golden). The rest write their WEIGHTED contribution
 * themselves (flam3 folds the weight into several of them non-linearly, e.g. `radial_blur`'s spread).
 *
 * Randoms come from `env.rnd()` — the particle's fixed address in the figure (still when still), a generator elsewhere.
 * ⚠️ A variation's z: 2-D ones contribute 0 (JWildfire/Fractorium's regular rule); the 3-D ones write it.
 */
import type { FlameVariationName } from '../../core/interfaces.ts';

export type Variation = FlameVariationName;

/** The transform's own affine (our naming: `x' = a x + b y + c`, `y' = d x + e y + f`) — `waves` and `popcorn` read it. */
export interface Affine { a: number; b: number; c: number; d: number; e: number; f: number }
export interface VarEnv { rnd: () => number }
export interface VarDef {
  label: string;
  /** default parameters (a term's own override them); precomputed values are written beside them by `precalc` */
  params: Record<string, number>;
  dims: 2 | 3;
  /** true: `fn` writes `V(p)` and the caller weights it (the original 16 — bit-exact); false: `fn` writes `w·V(p)` */
  unweighted: boolean;
  /** as a `pre_` / `post_` term: ADD to the point (the blurs) instead of replacing it (Fractorium's rule) */
  prePostSum?: boolean;
  precalc?: (P: Record<string, number>, xf: Affine) => void;
  /** writes the contribution into `o[0..2]` (overwrites — the caller accumulates) */
  fn: (x: number, y: number, z: number, w: number, P: Record<string, number>, env: VarEnv, o: Float64Array) => void;
}

const EPS = 1e-9;
/** flam3's own EPS — kept where flam3 uses it inside a formula, so the port is exact. */
const FE = 1e-10;
/** Only at an exact singular point (a division by zero, log 0), where flam3 would produce a non-finite value. */
const GUARD = 1e-300;
/** C's fmod (the sign of the dividend), which `%` is in JavaScript too — named for the port's readability. */
const fmod = (a: number, b: number): number => a % b;
const PI = Math.PI;
const two = (f: (x: number, y: number, rnd: () => number, o: Float64Array) => void): VarDef['fn'] =>
  (x, y, _z, _w, _P, env, o) => { f(x, y, env.rnd, o); o[2] = 0; };

export const VARIATION_DEFS: Record<Variation, VarDef> = {
  // ---- the original 16 — Phase 48's exact arithmetic, unweighted ----
  linear: { label: 'Linear', params: {}, dims: 2, unweighted: true, fn: two((x, y, _r, o) => { o[0] = x; o[1] = y; }) },
  sinusoidal: { label: 'Sinusoidal', params: {}, dims: 2, unweighted: true, fn: two((x, y, _r, o) => { o[0] = Math.sin(x); o[1] = Math.sin(y); }) },
  spherical: { label: 'Spherical', params: {}, dims: 2, unweighted: true, fn: two((x, y, _r, o) => { const r2 = Math.max(EPS, x * x + y * y); o[0] = x / r2; o[1] = y / r2; }) },
  swirl: { label: 'Swirl', params: {}, dims: 2, unweighted: true, fn: two((x, y, _r, o) => { const r2 = x * x + y * y, s = Math.sin(r2), c = Math.cos(r2); o[0] = x * s - y * c; o[1] = x * c + y * s; }) },
  horseshoe: { label: 'Horseshoe', params: {}, dims: 2, unweighted: true, fn: two((x, y, _r, o) => { const r = Math.max(EPS, Math.hypot(x, y)); o[0] = (x - y) * (x + y) / r; o[1] = 2 * x * y / r; }) },
  polar: { label: 'Polar', params: {}, dims: 2, unweighted: true, fn: two((x, y, _r, o) => { o[0] = Math.atan2(x, y) / PI; o[1] = Math.hypot(x, y) - 1; }) },
  handkerchief: { label: 'Handkerchief', params: {}, dims: 2, unweighted: true, fn: two((x, y, _r, o) => { const r = Math.hypot(x, y), t = Math.atan2(x, y); o[0] = r * Math.sin(t + r); o[1] = r * Math.cos(t - r); }) },
  heart: { label: 'Heart', params: {}, dims: 2, unweighted: true, fn: two((x, y, _r, o) => { const r = Math.hypot(x, y), t = Math.atan2(x, y); o[0] = r * Math.sin(t * r); o[1] = -r * Math.cos(t * r); }) },
  disc: { label: 'Disc', params: {}, dims: 2, unweighted: true, fn: two((x, y, _r, o) => { const r = Math.hypot(x, y), t = Math.atan2(x, y) / PI; o[0] = t * Math.sin(PI * r); o[1] = t * Math.cos(PI * r); }) },
  spiral: { label: 'Spiral', params: {}, dims: 2, unweighted: true, fn: two((x, y, _r, o) => { const r = Math.max(EPS, Math.hypot(x, y)), t = Math.atan2(x, y); o[0] = (Math.cos(t) + Math.sin(r)) / r; o[1] = (Math.sin(t) - Math.cos(r)) / r; }) },
  hyperbolic: { label: 'Hyperbolic', params: {}, dims: 2, unweighted: true, fn: two((x, y, _r, o) => { const r = Math.max(EPS, Math.hypot(x, y)), t = Math.atan2(x, y); o[0] = Math.sin(t) / r; o[1] = r * Math.cos(t); }) },
  diamond: { label: 'Diamond', params: {}, dims: 2, unweighted: true, fn: two((x, y, _r, o) => { const r = Math.hypot(x, y), t = Math.atan2(x, y); o[0] = Math.sin(t) * Math.cos(r); o[1] = Math.cos(t) * Math.sin(r); }) },
  ex: { label: 'Ex', params: {}, dims: 2, unweighted: true, fn: two((x, y, _r, o) => {
    const r = Math.hypot(x, y), t = Math.atan2(x, y);
    const p0 = Math.sin(t + r), p1 = Math.cos(t - r), a = p0 * p0 * p0, b = p1 * p1 * p1;
    o[0] = r * (a + b); o[1] = r * (a - b);
  }) },
  julia: { label: 'Julia', params: {}, dims: 2, unweighted: true, fn: two((x, y, rnd, o) => {
    const r = Math.sqrt(Math.hypot(x, y)), t = Math.atan2(x, y) / 2 + (rnd() < 0.5 ? 0 : PI);
    o[0] = r * Math.cos(t); o[1] = r * Math.sin(t);
  }) },
  bubble: { label: 'Bubble', params: {}, dims: 2, unweighted: true, fn: two((x, y, _r, o) => { const f = 4 / (x * x + y * y + 4); o[0] = f * x; o[1] = f * y; }) },
  fisheye: { label: 'Fisheye', params: {}, dims: 2, unweighted: true, fn: two((x, y, _r, o) => { const f = 2 / (Math.hypot(x, y) + 1); o[0] = f * y; o[1] = f * x; }) },

  // ---- Phase 52 — weighted inside, flam3 / JWildfire ----
  linear3D: { label: 'Linear 3-D', params: {}, dims: 3, unweighted: false,
    fn: (x, y, z, w, _P, _e, o) => { o[0] = w * x; o[1] = w * y; o[2] = w * z; } },
  // flatten writes nothing here: the transform zeroes z after its terms (JWildfire `pVarTP.z = 0`)
  flatten: { label: 'Flatten (z = 0)', params: {}, dims: 3, unweighted: false, fn: (_x, _y, _z, _w, _P, _e, o) => { o[0] = 0; o[1] = 0; o[2] = 0; } },
  splits: { label: 'Splits', params: { x: 0, y: 0 }, dims: 2, unweighted: false,
    fn: (x, y, _z, w, P, _e, o) => { o[0] = w * (x >= 0 ? x + P.x! : x - P.x!); o[1] = w * (y >= 0 ? y + P.y! : y - P.y!); o[2] = 0; } },
  spherical3D: { label: 'Spherical 3-D', params: {}, dims: 3, unweighted: false,
    fn: (x, y, z, w, _P, _e, o) => { const r = w / (x * x + y * y + z * z + 1e-6); o[0] = x * r; o[1] = y * r; o[2] = z * r; } },
  radial_blur: { label: 'Radial blur', params: { angle: 0 }, dims: 2, unweighted: false,
    precalc: (P) => { P.spinvar = Math.sin(P.angle! * PI / 2); P.zoomvar = Math.cos(P.angle! * PI / 2); },
    fn: (x, y, _z, w, P, env, o) => {
      const g = w * (env.rnd() + env.rnd() + env.rnd() + env.rnd() - 2);
      const ra = Math.hypot(x, y), a = Math.atan2(y, x) + P.spinvar! * g, rz = P.zoomvar! * g - 1;
      o[0] = ra * Math.cos(a) + rz * x; o[1] = ra * Math.sin(a) + rz * y; o[2] = 0;
    } },
  mobius: { label: 'Möbius', params: { re_a: 0, im_a: 0, re_b: 0, im_b: 0, re_c: 0, im_c: 0, re_d: 0, im_d: 0 }, dims: 2, unweighted: false,
    fn: (x, y, _z, w, P, _e, o) => {
      const reU = P.re_a! * x - P.im_a! * y + P.re_b!, imU = P.re_a! * y + P.im_a! * x + P.im_b!;
      const reV = P.re_c! * x - P.im_c! * y + P.re_d!, imV = P.re_c! * y + P.im_c! * x + P.im_d!;
      const r = w / (reV * reV + imV * imV);
      o[0] = r * (reU * reV + imU * imV); o[1] = r * (imU * reV - reU * imV); o[2] = 0;
    } },
  blur: { label: 'Blur', params: {}, dims: 2, unweighted: false, prePostSum: true,
    fn: (_x, _y, _z, w, _P, env, o) => { const a = env.rnd() * 2 * PI, r = w * env.rnd(); o[0] = r * Math.cos(a); o[1] = r * Math.sin(a); o[2] = 0; } },
  waves: { label: 'Waves', params: {}, dims: 2, unweighted: false,
    precalc: (P, xf) => { P.b = xf.b; P.e = xf.e; P.dx2 = 1 / (xf.c * xf.c + 1e-10); P.dy2 = 1 / (xf.f * xf.f + 1e-10); },
    fn: (x, y, _z, w, P, _e, o) => { o[0] = w * (x + P.b! * Math.sin(y * P.dx2!)); o[1] = w * (y + P.e! * Math.sin(x * P.dy2!)); o[2] = 0; } },
  blur3D: { label: 'Blur 3-D', params: {}, dims: 3, unweighted: false, prePostSum: true,
    fn: (_x, _y, _z, w, _P, env, o) => {
      const a = env.rnd() * 2 * PI, r = w * (env.rnd() + env.rnd() + env.rnd() + env.rnd() - 2), b = env.rnd() * PI;
      o[0] = r * Math.sin(b) * Math.cos(a); o[1] = r * Math.sin(b) * Math.sin(a); o[2] = r * Math.cos(b);
    } },
  curl3D: { label: 'Curl 3-D', params: { cx: 0, cy: 0.05, cz: 0.05 }, dims: 3, unweighted: false,
    precalc: (P) => { P.c2 = P.cx! * P.cx! + P.cy! * P.cy! + P.cz! * P.cz!; },
    fn: (x, y, z, w, P, _e, o) => {
      const r2 = x * x + y * y + z * z;
      const r = w / (r2 * P.c2! + 2 * P.cx! * x - 2 * P.cy! * y + 2 * P.cz! * z + 1);
      o[0] = r * (x + P.cx! * r2); o[1] = r * (y - P.cy! * r2); o[2] = r * (z + P.cz! * r2);
    } },
  julian: { label: 'JuliaN', params: { power: 1, dist: 1 }, dims: 2, unweighted: false,
    precalc: (P) => { P.rN = Math.abs(P.power!); P.cn = P.dist! / P.power! / 2; },
    fn: (x, y, _z, w, P, env, o) => {
      const t = Math.trunc(P.rN! * env.rnd()), a = (Math.atan2(y, x) + 2 * PI * t) / P.power!, r = w * Math.pow(x * x + y * y, P.cn!);
      o[0] = r * Math.cos(a); o[1] = r * Math.sin(a); o[2] = 0;
    } },
  // Fractorium's 3-D form (z: `w·(z + scalez·sin(r·freqz))`); flam3's 2-D one is the same with scalez = 0 and z dropped
  waves2: { label: 'Waves 2', params: { scalex: 0, scaley: 0, freqx: 0, freqy: 0, scalez: 0, freqz: 0 }, dims: 3, unweighted: false,
    fn: (x, y, z, w, P, _e, o) => {
      o[0] = w * (x + P.scalex! * Math.sin(y * P.freqx!)); o[1] = w * (y + P.scaley! * Math.sin(x * P.freqy!));
      o[2] = w * (z + P.scalez! * Math.sin(Math.hypot(x, y) * P.freqz!));
    } },
  hemisphere: { label: 'Hemisphere', params: {}, dims: 3, unweighted: false,
    fn: (x, y, _z, w, _P, _e, o) => { const r = w / Math.sqrt(x * x + y * y + 1); o[0] = x * r; o[1] = y * r; o[2] = r; } },
  popcorn: { label: 'Popcorn', params: {}, dims: 2, unweighted: false,
    precalc: (P, xf) => { P.c = xf.c; P.f = xf.f; },
    fn: (x, y, _z, w, P, _e, o) => { o[0] = w * (x + P.c! * Math.sin(Math.tan(3 * y))); o[1] = w * (y + P.f! * Math.sin(Math.tan(3 * x))); o[2] = 0; } },
  rectangles: { label: 'Rectangles', params: { x: 1, y: 1 }, dims: 2, unweighted: false,
    fn: (x, y, _z, w, P, _e, o) => {
      o[0] = w * (P.x === 0 ? x : (2 * Math.floor(x / P.x!) + 1) * P.x! - x);
      o[1] = w * (P.y === 0 ? y : (2 * Math.floor(y / P.y!) + 1) * P.y! - y); o[2] = 0;
    } },
  gaussian_blur: { label: 'Gaussian blur', params: {}, dims: 2, unweighted: false, prePostSum: true,
    fn: (_x, _y, _z, w, _P, env, o) => { const a = env.rnd() * 2 * PI, r = w * (env.rnd() + env.rnd() + env.rnd() + env.rnd() - 2); o[0] = r * Math.cos(a); o[1] = r * Math.sin(a); o[2] = 0; } },
  julia3D: { label: 'Julia 3-D', params: { power: 2 }, dims: 3, unweighted: false,
    precalc: (P) => { P.absPower = Math.abs(P.power!); P.cPower = (1 / P.power! - 1) * 0.5; },
    fn: (x, y, z, w, P, env, o) => {
      const zz = z / P.absPower!, r2d = x * x + y * y, r = w * Math.pow(Math.max(EPS, r2d + zz * zz), P.cPower!), r2 = r * Math.sqrt(r2d);
      const k = Math.trunc(env.rnd() * P.absPower!), a = (Math.atan2(y, x) + 2 * PI * k) / P.power!;
      o[0] = r2 * Math.cos(a); o[1] = r2 * Math.sin(a); o[2] = r * zz;
    } },
  pdj: { label: 'PDJ', params: { a: 0, b: 0, c: 0, d: 0 }, dims: 2, unweighted: false,
    fn: (x, y, _z, w, P, _e, o) => { o[0] = w * (Math.sin(P.a! * y) - Math.cos(P.b! * x)); o[1] = w * (Math.sin(P.c! * x) - Math.cos(P.d! * y)); o[2] = 0; } },
  fan2: { label: 'Fan 2', params: { x: 0, y: 0 }, dims: 2, unweighted: false,
    fn: (x, y, _z, w, P, _e, o) => {
      const dy = P.y!, dx = PI * (P.x! * P.x! + 1e-10), dx2 = 0.5 * dx;
      let a = Math.atan2(x, y);
      const r = w * Math.hypot(x, y), t = a + dy - dx * Math.trunc((a + dy) / dx);
      a = t > dx2 ? a - dx2 : a + dx2;
      o[0] = r * Math.sin(a); o[1] = r * Math.cos(a); o[2] = 0;
    } },
  sineblur: { label: 'Sine blur', params: { power: 1 }, dims: 2, unweighted: false, prePostSum: true,
    fn: (_x, _y, _z, w, P, env, o) => {
      const p = Math.max(0, P.power!), a = env.rnd() * 2 * PI, u = env.rnd();
      const r = w * (p === 1 ? Math.acos(u * 2 - 1) / PI : Math.acos(Math.exp(Math.log(Math.max(1e-300, u)) * p) * 2 - 1) / PI);
      o[0] = r * Math.cos(a); o[1] = r * Math.sin(a); o[2] = 0;
    } },
  curl: { label: 'Curl', params: { c1: 1, c2: 0 }, dims: 2, unweighted: false,
    fn: (x, y, _z, w, P, _e, o) => {
      const re = 1 + P.c1! * x + P.c2! * (x * x - y * y), im = P.c1! * y + 2 * P.c2! * x * y, r = w / (re * re + im * im);
      o[0] = (x * re + y * im) * r; o[1] = (y * re - x * im) * r; o[2] = 0;
    } },

  // ---- Phase 52 follow-up — thirty more, ported from flam3's variations.c (defaults: flam3's initialize_xforms) ----
  // flam3's helpers: sumsq = x²+y², sqrt = √sumsq, atan = atan2(x, y), atanyx = atan2(y, x), sina = x/√, cosa = y/√
  foci: { label: 'Foci', params: {}, dims: 2, unweighted: false,
    fn: (x, y, _z, w, _P, _e, o) => {
      const ex = Math.exp(x) * 0.5, enx = 0.25 / ex, t = w / Math.max(GUARD, ex + enx - Math.cos(y));   // cosh x − cos y: 0 only at the origin
      o[0] = t * (ex - enx); o[1] = t * Math.sin(y); o[2] = 0;
    } },
  cylinder: { label: 'Cylinder', params: {}, dims: 2, unweighted: false,
    fn: (x, y, _z, w, _P, _e, o) => { o[0] = w * Math.sin(x); o[1] = w * y; o[2] = 0; } },
  eyefish: { label: 'Eyefish', params: {}, dims: 2, unweighted: false,
    fn: (x, y, _z, w, _P, _e, o) => { const r = (w * 2) / (Math.hypot(x, y) + 1); o[0] = r * x; o[1] = r * y; o[2] = 0; } },
  bipolar: { label: 'Bipolar', params: { shift: 0 }, dims: 2, unweighted: false,
    fn: (x, y, _z, w, P, _e, o) => {
      const x2y2 = x * x + y * y, t = x2y2 + 1, x2 = 2 * x, ps = -(PI / 2) * P.shift!;
      let yy = 0.5 * Math.atan2(2 * y, x2y2 - 1) + ps;
      if (yy > PI / 2) yy = -PI / 2 + fmod(yy + PI / 2, PI);
      else if (yy < -PI / 2) yy = PI / 2 - fmod(PI / 2 - yy, PI);
      o[0] = w * 0.25 * (2 / PI) * Math.log((t + x2) / Math.max(GUARD, t - x2)); o[1] = w * (2 / PI) * yy; o[2] = 0;
    } },
  loonie: { label: 'Loonie', params: {}, dims: 2, unweighted: false,
    fn: (x, y, _z, w, _P, _e, o) => {
      const r2 = x * x + y * y, w2 = w * w;
      if (r2 < w2) { const r = w * Math.sqrt(w2 / Math.max(GUARD, r2) - 1); o[0] = r * x; o[1] = r * y; }
      else { o[0] = w * x; o[1] = w * y; }
      o[2] = 0;
    } },
  // Fractorium adds `log_base` (its `m_Denom = 0.5 / ln base`); at the default e it is flam3's natural log exactly.
  // ⚠️ Without it, the reader took `log_base` for a VARIATION weighted by the base's value (`t14-param-as-var.mts`).
  log: { label: 'Log', params: { base: Math.E }, dims: 2, unweighted: false,
    precalc: (P) => { P.denom = 0.5 / Math.log(P.base!); },
    fn: (x, y, _z, w, P, _e, o) => { o[0] = w * Math.log(Math.max(GUARD, x * x + y * y)) * P.denom!; o[1] = w * Math.atan2(y, x); o[2] = 0; } },
  elliptic: { label: 'Elliptic', params: {}, dims: 2, unweighted: false,
    fn: (x, y, _z, w, _P, _e, o) => {
      const tmp = x * x + y * y + 1, x2 = 2 * x, xmax = 0.5 * (Math.sqrt(tmp + x2) + Math.sqrt(tmp - x2));
      const a = x / xmax; let b = 1 - a * a, ssx = xmax - 1; const ww = w / (PI / 2);
      b = b < 0 ? 0 : Math.sqrt(b); ssx = ssx < 0 ? 0 : Math.sqrt(ssx);
      o[0] = ww * Math.atan2(a, b); o[1] = (y > 0 ? 1 : -1) * ww * Math.log(xmax + ssx); o[2] = 0;
    } },
  noise: { label: 'Noise', params: {}, dims: 2, unweighted: false,
    fn: (x, y, _z, w, _P, env, o) => { const a = env.rnd() * 2 * PI, r = w * env.rnd(); o[0] = x * r * Math.cos(a); o[1] = y * r * Math.sin(a); o[2] = 0; } },
  cross: { label: 'Cross', params: {}, dims: 2, unweighted: false,
    fn: (x, y, _z, w, _P, _e, o) => { const s = x * x - y * y, r = w * Math.sqrt(1 / (s * s + FE)); o[0] = x * r; o[1] = y * r; o[2] = 0; } },
  square: { label: 'Square', params: {}, dims: 2, unweighted: false,
    fn: (_x, _y, _z, w, _P, env, o) => { o[0] = w * (env.rnd() - 0.5); o[1] = w * (env.rnd() - 0.5); o[2] = 0; } },
  wedge: { label: 'Wedge', params: { angle: 0, hole: 0, count: 1, swirl: 0 }, dims: 2, unweighted: false,
    fn: (x, y, _z, w, P, _e, o) => {
      let r = Math.hypot(x, y), a = Math.atan2(y, x) + P.swirl! * r;
      const c = Math.floor((P.count! * a + PI) * (1 / PI) * 0.5), comp = 1 - P.angle! * P.count! * (1 / PI) * 0.5;
      a = a * comp + c * P.angle!;
      r = w * (r + P.hole!);
      o[0] = r * Math.cos(a); o[1] = r * Math.sin(a); o[2] = 0;
    } },
  butterfly: { label: 'Butterfly', params: {}, dims: 2, unweighted: false,
    fn: (x, y, _z, w, _P, _e, o) => {
      const wx = w * 1.3029400317411197908970256609023, y2 = y * 2;
      const r = wx * Math.sqrt(Math.abs(y * x) / (FE + x * x + y2 * y2));
      o[0] = r * x; o[1] = r * y2; o[2] = 0;
    } },
  scry: { label: 'Scry', params: {}, dims: 2, unweighted: false,
    fn: (x, y, _z, w, _P, _e, o) => {
      const t = x * x + y * y, r = 1 / (Math.max(GUARD, Math.sqrt(t)) * (t + 1 / (w + FE)));
      o[0] = x * r; o[1] = y * r; o[2] = 0;
    } },
  lazysusan: { label: 'Lazy Susan', params: { space: 0, twist: 0, spin: 0, x: 0, y: 0 }, dims: 2, unweighted: false,
    fn: (x0, y0, _z, w, P, _e, o) => {
      const x = x0 - P.x!, y = y0 + P.y!;
      let r = Math.hypot(x, y);
      if (r < w) {
        const a = Math.atan2(y, x) + P.spin! + P.twist! * (w - r);
        r = w * r;
        o[0] = r * Math.cos(a) + P.x!; o[1] = r * Math.sin(a) - P.y!;
      } else {
        r = w * (1 + P.space! / r);
        o[0] = r * x + P.x!; o[1] = r * y - P.y!;
      }
      o[2] = 0;
    } },
  ngon: { label: 'N-gon', params: { sides: 5, power: 3, circle: 1, corners: 2 }, dims: 2, unweighted: false,
    fn: (x, y, _z, w, P, _e, o) => {
      const rf = Math.pow(x * x + y * y, P.power! / 2), th = Math.atan2(y, x), b = 2 * PI / P.sides!;
      let phi = th - b * Math.floor(th / b);
      if (phi > b / 2) phi -= b;
      const amp = (P.corners! * (1 / (Math.cos(phi) + FE) - 1) + P.circle!) / (rf + FE);
      o[0] = w * x * amp; o[1] = w * y * amp; o[2] = 0;
    } },
  juliascope: { label: 'JuliaScope', params: { power: 1, dist: 1 }, dims: 2, unweighted: false,
    precalc: (P) => { P.rN = Math.abs(P.power!); P.cn = P.dist! / P.power! / 2; },
    fn: (x, y, _z, w, P, env, o) => {
      const t = Math.trunc(P.rN! * env.rnd()), ayx = Math.atan2(y, x);
      const a = (t & 1) === 0 ? (2 * PI * t + ayx) / P.power! : (2 * PI * t - ayx) / P.power!;
      const r = w * Math.pow(Math.max(GUARD, x * x + y * y), P.cn!);
      o[0] = r * Math.cos(a); o[1] = r * Math.sin(a); o[2] = 0;
    } },
  // `half_scale`: Fractorium writes its precalculated scale/2 into the file — accepted as a parameter so the reader does
  // not take it for a variation, and unused (the formula halves `scale` itself, as flam3's does)
  auger: { label: 'Auger', params: { freq: 1, weight: 0.5, sym: 0, scale: 1, half_scale: 0.5 }, dims: 2, unweighted: false,
    fn: (x, y, _z, w, P, _e, o) => {
      const s = Math.sin(P.freq! * x), t = Math.sin(P.freq! * y);
      const dy = y + P.weight! * (P.scale! * s / 2 + Math.abs(y) * s), dx = x + P.weight! * (P.scale! * t / 2 + Math.abs(x) * t);
      o[0] = w * (x + P.sym! * (dx - x)); o[1] = w * dy; o[2] = 0;
    } },
  polar2: { label: 'Polar 2', params: {}, dims: 2, unweighted: false,
    fn: (x, y, _z, w, _P, _e, o) => { const p = w / PI; o[0] = p * Math.atan2(x, y); o[1] = p / 2 * Math.log(Math.max(GUARD, x * x + y * y)); o[2] = 0; } },
  stripes: { label: 'Stripes', params: { space: 0, warp: 0 }, dims: 2, unweighted: false,
    fn: (x, y, _z, w, P, _e, o) => {
      const rx = Math.floor(x + 0.5), ox = x - rx;
      o[0] = w * (ox * (1 - P.space!) + rx); o[1] = w * (y + ox * ox * P.warp!); o[2] = 0;
    } },
  whorl: { label: 'Whorl', params: { inside: 0, outside: 0 }, dims: 2, unweighted: false,
    fn: (x, y, _z, w, P, _e, o) => {
      const r = Math.hypot(x, y), d = w - r === 0 ? GUARD : w - r;
      const a = Math.atan2(y, x) + (r < w ? P.inside! : P.outside!) / d;
      o[0] = w * r * Math.cos(a); o[1] = w * r * Math.sin(a); o[2] = 0;
    } },
  modulus: { label: 'Modulus', params: { x: 0, y: 0 }, dims: 2, unweighted: false,
    fn: (x, y, _z, w, P, _e, o) => {
      const mx = P.x!, my = P.y!, xr = 2 * mx, yr = 2 * my;
      o[0] = w * (x > mx ? -mx + fmod(x + mx, xr) : x < -mx ? mx - fmod(mx - x, xr) : x);
      o[1] = w * (y > my ? -my + fmod(y + my, yr) : y < -my ? my - fmod(my - y, yr) : y);
      o[2] = 0;
    } },
  cosh: { label: 'Cosh', params: {}, dims: 2, unweighted: false,
    fn: (x, y, _z, w, _P, _e, o) => { o[0] = w * Math.cosh(x) * Math.cos(y); o[1] = w * Math.sinh(x) * Math.sin(y); o[2] = 0; } },
  perspective: { label: 'Perspective', params: { angle: 0, dist: 0 }, dims: 2, unweighted: false,
    precalc: (P) => { const ang = P.angle! * PI / 2; P.vsin = Math.sin(ang); P.vfcos = P.dist! * Math.cos(ang); },
    fn: (x, y, _z, w, P, _e, o) => {
      const den = P.dist! - y * P.vsin!, t = 1 / (den === 0 ? GUARD : den);
      o[0] = w * P.dist! * x * t; o[1] = w * P.vfcos! * y * t; o[2] = 0;
    } },
  csch: { label: 'Csch', params: {}, dims: 2, unweighted: false,
    fn: (x, y, _z, w, _P, _e, o) => {
      const den = 2 / Math.max(GUARD, Math.cosh(2 * x) - Math.cos(2 * y));
      o[0] = w * den * Math.sinh(x) * Math.cos(y); o[1] = -w * den * Math.cosh(x) * Math.sin(y); o[2] = 0;
    } },
  bent: { label: 'Bent', params: {}, dims: 2, unweighted: false,
    fn: (x, y, _z, w, _P, _e, o) => { o[0] = w * (x < 0 ? x * 2 : x); o[1] = w * (y < 0 ? y / 2 : y); o[2] = 0; } },
  power: { label: 'Power', params: {}, dims: 2, unweighted: false,
    fn: (x, y, _z, w, _P, _e, o) => {
      const sq = Math.max(GUARD, Math.hypot(x, y)), sina = x / sq, cosa = y / sq, r = w * Math.pow(sq, sina);
      o[0] = r * cosa; o[1] = r * sina; o[2] = 0;
    } },
  curve: { label: 'Curve', params: { xamp: 0, yamp: 0, xlength: 1, ylength: 1 }, dims: 2, unweighted: false,
    fn: (x, y, _z, w, P, _e, o) => {
      const xl = Math.max(1e-20, P.xlength! * P.xlength!), yl = Math.max(1e-20, P.ylength! * P.ylength!);
      o[0] = w * (x + P.xamp! * Math.exp(-y * y / xl)); o[1] = w * (y + P.yamp! * Math.exp(-x * x / yl)); o[2] = 0;
    } },
  flux: { label: 'Flux', params: { spread: 0 }, dims: 2, unweighted: false,
    fn: (x, y, _z, w, P, _e, o) => {
      const xpw = x + w, xmw = x - w;
      const r = w * (2 + P.spread!) * Math.sqrt(Math.sqrt(y * y + xpw * xpw) / Math.max(GUARD, Math.sqrt(y * y + xmw * xmw)));
      const a = (Math.atan2(y, xmw) - Math.atan2(y, xpw)) * 0.5;
      o[0] = r * Math.cos(a); o[1] = r * Math.sin(a); o[2] = 0;
    } },
  rings2: { label: 'Rings 2', params: { val: 0 }, dims: 2, unweighted: false,
    fn: (x, y, _z, w, P, _e, o) => {
      const sq = Math.max(GUARD, Math.hypot(x, y)), dx = P.val! * P.val! + FE;
      const r = sq + -2 * dx * Math.trunc((sq + dx) / (2 * dx)) + sq * (1 - dx);
      o[0] = w * (x / sq) * r; o[1] = w * (y / sq) * r; o[2] = 0;
    } },
  edisc: { label: 'Elliptic Disc', params: {}, dims: 2, unweighted: false,
    fn: (x, y, _z, w, _P, _e, o) => {
      const tmp = x * x + y * y + 1, t2 = 2 * x, xmax = (Math.sqrt(tmp + t2) + Math.sqrt(tmp - t2)) * 0.5;
      const a1 = Math.log(xmax + Math.sqrt(Math.max(0, xmax - 1))), a2 = -Math.acos(Math.max(-1, Math.min(1, x / xmax)));
      const ww = w / 11.57034632;
      let snv = Math.sin(a1); const csv = Math.cos(a1);
      if (y > 0) snv = -snv;
      o[0] = ww * Math.cosh(a2) * csv; o[1] = ww * Math.sinh(a2) * snv; o[2] = 0;
    } },
};

export const VARIATION_NAMES: readonly Variation[] = Object.keys(VARIATION_DEFS) as Variation[];
/** Phase 48's 16 — the ones a Phase 48 genome (and the random-genome generator) draws from. */
export const ORIGINAL_VARIATIONS: readonly Variation[] = VARIATION_NAMES.slice(0, 16);
export const VARIATION_LABELS: Record<Variation, string> = Object.fromEntries(
  VARIATION_NAMES.map((n) => [n, VARIATION_DEFS[n].label])) as Record<Variation, string>;
/** Names in files that mean one of ours (Apophysis capitalisation). */
export const VARIATION_ALIASES: Record<string, Variation> = { Mobius: 'mobius', Spherical3D: 'spherical3D' };
/** Parameter-name aliases per variation (Apophysis `Mobius_Re_A` = flam3 `mobius_re_a`). */
export function normaliseParamName(v: Variation, p: string): string {
  return v === 'mobius' ? p.toLowerCase() : p;
}
