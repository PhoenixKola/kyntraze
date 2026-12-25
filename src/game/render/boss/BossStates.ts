import { b17, CRIMSON, PURPLE } from './shared';
import { bossFxKey } from '../bossAssets';
import Phaser from 'phaser';
import { b21Key } from '../b21Assets';
import { kick } from '../cameraKick';
import type { Enemy, GameState } from '../../../sim/GameState';
import { BOSSES, SERAPH, WARDEN } from '../../../content/bosses';
import type { BossKind } from '../../../content/enemies';
import { vfxKey } from '../fxPool';
import type { BossRenderer } from '../bossRenderer';

const DUST = 0x7a5a6a; // hostile dust is a muddy mauve, never Kai's cyan / gold

/** What a boss shows of its condition: phases, openings and damage. */
export class BossStates {
  constructor(private readonly view: BossRenderer) {}

  private lastEventId = 0;
  private phaseGlow: Phaser.GameObjects.Sprite | null = null;
  private exposedGlow: Phaser.GameObjects.Sprite | null = null;
  private halo: Phaser.GameObjects.Image | null = null;
  private orbit: Phaser.GameObjects.Image[] = [];
  private coreCrack: Phaser.GameObjects.Image | null = null;
  private introMarks = new Set<number>();
  private clockA = 0;
  private clockB = 0;

  events(state: GameState, reduced: boolean) {
    for (const ev of state.enemyEvents) {
      if (ev.id <= this.lastEventId) continue;
      this.lastEventId = ev.id;
      if (ev.kind === 'hazard_fire') {
        if (ev.tag === 'rupture') {
          const w = this.view.texW(bossFxKey('rupture-burst'));
          this.view.pool.spawn({
            key: bossFxKey('rupture-burst'),
            x: ev.x,
            y: ev.y - 14,
            depth: 10.2,
            life: 0.38,
            s0: (WARDEN.rupture.radius * 1.5) / w,
            s1: (WARDEN.rupture.radius * 1.9) / w,
            a0: 1,
            a1: 0,
            oy: 0.7,
          });
          this.addCrater(ev.x, ev.y, (WARDEN.rupture.radius * 2) / this.view.texW(bossFxKey('rupture-crater')));
          kick(this.view.scene.cameras.main, 70, 0.0022, reduced);
        } else if (ev.tag === 'residue') {
          const w = this.view.texW(bossFxKey('rupture-burst'));
          this.view.pool.spawn({
            key: bossFxKey('rupture-burst'),
            x: ev.x,
            y: ev.y - 10,
            depth: 10.2,
            life: 0.35,
            s0: (SERAPH.blink.residueRadius * 1.5) / w,
            s1: (SERAPH.blink.residueRadius * 1.9) / w,
            a0: 1,
            a1: 0,
            oy: 0.7,
          });
        } else if (ev.tag === 'sweep') {
          const w = this.view.texW(bossFxKey('cone-strike'));
          this.view.pool.spawn({
            key: bossFxKey('cone-strike'),
            x: ev.x,
            y: ev.y,
            depth: 10.1,
            life: 0.22,
            s0: WARDEN.sweep.radius / w,
            s1: (WARDEN.sweep.radius / w) * 1.04,
            a0: 0.95,
            a1: 0,
            rot: Math.atan2(ev.dirY, ev.dirX),
            ox: 0,
            oy: 0.5,
          });
          kick(this.view.scene.cameras.main, 90, 0.003, reduced);
        }
      } else if (ev.kind === 'enemy_phase') {
        const w = this.view.texW(bossFxKey('shock-ring')),
          r = ev.enemy === 'warden' ? 190 : 170;
        this.view.pool.spawn({
          key: bossFxKey('shock-ring'),
          x: ev.x,
          y: ev.y + 12,
          depth: 10,
          life: 0.7,
          s0: (0.2 * r * 2) / w,
          s1: (r * 2) / w,
          a0: 1,
          a1: 0,
        });
        kick(this.view.scene.cameras.main, 260, 0.0035, reduced);
        this.phaseBreak(ev.enemy as BossKind, ev.x, ev.y, reduced);
      } else if (ev.kind === 'enemy_intro') {
        if (ev.enemy === 'seraph')
          this.view.pool.spawn({
            key: bossFxKey('blink-flash'),
            x: ev.x,
            y: ev.y,
            depth: 10.3,
            life: 0.9,
            s0: 1.6,
            s1: 1.1,
            a0: 0.9,
            a1: 0,
            oy: 1,
          });
      } else if (ev.kind === 'enemy_strike' && ev.tag === 'blink_in') {
        this.view.pool.spawn({
          key: bossFxKey('blink-flash'),
          x: ev.x,
          y: ev.y,
          depth: 10.3,
          life: 0.3,
          s0: 1.0,
          s1: 0.7,
          a0: 0.9,
          a1: 0,
          oy: 1,
        });
      } else if (ev.kind === 'enemy_strike' && ev.tag === 'rush_end') {
        const w = this.view.texW(bossFxKey('shock-ring'));
        this.view.pool.spawn({
          key: bossFxKey('shock-ring'),
          x: ev.x,
          y: ev.y + 20,
          depth: 10,
          life: 0.4,
          s0: 0.2,
          s1: 110 / w,
          a0: 0.9,
          a1: 0,
        });
        kick(this.view.scene.cameras.main, 110, 0.0035, reduced);
      } else if (ev.kind === 'enemy_death' && ev.tag === 'boss' && this.view.manifests[ev.enemy as BossKind])
        this.view.fall.startDeath(ev.enemy as BossKind, ev.x, ev.y, reduced);
    }
  }

  /** Phase break (decorative, never damaging): the Warden's armour cracks apart and sheds slabs, the Seraph's halo shatters and flies outward. The persistent phase-2 look is drawn in `drawStates`. */
  private phaseBreak(k: BossKind, x: number, y: number, reduced: boolean) {
    const pool = this.view.pool,
      rnd = Math.random;
    if (k === 'warden') {
      pool.spawn({
        key: b17('core_flash'),
        x,
        y: y - 36,
        depth: 10.6,
        life: 0.5,
        blend: 'add',
        tint: CRIMSON,
        s0: 0.5,
        s1: 1.7,
        a0: 0.9,
        a1: 0,
        rot: 0.2,
      });
      pool.spawn({ key: b17('crack_star'), x, y: y + 22, depth: 2.7, life: 2.4, s0: 0.5, s1: 1.7, sy: 0.5, a0: 0.85, a1: 0 });
      if (reduced) return;
      for (let i = 0; i < 7; i++) {
        const a = -Math.PI / 2 + (rnd() - 0.5) * 2.6,
          v = 150 + rnd() * 140;
        pool.spawn({
          key: b17(i % 3 === 0 ? 'slab_m' : i % 3 === 1 ? 'splinters' : 'slab_l'),
          x,
          y: y - 40,
          depth: 10.2,
          life: 1.0,
          vx: Math.cos(a) * v,
          vy: Math.sin(a) * v - 60,
          ay: 560,
          s0: 0.3 + rnd() * 0.25,
          s1: 0.2,
          a0: 1,
          a1: 0,
          rot: rnd() * 6,
          spin: (rnd() - 0.5) * 10,
        });
      }
    } else {
      pool.spawn({ key: b17('glint'), x, y: y - 40, depth: 10.6, life: 0.5, blend: 'add', tint: 0xffffff, s0: 0.4, s1: 2.0, a0: 1, a1: 0 });
      pool.spawn({ key: b17('halo'), x, y: y - 82, depth: 10.3, life: 0.9, blend: 'add', tint: PURPLE, s0: 0.5, s1: 3.0, a0: 0.9, a1: 0 });
      if (reduced) return;
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * 6.283 + 0.5,
          v = 140;
        pool.spawn({
          key: b17('halo_arc'),
          x,
          y: y - 70,
          depth: 10.2,
          life: 1.0,
          vx: Math.cos(a) * v,
          vy: Math.sin(a) * v * 0.6,
          s0: 0.45,
          s1: 0.3,
          a0: 1,
          a1: 0,
          rot: a,
          spin: 3,
        });
      }
      for (let i = 0; i < 8; i++)
        pool.spawn({
          key: b17('motes'),
          x: x + (rnd() - 0.5) * 60,
          y: y - 40 + (rnd() - 0.5) * 60,
          depth: 10.4,
          life: 1.2,
          blend: 'add',
          vy: -30 - rnd() * 40,
          s0: 0.25,
          s1: 0.12,
          a0: 1,
          a1: 0,
        });
    }
  }

  /** Persistent looks: phase-2 aura (Warden: crimson heat glow + rising embers; Seraph: broken halo + orbiting shards), the exposed weak-point cue, entrance beats and attack anticipation. Hostile palette only. */
  drawStates(e: Enemy, spr: Phaser.GameObjects.Sprite, frame: number, dt: number, reduced: boolean, feetY: number, hover: number) {
    const k = e.kind as BossKind,
      ai = e.ai!,
      def = BOSSES[k],
      pool = this.view.pool,
      rnd = Math.random,
      p2 = ai.phase === 2,
      t = this.view.t;
    const glowOf = (cur: Phaser.GameObjects.Sprite | null) => cur ?? this.view.sheetSprite(k).setBlendMode(Phaser.BlendModes.ADD);
    const place = (g: Phaser.GameObjects.Sprite, tint: number, a: number) =>
      this.view
        .pose(g, k, this.view.view, frame)
        .setVisible(true)
        .setTint(tint)
        .setPosition(spr.x, spr.y)
        .setScale(spr.scaleX, spr.scaleY)
        .setDepth(spr.depth + 0.02)
        .setAlpha(a * spr.alpha);
    if (p2 && e.mode !== 'blink') {
      this.phaseGlow = glowOf(this.phaseGlow);
      place(this.phaseGlow, k === 'warden' ? 0xff2a4a : PURPLE, reduced ? 0.2 : 0.15 + 0.1 * Math.sin(t * 3.2));
    } else this.phaseGlow?.setVisible(false);
    if (ai.exposed && e.mode !== 'blink') {
      this.exposedGlow = glowOf(this.exposedGlow);
      place(this.exposedGlow, 0xfff0f8, reduced ? 0.18 : 0.12 + 0.12 * Math.sin(t * 9));
      if (!reduced) {
        this.clockB += dt;
        if (this.clockB > 0.16) {
          this.clockB = 0;
          pool.spawn({
            key: b17('glint'),
            x: e.x + (rnd() - 0.5) * 36,
            y: feetY + hover - (k === 'warden' ? 56 : 44) + (rnd() - 0.5) * 26,
            depth: spr.depth + 0.1,
            life: 0.3,
            blend: 'add',
            tint: 0xffe0ec,
            s0: 0.08,
            s1: 0.2,
            a0: 1,
            a1: 0,
            rot: rnd(),
          });
        }
      }
    } else this.exposedGlow?.setVisible(false);
    if (k === 'warden' && p2 && !reduced) {
      this.clockA += dt;
      if (this.clockA > 0.2) {
        this.clockA = 0;
        pool.spawn({
          key: b17('core_chunk'),
          x: e.x + (rnd() - 0.5) * 70,
          y: feetY - 6,
          depth: spr.depth + 0.1,
          life: 0.9,
          blend: 'add',
          tint: CRIMSON,
          vy: -50 - rnd() * 30,
          vx: (rnd() - 0.5) * 20,
          s0: 0.1,
          s1: 0.04,
          a0: 0.9,
          a1: 0,
        });
      }
    }
    if (k === 'seraph') {
      const halo = (this.halo ??= this.view.scene.add.image(0, 0, b17('halo'))),
        hy = Math.round(spr.y - 96 + Math.sin(t * 2.4) * 2),
        up = p2 && e.mode !== 'blink';
      if (up)
        halo
          .setVisible(true)
          .setPosition(Math.round(spr.x), hy)
          .setScale(0.86 + 0.04 * Math.sin(t * 3))
          .setBlendMode(Phaser.BlendModes.ADD)
          .setAlpha(0.95 * spr.alpha)
          .setDepth(spr.depth + 0.05)
          .setTint(0xf0e8ff);
      else halo.setVisible(false);
      for (let i = 0; i < 3; i++) {
        const o = (this.orbit[i] ??= this.view.scene.add.image(0, 0, b17('shard_long'))),
          a = t * 1.5 + (i / 3) * 6.283,
          front = Math.sin(a) > 0;
        if (up)
          o.setVisible(true)
            .setPosition(Math.round(spr.x + Math.cos(a) * 50), Math.round(spr.y - 50 + Math.sin(a) * 16))
            .setScale(0.4)
            .setRotation(Math.cos(a) * 0.5)
            .setAlpha(0.95 * spr.alpha)
            .setDepth(spr.depth + (front ? 0.06 : -0.06));
        else o.setVisible(false);
      }
    }
    if (e.mode === 'intro') {
      const into = def.intro - e.modeT,
        hit = (id: number, at: number) => {
          if (into >= at && !this.introMarks.has(id)) {
            this.introMarks.add(id);
            return true;
          }
          return false;
        },
        w = this.view.texW(bossFxKey('shock-ring'));
      if (k === 'warden') {
        for (const [id, at] of [
          [0, 0.35],
          [1, 0.95],
          [2, 1.55],
        ] as const)
          if (hit(id, at)) {
            kick(this.view.scene.cameras.main, 80 + id * 30, 0.0025 + id * 0.0008, reduced);
            pool.spawn({
              key: bossFxKey('shock-ring'),
              x: e.x,
              y: feetY + 4,
              depth: 5.8,
              life: 0.45,
              s0: 0.15,
              s1: (90 + id * 30) / w,
              a0: 0.8,
              a1: 0,
            });
            if (!reduced)
              for (let n = 0; n < 4; n++)
                pool.spawn({
                  key: vfxKey('dust', false),
                  x: e.x + (rnd() - 0.5) * 70,
                  y: feetY,
                  depth: 5.9,
                  life: 0.55,
                  tint: DUST,
                  s0: 0.4,
                  s1: 0.8,
                  a0: 0.8,
                  a1: 0,
                  vy: -18,
                  vx: (rnd() - 0.5) * 40,
                });
          }
        if (hit(3, 1.65)) {
          pool.spawn({
            key: b17('core_flash'),
            x: e.x,
            y: feetY - 44,
            depth: 10.6,
            life: 0.5,
            blend: 'add',
            tint: CRIMSON,
            s0: 0.3,
            s1: 1.2,
            a0: 0.9,
            a1: 0,
          });
          pool.spawn({ key: bossFxKey('shock-ring'), x: e.x, y: feetY + 6, depth: 5.8, life: 0.7, s0: 0.2, s1: 220 / w, a0: 0.8, a1: 0 });
        }
      } else {
        if (hit(0, 0.02))
          pool.spawn({
            key: b17('halo'),
            x: e.x,
            y: feetY - 110,
            depth: 10.3,
            life: 0.9,
            blend: 'add',
            tint: PURPLE,
            s0: 0.3,
            s1: 2.4,
            a0: 0.9,
            a1: 0,
          });
        if (hit(1, 0.9)) {
          pool.spawn({
            key: b17('glint'),
            x: e.x,
            y: feetY - 50,
            depth: 10.6,
            life: 0.4,
            blend: 'add',
            tint: 0xffffff,
            s0: 0.3,
            s1: 1.6,
            a0: 1,
            a1: 0,
          });
          if (!reduced)
            for (let n = 0; n < 6; n++) {
              const a = (n / 6) * 6.283;
              pool.spawn({
                key: b17('shard_long'),
                x: e.x,
                y: feetY - 50,
                depth: 10.3,
                life: 0.6,
                vx: Math.cos(a) * 150,
                vy: Math.sin(a) * 90,
                s0: 0.3,
                s1: 0.1,
                a0: 1,
                a1: 0,
                rot: a + Math.PI / 2,
              });
            }
        }
      }
    } else if (this.introMarks.size) this.introMarks.clear();
    if (k === 'warden') {
      if (e.mode === 'windup') {
        const f = Math.min(1, Math.max(0, 1 - e.modeT / 1.4));
        spr.setScale(0.5 * (1 + 0.03 * f), 0.5 * (1 - 0.035 * f));
        this.clockA += dt;
        if (!reduced && this.clockA > 0.11) {
          this.clockA = 0;
          pool.spawn({
            key: vfxKey('dust', false),
            x: e.x + (rnd() - 0.5) * 90,
            y: feetY,
            depth: 5.9,
            life: 0.5,
            tint: DUST,
            s0: 0.3,
            s1: 0.6,
            a0: 0.7,
            a1: 0,
            vy: -14,
          });
        }
      } else if (e.mode === 'strike' && ai.atk === 'rush' && !reduced) {
        this.clockA += dt;
        if (this.clockA > 0.045) {
          this.clockA = 0;
          pool.spawn({
            key: vfxKey('dust', false),
            x: e.x - e.aimX * 30 + (rnd() - 0.5) * 30,
            y: feetY,
            depth: 5.9,
            life: 0.5,
            tint: DUST,
            s0: 0.5,
            s1: 1.0,
            a0: 0.8,
            a1: 0,
            vy: -16,
            vx: -e.aimX * 20,
          });
        }
      }
    }
  }

  /** The body's real HP as a glowing crack on the chest core, placed by the sheet's own core point of this pose; from behind it shows as light leaking along the spine. */
  damageArt(k: BossKind, spr: Phaser.GameObjects.Sprite, frame: number, alpha: number) {
    const lvl = this.view.dmgLevel,
      key = b21Key('dmg', 'core_crack');
    if (lvl < (k === 'warden' ? 1 : 2) || !this.view.scene.textures.exists(key)) {
      this.coreCrack?.setVisible(false);
      return;
    }
    const [cx, cy] = this.view.manifests[k].core[this.view.view][frame],
      warden = k === 'warden',
      back = this.view.view === 'north' ? 0.6 : 1;
    this.coreCrack ??= this.view.scene.add.image(0, 0, key).setBlendMode(Phaser.BlendModes.ADD);
    this.coreCrack
      .setVisible(true)
      .setTint(warden ? CRIMSON : 0xffffff)
      .setPosition(spr.x + cx * spr.scaleX * (spr.flipX ? -1 : 1), spr.y + cy * spr.scaleY)
      .setScale((warden ? 0.5 + lvl * 0.14 : 0.55) * back + 0.05 * Math.sin(this.view.t * 6))
      .setDepth(spr.depth + 0.02)
      .setAlpha(alpha * [0, 0.45, 0.6, 0.85][lvl]);
  }
  private addCrater(x: number, y: number, s: number) {
    if (this.view.craters.length >= 14) {
      const o = this.view.craters.shift()!;
      o.img.destroy();
    }
    this.view.craters.push({
      img: this.view.scene.add.image(Math.round(x), Math.round(y), bossFxKey('rupture-crater')).setScale(s).setDepth(2.5).setAlpha(0.75),
      age: 0,
    });
  }
  clearExtras() {
    for (const o of [this.phaseGlow, this.exposedGlow, this.halo, this.coreCrack, ...this.orbit]) o?.destroy();
    this.coreCrack = null;
    this.phaseGlow = this.exposedGlow = null;
    this.halo = null;
    this.orbit = [];
    this.introMarks.clear();
  }
}
