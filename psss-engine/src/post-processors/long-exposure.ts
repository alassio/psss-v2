/**
 * Phase 58 `58.A` / `58.B` — the LONG EXPOSURE's GPU half: the exposure buffer, its statistics and the LOOK pass that
 * shows it. The laws are `core/exposure-law.ts`'s; this file owns only their GLSL and the buffers.
 *
 * The exposure is a separate RGBA32F buffer the warps never touch (the owner removed the warped mode after its probe:
 * a long trail that is warped AND blurred every frame dissolved into a wash). The preset's ordinary trail — its own warp
 * included — is drawn over it by Trail on Top (`look`). ⚠️ **No float BLENDING is needed**: the frame's
 *   deposits are the particle target AFTER the draws minus a snapshot taken right BEFORE them (`snapshotBefore`), and the
 *   accumulate pass writes `old·k + max(after − before, 0)` into the other half of a ping-pong — a shader, not a blend.
 *   That is exact for every pass order (warp first or last) and with the trail blur on, because it never reconstructs
 *   the faded trail, it measures it.
 *
 * ⚠️ **32-bit, not the trail's 16-bit**: at a 20 s half-life the per-frame fade is ~0.03 %, below a half float's
 * precision, so a 16-bit exposure would never fade — pixels would freeze. Without `EXT_color_buffer_float` the buffer
 * falls back to RGBA16F and says so once (`capability()`), never silently.
 *
 * ⚠️ Every pass SAVES and RESTORES the GL state it touches: `snapshotBefore` and `accumulate` run in the middle of the
 * frame's draws into the trail, which inherit the framebuffer, viewport, program and blend state (rules §2: a later draw
 * has been found relying on inherited state before).
 */
import { compileProgram, releaseProgram } from '../core/gl-program.ts';
import {
  exposureStats, glideStats, EXPOSURE_STATS_TAU_S, EXPOSURE_LIT_FRACTION, type ExposureStats,
} from '../core/exposure-law.ts';

const RED = 64;            // the statistics reduction's size (64² samples of the picture)
const STATS_EVERY = 15;    // frames between reads (~4 Hz at 60 fps, `58.D6`)

const VS = `#version 300 es
layout(location = 0) in vec2 a_pos;   // pinned: compileProgram hands out LINKED programs
out vec2 vUv;
void main() { vUv = a_pos * 0.5 + 0.5; gl_Position = vec4(a_pos, 0.0, 1.0); }`;

const COPY_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uSrc;
out vec4 o;
void main() { o = texture(uSrc, vUv); }`;

const ACC_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uOld;
uniform sampler2D uAfter;
uniform sampler2D uBefore;
uniform float uK;
out vec4 o;
void main() {
  vec4 dep = max(texture(uAfter, vUv) - texture(uBefore, vUv), vec4(0.0));
  vec4 v = texture(uOld, vUv) * uK + dep;
  // NaN / Inf containment (invariant 19): a feedback buffer at survival < 1 drains a non-finite value only slowly.
  if (any(isnan(v)) || any(isinf(v))) v = vec4(0.0);
  o = v;
}`;

/** The picture the log map is normalised by and shows: the exposure alone (the trail goes on top, `TOP`). */
const SOURCE_GLSL = `
uniform sampler2D uTrail;
uniform sampler2D uExp;
vec3 sourceAt(vec2 uv) { return max(texture(uExp, uv).rgb, vec3(0.0)); }
float lumOf(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }`;

const RED_FS = `#version 300 es
precision highp float;
in vec2 vUv;
${SOURCE_GLSL}
out vec4 o;
void main() { o = vec4(lumOf(sourceAt(vUv)), 0.0, 0.0, 1.0); }`;

/** The look: log-density with a black point (`exposure-law.ts` `logDensity`), the hue kept, the density colour mixed in. */
const LOOK_FS = `#version 300 es
precision highp float;
in vec2 vUv;
${SOURCE_GLSL}
uniform vec3 uStats;      // floor, a, ref
uniform float uMix;       // 58.B density colour, 0..1
uniform sampler2D uLut;   // the preset's palette, 256 x 1
uniform float uLutOn;
uniform float uTop;      // Trail on Top, 0..1
out vec4 o;
void main() {
  vec3 hdr = sourceAt(vUv);
  float L = lumOf(hdr);
  float fl = uStats.x, a = max(uStats.y, 1e-6), ref = max(uStats.z, fl + 1e-6);
  float v = L > fl ? clamp(log(1.0 + (L - fl) / a) / log(1.0 + (ref - fl) / a), 0.0, 1.0) : 0.0;
  vec3 hue = hdr / max(L, 1e-9);
  hue /= max(max(hue.r, max(hue.g, hue.b)), 1.0);
  vec3 own = hue * v;
  vec3 col = own;
  if (uLutOn > 0.5) col = mix(own, texture(uLut, vec2(v, 0.5)).rgb * v, clamp(uMix, 0.0, 1.0));
  // The probe's display mapping (p106c): the log value is a LINEAR light level, shown through the sRGB curve.
  vec3 outc = pow(max(col, vec3(0.0)), vec3(1.0 / 2.2));
  // Trail on Top (exposure-law.ts trailOnTopValue; NO BACKTICKS in this GLSL, invariant 18): the preset's ordinary trail, its warp included, laid over the exposure.
  outc += clamp(uTop, 0.0, 1.0) * (vec3(1.0) - exp(-max(texture(uTrail, vUv).rgb, vec3(0.0))));
  o = vec4(min(outc, vec3(1.0)), 1.0);
}`;

export interface ExposureCapability { float32: boolean; floatBlend: boolean; floatLinear: boolean }

interface Target { tex: WebGLTexture; fbo: WebGLFramebuffer }

export class LongExposure {
  private gl: WebGL2RenderingContext | null = null;
  private cap: ExposureCapability = { float32: false, floatBlend: false, floatLinear: false };
  private vao: WebGLVertexArrayObject | null = null;
  private vbo: WebGLBuffer | null = null;
  private progCopy: WebGLProgram | null = null;
  private progAcc: WebGLProgram | null = null;
  private progRed: WebGLProgram | null = null;
  private progLook: WebGLProgram | null = null;
  private exp: Target[] | null = null;
  private cur = 0;
  private before: Target | null = null;
  private lookOut: Target | null = null;
  private red: Target | null = null;
  private lut: WebGLTexture | null = null;
  private lutName = '';
  private hasLut = false;
  private pack: WebGLBuffer | null = null;
  private sync: WebGLSync | null = null;
  private readonly buf = new Float32Array(RED * RED * 4);
  private frame = 0;
  private sinceRead = 0;
  private stat: ExposureStats | null = null;
  private w = 0;
  private h = 0;
  private black: WebGLTexture | null = null;
  private reported = false;

  init(gl: WebGL2RenderingContext): void {
    this.gl = gl;
    this.cap = {
      float32: !!gl.getExtension('EXT_color_buffer_float'),
      floatBlend: !!gl.getExtension('EXT_float_blend'),
      floatLinear: !!gl.getExtension('OES_texture_float_linear'),
    };
  }

  /** What the GPU supports — `main.ts` decides from this whether WARPED can run (it needs all three) and reports once. */
  capability(): ExposureCapability { return { ...this.cap }; }


  /** Report the capability once in the console (`58.A`: never a silent fallback). */
  reportOnce(): void {
    if (this.reported) return;
    this.reported = true;
    const c = this.cap;
    console.debug(`[long exposure] 32-bit render targets ${c.float32 ? 'yes' : 'NO (16-bit fallback — long half-lives may not fade)'}, `
      + `float blending ${c.floatBlend ? 'yes' : 'no'}, float filtering ${c.floatLinear ? 'yes' : 'no'}`);
  }

  private ensureGl(): WebGL2RenderingContext | null {
    const gl = this.gl;
    if (!gl) return null;
    if (!this.vao) {
      this.vao = gl.createVertexArray();
      this.vbo = gl.createBuffer();
      gl.bindVertexArray(this.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.bindVertexArray(null);
    }
    return gl;
  }

  private prog(which: 'copy' | 'acc' | 'red' | 'look'): WebGLProgram {
    const gl = this.gl!;
    const make = (fs: string, label: string): WebGLProgram => compileProgram(gl, VS, fs, label);
    if (which === 'copy') return this.progCopy ??= make(COPY_FS, 'Long exposure copy');
    if (which === 'acc') return this.progAcc ??= make(ACC_FS, 'Long exposure accumulate');
    if (which === 'red') return this.progRed ??= make(RED_FS, 'Long exposure statistics');
    return this.progLook ??= make(LOOK_FS, 'Long exposure look');
  }

  private target(w: number, h: number, float32: boolean, filter: number): Target {
    const gl = this.gl!;
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    if (float32) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, w, h, 0, gl.RGBA, gl.FLOAT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    return { tex, fbo };
  }

  private drop(t: Target | null): void {
    if (!t || !this.gl) return;
    this.gl.deleteTexture(t.tex);
    this.gl.deleteFramebuffer(t.fbo);
  }

  /** (Re)allocate the full-resolution buffers for a `w × h` frame — lazily, only once the exposure is first used. */
  private ensureBuffers(w: number, h: number): void {
    const gl = this.ensureGl();
    if (!gl) return;
    if (this.exp && this.w === w && this.h === h) return;
    const saved = this.save(gl);
    this.freeBuffers();
    const f32 = this.cap.float32;
    // The exposure is read at exact texels (NEAREST): a 32-bit texture is not filterable without OES_texture_float_linear.
    this.exp = [this.target(w, h, f32, gl.NEAREST), this.target(w, h, f32, gl.NEAREST)];
    this.before = this.target(w, h, false, gl.NEAREST);
    this.lookOut = this.target(w, h, false, gl.LINEAR);
    this.red = this.target(RED, RED, false, gl.NEAREST);
    this.w = w; this.h = h; this.cur = 0;
    this.restore(gl, saved);
  }

  private freeBuffers(): void {
    if (this.exp) for (const t of this.exp) this.drop(t);
    this.drop(this.before); this.drop(this.lookOut); this.drop(this.red);
    this.exp = null; this.before = this.lookOut = this.red = null;
  }

  /** Forget everything painted and every statistic — a preset change, a toggle, a resize. */
  reset(): void {
    this.stat = null;
    this.frame = 0;
    this.sinceRead = 0;
    const gl = this.gl;
    if (!gl || !this.exp) return;
    const saved = this.save(gl);
    for (const t of this.exp) { gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
    this.restore(gl, saved);
  }

  /** The statistics the look is normalised by (`null` until the first read has landed). */
  stats(): ExposureStats | null { return this.stat ? { ...this.stat } : null; }

  /** `58.B` — upload the preset's palette as a 256 × 1 table (`null` / `'none'` = no palette: density colour unavailable). */
  setPalette(name: string, lut: Uint8Array | null): void {
    const gl = this.ensureGl();
    if (!gl) return;
    if (name === this.lutName && (lut !== null) === this.hasLut) return;
    this.lutName = name;
    this.hasLut = lut !== null;
    if (!lut) return;
    if (!this.lut) this.lut = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    const prevTex = gl.getParameter(gl.TEXTURE_BINDING_2D) as WebGLTexture | null;
    gl.bindTexture(gl.TEXTURE_2D, this.lut);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, lut);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindTexture(gl.TEXTURE_2D, prevTex);
  }

  /** Does the preset have a palette the density colour can use? */
  hasPalette(): boolean { return this.hasLut; }

  /** UNWARPED, step 1: copy the particle target as it is right before the frame's draws into it. */
  snapshotBefore(src: WebGLTexture, w: number, h: number): void {
    const gl = this.ensureGl();
    if (!gl) return;
    this.ensureBuffers(w, h);
    if (!this.before) return;
    const saved = this.save(gl);
    this.pass(gl, this.prog('copy'), this.before.fbo, w, h, [['uSrc', src]]);
    this.restore(gl, saved);
  }

  /** UNWARPED, step 2: `exposure = exposure·k + max(after − before, 0)`, after the frame's last draw into the trail. */
  accumulate(after: WebGLTexture, k: number, w: number, h: number): void {
    const gl = this.ensureGl();
    if (!gl || !this.exp || !this.before) return;
    const saved = this.save(gl);
    const src = this.exp[this.cur]!, dst = this.exp[1 - this.cur]!;
    const p = this.prog('acc');
    gl.useProgram(p);
    gl.uniform1f(gl.getUniformLocation(p, 'uK'), Number.isFinite(k) ? Math.min(1, Math.max(0, k)) : 0);
    this.pass(gl, p, dst.fbo, w, h, [['uOld', src.tex], ['uAfter', after], ['uBefore', this.before.tex]]);
    this.cur = 1 - this.cur;
    this.restore(gl, saved);
  }

  /** The exposure buffer (unwarped mode), for the look and the diagnostics. */
  exposureTexture(): WebGLTexture | null { return this.exp ? this.exp[this.cur]!.tex : null; }

  /**
   * Once per frame while the exposure is on: collect a finished statistics read, and issue a new one every
   * `STATS_EVERY` frames — a 64² reduction of the picture's luminance read back through a PIXEL_PACK buffer and a fence
   * (rules §2: never a synchronous `readPixels` on the per-frame path). The statistics glide (`EXPOSURE_STATS_TAU_S`).
   */
  updateStats(w: number, h: number, dtSeconds: number): void {
    const gl = this.ensureGl();
    if (!gl) return;
    this.ensureBuffers(w, h);
    this.sinceRead += Math.max(0, dtSeconds);
    this.collect(gl);
    if (++this.frame % STATS_EVERY !== 0 || this.sync || !this.red) return;
    const saved = this.save(gl);
    this.pass(gl, this.prog('red'), this.red.fbo, RED, RED, this.sourceBindings(this.blackTex(gl)));
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.red.fbo);
    if (!this.pack) {
      this.pack = gl.createBuffer();
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pack);
      gl.bufferData(gl.PIXEL_PACK_BUFFER, this.buf.byteLength, gl.STREAM_READ);
    } else {
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pack);
    }
    gl.readPixels(0, 0, RED, RED, gl.RGBA, gl.FLOAT, 0);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    this.sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    this.restore(gl, saved);
  }

  private collect(gl: WebGL2RenderingContext): void {
    if (!this.sync || !this.pack) return;
    if (gl.getSyncParameter(this.sync, gl.SYNC_STATUS) !== gl.SIGNALED) return;
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pack);
    gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, this.buf);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    gl.deleteSync(this.sync);
    this.sync = null;
    const s = exposureStats(this.buf, 4);
    if (s) this.stat = glideStats(this.stat, s, this.sinceRead, EXPOSURE_STATS_TAU_S);
    this.sinceRead = 0;
  }

  /**
   * The look pass: the trail (plus the exposure when unwarped) through the log-density map, the density colour mixed
   * in — into an internal 16-bit target whose texture `main.ts` hands to the existing bloom / grade / blit path.
   * Before the first statistics have landed the trail's own maximum is unknown, so a provisional normalisation is used.
   */
  look(trail: WebGLTexture, mix: number, top: number, w: number, h: number): WebGLTexture {
    const gl = this.ensureGl();
    if (!gl) return trail;
    this.ensureBuffers(w, h);
    if (!this.lookOut) return trail;
    const saved = this.save(gl);
    const p = this.prog('look');
    gl.useProgram(p);
    const s = this.stat ?? { floor: 0, a: 0.05, ref: 2 };
    gl.uniform3f(gl.getUniformLocation(p, 'uStats'), s.floor, s.a, s.ref);
    gl.uniform1f(gl.getUniformLocation(p, 'uMix'), mix);
    gl.uniform1f(gl.getUniformLocation(p, 'uLutOn'), this.hasLut && mix > 0 ? 1 : 0);
    gl.uniform1f(gl.getUniformLocation(p, 'uTop'), Number.isFinite(top) ? top : 0.5);
    const binds = this.sourceBindings(trail);
    binds.push(['uLut', this.hasLut && this.lut ? this.lut : this.blackTex(gl)]);
    this.pass(gl, p, this.lookOut.fbo, w, h, binds);
    this.restore(gl, saved);
    return this.lookOut.tex;
  }

  private sourceBindings(trail: WebGLTexture): [string, WebGLTexture | number][] {
    const gl = this.gl!;
    const exp = this.exp ? this.exp[this.cur]!.tex : this.blackTex(gl);
    return [['uTrail', trail], ['uExp', exp]];
  }

  private blackTex(gl: WebGL2RenderingContext): WebGLTexture {
    if (this.black) return this.black;
    this.black = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.black);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
    return this.black;
  }

  /** One full-screen pass with no blending; `binds` are textures (units 0, 1, …) or float uniforms. */
  private pass(gl: WebGL2RenderingContext, p: WebGLProgram, fbo: WebGLFramebuffer, w: number, h: number,
    binds: [string, WebGLTexture | number][]): void {
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.viewport(0, 0, w, h);
    gl.disable(gl.BLEND);
    gl.useProgram(p);
    let unit = 0;
    for (const [name, v] of binds) {
      const loc = gl.getUniformLocation(p, name);
      if (typeof v === 'number') { gl.uniform1f(loc, v); continue; }
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, v);
      gl.uniform1i(loc, unit);
      unit++;
    }
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);
    // Unbind the units used, leaving unit 0 active (invariant 4: a sampler left bound to a target being rendered into
    // is a feedback loop for the next pass).
    for (let u = unit - 1; u >= 0; u--) { gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, null); }
  }

  /*
   * ⚠️ **ONLY CACHED STATE IS SAVED — NO BLEND-FUNCTION / EQUATION QUERIES** (performance round 2026-12-11). Each of
   * those six `getParameter`s is a synchronous round trip to the GPU process (measured 50–140 µs apiece in Edge on the
   * Radeon 8060S; bindings, viewport and `isEnabled` cost ≤ 0.7 µs), and `save()` runs three or four times a frame — the
   * `exposure` section's CPU time was 2.8–6.7 ms. They were never needed: every pass here only DISABLES blending and
   * never changes the function or the equation, so restoring the enabled flag restores everything it touched.
   */
  private save(gl: WebGL2RenderingContext) {
    return {
      fbo: gl.getParameter(gl.FRAMEBUFFER_BINDING) as WebGLFramebuffer | null,
      vp: gl.getParameter(gl.VIEWPORT) as Int32Array,
      prog: gl.getParameter(gl.CURRENT_PROGRAM) as WebGLProgram | null,
      blend: gl.isEnabled(gl.BLEND),
      vao: gl.getParameter(gl.VERTEX_ARRAY_BINDING) as WebGLVertexArrayObject | null,
      active: gl.getParameter(gl.ACTIVE_TEXTURE) as number,
    };
  }

  private restore(gl: WebGL2RenderingContext, s: ReturnType<LongExposure['save']>): void {
    gl.bindFramebuffer(gl.FRAMEBUFFER, s.fbo);
    gl.viewport(s.vp[0]!, s.vp[1]!, s.vp[2]!, s.vp[3]!);
    gl.useProgram(s.prog);
    if (s.blend) gl.enable(gl.BLEND); else gl.disable(gl.BLEND);
    gl.bindVertexArray(s.vao);
    gl.activeTexture(s.active);
  }

  dispose(): void {
    const gl = this.gl;
    if (!gl) return;
    this.freeBuffers();
    for (const p of [this.progCopy, this.progAcc, this.progRed, this.progLook]) if (p) releaseProgram(gl, p);
    this.progCopy = this.progAcc = this.progRed = this.progLook = null;
    if (this.vao) gl.deleteVertexArray(this.vao);
    if (this.vbo) gl.deleteBuffer(this.vbo);
    if (this.lut) gl.deleteTexture(this.lut);
    if (this.black) gl.deleteTexture(this.black);
    if (this.pack) gl.deleteBuffer(this.pack);
    if (this.sync) gl.deleteSync(this.sync);
    this.vao = this.vbo = this.lut = this.black = this.pack = this.sync = null;
    this.lutName = ''; this.hasLut = false;
    this.stat = null;
    this.w = this.h = 0;
  }
}

/** Re-exported for the checker and the UI: a pixel counts as lit above this fraction of the brightest one. */
export { EXPOSURE_LIT_FRACTION };
