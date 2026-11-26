/** Phaser views for Tactics actors. They only draw: every number they show was decided by the engine. Kai uses the real east-facing Rush sheets at native scale; foes use the Rush enemy / boss sheets mirrored to face the party. */
import Phaser from 'phaser';
import { ASSET_BASE } from '../../app/assetBase';

export const SW = 1280, SH = 720;
export interface ClipInfo { frames: number; fps: number; loop: boolean; fw: number; fh: number; ox: number; oy: number; events: Record<string, number> }
export type ClipSet = Record<string, ClipInfo>;
export const KAI_FORMS = ['kai', 'kai-f1'] as const;
export const KAI_CLIPS_USED = ['Idle', 'Run', 'BasicPunch', 'Hurt', 'Death', 'Dash', 'Beam', 'Sphere', 'Lunge', 'Uppercut', 'Slam', 'Kick', 'Transform', 'Victory'] as const;
export const heroSheetKey = (form: number, clip: string) => `tx-kai${form}-${clip}`;
export const heroUrl = (form: number, p: string) => `${ASSET_BASE}art/${KAI_FORMS[form]}/east/${p}`;

export function parseClips(raw: unknown): ClipSet {
  const m = raw as { frame_width: number; frame_height: number; origin_px: [number, number]; animations: Record<string, { sheet: string; frames: number; fps: number; loop: boolean; events?: Record<string, number>; frame_width?: number; frame_height?: number; origin_px?: [number, number] }> };
  const out: ClipSet = {};
  for (const [k, a] of Object.entries(m.animations)) { const fw = a.frame_width ?? m.frame_width, fh = a.frame_height ?? m.frame_height, o = a.origin_px ?? m.origin_px; out[k] = { frames: a.frames, fps: a.fps, loop: a.loop, fw, fh, ox: o[0] / fw, oy: o[1] / fh, events: a.events ?? {} }; (out[k] as ClipInfo & { sheet?: string }).sheet = a.sheet; }
  return out;
}
export const clipSheet = (c: ClipInfo): string => (c as ClipInfo & { sheet: string }).sheet;

export interface PlayOpts { fps?: number; stopAt?: number; events?: Record<number, () => void>; loop?: boolean }
export class HeroView {
  readonly spr: Phaser.GameObjects.Sprite; readonly shadow: Phaser.GameObjects.Ellipse; readonly shield: Phaser.GameObjects.Image | null; form = 0; ko = false; aura: Phaser.GameObjects.Image | null = null;
  constructor(private readonly scene: Phaser.Scene, readonly clips: ClipSet[], public bx: number, public by: number, shieldKey: string, readonly speed: () => number) {
    this.shadow = scene.add.ellipse(bx, by + 4, 120, 26, 0x000000, 0.38).setDepth(2);
    this.spr = scene.add.sprite(bx, by, heroSheetKey(0, 'Idle'), 0).setDepth(10 + by / 1000);
    this.shield = scene.textures.exists(shieldKey) ? scene.add.image(bx, by - 80, shieldKey).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0).setScale(0.9).setDepth(12) : null;
    this.build(0); this.build(1); void this.play('Idle', { loop: true });
  }
  private build(form: number) { for (const [name, c] of Object.entries(this.clips[form])) { const key = `${heroSheetKey(form, name)}`, ak = `${key}-a`; if (!this.scene.textures.exists(key) || this.scene.anims.exists(ak)) continue; this.scene.anims.create({ key: ak, frames: this.scene.anims.generateFrameNumbers(key, { start: 0, end: c.frames - 1 }), frameRate: c.fps, repeat: c.loop ? -1 : 0 }); } }
  info(clip: string): ClipInfo { return this.clips[this.form][clip] ?? this.clips[this.form].Idle; }
  place(x: number, y: number) { this.spr.setPosition(x, y).setDepth(10 + y / 1000); this.shadow.setPosition(x, y + 4); this.shield?.setPosition(x + 14, y - 84); }
  get x() { return this.spr.x; } get y() { return this.spr.y; }
  get chest() { return { x: this.spr.x + 10, y: this.spr.y - 78 }; }
  /** Plays one real clip; resolves when it finishes (or at `stopAt`). Frame callbacks fire once each. */
  play(clip: string, o: PlayOpts = {}): Promise<void> {
    return new Promise(res => {
      const c = this.clips[this.form][clip]; const name = c ? clip : 'Idle', ci = this.clips[this.form][name], key = heroSheetKey(this.form, name), ak = `${key}-a`;
      if (!this.scene.textures.exists(key)) { res(); return; }
      const fired = new Set<number>(); let done = false;
      const finish = () => { if (done) return; done = true; this.spr.off('animationupdate', upd); this.spr.off('animationcomplete', fin); res(); };
      const upd = (_a: unknown, f: { index: number }) => { const i = f.index - 1; const cb = o.events?.[i]; if (cb && !fired.has(i)) { fired.add(i); cb(); } if (o.stopAt !== undefined && i >= o.stopAt) finish(); };
      const fin = () => finish();
      this.spr.off('animationupdate').off('animationcomplete');
      this.spr.setTexture(key, 0).setOrigin(ci.ox, ci.oy);
      if (o.loop || ci.loop) { this.spr.play({ key: ak, frameRate: (o.fps ?? ci.fps), repeat: -1 }, true); this.spr.on('animationupdate', upd); if (o.loop) { res(); } return; }
      this.spr.on('animationupdate', upd); this.spr.once('animationcomplete', fin);
      this.spr.play({ key: ak, frameRate: (o.fps ?? ci.fps) * this.speed() }, true);
    });
  }
  idle() { if (this.ko) return; this.spr.off('animationupdate').off('animationcomplete'); void this.play('Idle', { loop: true }); }
  setForm(f: number) { this.form = f; this.idle(); }
  setShield(on: boolean) { if (this.shield) this.scene.tweens.add({ targets: this.shield, alpha: on ? 0.55 : 0, duration: 180 }); }
  destroy() { this.spr.destroy(); this.shadow.destroy(); this.shield?.destroy(); this.aura?.destroy(); }
}

export interface EnemyArt { sheet: string; json: string; scale: number; oy: number; ox: number; crop?: number; pose?: Record<string, number>; hpTop: number; w: number }
export const ENEMY_ART: Record<string, EnemyArt> = {
  pursuer: { sheet: 'art/tactics/foe_pursuer.webp', json: 'art/enemies/pursuer.json', scale: 1.2, ox: 0.5, oy: 0.96, hpTop: 140, w: 100 },
  ranged: { sheet: 'art/enemies/ranged.png', json: 'art/enemies/ranged.json', scale: 1.25, ox: 0.5, oy: 0.96, hpTop: 190, w: 96 },
  warden: { sheet: 'art/tactics/foe_warden.webp', json: 'art/bosses/warden.json', scale: 0.86, ox: 218 / 436, oy: 351 / 439, crop: 408, pose: { rupture_windup: 4, rupture_release: 5, sweep_windup: 6, sweep_strike: 7, charge_windup: 8, charge_strike: 9, recover: 10, hurt: 11, roar: 12, death: 13 }, hpTop: 330, w: 200 },
};
export const enemyKey = (art: string) => `tx-foe-${art}`;
export class EnemyView {
  readonly spr: Phaser.GameObjects.Sprite; readonly shadow: Phaser.GameObjects.Ellipse; shownHp: number; shownBrk = 1; baseScale: number; ko = false; frames: number;
  constructor(scene: Phaser.Scene, readonly id: string, readonly art: string, readonly cfg: EnemyArt, public bx: number, public by: number, hp: number, frames: number, fps: number, readonly speed: () => number) {
    this.frames = frames; this.shownHp = hp; this.baseScale = cfg.scale;
    this.shadow = scene.add.ellipse(bx, by + 4, cfg.w * 1.5, 28, 0x000000, 0.4).setDepth(2);
    this.spr = scene.add.sprite(bx, by, enemyKey(art), 0).setOrigin(cfg.ox, cfg.oy).setScale(cfg.scale).setFlipX(true).setDepth(10 + by / 1000);
    if (cfg.crop) this.spr.setCrop(0, 0, this.spr.width, cfg.crop);
    const ak = `${enemyKey(art)}-loop`; if (!scene.anims.exists(ak)) scene.anims.create({ key: ak, frames: scene.anims.generateFrameNumbers(enemyKey(art), { start: 0, end: cfg.pose ? 3 : frames - 1 }), frameRate: fps, repeat: -1 });
    this.spr.play(ak);
  }
  get x() { return this.spr.x; } get y() { return this.spr.y; }
  get center() { return { x: this.spr.x, y: this.spr.y - this.cfg.hpTop * 0.5 }; }
  place(x: number, y: number) { this.spr.setPosition(x, y).setDepth(10 + y / 1000); this.shadow.setPosition(x, y + 4); }
  /** Holds a named pose of the boss sheet (or just keeps looping for the walk-cycle foes). */
  pose(name: string | null) { const f = name && this.cfg.pose ? this.cfg.pose[name] : undefined; if (f === undefined) { if (!this.spr.anims.isPlaying) this.spr.play(`${enemyKey(this.art)}-loop`); return; } this.spr.anims.stop(); this.spr.setFrame(f); }
  loop() { if (this.ko) return; this.spr.play(`${enemyKey(this.art)}-loop`, true); }
  destroy() { this.spr.destroy(); this.shadow.destroy(); }
}
