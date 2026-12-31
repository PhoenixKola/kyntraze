/** Which choreography each hero ability plays, with which real effect textures. Presentation data only: the engine never reads it. A texture key names its file: `b32/x` `b33/x` `b34/x` (webp), `kk/x` `ab/x` `b14/x` `ren/x` `sora/x` `vex/x` (png), and `fox/x` `phx/x` `vg/x` `ko/x` which are four-frame sequences. */
import { PAINTED_HEROES } from '../../characters/painted';

export type Style =
  | 'combo'
  | 'volley'
  | 'gravity'
  | 'beam'
  | 'orb'
  | 'field'
  | 'rain'
  | 'rush'
  | 'leap'
  | 'creature'
  | 'cut'
  | 'self'
  | 'mark'
  | 'ally'
  /* B38's bespoke Kai sequences */
  | 'kai_lance'
  | 'kai_scatter'
  | 'kai_rise'
  | 'kai_crucible';
export interface Choreo {
  style: Style /** clips played in order (combo) or the single cast clip */;
  clips: string[];
  /** main effect: slash, projectile, beam, falling object or creature */ fx?: string /** impact on each target */;
  hit?: string /** ground sigil / ring */;
  ground?: string /** finishing flourish */;
  end?: string;
  tint?: number;
  size?: number /** announce the move's name */;
  call?: boolean;
}
const c = (style: Style, clips: string[], o: Omit<Choreo, 'style' | 'clips'> = {}): Choreo => ({ style, clips, ...o });
const GOLD = 0xffc060,
  SILVER = 0xdfe8ff;

export const CHOREO: Record<string, Choreo> = {
  /* Kai */
  kai_attack0: c('combo', ['BasicPunch'], { fx: 'b14/jab' }),
  kai_q0: c('self', ['Uppercut'], { fx: 'b14/bloom', ground: 'kk/halo' }),
  kai_e0: c('kai_lance', ['Beam']),
  kai_r0: c('orb', ['Sphere'], { fx: 'kk/orb', hit: 'kk/burst', call: true }),
  kai_attack1: c('combo', ['BasicPunch', 'BasicPunch', 'BasicPunch', 'Uppercut'], { fx: 'b14/jab', end: 'kk/slash', tint: 0xffb05a }),
  kai_q1: c('kai_scatter', ['Beam']),
  kai_e1: c('kai_rise', ['Slam']),
  kai_r1: c('kai_crucible', ['Slam'], { call: true }),
  kai_v1: c('rush', ['Lunge', 'Uppercut'], { fx: 'kk/orb', hit: 'kk/burst', call: true }),
  kai_attack2: c('combo', ['BasicPunch', 'Kick', 'BasicPunch', 'Uppercut'], {
    fx: 'b32/ki_claw',
    hit: 'b32/ki_star',
    end: 'b32/kl_strike',
    size: 150,
  }),
  kai_q2: c('combo', ['BasicPunch', 'Kick', 'Uppercut'], {
    fx: 'b32/ki_comet',
    hit: 'ko/comet_burst',
    end: 'b32/ki_crack',
    size: 190,
    call: true,
  }),
  kai_e2: c('creature', ['Lunge'], { fx: 'ko/comet_dragon', hit: 'b32/ki_claw', end: 'b32/ki_crack', size: 420, call: true }),
  kai_r2: c('beam', ['Beam'], { fx: 'b32/ki_comet', hit: 'ko/comet_burst', end: 'b32/ki_ring', size: 190, call: true }),
  kai_v2: c('rush', ['Lunge', 'Uppercut'], { fx: 'ko/comet_orb', hit: 'b32/kl_web', end: 'b32/kl_strike', size: 280, call: true }),
  kai_attack3: c('combo', ['BasicPunch', 'Kick', 'BasicPunch', 'Uppercut'], {
    fx: 'b32/ks_cut',
    hit: 'ko/still_burst',
    end: 'b32/ks_shards',
    size: 140,
    tint: SILVER,
  }),
  kai_q3: c('ally', ['Uppercut'], { fx: 'ko/still_burst', ground: 'b32/ks_sigil', call: true }),
  kai_e3: c('beam', ['Beam'], { fx: 'b32/ks_wisp', hit: 'b32/ks_shards', end: 'b32/ks_reticle', size: 110, call: true }),
  kai_r3: c('combo', ['BasicPunch', 'Kick', 'Uppercut', 'BasicPunch'], {
    fx: 'b32/ks_cut',
    hit: 'b32/ks_shards',
    end: 'ko/still_burst',
    size: 170,
    call: true,
  }),
  kai_v3: c('rush', ['Lunge', 'BasicPunch'], { fx: 'ko/still_orb', hit: 'b32/ks_shards', end: 'ko/still_burst', size: 270, call: true }),
  /* Ren */
  ren_attack0: c('combo', ['BasicPunch'], { fx: 'ren/rs_slash1', hit: 'ren/rs_impact', size: 90 }),
  ren_q0: c('combo', ['BasicPunch'], { fx: 'ren/rs_slash1', hit: 'ren/rs_impact', end: 'ren/rs_finisher', size: 120, call: true }),
  ren_e0: c('combo', ['Dash', 'BasicPunch', 'BasicPunch'], {
    fx: 'ren/rs_rush',
    hit: 'ren/rs_impact',
    end: 'ren/rs_fissure',
    size: 170,
    call: true,
  }),
  ren_r0: c('leap', ['Sphere'], {
    fx: 'ren/rs_meteor',
    hit: 'ren/rs_impact',
    ground: 'ren/rs_fissure',
    end: 'ren/rs_ring',
    size: 260,
    call: true,
  }),
  ren_attack1: c('combo', ['Jab', 'Kick', 'Hook', 'Uppercut'], {
    fx: 'b32/rf_claws',
    hit: 'ren/rs_impact',
    end: 'b32/rf_cross',
    size: 130,
  }),
  ren_q1: c('field', ['Cyclone'], {
    fx: 'fox/cyclone_arc',
    hit: 'b32/rf_cinders',
    ground: 'fox/cyclone_crack',
    end: 'b32/rf_front',
    size: 330,
    call: true,
  }),
  ren_e1: c('combo', ['Rampage', 'Pound'], { fx: 'fox/paw_only', hit: 'b32/rf_crater', end: 'ren/rs_finisher', size: 230, call: true }),
  ren_r1: c('rain', ['Pound'], { fx: 'fox/fist_r', hit: 'b32/rf_crater', ground: 'ren/rs_fissure', size: 230, call: true }),
  ren_v1: c('rush', ['NovaCharge', 'Lunge'], { fx: 'fox/nova_orb', hit: 'fox/nova_core', end: 'b32/rf_front', size: 300, call: true }),
  ren_attack2: c('combo', ['Hook', 'Kick', 'Jab', 'Uppercut'], { fx: 'b33/af_claws', hit: 'b33/af_cinders', size: 140 }),
  ren_q2: c('combo', ['Jab', 'Hook', 'Uppercut'], { fx: 'b33/af_claws', hit: 'b33/af_cinders', end: 'b33/af_bite', size: 200, call: true }),
  ren_e2: c('leap', ['Pound'], {
    fx: 'b33/af_tail',
    hit: 'b33/af_erupt',
    ground: 'b33/af_crater',
    end: 'b33/ef_tails',
    size: 300,
    call: true,
  }),
  ren_r2: c('creature', ['Pound', 'Beam'], {
    fx: 'b33/ef_head',
    hit: 'b33/af_erupt',
    ground: 'b33/af_core',
    end: 'b33/af_front',
    size: 440,
    call: true,
  }),
  ren_v2: c('rush', ['NovaCharge', 'Lunge'], { fx: 'b33/af_core', hit: 'b33/af_claws', end: 'b33/ef_jaw', size: 300, call: true }),
  /* Sora */
  sora_attack0: c('volley', ['BasicPunch'], { fx: 'sora/sm_needle', hit: 'sora/sm_hit', size: 90 }),
  sora_q0: c('volley', ['Beam'], { fx: 'sora/sm_needle', hit: 'sora/sm_hit', size: 100, call: true }),
  sora_e0: c('beam', ['Beam'], { fx: 'sora/sm_needle', hit: 'sora/sm_hit', end: 'sora/sl_vortex', size: 150, call: true }),
  sora_r0: c('orb', ['Sphere'], {
    fx: 'phx/astral_orb',
    hit: 'sora/sm_hit',
    ground: 'sora/sm_ground',
    end: 'sora/sl_vortex',
    size: 200,
    call: true,
  }),
  sora_attack1: c('volley', ['BasicPunch'], { fx: 'phx/feather_blade', hit: 'sora/sm_hit', size: 100 }),
  sora_q1: c('field', ['Beam'], { fx: 'phx/prison_form', hit: 'sora/sm_hit', ground: 'phx/mark_sigil', size: 200, call: true }),
  sora_e1: c('mark', ['Sphere'], { ground: 'phx/mark_sigil', fx: 'b32/sc_star', size: 190, call: true }),
  sora_r1: c('orb', ['Sphere'], {
    fx: 'phx/collapse_vortex',
    hit: 'phx/astral_burst',
    ground: 'sora/sm_ground',
    end: 'phx/collapse_burst',
    size: 300,
    call: true,
  }),
  sora_v1: c('orb', ['Sphere'], { fx: 'phx/astral_orb', hit: 'phx/astral_burst', end: 'phx/collapse_burst', size: 320, call: true }),
  sora_attack2: c('volley', ['BasicPunch'], { fx: 'b34/sf_feather', hit: 'b34/sf_burst', size: 100 }),
  sora_q2: c('volley', ['Beam'], { fx: 'b34/sf_lance', hit: 'b34/sf_burst', size: 150, call: true }),
  sora_e2: c('rain', ['Sphere'], { fx: 'b34/sf_spear', hit: 'b34/sf_burst', ground: 'b34/sf_node', size: 100, call: true }),
  sora_r2: c('creature', ['Beam', 'Sphere'], {
    fx: 'b34/ph_front',
    hit: 'b34/sf_burst',
    ground: 'b34/sf_diagram',
    end: 'b34/sf_nova',
    size: 430,
    call: true,
  }),
  sora_v2: c('orb', ['Sphere'], { fx: 'b34/sf_star', hit: 'b34/sf_burst', end: 'b34/ph_front', size: 340, call: true }),
  /* Astra */
  astra_attack0: c('combo', ['Strike'], { fx: 'ax/orbit_blade', hit: 'ax/impact', size: 110 }),
  astra_q0: c('gravity', ['CastQ'], { fx: 'ax/well_core', hit: 'ax/crush_ring', ground: 'ax/well_ring', size: 150, call: true }),
  astra_e0: c('self', ['CastE'], { fx: 'ax/orbit_blade', ground: 'ax/halo', size: 150, call: true }),
  astra_r0: c('field', ['CastR'], { fx: 'ax/well_core', hit: 'ax/impact', ground: 'ax/well_ring', size: 170, call: true }),
  astra_attack1: c('combo', ['Strike', 'Strike'], { fx: 'ax/orbit_blade', hit: 'ax/impact', end: 'ax/x_swirl', size: 130, tint: 0x9fe0d8 }),
  astra_q1: c('gravity', ['CastQ'], { fx: 'ax/well_core', hit: 'ax/crush_ring', ground: 'ax/x_shockwave', size: 190, call: true }),
  astra_e1: c('self', ['CastE'], { fx: 'ax/x_halo_burst', ground: 'ax/halo', size: 190, call: true }),
  astra_r1: c('field', ['CastR'], { fx: 'ax/x_swirl', hit: 'ax/x_shards', ground: 'ax/well_ring', size: 200, call: true }),
  astra_v1: c('orb', ['Ult'], { fx: 'ax/well_core', hit: 'ax/crush_ring', end: 'ax/x_rays', size: 260, call: true }),
  astra_attack2: c('combo', ['Strike', 'Strike', 'Strike'], {
    fx: 'ax/shard',
    hit: 'ax/impact',
    end: 'ax/x_shards',
    size: 140,
    tint: 0xffc94a,
  }),
  astra_q2: c('gravity', ['CastQ'], { fx: 'ax/well_core', hit: 'ax/crush_ring', ground: 'ax/x_shockwave', size: 220, call: true }),
  astra_e2: c('self', ['CastE'], { fx: 'ax/x_pillar', ground: 'ax/halo', size: 220, call: true }),
  astra_r2: c('field', ['CastR'], {
    fx: 'ax/x_swirl',
    hit: 'ax/x_shards',
    ground: 'ax/x_shockwave',
    end: 'ax/x_halo_burst',
    size: 240,
    call: true,
  }),
  astra_v2: c('orb', ['Ult'], { fx: 'ax/well_core', hit: 'ax/x_halo_burst', end: 'ax/x_rays', size: 300, call: true }),
  /* Vex */
  vex_attack0: c('combo', ['BasicPunch'], { fx: 'vex/rs_slash1', hit: 'vex/rs_impact', size: 120 }),
  vex_q0: c('self', ['Guard'], { fx: 'vg/r_mirror', ground: 'vex/rs_ring', size: 150, call: true }),
  vex_e0: c('rush', ['Dash', 'Riposte'], { fx: 'vg/r_portal', hit: 'vex/rs_finisher', size: 170, call: true }),
  vex_r0: c('field', ['Sphere'], { fx: 'b32/vv_seal', hit: 'vex/rs_impact', ground: 'vg/r_seal', size: 170, call: true }),
  vex_attack1: c('combo', ['Strike1', 'Strike2', 'Strike3', 'Strike4'], {
    fx: 'vg/r_slash',
    hit: 'vex/rs_impact',
    end: 'b32/vv_crescent',
    size: 170,
  }),
  vex_q1: c('self', ['CastQ'], { fx: 'vg/r_mirror', ground: 'b32/vv_ripple', size: 190, call: true }),
  vex_e1: c('rush', ['CastE', 'Strike3'], { fx: 'vg/r_portal', hit: 'vg/r_fangcut', end: 'b32/vv_crescent', size: 230, call: true }),
  vex_r1: c('field', ['CastR'], { fx: 'vg/r_pillar', hit: 'vg/r_impact', ground: 'vg/r_seal', end: 'vg/r_crack', size: 190, call: true }),
  vex_v1: c('rush', ['VCharge', 'VRelease'], { fx: 'vg/r_fang', hit: 'vg/r_fangcut', end: 'b32/vv_flash', size: 300, call: true }),
  vex_attack2: c('cut', ['Strike1'], { fx: 'vg/v_cut', hit: 'b32/vv_flash', size: 150 }),
  vex_q2: c('self', ['CastQ'], { fx: 'vg/v_clone', ground: 'b32/vv_ripple', size: 190, call: true }),
  vex_e2: c('cut', ['CastE'], { fx: 'b32/vv_tear', hit: 'vg/v_cut', end: 'b32/vv_flash', size: 300, call: true }),
  vex_r2: c('field', ['CastR'], { fx: 'vg/v_cut', hit: 'b32/vv_flash', ground: 'vg/v_ring', end: 'b32/vv_ripple', size: 220, call: true }),
  vex_v2: c('orb', ['VCharge', 'VRelease'], { fx: 'vg/v_core', hit: 'vg/v_implode', end: 'vg/v_erupt', size: 320, call: true }),
};
/** Transformation reveal per hero and form, and the glow its copies and bursts use. */
const HIT: Record<string, string> = {};
/** the impact sheet a hero's blows land with */
export const hitKey = (hero: string) => HIT[hero] ?? `tf/hit_${hero}`;
/** a registered recruit's battle presentation: one staging per ability id, and the impact sheet its blows land with */
export function registerTacticsView(hero: string, v: { choreo: Record<string, Choreo>; hit: string }) {
  for (const id of Object.keys(v.choreo)) {
    if (!id.startsWith(`${hero}_`)) throw new Error(`Tactics view "${hero}": ability "${id}" belongs to another hero`);
    if (Object.hasOwn(CHOREO, id)) throw new Error(`Tactics view "${hero}": "${id}" is already staged`);
  }
  Object.assign(CHOREO, v.choreo);
  HIT[hero] = v.hit;
}
/** a recruit without its own reveal table glows with the neutral base halo */
export const revealOf = (hero: string, form: number) => REVEAL[hero]?.[form] ?? REVEAL.kai[0];
export const REVEAL: Record<string, { burst: string; ground: string; tint: number }[]> = {
  kai: [
    { burst: 'kk/halo', ground: 'kk/halo', tint: 0xffffff },
    { burst: 'kk/erupt', ground: 'kk/sigil', tint: 0xffb35a },
    { burst: 'b32/ki_star', ground: 'b32/ki_ring', tint: GOLD },
    { burst: 'ko/still_burst', ground: 'b32/ks_sigil', tint: SILVER },
  ],
  ren: [
    { burst: 'ren/rs_ring', ground: 'ren/rs_ring', tint: 0xffffff },
    { burst: 'fox/activation', ground: 'ren/rs_fissure', tint: 0xff6a4a },
    { burst: 'b33/ef_head', ground: 'b33/af_crater', tint: 0xff9a50 },
  ],
  sora: [
    { burst: 'sora/sm_ring', ground: 'sora/sm_ring', tint: 0xffffff },
    { burst: 'phx/activation', ground: 'sora/sm_ground', tint: 0x6ac8ff },
    { burst: 'b34/ph_front', ground: 'b34/sf_nova', tint: 0xffd0f0 },
  ],
  vex: [
    { burst: 'vex/rs_ring', ground: 'vex/rs_ring', tint: 0xffffff },
    { burst: 'vg/g1_activation', ground: 'vg/r_ground', tint: 0xb480ff },
    { burst: 'vg/v_reveal_flash', ground: 'vg/v_ground', tint: SILVER },
  ],
  astra: [
    { burst: 'ax/halo', ground: 'ax/halo', tint: 0xffffff },
    { burst: 'ax/x_swirl', ground: 'ax/x_shockwave', tint: 0x7fe0d6 },
    { burst: 'ax/x_halo_burst', ground: 'ax/crush_ring', tint: 0xffc94a },
  ],
};
/** What a delayed blow, a spent mark and a repeated strike look like. */
export const EXTRA_FX: Record<string, { fx: string; size: number; fall?: boolean }> = {
  oath: { fx: 'vg/r_impact', size: 220 },
  spearfall: { fx: 'phx/spear_impact', size: 200, fall: true },
  prison: { fx: 'phx/prison_shatter', size: 210 },
  brand: { fx: 'b33/af_erupt', size: 200 },
  trace: { fx: 'b34/sf_burst', size: 180 },
  domain: { fx: 'vg/v_cut', size: 150 },
  execute: { fx: 'b32/ki_crack', size: 220 },
};
export const SPEAR_FALL = 'phx/spear';
/** A mark or a lingering status drawn on its owner while it lasts. */
export const STATUS_FX: Record<string, { fx: string; size: number; at: 'head' | 'body' | 'ground' | 'copy' | 'dome' }> = {
  brand: { fx: 'b33/af_brand', size: 46, at: 'head' },
  trace: { fx: 'b34/sf_trace', size: 42, at: 'head' },
  oath: { fx: 'b32/vv_seal', size: 46, at: 'head' },
  prison: { fx: 'phx/prison_form', size: 170, at: 'body' },
  spearfall: { fx: 'phx/mark_sigil', size: 170, at: 'ground' },
  prism: { fx: 'b34/sf_node', size: 150, at: 'ground' },
  halo: { fx: 'vg/r_mirror', size: 70, at: 'body' },
  mirror: { fx: 'vg/r_mirror', size: 100, at: 'body' },
  domain: { fx: 'vg/v_ring', size: 280, at: 'ground' },
  shift: { fx: '', size: 0, at: 'copy' },
  echo: { fx: '', size: 0, at: 'copy' },
  decoy: { fx: '', size: 0, at: 'copy' },
  legion: { fx: '', size: 0, at: 'copy' },
  buried: { fx: 'tf/fx_mound', size: 190, at: 'ground' },
  null_dome: { fx: 'tf/fx_dome', size: 230, at: 'dome' },
  rose_ward: { fx: 'bf/aura-ring', size: 120, at: 'ground' },
  chained: { fx: 'tf/fx_chain_bind', size: 120, at: 'body' },
  scorched: { fx: 'tf/fx_embers', size: 110, at: 'ground' },
};

const PAINTED_TX = new Set(['chain_link', 'chain_hook', 'chain_bind', 'mound', 'dome', 'embers'].map(n => `tf/fx_${n}`));
/** Painted effects with their own dark tones: drawn opaque, as Rush draws them. Everything else glows (additive). */
export const isPainted = (key: string) =>
  key.startsWith('b33/') || key.startsWith('bf/') || PAINTED_TX.has(key) || key === 'b32/vv_tear' || key === 'b34/ph_front';
export const isSequence = (key: string) => /^(fox|phx|vg|ko|ecl)\//.test(key);
const DIRS: Record<string, [string, string]> = {
  ax: ['art/fx/astra', 'png'],
  b32: ['art/b32', 'webp'],
  b33: ['art/b33', 'webp'],
  b34: ['art/b34', 'webp'],
  kk: ['art/kaikit', 'png'],
  ab: ['art/fx/kai-abilities', 'png'],
  b14: ['art/fx/b14', 'png'],
  ren: ['art/fx/ren', 'png'],
  sora: ['art/fx/sora', 'png'],
  vex: ['art/fx/vex', 'png'],
  fox: ['art/fx/ren-fox', 'png'],
  ecl: ['art/fx/ren-eclipse', 'png'],
  phx: ['art/fx/sora-phoenix', 'png'],
  vg: ['art/fx/vex-guardian', 'png'],
  ko: ['art/fx/kai-o', 'png'],
  tf: ['art/tactics/fx', 'webp'],
  bf: ['art/bosses/fx', 'png'],
};
/** B40 generated effect art: cue rings, clashes, barriers, per-hero impacts. Loaded in every battle. */
export const TX_FX = ['cue_ring', 'cue_target', 'parry', 'barrier', 'perfect', 'warn', 'shock', 'column', 'streak', 'speed']
  .map(n => `tf/fx_${n}`)
  .concat(
    ['tf/fx_dust', 'tf/fx_ult_sigil', 'tf/fx_link', ...PAINTED_TX],
    PAINTED_HEROES.map(h => `tf/hit_${h}`),
  );
/** textures foe attacks draw, whoever is in the party */
const FOE_FX_KEYS = [
  'b32/ki_claw',
  'b14/jab',
  ...[
    'orb-bolt',
    'prism-bolt',
    'prism-hit',
    'rupture-burst',
    'rupture-crater',
    'shock-ring',
    'aura-ring',
    'blink-flash',
    'blink-sigil',
    'boss-burst',
    'shield-block',
    'warning-glyph',
    'cone-strike',
  ].map(n => `bf/${n}`),
];
/** beast mantles worn during Overdrive, per hero and form: [texture, offset x, offset y, width] from the feet */
export const MANTLE: Record<string, ([string, number, number, number, boolean?][] | null)[]> = {
  kai: [
    null,
    [
      ['ko/flare_dragon', -34, -150, 330],
      ['ko/flare_head', 18, -228, 150],
    ],
    [
      ['ko/comet_dragon', -34, -150, 350],
      ['ko/comet_head', 18, -232, 160],
    ],
    [
      ['ko/still_dragon', -34, -150, 340],
      ['ko/still_head', 18, -228, 150],
    ],
  ],
  ren: [
    null,
    [
      ['fox/tails_flare', -52, -118, 330],
      ['fox/head_front', 8, -214, 150],
    ],
    [
      ['ecl/flare', 8, -118, 330],
      ['ecl/head', 8, -214, 130],
    ],
  ],
  sora: [
    null,
    [
      ['phx/wing_side', -46, -142, 320],
      ['phx/head_side', 22, -224, 130],
    ],
    [
      ['b34/ph_wingback', -50, -150, 320],
      ['b34/ph_head', 20, -226, 140],
    ],
  ],
  vex: [
    null,
    [
      ['vg/g1_back', -30, -140, 290],
      ['vg/g1_head', 6, -222, 140],
      ['vg/g1_arm', -78, -104, 150],
    ],
    [
      ['vg/g2_back', -34, -150, 180],
      ['vg/g2_head', 6, -206, 100],
      ['vg/g2_arm', -80, -104, 150],
    ],
  ],
  astra: [
    null,
    null,
    [
      ['ax/od_back_2', -34, -150, 330],
      ['ax/od_front_2', 14, -176, 210],
    ],
  ],
};
/** extra textures each hero's finishers and reveals draw */
export const STAGE_FX: Record<string, string[]> = {
  kai: [
    'kk/orb',
    'kk/burst',
    'kk/halo',
    'kk/glyph',
    'kk/pillar',
    'kk/erupt',
    'kk/sigil',
    'kk/slash',
    'kk/tpring',
    'b14/bloom',
    'b14/comet_streak',
    'ko/comet_dragon',
    'ko/comet_burst',
    'ko/comet_orb',
    'ko/still_orb',
    'ko/still_burst',
    'ko/flare_dragon',
    'ko/flare_head',
    'ko/flare_orb',
    'ko/flare_burst',
    'ko/still_dragon',
    'ko/still_head',
    'b32/ki_ring',
    'b32/ki_star',
    'b32/ki_crack',
    'b32/ki_comet',
    'b32/ks_cut',
    'b32/ks_shards',
    'b32/ks_sigil',
    'b32/kl_strike',
    'b32/kl_web',
    'b32/kl_fork',
    'ko/comet_head',
  ],
  ren: [
    'ren/rs_meteor',
    'ren/rs_fissure',
    'ren/rs_ring',
    'ren/rs_impact',
    'fox/nova_orb',
    'fox/nova_core',
    'fox/paw_only',
    'fox/activation',
    'b32/rf_crater',
    'b32/rf_front',
    'b33/ef_head',
    'b33/ef_jaw',
    'b33/af_core',
    'b33/af_erupt',
    'b33/af_crater',
    'b33/af_cinders',
    'b33/ef_tails',
    'b33/ef_paw',
    'b33/af_claws',
    'fox/tails_flare',
    'fox/fist_l',
    'fox/fist_r',
    'fox/head_front',
    'b32/rf_crater',
    'ren/rs_fissure',
  ],
  sora: [
    'sora/sm_needle',
    'sora/sm_ring',
    'sora/sm_ground',
    'sora/sm_hit',
    'sora/sl_vortex',
    'phx/astral_orb',
    'phx/astral_burst',
    'phx/collapse_burst',
    'phx/prison_form',
    'phx/prison_shatter',
    'phx/activation',
    'phx/mark_sigil',
    'b32/sc_star',
    'b34/ph_front',
    'b34/sf_feather',
    'b34/sf_diagram',
    'b34/sf_nova',
    'b34/sf_node',
    'b34/sf_star',
    'b34/sf_burst',
    'phx/collapse_vortex',
    'b34/ph_wingback',
    'b34/ph_tail',
    'b34/ph_wingup',
    'b34/ph_head',
    'phx/head_side',
    'b34/sf_burst',
  ],
  astra: [
    'ax/halo',
    'ax/x_swirl',
    'ax/x_shockwave',
    'ax/x_halo_burst',
    'ax/crush_ring',
    'ax/impact',
    'ax/orbit_blade',
    'ax/shard',
    'ax/well_core',
    'ax/well_ring',
    'ax/x_shards',
    'ax/x_pillar',
    'ax/x_rays',
    'ax/od_back_2',
    'ax/od_front_2',
  ],
  vex: [
    'vex/rs_ring',
    'vex/rs_impact',
    'vg/r_portal',
    'vg/r_fang',
    'vg/r_fangcut',
    'vg/r_slash',
    'vg/r_seal',
    'vg/r_ground',
    'vg/g1_activation',
    'vg/v_core',
    'vg/v_implode',
    'vg/v_erupt',
    'vg/v_ground',
    'vg/v_reveal_flash',
    'vg/v_cut',
    'b32/vv_seal',
    'b32/vv_tear',
    'b32/vv_flash',
    'b32/vv_crescent',
    'vg/r_pillar',
    'vg/r_crack',
    'vg/r_impact',
    'vg/v_ring',
    'vg/v_blade',
  ],
};
/** [texture key, asset path] for every file behind one effect key. */
export function fxFiles(key: string): [string, string][] {
  if (key.startsWith('p3/')) {
    const [folder, name] = key.slice(3).split('.');
    return [[key, `art/fx/p03/${folder}/${name}.png`]];
  }
  const [dir, name] = key.split('/'),
    d = DIRS[dir];
  if (!d) return [];
  return isSequence(key)
    ? [0, 1, 2, 3].map(i => [`${key}#${i}`, `${d[0]}/${name}${i}.${d[1]}`] as [string, string])
    : [[key, `${d[0]}/${name}.${d[1]}`]];
}
/** Every effect key a party can need: its own kits and reveals, plus the shared ones. */
export function fxKeysFor(heroes: string[], abilityIds: string[]): string[] {
  const out = new Set<string>([
    'b14/jab',
    'b14/slash',
    'b14/shatter',
    'b14/bloom',
    'b14/comet_streak',
    'b14/lash_a',
    'b14/sigil_f2',
    'ab/flash',
    'ab/dome',
    'ab/ring',
    'ab/impact',
    'ab/orb',
    SPEAR_FALL,
  ]);
  for (const k of ['burst', 'comet', 'erupt', 'glyph', 'halo', 'orb', 'pillar', 'sbeam', 'sigil', 'slash', 'tpring']) out.add(`kk/${k}`);
  for (const k of [...TX_FX, ...FOE_FX_KEYS]) out.add(k);
  for (const h of heroes) out.add(hitKey(h));
  for (const h of heroes) for (const f of MANTLE[h] ?? []) for (const [k] of f ?? []) out.add(k);
  for (const h of heroes) for (const k of STAGE_FX[h] ?? []) out.add(k);
  for (const id of abilityIds) {
    const ch = CHOREO[id];
    if (ch) for (const k of [ch.fx, ch.hit, ch.ground, ch.end]) if (k) out.add(k);
  }
  for (const h of heroes)
    for (const r of REVEAL[h] ?? []) {
      out.add(r.burst);
      out.add(r.ground);
    }
  for (const e of Object.values(EXTRA_FX)) out.add(e.fx);
  for (const s of Object.values(STATUS_FX)) if (s.fx) out.add(s.fx);
  return [...out];
}
