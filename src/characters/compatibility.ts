/** Frozen historical identifier maps. Aliases resolve only inside their own mode and entity type; a collision or an unknown value yields undefined, never "the closest form". */
import { characters } from './catalog';
type Legacy = Readonly<Record<string, string>>;
/** `<hero>_f<stage>` card ids (Legends virtual states) -> canonical form id */
const legendsForm: Record<string, string> = {},
  convergenceForm: Record<string, string> = {
    kai_base: 'kai.base',
    kai_flarebound: 'kai.flarebound',
    kai_cometheart: 'kai.cometheart',
    kai_stillfire: 'kai.stillfire',
    ren_base: 'ren.base',
    ren_ascendant: 'ren.ascendant',
    ren_eclipse: 'ren.eclipse',
    sora_base: 'sora.base',
    sora_sovereign: 'sora.sovereign',
    sora_seraph: 'sora.seraph',
    vex_base: 'vex.base',
    vex_riftbound: 'vex.riftbound',
    vex_exile: 'vex.exile',
    astra_base: 'astra.base',
    astra_dominion: 'astra.dominion',
    astra_empress: 'astra.empress',
  };
for (const c of characters.all) for (const f of c.forms) if (f.stage > 0) legendsForm[`${c.id}_f${f.stage}`] = f.id;
/** Rush and Tactics store the numeric stage; Nexus appearances store it too */
export const LEGACY = Object.freeze({
  legends: Object.freeze(legendsForm) as Legacy,
  convergence: Object.freeze(convergenceForm) as Legacy,
});
export const formFromLegendsCard = (card: string) =>
  Object.prototype.hasOwnProperty.call(LEGACY.legends, card) ? LEGACY.legends[card] : undefined;
export const formFromConvergenceId = (id: string) =>
  Object.prototype.hasOwnProperty.call(LEGACY.convergence, id) ? LEGACY.convergence[id] : undefined;
/** numeric stage -> canonical form id for this hero, or undefined (never clamped) */
export const formFromStage = (hero: string, stage: unknown) =>
  typeof stage === 'number' && Number.isInteger(stage) ? characters.formAtStage(hero, stage)?.id : undefined;
