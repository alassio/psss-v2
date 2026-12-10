import { test, expect, SEL } from './composer-fixture.ts';
import type { Page } from '@playwright/test';

/*
 * ============================================================================================
 * Phase 57 — the Mixer's Compare A | B in a real browser: two engine halves, frame-locked.
 * ============================================================================================
 *
 * ⚠️ **The frame lock is the subject** (`57.D7`): both halves must show the same synthetic time, the same elapsed time and
 * the same frame instant, read IN ONE EVALUATION of the parent (both iframes are same-origin on the dev server, so their
 * test hooks are read synchronously, within one frame) — two separate reads could straddle a frame and prove nothing.
 * ⚠️ **Every lock clause is shown FAILING first on a seeded defect**: one half restarted one frame late (a command sent
 * to that half alone), after which the same reading must report a mismatch. ⚠️ **NO `data-testid` — EVER.**
 */

const pane = SEL.tabPane('mixer');
const COMPARE = `${pane} button[aria-label="Compare A and B side by side"]`;

/** Pick a deck through its hidden `<select>` — what the deck picker itself does (rules §8 *Mixer*). */
async function pickDeck(page: Page, deck: 0 | 1, name: string): Promise<void> {
  await page.evaluate(({ sel, deck, name }) => {
    const s = document.querySelectorAll<HTMLSelectElement>(sel)[deck]!;
    s.value = name;
    s.dispatchEvent(new Event('change'));
  }, { sel: `${pane} select.sl-dropdown`, deck, name });
}

interface Half { time: number; elapsed: number; abs: number; running: boolean; paused: boolean; starts: number }
/** Both halves' clocks, read in ONE evaluation (one task, one frame). */
async function halves(page: Page): Promise<[Half, Half] | null> {
  return page.evaluate(() => {
    const fs = [...document.querySelectorAll<HTMLIFrameElement>('.psss-compare iframe')];
    if (fs.length !== 2) return null;
    const read = (f: HTMLIFrameElement) => {
      const h = (f.contentWindow as unknown as { __psss?: { elapsedTime: number; compare: { time: number; lastFrameAbs: number; running: boolean; paused: boolean; starts: number } | null } }).__psss;
      if (!h?.compare) return null;
      return { time: h.compare.time, elapsed: h.elapsedTime, abs: h.compare.lastFrameAbs, running: h.compare.running, paused: h.compare.paused, starts: h.compare.starts };
    };
    const a = read(fs[0]!), b = read(fs[1]!);
    return a && b ? [a, b] as [Half, Half] : null;
  });
}

/*
 * ⚠️ Every wait for a start, pause or resume allows 30 s: the headless test browser gives this page only ~7–20 frames a
 * second with two engines in it (measured median gaps 50–150 ms, stalls over 1 s), and an event applies on a frame —
 * a resume took 7 s in a probe while both halves stayed exactly in step. A real browser runs at the display's rate.
 */
/*
 * ⚠️ The lock is the SYNTHETIC time (start + frames × step), the elapsed time and the start count, EXACTLY equal, read in
 * one evaluation: a half that started one frame late reads one step behind. ⚠️ **The frame instant is NOT compared**: both
 * halves draw on the SAME animation frame of the page, so their last frame instants are the same frame whether they are in
 * step or not — the reading only differs by the two documents' own clocks (measured 0.5 ms, then 1.4 ms: a 1 ms tolerance
 * on it failed lock-perfect readings, the intermittent "not in step" of the first runs).
 */
const locked = (h: [Half, Half]): boolean => h[0].time === h[1].time && h[0].elapsed === h[1].elapsed
  && h[0].starts === h[1].starts;

/** The two halves' canvases as RGBA bytes (preserveDrawingBuffer is on under a harness — rules §2). */
async function pixels(page: Page): Promise<[number[], number[]]> {
  return page.evaluate(() => {
    const grab = (f: HTMLIFrameElement) => {
      const doc = f.contentDocument!;
      const c = [...doc.querySelectorAll('canvas')].sort((x, y) => y.width * y.height - x.width * x.height)[0]!;
      const t = doc.createElement('canvas'); t.width = 96; t.height = 108;
      const g = t.getContext('2d')!; g.drawImage(c, 0, 0, 96, 108);
      return Array.from(g.getImageData(0, 0, 96, 108).data);
    };
    const fs = [...document.querySelectorAll<HTMLIFrameElement>('.psss-compare iframe')];
    return [grab(fs[0]!), grab(fs[1]!)] as [number[], number[]];
  });
}

async function openCompare(composer: { boot(q?: string): Promise<void>; openTab(id: string): Promise<void>; page: Page }, a: string, b: string): Promise<Page> {
  await composer.boot(`?preset=${encodeURIComponent(a)}&testhook=1`);
  await composer.openTab('mixer');
  const page = composer.page;
  await pickDeck(page, 0, a);
  await pickDeck(page, 1, b);
  await page.locator(COMPARE).click();
  await expect(page.locator('.psss-compare iframe'), 'the compare view did not open with two halves').toHaveCount(2);
  let last = '';
  try {
    await expect.poll(async () => { const h = await halves(page); last = JSON.stringify(h); return !!h && h.every((x) => x.running) && locked(h); },
      { timeout: 30_000 }).toBe(true);
  } catch { throw new Error(`the halves never ran in step; the last reading: ${last}`); }
  return page;
}

test.describe('Phase 57 — Mixer Compare A | B', () => {
  test('the button is disabled with its reason until both decks hold a preset', async ({ composer }) => {
    await composer.boot(`?preset=${encodeURIComponent('Cylinder')}&testhook=1`);
    await composer.openTab('mixer');
    const page = composer.page;
    await expect(page.locator(COMPARE), 'POSITIVE ANCHOR: the Compare button is shown').toBeVisible();
    await expect(page.locator(COMPARE), 'enabled with Deck B empty').toBeDisabled();
    await expect(page.locator(`${pane} .sl-mix-note:text-is("Pick a preset for both decks to compare them.")`)).toBeVisible();
    await pickDeck(page, 1, 'Quader');
    await expect(page.locator(COMPARE), 'still disabled with both decks set').toBeEnabled();
    expect(composer.consoleErrors, composer.consoleErrors.join('\n')).toHaveLength(0);
  });

  test('A = B: both halves are frame-locked, identical at a pause, and the lock clause fails on a one-frame offset', async ({ composer }) => {
    const page = await openCompare(composer, 'Cylinder', 'Cylinder');
    await expect(page.locator('.psss-compare-divider'), 'the divider is missing').toBeVisible();
    await expect(page.locator('.psss-compare-label'), 'the two name labels are missing').toHaveCount(2);
    const lab = await page.evaluate(() => (window as unknown as { __psss: { labSuspended: boolean } }).__psss.labSuspended);
    expect(lab, 'the Lab kept drawing behind the compare view').toBe(true);
    // the lock, over ~40 readings spread across a few seconds
    let reads = 0, bad = 0, firstBad = '';
    for (let i = 0; i < 40; i++) {
      const h = await halves(page);
      if (h) { reads++; if (!locked(h)) { if (bad === 0) firstBad = JSON.stringify(h); bad++; } }
      await page.waitForTimeout(60);
    }
    expect(reads, 'POSITIVE ANCHOR: the halves were readable').toBeGreaterThan(30);
    expect(bad, `readings where the two halves were not on the same frame; the first: ${firstBad}`).toBe(0);
    // identical pictures at a pause
    await page.keyboard.press(' ');
    await expect.poll(async () => (await halves(page))?.every((h) => h.paused) ?? false, { timeout: 30_000 }).toBe(true);
    await page.waitForTimeout(300);
    const [pa, pb] = await pixels(page);
    const differ = pa.filter((v, i) => v !== pb[i]).length;
    expect(pa.some((v, i) => i % 4 !== 3 && v > 8), 'POSITIVE ANCHOR: the paused picture is not black').toBe(true);
    expect(differ, 'two identical presets do not draw identical pictures').toBe(0);
    const ph = await halves(page);
    expect(ph && locked(ph), 'the halves paused on different frames').toBe(true);
    // SEEDED DEFECT: restart ONE half alone, one frame later than the other could — the same clause must now fail
    await page.keyboard.press(' ');
    await page.evaluate(() => {
      const f = document.querySelectorAll<HTMLIFrameElement>('.psss-compare iframe')[1]!;
      f.contentWindow!.postMessage({ type: 'psss-compare-restart', startAt: performance.timeOrigin + performance.now() + 200 }, '*');
    });
    await page.waitForTimeout(600);
    const sh = await halves(page);
    expect(sh && !locked(sh), 'CALIBRATION: a half restarted on its own was still reported as locked').toBe(true);
    expect(composer.consoleErrors, composer.consoleErrors.join('\n')).toHaveLength(0);
  });

  test('A ≠ B: the paused halves differ — the instrument can see a difference', async ({ composer }) => {
    const page = await openCompare(composer, 'Cylinder', 'Quader');
    await page.keyboard.press(' ');
    await expect.poll(async () => (await halves(page))?.every((h) => h.paused) ?? false, { timeout: 30_000 }).toBe(true);
    await page.waitForTimeout(300);
    const [pa, pb] = await pixels(page);
    expect(pa.filter((v, i) => v !== pb[i]).length, 'two different presets drew the same picture').toBeGreaterThan(1000);
  });

  test('Space pauses and resumes both; R restarts both in step', async ({ composer }) => {
    const page = await openCompare(composer, 'Cylinder', 'Quader');
    await page.keyboard.press(' ');
    await expect.poll(async () => (await halves(page))?.every((h) => h.paused) ?? false, { timeout: 30_000 }).toBe(true);
    const p1 = await halves(page);
    await page.waitForTimeout(400);
    const p2 = await halves(page);
    expect(p1 && p2 && p1[0].time === p2[0].time && p1[1].time === p2[1].time, 'a paused half kept advancing').toBe(true);
    expect(p2 && p2[0].time === p2[1].time, 'the halves paused at different times').toBe(true);
    await page.keyboard.press(' ');
    await expect.poll(async () => (await halves(page))?.every((h) => h.running) ?? false, { timeout: 30_000 }).toBe(true);
    const before = (await halves(page))!;
    await page.keyboard.press('r');
    // Both restarted and in step (30 s, as every start poll here: two engines compiling under suite load); then held.
    let last = '';
    await expect.poll(async () => {
      const h = await halves(page);
      last = JSON.stringify(h);
      return !!h && h[0].starts > before[0].starts && h[1].starts > before[1].starts && h.every((x) => x.running) && locked(h);
    }, { timeout: 30_000, message: 'the halves did not come back in step after R' }).toBe(true);
    const after = (await halves(page))!;
    expect(locked(after), `the halves fell out of step after R: ${JSON.stringify(after)} (the poll's last: ${last})`).toBe(true);
    expect(after[0].elapsed, 'R did not restart from the beginning').toBeLessThan(before[0].elapsed + 0.0001 + 1);
  });

  /*
   * ⚠️ NO moving-flame test here, deliberately: two 120 000-point flames take 2.5–4+ minutes to settle in the headless test
   * browser (it passed once, identical, then timed out under load) — a test whose outcome follows machine load. The flame
   * pacing freeze (`57.D10`) is held, with its seeded defect, by `checks/comparecheck.mjs` §C, deterministically under Node.
   */
  test('Deck A is the LIVE preset — an unsaved Visual FX change is compared — unless Deck A is picked in the Mixer', async ({ composer }) => {
    // owner 2026-12-07: "I want that the exact current preset is used as A (unless it is freshly selected in the Mixer tab)"
    await composer.boot(`?preset=${encodeURIComponent('Cylinder')}&testhook=1`);
    const page = composer.page;
    const stored = await page.evaluate(() => (window as unknown as { __psss: { filmLook: string } }).__psss.filmLook);
    await composer.openTab('visual-fx');
    await composer.expandGroups('visual-fx');
    const look = page.locator(`${SEL.tabPane('visual-fx')} .sl-vfx-row:has(> .sl-vfx-label:text-is("Look")) select`).first();
    const options = await look.locator('option').evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value));
    const edited = options.find((v) => v && v !== stored && v !== 'Customize')!;
    expect(edited, 'POSITIVE ANCHOR: a film look other than the stored one exists').toBeTruthy();
    await look.selectOption(edited);
    await composer.openTab('mixer');
    await pickDeck(page, 1, 'Quader');
    await page.locator(COMPARE).click();
    await expect.poll(async () => (await halves(page))?.every((h) => h.running) ?? false, { timeout: 30_000 }).toBe(true);
    const halfLook = () => page.evaluate(() => {
      const f = document.querySelectorAll<HTMLIFrameElement>('.psss-compare iframe')[0]!;
      return (f.contentWindow as unknown as { __psss: { filmLook: string } }).__psss.filmLook;
    });
    expect(await halfLook(), 'the unsaved Visual FX change was not compared — Deck A was the stored preset').toBe(edited);
    await page.keyboard.press('Escape');
    // a Deck A picked IN the Mixer is the stored preset — and the probe can tell the two apart
    await pickDeck(page, 0, 'Cylinder');
    await page.locator(COMPARE).click();
    await expect.poll(async () => (await halves(page))?.every((h) => h.running) ?? false, { timeout: 30_000 }).toBe(true);
    expect(await halfLook(), 'a Deck A picked in the Mixer did not compare the stored preset').toBe(stored);
    expect(composer.consoleErrors, composer.consoleErrors.join('\n')).toHaveLength(0);
  });

  test('a preset imported during the session can be picked as a Mixer deck (the lists are live)', async ({ composer }) => {
    await composer.boot(`?preset=${encodeURIComponent('Cylinder')}&testhook=1`);
    await composer.openLab();   // `exportPresetText` clicks the Lab header's Export, invisible while the grid shows
    const body = JSON.parse(await composer.exportPresetText());
    body.metadata.name = 'Spec Imported Deck';
    const name = await composer.importPresetJSON(JSON.stringify(body));
    await composer.openTab('mixer');
    const page = composer.page;
    const options = await page.evaluate(({ sel, name }) => [...document.querySelectorAll<HTMLSelectElement>(sel)]
      .slice(0, 2).map((s) => [...s.options].some((o) => o.value === name)), { sel: `${pane} select.sl-dropdown`, name });
    expect(options, `the imported "${name}" is missing from the deck lists (a construction-time snapshot)`).toEqual([true, true]);
    await pickDeck(page, 1, name);
    await expect(page.locator(COMPARE), 'the imported preset could not be chosen as Deck B').toBeEnabled();
    expect(composer.consoleErrors, composer.consoleErrors.join('\n')).toHaveLength(0);
  });

  test('R restarts the current preset from the beginning and keeps an unsaved change', async ({ composer }) => {
    await composer.boot(`?preset=${encodeURIComponent('Cylinder')}&testhook=1`);
    const page = composer.page;
    const hook = () => page.evaluate(() => (window as unknown as { __psss: { elapsedTime: number; filmLook: string } }).__psss);
    const stored = (await hook()).filmLook;
    await composer.openTab('visual-fx');
    await composer.expandGroups('visual-fx');
    const look = page.locator(`${SEL.tabPane('visual-fx')} .sl-vfx-row:has(> .sl-vfx-label:text-is("Look")) select`).first();
    const edited = (await look.locator('option').evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value)))
      .find((v) => v && v !== stored && v !== 'Customize')!;
    await look.selectOption(edited);
    await page.waitForTimeout(2500);
    const before = await hook();
    expect(before.elapsedTime, 'POSITIVE ANCHOR: the clock has been running').toBeGreaterThan(1.5);
    await page.keyboard.press('r');
    await page.waitForTimeout(300);
    const after = await hook();
    expect(after.elapsedTime, 'R did not restart the clock').toBeLessThan(1);
    expect(after.filmLook, 'R lost the unsaved change (it restarted the STORED preset)').toBe(edited);
    expect(composer.consoleErrors, composer.consoleErrors.join('\n')).toHaveLength(0);
  });

  test('ESC and a click each return to the Mixer, and the Lab draws again', async ({ composer }) => {
    const page = await openCompare(composer, 'Cylinder', 'Quader');
    await page.keyboard.press('Escape');
    await expect(page.locator('.psss-compare'), 'ESC left the compare view open').toHaveCount(0);
    await expect(page.locator(COMPARE), 'not back on the Mixer tab after ESC').toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { __psss: { labSuspended: boolean } }).__psss.labSuspended), 'the Lab stayed suspended').toBe(false);
    await page.locator(COMPARE).click();
    await expect.poll(async () => (await halves(page))?.every((h) => h.running) ?? false, { timeout: 30_000 }).toBe(true);
    await page.locator('.psss-compare').click({ position: { x: 200, y: 200 } });
    await expect(page.locator('.psss-compare'), 'a click left the compare view open').toHaveCount(0);
    expect(composer.consoleErrors, composer.consoleErrors.join('\n')).toHaveLength(0);
  });
});
