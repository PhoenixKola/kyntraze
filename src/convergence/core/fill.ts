/** Sends the strongest benched units onto the free places of a board, each to the row its role wants. Units already on the board stay where they are. */
import { UNIT } from '../content/units';
import { CENTRE_FIRST, FRONT } from './ai';
import { cellId } from './hex';
import { canPlace, cap, fielded, place, type Match } from './match';

const strength = (p: { def: string; rank: number; gear: unknown[] }) => p.rank * 12 + UNIT[p.def].tier * 5 + p.gear.length * 4;
/** how many units the plan would send, without working it out */
export function openPlaces(m: Match, seat: number): number {
  const s = m.seats[seat],
    on = new Set(Object.values(s.board).map(u => s.pieces[u].def)),
    ready = new Set(s.bench.flatMap(u => (u === null || on.has(s.pieces[u].def) ? [] : [s.pieces[u].def])));
  return Math.max(0, Math.min(cap(s) - fielded(s), ready.size));
}
export function fillPlan(m: Match, seat: number): { uid: number; cell: number }[] {
  const trial = structuredClone(m),
    s = trial.seats[seat],
    out: { uid: number; cell: number }[] = [];
  const bench = s.bench
    .filter((u): u is number => u !== null)
    .map(u => s.pieces[u])
    .sort((a, b) => strength(b) - strength(a) || a.uid - b.uid);
  for (const p of bench) {
    const spots = FRONT[UNIT[p.def].role].flatMap(r => CENTRE_FIRST.map(c => cellId(c, r))),
      cell = spots.find(id => s.board[id] === undefined && canPlace(trial, seat, p.uid, { cell: id }).ok);
    if (cell === undefined) continue;
    place(trial, seat, p.uid, { cell });
    out.push({ uid: p.uid, cell });
  }
  return out;
}
