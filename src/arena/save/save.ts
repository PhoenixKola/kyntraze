/** Arena profile: own versioned key (normal, ?qa=1 in dev, ?unlock=all fixture), backup and quarantine copies, size limit, strict sanitising on load and import. Never reads or writes another mode's key. */
import { STORES, profileKey, type KV } from '../../core/profileStore';
import { saveSlot } from '../../core/saveSlot';
import { boolOr as bool, numberOr as num, recordOr as rec } from '../../core/valid';
export { browserKV, type KV } from '../../core/profileStore';
import { COSMETICS, FREE_COSMETICS, MILESTONES, isArena, type ArenaId } from '../content/progression';
import { DEFAULT_BINDINGS, type Action, type Bindings } from '../presentation/input';
import { DEFAULT_LEVELS } from '../presentation/audio';
import { DRILLS } from '../core/drills';
import { isRule, type SpecialRule } from '../core/special';
import { HERO_IDS, type Difficulty, type HeroId, type ModeId } from '../core/types';

export const SAVE_VERSION = 1,
  SAVE_KEY = STORES.arena.normal,
  QA_KEY = STORES.arena.qa,
  UNLOCK_ALL_KEY = STORES.arena.unlockall,
  SIZE_LIMIT = 300_000;
export function activeKey(): string {
  return profileKey(STORES.arena);
}

export interface Settings {
  master: number;
  music: number;
  sfx: number;
  ui: number;
  muted: boolean;
  shake: boolean;
  reducedFx: boolean;
  reducedMotion: boolean;
  colorblind: boolean;
  hints: boolean;
  follow: boolean;
  replays: boolean /** light help with the aim of strikes */;
  aimHelp: boolean;
  /** the wings, tails and cloaks of the forms on the pitch */ regalia: boolean;
  coreSkin: number;
  trail: number;
  banner: number;
  emblem: number;
  celebration: number;
  bindings: Bindings;
  textLarge: boolean;
  hideCosmetics: boolean;
}
export interface Setup {
  mode: ModeId;
  hero: HeroId;
  arena: ArenaId;
  difficulty: Difficulty;
  duration: number;
  goalLimit: number;
  colorblind?: boolean;
  mate: HeroId | null;
  mate2: HeroId | null;
  p2: boolean;
  /** a special rule, or none */ rule?: SpecialRule;
  clubName: string;
  crest: number;
}
export interface RecordRow {
  id: string;
  at: number;
  kind: 'quick' | 'cup' | 'online' | 'private';
  mode: ModeId;
  score: [number, number];
  winner: -1 | 0 | 1;
  hero: HeroId;
  goals: number;
  assists: number;
  saves: number;
  shots: number;
  passes: number;
  reason: string;
  arena: string;
  overtime: boolean;
  rule?: SpecialRule;
  abandoned?: boolean;
}
export interface Totals {
  matches: number;
  wins: number;
  draws: number;
  losses: number;
  goals: number;
  assists: number;
  saves: number;
  shots: number;
  passes: number;
  forms: number;
  finalForms: number;
  cupsFinished: number;
  cupsWon: number;
  byHero: Record<string, number>;
  byMode: Record<string, number>;
  maxDeficitWin: number;
  practiceMinutes: number;
  drillRuns: number;
}
export interface Medal {
  medal: 0 | 1 | 2 | 3;
  best: number;
  runs: number;
}
export interface CupHistory {
  id: string;
  at: number;
  placement: number;
  champion: boolean;
  difficulty: Difficulty;
  points: number;
}
export interface Profile {
  v: 1;
  settings: Settings;
  setup: Setup;
  totals: Totals;
  records: RecordRow[];
  milestones: Record<string, number>;
  owned: string[];
  drills: Record<string, Medal>;
  cup: unknown | null;
  cupHistory: CupHistory[];
  online: { id: string; at: number; won: boolean; score: [number, number]; mode: ModeId; abandoned: boolean }[];
  seen: string[];
  created: number;
  fixture?: true;
}
export const defaultSettings = (): Settings => ({
  ...DEFAULT_LEVELS,
  shake: true,
  reducedFx: false,
  reducedMotion: false,
  colorblind: false,
  hints: true,
  follow: true,
  replays: true,
  aimHelp: true,
  regalia: false,
  coreSkin: 0,
  trail: 0,
  banner: 0,
  emblem: 0,
  celebration: 0,
  bindings: JSON.parse(JSON.stringify(DEFAULT_BINDINGS)) as Bindings,
  textLarge: false,
  hideCosmetics: false,
});
const defaultSetup = (): Setup => ({
  mode: '3v3',
  hero: 'kai',
  arena: 'aetherfall',
  difficulty: 'adept',
  duration: 300,
  goalLimit: 0,
  mate: null,
  mate2: null,
  p2: false,
  clubName: 'Your Club',
  crest: 0,
});
const emptyTotals = (): Totals => ({
  matches: 0,
  wins: 0,
  draws: 0,
  losses: 0,
  goals: 0,
  assists: 0,
  saves: 0,
  shots: 0,
  passes: 0,
  forms: 0,
  finalForms: 0,
  cupsFinished: 0,
  cupsWon: 0,
  byHero: {},
  byMode: {},
  maxDeficitWin: 0,
  practiceMinutes: 0,
  drillRuns: 0,
});
export const blankProfile = (): Profile => ({
  v: 1,
  settings: defaultSettings(),
  setup: defaultSetup(),
  totals: emptyTotals(),
  records: [],
  milestones: {},
  owned: [...FREE_COSMETICS],
  drills: {},
  cup: null,
  cupHistory: [],
  online: [],
  seen: [],
  created: Date.now(),
});
export const fixtureProfile = (): Profile => ({
  ...blankProfile(),
  owned: COSMETICS.map(c => c.id),
  milestones: Object.fromEntries(MILESTONES.map(m => [m.id, 1])),
  drills: Object.fromEntries(DRILLS.map(d => [d.id, { medal: 3 as const, best: 20, runs: 1 }])),
  fixture: true,
});

const pick = <T extends string>(x: unknown, all: readonly T[], d: T): T =>
  typeof x === 'string' && (all as readonly string[]).includes(x) ? (x as T) : d;
const hero = (x: unknown, d: HeroId) => pick(x, HERO_IDS, d);
const numMap = (x: unknown, max = 1e7): Record<string, number> => {
  const o: Record<string, number> = {};
  for (const [k, v] of Object.entries(rec(x)).slice(0, 60))
    if (typeof v === 'number' && Number.isFinite(v)) o[k.slice(0, 40)] = Math.min(max, Math.max(0, v));
  return o;
};
function bindings(x: unknown): Bindings {
  const r = rec(x),
    out = JSON.parse(JSON.stringify(DEFAULT_BINDINGS)) as Bindings;
  for (const a of Object.keys(out) as Action[]) {
    const v = r[a];
    if (Array.isArray(v)) {
      const keys = v.filter((s): s is string => typeof s === 'string' && /^[A-Za-z0-9]{1,16}$/.test(s)).slice(0, 3);
      if (keys.length) out[a] = keys;
    }
  }
  if (!r.slide) {
    // the right mouse button used to pass and now slides; keys the player chose themselves stay as they are
    const taken = (k: string, but: Action) => (Object.keys(out) as Action[]).some(a => a !== but && !!r[a] && out[a].includes(k)),
      ping = out.ping.join() === 'KeyC' && !taken('KeyG', 'ping');
    if (ping) out.ping = ['KeyG'];
    out.pass = out.pass.filter(k => k !== 'Mouse2');
    if (out.pass.join() === 'KeyK' || !out.pass.length) {
      const key = ['KeyC', 'KeyH', 'KeyB', 'KeyT', 'KeyU'].find(k => !taken(k, 'pass'));
      if (key) out.pass.unshift(key);
    }
  }
  // saves from before this action existed may already use its key for something else
  const late = (['flick', 'magnet', 'slide'] as const).filter(a => !r[a]),
    used = new Set((Object.keys(out) as Action[]).filter(a => !(late as readonly Action[]).includes(a)).flatMap(a => out[a]));
  for (const a of late) {
    const own = DEFAULT_BINDINGS[a].find(k => !k.startsWith('Mouse')) ?? '',
      key = [own, 'KeyV', 'KeyC', 'KeyX', 'KeyB', 'KeyG', 'KeyT', 'KeyZ'].find(k => !used.has(k)) ?? own;
    out[a] = a === 'slide' && !used.has('Mouse2') ? ['Mouse2', key] : [key];
    used.add(key);
  }
  return out;
}
export function parseProfile(text: string): { ok: true; profile: Profile } | { ok: false; why: string } {
  if (text.length > SIZE_LIMIT) return { ok: false, why: 'too large' };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, why: 'not valid JSON' };
  }
  const r = rec(raw);
  if (r.v !== SAVE_VERSION) return { ok: false, why: 'unknown version' };
  const s = rec(r.settings),
    d = defaultSettings(),
    su = rec(r.setup),
    ds = defaultSetup(),
    t = rec(r.totals),
    et = emptyTotals();
  const settings: Settings = {
    master: num(s.master, 0, 1, d.master),
    music: num(s.music, 0, 1, d.music),
    sfx: num(s.sfx, 0, 1, d.sfx),
    ui: num(s.ui, 0, 1, d.ui),
    muted: bool(s.muted, false),
    shake: bool(s.shake, true),
    reducedFx: bool(s.reducedFx, false),
    reducedMotion: bool(s.reducedMotion, false),
    colorblind: bool(s.colorblind, false),
    hints: bool(s.hints, true),
    follow: bool(s.follow, true),
    replays: bool(s.replays, true),
    aimHelp: bool(s.aimHelp, true),
    regalia: bool(s.regalia, false),
    coreSkin: Math.round(num(s.coreSkin, 0, 3, 0)),
    trail: Math.round(num(s.trail, 0, 3, 0)),
    banner: Math.round(num(s.banner, 0, 3, 0)),
    emblem: Math.round(num(s.emblem, 0, 3, 0)),
    celebration: Math.round(num(s.celebration, 0, 3, 0)),
    bindings: bindings(s.bindings),
    textLarge: bool(s.textLarge, false),
    hideCosmetics: bool(s.hideCosmetics, false),
  };
  const setup: Setup = {
    mode: pick(su.mode, ['3v3', '2v2', '1v1', 'practice'] as const, '3v3'),
    hero: hero(su.hero, 'kai'),
    arena: isArena(su.arena) ? su.arena : ds.arena,
    difficulty: pick(su.difficulty, ['initiate', 'adept', 'ascendant'] as const, 'adept'),
    duration: [120, 180, 300, 420, 600].includes(su.duration as number) ? (su.duration as number) : 300,
    goalLimit: [0, 3, 5].includes(su.goalLimit as number) ? (su.goalLimit as number) : 0,
    mate: su.mate ? hero(su.mate, 'ren') : null,
    mate2: su.mate2 ? hero(su.mate2, 'sora') : null,
    p2: bool(su.p2, false),
    rule: isRule(su.rule) ? su.rule : undefined,
    clubName: typeof su.clubName === 'string' ? su.clubName.trim().slice(0, 18) || ds.clubName : ds.clubName,
    crest: Math.round(num(su.crest, 0, 7, 0)),
  };
  const totals: Totals = {
    ...et,
    ...Object.fromEntries((Object.keys(et) as (keyof Totals)[]).filter(k => typeof et[k] === 'number').map(k => [k, num(t[k], 0, 1e8, 0)])),
    byHero: numMap(t.byHero),
    byMode: numMap(t.byMode),
  } as Totals;
  const records: RecordRow[] = (Array.isArray(r.records) ? r.records : [])
    .slice(0, 60)
    .map(x => {
      const q = rec(x),
        sc = Array.isArray(q.score) ? q.score : [0, 0];
      return {
        id: String(q.id ?? '').slice(0, 40),
        at: num(q.at, 0, 4e12, 0),
        kind: pick(q.kind, ['quick', 'cup', 'online', 'private'] as const, 'quick'),
        mode: pick(q.mode, ['3v3', '2v2', '1v1', 'practice'] as const, '3v3'),
        score: [num(sc[0], 0, 99, 0), num(sc[1], 0, 99, 0)] as [number, number],
        winner: (q.winner === 0 ? 0 : q.winner === 1 ? 1 : -1) as -1 | 0 | 1,
        hero: hero(q.hero, 'kai'),
        goals: num(q.goals, 0, 99, 0),
        assists: num(q.assists, 0, 99, 0),
        saves: num(q.saves, 0, 99, 0),
        shots: num(q.shots, 0, 99, 0),
        passes: num(q.passes, 0, 99, 0),
        reason: String(q.reason ?? '').slice(0, 20),
        arena: String(q.arena ?? '').slice(0, 16),
        overtime: bool(q.overtime, false),
        rule: isRule(q.rule) ? q.rule : undefined,
        abandoned: q.abandoned === true || undefined,
      };
    })
    .filter(x => x.id);
  const ms: Record<string, number> = {};
  for (const m of MILESTONES) {
    const v = rec(r.milestones)[m.id];
    if (typeof v === 'number') ms[m.id] = v;
  }
  const owned = new Set<string>(FREE_COSMETICS);
  for (const id of Array.isArray(r.owned) ? r.owned : []) if (COSMETICS.some(c => c.id === id)) owned.add(id as string);
  for (const m of MILESTONES) if (ms[m.id] !== undefined && m.reward) owned.add(m.reward);
  const drills: Record<string, Medal> = {};
  for (const [k, v] of Object.entries(rec(r.drills)).slice(0, 60)) {
    const q = rec(v);
    drills[k.slice(0, 24)] = {
      medal: Math.round(num(q.medal, 0, 3, 0)) as 0 | 1 | 2 | 3,
      best: num(q.best, 0, 9999, 0),
      runs: Math.round(num(q.runs, 0, 9999, 0)),
    };
  }
  const hist: CupHistory[] = (Array.isArray(r.cupHistory) ? r.cupHistory : []).slice(0, 20).map(x => {
    const q = rec(x);
    return {
      id: String(q.id ?? '').slice(0, 30),
      at: num(q.at, 0, 4e12, 0),
      placement: Math.round(num(q.placement, 1, 6, 6)),
      champion: bool(q.champion, false),
      difficulty: pick(q.difficulty, ['initiate', 'adept', 'ascendant'] as const, 'adept'),
      points: num(q.points, 0, 15, 0),
    };
  });
  const online = (Array.isArray(r.online) ? r.online : [])
    .slice(0, 20)
    .map(x => {
      const q = rec(x),
        sc = Array.isArray(q.score) ? q.score : [0, 0];
      return {
        id: String(q.id ?? '').slice(0, 40),
        at: num(q.at, 0, 4e12, 0),
        won: bool(q.won, false),
        score: [num(sc[0], 0, 99, 0), num(sc[1], 0, 99, 0)] as [number, number],
        mode: pick(q.mode, ['3v3', '2v2', '1v1', 'practice'] as const, '3v3'),
        abandoned: bool(q.abandoned, false),
      };
    })
    .filter(x => x.id);
  const seen = (Array.isArray(r.seen) ? r.seen : [])
    .filter((x): x is string => typeof x === 'string')
    .slice(-120)
    .map(x => x.slice(0, 40));
  return {
    ok: true,
    profile: {
      v: 1,
      settings,
      setup,
      totals,
      records,
      milestones: ms,
      owned: [...owned],
      drills,
      cup: r.cup && typeof r.cup === 'object' ? r.cup : null,
      cupHistory: hist,
      online,
      seen,
      created: num(r.created, 0, 4e12, Date.now()),
      fixture: r.fixture === true || undefined,
    },
  };
}
const slot = saveSlot<Profile>({
  limit: SIZE_LIMIT,
  parse: text => {
    const r = parseProfile(text);
    return r.ok ? r.profile : null;
  },
});
export function loadProfile(kv: KV, key = activeKey()): Profile {
  const { value } = slot.load(kv, key);
  if (key !== UNLOCK_ALL_KEY) return value ?? blankProfile();
  return value ? { ...value, owned: COSMETICS.map(c => c.id), fixture: true } : fixtureProfile();
}
export const writeProfile = (kv: KV, p: Profile, key = activeKey()): boolean => slot.write(kv, p, key);
export const clearProfile = (kv: KV, key = activeKey()): void => slot.clear(kv, key);
export const exportProfile = (p: Profile) => JSON.stringify(p);
export const importProfile = (text: string): Profile | null => {
  const r = parseProfile(text);
  return r.ok ? r.profile : null;
};
