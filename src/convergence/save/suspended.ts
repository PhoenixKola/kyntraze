/** A tournament left half way, kept beside the profile so it can be continued. A fight that had already begun counts as fought: continuing settles it, so closing the page never undoes a loss. */
import { STORES, profileKey, type KV } from '../../core/profileStore';
import { saveSlot } from '../../core/saveSlot';
import { AI_VERSION } from '../core/ai';
import { RULES, conservation, resolve } from '../core/match';
import { TOURNAMENT_VERSION, type Tournament } from '../core/tournament';
import { UNIT } from '../content/units';
import { ARENAS, type ArenaId } from './save';

/** what the end screen adds up over the whole tournament */
export interface Acc {
  damage: number;
  byDef: Record<string, number>;
  forms: number;
  fusions: number;
  rank3: number;
  hist: { round: number; kind: 'neutral' | 'pvp'; foe: string; res: 'win' | 'loss' | 'draw'; lost: number; secs: number }[];
}
export const blankAcc = (): Acc => ({ damage: 0, byDef: {}, forms: 0, fusions: 0, rank3: 0, hist: [] });
export interface Suspended {
  build: string;
  arena: ArenaId;
  t: Tournament;
  acc: Acc;
}
const BUILD = `${RULES.version}/${TOURNAMENT_VERSION}/${AI_VERSION}`,
  /** 0.5 changed only the strength of two units, so a tournament from 0.4 goes on */
  READS = [BUILD, BUILD.replace('cv-0.5', 'cv-0.4')];
export const suspendedKey = () => profileKey(STORES.convergenceRun);

function read(text: string): Suspended | null {
  const x = JSON.parse(text) as Suspended,
    m = x?.t?.match;
  if (!READS.includes(x?.build) || !ARENAS.includes(x.arena) || !m || m.phase === 'over' || !Array.isArray(m.seats) || m.seats.length !== 8)
    return null;
  if (!Array.isArray(x.t.ids) || x.t.ids.length !== 8 || !Array.isArray(x.acc?.hist)) return null;
  if (m.seats[0].eliminated || m.seats.some(s => Object.values(s.pieces).some(p => !Object.hasOwn(UNIT, p.def)))) return null;
  return conservation(m) === null ? x : null;
}
const slot = saveSlot<Suspended>({ limit: 600_000, parse: read, aside: null });

export function suspend(kv: KV, t: Tournament, arena: ArenaId, acc: Acc): boolean {
  if (t.match.phase === 'over' || t.match.seats[0].eliminated) return false;
  return slot.write(kv, { build: BUILD, arena, acc, t: { ...t, reports: [], match: { ...t.match, fights: [] } } }, suspendedKey());
}
export const loadSuspended = (kv: KV): Suspended | null => slot.load(kv, suspendedKey()).value;
export const dropSuspended = (kv: KV) => slot.clear(kv, suspendedKey());

/** Settles a fight that was under way and returns the tournament at a point where play can go on. */
export function settle(x: Suspended, foeName: (seat: number | null, round: number) => string): Suspended {
  const m = x.t.match,
    L = m.last;
  if (m.phase !== 'combat' || !L) return x;
  x.acc.hist.push({
    round: L.round,
    kind: L.kind,
    foe: foeName(L.kind === 'neutral' ? null : L.foe, L.round),
    res: L.winner === null ? 'draw' : L.winner === 0 ? 'win' : 'loss',
    lost: L.damage[0],
    secs: Math.round(L.ticks / 20),
  });
  resolve(m);
  return x;
}
