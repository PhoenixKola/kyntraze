/** How each champion state fights and arrives, built from the existing Rush and Tactics sheets and effect art (read-only). Presentation data only. */
import { ASSET_BASE } from '../../app/assetBase';
import { fxFiles } from '../../tactics/presentation/choreo';
import type { HeroId } from '../core/types';

/** [texture key, url] for every image behind a list of effect keys */
export const fxImages = (keys: string[]): [string, string][] =>
  keys.flatMap(k => fxFiles(k).map(([key, path]) => [`lg-fx-${key}`, `${ASSET_BASE}${path}`] as [string, string]));
export const fxFrames = (key: string) => fxFiles(key).map(([k]) => `lg-fx-${k}`);

export interface Kit {
  /** the attack clip of this state */ clip: string /** strikes from its own place instead of closing in */;
  ranged?: boolean /** effect art shown where the blow lands */;
  fx: string;
  size: number;
  tint: number;
}
const HERO_TINT: Record<HeroId, number> = { kai: 0xffbd4f, ren: 0xff4f43, sora: 0x6ab8ff, vex: 0xb48cff, astra: 0xe0b24a };
export const ALLEGIANCE_TINT = { ...HERO_TINT, neutral: 0x7fe0ff } as const;
export const KITS: Record<string, Kit> = {
  astra_champion: { clip: 'BasicPunch', fx: 'ax/impact', size: 150, tint: 0xe0b24a },
  astra_f1: { clip: 'Beam', ranged: true, fx: 'ax/x_swirl', size: 190, tint: 0x7fe0d6 },
  astra_f2: { clip: 'Sphere', ranged: true, fx: 'ax/crush_ring', size: 230, tint: 0xffc94a },
  astra_od: { clip: 'Sphere', ranged: true, fx: 'ax/x_shockwave', size: 250, tint: 0xfff2c8 },
  kai_champion: { clip: 'BasicPunch', fx: 'kk/slash', size: 130, tint: 0x6fd8ff },
  kai_f1: { clip: 'Lunge', fx: 'kk/erupt', size: 170, tint: 0xff9a3a },
  kai_f2: { clip: 'Uppercut', fx: 'b32/ki_star', size: 180, tint: 0xffd12a },
  kai_f3: { clip: 'Slam', fx: 'b32/ks_cut', size: 210, tint: 0xdfe8ff },
  kai_od: { clip: 'Beam', ranged: true, fx: 'ko/comet_burst', size: 220, tint: 0xffe3a0 },
  ren_champion: { clip: 'BasicPunch', fx: 'ren/rs_impact', size: 140, tint: 0xff6a3a },
  ren_f1: { clip: 'Hook', fx: 'b32/rf_crater', size: 180, tint: 0xff3a2a },
  ren_f2: { clip: 'Rampage', fx: 'b33/af_claws', size: 190, tint: 0xff8a40 },
  ren_od: { clip: 'Rampage', fx: 'b33/af_erupt', size: 220, tint: 0xff8a40 },
  sora_champion: { clip: 'Sphere', ranged: true, fx: 'sora/sm_hit', size: 140, tint: 0x35c2ff },
  sora_f1: { clip: 'Beam', ranged: true, fx: 'phx/astral_burst', size: 170, tint: 0x5a8cff },
  sora_f2: { clip: 'Beam', ranged: true, fx: 'b34/sf_burst', size: 190, tint: 0xf6c8e2 },
  sora_od: { clip: 'Sphere', ranged: true, fx: 'b34/sf_nova', size: 230, tint: 0xffe6f4 },
  vex_champion: { clip: 'BasicPunch', fx: 'vg/r_slash', size: 140, tint: 0x8a7be8 },
  vex_f1: { clip: 'Riposte', fx: 'vg/r_fangcut', size: 180, tint: 0xa06af0 },
  vex_f2: { clip: 'Strike4', fx: 'vg/v_cut', size: 200, tint: 0xd5dae2 },
  vex_od: { clip: 'Strike4', fx: 'vg/v_erupt', size: 220, tint: 0xc9b8ff },
};
/** the Rift host fights with its own colours and blows; `clip` is only read for heroes */
const rift = (fx: string, size: number, tint: number): Kit => ({ clip: 'Idle', fx, size, tint });
Object.assign(KITS, {
  n_mender: rift('bf/prism-hit', 120, 0xff8ac8),
  n_mortar: rift('ren/rs_impact', 170, 0xff9a4a),
  n_brood: rift('bf/shield-block', 140, 0xd060ff),
  n_shardling: rift('bf/shield-block', 95, 0xff5aa8),
  n_warden: rift('vg/r_fangcut', 180, 0xff5a4a),
  n_burrower: rift('bf/rupture-burst', 170, 0x5fe0c8),
  n_herald: rift('bf/shock-ring', 200, 0xa88cff),
});
/** A Technique's own spectacle, over the ordinary cast: where it appears and how it moves. */
export interface Show {
  fx: string;
  size: number;
  mode: 'target' | 'fall' | 'sweep' | 'beam' | 'ground';
}
export const SHOWS: Record<string, Show> = {
  kai_bloom: { fx: 'kk/burst', size: 190, mode: 'target' },
  kai_vortex: { fx: 'kk/orb', size: 150, mode: 'target' },
  kai_fang: { fx: 'ko/comet_dragon', size: 330, mode: 'sweep' },
  kai_cannon: { fx: 'kk/sbeam', size: 150, mode: 'beam' },
  kai_rift: { fx: 'b32/ks_cut', size: 200, mode: 'target' },
  ren_cyclone: { fx: 'ren/rs_fissure', size: 200, mode: 'ground' },
  ren_meteor: { fx: 'ren/rs_meteor', size: 190, mode: 'fall' },
  ren_maul: { fx: 'b32/rf_crater', size: 200, mode: 'fall' },
  ren_rupture: { fx: 'b33/af_erupt', size: 210, mode: 'target' },
  ren_cataclysm: { fx: 'b33/af_crater', size: 230, mode: 'ground' },
  ren_finisher: { fx: 'b33/ef_head', size: 220, mode: 'target' },
  sora_horizon: { fx: 'phx/collapse_burst', size: 200, mode: 'target' },
  sora_prison: { fx: 'phx/prison_form', size: 190, mode: 'target' },
  sora_spear: { fx: 'phx/spear', size: 210, mode: 'fall' },
  sora_collapse: { fx: 'phx/collapse_vortex', size: 190, mode: 'target' },
  sora_judgment: { fx: 'b34/sf_nova', size: 220, mode: 'target' },
  vex_execution: { fx: 'vg/r_fang', size: 210, mode: 'fall' },
  vex_fang: { fx: 'vg/r_fangcut', size: 200, mode: 'target' },
  vex_horizon: { fx: 'vg/v_cut', size: 230, mode: 'target' },
  vex_domain: { fx: 'vg/v_ring', size: 300, mode: 'ground' },
  vex_severance: { fx: 'vg/r_portal', size: 200, mode: 'target' },
  n_shell: { fx: 'ren/rs_meteor', size: 190, mode: 'fall' },
  n_hook: { fx: 'vg/r_fangcut', size: 170, mode: 'beam' },
  n_toll: { fx: 'bf/shock-ring', size: 190, mode: 'ground' },
  astra_shards: { fx: 'ax/x_shards', size: 180, mode: 'target' },
  astra_crush: { fx: 'ax/crush_ring', size: 210, mode: 'target' },
  astra_blades: { fx: 'ax/orbit_blade', size: 170, mode: 'sweep' },
  astra_collapse: { fx: 'ax/well_core', size: 190, mode: 'target' },
  astra_horizon: { fx: 'ax/x_halo_burst', size: 230, mode: 'target' },
  astra_crown: { fx: 'ax/x_pillar', size: 190, mode: 'fall' },
  astra_imperial: { fx: 'ax/x_rays', size: 220, mode: 'beam' },
  astra_worldbreaker: { fx: 'ax/x_shockwave', size: 150, mode: 'ground' },
};

/* ---------------- B47 showpieces (data only; presentation/cinema.ts stages them) */
/** `gravity` folds space onto each target (a closing well, then the crush); `pillars` drop on each target; `cut` slices the air; `converge` closes orbs on targets; `flare` bursts a star; `erupt` breaks the ground under targets. */
export type Move = 'charge' | 'pillars' | 'cut' | 'converge' | 'flare' | 'erupt' | 'gravity';
export interface Showpiece {
  moves: Move[];
  cue: string;
}
export const SHOWPIECES: Record<string, Showpiece> = {
  kai_fang: { moves: ['charge'], cue: 'slam' },
  kai_cannon: { moves: ['charge', 'flare'], cue: 'beam' },
  kai_rift: { moves: ['cut'], cue: 'cut' },
  kai_echo: { moves: ['flare'], cue: 'guard' },
  ren_cataclysm: { moves: ['charge', 'erupt'], cue: 'slam' },
  ren_maul: { moves: ['erupt'], cue: 'slam' },
  ren_catastrophe: { moves: ['charge', 'erupt'], cue: 'slam' },
  sora_lance: { moves: ['charge', 'flare'], cue: 'beam' },
  sora_judgment: { moves: ['pillars'], cue: 'beam' },
  sora_horizon: { moves: ['converge'], cue: 'charge' },
  astra_crush: { moves: ['gravity'], cue: 'slam' },
  astra_collapse: { moves: ['gravity'], cue: 'slam' },
  astra_imperial: { moves: ['charge', 'flare'], cue: 'beam' },
  astra_worldbreaker: { moves: ['charge', 'gravity', 'erupt'], cue: 'slam' },
  vex_severance: { moves: ['cut'], cue: 'cut' },
  vex_horizon: { moves: ['charge', 'cut'], cue: 'cut' },
  vex_domain: { moves: ['converge'], cue: 'guard' },
  /* the six pair Techniques, staged when both champions stand */
  kai_dragonfall: { moves: ['pillars', 'erupt'], cue: 'slam' },
  kai_fracture_oath: { moves: ['flare'], cue: 'guard' },
  sora_convergence: { moves: ['converge', 'flare'], cue: 'beam' },
  ren_singularity: { moves: ['converge', 'erupt'], cue: 'slam' },
  sora_horizon_link: { moves: ['pillars', 'cut'], cue: 'cut' },
  vex_ruinbreaker: { moves: ['cut', 'erupt'], cue: 'slam' },
};
/** The nine boss followers: their own arrival and blow, from the Rush boss effect art. */
export interface BossKit {
  fx: string;
  ground: string;
  size: number;
  tint: number;
}
export const BOSSES: Record<string, BossKit> = {
  kai_castellan: { fx: 'bf/rupture-burst', ground: 'bf/rupture-crater', size: 190, tint: 0xffd76a },
  kai_seraph: { fx: 'bf/prism-hit', ground: 'bf/shock-ring', size: 200, tint: 0xd8c8ff },
  ren_warden: { fx: 'bf/boss-burst', ground: 'bf/rupture-crater', size: 210, tint: 0xff5a8a },
  sora_regent: { fx: 'bf/blink-flash', ground: 'bf/blink-sigil', size: 180, tint: 0x9fa8ff },
  sora_choir: { fx: 'bf/cone-strike', ground: 'bf/aura-ring', size: 190, tint: 0xc89aff },
  vex_keeper: { fx: 'bf/shield-block', ground: 'bf/aura-ring', size: 170, tint: 0xb48cff },
  vex_tyrant: { fx: 'bf/prism-hit', ground: 'bf/blink-sigil', size: 200, tint: 0xbfe8ff },
  n_chrono: { fx: 'bf/blink-flash', ground: 'bf/shock-ring', size: 190, tint: 0xffd98a },
  n_sovereign: { fx: 'bf/boss-burst', ground: 'bf/shock-ring', size: 250, tint: 0xb06aff },
};
/** the impact an ordinary Technique of each allegiance leaves */
export const FAMILY_FX: Record<string, string> = { kai: 'kk/burst', ren: 'ren/rs_impact', sora: 'sora/sm_hit', vex: 'vg/r_impact' };
/** a registered champion's table presentation: one kit per hero state (`<hero>_champion`, `<hero>_f<n>`, `<hero>_od`), its allegiance tint and the impact its ordinary Techniques leave */
export function registerLegendsView(hero: string, v: { kits: Record<string, Kit>; tint: number; family: string }) {
  for (const id of Object.keys(v.kits)) {
    if (!id.startsWith(`${hero}_`)) throw new Error(`Legends view "${hero}": kit "${id}" belongs to another hero`);
    if (Object.hasOwn(KITS, id)) throw new Error(`Legends view "${hero}": "${id}" already has a kit`);
  }
  if (Object.hasOwn(FAMILY_FX, hero)) throw new Error(`Legends view "${hero}" is already registered`);
  Object.assign(KITS, v.kits);
  (HERO_TINT as Record<string, number>)[hero] = v.tint;
  (ALLEGIANCE_TINT as Record<string, number>)[hero] = v.tint;
  FAMILY_FX[hero] = v.family;
}
