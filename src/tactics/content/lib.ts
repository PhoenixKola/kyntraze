/** Small builders shared by the Tactics content files. */
import type { AbilityDef, Consume, Element, FormDef, HitDef, Stats, TargetMode } from '../core/types';
import { RULES } from '../core/rules';

export const S = (atk: number, pow: number, def: number, spd: number, crit: number): Stats => ({ atk, pow, def, spd, crit });
export const A = (a: Partial<AbilityDef> & Pick<AbilityDef, 'id' | 'name' | 'kind' | 'owner' | 'icon' | 'text'>): AbilityDef => ({
  stat: 'atk',
  element: 'physical',
  cost: 0,
  delay: 1,
  cooldown: 0,
  target: 'single',
  hits: [],
  breakPower: 0,
  gain: {},
  tags: [],
  ...a,
});
export const H = (...c: number[]): HitDef[] => c.map(coef => ({ coef }));
/** adjacent mode: `primary` strikes on the chosen foe and `side` strikes on its neighbours, interleaved */
export function AH(primary: number[], side: number[]): HitDef[] {
  const out: HitDef[] = [];
  for (let i = 0; i < Math.max(primary.length, side.length); i++) {
    if (i < primary.length) out.push({ coef: primary[i], on: 'primary' });
    if (i < side.length) out.push({ coef: side[i], on: 'adjacent' });
  }
  return out;
}

type Kit = { element?: Element; stat?: 'atk' | 'pow' };
/** The four command shapes every kit uses. Attack: no cost, +15 Energy, +15 Drive. Techniques and signatures: +10 Drive once. */
export const basic = (
  owner: string,
  id: string,
  name: string,
  icon: string,
  text: string,
  hits: HitDef[],
  o: Partial<AbilityDef> & Kit = {},
): AbilityDef => A({ id, name, kind: 'attack', owner, icon, text, hits, breakPower: 7, gain: { energy: 15, drive: 15 }, ...o });
export const tech = (
  owner: string,
  id: string,
  name: string,
  icon: string,
  text: string,
  cost: number,
  delay: number,
  target: TargetMode,
  hits: HitDef[],
  o: Partial<AbilityDef> = {},
): AbilityDef => A({ id, name, kind: 'technique', owner, icon, text, cost, delay, target, hits, gain: { drive: 10 }, ...o });
export const sig = (
  owner: string,
  id: string,
  name: string,
  icon: string,
  text: string,
  cost: number,
  delay: number,
  target: TargetMode,
  hits: HitDef[],
  o: Partial<AbilityDef> = {},
): AbilityDef => A({ id, name, kind: 'signature', owner, icon, text, cost, delay, target, hits, cooldown: 2, gain: { drive: 10 }, ...o });
export const spend = (id: string, coef: number, o: Partial<Consume> = {}): Consume => ({ id, coef, ...o });

const BASE_CMDS = ['guard', 'charge', 'transform'],
  FORM_CMDS = ['guard', 'charge', 'revert', 'overdrive'];
export const baseForm = (abilities: string[]): FormDef => ({
  id: 0,
  name: 'Base',
  tier: 0,
  abilities: [...abilities, ...BASE_CMDS],
  dmg: 1,
  spd: 1,
  drain: 0,
  maxActs: 0,
  entry: 0,
  edge: 'No drain and full Drive gain',
  limit: 'No form passive or signature',
  unlock: 'Always available',
});
/** A transformation built on its tier's ceiling values; anything a form gives up or gains is stated in `o`. */
export function form(
  id: number,
  tier: 1 | 2 | 3,
  name: string,
  abilities: string[],
  o: Partial<FormDef> & Pick<FormDef, 'edge' | 'limit' | 'unlock'>,
): FormDef {
  const t = RULES.tiers[tier];
  return {
    id,
    name,
    tier,
    abilities: [...abilities, ...FORM_CMDS],
    dmg: t.dmg,
    spd: t.spd,
    drain: t.drain,
    maxActs: t.acts,
    entry: 100,
    ...o,
  };
}
