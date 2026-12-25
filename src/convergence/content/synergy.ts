/** Traits: four origins (2/4/6) and six roles (2/4). Only fielded, distinct unit definitions count: never the bench, duplicates, summons or the opponent. A trait buffs the units that carry it, so a mixed team and a deep team really are different choices. Doctrines may add a virtual member. */
import { UNIT, type Origin, type Role } from './units';
import type { Mods } from './mods';

export type TraitId = Origin | Role;
export interface TraitTier {
  at: number;
  mods: Partial<Mods>;
  text: string;
}
export interface Trait {
  id: TraitId;
  kind: 'origin' | 'role';
  blurb: string /** who receives the effect */;
  scope: 'holders' | 'team';
  tiers: readonly TraitTier[];
}
const T = (at: number, mods: Partial<Mods>, text: string): TraitTier => ({ at, mods, text });
export const TRAITS: readonly Trait[] = [
  {
    id: 'Gloam',
    kind: 'origin',
    scope: 'holders',
    blurb: 'Dusk Veil: shadows close ranks around those who stand together.',
    tiers: [
      T(2, { adjDR: 6 }, 'Gloam units take 6% less damage while an ally stands beside them.'),
      T(4, { adjDR: 10 }, 'Gloam units take 10% less damage while an ally stands beside them.'),
      T(6, { adjDR: 14, shieldStart: 8 }, 'Gloam units take 14% less damage beside an ally and open with a shield of 8% max HP.'),
    ],
  },
  {
    id: 'Ashen',
    kind: 'origin',
    scope: 'holders',
    blurb: 'Ember Rite: the fight begins already burning.',
    tiers: [
      T(2, { energyStart: 15 }, 'Ashen units start the fight with 15 extra energy.'),
      T(4, { energyStart: 25 }, 'Ashen units start the fight with 25 extra energy.'),
      T(6, { energyStart: 35, apPct: 15 }, 'Ashen units start with 35 extra energy and cast 15% harder.'),
    ],
  },
  {
    id: 'Aetherfall',
    kind: 'origin',
    scope: 'holders',
    blurb: 'Skyward Accord: the sky answers before the first blow lands.',
    tiers: [
      T(2, { shieldStart: 8 }, 'Aetherfall units open with a shield of 8% max HP.'),
      T(4, { shieldStart: 14 }, 'Aetherfall units open with a shield of 14% max HP.'),
      T(6, { shieldStart: 20, energyHit: 3 }, 'Aetherfall units open with a shield of 20% max HP and gain 3 extra energy per hit.'),
    ],
  },
  {
    id: 'Paradox',
    kind: 'origin',
    scope: 'holders',
    blurb: 'Rift Mark: the first foe a Paradox unit strikes is marked for the whole team.',
    tiers: [
      T(2, { markPct: 8 }, 'Marked foes (up to two) take 8% more damage from your whole team.'),
      T(4, { markPct: 12 }, 'Marked foes (up to two) take 12% more damage from your whole team.'),
      T(6, { markPct: 16, lowPct: 10 }, 'Marked foes take 16% more damage, and Paradox units deal 10% more to foes under half health.'),
    ],
  },
  {
    id: 'Vanguard',
    kind: 'role',
    scope: 'holders',
    blurb: 'Plate and nerve: the front holds.',
    tiers: [
      T(2, { armor: 20, resist: 20 }, 'Vanguards gain 20 armor and resistance.'),
      T(4, { armor: 45, resist: 45 }, 'Vanguards gain 45 armor and resistance.'),
    ],
  },
  {
    id: 'Duelist',
    kind: 'role',
    scope: 'holders',
    blurb: 'Tempo: the next strike lands before the foe is ready.',
    tiers: [
      T(2, { recoverPct: 12 }, 'Duelists recover 12% faster after every action.'),
      T(4, { recoverPct: 25 }, 'Duelists recover 25% faster after every action.'),
    ],
  },
  {
    id: 'Arcanist',
    kind: 'role',
    scope: 'holders',
    blurb: 'Cast economy: every blow feeds the next spell.',
    tiers: [
      T(2, { energyHit: 5 }, 'Arcanists gain 5 extra energy per hit dealt.'),
      T(4, { energyHit: 10 }, 'Arcanists gain 10 extra energy per hit dealt.'),
    ],
  },
  {
    id: 'Marksman',
    kind: 'role',
    scope: 'holders',
    blurb: 'Distance is a weapon.',
    tiers: [
      T(2, { farPct: 20 }, 'Marksmen deal 20% more damage to foes three or more cells away.'),
      T(4, { farPct: 40 }, 'Marksmen deal 40% more damage to foes three or more cells away.'),
    ],
  },
  {
    id: 'Warden',
    kind: 'role',
    scope: 'holders',
    blurb: 'An oath is a wall you can stand behind.',
    tiers: [
      T(2, { shieldStart: 14 }, 'Wardens open the fight with a shield of 14% max HP.'),
      T(4, { shieldStart: 26 }, 'Wardens open the fight with a shield of 26% max HP.'),
    ],
  },
  {
    id: 'Weaver',
    kind: 'role',
    scope: 'holders',
    blurb: 'Threads that mend and quicken.',
    tiers: [
      T(2, { support: 20 }, 'Weavers heal, shield and energise 20% more.'),
      T(4, { support: 40 }, 'Weavers heal, shield and energise 40% more.'),
    ],
  },
];
export const TRAIT = Object.fromEntries(TRAITS.map(t => [t.id, t])) as Record<TraitId, Trait>;
export const traitsOf = (def: string): TraitId[] => {
  const u = UNIT[def];
  return [u.origin, u.role];
};

export interface TraitState {
  id: TraitId;
  count: number /** index into tiers, -1 when below the first breakpoint */;
  tier: number;
  next: number | null;
  members: string[];
}
/** counts the distinct fielded definitions per trait; `virtual` adds a free member (doctrines) */
export function activeTraits(defs: readonly string[], virtual: Partial<Record<TraitId, number>> = {}): TraitState[] {
  const set = [...new Set(defs)],
    out: TraitState[] = [];
  for (const t of TRAITS) {
    const members = set.filter(d => traitsOf(d).includes(t.id)),
      count = members.length + (virtual[t.id] ?? 0);
    if (count === 0) continue;
    let tier = -1;
    t.tiers.forEach((x, i) => {
      if (count >= x.at) tier = i;
    });
    out.push({ id: t.id, count, tier, next: t.tiers.find(x => x.at > count)?.at ?? null, members });
  }
  return out.sort((a, b) => (b.tier >= 0 ? 1 : 0) - (a.tier >= 0 ? 1 : 0) || b.count - a.count || (a.id < b.id ? -1 : 1));
}
