/** B68: where the body of a companion lives for a given growth stage. Stage I keeps its original keys and files (the approved art is never moved); Stage II / III are additional 4x4 sheets per hero form (frames 0-11 as Stage I, 12 greeting, 13 happy, 14 rest, 15 turn) and a spirit-armour pair used while the beast is fused during Overdrive. */
import type { BondStage } from './model';
export const FAM_EXTRA = { greet: 12, happy: 13, rest: 14, turn: 15 } as const;
export const bodyKey = (id: string, stage: BondStage, form: number) => (stage <= 1 ? `fam-body-${id}-f${form}` : `fam-body-${id}-s${stage}-f${form}`);
export const bodyUrl = (id: string, stage: BondStage, form: number) => (stage <= 1 ? `/art/fam/${id}_f${form}.webp` : `/art/fam/${id}_s${stage}_f${form}.webp`);
export const bodyManifest = (id: string, stage: BondStage) => (stage <= 1 ? id : `${id}_s${stage}`);
export const bodyRows = (stage: BondStage) => (stage <= 1 ? 3 : 4);
export const SPIRIT_KINDS = ['armor', 'wrap'] as const;
export const spiritKey = (id: string, stage: BondStage, kind: string) => `fam-spirit-${id}-s${stage}-${kind}`;
export const spiritUrl = (id: string, stage: BondStage, kind: string) => `/art/fam/spirit_${id}_s${stage}_${kind}.webp`;
