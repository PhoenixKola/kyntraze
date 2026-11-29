/** How each champion state fights and arrives, built from the existing Rush and Tactics sheets and effect art (read-only). Presentation data only. */
import type { HeroId } from '../core/types';

export interface Kit { /** the attack clip of this state */ clip: string; /** strikes from its own place instead of closing in */ ranged?: boolean; /** effect art shown where the blow lands */ fx: string; size: number; tint: number }
export const HERO_TINT: Record<HeroId, number> = { kai: 0xffbd4f, ren: 0xff4f43, sora: 0x6ab8ff, vex: 0xb48cff };
export const ALLEGIANCE_TINT = { ...HERO_TINT, neutral: 0x7fe0ff } as const;
export const KITS: Record<string, Kit> = {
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
/** A Technique's own spectacle, over the ordinary cast: where it appears and how it moves. */
export interface Show { fx: string; size: number; mode: 'target' | 'fall' | 'sweep' | 'beam' | 'ground' }
export const SHOWS: Record<string, Show> = {
  kai_bloom: { fx: 'kk/burst', size: 190, mode: 'target' }, kai_vortex: { fx: 'kk/orb', size: 150, mode: 'target' },
  kai_fang: { fx: 'ko/comet_dragon', size: 330, mode: 'sweep' }, kai_cannon: { fx: 'kk/sbeam', size: 150, mode: 'beam' }, kai_rift: { fx: 'b32/ks_cut', size: 200, mode: 'target' },
  ren_cyclone: { fx: 'ren/rs_fissure', size: 200, mode: 'ground' }, ren_meteor: { fx: 'ren/rs_meteor', size: 190, mode: 'fall' }, ren_maul: { fx: 'b32/rf_crater', size: 200, mode: 'fall' },
  ren_rupture: { fx: 'b33/af_erupt', size: 210, mode: 'target' }, ren_cataclysm: { fx: 'b33/af_crater', size: 230, mode: 'ground' }, ren_finisher: { fx: 'b33/ef_head', size: 220, mode: 'target' },
  sora_horizon: { fx: 'phx/collapse_burst', size: 200, mode: 'target' }, sora_prison: { fx: 'phx/prison_form', size: 190, mode: 'target' }, sora_spear: { fx: 'phx/spear', size: 210, mode: 'fall' },
  sora_collapse: { fx: 'phx/collapse_vortex', size: 190, mode: 'target' }, sora_judgment: { fx: 'b34/sf_nova', size: 220, mode: 'target' },
  vex_execution: { fx: 'vg/r_fang', size: 210, mode: 'fall' }, vex_fang: { fx: 'vg/r_fangcut', size: 200, mode: 'target' }, vex_horizon: { fx: 'vg/v_cut', size: 230, mode: 'target' },
  vex_domain: { fx: 'vg/v_ring', size: 300, mode: 'ground' }, vex_severance: { fx: 'vg/r_portal', size: 200, mode: 'target' },
};
