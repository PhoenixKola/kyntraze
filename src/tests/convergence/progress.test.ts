import { describe, expect, it } from 'vitest';
import {
  awardLesson,
  awardMatch,
  blankProgress,
  discover,
  MILESTONES,
  pageOf,
  unlockedArenas,
  unlockedBanners,
  unlockedCrests,
  LESSON_IDS,
  type MatchRecord,
} from '../../convergence/core/progress';
import {
  blankProfile,
  clearProfile,
  exportProfile,
  importProfile,
  loadProfile,
  parseProfile,
  writeProfile,
  type KV,
} from '../../convergence/save/save';
import { LESSONS, lessonMatch, lessonTournament } from '../../convergence/core/lessons';
import { newTournament, matchIdOf } from '../../convergence/core/tournament';

const rec = (o: Partial<MatchRecord> = {}): MatchRecord => ({
  id: 'm1',
  seed: 1,
  difficulty: 'adept',
  arena: 'aether',
  place: 3,
  rounds: 20,
  integrity: 30,
  wins: 8,
  losses: 6,
  heroes: [],
  bestUnit: null,
  topTrait: 'Ashen',
  traitTiers: 0,
  damage: 100,
  rank3: 0,
  forms: 0,
  fusions: 0,
  ts: 1,
  field: [],
  ...o,
});
const mem = (): KV & { m: Map<string, string> } => {
  const m = new Map<string, string>();
  return {
    m,
    getItem: k => m.get(k) ?? null,
    setItem: (k, v) => {
      m.set(k, v);
    },
    removeItem: k => {
      m.delete(k);
    },
  };
};

describe('B59 progression', () => {
  it('has exactly twelve milestones with cosmetic-only rewards', () => {
    expect(MILESTONES).toHaveLength(12);
    expect(new Set(MILESTONES.map(m => m.id)).size).toBe(12);
    expect(MILESTONES.every(m => ['arena', 'banner', 'crest'].includes(m.reward.kind))).toBe(true);
    expect(MILESTONES.filter(m => m.reward.kind !== 'arena').length).toBeGreaterThanOrEqual(4);
  });
  it('awards a match once by id and counts it once', () => {
    const a = awardMatch(blankProgress(), rec()),
      b = awardMatch(a.progress, rec());
    expect(a.earned).toEqual(expect.arrayContaining(['first_match', 'top_four']));
    expect(b.duplicate).toBe(true);
    expect(b.progress.played).toBe(1);
    expect(b.earned).toEqual([]);
  });
  it('earns each milestone only from its own condition', () => {
    let p = awardMatch(blankProgress(), rec({ id: 'x', place: 8 })).progress;
    expect(p.badges).toEqual(['first_match']);
    p = awardMatch(
      p,
      rec({ id: 'y', place: 1, integrity: 45, difficulty: 'ascendant', forms: 1, fusions: 1, rank3: 1, traitTiers: 2 }),
    ).progress;
    for (const id of ['top_four', 'first_win', 'steadfast', 'ascendant', 'awaken', 'fuse', 'rank3', 'rooted', 'heroless'])
      expect(p.badges).toContain(id);
    expect(p.badges).not.toContain('veteran');
    expect(p.badges).not.toContain('academy');
  });
  it('lessons award the academy badge only after all six', () => {
    let p = blankProgress();
    for (const id of LESSON_IDS.slice(0, 5)) p = awardLesson(p, id, 3).progress;
    expect(p.badges).not.toContain('academy');
    const r = awardLesson(p, 'loop', 5);
    expect(r.earned).toContain('academy');
    expect(awardLesson(r.progress, 'loop', 5).earned).toEqual([]);
  });
  it('cosmetics unlock only through badges; unlock-all opens everything', () => {
    expect(unlockedArenas([])).toEqual(['aether']);
    expect(unlockedBanners([])).toEqual(['none']);
    expect(unlockedCrests([])).toEqual(['none']);
    expect(unlockedArenas([], true)).toHaveLength(4);
    expect(unlockedBanners([], true)).toHaveLength(5);
    expect(unlockedCrests([], true)).toHaveLength(6);
    expect(unlockedArenas(['first_match'])).toContain('gloam');
  });
  it('discoveries dedupe and pages are bounded', () => {
    const p = discover(discover(blankProgress(), 'units', ['kai', 'kai', 'ren']), 'units', ['kai']);
    expect(p.discovered.units).toEqual(['kai', 'ren']);
    const pg = pageOf([...Array(14).keys()], 9);
    expect(pg.page).toBe(pg.pages - 1);
    expect(pg.items.length).toBeGreaterThan(0);
  });
  it('history is capped and ordered newest first', () => {
    let p = blankProgress();
    for (let i = 0; i < 70; i++) p = awardMatch(p, rec({ id: `h${i}`, place: 5 })).progress;
    expect(p.history.length).toBeLessThanOrEqual(60);
    expect(p.history[0].id).toBe('h69');
    expect(p.played).toBe(70);
  });
});

describe('B59 profile', () => {
  it('round-trips export/import and rejects bad input', () => {
    const p = blankProfile();
    p.progress = awardMatch(p.progress, rec()).progress;
    const back = importProfile(exportProfile(p));
    expect(back?.progress.played).toBe(1);
    expect(importProfile('{"v":9}')).toBeNull();
    expect(importProfile('nope')).toBeNull();
    expect(importProfile('x'.repeat(200_000))).toBeNull();
  });
  it('migrates a v1 profile without losing settings', () => {
    const r = parseProfile(
      JSON.stringify({ v: 1, settings: { master: 0.3, speed: 2 }, trial: { played: 4, won: 2, lost: 2, bestIntegrity: 30, lastSeed: 5 } }),
    );
    expect(r.ok && r.profile.v).toBe(2);
    if (r.ok) {
      expect(r.profile.settings.master).toBe(0.3);
      expect(r.profile.settings.speed).toBe(2);
      expect(r.profile.trial.played).toBe(4);
      expect(r.profile.progress.played).toBe(0);
    }
  });
  it('sanitises hostile progress fields', () => {
    const r = parseProfile(
      JSON.stringify({
        v: 2,
        progress: { played: -5, badges: ['first_match', 'evil'], banner: '<script>', crest: 'veteran', history: [{ id: 5 }, null] },
      }),
    );
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.profile.progress.banner).toBe('none');
      expect(r.profile.progress.history).toEqual([]);
      expect(r.profile.progress.played).toBeGreaterThanOrEqual(0);
    }
  });
  it('keeps debug and normal keys separate and reset clears only its namespace', () => {
    const kv = mem();
    kv.setItem('other-game', 'keep');
    writeProfile(kv, blankProfile(), 'kyntraze-convergence-v1');
    writeProfile(kv, blankProfile(), 'kyntraze-convergence-v1-unlockall');
    clearProfile(kv, 'kyntraze-convergence-v1');
    expect(kv.getItem('kyntraze-convergence-v1')).toBeNull();
    expect(kv.getItem('kyntraze-convergence-v1-unlockall')).not.toBeNull();
    expect(kv.getItem('other-game')).toBe('keep');
    expect(loadProfile(kv, 'kyntraze-convergence-v1').progress.played).toBe(0);
  });
  it('recovers from a corrupt primary using the backup', () => {
    const kv = mem(),
      p = blankProfile();
    p.progress = awardMatch(p.progress, rec()).progress;
    writeProfile(kv, p, 'k');
    writeProfile(kv, p, 'k');
    kv.setItem('k', '{broken');
    expect(loadProfile(kv, 'k').progress.played).toBe(1);
  });
});

describe('B59 lessons and match ids', () => {
  it('has six lessons with goals and legal starting matches', () => {
    expect(LESSONS.map(l => l.id)).toEqual([...LESSON_IDS]);
    expect(LESSONS.every(l => l.goals.length >= 3)).toBe(true);
    for (const l of LESSONS.filter(l => l.kind === 'match')) expect(lessonMatch(l.id).seats.length).toBeGreaterThan(0);
    expect(lessonTournament().match.seats).toHaveLength(8);
  });
  it('match ids are stable per seed and difficulty', () => {
    expect(matchIdOf(5, 'adept')).toBe(matchIdOf(5, 'adept'));
    expect(matchIdOf(5, 'adept')).not.toBe(matchIdOf(5, 'initiate'));
    expect(matchIdOf(5, 'adept')).not.toBe(matchIdOf(6, 'adept'));
  });
  it('same seed gives identical tournaments', () => {
    const a = newTournament(99, 'adept'),
      b = newTournament(99, 'adept');
    expect(a.ids.map(i => i.name)).toEqual(b.ids.map(i => i.name));
    expect(a.match.seats[0].shop).toEqual(b.match.seats[0].shop);
  });
});
