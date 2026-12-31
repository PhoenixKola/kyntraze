import type { BattleState, Command, Ev } from '../../core/battle';
import { GUARDIAN_IDS } from '../../content/guardians';
import { SPECIES_BY_ID } from '../../content/species';

export const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
export const SELF_SIGS = new Set(['veilmist']),
  GROUND_SIGS = new Set(['fault_line']);
/** a guardian fight is introduced by its guardian, even while lesser creatures are sent out first */
export const aceOf = (s: BattleState, title: string) =>
  s.sides[1].fighters.find(f => GUARDIAN_IDS.has(f.species) && SPECIES_BY_ID[f.species].name === title)?.species ?? null;
export interface BattleNet {
  sendCmd(turn: number, cmd: Command[]): void;
  sendReplace(turn: number, idx: number): void;
  next(): Promise<{ state: BattleState; events: Ev[] }>;
  deadline: number | null;
  link?: string;
}
