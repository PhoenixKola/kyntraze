/** Contour palettes, state parameters and the equipped mastery edge details: pure data, no Phaser (so the save bridge and tests can use it). The shader that draws them is contourFilter.ts. */
export interface Palette {
  c1: number[];
  c2: number[];
  c3: number[];
  flow: number;
  jag: number;
  sparks: number;
}
const rgb = (h: number) => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];
/** Edge parameters for one moment of play: how strong, how fast it flows, how rough and spark-laden it is. All eased by the renderer (never stepped), so the outline cannot strobe. */
export interface EdgeState {
  power: number;
  flowMul: number;
  jagAdd: number;
  sparkAdd: number;
}
export const EDGE_STATES: Record<'idle' | 'moving' | 'dash' | 'charge' | 'release' | 'settle', EdgeState> = {
  idle: { power: 0.82, flowMul: 0.8, jagAdd: 0, sparkAdd: 0 },
  moving: { power: 0.95, flowMul: 1.15, jagAdd: 0.05, sparkAdd: 0.05 },
  dash: { power: 1.05, flowMul: 1.9, jagAdd: 0.25, sparkAdd: 0.25 },
  charge: { power: 0.95, flowMul: 1.5, jagAdd: 0.1, sparkAdd: 0.3 },
  release: { power: 1.12, flowMul: 2.2, jagAdd: 0.35, sparkAdd: 0.45 },
  settle: { power: 0.9, flowMul: 1.0, jagAdd: 0.05, sparkAdd: 0.1 },
};
export const CONTOUR: Record<string, Palette> = {
  flare: { c1: rgb(0xc43d05), c2: rgb(0xffa21c), c3: rgb(0xfff1a0), flow: 3.2, jag: 0.2, sparks: 0.8 },
  comet: { c1: rgb(0xd97a00), c2: rgb(0xffd12a), c3: rgb(0xfffbd0), flow: 5.2, jag: 1.0, sparks: 1.0 },
  stillInc: { c1: rgb(0x141a3a), c2: rgb(0x9fb4e8), c3: rgb(0xf4f8ff), flow: 1.2, jag: 0.05, sparks: 0.2 }, // C6 Dragon Incarnation: ink outer line, steel-lavender skin edge, few sparks (the veil carries the energy)
  still: { c1: rgb(0x2a2458), c2: rgb(0xa8ccff), c3: rgb(0xffffff), flow: 1.7, jag: 0.12, sparks: 0.7 }, // Pass B: an ink-violet outer line separates the silhouette, ice body edge, white travelling highlights
  ren: { c1: rgb(0x9a0a18), c2: rgb(0xff3a2a), c3: rgb(0xffc060), flow: 3.6, jag: 0.5, sparks: 0.8 },
  ash: { c1: rgb(0x1a1210), c2: rgb(0xc8793a), c3: rgb(0xf0e2c8), flow: 2.2, jag: 0.6, sparks: 0.6 },
  sera: { c1: rgb(0x6a3f95), c2: rgb(0xf0b8d8), c3: rgb(0xfff4e4), flow: 1.6, jag: 0.1, sparks: 0.5 },
  sora: { c1: rgb(0x0a3fb0), c2: rgb(0x35c2ff), c3: rgb(0xe6fbff), flow: 2.6, jag: 0.3, sparks: 0.6 },
  vex1: { c1: rgb(0x3b0f8a), c2: rgb(0xa06af0), c3: rgb(0xf0dcff), flow: 3.0, jag: 0.8, sparks: 0.9 },
  vex2: { c1: rgb(0x0c0e12), c2: rgb(0x7d8896), c3: rgb(0xeef3fa), flow: 1.9, jag: 0.2, sparks: 0.3 },
  astra1: { c1: rgb(0x14605f), c2: rgb(0x7fe0d6), c3: rgb(0xf2fffc), flow: 1.8, jag: 0.15, sparks: 0.5 }, // Astral Dominion: silver-white hair, deep-teal tips
  astra2: { c1: rgb(0xa8660e), c2: rgb(0xffc94a), c3: rgb(0xfffbe8), flow: 2.4, jag: 0.25, sparks: 0.8 }, // Singularity Empress: molten-gold hair, teal glints
  surge: { c1: rgb(0x0a4fc0), c2: rgb(0x3ab4ff), c3: rgb(0xe6fbff), flow: 4.5, jag: 0.4, sparks: 0.3 },
};

/** Mastery "edge details": cosmetic variants of a form's contour, each keeping the form's colour family (same hue, different flow / roughness / spark behaviour and highlight colour). Keyed by contour key. Never a stat, never a trail. */
export const AURA_DETAIL: Record<string, Palette> = {
  flare: { c1: rgb(0xb83a04), c2: rgb(0xff8a1c), c3: rgb(0xffe27a), flow: 2.4, jag: 0.5, sparks: 1.3 },
  comet: { c1: rgb(0xc86f00), c2: rgb(0xffe04a), c3: rgb(0xffffff), flow: 7.2, jag: 1.3, sparks: 0.6 },
  still: { c1: rgb(0x243a66), c2: rgb(0xb8e8ff), c3: rgb(0xffffff), flow: 0.9, jag: 0.0, sparks: 0.0 },
  ren: { c1: rgb(0x8a0a18), c2: rgb(0xff4a2a), c3: rgb(0xffe08a), flow: 5.2, jag: 1.0, sparks: 1.0 },
  sora: { c1: rgb(0x0a4fc0), c2: rgb(0x7fe3ff), c3: rgb(0xffffff), flow: 1.8, jag: 0.0, sparks: 0.2 },
  vex1: { c1: rgb(0x3b0f8a), c2: rgb(0xb98aff), c3: rgb(0xffffff), flow: 3.4, jag: 1.3, sparks: 1.3 },
  vex2: { c1: rgb(0x0c0e12), c2: rgb(0x9aa5b4), c3: rgb(0xffffff), flow: 2.6, jag: 0.9, sparks: 0.6 },
  ash: { c1: rgb(0x120c0a), c2: rgb(0xe0863a), c3: rgb(0xffe6b0), flow: 1.2, jag: 0.95, sparks: 1.2 },
  sera: { c1: rgb(0x7a4aa8), c2: rgb(0xffc4d4), c3: rgb(0xffffff), flow: 0.8, jag: 0.0, sparks: 0.9 },
  astra1: { c1: rgb(0x0e4f58), c2: rgb(0x9af0e0), c3: rgb(0xffffff), flow: 0.9, jag: 0.35, sparks: 0.2 },
  astra2: { c1: rgb(0x8a4a08), c2: rgb(0xffdc7a), c3: rgb(0xffffff), flow: 3.6, jag: 0.6, sparks: 1.2 },
};
/** Contour key -> the mastery form it belongs to (the equipped edge detail is stored per form). */
export const CONTOUR_FORM: Record<string, string> = {
  flare: 'flarebound',
  comet: 'cometheart',
  still: 'stillfire',
  ren: 'crimson_ascendant',
  sora: 'azure_sovereign',
  vex1: 'riftbound',
  vex2: 'voidheart_exile',
  ash: 'ashen_eclipse',
  sera: 'eventide_seraph',
  astra1: 'astral_dominion',
  astra2: 'singularity_empress',
};
let equippedDetails: Record<string, string> = {};
/** Set once per run from the save (form key -> reward id); a form with no entry keeps its canonical edge. */
export const setEdgeDetails = (d: Record<string, string | undefined>) => {
  equippedDetails = {};
  for (const [k, v] of Object.entries(d)) if (v && v === `aura_detail_${k}`) equippedDetails[k] = v;
};
let finishers = new Set<string>();
/** Earned finisher rewards (ids `finisher_<form>`), set once per run from the save. Cosmetic: a flourish on boss / elite kills, never damage, scoring or a lockout. */
export const setFinisherRewards = (owned: readonly string[]) => {
  finishers = new Set(owned.filter(id => id.startsWith('finisher_')));
};
export const finisherFor = (contourKey: string): string | null => {
  const f = CONTOUR_FORM[contourKey];
  return f && finishers.has(`finisher_${f}`) ? `finisher_${contourKey}` : null;
};
export const edgePalette = (key: string): Palette => {
  const f = CONTOUR_FORM[key];
  return f && equippedDetails[f] && AURA_DETAIL[key] ? AURA_DETAIL[key] : CONTOUR[key];
};

/** Palette key of the transformation a fighter is in (null = untransformed), shared by the stroke, the ground ring and the effects. */
export const formKey = (hero: string, form: number): string | null =>
  hero === 'kai'
    ? form === 1
      ? 'flare'
      : form === 2
        ? 'comet'
        : form === 3
          ? 'still'
          : null
    : hero === 'vex'
      ? form === 1
        ? 'vex1'
        : form === 2
          ? 'vex2'
          : null
      : hero === 'astra'
        ? form === 1
          ? 'astra1'
          : form >= 2
            ? 'astra2'
            : null
        : form >= 1
          ? hero === 'ren'
            ? form === 2
              ? 'ash'
              : 'ren'
            : form === 2
              ? 'sera'
              : 'sora'
          : null;
/** Ground ring / halo colour for each palette key (the mid colour of the form's contour). */
export const RING_TINT: Record<string, number> = {
  flare: 0xff9a2e,
  comet: 0xffd12a,
  still: 0xc9d6ee,
  ren: 0xff3a2a,
  ash: 0xc8793a,
  sera: 0xf0c4de,
  sora: 0x35c2ff,
  vex1: 0xa06af0,
  vex2: 0x8a929e,
  astra1: 0x7fe0d6,
  astra2: 0xffc94a,
  surge: 0x3ab4ff,
};

/** Transformation second skin for Ren, Sora, Vex and Astra (Kai's Form III keeps its incarnation veil): a translucent material hugging the live silhouette, revealed from the chest when the form takes hold.
 *  pfx = (wobble, twinkle density, mode, veil reach px) with mode 1 spiral arms, 2 rising noise wisps, 3 directional glints; pat = (x scale, y scale, speed, sharpness).
 *  k = strength; lk = pattern strength; body = tint inside the silhouette. */
export interface SkinMaterial {
  veil: number[];
  veil2: number[];
  seam: number[];
  pat: number[];
  pfx: number[];
  k: number;
  lk: number;
  body: number;
}
const skinOf = (
  veil: number,
  veil2: number,
  seam: number,
  pat: number[],
  pfx: number[],
  k: number,
  lk: number,
  body = 0.08,
): SkinMaterial => ({ veil: rgb(veil), veil2: rgb(veil2), seam: rgb(seam), pat, pfx, k, lk, body });
export const SKIN: Record<string, SkinMaterial> = {
  ren: skinOf(0xa8180a, 0xe0400c, 0xffb050, [0.14, 0.06, 1.8, 4], [0, 0.6, 2, 19], 0.85, 0.75), // Crimson Ascendant: heat haze with flame tongues licking upward
  ash: skinOf(0x2e2018, 0x5a2a10, 0xf09848, [0.09, 0.045, 0.8, 3], [0, 1.0, 2, 18], 0.85, 0.65, 0.1), // Ashen Eclipse: charred smoke mantle rising, a few ember flecks
  sora: skinOf(0x1450c0, 0x1a8ae0, 0xd8f6ff, [-0.05, 0.07, 0.3, 14], [1.5, 0.8, 3, 15], 0.8, 0.8), // Azure Sovereign: sapphire glass with crisp diagonal glints and star points
  sera: skinOf(0x8a5ac0, 0xe08ab8, 0xfff4fa, [0.03, 0.07, 0.22, 5], [2.0, 0.6, 3, 18], 0.8, 0.6), // Eventide Seraph: opal veil shifting lilac to rose, soft silk light
  vex1: skinOf(0x5a20b0, 0x2a0a60, 0xe0c4ff, [0.1, 0.04, 0.7, 16], [3.0, 0.4, 3, 15], 0.8, 0.8), // Riftbound: violet rift glass, jagged fracture glints
  vex2: skinOf(0x16181e, 0x34384a, 0xe8eef8, [0.11, 0.05, 1.0, 3], [0, 0.25, 2, 19], 0.95, 0.7, 0.12), // Voidheart Exile: dark smoke wisps rising off the body, rare silver glints
  astra1: skinOf(0x0e6a70, 0x148a88, 0xe0fff8, [0.9, 0.477, 0.35, 6], [0, 0.3, 1, 17], 0.8, 0.7), // Astral Dominion: teal gravity field, three slow spiral arms
  astra2: skinOf(0x5a3406, 0x7a4a0a, 0xffd878, [1.1, 0.636, 0.55, 6], [0, 0.4, 1, 19], 0.6, 0.6, 0.04), // Singularity Empress: dark-gold field, four spiral arms; restrained so her gilded sprite keeps its detail
};
