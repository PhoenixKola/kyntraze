/** Draws a hero registered after B64 (Astra): the character sprite from the stage set the ProfileAnimator picks, a contact shadow, hit flash and invulnerability flicker, and the hero's own effect layer. Everything is read from the authoritative state; no per-hero branch lives in EntityRenderer except the one that hands over to this class. A hero whose manifests failed to load never gets a substitute body: BootScene stops with the hero, stage and clip named. */
import Phaser from 'phaser';
import type { GameState, InputState } from '../../sim/GameState';
import { PROFILE_REGISTRY_KEY, ProfileAnimator, profileClipFrame, profileTextureKey, stageCount, type HeroRenderProfile, type ProfilePose, type ProfileSet } from '../../assets/heroProfile';
import type { HeroActView } from '../../assets/heroAnimation';
import { KAI_GROUND_DY } from '../../assets/kaiAnimation';
import { AstraFxView } from './astraFx';

export interface HeroFxLike { update(s: GameState, dt: number, reduced: boolean, crowded: boolean, wx: number, wy: number): void; takeShake(): number; cameraZoom(): number; takeHitstop(): number; destroy(): void }
const FX = new Map<string, (scene: Phaser.Scene, mine: boolean) => HeroFxLike>();
export function registerHeroFx(hero: string, make: (scene: Phaser.Scene, mine: boolean) => HeroFxLike) { if (FX.has(hero)) throw new Error(`hero fx for "${hero}" is already registered`); FX.set(hero, make); }
registerHeroFx('astra', (scene, mine) => new AstraFxView(scene, mine));
/** body bob and lift per stage: grounded, barely lifted, weightless (px at the base scale) */
const HOVER = [0, 5, 13] as const, BOB = [0, 1.2, 2.6] as const;

export class RegisteredHeroView {
  readonly anim: ProfileAnimator; readonly fx: HeroFxLike; pose: ProfilePose; private t = 0;
  constructor(private readonly scene: Phaser.Scene, readonly hero: string, readonly profile: HeroRenderProfile, partner: boolean) {
    const sets: ProfileSet[] = []; for (let st = 0; st < stageCount(hero); st++) { const set = scene.registry.get(PROFILE_REGISTRY_KEY(hero, st)) as ProfileSet | undefined; if (!set) throw new Error(`${hero}: sheet set for stage ${st} was not loaded by BootScene`); sets.push(set); }
    this.anim = new ProfileAnimator(profile, sets); this.pose = this.anim.pose();
    const make = FX.get(hero); if (!make) throw new Error(`${hero}: no effect layer registered (registerHeroFx)`); this.fx = make(scene, !partner);
  }
  deathPresented() { return this.anim.deathPresented(); }
  /** One frame: advance the animator, place the sprite, draw the shadow and effects. `ground` draws the contact shadow. */
  update(state: GameState, input: InputState, dt: number, sprite: Phaser.GameObjects.Sprite, legs: Phaser.GameObjects.Sprite, ground: Phaser.GameObjects.Graphics, scale: number, o: { hurt: boolean; moving: boolean; reduced: boolean; crowded: boolean; riposte?: number }): { x: number; y: number } {
    const p = state.player, c = state.hx.act, dead = state.phase === 'dead' || p.hp <= 0; this.t += dt;
    const view: HeroActView | null = c ? { id: c.id, act: c.act, t: c.t, dur: c.dur, face: c.face, released: c.released, moving: c.moving, beats: c.beats, hop: c.hop, hops: c.hops.length, hopT: c.hopT, charge: c.charge } : null;
    const pose = this.anim.update({ dt, alive: !dead, moving: o.moving, inputX: input.x, inputY: input.y, runSpeed: p.speed, dashing: p.dashRemaining > 0, dashX: p.dashDx, dashY: p.dashDy, dashRemaining: p.dashRemaining, hurt: o.hurt, form: p.form, cinema: state.cinema ? { t: state.cinema.t, dur: state.cinema.dur, commitAt: state.cinema.commitAt, to: state.cinema.to } as never : null, act: view, strike: state.hx.strike, od: p.odT > 0 });
    this.pose = pose;
    const set = this.scene.registry.get(PROFILE_REGISTRY_KEY(this.hero, pose.stage)) as ProfileSet, m = set[pose.facing], fr = profileClipFrame(m, pose.clip), key = profileTextureKey(this.hero, pose.stage, pose.facing, pose.clip);
    const stage = Math.min(2, pose.clip === 'Transform' || pose.clip === 'Death' ? 0 : pose.stage), lifted = !dead && !state.cinema ? HOVER[stage] + Math.sin(this.t * 2.2) * BOB[stage] : 0;
    const x = Math.round(p.x), gy = Math.round(p.y + KAI_GROUND_DY), y = gy - Math.round(lifted * (scale / 0.5));
    if (sprite.texture.key !== key) sprite.setTexture(key);
    sprite.setFrame(pose.frame).setOrigin(fr.ox / fr.w, fr.oy / fr.h).setPosition(x, y).setVisible(true).setScale(scale); legs.setVisible(false);
    const hitFlash = !dead && p.invulnerable > 0.6 && !state.hx.act, alpha = !dead && pose.clip !== 'Transform' && p.invulnerable > 0 && Math.floor(state.time * 18) % 2 === 0 ? 0.86 : 1;
    sprite.setAlpha(alpha); sprite.tintMode = Phaser.TintModes.MULTIPLY; if (hitFlash) { sprite.setTint(0xffeef2); sprite.tintMode = Phaser.TintModes.FILL; } else sprite.clearTint();
    const sh = 1 - Math.min(1, (gy - y) / 40) * 0.35; ground.fillStyle(0x000000, 0.34 * sh).fillEllipse(x, gy + 2, 40 * sh, 12 * sh);
    this.fx.update(state, dt, o.reduced, o.crowded, x, y);
    return { x, y };
  }
  destroy() { this.fx.destroy(); }
}
