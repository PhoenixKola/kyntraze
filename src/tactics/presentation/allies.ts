/** The four Ultimates and the eight team techniques. In a link every participant acts: each strike is performed by the hero whose strength it uses, then all of them deliver one shared payoff and walk home. Like every act they only reveal the engine's hits. */
import { PX, PY, SH, SW, VH, VW, viewLeft, viewRight, type HeroView } from './views';
import type { BattleScene } from './BattleScene';
import { hitKey } from './choreo';
import { MOMENT } from './sound';
import { beats, cast, centroid, coil, feet, impact, muzzle, type Ctx, type Move } from './moves';
import { at, drop, dust, grow, quake, rise, strike } from './finishers';
import type { ArtId } from './timeline';

const TINT: Record<string, number> = { kai: 0xffc040, ren: 0xff5040, sora: 0x7ac8ff, vex: 0xa060ff, astra: 0xe0b24a };
/** Kai's beast follows his form: Flarebound orange, Cometheart gold, Stillfire silver (base Kai borrows the comet). */
const KO = ['comet', 'flare', 'comet', 'still'] as const,
  KO_TINT = { flare: 0xff9040, comet: 0xffc040, still: 0xd8e8ff } as const;
const kaiKo = (sc: BattleScene, hv?: HeroView) => KO[(hv ?? [...sc.heroes.values()].find(v => v.hero === 'kai'))?.form ?? 0] ?? 'comet';
const floorOf = (sc: BattleScene, ids: string[]) => Math.max(...ids.map(id => sc.viewPos(id).y + 70));
const home = (sc: BattleScene, h: HeroView, ms = 220) =>
  sc.tw(h.spr, { x: h.bx, y: h.by }, ms, 'Cubic.easeOut').then(() => {
    h.spr.setFlipX(false);
    h.airY = null;
    h.idle();
  });
/** everyone the technique names, the actor first */
const cast_of = (sc: BattleScene, c: Ctx, h: HeroView) => [
  h,
  ...(c.ab.heroes ?? [])
    .filter(x => x !== h.hero)
    .map(x => [...sc.heroes.values()].find(v => v.hero === x)!)
    .filter(Boolean),
];
/** the strikes in order, grouped by who throws them */
function turns(c: Ctx): { by: string; list: number[][] }[] {
  const out: { by: string; list: number[][] }[] = [];
  for (const b of beats(c.ab, c.maxIdx)) {
    const by = c.ab.hits[b[0]]?.by ?? '',
      last = out[out.length - 1];
    if (last && last.by === by) last.list.push(b);
    else out.push({ by, list: [b] });
  }
  return out;
}
const MELEE: Record<string, string[]> = {
  astra: ['Strike', 'Strike', 'Strike'],
  kai: ['BasicPunch', 'Uppercut', 'Kick'],
  ren: ['Hook', 'Uppercut', 'Slam'],
  vex: ['Lunge', 'BasicPunch', 'Uppercut'],
};
/** one participant's share: Sora from her place with beams, the others at arm's length */
async function share(sc: BattleScene, c: Ctx, hv: HeroView, list: number[][], foes: string[]) {
  if (hv.hero === 'astra') {
    await cast(hv, 'Sphere', 24);
    for (const b of list) {
      const ids = at(c, b, foes),
        m = muzzle(hv);
      sc.say(c.snd.release);
      for (const id of ids) {
        const p = sc.viewPos(id);
        void sc.fx.fly('ax/orbit_blade', m, p, 200, { w: 70 }).then(() => impact(sc, 'tf/hit_astra', p, 160));
      }
      strike(sc, c, b, 0.006, 130);
      await sc.wait(150);
    }
    hv.idle();
    return;
  }
  if (hv.hero === 'sora') {
    await cast(hv, 'Beam', 30);
    for (const b of list) {
      const ids = at(c, b, foes),
        m = muzzle(hv);
      sc.say(c.snd.release);
      for (const id of ids) {
        sc.fx.streak(m, sc.viewPos(id), { w: 56, tint: TINT.sora, ms: 240 });
        impact(sc, 'tf/hit_sora', sc.viewPos(id), 160);
      }
      strike(sc, c, b, 0.006, 130);
      await sc.wait(130);
    }
    hv.idle();
    return;
  }
  const first = at(c, list[0], foes),
    f = sc.foe(first[0]),
    clips = MELEE[hv.hero];
  hv.airY = null;
  void hv.play('Dash', { fps: 34, stopAt: 6 });
  sc.fx.ghost(hv, 280, TINT[hv.hero]);
  sc.say(MOMENT.dash);
  await sc.tw(hv.spr, { x: f.x - 100 - f.cfg.w * 0.2, y: f.y + 8 }, 150, 'Cubic.easeIn');
  for (let i = 0; i < list.length; i++) {
    const clip = clips[i % clips.length],
      ids = at(c, list[i], foes);
    await hv.play(clip, { fps: 40, stopAt: hv.contact(clip) });
    sc.say(c.snd.swing);
    for (const id of ids) impact(sc, hitKey(hv.hero), sc.viewPos(id), 170);
    strike(sc, c, list[i], 0.008, 140);
    await sc.wait(100);
  }
  await home(sc, hv, 190);
}
/** gather: all coil, ribbons join them */
async function bond(sc: BattleScene, c: Ctx, who: HeroView[]) {
  sc.say(MOMENT.merge);
  for (const hv of who) {
    void coil(hv, 16);
    sc.fx.motes(hv.chest, TINT[hv.hero], 18, 'in', 520);
    void sc.fx.pulse('tf/fx_shock', hv.x, hv.y + 4, { w0: 240, w1: 80, ms: 520, a: 0.8, tint: TINT[hv.hero], depth: 22, flat: 0.28 });
    hv.boost = 1;
  }
  for (const p of who.slice(1)) {
    const a = who[0].chest,
      b = p.chest,
      im = sc.fx.img('tf/fx_link', (a.x + b.x) / 2, (a.y + b.y) / 2, {
        w: 60,
        a: 0,
        rot: Math.atan2(b.y - a.y, b.x - a.x),
        tint: TINT[p.hero],
        depth: 27,
      });
    const k = (Math.hypot(b.x - a.x, b.y - a.y) + 150) / 60;
    void sc
      .tw(im, { scaleX: im.scaleX * k, scaleY: im.scaleY * k * 0.55, alpha: 0.95 }, 300)
      .then(() => sc.tw(im, { alpha: 0 }, 380))
      .then(() => im.destroy());
  }
  sc.say(c.snd.charge);
  await sc.wait(560);
}
/** the shared part of a link: bond, each share in turn (the last beat kept for the payoff), then the payoff */
const linked =
  (payoff: (sc: BattleScene, c: Ctx, who: HeroView[], foes: string[], fin: number[]) => Promise<void>): Move =>
  async (sc, c, h, _sp, foes) => {
    const who = cast_of(sc, c, h),
      plan = turns(c),
      last = plan[plan.length - 1],
      fin = last.list.pop()!;
    await bond(sc, c, who);
    for (const t of plan) if (t.list.length) await share(sc, c, who.find(x => x.hero === t.by) ?? h, t.list, foes);
    for (const hv of who) void coil(hv, 30);
    await sc.wait(160);
    sc.say(c.snd.release);
    await payoff(sc, c, who, foes, fin);
    await sc.wait(380);
    for (const hv of who) hv.idle();
  };
const land = (sc: BattleScene, c: Ctx, foes: string[], fin: number[], tint: number, w = 720) => {
  const ids = at(c, fin, foes),
    p = centroid(sc, ids);
  sc.screen.hitstop(200);
  sc.say(c.snd.tail);
  quake(sc, { x: p.x, y: floorOf(sc, ids) }, w, tint);
  strike(sc, c, fin, 0.016, 460);
  return p;
};

/** Crimson Dragonfall: the dragon dives and the fox-spirit fist drives it into the floor. */
const link_kai_ren = linked(async (sc, c, _w, foes, fin) => {
  const p = centroid(sc, at(c, fin, foes)),
    dragon = grow(sc, `ko/${kaiKo(sc)}_dragon`, { x: p.x - 260, y: p.y - 300 }, 120, 420, 220, { depth: 37 }),
    fist = grow(sc, 'fox/fist_r', { x: p.x + 180, y: p.y - 320 }, 80, 260, 220, { depth: 37 });
  await sc.wait(240);
  await Promise.all([
    sc.tw(dragon, { x: p.x - 30, y: p.y - 20 }, 170, 'Cubic.easeIn'),
    sc.tw(fist, { x: p.x + 20, y: p.y - 10 }, 170, 'Cubic.easeIn'),
  ]);
  land(sc, c, foes, fin, 0xff7a30);
  sc.screen.camFlash(220, 255, 170, 100);
  void sc.fx.pulse('fox/nova_core', p.x, p.y, { w0: 180, w1: 640, ms: 560 });
  const pit = grow(sc, 'b32/rf_crater', { x: p.x, y: p.y + 80 }, 180, 460, 180, { depth: 5 });
  drop(sc, 260, dragon, fist);
  await sc.wait(300);
  drop(sc, 300, pit);
});
/** Fracture Convergence: a gold and a blue lance cross through the whole line. */
const link_kai_sora = linked(async (sc, c, who, foes, fin) => {
  const p = centroid(sc, foes),
    a = who[0].chest,
    b = who[1].chest;
  const l1 = sc.fx.beam(a, { x: p.x + 220, y: p.y + (a.y < p.y ? 90 : -90) }, { h: 40, tint: TINT[who[0].hero] }),
    l2 = sc.fx.beam(b, { x: p.x + 220, y: p.y + (a.y < p.y ? -90 : 90) }, { h: 40, tint: TINT[who[1].hero] });
  void sc.tw(l1, { scaleY: l1.scaleY * 3.4 }, 260);
  await sc.tw(l2, { scaleY: l2.scaleY * 3.4 }, 260);
  land(sc, c, foes, fin, 0xfff0c0);
  sc.screen.camFlash(220, 235, 240, 255);
  void sc.fx.pulse('b14/bloom', p.x, p.y, { w0: 160, w1: 620, ms: 520 });
  void sc.fx.pulse('tf/fx_cue_ring', p.x, p.y, { w0: 90, w1: 720, ms: 520 });
  drop(sc, 320, l1, l2);
});
/** Scarlet Singularity: the orbitals drag every foe to one point, which bursts. */
const link_ren_sora = linked(async (sc, c, _w, foes, fin) => {
  const eye = centroid(sc, foes),
    v = grow(sc, 'phx/collapse_vortex', { x: eye.x, y: eye.y - 40 }, 60, 520, 380, { tint: 0xff80a0 });
  const held = foes.map(id => {
    const f = sc.foe(id);
    void sc.tw(f.spr, { x: f.bx + (eye.x - f.bx) * 0.5, y: f.by - 50, angle: f.bx < eye.x ? 10 : -10 }, 420, 'Sine.easeInOut');
    return f;
  });
  sc.fx.motes({ x: eye.x, y: eye.y - 40 }, 0xff9ac0, 30, 'in', 520);
  await sc.wait(520);
  await sc.tw(v, { scaleX: v.scaleX * 0.1, scaleY: v.scaleY * 0.1 }, 190, 'Cubic.easeIn');
  v.destroy();
  for (const f of held) void sc.tw(f.spr, { x: f.bx, y: f.by, angle: 0 }, 150, 'Cubic.easeIn');
  await sc.wait(150);
  land(sc, c, foes, fin, 0xff6080);
  sc.screen.camFlash(200, 255, 140, 170);
  void sc.fx.pulse('ren/rs_impact', eye.x, eye.y, { w0: 220, w1: 640, ms: 480 });
  void sc.fx.pulse('phx/collapse_burst', eye.x, eye.y, { w0: 180, w1: 560, ms: 520 });
});
/** Oath of Fracture: the seal over the target is cut, and the palm goes through the break. */
const link_kai_vex = linked(async (sc, c, who, foes, fin) => {
  const kai = who.find(x => x.hero === 'kai')!,
    id = at(c, fin, foes)[0],
    p = sc.viewPos(id),
    seal = grow(sc, 'vg/r_seal', p, 80, 330, 300, { depth: 37 });
  await sc.wait(340);
  void sc.fx.pulse('vg/r_slash', p.x, p.y, { w0: 180, w1: 440, ms: 260 });
  sc.say(c.snd.swing);
  await sc.wait(120);
  void kai.play('Dash', { fps: 34, stopAt: 6 });
  await sc.tw(kai.spr, { x: sc.foe(id).x - 96, y: sc.foe(id).y + 8 }, 130, 'Cubic.easeIn');
  void kai.play('BasicPunch', { fps: 40, stopAt: kai.contact('BasicPunch') });
  await sc.wait(90);
  land(sc, c, foes, fin, 0xffd060, 520);
  sc.screen.camFlash(200, 255, 230, 160);
  void sc.fx.pulse('kk/burst', p.x, p.y, { w0: 140, w1: 520, ms: 440 });
  void sc.fx.pulse('tf/fx_parry', p.x, p.y, { w0: 160, w1: 560, ms: 420, tint: 0xd0b0ff });
  drop(sc, 200, seal);
  await sc.wait(220);
  await home(sc, kai);
});
/** Ruinbreaker: violet reversal, then the one red follow-through. */
const link_ren_vex = linked(async (sc, c, who, foes, fin) => {
  const ren = who.find(x => x.hero === 'ren')!,
    id = at(c, fin, foes)[0],
    f = sc.foe(id),
    p = sc.viewPos(id);
  void sc.fx.pulse('vg/r_slash', p.x, p.y, { w0: 220, w1: 520, ms: 300, rot: -0.8 });
  await sc.wait(180);
  await rise(sc, ren, f.x - 150, f.y - 120, 200, 'Uppercut');
  const paw = grow(sc, 'b33/ef_paw', { x: p.x - 200, y: p.y - 190 }, 120, 340, 160, { depth: 37 });
  await sc.wait(160);
  void ren.play('Hook', { fps: 36, stopAt: 8 });
  await Promise.all([
    sc.tw(ren.spr, { x: f.x - 90, y: f.y + 8 }, 120, 'Cubic.easeIn'),
    sc.tw(paw, { x: p.x, y: p.y }, 120, 'Cubic.easeIn'),
  ]);
  ren.airY = null;
  land(sc, c, foes, fin, 0xff4040, 620);
  sc.screen.camFlash(210, 255, 110, 110);
  void sc.fx.pulse('ren/rs_impact', p.x, p.y + 30, { w0: 200, w1: 620, ms: 460 });
  dust(sc, feet(sc, id), 420);
  drop(sc, 220, paw);
  await sc.wait(260);
  await home(sc, ren);
});
/** Eclipse Horizon: a seal under every foe, and starlight chained to each. */
const link_sora_vex = linked(async (sc, c, who, foes, fin) => {
  const sora = who.find(x => x.hero === 'sora')!,
    seals = foes.map(id => grow(sc, 'vg/r_seal', feet(sc, id), 50, 220, 300, { depth: 5 })),
    stars = foes.map(id => {
      const p = sc.viewPos(id);
      return grow(sc, 'b34/sf_node', { x: p.x, y: p.y - 150 }, 20, 110, 320, { depth: 37 });
    });
  await sc.wait(340);
  for (const id of foes) sc.fx.streak(sora.chest, sc.viewPos(id), { w: 30, tint: 0x9ac8ff, ms: 420 });
  await sc.wait(180);
  await Promise.all(stars.map((s, i) => sc.tw(s, { y: sc.viewPos(foes[i]).y }, 170, 'Cubic.easeIn')));
  land(sc, c, foes, fin, 0xb090ff);
  sc.screen.camFlash(200, 190, 180, 255);
  for (const id of foes) void sc.fx.pulse('b34/sf_burst', sc.viewPos(id).x, sc.viewPos(id).y, { w0: 90, w1: 280, ms: 360 });
  drop(sc, 300, ...seals, ...stars);
});
/** Triune Dawnbreak: dragon, fox and phoenix rise into one sun and fall as dawn. */
const trio_kai_ren_sora = linked(async (sc, c, _w, foes, fin) => {
  const ctr = centroid(sc, foes),
    sky = { x: ctr.x - 40, y: 170 },
    ko = kaiKo(sc);
  const sigil = grow(sc, 'tf/fx_ult_sigil', sky, 80, 460, 460, { tint: 0xffe0a0, depth: 23 }),
    heads = (
      [
        [`ko/${ko}_head`, -190, 40],
        ['fox/head_front', 0, 170],
        ['phx/head_side', 190, 40],
      ] as const
    ).map(([k, dx, dy]) => grow(sc, k, { x: sky.x + dx, y: sky.y + dy }, 40, 190, 380, { depth: 36 }));
  void sc.tw(sigil, { angle: 150 }, 1300, 'Linear');
  await sc.wait(480);
  await Promise.all(heads.map(x => sc.tw(x, { x: sky.x, y: sky.y }, 300, 'Cubic.easeIn')));
  heads.forEach(x => x.destroy());
  const sun = grow(sc, `ko/${ko === 'still' ? 'still' : 'comet'}_orb`, sky, 60, 330, 280, { depth: 37 });
  sc.say(c.snd.charge);
  await sc.wait(320);
  await sc.tw(sun, { x: ctr.x, y: ctr.y, scaleX: sun.scaleX * 1.4, scaleY: sun.scaleY * 1.4 }, 180, 'Cubic.easeIn');
  sun.destroy();
  land(sc, c, foes, fin, 0xffe080, 900);
  sc.screen.camFlash(280, 255, 240, 200);
  void sc.fx.pulse('b34/sf_nova', ctr.x, ctr.y, { w0: 240, w1: 960, ms: 640 });
  void sc.fx.pulse(`ko/${ko}_burst`, ctr.x, ctr.y, { w0: 200, w1: 640, ms: 560 });
  for (const id of foes)
    void sc.fx.pulse('tf/fx_column', feet(sc, id).x, feet(sc, id).y + 10, {
      w0: 90,
      w1: 210,
      ms: 560,
      tint: 0xffe0a0,
      oy: 0.96,
      depth: 36,
    });
  drop(sc, 300, sigil);
});
/** Eclipsed Covenant: the stage goes out, starlight pins, the blade opens, the fox closes. */
const trio_ren_sora_vex = linked(async (sc, c, _w, foes, fin) => {
  const id = at(c, fin, foes)[0],
    p = sc.viewPos(id),
    dark = sc.add
      .rectangle(PX(SW / 2), PY(SH / 2), VW * 1.4, VH * 1.4, 0x04020a, 0)
      .setDepth(20.5)
      .setScrollFactor(0);
  void sc.tw(dark, { fillAlpha: sc.reducedEffects ? 0.2 : 0.6 }, 300);
  for (const x of foes) sc.screen.spot.add(x);
  const ring = grow(sc, 'tf/fx_ult_sigil', p, 520, 260, 420, { tint: 0xa070ff, depth: 23 }),
    jaw = grow(sc, 'b33/ef_head', { x: p.x - 230, y: p.y - 60 }, 100, 380, 420, { depth: 37 });
  await sc.wait(520);
  void sc.fx.pulse('b32/vv_tear', p.x, p.y, { w0: 200, w1: 520, ms: 320 });
  sc.say(c.snd.swing);
  await sc.wait(200);
  jaw.setTexture('b33/ef_jaw');
  await sc.tw(jaw, { x: p.x, y: p.y }, 140, 'Cubic.easeIn');
  land(sc, c, foes, fin, 0xb060ff, 820);
  sc.screen.camFlash(260, 200, 150, 255);
  void sc.fx.pulse('vg/v_erupt', p.x, floorOf(sc, [id]), { w0: 220, w1: 620, ms: 620, oy: 0.9 });
  void sc.fx.pulse('b33/ef_jaw', p.x, p.y, { w0: 340, w1: 600, ms: 340 });
  drop(sc, 300, ring, jaw);
  void sc.tw(dark, { fillAlpha: 0 }, 520).then(() => dark.destroy());
  await sc.wait(320);
  sc.screen.spot.clear();
});

/** Heaven-Splitting Nova */
const ult_kai: Move = async (sc, c, h, _sp, foes) => {
  const bs = beats(c.ab, c.maxIdx),
    ctr = centroid(sc, foes),
    sky = { x: (h.bx + ctr.x) / 2, y: 150 },
    ko = kaiKo(sc, h),
    tint = KO_TINT[ko];
  sc.say(c.snd.charge);
  await coil(h, 12);
  const sigil = grow(sc, 'tf/fx_ult_sigil', { x: h.x, y: h.y + 4 }, 90, 460, 420, { tint, depth: 5 });
  sigil.setScale(sigil.scaleX, sigil.scaleY * 0.3);
  await rise(sc, h, h.x + 30, h.y - 160, 380, 'Uppercut');
  const dragon = grow(sc, `ko/${ko}_dragon`, { x: h.x - 40, y: h.y - 60 }, 100, 480, 420, { depth: 24 }),
    sun = grow(sc, `ko/${ko}_orb`, sky, 30, 360, 700, { depth: 36 });
  sc.fx.motes(sky, tint, 44, 'in', 760);
  sc.screen.shake(700, 0.005);
  await sc.tw(dragon, { x: sky.x - 60, y: sky.y + 70 }, 460, 'Sine.easeInOut');
  await sc.wait(320);
  sc.say(c.snd.release);
  void h.play('Slam', { fps: 20, stopAt: h.contact('Slam') });
  await Promise.all([
    sc.tw(sun, { x: ctr.x, y: ctr.y }, 340, 'Cubic.easeIn'),
    sc.tw(dragon, { x: ctr.x - 80, y: ctr.y - 30 }, 340, 'Cubic.easeIn'),
  ]);
  for (let i = 0; i < bs.length - 1; i++) {
    sc.say(c.snd.swing);
    void sc.fx.pulse(`ko/${ko}_burst`, ctr.x + (i - 1) * 90, ctr.y + (i % 2) * 40, { w0: 100, w1: 320, ms: 260 });
    strike(sc, c, bs[i], 0.008, 140);
    await sc.wait(150);
  }
  const fin = bs[bs.length - 1];
  sc.screen.hitstop(240);
  sun.destroy();
  dragon.destroy();
  sc.say(c.snd.tail);
  sc.screen.camFlash(300, 255, 230, 150);
  void sc.fx.pulse(`ko/${ko}_burst`, ctr.x, ctr.y, { w0: 260, w1: 1000, ms: 700 });
  void sc.fx.pulse('b32/kl_web', ctr.x, ctr.y, { w0: 240, w1: 900, ms: 640 });
  quake(sc, { x: ctr.x, y: floorOf(sc, foes) }, 1000, tint);
  for (const id of foes) {
    void sc.fx.pulse('tf/fx_column', feet(sc, id).x, feet(sc, id).y + 10, { w0: 100, w1: 240, ms: 620, tint, oy: 0.96, depth: 36 });
    dust(sc, feet(sc, id), 260);
  }
  strike(sc, c, fin, 0.02, 560);
  await sc.wait(480);
  drop(sc, 300, sigil);
  await sc.tw(h.spr, { x: h.bx, y: h.by }, 300, 'Cubic.easeIn');
  h.airY = null;
  h.idle();
};
/** Ninefold Ruin */
const ult_ren: Move = async (sc, c, h, _sp, foes) => {
  const bs = beats(c.ab, c.maxIdx),
    id = foes[0],
    f = sc.foe(id),
    p = sc.viewPos(id),
    x = f.x - 110 - f.cfg.w * 0.2;
  sc.say(c.snd.charge);
  await coil(h, 12);
  const f2 = h.form >= 2,
    tails = grow(
      sc,
      f2 ? 'b33/ef_tails' : 'fox/tails_flare',
      { x: h.x - (f2 ? 150 : 60), y: h.y - (f2 ? 200 : 150) },
      100,
      f2 ? 460 : 400,
      620,
      { depth: 9 },
    );
  if (f2) tails.setFlipX(true);
  const crack = grow(sc, 'ren/rs_fissure', { x: h.x, y: h.y + 6 }, 80, 380, 600, { depth: 5 });
  sc.fx.motes(h.chest, 0xff6040, 40, 'in', 700);
  sc.screen.shake(700, 0.005);
  await sc.wait(740);
  sc.say(c.snd.release);
  void h.play('Dash', { fps: 34, stopAt: 6 });
  await Promise.all([
    sc.tw(h.spr, { x, y: f.y + 8 }, 170, 'Cubic.easeIn'),
    sc.tw(tails, { x: x - (f2 ? 160 : 70), y: f.y - (f2 ? 200 : 150) }, 170, 'Cubic.easeIn'),
  ]);
  const clips = ['BasicPunch', 'Hook', 'Uppercut', 'Kick'];
  for (let i = 0; i < bs.length - 1; i++) {
    const clip = clips[i % clips.length];
    void h.play(clip, { fps: 52, stopAt: h.contact(clip) });
    await sc.wait(62);
    void sc.fx.pulse(i % 2 ? 'b33/af_claws' : 'ren/rs_impact', p.x + ((i * 37) % 80) - 40, p.y + ((i * 53) % 70) - 35, {
      w0: 90,
      w1: 240,
      ms: 190,
      rot: (i - 4) * 0.4,
    });
    impact(sc, 'tf/hit_ren', p, 150);
    sc.say(c.snd.swing);
    strike(sc, c, bs[i], 0.006, 80);
    await sc.wait(58);
  }
  await coil(h, 40);
  const fist = grow(sc, 'fox/fist_r', { x: p.x - 280, y: p.y - 260 }, 90, 360, 260, { depth: 37 });
  await sc.wait(320);
  void h.play('Pound', { fps: 28 });
  await sc.tw(fist, { x: p.x, y: p.y }, 130, 'Cubic.easeIn');
  const fin = bs[bs.length - 1];
  sc.screen.hitstop(240);
  sc.say(c.snd.tail);
  sc.screen.camFlash(260, 255, 130, 100);
  void sc.fx.pulse('fox/nova_core', p.x, p.y, { w0: 220, w1: 760, ms: 620 });
  const pit = grow(sc, 'b32/rf_crater', feet(sc, id), 200, 520, 180, { depth: 5 });
  quake(sc, feet(sc, id), 880, 0xff5040);
  dust(sc, feet(sc, id), 520);
  strike(sc, c, fin, 0.02, 560);
  drop(sc, 220, fist);
  await sc.wait(500);
  drop(sc, 300, tails, crack, pit);
  await home(sc, h, 260);
};
/** Zenith Phoenix */
const ult_sora: Move = async (sc, c, h, _sp, foes) => {
  const bs = beats(c.ab, c.maxIdx),
    ctr = centroid(sc, foes),
    sky = { x: (h.bx + ctr.x) / 2 - 20, y: 210 };
  sc.say(c.snd.charge);
  await coil(h, 12);
  await cast(h, 'Sphere', 18);
  const sigil = grow(sc, 'tf/fx_ult_sigil', sky, 100, 520, 520, { tint: 0x9ad0ff, depth: 22 });
  void sc.tw(sigil, { angle: 200 }, 2200, 'Linear');
  sc.fx.motes(sky, 0xbfe0ff, 44, 'in', 760);
  await sc.wait(520);
  const bird = (
    [
      ['b34/ph_wingback', -120, 20, 330],
      ['b34/ph_tail', -170, 80, 340],
      ['b34/ph_wingup', -30, -90, 290],
      ['b34/ph_head', 110, -40, 180],
    ] as const
  ).map(([k, dx, dy, w], i) => grow(sc, k, { x: sky.x + dx, y: sky.y + dy }, 40, w, 460, { depth: 36 + i * 0.1, a: 1 }));
  await sc.wait(560);
  sc.say(c.snd.release);
  for (let i = 0; i < bs.length - 1; i++) {
    for (const id of at(c, bs[i], foes)) {
      const p = sc.viewPos(id);
      void sc.fx.fly('b34/sf_feather', { x: sky.x, y: sky.y }, p, 190, { w: 200 }).then(() => impact(sc, 'tf/hit_sora', p, 170));
    }
    await sc.wait(200);
    sc.say(c.snd.swing);
    strike(sc, c, bs[i], 0.007, 130);
    await sc.wait(90);
  }
  await Promise.all(bird.map(im => sc.tw(im, { x: im.x + (ctr.x - sky.x), y: im.y + (ctr.y - sky.y) }, 240, 'Cubic.easeIn')));
  const fin = bs[bs.length - 1];
  sc.screen.hitstop(230);
  drop(sc, 200, ...bird);
  sc.say(c.snd.tail);
  sc.screen.camFlash(300, 220, 240, 255);
  void sc.fx.pulse('b34/sf_nova', ctr.x, ctr.y, { w0: 260, w1: 1040, ms: 720 });
  void sc.fx.pulse('phx/collapse_burst', ctr.x, ctr.y, { w0: 220, w1: 760, ms: 620 });
  for (const id of foes) quake(sc, feet(sc, id), 340, 0x9ad0ff);
  strike(sc, c, fin, 0.018, 520);
  await sc.wait(260);
  // the mending falls on the party (the engine's own mend events follow)
  for (const ally of sc.heroes.values())
    if (!ally.ko) void sc.fx.pulse('tf/fx_column', ally.x, ally.y + 12, { w0: 90, w1: 200, ms: 700, tint: 0xbfffe0, oy: 0.96, depth: 36 });
  drop(sc, 360, sigil);
  await sc.wait(320);
  h.idle();
};
/** Last Oath: Null Horizon */
const ult_vex: Move = async (sc, c, h, _sp, foes) => {
  const bs = beats(c.ab, c.maxIdx),
    id = foes[0],
    f = sc.foe(id),
    p = sc.viewPos(id);
  sc.say(c.snd.charge);
  await coil(h, 10);
  const dark = sc.add
    .rectangle(PX(SW / 2), PY(SH / 2), VW * 1.4, VH * 1.4, 0x030108, 0)
    .setDepth(20.5)
    .setScrollFactor(0);
  void sc.tw(dark, { fillAlpha: sc.reducedEffects ? 0.2 : 0.68 }, 520);
  for (const x of foes) sc.screen.spot.add(x);
  const sigil = grow(sc, 'tf/fx_ult_sigil', { x: h.x, y: h.y - 90 }, 420, 200, 620, { tint: 0xa060ff, depth: 23 });
  sc.fx.motes(h.chest, 0xb080ff, 36, 'in', 700);
  await sc.wait(760);
  const line = sc.fx.beam({ x: viewLeft() - 60, y: p.y }, { x: viewRight() + 60, y: p.y }, { h: 6, tint: 0xe0c8ff, depth: 36 });
  sc.say(c.snd.release);
  await sc.wait(260);
  void h.play('Dash', { fps: 40, stopAt: 6 });
  sc.fx.ghost(h, 360, 0xa070ff);
  await sc.tw(h.spr, { x: Math.min(SW - 80, f.x + 170), y: f.y + 8 }, 110, 'Cubic.easeIn');
  void h.play('Lunge', { fps: 36, stopAt: 6 });
  await sc.wait(120);
  for (let i = 0; i < bs.length - 1; i++) {
    void sc.fx.pulse('vg/v_cut', p.x, p.y, { w0: 160, w1: 380, ms: 230, rot: i ? 0.5 : -0.5 });
    sc.say(c.snd.swing);
    strike(sc, c, bs[i], 0.008, 130);
    await sc.wait(170);
  }
  await sc.tw(line, { scaleY: line.scaleY * 30 }, 150, 'Cubic.easeIn');
  const fin = bs[bs.length - 1];
  sc.screen.hitstop(260);
  sc.say(c.snd.tail);
  sc.screen.camFlash(300, 225, 205, 255);
  void sc.fx.pulse('b32/vv_tear', p.x, p.y, { w0: 300, w1: 900, ms: 560 });
  void sc.fx.pulse('vg/v_erupt', p.x, floorOf(sc, [id]), { w0: 240, w1: 700, ms: 640, oy: 0.9 });
  quake(sc, feet(sc, id), 1000, 0xa060ff);
  for (const x of at(c, fin, foes)) impact(sc, 'vg/r_impact', sc.viewPos(x), 280);
  strike(sc, c, fin, 0.019, 540);
  drop(sc, 300, line);
  await sc.wait(420);
  drop(sc, 320, sigil);
  void sc.tw(dark, { fillAlpha: 0 }, 480).then(() => dark.destroy());
  await sc.wait(160);
  await home(sc, h, 240);
  sc.screen.spot.clear();
};
/** the payoff every Astra pair shares: a horizon closes on the target and the pair's own burst lands inside it */
async function gravity(sc: BattleScene, c: Ctx, foes: string[], fin: number[], tint: number, burst: string) {
  const ids = at(c, fin, foes),
    eye = centroid(sc, ids),
    ring = grow(sc, 'ax/well_ring', { x: eye.x, y: eye.y - 20 }, 60, 420, 320, { depth: 23, tint });
  void sc.tw(ring, { angle: 200 }, 900, 'Linear');
  sc.fx.motes(eye, tint, 26, 'in', 420);
  await sc.wait(380);
  land(sc, c, foes, fin, tint, 760);
  sc.screen.camFlash(200, 255, 240, 220);
  void sc.fx.pulse(burst, eye.x, eye.y, { w0: 140, w1: 620, ms: 520 });
  void sc.fx.pulse('ax/crush_ring', eye.x, eye.y, { w0: 100, w1: 560, ms: 460 });
  drop(sc, 300, ring);
  await sc.wait(260);
}
/** Comet Orbit: Kai's lance rides Astra's ring around the whole field. */
const link_kai_astra = linked(async (sc, c, _w, foes, fin) => {
  await gravity(sc, c, foes, fin, 0xffc040, 'ko/comet_burst');
});
/** Falling Crater: the sky is pinned over the target and Ren drives it into the floor. */
const link_ren_astra = linked(async (sc, c, _w, foes, fin) => {
  await gravity(sc, c, foes, fin, 0xff7a50, 'ren/rs_impact');
});
/** Star Ring: Sora's stars close into the orbit around every foe. */
const link_sora_astra = linked(async (sc, c, _w, foes, fin) => {
  await gravity(sc, c, foes, fin, 0x9ac8ff, 'phx/collapse_burst');
});
/** Horizon Sentence: Vex seals the target on the horizon and Astra passes sentence. */
const link_vex_astra = linked(async (sc, c, _w, foes, fin) => {
  await gravity(sc, c, foes, fin, 0xb080ff, 'vg/v_erupt');
});
/** Worldbreaker: the sky is lifted over the field and brought down. */
const ult_astra: Move = async (sc, c, h, _sp, foes) => {
  const bs = beats(c.ab, c.maxIdx),
    ctr = centroid(sc, foes),
    sky = { x: ctr.x - 20, y: 150 };
  sc.say(c.snd.charge);
  await coil(h, 12);
  await cast(h, 'Ult', 20);
  const dark = sc.add
    .rectangle(PX(SW / 2), PY(SH / 2), VW * 1.4, VH * 1.4, 0x03060a, 0)
    .setDepth(20.5)
    .setScrollFactor(0);
  void sc.tw(dark, { fillAlpha: sc.reducedEffects ? 0.2 : 0.6 }, 480);
  for (const x of foes) sc.screen.spot.add(x);
  const sigil = grow(sc, 'ax/halo', sky, 100, 540, 520, { depth: 22, tint: 0xffc94a }),
    planet = grow(sc, 'ax/well_core', sky, 40, 300, 520, { depth: 36 });
  void sc.tw(sigil, { angle: 200 }, 1800, 'Linear');
  sc.fx.motes(sky, 0xffc94a, 44, 'in', 700);
  await sc.wait(600);
  sc.say(c.snd.release);
  await sc.tw(planet, { x: ctr.x, y: ctr.y }, 300, 'Cubic.easeIn');
  for (let i = 0; i < bs.length - 1; i++) {
    for (const id of at(c, bs[i], foes))
      void sc.fx.pulse('ax/crush_ring', sc.viewPos(id).x, sc.viewPos(id).y, { w0: 80, w1: 300, ms: 300 });
    sc.say(c.snd.swing);
    strike(sc, c, bs[i], 0.009, 150);
    await sc.wait(160);
  }
  const fin = bs[bs.length - 1];
  sc.screen.hitstop(240);
  planet.destroy();
  sc.say(c.snd.tail);
  sc.screen.camFlash(300, 255, 240, 190);
  void sc.fx.pulse('ax/x_halo_burst', ctr.x, ctr.y, { w0: 260, w1: 1000, ms: 700 });
  void sc.fx.pulse('ax/x_rays', ctr.x, ctr.y, { w0: 240, w1: 900, ms: 620 });
  quake(sc, { x: ctr.x, y: floorOf(sc, foes) }, 1000, 0xffc94a);
  for (const id of foes) impact(sc, 'tf/hit_astra', sc.viewPos(id), 300);
  strike(sc, c, fin, 0.02, 560);
  await sc.wait(460);
  drop(sc, 300, sigil);
  void sc.tw(dark, { fillAlpha: 0 }, 480).then(() => dark.destroy());
  sc.screen.spot.clear();
  h.idle();
};
export const ART_MOVES: Record<ArtId, Move> = {
  ult_kai,
  ult_ren,
  ult_sora,
  ult_vex,
  ult_astra,
  link_kai_astra,
  link_ren_astra,
  link_sora_astra,
  link_vex_astra,
  link_kai_ren,
  link_kai_sora,
  link_ren_sora,
  link_kai_vex,
  link_ren_vex,
  link_sora_vex,
  trio_kai_ren_sora,
  trio_ren_sora_vex,
};
