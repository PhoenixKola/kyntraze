import { describe, expect, it } from 'vitest';
import { learnset, SPECIES } from '../../beasts/content/species';
import { MOVE } from '../../beasts/content/moves';
import { activeOf, canUse, defaultRules, fighterFromCreature, newBattle, resolveTurn } from '../../beasts/core/battle';
import { firstToAct, threats } from '../../beasts/core/read';
import type { Creature, SpeciesId } from '../../beasts/core/types';

const mk = (species: SpeciesId, uid: string): Creature => {
  const moves = learnset(species)
    .filter(l => l.level <= 24)
    .slice(-4)
    .map(l => l.move);
  return {
    uid,
    species,
    nick: '',
    level: 24,
    xp: 0,
    bond: 0,
    hp: 9999,
    moves,
    known: moves,
    fav: false,
    lock: false,
    caught: 'haven',
    evoReady: false,
    deferred: false,
  };
};
const duel = (a: SpeciesId, b: SpeciesId, seed: number) =>
  newBattle(
    { name: 'A', fighters: [fighterFromCreature(mk(a, 'a')), fighterFromCreature(mk(a, 'a2'))], items: {}, kind: 'trainer', skill: 1 },
    { name: 'B', fighters: [fighterFromCreature(mk(b, 'b'))], items: {}, kind: 'trainer', skill: 1 },
    defaultRules(),
    seed,
  );
const ids = SPECIES.map(s => s.id);

describe('reading the opponent', () => {
  it('names the side that really acts first', () => {
    let checked = 0;
    for (let i = 0; i < 400; i++) {
      const s = duel(ids[i % ids.length], ids[(i * 7 + 3) % ids.length], i),
        mine = i % 4,
        theirs = activeOf(s, 1).moves.findIndex((m, k) => MOVE[m].prio === 0 && canUse(activeOf(s, 1), k).ok);
      if (theirs < 0 || !canUse(activeOf(s, 0), mine).ok) continue;
      if (i % 3 === 0) activeOf(s, 0).st.snare = 2;
      const said = firstToAct(s, mine),
        { events } = resolveTurn(s, [
          { t: 'move', slot: mine },
          { t: 'move', slot: theirs },
        ]),
        first = events.find(e => e.k === 'use' || e.k === 'charge') as { side: 0 | 1 };
      if (said === 'even') continue;
      checked++;
      expect(first.side, `${i}`).toBe(said === 'you' ? 0 : 1);
    }
    expect(checked).toBeGreaterThan(150);
  });
  it('speaks only of attacks that were shown, and its numbers hold in the fight', () => {
    let checked = 0;
    for (let i = 0; i < 300; i++) {
      const s = duel(ids[(i * 5) % ids.length], ids[(i * 3 + 1) % ids.length], i),
        foe = activeOf(s, 1),
        k = foe.moves.findIndex((m, n) => MOVE[m].cat !== 'status' && !MOVE[m].charge && !MOVE[m].delay && canUse(foe, n).ok);
      expect(threats(s, [])).toEqual([]);
      if (k < 0) continue;
      activeOf(s, 0).st.daze = 1; // so that nothing I do comes before the blow
      const { events } = resolveTurn(s, [
          { t: 'switch', to: 1 },
          { t: 'move', slot: k },
        ]),
        hits = events.filter(e => e.k === 'hit' && e.side === 0 && e.move === foe.moves[k]) as {
          i: number;
          amount: number;
          crit: boolean;
        }[];
      if (!hits.length || hits.some(h => h.crit)) continue;
      const [t] = threats(s, [foe.moves[k]], hits[0].i);
      const sum = hits.reduce((n, h) => n + h.amount, 0),
        pursued = MOVE[foe.moves[k]].effects.some(e => e.k === 'pursuit');
      if (pursued || !events.some(e => e.k === 'switch') || events.some(e => e.k === 'counter')) continue;
      checked++;
      expect(sum).toBeLessThanOrEqual(t.max);
      if (!t.ko) expect(sum).toBeGreaterThanOrEqual(t.min);
    }
    expect(checked).toBeGreaterThan(60);
  });
});
