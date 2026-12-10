/**
 * Phase 57 — **the Mixer's Compare A | B view (the parent side)**: a full-screen overlay with two `<iframe>` halves, each
 * the app itself in compare mode (`?compare=1&slot=A|B`, `core/compare-mode.ts`), Deck A on the left and Deck B on the
 * right, frame-locked (`57.D7`), with a centre divider and fading name labels.
 *
 * ⚠️ **The halves are given the preset BODIES** (`57.D8`) — they boot the library fresh, which holds neither an imported
 * preset nor an edit, so a name would compare the wrong thing. ⚠️ **The page's OWN URL** is the iframe source, so the
 * view works on every route the app runs on (dev server, `vite preview`, the `file://` deployment).
 *
 * Keys (`57.D3`/`D4`/`D5`): **ESC** or a **click** closes (so does leaving full screen), **Space** pauses / resumes both
 * on the same frame, **R** restarts both in sync. A half forwards its keys and clicks here (`psss-compare-key` /
 * `-click`), so they act whichever document has the focus.
 */
import type { UnifiedPreset } from '../presets/types.ts';
import {
  COMPARE_PAUSE_LEAD_MS, COMPARE_SEED, COMPARE_START_LEAD_MS, isCompareReport, midFrameInstant,
  type CompareCommand, type CompareSlot,
} from '../core/compare-mode.ts';

/** What the view needs from the Lab: stop drawing the Lab's own picture while open, resume it on close (`57.D9`). */
export interface CompareHost {
  suspend(): void;
  resume(): void;
}

const LABEL_FADE_MS = 3000;
/** Frame intervals the parent measures before it schedules the first start (see `tick`). */
const MIN_INTERVALS = 10;

export class CompareView {
  private overlay: HTMLDivElement | null = null;
  private frames: Record<CompareSlot, HTMLIFrameElement | null> = { A: null, B: null };
  private labels: HTMLDivElement[] = [];
  private ready = new Set<CompareSlot>();
  private armed = new Set<CompareSlot>();
  /** Where each half's last start / pause landed, for the self-check (`checkLanded`). */
  private landed: Partial<Record<CompareSlot, { event: 'start' | 'pause'; abs: number; time: number }>> = {};
  private heals = 0;
  private presets: Record<CompareSlot, UnifiedPreset | null> = { A: null, B: null };
  private paused = false;
  private loaded = false;
  private enteredFullscreen = false;
  private rafId = 0;
  private lastFrameAbs = NaN;
  private intervals: number[] = [];
  private labelTimer = 0;
  /** Both halves are ready, but the parent has not yet measured enough frames to place a mid-frame instant. */
  private startPending = false;

  constructor(private readonly host: CompareHost) {}

  get isOpen(): boolean { return this.overlay !== null; }

  /** Open the view on two preset bodies — call from inside a click (full screen needs the gesture). */
  open(a: UnifiedPreset, b: UnifiedPreset): void {
    if (this.overlay) return;
    this.presets = { A: structuredClone(a), B: structuredClone(b) };
    this.ready.clear();
    this.armed.clear();
    this.landed = {};
    this.heals = 0;
    this.paused = false;
    this.loaded = false;
    this.startPending = false;
    this.lastFrameAbs = NaN;
    this.intervals = [];

    const ov = document.createElement('div');
    ov.className = 'psss-compare';
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-label', 'Compare A and B');
    Object.assign(ov.style, {
      position: 'fixed', inset: '0', zIndex: '100000', background: '#000', cursor: 'pointer',
    } satisfies Partial<CSSStyleDeclaration>);
    for (const slot of ['A', 'B'] as const) {
      const f = document.createElement('iframe');
      f.title = slot === 'A' ? 'Compare: Deck A' : 'Compare: Deck B';
      f.setAttribute('aria-label', f.title);
      f.src = this.halfUrl(slot);
      Object.assign(f.style, {
        position: 'absolute', top: '0', left: slot === 'A' ? '0' : '50%', width: '50%', height: '100%',
        border: '0', display: 'block', background: '#000',
      } satisfies Partial<CSSStyleDeclaration>);
      ov.appendChild(f);
      this.frames[slot] = f;
    }
    const divider = document.createElement('div');
    divider.className = 'psss-compare-divider';
    Object.assign(divider.style, {
      position: 'absolute', top: '0', bottom: '0', left: 'calc(50% - 1px)', width: '2px',
      background: 'rgba(160, 170, 185, 0.55)', pointerEvents: 'none',
    } satisfies Partial<CSSStyleDeclaration>);
    ov.appendChild(divider);
    this.labels = (['A', 'B'] as const).map((slot) => {
      const l = document.createElement('div');
      l.className = 'psss-compare-label';
      l.textContent = `${slot} · ${this.presets[slot]?.metadata?.name ?? ''}`;
      Object.assign(l.style, {
        position: 'absolute', top: '12px', left: slot === 'A' ? '14px' : 'calc(50% + 14px)', pointerEvents: 'none',
        font: '13px/1.3 system-ui, Segoe UI, sans-serif', color: '#e6ecf3', background: 'rgba(0, 0, 0, 0.55)',
        padding: '4px 9px', borderRadius: '4px', transition: 'opacity 0.8s ease', opacity: '1',
      } satisfies Partial<CSSStyleDeclaration>);
      ov.appendChild(l);
      return l;
    });
    document.body.appendChild(ov);
    this.overlay = ov;

    window.addEventListener('message', this.onMessage);
    window.addEventListener('keydown', this.onKey, true);
    ov.addEventListener('click', this.onClick);
    document.addEventListener('fullscreenchange', this.onFullscreenChange);
    this.host.suspend();
    this.rafId = requestAnimationFrame(this.tick);

    const entering = ov.requestFullscreen?.();
    if (entering) {
      entering.then(() => { this.enteredFullscreen = true; }).catch(() => { /* refused: the overlay still fills the window */ });
    }
  }

  /** Close the view and hand the Lab back. Idempotent. */
  close(): void {
    if (!this.overlay) return;
    window.removeEventListener('message', this.onMessage);
    window.removeEventListener('keydown', this.onKey, true);
    document.removeEventListener('fullscreenchange', this.onFullscreenChange);
    cancelAnimationFrame(this.rafId);
    window.clearTimeout(this.labelTimer);
    const ov = this.overlay;
    this.overlay = null;
    this.frames = { A: null, B: null };
    this.labels = [];
    if (document.fullscreenElement === ov) document.exitFullscreen?.().catch(() => { /* already left */ });
    ov.remove();   // the iframes go with it, and their GL contexts with them
    this.enteredFullscreen = false;
    this.host.resume();
  }

  /** The page's own URL with only the compare parameters (`testhook` passed through for the suite). */
  private halfUrl(slot: CompareSlot): string {
    const here = new URL(window.location.href);
    const q = new URLSearchParams();
    q.set('compare', '1');
    q.set('slot', slot);
    if (here.searchParams.get('testhook') === '1') q.set('testhook', '1');
    here.search = q.toString();
    here.hash = '';
    return here.toString();
  }

  /** The parent's own frame clock: the last frame instant and the median interval — the halves' fixed step. */
  private readonly tick = (time: number): void => {
    const abs = performance.timeOrigin + time;
    if (Number.isFinite(this.lastFrameAbs)) {
      this.intervals.push(abs - this.lastFrameAbs);
      if (this.intervals.length > 60) this.intervals.shift();
    }
    this.lastFrameAbs = abs;
    // ⚠️ The start waits for a MEASURED interval: on the 60 Hz fallback a 120 Hz screen's mid-frame instant can land on a
    // frame boundary, and the halves would start one frame apart for good (seen once in `tests/19-mixer-compare`).
    if (this.startPending && this.intervals.length >= MIN_INTERVALS) { this.startPending = false; this.start(); }
    this.rafId = requestAnimationFrame(this.tick);
  };

  private interval(): number {
    if (this.intervals.length < 3) return 1000 / 60;
    const s = [...this.intervals].sort((a, b) => a - b);
    return s[s.length >> 1]!;
  }

  private instant(leadMs: number): number {
    return midFrameInstant(performance.timeOrigin + performance.now(), this.lastFrameAbs, this.interval(), leadMs);
  }

  private post(slot: CompareSlot, m: CompareCommand): void {
    this.frames[slot]?.contentWindow?.postMessage(m, '*');
  }

  private both(m: CompareCommand): void {
    this.post('A', m);
    this.post('B', m);
  }

  private showLabels(): void {
    for (const l of this.labels) l.style.opacity = '1';
    window.clearTimeout(this.labelTimer);
    this.labelTimer = window.setTimeout(() => { for (const l of this.labels) l.style.opacity = '0'; }, LABEL_FADE_MS);
  }

  /**
   * Phase one of the start: hand each half its preset (and the fixed step). ⚠️ **The start instant is NOT sent with it**:
   * a half still finishing its own boot can receive a preset-sized message after an instant already passed, and it
   * would then start one frame late for good (measured: 2 of 5 runs, 40 of 40 readings off). The instant follows in
   * `restart()` once BOTH halves report `armed`, when both are idle and a small message arrives at once.
   */
  private start(): void {
    const nominalMs = this.interval();
    for (const slot of ['A', 'B'] as const) {
      this.post(slot, { type: 'psss-compare-load', preset: this.presets[slot], seed: COMPARE_SEED, nominalMs });
    }
  }

  /**
   * The self-check: both halves report the frame instant a start / pause landed on; if they disagree by more than half a
   * frame, both are restarted (at most 3 times — a machine that cannot hold the lock is not looped forever).
   */
  private checkLanded(): void {
    const a = this.landed.A, b = this.landed.B;
    if (!a || !b || a.event !== b.event) return;
    const off = Math.abs(a.abs - b.abs) > this.interval() / 2 || a.time !== b.time;
    this.landed = {};
    if (off && this.heals < 3) {
      this.heals++;
      console.debug(`[compare] the halves landed apart (${a.event}: ${a.abs.toFixed(1)} vs ${b.abs.toFixed(1)}) — restarting both`);
      this.both({ type: 'psss-compare-restart', startAt: this.instant(COMPARE_START_LEAD_MS) });
      this.paused = false;
    }
  }

  private restart(): void {
    if (!this.loaded) return;
    this.heals = 0;
    this.both({ type: 'psss-compare-restart', startAt: this.instant(COMPARE_START_LEAD_MS) });
    this.paused = false;
    this.showLabels();
  }

  private togglePause(): void {
    if (!this.loaded) return;
    const at = this.instant(COMPARE_PAUSE_LEAD_MS);
    this.both(this.paused ? { type: 'psss-compare-resume', at } : { type: 'psss-compare-pause', at });
    this.paused = !this.paused;
  }

  /** ESC / click / Space / R — from this document or forwarded by a half. */
  private handleKey(key: string): boolean {
    if (key === 'Escape') { this.close(); return true; }
    if (key === ' ' || key === 'Spacebar') { this.togglePause(); return true; }
    if (key === 'r' || key === 'R') { this.restart(); return true; }
    return false;
  }

  private readonly onKey = (e: KeyboardEvent): void => {
    if (this.handleKey(e.key)) { e.preventDefault(); e.stopPropagation(); }
  };

  private readonly onClick = (): void => { this.close(); };

  private readonly onFullscreenChange = (): void => {
    if (this.enteredFullscreen && document.fullscreenElement === null) this.close();
  };

  private readonly onMessage = (e: MessageEvent): void => {
    // ⚠️ By SOURCE, not by origin: on `file://` every document's origin is opaque ('null').
    const slot: CompareSlot | null = e.source === this.frames.A?.contentWindow ? 'A'
      : e.source === this.frames.B?.contentWindow ? 'B' : null;
    if (!slot || !isCompareReport(e.data)) return;
    const m = e.data;
    if (m.type === 'psss-compare-ready') {
      this.ready.add(slot);
      if (this.ready.size === 2 && !this.loaded) this.startPending = true;
    } else if (m.type === 'psss-compare-armed') {
      this.armed.add(slot);
      if (this.armed.size === 2 && !this.loaded) {
        this.loaded = true;
        this.both({ type: 'psss-compare-restart', startAt: this.instant(COMPARE_START_LEAD_MS) });
        this.paused = false;
        this.showLabels();
      }
    } else if (m.type === 'psss-compare-landed') {
      this.landed[slot] = { event: m.event, abs: m.abs, time: m.time };
      this.checkLanded();
    } else if (m.type === 'psss-compare-key') {
      this.handleKey(m.key);
    } else if (m.type === 'psss-compare-click') {
      this.close();
    }
  };
}
