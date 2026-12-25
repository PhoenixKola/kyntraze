import { b17, CRIMSON, PURPLE } from './shared';
import { bossFxKey } from '../bossAssets';
import { kick } from '../cameraKick';
import { BOSSES } from '../../../content/bosses';
import { groundDy, type BossKind } from '../../../content/enemies';
import { bossDeathFrame } from '../../../presentation/rush/bossMotion';
import { SERAPH_DEATH_S, WARDEN_DEATH_S } from '../bossPresentation';
import type { BossRenderer, Ghost } from '../bossRenderer';

/** The last seconds of a boss. */
export class BossDeath {
  constructor(private readonly view: BossRenderer) {}

  /** Scripted death beats driven by the ghost's own clock (render only; the sim already removed the boss and its hazards). Warden: stagger, three fracture bursts, core collapse. Seraph: implosion, suspension, shimmer shockwave, dissolve. */
  deathScript(g: Ghost, u: number, dt: number, reduced: boolean) {
    const pool = this.view.pool,
      rnd = Math.random,
      x = g.x,
      cy = g.baseY - (g.kind === 'seraph' ? 52 : 46),
      w = this.view.texW(bossFxKey('shock-ring'));
    const mark = (i: number, at: number) => {
      if (u >= at && g.marks < i + 1) {
        g.marks = i + 1;
        return true;
      }
      return false;
    };
    if (g.kind === 'warden') {
      for (const [i, at] of [
        [0, 0.1],
        [1, 0.3],
        [2, 0.5],
      ] as const)
        if (mark(i, at)) {
          const dx = (i - 1) * 26;
          pool.spawn({
            key: b17('core_flash'),
            x: x + dx,
            y: cy + (i % 2 ? 14 : -10),
            depth: 10.6,
            life: 0.28,
            blend: 'add',
            tint: CRIMSON,
            s0: 0.3,
            s1: 0.8,
            a0: 0.9,
            a1: 0,
            rot: i,
          });
          pool.spawn({
            key: b17('crack_star'),
            x: x + dx,
            y: g.baseY + 4,
            depth: 2.7,
            life: 1.6,
            s0: 0.3,
            s1: 0.7,
            sy: 0.5,
            a0: 0.8,
            a1: 0,
          });
          kick(this.view.scene.cameras.main, 70, 0.0028, reduced);
          if (!reduced)
            for (let n = 0; n < 2; n++) {
              const a = -Math.PI / 2 + (rnd() - 0.5) * 2.2,
                v = 90 + rnd() * 100;
              pool.spawn({
                key: b17(n ? 'slab_m' : 'slab_l'),
                x: x + dx,
                y: cy,
                depth: 6.6,
                life: 0.9,
                vx: Math.cos(a) * v,
                vy: Math.sin(a) * v - 30,
                ay: 520,
                s0: 0.28 + rnd() * 0.12,
                s1: 0.2,
                a0: 1,
                a1: 0,
                rot: rnd() * 6,
                spin: (rnd() - 0.5) * 8,
              });
            }
        }
      if (mark(3, 0.74)) {
        pool.spawn({
          key: b17('core_flash'),
          x,
          y: cy,
          depth: 10.7,
          life: 0.55,
          blend: 'add',
          tint: CRIMSON,
          s0: 0.5,
          s1: 2.0,
          a0: 1,
          a1: 0,
        });
        pool.spawn({ key: bossFxKey('shock-ring'), x, y: g.baseY + 8, depth: 10, life: 0.8, s0: 0.2, s1: 340 / w, a0: 0.9, a1: 0 });
        kick(this.view.scene.cameras.main, 220, 0.0045, reduced);
        if (!reduced)
          for (let n = 0; n < 9; n++) {
            const a = (n / 9) * 6.283 + rnd() * 0.4,
              v = 130 + rnd() * 120;
            pool.spawn({
              key: b17(n % 3 === 0 ? 'core_chunk' : n % 3 === 1 ? 'splinters' : 'slab_m'),
              x,
              y: cy,
              depth: 10.3,
              life: 1.0,
              vx: Math.cos(a) * v,
              vy: Math.sin(a) * v * 0.7 - 70,
              ay: 520,
              s0: 0.22 + rnd() * 0.18,
              s1: 0.12,
              a0: 1,
              a1: 0,
              rot: rnd() * 6,
              spin: (rnd() - 0.5) * 12,
            });
          }
      }
      if (u < 0.74) g.spr.x = Math.round(g.x + Math.sin(g.age * 70) * (1 - u) * 3 * (reduced ? 0 : 1));
      else g.spr.setPosition(Math.round(g.x), Math.round(g.baseY + (u - 0.74) * 26));
    } else {
      if (u < 0.34 && !reduced) {
        g.clock += dt;
        while (g.clock > 0.045) {
          g.clock -= 0.045;
          const a = rnd() * 6.283,
            r = 120 + rnd() * 50,
            sx = x + Math.cos(a) * r,
            sy = cy + Math.sin(a) * r * 0.6,
            T = 0.3;
          pool.spawn({
            key: b17(rnd() < 0.5 ? 'shard_long' : 'shard_cluster'),
            x: sx,
            y: sy,
            depth: 10.3,
            life: T,
            vx: (x - sx) / T,
            vy: (cy - sy) / T,
            s0: 0.32,
            s1: 0.1,
            a0: 0.9,
            a1: 1,
            rot: a + Math.PI / 2,
          });
        }
      }
      if (mark(0, 0.34))
        pool.spawn({
          key: b17('halo'),
          x,
          y: cy - 36,
          depth: 10.3,
          life: 0.7,
          blend: 'add',
          tint: PURPLE,
          s0: 2.2,
          s1: 0.8,
          a0: 0.1,
          a1: 0.9,
        });
      if (u >= 0.34 && u < 0.55)
        g.spr.setPosition(Math.round(x), Math.round(g.baseY - (u - 0.34) * 40)).setScale(0.5 * (1 - 0.02 * Math.sin((u - 0.34) * 60)));
      if (mark(1, 0.55)) {
        pool.spawn({ key: b17('glint'), x, y: cy, depth: 10.7, life: 0.5, blend: 'add', tint: 0xffffff, s0: 0.5, s1: 3.0, a0: 1, a1: 0 });
        pool.spawn({
          key: bossFxKey('shock-ring'),
          x,
          y: g.baseY,
          depth: 10,
          life: 1.0,
          blend: 'add',
          tint: PURPLE,
          s0: 0.2,
          s1: 420 / w,
          a0: 0.9,
          a1: 0,
        });
        pool.spawn({
          key: b17('halo'),
          x,
          y: g.baseY - 4,
          depth: 5.4,
          life: 1.1,
          blend: 'add',
          tint: 0xe4dcff,
          s0: 0.6,
          s1: 4.2,
          a0: 0.8,
          a1: 0,
        });
        kick(this.view.scene.cameras.main, 160, 0.003, reduced);
        if (!reduced)
          for (let n = 0; n < 12; n++) {
            const a = (n / 12) * 6.283 + rnd() * 0.3,
              v = 190 + rnd() * 90;
            pool.spawn({
              key: b17(n % 2 ? 'shard_long' : 'shard_cluster'),
              x,
              y: cy,
              depth: 10.3,
              life: 0.9,
              vx: Math.cos(a) * v,
              vy: Math.sin(a) * v * 0.6,
              s0: 0.3,
              s1: 0.12,
              a0: 1,
              a1: 0,
              rot: a + Math.PI / 2,
            });
          }
      }
      if (u >= 0.55) {
        const d = Math.min(1, (u - 0.55) / 0.4);
        g.spr.setScale(0.5 * (1 + 0.18 * d)).setPosition(Math.round(x), Math.round(g.baseY - 8 - d * 18));
        if (!reduced) {
          g.clock += dt;
          while (g.clock > 0.06) {
            g.clock -= 0.06;
            pool.spawn({
              key: b17('motes'),
              x: x + (rnd() - 0.5) * 70,
              y: cy + (rnd() - 0.5) * 70,
              depth: 10.4,
              life: 0.8,
              blend: 'add',
              vy: -50 - rnd() * 30,
              s0: 0.25,
              s1: 0.1,
              a0: 1,
              a1: 0,
            });
          }
        }
      }
    }
  }
  startDeath(k: BossKind, x: number, y: number, reduced: boolean) {
    this.view.ghost?.spr.destroy();
    const def = BOSSES[k],
      feetY = y + groundDy(def.radius);
    const base = Math.round(feetY + (k === 'seraph' ? -10 : 0));
    const spr = this.view
      .pose(this.view.sheetSprite(k), k, this.view.view, bossDeathFrame(k, this.view.manifests[k], 0))
      .setDepth(6.4)
      .setPosition(Math.round(x), base);
    // the Seraph's finale is staged longer than its sim death timer: nothing in the sim waits for it (the scene holds the victory screen for it)
    this.view.ghost = {
      spr,
      view: this.view.view,
      age: 0,
      life: k === 'seraph' ? SERAPH_DEATH_S : WARDEN_DEATH_S,
      kind: k,
      baseY: base,
      x: Math.round(x),
      marks: 0,
      clock: 0,
    };
    const w = this.view.texW(bossFxKey('shock-ring'));
    if (k === 'warden')
      this.view.pool.spawn({ key: bossFxKey('boss-burst'), x, y: y - 40, depth: 10.4, life: 0.5, s0: 0.5, s1: 1.1, a0: 1, a1: 0 });
    else
      this.view.pool.spawn({
        key: bossFxKey('shock-ring'),
        x,
        y: y + 12,
        depth: 10,
        life: 0.6,
        s0: 0.2,
        s1: 120 / w,
        a0: 0.7,
        a1: 0,
        tint: PURPLE,
      });
    kick(this.view.scene.cameras.main, k === 'warden' ? 140 : 90, k === 'warden' ? 0.0035 : 0.002, reduced);
  }
}
