import { describe, expect, it } from 'vitest';
import { lookAhead } from '../../legends/ai/lookAhead';
import { stats } from '../../legends/core/board';
import type { Action, State } from '../../legends/core/types';
import { viewFor } from '../../legends/core/view';
import { describe as say } from '../../legends/presentation/controller';
import { act, attack, block, events, held, play, position, ref, resolve, unit } from './kit';

const echo = (s: State): Action => ({ type: 'play', side: 0, card: held(s, 0, 'kai_echo'), targets: [ref(s, 0, 0)] });
/** the opponent attacks a wounded unit of yours, which blocks; you hold Silver Echo */
const underAttack = () => {
  let s = position(
    { units: [['n_aegis', { keywords: {}, damage: 2 }]], hand: ['kai_echo'] },
    { units: [['n_aegis', { keywords: {} }]] },
    { priority: 1, token: 1, initiator: 1 },
  );
  s = attack(s, 0);
  s = block(s, [0, 0]);
  while (s.priority !== 0) s = act(s, { type: 'pass', side: 1 });
  return s;
};
describe('the outcome shown before you confirm', () => {
  it('shows that Silver Echo saves the unit that would fall, exactly as the duel then plays out', () => {
    const s = underAttack(),
      me = unit(s, 0, 0)!.iid,
      without = lookAhead(viewFor(s, 0), null)!,
      withIt = lookAhead(viewFor(s, 0), echo(s))!;
    expect(without.units.find(u => u.iid === me)).toMatchObject({ fate: 'falls', health: [2, 0] });
    const seen = withIt.units.find(u => u.iid === me)!;
    expect(seen).toMatchObject({ fate: 'stays', saved: true });
    const real = resolve(act(s, echo(s)));
    expect(stats(real, unit(real, 0, 0)!).health).toBe(seen.health[1]);
    const lost = resolve(s);
    expect(unit(lost, 0, 0)).toBeNull();
  });
  it('counts a card already waiting to resolve and leaves the table itself untouched', () => {
    const start = position({ units: [['n_aegis', { keywords: {} }]] }, { hand: ['n_spark'] }, { priority: 1, token: 1, initiator: 1 }),
      s = play(start, 1, 'n_spark', [ref(start, 0, 0)]),
      view = viewFor(s, 0),
      copy = structuredClone(view);
    expect(lookAhead(view, null)!.units).toMatchObject([{ owner: 0, health: [4, 3], fate: 'stays', saved: false }]);
    expect(view).toEqual(copy);
  });
  it('is refused for a card that cannot be played', () => {
    const s = underAttack();
    expect(lookAhead(viewFor(s, 0), { type: 'play', side: 0, card: held(s, 0, 'kai_echo'), targets: [] })).toBeNull();
  });
});
it('the duel log names who a card is aimed at', () => {
  const start = position({ units: ['n_aegis'] }, { hand: ['n_spark'] }, { priority: 1, token: 1, initiator: 1 });
  events.length = 0;
  play(start, 1, 'n_spark', [ref(start, 0, 0)]);
  const e = events.find(x => x.type === 'play')!;
  expect(say(e, e.snap)).toBe('Opponent plays Rift Spark on your Aegis Shardbearer');
});
