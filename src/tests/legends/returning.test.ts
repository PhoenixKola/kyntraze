import { describe, expect, it } from 'vitest';
import { CARD } from '../../legends/content/cards';
import { TOP, formId } from '../../legends/content/champions';
import { comesAs, defId, stats } from '../../legends/core/board';
import type { HeroId, Unit } from '../../legends/core/types';
import { viewFor } from '../../legends/core/view';
import { awaken, events, pass, play, position, resolve, unit } from './kit';

const HEROES: HeroId[] = ['kai', 'ren', 'sora', 'vex', 'astra'];
const last = (h: HeroId, patch: Partial<Unit> = {}): [string, Partial<Unit>] => [
  `${h}_champion`,
  {
    form: TOP[h] - 1,
    progress: Object.fromEntries(
      (CARD[TOP[h] > 1 ? formId(h, TOP[h] - 1) : `${h}_champion`].goals ?? []).map(g => [
        g.on,
        Array.from({ length: g.need }, (_, i) => `k${i}`),
      ]),
    ),
    ...patch,
  },
];

describe('a champion that reached a form', () => {
  it('comes back in that form, for every hero, with its full strength and Ward', () => {
    for (const h of HEROES) {
      const card = `${h}_champion`;
      let s = awaken(position({ units: [last(h)] }), 0, 0);
      expect(s.players[0].reached[card], h).toBe(TOP[h]);
      expect(unit(s, 0, 0)!.keywords.ward, h).toBe('permanent');
      s = structuredClone(s);
      s.players[0].units[0] = null;
      s.players[0].hand = [{ iid: 9001, card }];
      Object.assign(s.players[0], { energy: 10 });
      Object.assign(s, { phase: 'main', priority: 0, stack: [] });
      expect(comesAs(viewFor(s, 0), 0, card)).toBe(formId(h, TOP[h]));
      s = resolve(play(s, 0, card, [], 2));
      const u = unit(s, 0, 2)!,
        f = CARD[formId(h, TOP[h])];
      expect(defId(u), h).toBe(f.id);
      expect(stats(s, u).attack, h).toBeGreaterThanOrEqual(f.atk!);
      expect(u.keywords.ward, h).toBe('permanent');
    }
  });
  it('starts in its first form when it has never awakened', () => {
    const s = resolve(play(position({ hand: ['kai_champion'] }), 0, 'kai_champion', [], 0));
    expect(unit(s, 0, 0)!.form).toBe(0);
    expect(unit(s, 0, 0)!.keywords.ward).toBeUndefined();
  });
});

describe('the highest form is Unshaken', () => {
  const stunned = (form: number) => {
    let s = position({ units: [['kai_champion', { form }]] }, { hand: [] }, { priority: 1, token: 1, initiator: 1 });
    const card = Object.values(CARD).find(c =>
      c.triggers?.some(t => t.when === 'summon' && t.effects.some(e => e.op === 'exhaust' && e.who === 'strongest')),
    )!;
    s.players[1].hand = [{ iid: 9100, card: card.id }];
    events.length = 0;
    s = play(s, 1, card.id, [], 0);
    while (s.stack.length) s = pass(s);
    return unit(s, 0, 0)!;
  };
  it('the other side cannot exhaust it, and the table says so', () => {
    expect(stunned(TOP.kai).exhausted).toBe(false);
    expect(events.some(e => e.type === 'steady')).toBe(true);
  });
  it('lower forms can still be exhausted', () => {
    expect(stunned(1).exhausted).toBe(true);
  });
});
