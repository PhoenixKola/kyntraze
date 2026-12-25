/** B69 / P03-08 Mastery presentation: a pure projection of the sim's bounded Mastery event ring, drawn in the active form's own P03 element set
 *  (public/art/fx/p03/<form>/). It decides nothing. Perfect evade: an afterimage left where the fighter was and a slip streak along the dodge;
 *  counter: a sharp contact flare on the foe; finisher: ground shock, crack and flare (a small shake, no screen flash); launch: an eruption under the
 *  lifted foe; air hit: sparks and rising trails; chain step / link / riposte: a compact ring. Reduced effects keeps the readable marks and drops the rest. */
import Phaser from 'phaser';
import type { GameState } from '../../sim/GameState';
import type { MasteryEv } from '../../sim/mastery/state';
import type { AbilityAudio } from '../audio/abilityAudio';
import type { B21Sound } from '../audio/soundCatalog';
import { animFolder } from '../../characters/resolve';
import { FxPool } from './fxPool';
import { P03_FX_FORMS, p03FxKey } from './flightFx';

const SND: Partial<Record<MasteryEv['k'], [B21Sound, number, number]>> = {
  evade: ['evo_spark', 0.55, 1.35],
  counter: ['shield_shatter', 0.35, 1.25],
  finisher: ['impact_frame', 0.7, 1.1],
  launch: ['evo_echo', 0.4, 1.4],
};
const MAT = new Set(['crack', 'dust', 'debris', 'scorch']);

export class MasteryFx {
  private cur = -1;
  private readonly pool: FxPool;
  private ghosts: { spr: Phaser.GameObjects.Sprite; life: number }[] = [];
  private lastX = 0;
  private lastY = 0;
  constructor(private readonly scene: Phaser.Scene) {
    this.pool = new FxPool(scene, 60);
  }
  private folder(s: GameState) {
    try {
      const f = animFolder(s.hero, s.player.form, 'rush');
      return P03_FX_FORMS.has(f) ? f : null;
    } catch {
      return null;
    }
  }
  private put(f: string, n: string, o: Omit<Parameters<FxPool['spawn']>[0], 'key'>) {
    const k = p03FxKey(f, n);
    if (this.scene.textures.exists(k)) this.pool.spawn({ key: k, blend: MAT.has(n) ? 'normal' : 'add', ...o });
  }
  update(s: GameState, reduced: boolean, audio: AbilityAudio | null | undefined, dt = 1 / 60, hero?: Phaser.GameObjects.Sprite) {
    const m = s.mastery,
      step = s.phase === 'running' ? dt : 0;
    if (m) {
      if (this.cur < 0) this.cur = m.ev.length ? m.ev[m.ev.length - 1].id : 0;
      const f = this.folder(s),
        p = s.player;
      for (const ev of m.ev) {
        if (ev.id <= this.cur) continue;
        this.cur = ev.id;
        const snd = SND[ev.k];
        if (snd) audio?.cue(snd[0], snd[1], snd[2]);
        if (!f) continue;
        switch (ev.k) {
          case 'evade': {
            // the afterimage stays where the hit would have landed; the streak points along the slip
            const mvx = p.x - this.lastX,
              mvy = p.y - this.lastY,
              ang = Math.hypot(mvx, mvy) > 0.5 ? Math.atan2(mvy, mvx) : Math.atan2(p.aimY, p.aimX);
            if (hero?.visible) {
              const g = this.scene.add
                .sprite(hero.x - mvx * 2, hero.y - mvy * 2, hero.texture.key, hero.frame.name)
                .setOrigin(hero.originX, hero.originY)
                .setScale(hero.scaleX, hero.scaleY)
                .setFlipX(hero.flipX)
                .setDepth(9.3)
                .setBlendMode(Phaser.BlendModes.ADD)
                .setTint(0x9fe8ff)
                .setAlpha(0.7);
              g.tintMode = Phaser.TintModes.MULTIPLY;
              this.ghosts.push({ spr: g, life: 0.32 });
            }
            this.put(f, 'wake', {
              x: p.x,
              y: p.y - 24,
              depth: 9.62,
              life: 0.26,
              rot: ang,
              ox: 0.85,
              s0: 0.5,
              s1: 0.65,
              sy: 0.6,
              a0: 0.9,
              a1: 0,
            });
            if (!reduced) this.put(f, 'spark', { x: p.x, y: p.y - 30, depth: 10.7, life: 0.22, s0: 0.35, s1: 0.1, a0: 1, a1: 0 });
            break;
          }
          case 'counter': {
            this.put(f, 'accent', {
              x: ev.x,
              y: ev.y - 18,
              depth: 10.8,
              life: 0.24,
              rot: Math.atan2(ev.y - p.y, ev.x - p.x),
              s0: 0.55,
              s1: 0.8,
              a0: 1,
              a1: 0,
            });
            this.put(f, 'flare', { x: ev.x, y: ev.y - 10, depth: 10.75, life: 0.22, s0: 0.25, s1: 0.45, a0: 0.9, a1: 0, oy: 0.75 });
            break;
          }
          case 'finisher': {
            this.put(f, 'shock', { x: ev.x, y: ev.y + 6, depth: 4.4, life: 0.45, s0: 0.25, s1: 0.95, a0: 1, a1: 0 });
            this.put(f, 'crack', { x: ev.x, y: ev.y + 8, depth: 3.7, life: 0.9, s0: 0.55, s1: 0.6, sy: 0.7, a0: 0.9, a1: 0 });
            this.put(f, 'flare', { x: ev.x, y: ev.y, depth: 10.7, life: 0.3, s0: 0.3, s1: 0.6, a0: 1, a1: 0, oy: 0.8 });
            if (!reduced) {
              for (let k = 0; k < 6; k++) {
                const a = (k / 6) * Math.PI * 2;
                this.put(f, 'spark', {
                  x: ev.x,
                  y: ev.y - 14,
                  vx: Math.cos(a) * 180,
                  vy: Math.sin(a) * 110,
                  depth: 10.7,
                  life: 0.3,
                  s0: 0.25,
                  s1: 0.06,
                  a0: 1,
                  a1: 0,
                });
              }
              this.scene.cameras.main.shake(120, 0.004);
            }
            break;
          }
          case 'launch': {
            this.put(f, 'launch', { x: ev.x, y: ev.y + 8, depth: 9.62, life: 0.35, s0: 0.3, s1: 0.55, sy: 1.2, a0: 0.95, a1: 0, oy: 0.92 });
            this.put(f, 'dust', { x: ev.x, y: ev.y + 10, depth: 4.2, life: 0.5, s0: 0.2, s1: 0.45, sy: 0.8, a0: 0.75, a1: 0 });
            break;
          }
          case 'air': {
            for (let k = 0; k < (reduced ? 1 : 3); k++)
              this.put(f, 'trail', {
                x: ev.x + (k - 1) * 10,
                y: ev.y - 10,
                vy: -150,
                rot: -Math.PI / 2,
                depth: 10.6,
                life: 0.28,
                s0: 0.25,
                s1: 0.12,
                a0: 0.85,
                a1: 0,
                delay: k * 0.03,
              });
            this.put(f, 'spark', { x: ev.x, y: ev.y - 20, depth: 10.7, life: 0.2, s0: 0.3, s1: 0.1, a0: 1, a1: 0 });
            break;
          }
          case 'chain':
          case 'link':
          case 'riposte':
          case 'precision': {
            const big = ev.k === 'riposte' || (ev.k === 'chain' && ev.n >= 3);
            this.put(f, 'ring', {
              x: ev.x,
              y: ev.y + 6,
              depth: 4.35,
              life: 0.35,
              s0: big ? 0.3 : 0.18,
              s1: big ? 0.6 : 0.36,
              a0: 0.85,
              a1: 0,
            });
            if (ev.k === 'precision')
              this.put(f, 'spark', { x: ev.x, y: ev.y - 18, depth: 10.7, life: 0.2, s0: 0.3, s1: 0.1, a0: 1, a1: 0 });
            break;
          }
          default:
            break;
        }
      }
      this.lastX = s.player.x;
      this.lastY = s.player.y;
    }
    for (let i = this.ghosts.length - 1; i >= 0; i--) {
      const g = this.ghosts[i];
      g.life -= step;
      if (g.life <= 0) {
        g.spr.destroy();
        this.ghosts.splice(i, 1);
      } else g.spr.setAlpha((0.6 * g.life) / 0.32);
    }
    this.pool.update(step);
  }
  destroy() {
    for (const g of this.ghosts) g.spr.destroy();
    this.ghosts = [];
    this.pool.destroy();
  }
}
