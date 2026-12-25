/** Every recorded sound of Fracture Rush: its file and how loud it plays. */

export const ABILITY_SOUNDS = [
  'beam_charge',
  'beam_charge_f1',
  'beam_fire',
  'beam_fire_f1',
  'beam_pulse_0',
  'beam_pulse_1',
  'beam_pulse_2',
  'beam_end',
  'cast_cancel',
  'sphere_gather',
  'sphere_gather_f1',
  'sphere_throw',
  'sphere_flight',
  'sphere_burst',
  'sphere_burst_f1',
  /** B12 Form II (art/characters/kai/abilities/audio/synth_b12.py) */
  'form2_charge',
  'form2_break',
  'form2_commit',
  'form2_end',
  'aura_crackle',
  'dragon_windup',
  'dragon_launch',
  'dragon_hit',
  'comet_gather',
  'comet_fire',
  'comet_end',
  'finisher',
  /** B13 Form III (art/characters/kai/abilities/audio/synth_b13.py) */
  'form3_silence',
  'form3_omen',
  'form3_reveal',
  'form3_end',
  'aura_hover',
  'glide',
  'form3_dash',
  'rift_charge',
  'rift_blink',
  'rift_fire',
  'rift_end',
  'reversal_hit_a',
  'reversal_hit_b',
  'reversal_hit_c',
  'reversal_end',
  'evasion',
  'finisher3',
] as const;
export type AbilitySound = (typeof ABILITY_SOUNDS)[number];
export const soundUrl = (n: string) => `/audio/kai-abilities/${n}.wav`;
/** B19 Ren / Sora (art/characters/heroes/audio/synth_b19.py): Ren is low and grounded, Sora high and crystalline. Names are unique, so the shared event kinds only differ by hero where the sim says so. */
export const HERO_SOUNDS = [
  'ren_auto_a',
  'ren_auto_b',
  'ren_auto_fin',
  'ren_q_start',
  'ren_q_beat',
  'ren_q_fin',
  'rush_start',
  'rush_hop',
  'rush_strike',
  'rush_end',
  'bloodstar_crouch',
  'bloodstar_leap',
  'bloodstar_slam',
  'bloodstar_ring',
  'bloodstar_rebound',
  'ren_ascend_charge',
  'ren_ascend_break',
  'ren_ascend_commit',
  'ren_ascend_end',
  'ren_aura',
  'needle_fire',
  'volley_fire',
  'lance_charge',
  'lance_tier',
  'lance_fire',
  'lance_pulse',
  'lance_end',
  'horizon_summon',
  'horizon_converge',
  'horizon_burst',
  'horizon_end',
  'sora_ascend_charge',
  'sora_ascend_break',
  'sora_ascend_commit',
  'sora_ascend_end',
  'sora_aura',
] as const;
export type HeroSound = (typeof HERO_SOUNDS)[number];
export const heroSoundUrl = (n: string) => `/audio/hero-abilities/${n}.wav`;
/** B07 enemy sounds (original synthesis, art/enemies/audio/synth_b07.py). Quieter than Kai's, distance-attenuated, voice-capped so a crowd cannot bury the ability mix. */
export const ENEMY_SOUNDS = [
  'pursuer_wind',
  'lunge',
  'flanker_wind',
  'slash',
  'bruiser_wind',
  'bruiser_slam',
  'ranged_charge',
  'ranged_shot',
  'bolt_hit',
  'death_small',
  'death_heavy',
] as const;
export type EnemySound = (typeof ENEMY_SOUNDS)[number];
export const enemySoundUrl = (n: string) => `/audio/enemies/${n}.wav`;
/** B08 boss and elite sounds (original synthesis, art/bosses/audio/synth_b08.py). Bosses are heard from further away and have their own voice slot so a crowd cannot bury a boss cue. */
export const BOSS_SOUNDS = [
  'boss_warning',
  'warden_roar',
  'warden_step',
  'rupture_warn',
  'rupture_burst',
  'sweep_wind',
  'sweep_hit',
  'charge_wind',
  'charge_hit',
  'warden_hurt',
  'warden_death',
  'seraph_arrive',
  'seraph_volley_wind',
  'seraph_volley_fire',
  'seraph_blink_out',
  'seraph_blink_in',
  'seraph_ring_wind',
  'seraph_ring_burst',
  'seraph_spiral_pulse',
  'seraph_phase',
  'seraph_hurt',
  'seraph_death',
  'aegis_brace',
  'aegis_ram',
  'aegis_block',
  'cantor_charge',
  'cantor_fire',
  'cantor_aura_off',
] as const;
export type BossSound = (typeof BOSS_SOUNDS)[number];
export const bossSoundUrl = (n: string) => `/audio/bosses/${n}.wav`;
/** B09 arena hazard and ambient sounds (art/arenas/audio/synth_b09.py). Ambient accents are rare, quiet and render-side only. */
export const ARENA_SOUNDS = [
  'surge_warn',
  'surge_fire',
  'pylon_charge',
  'pylon_pulse',
  'amb_gloam_a',
  'amb_gloam_b',
  'amb_ashen_a',
  'amb_ashen_b',
] as const;
export type ArenaSound = (typeof ARENA_SOUNDS)[number];
export const arenaSoundUrl = (n: string) => `/audio/arenas/${n}.wav`;
/** B15 combat feedback (art/combat/audio/synth_b15.py): one voice per presentation impact, coalesced so a crowd cannot turn into a buzz. */
/** B21 accents (art/combat/audio/synth_b21.py): impact frames, evolution sparks/echoes, shield break, boss damage, floor cracks, aura surges. Own 'cue' slot with a small voice cap and a per-sound minimum gap. */
export const B21_SOUNDS = [
  'impact_frame',
  'evo_spark',
  'evo_echo',
  'shield_shatter',
  'shield_down',
  'boss_crack',
  'floor_crack',
  'aura_surge_ren',
  'aura_surge_sora',
  'aura_surge_gold',
  'aura_surge_silver',
] as const;
export type B21Sound = (typeof B21_SOUNDS)[number];
export const b21SoundUrl = (n: string) => `/audio/b21/${n}.wav`;
export const B21_MIX = { maxVoices: 3, minGap: 0.09 } as const;
export const COMBAT_SOUNDS = [
  'hit_light',
  'hit_heavy',
  'hit_boss',
  'block_deflect',
  'player_hurt',
  'revive',
  'form1_ignite',
  'hit_light_b',
  'hit_light_c',
  'hit_heavy_b',
  'kill_crunch_a',
  'kill_crunch_b',
  'kill_crunch_c',
  'kill_heavy',
  'perfect_dodge',
  'counter_hit',
] as const; // feel pass: art/combat/audio/synth_feel.py
// feel pass: art/combat/audio/synth_feel.py
export type CombatSound = (typeof COMBAT_SOUNDS)[number];
export const combatSoundUrl = (n: string) => `/audio/combat/${n}.wav`;
export const COMBAT_MIX = {
  light: 0.34,
  heavy: 0.7,
  boss: 0.65,
  block: 0.6,
  hurt: 0.85,
  maxHitVoices: 3,
  minGapLight: 0.07,
  minGapHeavy: 0.09,
  hearRange: 700,
} as const;
/** Feel pass: hit variants rotate with a pitch spread, kills add a crunch on their own capped slot, and the music's intensity stem follows the fight. */
/** the perfect-dodge counters: each hero's first beat, then the second one of Vex and Astra */
export const COUNTER_VOICE: Record<string, [string, number, number][]> = {
  ren: [['counter_hit', 1, 0.82]],
  sora: [['evo_spark', 1, 1.3]],
  vex: [
    ['shield_shatter', 0.6, 1.3],
    ['counter_hit', 0.95, 1.18],
  ],
  astra: [
    ['evo_echo', 0.9, 0.7],
    ['counter_hit', 1, 0.7],
  ],
};
export const FEEL_MIX = {
  rateLo: 0.9,
  rateHi: 1.12,
  crunch: 0.5,
  crunchHeavy: 0.75,
  maxKillVoices: 2,
  minGapKill: 0.05,
  dodge: 0.85,
  counter: 0.9,
  near: 420,
  crowd: 14,
  eps: 0.03,
} as const;
export const LIGHT_VARIANTS = ['hit_light', 'hit_light_b', 'hit_light_c'] as const,
  HEAVY_VARIANTS = ['hit_heavy', 'hit_heavy_b'] as const,
  CRUNCHES = ['kill_crunch_a', 'kill_crunch_b', 'kill_crunch_c'] as const;
/** B16 UI / progression sounds (art/audio/ui/synth_b16_ui.py). They play on their own bus so the Settings UI slider governs them. */
export const UI_SOUNDS = [
  'ui_hover',
  'ui_click',
  'ui_confirm',
  'ui_back',
  'ui_pause',
  'ui_resume',
  'ui_toggle_on',
  'ui_toggle_off',
  'ui_slider',
  'lv_pick',
  'lv_epic',
  'xp_pickup',
  'drive_ready',
] as const;
export type UiSound = (typeof UI_SOUNDS)[number];
export const uiSoundUrl = (n: string) => `/audio/ui/${n}.wav`;
export const TRIM = { master: 0.8, music: 0.5, sfx: 1, ui: 0.7 } as const;
export const ARENA_MIX = { level: 0.62, hearRange: 1400, minGain: 0.4, ambient: 0.16, ambientMin: 14, ambientMax: 30 } as const;
export const BOSS_MIX = { level: 0.78, hearRange: 1100, minGain: 0.45, maxVoices: 4, minGap: 0.045 } as const;
export const ENEMY_MIX = { level: 0.5, hearRange: 620, minGain: 0.12, maxVoices: 6, minGap: 0.045 } as const;
