import { test, expect, SEL } from './composer-fixture.ts';

/*
 * ============================================================================================
 * Phase 49 (`49.4`) — the 4-D figures in a real browser: the Composer's 4-D figure section and Visual FX's 4-D rows.
 * ============================================================================================
 *
 * ⚠️ **`fourdcheck` proves the arithmetic (the linking, the circles, the pole guard, the rotation copy, the root, the set,
 * the slice, Even Out, the routes) and cannot see the panel**: that switching the type shows the section and hides 4D Extent
 * and 4D Winding, that the pattern decides which rows are shown, and that Motion's rows appear by mode. Those are DOM facts; this file is their
 * instrument. (The quaternion kind and its rows were removed, owner 2026-12-03.) (Numbered 17: `15-` is the Fluid Feedback baseline, `16-` Connections.)
 *
 * ⚠️ **Every absence clause has a POSITIVE ANCHOR first** (the fixture's rule). ⚠️ **NO `data-testid` — EVER.**
 */

const pane = SEL.tabPane('composer');
const vfx = SEL.tabPane('visual-fx');
const TYPE = '[aria-label="Figure type"]';
const row = (p: string, label: string): string => `${p} .sl-vfx-row:has(> .sl-vfx-label:text-is("${label}"))`;

test.describe('Phase 49 — the 4-D figures', () => {
  test('switching to 4-D figure shows its section, and Visual FX hides 4D Extent and 4D Winding', async ({ composer }) => {
    await composer.boot(`?preset=${encodeURIComponent('Cylinder')}`);
    await composer.openTab('visual-fx');
    const page = composer.page;
    await expect(page.locator(row(vfx, '4D Extent')), 'POSITIVE ANCHOR: 4D Extent on a wave figure').toBeVisible();
    await composer.openTab('composer');
    await page.locator(`${pane} ${TYPE}`).selectOption('fourd');
    await expect(page.locator(`${pane} .sl-section-title:text-is("4-D figure")`)).toBeVisible();
    await expect(page.locator(`${pane} ${SEL.slot(0)}`), 'a wave slot is still shown on a 4-D figure').toHaveCount(0);
    await composer.openTab('visual-fx');
    await expect(page.locator(row(vfx, '4D Spin')), '4D Spin must stay: it turns the 4-D figure').toBeVisible();
    await expect(page.locator(row(vfx, '4D Extent')), '4D Extent is shown on a 4-D figure').toBeHidden();
    await expect(page.locator(row(vfx, '4D Winding')), '4D Winding is shown on a 4-D figure').toBeHidden();
    await expect(page.locator(`${vfx} .sl-vfx-note:has-text("This is a 4-D figure")`)).toBeVisible();
    expect(composer.consoleErrors, composer.consoleErrors.join('\n')).toHaveLength(0);
  });

  test('the pattern decides which Hopf rows are shown', async ({ composer }) => {
    await composer.boot(`?preset=${encodeURIComponent('Hopf Torus Flow')}`);
    await composer.openTab('composer');
    const page = composer.page;
    await expect(page.locator(row(pane, 'Latitude')), 'POSITIVE ANCHOR: a Hopf row').toBeVisible();
    await expect(page.locator(row(pane, 'Spread')), 'Spread is shown on One torus').toHaveCount(0);
    await page.locator(`${pane} [aria-label="Fibres"]`).selectOption('nested');
    await expect(page.locator(row(pane, 'Spread')), 'Spread did not appear for Nested tori').toBeVisible();
    await expect(page.locator(row(pane, 'Torus Count')), 'Torus Count did not appear for Nested tori').toBeVisible();
    await page.locator(`${pane} [aria-label="Fibres"]`).selectOption('spiral');
    await expect(page.locator(row(pane, 'Turns')), 'Turns did not appear for Spiral').toBeVisible();
    await expect(page.locator(row(pane, 'Torus Count')), 'Torus Count stays on Spiral').toHaveCount(0);
    await expect(page.locator(`${pane} [aria-label="Projection"] option`), 'only the two projections are offered').toHaveCount(2);
    await expect(page.locator(`${pane} [aria-label="Kind"]`), 'a Kind row is offered (one kind only now)').toHaveCount(0);
  });

  test('Motion rows appear by mode', async ({ composer }) => {
    await composer.boot(`?preset=${encodeURIComponent('Hopf Torus Flow')}`);
    await composer.openTab('composer');
    const page = composer.page;
    const motion = page.locator(`${pane} [aria-label="Motion"]`);
    await expect(page.locator(row(pane, 'Flow Time')), 'POSITIVE ANCHOR: Flow shows its time').toBeVisible();
    await motion.selectOption('turn');
    await expect(page.locator(row(pane, 'Turn Plane'))).toBeVisible();
    await expect(page.locator(row(pane, 'Flow Time')), 'Flow Time stays with Turn').toHaveCount(0);
    await motion.selectOption('route');
    await expect(page.locator(`${pane} [aria-label="Route"] option`)).toHaveCount(2);
    await motion.selectOption('off');
    await expect(page.locator(row(pane, 'Route Time')), 'Route Time stays with Motion Off').toHaveCount(0);
  });
});
