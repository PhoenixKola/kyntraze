import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DECKS } from '../../legends/content/decks';
import { LESSONS } from '../../legends/tutorial/lessons';
import { legalActions } from '../../legends/core/board';
import { BACKS, DuelController, YOU } from '../../legends/presentation/controller';
import { blankSave } from '../../legends/save/save';

const settings = { ...blankSave().settings, speed: 'instant' as const };
type Options = ConstructorParameters<typeof DuelController>[3];
async function duel(options?: Options) {
  const ctl = new DuelController(DECKS[0], 31, settings, options);
  ctl.attach({ reset: () => undefined, sync: () => undefined, skip: () => undefined, show: async () => undefined });
  await yours(ctl);
  return ctl;
}
async function yours(ctl: DuelController) {
  for (let i = 0; i < 400 && !ctl.canAct && !ctl.over; i++) await vi.advanceTimersByTimeAsync(100);
}
/** plays a card if one can be played, otherwise passes */
async function move(ctl: DuelController) {
  const a = legalActions(ctl.state, YOU),
    x = a.find(x => x.type === 'play') ?? a.find(x => x.type === 'pass') ?? a.find(x => x.type === 'block') ?? a[0];
  expect(ctl.act(x)).toBeNull();
  await yours(ctl);
}
async function begun(options?: Options) {
  const ctl = await duel(options);
  ctl.act({ type: 'mulligan', side: YOU, cards: [] });
  await yours(ctl);
  return ctl;
}
describe('Legends: taking a move back', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    (globalThis as { window?: unknown }).window = globalThis;
  });
  afterEach(() => {
    vi.useRealTimers();
    delete (globalThis as { window?: unknown }).window;
  });

  it('restores the whole position, the log and the record, answer of the opponent included', async () => {
    const ctl = await begun();
    expect(ctl.canTakeBack).toBe(false); // the first hand is not a move to take back
    await move(ctl);
    const state = structuredClone(ctl.state),
      actions = structuredClone(ctl.record.actions),
      log = [...ctl.log],
      tale = structuredClone(ctl.tale.chapters);
    await move(ctl);
    expect(ctl.state.revision).toBeGreaterThan(state.revision);
    ctl.takeBack();
    expect(ctl.state).toEqual(state);
    expect(ctl.record.actions).toEqual(actions);
    expect(ctl.log).toEqual(log);
    expect(ctl.tale.chapters).toEqual(tale);
    expect(ctl.canAct).toBe(true);
    await move(ctl); // and the duel goes on from there
    expect(ctl.state.revision).toBeGreaterThan(state.revision);
  });
  it(`works ${BACKS} times a duel, and a duel left and continued remembers how many are gone`, async () => {
    const ctl = await begun();
    for (let i = 0; i < BACKS; i++) {
      await move(ctl);
      expect(ctl.backsLeft).toBe(BACKS - i);
      ctl.takeBack();
    }
    await move(ctl);
    expect(ctl.canTakeBack).toBe(false);
    const at = ctl.state.revision;
    ctl.takeBack();
    expect(ctl.state.revision).toBe(at);
    const again = await duel({ resume: { record: structuredClone(ctl.record), matchId: 'm' } });
    expect(again.backsLeft).toBe(0);
    expect(again.tale.chapters.at(-1)!.round).toBe(ctl.tale.chapters.at(-1)!.round);
  });
  it('does not exist in lessons or in the graduation duel', async () => {
    expect((await duel({ graduation: true })).takesBack).toBe(false);
    expect(new DuelController(DECKS[0], 31, settings, { lesson: LESSONS[0] }).takesBack).toBe(false);
  });
});
