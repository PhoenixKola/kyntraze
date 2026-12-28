import { describe, expect, it } from 'vitest';
import type { GameEvent } from '../../legends/core/types';
import { Tale } from '../../legends/presentation/tale';

const KAI = 11,
  FOE = 21;
/** a table with your Kai and an enemy Paradox Regent, at the given health */
const snap = (kai: number, foe: number, core = 25) => ({
  players: [
    { core: 25, units: [{ iid: KAI, def: 'kai_champion', owner: 0, health: kai }] },
    { core, units: [{ iid: FOE, def: 'sora_regent', owner: 1, health: foe }] },
  ],
  stack: [],
});
const tell = (events: [object, ReturnType<typeof snap>][]) => {
  const t = new Tale();
  for (const [e, s] of events) t.tell({ ...e, snap: s } as unknown as GameEvent);
  return t.chapters.at(-1)!;
};
const round = [{ type: 'round', round: 3, token: 0 }, snap(5, 7)] as [object, ReturnType<typeof snap>];

describe('Legends duel log', () => {
  it('puts what a Technique did under the Technique, with health before and after', () => {
    const c = tell([
      round,
      [{ type: 'play', side: 0, inst: { iid: 1, card: 'kai_lance' }, targets: [`u:${FOE}`] }, snap(5, 7)],
      [{ type: 'cast', side: 0, item: 9, card: 'kai_lance', targets: [] }, snap(5, 7)],
      [{ type: 'pass', side: 1 }, snap(5, 7)],
      [{ type: 'resolve', side: 0, item: 9, card: 'kai_lance', targets: [], boosted: false }, snap(5, 7)],
      [{ type: 'damage', unit: FOE, amount: 3, combat: false }, snap(5, 4)],
    ]);
    const s = c.steps[0];
    expect([s.kind, s.title, s.on]).toEqual(['play', 'cast', 'enemy Paradox Regent']);
    expect(s.facts).toEqual([{ id: FOE, side: 1, card: 'sora_regent', from: 7, to: 4, fate: null, notes: [] }]);
    expect(c.steps[1].facts).toEqual([]); // the pass in between did nothing
  });
  it('names a field as opened, not summoned', () => {
    const c = tell([round, [{ type: 'play', side: 0, inst: { iid: 1, card: 'kai_circuit' }, targets: [] }, snap(5, 7)]]);
    expect(c.steps[0].title).toBe('opened the field');
  });
  it('tells the blows of an attack in one step, and after the cards that answered it', () => {
    const attack = [{ type: 'attack', side: 0, attackers: [KAI] }, snap(5, 7)] as [object, ReturnType<typeof snap>],
      clash = [
        [{ type: 'clash', side: 0, lanes: [] }, snap(5, 7)],
        [{ type: 'damage', unit: FOE, amount: 3, combat: true }, snap(5, 4)],
        [{ type: 'core', side: 1, amount: 2, combat: true }, snap(5, 4, 23)],
        [{ type: 'damage', unit: KAI, amount: 5, combat: true }, snap(0, 4, 23)],
        [{ type: 'death', side: 0, unit: KAI, card: 'kai_champion' }, snap(0, 4, 23)],
      ] as [object, ReturnType<typeof snap>][];
    const plain = tell([round, attack, ...clash]);
    expect(plain.steps.map(s => s.title)).toEqual(['attacked']);
    expect(plain.steps[0].facts.map(f => [f.card, f.from, f.to, f.fate])).toEqual([
      ['sora_regent', 7, 4, null],
      [null, 25, 23, null],
      ['kai_champion', 5, 0, 'falls'],
    ]);
    const answered = tell([
      round,
      attack,
      [{ type: 'play', side: 0, inst: { iid: 1, card: 'kai_guard' }, targets: [`u:${KAI}`] }, snap(5, 7)],
      ...clash,
    ]);
    expect(answered.steps.map(s => s.title)).toEqual(['attacked', 'cast', 'struck']);
    expect(answered.steps[0].facts).toEqual([]);
    expect(answered.steps[2].facts).toHaveLength(3);
  });
});
