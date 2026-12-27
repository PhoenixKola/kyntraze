/** Takes back a sale that was the last thing done. Selling reveals nothing, so putting the seat and the shared pool back as they were is exact. */
import type { Match, SeatState } from './match';

export interface SaleUndo {
  seat: SeatState;
  pool: Match['pool'];
  round: number;
}
export const beforeSale = (m: Match, seat: number): SaleUndo => structuredClone({ seat: m.seats[seat], pool: m.pool, round: m.round });
export function undoSale(m: Match, u: SaleUndo): boolean {
  if (m.phase !== 'prep' || m.round !== u.round) return false;
  Object.assign(m.seats[u.seat.id], structuredClone(u.seat));
  Object.assign(m.pool, u.pool);
  return true;
}
