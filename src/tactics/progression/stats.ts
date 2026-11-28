/** A hero's numbers from level and equipment: level growth is linear on the level 1 value, equipment adds capped percentages, and each stat is rounded exactly once. Perks never stack with themselves. */
import { HEROES } from '../content';
import { ITEMS, type Bonus, type PerkId } from '../content/items';
import type { Stats } from '../core/types';
import { GROWTH, LEVEL_CAP } from './levels';

export const CAPS: Required<Bonus> = { hp: 0.4, atk: 0.35, pow: 0.35, def: 0.4, spd: 0.12, crit: 0.15 };
export interface HeroNumbers { maxHp: number; stats: Stats; perks: PerkId[]; /** what equipment adds, after the caps */ bonus: Required<Bonus> }
export function heroNumbers(heroId: string, level: number, items: string[] = []): HeroNumbers {
  const d = HEROES[heroId], n = Math.max(1, Math.min(LEVEL_CAP, Math.floor(level))) - 1;
  const bonus: Required<Bonus> = { hp: 0, atk: 0, pow: 0, def: 0, spd: 0, crit: 0 };
  const worn = items.map(id => ITEMS[id]).filter(Boolean);
  for (const i of worn) for (const k of Object.keys(i.bonus) as (keyof Bonus)[]) bonus[k] += i.bonus[k]!;
  for (const k of Object.keys(bonus) as (keyof Bonus)[]) bonus[k] = Math.min(CAPS[k], bonus[k]);
  const grow = (base: number, per: number, pct: number) => Math.round(base * (1 + per * n) * (1 + pct));
  return {
    maxHp: grow(d.maxHp, GROWTH.hp, bonus.hp),
    stats: { atk: grow(d.stats.atk, GROWTH.atk, bonus.atk), pow: grow(d.stats.pow, GROWTH.pow, bonus.pow), def: grow(d.stats.def, GROWTH.def, bonus.def), spd: grow(d.stats.spd, GROWTH.spd, bonus.spd), crit: Math.round((d.stats.crit + bonus.crit) * 1000) / 1000 },
    perks: [...new Set(worn.map(i => i.perk).filter((p): p is PerkId => !!p))], bonus,
  };
}
