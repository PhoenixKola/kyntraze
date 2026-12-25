/** Overdrive on stage: the familiar spirals into its owner, and the form's great beast stands behind them as a living mantle until the merge ends, when the little one re-forms. */
import { OVERDRIVE } from '../content';
import type { BattleScene } from './BattleScene';
import { MANTLE, revealOf } from './choreo';
import { odSound } from './sound';
import type { HeroView } from './views';
import { fusionIdOf } from '../../presentation/forms/forms';

interface Piece {
  im: Phaser.GameObjects.Sprite;
  dx: number;
  dy: number;
  s: number;
  i: number;
}
export class Mantle {
  private readonly pieces: Piece[] = [];
  private t = 0;
  private presence = 0;
  private leaving = false;
  constructor(
    private readonly sc: BattleScene,
    private readonly owner: HeroView,
    readonly form: number,
  ) {
    for (const [i, [key, dx, dy, w, mirror]] of (MANTLE[owner.hero]?.[form] ?? []).entries()) {
      const im = sc.fx.img(key, owner.x + dx, owner.y + dy, { w, a: 0, keep: true, depth: 8 + i * 0.01 });
      if (mirror) im.setFlipX(true);
      this.pieces.push({ im, dx, dy, s: im.scaleX, i });
    }
  }
  /** instant: the battle was restored mid-Overdrive */
  settle() {
    this.presence = 1;
  }
  update(dt: number, still: boolean) {
    if (!still) {
      this.t += dt / 1000;
      this.presence = Math.max(0, Math.min(1, this.presence + (this.leaving ? -dt / 420 : dt / 520)));
    }
    const calm = this.sc.reducedEffects,
      o = this.owner,
      e = 1 - (1 - this.presence) ** 3;
    for (const p of this.pieces) {
      const breathe = calm ? 0 : Math.sin(this.t * 2.1 + p.i * 1.7);
      p.im
        .setPosition(o.spr.x + p.dx * e + (calm ? 0 : Math.sin(this.t * 1.3 + p.i) * 3), o.spr.y - 80 + (p.dy + 80) * e + breathe * 5)
        .setScale(p.s * (0.35 + 0.65 * e) * (1 + breathe * 0.025))
        .setAlpha((o.ko ? 0 : 0.86) * this.presence * (calm ? 0.75 : 1))
        .setDepth((o.spotlight ? 25.5 : 8) + p.i * 0.01);
    }
  }
  get gone() {
    return this.leaving && this.presence <= 0;
  }
  leave() {
    this.leaving = true;
  }
  destroy() {
    for (const p of this.pieces) p.im.destroy();
    this.pieces.length = 0;
  }
}

/** the activation: the stage dims, the familiar flies in, energy spirals converge and the beast rises behind its owner */
export async function overdriveReveal(sc: BattleScene, h: HeroView) {
  const rule = OVERDRIVE[h.hero]?.[h.form];
  if (!rule) return;
  const again = sc.screen.seenBefore(`od:${h.id}:${h.form}`),
    calm = sc.reducedEffects,
    tint = revealOf(h.hero, h.form).tint,
    snd = odSound(h.hero),
    fam = sc.familiars.get(h.id);
  const undim = sc.screen.dim(calm ? 0.3 : 0.7, 300),
    unduck = sc.screen.duck(0.35);
  h.spotlight = true;
  try {
    void sc.screen.focus(h.x + 110, h.y - 130, calm ? 1.05 : again ? 1.14 : 1.26, 420);
    sc.say(snd.charge);
    const flight = again || calm ? 360 : 820;
    if (!calm)
      for (let i = 0; i < (again ? 2 : 4); i++)
        sc.time.delayedCall(sc.T(i * (flight / 5)), () => {
          void sc.fx.pulse('tf/fx_cue_ring', h.chest.x, h.chest.y, {
            w0: 420 - i * 50,
            w1: 60,
            ms: flight * 0.6,
            a: 0.75,
            tint,
            depth: 27,
          });
          h.boost = Math.min(1, 0.35 + i * 0.2);
        });
    sc.fx.motes(h.chest, tint, again ? 16 : 36, 'in', flight);
    await Promise.all([fam?.merge(flight) ?? sc.wait(flight), sc.wait(flight)]);
    const painted = fusionIdOf(h.hero);
    if (painted) await sc.screen.painting(painted, !again, again ? 560 : 1300);
    sc.screen.float(h.x + 6, h.y - 214, rule.name.toUpperCase(), { color: '#ffe9b0', size: 34, ms: 1500 });
    sc.fx.formShell(h, tint);
    sc.say(snd.burst);
    sc.screen.camFlash(240, (tint >> 16) & 255, (tint >> 8) & 255, tint & 255, h.chest);
    sc.screen.shake(560, 0.013);
    sc.screen.hitstop(again ? 70 : 160);
    h.boost = 1.5;
    sc.raiseMantle(h, false);
    for (let i = 0; i < 3; i++)
      sc.time.delayedCall(sc.T(i * 120), () => {
        void sc.fx.pulse('tf/fx_shock', h.x, h.y + 4, { w0: 90, w1: 700 + i * 180, ms: 620, a: 0.9 - i * 0.2, tint, depth: 22, flat: 0.3 });
      });
    void sc.fx.pulse('tf/fx_column', h.x, h.y + 14, { w0: 150, w1: 300, ms: 760, a: 0.95, tint, oy: 0.96, depth: 24 });
    if (!calm) sc.fx.motes(h.chest, tint, 30, 'out', 900);
    await sc.wait(again ? 420 : 820);
  } finally {
    undim();
    unduck();
    h.spotlight = false;
  }
}
