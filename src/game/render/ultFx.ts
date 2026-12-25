/** P03-05: the earned ultimates' own presentation (Celestial Dragonbreaker, Scarlet Cataclysm, Azure Event Horizon, Judgment of the Exile, Worldbreaker),
 *  drawn with each ultimate's ImageGen element set (public/art/fx/p03/ult-<hero>/: sigil, beam, impact, pillar, slash, orb, shard, nova; art/p03/tools/fxkit.py).
 *  Read-only: every beat follows the sim's ultimate (s.b22.ult.act) and its events (s.b22.ev); nothing here decides a hit, a target or a cooldown. */
import Phaser from 'phaser';
import type { GameState } from '../../sim/GameState';
import { FxPool } from './fxPool';
import { p03FxKey } from './flightFx';
import { KaiUlt } from './kai/ultKai';
import { makeTeUlt, type TeUlt } from './te/ults';

export const ULT_FX = ['sigil', 'beam', 'impact', 'pillar', 'slash', 'orb', 'shard', 'nova'] as const;
export const ULT_FX_HEROES = ['kai', 'ren', 'sora', 'vex', 'astra'] as const;
export const ultFxFolder = (hero: string) => `ult-${hero}`;

export class UltFx {
  private readonly pool: FxPool;
  private readonly sigil: Phaser.GameObjects.Image;
  private readonly aim: Phaser.GameObjects.Image;
  private evCur = -1;
  private orbs: Phaser.GameObjects.Image[] = [];
  private marks = new Map<number, Phaser.GameObjects.Image>();
  private shake = 0;
  private clock = 0;
  private lastId = '';
  private kai: KaiUlt | null = null;
  private te: TeUlt | null = null;
  private teHero = '';
  constructor(
    private readonly scene: Phaser.Scene,
    private readonly mine: boolean,
  ) {
    this.pool = new FxPool(scene, 90);
    this.sigil = scene.add.image(0, 0, '__WHITE').setVisible(false).setBlendMode(Phaser.BlendModes.ADD).setDepth(3.9);
    this.aim = scene.add.image(0, 0, '__WHITE').setVisible(false).setBlendMode(Phaser.BlendModes.ADD).setDepth(4.0).setOrigin(0, 0.5);
  }
  private key(h: string, n: string) {
    return p03FxKey(ultFxFolder(h), n);
  }
  private size(k: string) {
    const t = this.scene.textures.get(k).getSourceImage() as { width: number; height: number };
    return { w: t.width || 1, h: t.height || 1 };
  }
  private put(h: string, n: string, o: Omit<Parameters<FxPool['spawn']>[0], 'key'>) {
    const k = this.key(h, n);
    if (this.scene.textures.exists(k)) this.pool.spawn({ key: k, blend: 'add', ...o });
  }
  /** a sprite of width w (world px) */
  private sized(h: string, n: string, w: number) {
    const k = this.key(h, n);
    return this.scene.textures.exists(k) ? w / this.size(k).w : 0;
  }
  /** a straight beam of length len and thickness th from (x, y) along angle ang */
  private beam(h: string, x: number, y: number, ang: number, len: number, th: number, life: number, a = 0.95, depth = 10.8) {
    const k = this.key(h, 'beam');
    if (!this.scene.textures.exists(k)) return;
    const { w, h: hh } = this.size(k),
      sc = len / w;
    this.pool.spawn({ key: k, blend: 'add', x, y, depth, life, s0: sc, s1: sc, sy: th / hh / sc, a0: a, a1: 0, rot: ang, ox: 0.02 });
  }
  takeShake() {
    const k = Math.max(this.kai?.takeShake() ?? 0, this.te?.takeShake() ?? 0),
      s = this.mine ? Math.max(this.shake, k) : 0;
    this.shake = 0;
    return s;
  }
  update(s: GameState, dt: number, reduced: boolean, chestY: number) {
    const run = s.phase === 'running',
      step = run ? dt : 0;
    this.clock += step;
    const h = s.hero,
      p = s.player,
      a = s.b22.ult.act,
      calm = reduced;
    if (!(ULT_FX_HEROES as readonly string[]).includes(h)) {
      this.hide();
      this.pool.update(step);
      return;
    }
    if (this.evCur < 0) this.evCur = s.b22.ev.length ? s.b22.ev[s.b22.ev.length - 1].id : 0;
    if (h === 'kai') {
      // Pass B: Celestial Dragonbreaker has its own presenter (kai/ultKai.ts); nothing below draws for Kai
      this.kai ??= new KaiUlt(this.scene);
      for (const ev of s.b22.ev) {
        if (ev.id <= this.evCur) continue;
        this.evCur = ev.id;
        this.kai.onEvent(ev.kind, ev, s, chestY, calm);
      }
      this.endAct();
      this.kai.update(s, a, step, chestY, calm);
      this.pool.update(step);
      return;
    }
    this.kai?.clear();
    if (this.teHero !== h) {
      this.te?.destroy();
      this.te = makeTeUlt(this.scene, h, this.mine);
      this.teHero = h;
    }
    if (this.te) {
      // Target Pass E: Scarlet Cataclysm / Azure Event Horizon / Judgment of the Exile have their own presenters (te/); nothing below draws for them
      for (const ev of s.b22.ev) {
        if (ev.id <= this.evCur) continue;
        this.evCur = ev.id;
        this.te.onEvent(ev.kind, ev, s, chestY, calm);
      }
      this.endAct();
      this.te.update(s, step, chestY, calm);
      this.pool.update(step);
      return;
    }
    for (const ev of s.b22.ev) {
      if (ev.id <= this.evCur) continue;
      this.evCur = ev.id;
      switch (ev.kind) {
        case 'ult_start':
          this.put(h, 'nova', {
            x: p.x,
            y: p.y + 14,
            depth: 4.2,
            life: 0.5,
            s0: this.sized(h, 'nova', 60),
            s1: this.sized(h, 'nova', 220),
            sy: 1,
            a0: 0.9,
            a1: 0,
          });
          this.put(h, 'pillar', {
            x: p.x,
            y: p.y + 14,
            depth: 9.6,
            life: 0.45,
            s0: this.sized(h, 'pillar', 60),
            s1: this.sized(h, 'pillar', 90),
            a0: 0.7,
            a1: 0,
            oy: 0.95,
          });
          break;
        case 'ult_charge': {
          // Cataclysm: the charge connects (or whiffs)
          const hit = (ev.n ?? 0) > 0;
          this.put(h, 'slash', {
            x: ev.x,
            y: ev.y - 20,
            depth: 10.8,
            life: 0.3,
            s0: this.sized(h, 'slash', hit ? 150 : 100),
            s1: this.sized(h, 'slash', hit ? 210 : 130),
            a0: hit ? 1 : 0.6,
            a1: 0,
            rot: a ? Math.atan2(a.dirY, a.dirX) : 0,
          });
          if (hit) {
            this.put(h, 'impact', {
              x: ev.x,
              y: ev.y - 16,
              depth: 10.75,
              life: 0.3,
              s0: this.sized(h, 'impact', 80),
              s1: this.sized(h, 'impact', 170),
              a0: 1,
              a1: 0,
            });
            this.shake = Math.max(this.shake, 0.004);
          }
          break;
        }
        case 'ult_collapse': {
          // ...then the ground gives way: crater, geysers around the rim, a heavy ring
          const big = (ev.n ?? 0) > 0,
            r = big ? 200 : 150;
          this.pool.spawn({
            key: p03FxKey('ren', 'crack'),
            blend: 'normal',
            x: ev.x,
            y: ev.y + 8,
            depth: 3.7,
            life: 1.4,
            s0: this.sized('ren', 'crack', r * 1.6) || 1,
            s1: this.sized('ren', 'crack', r * 1.7) || 1,
            sy: 0.6,
            a0: 0.95,
            a1: 0,
          });
          this.put(h, 'impact', {
            x: ev.x,
            y: ev.y,
            depth: 10.7,
            life: 0.45,
            s0: this.sized(h, 'impact', r * 0.8),
            s1: this.sized(h, 'impact', r * 2.2),
            sy: 0.7,
            a0: 1,
            a1: 0,
          });
          this.put(h, 'nova', {
            x: ev.x,
            y: ev.y + 8,
            depth: 4.3,
            life: 0.6,
            s0: this.sized(h, 'nova', r * 0.5),
            s1: this.sized(h, 'nova', r * 2.4),
            a0: 1,
            a1: 0,
          });
          const n = calm ? 3 : big ? 8 : 5;
          for (let k = 0; k < n; k++) {
            const an = (k / n) * Math.PI * 2 + 0.3;
            this.put(h, 'shard', {
              x: ev.x + Math.cos(an) * r * 0.8,
              y: ev.y + 8 + Math.sin(an) * r * 0.45,
              depth: 9.65,
              life: 0.5,
              s0: this.sized(h, 'shard', 30),
              s1: this.sized(h, 'shard', big ? 80 : 60),
              a0: 1,
              a1: 0,
              oy: 0.95,
              delay: k * 0.03,
            });
          }
          this.shake = Math.max(this.shake, big ? 0.0075 : 0.0045);
          break;
        }
        case 'ult_lock':
          this.put(h, 'sigil', {
            x: p.x + (a?.dirX ?? 0) * 26,
            y: chestY + (a?.dirY ?? 0) * 26,
            depth: 10.6,
            life: 0.45,
            s0: this.sized(h, 'sigil', 70),
            s1: this.sized(h, 'sigil', 40),
            sy: 1,
            a0: 0.9,
            a1: 0.6,
          });
          break;
        case 'ult_beam':
          if (a) {
            // Event Horizon: the converged orbs release one beam along the locked aim
            const ang = Math.atan2(a.dirY, a.dirX),
              hx = p.x + a.dirX * 26,
              hy = chestY + a.dirY * 26;
            this.beam(h, hx, hy, ang, 820, 112, 0.6, 1);
            this.beam(h, hx, hy, ang, 820, 50, 0.45, 0.85, 10.85);
            this.put(h, 'orb', {
              x: hx,
              y: hy,
              depth: 10.9,
              life: 0.45,
              s0: this.sized(h, 'orb', 80),
              s1: this.sized(h, 'orb', 140),
              a0: 1,
              a1: 0,
            });
            this.put(h, 'nova', {
              x: p.x,
              y: p.y + 14,
              depth: 4.3,
              life: 0.5,
              s0: this.sized(h, 'nova', 60),
              s1: this.sized(h, 'nova', 200),
              a0: 0.8,
              a1: 0,
            });
            this.shake = Math.max(this.shake, 0.006);
          }
          break;
        case 'mark':
          if (a && h === 'vex') {
            // Judgment: a rift tear hangs over each marked foe until its cut
            const k = this.key(h, 'shard');
            if (this.scene.textures.exists(k) && !this.marks.has(ev.n ?? -1))
              this.marks.set(
                ev.n ?? -1,
                this.scene.add.image(ev.x, ev.y, k).setBlendMode(Phaser.BlendModes.ADD).setDepth(10.7).setAlpha(0),
              );
          }
          break;
        case 'ult_judge': {
          const timed = (ev.n ?? 0) > 0,
            rot = ((ev.id * 2.39) % Math.PI) - Math.PI / 2;
          this.put(h, 'slash', {
            x: ev.x,
            y: ev.y - 14,
            depth: 10.8,
            life: 0.28,
            s0: this.sized(h, 'slash', timed ? 170 : 130),
            s1: this.sized(h, 'slash', timed ? 220 : 160),
            a0: 1,
            a1: 0,
            rot,
          });
          this.put(h, 'impact', {
            x: ev.x,
            y: ev.y - 14,
            depth: 10.75,
            life: 0.25,
            s0: this.sized(h, 'impact', 50),
            s1: this.sized(h, 'impact', timed ? 150 : 110),
            a0: 0.9,
            a1: 0,
          });
          if (timed)
            this.put(h, 'nova', {
              x: ev.x,
              y: ev.y + 10,
              depth: 4.3,
              life: 0.4,
              s0: this.sized(h, 'nova', 40),
              s1: this.sized(h, 'nova', 160),
              a0: 0.9,
              a1: 0,
            });
          let best = -1,
            bd = 1e9;
          for (const [id] of this.marks) {
            const e = s.enemies.find(q => q.id === id);
            const d = e ? (e.x - ev.x) ** 2 + (e.y - ev.y) ** 2 : 0;
            if (d < bd) {
              bd = d;
              best = id;
            }
          }
          const m = this.marks.get(best);
          if (m) {
            m.destroy();
            this.marks.delete(best);
          }
          this.shake = Math.max(this.shake, timed ? 0.0035 : 0.0022);
          break;
        }
        default:
          break;
      }
    }
    // ---- continuous telegraphs while the ultimate runs
    const id = a ? `${a.id}:${a.dur}` : '';
    if (!a && this.lastId) this.endAct();
    this.lastId = id;
    if (a) {
      const t = a.t,
        kSig = this.key(h, 'sigil');
      if (this.scene.textures.exists(kSig)) {
        // the ground sigil under Ren / Sora / Vex / Astra
        const at = { x: p.x, y: p.y },
          r = h === 'astra' ? 260 : 150,
          grow = Math.min(1, t / 0.35),
          fade = Math.min(1, Math.max(0, (a.dur - t) / 0.4));
        if (this.sigil.texture.key !== kSig) this.sigil.setTexture(kSig);
        this.sigil
          .setVisible(true)
          .setPosition(at.x, at.y + 10)
          .setScale(((r * 2) / this.size(kSig).w) * (0.6 + 0.4 * grow + 0.03 * Math.sin(this.clock * 5)))
          .setAlpha(0.75 * grow * fade);
      }
      const kBeam = this.key(h, 'beam'),
        aimOn = h === 'sora' && t > 0.5 && t < 1.4;
      if (aimOn && this.scene.textures.exists(kBeam)) {
        // a faint aim line before the cannon / beam fires, so the direction reads before the release
        const len = 820,
          u = (t - 0.5) / 0.9;
        if (this.aim.texture.key !== kBeam) this.aim.setTexture(kBeam);
        const { w, h: hh } = this.size(kBeam);
        this.aim
          .setVisible(true)
          .setPosition(p.x, chestY)
          .setRotation(Math.atan2(a.dirY, a.dirX))
          .setScale(len / w, (6 + 10 * u) / hh)
          .setAlpha(0.25 + 0.35 * u);
      } else this.aim.setVisible(false);
      if (h === 'sora') this.drawOrbs(h, p.x, chestY, t, calm);
      if (h === 'ren' && t < 0.4) {
        const k = this.key(h, 'orb');
        if (this.scene.textures.exists(k) && run && Math.random() < dt * 20)
          this.put(h, 'orb', {
            x: p.x,
            y: chestY,
            depth: 10.6,
            life: 0.25,
            s0: this.sized(h, 'orb', 40 + (80 * t) / 0.4),
            s1: this.sized(h, 'orb', 20),
            a0: 0.85,
            a1: 0,
          });
      }
      for (const [eid, m] of this.marks) {
        const e = s.enemies.find(q => q.id === eid && q.hp > 0);
        if (!e) {
          m.destroy();
          this.marks.delete(eid);
          continue;
        }
        const sc = 70 / this.size(m.texture.key).h;
        m.setPosition(e.x, e.y - e.radius - 30)
          .setScale(sc * (0.9 + 0.1 * Math.sin(this.clock * 14)))
          .setAlpha(Math.min(0.95, m.alpha + step * 5));
      }
    }
    this.pool.update(step);
  }
  private drawOrbs(h: string, x: number, y: number, t: number, calm: boolean) {
    // Event Horizon: orbs arrange around Sora, then converge to the hands at the lock
    const k = this.key(h, 'orb'),
      n = calm ? 3 : 5;
    if (!this.scene.textures.exists(k)) return;
    while (this.orbs.length < n) this.orbs.push(this.scene.add.image(0, 0, k).setBlendMode(Phaser.BlendModes.ADD).setDepth(10.6));
    const conv = Math.min(1, Math.max(0, (t - 1.0) / 0.4)),
      r = 80 * (1 - conv),
      on = t < 1.45;
    this.orbs.forEach((o, i) => {
      const an = this.clock * 3 + (i / n) * Math.PI * 2;
      o.setVisible(on)
        .setPosition(x + Math.cos(an) * r, y - 10 + Math.sin(an) * r * 0.55)
        .setScale(((26 + 12 * Math.min(1, t / 0.6)) / this.size(k).w) * (1 - 0.4 * conv))
        .setAlpha(0.95);
    });
  }
  private endAct() {
    this.sigil.setVisible(false);
    this.aim.setVisible(false);
    for (const o of this.orbs) o.setVisible(false);
    for (const m of this.marks.values()) m.destroy();
    this.marks.clear();
  }
  private hide() {
    this.endAct();
  }
  destroy() {
    this.te?.destroy();
    this.te = null;
    this.kai?.destroy();
    this.endAct();
    for (const o of this.orbs) o.destroy();
    this.orbs = [];
    this.sigil.destroy();
    this.aim.destroy();
    this.pool.destroy();
  }
}
