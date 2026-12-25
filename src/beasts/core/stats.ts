/** Stat scale, affinity wheel, level and XP curves. Pure. */
import type { Affinity, Creature, MoveAffinity, SpeciesDef, Stats } from './types';
import { SPECIES_BY_ID } from '../content/species';
export const LEVEL_CAP = 30;
/** Level scale: every stat is base x (0.9 + 0.1 x level), health base x (1 + 0.09 x level) + 6. */
export const statAt = (base: number, level: number) => Math.floor(base * (0.9 + 0.1 * level));
export const hpAt = (base: number, level: number) => Math.floor(base * (1 + 0.09 * level)) + 6;
export function statsFor(species: SpeciesDef, level: number): Stats {
  return {
    hp: hpAt(species.base.hp, level),
    pow: statAt(species.base.pow, level),
    grd: statAt(species.base.grd, level),
    spi: statAt(species.base.spi, level),
    spd: statAt(species.base.spd, level),
  };
}
export const maxHp = (c: Creature) => hpAt(SPECIES_BY_ID[c.species].base.hp, c.level);
/** The wheel: Flame > Verdant > Stone > Storm > Tide > Umbral > Flame. */
export const BEATS: Record<Affinity, Affinity> = {
  flame: 'verdant',
  verdant: 'stone',
  stone: 'storm',
  storm: 'tide',
  tide: 'umbral',
  umbral: 'flame',
};
export const ADV = 1.5,
  RES = 0.67;
export function affinityMul(atk: MoveAffinity, def: Affinity): number {
  if (atk === 'neutral') return 1;
  if (BEATS[atk] === def) return ADV;
  if (BEATS[def] === atk) return RES;
  return 1;
}
export function matchup(atk: MoveAffinity, def: Affinity): 'advantage' | 'resisted' | 'even' {
  const m = affinityMul(atk, def);
  return m > 1 ? 'advantage' : m < 1 ? 'resisted' : 'even';
}
/** XP to go from `level` to the next. Authored so the main route lands near level 22-26 at the finale and the cap needs the postgame. */
export const xpToNext = (level: number) => (level >= LEVEL_CAP ? Infinity : Math.floor(18 + 11 * level + 0.9 * level * level));
export const RESERVE_SHARE = 0.7;
/** Competitive normalisation: every species is rescaled to the same base total, keeping its shape, and fought at one level. */
export const DUEL_LEVEL = 25,
  DUEL_BUDGET = 370;
export function duelBase(species: SpeciesDef): Stats {
  const t = species.base.hp + species.base.pow + species.base.grd + species.base.spi + species.base.spd,
    k = DUEL_BUDGET / t;
  return {
    hp: Math.round(species.base.hp * k),
    pow: Math.round(species.base.pow * k),
    grd: Math.round(species.base.grd * k),
    spi: Math.round(species.base.spi * k),
    spd: Math.round(species.base.spd * k),
  };
}
