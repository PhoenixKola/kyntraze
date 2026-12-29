/** B59 tournament orchestration: one human seat (0) and seven bots over the shared match engine. Adds seeded identities, a stable match id for once-only awards, the headless round driver and a spectator that finishes a match deterministically after the human is out. All rules live in match.ts; all decisions in ai.ts. */
import { fight, newMatch, resolve, alive, RULES, type Match, type Seat, type FightLog } from './match';
import { simulate } from './battle';
import type { BattleResult } from './battle/shared';
import { playBot, AI_VERSION, DIFFICULTIES, PERSONALITIES, type BotProfile, type BotReport, type Difficulty } from './ai';
import { SHORT } from './pace';
import { Rng, hash32 } from './rng';

export const TOURNAMENT_VERSION = 't-1.0';
const SEATS = 8;
export type ArenaKey = 'gloam' | 'ashen' | 'aether' | 'paradox';
export const ARENA_KEYS: readonly ArenaKey[] = ['gloam', 'ashen', 'aether', 'paradox'];
export interface Identity {
  seat: Seat;
  name: string;
  title: string;
  portrait: number;
  crest: number;
  arena: ArenaKey;
  profile: BotProfile | null /** shown instead of the AI personality (online: who really sits there) */;
  label?: string;
}
export interface Tournament {
  id: string;
  v: typeof TOURNAMENT_VERSION;
  seed: number;
  difficulty: Difficulty;
  match: Match;
  ids: Identity[];
  reports: BotReport[];
  awarded: boolean;
  /** rounds the human has watched, played or skipped; used to bound background-tab catch-up */ watched: number;
}
const NAMES = [
  'Vael Orsin',
  'Maren Kade',
  'Tobiah Rune',
  'Iskra Dawnmoor',
  'Corin Ashgrave',
  'Lysa Voidwright',
  'Dren Hollow',
  'Seren Ayl',
  'Brant Emberfall',
  'Ione Starwake',
  'Kestrel Moss',
  'Halden Rift',
  'Oriel Vance',
  'Nyx Calder',
  'Pell Auric',
  'Tamsin Veil',
  'Ruan Skye',
  'Odalys Thorne',
  'Jory Quill',
  'Mirela Gale',
  'Ezren Crow',
  'Sable Wren',
  'Anselm Pyre',
  'Yuna Fenwick',
];
const TITLES = [
  'Warden of the Gloam Circuit',
  'Keeper of the Ashen Reliquary',
  'Heir of Aetherfall',
  'Walker of the Paradox',
  'Conductor of Seven Bells',
  'Archivist of Broken Light',
  'Ember Cartographer',
  'Tidecaller of Echoes',
];
const PLAYER_ID: Identity = { seat: 0, name: 'You', title: 'The Conductor', portrait: 0, crest: 0, arena: 'gloam', profile: null };

/** the personality ring is rotated per seed so the seven opponents never repeat a style before the sixth */
function makeIdentities(seed: number, difficulty: Difficulty, arena: ArenaKey): Identity[] {
  const rng = new Rng(hash32(seed, 'ident')),
    names = [...NAMES],
    faces = [0, 1, 2, 3, 4, 5, 6, 7],
    titles = [...TITLES],
    pers = [...PERSONALITIES];
  const take = <T>(a: T[]): T => a.splice(rng.int(a.length), 1)[0];
  const ids: Identity[] = [{ ...PLAYER_ID, arena, portrait: take(faces), crest: rng.int(8) }];
  for (let i = 1; i < SEATS; i++) {
    const p = pers.length ? take(pers) : PERSONALITIES[rng.int(PERSONALITIES.length)];
    ids.push({
      seat: i,
      name: take(names),
      title: take(titles),
      portrait: take(faces),
      crest: rng.int(8),
      arena: ARENA_KEYS[rng.int(ARENA_KEYS.length)],
      profile: { difficulty, personality: p },
    });
  }
  return ids;
}
/** online table: human seats are shuffled over the eight chairs by the caller; every other chair is a bot with its own seeded identity (seat 0 included, so no chair is special) */
export function newOnlineTournament(
  seed: number,
  fightKey: number,
  difficulty: Difficulty,
  arena: ArenaKey,
  humans: { seat: Seat; name: string }[],
  id: string,
): Tournament {
  const m = newMatch(seed, SEATS, RULES.maxRounds);
  m.fightKey = fightKey >>> 0;
  const ids = makeIdentities(seed, difficulty, arena),
    rng = new Rng(hash32(seed, 'ident0')),
    spare = PERSONALITIES[rng.int(PERSONALITIES.length)];
  ids[0] = {
    ...ids[0],
    name: NAMES.find(n => !ids.some(x => x.name === n)) ?? 'Corvin Ashe',
    title: TITLES.find(t => !ids.some(x => x.title === t)) ?? TITLES[0],
    arena: ARENA_KEYS[rng.int(ARENA_KEYS.length)],
    profile: { difficulty, personality: spare },
  };
  for (const h of humans) {
    ids[h.seat] = { ...ids[h.seat], name: h.name, profile: null, arena };
    m.seats[h.seat].human = true;
  }
  for (const s of m.seats) if (!humans.some(h => h.seat === s.id)) s.human = false;
  return { id, v: TOURNAMENT_VERSION, seed: seed >>> 0, difficulty, match: m, ids, reports: [], awarded: false, watched: 0 };
}
export const matchIdOf = (seed: number, difficulty: Difficulty) =>
  `cvm-${(seed >>> 0).toString(36)}-${difficulty[0]}-${TOURNAMENT_VERSION}-${AI_VERSION}`;

export function newTournament(
  seed: number,
  difficulty: Difficulty = 'adept',
  arena: ArenaKey = 'aether',
  mixed?: Difficulty[],
  short = false,
): Tournament {
  const m = newMatch(seed, SEATS, short ? SHORT.rounds : RULES.maxRounds),
    ids = makeIdentities(seed, difficulty, arena);
  if (short) m.short = true;
  if (mixed)
    for (let i = 1; i < SEATS; i++)
      ids[i].profile = { difficulty: mixed[(i - 1) % mixed.length], personality: ids[i].profile!.personality };
  return {
    id: `${matchIdOf(seed, difficulty)}${short ? '-short' : ''}`,
    v: TOURNAMENT_VERSION,
    seed: seed >>> 0,
    difficulty,
    match: m,
    ids,
    reports: [],
    awarded: false,
    watched: 0,
  };
}
/** every living bot plans its round; the human seat is never touched */
function prepareBots(t: Tournament): BotReport[] {
  const out: BotReport[] = [];
  const order = [...t.ids].sort(
    (a, b) =>
      (a.profile ? DIFFICULTIES.indexOf(a.profile.difficulty) : 3) - (b.profile ? DIFFICULTIES.indexOf(b.profile.difficulty) : 3) ||
      a.seat - b.seat,
  );
  for (const id of order) {
    if (!id.profile) continue;
    const s = t.match.seats[id.seat];
    if (s.eliminated) continue;
    const r = playBot(t.match, id.seat, id.profile);
    out.push(r);
    t.reports.push(r);
  }
  return out;
}
/** an AI-controlled seat 0 (used by balance sims and the spectator after elimination) */
export function autoHuman(t: Tournament, profile: BotProfile): BotReport | null {
  const s = t.match.seats[0];
  return s.eliminated ? null : playBot(t.match, 0, profile);
}

/** plans the bots, locks formations and fights every pairing; the view of seat `watch` is returned for playback */
export function playRound(t: Tournament, watch: Seat | null = 0): BattleResult | null {
  prepareBots(t);
  return fight(t.match, watch ?? -1);
}
export const finishRound = (t: Tournament) => resolve(t.match);
export const isOver = (t: Tournament) => t.match.phase === 'over';

/** replays one fight of the round that was just fought; the hash always equals the stored PairOutcome */
export function replayFight(f: FightLog): BattleResult {
  return simulate(f.specs, f.seed);
}

/** the human is out: bots (and a stand-in for the empty seat 0) play to the end; bounded by the round cap */
export function spectateToEnd(t: Tournament): number {
  let n = 0;
  while (!isOver(t) && n < RULES.maxRounds + 2) {
    if (t.match.phase === 'prep') playRound(t, null);
    if (t.match.phase === 'combat') finishRound(t);
    n++;
  }
  return n;
}

export interface Standing {
  seat: Seat;
  id: Identity;
  integrity: number;
  wins: number;
  losses: number;
  level: number;
  eliminated: boolean;
  place: number | null;
  streak: number;
  streakKind: 'win' | 'loss' | null;
}
/** live standings: the living by Integrity then wins, then the eliminated in reverse order of exit; the final order once the match is over */
export function standings(t: Tournament): Standing[] {
  const m = t.match,
    mk = (s: (typeof m.seats)[number], place: number | null): Standing => ({
      seat: s.id,
      id: t.ids[s.id],
      integrity: s.integrity,
      wins: s.wins,
      losses: s.losses,
      level: s.level,
      eliminated: s.eliminated,
      place,
      streak: s.streak.n,
      streakKind: s.streak.kind,
    });
  if (m.phase === 'over') return m.placements.map((id, i) => mk(m.seats[id], i + 1));
  const live = alive(m).sort((x, y) => y.integrity - x.integrity || y.wins - x.wins || x.id - y.id),
    out = m.seats.filter(s => s.eliminated).sort((x, y) => y.out - x.out);
  return [...live, ...out].map((s, i) => mk(s, i + 1));
}
export type { Difficulty };
