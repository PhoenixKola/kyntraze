/** Fracture Beasts friend-duel protocol (its own path, version and content hash; independent of Rush, Legends and Convergence). Clients send typed commands only; the server owns the seed, the rules and the clocks. */
import { fnvHex } from '../../core/random';
import { characterFingerprint } from '../../characters/fingerprint';
import { type BattleState, type Command, type Ev, type Fighter, fighterFromCreature } from '../core/battle';
import { MOVE } from '../content/moves';
import { SPECIES, SPECIES_BY_ID, learnset } from '../content/species';
import { DUEL_LEVEL } from '../core/stats';
import type { Creature } from '../core/types';

export const BEASTS_PROTOCOL = 2,
  BEASTS_PATH = '/beasts',
  MAX_FRAME = 4096,
  TEAM_SIZE = 4;
export const CLOCK_DEFAULT = { turn: 30_000, replace: 20_000, grace: 45_000, token: 10 * 60_000 } as const;
export type ClockCfg = { -readonly [K in keyof typeof CLOCK_DEFAULT]: number };
const DUEL_SPECIES = SPECIES;
export const contentHash = () =>
  fnvHex(
    [
      BEASTS_PROTOCOL,
      DUEL_LEVEL,
      DUEL_SPECIES.map(s => s.id)
        .sort()
        .join(','),
      Object.keys(MOVE).sort().join(','),
      characterFingerprint('beasts'),
    ].join('|'),
  );

export interface TeamEntry {
  species: string;
  moves: string[];
}
/** The moves a creature may bring to a normalised duel: everything its line learns by the duel level. */
const duelMoves = (species: string): string[] => [
  ...new Set(
    learnset(species)
      .filter(l => l.level <= DUEL_LEVEL)
      .map(l => l.move),
  ),
];
export const defaultMoves = (species: string): string[] => duelMoves(species).slice(-4);
export const duelSpecies = () => SPECIES.filter(s => !GUARDIAN_IDS.has(s.id));
const GUARDIAN_IDS = new Set([
  'moss_golem',
  'briar_sentinel',
  'ember_warden',
  'cinder_colossus',
  'brine_leviathan',
  'tide_oracle',
  'nimbus_hawk',
  'tempest_roc',
  'obsidian_titan',
  'gloom_weaver',
  'aegis_hound',
  'fracture_avatar',
  'fold_seraph',
]);
/** Returns a readable problem, or null when the team is a legal duel team. */
export function teamProblem(team: unknown): string | null {
  if (!Array.isArray(team) || team.length < 1 || team.length > TEAM_SIZE) return `Bring 1 to ${TEAM_SIZE} creatures.`;
  for (const e of team as TeamEntry[]) {
    if (!e || typeof e.species !== 'string' || !Array.isArray(e.moves)) return 'Malformed team.';
    const sp = SPECIES_BY_ID[e.species];
    if (!sp || GUARDIAN_IDS.has(e.species)) return 'Unknown creature in this team.';
    const ok = new Set(duelMoves(e.species));
    if (
      e.moves.length < 1 ||
      e.moves.length > 4 ||
      new Set(e.moves).size !== e.moves.length ||
      e.moves.some(m => typeof m !== 'string' || !ok.has(m))
    )
      return `${sp.name} has an illegal technique set.`;
  }
  return null;
}
export function fightersFor(team: TeamEntry[], tag: string): Fighter[] {
  return team.map((e, i) => {
    const c: Creature = {
      uid: `${tag}${i}`,
      species: e.species,
      nick: '',
      level: DUEL_LEVEL,
      xp: 0,
      bond: 0,
      hp: 1,
      moves: e.moves.slice(0, 4),
      known: e.moves.slice(),
      fav: false,
      lock: false,
      caught: 'starter',
      evoReady: false,
      deferred: false,
    };
    return fighterFromCreature(c, { duel: true });
  });
}

export type NetCmd = Extract<Command, { t: 'move' | 'brace' | 'switch' | 'cover' | 'joint' | 'assist' | 'wait' }>;
export interface RoomPlayer {
  name: string;
  connected: boolean;
  ready: boolean;
  team: boolean;
}
export interface RoomInfo {
  code: string;
  state: 'lobby' | 'playing' | 'over';
  seat: 0 | 1;
  players: (RoomPlayer | null)[];
}
export type ClientMsg =
  | { t: 'hello'; v: number; name: string; hash: string; token?: string }
  | { t: 'ping'; n: number }
  | { t: 'create' }
  | { t: 'join'; code: string }
  | { t: 'leave' }
  | { t: 'team'; team: TeamEntry[] }
  | { t: 'ready'; ready: boolean }
  | { t: 'cmd'; turn: number; cmd: NetCmd[] }
  | { t: 'replace'; turn: number; idx: number };
export type ErrCode =
  | 'version'
  | 'content'
  | 'bad_message'
  | 'bad_state'
  | 'no_room'
  | 'room_full'
  | 'server_full'
  | 'rate_limit'
  | 'locked'
  | 'team'
  | 'reject';
export type ServerMsg =
  | { t: 'welcome'; v: number; hash: string; id: string; token: string; serverTime: number }
  | { t: 'pong'; n: number }
  | { t: 'room'; room: RoomInfo; token?: string }
  | { t: 'start'; state: BattleState; names: [string, string]; deadline: number }
  | { t: 'update'; state: BattleState; events: Ev[]; deadline: number | null }
  | { t: 'sync'; state: BattleState; names: [string, string]; deadline: number | null }
  | { t: 'error'; code: ErrCode; msg: string };

/** One order as the server accepts it: only known fields, only small whole numbers. */
function order(x: unknown): NetCmd | null {
  const c = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>,
    small = (v: unknown, n: number) => Number.isInteger(v) && (v as number) >= 0 && (v as number) < n,
    at = small(c.at, 2) ? { at: c.at as 0 | 1 } : {};
  switch (c.t) {
    case 'brace':
    case 'cover':
    case 'assist':
    case 'wait':
      return { t: c.t };
    case 'joint':
      return { t: 'joint', ...at };
    case 'move':
      return small(c.slot, 4) ? { t: 'move', slot: c.slot as number, ...at, ...(c.ally === true ? { ally: true } : {}) } : null;
    case 'switch':
      return small(c.to, TEAM_SIZE) ? { t: 'switch', to: c.to as number } : null;
    default:
      return null;
  }
}
export function parseClient(text: string): ClientMsg | null {
  if (text.length > MAX_FRAME) return null;
  let m: unknown;
  try {
    m = JSON.parse(text);
  } catch {
    return null;
  }
  if (!m || typeof m !== 'object') return null;
  const o = m as Record<string, unknown>,
    str = (v: unknown, n: number) => typeof v === 'string' && v.length <= n,
    int = (v: unknown) => Number.isInteger(v) && (v as number) >= 0 && (v as number) < 1000;
  switch (o.t) {
    case 'hello':
      return str(o.name, 24) && int(o.v) && str(o.hash, 16) && (o.token === undefined || str(o.token, 64))
        ? {
            t: 'hello',
            v: o.v as number,
            name: (o.name as string).trim().slice(0, 16) || 'Keeper',
            hash: o.hash as string,
            token: o.token as string | undefined,
          }
        : null;
    case 'ping':
      return int(o.n) ? { t: 'ping', n: o.n as number } : null;
    case 'create':
    case 'leave':
      return { t: o.t };
    case 'join':
      return str(o.code, 8) ? { t: 'join', code: (o.code as string).toUpperCase().trim() } : null;
    case 'team':
      return Array.isArray(o.team) && o.team.length <= 8 ? { t: 'team', team: o.team as TeamEntry[] } : null;
    case 'ready':
      return typeof o.ready === 'boolean' ? { t: 'ready', ready: o.ready } : null;
    case 'cmd': {
      if (!int(o.turn) || !Array.isArray(o.cmd) || o.cmd.length < 1 || o.cmd.length > 2) return null;
      const cmd = o.cmd.map(order);
      return cmd.every((c): c is NetCmd => !!c) ? { t: 'cmd', turn: o.turn as number, cmd } : null;
    }
    case 'replace':
      return int(o.turn) && Number.isInteger(o.idx) && (o.idx as number) >= 0 && (o.idx as number) < TEAM_SIZE
        ? { t: 'replace', turn: o.turn as number, idx: o.idx as number }
        : null;
    default:
      return null;
  }
}

const flip = (s: 0 | 1): 0 | 1 => (s === 0 ? 1 : 0);
/** Seat 1 sees the table from its own side: its creatures are side 0 in the view it is sent. */
export function viewState(s: BattleState, seat: 0 | 1): BattleState {
  if (seat === 0) return s;
  const r = s.result;
  return {
    ...s,
    sides: [s.sides[1], s.sides[0]],
    need: [s.need[1], s.need[0]],
    result: r ? { ...r, winner: r.winner === 'draw' ? 'draw' : flip(r.winner) } : null,
  };
}
export function viewEvents(evs: Ev[], seat: 0 | 1): Ev[] {
  if (seat === 0) return evs;
  return evs.map(e => {
    const c = { ...e } as Record<string, unknown>;
    if ('side' in c) c.side = flip(c.side as 0 | 1);
    if ('toSide' in c) c.toSide = flip(c.toSide as 0 | 1);
    if (c.k === 'end' && c.winner !== 'draw') c.winner = flip(c.winner as 0 | 1);
    return c as unknown as Ev;
  });
}
