/** The short words the card files are written in. */
import type { TargetSpec, Who, Effect, Mark, HeroId, When, CardDef, Allegiance } from '../core/types';
import { BASE } from './champions';

export const ally = (label = 'an ally', o: Partial<TargetSpec> = {}): TargetSpec => ({ side: 'ally', label, ...o });
export const foe = (label = 'an enemy unit', o: Partial<TargetSpec> = {}): TargetSpec => ({ side: 'enemy', label, ...o });
export const fighter = (): TargetSpec => foe('an attacking or blocking enemy', { combatant: true });
export const hurt = (who: Who, amount: number): Effect => ({ op: 'damage', who, amount });
export const mark = (who: Who, m: Mark, n = 1): Effect => ({ op: 'mark', who, mark: m, n });
export const buff = (who: Who, atk: number, hp = 0): Effect => ({
  op: 'buff',
  who,
  ...(atk ? { atk } : {}),
  ...(hp ? { hp } : {}),
  until: 'round',
});
export const gain = (who: Who, keyword: 'barrier' | 'ward' | 'breach'): Effect => ({ op: 'keyword', who, keyword, until: 'round' });
export const guard = (who: Who, amount: number): Effect => ({ op: 'guard', who, amount });
export const heal = (who: Who, amount: number): Effect => ({ op: 'heal', who, amount });
export const draw = (amount: number): Effect => ({ op: 'draw', amount });
export const boost = (at: number, text: string, ...effects: Effect[]) => ({ at, text, effects });
/** a pair Technique: the printed effect always works; the rest needs both champions on the table */
export const pair = (partner: HeroId, text: string, ...effects: Effect[]) => ({ at: 0, with: partner, text, effects });
export const on = (when: When, ...effects: Effect[]) => ({ when, effects });
export type Draft = Omit<CardDef, 'allegiance' | 'rarity'> & { rarity?: CardDef['rarity'] };
export const set = (allegiance: Allegiance, list: Draft[]): CardDef[] =>
  list.map(c => ({
    ...c,
    allegiance,
    rarity: c.rarity ?? (c.kind === 'champion' ? 'champion' : c.cost >= 5 || c.boost?.with ? 'epic' : c.cost >= 3 ? 'rare' : 'common'),
  }));
export const foeActor = (art: string, o: { ranged?: boolean; big?: boolean; own?: boolean } = {}) => ({ kind: 'foe' as const, art, ...o });
export const champion = (hero: HeroId) => ({
  kind: 'champion' as const,
  hero,
  stage: 0,
  actor: { kind: 'hero' as const, hero },
  triggers: BASE[hero].triggers,
  goals: BASE[hero].goals,
});
export const familiar = (hero: HeroId, art: 'dragon' | 'fox' | 'phoenix' | 'guardian' | 'orvath', ranged = false) => ({
  kind: 'familiar' as const,
  hero,
  actor: { kind: 'familiar' as const, art, ranged },
});
