/** Foe choreography on their real state frames: still at rest, a held wind-up that tells what is coming, the walk cycle only while travelling, a strike frame on contact and a walk home. */
import { ABILITIES } from '../content';
import type { BattleScene } from './BattleScene';
import { FOE_SOUND, MOMENT } from './sound';
import type { Ctx, Pt } from './moves';
import type { EnemyView } from './views';

/** how each foe move is staged */
export const FOE_STYLE: Record<string, 'claw' | 'lunge' | 'bolt' | 'volley' | 'smash' | 'spear' | 'quake' | 'charge'> = { claw_rake: 'claw', rending_lunge: 'lunge', crystal_bolt: 'bolt', shard_volley: 'volley', guard_smash: 'smash', shard_spear: 'spear', fracture_quake: 'quake', crushing_charge: 'charge' };
const RED = 0xff5a4a, VOID = 0xff4a90;
/** where a foe action is aimed: its hero, or the middle of the party */
function aim(sc: BattleScene, targets: string[]): Pt { const hs = targets.map(id => sc.heroes.get(id)).filter(h => !!h), list = hs.length ? hs : [...sc.heroes.values()]; return { x: list.reduce((s, h) => s + h!.bx, 0) / list.length, y: list.reduce((s, h) => s + h!.by, 0) / list.length }; }
const move = (sc: BattleScene, v: EnemyView, x: number, y: number, ms: number, ease = 'Sine.easeInOut') => Promise.all([sc.tw(v.spr, { x, y, angle: 0 }, ms, ease), sc.tw(v.shadow, { x }, ms, ease)]).then(() => undefined);
const glint = (sc: BattleScene, p: Pt, w: number) => { void sc.pulse('tf/fx_perfect', p.x, p.y, { w0: w * 0.4, w1: w, ms: 420, tint: RED }); };
const shock = (sc: BattleScene, x: number, y: number, w: number, ms = 480) => { void sc.pulse('tf/fx_shock', x, y + 4, { w0: w * 0.15, w1: w, ms, a: 0.95, tint: RED, depth: 6, flat: 0.28, ease: 'Cubic.easeOut' }); };
const dust = (sc: BattleScene, x: number, y: number, w: number) => { void sc.pulse('tf/fx_dust', x, y + 12, { w0: w * 0.45, w1: w, ms: 520, a: 0.75, oy: 0.92, depth: 36 }); };

export async function enemyWindup(sc: BattleScene, c: Ctx) {
  const v = sc.foe(c.actor), style = FOE_STYLE[c.ab.id], hero = aim(sc, c.targets), snd = FOE_SOUND[c.ab.id];
  if (snd) sc.say(snd.wind); void sc.focus((v.x + hero.x) / 2, (v.y + hero.y) / 2 - 30, c.targets.length > 1 ? 1.02 : 1.06, 300);
  sc.banner(ABILITIES[c.ab.id].name.toUpperCase(), '#ff9a8a', '', 28);
  const hand = { x: v.center.x - v.cfg.w * 0.45, y: v.center.y - 6 };
  if (style === 'claw' || style === 'lunge') { v.windup(); glint(sc, { x: v.center.x + 8, y: v.y - v.cfg.hpTop * 0.8 }, 110); if (style === 'lunge') shock(sc, v.x, v.y, 230); await move(sc, v, v.bx + (style === 'lunge' ? 38 : 22), v.by, style === 'lunge' ? 420 : 300); }
  else if (style === 'bolt' || style === 'volley') { v.windup(); sc.motes(hand, VOID, style === 'volley' ? 22 : 14, 'in', 400); void sc.pulse('ef-bolt-hit', hand.x, hand.y, { w0: 16, w1: style === 'volley' ? 150 : 100, ms: 440, a: 0.95, tint: 0xff70b0 }); await move(sc, v, v.bx + 10, v.by - (style === 'volley' ? 34 : 16), 380); }
  else if (style === 'smash' || style === 'quake') { v.windup('rupture_windup'); sc.motes({ x: v.center.x - 40, y: v.y - v.cfg.hpTop * 0.85 }, VOID, 24, 'in', 480); shock(sc, v.x - 30, v.y, 420, 620); if (style === 'quake') void sc.pulse('tf/fx_warn', hero.x + 40, hero.y + 4, { w0: 300, w1: 640, ms: 700, a: 0.75, depth: 4, flat: 0.28 }); await move(sc, v, v.bx + 8, v.by - 18, 460); }
  else if (style === 'spear') { v.windup('sweep_windup'); glint(sc, { x: v.center.x + 60, y: v.center.y - 40 }, 150); await move(sc, v, v.bx + 24, v.by, 340); }
  else { v.windup('charge_windup'); dust(sc, v.x + 40, v.y, 260); void sc.pulse('ef-chevron', (v.x + hero.x) / 2, hero.y + 8, { w0: 240, w1: 260, ms: 560, a: 0.75, depth: 4 }); await move(sc, v, v.bx + 44, v.by, 440); }
}

export async function enemyStrike(sc: BattleScene, c: Ctx) {
  const v = sc.foe(c.actor), style = FOE_STYLE[c.ab.id], hero = aim(sc, c.targets), marks = c.targets.map(id => sc.viewPos(id)), hp = { x: hero.x + 10, y: hero.y - 78 }, dodged = c.hits.length > 0 && c.hits.every(x => x.t === 'dodged'), snd = FOE_SOUND[c.ab.id];
  v.spr.clearTint(); const go = () => { if (snd) sc.say(snd.strike); };
  if (style === 'claw') {
    v.walk(); await move(sc, v, hero.x + (dodged ? 60 : 130), hero.y + 4, 190, 'Quad.easeIn'); v.strike(); go(); await move(sc, v, hero.x + (dodged ? -60 : 92), hero.y + 4, 80, 'Cubic.easeIn');
    void sc.pulse('b32/ki_claw', hp.x + 14, hp.y, { w0: 60, w1: 150, ms: 220, rot: -0.7, tint: 0xff6a8a }); c.landIdx(0); await sc.wait(200);
  } else if (style === 'lunge') {
    go(); v.strike(); const from = { x: v.spr.x, y: v.spr.y }, to = { x: hero.x + (dodged ? -80 : 94), y: hero.y + 4 };
    await sc.each({ t: 0 }, { t: 1 }, 270, 'Quad.easeIn', t => { v.spr.setPosition(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t - Math.sin(t * Math.PI) * 130); v.shadow.x = v.spr.x; });
    dust(sc, to.x - 30, to.y, 240); shock(sc, to.x - 40, to.y, 300); for (const r of [-0.8, 0.5]) void sc.pulse('b32/ki_claw', hp.x + 14, hp.y, { w0: 80, w1: 190, ms: 240, rot: r, tint: 0xff5a7a }); sc.shake(220, 0.007); c.landIdx(0); await sc.wait(240);
  } else if (style === 'bolt') {
    await move(sc, v, v.bx, v.by, 90); v.strike(); go(); const from = { x: v.center.x - 54, y: v.center.y - 6 }; void sc.pulse('tf/fx_perfect', from.x, from.y, { w0: 40, w1: 120, ms: 220, tint: VOID });
    sc.streak(from, hp, { w: 22, tint: VOID, ms: 260 }); await sc.fly('ef-bolt', from, hp, 240, { w: 72 }); void sc.pulse('ef-bolt-hit', hp.x, hp.y, { w0: 60, w1: 200, ms: 260 }); c.landIdx(0); if (snd?.impact) sc.say(snd.impact); await sc.wait(160);
  } else if (style === 'volley') {
    await move(sc, v, v.bx, v.by - 20, 90); v.strike();
    for (let w = 0; w <= c.maxIdx; w++) { const from = { x: v.center.x - 54, y: v.center.y - 6 }; go(); await Promise.all(Array.from({ length: Math.max(3, marks.length * 2) }, (_, k) => sc.wait(k * 38).then(() => { const to = marks[k % marks.length]; return sc.fly('ef-bolt', from, { x: to.x + ((k * 29) % 40) - 20, y: to.y + ((k * 47) % 60) - 30 }, 230, { w: 52, arc: ((k % 3) - 1) * 60 }); }))); for (const to of marks) void sc.pulse('ef-bolt-hit', to.x, to.y, { w0: 60, w1: 180, ms: 240 }); if (snd?.impact) sc.say(snd.impact); c.landIdx(w); await sc.wait(80); }
  } else if (style === 'smash') {
    v.walk(); await move(sc, v, hero.x + 220, hero.y - 30, 150); v.strike('rupture_release'); await move(sc, v, hero.x + (dodged ? 20 : 140), hero.y + 4, 110, 'Cubic.easeIn'); go();
    shock(sc, hero.x + 40, hero.y, 560, 520); dust(sc, hero.x + 40, hero.y, 430); sc.shake(320, 0.012); c.landIdx(0); await sc.wait(300);
  } else if (style === 'spear') {
    for (let k = 0; k <= c.maxIdx; k++) { v.walk(); await move(sc, v, hero.x + 250, hero.y + 4, 120); v.strike('sweep_strike'); go(); await move(sc, v, hero.x + (dodged ? 130 : 180) - k * 20, hero.y + 4, 80, 'Cubic.easeIn'); sc.streak({ x: hp.x + 190, y: hp.y - k * 14 }, { x: hp.x - 40, y: hp.y - k * 8 }, { w: 46, tint: VOID, ms: 220 }); c.landIdx(k); await sc.wait(130); if (k < c.maxIdx) { v.windup('sweep_windup'); await move(sc, v, hero.x + 270, hero.y + 4, 100); } }
  } else if (style === 'quake') {
    v.strike('rupture_release'); await move(sc, v, v.bx - 20, v.by + 6, 110, 'Cubic.easeIn'); go(); shock(sc, v.x - 80, v.y, 1500, 620); dust(sc, v.x - 90, v.y, 380); sc.shake(560, 0.013); await sc.wait(260);
    for (const id of c.targets) { const h = sc.heroes.get(id); if (!h) continue; void sc.pulse('tf/fx_column', h.x + 8, h.y + 16, { w0: 70, w1: 130, ms: 520, a: 0.95, tint: VOID, oy: 0.96, depth: 36 }); dust(sc, h.x, h.y, 200); } c.landIdx(0); await sc.wait(320);
  } else {
    v.strike('charge_strike'); go(); sc.say(MOMENT.dash); const from = v.spr.x, to = hero.x + (dodged ? -170 : 150);
    let n = 0; await sc.each({ t: 0 }, { t: 1 }, 230, 'Cubic.easeIn', t => { v.spr.setPosition(from + (to - from) * t, v.by + (hero.y + 4 - v.by) * t); v.shadow.x = v.spr.x; if (++n % 3 === 0) { dust(sc, v.spr.x + 90, hero.y, 170); sc.streak({ x: v.spr.x + 200, y: hp.y }, { x: v.spr.x - 20, y: hp.y }, { w: 60, tint: VOID, ms: 180 }); } });
    shock(sc, hero.x + 40, hero.y, 460); sc.shake(340, 0.013); c.landIdx(0); await sc.wait(260);
  }
}

export async function enemyReset(sc: BattleScene, id: string) {
  const v = sc.foe(id); if (v.ko) return; v.spr.clearTint();
  if (v.cfg.frames.recover !== undefined) { v.recover(); await sc.wait(160); }
  const far = Math.abs(v.spr.x - v.bx) > 60; if (far) v.walk(); else v.rest();
  await Promise.all([move(sc, v, v.bx, v.by, far ? 340 : 200, 'Sine.easeInOut'), sc.focusHome()]); v.rest();
}
