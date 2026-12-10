/**
 * @file Phase 54 — the GLSL of Fluid Feedback's Drive × Focus and loop looks, spliced into the TransMap chain shader
 * (`trans-map.ts`). Kept here so the chain shader's own edit is three small splices and the whole new arithmetic is in one
 * place with `fluid-feedback.ts`, its CPU resolver.
 *
 * ⚠️ **NO BACKTICKS ANYWHERE IN THESE STRINGS** (invariant 18): they are spliced into a template literal.
 * ⚠️ **`uFbNew == 0` IS THE PRE-54 PATH and none of this runs** (`54.D9`): the chain shader keeps the original
 * `flOff` expression on that branch, verbatim, and every look below sits behind the same test.
 *
 * ⚠️⚠️ **THE CURRENT AND THE TRAIL ARE VERTICALLY MIRRORED, AND THE LEGACY PATH READS THE WAKE AT THE MIRRORED HEIGHT.**
 * The particle renderer flips y (`hdr-particle.ts`: `ndc.y = -ndc.y`), so the trail's v grows UP the screen; the current is
 * splatted at `(x/w, y/h)` WITHOUT that flip (`fluid-advection.ts` `SPLAT_VS`), so its v grows DOWN. The pre-54 line
 * `texture(uFluidField, vUv)` therefore reads, at a pixel near the top, the wake of particles near the BOTTOM, and its y
 * component is in the opposite convention (measured from the code 2026-11-30, phase file → the orientation note). It is
 * KEPT on the legacy path — the owner's rule is that every existing preset looks the same (`54.D9`, proven by the
 * baseline). The new path reads through `fbField()`: the mirrored-back position, the y component converted to the
 * trail's own convention, so a wake at Wake Angle 0 pushes the picture WITH the motion, at the place the motion happened.
 *
 * Units. `uFluidField` holds a per-frame DISPLACEMENT in UV (invariant 10); the chain samples the trail at `vUv + off`, so
 * picture content MOVES BY `-off` per frame. A steady drive's uniform therefore carries the wanted CONTENT motion and the
 * offset is its negative. `uFbGain` is `L_REF / L` under `level: 'auto'` and 1.0 otherwise.
 */

/** Uniform declarations — spliced after the chain shader's `uniform float uGlowBoost;`. */
export const FLUID_FEEDBACK_UNIFORMS = `
      uniform int uFbNew;
      uniform float uFbGain;
      uniform float uFbLRef;
      uniform int uFbDrive;
      uniform vec2 uFbWakeRot;
      uniform vec2 uFbDrip;
      uniform float uFbDripRadial;
      uniform int uFbFocus;
      uniform vec4 uFbFocusP;
      uniform int uFbShape;
      uniform vec4 uFbShapeP;
      uniform vec2 uFbShapeQ;
      uniform vec3 uFbLook;
      uniform vec2 uFbWakeMix;
      uniform vec2 uFbDepthBand;
`;

/**
 * Functions — spliced before the chain shader's `void main()`. `uFbFocusP` = (invert, softness, hue centre in turns, hue
 * half-width in turns); `uFbShapeP` = (x, y, size, softness) with y as a SCREEN fraction from the top; `uFbShapeQ` =
 * (invert, screen-down sign of vUv.y: +1 when vUv.y grows downward, -1 when upward).
 */
export const FLUID_FEEDBACK_FUNCTIONS = `
      float fbSoft(float x, float edge, float soft) {
        float w = max(soft * 0.5, 1e-4);
        return smoothstep(edge - w, edge + w, x);
      }
      float fbLuma(vec3 c) {
        float y = dot(max(c, vec3(0.0)), vec3(0.2126, 0.7152, 0.0722));
        return y / (1.0 + y);
      }
      float fbHueOf(vec3 c) {
        vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
        vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
        vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
        float d = q.x - min(q.w, q.y);
        return abs(q.z + (q.w - q.y) / (6.0 * d + 1e-10));
      }
      // The current at trail coordinate uv, as screen motion in the TRAIL's convention (v grows up): mirrored back in v, and
      // its y component negated. The legacy line reads texture(uFluidField, vUv) raw — see the file header.
      vec2 fbField(vec2 uv) {
        vec2 f = texture(uFluidField, vec2(uv.x, 1.0 - uv.y)).rg;
        return vec2(f.x, -f.y);
      }
      float fbScreenY(vec2 uv) {
        return uFbShapeQ.y > 0.0 ? uv.y : 1.0 - uv.y;
      }
      // The Focus weight in [0, 1] at this pixel. v = the levelled current here, in field units.
      float fbFocusAt(vec2 v) {
        float soft = uFbFocusP.y;
        float f = 1.0;
        if (uFbFocus == 1) {
          f = fbSoft(length(v) / uFbLRef, 0.5, soft);
        } else if (uFbFocus == 2) {
          float presence = smoothstep(0.02, 0.15, fbLuma(texture(uFrame, vUv).rgb));
          f = presence * (1.0 - fbSoft(length(v) / uFbLRef, 0.5, soft));
        } else if (uFbFocus == 3) {
          f = fbSoft(fbLuma(texture(uFrame, vUv).rgb), 0.5, soft);
        } else if (uFbFocus == 4) {
          // The depth texture is 0 = FAR, 1 = NEAR, remapped over the FIGURE's own depth band (uFbDepthBand = lo, 1/(hi-lo)):
          // on the canvas-wide scale a figure occupies a thin slice and the weight would barely vary.
          float dz = clamp((texture(uDepth, vUv).r - uFbDepthBand.x) * uFbDepthBand.y, 0.0, 1.0);
          f = fbSoft(dz, 0.5, soft);
        } else if (uFbFocus == 5) {
          vec3 c = max(texture(uFrame, vUv).rgb, vec3(0.0));
          float mx = max(c.r, max(c.g, c.b));
          float sat = mx > 1e-5 ? (mx - min(c.r, min(c.g, c.b))) / mx : 0.0;
          float dh = abs(fract(fbHueOf(c / max(mx, 1e-5)) - uFbFocusP.z + 0.5) - 0.5);
          f = (1.0 - fbSoft(dh, uFbFocusP.w, soft * uFbFocusP.w)) * smoothstep(0.05, 0.25, sat);
        }
        if (uFbFocusP.x > 0.5) f = 1.0 - f;
        if (uFbShape != 0) {
          vec2 asp = uResolution / max(min(uResolution.x, uResolution.y) * uViewScale, 1.0);
          vec2 p = vec2(vUv.x, fbScreenY(vUv));
          float s = 1.0;
          if (uFbShape == 1) {
            float r = length((p - uFbShapeP.xy) * asp);
            s = 1.0 - fbSoft(r, uFbShapeP.z, uFbShapeP.w * uFbShapeP.z);
          } else if (uFbShape == 2) {
            s = fbSoft(p.y, uFbShapeP.y, uFbShapeP.w * 0.5);
          } else {
            float r = length((p - uFbShapeP.xy) * asp);
            float band = max(uFbShapeP.z * 0.25, 1e-3);
            s = 1.0 - fbSoft(abs(r - uFbShapeP.z), band, uFbShapeP.w * band);
          }
          if (uFbShapeQ.x > 0.5) s = 1.0 - s;
          f *= s;
        }
        return f;
      }
      // The Phase 54 Fluid Feedback offset, and (out) the local flow weight the looks use.
      vec2 fbOffset(out float flowLocal) {
        vec2 v = fbField(vUv) * uFbGain;
        float gain = uLayerWeight.z * uAmplify;
        vec2 d;
        if (uFbDrive == 0) {
          // Content moves by -off, so 'with the motion' is off = -v, turned by the wake angle.
          d = -vec2(v.x * uFbWakeRot.x - v.y * uFbWakeRot.y, v.x * uFbWakeRot.y + v.y * uFbWakeRot.x) * gain * 50.0;
        } else {
          // The steady push, as CONTENT motion per frame (the offset is its negative).
          vec2 c;
          if (uFbDrive == 1) {
            c = uFbDrip;
          } else {
            vec2 asp = uResolution / max(min(uResolution.x, uResolution.y) * uViewScale, 1.0);
            vec2 r = (vUv - 0.5) * asp;
            float l = length(r);
            vec2 dir = l > 1e-5 ? (r / l) / asp : vec2(0.0);
            c = dir * uFbDripRadial * (uFbDrive == 2 ? 1.0 : -1.0);
          }
          // Wake Bend and Wake Mix: the figure's wake, in units of the steady push (a typical wake, the level L_REF, is 1).
          // Bend turns the push toward the wake and keeps its strength; Mix ADDS the wake. Both 0 = the pure steady push.
          float cl = length(c);
          // A TYPICAL wake counts 1: L_REF is a 95th-percentile level and a typical wake is about a third of it (P3b showed
          // Mix and Bend at 1 delivering roughly a third of the intended effect).
          vec2 w = v * 3.0 / max(uFbLRef, 1e-6);
          if (uFbWakeMix.y > 0.0 && cl > 0.0) {
            vec2 bent = c / cl + w * (uFbWakeMix.y * 1.732);
            float bl = length(bent);
            c = bl > 1e-6 ? bent / bl * cl : c;
          }
          if (uFbWakeMix.x > 0.0) c += w * (uFbWakeMix.x * cl);
          d = -c * gain;
        }
        float foc = fbFocusAt(v);
        flowLocal = foc * (uFbDrive == 0 ? clamp(length(v) / uFbLRef, 0.0, 1.0) : 1.0);
        return d * foc;
      }
      // Rotate a colour's hue by a turns, about the grey axis (Rodrigues). Orthonormal, so it cannot add energy in the loop.
      vec3 fbHueRotate(vec3 c, float a) {
        float ang = a * 6.28318530718;
        float cs = cos(ang), sn = sin(ang);
        vec3 k = vec3(0.57735026919);
        return max(c * cs + cross(k, c) * sn + k * dot(k, c) * (1.0 - cs), vec3(0.0));
      }
`;

/**
 * The loop looks — spliced just before the chain shader's glow. Needs `baseUv` (the warped sample coordinate) and
 * `fbFlowLocal` in scope. Each look is BOUNDED (P4): crispness is clamped to the 3x3 neighbourhood's own range, the hue turn
 * is orthonormal, thick/thin brightens through the glow's self-limiting rgb/(1+rgb) and darkens by a factor in [0.5, 1].
 */
export const FLUID_FEEDBACK_LOOKS = `
        if (uFbNew != 0 && fbFlowLocal > 0.0) {
          vec2 tx = 1.0 / uResolution;
          if (uFbLook.x > 0.0) {
            vec3 n1 = texture(uFrame, baseUv + vec2(tx.x, 0.0)).rgb;
            vec3 n2 = texture(uFrame, baseUv - vec2(tx.x, 0.0)).rgb;
            vec3 n3 = texture(uFrame, baseUv + vec2(0.0, tx.y)).rgb;
            vec3 n4 = texture(uFrame, baseUv - vec2(0.0, tx.y)).rgb;
            vec3 lo = min(min(min(n1, n2), min(n3, n4)), fragColor.rgb);
            vec3 hi = max(max(max(n1, n2), max(n3, n4)), fragColor.rgb);
            vec3 blur = (n1 + n2 + n3 + n4) * 0.25;
            fragColor.rgb = clamp(fragColor.rgb + (fragColor.rgb - blur) * (4.0 * uFbLook.x * fbFlowLocal), lo, hi);
          }
          if (uFbLook.y > 0.0) {
            fragColor.rgb = fbHueRotate(fragColor.rgb, uFbLook.y * fbFlowLocal);
          }
          if (uFbLook.z > 0.0) {
            // A 6-texel stencil: the current is blurred over several texels, so a one-texel difference stayed near zero (P3b).
            vec2 ft = vec2(6.0 / 512.0);
            float div = (fbField(vUv + vec2(ft.x, 0.0)).x - fbField(vUv - vec2(ft.x, 0.0)).x
                       + fbField(vUv + vec2(0.0, ft.y)).y - fbField(vUv - vec2(0.0, ft.y)).y)
                       * uFbGain / max(uFbLRef, 1e-6);
            // x8: a one-texel divergence is a small fraction of the level, so unscaled it never reached the look (P4).
            float conv = clamp(-div * 8.0, 0.0, 1.0) * fbFlowLocal * uFbLook.z;
            float spread = clamp(div * 8.0, 0.0, 1.0) * fbFlowLocal * uFbLook.z;
            fragColor.rgb += conv * fragColor.rgb / (1.0 + fragColor.rgb);
            fragColor.rgb *= 1.0 - 0.5 * spread;
          }
        }
`;
