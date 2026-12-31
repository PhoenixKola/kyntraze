import Phaser from 'phaser';
import { applyFlash, armFlash, flashLevel, tickFlash } from './hitFlash';
import { kick } from './cameraKick';
import type { Enemy, GameState } from '../../sim/GameState';
import { MR, tickOf } from '../../sim/mastery/rules';
import { ENEMIES, ENEMY_KINDS, AIM_LOCK_FRACTION, groundDy, isBoss, isRealmKind, type MobKind as EnemyKind } from '../../content/enemies';
import type { RiftKind } from '../../content/riftEnemies';
import { FxPool, vfxKey } from './fxPool';
import { b14Key } from './b14fx';
import { KX, ensureKaiTextures } from './kai/kaiTex';
import { DANGER, dodgeBeat, teleCircle, teleEdge, teleLane, teleLayers, type TeleLayers, type TeleLook } from './teleDraw';
import { b21Key } from './b21Assets';
import { attackPose, reactionFor, reactionPose, type ReactKind, type Reaction } from './bodyReaction';
import {
  DEATH_FRAME,
  MOTION_KINDS,
  enemyDeathKey,
  enemyDeathManifestKey,
  enemyMotionKey,
  enemyMotionManifestKey,
  pickDeathFrame,
  pickMotionFrame,
  pickView,
  type EnemyDeathManifest,
  type EnemyMotionManifest,
  type EnemyView,
} from '../../presentation/rush/enemyMotion';
export * from '../../presentation/rush/enemyMotion';

/** B07 enemy art: ImageGen sheets (8 frames: move x4, windup, release, hurt, death; east-facing, mirrored for west) cut by scripts/build-enemy-art.py. */
export const ENEMY_FX_NAMES = ['aimline', 'chevron', 'bolt', 'bolt-hit', 'death-burst', 'hit-spark', 'circle-warn', 'circle-slam'] as const;
export const enemySheetKey = (k: EnemyKind) => `enemy-sheet-${k}`;
export const enemySheetUrl = (k: EnemyKind) => `/art/enemies/${k}.png`;
export const enemyManifestKey = (k: EnemyKind) => `enemy-manifest-${k}`;
export const enemyManifestUrl = (k: EnemyKind) => `/art/enemies/${k}.json`;
export const enemyFxKey = (n: string) => `enemy-fx-${n}`;
export const enemyFxUrl = (n: string) => `/art/enemies/fx/${n}.png`;
export interface EnemyManifest {
  frame_width: number;
  frame_height: number;
  origin_px: [number, number];
  frames: number;
  fps: number;
  clips: Record<string, number[]>;
}
const SCALE = 0.5; // sheets are authored at 2x, like Kai
/** Per-class death payoff: a distinct fragment burst per enemy (crystal shards, fast slash-dissolve, heavy armour slabs, energy collapse). Capped by the shared 70-sprite enemy pool. */
const DEATH_LOOK: Record<
  Exclude<
    EnemyKind,
    RiftKind | 'sky_lancer' | 'halo_scribe' | 'citadel_bulwark' | 'rift_mimic' | 'phase_harrier' | 'singularity_husk' | 'halo_sigil'
  >,
  { key: string; tint: number; n: number; v: number; lift: number; g: number; size: number; life: number; grow: number; ring: boolean }
> = {
  pursuer: { key: 'shatter', tint: 0xc9a8ff, n: 5, v: 150, lift: 50, g: 420, size: 0.5, life: 0.34, grow: 0.7, ring: false },
  flanker: { key: 'slash', tint: 0xff9fd0, n: 3, v: 210, lift: 20, g: 200, size: 0.4, life: 0.26, grow: 0.9, ring: false },
  bruiser: { key: 'shatter', tint: 0xffb066, n: 8, v: 170, lift: 70, g: 520, size: 0.75, life: 0.5, grow: 1.1, ring: true },
  ranged: { key: 'pop', tint: 0xb890ff, n: 4, v: 110, lift: 30, g: -60, size: 0.4, life: 0.4, grow: 1.2, ring: true },
  aegis: { key: 'shatter', tint: 0xcfe0ff, n: 8, v: 180, lift: 60, g: 480, size: 0.7, life: 0.46, grow: 1.1, ring: true },
  cantor: { key: 'pop', tint: 0xd890ff, n: 6, v: 130, lift: 40, g: -40, size: 0.45, life: 0.45, grow: 1.4, ring: true },
};
const FRAME = { windup: 4, strike: 5, hurt: 6, death: 7 } as const;
const DEATH_LIFE = 0.72;
const HURT_POSE = 0.11;
const GHOST_CAP = 24;

/** drawn length of a shot's lane, and how far an unseen attacker still earns an edge marker */
const SHOT_LANE = 420,
  OFFSCREEN_REACH = 640;
const BOLT_LOOK = { bolt: { key: 'bolt', w: 51 }, orb: { key: 'orb-bolt', w: 30 }, prism: { key: 'prism-bolt', w: 34 } } as const;
const boltKey = (k: keyof typeof BOLT_LOOK) => (k === 'bolt' ? enemyFxKey('bolt') : `boss-fx-${BOLT_LOOK[k].key}`);
/** view / smoothed travel velocity / last position / seconds in the current mode drive the motion-sheet pose */
interface Motion {
  view: EnemyView;
  vx: number;
  vy: number;
  lx: number;
  ly: number;
  modeAge: number;
}
const motion0 = (e: Enemy): Motion => ({ view: 'east', vx: 0, vy: 0, lx: e.x, ly: e.y, modeAge: 0 });
interface Track extends Motion {
  t: number;
  face: 1 | -1;
  hp: number;
  hurt: number;
  flash: number;
  flashGap: number;
  flashK: number;
  recoverT: number;
  aura: Phaser.GameObjects.Image | null;
  glyph: Phaser.GameObjects.Image | null;
  react: Reaction | null;
  reactT: number;
  rx: number;
  ry: number;
  prevMode: string;
}
interface Ghost {
  spr: Phaser.GameObjects.Sprite;
  kind: EnemyKind;
  age: number;
  baseY: number;
  strip?: boolean /** first death-sheet frame of the view it died in */;
  row: number /** 'launch': a heavy kill throws the body back in an arc; 'dissolve': the body thins upward into light */;
  mode?: 'launch' | 'dissolve';
  x: number;
  vx: number;
  h: number;
  vh: number;
  spin: number;
  bounced?: boolean;
}
/** Rush feel pass: how a body leaves. Heavy killing blows launch it (arc, spin, one bounce); a share of ordinary kills dissolve upward instead of playing the authored strip, so a crowd never dies the same way twice. */
const DEATH_VARIANT = {
  launchV: 300,
  launchUp: 210,
  gravity: 900,
  spin: 9,
  bounce: 0.3,
  dissolveShare: 0.3,
  dissolveLife: 0.42,
  launchLife: 0.75,
} as const;
/** Elites read their wind-up: a pulsing glow on the body and a glint over the head at the moment it starts. */
const ELITE_WINDUP = { glow: 0.42, pulseHz: 9 } as const;
/** A Rush champion (runRhythm.ts) is drawn larger, on a gold ring. */
const CHAMPION_SCALE = 1.45;

export class EnemyRenderer {
  private readonly manifests = {} as Record<EnemyKind, EnemyManifest>;
  private readonly motion = new Map<string, EnemyMotionManifest>();
  private readonly deaths = new Map<string, EnemyDeathManifest>();
  private readonly sprites = new Map<number, Phaser.GameObjects.Sprite>();
  private readonly tracks = new Map<number, Track>();
  private readonly bolts = new Map<number, Phaser.GameObjects.Image>();
  private readonly ghosts: Ghost[] = [];
  private readonly ghostFree: Phaser.GameObjects.Sprite[] = [];
  private teles = 0;
  private readonly halos = new Map<number, Phaser.GameObjects.Image>();
  private readonly pool: FxPool;
  /** Soft contact shadows under every mob (and a quiet ring under elites), so a dense swarm reads as separate bodies standing on the floor. */
  private readonly floor: Phaser.GameObjects.Graphics;
  private lastEventId = 0;
  private lastFace = new Map<number, 1 | -1>();
  private lastView = new Map<number, EnemyView>();

  constructor(private readonly scene: Phaser.Scene) {
    for (const k of ENEMY_KINDS) this.manifests[k] = scene.cache.json.get(enemyManifestKey(k)) as EnemyManifest;
    for (const k of MOTION_KINDS) {
      const mm = scene.cache.json.get(enemyMotionManifestKey(k)) as EnemyMotionManifest | undefined;
      if (mm?.frame_width && scene.textures.exists(enemyMotionKey(k))) this.motion.set(k, mm);
    }
    for (const k of MOTION_KINDS) {
      const dm = scene.cache.json.get(enemyDeathManifestKey(k)) as EnemyDeathManifest | undefined;
      if (dm?.frame_width && scene.textures.exists(enemyDeathKey(k))) this.deaths.set(k, dm);
    }
    this.pool = new FxPool(scene, 70);
    this.floor = scene.add.graphics().setDepth(5.5);
  }
  /** QA: live sprite count, ghost count and pooled fx count. */
  stats() {
    return { sprites: this.sprites.size, bolts: this.bolts.size, ghosts: this.ghosts.length, fx: this.pool.count, tele: this.teles };
  }

  private newSprite(kind: EnemyKind) {
    const mm = this.motion.get(kind);
    if (mm)
      return this.scene.add
        .sprite(0, 0, enemyMotionKey(kind), mm.clips.idle[0])
        .setOrigin(mm.origin_px[0] / mm.frame_width, mm.origin_px[1] / mm.frame_height)
        .setScale(SCALE);
    const m = this.manifests[kind];
    return this.scene.add
      .sprite(0, 0, enemySheetKey(kind), 0)
      .setOrigin(m.origin_px[0] / m.frame_width, m.origin_px[1] / m.frame_height)
      .setScale(SCALE);
  }

  private events(state: GameState, reduced: boolean) {
    for (const ev of state.enemyEvents) {
      if (ev.id <= this.lastEventId) continue;
      this.lastEventId = ev.id;
      if (ev.kind === 'enemy_death') {
        if (ev.tag !== 'boss' && ev.tag !== 'part' && ENEMY_KINDS.includes(ev.enemy as EnemyKind)) {
          const blow = state.impacts.find(i => i.kill && i.eid === ev.enemyId),
            d = Math.hypot(ev.x - state.player.x, ev.y - state.player.y) || 1;
          this.spawnGhost(
            ev.enemy as EnemyKind,
            ev.x,
            ev.y,
            ev.id,
            ev.enemyId,
            reduced,
            blow?.heavy ? 'launch' : Math.random() < DEATH_VARIANT.dissolveShare ? 'dissolve' : undefined,
            (ev.x - state.player.x) / d,
          );
        }
      } else if (ev.kind === 'enemy_block') {
        const tr = this.tracks.get(ev.enemyId);
        if (tr) {
          tr.react = reactionFor('aegis', 0, { blocked: true });
          tr.reactT = 0;
          tr.rx = ev.dirX;
          tr.ry = ev.dirY;
        }
        this.pool.spawn({
          key: 'boss-fx-shield-block',
          x: ev.x + ev.dirX * 30,
          y: ev.y - 14,
          depth: 10.4,
          life: 0.18,
          s0: 0.5,
          s1: 0.8,
          a0: 1,
          a1: 0,
          flipX: ev.dirX < 0,
        });
      } else if (ev.kind === 'enemy_shot_hit')
        this.pool.spawn({
          key: ev.tag === 'prism' ? 'boss-fx-prism-hit' : enemyFxKey('bolt-hit'),
          x: ev.x,
          y: ev.y,
          depth: 10.4,
          life: 0.22,
          s0: ev.tag === 'prism' ? 0.4 : 0.35,
          s1: ev.tag === 'prism' ? 0.9 : 0.8,
          a0: 1,
          a1: 0,
          rot: Math.atan2(ev.dirY, ev.dirX),
        });
      else if (ev.kind === 'enemy_slam') {
        const R = ENEMIES.bruiser.attack.radius,
          tex = this.scene.textures.get(enemyFxKey('circle-slam')).getSourceImage().width;
        this.pool.spawn({
          key: enemyFxKey('circle-slam'),
          x: ev.x,
          y: ev.y + groundDy(ENEMIES.bruiser.radius),
          depth: 5.55,
          life: 0.7,
          s0: (R * 2) / tex,
          s1: (R * 2.2) / tex,
          a0: 1,
          a1: 0,
        });
        kick(this.scene.cameras.main, 120, 0.0035, reduced);
      } else if (ev.kind === 'enemy_shot' && ev.enemy !== 'seraph')
        this.pool.spawn({
          key: enemyFxKey('hit-spark'),
          x: ev.x + ev.dirX * 26,
          y: ev.y + ev.dirY * 26 - 10,
          depth: 10.4,
          life: 0.14,
          s0: 0.3,
          s1: 0.9,
          a0: 1,
          a1: 0,
          rot: 0.4,
        });
    }
  }

  private prevMode = new Map<number, string>();
  /** Arrival: a short fracture flicker where the mob appears (never hides or delays it); elites get a ring and a glint so they are recognised before they act. */
  private arrive(e: Enemy, def: (typeof ENEMIES)[EnemyKind], reduced: boolean) {
    if (reduced) return;
    const elite = !!def.elite;
    this.pool.spawn({
      key: b14Key('shatter'),
      x: e.x,
      y: e.y - 6,
      depth: 6.1,
      life: elite ? 0.4 : 0.26,
      blend: 'add',
      tint: elite ? 0xffb0d8 : 0xb04898,
      s0: 0.15,
      s1: elite ? 0.7 : 0.45,
      a0: elite ? 0.8 : 0.5,
      a1: 0,
      rot: e.id * 0.7,
    });
    if (elite) {
      this.pool.spawn({
        key: b14Key('shock_ring'),
        x: e.x,
        y: e.y + 12,
        depth: 3.9,
        life: 0.5,
        blend: 'add',
        tint: 0xff7aa8,
        s0: 0.2,
        s1: 1.0,
        a0: 0.6,
        a1: 0,
      });
      this.pool.spawn({
        key: b14Key('glint'),
        x: e.x,
        y: e.y - 20,
        depth: 10.4,
        life: 0.35,
        blend: 'add',
        tint: 0xffe0ec,
        s0: 0.3,
        s1: 1.0,
        a0: 1,
        a1: 0,
      });
    }
  }
  /** The Aegis shield drops (recover: punish window) or comes back up: a bright burst on the shield side so the opening is read at a glance. */
  private shieldState(e: Enemy, face: 1 | -1, open: boolean, reduced: boolean) {
    const x = e.x + face * 26,
      y = e.y - 12;
    this.pool.spawn({
      key: b14Key('glint'),
      x,
      y,
      depth: 10.4,
      life: open ? 0.4 : 0.22,
      blend: 'add',
      tint: open ? 0xffffff : 0xb8d0ff,
      s0: 0.2,
      s1: open ? 1.1 : 0.6,
      a0: 1,
      a1: 0,
    });
    const ck = b21Key('dmg', 'shield_crack'),
      dk = b21Key('dmg', 'shield_down');
    if (open) this.scene.events.emit('b21-cue', 'shield_shatter', 0.7);
    if (open) this.scene.time.delayedCall(140, () => this.scene.events.emit('b21-cue', 'shield_down', 0.45));
    if (open && this.scene.textures.exists(ck))
      this.pool.spawn({
        key: ck,
        x,
        y,
        depth: 10.5,
        life: 0.55,
        blend: 'add',
        s0: 0.28,
        s1: 0.5,
        a0: 1,
        a1: 0,
        flipX: face < 0,
        rot: face * 0.12,
      }); // the guard cracks: ImageGen shield-break art at the exact moment the sim opens the punish window
    if (open && this.scene.textures.exists(dk))
      this.pool.spawn({ key: dk, x: e.x, y: e.y - 44, depth: 10.6, life: 0.7, blend: 'add', s0: 0.22, s1: 0.26, a0: 0.9, a1: 0, vy: -10 });
    if (open && !reduced) {
      for (let i = 1; i <= 6; i++) {
        const sk = b21Key('evo', `shield_shard${i}`);
        if (!this.scene.textures.exists(sk)) break;
        const a = -0.8 * face + (i - 3.5) * 0.55;
        this.pool.spawn({
          key: sk,
          x,
          y,
          depth: 10.6,
          life: 0.5,
          blend: 'add',
          vx: Math.cos(a) * 150 * face + face * 30,
          vy: Math.sin(a) * 120 - 60,
          ay: 380,
          s0: 0.1,
          s1: 0.06,
          a0: 1,
          a1: 0,
          rot: i,
          spin: i % 2 ? 9 : -9,
        });
      }
      const rk = b21Key('evo', 'shield_ring');
      if (this.scene.textures.exists(rk))
        this.pool.spawn({ key: rk, x, y, depth: 10.4, life: 0.35, blend: 'add', s0: 0.08, s1: 0.28, a0: 0.9, a1: 0 });
      this.pool.spawn({
        key: b14Key('shatter'),
        x,
        y,
        depth: 10.3,
        life: 0.4,
        blend: 'add',
        tint: 0xcfe0ff,
        s0: 0.25,
        s1: 0.8,
        a0: 0.8,
        a1: 0,
        rot: e.id,
      });
    }
  }

  private spawnGhost(
    kind: EnemyKind,
    x: number,
    y: number,
    _evId: number,
    enemyId: number,
    reduced: boolean,
    mode?: 'launch' | 'dissolve',
    dirX = 0,
  ) {
    const def = ENEMIES[kind],
      feetY = y + def.radius * 0.6;
    const spr = this.ghostFree.pop() ?? this.newSprite(kind);
    if (this.ghosts.length >= GHOST_CAP) {
      const old = this.ghosts.shift()!;
      old.spr.setVisible(false);
      this.ghostFree.push(old.spr);
    }
    const m = this.manifests[kind],
      mm = this.motion.get(kind),
      dm = this.deaths.get(kind),
      view = this.lastView.get(enemyId) ?? 'east',
      launched = mode === 'launch';
    spr
      .setRotation(0)
      .setScale(SCALE)
      .setVisible(true)
      .setAlpha(1)
      .clearTint()
      .setFlipX((this.lastFace.get(enemyId) ?? 1) < 0)
      .setDepth(6.05)
      .setPosition(Math.round(x), Math.round(feetY));
    spr.tintMode = Phaser.TintModes.MULTIPLY;
    this.lastFace.delete(enemyId);
    this.lastView.delete(enemyId);
    const row = dm ? Math.max(0, dm.views.indexOf(view)) * dm.frames_per_view : 0,
      special = !!mode && !reduced;
    // the body leaves in the view it was fighting in: thrown and dissolving bodies hold a hurt pose, the rest play the death sheet
    if (special && mm)
      this.pose(spr, enemyMotionKey(kind), mm, Math.max(0, mm.views.indexOf(view)) * mm.frames_per_view + mm.clips.hurt[launched ? 0 : 1]);
    else if (!special && dm) this.pose(spr, enemyDeathKey(kind), dm, row);
    else this.pose(spr, enemySheetKey(kind), m, launched ? FRAME.hurt : FRAME.death);
    if (special) {
      const heavy = kind === 'bruiser' || kind === 'aegis' ? 0.6 : 1,
        sx = dirX >= 0 ? 1 : -1;
      this.ghosts.push({
        spr,
        kind,
        row,
        age: 0,
        baseY: feetY,
        mode,
        x,
        h: 0,
        vx: launched ? sx * DEATH_VARIANT.launchV * heavy * (0.85 + Math.random() * 0.3) : 0,
        vh: launched ? DEATH_VARIANT.launchUp * heavy : 0,
        spin: launched ? sx * DEATH_VARIANT.spin * heavy : 0,
      });
    } else this.ghosts.push({ spr, kind, row, age: 0, baseY: feetY, strip: !!dm, x, vx: 0, h: 0, vh: 0, spin: 0 });
    this.deathBurst(kind, x, y, enemyId, reduced, special && !launched);
  }
  private pose(
    spr: Phaser.GameObjects.Sprite,
    key: string,
    m: { frame_width: number; frame_height: number; origin_px: [number, number] },
    frame: number,
  ) {
    spr.setTexture(key, frame).setOrigin(m.origin_px[0] / m.frame_width, m.origin_px[1] / m.frame_height);
  }
  /** a thrown body breaks where it lands */
  private shatter(g: Ghost) {
    const dm = this.deaths.get(g.kind);
    if (dm) {
      this.pose(g.spr, enemyDeathKey(g.kind), dm, g.row + DEATH_FRAME.pieces);
      g.spr.setRotation(0);
    } else g.spr.setFrame(FRAME.death);
  }
  private deathBurst(kind: EnemyKind, x: number, y: number, enemyId: number, reduced: boolean, soft: boolean) {
    const big = kind === 'bruiser' || kind === 'aegis' ? 1.5 : 1,
      look = DEATH_LOOK[kind as keyof typeof DEATH_LOOK],
      rnd = Math.random;
    if (soft) {
      // dissolve: light rising off the body instead of a fragment burst
      this.pool.spawn({
        key: b14Key('glint'),
        x,
        y: y - 14,
        depth: 10.5,
        life: 0.34,
        blend: 'add',
        tint: look.tint,
        s0: 0.3 * big,
        s1: 0.9 * big,
        a0: 0.8,
        a1: 0,
        vy: -40,
      });
      if (!reduced)
        for (let i = 0; i < 4; i++)
          this.pool.spawn({
            key: enemyFxKey('hit-spark'),
            x: x + (rnd() - 0.5) * 18 * big,
            y: y - 6 - rnd() * 20,
            depth: 10.5,
            life: 0.4,
            blend: 'add',
            tint: look.tint,
            vy: -90 - rnd() * 60,
            s0: 0.25,
            s1: 0.05,
            a0: 0.9,
            a1: 0,
            rot: rnd() * 6,
          });
      return;
    }
    this.pool.spawn({
      key: enemyFxKey('death-burst'),
      x,
      y: y - 10,
      depth: 10.3,
      life: 0.3,
      blend: 'normal',
      s0: 0.22 * big,
      s1: 0.5 * big,
      a0: 0.85,
      a1: 0,
      rot: (enemyId % 7) * 0.9,
    });
    if (!reduced) {
      this.pool.spawn({
        key: enemyFxKey('hit-spark'),
        x,
        y: y - 10,
        depth: 10.5,
        life: 0.12,
        blend: 'add',
        s0: 0.4 * big,
        s1: 1.4 * big,
        a0: 0.9,
        a1: 0,
        rot: 0.3,
      });
      this.pool.spawn({
        key: b14Key(look.key),
        x,
        y: y - 10,
        depth: 10.6,
        life: look.life,
        blend: 'add',
        tint: look.tint,
        s0: 0.25 * big,
        s1: look.grow * big,
        a0: 0.65,
        a1: 0,
        rot: (enemyId % 5) * 1.2,
      });
      for (let i = 0; i < look.n; i++) {
        const a = rnd() * 6.28,
          v = look.v * (0.6 + rnd() * 0.7);
        this.pool.spawn({
          key: vfxKey(`debris${(rnd() * 4) | 0}`, false),
          x,
          y: y - 8,
          depth: 10.2,
          life: look.life + 0.12,
          tint: look.tint,
          vx: Math.cos(a) * v,
          vy: Math.sin(a) * v - look.lift,
          ay: look.g,
          s0: look.size * (0.7 + rnd() * 0.5),
          s1: look.size * 0.3,
          a0: 1,
          a1: 0,
          rot: rnd() * 6,
          spin: (rnd() - 0.5) * 16,
        });
      }
      if (look.ring)
        this.pool.spawn({
          key: b14Key('shock_ring'),
          x,
          y: y + 12,
          depth: 3.9,
          life: 0.34,
          blend: 'add',
          tint: look.tint,
          s0: 0.2,
          s1: 0.85,
          a0: 0.55,
          a1: 0,
        });
    }
    if (kind === 'bruiser' || kind === 'aegis') kick(this.scene.cameras.main, 100, 0.0028, reduced);
  }

  sync(state: GameState, dtIn: number, reduced: boolean) {
    const running = state.phase === 'running' || state.phase === 'dead' || state.phase === 'victory';
    const dt = running ? Math.min(0.1, dtIn) : 0;
    this.events(state, reduced);
    const p = state.player,
      live = new Set<number>(),
      T = teleLayers(this.scene);
    this.floor.clear();
    this.offscreen(T, state);
    this.teles = 0;
    for (const e of state.enemies) {
      if (e.hp <= 0 || isBoss(e.kind) || isRealmKind(e.kind)) continue;
      live.add(e.id);
      const def = ENEMIES[e.kind as EnemyKind],
        m = this.manifests[e.kind as EnemyKind];
      let spr = this.sprites.get(e.id),
        tr = this.tracks.get(e.id);
      if (!spr || !tr) {
        spr = this.newSprite(e.kind as EnemyKind);
        this.sprites.set(e.id, spr);
        tr = {
          ...motion0(e),
          t: e.id * 0.137,
          face: p.x >= e.x ? 1 : -1,
          hp: e.hp,
          hurt: 0,
          flash: 0,
          flashGap: 0,
          flashK: 0,
          recoverT: 0,
          aura: null,
          glyph: null,
          react: null,
          reactT: 9,
          rx: 0,
          ry: 0,
          prevMode: e.mode,
        };
        this.tracks.set(e.id, tr);
      }
      tr.t += dt;
      const pm = this.prevMode.get(e.id);
      if (pm === undefined) this.arrive(e, def, reduced);
      else if (pm !== e.mode && def.shield) this.shieldState(e, tr.face, e.mode === 'recover', reduced);
      this.prevMode.set(e.id, e.mode);
      if (e.hp < tr.hp) {
        tr.hurt = HURT_POSE;
        armFlash(tr, (tr.hp - e.hp) / e.maxHp > 0.08);
        const away = Math.hypot(e.x - p.x, e.y - p.y) || 1,
          broke = !!def.shield && e.mode === 'recover' && tr.prevMode !== 'recover';
        tr.react = reactionFor(e.kind as ReactKind, (tr.hp - e.hp) / e.maxHp, { heavy: (tr.hp - e.hp) / e.maxHp > 0.18, broke });
        tr.reactT = 0;
        tr.rx = (e.x - p.x) / away;
        tr.ry = (e.y - p.y) / away;
      }
      if (tr.prevMode !== e.mode) tr.modeAge = 0;
      else tr.modeAge += dt;
      tr.hp = e.hp;
      tr.prevMode = e.mode;
      tr.reactT += dt;
      const pose = tr.react ? reactionPose(tr.react, tr.reactT) : { off: 0, tilt: 0, sq: 0 };
      tr.hurt = Math.max(0, tr.hurt - dt);
      tickFlash(tr, dt);
      // facing follows the target horizontally (aim while attacking), with a dead zone so a head-on enemy does not flicker
      const fx = def.shield && e.mode === 'move' ? e.aimX : e.mode === 'move' || e.mode === 'recover' ? p.x - e.x : e.aimX;
      if (Math.abs(fx) > (e.mode === 'move' ? 8 : 0.15)) tr.face = fx >= 0 ? 1 : -1;
      this.lastFace.set(e.id, tr.face);
      // frame choice: telegraph and release poses are the authored attack frames; hurt interrupts the walk only
      let frame: number;
      const prog = e.mode === 'windup' ? 1 - e.modeT / def.attack.windup : 0,
        mm = this.motion.get(e.kind);
      if (dt > 0) {
        const k = 1 - Math.exp(-dt * 8);
        tr.vx += ((e.x - tr.lx) / dt - tr.vx) * k;
        tr.vy += ((e.y - tr.ly) / dt - tr.vy) * k;
      }
      tr.lx = e.x;
      tr.ly = e.y;
      const moving = Math.hypot(tr.vx, tr.vy) > 6;
      if (mm) {
        const aim = e.mode !== 'move' && e.mode !== 'recover';
        tr.view = pickView(tr.view, aim ? e.aimX : moving ? tr.vx : 0, aim ? e.aimY : moving ? tr.vy : 0);
        frame =
          mm.views.indexOf(tr.view) * mm.frames_per_view +
          pickMotionFrame(mm, {
            mode: e.mode,
            windupProg: prog,
            modeAge: tr.modeAge,
            recoverU: e.mode === 'recover' ? 1 - e.modeT / Math.max(0.05, def.attack.recover) : 0,
            hurt: e.mode === 'recover' ? 0 : tr.hurt,
            hurtPose: HURT_POSE,
            walkT: tr.t,
            speedK: Math.min(1.7, Math.max(0.6, e.speed / def.moveSpeed)),
            moving,
          });
        this.lastView.set(e.id, tr.view);
        if (spr.texture.key !== enemyMotionKey(e.kind))
          spr.setTexture(enemyMotionKey(e.kind)).setOrigin(mm.origin_px[0] / mm.frame_width, mm.origin_px[1] / mm.frame_height);
      } else if (e.mode === 'windup') frame = FRAME.windup;
      else if (e.mode === 'strike') frame = FRAME.strike;
      else if (e.mode === 'recover' && (e.kind === 'bruiser' || def.caster) && e.modeT > def.attack.recover * 0.45) frame = FRAME.strike;
      else if (tr.hurt > 0 && e.mode !== 'recover') frame = FRAME.hurt;
      else frame = Math.floor(tr.t * m.fps * Math.min(1.7, Math.max(0.6, e.speed / def.moveSpeed))) % 4;
      spr.setFrame(frame).setFlipX(tr.face < 0);
      const lu = e.lift ? Math.min(1, Math.max(0, (tickOf(state.time) - e.lift.t0) / MR.liftTicks)) : -1; // B69 Mastery launch: the body arcs up and back down over the sim's lift window; gameplay stays on the ground
      const hover = (def.caster ? -9 - Math.sin(tr.t * 4 + e.id) * (mm ? 1.5 : 3) : 0) - (lu >= 0 ? 4 * lu * (1 - lu) * MR.liftHeight : 0);
      const shake = e.mode === 'windup' && e.kind === 'bruiser' ? Math.sin(tr.t * 60) * (0.8 + prog * 1.6) : 0;
      const lean = e.mode === 'windup' && e.kind !== 'bruiser' ? prog * 2 : 0;
      const feetY = e.y + groundDy(def.radius),
        act = attackPose(e.kind, e.mode, prog, e.mode === 'recover' ? e.modeT / Math.max(0.05, def.attack.recover) : 0);
      spr
        .setPosition(
          Math.round(e.x + shake - tr.face * lean + tr.face * act.fwd + tr.rx * pose.off),
          Math.round(feetY + hover + tr.ry * pose.off * 0.6),
        )
        .setDepth(6 + (feetY / 1600) * 1.8);
      const cs = (e.ex?.champ ?? 0) > 0 ? CHAMPION_SCALE : 1;
      spr
        .setRotation(pose.tilt * (tr.rx >= 0 ? 1 : -1))
        .setScale(SCALE * cs * (1 + pose.sq * 0.5) * act.sx, SCALE * cs * (1 - pose.sq) * act.sy);
      const ew =
        def.elite && e.mode === 'windup' && !reduced
          ? ELITE_WINDUP.glow * prog * (0.55 + 0.45 * Math.sin(tr.t * ELITE_WINDUP.pulseHz * 6.283))
          : 0;
      applyFlash(spr, Math.max(flashLevel(tr), ew, e.mode === 'windup' ? dodgeBeat(e.modeT) * (reduced ? 0.25 : 0.5) : 0)); // every attacker whitens as its hit arrives
      if (def.elite && e.mode === 'windup' && pm !== 'windup' && !reduced)
        this.pool.spawn({
          key: b14Key('glint'),
          x: e.x,
          y: feetY - 58,
          depth: 10.6,
          life: 0.32,
          blend: 'add',
          tint: 0xffd0e4,
          s0: 0.25,
          s1: 0.9,
          a0: 1,
          a1: 0,
        });
      this.shadow(e, def, tr, feetY, -hover, reduced);
      if (e.mode === 'windup') {
        this.teles++;
        this.telegraph(T, e, tr, prog, feetY, reduced);
      }
      this.aura(e, tr, feetY, def);
    }
    for (const [id, spr] of this.sprites)
      if (!live.has(id)) {
        spr.destroy();
        this.sprites.delete(id);
        const t = this.tracks.get(id);
        if (t) {
          t.aura?.destroy();
          t.glyph?.destroy();
        }
        this.tracks.delete(id);
        this.prevMode.delete(id);
      }
    // lingering death frame, separate from the sim: it cannot collide or damage
    for (let i = this.ghosts.length - 1; i >= 0; i--) {
      const g = this.ghosts[i];
      g.age += dt;
      const u = g.age / DEATH_LIFE;
      if (u >= 1 && g.mode !== 'launch') {
        g.spr.setVisible(false);
        this.ghostFree.push(g.spr);
        this.ghosts.splice(i, 1);
        continue;
      }
      if (g.mode === 'launch') {
        // thrown back: an arc with spin, one low bounce, then it settles on the death frame and fades
        const v = g.age / DEATH_VARIANT.launchLife;
        if (v >= 1) {
          g.spr.setVisible(false).setRotation(0);
          this.ghostFree.push(g.spr);
          this.ghosts.splice(i, 1);
          continue;
        }
        g.x += g.vx * dt;
        g.vh -= DEATH_VARIANT.gravity * dt;
        g.h += g.vh * dt;
        if (g.h <= 0) {
          g.h = 0;
          if (!g.bounced && g.vh < -60) {
            g.bounced = true;
            g.vh = -g.vh * DEATH_VARIANT.bounce;
            g.vx *= 0.5;
            g.spin = 0;
            this.shatter(g);
          } else {
            g.vh = 0;
            g.vx *= Math.max(0, 1 - dt * 10);
            g.spin = 0;
          }
        }
        g.spr
          .setPosition(Math.round(g.x), Math.round(g.baseY - g.h))
          .setRotation(g.spin ? g.spr.rotation + g.spin * dt : g.spr.rotation * Math.max(0, 1 - dt * 12))
          .setAlpha(v < 0.7 ? 1 : 1 - (v - 0.7) / 0.3);
        if (g.bounced && g.h === 0 && v > 0.6 && this.deaths.has(g.kind)) g.spr.setFrame(g.row + DEATH_FRAME.rubble);
        applyFlash(g.spr, g.age < 0.08 ? 1 - g.age / 0.08 : 0);
        continue;
      }
      if (g.mode === 'dissolve') {
        // thinned into light: narrows, stretches upward and fades from a white flash
        const v = g.age / DEATH_VARIANT.dissolveLife;
        if (v >= 1) {
          g.spr.setVisible(false);
          this.ghostFree.push(g.spr);
          this.ghosts.splice(i, 1);
          continue;
        }
        g.spr
          .setScale(SCALE * (1 - 0.75 * v * v), SCALE * (1 + 0.35 * v))
          .setY(Math.round(g.baseY - 10 * v))
          .setAlpha(1 - v * v);
        applyFlash(g.spr, Math.max(0, 0.9 - v * 1.2));
        continue;
      }
      if (g.strip) {
        g.spr
          .setFrame(g.row + pickDeathFrame(u))
          .setAlpha(u < 0.85 ? 1 : 1 - (u - 0.85) / 0.15)
          .clearTint();
        g.spr.tintMode = Phaser.TintModes.MULTIPLY;
        continue;
      }
      g.spr
        .setAlpha(u < 0.45 ? 1 : 1 - (u - 0.45) / 0.55)
        .setY(Math.round(g.baseY + u * 4))
        .setScale(SCALE * (1 + u * 0.06), SCALE * (1 - u * 0.12));
      applyFlash(g.spr, u < 0.18 ? 1 - u / 0.18 : 0);
    }
    // enemy bolts
    const liveBolts = new Set<number>();
    for (const s of state.enemyShots) {
      liveBolts.add(s.id);
      let b = this.bolts.get(s.id);
      if (!b) {
        const kk = (s.kind === 'bolt' || s.kind === 'orb' || s.kind === 'prism' ? s.kind : 'prism') as keyof typeof BOLT_LOOK,
          look = BOLT_LOOK[kk],
          key = boltKey(kk);
        b = this.scene.add
          .image(s.x, s.y, key)
          .setOrigin(kk === 'orb' ? 0.5 : 0.8, 0.5)
          .setScale(look.w / this.scene.textures.get(key).getSourceImage().width)
          .setDepth(10.2);
        this.bolts.set(s.id, b);
      }
      b.setPosition(Math.round(s.x), Math.round(s.y - 10)).setRotation(Math.atan2(s.vy, s.vx));
      let h = this.halos.get(s.id);
      if (!h) {
        ensureKaiTextures(this.scene);
        h = this.scene.add
          .image(s.x, s.y, KX.glow)
          .setTint(DANGER)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(10.19)
          .setScale((s.radius * 6.5) / 128);
        this.halos.set(s.id, h);
      }
      h.setPosition(b.x, b.y); // a red halo under every hostile shot: it stays findable inside bright effects
    }
    for (const [id, b] of this.bolts)
      if (!liveBolts.has(id)) {
        b.destroy();
        this.bolts.delete(id);
        this.halos.get(id)?.destroy();
        this.halos.delete(id);
      }
    this.pool.update(dt);
  }

  /** Attack markers are drawn from the sim's own timeline, so what is shown is exactly what will be hit and when. While an attacker still tracks its target the lane is faint; once the aim locks it goes to full strength. */
  private telegraph(T: TeleLayers, e: Enemy, tr: Track, prog: number, feetY: number, reduced: boolean) {
    const def = ENEMIES[e.kind as EnemyKind],
      a = def.attack,
      ang = Math.atan2(e.aimY, e.aimX),
      locked = !(def.caster || e.kind === 'flanker') || e.modeT <= a.windup * AIM_LOCK_FRACTION;
    const look: TeleLook = {
      c: DANGER,
      prog,
      fired: false,
      flash: 0,
      clock: tr.t,
      left: locked ? e.modeT : undefined,
      reduced,
      alpha: locked ? 1 : 0.5,
    };
    if (a.kind === 'slam') teleCircle(T, e.x, feetY, a.radius, look);
    else if (a.kind === 'shot') {
      const n = a.fan?.count ?? 1;
      for (let i = 0; i < n; i++)
        teleLane(T, e.x, e.y - 10, ang + (n > 1 ? (i / (n - 1) - 0.5) * a.fan!.spread : 0), SHOT_LANE, a.radius * 2, {
          ...look,
          alpha: look.alpha! * 0.85,
          thin: true,
          tip: true,
        });
    } else teleLane(T, e.x, feetY, ang, a.speed * a.strike + e.radius, e.radius * 2, { ...look, tip: true });
  }
  /** Anything winding up outside the view, near enough to reach the player, gets a marker at the screen edge. */
  private offscreen(T: TeleLayers, state: GameState) {
    const cam = this.scene.cameras.main,
      v = cam.worldView,
      p = state.player;
    if (this.scene.cameras.cameras.length > 1 && state.party) return;
    for (const e of state.enemies) {
      if (
        e.hp <= 0 ||
        e.mode !== 'windup' ||
        e.part ||
        (e.x > v.x && e.x < v.right && e.y > v.y && e.y < v.bottom) ||
        Math.hypot(e.x - p.x, e.y - p.y) > OFFSCREEN_REACH
      )
        continue;
      const w = ENEMIES[e.kind as EnemyKind]?.attack?.windup ?? 1;
      teleEdge(T, v, e.x, e.y, 1 - e.modeT / w, e.modeT);
    }
  }

  private shadow(e: Enemy, def: (typeof ENEMIES)[EnemyKind], tr: Track, feetY: number, up: number, reduced: boolean) {
    const w = def.radius * 2.1,
      k = 1 / (1 + Math.max(0, up) / 30),
      x = Math.round(e.x),
      y = Math.round(feetY + 1);
    this.floor
      .fillStyle(0x000000, 0.16 * k)
      .fillEllipse(x, y, w * 1.35 * k, w * 0.42 * k)
      .fillStyle(0x000000, 0.26 * k)
      .fillEllipse(x, y, w * 0.85 * k, w * 0.26 * k);
    if ((e.ex?.champ ?? 0) > 0) {
      const br = reduced ? 1 : 0.75 + 0.25 * Math.sin(tr.t * 4 + e.id),
        R = e.radius * 2.3;
      this.floor
        .lineStyle(2.5, 0xffc861, 0.6 * br)
        .strokeEllipse(x, y, R * 1.5, R * 0.5)
        .lineStyle(1.5, 0xfff0c8, 0.35 * br)
        .strokeEllipse(x, y, R * 1.68, R * 0.58)
        .fillStyle(0xffb040, 0.08 * br)
        .fillEllipse(x, y, R * 1.5, R * 0.5);
      return;
    }
    if (def.elite) {
      const br = reduced ? 1 : 0.8 + 0.2 * Math.sin(tr.t * 3 + e.id);
      this.floor
        .lineStyle(1.5, 0xff7aa8, 0.42 * br)
        .strokeEllipse(x, y, w * 1.5, w * 0.5)
        .lineStyle(1, 0xffd0e4, 0.22 * br)
        .strokeEllipse(x, y, w * 1.62, w * 0.56);
    }
  }

  /** Rift Cantor rally aura: a quiet floor ring at the exact radius the sim buffs, drawn under the caster only. */
  private aura(e: Enemy, tr: Track, feetY: number, def: (typeof ENEMIES)[EnemyKind]) {
    if (!def.aura) return;
    const key = 'boss-fx-aura-ring',
      w = this.scene.textures.get(key).getSourceImage().width;
    tr.aura ??= this.scene.add.image(0, 0, key).setDepth(2.6);
    tr.aura
      .setVisible(true)
      .setPosition(Math.round(e.x), Math.round(feetY))
      .setScale((def.aura.radius * 2) / w)
      .setTint(0x8a9cff)
      .setAlpha(0.3); // violet and quiet: a support ring, not a danger ring
    const gk = b21Key('dmg', 'buff_glyph');
    if (this.scene.textures.exists(gk)) {
      tr.glyph ??= this.scene.add.image(0, 0, gk).setBlendMode(Phaser.BlendModes.ADD).setDepth(10.7);
      tr.glyph
        .setVisible(true)
        .setPosition(Math.round(e.x), Math.round(feetY - 62 + Math.sin(tr.t * 3) * 2))
        .setScale(0.2)
        .setAlpha(0.8);
    } // the Cantor's buff is read on the caster itself
  }

  destroy() {
    for (const s of this.sprites.values()) s.destroy();
    for (const t of this.tracks.values()) {
      t.aura?.destroy();
      t.glyph?.destroy();
    }
    for (const h of this.halos.values()) h.destroy();
    for (const g of this.ghosts) g.spr.destroy();
    for (const s of this.ghostFree) s.destroy();
    for (const b of this.bolts.values()) b.destroy();
    this.sprites.clear();
    this.tracks.clear();
    this.ghosts.length = 0;
    this.ghostFree.length = 0;
    this.bolts.clear();
    this.halos.clear();
    this.pool.destroy();
    this.floor.destroy();
  }
}
