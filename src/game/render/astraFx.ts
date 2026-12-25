/** Astra's effect layer (B65): a pure projection of the sim. Since Target Pass E every ability and Worldbreaker is drawn by ./te/astraVfx (her move presenter, owned here so it stays inside her registered hero path); this layer keeps Orvath's Overdrive spirit, flight, the Overdrive burst and the transformation sequence. Reduced effects keeps every telegraph but drops particles and shake. */
import Phaser from 'phaser';
import type { GameState } from '../../sim/GameState';
import { EV } from '../../content/astraKit';
import { AstraVfx } from './te/astraVfx';
import { heroFxKey } from './heroFxView';
import { OrvathSpirit } from './orvathSpirit';

const GOLD = 0xe0b24a,
  IVORY = 0xfff2c8,
  DEEP = 0x061014,
  SILVER = 0xdff3f1;
const FORM_TINT = [GOLD, SILVER, 0xffc94a] as const;
interface Burst {
  x: number;
  y: number;
  t: number;
  dur: number;
  r: number;
  kind: 'od';
}
const ease = (u: number) => 1 - (1 - Math.min(1, Math.max(0, u))) ** 3;
const hash = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const ELL = 0.56; // the 3/4 ground squash used by every ground telegraph in the game

export class AstraFxView {
  private flyK = 0;
  private fvx = NaN;
  private fvy = 0;
  private fpx = 0;
  private fpy = 0;
  private readonly spirit: OrvathSpirit;
  private readonly ground: Phaser.GameObjects.Graphics;
  private readonly glow: Phaser.GameObjects.Graphics;
  private readonly imgs: Phaser.GameObjects.Image[] = [];
  private used = 0;
  scale = 0.5;
  private readonly vfx: AstraVfx;
  private xf = { t: -1, broke: false, flashed: false };
  private odK = 0;
  private bursts: Burst[] = [];
  private lastEvent = 0;
  private shake = 0;
  private zoom = 1;
  private hitstop = 0;
  private t = 0;
  constructor(
    private readonly scene: Phaser.Scene,
    private readonly mine = true,
  ) {
    this.ground = scene.add.graphics().setDepth(4.2);
    this.glow = scene.add.graphics().setDepth(10.6).setBlendMode(Phaser.BlendModes.ADD);
    this.spirit = new OrvathSpirit(scene);
    this.vfx = new AstraVfx(scene, mine);
  }
  cameraZoom() {
    return this.zoom;
  }
  takeHitstop() {
    const v = Math.max(this.hitstop, this.vfx.takeHitstop());
    this.hitstop = 0;
    return v;
  } /** Phaser's camera shake takes a fraction of the view (about 0.002 to 0.012), never pixels: the old 3..9 threw the whole world off screen for a frame (the black flash on Q) */
  takeShake() {
    const v = this.shake;
    this.shake = 0;
    return Math.max(Math.min(0.011, v * 0.0014), this.vfx.takeShake());
  }
  /** pooled additive image; returns false when the authored texture is not loaded (the caller draws the procedural fallback) */
  private put(name: string, x: number, y: number, scale: number, alpha: number, rot = 0, tint?: number, depth = 10.7, oy = 0.5): boolean {
    return this.img(heroFxKey('astra', name), x, y, scale, alpha, rot, tint, depth, 0.5, oy);
  }
  private img(
    key: string,
    x: number,
    y: number,
    scale: number,
    alpha: number,
    rot: number,
    tint: number | undefined,
    depth: number,
    ox: number,
    oy: number,
  ): boolean {
    if (!this.scene.textures.exists(key) || alpha <= 0.01 || scale <= 0.001) return false;
    let im = this.imgs[this.used];
    if (!im) {
      if (this.imgs.length >= 96) return true;
      im = this.scene.add.image(0, 0, key).setBlendMode(Phaser.BlendModes.ADD).setDepth(10.7);
      this.imgs.push(im);
    }
    this.used++;
    im.setTexture(key)
      .setOrigin(ox, oy)
      .setVisible(true)
      .setDepth(depth)
      .setPosition(Math.round(x), Math.round(y))
      .setScale(scale)
      .setAlpha(Math.min(1, alpha))
      .setRotation(rot);
    if (tint !== undefined) im.setTint(tint);
    else im.clearTint();
    return true;
  }
  private crescent(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number, rot: number, col: number, a: number) {
    const pts: Phaser.Math.Vector2[] = [],
      n = 10;
    for (let i = 0; i <= n; i++) {
      const u = -1.15 + (2.3 * i) / n;
      pts.push(new Phaser.Math.Vector2(Math.cos(u) * r, Math.sin(u) * r));
    }
    for (let i = n; i >= 0; i--) {
      const u = -1.15 + (2.3 * i) / n;
      pts.push(new Phaser.Math.Vector2(Math.cos(u) * r * 0.62 + r * 0.34, Math.sin(u) * r * 0.74));
    }
    const c = Math.cos(rot),
      s = Math.sin(rot);
    g.fillStyle(col, a).beginPath();
    pts.forEach((q, i) => {
      const px = x + q.x * c - q.y * s,
        py = y + q.x * s + q.y * c;
      if (i) g.lineTo(px, py);
      else g.moveTo(px, py);
    });
    g.closePath().fillPath();
  }
  private ring(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number, col: number, a: number, w = 2) {
    g.lineStyle(w, col, a).strokeEllipse(x, y, r * 2, r * 2 * ELL);
  }
  private events(s: GameState, reduced: boolean) {
    for (const ev of s.abilityEvents) {
      if (ev.id <= this.lastEvent) continue;
      this.lastEvent = ev.id;
      switch (ev.kind) {
        case EV.ult_cast:
          this.zoom = Math.max(this.zoom, 1.0);
          break;
        case EV.od_start:
          this.bursts.push({ x: ev.x, y: ev.y, t: 0, dur: 0.9, r: 150, kind: 'od' });
          this.hitstop = Math.max(this.hitstop, 60);
          if (!reduced) this.shake = Math.max(this.shake, 4);
          break;
      }
    }
  }
  private warm = 0;
  /** The first frame an effect type is drawn compiles its pipeline and uploads its textures; on slow machines that frame came out black. Everything the hero can draw is drawn once, nearly invisible, in the first frames of the run so the cost is paid up front. */
  private warmUp(wx: number, wy: number, tint: number) {
    const names = [
      'x_pillar',
      'x_shockwave',
      'x_swirl',
      'x_rays',
      'x_halo_burst',
      'x_shards',
      'odback_f00',
      'odhead_f00',
      'odfront_f00',
      'odback_f10',
      'odback_f20',
    ];
    for (const n of names) this.put(n, wx, wy - 40, 0.2, 0.01, 0, tint);
    this.ground.fillStyle(DEEP, 0.01).fillEllipse(wx, wy, 40, 20);
    this.ground
      .lineStyle(2, tint, 0.01)
      .strokeEllipse(wx, wy, 60, 30)
      .beginPath()
      .moveTo(wx - 10, wy)
      .lineTo(wx + 10, wy)
      .strokePath();
    this.glow.fillStyle(tint, 0.01).fillCircle(wx, wy, 6);
    this.glow
      .lineStyle(2, IVORY, 0.01)
      .strokeCircle(wx, wy, 12)
      .beginPath()
      .moveTo(wx, wy)
      .lineTo(wx + 8, wy - 8)
      .strokePath();
    this.crescent(this.glow, wx, wy, 8, 0.5, tint, 0.01);
  }
  update(s: GameState, dt: number, reduced: boolean, crowded: boolean, wx: number, wy: number) {
    this.t += dt;
    this.used = 0;
    this.ground.clear();
    this.glow.clear();
    for (const im of this.imgs) im.setVisible(false);
    this.zoom += (1 - this.zoom) * Math.min(1, dt * 4);
    if (!this.mine) {
      this.events(s, reduced);
    } else this.events(s, reduced);
    if (this.warm < 4) {
      this.warm++;
      this.warmUp(wx, wy, FORM_TINT[Math.min(2, s.player.form)]);
    }
    const f = Math.min(2, s.player.form),
      tint = FORM_TINT[f];
    const live = s.phase === 'running' || s.phase === 'victory';
    this.vfx.update(s, { dt, reduced, crowded, feetX: wx, feetY: wy, H: 154 * this.scale });
    // ---- bursts
    const keep: Burst[] = [];
    for (const b of this.bursts) {
      b.t += dt;
      const u = b.t / b.dur;
      if (u >= 1) continue;
      keep.push(b);
      const e = ease(u),
        fa = 1 - u;
      if (!reduced) {
        this.put('x_shockwave', b.x, b.y, ((b.r * 2.4) / 320) * (0.25 + 0.85 * e), 0.9 * fa, 0, tint);
        this.put('x_halo_burst', b.x, b.y - 40, ((b.r * 1.6) / 320) * (0.4 + 0.9 * e), 0.8 * fa, this.t * 0.8, tint);
      }
      this.ring(this.glow as never, b.x, b.y, b.r * (0.3 + 0.9 * e), IVORY, 0.8 * fa, 4);
    }
    this.bursts = keep;
    this.extras(s, dt, reduced, wx, wy, tint, f);
    if (!live && !this.bursts.length) this.glow.clear();
  }
  /** Overdrive spirit (Orvath coiled around her), the Verdict gather, and the whole transformation sequence. All read from sim state: nothing here decides an outcome. */
  private flightFx(s: GameState, dt: number, reduced: boolean, wx: number, wy: number, tint: number, H: number) {
    const p = s.player,
      on = p.flyT > 0 && p.hp > 0 && !s.cinema;
    this.flyK += ((on ? 1 : 0) - this.flyK) * Math.min(1, dt * 8);
    const k = this.flyK;
    if (k < 0.03) return;
    if (Number.isNaN(this.fvx)) {
      this.fpx = p.x;
      this.fpy = p.y;
      this.fvx = this.fvy = 0;
    }
    if (dt > 0) {
      const ddx = p.x - this.fpx,
        ddy = p.y - this.fpy;
      if (Math.hypot(ddx, ddy) > 90) {
        this.fvx = this.fvy = 0;
      } else {
        const q = Math.min(1, dt * 10);
        this.fvx += (ddx / dt - this.fvx) * q;
        this.fvy += (ddy / dt - this.fvy) * q;
      }
    }
    this.fpx = p.x;
    this.fpy = p.y;
    const sp = Math.hypot(this.fvx, this.fvy),
      ux = sp > 1 ? this.fvx / sp : 0,
      uy = sp > 1 ? this.fvy / sp : 0,
      t = this.t,
      cy = wy - H * 0.36,
      mv = Math.min(1, Math.max(0, (sp - 40) / 160)) * k;
    // a gravity field under her: two slow rings and orbiting crescents mark that the ground no longer holds her
    for (let r = 0; r < 2; r++) {
      const rr = (0.34 + 0.16 * r + 0.03 * Math.sin(t * 3 + r)) * H;
      this.ground.lineStyle(2.4, tint, (0.55 - 0.18 * r) * k).strokeEllipse(wx, wy + 4, rr * 2, rr * 0.8);
    }
    for (let i = 0; i < 4; i++) {
      const a = t * 2.4 + i * 1.5708,
        x = wx + Math.cos(a) * H * 0.4,
        y = wy + 4 + Math.sin(a) * H * 0.16;
      this.crescent(this.glow, x, y, 8, a + 1.57, tint, 0.9 * k);
    }
    if (reduced) return;
    if (mv < 0.05) return;
    // a slim ribbon trail streaming straight back from the direction she actually travels
    for (let i = 0; i < 3; i++) {
      const off = (i - 1) * 8,
        len = (46 + 56 * Math.min(1, sp / 320)) * (1 - Math.abs(i - 1) * 0.25),
        sx = wx - uy * off,
        sy = cy + ux * off;
      this.glow.lineStyle(i === 1 ? 2.4 : 1.4, i === 1 ? 0xffffff : tint, (i === 1 ? 0.45 : 0.28) * mv);
      this.glow.beginPath().moveTo(sx, sy);
      for (let q = 1; q <= 6; q++) {
        const u = q / 6,
          wv = Math.sin(t * 9 - q * 0.9 + i) * 2.5 * u;
        this.glow.lineTo(sx - ux * len * u - uy * wv, sy - uy * len * u + ux * wv);
      }
      this.glow.strokePath();
    }
  }
  private extras(s: GameState, dt: number, reduced: boolean, wx: number, wy: number, tint: number, f: number) {
    const p = s.player,
      S = this.scale / 0.5,
      H = 154 * this.scale,
      cy = wy - H * 0.5,
      on = p.odT > 0 && !s.cinema && p.hp > 0;
    this.odK += ((on ? 1 : 0) - this.odK) * Math.min(1, dt * (on ? 7 : 5));
    if (this.odK > 0.02 && !reduced) {
      // Orvath's spirit: one living serpent coiled round her (see orvathSpirit.ts)
      const k = this.odK * Math.min(1, p.odT / 0.7 + 0.2);
      this.spirit.update({
        dt,
        clock: this.t,
        x: wx,
        y: wy,
        sc: H / 96,
        form: Math.min(2, f) as 0 | 1 | 2,
        amount: k,
        vx: p.vx ?? 0,
        vy: p.vy ?? 0,
        aimX: s.player.aimX,
        fly: p.flyT > 0,
        reduced,
      });
      this.glow.fillStyle(tint, 0.1 * k).fillEllipse(wx, wy - 2, 90 * S, 26 * S);
    } else if (this.spirit.visible) this.spirit.hide();
    this.flightFx(s, dt, reduced, wx, wy, tint, H);
    const c = s.cinema;
    if (!c || p.hp <= 0) {
      this.xf.t = -1;
      this.xf.broke = false;
      this.xf.flashed = false;
      return;
    }
    const to = Math.min(2, Math.max(1, c.to || p.form)),
      tt = FORM_TINT[to],
      t = c.t,
      g = Math.min(1, t / Math.max(0.1, c.breakAt)),
      post = Math.max(0, t - c.commitAt),
      fade = Math.max(0, 1 - post / Math.max(0.5, c.dur - c.commitAt)),
      long = c.first ? 1 : 0.7;
    if (t < c.commitAt) {
      // gather: a pillar of light, crescents spiralling in, the lens tightening
      this.put('x_pillar', wx, wy + 6, (H * 1.9 * g) / 320, 0.85 * g, 0, tt, 9.6, 1);
      this.put('x_swirl', wx, cy, ((H * (1.9 - 1.0 * g) * 1.0) / 320) * long + 0.001, 0.8 * g, -t * 3.2, tt, 9.6);
      this.ground.lineStyle(3, tt, 0.5 * g).strokeEllipse(wx, wy + 2, H * (2.2 - 1.6 * g), H * (2.2 - 1.6 * g) * ELL);
    }
    if (t >= c.breakAt && !this.xf.broke) {
      this.xf.broke = true;
      this.hitstop = Math.max(this.hitstop, 90);
      if (!reduced) {
        this.shake = Math.max(this.shake, 5);
      }
    } // P03: no full-screen flash at the break; the reveal layer and the light accent stay local
    if (t >= c.breakAt) {
      // break and commit: rays, a shockwave on the ground, the broken halo opens, shards drift away
      const u = Math.min(1, (t - c.breakAt) / 0.7);
      this.put(
        'x_rays',
        wx,
        cy,
        ((H * (0.8 + 2.4 * u)) / 320) * long,
        0.7 * (1 - u) ** 0.8 * (t < c.commitAt + 0.4 ? 1 : fade),
        t * 0.6,
        tt,
        9.7,
      );
      this.put('x_shockwave', wx, wy, ((H * 3.4) / 320) * (0.15 + 0.85 * ease(u)), 0.9 * (1 - u) ** 1.2, 0, tt, 4.4);
      if (t >= c.commitAt - 0.05) {
        const v = Math.min(1, post / 1.1);
        this.put('x_halo_burst', wx, cy - H * 0.2, ((H * (0.7 + 1.6 * ease(v))) / 320) * long, 0.55 * fade, post * 0.7, tt, 9.7);
        this.put('x_shards', wx, cy, ((H * (1.0 + 1.2 * ease(v))) / 320) * long, 0.6 * fade, post * 0.15, tt, 9.6);
        this.put('x_shards', wx, cy, ((H * (1.0 + 1.2 * ease(v))) / 320) * long, 0.6 * fade, post * 0.15 + Math.PI, tt, 9.6);
        this.put('x_pillar', wx, wy + 6, (H * 1.9) / 320, 0.35 * fade * Math.max(0, 1 - post * 1.5), 0, tt, 9.4, 1);
      }
    }
    this.reveal(c, wx, wy, reduced);
    this.xf.t = t;
  }
  /** The shared transformation language of the other heroes (gathering motes, converging rays, an escalating pulse, the eruption column and the double shockwave, a camera push), in Astra's gold, silver and teal. Everything is centred on her feet and chest. */
  private reveal(c: NonNullable<GameState['cinema']>, wx: number, wy: number, reduced: boolean) {
    const to = Math.min(2, Math.max(1, c.to || 1)),
      PAL =
        to === 2
          ? { deep: 0x5a3a08, mid: 0xffc94a, hot: 0xfff0b0, core: 0xffffff }
          : { deep: 0x0c3640, mid: 0x7fe3e0, hot: 0xdffcff, core: 0xffffff },
      t = c.t,
      commit = Math.min(1, t / c.commitAt),
      calm = reduced,
      fx = wx,
      fy = wy;
    this.zoom = reduced
      ? 1
      : Math.max(
          this.zoom,
          1 +
            0.2 *
              Math.sin(Math.min(1, t / (c.dur * 0.8)) * Math.PI * 0.5) *
              (t < c.commitAt + 0.5 ? 1 : 1 - Math.min(1, (t - c.commitAt - 0.5) / 0.6)),
        );
    const n = calm ? 10 : 28;
    for (let i = 0; i < n; i++) {
      const ph = (t * 1.1 + i / n) % 1,
        a = (i / n) * Math.PI * 2 + t * 4 * (1 + commit),
        r = (1 - ph) * (100 - 34 * commit);
      this.glow
        .fillStyle(i % 2 ? PAL.hot : PAL.mid, 0.9 * ph)
        .fillCircle(fx + Math.cos(a) * r, fy - 36 + Math.sin(a) * r * 0.75, 2 + 2.4 * ph);
    }
    const pulse = 0.5 + 0.5 * Math.sin(t * (6 + 14 * commit));
    this.ground.fillStyle(PAL.deep, 0.22 + 0.28 * commit).fillEllipse(fx, fy + 4, 80 + 60 * commit, 30 + 20 * commit);
    this.glow.lineStyle(3, PAL.mid, 0.45 + 0.4 * pulse).strokeEllipse(fx, fy + 4, 70 + 46 * commit * pulse, 26 + 16 * commit * pulse);
    for (let i = 0; i < (calm ? 8 : 18); i++) {
      const an = (i / 18) * Math.PI * 2 + t * 0.8,
        r0 = (160 - 76 * commit) * (0.8 + 0.2 * hash(i)),
        r1 = r0 * 0.55;
      this.glow
        .lineStyle(1.8, i % 2 ? PAL.core : PAL.hot, (0.16 + 0.55 * commit) * (0.5 + 0.5 * pulse))
        .lineBetween(fx + Math.cos(an) * r0, fy - 36 + Math.sin(an) * r0 * 0.7, fx + Math.cos(an) * r1, fy - 36 + Math.sin(an) * r1 * 0.7);
    }
    if (t >= c.breakAt) {
      const b = (t - c.breakAt) / (c.dur - c.breakAt + 0.001),
        a = Math.max(0, 1 - b * 1.4);
      const a2 = Math.max(0, 1 - b * 2.6);
      if (a2 > 0) {
        this.glow.fillStyle(PAL.hot, 0.2 * a2).fillTriangle(fx - 40, fy + 4, fx + 40, fy + 4, fx, fy - 300);
        this.glow.fillStyle(PAL.core, 0.28 * a2).fillTriangle(fx - 16, fy + 4, fx + 16, fy + 4, fx, fy - 240);
      }
      for (let k = 0; k < 2; k++) {
        const rr = 190 * ease(b - k * 0.12);
        if (rr > 0) this.ground.lineStyle(Math.max(2, 10 * a), PAL.mid, 0.85 * a).strokeEllipse(fx, fy + 6, rr * 2, rr * 1.1);
      }
    }
  }
  destroy() {
    this.vfx.destroy();
    this.spirit.destroy();
    this.ground.destroy();
    this.glow.destroy();
    for (const im of this.imgs) im.destroy();
    this.imgs.length = 0;
  }
}
