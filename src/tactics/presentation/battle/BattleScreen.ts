import { FONT } from './shared';
import Phaser from 'phaser';
import { HEROES } from '../../content';
import { txDuck, txStop } from '../audio';
import type { PaintedId } from '../../../presentation/forms/forms';
import { formReveal } from '../../../ui/revealStore';
import { type HeroView, SH, SW, VH, VW, PX, PY, RES } from '../views';
import type { BattleScene } from '../BattleScene';

/** Everything that addresses the whole view: camera, dimming, cut-ins, banners and floating text. */
export class BattleScreen {
  constructor(private readonly scene: BattleScene) {}

  private readonly ducks: number[] = [];
  private stop = 0;
  rate = 1;
  private wasPaused = false;
  /** foes lifted above a finisher's dimmed stage */ readonly spot = new Set<string>();
  focusP = { z: 1, x: SW / 2, y: SH / 2 };
  /** lowers the score until the returned release is called */
  duck(level: number): () => void {
    this.ducks.push(level);
    txDuck(Math.min(...this.ducks));
    return () => {
      const i = this.ducks.indexOf(level);
      if (i >= 0) this.ducks.splice(i, 1);
      txDuck(this.ducks.length ? Math.min(...this.ducks) : 1);
    };
  }
  /** a few frames of near-stillness on a decisive contact */
  hitstop(ms: number) {
    this.stop = Math.max(this.stop, this.scene.ctl.settings.reduced ? ms * 0.3 : ms);
  }
  hurtVignette() {
    if (this.scene.ctl.settings.reduced) return;
    const r = this.scene.add
      .rectangle(PX(SW / 2), PY(SH / 2), VW * 1.4, VH * 1.4, 0xa01818, 0.2)
      .setDepth(58)
      .setScrollFactor(0);
    this.scene.tweens.add({ targets: r, fillAlpha: 0, duration: this.scene.T(300), onComplete: () => r.destroy() });
  }
  seenBefore(key: string): boolean {
    const had = this.scene.seen.has(key);
    this.scene.seen.add(key);
    return had;
  }
  cutin(hero: string, form: number, title: string, tint: number, ms: number, sub?: string) {
    if (this.scene.ctl.skipping) return;
    const n = this.scene.ctl.announce({
      kind: 'cutin',
      hero,
      form,
      title,
      sub: sub ?? HEROES[hero].forms[form].name,
      tint: `#${tint.toString(16).padStart(6, '0')}`,
      ms: this.scene.T(ms),
    });
    this.scene.time.delayedCall(this.scene.T(ms), () => this.scene.ctl.clearAnnounce(n));
  }
  stamp(title: string, sub: string, grade: 'perfect' | 'good' | 'miss') {
    const n = this.scene.ctl.announce({ kind: 'stamp', title, sub, grade, ms: 1000 });
    this.scene.time.delayedCall(1000, () => this.scene.ctl.clearAnnounce(n));
  }
  focusHome() {
    return this.unfocus();
  }
  /** A bloom on the moment, not the screen: a soft tinted glow centred where the camera is looking (or `at`), peaking well short of white so the blow it marks stays visible. Never a full-frame wash. */
  camFlash(ms: number, r: number, g: number, b: number, at?: { x: number; y: number }) {
    if (this.scene.ctl.settings.reduced || ms <= 0) return;
    const p = at ?? { x: this.focusP.x, y: this.focusP.y + 40 };
    const v = this.scene.add
      .image(p.x, p.y, 'tx-glow')
      .setTint((r << 16) | (g << 8) | b)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(0.42)
      .setDepth(57)
      .setScale(560 / 256, 380 / 256);
    this.scene.tweens.add({
      targets: v,
      alpha: 0,
      scaleX: v.scaleX * 1.25,
      scaleY: v.scaleY * 1.25,
      duration: this.scene.T(ms),
      ease: 'Quad.easeOut',
      onComplete: () => v.destroy(),
    });
  }
  shake(ms: number, k: number) {
    if (!this.scene.ctl.settings.reduced) this.scene.cam.shake(this.scene.T(ms), k);
  }
  /** the stage falls into shadow behind a spotlit hero; returns the release */
  dim(alpha: number, ms: number): () => void {
    const r = this.scene.add
      .rectangle(PX(SW / 2), PY(SH / 2), VW * 1.4, VH * 1.4, 0x03060c, 0)
      .setDepth(20)
      .setScrollFactor(0);
    this.scene.tweens.add({ targets: r, fillAlpha: alpha, duration: this.scene.T(ms) });
    return () => {
      this.scene.tweens.add({ targets: r, fillAlpha: 0, duration: this.scene.T(420), onComplete: () => r.destroy() });
    };
  }
  /** the painted moment, on the stage's own clock: a skip or a pause carries it along */
  async painting(id: PaintedId, first: boolean, ms: number) {
    if (this.scene.ctl.skipping) return;
    formReveal.show(id, first ? 'full' : 'band', this.scene.ctl.settings.reduced);
    await this.scene.wait(ms);
    formReveal.leave();
  }
  edgePreview(h: HeroView, form: number | null) {
    h.igniting = form;
  }
  /** Zoom toward a point, but never past the edge of the backdrop: the centre is clamped so no black ever shows. */
  focus(x: number, y: number, z: number, ms: number) {
    const roomX = (VW / 2) * Math.max(0, 1 - 1 / z),
      roomY = (VH / 2) * Math.max(0, 1 - 1 / z);
    const cx = Phaser.Math.Clamp(x, SW / 2 - roomX, SW / 2 + roomX),
      cy = Phaser.Math.Clamp(y, SH / 2 - roomY, SH / 2 + roomY);
    return new Promise<void>(res => {
      if (this.scene.dead) {
        res();
        return;
      }
      this.scene.tweens.add({
        targets: this.focusP,
        z,
        x: cx,
        y: cy,
        duration: this.scene.T(ms),
        ease: 'Sine.easeInOut',
        onUpdate: () => {
          this.scene.cam.setZoom(this.focusP.z * RES);
          this.scene.cam.centerOn(this.focusP.x, this.focusP.y);
        },
        onComplete: () => res(),
      });
    });
  }
  unfocus() {
    return this.focus(SW / 2, SH / 2, 1, 260);
  }
  float(x: number, y: number, text: string, o: { color?: string; size?: number; stroke?: string; ms?: number } = {}) {
    const t = this.scene.add
      .text(x, y, text, {
        fontFamily: FONT,
        resolution: RES,
        fontStyle: '700',
        fontSize: `${o.size ?? 26}px`,
        color: o.color ?? '#ffffff',
        stroke: o.stroke ?? '#10151c',
        strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setDepth(60);
    this.scene.tweens.add({
      targets: t,
      y: y - 52,
      alpha: { from: 1, to: 0 },
      duration: this.scene.T(o.ms ?? 900),
      ease: 'Cubic.easeOut',
      onComplete: () => t.destroy(),
    });
    return t;
  }
  /** `y`: the names of moves go right under the turn order, clear of the life bars */
  banner(text: string, color = '#ffd98a', sub = '', size = 46, y = 196) {
    const t = this.scene.add
      .text(PX(SW / 2), PY(y), text, {
        fontFamily: FONT,
        resolution: RES,
        fontStyle: '700',
        fontSize: `${size}px`,
        color,
        stroke: '#0a0f14',
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setDepth(70)
      .setScrollFactor(0)
      .setAlpha(0)
      .setScale(1.25);
    const room = this.scene.scale.width * 0.92;
    if (t.width > room) t.setFontSize(Math.floor((size * room) / t.width));
    const u = sub
      ? this.scene.add
          .text(PX(SW / 2), PY(238), sub, {
            fontFamily: FONT,
            resolution: RES,
            fontSize: '20px',
            color: '#cfe7ee',
            stroke: '#0a0f14',
            strokeThickness: 5,
          })
          .setOrigin(0.5)
          .setDepth(70)
          .setScrollFactor(0)
          .setAlpha(0)
      : null;
    this.scene.tweens.add({ targets: [t, ...(u ? [u] : [])], alpha: 1, scale: 1, duration: this.scene.T(260), ease: 'Back.easeOut' });
    this.scene.time.delayedCall(this.scene.T(1300), () =>
      this.scene.tweens.add({
        targets: [t, ...(u ? [u] : [])],
        alpha: 0,
        duration: 380,
        onComplete: () => {
          t.destroy();
          u?.destroy();
        },
      }),
    );
  }
  /** One clock for everything on stage: frozen by pause, near-frozen through a hit-stop, hurried by a skip. The timing window runs on its own presenter clock and is never touched. */
  pace(dt: number) {
    const paused = this.scene.ctl.paused;
    if (paused !== this.wasPaused) {
      this.wasPaused = paused;
      if (paused) {
        txStop();
        txDuck(0.3);
      } else txDuck(this.ducks.length ? Math.min(...this.ducks) : 1);
    }
    if (!paused && this.stop > 0) this.stop -= dt;
    const p = this.scene.ctl.prompt,
      held = !!p?.met,
      rate = paused ? 0 : held || this.stop > 0 ? 0.05 : this.scene.ctl.skipping && !p?.live ? 7 : 1;
    if (rate === this.rate) return;
    this.rate = rate;
    this.scene.tweens.timeScale = rate;
    this.scene.time.timeScale = rate;
    this.scene.anims.globalTimeScale = rate;
  }
}
