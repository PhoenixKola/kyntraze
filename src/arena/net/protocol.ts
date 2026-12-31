/** Fracture Arena online protocol: private friend rooms on `/arena`, authoritative 60 Hz server, 20 Hz compact snapshots. The client only ever sends normalised input; positions, cooldowns, score and clock are server state. */
import { fnvHex } from '../../core/random';
import { characterFingerprint } from '../../characters/fingerprint';
import { AB, HEROES, TUNE } from '../content/kits';
import { ARENAS } from '../content/progression';
import { HELD_ALL, HERO_IDS, MODE_SIZE, PRESS_ALL, RULES_VERSION, type Difficulty, type Ev, type HeroId, type ModeId } from '../core/types';
import type { MatchResult } from '../core/results';
import type { PV, RView } from '../presentation/snapshot';

export const ARENA_PATH = '/arena',
  ARENA_PROTOCOL = 5,
  MAX_FRAME = 2048,
  MAX_HUMANS = 6;
export const DURATIONS = [120, 180, 300, 420] as const;
export interface RoomCfg {
  mode: ModeId;
  arena: string;
  duration: number;
  goalLimit: number;
  difficulty: Difficulty;
}
export const DEFAULT_ROOM_CFG: RoomCfg = { mode: '3v3', arena: 'aetherfall', duration: 180, goalLimit: 0, difficulty: 'adept' };
export interface RoomPlayer {
  name: string;
  hero: HeroId;
  team: 0 | 1;
  ready: boolean;
  connected: boolean;
  host: boolean;
}
export interface RoomInfo {
  code: string;
  state: 'lobby' | 'playing' | 'over';
  seat: number;
  cfg: RoomCfg;
  players: (RoomPlayer | null)[];
  match: number;
}
export interface StartSeat {
  team: 0 | 1;
  hero: HeroId;
  name: string;
  human: boolean;
}
export interface WireInput {
  s: number;
  mx: number;
  my: number;
  ax: number;
  ay: number;
  h: number;
  p: number;
}
export type ClientMsg =
  | { t: 'hello'; v: number; name: string; hash: string; token?: string }
  | { t: 'ping'; n: number }
  | { t: 'create' }
  | { t: 'join'; code: string }
  | { t: 'leave' }
  | { t: 'hero'; hero: HeroId }
  | { t: 'team'; team: 0 | 1 }
  | { t: 'ready'; ready: boolean }
  | { t: 'cfg'; cfg: RoomCfg }
  | { t: 'start' }
  | { t: 'in'; frames: WireInput[] };
export type ErrCode =
  | 'bad_message'
  | 'bad_state'
  | 'version'
  | 'content'
  | 'no_room'
  | 'room_full'
  | 'server_full'
  | 'rate_limit'
  | 'locked'
  | 'forbidden'
  | 'invalid'
  | 'off';
export type ServerMsg =
  | { t: 'welcome'; v: number; hash: string; id: string; token: string; serverTime: number }
  | { t: 'pong'; n: number }
  | { t: 'room'; room: RoomInfo; token?: string }
  | { t: 'start'; seat: number; seats: StartSeat[]; cfg: RoomCfg; seed: number; match: number; resync?: boolean }
  | { t: 'snap'; k: CompactView; ack: number; ms: number; ev: Ev[]; ids: number }
  | { t: 'end'; result: MatchResult; match: number; id: string }
  | { t: 'error'; code: ErrCode; msg: string };

/** A hash of everything that decides physics and kits, so a client with different tuning cannot join. */
export function contentHash(): string {
  const s = JSON.stringify([
    RULES_VERSION,
    TUNE,
    AB,
    HERO_IDS.map(h => [h, HEROES[h].forms.map(f => [f.threshold, f.mods]), HEROES[h].abilities.map(a => [a.id, a.cd, a.cost])]),
    characterFingerprint('arena'),
  ]);
  return fnvHex(s);
}

const fin = (x: unknown, lo: number, hi: number): number | null =>
  typeof x === 'number' && Number.isFinite(x) && x >= lo && x <= hi ? x : null;
const int = (x: unknown, lo: number, hi: number): number | null => {
  const v = fin(x, lo, hi);
  return v !== null && Number.isInteger(v) ? v : null;
};
export const cleanName = (x: unknown): string =>
  String(typeof x === 'string' ? x : '')
    .normalize('NFKC')
    .replace(/[\u0000-\u001f\u007f<>&"'`\\]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 16);
const ALPHA = /^[A-HJ-NP-Z2-9]{6}$/;
function parseRoomCfg(x: unknown): RoomCfg | null {
  if (!x || typeof x !== 'object') return null;
  const c = x as Record<string, unknown>;
  if (
    !(c.mode === '1v1' || c.mode === '2v2' || c.mode === '3v3') ||
    !ARENAS.some(a => a.id === c.arena) ||
    !(DURATIONS as readonly number[]).includes(c.duration as number) ||
    ![0, 3, 5].includes(c.goalLimit as number) ||
    !(c.difficulty === 'initiate' || c.difficulty === 'adept' || c.difficulty === 'ascendant')
  )
    return null;
  return {
    mode: c.mode,
    arena: c.arena as string,
    duration: c.duration as number,
    goalLimit: c.goalLimit as number,
    difficulty: c.difficulty,
  };
}
export function parseClient(text: string): ClientMsg | null {
  if (text.length > MAX_FRAME) return null;
  let j: unknown;
  try {
    j = JSON.parse(text);
  } catch {
    return null;
  }
  if (!j || typeof j !== 'object' || Array.isArray(j)) return null;
  const m = j as Record<string, unknown>;
  switch (m.t) {
    case 'hello': {
      const v = int(m.v, 0, 1000);
      if (v === null || typeof m.hash !== 'string' || m.hash.length > 16) return null;
      const name = cleanName(m.name);
      if (name.length < 1) return null;
      if (m.token !== undefined && (typeof m.token !== 'string' || !/^[0-9a-f]{48}$/.test(m.token))) return null;
      return { t: 'hello', v, name, hash: m.hash, ...(m.token ? { token: m.token as string } : {}) };
    }
    case 'ping': {
      const n = int(m.n, 0, 2 ** 31);
      return n === null ? null : { t: 'ping', n };
    }
    case 'create':
    case 'leave':
    case 'start':
      return { t: m.t };
    case 'join':
      return typeof m.code === 'string' && ALPHA.test(m.code.toUpperCase()) ? { t: 'join', code: m.code.toUpperCase() } : null;
    case 'hero':
      return HERO_IDS.includes(m.hero as HeroId) ? { t: 'hero', hero: m.hero as HeroId } : null;
    case 'team':
      return m.team === 0 || m.team === 1 ? { t: 'team', team: m.team } : null;
    case 'ready':
      return typeof m.ready === 'boolean' ? { t: 'ready', ready: m.ready } : null;
    case 'cfg': {
      const cfg = parseRoomCfg(m.cfg);
      return cfg ? { t: 'cfg', cfg } : null;
    }
    case 'in': {
      if (!Array.isArray(m.frames) || m.frames.length < 1 || m.frames.length > 8) return null;
      const frames: WireInput[] = [];
      for (const f of m.frames) {
        if (!f || typeof f !== 'object') return null;
        const q = f as Record<string, unknown>,
          s = int(q.s, 0, 2 ** 31),
          mx = fin(q.mx, -1.01, 1.01),
          my = fin(q.my, -1.01, 1.01),
          ax = fin(q.ax, -1.01, 1.01),
          ay = fin(q.ay, -1.01, 1.01),
          h = int(q.h, 0, HELD_ALL),
          p = int(q.p, 0, PRESS_ALL);
        if (s === null || mx === null || my === null || ax === null || ay === null || h === null || p === null) return null;
        frames.push({ s, mx, my, ax, ay, h, p });
      }
      return { t: 'in', frames };
    }
    default:
      return null;
  }
}
export const maxHumans = (mode: ModeId) => MODE_SIZE[mode] * 2;

// ---- compact snapshots ------------------------------------------------------------------------------------------------
type PN = Exclude<keyof PV, 'idx' | 'team' | 'hero' | 'name' | 'human' | 'abCd'>;
const NUM: PN[] = [
  'form',
  'formT',
  'x',
  'y',
  'vx',
  'vy',
  'fx',
  'fy',
  'aimX',
  'aimY',
  'energy',
  'windT',
  'contactT',
  'strikeKind',
  'charge',
  'dashT',
  'stagger',
  'abilDx',
  'abilDy',
  'resonance',
  'formReady',
  'tier',
  'sigCd',
  'strikeCd',
  'dashCd',
  'buf',
  'bufT',
  'lastPing',
  'pingAge',
  'magT',
  'magArm',
  'fakeT',
  'fin',
  'heldT',
  'air',
  'alt',
  'airT',
  'climb',
  'holdT',
  'rush',
  'sonic',
  'fadeT',
  'slideT',
  'slideCd',
  'slideV',
  'slideDx',
  'slideDy',
  'slideAgo',
  'wallT',
  'wallX',
  'wallY',
  'ko',
  'koImm',
  'resetCd',
  'recover',
  'chain',
  'chainSeen',
  'chainT',
];
/** kept to two decimals; everything else needs one */
const FINE: ReadonlySet<PN> = new Set([
  'aimX',
  'aimY',
  'fx',
  'fy',
  'alt',
  'heldT',
  'climb',
  'rush',
  'slideCd',
  'slideDx',
  'slideDy',
  'wallX',
  'wallY',
  'koImm',
  'recover',
  'chainT',
]);
const BOOL: PN[] = ['boosting', 'charging', 'active', 'disconnected', 'flyPaid'];
const r1 = (v: number) => Math.round(v * 10) / 10,
  r2 = (v: number) => Math.round(v * 100) / 100;
export interface CompactView {
  tk: number;
  ph: string;
  pt: number;
  ck: number;
  ot: number;
  sc: [number, number];
  p: (number | string)[][];
  c: number[];
  pd: number[];
  z: unknown[];
  f: unknown[];
  fm: unknown[];
  so: RView['so'];
  w: number;
  er: string;
}
const roundDeep = (o: unknown): unknown =>
  typeof o === 'number'
    ? r1(o)
    : Array.isArray(o)
      ? o.map(roundDeep)
      : o && typeof o === 'object'
        ? Object.fromEntries(Object.entries(o as Record<string, unknown>).map(([k, v]) => [k, roundDeep(v)]))
        : o;
export function compactView(rv: RView): CompactView {
  return {
    tk: rv.tick,
    ph: rv.phase,
    pt: rv.phaseT,
    ck: rv.clock,
    ot: rv.ot ? 1 : 0,
    sc: rv.score,
    so: rv.so,
    w: rv.winner,
    er: rv.endReason,
    p: rv.players.map(p => [
      ...NUM.map(k => (FINE.has(k) ? r2(p[k] as number) : r1(p[k] as number))),
      ...BOOL.map(k => (p[k] ? 1 : 0)),
      p.abilKind,
      p.abCd[0],
      p.abCd[1],
    ]),
    c: [
      r1(rv.core.x),
      r1(rv.core.y),
      r1(rv.core.vx),
      r1(rv.core.vy),
      r2(rv.core.spin),
      r1(rv.core.z),
      rv.core.heat ? HERO_IDS.indexOf(rv.core.heat) : -1,
      rv.core.heatP,
      rv.core.holder,
      rv.core.fin ? 1 : 0,
      rv.core.lively ? 1 : 0,
      rv.core.loose ? 1 : 0,
      rv.core.deck,
      r2(rv.core.alt),
      rv.core.skyT,
    ],
    pd: rv.pads,
    z: roundDeep(rv.zones) as unknown[],
    f: roundDeep(rv.fields) as unknown[],
    fm: roundDeep(rv.fams) as unknown[],
  };
}
export interface RosterEntry {
  idx: number;
  team: 0 | 1;
  hero: HeroId;
  name: string;
  human: boolean;
}
export function expandView(k: CompactView, roster: RosterEntry[]): RView {
  const players = roster.map((r, i) => {
    const row = k.p[i] ?? [],
      pv = { idx: r.idx, team: r.team, hero: r.hero, name: r.name, human: r.human } as unknown as Record<string, unknown>;
    NUM.forEach((key, j) => {
      pv[key] = Number(row[j]) || 0;
    });
    BOOL.forEach((key, j) => {
      pv[key] = !!row[NUM.length + j];
    });
    pv.abilKind = String(row[NUM.length + BOOL.length] ?? '');
    pv.abCd = [Number(row[NUM.length + BOOL.length + 1]) || 0, Number(row[NUM.length + BOOL.length + 2]) || 0];
    return pv as unknown as PV;
  });
  return {
    tick: k.tk,
    phase: k.ph as RView['phase'],
    phaseT: k.pt,
    clock: k.ck,
    ot: !!k.ot,
    score: k.sc,
    players,
    core: {
      x: k.c[0],
      y: k.c[1],
      vx: k.c[2],
      vy: k.c[3],
      spin: k.c[4],
      z: k.c[5] ?? 0,
      heat: HERO_IDS[k.c[6]] ?? '',
      heatP: k.c[7] ?? -1,
      holder: k.c[8] ?? -1,
      fin: !!k.c[9],
      lively: !!k.c[10],
      loose: !!k.c[11],
      deck: k.c[12] ?? 0,
      alt: k.c[13] ?? 0,
      skyT: k.c[14] ?? 0,
    },
    pads: k.pd,
    zones: k.z as RView['zones'],
    fields: k.f as RView['fields'],
    fams: k.fm as RView['fams'],
    so: k.so,
    winner: k.w as RView['winner'],
    endReason: k.er,
  };
}
