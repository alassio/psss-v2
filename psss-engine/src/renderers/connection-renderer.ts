import type { GeneratorState } from '../core/interfaces.ts';
import { compileProgram, releaseProgram } from '../core/gl-program.ts';
import { getPaletteLUT } from '../presets/palettes.ts';
import type { PaletteMapping } from './film-looks.ts';
import { TrajectoryPalette } from './trajectory-palette.ts';
import type { ConnectionLinks, ConnectionsColour } from './connections.ts';

/*
 * v8 Phase 50 (`50.D21`) — **draws Connections' links**: one instanced quad per link, built on the GPU from the link's
 * two SCREEN endpoints (the links were chosen in model space by `connections.ts`; only the drawing uses the screen).
 * Quads rather than `gl.LINES`, for Neon Lines' reason: Chrome on Windows ignores `lineWidth > 1`.
 *
 * ⚠️ **The instance buffer is uploaded for EXACTLY the drawn link count** (`subarray(0, n · FLOATS)`, invariants 6–7;
 * `lencheck` §Connections holds it): a short buffer makes ANGLE drop the whole draw — a black frame, no exception.
 * ⚠️ **The blend function is SET here (premultiplied additive, `ONE, ONE`), never inherited** (`blendcheck`): the
 * links are drawn into the trail like Neon Lines (`50.D3`), so the decay pass and the Translation Map act on them.
 * ⚠️ No sampler: colour arrives per instance (the endpoint colours, a palette sample, or the Single colour).
 */

const VERT_SRC = `#version 300 es
precision highp float;
// Per instance: the two screen endpoints, their two colours, the link's opacity.
layout(location = 0) in vec4 aEnds;      // ax, ay, bx, by (canvas pixels, y down)
layout(location = 1) in vec3 aColA;
layout(location = 2) in vec3 aColB;
layout(location = 3) in float aAlpha;
uniform vec2 uResolution;
uniform float uHalfWidth;                // half the drawn width plus the antialiasing pad, pixels
out vec3 vColor;
out float vAlpha;
out float vAcross;                       // signed distance from the centre line, pixels
void main() {
  vec2 a = aEnds.xy;
  vec2 b = aEnds.zw;
  vec2 d = b - a;
  float len = length(d);
  vec2 n = len > 0.01 ? vec2(-d.y, d.x) / len : vec2(0.0, 1.0);
  // Strip order: 0 = A left, 1 = A right, 2 = B left, 3 = B right.
  bool atB = gl_VertexID >= 2;
  bool left = gl_VertexID == 0 || gl_VertexID == 2;
  float s = left ? uHalfWidth : -uHalfWidth;
  vec2 p = (atB ? b : a) + n * s;
  vColor = atB ? aColB : aColA;
  vAlpha = aAlpha;
  vAcross = s;
  vec2 ndc = (p / uResolution) * 2.0 - 1.0;
  ndc.y = -ndc.y;
  gl_Position = vec4(ndc, 0.0, 1.0);
}`;

const FRAG_SRC = `#version 300 es
precision highp float;
in vec3 vColor;
in float vAlpha;
in float vAcross;
uniform float uWidth;
out vec4 fragColor;
void main() {
  // Antialiased coverage of a line uWidth pixels wide (a 1-pixel ramp at each edge).
  float cover = clamp(uWidth * 0.5 + 0.5 - abs(vAcross), 0.0, 1.0);
  // A line thinner than a pixel keeps its full length but draws proportionally fainter.
  float a = vAlpha * cover * min(1.0, uWidth);
  if (a < 0.002) discard;
  fragColor = vec4(vColor * a, a);
}`;

/** Floats per instance: ends (4) + colour A (3) + colour B (3) + alpha (1). */
const FLOATS = 11;

export class ConnectionRenderer {
  private gl: WebGL2RenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private buffer: WebGLBuffer | null = null;
  private uResolution: WebGLUniformLocation | null = null;
  private uHalfWidth: WebGLUniformLocation | null = null;
  private uWidth: WebGLUniformLocation | null = null;
  private inst = new Float32Array(0);
  private width = 800;
  private height = 600;
  private readonly palette = new TrajectoryPalette();
  private readonly rgb = { r: 0, g: 0, b: 0 };
  /** The resolved palette's LUT for *Palette by length* (null = none: the links fall back to the particles' colours). */
  private lengthLut: Uint8Array | null = null;
  /** The number of links the last `render()` drew — the panel's readout. */
  drawn = 0;

  init(gl: WebGL2RenderingContext): void {
    this.gl = gl;
    this.program = compileProgram(gl, VERT_SRC, FRAG_SRC, 'Connections');
    this.uResolution = gl.getUniformLocation(this.program, 'uResolution');
    this.uHalfWidth = gl.getUniformLocation(this.program, 'uHalfWidth');
    this.uWidth = gl.getUniformLocation(this.program, 'uWidth');
    this.vao = gl.createVertexArray();
    this.buffer = gl.createBuffer();
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    const stride = FLOATS * 4;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, stride, 0);
    gl.vertexAttribDivisor(0, 1);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 16);
    gl.vertexAttribDivisor(1, 1);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 3, gl.FLOAT, false, stride, 28);
    gl.vertexAttribDivisor(2, 1);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 1, gl.FLOAT, false, stride, 40);
    gl.vertexAttribDivisor(3, 1);
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
  }

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
  }

  /** The figure's palette, for *Particles* — the same three setters Neon Lines and Ribbon receive (one broadcast). */
  setPalette(name: string): void { this.palette.setPalette(name); }
  setPaletteMapping(mapping: PaletteMapping): void { this.palette.setMapping(mapping); }
  setHueShift(turns: number): void { this.palette.setHueShift(turns); }

  /**
   * *Palette by length* reads the RESOLVED palette's name (`PaletteSelection.name`, never a palette source — invariant
   * 17). `'none'` or an unknown name leaves no LUT, and the links then take the particles' colours (never black).
   */
  setLengthPalette(name: string): void {
    this.lengthLut = name && name !== 'none' ? getPaletteLUT(name) : null;
  }

  /**
   * Draw `links` into the bound target (the caller binds the particle framebuffer, `main.ts`). `state` supplies the
   * SCREEN positions and colours of the endpoints, indexed by particle.
   */
  render(state: GeneratorState, links: ConnectionLinks, colour: ConnectionsColour, single: readonly number[],
    lineWidth: number): void {
    const gl = this.gl;
    this.drawn = 0;
    if (!gl || !this.program || !this.vao || !this.buffer) return;
    const n = links.count;
    if (n === 0) return;
    if (this.inst.length < n * FLOATS) this.inst = new Float32Array(Math.max(n * FLOATS, this.inst.length * 2, 1024 * FLOATS));
    const inst = this.inst, pos = state.positions, col = state.colors;
    const lut = colour === 'palette' ? this.lengthLut : null;
    const useParticles = colour === 'particles' || (colour === 'palette' && lut === null);
    const rgb = this.rgb;
    let k = 0;
    for (let l = 0; l < n; l++) {
      const a = links.a[l]!, b = links.b[l]!;
      const o = k * FLOATS;
      inst[o] = pos[a * 3]!;
      inst[o + 1] = pos[a * 3 + 1]!;
      inst[o + 2] = pos[b * 3]!;
      inst[o + 3] = pos[b * 3 + 1]!;
      if (useParticles) {
        this.palette.resolve(rgb, col[a * 3]!, col[a * 3 + 1]!, col[a * 3 + 2]!, state.depths[a] ?? 0.5, state.velocities[a] ?? 0);
        inst[o + 4] = rgb.r; inst[o + 5] = rgb.g; inst[o + 6] = rgb.b;
        this.palette.resolve(rgb, col[b * 3]!, col[b * 3 + 1]!, col[b * 3 + 2]!, state.depths[b] ?? 0.5, state.velocities[b] ?? 0);
        inst[o + 7] = rgb.r; inst[o + 8] = rgb.g; inst[o + 9] = rgb.b;
      } else if (lut) {
        // Short links take one end of the gradient, long links the other (`50.D4`).
        const i = Math.min(255, Math.max(0, Math.round(links.t[l]! * 255))) * 4;
        inst[o + 4] = inst[o + 7] = lut[i]! / 255;
        inst[o + 5] = inst[o + 8] = lut[i + 1]! / 255;
        inst[o + 6] = inst[o + 9] = lut[i + 2]! / 255;
      } else {
        inst[o + 4] = inst[o + 7] = single[0] ?? 1;
        inst[o + 5] = inst[o + 8] = single[1] ?? 1;
        inst[o + 6] = inst[o + 9] = single[2] ?? 1;
      }
      inst[o + 10] = links.alpha[l]!;
      // A non-finite endpoint (a blown-up figure) would rasterise a screen-wide quad: skip the link instead.
      if (!Number.isFinite(inst[o]! + inst[o + 1]! + inst[o + 2]! + inst[o + 3]!)) continue;
      k++;
    }
    if (k === 0) return;

    gl.useProgram(this.program);
    gl.uniform2f(this.uResolution, this.width, this.height);
    gl.uniform1f(this.uHalfWidth, lineWidth * 0.5 + 1.0);
    gl.uniform1f(this.uWidth, lineWidth);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, inst.subarray(0, k * FLOATS), gl.DYNAMIC_DRAW);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, k);
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    this.drawn = k;
  }

  dispose(): void {
    const gl = this.gl;
    if (!gl) return;
    if (this.program) releaseProgram(gl, this.program);
    if (this.vao) gl.deleteVertexArray(this.vao);
    if (this.buffer) gl.deleteBuffer(this.buffer);
    this.program = null;
    this.vao = null;
    this.buffer = null;
    this.inst = new Float32Array(0);
    this.drawn = 0;
  }
}
