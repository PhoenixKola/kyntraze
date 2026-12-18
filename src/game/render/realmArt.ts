/** B22 production art (ImageGen, green-keyed by scripts/b22-art-process.py) loaded as `b22-<name>`; a missing file just leaves the procedural fallback in place. */
/** B23: moderate / severe damage decals for the seven realm bosses (art/b22/damage, fitted to each boss sprite by scripts/b23-dmg-slice.py). */
export const BOSS_DMG_KINDS = ['castellan', 'regent', 'oathkeeper', 'mirror_tyrant', 'chronophage', 'hollow_choir', 'sovereign'] as const;
/** B23: six-frame death strips of the realm mobs (public/art/b22/<k>_d0..d5.png, canvas = the sprite's own, see scripts/b23-death-slice.py). */
export const DEATH_STRIP_KINDS = ['sky_lancer', 'halo_scribe', 'citadel_bulwark', 'rift_mimic', 'phase_harrier', 'singularity_husk'] as const;
export const B22_ART = [...DEATH_STRIP_KINDS.flatMap(k => [0, 1, 2, 3, 4, 5].map(i => `${k}_d${i}`)), ...BOSS_DMG_KINDS.flatMap(k => [`dmg_${k}_l2`, `dmg_${k}_l3`]), 'sky_lancer', 'halo_scribe', 'citadel_bulwark', 'rift_mimic',
  'phase_harrier', 'singularity_husk', 'castellan', 'regent', 'oathkeeper', 'mirror_tyrant', 'chronophage', 'hollow_choir', 'sovereign', 'choir_0', 'choir_1', 'choir_2', 'sovpart_0', 'sovpart_1', 'sovpart_2', 'floor_aetherfall',
  'floor_paradox', 'prop_0', 'prop_1', 'prop_2', 'prop_3', 'vexblade', 'fx_vexe0', 'fx_vexe1', 'fx_vexe2', 'fx_vexe3', ...['sky_lancer', 'halo_scribe', 'citadel_bulwark', 'rift_mimic', 'phase_harrier', 'singularity_husk', 'castellan',
  'regent', 'oathkeeper', 'mirror_tyrant', 'chronophage', 'hollow_choir', 'sovereign', 'choir_0', 'choir_1', 'choir_2', 'sovpart_0', 'sovpart_1', 'sovpart_2'].flatMap(k => Array.from({ length: 8 }, (_, i) => `${k}_f${i}`)), 'fx_ult0',
  'fx_ult1', 'fx_ult2', 'fx_ult3', ...Array.from({ length: 8 }, (_, i) => `relic_${i}`), ...Array.from({ length: 4 }, (_, i) => `ult_${i}`)];
