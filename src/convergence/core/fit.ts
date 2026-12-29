/** Which unit gets the most out of a relic. The bots and the player's hint share this one judgement. */
import { UNIT } from '../content/units';
import { RELIC, relicFits, SLOTS_PER_UNIT } from '../content/relics';
import { canEquip, type Match, type Piece } from './match';

/** how well a relic's family suits what a unit does */
export function roleFit(relic: string, def: string): number {
  const f = RELIC[relic].family,
    role = UNIT[def].role;
  if (f === 'guard' || f === 'sustain') return role === 'Warden' || role === 'Vanguard' ? 8 : 0;
  if (f === 'support') return role === 'Weaver' || role === 'Warden' ? 8 : -2;
  if (f === 'casting') return role === 'Arcanist' || role === 'Weaver' ? 8 : 0;
  return role === 'Duelist' || role === 'Marksman' ? 6 : 0;
}
export const wearValue = (p: Piece, relic: string | null) =>
  -p.gear.length * 6 + UNIT[p.def].tier * 2 + p.rank * 3 + (relic ? roleFit(relic, p.def) : 0);
/** the same judgement for a relic that is only on offer */
export function wouldSuit(m: Match, seat: number, relic: string, n = 3): Piece[] {
  const s = m.seats[seat],
    on = new Set(Object.values(s.board)),
    r = RELIC[relic],
    v = (p: Piece) => wearValue(p, relic) + (on.has(p.uid) ? 20 : 0);
  return Object.values(s.pieces)
    .filter(p => {
      const worn = p.gear.map(g => RELIC[m.relics[g]]);
      return (
        roleFit(relic, p.def) > 0 &&
        relicFits(r, UNIT[p.def]).ok &&
        worn.length < SLOTS_PER_UNIT &&
        !worn.some(w => w.id === relic || (!!r.exclusive && w.exclusive === r.exclusive))
      );
    })
    .sort((a, b) => v(b) - v(a) || a.uid - b.uid)
    .slice(0, n);
}
/** the owned units that suit a relic, best first; units on the board come before the bench */
export function bestWearers(m: Match, seat: number, inst: number, n = 3): Piece[] {
  const s = m.seats[seat],
    on = new Set(Object.values(s.board)),
    relic = m.relics[inst];
  const v = (p: Piece) => wearValue(p, relic) + (on.has(p.uid) ? 20 : 0);
  return Object.values(s.pieces)
    .filter(p => roleFit(relic, p.def) > 0 && canEquip(m, seat, inst, p.uid).ok)
    .sort((a, b) => v(b) - v(a) || a.uid - b.uid)
    .slice(0, n);
}
