/** Phaser-free B17 presentation constants (so unit tests can import them). */
export const B17_NAMES = [
  'slab_l',
  'slab_m',
  'splinters',
  'core_chunk',
  'crack_star',
  'core_flash',
  'halo',
  'halo_arc',
  'shard_long',
  'shard_cluster',
  'glint',
  'motes',
] as const;
/** how long the Seraph's death is staged on screen (the scene holds the victory screen for it) */
export const SERAPH_DEATH_S = 2.8;
/** the Warden's collapse plays over its sim death timer, then the heap stays on the floor for a moment */
export const WARDEN_DEATH_S = 3.2;
