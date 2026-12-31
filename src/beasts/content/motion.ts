/** Presentation only: how each family's body moves in battle. Keyed by family (every stage shares its body plan unless a stage overrides it); an unknown family falls back to `graceful`, so a future species renders without a code change. Never read by rules. */
export type Motion = 'prowl' | 'heavy' | 'hover' | 'serpent' | 'skitter' | 'graceful';
const BY_FAMILY: Record<string, Motion> = {
  cinderling: 'prowl',
  ember_kit_echo: 'prowl',
  dewfin: 'heavy',
  shardmole: 'heavy',
  flintusk: 'heavy',
  abyssal_warden_echo: 'heavy',
  zephyrlet: 'hover',
  mistdrop: 'hover',
  ashsprite: 'hover',
  duskbell: 'hover',
  solar_wyrmling_echo: 'hover',
  dawn_fledgling_echo: 'hover',
  coilwing: 'serpent',
  orvath_echo: 'serpent',
  reedling: 'skitter',
  riftmite: 'skitter',
  mossprig: 'graceful',
  shardbrood: 'skitter',
  pulsemender: 'hover',
  cindermortar: 'heavy',
  riftburrow: 'prowl',
  chainwarden: 'heavy',
  nullherald: 'graceful',
};
/** a stage whose body differs from its family's first (a round amphibian grows into a plated sentinel; a flame cub into a winged predator) */
const BY_SPECIES: Record<string, Motion> = { dewfin: 'graceful', solcrest: 'hover', shardling: 'prowl' };
export const motionOf = (species: string, family: string): Motion => BY_SPECIES[species] ?? BY_FAMILY[family] ?? 'graceful';
