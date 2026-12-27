/** Looking after the whole roster at once: what it takes to heal the team from the bag, and the order storage is shown in. */
import { ITEM } from '../content/items';
import { SPECIES_BY_ID } from '../content/species';
import { addBond, type Journal } from './progress';
import { maxHp } from './stats';
import type { Creature } from './types';

type Dose = 'tonic' | 'draught' | 'seed';
export interface HealPlan {
  uses: { uid: string; item: Dose }[];
  count: Record<Dose, number>;
}
const amount = (c: Creature, item: Dose) => Math.floor((maxHp(c) * (ITEM[item].amount ?? 0)) / 100);
/** The bag items that mend the team, smallest that is enough first. Creatures missing less than a tenth are left alone, so nothing is spent on a scratch. */
export function healPlan(j: Journal): HealPlan {
  const left: Record<Dose, number> = { tonic: j.items.tonic ?? 0, draught: j.items.draught ?? 0, seed: j.items.seed ?? 0 },
    uses: HealPlan['uses'] = [];
  for (const c of j.team) {
    const top = maxHp(c);
    let hp = c.hp;
    const use = (item: Dose) => {
      left[item]--;
      uses.push({ uid: c.uid, item });
      hp = Math.min(top, hp + amount(c, item));
    };
    if (hp <= 0) {
      if (left.seed < 1) continue;
      use('seed');
    }
    while (top - hp > top * 0.1 && left.tonic + left.draught > 0) {
      const enough = left.tonic > 0 && amount(c, 'tonic') >= top - hp;
      use(enough || left.draught < 1 ? 'tonic' : 'draught');
    }
  }
  const of = (k: Dose) => uses.filter(u => u.item === k).length;
  return { uses, count: { tonic: of('tonic'), draught: of('draught'), seed: of('seed') } };
}
export function healTeam(j: Journal): void {
  for (const { uid, item } of healPlan(j).uses) {
    const c = j.team.find(x => x.uid === uid)!,
      left = (j.items[item] ?? 0) - 1;
    if (left > 0) j.items[item] = left;
    else delete j.items[item];
    c.hp = Math.min(maxHp(c), Math.max(0, c.hp) + amount(c, item));
    if (item !== 'seed') addBond(c, 1);
  }
}

export type StorageOrder = 'new' | 'level' | 'bond' | 'name';
const shown = (c: Creature) => c.nick || SPECIES_BY_ID[c.species].name;
/** Storage as the player asked to see it. Creatures join at the end, so the newest come first by reversing. */
export function sortStorage(list: readonly Creature[], order: StorageOrder, find: string): Creature[] {
  const q = find.trim().toLowerCase(),
    out = list.filter(c => !q || c.nick.toLowerCase().includes(q) || SPECIES_BY_ID[c.species].name.toLowerCase().includes(q)).reverse();
  if (order === 'level') out.sort((a, b) => b.level - a.level);
  else if (order === 'bond') out.sort((a, b) => b.bond - a.bond);
  else if (order === 'name') out.sort((a, b) => shown(a).localeCompare(shown(b)));
  return out;
}
