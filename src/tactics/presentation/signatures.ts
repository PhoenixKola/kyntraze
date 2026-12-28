/** The remaining signatures and great techniques, each with its own staging: together with finishers.ts every kit's signature and strongest technique has a sequence of its own. */
import { PX, PY, SH, SW, VH, VW } from './views';
import type { BattleScene } from './BattleScene';
import { beats, cast, centroid, coil, feet, impact, retreat, type Move, type Pt } from './moves';
import { at, drop, dust, grow, quake, rise, strike } from './finishers';
import type { SignatureId } from './timeline';

const floorOf = (sc: BattleScene, ids: string[]) => Math.max(...ids.map(id => sc.viewPos(id).y + 70));

/** Thunderstar Breaker: Kai takes the storm into one fist high above the field, falls through the target in two crossing bolts and ends it with a thunderclap. */
export const kai_v2: Move = async (sc, c, h, _sp, foes) => {
  const bs = beats(c.ab, c.maxIdx),
    f = sc.foe(foes[0]),
    x = f.x - 96 - f.cfg.w * 0.2;
  await coil(h);
  sc.say(c.snd.charge);
  quake(sc, { x: h.x, y: h.y + 4 }, 340, 0xffc040, 380);
  dust(sc, { x: h.x, y: h.y }, 230);
  const sky = { x: (h.bx + f.x) / 2, y: 150 };
  await rise(sc, h, sky.x, sky.y + 110, 300, 'Uppercut');
  const star = grow(sc, 'ko/comet_orb', { x: sky.x + 40, y: sky.y }, 20, 170, 380);
  for (let i = 0; i < 5; i++) {
    void sc.fx.pulse('b32/kl_strike', sky.x + 40 + ((i * 73) % 200) - 100, sky.y - 40, { w0: 90, w1: 170, ms: 180, rot: (i - 2) * 0.35 });
    sc.say(c.snd.swing);
    sc.screen.shake(80, 0.004);
    await sc.wait(85);
  }
  const web = grow(sc, 'b32/kl_web', { x: sky.x + 40, y: sky.y }, 80, 320, 160);
  sc.screen.hitstop(120);
  await sc.wait(150);
  drop(sc, 140, web);
  const passes: Pt[] = [
    { x, y: f.y + 6 },
    { x: Math.min(SW - 90, f.x + 150), y: f.y - 130 },
    { x, y: f.y + 6 },
  ];
  void h.play('Dash', { fps: 34, stopAt: 6 });
  sc.say(c.snd.release);
  for (let i = 0; i < bs.length - 1; i++) {
    const to = passes[i % passes.length],
      from = { x: h.x, y: h.y },
      ids = at(c, bs[i], foes),
      p = centroid(sc, ids);
    sc.fx.streak({ x: from.x, y: from.y - 70 }, { x: to.x + 40, y: to.y - 70 }, { w: 120, tint: 0xffd060, ms: 240 });
    sc.fx.ghost(h, 260, 0xffd060);
    await Promise.all([sc.tw(h.spr, { x: to.x, y: to.y }, 110, 'Cubic.easeIn'), sc.tw(star, { x: p.x, y: p.y }, 110, 'Cubic.easeIn')]);
    h.spr.setFlipX(i % 2 === 0 && i > 0);
    void sc.fx.pulse('b32/kl_fork', p.x, p.y, { w0: 160, w1: 420, ms: 230, rot: i % 2 ? 2.6 : 0.5 });
    for (const id of ids) impact(sc, 'tf/hit_kai', sc.viewPos(id), 150);
    strike(sc, c, bs[i], 0.008, 140);
    await sc.wait(120);
  }
  h.spr.setFlipX(false);
  h.airY = null;
  await sc.tw(h.spr, { x, y: f.y + 6 }, 90);
  await coil(h, 40);
  await sc.wait(80);
  void h.play('Uppercut', { fps: 30, stopAt: 11 });
  sc.screen.hitstop(170);
  const fin = bs[bs.length - 1],
    ids = at(c, fin, foes),
    p = centroid(sc, ids);
  star.destroy();
  sc.say(c.snd.tail);
  sc.screen.camFlash(190, 255, 230, 150);
  void sc.fx.pulse('b32/kl_web', p.x, p.y, { w0: 220, w1: 760, ms: 520 });
  void sc.fx.pulse('ko/comet_burst', p.x, p.y, { w0: 150, w1: 520, ms: 480 });
  quake(sc, { x: p.x, y: floorOf(sc, ids) }, 760, 0xffc040);
  for (const id of ids) void sc.fx.pulse('b32/kl_strike', sc.viewPos(id).x, sc.viewPos(id).y - 130, { w0: 130, w1: 230, ms: 300 });
  strike(sc, c, fin, 0.016, 460);
  await sc.wait(420);
  await retreat(sc, h, 280);
};
/** Instinct Reversal: Kai is gone before the first blow lands; a silver figure appears beside each foe in turn, and every figure strikes once more as he returns. */
export const kai_r3: Move = async (sc, c, h, _sp, foes) => {
  const bs = beats(c.ab, c.maxIdx),
    clips = ['BasicPunch', 'Kick', 'Uppercut', 'BasicPunch'],
    left: Phaser.GameObjects.Sprite[] = [];
  await coil(h, 26);
  await sc.wait(120);
  sc.say(c.snd.release);
  void sc.fx.pulse('b32/ks_sigil', h.x, h.y + 4, { w0: 120, w1: 380, ms: 420, depth: 5 });
  h.spr.setVisible(false);
  for (let i = 0; i < bs.length; i++) {
    const ids = at(c, bs[i], foes),
      v = sc.foe(ids[0]),
      side = i % 3 === 1 ? 1 : -1,
      x = Math.max(120, Math.min(SW - 80, v.x + side * (v.cfg.w * 0.35 + 78))),
      y = v.y + 6 - (i % 4 === 2 ? 80 : 0);
    sc.fx.streak({ x: h.spr.x, y: h.spr.y - 76 }, { x, y: y - 76 }, { w: 30, tint: 0xdfe8ff, ms: 160 });
    h.spr
      .setPosition(x, y)
      .setFlipX(side > 0)
      .setVisible(true);
    h.airY = v.y + 6;
    const clip = clips[i % clips.length];
    void h.play(clip, { fps: 46, stopAt: h.contact(clip) });
    await sc.wait(55);
    void sc.fx.pulse('b32/ks_cut', v.center.x, v.center.y, { w0: 100, w1: 340, ms: 190, rot: [-0.7, 0.8, -1.4, 0.2][i % 4] });
    for (const id of ids) impact(sc, 'b32/ks_shards', sc.viewPos(id), 130);
    sc.say(c.snd.swing);
    strike(sc, c, bs[i], 0.005, 90);
    await sc.wait(55);
    const g = sc.fx.copyOf(h, h.spr.x, h.spr.y, 0xdfe8ff, 0.55);
    g.setFlipX(side > 0);
    left.push(g);
    h.spr.setVisible(false);
  }
  h.spr.setPosition(h.bx, h.by).setFlipX(false).setVisible(true).setAlpha(0);
  h.airY = null;
  void sc.tw(h.spr, { alpha: 1 }, 160);
  void h.play('TxRecover', { fps: 16 });
  await sc.wait(220);
  sc.screen.hitstop(160);
  sc.say(c.snd.tail);
  const ids = foes,
    p = centroid(sc, ids);
  for (const g of left) void sc.tw(g, { x: p.x, y: p.y + 70, alpha: 0 }, 220, 'Cubic.easeIn').then(() => g.destroy());
  await sc.wait(210);
  void sc.fx.pulse('ko/still_burst', p.x, p.y, { w0: 140, w1: 520, ms: 480 });
  void sc.fx.pulse('tf/fx_cue_ring', p.x, p.y, { w0: 80, w1: 820, ms: 560, tint: 0xdfe8ff, ease: 'Cubic.easeOut' });
  sc.screen.camFlash(160, 220, 230, 255);
  sc.screen.shake(320, 0.011);
  await sc.wait(340);
  h.idle();
};
/** Crimson Catastrophe: two spirit fists the size of the field hammer the target in turn, then come together. */
export const ren_r1: Move = async (sc, c, h, _sp, foes) => {
  const bs = beats(c.ab, c.maxIdx),
    f = sc.foe(foes[0]),
    g = { x: f.x, y: f.y + 8 };
  await coil(h);
  sc.say(c.snd.charge);
  const crack = grow(sc, 'ren/rs_fissure', { x: h.x, y: h.y + 6 }, 80, 340, 420, { depth: 5 });
  const up = (side: number) =>
    grow(sc, side < 0 ? 'fox/fist_l' : 'fox/fist_r', { x: h.x + side * 130, y: h.y - 210 }, 60, 190, 360, { depth: 24 });
  const fists = [up(-1), up(1)];
  sc.screen.shake(420, 0.005);
  await sc.wait(440);
  void h.play('Pound', { fps: 22 });
  const park = (i: number): Pt => ({ x: f.x + (i ? 210 : -190), y: f.y - 290 });
  await Promise.all(fists.map((im, i) => sc.tw(im, { x: park(i).x, y: park(i).y }, 220, 'Sine.easeInOut')));
  for (let i = 0; i < bs.length - 1; i++) {
    const hand = fists[i % 2],
      ids = at(c, bs[i], foes),
      p = centroid(sc, ids),
      s0 = hand.scaleX;
    sc.say(c.snd.swing);
    await sc.tw(hand, { x: p.x + (i % 2 ? 40 : -40), y: p.y - 20, scaleX: s0 * 1.35, scaleY: hand.scaleY * 1.35 }, 100, 'Cubic.easeIn');
    void sc.fx.pulse('ren/rs_impact', p.x, p.y + 30, { w0: 110, w1: 300, ms: 240 });
    dust(sc, { x: p.x, y: p.y + 60 }, 300);
    for (const id of ids) impact(sc, 'tf/hit_ren', sc.viewPos(id), 160);
    strike(sc, c, bs[i], 0.01, 170);
    void sc.tw(hand, { x: park(i % 2).x, y: park(i % 2).y, scaleX: s0, scaleY: hand.scaleY / 1.35 }, 150, 'Sine.easeOut');
    await sc.wait(105);
  }
  await Promise.all(
    fists.map((im, i) =>
      sc.tw(im, { x: f.x + (i ? 320 : -300), y: f.y - 130, scaleX: im.scaleX * 1.35, scaleY: im.scaleY * 1.35 }, 280, 'Sine.easeOut'),
    ),
  );
  sc.say(c.snd.release);
  await sc.wait(90);
  await Promise.all(fists.map((im, i) => sc.tw(im, { x: f.x + (i ? 50 : -50), y: f.y - 70 }, 110, 'Cubic.easeIn')));
  sc.screen.hitstop(180);
  const fin = bs[bs.length - 1],
    ids = at(c, fin, foes),
    p = centroid(sc, ids);
  sc.say(c.snd.tail);
  sc.screen.camFlash(180, 255, 150, 110);
  void sc.fx.pulse('fox/nova_core', p.x, p.y, { w0: 190, w1: 640, ms: 600 });
  quake(sc, g, 820, 0xff5040);
  const pit = grow(sc, 'b32/rf_crater', g, 200, 460, 200, { depth: 5 });
  dust(sc, g, 520);
  strike(sc, c, fin, 0.017, 480);
  drop(sc, 220, ...fists);
  await sc.wait(460);
  drop(sc, 260, crack, pit);
  h.idle();
};
/** Eclipse Fang: the light dies, Ren crosses the field on a trail of burning tails, and the fox's jaws close. */
export const ren_v2: Move = async (sc, c, h, _sp, foes) => {
  const bs = beats(c.ab, c.maxIdx),
    f = sc.foe(foes[0]),
    x = f.x - 110 - f.cfg.w * 0.2;
  await coil(h, 14);
  sc.say(c.snd.charge);
  const tails = grow(sc, 'b33/ef_tails', { x: h.x - 70, y: h.y - 100 }, 90, 380, 560, { depth: 24 });
  const sun = grow(sc, 'b33/af_core', { x: h.x, y: h.y - 90 }, 60, 260, 560, { depth: 22 });
  sc.fx.motes(h.chest, 0xff9a50, 26, 'in', 560);
  sc.screen.shake(560, 0.004);
  await sc.wait(600);
  drop(sc, 200, sun);
  sc.say(c.snd.release);
  void h.play('Lunge', { fps: 24, stopAt: 8 });
  const paw = sc.fx.img('b33/ef_paw', h.x + 60, h.y - 90, { w: 280, depth: 37 });
  const stream = sc.fx.beam({ x: h.x - 60, y: h.y - 80 }, { x: f.x, y: f.y - 80 }, { h: 150, tint: 0xff7a30, a: 0.75 });
  await Promise.all([
    sc.tw(h.spr, { x, y: f.y + 6 }, 220, 'Cubic.easeIn'),
    sc.tw(paw, { x: f.x - 30, y: f.y - 90, scaleX: paw.scaleX * 1.3, scaleY: paw.scaleY * 1.3 }, 220, 'Cubic.easeIn'),
    sc.tw(tails, { x: x - 80, y: f.y - 100 }, 220, 'Cubic.easeIn'),
  ]);
  const first = at(c, bs[0], foes);
  for (const id of first) impact(sc, 'b33/af_claws', sc.viewPos(id), 300);
  dust(sc, { x: f.x, y: f.y }, 320);
  strike(sc, c, bs[0], 0.012, 260);
  await sc.tw(paw, { x: f.x + 150, alpha: 0 }, 200);
  paw.destroy();
  drop(sc, 240, stream);
  for (let i = 1; i < bs.length - 1; i++) {
    void h.play(i % 2 ? 'Hook' : 'Uppercut', { fps: 40, stopAt: 8 });
    await sc.wait(100);
    const ids = at(c, bs[i], foes),
      p = centroid(sc, ids);
    void sc.fx.pulse('b33/af_claws', p.x, p.y, { w0: 130, w1: 290, ms: 220, rot: i % 2 ? 0.7 : -0.7 });
    strike(sc, c, bs[i], 0.007, 120);
    await sc.wait(130);
  }
  const fin = bs[bs.length - 1],
    ids = at(c, fin, foes),
    p = centroid(sc, ids);
  const head = grow(sc, 'b33/ef_head', { x: p.x - 210, y: p.y - 70 }, 120, 400, 300, { depth: 37, a: 1 });
  await sc.wait(320);
  head.setTexture('b33/ef_jaw');
  sc.say(c.snd.tail);
  await sc.tw(head, { x: p.x - 10, y: p.y - 10, scaleX: head.scaleX * 1.25, scaleY: head.scaleY * 1.25 }, 130, 'Cubic.easeIn');
  sc.screen.hitstop(200);
  sc.screen.camFlash(200, 255, 170, 100);
  void sc.fx.pulse('b33/ef_jaw', p.x, p.y, { w0: 340, w1: 560, ms: 320, a: 0.9 });
  void sc.fx.pulse('b33/af_erupt', p.x, floorOf(sc, ids), { w0: 220, w1: 520, ms: 620, oy: 0.92 });
  quake(sc, { x: p.x, y: floorOf(sc, ids) }, 720, 0xff8a40);
  strike(sc, c, fin, 0.017, 480);
  await sc.wait(260);
  drop(sc, 300, head, tails);
  await sc.wait(220);
  await retreat(sc, h, 280);
};
/** Celestial Collapse: a blue singularity opens above the field, drags every foe off the floor and slams shut. */
export const sora_r1: Move = async (sc, c, h, _sp, foes) => {
  const bs = beats(c.ab, c.maxIdx),
    ctr = centroid(sc, foes),
    eye = { x: ctr.x, y: ctr.y - 150 };
  await coil(h);
  await cast(h, 'Sphere', 24);
  sc.say(c.snd.charge);
  const seed = sc.fx.img('phx/astral_orb', h.x + 60, h.y - 100, { w: 40 });
  await sc.tw(seed, { x: eye.x, y: eye.y }, 320, 'Sine.easeIn');
  seed.destroy();
  sc.say(c.snd.release);
  const vortex = grow(sc, 'phx/collapse_vortex', eye, 60, 520, 460),
    halo = grow(sc, 'tf/fx_shock', eye, 600, 260, 520, { tint: 0x7ac8ff, a: 0.75 });
  void sc.tw(halo, { angle: 260 }, 1400, 'Linear');
  sc.fx.motes(eye, 0x8ad0ff, 36, 'in', 700);
  const held = foes.map(id => {
    const v = sc.foe(id);
    void sc.tw(v.spr, { x: v.bx + (eye.x - v.bx) * 0.4, y: v.by - 90, angle: v.bx < eye.x ? 12 : -12 }, 560, 'Sine.easeInOut');
    return v;
  });
  await sc.wait(520);
  for (let i = 0; i < bs.length - 1; i++) {
    void sc.fx.pulse('tf/fx_shock', eye.x, eye.y, { w0: 520, w1: 90, ms: 220, a: 0.9, tint: 0xbfe6ff });
    for (const id of at(c, bs[i], foes)) {
      sc.fx.streak(eye, sc.viewPos(id), { w: 34, tint: 0x8ad0ff, ms: 200 });
      impact(sc, 'tf/hit_sora', sc.viewPos(id), 120);
    }
    sc.say(c.snd.swing);
    strike(sc, c, bs[i], 0.005, 120);
    await sc.wait(200);
  }
  await sc.tw(vortex, { scaleX: vortex.scaleX * 0.08, scaleY: vortex.scaleY * 0.08 }, 240, 'Cubic.easeIn');
  vortex.destroy();
  halo.destroy();
  await sc.wait(90);
  sc.screen.hitstop(190);
  sc.say(c.snd.tail);
  for (const v of held) void sc.tw(v.spr, { x: v.bx, y: v.by, angle: 0 }, 150, 'Cubic.easeIn');
  await sc.wait(150);
  void sc.fx.pulse('phx/collapse_burst', eye.x, eye.y + 80, { w0: 220, w1: 760, ms: 560 });
  sc.screen.camFlash(200, 180, 220, 255);
  for (const id of foes) {
    quake(sc, feet(sc, id), 320, 0x8ad0ff);
    dust(sc, feet(sc, id), 230);
  }
  strike(sc, c, bs[bs.length - 1], 0.016, 460);
  await sc.wait(440);
  h.idle();
};
/** Astral Rebirth: Sora comes apart into light, crosses the field as a phoenix, bursts and is born again where she stood. */
export const sora_v2: Move = async (sc, c, h, _sp, foes) => {
  const bs = beats(c.ab, c.maxIdx);
  await coil(h, 14);
  sc.say(c.snd.charge);
  sc.fx.motes(h.chest, 0xffd0f0, 30, 'in', 520);
  await cast(h, 'Sphere', 22);
  sc.fx.motes(h.chest, 0xfff0ff, 34, 'out', 620);
  void sc.tw(h.spr, { alpha: 0 }, 260);
  await sc.wait(200);
  const body = { x: h.x + 20, y: h.y - 130 },
    parts = (
      [
        ['b34/ph_wingback', -110, 10, 260],
        ['b34/ph_tail', -150, 60, 280],
        ['b34/ph_wingup', -30, -80, 240],
        ['b34/ph_head', 90, -50, 150],
      ] as const
    ).map(([k, dx, dy, w], i) => {
      const im = grow(sc, k, { x: body.x + dx, y: body.y + dy }, 30, w, 380, { depth: 36 + i * 0.1, a: 1 });
      return { im, dx, dy };
    });
  sc.say(c.snd.release);
  await sc.wait(420);
  const fly = (to: Pt, ms: number, ease: string) =>
    Promise.all(parts.map(p => sc.tw(p.im, { x: to.x + p.dx, y: to.y + p.dy }, ms, ease))).then(() => undefined);
  const wing = parts[2].im;
  void sc.tw(wing, { angle: 24 }, 260).then(() => sc.tw(wing, { angle: -16 }, 220));
  for (let i = 0; i < bs.length - 1; i++) {
    const ids = at(c, bs[i], foes),
      p = centroid(sc, ids),
      back = i % 2 === 1;
    await fly({ x: p.x + (back ? -120 : 90), y: p.y + (back ? -60 : 20) }, 190, 'Cubic.easeIn');
    for (const im of parts) im.im.setFlipX(false);
    void sc.fx.pulse('b34/sf_burst', p.x, p.y, { w0: 100, w1: 300, ms: 280 });
    void sc.fx.pulse('b34/sf_feather', p.x - 40, p.y + (i - 1) * 30, { w0: 160, w1: 280, ms: 240 });
    for (const id of ids) impact(sc, 'tf/hit_sora', sc.viewPos(id), 140);
    sc.say(c.snd.swing);
    strike(sc, c, bs[i], 0.007, 130);
    await sc.wait(90);
    await fly({ x: p.x + (back ? 150 : -190), y: p.y - 150 }, 170, 'Sine.easeOut');
  }
  const fin = bs[bs.length - 1],
    ids = at(c, fin, foes),
    p = centroid(sc, ids);
  await fly({ x: p.x, y: p.y - 220 }, 260, 'Sine.easeOut');
  await fly(p, 160, 'Cubic.easeIn');
  sc.screen.hitstop(200);
  drop(sc, 160, ...parts.map(x => x.im));
  sc.say(c.snd.tail);
  sc.screen.camFlash(220, 255, 215, 245);
  void sc.fx.pulse('b34/sf_nova', p.x, p.y, { w0: 220, w1: 900, ms: 640 });
  void sc.fx.pulse('b34/ph_front', p.x, p.y - 40, { w0: 160, w1: 520, ms: 560 });
  for (const id of ids) quake(sc, feet(sc, id), 340, 0xffc0ee);
  strike(sc, c, fin, 0.016, 460);
  await sc.wait(340);
  h.spr.setPosition(h.bx, h.by);
  void sc.fx.pulse('tf/fx_column', h.bx, h.by + 14, { w0: 120, w1: 240, ms: 620, a: 0.95, tint: 0xffd0f0, oy: 0.96, depth: 36 });
  sc.fx.motes({ x: h.bx + 8, y: h.by - 76 }, 0xffd0f0, 28, 'in', 420);
  await sc.tw(h.spr, { alpha: 1 }, 380);
  await h.play('TxRecover', { fps: 18 });
  h.idle();
};
/** Oath of Ruin: Vex drives the blade down and the oath runs under the field, breaking up beneath one foe after another, the last under all of them. */
export const vex_r1: Move = async (sc, c, h, _sp, foes) => {
  const bs = beats(c.ab, c.maxIdx),
    ctr = centroid(sc, foes),
    low = floorOf(sc, foes);
  await coil(h);
  sc.say(c.snd.charge);
  await cast(h, 'CastR', 18);
  sc.say(c.snd.release);
  quake(sc, { x: h.x + 30, y: h.y + 4 }, 300, 0xa060ff, 360);
  sc.fx.streak({ x: h.x + 40, y: h.y }, { x: ctr.x, y: low - 20 }, { w: 60, tint: 0xa060ff, ms: 520 });
  const seals = foes.map(id => grow(sc, 'vg/r_seal', feet(sc, id), 50, 230, 360, { depth: 5 }));
  await sc.wait(320);
  for (let i = 0; i < bs.length - 1; i++) {
    const ids = at(c, bs[i], foes),
      t = ids[i % ids.length],
      g = feet(sc, t);
    const pillar = grow(sc, 'vg/r_pillar', { x: g.x, y: g.y + 14 }, 60, 150, 150, { oy: 0.95, depth: 36 });
    void sc.fx.pulse('vg/r_crack', g.x, g.y - 90, { w0: 70, w1: 150, ms: 240 });
    for (const id of ids) impact(sc, 'tf/hit_vex', sc.viewPos(id), 120);
    sc.say(c.snd.swing);
    strike(sc, c, bs[i], 0.008, 150);
    await sc.wait(210);
    drop(sc, 200, pillar);
  }
  await sc.wait(120);
  sc.screen.hitstop(160);
  sc.say(c.snd.tail);
  const fin = bs[bs.length - 1];
  const great = foes.map(id => {
    const g = feet(sc, id),
      v = sc.foe(id);
    void sc.tw(v.spr, { y: v.by - 60 }, 160, 'Cubic.easeOut').then(() => sc.tw(v.spr, { y: v.by }, 240, 'Cubic.easeIn'));
    return grow(sc, 'vg/r_pillar', { x: g.x, y: g.y + 18 }, 90, 240, 180, { oy: 0.95, depth: 36 });
  });
  sc.screen.camFlash(180, 190, 150, 255);
  quake(sc, { x: ctr.x, y: low - 10 }, 780, 0xa060ff);
  for (const id of at(c, fin, foes)) impact(sc, 'vg/r_impact', sc.viewPos(id), 230);
  strike(sc, c, fin, 0.016, 460);
  await sc.wait(420);
  drop(sc, 300, ...great, ...seals);
  h.idle();
};
/** Domain of the Exile: the world outside the ring goes dark, mirrored blades hang over every foe, and the sentence falls. */
export const vex_r2: Move = async (sc, c, h, _sp, foes) => {
  const bs = beats(c.ab, c.maxIdx),
    ctr = centroid(sc, foes),
    low = floorOf(sc, foes);
  await coil(h, 14);
  sc.say(c.snd.charge);
  await cast(h, 'CastR', 18);
  const dark = sc.add
    .rectangle(PX(SW / 2), PY(SH / 2), VW * 1.4, VH * 1.4, 0x05030a, 0)
    .setDepth(20.5)
    .setScrollFactor(0);
  void sc.tw(dark, { fillAlpha: sc.reducedEffects ? 0.2 : 0.55 }, 420);
  for (const id of foes) sc.screen.spot.add(id);
  h.spotlight = true;
  const ring = grow(sc, 'vg/v_ring', { x: ctr.x, y: low - 30 }, 90, 560, 620, { depth: 22, a: 0.85 }),
    ground = grow(sc, 'tf/fx_shock', { x: (h.x + ctr.x) / 2 + 40, y: low - 22 }, 120, 940, 620, { depth: 5, a: 0.7, tint: 0xbfb0ff });
  ground.setScale(ground.scaleX, ground.scaleY * 0.28);
  sc.say(c.snd.release);
  await sc.wait(520);
  const blades = foes.flatMap((id, i) =>
    [-1, 0, 1].map(k => {
      const p = sc.viewPos(id),
        b = sc.fx.img('vg/v_blade', p.x + k * 54, p.y - 290 - Math.abs(k) * 20, { w: 40, a: 0, rot: k * 0.14, depth: 37 });
      void sc.tw(b, { alpha: 0.95, y: b.y + 40 }, 260 + i * 60 + (k + 1) * 40);
      return { b, p, k };
    }),
  );
  await sc.wait(640);
  sc.screen.hitstop(170);
  await Promise.all(
    blades.map(({ b, p, k }, i) => sc.wait((i % 3) * 36).then(() => sc.tw(b, { x: p.x + k * 10, y: p.y + 10 }, 120, 'Cubic.easeIn'))),
  );
  sc.say(c.snd.tail);
  sc.screen.camFlash(190, 225, 215, 255);
  void sc.fx.pulse('vg/v_erupt', ctr.x, ctr.y, { w0: 180, w1: 520, ms: 520 });
  quake(sc, { x: ctr.x, y: low - 10 }, 820, 0xdfe8ff);
  for (const id of foes) impact(sc, 'vg/v_cut', sc.viewPos(id), 230);
  for (const b of bs) strike(sc, c, b, 0.015, 440);
  for (const { b } of blades) drop(sc, 240, b);
  void sc.tw(dark, { fillAlpha: 0 }, 520).then(() => dark.destroy());
  await sc.wait(480);
  drop(sc, 300, ring, ground);
  sc.screen.spot.clear();
  h.spotlight = false;
  h.idle();
};
export const SIGNATURE_MOVES: Record<SignatureId, Move> = { kai_v2, kai_r3, ren_r1, ren_v2, sora_r1, sora_v2, vex_r1, vex_r2 };
