/** Target Pass E (art: public/art/fx/te-sora/): Sora's ability presentation for all three forms (Celestial Fighter, Azure Sovereign, Eventide Seraph) and
 *  the earned Azure Event Horizon. One owner per move: projectiles follow the sim's live bolts, orbs and fields (hx.bolts / hx.orbs / hx.sf), contacts come from
 *  the sim's hit lists and events, and every footprint, lane and pulse radius goes through ./soraShapes. Precision optics: clean facets, controlled light. */
import type Phaser from 'phaser';
import type { AbilityEvent, GameState, SoraField } from '../../../sim/GameState';
import { SORA } from '../../../content/heroKits';
import { SORA_Q, SORA_R, SORA_V } from '../../../content/soraCombat';
import { SERA_R } from '../../../content/soraSeraph';
import { ImpactDirector } from '../impactDirector';
import { DEPTH, ELL, TeStage, clamp01, easeOut, hash } from './stage';
import { soraShapes as S } from './soraShapes';
import type { TeCtx } from './renVfx';

const GY = 12,
  BODY = -10;
const EDGE = [0x5cc8ff, 0x4a86ff, 0xf2a8d8] as const,
  HOT = [0xd8f4ff, 0xb4e0ff, 0xfff0fa] as const,
  DEEP = [0x0c2a5a, 0x0a1c4a, 0x2a1a44] as const,
  RING = [0x8ad6ff, 0x7aa8ff, 0xf4a6dc] as const;
const ang = (dx: number, dy: number) => Math.atan2(dy, dx);
const BAND = ['b_lance', 'f1_beam', 'f2_lance'] as const,
  ORB = ['b_orb', 'f1_orb', 'f2_node'] as const,
  BURST = ['b_burst', 'f1_burst', 'f2_burst'] as const,
  LENS = ['b_lens', 'f1_lens', 'f2_lens'] as const,
  SHARD = ['b_shard', 'f1_shards', 'f2_feather'] as const;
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
  delay: number;
}

export class SoraVfx {
  readonly st: TeStage;
  private readonly director = new ImpactDirector();
  private lastT = -1;
  private wasAlive = true;
  private readonly boltSeen = new Map<number, { hits: number; x: number; y: number; vx: number; vy: number; kind: string; ttl: number }>();
  private beams: Beam[] = [];
  constructor(scene: Phaser.Scene, mine: boolean) {
    this.st = new TeStage(scene, 'sora', mine, 160);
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
      this.boltSeen.clear();
    }
    this.lastT = s.time;
    this.wasAlive = alive;
    st.begin(dt);
    this.director.tick(dt);
    if (s.hero !== 'sora') {
      st.clear();
      this.beams = [];
      st.end(dt);
      return;
    }
    for (const e of st.events(s)) this.onEvent(e, s, c);
    if (alive && !s.cinema) {
      this.bolts(s, c, dt);
      this.orbs(s, c);
      this.act(s, c);
      for (const f of s.hx.sf ?? []) this.field(f, c, dt);
      this.traces(s);
    } else this.boltSeen.clear();
    this.drawBeams(dt);
    st.end(dt);
  }

  /** timed bands (lances, beams): a band from (x, y) along rot, fading out over its life */
  private beam(n: string, x: number, y: number, rot: number, len: number, h: number, life: number, a = 1, delay = 0) {
    if (this.beams.length < 24) this.beams.push({ n, x, y, rot, len, h, t: 0, life, a, delay });
  }
  private drawBeams(dt: number) {
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const b = this.beams[i];
      if (b.delay > 0) {
        b.delay -= dt;
        continue;
      }
      b.t += dt;
      const u = b.t / b.life;
      if (u >= 1) {
        this.beams.splice(i, 1);
        continue;
      }
      const k = u < 0.15 ? u / 0.15 : 1 - ((u - 0.15) / 0.85) ** 1.6;
      this.st.band(b.n, b.x, b.y, b.rot, b.len, b.h * (1 - 0.35 * u), this.st.clock * 420, { a: b.a * k });
    }
  }

  // ------------------------------------------------------------------ projectiles: needles, volley bolts, blades, feathers (the sim's live bolts)
  private bolts(s: GameState, c: TeCtx, dt: number) {
    const st = this.st,
      live = new Set<number>(),
      red = c.reduced;
    for (const b of s.hx.bolts) {
      if (b.kind !== 'needle' && b.kind !== 'volley' && b.kind !== 'blade' && b.kind !== 'feather') continue;
      live.add(b.id);
      const al = ang(b.vx, b.vy),
        seen = this.boltSeen.get(b.id);
      if (b.kind === 'needle' || b.kind === 'volley') {
        // a tapered azure needle: clear tip, pearl centre, a narrow tail on the real velocity
        const w = b.kind === 'volley' ? 40 : 32;
        st.draw('b_needle', b.x, b.y, { w, rot: al, ox: 0.72, a: 0.95 });
        if (!red && !c.crowded)
          st.draw('b_needle', b.x - Math.cos(al) * w * 0.4, b.y - Math.sin(al) * w * 0.4, {
            w: w * 1.5,
            h: w * 0.18,
            rot: al,
            ox: 0.9,
            a: 0.3,
          });
      } else if (b.kind === 'blade') st.draw('f1_blade', b.x, b.y, { w: b.radius < 8 ? 40 : 50, rot: al, ox: 0.7, a: 0.97 });
      else {
        const lance = b.radius > 10;
        st.draw(
          lance ? 'f2_flance' : 'f2_feather',
          b.x,
          b.y,
          lance ? { w: 26, h: 96, rot: al - Math.PI / 2, oy: 0.3, a: 0.97 } : { w: 46, rot: al, ox: 0.72, a: 0.97 },
        );
      }
      if (seen && b.hits.length > seen.hits) this.contact(b.kind, b.x, b.y, al, b.radius > 10, red); // the sim's own hit on this bolt, never a guess
      this.boltSeen.set(b.id, { hits: b.hits.length, x: b.x, y: b.y, vx: b.vx, vy: b.vy, kind: b.kind, ttl: b.ttl });
    }
    for (const [id, q] of this.boltSeen)
      if (!live.has(id)) {
        if (q.ttl > dt * 2 && !red)
          st.fx(q.kind === 'feather' ? 'f2_node' : 'b_shard', q.x, q.y, { w: 12, w1: 4, life: 0.16, rot: ang(q.vx, q.vy), a: 0.5 });
        this.boltSeen.delete(id);
      } // ended early on a wall: a faint glint, no hit
  }
  private contact(kind: string, x: number, y: number, al: number, lance: boolean, red: boolean) {
    const st = this.st;
    if (kind === 'needle' || kind === 'volley') {
      st.fx('b_shard', x, y, { w: 26, w1: 40, life: 0.16, rot: al, a: 0.95 });
      if (!red) st.fx('b_lens', x, y, { w: 10, w1: 30, life: 0.12, a: 0.7 });
    } else if (kind === 'blade') {
      st.fx('f1_shards', x, y, { w: 34, w1: 52, life: 0.18, rot: al, a: 0.95 });
    } else {
      st.fx('f2_node', x, y, { w: lance ? 40 : 24, w1: lance ? 70 : 40, life: 0.2, rot: al, a: 1 });
      if (lance) {
        st.fx('f2_burst', x, y, { w: 40, w1: 80, life: 0.22, a: 0.8 });
        this.director.request('heavy', red);
        st.shake(0.0016, red);
      }
    }
  }

  // ------------------------------------------------------------------ Zero Horizon orbs (the sim's live orbs)
  private orbs(s: GameState, c: TeCtx) {
    const h = s.hx,
      st = this.st,
      p = s.player;
    if (h.orbPhase === 'none' || !h.orbs.length) return;
    const R = h.orbRadius,
      t = st.clock;
    if (h.orbPhase !== 'converge') {
      const k = h.orbPhase === 'summon' ? easeOut(h.orbT / SORA.r.summon) : 1;
      st.ring(p.x, p.y - 10, SORA.r.orbitRadius * (0.35 + 0.65 * k), EDGE[0], 0.18 + 0.2 * k, 1.1, true);
    }
    for (const o of h.orbs) {
      const conv = h.orbPhase === 'converge',
        u = conv ? easeOut(h.orbT / SORA.r.travel) : 0;
      if (conv) {
        // the locked point: true blast radius, closing as the orb arrives
        st.ring(o.tx, o.ty + GY, R, EDGE[0], 0.45 + 0.4 * u, 1.8);
        st.arc(o.tx, o.ty + GY, R, -Math.PI / 2, u, RING[0], 0.6, 2.2);
        st.draw('b_lens', o.tx, o.ty + GY, { w: R * 2 * (1.15 - 0.15 * u), ground: true, a: 0.12 + 0.25 * u, depth: DEPTH.ground });
        const al = ang(o.tx - o.fx, o.ty - o.fy);
        if (!c.reduced) st.draw('b_needle', o.x, o.y, { w: 70, h: 14, rot: al, ox: 0.92, a: 0.55 });
      }
      st.draw('b_orb', o.x, o.y, { w: 30 + 6 * Math.sin(t * 9 + o.id), rot: t * 3 + o.id, a: 0.95 });
    }
  }

  // ------------------------------------------------------------------ casts held by the hero: Volley wind-up, Lance charge and beam, the V charges
  private act(s: GameState, c: TeCtx) {
    const a = s.hx.act,
      st = this.st,
      p = s.player;
    if (!a) return;
    const t = st.clock,
      hand = c.hand ?? { x: c.feetX + a.dirX * 20, y: c.feetY - 40 - c.lift },
      al = ang(a.dirX, a.dirY);
    switch (a.act) {
      case 'azure_volley':
        if (a.t < SORA.q.windup) {
          // a fine gathering fan at the real spread, then the needles leave
          const k = a.t / SORA.q.windup,
            half = ((a.form === 1 ? SORA.q.formSpreadDeg : SORA.q.spreadDeg) * Math.PI) / 360;
          st.draw('b_lens', hand.x, hand.y, { w: 18 + 26 * k, rot: t * 4, a: 0.6 + 0.4 * k });
          for (const sd of [-1, 0, 1])
            st.draw('b_needle', hand.x + Math.cos(al + sd * half) * 20, hand.y + Math.sin(al + sd * half) * 20, {
              w: 24 + 20 * k,
              rot: al + sd * half,
              ox: 0.1,
              a: 0.25 + 0.4 * k,
            });
        }
        break;
      case 'celestial_lance': {
        const form = a.form === 1,
          bw = s.mods.beamWidth;
        if (!a.released) {
          // concentrated lens -> larger arranged energy; the lane is a PREVIEW (thin, no fill) until it fires
          let tier = 0;
          for (let i = 0; i < SORA.e.tiers.length; i++) if (a.charge >= SORA.e.tiers[i] - 1e-9) tier = i;
          tier = Math.min(2, tier + (form ? SORA.e.formTierBoost : 0));
          const hw = S.lanceHalfWidth(tier, bw, form),
            L = S.lanceReach(tier),
            k = clamp01(a.charge / SORA.e.maxCharge);
          st.lane(p.x + a.dirX * 20, p.y + GY + a.dirY * 20, p.x + a.dirX * L, p.y + GY + a.dirY * L, hw, RING[0], 0.4 + 0.15 * tier, 1.4);
          st.draw('b_lens', hand.x, hand.y, { w: 20 + 16 * tier + 8 * k, rot: t * (2 + tier), a: 0.8 });
          st.draw('b_orb', hand.x, hand.y, { w: 12 + 8 * tier + 6 * Math.sin(t * 18), a: 0.7 + 0.1 * tier });
          if (tier >= 1 && !c.reduced) st.draw('b_cap', hand.x, hand.y, { w: 26 + 14 * tier, rot: -t * 2, a: 0.35 + 0.15 * tier });
        } else {
          const tf = a.t - SORA.e.maxCharge,
            hw = S.lanceHalfWidth(a.tier, bw, form),
            fire = SORA.e.fire,
            live = tf < fire + 0.1,
            fade = tf < fire ? 1 : clamp01(1 - (tf - fire) / 0.1);
          if (live && a.len > 4) {
            // committed: dark body, cyan shoulders, pearl filament, aperture at the hand, a distinct end cap
            st.lane(
              a.sx,
              a.sy + GY,
              a.sx + a.dirX * a.len,
              a.sy + GY + a.dirY * a.len,
              hw,
              EDGE[0],
              0.55 * fade,
              1.6,
              0.08 * fade,
              DEEP[0],
            );
            st.band('b_lance', a.sx, a.sy + BODY, al, a.len, hw * 2 * 1.05, t * 520, { a: 0.85 * fade });
            st.band('b_lance', a.sx, a.sy + BODY, al, a.len, hw * 0.7, -t * 300, { a: 0.6 * fade });
            st.draw('b_cap', a.sx + a.dirX * a.len, a.sy + a.dirY * a.len + BODY, { w: hw * 2.6, rot: t * 3, a: 0.9 * fade });
            st.draw('b_lens', hand.x, hand.y, { w: hw * 2.2, rot: -t * 4, a: 0.9 * fade });
          }
        }
        break;
      }
      case 'astral_devastation':
        if (!a.released) {
          // a luminous sphere between the hands, suspended glass, tier geometry
          const tier = Math.min(3, a.tier ?? 0),
            u = clamp01(a.charge / SORA_V.stages[2]),
            w = 22 + 10 * tier + 10 * u,
            pulse = tier >= 3 ? 1 + 0.06 * Math.sin(t * 26) : 1;
          st.draw('f1_orb', hand.x, hand.y, { w: w * pulse, rot: t * (1.5 + tier), a: 0.85 + 0.15 * u });
          const n = c.reduced ? 2 : 3 + tier;
          for (let i = 0; i < n; i++) {
            const an = t * (1.6 + 0.3 * tier) + (i / n) * Math.PI * 2,
              r = w * (0.75 + 0.12 * tier);
            st.draw('f1_prism', hand.x + Math.cos(an) * r, hand.y + Math.sin(an) * r * 0.55, {
              w: 7 + 2 * tier,
              h: 16 + 4 * tier,
              rot: an * 0.5,
              a: 0.8,
            });
          }
          if (tier >= 2) st.draw('f1_lens', hand.x, hand.y, { w: w * 1.9, rot: -t * 2, a: 0.3 + 0.12 * tier });
          st.ring(c.feetX, c.feetY, 26 + 10 * tier, EDGE[1], 0.2 + 0.12 * tier, 1.3);
        }
        break;
      case 'astral_rebirth':
        if (!a.released) {
          // a small pearl star unfolds thin feather plates into a winged core; at full charge the layers interlock
          const tier = Math.min(3, a.tier ?? 0),
            u = clamp01(a.charge / SORA_V.stages[2]),
            w = 16 + 8 * tier + 8 * u;
          if (tier >= 1)
            for (const sd of [-1, 1])
              st.draw('f2_wing', hand.x + sd * w * 0.35, hand.y - 2, {
                w: w * (1.3 + 0.35 * tier),
                rot: sd * (0.15 + 0.08 * Math.sin(t * 6)),
                flip: sd < 0,
                a: 0.35 + 0.15 * tier,
              });
          st.draw('f2_node', hand.x, hand.y, { w: w * (tier >= 3 ? 1 + 0.06 * Math.sin(t * 24) : 1), rot: t * 1.2, a: 0.95 });
          if (tier >= 3) st.draw('f2_nova', hand.x, hand.y, { w: w * 2.6, rot: -t, a: 0.35 });
          st.ring(c.feetX, c.feetY, 24 + 10 * tier, EDGE[2], 0.22 + 0.12 * tier, 1.3);
        }
        break;
      default:
        break;
    }
  }

  // ------------------------------------------------------------------ committed fields (Form I and II): read straight from hx.sf, so they are the damage geometry
  private field(f: SoraField, c: TeCtx, dt: number) {
    const st = this.st,
      t = st.clock,
      red = c.reduced;
    switch (f.k) {
      case 'prison': {
        // footprint builds, panels rise in sequence, hold with tension, hairline fractures before the shatter
        const form = SORA_Q.form,
          hold1 = form + SORA_Q.hold,
          R = f.r,
          u = clamp01(f.t / form),
          late = clamp01((f.t - (hold1 - 0.3)) / 0.3);
        st.draw('f1_seal', f.x, f.y + GY, { w: R * 2.1, ground: true, a: 0.2 + 0.35 * u, depth: DEPTH.ground });
        st.ring(f.x, f.y + GY, R, EDGE[1], 0.5 + 0.35 * u, 2);
        if (f.t < form) st.arc(f.x, f.y + GY, R, -Math.PI / 2, u, RING[1], 0.6, 2.4);
        const n = red ? 8 : 12;
        for (let i = 0; i < n; i++) {
          const an = (i / n) * Math.PI * 2 + 0.13,
            rise = clamp01((f.t - (i / n) * form * 0.8) / 0.12),
            x = f.x + Math.cos(an) * R * 0.94,
            y = f.y + GY + Math.sin(an) * R * 0.94 * ELL,
            front = Math.sin(an) > 0;
          if (rise <= 0) continue;
          const hgt = (46 + 14 * hash(i)) * easeOut(rise),
            shiver = late > 0 ? (hash(i + Math.floor(t * 30)) - 0.5) * 3 * late : 0;
          st.draw('f1_prism', x + shiver, y, {
            w: 22 + 6 * hash(i + 3),
            h: hgt,
            oy: 0.95,
            a: (front ? 0.62 : 0.8) * (1 - 0.3 * late),
            depth: front ? DEPTH.over - 0.05 : DEPTH.under,
          });
          if (late > 0.3 && !red && hash(i * 7 + Math.floor(t * 12)) < 0.25)
            st.draw('f1_shards', x, y - hgt * 0.5, { w: 14, rot: hash(i) * 6, a: 0.6 * late });
        }
        break;
      }
      case 'spears': {
        // inlaid celestial seals on the marked points; each spear forms above its own mark and falls on its real landing time
        const n = f.tier,
          landed = f.d[0];
        for (let i = landed; i < n; i++) {
          const x = f.d[1 + i * 2],
            y = f.d[2 + i * 2],
            at = S.spearAt(i),
            u = clamp01(f.t / at),
            k = clamp01((f.t - (at - 0.32)) / 0.32);
          st.draw('f1_seal', x, y + GY, { w: f.r * 2.15, ground: true, a: 0.25 + 0.45 * u, depth: DEPTH.ground });
          st.ring(x, y + GY, f.r, EDGE[1], 0.45 + 0.4 * u, 1.8);
          if (k > 0) {
            const drop = 260 * (1 - easeOut(k) * 0.6 - 0.4 * k * k);
            st.draw('f1_spear', x, y + GY - drop, { w: 26, h: 150, oy: 0.97, a: 0.4 + 0.6 * k, depth: DEPTH.top });
          }
        }
        break;
      }
      case 'collapse': {
        // dark sapphire singularity: pull reach (textured, no damage) and the burst radius as two different marks
        const pull = SORA_R.pull,
          u = clamp01(f.t / pull),
          B = f.d[2];
        if (f.d[1] > 0) break;
        for (let i = 0; i < (red ? 1 : 2); i++) {
          const ph = (t * 0.9 + i / 2) % 1;
          st.draw('f1_sing', f.x, f.y + GY, {
            w: f.r * 2.1 * (1.1 - 0.45 * ph),
            ground: true,
            flip: i === 1,
            a: (0.16 + 0.18 * u) * Math.sin(Math.PI * ph),
            depth: DEPTH.ground,
          });
        }
        st.ring(f.x, f.y + GY, f.r, EDGE[1], 0.25, 1.2);
        st.ring(f.x, f.y + GY, B, RING[1], 0.35 + 0.45 * u, 2);
        st.arc(f.x, f.y + GY, B, -Math.PI / 2, u, RING[1], 0.6, 2.4);
        st.draw('f1_sing', f.x, f.y + BODY - 20, { w: 24 + 36 * u, rot: -t * 3, a: 0.55, add: false }); // the dense core: a dark centre keeps foes readable round it
        st.draw('f1_orb', f.x, f.y + BODY - 20, { w: (24 + 36 * u) * 1.2, rot: t * 2, a: 0.3 + 0.25 * u });
        if (!red && !c.crowded && dt > 0 && hash(Math.floor(t * 30)) < 0.7) {
          const an = hash(t * 11.3) * Math.PI * 2,
            r = f.r * (0.8 + 0.2 * hash(t * 5.1));
          st.fx('f1_shards', f.x + Math.cos(an) * r, f.y + GY - 10 + Math.sin(an) * r * ELL, {
            w: 12,
            w1: 5,
            life: 0.4,
            vx: (-Math.cos(an) * r) / 0.4,
            vy: (-Math.sin(an) * r * ELL) / 0.4,
            rot: an,
            a: 0.8,
          });
        }
        break;
      }
      case 'astral':
      case 'rebirth':
        if (f.d[4] === 0) {
          // the released body on its real path, with a tight comet tail
          const two = f.k === 'rebirth',
            al = ang(f.d[0], f.d[1]),
            w = f.r * 2.6;
          if (!red)
            for (let k = 1; k <= 4; k++)
              st.draw(
                two ? 'f2_feather' : 'f1_orb',
                f.x - Math.cos(al) * k * w * 0.35,
                f.y - Math.sin(al) * k * w * 0.35,
                two ? { w: w * (1 - k * 0.15), rot: al, ox: 0.7, a: 0.5 - k * 0.1 } : { w: w * (1 - k * 0.18), a: 0.45 - k * 0.09 },
              );
          st.draw(two ? 'f2_node' : 'f1_orb', f.x, f.y, { w, rot: t * 4, a: 1 });
          if (two && f.tier >= 1)
            for (const sd of [-1, 1])
              st.draw('f2_wing', f.x - Math.cos(al) * w * 0.2, f.y, {
                w: w * (0.8 + 0.2 * f.tier),
                rot: al + sd * 0.4 + Math.PI,
                flip: sd < 0,
                a: 0.5,
              });
        }
        break;
      case 'pierce': {
        // each lane's real endpoint is marked; a lance resolves on its own clock
        for (let i = f.d[0]; i < f.tier; i++) {
          const ex = f.d[1 + i * 2],
            ey = f.d[2 + i * 2],
            k = clamp01(f.t / S.pierceAt(i));
          st.lane(f.x, f.y + GY - 26, ex, ey + GY - 26, S.pierceHalfWidth, EDGE[2], 0.12 + 0.25 * k, 1);
          st.draw('f2_node', ex, ey, { w: 10 + 8 * k, rot: t * 2 + i, a: 0.5 + 0.4 * k });
        }
        break;
      }
      case 'nodes': {
        // a chain of luminous nodes on the marked path; feather-lances descend on their true times
        const n = f.tier;
        for (let i = 0; i < n; i++) {
          const x = f.d[2 + i * 2],
            y = f.d[3 + i * 2],
            struck = i < f.d[0];
          if (i > 0) {
            const px = f.d[i * 2],
              py = f.d[1 + i * 2];
            this.st.edgeHi.lineStyle(1.4, HOT[2], struck ? 0.25 : 0.55).lineBetween(px, py + GY, x, y + GY);
          }
          if (f.d[1] > 0) continue;
          st.draw('f2_node', x, y + GY, {
            w: f.r * 2.2,
            ground: true,
            a: struck ? 0.3 : 0.55 + 0.2 * Math.sin(t * 8 + i),
            depth: DEPTH.ground,
          });
          if (!struck) {
            const at = S.nodeAt(i),
              k = clamp01((f.t - (at - 0.3)) / 0.3);
            st.ring(x, y + GY, f.r, EDGE[2], 0.5 + 0.3 * clamp01(f.t / at), 1.6);
            if (k > 0)
              st.draw('f2_flance', x, y + GY - 240 * (1 - easeOut(k)) - 10, {
                w: 30,
                h: 130,
                oy: 0.95,
                a: 0.35 + 0.65 * k,
                depth: DEPTH.top,
              });
          }
        }
        break;
      }
      case 'judg': {
        // seven stars at their real points and times, lenses linking them, the hold, sweep and nova radii as three distinct marks
        const J = S.judg(1),
          n = SERA_R.stars,
          lit = f.d[0],
          linked = f.d[1] === 1,
          R = f.r;
        if (f.t < J.novaAt) {
          st.draw('f2_lens', f.x, f.y + GY, { w: R * 2.1, ground: true, a: linked ? 0.5 : 0.22, depth: DEPTH.ground });
          st.ring(f.x, f.y + GY, R, EDGE[2], 0.45, 1.6);
          st.ring(f.x, f.y + GY, J.sweep, RING[2], f.d[2] ? 0 : 0.3, 1.2);
          st.ring(f.x, f.y + GY, J.nova, EDGE[2], 0.22 + 0.4 * clamp01((f.t - J.sweepAt) / (J.novaAt - J.sweepAt)), 2);
          st.arc(f.x, f.y + GY, J.nova, -Math.PI / 2, clamp01(f.t / J.novaAt), RING[2], 0.6, 2.2);
        }
        for (let i = 0; i < lit; i++) {
          const x = f.d[4 + i * 2],
            y = f.d[5 + i * 2],
            tw = 1 + 0.15 * Math.sin(t * 9 + i);
          st.draw('f2_node', x, y + BODY - 20, { w: 34 * tw, a: 0.6 });
          this.star(x, y + BODY - 20, 11 * tw, RING[2], 0.95, 0.15 * Math.sin(t + i));
          if (i > 0)
            st.edgeHi.lineStyle(1.6, HOT[2], linked ? 0.8 : 0.45).lineBetween(f.d[2 + i * 2], f.d[3 + i * 2] + BODY - 20, x, y + BODY - 20);
        }
        if (linked && lit >= n)
          st.edgeHi
            .lineStyle(1.6, HOT[2], 0.8)
            .lineBetween(f.d[4 + (n - 1) * 2], f.d[5 + (n - 1) * 2] + BODY - 20, f.d[4], f.d[5] + BODY - 20);
        const s0 = J.sweepAt - 0.35,
          su = (f.t - s0) / 0.5; // a translucent phoenix current crosses the field, centred on the real sweep time
        if (su > 0 && su < 1 && !f.d[3])
          st.draw('f2_phoenix', f.x - J.sweep * 1.3 + su * J.sweep * 2.6, f.y + BODY - 40, {
            w: J.sweep * 1.5,
            a: 0.85 * Math.sin(Math.PI * su),
          });
        break;
      }
      default:
        break;
    }
  }

  /** a crisp four-point star (marks must stay legible over any foe colour) */
  private star(x: number, y: number, r: number, col: number, a: number, rot = 0) {
    const g = this.st.edgeHi,
      w = r * 0.3;
    g.fillStyle(col, a);
    for (let i = 0; i < 4; i++) {
      const an = rot + (i * Math.PI) / 2 - Math.PI / 2,
        cx = Math.cos(an),
        cy = Math.sin(an);
      g.fillTriangle(x + cx * r, y + cy * r, x - cy * w, y + cx * w, x + cy * w, y - cx * w);
    }
    g.fillStyle(0xffffff, a).fillCircle(x, y, Math.max(1.2, r * 0.18));
  }
  /** Star Traces: a small faceted star on each traced foe, dimming as it expires (a mark, not a stack) */
  private traces(s: GameState) {
    const list = s.hx.traces;
    if (!list?.length) return;
    const st = this.st;
    for (const tr of list) {
      const e = s.enemies.find(x => x.id === tr.id && x.hp > 0);
      if (!e) continue;
      const left = clamp01((tr.t - s.time) / 1.0);
      this.star(
        e.x + e.radius * 0.9,
        e.y - e.radius - 40,
        10 + 1.2 * Math.sin(st.clock * 7 + e.id),
        RING[2],
        0.95 * left,
        0.2 * Math.sin(st.clock * 2 + e.id),
      );
    }
  }

  // ------------------------------------------------------------------ events: releases, contacts and resolutions
  private onEvent(e: AbilityEvent, s: GameState, c: TeCtx) {
    const st = this.st,
      red = c.reduced,
      n = e.n ?? 0,
      p = s.player,
      a = s.hx.act,
      hits = (n >> 8) & 63,
      tx = e.tx ?? e.x,
      ty = e.ty ?? e.y;
    const hand = c.hand ?? { x: c.feetX, y: c.feetY - 40 - c.lift };
    switch (e.kind) {
      // ---- base
      case 'needle_fire':
        st.fx('b_lens', hand.x, hand.y, { w: 10, w1: 26, life: 0.1, a: 0.8 });
        break;
      case 'volley_fire': {
        const al = a ? ang(a.dirX, a.dirY) : 0;
        st.fx('b_burst', hand.x, hand.y, { w: 20, w1: 60, life: 0.16, a: 0.7 });
        if (!red)
          st.fx('b_lens', hand.x + Math.cos(al) * 16, hand.y + Math.sin(al) * 16, { w: 30, w1: 70, life: 0.14, rot: al, sy: 0.5, a: 0.6 });
        break;
      }
      case 'lance_tier':
        st.fx('b_lens', hand.x, hand.y, { w: 30, w1: 70 + 20 * n, life: 0.2, a: 0.8 });
        break;
      case 'lance_fire':
        if (a?.act === 'celestial_lance') {
          st.fx('b_burst', a.sx, a.sy + BODY, { w: 40, w1: 90 + 20 * n, life: 0.2, a: 0.9 });
          st.shake(0.0012 + 0.0008 * n, red);
        }
        break;
      case 'lance_pulse':
        if (hits > 0 && a?.act === 'celestial_lance') {
          // contact marks on every foe actually inside the lane
          const hw = S.lanceHalfWidth(a.tier, s.mods.beamWidth, a.form === 1);
          let k = 0;
          for (const f of s.enemies) {
            if (k >= (c.crowded ? 4 : 8) || f.hp <= 0) continue;
            const ex = f.x - a.sx,
              ey = f.y - a.sy,
              al2 = ex * a.dirX + ey * a.dirY;
            if (al2 < -f.radius || al2 > a.len + f.radius || Math.abs(-ex * a.dirY + ey * a.dirX) > hw + f.radius) continue;
            st.fx('b_shard', f.x, f.y + BODY, { w: 22, w1: 40, life: 0.16, rot: ang(a.dirX, a.dirY) + hash(f.id) - 0.5, a: 0.9 });
            k++;
          }
        }
        break;
      case 'horizon_summon':
        st.fx('b_lens', p.x, p.y - 10, { w: 40, w1: 150, life: 0.3, sy: ELL, a: 0.6 });
        break;
      case 'horizon_burst': {
        // each published detonation at its own radius (staggered vs simultaneous as the sim resolved them)
        let k = 0;
        for (const r of s.hx.rings) {
          if (r.kind !== 'horizon' || r.t > 0.02 || k >= 10) continue;
          k++;
          st.fx('b_burst', r.x, r.y + BODY, { w: r.r * 0.6, w1: r.r * 1.7, life: 0.3, rot: hash(r.id) * 6, a: 1 });
          st.fx('b_lens', r.x, r.y + GY, { w: r.r * 1.2, w1: r.r * 2.05, life: 0.3, ground: true, a: 0.7 });
          if (!red)
            for (let i = 0; i < 4; i++) {
              const an = hash(r.id + i) * Math.PI * 2;
              st.fx('b_shard', r.x, r.y + BODY, {
                w: 18,
                w1: 8,
                life: 0.35,
                vx: Math.cos(an) * 180,
                vy: Math.sin(an) * 110,
                rot: an,
                a: 0.9,
              });
            }
        }
        if (hits > 0) {
          this.director.request('heavy', red);
          st.shake(0.003, red);
        }
        break;
      }
      // ---- Form I
      case 'sora_auto':
        st.fx('f1_lens', e.x, e.y, { w: 12, w1: 34, life: 0.12, a: 0.7 });
        break;
      case 'sora_q_cast':
        st.fx('f1_lens', hand.x, hand.y, { w: 20, w1: 60, life: 0.2, a: 0.8 });
        break;
      case 'sora_q_tick':
        if (!red)
          st.fx('f1_seal', e.x, e.y + GY, {
            w: S.prisonR(p.qRadius) * 1.9,
            w1: S.prisonR(p.qRadius) * 2.05,
            life: 0.18,
            ground: true,
            a: 0.4,
          });
        break;
      case 'sora_q_shatter': {
        // the panels break into shaped fragments that fly to the real shatter reach
        const R = S.prisonShatterR(S.prisonR(p.qRadius)),
          m = red ? 8 : c.crowded ? 12 : 18;
        for (let i = 0; i < m; i++) {
          const an = (i / m) * Math.PI * 2 + hash(i + e.id) * 0.4,
            sp = R * (1.4 + hash(i * 3 + e.id));
          st.fx(i % 3 ? 'f1_shards' : 'f1_prism', e.x + Math.cos(an) * R * 0.8, e.y + GY - 30 + Math.sin(an) * R * 0.8 * ELL, {
            w: 26,
            w1: 10,
            life: 0.45,
            vx: Math.cos(an) * sp,
            vy: Math.sin(an) * sp * ELL - 60,
            ay: 220,
            rot: an,
            spin: 6 * (hash(i) - 0.5),
            a: 0.95,
          });
        }
        st.fx('f1_burst', e.x, e.y + GY, { w: R * 0.8, w1: R * 2.1, life: 0.35, ground: true, a: 0.9 });
        st.fx('f1_lens', e.x, e.y + BODY - 20, { w: 60, w1: 160, life: 0.25, a: 0.7 });
        if (hits > 0) {
          this.director.request('heavy', red);
          st.shake(0.0028, red);
        }
        break;
      }
      case 'sora_e_land': {
        // a local crystal splinter and a luminous crown, only as big as the real landing
        const r = S.spearR(s.mods.beamWidth);
        st.fx('f1_burst', e.x, e.y + GY, { w: r * 0.8, w1: r * 2.1, life: 0.28, ground: true, a: 0.95 });
        st.fx('f1_shards', e.x, e.y + BODY, { w: r * 0.8, w1: r * 1.5, life: 0.25, rot: hash(e.id) * 6, a: hits > 0 ? 1 : 0.6 });
        st.fx('f1_spear', e.x, e.y + GY, {
          w: 26,
          w1: 22,
          life: 0.3,
          oy: 0.97,
          sy: 150 / 26 / (st.height('f1_spear') / st.width('f1_spear')),
          a: 0.9,
        });
        if (hits > 0) {
          this.director.request('heavy', red);
          st.shake(0.0018, red);
        }
        break;
      }
      case 'sora_r_burst': {
        // the burst and its echo, each at its own real radius
        const echo = (n & 2) !== 0,
          f = s.hx.sf?.find(q => q.k === 'collapse' && Math.abs(q.x - e.x) < 1 && Math.abs(q.y - e.y) < 1),
          B = f ? (echo ? f.d[2] * 0.85 : f.d[2]) : S.collapse(s.mods.sphereRadius, false).burst * (echo ? 0.85 : 1);
        st.fx('f1_burst', e.x, e.y + BODY - 20, { w: B * 0.6, w1: B * 1.7, life: 0.4, a: echo ? 0.7 : 1 });
        st.fx('f1_lens', e.x, e.y + GY, { w: B * 0.9, w1: B * 2.05, life: 0.4, ground: true, a: 0.85 });
        if (!red)
          for (let i = 0; i < (echo ? 6 : 12); i++) {
            const an = (i / 12) * Math.PI * 2 + hash(i + e.id);
            st.fx('f1_shards', e.x, e.y + BODY - 20, {
              w: 24,
              w1: 10,
              life: 0.5,
              vx: Math.cos(an) * B * 1.6,
              vy: Math.sin(an) * B * ELL * 1.6,
              rot: an,
              a: 0.95,
            });
          }
        if (hits > 0) {
          this.director.request(echo ? 'heavy' : 'finisher', red);
          st.shake(echo ? 0.0025 : 0.0045, red);
        }
        break;
      }
      case 'sora_v_tier':
      case 'sera_v_tier':
        st.fx(e.kind === 'sora_v_tier' ? 'f1_lens' : 'f2_lens', hand.x, hand.y, { w: 30, w1: 70 + 22 * (n & 3), life: 0.24, a: 0.85 });
        break;
      case 'sora_v_release':
      case 'sera_v_release':
        st.fx(e.kind === 'sora_v_release' ? 'f1_burst' : 'f2_burst', e.x, e.y, { w: 30, w1: 90, life: 0.18, a: 0.8 });
        break;
      case 'sora_v_hit':
      case 'sera_v_hit':
        st.fx(e.kind === 'sora_v_hit' ? 'f1_lens' : 'f2_lens', e.x, e.y, { w: 40, w1: 120 + 30 * (n & 3), life: 0.2, a: 1 });
        break;
      case 'sora_v_pulse':
      case 'sera_v_pulse': {
        // the tier's real shock layers; the seraph's top tier unfolds the phoenix on its own pulse
        const two = e.kind === 'sera_v_pulse',
          i = n & 31,
          tier = (n >> 5) & 7,
          R = two ? S.rebirthPulseR(tier, i) : S.devPulseR(tier, i),
          P = two ? 'f2_' : 'f1_';
        st.fx(P + 'burst', e.x, e.y + GY, { w: R * 0.6, w1: R * 2.05, life: 0.38, ground: true, a: i === 0 ? 1 : 0.8 });
        if (i === 0) st.fx(two ? 'f2_node' : 'f1_orb', e.x, e.y, { w: R * 0.5, w1: R * 1.1, life: 0.3, a: 1 });
        if (two && i === 2) {
          st.fx('f2_phoenix', e.x, e.y - 30, { w: R * 1.2, w1: R * 2.1, life: 0.6, a: 0.95 });
          st.fx('f2_nova', e.x, e.y + GY, { w: R, w1: R * 2.05, life: 0.5, ground: true, a: 0.8 });
        }
        if (two && i === 3 && !red)
          for (let k = 0; k < 6; k++) {
            const an = (k / 6) * Math.PI * 2;
            st.fx('f2_feather', e.x, e.y - 20, {
              w: 30,
              w1: 18,
              life: 0.8,
              vx: Math.cos(an) * 120,
              vy: -40 + Math.sin(an) * 60,
              ay: 90,
              rot: an,
              a: 0.9,
            });
          }
        if (!two && i === 2) st.fx('f1_lens', e.x, e.y + GY, { w: R, w1: R * 2.05, life: 0.4, ground: true, a: 0.6 });
        if (hits > 0 && i === 0) {
          this.director.request(tier >= 3 ? 'finisher' : 'heavy', red);
          st.shake(0.0025 + 0.001 * tier, red);
        }
        break;
      }
      case 'sora_v_fizzle':
      case 'sora_v_block':
      case 'sera_v_miss':
      case 'sera_v_block': {
        // a compact glass-dust wisp: never a nova, never a bird
        const two = e.kind.startsWith('sera');
        st.fx(two ? 'f2_feather' : 'f1_shards', e.x, e.y, { w: 24, w1: 40, life: 0.3, rot: hash(e.id) * 6, a: 0.5 });
        break;
      }
      // ---- Form II
      case 'sera_auto':
        st.fx('f2_lens', e.x, e.y, { w: 12, w1: 34, life: 0.12, a: 0.7 });
        break;
      case 'sera_trace':
        st.fx('f2_node', e.x, e.y - 30, { w: 10, w1: 26, life: 0.25, a: 0.9 });
        break;
      case 'sera_burst': {
        // a trace genuinely consumed: its star converges into a precise burst
        st.fx('f2_node', e.x, e.y - 30, { w: 30, w1: 8, life: 0.2, vy: 120, a: 1 });
        st.fx('f2_burst', e.x, e.y + BODY, { w: 30, w1: (n & 3) === 2 ? 110 : 90, life: 0.26, delay: 0.08, a: 1 });
        this.director.request('heavy', red);
        st.shake(0.0018, red);
        break;
      }
      case 'sera_q_cast':
        st.fx('f2_lens', e.x, e.y, { w: 20, w1: 60, life: 0.18, a: 0.8 });
        break;
      case 'sera_q_lance': {
        // one high-contrast lance per lane, on the committed lane to its wall-clipped end; a hit only where the sim reported one
        const L = Math.hypot(tx - e.x, ty - e.y),
          al = ang(tx - e.x, ty - e.y),
          h = (n >> 4) & 31;
        this.beam('f2_lance', e.x, e.y, al, L, S.pierceHalfWidth * 2, 0.22, 0.62);
        st.fx('f2_node', tx, ty, { w: 18, w1: h > 0 ? 50 : 26, life: 0.2, a: h > 0 ? 1 : 0.5 });
        if (h > 0 && (n & 15) === 2) {
          this.director.request('heavy', red);
          st.shake(0.0018, red);
        }
        break;
      }
      case 'sera_e_strike': {
        const r = S.nodeR(s.mods.beamWidth);
        st.fx('f2_burst', e.x, e.y + GY, { w: r * 0.8, w1: r * 2.05, life: 0.3, ground: true, a: 1 });
        st.fx('f2_node', e.x, e.y + BODY, { w: 30, w1: 80, life: 0.22, a: hits > 0 ? 1 : 0.6 });
        if (!red)
          for (let k = 0; k < 4; k++) {
            const an = -Math.PI / 2 + (k - 1.5) * 0.6;
            st.fx('f2_feather', e.x, e.y + BODY, {
              w: 24,
              w1: 10,
              life: 0.4,
              vx: Math.cos(an) * 140,
              vy: Math.sin(an) * 100,
              ay: 200,
              rot: an,
              a: 0.85,
            });
          }
        if (hits > 0) {
          this.director.request('heavy', red);
          st.shake(0.0022, red);
        }
        break;
      }
      case 'sera_e_conv': {
        // the node light folds inward and closes on the true centre and radius
        const r = n & 4095,
          got = (n >> 12) & 15,
          f = s.hx.sf?.find(q => q.k === 'nodes');
        if (f)
          for (let i = 0; i < f.tier; i++) {
            const x = f.d[2 + i * 2],
              y = f.d[3 + i * 2];
            st.fx('f2_node', x, y + BODY, { w: 30, w1: 12, life: 0.2, vx: (e.x - x) / 0.2, vy: (e.y - y) / 0.2, a: 1 });
          }
        st.fx('f2_nova', e.x, e.y + GY, { w: r * 0.6, w1: r * 2.05, life: 0.45, delay: 0.15, ground: true, a: 0.9 });
        st.fx('f2_burst', e.x, e.y + BODY, { w: 40, w1: r * 1.2, life: 0.3, delay: 0.15, a: 0.9 });
        if (got > 0) {
          this.director.request('finisher', red);
          st.shake(0.004, red);
        }
        break;
      }
      case 'sera_r_node':
        st.fx('f2_node', e.x, e.y + BODY - 20, { w: 60, w1: 34, life: 0.3, a: 0.9 });
        break;
      case 'sera_r_link':
        st.fx('f2_lens', e.x, e.y + GY, {
          w: S.judg(1).hold * 1.4,
          w1: s.hx.sf?.find(q => q.k === 'judg')?.r ?? 150 * 2.1,
          life: 0.35,
          ground: true,
          a: 0.7,
        });
        break;
      case 'sera_r_sweep': {
        const R = S.judg(1).sweep;
        st.fx('f2_wing', e.x, e.y + BODY - 20, { w: R * 1.2, w1: R * 2, life: 0.35, a: 0.8 });
        st.fx('f2_burst', e.x, e.y + GY, { w: R, w1: R * 2.05, life: 0.35, ground: true, a: 0.85 });
        if (hits > 0) {
          this.director.request('heavy', red);
          st.shake(0.003, red);
        }
        break;
      }
      case 'sera_r_nova': {
        // the timed prismatic nova: dark centre, opal rim, descending feathers
        const R = S.judg(1).nova,
          got = (n >> 4) & 15;
        st.fx('f2_nova', e.x, e.y + GY, { w: R * 0.5, w1: R * 2.05, life: 0.6, ground: true, a: 1 });
        st.fx('f2_burst', e.x, e.y + BODY - 20, { w: R * 0.5, w1: R * 1.5, life: 0.45, a: 1 });
        if (!red)
          for (let k = 0; k < (c.crowded ? 5 : 9); k++) {
            const an = hash(k + e.id) * Math.PI * 2,
              r = R * 0.8 * hash(k * 3 + e.id);
            st.fx('f2_feather', e.x + Math.cos(an) * r, e.y - 120 + Math.sin(an) * r * ELL, {
              w: 26,
              w1: 16,
              life: 1.0,
              vy: 90,
              vx: Math.cos(an) * 20,
              rot: 1.2 + hash(k),
              spin: 1.5,
              a: 0.9,
            });
          }
        if (hits > 0 || got > 0) {
          this.director.request('finisher', red);
          st.shake(0.0055, red);
        }
        break;
      }
      default:
        break;
    }
  }
  clear() {
    this.st.clear();
    this.beams = [];
    this.boltSeen.clear();
  }
  destroy() {
    this.st.destroy();
  }
}

// ------------------------------------------------------------------ Azure Event Horizon (all three forms)
export class SoraUlt {
  readonly st: TeStage;
  private form = 0;
  private beams: { x: number; y: number; rot: number; t: number }[] = [];
  constructor(scene: Phaser.Scene, mine: boolean) {
    this.st = new TeStage(scene, 'sora', mine, 60);
  }
  takeShake() {
    return this.st.takeShake();
  }
  onEvent(kind: string, ev: { x: number; y: number; n?: number; x2?: number; y2?: number }, s: GameState, chestY: number, calm: boolean) {
    const st = this.st,
      p = s.player,
      a = s.b22.ult.act,
      f = this.form;
    switch (kind) {
      case 'ult_start':
        this.form = Math.min(2, p.form);
        st.fx(LENS[this.form], p.x, p.y + GY, { w: 60, w1: 180, life: 0.4, ground: true, a: 0.7 });
        break;
      case 'ult_lock':
        if (a) st.fx(LENS[f], p.x + a.dirX * 26, chestY + a.dirY * 26, { w: 90, w1: 50, life: 0.3, a: 1 });
        break; // the star-lens closes as the aim locks
      case 'ult_beam': {
        if ((ev.n ?? 0) <= 1 || ev.x2 === undefined) break; // the sim's line event carries the true geometry; the paired release (n = 1) adds nothing
        const rot = ang(ev.x2 - ev.x, (ev.y2 ?? ev.y) - ev.y);
        this.beams.push({ x: ev.x, y: ev.y, rot, t: 0 });
        st.fx(BURST[f], p.x + Math.cos(rot) * 26, chestY + Math.sin(rot) * 26, { w: 60, w1: 170, life: 0.35, a: 1 });
        const hw = S.ultBeam.halfWidth;
        let k = 0; // localized glints on every foe actually inside the beam
        for (const e of s.enemies) {
          if (k >= 10 || e.hp <= 0) continue;
          const ex = e.x - ev.x,
            ey = e.y - ev.y,
            along = ex * Math.cos(rot) + ey * Math.sin(rot),
            across = Math.abs(-ex * Math.sin(rot) + ey * Math.cos(rot));
          if (along < -e.radius || along > S.ultBeam.length + e.radius || across > hw + e.radius) continue;
          st.fx(SHARD[f], e.x, e.y + BODY, { w: 30, w1: 60, life: 0.3, delay: along / 4000, rot: rot + hash(e.id) - 0.5, a: 1 });
          k++;
        }
        st.shake(0.006, calm);
        break;
      }
      default:
        break;
    }
  }
  update(s: GameState, dt: number, chestY: number, _calm: boolean) {
    const st = this.st,
      a = s.b22.ult.act,
      p = s.player,
      f = this.form,
      t = st.clock;
    st.begin(dt);
    const B = S.ultBeam,
      E = EDGE[f],
      H = HOT[f];
    if (a && a.t < B.fireAt) {
      const ax = p.x + a.dirX * 26,
        ay = chestY + a.dirY * 26,
        lock = a.t >= B.lockAt,
        u = clamp01(a.t / B.lockAt);
      for (let i = 0; i < 5; i++) {
        // luminous orbs arc into the aperture: wide orbit while the aim tracks, drawn in after the lock
        const an = t * 3 + (i / 5) * Math.PI * 2,
          r = lock ? 60 * (1 - clamp01((a.t - B.lockAt) / (B.fireAt - B.lockAt))) + 6 : 70 - 10 * u;
        st.draw(ORB[f], ax + Math.cos(an) * r, ay + Math.sin(an) * r * 0.6, { w: 20 + 6 * u, rot: an, a: 0.9 });
      }
      st.draw(LENS[f], ax, ay, { w: 40 + 40 * u, rot: -t * 2, a: 0.5 + 0.4 * u });
      if (!lock)
        st.lane(
          p.x,
          p.y + GY,
          p.x + a.dirX * B.length,
          p.y + GY + a.dirY * B.length,
          B.halfWidth,
          RING[f],
          0.35 + 0.12 * Math.sin(t * 10),
          1.3,
        ); // a preview while the aim still tracks
      else {
        const k = clamp01((a.t - B.lockAt) / (B.fireAt - B.lockAt));
        st.lane(
          p.x,
          p.y + GY,
          p.x + a.dirX * B.length,
          p.y + GY + a.dirY * B.length,
          B.halfWidth,
          E,
          0.6 + 0.3 * k,
          2,
          0.06 + 0.1 * k,
          DEEP[f],
        );
        st.lane(p.x, p.y + GY, p.x + a.dirX * B.length * k, p.y + GY + a.dirY * B.length * k, B.halfWidth * 0.2, H, 0.8, 1.4);
      }
    }
    for (let i = this.beams.length - 1; i >= 0; i--) {
      // a thick coherent beam on the true line (length 820, half-width 48), then it folds back into the aperture
      const b = this.beams[i];
      b.t += dt;
      const life = 0.55,
        u = b.t / life;
      if (u >= 1) {
        this.beams.splice(i, 1);
        continue;
      }
      const fade = u < 0.1 ? u / 0.1 : 1 - ((u - 0.1) / 0.9) ** 1.4,
        L = B.length * (u < 0.7 ? 1 : 1 - (u - 0.7) / 0.3),
        y0 = chestY + 10,
        x0 = p.x;
      st.lane(
        b.x,
        b.y + GY,
        b.x + Math.cos(b.rot) * B.length,
        b.y + GY + Math.sin(b.rot) * B.length,
        B.halfWidth,
        E,
        0.7 * fade,
        2,
        0.12 * fade,
        DEEP[f],
      );
      st.band(BAND[f], x0, y0, b.rot, L, B.halfWidth * 2.5, t * 640, { a: 0.95 * fade });
      st.band(BAND[f], x0, y0, b.rot, L, B.halfWidth * 1.1, -t * 420, { a: 0.75 * fade });
      st.draw(LENS[f], x0 + Math.cos(b.rot) * 20, y0 + Math.sin(b.rot) * 20, { w: 110 * (1 - 0.4 * u), rot: t * 3, a: fade });
      st.draw(BURST[f], x0 + Math.cos(b.rot) * L, y0 + Math.sin(b.rot) * L, { w: 90, rot: -t * 4, a: 0.8 * fade });
    }
    st.end(dt);
  }
  clear() {
    this.st.clear();
    this.beams = [];
  }
  destroy() {
    this.st.destroy();
  }
}
