/** The duel screen always draws "you" as seat 0. A player in seat 1 therefore sees a mirrored copy of everything the server sends: seats swapped, every side-valued field flipped. Pure and reversible; nothing here changes what is true. */
import type { GameEvent, Snap, View } from '../core/types';

const SIDE_KEYS = new Set(['side', 'owner', 'priority', 'token', 'first', 'winner', 'you', 'initiator']);
function flip<T>(v: T, key = ''): T {
  if (Array.isArray(v)) {
    const out = v.map(x => flip(x, key));
    return (key === 'players' && out.length === 2 ? out.reverse() : out) as unknown as T;
  }
  if (v && typeof v === 'object') {
    const o: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v as Record<string, unknown>)) o[k] = flip(x, k);
    return o as T;
  }
  if (SIDE_KEYS.has(key) && (v === 0 || v === 1)) return (1 - (v as number)) as unknown as T;
  return v;
}
/** Seat 0 sees the server's data as it is; seat 1 sees it mirrored. */
export const seen = <T extends View | Snap | GameEvent | GameEvent[]>(seat: 0 | 1, x: T): T => (seat === 0 ? x : flip(x));
import type { ClockInfo } from './protocol';
/** The clock names seats; seen from seat 1 they swap too. */
export const seenClock = (seat: 0 | 1, c: ClockInfo): ClockInfo =>
  seat === 0 ? c : { ...c, seats: c.seats.map(s => (1 - s) as 0 | 1), strikes: [c.strikes[1], c.strikes[0]] };
