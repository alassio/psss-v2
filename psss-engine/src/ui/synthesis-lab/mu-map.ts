/**
 * @file Phase 48 (`48.6`, `48.D11`, `48.D15`) — **the `μ` map: the Maskit slice as the control for a Necklace's shape.**
 *
 * Every point ABOVE the slice's fractal edge is a valid `μ` (a discrete group, a necklace limit set); below it the
 * group is not discrete and there is no fractal to draw. The map shows the valid region lit and the rest dark, with the
 * generated boundary (`maskit-boundary.ts`) drawn over it. A click or drag sets `μ`; a value below the edge is LIFTED
 * onto it by the guard (the readout row says so). The marker is the `μ` drawn this frame, the path is the current
 * motion's (one period). During a Route the route owns `μ`, so the map does not take clicks.
 *
 * The canvas, the view, the zoom and the frame loop are `param-map.ts`'s (shared with the Julia map); the rows (Re, Im,
 * the readout, Reset view) belong to the Composer's limit-set section.
 */
import type { LimitSetConfig } from '../../core/interfaces.ts';
import { resolveLimitSet } from '../../generators/limitset/config.ts';
import { poseAt } from '../../generators/limitset/figure.ts';
import { boundaryAt, MU_MARGIN } from '../../generators/limitset/guard.ts';
import { MASKIT_BOUNDARY } from '../../generators/limitset/maskit-boundary.ts';
import { MU_ROUTE_BY_KEY } from '../../generators/limitset/routes.ts';
import { drawMarker } from './julia-map.ts';
import { ParamMap, type Cx, type ParamMapApi, type ParamMapSource } from './param-map.ts';

export interface MuMapHost {
  /** The live limit-set block (`null`: none). */
  getLimitSet(): LimitSetConfig | null;
  /** The `μ` drawn this frame (moved and guarded), or `null`. */
  getDrawnMu(): Cx | null;
  /** Set `μ`. `live`: while dragging (no history entry); `false`: the one commit on release. */
  setMu(re: number, im: number, live: boolean): void;
  onFrame?(): void;
}

/** The view: one period of the slice (`Re μ ∈ [−1, 1]`) and the boundary's band with room above it. */
const HOME = { cx: 0, cy: 2.05, span: 2.4 } as const;
const PATH_SAMPLES = 200;

class MuSource implements ParamMapSource {
  readonly home = HOME;
  readonly ariaLabel = 'Limit set shape map';
  readonly title = 'The Maskit slice: every point above its fractal edge is a necklace shape (μ). Click or drag to set '
    + 'it; below the edge it is lifted onto it. The mouse wheel zooms.';
  private pathKey = '';
  private path: Float64Array | null = null;
  private readonly host: MuMapHost;

  constructor(host: MuMapHost) {
    this.host = host;
  }

  shade(re: number, im: number, d: Uint8ClampedArray, o: number): void {
    const b = boundaryAt(re);
    if (im > b + MU_MARGIN) {
      // valid: grey-blue, brighter near the edge (where the necklaces are most intricate)
      const t = Math.max(0, 1 - (im - b) / 0.9);
      d[o] = 40 + 110 * t * t; d[o + 1] = 46 + 130 * t * t; d[o + 2] = 62 + 160 * t * t;
    } else {
      d[o] = 18; d[o + 1] = 20; d[o + 2] = 26;   // not discrete: no fractal here
    }
  }

  editable(): boolean {
    const c = this.host.getLimitSet();
    if (c === null) return false;
    const r = resolveLimitSet(c).cfg;
    return r.kind === 'necklace' && r.motion !== 'route';
  }

  pick(re: number, im: number, live: boolean): void {
    this.host.setMu(re, im, live);
  }

  onFrame(): void {
    this.host.onFrame?.();
  }

  private motionPath(c: LimitSetConfig): Float64Array | null {
    if (c.motion === 'off') return null;
    const key = JSON.stringify([c.mu, c.motion, c.loopTime, c.loopRadius, c.breatheDepth, c.breatheRate, c.route, c.routeTime]);
    if (key === this.pathKey) return this.path;
    this.pathKey = key;
    const period = c.motion === 'loop' ? c.loopTime : c.motion === 'breathe' ? c.breatheRate
      : c.motion === 'route' && MU_ROUTE_BY_KEY[c.route] ? c.routeTime : 0;
    if (period <= 0) { this.path = null; return null; }
    const out = new Float64Array(PATH_SAMPLES * 2);
    for (let k = 0; k < PATH_SAMPLES; k++) {
      const p = poseAt(c, (k / PATH_SAMPLES) * period);
      out[2 * k] = p.mu[0];
      out[2 * k + 1] = p.mu[1];
    }
    this.path = out;
    return out;
  }

  decorate(api: ParamMapApi): void {
    const { ctx } = api;
    // The fractal edge, over every period the view shows.
    ctx.strokeStyle = 'rgba(255, 200, 90, 0.9)';
    ctx.lineWidth = 1;
    const v = api.view;
    const k0 = Math.floor((v.cx - v.span / 2 + 1) / 2), k1 = Math.floor((v.cx + v.span / 2 + 1) / 2);
    for (let k = k0; k <= k1; k++) {
      ctx.beginPath();
      for (let i = 0; i < MASKIT_BOUNDARY.length / 2; i++) {
        const [px, py] = api.toPx(MASKIT_BOUNDARY[2 * i]! + 2 * k, MASKIT_BOUNDARY[2 * i + 1]!);
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    const raw = this.host.getLimitSet();
    if (raw === null) return;
    const c = resolveLimitSet(raw).cfg;
    if (c.kind !== 'necklace') return;
    const path = this.motionPath(c);
    if (path && path.length >= 4) {
      ctx.strokeStyle = 'rgba(120, 220, 255, 0.85)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      for (let k = 0; k < path.length / 2; k++) {
        const [px, py] = api.toPx(path[2 * k]!, path[2 * k + 1]!);
        if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }
    drawMarker(api, this.host.getDrawnMu() ?? c.mu);
  }
}

export class MuMap {
  readonly element: HTMLDivElement;
  private readonly map: ParamMap;

  constructor(host: MuMapHost) {
    this.map = new ParamMap(new MuSource(host));
    this.element = this.map.element;
  }

  editable(): boolean { return this.map.editable(); }
  resetView(): void { this.map.resetView(); }
  sync(): void { this.map.sync(); }
  draw(): void { this.map.draw(); }
  dispose(): void { this.map.dispose(); }
}
