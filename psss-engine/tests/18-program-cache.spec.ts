import { test, expect } from './composer-fixture.ts';

/*
 * ============================================================================================
 * Phase 56 (`56.B1`) — the program cache in a real WebGL2 context: a reused program is a FRESH program.
 * ============================================================================================
 *
 * ⚠️ **No checker can see GL state**, and this is the one correctness risk of the cache: uniform values live ON THE
 * PROGRAM, a newly linked program has every uniform at 0, and an owner that relies on that default (a flag written only
 * when a feature is on) would draw differently on a program its predecessor had set. So the clauses below read the
 * uniforms back through `gl.getUniform` after a reuse. The module is imported from the dev server — the SAME module
 * instance the app runs (`/src/core/gl-program.ts`), never a copy.
 *
 * ⚠️ **Every clause has its defect shown first**: the reset clause reads the RELEASED program before reuse (it still
 * holds the values — what a reuse without `resetUniforms` would hand back), so the zero reading after reuse is a
 * measurement of the reset and not of a program that never held anything. ⚠️ **NO `data-testid` — EVER.**
 */

/** The dev server's URL of the module the app itself runs (passed INTO the page — an evaluated function cannot see this file's constants — and a variable, so `tsc` does not try to resolve it). */
const GL_PROGRAM_URL = '/src/core/gl-program.ts';

const PROBE_VS = `#version 300 es
in vec2 aPos;
uniform mat4 uM;
uniform float uA[3];
void main() { gl_Position = uM * vec4(aPos, uA[0] + uA[1] + uA[2], 1.0); }`;
const PROBE_FS = `#version 300 es
precision highp float;
uniform float uF;
uniform vec3 uV;
uniform int uI;
uniform sampler2D uS;
out vec4 o;
void main() { o = vec4(uV * uF, float(uI)) + texture(uS, vec2(0.5)); }`;

test.describe('Phase 56 — the program cache', () => {
  test('a reused program comes back with every uniform at 0, exclusively, and the cache is bounded', async ({ composer }) => {
    await composer.boot(`?preset=${encodeURIComponent('Cylinder')}`);
    const r = await composer.page.evaluate(async ({ vs, fs, url }) => {
      const M = await import(/* @vite-ignore */ url);
      const gl = document.createElement('canvas').getContext('webgl2')!;
      const p1 = M.compileProgram(gl, vs, fs, 'probe');
      gl.useProgram(p1);
      const L = (n: string) => gl.getUniformLocation(p1, n)!;
      gl.uniform1f(L('uF'), 5); gl.uniform3f(L('uV'), 1, 2, 3); gl.uniform1i(L('uI'), 7); gl.uniform1i(L('uS'), 3);
      gl.uniformMatrix4fv(L('uM'), false, new Float32Array(16).fill(2)); gl.uniform1fv(L('uA[0]'), [4, 5, 6]);
      const read = (p: WebGLProgram) => {
        const g = (n: string) => { const v = gl.getUniform(p, gl.getUniformLocation(p, n)!); return typeof v === 'number' ? v : Array.from(v as ArrayLike<number>); };
        return { uF: g('uF'), uV: g('uV'), uI: g('uI'), uS: g('uS'), uM: g('uM'), uA1: g('uA[1]') };
      };
      M.releaseProgram(gl, p1);
      const beforeReuse = read(p1);                       // the defect a reuse WITHOUT the reset would hand back
      const p2 = M.compileProgram(gl, vs, fs, 'probe');
      const afterReuse = read(p2);
      const p3 = M.compileProgram(gl, vs, fs, 'probe');   // p2 is still held: must NOT be handed out again
      // bound: release more distinct programs than the limit; the first one released must be deleted
      const extra: WebGLProgram[] = [];
      for (let i = 0; i < M.PROGRAM_CACHE_LIMIT + 4; i++) extra.push(M.compileProgram(gl, vs, fs, `probe ${i}`));
      const ev0 = M.PROGRAM_CACHE_STATS.evictions;
      for (const p of extra) M.releaseProgram(gl, p);
      return {
        same: p1 === p2, distinct: p3 !== p2, beforeReuse, afterReuse,
        evicted: M.PROGRAM_CACHE_STATS.evictions - ev0, firstGone: !gl.isProgram(extra[0]!), lastKept: gl.isProgram(extra[extra.length - 1]!),
      };
    }, { vs: PROBE_VS, fs: PROBE_FS, url: GL_PROGRAM_URL });
    expect(r.same, 'the identical program was not reused from the cache').toBe(true);
    expect(r.beforeReuse.uF, 'POSITIVE ANCHOR: the released program still holds its values (what a reuse without the reset returns)').toBe(5);
    expect(r.beforeReuse.uI).toBe(7);
    expect(r.afterReuse, 'a reused program does not come back in a fresh program\'s state').toEqual({
      uF: 0, uV: [0, 0, 0], uI: 0, uS: 0, uM: new Array(16).fill(0), uA1: 0,
    });
    expect(r.distinct, 'a program held by one owner was handed to a second').toBe(true);
    expect(r.evicted, 'released programs beyond PROGRAM_CACHE_LIMIT were not evicted').toBeGreaterThanOrEqual(4);
    expect(r.firstGone, 'the least recently released program was kept past the limit').toBe(true);
    expect(r.lastKept, 'the most recently released program was evicted').toBe(true);
    expect(composer.consoleErrors, composer.consoleErrors.join('\n')).toHaveLength(0);
  });

  test('walking presets reuses programs, and every frame still draws', async ({ composer }) => {
    await composer.boot(`?preset=${encodeURIComponent('Cylinder')}&testhook=1`);
    const page = composer.page;
    const stats = () => page.evaluate(async (url) => {
      const M = await import(/* @vite-ignore */ url);
      return { ...M.PROGRAM_CACHE_STATS };
    }, GL_PROGRAM_URL);
    await page.waitForTimeout(1500);
    const s0 = await stats();
    for (const key of ['ArrowRight', 'ArrowLeft', 'ArrowRight', 'ArrowLeft']) {
      await page.locator('body').press(key);
      await page.waitForTimeout(700);
    }
    const s1 = await stats();
    expect(s1.hits - s0.hits, 'switching back and forth between two presets reused no program').toBeGreaterThan(0);
    const hook = await page.evaluate(() => (window as unknown as { __psss?: { lastFrameError: string | null } }).__psss);
    expect(hook, 'POSITIVE ANCHOR: the test hook is present').toBeTruthy();
    expect(hook!.lastFrameError, 'a frame threw after the switches').toBeNull();
    expect(composer.consoleErrors, composer.consoleErrors.join('\n')).toHaveLength(0);
  });
});
