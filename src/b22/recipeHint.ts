/** Which legendary recipe an offered card feeds, so the choice can be made without knowing the recipes by heart. */
import type { HeroId } from '../content/heroes';
import type { UpgradeId } from '../content/upgrades';
import { LEGENDARY_CAP, legendariesFor, recipeProgress, type LegendaryId } from './legendary';

export interface RecipeHint {
  name: string;
  /** cards held once this one is taken */ have: number;
  need: number;
}
export function recipeHint(
  hero: HeroId,
  id: UpgradeId,
  stacks: Readonly<Record<string, number>>,
  owned: readonly LegendaryId[],
  banished: readonly string[] = [],
): RecipeHint | null {
  if (owned.length >= LEGENDARY_CAP) return null;
  const hints = legendariesFor(hero)
    .filter(l => !owned.includes(l.id) && !banished.includes(`legend:${l.id}`))
    .filter(l => l.needs.some(n => n.id === id && (stacks[id] ?? 0) < n.stacks))
    .filter(l => !l.needs.some(n => banished.includes(n.id) && (stacks[n.id] ?? 0) < n.stacks))
    .map(l => {
      const p = recipeProgress(l, stacks);
      return { name: l.name, have: p.met + 1, need: p.total };
    });
  return hints.sort((a, b) => a.need - a.have - (b.need - b.have) || a.need - b.need)[0] ?? null;
}
