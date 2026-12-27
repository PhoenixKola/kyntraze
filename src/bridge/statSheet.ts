/** The fighter's present numbers for the pause screen, in the order they matter. `up` marks what this run has already improved. */
import { baseMods } from '../content/upgrades';
import { makeState, type GameState } from '../sim/GameState';

export interface StatLine {
  name: string;
  value: string;
  up: boolean;
}
type Read = (s: Pick<GameState, 'player' | 'mods'>) => number;
const pct = (n: number) => `${Math.round(n * 100)}%`;
const LINES: [name: string, read: Read, say: (n: number) => string, less?: true][] = [
  ['Basic damage', s => s.player.attackDamage, n => String(Math.round(n))],
  ['Attacks per second', s => 1 / s.player.attackPeriod, n => n.toFixed(2)],
  ['Attack range', s => s.player.attackRange, n => String(Math.round(n))],
  ['Foes per attack', s => s.player.targets, String],
  ['Q damage', s => s.player.qDamage, n => String(Math.round(n))],
  ['E damage', s => s.mods.beamDamage, pct],
  ['E cooldown', s => s.mods.beamCd, pct, true],
  ['R damage', s => s.mods.sphereDamage, pct],
  ['R cooldown', s => s.mods.sphereCd, pct, true],
  ['Damage taken', s => s.mods.armor, pct, true],
  ['Health per second', s => s.mods.regen, n => n.toFixed(1)],
  ['Move speed', s => s.player.speed, n => String(Math.round(n))],
  ['Dash cooldown', s => s.mods.dashCd, pct, true],
  ['Pickup range', s => s.player.pickupRadius, n => String(Math.round(n))],
  ['Experience', s => s.mods.xp, pct],
  ['Drive gain', s => s.mods.driveGain, pct],
];
export function statSheet(s: GameState): StatLine[] {
  const base = { player: makeState(1).player, mods: baseMods() };
  return LINES.map(([name, read, say, less]) => {
    const now = read(s),
      was = read(base);
    return { name, value: say(now), up: less ? now < was - 0.001 : now > was + 0.001 };
  });
}
