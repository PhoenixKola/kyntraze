import { describe, expect, it } from 'vitest';
import { simulate } from '../../convergence/core/battle';
import type { BattleSpec } from '../../convergence/core/battle/shared';
import { cellId, distance } from '../../convergence/core/hex';
import { UNIT } from '../../convergence/content/units';
import { abilityText } from '../../convergence/content/describe';
import { neutralAt } from '../../convergence/core/pace';
import { newMatch } from '../../convergence/core/match';
import { NEUTRALS, RIFT_NEUTRALS } from '../../convergence/content/neutrals';

const sp = (uid: number, def: string, side: 0 | 1, c: number, r: number, o: Partial<BattleSpec> = {}): BattleSpec => ({
  uid,
  def,
  rank: 1,
  side,
  cell: cellId(c, r),
  ...o,
});
const READY = { energyStart: 100 };

describe('the Rift host in Convergence', () => {
  it('the Chain Warden brings the farthest foe to its side and leaves it exposed', () => {
    const r = simulate([sp(1, 'chain_warden', 0, 3, 4, { mods: READY }), sp(2, 'aegis', 1, 3, 3), sp(3, 'lancer', 1, 3, 0)], 1);
    const pull = r.events.find(e => e.kind === 'knock' && e.ability === 'pull')!;
    expect(pull.target).toBe(3);
    expect(distance(pull.to, cellId(3, 4))).toBe(1);
    expect(r.events.some(e => e.kind === 'status' && e.target === 3 && e.ability === 'expose')).toBe(true);
  });
  it('without a free cell beside it the Warden strikes the foe in front', () => {
    const ring = [2, 4].map((c, i) => sp(10 + i, 'aegis', 0, c, 7));
    const near = [2, 3, 4].map((c, i) => sp(20 + i, 'aegis', 1, c, 6));
    const r = simulate([sp(1, 'chain_warden', 0, 3, 7, { mods: READY }), ...ring, ...near, sp(3, 'lancer', 1, 3, 2)], 1);
    const first = r.events.find(e => e.kind === 'hit' && e.ability === 'long_chain')!;
    expect(first.target).toBeGreaterThanOrEqual(20);
  });
  it('a Shard Brood leaves two young that act on their own and never keep a lost side alive', () => {
    const r = simulate(
        [sp(1, 'shard_brood', 0, 3, 4, { mods: { hpPct: -60 } }), sp(4, 'aegis', 0, 0, 7), sp(2, 'kai', 1, 3, 3, { rank: 2 })],
        3,
      ),
      fall = r.events.find(e => e.kind === 'death' && e.actor === 1)!,
      young = r.events.filter(e => e.kind === 'summon' && e.ability === 'shardling');
    expect(young).toHaveLength(2);
    expect(young.every(e => e.tick === fall.tick)).toBe(true);
    expect(r.events.some(e => e.kind === 'attack' && young.some(y => y.actor === e.actor))).toBe(true);
    const alone = simulate([sp(1, 'shard_brood', 0, 3, 4, { mods: { hpPct: -60 } }), sp(2, 'kai', 1, 3, 3, { rank: 2 })], 3);
    expect(alone.winner).toBe(1);
    expect(alone.reason).toBe('wipe');
  });
  it('the bell of the Null Herald takes energy, never below zero', () => {
    const r = simulate([sp(1, 'null_herald', 0, 3, 5, { mods: READY }), sp(2, 'aegis', 1, 3, 3), sp(3, 'lancer', 1, 2, 3)], 1),
      taken = r.events.filter(e => e.kind === 'energy' && e.amount < 0);
    expect(taken.length).toBeGreaterThan(0);
    expect(taken.every(e => e.energy >= 0 && e.actor === 1)).toBe(true);
  });
  it('the Burrower stuns the strongest foe where it surfaces; the Mender heals from what it hits', () => {
    const b = simulate([sp(1, 'rift_burrower', 0, 3, 6, { mods: READY }), sp(2, 'aegis', 1, 3, 3), sp(3, 'kai', 1, 3, 1)], 1),
      up = b.events.find(e => e.kind === 'dash')!;
    expect(up.target).toBe(3);
    expect(b.events.some(e => e.kind === 'stun' && e.target === 3 && e.tick === up.tick)).toBe(true);
    const m = simulate([sp(1, 'pulse_mender', 0, 3, 6), sp(2, 'bruiser', 0, 3, 4), sp(3, 'kai', 1, 3, 3)], 1);
    expect(m.events.some(e => e.kind === 'heal' && e.actor === 1 && e.target === 2)).toBe(true);
  });
  it('says what it does', () => {
    expect(abilityText(UNIT.chain_warden)).toContain('Drags the farthest foe within 5 cells');
    expect(abilityText(UNIT.null_herald)).toContain('takes 30 energy');
    expect(abilityText(UNIT.pulse_mender)).toContain('heals the most wounded ally');
    expect(abilityText(UNIT.rift_burrower)).toContain('stuns for 0.9 s');
  });
  it('each tournament draws one of two encounters for every neutral round, and an old one keeps the first set', () => {
    const seen = new Set<string>();
    for (let s = 1; s < 40; s++) {
      const m = newMatch(s);
      for (const round of [1, 5, 9, 13, 17, 21]) seen.add(neutralAt(m, round)!.id);
    }
    expect(seen.size).toBe(12);
    expect(neutralAt({ round: 1 })!.id).toBe(NEUTRALS[0].id);
    expect(neutralAt({ round: 4, short: true, rift: 2 })!.id).toBe(RIFT_NEUTRALS[1].id);
  });
});
