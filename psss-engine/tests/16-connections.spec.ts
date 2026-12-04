import { test, expect, SEL } from './composer-fixture.ts';

/*
 * ============================================================================================
 * Phase 50 (`50.5`, `50.4`) — Connections in a real browser: the Visual FX section and its picture.
 * ============================================================================================
 *
 * ⚠️ **`connectioncheck` proves the arithmetic (the skip rule, the model-space reach, the rotation invariance, the cap, the
 * fade, the opacity law, off as a branch) and cannot see the panel or the frame**: that ticking Enable shows the rows, that
 * the web actually lights the CANVAS on a wave preset, and that Line Colour appears only under Single colour. Those are DOM
 * and pixel facts, and this file is their only instrument.
 *
 * The render-mode test (`50.4`, measured in the build) excluded NO mode: the web is visible in all six and washes none out,
 * so there is no disabled-with-reason state to assert here.
 *
 * ⚠️ **Every absence clause has a POSITIVE ANCHOR first** (the fixture's rule). ⚠️ **NO `data-testid` — EVER.**
 */

const pane = SEL.tabPane('visual-fx');
const ENABLE = '[aria-label="Enable Connections"]';
const row = (label: string): string => `${pane} .sl-vfx-row:has(> .sl-vfx-label:text-is("${label}"))`;

test.describe('Phase 50 — Connections', () => {
  test('ticking Enable shows the rows, and Line Colour only under Single colour', async ({ composer }) => {
    await composer.boot(`?preset=${encodeURIComponent('Cylinder')}`);
    await composer.openTab('visual-fx');
    const page = composer.page;
    await expect(page.locator(`${pane} .sl-section-title:text-is("Connections")`), 'POSITIVE ANCHOR: the section title').toBeVisible();
    const enable = page.locator(`${pane} ${ENABLE}`);
    await expect(enable).not.toBeChecked();
    await expect(page.locator(`${pane} [aria-label="Connections Reach"]`), 'the rows are shown while Connections is off').toBeHidden();
    await enable.check();
    // By the controls' own aria-labels: several row LABELS (Width, Opacity) also exist in other sections.
    for (const label of ['Nodes', 'Reach', 'Reach Breath', 'Reach Rate', 'Skip Own Strand', 'Links per Node', 'Opacity',
      'Falloff', 'Fade Time', 'Width', 'Colour']) {
      await expect(page.locator(`${pane} [aria-label="Connections ${label}"]`), `${label} is not shown after Enable`).toBeVisible();
    }
    await expect(page.locator(row('Line Colour')), 'Line Colour is shown under Particles').toBeHidden();
    await page.locator(`${pane} [aria-label="Connections Colour"]`).selectOption('single');
    await expect(page.locator(row('Line Colour')), 'Line Colour is not shown under Single colour').toBeVisible();
    await page.locator(`${pane} [aria-label="Connections Colour"]`).selectOption('palette');
    await expect(page.locator(row('Line Colour')), 'Line Colour stays shown under Palette by length').toBeHidden();
    await expect(page.locator(`${pane} [aria-label="Connections readout"]`)).toContainText('links now');
    await enable.uncheck();
    await expect(page.locator(`${pane} [aria-label="Connections Reach"]`), 'the rows stay shown after Enable is unticked').toBeHidden();
    expect(composer.consoleErrors, composer.consoleErrors.join('\n')).toHaveLength(0);
  });

  test('the web lights the canvas on a wave preset', async ({ composer }) => {
    await composer.boot(`?preset=${encodeURIComponent('Cylinder')}&testhook=1`);
    await composer.openTab('visual-fx');
    const page = composer.page;
    const enable = page.locator(`${pane} ${ENABLE}`);
    /*
     * ⚠️ ON and OFF are measured under the SAME settling, toggled back and forth — never "off at 1.5 s, on at 3 s": the
     * figure's own trail brightens over those seconds, and that version PASSED with the link draw removed (seeded, Phase 50
     * — a false pass caught by its seed).
     */
    // ⚠️ INTERLEAVED on / off, four times: one reading varies ±15 % with the figure's rotation and the picture drifts by about
    // as much over a few seconds (measured), so a single on-then-off pair cannot tell the web from the drift.
    const read = async (): Promise<number> => (await composer.canvasSignature()).mean;
    const links = async (): Promise<number> => (await page.evaluate(() => (window as unknown as { __psss?: { connectionsDrawn: number } }).__psss?.connectionsDrawn ?? -1));
    await page.waitForTimeout(1500);
    let on = 0, off = 0, drawnOn = 0, drawnOff = 0;
    for (let k = 0; k < 4; k++) {
      await enable.check();
      await page.waitForTimeout(800);
      on += await read(); drawnOn = Math.min(drawnOn || Infinity, await links());
      await enable.uncheck();
      await page.waitForTimeout(800);
      off += await read(); drawnOff = Math.max(drawnOff, await links());
    }
    on /= 4; off /= 4;
    expect(off, 'POSITIVE ANCHOR: the figure itself is drawn').toBeGreaterThan(0);
    expect(drawnOn, 'the web drew no links while on (test hook)').toBeGreaterThan(100);
    expect(drawnOff, 'links were drawn while off').toBe(0);
    // Measured: interleaved, the web lifts the mean by about 16 % on Cylinder in this harness; a removed draw reads ≈ 0 %.
    expect(on, `Connections did not light the canvas (mean off ${off.toFixed(2)}, on ${on.toFixed(2)})`).toBeGreaterThan(off * 1.08);
    expect(composer.consoleErrors, composer.consoleErrors.join('\n')).toHaveLength(0);
  });

});
