/** Bespoke finishers: at least one per kit, each with its own staging, travel and payoff. Like every act they only reveal the engine's hits (`landBeat`) and touch only the real targets. */
import { PX, PY, SH, SW, VH, VW, viewLeft, viewRight, type HeroView } from './views';
import type { BattleScene } from './BattleScene';
import { MOMENT } from './sound';
import { beats, cast, centroid, feet, hand, impact, landBeat, muzzle, retreat, touched, type Ctx, type Move, type Pt } from './moves';
import type { ArtId, FinisherId, SignatureId } from './timeline';

export const at = (c: Ctx, beat: number[], foes: string[]) => {
  const t = touched(c, beat);
  return t.length ? t : foes.slice(0, 1);
};
const floor = (sc: BattleScene, ids: string[]) => Math.max(...ids.map(id => sc.viewPos(id).y + 70));
/** one beat landing: sound, shake, the hit markers */
export const strike = (sc: BattleScene, c: Ctx, beat: number[], shake = 0.007, ms = 180) => {
  sc.say(c.snd.impact);
  sc.screen.shake(ms, shake);
  landBeat(c, beat);
};
/** a flat ring racing along the floor */
export const quake = (sc: BattleScene, p: Pt, w: number, tint: number, ms = 520) => {
  void sc.fx.pulse('tf/fx_shock', p.x, p.y, { w0: w * 0.15, w1: w, ms, a: 0.95, tint, depth: 6, flat: 0.28, ease: 'Cubic.easeOut' });
};
export const dust = (sc: BattleScene, p: Pt, w: number) => {
  void sc.fx.pulse('tf/fx_dust', p.x, p.y + 8, { w0: w * 0.45, w1: w, ms: 520, a: 0.8, oy: 0.92, depth: 36 });
};
/** a grown effect that stays until released */
export function grow(
  sc: BattleScene,
  key: string,
  p: Pt,
  from: number,
  to: number,
  ms: number,
  o: { tint?: number; a?: number; depth?: number; oy?: number; rot?: number } = {},
) {
  const im = sc.fx.img(key, p.x, p.y, { w: from, a: 0, tint: o.tint, depth: o.depth, oy: o.oy, rot: o.rot });
  const k = to / from;
  void sc.tw(im, { scaleX: im.scaleX * k, scaleY: im.scaleY * k, alpha: o.a ?? 0.95 }, ms, 'Back.easeOut');
  return im;
}
export const drop = (sc: BattleScene, ms: number, ...im: Phaser.GameObjects.Sprite[]) => {
  for (const o of im) void sc.tw(o, { alpha: 0 }, ms).then(() => o.destroy());
};
/** leave the floor: the shadow stays behind on it */
export async function rise(sc: BattleScene, h: HeroView, x: number, y: number, ms: number, clip: string) {
  h.airY ??= h.by;
  void h.play(clip, { fps: 20, stopAt: h.contact(clip) });
  sc.fx.ghost(h, 320, 0xffffff);
  await sc.tw(h.spr, { x, y }, ms, 'Sine.easeOut');
}
async function land(sc: BattleScene, h: HeroView, x: number, y: number, ms: number) {
  await sc.tw(h.spr, { x, y }, ms, 'Cubic.easeIn');
  h.airY = null;
}

/* ------------------------------------------------------------------ Kai: solar and silver precision */
/** Nova Bloom: a sun is raised overhead, thrown, and opens petal by petal over every foe. */
const kai_r0: Move = async (sc, c, h, _sp, foes) => {
  const bs = beats(c.ab, c.maxIdx),
    ctr = centroid(sc, foes),
    top = { x: h.x + 40, y: h.y - 250 };
  const sun = grow(sc, 'ko/comet_orb', top, 20, 190, 620, { tint: 0xffd890 });
  sc.fx.motes(top, 0xffc060, 22, 'in', 600);
  await h.play('Sphere', { stopAt: 14, fps: 18 });
  void h.play('Sphere', { fps: 24 });
  await sc.wait(120);
  sc.say(c.snd.release);
  sc.fx.streak(hand(h), top, { w: 50, tint: 0xffd890, ms: 260 });
  await sc.tw(sun, { x: ctr.x, y: ctr.y - 30 }, 380, 'Cubic.easeIn');
  sun.destroy();
  const flower = grow(sc, 'b14/bloom', ctr, 80, 460, 260, { tint: 0xffc060 });
  void sc.fx.pulse('kk/burst', ctr.x, ctr.y, { w0: 150, w1: 420, ms: 440 });
  sc.screen.camFlash(150, 255, 230, 170);
  strike(sc, c, bs[0], 0.009, 260);
  await sc.wait(240);
  await Promise.all(
    foes.flatMap((id, i) =>
      [0, 1].map(k =>
        sc.fx.fly('ko/comet_orb', ctr, sc.viewPos(id), 240 + k * 60 + i * 20, { w: 52, arc: (k ? -1 : 1) * (70 + i * 14), rotate: false }),
      ),
    ),
  );
  for (const id of foes) {
    const p = sc.viewPos(id);
    void sc.fx.pulse('b14/bloom', p.x, p.y, { w0: 70, w1: 260, ms: 380, tint: 0xffe0a0 });
    quake(sc, feet(sc, id), 260, 0xffb050);
  }
  for (const b of bs.slice(1)) strike(sc, c, b, 0.008);
  drop(sc, 300, flower);
  await sc.wait(360);
};
/** Solar Vortex: a burning gyre lifts the target, Kai dives through it and drives it back into the floor. */
const kai_v1: Move = async (sc, c, h, _sp, foes) => {
  const bs = beats(c.ab, c.maxIdx),
    f = sc.foe(foes[0]),
    g = { x: f.x, y: f.y + 6 };
  const sigil = grow(sc, 'kk/sigil', g, 60, 280, 360, { depth: 5 }),
    ring = grow(sc, 'kk/halo', { x: f.x, y: f.y - 40 }, 40, 230, 420);
  void sc.tw(ring, { angle: 540, y: f.y - 150 }, 900, 'Sine.easeInOut');
  await cast(h, 'Lunge', 18);
  sc.say(c.snd.swing);
  await sc.tw(f.spr, { y: f.by - 74, angle: 14 }, 380);
  const pillar = grow(sc, 'tf/fx_column', g, 60, 170, 260, { tint: 0xffb050, oy: 0.96, depth: 9 });
  sc.say(MOMENT.dash);
  void h.play('Dash', { fps: 34, stopAt: 6 });
  sc.fx.ghost(h, 320, 0xffb050);
  sc.fx.streak(h.chest, f.center, { w: 90, tint: 0xffc060, ms: 260 });
  await sc.tw(h.spr, { x: f.x - 90 - f.cfg.w * 0.2, y: f.y - 66 }, 150, 'Cubic.easeIn');
  h.airY = g.y;
  void h.play('Uppercut', { fps: 30, stopAt: 11 });
  void sc.fx.pulse('tf/hit_kai', f.center.x, f.center.y, { w0: 110, w1: 290, ms: 300 });
  strike(sc, c, bs[0]);
  await sc.wait(220);
  await rise(sc, h, f.x - 40, f.y - 230, 220, 'Uppercut');
  void h.play('Slam', { fps: 30 });
  sc.say(c.snd.release);
  await Promise.all([land(sc, h, f.x - 100, f.y + 6, 140), sc.tw(f.spr, { y: f.by, angle: 0 }, 150, 'Cubic.easeIn')]);
  void sc.fx.pulse('kk/erupt', f.x, g.y, { w0: 180, w1: 430, ms: 620, oy: 0.95 });
  quake(sc, g, 560, 0xffb050);
  dust(sc, g, 340);
  sc.screen.camFlash(160, 255, 220, 140);
  for (const b of bs.slice(1)) strike(sc, c, b, 0.012, 340);
  await sc.wait(320);
  drop(sc, 260, sigil, ring, pillar);
  await retreat(sc, h, 260);
};
/** Cometbreaker Cannon: Kai braces, packs a comet between both hands and holds a lane-wide beam through every target. */
const kai_r2: Move = async (sc, c, h, _sp, foes) => {
  const bs = beats(c.ab, c.maxIdx),
    ctr = centroid(sc, foes);
  await h.play('Beam', { stopAt: 8, fps: 14 });
  const m0 = muzzle(h),
    core = grow(sc, 'ko/comet_orb', m0, 16, 170, 560);
  sc.fx.motes(m0, 0xffd060, 26, 'in', 560);
  const ring = grow(sc, 'tf/fx_cue_ring', m0, 330, 110, 560, { tint: 0xffd060, a: 0.9 });
  void sc.tw(ring, { angle: 220 }, 560);
  sc.screen.shake(560, 0.003);
  await sc.wait(560);
  await h.play('Beam', { stopAt: h.contact('Beam'), fps: 22 });
  drop(sc, 120, ring);
  const m = muzzle(h),
    dir = Math.atan2(ctr.y - m.y, ctr.x - m.x),
    len = (viewRight() + 160 - m.x) / Math.max(0.5, Math.cos(dir)),
    end = { x: m.x + Math.cos(dir) * len, y: m.y + Math.sin(dir) * len };
  sc.say(c.snd.release);
  sc.screen.camFlash(150, 255, 240, 190);
  const outer = sc.fx.beam(m, end, { h: 250, tint: 0xffa828, a: 0.9 }),
    inner = sc.fx.beam(m, end, { h: 118, a: 1 }),
    mouth = sc.fx.img('ko/comet_burst', m.x + 14, m.y, { w: 190 });
  core.destroy();
  const head = sc.fx.img('ko/comet_orb', m.x, m.y, { w: 200 });
  void sc.tw(head, { x: end.x, y: end.y, angle: 720 }, 420, 'Sine.easeIn').then(() => head.destroy());
  void sc.tw(h.spr, { x: h.bx - 34 }, 700, 'Cubic.easeOut');
  for (let i = 0; i < bs.length; i++) {
    const ids = at(c, bs[i], foes);
    sc.say(c.snd.impact);
    outer.scaleY *= i % 2 ? 0.88 : 1.14;
    inner.scaleY *= i % 2 ? 1.16 : 0.88;
    void sc.tw(mouth, { angle: mouth.angle + 90 }, 180);
    for (const id of ids) {
      const p = sc.viewPos(id);
      sc.fx.streak({ x: p.x - 150, y: p.y }, { x: p.x + 110, y: p.y }, { w: 100, tint: 0xffd060, ms: 200 });
      void sc.fx.pulse('ko/comet_burst', p.x, p.y, { w0: 90, w1: 230, ms: 260 });
      const v = sc.foe(id);
      void sc.tw(v.spr, { x: v.bx + 14 + i * 7 }, 120);
    }
    landBeat(c, bs[i]);
    sc.screen.shake(190, 0.008 + i * 0.0015);
    await sc.wait(200);
  }
  void sc.tw([outer, inner], { scaleY: 0 }, 220, 'Cubic.easeIn').then(() => {
    outer.destroy();
    inner.destroy();
  });
  drop(sc, 220, mouth);
  for (const id of foes) quake(sc, feet(sc, id), 300, 0xffc040);
  void sc.fx.pulse('b32/ki_ring', ctr.x, floor(sc, foes), { w0: 200, w1: 640, ms: 560, depth: 7 });
  sc.say(c.snd.tail);
  await sc.wait(360);
  for (const id of foes) void sc.tw(sc.foe(id).spr, { x: sc.foe(id).bx }, 220);
  await sc.tw(h.spr, { x: h.bx }, 220);
  h.idle();
};
/** Dragonfang Rush: the comet dragon coils up behind Kai, the two of them surge through the target as one body, then it dives back down. */
const kai_e2: Move = async (sc, c, h, _sp, foes) => {
  const bs = beats(c.ab, c.maxIdx),
    f = sc.foe(foes[0]),
    home = { x: h.bx, y: h.by };
  await h.play('Lunge', { stopAt: 2, fps: 14 });
  const dragon = grow(sc, 'ko/comet_dragon', { x: h.x - 70, y: h.y - 150 }, 90, 400, 520, { depth: 24 });
  sc.say(c.snd.charge);
  sc.screen.shake(520, 0.004);
  sc.fx.motes(h.chest, 0xffd060, 24, 'in', 520);
  quake(sc, { x: h.x, y: h.y + 4 }, 380, 0xffc040, 600);
  await sc.wait(560);
  sc.say(c.snd.release);
  sc.screen.camFlash(110, 255, 230, 170);
  const path = async (to: Pt, ms: number, arc: number) => {
    const from = { x: h.spr.x, y: h.spr.y },
      p = { t: 0 };
    let n = 0;
    let prev = { x: dragon.x, y: dragon.y };
    await sc.fx.each(p, { t: 1 }, ms, 'Sine.easeIn', () => {
      const x = from.x + (to.x - from.x) * p.t,
        y = from.y + (to.y - from.y) * p.t - Math.sin(p.t * Math.PI) * arc;
      h.spr.setPosition(x, y);
      dragon.setPosition(x + 20, y - 92);
      const a = Math.atan2(dragon.y - prev.y, dragon.x - prev.x);
      if (Number.isFinite(a)) dragon.setRotation(a * 0.7);
      prev = { x: dragon.x, y: dragon.y };
      if (++n % 3 === 0) {
        sc.fx.ghost(h, 220, 0xffc050);
        sc.fx.blip('b14/comet_streak', x - 30, y - 80, { w: 260, a: 0.8, ox: 1, tint: 0xffc050, rot: a }, 220);
      }
    });
  };
  h.airY = home.y;
  void h.play('Dash', { fps: 30, stopAt: 6 });
  await path({ x: f.x - 96 - f.cfg.w * 0.25, y: f.y + 6 }, 300, 110);
  void h.play('Lunge', { fps: 30 });
  const first = bs[0];
  void sc.fx.pulse('ko/comet_burst', f.center.x, f.center.y, { w0: 120, w1: 330, ms: 320 });
  void sc.fx.pulse('b32/ki_claw', f.center.x, f.center.y, { w0: 140, w1: 300, ms: 260 });
  strike(sc, c, first, 0.012, 260);
  await sc.wait(180);
  sc.say(MOMENT.dash);
  void sc.tw(dragon, { x: f.x + 190, y: f.y - 300, rotation: -1.2 }, 330, 'Sine.easeOut');
  await rise(sc, h, f.x - 150, f.y - 200, 260, 'Uppercut');
  void h.play('Slam', { fps: 30 });
  await Promise.all([
    sc.tw(dragon, { x: f.x, y: f.y - 70, rotation: 1.5 }, 210, 'Cubic.easeIn'),
    land(sc, h, f.x - 110 - f.cfg.w * 0.2, f.y + 6, 210),
  ]);
  const g = { x: f.x, y: f.y + 6 };
  void sc.fx.pulse('kk/erupt', g.x, g.y, { w0: 220, w1: 470, ms: 640, oy: 0.95 });
  quake(sc, g, 640, 0xffc040);
  dust(sc, g, 380);
  void sc.fx.pulse('b32/ki_crack', g.x, g.y, { w0: 200, w1: 380, ms: 520, depth: 5 });
  for (const b of bs.slice(1)) {
    for (const id of at(c, b, foes)) impact(sc, 'ko/comet_burst', sc.viewPos(id), 230);
    strike(sc, c, b, 0.014, 380);
  }
  sc.screen.camFlash(170, 255, 225, 150);
  await sc.tw(dragon, { alpha: 0, scaleX: dragon.scaleX * 1.4, scaleY: dragon.scaleY * 1.4 }, 340);
  dragon.destroy();
  await retreat(sc, h, 280);
};
/** Singularity Palm: silence, a blink, one open palm; space folds inward and releases in silver cuts. */
const kai_v3: Move = async (sc, c, h, _sp, foes) => {
  const bs = beats(c.ab, c.maxIdx),
    f = sc.foe(foes[0]),
    x = f.x - 90 - f.cfg.w * 0.25;
  await h.play('Lunge', { stopAt: 2, fps: 12 });
  await sc.wait(220);
  const g = sc.fx.copyOf(h, h.x, h.y, 0xdfe8ff, 0.8);
  sc.say(c.snd.release);
  void sc.tw(g, { alpha: 0 }, 420).then(() => g.destroy());
  sc.fx.streak(h.chest, { x: x + 20, y: f.y - 70 }, { w: 40, tint: 0xdfe8ff, ms: 300 });
  h.spr.setVisible(false);
  await sc.wait(110);
  h.spr.setPosition(x, f.y + 6).setVisible(true);
  await h.play('BasicPunch', { stopAt: h.contact('BasicPunch'), fps: 30 });
  const palm = { x: x + 70, y: f.y - 88 },
    orb = grow(sc, 'ko/still_orb', palm, 24, 150, 300);
  void sc.tw(orb, { angle: 360 }, 700);
  const sig = grow(sc, 'b32/ks_sigil', { x: f.x, y: f.y + 6 }, 80, 380, 340, { depth: 5 });
  const pull = at(c, bs.flat(), foes).map(id => {
    const v = sc.foe(id);
    void sc.tw(v.spr, { x: v.bx - (v.bx - f.bx) * 0.4 - 12, angle: -4 }, 380, 'Sine.easeInOut');
    return v;
  });
  sc.fx.motes(palm, 0xdfe8ff, 28, 'in', 420);
  await sc.wait(430);
  sc.screen.hitstop(140);
  for (let i = 0; i < bs.length; i++) {
    const ids = at(c, bs[i], foes),
      last = i === bs.length - 1,
      ctr = centroid(sc, ids);
    void sc.fx.pulse('b32/ks_cut', ctr.x, ctr.y, { w0: 200, w1: 520, ms: 220, rot: [-0.7, 0.6, -0.15, 1.25][i % 4] });
    void sc.fx.pulse('tf/fx_shock', palm.x, palm.y, { w0: 330, w1: 60, ms: 190, a: 0.7, tint: 0xdfe8ff });
    for (const id of ids) impact(sc, 'b32/ks_shards', sc.viewPos(id), 160);
    if (last) {
      orb.destroy();
      void sc.fx.pulse('ko/still_burst', ctr.x, ctr.y, { w0: 150, w1: 560, ms: 520 });
      quake(sc, { x: ctr.x, y: floor(sc, ids) }, 620, 0xdfe8ff, 640);
      sc.screen.camFlash(190, 225, 235, 255);
    }
    strike(sc, c, bs[i], last ? 0.014 : 0.005, last ? 400 : 120);
    await sc.wait(last ? 330 : 170);
  }
  for (const v of pull) void sc.tw(v.spr, { x: v.bx, angle: 0 }, 260);
  drop(sc, 260, sig);
  if (orb.active) orb.destroy();
  await retreat(sc, h, 260);
};

/* ------------------------------------------------------------------ Ren: pressure, ash and the fox */
/** Bloodstar Impact: Ren leaves the stage and comes back as a falling red star. */
const ren_r0: Move = async (sc, c, h, _sp, foes) => {
  const bs = beats(c.ab, c.maxIdx),
    ctr = centroid(sc, foes),
    gy = floor(sc, foes) - 6,
    g = { x: ctr.x, y: gy };
  const warn = grow(sc, 'ren/rs_ring', g, 60, 330, 700, { depth: 5 });
  await cast(h, 'Sphere', 24);
  quake(sc, { x: h.x, y: h.y + 4 }, 300, 0xff5040, 380);
  dust(sc, { x: h.x, y: h.y }, 240);
  sc.say(c.snd.release);
  await rise(sc, h, h.x + 130, -90, 330, 'Sphere');
  await sc.wait(140);
  const star = sc.fx.img('ren/rs_meteor', ctr.x - 330, -160, { w: 190, rot: 0.62 + Math.PI, depth: 37 });
  h.spr.setPosition(ctr.x - 330, -80);
  await Promise.all([
    sc.tw(star, { x: ctr.x - 40, y: gy - 120, scaleX: star.scaleX * 1.6, scaleY: star.scaleY * 1.6 }, 300, 'Cubic.easeIn'),
    sc.tw(h.spr, { x: ctr.x - 120, y: gy }, 300, 'Cubic.easeIn'),
  ]);
  h.airY = null;
  star.destroy();
  void h.play('Dive', { fps: 24 });
  void sc.fx.pulse('fox/nova_core', ctr.x - 30, gy - 40, { w0: 200, w1: 520, ms: 520, oy: 0.8 });
  quake(sc, g, 760, 0xff5040);
  dust(sc, g, 520);
  const crack = grow(sc, 'ren/rs_fissure', g, 150, 470, 160, { depth: 5 });
  sc.screen.camFlash(160, 255, 150, 120);
  sc.screen.hitstop(110);
  for (const id of foes) impact(sc, 'tf/hit_ren', sc.viewPos(id), 210);
  strike(sc, c, bs[0], 0.015, 420);
  await sc.wait(330);
  for (const b of bs.slice(1)) {
    for (const id of foes) {
      const p = feet(sc, id);
      void sc.fx.pulse('b33/af_erupt', p.x, p.y, { w0: 90, w1: 220, ms: 440, oy: 0.9, tint: 0xff7060 });
      const v = sc.foe(id);
      void sc.tw(v.spr, { y: v.by - 42 }, 120).then(() => sc.tw(v.spr, { y: v.by }, 180, 'Cubic.easeIn'));
    }
    strike(sc, c, b, 0.01, 300);
    await sc.wait(260);
  }
  drop(sc, 300, warn, crack);
  await retreat(sc, h, 280);
};
/** Crimson Nova Fist: the whole fox pours into one fist; three pressure blows, then it detonates. */
const ren_v1: Move = async (sc, c, h, _sp, foes) => {
  const bs = beats(c.ab, c.maxIdx),
    f = sc.foe(foes[0]);
  await h.play('NovaCharge', { stopAt: 7, fps: 16 });
  const fist = hand(h, 'BasicPunch'),
    nova = grow(sc, 'fox/nova_orb', { x: fist.x - 24, y: fist.y }, 18, 170, 620);
  const crack = grow(sc, 'ren/rs_fissure', { x: h.x, y: h.y + 6 }, 60, 330, 620, { depth: 5 });
  sc.fx.motes(fist, 0xff6a4a, 26, 'in', 600);
  sc.screen.shake(620, 0.004);
  await sc.wait(640);
  sc.say(MOMENT.dash);
  const paw = grow(sc, 'fox/paw_only', { x: h.x - 40, y: h.y - 150 }, 80, 260, 200, { depth: 24 });
  void h.play('Dash', { fps: 34, stopAt: 6 });
  const x = f.x - 100 - f.cfg.w * 0.25;
  sc.fx.streak(h.chest, f.center, { w: 120, tint: 0xff5a40, ms: 260 });
  await Promise.all([
    sc.tw(h.spr, { x, y: f.y + 6 }, 170, 'Cubic.easeIn'),
    sc.tw(nova, { x: x + 50, y: f.y - 90, scaleX: nova.scaleX * 0.5, scaleY: nova.scaleY * 0.5 }, 170, 'Cubic.easeIn'),
    sc.tw(paw, { x: f.x - 50, y: f.y - 110 }, 170, 'Cubic.easeIn'),
  ]);
  nova.destroy();
  for (let i = 0; i < bs.length - 1; i++) {
    void h.play('BasicPunch', { fps: 44, stopAt: 9 });
    await sc.wait(85);
    const ids = at(c, bs[i], foes);
    for (const id of ids) {
      const p = sc.viewPos(id);
      void sc.fx.pulse('tf/hit_ren', p.x - 20 + i * 14, p.y + (i - 1) * 24, { w0: 80, w1: 200, ms: 220, rot: i });
    }
    sc.say(c.snd.swing);
    strike(sc, c, bs[i], 0.007, 120);
    await sc.wait(130);
  }
  drop(sc, 160, paw);
  const fin = bs[bs.length - 1];
  await h.play('Lunge', { fps: 22, stopAt: 3 });
  sc.screen.hitstop(170);
  const ids = at(c, fin, foes),
    ctr = centroid(sc, ids);
  void sc.fx.pulse('fox/nova_core', ctr.x, ctr.y, { w0: 170, w1: 640, ms: 620 });
  void sc.fx.pulse('b32/rf_front', ctr.x, ctr.y, { w0: 200, w1: 520, ms: 420 });
  quake(sc, { x: ctr.x, y: floor(sc, ids) }, 720, 0xff5a40);
  sc.screen.camFlash(180, 255, 170, 130);
  for (const id of ids) {
    const v = sc.foe(id);
    impact(sc, 'ren/rs_impact', sc.viewPos(id), 220);
    void sc.tw(v.spr, { x: v.bx + 60, angle: 9 }, 180).then(() => sc.tw(v.spr, { x: v.bx, angle: 0 }, 300));
  }
  strike(sc, c, fin, 0.016, 460);
  await sc.wait(440);
  drop(sc, 260, crack);
  await retreat(sc, h, 280);
};
/** Ashen Cataclysm: the light is swallowed, a giant ember fox rises behind Ren and bites across the whole field; the ground erupts under each foe. */
const ren_r2: Move = async (sc, c, h, _sp, foes) => {
  const bs = beats(c.ab, c.maxIdx),
    ctr = centroid(sc, foes);
  const sun = grow(sc, 'b33/af_core', { x: h.x + 10, y: h.y - 150 }, 60, 400, 700, { depth: 22 });
  sc.fx.motes(h.chest, 0xff9a50, 30, 'in', 700);
  await cast(h, 'Pound', 20);
  quake(sc, { x: h.x, y: h.y + 4 }, 520, 0xff8a40);
  for (const id of foes)
    void sc.fx.pulse('b33/af_crater', sc.viewPos(id).x, feet(sc, id).y, { w0: 60, w1: 230, ms: 900, a: 0.9, depth: 5 });
  const fox = grow(sc, 'b33/ef_head', { x: h.x - 30, y: h.y - 190 }, 90, 470, 480, { depth: 23, a: 1 });
  sc.say(c.snd.release);
  await sc.wait(520);
  await cast(h, 'Beam', 26);
  fox.setDepth(37);
  await sc.tw(fox, { x: ctr.x - 80, y: ctr.y - 40, scaleX: fox.scaleX * 1.25, scaleY: fox.scaleY * 1.25 }, 330, 'Cubic.easeIn');
  fox.setTexture('b33/ef_jaw');
  sc.screen.hitstop(130);
  sc.screen.camFlash(170, 255, 180, 110);
  for (const id of foes) impact(sc, 'tf/hit_ren', sc.viewPos(id), 230);
  strike(sc, c, bs[0], 0.014, 380);
  void sc.tw(fox, { x: fox.x + 210, alpha: 0 }, 420).then(() => fox.destroy());
  await sc.wait(420);
  for (const b of bs.slice(1)) {
    sc.say(c.snd.tail);
    for (const id of foes) {
      const p = feet(sc, id);
      void sc.fx.pulse('b33/af_erupt', p.x, p.y + 10, { w0: 140, w1: 330, ms: 620, oy: 0.92 });
      quake(sc, p, 300, 0xff8a40);
    }
    sc.screen.camFlash(140, 255, 150, 90);
    strike(sc, c, b, 0.013, 420);
    await sc.wait(300);
  }
  if (!sc.reducedEffects)
    for (const id of foes) {
      const p = sc.viewPos(id);
      void sc.fx.pulse('b33/af_cinders', p.x, p.y - 20, { w0: 120, w1: 240, ms: 700, a: 0.85 });
    }
  drop(sc, 360, sun);
  await sc.wait(360);
};

/* ------------------------------------------------------------------ Sora: crystal and constellation */
/** Zero Horizon: a line of light splits the stage and everything on it falls toward one point. */
const sora_r0: Move = async (sc, c, h, _sp, foes) => {
  const bs = beats(c.ab, c.maxIdx),
    ctr = centroid(sc, foes),
    y = ctr.y - 20;
  const line = sc.fx.beam({ x: viewLeft() - 80, y }, { x: viewRight() + 80, y }, { h: 16, tint: 0x8ad0ff, a: 0.95 });
  void sc.tw(line, { scaleY: line.scaleY * 4 }, 600);
  await cast(h, 'Sphere', 20);
  await Promise.all(
    Array.from({ length: 12 }, (_, i) =>
      sc
        .wait(i * 28)
        .then(() =>
          sc.fx.fly('sora/sm_needle', { x: i % 2 ? viewRight() + 40 : viewLeft() - 40, y: y + ((i % 5) - 2) * 14 }, ctr, 260, { w: 130 }),
        ),
    ),
  );
  const orb = grow(sc, 'phx/astral_orb', ctr, 40, 240, 300);
  sc.fx.motes(ctr, 0x8ad0ff, 26, 'in', 460);
  for (const id of foes) {
    const v = sc.foe(id);
    void sc.tw(v.spr, { x: v.bx + (ctr.x - v.bx) * 0.3, y: v.by - 18 }, 440, 'Sine.easeInOut');
  }
  await sc.wait(460);
  await sc.tw(orb, { scaleX: orb.scaleX * 0.25, scaleY: orb.scaleY * 0.25 }, 190, 'Cubic.easeIn');
  sc.screen.hitstop(120);
  sc.say(c.snd.release);
  for (let i = 0; i < bs.length; i++) {
    const last = i === bs.length - 1;
    void sc.fx.pulse('tf/fx_shock', ctr.x, ctr.y, { w0: 60, w1: 420 + i * 120, ms: 340, tint: 0x8ad0ff });
    void sc.fx.pulse('sora/sl_vortex', ctr.x, ctr.y, { w0: 150, w1: 260 + i * 70, ms: 300, rot: i });
    for (const id of at(c, bs[i], foes)) impact(sc, 'tf/hit_sora', sc.viewPos(id), 150);
    strike(sc, c, bs[i], last ? 0.012 : 0.006, last ? 340 : 140);
    await sc.wait(last ? 220 : 150);
  }
  orb.destroy();
  void sc.fx.pulse('phx/collapse_burst', ctr.x, ctr.y, { w0: 200, w1: 620, ms: 520 });
  sc.screen.camFlash(150, 180, 220, 255);
  drop(sc, 260, line);
  for (const id of foes) {
    const v = sc.foe(id);
    void sc.tw(v.spr, { x: v.bx, y: v.by }, 300);
  }
  await sc.wait(380);
};
/** Astral Devastation: five stars are drawn into a figure over the targets; each fires, then all of them fall at once. */
const sora_v1: Move = async (sc, c, h, _sp, foes) => {
  const bs = beats(c.ab, c.maxIdx),
    ctr = centroid(sc, foes),
    nodes: Pt[] = [
      { x: -190, y: -170 },
      { x: -70, y: -290 },
      { x: 60, y: -190 },
      { x: 170, y: -300 },
      { x: 240, y: -150 },
    ].map(o => ({ x: Math.min(SW - 60, ctr.x + o.x), y: Math.max(70, ctr.y + o.y) }));
  await cast(h, 'Sphere', 20);
  const stars: Phaser.GameObjects.Sprite[] = [];
  for (let i = 0; i < nodes.length; i++) {
    sc.fx.streak(i ? nodes[i - 1] : hand(h), nodes[i], { w: 26, tint: 0x8ad0ff, ms: 900 });
    stars.push(grow(sc, 'b32/sc_star', nodes[i], 20, 120, 220));
    sc.say(c.snd.swing);
    await sc.wait(110);
  }
  const diagram = grow(sc, 'phx/mark_sigil', { x: ctr.x, y: floor(sc, foes) - 6 }, 80, 360, 300, { depth: 5 });
  await sc.wait(160);
  for (let i = 0; i < bs.length - 1; i++) {
    const ids = at(c, bs[i], foes),
      n = nodes[i % nodes.length];
    await Promise.all(
      ids.map(id => {
        const p = sc.viewPos(id);
        sc.fx.streak(n, p, { w: 44, tint: 0xbfe6ff, ms: 210 });
        return sc.fx.fly('sora/sm_needle', n, p, 130, { w: 170 });
      }),
    );
    for (const id of ids) impact(sc, 'tf/hit_sora', sc.viewPos(id), 140);
    sc.say(c.snd.release);
    strike(sc, c, bs[i], 0.006, 130);
    await sc.wait(70);
  }
  const fin = bs[bs.length - 1],
    core = { x: ctr.x, y: ctr.y - 200 };
  await Promise.all(stars.map(s => sc.tw(s, { x: core.x, y: core.y }, 280, 'Cubic.easeIn')));
  stars.forEach(s => s.destroy());
  const nova = grow(sc, 'phx/astral_orb', core, 80, 260, 180);
  await sc.wait(190);
  await sc.tw(nova, { y: ctr.y }, 200, 'Cubic.easeIn');
  nova.destroy();
  sc.screen.hitstop(150);
  void sc.fx.pulse('phx/astral_burst', ctr.x, ctr.y, { w0: 220, w1: 620, ms: 560 });
  void sc.fx.pulse('phx/collapse_burst', ctr.x, ctr.y, { w0: 180, w1: 480, ms: 460 });
  quake(sc, { x: ctr.x, y: floor(sc, foes) }, 700, 0x8ad0ff);
  sc.screen.camFlash(180, 190, 225, 255);
  strike(sc, c, fin, 0.015, 420);
  await sc.wait(380);
  drop(sc, 260, diagram);
};
/** Eventide Judgment: the phoenix unfurls over Sora, feathers rain on every foe, then it dives through them as a falling dusk. */
const sora_r2: Move = async (sc, c, h, _sp, foes) => {
  const bs = beats(c.ab, c.maxIdx),
    ctr = centroid(sc, foes);
  const diagram = grow(sc, 'b34/sf_diagram', { x: ctr.x, y: 200 }, 100, 520, 600, { depth: 22, a: 0.9 });
  await cast(h, 'Beam', 20);
  const bird = sc.fx.img('b34/ph_front', h.x, h.y - 170, { w: 430, a: 0, depth: 24 }),
    sx = bird.scaleX;
  bird.setScale(sx * 0.15, sx * 0.7);
  sc.say(c.snd.release);
  sc.fx.motes({ x: h.x, y: h.y - 170 }, 0xffd0f0, 30, 'out', 700);
  await sc.tw(bird, { alpha: 1, scaleX: sx, scaleY: sx, y: h.y - 200 }, 460, 'Back.easeOut');
  await cast(h, 'Sphere', 28);
  await Promise.all(
    foes.flatMap((id, i) =>
      [0, 1, 2].map(k =>
        sc.wait(k * 70 + i * 30).then(() => {
          const p = sc.viewPos(id);
          return sc.fx.fly('b34/sf_feather', { x: p.x - 190 + k * 60, y: -40 }, { x: p.x + (k - 1) * 20, y: p.y }, 260, { w: 130 });
        }),
      ),
    ),
  );
  for (const id of foes) {
    impact(sc, 'b34/sf_burst', sc.viewPos(id), 210);
    void sc.fx.pulse('b34/sf_node', sc.viewPos(id).x, feet(sc, id).y, { w0: 80, w1: 220, ms: 500, depth: 5 });
  }
  strike(sc, c, bs[0], 0.01, 280);
  await sc.wait(320);
  await sc.tw(bird, { y: bird.y - 60, scaleY: sx * 1.18 }, 220);
  sc.say(c.snd.tail);
  await sc.tw(bird, { x: ctr.x, y: ctr.y - 20, scaleX: sx * 1.3, scaleY: sx * 0.9 }, 280, 'Cubic.easeIn');
  sc.screen.hitstop(150);
  void sc.fx.pulse('b34/sf_nova', ctr.x, ctr.y, { w0: 200, w1: 860, ms: 620 });
  void sc.fx.pulse('tf/fx_perfect', ctr.x, ctr.y, { w0: 200, w1: 640, ms: 460, tint: 0xffd0f0 });
  sc.screen.camFlash(200, 255, 215, 245);
  for (const id of foes) quake(sc, feet(sc, id), 330, 0xffc0ee);
  for (const b of bs.slice(1)) {
    for (const id of foes) impact(sc, 'tf/hit_sora', sc.viewPos(id), 180);
    strike(sc, c, b, 0.014, 420);
  }
  void sc.tw(bird, { alpha: 0, y: bird.y + 60 }, 420).then(() => bird.destroy());
  await sc.wait(460);
  drop(sc, 300, diagram);
};

/* ------------------------------------------------------------------ Vex: rift, mirror and void */
/** Oathbreaker Seal: a seal is stamped over every foe, chained to Vex's blade; at the word they all close. */
const vex_r0: Move = async (sc, c, h, _sp, foes) => {
  const bs = beats(c.ab, c.maxIdx),
    seals: Phaser.GameObjects.Sprite[] = [],
    marks: Phaser.GameObjects.Sprite[] = [];
  await cast(h, 'Sphere', 18);
  for (const id of foes) {
    const p = sc.viewPos(id),
      g = feet(sc, id);
    marks.push(grow(sc, 'vg/r_seal', g, 60, 210, 260, { depth: 5 }));
    const s = sc.fx.img('b32/vv_seal', p.x, p.y - 260, { w: 190, a: 0 });
    seals.push(s);
    sc.fx.streak(hand(h), p, { w: 26, tint: 0xc090ff, ms: 800 });
    void sc.tw(s, { y: p.y - 12, alpha: 1, angle: 180 }, 260, 'Cubic.easeIn');
    sc.say(c.snd.swing);
    await sc.wait(180);
  }
  await sc.wait(260);
  for (const s of seals) void sc.tw(s, { scaleX: s.scaleX * 0.3, scaleY: s.scaleY * 0.3, angle: 360 }, 200, 'Cubic.easeIn');
  await sc.wait(210);
  sc.screen.hitstop(140);
  sc.say(c.snd.release);
  for (const id of foes) {
    const p = sc.viewPos(id);
    void sc.fx.pulse('b32/vv_tear', p.x, p.y, { w0: 80, w1: 250, ms: 420 });
    impact(sc, 'tf/hit_vex', p, 210);
    quake(sc, feet(sc, id), 260, 0xa060ff);
  }
  sc.screen.camFlash(140, 200, 160, 255);
  for (const b of bs) strike(sc, c, b, 0.01, 320);
  await sc.wait(360);
  drop(sc, 260, ...seals, ...marks);
};
/** Abyssal Fang: Vex steps into a rift, cuts from the far side twice, and the abyss itself bites upward. */
const vex_v1: Move = async (sc, c, h, _sp, foes) => {
  const bs = beats(c.ab, c.maxIdx),
    f = sc.foe(foes[0]),
    ctr = centroid(sc, foes);
  const gate = grow(sc, 'vg/r_portal', { x: h.x + 70, y: h.y - 90 }, 30, 150, 300, { depth: 24 });
  await cast(h, 'VCharge', 18);
  sc.say(c.snd.release);
  const exit = grow(sc, 'vg/r_portal', { x: Math.min(SW - 90, f.x + 150), y: f.y - 90 }, 30, 180, 260);
  await sc.tw(h.spr, { x: gate.x, alpha: 0 }, 180, 'Cubic.easeIn');
  await sc.wait(130);
  for (let i = 0; i < bs.length - 1; i++) {
    const back = i % 2 === 0,
      from = back ? exit.x : f.x - 190,
      to = back ? f.x - 150 : Math.min(SW - 100, f.x + 150);
    h.spr.setPosition(from, f.y + 6).setFlipX(back);
    void h.play('VRelease', { fps: 30 });
    await sc.tw(h.spr, { alpha: 1 }, 50);
    void sc.tw(h.spr, { x: to }, 150, 'Cubic.easeInOut');
    sc.fx.ghost(h, 260, 0xa070ff);
    const ids = at(c, bs[i], foes),
      p = centroid(sc, ids);
    void sc.fx.pulse('vg/r_slash', p.x, p.y, { w0: 150, w1: 360, ms: 240, rot: back ? -0.5 : 0.6 });
    void sc.fx.pulse('tf/hit_vex', p.x, p.y, { w0: 110, w1: 250, ms: 240, rot: back ? 0 : 1.5 });
    sc.say(c.snd.swing);
    await sc.wait(75);
    strike(sc, c, bs[i], 0.007, 120);
    await sc.wait(100);
    await sc.tw(h.spr, { alpha: 0 }, 60);
  }
  h.spr.setFlipX(false).setPosition(f.x - 160 - f.cfg.w * 0.2, f.y + 6);
  void sc.tw(h.spr, { alpha: 1 }, 120);
  await cast(h, 'VRelease', 22);
  const maw = { x: ctr.x - 30, y: floor(sc, foes) + 40 },
    fang = sc.fx.img('vg/r_fang', maw.x, maw.y, { w: 120, rot: -1.45, a: 0, depth: 37 });
  sc.say(c.snd.tail);
  await sc.tw(fang, { y: ctr.y - 60, alpha: 1, scaleX: fang.scaleX * 3.2, scaleY: fang.scaleY * 3.2 }, 210, 'Cubic.easeOut');
  sc.screen.hitstop(150);
  const fin = bs[bs.length - 1];
  for (const id of at(c, fin, foes)) {
    impact(sc, 'vg/r_fangcut', sc.viewPos(id), 260);
    const v = sc.foe(id);
    void sc.tw(v.spr, { y: v.by - 50 }, 130).then(() => sc.tw(v.spr, { y: v.by }, 220, 'Cubic.easeIn'));
  }
  void sc.fx.pulse('b32/vv_flash', ctr.x, ctr.y, { w0: 200, w1: 560, ms: 420 });
  quake(sc, { x: ctr.x, y: floor(sc, foes) }, 640, 0xa060ff);
  sc.screen.camFlash(160, 190, 150, 255);
  strike(sc, c, fin, 0.015, 420);
  await sc.tw(fang, { alpha: 0, y: fang.y - 40 }, 300);
  fang.destroy();
  drop(sc, 240, gate, exit);
  await retreat(sc, h, 260);
};
/** Event Horizon: a black core opens, drags the field into it while Vex's reflections cut from every side, then it folds shut and bursts. */
const vex_v2: Move = async (sc, c, h, _sp, foes) => {
  const bs = beats(c.ab, c.maxIdx),
    ids = at(c, bs.flat(), foes),
    ctr = centroid(sc, ids),
    eye = { x: ctr.x, y: ctr.y - 30 };
  await cast(h, 'VCharge', 18);
  const ball = grow(sc, 'vg/v_core', hand(h, 'VRelease'), 20, 90, 260);
  await sc.wait(200);
  await cast(h, 'VRelease', 24);
  await sc.tw(ball, { x: eye.x, y: eye.y }, 280, 'Cubic.easeIn');
  ball.destroy();
  const core = grow(sc, 'vg/v_core', eye, 80, 430, 420),
    ring = grow(sc, 'tf/fx_shock', eye, 560, 220, 600, { tint: 0xdfe8ff, a: 0.7 });
  void sc.tw(core, { angle: -220 }, 1500, 'Linear');
  sc.say(c.snd.release);
  sc.fx.motes(eye, 0xdfe8ff, 34, 'in', 700);
  const pulled = ids.map(id => {
    const v = sc.foe(id);
    void sc.tw(v.spr, { x: v.bx + (eye.x - v.bx) * 0.45, y: v.by - 34, angle: v.bx < eye.x ? 10 : -10 }, 480, 'Sine.easeInOut');
    return v;
  });
  await sc.wait(360);
  const sides: Pt[] = [
    { x: -230, y: 40 },
    { x: 220, y: 60 },
    { x: -60, y: -150 },
    { x: 120, y: -110 },
  ];
  for (let i = 0; i < bs.length - 1; i++) {
    const o = sides[i % sides.length],
      g = sc.fx.copyOf(h, eye.x + o.x, eye.y + o.y + 90, 0xc0a8ff, 0);
    g.setFlipX(o.x > 0).setDepth(36);
    await sc.tw(g, { alpha: 0.75 }, 60);
    void sc.tw(g, { x: eye.x - o.x * 0.5, y: eye.y - o.y * 0.3 + 90, alpha: 0 }, 220, 'Cubic.easeIn').then(() => g.destroy());
    await sc.wait(80);
    void sc.fx.pulse('vg/v_cut', eye.x, eye.y, { w0: 150, w1: 360, ms: 200, rot: Math.atan2(-o.y, -o.x) });
    sc.say(c.snd.swing);
    strike(sc, c, bs[i], 0.006, 120);
    await sc.wait(130);
  }
  const shut = grow(sc, 'vg/v_implode', eye, 460, 120, 240);
  await sc.tw(core, { scaleX: 0.02, scaleY: 0.02 }, 230, 'Cubic.easeIn');
  core.destroy();
  ring.destroy();
  await sc.wait(90);
  sc.screen.hitstop(190);
  shut.destroy();
  sc.say(c.snd.tail);
  void sc.fx.pulse('vg/v_erupt', eye.x, eye.y, { w0: 220, w1: 700, ms: 640 });
  void sc.fx.pulse('tf/fx_perfect', eye.x, eye.y, { w0: 160, w1: 640, ms: 420, tint: 0xdfe8ff });
  quake(sc, { x: eye.x, y: floor(sc, ids) }, 760, 0xdfe8ff);
  sc.screen.camFlash(220, 225, 215, 255);
  strike(sc, c, bs[bs.length - 1], 0.016, 460);
  for (const v of pulled) void sc.tw(v.spr, { x: v.bx, y: v.by, angle: 0 }, 300, 'Back.easeOut');
  await sc.wait(480);
};

/* ------------------------------------------------------------------ Astra: gravity, orbit and weight */
/** Event Horizon: a horizon opens over the field and drags every foe toward it while crescents cut, then it folds shut in one shock. */
const astra_r0: Move = async (sc, c, h, _sp, foes) => {
  const bs = beats(c.ab, c.maxIdx),
    ctr = centroid(sc, foes),
    eye = { x: ctr.x, y: ctr.y - 30 };
  await cast(h, 'Sphere', 16);
  const ring = grow(sc, 'ax/well_ring', eye, 60, 420, 420, { depth: 23 }),
    core = grow(sc, 'ax/well_core', eye, 40, 190, 360);
  void sc.tw(ring, { angle: 220 }, 1300, 'Linear');
  sc.say(c.snd.release);
  sc.fx.motes(eye, 0x9fe0d8, 28, 'in', 600);
  const held = foes.map(id => {
    const f = sc.foe(id);
    void sc.tw(f.spr, { x: f.bx + (eye.x - f.bx) * 0.4, y: f.by - 30 }, 420, 'Sine.easeInOut');
    return f;
  });
  await sc.wait(480);
  for (let i = 0; i < bs.length - 1; i++) {
    for (const id of at(c, bs[i], foes)) impact(sc, 'ax/impact', sc.viewPos(id), 170);
    sc.say(c.snd.swing);
    strike(sc, c, bs[i], 0.008, 140);
    await sc.wait(110);
  }
  sc.screen.hitstop(150);
  sc.screen.camFlash(160, 200, 255, 240);
  void sc.fx.pulse('ax/crush_ring', eye.x, eye.y, { w0: 120, w1: 560, ms: 480 });
  quake(sc, { x: eye.x, y: floor(sc, foes) }, 520, 0x7fe0d6);
  strike(sc, c, bs[bs.length - 1], 0.012, 380);
  for (const f of held) void sc.tw(f.spr, { x: f.bx, y: f.by }, 260, 'Back.easeOut');
  drop(sc, 260, ring, core);
  await sc.wait(320);
};
/** Dominion Verdict: four blades take their places around the condemned foe, then close on it together. */
const astra_v1: Move = async (sc, c, h, _sp, foes) => {
  const bs = beats(c.ab, c.maxIdx),
    id = foes[0],
    p = sc.viewPos(id),
    g = feet(sc, id);
  await cast(h, 'Ult', 18);
  const ring = grow(sc, 'ax/well_ring', g, 60, 300, 300, { depth: 5 }),
    blades = [0, 1, 2, 3].map(i => {
      const a = (i * Math.PI) / 2 + 0.4;
      return sc.fx.img('ax/orbit_blade', p.x + Math.cos(a) * 190, p.y + Math.sin(a) * 100 - 30, {
        w: 90,
        a: 0,
        depth: 37,
        rot: a + Math.PI / 2,
      });
    });
  sc.say(c.snd.release);
  for (const b of blades) {
    sc.fx.streak(hand(h), { x: b.x, y: b.y }, { w: 24, tint: 0x9fe0d8, ms: 220 });
    void sc.tw(b, { alpha: 1 }, 180);
  }
  await sc.wait(320);
  for (let i = 0; i < bs.length - 1; i++) {
    impact(sc, 'ax/impact', p, 190);
    sc.say(c.snd.swing);
    strike(sc, c, bs[i], 0.008, 140);
    await sc.wait(130);
  }
  await Promise.all(blades.map(b => sc.tw(b, { x: p.x, y: p.y - 30 }, 170, 'Cubic.easeIn')));
  drop(sc, 120, ...blades);
  sc.screen.hitstop(190);
  sc.screen.camFlash(180, 215, 255, 245);
  void sc.fx.pulse('ax/crush_ring', p.x, p.y, { w0: 100, w1: 520, ms: 440 });
  void sc.fx.pulse('ax/x_rays', p.x, p.y, { w0: 120, w1: 480, ms: 400 });
  quake(sc, g, 560, 0x7fe0d6);
  const fin = bs[bs.length - 1];
  for (const t of at(c, fin, foes)) impact(sc, 'tf/hit_astra', sc.viewPos(t), 240);
  strike(sc, c, fin, 0.016, 460);
  drop(sc, 280, ring);
  await sc.wait(320);
};
/** Empress's Decree: a throne of light opens above the field and the sky is let down on one foe. */
const astra_v2: Move = async (sc, c, h, _sp, foes) => {
  const bs = beats(c.ab, c.maxIdx),
    id = foes[0],
    p = sc.viewPos(id),
    g = feet(sc, id);
  await cast(h, 'Ult', 18);
  const dark = sc.add
    .rectangle(PX(SW / 2), PY(SH / 2), VW * 1.4, VH * 1.4, 0x03060a, 0)
    .setDepth(20.5)
    .setScrollFactor(0);
  void sc.tw(dark, { fillAlpha: sc.reducedEffects ? 0.2 : 0.55 }, 360);
  for (const x of foes) sc.screen.spot.add(x);
  const throne = grow(sc, 'ax/halo', { x: p.x, y: 120 }, 80, 360, 420, { depth: 23, tint: 0xffc94a });
  void sc.tw(throne, { angle: 120 }, 1200, 'Linear');
  sc.fx.motes({ x: p.x, y: 140 }, 0xffc94a, 36, 'in', 600);
  await sc.wait(520);
  sc.say(c.snd.release);
  const pillar = grow(sc, 'ax/x_pillar', { x: p.x, y: g.y + 10 }, 60, 200, 220, { oy: 0.95, depth: 36 });
  for (let i = 0; i < bs.length - 1; i++) {
    impact(sc, 'ax/x_shards', p, 220);
    sc.say(c.snd.swing);
    strike(sc, c, bs[i], 0.009, 150);
    await sc.wait(170);
  }
  const fin = bs[bs.length - 1];
  sc.screen.hitstop(240);
  sc.screen.camFlash(280, 255, 235, 170);
  void sc.fx.pulse('ax/x_halo_burst', p.x, p.y, { w0: 180, w1: 760, ms: 600 });
  void sc.fx.pulse('ax/crush_ring', p.x, p.y, { w0: 140, w1: 700, ms: 560 });
  quake(sc, g, 780, 0xffc94a);
  for (const t of at(c, fin, foes)) impact(sc, 'tf/hit_astra', sc.viewPos(t), 280);
  strike(sc, c, fin, 0.019, 520);
  drop(sc, 300, throne, pillar);
  void sc.tw(dark, { fillAlpha: 0 }, 420).then(() => dark.destroy());
  await sc.wait(360);
  sc.screen.spot.clear();
};

export const FINISHER_MOVES: Record<Exclude<FinisherId, SignatureId | ArtId>, Move> = {
  kai_r0,
  kai_v1,
  kai_r2,
  kai_e2,
  kai_v3,
  ren_r0,
  ren_v1,
  ren_r2,
  sora_r0,
  sora_v1,
  sora_r2,
  vex_r0,
  vex_v1,
  vex_v2,
  astra_r0,
  astra_v1,
  astra_v2,
};
