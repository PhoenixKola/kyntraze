/** TEST-ONLY mode bundles for the synthetic hero, shared by the engine tests and the dev-only browser harness (e2e/harness). Never imported by production code. */
import { activeRegistry } from '../../characters/resolve';
import type { TacticsBundle } from '../../tactics/content';
import { AH, H, S, baseForm, basic, form, sig, tech } from '../../tactics/content/lib';
import { ult } from '../../tactics/content/arts';
import type { HeroDef } from '../../tactics/core/types';
import type { BeastsBundle } from '../../beasts/content/register';
import { SPECIES_BY_ID } from '../../beasts/content/species';
import { registerArenaHero, type HeroDef as ArenaHeroDef } from '../../arena/content/kits';
import { registerArenaAbility } from '../../arena/core/abilities';

const F = 'fixture-hero';
const T = (id: string, name: string, cost: number, hits: number[], o = {}) =>
  tech(F, id, name, 'comet', 'Fixture technique.', cost, 1.1, 'single', H(...hits), o);
export const tacticsFixture = (): TacticsBundle => {
  const abilities = [
    basic(F, 'fixture-hero_attack0', 'Ping', 'dash', 'One clean hit.', H(1.0)),
    T('fixture-hero_q0', 'Prism Chain', 20, [0.4, 0.4, 0.4, 0.4], { cooldown: 1 }),
    T('fixture-hero_e0', 'Tether', 24, [1.1]),
    T('fixture-hero_r0', 'Collapse', 32, [1.6]),
    basic(F, 'fixture-hero_attack1', 'Ascent Ping', 'dash', 'A stronger hit.', H(1.2)),
    T('fixture-hero_q1', 'Ascent Chain', 22, [0.5, 0.5, 0.5]),
    T('fixture-hero_e1', 'Ascent Tether', 26, [1.3]),
    T('fixture-hero_r1', 'Ascent Collapse', 34, [1.8]),
    sig(F, 'fixture-hero_v1', 'Ascent Signature', 'form2', 'Signature.', 36, 1.3, 'adjacent', AH([2.0], [0.8])),
    basic(F, 'fixture-hero_attack2', 'Zenith Ping', 'dash', 'The strongest hit.', H(1.5)),
    T('fixture-hero_q2', 'Zenith Chain', 24, [0.6, 0.6, 0.6]),
    T('fixture-hero_e2', 'Zenith Tether', 28, [1.5]),
    T('fixture-hero_r2', 'Zenith Collapse', 36, [2.0]),
    sig(F, 'fixture-hero_v2', 'Zenith Signature', 'form2', 'Signature.', 40, 1.4, 'adjacent', AH([2.4], [1.0])),
  ];
  const hero: HeroDef = {
    id: F,
    name: 'Fixture',
    title: 'Test Hero',
    role: 'Test',
    rank: 2,
    stats: S(50, 40, 40, 80, 0.05),
    maxHp: 480,
    forms: [
      baseForm(['fixture-hero_attack0', 'fixture-hero_q0', 'fixture-hero_e0', 'fixture-hero_r0']),
      form(1, 1, 'Ascent', ['fixture-hero_attack1', 'fixture-hero_q1', 'fixture-hero_e1', 'fixture-hero_r1', 'fixture-hero_v1'], {
        edge: 'test',
        limit: 'test',
        unlock: 'test',
      }),
      form(2, 2, 'Zenith', ['fixture-hero_attack2', 'fixture-hero_q2', 'fixture-hero_e2', 'fixture-hero_r2', 'fixture-hero_v2'], {
        edge: 'test',
        limit: 'test',
        unlock: 'test',
      }),
    ],
  };
  const ultimate = ult(F, 'ult_fixture-hero', 'Fixture Nova', {
    icon: 'ult_sora',
    text: 'Test ultimate.',
    target: 'all',
    hits: H(1.5, 1.5),
  });
  return {
    hero,
    abilities,
    ultimate,
    milestones: [
      {
        id: 'ms_fixture',
        name: 'Fixture Trial',
        require: { kind: 'clear', contract: 'patrol' },
        forms: [
          [F, 1],
          [F, 2],
        ],
        text: 'Test milestone.',
      },
    ],
  };
};

export const beastsFixture = (): BeastsBundle => {
  const base = SPECIES_BY_ID.dawn_fledgling_echo;
  return {
    hero: F,
    species: {
      ...base,
      id: 'fixture_sprite_echo',
      name: 'Fixture Sprite Echo',
      family: 'fixture_sprite_echo',
      aff: 'umbral',
      learn: [
        [1, 'strike'],
        [1, 'pulse'],
        [1, 'breath'],
        [1, 'fixture_prism'],
        [20, 'clear'],
      ].map(([level, move]) => ({ level: level as number, move: move as string })),
      signature: 'fixture_prism',
      art: base.art,
    },
    moves: [
      {
        id: 'fixture_prism',
        name: 'Prism Lance',
        aff: 'umbral',
        cat: 'spirit',
        power: 50,
        acc: 100,
        cost: 12,
        prio: 0,
        signature: true,
        effects: [
          { k: 'drain', pct: 50 },
          { k: 'inflict', status: 'silence', chance: 100, dur: 2, to: 'foe' },
        ],
        text: 'Drains half the damage dealt and silences the foe (no shipped echo does both).',
      },
    ],
    trial: {
      id: 'trial_fixture',
      name: 'Fixture Trial',
      title: 'Echo of the test sprite',
      zone: 'heart',
      kind: 'trial',
      team: [{ species: 'fixture_sprite_echo', level: 26 }],
      skill: 3,
      coins: 300,
      sets: 'trial_fixture',
      portrait: 'mara',
      intro: 'Hold still.',
      win: 'The echo settles beside you.',
      lose: 'Try again.',
      requires: 'seal_spire',
    },
    spot: { at: { x: 680, y: 760 }, label: 'Fixture Trial: the test echo', portrait: 'mara' },
  };
};

/** registers the fixture athlete and its three abilities (unlike every shipped ability: one drags the core straight to the caster) */
export function installArenaFixture() {
  const M = (speed: number, strike: number, cdRate: number) => ({ speed, strike, cdRate, boostDrain: 1, reach: 0, dur: 10 });
  const ab = (id: string, slot: 0 | 1 | 2, cd: number, cost: number) => ({
    id,
    name: id.toUpperCase(),
    slot,
    cd,
    cost,
    blurb: 'fixture',
    icon: 'burst',
    tags: ['fixture'],
  });
  const def: ArenaHeroDef = {
    id: 'fixture-hero' as never,
    name: 'FIXTURE',
    title: 'Test',
    role: 'Striker',
    accent: '#33ccaa',
    style: 'test',
    familiar: 'Test Sprite',
    familiarKind: 'phoenix',
    stats: { power: 3, speed: 3, control: 3, defense: 3 },
    finisher: 'Test Finisher',
    finisherText: 'Test.',
    blurb: 'fixture',
    forms: [
      { id: 'base', name: 'Base', art: 'sora', threshold: 0, mods: M(1, 1, 1), blurb: '' },
      { id: 'ascent', name: 'Ascent', art: 'sora-f1', threshold: 30, mods: M(1.2, 1.1, 1.3), blurb: '' },
      { id: 'zenith', name: 'Zenith', art: 'sora-f2', threshold: 60, mods: M(1.3, 1.2, 1.5), blurb: '' },
    ],
    abilities: [ab('fx_pull', 0, 6, 10), ab('fx_hold', 1, 9, 10), ab('fx_burst', 2, 20, 20)],
  };
  registerArenaHero(def, activeRegistry() as never);
  /** unlike every shipped ability: drags the core straight to the caster (no projectile, no zone) */
  registerArenaAbility('fx_pull', (m, p) => {
    const dx = p.x - m.core.x,
      dy = p.y - m.core.y,
      l = Math.hypot(dx, dy) || 1;
    m.core.vx = (dx / l) * 700;
    m.core.vy = (dy / l) * 700;
  });
  registerArenaAbility('fx_hold', () => 0.5);
  registerArenaAbility('fx_burst', (m, p) => {
    for (const q of m.players)
      if (q.team !== p.team) {
        q.vx += 400;
        q.stagger = 20;
      }
  });
}
