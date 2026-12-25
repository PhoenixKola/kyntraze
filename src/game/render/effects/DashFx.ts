import { KAI_GROUND_DY } from '../../../assets/kaiAnimation';
import { vfxKey } from '../fxPool';
import type { EffectsRenderer } from '../EffectsRenderer';

/** The start and the trail of a dash. */
export class DashFx {
  constructor(private readonly view: EffectsRenderer) {}

  spawnHeroDash(x: number, y: number, dx: number, dy: number, hk: (n: string) => string, form: boolean, reduced: boolean) {
    const len = Math.hypot(dx, dy) || 1,
      ux = dx / len,
      uy = dy / len,
      ang = Math.atan2(uy, ux),
      fy = y + KAI_GROUND_DY - 4,
      ren = hk('x').includes('-ren-');
    this.view.pool.spawn({
      key: vfxKey('dust', false),
      x: x - ux * 8,
      y: fy,
      depth: 5.8,
      life: 0.4,
      blend: 'normal',
      tint: this.view.vexNow ? this.view.tintOf().ghost : ren ? 0xb8504a : 0x8fb4e0,
      s0: 0.32,
      s1: 0.58,
      a0: 0.8,
      a1: 0,
      vy: -16,
      vx: -ux * 20,
    });
    if (reduced) return;
    this.view.pool.spawn({
      ...this.view.vtint(),
      key: hk(ren ? 'rs_dashslash' : 'sm_dashslash'),
      x: x + ux * 8,
      y: y - 8 + uy * 8,
      depth: 9.3,
      life: 0.22,
      blend: 'add',
      rot: ang + Math.PI,
      s0: form ? 0.2 : 0.15,
      s1: form ? 0.3 : 0.22,
      a0: 1,
      a1: 0,
      vx: ux * 90,
      vy: uy * 90,
    });
    if (form)
      this.view.pool.spawn({
        ...this.view.vtint(),
        key: hk(ren ? 'rs_ring' : 'sm_ring'),
        x,
        y: fy,
        depth: 5.5,
        life: 0.3,
        blend: 'add',
        s0: 0.08,
        s1: 0.28,
        sy: 1,
        a0: 0.9,
        a1: 0,
      });
  }
  spawnDashStart(x: number, y: number, dx: number, dy: number, solar: boolean, reduced: boolean, still = false) {
    const sv = still ? { tint: 0xe2e5ea, fill: true } : {},
      len = Math.hypot(dx, dy) || 1,
      ux = dx / len,
      uy = dy / len,
      ang = Math.atan2(uy, ux),
      fy = y + KAI_GROUND_DY - 4,
      rnd = Math.random;
    const dust = (ox: number, oy: number, s: number, delay: number) =>
      this.view.pool.spawn({
        key: vfxKey('dust', solar),
        x: ox,
        y: oy,
        depth: 5.8,
        life: 0.4,
        blend: 'normal',
        s0: s * 0.55,
        s1: s,
        a0: 0.85,
        a1: 0,
        vy: -16,
        vx: -ux * 20,
        delay,
        flipX: rnd() > 0.5,
      });
    dust(x - ux * 8, fy, solar ? 0.72 : 0.58, 0);
    dust(x - ux * 22, fy + 2, solar ? 0.55 : 0.44, 0.04);
    if (reduced) return;
    this.view.pool.spawn({
      ...sv,
      key: vfxKey('dash_slash', solar),
      x: x + ux * 6,
      y: y - 8 + uy * 6,
      depth: 9.3,
      life: 0.2,
      blend: still ? 'add' : 'normal',
      rot: ang,
      s0: solar ? 0.75 : 0.6,
      s1: solar ? 1.1 : 0.9,
      a0: 1,
      a1: 0,
      vx: ux * 70,
      vy: uy * 70,
    });
    this.view.pool.spawn({
      ...sv,
      key: vfxKey('spark', solar),
      x,
      y: y - 6,
      depth: 10.5,
      life: 0.14,
      blend: 'add',
      s0: 0.2,
      s1: solar ? 0.8 : 0.6,
      a0: 0.9,
      a1: 0,
      rot: rnd() * 3,
    });
    if (solar)
      this.view.pool.spawn({
        key: vfxKey('circ_wave', true),
        x,
        y: fy,
        depth: 5.5,
        life: 0.28,
        blend: 'normal',
        s0: 0.08,
        s1: 0.28,
        sy: 0.5,
        a0: 0.9,
        a1: 0,
      });
  }
}
