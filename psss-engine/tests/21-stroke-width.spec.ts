import { test, expect, type TestHook } from './composer-fixture.ts';

/*
 * ============================================================================================
 * Phase 59 — the Curvature stroke-width driver in the BROWSER (spec `Checks` → Browser).
 * ============================================================================================
 *
 * Three clauses of the spec's browser line, each with its instrument named:
 *
 *   §21.1  each of the two demos (`59.D9`) boots clean and lit — the frame, not the console.
 *   §21.2  the demo's own page ROUND-TRIPS the driver through the picker: the stored `channelDriver`
 *          of `Rose Pen Line` loads into the picker at boot, an edit commits to state and mirrors
 *          back, and switching back restores it.
 *   §21.3  the driver is HIDDEN on a flame preset and VISIBLE on a wave figure (59.D6's picker rule).
 *
 * ⚠️ **§21.2 DELIBERATELY USES NO PIXELS, AND THAT IS A MEASURED DECISION, NOT A SHORTCUT.** Eight
 * probe rounds (2026-12-15, `dbg-stroke*.mjs`, `dbg-frozen.mjs`) tried to carry a
 * frame-width clause — "the stroke is measurably thicker on a long run than at a tight bend" — and
 * every instrument failed on noise, not on signal:
 *   - whole-frame turning quartiles are CONFOUNDED by stroke overlap: on `Torus Knot Weight` the
 *     "curvy" quartile is where ribbons cross in projection (additive brightness reads as width),
 *     ratio 0.49–0.71 — the instrument measured ink concentration, not stroke;
 *   - the confound removed (walk each stroke, discard crossings and cap-width blobs), the signal is
 *     real but thin: quartile ratio 1.12 ± 0.075 (10 frames) on curvature against 1.00 ± 0.064
 *     (6 frames) under `index` — a 1.2σ difference, pose-scatter dominated;
 *   - mass widths and decile extremes were tried next and are worse (gradient-field background
 *     bias; bead-noise-dominated turning extremes);
 *   - the frozen-pose pixel diff (Speed 0) dies on churn: at the shipped Size Spread a FROZEN
 *     figure still changes 32.5% of its pixels per second, against a +0.047 switch effect.
 * The picture carries the modulation to the eye (the demos were seen when authored; the build
 * record holds the shots' numbers); the LAW is `checks/strokecheck.mjs` — 66 clauses, nine seeds.
 * What the browser alone can prove is the wiring below: the stored driver loads, the picker commits,
 * and §21.3's availability rule holds on the shipped pages.
 */

// Two demos: the third (`Torus Knot Weight`) was removed by the owner on 2026-12-15 after seeing it.
const DEMOS = ['Rose Pen Line', 'Field Lines Etching'];

test.describe('Phase 59 — the curvature stroke width in the browser', () => {
  /*
   * §21.1 — the three demos of 59.D9 boot clean and lit. `assertEngineDrew` is the fixture's own
   * black-frame separation (a failed shader compile links, binds and no-ops to black with a silent
   * console), and the hook adds the preset identity and the frame error.
   */
  for (const name of DEMOS) {
    test(`§21.1 ${name} boots clean and lit`, async ({ composer }) => {
      await composer.boot(`?preset=${encodeURIComponent(name)}&testhook=1`);
      await composer.assertEngineDrew();
      const hook = await composer.hook() as TestHook | null;
      expect(hook?.presetName, `the page did not come up on ${name}`).toBe(name);
      expect(hook?.lastFrameError, 'the engine reported a frame error').toBeNull();
      expect(hook?.particleCount ?? 0).toBeGreaterThan(0);
    });
  }

  /*
   * §21.2 — the demo's page round-trips the driver: the STORED `channelDriver` of `Rose Pen Line` loads
   * into the picker at boot, an edit commits to state and mirrors back, switching back restores it.
   * The picker is identified STRICTLY — the select carrying a `curvature` option (`paletteMapping`
   * carries `index` and `depth` but never `curvature`, so no other select in the pane can match) — and
   * every read and every write goes through the SAME finder, so the clause cannot be satisfied by
   * reading a different control than the one written. No pixels: see the header for the eight probe
   * rounds that measured why the frame cannot carry a width clause stably.
   */
  test('§21.2 the demo round-trips the curvature driver through the picker', async ({ composer }) => {
    await composer.boot('?preset=' + encodeURIComponent('Rose Pen Line') + '&testhook=1');
    await composer.assertEngineDrew();
    await composer.openLab();
    await composer.openTab('visual-fx');

    const driver = () => composer.page.evaluate(() => {
      const sels = [...document.querySelectorAll('.sl-tab-content [data-tab="visual-fx"] select')] as HTMLSelectElement[];
      const sel = sels.find((s) => [...s.options].some((o) => o.value === 'curvature'));
      if (!sel) throw new Error('driver picker not found on the demo page');
      return sel.value;
    });
    const setDriver = (to: string) => composer.page.evaluate((v) => {
      const sels = [...document.querySelectorAll('.sl-tab-content [data-tab="visual-fx"] select')] as HTMLSelectElement[];
      const sel = sels.find((s) => [...s.options].some((o) => o.value === 'curvature'));
      if (!sel) throw new Error('driver picker not found on the demo page');
      sel.value = v;
      sel.dispatchEvent(new Event('change', { bubbles: true }));
    }, to);

    expect(await driver(), 'the stored channelDriver of the demo did not load into the picker').toBe('curvature');
    await setDriver('index');
    await composer.page.waitForTimeout(400);
    expect(await driver(), 'the picker edit did not commit to state').toBe('index');
    await setDriver('curvature');
    await composer.page.waitForTimeout(400);
    expect(await driver(), 'switching back did not restore the driver').toBe('curvature');
  });

  /*
   * §21.3 — the picker's availability rule (59.D6): `curvature` is offered only where the figure is an
   * ordered line — hidden on a flame, offered on a wave figure. A flame page ALSO shows `flameColour`
   * (that driver's own availability answer), which is what identifies the driver picker among the
   * pane's many selects on the flame page.
   */
  test('§21.3 the driver is hidden on a flame and offered on a wave figure', async ({ composer }) => {
    await composer.boot('?preset=' + encodeURIComponent('Flame Coral Morph') + '&testhook=1');
    await composer.openLab();
    await composer.openTab('visual-fx');
    const flame = await composer.page.evaluate(() => {
      const sels = [...document.querySelectorAll('.sl-tab-content [data-tab="visual-fx"] select')] as HTMLSelectElement[];
      const sel = sels.find((s) => [...s.options].some((o) => o.value === 'flameColour'));
      if (!sel) return { found: false, curvature: false };
      return { found: true, curvature: [...sel.options].some((o) => o.value === 'curvature') };
    });
    expect(flame.found, 'the driver picker was not identified on the flame page').toBe(true);
    expect(flame.curvature, 'curvature is offered on a flame — 59.D6 says an unordered figure hides it').toBe(false);

    await composer.page.goto('/?preset=' + encodeURIComponent('Rose') + '&testhook=1', { waitUntil: 'load' });
    await composer.openLab();
    await composer.openTab('visual-fx');
    const wave = await composer.page.evaluate(() => {
      const sels = [...document.querySelectorAll('.sl-tab-content [data-tab="visual-fx"] select')] as HTMLSelectElement[];
      // strict: the driver picker is the select carrying BOTH `depth` (always offered) and `curvature`
      // (offered only on an ordered line). `paletteMapping` carries `depth` but never `curvature`.
      const sel = sels.find((s) => [...s.options].some((o) => o.value === 'depth')
        && [...s.options].some((o) => o.value === 'curvature'));
      return { found: !!sel, curvature: !!sel };
    });
    expect(wave.found, 'the driver picker was not identified on the wave page').toBe(true);
    expect(wave.curvature, 'curvature is hidden on a wave figure — 59.D6 says an ordered line offers it').toBe(true);
  });
});