import { describe, expect, it } from 'vitest';
import { CARD, CARDS } from '../../legends/content/cards';
import { boosted, playsFor, stats } from '../../legends/core/board';
import type { State } from '../../legends/core/types';
import { act, held, position, ref, resolve, play, unit } from './kit';

/** a busy table on which any card has something to do: wounded allies, a marked enemy, and for answers an attack and a pending Technique */
function table(id: string): State {
  const c = CARD[id],
    hero = c.allegiance === 'neutral' || c.kind === 'champion' ? null : c.allegiance,
    partner = c.boost?.with;
  const champ = (h: string | null | undefined) => (h ? ([`${h}_champion`, { damage: 2 }] as [string, { damage: number }]) : null);
  const reactive = c.timing === 'reactive';
  const s = position(
    { units: [champ(hero), champ(partner), ['n_aegis', { damage: 3 }]], hand: [id] },
    {
      units: [
        ['n_mimic', { hp: 20, marks: { brand: 1, trace: 1, oath: 1, weight: 1 } }],
        ['n_walker', { damage: 1 }],
      ],
      hand: ['n_insight'],
    },
  );
  if (!reactive) return s;
  const foe = unit(s, 1, 0)!,
    mine = unit(s, 0, 2)!;
  return Object.assign(s, {
    phase: 'window',
    attack: { side: 1, lanes: [{ attacker: foe.iid, blocker: mine.iid, blocked: true }] },
    stack: [{ id: 99000, side: 1, inst: { iid: 99001, card: 'n_insight' }, targets: [] }],
    initiator: 1,
  });
}

describe('every card', () => {
  it.each(CARDS.map(c => c.id))('%s plays legally, does something, and is refused without energy', id => {
    const s = table(id),
      iid = held(s, 0, id),
      options = playsFor(s, 0, iid);
    expect(options.length, 'no legal way to play it').toBeGreaterThan(0);
    const poor = structuredClone(s);
    poor.players[0].energy = 0;
    poor.players[0].reserve = 0;
    expect(playsFor(poor, 0, iid)).toEqual([]);
    const before = JSON.stringify(s),
      after = resolve(act(s, options[options.length - 1]));
    expect(after.players[0].hand.some(x => x.iid === iid)).toBe(false);
    expect(JSON.stringify(s)).toBe(before);
    const c = CARD[id];
    if (c.kind === 'unit' || c.kind === 'champion' || c.kind === 'familiar')
      expect(after.players[0].units.some(u => u?.card === id)).toBe(true);
    else if (c.kind === 'relic') expect(after.players[0].units.some(u => u?.relic?.card === id)).toBe(true);
    else if (c.kind === 'fracture') expect(after.players[0].field?.card).toBe(id);
    else expect(after.players[0].discard.some(x => x.iid === iid)).toBe(true);
  });
  it('replaces relics and fields without keeping their benefit', () => {
    let s = position({ units: ['n_walker'], hand: ['n_crest', 'n_edge', 'kai_beacon', 'n_relay'], energy: 10 });
    s = play(s, 0, 'n_crest', [ref(s, 0, 0)]);
    s.priority = 0;
    s = play(s, 0, 'n_edge', [ref(s, 0, 0)]);
    expect(stats(s, unit(s, 0, 0)!)).toMatchObject({ attack: 2, maxHealth: 2 });
    expect(s.players[0].discard.some(c => c.card === 'n_crest')).toBe(true);
    s.priority = 0;
    s.players[0].energy = 10;
    s = play(s, 0, 'kai_beacon');
    expect(stats(s, unit(s, 0, 0)!).attack).toBe(3);
    s.priority = 0;
    s = play(s, 0, 'n_relay');
    expect(stats(s, unit(s, 0, 0)!).attack).toBe(2);
    expect(s.players[0].discard.some(c => c.card === 'kai_beacon')).toBe(true);
  });
  it('links a pair Technique only with both champions, each keeping its own “your champion”', () => {
    const alone = position({ units: ['sora_champion'], hand: ['sora_convergence'] }, { units: [['n_mimic', { hp: 20 }]] });
    expect(boosted(alone, 0, CARD.sora_convergence)).toBe(false);
    expect(resolve(play(alone, 0, 'sora_convergence', [ref(alone, 1, 0)])).players[0].hand.length).toBe(0);
    const both = position({ units: ['sora_champion', 'kai_champion'], hand: ['sora_convergence'] }, { units: [['n_mimic', { hp: 20 }]] });
    expect(boosted(both, 0, CARD.sora_convergence)).toBe(true);
    expect(resolve(play(both, 0, 'sora_convergence', [ref(both, 1, 0)])).players[0].hand.length).toBe(2);
    const two = position({ units: ['kai_champion', 'ren_champion'], hand: ['ren_rampage'] });
    const r = resolve(play(two, 0, 'ren_rampage', [ref(two, 0, 0)]));
    expect(unit(r, 0, 1)!.progress.distinct).toBeUndefined();
    expect(stats(r, unit(r, 0, 0)!).attack).toBe(7);
  });
});
