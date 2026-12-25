/** TEST-ONLY Legends bundle for the synthetic hero. Cards reuse shipped effect vocabulary but compose a technique no shipped hero has (draw 2 + ping every enemy). */
import { CARD } from '../../legends/content/cards';
import type { CardDef } from '../../legends/core/types';
import type { LegendsBundle } from '../../legends/content/register';

const H = 'fixture-hero';
const T = (id: string, name: string, extra: Partial<CardDef>): CardDef =>
  ({
    id: `${H}_${id}`,
    name,
    allegiance: H as never,
    rarity: 'common',
    kind: 'technique',
    timing: 'deliberate',
    cost: 2,
    text: 'Fixture.',
    ...extra,
  }) as CardDef;
const U = (id: string, name: string, atk: number, hp: number, cost: number): CardDef =>
  ({
    id: `${H}_${id}`,
    name,
    allegiance: H as never,
    rarity: 'common',
    kind: 'unit',
    cost,
    atk,
    hp,
    actor: CARD.kai_lancer.actor,
    text: 'Fixture unit.',
  }) as CardDef;
const goal = (need: number) => [{ on: 'impact' as const, need, label: `Fixture goal ${need}` }];
const state = (
  id: string,
  name: string,
  kind: 'form' | 'overdrive',
  stage: number,
  cost: number,
  atk: number,
  hp: number,
  goals?: CardDef['goals'],
): CardDef =>
  ({
    id,
    name,
    allegiance: H as never,
    kind,
    hero: H as never,
    rarity: 'champion',
    stage,
    cost,
    atk,
    hp,
    actor: { kind: 'hero', hero: H as never },
    text: 'Fixture state.',
    triggers: [{ when: 'strike', effects: [{ op: 'heal', who: 'self', amount: 1 }] }],
    ...(goals ? { goals } : {}),
  }) as CardDef;

export const legendsFixture = (): LegendsBundle => ({
  hero: H,
  base: { triggers: [{ when: 'technique', perRound: 1, effects: [{ op: 'draw', amount: 1 }] }], goals: goal(2) },
  cards: [
    {
      id: `${H}_champion`,
      name: 'Fixture, Test Hero',
      allegiance: H as never,
      kind: 'champion',
      hero: H as never,
      stage: 0,
      rarity: 'champion',
      cost: 3,
      atk: 3,
      hp: 5,
      actor: { kind: 'hero', hero: H as never },
      text: 'Fixture champion.',
      triggers: [{ when: 'technique', perRound: 1, effects: [{ op: 'draw', amount: 1 }] }],
      goals: goal(2),
    } as CardDef,
    {
      id: `${H}_beast`,
      name: 'Test Sprite',
      allegiance: H as never,
      kind: 'familiar',
      hero: H as never,
      rarity: 'common',
      cost: 3,
      atk: 2,
      hp: 3,
      actor: { kind: 'familiar', art: 'phoenix', ranged: true },
      text: 'Fixture familiar. Fuses with the final form.',
    } as CardDef,
    U('scout', 'Fixture Scout', 2, 2, 2),
    U('guard', 'Fixture Guard', 2, 4, 3),
    U('lancer', 'Fixture Lancer', 4, 3, 4),
    T('prism', 'Prism Draw', {
      text: 'Draw 2 cards and deal 1 damage to every enemy unit.',
      effects: [
        { op: 'draw', amount: 2 },
        { op: 'damage', who: 'enemies', amount: 1 },
      ],
      boost: { at: 1, text: 'Ascent: deal 1 more.', effects: [{ op: 'damage', who: 'enemies', amount: 1 }] },
    }),
    T('bolt', 'Fixture Bolt', {
      cost: 3,
      text: 'Deal 3 damage to an enemy unit.',
      targets: [{ side: 'enemy', label: 'an enemy unit' }],
      effects: [{ op: 'damage', who: 'target', amount: 3 }],
      boost: { at: 2, text: 'Zenith: deal 2 more.', effects: [{ op: 'damage', who: 'target', amount: 2 }] },
    }),
    T('ward', 'Fixture Ward', {
      cost: 1,
      timing: 'reactive',
      text: 'Give an ally Barrier this round.',
      targets: [{ side: 'ally', label: 'an ally' }],
      effects: [{ op: 'keyword', who: 'target', keyword: 'barrier', until: 'round' }],
    }),
  ],
  states: [
    state(`${H}_f1`, 'Ascent Fixture', 'form', 1, 1, 4, 6, goal(2)),
    state(`${H}_f2`, 'Zenith Fixture', 'form', 2, 3, 6, 8),
    state(`${H}_od`, 'Overdrive Fixture', 'overdrive', 2, 2, 8, 10),
  ],
  deck: { name: 'Fixture Prism', blurb: 'The test-only starter: summon, awaken and fuse.' },
  starter: [
    [`${H}_champion`, 1],
    [`${H}_beast`, 1],
    [`${H}_scout`, 2],
    [`${H}_guard`, 2],
    [`${H}_lancer`, 2],
    [`${H}_prism`, 2],
    [`${H}_bolt`, 2],
    [`${H}_ward`, 2],
    ['n_vial', 2],
    ['n_ember', 2],
    ['n_edge', 2],
    ['n_crest', 2],
    ['n_relay', 2],
    ['n_cache', 2],
    ['n_lens', 2],
    ['n_sanctuary', 2],
  ],
});
