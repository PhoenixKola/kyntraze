/** Runs a hero command through its declarative timeline: prepare, act, settle, and a cleanup that always runs (dim lifted, score restored, hero upright), even if the scene is torn down midway. */
import { HEROES } from '../content';
import { SH, SW, type HeroView } from './views';
import { CHOREO, type Choreo } from './choreo';
import { FINISHER_MOVES } from './finishers';
import { STYLES, coil, command, followThrough, glow, type Ctx, type Move } from './moves';
import { overdriveReveal } from './overdrive';
import { reveal } from './reveals';
import { ART_MOVES } from './allies';
import { SIGNATURE_MOVES } from './signatures';
import { isFinisher, timelineFor, type FinisherId, type Step } from './timeline';
import type { BattleScene } from './BattleScene';

const SEQUENCES: Record<FinisherId, Move> = { ...FINISHER_MOVES, ...SIGNATURE_MOVES, ...ART_MOVES };

interface Run {
  sc: BattleScene;
  c: Ctx;
  h: HeroView;
  foes: string[];
  again: boolean;
  undo: (() => void)[];
}
const partnersIn = (r: Run) => [...r.sc.heroes.values()].filter(v => v !== r.h && !v.ko && r.c.ab.heroes?.includes(v.hero));
async function step(r: Run, s: Step) {
  const { sc, c, h } = r;
  if (s.do === 'camera') {
    const f = r.foes.length ? sc.foe(r.foes[0]) : null;
    const to =
      s.at === 'home'
        ? { x: SW / 2, y: SH / 2 }
        : s.at === 'self' || !f
          ? { x: h.bx + 110, y: h.by - 110 }
          : s.at === 'target'
            ? f.center
            : { x: (h.bx + f.x) / 2 + 20, y: (h.by + f.y) / 2 - 40 };
    const done = sc.screen.focus(to.x, to.y, sc.reducedEffects ? 1 + (s.zoom - 1) * 0.3 : s.zoom, s.ms);
    if (s.wait || s.at === 'self') await done;
    return;
  }
  if (s.do === 'name') {
    sc.screen.banner(c.ab.name.toUpperCase(), `#${glow(h).toString(16).padStart(6, '0')}`, '', 34, 104);
    return;
  }
  if (s.do === 'cutin') {
    const ms = r.again ? s.ms * 0.6 : s.ms;
    sc.screen.cutin(
      h.hero,
      h.form,
      c.ab.name,
      glow(h),
      ms,
      c.ab.kind === 'ultimate'
        ? 'Ultimate'
        : c.ab.kind === 'link'
          ? `Link · ${c.ab.heroes!.map(x => HEROES[x].name).join(' + ')}`
          : undefined,
    );
    await sc.wait(ms * 0.5);
    return;
  }
  if (s.do === 'dim') {
    for (const p of partnersIn(r)) p.spotlight = true;
    h.spotlight = true;
    r.foes.forEach(id => sc.screen.spot.add(id));
    r.undo.push(sc.screen.dim(sc.reducedEffects ? s.alpha * 0.5 : s.alpha, 300));
    return;
  }
  if (s.do === 'duck') {
    r.undo.push(sc.screen.duck(s.level));
    return;
  }
  if (s.do === 'sound') {
    sc.say(c.snd[s.layer]);
    return;
  }
  if (s.do === 'gather') {
    const ms = r.again ? s.ms * 0.5 : s.ms,
      tint = glow(h),
      at = h.chest;
    sc.fx.motes(at, tint, 20, 'in', ms);
    void sc.fx.pulse('tf/fx_shock', at.x, at.y, { w0: 330, w1: 50, ms, a: 0.85, tint });
    void sc.fx.pulse('tf/fx_shock', h.x, h.y + 4, { w0: 260, w1: 80, ms, a: 0.7, tint, depth: 22, flat: 0.28 });
    h.boost = 1;
    await sc.wait(ms * 0.85);
    return;
  }
  await sc.wait(s.ms);
}

export async function heroMove(sc: BattleScene, c: Ctx): Promise<void> {
  const h = sc.hero(c.actor);
  if (c.ab.kind === 'transform') {
    await reveal(sc, c, h);
    return;
  }
  if (c.ab.kind === 'overdrive') {
    await overdriveReveal(sc, h);
    return;
  }
  if (await command(sc, c, h)) return;
  const art = c.ab.kind === 'ultimate' || c.ab.kind === 'link',
    sp = CHOREO[art ? `${h.hero}_attack0` : c.ab.id];
  if (!sp) {
    console.error(`[tactics] no choreography for ${c.ab.id}`);
    await sc.wait(200);
    return;
  }
  const foes = c.targets.filter(id => sc.foes.has(id)),
    list = foes.length ? foes : [...sc.foes.keys()].filter(id => !sc.foes.get(id)!.ko).slice(0, 1),
    tl = timelineFor(c.ab);
  const r: Run = { sc, c, h, foes, again: sc.screen.seenBefore(`${h.hero}:${c.ab.id}`), undo: [] };
  try {
    for (const s of tl.prepare) await step(r, s);
    // heavy offensive commands are coiled before and followed through after (the signature sequences coil themselves)
    const heavy = tl.tier !== 'basic' && c.ab.target !== 'self' && c.ab.target !== 'ally';
    if (heavy && !art && !(tl.act in SIGNATURE_MOVES)) await coil(h);
    h.owesRecovery = heavy;
    const move = isFinisher(tl.act) ? SEQUENCES[tl.act] : STYLES[tl.act as Choreo['style']];
    await move(sc, c, h, sp, list);
    c.landAll();
    await followThrough(h);
    for (const s of tl.settle) await step(r, s);
  } finally {
    h.owesRecovery = false;
    for (const u of r.undo.reverse()) u();
    sc.screen.spot.clear();
    h.spotlight = false;
    for (const p of partnersIn(r)) {
      p.spotlight = false;
      p.airY = null;
      p.spr.setPosition(p.bx, p.by).setAlpha(1).setAngle(0).setFlipX(false).setVisible(true);
      p.idle();
    }
    h.spr.setAlpha(1).setAngle(0).setVisible(true);
  }
}
