/** The four champions' chains: nine awakened forms and four Overdrive states. None of these are deck cards. `cost` is the normal energy to awaken into the form; an Overdrive costs the fusion price. Each stage's `goals` are what it must do, counted only after entering it, before the next awakening. */
import { RULES, type CardDef, type Goal, type HeroId, type Trigger } from '../core/types';

const g = (on: Goal['on'], need: number, label: string): Goal => ({ on, need, label });

/* ---- passives shared along a chain */
const MOMENTUM: Trigger = { when: 'technique', perRound: 2, effects: [{ op: 'buff', who: 'self', atk: 1, until: 'round' }] };
const BRANDING: Trigger = { when: 'strike', effects: [{ op: 'mark', who: 'struck', mark: 'brand', n: 1 }] };
const OATHBLADE: Trigger = { when: 'strike', effects: [{ op: 'mark', who: 'struck', mark: 'oath', n: 1 }] };
const WEIGHTBLADE: Trigger = { when: 'strike', effects: [{ op: 'mark', who: 'struck', mark: 'weight', n: 1 }] };
const PRESSURE: Trigger = { when: 'technique', perRound: 1, effects: [{ op: 'mark', who: 'weakest', mark: 'weight', n: 1 }] };
const BOTH: Trigger = { when: 'resolved', cond: 'both', perRound: 1, effects: [{ op: 'draw', amount: 1 }] };

/** What the base champion cards carry: their opening passive and first goals. */
export const BASE: Record<string, { triggers: Trigger[]; goals: Goal[] }> = {
  kai: { triggers: [MOMENTUM], goals: [g('impact', 2, 'Deal damage with Kai’s strikes or Kai Techniques, on separate occasions')] },
  ren: { triggers: [BRANDING], goals: [g('impact', 2, 'Deal damage with Ren’s strikes or Ren Techniques, on separate occasions')] },
  sora: {
    triggers: [
      { when: 'summon', target: { side: 'enemy', label: 'an enemy unit' }, effects: [{ op: 'mark', who: 'target', mark: 'trace', n: 1 }] },
    ],
    goals: [g('affect', 2, 'Resolve Sora Techniques that affect units')],
  },
  astra: {
    triggers: [{ when: 'technique', perRound: 1, effects: [{ op: 'mark', who: 'weakest', mark: 'weight', n: 1 }] }],
    goals: [g('affect', 2, 'Resolve Astra Techniques that affect units')],
  },
  vex: {
    triggers: [{ when: 'summon', effects: [{ op: 'keyword', who: 'self', keyword: 'barrier', until: 'permanent' }] }],
    goals: [g('prevent', 2, 'Prevent damage to Vex with Barrier, Guard or Ward, on separate occasions')],
  },
};

type Draft = Omit<CardDef, 'allegiance' | 'rarity' | 'kind' | 'hero' | 'actor'>;
const chain = (hero: HeroId, kind: 'form' | 'overdrive', list: Draft[]): CardDef[] =>
  list.map(f => ({ ...f, allegiance: hero, kind, hero, rarity: 'champion', actor: { kind: 'hero', hero } }));
const od = RULES.fusion;

export const FORMS: CardDef[] = [
  ...chain('kai', 'form', [
    {
      id: 'kai_f1',
      name: 'Flarebound Kai',
      stage: 1,
      cost: 1,
      atk: 4,
      hp: 5,
      text: 'Momentum: +1 attack for each Technique you play (up to 2 each round). Your 2nd Technique each round gives 1 reserve energy.',
      triggers: [MOMENTUM, { when: 'technique', nth: 2, effects: [{ op: 'reserve', amount: 1 }] }],
      goals: [g('offensive', 1, 'Resolve a Kai Technique on an enemy')],
    },
    {
      id: 'kai_f2',
      name: 'Cometheart Kai',
      stage: 2,
      cost: 2,
      atk: 5,
      hp: 7,
      text: 'Momentum. Comet Chain: 1 time each round, when your Technique damages an enemy unit, deal 1 damage to the enemy Core.',
      triggers: [MOMENTUM, { when: 'resolved', cond: 'damagedEnemy', perRound: 1, effects: [{ op: 'core', amount: 1 }] }],
      goals: [
        g('combat', 1, 'Survive a combat where Kai strikes or is struck'),
        g('offensiveDamage', 1, 'Deal damage with a Kai Technique'),
      ],
    },
    {
      id: 'kai_f3',
      name: 'Stillfire Apex Kai',
      stage: 3,
      cost: 3,
      atk: 7,
      hp: 9,
      text: 'Momentum. Stillness: Kai gains Barrier at the start of each round. Unshaken.',
      triggers: [MOMENTUM, { when: 'roundStart', effects: [{ op: 'keyword', who: 'self', keyword: 'barrier', until: 'round' }] }],
    },
  ]),
  ...chain('ren', 'form', [
    {
      id: 'ren_f1',
      name: 'Crimson Ascendant Ren',
      stage: 1,
      cost: 1,
      atk: 5,
      hp: 5,
      text: 'When Ren strikes a unit, brand it with Ash and heal 1 damage from Ren.',
      triggers: [BRANDING, { when: 'strike', effects: [{ op: 'heal', who: 'self', amount: 1 }] }],
      goals: [g('harvest', 1, 'Defeat an enemy unit that Ren or a Ren Technique damaged')],
    },
    {
      id: 'ren_f2',
      name: 'Ashen Eclipse Ren',
      stage: 2,
      cost: 3,
      atk: 7,
      hp: 8,
      text: 'When Ren strikes a unit, brand it. 1 time each round, when a branded enemy unit is defeated, deal 1 damage to the enemy Core. Unshaken.',
      triggers: [BRANDING, { when: 'enemyDefeated', cond: 'branded', perRound: 1, effects: [{ op: 'core', amount: 1 }] }],
    },
  ]),
  ...chain('sora', 'form', [
    {
      id: 'sora_f1',
      name: 'Azure Sovereign Sora',
      stage: 1,
      cost: 1,
      atk: 3,
      hp: 6,
      text: '1 time each round, when your Technique affects an enemy unit, put 1 Star Trace on it.',
      triggers: [{ when: 'resolved', cond: 'hitEnemy', perRound: 1, effects: [{ op: 'mark', who: 'struck', mark: 'trace', n: 1 }] }],
      goals: [
        g('distinct', 3, 'Resolve different Sora Techniques'),
        g('allyAimed', 1, 'One of them touches an ally'),
        g('foeAimed', 1, 'One of them touches an enemy'),
      ],
    },
    {
      id: 'sora_f2',
      name: 'Eventide Seraph Sora',
      stage: 2,
      cost: 3,
      atk: 5,
      hp: 9,
      text: 'Alternation: 1 time each round, once your Techniques have touched both an ally and an enemy that round, draw 1 card. Unshaken.',
      triggers: [BOTH],
    },
  ]),
  ...chain('vex', 'form', [
    {
      id: 'vex_f1',
      name: 'Riftbound Vex',
      stage: 1,
      cost: 1,
      atk: 4,
      hp: 6,
      text: 'When Vex strikes a unit, put 1 Oath Mark on it.',
      triggers: [OATHBLADE],
      goals: [
        g('reaction', 2, 'Resolve Vex Reactive Techniques that take effect'),
        g('weather', 2, 'Vex survives separate hostile hits, taken or prevented'),
      ],
    },
    {
      id: 'vex_f2',
      name: 'Voidheart Exile Vex',
      stage: 2,
      cost: 3,
      atk: 6,
      hp: 9,
      text: 'When Vex strikes a unit, put 1 Oath Mark on it. 1 time each round, when your Reactive Technique takes effect, Vex gains Guard 2 and the enemy Core takes 1 damage. Unshaken.',
      triggers: [
        OATHBLADE,
        {
          when: 'resolved',
          cond: 'reactive',
          perRound: 1,
          effects: [
            { op: 'guard', who: 'self', amount: 2 },
            { op: 'core', amount: 1 },
          ],
        },
      ],
    },
  ]),
  ...chain('astra', 'form', [
    {
      id: 'astra_f1',
      name: 'Astral Dominion Astra',
      stage: 1,
      cost: 1,
      atk: 4,
      hp: 6,
      text: 'Gravity: the first Technique you play each round puts 1 Gravity Weight on the weakest enemy unit. When Astra strikes a unit, put 1 Gravity Weight on it.',
      triggers: [PRESSURE, WEIGHTBLADE],
      goals: [g('impact', 2, 'Deal damage with Astra’s strikes or Astra Techniques, on separate occasions')],
    },
    {
      id: 'astra_f2',
      name: 'Singularity Empress Astra',
      stage: 2,
      cost: 3,
      atk: 6,
      hp: 9,
      text: 'Gravity. Singularity: 1 time each round, when your Technique damages an enemy unit, deal 1 damage to the enemy Core. Unshaken.',
      triggers: [PRESSURE, WEIGHTBLADE, { when: 'resolved', cond: 'damagedEnemy', perRound: 1, effects: [{ op: 'core', amount: 1 }] }],
    },
  ]),
  ...chain('astra', 'overdrive', [
    {
      id: 'astra_od',
      name: 'Infinite Horizon Astra',
      stage: 2,
      cost: od,
      atk: 8,
      hp: 11,
      text: 'On fusion: put 2 Gravity Weight on every enemy unit and deal 1 damage to each. Strikes leave 1 Gravity Weight. Unshaken.',
      triggers: [
        {
          when: 'fuse',
          effects: [
            { op: 'mark', who: 'enemies', mark: 'weight', n: 2 },
            { op: 'damage', who: 'enemies', amount: 1 },
          ],
        },
        WEIGHTBLADE,
      ],
    },
  ]),
  ...chain('kai', 'overdrive', [
    {
      id: 'kai_od',
      name: 'Solar Overdrive Kai',
      stage: 3,
      cost: od,
      atk: 9,
      hp: 11,
      innate: ['breach'],
      text: 'On fusion: deal 2 damage to every enemy unit. Momentum, and Breach while fused. Unshaken.',
      triggers: [{ when: 'fuse', effects: [{ op: 'damage', who: 'enemies', amount: 2 }] }, MOMENTUM],
    },
  ]),
  ...chain('ren', 'overdrive', [
    {
      id: 'ren_od',
      name: 'Eclipse Overdrive Ren',
      stage: 2,
      cost: od,
      atk: 9,
      hp: 10,
      text: 'On fusion: brand every enemy unit. When Ren strikes a unit, brand it and heal 2 damage from Ren. Unshaken.',
      triggers: [
        { when: 'fuse', effects: [{ op: 'mark', who: 'enemies', mark: 'brand', n: 1 }] },
        BRANDING,
        { when: 'strike', effects: [{ op: 'heal', who: 'self', amount: 2 }] },
      ],
    },
  ]),
  ...chain('sora', 'overdrive', [
    {
      id: 'sora_od',
      name: 'Eventide Overdrive Sora',
      stage: 2,
      cost: od,
      atk: 7,
      hp: 11,
      text: 'On fusion: heal 3 damage from each of your units and put 1 Star Trace on every enemy unit. Keeps Alternation: draw 1 card. Unshaken.',
      triggers: [
        {
          when: 'fuse',
          effects: [
            { op: 'heal', who: 'allies', amount: 3 },
            { op: 'mark', who: 'enemies', mark: 'trace', n: 1 },
          ],
        },
        BOTH,
      ],
    },
  ]),
  ...chain('vex', 'overdrive', [
    {
      id: 'vex_od',
      name: 'Void Overdrive Vex',
      stage: 2,
      cost: od,
      atk: 8,
      hp: 11,
      text: 'On fusion: every ally gains Barrier this round. Vex gains Guard 2 at the start of each round, and strikes leave 1 Oath Mark. Unshaken.',
      triggers: [
        { when: 'fuse', effects: [{ op: 'keyword', who: 'allies', keyword: 'barrier', until: 'round' }] },
        { when: 'roundStart', effects: [{ op: 'guard', who: 'self', amount: 2 }] },
        OATHBLADE,
      ],
    },
  ]),
];
export const formId = (hero: HeroId, stage: number) => `${hero}_f${stage}`;
export const overdriveId = (hero: HeroId) => `${hero}_od`;
export const TOP: Record<string, number> = { kai: 3, ren: 2, sora: 2, vex: 2, astra: 2 };
