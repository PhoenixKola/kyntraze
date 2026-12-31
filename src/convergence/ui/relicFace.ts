/** How a relic introduces itself: what kind it is, one number, what that number is, and a condition only if there is one. The number is read from the rules. */
import { RELIC, type RelicFamily } from '../content/relics';
import type { Mods } from '../content/mods';

export const KIND: Record<RelicFamily, string> = {
  guard: 'Defence',
  haste: 'Speed',
  casting: 'Casting',
  focus: 'Offence',
  support: 'Support',
  formation: 'Formation',
  sustain: 'Survival',
};
const LEAD: Partial<Record<keyof Mods, { is: string; pct?: true }>> = {
  hpPct: { is: 'Max health', pct: true },
  armor: { is: 'Armor' },
  resist: { is: 'Resistance' },
  recoverPct: { is: 'Faster recovery', pct: true },
  speedPct: { is: 'Movement speed', pct: true },
  energyStart: { is: 'Starting energy' },
  energyHit: { is: 'Energy per hit' },
  apPct: { is: 'Ability power', pct: true },
  atkPct: { is: 'Attack', pct: true },
  farPct: { is: 'Long-range damage', pct: true },
  pierce: { is: 'Defences ignored', pct: true },
  support: { is: 'Healing and shields', pct: true },
  lifesteal: { is: 'Damage healed back', pct: true },
  auraAtk: { is: 'Damage for neighbours', pct: true },
  auraArmor: { is: 'Armor for neighbours' },
  regen: { is: 'Health per second', pct: true },
  lowPct: { is: 'Damage to the wounded', pct: true },
  lastStand: { is: 'Emergency shield', pct: true },
};
const NOTE: Record<string, string> = {
  quickstep_charm: 'After every attack and ability.',
  hunters_scope: 'Against foes three or more cells away. Also +6% attack.',
  piercer: 'Of armor and resistance.',
  healers_bell: 'Energy it gives to allies too.',
  packleader_banner: 'Allies in the cells beside it.',
  vanguard_crest: 'Allies in the cells beside it.',
  rose_spool: 'Of max health. Also 12% stronger healing and shields.',
  silent_bell: 'Also +15 resistance.',
  burrow_claws: 'Against foes under half health. Also 10% faster on foot.',
  cinder_fuse: 'Any damage type. Also +5% attack.',
  last_bastion: 'Once, below 35% health. Also restores 1% health per second.',
};
export function relicFace(id: string) {
  const r = RELIC[id],
    key = Object.keys(r.mods)[0] as keyof Mods,
    l = LEAD[key]!;
  return { kind: KIND[r.family], value: `+${r.mods[key]}${l.pct ? '%' : ''}`, is: l.is, note: NOTE[id] ?? '', rule: r.rule?.text ?? '' };
}
