import { test, expect, SEL } from './composer-fixture.ts';

/*
 * ============================================================================================
 * Phase 48 (`48.6`) — the iterated-map figures in a real browser: the Limit set and Flame Composer sections.
 * ============================================================================================
 *
 * ⚠️ **`iteratedcheck` proves the arithmetic (word order, the guard, the sphere limit, the flow, the handles, the
 * variations, the filter, the blend law, the identity) and cannot see the panel**: that switching the figure type shows
 * the type's section and hides the wave slots, that the shape map moves `μ` and the fields follow, that a value below
 * the fractal edge is lifted WITH its reason, that *New random genome* changes the figure and adds a History entry, and
 * that the Motion rows appear by mode. Those are DOM facts, and this file is their only instrument.
 *
 * ⚠️ **Every absence clause has a POSITIVE ANCHOR first** (the fixture's rule).
 * ⚠️ **NO `data-testid` — EVER.** Selected by `aria-label` and by row label.
 */

const pane = SEL.tabPane('composer');
const MAP = '[aria-label="Limit set shape map"]';
const RE = '[aria-label="Shape μ, real part"]';
const IM = '[aria-label="Shape μ, imaginary part"]';
const TYPE = '[aria-label="Figure type"]';
const MOTION = '[aria-label="Motion"]';
const row = (label: string): string => `${pane} .sl-vfx-row:has(> .sl-vfx-label:text-is("${label}"))`;

test.describe('Phase 48 — the iterated-map figures', () => {
  test('switching the type to Limit set and Flame shows their sections and hides the wave slots', async ({ composer }) => {
    await composer.boot(`?preset=${encodeURIComponent('Cylinder')}`);
    await composer.openTab('composer');
    const page = composer.page;
    await expect(page.locator(`${pane} ${SEL.slot(0)}`), 'POSITIVE ANCHOR: no wave slot on a wave preset — the absence '
      + 'clauses below would prove nothing').toBeVisible();
    await page.locator(`${pane} ${TYPE}`).selectOption('limitset');
    await expect(page.locator(`${pane} .sl-section-title:text-is("Limit set")`)).toBeVisible();
    await expect(page.locator(`${pane} ${MAP}`)).toBeVisible();
    await expect(page.locator(`${pane} ${SEL.slot(0)}`), 'a wave slot is still shown on a limit set').toHaveCount(0);
    await page.locator(`${pane} ${TYPE}`).selectOption('flame');
    await expect(page.locator(`${pane} .sl-section-title:text-is("Flame")`)).toBeVisible();
    await expect(page.locator(`${pane} [aria-label="New random genome"]`)).toBeVisible();
    await expect(page.locator(`${pane} ${MAP}`), 'the shape map is still shown on a flame').toHaveCount(0);
    await expect(page.locator(`${pane} ${SEL.slot(0)}`), 'a wave slot is shown on a flame').toHaveCount(0);
    // and back: the wave figure returns (the dormant block, `36.2`)
    await page.locator(`${pane} ${TYPE}`).selectOption('lissajous');
    await expect(page.locator(`${pane} ${SEL.slot(0)}`)).toBeVisible();
    expect(composer.consoleErrors, composer.consoleErrors.join('\n')).toHaveLength(0);
  });

  test('a click on the shape map moves μ, and the fields follow', async ({ composer }) => {
    await composer.boot(`?preset=${encodeURIComponent('Necklace Breathing Pearls')}`);
    await composer.openTab('composer');
    const page = composer.page;
    // Motion off first: a still figure, so the fields show exactly the edited value.
    await page.locator(`${pane} ${MOTION}`).selectOption('off');
    const re = page.locator(`${pane} ${RE}`), im = page.locator(`${pane} ${IM}`);
    const before = [await re.inputValue(), await im.inputValue()];
    // The map spans Re −1.2..1.2 over 240 px and Im 1.05..3.05 over 200 px: (60, 40) is Re −0.6, Im 2.65 — valid.
    await page.locator(`${pane} ${MAP}`).click({ position: { x: 60, y: 40 } });
    await page.waitForTimeout(300);
    const after = [await re.inputValue(), await im.inputValue()];
    expect(after[0], `Re did not follow the click (${before[0]} -> ${after[0]})`).not.toBe(before[0]);
    expect(Number(after[0])).toBeCloseTo(-0.6, 1);
    expect(Number(after[1])).toBeCloseTo(2.65, 1);
  });

  test('a value below the fractal edge is lifted onto it, with its reason', async ({ composer }) => {
    await composer.boot(`?preset=${encodeURIComponent('Necklace Breathing Pearls')}`);
    await composer.openTab('composer');
    const page = composer.page;
    await page.locator(`${pane} ${MOTION}`).selectOption('off');
    const note = page.locator(`${pane} .sl-row-note:has-text("lifted onto the edge")`);
    await expect(note, 'the lift note is shown before any lift').toBeHidden();
    const im = page.locator(`${pane} ${IM}`);
    await im.fill('1.0');
    await im.press('Enter');
    await page.waitForTimeout(300);
    await expect(note, 'a value below the edge was taken without its reason').toBeVisible();
    // the edge at Re 0 is Im 2.0; lifted means above it, never the typed 1.0
    expect(Number(await im.inputValue())).toBeGreaterThan(1.9);
  });

  test('New random genome changes the flame and adds a History entry', async ({ composer }) => {
    await composer.boot(`?preset=${encodeURIComponent('Flame Spiral Bloom')}`);
    await composer.openTab('composer');
    const page = composer.page;
    const genome = page.locator(`${pane} [aria-label="Genome"]`);
    await expect(genome).toHaveValue('spiralBloom');
    await composer.openTab('history');
    // ⚠️ `:visible` — History pre-creates its ten tiles and HIDES the empty ones, so a bare count reads 10 always.
    const tilesBefore = await page.locator(`${SEL.historyTile}:visible`).count();
    await composer.openTab('composer');
    await page.locator(`${pane} [aria-label="New random genome"]`).click();
    await page.waitForTimeout(500);
    await expect(genome, 'the genome did not change').not.toHaveValue('spiralBloom');
    await expect(page.locator(`${pane} [aria-label="Genome"] option:text-is("Your own")`)).toHaveCount(1);
    // History: one more tile — `pushSnapshot()` is the only way to add history.
    // History: the NEWEST visible tile is the entry (History holds ten, newest last, so a full History keeps its
    // count — the label is the assertion). `pushSnapshot()` is the only way to add history.
    await composer.openTab('history');
    await expect(page.locator(`${SEL.historyTile}:visible .sl-history-tile-label`).last(),
      'no History entry after a new random genome').toContainText('before a new random genome');
    expect(await page.locator(`${SEL.historyTile}:visible`).count()).toBe(Math.min(10, tilesBefore + 1));
  });

  test('the Motion rows appear by mode', async ({ composer }) => {
    await composer.boot(`?preset=${encodeURIComponent('Necklace Loop')}`);
    await composer.openTab('composer');
    const page = composer.page;
    await expect(page.locator(row('Loop Time')), 'POSITIVE ANCHOR: no Loop Time row on a looping necklace').toBeVisible();
    await expect(page.locator(row('Breathe Time'))).toHaveCount(0);
    await page.locator(`${pane} ${MOTION}`).selectOption('breathe');
    await expect(page.locator(row('Breathe Time'))).toBeVisible();
    await expect(page.locator(row('Loop Time'))).toHaveCount(0);
    await page.locator(`${pane} ${MOTION}`).selectOption('route');
    await expect(page.locator(row('Route Time'))).toBeVisible();
    await expect(page.locator(`${pane} .sl-row-note:has-text("The Route sets the shape")`)).toBeVisible();
    await expect(page.locator(`${pane} ${RE}`), 'the μ fields take edits during a Route').toBeDisabled();
    // a gasket offers Endless flow and no Loop
    await page.locator(`${pane} [aria-label="Kind"]`).selectOption('gasket');
    await expect(page.locator(`${pane} ${MOTION} option[value="flow"]`)).toHaveCount(1);
    await expect(page.locator(`${pane} ${MOTION} option[value="loop"]`)).toHaveCount(0);
    expect(composer.consoleErrors, composer.consoleErrors.join('\n')).toHaveLength(0);
  });
});

/*
 * Phase 52 (`52.6`) — importing a `.flame` file through the Lab's own Import: the picker (one checkbox per flame, the
 * substituted variations named), and the preset a chosen flame becomes (its credit, its own camera, the clean base).
 * ⚠️ `iteratedcheck` §L7 proves the READER; this proves the route a user takes — the file input, the dialog, the load.
 */
const FLAME_FILE = '<flames name="spec pack">'
  + '<flame name="Spec_Triangle" nick="specartist" size="100 100" center="0 0" scale="40" rotate="0">'
  + '<xform weight="1" color="0" coefs="0.5 0 0 0.5 0 0.5" linear="1"/>'
  + '<xform weight="1" color="0.5" coefs="0.5 0 0 0.5 -0.43 -0.25" linear="1"/>'
  + '<xform weight="1" color="1" coefs="0.5 0 0 0.5 0.43 -0.25" linear="1"/></flame>'
  + '<flame name="Spec_Unknown" size="100 100" center="0 0" scale="40">'
  + '<xform weight="1" color="0" coefs="0.5 0 0 0.5 0 0" spherical="0.5" no_such_var="0.5"/>'
  + '<xform weight="1" color="1" coefs="0.5 0 0 0.5 0.5 0" linear="1"/></flame>'
  // a flame that contracts onto one point: the health check must offer it UNTICKED, saying why
  + '<flame name="Spec_Dot" size="100 100" center="0 0" scale="40">'
  + '<xform weight="1" color="0" coefs="0.01 0 0 0.01 0.2 0.1" linear="1"/>'
  + '<xform weight="1" color="1" coefs="0.01 0 0 0.01 0.2 0.1" linear="1"/></flame></flames>';
const PICKER = '[role="dialog"][aria-label="Import flames"]';

test.describe('Phase 52 — importing a .flame file', () => {
  async function openPicker(composer: { page: import('@playwright/test').Page; openLab(): Promise<void> }): Promise<void> {
    await composer.openLab();
    const page = composer.page;
    const chooserPromise = page.waitForEvent('filechooser');
    await page.locator(SEL.importButton).click();
    const chooser = await chooserPromise;
    // `Buffer`, not a typed array — see `importPresetJSON` in the fixture for why (Playwright base64-encodes the payload)
    const nodeBuffer = (globalThis as unknown as { Buffer: { from(s: string, enc: string): unknown } }).Buffer;
    await chooser.setFiles({ name: 'spec_pack.flame', mimeType: 'application/xml', buffer: nodeBuffer.from(FLAME_FILE, 'utf8') as Uint8Array });
    await expect(page.locator(PICKER), 'no flame picker opened for a .flame file').toBeVisible();
  }

  test('the picker lists every flame, names the substituted variation, and imports only the ticked one', async ({ composer }) => {
    await composer.boot(`?testhook=1&preset=${encodeURIComponent('Cylinder')}`);
    const page = composer.page;
    await openPicker(composer);
    const boxes = page.locator(`${PICKER} input[type="checkbox"]`);
    await expect(boxes).toHaveCount(3);
    await expect(page.locator(`${PICKER}`), 'the unsupported variation is not named').toContainText('replaced by Linear: no_such_var');
    // the health check: a flame that would be black is offered unticked, with its reason
    await expect(page.locator(`${PICKER} input[aria-label="Import Spec_Triangle"]`), 'POSITIVE ANCHOR: a healthy flame is not ticked').toBeChecked();
    await expect(page.locator(`${PICKER} input[aria-label="Import Spec_Dot"]`), 'a flame that collapses to a dot is offered ticked').not.toBeChecked();
    await expect(page.locator(`${PICKER} label:has(input[aria-label="Import Spec_Dot"])`)).toContainText('Probably black');
    await page.locator(`${PICKER} input[aria-label="Import Spec_Unknown"]`).uncheck();
    await page.locator(`${PICKER} button:text-is("Import")`).click();
    await expect(page.locator(PICKER)).toHaveCount(0);
    await expect.poll(async () => (await composer.hook())?.presetName, { timeout: 10_000 }).toBe('Spec Triangle');
    // the preset is a flame with its own camera and its credit; the clean base's particle count
    await composer.openTab('composer');
    await expect(page.locator(`${pane} .sl-section-title:text-is("Flame")`)).toBeVisible();
    await expect(page.locator(`${pane} .sl-row-note:text-is("The flame's own camera")`), 'the flame\'s camera was not kept').toBeVisible();
    await expect(page.locator(`${pane} [aria-label="Auto-fit the flame"]`)).toBeVisible();
    // a still import fills itself in: Refill on at the importer's default (the fixed points alone read sparse)
    await expect(page.locator(`${row('Refill')} .sl-vfx-value`),
      'an imported still flame does not start with Refill on').toHaveText('1.20 / s');
    expect((await composer.hook())?.particleCount).toBe(150000);
    await expect(page.locator(SEL.presetTile('Spec Triangle')), 'the ticked flame is not in the library').toHaveCount(1);
    await expect(page.locator(SEL.presetTile('Spec Unknown')), 'the UNticked flame was imported').toHaveCount(0);
    expect(composer.consoleErrors, composer.consoleErrors.join('\n')).toHaveLength(0);
  });

  test('None then Import imports nothing; Cancel imports nothing', async ({ composer }) => {
    await composer.boot(`?testhook=1&preset=${encodeURIComponent('Cylinder')}`);
    const page = composer.page;
    await expect.poll(async () => (await composer.hook())?.presetName, { timeout: 10_000 }).toBe('Cylinder');
    await openPicker(composer);
    await page.locator(`${PICKER} button:text-is("None")`).click();
    await expect(page.locator(`${PICKER} input[type="checkbox"]:checked`)).toHaveCount(0);
    await page.locator(`${PICKER} button:text-is("Import")`).click();
    await openPicker(composer);
    await expect(page.locator(`${PICKER} input[type="checkbox"]:checked`), 'POSITIVE ANCHOR: a fresh picker starts with every healthy flame ticked').toHaveCount(2);
    await page.locator(`${PICKER} button:text-is("Cancel")`).click();
    await page.waitForTimeout(600);
    expect((await composer.hook())?.presetName, 'a cancelled or empty flame import changed the preset').toBe('Cylinder');
    // the LIBRARY, not only the loaded preset: several flames are a bundle, which adds without loading
    await expect(page.locator(SEL.presetTile('Cylinder')), 'POSITIVE ANCHOR: no tile for the library preset Cylinder').toHaveCount(1);
    await expect(page.locator('.pg-tile[data-preset^="Spec "]'), 'a cancelled or empty flame import added presets').toHaveCount(0);
    expect(composer.consoleErrors, composer.consoleErrors.join('\n')).toHaveLength(0);
  });
});

/*
 * Phase 53 (`53.1`–`53.3`) — the Barr operators BREATHE, and the systematic names. `deformcheck` §P proves the motion in
 * Node (bit-exact at wobble 0; each operator moves the figure; the clamp dwells); this proves what only the panel shows:
 * the six rows exist on any figure (here a flame), an edit reaches the readouts (the rate reads as a PERIOD), and the
 * pointer to the curve's own Copy Twist appears on a curve and nowhere else.
 */
test.describe('Phase 53 — Twist, Taper and Bend breathe', () => {
  const vfx = SEL.tabPane('visual-fx');
  const vrow = (label: string): string => `${vfx} .sl-vfx-row:has(> .sl-vfx-label:text-is("${label}"))`;

  test('the six breathing rows exist on a flame, and an edit reaches the readouts', async ({ composer }) => {
    await composer.boot(`?testhook=1&preset=${encodeURIComponent('Flame Sierpinski Kaleidoscope')}`);
    await composer.openTab('visual-fx');
    const page = composer.page;
    for (const l of ['Twist Wobble', 'Twist Rate', 'Taper Wobble', 'Taper Rate', 'Bend Wobble', 'Bend Rate']) {
      await expect(page.locator(vrow(l)), `no "${l}" row in Visual FX`).toHaveCount(1);
    }
    // the retired names are gone (the systematic names, owner 2026-11-27)
    for (const l of ['Sway', 'Flare', 'Temper', 'Stretch']) await expect(page.locator(vrow(l)), `"${l}" is back`).toHaveCount(0);
    await expect(page.locator(vrow('Offset Wobble')), 'POSITIVE ANCHOR: the renamed Offset breathing row').toHaveCount(1);
    const wobbleZ = page.locator(`${vrow('Twist Wobble')} input.sl-vfx-slider`).nth(2);
    const rateZ = page.locator(`${vrow('Twist Rate')} input.sl-vfx-slider`).nth(2);
    await wobbleZ.fill('0.5');
    await rateZ.fill('0.6');
    await expect(page.locator(`${vrow('Twist Wobble')}`)).toContainText('±0.50 turns');
    await expect(page.locator(`${vrow('Twist Rate')}`), 'the rate does not read as a period').toContainText(/\d+(\.\d+)?\s*s/);
    // the pointer is for a curve only
    await expect(page.locator(`${vfx} .sl-vfx-note:has-text("Copy Twist")`)).toBeHidden();
    expect(composer.consoleErrors, composer.consoleErrors.join('\n')).toHaveLength(0);
  });

  test('on a self-similar curve, Deformation points to the Composer\'s own Copy Twist', async ({ composer }) => {
    // `Curve Scroll`: the dragon (a twistable rule) with NOTHING animated — built once. `Curve Fold` breathes its twist,
    // which rebuilds the curve continually and saturates the page under software GL (measured: a 180 s timeout).
    // ⚠️ A CURVE figure makes every Lab tab slow under software GL — measured 2026-11-27: Visual FX opens in ~97 s and
    // the Composer in ~63 s, and the SAME ~105 s with the pre-Phase-53 `visual-fx.ts` swapped in (A/B), so it is the
    // environment, not this phase. Hence the longer budget for this one test.
    test.setTimeout(420_000);
    await composer.boot(`?testhook=1&preset=${encodeURIComponent('Curve Scroll')}`);
    await composer.openTab('visual-fx');
    const page = composer.page;
    await expect(page.locator(`${vfx} .sl-vfx-note:has-text("Copy Twist")`), 'no pointer to the curve\'s Copy Twist').toBeVisible();
    await composer.openTab('composer');
    await expect(page.locator(`${SEL.tabPane('composer')} .sl-vfx-row:has(> .sl-vfx-label:text-is("Copy Twist"))`),
      'the curve\'s Twist is not named Copy Twist').toHaveCount(1);
    await expect(page.locator(`${SEL.tabPane('composer')} .sl-vfx-row:has(> .sl-vfx-label:text-is("Copy Twist Wobble"))`)).toHaveCount(1);
    expect(composer.consoleErrors, composer.consoleErrors.join('\n')).toHaveLength(0);
  });
});
