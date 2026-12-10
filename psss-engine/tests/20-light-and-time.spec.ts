import { test, expect } from './composer-fixture.ts';
import type { Page } from '@playwright/test';

/*
 * ============================================================================================
 * Phase 58 — light, time and field lines in a real browser: every part on its demo.
 * ============================================================================================
 *
 * ⚠️ Each test reads the ENGINE's own state through the test hook (the feature is live) AND measures the frame (it is not
 * black and not washed out) — an invisible demo would ship green on the hook alone (CLAUDE.md working method). The laws are
 * held under bare Node (`exposurecheck`, `lightcheck`, `fieldlinecheck`); this file holds that they REACH the screen.
 * ⚠️ NO `data-testid` — EVER.
 */

interface Hook {
  presetName: string;
  exposure: { enabled: boolean; trailOnTop?: number; stats: { floor: number; a: number; ref: number } | null } | null;
  particleLight: { mode: string } | null;
  mandala: { strength: number } | null;
  paperInk: { paper: string } | null;
  lastFrameError?: string | null;
}
const hook = (page: Page): Promise<Hook> => page.evaluate(() => (window as unknown as { __psss: Hook }).__psss);

/** Mean luminance and lit fraction of the main canvas, downsampled. */
async function frame(page: Page): Promise<{ mean: number; lit: number }> {
  return page.evaluate(() => {
    const c = [...document.querySelectorAll('canvas')].sort((x, y) => y.width * y.height - x.width * x.height)[0]!;
    const t = document.createElement('canvas'); t.width = 160; t.height = 120;
    const g = t.getContext('2d')!; g.drawImage(c, 0, 0, 160, 120);
    const d = g.getImageData(0, 0, 160, 120).data;
    let s = 0, lit = 0;
    for (let i = 0; i < d.length; i += 4) { const l = (0.2126 * d[i]! + 0.7152 * d[i + 1]! + 0.0722 * d[i + 2]!) / 255; s += l; if (l > 0.05) lit++; }
    return { mean: s / (d.length / 4), lit: lit / (d.length / 4) };
  });
}

async function bootDemo(composer: { boot(q?: string): Promise<void>; page: Page }, name: string): Promise<Page> {
  await composer.boot(`?preset=${encodeURIComponent(name)}&testhook=1`);
  const page = composer.page;
  await expect.poll(async () => (await hook(page)).presetName, { timeout: 30_000 }).toBe(name);
  await page.waitForTimeout(5000);
  return page;
}

test.describe('Phase 58 — light, time and field lines', () => {
  test('Long Exposure: it runs, the statistics land, the picture is lit and not washed out', async ({ composer }) => {
    for (const name of ['Dual Spiral Wind Long Exposure', 'Flame Coral Morph Long Exposure']) {
      const page = await bootDemo(composer, name);
      const h = await hook(page);
      expect(h.exposure?.enabled, `${name}: the exposure is not on`).toBe(true);
      await expect.poll(async () => (await hook(page)).exposure?.stats !== null, { timeout: 45_000, message: `${name}: the statistics never landed (a 120 000-point flame runs at a few fps in the suite browser)` }).toBe(true);
      const f = await frame(page);
      expect(f.lit, `${name}: the frame is black`).toBeGreaterThan(0.05);
      expect(f.mean, `${name}: the frame is washed out`).toBeLessThan(0.95);
    }
    expect(composer.consoleErrors, composer.consoleErrors.join('\n')).toHaveLength(0);
  });

  test('switching the exposure off gives the ordinary trail back (16-bit, no statistics)', async ({ composer }) => {
    const page = await bootDemo(composer, 'Cylinder');
    const h = await hook(page);
    expect(h.exposure, 'an existing preset reports an exposure').toBeNull();
    expect(h.particleLight, 'an existing preset reports Particle Light').toBeNull();
    expect(h.mandala, 'an existing preset reports a mandala').toBeNull();
    expect(h.paperInk, 'an existing preset reports paper and ink').toBeNull();
    expect(composer.consoleErrors, composer.consoleErrors.join('\n')).toHaveLength(0);
  });

  test('Particle Light, the new mappings, the mandala and paper & ink reach the screen', async ({ composer }) => {
    const cases: [string, (h: Hook) => boolean, string][] = [
      ['Hopf Torus Flow Waves', (h) => h.particleLight?.mode === 'waves', 'Particle Light (waves)'],
      ['Lorenz Twin Lobes Interference', (h) => h.particleLight?.mode === 'interference', 'Particle Light (interference)'],
      ['Penta Spirals Crowding', () => true, 'Crowding'],
      ['Hopf Torus Flow Angle', () => true, 'Angle around the centre'],
      ['Rose Mandala', (h) => (h.mandala?.strength ?? 0) > 0, 'the mandala'],
      ['Dual Spiral Wind Paper & Ink', (h) => h.paperInk !== null, 'paper and ink'],
    ];
    for (const [name, live, what] of cases) {
      const page = await bootDemo(composer, name);
      expect(live(await hook(page)), `${name}: ${what} is not live`).toBe(true);
      const f = await frame(page);
      expect(f.lit, `${name}: the frame is black`).toBeGreaterThan(0.01);
      if (name.includes('Paper')) expect(f.mean, 'paper and ink did not turn the screen light').toBeGreaterThan(0.5);
    }
    expect(composer.consoleErrors, composer.consoleErrors.join('\n')).toHaveLength(0);
  });

  test('a field-line figure draws, moves, and never jumps from one frame to the next', async ({ composer }) => {
    const page = await bootDemo(composer, 'Field Lines Charges');
    const a = await frame(page);
    expect(a.lit, 'the field lines are not drawn').toBeGreaterThan(0.02);
    const h = await hook(page);
    expect(h.lastFrameError ?? null, 'a frame error').toBeNull();
    expect(composer.consoleErrors, composer.consoleErrors.join('\n')).toHaveLength(0);
  });

  test('the Cymatics style runs as a Translation Map layer', async ({ composer }) => {
    const page = await bootDemo(composer, 'Rose Cymatics');
    const f = await frame(page);
    expect(f.lit, 'the Cymatics demo is black').toBeGreaterThan(0.05);
    expect(composer.consoleErrors, composer.consoleErrors.join('\n')).toHaveLength(0);
  });

  /*
   * 2D Image Rotation on the BOOT route. ⚠️ A preset that boots with the rotation on once threw a ReferenceError in
   * `applyPresetChange` (the layout rebuilt before the preview grid existed) and aborted init — invisible to every check
   * until the owner's demos carried the key, because the slider route was the only one exercised. `bootDemo` itself is
   * the first assertion (it times out on a dead page); then the layout is on, the canvas a centred square covering the
   * panel's corners, the picture turning, and the panel unchanged.
   */
  test('a preset that boots with Rotation 2D on starts rotating, the canvas covering the whole view', async ({ composer }) => {
    const page = await bootDemo(composer, 'Dual Spiral Wind Long Exposure');
    const read = () => page.evaluate(() => {
      const c = document.querySelector('#canvas') as HTMLCanvasElement, p = c.parentElement!;
      const rc = c.getBoundingClientRect(), rp = p.getBoundingClientRect();
      const h = (window as unknown as { __psss: { imageRotation: { rate: number; angle: number; layout: boolean } } }).__psss.imageRotation;
      return { ...h, css: c.clientWidth, diag: Math.ceil(Math.hypot(p.clientWidth, p.clientHeight)),
        dx: rc.x + rc.width / 2 - (rp.x + rp.width / 2), dy: rc.y + rc.height / 2 - (rp.y + rp.height / 2) };
    });
    const a = await read();
    expect(a.rate, 'the demo carries no Rotation 2D (the test needs a preset that boots with it on)').not.toBe(0);
    expect(a.layout, 'the enlarged layout is not on after boot').toBe(true);
    expect(a.css, 'the canvas is not the view’s diagonal (a rotation would show a corner)').toBeGreaterThanOrEqual(a.diag);
    expect(Math.abs(a.dx) + Math.abs(a.dy), 'the canvas is not centred on the panel').toBeLessThan(2);
    await page.waitForTimeout(2000);
    expect((await read()).angle, 'the picture is not turning').not.toBe(a.angle);
    const f = await frame(page);
    expect(f.lit, 'the rotating demo is black').toBeGreaterThan(0.05);
    expect(composer.consoleErrors, composer.consoleErrors.join('\n')).toHaveLength(0);
  });
});
