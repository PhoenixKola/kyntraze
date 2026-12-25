import { BossDeath } from './boss/BossDeath';
import { BossStates } from './boss/BossStates';
import { BossWarnings } from './boss/BossWarnings';
import { b17, CRIMSON, PURPLE } from './boss/shared';
import { bossManifestKey, bossSheetKey } from './bossAssets';
import { applyFlash } from './hitFlash';
import Phaser from 'phaser';
import { bossDamageLevel } from './bodyReaction';
import { b21Key } from './b21Assets';
import type { Enemy, GameState } from '../../sim/GameState';
import { BOSSES, SERAPH, WARDEN } from '../../content/bosses';
import { groundDy, type BossKind } from '../../content/enemies';
import { FxPool, vfxKey } from './fxPool';
import { pickView, type EnemyView } from '../../presentation/rush/enemyMotion';
import { bossDeathFrame, pickBossFrame, type BossManifest } from '../../presentation/rush/bossMotion';

/** Boss art: 32 ImageGen poses in each of three views, one packed atlas per view (scripts/build-boss-motion.py); `bossMotion.ts` picks the pose. All hostile areas are drawn from the sim's own hazards/timeline. */
export const BOSS_KINDS: BossKind[] = ['warden', 'seraph'];
import { B17_NAMES, SERAPH_DEATH_S } from './bossPresentation';
export { B17_NAMES, SERAPH_DEATH_S };
const SCALE = 0.5;
const TELE_DEPTH = 5.6;

export interface Ghost {
  spr: Phaser.GameObjects.Sprite;
  view: EnemyView;
  age: number;
  life: number;
  kind: BossKind;
  baseY: number;
  x: number;
  marks: number;
  clock: number;
}

export class BossRenderer {
  readonly fall = new BossDeath(this);
  readonly states = new BossStates(this);
  readonly warnings = new BossWarnings(this);
  readonly manifests = {} as Record<BossKind, BossManifest>;
  private sprite: Phaser.GameObjects.Sprite | null = null;
  private glow: Phaser.GameObjects.Sprite | null = null;
  private spriteKind: BossKind | null = null;
  private bossId = 0;
  t = 0;
  private hp = 0;
  private flash = 0;
  private face: 1 | -1 = 1;
  view: EnemyView = 'east';
  private hurtT = 0;
  private hurtWait = 0;
  ghost: Ghost | null = null;
  private readonly imgs: Phaser.GameObjects.Image[] = [];
  private used = 0;
  readonly pool: FxPool;
  craters: { img: Phaser.GameObjects.Image; age: number }[] = [];
  private prevMode = '';
  private modeLen = 1;
  private strikeT = 0;
  dmgLevel = 0;
  private recoil = 0;
  private leakClock = 0;

  constructor(readonly scene: Phaser.Scene) {
    for (const k of BOSS_KINDS) this.manifests[k] = scene.cache.json.get(bossManifestKey(k)) as BossManifest;
    this.pool = new FxPool(scene, 110);
  }
  /** QA: whether the boss sprite exists, how many telegraph images are in use, pooled fx and crater decals. */
  stats() {
    return {
      boss: this.sprite?.visible ? 1 : 0,
      tele: this.teles,
      fx: this.pool.count,
      craters: this.craters.length,
      ghost: this.ghost ? 1 : 0,
    };
  }

  pose(s: Phaser.GameObjects.Sprite, k: BossKind, v: EnemyView, frame: number) {
    return s.setTexture(bossSheetKey(k, v), String(frame)).setFlipX(v === 'east' && this.face < 0);
  }
  sheetSprite(k: BossKind) {
    const m = this.manifests[k];
    return this.scene.add
      .sprite(0, 0, bossSheetKey(k, 'east'), '0')
      .setOrigin(m.origin_px[0] / m.frame_width, m.origin_px[1] / m.frame_height)
      .setScale(SCALE);
  }
  img(key: string): Phaser.GameObjects.Image {
    let i = this.imgs[this.used];
    if (!i) {
      i = this.scene.add.image(0, 0, key);
      this.imgs.push(i);
    }
    this.used++;
    return i
      .setTexture(key)
      .setVisible(true)
      .setDepth(TELE_DEPTH)
      .setOrigin(0.5, 0.5)
      .setRotation(0)
      .setScale(1)
      .setAlpha(1)
      .clearTint()
      .setBlendMode(Phaser.BlendModes.NORMAL);
  }
  texW(key: string) {
    return this.scene.textures.get(key).getSourceImage().width;
  }

  sync(state: GameState, dtIn: number, reduced: boolean) {
    const running = state.phase === 'running' || state.phase === 'dead' || state.phase === 'victory';
    const dt = running ? Math.min(0.1, dtIn) : 0;
    this.states.events(state, reduced);
    this.used = 0;
    this.teles = 0;
    const boss = state.enemies.find(e => (e.kind === 'warden' || e.kind === 'seraph') && e.hp > 0) ?? null;
    if (boss?.ai) this.drawBoss(state, boss, dt, reduced);
    else if (this.sprite) {
      this.sprite.destroy();
      this.glow?.destroy();
      this.glow = null;
      this.sprite = null;
      this.spriteKind = null;
      this.bossId = 0;
      this.states.clearExtras();
    }
    this.warnings.drawHazards(state, reduced);
    for (let i = this.used; i < this.imgs.length; i++) this.imgs[i].setVisible(false);
    if (this.ghost) {
      const g = this.ghost;
      g.age += dt;
      const u = g.age / g.life;
      if (u >= 1) {
        g.spr.destroy();
        this.ghost = null;
      } else {
        this.fall.deathScript(g, g.kind === 'warden' ? Math.min(1, g.age / BOSSES.warden.deathT) : u, dt, reduced);
        const frame = bossDeathFrame(g.kind, this.manifests[g.kind], u);
        const fade = g.kind === 'seraph' ? (u < 0.72 ? 1 : 1 - (u - 0.72) / 0.28) : u < 0.88 ? 1 : 1 - (u - 0.88) / 0.12;
        g.spr.setFrame(String(frame)).setAlpha(Math.max(0, fade));
        applyFlash(g.spr, u < 0.1 && g.kind === 'warden' ? 1 - u / 0.1 : 0);
      }
    }
    for (let i = this.craters.length - 1; i >= 0; i--) {
      const c = this.craters[i];
      c.age += dt;
      if (c.age > 3.2) {
        c.img.destroy();
        this.craters.splice(i, 1);
      } else c.img.setAlpha(0.75 * Math.min(1, (3.2 - c.age) / 1.4));
    }
    this.pool.update(dt);
  }

  private drawBoss(state: GameState, e: Enemy, dt: number, reduced: boolean) {
    const k = e.kind as BossKind,
      ai = e.ai!,
      def = BOSSES[k],
      m = this.manifests[k],
      p = state.player;
    if (!this.sprite || this.spriteKind !== k || this.bossId !== e.id) {
      this.sprite?.destroy();
      this.glow?.destroy();
      this.states.clearExtras();
      this.sprite = this.sheetSprite(k);
      this.glow = this.sheetSprite(k).setBlendMode(Phaser.BlendModes.ADD).setVisible(false);
      this.spriteKind = k;
      this.bossId = e.id;
      this.hp = e.hp;
      this.dmgLevel = 0;
      this.t = 0;
      this.face = p.x >= e.x ? 1 : -1;
    }
    const spr = this.sprite;
    this.t += dt;
    this.hurtT = Math.max(0, this.hurtT - dt);
    this.hurtWait = Math.max(0, this.hurtWait - dt);
    if (e.hp < this.hp) {
      this.flash = 0.05;
      this.recoil = 0.14;
      if (this.hurtWait <= 0) {
        this.hurtT = 0.16;
        this.hurtWait = 1.4;
      }
    }
    this.hp = e.hp;
    this.flash = Math.max(0, this.flash - dt);
    this.recoil = Math.max(0, this.recoil - dt);
    const lvl = bossDamageLevel(e.hp / e.maxHp, ai.phase === 2 ? 2 : 1); // B21.4: the body wears its real HP/phase: darker scorched plates, then heat leaking from the cracks
    if (lvl > this.dmgLevel) {
      this.dmgLevel = lvl;
      this.scene.events.emit('b21-cue', 'boss_crack', 0.9);
      if (!reduced) {
        this.pool.spawn({
          key: b17('core_flash'),
          x: e.x,
          y: e.y - 30,
          depth: 10.6,
          life: 0.4,
          blend: 'add',
          tint: k === 'warden' ? CRIMSON : PURPLE,
          s0: 0.4,
          s1: 1.4,
          a0: 0.8,
          a1: 0,
        });
        for (let i = 0; i < 5; i++) {
          const a = Math.random() * 6.28;
          const piece =
            k === 'warden'
              ? b21Key('dmg', `slab_${'abcd'[i % 4]}`)
              : b21Key('dmg', ['halo_shard_a', 'halo_shard_b', 'crystal_shard_a', 'crystal_shard_b'][i % 4]);
          this.pool.spawn({
            key: this.scene.textures.exists(piece) ? piece : vfxKey(`debris${i % 4}`, false),
            x: e.x,
            y: e.y - 20,
            depth: 10.2,
            life: 0.6,
            vx: Math.cos(a) * 130,
            vy: Math.sin(a) * 90 - 110,
            ay: 420,
            s0: this.scene.textures.exists(piece) ? 0.32 : 1.2,
            s1: this.scene.textures.exists(piece) ? 0.18 : 0.5,
            a0: 1,
            a1: 0,
            rot: a,
            spin: 8,
          });
        }
      }
    }
    const facing = e.mode === 'move' || e.mode === 'intro' || e.mode === 'phase',
      fx = facing ? p.x - e.x : e.aimX;
    if (e.mode !== 'recover' && Math.abs(fx) > (e.mode === 'move' ? 14 : 0.15)) this.face = fx >= 0 ? 1 : -1;
    const dx = facing ? p.x - e.x : e.aimX,
      dy = facing ? p.y - e.y : e.aimY;
    if (e.mode !== 'recover') this.view = pickView(this.view, dx, dy);
    if (e.mode !== this.prevMode) {
      this.prevMode = e.mode;
      this.modeLen = Math.max(0.05, e.modeT);
      this.strikeT = 0;
    }
    this.strikeT += dt;
    const atk = ai.atk,
      prog = e.mode === 'windup' ? 1 - e.modeT / this.modeLen : 0;
    const frame = pickBossFrame(k, m, {
      mode: e.mode,
      atk,
      prog,
      age: this.strikeT,
      left: e.modeT,
      into: def.intro - e.modeT,
      walkT: this.t,
      hurt: this.hurtT,
    });
    this.pose(spr, k, this.view, frame).setScale(SCALE);
    const feetY = e.y + groundDy(e.radius);
    let hover = 0,
      alpha = 1;
    if (k === 'seraph') {
      hover = -10 - Math.sin(this.t * 3 + 1) * 4;
      if (e.mode === 'intro') {
        const u = Math.min(1, (def.intro - e.modeT) / 0.9);
        hover -= (1 - u) * (1 - u) * 260;
        alpha = Math.min(1, u * 2);
      }
      if (e.mode === 'blink') alpha = 0;
      else if (e.mode === 'windup' && atk === 'blink') alpha = 1 - 0.7 * (1 - e.modeT / SERAPH.blink.windup);
    }
    const shake =
      (e.mode === 'windup' && k === 'warden'
        ? Math.sin(this.t * 55) * (0.5 + (1 - e.modeT / Math.max(0.01, WARDEN.rupture.windup)) * 0.8)
        : 0) * (reduced ? 0 : 1);
    const fs = this.view !== 'east' ? 0 : this.face < 0 ? -1 : 1;
    let act = { rot: 0, dy: 0, sx: 1, sy: 1 }; // weight on top of the drawn poses (squash, brace, a slight turn in profile), never moving the simulated body
    if (k === 'warden' && !reduced) {
      const rel = Math.max(0, 1 - this.strikeT / 0.22);
      if (atk === 'rupture')
        act =
          e.mode === 'windup'
            ? { rot: 0, dy: -4 * prog * prog, sx: 1 - 0.02 * prog, sy: 1 + 0.03 * prog }
            : e.mode === 'strike'
              ? { rot: 0, dy: 4 * rel, sx: 1 + 0.07 * rel, sy: 1 - 0.09 * rel }
              : act;
      else if (atk === 'sweep')
        act =
          e.mode === 'windup'
            ? { rot: -0.06 * fs * prog, dy: 0, sx: 1, sy: 1 }
            : e.mode === 'strike'
              ? { rot: 0.07 * fs * rel, dy: 0, sx: 1 + 0.03 * rel, sy: 1 }
              : act;
      else
        act =
          e.mode === 'windup'
            ? { rot: -0.04 * fs * prog, dy: 2 * prog, sx: 1 + 0.04 * prog, sy: 1 - 0.05 * prog }
            : e.mode === 'strike'
              ? { rot: 0.04 * fs, dy: 0, sx: 1.04, sy: 0.97 }
              : act;
      if (e.mode === 'recover') act = { rot: 0, dy: 1, sx: 1.01, sy: 0.985 + 0.012 * Math.sin(this.t * 7) }; // guard dropped: the slumped body heaves for breath
    }
    const lean = reduced ? 0 : Math.sin((this.recoil / 0.14) * Math.PI) * 3 * (k === 'warden' ? 0.6 : 1.2) * (p.x >= e.x ? -1 : 1);
    spr
      .setPosition(Math.round(e.x + shake + lean), Math.round(feetY + hover + act.dy))
      .setDepth(6.2 + (feetY / 1600) * 1.8)
      .setAlpha(alpha)
      .setRotation(act.rot)
      .setScale(spr.scaleX * act.sx, spr.scaleY * act.sy);
    this.states.damageArt(k, spr, frame, alpha);
    const tints = k === 'warden' ? [0xffffff, 0xf2e6e0, 0xe0c8c4, 0xd2b0ac] : [0xffffff, 0xf4eeff, 0xe6dcf6, 0xd8c8f0];
    spr.tintMode = Phaser.TintModes.MULTIPLY;
    spr.setTint(tints[this.dmgLevel]);
    if (this.dmgLevel >= 2 && !reduced && dt > 0 && e.mode !== 'blink') {
      this.leakClock += dt;
      if (this.leakClock > (this.dmgLevel === 3 ? 0.28 : 0.5)) {
        this.leakClock = 0;
        this.pool.spawn({
          key: b17('core_flash'),
          x: e.x + (Math.random() - 0.5) * e.radius,
          y: feetY - 30 - Math.random() * 40,
          depth: 10.5,
          life: 0.35,
          blend: 'add',
          tint: k === 'warden' ? CRIMSON : PURPLE,
          s0: 0.12,
          s1: 0.3,
          a0: 0.7,
          a1: 0,
          vy: -26,
        });
      }
    }
    // hit feedback on a large body: a short additive brighten over the same frame (a full white fill would erase the silhouette and the telegraph pose)
    if (this.glow)
      this.pose(this.glow, k, this.view, frame)
        .setVisible(this.flash > 0 && !reduced)
        .setPosition(spr.x, spr.y)
        .setDepth(spr.depth + 0.01)
        .setAlpha(0.28);
    this.states.drawStates(e, spr, frame, dt, reduced, feetY, hover);
    this.warnings.drawAttackTele(state, e, ai, feetY, k, reduced);
  }

  teles = 0;
  destroy() {
    this.states.clearExtras();
    this.sprite?.destroy();
    this.glow?.destroy();
    this.ghost?.spr.destroy();
    for (const i of this.imgs) i.destroy();
    for (const c of this.craters) c.img.destroy();
    this.imgs.length = 0;
    this.craters.length = 0;
    this.sprite = null;
    this.ghost = null;
    this.pool.destroy();
  }
}
