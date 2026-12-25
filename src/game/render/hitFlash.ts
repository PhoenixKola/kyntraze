import type Phaser from 'phaser';

const TINT_MULTIPLY = 0,
  TINT_ADD = 2; // Phaser.TintModes values; kept numeric so this module stays loadable without Phaser

/** Damage flash: an additive warm-white lift that keeps the sprite's own shading, so a big foe never turns into a flat silhouette. */
export const HIT_FLASH = { life: 0.09, rearm: 0.1, peak: 0.52 } as const;

export interface FlashTrack {
  flash: number;
  flashGap: number;
  flashK: number;
}

/** Arm on damage; a sustained beam or damage-over-time pulses at most every `rearm` seconds instead of holding the flash on. */
export function armFlash(t: FlashTrack, heavy: boolean) {
  if (t.flashGap > 0) return;
  t.flash = HIT_FLASH.life;
  t.flashGap = HIT_FLASH.rearm;
  t.flashK = heavy ? 1 : 0.72;
}
export function tickFlash(t: FlashTrack, dt: number) {
  t.flash = Math.max(0, t.flash - dt);
  t.flashGap = Math.max(0, t.flashGap - dt);
}

/** k in 0..1: 0 clears the tint, 1 is the strongest flash. */
export function applyFlash(spr: Phaser.GameObjects.Sprite | Phaser.GameObjects.Image, k: number) {
  if (k <= 0.01) {
    spr.clearTint();
    spr.tintMode = TINT_MULTIPLY;
    return;
  }
  const a = Math.min(1, k) * HIT_FLASH.peak;
  spr.setTint((Math.round(255 * a) << 16) | (Math.round(222 * a) << 8) | Math.round(230 * a));
  spr.tintMode = TINT_ADD;
}
export const flashLevel = (t: FlashTrack) => (t.flash > 0 ? t.flashK * (t.flash / HIT_FLASH.life) ** 0.6 : 0);
