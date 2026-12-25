/** 13 non-collectible guardian and rival kits. They fight with fixed techniques, are never bound, and are registered beside the species so the engine treats them like any creature. */
import type { Affinity, Role, SpeciesDef, Stats } from '../core/types';
import { SPECIES_BY_ID } from './species';
const W: Record<Role, [number, number, number, number, number]> = {
  assault: [1, 1.35, 0.8, 0.85, 1],
  bulwark: [1.3, 0.8, 1.35, 0.8, 0.6],
  support: [1.1, 0.6, 0.9, 1.35, 0.85],
  control: [0.95, 0.8, 0.85, 1.3, 1.05],
  swift: [0.85, 1.1, 0.7, 0.95, 1.4],
};
const stats = (role: Role, total: number): Stats => {
  const w = W[role],
    k = total / w.reduce((a, b) => a + b, 0),
    r = (x: number) => Math.round(x * k);
  return { hp: r(w[0]), pow: r(w[1]), grd: r(w[2]), spi: r(w[3]), spd: r(w[4]) };
};
interface G {
  id: string;
  name: string;
  aff: Affinity;
  role: Role;
  total: number;
  moves: string[];
  blurb: string;
  scale: number;
}
const KITS: G[] = [
  {
    id: 'moss_golem',
    name: 'Moss Golem',
    aff: 'verdant',
    role: 'bulwark',
    total: 250,
    moves: ['strike', 'thorn_lash', 'bulwark_shell', 'regrowth'],
    blurb: 'The Academy’s patient practice partner, grown from the garden wall itself.',
    scale: 1.2,
  },
  {
    id: 'briar_sentinel',
    name: 'Briar Sentinel',
    aff: 'verdant',
    role: 'bulwark',
    total: 360,
    moves: ['vine_slam', 'bramble_snare', 'regrowth', 'crown_of_briars', 'bulwark_shell'],
    blurb: 'Guardian of the Canopy Seal. Its thorns remember every trespasser.',
    scale: 1.5,
  },
  {
    id: 'ember_warden',
    name: 'Ember Warden',
    aff: 'flame',
    role: 'bulwark',
    total: 330,
    moves: ['cinder_bite', 'smolder', 'bulwark_shell', 'flame_wheel'],
    blurb: 'A slag-skinned lookout who keeps the Ashen Reach’s old beacons alight.',
    scale: 1.3,
  },
  {
    id: 'cinder_colossus',
    name: 'Cinder Colossus',
    aff: 'flame',
    role: 'assault',
    total: 400,
    moves: ['searing_wave', 'flare_rush', 'heavy', 'ashen_talons', 'smolder'],
    blurb: 'Guardian of the Ashen Seal. It was a volcano once, and still thinks so.',
    scale: 1.6,
  },
  {
    id: 'brine_leviathan',
    name: 'Brine Leviathan',
    aff: 'tide',
    role: 'bulwark',
    total: 340,
    moves: ['tide_crash', 'undertow', 'rill_barrier', 'anchor_stance'],
    blurb: 'A mirror-scaled giant that sleeps under the basin’s still surface.',
    scale: 1.5,
  },
  {
    id: 'tide_oracle',
    name: 'Tide Oracle',
    aff: 'tide',
    role: 'support',
    total: 410,
    moves: ['mirror_surge', 'dew_mend', 'veilmist', 'bubble_jet', 'clear'],
    blurb: 'Guardian of the Tide Seal. It speaks in reflections and answers in rain.',
    scale: 1.4,
  },
  {
    id: 'nimbus_hawk',
    name: 'Nimbus Hawk',
    aff: 'storm',
    role: 'swift',
    total: 335,
    moves: ['gust_cut', 'chain_bolt', 'tailwind', 'quick'],
    blurb: 'A cloud-drifting hunter that patrols the Stormspire terraces.',
    scale: 1.25,
  },
  {
    id: 'tempest_roc',
    name: 'Tempest Roc',
    aff: 'storm',
    role: 'swift',
    total: 415,
    moves: ['thunder_clap', 'gale_edge', 'squall_veil', 'chain_bolt', 'chase'],
    blurb: 'Guardian of the Storm Seal. The spire’s lightning is its breathing.',
    scale: 1.6,
  },
  {
    id: 'obsidian_titan',
    name: 'Obsidian Titan',
    aff: 'stone',
    role: 'bulwark',
    total: 430,
    moves: ['shard_barrage', 'crag_slam', 'fault_line', 'anchor_stance', 'tremor'],
    blurb: 'The quarry’s oldest digger. It carries the memory of what the Fracture first cracked.',
    scale: 1.6,
  },
  {
    id: 'gloom_weaver',
    name: 'Gloom Weaver',
    aff: 'umbral',
    role: 'control',
    total: 435,
    moves: ['nightfall', 'null_fold', 'umbra_snare', 'gloom_drain', 'dread_whisper'],
    blurb: 'It stitches the Rift’s torn edges shut, and tears them when it is afraid.',
    scale: 1.45,
  },
  {
    id: 'aegis_hound',
    name: 'Aegis Hound',
    aff: 'stone',
    role: 'assault',
    total: 380,
    moves: ['crag_slam', 'tremor', 'basalt_ram', 'heavy', 'chase'],
    blurb: 'Your rival’s ace, raised with more stubbornness than sense.',
    scale: 1.3,
  },
  {
    id: 'fracture_avatar',
    name: 'Fracture Avatar',
    aff: 'umbral',
    role: 'assault',
    total: 470,
    moves: ['nightfall', 'null_fold', 'shade_claw', 'hollow_pulse', 'nocturne_lull'],
    blurb: 'The wound in the Fold given a shape: not evil, only unfinished.',
    scale: 1.7,
  },
  {
    id: 'fold_seraph',
    name: 'Fold Seraph',
    aff: 'flame',
    role: 'support',
    total: 480,
    moves: ['dawnfall_lance', 'dawnsong', 'searing_wave', 'wardens_anchor', 'clear'],
    blurb: 'What the Fracture Avatar becomes once it is heard: a seam of dawn.',
    scale: 1.7,
  },
];
export const GUARDIANS: SpeciesDef[] = KITS.map(k => ({
  id: k.id,
  name: k.name,
  family: `g_${k.id}`,
  stage: 1 as const,
  aff: k.aff,
  role: k.role,
  rarity: 'legend' as const,
  base: stats(k.role, k.total),
  learn: k.moves.map(move => ({ level: 1, move })),
  habitat: [],
  temperament: 'Guardian',
  blurb: k.blurb,
  hint: 'Not collectible.',
  art: k.id,
  scale: k.scale,
}));
for (const g of GUARDIANS) SPECIES_BY_ID[g.id] = g;
export const GUARDIAN_IDS = new Set(GUARDIANS.map(g => g.id));
