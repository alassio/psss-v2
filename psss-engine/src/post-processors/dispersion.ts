import { compileProgram, releaseProgram } from '../core/gl-program.ts';
import { spectralRGB } from '../presets/interference-palette.ts';

/**
 * @file Phase 62 (`62.D4`, `62.D7`) — **Dispersion**: the finished figure split by wavelength, a prism /
 * chromatic-aberration read of the WHOLE image.
 *
 * ═══════════════════════════════════════════════════════════════════════════════════════════════════
 * WHERE THE LOOK COMES FROM, AND WHY THIS IS ITS OWN PASS
 * ═══════════════════════════════════════════════════════════════════════════════════════════════════
 *
 * The probe (`p109b-optics.py` lines 79–89) splatted the figure's particles seven
 * times, once per wavelength `linspace(420, 680, 7)`, each copy at its own magnification
 * `s = 1 + amt·(λ−550)/130` about the centre and tinted with that wavelength's spectral colour — red
 * landing further out, blue closer in. This pass is the image-space equivalent: seven radial resamples of
 * the accumulated image about the canvas centre, each weighted by one wavelength's spectral colour.
 *
 * ⚠️ **OUTPUT-ONLY (`62.D4`, owner).** It runs after the trail has accumulated and before bloom and the
 * tone map (`main.ts`'s present chain, right after Electric Discharge), writes no feedback, and is not
 * coupled to Neon Lines or to anything else — unlike Electric Discharge, which needs the lines' glow. The
 * ABSENCE of coupling is the decision; a future reader must not "fix" it.
 *
 * ⚠️⚠️ **THE BIT-IDENTITY OF STRENGTH 0 LIVES AT THE CALL SITE, NOT HERE (`62.D4`).** `main.ts` skips this
 * pass entirely when the effect is off or the strength is 0 — no FBO round trip, no `presentSource`
 * rebind. A shader that "handled" zero by computing seven identical samples and summing them would NOT be
 * bit-identical: `Σ w_i·t ≠ t` in floating point in general, and an 8-bit quantisation can move a channel
 * by one. Do not migrate the zero-guard into this file.
 *
 * The weights are the probe's spectral colours (`spectralRGB` from `presets/interference-palette.ts` — the
 * ONE physics source, not a second copy), normalised PER CHANNEL so every channel's seven weights sum to
 * 1: the composite is neutral at amt = 0 and keeps the spectral shape at amt > 0. The probe's own chain
 * (gain 0.035 per wavelength + `glow`) is NOT carried — the engine's bloom and tone map follow this pass.
 *
 * No ping-pong, no `reset()`: the pass keeps no state between frames (unlike Electric Discharge's
 * filaments, which accumulate), and every output pixel is written by the full-screen quad, so a freshly
 * allocated target can never show stale contents. A size change is all there is to "reset".
 */

/**
 * The engine default for the key a preset does not author — and therefore its Mixer IDENTITY
 * (`SCALAR_IDENTITIES` must equal the `?? default` every apply site reads, `main.ts` `readDispersion`).
 */
export const DISPERSION_DEFAULTS = { strength: 0.5 } as const;
/** The row's range — a whole number of the row's power-of-two step (step 1/64, the Slider-tracks rule). */
export const DISPERSION_RANGES = { strength: [0, 1] } as const;

/** The live settings. The reader (`main.ts` `readDispersion`) clamps into `DISPERSION_RANGES`; `apply` clamps again. */
export interface DispersionSettings {
  /** 0 = the probe's… nothing (the pass is skipped); 0.3 ≈ its *slight* (amt 0.012); 1 = its *strong* (amt 0.04). */
  strength: number;
}

/** The probe's scale: amt = 0.04·strength (line 83's `amt`; its strong picture is 0.04, line 91). */
const AMT_AT_FULL = 0.04;

const VERT = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

/*
 * The fragment pass: seven radial resamples about the centre, one per wavelength.
 *
 * ⚠️ THE DIRECTION IS THE PROBE'S, INVERTED FOR IMAGE SPACE — read it twice. The probe splatted particle
 * positions: a particle at `xy` was drawn at `c + (xy−c)·s_i` (line 84), so red (s>1) landed further out
 * and the red figure read larger. The image-space equivalent that reproduces those positions samples the
 * source at `c + (q−c)/s_i` for output pixel `q`: a source feature at radius R appears at radius R·s_i.
 * Red larger, blue smaller — the prism read.
 *
 * ISOTROPIC (invariant 26's spirit): the UV offset is scaled by the same factor on both axes, which in
 * pixel space is the probe's pixel-space resample — a circle about the centre stays a circle at any aspect.
 * `k_i = 1 + amt·(λ_i−550)/130` with amt ≤ 0.04 spans [0.846, 1.182] — bounded away from 0, so the
 * division needs no guard and invariant 20's non-finite branch has nothing to catch here.
 *
 * Near the corners the resample reaches up to ~1.18× the centre offset; CLAMP_TO_EDGE stretches edge
 * pixels slightly at high strength. Accepted (the probe had no edges — it splatted points).
 */
const FRAG = `#version 300 es
precision highp float;
uniform sampler2D uSource;
uniform float uAmt;          // 0.04 · strength (clamped)
uniform vec3 uWeights[7];    // per-channel normalised spectral weights — Σ_i uWeights[i][ch] = 1 per channel
in vec2 vUv;
out vec4 fragColor;
void main() {
  vec2 off = vUv - 0.5;
  vec3 acc = vec3(0.0);
  for (int i = 0; i < 7; i++) {
    float lw = 420.0 + float(i) * (260.0 / 6.0);   // linspace(420, 680, 7) — the probe's line 82
    float k = 1.0 + uAmt * (lw - 550.0) / 130.0;   // the probe's line 83
    acc += uWeights[i] * texture(uSource, 0.5 + off / k).rgb;
  }
  // Alpha passes through from the undispersed sample — the split is a COLOUR effect, not a shape one.
  fragColor = vec4(acc, texture(uSource, vUv).a);
}`;

/** One output target (no ping-pong — the pass keeps no state between frames). */
interface Target { tex: WebGLTexture; fbo: WebGLFramebuffer }

export class Dispersion {
  private gl: WebGL2RenderingContext | null = null;
  private prog: WebGLProgram | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private quadBuf: WebGLBuffer | null = null;
  private out: Target | null = null;
  private width = 0;
  private height = 0;
  private u: Record<string, WebGLUniformLocation | null> = {};
  /** The seven per-channel-normalised spectral weights (7 × 3 floats) — computed once, at init. */
  private weights = new Float32Array(21);

  init(gl: WebGL2RenderingContext): void {
    this.gl = gl;
    this.prog = compileProgram(gl, VERT, FRAG, 'Dispersion');
    for (const n of ['uSource', 'uAmt', 'uWeights']) this.u[`u:${n}`] = gl.getUniformLocation(this.prog, n);
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    this.quadBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(this.prog, 'aPos');
    if (loc >= 0) {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    }
    gl.bindVertexArray(null);
    /*
     * The weights: `spectralRGB` at the seven wavelengths (the probe's normalisation: max channel 1),
     * then divided per channel by the seven-way sum, so every channel's weights sum to exactly 1 — the
     * composite is neutral at amt = 0 and the spectral shape survives at amt > 0 (the file header).
     * Computed ONCE here, never per pixel; the shader receives them as one uniform array.
     */
    const spec: [number, number, number][] = [];
    for (let i = 0; i < 7; i++) spec.push(spectralRGB(420 + i * (260 / 6)));
    const sums = [0, 1, 2].map((ch) => spec.reduce((s, c) => s + c[ch]!, 0));
    for (let i = 0; i < 7; i++) {
      for (let ch = 0; ch < 3; ch++) this.weights[i * 3 + ch] = spec[i]![ch]! / sums[ch]!;
    }
  }

  private makeTarget(w: number, h: number): Target | null {
    const gl = this.gl!;
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    // Invariant 5: an incomplete FBO renders nothing and logs nothing — test it, and refuse to run on one.
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, null);
    if (!ok) { gl.deleteFramebuffer(fbo); gl.deleteTexture(tex); return null; }
    return { tex, fbo };
  }

  private freeTargets(): void {
    const gl = this.gl;
    if (!gl || !this.out) return;
    gl.deleteFramebuffer(this.out.fbo);
    gl.deleteTexture(this.out.tex);
    this.out = null;
    this.width = 0; this.height = 0;
  }

  /** (Re)allocate the output target at the canvas size. The pass keeps no state, so a reallocation needs no clear. */
  private ensureSize(w: number, h: number): boolean {
    if (this.out && w === this.width && h === this.height) return true;
    this.freeTargets();
    const o = this.makeTarget(w, h);
    if (!o) return false;
    this.out = o;
    this.width = w; this.height = h;
    return true;
  }

  /** (Re)allocate the output target at the new size (the canvas resize path calls this; the pass keeps no state, so a reallocation needs no clear). */
  resize(w: number, h: number): void {
    if (!this.gl) return;
    this.ensureSize(w, h);
  }

  /**
   * Split `src` by wavelength and return the composite. On any failure (an incomplete FBO) the input is
   * returned unchanged — a degraded effect, never a black frame.
   * ⚠️ The caller must NOT call this when the effect is off or the strength is 0 — `main.ts`'s branch owns
   * that skip, and the bit-identity of zero lives there (the file header).
   */
  apply(src: WebGLTexture, w: number, h: number, s: DispersionSettings): WebGLTexture {
    const gl = this.gl;
    if (!gl || !this.prog || !this.vao) return src;
    if (!this.ensureSize(w, h)) return src;
    const out = this.out!;

    gl.disable(gl.BLEND);
    gl.bindVertexArray(this.vao);
    gl.viewport(0, 0, w, h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, out.fbo);
    gl.useProgram(this.prog);
    // Invariant 4: every sampler gets its unit, every unit a texture, and unit 0 is restored afterwards.
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src);
    gl.uniform1i(this.u['u:uSource']!, 0);
    gl.uniform1f(this.u['u:uAmt']!, AMT_AT_FULL * Math.min(1, Math.max(0, s.strength)));
    gl.uniform3fv(this.u['u:uWeights']!, this.weights);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    gl.bindVertexArray(null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, null);
    return out.tex;
  }

  dispose(): void {
    const gl = this.gl;
    if (!gl) return;
    this.freeTargets();
    if (this.prog) releaseProgram(gl, this.prog);
    if (this.vao) gl.deleteVertexArray(this.vao);
    if (this.quadBuf) gl.deleteBuffer(this.quadBuf);
    // Invariant 1: null every deleted handle; the uniform locations die with their program.
    this.prog = null; this.vao = null; this.quadBuf = null;
    this.u = {};
    this.gl = null;
  }
}