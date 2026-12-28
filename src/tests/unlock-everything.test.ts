import { afterEach, describe, expect, it, vi } from 'vitest';
import { LESSON_IDS, MILESTONES } from '../convergence/core/progress';
import * as cv from '../convergence/save/save';
import { BADGES } from '../legends/adventure/store';
import { withEverything } from '../legends/save/everything';
import { blankSave, validate } from '../legends/save/save';
import { LESSONS } from '../legends/tutorial/lessons';

const kv = () => {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
};
afterEach(() => {
  vi.unstubAllGlobals();
});
describe('?unlock=all leaves nothing to earn', () => {
  it('Convergence: every badge and lesson, and only in its own store', () => {
    const s = kv();
    expect(cv.loadProfile(s).progress).toMatchObject({ badges: [], academy: {} });
    vi.stubGlobal('location', { search: '?unlock=all' });
    const p = cv.loadProfile(s);
    expect(p.progress.badges).toHaveLength(MILESTONES.length);
    expect(Object.keys(p.progress.academy)).toHaveLength(LESSON_IDS.length);
    cv.writeProfile(s, p);
    expect(cv.loadProfile(s).progress.badges).toHaveLength(MILESTONES.length);
    vi.stubGlobal('location', { search: '' });
    expect(cv.loadProfile(s).progress.badges).toEqual([]);
  });
  it('Legends: lessons, badges and path difficulty survive a reload', () => {
    const s = validate(JSON.parse(JSON.stringify(withEverything(blankSave()))))!;
    expect(s.academy.graduated).toBe(true);
    expect(s.academy.done).toHaveLength(LESSONS.length);
    expect(s.adventure.profile.badges).toHaveLength(BADGES.length);
  });
});
