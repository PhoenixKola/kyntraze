/** 20 relics. Three slots per real unit, twelve in the inventory. Every relic is a plain Mods bundle with an explicit eligibility rule; no relic is ever consumed, and a relic always returns to the inventory when its unit is sold or merged. Exclusive groups stop two sources of the same effect from sharing one unit. */
import type { Mods } from './mods';
import type { UnitDef } from './units';

export type RelicFamily = 'guard' | 'haste' | 'casting' | 'focus' | 'support' | 'formation' | 'sustain';
export interface Relic {
  id: string;
  name: string;
  family: RelicFamily;
  mods: Partial<Mods>;
  text: string /** only these units may wear it */;
  rule?: { kind: 'melee' | 'ranged' | 'caster'; text: string };
  exclusive?: string;
}
export const RELICS: readonly Relic[] = [
  { id: 'bulwark_plate', name: 'Bulwark Plate', family: 'guard', mods: { hpPct: 18 }, text: '+18% max HP.' },
  { id: 'warding_mantle', name: 'Warding Mantle', family: 'guard', mods: { resist: 30 }, text: '+30 resistance.' },
  { id: 'iron_greaves', name: 'Iron Greaves', family: 'guard', mods: { armor: 30 }, text: '+30 armor.' },
  {
    id: 'quickstep_charm',
    name: 'Quickstep Charm',
    family: 'haste',
    mods: { recoverPct: 15 },
    text: 'Recovers 15% faster after every action.',
  },
  { id: 'gale_band', name: 'Gale Band', family: 'haste', mods: { speedPct: 25 }, text: 'Moves 25% faster.' },
  { id: 'aether_lens', name: 'Aether Lens', family: 'casting', mods: { energyStart: 25 }, text: 'Starts the fight with 25 extra energy.' },
  { id: 'resonant_prism', name: 'Resonant Prism', family: 'casting', mods: { energyHit: 6 }, text: '+6 energy per hit dealt.' },
  {
    id: 'spell_sigil',
    name: 'Spell Sigil',
    family: 'casting',
    mods: { apPct: 25 },
    text: 'Abilities are 25% stronger.',
    rule: { kind: 'caster', text: 'Wearer must be an arcane caster.' },
  },
  { id: 'keen_edge', name: 'Keen Edge', family: 'focus', mods: { atkPct: 20 }, text: '+20% attack.', exclusive: 'offence' },
  {
    id: 'hunters_scope',
    name: "Hunter's Scope",
    family: 'focus',
    mods: { farPct: 25, atkPct: 6 },
    text: '+25% damage to foes three or more cells away, +6% attack.',
    rule: { kind: 'ranged', text: 'Wearer needs range 3 or more.' },
    exclusive: 'offence',
  },
  { id: 'piercer', name: 'Piercer', family: 'focus', mods: { pierce: 20 }, text: 'Ignores 20% of armor and resistance.' },
  { id: 'healers_bell', name: "Healer's Bell", family: 'support', mods: { support: 30 }, text: 'Heals, shields and energises 30% more.' },
  {
    id: 'lifeblood_vial',
    name: 'Lifeblood Vial',
    family: 'sustain',
    mods: { lifesteal: 12 },
    text: 'Restores health equal to 12% of damage dealt.',
  },
  {
    id: 'packleader_banner',
    name: 'Packleader Banner',
    family: 'formation',
    mods: { auraAtk: 8 },
    text: 'Adjacent allies deal 8% more damage.',
    rule: { kind: 'melee', text: 'Wearer needs range 2 or less.' },
  },
  {
    id: 'vanguard_crest',
    name: 'Vanguard Crest',
    family: 'formation',
    mods: { auraArmor: 15 },
    text: 'Adjacent allies gain 15 armor.',
    rule: { kind: 'melee', text: 'Wearer needs range 2 or less.' },
  },
  {
    id: 'last_bastion',
    name: 'Last Bastion',
    family: 'sustain',
    mods: { lastStand: 20, regen: 1 },
    text: 'Once, below 35% HP: a shield of 20% max HP. Also restores 1% max HP per second.',
  },
  {
    id: 'rose_spool',
    name: 'Rose Spool',
    family: 'support',
    mods: { regen: 2, support: 12 },
    text: 'Restores 2% max HP per second. Heals, shields and energises 12% more.',
  },
  {
    id: 'silent_bell',
    name: 'Silent Bell',
    family: 'casting',
    mods: { energyStart: 15, resist: 15 },
    text: 'Starts the fight with 15 extra energy. +15 resistance.',
  },
  {
    id: 'burrow_claws',
    name: 'Burrow Claws',
    family: 'focus',
    mods: { lowPct: 18, speedPct: 10 },
    text: '+18% damage to foes under half health. Moves 10% faster.',
    rule: { kind: 'melee', text: 'Wearer needs range 2 or less.' },
  },
  {
    id: 'cinder_fuse',
    name: 'Cinder Fuse',
    family: 'casting',
    mods: { apPct: 15, atkPct: 5 },
    text: 'Abilities are 15% stronger. +5% attack.',
    exclusive: 'offence',
  },
];
export const RELIC = Object.fromEntries(RELICS.map(r => [r.id, r])) as Record<string, Relic>;
export const SLOTS_PER_UNIT = 3,
  INVENTORY = 12;
export function relicFits(r: Relic, d: UnitDef): { ok: true } | { ok: false; reason: string } {
  if (r.rule?.kind === 'melee' && d.range > 2) return { ok: false, reason: `${r.name}: ${r.rule.text}` };
  if (r.rule?.kind === 'ranged' && d.range < 3) return { ok: false, reason: `${r.name}: ${r.rule.text}` };
  if (r.rule?.kind === 'caster' && d.type !== 'arcane') return { ok: false, reason: `${r.name}: ${r.rule.text}` };
  return { ok: true };
}
