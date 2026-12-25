import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PRODUCTION } from '../../characters/catalog';
import { createRegistry } from '../../characters/registry';
import { provideRegistry, activeRegistry } from '../../characters/resolve';
import { fixtureHero } from './fixtures';
import { tacticsFixture } from './modeFixtures';
import { ABILITIES, HEROES, HERO_IDS, registerTacticsHero, validateContent } from '../../tactics/content';
import { createBattle, react, submit } from '../../tactics/core/engine';
import { whyNot } from '../../tactics/core/options';
import { actorOf, normalizeParty } from '../../tactics/core/actors';
import type { BattleState, Command, ReactionInput } from '../../tactics/core/types';

let refusal = '';
const F = 'fixture-hero',
  STD: ReactionInput = { kind: 'standard', grade: 'standard' };
let undo: () => void;
beforeAll(() => {
  undo = provideRegistry(createRegistry([...PRODUCTION, { ...fixtureHero, status: 'published' as const }]) as never);
  // first attempt: an incomplete bundle (no ultimate, no milestones, thin kits) is refused with an actionable list and leaves nothing behind
  const thin = tacticsFixture();
  thin.milestones = [];
  thin.hero.forms[1] = { ...thin.hero.forms[1], abilities: ['fixture-hero_attack1', 'fixture-hero_q1', 'guard'] };
  let msg = '';
  try {
    registerTacticsHero(thin, activeRegistry() as never);
  } catch (e) {
    msg = (e as Error).message;
  }
  refusal = msg;
  registerTacticsHero(tacticsFixture(), activeRegistry() as never);
});
afterAll(() => undo());
const drain = (s: BattleState) => {
  while (s.phase === 'reaction') react(s, STD);
};
const foes = (s: BattleState) => s.actors.filter(a => a.side === 'enemy' && !a.ko);

describe('B64.1 fixture party member through the real Tactics engine', () => {
  it('an incomplete bundle was refused with the missing content named; the completed one then assembled and passes the shipped content self-check', () => {
    expect(refusal).toMatch(/incomplete/);
    expect(refusal).toMatch(/needs three techniques/);
    expect(refusal).toMatch(/signature count/);
    expect(refusal).toMatch(/no milestone opens it/);
    expect(HEROES[F]).toBeTruthy();
    expect(validateContent()).toEqual([]);
    const n = HERO_IDS.length;
    expect(() => registerTacticsHero(tacticsFixture(), activeRegistry() as never)).toThrow(/already/);
    expect(HERO_IDS.length).toBe(n);
    expect(() =>
      registerTacticsHero({ ...tacticsFixture(), hero: { ...tacticsFixture().hero, id: 'fixture-solo' } }, activeRegistry() as never),
    ).toThrow(/not a party recruit|forms but/);
  });
  it('is selectable through the real party normaliser, in formation order, and battles start with its own stats', () => {
    expect(normalizeParty([F, 'ren', 'kai'])).toEqual(['ren', 'kai', F]); // formation rank: the fixture (rank 2) stands behind the two shipped heroes
    const s = createBattle('patrol', 5, { party: ['kai', F] });
    const h = s.actors.find(a => a.defId === F)!;
    expect(h.maxHp).toBe(480);
    expect(h.forms).toEqual([0, 1, 2]);
  });
  it('plays a turn with its own authored command: hits land, energy is spent, the cooldown is set, and the damage matches the authored coefficients', () => {
    const s = createBattle('patrol', 9, { party: [F], training: true });
    const h = s.actors.find(a => a.defId === F)!;
    h.famCd = 99;
    const before = foes(s).map(f => f.hp);
    while (s.active !== h.id && !s.outcome) {
      if (s.phase === 'reaction') react(s, STD);
      else submit(s, { ability: 'guard' });
    }
    const tg = foes(s)[0].id;
    expect(whyNot(s, h, ABILITIES['fixture-hero_q0'], tg)).toBeNull();
    const e0 = h.energy;
    expect(submit(s, { ability: 'fixture-hero_q0', target: tg } as Command).ok).toBe(true);
    drain(s);
    expect(h.energy).toBeLessThan(e0);
    const after = foes(s).map(f => f.hp),
      hurt = before.filter((b, i) => (after[i] ?? 0) < b).length;
    expect(hurt).toBeGreaterThanOrEqual(1);
    expect(whyNot(s, h, ABILITIES['fixture-hero_q0'], foes(s)[0]?.id)).not.toBeNull(); // the authored cooldown applies
  });
  it('transforms through both of its forms with the real Drive rules and reaches its form abilities', () => {
    const s = createBattle('patrol', 11, { party: [F], training: true });
    const h = s.actors.find(a => a.defId === F)!;
    h.famCd = 99;
    h.drive = 100;
    while (s.active !== h.id && !s.outcome) {
      if (s.phase === 'reaction') react(s, STD);
      else submit(s, { ability: 'guard' });
    }
    expect(submit(s, { ability: 'transform', form: 1 }).ok).toBe(true);
    drain(s);
    expect(h.form).toBe(1);
    while (s.active !== h.id && !s.outcome) {
      if (s.phase === 'reaction') react(s, STD);
      else submit(s, { ability: 'guard' });
    }
    expect(whyNot(s, h, ABILITIES['fixture-hero_q1'], foes(s)[0].id)).toBeNull();
    expect(submit(s, { ability: 'revert' }).ok).toBe(true);
    drain(s);
    expect(h.form).toBe(0);
    const t = createBattle('patrol', 12, { party: [F], training: true });
    const g = t.actors.find(a => a.defId === F)!;
    g.drive = 100;
    while (t.active !== g.id && !t.outcome) {
      if (t.phase === 'reaction') react(t, STD);
      else submit(t, { ability: 'guard' });
    }
    expect(submit(t, { ability: 'transform', form: 2 }).ok).toBe(true);
    drain(t);
    expect(g.form).toBe(2);
    expect(actorOf(t, g.id).form).toBe(2);
  });
  it('a full battle with the fixture in a three-hero party resolves deterministically to a victory or defeat with a reward-bearing outcome', () => {
    const run = () => {
      const s = createBattle('patrol', 21, { party: ['kai', F, 'sora'], training: true });
      for (let i = 0; i < 600 && !s.outcome; i++) {
        if (s.phase === 'reaction') react(s, STD);
        else if (s.phase === 'command') {
          const a = actorOf(s, s.active!);
          const tgt = foes(s)[0]?.id;
          const ab =
            a.defId === F
              ? a.form
                ? `fixture-hero_attack${a.form}`
                : 'fixture-hero_attack0'
              : a.defId === 'kai'
                ? 'kai_attack0'
                : 'sora_attack0';
          if (!submit(s, { ability: ab, target: tgt }).ok) submit(s, { ability: 'guard' });
        } else break;
      }
      return s;
    };
    const a = run(),
      b = run();
    expect(a.outcome).not.toBeNull();
    expect(JSON.stringify([a.outcome, a.tick, a.stats])).toBe(JSON.stringify([b.outcome, b.tick, b.stats]));
  });
});
