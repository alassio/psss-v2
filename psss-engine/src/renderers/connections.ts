/**
 * @file v8 Phase 50 — **Connections: the links between the strands of a figure** (pure arithmetic + the fade table).
 *
 * A link joins two NODE particles (every n-th particle, `50.D12`) that are close in MODEL space (`50.D13`) but far apart
 * ALONG the figure (`50.D15`), so the web spans the figure's strands rather than retracing them. This file decides which
 * links exist, how opaque each is and how it fades; `connection-renderer.ts` draws them and `main.ts` owns the clock.
 *
 * ⚠️⚠️ **DISTANCES ARE MODEL SPACE, NEVER SCREEN.** The generator snapshots the nodes at its last model-space point
 * (`GeneratorState.connectionNodes`, beside the crystal `modelPos` snapshot), so a rotation never changes a link — only
 * the figure's own motion does. `GeneratorState.positions` are SCREEN coordinates (rules §2); measuring a link there is
 * the screen-space web the probes rejected (`50.D1`: 28–66 % of its lines change per frame while the figure turns).
 *
 * ⚠️ **NO PER-FRAME ALLOCATION (invariant 8).** Every buffer grows to its high-water mark and is reused: the node
 * coordinate arrays, the visiting order, the per-node shortest lists, the proposal keys, the two fade tables and the
 * link output.
 *
 * ⚠️ **No runtime imports** (no `enum`, no parameter properties), so `connectioncheck` loads this file under bare Node
 * with real generator figures. (`50.D20` named the crystal spatial hash; measured, it saved nothing at a web's reach —
 * see Stage 1.)
 *
 * ## The selection, and why it is two-stage
 * Each node proposes its `maxLinks` shortest admissible neighbours (within the reach, outside its own strand). The
 * proposals are ordered by length with a counting sort over `LENGTH_BINS` bins and accepted greedily while both
 * endpoints have room. So no node exceeds the cap and the kept links are the shortest
 * (`50.D16`); a pair proposed by both of its nodes is accepted once (the fade table's frame stamp).
 *
 * ## The fade table (`50.D18`)
 * Two fixed-size open-addressing tables keyed by the node pair, swapped every frame: this frame's links are carried
 * from the old table into the new one with their fade raised by `dt / Fade Time`, then the old table's unvisited links
 * are carried with their fade lowered by the same step and dropped at 0. Rebuilding into the other table each frame
 * means no tombstones and no deletion; a table that is full drops the link still fading out (it pops — the table
 * never grows past its capacity, `connectioncheck` §E).
 */

export type ConnectionsColour = 'particles' | 'palette' | 'single';

export interface ConnectionsConfig {
  enabled: boolean;
  /** How many particles act as nodes (every n-th particle, `n = ⌈count / nodes⌉`). */
  nodes: number;
  /** The longest link, as a fraction of the figure's model half-extent. */
  reach: number;
  /** How far the reach swells and settles (± fraction). 0 is exact. */
  reachDepth: number;
  /** The breathing period, in seconds. */
  reachRate: number;
  /** Pairs closer than this along the figure, in percent of the particle count, are never linked. */
  skip: number;
  /** The cap on each node's links; the shortest are kept. */
  maxLinks: number;
  opacity: number;
  /** How fast a link fades with its length: `(1 − d/reach)^falloff`. */
  falloff: number;
  /** Seconds a link takes to grow in or dissolve. 0 = links pop. */
  fade: number;
  /** Screen pixels. */
  width: number;
  colour: ConnectionsColour;
  /** The Single colour, 0–1 per channel. */
  rgb: [number, number, number];
}

/** ⚠️ Every `?? default` in `main.ts` and every Mixer identity reads THIS object — never a second literal. */
export const CONNECTIONS_DEFAULTS: Readonly<ConnectionsConfig> = Object.freeze({
  enabled: false,
  nodes: 320,
  reach: 0.45,
  reachDepth: 0,
  reachRate: 30,
  skip: 2.5,
  maxLinks: 6,
  opacity: 0.7,
  falloff: 2,
  fade: 0.3,
  width: 1,
  colour: 'particles' as ConnectionsColour,
  rgb: Object.freeze([0.55, 0.8, 1]) as unknown as [number, number, number],
});

/** The slider ranges — one owner for the UI, the resolver's clamps and the checker. */
export const CONNECTIONS_RANGES = {
  // ⚠️ 512, not the spec's 1 000 (`50.4a`, the cap its budget provides for): the selection is an exhaustive pair scan,
  // measured 1.45 ms/frame at 500 nodes × 12 links, reach 0.45 (the budget is 1.5 ms) and 3.3 ms at reach 1.
  nodes: [32, 512],
  // ⚠️ Every range is a whole number of the UI's power-of-two steps (rules §8 *Sliders*: Chromium refuses an overshooting
  // stop) — hence 1/16 rather than the spec's 0.05, and 0.5 rather than 0.4 for the breathing.
  reach: [0.0625, 1],
  reachDepth: [0, 0.5],
  reachRate: [2, 120],
  skip: [0, 20],
  maxLinks: [1, 12],
  opacity: [0, 1],
  falloff: [0.5, 4],
  fade: [0, 2],
  width: [0.5, 4],
} as const;

export const CONNECTIONS_COLOURS: readonly ConnectionsColour[] = ['particles', 'palette', 'single'];

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
const num = (v: unknown, d: number, r: readonly [number, number]): number =>
  (typeof v === 'number' && Number.isFinite(v) ? clamp(v, r[0], r[1]) : d);

/** The overlay keys, read as `?? default` and clamped — the ONE reader (`main.ts` calls it from both apply paths). */
export interface ConnectionsOverlayKeys {
  connectionsEnabled?: boolean;
  connectionsNodes?: number;
  connectionsReach?: number;
  connectionsReachDepth?: number;
  connectionsReachRate?: number;
  connectionsSkip?: number;
  connectionsMaxLinks?: number;
  connectionsOpacity?: number;
  connectionsFalloff?: number;
  connectionsFade?: number;
  connectionsWidth?: number;
  connectionsColour?: ConnectionsColour;
  connectionsRGB?: [number, number, number];
}

export function connectionsOf(ov: ConnectionsOverlayKeys | undefined): ConnectionsConfig {
  const D = CONNECTIONS_DEFAULTS, R = CONNECTIONS_RANGES;
  const rgb = ov?.connectionsRGB;
  const okRgb = Array.isArray(rgb) && rgb.length === 3 && rgb.every((c) => typeof c === 'number' && Number.isFinite(c));
  return {
    enabled: ov?.connectionsEnabled === true,
    nodes: Math.round(num(ov?.connectionsNodes, D.nodes, R.nodes)),
    reach: num(ov?.connectionsReach, D.reach, R.reach),
    reachDepth: num(ov?.connectionsReachDepth, D.reachDepth, R.reachDepth),
    reachRate: num(ov?.connectionsReachRate, D.reachRate, R.reachRate),
    skip: num(ov?.connectionsSkip, D.skip, R.skip),
    maxLinks: Math.round(num(ov?.connectionsMaxLinks, D.maxLinks, R.maxLinks)),
    opacity: num(ov?.connectionsOpacity, D.opacity, R.opacity),
    falloff: num(ov?.connectionsFalloff, D.falloff, R.falloff),
    fade: num(ov?.connectionsFade, D.fade, R.fade),
    width: num(ov?.connectionsWidth, D.width, R.width),
    colour: CONNECTIONS_COLOURS.includes(ov?.connectionsColour as ConnectionsColour) ? ov!.connectionsColour! : D.colour,
    rgb: okRgb ? [clamp(rgb![0], 0, 1), clamp(rgb![1], 0, 1), clamp(rgb![2], 0, 1)] : [D.rgb[0], D.rgb[1], D.rgb[2]],
  };
}

/**
 * The export: only the keys that differ from their default (value-gated, `50.6`), so no preset gains a key it did not
 * author and the library's exports stay byte-identical with Connections off.
 */
export function connectionsExport(c: ConnectionsConfig): ConnectionsOverlayKeys {
  const D = CONNECTIONS_DEFAULTS;
  const out: ConnectionsOverlayKeys = {};
  if (c.enabled) out.connectionsEnabled = true;
  if (c.nodes !== D.nodes) out.connectionsNodes = c.nodes;
  if (c.reach !== D.reach) out.connectionsReach = c.reach;
  if (c.reachDepth !== D.reachDepth) out.connectionsReachDepth = c.reachDepth;
  if (c.reachRate !== D.reachRate) out.connectionsReachRate = c.reachRate;
  if (c.skip !== D.skip) out.connectionsSkip = c.skip;
  if (c.maxLinks !== D.maxLinks) out.connectionsMaxLinks = c.maxLinks;
  if (c.opacity !== D.opacity) out.connectionsOpacity = c.opacity;
  if (c.falloff !== D.falloff) out.connectionsFalloff = c.falloff;
  if (c.fade !== D.fade) out.connectionsFade = c.fade;
  if (c.width !== D.width) out.connectionsWidth = c.width;
  if (c.colour !== D.colour) out.connectionsColour = c.colour;
  if (c.rgb[0] !== D.rgb[0] || c.rgb[1] !== D.rgb[1] || c.rgb[2] !== D.rgb[2]) out.connectionsRGB = [c.rgb[0], c.rgb[1], c.rgb[2]];
  return out;
}

/** `n = ⌈count / nodes⌉` (`50.D12`): the node set is the same particles from frame to frame. */
export function nodeStride(count: number, nodes: number): number {
  if (count <= 0) return 1;
  return Math.max(1, Math.ceil(count / Math.max(1, nodes)));
}

/** The node count a stride gives over `count` particles: indices `0, n, 2n, … < count`. */
export function nodeCount(count: number, stride: number): number {
  return count <= 0 ? 0 : Math.ceil(count / stride);
}

/** The reach this instant, as a fraction of the half-extent (`50.D14`; the breathing at depth 0 is exact). */
export function reachAt(c: Pick<ConnectionsConfig, 'reach' | 'reachDepth' | 'reachRate'>, tSec: number): number {
  if (c.reachDepth === 0) return c.reach;
  return Math.max(0.02, c.reach + c.reachDepth * Math.sin((2 * Math.PI * tSec) / Math.max(1e-3, c.reachRate)));
}

/**
 * The index gap between two particles along the figure (`50.D15`): cyclic on a closed figure (the seam is not a gap),
 * linear on an open one (a strand, a curve, a limit set, a flame — whose two ends are genuinely apart).
 */
export function strandGap(a: number, b: number, count: number, cyclic: boolean): number {
  const g = a > b ? a - b : b - a;
  return cyclic ? Math.min(g, count - g) : g;
}

/** `50.D17` without the fade: `Opacity · (1 − d/reach)^Falloff`, 0 at and beyond the reach. */
export function linkWeight(d: number, reach: number, falloff: number): number {
  if (!(reach > 0) || d >= reach) return 0;
  return Math.pow(1 - d / reach, falloff);
}

/** What `update()` needs from the figure this frame. */
export interface ConnectionFrame {
  /** Model-space node positions, xyz interleaved, `[0, nodeCount)` valid (the generator's snapshot). */
  nodes: Float32Array;
  nodeCount: number;
  /** Particle index of node k = `k · stride`. */
  stride: number;
  /** The wave particle count the stride divides — the modulus of the cyclic gap. */
  waveCount: number;
  /** The figure's model half-extent: Reach is a fraction of it. */
  halfExtent: number;
  /** Closed figure ⇒ the gap is cyclic. */
  cyclic: boolean;
}

const EMPTY = -1;

/** Length bins of Stage 2's counting sort: the acceptance order is shortest-first to within 1/LENGTH_BINS of the reach. */
export const LENGTH_BINS = 4096;

/** Packs node `a < b` into one integer key (nodes ≤ 1000 < 2¹⁶). */
const pairKey = (a: number, b: number): number => a * 65536 + b;

function hashOf(key: number, mask: number): number {
  // Knuth multiplicative hash over the 32-bit key.
  return (Math.imul(key, 0x9e3779b1) >>> 0) & mask;
}

/** One open-addressing table: the pair key, the fade state, its last weight, and the frame it was visited in. */
class FadeTable {
  keys = new Int32Array(0);
  fade = new Float32Array(0);
  weight = new Float32Array(0);
  stamp = new Uint32Array(0);
  mask = 0;
  size = 0;
  /** At most this many entries — half the slots, so a probe always terminates quickly. */
  limit = 0;

  ensure(slots: number): void {
    if (this.keys.length >= slots) return;
    this.keys = new Int32Array(slots).fill(EMPTY);
    this.fade = new Float32Array(slots);
    this.weight = new Float32Array(slots);
    this.stamp = new Uint32Array(slots);
    this.mask = slots - 1;
    this.limit = slots >>> 1;
    this.size = 0;
  }

  clear(): void {
    if (this.size > 0) this.keys.fill(EMPTY);
    this.size = 0;
  }

  /** The slot holding `key`, or −1. */
  find(key: number): number {
    if (this.keys.length === 0) return -1;
    let h = hashOf(key, this.mask);
    for (;;) {
      const k = this.keys[h]!;
      if (k === key) return h;
      if (k === EMPTY) return -1;
      h = (h + 1) & this.mask;
    }
  }

  /** Inserts `key` (absent) and returns its slot, or −1 when the table is at its limit. */
  insert(key: number): number {
    if (this.size >= this.limit) return -1;
    let h = hashOf(key, this.mask);
    while (this.keys[h] !== EMPTY) h = (h + 1) & this.mask;
    this.keys[h] = key;
    this.size++;
    return h;
  }
}

/**
 * Stage 1's scan, standalone so V8 optimises it as one small monomorphic loop (inside `update()` it ran ~6 ns a pair):
 * every pair measured once, squared, offered to both nodes' ascending `cap`-shortest lists.
 * ⚠️ The pairs are visited in a SCRAMBLED node order (`perm`): in index order a node's candidates arrive along its own
 * strand, each closer than the last, and every offer shifts the whole list (`50.4a`).
 */
function scanPairs(m: number, px: Float64Array, py: Float64Array, pz: Float64Array, perm: Int32Array, stride: number,
  N: number, cyclic: boolean, skip: number, r2: number, cap: number, topD: Float64Array, topJ: Int32Array, topN: Int32Array): void {
  for (let a = 0; a < m - 1; a++) {
    const i = perm[a]!;
    const xi = px[a]!, yi = py[a]!, zi = pz[a]!;
    const pi = i * stride;
    for (let b = a + 1; b < m; b++) {
      const dx = px[b]! - xi, dy = py[b]! - yi, dz = pz[b]! - zi;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (!(d2 < r2)) continue;
      const j = perm[b]!;
      let g = j * stride - pi;
      if (g < 0) g = -g;
      if (cyclic && N - g < g) g = N - g;
      if (g < skip) continue;
      offerTop(i, j, d2, cap, topD, topJ, topN);
      offerTop(j, i, d2, cap, topD, topJ, topN);
    }
  }
}

function offerTop(i: number, j: number, d2: number, cap: number, topD: Float64Array, topJ: Int32Array, topN: Int32Array): void {
  const base = i * cap;
  const n = topN[i]!;
  let p: number;
  if (n < cap) { p = n; topN[i] = n + 1; }
  else if (d2 < topD[base + cap - 1]!) p = cap - 1;
  else return;
  while (p > 0 && topD[base + p - 1]! > d2) { topD[base + p] = topD[base + p - 1]!; topJ[base + p] = topJ[base + p - 1]!; p--; }
  topD[base + p] = d2; topJ[base + p] = j;
}

/** The links of one frame, ready for the renderer: node indices, opacity and `d / reach`. */
export interface ConnectionLinks {
  count: number;
  /** Particle indices of the two ends (`node · stride`). */
  a: Int32Array;
  b: Int32Array;
  /** `Opacity · (1 − d/reach)^Falloff · fade`. */
  alpha: Float32Array;
  /** `d / reach`, clamped to [0, 1] — the Palette-by-length coordinate. */
  t: Float32Array;
  /** The link's fade state, 0–1 (`50.D18`) — read by `connectioncheck` §E, not by the renderer. */
  fade: Float32Array;
}

export class ConnectionWeb {
  private xs = new Float32Array(0);
  private ys = new Float32Array(0);
  private zs = new Float32Array(0);
  /** Proposals: the packed sort key `quantised length · 2²⁴ + proposal index`, and the proposal's two nodes. */
  /** Proposals ordered by length: a counting sort over `LENGTH_BINS` bins (`binStart`), then `order` lists them. */
  private propBin = new Int32Array(0);
  private order = new Int32Array(0);
  private readonly binStart = new Int32Array(LENGTH_BINS + 1);
  private propA = new Int32Array(0);
  private propB = new Int32Array(0);
  private propD = new Float32Array(0);
  private degree = new Int32Array(0);
  /** Per node, its `maxLinks` shortest admissible neighbours (squared distances, ascending) and how many it has. */
  private topD = new Float64Array(0);
  private topJ = new Int32Array(0);
  private topN = new Int32Array(0);
  /** The scrambled visiting order of the nodes and their positions in that order (rebuilt only when m changes). */
  private perm = new Int32Array(0);
  private permM = -1;
  private px = new Float64Array(0);
  private py = new Float64Array(0);
  private pz = new Float64Array(0);
  private cur = new FadeTable();
  private next = new FadeTable();
  private frame = 0;
  private lastNodeCount = -1;
  private lastStride = -1;
  readonly links: ConnectionLinks = {
    count: 0, a: new Int32Array(0), b: new Int32Array(0), alpha: new Float32Array(0), t: new Float32Array(0),
    fade: new Float32Array(0),
  };

  /** Forget every fade state (a preset change, a disable): the next web grows in from nothing. */
  reset(): void {
    this.cur.clear();
    this.next.clear();
    this.links.count = 0;
    this.lastNodeCount = -1;
    this.lastStride = -1;
  }

  /** The table's capacity in entries — `connectioncheck` §E asserts it is never exceeded. */
  capacity(): number {
    return this.cur.limit;
  }

  tableSize(): number {
    return this.cur.size;
  }

  private ensure(m: number, cap: number): void {
    if (this.xs.length < m) {
      this.xs = new Float32Array(m);
      this.ys = new Float32Array(m);
      this.zs = new Float32Array(m);
      this.degree = new Int32Array(m);
    }
    if (this.px.length < m) {
      this.px = new Float64Array(m);
      this.py = new Float64Array(m);
      this.pz = new Float64Array(m);
      this.perm = new Int32Array(m);
      this.permM = -1;
    }
    if (this.permM !== m) {
      // k ↦ k · step mod m with step ≈ 0.618 · m and gcd(step, m) = 1: a permutation that scatters neighbours.
      let step = Math.max(1, Math.round(m * 0.6180339887));
      const gcd = (x: number, y: number): number => (y === 0 ? x : gcd(y, x % y));
      while (gcd(step, m) !== 1) step++;
      for (let k = 0; k < m; k++) this.perm[k] = (k * step) % m;
      this.permM = m;
    }
    const props = m * cap;
    if (this.propBin.length < props) {
      this.propBin = new Int32Array(props);
      this.order = new Int32Array(props);
      this.propA = new Int32Array(props);
      this.propB = new Int32Array(props);
      this.propD = new Float32Array(props);
    }
    if (this.topD.length < m * 12) {
      this.topD = new Float64Array(m * 12);
      this.topJ = new Int32Array(m * 12);
      this.topN = new Int32Array(m);
    }
    // The table: room for this frame's links plus as many again still fading out, at half load.
    let slots = 64;
    while (slots < 4 * props) slots <<= 1;
    if (this.cur.keys.length < slots) {
      this.cur.ensure(slots);
      this.next.ensure(slots);
    }
    if (this.links.a.length < slots) {
      this.links.a = new Int32Array(slots);
      this.links.b = new Int32Array(slots);
      this.links.alpha = new Float32Array(slots);
      this.links.t = new Float32Array(slots);
      this.links.fade = new Float32Array(slots);
    }
  }

  /**
   * Advance one frame: select this frame's links, step every fade by `dtSec / fade`, and write the drawable links into
   * `this.links`. `tSec` is the breathing clock (both clocks are `main.ts`'s: real seconds, or the animation's when
   * *Effects follow Speed* is on — `50.D26`).
   */
  update(f: ConnectionFrame, c: ConnectionsConfig, dtSec: number, tSec: number): ConnectionLinks {
    const m = f.nodeCount;
    const cap = c.maxLinks;
    const out = this.links;
    out.count = 0;
    if (m < 2 || !(f.halfExtent > 0)) { this.reset(); return out; }
    // A different node set means different pair keys: start the fades afresh rather than mis-attribute them.
    if (m !== this.lastNodeCount || f.stride !== this.lastStride) {
      this.cur.clear();
      this.lastNodeCount = m;
      this.lastStride = f.stride;
    }
    this.ensure(m, cap);
    this.frame = (this.frame + 1) >>> 0;
    if (this.frame === 0) this.frame = 1;
    const frame = this.frame;

    const reach = reachAt(c, tSec) * f.halfExtent;
    const skip = (c.skip / 100) * f.waveCount;
    const xs = this.xs, ys = this.ys, zs = this.zs, nodes = f.nodes;
    for (let k = 0; k < m; k++) {
      xs[k] = nodes[3 * k]!;
      ys[k] = nodes[3 * k + 1]!;
      zs[k] = nodes[3 * k + 2]!;
    }
    // Stage 1 — each node collects its `cap` shortest admissible neighbours. Every PAIR is measured once (j > i) and
    // offered to both of its nodes' lists, compared SQUARED (no root until a pair is kept). Measured (`50.4a`): the
    // spatial hash saved nothing here — at the reaches that make a web (0.3–1 of the figure) nearly every node is a
    // candidate of every other, so a query visits most of the set twice over; the symmetric scan is 3–4× faster at
    // 1 000 nodes and never slower.
    const topD = this.topD, topJ = this.topJ, topN = this.topN;
    topN.fill(0, 0, m);
    const perm = this.perm;
    const px = this.px, py = this.py, pz = this.pz;
    for (let a = 0; a < m; a++) { const k = perm[a]!; px[a] = xs[k]!; py[a] = ys[k]!; pz[a] = zs[k]!; }
    scanPairs(m, px, py, pz, perm, f.stride, f.waveCount, f.cyclic, skip, reach * reach, cap, topD, topJ, topN);
    const propBin = this.propBin, propA = this.propA, propB = this.propB, propD = this.propD;
    let props = 0;
    for (let i = 0; i < m; i++) {
      const base = i * cap, n = topN[i]!;
      for (let q = 0; q < n; q++) {
        const j = topJ[base + q]!;
        const d = Math.sqrt(topD[base + q]!);
        propA[props] = i < j ? i : j;
        propB[props] = i < j ? j : i;
        propD[props] = d;
        propBin[props] = Math.min(LENGTH_BINS - 1, Math.floor((d / reach) * LENGTH_BINS));
        props++;
      }
    }

    // Stage 2 — shortest first, accepted while both ends have room; each accepted link is carried into `next`.
    // A counting sort by length bin (linear; `Float64Array.sort()` measured 0.86 ms at 12 000 proposals, `50.4a`). Within
    // a bin the order is the proposal order, so "shortest first" holds to 1/LENGTH_BINS of the reach.
    const binStart = this.binStart, order = this.order;
    binStart.fill(0);
    for (let q = 0; q < props; q++) binStart[propBin[q]! + 1]!++;
    for (let k = 0; k < LENGTH_BINS; k++) binStart[k + 1]! += binStart[k]!;
    for (let q = 0; q < props; q++) order[binStart[propBin[q]!]!++] = q;
    const degree = this.degree;
    degree.fill(0, 0, m);
    const cur = this.cur, next = this.next;
    next.clear();
    const step = c.fade > 0 ? dtSec / c.fade : 1;
    for (let s = 0; s < props; s++) {
      const p = order[s]!;
      const a = propA[p]!, b = propB[p]!;
      if (degree[a]! >= cap || degree[b]! >= cap) continue;
      const key = pairKey(a, b);
      if (next.find(key) >= 0) continue;   // proposed by both of its nodes: accepted once
      const slot = next.insert(key);
      if (slot < 0) break;
      degree[a]!++; degree[b]!++;
      const old = cur.find(key);
      let fd = old >= 0 ? cur.fade[old]! : 0;
      if (old >= 0) cur.stamp[old] = frame;
      fd = Math.min(1, fd + step);
      const w = linkWeight(propD[p]!, reach, c.falloff);
      next.fade[slot] = fd;
      next.weight[slot] = w;
      next.stamp[slot] = frame;
      const o = out.count++;
      out.a[o] = a * f.stride;
      out.b[o] = b * f.stride;
      out.alpha[o] = c.opacity * w * fd;
      out.fade[o] = fd;
      out.t[o] = Math.min(1, propD[p]! / reach);
    }

    // Stage 3 — the links of the last frame that are gone now fade out from their last weight; dropped at 0.
    if (cur.size > 0) {
      const ck = cur.keys;
      for (let h = 0; h < ck.length; h++) {
        const key = ck[h]!;
        if (key === EMPTY || cur.stamp[h] === frame) continue;
        const fd = cur.fade[h]! - step;
        if (fd <= 0) continue;
        const slot = next.insert(key);
        if (slot < 0) continue;   // full: the fading link pops (the table never grows past its capacity)
        const w = cur.weight[h]!;
        next.fade[slot] = fd;
        next.weight[slot] = w;
        next.stamp[slot] = frame;
        const a = Math.floor(key / 65536), b = key - a * 65536;
        const o = out.count++;
        out.a[o] = a * f.stride;
        out.b[o] = b * f.stride;
        out.alpha[o] = c.opacity * w * fd;
        out.fade[o] = fd;
        const dx = xs[a]! - xs[b]!, dy = ys[a]! - ys[b]!, dz = zs[a]! - zs[b]!;
        out.t[o] = Math.min(1, Math.sqrt(dx * dx + dy * dy + dz * dz) / reach);
      }
    }
    this.cur = next;
    this.next = cur;
    return out;
  }
}
