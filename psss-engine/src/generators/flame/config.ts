/**
 * @file Phase 48 (`48.4`, `48.D23`) / Phase 52 (`52.1`) — **the flame config: defaults, ranges, clamps** — the one owner of
 * every bound. Pure (bare-Node loadable).
 *
 * ⚠️ Phase 52 widened the clamps for imported artist flames (coefficients ±1 000, up to 32 transforms, chance 0–10 000,
 * term weights ±100) — every Phase 48 value sits inside the old, narrower ranges, so no existing preset changes.
 */
import type { FlameConfig, FlameTransformConfig, FlameVariationTerm } from '../../core/interfaces.ts';
import { GENOME_BY_KEY, GENOME_ROUTE_BY_KEY } from './prepared.ts';
import { VARIATION_DEFS } from './variations.ts';

export const FLAME_MIN_TRANSFORMS = 2;
export const FLAME_MAX_TRANSFORMS = 32;

export function defaultFlame(): FlameConfig {
  return {
    genome: 'spiralBloom', transforms: GENOME_BY_KEY['spiralBloom']!.genome.transforms.map((t) => ({ ...t })),
    depthFromColour: 0, motion: 'off', rotateTransform: 0, turnTime: 30, morphTo: 'coralFlame', morphTime: 60,
    route: 'flameGarden', routeTime: 120,
  };
}

const clamp = (v: number, lo: number, hi: number, d: number): number => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);
const n = (v: unknown, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : d);

function cleanTerm(v: Partial<FlameVariationTerm> | undefined): FlameVariationTerm | null {
  if (!v || typeof v.name !== 'string' || !(v.name in VARIATION_DEFS)) return null;
  const out: FlameVariationTerm = { name: v.name, weight: clamp(n(v.weight, 1), -100, 100, 1) };
  if (v.params && typeof v.params === 'object') {
    const p: Record<string, number> = {};
    for (const [k, x] of Object.entries(v.params)) if (typeof x === 'number' && Number.isFinite(x)) p[k] = x;
    if (Object.keys(p).length) out.params = p;
  }
  if (v.stage === 'pre' || v.stage === 'post') out.stage = v.stage;
  return out;
}

function cleanTransform(t: Partial<FlameTransformConfig> | undefined, i: number): FlameTransformConfig {
  const variation = t?.variation && t.variation in VARIATION_DEFS ? t.variation : 'linear';
  const out: FlameTransformConfig = {
    variation, weight: clamp(n(t?.weight, 1), 0, 1, 1), chance: clamp(n(t?.chance, 1), 0, 1e4, 1),
    colour: clamp(n(t?.colour, i * 0.5), 0, 1, 0),
    a: clamp(n(t?.a, 0.5), -1e3, 1e3, 0.5), b: clamp(n(t?.b, 0), -1e3, 1e3, 0), c: clamp(n(t?.c, 0), -1e3, 1e3, 0),
    d: clamp(n(t?.d, 0), -1e3, 1e3, 0), e: clamp(n(t?.e, 0.5), -1e3, 1e3, 0.5), f: clamp(n(t?.f, 0), -1e3, 1e3, 0),
  };
  // Phase 52 — the term model, kept only where authored (a Phase 48 transform stays exactly as it was)
  if (Array.isArray(t?.variations)) {
    const vs = t!.variations.map(cleanTerm).filter((v): v is FlameVariationTerm => v !== null);
    out.variations = vs.length ? vs : [{ name: 'linear', weight: 1 }];
  }
  if (Array.isArray(t?.post) && t!.post.length === 6 && t!.post.every((v) => Number.isFinite(v))) {
    out.post = t!.post.map((v) => clamp(v, -1e3, 1e3, 0)) as FlameTransformConfig['post'] & object;
  }
  if (t?.colorSpeed !== undefined) out.colorSpeed = clamp(n(t.colorSpeed, 0.5), -1, 1, 0.5);
  if (t?.opacity !== undefined) out.opacity = clamp(n(t.opacity, 1), 0, 1, 1);
  if (Array.isArray(t?.xaos)) out.xaos = t!.xaos.map((v) => clamp(n(v, 1), 0, 1e4, 1));
  return out;
}

/** The config the engine runs: transforms cleaned and counted 2–32, every scalar clamped, unknown names defaulted. */
/** Phase 52 — the most renewals per second a still flame may take (each point every 0.25 s). */
export const FLAME_MAX_REFILL = 4;

export function resolveFlame(c: Partial<FlameConfig> | null | undefined): FlameConfig {
  const D = defaultFlame();
  let ts = Array.isArray(c?.transforms) ? c!.transforms.slice(0, FLAME_MAX_TRANSFORMS).map(cleanTransform) : D.transforms;
  if (ts.length < FLAME_MIN_TRANSFORMS) ts = D.transforms;
  const motion = c?.motion === 'rotate' || c?.motion === 'morph' || c?.motion === 'route' ? c.motion : 'off';
  const out: FlameConfig = {
    genome: typeof c?.genome === 'string' ? c.genome : D.genome, transforms: ts,
    depthFromColour: clamp(c?.depthFromColour ?? 0, 0, 1, 0), motion,
    rotateTransform: Math.round(clamp(c?.rotateTransform ?? 0, 0, ts.length - 1, 0)),
    turnTime: clamp(c?.turnTime ?? D.turnTime, 4, 600, D.turnTime),
    morphTo: typeof c?.morphTo === 'string' && GENOME_BY_KEY[c.morphTo] ? c.morphTo : D.morphTo,
    morphTime: clamp(c?.morphTime ?? D.morphTime, 4, 600, D.morphTime),
    route: typeof c?.route === 'string' && GENOME_ROUTE_BY_KEY[c.route] ? c.route : D.route,
    routeTime: clamp(c?.routeTime ?? D.routeTime, 10, 900, D.routeTime),
  };
  if (c?.finalTransform) out.finalTransform = cleanTransform(c.finalTransform, 0);
  // Phase 52 — kept only where authored and positive, so a preset without it resolves exactly as before
  const rf = clamp(c?.refill ?? 0, 0, FLAME_MAX_REFILL, 0);
  if (rf > 0) out.refill = rf;
  const cam = c?.camera;
  if (cam && Array.isArray(cam.centre) && cam.centre.length === 2 && Number.isFinite(cam.scale) && cam.scale > 0) {
    out.camera = { centre: [n(cam.centre[0], 0), n(cam.centre[1], 0)], scale: cam.scale,
      rotate: n(cam.rotate, 0), height: Math.max(1, n(cam.height, 600)) };
  }
  if (typeof c?.credit === 'string') out.credit = c.credit.slice(0, 200);
  return out;
}
