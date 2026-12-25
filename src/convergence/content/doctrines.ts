/** 18 doctrines: after rounds 3, 8 and 14 a seat chooses one of three seeded, never-repeated options. They are passive match modifiers with a visible trade-off or a condition, never a free stat. Economy ones are applied by the match rules, combat and formation ones become Mods on the units that qualify. */
import type { Mods } from './mods';

export type DoctrineKind = 'economy' | 'combat' | 'formation';
export type Where = 'all' | 'front' | 'back' | 'solo';
export interface Economy {
  interestCap?: number;
  freeReroll?: boolean;
  xpCost?: number;
  income?: number;
  incomeOnLoss?: number;
  sellBonus?: number;
  aether?: number;
}
export interface Doctrine {
  id: string;
  name: string;
  kind: DoctrineKind;
  text: string;
  mods?: Partial<Mods>;
  where?: Where;
  economy?: Economy;
  capBonus?: number;
  virtual?: 'origin' | 'role';
}
export const DOCTRINE_ROUNDS = [3, 8, 14] as const;
export const DOCTRINES: readonly Doctrine[] = [
  {
    id: 'frugal_tithe',
    name: 'Frugal Tithe',
    kind: 'economy',
    text: 'Interest cap rises by 2 (to +5 per round).',
    economy: { interestCap: 2 },
  },
  {
    id: 'open_ledger',
    name: 'Open Ledger',
    kind: 'economy',
    text: 'The first reroll of every preparation is free.',
    economy: { freeReroll: true },
  },
  { id: 'scholars_toll', name: "Scholar's Toll", kind: 'economy', text: 'Training costs 3 Aether instead of 4.', economy: { xpCost: 3 } },
  {
    id: 'war_chest',
    name: 'War Chest',
    kind: 'economy',
    text: 'Gain 4 Aether now and 1 extra Aether of income every round.',
    economy: { aether: 4, income: 1 },
  },
  {
    id: 'brokers_seal',
    name: "Broker's Seal",
    kind: 'economy',
    text: 'Every unit you sell returns 1 extra Aether.',
    economy: { sellBonus: 1 },
  },
  {
    id: 'quiet_dividend',
    name: 'Quiet Dividend',
    kind: 'economy',
    text: 'Gain 2 Aether whenever you lose a player round.',
    economy: { incomeOnLoss: 2 },
  },
  { id: 'hardened_ranks', name: 'Hardened Ranks', kind: 'combat', text: 'All your fielded units gain 8% max HP.', mods: { hpPct: 8 } },
  {
    id: 'sharpened_oaths',
    name: 'Sharpened Oaths',
    kind: 'combat',
    text: 'All your fielded units deal 8% more damage.',
    mods: { atkPct: 8 },
  },
  {
    id: 'rapid_doctrine',
    name: 'Rapid Doctrine',
    kind: 'combat',
    text: 'All your fielded units recover 8% faster.',
    mods: { recoverPct: 8 },
  },
  {
    id: 'lantern_doctrine',
    name: 'Lantern Doctrine',
    kind: 'combat',
    text: 'All your fielded units start with 10 extra energy.',
    mods: { energyStart: 10 },
  },
  {
    id: 'fortified_lines',
    name: 'Fortified Lines',
    kind: 'combat',
    text: 'All your fielded units gain 12 armor and resistance.',
    mods: { armor: 12, resist: 12 },
  },
  {
    id: 'hunters_creed',
    name: "Hunter's Creed",
    kind: 'combat',
    text: 'All your fielded units deal 10% more damage to foes under half health.',
    mods: { lowPct: 10 },
  },
  {
    id: 'wide_muster',
    name: 'Wide Muster',
    kind: 'formation',
    text: 'Your field cap rises by 1, but every fielded unit has 6% less max HP.',
    capBonus: 1,
    mods: { hpPct: -6 },
  },
  {
    id: 'kinship',
    name: 'Kinship',
    kind: 'formation',
    text: 'Your most represented origin counts one extra member (ties: first in order).',
    virtual: 'origin',
  },
  {
    id: 'role_drill',
    name: 'Role Drill',
    kind: 'formation',
    text: 'Your most represented role counts one extra member (ties: first in order).',
    virtual: 'role',
  },
  {
    id: 'iron_front',
    name: 'Iron Front',
    kind: 'formation',
    text: 'Units in your two front rows gain 20 armor and resistance.',
    where: 'front',
    mods: { armor: 20, resist: 20 },
  },
  {
    id: 'backline_vow',
    name: 'Backline Vow',
    kind: 'formation',
    text: 'Units in your two back rows deal 10% more damage.',
    where: 'back',
    mods: { atkPct: 10 },
  },
  {
    id: 'lone_banner',
    name: 'Lone Banner',
    kind: 'formation',
    text: 'Units that are the only fielded member of their origin gain 8% attack and 8% max HP.',
    where: 'solo',
    mods: { atkPct: 8, hpPct: 8 },
  },
];
export const DOCTRINE = Object.fromEntries(DOCTRINES.map(d => [d.id, d])) as Record<string, Doctrine>;
