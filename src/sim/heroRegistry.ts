/** The combat kit a hero brings along; a new hero registers one here instead of adding branches elsewhere. */
import type { GameState, HeroCast } from './GameState';
import { hasLegacyRushKit } from './heroProgress';

/** Combat handlers of a hero authored after B64: the automatic attack and the three ability slots. The shipped Ren / Sora / Vex kits stay in the tables below; any other hero must register here and an unregistered one fails loudly (it is never given Sora's kit). Each handler reads and writes its own cooldowns through the usual `GameState` fields. */
export interface HeroCombat {
  auto(s: GameState): void;
  q(s: GameState): boolean;
  e(s: GameState): boolean;
  r(s: GameState): boolean;
  tick?(s: GameState, dt: number): void;
  /** movement multiplier while `c` is active (0 = rooted); default 1 */ moveScale?(s: GameState, c: HeroCast): number;
  /** dash / form reveal ends the act now: clean up the act's own state; default just clears the act with a cancel event */ cancel?(
    s: GameState,
    c: HeroCast,
  ): void;
  /** may a hit interrupt this act right now? default no (committed) */ interrupt?(s: GameState, c: HeroCast): boolean;
  /** hard reset (form reveal, retry, stage change): drop every object this hero keeps in `hx` */ clear?(s: GameState): void;
  /** the V signature key went down (press edge only); the hero decides whether it can fire */ sig?(s: GameState): void;
}
export const COMBAT = new Map<string, HeroCombat>();
export function registerHeroCombat(hero: string, c: HeroCombat) {
  if (hasLegacyRushKit(hero) || COMBAT.has(hero)) throw new Error(`hero combat for "${hero}" is already registered`);
  for (const k of ['auto', 'q', 'e', 'r'] as const)
    if (typeof c[k] !== 'function') throw new Error(`hero combat for "${hero}" is missing "${k}"`);
  COMBAT.set(hero, c);
}
export const hasHeroCombat = (hero: string) => hasLegacyRushKit(hero) || COMBAT.has(hero);
export const combatOf = (hero: string): HeroCombat | null => {
  if (hasLegacyRushKit(hero)) return null;
  const c = COMBAT.get(hero);
  if (!c) throw new Error(`Rush: no hero combat registered for "${hero}"`);
  return c;
};
