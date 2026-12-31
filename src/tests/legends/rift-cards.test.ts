import { describe, expect, it } from 'vitest';
import { FOE_ART } from '../../tactics/presentation/foeArt';
import { CARD, isDeckable, isStandard } from '../../legends/content/cards';
import { RIFT } from '../../legends/content/cards/rift';
import { deckProblem } from '../../legends/content/decks';
import { stats, unitsOf } from '../../legends/core/board';
import { deckIssue } from '../../legends/adventure/run';
import type { Side, State } from '../../legends/core/types';
import { act, decks, pass, position } from './kit';

const ids = (s: State, side: Side) => unitsOf(s, side).map(u => u.card);
const cast = (s: State, card: string, targets: string[] = []) => {
  const inst = s.players[0].hand.find(c => c.card === card)!;
  return pass(pass(act(s, { type: 'play', side: 0, card: inst.iid, targets })));
};
const summon = (s: State, card: string, slot: number) =>
  act(s, { type: 'play', side: 0, card: s.players[0].hand.find(c => c.card === card)!.iid, slot, targets: [] });
const nextRound = (s: State) => {
  const now = s.round;
  while (s.round === now && s.phase !== 'over') s = pass(s);
  return s;
};
const at = (s: State, side: Side, card: string) => unitsOf(s, side).find(u => u.card === card)!;

describe('the Rift host in Legends', () => {
  it('is twelve standard cards; the Shardling is none of them', () => {
    expect(RIFT.length).toBe(12);
    for (const c of RIFT) expect(isStandard(c.id), c.id).toBe(true);
    expect(isStandard('n_shardling')).toBe(false);
    expect(isDeckable(CARD.n_shardling)).toBe(false);
    expect(deckProblem([...decks()[0].slice(1), 'n_shardling'])).toMatch(/Unknown card/);
    expect(deckIssue([...decks()[0].slice(1), 'n_shardling'], 'kai')).toMatch(/Unknown card/);
    for (const c of [...RIFT, CARD.n_shardling]) if (c.actor?.kind === 'foe') expect(FOE_ART[c.actor.art], c.id).toBeTruthy();
  });
  it('hatches into the free places only, and hatched units never reach a discard pile', () => {
    let s = position({ hand: ['n_hatch'], energy: 5, units: ['n_walker', 'n_walker', null, 'n_walker', 'n_walker'] });
    s = cast(s, 'n_hatch');
    expect(ids(s, 0)).toEqual(['n_walker', 'n_walker', 'n_shardling', 'n_walker', 'n_walker']);
    let t = position({ hand: ['n_storm'], energy: 5, units: ['n_brood'] }, {});
    unitsOf(t, 0)[0].damage = 2;
    t = nextRound(summonField(t, 'n_storm'));
    expect(ids(t, 0)).toEqual(['n_shardling', 'n_shardling']);
    expect(t.players[0].discard.map(c => c.card)).toContain('n_brood');
    t = nextRound(t);
    expect(ids(t, 0)).toEqual([]);
    expect(t.players[0].discard.map(c => c.card)).not.toContain('n_shardling');
  });
  it('a hatched unit sent home is gone', () => {
    const s = position({ hand: ['n_recall'], energy: 5 }, { units: ['n_shardling'] });
    const held = s.players[1].hand.length,
      after = cast(s, 'n_recall', [`u:${unitsOf(s, 1)[0].iid}`]);
    expect(ids(after, 1)).toEqual([]);
    expect(after.players[1].hand.length).toBe(held);
    expect(after.players[1].discard.map(c => c.card)).not.toContain('n_shardling');
  });
  it('the Mender heals on the first Technique of a round only', () => {
    let s = position({ hand: ['n_insight', 'n_insight'], energy: 8, units: ['n_mender', ['n_aegis', { damage: 3 }]] });
    s = cast(s, 'n_insight');
    expect(at(s, 0, 'n_aegis').damage).toBe(2);
    if (s.priority !== 0) s = pass(s);
    s = cast(s, 'n_insight');
    expect(at(s, 0, 'n_aegis').damage).toBe(2);
  });
  it('the Mortar shells the strongest enemy every round and the Nest hatches', () => {
    const s = nextRound(position({ units: ['n_mortar'], field: 'n_nest' }, { units: ['n_mimic', 'n_scribe'] }));
    expect(at(s, 1, 'n_mimic').damage).toBe(1);
    expect(at(s, 1, 'n_scribe').damage).toBe(0);
    expect(ids(s, 0)).toEqual(['n_mortar', 'n_shardling']);
  });
  it('the Warden and the hook tie a unit down; the Herald wards; the toll weakens; the claws breach', () => {
    let s = summon(position({ hand: ['n_warden'], energy: 8 }, { units: ['n_mimic', 'n_walker'] }), 'n_warden', 0);
    expect(at(s, 1, 'n_mimic')).toMatchObject({ exhausted: true, damage: 1 });
    expect(at(s, 1, 'n_walker')).toMatchObject({ exhausted: false, damage: 0 });
    s = position({ hand: ['n_hook'], energy: 8 }, { units: ['n_mimic'] });
    s = cast(s, 'n_hook', [`u:${unitsOf(s, 1)[0].iid}`]);
    expect(at(s, 1, 'n_mimic')).toMatchObject({ exhausted: true, damage: 1 });
    s = summon(position({ hand: ['n_herald'], energy: 8, units: ['n_walker'] }), 'n_herald', 2);
    expect(unitsOf(s, 0).every(u => u.keywords.ward === 'round')).toBe(true);
    s = position({ hand: ['n_claws'], energy: 8, units: ['n_walker'] });
    s = act(s, { type: 'play', side: 0, card: s.players[0].hand[0].iid, targets: [`u:${unitsOf(s, 0)[0].iid}`] });
    expect(at(s, 0, 'n_walker').keywords.breach).toBe('permanent');
    expect(stats(s, at(s, 0, 'n_walker')).attack).toBe(2);
  });
});
function summonField(s: State, card: string) {
  return act(s, { type: 'play', side: 0, card: s.players[0].hand.find(c => c.card === card)!.iid, targets: [] });
}
