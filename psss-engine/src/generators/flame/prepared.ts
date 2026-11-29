/**
 * @file Phase 48 (`48.D22`, `48.D28`) — **the prepared flame genomes and the two genome routes, as data.**
 *
 * The genomes were picked by Claude from a contact sheet of filtered random genomes (`phase48/genomes-sheet.png`,
 * `phase48/t3-write-genomes.mts`; owner decision `48.D28`: no owner gate — the owner replaces any in the Lab).
 * Each is `randomGenome(seed)` with its seed named, rounded to 6 decimals. Pure (bare-Node loadable).
 */
import type { FlameGenome } from './genome.ts';
import type { FlameConfig } from '../../core/interfaces.ts';
import { ARTIST_GENOMES } from './artist-genomes.ts';

/**
 * A prepared genome. Phase 52 — an ARTIST genome also carries its artist (the credit), the pack it came from, its own
 * camera and its gradient (`52.D2`, `52.D3`); ours carry none of them (auto-framed, the preset's own palette).
 */
export interface PreparedGenome {
  key: string; label: string; genome: FlameGenome;
  artist?: string; pack?: string; camera?: NonNullable<FlameConfig['camera']>; gradient?: string | null;
}

export const PREPARED_GENOMES: readonly PreparedGenome[] = [
  // Spiral Bloom — randomGenome(4), passes the 48.D26 filter.
  { key: 'spiralBloom', label: 'Spiral Bloom', genome: { transforms: [
      { variation: 'spiral', weight: 0.814489, chance: 1.068146, colour: 0, a: 0.23522, b: 0.344046, c: -0.760695, d: -0.409118, e: 0.194107, f: 0.852951 },
      { variation: 'diamond', weight: 0.958434, chance: 1.27954, colour: 0.333333, a: 0.512433, b: 0.709102, c: -0.140857, d: -0.551569, e: 0.45873, f: -0.01719 },
      { variation: 'heart', weight: 0.406524, chance: 0.785452, colour: 0.666667, a: 0.532623, b: 0.247765, c: 0.049631, d: -0.096949, e: 0.751224, f: -0.282835 },
      { variation: 'linear', weight: 0.774253, chance: 0.578296, colour: 1, a: 0.745881, b: -0.15729, c: -0.306443, d: 0.191611, e: 0.375112, f: 0.084931 },
    ] } },
  // Coral Flame — randomGenome(108), passes the 48.D26 filter.
  { key: 'coralFlame', label: 'Coral Flame', genome: { transforms: [
      { variation: 'sinusoidal', weight: 0.885608, chance: 0.850966, colour: 0, a: 0.502072, b: 0.518431, c: -0.171585, d: -0.571515, e: 0.63261, f: -0.120188 },
      { variation: 'horseshoe', weight: 0.816427, chance: 1.242251, colour: 0.5, a: -0.381885, b: 0.242706, c: -0.400382, d: 0.317133, e: 0.483024, f: -0.194168 },
      { variation: 'julia', weight: 0.771294, chance: 0.388608, colour: 1, a: -0.479314, b: -0.142292, c: 0.109958, d: 0.239252, e: -0.375197, f: 0.10528 },
    ] } },
  // Garden Dawn — randomGenome(299), passes the 48.D26 filter.
  { key: 'gardenDawn', label: 'Garden Dawn', genome: { transforms: [
      { variation: 'sinusoidal', weight: 0.736663, chance: 0.884512, colour: 0, a: 0.02098, b: 0.7212, c: 0.479924, d: 0.358826, e: 0.054878, f: -0.798027 },
      { variation: 'linear', weight: 0.545909, chance: 0.547568, colour: 0.333333, a: -0.524494, b: 0.743656, c: 0.229699, d: -0.671692, e: -0.416838, f: -0.36593 },
      { variation: 'fisheye', weight: 0.76355, chance: 0.425366, colour: 0.666667, a: 0.324853, b: 0.551619, c: 0.204194, d: -0.271923, e: 0.647041, f: -0.766122 },
      { variation: 'swirl', weight: 0.60349, chance: 1.132819, colour: 1, a: -0.428731, b: 0.596962, c: -0.105083, d: -0.746694, e: -0.690317, f: 0.665925 },
    ] } },
  // Garden Noon — randomGenome(279), passes the 48.D26 filter.
  { key: 'gardenNoon', label: 'Garden Noon', genome: { transforms: [
      { variation: 'heart', weight: 0.42762, chance: 0.686923, colour: 0, a: 0.829186, b: -0.342345, c: 0.437475, d: -0.272751, e: -0.511907, f: 0.047893 },
      { variation: 'swirl', weight: 0.982292, chance: 0.637917, colour: 0.5, a: 0.820957, b: -0.365829, c: -0.191227, d: 0.160563, e: 0.463286, f: -0.343699 },
      { variation: 'horseshoe', weight: 0.838089, chance: 0.904163, colour: 1, a: -0.579628, b: -0.727034, c: 0.81718, d: 0.497366, e: -0.527579, f: 0.169047 },
    ] } },
  // Garden Dusk — randomGenome(369), passes the 48.D26 filter.
  { key: 'gardenDusk', label: 'Garden Dusk', genome: { transforms: [
      { variation: 'horseshoe', weight: 0.756895, chance: 0.786919, colour: 0, a: -0.296319, b: -0.787234, c: 0.43387, d: 0.481955, e: -0.401488, f: -0.463639 },
      { variation: 'fisheye', weight: 0.577373, chance: 1.062118, colour: 0.333333, a: -0.346787, b: 0.304238, c: -0.527069, d: -0.505098, e: -0.291127, f: 0.0444 },
      { variation: 'bubble', weight: 0.970396, chance: 0.864252, colour: 0.666667, a: -0.1126, b: 0.772139, c: -0.584149, d: -0.506997, e: -0.06175, f: -0.098012 },
      { variation: 'swirl', weight: 0.824875, chance: 0.632155, colour: 1, a: -0.194964, b: -0.587982, c: 0.879429, d: 0.621216, e: -0.158154, f: 0.660573 },
    ] } },
  // Garden Night — randomGenome(364), passes the 48.D26 filter.
  { key: 'gardenNight', label: 'Garden Night', genome: { transforms: [
      { variation: 'disc', weight: 0.977303, chance: 0.77618, colour: 0, a: -0.186795, b: -0.453615, c: 0.598724, d: -0.740525, e: -0.176525, f: -0.503048 },
      { variation: 'swirl', weight: 0.499894, chance: 1.297626, colour: 0.5, a: 0.627617, b: -0.253757, c: 0.357407, d: 0.443607, e: 0.845586, f: 0.024949 },
      { variation: 'julia', weight: 0.92426, chance: 0.985626, colour: 1, a: -0.413495, b: -0.581866, c: 0.277568, d: -0.561727, e: 0.162222, f: 0.558766 },
    ] } },
  // Fire Tongue — randomGenome(256), passes the 48.D26 filter.
  { key: 'fireTongue', label: 'Fire Tongue', genome: { transforms: [
      { variation: 'horseshoe', weight: 0.866879, chance: 0.477245, colour: 0, a: 0.616476, b: 0.286259, c: -0.280982, d: -0.635966, e: 0.56874, f: 0.557111 },
      { variation: 'bubble', weight: 0.942056, chance: 1.277008, colour: 0.333333, a: 0.732133, b: -0.005798, c: -0.668219, d: 0.390422, e: -0.59219, f: -0.158885 },
      { variation: 'spiral', weight: 0.647724, chance: 0.805157, colour: 0.666667, a: -0.576088, b: 0.466128, c: 0.759671, d: 0.282651, e: 0.620736, f: -0.506745 },
      { variation: 'bubble', weight: 0.71929, chance: 1.088511, colour: 1, a: 0.600943, b: -0.63256, c: -0.236801, d: 0.435628, e: 0.463134, f: -0.237633 },
    ] } },
  // Water Fern — randomGenome(373), passes the 48.D26 filter.
  { key: 'waterFern', label: 'Water Fern', genome: { transforms: [
      { variation: 'swirl', weight: 0.99542, chance: 0.867786, colour: 0, a: -0.71247, b: -0.011153, c: -0.017188, d: 0.085379, e: -0.778795, f: 0.108587 },
      { variation: 'disc', weight: 0.405776, chance: 0.642271, colour: 0.333333, a: 0.451295, b: -0.113998, c: -0.597825, d: 0.262141, e: 0.356291, f: -0.083618 },
      { variation: 'linear', weight: 0.78111, chance: 1.018431, colour: 0.666667, a: 0.374181, b: -0.012592, c: -0.116009, d: -0.054035, e: 0.51017, f: 0.478455 },
      { variation: 'polar', weight: 0.792873, chance: 0.764818, colour: 1, a: -0.711002, b: 0.361058, c: 0.075046, d: 0.164481, e: 0.555975, f: -0.502125 },
    ] } },
  // Ember Ring — randomGenome(333), passes the 48.D26 filter.
  { key: 'emberRing', label: 'Ember Ring', genome: { transforms: [
      { variation: 'linear', weight: 0.49679, chance: 0.941126, colour: 0, a: 0.340244, b: -0.407426, c: -0.254526, d: 0.242442, e: 0.566721, f: 0.325226 },
      { variation: 'ex', weight: 0.599542, chance: 0.662215, colour: 1, a: 0.412636, b: 0.528743, c: -0.60328, d: -0.664202, e: 0.270827, f: -0.513434 },
    ] } },
];


/**
 * Phase 52 (`52.7`, `52.D8`) — **our DESIGNED genomes**: the Sierpiński-spheres family, built from the triangle's three
 * half-scale corner maps with spherical / bubble / julian / hemisphere bends or final transforms (probe:
 * `phase52/t3-designed.mts`, `designed-sheet.png`). Auto-framed, the preset's own palette.
 */
export const DESIGNED_GENOMES: readonly PreparedGenome[] = [
  // Sierpiński Spheres — the inversions mixed into each corner map: arcs and nested circles around a void.
  { key: 'sierpinskiSpheres', label: 'Sierpiński Spheres', genome: {"transforms": [{"variation": "linear", "weight": 1, "chance": 1, "colour": 0, "a": 0.5, "b": 0, "c": 0.0, "d": 0, "e": 0.5, "f": 0.5, "variations": [{"name": "linear", "weight": 0.75}, {"name": "spherical", "weight": 0.25}]}, {"variation": "linear", "weight": 1, "chance": 1, "colour": 0.5, "a": 0.5, "b": 0, "c": -0.433013, "d": 0, "e": 0.5, "f": -0.25, "variations": [{"name": "linear", "weight": 0.75}, {"name": "spherical", "weight": 0.25}]}, {"variation": "linear", "weight": 1, "chance": 1, "colour": 1, "a": 0.5, "b": 0, "c": 0.433013, "d": 0, "e": 0.5, "f": -0.25, "variations": [{"name": "linear", "weight": 0.75}, {"name": "spherical", "weight": 0.25}]}]} },
  // Sierpiński Bubbles — the same with a stronger inversion: sweeping arcs.
  { key: 'sierpinskiBubbles', label: 'Sierpiński Bubbles', genome: {"transforms": [{"variation": "linear", "weight": 1, "chance": 1, "colour": 0, "a": 0.5, "b": 0, "c": 0.0, "d": 0, "e": 0.5, "f": 0.5, "variations": [{"name": "linear", "weight": 0.6}, {"name": "spherical", "weight": 0.4}]}, {"variation": "linear", "weight": 1, "chance": 1, "colour": 0.5, "a": 0.5, "b": 0, "c": -0.433013, "d": 0, "e": 0.5, "f": -0.25, "variations": [{"name": "linear", "weight": 0.6}, {"name": "spherical", "weight": 0.4}]}, {"variation": "linear", "weight": 1, "chance": 1, "colour": 1, "a": 0.5, "b": 0, "c": 0.433013, "d": 0, "e": 0.5, "f": -0.25, "variations": [{"name": "linear", "weight": 0.6}, {"name": "spherical", "weight": 0.4}]}]} },
  // Sierpiński Inverted — the triangle seen through a spherical inversion (a final transform): a trefoil of triangles.
  { key: 'sierpinskiInverted', label: 'Sierpiński Inverted', genome: {"transforms": [{"variation": "linear", "weight": 1, "chance": 1, "colour": 0, "a": 0.5, "b": 0, "c": 0.0, "d": 0, "e": 0.5, "f": 0.5, "variations": [{"name": "linear", "weight": 1}]}, {"variation": "linear", "weight": 1, "chance": 1, "colour": 0.5, "a": 0.5, "b": 0, "c": -0.433013, "d": 0, "e": 0.5, "f": -0.25, "variations": [{"name": "linear", "weight": 1}]}, {"variation": "linear", "weight": 1, "chance": 1, "colour": 1, "a": 0.5, "b": 0, "c": 0.433013, "d": 0, "e": 0.5, "f": -0.25, "variations": [{"name": "linear", "weight": 1}]}], "finalTransform": {"variation": "linear", "weight": 1, "chance": 1, "colour": 0.5, "a": 1.6, "b": 0, "c": 0.05, "d": 0, "e": 1.6, "f": 0.03, "variations": [{"name": "spherical", "weight": 1}]}} },
  // Sierpiński Ball — the triangle wrapped onto a ball (a bubble final transform).
  { key: 'sierpinskiBall', label: 'Sierpiński Ball', genome: {"transforms": [{"variation": "linear", "weight": 1, "chance": 1, "colour": 0, "a": 0.5, "b": 0, "c": 0.0, "d": 0, "e": 0.5, "f": 0.5, "variations": [{"name": "linear", "weight": 1}]}, {"variation": "linear", "weight": 1, "chance": 1, "colour": 0.5, "a": 0.5, "b": 0, "c": -0.433013, "d": 0, "e": 0.5, "f": -0.25, "variations": [{"name": "linear", "weight": 1}]}, {"variation": "linear", "weight": 1, "chance": 1, "colour": 1, "a": 0.5, "b": 0, "c": 0.433013, "d": 0, "e": 0.5, "f": -0.25, "variations": [{"name": "linear", "weight": 1}]}], "finalTransform": {"variation": "linear", "weight": 1, "chance": 1, "colour": 0.5, "a": 1, "b": 0, "c": 0, "d": 0, "e": 1, "f": 0, "variations": [{"name": "bubble", "weight": 1}]}} },
  // Sierpiński Kaleidoscope — a three-fold julian final transform: a ring of nine triangles.
  { key: 'sierpinskiKaleidoscope', label: 'Sierpiński Kaleidoscope', genome: {"transforms": [{"variation": "linear", "weight": 1, "chance": 1, "colour": 0, "a": 0.5, "b": 0, "c": 0.0, "d": 0, "e": 0.5, "f": 0.5, "variations": [{"name": "linear", "weight": 1}]}, {"variation": "linear", "weight": 1, "chance": 1, "colour": 0.5, "a": 0.5, "b": 0, "c": -0.433013, "d": 0, "e": 0.5, "f": -0.25, "variations": [{"name": "linear", "weight": 1}]}, {"variation": "linear", "weight": 1, "chance": 1, "colour": 1, "a": 0.5, "b": 0, "c": 0.433013, "d": 0, "e": 0.5, "f": -0.25, "variations": [{"name": "linear", "weight": 1}]}], "finalTransform": {"variation": "linear", "weight": 1, "chance": 1, "colour": 0.5, "a": 1, "b": 0, "c": 0.2, "d": 0, "e": 1, "f": 0, "variations": [{"name": "julian", "weight": 1, "params": {"power": 3, "dist": 1}}]}} },
  // Sierpiński Dome — a hemisphere final transform: the arcs rise into a 3-D dome.
  { key: 'sierpinskiDome', label: 'Sierpiński Dome', genome: {"transforms": [{"variation": "linear", "weight": 1, "chance": 1, "colour": 0, "a": 0.5, "b": 0, "c": 0.0, "d": 0, "e": 0.5, "f": 0.5, "variations": [{"name": "linear", "weight": 0.85}, {"name": "spherical", "weight": 0.15}]}, {"variation": "linear", "weight": 1, "chance": 1, "colour": 0.5, "a": 0.5, "b": 0, "c": -0.433013, "d": 0, "e": 0.5, "f": -0.25, "variations": [{"name": "linear", "weight": 0.85}, {"name": "spherical", "weight": 0.15}]}, {"variation": "linear", "weight": 1, "chance": 1, "colour": 1, "a": 0.5, "b": 0, "c": 0.433013, "d": 0, "e": 0.5, "f": -0.25, "variations": [{"name": "linear", "weight": 0.85}, {"name": "spherical", "weight": 0.15}]}], "finalTransform": {"variation": "linear", "weight": 1, "chance": 1, "colour": 0.5, "a": 1, "b": 0, "c": 0, "d": 0, "e": 1, "f": 0, "variations": [{"name": "hemisphere", "weight": 1}]}} },
];

/** Phase 52 (`52.D9`) — the artist flames (`artist-genomes.ts`, generated), in the same registry as ours. */
export const ARTIST_PREPARED: readonly PreparedGenome[] = ARTIST_GENOMES.map((a) => ({
  key: a.key, label: a.label, genome: a.genome as FlameGenome, artist: a.artist, pack: a.pack, camera: a.camera, gradient: a.gradient,
}));

export const GENOME_BY_KEY: Record<string, PreparedGenome> = (() => {
  const o: Record<string, PreparedGenome> = {};
  for (const g of [...PREPARED_GENOMES, ...DESIGNED_GENOMES, ...ARTIST_PREPARED]) o[g.key] = g;
  return o;
})();

/** A genome route: a CLOSED chain, each genome held for an equal share of *Route Time* and morphed into the next. */
export interface GenomeRoute { key: string; label: string; genomes: readonly string[] }

export const GENOME_ROUTES: readonly GenomeRoute[] = [
  { key: 'flameGarden', label: 'Flame Garden', genomes: ['gardenDawn', 'gardenNoon', 'gardenDusk', 'gardenNight'] },
  { key: 'fireAndWater', label: 'Fire and Water', genomes: ['fireTongue', 'waterFern', 'emberRing'] },
];
export const GENOME_ROUTE_BY_KEY: Record<string, GenomeRoute> = (() => {
  const o: Record<string, GenomeRoute> = {};
  for (const r of GENOME_ROUTES) o[r.key] = r;
  return o;
})();
