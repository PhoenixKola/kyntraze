import { describe, expect, it } from 'vitest';
import { think } from '../../legends/ai/brain';
import { blankRates, noteDuel, percent, validateRates } from '../../legends/collection/rates';
import { CONTENT_VERSION } from '../../legends/content/cards';
import { ALL_DECKS, deckCards } from '../../legends/content/decks';
import { Deeds } from '../../legends/core/deeds';
import { applyAction, createMatch } from '../../legends/core/engine';
import { viewFor } from '../../legends/core/view';
import { RULES, type Action, type GameEvent, type Side } from '../../legends/core/types';
import { checked, dropDuel, keepDuel, keptKey, loadKept, type Kept } from '../../legends/save/suspended';

const mem = () => {
  const d = new Map<string, string>();
  return {
    getItem: (k: string) => d.get(k) ?? null,
    setItem: (k: string, v: string) => void d.set(k, v),
    removeItem: (k: string) => void d.delete(k),
  };
};
const decks = [deckCards(ALL_DECKS[0]), deckCards(ALL_DECKS[1])] as [string[], string[]];
function duel(max: number) {
  const actions: Action[] = [],
    events: GameEvent[] = [],
    first = createMatch({ seed: 61, decks });
  let s = first.state;
  events.push(...(first.events ?? []));
  for (let i = 0; i < max && s.phase !== 'over'; i++) {
    const side: Side = s.phase === 'mulligan' ? (s.players[0].mulliganed ? 1 : 0) : s.priority,
      a = think(viewFor(s, side), { tier: 'initiate', seed: 61 + side, deck: decks[side] }).action,
      r = applyAction(s, a);
    if (!r.ok) throw new Error(r.error);
    actions.push(a);
    events.push(...r.events);
    s = r.state;
  }
  return { s, actions, events };
}
const kept = (actions: Action[]): Kept => ({
  matchId: 'm1',
  record: { seed: 61, decks, rules: RULES.version, content: CONTENT_VERSION, actions } as Kept['record'],
  deck: ALL_DECKS[0],
  opponent: ALL_DECKS[1].id,
  tier: 'adept',
  round: 2,
});

describe('a duel left half way', () => {
  it('keeps an ordinary duel and a path fight side by side, each dropped alone', () => {
    const kv = mem(),
      k = kept(duel(30).actions);
    keepDuel(kv, 'duel', k);
    keepDuel(kv, 'path', { ...k, matchId: 'm2', fight: 'f' });
    expect(checked(loadKept(kv).duel)?.matchId).toBe('m1');
    dropDuel(kv, 'duel');
    expect(loadKept(kv).duel).toBeUndefined();
    expect(loadKept(kv).path?.fight).toBe('f');
    dropDuel(kv, 'path');
    expect(kv.getItem(keptKey())).toBeNull();
  });
  it('is never offered under other rules, and a step the rules refuse is caught', () => {
    const kv = mem(),
      k = kept(duel(20).actions);
    keepDuel(kv, 'duel', { ...k, record: { ...k.record, rules: -1 } as Kept['record'] });
    expect(loadKept(kv).duel).toBeUndefined();
    expect(
      checked({ ...k, record: { ...k.record, actions: [...k.record.actions, { type: 'play', side: 0, iid: 99999 } as never] } }),
    ).toBeNull();
    kv.setItem(keptKey(), '{"duel":');
    expect(loadKept(kv)).toEqual({});
  });
});

it('the recap adds up to what the enemy Core lost in fights and names a real round', () => {
  const { s, events } = duel(800),
    d = new Deeds();
  d.feed(events);
  expect(s.phase).toBe('over');
  const won = s.players[0].core > s.players[1].core ? 0 : 1,
    best = d.of(won);
  expect(best.length).toBeGreaterThan(0);
  expect(best.every((x, i) => !i || best[i - 1].damage >= x.damage)).toBe(true);
  for (const x of best) expect(x.core).toBeLessThanOrEqual(x.damage);
  const t = d.turn(won);
  if (t) {
    expect(t.round).toBeGreaterThan(0);
    expect(t.round).toBeLessThanOrEqual(s.round);
    expect(t.side).not.toBe(won);
  }
}, 60000);

describe('win rates', () => {
  it('counts per deck and per champion and survives rubbish', () => {
    let r = noteDuel(blankRates(), { id: 'a', name: 'A' }, ['ren'], true);
    r = noteDuel(r, { id: 'a', name: 'A2' }, ['ren', 'vex'], false);
    expect(r.decks.a).toEqual({ won: 1, played: 2, name: 'A2' });
    expect(percent(r.foes.ren!)).toBe(50);
    expect(validateRates(JSON.parse(JSON.stringify(r)))).toEqual(r);
    expect(validateRates({ decks: { a: { won: 9, played: 2 }, b: 4 }, foes: { ren: null, nobody: { won: 1, played: 1 } } })).toEqual({
      decks: { a: { won: 2, played: 2, name: 'Deck' } },
      foes: {},
    });
    for (let i = 0; i < 60; i++) r = noteDuel(r, { id: `d${i}`, name: 'D' }, [], true);
    expect(Object.keys(r.decks)).toHaveLength(40);
    expect(r.decks.d59).toBeTruthy();
  });
});
