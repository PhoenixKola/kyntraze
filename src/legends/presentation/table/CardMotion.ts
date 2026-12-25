import Phaser from 'phaser';
import { CARD } from '../../content/cards';
import type { Snap, SnapUnit } from '../../core/types';
import type { LivingCard } from '../LivingCard';
import { ALLEGIANCE_TINT as TINT, KITS } from '../kits';
import type { LegendsScene, Point } from '../LegendsScene';

/** How a figure on the table moves: landing, recoil, rest, wind-up and cheer. */
export class CardMotion {
  constructor(private readonly scene: LegendsScene) {}

  /** the moment two cards meet: a white star, sparks thrown along the blow, a ring and a push of light */
  impact(at: Point, dir: Point, tint: number, power = 1) {
    if (this.scene.skipping) return;
    this.scene.fx.bloom(at, tint, 260 * power, 380, 0.75);
    for (const [c, w, r] of [
      [0xffffff, 150, 0.2],
      [tint, 230, 0.95],
    ] as const) {
      for (let i = 0; i < 2; i++) {
        const s = this.scene.add
          .image(at.x, at.y, 'lg-orb')
          .setTint(c)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(89)
          .setRotation(r + (i * Math.PI) / 2);
        s.setDisplaySize(w * power, 12 * power);
        this.scene.fx.fade(s, { scaleX: s.scaleX * 1.7, scaleY: 0, alpha: 0 }, 260);
      }
    }
    const n = this.scene.reduced ? 5 : Math.round(15 * power),
      base = Math.atan2(dir.y, dir.x);
    for (let i = 0; i < n; i++) {
      const turn = base + (((i * 0.618) % 1) - 0.5) * (i % 4 ? 1.9 : 6.2),
        far = (70 + ((i * 47) % 90)) * power,
        s = this.scene.add
          .image(at.x, at.y, 'lg-streak')
          .setOrigin(0.9, 0.5)
          .setRotation(turn)
          .setTint(i % 3 ? tint : 0xfff4d8)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(88);
      s.setDisplaySize(30 + ((i * 13) % 34), 7 + (i % 3) * 3);
      this.scene.fx.fade(
        s,
        { x: at.x + Math.cos(turn) * far, y: at.y + Math.sin(turn) * far + 14, alpha: 0, scaleX: s.scaleX * 0.4 },
        300 + ((i * 29) % 240),
      );
    }
    this.scene.fx.ring(at, tint, 120 * power, 120 * power);
  }
  /** a card meets the table: a flat ring runs out and dust rolls to both sides */
  land(a: LivingCard, tint: number, power = 1) {
    if (this.scene.skipping) return;
    const at = { x: a.home.x, y: a.home.y + 58 * a.home.scale },
      s = a.home.scale * power;
    for (let i = 0; i < 2; i++) {
      const r = this.scene.add
        .ellipse(at.x, at.y - 20 * s, 130 * s, 60 * s)
        .setStrokeStyle(i ? 2 : 5, i ? 0xffffff : tint, 0.95)
        .setDepth(11)
        .setBlendMode(Phaser.BlendModes.ADD);
      this.scene.fx.fade(r, { scaleX: 1.9 + i * 0.4, scaleY: 1.9 + i * 0.4, alpha: 0 }, 460 + i * 90);
    }
    for (let i = 0; i < (this.scene.reduced ? 4 : 14); i++) {
      const way = i % 2 ? 1 : -1,
        d = this.scene.add
          .image(at.x + way * (30 + ((i * 17) % 34)) * s, at.y - ((i * 11) % 26), 'lg-glow')
          .setTint(i % 3 ? 0xcfc0ae : tint)
          .setDepth(11.5)
          .setAlpha(0.34);
      d.setDisplaySize(44 * s, 30 * s);
      this.scene.fx.fade(
        d,
        { x: d.x + way * (44 + ((i * 29) % 60)) * s, y: d.y - 10 - ((i * 7) % 20), scaleX: d.scaleX * 2, scaleY: d.scaleY * 2, alpha: 0 },
        520 + ((i * 37) % 260),
      );
    }
    this.scene.fx.bloom({ x: a.home.x, y: a.home.y + 20 }, tint, 250 * s, 360, 0.45);
  }
  /** the struck card: lit from inside, knocked away along the blow, and swung back into its place */
  react(who: LivingCard, weight: number, colour = 0xffffff, dir: Point | null = null) {
    if (this.scene.skipping) return;
    const k = Math.max(0, Math.min(1, weight));
    who.hit(0.45 + 0.3 * k, colour);
    if (who.lift > 0.4) return;
    const v = dir ?? { x: who.side === 0 ? -0.3 : 0.3, y: who.side === 0 ? 1 : -1 },
      d = (12 + 22 * k) * who.home.scale;
    who.busy = true;
    void this.scene
      .tw(
        who,
        {
          x: who.home.x + v.x * d,
          y: who.home.y + v.y * d,
          yaw: v.x * (0.4 + 0.4 * k),
          pitch: -v.y * (0.3 + 0.3 * k),
          angle: v.x * (4 + 7 * k),
        },
        70,
        'Quad.easeOut',
      )
      .then(() => this.rest(who, 300, 'Back.easeOut'));
  }
  /** glides a card home, whatever it was doing */
  async rest(a: LivingCard, ms = 320, ease = 'Cubic.easeInOut') {
    if (!a.active || a.dead) return;
    const f = this.stance(a, this.scene.fieldSnap);
    await this.scene.tw(
      a,
      { x: a.home.x, y: a.home.y + f.y, size: f.size, lift: f.lift, yaw: 0, pitch: 0, angle: 0, pop: 1, popX: 0, popY: 0 },
      ms,
      ease,
    );
    if (!a.active || a.dead) return;
    a.figure = a.frame = 1;
    a.busy = f.lift > 0;
    a.raise(false);
  }
  /** a unit in the current attack stands a step toward the middle */
  stance(a: LivingCard, snap: Snap | null) {
    const on = !!snap?.attack?.lanes.some(l => l.attacker === a.iid || l.blocker === a.iid);
    return on ? { y: a.side === 0 ? -14 : 14, size: 1.05, lift: 0.3 } : { y: 0, size: 1, lift: 0 };
  }
  /** the caster rises out of its frame and gathers itself */
  async gather(a: LivingCard, ms = 240) {
    a.busy = true;
    a.raise(true);
    a.hit(0.35, KITS[a.card]?.tint ?? TINT[CARD[a.card].allegiance]);
    await this.scene.tw(
      a,
      { size: 1.14, lift: 0.8, pop: 1.2, popY: 8, y: a.home.y + (a.side === 0 ? -14 : 14), pitch: 0.12 },
      ms,
      'Back.easeOut',
    );
  }
  cheer(a: LivingCard) {
    if (this.scene.reduced) return;
    void this.gather(a, 420).then(() => this.rest(a, 700));
  }
  /** reports which side's champion stands awakened; the page melts the table into that hero's awakened painting */
  lift(snap: Snap) {
    const up = snap.players.map(p => {
      const c = p.units
        .filter((x): x is SnapUnit => !!x && (CARD[x.def].stage ?? 0) > 0 && !!CARD[x.def].hero)
        .sort((x, y) => (CARD[y.def].stage ?? 0) - (CARD[x.def].stage ?? 0))[0];
      return c ? CARD[c.def].hero! : null;
    }) as [string | null, string | null];
    this.scene.onTable?.(up);
  }
}
