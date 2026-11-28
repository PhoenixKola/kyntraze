/** Which sound plays at which beat. Data only. A cue is a Rush sample (`dir/name` under public/audio) or a Rush / Tactics synth recipe (`syn:name`), optionally `*gain`. All are original project audio. */
import { isFinisher } from './timeline';

export type Layer = 'swing' | 'charge' | 'release' | 'impact' | 'tail';
export type Voice = Record<Layer, string>;
const K = 'kai-abilities/', H = 'hero-abilities/', B = 'bosses/', E = 'enemies/';
const v = (swing: string, charge: string, release: string, impact: string, tail: string): Voice => ({ swing, charge, release, impact, tail });
/** one voice per kit: [hero][form] */
export const VOICES: Record<string, Voice[]> = {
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
};
/** finishers that sound unlike their kit's ordinary technique */
const OWN: Record<string, Partial<Voice>> = {
  kai_e2: { charge: `${K}dragon_windup*0.9`, release: `${K}dragon_launch*0.95`, impact: `${K}dragon_hit*0.9`, tail: `${K}finisher*0.75` },
  kai_r2: { charge: `${K}comet_gather*0.95`, release: `${K}comet_fire*0.95`, impact: `${K}beam_pulse_1*0.7`, tail: `${K}comet_end*0.75` },
  kai_v3: { release: `${K}rift_blink*0.9`, impact: `${K}reversal_hit_c*0.85`, tail: `${K}finisher3*0.8` },
  ren_r0: { release: `${H}bloodstar_leap*0.9`, impact: `${H}bloodstar_slam*0.95` },
  sora_r0: { release: `${H}horizon_converge*0.9`, impact: `${H}horizon_burst*0.95` },
};
export function voiceFor(abilityId: string, hero: string, form: number): Voice {
  const base = VOICES[hero]?.[form] ?? VOICES.kai[0];
  return isFinisher(abilityId) ? { ...base, ...OWN[abilityId] } : base;
}
/** transformation: gather, burst, settle */
export const REVEAL_SOUND: Record<string, ({ charge: string; burst: string; commit: string; end: string } | null)[]> = {
  kai: [null, { charge: `${K}sphere_gather_f1`, burst: 'combat/form1_ignite', commit: `${K}beam_fire_f1*0.5`, end: `${K}beam_end` }, { charge: `${K}form2_charge`, burst: `${K}form2_break`, commit: `${K}form2_commit`, end: `${K}form2_end` }, { charge: `${K}form3_silence`, burst: `${K}form3_omen`, commit: `${K}form3_reveal`, end: `${K}form3_end` }],
  ren: [null, { charge: `${H}ren_ascend_charge`, burst: `${H}ren_ascend_break`, commit: `${H}ren_ascend_commit`, end: `${H}ren_ascend_end` }, { charge: 'syn:ash_reveal_start', burst: 'syn:ash_reveal_break', commit: 'syn:ash_reveal_commit', end: 'syn:ash_end' }],
  sora: [null, { charge: `${H}sora_ascend_charge`, burst: `${H}sora_ascend_break`, commit: `${H}sora_ascend_commit`, end: `${H}sora_ascend_end` }, { charge: 'syn:sera_reveal_start', burst: 'syn:sera_reveal_break', commit: 'syn:sera_reveal_commit', end: 'syn:sera_end' }],
  vex: [null, { charge: 'syn:vx_v_charge', burst: 'syn:vx_od_start', commit: 'syn:vx_portal', end: 'syn:vx_od_end' }, { charge: 'syn:vx_domain', burst: 'syn:vx_od_start2', commit: 'syn:vx_horizon', end: 'syn:vx_od_end' }],
};
export interface FoeVoice { wind: string; strike: string; impact?: string }
export const FOE_SOUND: Record<string, FoeVoice> = {
  claw_rake: { wind: `${E}pursuer_wind`, strike: `${E}slash` }, rending_lunge: { wind: `${E}pursuer_wind`, strike: `${E}lunge` },
  crystal_bolt: { wind: `${E}ranged_charge`, strike: `${E}ranged_shot`, impact: `${E}bolt_hit` }, shard_volley: { wind: `${E}ranged_charge`, strike: `${E}ranged_shot`, impact: `${E}bolt_hit` },
  guard_smash: { wind: `${B}rupture_warn`, strike: `${B}rupture_burst` }, shard_spear: { wind: `${B}sweep_wind`, strike: `${B}sweep_hit` },
  fracture_quake: { wind: `${B}rupture_warn`, strike: `${B}rupture_burst` }, crushing_charge: { wind: `${B}charge_wind`, strike: `${B}charge_hit` },
};
/** shared moments */
export const MOMENT = {
  hitLight: 'combat/hit_light*0.7', hitHeavy: 'combat/hit_heavy*0.8', hitBoss: 'combat/hit_boss*0.75', crit: 'b21/impact_frame*0.8', hurt: 'combat/player_hurt*0.85', block: 'combat/block_deflect*0.8',
  parryPerfect: 'syn:parry_perfect', parryGood: 'syn:parry_guard', dodge: `${K}evasion*0.8`, perfect: 'syn:tx_perfect', good: 'syn:tx_good*0.8', miss: 'syn:tx_hurt*0.5', cue: 'syn:tx_cue', strikePerfect: 'syn:tx_perfect*0.8',
  break: 'b21/shield_shatter', foeDown: `${E}death_small`, bossDown: `${B}warden_death`, bossHurt: `${B}warden_hurt*0.6`, bossRoar: `${B}warden_roar`, bossArrive: `${B}boss_warning`,
  heroDown: 'combat/player_hurt', revive: 'combat/revive', guard: 'syn:tx_guard', charge: 'syn:tx_charge', mark: 'syn:seal_mark*0.7', consume: 'syn:seal_detonate*0.8', win: 'syn:tx_win*0.6', lose: 'syn:tx_lose*0.6', swing: 'syn:tx_swing*0.5', dash: 'syn:tx_dash*0.7',
} as const;
/** every cue anything can ask for (preloading and the coverage test) */
export function allCues(): string[] {
  const out = new Set<string>(Object.values(MOMENT));
  for (const list of Object.values(VOICES)) for (const x of list) Object.values(x).forEach(c => out.add(c));
  for (const o of Object.values(OWN)) Object.values(o).forEach(c => out.add(c!));
  for (const list of Object.values(REVEAL_SOUND)) for (const r of list) if (r) Object.values(r).forEach(c => out.add(c));
  for (const f of Object.values(FOE_SOUND)) { out.add(f.wind); out.add(f.strike); if (f.impact) out.add(f.impact); }
  return [...out];
}
