/** B68: the small read side the game scenes use. The player's chosen body and Bond Art come from the local bond profile; nothing here writes progress. */
import { bondOfHero, type BondStage } from './model';
import { effectiveArt, effectiveLook, loadBond } from './profile';
/** the body to show for a hero's companion (1 when the hero has no growth content or the profile is blank) */
export const lookOf = (hero: string): BondStage => {
  try {
    const d = bondOfHero(hero);
    return d ? effectiveLook(loadBond(), d.companion) : 1;
  } catch {
    return 1;
  }
};
/** the Bond Art id to carry into a run for this hero (null = the original assist) */
export const artFor = (hero: string): string | null => {
  try {
    const d = bondOfHero(hero);
    return d ? effectiveArt(loadBond(), d.companion) : null;
  } catch {
    return null;
  }
};
