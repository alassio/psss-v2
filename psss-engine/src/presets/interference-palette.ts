/*
 * Phase 62 (`62.D2`, `62.D3`, `62.D8`) — the INTERFERENCE palette family: soap-film thin-film colours,
 * computed from physics, baked into a 256-entry LUT.
 *
 * The law (probe `p109b-optics.py` lines 55–66, transcribed verbatim): a film of
 * thickness d and refractive index n, at normal incidence under white light, reflects
 * R(λ) ∝ sin²(2πnd/λ). Integrating R against the CIE 1931 colour-matching functions — the multi-lobe fit of
 * Wyman, Sloan & Shirley (JCGT 2013) — and converting XYZ → sRGB gives the reflected colour. The figure's
 * CROWDING field (`generators/lissajous.ts` `screenField('crowding')`, 0..1) becomes the film thickness:
 * the LUT's entry i is the film at thickness (i/255)·rangeNm. That mapping is the engine's EXISTING palette
 * path (`62.D2`) — this module adds no mapping of its own.
 *
 * ⚠️ **PURE MODULE: no imports, no `Date`, no randomness, no engine state.** The LUT is a function of its
 * parameters alone, so `palettecheck` §J can recompute it in a fresh process and compare bytes, and the
 * dispersion pass can import `spectralRGB` below as the ONE source of the spectral weights (`62.1` item 3:
 * one physics source, not a second copy). Node-loaded like `generators/lsystem/` — keep it that way.
 *
 * The two entries (`62.D8`, both probed — an unprobed variant is never added):
 *   `Interference: Soap film`   — 0–650 nm, the first two orders, the clearest colours (the probe's figure
 *                                 mapping, line 77: "the first two orders, the clearest colours"; `62.D3`).
 *   `Interference: Newton scale` — 0–1400 nm, the probe's full-scale strip (lines 68/95, `scale.png`).
 * Both n = 1.33 (water film, the probe), gain ×1.8 (the probe, line 77), baked — no UI rows (`62.D3`).
 *
 * Entry 0 is EXACTLY black by physics, not by choice: d = 0 ⇒ R(λ) = 0 for every λ ⇒ XYZ = 0 ⇒ RGB = 0.
 * The tooltip says so; nothing hides it.
 */

/** The stored-value prefix. The dropdown label drops it and re-adds the family word (`Interference · …`). */
export const INTERFERENCE_PALETTE_PREFIX = 'Interference: ';

/** The family's entries: display name + the thickness range the LUT spans (nm). */
export const INTERFERENCE_PALETTES = [
  { name: 'Soap film', rangeNm: 650 },
  { name: 'Newton scale', rangeNm: 1400 },
] as const;

/*
 * The CIE 1931 colour-matching functions — the multi-lobe fit of Wyman, Sloan & Shirley (JCGT 2013).
 * Transcribed VERBATIM from the probe (lines 56–61); the fits are closed-form, so a single wavelength is
 * evaluated directly (the probe's `np.interp` over its 5 nm grid samples the same functions).
 * ⚠️ A mistyped constant is invisible to `tsc` and wrong in every picture — `palettecheck` §J pins the
 * resulting bytes.
 */
function g(x: number, mu: number, s1: number, s2: number): number {
  const s = x < mu ? s1 : s2;
  return Math.exp(-0.5 * ((x - mu) / s) ** 2);
}
const xbFit = (x: number): number =>
  1.056 * g(x, 599.8, 37.9, 31.0) + 0.362 * g(x, 442.0, 16.0, 26.7) - 0.065 * g(x, 501.1, 20.4, 26.2);
const ybFit = (x: number): number =>
  0.821 * g(x, 568.8, 46.9, 40.5) + 0.286 * g(x, 530.9, 16.3, 31.1);
const zbFit = (x: number): number =>
  1.217 * g(x, 437.0, 11.8, 36.0) + 0.681 * g(x, 459.0, 26.0, 13.8);

/** XYZ → sRGB (the probe's M, line 61). */
const M_RGB = [
  [3.2406, -1.5372, -0.4986],
  [-0.9689, 1.8758, 0.0415],
  [0.0557, -0.2040, 1.0570],
] as const;

/** The probe's λ grid: 380–780 nm step 5 — 81 samples (line 55). */
const LAM_GRID: readonly number[] = (() => {
  const a: number[] = [];
  for (let l = 380; l <= 780; l += 5) a.push(l);
  return a;
})();
/** The fits precomputed on the grid (the LUT integrals sum over it exactly as the probe's `.sum(-1)` does). */
const XB_GRID: readonly number[] = LAM_GRID.map(xbFit);
const YB_GRID: readonly number[] = LAM_GRID.map(ybFit);
const ZB_GRID: readonly number[] = LAM_GRID.map(zbFit);
const YB_SUM = YB_GRID.reduce((s, v) => s + v, 0);

/**
 * The reflected colour of a thin film d nm thick (normal incidence, white light):
 * R(λ) ∝ sin²(2πnd/λ), integrated against the CIE fits, XYZ → sRGB, clipped at 0.
 * The probe's `interference_rgb` (lines 62–66) — the sums are the probe's plain `.sum(-1)` over the grid,
 * divided by Σyb, exactly as there.
 */
export function interferenceFilmRGB(dNm: number, n = 1.33): [number, number, number] {
  let sx = 0, sy = 0, sz = 0;
  for (let i = 0; i < LAM_GRID.length; i++) {
    const r = Math.sin((2 * Math.PI * n * dNm) / LAM_GRID[i]!) ** 2;
    sx += r * XB_GRID[i]!;
    sy += r * YB_GRID[i]!;
    sz += r * ZB_GRID[i]!;
  }
  const X = sx / YB_SUM, Y = sy / YB_SUM, Z = sz / YB_SUM;
  const out: [number, number, number] = [0, 0, 0];
  for (let ch = 0; ch < 3; ch++) {
    const row = M_RGB[ch]!;
    out[ch] = Math.max(0, row[0]! * X + row[1]! * Y + row[2]! * Z);
  }
  return out;
}

/**
 * One wavelength's spectral colour, normalised to max channel 1 (the probe's `spectral()`, lines 87–89):
 * the three fits evaluated at λ, XYZ → sRGB, clipped at 0, divided by the clipped max (the probe's
 * `max(..., 1e-6)` guard included). The dispersion pass's weights are built from this — one physics source.
 */
export function spectralRGB(lwNm: number): [number, number, number] {
  const c: [number, number, number] = [xbFit(lwNm), ybFit(lwNm), zbFit(lwNm)];
  const rgb: [number, number, number] = [0, 0, 0];
  for (let ch = 0; ch < 3; ch++) {
    const row = M_RGB[ch]!;
    rgb[ch] = Math.max(0, row[0]! * c[0]! + row[1]! * c[1]! + row[2]! * c[2]);
  }
  const m = Math.max(Math.max(rgb[0], rgb[1]), rgb[2], 1e-6);
  return [rgb[0] / m, rgb[1] / m, rgb[2] / m];
}

/**
 * Build one family LUT: 256 entries × 4 (RGBA8). Entry i is the film at thickness (i/255)·rangeNm, the
 * probe's gain ×1.8 baked in (`62.D3`), clipped to [0, 1] and rounded. PURE — the parameters exist so the
 * checks can seed them (n, gain) without editing `src/`; the shipped calls use the defaults.
 */
export function buildInterferenceLUT(rangeNm: number, n = 1.33, gain = 1.8): Uint8Array {
  const data = new Uint8Array(256 * 4);
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    const [r, g, b] = interferenceFilmRGB(t * rangeNm, n);
    data[i * 4] = Math.round(Math.min(1, Math.max(0, r * gain)) * 255);
    data[i * 4 + 1] = Math.round(Math.min(1, Math.max(0, g * gain)) * 255);
    data[i * 4 + 2] = Math.round(Math.min(1, Math.max(0, b * gain)) * 255);
    data[i * 4 + 3] = 255;
  }
  return data;
}

/*
 * The cached resolver. The cache is a cost optimisation, never a state source: the builder is pure, so a
 * cache miss and a hit are the same bytes. The returned array is a COPY — the other `getPaletteLUT` paths
 * hand out fresh arrays, and a shared buffer that one reader mutates would repaint every other reader.
 */
const lutCache = new Map<string, Uint8Array>();

/** Resolve one stored `Interference: …` name to its LUT; `null` for anything else (the degrade path). */
export function getInterferenceLUT(storedName: string): Uint8Array | null {
  if (!storedName.startsWith(INTERFERENCE_PALETTE_PREFIX)) return null;
  const bare = storedName.slice(INTERFERENCE_PALETTE_PREFIX.length);
  const entry = INTERFERENCE_PALETTES.find((p) => p.name === bare);
  if (!entry) return null;
  let lut = lutCache.get(storedName);
  if (!lut) {
    lut = buildInterferenceLUT(entry.rangeNm);
    lutCache.set(storedName, lut);
  }
  return lut.slice();
}