/** B50 The Fractured Paths: authored content. Chapters, encounters, the nine bosses with their public rules, relics, bargains, origins. Data only. */
import { type Encounter, bossById } from './encounters';
import type { HeroId, PveSetup } from '../core/types';

export interface Chapter {
  n: number;
  id: string;
  name: string;
  realm: string;
  map: string;
  scene: string;
  boss: string;
  optional: string | null;
  blurb: string;
}
export const CHAPTERS: readonly Chapter[] = [
  {
    n: 1,
    id: 'gloam',
    name: 'The Gloam Circuit',
    realm: 'Gloam Circuit',
    map: 'ad_map_1',
    scene: 'ad_story_1',
    boss: 'warden',
    optional: 'hollow_choir',
    blurb: 'Relay towers, endless roads and echoes that march in step.',
  },
  {
    n: 2,
    id: 'ashen',
    name: 'The Ashen Reliquary',
    realm: 'Ashen Reliquary',
    map: 'ad_map_2',
    scene: 'ad_story_2',
    boss: 'oathkeeper',
    optional: 'castellan',
    blurb: 'A burnt cloister where every oath is still being kept.',
  },
  {
    n: 3,
    id: 'aetherfall',
    name: 'The Aetherfall Citadel',
    realm: 'Aetherfall Citadel',
    map: 'ad_map_3',
    scene: 'ad_story_3',
    boss: 'seraph',
    optional: 'mirror_tyrant',
    blurb: 'White bridges over nothing, and a throne that has never spoken.',
  },
  {
    n: 4,
    id: 'paradox',
    name: 'The Paradox Expanse',
    realm: 'Paradox Expanse',
    map: 'ad_map_4',
    scene: 'ad_story_4',
    boss: 'regent',
    optional: 'chronophage',
    blurb: 'Stairs that go both ways, clocks that run backward.',
  },
  {
    n: 5,
    id: 'seam',
    name: 'The Seam',
    realm: 'The Seam',
    map: 'ad_map_5',
    scene: 'ad_story_5',
    boss: 'sovereign',
    optional: null,
    blurb: 'The crack in the Nexus, and everything that was dropped into it.',
  },
];

export interface Relic {
  id: string;
  name: string;
  text: string;
  glyph: string;
}
export const RELICS: readonly Relic[] = [
  { id: 'spark_coil', name: 'Spark Coil', text: 'Every duel starts with 1 energy already banked.', glyph: '⚡' },
  { id: 'glint_purse', name: 'Glint Purse', text: '+10 Glints after every won duel.', glyph: '◆' },
  { id: 'campfire_kit', name: 'Campfire Kit', text: 'Resting heals 3 more Core.', glyph: '♨' },
  { id: 'seal_ledger', name: 'Seal Ledger', text: 'Merchants charge 20% less.', glyph: '⚖' },
  { id: 'scout_lens', name: 'Scout Lens', text: 'Card rewards offer 4 cards instead of 3.', glyph: '◎' },
  { id: 'steady_ward', name: 'Steady Ward', text: 'Heal 2 Core after every won duel.', glyph: '❈' },
  { id: 'ember_heart', name: 'Ember Heart', text: 'Heal 6 Core now. Elite wins pay 50% more Glints.', glyph: '♥' },
  { id: 'bounty_mark', name: 'Bounty Mark', text: 'Elite and boss wins pay 50% more Glints.', glyph: '★' },
];
export const RELIC_MAX = 4;
export const relicById = (id: string) => RELICS.find(r => r.id === id);

export interface Bargain {
  id: string;
  name: string;
  text: string;
  cost: string;
  gain: string;
}
export const BARGAINS: readonly Bargain[] = [
  { id: 'lantern', name: 'Blood Lantern', text: 'A lantern that burns on whatever you can spare.', cost: 'Lose 5 Core', gain: 'A relic' },
  {
    id: 'pawn',
    name: 'Echo Pawnbroker',
    text: 'Buys a little of your future and temper a card with it.',
    cost: 'Pay 40 Glints',
    gain: 'Upgrade a card',
  },
  { id: 'idol', name: 'Hungry Idol', text: 'It eats names and gives back room in your deck.', cost: 'Lose 4 Core', gain: 'Remove a card' },
  {
    id: 'gambler',
    name: 'Seam Gambler',
    text: 'Everything has a price, and today the house is feeling kind.',
    cost: 'Lose 4 Core',
    gain: '55 Glints',
  },
  { id: 'pool', name: 'Mirror Pool', text: 'A calm surface that shows you rested.', cost: 'Pay 30 Glints', gain: 'Heal 10 Core' },
];

export interface Origin {
  hero: HeroId;
  name: string;
  line: string;
  relic: string;
  art: string;
  realm: string;
}
export const ORIGINS: readonly Origin[] = [
  {
    hero: 'kai',
    name: 'Kai, Kinetic Vanguard',
    line: 'Born on a Gloam relay tower, Kai walks the circuit to find where the Nexus lost its way.',
    relic: 'spark_coil',
    art: 'ad_origin_kai',
    realm: 'Gloam Circuit',
  },
  {
    hero: 'ren',
    name: 'Ren, Ashen Breaker',
    line: 'Ren came out of the Reliquary fire with a scar and a promise to break what keeps echoes in line.',
    relic: 'steady_ward',
    art: 'ad_origin_ren',
    realm: 'Ashen Reliquary',
  },
  {
    hero: 'sora',
    name: 'Sora, Starlit Archer',
    line: 'From above the Aetherfall, Sora saw the seam first, and knew the quiet came from there.',
    relic: 'scout_lens',
    art: 'ad_origin_sora',
    realm: 'Aetherfall Citadel',
  },
  {
    hero: 'vex',
    name: 'Vex, the Exile',
    line: 'Cast out of the Paradox Expanse, Vex answers every blow and remembers every one.',
    relic: 'campfire_kit',
    art: 'ad_origin_vex',
    realm: 'Paradox Expanse',
  },
  {
    hero: 'astra',
    name: 'Astra, Gravity Sovereign',
    line: 'Astra drew the Aetherfall down once already, and now weighs every echo against the sky it fell from.',
    relic: 'seal_ledger',
    art: 'ad_origin_astra',
    realm: 'Aetherfall Citadel',
  },
];
export const originOf = (h: HeroId) => ORIGINS.find(o => o.hero === h)!;

export const RUN = {
  core: 25,
  heal: 8,
  deckMin: 25,
  deckMax: 40,
  copies: 3,
  startGlints: 30,
  chapters: 5,
  offer: 3,
  maxAscension: 3,
  removeBase: 40,
  removeStep: 20,
  upgradePrice: 45,
  healPrice: 40,
  chapterHeal: 6,
  skipGlints: 8,
  afterglow: 5,
  afterglowElite: 3,
} as const;
export const GLINT_PRICE = { common: 25, rare: 45, epic: 75, champion: 100 } as const;
export const RELIC_PRICE = 70;

/** The engine setup for an encounter, from the run's carried state. */
export function setupOf(e: Encounter, carried: { core: number; reserve: number; ascension: number }): PveSetup {
  const b = e.boss ? bossById(e.boss) : null,
    plus = carried.ascension * 2;
  return {
    version: 1,
    boss: e.boss ?? e.id,
    name: b?.name ?? e.name,
    core: [Math.max(1, carried.core), e.core + plus],
    reserve: carried.reserve,
    energy: e.energy || undefined,
    passive: e.passive,
    start: e.start,
    arrive: e.arrive,
    phases: e.phases.map(p => ({ ...p, at: p.at + Math.floor(plus / 2) })),
    free: true,
  };
}

/** The same encounter with another Core; phase thresholds keep their share of it. */
export const withCore = (e: Encounter, core: number): Encounter => ({
  ...e,
  core,
  phases: e.phases.map(p => ({ ...p, at: Math.max(1, Math.round((p.at * core) / e.core)) })),
});
