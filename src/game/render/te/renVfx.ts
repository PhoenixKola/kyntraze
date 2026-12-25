/** Target Pass E (art: public/art/fx/te-ren/): Ren's ability presentation for all three forms (Feral Pressure, Crimson Ascendant, Ashen Eclipse) and the earned Scarlet Cataclysm.
 *  One owner per move: every visual here is spawned from a real event (base hero events, ren_*, ash_*, b22 ult events) or read from the committed cast,
 *  and every footprint uses the sim's own radius / half-width / offsets through ./renShapes. Weight, recoil and pressure tied to the striking limb. */
import type Phaser from 'phaser';
import type { AbilityEvent, GameState, HeroCast } from '../../../sim/GameState';
import { REN } from '../../../content/heroKits';
import { REN_AUTO, REN_OD, REN_Q, REN_R, REN_V } from '../../../content/renCombat';
import { ASH_AUTO, ASH_E, ASH_Q, ASH_R, ASH_V, BRAND } from '../../../content/renEclipse';
import { ImpactDirector } from '../impactDirector';
import { DEPTH, ELL, TeStage, clamp01, easeOut, hash } from './stage';
import { renShapes as S, type RenUltEvent } from './renShapes';

/** sim point -> where its ground mark is drawn, and the body height of a strike on a foe */
const GY = 12,
  BODY = -10;
const EDGE = [0xff4434, 0xff9a3a, 0xe08a4c] as const,
  HOT = [0xff9a7a, 0xffc870, 0xf2b880] as const;
const pre = (f: number) => (f >= 2 ? 'f2_' : f === 1 ? 'f1_' : 'b_');
const ang = (dx: number, dy: number) => Math.atan2(dy, dx);
export interface TeCtx {
  dt: number;
  reduced: boolean;
  crowded: boolean;
  hand: { x: number; y: number } | null;
  feetX: number;
  feetY: number;
  lift: number;
}

export class RenVfx {
  readonly st: TeStage;
  private readonly director = new ImpactDirector();
  private lastT = -1;
  private wasAlive = true;
  constructor(scene: Phaser.Scene, mine: boolean) {
    this.st = new TeStage(scene, 'ren', mine);
  }
  takeShake() {
    return this.st.takeShake();
  }
  takeHitstop() {
    return this.director.take();
  }
  /** the move this frame is drawn in the cast's committed form, not the live one */
  private formOf(s: GameState, c?: HeroCast | null) {
    return Math.min(2, c?.form ?? s.player.form);
  }

  update(s: GameState, c: TeCtx) {
    const st = this.st,
      dt = s.phase === 'running' ? c.dt : 0,
      alive = s.player.hp > 0;
    if (s.time < this.lastT - 0.5 || (alive && !this.wasAlive)) {
      st.clear();
      st.resync();
    } // restart / retry / revive: nothing from the old run lingers
    this.lastT = s.time;
    this.wasAlive = alive;
    st.begin(dt);
    this.director.tick(dt);
    if (s.hero !== 'ren') {
      st.clear();
      st.end(dt);
      return;
    }
    for (const e of st.events(s)) this.onEvent(e, s, c);
    if (alive && !s.cinema) this.live(s, c, dt);
    if (alive) this.brands(s);
    st.end(dt);
  }

  // ------------------------------------------------------------------ continuous: telegraphs and in-flight bodies from the committed cast
  private live(s: GameState, c: TeCtx, dt: number) {
    const st = this.st,
      a = s.hx.act,
      p = s.player,
      red = c.reduced;
    if (!a) return;
    const f = this.formOf(s, a),
      P = pre(f),
      E = EDGE[f],
      H = HOT[f],
      t = st.clock,
      bodyY = c.feetY - 34 - c.lift,
      hand = c.hand ?? { x: c.feetX + a.dirX * 16, y: bodyY };
    switch (a.act) {
      case 'crimson_break': {
        // the combination's real reach and arc while it runs
        const R = S.breakReach(p.qRadius, a.form),
          al = ang(a.dirX, a.dirY),
          u = clamp01(a.beats / S.breakBeats(a.form));
        st.arc(p.x, p.y + GY, R, al - S.breakArc, (S.breakArc * 2) / (Math.PI * 2), E, 0.25 + 0.35 * u, 1.6, false);
        break;
      }
      case 'meteor_rush': {
        if (a.hop >= a.hops.length) break;
        const h = a.hops[a.hop],
          tx = a.tx ?? h.x,
          ty = a.ty ?? h.y,
          conf = h.id !== 0;
        if (a.hopT <= REN.e.hopTime) {
          // the comet: head on Ren's body, a tapered wake from where this hop began
          const L = Math.hypot(p.x - a.sx, p.y - a.sy),
            ra = ang(tx - a.sx, ty - a.sy),
            k = clamp01(a.hopT / REN.e.hopTime);
          st.draw(P + 'comet', hand.x, bodyY, {
            w: Math.max(48, Math.min(220, L + 40)) * (0.8 + (0.3 * a.hop) / Math.max(1, a.hops.length)),
            rot: ra,
            ox: 0.86,
            a: 0.95 - 0.3 * k,
            depth: DEPTH.under,
          });
          if (!red) st.draw('b_streak', hand.x, bodyY, { w: 46 + 30 * k, rot: ra, ox: 0.9, a: 0.8, depth: DEPTH.over });
        }
        // the next landing: a confirmed foe gets a sealed strike ring, a fallback rush only a dusty open ring (preview, not committed)
        const nr = S.rushBlast(conf, p.form, s.mods.beamWidth),
          pulse = 0.6 + 0.4 * Math.sin(t * 20);
        st.ring(h.x, h.y + GY, nr, conf ? E : 0xc8a890, conf ? 0.55 * pulse : 0.35, conf ? 2 : 1.2);
        if (conf) st.draw(P + 'ring', h.x, h.y + GY, { w: nr * 2.1, ground: true, a: 0.35 * pulse, depth: DEPTH.ground });
        break;
      }
      case 'bloodstar': {
        const R = S.bloodstarR(s.mods.sphereRadius),
          fl0 = REN.r.windup,
          fl1 = fl0 + REN.r.flight,
          u = clamp01(a.t / fl1),
          pulse = 0.5 + 0.5 * Math.sin(t * 18);
        if (a.t < fl1) {
          // committed landing seal: pressure shading inside, crisp edge, a progression front that closes as the dive lands
          st.draw(P + 'crack', a.tx, a.ty + GY, { w: R * 2.05, ground: true, a: 0.12 + 0.3 * u * u, depth: DEPTH.ground });
          st.draw(P + 'ring', a.tx, a.ty + GY, { w: R * 2.1 * (1 - 0.06 * pulse), ground: true, a: 0.25 + 0.35 * u, depth: DEPTH.ground });
          st.ring(a.tx, a.ty + GY, R, E, 0.6 + 0.3 * u, 2.2);
          st.arc(a.tx, a.ty + GY, R, ang(a.dirX, a.dirY) - Math.PI, u, H, 0.85, 2.6);
        }
        if (a.t < fl0) {
          // the red core compresses round the real launch, tension rising to the leap
          const k = a.t / fl0;
          st.draw('b_impact', hand.x, bodyY + 4, { w: 22 + 30 * k, rot: t * 4, a: 0.55 + 0.4 * k, depth: DEPTH.over });
          if (!red) st.draw('b_ring', c.feetX, c.feetY, { w: 150 - 90 * k, ground: true, a: 0.25 + 0.5 * k, depth: DEPTH.ground });
        } else if (a.t < fl1) {
          // a narrow travel trail from the launch to Ren's dive
          const L = Math.hypot(p.x - a.sx, p.y - a.sy);
          st.draw('b_comet', hand.x, bodyY, {
            w: Math.max(60, Math.min(260, L + 50)),
            rot: ang(a.tx - a.sx, a.ty - a.sy) + 0.25,
            ox: 0.86,
            a: 0.9,
            depth: DEPTH.under,
          });
        }
        break;
      }
      case 'infernal_cyclone': {
        const rs = p.qRadius / REN.base.qRadius,
          pullR = REN_Q.pullR * rs,
          tickR = REN_Q.tickR * rs,
          spinEnd = REN_Q.windup + REN_Q.spin,
          u = clamp01(a.t / spinEnd),
          k = clamp01((a.t - REN_Q.windup * 0.4) / 0.2);
        if (a.released) break;
        // the suction bed (pull reach, textured, no damage) under the narrower true damage ring of the spin ticks
        for (let i = 0; i < (red ? 1 : 3); i++) {
          const ph = (t * 1.6 + i / 3) % 1;
          st.draw('f1_vortex', p.x, p.y + GY, {
            w: pullR * 2.1 * (1.08 - 0.5 * ph),
            ground: true,
            a: 0.55 * k * Math.sin(Math.PI * ph),
            flip: i % 2 === 1,
            depth: DEPTH.ground,
          });
        }
        st.ring(p.x, p.y + GY, pullR, 0xffb070, 0.22 * k, 1.2);
        st.ring(p.x, p.y + GY, tickR, E, (0.45 + 0.3 * u) * k, 2.2);
        st.draw('f1_crack', p.x, p.y + GY, { w: tickR * 2 * (1.1 - 0.15 * u), ground: true, a: 0.3 * k, depth: DEPTH.ground });
        st.draw('f1_vortex', c.feetX, bodyY + 6, {
          w: tickR * 1.15,
          h: tickR * 0.55,
          a: 0.55 * k * (red ? 0.6 : 1),
          flip: Math.floor(t * 12) % 2 === 1,
          depth: DEPTH.over,
        });
        if (!red && !c.crowded && dt > 0 && hash(Math.floor(t * 40)) < 0.6) {
          const an = hash(t * 13.7) * Math.PI * 2,
            r = pullR * (0.85 + 0.2 * hash(t * 7.1));
          st.fx('f1_debris', p.x + Math.cos(an) * r, p.y + GY - 8 + Math.sin(an) * r * ELL, {
            w: 18,
            w1: 8,
            life: 0.35,
            vx: (-Math.cos(an) * r) / 0.35,
            vy: (-Math.sin(an) * r * ELL) / 0.35,
            a: 0.9,
            depth: DEPTH.over,
          });
        }
        break;
      }
      case 'scarlet_rampage': {
        const mode = a.charge,
          bw = s.mods.beamWidth;
        if (a.hop === 0 && mode !== 2) {
          const L = Math.hypot(p.x - a.sx, p.y - a.sy);
          if (L > 8)
            st.draw('f1_comet', hand.x, bodyY, {
              w: Math.min(200, L + 40),
              rot: ang(a.dirX, a.dirY),
              ox: 0.86,
              a: 0.8,
              depth: DEPTH.under,
            });
        }
        if (a.hop === 0 && mode === 2) {
          const L = Math.hypot(p.x - a.sx, p.y - a.sy);
          if (L > 8)
            st.draw('f1_comet', hand.x, bodyY, {
              w: Math.min(140, L + 20),
              rot: ang(a.dirX, a.dirY),
              ox: 0.86,
              a: 0.5,
              depth: DEPTH.under,
            });
        }
        if (a.hop === 1) {
          // drive: Ren and the seized foe travel together toward the validated lane end
          const d = a.hops[1],
            L = Math.hypot(p.x - a.sx, p.y - a.sy);
          st.draw('f1_comet', hand.x, bodyY, { w: Math.min(260, L + 70), rot: ang(a.dirX, a.dirY), ox: 0.9, a: 0.95, depth: DEPTH.under });
          if (!red)
            st.draw('f1_cone', hand.x + a.dirX * 20, bodyY, { w: 70, rot: ang(a.dirX, a.dirY), ox: 0.1, a: 0.6, depth: DEPTH.over });
          st.ring(d.x + a.dirX * 30, d.y + a.dirY * 30 + GY, S.rampageR('slam', bw), E, 0.4, 1.6); // the slam lands where the lane really ends
        }
        break;
      }
      case 'crimson_catastrophe': {
        const sr = s.mods.sphereRadius,
          fistR = REN_R.fistR * sr,
          finR = REN_R.finalR * sr,
          finAt = S.catFinalAt(),
          dir = a.dirX >= 0 ? 1 : -1;
        for (let k = a.beats; k < REN_R.hits; k++) {
          // each real fist point telegraphed on its own: its ring fills toward its own moment
          const pt = S.catPoint(a.tx, a.ty, k),
            at = S.catHitAt(k),
            u = clamp01(1 - (at - a.t) / 0.5),
            next = k === a.beats;
          st.draw('f1_crack', pt.x, pt.y + GY, { w: fistR * 2, ground: true, a: 0.1 + 0.25 * u, depth: DEPTH.ground });
          st.ring(pt.x, pt.y + GY, fistR, E, next ? 0.55 + 0.35 * u : 0.3, next ? 2.2 : 1.4);
          if (next) st.arc(pt.x, pt.y + GY, fistR, -Math.PI / 2, u, H, 0.85);
          if (next) {
            // the spectral fist gathers above its point and descends onto it at the real hit time
            const g = clamp01((a.t - (k === 0 ? 0 : S.catHitAt(k - 1))) / (at - (k === 0 ? 0 : S.catHitAt(k - 1)))),
              drop = (1 - easeOut(g)) * 150 + 20;
            st.draw('f1_fist', pt.x, pt.y + BODY - drop, {
              w: 70 + 30 * g,
              ox: 0.5,
              oy: 0.86,
              a: 0.35 + 0.6 * g,
              flip: (k % 2 === 1) === dir < 0,
              depth: DEPTH.over,
            });
          }
        }
        if (!a.released) {
          // the converging final: both fists from the sides onto the larger centre
          const u = clamp01(1 - (finAt - a.t) / (finAt - REN_R.windup)),
            w = 90 + 50 * u,
            off = REN_R.fistOffset * (1.8 - 1.5 * easeOut(u)),
            drop = (1 - easeOut(u)) * 120 + 30;
          st.draw('f1_crack', a.tx, a.ty + GY, { w: finR * 2, ground: true, a: 0.08 + 0.3 * u * u, depth: DEPTH.ground });
          st.ring(a.tx, a.ty + GY, finR, E, a.beats >= REN_R.hits ? 0.7 : 0.3, a.beats >= REN_R.hits ? 2.4 : 1.4);
          if (a.beats >= REN_R.hits) {
            st.arc(a.tx, a.ty + GY, finR, -Math.PI / 2, u, H, 0.9, 2.8);
            for (const sg of [-1, 1])
              st.draw('f1_fist', a.tx + sg * off, a.ty + BODY - drop, {
                w,
                ox: 0.5,
                oy: 0.86,
                a: 0.4 + 0.55 * u,
                flip: sg > 0,
                depth: DEPTH.over,
              });
          }
        }
        break;
      }
      case 'nova_fist': {
        if (!a.released) {
          // seed -> rotating bands -> held molten core -> contained furnace, inside the actual fist
          const tier = Math.min(3, a.tier ?? 0),
            u = clamp01(a.charge / REN_V.stages[2]),
            w = 18 + 34 * u + 6 * tier,
            pulse = tier >= 3 ? 1 + 0.06 * Math.sin(t * 30) : 1;
          if (tier >= 3)
            st.draw('f1_core', hand.x, hand.y, { w: w * 1.22 * pulse, a: 0.45, add: false, tint: 0x2a0604, depth: DEPTH.over - 0.02 });
          st.draw('f1_core', hand.x, hand.y, { w: w * pulse, rot: t * (2 + tier), a: 0.75 + 0.25 * u, depth: DEPTH.over });
          if (tier >= 1)
            st.draw('f1_vortex', hand.x, hand.y, {
              w: w * 2.1,
              h: w * 0.9,
              rot: 0.3,
              a: 0.35 + 0.12 * tier,
              flip: Math.floor(t * 10) % 2 === 1,
              depth: DEPTH.over + 0.01,
            });
          if (tier >= 2)
            st.draw('f1_ring', hand.x, hand.y, {
              w: w * 1.7,
              h: w * 1.7 * 0.5,
              a: 0.45,
              flip: Math.floor(t * 8) % 2 === 0,
              depth: DEPTH.over + 0.02,
            });
          if (tier >= 3 && !red && dt > 0 && hash(t * 31) < 0.5) {
            const an = hash(t * 9.3) * Math.PI * 2;
            st.fx('f1_debris', hand.x + Math.cos(an) * w * 1.6, hand.y + Math.sin(an) * w, {
              w: 14,
              w1: 4,
              life: 0.22,
              vx: -Math.cos(an) * w * 5,
              vy: -Math.sin(an) * w * 4,
              depth: DEPTH.over,
            });
          }
        } else if (a.hopT < REN_V.lunge) {
          // the lunge drives the mass forward with a tapered wake
          const L = Math.hypot(p.x - a.sx, p.y - a.sy),
            tier = a.tier ?? 0;
          st.draw('f1_comet', hand.x, bodyY, {
            w: Math.max(70, L + 40 + 20 * tier),
            rot: ang(a.dirX, a.dirY),
            ox: 0.88,
            a: 0.95,
            depth: DEPTH.under,
          });
          st.draw('f1_core', hand.x + a.dirX * 8, hand.y, { w: 28 + 10 * tier, a: 1, depth: DEPTH.over });
        }
        break;
      }
      case 'eclipse_maul':
        if (a.charge && a.beats < ASH_Q.strikes) st.ring(a.hops[0].x, a.hops[0].y + GY, 26, E, 0.35, 1.2);
        break;
      case 'ninefold_rupture': {
        const R = ASH_E.R * s.mods.beamWidth,
          u = clamp01(a.t / ASH_E.coil);
        if (a.hop === 0) {
          // nine articulated tail currents wind around the committed point from one common root ring, tightening with the coil
          st.draw('f2_crack', a.tx, a.ty + GY, { w: R * 2.05, ground: true, a: 0.1 + 0.3 * u * u, depth: DEPTH.ground });
          st.ring(a.tx, a.ty + GY, R, E, 0.55 + 0.35 * u, 2.2);
          st.arc(a.tx, a.ty + GY, R, -Math.PI / 2, u, H, 0.85);
          for (let i = 0; i < ASH_E.tails; i++) {
            const base = (i / ASH_E.tails) * Math.PI * 2,
              wind = u * (1.4 + 0.15 * (i % 3)),
              an = base + wind,
              r = R * (1.25 - 0.85 * easeOut(u)) * (0.9 + 0.1 * (i % 2)),
              x = a.tx + Math.cos(an) * r,
              y = a.ty + GY + Math.sin(an) * r * ELL;
            st.draw('f2_tail', x, y - 4, {
              w: (60 + 50 * u) * (0.8 + 0.08 * (i % 4)),
              h: (22 + 10 * u) * (i % 2 ? -1 : 1),
              rot: an + Math.PI * 0.62 + 0.25 * Math.sin(t * 7 + i),
              ox: 0.06,
              a: 0.25 + 0.65 * u,
              add: false,
              depth: DEPTH.under,
            });
          }
        } else if (a.hop === 1) {
          // the ragged pounce wake, from the real leap start to Ren
          const L = Math.hypot(p.x - a.sx, p.y - a.sy);
          if (L > 6)
            st.draw('f2_tail', a.sx, a.sy + BODY, {
              w: L + 30,
              h: 34,
              rot: ang(p.x - a.sx, p.y - a.sy),
              ox: 0.03,
              a: 0.75,
              add: false,
              depth: DEPTH.under,
            });
          st.ring(a.tx, a.ty + GY, R, E, 0.8, 2.4);
        }
        break;
      }
      case 'ashen_cataclysm': {
        if (a.beats > 0) break;
        const sr = s.mods.sphereRadius,
          hw = ASH_R.halfWidth * sr,
          RR = ASH_R.ruptureR * sr,
          u = clamp01(a.t / ASH_R.windup),
          e = u * u * (3 - 2 * u),
          al = ang(a.dirX, a.dirY);
        st.lane(a.sx, a.sy + GY, a.tx, a.ty + GY, hw, E, 0.35 + 0.45 * u, 2, 0.1 + 0.16 * u, 0x1a0a06);
        st.lane(a.sx, a.sy + GY, a.tx, a.ty + GY, hw * 0.35 * e, H, 0.25 * e, 1.2); // the committed lane at its true half-width and wall-clipped length
        for (let d = (t * 160) % 26; d < a.len; d += 26)
          for (const sg of [-1, 1])
            st.draw('f2_brand', a.sx + a.dirX * d - a.dirY * hw * sg, a.sy + GY + a.dirY * d + a.dirX * hw * sg * ELL * 1.6, {
              w: 10,
              a: (0.3 + 0.6 * u) * (1 - (d / a.len) * 0.5),
              depth: DEPTH.ground,
            });
        st.draw('f2_crack', a.tx, a.ty + GY, { w: RR * 2, ground: true, a: 0.08 + 0.25 * u, depth: DEPTH.ground });
        st.ring(a.tx, a.ty + GY, RR, E, 0.3 + 0.4 * u, 1.6);
        st.draw('f2_core', hand.x, hand.y, { w: 26 + 120 * e, a: 0.95, add: false, depth: DEPTH.over }); // the eclipse core crushed between the fists, black sun with a copper corona
        st.draw('f2_core', hand.x, hand.y, { w: (26 + 120 * e) * 1.08, a: 0.35 + 0.3 * u, depth: DEPTH.over + 0.01 });
        if (!red)
          st.draw('f2_fox', a.sx + a.dirX * 40, a.sy + BODY - 6, {
            w: 60 + 120 * e,
            rot: Math.cos(al) < 0 ? al + Math.PI : al,
            flip: Math.cos(al) < 0,
            a: 0.25 + 0.45 * e,
            add: false,
            depth: DEPTH.under,
          });
        break;
      }
      case 'eclipse_fang': {
        const tier = Math.min(3, a.tier ?? 0),
          al = ang(a.dirX, a.dirY);
        if (!a.released) {
          // claw gauntlet built from the hand: claws, then molten seams, then a wrapping crescent, then the open fox jaws
          const w = 44 + 20 * tier + 4 * Math.sin(t * 16),
            k = clamp01(a.charge / ASH_V.stages[2]);
          st.draw('f2_impact', hand.x, hand.y, { w: w * (0.7 + 0.3 * k), rot: al + Math.PI, a: 0.35 + 0.35 * k, depth: DEPTH.over - 0.02 }); // the copper heat gathering in the hand
          st.draw('f2_claw', hand.x, hand.y, { w, rot: al, a: 0.95, add: false, depth: DEPTH.over });
          st.draw('f2_claw', hand.x, hand.y, { w: w * 1.05, rot: al, a: 0.4 + 0.15 * tier, depth: DEPTH.over + 0.01 });
          st.ring(c.feetX, c.feetY, 26 + 10 * tier, E, 0.25 + 0.15 * tier, 1.4); // the stance tightens with each real tier
          if (tier >= 2) st.draw('f2_arc', hand.x, hand.y, { w: w * 1.6, rot: al, a: 0.55, add: false, depth: DEPTH.over - 0.01 });
          if (tier >= 3) {
            const open = 6 + 3 * Math.sin(t * 12);
            st.draw('f2_jawU', hand.x + a.dirX * 14, hand.y - open, {
              w: w * 1.3,
              a: 0.85,
              flip: a.dirX < 0,
              add: false,
              depth: DEPTH.over + 0.02,
            });
            st.draw('f2_jawL', hand.x + a.dirX * 14, hand.y + open, {
              w: w * 1.2,
              a: 0.85,
              flip: a.dirX < 0,
              add: false,
              depth: DEPTH.over + 0.02,
            });
          }
        } else if (a.hopT < ASH_V.lunge) {
          const L = Math.hypot(p.x - a.sx, p.y - a.sy);
          st.draw('f2_tail', a.sx, a.sy + BODY, { w: L + 40, h: 30, rot: al, ox: 0.03, a: 0.7, add: false, depth: DEPTH.under });
          st.draw('f2_claw', hand.x, hand.y, {
            w: 60 + 16 * tier + Math.min(60, L * 0.3),
            h: 34 + 6 * tier,
            rot: al,
            a: 0.95,
            add: false,
            depth: DEPTH.over,
          });
        }
        break;
      }
      default:
        break;
    }
  }
  /** Ash Brands: three-stage singed embers on the foe that carries them (stacks, not damage), dimming as they expire */
  private brands(s: GameState) {
    const list = s.hx.brands;
    if (!list?.length) return;
    const st = this.st;
    for (const b of list) {
      const e = s.enemies.find(x => x.id === b.id && x.hp > 0);
      if (!e) continue;
      const left = clamp01((b.t - s.time) / 1.2),
        by = e.y - e.radius - 26;
      for (let i = 0; i < b.n; i++) {
        const an = -Math.PI / 2 + (i - (b.n - 1) / 2) * 0.9,
          x = e.x + Math.sin(an + Math.PI / 2) * 9,
          y = by - Math.cos(an + Math.PI / 2) * 3;
        st.draw('f2_brand', x, y, { w: 14 + 3 * b.n, a: (0.7 + 0.3 * Math.sin(st.clock * 7 + i)) * left, depth: DEPTH.over - 0.05 });
      }
      if (b.n >= BRAND.cap) st.ring(e.x, e.y + GY, e.radius + 8, EDGE[2], 0.45 * left, 1.4);
    }
  }

  // ------------------------------------------------------------------ events: release, contact and resolution beats
  private onEvent(e: AbilityEvent, s: GameState, c: TeCtx) {
    const st = this.st,
      red = c.reduced,
      n = e.n ?? 0,
      p = s.player,
      a = s.hx.act,
      hits = (n >> 8) & 63,
      tx = e.tx ?? e.x,
      ty = e.ty ?? e.y;
    const bodyY = c.feetY - 34 - c.lift,
      hand = c.hand ?? { x: c.feetX, y: bodyY };
    switch (e.kind) {
      // ---- Feral Pressure: Hammer Chain
      case 'auto_hit':
      case 'auto_finisher': {
        const fin = e.kind === 'auto_finisher',
          step = s.hx.strike.step,
          al = ang(s.hx.strike.x, s.hx.strike.y),
          hx = e.x,
          hy = e.y + BODY;
        if (step === 0)
          st.fx('b_cone', hand.x, hand.y, { w: 50, w1: 74, life: 0.14, rot: al, ox: 0.08, a: 0.9 }); // lead hand: a compact impact funnel
        else if (!fin)
          st.fx('b_arc', (hand.x + hx) / 2, (hand.y + hy) / 2, { w: 70, w1: 84, life: 0.15, rot: al + (step % 2 ? 0.55 : -0.55), a: 0.95 }); // crossing arc of compressed air
        if (hits > 0)
          st.fx('b_impact', hx, hy, { w: fin ? 64 : 34, w1: fin ? 96 : 50, life: fin ? 0.24 : 0.14, rot: al, a: 1 }); // the hit point flashes, not Ren's centre
        else st.fx('b_streak', hand.x, hand.y, { w: 40, w1: 56, life: 0.12, rot: al, ox: 0.9, a: 0.6 });
        if (fin && hits > 0) {
          // only the real finisher: the asymmetric pressure break and a crown of grit
          st.fx('b_arc', hx - Math.cos(al) * 14, hy, { w: 96, w1: 120, life: 0.2, rot: al + 0.3, a: 0.9 });
          st.fx('b_ring', e.x, e.y + GY, { w: 50, w1: 130, life: 0.3, ground: true, a: 0.8 });
          if (!red) {
            st.fx('b_debris', hx, hy - 4, { w: 60, w1: 90, life: 0.4, vy: -40, ay: 160, a: 0.95 });
            st.fx('b_dust', e.x, e.y + GY, { w: 70, w1: 120, life: 0.45, ground: true, sy: 0.7, add: false, a: 0.6 });
          }
          st.shake(0.0016, red);
        }
        break;
      }
      // ---- Crimson Break: the real beats build momentum, the last is the pressure front at the true reach
      case 'hero_q_beat': {
        const i = n >> 8,
          last = (n & 128) !== 0,
          hit = (n & 127) > 0,
          al = a ? ang(a.dirX, a.dirY) : ang(p.aimX, p.aimY),
          side = i % 2 ? 1 : -1,
          R = S.breakReach(p.qRadius, a?.form ?? 0);
        st.fx('b_streak', hand.x + Math.cos(al) * 8, hand.y + side * 4, {
          w: 44 + 7 * i,
          w1: 64 + 9 * i,
          life: 0.12,
          rot: al + side * 0.12,
          ox: 0.15,
          a: 0.95,
        });
        if (!last)
          st.fx('b_arc', e.x, e.y + BODY + side * 6, {
            w: 52 + 5 * i,
            w1: 66 + 6 * i,
            life: 0.13,
            rot: al + side * 0.7,
            flipX: side > 0,
            a: 0.75,
          });
        if (hit && !last)
          st.fx('b_impact', e.x + Math.cos(al) * 8, e.y + BODY, { w: 26 + 3 * i, w1: 40 + 4 * i, life: 0.12, rot: al + i * 1.3, a: 0.95 });
        if (last) {
          st.fx('b_impact', hand.x + Math.cos(al) * 18, hand.y, { w: 40, w1: 70, life: 0.2, rot: al, a: 1 }); // the compressed fist glow
          st.fx('b_cone', p.x, p.y + BODY, { w: R * 0.6, w1: R * 1.05, life: 0.26, rot: al, ox: 0.04, a: 0.85 }); // the pressure front out to the real reach
          if (hit) {
            st.fx('b_ring', e.x, e.y + GY, { w: 40, w1: 110, life: 0.3, ground: true, a: 0.75 });
            this.director.request('heavy', red);
            st.shake(0.002, red);
          }
          if (!red && hit) st.fx('b_debris', e.x, e.y + BODY, { w: 50, w1: 80, life: 0.35, vy: -30, ay: 140, a: 0.9 });
        }
        break;
      }
      // ---- Meteor Rush: a sharp localized collision per real hop; a fallback rush only scuffs the ground
      case 'rush_start':
        if (!red) st.fx('b_dust', p.x, p.y + GY, { w: 50, w1: 100, life: 0.35, ground: true, add: false, a: 0.5 });
        break;
      case 'rush_hop': {
        // each real hop launches toward its own landing: a crimson comet body and a ground scuff at take-off
        const h = a?.act === 'meteor_rush' ? a.hops[Math.min(a.hop, a.hops.length - 1)] : null,
          al = h ? ang(h.x - p.x, h.y - p.y) : a ? ang(a.dirX, a.dirY) : 0,
          L = h ? Math.hypot(h.x - p.x, h.y - p.y) : 60;
        st.fx('b_comet', hand.x, hand.y, {
          w: Math.max(70, Math.min(200, L + 50)),
          w1: Math.max(90, Math.min(230, L + 80)),
          life: 0.2,
          rot: al,
          ox: 0.15,
          vx: Math.cos(al) * L * 3,
          vy: Math.sin(al) * L * 3,
          a: 0.95,
          depth: DEPTH.under,
        });
        st.fx('b_streak', hand.x, hand.y, { w: 50, w1: 80, life: 0.12, rot: al, ox: 0.9, a: 0.85 });
        if (!red) st.fx('b_dust', p.x, p.y + GY, { w: 30, w1: 70, life: 0.3, ground: true, add: false, a: 0.45 });
        break;
      }
      case 'rush_strike': {
        const h = a?.act === 'meteor_rush' ? a.hops[Math.min(a.hop, a.hops.length - 1)] : null,
          conf = !!h?.id,
          r = S.rushBlast(conf, p.form, s.mods.beamWidth),
          al = a ? ang(a.dirX, a.dirY) : 0;
        if (conf) {
          st.fx('b_impact', e.x, e.y + BODY, { w: r * 0.9, w1: r * 1.5, life: 0.2, rot: al, a: 1 });
          st.fx('b_cone', e.x - Math.cos(al) * r * 0.3, e.y + BODY, { w: r * 0.9, w1: r * 1.4, life: 0.2, rot: al, ox: 0.05, a: 0.85 }); // the collision punches through the foe along the rush
          st.fx('b_ring', e.x, e.y + GY, { w: r * 0.8, w1: r * 2.05, life: 0.28, ground: true, a: 0.85 });
          if (!red)
            for (let k = 0; k < 3; k++)
              st.fx('b_debris', e.x, e.y + BODY, {
                w: 26,
                w1: 12,
                life: 0.4,
                vx: Math.cos(al + (k - 1) * 0.8) * 120,
                vy: -60 - 40 * k,
                ay: 300,
                rot: k,
                a: 0.9,
              });
          if (hits > 0) st.shake(0.0024, red);
        } else {
          st.fx('b_dust', e.x, e.y + GY, { w: r * 1.2, w1: r * 2.2, life: 0.4, ground: true, add: false, a: 0.65 });
          st.fx('b_ring', e.x, e.y + GY, { w: r * 1.2, w1: r * 2.05, life: 0.3, ground: true, a: 0.4 });
        }
        break;
      }
      // ---- Bloodstar Impact
      case 'bloodstar_leap':
        if (!red) st.fx('b_dust', p.x, p.y + GY, { w: 70, w1: 140, life: 0.4, ground: true, add: false, a: 0.55 });
        st.fx('b_ring', p.x, p.y + GY, { w: 40, w1: 120, life: 0.25, ground: true, a: 0.6 });
        break;
      case 'bloodstar_slam': {
        const R = S.bloodstarR(s.mods.sphereRadius);
        st.fx('b_crack', e.x, e.y + GY, { w: R * 2.0, w1: R * 2.08, life: 1.5, ground: true, add: false, a: 0.28, fadeIn: 0.02 }); // irregular fiery cracks reaching the real radius
        st.fx('b_crack', e.x, e.y + GY, { w: R * 2.0, w1: R * 2.08, life: 0.6, ground: true, a: 0.7, fadeIn: 0.02 });
        st.fx('b_impact', e.x, e.y + BODY - 6, { w: R * 0.45, w1: R * 0.9, life: 0.3, a: 1 }); // dense red-black centre, Ren stays readable above it
        st.fx('b_ring', e.x, e.y + GY, { w: R * 0.5, w1: R * 2.08, life: 0.42, ground: true, a: 0.95 }); // segmented shock front out to the radius
        if (!red) {
          for (let k = 0; k < (c.crowded ? 3 : 6); k++) {
            const an = (k / 6) * Math.PI * 2 + 0.4;
            st.fx('b_debris', e.x + Math.cos(an) * R * 0.3, e.y + BODY, {
              w: 34,
              w1: 16,
              life: 0.6,
              vx: Math.cos(an) * 160,
              vy: -120 - 60 * hash(k),
              ay: 380,
              rot: an,
              a: 0.95,
            });
          }
          st.fx('b_dust', e.x, e.y + GY, { w: R, w1: R * 2.3, life: 0.8, ground: true, add: false, a: 0.55 });
        }
        this.director.request('finisher', red);
        st.shake(0.0058, red);
        break;
      }
      case 'bloodstar_ring':
      case 'bloodstar_rebound': {
        // the separate later fronts, each at its own clock and its own real radius
        const r =
            S.ringRadius(s.hx.rings, e.x, e.y, e.kind === 'bloodstar_rebound' ? 'rebound' : 'ring') ??
            S.bloodstarR(s.mods.sphereRadius) * REN.r.ring,
          inner = e.kind === 'bloodstar_ring' ? r / REN.r.ring : r * 0.5;
        st.fx('b_ring', e.x, e.y + GY, { w: inner * 2, w1: r * 2.05, life: 0.38, ground: true, a: 0.9 });
        st.fx(pre(p.form) + 'ring', e.x, e.y + GY, { w: inner * 2.1, w1: r * 2.1, life: 0.45, ground: true, a: 0.45 });
        if (hits > 0 && e.kind === 'bloodstar_rebound') {
          this.director.request('heavy', red);
          st.shake(0.0045, red);
        }
        break;
      }

      // ---- Crimson Fury
      case 'ren_auto': {
        const step = n & 3,
          fin = (n & 32) !== 0,
          al = ang(tx - e.x, ty - e.y),
          hx = tx,
          hy = ty + BODY,
          od = (n & REN_OD.bit) !== 0;
        if (step === 0)
          st.fx('f1_cone', hand.x, hand.y, { w: 50, w1: 78, life: 0.14, rot: al, ox: 0.08, a: 0.95 }); // jab: a pressure cone off the fist
        else if (step === 1)
          st.fx('f1_arc', c.feetX + Math.cos(al) * 20, c.feetY - 14 - c.lift, {
            w: 60,
            w1: 96,
            life: 0.17,
            rot: al + 0.35,
            vx: Math.cos(al) * 160,
            vy: Math.sin(al) * 80,
            a: 0.95,
          }); // kick: a crescent travelling with the foot
        else if (step === 2)
          st.fx('f1_arc', (hand.x + hx) / 2, (hand.y + hy) / 2, { w: 80, w1: 104, life: 0.18, rot: al - 1.1, flipX: true, a: 0.95 }); // hook: a curved flame drag
        else {
          st.fx('f1_plume', hx, ty + GY, { w: 40, w1: 64, life: 0.32, oy: 0.95, a: 0.95 });
          st.fx('f1_ring', p.x, p.y + GY, { w: 60, w1: REN_AUTO.finisherSweep * 2.05, life: 0.28, ground: true, a: 0.6 });
        } // uppercut: a rising plume and the real small sweep
        if (hits > 0) st.fx('f1_impact', hx, hy, { w: fin ? 56 : 32, w1: fin ? 92 : 48, life: fin ? 0.24 : 0.14, rot: al, a: 1 });
        if (fin && hits > 0) {
          if (!red) st.fx('f1_debris', hx, hy, { w: 50, w1: 80, life: 0.4, vy: -50, ay: 150 });
          st.shake(0.0014, red);
        }
        if (od && hits > 0 && !red) st.fx('f1_impact', hx, hy - 6, { w: 30, w1: 70, life: 0.2, rot: al + 2, a: 0.5 }); // Overdrive: a fox-flame echo only at the real strike
        break;
      }
      // ---- Infernal Cyclone
      case 'ren_q_start':
        st.fx('f1_crack', p.x, p.y + GY, { w: 60, w1: 120, life: 0.3, ground: true, add: false, a: 0.6 });
        break;
      case 'ren_q_tick': {
        const k = n & 3,
          tickR = REN_Q.tickR * (p.qRadius / REN.base.qRadius);
        st.fx('f1_arc', e.x, e.y + BODY - 4, {
          w: tickR * 1.7,
          w1: tickR * 2.0,
          life: 0.18,
          rot: k * (Math.PI / 2) + 0.4,
          sy: 0.55,
          a: 0.85,
        }); // a revolving band per real tick
        st.fx('f1_ring', e.x, e.y + GY, { w: tickR * 1.6, w1: tickR * 2.04, life: 0.16, ground: true, a: 0.5 });
        break;
      }
      case 'ren_q_release': {
        const R = REN_Q.releaseR * (p.qRadius / REN.base.qRadius);
        st.fx('f1_ring', e.x, e.y + GY, { w: R * 0.6, w1: R * 2.05, life: 0.4, ground: true, a: 1 }); // breaks outward along the true outer radius
        st.fx('f1_crack', e.x, e.y + GY, { w: R * 1.9, w1: R * 2.0, life: 0.9, ground: true, add: false, a: 0.28, fadeIn: 0.02 });
        st.fx('f1_crack', e.x, e.y + GY, { w: R * 1.9, w1: R * 2.0, life: 0.9 * 0.45, ground: true, a: 0.75, fadeIn: 0.02 });
        st.fx('f1_impact', e.x, e.y + BODY - 10, { w: R * 0.5, w1: R * 1.0, life: 0.28, a: 0.9 });
        if (!red)
          for (let k = 0; k < (c.crowded ? 4 : 8); k++) {
            const an = (k / 8) * Math.PI * 2;
            st.fx('f1_debris', e.x, e.y + BODY, {
              w: 22,
              w1: 10,
              life: 0.45,
              vx: Math.cos(an) * R * 1.6,
              vy: Math.sin(an) * R * 0.9 - 30,
              a: 0.9,
            });
          }
        st.shake(0.003, red);
        break;
      }
      // ---- Scarlet Rampage: three branches, never a fake grab
      case 'ren_e_start':
        if (!red) st.fx('f1_crack', p.x, p.y + GY, { w: 40, w1: 90, life: 0.3, ground: true, add: false, a: 0.5 });
        break;
      case 'ren_e_grab': {
        // the claws close round the real seized foe
        const al = a ? ang(a.dirX, a.dirY) : 0;
        for (const sg of [-1, 1])
          st.fx('f1_arc', e.x - Math.cos(al) * 6, e.y + BODY + sg * 10, {
            w: 54,
            w1: 40,
            life: 0.16,
            rot: al + sg * 1.9,
            flipX: sg > 0,
            a: 0.95,
          });
        if (n & 1) st.fx('f1_impact', e.x, e.y + BODY, { w: 30, w1: 50, life: 0.14, rot: al, a: 0.9 });
        break;
      }
      case 'ren_e_slam': {
        const R = S.rampageR('slam', s.mods.beamWidth);
        st.fx('f1_crack', e.x, e.y + GY, { w: R * 1.9, w1: R * 2.0, life: 1.0, ground: true, add: false, a: 0.28, fadeIn: 0.02 });
        st.fx('f1_crack', e.x, e.y + GY, { w: R * 1.9, w1: R * 2.0, life: 1.0 * 0.45, ground: true, a: 0.75, fadeIn: 0.02 });
        st.fx('f1_impact', e.x, e.y + BODY, { w: R * 0.5, w1: R * 0.95, life: 0.24, a: 1 });
        st.fx('f1_ring', e.x, e.y + GY, { w: R * 0.4, w1: R * 2.05, life: 0.34, ground: true, a: 0.9 });
        if (!red) st.fx('f1_debris', e.x, e.y + BODY, { w: 70, w1: 110, life: 0.5, vy: -60, ay: 200, a: 0.9 });
        st.shake(0.0034, red);
        break;
      }
      case 'ren_e_hit': {
        const mode = n & 3,
          R = S.rampageR(mode === 1 ? 'shoulder' : 'miss', s.mods.beamWidth),
          al = a ? ang(a.dirX, a.dirY) : 0;
        if (mode === 1) {
          // boss / shield / part: a shoulder-mounted compression cap and a short splintering contact
          st.fx('f1_cone', e.x - Math.cos(al) * 30, e.y + BODY, { w: 44, w1: 70, life: 0.16, rot: al, ox: 0.1, a: 0.95 });
          st.fx('f1_impact', e.x - Math.cos(al) * 10, e.y + BODY, { w: 34, w1: 60, life: 0.16, rot: al, a: hits > 0 ? 1 : 0.6 });
          st.fx('f1_ring', e.x, e.y + GY, { w: R * 0.6, w1: R * 2.05, life: 0.26, ground: true, a: 0.6 });
        } else {
          // nothing to seize: a short wake and the real fallback impact, no victim drawn
          st.fx('f1_ring', e.x, e.y + GY, { w: R * 0.6, w1: R * 2.05, life: 0.26, ground: true, a: 0.55 });
          if (!red) st.fx('f1_debris', e.x, e.y + BODY, { w: 40, w1: 60, life: 0.35, vy: -30, ay: 150, a: 0.7 });
          if (hits > 0) st.fx('f1_impact', e.x, e.y + BODY, { w: 30, w1: 50, life: 0.14, rot: al, a: 0.8 });
        }
        st.shake(0.0022, red);
        break;
      }
      // ---- Crimson Catastrophe
      case 'ren_r_mark':
        st.fx('f1_ring', e.x, e.y + GY, { w: 40, w1: REN_R.finalR * s.mods.sphereRadius * 2, life: 0.35, ground: true, a: 0.5 });
        break;
      case 'ren_r_hit': {
        const fin = ((n >> 5) & 1) === 1,
          R = (fin ? REN_R.finalR : REN_R.fistR) * s.mods.sphereRadius,
          side = (n >> 4) & 1;
        if (fin)
          for (const sg of [-1, 1])
            st.fx('f1_fist', e.x + sg * 22, e.y + BODY - 10, { w: 130, w1: 150, life: 0.22, oy: 0.86, flipX: sg > 0, a: 0.95 });
        else st.fx('f1_fist', e.x, e.y + BODY - 10, { w: 100, w1: 112, life: 0.18, oy: 0.86, flipX: side === 1, a: 0.95 });
        st.fx('f1_crack', e.x, e.y + GY, {
          w: R * 1.9,
          w1: R * 2.0,
          life: fin ? 1.3 : 0.8,
          ground: true,
          add: false,
          a: 0.28,
          fadeIn: 0.02,
        });
        st.fx('f1_crack', e.x, e.y + GY, { w: R * 1.9, w1: R * 2.0, life: (fin ? 1.3 : 0.8) * 0.45, ground: true, a: 0.75, fadeIn: 0.02 });
        st.fx('f1_impact', e.x, e.y + BODY, { w: R * 0.5, w1: R * (fin ? 1.1 : 0.9), life: fin ? 0.3 : 0.22, a: 1 });
        st.fx('f1_ring', e.x, e.y + GY, { w: R * 0.4, w1: R * 2.05, life: fin ? 0.45 : 0.3, ground: true, a: 0.9 });
        if (!red) st.fx('f1_debris', e.x, e.y + BODY, { w: R * 0.5, w1: R * 0.9, life: 0.5, vy: -70, ay: 220, a: 0.85 });
        if (fin) this.director.request('finisher', red);
        st.shake(fin ? 0.005 : 0.002, red);
        break;
      }
      // ---- Crimson Nova Fist
      case 'ren_v_tier':
        st.fx('f1_ring', hand.x, hand.y, { w: 30, w1: 60 + 20 * (n & 3), life: 0.24, sy: 0.55, a: 0.8 });
        break;
      case 'ren_v_release':
        st.fx('f1_cone', hand.x, hand.y, { w: 50, w1: 100, life: 0.18, rot: ang(tx - e.x, ty - e.y), ox: 0.06, a: 0.95 });
        break;
      case 'ren_v_hit': {
        // the inward beat before the tier's own pulses
        const tier = n & 3;
        st.fx('f1_ring', e.x, e.y + GY, { w: 120 + 30 * tier, w1: 30, life: 0.12, ground: true, a: 0.95 });
        st.fx('f1_core', e.x, e.y + BODY, { w: 50 + 12 * tier, w1: 20, life: 0.12, a: 1 });
        this.director.request(tier >= 3 ? 'finisher' : 'heavy', red);
        break;
      }
      case 'ren_v_pulse': {
        const i = n & 31,
          tier = (n >> 5) & 7,
          R = S.novaPulseR(tier, i);
        if (tier <= 1) {
          // compact: one contained burst
          st.fx('f1_impact', e.x, e.y + BODY, { w: R * 0.5, w1: R * 0.95, life: 0.24, a: 1 });
          st.fx('f1_ring', e.x, e.y + GY, { w: R * 0.5, w1: R * 2.05, life: 0.3, ground: true, a: 0.9 });
        } else if (tier === 2) {
          // the burst then two spiral pulses at their real clocks and radii
          if (i === 0) st.fx('f1_impact', e.x, e.y + BODY, { w: R * 0.55, w1: R * 1.0, life: 0.26, a: 1 });
          else st.fx('f1_vortex', e.x, e.y + GY, { w: R * 1.2, w1: R * 2.05, life: 0.3, ground: true, flipX: i === 2, a: 0.85 });
          st.fx('f1_ring', e.x, e.y + GY, { w: R * 0.6, w1: R * 2.05, life: 0.3, ground: true, a: 0.85 });
        } else if (i === 0) {
          // furnace eruption: core, plume, molten fissures to the eruption radius
          st.fx('f1_plume', e.x, e.y + GY, { w: R * 0.35, w1: R * 0.6, life: 0.45, oy: 0.95, a: 1 });
          st.fx('f1_impact', e.x, e.y + BODY - 8, { w: R * 0.6, w1: R * 1.2, life: 0.32, a: 1 });
          st.fx('f1_crack', e.x, e.y + GY, { w: R * 1.95, w1: R * 2.02, life: 1.4, ground: true, add: false, a: 0.28, fadeIn: 0.02 });
          st.fx('f1_crack', e.x, e.y + GY, { w: R * 1.95, w1: R * 2.02, life: 1.4 * 0.45, ground: true, a: 0.75, fadeIn: 0.02 });
          st.fx('f1_ring', e.x, e.y + GY, { w: R * 0.5, w1: R * 2.05, life: 0.36, ground: true, a: 1 });
          if (!red)
            for (let k = 0; k < (c.crowded ? 4 : 8); k++) {
              const an = (k / 8) * Math.PI * 2 + 0.2;
              st.fx('f1_debris', e.x, e.y + BODY, {
                w: 26,
                w1: 10,
                life: 0.7,
                vx: Math.cos(an) * 170,
                vy: -150 - 60 * hash(k + 3),
                ay: 360,
                a: 1,
              });
            }
          st.shake(0.0045, red);
        } else {
          // the later ring only strikes its band: drawn as a band between its true inner and outer edges
          const inner = REN_V.eruptR * 0.8;
          st.fx('f1_ring', e.x, e.y + GY, { w: inner * 2, w1: R * 2.05, life: 0.42, ground: true, a: 1 });
          st.fx('f1_vortex', e.x, e.y + GY, { w: inner * 2.1, w1: R * 2.1, life: 0.42, ground: true, a: 0.5 });
          st.shake(0.0028, red);
        }
        break;
      }
      case 'ren_v_block':
        st.fx('f1_impact', e.x, e.y + BODY, { w: 30, w1: 46, life: 0.16, a: 0.55 });
        break; // restrained: no eruption on a blocked hit
      case 'ren_v_miss':
        st.fx('f1_debris', e.x, e.y + BODY, { w: 36, w1: 20, life: 0.3, vy: -30, a: 0.6 });
        break;
      case 'ren_v_cancel':
        st.fx('f1_core', hand.x, hand.y, { w: 30, w1: 6, life: 0.2, a: 0.7 });
        break;

      // ---- Cinderfang Chain
      case 'ash_auto': {
        const beat = n & 3,
          fin = (n & 32) !== 0,
          al = ang(tx - e.x, ty - e.y),
          hx = tx,
          hy = ty + BODY;
        if (hits <= 0) {
          st.fx('f2_arc', hand.x, hand.y, { w: 40, w1: 56, life: 0.12, rot: al, add: false, a: 0.4 });
          break;
        }
        if (beat === 0)
          st.fx('f2_arc', hx, hy, { w: 76, w1: 96, life: 0.17, rot: al + 0.5, add: false, a: 0.95 }); // feral hook
        else if (beat === 1)
          st.fx('f2_arc', hx, ty + GY - 10, { w: 90, w1: 112, life: 0.17, rot: al - 0.2, sy: 0.55, add: false, a: 0.95 }); // low kick sweeping the ground
        else if (beat === 2)
          for (const sg of [-1, 1])
            st.fx('f2_claw', hx, hy, { w: 70, w1: 88, life: 0.18, rot: al + sg * 0.6, flipX: sg > 0, add: false, a: 0.95 }); // crossing claw
        else {
          st.fx('f2_arc', hx, hy - 10, {
            w: 90,
            w1: 120,
            life: 0.22,
            rot: -Math.PI / 2 + (Math.cos(al) < 0 ? -0.3 : 0.3),
            add: false,
            a: 0.95,
          });
          st.fx('f2_ring', p.x, p.y + GY, { w: 60, w1: ASH_AUTO.finisherSweep * 2.05, life: 0.3, ground: true, a: 0.6 });
        } // crushing uppercut
        st.fx('f2_impact', hx, hy, { w: fin ? 56 : 30, w1: fin ? 92 : 46, life: fin ? 0.24 : 0.14, rot: al, a: 1 });
        if (fin) {
          this.director.request('heavy', red);
          st.shake(0.0026, red);
        }
        break;
      }
      case 'ash_brand':
        st.fx('f2_brand', e.x, e.y - 30, { w: 12, w1: 26, life: 0.24, a: 0.95 });
        break;
      case 'ash_eruption': {
        // real brand consumption: compact copper fissures and ejected cinders, at the splash radius
        const stacks = n & 15;
        st.fx('f2_crack', e.x, e.y + GY, {
          w: BRAND.splashR * 1.4,
          w1: BRAND.splashR * 2.0,
          life: 0.8,
          ground: true,
          a: 0.95,
          fadeIn: 0.02,
        });
        st.fx('f2_impact', e.x, e.y + BODY, { w: 30 + 10 * stacks, w1: 50 + 14 * stacks, life: 0.22, a: 1 });
        if (!red) st.fx('f2_debris', e.x, e.y + BODY, { w: 40 + 10 * stacks, w1: 70, life: 0.5, vy: -70, ay: 160, a: 0.9 });
        break;
      }
      // ---- Eclipse Maul
      case 'ash_q_start':
        if (n & 1)
          st.fx('f2_tail', p.x, p.y + BODY, { w: 70, w1: 130, life: 0.24, rot: ang(tx - p.x, ty - p.y), ox: 0.04, add: false, a: 0.6 });
        break;
      case 'ash_q_hit': {
        const k = n & 15,
          last = (n & 16) !== 0,
          charged = (n & 32) !== 0,
          al = ang(tx, ty); // (tx, ty) is the unit aim vector for this event
        if (!charged) {
          st.fx('f2_tail', p.x, p.y + BODY, { w: 60, w1: 110, life: 0.22, rot: al, ox: 0.04, add: false, a: 0.5 });
          break;
        } // nothing ahead: only the real short lunge
        if (!last) {
          // a compressed smoky claw wake per real step
          st.fx('f2_claw', e.x, e.y + BODY, {
            w: 64,
            w1: 84,
            life: 0.14,
            rot: al + (k % 2 ? 0.45 : -0.45),
            flipX: k % 2 === 1,
            add: false,
            a: hits > 0 ? 0.95 : 0.4,
          });
          if (hits > 0) st.fx('f2_impact', e.x, e.y + BODY, { w: 26, w1: 40, life: 0.12, rot: al, a: 0.9 });
        } else {
          // the jaws converge on the true finisher area
          const R = ASH_Q.finalR * s.mods.beamWidth,
            fl = Math.cos(al) < 0;
          st.fx('f2_jawU', e.x - Math.cos(al) * 6, e.y + BODY - R * 0.35, {
            w: R * 1.0,
            w1: R * 0.9,
            life: 0.2,
            vy: R * 1.4,
            flipX: fl,
            add: false,
            a: 0.95,
          });
          st.fx('f2_jawL', e.x - Math.cos(al) * 6, e.y + BODY + R * 0.3, {
            w: R * 0.95,
            w1: R * 0.85,
            life: 0.2,
            vy: -R * 1.2,
            flipX: fl,
            add: false,
            a: 0.95,
          });
          st.fx('f2_impact', e.x, e.y + BODY, { w: R * 0.5, w1: R * 0.95, life: 0.24, delay: 0.07, a: 1 });
          st.fx('f2_ring', e.x, e.y + GY, { w: R * 0.5, w1: R * 2.05, life: 0.32, delay: 0.07, ground: true, a: 0.9 });
          if (hits > 0) {
            this.director.request('heavy', red);
            st.shake(0.003, red);
          }
        }
        break;
      }
      // ---- Ninefold Rupture
      case 'ash_e_rupture': {
        const R = ASH_E.R * s.mods.beamWidth;
        for (let i = 0; i < ASH_E.tails; i++) {
          const an = (i / ASH_E.tails) * Math.PI * 2 + 0.6;
          st.fx('f2_tail', e.x + Math.cos(an) * R * 0.5, e.y + GY - 4 + Math.sin(an) * R * 0.5 * ELL, {
            w: 70,
            w1: 30,
            life: 0.14,
            rot: an + Math.PI,
            vx: -Math.cos(an) * R * 3,
            vy: -Math.sin(an) * R * ELL * 3,
            ox: 0.06,
            add: false,
            a: 0.9,
          });
        } // the tails compress into the crater
        st.fx('f2_crack', e.x, e.y + GY, {
          w: R * 1.9,
          w1: R * 2.02,
          life: 1.6,
          ground: true,
          add: false,
          a: 0.28,
          delay: 0.06,
          fadeIn: 0.02,
        });
        st.fx('f2_crack', e.x, e.y + GY, { w: R * 1.9, w1: R * 2.02, life: 0.7, ground: true, a: 0.8, delay: 0.06, fadeIn: 0.02 }); // the incandescent fissure lattice
        st.fx('f2_impact', e.x, e.y + BODY, { w: R * 0.4, w1: R * 0.85, life: 0.28, delay: 0.06, a: 1 });
        st.fx('f2_ring', e.x, e.y + GY, { w: R * 0.4, w1: R * 2.05, life: 0.4, delay: 0.06, ground: true, a: 0.9 });
        if (!red) st.fx('f2_debris', e.x, e.y + GY, { w: R * 0.8, w1: R * 1.6, life: 0.6, delay: 0.06, ground: true, add: false, a: 0.7 });
        if (hits > 0) {
          this.director.request('finisher', red);
          st.shake(0.0056, red);
        }
        break;
      }
      // ---- Ashen Cataclysm
      case 'ash_r_strike': {
        // the fox-shaped attack surges from the lane root to its true far end at the lane's half-width
        const sx = tx,
          sy = ty,
          al = ang(e.x - sx, e.y - sy),
          len = Math.hypot(e.x - sx, e.y - sy),
          hw = ASH_R.halfWidth * s.mods.sphereRadius,
          fl = Math.cos(al) < 0,
          life = 0.3;
        st.fx('f2_fox', sx, sy + BODY - 4, {
          w: hw * 3.4,
          w1: hw * 3.6,
          life,
          vx: (e.x - sx) / life,
          vy: (e.y - sy) / life,
          rot: fl ? al + Math.PI : al,
          flipX: fl,
          add: false,
          a: 0.95,
          fadeIn: 0.05,
        });
        st.fx('f2_fox', sx, sy + BODY - 4, {
          w: hw * 3.4,
          w1: hw * 3.6,
          life,
          vx: (e.x - sx) / life,
          vy: (e.y - sy) / life,
          rot: fl ? al + Math.PI : al,
          flipX: fl,
          a: 0.35,
          fadeIn: 0.05,
        });
        st.fx('f2_tail', sx, sy + BODY, {
          w: len,
          w1: len,
          sy: ((hw * 1.4) / Math.max(1, len)) * (this.st.width('f2_tail') / Math.max(1, this.st.height('f2_tail'))),
          life: 0.5,
          rot: al,
          ox: 0.02,
          add: false,
          a: 0.7,
        });
        if (hits > 0) {
          this.director.request('heavy', red);
          st.shake(0.0035, red);
        }
        break;
      }
      case 'ash_r_rupture': {
        // the closing rupture: the convergence collapses toward its centre with a hot copper edge, then dark residual ash
        const R = ASH_R.ruptureR * s.mods.sphereRadius;
        st.fx('f2_ring', e.x, e.y + GY, { w: R * 2.05, w1: R * 0.4, life: 0.2, ground: true, a: 1 });
        st.fx('f2_crack', e.x, e.y + GY, {
          w: R * 1.9,
          w1: R * 2.0,
          life: 1.8,
          ground: true,
          add: false,
          a: 0.28,
          delay: 0.16,
          fadeIn: 0.02,
        });
        st.fx('f2_crack', e.x, e.y + GY, { w: R * 1.9, w1: R * 2.0, life: 1.8 * 0.45, ground: true, a: 0.75, delay: 0.16, fadeIn: 0.02 });
        st.fx('f2_impact', e.x, e.y + BODY, { w: R * 0.45, w1: R * 0.95, life: 0.3, delay: 0.16, a: 1 });
        st.fx('f2_core', e.x, e.y + BODY - 10, { w: R * 0.5, w1: R * 0.1, life: 0.28, add: false, a: 0.95 });
        if (!red) st.fx('f2_debris', e.x, e.y + GY, { w: R * 0.9, w1: R * 1.7, life: 0.9, delay: 0.16, ground: true, add: false, a: 0.75 });
        this.director.request(hits > 0 ? 'finisher' : 'common', red);
        st.shake(hits > 0 ? 0.0066 : 0.001, red);
        break;
      }
      // ---- Eclipse Fang
      case 'ash_v_release':
        st.fx('f2_arc', hand.x, hand.y, { w: 50, w1: 90, life: 0.16, rot: ang(tx - e.x, ty - e.y), add: false, a: 0.9 });
        break;
      case 'ash_v_hit':
        st.fx('f2_arc', e.x, e.y + BODY, {
          w: 54 + 12 * (n & 3),
          w1: 70 + 14 * (n & 3),
          life: 0.14,
          rot: ang(tx, ty) + 0.35,
          add: false,
          a: 1,
        });
        st.shake(0.0018, red);
        break; // a short edge cut per real piercing hit
      case 'ash_v_pulse': {
        const i = n & 31,
          tier = (n >> 5) & 7,
          R = S.fangPulseR(tier, i),
          fl = (a?.dirX ?? 1) < 0;
        if (tier >= 3 && i < 2) {
          // the two jaw beats close on the real contact
          if (i === 0)
            st.fx('f2_jawU', e.x, e.y + BODY - R * 0.45, { w: R * 1.1, w1: R, life: 0.16, vy: R * 2, flipX: fl, add: false, a: 1 });
          else
            st.fx('f2_jawL', e.x, e.y + BODY + R * 0.4, {
              w: R * 1.05,
              w1: R * 0.95,
              life: 0.16,
              vy: -R * 1.8,
              flipX: fl,
              add: false,
              a: 1,
            });
          st.fx('f2_ring', e.x, e.y + GY, { w: R * 0.5, w1: R * 2.05, life: 0.26, ground: true, a: 0.8 });
          this.director.request('heavy', red);
          st.shake(0.003, red);
        } else if (tier >= 3) {
          // the eruption of every mark inside
          st.fx('f2_crack', e.x, e.y + GY, { w: R * 1.9, w1: R * 2.02, life: 1.5, ground: true, add: false, a: 0.28, fadeIn: 0.02 });
          st.fx('f2_crack', e.x, e.y + GY, { w: R * 1.9, w1: R * 2.02, life: 0.6, ground: true, a: 0.8, fadeIn: 0.02 });
          st.fx('f2_impact', e.x, e.y + BODY - 8, { w: R * 0.55, w1: R * 1.1, life: 0.32, a: 1 });
          st.fx('f2_ring', e.x, e.y + GY, { w: R * 0.4, w1: R * 2.05, life: 0.4, ground: true, a: 1 });
          if (!red) st.fx('f2_debris', e.x, e.y + BODY, { w: R * 0.6, w1: R * 1.1, life: 0.7, vy: -80, ay: 200, a: 0.9 });
          this.director.request('finisher', red);
          st.shake(0.005, red);
        } else {
          if (i === 0) st.fx('f2_impact', e.x, e.y + BODY, { w: R * 0.45, w1: R * 0.85, life: 0.24, a: 1 });
          else st.fx('f2_crack', e.x, e.y + GY, { w: R * 1.6, w1: R * 2.0, life: 0.6, ground: true, a: 0.8, fadeIn: 0.02 });
          st.fx('f2_ring', e.x, e.y + GY, { w: R * 0.5, w1: R * 2.05, life: 0.3, ground: true, a: 0.85 });
          if (hits > 0 && i === 0) {
            this.director.request('heavy', red);
            st.shake(0.0032, red);
          }
        }
        break;
      }
      case 'ash_v_block':
        st.fx('f2_impact', e.x, e.y + BODY, { w: 28, w1: 42, life: 0.16, a: 0.5 });
        break;
      case 'ash_v_miss':
        st.fx('f2_debris', e.x, e.y + BODY, { w: 40, w1: 24, life: 0.3, vy: -30, add: false, a: 0.6 });
        break;
      case 'ash_v_cancel':
        st.fx('f2_claw', hand.x, hand.y, { w: 40, w1: 20, life: 0.18, add: false, a: 0.6 });
        break;
      default:
        break;
    }
  }
  clear() {
    this.st.clear();
  }
  destroy() {
    this.st.destroy();
  }
}

// ------------------------------------------------------------------ Scarlet Cataclysm (all three forms)
export class RenUlt {
  readonly st: TeStage;
  private from: { x: number; y: number } | null = null;
  private charge: { x: number; y: number; hit: boolean; f: number } | null = null;
  private form = 0;
  private areaR: number | null = null;
  constructor(scene: Phaser.Scene, mine: boolean) {
    this.st = new TeStage(scene, 'ren', mine, 60);
  }
  takeShake() {
    return this.st.takeShake();
  }
  onEvent(kind: RenUltEvent, ev: { x: number; y: number; n?: number }, s: GameState, _chestY: number, calm: boolean) {
    const st = this.st,
      n = ev.n ?? 0,
      p = s.player,
      a = s.b22.ult.act;
    switch (kind) {
      case 'ult_start':
        this.form = Math.min(2, p.form);
        this.from = { x: p.x, y: p.y };
        this.charge = null;
        st.fx(pre(this.form) + 'ring', p.x, p.y + GY, { w: 160, w1: 60, life: 0.35, ground: true, a: 0.8 });
        break;
      case 'ult_charge': {
        // the real movement leaves a charged impact wake; a contact is stamped, a miss is not
        const P = pre(this.form),
          hit = n > 0,
          fx = this.from ?? { x: p.x, y: p.y },
          L = Math.hypot(ev.x - fx.x, ev.y - fx.y),
          al = a ? Math.atan2(a.dirY, a.dirX) : Math.atan2(ev.y - fx.y, ev.x - fx.x);
        this.charge = { x: ev.x, y: ev.y, hit, f: this.form };
        if (L > 10)
          st.fx(this.form === 2 ? 'f2_tail' : P + 'comet', fx.x, fx.y + BODY, {
            w: L + 60,
            w1: L + 60,
            life: 0.45,
            rot: Math.atan2(ev.y - fx.y, ev.x - fx.x),
            ox: this.form === 2 ? 0.02 : 0.1,
            add: this.form !== 2,
            a: 0.9,
          });
        if (hit) {
          st.fx(P + 'impact', ev.x + Math.cos(al) * 22, ev.y + BODY, { w: 70, w1: 130, life: 0.26, rot: al, a: 1 });
          st.fx(this.form === 1 ? 'f1_cone' : 'b_cone', ev.x, ev.y + BODY, { w: 60, w1: 120, life: 0.22, rot: al, ox: 0.05, a: 0.9 });
          st.shake(0.004, calm);
        } else
          st.fx(this.form === 2 ? 'f2_debris' : P + 'debris', ev.x, ev.y + BODY, {
            w: 40,
            w1: 60,
            life: 0.35,
            vy: -30,
            add: this.form !== 2,
            a: 0.6,
          });
        break;
      }
      case 'ult_collapse': {
        // the ground gives way at the real collapse footprint; a miss collapse is visibly weaker
        if (n > 1) {
          this.areaR = n;
          break;
        } // the sim's area event carries the true radius; the paired release (n = contact) draws it, once
        const P = pre(this.form),
          big = n > 0,
          R = this.areaR ?? S.ultCollapseR(big),
          x = ev.x,
          y = ev.y;
        this.areaR = null;
        st.fx(P + 'crack', x, y + GY, {
          w: R * 1.95,
          w1: R * 2.02,
          life: big ? 1.8 : 1.1,
          ground: true,
          add: false,
          a: 0.28,
          fadeIn: 0.02,
        });
        if (big) st.fx(P + 'crack', x, y + GY, { w: R * 1.95, w1: R * 2.02, life: 0.7, ground: true, a: 0.85, fadeIn: 0.02 });
        st.fx(P + 'ring', x, y + GY, { w: R * 0.3, w1: R * 2.05, life: big ? 0.5 : 0.38, ground: true, a: big ? 1 : 0.7 }); // the surface pressure wave, matched to the footprint
        st.fx(P + 'impact', x, y + BODY - 10, { w: R * 0.4, w1: R * (big ? 1.0 : 0.7), life: big ? 0.34 : 0.26, a: big ? 1 : 0.75 });
        if (big && !calm)
          for (let k = 0; k < 9; k++) {
            const an = (k / 9) * Math.PI * 2 + 0.3;
            st.fx(this.form === 2 ? 'f2_debris' : P + 'debris', x + Math.cos(an) * R * 0.4, y + BODY, {
              w: 34,
              w1: 18,
              life: 0.9,
              vx: Math.cos(an) * R * 0.8,
              vy: -200 - 80 * hash(k),
              ay: 420,
              rot: an,
              add: this.form !== 2,
              a: 1,
            });
          } // lifted hot debris, then it settles
        if (this.form === 0 && !calm)
          st.fx('b_dust', x, y + GY, { w: R, w1: R * 2.3, life: 1.0, delay: 0.25, ground: true, add: false, a: 0.6 });
        st.shake(big ? 0.0075 : 0.0045, calm);
        break;
      }
      default:
        break;
    }
  }
  update(s: GameState, dt: number, chestY: number, calm: boolean) {
    const st = this.st,
      a = s.b22.ult.act,
      p = s.player;
    st.begin(dt);
    if (a) {
      const P = pre(this.form),
        t = a.t,
        E = EDGE[this.form],
        H = HOT[this.form];
      if (t < 0.35) {
        // dense pressure compresses round the lead shoulder and fists
        const k = t / 0.35,
          hx = p.x + a.dirX * 18,
          hy = chestY + 4;
        st.draw(P + 'impact', hx, hy, { w: 30 + 50 * k, rot: st.clock * 5, a: 0.6 + 0.4 * k });
        if (!calm) st.draw(P + 'ring', hx, hy, { w: 150 - 100 * k, h: (150 - 100 * k) * 0.6, a: 0.3 + 0.5 * k });
        if (this.form === 1) st.draw('f1_core', hx, hy, { w: 20 + 30 * k, a: 0.8 });
        if (this.form === 2) st.draw('f2_core', hx, hy, { w: 20 + 34 * k, a: 0.9, add: false });
      } else if (this.charge && t < 0.95) {
        // the collapse footprint, committed at the charge: its true radius, filling to the real collapse time
        const R = S.ultCollapseR(this.charge.hit),
          u = clamp01((t - 0.35) / 0.6),
          cx = this.charge.x,
          cy = this.charge.y;
        st.draw(P + 'crack', cx, cy + GY, { w: R * 2.0, ground: true, a: 0.1 + 0.3 * u * u, depth: DEPTH.ground });
        st.ring(cx, cy + GY, R, E, 0.5 + 0.4 * u, 2.4);
        st.arc(cx, cy + GY, R, -Math.PI / 2, u, H, 0.9, 2.8);
        if (this.charge.hit) st.draw(P + 'impact', cx, cy + BODY - 40 + 40 * easeOut(u), { w: 40 + 50 * u, a: 0.5 + 0.4 * u }); // the mass folds downward into the collapse point
      }
    } else this.charge = null;
    st.end(dt);
  }
  clear() {
    this.st.clear();
    this.charge = null;
  }
  destroy() {
    this.st.destroy();
  }
}
