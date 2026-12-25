/** The walkable map: a painted area, its keepers, finds and fights as standing sprites, the party leader with one companion, and a follow camera. All rules live in campaign/areas.ts; this only moves and draws. */
import { TITLE_FONT, UI_FONT } from '../../ui/fonts';
import Phaser from 'phaser';
import { ASSET_BASE } from '../../app/assetBase';
import { AREAS, MAP_H, MAP_W, REACH, depthScale, move, route, settlePoint, type Point } from '../campaign/areas';
import { txCue } from '../presentation/audio';
import type { Thing, WorldController } from './WorldController';

const DIRS = ['south', 'west', 'north', 'east'] as const;
type Dir = (typeof DIRS)[number];
interface Clip {
  sheet: string;
  frames: number;
  fps: number;
  frame_width?: number;
  frame_height?: number;
  origin_px?: [number, number];
}
interface Manifest {
  frame_width: number;
  frame_height: number;
  origin_normalized: [number, number];
  animations: Record<'Idle' | 'Run', Clip>;
}
const SPEED = 250,
  ZOOM = 1.28,
  HERO_SCALE = 0.5,
  TRAIL_GAP = 62;

class Walker {
  readonly sprite: Phaser.GameObjects.Sprite;
  readonly shadow: Phaser.GameObjects.Ellipse;
  dir: Dir = 'north';
  private key = '';
  constructor(
    private readonly scene: WorldScene,
    readonly hero: string,
    x: number,
    y: number,
  ) {
    this.shadow = scene.add.ellipse(x, y, 40, 14, 0x000000, 0.38);
    this.sprite = scene.add.sprite(x, y, `w-${hero}-${this.dir}-Idle`);
    this.place(x, y, 0, 0);
  }
  place(x: number, y: number, dx: number, dy: number) {
    const moving = Math.hypot(dx, dy) > 0.15;
    if (moving) this.dir = Math.abs(dx) > Math.abs(dy) * 0.8 ? (dx > 0 ? 'east' : 'west') : dy > 0 ? 'south' : 'north';
    const key = `w-${this.hero}-${this.dir}-${moving ? 'Run' : 'Idle'}`,
      m = this.scene.manifest(this.hero, this.dir),
      s = depthScale(y);
    if (key !== this.key) {
      this.key = key;
      this.sprite.play(key, true);
    }
    const clip = m.animations[moving ? 'Run' : 'Idle'],
      o =
        clip.origin_px && clip.frame_width && clip.frame_height
          ? [clip.origin_px[0] / clip.frame_width, clip.origin_px[1] / clip.frame_height]
          : m.origin_normalized;
    this.sprite
      .setOrigin(o[0], o[1])
      .setPosition(x, y)
      .setScale(HERO_SCALE * s)
      .setDepth(y);
    this.shadow
      .setPosition(x, y)
      .setScale(s)
      .setDepth(y - 1);
  }
}

export class WorldScene extends Phaser.Scene {
  private lead!: Walker;
  private mate: Walker | null = null;
  private trail: Point[] = [];
  private at: Point = [0, 0];
  private things = new Map<string, { thing: Thing; parts: Phaser.GameObjects.GameObject[] }>();
  private seen = -1;
  private path: Point[] = [];
  private goUse: string | null = null;
  private still = 0;
  private moved = false;
  private arrow!: Phaser.GameObjects.Triangle;
  private padDown = false;
  private step = 0;
  private focus!: Phaser.GameObjects.Image;
  private focusOn: string | null = null;
  private dustTint = 0xd8c8b0;
  constructor(private readonly ctl: WorldController) {
    super('tx-world');
  }
  private get area() {
    return AREAS[this.ctl.view.area];
  }
  manifest(hero: string, dir: Dir): Manifest {
    return this.cache.json.get(`wm-${hero}-${dir}`) as Manifest;
  }
  preload() {
    const a = this.area,
      art = `${ASSET_BASE}art/tactics/`;
    this.load.image(`map-${a.map}`, `${art}maps/${this.ctl.view.area}.webp`);
    for (const hero of [this.ctl.view.leader, this.ctl.view.follower].filter((h): h is string => !!h))
      for (const dir of DIRS) {
        const key = `wm-${hero}-${dir}`;
        this.load.json(key, `${ASSET_BASE}art/${hero}/${dir}/manifest.json`);
        this.load.once(`filecomplete-json-${key}`, () => {
          const m = this.manifest(hero, dir);
          for (const c of ['Idle', 'Run'] as const)
            this.load.spritesheet(`w-${hero}-${dir}-${c}`, `${ASSET_BASE}art/${hero}/${dir}/${m.animations[c].sheet}`, {
              frameWidth: m.animations[c].frame_width ?? m.frame_width,
              frameHeight: m.animations[c].frame_height ?? m.frame_height,
            });
        });
      }
    for (const t of this.ctl.view.things) this.want(t);
    for (const p of ['props/savecrystal.png', 'props/portal.png', 'props/crystals.png']) this.load.image(p, `${art}${p}`);
  }
  /** queues a thing's art: a foe is a strip of frames, everything else one picture */
  private want(t: Thing) {
    if (!t.art || this.textures.exists(t.art)) return;
    const url = `${ASSET_BASE}art/tactics/${t.art}`;
    if (t.frame) this.load.spritesheet(t.art, url, { frameWidth: t.frame.fw, frameHeight: t.frame.fh });
    else this.load.image(t.art, url);
  }
  create() {
    const a = this.area;
    this.add.image(0, 0, `map-${a.map}`).setOrigin(0).setDisplaySize(MAP_W, MAP_H).setDepth(-10).setTint(0xcfd4da);
    for (const hero of [this.ctl.view.leader, this.ctl.view.follower].filter((h): h is string => !!h))
      for (const dir of DIRS)
        for (const c of ['Idle', 'Run'] as const) {
          const key = `w-${hero}-${dir}-${c}`;
          this.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
          if (!this.anims.exists(key))
            this.anims.create({
              key,
              frames: this.anims.generateFrameNumbers(key, { start: 0, end: this.manifest(hero, dir).animations[c].frames - 1 }),
              frameRate: this.manifest(hero, dir).animations[c].fps,
              repeat: -1,
            });
        }
    this.at = settlePoint(a, this.ctl.pos[0], this.ctl.pos[1]);
    this.ctl.pos = this.at;
    this.lead = new Walker(this, this.ctl.view.leader, this.at[0], this.at[1]);
    this.mate = this.ctl.view.follower ? new Walker(this, this.ctl.view.follower, this.at[0] - 30, this.at[1] + 8) : null;
    this.trail = [this.at];
    this.glowTexture();
    const cam = this.cameras.main;
    const fit = () => cam.setZoom(Math.max((ZOOM * this.scale.height) / 720, this.scale.width / MAP_W, this.scale.height / MAP_H));
    fit();
    this.scale.on(Phaser.Scale.Events.RESIZE, fit);
    cam.setBounds(0, 0, MAP_W, MAP_H).startFollow(this.lead.sprite, false, 0.12, 0.12, 0, 30);
    cam.centerOn(this.at[0], this.at[1]);
    if (!this.ctl.reduced) {
      cam.fadeIn(420, 4, 8, 12);
      this.motes(a.tint);
    }
    if (this.renderer.type === Phaser.WEBGL) cam.filters.external.addVignette(0.5, 0.52, 0.78, 0.32);
    {
      const t = Phaser.Display.Color.HexStringToColor(a.tint),
        mix = (v: number, base: number) => Math.round(v * 0.3 + base * 0.7);
      this.dustTint = (mix(t.red, 0xd8) << 16) | (mix(t.green, 0xc8) << 8) | mix(t.blue, 0xb0);
    }
    this.focus = this.add.image(0, 0, 'w-glow').setBlendMode(Phaser.BlendModes.ADD).setTint(0xfff1c4).setAlpha(0).setVisible(false);
    if (!this.ctl.reduced)
      this.tweens.add({ targets: this.focus, alpha: { from: 0.42, to: 0.18 }, duration: 760, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    this.arrow = this.add.triangle(0, 0, 0, 0, 26, 0, 13, 20, 0xffd36b).setStrokeStyle(2, 0x2a1a00).setDepth(5000).setVisible(false);
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.click(p.worldX, p.worldY));
    this.seen = -1;
    this.ctl.setReady();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.removeAllListeners();
      this.scale.off(Phaser.Scale.Events.RESIZE);
    });
  }
  private glowTexture() {
    if (this.textures.exists('w-glow')) return;
    const c = this.textures.createCanvas('w-glow', 64, 64)!,
      g = c.getContext(),
      r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,255,1)');
    r.addColorStop(0.35, 'rgba(255,255,255,0.45)');
    r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
    c.refresh();
  }
  private motes(tint: string) {
    const colour = Phaser.Display.Color.HexStringToColor(tint).color;
    for (let i = 0; i < 46; i++) {
      const x = (i * 337) % MAP_W,
        y = (i * 211) % MAP_H,
        m = this.add
          .image(x, y, 'w-glow')
          .setTint(colour)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDisplaySize(6 + (i % 5) * 3, 6 + (i % 5) * 3)
          .setAlpha(0)
          .setDepth(4000);
      this.tweens.add({
        targets: m,
        y: y - 50 - (i % 7) * 12,
        x: x + ((i % 3) - 1) * 24,
        alpha: { from: 0, to: 0.55 },
        duration: 3200 + (i % 9) * 420,
        delay: i * 130,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.inOut',
      });
    }
  }
  /** (re)builds the standing things when the story changes what is in the area */
  private sync() {
    const want = new Map(this.ctl.view.things.map(t => [t.id, t]));
    for (const [id, entry] of this.things) {
      const t = want.get(id);
      if (!t || JSON.stringify(t) !== JSON.stringify(entry.thing)) {
        for (const o of entry.parts) {
          this.tweens.killTweensOf(o);
          o.destroy();
        }
        this.things.delete(id);
      }
    }
    const missing = [...want.values()].filter(t => !this.things.has(t.id));
    const unloaded = missing.filter(t => t.art && !this.textures.exists(t.art));
    if (unloaded.length) {
      for (const t of unloaded) this.want(t);
      this.load.once(Phaser.Loader.Events.COMPLETE, () => {
        this.seen = -1;
      });
      this.load.start();
    }
    for (const t of missing) if (!t.art || this.textures.exists(t.art)) this.things.set(t.id, { thing: t, parts: this.build(t) });
  }
  private build(t: Thing): Phaser.GameObjects.GameObject[] {
    const parts: Phaser.GameObjects.GameObject[] = [],
      s = depthScale(t.y),
      tint = { story: 0xffc85a, trial: 0xc58bff, cleared: 0x6fd8c8, offer: 0xffe27a, turnin: 0x8dffb0 }[t.state ?? 'cleared'];
    const ring = (w: number, colour: number, alpha: number) => {
      const g = this.add
        .image(t.x, t.y, 'w-glow')
        .setTint(colour)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDisplaySize(w * s, w * 0.42 * s)
        .setAlpha(alpha)
        .setDepth(t.y - 2);
      parts.push(g);
      if (!this.ctl.reduced)
        this.tweens.add({ targets: g, alpha: alpha * 0.45, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    };
    if (t.kind === 'marker') ring(t.state === 'cleared' ? 74 : 190, tint, t.state === 'cleared' ? 0.22 : 0.85);
    else if (t.kind === 'part') ring(120, 0xffe9a0, 0.8);
    else if (t.kind === 'rest') ring(130, 0xffd070, 0.7);
    else if (t.kind === 'gate') ring(170, 0x70e8ff, 0.7);
    if (t.art) {
      const settled = t.kind === 'marker' && t.state === 'cleared';
      {
        const sh = this.add
          .ellipse(
            t.x,
            t.y + (settled ? 2 : 0),
            (t.height ?? 80) * (settled ? 1.25 : 0.55) * s,
            (settled ? 12 : 15) * s,
            0x000000,
            settled ? 0.42 : 0.34,
          )
          .setDepth(t.y - 1);
        parts.push(sh);
      }
      const img = this.add
        .image(t.x, t.y + 4, t.art, t.frame ? 0 : undefined)
        .setOrigin(t.frame?.ox ?? 0.5, t.frame?.oy ?? 1)
        .setDepth(t.y);
      const k = ((t.height ?? 80) / img.height) * s;
      if (t.frame) this.textures.get(t.art).setFilter(Phaser.Textures.FilterMode.NEAREST);
      img.setScale(k).setAlpha(1);
      if (t.kind === 'marker' && t.state === 'cleared') {
        img.setTint(0xb8d4e4);
        const shine = this.add
          .image(t.x, t.y - (t.height ?? 80) * s * 0.45, 'w-glow')
          .setTint(0x9fe8ff)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDisplaySize(46 * s, 58 * s)
          .setAlpha(0.16)
          .setDepth(t.y + 0.5);
        parts.push(shine);
        if (!this.ctl.reduced)
          this.tweens.add({ targets: shine, alpha: 0.32, duration: 1700 + (t.x % 500), yoyo: true, repeat: -1, ease: 'Sine.inOut' });
      }
      parts.push(img);
      if (!this.ctl.reduced && (t.kind === 'marker' || t.kind === 'npc' || t.kind === 'part'))
        this.tweens.add({
          targets: img,
          scaleY: k * (t.kind === 'part' ? 1.05 : 1.025),
          duration: 1100 + (t.x % 400),
          yoyo: true,
          repeat: -1,
          ease: 'Sine.inOut',
        });
    }
    const badge =
      t.state === 'offer'
        ? '!'
        : t.state === 'turnin'
          ? '?'
          : t.kind === 'marker' && t.state === 'story'
            ? '!'
            : t.state === 'trial'
              ? '◆'
              : null;
    const top = t.y - (t.height ?? 60) * s - 14;
    if (badge) {
      const b = this.add
        .text(t.x, top - 16, badge, {
          fontFamily: TITLE_FONT.tactics,
          fontSize: '34px',
          fontStyle: 'bold',
          color: `#${tint.toString(16).padStart(6, '0')}`,
          stroke: '#14100a',
          strokeThickness: 6,
        })
        .setOrigin(0.5)
        .setDepth(4500);
      parts.push(b);
      if (!this.ctl.reduced) this.tweens.add({ targets: b, y: b.y - 8, duration: 620, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    }
    if (t.kind === 'npc' || t.kind === 'marker') {
      const n = this.add
        .text(t.x, t.y + 14, t.label, {
          fontFamily: UI_FONT,
          fontSize: '15px',
          fontStyle: 'bold',
          color: '#f4fbff',
          stroke: '#061016',
          strokeThickness: 5,
        })
        .setOrigin(0.5, 0)
        .setDepth(4400)
        .setResolution(2);
      parts.push(n);
    }
    return parts;
  }
  private click(x: number, y: number) {
    if (this.ctl.frozen) return;
    const hit = [...this.things.values()]
      .map(e => e.thing)
      .filter(t => Math.abs(t.x - x) < 55 && y > t.y - (t.height ?? 70) - 20 && y < t.y + 30)
      .sort((a, b) => b.y - a.y)[0];
    if (hit) this.walkTo(hit);
    else {
      this.goUse = null;
      this.path = route(this.area, this.at, [x, y], 16) ?? [];
      if (this.path.length) this.mark(...this.path[this.path.length - 1]);
    }
  }
  /** where a click-walk will end */
  private mark(x: number, y: number) {
    const s = depthScale(y),
      r = this.add
        .image(x, y, 'w-glow')
        .setTint(0xffe7a8)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDisplaySize(64 * s, 26 * s)
        .setAlpha(0.75)
        .setDepth(y - 2);
    if (this.ctl.reduced) {
      this.time.delayedCall(420, () => r.destroy());
      return;
    }
    this.tweens.add({
      targets: r,
      displayWidth: 20 * s,
      displayHeight: 8 * s,
      alpha: 0,
      duration: 520,
      ease: 'Quad.in',
      onComplete: () => r.destroy(),
    });
  }
  /** a puff of ground dust under a footfall */
  private dust(x: number, y: number) {
    if (this.ctl.reduced) return;
    const s = depthScale(y);
    for (const [ox, size, a] of [
      [-5, 1, 0.8],
      [7, 0.7, 0.65],
    ] as const) {
      const p = this.add
        .image(x + ox * s, y + 1, 'w-glow')
        .setTint(this.dustTint)
        .setDisplaySize(18 * s * size, 8 * s * size)
        .setAlpha(a)
        .setDepth(y - 0.5);
      this.tweens.add({
        targets: p,
        displayWidth: 46 * s * size,
        displayHeight: 16 * s * size,
        x: p.x + ox * s,
        y: y - 6 * s,
        alpha: 0,
        duration: 520,
        ease: 'Quad.out',
        onComplete: () => p.destroy(),
      });
    }
  }
  private walkTo(t: Thing) {
    if (Math.hypot(t.x - this.at[0], t.y - this.at[1]) <= REACH) {
      this.ctl.use(t);
      return;
    }
    this.path = route(this.area, this.at, [t.x, t.y], REACH - 24) ?? [];
    this.goUse = this.path.length ? t.id : null;
  }
  private pad(): [number, number, boolean] {
    const p = typeof navigator !== 'undefined' && navigator.getGamepads ? [...navigator.getGamepads()].find(g => g?.connected) : null;
    if (!p) return [0, 0, false];
    const dead = (v: number) => (Math.abs(v) < 0.28 ? 0 : v),
      b = (i: number) => !!p.buttons[i]?.pressed;
    return [dead(p.axes[0] ?? 0) + (b(15) ? 1 : 0) - (b(14) ? 1 : 0), dead(p.axes[1] ?? 0) + (b(13) ? 1 : 0) - (b(12) ? 1 : 0), b(0)];
  }
  update(_time: number, delta: number) {
    if (!this.lead) return;
    if (this.seen !== this.ctl.version) {
      this.seen = this.ctl.version;
      this.sync();
    }
    if (this.ctl.request) {
      const t = this.ctl.thing(this.ctl.request);
      this.ctl.request = null;
      if (t) this.walkTo(t);
    }
    const dt = Math.min(0.05, delta / 1000),
      [px, py, press] = this.pad();
    if (press && !this.padDown && !this.ctl.frozen) this.ctl.act();
    this.padDown = press;
    let ix = Math.max(-1, Math.min(1, this.ctl.input.x + px)),
      iy = Math.max(-1, Math.min(1, this.ctl.input.y + py));
    if (this.ctl.frozen) {
      ix = iy = 0;
      this.path = [];
      this.goUse = null;
    }
    const speed = SPEED * depthScale(this.at[1]) * dt;
    let dx = 0,
      dy = 0;
    if (ix || iy) {
      this.path = [];
      this.goUse = null;
      const l = Math.max(1, Math.hypot(ix, iy));
      dx = (ix / l) * speed;
      dy = (iy / l) * speed * 0.85;
    } else if (this.path.length) {
      let left = speed;
      let [x, y] = this.at;
      while (left > 0.01 && this.path.length) {
        const [tx, ty] = this.path[0],
          d = Math.hypot(tx - x, ty - y);
        if (d <= left) {
          x = tx;
          y = ty;
          left -= d;
          this.path.shift();
        } else {
          x += ((tx - x) / d) * left;
          y += ((ty - y) / d) * left;
          left = 0;
        }
      }
      dx = x - this.at[0];
      dy = y - this.at[1];
    }
    const before = this.at;
    if (dx || dy) this.at = ix || iy ? move(this.area, this.at[0], this.at[1], dx, dy) : [this.at[0] + dx, this.at[1] + dy];
    const mx = this.at[0] - before[0],
      my = this.at[1] - before[1],
      walking = Math.hypot(mx, my) > 0.2;
    this.lead.place(this.at[0], this.at[1], walking ? mx : 0, walking ? my : 0);
    if (walking) {
      this.moved = true;
      this.still = 0;
      this.trail.unshift(this.at);
      if (this.trail.length > 80) this.trail.pop();
      this.ctl.pos = this.at;
      this.step += Math.hypot(mx, my);
      if (this.step > 78) {
        this.step = 0;
        txCue('syn:tx_swing', 0.07, 0.55);
        this.dust(this.at[0], this.at[1]);
        if (this.mate) this.dust(this.mate.sprite.x, this.mate.sprite.y);
      }
    } else {
      this.still += dt;
      if (this.moved && this.still > 0.35) {
        this.moved = false;
        this.ctl.stopped(this.at[0], this.at[1]);
      }
    }
    if (this.mate) {
      let gone = 0,
        spot: Point | null = null;
      for (let i = 1; i < this.trail.length; i++) {
        gone += Math.hypot(this.trail[i][0] - this.trail[i - 1][0], this.trail[i][1] - this.trail[i - 1][1]);
        if (gone >= TRAIL_GAP) {
          spot = this.trail[i];
          break;
        }
      }
      const m = this.mate.sprite;
      if (spot && walking) {
        const ex = spot[0] - m.x,
          ey = spot[1] - m.y;
        this.mate.place(spot[0], spot[1], ex, ey);
      } else this.mate.place(m.x, m.y, 0, 0);
    }
    if (this.goUse && !this.path.length) {
      const t = this.ctl.thing(this.goUse);
      this.goUse = null;
      if (t) this.ctl.use(t);
    }
    let near: string | null = null,
      best = REACH;
    for (const { thing } of this.things.values()) {
      const d = Math.hypot(thing.x - this.at[0], thing.y - this.at[1]);
      if (d < best) {
        best = d;
        near = thing.id;
      }
    }
    this.ctl.setNear(near);
    if (near !== this.focusOn) {
      this.focusOn = near;
      const t = near ? this.things.get(near)?.thing : null;
      if (t) {
        const s = depthScale(t.y),
          w = Math.max(90, (t.height ?? 80) * 0.9) * s;
        this.focus
          .setVisible(true)
          .setPosition(t.x, t.y + 2)
          .setDisplaySize(w, w * 0.4)
          .setDepth(t.y - 1.5);
        if (this.ctl.reduced) this.focus.setAlpha(0.32);
      } else this.focus.setVisible(false);
    }
    this.point();
  }
  /** an arrow at the edge of the view while the objective is off screen */
  private point() {
    const goal = this.ctl.thing(this.ctl.view.goal),
      v = this.cameras.main.worldView;
    if (!goal || this.ctl.frozen || (goal.x > v.x + 30 && goal.x < v.right - 30 && goal.y > v.y + 90 && goal.y < v.bottom - 30)) {
      this.arrow.setVisible(false);
      return;
    }
    const x = Phaser.Math.Clamp(goal.x, v.x + 40, v.right - 40),
      y = Phaser.Math.Clamp(goal.y, v.y + 110, v.bottom - 50);
    this.arrow
      .setVisible(true)
      .setPosition(x, y)
      .setRotation(Math.atan2(goal.y - this.at[1], goal.x - this.at[0]) - Math.PI / 2);
  }
}
