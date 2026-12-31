/** Which sound plays at which beat. Data only. A cue is a Rush sample (`dir/name` under public/audio) or a Rush / Tactics synth recipe (`syn:name`), optionally `*gain`. All are original project audio. */
import { isFinisher } from './timeline';

export type Layer = 'swing' | 'charge' | 'release' | 'impact' | 'tail';
export type Voice = Record<Layer, string>;
const K = 'kai-abilities/',
  H = 'hero-abilities/',
  B = 'bosses/',
  E = 'enemies/';
const v = (swing: string, charge: string, release: string, impact: string, tail: string): Voice => ({
  swing,
  charge,
  release,
  impact,
  tail,
});
/** one voice per kit: [hero][form] */
const VOICES: Record<string, Voice[]> = {
  kai: [
    v('syn:ka_0*0.7', `${K}sphere_gather*0.8`, `${K}beam_fire*0.8`, `${K}sphere_burst*0.8`, `${K}beam_end*0.6`),
    v('syn:ka_1*0.7', `${K}sphere_gather_f1*0.8`, `${K}beam_fire_f1*0.8`, `${K}sphere_burst_f1*0.85`, `${K}beam_end*0.6`),
    v('syn:ka_2*0.75', `${K}comet_gather*0.85`, `${K}comet_fire*0.85`, `${K}dragon_hit*0.8`, `${K}comet_end*0.7`),
    v('syn:ka_3*0.75', `${K}rift_charge*0.8`, `${K}rift_fire*0.8`, `${K}reversal_hit_b*0.8`, `${K}rift_end*0.65`),
  ],
  ren: [
    v('syn:rn_jab*0.7', `${H}bloodstar_crouch*0.8`, `${H}ren_q_start*0.8`, `${H}ren_q_fin*0.8`, `${H}bloodstar_ring*0.5`),
    v('syn:rn_hook*0.75', `${H}bloodstar_crouch*0.85`, `${H}rush_strike*0.85`, `${H}bloodstar_slam*0.8`, `${H}bloodstar_ring*0.6`),
    v('syn:ash_claw*0.75', 'syn:ash_r_core*0.8', 'syn:ash_r_strike*0.8', 'syn:ash_r_rupture*0.85', 'syn:ash_erupt*0.55'),
  ],
  sora: [
    v(`${H}needle_fire*0.7`, `${H}lance_charge*0.75`, `${H}volley_fire*0.8`, `${H}horizon_burst*0.75`, `${H}horizon_end*0.55`),
    v(`${H}needle_fire*0.75`, `${H}horizon_summon*0.8`, `${H}lance_fire*0.85`, `${H}horizon_burst*0.85`, `${H}lance_end*0.6`),
    v('syn:sera_feather*0.75', 'syn:sera_r_cast*0.8', 'syn:sera_lance*0.8', 'syn:sera_r_nova*0.85', 'syn:sera_burst*0.55'),
  ],
  vex: [
    v('syn:vx_cut_a*0.75', 'syn:vx_cast*0.8', 'syn:vx_portal*0.8', 'syn:vx_seal_final*0.8', 'syn:vx_echo*0.5'),
    v('syn:vx_cut_b*0.75', 'syn:vx_v_charge*0.8', 'syn:vx_v_release*0.85', 'syn:vx_v_hit*0.85', 'syn:vx_echo*0.55'),
    v('syn:vx_judg*0.75', 'syn:vx_domain*0.8', 'syn:vx_sever*0.85', 'syn:vx_horizon*0.85', 'syn:vx_reconnect*0.55'),
  ],
  astra: [
    v('astra/shard_launch*0.7', 'astra/crush_charge*0.8', 'astra/orbit_release*0.8', 'astra/crush_slam*0.85', 'astra/orbit_end*0.55'),
    v('astra/shard_launch*0.75', 'astra/orbit_start*0.85', 'astra/horizon_cast*0.85', 'astra/horizon_collapse*0.85', 'astra/orbit_end*0.6'),
    v('astra/shard_hit*0.75', 'astra/horizon_well*0.85', 'astra/orbit_release*0.85', 'astra/crush_snap*0.9', 'astra/shard_finisher*0.6'),
  ],
};
/** finishers that sound unlike their kit's ordinary technique */
const OWN: Record<string, Partial<Voice>> = {
  kai_e2: { charge: `${K}dragon_windup*0.9`, release: `${K}dragon_launch*0.95`, impact: `${K}dragon_hit*0.9`, tail: `${K}finisher*0.75` },
  kai_r2: { charge: `${K}comet_gather*0.95`, release: `${K}comet_fire*0.95`, impact: `${K}beam_pulse_1*0.7`, tail: `${K}comet_end*0.75` },
  kai_v3: { release: `${K}rift_blink*0.9`, impact: `${K}reversal_hit_c*0.85`, tail: `${K}finisher3*0.8` },
  ren_r0: { release: `${H}bloodstar_leap*0.9`, impact: `${H}bloodstar_slam*0.95` },
  astra_r0: { release: `astra/horizon_cast*0.9`, impact: `astra/horizon_collapse*0.95` },
  astra_v1: { release: `astra/crush_snap*0.9`, impact: `astra/crush_slam*0.9` },
  astra_v2: { charge: `astra/ult_lift*0.9`, release: `astra/ult_cast*0.9`, impact: `astra/ult_slam*0.95` },
  sora_r0: { release: `${H}horizon_converge*0.9`, impact: `${H}horizon_burst*0.95` },
};
export function voiceFor(abilityId: string, hero: string, form: number): Voice {
  const base = VOICES[hero]?.[form] ?? VOICES.kai[0];
  return isFinisher(abilityId) ? { ...base, ...OWN[abilityId] } : base;
}
/** transformation: gather, burst, settle */
export const REVEAL_SOUND: Record<string, ({ charge: string; burst: string; commit: string; end: string } | null)[]> = {
  kai: [
    null,
    { charge: `${K}sphere_gather_f1`, burst: 'combat/form1_ignite', commit: `${K}beam_fire_f1*0.5`, end: `${K}beam_end` },
    { charge: `${K}form2_charge`, burst: `${K}form2_break`, commit: `${K}form2_commit`, end: `${K}form2_end` },
    { charge: `${K}form3_silence`, burst: `${K}form3_omen`, commit: `${K}form3_reveal`, end: `${K}form3_end` },
  ],
  ren: [
    null,
    { charge: `${H}ren_ascend_charge`, burst: `${H}ren_ascend_break`, commit: `${H}ren_ascend_commit`, end: `${H}ren_ascend_end` },
    { charge: 'syn:ash_reveal_start', burst: 'syn:ash_reveal_break', commit: 'syn:ash_reveal_commit', end: 'syn:ash_end' },
  ],
  sora: [
    null,
    { charge: `${H}sora_ascend_charge`, burst: `${H}sora_ascend_break`, commit: `${H}sora_ascend_commit`, end: `${H}sora_ascend_end` },
    { charge: 'syn:sera_reveal_start', burst: 'syn:sera_reveal_break', commit: 'syn:sera_reveal_commit', end: 'syn:sera_end' },
  ],
  astra: [
    null,
    { charge: 'astra/ascend_charge', burst: 'astra/ascend_break', commit: 'astra/ascend_commit', end: 'astra/ascend_end' },
    { charge: 'astra/horizon_well', burst: 'astra/ascend_break', commit: 'astra/horizon_collapse', end: 'astra/ascend_end' },
  ],
  vex: [
    null,
    { charge: 'syn:vx_v_charge', burst: 'syn:vx_od_start', commit: 'syn:vx_portal', end: 'syn:vx_od_end' },
    { charge: 'syn:vx_domain', burst: 'syn:vx_od_start2', commit: 'syn:vx_horizon', end: 'syn:vx_od_end' },
  ],
};
export interface FoeVoice {
  wind: string;
  strike: string;
  impact?: string;
}
const f = (wind: string, strike: string, impact?: string): FoeVoice => ({ wind, strike, impact });
const e = (n: string) => `${E}${n}`,
  b = (n: string) => `${B}${n}`;
const CLAW = f(e('pursuer_wind'), e('slash')),
  LUNGE = f(e('pursuer_wind'), e('lunge')),
  SHOT = f(e('ranged_charge'), e('ranged_shot'), e('bolt_hit')),
  SLAM = f(e('bruiser_wind'), e('bruiser_slam')),
  RAM = f(b('charge_wind'), b('charge_hit'));
const GUARD = f(b('aegis_brace'), 'syn:boss_open*0.7'),
  BLINK = f(b('seraph_blink_out'), 'syn:phase_blink'),
  HYMN = f(b('cantor_charge'), b('cantor_fire')),
  SIGIL = f('syn:sigil_pulse*0.8', 'syn:sigil_strike'),
  LANCE = f(e('flanker_wind'), 'syn:lance_strike'),
  NOVA = f(b('seraph_ring_wind'), b('seraph_ring_burst')),
  SPIRAL = f(b('seraph_volley_wind'), b('seraph_spiral_pulse')),
  BEAM = f(e('ranged_charge'), b('seraph_volley_fire'), e('bolt_hit')),
  CHARGE = f('syn:hourglass*0.8', 'syn:boss_open*0.8');
export const FOE_SOUND: Record<string, FoeVoice> = {
  claw_rake: CLAW,
  rending_lunge: LUNGE,
  crystal_bolt: SHOT,
  shard_volley: SHOT,
  twin_cuts: f(e('flanker_wind'), e('slash')),
  stalker_coil: f(e('flanker_wind'), 'syn:phase_blink*0.5'),
  stalker_dash: f(e('flanker_wind'), e('lunge')),
  breaker_fist: SLAM,
  breaker_raise: f(e('bruiser_wind'), 'syn:boss_open*0.5'),
  breaker_slam: SLAM,
  aegis_raise: GUARD,
  aegis_bash: f(b('aegis_brace'), b('aegis_block')),
  aegis_ram: f(b('aegis_brace'), b('aegis_ram')),
  cantor_rally: HYMN,
  cantor_fan: f(b('cantor_charge'), b('cantor_fire'), e('bolt_hit')),
  lance_thrust: LANCE,
  lance_lock: f(e('flanker_wind'), 'syn:phase_blink*0.6'),
  lance_dive: f(b('charge_wind'), 'syn:lance_strike', b('charge_hit')),
  scribe_quill: f('syn:sigil_pulse*0.7', e('ranged_shot'), e('bolt_hit')),
  scribe_inscribe: SIGIL,
  sigil_pulse: f('syn:sigil_pulse*0.6', 'syn:sigil_strike*0.8'),
  bulwark_bastion: GUARD,
  bulwark_shove: RAM,
  mimic_swipe: CLAW,
  mimic_echo: f('syn:rift*0.7', e('ranged_shot'), e('bolt_hit')),
  harrier_peck: CLAW,
  harrier_blink: BLINK,
  harrier_strike: f(b('seraph_blink_in'), e('lunge')),
  husk_well: f('syn:rift', b('rupture_burst')),
  husk_crush: SLAM,
  guard_smash: f(b('rupture_warn'), b('rupture_burst')),
  shard_spear: f(b('sweep_wind'), b('sweep_hit')),
  fracture_quake: f(b('rupture_warn'), b('rupture_burst')),
  crushing_charge: RAM,
  seraph_volley: f(b('seraph_volley_wind'), b('seraph_volley_fire'), e('bolt_hit')),
  seraph_vanish: BLINK,
  seraph_descend: f(b('seraph_blink_in'), b('charge_hit')),
  seraph_ring: NOVA,
  seraph_spiral: SPIRAL,
  crystal_sweep: f(b('sweep_wind'), b('sweep_hit')),
  pillar_fall: f(b('rupture_warn'), b('rupture_burst')),
  crownless_slam: SLAM,
  fragment_throw: SHOT,
  core_burst: f(b('rupture_warn'), b('seraph_ring_burst')),
  mirror_cone: f('syn:mark*0.8', e('slash'), e('bolt_hit')),
  delayed_line: BEAM,
  regent_split: f('syn:rift', 'syn:phase_blink'),
  fold_collapse: f('syn:rift', b('rupture_burst')),
  echo_barrage: SPIRAL,
  decoy_shard: SHOT,
  oath_combo: f(b('sweep_wind'), b('sweep_hit')),
  oath_wave: f(b('sweep_wind'), b('seraph_volley_fire')),
  oath_stance: GUARD,
  oath_feint: f(e('flanker_wind'), 'syn:mark*0.6'),
  oath_step: BLINK,
  oath_answer: f(b('seraph_blink_in'), b('sweep_hit')),
  mirror_aspect: f(b('aegis_brace'), 'syn:sigil_strike*0.7'),
  prism_beam: BEAM,
  prism_volley: f(b('seraph_volley_wind'), b('seraph_volley_fire'), e('bolt_hit')),
  mirror_nova: NOVA,
  shatter_slam: SLAM,
  time_wells: f('syn:hourglass', 'syn:rift'),
  time_ring: f('syn:hourglass*0.8', b('seraph_ring_burst')),
  echo_slash: f('syn:hourglass*0.6', e('slash')),
  overload_charge: CHARGE,
  overload_burst: f(b('rupture_warn'), b('seraph_ring_burst'), b('rupture_burst')),
  silent_note: SHOT,
  harmony: HYMN,
  dirge: SPIRAL,
  voice_line: BEAM,
  voice_cone: f(b('cantor_charge'), b('cantor_fire'), e('bolt_hit')),
  voice_ring: NOVA,
  void_sweep: f(b('sweep_wind'), b('sweep_hit')),
  void_volley: SHOT,
  void_lanes: f(b('rupture_warn'), b('rupture_burst')),
  void_beams: BEAM,
  collapse_charge: CHARGE,
  collapse_pulse: f(b('rupture_warn'), b('seraph_ring_burst'), b('rupture_burst')),
  anchor_beam: BEAM,
  limb_slam: SLAM,
  head_beam: BEAM,
  mortar_spit: f('syn:rh_mortar_load*0.7', 'syn:rh_mortar_fire*0.8', 'syn:rh_mortar_land*0.7'),
  mortar_load: f('syn:rh_mortar_load', 'syn:boss_open*0.5'),
  mortar_barrage: f('syn:rh_mortar_load', 'syn:rh_mortar_fire', 'syn:rh_mortar_land'),
  chain_hook: f('syn:rh_chain_wind', 'syn:rh_chain_throw'),
  chain_swing: f('syn:rh_chain_wind*0.8', 'syn:rh_slam*0.7'),
  chain_drag: f('syn:rh_chain_wind', 'syn:rh_chain_throw'),
  brood_bite: f(e('bruiser_wind'), 'syn:rh_bite'),
  brood_spray: f(e('ranged_charge'), e('ranged_shot'), 'syn:rh_hatch*0.6'),
  shardling_spit: f(e('ranged_charge'), 'syn:rh_hatch*0.7', e('bolt_hit')),
  shardling_pounce: f(e('pursuer_wind'), 'syn:rh_bite'),
  burrow_claw: f(e('flanker_wind'), 'syn:rh_bite'),
  burrow_dive: f('syn:rh_burrow_down', 'syn:rh_burrow_down*0.8'),
  burrow_erupt: f('syn:rh_burrow_mark', 'syn:rh_burrow_up'),
  mender_pulse: f(e('ranged_charge'), 'syn:rh_mend*0.7', e('bolt_hit')),
  mender_thread: f('syn:rh_mend*0.6', 'syn:rh_mend'),
  mender_ward: f('syn:rh_mend*0.6', 'syn:rh_mend'),
  herald_dome: f('syn:rh_dome_wind', 'syn:rh_dome'),
  herald_toll: f('syn:rh_dome_wind*0.8', 'syn:rh_toll'),
  herald_verdict: f(e('ranged_charge'), 'syn:rh_toll*0.8', e('bolt_hit')),
};
/** Overdrive: the merge, and the beast letting go */
/** a recruit without its own Overdrive voice uses the shared one */
export const odSound = (hero: string) => OD_SOUND[hero] ?? { charge: 'syn:od_1', burst: 'syn:od_1', end: 'syn:od_end' };
const OD_SOUND: Record<string, { charge: string; burst: string; end: string }> = {
  kai: { charge: 'syn:od_1', burst: `${K}finisher*0.8`, end: 'syn:od_end' },
  ren: { charge: 'syn:rn_od_start', burst: 'syn:ash_reveal_break', end: 'syn:rn_od_end' },
  sora: { charge: 'syn:sr_od_start', burst: 'syn:sera_reveal_break', end: 'syn:sr_od_end' },
  vex: { charge: 'syn:vx_od_start', burst: 'syn:vx_horizon*0.8', end: 'syn:vx_od_end' },
  astra: { charge: 'astra/od_start', burst: 'astra/ult_slam*0.9', end: 'astra/od_end' },
};
/** shared moments */
export const MOMENT = {
  hitLight: 'combat/hit_light*0.7',
  hitHeavy: 'combat/hit_heavy*0.8',
  hitBoss: 'combat/hit_boss*0.75',
  crit: 'b21/impact_frame*0.8',
  hurt: 'combat/player_hurt*0.85',
  block: 'combat/block_deflect*0.8',
  parryPerfect: 'syn:parry_perfect',
  parryGood: 'syn:parry_guard',
  dodge: `${K}evasion*0.8`,
  perfect: 'syn:tx_perfect',
  good: 'syn:tx_good*0.8',
  miss: 'syn:tx_hurt*0.5',
  cue: 'syn:tx_cue',
  strikePerfect: 'syn:tx_perfect*0.8',
  assist: 'syn:fam_attack',
  assistHit: 'syn:fam_hit',
  merge: 'syn:fam_merge',
  reform: 'syn:fam_return',
  mend: 'syn:revive*0.5',
  spawn: 'syn:sigil_pulse*0.8',
  shielded: 'bosses/aegis_block*0.7',
  phased: 'syn:phase_blink',
  break: 'b21/shield_shatter',
  foeDown: `${E}death_small`,
  bossDown: `${B}warden_death`,
  bossHurt: `${B}warden_hurt*0.6`,
  bossRoar: `${B}warden_roar`,
  bossArrive: `${B}boss_warning`,
  heroDown: 'combat/player_hurt',
  revive: 'combat/revive',
  guard: 'syn:tx_guard',
  charge: 'syn:tx_charge',
  mark: 'syn:seal_mark*0.7',
  consume: 'syn:seal_detonate*0.8',
  win: 'syn:tx_win*0.6',
  lose: 'syn:tx_lose*0.6',
  swing: 'syn:tx_swing*0.5',
  dash: 'syn:tx_dash*0.7',
} as const;
/** every cue anything can ask for (preloading and the coverage test) */
export function allCues(): string[] {
  const out = new Set<string>(Object.values(MOMENT));
  for (const list of Object.values(VOICES)) for (const x of list) Object.values(x).forEach(c => out.add(c));
  for (const o of Object.values(OWN)) Object.values(o).forEach(c => out.add(c!));
  for (const list of Object.values(REVEAL_SOUND)) for (const r of list) if (r) Object.values(r).forEach(c => out.add(c));
  for (const v of Object.values(FOE_SOUND)) {
    out.add(v.wind);
    out.add(v.strike);
    if (v.impact) out.add(v.impact);
  }
  for (const o of Object.values(OD_SOUND)) Object.values(o).forEach(c => out.add(c));
  return [...out];
}
