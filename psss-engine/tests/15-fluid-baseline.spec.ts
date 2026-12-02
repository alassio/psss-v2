import { test, expect, type Browser } from '@playwright/test';
import { SEL } from './composer-fixture.ts';

/*
 * ============================================================================================
 * Phase 54 `54.2` — THE IMAGE BASELINE for Fluid Feedback (TransMap style 6). ON DEMAND ONLY.
 * ============================================================================================
 *
 * ⚠️ **WHY A PICTURE BASELINE: the particle golden hash CANNOT SEE STYLE 6 AT ALL.** It hashes particle positions, colours and
 * channels; Fluid Feedback moves PIXELS of the trail image. Phase 54 adds terms to that pixel loop, and `54.D9` requires
 * every pre-54 preset to stay bit-identical — so this hashes the presented canvas of every LIVE style-6 preset.
 *
 * ⚠️ **SKIPPED UNLESS `PSSS_FLUID_BASELINE` IS SET, AND THE SKIP IS NOT A PASS.** The hashes are a property of ONE machine's
 * GPU, driver and ANGLE build; a repository-wide expectation would fail everywhere else. Modes:
 *   PSSS_FLUID_BASELINE=write  PSSS_FLUID_FILE=<json>   record (on the engine BEFORE a change)
 *   PSSS_FLUID_BASELINE=check  PSSS_FLUID_FILE=<json>   reproduce every hash, bit for bit
 *   PSSS_FLUID_SEED=scale                                 CALIBRATION: inject `flOff · 1.0001` (shader patch in the page);
 *   PSSS_FLUID_SEED=trail                                 CALIBRATION (Phase 55): the trail decay × 1.0001 — for presets without Fluid Feedback
 *                                                         a `check` run MUST then FAIL — run it after every change to this file
 *
 * ⚠️ **REPRODUCIBILITY IS BOUGHT, NOT ASSUMED (Phase 54 P0).** A stepped clock (`requestAnimationFrame` replaced before load,
 * dt = 1000/60 exactly), a SEEDED `Math.random`, a STEPPED `performance.now()` and a FRESH browser context per preset. Without
 * the last three, `Julia Cardioid Loop` differed run to run — by wall-clock time, and by state carried across page loads.
 *
 * ⚠️ **A DIFFERENCE IN A FULL RUN IS A CANDIDATE, NOT A VERDICT — re-run it ALONE (rules §5).** Measured 2026-11-30: after the
 * Phase 54 build, `Julia Cardioid Loop` differed in the 14-preset run (all 4 marks, ≈ 1 % mean) and reproduced the pre-54
 * baseline BIT FOR BIT when run alone (`PSSS_FLUID_PRESETS="Julia Cardioid Loop"`), twice. Its moving figure depends on state
 * a long session carries even across fresh contexts; the other 13 are bit-identical in the full run.
 *
 * The preset list is DERIVED, not typed: every library preset where style 6 is live (`isStyleActive` + TransMap enabled — the
 * `applyFluidFeedbackState` predicate), via `PSSS_FLUID_PRESETS` (comma list) or the census JSON the write run stores.
 */
// ⚠️ No Node TYPES in the specs (`check:specs` has none — the fixture reaches `Buffer` the same way): `process` through
// `globalThis`, `fs` through an import whose specifier is not a literal, typed to the two calls used.
const ENV = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env;
type Fs = { readFileSync(p: string, e: 'utf8'): string; writeFileSync(p: string, d: string): void };
const NODE_FS = 'node:fs';
const loadFs = async (): Promise<Fs> => (await import(/* @vite-ignore */ NODE_FS)) as Fs;
const MODE = ENV.PSSS_FLUID_BASELINE;
// The baseline file and, for `write`, the preset list are REQUIRED settings (no default path: the file is one machine's
// record and lives outside the repository).
const FILE = ENV.PSSS_FLUID_FILE ?? '';
const SEED = ENV.PSSS_FLUID_SEED;
const MARKS = [30, 120, 300, 600];
const FLOFF = 'vec2 flOff = texture(uFluidField, vUv).rg * uLayerWeight.z * uAmplify * 50.0;';

async function capture(browser: Browser, name: string): Promise<{ hash: string; mean: number; lit: number }[]> {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.addInitScript(({ seed, floff }) => {
    let q: FrameRequestCallback[] = [];
    let t = 0;
    let st = 0x9e3779b9;
    Math.random = () => { st = (st + 0x6D2B79F5) >>> 0; let z = st; z = Math.imul(z ^ (z >>> 15), z | 1); z ^= z + Math.imul(z ^ (z >>> 7), z | 61); return ((z ^ (z >>> 14)) >>> 0) / 4294967296; };
    performance.now = () => t;
    const W = window as unknown as Record<string, unknown>;
    W.requestAnimationFrame = (cb: FrameRequestCallback) => { q.push(cb); return q.length; };
    W.__fbq = () => q.length;
    W.__fbstep = (n: number) => { for (let i = 0; i < n; i++) { const c = q; q = []; t += 1000 / 60; for (const f of c) f(t); } };
    if (seed === 'trail') {
      // Phase 55 calibration: the trail decay changed by 0.01 % — the same shader source builds both decay programs.
      const P = WebGL2RenderingContext.prototype as unknown as Record<string, (...a: unknown[]) => unknown>;
      const o = P.shaderSource!;
      P.shaderSource = function (this: WebGL2RenderingContext, sh: unknown, src: unknown) {
        const s = (src as string).replace('c.rgb * (1.0 - uFade)', 'c.rgb * (1.0 - uFade) * 1.0001');
        return o.call(this, sh, s);
      };
    }
    if (seed === 'scale') {
      const P = WebGL2RenderingContext.prototype as unknown as Record<string, (...a: unknown[]) => unknown>;
      const o = P.shaderSource!;
      P.shaderSource = function (this: WebGL2RenderingContext, sh: unknown, src: unknown) {
        const s = (src as string).replace(floff, floff.replace('* 50.0;', '* 50.0 * 1.0001;'));
        return o.call(this, sh, s);
      };
    }
    W.__fbread = () => {
      const c = document.querySelector<HTMLCanvasElement>('#canvas')!;
      const gl = c.getContext('webgl2')!;
      const w = c.width, h = c.height, px = new Uint8Array(w * h * 4);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
      let hsh = 2166136261 >>> 0, sum = 0, lit = 0;
      for (let i = 0; i < px.length; i += 4) {
        const y = (px[i]! + px[i + 1]! + px[i + 2]!) / 3; sum += y; if (y > 8) lit++;
        for (let k = 0; k < 3; k++) { hsh ^= px[i + k]!; hsh = Math.imul(hsh, 16777619) >>> 0; }
      }
      return { hash: `${w}x${h}:${hsh.toString(16)}`, mean: +(sum / (w * h)).toFixed(3), lit: +(100 * lit / (w * h)).toFixed(2) };
    };
  }, { seed: SEED ?? '', floff: FLOFF });
  await page.goto(`/?preset=${encodeURIComponent(name)}`, { waitUntil: 'load' });
  await page.locator(SEL.labButton).waitFor({ state: 'visible', timeout: 60_000 });
  await page.waitForFunction(() => ((window as unknown as { __fbq: () => number }).__fbq() > 0), undefined, { timeout: 60_000 });
  const out: { hash: string; mean: number; lit: number }[] = [];
  let done = 0;
  for (const m of MARKS) {
    out.push(await page.evaluate((k) => {
      const w = window as unknown as { __fbstep: (n: number) => void; __fbread: () => { hash: string; mean: number; lit: number } };
      w.__fbstep(k);
      return w.__fbread();
    }, m - done));
    done = m;
  }
  await ctx.close();
  return out;
}

test.describe('Phase 54 — the Fluid Feedback image baseline (on demand)', () => {
  test.skip(!MODE || !FILE, 'on demand only: set PSSS_FLUID_BASELINE=write|check and PSSS_FLUID_FILE=<json> (machine-specific hashes — a skip is not a pass)');
  test.setTimeout(60 * 60_000);

  test('every live style-6 preset reproduces its recorded canvas, bit for bit', async ({ browser }) => {
    const fs = await loadFs();
    const names: string[] = ENV.PSSS_FLUID_PRESETS
      ? ENV.PSSS_FLUID_PRESETS.split(',')
      : MODE === 'check'
        ? Object.keys(JSON.parse(fs.readFileSync(FILE, 'utf8')).presets)
        : [];   // write: PSSS_FLUID_PRESETS names the presets to record
    expect(names.length, 'no presets to capture').toBeGreaterThan(0);
    const got: Record<string, unknown> = {};
    for (const n of names) got[n] = await capture(browser, n);
    if (MODE === 'write') {
      fs.writeFileSync(FILE, JSON.stringify({ written: new Date().toISOString(), marks: MARKS, presets: got }, null, 1));
      return;
    }
    const want = JSON.parse(fs.readFileSync(FILE, 'utf8')).presets as Record<string, { hash: string; mean: number; lit: number }[]>;
    const diffs: string[] = [];
    for (const n of names) {
      const a = want[n]!, b = got[n] as { hash: string; mean: number; lit: number }[];
      a.forEach((x, i) => { if (x.hash !== b[i]!.hash) diffs.push(`${n} @${MARKS[i]}: mean ${x.mean}→${b[i]!.mean}, lit ${x.lit}→${b[i]!.lit}`); });
    }
    expect(diffs, `${diffs.length} of ${names.length * MARKS.length} captures differ from the baseline`).toEqual([]);
  });
});
