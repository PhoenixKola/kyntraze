/** Practice encounters: a normal, an elite and a mixed fight in each realm, the hunts of the Rift host on conditioned ground, and the nine bosses. Each is authored per party size (1, 2, 3 heroes) with its own composition and multipliers; campaign routes arrive in B43. */
import type { FieldId, ArenaKey, EncounterDef, EncounterSize, EncounterTier } from '../core/types';

export const ARENAS: Record<ArenaKey, { name: string; blurb: string }> = {
  gloam: { name: 'Gloam Circuit', blurb: 'The dead machine hall where the Fracture first opened.' },
  ashen: { name: 'Ashen Expanse', blurb: 'A burned fortress above rivers of fire.' },
  aetherfall: { name: 'Aetherfall Citadel', blurb: 'A ruined citadel adrift above the clouds.' },
  paradox: { name: 'Paradox Dimension', blurb: 'A hall folded through itself, where time repeats.' },
};
export const ARENA_IDS = Object.keys(ARENAS) as ArenaKey[];
type Mul = [number, number, number];
const sizes = (comps: [string[], string[], string[]], m: Mul[]): [EncounterSize, EncounterSize, EncounterSize] =>
  comps.map((enemies, i) => ({ enemies, hp: m[i][0], atk: m[i][1], spd: m[i][2] })) as [EncounterSize, EncounterSize, EncounterSize];
/** Field fights by tier and party size [HP, attack, speed]. A party focuses and sweeps far faster than one hero, so its foes grow more than its numbers. */
const FIELD: Record<'normal' | 'elite' | 'mixed', Mul[]> = {
  normal: [
    [1.2, 1.05, 1],
    [2.3, 1.3, 1.05],
    [3.3, 1.45, 1.1],
  ],
  elite: [
    [1, 1, 1],
    [1.6, 1.22, 1.05],
    [2.4, 1.35, 1.12],
  ],
  mixed: [
    [1.15, 1.05, 1],
    [2.1, 1.28, 1.05],
    [2.9, 1.4, 1.12],
  ],
};
const enc = (
  id: string,
  arena: ArenaKey,
  tier: EncounterTier,
  name: string,
  text: string,
  comps: [string[], string[], string[]],
  m: Mul[] = FIELD[tier === 'boss' ? 'elite' : tier],
): EncounterDef => ({ id, name, text, arena, tier, boss: tier === 'boss', sizes: sizes(comps, m) });
const bossFight = (id: string, arena: ArenaKey, name: string, who: string, text: string, m: Mul[]): EncounterDef =>
  enc(id, arena, 'boss', name, text, [[who], [who], [who]], m);

const P = 'hollow_pursuer',
  C = 'hollow_caster',
  F = 'rift_stalker',
  B = 'breaker_sentinel',
  G = 'aegis_bearer',
  K = 'rift_cantor';
const L = 'sky_lancer',
  S = 'halo_scribe',
  W = 'citadel_bulwark',
  M = 'rift_mimic',
  H = 'phase_harrier',
  U = 'singularity_husk';
const O = 'cinder_mortar',
  N = 'chain_warden',
  D = 'shard_brood',
  R = 'rift_burrower',
  J = 'pulse_mender',
  V = 'null_herald';
/** Hunts: fights of the Rift host that the story never asks for. Each stands on ground with a rule of its own. */
const hunt = (
  id: string,
  arena: ArenaKey,
  tier: EncounterTier,
  field: FieldId,
  name: string,
  text: string,
  comps: [string[], string[], string[]],
): EncounterDef => ({ ...enc(id, arena, tier, name, text, comps), field });
const HUNTS: EncounterDef[] = [
  hunt(
    'hunt_burrow',
    'gloam',
    'normal',
    'duel',
    'Under the Floor',
    'Something digs below the circuit. Watch where it goes down, and be ready when it comes up.',
    [
      [R, P],
      [R, P, R],
      [R, P, R, P],
    ],
  ),
  hunt(
    'hunt_chains',
    'gloam',
    'elite',
    'eclipse',
    'The Long Chain',
    'A Warden hooks one of you while a Mender keeps it standing. Which one falls first?',
    [
      [N, J],
      [N, J, N],
      [N, J, N, C],
    ],
  ),
  hunt(
    'hunt_shells',
    'ashen',
    'normal',
    'burning',
    'Shellfire',
    'Mortars load in the open and the ground itself burns. Break them before the barrage.',
    [
      [O, P],
      [O, P, O],
      [O, P, O, F],
    ],
  ),
  hunt(
    'hunt_forge',
    'ashen',
    'elite',
    'hardened',
    'The Siege Line',
    'Heavy shells, heavy chains, and armour that only opens to a broken guard.',
    [
      [N, O],
      [N, O, N],
      [N, O, B, J],
    ],
  ),
  hunt(
    'hunt_brood',
    'aetherfall',
    'mixed',
    'resonant',
    'The Nest',
    'A Shard Brood breaks into three young. Decide when it falls, and keep a sweep ready.',
    [
      [D, J],
      [D, J, S],
      [D, J, S, D],
    ],
  ),
  hunt(
    'hunt_choirless',
    'aetherfall',
    'elite',
    'eclipse',
    'Silent Procession',
    'A Null Herald carries its dome above the walkways. Basic attacks pass through it.',
    [[V], [V, L], [V, L, J]],
  ),
  hunt('hunt_ambush', 'paradox', 'mixed', 'duel', 'Folded Ambush', 'From below, from behind, and from a moment ago.', [
    [R, H],
    [R, H, D],
    [R, H, D, N],
  ]),
  hunt('hunt_host', 'paradox', 'elite', 'resonant', 'The Rift Host', 'The whole procession, dome and bell and fire. The last hunt.', [
    [V, J],
    [V, J, O],
    [V, J, O, N],
  ]),
];
const list: EncounterDef[] = [
  enc(
    'patrol',
    'gloam',
    'normal',
    'Hollow Patrol',
    'Shardwalkers and Channelers block the circuit. Read their intents, guard the heavy hits and learn the rhythm.',
    [
      [P, C, P],
      [P, C, P, C],
      [P, C, P, C],
    ],
    [
      [1.2, 1.05, 1],
      [2.1, 1.3, 1.08],
      [3.2, 1.45, 1.18],
    ],
  ),
  enc('gloam_elite', 'gloam', 'elite', 'Shield Line', 'An Aegis Shardbearer holds the line. Shatter the shield or wait for the ram.', [
    [G, C],
    [G, C, G],
    [G, K, G, C],
  ]),
  enc('gloam_mixed', 'gloam', 'mixed', 'Hymn in the Dark', 'A Cantor drives the pack. Silence it first, or outrun the hymn.', [
    [F, K],
    [F, K, P],
    [F, K, P, F],
  ]),
  bossFight(
    'warden',
    'gloam',
    'The Fracture Warden',
    'fracture_warden',
    'The Gloam Circuit’s keeper. Break its guard, answer every telegraph, and survive its second phase.',
    [
      [1.05, 1.2, 1],
      [2.3, 1.4, 1.55],
      [3.3, 1.55, 1.95],
    ],
  ),
  bossFight(
    'oathkeeper',
    'gloam',
    'The Oathkeeper',
    'oathkeeper',
    'A duellist who ripostes from a true stance and bluffs with a false one. Read which is which.',
    [
      [0.8, 1, 1],
      [1.9, 1.2, 1.35],
      [2.8, 1.36, 1.65],
    ],
  ),

  enc('ashen_normal', 'ashen', 'normal', 'Cinder Raiders', 'Stalkers coil before they dash. Break the coil or be ready to dodge.', [
    [F, C],
    [F, C, F],
    [F, C, F, P],
  ]),
  enc('ashen_elite', 'ashen', 'elite', 'The Hammer Gate', 'A Breaker Sentinel winds up its slam behind a Shardbearer.', [
    [B],
    [B, G],
    [B, G, K],
  ]),
  enc('ashen_mixed', 'ashen', 'mixed', 'Furnace Warband', 'Weight, speed and fire from range at once.', [
    [B, C],
    [B, F, C],
    [B, F, C, F],
  ]),
  bossFight('seraph', 'ashen', 'The Null Seraph', 'null_seraph', 'It vanishes before it dives. Do not waste your best blow on empty air.', [
    [0.9, 1.12, 1],
    [2.2, 1.35, 1.4],
    [2.75, 1.42, 1.65],
  ]),
  bossFight(
    'mirror_tyrant',
    'ashen',
    'The Mirror Tyrant',
    'mirror_tyrant',
    'Its mirrors return your techniques. Strike with basics, or break its guard.',
    [
      [1, 1.15, 1],
      [2.05, 1.45, 1.45],
      [2.65, 1.4, 1.7],
    ],
  ),

  enc('aether_normal', 'aetherfall', 'normal', 'Citadel Watch', 'A Lancer marks its dive while a Scribe fills the air with sigils.', [
    [L, S],
    [L, S, L],
    [L, S, L, S],
  ]),
  enc('aether_elite', 'aetherfall', 'elite', 'The Bastion', 'A Bulwark shelters its allies. Break it to bring the barrier down.', [
    [W, S],
    [W, L, S],
    [W, L, S, L],
  ]),
  enc('aether_mixed', 'aetherfall', 'mixed', 'Skyfall Hunt', 'Divers, blinkers and a gravity well.', [
    [H, L],
    [H, U, L],
    [H, U, L, H],
  ]),
  bossFight(
    'castellan',
    'aetherfall',
    'The Crownless Castellan',
    'castellan',
    'Crystal armour blunts everything until you break its guard or punish a slam.',
    [
      [0.85, 1.2, 1],
      [2.05, 1.35, 1.45],
      [2.6, 1.4, 1.75],
    ],
  ),
  bossFight(
    'hollow_choir',
    'aetherfall',
    'The Hollow Choir',
    'hollow_choir',
    'Three voices shield one silent core. Silence them to open it.',
    [
      [0.9, 1, 1],
      [1.7, 1.15, 1.35],
      [2.4, 1.3, 1.65],
    ],
  ),

  enc('paradox_normal', 'paradox', 'normal', 'Reflections', 'The Mimic returns what you show it. Choose what you show.', [
    [M, H],
    [M, H, M],
    [M, H, M, H],
  ]),
  enc('paradox_elite', 'paradox', 'elite', 'The Weight of It', 'A Husk drains the party behind a Bulwark.', [[U], [U, W], [U, W, M]]),
  enc('paradox_mixed', 'paradox', 'mixed', 'Folded Host', 'Everything the fold has learned.', [
    [M, S],
    [M, S, H],
    [M, S, H, U],
  ]),
  bossFight(
    'paradox_regent',
    'paradox',
    'The Paradox Regent',
    'paradox_regent',
    'Echoes of its blows arrive late, and its illusions shield the true body.',
    [
      [0.9, 0.95, 1],
      [1.6, 1.12, 1.35],
      [2.3, 1.25, 1.65],
    ],
  ),
  bossFight(
    'chronophage',
    'paradox',
    'The Chronophage',
    'chronophage',
    'It drags your time and winds its core. Break it before the overload.',
    [
      [1.05, 1.2, 1],
      [2, 1.3, 1.45],
      [2.9, 1.4, 1.8],
    ],
  ),
  bossFight(
    'void_sovereign',
    'paradox',
    'Sovereign of the Void',
    'void_sovereign',
    'Anchors, then limbs, then the bare core. The final practice battle.',
    [
      [0.65, 0.8, 0.95],
      [1.25, 0.98, 1.3],
      [1.8, 1.12, 1.6],
    ],
  ),
  ...HUNTS,
];
export const ENCOUNTERS: Record<string, EncounterDef> = Object.fromEntries(list.map(e => [e.id, e]));
export const HUNT_IDS: readonly string[] = HUNTS.map(h => h.id);
export const ENCOUNTER_IDS = list.map(e => e.id);
