import { describe, expect, it } from 'vitest';
import { prepareRun } from '../app/runSetup';
import type { ModeChoice } from '../app/ui/ModeSelect';
import { REALM_ARENAS } from '../content/arenas';

const NOW = Date.UTC(2026, 11, 25);
const run = (mode: Partial<ModeChoice>, arena: Parameters<typeof prepareRun>[1] = 'gloam', seed = '42') =>
  prepareRun({ id: 'classic', ...mode } as ModeChoice, arena, seed, NOW);

describe('a run prepared from the menus', () => {
  it('keeps a classic run on a classic arena and leaves its plan empty', () => {
    expect(run({})).toMatchObject({ seed: 42, arena: 'gloam', setup: { plan: null } });
    expect(run({}, REALM_ARENAS[0]).arena).toBe('gloam');
  });
  it('takes seed, arena and hero of a daily challenge from the calendar, never from the menus', () => {
    const a = run({ id: 'daily_challenge' }, 'ashen', '1'),
      b = run({ id: 'daily_challenge' }, 'gloam', '999');
    expect(a).toEqual(b);
    expect(a.setup.challengeId).toBeTruthy();
  });
  it('locks the Vex trial to Vex and moves an expedition into a realm', () => {
    expect(run({ id: 'vex_trial', chapter: 2 }).setup.hero).toBe('vex');
    expect(REALM_ARENAS).toContain(run({ id: 'fracture_expedition' }).arena);
  });
  it('starts an odyssey in the entry realm', () => {
    expect(run({ id: 'odyssey', entry: 'ashen' })).toMatchObject({ arena: 'ashen', setup: { odyssey: { entry: 'ashen' } } });
  });
  it('stacks the opt-in rules on a classic plan and carries the partner', () => {
    const r = run({ living: true, mastery: true, coop: 'ren' });
    expect(r.setup.coop).toBe('ren');
    expect(r.setup.plan).not.toBeNull();
    expect(r.setup.plan).not.toEqual(run({ living: true }).setup.plan);
  });
  it('keeps the dojo solo and free of other rules', () => {
    const r = run({ dojo: true, coop: 'ren', living: true });
    expect(r.setup.coop).toBeUndefined();
    expect(r.setup.plan).toEqual(run({ dojo: true }).setup.plan);
  });
});
