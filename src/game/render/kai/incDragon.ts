import Phaser from 'phaser';
import { KX } from './kaiTex';
import { kaiStyle } from './kaiStyle';
import { Strand, chain, paint, SILVER, VEIL, type Layer, type Pt, type TailIn } from './incTails';

/** Stillfire incarnation, "dragon" look: Kai wears a spectral silver dragon. Painted wings (art/fx/target-c/dragon) open from his shoulder blades and flap,
 *  sweeping back at speed; a painted dragon-head hood with horns sits over his own head and turns with him (front, profile, back); one procedural tail
 *  with dorsal spikes and a spade tip curls from his lower back and streams behind him. Everything is created once and reused. */
export const DRAGON_NAMES = ['dragon-wing', 'dragon-hood-front', 'dragon-hood-side', 'dragon-hood-back', 'dragon-tail'] as const;
export const dragonKey = (n: string) => `kinc-${n}`,
  dragonUrl = (n: string) => `/art/fx/kai-inc/${n}.webp`;

const ST = kaiStyle(3),
  TN = 30;
/** the tail wears the painted scale band of the wings and hood when it is loaded, the generated energy texture otherwise */
const tailLayers = (painted: boolean): Layer[] => [
  { key: KX.tailGlow, w: 1.6, a: painted ? 0.2 : 0.32, blend: Phaser.BlendModes.ADD, root: ST.mid, tip: ST.accent },
  painted
    ? { key: dragonKey('dragon-tail'), w: 0.85, a: 0.95, blend: Phaser.BlendModes.NORMAL, root: 0xffffff, tip: 0xe4ebff }
    : { key: KX.tailBody, w: 1.0, a: 0.66, blend: Phaser.BlendModes.NORMAL, root: SILVER, tip: VEIL },
  { key: KX.tailGlow, w: 0.3, a: painted ? 0.18 : 0.32, blend: Phaser.BlendModes.ADD, root: ST.core, tip: ST.mid },
];
const clamp01 = (x: number) => Math.max(0, Math.min(1, x)),
  smooth = (x: number) => {
    const t = clamp01(x);
    return t * t * (3 - 2 * t);
  };
const backOut = (x: number) => {
  const t = clamp01(x) - 1;
  return 1 + t * t * (2.7 * t + 1.7);
};
interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  max: number;
  r: number;
}
// measured on the cut images (art/fx/target-c/dragon/cut.py): the wing root is its lower-left corner; span = image units per wing length.
// hoods: where his head centre sits (fraction of the image) and the image width as a fraction of his body height (the socket head radius is the face only)
const WING = { ox: 0.01, oy: 0.99, span: 560 };
const HOOD = { front: { ox: 0.5, oy: 0.7, w: 0.5 }, side: { ox: 0.46, oy: 0.68, w: 0.56 }, back: { ox: 0.5, oy: 0.74, w: 0.4 } } as const;

type Img = Phaser.GameObjects.Image;
export class IncDragon {
  private readonly tail: Strand;
  private readonly spk: Phaser.GameObjects.Graphics;
  private readonly wings: Img[];
  private readonly wingGlow: Img[];
  private readonly hood: Img;
  private readonly hoodGlow: Img;
  private flap = 0;
  private sweep = 0;
  private emit = 0;
  private wag = 1;
  private wagV = 0;
  private wagTo = 1;
  private wagT = 2;
  private prevAct = -1;
  private readonly fx: Phaser.GameObjects.Graphics;
  private readonly ok: boolean;
  private readonly layers: Layer[];
  private readonly sparks: Spark[] = Array.from({ length: 48 }, () => ({ x: 0, y: 0, vx: 0, vy: 0, t: 1, max: 1, r: 1 }));
  constructor(scene: Phaser.Scene) {
    this.fx = scene.add.graphics().setBlendMode(Phaser.BlendModes.ADD).setDepth(10.07).setVisible(false);
    this.layers = tailLayers(scene.textures.exists(dragonKey('dragon-tail')));
    this.tail = new Strand(scene, TN, this.layers);
    this.spk = scene.add.graphics().setBlendMode(Phaser.BlendModes.ADD).setVisible(false);
    this.ok = DRAGON_NAMES.filter(n => n !== 'dragon-tail').every(n => scene.textures.exists(dragonKey(n)));
    const img = (k: string, add: boolean) =>
      scene.add
        .image(0, 0, this.ok ? dragonKey(k) : '__WHITE')
        .setVisible(false)
        .setBlendMode(add ? Phaser.BlendModes.ADD : Phaser.BlendModes.NORMAL);
    this.wings = [img('dragon-wing', false), img('dragon-wing', false)];
    this.wingGlow = [img('dragon-wing', true), img('dragon-wing', true)];
    for (const w of [...this.wings, ...this.wingGlow]) w.setOrigin(WING.ox, WING.oy);
    this.hood = img('dragon-hood-front', false);
    this.hoodGlow = img('dragon-hood-front', true);
  }

  draw(o: TailIn) {
    const { sk, facing } = o,
      side = facing === 'east' ? -1 : facing === 'west' ? 1 : 0,
      H = sk.u / 0.115,
      sp = Math.hypot(o.vx, o.vy),
      comp = Math.min(1, sp / 380);
    const U = Math.atan2(sk.up.y, sk.up.x),
      px = -sk.up.y,
      py = sk.up.x,
      back = facing === 'north';
    const dB = back ? 10.05 : 9.85,
      red = o.reduced,
      g = o.grow,
      A = o.a;
    this.lastU = sk.u;
    const act = o.act ?? 9,
      entering = act < 1.3;
    if (entering || this.fx.visible) this.entry(o, act, o.mu ?? 1, H);
    if (g <= 0.02) {
      this.hideParts();
      return;
    }
    this.flap += o.dt * (red ? 1.2 : 2.2 + 1.8 * comp);
    this.sweep += (comp - this.sweep) * Math.min(1, o.dt * 4);
    // every ~3.3 s one big wingbeat (the hood flares with it); the entry ends on one great beat, the roar
    const roar = act > 0.7 && act < 1.25 ? Math.sin((Math.PI * (act - 0.7)) / 0.55) : 0,
      beat = red ? 0 : Math.max(Math.max(0, Math.sin(o.clock * 1.9)) ** 10, roar);
    const eW = backOut((act - 0.18) / 0.5),
      eWa = clamp01((act - 0.18) * 6),
      eH = smooth((act - 0.3) / 0.45); // staggered entry: tail, then wings, then hood
    const trail = sp > 40 ? Math.atan2(-o.vy, -o.vx) : 0,
      upR = U + Math.PI / 2; // upR: the image's own upright rotation for this body lean

    // ---- wings: m = 1 spreads to screen right, -1 is its mirror; open tilts it outward, the flap rocks and foreshortens it
    if (this.ok) {
      const fp = this.flap,
        fl = (red ? 0.05 : 0.15 + 0.2 * beat) * (Math.sin(fp) + 0.3 * Math.sin(2 * fp)),
        k0 = (H * 1.05 * g * (1 - 0.15 * this.sweep) * (1 - 0.3 * o.fold)) / WING.span;
      const put = (i: number, r: Pt, m: number, open: number, k: number, al: number, depth: number) => {
        let rot = upR + m * (open + fl) - m * 0.65 * (1 - eW); // unfurl: from folded upright and narrow to open
        if (side && sp > 40) {
          const want = trail - m * 0.9;
          rot += Math.atan2(Math.sin(want - rot), Math.cos(want - rot)) * 0.3 * this.sweep;
        }
        const sx = m * k * (0.12 + 0.88 * eW) * (1 - (red ? 0 : 0.1 + 0.2 * beat) * (0.5 + 0.5 * Math.sin(fp + 0.5))),
          sy = k * (0.55 + 0.45 * Math.min(1, eW)) * (1 - (red ? 0 : 0.06) * Math.sin(fp));
        this.wings[i]
          .setPosition(r.x, r.y)
          .setRotation(rot)
          .setScale(sx, sy)
          .setAlpha(0.88 * A * al * eWa)
          .setDepth(depth)
          .setVisible(true);
        const gw = this.wingGlow[i];
        if (red) gw.setVisible(false);
        else
          gw.setPosition(r.x, r.y)
            .setRotation(rot)
            .setScale(sx, sy)
            .setAlpha((0.14 + 0.1 * Math.sin(o.clock * 3 + i) + 0.3 * beat + 0.6 * eWa * (1 - Math.min(1, eW))) * A * al)
            .setDepth(depth + 0.001)
            .setVisible(true);
      };
      // roots sit on the shoulder blades: a fifth of the way down the torso from the shoulders, behind the back in profile
      const tor = { x: (sk.pelvis.x - sk.neck.x) * 0.22, y: (sk.pelvis.y - sk.neck.y) * 0.22 },
        low = (p: Pt, v: number): Pt => ({ x: p.x + tor.x + px * v * sk.u, y: p.y + tor.y + py * v * sk.u });
      if (side) {
        const mid = { x: (sk.sl.x + sk.sr.x) / 2, y: (sk.sl.y + sk.sr.y) / 2 };
        put(0, low(mid, side * 0.35), side, -0.25, k0 * 0.8, 0.6, dB - 0.04); // far wing: steeper, smaller, fainter
        put(1, low(mid, side * 0.7), side, 0.05, k0, 1, dB - 0.03);
      } else if (back) {
        // from behind they lie over his back: lower, further out and opened sideways so they clear his head
        const tb = { x: tor.x * 1.6, y: tor.y * 1.6 };
        for (const [i, sg] of [
          [0, -1],
          [1, 1],
        ] as const) {
          const q = sg < 0 ? sk.sl : sk.sr;
          put(i, { x: q.x + tb.x + px * sg * 0.45 * sk.u, y: q.y + tb.y + py * sg * 0.45 * sk.u }, sg, 0.28, k0, 1, dB - 0.03);
        }
      } else
        for (const [i, sg] of [
          [0, -1],
          [1, 1],
        ] as const)
          put(i, low(sg < 0 ? sk.sl : sk.sr, -sg * 0.35), sg, -0.12, k0, 1, dB - 0.03);
    }

    // ---- tail: one S-curling tail from the lower back with dorsal spikes and a spade tip; it streams behind him at speed
    // the tail wanders at random like a living tail: from the front or back it drifts to a new random lean to either side every few seconds (it only passes through hanging straight) on a soft, barely
    // overshooting spring; in profile it stays behind him and only rises and dips a little
    this.wagT -= o.dt;
    if (this.wagT <= 0) {
      this.wagTo = (Math.random() < 0.5 ? -1 : 1) * (0.7 + 0.3 * Math.random());
      this.wagT = 2.5 + Math.random() * 3.5;
    }
    const wantWag = side ? side : this.wagTo;
    this.wagV += ((wantWag - this.wag) * 4 - this.wagV * 3.6) * o.dt;
    this.wag += this.wagV * o.dt;
    const dir = side ? side : this.wag,
      lift = side ? 0.15 * Math.sin(o.clock * 0.7) : 0;
    let base = U + Math.PI - dir * 0.95 - (side ? side * lift : 0),
      curl = -dir * 2.1;
    if (sp > 40) {
      base += Math.atan2(Math.sin(trail - base), Math.cos(trail - base)) * comp * 0.85;
      curl *= 1 - 0.7 * comp;
    }
    const L = H * 1.55 * g * (1 - 0.4 * o.fold) * (1 + 0.04 * Math.sin(o.clock * 0.8)),
      seg = L / (TN - 1);
    chain(
      this.tail,
      o.root,
      base,
      curl,
      seg,
      (_j, t) =>
        ((0.22 + 0.3 * t) * Math.sin(o.clock * 1.6 - t * 4.6) + 0.1 * Math.sin(o.clock * 0.6)) *
        (red ? 0.5 : 1) *
        (1 + 1.4 * (1 - clamp01(act / 0.9))),
      o,
      0,
    ); // it whips out as it forms
    const tw = (t: number) =>
      sk.u *
      (t < 0.8
        ? 2.5 * (1 - t / 0.8) ** 0.8 + 0.55
        : t < 0.97
          ? 0.55 + 1.7 * Math.sin((Math.PI * (t - 0.8)) / 0.2) ** 0.8 * (t > 0.9 ? (0.97 - t) / 0.07 : 1)
          : 0.2);
    paint(this.tail, o, dB, tw, 0, this.layers);
    const P = this.tail.cur;
    this.spk
      .clear()
      .setVisible(true)
      .setDepth(dB + 0.004);
    for (let j = 3; j < TN - 7; j += 2) {
      // dorsal spikes on the outer side of the curl, leaning toward the tip
      const ds = dir >= 0 ? 1 : -1,
        t = j / (TN - 1),
        a = P[j - 1],
        b = P[j + 1],
        dx = b.x - a.x,
        dy = b.y - a.y,
        d = Math.hypot(dx, dy) || 1,
        tx = dx / d,
        ty = dy / d,
        nx = ty * ds,
        ny = -tx * ds;
      const hw = tw(t) * 0.5,
        h = sk.u * (1.05 - 0.75 * t) * g * Math.min(1, 0.35 + Math.abs(dir) * 1.6),
        c = P[j],
        bx = c.x + nx * hw * 0.8,
        by = c.y + ny * hw * 0.8;
      this.spk
        .fillStyle(0xd4e0ff, 0.6 * A)
        .fillTriangle(
          bx - tx * seg * 0.55,
          by - ty * seg * 0.55,
          bx + tx * seg * 0.5,
          by + ty * seg * 0.5,
          bx + nx * h + tx * h * 0.55,
          by + ny * h + ty * h * 0.55,
        );
    }

    // ---- hood over his own head; it grows in from the crown and turns with him
    if (this.ok) {
      const v = side ? HOOD.side : back ? HOOD.back : HOOD.front,
        key = dragonKey(side ? 'dragon-hood-side' : back ? 'dragon-hood-back' : 'dragon-hood-front');
      if (this.hood.texture.key !== key) {
        this.hood.setTexture(key);
        this.hoodGlow.setTexture(key);
      }
      const hg = Math.min(1, g * 1.3) * eH,
        k = (H * v.w * (1.35 - 0.35 * eH) * (1 + (red ? 0 : 0.025 * Math.sin(o.clock * 2.2) + 0.05 * beat))) / this.hood.width,
        m = side > 0 ? -1 : 1; // the profile art faces right: west mirrors it
      for (const h of [this.hood, this.hoodGlow])
        h.setOrigin(v.ox, v.oy)
          .setPosition(sk.head.x, sk.head.y)
          .setRotation(upR)
          .setScale(m * k, k);
      this.hood
        .setAlpha(0.92 * A * hg)
        .setDepth(10.06)
        .setVisible(true);
      if (red) this.hoodGlow.setVisible(false);
      else
        this.hoodGlow
          .setAlpha((0.14 + 0.08 * Math.sin(o.clock * 2.6) + 0.35 * beat + 1.2 * (1 - eH)) * A * Math.min(1, hg * 2.5))
          .setDepth(10.061)
          .setVisible(true);
    }

    // ---- sparks: silver motes shed from the wings and the tail drift up and fade (none with Reduced Effects)
    this.emit += red ? 0 : o.dt * (14 + 14 * comp + 36 * beat);
    while (this.emit >= 1) {
      this.emit -= 1;
      const s = this.sparks.find(q => q.t >= q.max);
      if (!s) {
        this.emit = 0;
        break;
      }
      const w = this.wings[Math.random() < 0.5 ? 0 : 1];
      if (this.ok && w.visible && Math.random() < 0.55) {
        // a point on the wing: image space from its root, through the wing's own transform
        const lx = (0.25 + 0.75 * Math.random()) * w.width * w.scaleX,
          ly = -(0.45 + 0.55 * Math.random()) * w.height * w.scaleY,
          c = Math.cos(w.rotation),
          sn = Math.sin(w.rotation);
        s.x = w.x + lx * c - ly * sn;
        s.y = w.y + lx * sn + ly * c;
      } else {
        const q = P[2 + Math.floor(Math.random() * (TN - 4))];
        s.x = q.x + (Math.random() - 0.5) * sk.u * 1.5;
        s.y = q.y + (Math.random() - 0.5) * sk.u * 1.5;
      }
      s.vx = o.vx * 0.25 + (Math.random() - 0.5) * 30;
      s.vy = o.vy * 0.25 - 18 - Math.random() * 30;
      s.t = 0;
      s.max = 0.5 + Math.random() * 0.7;
      s.r = sk.u * (0.07 + Math.random() * 0.12);
    }
    for (const s of this.sparks) {
      if (s.t >= s.max) continue;
      s.t += o.dt;
      s.x += s.vx * o.dt;
      s.y += s.vy * o.dt;
      const u = s.t / s.max,
        a = A * Math.sin(Math.PI * Math.min(1, u)) * 0.9;
      if (a > 0.01) this.spk.fillStyle(u < 0.4 ? 0xffffff : 0xcfe0ff, a).fillCircle(s.x, s.y, s.r * (1 - 0.4 * u));
    }
  }

  /** the transformation: silver streaks spiral into his chest while the companion merges, a flash and two shockwaves at activation with a burst of sparks,
   *  and a shower of sparks with the closing roar. Reduced Effects keeps only a soft flash. */
  private entry(o: TailIn, act: number, mu: number, H: number) {
    const sk = o.sk,
      red = o.reduced,
      u = sk.u,
      g = this.fx.clear(),
      c = { x: sk.neck.x * 0.65 + sk.pelvis.x * 0.35, y: sk.neck.y * 0.65 + sk.pelvis.y * 0.35 };
    let any = false;
    if (act < 0) {
      any = true;
      const e = smooth(mu);
      if (!red)
        for (let i = 0; i < 12; i++) {
          const a0 = o.clock * 2.6 + (i * Math.PI) / 6,
            r0 = H * (1.25 - 0.95 * e) * (0.85 + 0.15 * Math.sin(i * 1.7)),
            r1 = r0 * 0.55;
          g.lineStyle(Math.max(1, u * 0.22), 0xe2ebff, 0.55 * e).lineBetween(
            c.x + Math.cos(a0) * r0,
            c.y + Math.sin(a0) * r0 * 0.8,
            c.x + Math.cos(a0 + 0.55) * r1,
            c.y + Math.sin(a0 + 0.55) * r1 * 0.8,
          );
        }
      g.fillStyle(0x9fb8ff, 0.3 * e).fillCircle(c.x, c.y, u * (0.6 + 1.8 * e));
      g.fillStyle(0xffffff, 0.6 * e).fillCircle(c.x, c.y, u * (0.3 + 0.5 * e));
    } else if (act < 1.0) {
      any = true;
      const fl = act < 0.14 ? 1 : Math.max(0, 1 - (act - 0.14) / 0.35);
      if (fl > 0) {
        g.fillStyle(0x9fb8ff, 0.4 * fl).fillCircle(c.x, c.y, u * (2 + 4 * act));
        g.fillStyle(0xffffff, 0.8 * fl).fillCircle(c.x, c.y, u * (0.8 + 2 * act));
      }
      if (!red)
        for (const [d, w] of [
          [0.1, 1],
          [0.22, 0.6],
        ] as const) {
          const e = (act - d) / 0.6;
          if (e <= 0 || e >= 1) continue;
          const r = H * (0.15 + 1.7 * (1 - (1 - e) ** 3));
          g.lineStyle(Math.max(1, u * (0.15 + 0.9 * (1 - e)) * w), 0xe6eeff, 0.85 * (1 - e) * w).strokeEllipse(
            c.x,
            c.y + u * 2,
            r * 2,
            r * 1.2,
          );
        }
    }
    if (!red && act >= 0.12 && this.prevAct < 0.12) this.burst(c, 34, H * 2.6);
    if (!red && act >= 0.8 && this.prevAct < 0.8) this.burst({ x: c.x, y: c.y - H * 0.35 }, 26, H * 1.8);
    this.prevAct = act;
    this.fx.setVisible(any);
  }
  private burst(c: Pt, n: number, v: number) {
    for (let k = 0; k < n; k++) {
      const s = this.sparks.find(q => q.t >= q.max);
      if (!s) return;
      const a = Math.random() * Math.PI * 2,
        sp = v * (0.35 + 0.65 * Math.random());
      s.x = c.x;
      s.y = c.y;
      s.vx = Math.cos(a) * sp;
      s.vy = Math.sin(a) * sp * 0.75 - v * 0.15;
      s.t = 0;
      s.max = 0.45 + Math.random() * 0.5;
      s.r = this.lastU * (0.1 + Math.random() * 0.14);
    }
  }
  private lastU = 9;

  private hideParts() {
    this.tail.hide();
    if (this.spk.visible) this.spk.clear().setVisible(false);
    for (const im of [...this.wings, ...this.wingGlow, this.hood, this.hoodGlow]) if (im.visible) im.setVisible(false);
  }
  hide() {
    this.prevAct = -1;
    if (this.fx.visible) this.fx.clear().setVisible(false);
    for (const s of this.sparks) s.t = s.max;
    this.tail.hide();
    if (this.spk.visible) this.spk.clear().setVisible(false);
    for (const im of [...this.wings, ...this.wingGlow, this.hood, this.hoodGlow]) if (im.visible) im.setVisible(false);
  }
  destroy() {
    this.tail.destroy();
    this.spk.destroy();
    this.fx.destroy();
    for (const im of [...this.wings, ...this.wingGlow, this.hood, this.hoodGlow]) im.destroy();
  }
}
