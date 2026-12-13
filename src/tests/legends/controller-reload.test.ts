import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DECKS } from '../../legends/content/decks';
import { DuelController, type Stage } from '../../legends/presentation/controller';
import { blankSave } from '../../legends/save/save';

/** P04 M4: a table rebuilt while a picture is still playing (state reload) must not leave the duel waiting forever:
 *  the stalled picture is dropped and the opponent is scheduled again. */
describe('Legends controller: reload during playback', () => {
  beforeEach(() => { vi.useFakeTimers(); (globalThis as { window?: unknown }).window = globalThis; });
  afterEach(() => { vi.useRealTimers(); delete (globalThis as { window?: unknown }).window; });

  it('a reload mid-picture lets the opponent act again', () => {
    const settings = { ...blankSave().settings, speed: 'normal' as const }, ctl = new DuelController(DECKS[0], 31, settings);
    let shows = 0; const stage: Stage = { reset: () => undefined, sync: () => undefined, skip: () => undefined, show: () => { shows++; return new Promise<void>(() => undefined); } };
    ctl.attach(stage);
    vi.advanceTimersByTime(5000);
    expect(shows).toBeGreaterThan(0);                     // the opening picture is in flight and never finishes
    expect(ctl.act({ type: 'mulligan', side: 0, cards: [] })).toBe('Wait for the table');
    const before = structuredClone(ctl.state), them = 1 as const;   // the computer always sits in seat 1
    for (const p of before.players) p.mulliganed = true;
    ctl.load({ ...before, revision: before.revision + 1, round: 1, phase: 'main', priority: them, token: them, initiator: them, mainPasses: 0, stack: [], attack: null });
    const at = ctl.state.revision;
    vi.advanceTimersByTime(5000);
    expect(ctl.state.revision).toBeGreaterThan(at);         // the opponent acted on the reloaded table
  });
});
