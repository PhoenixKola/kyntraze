/** Builds a read-only `Match`/`Tournament` shell from a server view so the existing match screen can draw an online table unchanged. The local player is always seat 0 (the server's seat and seat 0 swap places); every other seat carries only what the server made public. Nothing here decides anything: it is a picture of the last frame. */
import { RULES, budget, type FightLog, type Match, type PairOutcome, type RoundResult, type SeatState } from '../core/match';
import { TOURNAMENT_VERSION, type Identity, type Tournament } from '../core/tournament';
import { DIFFICULTY_INFO } from '../core/ai';
import { UNITS } from '../content/units';
import type { OverMsg, PairPub, PublicSeat, ResultMsg, View } from './protocol';

export interface Replica {
  t: Tournament;
  m: Match;
  server: number /** server seat -> local seat (the swap is its own inverse) */;
  loc: (seat: number) => number;
}
const blank = (id: number): SeatState => ({
  id,
  human: false,
  integrity: RULES.integrity,
  aether: 0,
  level: RULES.level,
  xp: 0,
  pieces: {},
  board: {},
  bench: Array(RULES.bench).fill(null),
  shop: Array(RULES.shop).fill(null),
  locked: false,
  wins: 0,
  losses: 0,
  streak: { kind: null, n: 0 },
  shopSeq: 0,
  inventory: [],
  doctrines: [],
  pending: [],
  eliminated: false,
  freeUsed: false,
  out: -1,
});
const who = (p: PublicSeat, d: View['difficulty']): string =>
  p.control === 'bot' ? `AI · ${DIFFICULTY_INFO[d].name}` : p.control === 'away' ? 'AI taking over' : 'Player';

export function buildReplica(view: View, keep?: Replica | null): Replica {
  const me = view.seat,
    loc = (s: number) => (s === me ? 0 : s === 0 ? me : s);
  const pool: Record<string, number> = {};
  for (const u of UNITS) pool[u.id] = budget(u.id);
  const seats: SeatState[] = Array.from({ length: view.seats.length }, (_, i) => blank(i)),
    ids: Identity[] = [];
  for (const p of view.seats) {
    const i = loc(p.seat),
      s = seats[i];
    ids[i] = {
      seat: i,
      name: p.name,
      title: p.title,
      portrait: p.portrait,
      crest: p.crest,
      arena: view.arena,
      profile: null,
      label: i === 0 ? 'You' : who(p, view.difficulty),
    };
    s.human = p.human;
    s.integrity = p.integrity;
    s.level = p.level;
    s.wins = p.wins;
    s.losses = p.losses;
    s.streak = { kind: p.streakKind, n: p.streak };
    s.eliminated = p.eliminated;
    s.out = p.out;
    s.doctrines = [...p.doctrines];
    if (i !== 0)
      for (const [cell, def, rank] of p.board) {
        const uid = 1_000_000 + cell;
        s.pieces[uid] = { uid, def, rank: rank as 1 | 2 | 3, gear: [] };
        s.board[cell] = uid;
      }
  }
  const mine = view.me,
    s0 = seats[0];
  Object.assign(s0, {
    integrity: mine.integrity,
    aether: mine.aether,
    level: mine.level,
    xp: mine.xp,
    board: { ...mine.board },
    bench: [...mine.bench],
    shop: [...mine.shop],
    locked: mine.locked,
    wins: mine.wins,
    losses: mine.losses,
    streak: { ...mine.streak },
    inventory: [...mine.inventory],
    doctrines: [...mine.doctrines],
    pending: mine.pending.map(x => structuredClone(x)),
    eliminated: mine.eliminated,
    freeUsed: mine.freeUsed,
    out: mine.out,
  });
  s0.pieces = Object.fromEntries(
    Object.entries(mine.pieces).map(([k, p]) => [k, { uid: p.uid, def: p.def, rank: p.rank, gear: [...p.gear] }]),
  );
  const m: Match = {
    v: 2,
    rules: RULES.version,
    seed: 0,
    round: view.round,
    rift: view.rift,
    roundCap: view.roundCap,
    phase: view.phase === 'prep' ? 'prep' : view.phase === 'over' ? 'over' : 'combat',
    seats,
    pool,
    nextUid: 1 << 30,
    relics: { ...view.relics },
    nextRelic: 1 << 30,
    last: keep?.m.last ?? null,
    history: keep?.m.history ?? [],
    outcome: null,
    winner: null,
    placements: keep?.m.placements ?? [],
    botSeq: 0,
    eliminations: seats.filter(x => x.eliminated).length,
    fights: keep?.m.fights ?? [],
  };
  const t: Tournament = {
    id: view.matchId,
    v: TOURNAMENT_VERSION,
    seed: 0,
    difficulty: view.difficulty,
    match: m,
    ids,
    reports: [],
    awarded: false,
    watched: 0,
  };
  return { t, m, server: me, loc };
}
const pair = (p: PairPub, loc: (s: number) => number): PairOutcome => ({
  a: loc(p.a),
  b: p.b === null ? null : loc(p.b),
  echo: p.echo,
  winner: p.winner === null ? null : loc(p.winner),
  reason: p.reason,
  hash: p.hash,
  ticks: p.ticks,
  survivors: [...p.survivors],
  damage: [...p.damage],
  neutral: p.neutral,
});
/** records the round a `result` frame describes (idempotent: the same round is never added twice) */
export function applyResult(rep: Replica, r: ResultMsg): void {
  const { m, loc } = rep;
  const pairs = r.pairs.map(p => pair(p, loc)),
    mine = pairs.find(p => p.a === 0 || p.b === 0) ?? pairs[0];
  const first = mine ? mine.a === 0 : true,
    damage = Array(m.seats.length).fill(0),
    income = Array(m.seats.length).fill(0);
  r.damage.forEach((d, s) => {
    damage[loc(s)] = d;
  });
  r.income.forEach((d, s) => {
    income[loc(s)] = d;
  });
  const neutral = mine?.neutral ?? null,
    foe = neutral || !mine ? null : first ? mine.b : mine.a;
  const last: RoundResult = {
    round: r.round,
    kind: r.kind,
    foe,
    neutral,
    echo: !!mine?.echo,
    winner: mine?.winner ?? null,
    reason: mine?.reason ?? 'draw',
    hash: mine?.hash ?? 0,
    damage,
    income,
    survivors: mine ? (first ? mine.survivors : [mine.survivors[1], mine.survivors[0]]) : [0, 0],
    ticks: mine?.ticks ?? 0,
    pairs,
  };
  if (!m.history.some(x => x.round === r.round)) m.history.push(last);
  else m.history[m.history.findIndex(x => x.round === r.round)] = last;
  m.last = last;
  m.fights = r.fights.map(
    (f): FightLog => ({ a: loc(f.a), b: f.b === null ? null : loc(f.b), neutral: f.neutral, specs: f.specs, seed: f.seed }),
  );
}
export function applyOver(rep: Replica, o: OverMsg): void {
  rep.m.placements = o.placements.map(rep.loc);
  rep.m.phase = 'over';
  rep.m.winner = rep.m.placements[0] ?? null;
}
