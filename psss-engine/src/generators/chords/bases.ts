/**
 * Phase 60 `60.A` — the bases (`60.D6`, plus the three flat ones of Phase 61 `61.D1`) as closed curves b(s),
 * s ∈ [0, 1) **by arc length**, so the dots are evenly spaced whatever the base. Pure; imports nothing but its
 * sibling (`config.ts`).
 *
 * One mechanism for the eight single curves: the circle and the polygon are EXACT (an angle / a perimeter walk); the
 * ellipse, the rose, the tennis-ball seam and the three of `61.D6` (lemniscate, astroid, superellipse) are sampled
 * once into an arc-length table (M samples) and read by interpolation — M is far finer than the dot spacing
 * (dots ≤ 1000), so the interpolation error stays orders of magnitude below the envelope checks' 1 % (`familycheck`
 * §A; the clause tolerances are the probe `p189`'s measured bounds). The LANTERN is not one curve: a stack of
 * `rings` latitude circles, each its own times-table with its own k offset (`60.D6`, probe `p110b`).
 *
 * ⚠️ The rose is the traversal parameterisation: θ over [0, 2π) with r = cos(pθ). For odd p the curve retraces its
 * petals (a property of r = cos(pθ), not a defect) — the dots are even along the TRAVERSAL, which is what the chord
 * construction reads.
 *
 * ⚠️ `60.D6` (probe): the Fibonacci-spiral base gave a shapeless tangle — it is NOT here and must never be added.
 */
import { normaliseChords, type ChordsConfig } from './config.ts';

/** Table resolution — the dot spacing is 1/dots (dots ≤ 1000); 4096 samples keep the interpolation error negligible. */
const M = 4096;

/** A base curve: the point at arc-length parameter s ∈ [0, 1) (s = 1 ≡ s = 0 — closed). */
export interface BaseCurve {
  at(s: number, o: { x: number; y: number; z: number }): void;
}

/** One lantern ring: a latitude circle on the unit sphere, with the figure's k offset for this ring (`p110b`: 0.25 per ring). */
export interface LanternRing {
  /** The ring's dot parameter (its own arc length — a circle, exact). */
  at(s: number, o: { x: number; y: number; z: number }): void;
  /** Circumference weight (∝ radius) — the ring's share of `dots`. */
  weight: number;
  /** The k offset added to the figure's k(t) on this ring. */
  kOffset: number;
}

const raw = (u: number, c: ChordsConfig, o: { x: number; y: number; z: number }): void => {
  const th = 2 * Math.PI * u;
  switch (c.base) {
    case 'ellipse':
      o.x = Math.cos(th); o.y = c.aspect * Math.sin(th); o.z = 0;
      return;
    case 'rose': {
      const r = Math.cos(c.petals * th);
      o.x = r * Math.cos(th); o.y = r * Math.sin(th); o.z = 0;
      return;
    }
    case 'seam': {
      const lat = c.seamAmp * Math.sin(th * c.lobes);
      const cl = Math.cos(lat);
      o.x = cl * Math.cos(th); o.y = cl * Math.sin(th); o.z = Math.sin(lat);
      return;
    }
    case 'lemniscate': {
      // Bernoulli's ∞ (`61.D6`): x = cos θ/(1+sin²θ), y = sin θ·cos θ/(1+sin²θ) — two loops, one closed traversal.
      const s2 = Math.sin(th) * Math.sin(th);
      o.x = Math.cos(th) / (1 + s2); o.y = Math.sin(th) * Math.cos(th) / (1 + s2); o.z = 0;
      return;
    }
    case 'astroid': {
      // The 4-cusped hypocycloid (`61.D6`): x = cos³θ, y = sin³θ — cusps on the axes, "cusp up" like the polygon's
      // "corner up" (owner 2026-12-21, `61.D5`; the probe's 45° alternative reads like a rounded rectangle).
      const cs = Math.cos(th), sn = Math.sin(th);
      o.x = cs * cs * cs; o.y = sn * sn * sn; o.z = 0;
      return;
    }
    case 'superellipse': {
      // |x|^n + |y|^n = 1 (`61.D6`): the sign-preserving power form; n = 2 IS the circle (the identity clause,
      // `familycheck` §A10), n → 8 approaches the rounded rectangle.
      const e = 2 / c.squarish, cs = Math.cos(th), sn = Math.sin(th);
      o.x = Math.sign(cs) * Math.abs(cs) ** e; o.y = Math.sign(sn) * Math.abs(sn) ** e; o.z = 0;
      return;
    }
    default:
      o.x = Math.cos(th); o.y = Math.sin(th); o.z = 0;
  }
};

/** The arc-length table over the raw curve (ellipse, rose, seam): cumulative chord lengths of M uniform samples. */
function tableCurve(c: ChordsConfig): BaseCurve {
  const px = new Float64Array(M + 1), py = new Float64Array(M + 1), pz = new Float64Array(M + 1);
  const cum = new Float64Array(M + 1);
  const o = { x: 0, y: 0, z: 0 };
  let total = 0;
  raw(0, c, o); px[0] = o.x; py[0] = o.y; pz[0] = o.z;
  for (let j = 1; j <= M; j++) {
    raw(j / M, c, o);
    px[j] = o.x; py[j] = o.y; pz[j] = o.z;
    const dx = o.x - px[j - 1]!, dy = o.y - py[j - 1]!, dz = o.z - pz[j - 1]!;
    total += Math.sqrt(dx * dx + dy * dy + dz * dz);
    cum[j] = total;
  }
  return {
    at(s: number, out: { x: number; y: number; z: number }): void {
      // Binary search the cumulative table, then interpolate within the sample interval.
      const target = (s - Math.floor(s)) * total;
      let lo = 0, hi = M;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (cum[mid]! < target) lo = mid + 1; else hi = mid; }
      const j = Math.max(0, lo - 1);
      const span = cum[j + 1]! - cum[j]!;
      const t = span > 0 ? (target - cum[j]!) / span : 0;
      out.x = px[j]! + (px[j + 1]! - px[j]!) * t;
      out.y = py[j]! + (py[j + 1]! - py[j]!) * t;
      out.z = pz[j]! + (pz[j + 1]! - pz[j]!) * t;
    },
  };
}

/** The polygon: dots evenly along the perimeter, corners EXACT (a piecewise-linear walk, no table). */
function polygonCurve(c: ChordsConfig): BaseCurve {
  const n = c.sides;
  const vx = new Float64Array(n), vy = new Float64Array(n), side = new Float64Array(n);
  for (let j = 0; j < n; j++) {
    const th = 2 * Math.PI * j / n - Math.PI / 2;   // a corner up, like every polygon the eye knows
    vx[j] = Math.cos(th); vy[j] = Math.sin(th);
  }
  let total = 0;
  for (let j = 0; j < n; j++) {
    const k = (j + 1) % n;
    const dx = vx[k]! - vx[j]!, dy = vy[k]! - vy[j]!;
    side[j] = Math.sqrt(dx * dx + dy * dy);
    total += side[j]!;
  }
  return {
    at(s: number, out: { x: number; y: number; z: number }): void {
      let d = (s - Math.floor(s)) * total;
      for (let j = 0; j < n; j++) {
        if (d <= side[j]! || j === n - 1) {
          const t = side[j]! > 0 ? d / side[j]! : 0;
          const k = (j + 1) % n;
          out.x = vx[j]! + (vx[k]! - vx[j]!) * t;
          out.y = vy[j]! + (vy[k]! - vy[j]!) * t;
          out.z = 0;
          return;
        }
        d -= side[j]!;
      }
    },
  };
}

/** The circle: exact (an angle is arc length on a unit circle). */
const circleCurve: BaseCurve = {
  at(s: number, out: { x: number; y: number; z: number }): void {
    const th = 2 * Math.PI * (s - Math.floor(s));
    out.x = Math.cos(th); out.y = Math.sin(th); out.z = 0;
  },
};

/** The single-curve base for `cfg` (any base but `lantern`). Rebuild only when the SHAPE changes (the caller caches). */
export function baseCurve(cfgIn: ChordsConfig | null | undefined): BaseCurve {
  const c = normaliseChords(cfgIn);
  if (c.base === 'circle') return circleCurve;
  if (c.base === 'polygon') return polygonCurve(c);
  return tableCurve(c);
}

/**
 * The lantern (`p110b`): `rings` latitude circles stacked from −1.1 to +1.1 rad (the probe's span), each its own
 * times-table with k offset 0.25·ring. Ring dots are split from `dots` by circumference (∝ radius), at least 3 a ring.
 */
export function lanternRings(cfgIn: ChordsConfig | null | undefined): LanternRing[] {
  const c = normaliseChords(cfgIn);
  const n = c.rings;
  const rings: LanternRing[] = [];
  for (let r = 0; r < n; r++) {
    const lat = n === 1 ? 0 : -1.1 + (2.2 * r) / (n - 1);   // the probe's span, `p110b`
    const cl = Math.cos(lat), sl = Math.sin(lat);
    rings.push({
      weight: cl,
      kOffset: 0.25 * r,
      at(s: number, out: { x: number; y: number; z: number }): void {
        const th = 2 * Math.PI * (s - Math.floor(s));
        out.x = cl * Math.cos(th); out.y = cl * Math.sin(th); out.z = sl;
      },
    });
  }
  return rings;
}

/** The lantern's per-ring dot counts: `dots` split by circumference (∝ radius), at least 3 a ring, the sum exact. */
export function lanternRingDots(cfgIn: ChordsConfig | null | undefined): number[] {
  const c = normaliseChords(cfgIn);
  const rings = lanternRings(c);
  const counts: number[] = rings.map(() => 3);
  let wSum = 0;
  for (const r of rings) wSum += r.weight;
  if (wSum <= 0) return counts.map(() => Math.max(3, Math.floor(c.dots / rings.length)));
  let used = 3 * rings.length;
  const share = rings.map((r) => (c.dots - used >= 0 ? Math.floor(((c.dots - used) * r.weight) / wSum) : 0));
  // Distribute the remainder by largest share first (deterministic: ring order).
  let rest = c.dots - (used + share.reduce((a, b) => a + b, 0));
  const order = rings.map((_, i) => i).sort((a, b) => rings[b]!.weight - rings[a]!.weight || a - b);
  for (const i of order) { if (rest <= 0) break; share[i]!++; rest--; }
  for (let i = 0; i < rings.length; i++) counts[i] = 3 + Math.max(0, share[i]!);
  return counts;
}