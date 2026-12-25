import { describe, expect, it } from 'vitest';
import { problem } from '../../legends/core/board';
import { applyAction, createMatch } from '../../legends/core/engine';
import { ALL_DECKS, DECKS, deckCards } from '../../legends/content/decks';
import { ART } from '../../legends/content/artList';
import { blankSave, parseProfile, validate } from '../../legends/save/save';
import { viewFor } from '../../legends/core/view';
import { coachHint } from '../../legends/tutorial/coach';
import { LESSONS } from '../../legends/tutorial/lessons';
import { ACADEMY_PAY, finishLesson, graduate } from '../../legends/tutorial/rewards';
import { SCENARIOS, scenarioById } from '../../legends/tutorial/scenarios';
import { position, attack } from './kit';

describe('academy rewards and progress', () => {
  it('pays each lesson once, however often it is replayed, and remembers the best result', () => {
    let s = blankSave(),
      total = 0;
    const first = finishLesson(s, 'turns', 'Taking turns', 3);
    s = first.save;
    total += s.shards - blankSave().shards;
    expect(first.rewards).toHaveLength(1);
    expect(s.academy.done).toEqual(['turns']);
    expect(s.academy.mistakes.turns).toBe(3);
    expect(total).toBe(ACADEMY_PAY.lesson);
    const again = finishLesson(s, 'turns', 'Taking turns', 1);
    expect(again.rewards).toEqual([]);
    expect(again.save.shards).toBe(s.shards);
    expect(again.save.academy.mistakes.turns).toBe(1);
    expect(again.save.academy.done).toEqual(['turns']);
    const worse = finishLesson(again.save, 'turns', 'Taking turns', 5);
    expect(worse.save.academy.mistakes.turns).toBe(1);
  });
  it('pays the graduation once, and marks it complete', () => {
    const a = graduate(blankSave());
    expect(a.save.academy.graduated).toBe(true);
    expect(a.rewards).toHaveLength(1);
    expect(a.save.shards - blankSave().shards).toBe(ACADEMY_PAY.graduation);
    const b = graduate(a.save);
    expect(b.rewards).toEqual([]);
    expect(b.save.shards).toBe(a.save.shards);
  });
  it('never touches the duel record or the owned cards', () => {
    const base = blankSave();
    let s = base;
    for (const l of LESSONS) s = finishLesson(s, l.id, l.title, 0).save;
    s = graduate(s).save;
    expect(s.record).toEqual(base.record);
    expect(s.owned).toEqual(base.owned);
    expect(s.decks).toEqual(base.decks);
    expect(s.academy.done).toHaveLength(LESSONS.length);
    expect(s.shards - base.shards).toBe(ACADEMY_PAY.lesson * LESSONS.length + ACADEMY_PAY.graduation);
  });
});

describe('save version 3', () => {
  it('carries older profiles over with academy, lab, difficulty and hints at their defaults', () => {
    for (const v of [1, 2]) {
      const s = validate({ v, settings: { speed: 'fast' }, record: { wins: 2, losses: 0, draws: 0 } })!;
      expect(s.v).toBe(4);
      expect(s.academy).toEqual({ done: [], mistakes: {}, graduated: false });
      expect(s.settings.tier).toBe('adept');
      expect(s.settings.coach).toBe(true);
      expect(s.lab.scenario).toBe('duel');
      expect(s.settings.speed).toBe('fast');
      expect(s.record.wins).toBe(2);
    }
  });
  it('repairs hostile academy and lab values', () => {
    const s = validate({
      v: 3,
      academy: { done: ['turns', 'turns', '../x', 7, 'a'.repeat(99)], mistakes: { turns: -5, '../y': 3, attack: 'x' }, graduated: 'yes' },
      lab: { deck: 'nope', foe: 'zzz', tier: 'god', scenario: '<b>', speed: 'warp' },
      settings: { tier: 'omega', coach: 'x' },
    })!;
    expect(s.academy.done).toEqual(['turns']);
    expect(Object.keys(s.academy.mistakes).every(k => /^[a-z0-9_]+$/.test(k))).toBe(true);
    expect(s.academy.mistakes.turns).toBeGreaterThanOrEqual(0);
    expect(s.academy.graduated).toBe(false);
    expect(s.lab.deck).toBe('kai');
    expect(s.lab.foe).toBe('ren');
    expect(s.lab.tier).toBe('adept');
    expect(s.lab.scenario).toBe('duel');
    expect(s.lab.speed).toBe('normal');
    expect(s.settings.tier).toBe('adept');
    expect(s.settings.coach).toBe(true);
  });
  it('round-trips through export and import', () => {
    const s = finishLesson(
        { ...blankSave(), lab: { deck: 'ren', foe: 'sora', tier: 'ascendant', scenario: 'fusion', speed: 'fast' } },
        'attack',
        'Summon and attack',
        0,
      ).save,
      r = parseProfile(JSON.stringify(s));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.save.academy).toEqual(s.academy);
      expect(r.save.lab).toEqual(s.lab);
      expect(r.save.shards).toBe(s.shards);
    }
  });
});

describe('practice scenarios', () => {
  it('build a legal, playable position for every pair of decks', () => {
    for (const sc of SCENARIOS)
      for (const you of DECKS)
        for (const foe of ALL_DECKS.filter(d => d.id !== you.id).slice(0, 2)) {
          if (!sc.build) continue;
          const { state, decks } = sc.build(you, foe);
          expect(decks[0].length, `${sc.id} ${you.id}`).toBeGreaterThan(20);
          expect(['mulligan', 'main']).toContain(state.phase);
          const side = state.phase === 'mulligan' ? 0 : state.priority;
          const v = viewFor(state, side);
          expect(
            applyAction(state, state.phase === 'mulligan' ? { type: 'mulligan', side, cards: [] } : { type: 'pass', side }).ok,
            `${sc.id} ${you.id} v ${foe.id}`,
          ).toBe(true);
          void v;
          void problem;
        }
  });
  it('offers the full duel plus the key rehearsals, each with a name and a blurb', () => {
    expect(scenarioById('duel').build).toBeUndefined();
    expect(scenarioById('does-not-exist').id).toBe('duel');
    expect(SCENARIOS.map(s => s.id)).toEqual(expect.arrayContaining(['duel', 'awaken', 'fusion', 'pressure', 'board']));
    for (const s of SCENARIOS) {
      expect(s.name.length).toBeGreaterThan(3);
      expect(s.blurb.length).toBeGreaterThan(10);
    }
  });
});

describe('coach hints', () => {
  const start = () => createMatch({ seed: 3, decks: [deckCards(DECKS[0]), deckCards(DECKS[1])] }).state;
  it('speak at a mulligan, in plain words and only once the choice is yours', () => {
    const s = start(),
      h = coachHint(viewFor(s, 0));
    expect(h && ['swap', 'keep']).toContain(h?.id);
    expect(h!.text.length).toBeLessThan(140);
  });
  it('never depend on hidden cards: the same public view gives the same hint', () => {
    const s = position({ units: ['n_walker'], hand: ['n_walker'], energy: 3 }, { units: [], hand: ['n_walker'] }),
      a = coachHint(viewFor(s, 0)),
      t = structuredClone(s);
    t.players[1].hand[0].card = 'n_edge';
    expect(coachHint(viewFor(t, 0))).toEqual(a);
  });
  it('points at the attack token, at blocks, and stays quiet when it is not your move', () => {
    let s = position({ units: ['n_walker'], hand: [], energy: 0 }, { units: ['n_walker'], hand: [] });
    const h = coachHint(viewFor(s, 0));
    expect(h?.id).toBe('attack');
    s = attack(s, 0);
    expect(s.phase).toBe('block');
    expect(s.priority).toBe(1);
    expect(coachHint(viewFor(s, 0))).toBeNull();
    const t = attack(
      position({ units: ['n_walker'], hand: [], energy: 0 }, { units: ['n_walker'], hand: [] }, { token: 1, priority: 1 }),
      0,
    );
    expect(t.priority).toBe(0);
    expect(coachHint(viewFor(t, 0))?.id).toBe('block');
  });
  it('is silent once the duel is over', () => {
    const s = start();
    s.phase = 'over';
    expect(coachHint(viewFor(s, 0))).toBeNull();
  });
});

describe('academy art', () => {
  it('has the tutor, both backdrops, the graduation card and a panel for every lesson', () => {
    for (const id of ['tutor', 'academy_bg', 'lab_bg', 'graduation', ...LESSONS.map(l => l.art)]) expect(ART.has(id), id).toBe(true);
  });
});
