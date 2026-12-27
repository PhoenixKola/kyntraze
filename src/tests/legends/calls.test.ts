import { describe, expect, it } from 'vitest';
import { ART } from '../../legends/content/artList';
import { CALLS } from '../../legends/content/calls';
import { CARD, isDeckable, isStandard } from '../../legends/content/cards';
import { ALL_DECKS, coreCards, deckCards } from '../../legends/content/decks';
import { applyAction, createMatch } from '../../legends/core/engine';
import { RULES, type Side } from '../../legends/core/types';
import { deckProblem } from '../../legends/content/decks';
import { events, held, pass, play, position, ref, resolve, unit } from './kit';

describe('champion calls', () => {
  it('a spare champion is its Technique while the champion stands, and the champion again when it falls', () => {
    let s = position(
      { units: [['kai_champion', { damage: 4 }]], hand: ['kai_champion', 'n_mend'] },
      { hand: ['kai_lance'], units: ['n_walker'] },
    );
    s = pass(s);
    expect(s.players[0].hand.map(c => c.card)).toEqual(['kai_call', 'n_mend']);
    s = resolve(play(s, 1, 'kai_lance', [ref(s, 0, 0)]));
    expect(unit(s, 0, 0)).toBeNull();
    expect(s.players[0].hand.map(c => c.card)).toEqual(['kai_champion', 'n_mend']);
  });
  it('a spent call goes back into the deck as the champion, never to the discard', () => {
    let s = position({ units: ['ren_champion'], hand: ['ren_champion'] }, { units: ['n_aegis'] });
    s = pass(pass(s));
    while (s.phase === 'main' && s.priority !== 0) s = pass(s);
    const n = s.players[0].deck.filter(c => c.card === 'ren_champion').length,
      size = s.players[0].deck.length;
    s = resolve(play(s, 0, 'ren_call', [ref(s, 1, 0)]));
    expect(s.players[0].deck.length).toBe(size + 1);
    expect(s.players[0].deck.filter(c => c.card === 'ren_champion').length).toBe(n + 1);
    expect(s.players[0].discard.some(c => CARD[c.card].recall)).toBe(false);
    expect(unit(s, 1, 0)!.marks.brand).toBe(1);
    expect(events.some(e => e.type === 'recall')).toBe(true);
    expect(() => held(s, 0, 'ren_call')).toThrow();
  });
  it('calls are painted, never deck cards, and every other hero of the set has one', () => {
    expect(CALLS.length).toBe(5);
    for (const c of CALLS) {
      expect(ART.has(c.id), c.id).toBe(true);
      expect(isDeckable(c) || isStandard(c.id), c.id).toBe(false);
      for (const n of c.text.match(/\d+/g)!)
        expect(JSON.stringify([c.effects, c.targets]), `${c.id} says ${n}`).toMatch(new RegExp(`:${n}(?!\\d)`));
    }
  });
});
describe('fuller decks', () => {
  it('every ready deck has 40 cards with repeats, and its core of 30 is still legal', () => {
    for (const d of ALL_DECKS) {
      expect(deckCards(d).length, d.id).toBe(RULES.deck);
      expect(deckProblem(deckCards(d)), d.id).toBeNull();
      expect(coreCards(d).length, d.id).toBe(30);
      expect(deckProblem(coreCards(d)), d.id).toBeNull();
    }
  });
  it('the champion comes within the first eight cards, whatever is returned at the start', () => {
    for (let seed = 1; seed < 40; seed++) {
      let s = createMatch({ seed, decks: [deckCards(ALL_DECKS[seed % 10]), deckCards(ALL_DECKS[(seed + 3) % 10])] }).state;
      for (const side of [0, 1] as Side[]) {
        const r = applyAction(s, { type: 'mulligan', side, cards: s.players[side].hand.map(c => c.iid) });
        if (!r.ok) throw new Error(r.error);
        s = r.state;
      }
      for (const p of s.players) {
        const seen = [...p.hand, ...p.deck.slice(-4)].map(c => CARD[c.card].kind);
        expect(seen, `seed ${seed}`).toContain('champion');
      }
    }
  });
  it('both sides draw two cards from the late rounds on, but the second never empties a deck', () => {
    const at = (round: number, left: number) => {
      let s = position({}, {}, { round });
      s.players[0].deck.length = left;
      const had = s.players[0].hand.length;
      s = pass(pass(s));
      expect(s.round).toBe(round + 1);
      return s.players[0].hand.length - had;
    };
    expect(at(RULES.late - 2, 20)).toBe(1);
    expect(at(RULES.late - 1, 20)).toBe(2);
    expect(at(RULES.late + 1, 2)).toBe(1);
  });
});
