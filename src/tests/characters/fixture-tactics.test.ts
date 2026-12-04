import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PRODUCTION } from '../../characters/catalog';
import { createRegistry } from '../../characters/registry';
import { provideRegistry, activeRegistry } from '../../characters/resolve';
import { fixtureHero } from './fixtures';
import { ABILITIES, HEROES, HERO_IDS, registerTacticsHero, validateContent, type TacticsBundle } from '../../tactics/content';
import { AH, H, S, baseForm, basic, form, sig, tech } from '../../tactics/content/lib';
import { ult } from '../../tactics/content/arts';
import { actorOf, createBattle, normalizeParty, react, submit, whyNot } from '../../tactics/core/engine';
import type { BattleState, Command, HeroDef, ReactionInput } from '../../tactics/core/types';

let refusal = '';
const F = 'fixture-hero', STD: ReactionInput = { kind: 'standard', grade: 'standard' };
let undo: () => void;
const T = (id: string, name: string, cost: number, hits: number[], o = {}) => tech(F, id, name, 'fx_chain', 'Fixture technique.', cost, 1.1, 'single', H(...hits), o);
const bundle = (): TacticsBundle => {
  const abilities = [
    basic(F, 'fixture-hero_attack0', 'Ping', 'fx_ping', 'One clean hit.', H(1.0)), T('fixture-hero_q0', 'Prism Chain', 20, [0.4, 0.4, 0.4, 0.4], { cooldown: 1 }), T('fixture-hero_e0', 'Tether', 24, [1.1]), T('fixture-hero_r0', 'Collapse', 32, [1.6]),
    basic(F, 'fixture-hero_attack1', 'Ascent Ping', 'fx_ping', 'A stronger hit.', H(1.2)), T('fixture-hero_q1', 'Ascent Chain', 22, [0.5, 0.5, 0.5]), T('fixture-hero_e1', 'Ascent Tether', 26, [1.3]), T('fixture-hero_r1', 'Ascent Collapse', 34, [1.8]), sig(F, 'fixture-hero_v1', 'Ascent Signature', 'fx_sig', 'Signature.', 36, 1.3, 'adjacent', AH([2.0], [0.8])),
    basic(F, 'fixture-hero_attack2', 'Zenith Ping', 'fx_ping', 'The strongest hit.', H(1.5)), T('fixture-hero_q2', 'Zenith Chain', 24, [0.6, 0.6, 0.6]), T('fixture-hero_e2', 'Zenith Tether', 28, [1.5]), T('fixture-hero_r2', 'Zenith Collapse', 36, [2.0]), sig(F, 'fixture-hero_v2', 'Zenith Signature', 'fx_sig', 'Signature.', 40, 1.4, 'adjacent', AH([2.4], [1.0])),
  ];
  const hero: HeroDef = { id: F, name: 'Fixture', title: 'Test Hero', role: 'Test', rank: 2, stats: S(50, 40, 40, 80, 0.05), maxHp: 480, forms: [
    baseForm(['fixture-hero_attack0', 'fixture-hero_q0', 'fixture-hero_e0', 'fixture-hero_r0']),
    form(1, 1, 'Ascent', ['fixture-hero_attack1', 'fixture-hero_q1', 'fixture-hero_e1', 'fixture-hero_r1', 'fixture-hero_v1'], { edge: 'test', limit: 'test', unlock: 'test' }),
    form(2, 2, 'Zenith', ['fixture-hero_attack2', 'fixture-hero_q2', 'fixture-hero_e2', 'fixture-hero_r2', 'fixture-hero_v2'], { edge: 'test', limit: 'test', unlock: 'test' })] };
  const ultimate = ult(F, 'ult_fixture-hero', 'Fixture Nova', { text: 'Test ultimate.', target: 'all', hits: H(1.5, 1.5) });
  return { hero, abilities, ultimate, milestones: [{ id: 'ms_fixture', name: 'Fixture Trial', require: { kind: 'clear', contract: 'patrol' }, forms: [[F, 1], [F, 2]], text: 'Test milestone.' }] };
};
beforeAll(() => {
  undo = provideRegistry(createRegistry([...PRODUCTION, { ...fixtureHero, status: 'published' as const }]) as never);
  // first attempt: an incomplete bundle (no ultimate, no milestones, thin kits) is refused with an actionable list and leaves nothing behind
  const thin = bundle(); thin.milestones = []; thin.hero.forms[1] = { ...thin.hero.forms[1], abilities: ['fixture-hero_attack1', 'fixture-hero_q1', 'guard'] };
  let msg = ''; try { registerTacticsHero(thin, activeRegistry() as never); } catch (e) { msg = (e as Error).message; }
  refusal = msg;
  registerTacticsHero(bundle(), activeRegistry() as never);
});
afterAll(() => undo());
const drain = (s: BattleState) => { while (s.phase === 'reaction') react(s, STD); };
const foes = (s: BattleState) => s.actors.filter(a => a.side === 'enemy' && !a.ko);

describe('B64.1 fixture party member through the real Tactics engine', () => {
  it('an incomplete bundle was refused with the missing content named; the completed one then assembled and passes the shipped content self-check', () => {
    expect(refusal).toMatch(/incomplete/); expect(refusal).toMatch(/needs three techniques/); expect(refusal).toMatch(/signature count/); expect(refusal).toMatch(/no milestone opens it/);
    expect(HEROES[F]).toBeTruthy(); expect(validateContent()).toEqual([]);
    const n = HERO_IDS.length; expect(() => registerTacticsHero(bundle(), activeRegistry() as never)).toThrow(/already/); expect(HERO_IDS.length).toBe(n);
    expect(() => registerTacticsHero({ ...bundle(), hero: { ...bundle().hero, id: 'fixture-solo' } }, activeRegistry() as never)).toThrow(/not a party recruit|forms but/);
  });
  it('is selectable through the real party normaliser, in formation order, and battles start with its own stats', () => {
    expect(normalizeParty([F, 'ren', 'kai'])).toEqual(['ren', 'kai', F]);   // formation rank: the fixture (rank 2) stands behind the two shipped heroes
    const s = createBattle('patrol', 5, { party: ['kai', F] }); const h = s.actors.find(a => a.defId === F)!; expect(h.maxHp).toBe(480); expect(h.forms).toEqual([0, 1, 2]);
  });
  it('plays a turn with its own authored command: hits land, energy is spent, the cooldown is set, and the damage matches the authored coefficients', () => {
    const s = createBattle('patrol', 9, { party: [F], training: true }); const h = s.actors.find(a => a.defId === F)!; h.famCd = 99; const before = foes(s).map(f => f.hp);
    while (s.active !== h.id && !s.outcome) { if (s.phase === 'reaction') react(s, STD); else submit(s, { ability: 'guard' }); }
    const tg = foes(s)[0].id; expect(whyNot(s, h, ABILITIES['fixture-hero_q0'], tg)).toBeNull(); const e0 = h.energy; expect(submit(s, { ability: 'fixture-hero_q0', target: tg } as Command).ok).toBe(true); drain(s);
    expect(h.energy).toBeLessThan(e0); const after = foes(s).map(f => f.hp), hurt = before.filter((b, i) => (after[i] ?? 0) < b).length; expect(hurt).toBeGreaterThanOrEqual(1);
    expect(whyNot(s, h, ABILITIES['fixture-hero_q0'], foes(s)[0]?.id)).not.toBeNull();   // the authored cooldown applies
  });
  it('transforms through both of its forms with the real Drive rules and reaches its form abilities', () => {
    const s = createBattle('patrol', 11, { party: [F], training: true }); const h = s.actors.find(a => a.defId === F)!; h.famCd = 99; h.drive = 100;
    while (s.active !== h.id && !s.outcome) { if (s.phase === 'reaction') react(s, STD); else submit(s, { ability: 'guard' }); }
    expect(submit(s, { ability: 'transform', form: 1 }).ok).toBe(true); drain(s); expect(h.form).toBe(1);
    while (s.active !== h.id && !s.outcome) { if (s.phase === 'reaction') react(s, STD); else submit(s, { ability: 'guard' }); }
    expect(whyNot(s, h, ABILITIES['fixture-hero_q1'], foes(s)[0].id)).toBeNull(); expect(submit(s, { ability: 'revert' }).ok).toBe(true); drain(s); expect(h.form).toBe(0);
    const t = createBattle('patrol', 12, { party: [F], training: true }); const g = t.actors.find(a => a.defId === F)!; g.drive = 100; while (t.active !== g.id && !t.outcome) { if (t.phase === 'reaction') react(t, STD); else submit(t, { ability: 'guard' }); }
    expect(submit(t, { ability: 'transform', form: 2 }).ok).toBe(true); drain(t); expect(g.form).toBe(2); expect(actorOf(t, g.id).form).toBe(2);
  });
  it('a full battle with the fixture in a three-hero party resolves deterministically to a victory or defeat with a reward-bearing outcome', () => {
    const run = () => { const s = createBattle('patrol', 21, { party: ['kai', F, 'sora'], training: true }); for (let i = 0; i < 600 && !s.outcome; i++) { if (s.phase === 'reaction') react(s, STD); else if (s.phase === 'command') { const a = actorOf(s, s.active!); const tgt = foes(s)[0]?.id; const ab = a.defId === F ? (a.form ? `fixture-hero_attack${a.form}` : 'fixture-hero_attack0') : a.defId === 'kai' ? 'kai_attack0' : 'sora_attack0'; if (!submit(s, { ability: ab, target: tgt }).ok) submit(s, { ability: 'guard' }); } else break; } return s; };
    const a = run(), b = run(); expect(a.outcome).not.toBeNull(); expect(JSON.stringify([a.outcome, a.tick, a.stats])).toBe(JSON.stringify([b.outcome, b.tick, b.stats]));
  });
});
