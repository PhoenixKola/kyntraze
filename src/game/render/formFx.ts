import Phaser from 'phaser';
import { FORM_LOOKS, FORM_I_LOOK } from '../../assets/formLooks';
import type { KaiAnimEvent } from '../../assets/kaiAnimation';
import { GroundDecal } from './b14fx';

export const FORM_FX_NAMES = ['glow'] as const;
export const formFxKey = (n: string) => `kaifx-${n}`;
export const formFxUrl = (n: string) => `/art/fx/kai-form/${n}.png`;

/** The FX sprites are drawn with 5x5-px art blocks, twice the pixel density of the first set, so Kai's 0.5 hero scale and the FX share one pixel size. */
const FX_BASE = 0.5;

/** Form I: the floor glow that brightens as the form takes hold and fades out; the reveal material lives in kai/revealKai.ts. Driven by an explicit dt so it freezes with the pause. */
export class FormFx {
  private readonly glow: Phaser.GameObjects.Image;
  private readonly ground: GroundDecal; // B14: ImageGen ember crown on the floor while Flarebound
  private glowLevel = 0;
  private pulse = 0;
  private readonly look = FORM_LOOKS[FORM_I_LOOK];
  constructor(scene: Phaser.Scene) {
    this.ground = new GroundDecal(scene, 'ring_f1', 0xff8a3c, -0.22);
    this.glow = scene.add
      .image(0, 0, formFxKey('glow'))
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(3.5)
      .setVisible(false)
      .setTint(this.look.aura);
  }

  /** x,y = Kai's feet on the ground; k = FX scale (1 at the default 0.5 hero scale). */
  update(dt: number, x: number, y: number, k: number, events: readonly KaiAnimEvent[], reduced: boolean, emphasis = 0) {
    for (const e of events) {
      if (e === 'form_start') this.glowLevel = Math.max(this.glowLevel, 0.25);
      if (e === 'form_commit') this.pulse = 0.5;
    }
    this.glowLevel -= this.glowLevel * Math.min(1, dt * 9);
    this.pulse = Math.max(0, this.pulse - dt);
    this.ground.update(dt, x, y, false, 112 * k, emphasis, reduced);
    const t = performance.now() / 1000,
      gl = this.glowLevel * (0.38 + 0.1 * Math.sin(t * 7) + this.pulse * 1.2);
    this.glow
      .setVisible(this.glowLevel > 0.02)
      .setPosition(x, y - 3)
      .setScale(FX_BASE * k * (1.0 + 0.06 * Math.sin(t * 5)) * (1 + this.pulse))
      .setAlpha(Math.min(1, gl * 0.5 * (1 + 0.4 * emphasis)));
  }

  destroy() {
    this.ground.destroy();
    this.glow.destroy();
  }
}
