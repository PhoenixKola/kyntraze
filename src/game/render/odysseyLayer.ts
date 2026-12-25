/** B55: draws the Odyssey's world objects (relay beacons, seal shrines, the escort beacon, the guardian gate, the side-encounter shrine, the resonance fragment and the exit portal) from the authoritative `state.odyssey` block. Pure read: it never mutates the sim and pools its game objects per anchor id. */
import { UI_FONT } from '../../ui/fonts';
import Phaser from 'phaser';
import type { GameState } from '../../sim/GameState';
import { odyTex, type OdyLandmark } from '../../odyssey/assets';

interface Vis {
  img?: Phaser.GameObjects.Image;
  ring?: Phaser.GameObjects.Graphics;
  label?: Phaser.GameObjects.Text;
  glow?: Phaser.GameObjects.Image;
  alive: boolean;
}
const DEPTH = 5.3;
const txt = (scene: Phaser.Scene) =>
  scene.add
    .text(0, 0, '', {
      fontFamily: UI_FONT,
      fontSize: '15px',
      fontStyle: '800',
      color: '#fff4c8',
      stroke: '#05060c',
      strokeThickness: 4,
      align: 'center',
    })
    .setOrigin(0.5)
    .setDepth(14);
const SIDE_TINT: Record<string, number> = { cache: 0xffd86a, bargain: 0xc58bff, hunt: 0xff7a6a };

export class OdysseyLayer {
  private readonly vis = new Map<string, Vis>();
  private readonly g: Phaser.GameObjects.Graphics;
  private clock = 0;
  private ix = -1;
  private readonly pointer: Phaser.GameObjects.Graphics;
  constructor(private readonly scene: Phaser.Scene) {
    this.g = scene.add.graphics().setDepth(5.2);
    this.pointer = scene.add.graphics().setDepth(40).setScrollFactor(0);
  }
  private has(n: OdyLandmark) {
    return this.scene.textures.exists(odyTex.landmark(n));
  }
  private get(id: string, make: () => Vis): Vis {
    let v = this.vis.get(id);
    if (!v) {
      v = make();
      this.vis.set(id, v);
    }
    v.alive = true;
    return v;
  }
  private image(n: OdyLandmark, ox: number, oy: number, depth = DEPTH, scale = 0.62): Vis {
    const v: Vis = { alive: true };
    if (this.has(n)) v.img = this.scene.add.image(0, 0, odyTex.landmark(n)).setOrigin(ox, oy).setDepth(depth).setScale(scale);
    v.ring = this.scene.add.graphics().setDepth(depth - 0.01);
    v.label = txt(this.scene).setVisible(false);
    return v;
  }
  private place(v: Vis, x: number, y: number, tint = 0xffffff, alpha = 1) {
    if (v.img) {
      v.img
        .setPosition(x, y)
        .setTint(tint)
        .setAlpha(alpha)
        .setDepth(DEPTH + y * 1e-5);
    }
  }
  private ringAt(v: Vis, x: number, y: number, p: number, color: number, r = 86) {
    const g = v.ring!;
    g.clear();
    g.lineStyle(5, 0x000000, 0.35);
    g.strokeCircle(x, y, r);
    g.lineStyle(4, color, 0.35 + 0.4 * p);
    g.strokeCircle(x, y, r);
    if (p > 0) {
      g.lineStyle(7, color, 0.95);
      g.beginPath();
      g.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p, false);
      g.strokePath();
    }
  }
  update(s: GameState, dt: number, reduced: boolean) {
    const od = s.odyssey;
    this.clock += dt;
    this.pointer.clear();
    if (!od) {
      this.sweep();
      return;
    }
    if (od.ix !== this.ix) {
      this.ix = od.ix;
      this.clear();
    }
    for (const v of this.vis.values()) v.alive = false;
    this.g.clear();
    const o = od.obj,
      pulse = 0.5 + 0.5 * Math.sin(this.clock * 3);
    if (od.stage === 'combat' || od.stage === 'clear_pending') {
      if (o.family === 'relay')
        o.anchors.forEach((a, i) => {
          const v = this.get(`r${od.ix}:${a.id}`, () => this.image('relay_off', 0.5, 0.9)),
            on = a.done;
          v.img?.setTexture(odyTex.landmark(on ? 'relay_on' : 'relay_off'));
          this.place(v, a.x, a.y + 30, 0xffffff, o.phase === 'explore' && i > o.active ? 0.55 : 1);
          if (o.phase === 'explore' && i === o.active) {
            this.ringAt(v, a.x, a.y + 30, a.p, o.interrupted ? 0xff9a6a : 0x7ff0ff);
            v.label
              ?.setVisible(true)
              .setText(a.p > 0 ? `${Math.round(a.p * 100)}%` : 'ATTUNE')
              .setPosition(a.x, a.y - 150);
          } else v.label?.setVisible(false);
          if (!reduced && on) {
            this.g.fillStyle(0x7ff0ff, 0.07 + 0.05 * pulse);
            this.g.fillCircle(a.x, a.y + 30, 120);
          }
        });
      else if (o.family === 'seal')
        o.anchors.forEach((a, i) => {
          const v = this.get(`s${od.ix}:${a.id}`, () => this.image('shrine', 0.5, 0.9, DEPTH, 0.6)),
            nextIx = o.order[o.next];
          this.place(v, a.x, a.y + 24, a.done ? 0xfff1a8 : 0xffffff);
          const seqNo = o.order.indexOf(i) + 1;
          this.ringAt(
            v,
            a.x,
            a.y + 24,
            a.done ? 1 : 0,
            a.done ? 0xffe27a : i === nextIx && o.phase === 'explore' ? 0xfff4c8 : 0x8aa0b8,
            70,
          );
          v.label
            ?.setVisible(o.phase === 'explore')
            .setText(`${seqNo}`)
            .setPosition(a.x, a.y - 130)
            .setColor(a.done ? '#ffe27a' : i === nextIx ? '#ffffff' : '#9fb0c4');
          if (!reduced && i === nextIx && o.phase === 'explore') {
            this.g.lineStyle(3, 0xfff4c8, 0.35 + 0.35 * pulse);
            this.g.strokeCircle(a.x, a.y + 24, 92 + 8 * pulse);
          }
        });
      else if (o.family === 'escort' && o.beacon) {
        const b = o.beacon,
          v = this.get(`e${od.ix}`, () => this.image('escort', 0.5, 0.7, 8, 0.5));
        this.place(v, b.x, b.y - 18 + Math.sin(this.clock * 2.4) * 5, b.wait ? 0xc8c8d8 : 0xffffff);
        v.img?.setDepth(8);
        this.ringAt(v, b.x, b.y + 6, 0, b.wait ? 0xff9a6a : 0x7ff0ff, 200);
        this.g.lineStyle(2, 0xffd98a, 0.3);
        this.g.beginPath();
        o.route.forEach((p, k) => (k ? this.g.lineTo(p.x, p.y) : this.g.moveTo(p.x, p.y)));
        this.g.strokePath();
        o.route.forEach((p, k) => {
          this.g.fillStyle(k < b.idx ? 0xffd98a : 0x6b7a92, 0.65);
          this.g.fillCircle(p.x, p.y, k === o.route.length - 1 ? 14 : 8);
        });
        v.label
          ?.setVisible(b.wait && o.phase === 'explore')
          .setText('STAY CLOSE')
          .setPosition(b.x, b.y - 100);
      }
      if (o.phase === 'gate' && o.gate) {
        const gt = o.gate,
          v = this.get(`g${od.ix}`, () => this.image('exit', 0.5, 0.92, DEPTH, 0.72));
        this.place(v, gt.x, gt.y + 40, od.node.kind === 'finale' ? 0xfff0b8 : 0xff9a8a);
        this.ringAt(v, gt.x, gt.y + 30, gt.p, 0xffd98a, 96);
        v.label
          ?.setVisible(true)
          .setText(od.node.kind === 'finale' ? 'CALL THE SOVEREIGN' : 'GUARDIAN GATE')
          .setPosition(gt.x, gt.y - 170);
      }
      const sd = od.side;
      if (sd && sd.st !== 'done') {
        const v = this.get(`d${od.ix}`, () => this.image('shrine', 0.5, 0.9, DEPTH, 0.5));
        this.place(v, sd.x, sd.y + 20, SIDE_TINT[sd.id] ?? 0xffffff, sd.st === 'live' ? 0.5 : 1);
        v.label
          ?.setVisible(sd.st === 'idle')
          .setText(sd.id === 'cache' ? 'CACHE' : sd.id === 'bargain' ? 'PACT' : 'HUNT')
          .setPosition(sd.x, sd.y - 110)
          .setColor('#ffe8c0');
        if (sd.st === 'idle') this.ringAt(v, sd.x, sd.y + 20, 0, SIDE_TINT[sd.id] ?? 0xffffff, 60);
        else v.ring?.clear();
      }
      const f = od.fragment;
      if (f && !f.got) {
        const v = this.get(`f${od.ix}`, () => this.image('fragment', 0.5, 0.6, 8, 0.5));
        this.place(v, f.x, f.y - 24 + Math.sin(this.clock * 2) * 8);
        v.img?.setDepth(8);
        this.ringAt(v, f.x, f.y + 6, f.p, 0xcfa8ff, 70);
        if (!reduced) {
          this.g.fillStyle(0xcfa8ff, 0.08 + 0.05 * pulse);
          this.g.fillCircle(f.x, f.y, 90);
        }
      }
    }
    const x = od.exit;
    if (x && (od.stage === 'clear_pending' || od.stage === 'exit_open' || od.stage === 'exit_prompt')) {
      const open = x.open,
        v = this.get(`x${od.ix}`, () => this.image('exit', 0.5, 0.92, DEPTH, 0.78)),
        pt = this.scene.textures.exists(odyTex.portal);
      this.place(v, x.x, x.y + 46, 0xffffff, open ? 1 : 0.4);
      v.ring?.clear();
      if (open && pt) {
        const gl =
          v.glow ??
          (v.glow = this.scene.add
            .image(0, 0, odyTex.portal)
            .setBlendMode(Phaser.BlendModes.ADD)
            .setDepth(DEPTH - 0.02)
            .setScale(0.55));
        gl.setPosition(x.x, x.y + 40)
          .setAlpha(reduced ? 0.7 : 0.55 + 0.25 * pulse)
          .setRotation(reduced ? 0 : this.clock * 0.6)
          .setVisible(true);
      }
      v.label
        ?.setVisible(open)
        .setText('STEP IN TO LEAVE')
        .setPosition(x.x, x.y - 180);
    }
    this.sweep();
    this.arrow(s);
  }
  /** a screen-edge pointer to the objective's target when it is off-screen */
  private arrow(s: GameState) {
    const od = s.odyssey!;
    if (od.stage !== 'combat' && od.stage !== 'exit_open') return;
    const cam = this.scene.cameras.main,
      tgt =
        od.stage === 'exit_open' && od.exit
          ? od.exit
          : od.obj.phase === 'gate'
            ? od.obj.gate
            : od.obj.phase === 'explore'
              ? od.obj.family === 'relay'
                ? od.obj.anchors[od.obj.active]
                : od.obj.family === 'seal'
                  ? od.obj.anchors[od.obj.order[od.obj.next]]
                  : od.obj.family === 'escort'
                    ? od.obj.beacon
                    : null
              : null;
    if (!tgt) return;
    const z = cam.zoom,
      cx = cam.worldView.centerX,
      cy = cam.worldView.centerY,
      dx = tgt.x - cx,
      dy = tgt.y - cy,
      hw = cam.width / 2 / z - 70,
      hh = cam.height / 2 / z - 70;
    if (Math.abs(dx) < hw + 20 && Math.abs(dy) < hh + 20) return;
    const k = Math.min(hw / Math.max(1, Math.abs(dx)), hh / Math.max(1, Math.abs(dy))),
      sx = cam.width / 2 + dx * k,
      sy = cam.height / 2 + dy * k,
      a = Math.atan2(dy, dx),
      r = 18 / z; // scroll-factor-0 objects are still scaled by the camera zoom around its centre
    this.pointer.fillStyle(0x05060c, 0.7);
    this.pointer.fillCircle(sx, sy, r + 5);
    this.pointer.fillStyle(0xffd98a, 0.95);
    this.pointer.fillTriangle(
      sx + Math.cos(a) * r,
      sy + Math.sin(a) * r,
      sx + Math.cos(a + 2.5) * r,
      sy + Math.sin(a + 2.5) * r,
      sx + Math.cos(a - 2.5) * r,
      sy + Math.sin(a - 2.5) * r,
    );
  }
  private sweep() {
    for (const [k, v] of this.vis)
      if (!v.alive) {
        this.kill(v);
        this.vis.delete(k);
      }
  }
  private kill(v: Vis) {
    v.img?.destroy();
    v.ring?.destroy();
    v.label?.destroy();
    v.glow?.destroy();
  }
  private clear() {
    for (const v of this.vis.values()) this.kill(v);
    this.vis.clear();
  }
  destroy() {
    this.clear();
    this.g.destroy();
    this.pointer.destroy();
  }
}
