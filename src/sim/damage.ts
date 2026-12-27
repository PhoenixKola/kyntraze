/** The one way anything in a run deals damage. CombatSystem holds the rules and stands above every kit, boss and mode; those depend on this file only, so the import graph has no loops. */
import type { HitOpts } from './B22Hooks';
import type { Enemy, GameState } from './GameState';

export interface DamageRules {
  damageEnemy(state: GameState, enemy: Enemy, damage: number, opts?: HitOpts): boolean;
  damagePlayer(state: GameState, damage: number, src?: string, from?: { x: number; y: number }, owner?: number, by?: number): boolean;
}
let rules: DamageRules | null = null;
export const installDamageRules = (r: DamageRules) => {
  rules = r;
};
const current = (): DamageRules => {
  if (!rules) throw new Error('damage was dealt before CombatSystem was loaded');
  return rules;
};
export const damageEnemy: DamageRules['damageEnemy'] = (...hit) => current().damageEnemy(...hit);
export const damagePlayer: DamageRules['damagePlayer'] = (...hit) => current().damagePlayer(...hit);
