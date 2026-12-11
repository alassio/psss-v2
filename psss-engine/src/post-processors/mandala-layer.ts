/**
 * Phase 58 `58.F` — the **Mandala layer** (backlog idea 30 C): a quasi-crystal — the sum of N plane waves at angles
 * 2πk/N, their phases drifting — drawn additively into the trail just BEFORE the particles (stage 5), so the trail, the
 * warps and the long exposure act on it like on the figure. Coloured through the preset's palette.
 *
 * ⚠️ **Drawn at strength × (1 − this frame's trail survival)**: a layer added every frame into a trail that keeps `d` of
 * the last one settles at `strength / (1 − d)` — 50× at d = 0.98. Scaling the deposit by `(1 − d)` makes its steady
 * brightness exactly `strength`, whatever the trail length (the exposure included). The probe's full-strength layer
 * filled 56–64 % of the frame and took over (`p107f`), hence the low default (`58.D16`).
 *
 * Colours (owner): the figure's palette or its own, picked by the pattern, the angle or the radius, optionally flowing
 * through the palette (`colourDrift`) — `mandalaColourCoord` is the law, the shader its copy.
 *
 * ⚠️ Saves and restores the GL state it touches, except the blend FUNCTION, which it leaves additive: it runs between the
 * particle target's bind and the particle pass, which sets its own (see `draw()` — querying it cost a GPU round trip).
 */
import { VIEW_REF } from '../core/view-ref.ts';   // 2D Image Rotation: the view, not the canvas
import { compileProgram, releaseProgram } from '../core/gl-program.ts';

export interface MandalaConfig {
  /** 0–1, the layer's steady brightness. */
  strength: number;
  /** The number of plane waves: 5, 7, 9 or 11 — odd counts give the never-repeating quasi-crystal rosettes. */
  folds: 5 | 7 | 9 | 11;
  /** The wavelength as a fraction of the shorter screen side, 0.02–0.5. */
  scale: number;
  /** Phase drift, cycles per second, 0–1 (0 = still). */
  drift: number;
  /** The layer's OWN palette (a name from the palette list). Absent = the figure's palette. */
  palette?: string;
  /** What picks the colour: the pattern's value (absent — the default), the angle around the centre, or the radius. */
  colourBy?: MandalaColourBy;
  /** The colours flowing through the palette, in passes per minute (signed, ±12; absent / 0 = still). Follows Speed. */
  colourDrift?: number;
}
export type MandalaColourBy = 'pattern' | 'angle' | 'radius';
export const MANDALA_COLOUR_BY: readonly MandalaColourBy[] = ['pattern', 'angle', 'radius'];
export const MANDALA_COLOUR_DRIFT_MAX = 12;
export const MANDALA_DEFAULTS: Readonly<MandalaConfig> = { strength: 0.25, folds: 7, scale: 0.12, drift: 0.05 };
export const MANDALA_FOLDS: readonly MandalaConfig['folds'][] = [5, 7, 9, 11];

/** A stored block made safe; `null` = absent / off (strength 0 is off too). */
export function normaliseMandala(c: Partial<MandalaConfig> | null | undefined): MandalaConfig | null {
  if (!c || typeof c !== 'object') return null;
  const d = MANDALA_DEFAULTS;
  const fin = (v: unknown, lo: number, hi: number, def: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : def);
  const strength = fin(c.strength, 0, 1, d.strength);
  if (strength <= 0) return null;
  const out: MandalaConfig = {
    strength,
    folds: MANDALA_FOLDS.includes(c.folds as MandalaConfig['folds']) ? c.folds as MandalaConfig['folds'] : d.folds,
    scale: fin(c.scale, 0.02, 0.5, d.scale),
    drift: fin(c.drift, 0, 1, d.drift),
  };
  // the colour fields are stored only when they differ from the default, so a block without them stays exactly as it was
  if (typeof c.palette === 'string' && c.palette.length > 0 && c.palette.length <= 2000 && c.palette !== 'none') out.palette = c.palette;
  if (c.colourBy === 'angle' || c.colourBy === 'radius') out.colourBy = c.colourBy;
  const cd = fin(c.colourDrift, -MANDALA_COLOUR_DRIFT_MAX, MANDALA_COLOUR_DRIFT_MAX, 0);
  if (cd !== 0) out.colourDrift = cd;
  return out;
}

/** The mirrored ramp: 0→1 then back 1→0 every 2 units — the palette is walked to and fro, so a wrap never shows a seam. */
export const mirrorRamp = (u: number): number => 1 - Math.abs(1 - 2 * (u / 2 - Math.floor(u / 2)));

/**
 * The palette coordinate of a point — exported so a checker can hold the GLSL's law. `v` = the pattern's value, (x, y)
 * = px from the centre, `minView` = the view's shorter side in px, `phase` = the colour drift's accumulated passes.
 * ⚠️ With the default colouring and no drift it returns `v` EXACTLY — today's lookup, untouched.
 */
export function mandalaColourCoord(v: number, x: number, y: number, cfg: MandalaConfig, minView: number, phase: number): number {
  const by = cfg.colourBy ?? 'pattern';
  if (by === 'pattern' && phase === 0) return v;
  const u = by === 'angle' ? Math.atan2(y, x) / Math.PI + 1          // one pass around the circle, mirrored (0..2)
    : by === 'radius' ? Math.hypot(x, y) / (0.25 * minView)          // a pass every quarter of the shorter side
      : v;
  return mirrorRamp(u + phase);
}

/** The pattern's value at a point, in [0,1] — exported so a checker can hold the GLSL's law. */
export function mandalaValue(x: number, y: number, t: number, cfg: MandalaConfig, minSide: number): number {
  const lambda = cfg.scale * minSide;
  let m = 0;
  for (let k = 0; k < cfg.folds; k++) {
    const a = (2 * Math.PI * k) / cfg.folds;
    m += Math.cos((2 * Math.PI * (x * Math.cos(a) + y * Math.sin(a))) / lambda + 2 * Math.PI * cfg.drift * t * (1 + 0.1 * k));
  }
  return 0.5 + 0.5 * Math.cos(Math.PI * m / cfg.folds * 2.5);
}

const VS = `#version 300 es
layout(location = 0) in vec2 a_pos;
out vec2 vUv;
void main() { vUv = a_pos * 0.5 + 0.5; gl_Position = vec4(a_pos, 0.0, 1.0); }`;

const FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform vec2 uRes;
uniform float uT, uLambda, uDrift, uGain;
uniform int uFolds;
uniform sampler2D uLut;
uniform float uLutOn;
uniform int uColourBy;        // 0 pattern, 1 angle, 2 radius
uniform float uColourPhase;   // the colour drift's accumulated passes
uniform float uViewMin;       // the view's shorter side, px
out vec4 o;
float mirrorRamp(float u) { return 1.0 - abs(1.0 - 2.0 * fract(u * 0.5)); }
void main() {
  vec2 p = (vUv - 0.5) * uRes;
  float m = 0.0;
  for (int k = 0; k < 11; k++) {
    if (k >= uFolds) break;
    float a = 6.28318530718 * float(k) / float(uFolds);
    m += cos(6.28318530718 * (p.x * cos(a) + p.y * sin(a)) / uLambda + 6.28318530718 * uDrift * uT * (1.0 + 0.1 * float(k)));
  }
  float v = 0.5 + 0.5 * cos(3.14159265359 * m / float(uFolds) * 2.5);
  // the palette coordinate (mandalaColourCoord): the default colouring with no drift is v exactly
  float u = v;
  if (uColourBy != 0 || uColourPhase != 0.0) {
    float base = uColourBy == 1 ? atan(p.y, p.x) / 3.14159265359 + 1.0
      : uColourBy == 2 ? length(p) / (0.25 * uViewMin) : v;
    u = mirrorRamp(base + uColourPhase);
  }
  vec3 c = uLutOn > 0.5 ? texture(uLut, vec2(u, 0.5)).rgb : vec3(v);
  o = vec4(c * v * uGain, 1.0);
}`;

export class MandalaLayer {
  private gl: WebGL2RenderingContext | null = null;
  private prog: WebGLProgram | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private vbo: WebGLBuffer | null = null;
  private lut: WebGLTexture | null = null;
  private lutName = '';
  private hasLut = false;
  private time = 0;
  private colourPhase = 0;

  init(gl: WebGL2RenderingContext): void { this.gl = gl; }

  /** Forget the drift's clock (a preset change). */
  reset(): void { this.time = 0; this.colourPhase = 0; }

  setPalette(name: string, lut: Uint8Array | null): void {
    const gl = this.gl;
    if (!gl || (name === this.lutName && (lut !== null) === this.hasLut)) return;
    this.lutName = name; this.hasLut = lut !== null;
    if (!lut) return;
    if (!this.lut) this.lut = gl.createTexture();
    const prev = gl.getParameter(gl.TEXTURE_BINDING_2D) as WebGLTexture | null;
    gl.bindTexture(gl.TEXTURE_2D, this.lut);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, lut);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindTexture(gl.TEXTURE_2D, prev);
  }

  /**
   * Add the layer into the CURRENTLY BOUND framebuffer (the particle target), additively, at `strength · (1 − survival)`.
   * `dt` is seconds on the figure's clock.
   */
  draw(cfg: MandalaConfig, width: number, height: number, survival: number, dt: number): void {
    const gl = this.gl;
    if (!gl) return;
    const step = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 0;
    this.time += step;
    // the colour drift accumulates (a changed rate continues from where the colours are, never jumps)
    this.colourPhase = cfg.colourDrift ? (this.colourPhase + step * cfg.colourDrift / 60) % 2 : 0;
    if (!this.prog) this.prog = compileProgram(gl, VS, FS, 'Mandala layer');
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
    /*
     * ⚠️ **NO BLEND-FUNCTION / BLEND-EQUATION QUERIES** (performance round 2026-12-11). Those six `getParameter`s are each
     * a synchronous round trip to the GPU process — measured 50–140 µs apiece in Edge on the Radeon 8060S, while the
     * bindings, the viewport and `isEnabled` are answered from the browser's own cache (≤ 0.7 µs). Only cached state is
     * saved. The equation is left at `FUNC_ADD`, the engine's GLOBAL invariant (`main.ts` asserts it; `depth-field.ts`
     * restores it); the FUNCTION is left additive under a contract: the next draw sets its own — in `main.ts` nothing
     * draws between this call and the particle pass's `blendFunc` (`exposurecheck` §G2 holds that).
     */
    const saved = {
      prog: gl.getParameter(gl.CURRENT_PROGRAM) as WebGLProgram | null,
      blend: gl.isEnabled(gl.BLEND),
      vao: gl.getParameter(gl.VERTEX_ARRAY_BINDING) as WebGLVertexArrayObject | null,
      active: gl.getParameter(gl.ACTIVE_TEXTURE) as number,
    };
    const p = this.prog;
    gl.useProgram(p);
    gl.enable(gl.BLEND);
    gl.blendEquation(gl.FUNC_ADD);
    gl.blendFunc(gl.ONE, gl.ONE);
    const keep = Number.isFinite(survival) ? Math.min(1, Math.max(0, survival)) : 0;
    gl.uniform2f(gl.getUniformLocation(p, 'uRes'), width, height);
    gl.uniform1f(gl.getUniformLocation(p, 'uT'), this.time);
    gl.uniform1f(gl.getUniformLocation(p, 'uLambda'), Math.max(1, cfg.scale * Math.min(width, height) * VIEW_REF.scale));
    gl.uniform1f(gl.getUniformLocation(p, 'uDrift'), cfg.drift);
    gl.uniform1f(gl.getUniformLocation(p, 'uGain'), cfg.strength * (1 - keep));
    gl.uniform1i(gl.getUniformLocation(p, 'uFolds'), cfg.folds);
    gl.uniform1i(gl.getUniformLocation(p, 'uColourBy'), cfg.colourBy === 'angle' ? 1 : cfg.colourBy === 'radius' ? 2 : 0);
    gl.uniform1f(gl.getUniformLocation(p, 'uColourPhase'), this.colourPhase);
    gl.uniform1f(gl.getUniformLocation(p, 'uViewMin'), Math.max(1, Math.min(width, height) * VIEW_REF.scale));
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.hasLut ? this.lut : null);
    gl.uniform1i(gl.getUniformLocation(p, 'uLut'), 0);
    gl.uniform1f(gl.getUniformLocation(p, 'uLutOn'), this.hasLut ? 1 : 0);
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.useProgram(saved.prog);
    if (saved.blend) gl.enable(gl.BLEND); else gl.disable(gl.BLEND);
    gl.bindVertexArray(saved.vao);
    gl.activeTexture(saved.active);
  }

  dispose(): void {
    const gl = this.gl;
    if (!gl) return;
    if (this.prog) releaseProgram(gl, this.prog);
    if (this.vao) gl.deleteVertexArray(this.vao);
    if (this.vbo) gl.deleteBuffer(this.vbo);
    if (this.lut) gl.deleteTexture(this.lut);
    this.prog = this.vao = this.vbo = this.lut = null;
    this.lutName = ''; this.hasLut = false;
  }
}
