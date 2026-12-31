/** Equipment and battle supplies. Three slots, three rarities, curated perks; every number is data. Percentages add up across slots and are capped in progression/stats.ts. */
import type { AbilityDef } from '../core/types';
import { A } from './lib';

export type Slot = 'focus' | 'armor' | 'charm';
export type Rarity = 'common' | 'rare' | 'relic';
export const SLOTS: readonly Slot[] = ['focus', 'armor', 'charm'];
export const SLOT_NAME: Record<Slot, string> = { focus: 'Weapon focus', armor: 'Armour', charm: 'Talisman' };
export type PerkId =
  'breaker' | 'weakness' | 'keen' | 'bulwark' | 'laststand' | 'warded' | 'kindled' | 'surge' | 'familiar' | 'link' | 'zenith' | TalentPerk;
/** perks only talents give */
export type TalentPerk =
  | 'opener'
  | 'executioner'
  | 'momentum'
  | 'unyielding'
  | 'counterstrike'
  | 'vampiric'
  | 'awaken'
  | 'enduring'
  | 'resonance'
  | 'markmaster'
  | 'rally'
  | 'precision'
  | 'alert'
  | 'afterglow'
  | 'bastion'
  | 'overflow'
  | 'finisher';
export const PERKS: Record<PerkId, string> = {
  breaker: 'Breaks guards 20% faster',
  weakness: '+15% damage against a weakness',
  keen: 'Critical hits deal ×1.7 instead of ×1.5',
  bulwark: 'Guard blocks 55% instead of 45%',
  laststand: 'Takes 20% less damage below 30% HP',
  warded: 'Starts battle behind a shield worth 15% of max HP',
  kindled: 'Starts battle with 20 more Energy',
  surge: 'Starts battle with 20 more Drive',
  familiar: 'Familiar assists hit 35% harder',
  link: 'Adds 5 to every Link gain this hero causes',
  zenith: 'Starts battle with 30 Ultimate charge',
  opener: 'The first damaging move of a battle deals 30% more',
  executioner: '+20% damage against foes below 35% HP',
  momentum: 'Every damaging move in a row adds 6% damage, up to 24%. Being hurt ends the run',
  unyielding: 'Once per battle, survives a fatal blow with 1 HP',
  counterstrike: 'Counters hit 50% harder',
  vampiric: 'Basic attacks heal 12% of the damage they deal',
  awaken: 'Transforming takes less than half the usual time',
  enduring: 'Forms last one more action and drain a quarter less Drive',
  resonance: 'A move that hits a weakness returns 8 Energy',
  markmaster: '+12% damage against foes under any mark, burn or weakening',
  rally: 'Guarding also heals the weakest ally by 8%',
  precision: 'Perfectly timed attacks deal 10% more and give 6 Drive',
  alert: 'The first turn of a battle comes in half the time',
  afterglow: 'Breaking a guard gives 15 Energy and 15 Drive',
  bastion: 'Guarding raises a shield worth 10% of max HP',
  overflow: 'Overdrive lasts one more action',
  finisher: 'Ultimates deal 20% more damage',
};
/** fractions of the hero's level stats; crit is added as is */
export interface Bonus {
  hp?: number;
  atk?: number;
  pow?: number;
  def?: number;
  spd?: number;
  crit?: number;
}
export interface ItemDef {
  id: string;
  name: string;
  slot: Slot;
  rarity: Rarity;
  level: number;
  bonus: Bonus;
  perk?: PerkId;
  price: number /** relics also cost realm materials when bought */;
  materials?: Record<string, number> /** a quest reward: never sold in the shop, never sold back */;
  keepsake?: boolean;
  text: string;
  icon: string;
}
const it = (
  id: string,
  name: string,
  slot: Slot,
  rarity: Rarity,
  level: number,
  price: number,
  bonus: Bonus,
  text: string,
  o: Partial<ItemDef> = {},
): ItemDef => ({ id, name, slot, rarity, level, price, bonus, text, icon: `gear_${id}`, ...o });
const LIST: ItemDef[] = [
  it(
    'wraps_apprentice',
    'Apprentice Wraps',
    'focus',
    'common',
    1,
    80,
    { atk: 0.06, pow: 0.06 },
    'Plain cloth that steadies either kind of strike.',
  ),
  it('ember_knuckle', 'Ember Knuckles', 'focus', 'common', 3, 180, { atk: 0.12 }, 'Iron that still holds the Expanse’s heat.'),
  it('starglass_lens', 'Starglass Lens', 'focus', 'common', 3, 180, { pow: 0.12 }, 'Gathers ki to a finer point.'),
  it('breaker_gauntlet', 'Breaker Gauntlet', 'focus', 'rare', 5, 380, { atk: 0.1 }, 'Cut from a Sentinel’s own fist.', { perk: 'breaker' }),
  it('prism_edge', 'Prism Edge', 'focus', 'rare', 6, 420, { atk: 0.09, pow: 0.09 }, 'Finds the colour a foe cannot bear.', {
    perk: 'weakness',
  }),
  it(
    'oathforged_claw',
    'Oathforged Claw',
    'focus',
    'relic',
    8,
    720,
    { atk: 0.14, pow: 0.14, crit: 0.05 },
    'The Oathkeeper’s verdict, worn on the hand.',
    { perk: 'keen', materials: { gloam_core: 6 } },
  ),
  it('travel_vest', 'Traveller’s Vest', 'armor', 'common', 1, 80, { hp: 0.08 }, 'Honest padding for long roads.'),
  it('shard_plate', 'Shardplate', 'armor', 'common', 2, 160, { def: 0.18 }, 'Crystal scavenged from the Hollow line.'),
  it('windrunner_coat', 'Windrunner Coat', 'armor', 'common', 4, 200, { spd: 0.05, hp: 0.04 }, 'Light enough to act first.'),
  it('warden_mantle', 'Warden’s Mantle', 'armor', 'rare', 4, 400, { hp: 0.14, def: 0.1 }, 'It remembers how to hold a seam.', {
    perk: 'bulwark',
  }),
  it('phoenix_raiment', 'Phoenix Raiment', 'armor', 'rare', 7, 440, { hp: 0.12, spd: 0.03 }, 'Burns brightest near the end.', {
    perk: 'laststand',
  }),
  it('null_aegis', 'Null Aegis', 'armor', 'relic', 8, 760, { hp: 0.18, def: 0.2 }, 'A wing of the Seraph, folded into a shield.', {
    perk: 'warded',
    materials: { ashen_ember: 6 },
  }),
  it('spark_charm', 'Spark Charm', 'charm', 'common', 1, 90, {}, 'A first breath of Energy.', { perk: 'kindled' }),
  it('drive_band', 'Drive Band', 'charm', 'common', 2, 150, {}, 'Wakes the will early.', { perk: 'surge' }),
  it('keen_pendant', 'Keen Pendant', 'charm', 'common', 3, 170, { crit: 0.06 }, 'A watchful red eye.'),
  it('kinship_bell', 'Kinship Bell', 'charm', 'rare', 5, 360, { hp: 0.05 }, 'Your familiar answers it gladly.', { perk: 'familiar' }),
  it('bond_knot', 'Bondknot', 'charm', 'rare', 5, 360, { spd: 0.02 }, 'Two threads, one pull.', { perk: 'link' }),
  it('chrono_sigil', 'Chrono Sigil', 'charm', 'relic', 9, 700, { spd: 0.06 }, 'A stolen moment, kept for later.', {
    perk: 'zenith',
    materials: { paradox_glass: 6 },
  }),
  ...(
    [
      ['relay_key', 'Relay Key', 'charm', { spd: 0.03, atk: 0.04, pow: 0.04 }, 'surge', 'It opens the tower that opened first.'],
      [
        'amber_lantern',
        'Lantern Left On',
        'armor',
        { hp: 0.1, def: 0.08 },
        'kindled',
        'Someone trimmed it for a runner who might come back.',
      ],
      ['ember_banner', 'Last Banner', 'armor', { def: 0.12, atk: 0.06 }, 'laststand', 'Singed, not burned.'],
      ['gate_seal', 'Broken Order', 'focus', { atk: 0.08, pow: 0.08 }, 'breaker', 'The order to abandon the gate, finally broken.'],
      ['tuning_fork', 'Patient Fork', 'focus', { pow: 0.14, spd: 0.02 }, 'zenith', 'It rings only for patient hands.'],
      ['star_disc', 'Watcher’s Disc', 'charm', { crit: 0.07, spd: 0.02 }, 'keen', 'Still tracking the seam.'],
      ['mirror_pendant', 'Honest Shard', 'charm', { hp: 0.06, def: 0.06 }, 'warded', 'It was never copied.'],
      [
        'thread_compass',
        'Loose End',
        'charm',
        { hp: 0.05, atk: 0.05, pow: 0.05 },
        'link',
        'Wound neatly by someone who meant to come back.',
      ],
    ] as [string, string, Slot, Bonus, PerkId, string][]
  ).map(([id, name, slot, bonus, perk, text]) => it(id, name, slot, 'rare', 1, 0, bonus, text, { perk, keepsake: true })),
];
export const ITEMS: Record<string, ItemDef> = Object.fromEntries(LIST.map(i => [i.id, i]));
export const ITEM_IDS = LIST.map(i => i.id);

export type SupplyId = 'draught' | 'vial' | 'ember';
export interface SupplyDef {
  id: SupplyId;
  name: string;
  price: number;
  text: string;
  ability: string;
  icon: string;
}
export const SUPPLIES: Record<SupplyId, SupplyDef> = {
  draught: {
    id: 'draught',
    name: 'Mending Draught',
    price: 40,
    text: 'Restores 35% of one hero’s max HP.',
    ability: 'item_draught',
    icon: 'sup_draught',
  },
  vial: { id: 'vial', name: 'Ether Vial', price: 45, text: 'Restores 50 Energy to one hero.', ability: 'item_vial', icon: 'sup_vial' },
  ember: {
    id: 'ember',
    name: 'Phoenix Ember',
    price: 130,
    text: 'Raises a fallen hero with 30% HP.',
    ability: 'item_ember',
    icon: 'sup_ember',
  },
};
export const SUPPLY_IDS = Object.keys(SUPPLIES) as SupplyId[];
export const SUPPLY_CAP = 5;
const item = (o: Pick<AbilityDef, 'id' | 'name' | 'icon' | 'text' | 'target' | 'supply' | 'restore'>): AbilityDef =>
  A({ kind: 'item', owner: 'common', delay: 0.8, ...o });
export const ITEM_ABILITIES: AbilityDef[] = [
  item({
    id: 'item_draught',
    name: 'Mending Draught',
    icon: 'sup_draught',
    text: SUPPLIES.draught.text,
    target: 'ally',
    supply: 'draught',
    restore: { hp: 0.35 },
  }),
  item({
    id: 'item_vial',
    name: 'Ether Vial',
    icon: 'sup_vial',
    text: SUPPLIES.vial.text,
    target: 'ally',
    supply: 'vial',
    restore: { energy: 50 },
  }),
  item({
    id: 'item_ember',
    name: 'Phoenix Ember',
    icon: 'sup_ember',
    text: SUPPLIES.ember.text,
    target: 'fallen',
    supply: 'ember',
    restore: { revive: 0.3 },
  }),
];

/** Tempering, the lasting use for spare shards: each step adds 15% of the piece's own bonuses (a little HP for pieces that carry none). */
export const TEMPER_MAX = 3,
  TEMPER_STEP = 0.15,
  TEMPER_BARE_HP = 0.015;
export const TEMPER_COST: Record<Rarity, [number, number, number]> = {
  common: [120, 220, 360],
  rare: [200, 340, 520],
  relic: [320, 500, 760],
};

export const MATERIALS: Record<string, string> = {
  gloam_core: 'Gloam Core',
  ashen_ember: 'Ashen Ember',
  aether_feather: 'Aether Feather',
  paradox_glass: 'Paradox Glass',
};
