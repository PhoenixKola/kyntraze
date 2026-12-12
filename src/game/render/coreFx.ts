/** Core-ability element sets (public/art/fx/p03/core-<hero>[-fN]/, art/p03/tools/fxkit.py CORE + recolor_set.py): ability-specific ImageGen shapes drawn additively. */
interface CoreSet { names: readonly string[]; folders: readonly string[]; byForm: readonly number[] }
export const CORE_SETS: Readonly<Record<string, CoreSet>> = {
  astra: { names: ['vortex', 'horizon', 'implode', 'sigil', 'blade', 'streak', 'burst', 'inflow'], folders: ['core-astra', 'core-astra-f1'], byForm: [0, 1, 0] },
  ren: { names: ['jab', 'smash', 'claw', 'cyclone', 'twister', 'shock', 'embers', 'flare'], folders: ['core-ren', 'core-ren-f1', 'core-ren-f2'], byForm: [0, 1, 2] },
  vex: { names: ['halo', 'aegis', 'flash', 'shards', 'sigil', 'wisp', 'cut', 'ripple'], folders: ['core-vex', 'core-vex-f1', 'core-vex-f2'], byForm: [0, 1, 2] },
  sora: { names: ['sigil', 'shards', 'vortex', 'star', 'pillar', 'ring', 'feather', 'orb'], folders: ['core-sora'], byForm: [0] },
  kai: { names: ['lance', 'head', 'muzzle', 'orb', 'sphere', 'nova', 'gather', 'spark'], folders: ['core-kai', 'core-kai-f1', 'core-kai-f3'], byForm: [0, 1, 1, 2] },
};
/** every [hero, folder, name] a fighter's core set needs loaded */
export function coreFxFiles(hero: string): [string, string][] { const c = CORE_SETS[hero]; return c ? c.folders.flatMap(f => c.names.map(n => [f, n] as [string, string])) : []; }
/** the folder a form draws from */
export function coreFxFolder(hero: string, form: number): string { const c = CORE_SETS[hero]; return c ? c.folders[c.byForm[Math.min(c.byForm.length - 1, Math.max(0, form))]] : `core-${hero}`; }
