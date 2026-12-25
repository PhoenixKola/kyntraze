import { BASE_URL, formCol, heroCol } from './shared';
import Phaser from 'phaser';
import type { BEvent, BattleResult } from '../../core/battle/shared';
import { UNIT } from '../../content/units';
import { ARRIVE_TICKS, FAM_OF, FORM_COUNT, HERO_FORMS, OVERDRIVE, type FamId, type HeroId } from '../../content/forms';
import { famPalette } from '../../../content/familiars';
import { lightKey } from '../../../game/render/vexTint';
import { cvSfx } from '../audio';
import type { Actor, ViewUnit } from '../Actor';
import { formReveal, warmForms, type RevealMode } from '../../../ui/revealStore';
import { formIdOf, fusionIdOf, type PaintedId } from '../../../presentation/forms/forms';
import { beatKeys, coreUrl } from '../../../presentation/accents';
import type { ConvScene } from '../ConvScene';

/** Units changing: new forms, merges and going back. */
export class Growth {
  constructor(private readonly scene: ConvScene) {}

  /** the familiar matched to a hero on its side */
  private famOf(h: Actor): Actor | undefined {
    if (!h.def.hero) return undefined;
    const key = `fam-${FAM_OF[h.def.hero as HeroId]}`;
    for (const f of this.scene.actors.values()) if (f.def.familiar && f.u.side === h.u.side && f.def.foe === key) return f;
    return undefined;
  }
  /** a hero crosses a form threshold: the core already changed its stats; this shows the awakening on the same tick */
  onForm(a: Actor, e: BEvent, T: number) {
    const h = a.def.hero as HeroId,
      to = e.amount,
      instant = e.dur === 0,
      reduced = this.scene.opts.reducedEffects;
    a.stage = to;
    a.max = e.to;
    a.hp = e.hp;
    a.famStage = Math.min(to, FORM_COUNT[h] - 1);
    a.glowCol = formCol(h, to);
    const f = this.famOf(a);
    if (f) f.famStage = a.famStage;
    if (instant) return;
    a.xform = { t0: T, dur: e.dur };
    a.setPose({ kind: 'idle' });
    const col = formCol(h, to);
    a.glowCol = col;
    this.scene.replay.wave(a, T, 3, col, 0.9);
    if (!(a.u.side === 0 && this.reveal(a, formIdOf(h, HERO_FORMS[h][to].stage), T, 'slim', 1050)))
      this.scene.replay.text(HERO_FORMS[h][to].name.toUpperCase(), a.u.uid, '#ffffff', T, 40, 0.95, 1);
    if (this.live(T)) cvSfx('transform');
    if (!reduced) {
      this.scene.fx.halo(T, 18, a.u.uid, col);
      this.scene.fx.ring(T + 2, 16, a.u.uid, col, 1.1, 4);
      this.scene.fx.burst(T, 14, a.u.uid, col, 14, 1.4);
      this.scene.fx.rise(T, 22, a.u.uid, col);
      this.scene.replay.accent(h, to, 'ground', a.u.uid, T, 22, 'feet', 1.0, 2.4);
      this.scene.replay.accent(h, to, 'finish', a.u.uid, T + 3, 18, 'chest', 0.8, 1.9, 0.8);
    }
    a.flashAt = T;
  }
  /** the painting of a form of one of the player's heroes; an awakening never cuts off a fusion or another painting still on screen */
  private reveal(who: Actor, id: PaintedId | null, T: number, mode: RevealMode, ms: number, first = false): boolean {
    if (!id || !this.live(T) || (!first && this.scene.clock < this.scene.revealUntil)) return false;
    this.scene.revealUntil = this.scene.clock + ms / 50 + 6;
    const host = this.scene.game.canvas.closest<HTMLElement>('.cv-stage');
    if (host) host.dataset.band = this.scene.proj.cell(who.cell).y < this.scene.proj.cy ? 'low' : 'high';
    formReveal.show(id, mode, this.scene.opts.reducedMotion || this.scene.opts.reducedEffects, ms);
    return true;
  }
  private sprite(
    kind: 'wrap' | 'crest' | 'flare',
    fam: FamId,
    hero: HeroId,
    stage: number,
    o: {
      uid: number;
      t0: number;
      dur: number;
      part?: 'feet' | 'chest' | 'head';
      w0: number;
      w1: number;
      dy0?: number;
      dy1?: number;
      a?: number;
      spin?: number;
    },
  ) {
    const base = `cv-fuse-${fam}-${kind}`;
    if (!this.scene.textures.exists(base) || this.scene.sprFx.length > 24) return;
    const pal = famPalette(hero, stage);
    const img = this.scene.add
      .image(0, 0, lightKey(this.scene, base))
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(kind === 'crest' ? pal.accent : pal.edge)
      .setDepth(kind === 'flare' ? 9.6 : 41)
      .setVisible(false);
    this.scene.sprFx.push({
      img,
      t0: o.t0,
      dur: o.dur,
      uid: o.uid,
      part: o.part ?? 'chest',
      w0: o.w0,
      w1: o.w1,
      dy0: o.dy0 ?? 0,
      dy1: o.dy1 ?? 0,
      a: o.a ?? 0.9,
      spin: o.spin ?? 0,
      rot0: 0,
    });
  }
  /** the familiar flies into its hero and the Overdrive begins; each species has its own cinematic, and the rest of the board keeps fighting */
  onMerge(f: Actor, h: Actor, e: BEvent, T: number) {
    const hero = h.def.hero as HeroId,
      fam = FAM_OF[hero],
      reduced = this.scene.opts.reducedEffects,
      stage = h.stage,
      col = heroCol(hero),
      pal = famPalette(hero, stage);
    f.fly = { t0: T, dur: ARRIVE_TICKS, from: f.cell, to: h.cell, out: false };
    f.bond = 0;
    h.bond = 0;
    h.odUntil = T + e.dur;
    h.odFrom = T + ARRIVE_TICKS;
    h.glowCol = col;
    h.flashAt = T;
    if (this.live(T)) cvSfx('overdrive');
    const at = T + ARRIVE_TICKS,
      solo = !this.scene.opts.online;
    this.scene.replay.wave(h, at, 5, col, 1);
    if (h.u.side === 0 && this.reveal(h, fusionIdOf(hero), T, solo ? 'band' : 'slim', 1150, true)) {
      if (solo && this.scene.holds++ < 3) this.scene.freeze = 1000;
    } else this.scene.replay.text(OVERDRIVE[hero].name.toUpperCase(), h.u.uid, '#ffe9b0', at, 50, 1.05, 1);
    if (reduced) return;
    this.scene.fx.tether(T, ARRIVE_TICKS + 4, f.u.uid, h.u.uid, pal.accent, 1.4);
    const W = { dragon: [2.6, 1.0], fox: [2.4, 0.9], phoenix: [2.8, 1.1], guardian: [2.2, 0.8] }[fam as 'dragon'] ?? [2.4, 1.0];
    this.sprite('wrap', fam, hero, stage, {
      uid: h.u.uid,
      t0: at,
      dur: 14,
      w0: W[0],
      w1: 0.7,
      a: 0.9,
      spin: fam === 'fox' ? 5 : fam === 'dragon' ? 3 : 0,
    });
    this.sprite(
      'crest',
      fam,
      hero,
      stage,
      fam === 'phoenix'
        ? { uid: h.u.uid, t0: at, dur: 22, part: 'head', w0: 0.8, w1: 3.2, dy0: 0.2, dy1: -0.9 }
        : fam === 'dragon'
          ? { uid: h.u.uid, t0: at - 2, dur: 24, part: 'head', w0: 1.2, w1: 2.8, dy0: -1.6, dy1: 0.2 }
          : { uid: h.u.uid, t0: at, dur: 20, w0: 1.0, w1: 2.4 },
    );
    this.sprite('flare', fam, hero, stage, { uid: h.u.uid, t0: at, dur: 16, part: 'feet', w0: 1.0, w1: 2.4, a: 0.85 });
    switch (fam) {
      case 'dragon':
        this.scene.fx.shock(at, 14, h.u.uid, pal.edge, 1.7);
        this.scene.fx.halo(at, 22, h.u.uid, col);
        break;
      case 'fox':
        this.scene.fx.tails(at - 2, 28, h.u.uid, pal.accent);
        this.scene.fx.cyclone(at, 16, h.u.uid, col);
        break;
      case 'phoenix':
        this.scene.fx.plume(at, 30, h.u.uid, pal.accent);
        this.scene.fx.rise(at, 26, h.u.uid, pal.edge);
        break;
      case 'guardian':
        this.scene.fx.rune(at - 4, 26, h.u.uid, pal.accent);
        this.scene.fx.rift(at, 18, h.u.uid, col);
        break;
    }
    this.scene.fx.burst(at, 12, h.u.uid, pal.edge, 14, 1.6);
  }
  onReform(f: Actor, e: BEvent, T: number) {
    const h = this.scene.actors.get(e.target),
      reduced = this.scene.opts.reducedEffects;
    if (e.ability === 'absent') {
      f.away = true;
      f.fly = null;
      this.scene.replay.text('STAYS OUT', h?.u.uid ?? f.u.uid, '#c9d6ee', T, 36, 0.8);
      return;
    }
    const from = h?.cell ?? e.cell;
    f.away = false;
    f.cell = e.cell;
    f.fly = { t0: T, dur: ARRIVE_TICKS, from, to: e.cell, out: true };
    if (h?.alive) h.odUntil = Math.min(h.odUntil, T);
    if (this.live(T)) cvSfx('call');
    if (!reduced) {
      this.scene.fx.halo(T, 16, f.u.uid, h ? heroCol(h.def.hero!) : 0xffffff);
      this.scene.fx.ring(T, 14, f.u.uid, 0xffffff, 0.8, 3);
    }
    if (e.ability === 'eject') this.scene.replay.text('EJECTED', f.u.uid, '#ffc2b0', T, 28, 0.8);
  }
  /** each hero line's own Phase 03 elements, fetched for exactly the heroes and forms on the board (and the next form each may reach);
   *  a battle also warms every form its own log awakens to before playback reaches it. Small files; playback never waits on them. */
  private readonly warmed = new Set<string>();
  warmAccents(hero: string, stages: number[]) {
    const max = (FORM_COUNT[hero as HeroId] ?? 1) - 1,
      want = beatKeys(
        hero,
        stages.filter(s => s >= 0 && s <= max),
      ).filter(k => !this.warmed.has(k));
    if (!want.length) return;
    for (const k of want) {
      this.warmed.add(k);
      if (!this.scene.textures.exists(`cv-${k}`)) this.scene.load.image(`cv-${k}`, BASE_URL(coreUrl(k)));
    }
    if (!this.scene.load.isLoading()) this.scene.load.start();
  }
  warmForBattle(result: BattleResult, units: ViewUnit[]) {
    for (const u of units) {
      const h = UNIT[u.def].hero;
      if (h && !UNIT[u.def].familiar) this.warmAccents(h, [u.stage ?? 0]);
    }
    for (const e of result.events)
      if (e.kind === 'form') {
        const u = units.find(x => x.uid === e.actor),
          h = u && UNIT[u.def].hero;
        if (h) this.warmAccents(h, [e.amount]);
        if (h && u.side === 0) warmForms(h, true);
      }
  }
  /** an event the clock reached just now, not one a seek or reconnect is catching up on: only these make a sound */
  private live(T: number) {
    return !this.scene.pb || this.scene.base + this.scene.pb.t - T < 8;
  }
}
