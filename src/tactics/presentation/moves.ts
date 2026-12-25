/** Hero choreography. Each style plays a real sheet clip, throws real effect textures and lands the engine's hits on contact. It decides nothing: `c.land(idx)` only reveals what already happened. */
import { BEAM_MUZZLE, SPHERE_RELEASE } from '../../content/handAnchors';
import type { AbilityDef, BattleEvent } from '../core/types';
import type { BattleScene } from './BattleScene';
import { HAND_ANCHORS } from './anchors';
import { revealOf, SPEAR_FALL, type Choreo } from './choreo';
import { MOMENT, type Voice } from './sound';
import { accent } from './accents';
import type { EnemyView, HeroView } from './views';

export type HitEv = Extract<BattleEvent, { t: 'hit' }>;
export type DodgeEv = Extract<BattleEvent, { t: 'dodged' }>;
export interface Ctx {
  snd: Voice;
  actor: string;
  ab: AbilityDef;
  targets: string[];
  hits: (HitEv | DodgeEv)[];
  aux: BattleEvent[];
  landed: Set<BattleEvent>;
  maxIdx: number;
  landIdx(i: number): void;
  landAll(): void;
}
export type Pt = { x: number; y: number };
const KAI_KEY = ['base', 'f1', 'f2', 'f3'] as const;

/** Beats: one visible strike each. A side hit of an adjacent technique shares the beat of the strike before it. */
export function beats(ab: AbilityDef, maxIdx: number): number[][] {
  const out: number[][] = [];
  for (let i = 0; i <= maxIdx; i++) {
    if (ab.hits[i]?.on === 'adjacent' && out.length) out[out.length - 1].push(i);
    else out.push([i]);
  }
  return out;
}
/** The foes a beat touches (from the real events; a skipped chain hit touches nobody). */
export const touched = (c: Ctx, beat: number[]): string[] => [...new Set(c.hits.filter(h => beat.includes(h.idx)).map(h => h.target))];
export const landBeat = (c: Ctx, beat: number[]) => beat.forEach(i => c.landIdx(i));

const anchor = (h: HeroView, clip: string, fallback: Pt): Pt => {
  const set = HAND_ANCHORS[h.hero]?.[h.form],
    a = set?.[clip] ?? set?.Beam;
  return a ? { x: h.spr.x + a[0], y: h.spr.y + a[1] } : fallback;
};
/** where a beam or projectile leaves the body: the measured hand on that clip's release frame */
export function muzzle(h: HeroView, clip = 'Beam'): Pt {
  if (h.hero === 'kai') {
    const a = BEAM_MUZZLE[KAI_KEY[h.form]].east;
    return { x: h.spr.x + a.x, y: h.spr.y + a.y };
  }
  return anchor(h, clip, { x: h.spr.x + 50, y: h.spr.y - 92 });
}
export function hand(h: HeroView, clip = 'Sphere'): Pt {
  if (h.hero === 'kai') {
    const a = SPHERE_RELEASE[KAI_KEY[h.form]].east;
    return { x: h.spr.x + a.x, y: h.spr.y + a.y };
  }
  return anchor(h, clip, { x: h.spr.x + 44, y: h.spr.y - 90 });
}

export async function approach(sc: BattleScene, h: HeroView, f: EnemyView, ms = 230) {
  const x = f.x - 118 - f.cfg.w * 0.3,
    y = f.y + 6;
  h.spr.setFlipX(false);
  void h.play('Run', { loop: true });
  await sc.tw(h.spr, { x, y }, ms, 'Cubic.easeOut');
}
/** the anticipation held before a heavy technique */
export const coil = (h: HeroView, fps = 18): Promise<void> =>
  h.has('TxWindup') ? h.play('TxWindup', { fps, stopAt: h.info('TxWindup').events.hold ?? 5 }) : Promise.resolve();
/** the follow-through a heavy technique still owes: played once, on the ground, before the hero walks back */
export async function followThrough(h: HeroView) {
  if (!h.owesRecovery) return;
  h.owesRecovery = false;
  if (h.airY !== null || h.ko || !h.has('TxRecover')) return;
  await h.play('TxRecover', { fps: 22 });
  h.idle();
}
export async function retreat(sc: BattleScene, h: HeroView, ms = 230) {
  await followThrough(h);
  if (Math.abs(h.spr.x - h.bx) < 4 && Math.abs(h.spr.y - h.by) < 4) {
    h.idle();
    return;
  }
  h.spr.setFlipX(true);
  void h.play('Run', { loop: true });
  await sc.tw(h.spr, { x: h.bx, y: h.by }, ms, 'Cubic.easeOut');
  h.spr.setFlipX(false);
  h.idle();
}
/** Plays a cast clip and runs `at` on its release frame; resolves when `at` has run and the clip reached it. */
export async function cast(h: HeroView, clip: string, fps = 22, at?: () => void) {
  const k = h.contact(clip);
  let done = false;
  const fire = () => {
    if (!done) {
      done = true;
      at?.();
    }
  };
  await h.play(clip, { fps, stopAt: Math.min(h.info(clip).frames - 1, k + 6), events: { [k]: fire } });
  fire();
}
export const glow = (h: HeroView) => revealOf(h.hero, h.form).tint;
export const ground = (sc: BattleScene, ids: string[]) => Math.max(...ids.map(id => sc.viewPos(id).y + 60));
export const feet = (sc: BattleScene, id: string): Pt => {
  const v = sc.foes.get(id) ?? sc.heroes.get(id)!;
  return { x: v.x, y: v.y + 4 };
};
export const centroid = (sc: BattleScene, ids: string[]): Pt => {
  const p = ids.map(id => sc.viewPos(id));
  return { x: p.reduce((s, q) => s + q.x, 0) / p.length, y: p.reduce((s, q) => s + q.y, 0) / p.length };
};
export const impact = (sc: BattleScene, key: string | undefined, p: Pt, size: number, tint?: number) => {
  if (key) void sc.fx.pulse(key, p.x, p.y, { w0: size * 0.45, w1: size, ms: 300, tint });
};

export type Move = (sc: BattleScene, c: Ctx, h: HeroView, sp: Choreo, foes: string[]) => Promise<void>;

const combo: Move = async (sc, c, h, sp, foes) => {
  const bs = beats(c.ab, c.maxIdx),
    size = sp.size ?? 130,
    basic = c.ab.kind === 'attack';
  let cur = sc.foe(foes[0]);
  await approach(sc, h, cur);
  for (let i = 0; i < bs.length; i++) {
    const at = touched(c, bs[i]);
    if (c.ab.target === 'chain' && at[0] && at[0] !== cur.id) {
      cur = sc.foe(at[0]);
      sc.fx.ghost(h, 260, glow(h));
      sc.say(MOMENT.dash);
      await approach(sc, h, cur, 110);
    }
    const list = sp.clips,
      last = i === bs.length - 1,
      clip = list.length === 1 ? list[0] : last ? list[list.length - 1] : list[i % (list.length - 1)],
      k = h.contact(clip);
    let done = false;
    const fire = () => {
      if (done) return;
      done = true;
      landBeat(c, bs[i]);
      for (const id of at) {
        const p = sc.viewPos(id);
        if (sp.fx)
          void sc.fx.pulse(sp.fx, p.x - 18, p.y + (i % 2 ? -14 : 8), {
            w0: size * 0.5,
            w1: size,
            ms: 260,
            rot: i % 2 ? -0.5 : 0.15,
            tint: sp.tint,
          });
        impact(sc, sp.hit, p, size * 0.9);
        accent(sc, h, 'contact', { x: p.x - 10, y: p.y + (i % 2 ? -10 : 6) }, size * (basic ? 0.85 : 1.1), { rot: i % 2 ? -0.45 : 0.25 });
        if (last && !basic) accent(sc, h, 'heavy', p, size * 1.7);
      }
    };
    sc.say(c.snd.swing);
    await h.play(clip, { stopAt: Math.min(h.info(clip).frames - 1, k + 2), fps: 28, events: { [k]: fire } });
    fire();
    await sc.wait(45);
  }
  if (sp.end) {
    const p = sc.viewPos(cur.id);
    impact(sc, sp.end, p, size * 1.8);
    sc.screen.shake(200, 0.006);
    sc.say(MOMENT.hitHeavy);
    await sc.wait(150);
  }
  await retreat(sc, h);
};

const volley: Move = async (sc, c, h, sp) => {
  const bs = beats(c.ab, c.maxIdx),
    size = sp.size ?? 90,
    jobs: Promise<void>[] = [];
  await cast(h, sp.clips[0], 24, () => accent(sc, h, 'cast', muzzle(h, sp.clips[0]), 150));
  for (let i = 0; i < bs.length; i++) {
    const from = muzzle(h, sp.clips[0]),
      at = touched(c, bs[i]);
    sc.say(c.snd.swing);
    jobs.push(
      Promise.all(
        at.map((id, k) => {
          const p = sc.viewPos(id);
          return sp.fx
            ? sc.fx.fly(sp.fx, { x: from.x, y: from.y + (((i + k) % 3) - 1) * 16 }, { x: p.x, y: p.y + ((i % 3) - 1) * 10 }, 230, {
                w: size,
                arc: ((i % 2) * 2 - 1) * 26,
              })
            : Promise.resolve();
        }),
      ).then(() => {
        landBeat(c, bs[i]);
        for (const id of at) {
          impact(sc, sp.hit, sc.viewPos(id), size * 1.5);
          accent(sc, h, 'contact', sc.viewPos(id), size * 1.4, { rot: ((i % 3) - 1) * 0.4 });
        }
      }),
    );
    await sc.wait(Math.max(60, 150 - bs.length * 10));
  }
  await Promise.all(jobs);
  await sc.wait(140);
};

const beam: Move = async (sc, c, h, sp, foes) => {
  const bs = beats(c.ab, c.maxIdx),
    size = sp.size ?? 120;
  await cast(h, sp.clips[0], 22, () => {
    sc.fx.blip('ab/flash', muzzle(h).x, muzzle(h).y, { w: 90, a: 0.9 }, 300);
    accent(sc, h, 'cast', muzzle(h, sp.clips[0]), 170);
  });
  for (let i = 0; i < bs.length; i++) {
    const m = muzzle(h, sp.clips[0]),
      at = touched(c, bs[i]),
      list = at.length ? at : foes.slice(0, 1);
    sc.say(c.snd.release);
    for (const id of list) {
      const p = sc.viewPos(id),
        d = Math.hypot(p.x - m.x, p.y - m.y),
        rot = Math.atan2(p.y - m.y, p.x - m.x);
      if (sp.fx) {
        const im = sc.fx.img(sp.fx, m.x, m.y, { ox: 0, rot, a: 0.95 });
        im.setDisplaySize(d + 40, size * 0.55);
        sc.tweens.add({ targets: im, alpha: 0, scaleY: im.scaleY * 0.4, duration: sc.T(240), onComplete: () => im.destroy() });
      }
      sc.fx.streak(m, p, { w: 54, tint: glow(h), ms: 220 });
    }
    landBeat(c, bs[i]);
    for (const id of at) {
      impact(sc, sp.hit, sc.viewPos(id), size * 1.3);
      accent(sc, h, 'contact', sc.viewPos(id), size * 1.2, { rot: i % 2 ? 0.3 : -0.3 });
    }
    sc.screen.shake(100, 0.004);
    await sc.wait(130);
  }
  if (sp.end) {
    impact(sc, sp.end, centroid(sc, foes), size * 2.2);
    sc.screen.shake(260, 0.008);
  }
  await sc.wait(220);
};

const orb: Move = async (sc, c, h, sp, foes) => {
  const bs = beats(c.ab, c.maxIdx),
    size = sp.size ?? 200,
    ctr = centroid(sc, foes),
    charge = sp.clips.length > 1;
  const p0 = hand(h, sp.clips[sp.clips.length - 1]),
    o = sc.fx.img(sp.fx!, p0.x, p0.y - 18, { w: 24, a: 0.95 });
  sc.tweens.add({ targets: o, scale: o.scale * Math.min(6, size / 48), duration: sc.T(520), ease: 'Sine.easeOut' });
  if (sp.ground) void sc.fx.pulse(sp.ground, ctr.x, ground(sc, foes), { w0: 80, w1: size * 1.4, ms: 700, a: 0.7, depth: 5 });
  if (charge) {
    await h.play(sp.clips[0], { fps: 20 });
    await sc.wait(120);
  }
  const clip = sp.clips[sp.clips.length - 1];
  await cast(h, clip, 20);
  const from = { x: o.x, y: o.y },
    w = o.displayWidth;
  o.destroy();
  sc.say(MOMENT.dash);
  await sc.fx.fly(sp.fx!, from, ctr, 340, { w, arc: 55, rotate: false });
  accent(sc, h, 'ground', { x: ctr.x, y: ground(sc, foes) - 50 }, size * 1.6, { ms: 700 });
  for (let i = 0; i < bs.length; i++) {
    sc.say(c.snd.impact);
    const at = touched(c, bs[i]);
    accent(sc, h, 'heavy', ctr, size * (1 + i * 0.1));
    void sc.fx.pulse(sp.fx!, ctr.x, ctr.y, { w0: w * 0.7, w1: size * (1 + i * 0.12), ms: 300, a: 0.85 });
    for (const id of at) impact(sc, sp.hit, sc.viewPos(id), size * 0.85);
    landBeat(c, bs[i]);
    sc.screen.shake(150, 0.005);
    await sc.wait(190);
  }
  if (sp.end) {
    impact(sc, sp.end, ctr, size * 1.5);
    sc.screen.camFlash(120, 200, 200, 255);
    sc.screen.shake(300, 0.009);
    await sc.wait(220);
  }
};

const field: Move = async (sc, c, h, sp, foes) => {
  const bs = beats(c.ab, c.maxIdx),
    size = sp.size ?? 180;
  await cast(h, sp.clips[0], 22);
  const sigils = foes.map(id => {
    const p = feet(sc, id),
      im = sc.fx.img(sp.ground ?? 'kk/sigil', p.x, p.y, { w: 40, a: 0, depth: 5 });
    accent(sc, h, 'ground', p, size * 1.4, { ms: 900 });
    sc.tweens.add({ targets: im, alpha: 0.9, scale: im.scale * 4.4, duration: sc.T(340) });
    return im;
  });
  await sc.wait(300);
  for (let i = 0; i < bs.length; i++) {
    sc.say(c.snd.swing);
    const at = touched(c, bs[i]);
    for (const id of at) {
      const p = sc.viewPos(id);
      if (sp.fx) void sc.fx.pulse(sp.fx, p.x + ((i % 3) - 1) * 14, p.y + ((i % 2) * 2 - 1) * 8, { w0: size * 0.55, w1: size, ms: 280 });
      impact(sc, sp.hit, p, size * 0.7);
      accent(sc, h, 'contact', p, size * 0.95, { rot: ((i % 3) - 1) * 0.5 });
    }
    landBeat(c, bs[i]);
    sc.screen.shake(80, 0.003);
    await sc.wait(135);
  }
  if (sp.end) {
    impact(sc, sp.end, centroid(sc, foes), size * 2);
    sc.screen.shake(300, 0.008);
    sc.say(c.snd.impact);
    await sc.wait(240);
  }
  for (const im of sigils) sc.tweens.add({ targets: im, alpha: 0, duration: sc.T(260), onComplete: () => im.destroy() });
  await sc.wait(200);
};

const rain: Move = async (sc, c, h, sp, foes) => {
  const bs = beats(c.ab, c.maxIdx),
    size = sp.size ?? 150;
  if (sp.ground)
    for (const id of foes) {
      const p = feet(sc, id);
      void sc.fx.pulse(sp.ground, p.x, p.y, { w0: 60, w1: 200, ms: 900, a: 0.85, depth: 5 });
    }
  await cast(h, sp.clips[0], 22);
  await sc.wait(160);
  for (let i = 0; i < bs.length; i++) {
    const at = touched(c, bs[i]);
    await Promise.all(
      at.map(id => {
        const p = sc.viewPos(id);
        return sp.fx
          ? sc.fx.fly(sp.fx, { x: p.x - 90 + (i % 3) * 40, y: p.y - 330 }, p, 190, { w: size, rotate: false })
          : Promise.resolve();
      }),
    );
    sc.say(c.snd.impact);
    for (const id of at) {
      impact(sc, sp.hit, sc.viewPos(id), size * 1.5);
      accent(sc, h, 'contact', sc.viewPos(id), size * 1.4, { rot: 1.2 });
    }
    landBeat(c, bs[i]);
    sc.screen.shake(130, 0.006);
    await sc.wait(110);
  }
  await sc.wait(260);
};

const rush: Move = async (sc, c, h, sp, foes) => {
  const bs = beats(c.ab, c.maxIdx),
    size = sp.size ?? 250,
    f = sc.foe(foes[0]);
  const p0 = hand(h),
    o = sc.fx.img(sp.fx!, p0.x, p0.y - 10, { w: 20, a: 0.95 });
  sc.tweens.add({ targets: o, scale: o.scale * Math.min(7, size / 40), duration: sc.T(520) });
  if (sp.clips.length > 1) await h.play(sp.clips[0], { fps: 20, stopAt: Math.min(h.info(sp.clips[0]).frames - 1, 11) });
  await sc.wait(260);
  o.destroy();
  sc.say(MOMENT.dash);
  const strike = sp.clips[sp.clips.length - 1];
  void h.play('Dash', { fps: 34, stopAt: 6 });
  sc.fx.ghost(h, 300, glow(h));
  sc.fx.blip('b14/comet_streak', h.x, h.y - 78, { w: 280, a: 0.85, ox: 1, tint: glow(h) }, 280);
  await sc.tw(h.spr, { x: f.x - 96 - f.cfg.w * 0.28, y: f.y + 6 }, 150, 'Cubic.easeIn');
  void h.play(strike, { fps: 30 });
  for (let i = 0; i < bs.length; i++) {
    const at = touched(c, bs[i]),
      ctr = at.length ? centroid(sc, at) : f.center;
    sc.say(i === bs.length - 1 ? c.snd.impact : c.snd.swing);
    void sc.fx.pulse(sp.fx!, ctr.x, ctr.y, { w0: size * 0.35, w1: size * (0.7 + i * 0.12), ms: 280 });
    for (const id of at) impact(sc, sp.hit, sc.viewPos(id), size * 0.7);
    accent(sc, h, i === bs.length - 1 ? 'heavy' : 'contact', ctr, size * (i === bs.length - 1 ? 0.9 : 0.6), { rot: i % 2 ? 0.4 : -0.3 });
    landBeat(c, bs[i]);
    sc.screen.shake(160, 0.007);
    await sc.wait(i === 0 ? 210 : 150);
  }
  if (sp.end) {
    impact(sc, sp.end, f.center, size * 1.35);
    sc.screen.camFlash(110, 255, 220, 180);
    sc.screen.shake(260, 0.01);
    await sc.wait(220);
  }
  await retreat(sc, h, 260);
};

const leap: Move = async (sc, c, h, sp, foes) => {
  const bs = beats(c.ab, c.maxIdx),
    size = sp.size ?? 260,
    ctr = centroid(sc, foes),
    gy = Math.max(...foes.map(id => sc.foe(id).y)) + 6,
    tx = ctr.x - 120;
  if (sp.ground) void sc.fx.pulse(sp.ground, ctr.x, gy, { w0: 80, w1: size, ms: 700, a: 0.7, depth: 5 });
  h.airY = gy;
  sc.say(MOMENT.dash);
  void h.play(h.has('Dive') ? 'Dive' : sp.clips[0], { fps: 18, stopAt: 5 });
  sc.fx.ghost(h, 300, glow(h));
  await sc.tw(h.spr, { x: (h.bx + tx) / 2, y: gy - 210 }, 260, 'Sine.easeOut');
  if (sp.fx) void sc.fx.pulse(sp.fx, h.x + 30, h.y - 40, { w0: size * 0.35, w1: size * 0.6, ms: 260 });
  void h.play(sp.clips[0], { fps: 30 });
  await sc.tw(h.spr, { x: tx, y: gy }, 180, 'Cubic.easeIn');
  h.airY = null;
  for (let i = 0; i < bs.length; i++) {
    sc.say(c.snd.impact);
    const at = touched(c, bs[i]);
    void sc.fx.pulse(sp.ground ?? sp.end!, ctr.x, gy, { w0: size * 0.5, w1: size * (1.5 + i * 0.5), ms: 380, depth: 5 });
    for (const id of at) impact(sc, sp.hit, sc.viewPos(id), size * 0.7);
    accent(sc, h, 'ground', { x: ctr.x, y: gy }, size * (1.1 + i * 0.3));
    landBeat(c, bs[i]);
    sc.screen.shake(260, 0.01);
    await sc.wait(220);
  }
  if (sp.end) {
    impact(sc, sp.end, { x: ctr.x, y: ctr.y }, size * 1.4);
    await sc.wait(200);
  }
  await retreat(sc, h, 280);
};

const creature: Move = async (sc, c, h, sp, foes) => {
  const bs = beats(c.ab, c.maxIdx),
    size = sp.size ?? 420,
    ctr = centroid(sc, foes);
  if (sp.ground) void sc.fx.pulse(sp.ground, ctr.x, ctr.y, { w0: 120, w1: size, ms: 900, a: 0.75, depth: 8 });
  await cast(h, sp.clips[0], 22);
  if (sp.clips[1]) await cast(h, sp.clips[1], 24);
  const from = { x: h.x + 40, y: ctr.y - 50 },
    beast = sc.fx.img(sp.fx!, from.x, from.y, { w: size * 0.45, a: 0 });
  sc.say(c.snd.release);
  sc.screen.shake(500, 0.004);
  await sc.tw(beast, { alpha: 0.96, scaleX: beast.scaleX * 2.1, scaleY: beast.scaleY * 2.1 }, 260);
  await sc.tw(beast, { x: ctr.x - 40, y: ctr.y - 20 }, 330, 'Cubic.easeIn');
  const split = Math.max(1, Math.ceil(bs.length / 2));
  for (let i = 0; i < bs.length; i++) {
    if (i === split) {
      sc.tweens.add({ targets: beast, x: beast.x + 190, alpha: 0, duration: sc.T(300) });
      if (sp.end) impact(sc, sp.end, ctr, size);
      accent(sc, h, 'heavy', ctr, size * 0.8);
      sc.screen.camFlash(130, 255, 230, 200);
    }
    sc.say(c.snd.impact);
    const at = touched(c, bs[i]);
    for (const id of at) impact(sc, sp.hit, sc.viewPos(id), size * 0.5);
    landBeat(c, bs[i]);
    sc.screen.shake(200, 0.008);
    await sc.wait(170);
  }
  if (bs.length <= split && sp.end) impact(sc, sp.end, ctr, size);
  await sc.tw(beast, { alpha: 0, x: beast.x + 120 }, 260);
  beast.destroy();
  await sc.wait(120);
};

const cut: Move = async (sc, c, h, sp, foes) => {
  const bs = beats(c.ab, c.maxIdx),
    size = sp.size ?? 160;
  await cast(h, sp.clips[0], 24);
  for (let i = 0; i < bs.length; i++) {
    const at = touched(c, bs[i]),
      list = at.length ? at : foes.slice(0, 1),
      ctr = centroid(sc, list);
    sc.say(c.snd.release);
    if (sp.fx) {
      const wide = list.length > 1 ? Math.max(size, Math.abs(sc.viewPos(list[list.length - 1]).x - sc.viewPos(list[0]).x) + size) : size;
      void sc.fx.pulse(sp.fx, ctr.x, ctr.y, { w0: wide * 0.5, w1: wide, ms: 260, rot: i % 2 ? 0.55 : -0.35 });
    }
    await sc.wait(110);
    for (const id of list) {
      impact(sc, sp.hit, sc.viewPos(id), size * 0.9);
      accent(sc, h, 'contact', sc.viewPos(id), size * 1.2, { rot: i % 2 ? 0.55 : -0.35 });
    }
    landBeat(c, bs[i]);
    sc.screen.shake(100, 0.004);
    await sc.wait(120);
  }
  if (sp.end) {
    impact(sc, sp.end, centroid(sc, foes), size * 1.6);
    await sc.wait(180);
  }
};

const self: Move = async (sc, c, h, sp, foes) => {
  const size = sp.size ?? 170;
  if (sp.ground) void sc.fx.pulse(sp.ground, h.x, h.y, { w0: 70, w1: size * 1.7, ms: 620, a: 0.9, depth: 8 });
  accent(sc, h, 'gather', { x: h.x + 10, y: h.y - 80 }, 220, { ms: 520 });
  await cast(h, sp.clips[0], 22, () => {
    if (sp.fx) void sc.fx.pulse(sp.fx, h.x + 16, h.y - 76, { w0: size * 0.4, w1: size * 1.15, ms: 520 });
    accent(sc, h, 'ground', { x: h.x, y: h.y + 2 }, size * 1.5, { ms: 640 });
    sc.screen.camFlash(110, 180, 170, 255, { x: h.x, y: h.y - 80 });
  });
  if (c.hits.length)
    for (const b of beats(c.ab, c.maxIdx)) {
      sc.say(c.snd.impact);
      const at = touched(c, b);
      for (const id of at.length ? at : foes) impact(sc, sp.hit ?? sp.ground, sc.viewPos(id), size);
      landBeat(c, b);
      sc.screen.shake(180, 0.006);
      await sc.wait(220);
    }
  await sc.wait(240);
};

const mark: Move = async (sc, c, h, sp, foes) => {
  await cast(h, sp.clips[0], 22);
  const p = feet(sc, foes[0]);
  void sc.fx.pulse(sp.ground!, p.x, p.y, { w0: 60, w1: sp.size ?? 190, ms: 600, a: 0.95, depth: 5 });
  accent(sc, h, 'ground', p, (sp.size ?? 190) * 1.3, { ms: 700 });
  for (let i = 0; i < 3; i++) {
    sc.time.delayedCall(sc.T(i * 110), () => {
      void sc.fx.pulse(sp.fx ?? SPEAR_FALL, p.x - 40 + i * 40, p.y - 270, { w0: 30, w1: 110, ms: 460 });
      sc.say(c.snd.swing);
    });
  }
  await sc.wait(460);
  c.landIdx(0);
  await sc.wait(160);
};

const ally: Move = async (sc, c, h, sp) => {
  await cast(h, sp.clips[0], 22);
  const to = sc.heroes.get(c.targets[0]) ?? h;
  const g = sc.fx.copyOf(h, h.x, h.y, 0xdfe8ff, 0.7);
  await sc.tw(g, { x: to.x + 54, y: to.y - 4, alpha: 0.55 }, 360, 'Cubic.easeOut');
  if (sp.ground) void sc.fx.pulse(sp.ground, to.x, to.y + 4, { w0: 80, w1: 240, ms: 520, depth: 8 });
  accent(sc, h, 'ground', { x: to.x, y: to.y + 4 }, 260, { ms: 600 });
  impact(sc, sp.fx, { x: to.x + 40, y: to.y - 70 }, 150);
  await sc.wait(260);
  g.destroy();
};

/* ------------------------------------------------------------------ B38's Kai sequences */
const kai_lance: Move = async (sc, c, h) => {
  const fire = async () => {
    const m = muzzle(h),
      foes = c.targets,
      p = sc.viewPos(foes[0]);
    for (let k = 0; k <= c.maxIdx; k += 2) {
      sc.say(c.snd.release);
      sc.fx.streak(m, p, { w: 74, tint: 0xfff1b0, ms: 280 });
      sc.fx.blip('kk/sbeam', p.x, p.y, { w: 120, a: 0.9, rot: Math.atan2(p.y - m.y, p.x - m.x) }, 240);
      void sc.fx.pulse('ab/impact', p.x, p.y, { w0: 60, w1: 160, ms: 240 });
      c.landIdx(k);
      for (const nb of foes.slice(1)) {
        sc.fx.streak(p, sc.viewPos(nb), { w: 40, tint: 0xffe29a, ms: 230 });
        void sc.fx.pulse('ab/impact', sc.viewPos(nb).x, sc.viewPos(nb).y, { w0: 40, w1: 110, ms: 220 });
      }
      c.landIdx(k + 1);
      await sc.wait(150);
    }
  };
  let run: Promise<void> | null = null;
  await h.play('Beam', {
    stopAt: 18,
    fps: 22,
    events: {
      4: () => sc.fx.blip('ab/flash', muzzle(h).x, muzzle(h).y, { w: 70, a: 0.9 }, 300),
      10: () => {
        run = fire();
      },
    },
  });
  await (run ?? fire());
  await sc.wait(160);
};
const kai_scatter: Move = async (sc, c, h, _sp, foes) => {
  const run = async () => {
    const m = muzzle(h);
    for (let w = 0; w <= c.maxIdx; w++) {
      const arr: Promise<void>[] = [];
      sc.say(c.snd.swing);
      for (let k = 0; k < 3; k++) {
        const t = sc.viewPos(foes[(w * 3 + k) % foes.length]),
          to = { x: t.x + ((k * 17 + w * 11) % 48) - 24, y: t.y + ((k * 23 + w * 7) % 52) - 26 };
        arr.push(
          new Promise(res => {
            sc.time.delayedCall(sc.T(k * 55), () => {
              void sc.fx.fly('ab/orb', m, to, 210, { w: 34, tint: 0xffc060, arc: 24 }).then(() => {
                void sc.fx.pulse('ab/impact', to.x, to.y, { w0: 36, w1: 100, ms: 200 });
                res();
              });
            });
          }),
        );
      }
      await Promise.all(arr);
      c.landIdx(w);
      await sc.wait(60);
    }
  };
  let job: Promise<void> | null = null;
  await h.play('Beam', {
    stopAt: 18,
    fps: 22,
    events: {
      10: () => {
        job = run();
      },
    },
  });
  await (job ?? run());
  await sc.wait(120);
};
const kai_rise: Move = async (sc, c, h, _sp, foes) => {
  await cast(h, 'Slam', 22);
  const mk = (x: number, y: number) => {
    void sc.fx.pulse('kk/sigil', x, y + 6, { w0: 60, w1: 150, ms: 360, a: 0.8, depth: 5 });
    const im = sc.fx.img('kk/pillar', x, y + 8, { w: 100, oy: 0.95, a: 0.95 });
    const full = im.scaleX * 1.25;
    im.setScale(im.scaleX, full * 0.1);
    sc.tweens.add({
      targets: im,
      scaleY: full,
      duration: sc.T(150),
      ease: 'Cubic.easeOut',
      onComplete: () => {
        sc.tweens.add({ targets: im, alpha: 0, duration: sc.T(260), onComplete: () => im.destroy() });
      },
    });
  };
  const prime = sc.foe(foes[0]);
  for (const b of beats(c.ab, c.maxIdx)) {
    sc.say(c.snd.swing);
    mk(prime.x + ((b[0] % 3) - 1) * 16, prime.y);
    if (b.length > 1) for (const nb of foes.slice(1)) mk(sc.foe(nb).x, sc.foe(nb).y);
    sc.screen.shake(90, 0.003);
    await sc.wait(90);
    landBeat(c, b);
    await sc.wait(80);
  }
  await sc.wait(200);
};
const kai_crucible: Move = async (sc, c, h, _sp, ids) => {
  await cast(h, 'Slam', 22);
  const ctr = centroid(sc, ids),
    gy = Math.max(...ids.map(id => sc.foe(id).y)) + 4;
  const sg = sc.fx.img('kk/sigil', ctr.x, gy, { w: 70, a: 0, depth: 5 });
  sc.tweens.add({ targets: sg, alpha: 0.95, scale: sg.scale * 5, duration: sc.T(420) });
  const gl = sc.fx.img('kk/glyph', ctr.x, gy, { w: 200, a: 0.6, depth: 5 });
  sc.tweens.add({ targets: gl, angle: 360, duration: sc.T(1800) });
  const back = ids.map(id => {
    const v = sc.foe(id),
      x = v.spr.x;
    sc.tweens.add({ targets: v.spr, x: x + (ctr.x - x) * 0.35, duration: sc.T(380), ease: 'Sine.easeInOut' });
    return { v, x };
  });
  await sc.wait(420);
  for (let k = 0; k < c.maxIdx; k++) {
    sc.say(c.snd.swing);
    void sc.fx.pulse('kk/tpring', ctr.x, ctr.y, { w0: 80, w1: 400, ms: 360, a: 0.9 });
    sc.screen.shake(90, 0.003);
    c.landIdx(k);
    await sc.wait(260);
  }
  sc.say(c.snd.impact);
  void sc.fx.pulse('kk/erupt', ctr.x, gy, { w0: 220, w1: 360, ms: 700, oy: 0.95 });
  for (const id of ids) {
    const p = sc.viewPos(id);
    void sc.fx.pulse('kk/burst', p.x, p.y, { w0: 120, w1: 340, ms: 420 });
  }
  sc.screen.shake(420, 0.011);
  sc.screen.camFlash(140, 255, 220, 140);
  c.landIdx(c.maxIdx);
  await sc.wait(260);
  for (const b of back) void sc.tw(b.v.spr, { x: b.x }, 240);
  sg.destroy();
  gl.destroy();
  await sc.wait(240);
};
/** Astra's crushes: a well opens over the target and drinks the light in, her hand closes, and each real pulse implodes onto the body and drives it into the floor; neighbours of an adjacent crush are dragged a step inward. */
const gravity: Move = async (sc, c, h, sp, foes) => {
  const bs = beats(c.ab, c.maxIdx),
    size = sp.size ?? 180,
    prime = sc.foe(foes[0]),
    ctr = prime.center,
    gy = prime.y + 4,
    tint = glow(h);
  void sc.fx.pulse('tf/fx_shock', prime.x, gy, {
    w0: size * 2.2,
    w1: size * 0.5,
    ms: 760,
    a: 0.75,
    tint,
    depth: 5,
    flat: 0.3,
    ease: 'Cubic.easeIn',
  });
  accent(sc, h, 'ground', { x: prime.x, y: gy }, size * 1.5, { ms: 1100, a: 0.75 });
  accent(sc, h, 'gather', ctr, size * 1.2, { ms: 700 });
  sc.fx.motes(ctr, tint, 18, 'in', 600);
  await cast(h, sp.clips[0], 20);
  h.boost = 1;
  const side = foes
      .slice(1)
      .map(id => sc.foe(id))
      .filter(v => !v.ko),
    from = side.map(v => v.spr.x);
  side.forEach(v => void sc.tw(v.spr, { x: v.spr.x + (prime.x - v.spr.x) * 0.16 }, 360, 'Sine.easeIn'));
  for (let i = 0; i < bs.length; i++) {
    const last = i === bs.length - 1,
      at = touched(c, bs[i]),
      w = size * (last ? 1.9 : 1.4);
    sc.say(i ? c.snd.impact : c.snd.release);
    const core = sc.fx.img(sp.fx ?? 'ax/well_core', ctr.x, ctr.y, { w, a: 0.85 });
    await sc.tw(core, { scaleX: core.scaleX * 0.22, scaleY: core.scaleY * 0.22, alpha: 1 }, last ? 300 : 230, 'Cubic.easeIn');
    core.destroy();
    landBeat(c, bs[i]);
    impact(sc, sp.hit, ctr, size * (last ? 1.5 : 1.1));
    accent(sc, h, 'finish', ctr, size * (last ? 1.4 : 0.9));
    for (const id of at) if (id !== prime.id) accent(sc, h, 'contact', sc.viewPos(id), size * 0.9);
    void sc
      .tw(prime.spr, { y: prime.by + (last ? 14 : 8) }, 70, 'Quad.easeIn')
      .then(() => sc.tw(prime.spr, { y: prime.by }, 260, 'Back.easeOut'));
    void sc.fx.pulse('tf/fx_dust', prime.x, gy + 4, {
      w0: prime.cfg.w,
      w1: prime.cfg.w * (last ? 3 : 2),
      ms: 420,
      a: 0.6,
      oy: 0.92,
      depth: 4,
    });
    sc.screen.shake(last ? 260 : 150, last ? 0.009 : 0.005);
    if (last) sc.screen.hitstop(90);
    await sc.wait(last ? 200 : 150);
  }
  side.forEach((v, k) => void sc.tw(v.spr, { x: from[k] }, 260, 'Sine.easeOut'));
  await sc.wait(220);
};
export const STYLES: Record<Choreo['style'], Move> = {
  gravity,
  combo,
  volley,
  beam,
  orb,
  field,
  rain,
  rush,
  leap,
  creature,
  cut,
  self,
  mark,
  ally,
  kai_lance,
  kai_scatter,
  kai_rise,
  kai_crucible,
};

/** The shared commands (guard, charge, revert), coloured by the hero's current form. Transformations have their own reveals. */
export async function command(sc: BattleScene, c: Ctx, h: HeroView): Promise<boolean> {
  const tint = glow(h),
    chest = { x: h.x + 6, y: h.y - 78 };
  if (c.ab.kind === 'item') {
    const to = sc.viewPos(c.targets[0] ?? c.actor);
    void h.play('Sphere', { fps: 26, stopAt: h.contact('Sphere') });
    sc.say(MOMENT.charge);
    await sc.wait(200);
    const icon = sc.add
      .image(chest.x + 30, chest.y - 30, `ic-${c.ab.icon}`)
      .setDisplaySize(54, 54)
      .setDepth(45);
    await sc.tw(icon, { x: to.x, y: to.y - 96 }, 320, 'Sine.easeInOut');
    sc.say(MOMENT.mend);
    void sc.fx.pulse('tf/fx_perfect', to.x, to.y - 60, {
      w0: 80,
      w1: 220,
      ms: 360,
      tint: c.ab.restore?.energy ? 0x7ae8ff : c.ab.restore?.revive ? 0xffb050 : 0x8cf2a0,
    });
    await sc.tw(icon, { alpha: 0, y: to.y - 130 }, 220);
    icon.destroy();
    await sc.wait(120);
    h.idle();
    return true;
  }
  if (c.ab.kind === 'guard') {
    sc.say(MOMENT.guard);
    if (h.has('TxGuard')) void h.play('TxGuard', { fps: 20 }).then(() => h.idle());
    await sc.tw(h.spr, { scaleY: 0.96 }, 90);
    void sc.fx.pulse('tf/fx_barrier', h.x + 48, h.y - 76, { w0: 74, w1: 100, ms: 520, ease: 'Sine.easeIn' });
    void sc.fx.pulse('tf/fx_shock', h.x, h.y + 2, { w0: 60, w1: 220, ms: 380, a: 0.6, tint: 0x9fe8ff, depth: 5, flat: 0.28 });
    await sc.tw(h.spr, { scaleY: 1 }, 140);
    await sc.wait(120);
    return true;
  }
  if (c.ab.kind === 'charge') {
    sc.say(MOMENT.charge);
    void sc.fx.pulse('tf/fx_column', chest.x, h.y + 8, { w0: 90, w1: 150, ms: 760, a: 0.85, tint, oy: 0.96, depth: 9 });
    sc.fx.motes(chest, tint, 14, 'in', 420);
    for (let i = 0; i < 3; i++)
      sc.time.delayedCall(sc.T(i * 120), () => {
        void sc.fx.pulse('tf/fx_shock', h.x, h.y + 2, { w0: 220, w1: 60, ms: 460, a: 0.7, tint, depth: 5, flat: 0.28 });
      });
    await sc.tw(h.spr, { scaleY: 0.95 }, 220);
    sc.fx.blip('tf/fx_perfect', chest.x, chest.y, { w: 130, tint }, 300);
    await sc.tw(h.spr, { scaleY: 1 }, 130);
    await sc.wait(180);
    return true;
  }
  if (c.ab.kind === 'revert') {
    sc.say(c.snd.tail);
    void sc.fx.pulse('tf/fx_shock', chest.x, chest.y, { w0: 260, w1: 60, ms: 380, a: 0.75 });
    await sc.wait(220);
    return true;
  }
  return false;
}
