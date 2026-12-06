/**
 * @file Phase 54 `54.3` — **the slow LEVEL of the fluid current, for Fluid Feedback's `level: 'auto'`.**
 *
 * Reads the shared velocity field (never writes it — `54.D10`), reduces it on the GPU to a 64² map of each 8×8 block's MEAN
 * MAGNITUDE (`|v|`, so opposite wakes do not cancel), reads that 64² map back ASYNCHRONOUSLY (PIXEL_PACK + fence, polled —
 * rules §2: no synchronous `readPixels` on the per-frame path; `lencheck`) every `EVERY` frames, and keeps
 *   L ← 0.85 · L + 0.15 · p95(covered blocks)        covered = above 1 % of the map's maximum
 * — the statistic Phase 54's P2 probe used, on a downsample (≈ 32 KB a read instead of the field's 2 MB). `L_REF`
 * (`fluid-feedback.ts`) is calibrated in THIS statistic.
 *
 * ⚠️ **One read in flight at a time, and the level is 0 until the first read lands** — the caller must treat 0 as "not yet
 * known" and keep the legacy gain (`gainFor`), so the first frames of an auto layer are never multiplied by an infinity.
 * ⚠️ Invariant 1: `dispose()` releases every handle, the fence included.
 */
import { compileProgram, releaseProgram } from '../core/gl-program.ts';

const SRC = 512, DST = 64, BLOCK = SRC / DST;
const EVERY = 10;
/**
 * ⚠️ **THE LEVEL'S TIME CONSTANT, AND WHY IT IS SLOW** (owner report 2026-12-01, measured on `Fluid Feedback Bloom Rain`):
 * at ≈ 1 s the level followed the figure's own speed changes — 0.027 … 0.053 within 8 s — so the flow BREATHED every few
 * seconds. At 6 s it averages them; a preset change still starts from the first reading (`reset`).
 */
export const LEVEL_TAU_S = 6;
/** The gain glides toward each new reading over this time constant instead of jumping (`smoothGain`). */
export const GAIN_TAU_S = 0.5;

const VS = `#version 300 es
precision highp float;
in vec2 a_pos;
out vec2 v_uv;
void main() { v_uv = a_pos * 0.5 + 0.5; gl_Position = vec4(a_pos, 0.0, 1.0); }`;

const FS = `#version 300 es
precision highp float;
uniform sampler2D u_field;
in vec2 v_uv;
out vec4 fragColor;
void main() {
  ivec2 base = ivec2(gl_FragCoord.xy) * ${BLOCK};
  float s = 0.0;
  for (int y = 0; y < ${BLOCK}; y++) {
    for (int x = 0; x < ${BLOCK}; x++) {
      s += length(texelFetch(u_field, base + ivec2(x, y), 0).rg);
    }
  }
  fragColor = vec4(s / ${BLOCK * BLOCK}.0, 0.0, 0.0, 1.0);
}`;

export class FluidLevel {
  private gl: WebGL2RenderingContext | null = null;
  private prog: WebGLProgram | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private vbo: WebGLBuffer | null = null;
  private tex: WebGLTexture | null = null;
  private fbo: WebGLFramebuffer | null = null;
  private pack: WebGLBuffer | null = null;
  private sync: WebGLSync | null = null;
  private uField: WebGLUniformLocation | null = null;
  private readonly buf = new Float32Array(DST * DST * 4);
  private frame = 0;
  private L = 0;
  private g = 0;

  init(gl: WebGL2RenderingContext): void {
    this.gl = gl;
    this.prog = compileProgram(gl, VS, FS, 'Fluid level reduce');
    this.uField = gl.getUniformLocation(this.prog, 'u_field');
    this.vao = gl.createVertexArray();
    this.vbo = gl.createBuffer();
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(this.prog, 'a_pos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    this.tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, DST, DST, 0, gl.RGBA, gl.HALF_FLOAT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.bindTexture(gl.TEXTURE_2D, null);
    this.fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  dispose(): void {
    const gl = this.gl;
    if (!gl) return;
    if (this.prog) releaseProgram(gl, this.prog);
    if (this.vao) gl.deleteVertexArray(this.vao);
    if (this.vbo) gl.deleteBuffer(this.vbo);
    if (this.tex) gl.deleteTexture(this.tex);
    if (this.fbo) gl.deleteFramebuffer(this.fbo);
    if (this.pack) gl.deleteBuffer(this.pack);
    if (this.sync) gl.deleteSync(this.sync);
    this.prog = this.vao = this.vbo = this.tex = this.fbo = this.pack = this.sync = null;
    this.gl = null;
  }

  /** Forget the level (a preset change): the next reads rebuild it from nothing. */
  reset(): void { this.L = 0; this.g = 0; this.frame = 0; }

  /** The slow level, 0 until the first read has landed. */
  level(): number { return this.L; }

  /**
   * The gain `L_ref / L` an auto layer multiplies the raw current by — `null` while the level is unknown, so the caller keeps
   * the legacy expression for those frames instead of dividing by zero. ⚠️ **Called ONCE PER FRAME, with the frame's
   * duration**: the gain GLIDES toward `L_ref / L` (`smoothGain`). It used to jump at every reading (every 10 frames), and at
   * the levelled strength's offsets of hundreds of pixels a 2–3 % step is a visible twitch six times a second (measured:
   * +10 % picture change on the reading frames, the frame-to-frame series 3× as uneven as without the level).
   */
  gainFor(lRef: number, dtMs: number): number | null {
    if (!(this.L > 0)) return null;
    this.g = smoothGain(this.g, lRef / this.L, dtMs);
    return this.g;
  }

  /** Once per frame while an auto layer is live. Collects a finished read, and issues a new one every `EVERY` frames. */
  update(field: WebGLTexture | null): void {
    const gl = this.gl;
    if (!gl || !this.prog || !field) return;
    this.collect(gl);
    if (++this.frame % EVERY !== 0 || this.sync) return;
    const savedFbo = gl.getParameter(gl.FRAMEBUFFER_BINDING) as WebGLFramebuffer | null;
    const savedVp = gl.getParameter(gl.VIEWPORT) as Int32Array;
    const savedProg = gl.getParameter(gl.CURRENT_PROGRAM) as WebGLProgram | null;
    const blend = gl.isEnabled(gl.BLEND);
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.viewport(0, 0, DST, DST);
    gl.useProgram(this.prog);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, field);
    gl.uniform1i(this.uField, 0);
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);
    if (!this.pack) {
      this.pack = gl.createBuffer();
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pack);
      gl.bufferData(gl.PIXEL_PACK_BUFFER, this.buf.byteLength, gl.STREAM_READ);
    } else {
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pack);
    }
    gl.readPixels(0, 0, DST, DST, gl.RGBA, gl.FLOAT, 0);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    this.sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, savedFbo);
    gl.viewport(savedVp[0]!, savedVp[1]!, savedVp[2]!, savedVp[3]!);
    gl.useProgram(savedProg);
    if (blend) gl.enable(gl.BLEND);
  }

  private collect(gl: WebGL2RenderingContext): void {
    if (!this.sync || !this.pack) return;
    if (gl.getSyncParameter(this.sync, gl.SYNC_STATUS) !== gl.SIGNALED) return;
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pack);
    gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, this.buf);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    gl.deleteSync(this.sync);
    this.sync = null;
    const p95 = levelStatistic(this.buf, 4);
    if (p95 > 0) this.L = this.L > 0 ? emaToward(this.L, p95, EVERY * 1000 / 60, LEVEL_TAU_S) : p95;
  }
}

/** One exponential step from `prev` toward `target` over `dtMs`, time constant `tauS` (a pure function, `fluidcheck`). */
export function emaToward(prev: number, target: number, dtMs: number, tauS: number): number {
  const a = 1 - Math.exp(-Math.max(0, dtMs) / 1000 / tauS);
  return prev + (target - prev) * a;
}

/** The gain's glide: the first value is taken as is, after that `GAIN_TAU_S`. */
export function smoothGain(prev: number, target: number, dtMs: number): number {
  return prev > 0 ? emaToward(prev, target, dtMs, GAIN_TAU_S) : target;
}

/**
 * The level statistic, exported so `fluidcheck` can hold it on synthetic data: the 95th percentile of the block magnitudes
 * above 1 % of their maximum (`stride` = components per block in `data`, the magnitude in component 0).
 */
export function levelStatistic(data: ArrayLike<number>, stride: number): number {
  let mx = 0;
  const n = Math.floor(data.length / stride);
  for (let i = 0; i < n; i++) { const v = data[i * stride]!; if (Number.isFinite(v) && v > mx) mx = v; }
  if (mx <= 0) return 0;
  // ⚠️ A REUSED typed scratch, sorted in place (invariant 8): this runs six times a second, and a fresh array plus a
  // comparator sort each time was garbage the frame loop paid for in collection pauses (owner report 2026-12-01).
  if (scratch.length < n) scratch = new Float32Array(n);
  let m = 0;
  for (let i = 0; i < n; i++) { const v = data[i * stride]!; if (Number.isFinite(v) && v > mx * 0.01) scratch[m++] = v; }
  const cov = scratch.subarray(0, m);
  cov.sort();
  return cov[Math.floor(0.95 * (m - 1))]!;
}
let scratch = new Float32Array(4096);
