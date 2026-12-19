/**
 * speedcheck — v8 Phase 55, "Effects follow Speed".
 *
 * ⚠️ **What this cannot see is the picture.** That off is today, bit for bit, is held by the on-demand image baselines
 * (`tests/15-fluid-baseline.spec.ts` over the Phase 54 set and the Phase 55 Speed ≠ 1 set); this file holds what makes that
 * result predictable:
 *   §A  the re-timing laws (`core/effect-step.ts`): a step of 1 is the identity, two half-steps equal one whole step (so the
 *       laws are re-timings, not approximations), the accumulation ratio's limits
 *   §B  ONE owner of the step (`55.D11`): `fxStep` is derived once, and no changed site multiplies `speedFactor` itself
 *   §C  off is a BRANCH at every changed site (`55.D9`): each pre-55 statement survives verbatim on its off path
 *   §D  the registry: the type, the overlay rule (snap / frozen), the export gate, every apply path, the tiles, BOTH panel rows,
 *       the tooltips, the read-only hook
 *   §E  the freeze (`55.D21`): every draw into the trail at Speed 0 is guarded, and the blit's flag is reset after the present
 *   §F  the demo (`55.D19`): `Earth flowing in Space` carries the switch at half its parent's Speed. ⚠️ The old §F3
 *       "it is the LAST preset of all" clause went with the owner's 2026-12-18 overturn — "Earth stays last" was never a decision.
 * Each section carries a seeded defect it must catch. §B–§E are source-shaped by design (a behaviour-neutral rename breaks
 * them; read the assertion before believing a failure is a regression).
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => readFileSync(join(ROOT, f), 'utf8').replace(/\r\n/g, '\n');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
let pass = 0, fail = 0, calibFail = 0;
const chk = (n, ok, x = '') => { console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${n}${x ? '   ' + x : ''}`); ok ? pass++ : fail++; };
const seed = (n, caught) => { console.log(`  ${caught ? 'CALIB' : 'CALIBRATION FAIL'}  ${n} — seeded defect ${caught ? 'caught' : 'NOT CAUGHT'}`); if (!caught) calibFail++; };
const near = (a, b, e = 1e-12) => Math.abs(a - b) <= e;

const E = await import('../src/core/effect-step.ts');

// ---------------------------------------------------------------------------------------------------------------- §A
console.log('§A — the re-timing laws');
{
  const rs = [0, 0.5, 0.86, 0.96, 0.99, 1];
  chk('§A1 retention: a step of 1 is the identity', rs.every((r) => near(E.retimeRetention(r, 1), r)));
  chk('§A2 retention: two half-steps equal one whole step', rs.every((r) => near(E.retimeRetention(E.retimeRetention(r, 0.5), 2), r, 1e-12)
    && near(E.retimeRetention(r, 0.5) * E.retimeRetention(r, 0.5), r, 1e-12)));
  const as = [0, 0.1, 0.35, 0.7, 1];
  const twice = (a) => 1 - (1 - a) * (1 - a);   // a blend applied twice
  chk('§A3 blend: a step of 1 is the identity', as.every((a) => near(E.retimeBlend(a, 1), a)));
  chk('§A4 blend: two half-steps equal one whole step', as.every((a) => near(twice(E.retimeBlend(a, 0.5)), a, 1e-12)));
  chk('§A5 the freeze: step 0 keeps everything and blends nothing', rs.every((r) => E.retimeRetention(r, 0) === 1) && as.every((a) => E.retimeBlend(a, 0) === 0));
  chk('§A6 accumulation ratio: 1 at step 1, 1 without a trail (d = 0), ≈ s for a long trail, s when nothing fades',
    near(E.accumulationRatio(0.9, 1), 1) && near(E.accumulationRatio(0, 0.5), 1)
    && Math.abs(E.accumulationRatio(0.999, 0.5) / 0.5 - 1) < 1e-3 && near(E.accumulationRatio(1, 0.4), 0.4));
  // the steady state the ratio compensates: deposit/(1 - d^s) * k == deposit/(1 - d)
  chk('§A7 the ratio restores the steady-state brightness exactly', [0.5, 0.86, 0.99].every((d) => [0.25, 0.5, 2].every((s) =>
    near((1 / (1 - E.retimeRetention(d, s))) * E.accumulationRatio(d, s), 1 / (1 - d), 1e-9))));
  const linear = (a, s) => a * s;
  seed('§A4 vs a LINEAR blend law', !near(twice(linear(0.7, 0.5)), 0.7, 1e-9));
}

// ---------------------------------------------------------------------------------------------------------------- §B
const main = read('src/main.ts');
const mainS = strip(main);
console.log('§B — one owner of the step');
{
  const owners = mainS.match(/fxStep = currentEffectsFollowSpeed \? speedFactor : null;/g) ?? [];
  chk('§B1 fxStep is derived exactly once, from the switch and speedFactor', owners.length === 1);
  const stray = [/Math\.pow\(trailDecay, speedFactor\)/, /setEffectStep\(speedFactor\)/, /accumulationRatio\(trailDecay, speedFactor\)/]
    .filter((re) => re.test(mainS));
  chk('§B2 no changed site multiplies speedFactor itself', stray.length === 0, stray.map(String).join(' '));
  const readers = (mainS.match(/\bfxStep\b/g) ?? []).length;
  chk('§B3 the step is READ by the changed sites (≥ 10 reads)', readers >= 10, `${readers}`);
  const mut = mainS.replace('Math.pow(trailDecay, fxStep)', 'Math.pow(trailDecay, speedFactor)');
  seed('§B2 vs a site that reads speedFactor', [/Math\.pow\(trailDecay, speedFactor\)/].some((re) => re.test(mut)));
}

// ---------------------------------------------------------------------------------------------------------------- §C
console.log('§C — off is a branch');
{
  const tm = read('src/post-processors/trans-map.ts');
  const tone = read('src/post-processors/tone-map.ts');
  const dye = read('src/post-processors/dye-field.ts');
  chk('§C1 trail: the pre-55 decay statement survives, the step only on its non-null branch',
    main.includes("const frameTrailDecayPre55 = fbTrailSeconds ? persistForFrame(trailDecay, 'seconds', fbDtSmooth) : trailDecay;")
    && main.includes('const frameTrailDecay = fxStep === null ? frameTrailDecayPre55 : Math.pow(trailDecay, fxStep);'));
  chk('§C2 warps: the summed offset line survives, scaled only under uFollowSpeed',
    /vec2 off = \(sOff \+ fOff \+ flOff \+ rOff \+ vOff \+ cOff \+ yOff\) \* uMix \* edgeFade \* parallax;\n[\s\S]{0,400}?if \(uFollowSpeed != 0\) off \*= uEffectStep;/.test(tm));
  chk('§C3 the scale precedes the NaN release and the clamp (invariant 20)',
    tm.indexOf('if (uFollowSpeed != 0) off *= uEffectStep;') < tm.indexOf('if (any(notEqual(off, off))'));
  chk('§C4 Time Warp: the pre-55 blend line survives inside uFollowSpeed == 0',
    /if \(uFollowSpeed == 0\) \{\n\s*fragColor = histBad \? fragColor : mix\(fragColor, hist, uTimeWarpAmount \* w\);/.test(tm));
  chk('§C5 echo: null uploads the pre-55 mix itself', tm.includes('this.effectStep === null ? echoMix : retimeBlend(echoMix, this.effectStep)'));
  chk('§C6 tone map: null uploads the pre-55 exposure itself', tone.includes('this.exposureScale === null ? this.exposure : this.exposure * this.exposureScale'));
  chk('§C7 dye: the pre-55 statements stay unconditional, the step overrides after',
    /^\s*gl\.uniform1f\(this\.uAdvectDecay, Math\.min\(1, Math\.max\(0, cfg\.decayRate\)\)\);\n[\s\S]{0,500}?if \(this\.effectStep !== null\) \{/m.test(dye));
  chk('§C8 the blit keeps its pre-55 statement and scales only under uFxOn',
    main.includes('void main() { fragColor = sanitiseTrail(sampleTrail(uTex, vUv)); if (uFxOn != 0) fragColor.rgb *= uFxScale; }'));
  const mutDye = dye.replace('    gl.uniform1f(this.uAdvectDecay, Math.min(1, Math.max(0, cfg.decayRate)));\n', '');
  seed('§C7 vs a dye retention folded into the conditional', !/^\s*gl\.uniform1f\(this\.uAdvectDecay, Math\.min\(1, Math\.max\(0, cfg\.decayRate\)\)\);\n[\s\S]{0,500}?if \(this\.effectStep !== null\) \{/m.test(mutDye));
}

// ---------------------------------------------------------------------------------------------------------------- §D
console.log('§D — the registry');
{
  const types = read('src/presets/types.ts');
  const rules = read('src/exploration/overlay-rules.ts');
  const tiles = read('src/ui/preview-grid/grid-tile-renderer.ts');
  const vfx = strip(read('src/ui/synthesis-lab/tabs/visual-fx.ts'));
  const comp = strip(read('src/ui/synthesis-lab/tabs/composer.ts'));
  const tips = read('src/ui/synthesis-lab/tooltips.ts');
  const fixture = read('tests/composer-fixture.ts');
  chk('§D1 the overlay type carries effectsFollowSpeed', /effectsFollowSpeed\?:\s+boolean;/.test(types));
  chk('§D2 the rule: snapped, never mutated (55.D7)', /effectsFollowSpeed: \{\n\s*group: 'motion', law: \{ kind: 'snap' \},\n\s*mutate: \{ kind: 'frozen'/.test(rules));
  chk('§D3 the export is value-gated (55.D10)', (main.match(/\.\.\.\(currentEffectsFollowSpeed \? \{ effectsFollowSpeed: true \} : \{\}\)/g) ?? []).length >= 2);
  chk('§D4 both apply paths read it', main.includes('currentEffectsFollowSpeed = preset.overlay?.effectsFollowSpeed === true;')
    && main.includes('currentEffectsFollowSpeed = ov?.effectsFollowSpeed === true;'));
  chk('§D5 a bypass carries it like speedFactor', main.includes('...(live.effectsFollowSpeed ? { effectsFollowSpeed: true } : {}),'));
  chk('§D6 the tiles forward it (55.D12)', /fxStep: preset\.overlay\?\.effectsFollowSpeed === true/.test(tiles) && /slot\.fxStep === null \? Math\.pow\(decayFactor, this\.stepFrames\)/.test(tiles));
  chk('§D7 BOTH panels carry the row (55.D17)', /key: 'effectsFollowSpeed'/.test(vfx) && /framingCheckRow\('Effects follow Speed'/.test(comp));
  chk('§D8 both tooltips exist', tips.includes("'effectsFollowSpeed':") && tips.includes("'composer.effectsFollowSpeed':"));
  chk('§D9 the hook reads it on both sides', main.includes('effectsFollowSpeed: currentEffectsFollowSpeed,') && fixture.includes("'effectsFollowSpeed'"));
  seed('§D7 vs the Composer row missing', !/framingCheckRow\('Effects follow Speed'/.test(comp.replace("framingCheckRow('Effects follow Speed'", "framingCheckRow('X'")));
}

// ---------------------------------------------------------------------------------------------------------------- §E
console.log('§E — the freeze');
{
  chk('§E1 the decay draw is skipped at step 0', mainS.includes('if (fxStep !== 0) gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);'));
  chk('§E2 both warp-pass calls are skipped at step 0', mainS.includes('if (currentTransMapBeforeParticles && fxStep !== 0) runTransMapPass(state, dt);')
    && mainS.includes('if (!currentTransMapBeforeParticles && fxStep !== 0) runTransMapPass(state, dt);'));
  chk('§E3 the draws into the trail and the dye injection are skipped at step 0',
    /if \(fxStep !== 0\) \{\n\s*if \(dyeOverlayActive\(\)\) \{/.test(mainS) && mainS.includes('if (fxStep !== 0) dyeProcessor.inject('));
  chk('§E4 the present blit resets its compensation flag after BOTH presents', (mainS.match(/if \(fxExposure !== null\) gl\.uniform1i\(uBlitFxOn, 0\);/g) ?? []).length === 2);
  const mut = mainS.replace('if (fxExposure !== null) gl.uniform1i(uBlitFxOn, 0);', '');
  seed('§E4 vs a missing reset', (mut.match(/if \(fxExposure !== null\) gl\.uniform1i\(uBlitFxOn, 0\);/g) ?? []).length !== 2);
}

// ---------------------------------------------------------------------------------------------------------------- §F
console.log('§F — the demo');
{
  const legacy = readFileSync(join(ROOT, 'public', 'psss_presets.json'), 'utf8');
  const { loadLibrary } = await import('../src/presets/library.ts');
  const { PresetManager } = await import('../src/presets/manager.ts');
  const mgr = new PresetManager();
  loadLibrary(mgr, JSON.parse(legacy.slice(legacy.indexOf('{')).replace(/;\s*$/, '')));
  const names = mgr.list();
  const demo = mgr.get('Earth flowing in Space');
  const parent = mgr.get('Earth at Night');
  chk('§F1 the demo exists and carries the switch', !!demo && demo.overlay?.effectsFollowSpeed === true);
  chk('§F2 at half its parent\'s Speed', !!demo && !!parent && near(demo.overlay.speedFactor, (parent.overlay?.speedFactor ?? 1) / 2, 1e-9),
    demo ? `${demo.overlay?.speedFactor} vs ${parent?.overlay?.speedFactor}` : 'missing');
  // The declared demos — every other preset has the switch off. Each is its parent at half Speed.
  const DEMOS = { 'Black Hole & Nebula': 'Black Hole', 'Earth flowing in Space': 'Earth at Night' };
  // The owner's further presets with the switch on (not demos of the half-Speed rule): carriers, without the §F5 check.
  // `Chuba Chubs I` / `Chuba Chubs II` (owner exports 2026-12-19, the "Earth flowing in Space v2" pair) carry it
  // because the export does — the bodies are verbatim and the switch rides with them.
  // `Mad Artist` / `Psychedelic` (owner exports 2026-12-19, the "Chuba Chubs II" pair) likewise — measured on both.
  const OWNER_CARRIERS = ['Artist gone Mad', 'Cosmic Maelstrom', 'Chuba Chubs I', 'Chuba Chubs II', 'Mad Artist', 'Psychedelic'];   // the first renamed by the owner 12-02
  const carriers = names.filter((n) => mgr.get(n).overlay?.effectsFollowSpeed === true);
  chk('§F4 only the declared demos carry the switch (it is off on every existing preset)',
    carriers.length === Object.keys(DEMOS).length + OWNER_CARRIERS.length
    && carriers.every((n) => n in DEMOS || OWNER_CARRIERS.includes(n)), carriers.join(', '));
  const halves = Object.entries(DEMOS).filter(([d, par]) => !(mgr.get(d) && mgr.get(par)
    && near(mgr.get(d).overlay.speedFactor, (mgr.get(par).overlay?.speedFactor ?? 1) / 2, 1e-9)));
  chk('§F5 every demo runs at half its parent\'s Speed', halves.length === 0, halves.map(([d]) => d).join(', '));
  // §F3 (the LAST-preset clause) and its seed went with the owner's 2026-12-18 overturn — "Earth stays last" was never
  // a decision. The §F2 seed keeps §F seeded (rules §2: a section without a seeded defect proves nothing).
  seed('§F2 vs a demo at its parent\'s full Speed', !near(parent?.overlay?.speedFactor ?? 1, (parent?.overlay?.speedFactor ?? 1) / 2, 1e-9));
}

console.log(`\nspeedcheck: ${pass} passed, ${fail} failed${calibFail ? `, ${calibFail} CALIBRATION FAILURES` : ''}`);
process.exit(fail > 0 || calibFail > 0 ? 1 : 0);
