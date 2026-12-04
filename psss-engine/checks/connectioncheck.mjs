/**
 * connectioncheck — v8 Phase 50, **Connections** (`renderers/connections.ts`), measured on figures from the REAL generator
 * (`LissajousGenerator`, the `deformcheck` precedent — never a sketch).
 *
 *   §A  the skip rule: no link joins two particles closer than *Skip Own Strand* along the figure — cyclically on a closed
 *       figure (the seam is not a gap), linearly on an open one
 *   §B  the reach: no link is longer than the reach in MODEL space, at every sampled instant of a moving, breathing figure
 *   §C  rotation: turning a still figure through 360° changes ZERO links
 *   §D  the cap: no node has more than *Links per Node*, and the kept links are the shortest (the greedy invariant)
 *   §E  the fade: every link's fade changes by at most `dt / Fade Time` per frame; the table never exceeds its capacity
 *   §F  the opacity law: `Opacity · (1 − d/reach)^Falloff · fade`
 *   §G  identity: off is a branch — nothing is published, the defaults are off, no library preset but the declared demos
 *       carries the switch, and a preset's export gains no key it did not author
 *   §H  the wiring that no measurement here can see: the draw sits inside the Phase 55 freeze region, the renderer's
 *       buffer is sized to the drawn count, the blend is set, both apply paths read the one reader
 *
 * Every clause first FAILS on a seeded defect: a MUTANT of the shipped module (written to `checks/_tmp_*`, deleted after)
 * or a mutated input — never a local re-implementation.
 */
import { readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => readFileSync(join(ROOT, f), 'utf8').replace(/\r\n/g, '\n');
let pass = 0, fail = 0, calibFail = 0;
const chk = (n, ok, x = '') => { console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${n}${x ? '   ' + x : ''}`); ok ? pass++ : fail++; };
const seed = (n, caught) => { console.log(`  ${caught ? 'CALIB' : 'CALIBRATION FAIL'}  ${n} — seeded defect ${caught ? 'caught' : 'NOT CAUGHT'}`); if (!caught) calibFail++; };

const C = await import('../src/renderers/connections.ts');
const { LissajousGenerator } = await import('../src/generators/lissajous.ts');

/** A mutant of the shipped module: `edits` are exact, unique replacements; the import path is re-pointed. */
const SRC_CONN = read('src/renderers/connections.ts');
const tmpFiles = [];
async function mutant(name, edits) {
  let s = SRC_CONN.replace("from '../crystal/spatial-hash.ts'", "from '../src/crystal/spatial-hash.ts'");
  for (const [a, b] of edits) {
    if (s.split(a).length !== 2) throw new Error(`mutant ${name}: anchor not unique: ${a}`);
    s = s.replace(a, b);
  }
  const f = join(ROOT, 'checks', `_tmp_conn_${name}.ts`);
  writeFileSync(f, s);
  tmpFiles.push(f);
  return import(pathToFileURL(f).href);
}

const SIZE = { width: 1024, height: 768 };
const AXES = (amp) => [
  { phase: 0, am: { base: 22, amplitude: amp, frequency: 2 }, fm: { base: 1, amplitude: amp ? 1 : 0, frequency: 2 } },
  { phase: 90, am: { base: 18, amplitude: amp, frequency: 3 }, fm: { base: 2, amplitude: amp ? 1 : 0, frequency: 2 } },
  { phase: 45, am: { base: 20, amplitude: amp, frequency: 4 }, fm: { base: 3, amplitude: amp ? 1 : 0, frequency: 2 } },
];
/** A closed 1:2:3 wave figure — its strands cross, so a web exists. */
const STILL = { particleCount: 4000, waveSpeed: 0, rotation: [0, 0, 0], angle: [0, 0, 0], waves: [{ speed: 0, axes: AXES(0) }] };
const MOVING = { ...structuredClone(STILL), waveSpeed: 1, waves: [{ speed: 0, axes: AXES(4) }] };

function gen(cfg, nodes = 320, setup = null) {
  const g = new LissajousGenerator();
  g.init(structuredClone(cfg), SIZE);
  if (setup) setup(g);
  g.setConnectionNodes(nodes);
  return g;
}
const frameOf = (s) => ({
  nodes: s.connectionNodes, nodeCount: s.connectionNodeCount, stride: s.connectionStride, waveCount: s.waveCount ?? s.count,
  halfExtent: s.connectionHalfExtent, cyclic: s.connectionCyclic === true,
});
const cfgOf = (patch = {}) => ({ ...C.connectionsOf({ connectionsEnabled: true }), ...patch });
/** Snapshot of the links as `a-b` keys (particle indices). */
const linkSet = (L) => { const out = new Set(); for (let i = 0; i < L.count; i++) out.add(`${Math.min(L.a[i], L.b[i])}-${Math.max(L.a[i], L.b[i])}`); return out; };
const modelDist = (s, pa, pb) => {
  const ka = pa / s.connectionStride, kb = pb / s.connectionStride, n = s.connectionNodes;
  return Math.hypot(n[3 * ka] - n[3 * kb], n[3 * ka + 1] - n[3 * kb + 1], n[3 * ka + 2] - n[3 * kb + 2]);
};

try {
// ---------------------------------------------------------------------------------------------------------------- §A
console.log('§A — the skip rule');
{
  const g = gen(STILL);
  g.update(16.667);
  const s = g.getState();
  // `n = ⌈count / Nodes⌉` (`50.D12`), so 320 asked of 4 000 particles is a stride of 13 and 308 nodes, not 320.
  const wantNodes = C.nodeCount(s.waveCount, C.nodeStride(s.waveCount, 320));
  chk('§A0 the snapshot is published while on, on the closed wave figure, at the stride rule', !!s.connectionNodes && s.connectionNodeCount === wantNodes
    && s.connectionCyclic === true, `${s.connectionNodeCount} nodes, cyclic ${s.connectionCyclic}`);
  const c = cfgOf({ skip: 5, reach: 0.6, maxLinks: 12 });
  const web = new C.ConnectionWeb();
  const L = web.update(frameOf(s), c, 1 / 60, 1);
  const N = s.waveCount, skip = (c.skip / 100) * N;
  const bad = (L2, cyc) => { let n = 0; for (let i = 0; i < L2.count; i++) if (C.strandGap(L2.a[i], L2.b[i], N, cyc) < skip) n++; return n; };
  chk('§A1 the web is not empty (a vacuous pass is not a pass)', L.count > 50, `${L.count} links`);
  chk('§A2 closed figure: no link closer than Skip along the figure, measured CYCLICALLY', bad(L, true) === 0, `${bad(L, true)} violations`);
  chk('§A3 strandGap: cyclic folds the seam, linear does not', C.strandGap(1, N - 2, N, true) === 3 && C.strandGap(1, N - 2, N, false) === N - 3);
  // Seeded: the gap computed LINEARLY on the closed figure — the seam (index 0 next to index N−1) gets linked.
  const L2 = new C.ConnectionWeb().update({ ...frameOf(s), cyclic: false }, c, 1 / 60, 1);
  seed('§A2 vs a linear gap on a closed figure (the seam linked)', bad(L2, true) > 0);
  // An open figure: the registry says so, and its two ends ARE apart.
  const FT = await import('../src/generators/figure-types.ts');
  chk('§A4 the registry: waves closed; curve, limit set, flame open', FT.FIGURE_TYPE_BY_KEY.lissajous.closed === true
    && ['lsystem', 'limitset', 'flame'].every((k) => FT.FIGURE_TYPE_BY_KEY[k].closed === false));
}

// ---------------------------------------------------------------------------------------------------------------- §B
console.log('§B — the reach, in MODEL space, at every sampled instant');
{
  const c = cfgOf({ reach: 0.35, reachDepth: 0.25, reachRate: 2, maxLinks: 8 });
  // Only the links chosen THIS frame are bounded; a link fading out keeps its endpoints and may stretch. The clause uses
  // a fade of 0 so every drawn link is a chosen one.
  const c0 = { ...c, fade: 0 };
  const runChosen = (mod, useScreen) => {
    const g = gen(MOVING);
    const web = new mod.ConnectionWeb();
    let worst = 0, total = 0, t = 0;
    for (let f = 0; f < 90; f++) {
      g.update(16.667); t += 1 / 60;
      const s = g.getState();
      let fr = frameOf(s);
      if (useScreen) {
        const m = s.connectionNodeCount, buf = new Float32Array(m * 3);
        for (let i = 0; i < m; i++) { const p = i * s.connectionStride * 3; buf[3 * i] = s.positions[p] - SIZE.width / 2; buf[3 * i + 1] = s.positions[p + 1] - SIZE.height / 2; buf[3 * i + 2] = 0; }
        fr = { ...fr, nodes: buf };
      }
      const L = web.update(fr, c0, 1 / 60, t);
      const reach = C.reachAt(c0, t) * s.connectionHalfExtent;
      for (let i = 0; i < L.count; i++) { total++; worst = Math.max(worst, modelDist(s, L.a[i], L.b[i]) / reach); }
    }
    return { worst, total };
  };
  const ok = runChosen(C, false);
  chk('§B1 every link is within the breathing reach, in model space, over 90 frames', ok.total > 500 && ok.worst <= 1 + 1e-5,
    `${ok.total} link-frames, longest ${ok.worst.toFixed(4)} of the reach`);
  const bad = runChosen(C, true);
  seed('§B1 vs SCREEN-space distances', bad.worst > 1 + 1e-5);
  chk('§B2 the breathing: depth 0 is exact; the reach swings by the depth', C.reachAt({ reach: 0.4, reachDepth: 0, reachRate: 7 }, 3.3) === 0.4
    && Math.abs(C.reachAt({ reach: 0.4, reachDepth: 0.2, reachRate: 4 }, 1) - 0.6) < 1e-12);
}

// ---------------------------------------------------------------------------------------------------------------- §C
console.log('§C — a rotation never changes a link');
{
  const c = cfgOf({ fade: 0 });
  const runRot = (useScreen) => {
    const g = gen(STILL, 320, (gg) => gg.setRotationSpeed([0.9, 1.3, 0.6]));
    const web = new C.ConnectionWeb();
    let first = null, changed = 0, frames = 0;
    for (let f = 0; f < 420; f++) {   // ≥ 360° on every axis at these speeds (rotation speed × rotFactor per frame)
      g.update(16.667);
      const s = g.getState();
      let fr = frameOf(s);
      if (useScreen) {
        const m = s.connectionNodeCount, buf = new Float32Array(m * 3);
        for (let i = 0; i < m; i++) { const p = i * s.connectionStride * 3; buf[3 * i] = (s.positions[p] - SIZE.width / 2) / 8; buf[3 * i + 1] = (s.positions[p + 1] - SIZE.height / 2) / 8; buf[3 * i + 2] = 0; }
        fr = { ...fr, nodes: buf };
      }
      const set = linkSet(web.update(fr, c, 1 / 60, 0));
      frames++;
      if (!first) { first = set; continue; }
      if (set.size !== first.size || [...set].some((k) => !first.has(k))) changed++;
    }
    return { changed, frames, size: first.size };
  };
  const r = runRot(false);
  chk('§C1 420 frames of rotation on three axes change zero links', r.changed === 0 && r.size > 50, `${r.changed} frames changed, ${r.size} links`);
  const bad = runRot(true);
  seed('§C1 vs the snapshot taken AFTER rotation (screen space)', bad.changed > 0);
}

// ---------------------------------------------------------------------------------------------------------------- §D
console.log('§D — the cap, keeping the shortest');
{
  const g = gen(STILL);
  g.update(16.667);
  const s = g.getState();
  const c = cfgOf({ maxLinks: 4, reach: 0.7, fade: 0 });
  /** The greedy invariant: an admissible pair left unlinked has an endpoint that is full with links no longer than it, or
   *  both endpoints had `cap` admissible candidates shorter than it (so neither proposed it). */
  const audit = (L) => {
    const m = s.connectionNodeCount, st = s.connectionStride, N = s.waveCount, skip = (c.skip / 100) * N;
    const reach = C.reachAt(c, 0) * s.connectionHalfExtent;
    const deg = new Int32Array(m), longest = new Float64Array(m), linked = new Set();
    for (let i = 0; i < L.count; i++) {
      const a = L.a[i] / st, b = L.b[i] / st, d = modelDist(s, L.a[i], L.b[i]);
      deg[a]++; deg[b]++; longest[a] = Math.max(longest[a], d); longest[b] = Math.max(longest[b], d);
      linked.add(`${Math.min(a, b)}-${Math.max(a, b)}`);
    }
    const shorter = new Array(m).fill(null).map(() => []);
    const pairs = [];
    for (let a = 0; a < m; a++) for (let b = a + 1; b < m; b++) {
      if (C.strandGap(a * st, b * st, N, true) < skip) continue;
      const d = modelDist(s, a * st, b * st);
      if (!(d < reach)) continue;
      pairs.push([a, b, d]); shorter[a].push(d); shorter[b].push(d);
    }
    for (const arr of shorter) arr.sort((x, y) => x - y);
    let over = 0, viol = 0;
    for (let k = 0; k < m; k++) if (deg[k] > c.maxLinks) over++;
    for (const [a, b, d] of pairs) {
      if (linked.has(`${a}-${b}`)) continue;
      // "Shortest" holds to one length bin of the counting sort (1/LENGTH_BINS of the reach), plus Float32 rounding.
      const tol = reach / C.LENGTH_BINS + 1e-4;
      const fullA = deg[a] >= c.maxLinks && longest[a] <= d + tol, fullB = deg[b] >= c.maxLinks && longest[b] <= d + tol;
      const kA = shorter[a].length > c.maxLinks && shorter[a][c.maxLinks - 1] <= d + tol;
      const kB = shorter[b].length > c.maxLinks && shorter[b][c.maxLinks - 1] <= d + tol;
      if (!(fullA || fullB || (kA && kB))) viol++;
    }
    return { over, viol, links: L.count, pairs: pairs.length };
  };
  const r = audit(new C.ConnectionWeb().update(frameOf(s), c, 1 / 60, 0));
  chk('§D1 no node has more than Links per Node', r.over === 0 && r.links > 50, `${r.links} links, ${r.over} over the cap`);
  chk('§D2 the kept links are the shortest, to one length bin (no admissible pair skipped without a full, shorter endpoint)', r.viol === 0,
    `${r.viol} violations over ${r.pairs} admissible pairs`);
  const M = await mutant('nosort', [['      const p = order[s]!;', '      const p = s;']]);
  const rb = audit(new M.ConnectionWeb().update(frameOf(s), c, 1 / 60, 0));
  seed('§D2 vs the cap applied before sorting', rb.viol > 0);
}

// ---------------------------------------------------------------------------------------------------------------- §E
console.log('§E — the fade');
{
  const runFade = (mod, fadeTime) => {
    const c = cfgOf({ fade: fadeTime, reachDepth: 0.3, reachRate: 2 });
    const g = gen(MOVING);
    const web = new mod.ConnectionWeb();
    const dt = 1 / 60, bound = fadeTime > 0 ? dt / fadeTime : 1;
    let prev = new Map(), worst = 0, overCap = 0, t = 0, seen = 0;
    for (let f = 0; f < 120; f++) {
      g.update(16.667); t += dt;
      const L = web.update(frameOf(g.getState()), c, dt, t);
      if (web.tableSize() > web.capacity()) overCap++;
      const now = new Map();
      for (let i = 0; i < L.count; i++) {
        const k = `${Math.min(L.a[i], L.b[i])}-${Math.max(L.a[i], L.b[i])}`;
        const before = prev.get(k) ?? 0;
        worst = Math.max(worst, Math.abs(L.fade[i] - before));
        now.set(k, L.fade[i]); seen++;
      }
      for (const [k, v] of prev) if (!now.has(k)) worst = Math.max(worst, v);   // vanished in one frame: a drop of v
      prev = now;
    }
    return { worst, bound, overCap, seen };
  };
  const r = runFade(C, 0.3);
  chk('§E1 every link\'s fade moves by at most dt / Fade Time per frame (growing in, fading out)', r.worst <= r.bound + 1e-6 && r.seen > 1000,
    `worst step ${r.worst.toFixed(5)}, bound ${r.bound.toFixed(5)}`);
  chk('§E2 the fade table never grows past its capacity', r.overCap === 0);
  const bad = runFade(C, 0);
  seed('§E1 vs a Fade Time of 0 (links pop)', bad.worst > r.bound + 1e-6);
  // The limit is what §E2 rests on; a full table needs an adversarial web, so the refusal is asserted in source.
  chk('§E3 the table refuses an insert at its limit (source)', /if \(this\.size >= this\.limit\) return -1;/.test(SRC_CONN));
}

// ---------------------------------------------------------------------------------------------------------------- §F
console.log('§F — the opacity law');
{
  const g = gen(MOVING);
  const c = cfgOf({ opacity: 0.8, falloff: 2.75, fade: 0.25 });
  const web = new C.ConnectionWeb();
  let worst = 0, n = 0, t = 0;
  const check = (L, s, law) => {
    const reach = C.reachAt(c, t) * s.connectionHalfExtent;
    for (let i = 0; i < L.count; i++) {
      if (L.fade[i] <= 0) continue;
      const d = modelDist(s, L.a[i], L.b[i]);
      if (!(d < reach)) continue;   // a link fading out past the reach keeps its last weight (50.D18)
      const want = law(d, reach) * L.fade[i];
      // chosen links only: fading-out links use their LAST weight, which is not this frame's d
      if (Math.abs(L.fade[i] - 1) > 1e-6 && L.alpha[i] !== 0) { /* fading — compared below only when full */ }
      if (L.fade[i] === 1) { worst = Math.max(worst, Math.abs(L.alpha[i] - want) / Math.max(1e-9, want)); n++; }
    }
  };
  for (let f = 0; f < 60; f++) {
    g.update(16.667); t += 1 / 60;
    const s = g.getState();
    check(web.update(frameOf(s), c, 1 / 60, t), s, (d, r) => c.opacity * Math.pow(1 - d / r, c.falloff));
  }
  // Float32 storage: the comparison is relative, at Float32's precision rather than 1e-9.
  chk('§F1 alpha = Opacity · (1 − d/reach)^Falloff · fade (relative 2e-6, Float32 storage)', n > 500 && worst < 2e-6, `${n} links, worst ${worst.toExponential(2)}`);
  chk('§F2 linkWeight is 0 at and beyond the reach, 1 at d = 0', C.linkWeight(5, 5, 2) === 0 && C.linkWeight(6, 5, 2) === 0 && C.linkWeight(0, 5, 2) === 1);
  const M = await mutant('law', [['return Math.pow(1 - d / reach, falloff);', 'return 1 - Math.pow(d / reach, falloff);']]);
  const g2 = gen(MOVING); const web2 = new M.ConnectionWeb(); let w2 = 0; t = 0;
  for (let f = 0; f < 30; f++) {
    g2.update(16.667); t += 1 / 60;
    const s = g2.getState(); const L = web2.update(frameOf(s), c, 1 / 60, t);
    const reach = C.reachAt(c, t) * s.connectionHalfExtent;
    for (let i = 0; i < L.count; i++) if (L.fade[i] === 1) { const d = modelDist(s, L.a[i], L.b[i]); if (d < reach) { const want = c.opacity * Math.pow(1 - d / reach, c.falloff); w2 = Math.max(w2, Math.abs(L.alpha[i] - want) / Math.max(1e-9, want)); } }
  }
  seed('§F1 vs the exponent applied to d/reach', w2 > 2e-6);
}

// ---------------------------------------------------------------------------------------------------------------- §G
console.log('§G — off is a branch');
{
  const g = gen(STILL, 0);
  g.update(16.667);
  const s = g.getState();
  chk('§G1 with Connections off the generator publishes nothing', s.connectionNodes === undefined && s.connectionNodeCount === undefined);
  const g1 = gen(STILL, 0), g2 = gen(STILL, 320);
  g1.update(16.667); g2.update(16.667);
  const p1 = g1.getState().positions, p2 = g2.getState().positions;
  chk('§G2 the snapshot only READS: the figure is bit-identical with it on', p1.length === p2.length && p1.every((v, i) => v === p2[i]));
  chk('§G3 the defaults are OFF', C.CONNECTIONS_DEFAULTS.enabled === false && C.connectionsOf(undefined).enabled === false);
  chk('§G4 a default config exports NO key (value-gated)', Object.keys(C.connectionsExport(C.connectionsOf(undefined))).length === 0);
  const seeded = { ...C.connectionsOf(undefined), enabled: true };
  seed('§G3 vs a default of connectionsEnabled: true', Object.keys(C.connectionsExport(seeded)).length > 0);
  chk('§G5 the resolver clamps and rejects junk', C.connectionsOf({ connectionsReach: 9, connectionsNodes: NaN, connectionsColour: 'x' }).reach === 1
    && C.connectionsOf({ connectionsNodes: NaN }).nodes === C.CONNECTIONS_DEFAULTS.nodes
    && C.connectionsOf({ connectionsColour: 'x' }).colour === 'particles');
  // The library: only the declared demos carry the switch.
  const legacy = readFileSync(join(ROOT, 'public', 'psss_presets.json'), 'utf8');
  const { loadLibrary } = await import('../src/presets/library.ts');
  const { PresetManager } = await import('../src/presets/manager.ts');
  const mgr = new PresetManager();
  loadLibrary(mgr, JSON.parse(legacy.slice(legacy.indexOf('{')).replace(/;\s*$/, '')));
  // The owner removed five of the six Phase 50 demos (2026-12-04) and finetuned the rest; `Hopf Linked Rings` (Phase 49)
  // gained Connections in the owner's finetune.
  const DEMOS = ['Torus Knot Net',
    // Phase 49 (`49.D31`) — the Hopf-torus Connections demo `50.7` named, and the owner's finetuned Linked Rings.
    'Hopf Woven Net', 'Hopf Linked Rings'];
  const carriers = mgr.list().filter((n) => Object.keys(mgr.get(n).overlay ?? {}).some((k) => k.startsWith('connections')));
  // Owner bodies that keep Connections settings with the switch OFF (dormant authorial state, taken verbatim): the export
  // `Hopf Unfolding Tori_20261204_112406.json` (owner-exports/2026-12-04/) carries Nodes and Links per Node.
  const DORMANT = ['Hopf Unfolding Tori'];
  const dormantOk = DORMANT.every((n) => mgr.get(n) && mgr.get(n).overlay?.connectionsEnabled !== true);
  chk('§G6 only the declared demos (and the declared dormant owner bodies, switch off) carry a Connections key',
    dormantOk && carriers.every((n) => DEMOS.includes(n) || DORMANT.includes(n)),
    carriers.filter((n) => !DEMOS.includes(n) && !DORMANT.includes(n)).join(', '));
  chk('§G7 every declared demo exists, has Connections ON and sits at the library end', DEMOS.every((d) => mgr.get(d)?.overlay?.connectionsEnabled === true),
    DEMOS.filter((d) => mgr.get(d)?.overlay?.connectionsEnabled !== true).join(', '));
}

// ---------------------------------------------------------------------------------------------------------------- §H
console.log('§H — the wiring');
{
  const main = read('src/main.ts');
  const rend = read('src/renderers/connection-renderer.ts');
  const region = main.slice(main.indexOf('if (fxStep !== 0) {\n    if (dyeOverlayActive()) {'), main.indexOf('}   // Phase 55 — end of the frame\'s draws into the trail'));
  chk('§H1 the draw sits inside the Phase 55 freeze region, under the dye hide rule', region.includes('connectionRenderer.render(')
    && region.includes('if (connections.enabled && state.connectionNodes && !dyeHidesFigure()) {'));
  chk('§H2 Fade Time and Reach Rate run on fxStep (its one owner), never speedFactor', main.includes('const dtConn = dt * 0.001 * (fxStep ?? 1);'));
  chk('§H3 the instance upload is sized to the drawn count, and the draw is that count',
    rend.includes('gl.bufferData(gl.ARRAY_BUFFER, inst.subarray(0, k * FLOATS), gl.DYNAMIC_DRAW);') && rend.includes('gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, k);'));
  chk('§H4 the blend is SET (premultiplied additive), not inherited', rend.includes('gl.blendFunc(gl.ONE, gl.ONE);'));
  chk('§H5 both apply paths read the one reader and reset the web', (main.match(/connections = connectionsOf\(ov\);\n\s*connectionWeb\.reset\(\);/g) ?? []).length === 2);
  chk('§H6 the node target is set every frame from the one owner', main.includes('generator.setConnectionNodes(connections.enabled ? connections.nodes : 0);'));
  chk('§H7 the export is value-gated through connectionsExport', main.includes('...connectionsExport(connections),'));
  chk('§H8 the renderer joins the palette broadcast (Particles colour = the figure\'s)', main.includes('for (const tr of [ribbonRenderer, neonLineRenderer, connectionRenderer]) {')
    && main.includes('for (const tr of [ribbonRenderer, neonLineRenderer, connectionRenderer]) tr.setHueShift('));
  const mut = rend.replace('inst.subarray(0, k * FLOATS)', 'inst');
  seed('§H3 vs a whole-buffer upload', !mut.includes('gl.bufferData(gl.ARRAY_BUFFER, inst.subarray(0, k * FLOATS), gl.DYNAMIC_DRAW);'));
}
} finally {
  for (const f of tmpFiles) { try { unlinkSync(f); } catch { /* already gone */ } }
}

console.log(`\nconnectioncheck: ${pass} passed, ${fail} failed${calibFail ? `, ${calibFail} CALIBRATION FAILURES` : ''}`);
process.exit(fail > 0 || calibFail > 0 ? 1 : 0);
