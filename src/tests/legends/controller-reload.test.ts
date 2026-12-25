import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DECKS } from '../../legends/content/decks';
import { DuelController, type Stage } from '../../legends/presentation/controller';
import { blankSave } from '../../legends/save/save';

/** P04 M4: a table rebuilt while a picture is still playing (state reload) must not leave the duel waiting forever:
 *  the stalled picture is dropped and the opponent is scheduled again. */
describe('Legends controller: reload during playback', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    (globalThis as { window?: unknown }).window = globalThis;
  });
  afterEach(() => {
    vi.useRealTimers();
    delete (globalThis as { window?: unknown }).window;
  });

  it('a reload mid-picture lets the opponent act again', () => {
    const settings = { ...blankSave().settings, speed: 'normal' as const },
      ctl = new DuelController(DECKS[0], 31, settings);
    let shows = 0;
    const stage: Stage = {
      reset: () => undefined,
      sync: () => undefined,
      skip: () => undefined,
      show: () => {
        shows++;
        return new Promise<void>(() => undefined);
      },
    };
    ctl.attach(stage);
    vi.advanceTimersByTime(5000);
    expect(shows).toBeGreaterThan(0); // the opening picture is in flight and never finishes
    expect(ctl.act({ type: 'mulligan', side: 0, cards: [] })).toBe('Wait for the table');
    const before = structuredClone(ctl.state),
      them = 1 as const; // the computer always sits in seat 1
    for (const p of before.players) p.mulliganed = true;
    ctl.load({
      ...before,
      revision: before.revision + 1,
      round: 1,
      phase: 'main',
      priority: them,
      token: them,
      initiator: them,
      mainPasses: 0,
      stack: [],
      attack: null,
    });
    const at = ctl.state.revision;
    vi.advanceTimersByTime(5000);
    expect(ctl.state.revision).toBeGreaterThan(at); // the opponent acted on the reloaded table
  });
  it('numbers fall with the blow, never climb back while the damage is confirmed, and end on the true position', async () => {
    const ctl = new DuelController(DECKS[0], 31, { ...blankSave().settings, speed: 'normal' as const }),
      seen: number[][] = [];
    let clashed = false;
    const numbers = () => [ctl.shown.players[0].core, ...ctl.shown.players.flatMap(p => p.units).map(u => u?.health ?? 0)];
    ctl.attach({
      reset: () => undefined,
      sync: () => undefined,
      skip: () => undefined,
      show: async e => {
        if (e.type === 'clash') {
          clashed = true;
          for (const l of e.lanes) {
            if (l.blocker !== null) {
              ctl.wound(l.blocker, l.toBlocker);
              ctl.wound(l.attacker, l.toAttacker);
            }
            ctl.woundCore(0, l.toCore);
          }
        }
        if (clashed && (e.type === 'clash' || ('combat' in e && e.combat))) seen.push(numbers());
      },
    });
    await vi.advanceTimersByTimeAsync(3000);
    const s = structuredClone(ctl.state),
      unit = (iid: number, card: string, owner: 0 | 1, slot: number) =>
        ({
          iid,
          card,
          owner,
          slot,
          damage: 0,
          atk: 0,
          hp: 0,
          roundAtk: 0,
          roundHp: 0,
          keywords: {},
          exhausted: false,
          relic: null,
          marks: {},
          guard: 0,
          form: 0,
          overdrive: false,
          progress: {},
          hurtBy: [],
          uses: {},
        }) as never;
    for (const p of s.players) {
      p.mulliganed = true;
      p.hand = [];
    }
    s.players[0].units = [unit(901, 'kai_bulwark', 0, 0), null, null, null, null];
    s.players[1].units = [unit(911, 'ren_hammer', 1, 0), unit(912, 'ren_hammer', 1, 1), null, null, null];
    ctl.load({
      ...s,
      nextId: 950,
      revision: s.revision + 1,
      round: 5,
      phase: 'block',
      priority: 0,
      token: 1,
      tokenUsed: true,
      initiator: 1,
      mainPasses: 0,
      stack: [],
      attack: { side: 1, lanes: [911, 912].map(attacker => ({ attacker, blocker: null, blocked: false })) },
    } as never);
    const start = numbers();
    expect(ctl.act({ type: 'block', side: 0, blocks: [[911, 901]] })).toBeNull();
    for (let i = 0; i < 12 && !clashed; i++) {
      await vi.advanceTimersByTimeAsync(1500);
      if (ctl.canAct && !clashed) ctl.act({ type: 'pass', side: 0 });
    }
    await vi.advanceTimersByTimeAsync(10);
    expect(clashed).toBe(true);
    expect(seen.length).toBeGreaterThan(2);
    expect(seen[0][0]).toBeLessThan(start[0]);
    expect(seen[0][1]).toBeLessThan(start[1]);
    for (const n of seen) expect(n).toEqual(seen[0]);
    expect(ctl.shown.players[0].core).toBe(ctl.state.players[0].core);
  });
});
