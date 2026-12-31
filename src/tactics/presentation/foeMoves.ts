/** Foe choreography on their real state frames: still at rest, a held wind-up that tells what is coming, the walk cycle only while travelling, a strike frame on contact and a walk home. Every foe move names a staging here. */
import { ABILITIES, ENEMIES } from '../content';
import type { BattleScene } from './BattleScene';
import { FOE_SOUND, MOMENT } from './sound';
import type { Ctx, Pt } from './moves';
import type { EnemyView } from './views';

export type FoeStyle =
  | 'claw'
  | 'lunge'
  | 'dive'
  | 'charge'
  | 'smash'
  | 'spear'
  | 'bolt'
  | 'volley'
  | 'beam'
  | 'cone'
  | 'quake'
  | 'rain'
  | 'nova'
  | 'self'
  | 'buff'
  | 'summon'
  | 'hook'
  | 'dig'
  | 'erupt'
  | 'mortar';
type Look = 'pink' | 'violet' | 'gold' | 'teal' | 'ice' | 'amber' | 'ember' | 'rust';
export interface FoeMove {
  style: FoeStyle;
  look: Look /** a boss sheet's second or third pose */;
  pose?: 2 | 3;
}
const m = (style: FoeStyle, look: Look, pose?: 2 | 3): FoeMove => ({ style, look, pose });
export const FOE_MOVE: Record<string, FoeMove> = {
  claw_rake: m('claw', 'pink'),
  rending_lunge: m('lunge', 'pink'),
  crystal_bolt: m('bolt', 'pink'),
  shard_volley: m('volley', 'pink'),
  twin_cuts: m('claw', 'violet'),
  stalker_coil: m('self', 'violet'),
  stalker_dash: m('charge', 'violet'),
  breaker_fist: m('smash', 'pink'),
  breaker_raise: m('self', 'pink'),
  breaker_slam: m('quake', 'pink'),
  aegis_raise: m('self', 'pink'),
  aegis_bash: m('claw', 'pink'),
  aegis_ram: m('charge', 'pink'),
  cantor_rally: m('buff', 'pink'),
  cantor_fan: m('volley', 'pink'),
  lance_thrust: m('spear', 'gold'),
  lance_lock: m('self', 'gold'),
  lance_dive: m('dive', 'gold'),
  scribe_quill: m('bolt', 'gold'),
  scribe_inscribe: m('summon', 'gold'),
  sigil_pulse: m('nova', 'gold'),
  bulwark_bastion: m('buff', 'gold'),
  bulwark_shove: m('charge', 'gold'),
  mimic_swipe: m('claw', 'teal'),
  mimic_echo: m('bolt', 'teal'),
  harrier_peck: m('claw', 'violet'),
  harrier_blink: m('self', 'violet'),
  harrier_strike: m('dive', 'violet'),
  husk_well: m('quake', 'violet'),
  husk_crush: m('smash', 'violet'),
  guard_smash: m('smash', 'pink'),
  shard_spear: m('spear', 'pink', 2),
  fracture_quake: m('quake', 'pink'),
  crushing_charge: m('charge', 'pink', 3),
  seraph_volley: m('volley', 'violet'),
  seraph_vanish: m('self', 'violet', 3),
  seraph_descend: m('dive', 'violet', 3),
  seraph_ring: m('nova', 'violet', 2),
  seraph_spiral: m('nova', 'violet', 2),
  crystal_sweep: m('rain', 'gold', 3),
  pillar_fall: m('rain', 'gold', 2),
  crownless_slam: m('smash', 'gold', 2),
  fragment_throw: m('volley', 'gold'),
  core_burst: m('nova', 'gold', 3),
  mirror_cone: m('beam', 'teal'),
  delayed_line: m('beam', 'teal'),
  regent_split: m('summon', 'violet', 3),
  fold_collapse: m('rain', 'violet', 2),
  echo_barrage: m('rain', 'teal', 2),
  decoy_shard: m('bolt', 'violet'),
  oath_combo: m('claw', 'violet'),
  oath_wave: m('nova', 'violet', 3),
  oath_stance: m('self', 'violet', 2),
  oath_feint: m('self', 'violet'),
  oath_step: m('self', 'violet'),
  oath_answer: m('lunge', 'violet', 2),
  mirror_aspect: m('self', 'ice', 3),
  prism_beam: m('beam', 'ice'),
  prism_volley: m('volley', 'ice'),
  mirror_nova: m('nova', 'ice', 3),
  shatter_slam: m('smash', 'ice', 2),
  time_wells: m('quake', 'amber', 2),
  time_ring: m('nova', 'amber'),
  echo_slash: m('claw', 'amber'),
  overload_charge: m('self', 'amber', 3),
  overload_burst: m('nova', 'amber', 3),
  silent_note: m('bolt', 'violet'),
  harmony: m('buff', 'violet', 3),
  dirge: m('rain', 'violet', 2),
  voice_line: m('beam', 'ice'),
  voice_cone: m('cone', 'ice'),
  voice_ring: m('nova', 'ice'),
  void_sweep: m('rain', 'violet', 2),
  void_volley: m('volley', 'violet'),
  void_lanes: m('quake', 'violet', 2),
  void_beams: m('beam', 'violet'),
  collapse_charge: m('self', 'violet', 3),
  collapse_pulse: m('nova', 'violet', 3),
  anchor_beam: m('beam', 'ice'),
  limb_slam: m('smash', 'violet'),
  head_beam: m('beam', 'ice'),
  mortar_spit: m('mortar', 'ember'),
  mortar_load: m('self', 'ember'),
  mortar_barrage: m('mortar', 'ember'),
  chain_hook: m('hook', 'rust'),
  chain_swing: m('claw', 'rust'),
  chain_drag: m('hook', 'rust'),
  brood_bite: m('lunge', 'pink'),
  brood_spray: m('volley', 'pink'),
  shardling_pounce: m('lunge', 'pink'),
  shardling_spit: m('bolt', 'pink'),
  burrow_claw: m('claw', 'teal'),
  burrow_dive: m('dig', 'teal'),
  burrow_erupt: m('erupt', 'teal'),
  mender_pulse: m('bolt', 'pink'),
  mender_thread: m('buff', 'pink'),
  mender_ward: m('buff', 'pink'),
  herald_dome: m('buff', 'violet'),
  herald_toll: m('nova', 'violet'),
  herald_verdict: m('beam', 'violet'),
};
interface Skin {
  color: number;
  bolt: string;
  boltTint?: number;
  hit: string;
  hitTint?: number;
}
const LOOK: Record<Look, Skin> = {
  pink: { color: 0xff5a7a, bolt: 'bf/orb-bolt', hit: 'bf/prism-hit' },
  violet: { color: 0xb070ff, bolt: 'bf/prism-bolt', hit: 'bf/prism-hit' },
  gold: { color: 0xffd27a, bolt: 'tf/fx_perfect', hit: 'tf/fx_perfect', hitTint: 0xffd27a },
  teal: { color: 0x5ff0dc, bolt: 'tf/fx_perfect', boltTint: 0x5ff0dc, hit: 'tf/hit_sora', hitTint: 0x70ffe0 },
  ice: { color: 0xa8e8ff, bolt: 'tf/fx_perfect', boltTint: 0xa8e8ff, hit: 'tf/hit_sora' },
  ember: { color: 0xff7a30, bolt: 'tf/fx_perfect', boltTint: 0xff8a3a, hit: 'tf/hit_kai' },
  rust: { color: 0xff4a3a, bolt: 'bf/orb-bolt', hit: 'bf/prism-hit' },
  amber: { color: 0xffb040, bolt: 'tf/fx_perfect', boltTint: 0xffb040, hit: 'tf/hit_kai' },
};
const shock = (sc: BattleScene, x: number, y: number, w: number, tint: number, ms = 480) => {
  void sc.fx.pulse('tf/fx_shock', x, y + 4, { w0: w * 0.15, w1: w, ms, a: 0.95, tint, depth: 6, flat: 0.28, ease: 'Cubic.easeOut' });
};
const dust = (sc: BattleScene, x: number, y: number, w: number) => {
  void sc.fx.pulse('tf/fx_dust', x, y + 12, { w0: w * 0.45, w1: w, ms: 520, a: 0.75, oy: 0.92, depth: 36 });
};
const burst = (sc: BattleScene, k: Skin, p: Pt, w: number) => {
  void sc.fx.pulse(k.hit, p.x, p.y, { w0: w * 0.4, w1: w, ms: 280, tint: k.hitTint });
};
/** How a body travels. Heavy bodies take longer and shake the floor at each footfall; agile ones snap across and leave an afterimage; floaters glide on a shallow arc. Presentation only: the engine has already settled the action. */
export type Gait = 'heavy' | 'agile' | 'float' | 'stride';
const GAIT: Record<string, Gait> = {
  bruiser: 'heavy',
  aegis: 'heavy',
  citadel_bulwark: 'heavy',
  singularity_husk: 'heavy',
  warden: 'heavy',
  castellan: 'heavy',
  chronophage: 'heavy',
  sov_anchor: 'heavy',
  cinder_mortar: 'heavy',
  chain_warden: 'heavy',
  shard_brood: 'heavy',
  shardling: 'agile',
  rift_burrower: 'agile',
  pursuer: 'agile',
  flanker: 'agile',
  phase_harrier: 'agile',
  rift_mimic: 'agile',
  sky_lancer: 'agile',
  oathkeeper: 'agile',
};
export const gaitOf = (art: string, hover: boolean): Gait => GAIT[art] ?? (hover ? 'float' : 'stride');
const PACE: Record<Gait, number> = { heavy: 1.3, agile: 0.72, float: 1.1, stride: 1 };
const move = (sc: BattleScene, v: EnemyView, x: number, y: number, ms: number, ease = 'Sine.easeInOut') => {
  const g = gaitOf(v.art, v.cfg.hover),
    far = Math.hypot(x - v.spr.x, y - v.spr.y) > 80,
    t = far ? ms * PACE[g] : ms,
    x0 = v.spr.x,
    y0 = v.spr.y;
  if (far && !sc.reducedEffects) {
    if (g === 'heavy')
      for (let k = 1; k * 230 < t; k++)
        sc.time.delayedCall(sc.T(k * 230), () => {
          if (v.ko) return;
          dust(sc, v.spr.x + 20, v.spr.y, v.cfg.w * 1.6);
          sc.screen.shake(90, v.boss ? 0.004 : 0.0025);
        });
    if (g === 'agile')
      for (const k of [0.25, 0.55])
        sc.time.delayedCall(sc.T(t * k), () => {
          if (!v.ko) sc.fx.foeGhost(v, 0x9fb0ff, 220);
        });
    if (g === 'float')
      return Promise.all([
        sc.fx.each({ t: 0 }, { t: 1 }, t, ease, f => {
          v.spr.setPosition(x0 + (x - x0) * f, y0 + (y - y0) * f - Math.sin(f * Math.PI) * 34);
          v.spr.angle = Math.sin(f * Math.PI) * (x < x0 ? -4 : 4);
        }),
        sc.tw(v.shadow, { x }, t, ease),
      ]).then(() => {
        v.spr.angle = 0;
      });
  }
  return Promise.all([sc.tw(v.spr, { x, y, angle: 0 }, t, ease), sc.tw(v.shadow, { x }, t, ease)]).then(() => undefined);
};
/** where a foe action is aimed: its hero, or the middle of the party */
function aim(sc: BattleScene, targets: string[]): Pt {
  const hs = targets.map(id => sc.heroes.get(id)).filter(h => !!h),
    list = hs.length ? hs : [...sc.heroes.values()];
  return { x: list.reduce((s, h) => s + h!.bx, 0) / list.length, y: list.reduce((s, h) => s + h!.by, 0) / list.length };
}
/** where a foe's shot leaves it */
const mouth = (v: EnemyView): Pt => ({ x: v.center.x - v.cfg.w * 0.4, y: v.center.y - 6 });

export async function foeWindup(sc: BattleScene, c: Ctx) {
  const v = sc.foe(c.actor),
    mv = FOE_MOVE[c.ab.id] ?? m('claw', 'pink'),
    k = LOOK[mv.look],
    hero = aim(sc, c.targets),
    snd = FOE_SOUND[c.ab.id],
    own = mv.style === 'self' || mv.style === 'dig' || mv.style === 'buff' || mv.style === 'summon';
  if (snd) sc.say(snd.wind);
  void sc.screen.focus(
    own ? (v.x + 640) / 2 : (v.x + hero.x) / 2,
    own ? v.y - 90 : (v.y + hero.y) / 2 - 30,
    own ? 1.08 : c.targets.length > 1 ? 1.02 : 1.06,
    300,
  );
  sc.screen.banner(ABILITIES[c.ab.id].name.toUpperCase(), `#${k.color.toString(16).padStart(6, '0')}`, '', 32, 104);
  v.windup(mv.pose);
  const head = { x: v.center.x, y: v.y - v.cfg.hpTop * 0.8 },
    from = mouth(v);
  if (mv.style === 'claw' || mv.style === 'spear') {
    void sc.fx.pulse('tf/fx_perfect', head.x, head.y, { w0: 40, w1: 120, ms: 420, tint: k.color });
    await move(sc, v, v.bx + 22, v.by, 300);
  } else if (mv.style === 'lunge' || mv.style === 'charge') {
    shock(sc, v.x, v.y, 260, k.color);
    dust(sc, v.x + 50, v.y, 220);
    await move(sc, v, v.bx + 40, v.by, 420);
  } else if (mv.style === 'dive') {
    sc.fx.motes(head, k.color, 16, 'in', 400);
    await move(sc, v, v.bx - 20, v.by - 110, 420);
  } else if (mv.style === 'smash') {
    sc.fx.motes(head, k.color, 22, 'in', 480);
    shock(sc, v.x - 30, v.y, 380, k.color, 620);
    await move(sc, v, v.bx + 8, v.by - 20, 460);
  } else if (mv.style === 'erupt') {
    // the ground travels: the mound runs under its prey while the body stays hidden
    const to = { x: hero.x + 8, y: hero.y + 6 };
    void sc.fx.pulse('tf/fx_warn', to.x, to.y, { w0: 200, w1: 90, ms: 720, a: 0.95, tint: k.color, depth: 4, flat: 0.28 });
    for (let i = 0; i < 5; i++)
      sc.time.delayedCall(sc.T(i * 110), () => {
        const f = (i + 1) / 5;
        dust(sc, v.bx + (to.x - v.bx) * f, v.by + (to.y - v.by) * f, 150);
      });
    sc.screen.shake(600, 0.003);
    await move(sc, v, to.x + 6, to.y, 560, 'Quad.easeIn');
  } else if (mv.style === 'quake' || mv.style === 'rain' || mv.style === 'nova' || (mv.style === 'mortar' && c.targets.length > 1)) {
    sc.fx.motes(v.center, k.color, 28, 'in', 520);
    for (const id of c.targets) {
      const h = sc.heroes.get(id);
      if (h) void sc.fx.pulse('tf/fx_warn', h.x, h.y + 6, { w0: 120, w1: 220, ms: 640, a: 0.85, tint: k.color, depth: 4, flat: 0.28 });
    }
    void sc.fx.pulse('tf/fx_shock', v.center.x, v.center.y, { w0: 420, w1: 80, ms: 520, a: 0.7, tint: k.color });
    await move(sc, v, v.bx, v.by - 24, 520);
  } else if (own) {
    shock(sc, v.x, v.y, 300, k.color, 560);
    void sc.fx.pulse('tf/fx_cue_ring', v.center.x, v.center.y, { w0: v.cfg.w * 2.6, w1: v.cfg.w * 0.9, ms: 460, a: 0.8, tint: k.color });
    await move(sc, v, v.bx, v.by - 10, 380);
  } else {
    sc.fx.motes(from, k.color, 18, 'in', 420);
    void sc.fx.pulse(k.bolt, from.x, from.y, { w0: 20, w1: 96, ms: 440, a: 0.95, tint: k.boltTint });
    await move(sc, v, v.bx + 12, v.by - 12, 400);
  }
}

/** a move on the foe's own side: the pose, then what it raises */
export async function foeSupport(sc: BattleScene, c: Ctx) {
  const v = sc.foe(c.actor),
    mv = FOE_MOVE[c.ab.id] ?? m('self', 'pink'),
    k = LOOK[mv.look],
    snd = FOE_SOUND[c.ab.id];
  v.strike(mv.pose);
  if (snd) sc.say(snd.strike);
  if (mv.style === 'buff') {
    for (const id of c.targets) {
      const t = sc.foes.get(id);
      if (!t || t.ko || id === c.actor) continue;
      sc.fx.streak(v.center, t.center, { w: 40, tint: k.color, ms: 420 });
      void sc.fx.pulse('bf/aura-ring', t.center.x, t.center.y, { w0: 60, w1: t.cfg.w * 2, ms: 460, a: 0.9 });
    }
    shock(sc, v.x, v.y, 520, k.color, 620);
  } else if (mv.style === 'dig') {
    for (let i = 0; i < 3; i++) sc.time.delayedCall(sc.T(i * 130), () => dust(sc, v.x + (i - 1) * 46, v.y, 260));
    sc.screen.shake(380, 0.004);
    v.sink(true, sc.T(420));
  } else if (mv.style === 'summon') {
    shock(sc, v.x, v.y, 420, k.color, 620);
    void sc.fx.pulse('bf/blink-sigil', v.x - v.cfg.w, v.y - 40, { w0: 60, w1: 200, ms: 600, a: 0.85 });
  } else {
    void sc.fx.pulse('bf/shield-block', v.center.x - v.cfg.w * 0.4, v.center.y, { w0: 40, w1: 150, ms: 420 });
    void sc.fx.pulse('tf/fx_shock', v.center.x, v.center.y, { w0: 70, w1: v.cfg.w * 2.4, ms: 460, a: 0.85, tint: k.color });
    sc.fx.motes(v.center, k.color, 14, 'out', 600);
  }
  await sc.wait(520);
}

export async function foeStrike(sc: BattleScene, c: Ctx) {
  const v = sc.foe(c.actor),
    mv = FOE_MOVE[c.ab.id] ?? m('claw', 'pink'),
    k = LOOK[mv.look],
    hero = aim(sc, c.targets),
    marks = c.targets.map(id => sc.viewPos(id)),
    hp = { x: hero.x + 10, y: hero.y - 78 },
    dodged = c.hits.length > 0 && c.hits.every(x => x.t === 'dodged'),
    snd = FOE_SOUND[c.ab.id],
    pose = mv.pose;
  v.restTint();
  const go = () => {
      if (snd) sc.say(snd.strike);
    },
    ding = () => {
      if (snd?.impact) sc.say(snd.impact);
    },
    big = ENEMIES[sc.defOf(c.actor)].boss,
    beats = c.maxIdx + 1;
  if (mv.style === 'claw') {
    v.walk();
    await move(sc, v, hero.x + (dodged ? 70 : v.cfg.w * 0.5 + 110), hero.y + 4, 200, 'Quad.easeIn');
    for (let i = 0; i < beats; i++) {
      v.strike(pose);
      go();
      await move(sc, v, hero.x + (dodged ? -60 : v.cfg.w * 0.35 + 70) - i * 6, hero.y + 4, 80, 'Cubic.easeIn');
      void sc.fx.pulse('b32/ki_claw', hp.x + 14, hp.y - i * 12, { w0: 60, w1: 160, ms: 220, rot: i % 2 ? 0.7 : -0.7, tint: k.color });
      c.landIdx(i);
      await sc.wait(130);
      if (i < beats - 1) {
        v.windup(pose);
        await move(sc, v, hero.x + v.cfg.w * 0.5 + 130, hero.y + 4, 90);
      }
    }
    await sc.wait(80);
  } else if (mv.style === 'lunge') {
    go();
    v.strike(pose);
    const from = { x: v.spr.x, y: v.spr.y },
      to = { x: hero.x + (dodged ? -80 : v.cfg.w * 0.35 + 70), y: hero.y + 4 };
    await sc.fx.each({ t: 0 }, { t: 1 }, 270, 'Quad.easeIn', t => {
      v.spr.setPosition(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t - Math.sin(t * Math.PI) * 130);
      v.shadow.x = v.spr.x;
    });
    dust(sc, to.x - 30, to.y, 240);
    shock(sc, to.x - 40, to.y, 300, k.color);
    for (const r of [-0.8, 0.5]) void sc.fx.pulse('b32/ki_claw', hp.x + 14, hp.y, { w0: 80, w1: 200, ms: 240, rot: r, tint: k.color });
    sc.screen.shake(220, 0.007);
    c.landAll();
    await sc.wait(240);
  } else if (mv.style === 'dive') {
    await move(sc, v, hero.x + 260, hero.y - 260, 260, 'Sine.easeOut');
    v.strike(pose);
    go();
    await sc.wait(120);
    sc.fx.streak({ x: v.spr.x + 120, y: v.spr.y - 150 }, { x: hero.x + 30, y: hp.y }, { w: 110, tint: k.color, ms: 300 });
    await move(sc, v, hero.x + (dodged ? -90 : v.cfg.w * 0.3 + 40), hero.y + 4, 160, 'Cubic.easeIn');
    shock(sc, hero.x + 30, hero.y, 420, k.color);
    dust(sc, hero.x + 30, hero.y, 330);
    burst(sc, k, hp, 220);
    sc.screen.shake(300, 0.012);
    c.landAll();
    await sc.wait(280);
  } else if (mv.style === 'charge') {
    v.strike(pose);
    go();
    sc.say(MOMENT.dash);
    const from = v.spr.x,
      y0 = v.spr.y,
      to = hero.x + (dodged ? -170 : v.cfg.w * 0.4 + 40);
    let n = 0;
    await sc.fx.each({ t: 0 }, { t: 1 }, 240, 'Cubic.easeIn', t => {
      v.spr.setPosition(from + (to - from) * t, y0 + (hero.y + 4 - y0) * t);
      v.shadow.x = v.spr.x;
      if (++n % 3 === 0) {
        dust(sc, v.spr.x + 90, hero.y, 170);
        sc.fx.streak({ x: v.spr.x + 200, y: hp.y }, { x: v.spr.x - 20, y: hp.y }, { w: 60, tint: k.color, ms: 180 });
      }
    });
    shock(sc, hero.x + 40, hero.y, 460, k.color);
    burst(sc, k, hp, 200);
    sc.screen.shake(340, 0.013);
    c.landAll();
    await sc.wait(260);
  } else if (mv.style === 'smash') {
    v.walk();
    await move(sc, v, hero.x + v.cfg.w + 70, hero.y - 40, 170);
    v.strike(pose);
    await move(sc, v, hero.x + (dodged ? 20 : v.cfg.w * 0.6 + 30), hero.y + 4, 110, 'Cubic.easeIn');
    go();
    shock(sc, hero.x + 40, hero.y, big ? 600 : 420, k.color, 520);
    dust(sc, hero.x + 40, hero.y, big ? 440 : 300);
    void sc.fx.pulse(mv.look === 'pink' ? 'bf/rupture-burst' : k.hit, hero.x + 40, hero.y - 20, {
      w0: 90,
      w1: big ? 300 : 200,
      ms: 360,
      tint: mv.look === 'pink' ? undefined : k.color,
    });
    sc.screen.shake(320, big ? 0.013 : 0.008);
    c.landAll();
    await sc.wait(300);
  } else if (mv.style === 'mortar') {
    // shells climb out of the picture and come down where the warning rings are
    await move(sc, v, v.bx, v.by, 90);
    for (let i = 0; i < beats; i++) {
      v.strike(pose);
      go();
      const top = { x: v.center.x - 10, y: v.y - v.cfg.hpTop };
      void sc.fx.pulse('tf/fx_perfect', top.x, top.y, { w0: 50, w1: 150, ms: 240, tint: k.color });
      sc.fx.motes(top, k.color, 10, 'out', 420);
      v.react(0.25, 1, k.color);
      await Promise.all(
        marks.map((to, j) =>
          sc.wait(j * 60).then(async () => {
            await sc.fx.fly(k.bolt, top, { x: (top.x + to.x) / 2, y: 40 }, 190, { w: 74, tint: k.boltTint });
            await sc.fx.fly(k.bolt, { x: (top.x + to.x) / 2, y: 40 }, { x: to.x, y: to.y + 40 }, 170, { w: 92, tint: k.boltTint });
          }),
        ),
      );
      for (const id of c.targets) {
        const h = sc.heroes.get(id);
        if (!h) continue;
        burst(sc, k, { x: h.chest.x, y: h.chest.y + 20 }, 230);
        shock(sc, h.x, h.y, 280, k.color, 420);
        dust(sc, h.x, h.y, 200);
      }
      sc.screen.shake(200, 0.008);
      ding();
      c.landIdx(i);
      await sc.wait(150);
      if (i < beats - 1) v.windup(pose);
    }
  } else if (mv.style === 'hook') {
    // the chain flies out link by link, bites, and the pull comes back through it
    await move(sc, v, v.bx, v.by, 90);
    v.strike(pose);
    go();
    const from = { x: v.center.x - v.cfg.w * 0.55, y: v.center.y },
      grip = dodged ? { x: hp.x - 120, y: hp.y } : hp,
      links = Array.from({ length: 13 }, (_, i) =>
        sc.fx.img('tf/fx_chain_link', from.x, from.y, { w: 44, a: 1, depth: 35, rot: i % 2 ? 0.5 : -0.2 }),
      ),
      hook = sc.fx.img('tf/fx_chain_hook', from.x, from.y, { w: 92, a: 1, depth: 36 }),
      lay = (tip: Pt, sag: number) => {
        links.forEach((l, i) => {
          const f = i / links.length;
          l.setPosition(from.x + (tip.x - from.x) * f, from.y + (tip.y - from.y) * f + Math.sin(f * Math.PI) * sag);
        });
        hook.setPosition(tip.x, tip.y);
      };
    await sc.fx.each({ t: 0 }, { t: 1 }, 230, 'Quad.easeOut', t =>
      lay({ x: from.x + (grip.x - from.x) * t, y: from.y + (grip.y - from.y) * t }, 26 * (1 - t)),
    );
    burst(sc, k, hp, 190);
    sc.screen.shake(180, 0.007);
    const yank = c.ab.id === 'chain_drag' && !dodged ? sc.heroes.get(c.targets[0]) : undefined;
    if (yank) {
      sc.say('syn:rh_chain_catch');
      const x0 = yank.spr.x,
        x1 = v.bx - v.cfg.w - 70;
      await sc.fx.each({ t: 0 }, { t: 1 }, 210, 'Cubic.easeIn', t => {
        yank.spr.x = x0 + (x1 - x0) * t;
        lay({ x: yank.spr.x + 10, y: hp.y }, 0);
      });
      v.windup(pose);
      await sc.wait(70);
      v.strike(pose);
      shock(sc, x1, hero.y, 460, k.color);
      dust(sc, x1, hero.y, 320);
      sc.screen.shake(340, 0.013);
      c.landAll();
      await sc.wait(200);
      void sc.tw(yank.spr, { x: yank.bx }, 260, 'Quad.easeOut');
    } else c.landAll();
    await sc.wait(130);
    await Promise.all([...links, hook].map(o => sc.tw(o, { alpha: 0 }, 160).then(() => o.destroy())));
  } else if (mv.style === 'erupt') {
    v.strike(pose);
    v.sink(false, sc.T(130));
    go();
    const x = hero.x + (dodged ? 60 : 24);
    v.spr.setPosition(x, hero.y + 6);
    v.shadow.x = x;
    shock(sc, x, hero.y, 520, k.color, 560);
    dust(sc, x, hero.y, 400);
    void sc.fx.pulse('tf/fx_column', x, hero.y + 16, { w0: 90, w1: 210, ms: 460, a: 0.95, tint: k.color, oy: 0.96, depth: 36 });
    sc.screen.shake(380, 0.014);
    await sc.wait(120);
    c.landAll();
    const up = { x: v.spr.x, y: v.spr.y };
    await sc.fx.each({ t: 0 }, { t: 1 }, 420, 'Linear', t => {
      v.spr.setPosition(up.x + 90 * t, up.y - Math.sin(t * Math.PI) * 170);
      v.spr.angle = 200 * t;
      v.shadow.x = v.spr.x;
    });
    v.spr.angle = 0;
    dust(sc, v.spr.x, v.spr.y, 260);
    await sc.wait(120);
  } else if (mv.style === 'spear') {
    for (let i = 0; i < beats; i++) {
      v.walk();
      await move(sc, v, hero.x + v.cfg.w + 100, hero.y + 4, 120);
      v.strike(pose);
      go();
      await move(sc, v, hero.x + (dodged ? 130 : v.cfg.w * 0.55 + 70) - i * 20, hero.y + 4, 80, 'Cubic.easeIn');
      sc.fx.streak({ x: hp.x + 200, y: hp.y - i * 14 }, { x: hp.x - 40, y: hp.y - i * 8 }, { w: 50, tint: k.color, ms: 220 });
      c.landIdx(i);
      await sc.wait(130);
      if (i < beats - 1) {
        v.windup(pose);
        await move(sc, v, hero.x + v.cfg.w + 120, hero.y + 4, 100);
      }
    }
  } else if (mv.style === 'bolt') {
    await move(sc, v, v.bx, v.by, 90);
    v.strike(pose);
    for (let i = 0; i < beats; i++) {
      go();
      const from = mouth(v);
      sc.fx.streak(from, hp, { w: 22, tint: k.color, ms: 260 });
      await sc.fx.fly(k.bolt, from, hp, 230, { w: k.bolt.startsWith('bf/') ? 96 : 80, tint: k.boltTint });
      burst(sc, k, hp, 200);
      c.landIdx(i);
      ding();
      await sc.wait(110);
    }
  } else if (mv.style === 'volley') {
    await move(sc, v, v.bx, v.by - 14, 90);
    v.strike(pose);
    for (let i = 0; i < beats; i++) {
      const from = mouth(v);
      go();
      const n = Math.max(3, marks.length * 2);
      await Promise.all(
        Array.from({ length: n }, (_, j) =>
          sc.wait(j * 34).then(() => {
            const to = marks[j % marks.length];
            return sc.fx.fly(k.bolt, from, { x: to.x + ((j * 29) % 40) - 20, y: to.y + ((j * 47) % 60) - 30 }, 220, {
              w: k.bolt.startsWith('bf/') ? 66 : 54,
              arc: ((j % 3) - 1) * 70,
              tint: k.boltTint,
            });
          }),
        ),
      );
      for (const to of marks) burst(sc, k, to, 160);
      ding();
      c.landIdx(i);
      await sc.wait(80);
    }
  } else if (mv.style === 'beam') {
    await move(sc, v, v.bx, v.by, 90);
    v.strike(pose);
    go();
    sc.screen.camFlash(90, 120, 100, 160);
    const from = mouth(v);
    const beams = marks.map(to => {
      const end = { x: to.x - 220, y: to.y + (to.y - from.y) * 0.25 };
      return sc.fx.beam(from, end, { h: big ? 130 : 84, tint: k.color });
    });
    void sc.fx.pulse(k.hit, from.x, from.y, { w0: 60, w1: 170, ms: 300, tint: k.hitTint });
    for (let i = 0; i < beams.length; i++) beams[i].setDepth(36 + i);
    for (let i = 0; i < beats; i++) {
      for (const b of beams) b.scaleY *= i % 2 ? 0.8 : 1.2;
      for (const to of marks) burst(sc, k, to, 180);
      c.landIdx(i);
      ding();
      sc.screen.shake(150, 0.006);
      await sc.wait(190);
    }
    await Promise.all(beams.map(b => sc.tw(b, { scaleY: 0, alpha: 0 }, 180).then(() => b.destroy())));
  } else if (mv.style === 'cone') {
    v.strike(pose);
    go();
    const from = mouth(v),
      a = Math.atan2(hp.y - from.y, hp.x - from.x);
    void sc.fx.pulse('bf/cone-strike', from.x - 40, from.y, { w0: 80, w1: 380, ms: 340, rot: a, tint: k.color, a: 0.8, ox: 0.05 });
    await sc.wait(150);
    burst(sc, k, hp, 220);
    c.landAll();
    sc.screen.shake(180, 0.007);
    await sc.wait(260);
  } else if (mv.style === 'quake') {
    v.strike(pose);
    await move(sc, v, v.bx - 20, v.by + 6, 110, 'Cubic.easeIn');
    go();
    shock(sc, v.x - 80, v.y, 1500, k.color, 640);
    dust(sc, v.x - 90, v.y, 380);
    sc.screen.shake(560, big ? 0.013 : 0.009);
    await sc.wait(260);
    for (let i = 0; i < beats; i++) {
      for (const id of c.targets) {
        const h = sc.heroes.get(id);
        if (!h) continue;
        void sc.fx.pulse('tf/fx_column', h.x + 8, h.y + 16, { w0: 70, w1: 140, ms: 520, a: 0.95, tint: k.color, oy: 0.96, depth: 36 });
        dust(sc, h.x, h.y, 200);
      }
      c.landIdx(i);
      ding();
      await sc.wait(220);
    }
    await sc.wait(120);
  } else if (mv.style === 'rain') {
    v.strike(pose);
    go();
    sc.screen.shake(260, 0.005);
    await sc.wait(160);
    for (let i = 0; i < beats; i++) {
      await Promise.all(
        c.targets.map((id, j) => {
          const p = sc.viewPos(id);
          return sc.wait(j * 60).then(() =>
            sc.fx.fly(mv.look === 'pink' || mv.look === 'violet' ? 'bf/prism-bolt' : k.bolt, { x: p.x + 130 - i * 90, y: -50 }, p, 230, {
              w: 150,
              tint: k.boltTint,
            }),
          );
        }),
      );
      for (const id of c.targets) {
        const h = sc.heroes.get(id);
        if (!h) continue;
        burst(sc, k, h.chest, 230);
        void sc.fx.pulse('tf/fx_column', h.x + 6, h.y + 16, { w0: 80, w1: 130, ms: 420, a: 0.85, tint: k.color, oy: 0.96, depth: 36 });
        shock(sc, h.x, h.y, 240, k.color, 420);
      }
      ding();
      c.landIdx(i);
      sc.screen.shake(220, 0.009);
      await sc.wait(200);
    }
  } else {
    // nova: rings pour out of the foe and sweep the field
    v.strike(pose);
    go();
    const o = v.center;
    for (let i = 0; i < beats; i++) {
      for (let r = 0; r < (big ? 3 : 2); r++)
        sc.time.delayedCall(sc.T(r * 80), () => {
          void sc.fx.pulse('tf/fx_shock', o.x, o.y, { w0: 80, w1: 1900, ms: 620, a: 0.9 - r * 0.2, tint: k.color });
        });
      void sc.fx.pulse(mv.look === 'pink' ? 'bf/boss-burst' : 'tf/fx_perfect', o.x, o.y, {
        w0: 100,
        w1: big ? 520 : 280,
        ms: 420,
        tint: mv.look === 'pink' ? undefined : k.color,
      });
      sc.screen.shake(260, big ? 0.01 : 0.006);
      await sc.wait(240);
      for (const to of marks) burst(sc, k, to, 180);
      ding();
      c.landIdx(i);
      await sc.wait(180);
    }
    await sc.wait(120);
  }
}

/** a foe's own colour: the look of its first staged move */
export function foeTone(abilities: readonly string[]): number {
  const mv = abilities.map(a => FOE_MOVE[a]).find(Boolean);
  return LOOK[mv?.look ?? 'pink'].color;
}

export async function enemyReset(sc: BattleScene, id: string) {
  const v = sc.foe(id);
  if (v.ko) return;
  v.restTint();
  if (v.cfg.frames.recover !== undefined) {
    v.recover();
    await sc.wait(160);
  }
  const far = Math.abs(v.spr.x - v.bx) > 60 || Math.abs(v.spr.y - v.by) > 60;
  if (far) v.walk();
  else v.rest();
  await Promise.all([move(sc, v, v.bx, v.by, far ? 340 : 200, 'Sine.easeInOut'), sc.screen.focusHome()]);
  v.rest();
}
