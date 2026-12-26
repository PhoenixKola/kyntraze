/** The Living Nexus city runtime: one canvas, one world-to-screen transform for art, pointer, prompts and labels. Owns the avatar, familiar, residents, ambient mechanisms and local moments of the current space; React only receives coarse events (near target, travel, interact). Destroys every listener, RAF and cache reference on leave. */
import { CityInput } from './city/Input';
import { Scenery } from './city/Scenery';
import { People } from './city/People';
import { CityAir } from './city/CityAir';
import { clamp } from '../../core/Math';
import { H, SPACES, W, anchorOf, type Dir, type MomentId, type SpaceDef } from '../content';
import { GAMES, type GameId, type SpaceId } from '../registry';
import type { AvatarId } from '../save/profile';
import type { DistrictStatus } from '../status';
import { NavGrid, dist, type Pt } from '../world/nav';
import { Avatar, Follower, Patroller } from '../world/sim';
import { artUrl, imageCount, loadImage, nexusArt, prune } from './assets';
import { LAYERS, MOMENT_ART, layerUrl } from '../layers';
import { drawLayer, orbitAt } from './layers';
import { heroUrls, loadFamiliar, loadHero, type HeroSet } from './sprites';
import { Locomotion, type Pose } from '../world/locomotion';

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
type RigMod = typeof import('../../beasts/rig/RigCreature');
/** an earned Beasts visitor in the Sanctuary: its still picture, and an articulated pose canvas when the shared creature rig can draw it */
export interface Visitor {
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

export class CityRuntime {
  readonly input = new CityInput(this);
  readonly scenery = new Scenery(this);
  readonly people = new People(this);
  readonly air = new CityAir(this);
  private ctx: CanvasRenderingContext2D;
  private raf = 0;
  private last = 0;
  private time = 0;
  dead = false;
  loading = false;
  space!: SpaceDef;
  private nav!: NavGrid;
  avatar!: Avatar;
  fam!: Follower;
  private patrol: Patroller | null = null;
  private patrolHero: AvatarId | null = null;
  private plate: HTMLImageElement | null = null;
  portal: HTMLImageElement | null = null;
  hole: HTMLImageElement | null = null;
  decor: (HTMLImageElement | null)[] = [];
  host: HTMLImageElement | null = null;
  swirl: HTMLImageElement | null = null;
  heroes = new Map<string, HeroSet>();
  famSheet: Awaited<ReturnType<typeof loadFamiliar>> = null;
  private creatures: Visitor[] = [];
  rig: RigMod | null = null;
  rigTick = 0;
  private rigLease: (() => void) | null = null;
  frozen = false;
  private cam: Pt = [W / 2, H / 2];
  private scale = 1;
  private vw = 1;
  private vh = 1;
  private dpr = 1;
  fx: Fx[] = [];
  sparks: Spark[] = [];
  near: Target | null = null;
  nearPortal: GameId | null = null;
  private cooldown = 0;
  private zoomBoost = 1;
  energy: HTMLCanvasElement | null = null;
  private ro: ResizeObserver | null = null;
  seeds: number[] = [];
  /** request ownership for enter(): only the newest request may publish state, prune or report ready */ private gen = 0;
  layers: (HTMLImageElement | null)[] = [];
  momentArt = new Map<string, HTMLImageElement>();
  loco = new Locomotion();
  private patrolLoco = new Locomotion();
  private pose: Pose = { clip: 'Idle', frame: 0, state: 'idle' };
  private patrolPose: Pose = { clip: 'Idle', frame: 0, state: 'idle' };
  talking: string | null = null;
  talkT = 0;
  famVel: Pt = [0, 0];
  famDist = 0;
  hostAttn = 0;
  hostNear = false;
  hostGreet = 9;
  frontFade = new Map<string, number>();
  private vignette: CanvasGradient | null = null;
  private promptW = 0;
  private promptH = 0;
  constructor(readonly o: RuntimeOpts) {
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
  private goal: [SpaceId, string] = ['plaza', ''];
  /** Load a space and place the avatar on one of its named anchors (an unknown or unreachable anchor falls back to the nearest walkable point). */
  async enter(id: SpaceId, anchorId: string) {
    const gen = ++this.gen;
    this.loading = true;
    this.goal = [id, anchorId];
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
    if (sp.id === 'beasts') await this.people.loadCreatures(keep, creatures);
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

  // ---- input -------------------------------------------------------------------------------------------------------------------------------------
  private attach() {
    const c = this.o.canvas;
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(c);
    this.resize();
    window.addEventListener('keydown', this.input.kd);
    window.addEventListener('keyup', this.input.ku);
    window.addEventListener('blur', this.input.blur);
    document.addEventListener('visibilitychange', this.vis);
    c.addEventListener('pointerdown', this.pd);
  }
  private vis = () => {
    if (document.hidden) {
      this.input.blur();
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
  setFrozen(f: boolean) {
    this.frozen = f;
    this.avatar && (this.avatar.frozen = f);
    if (f) this.input.keys.clear();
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
  /** The thing the E / A button would use right now. */
  interactTarget(): Target | null {
    return this.loading ? null : this.near;
  }
  playMoment(id: MomentId, at: Pt) {
    this.fx.push({ kind: id, at, t: 0, dur: id === 'routemap' ? 3.2 : id === 'compass' ? 2.6 : 2.2, seed: this.fx.length + 1 });
    if (id === 'creature')
      for (const c of this.creatures) {
        c.hop = 1;
        c.greetAt = this.time;
      }
    if (id === 'altar') this.air.burst(at[0], at[1] - 60, '#ff8a4a', 26);
    if (id === 'gravity') this.air.burst(at[0], at[1] - 70, '#ffd36a', 22);
  }
  /** Teleport within the city to a named anchor (fast travel); never launches a game. */
  teleport(space: SpaceId, anchor: string) {
    void this.enter(space, anchor);
  }
  recenter(avatar?: AvatarId, appearance?: number) {
    if (avatar) this.o.avatar = avatar;
    if (appearance !== undefined) this.o.appearance = appearance;
    if (this.loading) void this.enter(...this.goal);
    else void this.enter(this.space.id, this.nearestAnchor());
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
      if (this.avatar.update(dt, this.input.intent())) this.o.onStep();
      else if (this.frozen) this.avatar.update(dt, { x: 0, y: 0, sprint: false });
    } else this.avatar.update(dt, { x: 0, y: 0, sprint: false });
    const fp: Pt = [this.fam.pos[0], this.fam.pos[1]];
    if (this.fam.update(dt, this.avatar.pos, this.avatar.face) && !this.o.hideFamiliar) {
      this.o.onFamiliar();
      this.people.famWarp(fp);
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
      this.people.clips(this.o.avatar, this.avatar.face),
    );
    if (this.patrol && this.patrolHero)
      this.patrolPose = this.patrolLoco.update(
        dt,
        this.patrol.pos,
        this.patrol.face,
        this.patrol.moving ? 92 : 0,
        false,
        this.people.clips(this.patrolHero, this.patrol.face),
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
    this.air.stepSparks(dt);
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
    this.scenery.drawLayers(g, 'back', t);
    this.air.groundFx(g, t, ax);
    this.scenery.drawLayers(g, 'ground', t);
    for (const d of sp.decor) if (d.sky) this.scenery.drawDecor(g, d, t);
    this.air.skyFx(g, t, ax);
    // depth-sorted scene
    const items: { y: number; draw: () => void }[] = [];
    if (sp.portal) items.push({ y: sp.portal.at[1], draw: () => this.scenery.drawPortal(g, t, ax) });
    sp.decor.forEach(d => {
      if (!d.sky) items.push({ y: d.at[1], draw: () => this.scenery.drawDecor(g, d, t) });
    });
    if (sp.host && this.host) items.push({ y: sp.host.at[1], draw: () => this.people.drawHost(g, t, dt) });
    for (const c of this.creatures) items.push({ y: c.at[1], draw: () => this.people.drawCreature(g, c, t) });
    if (this.patrol && this.patrolHero)
      items.push({
        y: this.patrol.pos[1],
        draw: () => this.people.drawHeroAt(g, this.patrolHero!, this.patrol!.pos, this.patrol!.face, this.patrolPose),
      });
    items.push({
      y: this.avatar.pos[1],
      draw: () => this.people.drawHeroAt(g, this.o.avatar, this.avatar.pos, this.avatar.face, this.pose),
    });
    if (!this.o.hideFamiliar && this.famSheet) items.push({ y: this.fam.pos[1] + 1, draw: () => this.people.drawFam(g, t) });
    LAYERS[sp.id].forEach((L, i) => {
      const im = this.layers[i];
      if (L.cls !== 'sort' || !im || (L.calm === 'hide' && this.o.reduced)) return;
      let y = L.sortY ?? L.at[1];
      if (L.motion?.kind === 'orbit') y += orbitAt(L.motion, L.at[0], L.at[1], t, this.o.reduced).depth > 0 ? 1 : -1;
      items.push({ y, draw: () => drawLayer(g, L, im, t, this.people.actOf(L), this.o.reduced) });
    });
    items.sort((a, b) => a.y - b.y);
    for (const i of items) i.draw();
    this.scenery.drawLayers(g, 'glow', t);
    this.scenery.drawFront(g, t);
    this.scenery.exitMarkers(g, t);
    this.air.momentFx(g);
    this.air.topFx(g, t, ax);
    this.air.drawSparks(g);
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
  accent() {
    return this.space.accent;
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
    window.removeEventListener('keydown', this.input.kd);
    window.removeEventListener('keyup', this.input.ku);
    window.removeEventListener('blur', this.input.blur);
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
