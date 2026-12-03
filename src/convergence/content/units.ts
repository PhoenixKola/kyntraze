/** The eight draftable units of ruleset cv-0.1: four signature heroes at base form and four distinct non-hero units. Pure data, no art imports. Stats are rank 1; ranks multiply HP/attack by RANK_STAT and ability power by RANK_ABILITY. */
export type Role = 'Vanguard' | 'Duelist' | 'Arcanist' | 'Marksman' | 'Warden' | 'Weaver';
export type AbilityKind = 'rupture' | 'cyclone' | 'beam' | 'rift' | 'bulwark' | 'volley' | 'nova' | 'chorus';
export type DmgType = 'phys' | 'arcane';
export interface Ability { id: AbilityKind; name: string; text: string; /** power in percent of attack (damage) or of max HP (heal/shield) */ power: number; /** ticks from energy full to effect */ windup: number; recover: number }
export interface UnitDef {
  id: string; name: string; tier: 1 | 2 | 3 | 4; role: Role; hero?: 'kai' | 'ren' | 'sora' | 'vex'; foe?: string;
  hp: number; atk: number; type: DmgType; armor: number; resist: number; range: number;
  /** ticks (20 per second): attack windup to impact, recovery after, ticks to cross one cell */
  windup: number; recover: number; move: number; energy: number; ability: Ability; blurb: string;
}
export const RANK_STAT = [1, 1, 1.65, 2.5] as const;
export const RANK_ABILITY = [1, 1, 1.45, 2] as const;
export const UNITS: readonly UnitDef[] = [
  { id: 'aegis', name: 'Aegis Warden', tier: 1, role: 'Warden', foe: 'aegis', hp: 640, atk: 40, type: 'phys', armor: 45, resist: 30, range: 1, windup: 8, recover: 16, move: 11, energy: 40,
    ability: { id: 'bulwark', name: 'Bulwark Rite', text: 'Raises a barrier on itself and the allies next to it.', power: 22, windup: 8, recover: 8 }, blurb: 'A brass-bound sentinel that holds the line.' },
  { id: 'lancer', name: 'Sky Lancer', tier: 1, role: 'Marksman', foe: 'sky_lancer', hp: 380, atk: 54, type: 'phys', armor: 20, resist: 15, range: 4, windup: 7, recover: 13, move: 10, energy: 20,
    ability: { id: 'volley', name: 'Triple Volley', text: 'Looses a shot at each of the three nearest foes in range.', power: 115, windup: 8, recover: 8 }, blurb: 'Rides the wind and picks foes off from the back.' },
  { id: 'cantor', name: 'Choir Cantor', tier: 1, role: 'Weaver', foe: 'cantor', hp: 400, atk: 28, type: 'arcane', armor: 15, resist: 30, range: 3, windup: 8, recover: 14, move: 11, energy: 30,
    ability: { id: 'chorus', name: 'Mending Chorus', text: 'Restores health to the most wounded ally and quickens their energy.', power: 36, windup: 9, recover: 8 }, blurb: 'Sings the wounded back to their feet.' },
  { id: 'scribe', name: 'Halo Scribe', tier: 2, role: 'Arcanist', foe: 'halo_scribe', hp: 360, atk: 42, type: 'arcane', armor: 15, resist: 25, range: 3, windup: 8, recover: 14, move: 10, energy: 20,
    ability: { id: 'nova', name: 'Halo Nova', text: 'A burst of script that hits the target and every foe beside it.', power: 190, windup: 10, recover: 8 }, blurb: 'Writes a halo of light that scorches whole clusters.' },
  { id: 'kai', name: 'Kai', tier: 2, role: 'Duelist', hero: 'kai', hp: 560, atk: 62, type: 'phys', armor: 30, resist: 20, range: 1, windup: 6, recover: 14, move: 9, energy: 30,
    ability: { id: 'rupture', name: 'Solar Rupture', text: 'A crushing strike on the target, with a shockwave to the foes beside it.', power: 240, windup: 8, recover: 10 }, blurb: 'The Fracture Walker. Fast, direct, hits hard.' },
  { id: 'ren', name: 'Ren', tier: 3, role: 'Vanguard', hero: 'ren', hp: 720, atk: 56, type: 'phys', armor: 40, resist: 25, range: 1, windup: 6, recover: 16, move: 10, energy: 30,
    ability: { id: 'cyclone', name: 'Crimson Cyclone', text: 'Spins through every adjacent foe and recovers some health.', power: 170, windup: 8, recover: 10 }, blurb: 'Burns brighter the closer the fight.' },
  { id: 'sora', name: 'Sora', tier: 3, role: 'Marksman', hero: 'sora', hp: 430, atk: 58, type: 'arcane', armor: 20, resist: 30, range: 4, windup: 8, recover: 14, move: 10, energy: 25,
    ability: { id: 'beam', name: 'Azure Beam', text: 'A focused beam on one target that pierces half its defences.', power: 290, windup: 12, recover: 10 }, blurb: 'Calm, precise, and far from the front.' },
  { id: 'vex', name: 'Vex', tier: 4, role: 'Arcanist', hero: 'vex', hp: 500, atk: 60, type: 'arcane', armor: 25, resist: 30, range: 2, windup: 7, recover: 13, move: 9, energy: 35,
    ability: { id: 'rift', name: 'Rift Snare', text: 'Tears the target out of step, stunning it, then cuts the next-nearest foe.', power: 150, windup: 9, recover: 10 }, blurb: 'Two blades, one rift, no wasted motion.' },
];
export const UNIT = Object.fromEntries(UNITS.map(u => [u.id, u])) as Record<string, UnitDef>;
export const ROLE_ICON: Record<Role, number> = { Warden: 5, Vanguard: 5, Marksman: 6, Arcanist: 7, Weaver: 8, Duelist: 9 };
export const TIER_COUNT = [0, 24, 20, 16, 12, 9] as const;
