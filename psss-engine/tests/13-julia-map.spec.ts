import { test, expect, SEL } from './composer-fixture.ts';

/*
 * ============================================================================================
 * Phase 47 (`47.7`) — the Julia map and the escape-time rows in a real browser.
 * ============================================================================================
 *
 * ⚠️ **`juliacheck` proves the arithmetic (families, loops, tours, On the set, Newton, the identity) and cannot see the
 * panel**: that a map exists only where it applies, that a click reaches the engine and the fields follow, that the
 * Motion rows appear and hide by mode, that a Tour takes the map's clicks away WITH its reason, and that a Mandelbrot
 * preset's map is read-only. Those are DOM facts, and this file is their only instrument.
 *
 * ⚠️ **Every absence clause has a POSITIVE ANCHOR first** (the fixture's `assertNoSweepRateControl` rule): a hidden
 * map on a wave preset proves nothing unless the same selector finds a visible map on a Julia preset.
 *
 * ⚠️ **NO `data-testid` — EVER.** Selected by `aria-label` (the canvas, the fields, the readout) and by row label
 * through `vfxControl` (the Attractor section's selects).
 */

const MAP = '[aria-label="Julia constant map"]';
const RE = '[aria-label="Julia constant, real part"]';
const IM = '[aria-label="Julia constant, imaginary part"]';
const READOUT = '[aria-label="Julia constant readout"]';
const pane = SEL.tabPane('visual-fx');

test.describe('Phase 47 — the Julia map', () => {
  test('the map is shown on a Julia preset and hidden on a wave preset', async ({ composer }) => {
    await composer.boot(`?preset=${encodeURIComponent('Julia Trap Bloom')}`);
    await composer.openTab('visual-fx');
    await expect(composer.page.locator(`${pane} ${MAP}`), 'POSITIVE ANCHOR: no visible Julia map on a Julia preset — '
      + 'without it the absence clause below proves nothing').toBeVisible();
    await expect(composer.page.locator(`${pane} ${RE}`)).toBeVisible();

    await composer.page.goto(`/?preset=${encodeURIComponent('Cylinder')}`, { waitUntil: 'load' });
    await composer.page.locator(SEL.labButton).waitFor({ state: 'visible', timeout: 60_000 });
    await composer.openTab('visual-fx');
    await expect(composer.page.locator(`${pane} ${MAP}`), 'a Julia map is visible on a wave preset with no '
      + 'escape-time attractor — the panel offers a control that cannot reach anything').toBeHidden();
  });

  test('a click sets the constant: the Re/Im fields and the readout follow', async ({ composer }) => {
    await composer.boot(`?preset=${encodeURIComponent('Julia Trap Bloom')}`);
    await composer.openTab('visual-fx');
    const re = composer.page.locator(`${pane} ${RE}`), im = composer.page.locator(`${pane} ${IM}`);
    const readout = composer.page.locator(`${pane} ${READOUT}`);
    const before = [await re.inputValue(), await im.inputValue(), await readout.textContent()];
    // The preset's constant is −0.7 + 0.27i; a click near the left of the map is a clearly different constant.
    await composer.page.locator(`${pane} ${MAP}`).click({ position: { x: 40, y: 60 } });
    await composer.page.waitForTimeout(300);
    const after = [await re.inputValue(), await im.inputValue(), await readout.textContent()];
    expect(after[0], `Re did not follow the click (${before[0]} -> ${after[0]})`).not.toBe(before[0]);
    expect(after[1], `Im did not follow the click (${before[1]} -> ${after[1]})`).not.toBe(before[1]);
    expect(after[2], 'the readout did not follow the click').not.toBe(before[2]);
    // The fields are the engine's read-back, so a value they show is a value the engine holds.
    expect(Number(after[0])).toBeLessThan(-0.9);
  });

  test('a drag moves the constant live and the readout follows', async ({ composer }) => {
    await composer.boot(`?preset=${encodeURIComponent('Julia Trap Bloom')}`);
    await composer.openTab('visual-fx');
    const map = composer.page.locator(`${pane} ${MAP}`);
    const readout = composer.page.locator(`${pane} ${READOUT}`);
    // ⚠️ Raw mouse moves do not scroll (a `click()` does): bring the map into view before reading its box.
    await map.scrollIntoViewIfNeeded();
    const box = (await map.boundingBox())!;
    await composer.page.mouse.move(box.x + 150, box.y + 70);
    await composer.page.mouse.down();
    await composer.page.mouse.move(box.x + 160, box.y + 80, { steps: 4 });
    const mid = await readout.textContent();
    await composer.page.mouse.move(box.x + 175, box.y + 95, { steps: 4 });
    await composer.page.mouse.up();
    await composer.page.waitForTimeout(300);
    expect(await readout.textContent(), 'the readout did not move during the drag').not.toBe(mid);
  });

  test('the Motion rows appear and hide by mode', async ({ composer }) => {
    await composer.boot(`?preset=${encodeURIComponent('Julia Trap Bloom')}`);
    await composer.openTab('visual-fx');
    const motion = await composer.vfxControl('Attractor', 'Motion', 'select');
    await expect(motion, 'CALIBRATION: no Attractor `Motion` dropdown on a Julia preset').toHaveCount(1);
    const rowVisible = async (label: string) => composer.page.locator(
      `${pane} .sl-vfx-row:has(> .sl-vfx-label:text-is("${label}"))`).first().isVisible();
    await motion.selectOption('circle');
    await composer.page.waitForTimeout(300);
    expect(await rowVisible('Circle Radius'), 'Circle shows no Circle Radius row').toBe(true);
    expect(await rowVisible('Tour Time'), 'Circle shows the Tour Time row').toBe(false);
    await motion.selectOption('tour');
    await composer.page.waitForTimeout(300);
    expect(await rowVisible('Tour Time'), 'Tour shows no Tour Time row').toBe(true);
    expect(await rowVisible('Circle Radius'), 'Tour shows the Circle Radius row').toBe(false);
    await motion.selectOption('off');
    await composer.page.waitForTimeout(300);
    expect(await rowVisible('Tour Time')).toBe(false);
    expect(await rowVisible('Loop Time')).toBe(false);
  });

  test('during a Tour the map takes no clicks, and says why', async ({ composer }) => {
    await composer.boot(`?preset=${encodeURIComponent('Julia Grand Tour')}`);
    await composer.openTab('visual-fx');
    const note = composer.page.locator(`${pane} p`, { hasText: 'The tour moves the constant' });
    await expect(note, 'no reason shown while a Tour owns the constant (invariant 25)').toBeVisible();
    const re = composer.page.locator(`${pane} ${RE}`);
    const before = await re.inputValue();
    await composer.page.locator(`${pane} ${MAP}`).click({ position: { x: 40, y: 60 } });
    await composer.page.waitForTimeout(300);
    expect(await re.inputValue(), 'a click during a Tour changed the constant').toBe(before);
  });

  test('Phase 51 — Colour Travels shows under a fractal mapping, and on the set it is disabled with its reason', async ({ composer }) => {
    await composer.boot(`?preset=${encodeURIComponent('Julia Rabbit Travelling Colours')}`);
    await composer.openTab('visual-fx');
    const row = composer.page.locator(`${pane} .sl-vfx-row:has(> .sl-vfx-label:text-is("Colour Travels"))`);
    await expect(row, 'POSITIVE ANCHOR: no visible Colour Travels row under the Escape angle mapping').toBeVisible();
    const box = row.locator('input[type="checkbox"]');
    await expect(box, 'the demo authors Colour Travels on').toBeChecked();
    await expect(box).toBeEnabled();
    const layout = await composer.vfxControl('Attractor', 'Layout', 'select');
    await layout.selectOption('onset');
    await composer.page.waitForTimeout(400);
    await expect(composer.page.locator(`${pane} p`, { hasText: 'On the set has no flow to travel along' }),
      'no reason shown where Colour Travels cannot act (invariant 25)').toBeVisible();
  });

  test('the attractor Blend takes an EXACT value: 0.97 typed is 0.97, and the slider follows', async ({ composer }) => {
    await composer.boot(`?preset=${encodeURIComponent('Julia Trap Bloom')}`);
    await composer.openTab('visual-fx');
    const field = composer.page.locator(`${pane} [aria-label="Attractor Blend, exact"]`);
    await expect(field, 'POSITIVE ANCHOR: no exact Blend field in the Attractor section').toBeVisible();
    await field.fill('0.97');
    await field.press('Enter');
    await field.blur();
    await composer.page.waitForTimeout(300);
    expect(await field.inputValue(), 'the field does not show what the engine holds').toBe('0.97');
    const slider = await composer.vfxControl('Attractor', 'Blend', 'input');
    // the slider's 0.05 grid puts 0.97 on its nearest stop, 0.95 or 1.0 — never at its old 1.0 when 0.97 was typed below it
    expect(Number(await slider.inputValue()), 'the slider did not follow the typed value').toBeLessThan(1);
    await field.fill('1.5');
    await field.press('Enter');
    await field.blur();
    await composer.page.waitForTimeout(300);
    expect(await field.inputValue(), 'an out-of-range value is not clamped to 1').toBe('1');
  });

  test('on a Mandelbrot preset the map shows the window and is read-only', async ({ composer }) => {
    await composer.boot(`?preset=${encodeURIComponent('Mandelbrot Escape Angle')}`);
    await composer.openTab('visual-fx');
    await expect(composer.page.locator(`${pane} ${MAP}`), 'POSITIVE ANCHOR: no map on a Mandelbrot preset').toBeVisible();
    await expect(composer.page.locator(`${pane} p`, { hasText: 'view window' }), 'no read-only note').toBeVisible();
    await expect(composer.page.locator(`${pane} ${RE}`), 'a Mandelbrot preset offers a Julia constant field')
      .toBeHidden();
  });
});
