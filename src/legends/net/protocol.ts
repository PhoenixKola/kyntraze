/** Fracture Legends online protocol (independent of the Rush co-op protocol). Clients send typed intents only; the server owns shuffles, the seed, legality, the clock and the result. Everything a client sends is validated here against a strict, bounded schema. */
import { characterFingerprint } from '../../characters/fingerprint';
import { CARD, CONTENT_VERSION } from '../content/cards';
import { RULES, type GameEvent, type Snap, type View } from '../core/types';

export const LEGENDS_PROTOCOL = 1;
export const LEGENDS_PATH = '/legends';
/** Largest frame either side accepts, in UTF-8 bytes. */
export const MAX_FRAME = 8192;
export const CLOCK_DEFAULT = { main: 30_000, block: 30_000, mulligan: 45_000, grace: 90_000, strikes: 3 } as const;

function fnv(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}
/** One short fingerprint of the rules and the card pool: two builds that disagree on either cannot duel. */
export const contentHash = (): string =>
  fnv(`${LEGENDS_PROTOCOL}|${RULES.version}|${CONTENT_VERSION}|${Object.keys(CARD).sort().join(',')}|${characterFingerprint('legends')}`);

export type IntentBody =
  | { type: 'mulligan'; cards: number[] }
  | { type: 'play'; card: number; slot?: number; targets?: string[] }
  | { type: 'awaken'; unit: number }
  | { type: 'fuse'; unit: number; beast: number }
  | { type: 'attack'; attackers: number[] }
  | { type: 'block'; blocks: [number, number][] }
  | { type: 'pass' }
  | { type: 'concede' };

export type ClientMsg =
  | { t: 'hello'; v: number; name: string; hash: string; token?: string }
  | { t: 'ping'; n: number }
  | { t: 'create' }
  | { t: 'join'; code: string }
  | { t: 'leave' }
  | { t: 'deck'; cards: string[] }
  | { t: 'ready'; ready: boolean }
  | { t: 'intent'; rid: string; rev: number; body: IntentBody };

export type EndReason = 'core' | 'deckout' | 'concede' | 'rounds' | 'timeout' | 'left' | 'abandoned';
export interface ClockInfo {
  kind: 'mulligan' | 'main' | 'window' | 'block' /** seats that still owe a decision */;
  seats: (0 | 1)[] /** absolute server time (ms) the decision runs out, or null while suspended */;
  deadline: number | null /** time left when suspended */;
  remaining: number;
  suspended: boolean /** consecutive timeouts per seat */;
  strikes: [number, number];
  serverTime: number;
}
export interface RoomPlayer {
  name: string;
  connected: boolean;
  ready: boolean;
  deck: boolean;
  heroes: string[];
}
export interface RoomInfo {
  code: string;
  state: 'lobby' | 'playing' | 'over';
  seat: 0 | 1;
  players: (RoomPlayer | null)[];
}
export interface EndInfo {
  winner: 0 | 1 | null;
  reason: EndReason;
}
export type ServerMsg =
  | { t: 'welcome'; v: number; hash: string; id: string; token: string; serverTime: number }
  | { t: 'pong'; n: number }
  | { t: 'room'; room: RoomInfo /** opaque reconnect token, sent only to the seat's owner when it joins */; token?: string }
  | { t: 'start'; seat: 0 | 1; rev: number; view: View; events: GameEvent[]; clock: ClockInfo }
  | { t: 'update'; rev: number; rid?: string; view: View; events: GameEvent[]; clock: ClockInfo }
  | { t: 'sync'; seat: 0 | 1; rev: number; view: View; snap: Snap; clock: ClockInfo }
  | { t: 'reject'; rid: string; code: 'stale' | 'illegal' | 'state'; msg: string; rev: number }
  | { t: 'over'; rev: number; end: EndInfo; view: View }
  | {
      t: 'error';
      code:
        | 'version'
        | 'content'
        | 'bad_message'
        | 'bad_state'
        | 'no_room'
        | 'room_full'
        | 'rate_limit'
        | 'origin'
        | 'locked'
        | 'deck'
        | 'server_full';
      msg: string;
    };

const KEYS = {
  hello: ['t', 'v', 'name', 'hash', 'token'],
  ping: ['t', 'n'],
  create: ['t'],
  join: ['t', 'code'],
  leave: ['t'],
  deck: ['t', 'cards'],
  ready: ['t', 'ready'],
  intent: ['t', 'rid', 'rev', 'body'],
} as const;
const BODY_KEYS = {
  mulligan: ['type', 'cards'],
  play: ['type', 'card', 'slot', 'targets'],
  awaken: ['type', 'unit'],
  fuse: ['type', 'unit', 'beast'],
  attack: ['type', 'attackers'],
  block: ['type', 'blocks'],
  pass: ['type'],
  concede: ['type'],
} as const;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const int = (v: unknown, lo = 0, hi = 1_000_000): v is number => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;
const ints = (v: unknown, max: number): v is number[] => Array.isArray(v) && v.length <= max && v.every(n => int(n));
const onlyKeys = (o: Record<string, unknown>, keys: readonly string[]) => Object.keys(o).every(k => keys.includes(k));
const ID = /^[a-z0-9_]{1,40}$/,
  RID = /^[A-Za-z0-9_-]{1,40}$/,
  REF = /^[us]:\d{1,7}$/,
  CODE = /^[A-HJ-NP-Z2-9]{6}$/,
  TOKEN = /^[0-9a-f]{48}$/;
/** What a player may be called: printable, no control or bidi tricks, at most 20 characters. */
export function cleanName(raw: string): string {
  return raw
    .replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩]/g, '')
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
    case 'mulligan':
      return ints(v.cards, RULES.handMax) ? { type: 'mulligan', cards: v.cards } : null;
    case 'play': {
      if (!int(v.card)) return null;
      if (v.slot !== undefined && !int(v.slot, 0, RULES.slots - 1)) return null;
      if (
        v.targets !== undefined &&
        !(Array.isArray(v.targets) && v.targets.length <= RULES.slots + 1 && v.targets.every(t => typeof t === 'string' && REF.test(t)))
      )
        return null;
      return {
        type: 'play',
        card: v.card,
        ...(v.slot === undefined ? {} : { slot: v.slot as number }),
        ...(v.targets === undefined ? {} : { targets: v.targets as string[] }),
      };
    }
    case 'awaken':
      return int(v.unit) ? { type: 'awaken', unit: v.unit } : null;
    case 'fuse':
      return int(v.unit) && int(v.beast) ? { type: 'fuse', unit: v.unit, beast: v.beast } : null;
    case 'attack':
      return ints(v.attackers, RULES.slots) ? { type: 'attack', attackers: v.attackers } : null;
    case 'block':
      return Array.isArray(v.blocks) &&
        v.blocks.length <= RULES.slots &&
        v.blocks.every(p => Array.isArray(p) && p.length === 2 && int(p[0]) && int(p[1]))
        ? { type: 'block', blocks: v.blocks as [number, number][] }
        : null;
    case 'pass':
      return { type: 'pass' };
    case 'concede':
      return { type: 'concede' };
  }
  return null;
}

/** Strictly validates one frame sent by a client. Returns null for anything that is not exactly a known message. */
export function parseClient(text: string): ClientMsg | null {
  if (typeof text !== 'string' || text.length > MAX_FRAME || Buffer_byteLength(text) > MAX_FRAME) return null;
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
            name: cleanName(m.name) || 'Duelist',
            hash: m.hash,
            ...(m.token === undefined ? {} : { token: m.token as string }),
          }
        : null;
    case 'ping':
      return int(m.n, 0, 1e9) ? { t: 'ping', n: m.n } : null;
    case 'create':
      return { t: 'create' };
    case 'leave':
      return { t: 'leave' };
    case 'join':
      return validCode(m.code) ? { t: 'join', code: m.code } : null;
    case 'ready':
      return typeof m.ready === 'boolean' ? { t: 'ready', ready: m.ready } : null;
    case 'deck':
      return Array.isArray(m.cards) && m.cards.length <= RULES.deck && m.cards.every(c => typeof c === 'string' && ID.test(c))
        ? { t: 'deck', cards: m.cards as string[] }
        : null;
    case 'intent': {
      const body = parseBody(m.body);
      return typeof m.rid === 'string' && RID.test(m.rid) && int(m.rev) && body ? { t: 'intent', rid: m.rid, rev: m.rev, body } : null;
    }
  }
  return null;
}
/** UTF-8 length without Node's Buffer, so the same file runs in the browser. */
function Buffer_byteLength(s: string): number {
  let n = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    n += c < 0x80 ? 1 : c < 0x800 ? 2 : c >= 0xd800 && c < 0xdc00 ? (i++, 4) : 3;
  }
  return n;
}
