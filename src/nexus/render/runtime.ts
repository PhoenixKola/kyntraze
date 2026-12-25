/** The Living Nexus city runtime: one canvas, one world-to-screen transform for art, pointer, prompts and labels. Owns the avatar, familiar, residents, ambient mechanisms and local moments of the current space; React only receives coarse events (near target, travel, interact). Destroys every listener, RAF and cache reference on leave. */
import { UI_FONT } from '../../ui/fonts';
import { H, SPACES, W, anchorOf, type DecorDef, type Dir, type MomentId, type SpaceDef } from '../content';
import { GAMES, type GameId, type SpaceId } from '../registry';
import type { AvatarId } from '../save/profile';
import type { DistrictStatus } from '../status';
import { NavGrid, dist, type Pt } from '../world/nav';
import { Avatar, Follower, Patroller, type Intent } from '../world/sim';
import { artUrl, imageCount, loadImage, nexusArt, prune } from './assets';
import { LAYERS, MOMENT_ART, layerUrl, type LayerDef } from '../layers';
import { drawLayer, orbitAt } from './layers';
import {
  FAM_FRAMES,
  famArt,
  famHover,
  famMotion,
  drawFrame,
  drawFamiliar,
  heroUrls,
  loadFamiliar,
  loadHero,
  type HeroSet,
} from './sprites';
import { Locomotion, type ClipSet, type Pose } from '../world/locomotion';

export type TargetKind = 'portal' | 'host' | 'hero' | 'spot' | 'creature';
export interface Target {
  kind: TargetKind;
  id: string;
  label: string;
  at: Pt;
}
export interface RuntimeOpts {
  canvas: HTMLCanvasElement;
  prompt: HTMLElement | null;
  avatar: AvatarId;
  appearance: number;
  hideFamiliar: boolean;
  reduced: boolean;
  statuses: Record<GameId, DistrictStatus>;
  beastIds: string[];
  onTarget: (t: Target | null) => void;
  onTravel: (to: SpaceId, anchor: string) => void;
  onStep: () => void;
  onFamiliar: () => void;
  onReady: (space: SpaceDef) => void;
  onNearPortal: (g: GameId | null) => void;
}
interface Fx {
  kind: MomentId;
  at: Pt;
  t: number;
  dur: number;
  seed: number;
}
interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  s: number;
  c: string;
}
const MAX_SPARKS = 160;
type RigMod = typeof import('../../beasts/rig/RigCreature');
/** an earned Beasts visitor in the Sanctuary: its still picture, and an articulated pose canvas when the shared creature rig can draw it */
interface Visitor {
  img: HTMLImageElement;
  at: Pt;
  phase: number;
  id: string;
  hop: number;
  near?: boolean;
  lean?: number;
  cv?: HTMLCanvasElement | null;
  greetAt?: number;
}
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const depth = (y: number) => 0.82 + 0.3 * clamp((y - 430) / 456, 0, 1);
const HERO_SCALE = 1.0;
/** where every painted host's neck sits, as a fraction of the image height (the puppet split line) */
const HOST_NECK = 0.185;
const rgba = (hex: string, a: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};

export class CityRuntime {
  private ctx: CanvasRenderingContext2D;
  private raf = 0;
  private last = 0;
  private time = 0;
  private dead = false;
  private loading = false;
  private space!: SpaceDef;
  private nav!: NavGrid;
  private avatar!: Avatar;
  private fam!: Follower;
  private patrol: Patroller | null = null;
  private patrolHero: AvatarId | null = null;
  private plate: HTMLImageElement | null = null;
  private portal: HTMLImageElement | null = null;
  private hole: HTMLImageElement | null = null;
  private decor: (HTMLImageElement | null)[] = [];
  private host: HTMLImageElement | null = null;
  private swirl: HTMLImageElement | null = null;
  private heroes = new Map<string, HeroSet>();
  private famSheet: Awaited<ReturnType<typeof loadFamiliar>> = null;
  private creatures: Visitor[] = [];
  private rig: RigMod | null = null;
  private rigTick = 0;
  private rigLease: (() => void) | null = null;
  private keys = new Set<string>();
  private pad: Pt = [0, 0];
  private padSprint = false;
  frozen = false;
  private cam: Pt = [W / 2, H / 2];
  private scale = 1;
  private vw = 1;
  private vh = 1;
  private dpr = 1;
  private fx: Fx[] = [];
  private sparks: Spark[] = [];
  private near: Target | null = null;
  private nearPortal: GameId | null = null;
  private cooldown = 0;
  private zoomBoost = 1;
  private energy: HTMLCanvasElement | null = null;
  private portalGlow = 0;
  private ro: ResizeObserver | null = null;
  private seeds: number[] = [];
  /** request ownership for enter(): only the newest request may publish state, prune or report ready */ private gen = 0;
  private layers: (HTMLImageElement | null)[] = [];
  private momentArt = new Map<string, HTMLImageElement>();
  private loco = new Locomotion();
  private patrolLoco = new Locomotion();
  private pose: Pose = { clip: 'Idle', frame: 0, state: 'idle' };
  private patrolPose: Pose = { clip: 'Idle', frame: 0, state: 'idle' };
  private talking: string | null = null;
  private talkT = 0;
  private famVel: Pt = [0, 0];
  private famDist = 0;
  private hostAttn = 0;
  private hostNear = false;
  private hostGreet = 9;
  private frontFade = new Map<string, number>();
  private vignette: CanvasGradient | null = null;
  private promptW = 0;
  private promptH = 0;
  constructor(private o: RuntimeOpts) {
    this.ctx = o.canvas.getContext('2d', { alpha: false })!;
    for (let i = 0; i < 64; i++) this.seeds.push(Math.sin(i * 91.7) * 0.5 + 0.5);
  }
  get current(): SpaceDef {
    return this.space;
  }
  get position(): Pt {
    return this.avatar.pos;
  }
  get facing(): Dir {
    return this.avatar.face;
  }
  /** what the actors are doing right now (read by the dev QA hook only) */
  get motion() {
    return {
      pose: { ...this.pose },
      fam: this.fam?.state,
      hostAttn: +this.hostAttn.toFixed(2),
      talking: this.talking,
      visitors: this.creatures.map(c => ({ id: c.id, rig: !!c.cv, near: !!c.near })),
      patrol: this.patrol ? { ...this.patrolPose } : null,
    };
  }
  get anchorHint(): { space: SpaceId; id: string } | null {
    return this.space && this.avatar ? { space: this.space.id, id: this.nearestAnchor() } : null;
  }
  private nearestAnchor(): string {
    let best = this.space.anchors[0],
      bd = Infinity;
    for (const a of this.space.anchors) {
      const d = dist(a.at, this.avatar.pos);
      if (d < bd) {
        bd = d;
        best = a;
      }
    }
    return best.id;
  }

  async start(spaceId: SpaceId, anchor: string) {
    this.attach();
    await this.enter(spaceId, anchor);
    this.last = performance.now();
    const loop = (now: number) => {
      if (this.dead) return;
      this.frame(now);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }
  /** Load a space and place the avatar on one of its named anchors (an unknown or unreachable anchor falls back to the nearest walkable point). */
  async enter(id: SpaceId, anchorId: string) {
    const gen = ++this.gen;
    this.loading = true;
    const sp = SPACES[id],
      hero = this.o.avatar,
      appearance = this.o.appearance,
      keep = new Set<string>(),
      live = () => !this.dead && gen === this.gen;
    const U = (u: string) => {
      keep.add(u);
      return u;
    };
    const [plate, portal, hole, host, swirl, fam, ...decor] = await Promise.all([
      loadImage(U(nexusArt(`${sp.id}.webp`))),
      sp.portal ? loadImage(U(nexusArt(`portal-${sp.id}.webp`))) : null,
      sp.portal ? loadImage(U(nexusArt(`portal-${sp.id}-hole.webp`))) : null,
      sp.host ? loadImage(U(nexusArt(`host-${sp.host.id}.webp`))) : null,
      loadImage(U(nexusArt('swirl.webp'))),
      loadFamiliar(hero, appearance),
      ...sp.decor.map(d => loadImage(U(nexusArt(`decor-${sp.id}-${d.cell}.webp`)))),
    ]);
    const layerImgs = await Promise.all(LAYERS[sp.id].map(L => loadImage(U(nexusArt(layerUrl(L))))));
    const momentNames = MOMENT_ART[sp.id] ?? [],
      momentImgs = await Promise.all(momentNames.map(n => loadImage(U(nexusArt(`p05c/${n}.webp`)))));
    if (!live()) return;
    const set = (h: AvatarId, form: number) => {
      for (const u of heroUrls(h, form)) keep.add(u);
      keep.add(artUrl(`${h}/south/manifest.json`));
    };
    set(hero, appearance);
    const res = this.residentHero(sp.id);
    if (res) set(res, 0);
    const [mine, theirs] = await Promise.all([loadHero(hero, appearance), res ? loadHero(res, 0) : null]);
    if (!live()) return;
    const heroes = new Map<string, HeroSet>();
    heroes.set(hero, mine);
    if (res && theirs) heroes.set(res, theirs);
    // sheets are not manifest URLs: keep every sheet image of the loaded heroes
    for (const hs of heroes.values())
      for (const d of Object.values(hs)) for (const c of [d.Idle, d.Run, d.Walk, d.Greet]) if (c) keep.add(c.img.src);
    const creatures: typeof this.creatures = [];
    if (sp.id === 'beasts') await this.loadCreatures(keep, creatures);
    if (!live()) return;
    this.heroes = heroes;
    this.layers = layerImgs;
    this.frontFade.clear();
    this.momentArt = new Map(momentNames.flatMap((n, i) => (momentImgs[i] ? [[n, momentImgs[i]!] as const] : [])));
    keep.add(artUrl('fam/manifest.json'));
    if (fam) keep.add(fam.img.src);
    this.space = sp;
    this.nav = new NavGrid({ w: W, h: H, walk: sp.walk, block: sp.block });
    this.plate = plate;
    this.portal = portal;
    this.hole = hole;
    this.host = host;
    this.swirl = swirl;
    this.decor = decor;
    this.famSheet = fam;
    const a = anchorOf(sp, anchorId);
    this.avatar ? this.avatar.setNav(this.nav, a.at, a.face) : (this.avatar = new Avatar(this.nav, a.at, a.face));
    this.fam ? this.fam.setNav(this.nav, [a.at[0] - 40, a.at[1] + 24]) : (this.fam = new Follower(this.nav, [a.at[0] - 40, a.at[1] + 24]));
    this.loco.reset(this.avatar.pos);
    this.patrolLoco.reset();
    this.talking = null;
    this.hostAttn = 0;
    this.hostNear = false;
    this.hostGreet = 9;
    this.famVel = [0, 0];
    this.patrol = res && sp.heroPost ? new Patroller(this.nav, sp.heroPost.path, sp.heroPost.dwell, 1) : null;
    this.patrolHero = res;
    this.creatures = creatures;
    // the shared creature renderer is held only while posed visitors stand here; leaving the Sanctuary releases its GPU and image memory
    if (creatures.some(c => c.cv) && this.rig) this.rigLease ??= this.rig.acquireRigs();
    else {
      this.rigLease?.();
      this.rigLease = null;
    }
    this.fx = [];
    this.sparks = [];
    this.near = null;
    this.nearPortal = null;
    this.cooldown = 1.1;
    this.energy = null;
    prune(keep);
    this.snapCamera();
    this.loading = false;
    this.o.onReady(sp);
  }
  private residentHero(id: SpaceId): AvatarId | null {
    const post = SPACES[id].heroPost;
    return post && post.hero !== this.o.avatar ? post.hero : null;
  }
  private async loadCreatures(keep: Set<string>, into: typeof this.creatures) {
    const slots: Pt[] = [
      [520, 700],
      [340, 790],
      [700, 820],
      [1250, 690],
    ]; // all four stand clear of the Bond shrine
    const ids = this.o.beastIds.filter(i => /^[a-z_]{2,24}$/.test(i)).slice(0, 4);
    // the articulated presentation is loaded only when there is a visitor to pose, as its own chunk, and never in reduced effects
    const [imgs, rig] = await Promise.all([
      Promise.all(ids.map(i => loadImage(artUrl(`beasts/sp/${i}.webp`)))),
      ids.length && !this.o.reduced ? import('../../beasts/rig/RigCreature').catch(() => null) : null,
    ]);
    if (rig) this.rig = rig;
    imgs.forEach((img, i) => {
      if (img) {
        keep.add(img.src);
        into.push({
          img,
          at: slots[i],
          phase: i * 1.7,
          id: ids[i],
          hop: 0,
          cv: rig?.hasRig(ids[i]) ? document.createElement('canvas') : null,
        });
      }
    });
  }

  // ---- input -------------------------------------------------------------------------------------------------------------------------------------
  private attach() {
    const c = this.o.canvas;
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(c);
    this.resize();
    window.addEventListener('keydown', this.kd);
    window.addEventListener('keyup', this.ku);
    window.addEventListener('blur', this.blur);
    document.addEventListener('visibilitychange', this.vis);
    c.addEventListener('pointerdown', this.pd);
  }
  private kd = (e: KeyboardEvent) => {
    if (this.frozen || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target as HTMLElement | null;
    if (t && /^(INPUT|SELECT|TEXTAREA|BUTTON)$/.test(t.tagName) && (e.key === ' ' || e.key === 'Enter')) return;
    if (MOVE_KEYS.has(e.code)) {
      this.keys.add(e.code);
      e.preventDefault();
    }
  };
  private ku = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };
  private blur = () => {
    this.keys.clear();
    this.pad = [0, 0];
    this.padSprint = false;
  };
  private vis = () => {
    if (document.hidden) {
      this.blur();
      this.avatar?.stop();
    } else this.last = performance.now();
  };
  private pd = (e: PointerEvent) => {
    if (this.frozen || this.loading || e.button !== 0) return;
    const p = this.toWorld(e.clientX, e.clientY);
    const hit = this.targets().find(t => dist(t.at, p) < 80);
    if (hit && this.near?.id === hit.id) {
      this.o.onTarget(this.near);
      return;
    }
    this.avatar.walkTo(p);
  };
  setPad(x: number, y: number, sprint: boolean) {
    this.pad = [x, y];
    this.padSprint = sprint;
  }
  setFrozen(f: boolean) {
    this.frozen = f;
    this.avatar && (this.avatar.frozen = f);
    if (f) this.keys.clear();
    else this.talking = null;
  }
  setFamiliarHidden(h: boolean) {
    this.o.hideFamiliar = h;
  }
  setReduced(r: boolean) {
    this.o.reduced = r;
  }
  setStatuses(s: Record<GameId, DistrictStatus>) {
    this.o.statuses = s;
  }
  private intent(): Intent {
    const k = this.keys;
    let x = (k.has('ArrowRight') || k.has('KeyD') ? 1 : 0) - (k.has('ArrowLeft') || k.has('KeyA') ? 1 : 0),
      y = (k.has('ArrowDown') || k.has('KeyS') ? 1 : 0) - (k.has('ArrowUp') || k.has('KeyW') ? 1 : 0);
    if (!x && !y) {
      x = this.pad[0];
      y = this.pad[1];
    }
    return { x, y, sprint: k.has('ShiftLeft') || k.has('ShiftRight') || this.padSprint };
  }
  /** The thing the E / A button would use right now. */
  interactTarget(): Target | null {
    return this.near;
  }
  greetFamiliar() {
    if (this.o.hideFamiliar || dist(this.fam.pos, this.avatar.pos) > 190) return false;
    this.fam.react();
    this.greetGesture();
    this.greetGesture();
    this.o.onFamiliar();
    this.burst(this.fam.pos[0], this.fam.pos[1] - 40, '#ffe9a8', 10);
    return true;
  }
  playMoment(id: MomentId, at: Pt) {
    this.fx.push({ kind: id, at, t: 0, dur: id === 'routemap' ? 3.2 : id === 'compass' ? 2.6 : 2.2, seed: this.fx.length + 1 });
    if (id === 'creature')
      for (const c of this.creatures) {
        c.hop = 1;
        c.greetAt = this.time;
      }
    if (id === 'altar') this.burst(at[0], at[1] - 60, '#ff8a4a', 26);
    if (id === 'gravity') this.burst(at[0], at[1] - 70, '#ffd36a', 22);
  }
  /** Teleport within the city to a named anchor (fast travel); never launches a game. */
  teleport(space: SpaceId, anchor: string) {
    void this.enter(space, anchor);
  }
  recenter(avatar?: AvatarId, appearance?: number) {
    if (avatar) this.o.avatar = avatar;
    if (appearance !== undefined) this.o.appearance = appearance;
    void this.enter(this.space.id, this.nearestAnchor());
  }

  // ---- geometry ----------------------------------------------------------------------------------------------------------------------------------
  private resize() {
    const c = this.o.canvas,
      r = c.getBoundingClientRect();
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.vw = Math.max(1, r.width);
    this.vh = Math.max(1, r.height);
    c.width = Math.round(this.vw * this.dpr);
    c.height = Math.round(this.vh * this.dpr);
  }
  private get zoom() {
    return (this.o.reduced ? 1.0 : 1.1) * this.zoomBoost;
  }
  private fitScale() {
    return Math.max(this.vw / W, this.vh / H) * this.zoom;
  }
  private camTarget(): Pt {
    const s = this.fitScale(),
      hw = this.vw / s / 2,
      hh = this.vh / s / 2;
    return [clamp(this.avatar.pos[0], hw, W - hw), clamp(this.avatar.pos[1] - 120, hh, H - hh)];
  }
  private snapCamera() {
    this.scale = this.fitScale();
    this.cam = this.camTarget();
  }
  toWorld(cx: number, cy: number): Pt {
    const r = this.o.canvas.getBoundingClientRect();
    return [(cx - r.left - this.vw / 2) / this.scale + this.cam[0], (cy - r.top - this.vh / 2) / this.scale + this.cam[1]];
  }
  toScreen(p: Pt): Pt {
    return [(p[0] - this.cam[0]) * this.scale + this.vw / 2, (p[1] - this.cam[1]) * this.scale + this.vh / 2];
  }
  private targets(): Target[] {
    const sp = this.space,
      out: Target[] = [];
    if (sp.portal) out.push({ kind: 'portal', id: sp.portal.game, label: GAMES[sp.portal.game].title, at: sp.portal.spot });
    if (sp.host) out.push({ kind: 'host', id: sp.host.id, label: `Talk to ${sp.host.name}`, at: [sp.host.at[0], sp.host.at[1] + 20] });
    if (this.patrol && this.patrolHero)
      out.push({
        kind: 'hero',
        id: this.patrolHero,
        label: `Talk to ${this.patrolHero[0].toUpperCase()}${this.patrolHero.slice(1)}`,
        at: this.patrol.pos,
      });
    for (const s of sp.spots) out.push({ kind: 'spot', id: s.id, label: s.label, at: s.at });
    for (const c of this.creatures) out.push({ kind: 'creature', id: c.id, label: 'Greet the creature', at: c.at });
    return out;
  }
  private radius(t: Target): number {
    const sp = this.space;
    return t.kind === 'portal'
      ? sp.portal!.r
      : t.kind === 'host'
        ? sp.host!.r
        : t.kind === 'hero'
          ? 96
          : t.kind === 'creature'
            ? 90
            : (sp.spots.find(s => s.id === t.id)?.r ?? 80);
  }

  // ---- frame -------------------------------------------------------------------------------------------------------------------------------------
  private frame(now: number) {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    if (document.hidden || this.loading) return;
    this.time += dt;
    if (!this.frozen) {
      if (this.avatar.update(dt, this.intent())) this.o.onStep();
      else if (this.frozen) this.avatar.update(dt, { x: 0, y: 0, sprint: false });
    } else this.avatar.update(dt, { x: 0, y: 0, sprint: false });
    const fp: Pt = [this.fam.pos[0], this.fam.pos[1]];
    if (this.fam.update(dt, this.avatar.pos, this.avatar.face) && !this.o.hideFamiliar) {
      this.o.onFamiliar();
      this.famWarp(fp);
    } else {
      const vx = (this.fam.pos[0] - fp[0]) / Math.max(dt, 1e-3),
        vy = (this.fam.pos[1] - fp[1]) / Math.max(dt, 1e-3),
        k = 1 - Math.exp(-8 * dt);
      this.famVel = [this.famVel[0] + (vx - this.famVel[0]) * k, this.famVel[1] + (vy - this.famVel[1]) * k];
      this.famDist += Math.hypot(this.fam.pos[0] - fp[0], this.fam.pos[1] - fp[1]);
    }
    this.cooldown = Math.max(0, this.cooldown - dt);
    const heroTarget = this.patrol && dist(this.patrol.pos, this.avatar.pos) < 150 ? this.avatar.pos : null;
    this.patrol?.update(dt, heroTarget);
    // a creature notices the avatar arriving (one greeting hop) and leans toward it while it stays close
    this.rigTick++;
    for (const c of this.creatures) {
      const close = dist(c.at, this.avatar.pos) < 170;
      if (close && !c.near) {
        c.hop = Math.max(c.hop, 0.55);
        c.greetAt = this.time;
      }
      c.near = close;
      c.lean = (c.lean ?? 0) + ((close ? 1 : 0) - (c.lean ?? 0)) * (1 - Math.exp(-3 * dt));
      c.hop = Math.max(0, c.hop - dt * 0.6);
    }
    this.pose = this.loco.update(
      dt,
      this.avatar.pos,
      this.avatar.face,
      Math.hypot(this.avatar.vel[0], this.avatar.vel[1]),
      this.avatar.sprinting,
      this.clips(this.o.avatar, this.avatar.face),
    );
    if (this.patrol && this.patrolHero)
      this.patrolPose = this.patrolLoco.update(
        dt,
        this.patrol.pos,
        this.patrol.face,
        this.patrol.moving ? 92 : 0,
        false,
        this.clips(this.patrolHero, this.patrol.face),
      );
    this.talkT = this.talking ? this.talkT + dt : 0;
    // nearest interactable within its radius
    let best: Target | null = null,
      bd = Infinity;
    for (const t of this.targets()) {
      const d = dist(t.at, this.avatar.pos);
      if (d < this.radius(t) && d < bd) {
        bd = d;
        best = t;
      }
    }
    if ((best?.id ?? null) !== (this.near?.id ?? null)) {
      this.near = best;
      this.o.onTarget(best);
      const g = best?.kind === 'portal' ? (best.id as GameId) : null;
      if (g !== this.nearPortal) {
        this.nearPortal = g;
        this.o.onNearPortal(g);
      }
      if (best && best.kind !== 'portal') this.fam.react();
    }
    if (!this.frozen && !this.cooldown)
      for (const x of this.space.exits)
        if (dist(x.at, this.avatar.pos) < x.r * 0.62) {
          this.cooldown = 3;
          this.o.onTravel(x.to, x.arrive);
          break;
        }
    const ts = this.fitScale();
    this.scale += (ts - this.scale) * (this.o.reduced ? 1 : 1 - Math.exp(-5 * dt));
    const ct = this.camTarget(),
      k = this.o.reduced ? 1 : 1 - Math.exp(-4.5 * dt);
    this.cam = [this.cam[0] + (ct[0] - this.cam[0]) * k, this.cam[1] + (ct[1] - this.cam[1]) * k];
    this.fx = this.fx.filter(f => (f.t += dt) < f.dur);
    this.stepSparks(dt);
    this.draw(dt);
    this.placePrompt();
  }
  private placePrompt() {
    const el = this.o.prompt;
    if (!el) return;
    const t = this.near;
    if (!t || this.frozen) {
      el.style.opacity = '0';
      return;
    }
    const [sx, sy] = this.toScreen(
      t.kind === 'portal'
        ? [this.space.portal!.at[0], this.space.portal!.at[1] - this.space.portal!.h - 8]
        : [t.at[0], t.at[1] - (t.kind === 'host' ? 200 : t.kind === 'hero' ? 160 : 110)],
    );
    if (this.promptW === 0 || el.dataset.for !== t.id) {
      el.dataset.for = t.id;
      this.promptW = el.offsetWidth;
      this.promptH = el.offsetHeight;
    }
    const hw = this.promptW / 2 + 8,
      cx = Math.min(Math.max(sx, hw), Math.max(hw, this.vw - hw)),
      cy = Math.min(Math.max(sy, this.promptH + 64), this.vh - 56);
    el.style.opacity = '1';
    el.style.transform = `translate(${Math.round(cx)}px, ${Math.round(cy)}px) translate(-50%, -100%)`;
  }
  private burst(x: number, y: number, color: string, n: number) {
    n = Math.min(n, MAX_SPARKS - this.sparks.length);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + this.seeds[i % 64],
        s = 40 + this.seeds[(i * 7) % 64] * 120;
      this.sparks.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s - 60,
        life: 0,
        max: 0.8 + this.seeds[(i * 3) % 64] * 0.7,
        s: 2 + this.seeds[(i * 5) % 64] * 3,
        c: i % 4 ? color : '#fff4d8',
      });
    }
  }
  private stepSparks(dt: number) {
    this.sparks = this.sparks.filter(p => (p.life += dt) < p.max);
    for (const p of this.sparks) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 120 * dt;
    }
  }

  // ---- drawing -----------------------------------------------------------------------------------------------------------------------------------
  private draw(dt: number) {
    const g = this.ctx,
      sp = this.space,
      t = this.time,
      S = this.scale * this.dpr,
      ax = this.accent();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#070912';
    g.fillRect(0, 0, g.canvas.width, g.canvas.height);
    g.setTransform(S, 0, 0, S, (this.vw / 2 - this.cam[0] * this.scale) * this.dpr, (this.vh / 2 - this.cam[1] * this.scale) * this.dpr);
    g.imageSmoothingQuality = 'high';
    if (this.plate) g.drawImage(this.plate, 0, 0, W, H);
    else {
      g.fillStyle = '#10142a';
      g.fillRect(0, 0, W, H);
    }
    this.drawLayers(g, 'back', t);
    this.groundFx(g, t, ax);
    this.drawLayers(g, 'ground', t);
    for (const d of sp.decor) if (d.sky) this.drawDecor(g, d, t);
    this.skyFx(g, t, ax);
    // depth-sorted scene
    const items: { y: number; draw: () => void }[] = [];
    if (sp.portal) items.push({ y: sp.portal.at[1], draw: () => this.drawPortal(g, t, ax) });
    sp.decor.forEach(d => {
      if (!d.sky) items.push({ y: d.at[1], draw: () => this.drawDecor(g, d, t) });
    });
    if (sp.host && this.host) items.push({ y: sp.host.at[1], draw: () => this.drawHost(g, t, dt) });
    for (const c of this.creatures) items.push({ y: c.at[1], draw: () => this.drawCreature(g, c, t) });
    if (this.patrol && this.patrolHero)
      items.push({
        y: this.patrol.pos[1],
        draw: () => this.drawHeroAt(g, this.patrolHero!, this.patrol!.pos, this.patrol!.face, this.patrolPose),
      });
    items.push({ y: this.avatar.pos[1], draw: () => this.drawHeroAt(g, this.o.avatar, this.avatar.pos, this.avatar.face, this.pose) });
    if (!this.o.hideFamiliar && this.famSheet) items.push({ y: this.fam.pos[1] + 1, draw: () => this.drawFam(g, t) });
    LAYERS[sp.id].forEach((L, i) => {
      const im = this.layers[i];
      if (L.cls !== 'sort' || !im || (L.calm === 'hide' && this.o.reduced)) return;
      let y = L.sortY ?? L.at[1];
      if (L.motion?.kind === 'orbit') y += orbitAt(L.motion, L.at[0], L.at[1], t, this.o.reduced).depth > 0 ? 1 : -1;
      items.push({ y, draw: () => drawLayer(g, L, im, t, this.actOf(L), this.o.reduced) });
    });
    items.sort((a, b) => a.y - b.y);
    for (const i of items) i.draw();
    this.drawLayers(g, 'glow', t);
    this.drawFront(g, t);
    this.exitMarkers(g, t);
    this.momentFx(g);
    this.topFx(g, t, ax);
    this.drawSparks(g);
    if (!this.o.reduced) {
      if (!this.vignette) {
        this.vignette = g.createRadialGradient(W / 2, H / 2, H * 0.55, W / 2, H / 2, H * 1.05);
        this.vignette.addColorStop(0, 'rgba(0,0,0,0)');
        this.vignette.addColorStop(1, 'rgba(4,6,16,.38)');
      }
      g.fillStyle = this.vignette;
      g.fillRect(0, 0, W, H);
    }
  }
  /** how strongly a layer's moment is playing right now (0..1, a rise-and-fall envelope) */
  private actOf(L: LayerDef): number {
    if (!L.moment) return 0;
    let a = 0;
    for (const f of this.fx) if (f.kind === L.moment) a = Math.max(a, Math.sin(Math.min(1, f.t / f.dur) * Math.PI));
    return a;
  }
  private drawLayers(g: CanvasRenderingContext2D, cls: LayerDef['cls'], t: number) {
    LAYERS[this.space.id].forEach((L, i) => {
      const im = this.layers[i];
      if (L.cls === cls && im && !(L.calm === 'hide' && this.o.reduced)) {
        drawLayer(g, L, im, t, this.actOf(L), this.o.reduced);
        if (L.screen) this.drawScreen(g, L, im, t);
      }
    });
  }
  /** a layer's screen shows the district's real status (the same label and detail as its launch panel), never an invented score */
  private drawScreen(g: CanvasRenderingContext2D, L: LayerDef, im: HTMLImageElement, t: number) {
    const game = this.space.portal?.game,
      s = game ? this.o.statuses[game] : null;
    if (!s || !L.screen) return;
    const w = im.width * (L.h / im.height),
      x = L.at[0] - w / 2,
      y = L.at[1] - L.h,
      [a, b, c, d] = L.screen,
      sx = x + a * w,
      sy = y + b * L.h,
      sw = (c - a) * w,
      sh = (d - b) * L.h,
      cx = sx + sw / 2;
    g.save();
    g.beginPath();
    g.rect(sx, sy, sw, sh);
    g.clip();
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const fit = (text: string, size: number, weight: number) => {
      let px = size;
      g.font = `${weight} ${px}px ${UI_FONT}`;
      while (px > 7 && g.measureText(text).width > sw - 14) {
        px -= 1;
        g.font = `${weight} ${px}px ${UI_FONT}`;
      }
    };
    const flick = this.o.reduced ? 1 : 0.92 + 0.08 * Math.sin(t * 2.3);
    g.shadowColor = 'rgba(120,190,255,0.9)';
    g.shadowBlur = 8;
    g.fillStyle = `rgba(236,246,255,${flick})`;
    fit(s.label, 16, 700);
    g.fillText(s.label, cx, sy + sh * 0.38);
    g.shadowBlur = 4;
    g.fillStyle = 'rgba(170,205,255,0.92)';
    fit(s.detail, 11, 500);
    g.fillText(s.detail, cx, sy + sh * 0.72);
    g.restore();
  }
  /** foreground occluders: fade toward 35 % while the avatar (or a target the player is near) is behind them, so the actor and prompts stay readable */
  private drawFront(g: CanvasRenderingContext2D, t: number) {
    const [ax, ay] = this.avatar.pos,
      nt = this.near?.at;
    LAYERS[this.space.id].forEach((L, i) => {
      const im = this.layers[i];
      if (L.cls !== 'front' || !im) return;
      const w = (im.width * L.h) / im.height,
        [px, py] = L.pivot ?? [0.5, 1],
        x0 = L.at[0] - w * px,
        y0 = L.at[1] - L.h * py;
      const inside = (x: number, y: number) => x > x0 - 30 && x < x0 + w + 30 && y - 150 < y0 + L.h && y > y0 - 10;
      const want = inside(ax, ay) || (nt && inside(nt[0], nt[1])) ? 0.35 : 1,
        cur = this.frontFade.get(L.id) ?? want,
        next = cur + (want - cur) * 0.12;
      this.frontFade.set(L.id, next);
      drawLayer(g, L, im, t, this.actOf(L), this.o.reduced, next);
    });
  }
  private accent() {
    return this.space.accent;
  }
  private drawDecor(g: CanvasRenderingContext2D, d: DecorDef, t: number) {
    const img = this.decor[this.space.decor.indexOf(d)];
    if (!img) return;
    const calm = this.o.reduced,
      k = d.h / img.height,
      w = img.width * k,
      ph = d.phase ?? 0;
    if (d.motion) {
      if (!d.sky) {
        g.fillStyle = 'rgba(0,0,0,.28)';
        g.beginPath();
        g.ellipse(d.at[0], d.at[1] + 2, w * 0.42, 9, 0, 0, Math.PI * 2);
        g.fill();
      }
      drawLayer(
        g,
        { id: `${this.space.id}-decor-${d.cell}`, img: '', at: d.at, h: d.h, cls: 'sort', motion: d.motion, flip: d.flip, pivot: d.pivot },
        img,
        t,
        0,
        calm,
      );
      return;
    }
    g.save();
    g.translate(d.at[0], d.at[1]);
    if (d.anim === 'bob') g.translate(0, calm ? 0 : Math.sin(t * 1.2 + ph + d.at[0]) * 7);
    if (d.anim === 'orbit' && !calm) {
      const a = t * 0.35 + ph;
      g.translate(Math.cos(a) * 150, Math.sin(a) * 26);
    }
    if (d.sky) {
      g.globalAlpha = 0.95;
    }
    if (d.anim === 'sway' && !calm) g.transform(1, 0, Math.sin(t * 1.4 + d.at[0] * 0.01) * 0.045, 1, 0, 0);
    if (d.anim === 'pulse' || d.anim === 'flicker') {
      const glow =
        d.anim === 'flicker' ? 0.5 + 0.5 * Math.sin(t * 9 + d.at[0]) * Math.sin(t * 5.3) : 0.5 + 0.5 * Math.sin(t * 1.8 + d.at[0]);
      g.shadowColor = rgba(this.accent(), calm ? 0.3 : 0.2 + glow * 0.5);
      g.shadowBlur = 26;
    }
    if (d.flip) g.scale(-1, 1);
    if (!d.sky) {
      g.fillStyle = 'rgba(0,0,0,.28)';
      g.beginPath();
      g.ellipse(0, 2, w * 0.42, 9, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.drawImage(img, -w / 2, -d.h, w, d.h);
    g.restore();
  }
  /** A host is one painted still, posed as a two-piece puppet split at the neck: it breathes and shifts its weight at rest, bows its head when the
   *  player steps up, leans and looks toward them while they are near, and nods in speech rhythm while a conversation with it is open. */
  private drawHost(g: CanvasRenderingContext2D, t: number, dt: number) {
    const h = this.space.host!,
      im = this.host!,
      k = h.h / im.height,
      w = im.width * k,
      calm = this.o.reduced,
      near = !!this.near && this.near.id === h.id,
      talk = this.talking === h.id;
    if (near && !this.hostNear) this.hostGreet = 0;
    this.hostNear = near;
    this.hostGreet += dt;
    this.hostAttn += ((near || talk ? 1 : 0) - this.hostAttn) * (1 - Math.exp(-4 * dt));
    const side = Math.sign(this.avatar.pos[0] - h.at[0]) || -1,
      a = this.hostAttn,
      breathe = calm ? 0 : Math.sin(t * 1.6 + h.at[0]) * 0.012;
    const bow = calm ? 0 : Math.sin(Math.min(1, this.hostGreet / 0.75) * Math.PI),
      speech = talk && !calm ? Math.max(0, Math.sin(this.talkT * 1.9)) : 0;
    const lean = calm ? 0 : side * a * 0.022 + Math.sin(t * 0.5 + h.at[0]) * 0.006;
    const headRot = calm
        ? 0
        : (side * a * 2.2 + Math.sin(t * 0.37 + h.at[1]) * 0.7 + speech * Math.sin(this.talkT * 7.5) * 1.6) * (Math.PI / 180),
      headDip = calm ? 0 : bow * 3.2 + speech * Math.abs(Math.sin(this.talkT * 7.5)) * 1.2;
    g.save();
    g.translate(h.at[0], h.at[1]);
    g.fillStyle = 'rgba(0,0,0,.34)';
    g.beginPath();
    g.ellipse(lean * 60, 3, w * 0.34, 10, 0, 0, Math.PI * 2);
    g.fill();
    if (near) {
      g.shadowColor = rgba(this.accent(), 0.8);
      g.shadowBlur = 24;
    }
    g.transform(1, 0, -lean, 1, 0, 0);
    g.scale(1 + breathe * 0.3, 1 + breathe);
    const neck = HOST_NECK * im.height,
      top = h.h * HOST_NECK;
    g.drawImage(im, 0, neck - 2, im.width, im.height - neck + 2, -w / 2, -h.h + top - 2 * k, w, h.h - top + 2 * k);
    g.translate(0, -h.h + top + headDip);
    g.rotate(headRot);
    g.drawImage(im, 0, 0, im.width, neck + 3, -w / 2, -top, w, top + 3 * k);
    g.restore();
  }
  /** a creature still: breathes, sniffs the air in two quick dips every few seconds, hops when greeted, and leans toward a close avatar */
  private drawCreature(g: CanvasRenderingContext2D, c: Visitor, t: number) {
    const h = 112,
      k = h / c.img.height,
      w = c.img.width * k,
      calm = this.o.reduced,
      toward = this.avatar.pos[0] < c.at[0] ? 1 : -1;
    // articulated: tail, wings, head and limbs bend on the shared rig (idle, and a flourish when greeted); the still picture is the fallback
    let src: CanvasImageSource = c.img,
      sw = w,
      sh = h;
    if (c.cv && this.rig && !calm) {
      const since = c.greetAt !== undefined ? t - c.greetAt : 99,
        act = since < 1.1 ? 'cast' : 'idle';
      if ((this.rigTick & 1) === 0 || act !== 'idle') {
        if (!this.rig.posedInto(c.cv, c.id, c.img, act, since, t + c.phase, 260)) c.cv = null;
      }
      if (c.cv && c.cv.width) {
        src = c.cv;
        sh = h * (1 + this.rig.RIG_PAD.top);
        sw = (c.cv.width / c.cv.height) * sh;
      }
    }
    const hop = calm ? 0 : Math.abs(Math.sin(t * 5.2 + c.phase)) * 16 * c.hop,
      cyc = (t * 0.27 + c.phase * 0.13) % 1,
      sniff = calm || cyc < 0.86 ? 0 : Math.abs(Math.sin(((cyc - 0.86) / 0.14) * Math.PI * 2)) * 0.035;
    const land = calm ? 0 : Math.max(0, 1 - Math.abs(Math.sin(t * 5.2 + c.phase)) * 6) * c.hop * 0.08,
      lean = calm ? 0 : (c.lean ?? 0) * 0.07;
    g.save();
    g.translate(c.at[0], c.at[1]);
    g.fillStyle = 'rgba(0,0,0,.3)';
    g.beginPath();
    g.ellipse(0, 2, w * 0.4 * (1 - hop / 80), 8 * (1 - hop / 80), 0, 0, Math.PI * 2);
    g.fill();
    g.scale(-toward, 1);
    g.translate(0, -hop);
    g.transform(1, 0, lean, 1, 0, 0);
    const sq = calm ? 1 : 1 + Math.sin(t * 3 + c.phase) * 0.015 - sniff - land;
    g.scale(1 / sq, sq);
    g.drawImage(src, -sw / 2, -sh, sw, sh);
    g.restore();
  }
  /** the clips one hero has in one facing, for Locomotion (null while its sheets are missing) */
  private clips(hero: AvatarId, face: Dir): ClipSet | null {
    const d = this.heroes.get(hero)?.[face];
    return d?.Idle && d.Run ? { Idle: d.Idle, Run: d.Run, Walk: d.Walk, Greet: d.Greet } : null;
  }
  /** the avatar acknowledges what it just interacted with (Victory where the form has one, otherwise a settle from rest) */
  greetGesture() {
    const c = this.clips(this.o.avatar, this.avatar.face);
    if (c) this.loco.greet(c);
  }
  /** a host or hero the player is talking to: it turns to the avatar and talks until the conversation closes */
  beginTalk(id: string) {
    this.talking = id;
    this.talkT = 0;
  }
  private drawHeroAt(g: CanvasRenderingContext2D, hero: AvatarId, p: Pt, face: Dir, pose: Pose) {
    const d = this.heroes.get(hero)?.[face];
    const s = HERO_SCALE * depth(p[1]);
    g.save();
    // contact shadow: tighter while a foot is planted under the body, wider in the passing frames of the gait
    const swing = pose.clip === 'Walk' || pose.clip === 'Run' ? Math.abs(Math.sin((pose.frame / 8) * Math.PI * 2)) : 0;
    g.fillStyle = 'rgba(0,0,0,.36)';
    g.beginPath();
    g.ellipse(p[0], p[1] + 1, (34 + swing * 4) * s, (10 - swing * 1.5) * s, 0, 0, Math.PI * 2);
    g.fill();
    const c = (d && d[pose.clip]) ?? d?.Idle;
    if (c) drawFrame(g, c, Math.min(pose.frame, c.frames - 1), p[0], p[1], s);
    else {
      g.fillStyle = '#ccd';
      g.fillRect(p[0] - 18, p[1] - 90, 36, 90);
    }
    g.restore();
  }
  /** the companion was left far behind and rejoins: a fading wisp where it was, a bloom where it lands (the ring is drawn with it) */
  private famWarp(from: Pt) {
    if (this.o.hideFamiliar || this.o.reduced) return;
    const c = this.accent();
    this.burst(from[0], from[1] - 40, c, 14);
    this.burst(this.fam.pos[0], this.fam.pos[1] - 40, c, 22);
    this.famVel = [0, 0];
  }
  private drawFam(g: CanvasRenderingContext2D, t: number) {
    const f = this.famSheet!,
      art = famArt(this.o.avatar),
      M = famMotion(art),
      calm = this.o.reduced,
      sp = Math.hypot(this.famVel[0], this.famVel[1]),
      go = Math.min(1, sp / 260);
    const fr =
      this.fam.state === 'react'
        ? FAM_FRAMES.react[Math.floor(t * 8) % 3]
        : this.fam.state === 'move'
          ? FAM_FRAMES.move[Math.floor(t * M.flap * (0.7 + go * 0.5)) % 4]
          : FAM_FRAMES.idle[Math.floor(t * 6) % 4];
    // a trotting companion bounces with distance covered (two hops per 90 px); fliers bob on their own wingbeat and dip as they speed up
    const trot = M.trot ? Math.abs(Math.sin((this.famDist / 90) * Math.PI)) * 7 * go : 0,
      bob = M.trot ? 0 : Math.sin(t * M.rate) * M.bob * (1 - go * 0.5) - go * 6;
    const s = depth(this.fam.pos[1]) * (this.fam.catchUp > 0 && !calm ? 1 - this.fam.catchUp * 0.45 : 1),
      hover = famHover(art) * s + (calm ? 0 : bob + trot),
      bank = calm ? 0 : clamp(this.famVel[0] / 300, -1, 1) * M.bank;
    g.save();
    g.fillStyle = 'rgba(0,0,0,.28)';
    const sh = 1 - Math.min(0.45, hover / 260);
    g.beginPath();
    g.ellipse(this.fam.pos[0], this.fam.pos[1] + 2, 30 * s * sh, 8 * s * sh, 0, 0, Math.PI * 2);
    g.fill();
    if (M.ember && !calm && go > 0.3 && this.sparks.length < MAX_SPARKS - 4 && Math.random() < go * 0.5)
      this.sparks.push({
        x: this.fam.pos[0] - this.famVel[0] * 0.05,
        y: this.fam.pos[1] - hover - 20,
        vx: -this.famVel[0] * 0.15,
        vy: -20,
        life: 0,
        max: 0.6,
        s: 2.2,
        c: '#ffb45a',
      });
    if (this.fam.catchUp > 0) {
      g.globalCompositeOperation = 'lighter';
      const r = (0.6 - this.fam.catchUp) * 160 + 20;
      g.strokeStyle = rgba(this.accent(), this.fam.catchUp / 0.6);
      g.lineWidth = 3;
      g.beginPath();
      g.arc(this.fam.pos[0], this.fam.pos[1] - hover, r, 0, Math.PI * 2);
      g.stroke();
      g.globalCompositeOperation = 'source-over';
    }
    if (bank) {
      g.translate(this.fam.pos[0], this.fam.pos[1] - hover);
      g.rotate(bank);
      g.translate(-this.fam.pos[0], -(this.fam.pos[1] - hover));
    }
    drawFamiliar(g, f, art, fr, this.fam.pos[0], this.fam.pos[1] - hover, s * 0.92, this.fam.flip);
    g.restore();
  }
  private drawPortal(g: CanvasRenderingContext2D, t: number, ax: string) {
    const p = this.space.portal!,
      img = this.portal;
    if (!img) return;
    const k = p.h / img.height,
      w = img.width * k,
      [bx, by] = p.at,
      near = this.nearPortal === p.game;
    this.portalGlow += ((near ? 1 : 0) - this.portalGlow) * 0.08;
    g.save();
    g.fillStyle = 'rgba(0,0,0,.3)';
    g.beginPath();
    g.ellipse(bx, by + 4, w * 0.46, 16, 0, 0, Math.PI * 2);
    g.fill();
    // aperture energy: a swirl and a pulsing core, clipped to the gateway's see-through opening
    if (this.hole && this.swirl) {
      const ow = Math.round(img.width / 2),
        oh = Math.round(img.height / 2);
      if (!this.energy || this.energy.width !== ow) {
        this.energy = document.createElement('canvas');
        this.energy.width = ow;
        this.energy.height = oh;
      }
      const e = this.energy.getContext('2d')!;
      e.globalCompositeOperation = 'source-over';
      e.clearRect(0, 0, ow, oh);
      const gr = e.createRadialGradient(ow / 2, oh * 0.55, 8, ow / 2, oh * 0.55, ow * 0.55);
      const a = 0.55 + this.portalGlow * 0.4 + (this.o.reduced ? 0 : Math.sin(t * 1.7) * 0.08);
      gr.addColorStop(0, rgba('#ffffff', a));
      gr.addColorStop(0.35, rgba(ax, a * 0.9));
      gr.addColorStop(1, rgba(ax, 0.12));
      e.fillStyle = gr;
      e.fillRect(0, 0, ow, oh);
      e.globalCompositeOperation = 'lighter';
      const sw = ow * 1.5;
      e.save();
      e.translate(ow / 2, oh * 0.55);
      e.rotate(this.o.reduced ? 0.4 : t * (0.35 + this.portalGlow * 0.6));
      e.globalAlpha = 0.55 + this.portalGlow * 0.35;
      e.drawImage(this.swirl, -sw / 2, -sw / 2, sw, sw);
      e.rotate(-t * 0.9);
      e.globalAlpha = 0.3;
      e.drawImage(this.swirl, -sw / 3, -sw / 3, sw / 1.5, sw / 1.5);
      e.restore();
      e.globalCompositeOperation = 'destination-in';
      e.drawImage(this.hole, 0, 0, ow, oh);
      g.drawImage(this.energy, bx - w / 2, by - p.h, w, p.h);
    }
    if (near) {
      g.shadowColor = rgba(ax, 0.9);
      g.shadowBlur = 36 + (this.o.reduced ? 0 : Math.sin(t * 4) * 8);
    }
    g.drawImage(img, bx - w / 2, by - p.h, w, p.h);
    g.restore();
    this.drawReaction(g, t, bx, by, w);
  }
  /** The district's earned decoration: a row of lit or dark lanterns beside the gate, from real (read-only) progress; a preview in ?unlock=all. */
  private drawReaction(g: CanvasRenderingContext2D, t: number, bx: number, by: number, w: number) {
    const game = this.space.portal!.game,
      s = this.o.statuses[game];
    if (!s) return;
    const n = Math.min(s.max, 6),
      left = bx - w * 0.5 - 36;
    for (let i = 0; i < n; i++) {
      const half = Math.ceil(n / 2),
        x = i < half ? left - i * 28 : bx + w * 0.5 + 36 + (i - half) * 28,
        y = by - 14;
      const on = i < s.level,
        pulse = this.o.reduced ? 1 : 0.8 + 0.2 * Math.sin(t * 2 + i),
        unreadable = s.state === 'unreadable';
      g.save();
      g.translate(x, y - 12);
      const r = 10;
      g.beginPath();
      g.moveTo(0, -r);
      g.lineTo(r * 0.7, 0);
      g.lineTo(0, r);
      g.lineTo(-r * 0.7, 0);
      g.closePath();
      g.fillStyle = 'rgba(8,10,20,.78)';
      g.fill();
      g.lineWidth = 2;
      g.strokeStyle = on ? '#ffe7a6' : unreadable ? 'rgba(255,120,120,.6)' : 'rgba(190,200,230,.5)';
      g.stroke();
      if (on) {
        g.shadowColor = rgba(this.accent(), 0.95);
        g.shadowBlur = 18 * pulse;
        g.fillStyle = s.state === 'preview' ? '#cdbbff' : '#ffe7a6';
        g.beginPath();
        g.moveTo(0, -r * 0.55);
        g.lineTo(r * 0.38, 0);
        g.lineTo(0, r * 0.55);
        g.lineTo(-r * 0.38, 0);
        g.closePath();
        g.fill();
      }
      g.restore();
    }
  }
  private exitMarkers(g: CanvasRenderingContext2D, t: number) {
    for (const x of this.space.exits) {
      const game = x.to !== 'plaza' ? (x.to as GameId) : null,
        col = game ? GAMES[game].accent : this.space.accent,
        r = x.r,
        pulse = this.o.reduced ? 0.5 : 0.5 + 0.5 * Math.sin(t * 2.2 + x.at[0]);
      g.save();
      g.translate(x.at[0], x.at[1]);
      g.scale(1, 0.34);
      g.globalCompositeOperation = 'lighter';
      const gr = g.createRadialGradient(0, 0, r * 0.1, 0, 0, r * 1.05);
      gr.addColorStop(0, rgba(col, 0.32 + pulse * 0.2));
      gr.addColorStop(0.7, rgba(col, 0.12));
      gr.addColorStop(1, rgba(col, 0));
      g.fillStyle = gr;
      g.beginPath();
      g.arc(0, 0, r * 1.05, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = rgba(col, 0.85);
      g.lineWidth = 5;
      g.setLineDash([22, 14]);
      g.lineDashOffset = this.o.reduced ? 0 : -t * 22;
      g.beginPath();
      g.arc(0, 0, r * 0.78, 0, Math.PI * 2);
      g.stroke();
      g.setLineDash([]);
      g.lineWidth = 3;
      g.beginPath();
      g.arc(0, 0, r * 0.5, 0, Math.PI * 2);
      g.stroke();
      g.restore();
      g.save();
      g.translate(x.at[0], x.at[1] - 10);
      if (game) {
        const im = this.crests.get(game);
        if (im) {
          g.globalAlpha = 0.95;
          g.drawImage(im, -22, -52, 44, 44);
        }
      } else {
        g.fillStyle = rgba(col, 0.9);
        g.font = `600 15px ${UI_FONT}`;
        g.textAlign = 'center';
        g.fillText('PLAZA', 0, -22);
      }
      g.restore();
    }
  }
  crests = new Map<GameId, HTMLImageElement>();
  async loadCrests() {
    await Promise.all(
      (Object.keys(GAMES) as GameId[]).map(async id => {
        const im = await loadImage(nexusArt(`crest-${id}.webp`));
        if (im && !this.dead) this.crests.set(id, im);
      }),
    );
  }

  // ---- ambient mechanisms ---------------------------------------------------------------------------------------------------------------------------
  private groundFx(g: CanvasRenderingContext2D, t: number, ax: string) {
    const A = this.space.ambient,
      calm = this.o.reduced;
    g.save();
    g.globalCompositeOperation = 'lighter';
    if (A.includes('compass')) {
      g.save();
      g.translate(806, 520);
      g.scale(1, 0.3);
      g.rotate(calm ? 0 : t * 0.12);
      g.strokeStyle = rgba('#ffe7a6', 0.28);
      g.lineWidth = 6;
      g.setLineDash([40, 24]);
      g.beginPath();
      g.arc(0, 0, 360, 0, Math.PI * 2);
      g.stroke();
      g.setLineDash([]);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        g.strokeStyle = rgba(ax, 0.2 + 0.12 * Math.sin(t * 1.4 + i));
        g.lineWidth = 4;
        g.beginPath();
        g.moveTo(Math.cos(a) * 60, Math.sin(a) * 60);
        g.lineTo(Math.cos(a) * 360, Math.sin(a) * 360);
        g.stroke();
      }
      g.restore();
    }
    if (A.includes('scan')) {
      const k = calm ? 0.5 : (t * 0.35) % 1;
      g.save();
      g.translate(790, 600);
      g.scale(1, 0.3);
      g.strokeStyle = rgba(ax, (1 - k) * 0.55);
      g.lineWidth = 6;
      g.beginPath();
      g.arc(0, 0, 60 + k * 520, 0, Math.PI * 2);
      g.stroke();
      g.restore();
    }
    if (A.includes('routes')) {
      g.save();
      g.strokeStyle = rgba('#ffe7a6', 0.4);
      g.lineWidth = 5;
      g.setLineDash([10, 18]);
      g.lineDashOffset = calm ? 0 : -t * 30;
      g.beginPath();
      g.moveTo(500, 760);
      g.bezierCurveTo(640, 640, 900, 780, 1080, 620);
      g.bezierCurveTo(1180, 560, 1240, 600, 1330, 540);
      g.stroke();
      g.restore();
    }
    if (A.includes('heat')) {
      const h = g.createLinearGradient(0, 640, 0, H);
      const p = calm ? 0.5 : 0.5 + 0.5 * Math.sin(t * 0.9);
      h.addColorStop(0, 'rgba(255,90,30,0)');
      h.addColorStop(1, `rgba(255,90,30,${0.1 + p * 0.1})`);
      g.fillStyle = h;
      g.fillRect(0, 640, W, H - 640);
    }
    g.restore();
  }
  private skyFx(g: CanvasRenderingContext2D, t: number, ax: string) {
    const A = this.space.ambient,
      calm = this.o.reduced;
    g.save();
    g.globalCompositeOperation = 'lighter';
    if (A.includes('beams') && !calm)
      for (let i = 0; i < 3; i++) {
        const a = Math.sin(t * 0.3 + i * 2.1) * 0.5,
          [x, y0] =
            this.space.id === 'arena'
              ? (
                  [
                    [522, 104],
                    [1365, 46],
                    [1477, 318],
                  ] as const
                )[i]
              : [300 + i * 500, 0];
        g.save();
        g.translate(x, y0);
        g.rotate(a * 0.4);
        const gr = g.createLinearGradient(0, 0, 0, 560);
        gr.addColorStop(0, rgba(ax, 0.16));
        gr.addColorStop(1, rgba(ax, 0));
        g.fillStyle = gr;
        g.beginPath();
        g.moveTo(-18, 0);
        g.lineTo(18, 0);
        g.lineTo(90, 560);
        g.lineTo(-90, 560);
        g.fill();
        g.restore();
      }
    if (A.includes('constellation')) {
      const n = 11,
        pts: Pt[] = [];
      for (let i = 0; i < n; i++) {
        const sx = 160 + ((i * 137) % 1280),
          sy = 90 + ((i * 53) % 250);
        pts.push([sx + (calm ? 0 : Math.sin(t * 0.4 + i) * 14), sy + (calm ? 0 : Math.cos(t * 0.35 + i * 1.3) * 10)]);
      }
      g.strokeStyle = rgba(ax, 0.22);
      g.lineWidth = 1.6;
      for (let i = 0; i < n; i++)
        for (let j = i + 1; j < n; j++)
          if (dist(pts[i], pts[j]) < 300) {
            g.beginPath();
            g.moveTo(pts[i][0], pts[i][1]);
            g.lineTo(pts[j][0], pts[j][1]);
            g.stroke();
          }
      for (const p of pts) {
        g.fillStyle = rgba('#ffffff', 0.7);
        g.beginPath();
        g.arc(p[0], p[1], 3, 0, Math.PI * 2);
        g.fill();
      }
    }
    if (A.includes('mist'))
      for (let i = 0; i < 3; i++) {
        const x = (((calm ? 0 : t * (8 + i * 4)) + i * 620) % (W + 700)) - 350,
          y = 300 + i * 120;
        const gr = g.createRadialGradient(x, y, 20, x, y, 360);
        gr.addColorStop(0, 'rgba(255,255,255,.1)');
        gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr;
        g.save();
        g.translate(0, y);
        g.scale(1, 0.32);
        g.translate(0, -y);
        g.fillRect(x - 380, y - 380, 760, 760);
        g.restore();
      }
    if (A.includes('crowd'))
      for (let i = 0; i < 46; i++) {
        const k = this.seeds[i % 64],
          left = i < 20,
          x = left ? 545 + i * 20 + k * 8 : 1070 + (i - 20) * 16 + k * 8,
          y = (left ? 186 : 166) + (i % 5) * 9 + k * 6,
          f = calm ? 0.5 : 0.5 + 0.5 * Math.sin(t * (2 + this.seeds[i % 64] * 3) + i);
        g.fillStyle = rgba(i % 3 ? '#ffe7a6' : '#9fc4ff', 0.1 + f * 0.35);
        g.fillRect(x, y, 3, 3);
      }
    if (A.includes('orbit') && !calm) {
      g.strokeStyle = rgba('#ffe7a6', 0.25);
      g.lineWidth = 3;
      g.save();
      g.translate(806, 250);
      g.scale(1, 0.18);
      g.rotate(t * 0.1);
      g.beginPath();
      g.arc(0, 0, 220, 0, Math.PI * 2);
      g.stroke();
      g.restore();
    }
    g.restore();
  }
  private topFx(g: CanvasRenderingContext2D, t: number, ax: string) {
    const A = this.space.ambient,
      calm = this.o.reduced,
      n = calm ? 0.35 : 1;
    g.save();
    g.globalCompositeOperation = 'lighter';
    const field = (count: number, f: (i: number, k: number) => void) => {
      for (let i = 0; i < Math.round(count * n); i++) f(i, this.seeds[i % 64]);
    };
    if (A.includes('motes'))
      field(44, (i, k) => {
        const x = (k * W + t * (5 + k * 9) + i * 41) % W,
          y = H * (0.3 + 0.65 * ((k * 3.7 + i * 0.13) % 1)) - (calm ? 0 : t * 6 * (0.4 + k));
        const yy = ((y % H) + H) % H;
        g.fillStyle = rgba(i % 4 ? '#ffffff' : ax, 0.18 + 0.4 * Math.abs(Math.sin(t * (0.6 + k) + i)));
        g.beginPath();
        g.arc(x, yy, 1.6 + k * 2, 0, Math.PI * 2);
        g.fill();
      });
    if (A.includes('embers'))
      field(54, (i, k) => {
        const life = (t * (0.12 + k * 0.1) + k * 5) % 1,
          x = ((k * 977 + i * 83) % W) + Math.sin(t + i) * 22,
          y = H - life * (H * 0.72);
        g.fillStyle = rgba(i % 3 ? '#ff8a3a' : '#ffd08a', (1 - life) * 0.8);
        g.beginPath();
        g.arc(x, y, 1.5 + k * 2.4, 0, Math.PI * 2);
        g.fill();
      });
    if (A.includes('fireflies'))
      field(20, (i, k) => {
        const x = (k * 1400 + 100 + Math.sin(t * 0.3 + i) * 90) % W,
          y = 460 + ((k * 380 + Math.cos(t * 0.4 + i * 2) * 50) % 380),
          p = 0.5 + 0.5 * Math.sin(t * 1.6 + i * 1.9);
        g.fillStyle = rgba('#e8ffb0', 0.15 + p * 0.7);
        g.shadowColor = '#d6ff8a';
        g.shadowBlur = 12;
        g.beginPath();
        g.arc(x, y, 2.4, 0, Math.PI * 2);
        g.fill();
      });
    if (A.includes('glints'))
      field(26, (i, k) => {
        const x = 80 + ((k * 1440 + i * 211) % 1440),
          y = 300 + ((k * 7.7 + i * 0.37) % 1) * 560,
          p = Math.max(0, Math.sin(t * 1.3 + i * 2.4));
        if (p < 0.2) return;
        g.strokeStyle = rgba('#ffffff', p * 0.8);
        g.lineWidth = 1.6;
        const r = 5 + p * 7;
        g.beginPath();
        g.moveTo(x - r, y);
        g.lineTo(x + r, y);
        g.moveTo(x, y - r);
        g.lineTo(x, y + r);
        g.stroke();
      });
    g.restore();
    if (A.includes('leaves')) {
      // petals fall from the two painted blossom canopies (top-left tree, right cherry tree) and fade on the way down, never across the whole screen
      const TREES = [
        [0, 560, 40, 420],
        [1030, 1300, 230, 330],
      ] as const;
      g.save();
      field(18, (i, k) => {
        const [x0, x1, cy, fall] = TREES[i % 2],
          life = (t * (0.06 + k * 0.05) + k * 7) % 1,
          x = x0 + k * (x1 - x0) + Math.sin(t * 0.7 + i) * 26 + life * 40,
          y = cy + life * fall;
        g.save();
        g.globalAlpha = Math.min(1, life * 6, (1 - life) * 3);
        g.translate(x, y);
        g.rotate(t * 0.8 + i);
        g.fillStyle = i % 5 === 4 ? 'rgba(150,210,120,.75)' : 'rgba(255,196,214,.88)';
        g.beginPath();
        g.ellipse(0, 0, 6, 3, 0, 0, Math.PI * 2);
        g.fill();
        g.restore();
      });
      g.restore();
    }
  }
  private momentFx(g: CanvasRenderingContext2D) {
    for (const f of this.fx) {
      const k = f.t / f.dur,
        a = Math.sin(Math.min(1, k) * Math.PI),
        [x, y] = f.at;
      g.save();
      g.globalCompositeOperation = 'lighter';
      if (f.kind === 'compass') {
        for (let i = 0; i < 6; i++) {
          const gate = SPACES.plaza.exits[i];
          g.strokeStyle = rgba(GAMES[gate.to as GameId].accent, a * 0.9);
          g.lineWidth = 6;
          g.setLineDash([18, 12]);
          g.lineDashOffset = -f.t * 60;
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x + (gate.at[0] - x) * Math.min(1, k * 2.2), y + (gate.at[1] - y) * Math.min(1, k * 2.2));
          g.stroke();
        }
      } else if (f.kind === 'altar') {
        g.strokeStyle = rgba('#ff6a3a', (1 - k) * 0.8);
        g.lineWidth = 6;
        g.beginPath();
        g.ellipse(x, y, 30 + k * 220, (30 + k * 220) * 0.3, 0, 0, Math.PI * 2);
        g.stroke();
      } else if (f.kind === 'gravity') {
        g.strokeStyle = rgba('#ffd36a', (1 - k) * 0.85);
        g.lineWidth = 4;
        g.beginPath();
        g.ellipse(x, y - 60, 220 * (1 - k * 0.7), 220 * (1 - k * 0.7) * 0.3, 0, 0, Math.PI * 2);
        g.stroke();
      } else if (f.kind === 'routemap') {
        // routes light up on the board's own parchment (decor-tactics-2 at 1300,586 h210), island to island
        g.save();
        g.globalCompositeOperation = 'source-over';
        g.beginPath();
        g.rect(1232, 434, 142, 101);
        g.clip();
        const R: Pt[] = [
            [1252, 455],
            [1258, 506],
            [1306, 482],
            [1352, 456],
            [1346, 509],
          ],
          seg = R.length - 1,
          reach = Math.min(1, k * 1.5) * seg;
        const route = () => {
          g.beginPath();
          g.moveTo(...R[0]);
          for (let i = 0; i < seg && i < reach; i++) {
            const u = Math.min(1, reach - i),
              [x0, y0] = R[i],
              [x1, y1] = R[i + 1];
            g.lineTo(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u);
          }
          g.stroke();
        };
        g.lineCap = 'round';
        g.strokeStyle = rgba('#5a300c', a * 0.55);
        g.lineWidth = 5;
        route();
        g.shadowColor = rgba('#ffb030', a);
        g.shadowBlur = 10;
        g.strokeStyle = rgba('#ffe6a0', a);
        g.lineWidth = 3;
        g.setLineDash([8, 5]);
        g.lineDashOffset = -f.t * 30;
        route();
        g.setLineDash([]);
        for (let i = 0; i <= seg && i <= reach; i++) {
          const p = Math.min(1, reach - i + 1),
            r = 3 + 9 * (1 - p) + 2 * Math.sin(f.t * 6 + i);
          g.fillStyle = rgba('#fff1c4', a * (0.5 + 0.5 * p));
          g.beginPath();
          g.arc(R[i][0], R[i][1], Math.max(2, r * 0.5 + 2), 0, Math.PI * 2);
          g.fill();
          g.strokeStyle = rgba('#ffd98a', a * (1 - p * 0.6));
          g.lineWidth = 1.5;
          g.beginPath();
          g.arc(R[i][0], R[i][1], r + 3, 0, Math.PI * 2);
          g.stroke();
        }
        g.restore();
      } else if (f.kind === 'cards') {
        // three real Legends champion cards rise out of the orrery globe, fan out and turn face up
        const back = this.momentArt.get('legends-card-back'),
          faces = ['kai', 'sora', 'vex'].map(n => this.momentArt.get(`legends-card-${n}`)),
          gx = 330,
          gy = 487;
        if (back) {
          g.globalCompositeOperation = 'source-over';
          for (let i = 0; i < 3; i++) {
            const p = Math.min(1, Math.max(0, k * 1.7 - i * 0.14));
            if (p <= 0) continue;
            const e = 1 - (1 - p) ** 3,
              cx = gx + (i - 1) * 96 * e,
              cy = gy - 52 - 132 * e + (i === 1 ? -16 * e : 0);
            const turn = Math.min(1, Math.max(0, (p - 0.3) / 0.5)),
              sx = Math.cos(turn * Math.PI),
              img = sx > 0 ? back : (faces[i] ?? back),
              cw = 60 * Math.max(0.05, Math.abs(sx)),
              chh = 90,
              fade = Math.min(1, (1 - k) * 4);
            g.save();
            g.globalAlpha = fade * Math.min(1, p * 3) * 0.35;
            g.globalCompositeOperation = 'lighter';
            const beam = g.createLinearGradient(gx, gy, cx, cy);
            beam.addColorStop(0, 'rgba(190,150,255,0.9)');
            beam.addColorStop(1, 'rgba(190,150,255,0)');
            g.strokeStyle = beam;
            g.lineWidth = 14;
            g.beginPath();
            g.moveTo(gx, gy);
            g.lineTo(cx, cy + chh / 2);
            g.stroke();
            g.restore();
            g.save();
            g.translate(cx, cy);
            g.rotate((i - 1) * 0.14 * e);
            g.globalAlpha = fade * Math.min(1, p * 3);
            g.shadowColor = 'rgba(170,120,255,0.95)';
            g.shadowBlur = 18;
            g.drawImage(img, -cw / 2, -chh / 2, cw, chh);
            g.restore();
          }
        }
      } else if (f.kind === 'holotable') {
        // a scan sweeps the table's board (decor-convergence-3 at 1280,590) and a light column lifts the projection
        const tx = 1280,
          ty = 486;
        for (let i = 0; i < 3; i++) {
          const p = k * 1.4 - i * 0.18;
          if (p <= 0 || p >= 1) continue;
          g.strokeStyle = rgba('#8ff0ff', (1 - p) * a);
          g.lineWidth = 3;
          g.beginPath();
          g.ellipse(tx, ty, 30 + p * 140, (30 + p * 140) * 0.3, 0, 0, Math.PI * 2);
          g.stroke();
        }
        const col = g.createLinearGradient(tx, ty, tx, ty - 150);
        col.addColorStop(0, rgba('#8ff0ff', a * 0.45));
        col.addColorStop(1, rgba('#8ff0ff', 0));
        g.fillStyle = col;
        g.beginPath();
        g.moveTo(tx - 70, ty);
        g.lineTo(tx - 40, ty - 150);
        g.lineTo(tx + 40, ty - 150);
        g.lineTo(tx + 70, ty);
        g.closePath();
        g.fill();
      } else if (f.kind === 'creature') {
        g.fillStyle = rgba('#ffb4c8', a * 0.9);
        for (let i = 0; i < 5; i++) {
          const hx = x + (i - 2) * 26 + Math.sin(f.t * 3 + i) * 6,
            hy = y - 100 - k * 70 - i * 5;
          g.beginPath();
          g.moveTo(hx, hy + 6);
          g.bezierCurveTo(hx - 12, hy - 6, hx - 4, hy - 12, hx, hy - 4);
          g.bezierCurveTo(hx + 4, hy - 12, hx + 12, hy - 6, hx, hy + 6);
          g.fill();
        }
      } else if (f.kind === 'rally') {
        const bx = x + Math.sin(k * Math.PI * 3) * 180,
          by = y - 40 - Math.abs(Math.sin(k * Math.PI * 3)) * 130;
        for (let i = 0; i < 8; i++) {
          const pk = Math.max(0, k - i * 0.012),
            tx = x + Math.sin(pk * Math.PI * 3) * 180,
            ty = y - 40 - Math.abs(Math.sin(pk * Math.PI * 3)) * 130;
          g.fillStyle = rgba('#fff2c0', (1 - i / 8) * a);
          g.beginPath();
          g.arc(tx, ty, 11 - i, 0, Math.PI * 2);
          g.fill();
        }
        g.fillStyle = '#fffbe8';
        g.beginPath();
        g.arc(bx, by, 11, 0, Math.PI * 2);
        g.fill();
      }
      g.restore();
    }
  }
  private drawSparks(g: CanvasRenderingContext2D) {
    if (!this.sparks.length) return;
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (const p of this.sparks) {
      g.globalAlpha = 1 - p.life / p.max;
      g.fillStyle = p.c;
      g.beginPath();
      g.arc(p.x, p.y, p.s, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }

  stats() {
    return { space: this.space?.id, images: imageCount(), sparks: this.sparks.length, fx: this.fx.length, time: this.time };
  }
  destroy() {
    this.dead = true;
    cancelAnimationFrame(this.raf);
    this.rigLease?.();
    this.rigLease = null;
    this.ro?.disconnect();
    window.removeEventListener('keydown', this.kd);
    window.removeEventListener('keyup', this.ku);
    window.removeEventListener('blur', this.blur);
    document.removeEventListener('visibilitychange', this.vis);
    const c = this.o.canvas;
    c.removeEventListener('pointerdown', this.pd);
    this.heroes.clear();
    this.creatures = [];
    this.decor = [];
    this.energy = null;
    this.fx = [];
    this.sparks = [];
    prune(new Set());
  }
}
const MOVE_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'ShiftRight']);
