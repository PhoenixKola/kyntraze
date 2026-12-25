/** Target Pass E (art: public/art/fx/te-vex/): Vex's ability presentation for all three forms (Dimensional Counter, Riftbound, Voidheart Exile) and the
 *  earned Judgment of the Exile. One owner per move: guard arcs, casts, committed fields (hx.vf), seal marks (b22.marks) and contacts come from the sim's
 *  own state and events, and every reach, lane, seal and pulse radius goes through ./vexShapes. Darkness has shape: dark glass drawn with normal blend under
 *  a thin silver or violet cutting edge, never a low-opacity grey cloud. */
import { clamp01, easeOut } from '../../../core/Math';
import type Phaser from 'phaser';
import type { GameState, VexField } from '../../../sim/GameState';
import type { AbilityEvent } from '../../../sim/abilityEvents';
import { VEX } from '../../../content/heroKits';
import { ImpactDirector } from '../impactDirector';
import { DEPTH, ELL, TeStage, hash } from './stage';
import { vexShapes as S } from './vexShapes';
import type { TeCtx } from './renVfx';

const GY = 12,
  BODY = -12;
const HOT = [0xe2d4ff, 0xf0dcff, 0xf4f6ff] as const,
  RING = [0xa98cff, 0xc08aff, 0xb8c0d0] as const,
  DEEP = [0x140c24, 0x1a0c2c, 0x101218] as const;
const ang = (dx: number, dy: number) => Math.atan2(dy, dx);
const CUT = ['b_cut', 'f1_cut', 'f2_cut'] as const,
  SIGIL = ['b_sigil', 'f1_seal', 'f2_sigil'] as const,
  BURST = ['b_burst', 'f1_shards', 'f2_erupt'] as const;
interface Beam {
  n: string;
  x: number;
  y: number;
  rot: number;
  len: number;
  h: number;
  t: number;
  life: number;
  a: number;
  add: boolean;
}

export class VexVfx {
  readonly st: TeStage;
  private readonly director = new ImpactDirector();
  private lastT = -1;
  private wasAlive = true;
  private b22Cur = -1;
  private beams: Beam[] = [];
  constructor(scene: Phaser.Scene, mine: boolean) {
    this.st = new TeStage(scene, 'vex', mine, 160);
  }
  takeShake() {
    return this.st.takeShake();
  }
  takeHitstop() {
    return this.director.take();
  }

  update(s: GameState, c: TeCtx) {
    const st = this.st,
      dt = s.phase === 'running' ? c.dt : 0,
      alive = s.player.hp > 0;
    if (s.time < this.lastT - 0.5 || (alive && !this.wasAlive)) {
      st.clear();
      st.resync();
      this.beams = [];
      this.b22Cur = -1;
    }
    this.lastT = s.time;
    this.wasAlive = alive;
    st.begin(dt);
    this.director.tick(dt);
    if (s.hero !== 'vex') {
      st.clear();
      this.beams = [];
      st.end(dt);
      return;
    }
    for (const e of st.events(s)) this.onEvent(e, s, c);
    if (this.b22Cur < 0) this.b22Cur = s.b22.ev.length ? s.b22.ev[s.b22.ev.length - 1].id : 0;
    for (const ev of s.b22.ev) {
      if (ev.id <= this.b22Cur) continue;
      this.b22Cur = ev.id;
      if (ev.kind === 'seal_blast') this.sealBlast(ev.x, ev.y, ev.n ?? 150, s, c.reduced);
    }
    if (alive && !s.cinema) {
      this.act(s, c);
      for (const f of s.hx.vf ?? []) this.field(f, s, c);
      this.marks(s);
    }
    this.drawBeams(dt);
    st.end(dt);
  }

  private beam(n: string, x: number, y: number, rot: number, len: number, h: number, life: number, a = 1, add = true) {
    if (this.beams.length < 16) this.beams.push({ n, x, y, rot, len, h, t: 0, life, a, add });
  }
  private drawBeams(dt: number) {
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const b = this.beams[i];
      b.t += dt;
      const u = b.t / b.life;
      if (u >= 1) {
        this.beams.splice(i, 1);
        continue;
      }
      const k = u < 0.12 ? u / 0.12 : 1 - ((u - 0.12) / 0.88) ** 1.5;
      this.st.band(b.n, b.x, b.y, b.rot, b.len, b.h * (1 - 0.3 * u), 0, { a: b.a * k, add: b.add, depth: DEPTH.over - 0.02 });
    }
  }
  /** a crescent cut bulging toward `al` (the plates bulge left), dark glass under a bright edge */
  private cut(f: number, x: number, y: number, al: number, w: number, life: number, a = 1, flip = false, dark = true) {
    const st = this.st,
      rot = al + Math.PI;
    if (dark) st.fx(CUT[f], x, y, { w: w * 1.04, w1: w * 1.1, life, rot, add: false, a: 0.55 * a, sy: flip ? -1 : 1 });
    st.fx(CUT[f], x, y, { w, w1: w * 1.12, life: life * 0.9, rot, a, sy: flip ? -1 : 1 });
  }

  // ------------------------------------------------------------------ held casts: guards, the Fang and Horizon charges, the Fang's lane
  private act(s: GameState, c: TeCtx) {
    const a = s.hx.act,
      st = this.st,
      p = s.player;
    if (!a) return;
    const t = st.clock,
      f = Math.min(2, p.form),
      br = s.b22.branches as string[];
    const hand = c.hand ?? { x: c.feetX + a.dirX * 20, y: c.feetY - 40 - c.lift };
    switch (a.act) {
      case 'parry_halo':
      case 'mirror_guard': {
        // a curved glass guard on the real guard direction and arc; the perfect window is tighter and brighter
        const mirror = a.act === 'mirror_guard',
          v = s.b22.vex,
          left = v.parryLeft ?? 0;
        if (a.t > left) break;
        const g = ang(v.guardDir.x, v.guardDir.y),
          arc = ((mirror ? S.mirrorArcDeg(br) : S.haloArcDeg(br)) * Math.PI) / 180,
          perfect = a.t <= (mirror ? S.mirrorPerfect(br) : S.haloPerfect(p.form, br)),
          rise = easeOut(clamp01(a.t / 0.08)),
          fade = clamp01((left - a.t) / 0.12);
        const R = mirror ? 50 : 44,
          gx = p.x + v.guardDir.x * R * 0.8,
          gy = p.y + BODY - 16 + v.guardDir.y * R * 0.45,
          pl = mirror ? 'f1_mirror' : 'b_halo',
          h = (mirror ? 104 : 84) * (perfect ? 1 : 1.1);
        st.draw(pl, gx, gy, {
          w: h * 0.5,
          h,
          rot: g + Math.PI,
          add: false,
          a: (perfect ? 0.65 : 0.4) * rise * fade,
          depth: v.guardDir.y < -0.3 ? DEPTH.under : DEPTH.over,
        });
        st.draw(pl, gx, gy, {
          w: h * 0.5,
          h,
          rot: g + Math.PI,
          a: (perfect ? 0.95 : 0.45) * rise * fade * (perfect ? 0.92 + 0.08 * Math.sin(t * 30) : 1),
          depth: v.guardDir.y < -0.3 ? DEPTH.under + 0.01 : DEPTH.over + 0.01,
        });
        st.arc(p.x, p.y + GY, R + 6, g - arc / 2, arc / (Math.PI * 2), RING[f], (perfect ? 0.75 : 0.35) * fade, perfect ? 2 : 1.4, false); // the true guard arc at the feet
        break;
      }
      case 'abyssal_fang': {
        const al = ang(a.dirX, a.dirY),
          tier = Math.min(3, a.tier ?? 0);
        if (!a.released) {
          // a violet blade forged hand-first: interlocking shards gather and the edge narrows and brightens by tier
          const L = 46 + 18 * tier + 10 * clamp01(a.charge / 1.6);
          st.draw('f1_blade', hand.x, hand.y, { w: L, h: L * 0.3, rot: al, ox: 0.06, add: false, a: 0.6 });
          st.draw('f1_blade', hand.x, hand.y, { w: L, h: L * 0.3, rot: al, ox: 0.06, a: 0.55 + 0.15 * tier });
          const n = c.reduced ? 2 : 2 + tier;
          for (let i = 0; i < n; i++) {
            const u = (t * 1.4 + i / n) % 1,
              d = L * (1.1 - 0.9 * u);
            st.draw(
              'f1_shards',
              hand.x + Math.cos(al) * d * 0.6 + Math.sin(i * 2.1) * 10 * (1 - u),
              hand.y + Math.sin(al) * d * 0.6 - Math.cos(i * 2.1) * 10 * (1 - u),
              { w: 12 + 3 * tier, rot: al + Math.PI, a: 0.8 * u },
            );
          }
          st.lane(
            p.x,
            p.y + GY,
            p.x + a.dirX * S.fangReach(tier),
            p.y + GY + a.dirY * S.fangReach(tier),
            S.fangHalfWidth,
            RING[1],
            0.3 + 0.1 * tier,
            1.2,
          ); // preview: the reach this tier would lunge
        } else if (a.hopT < 0.5) {
          // the committed lane on the real (wall-clipped) reach while the lunge resolves
          const k = 1 - clamp01((a.hopT - 0.25) / 0.25);
          st.lane(a.sx, a.sy + GY, a.tx, a.ty + GY, S.fangHalfWidth, RING[1], 0.7 * k, 2, 0.12 * k, DEEP[1]);
        }
        break;
      }
      case 'event_horizon':
        if (!a.released) {
          // a dense black-glass core between the hands, its rim articulated in suspended shards; tiers grow and re-arrange it
          const tier = Math.min(3, a.tier ?? 0),
            w = 26 + 9 * tier + 6 * clamp01(a.charge / 1.6);
          st.draw('f2_core', hand.x, hand.y, { w, rot: t * 0.8, add: false, a: 0.95 });
          st.draw('f2_core', hand.x, hand.y, { w: w * 1.02, rot: t * 0.8, a: 0.35 });
          const n = c.reduced ? 3 : 4 + 2 * tier;
          for (let i = 0; i < n; i++) {
            const an = -t * (0.8 + 0.2 * tier) + (i / n) * Math.PI * 2,
              r = w * (0.62 + 0.08 * tier) + 3 * Math.sin(t * 3 + i);
            st.draw('f1_shards', hand.x + Math.cos(an) * r, hand.y + Math.sin(an) * r * 0.6, {
              w: 8 + 2 * tier,
              rot: an + Math.PI,
              add: false,
              a: 0.85,
            });
          }
          st.ring(c.feetX, c.feetY, 22 + 8 * tier, RING[2], 0.25 + 0.12 * tier, 1.2);
        }
        break;
      default:
        break;
    }
  }

  // ------------------------------------------------------------------ committed fields (Riftbound / Voidheart): drawn straight from hx.vf
  private field(f: VexField, s: GameState, c: TeCtx) {
    const st = this.st,
      t = st.clock,
      red = c.reduced;
    switch (f.k) {
      case 'judg':
        if (f.t < S.judgDelay) {
          // a small space distortion at every committed point until its cut resolves
          const u = f.t / S.judgDelay;
          for (let i = 0; i + 2 < f.d.length; i += 3)
            st.draw('f2_distort', f.d[i], f.d[i + 1] + BODY, {
              w: S.judgR * (1.1 - 0.5 * u),
              rot: t * 2 + i,
              add: false,
              a: 0.35 + 0.4 * u,
            });
        }
        break;
      case 'seal': {
        // each saved seal point: a dark fissure under a faceted halo that fills toward its own rupture; the last, larger seal converges the chain
        const n = f.tier;
        for (let i = f.d[0]; i < n; i++) {
          const x = f.d[1 + i * 2],
            y = f.d[2 + i * 2],
            R = S.sealR(i, n, s.mods.sphereRadius),
            at = S.sealAt(i),
            u = clamp01(f.t / at),
            last = i === n - 1;
          st.draw('f1_seal', x, y + GY, { w: R * 2.1, ground: true, add: false, a: 0.06 + 0.3 * u * u * u, depth: DEPTH.ground });
          st.draw('f1_seal', x, y + GY, {
            w: R * 2.1 * (1.02 - 0.04 * u),
            ground: true,
            a: 0.32 * u * u * u * u,
            depth: DEPTH.ground + 0.001,
          });
          st.ring(x, y + GY, R, RING[1], 0.22 + 0.3 * u, last ? 1.8 : 1.2);
          st.arc(x, y + GY, R, -Math.PI / 2, u, RING[1], 0.85, last ? 2.4 : 1.8);
        }
        break;
      }
      case 'sever': {
        // the tear: preview carries the true width and the time to cut; the cut opens a dark tear with a silver boundary that the shocks reconnect
        const x1 = f.d[0],
          y1 = f.d[1],
          al = ang(x1 - f.x, y1 - f.y),
          L = Math.hypot(x1 - f.x, y1 - f.y),
          hw = S.severHalf(f.r, -1);
        if (f.t < S.severCutAt) {
          const u = f.t / S.severCutAt;
          st.lane(f.x, f.y + GY, x1, y1 + GY, hw, RING[2], 0.35 + 0.35 * u, 1.3);
          st.lane(f.x, f.y + GY, f.x + (x1 - f.x) * u, f.y + GY + (y1 - f.y) * u, hw * 0.2, HOT[2], 0.7, 1.2); // the time-to-cut front
        } else {
          const end = S.severShockAt(f.d[3]) + 0.15,
            k = clamp01((end + 0.35 - f.t) / 0.5);
          st.band('f2_tear', f.x, f.y + GY, al, L, hw * 2.6, 0, { add: false, a: 0.9 * k, depth: DEPTH.ground + 0.01 });
          st.band('f2_tear', f.x, f.y + GY, al, L, hw * 2.6, 0, { a: 0.5 * k, depth: DEPTH.ground + 0.02 });
          st.lane(f.x, f.y + GY, x1, y1 + GY, hw, HOT[2], 0.6 * k, 1.6);
        }
        break;
      }
      case 'domain': {
        // a dark glass boundary that follows Vex, broken concentric architecture, sparse moving slivers; it opens and closes as a seam
        const open = easeOut(clamp01(f.t / 0.4)),
          close = clamp01((S.domainDur - f.t) / 0.45),
          k = open * close,
          R = f.r;
        st.draw('f2_domain', f.x, f.y + GY, { w: R * 2.12, ground: true, add: false, a: 0.55 * k, depth: DEPTH.ground });
        st.draw('f2_distort', f.x, f.y + GY, { w: R * 1.5, ground: true, add: false, a: 0.18 * k, depth: DEPTH.ground });
        st.ring(f.x, f.y + GY, R, RING[1], 0.45 * k, 1.6);
        if (!red)
          for (let i = 0; i < 5; i++) {
            const an = t * (0.35 + 0.05 * i) + i * 1.257,
              r = R * (0.55 + 0.4 * hash(i));
            st.draw('f2_cut', f.x + Math.cos(an) * r, f.y + GY + Math.sin(an) * r * ELL - 8, {
              w: 30,
              rot: an + 1.3,
              add: false,
              a: 0.6 * k,
            });
          }
        break;
      }
      case 'horizon': {
        const tier = f.tier;
        if (f.d[4] === 0) {
          // the thrown core on its real path, a short dark wake
          const al = ang(f.d[0], f.d[1]),
            w = f.r * 2.4 + 6 * tier;
          if (!red)
            for (let k = 1; k <= 3; k++)
              st.draw('f2_core', f.x - Math.cos(al) * k * w * 0.32, f.y - Math.sin(al) * k * w * 0.32, {
                w: w * (1 - 0.2 * k),
                add: false,
                a: 0.5 - 0.13 * k,
              });
          st.draw('f2_core', f.x, f.y, { w, rot: t * 3, add: false, a: 1 });
          st.draw('f2_core', f.x, f.y, { w: w * 1.03, rot: t * 3, a: 0.4 });
        } else if (f.d[5] < S.horizonPullT) {
          // inward pressure for the real pull: the pull reach drawn true, the distortion closing on the core
          const u = f.d[5] / S.horizonPullT,
            P = S.horizonPull(tier);
          st.ring(f.x, f.y + GY, P, RING[1], 0.3, 1.3);
          st.arc(f.x, f.y + GY, P, -Math.PI / 2, 1 - u, RING[1], 0.75, 1.8);
          st.draw('f2_distort', f.x, f.y + GY, { w: P * 2.1 * (1 - 0.6 * u), ground: true, add: false, a: 0.45, depth: DEPTH.ground });
          st.draw('f2_core', f.x, f.y + BODY, { w: 34 + 18 * u, rot: -t * 5, add: false, a: 1 });
          st.draw('f2_aperture', f.x, f.y + BODY, { w: 60 + 30 * u, rot: t * 2, a: 0.45 });
        }
        break;
      }
      default:
        break;
    }
  }

  /** Oathbreaker marks: a deliberate dark-violet sigil under each real marked foe and a breakline that closes toward its own detonation */
  private marks(s: GameState) {
    const st = this.st,
      f = Math.min(2, s.player.form);
    for (const m of s.b22.marks) {
      if (m.src !== 'seal') continue;
      const e = s.enemies.find(x => x.id === m.enemy && x.hp > 0);
      if (!e) continue;
      const urg = clamp01(1 - m.t / VEX.r.fuse),
        r = e.radius + 16,
        gy = e.y + GY;
      st.draw(SIGIL[f === 1 ? 0 : f], e.x, gy, { w: r * 2.2, ground: true, add: false, a: 0.55, depth: DEPTH.ground + 0.002 });
      st.ring(e.x, gy, r, RING[f], 0.25 + 0.2 * urg, 1.2);
      st.arc(e.x, gy, r, -Math.PI / 2, urg, RING[f], 0.9, 2);
      const hy = e.y - e.radius - 34,
        beat = 0.5 + 0.5 * Math.sin(st.clock * (5 + urg * 16) + m.id),
        d = 5 + 1.5 * beat; // a small head glyph whose beat quickens with the fuse
      st.edgeHi
        .fillStyle(HOT[f], 0.6 + 0.35 * beat)
        .fillTriangle(e.x, hy - d, e.x + d * 0.6, hy, e.x - d * 0.6, hy)
        .fillTriangle(e.x, hy + d, e.x + d * 0.6, hy, e.x - d * 0.6, hy);
    }
  }
  private sealBlast(x: number, y: number, R: number, s: GameState, red: boolean) {
    // a controlled incision and burst on exactly that mark, at the real wave radius
    const st = this.st,
      f = Math.min(2, s.player.form);
    this.cut(f, x, y + BODY, -Math.PI / 2 + hash(x) * 0.8, 70, 0.24);
    st.fx(BURST[0], x, y + BODY, { w: 50, w1: 110, life: 0.28, rot: hash(y) * 3, a: 0.95 });
    st.fx(SIGIL[f === 1 ? 0 : f], x, y + GY, { w: R * 1.2, w1: R * 2.05, life: 0.35, ground: true, a: 0.7 });
    if (!red) st.fx('b_mirror', x, y + BODY, { w: 30, w1: 70, life: 0.3, rot: hash(x + y) * 6, a: 0.8 });
  }

  // ------------------------------------------------------------------ events: releases, contacts and resolutions
  private onEvent(e: AbilityEvent, s: GameState, c: TeCtx) {
    const st = this.st,
      red = c.reduced,
      n = e.n ?? 0,
      p = s.player,
      f = Math.min(2, p.form),
      tx = e.tx ?? e.x,
      ty = e.ty ?? e.y,
      br = s.b22.branches as string[];
    switch (e.kind) {
      // ---- base
      case 'auto_hit':
      case 'auto_finisher': {
        // three angular cuts from the real swing direction, the third heavier; only a hit draws contact
        const sk = s.hx.strike,
          al = ang(sk.x, sk.y),
          fin = e.kind === 'auto_finisher',
          hits = n,
          step = sk.step ?? 0;
        const cx = p.x + Math.cos(al) * 52,
          cy = p.y + BODY - 10 + Math.sin(al) * 30;
        this.cut(0, cx, cy, al, fin ? 120 : 92, fin ? 0.24 : 0.18, hits ? 1 : 0.55, step % 2 === 1);
        if (hits) {
          st.fx('b_seam', e.x, e.y + BODY, {
            w: fin ? 60 : 44,
            w1: fin ? 90 : 64,
            life: 0.16,
            rot: al + Math.PI / 2 + (step - 1) * 0.5,
            a: 0.9,
          });
          if (fin) {
            st.fx('b_burst', e.x, e.y + BODY, { w: 40, w1: 90, life: 0.22, rot: al, a: 0.9 });
            this.director.request('heavy', red);
            st.shake(0.0016, red);
          }
        }
        if (
          hits &&
          s.b22.marks.some(m => m.src === 'seal' && s.enemies.some(q => q.id === m.enemy && (q.x - e.x) ** 2 + (q.y - e.y) ** 2 < 900))
        )
          st.fx('b_sigil', e.x, e.y + BODY, { w: 20, w1: 46, life: 0.2, a: 0.8 }); // the mark bonus, only on a marked foe
        break;
      }
      case 'parry_perfect': {
        // only a real perfect parry: a sharp mirror break and a short directional riposte on the guard line
        const v = s.b22.vex,
          g = ang(v.guardDir.x, v.guardDir.y),
          R = S.riposteReach(br);
        st.fx('b_mirror', e.x, e.y + BODY - 10, { w: 50, w1: 130, life: 0.3, rot: g, a: 1 });
        st.fx('b_halo', e.x, e.y + BODY - 10, { w: 40, w1: 30, sy: 2.1, life: 0.18, rot: g + Math.PI, a: 1 });
        this.cut(0, p.x + v.guardDir.x * R * 0.6, p.y + BODY + v.guardDir.y * R * 0.35, g, R * 0.7, 0.2, 0.8);
        this.director.request('heavy', red);
        st.shake(0.0024, red);
        break;
      }
      case 'parry_guard':
        st.fx('b_halo', p.x + s.b22.vex.guardDir.x * 34, p.y + BODY - 16, {
          w: 30,
          w1: 34,
          sy: 2,
          life: 0.16,
          rot: ang(s.b22.vex.guardDir.x, s.b22.vex.guardDir.y) + Math.PI,
          a: 0.45,
        });
        break; // softened, never a counter
      case 'reversal_shift': {
        st.fx('b_seam', p.x, p.y + BODY - 14, { w: 20, w1: 70, sy: 1, life: 0.2, rot: Math.PI / 2, add: false, a: 0.85 });
        st.fx('b_seam', p.x, p.y + BODY - 14, { w: 20, w1: 70, life: 0.2, rot: Math.PI / 2, a: n ? 1 : 0.6 });
        break;
      }
      case 'reversal_blink': {
        // a paired dark-glass fracture at the real arrival; the departure seam closes
        const a = s.hx.act;
        if (a?.act === 'rift_reversal')
          st.fx('b_seam', a.sx, a.sy + BODY - 14, { w: 70, w1: 10, life: 0.22, rot: Math.PI / 2, add: false, a: 0.8 });
        st.fx('b_mirror', e.x, e.y + BODY - 14, { w: 40, w1: 70, life: 0.22, rot: -Math.PI / 2, add: false, a: 0.7 });
        st.fx('b_seam', e.x, e.y + BODY - 14, { w: 70, w1: 20, life: 0.22, rot: Math.PI / 2, a: 0.9 });
        break;
      }
      case 'reversal_riposte': {
        // a compact precision flare on the foes actually struck at the arrival
        const a = s.hx.act,
          perfect = !!a && a.act === 'rift_reversal' && a.charge === 1,
          R = S.reversalReach(s.mods.beamWidth);
        const hit = s.enemies
          .filter(q => q.hp > 0 && (q.x - e.x) ** 2 + (q.y - e.y) ** 2 <= (R + q.radius) ** 2)
          .sort((q1, q2) => (q1.x - e.x) ** 2 + (q1.y - e.y) ** 2 - ((q2.x - e.x) ** 2 + (q2.y - e.y) ** 2))
          .slice(0, n);
        for (const q of hit) {
          this.cut(0, q.x, q.y + BODY, ang(q.x - e.x, q.y - e.y), 64, 0.2);
          st.fx('b_burst', q.x, q.y + BODY, { w: 26, w1: 60, life: 0.2, rot: hash(q.id) * 3, a: 0.9 });
        }
        if (perfect) st.fx('b_sigil', e.x, e.y + GY, { w: 40, w1: 120, life: 0.3, ground: true, a: 0.8 }); // the real timing bonus reads separately
        if (n) {
          this.director.request('heavy', red);
          st.shake(0.002, red);
        }
        break;
      }
      case 'seal_mark':
        if (n > 0) st.fx('b_sigil', p.x, p.y + GY, { w: 60, w1: 140, life: 0.35, ground: true, a: 0.6 });
        break;
      case 'seal_detonate':
        if (n > 0) {
          this.director.request('heavy', red);
          st.shake(0.003, red);
        }
        break;
      // ---- Riftbound / Voidheart autos
      case 'vex_auto': {
        const step = n & 3,
          form = (n >> 2) & 3,
          fin = (n & 32) !== 0,
          hits = (n >> 8) & 63,
          al = ang(tx - p.x, ty - p.y);
        if (form === 1) {
          // near, far, crossed, curved: each a different direction and depth, all inside the real reach
          const R = S.edgeReach,
            arc = (S.edgeArc(step) * Math.PI) / 180,
            w = R * (0.5 + 0.35 * Math.sin(arc / 2)),
            cx = p.x + Math.cos(al) * R * 0.5,
            cy = p.y + BODY - 10 + Math.sin(al) * R * 0.3;
          if (step === 2) {
            this.cut(1, cx, cy, al + 0.5, w, 0.2, 1, false);
            this.cut(1, cx, cy, al - 0.5, w, 0.2, 1, true);
          } else
            this.cut(
              1,
              cx + (step === 1 ? Math.cos(al) * 18 : 0),
              cy + (step === 1 ? Math.sin(al) * 10 : 0),
              al,
              step === 3 ? w * 1.35 : w,
              step === 3 ? 0.26 : 0.18,
              1,
              step === 1,
            );
          if (hits) st.fx('f1_shards', tx, ty + BODY, { w: fin ? 50 : 34, w1: fin ? 80 : 50, life: 0.18, rot: al, a: 0.9 });
          if (fin && hits) {
            this.director.request('heavy', red);
            st.shake(0.0018, red);
          }
        } else
          st.fx('f2_distort', p.x + Math.cos(al) * 24, p.y + BODY - 20 + Math.sin(al) * 14, {
            w: 14,
            w1: 30,
            life: 0.16,
            add: false,
            a: 0.6,
          }); // Voidheart: only the gesture at the hand; the cut is remote
        break;
      }
      case 'vex_judg_cut': {
        // a dark seam and a silver incision only when the delayed cut truly lands; a missed point only dissipates
        const ok = (n & 1) === 1,
          tier = (n >> 1) & 3,
          base = -0.6 + (tier === 1 ? 0.9 : 0) + hash(e.id) * 0.3;
        if (ok) {
          st.fx('b_seam', e.x, e.y + BODY, { w: 50, w1: 80, life: 0.2, rot: base, add: false, a: 0.9 });
          st.fx('f2_cut', e.x, e.y + BODY, { w: 70, w1: 90, life: 0.18, rot: base, a: 1 });
          if (tier >= 2) st.fx('f2_cut', e.x, e.y + BODY, { w: 64, w1: 84, life: 0.18, rot: base + 1.3, a: 0.9 });
        } else st.fx('f2_distort', e.x, e.y + BODY, { w: 40, w1: 20, life: 0.25, add: false, a: 0.4 });
        break;
      }
      // ---- Q
      case 'vex_q_guard': {
        const k = n & 7,
          v = s.b22.vex,
          g = ang(v.guardDir.x, v.guardDir.y);
        if (k === 1) {
          st.fx('f1_shards', e.x, e.y + BODY - 10, { w: 50, w1: 140, life: 0.3, rot: g, a: 1 });
          st.fx('b_mirror', e.x, e.y + BODY - 10, { w: 40, w1: 110, life: 0.28, rot: g, a: 0.9 });
          this.director.request('heavy', red);
          st.shake(0.0024, red);
        } // contained outward prism split
        else if (k === 2)
          st.fx('f1_mirror', p.x + v.guardDir.x * 40, p.y + BODY - 16, { w: 30, w1: 34, sy: 1.6, life: 0.16, rot: g + Math.PI, a: 0.45 });
        else if (k === 4) {
          st.fx('f2_aperture', e.x, e.y + BODY - 20, { w: 70, w1: 20, life: 0.35, add: false, a: 0.85 });
          st.fx('f2_cut', e.x, e.y + BODY - 20, { w: 60, w1: 80, life: 0.2, rot: 0.6, a: 0.9 });
        } // the copy that stepped in
        break;
      }
      case 'vex_q_echo': {
        // a spectral echo emerges through a small cutout at the real target and strikes
        const k = n & 7,
          ff = k === 7 ? 2 : 1;
        st.fx(ff === 2 ? 'f2_aperture' : 'f1_portal', e.x - 18, e.y + BODY - 20, { w: 44, w1: 12, life: 0.3, add: false, a: 0.9 });
        this.cut(ff, e.x, e.y + BODY, -0.4 + k * 0.7, 80, 0.22, 1, k % 2 === 1, true);
        st.fx(ff === 2 ? 'f2_erupt' : 'f1_shards', e.x, e.y + BODY, { w: 30, w1: 60, life: 0.22, rot: k * 0.9, a: 0.85 });
        this.director.request('heavy', red);
        break;
      }
      case 'vex_q_legion':
        if ((n & 1023) > 0) {
          // three real spatial apertures open where the copies form
          for (const q of (s.hx.vf ?? []).filter(x => x.k === 'clone')) {
            st.fx('f2_aperture', q.x, q.y + BODY - 30, { w: 20, w1: 70, life: 0.4, add: false, a: 0.9, fadeIn: 0.05 });
            st.fx('f2_sigil', q.x, q.y + GY, { w: 30, w1: 90, life: 0.45, ground: true, a: 0.5 });
          }
        } else st.fx('f2_aperture', e.x, e.y + BODY - 30, { w: 60, w1: 8, life: 0.3, add: false, a: 0.7 });
        break; // that copy folds away
      case 'vex_q_clone_cut': {
        const al = ang(e.x - (e.tx ?? e.x - 1), e.y - (e.ty ?? e.y));
        this.cut(2, e.x, e.y + BODY, al, 60, 0.16, 0.9);
        break;
      }
      // ---- E
      case 'vex_e_open': {
        // the departure portal opens on Vex; a landing (bit 1) is marked before the arrival
        st.fx('f1_portal', e.x, e.y + BODY - 20, { w: 20, w1: 70, sy: 1.5, life: 0.3, add: false, a: 0.95, fadeIn: 0.04 });
        st.fx('f1_portal', e.x, e.y + BODY - 20, { w: 20, w1: 72, sy: 1.5, life: 0.28, a: 0.5 });
        if (n & 1) st.fx('f1_portal', tx, ty + BODY - 20, { w: 10, w1: 56, sy: 1.5, life: 0.34, delay: 0.08, add: false, a: 0.7 });
        break;
      }
      case 'vex_e_arrive': {
        // the streak runs the real departure-to-arrival path only when he actually crossed it
        if (n & 1) {
          const sx = e.tx ?? e.x,
            sy = e.ty ?? e.y,
            L = Math.hypot(e.x - sx, e.y - sy),
            al = ang(e.x - sx, e.y - sy);
          if (L > 8) this.beam('f1_blade', sx, sy + BODY - 16, al, L, 22, 0.22, 0.85);
          st.fx('f1_portal', e.x, e.y + BODY - 20, { w: 70, w1: 30, sy: 1.5, life: 0.25, add: false, a: 0.85 });
          st.fx('f1_portal', sx, sy + BODY - 20, { w: 70, w1: 10, sy: 1.5, life: 0.22, add: false, a: 0.8 });
        }
        break;
      }
      case 'vex_e_cut': {
        const hits = (n >> 8) & 63;
        if (n & 4) {
          // Dimensional Severance's main cut: a hard seam opening along the true lane
          const al = ang(tx - e.x, ty - e.y),
            L = Math.hypot(tx - e.x, ty - e.y),
            fld = (s.hx.vf ?? []).find(q => q.k === 'sever'),
            hw = fld ? S.severHalf(fld.r, -1) : 15;
          this.beam('f2_tear', e.x, e.y + BODY - 8, al, L, hw * 3, 0.3, 1, false);
          this.beam('f2_cut', e.x, e.y + BODY - 8, al, L, hw * 2, 0.24, 1);
          if (hits) {
            this.director.request('heavy', red);
            st.shake(0.0026, red);
          }
        } else {
          // Rift Execution: surgical short cut behind the target, or a grounded fallback slash
          const hop = (n & 1) === 1,
            R = S.execCutR(s.mods.beamWidth),
            al = ang(e.x - p.x, e.y - p.y);
          this.cut(1, e.x, e.y + BODY, al, hop ? 110 : 80, 0.24, hits ? 1 : 0.6);
          st.ring(e.x, e.y + GY, R, RING[1], 0.6, 1.6);
          st.fx('f1_seal', e.x, e.y + GY, { w: R * 1.4, w1: R * 2.05, life: 0.3, ground: true, a: hop ? 0.6 : 0.35 });
          if (hits) {
            st.fx('f1_shards', e.x, e.y + BODY, { w: 40, w1: 90, life: 0.24, rot: al, a: 1 });
            this.director.request('heavy', red);
            st.shake(hop ? 0.0026 : 0.0016, red);
          }
        }
        break;
      }
      case 'vex_e_shock': {
        // the reconnect at its true changed width
        const al = ang(tx - e.x, ty - e.y),
          L = Math.hypot(tx - e.x, ty - e.y),
          fld = (s.hx.vf ?? []).find(q => q.k === 'sever'),
          first = (n & 1) === 1,
          hw = fld ? S.severHalf(fld.r, first ? 0 : 1) : 20;
        this.beam('f2_tear', e.x, e.y + GY, al, L, hw * 2.4, 0.32, 0.8, false);
        this.beam('f2_tear', e.x, e.y + BODY, al, L, hw * 1.2, 0.26, 0.85);
        if (!red)
          for (let i = 0; i < 4; i++) {
            const u = (i + 0.5) / 4;
            st.fx('f2_erupt', e.x + (tx - e.x) * u, e.y + (ty - e.y) * u + GY, {
              w: 40,
              w1: 70,
              life: 0.35,
              oy: 0.9,
              rot: -0.4 + hash(i + e.id) * 0.8,
              a: 0.85,
            });
          }
        if ((n >> 8) & 63) {
          this.director.request('heavy', red);
          st.shake(0.0028, red);
        }
        break;
      }
      // ---- R
      case 'vex_r_erupt': {
        // explosions rise vertically from the real ground point at the real radius; the final seal is larger and heavier
        const last = (n & 32) !== 0,
          hits = (n >> 8) & 63,
          R = S.sealR(last ? 1 : 0, last ? 2 : 3, s.mods.sphereRadius);
        st.fx('f1_pillar', e.x, e.y + GY, { w: R * (last ? 0.8 : 0.6), w1: R * (last ? 0.95 : 0.7), life: 0.45, oy: 0.95, a: 1 });
        st.fx('f1_seal', e.x, e.y + GY, { w: R * 1.4, w1: R * 2.05, life: 0.35, ground: true, a: 0.8 });
        if (!red)
          st.fx('f1_shards', e.x, e.y + BODY - 20, { w: R * 0.5, w1: R * 1.1, life: 0.3, rot: -Math.PI / 2 + (hash(e.id) - 0.5), a: 0.9 });
        if (hits) {
          this.director.request(last ? 'finisher' : 'heavy', red);
          st.shake(last ? 0.0042 : 0.0016, red);
        }
        break;
      }
      case 'vex_r_cast':
        if (f === 2)
          st.fx('f2_domain', p.x, p.y + GY, {
            w: 40,
            w1: S.domainR(s.mods.sphereRadius) * 2.12,
            life: 0.4,
            ground: true,
            add: false,
            a: 0.7,
          });
        break;
      case 'vex_r_tick': {
        this.cut(2, e.x, e.y + BODY, -0.7 + (n & 3) * 0.5, 64, 0.18);
        st.fx('b_burst', e.x, e.y + BODY, { w: 20, w1: 46, life: 0.16, rot: hash(e.id) * 3, a: 0.7, tint: HOT[2] });
        break;
      } // only the selected targets
      case 'vex_r_end': {
        const R = S.domainR(s.mods.sphereRadius);
        st.fx('f2_domain', e.x, e.y + GY, { w: R * 2.12, w1: 30, life: 0.45, ground: true, add: false, a: 0.7 });
        st.fx('f2_domain', e.x, e.y + GY, { w: R * 2.12, w1: 30, life: 0.4, ground: true, a: 0.35, tint: 0xa98cff });
        break;
      }
      // ---- V
      case 'vex_v_tier':
        st.fx(f === 2 ? 'f2_aperture' : 'f1_shards', c.hand?.x ?? p.x, c.hand?.y ?? p.y - 40, {
          w: 30,
          w1: 60 + 16 * (n & 3),
          life: 0.22,
          a: 0.8,
        });
        break;
      case 'vex_v_release':
        if (((n >> 3) & 3) === 1) {
          const al = ang(tx - e.x, ty - e.y),
            L = Math.hypot(tx - e.x, ty - e.y);
          this.beam('f1_blade', e.x, e.y + BODY - 16, al, L + 40, S.fangHalfWidth * 1.6, 0.24, 1);
        }
        break; // the lunge's piercing cut on the real lane
      case 'vex_v_hit': {
        if (((n >> 3) & 3) === 2) {
          st.fx('f2_aperture', e.x, e.y, { w: 80, w1: 40, life: 0.3, add: false, a: 0.9 });
          break;
        } // Horizon contact: the pull begins (drawn by the field)
        const tier = n & 7,
          hits = (n >> 4) & 15,
          al = ang(e.x - (e.tx ?? e.x - 1), e.y - (e.ty ?? e.y));
        st.fx('f1_shards', e.x, e.y + BODY, { w: 50, w1: 110 + 16 * tier, life: 0.3, rot: al, a: 1 });
        this.cut(1, e.x, e.y + BODY, al, 90 + 10 * tier, 0.24);
        this.director.request(tier >= 3 ? 'finisher' : 'heavy', red);
        st.shake(0.0025 + 0.0008 * tier + 0.0003 * hits, red);
        break;
      }
      case 'vex_v_pulse': {
        const i = n & 31,
          tier = (n >> 5) & 7,
          hits = (n >> 8) & 63;
        if (((n >> 20) & 3) === 2) {
          // Horizon: the local dark mass eruption, then the later shock, each at its true radius
          const R = S.horizonPulseR(tier, i);
          if (i === 0) {
            st.fx('f2_erupt', e.x, e.y + GY, { w: R * 0.6, w1: R * 1.2, life: 0.5, oy: 0.9, a: 1 });
            st.fx('f2_erupt', e.x, e.y + GY, { w: R * 0.6, w1: R * 1.2, life: 0.5, oy: 0.9, flipX: true, a: 0.9 });
            st.fx('f2_core', e.x, e.y + BODY, { w: 70, w1: 20, life: 0.4, add: false, a: 1 });
          }
          st.fx('f2_domain', e.x, e.y + GY, { w: R * 1.2, w1: R * 2.05, life: 0.4, ground: true, add: false, a: 0.5, tint: 0x8a6cd8 });
          st.fx('f2_distort', e.x, e.y + GY, { w: R, w1: R * 2.05, life: 0.4, ground: true, a: 0.5 });
          if (hits || i === 0) {
            this.director.request(i === 0 ? 'finisher' : 'heavy', red);
            st.shake(i === 0 ? 0.004 : 0.0025, red);
          }
        } else {
          // Fang top tier: returning fracture waves along the real lane
          const a = s.hx.act;
          if (a?.act === 'abyssal_fang') {
            const al = ang(a.tx - a.sx, a.ty - a.sy);
            for (let k = 0; k < (red ? 2 : 4); k++) {
              const u = 1 - (k + 0.5) / 4;
              st.fx('f1_shards', a.sx + (a.tx - a.sx) * u, a.sy + (a.ty - a.sy) * u + BODY, {
                w: 40,
                w1: 60,
                life: 0.3,
                delay: k * 0.04,
                rot: al + Math.PI,
                a: 0.9,
              });
            }
          }
          if (hits) st.shake(0.0018, red);
        }
        break;
      }
      case 'vex_v_block':
        st.fx(f === 2 ? 'f2_distort' : 'b_mirror', e.x, e.y + BODY, { w: 30, w1: 50, life: 0.24, add: false, a: 0.6 });
        break; // the line stops visibly, no burst
      case 'vex_v_fizzle':
      case 'vex_v_miss':
        st.fx(f === 2 ? 'f2_distort' : 'f1_shards', e.x, e.y + BODY, { w: 30, w1: 50, life: 0.3, add: false, a: 0.4 });
        break;
      default:
        break;
    }
  }
  clear() {
    this.st.clear();
    this.beams = [];
  }
  destroy() {
    this.st.destroy();
  }
}

// ------------------------------------------------------------------ Judgment of the Exile (all three forms)
export class VexUlt {
  readonly st: TeStage;
  private form = 0;
  private marks = new Map<number, number>();
  private got = -1;
  private endT = -1;
  constructor(scene: Phaser.Scene, mine: boolean) {
    this.st = new TeStage(scene, 'vex', mine, 60);
  }
  takeShake() {
    return this.st.takeShake();
  }
  onEvent(kind: string, ev: { x: number; y: number; n?: number }, s: GameState, _chestY: number, calm: boolean) {
    const st = this.st,
      p = s.player,
      f = this.form;
    switch (kind) {
      case 'ult_start':
        this.form = Math.min(2, p.form);
        this.marks.clear();
        this.got = -1;
        this.endT = -1;
        st.fx(SIGIL[this.form], p.x, p.y + GY, { w: 40, w1: 200, life: 0.4, ground: true, add: false, a: 0.8 });
        break;
      case 'mark':
        this.marks.set(ev.n ?? -1, 0);
        break; // a real marked enemy gains its aperture
      case 'ult_mark':
        this.got = ev.n ?? 0;
        if (!this.got) this.endT = 0;
        break; // nobody in reach: the array contracts, nothing is cut
      case 'ult_judge': {
        // each real cut resolves one by one: a faceted seam with a dark silhouette and silver edge; the timed version earns a second edge
        const timed = (ev.n ?? 0) > 0,
          rot = -0.9 + hash(ev.x + ev.y) * 0.5;
        st.fx('b_seam', ev.x, ev.y + BODY, { w: 90, w1: 130, life: 0.26, rot, add: false, a: 0.95 });
        st.fx(CUT[f], ev.x, ev.y + BODY, { w: 90, w1: 120, life: 0.24, rot, a: 1 });
        if (timed) {
          st.fx(CUT[f], ev.x, ev.y + BODY, { w: 100, w1: 134, life: 0.26, rot: rot + 0.16, a: 0.85, tint: HOT[f] });
          st.fx(SIGIL[f], ev.x, ev.y + GY, { w: 40, w1: 110, life: 0.3, ground: true, a: 0.6 });
        }
        st.fx(f === 2 ? 'f2_aperture' : 'b_sigil', ev.x, ev.y - 60, { w: 50, w1: 8, life: 0.2, add: false, a: 0.9 }); // the aperture closes
        let best = -1,
          bd = 1e9;
        for (const [id] of this.marks) {
          const e = s.enemies.find(q => q.id === id);
          const d = e ? (e.x - ev.x) ** 2 + (e.y - ev.y) ** 2 : 0;
          if (d < bd) {
            bd = d;
            best = id;
          }
        }
        this.marks.delete(best);
        st.shake(timed ? 0.0035 : 0.0022, calm);
        break;
      }
      default:
        break;
    }
  }
  update(s: GameState, dt: number, _chestY: number, _calm: boolean) {
    const st = this.st,
      a = s.b22.ult.act,
      p = s.player,
      f = this.form,
      t = st.clock;
    st.begin(dt);
    if (a) {
      // a fine array of dark-glass seals folds into alignment around Vex; it contracts at the end (or at once when nothing was marked)
      if (this.endT >= 0) this.endT += dt;
      const open = easeOut(clamp01(a.t / S.ultMarkAt)),
        close = this.endT >= 0 ? clamp01(1 - this.endT / 0.35) : clamp01((a.dur - a.t) / 0.35),
        k = open * close,
        n = 8;
      for (let i = 0; i < n; i++) {
        const an = (i / n) * Math.PI * 2 + (1 - open) * 1.2,
          r = 70 * k + 10;
        st.draw(SIGIL[f], p.x + Math.cos(an) * r, p.y + GY + Math.sin(an) * r * ELL, {
          w: 22,
          ground: true,
          add: false,
          a: 0.85 * k,
          depth: DEPTH.ground + 0.003,
        });
      }
      st.ring(p.x, p.y + GY, 70 * k + 10, RING[f], 0.5 * k, 1.4);
      for (const [id] of this.marks) {
        // the impending-judgment aperture over each real mark until its cut
        const e = s.enemies.find(q => q.id === id && q.hp > 0);
        if (!e) {
          this.marks.delete(id);
          continue;
        }
        const y = e.y - e.radius - 40,
          w = 34 + 3 * Math.sin(t * 8 + id);
        st.draw(f === 2 ? 'f2_aperture' : 'b_sigil', e.x, y, { w, rot: t * 1.5, add: false, a: 0.9 });
        st.draw(f === 2 ? 'f2_aperture' : 'b_sigil', e.x, y, { w: w * 1.02, rot: t * 1.5, a: 0.45 });
      }
    } else this.marks.clear();
    st.end(dt);
  }
  clear() {
    this.st.clear();
    this.marks.clear();
  }
  destroy() {
    this.st.destroy();
  }
}
