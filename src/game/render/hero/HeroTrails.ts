import { vexTint } from '../vexTint';
import Phaser from 'phaser';
import type { GameState } from '../../../sim/GameState';
import { KAI_GROUND_DY } from '../../../assets/kaiAnimation';
import type { EntityRenderer } from '../EntityRenderer';

/** After-images of dashes, blinks and Vex's fury. */
export class HeroTrails {
  constructor(private readonly view: EntityRenderer) {}

  private blinkId = 0;
  private blinkFlicker = 0;
  private ghostClock = 0;
  private furyId = 0;
  private furyBeat = -1;
  private furyTime = -9;
  /** Ren's last Crimson Fury beat and how long ago it landed, from the real ren_auto events (null before the first one) */
  furyView(state: GameState): { beat: number; t: number } | null {
    for (const e of state.abilityEvents)
      if (e.id > this.furyId) {
        this.furyId = e.id;
        if (e.kind === 'ren_auto' || e.kind === 'vex_auto' || e.kind === 'ash_auto') {
          this.furyBeat = (e.n ?? 0) & 3;
          this.furyTime = state.time;
        }
      }
    return this.furyBeat < 0 ? null : { beat: this.furyBeat, t: state.time - this.furyTime };
  }
  /** Vex Rift Reversal: a row of violet afterimages is left along the whole blink path (the shift itself is instant in the sim), and the body flickers in from the exit. */
  blinkTrail(state: GameState, dt: number, reduced: boolean) {
    const c = state.hero === 'vex' ? state.hx.act : null;
    if (c && c.act === 'rift_reversal' && c.sx !== undefined && c.id !== this.blinkId && this.view.hero.visible) {
      this.blinkId = c.id;
      const sx = c.sx,
        sy = (c.sy ?? 0) + KAI_GROUND_DY,
        tx = c.tx ?? sx,
        ty = (c.ty ?? c.sy ?? 0) + KAI_GROUND_DY,
        n = reduced ? 3 : 7;
      for (let k = 0; k < n; k++) {
        const u = k / n;
        this.view.blinkGhosts.push({
          spr: this.view.scene.add
            .sprite(
              sx + (tx - sx) * u,
              sy + (ty - sy) * u + this.view.hoverY,
              this.view.hairLayer.srcKey || this.view.hero.texture.key,
              this.view.hairLayer.srcFrame,
            )
            .setOrigin(this.view.hero.originX, this.view.hero.originY)
            .setScale(this.view.hero.scaleX, this.view.hero.scaleY)
            .setFlipX(this.view.hero.flipX)
            .setBlendMode(Phaser.BlendModes.ADD)
            .setDepth(9.2)
            .setTint(k % 2 ? vexTint(state.player.form).hot : vexTint(state.player.form).main),
          life: 0.42 + u * 0.12,
          max: 0.42 + u * 0.12,
        });
        this.view.blinkGhosts[this.view.blinkGhosts.length - 1].spr.tintMode = Phaser.TintModes.MULTIPLY;
      }
      this.blinkFlicker = 0.3;
    }
    for (let k = this.view.blinkGhosts.length - 1; k >= 0; k--) {
      const g = this.view.blinkGhosts[k];
      g.life -= dt;
      if (g.life <= 0) {
        g.spr.destroy();
        this.view.blinkGhosts.splice(k, 1);
        continue;
      }
      g.spr.setAlpha((g.life / g.max) * 0.85).setScale(g.spr.scaleX * (1 + dt * 0.4));
    }
    if (this.blinkFlicker > 0) {
      this.blinkFlicker -= dt;
      this.view.hero.setAlpha(Math.floor(this.blinkFlicker * 40) % 2 ? 0.45 : 1);
      this.view.legs.setAlpha(this.view.hero.alpha);
    }
  }
  /** Afterimages behind a rushing / dashing hero: pooled additive copies of the current frame that keep its detail, tinted by form (Kai's surge stays a flat blue silhouette), fading in ~0.16 s. */
  ghostTrail(state: GameState, dt: number, x: number, y: number, hero: 'ren' | 'sora' | 'kai', reduced: boolean) {
    const p = state.player,
      surge = state.hero === 'kai' && (state.hx.kk?.surge ?? 0) > 0 && Math.hypot(p.vx, p.vy) > 20,
      fast =
        surge ||
        (state.hero !== 'kai' &&
          (state.hx.act?.act === 'meteor_rush' ||
            ((state.hero === 'ren' || state.hero === 'sora') && p.form >= 1 && state.hx.act?.act === 'scarlet_rampage') ||
            p.dashRemaining > 0)),
      cap = reduced ? 2 : 3;
    this.ghostClock -= dt;
    if (fast && this.ghostClock <= 0 && this.view.hero.visible) {
      this.ghostClock = 0.06;
      let g = this.view.ghosts.find(q => q.life <= 0);
      if (!g && this.view.ghosts.length < cap) {
        g = {
          spr: this.view.scene.add
            .sprite(0, 0, this.view.hairLayer.srcKey || this.view.hero.texture.key, 0)
            .setScale(this.view.hero.scaleX)
            .setBlendMode(Phaser.BlendModes.ADD)
            .setDepth(9.2),
          life: 0,
        };
        this.view.ghosts.push(g);
      }
      if (g) {
        g.life = 0.16;
        g.spr
          .setTexture(this.view.hairLayer.srcKey || this.view.hero.texture.key, this.view.hairLayer.srcFrame)
          .setOrigin(this.view.hero.originX, this.view.hero.originY)
          .setPosition(x, y)
          .setTint(
            surge
              ? 0x4fb8ff
              : state.hero === 'vex'
                ? vexTint(state.player.form).ghost
                : hero === 'ren'
                  ? state.player.form === 2
                    ? 0xc8793a
                    : 0xff3a2e
                  : state.player.form === 2
                    ? 0xf0b8d8
                    : 0x6fc8ff,
          );
        g.spr.tintMode = surge ? Phaser.TintModes.FILL : Phaser.TintModes.MULTIPLY;
      }
    }
    for (const g of this.view.ghosts) {
      if (g.life > 0) {
        g.life -= dt;
        g.spr
          .setVisible(g.life > 0)
          .setAlpha(Math.max(0, g.life / 0.16) * (state.hero === 'kai' ? (p.form ? 0.45 : 0.32) : p.form ? 0.62 : 0.46));
      } else g.spr.setVisible(false);
    }
  }
}
