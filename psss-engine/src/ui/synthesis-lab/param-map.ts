/**
 * @file Phase 48 (`48.D11`) — **the parameter map: a plane of parameters as a control**, generalised from Phase 47's
 * Julia map. Every point of the map IS a value: a click sets it, a drag moves it live, the mouse wheel zooms about the
 * cursor (view only — never written into a preset). What the plane MEANS lives in a `ParamMapSource`: the Julia map
 * (`julia-map.ts`, the Mandelbrot set) and the limit set's `μ` map (`mu-map.ts`, the Maskit slice).
 *
 * ⚠️ **This widget owns the CANVAS only.** Number fields, buttons and readouts are rows of the tab that hosts it, so
 * `tipcheck` and the settings search see them; the wrapper carries `sl-julia-map-canvas`, which `settings-index.ts`'
 * `SKIP_SUBTREES` refuses (a map is not a setting). Both maps share that class on purpose: one refusal covers both.
 *
 * ⚠️ **The background is rendered ONCE per view** into an `ImageData`; each animation frame only blits it and lets the
 * source decorate (paths, marker, window). The frame loop runs only while the canvas is in the document and visible,
 * and stops itself otherwise (`sync()` restarts it).
 */
export type Cx = [number, number];
export interface MapView { cx: number; cy: number; span: number }

export interface ParamMapApi {
  readonly ctx: CanvasRenderingContext2D;
  readonly view: MapView;
  toPx(re: number, im: number): [number, number];
  /** Re-frame the view (a source fitting a window it must show); re-renders and re-blits the background. */
  fitTo(view: MapView): void;
}

export interface ParamMapSource {
  readonly home: MapView;
  readonly ariaLabel: string;
  readonly title: string;
  /** The background pixel for parameter `(re, im)`, written as RGB at `d[o..o+2]`. */
  shade(re: number, im: number, d: Uint8ClampedArray, o: number): void;
  /** Does the map take clicks now? */
  editable(): boolean;
  /** A click or drag at `(re, im)`. `live`: while dragging (no preset write); `false`: the one write on release. */
  pick(re: number, im: number, live: boolean): void;
  /** Draw over the background (paths, the marker, a window). */
  decorate(api: ParamMapApi): void;
  /** Called on every frame the map draws (visible only), so a readout can follow a MOVING value. */
  onFrame?(): void;
}

export const MAP_W = 240;
export const MAP_H = 200;

export class ParamMap {
  readonly element: HTMLDivElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private view: MapView;
  private base: ImageData | null = null;
  private baseKey = '';
  private dragging = false;
  private raf = 0;
  // ⚠️ No constructor parameter property: checkers load the Lab under bare Node, which strips types only.
  private readonly src: ParamMapSource;

  constructor(src: ParamMapSource) {
    this.src = src;
    this.view = { ...src.home };
    this.element = document.createElement('div');
    this.element.className = 'sl-julia-map-canvas';
    this.element.style.cssText = 'display:flex;justify-content:center;margin:4px 0;';
    this.canvas = document.createElement('canvas');
    this.canvas.width = MAP_W;
    this.canvas.height = MAP_H;
    this.canvas.style.cssText = `width:${MAP_W}px;height:${MAP_H}px;border-radius:4px;cursor:crosshair;touch-action:none;`;
    this.canvas.setAttribute('role', 'img');
    this.canvas.setAttribute('aria-label', src.ariaLabel);
    this.canvas.title = src.title;
    this.element.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d');

    this.canvas.addEventListener('pointerdown', (e) => {
      if (!this.src.editable()) return;
      this.dragging = true;
      this.canvas.setPointerCapture(e.pointerId);
      this.pick(e, true);
    });
    this.canvas.addEventListener('pointermove', (e) => { if (this.dragging) this.pick(e, true); });
    const end = (e: PointerEvent): void => {
      if (!this.dragging) return;
      this.dragging = false;
      this.pick(e, false);
    };
    this.canvas.addEventListener('pointerup', end);
    this.canvas.addEventListener('pointercancel', end);
    this.canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const [re, im] = this.toC(e.offsetX, e.offsetY);
      const k = e.deltaY > 0 ? 1.25 : 0.8;
      const span = Math.max(1e-4, Math.min(this.src.home.span, this.view.span * k));
      const f = span / this.view.span;
      this.view = { cx: re + (this.view.cx - re) * f, cy: im + (this.view.cy - im) * f, span };
      this.draw();
    }, { passive: false });
  }

  editable(): boolean {
    return this.src.editable();
  }

  resetView(): void {
    this.view = { ...this.src.home };
    this.draw();
  }

  /** Re-read and redraw; (re)starts the frame loop while the canvas is shown. */
  sync(): void {
    this.canvas.style.cursor = this.src.editable() ? 'crosshair' : 'default';
    this.draw();
    if (this.raf === 0) this.raf = requestAnimationFrame(this.tick);
  }

  private readonly tick = (): void => {
    this.raf = 0;
    if (!this.canvas.isConnected || this.canvas.offsetParent === null) return;   // hidden: stop until the next sync
    this.draw();
    this.src.onFrame?.();
    this.raf = requestAnimationFrame(this.tick);
  };

  private toC(x: number, y: number): Cx {
    const { cx, cy, span } = this.view;
    return [cx + (x / MAP_W - 0.5) * span, cy - (y / MAP_H - 0.5) * span * (MAP_H / MAP_W)];
  }

  private toPx(re: number, im: number): [number, number] {
    const { cx, cy, span } = this.view;
    return [((re - cx) / span + 0.5) * MAP_W, (0.5 - (im - cy) / (span * (MAP_H / MAP_W))) * MAP_H];
  }

  private pick(e: PointerEvent, live: boolean): void {
    const r = this.canvas.getBoundingClientRect();
    const [re, im] = this.toC((e.clientX - r.left) * (MAP_W / r.width), (e.clientY - r.top) * (MAP_H / r.height));
    // Rounded to the number fields' step, so a click writes a value the fields can show exactly.
    this.src.pick(Math.round(re * 1e5) / 1e5, Math.round(im * 1e5) / 1e5, live);
    this.draw();
  }

  private renderBase(): void {
    const key = `${this.view.cx},${this.view.cy},${this.view.span}`;
    if (this.base && this.baseKey === key) return;
    if (!this.ctx) return;
    const img = this.ctx.createImageData(MAP_W, MAP_H);
    const d = img.data;
    for (let y = 0; y < MAP_H; y++) {
      for (let x = 0; x < MAP_W; x++) {
        const [re, im] = this.toC(x + 0.5, y + 0.5);
        const o = (y * MAP_W + x) * 4;
        this.src.shade(re, im, d, o);
        d[o + 3] = 255;
      }
    }
    this.base = img;
    this.baseKey = key;
  }

  draw(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    this.renderBase();
    if (this.base) ctx.putImageData(this.base, 0, 0);
    const self = this;
    this.src.decorate({
      ctx,
      get view() { return self.view; },
      toPx: (re, im) => self.toPx(re, im),
      fitTo: (v) => {
        self.view = { ...v };
        self.renderBase();
        if (self.base) ctx.putImageData(self.base, 0, 0);
      },
    });
  }

  dispose(): void {
    if (this.raf !== 0) cancelAnimationFrame(this.raf);
    this.raf = 0;
  }
}
