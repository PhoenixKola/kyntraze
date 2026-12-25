/** How many ordinary enemies may be mid-attack (wind-up or strike) at once. The pressure a crowd puts on the player stays readable: the rest circle just outside reach until a slot frees. Bosses, rivals and their parts are never counted or held back. */
import type { GameState } from './GameState';
import { isBoss } from '../content/enemies';
import { pressureTime } from './stageClock';

export const ATTACK_SLOTS = { base: 4, every: 180, max: 8, endlessMax: 12, boss: 4, party: 1.5 } as const;

export function attackSlots(s: GameState): number {
  const A = ATTACK_SLOTS,
    boss = s.enemies.some(e => e.hp > 0 && !e.part && isBoss(e.kind));
  const n = boss ? A.boss : Math.min(s.b22.endless ? A.endlessMax : A.max, A.base + Math.floor(Math.max(0, pressureTime(s)) / A.every));
  return s.party || s.b22.party ? Math.round(n * A.party) : n;
}
export function attackersNow(s: GameState): number {
  let n = 0;
  for (const e of s.enemies)
    if (e.hp > 0 && !e.part && (e.mode === 'windup' || e.mode === 'strike' || e.mode === 'blink') && !isBoss(e.kind)) n++;
  return n;
}
export const attackSlotFree = (s: GameState): boolean => attackersNow(s) < attackSlots(s);
