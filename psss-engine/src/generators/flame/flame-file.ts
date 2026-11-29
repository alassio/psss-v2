/**
 * @file Phase 52 (`52.6`, `52.D4`) — **the `.flame` / `.flam3` file reader**: flam3 / Apophysis / JWildfire / Fractorium XML
 * into our flame configs. Pure (bare-Node loadable) — the importer, the checker and the probes share it.
 *
 * ⚠️ **Untrusted data:** the file is read as TEXT — element and attribute strings by pattern, numbers by `Number()`;
 * nothing in it is executed, no entity is expanded, no external reference is followed.
 *
 * The mapping (verified on b33rheart's Sierpiński pack, `flame-sources/sheet-sierpinski.png`):
 *   - `coefs="a b c d e f"` is flam3's column order: `x' = a·x + c·y + e`, `y' = b·x + d·y + f` → ours
 *     `{a, b: c, c: e, d: b, e: d, f}`; the same for `post`.
 *   - `weight` → *Chance*; `color` → *Colour*; `color_speed` (or the deprecated `symmetry`: `(1 − s)/2`) → colour speed;
 *     `opacity`; `chaos` → xaos; `<finalxform>` → the final transform.
 *   - every other numeric attribute is a VARIATION (`pre_` / `post_` prefixes give the stage) unless it is a known
 *     parameter of a variation present (`julian_power`, `Mobius_Re_A`…). An unknown variation is SUBSTITUTED by `linear`
 *     at its weight and reported (`52.D4`).
 *   - the camera: `center`, `scale · 2^zoom`, `rotate`, `size` (`52.D3`); the gradient: `<palette>` hex or `<color>` rows.
 */
import type { FlameConfig, FlameTransformConfig, FlameVariationName, FlameVariationTerm } from '../../core/interfaces.ts';
import { VARIATION_ALIASES, VARIATION_DEFS, normaliseParamName } from './variations.ts';

export interface ParsedFlame {
  name: string;
  config: FlameConfig;
  /** the gradient: 256 colours as one hex string (`rrggbb` × 256), or `null` */
  palette: string | null;
  /** variations we do not support, substituted by `linear` */
  substituted: string[];
  /** transforms dropped beyond our ceiling */
  truncated: number;
}

const AFFINE_KEYS = new Set(['weight', 'color', 'coefs', 'post', 'chaos', 'opacity', 'symmetry', 'color_speed', 'animate',
  'name', 'var_color', 'plotmode', 'mod_gamma', 'mod_gamma_speed', 'mod_contrast', 'mod_contrast_speed', 'mod_saturation',
  'mod_saturation_speed', 'mod_hue', 'mod_hue_speed', 'material', 'material_speed', 'motion_frequency', 'motion_function']);
const MAX_TRANSFORMS = 32;

function attrs(s: string): Record<string, string> {
  const o: Record<string, string> = {};
  for (const m of s.matchAll(/([A-Za-z_][A-Za-z_0-9.]*)\s*=\s*"([^"]*)"/g)) o[m[1]!] = m[2]!;
  return o;
}
const num = (s: string | undefined): number | null => {
  if (s === undefined) return null;
  const v = Number(s.trim());
  return s.trim() !== '' && Number.isFinite(v) ? v : null;
};
const nums = (s: string | undefined): number[] => (s ?? '').trim().split(/[\s,]+/).filter(Boolean).map(Number).filter((v) => Number.isFinite(v));

/** A file name for a variation (strip `pre_`/`post_`, apply aliases) → ours, or `null`. */
function ourName(raw: string): { name: FlameVariationName | null; stage: 'pre' | 'main' | 'post'; base: string } {
  let stage: 'pre' | 'main' | 'post' = 'main', base = raw;
  if (raw.startsWith('pre_')) { stage = 'pre'; base = raw.slice(4); }
  else if (raw.startsWith('post_')) { stage = 'post'; base = raw.slice(5); }
  const alias = VARIATION_ALIASES[base];
  const name = (alias ?? (base in VARIATION_DEFS ? base : null)) as FlameVariationName | null;
  return { name, stage, base };
}

function transformFrom(a: Record<string, string>, substituted: Set<string>): FlameTransformConfig {
  const keys = Object.keys(a).filter((k) => !AFFINE_KEYS.has(k) && num(a[k]) !== null);
  // a key is a PARAMETER of a variation present when it is `<variation>_<param>` and `<param>` is one that variation knows
  // (or, for one we do not support, any suffix — so its parameters are not mistaken for variations)
  const isParamOf = (k: string): string | null => {
    for (const v of keys) {
      if (v === k || !k.startsWith(v + '_')) continue;
      const { name } = ourName(v);
      const p = k.slice(v.length + 1);
      if (name === null) return v;
      const known = VARIATION_DEFS[name].params;
      if (normaliseParamName(name, p) in known) return v;
    }
    return null;
  };
  const terms: FlameVariationTerm[] = [];
  for (const k of keys) {
    if (isParamOf(k) !== null) continue;
    const { name, stage, base } = ourName(k);
    const weight = num(a[k])!;
    if (name === null) {
      substituted.add(base);
      terms.push({ name: 'linear', weight, ...(stage !== 'main' ? { stage } : {}) });
      continue;
    }
    const params: Record<string, number> = {};
    for (const p of keys) if (p.startsWith(k + '_')) params[normaliseParamName(name, p.slice(k.length + 1))] = num(a[p])!;
    terms.push({ name, weight, ...(Object.keys(params).length ? { params } : {}), ...(stage !== 'main' ? { stage } : {}) });
  }
  const k = nums(a.coefs);
  const [ca, cb, cc, cd, ce, cf] = k.length === 6 ? k : [1, 0, 0, 1, 0, 0];
  const t: FlameTransformConfig = {
    variation: terms[0]?.name ?? 'linear', weight: 1,
    chance: num(a.weight) ?? 1, colour: Math.max(0, Math.min(1, num(a.color) ?? 0)),
    a: ca!, b: cc!, c: ce!, d: cb!, e: cd!, f: cf!,
    variations: terms.length ? terms : [{ name: 'linear', weight: 1 }],
  };
  const p = nums(a.post);
  if (p.length === 6 && !(p[0] === 1 && p[1] === 0 && p[2] === 0 && p[3] === 1 && p[4] === 0 && p[5] === 0)) {
    t.post = [p[0]!, p[2]!, p[4]!, p[1]!, p[3]!, p[5]!];
  }
  const cs = num(a.color_speed), sym = num(a.symmetry);
  if (cs !== null) t.colorSpeed = cs; else if (sym !== null) t.colorSpeed = (1 - sym) / 2;
  const op = num(a.opacity);
  if (op !== null && op !== 1) t.opacity = op;
  const ch = nums(a.chaos);
  if (ch.length && ch.some((v) => v !== 1)) t.xaos = ch;
  return t;
}

function paletteOf(body: string): string | null {
  const pm = body.match(/<palette\b[^>]*>([\s\S]*?)<\/palette>/);
  if (pm) {
    const hex = pm[1]!.replace(/[^0-9A-Fa-f]/g, '');
    if (hex.length >= 6 * 256) return hex.slice(0, 6 * 256).toLowerCase();
  }
  const rows = [...body.matchAll(/<color\b([^>]*)\/?>/g)].map((m) => attrs(m[1]!)).filter((r) => r.rgb !== undefined);
  if (rows.length) {
    const out: string[] = Array.from({ length: 256 }, () => '000000');
    for (const r of rows) {
      const i = num(r.index), c = nums(r.rgb);
      if (i === null || i < 0 || i > 255 || c.length < 3) continue;
      out[Math.round(i)] = c.slice(0, 3).map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
    }
    return out.join('');
  }
  return null;
}

/** Every `<flame>` of a file. `credit` names the artist (e.g. from the file name) when the flame names none. */
export function parseFlameFile(text: string, credit = ''): ParsedFlame[] {
  const out: ParsedFlame[] = [];
  for (const fm of text.matchAll(/<flame\b([^>]*)>([\s\S]*?)<\/flame>/g)) {
    const fa = attrs(fm[1]!), body = fm[2]!;
    const substituted = new Set<string>();
    let xforms = [...body.matchAll(/<xform\b([^>]*?)\/?>/g)].map((m) => transformFrom(attrs(m[1]!), substituted));
    const truncated = Math.max(0, xforms.length - MAX_TRANSFORMS);
    xforms = xforms.slice(0, MAX_TRANSFORMS);
    if (xforms.length === 1) xforms.push({ ...xforms[0]!, chance: 0 });   // our minimum is two; a chance-0 copy is never taken
    const fin = body.match(/<finalxform\b([^>]*?)\/?>/);
    const size = nums(fa.size), centre = nums(fa.center);
    const scale = (num(fa.scale) ?? 100) * Math.pow(2, num(fa.zoom) ?? 0);
    const name = (fa.name ?? '').trim() || `Flame ${out.length + 1}`;
    const nick = (fa.nick ?? '').trim();
    const config: FlameConfig = {
      genome: 'own', transforms: xforms, depthFromColour: 0, motion: 'off', rotateTransform: 0, turnTime: 120,
      morphTo: 'coralFlame', morphTime: 150, route: 'flameGarden', routeTime: 360,
      camera: { centre: [centre[0] ?? 0, centre[1] ?? 0], scale, rotate: num(fa.rotate) ?? 0, height: size[1] ?? 600 },
      ...(nick || credit ? { credit: nick || credit } : {}),
    };
    if (fin) config.finalTransform = transformFrom(attrs(fin[1]!), substituted);
    out.push({ name, config, palette: paletteOf(body), substituted: [...substituted].sort(), truncated });
  }
  return out;
}
