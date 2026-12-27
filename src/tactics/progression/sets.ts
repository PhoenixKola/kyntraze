/** Saved gear sets: up to three per hero, put on in one press. A piece that was sold since is left out, a piece another hero wears is taken from them. */
import { HERO_IDS } from '../content';
import { ITEMS, SLOTS, type Slot } from '../content/items';
import { SETS, levelOf, ownedOf, type Done, type GearSet, type Profile } from './profile';

export const setsOf = (p: Profile, hero: string): (GearSet | null)[] => Array.from({ length: SETS }, (_, i) => p.sets?.[hero]?.[i] ?? null);
const usable = (p: Profile, hero: string, slot: Slot, uid: number | null) => {
  const o = ownedOf(p, uid);
  return o && ITEMS[o.item].slot === slot && levelOf(p, hero) >= ITEMS[o.item].level ? uid : null;
};
/** what putting the set on would leave the hero wearing */
export const fitted = (p: Profile, hero: string, set: GearSet): GearSet =>
  Object.fromEntries(SLOTS.map(s => [s, usable(p, hero, s, set[s])])) as GearSet;
export const wearsSet = (p: Profile, hero: string, set: GearSet) => {
  const f = fitted(p, hero, set);
  return SLOTS.every(s => p.heroes[hero].gear[s] === f[s]);
};
export function saveSet(p: Profile, hero: string, at: number): Done {
  if (at < 0 || at >= SETS || !p.heroes[hero]) return { ok: false, reason: 'No such set' };
  const list = setsOf(p, hero);
  list[at] = { ...p.heroes[hero].gear };
  return { ok: true, profile: { ...p, sets: { ...p.sets, [hero]: list } } };
}
export function wearSet(p: Profile, hero: string, at: number): Done {
  const set = setsOf(p, hero)[at];
  if (!set) return { ok: false, reason: 'Nothing saved there' };
  const gear = fitted(p, hero, set),
    taken = new Set(SLOTS.map(s => gear[s])),
    heroes = { ...p.heroes };
  for (const h of HERO_IDS)
    heroes[h] = {
      ...heroes[h],
      gear:
        h === hero
          ? gear
          : (Object.fromEntries(
              SLOTS.map(s => [s, heroes[h].gear[s] !== null && taken.has(heroes[h].gear[s]) ? null : heroes[h].gear[s]]),
            ) as GearSet),
    };
  return { ok: true, profile: { ...p, heroes } };
}
