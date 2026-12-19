/**
 * v8 `31.2` (`E112`/`E113`/`E137`) — **the per-particle channel drivers, and this list is the ONE
 * enumeration.**
 *
 * ⚠️ **IT LIVES HERE RATHER THAN IN `generators/lissajous.ts`, WHICH OWNS THE OPERATOR, because
 * `presets/types.ts` names it too and already imports this module** — putting it beside the implementation
 * would have pointed the preset format at the generator, which is the wrong direction for the one module
 * every other one reads.
 *
 * ⚠️ `RENDER_MODE_LABELS` is the precedent for what this buys and what it does not: a union buys type
 * safety, **not enumeration coverage.** Every reader must be an exhaustive map keyed by the union, never an
 * `if`-chain that falls through to a default — the shape that made the Time Warp source picker ship with
 * two of its three members.
 *
 * ⚠️ **`age` IS ABSENT ON PURPOSE AND IS NOT AN OMISSION TO FIX.** Nothing here gives a wave particle an
 * age: `pos` is a single global clock shared by every particle, and `lifetimes` exists only while a
 * material is live. An `age` driver would therefore be either globally flat — every particle identical, so
 * the channel is inert — or silently material-dependent.
 */
/**
 * What drives the per-particle size/alpha/lightness channels.
 *
 * v8 `33.5` — ⚠️⚠️ **`'escape'` IS THE FIRST MEMBER WHOSE DATA CAN BE ABSENT AT RUNTIME**, and the only
 * one that encodes a particle's position RELATIVE TO A FRACTAL SET rather than relative to its own index
 * or motion. It is populated only by the two escape-time attractor types, so:
 *   - the generator falls back to `'index'` when the array is short (resolved ONCE outside the loop);
 *   - the Lab HIDES the option unless an escape-time attractor is live (`33.D17`), rather than offering a
 *     control that reads inert — invariant 13's shape.
 *
 * ⚠️ **Adding a member here is caught by `CHANNEL_DRIVER_LABELS` (a total `Record`) and NOT by
 * `CHANNEL_DRIVERS` (a plain array the picker is built from).** That one-way gap is documented at the
 * label record and is why both must be edited together.
 */
export type ChannelDriver = 'index' | 'velocity' | 'depth' | 'colourPhase' | 'escape' | 'trap' | 'basin' | 'scale' | 'flameColour'
  // Phase 49 (`49.D25`) — the fourth coordinate after rotation, of a 4-D figure.
  | 'wCoord'
  /*
   * Phase 59 (`59.D2`) — the ON-SCREEN CURVATURE of the strand a particle sits on: an ordered figure's own
   * line quality, estimated per frame from this frame's SCREEN positions over arc length (`59.D3`, never
   * analytic — what the eye sees is the projected curve after every operator). Meaningful only where
   * consecutive particles are consecutive points of a line; anywhere else the generator falls back to
   * `'index'` (resolved ONCE outside the loop, the `escape` shape) and the picker hides the option
   * (`33.D17`'s rule, `59.D6`).
   */
  | 'curvature';

export interface GeneratorState {
  positions: Float32Array;
  colors: Float32Array;
  depths: Float32Array;
  velocities: Float32Array;
  count: number;
  temperatures?: Float32Array;
  lifetimes?: Float32Array;
  materialTags?: Uint8Array;
  velocityDirs?: Float32Array;
  /**
   * v8 `31.2` (`E112`/`E113`/`E137`) - **per-particle appearance, THREE floats per slot, packed:
   * `[sizeMul, alphaMul, lightMul]`.**
   *
   * ⚠️ **ONE PACKED ATTRIBUTE RATHER THAN THREE** (`31.D3`): one new buffer against the nine already
   * bound, one upload per pass, one invariant-6 obligation. The three channels are driven by ONE shared
   * selector (`31.D4`), so the same particles are large, bright and opaque together - which reads as
   * structure rather than as noise.
   *
   * ⚠️ **ABSENT MEANS NEUTRAL, AND ABSENCE IS THE GATE.** All three amounts at 0 publishes nothing and
   * computes nothing, so a preset authored before `31.2` is bit-identical. Every consumer must then treat
   * all three multipliers as 1 - **never as 0**, which would be an invisible figure.
   *
   * ⚠️ **Length is `count * 3`, covering the tail blocks too.** Sparks, the liquid pool and crystals are
   * separate populations with no curve parameter, so they carry the neutral `(1, 1, 1)` - but they must
   * carry it, because both particle passes upload this buffer at the full instance length (invariant 6)
   * and a short one makes ANGLE drop the entire draw.
   */
  channels?: Float32Array;
  /**
   * Phase 47 (`47.6`) — **the escape-time FIELD channel the palette's field mappings sample** (`escape`, `trapPoint`,
   * `trapAxis`, `basin`, `branch` — all palette mapping 6), one float per WAVE particle in `[0, 1]`. ⚠️ **Absent unless
   * the mapping asks for it AND the figure has that data** (an escape-type attractor with a live blend; `basin` on
   * Newton; `branch` on the On-the-set layout) — the renderer then degrades the mapping to Depth. ⚠️ **Only
   * `waveCount` long**: the tail blocks carry no field, so the renderer pads them with zeros (invariant 7).
   */
  fields?: Float32Array;
  /**
   * Phase 60 (`60.D5`) — **the figure BRIGHTNESS output: a per-particle lightness multiplier (1 = untouched) the
   * figure writes**, multiplied into the packed lightness channel exactly where Particle Light's multiplier is
   * (`main.ts`, Phase 58 `58.C`). Two users: the comets' tails
   * (`60.D17`), the double slit's growing front (`60.D21`). ⚠️ **ABSENT MEANS THE PRE-60 PATH VERBATIM** — a
   * preset whose figure publishes nothing here is bit-identical, the same gate contract `channels` and `fields`
   * carry. ⚠️ Only the WAVE population carries it (the figure owns wave particles); tail slots read the neutral 1.
   * ⚠️ It reaches the point / splat pass only, like every lightness channel (rules §8 — the accepted limit).
   */
  figureLight?: Float32Array;
  /**
   * v8 Phase 28 re-test (2026-11-18) — **this state is a SUBSET that consists of the spark block and nothing else**
   * (`drawSparkSubset()` in `main.ts`, the Neon Lines / Ribbon path). A subset carries no `waveCount` — that absence is
   * what keeps the figure cull and the full-figure branches off it — so the splat pass cannot find the spark range by
   * index; this marker tells it the WHOLE draw is sparks, so they draw at `sparks.splatRadius` and not the material's.
   * ⚠️ Never set on any other subset: Ribbon's `hybrid` point subset is WAVE particles and must keep the material size.
   */
  sparkSubset?: boolean;
  /**
   * Per-SLOT crystal flag: 1 = this slot is a crystal, 0 = it is a wave particle or a spark.
   * Absent means the crystal pool is empty and every renderer takes its existing paths unchanged.
   *
   * v8 Phase 8a-3 INVERTED the meaning of this field. It used to mark a wave particle that had
   * permanently stopped moving — freezing was a destructive CONVERSION, so each crystal was a
   * particle subtracted from the figure, which developed holes and frozen arc gaps. Freezing is now
   * BIRTH: `CrystalPool` owns its own slots and they are CONCATENATED after the wave particles, so
   * no wave particle is ever frozen and the figure always renders its full particle count.
   *
   * Canonical slot order is `[wave][sparks][liquid][crystals]`, so this mask is 1 across exactly one
   * contiguous TAIL range and 0 everywhere below it. Consumers use it for two things: the crystal
   * pass draws only the slots where it is 1, and the additive/material passes suppress exactly
   * those slots so nothing is drawn twice.
   *
   * Length is `count`.
   */
  frozen?: Uint8Array;
  /**
   * Per-slot crystal growth scalar, published on the same gate as `frozen`.
   *
   * 0 → 1 while a crystal nucleates, 1 while Solid, 1 → 0 while it melts. The crystal pass scales
   * BOTH the hexagon radius and the alpha by it, so this single scalar produces the fade-in and
   * the fade-out. Absent means no crystal is live; renderers must then treat growth as 1.
   *
   * Length is `count`. Non-crystal slots (wave particles, sparks and liquid-pool particles) carry the
   * neutral value 1.
   */
  growth?: Float32Array;
  /**
   * v8 Phase 50 — **Connections' node snapshot, in MODEL space** (`50.D13`): node k is wave particle `k · connectionStride`,
   * its position copied at the generator's last model-space point (after the fields and the folds, before scale, rotation
   * and perspective — where `modelPos` is snapshotted for crystals). xyz interleaved; `[0, connectionNodeCount)` is valid.
   * ⚠️ Published ONLY while Connections is enabled (`setConnectionNodes(n > 0)`), so with it off the fields are absent and
   * nothing reads them. ⚠️ Never measure a link in `positions`: those are SCREEN coordinates.
   */
  connectionNodes?: Float32Array;
  connectionNodeCount?: number;
  connectionStride?: number;
  /** The figure's model half-extent (`min(designW, designH) / 2`): Connections' Reach is a fraction of it. */
  connectionHalfExtent?: number;
  /** Does the particle index run round a closed loop? (the figure-type registry's `closed`, `50.D15`). */
  connectionCyclic?: boolean;
  /**
   * Length of the trailing crystal block, i.e. `count - crystalCount` is the index of the first
   * crystal slot. Absent (or 0) means there are no crystals.
   *
   * Published so trajectory consumers can exclude crystals CHEAPLY. Neon and ribbon rebuild their
   * entire trail history whenever the particle count changes; the crystal block length varies every
   * frame (crystals nucleate and melt continuously), so a consumer that walked all of `count` would
   * rebuild every frame and destroy every trail. Crystals have no trajectory to draw anyway — they
   * are drawn by the crystal pass alone.
   */
  crystalCount?: number;
  /**
   * v8 15.5 — length of the liquid-pool block, which sits between the sparks and the crystals:
   * `[wave][sparks][liquid][crystals]`. Absent (or 0) means no pool is running.
   *
   * ⚠️ **THE POOL IS THE FIRST TAIL BLOCK CONSUMERS MUST PARTITION IN BOTH DIRECTIONS, AND THE
   * DISCRIMINATOR IS "IS A POOL PARTICLE DRAWABLE HERE" — ANSWERED PER CONSUMER, NEVER ONCE.** A pool
   * particle is a real screen-space body, so unlike a crystal it *is* drawn by the ordinary point,
   * volume and splat paths and must be INCLUDED in their counts. But four kinds of consumer must
   * exclude it, and each for its own reason:
   * - the **trajectory** renderers (neon, ribbon), because a pool particle has no trajectory and
   *   their trail history is keyed on a stable count;
   * - the **fluid field's own seeding**, because seeding the field from the population the field
   *   moves closes a feedback loop the step deliberately leaves open;
   * - the **spark index range** (`uSparkFirst`/`uSparkLast`), because that range is `[waveCount,
   *   waveCount + sparkCount)` and a block inserted after it would otherwise be drawn at spark
   *   radius;
   * - the liquid **density reference**, because it measures spacing ALONG A CURVE and the pool is a
   *   cloud — feeding it pool indices would report a spacing that no curve has.
   *
   * ⚠️ Being INSERTED rather than appended is what keeps `crystalCount` a trailing-block length, which
   * every existing crystal consumer relies on. Do not reorder these two blocks.
   */
  liquidCount?: number;
  /**
   * Length of the LEADING wave-particle block, i.e. the index of the first spark slot.
   *
   * Canonical slot order is `[wave][sparks][liquid][crystals]`, and the wave block is the only part
   * with a FIXED length for a given preset — all three tail blocks vary as sparks, pool particles and
   * crystals are born, resized and die.
   *
   * Published for consumers needing a STABLE partition of the particle set. `RibbonRenderer` in hybrid
   * mode gives every Nth particle a ribbon, with the stride derived from the count; if that count
   * includes a varying tail, the stride changes frame to frame and the SELECTION itself churns, so
   * ribbons flicker between different particles. Deriving the stride from `waveCount` keeps it fixed.
   *
   * Absent means the whole array is wave particles.
   */
  waveCount?: number;
}

export interface Generator {
  readonly id: string;
  init(config: GeneratorConfig, canvasSize: CanvasSize): void;
  update(dt: number): void;
  getState(): GeneratorState;
  dispose(): void;
}

/**
 * ⚠️ **`ForceField` WAS DELETED HERE BY v8 `36.17` (`36.D19`), AND THIS NOTE IS IN THE
 * `PostProcessor` DELETION'S OWN STYLE SO THE EXTENSION POINT IS NOT RE-INVENTED.**
 *
 * It declared `name`, `apply()` and `getSchema()` and had **ZERO implementations** — `grep -rn
 * "implements ForceField"` returned nothing, and `TransMapForceField`, the one class whose name
 * suggests it, does not implement it. The force fields the engine actually ships
 * (`TransMapForceField`, spark `applyForceField`, the crystal cluster force) are all wired
 * directly, because each needs a different signature and a different call site in the frame.
 *
 * **Deleted with `ParamSchema` and `ParamDef` for the reason this file already states eight lines
 * above: *a declared contract that nothing satisfies is worse than none — it tells the next author
 * to conform to a shape the code does not use.***
 */

export interface Renderer {
  readonly id: string;
  init(backend: ComputeBackend, config: RendererConfig): void;
  /**
   * @param dtSeconds real frame delta in SECONDS, for renderers that carry temporally smoothed state — today
   *   only `liquid`'s density reference (v8 15.1b). ⚠️ **Optional so `NeonLineRenderer` and `RibbonRenderer`
   *   need no signature change, but a MISSING argument is not inert and that is the trap**: a smoother handed
   *   `dt = 0` snaps, i.e. it silently reverts to the unsmoothed behaviour whose per-frame jump measured
   *   99.29 % — invariant 13 arriving through a defaulted parameter. It therefore defaults to a nominal 60 Hz
   *   step rather than to 0, and `fieldcheck` §O asserts the real delta reaches the call site.
   */
  render(state: GeneratorState, target: GPUTarget, dtSeconds?: number): void;
  resize(width: number, height: number): void;
  dispose(): void;
}

// `PostProcessor` was declared here and deleted on 2026-08-06. It had ZERO implementations: all six
// live post-processors take a raw `WebGL2RenderingContext` rather than a `ComputeBackend`, have
// mutually incompatible `apply()`/`resize()` shapes — `FluidAdvectionProcessor` has no `apply()` at
// all and a zero-argument `resize()`, because it is a simulation rather than a filter — and none
// implements `getSchema()`. Its only referrers were `core/pipeline.ts` and `core/registry.ts`, both
// themselves unreferenced, so all three went together. A declared contract that nothing satisfies is
// worse than none: it tells the next author to conform to a shape the code does not use.
//
// `ComputeBackend` below is NOT in that category — `detectBackend()` is called from `main.ts` and
// `WebGL2Backend` is imported by all three renderers.

export interface ComputeBackend {
  readonly type: 'webgpu' | 'webgl2';
  readonly device: GPUDevice | null;
  readonly gl: WebGL2RenderingContext | null;
  createTexture(desc: TextureDescriptor): GPUTextureHandle;
  createBuffer(desc: BufferDescriptor): GPUBufferHandle;
  createPipeline(desc: PipelineDescriptor): GPUPipelineHandle;
  submit(commands: GPUCommandList): void;
  onContextLost(callback: () => void): void;
  dispose(): void;
}

export interface GPUTarget {
  readonly width: number;
  readonly height: number;
  readonly handle: GPUTextureHandle;
}

export type GPUTextureHandle = unknown;
export type GPUBufferHandle = unknown;
export type GPUPipelineHandle = unknown;
export type GPUCommandList = unknown;

export interface TextureDescriptor {
  width: number;
  height: number;
  format: 'rgba16float' | 'rgba8unorm' | 'r32float';
  usage: number;
}

export interface BufferDescriptor {
  size: number;
  usage: number;
  data?: ArrayBuffer;
}

export interface PipelineDescriptor {
  vertex: string;
  fragment: string;
  blend?: BlendDescriptor;
}

export interface BlendDescriptor {
  src: 'one' | 'src-alpha';
  dst: 'one' | 'one-minus-src-alpha' | 'zero';
}

export interface CanvasSize {
  width: number;
  height: number;
}

/**
 * The config object handed to `Generator.init()`.
 *
 * ## The optional fields below are declared, not reached through casts (triage I2)
 *
 * `LissajousGenerator.init()` read `waveSpeed`, `rotation`, `angle`, `designResolution` and the four
 * `color*` arrays through `(config as unknown as { … })` — five casts for fields that
 * `UnifiedPreset.generators` and `UnifiedPreset.metadata` already declare properly. The casts existed
 * only because this interface stopped at `type`/`particleCount`/`waves`/`attractor` and left the rest to
 * the index signature, so a real field was indistinguishable from a typo.
 *
 * Declaring them is a closed change: there is exactly ONE implementor (`LissajousGenerator`) and TWO
 * call sites (`main.ts` `initGenerator`, `grid-tile-renderer.ts`), both of which already pass this exact
 * shape. Any future generator may ignore any of them — they are all optional.
 *
 * ⚠️ **`designResolution` is the one field that does NOT come from `generators`.** It lives in
 * `UnifiedPreset.metadata`, and both call sites lift it across by hand. Do not "fix" that by moving the
 * field: `metadata` is where the migration layer defaults it (100×100 for all 177 legacy presets).
 *
 * ⚠️⚠️ **THE INDEX SIGNATURE'S JUSTIFICATION WAS REWRITTEN BY v8 `36.17`, AND THE OLD ONE WAS A TRAP.**
 * It read: *"a generator type other than `lissajous` may carry its own parameters, and `ParamSchema` is
 * how they are surfaced"* — i.e. it argued for keeping the very interface `36.D19` deletes, which is
 * why the paragraph had to change in the SAME edit. **Phase 36 answers the question it was speculating
 * about:** a second figure type carries its parameters in a **typed per-type config block**
 * (`LSystemConfig`) read by a **hand-written** section, not by a schema. ⚠️ **Do NOT build the
 * Composer's per-type sections from a schema** — every per-type section this product needs has
 * non-generic behaviour (a Score canvas, slot mute toggles, a ratio picker, derived readouts, a
 * rule-provenance line, per-rule track bounds), and all three slider instruments read hand-written
 * descriptors.
 *
 * The signature itself is RETAINED, for its other stated reason: it is what makes this interface open,
 * so adding a field here can never be a breaking change.
 */
export interface GeneratorConfig {
  /**
   * ⚠️ **NARROWED FROM `string` BY `36.1`, AND THE NARROWING IS THE POINT OF THE STEP**: it is what
   * makes a typo at either of the two call sites (`main.ts`' `initGenerator`, `grid-tile-renderer.ts`)
   * a COMPILE ERROR instead of a figure that silently draws as waves.
   */
  type: FigureType;
  particleCount: number;
  waves?: WaveConfig[];
  attractor?: AttractorParams;
  /** v8 `36.2` — the self-similar curve block. Optional: a preset carries only what it uses. */
  lsystem?: LSystemConfig;
  /** Phase 48 — the limit-set and flame blocks (dormant blocks are adopted too, the `36.2` rule). */
  limitset?: LimitSetConfig;
  flame?: FlameConfig;
  /** Phase 49 — the 4-D figure block (dormant blocks are kept too). */
  fourd?: FourDConfig;
  /** Phase 58 — the field-line figure block (dormant blocks are kept too). */
  fieldLines?: import('../generators/fieldlines/config.ts').FieldLinesConfig;
  /** Phase 60 (`60.A`) — the string-art figure block (dormant blocks are kept too). */
  chords?: import('../generators/chords/config.ts').ChordsConfig;
  /** Wave phase advance per unit time. Default 0.05 when absent. */
  waveSpeed?: number;
  /** Rotation SPEED per axis, degrees/second — accumulated every frame. */
  rotation?: number[];
  /** INITIAL orientation per axis, degrees — a one-off starting pose, distinct from `rotation`. */
  angle?: number[];
  /** Authored design box, lifted from `UnifiedPreset.metadata`; drives `figScale`. */
  designResolution?: { width: number; height: number };
  colorBase?: number[];
  colorAmp?: number[];
  colorFreq?: number[];
  colorShift?: number[];
  [key: string]: unknown;
}

/**
 * The renderer's mode vocabulary — **the ONE enumeration**, extracted 2026-08-30 (v8 Step 15.0, E83).
 *
 * The union used to be written out **eleven times across five files** with no named type
 * (`interfaces.ts`, `main.ts` ×3, `presets/types.ts` ×2, `renderers/hdr-particle.ts` ×2,
 * `ui/synthesis-lab/tabs/visual-fx.ts` ×3), so a new mode has that many chances to miss a site and every
 * miss compiles, runs and is silently wrong. **Count the sites rather than quoting this sentence.** Add a mode HERE and `tsc` then names every site that must
 * handle it. Same shape, and the same reason, as `TRANS_MAP_STYLES` being the one style enumeration.
 *
 * ⚠️ **THE FURTHER SITES THAT ARE DELIBERATE SUBSETS MUST NOT BE WIDENED TO `RenderMode` — count them,
 * do not quote a total.** Each carries its own comment saying so, because the failure is silent in the
 * permissive direction: `RandomisableRenderMode` (`exploration/randomize.ts` — a VALUE array, so widening
 * it would make the Randomiser hand out `splat`, which is black without a material) and `RENDER_MODES`
 * (`presets/migration.ts`, the legacy INTEGER map, which no legacy file can key to a post-legacy mode).
 * ⚠️ **This sentence said "THREE" and named `PointRenderMode` (`exploration/archetype-defs.ts`) as the
 * third until 2026-10-04, when the Archetypes tab was removed and that file deleted** — a stated count is
 * exactly what a removal leaves wrong, which is why this one is now an instruction to count instead.
 */
/*
 * ⚠️ **`'log-density'` WAS THE FOURTH MEMBER AND WAS RETIRED BY THE OWNER ON 2026-09-19** (plan 21.8c/d,
 * decision 21.D6, which had deferred the call to the demos this phase would have had to author for it).
 * It cost an R32F FBO, two programs and a `resize()` branch, and **no shipped preset selected it** — 0 of
 * the 177 legacy bodies carry `RenderMode: 3` (the histogram is 10×1 and 167×2) and 0 composed bodies
 * carry `renderer.mode: 'log-density'`, so the removal changed no picture. **Its legacy INTEGER 3 still
 * exists and is now mapped to `'star'` by `presets/migration.ts` — an imported legacy file may still key
 * it, so that map may not simply lose the row.** The renderer's `modeInt` 3 is likewise reserved rather
 * than reused.
 */
export type RenderMode = 'pixel' | 'blend' | 'star' | 'splat' | 'volume' | 'liquid';

export interface RendererConfig {
  mode: RenderMode;
  glow: number;
  decayFactor: number;
  blurRadius: number;
  depthSize: number;
  streaks: number;
}

export interface WaveConfig {
  speed: number;
  axes: [AxisWave, AxisWave, AxisWave];
}

/**
 * v8 `36.1` — **every figure type the format can store.**
 *
 * ⚠️⚠️ **THE TYPE LIVES HERE AND THE REGISTRY LIVES IN `generators/figure-types.ts`, AND THAT SPLIT IS
 * THIS FILE'S OWN DOCUMENTED RULE RATHER THAN A PREFERENCE.** `ChannelDriver`'s header, a few hundred
 * lines up, states it: a union named by `presets/types.ts` belongs in the module every other one
 * imports, because *"putting it beside the implementation would have pointed the preset format at the
 * generator, which is the wrong direction."* `FigureType` is named by `presets/types.ts`,
 * `GeneratorConfig` below, the generator, the Composer and every checker — so the union is here and the
 * **data** (labels, descriptions, `selectable`, `motion`, the resolution order) is there, importing this.
 *
 * ⚠️ **`'lissajous'` IS THE STORED WORD AND IS KEPT FOR COMPATIBILITY** even though its UI label is
 * `Waves`: 339 presets and every legacy JSON carry the string. **A stored word printed in a UI, or a
 * label persisted to disk, is the defect** — `reel-store.ts`'s rule, generalised.
 *
 * ⚠️ `RENDER_MODE_LABELS`' lesson applies verbatim: a union buys type safety, **not enumeration
 * coverage.** `FIGURE_TYPE_BY_KEY` is the total `Record` that supplies the coverage.
 */
export type FigureType = 'lissajous' | 'attractor' | 'lsystem' | 'limitset' | 'flame' | 'fourd'
  // Phase 58 (`58.I`) — the field lines of moving poles, charges, a corona or a named formula field.
  | 'fieldlines'
  // Phase 60 (`60.A`) — the string art: a times table of chords on a base curve.
  | 'chords';

/**
 * Does the figure move on its own, with no modulation and no rotation?
 *
 * ⚠️⚠️ **THE ONE CAPABILITY DECLARATION THAT SHIPS (`36.D9`), AND IT SHIPS BECAUSE IT EARNS A READER IN
 * THIS PHASE.** `SPEC-figure-types` §1.5 proposes five; the other four are cut individually, because a
 * declared contract with no satisfier *"tells the next author to conform to a shape the code does not
 * use"* (the `PostProcessor` deletion note in this file) — the `ParamSchema` mistake that `36.17`
 * deletes three interfaces for.
 *
 * **What it guards, narrowed by measurement rather than taken from the spec:** velocity is derived at
 * `lissajous.ts:2787` from a **screen-space** delta of PROJECTED positions, so **rotation alone produces
 * a full `[0,1]` spread.** The freeze is reachable only on rotation `[0,0,0]` **and** no modulated
 * parameter — and **66 of 339 presets have zero rotation**, so the configuration exists. Readers: the
 * velocity-derived set (velocity-mapped heat, velocity stretch, slowness-keyed crystal birth,
 * threshold-keyed spark ejection). ⚠️ **Crystals are the dangerous one: slowness-keyed birth sees every
 * particle as slow and freezes the whole figure.** ⚠️ **Resolve it ONCE outside the particle loop.**
 */
export type FigureMotion = 'intrinsic' | 'static';

/**
 * v8 `36.3`/`36.D6` — **a static value plus a wobble, named ONCE.**
 *
 * `base` is the static value, `amplitude` the wobble SIZE, `frequency` the wobble RATE. This is the
 * owner's *"similarly parametrized way"* made concrete and it is the shape Phase 36's whole
 * parametrisation is built on.
 *
 * ⚠️⚠️ **IT EXISTED TWICE WITH NO COMPILER BETWEEN THE COPIES UNTIL THIS EDIT.** `AxisWave.am` and
 * `AxisWave.fm` were each the anonymous inline object `{ base: number; amplitude: number; frequency:
 * number }`, written out twice, with no name connecting them — the defect class this project keeps
 * correcting. **Naming it is the point; do not re-inline either copy.**
 *
 * ⚠️⚠️ **THE RENAME IS LOAD-BEARING AT EXACTLY ONE SITE AND THAT SITE MUST SURVIVE.**
 * `lissajous.ts:124-125` translates this shape into the generator's internal `{base, amp, freq}` **with
 * `?? 0` defaulting, so the translation IS the normaliser** — deleting or relocating it moves behaviour
 * on any preset with a missing field (`34.1`'s finding, still live). **Keep the translation; name the
 * type.**
 *
 * ⚠️⚠️ **`frequency` NAMES THE ROLE, NOT THE UNIT, AND THE TWO USERS READ IT ON DIFFERENT SCALES.** For
 * a wave slot it is the slot rate `AxisWave` has always used. For `LSystemConfig` it is read on Phase
 * 34's **`OP_RATE_*`** scale from `core/deform-limits.ts`, which already carries a measured zero band, a
 * `LIVE_FROM` and a track (`36.D6c`). **Two fields with one name and two scales is a trap, and the
 * resolution is that each consumer's own type declaration states its scale** — `LSystemConfig` does,
 * below. The alternative (reusing the slot scale) was refused because it would put a second rate
 * convention beside eleven breathing quantities that already share one.
 */
export interface ModulatedValue {
  base: number;
  amplitude: number;
  frequency: number;
}

export interface AxisWave {
  phase: number;
  am: ModulatedValue;
  fm: ModulatedValue;
}

/**
 * Phase 48 (`48.4`) — **the limit-set figure** (`generators.limitset`): a Kleinian *Necklace* (the Maskit slice's `μ`), the
 * Apollonian *Gasket*, or 3-D *Sphere dust* (inversions in `k` spheres at a polyhedron's vertices). Every particle is
 * the image of one seed point under one WORD of the group, the words in order, so the figure is one continuous stroke.
 * Clamped by `generators/limitset/config.ts` (the one owner of the ranges).
 */
/**
 * Phase 49 (`49.2`) — **a 4-D figure**: the Hopf fibration, rotated in 4-D and projected to 3-D inside the figure source
 * (the quaternion Julia kind was removed, owner 2026-12-03). Clamped by `generators/fourd/config.ts`.
 */
export interface FourDConfig {
  /** Stereographic keeps circles circles; Perspective is the 4-D operator's own divide. */
  projection: 'stereographic' | 'perspective';
  hopf: {
    pattern: 'torus' | 'nested' | 'spiral' | 'rings';
    fibres: number;
    /** Radians, `η ∈ (0, π/2)`; 0.80 is about the Clifford torus. */
    latitude: number;
    spread: number;
    tori: number;
    turns: number;
  };
  motion: 'off' | 'flow' | 'breathe' | 'turn' | 'route';
  flowTime: number;
  breatheDepth: number;
  breatheTime: number;
  turnTime: number;
  turnPlane: 'xw' | 'yw' | 'zw';
  route: string;
  routeTime: number;
}

export interface LimitSetConfig {
  kind: 'necklace' | 'gasket' | 'spheres';
  /** The Necklace's `μ` (Maskit slice), `[re, im]`; held above the slice's boundary by the guard. */
  mu: [number, number];
  /** Word length (the nesting depth). */
  depth: number;
  spheres: 'tetrahedron' | 'octahedron' | 'cube';
  /** Sphere radius (unit circumradius); at most half the nearest-neighbour distance (touching). */
  radius: number;
  motion: 'off' | 'loop' | 'breathe' | 'flow' | 'route';
  loopTime: number;
  loopRadius: number;
  breatheDepth: number;
  breatheRate: number;
  flowTime: number;
  route: string;
  routeTime: number;
}

/** Phase 48 — the 16 flame variations (flam3's names; `generators/flame/variations.ts` holds the maps). */
export type FlameVariationName =
  | 'linear' | 'sinusoidal' | 'spherical' | 'swirl' | 'horseshoe' | 'polar' | 'handkerchief' | 'heart'
  | 'disc' | 'spiral' | 'hyperbolic' | 'diamond' | 'ex' | 'julia' | 'bubble' | 'fisheye'
  // Phase 52 (`52.D6`) — by the greedy unlock order over the artist packs; the 3-D ones write z.
  | 'linear3D' | 'flatten' | 'splits' | 'spherical3D' | 'radial_blur' | 'mobius' | 'blur' | 'waves' | 'blur3D'
  | 'curl3D' | 'julian' | 'waves2' | 'hemisphere' | 'popcorn' | 'rectangles' | 'gaussian_blur' | 'julia3D' | 'pdj'
  | 'fan2' | 'sineblur' | 'curl'
  // Phase 52 follow-up — thirty more, ported from flam3's variations.c
  | 'foci' | 'cylinder' | 'eyefish' | 'bipolar' | 'loonie' | 'log' | 'elliptic' | 'noise' | 'cross' | 'square'
  | 'wedge' | 'butterfly' | 'scry' | 'lazysusan' | 'ngon' | 'juliascope' | 'auger' | 'polar2' | 'stripes' | 'whorl'
  | 'modulus' | 'cosh' | 'perspective' | 'csch' | 'bent' | 'power' | 'curve' | 'flux' | 'rings2' | 'edisc';

/**
 * Phase 52 (`52.D5`) — one variation term of a flame transform: `weight · V(p)`, summed with the transform's other
 * `main` terms (flam3's model). `pre` terms act on the affine's output before the sum, `post` terms on the sum (each
 * REPLACES the point, except the blurs, which ADD — Fractorium's rule). `params` are the variation's own (julian's
 * `power`, `dist`, …), absent = the variation's default.
 */
export interface FlameVariationTerm {
  name: FlameVariationName;
  weight: number;
  params?: Record<string, number>;
  stage?: 'pre' | 'main' | 'post';
}

/** Phase 48 — one flame transform: `p ↦ (1 − weight)·A(p) + weight·V(A(p))`, `A` the affine `x' = a x + b y + c`, `y' = d x + e y + f`. */
export interface FlameTransformConfig {
  /**
   * Phase 48's single variation: `(1 − weight)·A(p) + weight·V(A(p))` — exactly flam3's `{linear: 1 − weight, V: weight}`,
   * and read that way (`52.D5`, invariant 14). ⚠️ Ignored when `variations` is present.
   */
  variation: FlameVariationName;
  weight: number;
  chance: number;
  colour: number;
  a: number; b: number; c: number; d: number; e: number; f: number;
  /** Phase 52 — the transform's terms (flam3's model); when present, `variation`/`weight` are not read. */
  variations?: FlameVariationTerm[];
  /** Phase 52 — the post-affine `[a, b, c, d, e, f]` (`x' = a x + b y + c`, `y' = d x + e y + f`), after the terms. */
  post?: [number, number, number, number, number, number];
  /** Phase 52 — colour speed `s`: `c' = s·colour + (1 − s)·c`; absent = 0.5 (Phase 48's rule). */
  colorSpeed?: number;
  /** Phase 52 — how visible a point is when this transform was the last applied (0–1); absent = 1. */
  opacity?: number;
  /** Phase 52 — xaos: per NEXT transform, the factor on its chance after this one; absent = all 1. */
  xaos?: number[];
}

/**
 * Phase 48 (`48.4`) — **the flame figure** (`generators.flame`): the fractal-flame chaos game over 2–6 transforms, run
 * as a discrete map. `genome` names the prepared genome it was taken from (or `'custom'`); `transforms` IS the live genome.
 */
export interface FlameConfig {
  genome: string;
  transforms: FlameTransformConfig[];
  /** 0 = flat; lifts each particle by its flame colour, a relief. */
  depthFromColour: number;
  motion: 'off' | 'rotate' | 'morph' | 'route';
  rotateTransform: number;
  turnTime: number;
  morphTo: string;
  morphTime: number;
  route: string;
  routeTime: number;
  /** Phase 52 — the final transform: applied to every point for DRAWING only, never fed back. */
  finalTransform?: FlameTransformConfig;
  /**
   * Phase 52 (`52.D3`) — the flame's own camera (an imported flame): `centre` and `scale` (pixels per unit of a
   * `height`-pixel image, `scale · 2^zoom` folded in), `rotate` in degrees; absent = Phase 48's automatic frame.
   */
  camera?: { centre: [number, number]; scale: number; rotate: number; height: number };
  /** Phase 52 — who designed it and where it came from (an imported or shipped artist flame). */
  credit?: string;
  /**
   * Phase 52 — REFILL, in renewals per second: a STILL flame gives this share of its points a new address each
   * second (each at its own hashed phase), so the trail fills in more of the figure. Absent or 0: the fixed points.
   */
  refill?: number;
}

/**
 * v8 `36.3` — **the self-similar curve type's parameters** (`generators.lsystem`).
 *
 * ⚠️⚠️ **FIVE PARAMETERS ARE TIME-MODULATED AND THE REST ARE STATIC (`36.D3`, owner).** The three
 * turtle angles, the continuous recursion and the zoom breathe; the rule and the centre do not.
 * **That is what makes the trail mean something on this type:** on a truly static figure the trail is a
 * no-op — the figure is already everywhere it will ever be — and **333 of 339 presets carry
 * `decayFactor > 0`** (median 0.85). So `36.D3` is what makes the owner's *"drive interesting
 * animations from those parameters"* reachable at all.
 *
 * ⚠️⚠️ **THE RATE UNIT IS `OP_RATE_*`, NOT THE WAVE-SLOT `frequency` SCALE** — see `ModulatedValue`.
 * ⚠️ **No new modulation law:** all five resolve through the shipped `resolveOp`/`opTriple`
 * (`lissajous.ts:1826`/`:1838`), which is `base + sin(time · rate / DEG) · depth` with a `depth === 0`
 * BRANCH for bit-exactness and a clamp on the RESOLVED value. ✅ **And the clock comes free:
 * `scaledTime = this.pos`, so the breathing rides the same accumulator the wave slots do and
 * `speedFactor` controls it with no new wiring.**
 *
 * ⚠️ **`shrink` IS ABSENT BY OWNER DECISION** (`36.Q4`, 2026-11-02, reversing `36.D12`) — it was
 * measured inert on every shipping rule. Do not re-add it; see `generators/lsystem/turtle.ts`.
 *
 * ⚠️ **`recursion`'s label is `Recursion`, NEVER `Depth`** (`36.D15`): Phase 34 made `Depth` mean
 * *breathing amplitude* across `sharpnessDepth`/`travelDepth*`/`growDepth*`/`offsetDepth*`, and a row
 * labelled `Depth` meaning recursion next to five rows whose wobble control is also called Depth is the
 * repeated-label hazard that invalidated two of Phase 32's six measurement passes.
 */
export interface LSystemConfig {
  /** The production system's key — a `RuleKey` from `generators/lsystem/rules.ts`. Categorical. */
  rule: string;
  /** Continuous recursion depth; lerped between its integer bracket (`36.6`). */
  recursion: ModulatedValue;
  /** Turtle yaw, about the `U` axis, in degrees. ⚠️ NOT the figure's orientation — that is `Rotation`. */
  yaw: ModulatedValue;
  /** Turtle pitch, about `L`. Hidden for a rule whose symbol set has no pitch symbols (DERIVED). */
  pitch: ModulatedValue;
  /** Turtle roll, about `H`. Hidden for a rule whose symbol set has no roll symbols (DERIVED). */
  roll: ModulatedValue;
  /**
   * The self-similar zoom. ⚠️ **Staged LAST (`36.D13`) and available only on a rule that declares an
   * inverse index map** — on a rule without one the index band is not contiguous, so a zoom would
   * select a scattered subset: *a picture, but not a zoom, i.e. a control that lies.*
   */
  descend: ModulatedValue;
  /** Blend toward the polyline's spline form. ⚠️ A BRANCH at 0, never a weight (`36.D10`). Static. */
  smoothness: number;
  /** The zoom's centre in figure space. Static (`36.D3`). */
  centre: number[];
  /**
   * v8 `39.A3` — **`Twist`**: degrees added to the orientation of the rule's TWISTABLE copies
   * (`LSYSTEM_GENERATORS`), the axis that folds the dragon into the Lévy C curve. ⚠️⚠️ **OPTIONAL and read
   * `?? 0`, never migrated** (invariant 14's preference: a preset that predates it is bit-identical,
   * because at the identity the turtle stays the builder). Present only where the rule has a Twist row.
   */
  twist?: ModulatedValue;
  /**
   * v8 `39.A4` — **`Stretch`**: one shared factor on the rule's STRETCHABLE steps (the Plant's branches and
   * their retraces), at every level at once (`39.D4`). ⚠️ Read `?? 1`, never migrated; the identity is
   * **1**, not 0 — `Grow`'s trap in the other direction.
   */
  stretch?: ModulatedValue;
  /**
   * v8 `39.C1` — **the generator a `Customize` rule draws**, present IFF `rule === 'customize'` and never read
   * otherwise (spec §3.4: one resolver, `resolveCustomRule`). ⚠️⚠️ **Structure, never animated and never
   * interpolated** (spec §2.4): the Mixer snaps it WITH the rule and Evolution never mutates it. A format
   * ADDITION — absent on every preset that predates it, so no migration and no `metadata.version` bump.
   */
  custom?: CustomCurveGenerator | CustomProductions;
  /*
   * v8 Phase 41 (`41.S5`/`41.S6`) — GROWTH, TAPER and SEED. ⚠️⚠️ **All five are FLAT OPTIONAL fields read at their
   * IDENTITY when absent (invariant 14: no migration, no `metadata.version` bump)**, and `growth: 'off'` / `taper: 0` are
   * BRANCHES, never weights (`36.D10`) — so every preset written before the phase is bit-identical.
   */
  /**
   * The growth animation: `'once'` grows from the seed to the Recursion level and holds; `'loop'` then withers back and
   * regrows; `'loopNew'` regrows from the NEXT seed each cycle (`41.D19`). Identity `'off'`. Categorical: the Mixer SNAPS it.
   */
  growth?: 'off' | 'once' | 'loop' | 'loopNew';
  /** Seconds for one grow (and one wither). Default 12 (`41.D23`). */
  growthTime?: number;
  /** Seconds held fully grown, and rested as the seed, before turning round. Default 4 (`41.D23`). */
  growthPause?: number;
  /** Branch taper, 0–1: particles shrink from trunk to tips (bracketed rules only, `41.S6`). Identity 0. */
  taper?: number;
  /** The stochastic plant's specimen (`41.D15`), an integer 0–9999. Read only by a stochastic rule. Default 1. */
  seed?: number;
}

/**
 * v8 `39.C1` — one step of a custom curve generator (spec §2.2). A `move` walks one segment; a `retrace` walks
 * back along the most recent move not yet retraced, and EVERY property of it is DERIVED from that partner
 * (spec §2.2.1) — so it stores nothing, and an edit to the out-leg can never leave the return leg drawing a
 * different subtree.
 */
export type CustomCurveStep =
  | {
    kind: 'move';
    /** In UNITS of the Yaw angle, applied before walking — one Yaw slider scales every turn together. */
    turn: number;
    /** In UNITS of the Pitch angle; 0 on every planar generator. */
    lift: number;
    /** Relative; > 0. */
    length: number;
    /** This copy is walked backwards. */
    reverse: boolean;
    /** This copy's rotation about its own axis, degrees. 180 = mirrored. */
    orient: 0 | 90 | 180 | 270;
    /** Whether `Twist` acts on this copy. */
    twistable: boolean;
    /** Whether `Stretch` scales this step's length. */
    stretchable: boolean;
  }
  | { kind: 'retrace' };

/**
 * v8 Phase 44 (`44.B1`) — **a PLANT's own productions, edited**: the second kind of `Customize` block. `family` is the
 * plant it was seeded from — METADATA ONLY (label, landmark angle, `polygons`, `drawSymbols`), ⚠️ never part of the
 * no-op's equality (`39.D8`). `productions` has exactly `LSystemRule.productions`' shape (a string, or weighted
 * alternatives). Present IFF `rule === 'customize'`; read only through `resolveCustomRule`.
 */
export interface CustomProductions {
  kind: 'productions';
  family: string;
  axiom: string;
  productions: Record<string, string | { p: number; to: string }[]>;
}

/** v8 `39.C1` — a custom generator: its steps, what each leaf emits, and the frame captured at seeding. */
export interface CustomCurveGenerator {
  /** v8 Phase 44 — the block's kind; ABSENT means a generator, so every stored preset reads exactly as before. */
  kind?: 'generator';
  steps: CustomCurveStep[];
  /** `path` emits the joints; `cells` the centre of each piece's tile, offered only when the generator fills space. */
  draw: 'path' | 'cells';
  /**
   * ⚠️ **The figure's orientation, captured from the rule it was seeded from**, so choosing `Customize` and then
   * editing does not spin the figure: degrees about the view axis and a mirror — or, for a 3-D seed (Hilbert 3D),
   * a full orthonormal `basis` (row-major 3×3), which wins when present.
   */
  frame: { rotate: number; mirror: boolean; basis?: number[] };
  /**
   * v8 Phase 39 — **the STARTING SHAPE (the spec's initiator)**: the segments the copies are laid along at the top
   * level, instead of the single segment a plain generator repeats along. It may CLOSE into a loop — that is what
   * makes Moore (four Hilbert copies round a square) expressible. Absent = the single segment, so every generator
   * without one draws exactly as before.
   */
  initiator?: CustomCurveStep[];
}

export interface AttractorParams {
  /**
   * ⚠️⚠️ **THE SLOT HOLDS "ALTERNATIVE FIGURE SOURCES", NOT "STRANGE ATTRACTORS", AND IT HAS SINCE
   * `julia` AND `mandelbrot` JOINED.** Neither is an attractor in any dynamical sense — they are
   * escape-time sets sampled over a window — so the union's name is a misnomer the engine already
   * tolerates. `33.D5` adds a third non-attractor on that precedent rather than building a parallel
   * figure-source mechanism, which buys the blend, the bounds crossfade, the normalisation, the preset
   * table and the `Attractor Type` facet for free.
   *
   * ⚠️⚠️ **ADDING A MEMBER HERE IS INVISIBLE TO `tsc` AT EVERY SITE EXCEPT `ATTRACTOR_FLATNESS`** —
   * measured 2026-10-28. `ATTRACTOR_HALF_EXTENT` is a `Partial<Record<...>>` so it enforces nothing, and
   * `isDiscreteMap` is an `if`-chain that falls through to `false`. That is the `TabId`/`RenderMode`
   * defect class, and `33.D6` closed the worst of it by making flatness a TOTAL `Record`.
   */
  type: 'clifford' | 'dejong' | 'lorenz' | 'rossler' | 'thomas' |
        'halvorsen' | 'aizawa' | 'nose-hoover' | 'julia' | 'mandelbrot' |
        // Phase 47 (`47.5`) — Newton basins: an escape-TYPE figure (a convergence field, contour flow, basin colour).
        // params `[n, re1, im1, …, ren, imn]`, n = 3…6. Added to `ATTRACTOR_FLATNESS`, `hasEscapeField` and every Record.
        'newton';
  params: number[];
  blend: number;
  bounds: [number, number, number, number];
  maxIter?: number;
}
