/** What the open table says about a unit: how many copies there are in all, how many you hold and how many stand on rival boards. Benches are not counted, because nobody can see them. */
import { budget, copies, type Match } from './match';

export interface Supply {
  total: number;
  mine: number;
  rivals: number;
  /** rival conductors who field it */ seats: number;
}
export function supplyOf(m: Match, seat: number, def: string): Supply {
  const out: Supply = { total: budget(def), mine: 0, rivals: 0, seats: 0 };
  for (const p of Object.values(m.seats[seat].pieces)) if (p.def === def) out.mine += copies(p.rank);
  for (const s of m.seats) {
    if (s.id === seat || s.eliminated) continue;
    const held = Object.values(s.board).reduce((t, u) => t + (s.pieces[u]?.def === def ? copies(s.pieces[u].rank) : 0), 0);
    out.rivals += held;
    if (held) out.seats++;
  }
  return out;
}
