/** The transformations every game shares: who, which stage, how high it ranks, its colours and its painted art. Pure data, no Phaser and no React. */
export const FORM_IDS = ['kai1', 'kai2', 'kai3', 'ren1', 'ren2', 'sora1', 'sora2', 'vex1', 'vex2', 'astra1', 'astra2'] as const;
export type FormId = (typeof FORM_IDS)[number];
export interface FormDef {
  hero: string;
  who: string;
  stage: number;
  name: readonly string[];
  line: string;
  /** 1 to 3: a higher form is bigger in every beat */ tier: 1 | 2 | 3;
  main: string;
  hot: string;
  deep: string;
  /** where the eyes are in the hero painting (0..1), so a cropped band can centre on the face */ eyes: readonly [number, number];
  /** art-pixel folder of the form's older effect set */ fx: string;
}
const f = (
  hero: string,
  who: string,
  stage: number,
  tier: 1 | 2 | 3,
  name: string,
  line: string,
  main: string,
  hot: string,
  deep: string,
  ex: number,
  ey: number,
): FormDef => ({ hero, who, stage, tier, name: name.split(' '), line, main, hot, deep, eyes: [ex, ey], fx: `${hero}-f${stage}` });
export const FORMS: Record<FormId, FormDef> = {
  kai1: f('kai', 'Kai', 1, 1, 'Flarebound', 'The sun answers', '#ff8a24', '#ffe2a0', '#3a0d02', 0.53, 0.25),
  kai2: f('kai', 'Kai', 2, 2, 'Cometheart', 'Faster than the falling sky', '#ffc526', '#fff6c4', '#2c1a02', 0.71, 0.32),
  kai3: f('kai', 'Kai', 3, 3, 'Stillfire Apex', 'Everything stops', '#c4d4f6', '#ffffff', '#0c1226', 0.64, 0.24),
  ren1: f('ren', 'Ren', 1, 1, 'Crimson Ascendant', 'The beast is off the chain', '#ff3626', '#ffc070', '#2c0206', 0.685, 0.375),
  ren2: f('ren', 'Ren', 2, 2, 'Ashen Eclipse', 'Nine tails, no daylight', '#e8823a', '#f6e6cc', '#140c09', 0.55, 0.17),
  sora1: f('sora', 'Sora', 1, 1, 'Azure Sovereign', 'Kneel before the blades', '#2fb4ff', '#e2faff', '#04143c', 0.66, 0.185),
  sora2: f('sora', 'Sora', 2, 2, 'Eventide Seraph', 'The last light has wings', '#f2a6d8', '#fff2dc', '#2a1240', 0.565, 0.205),
  vex1: f('vex', 'Vex', 1, 1, 'Riftbound', 'Something reaches back', '#a45cff', '#ecd6ff', '#160434', 0.655, 0.29),
  vex2: f('vex', 'Vex', 2, 2, 'Voidheart Exile', 'Nothing left to lose', '#d4dcea', '#ffffff', '#07080c', 0.7, 0.16),
  astra1: f('astra', 'Astra', 1, 1, 'Astral Dominion', 'The stars keep her time', '#7fe4d8', '#fff0c4', '#062a30', 0.63, 0.255),
  astra2: f('astra', 'Astra', 2, 3, 'Singularity Empress', 'Even light bows', '#ffc440', '#fff8dc', '#241402', 0.58, 0.24),
};
export const formIdOf = (hero: string, stage: number): FormId | null => {
  const k = `${hero}${stage}`;
  return stage > 0 && k in FORMS ? (k as FormId) : null;
};
export const formsOf = (hero: string): FormId[] => FORM_IDS.filter(k => FORMS[k].hero === hero);
/** the fusion of a hero's highest form with its companion: painted like a form, but not one a run can reach on its own */
export const FUSION_IDS = ['kaiod', 'renod', 'soraod', 'vexod', 'astraod'] as const;
export type FusionId = (typeof FUSION_IDS)[number];
export type PaintedId = FormId | FusionId;
export const PAINTED: Record<PaintedId, FormDef> = {
  ...FORMS,
  kaiod: f('kai', 'Kai', 0, 3, 'Solar Overdrive', 'Sun and dragon, one heart', '#ffc23a', '#fff8d8', '#2a1602', 0.575, 0.235),
  renod: f('ren', 'Ren', 0, 3, 'Eclipse Overdrive', 'The fox looks out', '#ff4a1e', '#ffd0a0', '#240402', 0.71, 0.2),
  soraod: f('sora', 'Sora', 0, 3, 'Eventide Overdrive', 'The phoenix takes the sky', '#d79cff', '#fdf0ff', '#1c0c3c', 0.555, 0.17),
  vexod: f('vex', 'Vex', 0, 3, 'Void Overdrive', 'The dark has hands', '#9a5cff', '#ecdcff', '#0c0324', 0.64, 0.15),
  astraod: f('astra', 'Astra', 0, 3, 'Infinite Horizon', 'Nothing falls outside', '#ffcf5a', '#fff8dc', '#0a1a20', 0.59, 0.225),
};
export const fusionIdOf = (hero: string): FusionId | null => {
  const k = `${hero}od`;
  return k in PAINTED ? (k as FusionId) : null;
};
export const formArtUrl = (id: PaintedId, part: 'hero' | 'back' | 'mark') => `/art/forms/${id}-${part}.webp`;
export const hex = (c: string) => parseInt(c.slice(1), 16);

/** The reveal on the sim's own frozen clock: the world gathers, the painting owns the screen, and the hero lands on the last of the two sim beats. */
export interface RevealClock {
  t: number;
  breakAt: number;
  commitAt: number;
  first: boolean;
}
export const landAt = (c: Pick<RevealClock, 'breakAt' | 'commitAt'>) => Math.max(c.breakAt, c.commitAt);
const PAINT_FIRST = [0, 1.05, 1.2, 1.4],
  PAINT_AGAIN = 0.52;
export type RevealBeat = 'gather' | 'paint' | 'land';
export function revealBeat(c: RevealClock, tier: 1 | 2 | 3): RevealBeat {
  const a = landAt(c);
  return c.t >= a ? 'land' : c.t >= a - (c.first ? PAINT_FIRST[tier] : PAINT_AGAIN) ? 'paint' : 'gather';
}
/** 0..1 while the world gathers for the reveal */
export const gatherOf = (c: RevealClock, tier: 1 | 2 | 3) =>
  Math.min(1, c.t / Math.max(0.1, landAt(c) - (c.first ? PAINT_FIRST[tier] : PAINT_AGAIN)));
/** Below this much Drive a form visibly burns out. */
export const BURN_AT = 20;
export const burnOf = (drive: number) => Math.max(0, Math.min(1, 1 - drive / BURN_AT));
