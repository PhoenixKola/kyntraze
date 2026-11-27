/** Hero choreography. Each style plays a real sheet clip, throws real effect textures and lands the engine's hits on contact. It decides nothing: `c.land(idx)` only reveals what already happened. */
import type Phaser from 'phaser';
import { BEAM_MUZZLE, SPHERE_RELEASE } from '../../content/handAnchors';
import { HEROES } from '../content';
import type { AbilityDef, BattleEvent } from '../core/types';
import type { BattleScene } from './BattleScene';
import { CHOREO, REVEAL, SPEAR_FALL, type Choreo } from './choreo';
import { txPlay } from './audio';
import type { EnemyView, HeroView } from './views';

export type HitEv = Extract<BattleEvent, { t: 'hit' }>; export type DodgeEv = Extract<BattleEvent, { t: 'dodged' }>;
export interface Ctx { actor: string; ab: AbilityDef; targets: string[]; hits: (HitEv | DodgeEv)[]; aux: BattleEvent[]; landed: Set<BattleEvent>; maxIdx: number; landIdx(i: number): void; landAll(): void }
type Pt = { x: number; y: number };
const KAI_KEY = ['base', 'f1', 'f2', 'f3'] as const;

/** Beats: one visible strike each. A side hit of an adjacent technique shares the beat of the strike before it. */
export function beats(ab: AbilityDef, maxIdx: number): number[][] {
  const out: number[][] = [];
  for (let i = 0; i <= maxIdx; i++) { if (ab.hits[i]?.on === 'adjacent' && out.length) out[out.length - 1].push(i); else out.push([i]); }
  return out;
}
/** The foes a beat touches (from the real events; a skipped chain hit touches nobody). */
const touched = (c: Ctx, beat: number[]): string[] => [...new Set(c.hits.filter(h => beat.includes(h.idx)).map(h => h.target))];
const landBeat = (c: Ctx, beat: number[]) => beat.forEach(i => c.landIdx(i));

export function muzzle(h: HeroView): Pt { if (h.hero === 'kai') { const a = BEAM_MUZZLE[KAI_KEY[h.form]].east; return { x: h.spr.x + a.x, y: h.spr.y + a.y }; } return { x: h.spr.x + 50, y: h.spr.y - 92 }; }
export function hand(h: HeroView): Pt { if (h.hero === 'kai') { const a = SPHERE_RELEASE[KAI_KEY[h.form]].east; return { x: h.spr.x + a.x, y: h.spr.y + a.y }; } return { x: h.spr.x + 44, y: h.spr.y - 90 }; }

async function approach(sc: BattleScene, h: HeroView, f: EnemyView, ms = 230) { const x = f.x - 118 - f.cfg.w * 0.3, y = f.y + 6; h.spr.setFlipX(false); void h.play('Run', { loop: true }); await sc.tw(h.spr, { x, y }, ms, 'Cubic.easeOut'); }
export async function retreat(sc: BattleScene, h: HeroView, ms = 230) { if (Math.abs(h.spr.x - h.bx) < 4 && Math.abs(h.spr.y - h.by) < 4) { h.idle(); return; } h.spr.setFlipX(true); void h.play('Run', { loop: true }); await sc.tw(h.spr, { x: h.bx, y: h.by }, ms, 'Cubic.easeOut'); h.spr.setFlipX(false); h.idle(); }
/** Plays a cast clip and runs `at` on its release frame; resolves when `at` has run and the clip reached it. */
async function cast(h: HeroView, clip: string, fps = 22, at?: () => void) {
  const k = h.contact(clip); let done = false; const fire = () => { if (!done) { done = true; at?.(); } };
  await h.play(clip, { fps, stopAt: Math.min(h.info(clip).frames - 1, k + 6), events: { [k]: fire } }); fire();
}
const call = (sc: BattleScene, ab: AbilityDef, tint: number) => sc.banner(ab.name.toUpperCase(), `#${tint.toString(16).padStart(6, '0')}`, '', 34);
const glow = (h: HeroView) => REVEAL[h.hero][h.form].tint;
const ground = (sc: BattleScene, ids: string[]) => Math.max(...ids.map(id => sc.viewPos(id).y + 60)) ;
const feet = (sc: BattleScene, id: string): Pt => { const v = sc.foes.get(id) ?? sc.heroes.get(id)!; return { x: v.x, y: v.y + 4 }; };
export const centroid = (sc: BattleScene, ids: string[]): Pt => { const p = ids.map(id => sc.viewPos(id)); return { x: p.reduce((s, q) => s + q.x, 0) / p.length, y: p.reduce((s, q) => s + q.y, 0) / p.length }; };
const impact = (sc: BattleScene, key: string | undefined, p: Pt, size: number, tint?: number) => { if (key) void sc.pulse(key, p.x, p.y, { w0: size * 0.45, w1: size, ms: 300, tint }); };

type Move = (sc: BattleScene, c: Ctx, h: HeroView, sp: Choreo, foes: string[]) => Promise<void>;

const combo: Move = async (sc, c, h, sp, foes) => {
  const bs = beats(c.ab, c.maxIdx), size = sp.size ?? 130; let cur = sc.foe(foes[0]); await approach(sc, h, cur);
  for (let i = 0; i < bs.length; i++) {
    const at = touched(c, bs[i]); if (c.ab.target === 'chain' && at[0] && at[0] !== cur.id) { cur = sc.foe(at[0]); sc.ghost(h, 260, glow(h)); txPlay('tx_dash', 0.5); await approach(sc, h, cur, 110); }
    const list = sp.clips, last = i === bs.length - 1, clip = list.length === 1 ? list[0] : last ? list[list.length - 1] : list[i % (list.length - 1)], k = h.contact(clip);
    let done = false; const fire = () => { if (done) return; done = true; landBeat(c, bs[i]); for (const id of at) { const p = sc.viewPos(id); if (sp.fx) void sc.pulse(sp.fx, p.x - 18, p.y + (i % 2 ? -14 : 8), { w0: size * 0.5, w1: size, ms: 260, rot: i % 2 ? -0.5 : 0.15, tint: sp.tint }); impact(sc, sp.hit, p, size * 0.9); } };
    txPlay('tx_swing'); await h.play(clip, { stopAt: Math.min(h.info(clip).frames - 1, k + 2), fps: 28, events: { [k]: fire } }); fire(); await sc.wait(45);
  }
  if (sp.end) { const p = sc.viewPos(cur.id); impact(sc, sp.end, p, size * 1.8); sc.shake(200, 0.006); txPlay('tx_hit_heavy', 0.7); await sc.wait(150); }
  await retreat(sc, h);
};

const volley: Move = async (sc, c, h, sp) => {
  const bs = beats(c.ab, c.maxIdx), size = sp.size ?? 90, jobs: Promise<void>[] = [];
  await cast(h, sp.clips[0], 24);
  for (let i = 0; i < bs.length; i++) {
    const from = muzzle(h), at = touched(c, bs[i]); txPlay('tx_bolt', 0.8);
    jobs.push(Promise.all(at.map((id, k) => { const p = sc.viewPos(id); return sp.fx ? sc.fly(sp.fx, { x: from.x, y: from.y + ((i + k) % 3 - 1) * 16 }, { x: p.x, y: p.y + ((i % 3) - 1) * 10 }, 230, { w: size, arc: ((i % 2) * 2 - 1) * 26 }) : Promise.resolve(); })).then(() => { landBeat(c, bs[i]); for (const id of at) impact(sc, sp.hit, sc.viewPos(id), size * 1.5); }));
    await sc.wait(Math.max(60, 150 - bs.length * 10));
  }
  await Promise.all(jobs); await sc.wait(140);
};

const beam: Move = async (sc, c, h, sp, foes) => {
  const bs = beats(c.ab, c.maxIdx), size = sp.size ?? 120;
  await cast(h, sp.clips[0], 22, () => sc.blip('ab/flash', muzzle(h).x, muzzle(h).y, { w: 90, a: 0.9 }, 300));
  for (let i = 0; i < bs.length; i++) {
    const m = muzzle(h), at = touched(c, bs[i]), list = at.length ? at : foes.slice(0, 1); txPlay('tx_beam', 0.9);
    for (const id of list) { const p = sc.viewPos(id), d = Math.hypot(p.x - m.x, p.y - m.y), rot = Math.atan2(p.y - m.y, p.x - m.x); if (sp.fx) { const im = sc.img(sp.fx, m.x, m.y, { ox: 0, rot, a: 0.95 }); im.setDisplaySize(d + 40, size * 0.55); sc.tweens.add({ targets: im, alpha: 0, scaleY: im.scaleY * 0.4, duration: sc.T(240), onComplete: () => im.destroy() }); } sc.line(m, p, glow(h), 5, 200); }
    landBeat(c, bs[i]); for (const id of at) impact(sc, sp.hit, sc.viewPos(id), size * 1.3); sc.shake(100, 0.004); await sc.wait(130);
  }
  if (sp.end) { impact(sc, sp.end, centroid(sc, foes), size * 2.2); sc.shake(260, 0.008); }
  await sc.wait(220);
};

const orb: Move = async (sc, c, h, sp, foes) => {
  const bs = beats(c.ab, c.maxIdx), size = sp.size ?? 200, ctr = centroid(sc, foes), charge = sp.clips.length > 1;
  const p0 = hand(h), o = sc.img(sp.fx!, p0.x, p0.y - 18, { w: 24, a: 0.95 }); sc.tweens.add({ targets: o, scale: o.scale * Math.min(6, size / 48), duration: sc.T(520), ease: 'Sine.easeOut' }); txPlay('tx_charge', 0.7);
  if (sp.ground) void sc.pulse(sp.ground, ctr.x, ground(sc, foes), { w0: 80, w1: size * 1.4, ms: 700, a: 0.7, depth: 5 });
  if (charge) { await h.play(sp.clips[0], { fps: 20 }); await sc.wait(120); }
  const clip = sp.clips[sp.clips.length - 1]; await cast(h, clip, 20); const from = { x: o.x, y: o.y }, w = o.displayWidth; o.destroy(); txPlay('tx_dash', 0.6);
  await sc.fly(sp.fx!, from, ctr, 340, { w, arc: 55, rotate: false });
  for (let i = 0; i < bs.length; i++) { txPlay('tx_burst', 0.8); const at = touched(c, bs[i]); void sc.pulse(sp.fx!, ctr.x, ctr.y, { w0: w * 0.7, w1: size * (1 + i * 0.12), ms: 300, a: 0.85 }); for (const id of at) impact(sc, sp.hit, sc.viewPos(id), size * 0.85); landBeat(c, bs[i]); sc.shake(150, 0.005); await sc.wait(190); }
  if (sp.end) { impact(sc, sp.end, ctr, size * 1.5); sc.camFlash(120, 200, 200, 255); sc.shake(300, 0.009); await sc.wait(220); }
};

const field: Move = async (sc, c, h, sp, foes) => {
  const bs = beats(c.ab, c.maxIdx), size = sp.size ?? 180;
  await cast(h, sp.clips[0], 22);
  const sigils = foes.map(id => { const p = feet(sc, id), im = sc.img(sp.ground ?? 'kk/sigil', p.x, p.y, { w: 40, a: 0, depth: 5 }); sc.tweens.add({ targets: im, alpha: 0.9, scale: im.scale * 4.4, duration: sc.T(340) }); return im; });
  await sc.wait(300);
  for (let i = 0; i < bs.length; i++) {
    txPlay('tx_pillar', 0.75); const at = touched(c, bs[i]);
    for (const id of at) { const p = sc.viewPos(id); if (sp.fx) void sc.pulse(sp.fx, p.x + ((i % 3) - 1) * 14, p.y + ((i % 2) * 2 - 1) * 8, { w0: size * 0.55, w1: size, ms: 280 }); impact(sc, sp.hit, p, size * 0.7); }
    landBeat(c, bs[i]); sc.shake(80, 0.003); await sc.wait(135);
  }
  if (sp.end) { impact(sc, sp.end, centroid(sc, foes), size * 2); sc.shake(300, 0.008); txPlay('tx_burst'); await sc.wait(240); }
  for (const im of sigils) sc.tweens.add({ targets: im, alpha: 0, duration: sc.T(260), onComplete: () => im.destroy() });
  await sc.wait(200);
};

const rain: Move = async (sc, c, h, sp, foes) => {
  const bs = beats(c.ab, c.maxIdx), size = sp.size ?? 150;
  if (sp.ground) for (const id of foes) { const p = feet(sc, id); void sc.pulse(sp.ground, p.x, p.y, { w0: 60, w1: 200, ms: 900, a: 0.85, depth: 5 }); }
  await cast(h, sp.clips[0], 22); await sc.wait(160);
  for (let i = 0; i < bs.length; i++) {
    const at = touched(c, bs[i]);
    await Promise.all(at.map(id => { const p = sc.viewPos(id); return sp.fx ? sc.fly(sp.fx, { x: p.x - 90 + (i % 3) * 40, y: p.y - 330 }, p, 190, { w: size, rotate: false }) : Promise.resolve(); }));
    txPlay('tx_slam', 0.7); for (const id of at) impact(sc, sp.hit, sc.viewPos(id), size * 1.5); landBeat(c, bs[i]); sc.shake(130, 0.006); await sc.wait(110);
  }
  await sc.wait(260);
};

const rush: Move = async (sc, c, h, sp, foes) => {
  const bs = beats(c.ab, c.maxIdx), size = sp.size ?? 250, f = sc.foe(foes[0]);
  const p0 = hand(h), o = sc.img(sp.fx!, p0.x, p0.y - 10, { w: 20, a: 0.95 }); sc.tweens.add({ targets: o, scale: o.scale * Math.min(7, size / 40), duration: sc.T(520) }); txPlay('tx_charge', 0.8);
  if (sp.clips.length > 1) await h.play(sp.clips[0], { fps: 20, stopAt: Math.min(h.info(sp.clips[0]).frames - 1, 11) }); await sc.wait(260); o.destroy();
  txPlay('tx_dash'); const strike = sp.clips[sp.clips.length - 1]; void h.play('Dash', { fps: 34, stopAt: 6 }); sc.ghost(h, 300, glow(h)); sc.blip('b14/comet_streak', h.x, h.y - 78, { w: 280, a: 0.85, ox: 1, tint: glow(h) }, 280);
  await sc.tw(h.spr, { x: f.x - 96 - f.cfg.w * 0.28, y: f.y + 6 }, 150, 'Cubic.easeIn'); void h.play(strike, { fps: 30 });
  for (let i = 0; i < bs.length; i++) {
    const at = touched(c, bs[i]), ctr = at.length ? centroid(sc, at) : f.center; txPlay(i === bs.length - 1 ? 'tx_burst' : 'tx_hit_heavy', 0.85);
    void sc.pulse(sp.fx!, ctr.x, ctr.y, { w0: size * 0.35, w1: size * (0.7 + i * 0.12), ms: 280 }); for (const id of at) impact(sc, sp.hit, sc.viewPos(id), size * 0.7); landBeat(c, bs[i]); sc.shake(160, 0.007); await sc.wait(i === 0 ? 210 : 150);
  }
  if (sp.end) { impact(sc, sp.end, f.center, size * 1.35); sc.camFlash(110, 255, 220, 180); sc.shake(260, 0.01); await sc.wait(220); }
  await retreat(sc, h, 260);
};

const leap: Move = async (sc, c, h, sp, foes) => {
  const bs = beats(c.ab, c.maxIdx), size = sp.size ?? 260, ctr = centroid(sc, foes), gy = Math.max(...foes.map(id => sc.foe(id).y)) + 6, tx = ctr.x - 120;
  if (sp.ground) void sc.pulse(sp.ground, ctr.x, gy, { w0: 80, w1: size, ms: 700, a: 0.7, depth: 5 });
  h.airY = gy; txPlay('tx_dash', 0.7); void h.play(h.has('Dive') ? 'Dive' : sp.clips[0], { fps: 18, stopAt: 5 }); sc.ghost(h, 300, glow(h));
  await sc.tw(h.spr, { x: (h.bx + tx) / 2, y: gy - 210 }, 260, 'Sine.easeOut'); if (sp.fx) void sc.pulse(sp.fx, h.x + 30, h.y - 40, { w0: size * 0.35, w1: size * 0.6, ms: 260 });
  void h.play(sp.clips[0], { fps: 30 }); await sc.tw(h.spr, { x: tx, y: gy }, 180, 'Cubic.easeIn'); h.airY = null;
  for (let i = 0; i < bs.length; i++) { txPlay('tx_slam', 0.9); const at = touched(c, bs[i]); void sc.pulse(sp.ground ?? sp.end!, ctr.x, gy, { w0: size * 0.5, w1: size * (1.5 + i * 0.5), ms: 380, depth: 5 }); for (const id of at) impact(sc, sp.hit, sc.viewPos(id), size * 0.7); landBeat(c, bs[i]); sc.shake(260, 0.01); await sc.wait(220); }
  if (sp.end) { impact(sc, sp.end, { x: ctr.x, y: ctr.y }, size * 1.4); await sc.wait(200); }
  await retreat(sc, h, 280);
};

const creature: Move = async (sc, c, h, sp, foes) => {
  const bs = beats(c.ab, c.maxIdx), size = sp.size ?? 420, ctr = centroid(sc, foes);
  if (sp.ground) void sc.pulse(sp.ground, ctr.x, ctr.y, { w0: 120, w1: size, ms: 900, a: 0.75, depth: 8 });
  txPlay('tx_charge'); await cast(h, sp.clips[0], 22); if (sp.clips[1]) await cast(h, sp.clips[1], 24);
  const from = { x: h.x + 40, y: ctr.y - 50 }, beast = sc.img(sp.fx!, from.x, from.y, { w: size * 0.45, a: 0 }); txPlay('tx_transform', 0.5); sc.shake(500, 0.004);
  await sc.tw(beast, { alpha: 0.96, scaleX: beast.scaleX * 2.1, scaleY: beast.scaleY * 2.1 }, 260);
  await sc.tw(beast, { x: ctr.x - 40, y: ctr.y - 20 }, 330, 'Cubic.easeIn');
  const split = Math.max(1, Math.ceil(bs.length / 2));
  for (let i = 0; i < bs.length; i++) {
    if (i === split) { sc.tweens.add({ targets: beast, x: beast.x + 190, alpha: 0, duration: sc.T(300) }); if (sp.end) impact(sc, sp.end, ctr, size); sc.camFlash(130, 255, 230, 200); }
    txPlay('tx_burst', 0.85); const at = touched(c, bs[i]); for (const id of at) impact(sc, sp.hit, sc.viewPos(id), size * 0.5); landBeat(c, bs[i]); sc.shake(200, 0.008); await sc.wait(170);
  }
  if (bs.length <= split && sp.end) impact(sc, sp.end, ctr, size);
  await sc.tw(beast, { alpha: 0, x: beast.x + 120 }, 260); beast.destroy(); await sc.wait(120);
};

const cut: Move = async (sc, c, h, sp, foes) => {
  const bs = beats(c.ab, c.maxIdx), size = sp.size ?? 160;
  await cast(h, sp.clips[0], 24);
  for (let i = 0; i < bs.length; i++) {
    const at = touched(c, bs[i]), list = at.length ? at : foes.slice(0, 1), ctr = centroid(sc, list); txPlay('tx_beam', 0.6);
    if (sp.fx) { const wide = list.length > 1 ? Math.max(size, Math.abs(sc.viewPos(list[list.length - 1]).x - sc.viewPos(list[0]).x) + size) : size; void sc.pulse(sp.fx, ctr.x, ctr.y, { w0: wide * 0.5, w1: wide, ms: 260, rot: i % 2 ? 0.55 : -0.35 }); }
    await sc.wait(110); for (const id of list) impact(sc, sp.hit, sc.viewPos(id), size * 0.9); landBeat(c, bs[i]); sc.shake(100, 0.004); await sc.wait(120);
  }
  if (sp.end) { impact(sc, sp.end, centroid(sc, foes), size * 1.6); await sc.wait(180); }
};

const self: Move = async (sc, c, h, sp, foes) => {
  txPlay('tx_charge', 0.8); const size = sp.size ?? 170;
  if (sp.ground) void sc.pulse(sp.ground, h.x, h.y, { w0: 70, w1: size * 1.7, ms: 620, a: 0.9, depth: 8 });
  await cast(h, sp.clips[0], 22, () => { if (sp.fx) void sc.pulse(sp.fx, h.x + 16, h.y - 76, { w0: size * 0.4, w1: size * 1.15, ms: 520 }); sc.camFlash(110, 180, 170, 255); });
  if (c.hits.length) for (const b of beats(c.ab, c.maxIdx)) { txPlay('tx_burst', 0.8); const at = touched(c, b); for (const id of at.length ? at : foes) impact(sc, sp.hit ?? sp.ground, sc.viewPos(id), size); landBeat(c, b); sc.shake(180, 0.006); await sc.wait(220); }
  await sc.wait(240);
};

const mark: Move = async (sc, _c, h, sp, foes) => {
  await cast(h, sp.clips[0], 22); const p = feet(sc, foes[0]); txPlay('tx_charge', 0.7);
  void sc.pulse(sp.ground!, p.x, p.y, { w0: 60, w1: sp.size ?? 190, ms: 600, a: 0.95, depth: 5 });
  for (let i = 0; i < 3; i++) { sc.time.delayedCall(sc.T(i * 110), () => { void sc.pulse(sp.fx ?? SPEAR_FALL, p.x - 40 + i * 40, p.y - 270, { w0: 30, w1: 110, ms: 460 }); txPlay('tx_pillar', 0.4); }); }
  await sc.wait(620);
};

const ally: Move = async (sc, c, h, sp) => {
  await cast(h, sp.clips[0], 22); const to = sc.heroes.get(c.targets[0]) ?? h; txPlay('tx_charge', 0.7);
  const g = sc.copyOf(h, h.x, h.y, 0xdfe8ff, 0.7); await sc.tw(g, { x: to.x + 54, y: to.y - 4, alpha: 0.55 }, 360, 'Cubic.easeOut');
  if (sp.ground) void sc.pulse(sp.ground, to.x, to.y + 4, { w0: 80, w1: 240, ms: 520, depth: 8 }); impact(sc, sp.fx, { x: to.x + 40, y: to.y - 70 }, 150); await sc.wait(260); g.destroy();
};

/* ------------------------------------------------------------------ B38's Kai sequences */
async function novaBurst(sc: BattleScene, c: Ctx, foes: string[]) {
  txPlay('tx_burst'); for (const id of foes) { const p = sc.viewPos(id); void sc.pulse('kk/burst', p.x, p.y, { w0: 100, w1: 300, ms: 400 }); } sc.shake(240, 0.006); c.landIdx(0); await sc.wait(240);
  for (const id of foes) { const p = sc.viewPos(id); void sc.pulse('kk/orb', p.x, p.y, { w0: 90, w1: 220, ms: 320, a: 0.9 }); } c.landIdx(1);
}
const kai_lance: Move = async (sc, c, h) => {
  txPlay('tx_charge', 0.6);
  const fire = async () => { const m = muzzle(h), foes = c.targets, p = sc.viewPos(foes[0]); for (let k = 0; k <= c.maxIdx; k += 2) { txPlay('tx_beam'); sc.line(m, p, 0xfff1b0, 7, 260); sc.blip('kk/sbeam', p.x, p.y, { w: 120, a: 0.9, rot: Math.atan2(p.y - m.y, p.x - m.x) }, 240); void sc.pulse('ab/impact', p.x, p.y, { w0: 60, w1: 160, ms: 240 }); c.landIdx(k); for (const nb of foes.slice(1)) { sc.line(p, sc.viewPos(nb), 0xffe29a, 4, 220); void sc.pulse('ab/impact', sc.viewPos(nb).x, sc.viewPos(nb).y, { w0: 40, w1: 110, ms: 220 }); } c.landIdx(k + 1); await sc.wait(150); } };
  let run: Promise<void> | null = null; await h.play('Beam', { stopAt: 18, fps: 22, events: { 4: () => sc.blip('ab/flash', muzzle(h).x, muzzle(h).y, { w: 70, a: 0.9 }, 300), 10: () => { run = fire(); } } }); await (run ?? fire()); await sc.wait(160);
};
const kai_nova: Move = async (sc, c, h, _sp, foes) => {
  let orb0: Phaser.GameObjects.Sprite | null = null; const ctr = centroid(sc, foes);
  await h.play('Sphere', { stopAt: 19, fps: 22, events: { 7: () => { const p = hand(h); orb0 = sc.img('kk/orb', p.x - 6, p.y - 22, { w: 20, a: 0.95 }); sc.tweens.add({ targets: orb0, scale: orb0.scale * 4.2, duration: sc.T(420), ease: 'Sine.easeOut' }); }, 16: () => { if (orb0) { const o = orb0, p = hand(h); void sc.fly('kk/orb', p, ctr, 360, { w: 96, arc: 60, rotate: false }).then(() => { void novaBurst(sc, c, foes); }); o.destroy(); orb0 = null; } } } });
  await sc.wait(620);
};
const kai_scatter: Move = async (sc, c, h, _sp, foes) => {
  const run = async () => { const m = muzzle(h); for (let w = 0; w <= c.maxIdx; w++) { const arr: Promise<void>[] = []; txPlay('tx_bolt'); for (let k = 0; k < 3; k++) { const t = sc.viewPos(foes[(w * 3 + k) % foes.length]), to = { x: t.x + ((k * 17 + w * 11) % 48) - 24, y: t.y + ((k * 23 + w * 7) % 52) - 26 }; arr.push(new Promise(res => { sc.time.delayedCall(sc.T(k * 55), () => { void sc.fly('ab/orb', m, to, 210, { w: 34, tint: 0xffc060, arc: 24 }).then(() => { void sc.pulse('ab/impact', to.x, to.y, { w0: 36, w1: 100, ms: 200 }); res(); }); }); })); } await Promise.all(arr); c.landIdx(w); await sc.wait(60); } };
  let job: Promise<void> | null = null; await h.play('Beam', { stopAt: 18, fps: 22, events: { 10: () => { job = run(); } } }); await (job ?? run()); await sc.wait(120);
};
const kai_rise: Move = async (sc, c, h, _sp, foes) => {
  await cast(h, 'Slam', 22);
  const mk = (x: number, y: number) => { void sc.pulse('kk/sigil', x, y + 6, { w0: 60, w1: 150, ms: 360, a: 0.8, depth: 5 }); const im = sc.img('kk/pillar', x, y + 8, { w: 100, oy: 0.95, a: 0.95 }); const full = im.scaleX * 1.25; im.setScale(im.scaleX, full * 0.1); sc.tweens.add({ targets: im, scaleY: full, duration: sc.T(150), ease: 'Cubic.easeOut', onComplete: () => { sc.tweens.add({ targets: im, alpha: 0, duration: sc.T(260), onComplete: () => im.destroy() }); } }); };
  const prime = sc.foe(foes[0]);
  for (const b of beats(c.ab, c.maxIdx)) { txPlay('tx_pillar'); mk(prime.x + (b[0] % 3 - 1) * 16, prime.y); if (b.length > 1) for (const nb of foes.slice(1)) mk(sc.foe(nb).x, sc.foe(nb).y); sc.shake(90, 0.003); await sc.wait(90); landBeat(c, b); await sc.wait(80); }
  await sc.wait(200);
};
const kai_crucible: Move = async (sc, c, h, _sp, ids) => {
  await cast(h, 'Slam', 22);
  const ctr = centroid(sc, ids), gy = Math.max(...ids.map(id => sc.foe(id).y)) + 4; const sg = sc.img('kk/sigil', ctr.x, gy, { w: 70, a: 0, depth: 5 }); sc.tweens.add({ targets: sg, alpha: 0.95, scale: sg.scale * 5, duration: sc.T(420) });
  const gl = sc.img('kk/glyph', ctr.x, gy, { w: 200, a: 0.6, depth: 5 }); sc.tweens.add({ targets: gl, angle: 360, duration: sc.T(1800) });
  const back = ids.map(id => { const v = sc.foe(id), x = v.spr.x; sc.tweens.add({ targets: v.spr, x: x + (ctr.x - x) * 0.35, duration: sc.T(380), ease: 'Sine.easeInOut' }); return { v, x }; });
  await sc.wait(420); txPlay('tx_charge');
  for (let k = 0; k < c.maxIdx; k++) { txPlay('tx_pillar', 0.7); void sc.pulse('kk/tpring', ctr.x, ctr.y, { w0: 80, w1: 400, ms: 360, a: 0.9 }); sc.shake(90, 0.003); c.landIdx(k); await sc.wait(260); }
  txPlay('tx_burst'); void sc.pulse('kk/erupt', ctr.x, gy, { w0: 220, w1: 360, ms: 700, oy: 0.95 }); for (const id of ids) { const p = sc.viewPos(id); void sc.pulse('kk/burst', p.x, p.y, { w0: 120, w1: 340, ms: 420 }); } sc.shake(420, 0.011); sc.camFlash(140, 255, 220, 140); c.landIdx(c.maxIdx);
  await sc.wait(260); for (const b of back) void sc.tw(b.v.spr, { x: b.x }, 240); sg.destroy(); gl.destroy(); await sc.wait(240);
};
const kai_lunge: Move = async (sc, c, h, _sp, foes) => {
  const f = sc.foe(foes[0]); let o: Phaser.GameObjects.Sprite | null = null;
  await h.play('Lunge', { stopAt: 2, fps: 18, events: { 0: () => { const p = hand(h); o = sc.img('kk/orb', p.x, p.y - 16, { w: 18 }); sc.tweens.add({ targets: o, scale: o.scale * 5, angle: 360, duration: sc.T(520) }); } } });
  await sc.wait(340); (o as Phaser.GameObjects.Sprite | null)?.destroy();
  txPlay('tx_dash'); void h.play('Dash', { fps: 34, stopAt: 6 }); sc.blip('b14/comet_streak', h.x, h.y - 78, { w: 260, a: 0.8, ox: 1 }, 260); await sc.tw(h.spr, { x: f.x - 96 - f.cfg.w * 0.28, y: f.y + 6 }, 150, 'Cubic.easeIn');
  c.landIdx(0); txPlay('tx_hit_heavy'); void sc.pulse('kk/slash', f.center.x - 20, f.center.y, { w0: 80, w1: 220, ms: 220, rot: -0.4, tint: 0xffc060 }); void h.play('Uppercut', { stopAt: 9, fps: 30 }); await sc.wait(150);
  void sc.pulse('kk/comet', f.center.x, f.y + 6, { w0: 150, w1: 420, ms: 520, oy: 0.82 }); void sc.pulse('kk/burst', f.center.x, f.center.y, { w0: 120, w1: 360, ms: 380 }); sc.shake(260, 0.008); c.landIdx(1); sc.camFlash(110, 255, 220, 140); await sc.wait(200);
  await retreat(sc, h, 260);
};

const STYLES: Record<Choreo['style'], Move> = { combo, volley, beam, orb, field, rain, rush, leap, creature, cut, self, mark, ally, kai_lance, kai_nova, kai_scatter, kai_rise, kai_crucible, kai_lunge };

/** A transformation: the stage dims and the camera leans in, energy gathers while the new contour ignites on the body, then the form breaks out with a flash, shockwaves, rising light and its crest behind the hero. */
async function reveal(sc: BattleScene, c: Ctx, h: HeroView) {
  const enter = c.aux.find(e => e.t === 'form' && e.op === 'enter'), form = enter && enter.t === 'form' ? enter.form : h.form;
  const r = REVEAL[h.hero][form], name = HEROES[h.hero].forms[form].name, calm = sc.reducedEffects, hex = `#${r.tint.toString(16).padStart(6, '0')}`;
  const x = h.x, y = h.y, chest = { x: x + 6, y: y - 76 };
  h.spotlight = true; const lift = sc.dim(calm ? 0.3 : 0.62, 360); void sc.focus(x + 130, y - 110, calm ? 1.05 : 1.34, 520);
  // gather: rings close on the body, motes are drawn in, the ground sigil turns
  txPlay('tx_charge'); const sigil = sc.img(r.ground, x, y + 6, { w: 90, a: 0, depth: 22 }); sc.tweens.add({ targets: sigil, alpha: 0.9, scale: sigil.scale * 3.4, duration: sc.T(900), ease: 'Sine.easeOut' });
  for (let i = 0; i < 4; i++) sc.time.delayedCall(sc.T(i * 170), () => { void sc.pulse('kk/tpring', chest.x, chest.y, { w0: 340 - i * 40, w1: 40, ms: 520, a: 0.75, tint: r.tint, depth: 24 }); h.boost = Math.min(0.7, 0.2 + i * 0.16); });
  if (!calm) for (let i = 0; i < 22; i++) sc.time.delayedCall(sc.T(i * 34), () => { const ang = Math.random() * Math.PI * 2, d = 130 + Math.random() * 110, m = sc.img('ab/flash', chest.x + Math.cos(ang) * d, chest.y + Math.sin(ang) * d * 0.7, { w: 12 + Math.random() * 16, tint: r.tint, depth: 27, a: 0 }); void sc.tw(m, { x: chest.x, y: chest.y, alpha: 0.95 }, 380, 'Cubic.easeIn').then(() => m.destroy()); });
  await sc.wait(330); sc.edgePreview(h, form); sc.shake(520, 0.003);
  await sc.wait(420);
  // break: the silhouette goes white, the form swaps and everything releases outward
  const white = sc.copyOf(h, h.x, h.y, 0xffffff, 0.95); sc.flash(white, 0xffffff, 900); white.setDepth(28); sc.tweens.add({ targets: white, alpha: 0, scale: 1.45, duration: sc.T(420), onComplete: () => white.destroy() });
  sc.edgePreview(h, null); h.setForm(form); h.boost = 1.4; txPlay('tx_transform'); sc.camFlash(260, 255, 240, 220); sc.shake(520, 0.011);
  const crest = sc.img(r.burst, x + 4, y - 110, { w: 200, a: 0, depth: 23 }); sc.tweens.add({ targets: crest, alpha: 0.95, scale: crest.scale * 2.15, y: y - 150, duration: sc.T(520), ease: 'Back.easeOut' });
  for (let i = 0; i < 3; i++) sc.time.delayedCall(sc.T(i * 130), () => { void sc.pulse('kk/tpring', x, y + 4, { w0: 90, w1: 620 + i * 160, ms: 620, a: 0.8 - i * 0.18, tint: r.tint, depth: 22 }); });
  void sc.pulse('ab/ring', chest.x, chest.y, { w0: 80, w1: 560, ms: 520, a: 0.85, tint: r.tint, depth: 29 });
  if (!calm) for (let i = 0; i < 30; i++) sc.time.delayedCall(sc.T(i * 26), () => { const m = sc.img('ab/flash', x + (Math.random() - 0.5) * 150, y - Math.random() * 40, { w: 8 + Math.random() * 18, tint: r.tint, depth: i % 2 ? 27 : 24, a: 0.95 }); void sc.tw(m, { y: m.y - 150 - Math.random() * 150, alpha: 0, scaleX: m.scaleX * 0.3 }, 800, 'Sine.easeOut').then(() => m.destroy()); });
  sc.float(x + 6, y - 196, name.toUpperCase(), { color: hex, size: 40, ms: 1700 });
  if (h.has('Transform')) await h.play('Transform', { fps: 18 });
  h.idle(); h.boost = Math.max(h.boost, 0.9); await sc.wait(360);
  sc.tweens.add({ targets: [crest, sigil], alpha: 0, duration: sc.T(460), onComplete: () => { crest.destroy(); sigil.destroy(); } });
  lift(); await sc.wait(300); h.spotlight = false;
}

/** The shared commands, coloured by the hero's current form. */
async function command(sc: BattleScene, c: Ctx, h: HeroView): Promise<boolean> {
  const tint = glow(h);
  if (c.ab.kind === 'guard') { txPlay('tx_guard'); await sc.tw(h.spr, { scaleY: 0.94 }, 90); void sc.pulse('ab/dome', h.x + 8, h.y - 72, { w0: 130, w1: 190, ms: 420, a: 0.9, tint: 0x9fe8ff }); await sc.tw(h.spr, { scaleY: 1 }, 140); await sc.wait(120); return true; }
  if (c.ab.kind === 'charge') { txPlay('tx_charge'); const base = { x: h.x, y: h.y - 78 }; for (let i = 0; i < 4; i++) sc.time.delayedCall(sc.T(i * 90), () => { void sc.pulse('kk/tpring', base.x, base.y, { w0: 260 - i * 20, w1: 40, ms: 520, a: 0.7, tint }); }); await sc.tw(h.spr, { scaleY: 0.95 }, 220); sc.blip('ab/flash', base.x, base.y, { w: 120, tint }, 300); await sc.tw(h.spr, { scaleY: 1 }, 130); await sc.wait(180); return true; }
  if (c.ab.kind === 'transform') { await reveal(sc, c, h); return true; }
  if (c.ab.kind === 'revert') { txPlay('tx_revert'); void sc.pulse('kk/halo', h.x, h.y, { w0: 240, w1: 80, ms: 380, a: 0.7 }); await sc.wait(220); return true; }
  return false;
}
export async function heroMove(sc: BattleScene, c: Ctx): Promise<void> {
  const h = sc.hero(c.actor); if (await command(sc, c, h)) return;
  const sp = CHOREO[c.ab.id], foes = c.targets.filter(id => sc.foes.has(id));
  if (!sp) { console.error(`[tactics] no choreography for ${c.ab.id}`); await sc.wait(200); return; }
  if (sp.call) call(sc, c.ab, glow(h));
  const list = foes.length ? foes : [...sc.foes.keys()].filter(id => !sc.foes.get(id)!.ko).slice(0, 1);
  if (foes.length) { const f = sc.foe(foes[0]); void sc.focus((h.bx + f.x) / 2 + 20, (h.by + f.y) / 2 - 40, c.ab.target === 'all' ? 1.03 : 1.06, 260); }
  await STYLES[sp.style](sc, c, h, sp, list);
}
