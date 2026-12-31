/** A hero's numbers from level and equipment: level growth is linear on the level 1 value, equipment adds capped percentages, and each stat is rounded exactly once. Perks never stack with themselves. */
import { HEROES } from '../content';
import { ITEMS, TEMPER_BARE_HP, TEMPER_MAX, TEMPER_STEP, type Bonus, type PerkId } from '../content/items';
import { NODE } from '../content/talents';
import type { Stats } from '../core/types';
import { GROWTH, LEVEL_CAP } from './levels';

export const CAPS: Required<Bonus> = { hp: 0.4, atk: 0.35, pow: 0.35, def: 0.4, spd: 0.12, crit: 0.15 };
export interface HeroNumbers {
  maxHp: number;
  stats: Stats;
  perks: PerkId[] /** what equipment adds after the caps, and talents on top */;
  bonus: Required<Bonus>;
}
/** an equipped piece: its id, or its id and how far it has been tempered */
export type Worn = string | { item: string; plus?: number };
export function heroNumbers(heroId: string, level: number, items: Worn[] = [], talents: readonly string[] = []): HeroNumbers {
  const d = HEROES[heroId],
    n = Math.max(1, Math.min(LEVEL_CAP, Math.floor(level))) - 1;
  const bonus: Required<Bonus> = { hp: 0, atk: 0, pow: 0, def: 0, spd: 0, crit: 0 };
  const entries = items
      .map(w =>
        typeof w === 'string' ? { def: ITEMS[w], plus: 0 } : { def: ITEMS[w.item], plus: Math.max(0, Math.min(TEMPER_MAX, w.plus ?? 0)) },
      )
      .filter(e => e.def),
    worn = entries.map(e => e.def);
  for (const { def, plus } of entries) {
    const keys = Object.keys(def.bonus) as (keyof Bonus)[];
    for (const k of keys) bonus[k] += def.bonus[k]! * (1 + TEMPER_STEP * plus);
    if (!keys.length) bonus.hp += TEMPER_BARE_HP * plus;
  }
  for (const k of Object.keys(bonus) as (keyof Bonus)[]) bonus[k] = Math.min(CAPS[k], bonus[k]);
  const learned = talents.map(id => NODE[id]).filter(t => t?.hero === heroId);
  for (const t of learned) for (const k of Object.keys(t.bonus ?? {}) as (keyof Bonus)[]) bonus[k] += t.bonus![k]!;
  const grow = (base: number, per: number, pct: number) => Math.round(base * (1 + per * n) * (1 + pct));
  return {
    maxHp: grow(d.maxHp, GROWTH.hp, bonus.hp),
    stats: {
      atk: grow(d.stats.atk, GROWTH.atk, bonus.atk),
      pow: grow(d.stats.pow, GROWTH.pow, bonus.pow),
      def: grow(d.stats.def, GROWTH.def, bonus.def),
      spd: grow(d.stats.spd, GROWTH.spd, bonus.spd),
      crit: Math.round((d.stats.crit + bonus.crit) * 1000) / 1000,
    },
    perks: [...new Set([...worn, ...learned].map(i => i.perk).filter((p): p is PerkId => !!p))],
    bonus,
  };
}
