/** Convergence profile: its own versioned key (normal, ?qa=1 in dev, ?unlock=all), never read or written by another mode. Invalid data is quarantined and replaced with defaults. No permanent stat boosts live here: only settings and trial records. */
import { browserKV as sharedKV, profileKey } from '../../core/profileStore';
import { DIFFICULTIES, type Difficulty } from '../core/ai';
import {
  blankProgress,
  MILESTONE,
  LESSON_IDS,
  HISTORY_MAX,
  AWARDED_MAX,
  DISCOVER_MAX,
  type ArenaId as PArena,
  type LessonId,
  type MatchRecord,
  type Progress,
} from '../core/progress';

export const SAVE_VERSION = 2,
  SAVE_KEY = 'kyntraze-convergence-v1',
  QA_KEY = 'kyntraze-convergence-v1-qa',
  UNLOCK_ALL_KEY = 'kyntraze-convergence-v1-unlockall',
  SIZE_LIMIT = 100_000;
export type Speed = 1 | 1.5 | 2;
export type PrepTimer = 'standard' | 'long' | 'off';
export type ArenaId = PArena;
export const ARENAS: ArenaId[] = ['gloam', 'ashen', 'aether', 'paradox'];
export interface Settings {
  master: number;
  music: number;
  sfx: number;
  mute: boolean;
  reducedEffects: boolean;
  reducedMotion: boolean;
  speed: Speed;
  prepTimer: PrepTimer;
  hints: boolean;
  arena: ArenaId;
}
export interface TrialRecord {
  played: number;
  won: number;
  lost: number;
  bestIntegrity: number | null;
  lastSeed: number | null;
}
/** a private, unranked note about one online table: never a leaderboard entry and never a reward */
export interface OnlineNote {
  id: string;
  receipt: string;
  place: number;
  humans: number;
  rounds: number;
  difficulty: Difficulty;
  arena: ArenaId;
  ts: number;
}
export const ONLINE_MAX = 30;
export interface ConvergenceProfile {
  v: 2;
  settings: Settings;
  trial: TrialRecord;
  progress: Progress;
  online: OnlineNote[];
}
export const defaultSettings = (): Settings => ({
  master: 0.8,
  music: 0.5,
  sfx: 0.8,
  mute: false,
  reducedEffects: false,
  reducedMotion: false,
  speed: 1,
  prepTimer: 'standard',
  hints: true,
  arena: 'aether',
});
export const blankProfile = (): ConvergenceProfile => ({
  v: 2,
  settings: defaultSettings(),
  trial: { played: 0, won: 0, lost: 0, bestIntegrity: null, lastSeed: null },
  progress: blankProgress(),
  online: [],
});
const num = (x: unknown, lo: number, hi: number, d: number) =>
  typeof x === 'number' && Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d;
const bool = (x: unknown, d: boolean) => (typeof x === 'boolean' ? x : d);
/** Unknown or damaged fields fall back to defaults field by field; a wrong version or a non-object is rejected. */
export function parseProfile(text: string): { ok: true; profile: ConvergenceProfile } | { ok: false; why: string } {
  if (text.length > SIZE_LIMIT) return { ok: false, why: 'too large' };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, why: 'not valid JSON' };
  }
  if (!raw || typeof raw !== 'object') return { ok: false, why: 'not a profile' };
  const r = raw as Record<string, unknown>;
  if (r.v !== SAVE_VERSION && r.v !== 1) return { ok: false, why: 'unknown version' };
  const d = defaultSettings(),
    s = (r.settings && typeof r.settings === 'object' ? r.settings : {}) as Record<string, unknown>,
    t = (r.trial && typeof r.trial === 'object' ? r.trial : {}) as Record<string, unknown>;
  return {
    ok: true,
    profile: {
      v: 2,
      progress: parseProgress(r.progress),
      online: parseOnline(r.online),
      settings: {
        master: num(s.master, 0, 1, d.master),
        music: num(s.music, 0, 1, d.music),
        sfx: num(s.sfx, 0, 1, d.sfx),
        mute: bool(s.mute, d.mute),
        reducedEffects: bool(s.reducedEffects, d.reducedEffects),
        reducedMotion: bool(s.reducedMotion, d.reducedMotion),
        speed: s.speed === 1.5 || s.speed === 2 ? s.speed : 1,
        prepTimer: s.prepTimer === 'long' || s.prepTimer === 'off' ? s.prepTimer : 'standard',
        hints: bool(s.hints, d.hints),
        arena: ARENAS.includes(s.arena as ArenaId) ? (s.arena as ArenaId) : d.arena,
      },
      trial: {
        played: num(t.played, 0, 1e6, 0) | 0,
        won: num(t.won, 0, 1e6, 0) | 0,
        lost: num(t.lost, 0, 1e6, 0) | 0,
        bestIntegrity: t.bestIntegrity === null ? null : num(t.bestIntegrity, 0, 80, 0),
        lastSeed: t.lastSeed === null ? null : num(t.lastSeed, 0, 4294967295, 0),
      },
    },
  };
}
const strs = (x: unknown, max: number, ok: (s: string) => boolean = () => true): string[] =>
  Array.isArray(x) ? [...new Set(x.filter((v): v is string => typeof v === 'string' && v.length <= 40 && ok(v)))].slice(0, max) : [];
const BANNER_IDS = ['none', 'dawn', 'gilded', 'ashen_wolf', 'ascendant'],
  CREST_IDS = ['none', 'scholar', 'ember', 'verdant', 'bastion', 'veteran'];
function parseRecord(x: unknown): MatchRecord | null {
  if (!x || typeof x !== 'object') return null;
  const r = x as Record<string, unknown>;
  if (typeof r.id !== 'string' || r.id.length > 60) return null;
  return {
    id: r.id,
    seed: Math.floor(num(r.seed, 0, 4294967295, 0)),
    difficulty: DIFFICULTIES.includes(r.difficulty as Difficulty) ? (r.difficulty as Difficulty) : 'initiate',
    arena: ARENAS.includes(r.arena as ArenaId) ? (r.arena as ArenaId) : 'aether',
    place: num(r.place, 1, 8, 8) | 0,
    rounds: num(r.rounds, 0, 40, 0) | 0,
    integrity: num(r.integrity, 0, 80, 0) | 0,
    wins: num(r.wins, 0, 40, 0) | 0,
    losses: num(r.losses, 0, 40, 0) | 0,
    heroes: strs(r.heroes, 4),
    bestUnit: typeof r.bestUnit === 'string' && r.bestUnit.length < 40 ? r.bestUnit : null,
    topTrait: typeof r.topTrait === 'string' && r.topTrait.length < 40 ? r.topTrait : 'none',
    traitTiers: num(r.traitTiers, 0, 20, 0) | 0,
    damage: num(r.damage, 0, 1e7, 0) | 0,
    rank3: num(r.rank3, 0, 32, 0) | 0,
    forms: num(r.forms, 0, 999, 0) | 0,
    fusions: num(r.fusions, 0, 999, 0) | 0,
    ts: num(r.ts, 0, 8.64e15, 0),
    field: strs(r.field, 8),
  };
}
function parseOnline(x: unknown): OnlineNote[] {
  const seen = new Set<string>(),
    out: OnlineNote[] = [];
  for (const v of Array.isArray(x) ? x : []) {
    if (!v || typeof v !== 'object') continue;
    const r = v as Record<string, unknown>;
    if (
      typeof r.id !== 'string' ||
      !/^cvo-[0-9a-f]{10}-[\w.-]{1,24}$/.test(r.id) ||
      seen.has(r.id) ||
      typeof r.receipt !== 'string' ||
      !/^[0-9a-f]{24}$/.test(r.receipt)
    )
      continue;
    seen.add(r.id);
    out.push({
      id: r.id,
      receipt: r.receipt,
      place: num(r.place, 1, 8, 8) | 0,
      humans: num(r.humans, 1, 8, 1) | 0,
      rounds: num(r.rounds, 0, 40, 0) | 0,
      difficulty: DIFFICULTIES.includes(r.difficulty as Difficulty) ? (r.difficulty as Difficulty) : 'adept',
      arena: ARENAS.includes(r.arena as ArenaId) ? (r.arena as ArenaId) : 'aether',
      ts: num(r.ts, 0, 8.64e15, 0),
    });
  }
  return out.slice(0, ONLINE_MAX);
}
function parseProgress(x: unknown): Progress {
  const b = blankProgress();
  if (!x || typeof x !== 'object') return b;
  const r = x as Record<string, unknown>,
    d = (r.discovered && typeof r.discovered === 'object' ? r.discovered : {}) as Record<string, unknown>,
    a = (r.academy && typeof r.academy === 'object' ? r.academy : {}) as Record<string, unknown>;
  const history = (Array.isArray(r.history) ? r.history : [])
      .map(parseRecord)
      .filter((h): h is MatchRecord => !!h)
      .slice(0, HISTORY_MAX),
    academy: Progress['academy'] = {};
  for (const id of LESSON_IDS) {
    const v = a[id] as Record<string, unknown> | undefined;
    if (v && typeof v === 'object' && v.done === true) academy[id] = { done: true, goals: num(v.goals, 0, 20, 0) | 0 };
  }
  return {
    played: num(r.played, 0, 1e6, 0) | 0,
    top4: num(r.top4, 0, 1e6, 0) | 0,
    firstPlaces: num(r.firstPlaces, 0, 1e6, 0) | 0,
    best: r.best === null || r.best === undefined ? null : num(r.best, 1, 8, 8) | 0,
    history,
    awarded: strs(r.awarded, AWARDED_MAX),
    academy,
    lastLesson: LESSON_IDS.includes(r.lastLesson as LessonId) ? (r.lastLesson as LessonId) : null,
    discovered: {
      units: strs(d.units, DISCOVER_MAX),
      traits: strs(d.traits, DISCOVER_MAX),
      relics: strs(d.relics, DISCOVER_MAX),
      doctrines: strs(d.doctrines, DISCOVER_MAX),
    },
    badges: strs(r.badges, 12, id => id in MILESTONE),
    difficulty: DIFFICULTIES.includes(r.difficulty as Difficulty) ? (r.difficulty as Difficulty) : b.difficulty,
    banner: BANNER_IDS.includes(r.banner as string) ? (r.banner as string) : 'none',
    crest: CREST_IDS.includes(r.crest as string) ? (r.crest as string) : 'none',
    seen: strs(r.seen, 20),
  };
}
/** Exports only the profile's own data; import re-validates every field, never trusts ids or sizes, and replaces after confirmation in the UI. */
export const exportProfile = (p: ConvergenceProfile): string => JSON.stringify(p, null, 1);
export function importProfile(text: string): ConvergenceProfile | null {
  const r = parseProfile(text);
  return r.ok ? r.profile : null;
}
export interface KV {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem?(k: string): void;
}
export const browserKV = (): KV => sharedKV();
/** removes exactly this profile's own keys (the save, its backup and its quarantine copy) and nothing else */
export function clearProfile(kv: KV, key = activeKey()): void {
  for (const k of [key, `${key}.bak`, `${key}.quarantine`]) {
    try {
      kv.removeItem ? kv.removeItem(k) : kv.setItem(k, '');
    } catch {
      /* storage blocked */
    }
  }
}
export function activeKey(): string {
  return profileKey({ normal: SAVE_KEY, unlockall: UNLOCK_ALL_KEY, qa: QA_KEY });
}
export function loadProfile(kv: KV, key = activeKey()): ConvergenceProfile {
  const read = (k: string) => {
    try {
      const t = kv.getItem(k);
      if (!t) return null;
      const r = parseProfile(t);
      if (r.ok) return r.profile;
      kv.setItem(`${k}.quarantine`, t.slice(0, SIZE_LIMIT));
      return null;
    } catch {
      return null;
    }
  };
  return read(key) ?? read(`${key}.bak`) ?? blankProfile();
}
export function writeProfile(kv: KV, p: ConvergenceProfile, key = activeKey()): boolean {
  try {
    const text = JSON.stringify(p),
      old = kv.getItem(key);
    if (old && parseProfile(old).ok) kv.setItem(`${key}.bak`, old);
    kv.setItem(key, text);
    return kv.getItem(key) === text;
  } catch {
    return false;
  }
}
