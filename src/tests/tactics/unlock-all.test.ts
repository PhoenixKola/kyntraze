import { afterEach, describe, expect, it, vi } from 'vitest';
import { HUNT_IDS } from '../../tactics/content/encounters';
import { ENCOUNTERS, HERO_IDS, HEROES } from '../../tactics/content';
import { ITEMS } from '../../tactics/content/items';
import { AREA_IDS, QUESTS, STEPS } from '../../tactics/campaign/steps';
import { areaOpen, completed, markers, objective, partVisible, questParts, pending, roster, sceneSeen } from '../../tactics/campaign/state';
import { SCENES } from '../../tactics/campaign/story';
import { claimVictory, contractOptions, hasUltimate, levelOf, unlockedForms } from '../../tactics/progression/profile';
import { SAVE_KEY, UNLOCK_ALL_KEY, activeKey, blankSave, validate } from '../../tactics/save/save';
import { openStory, unlockedNewGame, withEverything } from '../../tactics/save/unlockAll';

const round = (s: ReturnType<typeof blankSave>) => validate(JSON.parse(JSON.stringify(s)))!;
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('?unlock=all in Fracture Tactics', () => {
  it('uses its own store, never the real save', () => {
    expect(activeKey()).toBe(SAVE_KEY);
    for (const v of ['all', '1', 'true']) {
      vi.stubGlobal('location', { search: `?unlock=${v}` });
      expect(activeKey()).toBe(UNLOCK_ALL_KEY);
    }
    vi.stubGlobal('location', { search: '?unlock=no' });
    expect(activeKey()).toBe(SAVE_KEY);
  });
  it('opens every hero, form, Ultimate, item, realm, scene and rematch, and survives a reload', () => {
    const s = round(withEverything(blankSave())),
      p = s.profile,
      c = s.campaign!;
    expect(completed(c)).toBe(true);
    expect(pending(c, p)).toBeNull();
    expect(roster(c)).toEqual([...HERO_IDS]);
    for (const h of HERO_IDS) {
      expect(levelOf(p, h)).toBe(20);
      expect(hasUltimate(p, h)).toBe(true);
      expect(unlockedForms(p, h)).toEqual(HEROES[h].forms.map(f => f.id));
    }
    for (const item of Object.keys(ITEMS)) expect(p.inventory.some(o => o.item === item)).toBe(true);
    for (const a of AREA_IDS) expect(areaOpen(c, a)).toBe(true);
    for (const id of Object.keys(SCENES)) expect(sceneSeen(c, id)).toBe(true);
    for (const q of QUESTS) {
      expect(c.quests[q.id]).toBe('done');
      expect(questParts(c, q)).toBe(q.parts.length);
      expect(q.parts.some(part => partVisible(c, part))).toBe(false);
    }
    expect(objective(c, p).text).not.toContain('quests');
    const older = round(withEverything({ ...s, campaign: { ...c, quests: {} } }));
    expect(Object.values(older.campaign!.quests)).toHaveLength(QUESTS.length);
    const fights = AREA_IDS.flatMap(a => markers(c, p, a));
    expect(fights.map(m => m.encounter).sort()).toEqual(
      Object.keys(ENCOUNTERS)
        .filter(id => !HUNT_IDS.includes(id))
        .sort(),
    );
    expect(fights.every(m => m.state === 'cleared')).toBe(true);
    for (const id of Object.keys(ENCOUNTERS)) expect(contractOptions(p, id, ['vex', 'sora', 'ren']).ok).toBe(true);
    expect(withEverything(s).profile.inventory.length).toBe(p.inventory.length);
  });
  it('a New Game replays the story from the first scene with the whole party, and everything can be opened again', () => {
    let s = round({ ...blankSave(), ...unlockedNewGame('challenging') });
    s = round(withEverything(s));
    expect(s.campaign!.step).toBe(0);
    expect(s.profile.cleared).toEqual({});
    expect(s.profile.difficulty).toBe('challenging');
    expect(roster(s.campaign!)).toEqual([...HERO_IDS]);
    expect(pending(s.campaign!, s.profile)).toMatchObject({ kind: 'scene', scene: 'prologue' });
    const all = openStory(s);
    expect(all.campaign!.step).toBe(STEPS.length - 1);
    expect(Object.keys(all.profile.cleared).length).toBe(Object.keys(ENCOUNTERS).length);
  });
  it('a rematch pays out as usual', () => {
    const p = withEverything(blankSave()).profile,
      o = contractOptions(p, 'patrol', ['kai']);
    expect(o.ok).toBe(true);
    const r = claimVictory(p, 'patrol', { outcome: 'won', seed: 7, items: { ...p.supplies }, actors: [] } as unknown as Parameters<
      typeof claimVictory
    >[2]);
    expect(r.reward).toMatchObject({ already: false, first: false });
    expect(r.profile.cleared.patrol).toBe(2);
  });
});
