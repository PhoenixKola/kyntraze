/** Fracture Convergence online protocol (independent of the Rush co-op and Legends protocols). Clients send typed intents only; the server owns the seed, the shared pool, every private shop, the clocks, the pairings, the bots and every result. Each frame a client sends is validated against a strict, bounded schema. No chat, no accounts, no ranking. */
import { characterFingerprint } from '../../characters/fingerprint';
import { RULES, type Pending } from '../core/match';
import type { BattleSpec } from '../core/battle';
import { TOURNAMENT_VERSION, ARENA_KEYS, type ArenaKey } from '../core/tournament';
import { AI_VERSION, DIFFICULTIES, type Difficulty } from '../core/ai';
import { UNITS } from '../content/units';
import { RELICS } from '../content/relics';
import { DOCTRINES } from '../content/doctrines';

export const CV_PROTOCOL = 1;
export const CV_PATH = '/convergence';
/** Largest frame a client may send, in UTF-8 bytes (the biggest real message is a ~120 byte intent). */
export const MAX_FRAME = 1024;
export const MAX_HUMANS = 8;
/** Default clocks in milliseconds; a server may only shorten them in its own test configuration. */
export const CLOCK_DEFAULT = {
  prepFirst: 45_000,
  prep: 30_000,
  results: 6_000,
  settle: 2_500,
  combatMax: 33_000,
  grace: 90_000,
  afkStrikes: 2,
  token: 10 * 60_000,
  abandon: 120_000,
} as const;
export type ClockCfg = { -readonly [K in keyof typeof CLOCK_DEFAULT]: number };

function fnv(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}
/** One short fingerprint of the rules, the AI, the tournament format and the whole content pool: two builds that disagree cannot play together. */
export const contentHash = (): string =>
  fnv(
    [
      CV_PROTOCOL,
      RULES.version,
      TOURNAMENT_VERSION,
      AI_VERSION,
      UNITS.map(u => u.id)
        .sort()
        .join(','),
      RELICS.map(r => r.id)
        .sort()
        .join(','),
      DOCTRINES.map(d => d.id)
        .sort()
        .join(','),
      characterFingerprint('convergence'),
    ].join('|'),
  );

export type IntentBody =
  | { type: 'buy'; slot: number }
  | { type: 'sell'; uid: number }
  | { type: 'reroll' }
  | { type: 'xp' }
  | { type: 'place'; uid: number; bench?: number; cell?: number }
  | { type: 'equip'; inst: number; uid: number }
  | { type: 'unequip'; uid: number; inst: number }
  | { type: 'choose'; index: number }
  | { type: 'shoplock'; on: boolean }
  | { type: 'lockin'; on: boolean };

export type ClientMsg =
  | { t: 'hello'; v: number; name: string; hash: string; token?: string }
  | { t: 'ping'; n: number }
  | { t: 'create'; arena: ArenaKey; difficulty: Difficulty }
  | { t: 'join'; code: string }
  | { t: 'leave' }
  | { t: 'config'; arena: ArenaKey; difficulty: Difficulty }
  | { t: 'ready'; ready: boolean }
  | { t: 'start' }
  | { t: 'rematch' }
  | { t: 'resync' }
  | { t: 'intent'; rid: string; rev: number; body: IntentBody };

export interface Slot {
  kind: 'human' | 'bot' | 'empty';
  name: string;
  connected: boolean;
  ready: boolean;
  host: boolean;
}
export interface RoomInfo {
  code: string;
  state: 'lobby' | 'playing' | 'over';
  you: number;
  host: number;
  arena: ArenaKey;
  difficulty: Difficulty;
  slots: Slot[];
  humans: number;
  canStart: boolean;
}
export interface PublicSeat {
  seat: number;
  name: string;
  title: string;
  portrait: number;
  crest: number;
  human: boolean;
  control: 'human' | 'bot' | 'away';
  connected: boolean;
  ready: boolean;
  integrity: number;
  level: number;
  wins: number;
  losses: number;
  streakKind: 'win' | 'loss' | null;
  streak: number;
  eliminated: boolean;
  out: number;
  doctrines: string[];
  /** the formation as it stood when the last fight locked: [cell, unit, rank] (never anything planned since) */ board: [
    number,
    string,
    number,
  ][];
}
export interface PrivateSeat {
  integrity: number;
  aether: number;
  level: number;
  xp: number;
  pieces: Record<number, { uid: number; def: string; rank: 1 | 2 | 3; gear: number[] }>;
  board: Record<number, number>;
  bench: (number | null)[];
  shop: (string | null)[];
  locked: boolean;
  wins: number;
  losses: number;
  streak: { kind: 'win' | 'loss' | null; n: number };
  inventory: number[];
  doctrines: string[];
  pending: Pending[];
  eliminated: boolean;
  freeUsed: boolean;
  out: number;
}
export interface HistRow {
  round: number;
  kind: 'neutral' | 'pvp';
  foe: number | null;
  neutral: string | null;
  res: 'win' | 'loss' | 'draw';
  lost: number;
  ticks: number;
  echo: boolean;
}
export interface Stats {
  damage: number;
  byDef: Record<string, number>;
  forms: number;
  fusions: number;
  rank3: number;
}
export interface View {
  rev: number;
  round: number;
  roundCap: number;
  phase: 'prep' | 'combat' | 'results' | 'over' /** absolute server time (ms) the current phase ends, or null */;
  deadline: number | null;
  serverTime: number;
  seat: number;
  me: PrivateSeat /** relic instance -> relic id, for this seat's own relics only */;
  relics: Record<number, string>;
  seats: PublicSeat[];
  /** this round's opponent: a seat, or null for a neutral encounter; `echo` when that seat is a copy of a rival's formation */ foe:
    | number
    | null;
  echo: boolean;
  neutral: string | null;
  hist: HistRow[];
  stats: Stats;
  matchId: string;
  difficulty: Difficulty;
  arena: ArenaKey;
}
export interface FightMsg {
  rev: number;
  round: number;
  kind: 'neutral' | 'pvp' /** true when this seat is the first (side 0) party of the stored fight */;
  first: boolean;
  foe: number | null;
  echo: boolean;
  neutral: string | null;
  specs: BattleSpec[];
  seed: number;
  hash: number;
  ticks: number;
  startsAt: number;
  endsAt: number;
}
export interface PairPub {
  a: number;
  b: number | null;
  echo: boolean;
  winner: number | null;
  reason: 'wipe' | 'cap' | 'draw';
  hash: number;
  ticks: number;
  survivors: [number, number];
  damage: [number, number];
  neutral: string | null;
}
export interface FightPub {
  a: number;
  b: number | null;
  neutral: string | null;
  specs: BattleSpec[];
  seed: number;
}
export interface ResultMsg {
  rev: number;
  round: number;
  kind: 'neutral' | 'pvp';
  pairs: PairPub[];
  fights: FightPub[];
  damage: number[];
  income: number[];
  view: View;
}
export interface OverMsg {
  rev: number;
  placements: number[];
  receipt: string;
  matchId: string;
  view: View;
  abandoned: boolean;
}
export type ServerMsg =
  | { t: 'welcome'; v: number; hash: string; id: string; serverTime: number }
  | { t: 'pong'; n: number }
  | { t: 'room'; room: RoomInfo /** opaque reconnect token, sent only to the seat's owner */; token?: string }
  | { t: 'state'; rev: number; rid?: string; sync?: boolean; view: View }
  | { t: 'roster'; rev: number; seats: { seat: number; ready: boolean; connected: boolean; control: 'human' | 'bot' | 'away' }[] }
  | ({ t: 'fight' } & FightMsg)
  | ({ t: 'result' } & ResultMsg)
  | ({ t: 'over' } & OverMsg)
  | { t: 'reject'; rid: string; code: 'stale' | 'illegal' | 'phase' | 'dup'; msg: string; rev: number }
  | { t: 'error'; code: ErrCode; msg: string };
export type ErrCode =
  | 'version'
  | 'content'
  | 'bad_message'
  | 'bad_state'
  | 'no_room'
  | 'room_full'
  | 'rate_limit'
  | 'origin'
  | 'locked'
  | 'server_full'
  | 'not_host'
  | 'few'
  | 'started'
  | 'disabled';

const KEYS = {
  hello: ['t', 'v', 'name', 'hash', 'token'],
  ping: ['t', 'n'],
  create: ['t', 'arena', 'difficulty'],
  join: ['t', 'code'],
  leave: ['t'],
  config: ['t', 'arena', 'difficulty'],
  ready: ['t', 'ready'],
  start: ['t'],
  rematch: ['t'],
  resync: ['t'],
  intent: ['t', 'rid', 'rev', 'body'],
} as const;
const BODY_KEYS = {
  buy: ['type', 'slot'],
  sell: ['type', 'uid'],
  reroll: ['type'],
  xp: ['type'],
  place: ['type', 'uid', 'bench', 'cell'],
  equip: ['type', 'inst', 'uid'],
  unequip: ['type', 'uid', 'inst'],
  choose: ['type', 'index'],
  shoplock: ['type', 'on'],
  lockin: ['type', 'on'],
} as const;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const int = (v: unknown, lo = 0, hi = 1_000_000): v is number => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;
const onlyKeys = (o: Record<string, unknown>, keys: readonly string[]) => Object.keys(o).every(k => keys.includes(k));
const RID = /^[A-Za-z0-9_-]{1,40}$/,
  CODE = /^[A-HJ-NP-Z2-9]{6}$/,
  TOKEN = /^[0-9a-f]{48}$/;
export const isArena = (v: unknown): v is ArenaKey => typeof v === 'string' && (ARENA_KEYS as readonly string[]).includes(v);
const isDifficulty = (v: unknown): v is Difficulty => typeof v === 'string' && (DIFFICULTIES as readonly string[]).includes(v);
/** What a player may be called: printable, no control or direction-override characters, no markup, at most 20 characters. */
export function cleanName(raw: string): string {
  return raw
    .replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩<>&"'`]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 20);
}
export const validCode = (c: unknown): c is string => typeof c === 'string' && CODE.test(c);

export function parseBody(v: unknown): IntentBody | null {
  if (
    !isObj(v) ||
    typeof v.type !== 'string' ||
    !Object.hasOwn(BODY_KEYS, v.type) ||
    !onlyKeys(v, BODY_KEYS[v.type as keyof typeof BODY_KEYS])
  )
    return null;
  switch (v.type) {
    case 'buy':
      return int(v.slot, 0, RULES.shop - 1) ? { type: 'buy', slot: v.slot } : null;
    case 'sell':
      return int(v.uid) ? { type: 'sell', uid: v.uid } : null;
    case 'reroll':
      return { type: 'reroll' };
    case 'xp':
      return { type: 'xp' };
    case 'place': {
      const b = v.bench !== undefined,
        c = v.cell !== undefined;
      if (!int(v.uid) || b === c) return null;
      if (b && !int(v.bench, 0, RULES.bench - 1)) return null;
      if (c && !int(v.cell, 0, 55)) return null;
      return { type: 'place', uid: v.uid, ...(b ? { bench: v.bench as number } : { cell: v.cell as number }) };
    }
    case 'equip':
      return int(v.inst) && int(v.uid) ? { type: 'equip', inst: v.inst, uid: v.uid } : null;
    case 'unequip':
      return int(v.inst) && int(v.uid) ? { type: 'unequip', uid: v.uid, inst: v.inst } : null;
    case 'choose':
      return int(v.index, 0, 2) ? { type: 'choose', index: v.index } : null;
    case 'shoplock':
      return typeof v.on === 'boolean' ? { type: 'shoplock', on: v.on } : null;
    case 'lockin':
      return typeof v.on === 'boolean' ? { type: 'lockin', on: v.on } : null;
  }
  return null;
}

/** UTF-8 length without Node's Buffer, so the same file runs in the browser. */
function byteLength(s: string): number {
  let n = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    n += c < 0x80 ? 1 : c < 0x800 ? 2 : c >= 0xd800 && c < 0xdc00 ? (i++, 4) : 3;
  }
  return n;
}
/** Strictly validates one frame sent by a client. Returns null for anything that is not exactly a known message. */
export function parseClient(text: string): ClientMsg | null {
  if (typeof text !== 'string' || text.length > MAX_FRAME || byteLength(text) > MAX_FRAME) return null;
  let m: unknown;
  try {
    m = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isObj(m) || typeof m.t !== 'string' || !Object.hasOwn(KEYS, m.t) || !onlyKeys(m, KEYS[m.t as keyof typeof KEYS])) return null;
  switch (m.t) {
    case 'hello':
      return int(m.v, 0, 1000) &&
        typeof m.name === 'string' &&
        m.name.length <= 80 &&
        typeof m.hash === 'string' &&
        /^[0-9a-f]{8}$/.test(m.hash) &&
        (m.token === undefined || (typeof m.token === 'string' && TOKEN.test(m.token)))
        ? {
            t: 'hello',
            v: m.v,
            name: cleanName(m.name) || 'Conductor',
            hash: m.hash,
            ...(m.token === undefined ? {} : { token: m.token as string }),
          }
        : null;
    case 'ping':
      return int(m.n, 0, 1e9) ? { t: 'ping', n: m.n } : null;
    case 'create':
      return isArena(m.arena) && isDifficulty(m.difficulty) ? { t: 'create', arena: m.arena, difficulty: m.difficulty } : null;
    case 'config':
      return isArena(m.arena) && isDifficulty(m.difficulty) ? { t: 'config', arena: m.arena, difficulty: m.difficulty } : null;
    case 'join':
      return validCode(m.code) ? { t: 'join', code: m.code } : null;
    case 'ready':
      return typeof m.ready === 'boolean' ? { t: 'ready', ready: m.ready } : null;
    case 'leave':
      return { t: 'leave' };
    case 'start':
      return { t: 'start' };
    case 'rematch':
      return { t: 'rematch' };
    case 'resync':
      return { t: 'resync' };
    case 'intent': {
      const body = parseBody(m.body);
      return typeof m.rid === 'string' && RID.test(m.rid) && int(m.rev) && body ? { t: 'intent', rid: m.rid, rev: m.rev, body } : null;
    }
  }
  return null;
}
