/** B22 Ascension Protocol: 24 mutually exclusive Q / E / R branches (2 per slot, 3 slots, 4 heroes). Each is a REAL mechanical change layered on the base skill by sim/BranchSystem.ts: extra authoritative effects plus a stat tradeoff applied when picked. Visual tiers (B21) are a separate layer. */
import type { HeroId } from '../content/heroes';

export type Slot = 'q' | 'e' | 'r';
export type BranchId =
  | 'seismic_impact'
  | 'pressure_wave'
  | 'prism_conductor'
  | 'burning_wake'
  | 'starfall_bloom'
  | 'twin_nova'
  | 'relentless_chain'
  | 'crimson_guardbreak'
  | 'bloodline_relay'
  | 'meteor_collision'
  | 'red_comet_rain'
  | 'crimson_crater'
  | 'needle_spiral'
  | 'stormline_array'
  | 'piercing_meridian'
  | 'celestial_prism'
  | 'starfield_array'
  | 'celestial_collapse'
  | 'reversal_guard'
  | 'mirror_counter'
  | 'shadow_riposte'
  | 'eclipse_shift'
  | 'marked_detonation'
  | 'severance_judgment'
  | 'gravity_lens'
  | 'crushing_pressure'
  | 'binary_orbit'
  | 'tidal_flare'
  | 'deep_well'
  | 'shattering_collapse';
export interface BranchDef {
  id: BranchId;
  hero: HeroId;
  slot: Slot;
  side: 'A' | 'B';
  name: string;
  skill: string;
  /** what it adds, then what it costs: both are real */ gain: string;
  cost: string;
  icon: string;
  /** stat tradeoff applied once when chosen (multipliers on the existing mods / player stats) */ tradeoff: {
    qDamage?: number;
    beamDamage?: number;
    sphereDamage?: number;
    beamCd?: number;
    sphereCd?: number;
    qCd?: number;
    sphereRadius?: number;
    beamWidth?: number;
  };
}
const B = (
  id: BranchId,
  hero: HeroId,
  slot: Slot,
  side: 'A' | 'B',
  name: string,
  skill: string,
  gain: string,
  cost: string,
  tradeoff: BranchDef['tradeoff'] = {},
): BranchDef => ({ id, hero, slot, side, name, skill, gain, cost, icon: `branch_${id}`, tradeoff });
export const BRANCHES: readonly BranchDef[] = [
  B(
    'seismic_impact',
    'kai',
    'q',
    'A',
    'Seismic Impact',
    'Kai Q',
    'Two compact quake pulses follow your Q and stagger what they hit.',
    'Pulse radius -15%.',
    {},
  ),
  B(
    'pressure_wave',
    'kai',
    'q',
    'B',
    'Pressure Wave',
    'Kai Q',
    'A forward cone shoves and slows foes away from you.',
    'Burst damage -20%.',
    { qDamage: 0.8 },
  ),
  B(
    'prism_conductor',
    'kai',
    'e',
    'A',
    'Prism Conductor',
    'Fracture Lance',
    'Each enemy the cast actually hits chains energy to up to 2 more foes for 40%.',
    'Cooldown +10%.',
    { beamCd: 1.1 },
  ),
  B(
    'burning_wake',
    'kai',
    'e',
    'B',
    'Burning Wake',
    'Fracture Lance',
    'The cast leaves a damaging afterburn line along its path for 2.4 s.',
    'Direct damage -10%.',
    { beamDamage: 0.9 },
  ),
  B(
    'starfall_bloom',
    'kai',
    'r',
    'A',
    'Starfall Bloom',
    'Nova Bloom',
    'Marked enemies take delayed follow-up bursts at their own locations.',
    'Main burst radius -10%.',
    { sphereRadius: 0.9 },
  ),
  B(
    'twin_nova',
    'kai',
    'r',
    'B',
    'Twin Nova',
    'Nova Bloom',
    'Two sequential growing rings in place with different hit windows.',
    'Cooldown +12%.',
    { sphereCd: 1.12 },
  ),
  B(
    'relentless_chain',
    'ren',
    'q',
    'A',
    'Relentless Chain',
    'Crimson Break',
    'Earned close-range contacts extend the combo with capped chaining.',
    'Per-beat damage -10%.',
    { qDamage: 0.9 },
  ),
  B(
    'crimson_guardbreak',
    'ren',
    'q',
    'B',
    'Crimson Guardbreak',
    'Crimson Break',
    'A slow forceful finish that breaks shields and opens stagger windows.',
    'Cooldown +15%.',
    { qCd: 1.15 },
  ),
  B(
    'bloodline_relay',
    'ren',
    'e',
    'A',
    'Bloodline Relay',
    'Meteor Rush',
    'The chain relays between nearby targets for extra strikes.',
    'Strike damage -10%.',
    { beamDamage: 0.9 },
  ),
  B(
    'meteor_collision',
    'ren',
    'e',
    'B',
    'Meteor Collision',
    'Meteor Rush',
    'The final strike is a heavy collision with a large splash and knockback.',
    'One fewer relay strike (damage -15%).',
    { beamDamage: 0.85 },
  ),
  B(
    'red_comet_rain',
    'ren',
    'r',
    'A',
    'Red Comet Rain',
    'Bloodstar Impact',
    'Several smaller guided impacts follow the slam.',
    'Main impact -20%.',
    { sphereDamage: 0.8 },
  ),
  B(
    'crimson_crater',
    'ren',
    'r',
    'B',
    'Crimson Crater',
    'Bloodstar Impact',
    'A massive crater with a lingering damaging fissure ring.',
    'Cooldown +20%.',
    { sphereCd: 1.2 },
  ),
  B(
    'needle_spiral',
    'sora',
    'q',
    'A',
    'Needle Spiral',
    'Azure Volley',
    'Spiral needles home briefly and prefer foes not yet hit.',
    'Volley damage -10%.',
    { qDamage: 0.9 },
  ),
  B(
    'stormline_array',
    'sora',
    'q',
    'B',
    'Stormline Array',
    'Azure Volley',
    'A straight barrage that pierces up to 3 foes per bolt for lane control.',
    'No homing, damage -10%.',
    { qDamage: 0.9 },
  ),
  B(
    'piercing_meridian',
    'sora',
    'e',
    'A',
    'Piercing Meridian',
    'Celestial Lance',
    'A tighter, longer beam that pierces everything on its line.',
    'Width -20%.',
    { beamWidth: 0.8 },
  ),
  B(
    'celestial_prism',
    'sora',
    'e',
    'B',
    'Celestial Prism',
    'Celestial Lance',
    'The central hit fans beams to marked foes, capped at 3.',
    'Central damage -15%.',
    { beamDamage: 0.85 },
  ),
  B(
    'starfield_array',
    'sora',
    'r',
    'A',
    'Starfield Array',
    'Zero Horizon',
    'More orbs and persistent short area-control shots.',
    'Cooldown +10%.',
    { sphereCd: 1.1 },
  ),
  B(
    'celestial_collapse',
    'sora',
    'r',
    'B',
    'Celestial Collapse',
    'Zero Horizon',
    'The orbs converge into one enormous aimed blast instead of scattering.',
    'Single target area: radius concentrates.',
    { sphereDamage: 1.0 },
  ),
  B(
    'reversal_guard',
    'vex',
    'q',
    'A',
    'Reversal Guard',
    'Parry Halo',
    'A wider forgiving guard that stuns on a counter.',
    'Lower riposte burst.',
    { qDamage: 0.85 },
  ),
  B(
    'mirror_counter',
    'vex',
    'q',
    'B',
    'Mirror Counter',
    'Parry Halo',
    'Narrow timing, but a high precision reflected riposte.',
    'Narrow guard window.',
    { qDamage: 1.0 },
  ),
  B(
    'shadow_riposte',
    'vex',
    'e',
    'A',
    'Shadow Riposte',
    'Rift Reversal',
    'A short blink that hits and repositions behind a marked target.',
    'Shorter reach.',
    { beamCd: 1.0 },
  ),
  B(
    'eclipse_shift',
    'vex',
    'e',
    'B',
    'Eclipse Shift',
    'Rift Reversal',
    'A longer evasive shift that leaves a damaging fracture line.',
    'Cooldown +15%.',
    { beamCd: 1.15 },
  ),
  B(
    'marked_detonation',
    'vex',
    'r',
    'A',
    'Marked Detonation',
    'Oathbreaker Seal',
    'Marks chain-explode between valid foes.',
    'Each mark deals less.',
    { sphereDamage: 0.9 },
  ),
  B(
    'severance_judgment',
    'vex',
    'r',
    'B',
    'Severance Judgment',
    'Oathbreaker Seal',
    'Fewer, empowered marks focus a priority enemy and open a vulnerability window.',
    'Only 2 marks.',
    { sphereDamage: 1.0 },
  ),
  B(
    'gravity_lens',
    'astra',
    'q',
    'A',
    'Gravity Lens',
    'Gravity Crush',
    'The field pulls 35% further and leaves a lens that slows foes in it for 1.5 s.',
    'Snap damage -10%.',
    { qDamage: 0.9 },
  ),
  B(
    'crushing_pressure',
    'astra',
    'q',
    'B',
    'Crushing Pressure',
    'Gravity Crush',
    'The snap hits 25% harder and staggers longer.',
    'Field radius -12%, cooldown +10%.',
    { qCd: 1.1 },
  ),
  B(
    'binary_orbit',
    'astra',
    'e',
    'A',
    'Binary Orbit',
    'Orbit Blades',
    'A counter-rotating inner ring of 2 more blades at 70% radius.',
    'Orbit time -15%.',
    {},
  ),
  B(
    'tidal_flare',
    'astra',
    'e',
    'B',
    'Tidal Flare',
    'Orbit Blades',
    'Each blade contact splashes 40% damage to up to 2 foes beside the target.',
    'Cooldown +12%.',
    { beamCd: 1.12 },
  ),
  B(
    'deep_well',
    'astra',
    'r',
    'A',
    'Deep Well',
    'Event Horizon',
    'The well lasts 1 s longer and pulls 25% harder (same displacement cap).',
    'Well radius -10%.',
    { sphereRadius: 0.9 },
  ),
  B(
    'shattering_collapse',
    'astra',
    'r',
    'B',
    'Shattering Collapse',
    'Event Horizon',
    'The collapse deals 35% more damage and leaves a short aftershock ring.',
    'Cooldown +15%.',
    { sphereCd: 1.15 },
  ),
];
/** B26: what a Ren branch does while Crimson Ascendant is active (the base-form text above stays the base behaviour). */
export const REN_FORM_NOTE: Partial<Record<BranchId, string>> = {
  relentless_chain:
    'Ascendant: every third Cyclone contact within 150 px adds a small extra pull burst (max 3 per cast); per-beat damage still -10%.',
  crimson_guardbreak:
    'Ascendant: a delayed guard-breaking cone lands as the spin ends, with stagger; cooldown +15%. No boss shield bypass.',
  bloodline_relay: 'Ascendant: Rampage hits relay up to 3 extra strikes to nearby foes at 60% damage; strike damage -10%.',
  meteor_collision: 'Ascendant: the Rampage ends in an extra 130 px collision burst; damage tradeoff kept.',
  red_comet_rain: 'Ascendant: only the converging final fist of Catastrophe seeds up to 4 smaller follow-up impacts; main damage lower.',
  crimson_crater: 'Ascendant: the final fist leaves a 3.5 s fissure ring; longer cooldown.',
};
/** B27: what each Sora branch does in Azure Sovereign (base behaviour unchanged). celestial_collapse keeps its branch ID and name; it is shown as a Compression Focus modifier of the transformed ability. */
export const SORA_FORM_NOTE: Partial<Record<BranchId, string>> = {
  needle_spiral: 'Sovereign: Azure Prison shatters into up to 6 seeking shards that pick valid targets; the prison itself hits softer.',
  stormline_array: 'Sovereign: the shatter sends 6 straight shard lanes that pierce up to 3 enemies; no homing.',
  piercing_meridian: "Sovereign: Heaven's Spear falls in one straight, longer lane of narrower spears; width tradeoff kept.",
  celestial_prism: 'Sovereign: the first spear to hit arcs to up to 3 nearby foes at half damage; the central hit stays lower.',
  starfield_array: 'Sovereign: Celestial Collapse leaves short-lived control nodes around its burst; longer cooldown.',
  celestial_collapse:
    'Sovereign (Compression Focus): a tighter singularity: the burst is 22% smaller and concentrates its power, which offsets the damage cost of this branch. Base Zero Horizon keeps its own version.',
};
/** B28: what each Vex branch does in Riftbound and Voidheart Exile (base behaviour unchanged). */
export const VEX_FORM_NOTE: Partial<Record<BranchId, string>> = {
  reversal_guard:
    'Riftbound: Mirror Guard has a wider, more forgiving window and stuns more, with lighter echoes. Voidheart: one Phantom Legion copy steps in front of one eligible hit and is spent.',
  mirror_counter:
    'Riftbound: a narrow perfect mirror window and much heavier echoes. Voidheart: a hit within 0.9 s of the Legion forming is refused and answered by one precision counter.',
  shadow_riposte:
    'Riftbound: Rift Execution prefers marked enemies, shorter reach, harder cut. Voidheart: Severance first steps safely behind a marked target within 140 px.',
  eclipse_shift: 'Riftbound: longer portal and a lighter cut, one residual fracture along the path. Voidheart: a 35% longer lane.',
  marked_detonation:
    'Riftbound: the last seal detonates the marks it placed, spreading to neighbours. Voidheart: Domain strikes on marked enemies hit up to 3 neighbours at 40%.',
  severance_judgment:
    'Riftbound: only 3 seals, aimed at the toughest enemies, each leaving a vulnerability. Voidheart: Domain focuses 2 priority targets per strike with a vulnerability window.',
};
export const BRANCH_BY_ID = Object.fromEntries(BRANCHES.map(b => [b.id, b])) as Record<BranchId, BranchDef>;
export const branchesFor = (hero: HeroId, slot: Slot): [BranchDef, BranchDef] =>
  BRANCHES.filter(b => b.hero === hero && b.slot === slot) as [BranchDef, BranchDef];
/** Earned, not handed out: the branch for a slot is offered at its level once that skill has been cast `casts` times this run. */
export const BRANCH_RULES: Record<Slot, { level: number; casts: number }> = {
  q: { level: 6, casts: 2 },
  e: { level: 9, casts: 2 },
  r: { level: 12, casts: 1 },
};
