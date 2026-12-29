/** B59 cosmetic progression: twelve milestones, once-only match awards, records derived from stored results. Nothing here touches power: rewards are arena skins, banners and crests. Pure functions over the profile data so they can be tested without a browser. */
import type { Difficulty } from './ai';

export type ArenaId = 'gloam' | 'ashen' | 'aether' | 'paradox';
export const LESSON_IDS = ['recruit', 'formation', 'economy', 'traits', 'awakening', 'loop'] as const;
export type LessonId = (typeof LESSON_IDS)[number];
export interface MatchRecord {
  id: string;
  seed: number;
  difficulty: Difficulty;
  arena: ArenaId;
  place: number;
  rounds: number;
  integrity: number;
  wins: number;
  losses: number;
  heroes: string[];
  bestUnit: string | null;
  topTrait: string;
  traitTiers: number;
  damage: number;
  rank3: number;
  forms: number;
  fusions: number;
  ts: number;
  field: string[];
  /** a tournament of the short kind */ short?: true;
}
export interface Progress {
  played: number;
  top4: number;
  firstPlaces: number;
  best: number | null;
  history: MatchRecord[];
  awarded: string[];
  academy: Partial<Record<LessonId, { done: true; goals: number }>>;
  lastLesson: LessonId | null;
  discovered: { units: string[]; traits: string[]; relics: string[]; doctrines: string[] };
  badges: string[];
  difficulty: Difficulty;
  banner: string;
  crest: string;
  seen: string[];
}
export const HISTORY_MAX = 60,
  AWARDED_MAX = 120,
  DISCOVER_MAX = 80;
export const blankProgress = (): Progress => ({
  played: 0,
  top4: 0,
  firstPlaces: 0,
  best: null,
  history: [],
  awarded: [],
  academy: {},
  lastLesson: null,
  discovered: { units: [], traits: [], relics: [], doctrines: [] },
  badges: [],
  difficulty: 'initiate',
  banner: 'none',
  crest: 'none',
  seen: [],
});

export type Cosmetic = { kind: 'arena'; id: ArenaId } | { kind: 'banner'; id: string } | { kind: 'crest'; id: string };
export interface Milestone {
  id: string;
  name: string;
  text: string;
  category: 'play' | 'skill' | 'learn' | 'build';
  reward: Cosmetic;
  icon: number;
  test: (p: Progress, last: MatchRecord | null) => boolean;
}
const hasHero = (r: MatchRecord) => r.heroes.length > 0;
export const MILESTONES: readonly Milestone[] = [
  {
    id: 'first_match',
    name: 'First Conduction',
    text: 'Finish a tournament.',
    category: 'play',
    reward: { kind: 'arena', id: 'gloam' },
    icon: 0,
    test: p => p.played >= 1,
  },
  {
    id: 'top_four',
    name: 'Into the Final Four',
    text: 'Place in the top four.',
    category: 'skill',
    reward: { kind: 'arena', id: 'ashen' },
    icon: 1,
    test: p => p.top4 >= 1,
  },
  {
    id: 'first_win',
    name: 'Convergence Reached',
    text: 'Win a tournament.',
    category: 'skill',
    reward: { kind: 'arena', id: 'paradox' },
    icon: 2,
    test: p => p.firstPlaces >= 1,
  },
  {
    id: 'academy',
    name: 'Graduate of the Academy',
    text: 'Complete all six lessons.',
    category: 'learn',
    reward: { kind: 'crest', id: 'scholar' },
    icon: 3,
    test: p => LESSON_IDS.every(l => p.academy[l]),
  },
  {
    id: 'awaken',
    name: 'Awakened',
    text: 'Watch one of your heroes awaken into a new form in a tournament fight.',
    category: 'build',
    reward: { kind: 'banner', id: 'dawn' },
    icon: 4,
    test: p => p.history.some(h => h.forms > 0),
  },
  {
    id: 'fuse',
    name: 'Celestial Fusion',
    text: 'See a hero and familiar fuse in one of your fights.',
    category: 'build',
    reward: { kind: 'crest', id: 'ember' },
    icon: 5,
    test: p => p.history.some(h => h.fusions > 0),
  },
  {
    id: 'rank3',
    name: 'Third Rank',
    text: 'Hold a rank 3 unit when a tournament ends or a fight is fought.',
    category: 'build',
    reward: { kind: 'banner', id: 'gilded' },
    icon: 6,
    test: p => p.history.some(h => h.rank3 > 0),
  },
  {
    id: 'rooted',
    name: 'Deep Roots',
    text: 'Finish with a trait at its second breakpoint or higher.',
    category: 'build',
    reward: { kind: 'crest', id: 'verdant' },
    icon: 7,
    test: p => p.history.some(h => h.traitTiers >= 2),
  },
  {
    id: 'heroless',
    name: 'No Hero Needed',
    text: 'Place top four fielding none of the heroes.',
    category: 'skill',
    reward: { kind: 'banner', id: 'ashen_wolf' },
    icon: 8,
    test: p => p.history.some(h => h.place <= 4 && !hasHero(h)),
  },
  {
    id: 'steadfast',
    name: 'Steadfast',
    text: 'Win a tournament with 40 or more Integrity left.',
    category: 'skill',
    reward: { kind: 'crest', id: 'bastion' },
    icon: 9,
    test: p => p.history.some(h => h.place === 1 && h.integrity >= 40),
  },
  {
    id: 'ascendant',
    name: 'Ascendant Rival',
    text: 'Place top four against Ascendant rivals.',
    category: 'skill',
    reward: { kind: 'banner', id: 'ascendant' },
    icon: 10,
    test: p => p.history.some(h => h.difficulty === 'ascendant' && h.place <= 4),
  },
  {
    id: 'veteran',
    name: 'Veteran',
    text: 'Finish ten tournaments.',
    category: 'play',
    reward: { kind: 'crest', id: 'veteran' },
    icon: 11,
    test: p => p.played >= 10,
  },
];
export const MILESTONE = Object.fromEntries(MILESTONES.map(m => [m.id, m])) as Record<string, Milestone>;
export const BANNERS = ['dawn', 'gilded', 'ashen_wolf', 'ascendant'] as const,
  CRESTS = ['scholar', 'ember', 'verdant', 'bastion', 'veteran'] as const;
const FREE_ARENA: ArenaId = 'aether';
export const COSMETIC_NAME: Record<string, string> = {
  dawn: 'Dawnbreak Banner',
  gilded: 'Gilded Rank Banner',
  ashen_wolf: 'Ashen Wolf Banner',
  ascendant: 'Ascendant Banner',
  scholar: 'Scholar Crest',
  ember: 'Ember Crest',
  verdant: 'Verdant Crest',
  bastion: 'Bastion Crest',
  veteran: 'Veteran Crest',
  none: 'None',
};

export function unlockedArenas(badges: readonly string[], all = false): ArenaId[] {
  const out: ArenaId[] = [FREE_ARENA];
  for (const m of MILESTONES) if (m.reward.kind === 'arena' && (all || badges.includes(m.id))) out.push(m.reward.id);
  return [...new Set(out)];
}
export const unlockedBanners = (badges: readonly string[], all = false): string[] => [
  'none',
  ...MILESTONES.filter(m => m.reward.kind === 'banner' && (all || badges.includes(m.id))).map(m => m.reward.id),
];
export const unlockedCrests = (badges: readonly string[], all = false): string[] => [
  'none',
  ...MILESTONES.filter(m => m.reward.kind === 'crest' && (all || badges.includes(m.id))).map(m => m.reward.id),
];

const dedupe = (a: string[], max: number) => [...new Set(a)].slice(0, max);
/** Awards one finished tournament exactly once, keyed by match id. Returns the new progress and the milestones earned by it; a repeated id changes nothing. */
export function awardMatch(p: Progress, rec: MatchRecord): { progress: Progress; earned: string[]; duplicate: boolean } {
  if (p.awarded.includes(rec.id) || p.history.some(h => h.id === rec.id)) return { progress: p, earned: [], duplicate: true };
  const q: Progress = {
    ...p,
    played: p.played + 1,
    top4: p.top4 + (rec.place <= 4 ? 1 : 0),
    firstPlaces: p.firstPlaces + (rec.place === 1 ? 1 : 0),
    best: p.best === null ? rec.place : Math.min(p.best, rec.place),
    history: [rec, ...p.history].slice(0, HISTORY_MAX),
    awarded: [rec.id, ...p.awarded].slice(0, AWARDED_MAX),
    difficulty: rec.difficulty,
  };
  return { ...grant(q, rec), duplicate: false };
}
export function awardLesson(p: Progress, id: LessonId, goals: number): { progress: Progress; earned: string[] } {
  const q: Progress = { ...p, academy: { ...p.academy, [id]: { done: true, goals } }, lastLesson: id };
  return grant(q, null);
}
function grant(q: Progress, last: MatchRecord | null): { progress: Progress; earned: string[] } {
  const earned = MILESTONES.filter(m => !q.badges.includes(m.id) && m.test(q, last)).map(m => m.id);
  return { progress: earned.length ? { ...q, badges: [...q.badges, ...earned] } : q, earned };
}
export function discover(p: Progress, kind: keyof Progress['discovered'], ids: readonly string[]): Progress {
  const cur = p.discovered[kind],
    next = dedupe([...cur, ...ids], DISCOVER_MAX);
  return next.length === cur.length ? p : { ...p, discovered: { ...p.discovered, [kind]: next } };
}

/** Records are always derived from the stored history, never from a separate guess. */
export function stats(p: Progress) {
  const h = p.history,
    n = h.length,
    avg = n ? h.reduce((a, r) => a + r.place, 0) / n : null;
  const byDiff: Record<string, { n: number; best: number }> = {};
  for (const r of h) {
    const v = (byDiff[r.difficulty] ??= { n: 0, best: 9 });
    v.n++;
    v.best = Math.min(v.best, r.place);
  }
  const heroUse: Record<string, number> = {};
  for (const r of h) for (const x of r.heroes) heroUse[x] = (heroUse[x] ?? 0) + 1;
  const traitUse: Record<string, number> = {};
  for (const r of h)
    if (r.topTrait !== 'none') {
      const k = r.topTrait.split(':')[0];
      traitUse[k] = (traitUse[k] ?? 0) + 1;
    }
  const top = (o: Record<string, number>) => Object.entries(o).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0]?.[0] ?? null;
  return {
    played: p.played,
    wins: p.firstPlaces,
    top4: p.top4,
    best: p.best,
    avgPlace: avg === null ? null : +avg.toFixed(2),
    byDiff,
    favoriteHero: top(heroUse),
    favoriteTrait: top(traitUse),
    noHeroRuns: h.filter(r => r.heroes.length === 0).length,
    totalDamage: h.reduce((a, r) => a + r.damage, 0),
  };
}
export const PAGE = 6;
export function pageOf<T>(a: readonly T[], page: number, size = PAGE): { items: T[]; pages: number; page: number } {
  const pages = Math.max(1, Math.ceil(a.length / size)),
    pg = Math.min(Math.max(0, page), pages - 1);
  return { items: a.slice(pg * size, pg * size + size), pages, page: pg };
}
