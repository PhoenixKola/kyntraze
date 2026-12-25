/** Target Pass E (art: public/art/fx/te-astra/): Astra's ability presentation for all three forms (Gravity Sovereign, Astral Dominion, Singularity Empress)
 *  and her earned Worldbreaker. Owned by AstraFxView, her registered hero path; it reads only `hx.ax`, her act and her namespaced `astra:*` events.
 *  Every radius, orbit, line and clock goes through ./astraShapes. Mass and orbit, not stamps: wide plates are dark normal-blend ground layers under a
 *  crisp true-radius edge; light comes from metal crescents, crowns and the snaps themselves. */
import { clamp01, easeOut } from '../../../core/Math';
import type Phaser from 'phaser';
import type { GameState } from '../../../sim/GameState';
import { ACT, EV } from '../../../content/astraKit';
import { bladePos, type AstraOrbit } from '../../../sim/AstraCombat';
import { ImpactDirector } from '../impactDirector';
import { DEPTH, ELL, TeStage, hash } from './stage';
import { astraShapes as S } from './astraShapes';

const GY = 10,
  BODY = -14;
const RING = [0xe8b85a, 0x6fd6d0, 0xf4bf52] as const,
  HOT = [0xfff0c8, 0xe8fffd, 0xffe7a8] as const,
  DEEP = [0x061014, 0x07161c, 0x140802] as const;
const CRES = ['b_crescent', 'f1_crescent', 'f2_crescent'] as const,
  FIELD = ['b_field', 'f1_field', 'f2_field'] as const,
  RINGP = ['b_ring', 'f1_ring', 'f2_ring'] as const;
const FRONT = ['b_front', 'f1_annulus', 'f2_ring'] as const,
  BURST = ['b_burst', 'f1_burst', 'f2_burst'] as const,
  FRACT = ['b_fracture', 'f1_fracture', 'f2_fracture'] as const,
  COLUMN = ['b_column', 'f1_column', 'f2_column'] as const;
/** Form I's fracture plate is pale stone; it is tinted down to teal slate so it reads as a mark, not a disc */
const FRACT_TINT = [undefined, 0x4d7d86, undefined] as const;
export interface AstraCtx {
  dt: number;
  reduced: boolean;
  crowded: boolean;
  feetX: number;
  feetY: number /** her drawn body height (px) */;
  H: number;
}
interface Flash {
  x: number;
  y: number;
  r: number;
  t: number;
  life: number;
  col: number;
  w: number;
  dark: boolean;
}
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
  hw: number;
  col: number;
}

export class AstraVfx {
  readonly st: TeStage;
  private readonly director = new ImpactDirector();
  private lastT = -1;
  private wasAlive = true;
  private flashes: Flash[] = [];
  private beams: Beam[] = [];
  private snapK = 0;
  private lastC = { x: 0, y: 0 };
  constructor(scene: Phaser.Scene, mine: boolean) {
    this.st = new TeStage(scene, 'astra', mine, 150);
  }
  takeShake() {
    return this.st.takeShake();
  }
  takeHitstop() {
    return this.director.take();
  }

  update(s: GameState, c: AstraCtx) {
    const st = this.st,
      dt = s.phase === 'running' ? c.dt : 0,
      alive = s.player.hp > 0;
    if (s.time < this.lastT - 0.5 || (alive && !this.wasAlive)) this.reset();
    this.lastT = s.time;
    this.wasAlive = alive;
    st.begin(dt);
    this.director.tick(dt);
    for (const e of st.events(s)) this.onEvent(e.kind, e.x, e.y, e.n ?? 0, e.tx, e.ty, s, c);
    if (alive && !s.cinema) {
      this.crush(s, c);
      this.orbit(s, c);
      this.wells(s, c);
      this.verdict(s, c);
      this.ult(s, c);
      this.lift(s, c);
      this.shards(s, c);
    }
    this.drawFlashes(dt);
    this.drawBeams(dt);
    st.end(dt);
  }
  reset() {
    this.st.clear();
    this.st.resync();
    this.flashes = [];
    this.beams = [];
    this.snapK = 0;
  }
  clear() {
    this.st.clear();
    this.flashes = [];
    this.beams = [];
  }
  destroy() {
    this.st.destroy();
  }

  /** a crisp true-radius ring that fades: the edge of a resolved area at the moment it resolves */
  private flash(x: number, y: number, r: number, col: number, life = 0.35, w = 2.4, dark = false) {
    if (this.flashes.length < 24) this.flashes.push({ x, y, r, t: 0, life, col, w, dark });
  }
  private drawFlashes(dt: number) {
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i];
      f.t += dt;
      const u = f.t / f.life;
      if (u >= 1) {
        this.flashes.splice(i, 1);
        continue;
      }
      if (f.dark) this.st.ring(f.x, f.y, f.r, DEEP[0], 0.5 * (1 - u), f.w * 3);
      this.st.ring(f.x, f.y, f.r, f.col, 0.9 * (1 - u) ** 1.4, f.w);
    }
  }
  private beam(n: string, x: number, y: number, rot: number, len: number, h: number, life: number, a = 1, hw = 0, col: number = RING[2]) {
    if (this.beams.length < 14) this.beams.push({ n, x, y, rot, len, h, t: 0, life, a, hw, col });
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
      const k = u < 0.15 ? u / 0.15 : 1 - ((u - 0.15) / 0.85) ** 1.6;
      this.st.band(b.n, b.x, b.y, b.rot, b.len, b.h * (1 - 0.25 * u), u * 40, { a: b.a * k, depth: DEPTH.over - 0.02 });
      if (b.hw > 0)
        this.st.lane(
          b.x,
          b.y - BODY + GY,
          b.x + Math.cos(b.rot) * b.len,
          b.y - BODY + GY + Math.sin(b.rot) * b.len,
          b.hw,
          b.col,
          0.75 * k,
          1.8,
        );
    }
  }
  /** a crescent blade travelling along `al`, convex edge leading (base / Empress plates open to the right, the Dominion sickle bows downward) */
  private cres(f: number, x: number, y: number, al: number, w: number, a: number, depth: number = DEPTH.over, add = false) {
    this.st.draw(CRES[f], x, y, { w, rot: f === 1 ? al - Math.PI / 2 : al + Math.PI, a, add, depth });
  }

  // ------------------------------------------------------------------ events
  private onEvent(
    kind: string,
    x: number,
    y: number,
    n: number,
    tx: number | undefined,
    ty: number | undefined,
    s: GameState,
    c: AstraCtx,
  ) {
    const st = this.st,
      red = c.reduced,
      p = s.player,
      a = s.hx.ax,
      pf = Math.min(2, p.form),
      f2 = n & 3;
    switch (kind) {
      case EV.shard_hit: {
        const f = pf;
        st.fx(BURST[f], x, y + BODY, { w: 12, w1: f === 2 ? 34 : 28, life: 0.14, rot: hash(n + s.time) * 6, a: 0.85 });
        break;
      } // a small compressed contact, only on a real hit
      case EV.finisher: {
        // Sovereign Orbit: the converging blades' precision impact at its true radius
        const R = S.finisherR;
        st.fx('f2_ring', x, y + GY, { w: R * 2.3, w1: R * 0.5, life: 0.16, ground: true, a: 0.9 });
        st.fx('f2_burst', x, y + BODY, { w: 30, w1: R * 1.5, life: 0.3, delay: 0.08, a: 0.85 });
        this.flash(x, y + GY, R, RING[2], 0.3);
        this.director.request('heavy', red);
        break;
      }
      case EV.crush_cast: {
        const f = pf,
          r = a?.cr ?? 128;
        this.snapK = 0;
        this.lastC = { x, y };
        st.fx(RINGP[f], x, y + GY, { w: r * 2.6, w1: r * 2.04, life: 0.28, ground: true, a: 0.55 });
        break;
      } // the rim lands on the committed field
      case EV.crush_pull:
        if (n === 1 && a?.chain) {
          // Gravitic Collapse jump: the old rings dissolve and a gravitational current carries to the real next centre
          const r = a.chain.r,
            al = Math.atan2(y - this.lastC.y, x - this.lastC.x),
            d = Math.hypot(x - this.lastC.x, y - this.lastC.y);
          st.fx('f1_ring', this.lastC.x, this.lastC.y + GY, { w: r * 2.04, w1: r * 2.4, life: 0.3, ground: true, a: 0.5 });
          if (d > 4) this.beam('f1_tear', this.lastC.x, this.lastC.y + GY, al, d, 22, 0.34, 0.9);
          this.lastC = { x, y };
        }
        break;
      case EV.crush_snap:
      case EV.crush_slam: {
        const f = f2,
          r = a?.cr ?? 128,
          hits = n >> 4,
          slam = kind === EV.crush_slam,
          k = this.snapK++,
          inner = f === 1 && k === 1,
          lifted = f === 2 && !slam;
        this.lastC = { x, y };
        st.fx(RINGP[f], x, y + GY, { w: r * 2 * (inner ? 0.8 : 1.05), w1: r * 0.5, life: 0.2, ground: true, a: lifted ? 0.55 : 0.95 }); // the ring compresses inward...
        st.fx(FRONT[f], x, y + GY, { w: r * 0.6, w1: r * 2.02, life: 0.38, delay: 0.14, ground: true, a: lifted ? 0.45 : 0.85 }); // ...then one gravity front breaks out to the true edge and settles
        if (!lifted)
          st.fx(FRACT[f], x, y + GY, {
            w: r * (slam ? 1.9 : 1.3),
            life: slam ? 1.3 : 0.8,
            delay: 0.12,
            ground: true,
            add: false,
            a: slam ? 0.85 : 0.5,
            fadeIn: 0.05,
            tint: FRACT_TINT[f],
          });
        if (slam) {
          st.fx('f2_shell', x, y + GY, { w: r * 0.6, w1: r * 2, life: 0.42, delay: 0.12, ground: true, a: 0.45 });
          st.fx('f2_burst', x, y + BODY, { w: 40, w1: r * 1.1, life: 0.34, delay: 0.12, a: 0.8 });
        }
        this.flash(x, y + GY, r, RING[f], 0.32, slam ? 3 : 2.2, slam);
        if (hits || slam) {
          this.director.request(slam || f === 0 ? 'finisher' : 'heavy', red);
          st.shake(slam ? 0.0042 : lifted ? 0.0012 : 0.0026, red);
        }
        break;
      }
      case EV.orbit_hit: {
        const l = a?.lens;
        if (l?.tick && Math.abs(x - l.x) < 0.5 && Math.abs(y - l.y) < 0.5) {
          st.fx('f2_ring', x, y + GY, { w: l.r * 2.04, w1: l.r * 1.5, life: 0.26, ground: true, a: 0.5 });
          this.flash(x, y + GY, l.r, RING[2], 0.25, 1.6);
          break;
        } // an Imperial zone tick
        const f = a?.orbit?.f ?? pf;
        st.fx(BURST[f], x, y + BODY, { w: 14, w1: 36, life: 0.15, rot: hash(s.time * 7) * 6, a: 0.9 });
        this.director.request('common', red);
        break;
      }
      case EV.orbit_release:
        if (tx !== undefined && ty !== undefined) {
          const o = a?.orbit,
            len = Math.hypot(tx - x, ty - y),
            final = !!o && o.f === 2 && o.released && Math.abs(len - S.lineLen) < 1 && Math.abs(x - p.x) < 0.5;
          if (final) {
            // Celestial Arsenal: the orbit converges into one bounded piercing line, 320 long and 56 wide, with sharp end caps
            const al = Math.atan2(ty - y, tx - x);
            this.beam('f2_line', x, y + BODY, al, len, S.lineWidth, 0.42, 1, S.lineWidth / 2, RING[2]);
            st.fx('f2_burst', x + Math.cos(al) * 14, y + BODY + Math.sin(al) * 14, { w: 30, w1: 64, life: 0.22, a: 0.85 });
            st.fx('f2_burst', tx, ty + BODY, { w: 26, w1: 72, life: 0.3, delay: 0.06, a: 0.9 });
            this.director.request('finisher', red);
            st.shake(0.0032, red);
          } else {
            // one blade loosed from its real slot at the real target: the shot is instant, so the trail reaches the target now
            const al = Math.atan2(ty + BODY - y, tx - x);
            this.beam('f2_line', x, y, al, Math.hypot(tx - x, ty + BODY - y), 9, 0.14, 0.95);
            st.fx('f2_burst', tx, ty + BODY, { w: 12, w1: 34, life: 0.16, a: 0.85 });
          }
        }
        break;
      case EV.orbit_end:
        if ((n & 3) === 1) {
          // Crown of Blades: the exact expiry burst around the crown's true centre
          const R = S.expiryR;
          st.fx('f1_annulus', x, y + GY, { w: R * 0.8, w1: R * 2.04, life: 0.4, ground: true, a: 0.85 });
          st.fx('f1_burst', x, y + BODY - 8, { w: 40, w1: 96, life: 0.3, a: 0.75 });
          this.flash(x, y + GY, R, RING[1], 0.34);
          this.director.request('heavy', red);
          st.shake(0.002, red);
        }
        break;
      case EV.horizon_absorb: {
        // an absorbed shot curls into the nearest well at its true point
        const w = this.nearestWell(s, x, y);
        if (!w) break;
        const f = w.f;
        st.fx(CRES[f], x, y + BODY, {
          w: 18,
          w1: 6,
          life: 0.26,
          vx: (w.x - x) / 0.26,
          vy: (w.y + BODY - 10 - y - BODY) / 0.26,
          spin: 14,
          a: 0.95,
          add: true,
        });
        st.fx(BURST[f], x, y + BODY, { w: 8, w1: 22, life: 0.12, a: 0.7 });
        break;
      }
      case EV.horizon_collapse: {
        const w = this.nearestWell(s, x, y),
          f = w?.f ?? f2,
          r = w?.r ?? 150;
        if (n & 8) {
          const R = r * S.aftershockR;
          st.fx(FRONT[f], x, y + GY, { w: R * 0.9, w1: R * 2.04, life: 0.45, ground: true, a: 0.7 });
          this.flash(x, y + GY, R, RING[f], 0.4, 2.2);
          st.shake(0.0018, red);
          break;
        } // the earned aftershock at its true reach
        st.fx(RINGP[f], x, y + GY, { w: r * 2.05, w1: r * 0.3, life: 0.22, ground: true, a: 0.95 });
        st.fx(BURST[f], x, y + BODY - 6, { w: 30, w1: r * (f === 2 ? 1.2 : 1.05), life: 0.4, delay: 0.16, a: 0.9 });
        st.fx(FRACT[f], x, y + GY, {
          w: r * 1.6,
          life: 1.1,
          delay: 0.16,
          ground: true,
          add: false,
          a: 0.7,
          fadeIn: 0.05,
          tint: FRACT_TINT[f],
        });
        if (f === 2) {
          st.fx('f2_crown', x, y + GY, { w: r * 1.2, w1: 24, life: 0.24, ground: true, add: false, a: 0.95 });
          st.fx('f2_column', x, y + GY, { w: 46, w1: 64, life: 0.5, delay: 0.16, oy: 0.96, a: 0.8 });
        }
        this.flash(x, y + GY, r, RING[f], 0.4, 2.6, true);
        this.director.request('finisher', red);
        st.shake(0.0036, red);
        break;
      }
      case EV.verdict_snap: {
        const f = f2,
          R = S.verdictR(f),
          cy = c.feetY - c.H * 0.5;
        st.fx(f === 2 ? 'f2_ring' : 'f1_annulus', x, y + GY, { w: R * 2.1, w1: R * 0.4, life: 0.2, ground: true, a: 0.95 });
        if (f === 2) {
          // Decree: a wide richly shaded pressure shell with incandescent edges, a ground fracture on the real footprint, then falling dust
          st.fx('f2_shell', x, y + GY, { w: R * 0.5, w1: R * 2.04, life: 0.48, delay: 0.1, ground: true, a: 0.5 });
          st.fx('f2_fracture', x, y + GY, { w: R * 1.7, life: 1.3, delay: 0.1, ground: true, add: false, a: 0.62, fadeIn: 0.05 });
          if (!red)
            for (let i = 0; i < 10; i++) {
              const an = hash(i + 3) * Math.PI * 2,
                d = R * (0.2 + 0.6 * hash(i + 9));
              st.fx('f2_crescent', x + Math.cos(an) * d, y + Math.sin(an) * d * ELL - 40 - 30 * hash(i), {
                w: 9,
                life: 0.8,
                delay: 0.25 + 0.04 * i,
                vy: -40,
                ay: 260,
                spin: 4 * (hash(i) - 0.5),
                a: 0.85,
                add: false,
              });
            }
        } else {
          // Dominion: the silver halo's single heavy snap
          st.fx('f1_burst', x, cy, { w: 40, w1: R * 0.9, life: 0.34, delay: 0.1, a: 0.8 });
          st.fx('f1_fracture', x, y + GY, {
            w: R * 1.3,
            life: 1,
            delay: 0.1,
            ground: true,
            add: false,
            a: 0.5,
            fadeIn: 0.05,
            tint: FRACT_TINT[1],
          });
        }
        this.flash(x, y + GY, R, RING[f], 0.4, 2.8, f === 2);
        this.director.request('finisher', red);
        st.shake(f === 2 ? 0.0045 : 0.0035, red);
        break;
      }
      case EV.ult_cast: {
        const f = f2,
          R = S.ultR(f);
        st.fx(RINGP[f], x, y + GY, { w: R * 2.8, w1: R * 2.04, life: 0.45, ground: true, a: 0.6 });
        break;
      } // the ring assembles inward onto the real reach
      case EV.ult_slam: {
        const f = f2,
          R = S.ultR(f);
        st.fx(FRACT[f], x, y + GY, { w: R * 1.9, life: 1.7, ground: true, add: false, a: 0.9, fadeIn: 0.04, tint: FRACT_TINT[f] });
        st.fx(FRONT[f], x, y + GY, { w: R * 0.4, w1: R * 2.04, life: 0.46, ground: true, a: 0.9 });
        st.fx(COLUMN[f], x, y + GY, { w: 54, w1: 70, life: 0.55, oy: 0.96, a: 0.85 });
        st.fx(BURST[f], x, y + BODY - 10, { w: 50, w1: R * 0.85, life: 0.36, a: 0.85 });
        if (f === 2) st.fx('f2_crown', x, y + GY, { w: R * 1.15, w1: R * 0.2, life: 0.2, ground: true, add: false, a: 0.9 });
        this.flash(x, y + GY, R, RING[f], 0.5, 3.2, true);
        this.director.request('finisher', red);
        st.shake(0.0062, red);
        break;
      }
      case EV.volley:
        if (tx !== undefined && ty !== undefined) {
          // the blades leave her hands: a small crescent flare pointed at the real first target
          const f = pf,
            al = Math.atan2(ty - y, tx - x),
            hx = c.feetX + Math.cos(al) * 16,
            hy = c.feetY - c.H * 0.55 + Math.sin(al) * 10;
          st.fx(BURST[f], hx, hy, { w: 8, w1: 24, life: 0.1, rot: al, a: 0.7 });
          if (!red) this.cres(f, hx, hy, al, 22, 0.55, DEPTH.over, true);
        }
        break;
      case EV.orbit_start: {
        const f = pf,
          R = a?.orbit?.r ?? 70;
        st.fx(f === 1 ? 'f1_annulus' : RINGP[f], x, y + GY, { w: R * 0.6, w1: R * 2.1, life: 0.3, ground: true, a: 0.75 });
        st.fx(BURST[f], c.feetX, c.feetY - c.H * 0.55, { w: 14, w1: 52, life: 0.2, a: 0.7 });
        this.flash(x, y + GY, R, RING[f], 0.26, 1.6);
        break;
      } // the blades unfurl out to the real orbit
      case EV.horizon_cast: {
        const f = pf,
          r = n || 150;
        st.fx(RINGP[f], x, y + GY, { w: r * 2.5, w1: r * 2.02, life: 0.32, ground: true, a: 0.7 });
        st.fx(BURST[f], x, y + BODY, { w: 40, w1: 12, life: 0.3, a: 0.6 });
        this.flash(x, y + GY, r, RING[f], 0.3, 1.8, true);
        break;
      } // the well folds in onto its true reach
      case EV.verdict_cast: {
        const f = Math.max(1, Math.min(2, n)),
          R = S.verdictR(f);
        st.fx(RINGP[f], x, y + GY, { w: R * 2.4, w1: R * 2.02, life: 0.36, ground: true, a: 0.6 });
        this.director.request('common', red);
        break;
      }
      case EV.verdict_pull: {
        const f = Math.max(1, Math.min(2, n)),
          R = S.verdictR(f);
        st.fx(f === 2 ? 'f2_ring' : 'f1_annulus', x, y + GY, { w: R * 2.04, w1: R * 1.5, life: 0.24, ground: true, a: 0.7 });
        st.shake(0.0014, red);
        break;
      } // the pull takes hold: the rim draws inward once
      case EV.fly_start: {
        const f = pf;
        st.fx(FRONT[f], x, y + GY, { w: 30, w1: 120, life: 0.34, ground: true, a: 0.6 });
        st.fx(COLUMN[f], x, y + GY, { w: 30, w1: 40, life: 0.3, oy: 0.96, a: 0.45 });
        st.shake(0.0012, red);
        break;
      } // a gravity push off the floor
      case EV.fly_land: {
        // the landing answers its weight: a soft settle ring, or (dive slam) a fracture and a gravity front out to the real reach
        const f = (n >> 1) & 3,
          slam = (n & 1) === 1,
          hits = n >> 4,
          r = slam ? 130 : 60;
        st.fx(slam ? FRONT[Math.min(2, f)] : RINGP[Math.min(2, f)], x, y + GY, {
          w: r * 0.4,
          w1: r * 2.02,
          life: slam ? 0.4 : 0.26,
          ground: true,
          a: slam ? 0.85 : 0.5,
        });
        if (slam) {
          st.fx(FRACT[Math.min(2, f)], x, y + GY, {
            w: r * 1.6,
            life: 1.0,
            ground: true,
            add: false,
            a: 0.7,
            fadeIn: 0.04,
            tint: FRACT_TINT[Math.min(2, f)],
          });
          this.flash(x, y + GY, r, RING[Math.min(2, f)], 0.34, 2.6, true);
          this.director.request(hits ? 'heavy' : 'common', red);
          st.shake(0.003, red);
        }
        break;
      }
      case EV.ult_lift: {
        const f = f2,
          R = S.ultR(f);
        st.fx(COLUMN[f], x, y + GY, { w: 40, w1: 60, life: 0.5, oy: 0.96, a: 0.7 });
        st.fx(RINGP[f], x, y + GY, { w: R * 2.02, w1: R * 1.6, life: 0.3, ground: true, a: 0.7 });
        this.flash(x, y + GY, R, RING[f], 0.3, 2.2);
        st.shake(0.0024, red);
        break;
      } // every foe in reach leaves the floor at once
      case EV.coil_pulse: {
        const f = Math.min(2, (n >> 8) & 3);
        st.fx(RINGP[f], x, y + GY, { w: 40, w1: 150, life: 0.32, ground: true, a: 0.55 });
        break;
      } // Orvath's coil tightens
      case EV.od_end: {
        const f = pf;
        st.fx(FRONT[f], x, y + GY, { w: 60, w1: 240, life: 0.45, ground: true, a: 0.5 });
        this.flash(x, y + GY, 110, RING[f], 0.4, 1.8);
        break;
      } // Overdrive releases: the held mass lets go outward
      default:
        break;
    }
  }
  private nearestWell(s: GameState, x: number, y: number) {
    let best = null as NonNullable<GameState['hx']['ax']>['wells'][number] | null,
      bd = 1e12;
    for (const w of s.hx.ax?.wells ?? []) {
      const d = (w.x - x) ** 2 + (w.y - y) ** 2;
      if (d < bd) {
        bd = d;
        best = w;
      }
    }
    return best;
  }

  // ------------------------------------------------------------------ Orbital Shards / Dominion Blades / Sovereign Orbit: the real shard timeline
  private shards(s: GameState, c: AstraCtx) {
    const a = s.hx.ax;
    if (!a) return;
    const f = Math.min(2, s.player.form),
      hx = c.feetX,
      hy = c.feetY - 30,
      W = [36, 40, 38][f];
    const at = (h: (typeof a.shards)[number], t: number) => {
      const out = t < h.hitT,
        u = out ? easeOut(t / h.hitT) : easeOut((t - h.hitT) / Math.max(0.05, h.dur - h.hitT));
      return out
        ? { x: h.x0 + (h.tx - h.x0) * u, y: h.y0 + (h.ty - 16 - h.y0) * u, out }
        : { x: h.tx + (hx - h.tx) * u, y: h.ty - 16 + (hy - h.ty + 16) * u, out };
    };
    for (const h of a.shards) {
      const q = at(h, h.t),
        pv = at(h, Math.max(0, h.t - 0.03)),
        al = Math.atan2(q.y - pv.y, q.x - pv.x) + (h.n % 2 ? 0.35 : -0.35) * (q.out ? 1 : 0);
      if (!c.reduced)
        for (let j = 2; j >= 1; j--) {
          const g = at(h, Math.max(0, h.t - 0.022 * j));
          this.cres(f, g.x, g.y, al, W * (1 - 0.12 * j), 0.28 / j, DEPTH.over - 0.01, true);
        } // a short honest wake: the same blade a few ms earlier
      this.cres(f, q.x, q.y, al, W, 1);
      this.cres(f, q.x, q.y, al, W * 1.05, 0.3, DEPTH.over + 0.01, true);
    }
  }

  // ------------------------------------------------------------------ Gravity Crush / Gravitic Collapse / Imperial Crush: the committed field
  private crush(s: GameState, c: AstraCtx) {
    const st = this.st,
      a = s.hx.ax,
      ac = s.hx.act,
      t = st.clock;
    if (!a) return;
    if (ac && ac.act === ACT.crush && a.cr > 0) {
      const f = ac.form,
        r = a.cr,
        x = a.cx,
        y = a.cy + GY,
        P = S.crushPulses(f),
        tW = easeOut(ac.t / S.crushWindup(f)),
        pulling = ac.t >= S.crushPullFrom(f);
      const prev = [0, ...P].filter(q => q <= ac.t).pop() ?? 0,
        next = P.find(q => q > ac.t);
      st.draw(FIELD[f], x, y, { w: r * 2.04, ground: true, add: false, a: (0.14 + 0.16 * tW) * (f === 1 ? 0.7 : f === 2 ? 0.8 : 1) });
      if (next !== undefined) {
        st.draw(RINGP[f], x, y, { w: r * 2 * (1.14 - 0.12 * tW), ground: true, a: (0.18 + 0.22 * tW) * (f === 1 ? 0.75 : 1) });
        st.arc(x, y, r, -Math.PI / 2, clamp01((ac.t - prev) / (next - prev)), RING[f], 0.8, 2.2);
      } // the rim, and a front filling toward the next real pulse
      st.ring(x, y, r, RING[f], 0.5 + 0.3 * tW, 2);
      if (pulling && !c.reduced) {
        // fine orbital lines contract and dust drifts inward, only inside the real pull region
        for (let k = 0; k < 3; k++) {
          const ph = (t * 1.25 + k / 3) % 1;
          st.ring(x, y, r * (1 - 0.72 * ph), RING[f], 0.32 * Math.sin(Math.PI * ph), 1.1, true);
        }
        for (let i = 0; i < 12; i++) {
          const u = (t * 0.9 + hash(i)) % 1,
            an = (i / 12) * Math.PI * 2 + t * 0.6,
            d = r * (0.95 - 0.85 * u);
          st.edgeHi
            .fillStyle(i % 3 ? RING[f] : HOT[f], 0.7 * Math.sin(Math.PI * u))
            .fillCircle(x + Math.cos(an) * d, y + Math.sin(an) * d * ELL - 4 * u, 1.4 + 1.2 * u);
        }
      }
    }
    const h = a.chain;
    if (h && h.snapAt !== null) {
      // Gravitic Collapse rebuilds at the real next centre for its own snap
      const u = clamp01(1 - (h.snapAt - h.t) / 0.16),
        y = h.y + GY;
      st.draw('f1_field', h.x, y, { w: h.r * 2.04, ground: true, add: false, a: 0.3 * u });
      st.ring(h.x, y, h.r, RING[1], 0.5 + 0.3 * u, 2);
      st.arc(h.x, y, h.r, -Math.PI / 2, u, RING[1], 0.85, 2.2);
    }
    const l = a.lens;
    if (l) {
      const k = 1 - l.t / l.dur,
        y = l.y + GY,
        fadeIn = clamp01(l.t / 0.2);
      if (l.tick) {
        const ph = (l.t % l.tick) / l.tick;
        st.draw('f2_field', l.x, y, { w: l.r * 2.04, ground: true, add: false, a: 0.16 * fadeIn * Math.min(1, k * 4) });
        st.ring(l.x, y, l.r, RING[2], 0.5 * Math.min(1, k * 4), 1.8);
        st.arc(l.x, y, l.r, -Math.PI / 2, ph, RING[2], 0.5, 1.6);
      } // the Imperial zone: lower-intensity but clearly active, exact boundary and real tick clock
      else {
        st.draw('b_field', l.x, y, { w: l.r * 2.04, ground: true, add: false, a: 0.12 * k, tint: 0x9fe6e2 });
        st.ring(l.x, y, l.r, 0x5fd0c8, 0.55 * k, 1.8);
      } // Gravity Lens: the slow region
    }
  }

  // ------------------------------------------------------------------ Orbit Blades / Crown of Blades / Celestial Arsenal
  private orbit(s: GameState, c: AstraCtx) {
    const st = this.st,
      a = s.hx.ax,
      o = a?.orbit;
    if (!o) return;
    const p = s.player,
      f = o.f,
      ox = o.cx ?? p.x,
      oy = o.cy ?? p.y,
      k = Math.min(1, o.t / 0.2) * (o.t > o.dur - 0.25 ? clamp01((o.dur - o.t) / 0.25) : 1),
      cy = oy - S.orbitLift;
    if (f !== 2) st.edge.lineStyle(1, RING[f], 0.18 * k).strokeEllipse(ox, cy, o.r * 2, o.r * 2 * S.orbitSquash); // a faint orbit track: no implied damage between the blades
    if (f === 1) {
      st.draw('f1_crown', ox, oy + GY, { w: o.r * 2.3, ground: true, add: false, a: 0.6 * k });
      st.draw('f1_crown', ox, oy + GY, { w: o.r * 2.3, ground: true, a: 0.35 * k });
      st.draw('f1_halo', ox, cy - 22, { w: o.r * 1.1, h: o.r * 0.42, a: 0.35 * k });
    } // the crown stays at its committed centre while she walks
    if (f === 2) {
      const hy = c.feetY - c.H * 0.95;
      st.draw('f2_ring', ox, hy, { w: o.r * 1.1, h: o.r * 0.4, add: false, a: 0.6 * k, depth: DEPTH.under });
    } // the arsenal's suspended rack behind her
    for (let i = 0; i < o.n + o.inner; i++) {
      const b = bladePos(o, ox, oy, i),
        back = b.y < cy,
        tg = Math.atan2(b.y - cy, b.x - ox) + Math.PI / 2,
        w = (i >= o.n ? 26 : f === 2 ? 40 : f === 1 ? 38 : 40) * (back ? 0.9 : 1),
        d = back ? DEPTH.under : DEPTH.over;
      if (!c.reduced)
        for (let j = 1; j <= 2; j++) {
          const g = bladePos({ ...o, t: Math.max(0, o.t - 0.028 * j) } as AstraOrbit, ox, oy, i);
          this.cres(f, g.x, g.y, tg, w * (1 - 0.1 * j), (0.26 / j) * k, d - 0.005, true);
        }
      this.cres(f, b.x, b.y, tg, w, k * (back ? 0.85 : 1), d);
    }
  }

  // ------------------------------------------------------------------ Event Horizon / Astral Horizon / Singularity Throne
  private wells(s: GameState, c: AstraCtx) {
    const st = this.st,
      a = s.hx.ax;
    if (!a) return;
    const t = st.clock;
    for (const w of a.wells) {
      const f = w.f,
        cAt = S.wellCollapseAt(f, w.dur),
        life = clamp01(w.t / 0.35),
        fade = w.collapsed ? clamp01(1 - (w.t - cAt) / 0.3) : 1,
        r = w.r * S.wellTight(f, w.t),
        x = w.x,
        y = w.y + GY,
        k = life * fade,
        u = clamp01(w.t / cAt);
      if (k <= 0.01) continue;
      if (f === 0) {
        // a grounded well: layered accretion disc (two counter-phased copies read as rotation without spinning a ground plate), dark mass centre
        const sw = 0.5 + 0.5 * Math.sin(t * 2.2);
        st.draw('b_well', x, y, { w: r * 2, ground: true, add: false, a: 0.3 * k * (0.6 + 0.4 * sw) });
        st.draw('b_well', x, y, { w: r * 2, ground: true, add: false, flip: true, a: 0.3 * k * (1 - 0.4 * sw) });
      } else if (f === 1) {
        // a mobile annular field around her with a clearly readable safe centre
        st.draw('f1_field', x, y, { w: r * 2.04, ground: true, add: false, a: 0.12 * k });
        st.draw('f1_annulus', x, y, { w: r * 2.06, ground: true, a: 0.3 * k });
        st.ring(x, y, r * S.safeR, 0xdff3f1, 0.45 * k, 1.2);
      } else {
        // the throne: black-gold singularity under concentric broken crown segments
        st.draw('f2_throne', x, y, { w: r * 2.02, ground: true, add: false, a: 0.38 * k });
        st.draw('f2_crown', x, y, { w: r * (1.15 - 0.15 * u), ground: true, add: false, a: 0.9 * k });
      }
      st.ring(x, y, r, RING[f], 0.6 * k, 2.2);
      st.arc(x, y, r, -Math.PI / 2, u, RING[f], 0.55 * k, 1.6); // the true pull edge and the fuse to the real collapse
      if (!c.reduced) {
        for (let j = 0; j < 3; j++) {
          const ph = (t * 0.8 + j / 3) % 1;
          st.ring(x, y, r * (1 - 0.8 * ph), RING[f], 0.3 * (1 - ph) * k, 1.1, true);
        } // inward trails
        const swirl = f === 1 && w.t < 1.8,
          n = 10;
        for (let i = 0; i < n; i++) {
          const an = (i / n) * Math.PI * 2 + t * (swirl ? 2.2 : 1.1),
            q = (t * 0.5 + hash(i + w.id)) % 1,
            d = r * (swirl ? 0.55 + 0.4 * hash(i) : 0.95 - 0.8 * q);
          st.edgeHi
            .fillStyle(i % 2 ? RING[f] : HOT[f], 0.6 * k * (swirl ? 1 : Math.sin(Math.PI * q)))
            .fillCircle(x + Math.cos(an) * d, y + Math.sin(an) * d * ELL - 6, 1.5);
        }
      }
      const core = (12 + 8 * u) * fade;
      st.edge.fillStyle(DEEP[f], 0.9 * k).fillEllipse(x, y - 2, core * 2, core * 2 * ELL);
      st.edgeHi.lineStyle(1.4, HOT[f], 0.7 * k).strokeEllipse(x, y - 2, core * 2.3, core * 2.3 * ELL);
    }
  }

  // ------------------------------------------------------------------ Dominion Verdict / Empress's Decree (the base V is locked: no form-0 path)
  private verdict(s: GameState, c: AstraCtx) {
    const ac = s.hx.act,
      st = this.st;
    if (!ac || ac.act !== ACT.verdict) return;
    const f = Math.max(1, ac.form),
      w = S.verdictWindup(f),
      sn = S.verdictSnapAt(f);
    if (ac.t >= sn) return;
    const R = ac.len || S.verdictR(f),
      x = c.feetX,
      y = s.player.y + GY,
      g = easeOut(ac.t / w),
      pull = ac.t >= w ? clamp01((ac.t - w) / (sn - w)) : 0,
      t = st.clock,
      headY = c.feetY - c.H * 1.02;
    st.draw(FIELD[f], x, y, { w: R * 2.04, ground: true, add: false, a: 0.14 * g });
    st.ring(x, y, R, RING[f], 0.35 + 0.45 * g, 2.2);
    if (pull > 0) st.arc(x, y, R, -Math.PI / 2, pull, RING[f], 0.85, 2.4);
    if (f === 1) {
      // a polished silver halo forms over her; mass gathers at the real radius
      st.draw('f1_halo', x, headY - 6 * g, { w: 74 * (0.6 + 0.4 * g), h: 30 * (0.6 + 0.4 * g), a: 0.9 * g });
      st.draw('f1_annulus', x, y, { w: R * 2 * (1.06 - 0.06 * pull), ground: true, a: 0.2 * g });
    } else {
      // a controlled gathering crown above her, dark mass pressure on the true ground boundary, suspended gilded fragments and compression rays
      st.draw('f2_ring', x, headY - 8 * g, { w: 92 * (0.6 + 0.4 * g), h: 36 * (0.6 + 0.4 * g), a: 0.95 * g, add: false });
      st.draw('f2_ring', x, headY - 8 * g, { w: 92 * (0.6 + 0.4 * g), h: 36 * (0.6 + 0.4 * g), a: 0.35 * g });
      st.edge.lineStyle(9, DEEP[2], 0.5 * g).strokeEllipse(x, y, R * 2 - 8, (R * 2 - 8) * ELL);
      const nf = c.reduced ? 3 : 7;
      for (let i = 0; i < nf; i++) {
        const an = (i / nf) * Math.PI * 2 + t * 0.4,
          d = R * (0.55 - 0.25 * pull);
        this.cres(
          2,
          x + Math.cos(an) * d,
          y + Math.sin(an) * d * ELL - 26 - 14 * g - 4 * Math.sin(t * 3 + i),
          an + Math.PI / 2,
          13,
          0.9 * g,
        );
      }
      if (!c.reduced)
        for (let i = 0; i < 16; i++) {
          const an = (i / 16) * Math.PI * 2,
            r0 = R * 0.98,
            r1 = R * (0.86 - 0.5 * pull);
          st.edgeHi
            .lineStyle(1.2, HOT[2], (0.15 + 0.5 * pull) * g)
            .lineBetween(x + Math.cos(an) * r0, y + Math.sin(an) * r0 * ELL, x + Math.cos(an) * r1, y + Math.sin(an) * r1 * ELL);
        }
    }
    if (!c.reduced)
      for (let i = 0; i < 14; i++) {
        const q = (t * (0.8 + 1.4 * pull) + i / 14) % 1,
          an = (i / 14) * Math.PI * 2 + ac.t * 1.2,
          d = R * (1 - q) * 0.96;
        st.edgeHi
          .fillStyle(i % 3 ? RING[f] : HOT[f], 0.7 * g * Math.sin(Math.PI * q))
          .fillCircle(x + Math.cos(an) * d, y + Math.sin(an) * d * ELL - 10 * q, 1.4 + 1.2 * q);
      } // bounded inward motes tracing the real pull
  }

  // ------------------------------------------------------------------ Worldbreaker
  private ult(s: GameState, c: AstraCtx) {
    const ac = s.hx.act,
      st = this.st;
    if (!ac || ac.act !== ACT.worldbreaker) return;
    const f = ac.form,
      R = S.ultR(f),
      sl = S.ultSlamAt(f),
      t = ac.t;
    if (t >= sl) return;
    const x = c.feetX,
      y = s.player.y + GY,
      g = easeOut(t / S.ultLiftAt),
      strain = t >= S.ultLiftAt ? clamp01((t - S.ultLiftAt) / (sl - S.ultLiftAt)) : 0,
      beat = 0.5 + 0.5 * Math.sin(st.clock * (6 + 18 * strain)),
      clk = st.clock;
    st.draw(FIELD[f], x, y, { w: R * 2.04, ground: true, add: false, a: 0.14 * g });
    if (f === 0) {
      st.draw('b_ring', x, y, { w: R * 2 * (1.2 - 0.18 * g), ground: true, a: 0.32 * g });
      st.draw('b_well', x, y, { w: 90 * (1 - 0.35 * strain), ground: true, add: false, a: 0.7 * g });
    } else if (f === 1) {
      st.draw('f1_ring', x, y, { w: R * 2 * (1.2 - 0.18 * g), ground: true, a: 0.32 * g });
      st.draw('f1_annulus', x, y, { w: R * 1.3 * (1 - 0.3 * strain), ground: true, a: 0.3 * g });
      st.draw('f1_halo', x, c.feetY - c.H * 1.1, { w: 120 * g, h: 46 * g, a: 0.7 * g });
      st.ring(x, y, R * 0.66, RING[1], 0.4 * g, 1.4);
    } else {
      st.draw('f2_throne', x, y, { w: R * 1.8, ground: true, add: false, a: 0.28 * g });
      st.draw('f2_ring', x, y, { w: R * 2 * (1.2 - 0.18 * g), ground: true, a: 0.3 * g });
      st.draw('f2_crown', x, y, { w: R * 1.1 * (1 - 0.35 * strain), ground: true, add: false, a: 0.9 * g });
    }
    st.ring(x, y, R, RING[f], (0.5 + 0.35 * g) * (strain > 0 ? 0.75 + 0.25 * beat : 1), 2.4);
    if (strain > 0) st.arc(x, y, R, -Math.PI / 2, strain, RING[f], 0.85, 2.6);
    if (!c.reduced)
      for (let i = 0; i < 18; i++) {
        const q = (clk * (0.7 + 1.2 * strain) + i / 18) % 1,
          an = (i / 18) * Math.PI * 2 + clk * 0.5,
          d = R * (1 - q) * 0.95;
        st.edgeHi
          .fillStyle(i % 3 ? RING[f] : HOT[f], 0.65 * g * Math.sin(Math.PI * q))
          .fillCircle(x + Math.cos(an) * d, y + Math.sin(an) * d * ELL - 14 * q, 1.5 + 1.4 * q);
      }
  }

  // ------------------------------------------------------------------ lifted enemies (presentation only: the sim keeps their positions)
  private lift(s: GameState, c: AstraCtx) {
    const a = s.hx.ax;
    if (!a) return;
    const st = this.st,
      f = Math.min(2, s.player.form),
      t = st.clock;
    for (const id of Object.keys(a.lift)) {
      const e = s.enemies.find(o => o.id === +id && o.hp > 0);
      if (!e) continue;
      const k = a.lift[+id],
        fy = e.y + e.radius * 0.75,
        sh = 1 - 0.3 * k;
      st.edge.fillStyle(0x000000, 0.32 * k).fillEllipse(e.x, fy, e.radius * 1.7 * sh, e.radius * 0.6 * sh);
      st.edgeHi
        .lineStyle(1.2, RING[f], 0.32 * k)
        .lineBetween(e.x - e.radius * 0.55, fy, e.x - e.radius * 0.4, e.y - 6 - 18 * k)
        .lineBetween(e.x + e.radius * 0.55, fy, e.x + e.radius * 0.4, e.y - 6 - 18 * k);
      if (!c.reduced)
        for (let i = 0; i < 2; i++) {
          const q = (t * 1.3 + i * 0.5 + hash(e.id)) % 1;
          st.edgeHi.fillStyle(HOT[f], 0.6 * k * (1 - q)).fillCircle(e.x + (i ? 6 : -6), fy - 30 * q * k, 1.4);
        }
    }
  }
}
