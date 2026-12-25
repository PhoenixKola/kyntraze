import { KAI_GROUND_DY } from '../../../assets/kaiAnimation';
import { vfxKey } from '../fxPool';
import { b14Key } from '../b14fx';
import type { EffectsRenderer } from '../EffectsRenderer';

/** Shots leaving and hits landing. */
export class ImpactFx {
  constructor(private readonly view: EffectsRenderer) {}

  /** Per-form strike: each form throws its own shape (flame lash / comet streak / silver jab), not the same bolt recoloured. Returns true when it replaces the Base bolt. */
  shot(form: number, x: number, y: number, dx: number, dy: number, ang: number, reduced: boolean) {
    const pool = this.view.pool,
      rnd = Math.random;
    if (form === 1) {
      // Flarebound: a flame lash that licks out from the knuckles
      const flight = 0.1,
        key = b14Key(rnd() < 0.5 ? 'lash_a' : 'lash_b');
      pool.spawn({
        key,
        x,
        y,
        depth: 10.4,
        life: flight + 0.06,
        blend: 'add',
        tint: 0xff7a1a,
        ox: 1,
        oy: 0.5,
        rot: ang,
        vx: dx / flight,
        vy: dy / flight,
        s0: 0.5,
        s1: 0.95,
        sy: 1 + (rnd() - 0.5) * 0.3,
        a0: 1,
        a1: 0.2,
      });
      pool.spawn({
        key,
        x,
        y,
        depth: 10.5,
        life: flight + 0.04,
        blend: 'add',
        tint: 0xffe08a,
        ox: 1,
        oy: 0.5,
        rot: ang,
        vx: dx / flight,
        vy: dy / flight,
        s0: 0.3,
        s1: 0.6,
        a0: 1,
        a1: 0.3,
      });
      if (!reduced)
        pool.spawn({
          key: vfxKey('embers', true),
          x,
          y,
          depth: 10.3,
          life: 0.22,
          blend: 'add',
          rot: ang,
          vx: dx * 2,
          vy: dy * 2 - 30,
          s0: 0.7,
          s1: 0.4,
          a0: 0.9,
          a1: 0,
        });
      return true;
    }
    if (form === 2) {
      // Cometheart: a bright comet streak, fast, with a gold flash at the fist
      const flight = 0.07;
      pool.spawn({
        key: b14Key('comet_streak'),
        x,
        y,
        depth: 10.4,
        life: flight + 0.08,
        blend: 'add',
        tint: 0xffc83c,
        ox: 1,
        oy: 0.5,
        rot: ang,
        vx: dx / flight,
        vy: dy / flight,
        s0: 0.7,
        s1: 1.25,
        a0: 1,
        a1: 0.1,
      });
      pool.spawn({
        key: b14Key('comet_streak'),
        x,
        y,
        depth: 10.5,
        life: flight + 0.05,
        blend: 'add',
        tint: 0xfff6c8,
        ox: 1,
        oy: 0.5,
        rot: ang,
        vx: dx / flight,
        vy: dy / flight,
        s0: 0.38,
        s1: 0.7,
        a0: 1,
        a1: 0.2,
      });
      if (!reduced)
        pool.spawn({
          key: b14Key('comet_flash'),
          x,
          y,
          depth: 10.6,
          life: 0.14,
          blend: 'add',
          tint: 0xffe28a,
          s0: 0.2,
          s1: 0.5,
          a0: 0.9,
          a1: 0,
          rot: rnd() * 3,
        });
      return true;
    }
    // Stillfire: a razor-thin silver jab and its fainter echo, no flash at the fist
    const flight = 0.055;
    pool.spawn({
      key: b14Key('jab'),
      x,
      y,
      depth: 10.4,
      life: flight + 0.09,
      blend: 'add',
      tint: 0xeaf4ff,
      ox: 1,
      oy: 0.5,
      rot: ang,
      vx: dx / flight,
      vy: dy / flight,
      s0: 0.8,
      s1: 1.15,
      a0: 1,
      a1: 0,
    });
    if (!reduced)
      pool.spawn({
        key: b14Key('jab'),
        x: x - dx * 0.02,
        y: y - dy * 0.02,
        depth: 10.3,
        life: flight + 0.14,
        blend: 'add',
        tint: 0x9fc8ff,
        ox: 1,
        oy: 0.5,
        rot: ang,
        vx: dx / (flight * 1.3),
        vy: dy / (flight * 1.3),
        s0: 0.6,
        s1: 1.0,
        a0: 0.55,
        a1: 0,
        delay: 0.035,
      });
    return true;
  }
  /** Per-form hit: Base = crisp crescent + pop, Flarebound = ember burst, Cometheart = star flash + flat shockwave, Stillfire = crossing refraction slashes and a glint. */
  hitFx(form: number, x: number, y: number, ang: number, reduced: boolean) {
    const pool = this.view.pool,
      rnd = Math.random;
    if (form === 0) {
      pool.spawn({
        key: b14Key(rnd() < 0.5 ? 'arc_a' : 'arc_b'),
        x: x - Math.cos(ang) * 6,
        y,
        depth: 11.1,
        life: 0.14,
        blend: 'add',
        tint: 0xbff6ff,
        rot: ang + Math.PI,
        s0: 0.55,
        s1: 0.95,
        a0: 1,
        a1: 0,
      });
      if (!reduced)
        pool.spawn({
          key: b14Key('pop'),
          x,
          y,
          depth: 11.2,
          life: 0.12,
          blend: 'add',
          tint: 0xffffff,
          s0: 0.3,
          s1: 0.8,
          a0: 0.9,
          a1: 0,
          rot: rnd(),
        });
    } else if (form === 1) {
      pool.spawn({
        key: b14Key('ember_burst'),
        x,
        y,
        depth: 11.1,
        life: 0.22,
        blend: 'add',
        tint: 0xff8a2a,
        s0: 0.35,
        s1: 1.0,
        a0: 1,
        a1: 0,
        rot: rnd() * 6,
      });
      if (!reduced)
        pool.spawn({
          key: b14Key('ember_burst'),
          x,
          y,
          depth: 11.2,
          life: 0.15,
          blend: 'add',
          tint: 0xffe9a0,
          s0: 0.2,
          s1: 0.55,
          a0: 1,
          a1: 0,
          rot: rnd() * 6,
        });
    } else if (form === 2) {
      pool.spawn({
        key: b14Key('comet_flash'),
        x,
        y,
        depth: 11.2,
        life: 0.2,
        blend: 'add',
        tint: 0xffe28a,
        s0: 0.35,
        s1: 1.05,
        a0: 1,
        a1: 0,
        rot: rnd() * 3,
      });
      pool.spawn({
        key: b14Key('shock_ring'),
        x,
        y: y + 14,
        depth: 3.9,
        life: 0.3,
        blend: 'add',
        tint: 0xffc83c,
        s0: 0.25,
        s1: 1.1,
        a0: 0.9,
        a1: 0,
      });
    } else {
      const base = ang + (rnd() < 0.5 ? 0.9 : -0.9);
      pool.spawn({
        key: b14Key('refract'),
        x,
        y,
        depth: 11.2,
        life: 0.18,
        blend: 'add',
        tint: 0xeaf4ff,
        rot: base,
        s0: 0.6,
        s1: 0.95,
        a0: 1,
        a1: 0,
      });
      if (!reduced) {
        pool.spawn({
          key: b14Key('refract'),
          x,
          y,
          depth: 11.2,
          life: 0.2,
          blend: 'add',
          tint: 0xbfdcff,
          rot: base + 2.1,
          s0: 0.5,
          s1: 0.85,
          a0: 0.9,
          a1: 0,
          delay: 0.05,
          flipX: true,
        });
        pool.spawn({
          key: b14Key('glint'),
          x,
          y,
          depth: 11.3,
          life: 0.2,
          blend: 'add',
          tint: 0xffffff,
          s0: 0.3,
          s1: 0.8,
          a0: 1,
          a1: 0,
          delay: 0.03,
        });
      }
    }
  }

  /** Q in Stillfire Apex: a silver-lavender refraction burst (thin ring, radial glass slashes, floating shards) instead of the cyan slam, ending on the same damage radius. */
  spawnApexImpact(x: number, y: number, R: number, reduced: boolean) {
    const pool = this.view.pool,
      rnd = Math.random,
      SILVER = 0xe4e6ff,
      LAV = 0xb9b4ff;
    pool.spawn({
      key: b14Key('ring_f3'),
      x,
      y,
      depth: 3.3,
      life: 0.9,
      blend: 'add',
      tint: LAV,
      s0: (2 * R * 0.35) / 110,
      s1: (2 * R * 0.84) / 110,
      a0: 0.75,
      a1: 0,
      rot: rnd() * 6.28,
    });
    pool.spawn({
      key: b14Key('ring_f3'),
      x,
      y,
      depth: 5.4,
      life: 0.34,
      blend: 'add',
      tint: SILVER,
      s0: (2 * R * 0.18) / 110,
      s1: (2 * R) / 110,
      a0: 1,
      a1: 0,
    });
    pool.spawn({
      key: b14Key('glint'),
      x,
      y: y - 6,
      depth: 10.5,
      life: 0.2,
      blend: 'add',
      tint: 0xffffff,
      s0: 0.6,
      s1: 2.2,
      a0: 0.8,
      a1: 0,
    });
    if (reduced) return;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 6.28 + 0.2;
      pool.spawn({
        key: b14Key('refract'),
        x: x + Math.cos(a) * R * 0.2,
        y: y + Math.sin(a) * R * 0.2,
        depth: 9.4,
        life: 0.3,
        blend: 'add',
        tint: i % 2 ? SILVER : LAV,
        rot: a,
        vx: ((Math.cos(a) * R) / 0.3) * 0.6,
        vy: ((Math.sin(a) * R) / 0.3) * 0.6,
        s0: 0.5,
        s1: 0.9,
        a0: 0.9,
        a1: 0,
      });
    }
    for (let i = 0; i < 6; i++) {
      const a = rnd() * 6.28,
        r = R * (0.3 + rnd() * 0.6);
      pool.spawn({
        key: b14Key('shards'),
        x: x + Math.cos(a) * r,
        y: y + Math.sin(a) * r * 0.6,
        depth: 9.1,
        life: 0.6,
        blend: 'add',
        tint: SILVER,
        vy: -40 - rnd() * 40,
        s0: 0.45,
        s1: 0.2,
        a0: 0.9,
        a1: 0,
        rot: rnd() * 6,
        spin: (rnd() - 0.5) * 6,
      });
    }
  }

  /** Q: ground slam. The circular wave + crack decal end exactly on the sim damage radius (R); debris and dust fly out to it. */
  spawnImpact(x: number, y: number, R: number, solar: boolean, reduced: boolean) {
    const rnd = Math.random,
      k = (n: string) => vfxKey(n, solar),
      pool = this.view.pool;
    const sw = (2 * R) / 303,
      sc = (2 * R) / 279; // circ_wave 303 px, circ_crack 279 px across
    pool.spawn({
      key: k('circ_crack'),
      x,
      y,
      depth: 3.3,
      life: solar ? 1.0 : 0.8,
      blend: 'normal',
      s0: sc * 0.35,
      s1: sc * 0.82,
      a0: 0.95,
      a1: 0,
      rot: rnd() * 6.28,
    }); // cracked ground fading out
    pool.spawn({ key: k('circ_wave'), x, y, depth: 5.4, life: 0.34, blend: 'normal', s0: sw * 0.18, s1: sw * 1.0, a0: 1, a1: 0 }); // the wave, ends on the damage circle
    pool.spawn({
      key: k('spark'),
      x,
      y,
      depth: 10.5,
      life: 0.16,
      blend: 'add',
      s0: 0.3,
      s1: solar ? 1.9 : 1.5,
      a0: 0.55,
      a1: 0,
      rot: rnd() * 3,
    }); // slam flash
    if (solar)
      pool.spawn({
        key: k('circ_wave'),
        x,
        y,
        depth: 5.35,
        life: 0.42,
        blend: 'normal',
        s0: sw * 0.1,
        s1: sw * 0.78,
        a0: 0.8,
        a1: 0,
        delay: 0.07,
      }); // heavier: a second wave
    if (reduced) return;
    const nd = solar ? 14 : 10;
    for (let i = 0; i < nd; i++) {
      const a = (i / nd) * 6.28 + rnd() * 0.4,
        v = (R * (0.8 + rnd() * 0.5)) / 0.34;
      pool.spawn({
        key: vfxKey(`debris${(rnd() * 4) | 0}`, solar),
        x,
        y,
        depth: 9.1,
        life: 0.45,
        vx: Math.cos(a) * v * 0.7,
        vy: Math.sin(a) * v * 0.7 - 70,
        ay: 520,
        s0: 0.8 + rnd() * 0.5,
        s1: 0.4,
        a0: 1,
        a1: 0,
        rot: rnd() * 6,
        spin: (rnd() - 0.5) * 14,
      });
    }
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 6.28 + rnd() * 0.5;
      pool.spawn({
        key: k('dust'),
        x: x + Math.cos(a) * R * 0.55,
        y: y + KAI_GROUND_DY * 0.3 + Math.sin(a) * R * 0.5,
        depth: 5.6,
        life: 0.5,
        blend: 'normal',
        s0: 0.35,
        s1: 0.8,
        a0: 0.8,
        a1: 0,
        vy: -22,
        delay: 0.1 + rnd() * 0.08,
      });
    }
  }
}
