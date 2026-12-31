/** What the Rift host's special rules look like: shells in flight, burning ground, the warden's chain, the mender's thread, the burrower's tunnel and the herald's dome. A pure read of the simulation. */
import type Phaser from 'phaser';
import type { Enemy, GameState } from '../../../sim/GameState';
import { ENEMIES, groundDy } from '../../../content/enemies';
import { RIFT_RULES as R } from '../../../content/riftEnemies';
import { clamp01 } from '../../../core/Math';

/** Canvas, ground line and world scale of the cut frames (art/enemies/depth/cut.json). */
export const RIFT_CUT: Record<string, { w: number; h: number; ground: number; k: number; body: number; hover?: number }> = {
  cinder_mortar: { w: 186, h: 174, ground: 171, k: 0.55, body: 150 },
  chain_warden: { w: 238, h: 185, ground: 180, k: 0.58, body: 160 },
  shard_brood: { w: 212, h: 175, ground: 168, k: 0.55, body: 140 },
  rift_burrower: { w: 224, h: 192, ground: 184, k: 0.54, body: 92 },
  pulse_mender: { w: 180, h: 163, ground: 151, k: 0.5, body: 140, hover: 12 },
  null_herald: { w: 266, h: 222, ground: 212, k: 0.6, body: 176 },
  shardling: { w: 126, h: 103, ground: 99, k: 0.5, body: 72 },
};
export const RIFT_FX_ART = ['shell', 'fire0', 'fire1', 'fire2', 'hook', 'link', 'mound', 'crater'].map(n => `rift_${n}`);

const PINK = 0xff9fd0,
  VIOLET = 0xa98bff,
  EMBER = 0xffa04a,
  EARTH = 0x8a5f43,
  CYAN = 0x4fe3ff;
const LINK = 15,
  FLIGHT = 210;

interface Bit {
  im: Phaser.GameObjects.Image;
  x: number;
  y: number;
  vx: number;
  vy: number;
  spin: number;
  t: number;
  dur: number;
  g: number;
  a: number;
}
interface Mark {
  im: Phaser.GameObjects.Image;
  t: number;
  dur: number;
}

export class RiftFx {
  private readonly pool: Phaser.GameObjects.Image[] = [];
  private used = 0;
  private bits: Bit[] = [];
  private marks: Mark[] = [];
  private readonly from = new Map<number, { x: number; y: number }>();
  private readonly trail = new Map<number, { x: number; y: number; t: number }[]>();
  private readonly dip = new Map<number, number>();
  private cursor = 0;
  private readonly air: Phaser.GameObjects.Graphics;
  private readonly glow: Phaser.GameObjects.Graphics;
  private readonly floor: Phaser.GameObjects.Graphics;
  constructor(private readonly scene: Phaser.Scene) {
    this.floor = scene.add.graphics().setDepth(5.5);
    this.air = scene.add.graphics().setDepth(6.6);
    this.glow = scene.add.graphics().setDepth(10.55).setBlendMode('ADD');
  }

  private img(key: string, x: number, y: number, depth: number): Phaser.GameObjects.Image | null {
    if (!this.scene.textures.exists(`b22-rift_${key}`)) return null;
    let im = this.pool[this.used];
    if (!im) {
      im = this.scene.add.image(0, 0, `b22-rift_${key}`);
      this.pool.push(im);
    }
    this.used++;
    return im
      .setTexture(`b22-rift_${key}`)
      .setVisible(true)
      .setPosition(x, y)
      .setDepth(depth)
      .setAlpha(1)
      .setRotation(0)
      .setFlipX(false)
      .setScale(1)
      .setOrigin(0.5);
  }
  private fling(key: string, x: number, y: number, vx: number, vy: number, size: number, dur: number, g = 620) {
    if (this.bits.length > 60 || !this.scene.textures.exists(`b22-rift_${key}`)) return;
    const im = this.scene.add.image(x, y, `b22-rift_${key}`).setDepth(10.5);
    im.setScale(size / im.width);
    this.bits.push({ im, x, y, vx, vy, spin: (vx > 0 ? 1 : -1) * 7, t: 0, dur, g, a: 1 });
  }

  update(s: GameState, dt: number, clock: number, reduced: boolean) {
    this.used = 0;
    this.floor.clear();
    this.air.clear();
    this.glow.clear();
    this.events(s, reduced);
    this.shells(s, clock, reduced);
    for (const e of s.enemies) {
      if (e.hp <= 0 || !e.ex) continue;
      if (e.kind === 'chain_warden') this.chain(s, e, clock, reduced);
      else if (e.kind === 'pulse_mender') this.thread(s, e, clock, reduced);
      else if (e.kind === 'rift_burrower') this.tunnel(e, dt, clock, reduced);
      else if (e.kind === 'null_herald' && (e.ex.dome ?? 0) > 0) this.dome(s, e, clock, reduced);
    }
    for (let i = this.used; i < this.pool.length; i++) this.pool[i].setVisible(false);
    this.bits = this.bits.filter(b => {
      b.t += dt;
      b.vy += b.g * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      const u = b.t / b.dur;
      if (u >= 1) {
        b.im.destroy();
        return false;
      }
      b.im.setPosition(b.x, b.y).setAlpha(u < 0.6 ? 1 : (1 - u) / 0.4);
      b.im.rotation += b.spin * dt;
      return true;
    });
    this.marks = this.marks.filter(m => {
      m.t += dt;
      const u = m.t / m.dur;
      if (u >= 1) {
        m.im.destroy();
        return false;
      }
      m.im.setAlpha(u < 0.65 ? 0.95 : (0.95 * (1 - u)) / 0.35);
      return true;
    });
    const alive = new Set(s.enemies.map(e => e.id));
    for (const m of [this.trail, this.dip]) for (const id of m.keys()) if (!alive.has(id)) m.delete(id);
  }

  private events(s: GameState, reduced: boolean) {
    for (const ev of s.enemyEvents) {
      if (ev.id <= this.cursor) continue;
      this.cursor = ev.id;
      const n = reduced ? 3 : 7;
      if (ev.tag === 'chain_snap') {
        const p = s.player,
          len = Math.hypot(p.x - ev.x, p.y - ev.y),
          a = Math.atan2(p.y - ev.y, p.x - ev.x);
        for (let i = 0; i < n; i++) {
          const u = ((i + 0.5) / n) * len;
          this.fling('link', ev.x + Math.cos(a) * u, ev.y - 20 + Math.sin(a) * u, Math.sin(i * 5.1) * 170, -170 - 40 * (i % 3), 20, 0.7);
        }
      } else if (ev.tag === 'burrow_up' || ev.tag === 'burrow_down') {
        const fy = ev.y + groundDy(ENEMIES.rift_burrower.radius);
        if (this.scene.textures.exists('b22-rift_crater')) {
          const im = this.scene.add.image(ev.x, fy + 4, 'b22-rift_crater').setDepth(5.45);
          im.setScale((ev.tag === 'burrow_up' ? 132 : 92) / im.width);
          this.marks.push({ im, t: 0, dur: ev.tag === 'burrow_up' ? 2.6 : 1.6 });
        }
        if (ev.tag === 'burrow_up')
          for (let i = 0; i < n; i++) this.fling('mound', ev.x, fy, Math.cos(i * 0.9 + 0.3) * 210, -260 - 60 * (i % 3), 22, 0.75, 900);
      } else if (ev.kind === 'hazard_fire' && ev.tag === 'mortar_shell') {
        for (let i = 0; i < Math.min(5, n); i++)
          this.fling('shell', ev.x, ev.y - 6, Math.cos(i * 1.3) * 150, -190 - 40 * (i % 2), 15, 0.5, 760);
      }
    }
  }

  private shells(s: GameState, clock: number, reduced: boolean) {
    const live = new Set<number>();
    for (const h of s.hazards) {
      if (h.tag === 'mortar_shell' && !h.fired) {
        live.add(h.id);
        let o = this.from.get(h.id);
        if (!o) {
          const m = s.enemies.find(e => e.id === h.owner);
          o = m ? { x: m.x, y: m.y - 44 } : { x: h.x, y: h.y - 300 };
          this.from.set(h.id, o);
        }
        const u = clamp01(1 - h.delay / Math.max(0.01, h.total)),
          at = (q: number) => ({ x: o.x + (h.x - o.x) * q, y: o.y + (h.y - o.y) * q - FLIGHT * 4 * q * (1 - q) }),
          p = at(u),
          q = at(Math.min(1, u + 0.03));
        this.floor.fillStyle(0x14060a, 0.2 + 0.35 * u).fillEllipse(h.x, h.y, h.r * (0.5 + 0.7 * u), h.r * (0.25 + 0.35 * u));
        const im = this.img('shell', p.x, p.y, 10.5);
        im?.setScale(38 / im.width).setRotation(Math.atan2(q.y - p.y, q.x - p.x) - Math.PI / 4);
        if (!reduced) {
          for (let i = 1; i < 6; i++) {
            const t = at(Math.max(0, u - i * 0.03));
            this.glow.fillStyle(EMBER, 0.3 * (1 - i / 6)).fillCircle(t.x, t.y, 11 - i * 1.5);
          }
        }
      } else if (h.tag === 'mortar_fire' && h.fired && (h.activeLeft ?? 0) > 0) {
        const left = h.activeLeft ?? 0,
          a = clamp01(left / 0.35) * clamp01((R.mortar.fire.for - left) / 0.12);
        this.floor.fillStyle(0xff5a1e, 0.2 * a).fillCircle(h.x, h.y, h.r);
        this.floor.lineStyle(2.5, 0xff2d48, 0.8 * a).strokeCircle(h.x, h.y, h.r);
        const f = reduced ? 0 : Math.floor(clock * 9 + h.id) % 3,
          im = this.img(`fire${f}`, h.x, h.y + h.r * 0.42, 5.62);
        im?.setOrigin(0.5, 1)
          .setScale((h.r * 2.05) / im.width)
          .setAlpha(a);
        this.glow.fillStyle(EMBER, 0.1 * a).fillCircle(h.x, h.y - 8, h.r * (0.9 + 0.08 * Math.sin(clock * 13 + h.id)));
      }
    }
    for (const id of this.from.keys()) if (!live.has(id)) this.from.delete(id);
  }

  private chain(s: GameState, e: Enemy, clock: number, reduced: boolean) {
    const X = e.ex!,
      held = (X.teth ?? 0) > 0,
      slung = !held && e.mode === 'strike' && !X.slam;
    if (!held && !slung) return;
    const face = e.aimX >= 0 ? 1 : -1,
      hx = e.x + face * 24,
      hy = e.y - 30;
    let tx = s.player.x,
      ty = s.player.y;
    if (slung) {
      const u = Math.sin(clamp01(1 - e.modeT / ENEMIES.chain_warden.attack.strike) * Math.PI * 0.9),
        L = ENEMIES.chain_warden.attack.range * u;
      tx = e.x + e.aimX * L;
      ty = e.y + groundDy(e.radius) - 12 + e.aimY * L;
    }
    const len = Math.hypot(tx - hx, ty - hy) || 1,
      n = Math.min(34, Math.max(1, Math.floor(len / LINK))),
      ang = Math.atan2(ty - hy, tx - hx),
      sag = held ? 5 : 16;
    if (held) {
      this.glow.lineStyle(9, 0xff4a3a, 0.16 + 0.1 * Math.sin(clock * 16)).lineBetween(hx, hy, tx, ty);
      const left = clamp01((X.teth ?? 0) / R.chain.hold);
      this.air.lineStyle(4, 0x1a0608, 0.8).strokeCircle(tx, ty, 34);
      this.air
        .lineStyle(3, 0xff6a5a, 1)
        .beginPath()
        .arc(tx, ty, 34, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left)
        .strokePath();
    }
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n,
        shake = held && !reduced ? Math.sin(clock * 42 + i * 1.9) * 1.6 : 0,
        im = this.img(
          'link',
          hx + (tx - hx) * u - Math.sin(ang) * shake,
          hy + (ty - hy) * u + Math.sin(u * Math.PI) * sag + Math.cos(ang) * shake,
          6.62,
        );
      im?.setDisplaySize(20, i % 2 ? 5 : 11).setRotation(ang);
    }
    const hook = this.img('hook', tx, ty, 6.63);
    hook
      ?.setScale(38 / hook.width)
      .setRotation(ang)
      .setOrigin(0.6, 0.5);
  }

  private thread(s: GameState, e: Enemy, clock: number, reduced: boolean) {
    const X = e.ex!;
    if (!X.link || (e.mode !== 'strike' && e.mode !== 'windup')) return;
    const o = s.enemies.find(q => q.id === X.link && q.hp > 0);
    if (!o) return;
    const ready = e.mode === 'strike',
      x0 = e.x,
      y0 = e.y - 20,
      x1 = o.x,
      y1 = o.y - o.radius * 0.6,
      len = Math.hypot(x1 - x0, y1 - y0) || 1,
      nx = -(y1 - y0) / len,
      ny = (x1 - x0) / len;
    for (let k = 0; k < (ready ? 2 : 1); k++) {
      for (const [w, c, a] of [
        [7, PINK, 0.18],
        [2.5, k ? 0xffffff : PINK, ready ? 0.95 : 0.45],
      ] as const) {
        this.glow.lineStyle(w, c, a).beginPath().moveTo(x0, y0);
        for (let i = 1; i <= 18; i++) {
          const u = i / 18,
            amp = Math.sin(u * Math.PI) * 9 * (k ? -1 : 1) * Math.sin(u * 9 - (reduced ? 0 : clock * 9));
          this.glow.lineTo(x0 + (x1 - x0) * u + nx * amp, y0 + (y1 - y0) * u + ny * amp);
        }
        this.glow.strokePath();
      }
    }
    if (!ready) return;
    for (let i = 0; i < 3; i++) {
      const u = reduced ? 0.5 : (clock * 0.9 + i / 3) % 1,
        px = x1 + Math.sin(i * 2.4) * o.radius,
        py = y1 + 6 - u * 44,
        a = Math.sin(u * Math.PI);
      this.air
        .fillStyle(0x3a0a22, a)
        .fillRect(px - 7, py - 3, 14, 6)
        .fillRect(px - 3, py - 7, 6, 14);
      this.air
        .fillStyle(0xffb8dc, a)
        .fillRect(px - 5, py - 1.5, 10, 3)
        .fillRect(px - 1.5, py - 5, 3, 10);
    }
    this.floor.lineStyle(3, PINK, 0.8).strokeEllipse(o.x, o.y + groundDy(o.radius), o.radius * 2.6, o.radius * 1.1);
  }

  private tunnel(e: Enemy, dt: number, clock: number, reduced: boolean) {
    const X = e.ex!,
      fy = e.y + groundDy(e.radius),
      list = this.trail.get(e.id) ?? [];
    this.trail.set(e.id, list);
    for (const q of list) q.t += dt;
    while (list.length && list[0].t > 0.9) list.shift();
    if (X.under) {
      const last = list[list.length - 1];
      if (!last || Math.hypot(last.x - e.x, last.y - fy) > 16) list.push({ x: e.x, y: fy, t: 0 });
      const im = this.img('mound', e.x, fy + 8 + (reduced ? 0 : Math.sin(clock * 34) * 2), 6.35);
      im?.setOrigin(0.5, 1)
        .setScale((e.mode === 'windup' ? 96 : 78) / im.width)
        .setFlipX(e.aimX < 0);
    }
    for (const q of list) {
      const a = 1 - q.t / 0.9;
      this.floor.fillStyle(0x2a1a12, 0.75 * a).fillEllipse(q.x, q.y, 34 * a + 12, 15 * a + 5);
      this.floor.fillStyle(EARTH, 0.9 * a).fillEllipse(q.x, q.y - 2, 24 * a + 8, 9 * a + 3);
      this.glow.fillStyle(CYAN, 0.2 * a).fillEllipse(q.x, q.y - 2, 16 * a, 5 * a);
    }
  }

  private dome(s: GameState, e: Enemy, clock: number, reduced: boolean) {
    const X = e.ex!,
      r = ENEMIES.null_herald.attack.radius,
      life = X.dome ?? 0,
      open = clamp01((R.dome.life - life) / 0.28),
      a = Math.min(open, clamp01(life / 0.4)),
      rr = r * (0.6 + 0.4 * open),
      { cx, cy } = X as { cx: number; cy: number },
      p = s.player,
      outside = Math.hypot(p.x - cx, p.y + 24 - cy) > r + 6;
    this.floor.fillStyle(0x1b1038, 0.34 * a).fillCircle(cx, cy, rr);
    this.floor.lineStyle(9, 0x12081f, 0.7 * a).strokeCircle(cx, cy, rr);
    this.floor.lineStyle(4, VIOLET, a).strokeCircle(cx, cy, rr);
    const spin = reduced ? 0 : clock * 0.35;
    for (let i = 0; i < 12; i++) {
      const q = spin + (i * Math.PI) / 6,
        k = i % 3 === 0 ? 11 : 6,
        x = cx + Math.cos(q) * (rr - 15),
        y = cy + Math.sin(q) * (rr - 15);
      this.floor
        .fillStyle(0xdcd0ff, 0.85 * a)
        .fillTriangle(x, y - k, x + k * 0.4, y, x - k * 0.4, y)
        .fillTriangle(x, y + k, x + k * 0.4, y, x - k * 0.4, y);
      this.floor.fillTriangle(x - k, y, x, y - k * 0.4, x, y + k * 0.4).fillTriangle(x + k, y, x, y - k * 0.4, x, y + k * 0.4);
    }
    // the wall itself: a shell of light that stands up from the rim, denser while it keeps the player's hits out
    const wall = (outside ? 0.2 : 0.09) * a;
    for (let i = 0; i < 4; i++)
      this.glow
        .lineStyle(16 - i * 3, VIOLET, wall * (1 - i * 0.2))
        .strokeEllipse(cx, cy - 14 - i * 26, rr * 2 * Math.cos(i * 0.36), rr * 2 * Math.cos(i * 0.36));
    if (outside) {
      const q = Math.atan2(p.y + 24 - cy, p.x - cx),
        w = 0.4 + 0.08 * Math.sin(clock * 6);
      this.glow
        .lineStyle(7, 0xffffff, 0.75 * a)
        .beginPath()
        .arc(cx, cy, rr, q - w, q + w)
        .strokePath();
      for (let k = 0; k < 2; k++) {
        const u = reduced ? 0.5 : (clock * 1.3 + k / 2) % 1,
          d = rr + 40 - 62 * u,
          x = cx + Math.cos(q) * d,
          y = cy + Math.sin(q) * d,
          s2 = 11;
        this.air
          .lineStyle(4, 0xffffff, Math.sin(u * Math.PI) * a)
          .beginPath()
          .moveTo(x + Math.cos(q + 0.9) * s2, y + Math.sin(q + 0.9) * s2)
          .lineTo(x, y)
          .lineTo(x + Math.cos(q - 0.9) * s2, y + Math.sin(q - 0.9) * s2)
          .strokePath();
      }
    }
  }

  destroy() {
    this.pool.forEach(i => i.destroy());
    this.bits.forEach(b => b.im.destroy());
    this.marks.forEach(m => m.im.destroy());
    this.air.destroy();
    this.glow.destroy();
    this.floor.destroy();
  }
}
