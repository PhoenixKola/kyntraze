import { describe, expect, it } from 'vitest';
import { createMatch } from '../../legends/core/engine';
import { viewFor } from '../../legends/core/view';
import { DECKS, deckCards } from '../../legends/content/decks';

const match = (seed: number) => createMatch({ seed, decks: [deckCards(DECKS[0]), deckCards(DECKS[1])] }).state;

describe('what is left in your deck', () => {
  it('lists every card still to come, and nothing about the opponent', () => {
    const s = match(5),
      v = viewFor(s, 0);
    expect([...v.players[0].deckLeft!, ...v.players[0].hand.map(c => c.card)].sort()).toEqual([...deckCards(DECKS[0])].sort());
    expect(v.players[1].deckLeft).toBeUndefined();
    expect(viewFor(s, 1).players[0].deckLeft).toBeUndefined();
  });
  it('never gives the order away', () => {
    const s = match(9),
      before = viewFor(s, 0).players[0].deckLeft;
    s.players[0].deck.reverse();
    expect(viewFor(s, 0).players[0].deckLeft).toEqual(before);
  });
});
