import { afterEach, describe, expect, it, vi } from 'vitest';
import { accessKey } from '../../core/access';
import { suspendedKey } from '../../convergence/save/suspended';
import { keptKey } from '../../legends/save/suspended';
import { STORES as KEYS, profileKey } from '../../core/profileStore';
import { activeKey as arenaKey } from '../../arena/save/save';
import { activeKey as beastsKey } from '../../beasts/save/save';
import { activeKey as convergenceKey } from '../../convergence/save/save';
import { activeKey as legendsKey } from '../../legends/save/save';
import { activeKey as tacticsKey } from '../../tactics/save/save';
import { bondKey } from '../../bonds/profile';
import { nemesisKey } from '../../nemesis/ledger';
import { profileKey as nexusKey } from '../../nexus/save/profile';
import { masteryKey } from '../../sim/mastery/records';
import { activeSaveKey } from '../../sim/SaveSystem';

// Storage keys are a save-compatibility contract: these literals must never change.
const STORES: [string, () => string, string][] = [
  ['rush', activeSaveKey, 'kyntraze-b00-v1'],
  ['arena', arenaKey, 'kyntraze-arena-v1'],
  ['beasts', beastsKey, 'kyntraze-beasts-v1'],
  ['convergence', convergenceKey, 'kyntraze-convergence-v1'],
  ['legends', legendsKey, 'kyntraze-legends-v1'],
  ['tactics', tacticsKey, 'kyntraze-tactics-v1'],
  ['bonds', bondKey, 'kyntraze-bonds-v1'],
  ['nemesis', nemesisKey, 'kyntraze-nemesis-v1'],
  ['nexus', nexusKey, 'kyntraze-nexus-v1'],
  ['mastery', masteryKey, 'kyntraze-mastery-v1'],
  ['access', accessKey, 'kyntraze-access-v1'],
  ['rush run', () => profileKey(KEYS.rushRun), 'kyntraze-rush-run-v1'],
  ['tournament', suspendedKey, 'kyntraze-convergence-run-v1'],
  ['duel', keptKey, 'kyntraze-legends-duel-v1'],
];
const at = (search: string) => vi.stubGlobal('location', { search });

describe('P01 profile keys', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });
  it.each(STORES)('%s: normal, unlock-all and dev QA keys are unchanged', (_, key, base) => {
    at('');
    expect(key()).toBe(base);
    for (const q of ['?unlock=all', '?unlock=1', '?unlock=true']) {
      at(q);
      expect(key()).toBe(`${base}-unlockall`);
    }
    vi.stubEnv('DEV', true);
    at('?qa=1&unlock=all');
    expect(key()).toBe(`${base}-qa`);
    vi.stubEnv('DEV', false);
    at('?qa=1');
    expect(key()).toBe(base);
  });
  it('a missing location falls back to the real profile', () => {
    vi.stubGlobal('location', undefined);
    for (const [, key, base] of STORES) expect(key()).toBe(base);
  });
});
