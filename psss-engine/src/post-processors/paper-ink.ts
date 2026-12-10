/**
 * Phase 58 `58.H` — **Paper and ink** (backlog idea 27): the graded image shown as ink on paper. A final pass after the
 * grade: `out = paper · exp(−k · d · (1 − ink))` (Beer–Lambert, `58.D19`), `d` the graded image's luminance — where the
 * additive picture is bright the ink is dense, where it is black the paper shows. Bloom and glow still shape `d` (they
 * spread the ink like wet paper). ⚠️ **A black frame maps to plain paper**, so the Reel's black transition becomes a
 * paper-coloured pause instead of a dark flash — no special case is needed.
 *
 * ⚠️ Bright: the screen's mean rises to 0.6–0.9 (probe `p107g`) — the tooltip says so (`58.D18`).
 */
import { compileProgram, releaseProgram } from '../core/gl-program.ts';

export type PaperTone = 'warm' | 'white' | 'grey';
export type InkTone = 'blueblack' | 'sepia' | 'palette';
export interface PaperInkConfig { paper: PaperTone; ink: InkTone; density: number }
export const PAPER_INK_DEFAULTS: Readonly<PaperInkConfig> = { paper: 'warm', ink: 'blueblack', density: 3 };
export const PAPER_RGB: Readonly<Record<PaperTone, [number, number, number]>> = {
  warm: [0.96, 0.93, 0.86], white: [0.98, 0.98, 0.97], grey: [0.86, 0.86, 0.85],
};
/** An ink's REFLECTANCE colour (what it leaves of white light); `palette` = the pixel's own hue. */
export const INK_RGB: Readonly<Record<Exclude<InkTone, 'palette'>, [number, number, number]>> = {
  blueblack: [0.10, 0.12, 0.22], sepia: [0.36, 0.22, 0.12],
};

export function normalisePaperInk(c: Partial<PaperInkConfig> | null | undefined): PaperInkConfig | null {
  if (!c || typeof c !== 'object') return null;
  const d = PAPER_INK_DEFAULTS;
  return {
    paper: c.paper === 'white' || c.paper === 'grey' ? c.paper : 'warm',
    ink: c.ink === 'sepia' || c.ink === 'palette' ? c.ink : 'blueblack',
    density: typeof c.density === 'number' && Number.isFinite(c.density) ? Math.min(8, Math.max(0.5, c.density)) : d.density,
  };
}

/** The law, per channel — exported for `exposurecheck` §E. */
export function paperInkValue(paper: number, d: number, ink: number, k: number): number {
  return paper * Math.exp(-k * Math.max(0, d) * (1 - ink));
}

const VS = `#version 300 es
layout(location = 0) in vec2 a_pos;
out vec2 vUv;
void main() { vUv = a_pos * 0.5 + 0.5; gl_Position = vec4(a_pos, 0.0, 1.0); }`;

const FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uSrc;
uniform vec3 uPaper;
uniform vec3 uInk;
uniform float uPaletteInk;
uniform float uK;
out vec4 o;
void main() {
  vec3 c = max(texture(uSrc, vUv).rgb, vec3(0.0));
  float d = dot(c, vec3(0.2126, 0.7152, 0.0722));
  vec3 ink = uInk;
  // the figure's own colour as a DARK ink (45 % of its hue reflected): a white core must absorb too, or it stays paper-white
  if (uPaletteInk > 0.5) ink = 0.45 * c / max(max(c.r, max(c.g, c.b)), 1e-4);
  o = vec4(uPaper * exp(-uK * d * (vec3(1.0) - ink)), 1.0);
}`;

export class PaperInk {
  private gl: WebGL2RenderingContext | null = null;
  private prog: WebGLProgram | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private vbo: WebGLBuffer | null = null;
  private tex: WebGLTexture | null = null;
  private fbo: WebGLFramebuffer | null = null;
  private w = 0;
  private h = 0;

  init(gl: WebGL2RenderingContext): void { this.gl = gl; }

  /** The target the grade renders into while paper and ink is on (an 8-bit image, the grade's own output range). */
  target(w: number, h: number): WebGLFramebuffer | null {
    const gl = this.gl;
    if (!gl) return null;
    if (!this.fbo || this.w !== w || this.h !== h) {
      if (this.tex) gl.deleteTexture(this.tex);
      if (this.fbo) gl.deleteFramebuffer(this.fbo);
      this.tex = gl.createTexture();
      const prev = gl.getParameter(gl.TEXTURE_BINDING_2D) as WebGLTexture | null;
      gl.bindTexture(gl.TEXTURE_2D, this.tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindTexture(gl.TEXTURE_2D, prev);
      this.fbo = gl.createFramebuffer();
      const prevFbo = gl.getParameter(gl.FRAMEBUFFER_BINDING) as WebGLFramebuffer | null;
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tex, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, prevFbo);
      this.w = w; this.h = h;
    }
    return this.fbo;
  }

  /** Present the graded image (rendered into `target()`) to the screen as ink on paper. */
  present(cfg: PaperInkConfig, w: number, h: number): void {
    const gl = this.gl;
    if (!gl || !this.tex) return;
    if (!this.prog) this.prog = compileProgram(gl, VS, FS, 'Paper and ink');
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
    const p = this.prog;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
    gl.disable(gl.BLEND);
    gl.useProgram(p);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.uniform1i(gl.getUniformLocation(p, 'uSrc'), 0);
    gl.uniform3f(gl.getUniformLocation(p, 'uPaper'), ...PAPER_RGB[cfg.paper]);
    const ink = cfg.ink === 'palette' ? [0, 0, 0] as [number, number, number] : INK_RGB[cfg.ink];
    gl.uniform3f(gl.getUniformLocation(p, 'uInk'), ...ink);
    gl.uniform1f(gl.getUniformLocation(p, 'uPaletteInk'), cfg.ink === 'palette' ? 1 : 0);
    gl.uniform1f(gl.getUniformLocation(p, 'uK'), cfg.density);
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);
    gl.bindTexture(gl.TEXTURE_2D, null);
  }

  dispose(): void {
    const gl = this.gl;
    if (!gl) return;
    if (this.prog) releaseProgram(gl, this.prog);
    if (this.vao) gl.deleteVertexArray(this.vao);
    if (this.vbo) gl.deleteBuffer(this.vbo);
    if (this.tex) gl.deleteTexture(this.tex);
    if (this.fbo) gl.deleteFramebuffer(this.fbo);
    this.prog = this.vao = this.vbo = this.tex = this.fbo = null;
    this.w = this.h = 0;
  }
}
