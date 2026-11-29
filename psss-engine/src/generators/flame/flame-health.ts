/**
 * @file Phase 52 follow-up — **will an imported flame show anything?** Pure (bare-Node loadable, held by `iteratedcheck`).
 *
 * A flame whose variations we lack is imported with Linear in their place (`52.D4`), and that can leave it BLACK in two
 * different ways (measured on `b33rheart_examples.flame`, `phase52/t9-black.mts`):
 *   - COLLAPSED — the missing variations were the ones that spread the points (blurs, mostly): with Linear the whole
 *     flame contracts onto a few points (1–30 distinct of 20 000). Nothing can show it; the picker leaves it unticked.
 *   - OFF SCREEN — the figure has real structure, but the substitutes moved it, so the flame's OWN camera looks at empty
 *     space (0 % of the points in view). Framed automatically it shows; the importer drops the camera.
 * The test builds the still figure at a small count (cheap: ~4 ms a flame) twice — through its camera and auto-framed —
 * and counts the OCCUPIED CELLS of a coarse grid over the view (distinct positions would count a thin smear of noise as
 * structure; cells count what the screen can show).
 */
import type { FlameConfig } from '../../core/interfaces.ts';
import { createFlameRuntime, stepFlame } from './figure.ts';
import { resolveFlame } from './config.ts';

export type FlameVerdict = 'ok' | 'offscreen' | 'collapsed';
export interface FlameHealth {
  verdict: FlameVerdict;
  /** occupied view cells through the flame's own camera (= `auto` when it has none) */
  cameraCells: number;
  /** occupied view cells auto-framed */
  autoCells: number;
  /** share of the points inside the camera's view */
  cameraInView: number;
}

/** Fewer occupied cells than this, auto-framed, reads as black or a few dots (Leaves: 6; Starfield: 1 900). */
export const COLLAPSED_CELLS = 50;
/** The camera shows less than this share of the points … */
export const OFFSCREEN_IN_VIEW = 0.05;
/** … or fewer than this share of the cells the auto-frame finds: it is looking past the figure. */
export const OFFSCREEN_CELL_SHARE = 0.15;
const GRID_X = 160, GRID_Y = 100, N = 4000;

function cells(cfg: FlameConfig, aspect: number): { cells: number; inView: number } {
  const rt = createFlameRuntime();
  const { refill: _r, ...still } = cfg;   // the fixed points only — refill would add nothing to a single build
  stepFlame(rt, still as FlameConfig, 0, 0, N);
  const seen = new Set<number>();
  let inView = 0;
  for (let i = 0; i < N; i++) {
    const x = rt.pos[3 * i]!, y = rt.pos[3 * i + 1]!;
    if (!(Math.abs(x) <= aspect && Math.abs(y) <= 1)) continue;
    inView++;
    seen.add(Math.min(GRID_Y - 1, Math.floor((y + 1) / 2 * GRID_Y)) * GRID_X + Math.min(GRID_X - 1, Math.floor((x + aspect) / (2 * aspect) * GRID_X)));
  }
  return { cells: seen.size, inView: inView / N };
}

/**
 * The verdict for one flame config (as the reader made it). `aspect` is the view's width over its height.
 * ⚠️ `changed`: whether the reader SUBSTITUTED anything. Only then is the camera suspect — an unchanged flame is exactly
 * what its artist framed, and a tight crop is a choice (`h7_by_tatasz` shows 9 % of its points by design; it was
 * misjudged "off screen" before this rule).
 */
export function flameHealth(config: Partial<FlameConfig>, changed: boolean, aspect = 1.6): FlameHealth {
  const { camera: _c, ...rest } = resolveFlame({ ...config, motion: 'off' });
  const cfg = resolveFlame({ ...config, motion: 'off' });
  const auto = cells(rest as FlameConfig, aspect);
  const cam = cfg.camera ? cells(cfg, aspect) : auto;
  let verdict: FlameVerdict = 'ok';
  if (auto.cells < COLLAPSED_CELLS) verdict = 'collapsed';
  else if (changed && cfg.camera && (cam.inView < OFFSCREEN_IN_VIEW || cam.cells < OFFSCREEN_CELL_SHARE * auto.cells)) verdict = 'offscreen';
  return { verdict, cameraCells: cam.cells, autoCells: auto.cells, cameraInView: cam.inView };
}
