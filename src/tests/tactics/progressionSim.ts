/** The profile a party would hold on reaching a contract at its recommended pace: every earlier contract cleared once with this party, resting between, wearing the best pieces it owns plus common gear bought from the earnings. No grinding, no repeats. */
import { CONTRACTS, type Difficulty } from '../../tactics/content/contracts';
import { ITEMS, SLOTS, SUPPLY_IDS } from '../../tactics/content/items';
import { createBattle } from '../../tactics/core/engine';
import {
  blankProfile,
  buy,
  claimVictory,
  contractOptions,
  contractSeed,
  equip,
  levelOf,
  numbersOf,
  rest,
  type Profile,
} from '../../tactics/progression/profile';

const worth = (id: string) => {
  const i = ITEMS[id];
  return (i.rarity === 'relic' ? 3 : i.rarity === 'rare' ? 2 : 1) * 10 + i.level;
};
function outfit(p: Profile, party: string[]): Profile {
  let next = p;
  const taken = new Set<number>();
  for (const hero of party)
    for (const slot of SLOTS) {
      const best = next.inventory
        .filter(o => ITEMS[o.item].slot === slot && !taken.has(o.uid) && ITEMS[o.item].level <= levelOf(next, hero))
        .sort((a, b) => worth(b.item) - worth(a.item))[0];
      if (best) {
        const r = equip(next, hero, best.uid);
        if (r.ok) {
          next = r.profile;
          taken.add(best.uid);
        }
      }
    }
  return next;
}
/** common pieces for empty slots and a stocked bag, from what the route has paid */
function shop(p: Profile, party: string[]): Profile {
  let next = p;
  for (const hero of party)
    for (const slot of SLOTS)
      if (next.heroes[hero].gear[slot] === null) {
        const options = Object.values(ITEMS)
          .filter(i => i.slot === slot && i.rarity === 'common' && i.level <= levelOf(next, hero))
          .sort((a, b) => b.level - a.level);
        for (const o of options) {
          const r = buy(next, o.id);
          if (r.ok) {
            next = outfit(r.profile, party);
            break;
          }
        }
      }
  for (const id of SUPPLY_IDS)
    while (next.supplies[id] < 2) {
      const r = buy(next, id);
      if (!r.ok) break;
      next = r.profile;
    }
  return next;
}
export function routeProfiles(party: string[]): Map<string, Profile> {
  let p = blankProfile();
  const out = new Map<string, Profile>();
  for (const c of CONTRACTS) {
    p = shop(outfit(rest(p), party), party);
    out.set(c.id, p);
    const o = contractOptions(p, c.id, party);
    if (!o.ok) throw new Error(`${c.id}: ${o.reason}`);
    const s = createBattle(c.id, contractSeed(p, c.id), o.options);
    s.outcome = 'won';
    s.items = { ...p.supplies };
    p = claimVictory(p, c.id, s).profile;
  }
  return out;
}
export function contractSetup(p: Profile, contract: string, party: string[], difficulty: Difficulty = 'normal') {
  const o = contractOptions({ ...p, difficulty }, contract, party);
  if (!o.ok) throw new Error(o.reason);
  return o.options;
}
export const summary = (p: Profile, party: string[]) => party.map(h => `${h} L${levelOf(p, h)} ${numbersOf(p, h).maxHp}hp`).join(', ');
