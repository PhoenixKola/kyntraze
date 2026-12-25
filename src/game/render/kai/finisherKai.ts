/** Pass D4: Kai's boss finishers, one director for every kai_finish event (the sim pushes one per real boss-core death, with its provenance). Drawn at the boss's actual
 *  position over its own death animation; nothing here moves an actor, holds input or touches the result. Intermediate bosses get a short accent (<= 0.4 s); the major
 *  finish (a signature, earned ultimate or Transcendence last blow that ended the run) plays inside the existing results hold. */
import type Phaser from 'phaser';
import type { GameState } from '../../../sim/GameState';
import type { AbilityEvent } from '../../../sim/abilityEvents';
import { finishName, finishOf, type FinishName } from '../../../sim/kaiFinish';
import { FxPool } from '../fxPool';
import { KX, rimFor, RIM_R } from './kaiTex';
import { kaiStyle } from './kaiStyle';
import { hash } from './kaiDraw';
import { transKey } from './transcendKai';

const AMBER = 0xffc46a,
  rnd = Math.random;

export class KaiFinisher {
  private readonly pool: FxPool;
  private cur = -1;
  private shake = 0;
  /** the last finish drawn, for QA evidence */ last: { name: FinishName; major: boolean; final: boolean; src: string; id: number } | null =
    null;
  constructor(private readonly scene: Phaser.Scene) {
    this.pool = new FxPool(scene, 140);
  }
  takeShake() {
    const s = this.shake;
    this.shake = 0;
    return s;
  }
  private fx(key: string, x: number, y: number, o: Omit<Parameters<FxPool['spawn']>[0], 'key' | 'x' | 'y'>) {
    if (this.scene.textures.exists(key)) this.pool.spawn({ key, x, y, blend: 'add', ...o });
  }
  private rim(x: number, y: number, r0: number, r1: number, life: number, tint: number, a: number, delay = 0) {
    const k = rimFor(r1),
      u = RIM_R[k];
    this.fx(k, x, y, { depth: 3.7, life, tint, s0: r0 / u, s1: r1 / u, sy: 0.55, a0: a, a1: 0, delay });
  }

  update(s: GameState, dt: number, reduced: boolean) {
    if (this.cur < 0) this.cur = s.abilityEvents.length ? s.abilityEvents[s.abilityEvents.length - 1].id : 0;
    for (const ev of s.abilityEvents) {
      if (ev.id <= this.cur) continue;
      this.cur = ev.id;
      if (ev.kind === 'kai_finish') this.play(ev, reduced);
    }
    this.pool.update(dt);
  }

  private play(ev: AbilityEvent, reduced: boolean) {
    const f = finishOf(ev),
      name = finishName(f.form, f.src),
      big = f.major,
      st = kaiStyle(name === 'final_silence' ? 3 : f.form),
      R = Math.max(50, f.radius),
      x = ev.x,
      y = ev.y,
      cy = y - Math.max(36, R * 1.15); // the body, not the feet
    this.last = { name, major: big, final: f.final, src: f.src, id: ev.id };
    const L = big ? 1 : 0.4 / 0.75; // intermediate accents are compressed to <= 0.4 s
    const n = (k: number) => Math.max(1, Math.round(k * (reduced ? 0.4 : big ? 1 : 0.6)));
    switch (name) {
      case 'last_comet': {
        // a strike ring in blue and amber, short fracture marks from the finishing hit
        this.rim(x, y + 6, R * 0.4, R * (big ? 2.2 : 1.5), 0.6 * L, st.hot, 0.9);
        this.rim(x, y + 6, R * 0.3, R * (big ? 1.7 : 1.2), 0.5 * L, AMBER, 0.8, 0.05 * L);
        for (let i = 0; i < n(5); i++) {
          const a = hash(ev.id + i) * 6.28;
          this.fx(KX.fracture, x + Math.cos(a) * R * 0.5, y + 8 + Math.sin(a) * R * 0.25, {
            depth: 3.75,
            life: 0.7 * L,
            blend: 'normal',
            tint: st.shadow,
            rot: a,
            s0: 0.35,
            s1: 0.5,
            a0: 0.85,
            a1: 0,
          });
        }
        this.fx(KX.streak, x, cy, {
          depth: 11.2,
          life: 0.2 * L,
          tint: st.core,
          rot: -0.5,
          s0: (R * 2.6) / 128,
          s1: (R * 1.2) / 128,
          sy: 1.4,
          a0: 1,
          a1: 0,
        });
        break;
      }
      case 'solar_severance': {
        // a solar pillar at the event, an ember line, rising pressure around the silhouette, a local warm wash
        this.fx(KX.glow, x, y, { depth: 3.4, life: 0.8 * L, tint: st.mid, s0: (R * 3) / 128, s1: (R * 4) / 128, sy: 0.5, a0: 0.45, a1: 0 });
        this.fx(KX.glow, x, cy - R * 0.4, {
          depth: 11.1,
          life: 0.45 * L,
          tint: st.hot,
          s0: (R * 0.6) / 128,
          s1: (R * 1.2) / 128,
          sy: 3.2,
          a0: 0.9,
          a1: 0,
        });
        for (let i = 0; i < n(12); i++) {
          const a = (i / n(12)) * 6.283;
          this.fx(KX.flame, x + Math.cos(a) * R * 0.9, y + Math.sin(a) * R * 0.45, {
            depth: Math.sin(a) > 0 ? 11 : 4.2,
            life: 0.55 * L,
            tint: i % 2 ? st.hot : st.mid,
            oy: 0.9,
            s0: 0.3,
            s1: big ? 0.9 : 0.6,
            a0: 0.95,
            a1: 0,
            delay: (i % 4) * 0.03 * L,
          });
        }
        for (let i = 0; i < n(14); i++)
          this.fx(KX.spark, x + (rnd() - 0.5) * R * 1.6, y - rnd() * R, {
            depth: 11.2,
            life: 0.8 * L,
            tint: AMBER,
            vy: -60 - rnd() * 80,
            vx: (rnd() - 0.5) * 30,
            s0: 0.45,
            s1: 0.1,
            a0: 1,
            a1: 0,
            delay: rnd() * 0.15 * L,
          });
        this.rim(x, y + 6, R * 0.5, R * (big ? 2.4 : 1.6), 0.5 * L, st.core, 0.85);
        break;
      }
      case 'thunderbreak': {
        // an electric rupture tracing the impact, segmented lightning round the collapsing boss, a heavy settle ring
        for (let i = 0; i < n(10); i++) {
          const a = (i / n(10)) * 6.283 + hash(ev.id) * 0.5;
          this.fx(KX.bolt, x + Math.cos(a) * R * 0.8, cy + Math.sin(a) * R * 0.55, {
            depth: 11.1,
            life: 0.18 * L,
            tint: i % 3 ? st.hot : st.accent,
            rot: a + Math.PI / 2 + (rnd() - 0.5) * 0.5,
            s0: (R * 0.9) / 128,
            s1: (R * 1.1) / 128,
            sy: 1.3,
            a0: 1,
            a1: 0,
            delay: (i % 5) * 0.04 * L,
          });
        }
        this.fx(KX.bolt, x, cy - R * 1.4, {
          depth: 11.2,
          life: 0.16 * L,
          tint: st.core,
          rot: Math.PI / 2,
          s0: (R * 2.2) / 128,
          s1: (R * 2.2) / 128,
          sy: 2,
          a0: 1,
          a1: 0,
        });
        this.fx(KX.shock, x, y + 6, {
          depth: 3.7,
          life: 0.5 * L,
          tint: st.mid,
          s0: 0.3,
          s1: (R * (big ? 2.6 : 1.7)) / 124,
          sy: 0.55,
          a0: 0.9,
          a1: 0,
          delay: 0.08 * L,
        });
        for (let i = 0; i < n(8); i++) {
          const a = rnd() * 6.283;
          this.fx(KX.shard, x + Math.cos(a) * R * 0.4, y, {
            depth: 10.6,
            life: 0.55 * L,
            blend: 'normal',
            tint: st.shadow,
            vx: Math.cos(a) * 110,
            vy: -100 - rnd() * 60,
            ay: 420,
            rot: a,
            spin: (rnd() - 0.5) * 8,
            s0: 0.35,
            s1: 0.2,
            a0: 0.85,
            a1: 0,
          });
        }
        break;
      }
      case 'silent_verdict': {
        // precision cuts, then a faint black-silver incision opens across the defeated boss and closes with its death animation
        for (let i = 0; i < n(7); i++) {
          const a = hash(ev.id + i) * 6.28;
          this.fx(KX.crescent, x + Math.cos(a) * R * 0.4, cy + Math.sin(a) * R * 0.3, {
            depth: 11.2,
            life: 0.24 * L,
            tint: st.hot,
            rot: a + 1.4,
            s0: 0.5,
            s1: 0.9,
            sy: i % 2 ? 1 : -1,
            a0: 1,
            a1: 0,
            delay: i * 0.035 * L,
          });
        }
        const seam = this.scene.textures.exists(transKey('seam')) ? transKey('seam') : KX.seam,
          w = R * (big ? 4.2 : 2.6);
        this.fx(seam, x, cy, {
          depth: 11.25,
          life: (big ? 1.2 : 0.4) * L,
          blend: 'normal',
          rot: -0.35,
          s0: w / 512,
          s1: w / 512,
          sy: big ? 1.6 : 0.9,
          a0: 1,
          a1: 0,
          delay: 0.16 * L,
        });
        this.fx(seam, x, cy, {
          depth: 11.27,
          life: (big ? 0.7 : 0.3) * L,
          tint: st.hot,
          rot: -0.35,
          s0: w / 512,
          s1: (w * 1.05) / 512,
          sy: big ? 1.2 : 0.7,
          a0: 0.7,
          a1: 0,
          delay: 0.16 * L,
        });
        this.fx(KX.edge, x, cy, {
          depth: 11.3,
          life: (big ? 0.9 : 0.35) * L,
          tint: st.core,
          rot: -0.35,
          s0: w / 128,
          s1: (w * 0.2) / 128,
          sy: 0.6,
          a0: 0.9,
          a1: 0,
          delay: 0.16 * L,
        });
        this.rim(x, y + 6, R * 0.3, R * (big ? 2.4 : 1.6), 0.9 * L, st.core, 0.75, 0.25 * L);
        break;
      }
      case 'final_silence': {
        // the incision's own impact already struck: a quiet negative-space frame, the seams collapse, dust settles
        if (!reduced)
          this.fx(KX.glow, x, cy, {
            depth: 3.3,
            life: 1.5,
            blend: 'normal',
            tint: st.shadow,
            s0: (R * 7) / 128,
            s1: (R * 8) / 128,
            sy: 0.6,
            a0: 0.55,
            a1: 0,
          });
        const seam = this.scene.textures.exists(transKey('seam')) ? transKey('seam') : KX.seam;
        for (let i = 0; i < n(4); i++) {
          const rot = -0.6 + i * 0.42,
            w = R * (3.4 - i * 0.4);
          this.fx(seam, x, cy, {
            depth: 11.25,
            life: 1.1,
            blend: 'normal',
            rot,
            s0: w / 512,
            s1: (w * 0.15) / 512,
            sy: 1,
            a0: 0.9,
            a1: 0,
            delay: 0.05 + i * 0.08,
          });
        }
        this.rim(x, y + 6, R * 0.4, R * 2.8, 1.3, st.core, 0.6, 0.35);
        for (let i = 0; i < n(18); i++) {
          const a = rnd() * 6.283;
          this.fx(KX.spark, x + Math.cos(a) * R * 0.8, cy + Math.sin(a) * R * 0.5, {
            depth: 11.3,
            life: 1.4,
            tint: st.core,
            vx: Math.cos(a) * 12,
            vy: 8 + rnd() * 10,
            s0: 0.35,
            s1: 0.05,
            a0: 0.9,
            a1: 0,
            delay: 0.3 + rnd() * 0.4,
          });
        }
        break;
      }
    }
    this.shake = Math.max(this.shake, reduced ? 0 : name === 'final_silence' ? 0.002 : big ? 0.006 : 0.0025);
  }
  clear() {
    this.pool.clear();
  }
  destroy() {
    this.pool.destroy();
  }
}
