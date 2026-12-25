import { describe, expect, it } from 'vitest';
import {
  defaultRules,
  fighterFromCreature,
  legalCommands,
  newBattle,
  resolveTurn,
  type BattleState,
  type Side,
} from '../../beasts/core/battle';
import { applyBattle } from '../../beasts/core/session';
import { STORAGE_MAX, TEAM_MAX, evolve, makeCreature, newJournal, rosterFull, type Journal } from '../../beasts/core/progress';
import { SPECIES_BY_ID } from '../../beasts/content/species';
import type { Creature } from '../../beasts/core/types';

const sideOf = (name: string, team: Creature[], items: Record<string, number>, kind: Side['kind']) => ({
  name,
  fighters: team.map(c => fighterFromCreature(c)),
  items,
  kind,
  skill: 1,
});
function wild(j: Journal, foe: Creature, seed: number, items: Record<string, number>, storageFull = false): BattleState {
  return newBattle(
    sideOf('You', j.team, items, 'player'),
    sideOf('Wild', [foe], {}, 'wild'),
    defaultRules({ wild: true, canBind: true, canFlee: true, storageFull }),
    seed,
  );
}
/** throws seals until one holds or the seals run out, returning the final state */
function bindUntil(s: BattleState): BattleState {
  for (let i = 0; i < 20 && s.phase !== 'over'; i++) {
    const seal = legalCommands(s, 0).find(c => c.t === 'bind');
    if (!seal) break;
    s = resolveTurn(s, [seal, { t: 'brace' }]).state;
  }
  return s;
}

describe('resonance binding rules', () => {
  it('each throw consumes exactly one seal, success or not, and a held seal ends the battle bound', () => {
    let held = 0,
      broke = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const j = newJournal('T');
      j.team = [makeCreature(j, 'cinderling', 30, 'starter')];
      const foe = makeCreature(j, 'mossprig', 4, 'haven');
      const s0 = wild(j, foe, seed, { seal: 3 }),
        s1 = resolveTurn(s0, [legalCommands(s0, 0).find(c => c.t === 'bind')!, { t: 'brace' }]).state;
      expect(s1.sides[0].items.seal).toBe(2);
      if (s1.result?.reason === 'bound') held++;
      else {
        broke++;
        expect(s1.phase).not.toBe('over');
        expect(s1.sides[1].fighters[0].hp).toBeGreaterThan(0);
      }
    }
    expect(held).toBeGreaterThan(0);
    expect(broke).toBeGreaterThan(0);
  });
  it('a bound creature joins the team while there is room, then storage; it is added once and the spent seal stays spent', () => {
    for (const teamSize of [1, TEAM_MAX]) {
      const j = newJournal('T');
      j.items = { seal: 30 };
      j.team = Array.from({ length: teamSize }, () => makeCreature(j, 'cinderling', 40, 'starter'));
      const foe = makeCreature(j, 'mossprig', 3, 'haven');
      let s = wild(j, foe, 11, { ...j.items });
      s.sides[1].fighters[0].hp = 1;
      s = bindUntil(s);
      expect(s.result?.reason).toBe('bound');
      const spent = 30 - (s.sides[0].items.seal ?? 0),
        before = j.team.length + j.storage.length;
      const out = applyBattle(j, s, { zone: 'haven', wildFoe: foe });
      expect(out.boundWhere).toBe(teamSize < TEAM_MAX ? 'team' : 'storage');
      expect(j.team.length + j.storage.length).toBe(before + 1);
      expect(j.items.seal).toBe(30 - spent);
      expect(j.records.binds).toBe(1);
      expect(j.owned.mossprig).toBe(1);
    }
  });
  it('with team and storage full no seal can be thrown at all', () => {
    const j = newJournal('T');
    j.items = { seal: 5 };
    j.team = Array.from({ length: TEAM_MAX }, () => makeCreature(j, 'cinderling', 20, 'starter'));
    j.storage = Array.from({ length: STORAGE_MAX }, () => makeCreature(j, 'dewfin', 5, 'haven'));
    expect(rosterFull(j)).toBe(true);
    const s = wild(j, makeCreature(j, 'mossprig', 3, 'haven'), 3, { ...j.items }, true);
    expect(legalCommands(s, 0).some(c => c.t === 'bind')).toBe(false);
    const after = resolveTurn(s, [{ t: 'bind', seal: 'seal' }, { t: 'brace' }]).state;
    expect(after.sides[0].items.seal).toBe(5);
    expect(after.result).toBeNull();
  });
  it('a creature that breaks free stays in battle and nothing joins the journal', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const j = newJournal('T');
      j.team = [makeCreature(j, 'cinderling', 30, 'starter')];
      const foe = makeCreature(j, 'flintusk', 6, 'haven');
      const s0 = wild(j, foe, seed, { seal: 1 }),
        s1 = resolveTurn(s0, [{ t: 'bind', seal: 'seal' }, { t: 'brace' }]).state;
      if (s1.result) continue;
      expect(s1.sides[1].fighters[0].fainted).toBe(false);
      expect(legalCommands(s1, 0).some(c => c.t === 'bind')).toBe(false);
      return;
    }
    throw new Error('no seed broke free');
  });
});

describe('evolution rules', () => {
  it('evolves exactly one stage into the real next species and keeps its identity', () => {
    const j = newJournal('T');
    const c = makeCreature(j, 'cinderling', 16, 'starter');
    j.team = [c];
    const uid = c.uid,
      next = SPECIES_BY_ID.cinderling.to!;
    const r = evolve(j, c);
    expect(r).toEqual({ ok: true, from: 'cinderling', to: next });
    expect(c.uid).toBe(uid);
    expect(c.level).toBe(16);
    expect(j.records.evolutions).toBe(1);
    expect(j.owned[next]).toBe(1);
  });
  it('a final form cannot evolve and nothing changes', () => {
    const j = newJournal('T');
    let id = 'cinderling';
    while (SPECIES_BY_ID[id].to) id = SPECIES_BY_ID[id].to!;
    const c = makeCreature(j, id, 50, 'starter');
    j.team = [c];
    const before = JSON.stringify(j);
    expect(evolve(j, c).ok).toBe(false);
    expect(JSON.stringify(j)).toBe(before);
  });
});
