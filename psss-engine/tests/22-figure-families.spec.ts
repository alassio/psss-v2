import { test, expect } from './composer-fixture.ts';
import type { Page } from '@playwright/test';

/*
 * ============================================================================================
 * Phase 60 — the new figure families in a real browser (spec `Checks` → Browser).
 * ============================================================================================
 *
 * ⚠️ **THE DIVISION OF LABOUR IS PHASE 58's, AND IT IS A MEASURED ONE, NOT A CONVENIENCE.** This file holds
 * that the families REACH THE SCREEN — each demo boots clean and lit, a string-art tile is built. The LAWS —
 * the k glide's continuity, the Bohmian non-crossing — are held by `checks/familycheck.mjs` under bare Node
 * (39 clauses, every seed caught). A browser cannot hold a law; it can only hold a picture. (The `60.B`
 * vortex-ink and stir demos went with the FEATURE — owner 2026-12-18 removed both; the `60.C` orbits demos
 * and their §22.2 motion clause went with theirs — owner 2026-12-19 removed orbits.)
 *
 * ⚠️ **THE TEMPORAL / CROSS-PRESET PIXEL CLAUSE WAS MEASURED AND IS NOT STABLY MEASURABLE HERE — the
 * Phase 59 pattern (2026-12-18, the `family-motion-diff` probe — path in the phase record).** It was given
 * the one instrument a frame can carry — the mean |luminance| difference on the 160×120 downscale, signal
 * against its own noise floor — and died on noise, not on signal:
 *   - **the chords' "frame changes as k glides":** signal/noise **1.1×** — the figure churns ~0.090 of mean
 *     |Δlum| over a single second (the k glide is a small part of a busy frame), so an 8 s (half-period)
 *     difference (0.098) does not stand out. The glide's CONTINUITY is `familycheck` §A's clause.
 * The demos were SEEN when authored (the build record holds each frame's mean / sd / lit %).
 *
 * ⚠️ **NO `data-testid` — EVER.** The tile clause (§22.3) selects on the shipped `.pg-tile` /
 * `.pg-tile-label` classes. What the tile shows (`60.D4`) is the forwarding at
 * `ui/preview-grid/grid-tile-renderer.ts` (each tile its own generator instance) — a tile pixel read is
 * not stably measurable (the grid is viewport-driven with eviction, and the same saturation as the main
 * canvas), so §22.3 holds that the tile is BUILT for the demo and the forwarding is the code named here.
 */

/** The five Phase 60 demos that remain (`60.E`), in library order — the `60.C` orbits trio went with the FEATURE. */
const DEMOS = [
  'Heart to Lace', 'Times Table Tour', 'String Sculpture',        // 60.A string art
  'Double Slit', 'Grating Breath',                                // 60.D double slit
];

/** Mean luminance and lit fraction of the main canvas, downsampled (Phase 58's `frame()`). */
async function frame(page: Page): Promise<{ mean: number; lit: number }> {
  return page.evaluate(() => {
    const c = [...document.querySelectorAll('canvas')].sort((x, y) => y.width * y.height - x.width * x.height)[0]!;
    const t = document.createElement('canvas'); t.width = 160; t.height = 120;
    const g = t.getContext('2d')!; g.drawImage(c, 0, 0, 160, 120);
    const d = g.getImageData(0, 0, 160, 120).data;
    let s = 0, lit = 0;
    for (let i = 0; i < d.length; i += 4) {
      const l = (0.2126 * d[i]! + 0.7152 * d[i + 1]! + 0.0722 * d[i + 2]!) / 255;
      s += l; if (l > 0.05) lit++;
    }
    return { mean: s / (d.length / 4), lit: lit / (d.length / 4) };
  });
}

test.describe('Phase 60 — the new figure families in the browser', () => {
  /*
   * §22.1 — every demo boots clean and lit. `assertEngineDrew` is the fixture's own black-frame separation
   * (a failed shader compile links, binds and no-ops to black with a silent console); the hook adds the
   * preset identity, the frame error and the render count; the frame's lit fraction is the measurement that
   * an invisible demo cannot ship green (CLAUDE.md working method). The double slit's two demos are among
   * the five, so "the double slit draws strands" is discharged here: a slits demo that is lit IS drawing
   * its strands (they are the frame's only light).
   */
  test('§22.1 every demo boots clean and lit', async ({ composer }) => {
    test.slow();
    for (const name of DEMOS) {
      await composer.boot(`?preset=${encodeURIComponent(name)}&testhook=1`);
      await expect
        .poll(async () => (await composer.hook())?.presetName, { timeout: 30_000, message: `${name}: the page never came up on it` })
        .toBe(name);
      await composer.assertEngineDrew();
      const h = await composer.hook();
      expect(h?.lastFrameError ?? null, `${name}: the engine reported a frame error`).toBeNull();
      expect(h?.particleCount ?? 0, `${name}: the generator rendered no particles`).toBeGreaterThan(0);
      await expect
        .poll(async () => (await frame(composer.page)).lit, { timeout: 15_000, message: `${name}: the frame stayed black` })
        .toBeGreaterThan(0.01);
    }
    expect(composer.consoleErrors, composer.consoleErrors.join('\n')).toHaveLength(0);
  });

  /*
   * §22.3 — the String Sculpture preview tile is built (`60.D4`). The grid is viewport-driven with eviction, so
   * the tile is located by its shipped `data-preset` and scrolled into view; the clause holds that the grid
   * builds a tile FOR the demo (labelued `String Sculpture`). What the tile shows is the forwarding at
   * `grid-tile-renderer.ts` (each tile its own generator instance) — see the header.
   */
  test('§22.3 the String Sculpture preview tile is built', async ({ composer }) => {
    test.slow();
    await composer.boot('?preset=' + encodeURIComponent('String Sculpture') + '&testhook=1');
    await expect
      .poll(async () => (await composer.hook())?.presetName, { timeout: 30_000 })
      .toBe('String Sculpture');
    // The grid may need opening (the Lab and the grid are mutually exclusive views of one panel).
    const gridBtn = composer.page.locator('button.sl-btn-grid');
    if (await gridBtn.count() > 0 && await gridBtn.first().isVisible()) {
      await gridBtn.first().click();
      await composer.page.locator('.pg-tile').first().waitFor({ state: 'visible', timeout: 30_000 });
    }
    const tile = composer.page.locator('.pg-tile[data-preset="String Sculpture"]');
    await expect(tile, 'CALIBRATION: the preview grid built no tile for `String Sculpture` — the demo is in the '
      + 'library, so a name that resolves to no tile is a rename or an eviction, not an absence.').toHaveCount(1);
    await tile.scrollIntoViewIfNeeded();
    await expect(tile.locator('.pg-tile-label'), 'the tile carries no label naming the demo').toHaveText('String Sculpture');
  });
});