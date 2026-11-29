/**
 * @file Phase 47 (`47.7`, `47.D3`) — **the Julia map: the Mandelbrot set as the control for a Julia constant.**
 *
 * Every point of the map IS a constant: a click sets it, a drag moves it live (the figure follows through the moving
 * grid), the mouse wheel zooms about the cursor (view only — never written into a preset, `47.D14`). The marker is the
 * constant DRAWN this frame (edited and moved); the path of the current motion (loop, circle or tour) is drawn over the
 * set. During a Tour the tour owns the constant, so the map does not take clicks (`47.D15`). On a Mandelbrot preset the
 * map shows the preset's view WINDOW as a rectangle and is read-only (`47.D8`).
 *
 * Phase 48 (`48.D11`) — the canvas, the view, the zoom and the frame loop are `param-map.ts`'s, shared with the limit
 * set's `μ` map; this file is the Julia map's SOURCE (what the plane means). ⚠️ **This widget owns the CANVAS only**:
 * the number fields, the buttons and the readout are descriptor rows in `tabs/visual-fx.ts`.
 *
 * ⚠️ **The set is rendered ONCE per view** (≤ 120 iterations over 240 × 200 pixels, ~15 ms).
 */
import {
  effectiveConstant, findFamily, JULIA_TOUR_BY_KEY, tourPath, type Cx, type JuliaMotionSettings,
} from '../../generators/julia-motion.ts';
import { MAP_H, MAP_W, ParamMap, type ParamMapApi, type ParamMapSource } from './param-map.ts';

/** What the map needs to know about the live escape-time figure (`null`: no escape-time attractor is drawn). */
export interface EscapeFigureView {
  type: 'julia' | 'mandelbrot' | 'newton';
  bounds: [number, number, number, number];
  /** The attractor table's own constant (Julia only). */
  tableC: Cx | null;
  /** The constant drawn this frame (Julia only; `null` before the first frame). */
  effective: Cx | null;
  /** The generator's motion clock, seconds. */
  clock: number;
}

export interface JuliaMapHost {
  getEscapeFigure(): EscapeFigureView | null;
  getMotion(): JuliaMotionSettings & { juliaRe: number | null; juliaIm: number | null };
  /** Set the edited constant. `live`: while dragging (no preset write); `false`: the one write on release. */
  setConstant(re: number, im: number, live: boolean): void;
  /** Called on every frame the map draws (visible only), so a readout can follow a MOVING constant. */
  onFrame?(): void;
}

const MAX_ITER = 120;
/** The whole set: centre and width of the view in the c-plane. */
const HOME = { cx: -0.6, cy: 0, span: 3.4 } as const;
const PATH_SAMPLES = 160;

class JuliaSource implements ParamMapSource {
  readonly home = HOME;
  readonly ariaLabel = 'Julia constant map';
  readonly title = 'The Mandelbrot set: every point is a Julia constant. Click or drag to set the constant; '
    + 'the mouse wheel zooms.';
  pathKey = '';
  fitKey = '';
  path: Float64Array | null = null;
  private readonly host: JuliaMapHost;

  constructor(host: JuliaMapHost) {
    this.host = host;
  }

  shade(cr: number, ci: number, d: Uint8ClampedArray, o: number): void {
    let zr = 0, zi = 0, i = 0;
    for (; i < MAX_ITER; i++) {
      const zr2 = zr * zr, zi2 = zi * zi;
      if (zr2 + zi2 > 16) break;
      zi = 2 * zr * zi + ci;
      zr = zr2 - zi2 + cr;
    }
    if (i === MAX_ITER) {
      d[o] = 22; d[o + 1] = 26; d[o + 2] = 36;   // the set: a quiet dark slate
    } else {
      const t = Math.sqrt(i / MAX_ITER);           // outside: grey-blue, brighter towards the boundary
      d[o] = 40 + 120 * t; d[o + 1] = 46 + 140 * t; d[o + 2] = 60 + 170 * t;
    }
  }

  /** The map takes clicks only on a live Julia figure that no Tour is driving (`47.D15`). */
  editable(): boolean {
    const fig = this.host.getEscapeFigure();
    return fig !== null && fig.type === 'julia' && this.host.getMotion().motion !== 'tour';
  }

  pick(re: number, im: number, live: boolean): void {
    this.host.setConstant(re, im, live);
  }

  onFrame(): void {
    this.host.onFrame?.();
  }

  /** The current motion's path in the c-plane, sampled once per settings change (never per frame). */
  private motionPath(fig: EscapeFigureView): Float64Array | null {
    const m = this.host.getMotion();
    if (fig.type !== 'julia' || m.motion === 'off' || !fig.tableC) return null;
    const c0: Cx = [m.juliaRe ?? fig.tableC[0], m.juliaIm ?? fig.tableC[1]];
    const key = [m.motion, c0[0], c0[1], m.loopTime, m.edge, m.edgeDepth, m.edgeRate, m.circleRadius, m.tour, m.tourTime].join(',');
    if (key === this.pathKey) return this.path;
    this.pathKey = key;
    if (m.motion === 'tour') {
      const def = JULIA_TOUR_BY_KEY[m.tour];
      const p = def ? tourPath(def) : null;
      this.path = p ? p.c : null;
      return this.path;
    }
    if (m.motion === 'loop' && findFamily(c0[0], c0[1]) === null) { this.path = null; return null; }
    // Loop and Circle: one full period (a breathing Edge has its own period; one loop shows the shape it breathes on).
    const period = m.loopTime;
    const out = new Float64Array(PATH_SAMPLES * 2);
    for (let k = 0; k < PATH_SAMPLES; k++) {
      const c = effectiveConstant(c0, { ...m, edgeDepth: 0 }, (k / PATH_SAMPLES) * period);
      out[2 * k] = c[0];
      out[2 * k + 1] = c[1];
    }
    this.path = out;
    return out;
  }

  decorate(api: ParamMapApi): void {
    const { ctx } = api;
    const fig = this.host.getEscapeFigure();
    if (!fig) return;
    if (fig.type === 'mandelbrot') {
      // A window LARGER than the default view (the full set, for one) would be drawn mostly off the map: frame it
      // instead, once per window. A small window keeps the whole-set view, where its rectangle (or crosshair) says
      // where in the set it lies. The zoom stays view-only either way.
      const key = fig.bounds.join(',');
      if (key !== this.fitKey) {
        this.fitKey = key;
        const v = api.view;
        const bw = fig.bounds[2] - fig.bounds[0], bh = fig.bounds[3] - fig.bounds[1];
        const inView = fig.bounds[0] >= v.cx - v.span / 2 && fig.bounds[2] <= v.cx + v.span / 2
          && bh <= v.span * (MAP_H / MAP_W);
        if (!inView && (bw > HOME.span * 0.5 || bh > HOME.span * 0.5 * (MAP_H / MAP_W))) {
          const span = Math.max(bw, bh * (MAP_W / MAP_H)) * 1.15;
          api.fitTo({ cx: (fig.bounds[0] + fig.bounds[2]) / 2, cy: (fig.bounds[1] + fig.bounds[3]) / 2, span });
        }
      }
      // The preset's view window, read-only; a window smaller than a few pixels is drawn as a crosshair.
      const [x0, y0] = api.toPx(fig.bounds[0], fig.bounds[3]);
      const [x1, y1] = api.toPx(fig.bounds[2], fig.bounds[1]);
      ctx.strokeStyle = 'rgba(255, 200, 90, 0.95)';
      ctx.lineWidth = 1.5;
      if (x1 - x0 < 6 || y1 - y0 < 6) {
        const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
        ctx.beginPath();
        ctx.moveTo(mx - 7, my); ctx.lineTo(mx + 7, my);
        ctx.moveTo(mx, my - 7); ctx.lineTo(mx, my + 7);
        ctx.stroke();
      } else {
        ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
      }
      return;
    }
    if (fig.type !== 'julia') return;
    const path = this.motionPath(fig);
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
    const m = this.host.getMotion();
    const c = fig.effective ?? (fig.tableC ? [m.juliaRe ?? fig.tableC[0], m.juliaIm ?? fig.tableC[1]] as Cx : null);
    if (c) drawMarker(api, c);
  }
}

/** The marker both maps draw: the value drawn this frame. */
export function drawMarker(api: ParamMapApi, c: Cx): void {
  const { ctx } = api;
  const [px, py] = api.toPx(c[0], c[1]);
  ctx.fillStyle = 'rgba(255, 120, 80, 1)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(px, py, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

export class JuliaMap {
  readonly element: HTMLDivElement;
  private readonly map: ParamMap;
  private readonly src: JuliaSource;

  constructor(host: JuliaMapHost) {
    this.src = new JuliaSource(host);
    this.map = new ParamMap(this.src);
    this.element = this.map.element;
  }

  editable(): boolean {
    return this.map.editable();
  }

  resetView(): void {
    this.src.fitKey = '';   // a Mandelbrot window is re-framed on the next draw
    this.map.resetView();
  }

  sync(): void {
    this.map.sync();
  }

  draw(): void {
    this.map.draw();
  }

  dispose(): void {
    this.map.dispose();
  }
}
