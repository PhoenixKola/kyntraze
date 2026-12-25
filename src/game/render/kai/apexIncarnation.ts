/** Target C6: Stillfire Dragon Incarnation. Kai + Stillfire Apex + Primal Overdrive only: the dragon force lives inside his body as a second skin
 *  (the contour filter's skin mode, driven from here) plus a few socketed parts that grow from his own head, shoulders and spine: two swept crest blades,
 *  shoulder ridge plates (a back-ridge pair in the rear view), one spine streamer and short talon edges at a striking fist. Every root is pinned each frame
 *  to a presentation socket measured from the drawn sprite frame (public/art/kai-f3/sockets.json); only tips lag. No head, coil or second creature.
 *  Lifecycle follows the sim: the companion's merge (sternum point spreading) -> gone (contraction, unfold, one ripple) -> Overdrive running -> last second
 *  (tips withdraw) -> end (one filament to the companion's reform point). Reads state only; owns no gameplay. */
import Phaser from 'phaser';
import type { GameState } from '../../../sim/GameState';
import type { Facing, HandAnchor } from '../../../assets/kaiAnimation';
import { FAM_MERGE } from '../../../content/familiars';
import { Ink } from './ink';
import { KX, ensureKaiTextures } from './kaiTex';
import { IncTails } from './incTails';
import { IncDragon } from './incDragon';
import { kaiStyle } from './kaiStyle';

export const INC_NAMES = ['crest', 'ridge', 'ridge2', 'backpair', 'stream', 'talon'] as const;
export const incKey = (n: string) => `kinc-${n}`;
export const incUrl = (n: string) => `/art/fx/kai-inc/${n}.webp`;
export const INC_META_KEY = 'kinc-parts',
  INC_META_URL = '/art/fx/kai-inc/parts.json';
export const APEX_SOCKETS_KEY = 'kai-f3-sockets',
  APEX_SOCKETS_URL = '/art/kai-f3/sockets.json';
export interface PartMeta {
  w: number;
  h: number;
  ox: number;
  oy: number;
}
export interface SocketTable {
  [textureKey: string]: { fw: number; fh: number; s: number[] };
}

const ST = kaiStyle(3),
  GLASS = 0xdce4ff,
  N = 8;
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (u: number) => {
  const t = clamp01(u);
  return t * t * (3 - 2 * t);
};
const backOut = (u: number) => {
  const t = clamp01(u) - 1;
  return 1 + 2.2 * t * t * t + 1.2 * t * t;
};
interface Pt {
  x: number;
  y: number;
}
/** world-space sockets of the drawn frame */
interface Sock {
  head: Pt;
  hr: number /** part size unit: ~1/8.7 of the drawn body height */;
  u: number;
  neck: Pt;
  sl: Pt;
  sr: Pt;
  pelvis: Pt;
  up: Pt;
  k: number;
}
export interface IncIn {
  dt: number;
  s: GameState;
  hero: Phaser.GameObjects.Sprite;
  srcKey: string;
  srcFrame: number | string;
  facing: Facing;
  hand: HandAnchor | null;
  reduced: boolean;
  dead: boolean;
  running: boolean;
}
interface Talon {
  x: number;
  y: number;
  rot: number;
  t: number;
  side: number;
}

export class ApexIncarnation {
  /** what the contour filter should draw this frame: skin strength 0..1 and its reveal radius from the sternum */
  skin = 0;
  reveal = 1;
  /** true while the incarnation owns Kai's transformed look (the coil, presence copies and the Apex wisps stand down) */
  get owns() {
    return this.on || this.skin > 0.05;
  }
  private readonly back: Ink;
  private readonly front: Ink;
  private on = false;
  private t = 0;
  private act = -1;
  private clock = 0;
  private last = 0;
  private fresh = true;
  private chain: Pt[] = Array.from({ length: N }, () => ({ x: 0, y: 0 }));
  private vel: Pt[] = Array.from({ length: N }, () => ({ x: 0, y: 0 }));
  private px = 0;
  private py = 0;
  private vx = 0;
  private vy = 0;
  private talons: Talon[] = [];
  private fil = { t: 9, x0: 0, y0: 0, x1: 0, y1: 0 };
  private recoil = 0;
  private fold = 0;
  private hide = 0;
  readonly style: 'dragon' | 'tails' | 'plates';
  private tails: IncTails | IncDragon | null = null;
  private meta: Record<string, PartMeta> = {};
  private table: SocketTable | undefined;
  constructor(private readonly scene: Phaser.Scene) {
    this.back = new Ink(scene, 9.85, 40);
    this.front = new Ink(scene, 10.05, 40);
    // look: the energy dragon (default), the flowing tails (?inc=tails) or the glass plate set (?inc=plates), so all can be compared in game
    const q = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('inc') : null;
    this.style = q === 'plates' ? 'plates' : q === 'tails' ? 'tails' : 'dragon';
    if (this.style !== 'plates') {
      ensureKaiTextures(scene);
      this.tails = this.style === 'tails' ? new IncTails(scene) : new IncDragon(scene);
    }
    const m = scene.cache.json.get(INC_META_KEY);
    if (m && typeof m === 'object') this.meta = m as Record<string, PartMeta>;
    const t = scene.cache.json.get(APEX_SOCKETS_KEY);
    if (t && typeof t === 'object') this.table = t as SocketTable;
  }
  private has(n: string) {
    return this.scene.textures.exists(incKey(n)) && !!this.meta[n];
  }

  /** the drawn frame's sockets in world space (same transform as the sprite: origin, scale, rotation); null when this frame has no entry */
  private sockets(hero: Phaser.GameObjects.Sprite, key: string, frame: number | string): Sock | null {
    const e = this.table?.[key],
      i = Number(frame) * 13;
    if (!e || !(i + 12 < e.s.length) || e.s[i + 2] <= 0) return null;
    const fr = hero.frame,
      dx = (fr?.cutWidth ?? e.fw) - e.fw,
      dy = (fr?.cutHeight ?? e.fh) - e.fh; // outfit sheets are re-padded left / top (as the hair table assumes)
    const c = Math.cos(hero.rotation),
      sn = Math.sin(hero.rotation),
      sx = hero.scaleX,
      sy = hero.scaleY,
      ox = hero.displayOriginX,
      oy = hero.displayOriginY;
    const w = (x: number, y: number): Pt => {
      const lx = (x + dx - ox) * sx,
        ly = (y + dy - oy) * sy;
      return { x: hero.x + lx * c - ly * sn, y: hero.y + lx * sn + ly * c };
    };
    const s = e.s.slice(i, i + 13),
      head = w(s[0], s[1]),
      pelvis = w(s[9], s[10]),
      L = Math.max(1, Math.hypot(head.x - pelvis.x, head.y - pelvis.y));
    return {
      head,
      hr: s[2] * Math.abs(sx),
      u: Math.max(s[2], (s[12] - s[11]) * 0.115) * Math.abs(sx),
      neck: w(s[3], s[4]),
      sl: w(s[5], s[6]),
      sr: w(s[7], s[8]),
      pelvis,
      up: { x: (head.x - pelvis.x) / L, y: (head.y - pelvis.y) / L },
      k: Math.abs(sx) / 0.5,
    };
  }
  private part(
    ink: Ink,
    n: string,
    x: number,
    y: number,
    len: number,
    rot: number,
    a: number,
    flip = false,
    o: { tint?: number; blend?: 'add' | 'normal'; sy?: number } = {},
  ) {
    const m = this.meta[n];
    if (!m || a <= 0.01 || len <= 0.5) return;
    const k = len / Math.max(m.w, m.h),
      sy = (o.sy ?? 1) * k;
    ink.img(incKey(n), x, y, { sx: flip ? -k : k, sy, rot, ox: m.ox, oy: m.oy, a, tint: o.tint ?? GLASS, blend: o.blend ?? 'normal' });
  }

  update(o: IncIn) {
    const { s, hero } = o,
      p = s.player,
      dt = o.running ? o.dt : 0;
    this.clock += dt;
    this.back.begin();
    this.front.begin();
    const want = s.hero === 'kai' && p.form === 3 && p.odT > 0 && !o.dead && hero.visible && !s.cinema && p.hp > 0;
    if (!want && this.on) {
      // Overdrive ended (or Kai left the form / died): the energy leaves as one filament toward where the companion re-forms
      const f = s.fam,
        sk = this.lastSock;
      if (!o.dead && p.form === 3 && f && sk)
        this.fil = { t: 0, x0: sk.neck.x * 0.5 + sk.pelvis.x * 0.5, y0: sk.neck.y * 0.5 + sk.pelvis.y * 0.5, x1: f.x, y1: f.y - 20 };
      this.reset();
    }
    this.on = want;
    for (const e of s.abilityEvents)
      if (e.id > this.last) {
        this.last = e.id;
        if (this.on) this.onEvent(e.kind, e.x, e.y, e.tx, e.ty, e.n ?? 0, o);
      }
    this.drawFilament(dt, s);
    if (!this.on) {
      this.tails?.hide();
      this.skin += (0 - this.skin) * Math.min(1, dt * 10 + (o.dead || p.form !== 3 ? 1 : 0));
      this.reveal = 1;
      this.endInks();
      return;
    }
    this.t += dt;
    // fusion progress from the companion's real state (merge -> gone); with no companion, the same 0.7 s from Overdrive start
    const f = s.fam,
      merging = f?.mode === 'merge',
      gone = !f || f.mode === 'gone';
    if (gone && this.act < 0 && (f || this.t >= FAM_MERGE)) this.act = 0;
    else if (this.act >= 0) this.act += dt;
    const mu = merging ? clamp01((f?.t ?? 0) / FAM_MERGE) : this.act >= 0 ? 1 : clamp01(this.t / FAM_MERGE);
    const sk = this.sockets(hero, o.srcKey, o.srcFrame) ?? this.lastSock;
    if (!sk) {
      this.endInks();
      return;
    }
    this.lastSock = sk;
    // body motion (for tip lag), with teleports / hops snapping instead of stretching
    const jump = Math.hypot(hero.x - this.px, hero.y - this.py) > 36 * sk.k;
    if (dt > 0) {
      const nvx = (hero.x - this.px) / dt,
        nvy = (hero.y - this.py) / dt;
      this.vx += ((jump ? 0 : nvx) - this.vx) * Math.min(1, dt * 8);
      this.vy += ((jump ? 0 : nvy) - this.vy) * Math.min(1, dt * 8);
    }
    this.dbgHero = {
      x: hero.x,
      y: hero.y,
      key: o.srcKey + ':' + o.srcFrame,
      fw: hero.frame?.cutWidth ?? 0,
      fh: hero.frame?.cutHeight ?? 0,
      ox: hero.displayOriginX,
      oy: hero.displayOriginY,
      sx: hero.scaleX,
    };
    const snap = jump || this.fresh;
    this.px = hero.x;
    this.py = hero.y;
    if (snap) this.snapChain(sk);
    this.fresh = false;
    // skin: a point at the sternum that spreads during the merge, a short contraction at the activation, then the full fitted veil
    const a = this.act,
      contract = a >= 0 && a < 0.14 ? Math.sin((a / 0.14) * Math.PI) : 0,
      wd = p.odT < 0.9 ? smooth(p.odT / 0.9) : 1;
    this.skin = (a < 0 ? 0.35 + 0.4 * mu : 1 - 0.45 * contract) * (0.45 + 0.55 * wd) * (o.reduced ? 0.85 : 1) * (1 - 0.35 * this.hide);
    this.reveal = a < 0 ? 0.08 + 0.32 * mu : Math.min(1.1, 0.4 + 0.7 * smooth(a / 0.32));
    if (a >= 0.12 && a - dt < 0.12) this.ripple(sk);
    // parts unfold from their roots after the contraction, withdraw into the body over Overdrive's last 0.9 s
    const unfold = a < 0.1 ? 0 : o.reduced ? smooth((a - 0.1) / 0.3) : backOut((a - 0.1) / 0.45);
    this.recoil = Math.max(0, this.recoil - dt * 4);
    this.fold +=
      ((s.cast?.kind === 'rift' && !s.cast.released ? 1 : s.cast?.kind === 'signature' ? 0.7 : 0) - this.fold) * Math.min(1, dt * 8);
    this.hide += ((s.cast?.kind === 'reversal' && !s.cast.released ? 1 : 0) - this.hide) * Math.min(1, dt * 14);
    const grow = unfold * wd * (1 - 0.25 * this.fold) * (1 + 0.12 * this.recoil) * (1 - 0.8 * this.hide),
      A = (o.reduced ? 0.8 : 0.86) * Math.min(1, unfold * 1.5) * (1 - 0.7 * this.hide) * hero.alpha;
    this.dbgGA = [grow, A, hero.alpha, this.fold, this.hide];
    if (this.tails)
      this.tails.draw({
        sk,
        root: this.root(sk, o.facing),
        facing: o.facing,
        dt,
        clock: this.clock,
        vx: this.vx,
        vy: this.vy,
        grow,
        a: A / 0.86,
        reduced: !!o.reduced,
        snap,
        fold: this.fold,
        act: a,
        mu,
      });
    else this.drawParts(sk, o, grow, A, dt);
    this.drawTalons(dt, sk, hero.alpha);
    this.endInks();
  }
  private lastSock: Sock | null = null;
  private endInks() {
    this.back.end();
    this.front.end();
  }

  /** root -> tip direction of each painted part as authored (screen angle, y down) */
  private static readonly IA: Record<string, number> = { crest: -0.79, ridge: -0.3, ridge2: -0.25, backpair: -Math.PI / 2, talon: 0 };
  /** draws part `n` with its root at (x, y) and its tip pointing at world angle `th`; `flip` mirrors it (the opposite side of the body) */
  private aim(
    ink: Ink,
    n: string,
    x: number,
    y: number,
    len: number,
    th: number,
    a: number,
    flip: boolean,
    o: { tint?: number; blend?: 'add' | 'normal'; sy?: number } = {},
  ) {
    const ia = ApexIncarnation.IA[n] ?? 0;
    this.part(ink, n, x, y, len, flip ? th - (Math.PI - ia) : th - ia, a, flip, o);
  }
  private drawParts(sk: Sock, o: IncIn, grow: number, A: number, dt: number) {
    if (grow <= 0.01 || A <= 0.01) return;
    const fc = o.facing,
      side = fc === 'east' ? -1 : fc === 'west' ? 1 : 0,
      br = 1 + 0.03 * Math.sin(this.clock * 2.4),
      U = Math.atan2(sk.up.y, sk.up.x),
      hr = sk.hr,
      red = o.reduced;
    const px = -sk.up.y,
      py = sk.up.x; // across the body (screen right when upright)
    const comp = Math.min(1, Math.hypot(this.vx, this.vy) / 420),
      tilt = Math.min(1, Math.abs(sk.up.x) * 1.4); // parts lie back at speed and when the body leans (flight)
    const at = (b: Pt, u: number, v: number): Pt => ({ x: b.x + sk.up.x * u * hr + px * v * hr, y: b.y + sk.up.y * u * hr + py * v * hr });
    // crest: swept blades rooted in the hair at the temples (drawn behind the sprite, so they grow out of the hair outline)
    if (this.has('crest')) {
      const L = sk.u * 1.75 * grow * br;
      if (side) {
        const r = at(sk.head, 0.35, side * 0.3),
          th = U + side * (0.95 + 0.3 * tilt + 0.25 * comp);
        this.aim(this.back, 'crest', r.x, r.y, L, th, A, side < 0);
        this.aim(
          this.back,
          'crest',
          at(r, -0.25, side * 0.15).x,
          at(r, -0.25, side * 0.15).y,
          L * 0.78,
          th + side * 0.35,
          A * 0.75,
          side < 0,
        );
        if (!red) this.aim(this.back, 'crest', r.x, r.y, L * 1.03, th, A * 0.3, side < 0, { blend: 'add', tint: ST.hot });
      } else
        for (const sg of [-1, 1]) {
          const r = at(sk.head, 0.3, sg * 0.6);
          this.aim(this.back, 'crest', r.x, r.y, L, U + sg * (0.5 + 0.2 * comp), A, sg < 0);
        }
    }
    // ridges: a back-ridge pair seen from behind; otherwise curved plates growing from the shoulder blades
    const shoulders = () => {
      for (const [pt, sg] of [
        [sk.sl, -1],
        [sk.sr, 1],
      ] as const) {
        const r = at(pt, 0.1, -sg * 0.2);
        this.aim(this.back, 'ridge', r.x, r.y, sk.u * 2.6 * grow * br, U + sg * (0.95 + 0.25 * comp), A * 0.9, sg < 0);
      }
    };
    if (fc === 'north' && this.has('backpair')) {
      // from behind: plates behind the shoulders, plus a back-ridge pair over the spine whose blades flare past the shoulders
      if (this.has('ridge')) shoulders();
      const r = { x: sk.neck.x * 0.12 + sk.pelvis.x * 0.88, y: sk.neck.y * 0.12 + sk.pelvis.y * 0.88 },
        L = sk.u * 3.9 * grow * br * (1 - 0.1 * comp);
      this.aim(this.front, 'backpair', r.x, r.y, L, U, A * 0.92, false, { sy: 0.8 - 0.1 * comp });
      if (!red) this.aim(this.front, 'backpair', r.x, r.y, L * 1.03, U, A * 0.3, false, { blend: 'add', tint: ST.hot, sy: 0.8 });
    } else if (this.has('ridge')) {
      if (side) {
        const mid = { x: (sk.sl.x + sk.sr.x) / 2, y: (sk.sl.y + sk.sr.y) / 2 },
          bk = sk.u * 1.05,
          r = { x: mid.x + px * side * bk + sk.up.x * hr * 0.1, y: mid.y + py * side * bk + sk.up.y * hr * 0.1 }; // at the back edge of the shoulders
        const th = U + side * (1.15 + 0.45 * tilt + 0.3 * comp),
          L = sk.u * 3.6 * grow * br;
        this.aim(
          this.back,
          'ridge2',
          at(r, -0.6, -side * 0.1).x,
          at(r, -0.6, -side * 0.1).y,
          L * 0.78,
          th + side * 0.35,
          A * 0.85,
          side < 0,
        );
        this.aim(this.back, 'ridge', r.x, r.y, L, th, A, side < 0);
        if (!red) {
          this.aim(this.back, 'ridge', r.x, r.y, L * 1.02, th, A * 0.38, side < 0, { blend: 'add', tint: ST.hot });
          this.aim(
            this.back,
            'ridge2',
            at(r, -0.6, -side * 0.1).x,
            at(r, -0.6, -side * 0.1).y,
            L * 0.8,
            th + side * 0.35,
            A * 0.28,
            side < 0,
            {
              blend: 'add',
              tint: ST.hot,
            },
          );
        }
      } else shoulders();
    }
    // spine streamer: root pinned at the lower back, tip trails the motion (spring chain), drawn as slices of one tapered glass ribbon
    this.stepChain(sk, fc, dt, grow);
    if (this.has('stream') && grow > 0.05) {
      const m = this.meta.stream,
        slice = m.w / (N - 1),
        ink = this.back,
        h = sk.u * 1.0 * grow;
      for (let i = 0; i < N - 1; i++) {
        const a0 = this.chain[i],
          a1 = this.chain[i + 1],
          len = Math.hypot(a1.x - a0.x, a1.y - a0.y);
        if (len < 0.3) continue;
        ink.tile(incKey('stream'), a0.x, a0.y, len * 1.12, h, i * slice, {
          rot: Math.atan2(a1.y - a0.y, a1.x - a0.x),
          sx: (len * 1.12) / slice,
          a: A * 0.9,
          tint: GLASS,
          blend: 'normal',
        });
      }
      if (!red)
        for (let i = 0; i < N - 2; i += 2) {
          const a0 = this.chain[i],
            a1 = this.chain[i + 1];
          ink.line(KX.edge, a0.x, a0.y, a1.x, a1.y, Math.max(1, h * 0.16), { a: A * 0.3, tint: ST.hot });
        }
    }
  }
  /** spine root in world space: a hand's width behind the lower back in side views */
  private root(sk: Sock, fc: Facing): Pt {
    const side = fc === 'east' ? -1 : fc === 'west' ? 1 : 0,
      b = { x: sk.neck.x * 0.25 + sk.pelvis.x * 0.75, y: sk.neck.y * 0.25 + sk.pelvis.y * 0.75 };
    return { x: b.x + side * sk.hr * 0.55, y: b.y - sk.hr * (side ? 0.1 : 0.3) };
  }
  private rest(fc: Facing): Pt {
    const side = fc === 'east' ? -1 : fc === 'west' ? 1 : 0;
    return side ? { x: side * 0.9, y: 0.45 } : { x: fc === 'north' ? 0.25 : -0.25, y: 0.95 };
  }
  private snapChain(sk: Sock) {
    const r = this.root(sk, 'south');
    for (let i = 0; i < N; i++) {
      this.chain[i] = { x: r.x, y: r.y + i * sk.hr * 0.6 };
      this.vel[i] = { x: 0, y: 0 };
    }
    this.chainFresh = true;
  }
  private chainFresh = true;
  private stepChain(sk: Sock, fc: Facing, dt: number, grow: number) {
    const r = this.root(sk, fc),
      d = this.rest(fc),
      seg = sk.u * 0.8 * Math.max(0.05, grow),
      sp = Math.hypot(this.vx, this.vy);
    const tx = sp > 40 ? -this.vx / sp : d.x,
      ty = sp > 40 ? (-this.vy / sp) * 0.6 + 0.35 : d.y,
      tl = Math.hypot(tx, ty) || 1,
      dir = { x: tx / tl, y: ty / tl };
    if (this.chainFresh) {
      for (let i = 0; i < N; i++) this.chain[i] = { x: r.x + dir.x * seg * i, y: r.y + dir.y * seg * i };
      this.chainFresh = false;
    }
    this.chain[0] = { ...r };
    for (let i = 1; i < N; i++) {
      // each link springs toward its rest along the trailing direction, with a slow sway; links never stretch (distance constraint)
      const q = this.chain[i],
        prev = this.chain[i - 1],
        sway = Math.sin(this.clock * 1.9 - i * 0.7) * seg * 0.35 * (i / N),
        goal = { x: prev.x + dir.x * seg - dir.y * sway, y: prev.y + dir.y * seg + dir.x * sway };
      const v = this.vel[i],
        k = 1 - Math.exp(-dt * (22 - i * 1.6));
      v.x = (v.x + (goal.x - q.x) * k) * 0.82;
      v.y = (v.y + (goal.y - q.y) * k) * 0.82;
      q.x += v.x;
      q.y += v.y;
      const dx = q.x - prev.x,
        dy = q.y - prev.y,
        L = Math.hypot(dx, dy) || 1;
      q.x = prev.x + (dx / L) * seg;
      q.y = prev.y + (dy / L) * seg;
    }
  }
  private onEvent(kind: string, x: number, y: number, tx: number | undefined, ty: number | undefined, n: number, o: IncIn) {
    const sk = this.lastSock;
    if (kind === 'kai_auto' && o.hand && tx !== undefined && ty !== undefined) {
      // a real contact: a talon edge blooms from the striking fist, then folds back
      const h = n & 64 ? o.hand.f : o.hand.n,
        fist = Math.hypot(h.x - x, h.y - y) < Math.hypot(o.hand.n.x - x, o.hand.n.y - y) ? h : o.hand.n;
      this.talons.push({ x: fist.x, y: fist.y, rot: Math.atan2((ty ?? y) - fist.y, (tx ?? x) - fist.x), t: 0, side: n & 64 ? 1 : -1 });
      if (this.talons.length > 4) this.talons.shift();
    } else if (kind === 'reversal_strike' && sk) {
      this.talons.push({ x, y: y - 24 * sk.k, rot: Math.atan2(y - sk.pelvis.y, x - sk.pelvis.x) + Math.PI, t: 0, side: 1 });
      if (this.talons.length > 4) this.talons.shift();
    } else if (kind === 'rift_fire' || kind === 'sig_release') this.recoil = 1;
    else if (kind === 'rift_hop' || kind === 'reversal_start' || kind === 'reversal_end') this.chainFresh = true;
  }
  private drawTalons(dt: number, sk: Sock, ha: number) {
    for (let i = this.talons.length - 1; i >= 0; i--) {
      const q = this.talons[i];
      q.t += dt;
      const u = q.t / 0.26;
      if (u >= 1) {
        this.talons.splice(i, 1);
        continue;
      }
      const g = u < 0.3 ? backOut(u / 0.3) : 1 - 0.35 * smooth((u - 0.3) / 0.7),
        a = (u < 0.15 ? u / 0.15 : 1 - smooth((u - 0.4) / 0.6)) * 0.9;
      if (this.tails)
        this.aim(this.front, 'talon', q.x, q.y, sk.u * 1.8 * g, q.rot, a * ha * 0.9, false, { sy: q.side, blend: 'add', tint: ST.hot }); // tails look: the edge is light, not glass
      else this.aim(this.front, 'talon', q.x, q.y, sk.u * 1.6 * g, q.rot, a * ha, false, { sy: q.side });
    }
  }
  private ripple(sk: Sock) {
    // one controlled pressure ripple at the body, nothing wider than the incarnation's own space
    const c = { x: sk.neck.x * 0.5 + sk.pelvis.x * 0.5, y: sk.neck.y * 0.5 + sk.pelvis.y * 0.5 };
    this.front.size(KX.rimM, c.x, c.y, sk.u * 7, sk.u * 8.5, { tint: ST.hot, a: 0.5 });
  }
  private drawFilament(dt: number, s: GameState) {
    const F = this.fil;
    if (F.t >= 0.5) return;
    F.t += dt;
    const u = F.t / 0.5,
      f = s.fam;
    if (f) {
      F.x1 = f.x;
      F.y1 = f.y - 20;
    }
    const hx = F.x0 + (F.x1 - F.x0) * smooth(u * 1.4),
      hy = F.y0 + (F.y1 - F.y0) * smooth(u * 1.4) - Math.sin(Math.PI * Math.min(1, u * 1.4)) * 18;
    this.front.line(KX.edge, F.x0 + (hx - F.x0) * smooth(u * 1.4 - 0.4), F.y0 + (hy - F.y0) * smooth(u * 1.4 - 0.4), hx, hy, 3, {
      a: 0.8 * (1 - u),
      tint: ST.core,
    });
  }
  private reset() {
    this.act = -1;
    this.t = 0;
    this.fresh = true;
    this.talons.length = 0;
    this.recoil = 0;
    this.fold = 0;
    this.hide = 0;
    this.chainFresh = true;
  }
  /** QA: what the incarnation is doing this frame (read-only) */
  debug() {
    return {
      on: this.on,
      act: this.act,
      skin: this.skin,
      reveal: this.reveal,
      sockets: !!this.lastSock,
      parts: Object.keys(this.meta).length,
      table: !!this.table,
      used: this.back.used + this.front.used,
      sock: this.lastSock && {
        head: this.lastSock.head,
        hr: this.lastSock.hr,
        u: this.lastSock.u,
        neck: this.lastSock.neck,
        pelvis: this.lastSock.pelvis,
        up: this.lastSock.up,
      },
      chain0: this.chain[0],
      hero: this.dbgHero,
      ga: this.dbgGA,
    };
  }
  private dbgGA = [0, 0, 0, 0, 0];
  private dbgHero = { x: 0, y: 0, key: '', fw: 0, fh: 0, ox: 0, oy: 0, sx: 0 };
  clear() {
    this.reset();
    this.on = false;
    this.skin = 0;
    this.reveal = 1;
    this.fil.t = 9;
    this.lastSock = null;
    this.tails?.hide();
    this.back.begin();
    this.front.begin();
    this.endInks();
  }
  destroy() {
    this.back.destroy();
    this.front.destroy();
    this.tails?.destroy();
  }
}
