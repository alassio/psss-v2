/**
 * fluidcheck — v8 Phase 54, Fluid Feedback's Drive × Focus, level, timebase and loop looks.
 *
 * ⚠️ **What this CANNOT see, and what does:** the picture. A Phase 54 change that alters an existing preset's look is caught
 * by `tests/15-fluid-baseline.spec.ts` (bit for bit, on demand, machine-specific); this file holds the arithmetic and the
 * wiring that make that baseline's result predictable:
 *   §A  neutral is a BRANCH: an absent block resolves to neutral, `isLegacyRead` holds on it, and a key merely CLOSE to neutral
 *       (1e-9) is NOT legacy — the shader branch is taken on identity, never tolerance (`54.D9`)
 *   §B  the timebase: `'frames'` returns persist ITSELF (Object.is), `'seconds'` is exact at 60 fps and squares at 30
 *   §C  the level statistic and the uniform builder (legacy uniforms on a neutral block; a null level keeps gain 1)
 *   §D  the shader splice: the pre-54 `flOff` line survives VERBATIM, the override sits behind `uFbNew != 0`, the looks behind
 *       the same test, and no backtick reaches the GLSL strings (invariant 18)
 *   §E  isolation (`54.D10`): nothing Phase 54 adds writes the shared current — `fluid-level.ts` binds only its own FBO, and
 *       `fluid-advection.ts` imports none of it
 *   §F  bounded loop looks (P4): a 1-D loop at Persist 0.99, every look at its maximum, 2 000 frames, stays finite and below a
 *       ceiling — and the unbounded sharpen it replaced does not
 *   §G  the key list: every Phase 54 key is in the type, read by the resolver, and named in the three hand-written lists
 * Each section carries a seeded defect it must catch.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => readFileSync(join(ROOT, 'src', f), 'utf8').replace(/\r\n/g, '\n');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
let pass = 0, fail = 0, calibFail = 0;
const chk = (n, ok, x = '') => { console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${n}${x ? '   ' + x : ''}`); ok ? pass++ : fail++; };
const seed = (n, caught) => { console.log(`  ${caught ? 'CALIB' : 'CALIBRATION FAIL'}  ${n} — seeded defect ${caught ? 'caught' : 'NOT CAUGHT'}`); if (!caught) calibFail++; };

const F = await import('../src/post-processors/fluid-feedback.ts');
const LV = await import('../src/post-processors/fluid-level.ts');
const G = await import('../src/post-processors/fluid-feedback-glsl.ts');

// ---------------------------------------------------------------------------------------------------------------- §A
console.log('§A — neutral is a branch');
{
  const r0 = F.fluidFeedbackOf(undefined);
  const same = JSON.stringify(r0) === JSON.stringify(F.FLUID_FEEDBACK_NEUTRAL);
  chk('§A1 an absent block resolves to FLUID_FEEDBACK_NEUTRAL', same);
  chk('§A2 the pre-54 block (the five old keys only) is legacy on the read side',
    F.isLegacyRead(F.fluidFeedbackOf({ persist: 0.96, amplify: 1, dispersion: 0, fieldDecay: 0.985, glowBoost: 0 })));
  const near = { wakeAngle: 1e-9, crispness: 1e-9, flowHue: 1e-9, thickThin: 1e-9 };
  const notLegacy = Object.entries(near).filter(([k, v]) => F.isLegacyRead(F.fluidFeedbackOf({ [k]: v })));
  chk('§A3 a key merely CLOSE to neutral is NOT legacy (identity, never tolerance)', notLegacy.length === 0, notLegacy.map(([k]) => k).join(','));
  for (const [k, v] of [['level', 'auto'], ['drive', 'gravity'], ['focus', 'motion'], ['shape', 'spot']]) {
    chk(`§A4 ${k}: '${v}' leaves the legacy path`, !F.isLegacyRead(F.fluidFeedbackOf({ [k]: v })));
  }
  chk('§A5 the timebase is NOT a read-side key (it changes the CPU decay, never the shader)',
    F.isLegacyRead(F.fluidFeedbackOf({ timebase: 'seconds' })));
  chk('§A6 an unknown picker value falls back to neutral', F.isLegacyRead(F.fluidFeedbackOf({ drive: 'sideways', focus: 'x', shape: 'y' })));
  // seed: a tolerance-based predicate would call 1e-9 legacy
  const tolerant = (r) => Math.abs(r.wakeAngle) < 1e-6 && r.level === 'legacy';
  seed('§A3 vs a tolerance predicate', tolerant(F.fluidFeedbackOf({ wakeAngle: 1e-9 })) !== F.isLegacyRead(F.fluidFeedbackOf({ wakeAngle: 1e-9 })));
}

// ---------------------------------------------------------------------------------------------------------------- §B
console.log('§B — the timebase');
{
  const ps = [0.9, 0.935, 0.96, 0.99];
  chk('§B1 frames: persist returned ITSELF at any dt', ps.every((p) => [5, 16.667, 33.3, 100].every((dt) => Object.is(F.persistForFrame(p, 'frames', dt), p))));
  chk('§B2 seconds: exact at 60 fps', ps.every((p) => Math.abs(F.persistForFrame(p, 'seconds', 1000 / 60) - p) < 1e-12));
  chk('§B3 seconds: 30 fps keeps per second what 60 fps keeps (p²)', ps.every((p) => Math.abs(F.persistForFrame(p, 'seconds', 2000 / 60) - p * p) < 1e-12));
  seed('§B1 vs a seconds-converting frames path', !Object.is(Math.pow(0.935, (16.667) / (1000 / 60)), 0.935));
}

// ---------------------------------------------------------------------------------------------------------------- §C
console.log('§C — level statistic and uniforms');
{
  const data = new Float32Array(100 * 4);
  for (let i = 0; i < 100; i++) data[i * 4] = i < 50 ? 0 : (i - 49);   // 50 empty blocks, 50 at 1..50
  const s = LV.levelStatistic(data, 4);
  // 50 covered blocks 1..50 -> index floor(0.95 * 49) = 46 -> 47 (the statistic's definition, not 'about 95 %')
  chk('§C1 the statistic is the 95th percentile of the covered blocks (empty blocks excluded)', s === 47, `got ${s}`);
  chk('§C2 an empty field has level 0 (the caller keeps gain 1)', LV.levelStatistic(new Float32Array(16), 4) === 0);
  const leg = F.fluidFeedbackUniforms(F.fluidFeedbackOf(undefined), 3, 16.667, 1, 1);
  chk('§C3 a neutral block uploads LEGACY_UNIFORMS (fbNew 0)', leg === F.LEGACY_UNIFORMS && leg.fbNew === 0);
  const auto = F.fluidFeedbackOf({ level: 'auto' });
  chk('§C4 level auto with an unknown level uses gain 1, never an infinity', F.fluidFeedbackUniforms(auto, null, 16.667, 0, 1).gain === 1);
  chk('§C5 level auto with a known level uses it', F.fluidFeedbackUniforms(auto, 0.25, 16.667, 0, 1).gain === 0.25);
  const g = F.fluidFeedbackUniforms(F.fluidFeedbackOf({ drive: 'gravity', dripSpeed: 0.6, dripAngle: 0 }), null, 1000 / 60, 0, 1);
  chk('§C6 gravity straight down at 0.6 screen heights/s moves 0.01 per frame, down', Math.abs(g.drip[1] - 0.01) < 1e-12 && Math.abs(g.drip[0]) < 1e-12);
  const gUp = F.fluidFeedbackUniforms(F.fluidFeedbackOf({ drive: 'gravity', dripSpeed: 0.6 }), null, 1000 / 60, 0, -1);
  chk('§C7 the down sign flips the texture-space y, nothing else', Math.abs(gUp.drip[1] + 0.01) < 1e-12);
  const b = F.fluidFeedbackUniforms(F.fluidFeedbackOf({ shape: 'spot', shapeX: 0.5, shapeXWobble: 0.2, shapeXRate: 0.25 }), null, 16.667, 1, 1);
  chk('§C8 a shape breathes: x at t = 1 s, rate 0.25 Hz, wobble 0.2 is 0.7', Math.abs(b.shapeP[0] - 0.7) < 1e-12);
  // The jitter fix (owner report 2026-11-30): under 'frames' the steady push ignores the frame's duration.
  const gF = (dt) => F.fluidFeedbackUniforms(F.fluidFeedbackOf({ drive: 'gravity', dripSpeed: 0.6 }), null, dt, 0, 1).drip[1];
  chk('§C9 timebase frames: the steady push is the same on a 16.7 ms and a 50 ms frame', gF(1000 / 60) === gF(50));
  const gS = (dt) => F.fluidFeedbackUniforms(F.fluidFeedbackOf({ drive: 'gravity', dripSpeed: 0.6, timebase: 'seconds' }), null, dt, 0, 1).drip[1];
  chk('§C10 timebase seconds: the steady push follows the frame duration', Math.abs(gS(50) / gS(25) - 2) < 1e-9);
  const sc = F.makeFluidFeedbackUniforms();
  const u1 = F.fluidFeedbackUniforms(F.fluidFeedbackOf({ drive: 'gravity' }), null, 16.667, 0, 1, sc);
  chk('§C11 a scratch is written in place, never replaced (no per-frame allocation)', u1 === sc);
  chk('§C12 Wake Mix / Bend are zeroed under the Wake drive', F.fluidFeedbackUniforms(F.fluidFeedbackOf({ wakeAngle: 5, wakeMix: 1, wakeBend: 1 }), null, 16.667, 0, 1).wakeMix.every((x) => x === 0));
  seed('§C9 vs a dt-scaled frames push', (() => { const p = (dt) => 0.6 * dt / 1000; return p(1000 / 60) !== p(50); })());
  // The smoothness fix (owner report 2026-12-01): the gain glides, the level is slow.
  const glide = []; let gg = 0; for (let f = 0; f < 60; f++) { gg = LV.smoothGain(gg, f < 10 ? 1 : 1.2, 1000 / 60); glide.push(gg); }
  const steps = glide.slice(11).map((x, i) => Math.abs(x - glide[10 + i]));
  chk('§C13 a 20 % level change reaches the gain as a glide: no frame moves it more than 1 %', Math.max(...steps) < 0.012, `max step ${Math.max(...steps).toFixed(4)}`);
  chk('§C14 the level\'s time constant is slow (≥ 4 s), the gain\'s short (≤ 1 s)', LV.LEVEL_TAU_S >= 4 && LV.GAIN_TAU_S <= 1);
  seed('§C13 vs a jumping gain', (() => { const jump = Math.abs(1.2 - 1); return jump >= 0.012; })());
  seed('§C1 vs a mean over ALL blocks', (() => { let m = 0; for (let i = 0; i < 100; i++) m += data[i * 4]; return m / 100; })() !== s);
}

// ---------------------------------------------------------------------------------------------------------------- §D
console.log('§D — the shader splice');
{
  const tm = read('post-processors/trans-map.ts');
  const ORIG = 'vec2 flOff = texture(uFluidField, vUv).rg * uLayerWeight.z * uAmplify * 50.0;';
  chk('§D1 the pre-54 flOff expression survives VERBATIM, once', tm.split(ORIG).length === 2);
  chk('§D2 the override is behind uFbNew != 0 and follows the original line',
    /vec2 flOff = texture\(uFluidField, vUv\)\.rg \* uLayerWeight\.z \* uAmplify \* 50\.0;[\s\S]{0,600}?if \(uFbNew != 0\) flOff = fbOffset\(fbFlowLocal\);/.test(tm));
  chk('§D3 the looks run only behind uFbNew != 0 and a positive local flow', /if \(uFbNew != 0 && fbFlowLocal > 0\.0\)/.test(G.FLUID_FEEDBACK_LOOKS));
  const ticks = [G.FLUID_FEEDBACK_UNIFORMS, G.FLUID_FEEDBACK_FUNCTIONS, G.FLUID_FEEDBACK_LOOKS].filter((x) => x.includes('`'));
  chk('§D4 no backtick in any spliced GLSL string (invariant 18)', ticks.length === 0);
  chk('§D5 the three splices are present in the chain shader',
    tm.includes('${FLUID_FEEDBACK_UNIFORMS}') && tm.includes('${FLUID_FEEDBACK_FUNCTIONS}') && tm.includes('${FLUID_FEEDBACK_LOOKS}'));
  chk('§D6 a non-drawn pass uploads LEGACY_UNIFORMS (a flag dies with its resource)',
    /this\.uploadFluidExt\(gl, feedback \? this\.fluidExt : LEGACY_UNIFORMS\)/.test(tm) && /uniform1f\(this\.uMixLoc, 0\);\n\s*this\.uploadFluidExt\(gl, LEGACY_UNIFORMS\)/.test(tm));
  const declared = [...G.FLUID_FEEDBACK_UNIFORMS.matchAll(/uniform \w+ (uFb\w+);/g)].map((m) => m[1]);
  const located = [...tm.matchAll(/'(uFb\w+)'/g)].map((m) => m[1]);
  const missing = declared.filter((u) => !located.includes(u));
  chk('§D7 every declared uFb uniform has its location looked up', missing.length === 0 && declared.length >= 13, missing.join(','));
  const mut = tm.replace(ORIG, ORIG.replace('* 50.0;', '* 50.0 * 1.0001;'));
  seed('§D1 vs a scaled legacy line', mut.split(ORIG).length !== 2);
}

// ---------------------------------------------------------------------------------------------------------------- §E
console.log('§E — isolation of the shared current');
{
  const lv = strip(read('post-processors/fluid-level.ts'));
  const fa = read('post-processors/fluid-advection.ts');
  const fbs = [...lv.matchAll(/framebufferTexture2D\([^)]*\)/g)].map((m) => m[0]);
  chk('§E1 fluid-level.ts attaches only its OWN texture to a framebuffer', fbs.length === 1 && /this\.tex/.test(fbs[0]), fbs.join(' | '));
  chk('§E2 fluid-level.ts reads the field only through a sampler (texelFetch), never renders into it', /texelFetch\(u_field/.test(lv));
  chk('§E3 fluid-advection.ts imports nothing of Phase 54', !/fluid-feedback|fluid-level/.test(fa));
  const synthetic = lv.replace('this.tex, 0)', 'field, 0)');
  const fbsMut = [...synthetic.matchAll(/framebufferTexture2D\([^)]*\)/g)].map((m) => m[0]);
  seed('§E1 vs a reducer that renders into the field', !(fbsMut.length === 1 && /this\.tex/.test(fbsMut[0])));
}

// ---------------------------------------------------------------------------------------------------------------- §F
console.log('§F — the loop looks are bounded');
{
  // A 1-D loop of 64 pixels: each frame the picture is warped (shift by one pixel where flowing), the looks are applied with
  // the SAME laws as FLUID_FEEDBACK_LOOKS, a fresh deposit is added, and the trail decays by Persist.
  const N = 64, P = 0.99, FR = 2000;
  const run = (law) => {
    let x = new Float64Array(N);
    let peak = 0;
    for (let f = 0; f < FR; f++) {
      const y = new Float64Array(N);
      for (let i = 0; i < N; i++) {
        const c = x[(i + 1) % N], l = x[i], r = x[(i + 2) % N];
        y[i] = law(c, l, r, f, i);
      }
      for (let i = 0; i < N; i++) { x[i] = P * (y[i] + (i === 32 ? 1 : 0)); if (!Number.isFinite(x[i])) return Infinity; peak = Math.max(peak, x[i]); }
    }
    return peak;
  };
  const G = read('post-processors/fluid-feedback-glsl.ts');
  chk('§F0 the GLSL crispness gain is the one simulated here (4.0)', /\(4\.0 \* uFbLook\.x \* fbFlowLocal\)/.test(G));
  const crisp = (c, l, r) => { const blur = (l + r) / 2; const lo = Math.min(c, l, r), hi = Math.max(c, l, r); return Math.min(hi, Math.max(lo, c + (c - blur) * 4)); };   // the shipped gain (FLUID_FEEDBACK_LOOKS: 4.0 · crispness)
  const thick = (c) => c + c / (1 + c);   // conv = 1, look = 1: the worst case
  const both = (c, l, r) => thick(crisp(c, l, r));
  const ceiling = 1 / (1 - P) * 3;       // deposit-only equilibrium is 1/(1-P) = 100; looks may add, never run away
  const pc = run(crisp), pt = run(thick), pb = run(both);
  chk('§F1 crispness at its maximum is bounded', Number.isFinite(pc) && pc <= ceiling, `peak ${pc.toFixed(2)}`);
  chk('§F2 thick/thin at its maximum is bounded', Number.isFinite(pt) && pt <= ceiling, `peak ${pt.toFixed(2)}`);
  chk('§F3 both at their maximum are bounded', Number.isFinite(pb) && pb <= ceiling, `peak ${pb.toFixed(2)}`);
  const unclamped = run((c, l, r) => c + (c - (l + r) / 2) * 4);
  seed('§F1 vs the UNCLAMPED sharpen', !(Number.isFinite(unclamped) && unclamped <= ceiling));
}

// ---------------------------------------------------------------------------------------------------------------- §G
console.log('§G — the key list');
{
  const types = read('presets/types.ts');
  const block = types.slice(types.indexOf('export interface FluidFeedbackConfig'), types.indexOf('}', types.indexOf('export interface FluidFeedbackConfig')) + 1);
  const keys = F.FLUID_FEEDBACK_EXT_KEYS;
  chk('§G1 FluidFeedbackConfig extends the Phase 54 keys', /FluidFeedbackExt/.test(block) || keys.every((k) => block.includes(k)));
  const resolved = Object.keys(F.fluidFeedbackOf({}));
  chk('§G2 the resolver returns every key of the list, and only those', keys.every((k) => resolved.includes(k)) && resolved.length === keys.length);
  const grid = read('ui/preview-grid/grid-tile-renderer.ts');
  chk('§G3 the preview tile forwards the Phase 54 block (resolver + uniforms)', /fluidFeedbackUniforms\(/.test(grid) && /fluidFeedbackOf\(/.test(grid));
  const vfx = strip(read('ui/synthesis-lab/tabs/visual-fx.ts'));   // comments quote example keys
  const tips = read('ui/synthesis-lab/tooltips.ts');
  const uiKeys = [...vfx.matchAll(/key: 'fluidFeedback\.(\w+)'/g)].map((m) => m[1]);
  const noTip = uiKeys.filter((k) => !tips.includes(`'fluidFeedback.${k}'`));
  chk('§G4 every Fluid Feedback control has a tooltip', uiKeys.length >= 4 && noTip.length === 0, noTip.join(','));
  const rules = read('exploration/overlay-rules.ts');
  chk('§G5 the overlay rule for fluidFeedback is no longer one frozen snap (54.D15)',
    !/fluidFeedback: \{ group: 'visual', law: \{ kind: 'snap' \}, mutate: \{ kind: 'frozen', why: WHY_FIELD \}/.test(rules));
  seed('§G2 vs a resolver missing a key', (() => { const r = F.fluidFeedbackOf({}); delete r.thickThin; return !(keys.every((k) => k in r)); })());
}

console.log(`\nfluidcheck: ${pass} passed, ${fail} failed${calibFail ? `, ${calibFail} CALIBRATION FAILURES` : ''}`);
process.exit(fail > 0 || calibFail > 0 ? 1 : 0);
