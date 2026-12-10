/**
 * Phase 58 `58.I` — the field-line figure's FIELDS and LINES: the sources of each kind at a time `t`, the field they make,
 * and the lines traced through it. Pure; imports nothing but its sibling `config.ts`.
 *
 * - **Dipoles**: `B = (3(m·r̂)r̂ − m)/|r|³` (J. D. Jackson, *Classical Electrodynamics*, §5.6) — divergence-free, so every
 *   line closes from pole to pole: loops and petals.
 * - **Charges**: `E = Σ q r̂/|r|²` — lines run from the positive charges to the negative ones (fans that reconnect as the
 *   charges move).
 * - **Corona**: many small dipoles on a sphere just below the visible surface — short arching loops like the solar corona
 *   (the potential-field source-surface look).
 * - **Formula**: named analytic fields (backlog idea 29): a saddle, a vortex pair, a limit cycle — 3-D extensions chosen so
 *   the lines stay bounded.
 *
 * Every line starts at a seed spread evenly (a Fibonacci sphere) around its source and is integrated with RK4 along the
 * NORMALISED field (constant arc-length steps); it stops inside another source's sphere, outside the bound, or at its
 * length. ⚠️ Singularity guard: the field is never evaluated at `|r| → 0` — a line ends at a source's radius.
 */
import type { FieldLinesConfig } from './config.ts';

export interface Source { x: number; y: number; z: number; mx: number; my: number; mz: number; q: number }

const TAU = Math.PI * 2;
/** The radius a line starts at and ends inside, around a source (figure units: the figure spans about ±1). */
export const SOURCE_RADIUS = 0.07;
/** Lines leaving this radius are ended (they would run to infinity). */
export const BOUND = 1.8;

/** The sources of a configuration at time `t` (seconds). */
export function sourcesAt(cfg: FieldLinesConfig, t: number): Source[] {
  const ph = TAU * cfg.motionRate * t;
  const precess = cfg.motion === 'precess' ? ph : 0;
  const orbit = cfg.motion === 'orbit' ? ph : 0;
  const breathe = cfg.motion === 'breathe' ? 0.5 + 0.5 * Math.cos(ph) : 1;
  const out: Source[] = [];
  if (cfg.kind === 'dipoles') {
    const n = cfg.count;
    for (let i = 0; i < n; i++) {
      const a = (TAU * i) / n + orbit;
      const r = n === 1 ? 0 : 0.42 * (0.85 + 0.15 * breathe);
      const tilt = 0.5 + 0.25 * i;
      // the moment: tilted from z, turning about z (precess), alternating in sign for an even count (closed pairs)
      const s = n > 1 && i % 2 === 1 ? -1 : 1;
      const mx = Math.sin(tilt) * Math.cos(precess + a), my = Math.sin(tilt) * Math.sin(precess + a), mz = Math.cos(tilt);
      out.push({ x: r * Math.cos(a), y: r * Math.sin(a), z: 0, mx: s * mx, my: s * my, mz: s * mz, q: 0 });
    }
  } else if (cfg.kind === 'charges') {
    const n = cfg.count;
    for (let i = 0; i < n; i++) {
      const a = (TAU * i) / n + orbit;
      const r = 0.5 * (0.8 + 0.2 * breathe);
      const z = 0.25 * Math.sin((TAU * i) / n * 2 + precess);
      out.push({ x: r * Math.cos(a), y: r * Math.sin(a), z, mx: 0, my: 0, mz: 0, q: i % 2 === 0 ? 1 : -1 });
    }
  } else if (cfg.kind === 'corona') {
    const n = cfg.count;
    const R = 0.62;
    for (let i = 0; i < n; i++) {
      // a Fibonacci sphere of footpoints, turning with the motion
      const y = 1 - (2 * (i + 0.5)) / n, rr = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.399963229728653 + orbit + precess;
      const px = rr * Math.cos(a), pz = rr * Math.sin(a);
      // the moment: tangential with a little radial part, so the loops arch off the surface
      const tx = -Math.sin(a), tz = Math.cos(a);
      const k = 0.35 * breathe;
      out.push({ x: R * px, y: R * y, z: R * pz, mx: tx + k * px, my: k * y, mz: tz + k * pz, q: 0 });
    }
  }
  return out;
}

/** The field at a point (unnormalised), written into `o`. Formula fields read `t` and `cfg` directly. */
export function fieldAt(cfg: FieldLinesConfig, src: Source[], x: number, y: number, z: number, t: number, o: Float64Array): void {
  let bx = 0, by = 0, bz = 0;
  if (cfg.kind === 'formula') {
    const ph = TAU * cfg.motionRate * t * (cfg.motion === 'still' ? 0 : 1);
    if (cfg.formula === 'saddle') {
      const c = Math.cos(ph), s = Math.sin(ph);
      // stretch along the axis û = (c, s), squeeze along ŵ = (−s, c): v = u·û − w·ŵ, the axis turning with the motion
      const u = c * x + s * y, w = -s * x + c * y;
      bx = c * u + s * w; by = s * u - c * w; bz = -0.4 * z;
    } else if (cfg.formula === 'vortexPair') {
      const d = 0.4 * (cfg.motion === 'breathe' ? 0.8 + 0.2 * Math.cos(ph) : 1);
      for (const [cx, sgn] of [[-d, 1], [d, -1]] as const) {
        const dx = x - cx, r2 = dx * dx + y * y + 0.02;
        bx += sgn * -y / r2; by += sgn * dx / r2;
      }
      bz = -0.3 * z;
    } else {   // limit cycle: the Hopf normal form in the plane, a slow pull to z = 0, the cycle turning about x
      const r2 = x * x + y * y, mu = 0.36;
      bx = (mu - r2) * x - y; by = (mu - r2) * y + x; bz = -0.5 * z + 0.2 * Math.sin(ph) * y;
    }
  } else {
    for (const s of src) {
      const dx = x - s.x, dy = y - s.y, dz = z - s.z;
      const r2 = Math.max(dx * dx + dy * dy + dz * dz, SOURCE_RADIUS * SOURCE_RADIUS * 0.25);
      const r = Math.sqrt(r2);
      if (s.q !== 0) {
        const f = s.q / (r2 * r);
        bx += f * dx; by += f * dy; bz += f * dz;
      } else {
        const ir = 1 / r, nx = dx * ir, ny = dy * ir, nz = dz * ir;
        const mdn = s.mx * nx + s.my * ny + s.mz * nz, f = 1 / (r2 * r);
        bx += f * (3 * mdn * nx - s.mx); by += f * (3 * mdn * ny - s.my); bz += f * (3 * mdn * nz - s.mz);
      }
    }
  }
  o[0] = bx; o[1] = by; o[2] = bz;
}

/** One traced line: its points (x, y, z interleaved) and the field magnitude at each, and the source it left. */
export interface Line { pts: number[]; mag: number[]; source: number }

/**
 * Seeds evenly on a sphere of radius `r` about (cx, cy, cz) — a Fibonacci sphere — or, with an `axis`, on the polar CAP
 * around it (|cos θ| ≥ `capCos`): a dipole's lines from near its pole are its large loops (`r = L·sin²θ`), the ones from
 * its equator tiny ones, so a dipole seeds its north cap.
 */
function seeds(cx: number, cy: number, cz: number, r: number, n: number, axis?: [number, number, number], capCos = 0.55): [number, number, number][] {
  const out: [number, number, number][] = [];
  // an orthonormal frame about the axis (z when none)
  let [ax, ay, az] = axis ?? [0, 1, 0];
  const al = Math.hypot(ax, ay, az) || 1; ax /= al; ay /= al; az /= al;
  const [ux, uy, uz] = Math.abs(ax) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  let e1x = ay * uz - az * uy, e1y = az * ux - ax * uz, e1z = ax * uy - ay * ux;
  const e1l = Math.hypot(e1x, e1y, e1z) || 1; e1x /= e1l; e1y /= e1l; e1z /= e1l;
  const e2x = ay * e1z - az * e1y, e2y = az * e1x - ax * e1z, e2z = ax * e1y - ay * e1x;
  for (let i = 0; i < n; i++) {
    const c = axis ? 1 - (1 - capCos) * (i + 0.5) / n : 1 - (2 * (i + 0.5)) / n;
    const rr = Math.sqrt(Math.max(0, 1 - c * c)), a = i * 2.399963229728653;
    const p1 = rr * Math.cos(a), p2 = rr * Math.sin(a);
    out.push([cx + r * (c * ax + p1 * e1x + p2 * e2x), cy + r * (c * ay + p1 * e1y + p2 * e2y), cz + r * (c * az + p1 * e1z + p2 * e2z)]);
  }
  return out;
}

/** Every line's start, in a fixed order — the slicing (`figure.ts`) traces a range of them per frame. */
export interface Start { p: [number, number, number]; source: number; dir: 1 | -1 }
export function lineStarts(cfg: FieldLinesConfig, src: Source[]): Start[] {
  const starts: Start[] = [];
  if (cfg.kind === 'formula') {
    for (const p of seeds(0, 0, 0, 0.85, cfg.lines * 8)) starts.push({ p, source: 0, dir: 1 });
  } else {
    src.forEach((s, i) => {
      if (s.q < 0) return;   // charges: lines leave the positive ones and end on the negative
      // dipoles AND the corona's small poles seed their polar cap (the large loops / the arches)
      const axis: [number, number, number] | undefined = cfg.kind === 'dipoles' || cfg.kind === 'corona' ? [s.mx, s.my, s.mz] : undefined;
      for (const p of seeds(s.x, s.y, s.z, SOURCE_RADIUS * 1.05, cfg.lines, axis)) starts.push({ p, source: i, dir: 1 });
    });
  }
  return starts;
}

/**
 * Trace every line of a configuration at time `t`. `step` is the arc-length step (figure units). Returns the lines and
 * the number of field evaluations (the cost the probe measured: 0.2–1.6 M per pose).
 */
export function traceLines(cfg: FieldLinesConfig, t: number, step = 0.02, from = 0, to = Infinity): { lines: Line[]; evals: number; total: number } {
  const src = sourcesAt(cfg, t);
  const all = lineStarts(cfg, src);
  const starts = all.slice(from, Math.min(to, all.length));
  const maxSteps = Math.round(cfg.length / step);
  const o = new Float64Array(3);
  let evals = 0;
  const dirAt = (x: number, y: number, z: number, out: [number, number, number]): number => {
    fieldAt(cfg, src, x, y, z, t, o); evals++;
    const m = Math.hypot(o[0]!, o[1]!, o[2]!);
    if (!(m > 1e-12)) { out[0] = out[1] = out[2] = 0; return 0; }
    out[0] = o[0]! / m; out[1] = o[1]! / m; out[2] = o[2]! / m;
    return m;
  };
  const k1: [number, number, number] = [0, 0, 0], k2: [number, number, number] = [0, 0, 0];
  const k3: [number, number, number] = [0, 0, 0], k4: [number, number, number] = [0, 0, 0];
  const lines: Line[] = [];
  for (const st of starts) {
    let [x, y, z] = st.p;
    const pts = [x, y, z], mag: number[] = [];
    const h = step * st.dir;
    for (let k = 0; k < maxSteps; k++) {
      const m = dirAt(x, y, z, k1);
      if (k === 0) mag.push(m);
      if (m === 0) break;
      dirAt(x + 0.5 * h * k1[0], y + 0.5 * h * k1[1], z + 0.5 * h * k1[2], k2);
      dirAt(x + 0.5 * h * k2[0], y + 0.5 * h * k2[1], z + 0.5 * h * k2[2], k3);
      dirAt(x + h * k3[0], y + h * k3[1], z + h * k3[2], k4);
      x += (h / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]);
      y += (h / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]);
      z += (h / 6) * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2]);
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) break;
      if (x * x + y * y + z * z > BOUND * BOUND) break;
      pts.push(x, y, z); mag.push(m);
      // ended inside another source (a sink, or the other pole of a dipole pair)
      let inside = false;
      for (let j = 0; j < src.length; j++) {
        if (j === st.source && k < 8) continue;
        const s = src[j]!;
        if ((x - s.x) ** 2 + (y - s.y) ** 2 + (z - s.z) ** 2 < SOURCE_RADIUS * SOURCE_RADIUS) { inside = true; break; }
      }
      if (inside) break;
    }
    // ⚠️ EVERY seed yields a line, however short (one start point at least): the particle budget is shared per SEED
    // (`layLines`), so a line that ends early must keep its slot — dropping it would move every later particle onto
    // another line between two poses.
    if (pts.length === 3) pts.push(x, y, z);
    lines.push({ pts, mag: mag.length ? mag : [0], source: st.source });
  }
  return { lines, evals, total: all.length };
}
