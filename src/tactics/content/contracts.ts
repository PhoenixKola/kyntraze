/** The contract route: the practice encounters taken in order for lasting rewards, the named milestones that open forms, ultimates and shop stock, and the difficulty profiles. Recommended levels are derived from the XP the route itself pays, so nothing demands grinding. */
import { idsFor } from '../../characters/catalog';
import { levelFor } from '../progression/levels';
import { ENCOUNTERS, HUNT_IDS } from './encounters';

export interface ContractDef {
  id: string /** the contract that must be cleared first */;
  after: string | null;
  level: number;
  xp: number;
  shards: number;
  material: string;
  materials: number /** granted on the first clear */;
  item?: string;
  supplies?: Partial<Record<'draught' | 'vial' | 'ember', number>>;
}
const REALM_MATERIAL = { gloam: 'gloam_core', ashen: 'ashen_ember', aetherfall: 'aether_feather', paradox: 'paradox_glass' } as const;
type Row = [id: string, xp: number, shards: number, reward: { item?: string; supplies?: ContractDef['supplies'] }];
const ROUTE: Row[] = [
  ['patrol', 100, 70, { item: 'wraps_apprentice', supplies: { draught: 1 } }],
  ['gloam_elite', 150, 110, { item: 'shard_plate' }],
  ['gloam_mixed', 160, 110, { item: 'drive_band', supplies: { vial: 1 } }],
  ['warden', 320, 240, { item: 'warden_mantle', supplies: { ember: 1 } }],
  ['ashen_normal', 110, 90, { supplies: { draught: 2 } }],
  ['ashen_elite', 170, 130, { item: 'ember_knuckle' }],
  ['ashen_mixed', 180, 130, { item: 'windrunner_coat' }],
  ['seraph', 380, 280, { item: 'breaker_gauntlet', supplies: { ember: 1 } }],
  ['mirror_tyrant', 420, 340, { item: 'prism_edge' }],
  ['aether_normal', 120, 100, { supplies: { vial: 2 } }],
  ['aether_elite', 200, 150, { item: 'starglass_lens' }],
  ['aether_mixed', 210, 150, { item: 'bond_knot' }],
  ['castellan', 470, 320, { item: 'kinship_bell', supplies: { ember: 1 } }],
  ['hollow_choir', 530, 360, { item: 'phoenix_raiment' }],
  ['paradox_normal', 120, 110, { supplies: { draught: 2 } }],
  ['paradox_elite', 220, 170, { item: 'keen_pendant' }],
  ['paradox_mixed', 240, 170, { supplies: { ember: 1 } }],
  ['oathkeeper', 420, 300, { item: 'oathforged_claw' }],
  ['paradox_regent', 560, 380, { item: 'null_aegis' }],
  ['chronophage', 600, 400, { item: 'chrono_sigil', supplies: { ember: 1 } }],
  ['void_sovereign', 600, 600, { supplies: { ember: 2 } }],
];
/** the hunts: open on the war table once the named fight is won, never part of the route */
const HUNTS: [...Row, after: string][] = [
  ['hunt_burrow', 90, 120, { supplies: { draught: 1 } }, 'gloam_mixed'],
  ['hunt_chains', 120, 160, { supplies: { vial: 1 } }, 'warden'],
  ['hunt_shells', 120, 160, { supplies: { draught: 1 } }, 'ashen_mixed'],
  ['hunt_forge', 150, 210, { supplies: { ember: 1 } }, 'seraph'],
  ['hunt_brood', 150, 200, { supplies: { vial: 1 } }, 'aether_mixed'],
  ['hunt_choirless', 180, 260, { supplies: { ember: 1 } }, 'castellan'],
  ['hunt_ambush', 170, 240, { supplies: { draught: 2 } }, 'paradox_mixed'],
  ['hunt_host', 220, 360, { supplies: { ember: 1, vial: 1 } }, 'paradox_regent'],
];
/** trials and hunts: their XP is a bonus, so recommended levels never assume it */
export const OPTIONAL_CONTRACTS: readonly string[] = ['mirror_tyrant', 'oathkeeper', ...HUNT_IDS];
let earned = 0;
const contract = ([id, xp, shards, reward]: Row, after: string | null, level: number): ContractDef => {
  const enc = ENCOUNTERS[id];
  return {
    id,
    after,
    level,
    xp,
    shards,
    material: REALM_MATERIAL[enc.arena],
    materials: enc.tier === 'boss' ? 3 : enc.tier === 'normal' ? 1 : 2,
    ...reward,
  };
};
const STORY = ROUTE.map((row, i) => {
  const level = levelFor(earned);
  if (!OPTIONAL_CONTRACTS.includes(row[0])) earned += row[1];
  return contract(row, i ? ROUTE[i - 1][0] : null, level);
});
export const CONTRACTS: ContractDef[] = [
  ...STORY,
  ...HUNTS.map(([id, xp, shards, reward, after]) => contract([id, xp, shards, reward], after, STORY.find(c => c.id === after)!.level + 1)),
];
export const CONTRACT_BY_ID: Record<string, ContractDef> = Object.fromEntries(CONTRACTS.map(c => [c.id, c]));
/** what a repeat clear pays, as a share of the first: enough to catch up, not worth grinding */
export const REPEAT_SHARE = 0.35;

export type Requirement = { kind: 'clear'; contract: string; hero?: string } | { kind: 'bosses'; hero: string; count: number };
export interface MilestoneDef {
  id: string;
  name: string;
  require: Requirement;
  forms?: [hero: string, form: number][];
  ultimate?: string /** opens a shop tier */;
  stock?: 'rare' | 'relic';
  text: string;
}
export const MILESTONES: MilestoneDef[] = [
  {
    id: 'ms_training',
    name: 'First Ignition',
    require: { kind: 'clear', contract: 'patrol' },
    forms: [['kai', 1]],
    text: 'Clear the Hollow Patrol contract.',
  },
  {
    id: 'ms_vex_oath1',
    name: 'The Exile’s Word',
    require: { kind: 'clear', contract: 'ashen_mixed', hero: 'vex' },
    forms: [['vex', 1]],
    text: 'Clear Furnace Warband with Vex in the party.',
  },
  {
    id: 'ms_warden',
    name: 'Warden-Breaker',
    require: { kind: 'clear', contract: 'warden' },
    forms: [
      ['kai', 2],
      ['ren', 1],
      ['sora', 1],
    ],
    stock: 'rare',
    text: 'Defeat the Fracture Warden.',
  },
  { id: 'ms_seraph', name: 'Wingfall', require: { kind: 'clear', contract: 'seraph' }, stock: 'relic', text: 'Defeat the Null Seraph.' },
  {
    id: 'ms_kai_still',
    name: 'Stillness',
    require: { kind: 'clear', contract: 'castellan', hero: 'kai' },
    forms: [['kai', 3]],
    text: 'Defeat the Crownless Castellan with Kai in the party.',
  },
  {
    id: 'ms_vex_oath2',
    name: 'Judgment of the Exile',
    require: { kind: 'clear', contract: 'oathkeeper', hero: 'vex' },
    forms: [['vex', 2]],
    text: 'Defeat the Oathkeeper with Vex in the party.',
  },
  {
    id: 'ms_ren_trial',
    name: 'The Price of Ascension',
    require: { kind: 'clear', contract: 'mirror_tyrant', hero: 'ren' },
    forms: [['ren', 2]],
    text: 'Defeat the Mirror Tyrant with Ren in the party.',
  },
  {
    id: 'ms_sora_trial',
    name: 'The Names in the Song',
    require: { kind: 'clear', contract: 'hollow_choir', hero: 'sora' },
    forms: [['sora', 2]],
    text: 'Silence the Hollow Choir with Sora in the party.',
  },
  {
    id: 'ms_astra_trial1',
    name: 'The Weight of Stars',
    require: { kind: 'clear', contract: 'hollow_choir', hero: 'astra' },
    forms: [['astra', 1]],
    text: 'Silence the Hollow Choir with Astra in the party.',
  },
  {
    id: 'ms_astra_trial2',
    name: 'The Sovereign’s Seat',
    require: { kind: 'clear', contract: 'paradox_regent', hero: 'astra' },
    forms: [['astra', 2]],
    text: 'Strike the Paradox Regent with Astra in the party.',
  },
  ...idsFor('tactics').map(
    (hero): MilestoneDef => ({
      id: `ms_${hero}_mastery`,
      name: `${hero[0].toUpperCase()}${hero.slice(1)}’s Mastery`,
      require: { kind: 'bosses', hero, count: 3 },
      ultimate: hero,
      text: `Defeat three different bosses with ${hero[0].toUpperCase()}${hero.slice(1)} in the party.`,
    }),
  ),
];

export type Difficulty = 'story' | 'normal' | 'challenging';
export const DIFFICULTY: Record<Difficulty, { name: string; hp: number; atk: number; spd: number; text: string }> = {
  story: {
    name: 'Story',
    hp: 0.8,
    atk: 0.72,
    spd: 1,
    text: 'Foes have 20% less HP and hit about a third softer. Timing windows and rewards are unchanged.',
  },
  normal: { name: 'Normal', hp: 1, atk: 1.05, spd: 1, text: 'The intended challenge.' },
  challenging: {
    name: 'Challenging',
    hp: 1.18,
    atk: 1.18,
    spd: 1.04,
    text: 'Foes have 18% more HP, hit about an eighth harder and act a little sooner. Timing windows and rewards are unchanged.',
  },
};
/** how a contract's foes grow with its level */
const FOE_GROWTH = { hp: 0.07, atk: 0.045, def: 0.03 } as const;
/** a contract's bosses fight harder than their practice shadows: the party brings gear, supplies and arts */
const BOSS_EDGE = { hp: 1.05, atk: 1.28 } as const;
export function foeScale(level: number, difficulty: Difficulty, boss = false) {
  const d = DIFFICULTY[difficulty],
    n = Math.max(0, level - 1),
    edge = boss ? BOSS_EDGE : { hp: 1, atk: 1 };
  return {
    hp: (1 + FOE_GROWTH.hp * n) * d.hp * edge.hp,
    atk: (1 + FOE_GROWTH.atk * n) * d.atk * edge.atk,
    def: 1 + FOE_GROWTH.def * n,
    spd: d.spd,
  };
}
