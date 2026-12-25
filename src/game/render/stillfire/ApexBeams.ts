import { ST } from './shared';
import { clamp01, smooth } from '../../../core/Math';
import type { Cast, GameState } from '../../../sim/GameState';
import { KX } from '../kai/kaiTex';
import { riftLane } from '../kai/projection';
import { drawLane, drawNode } from '../kai/projView';
import { bolt, filaments, hash } from '../kai/kaiDraw';
import type { ApexFx, Beam, ApexCtx } from '../stillfireFx';

/** The charge and the beam of the third form. */
export class ApexBeams {
  constructor(private readonly apex: ApexFx) {}

  /** The Stillfire body: a darker translucent void veil behind Kai (negative space) and a thin front corona of short rising strands and points that ignite and go out. No pale cloud, no floor reticle. */
  riftCharge(s: GameState, cast: Cast, c: ApexCtx, k: number, offY: number, reduced: boolean) {
    const l = riftLane(s, cast),
      o = c.hand?.m ?? { x: l.ox, y: l.oy + offY },
      ch = clamp01(cast.t / 1.5),
      tier = l.tier,
      ang = Math.atan2(cast.dirY, cast.dirX),
      ready = tier >= 2;
    if (tier > this.apex.tierSeen) {
      this.apex.tierSeen = tier;
      this.apex.snap = 1;
    }
    drawLane(this.apex.floor, l, { style: ST, clock: this.apex.clock, reduced, charge: ch, ready, depth: 3.45, alpha: 0.85 });
    drawNode(this.apex.front, o.x, o.y, {
      style: ST,
      clock: this.apex.clock,
      reduced,
      charge: ch,
      ready,
      tier,
      tiers: 2,
      depth: cast.face === 'north' ? 9.5 : 11.1,
      nodeScale: 0.55,
    });
    filaments(this.apex.front, o.x, o.y, 46 * k, reduced ? 2 : 5, this.apex.clock, ST.mid, 0.8, 11.05, 2.0);
    const slit = (10 + 8 * ch + 3 * tier) * k;
    this.apex.front.size(KX.seam, o.x, o.y, slit, 5, { rot: ang + Math.PI / 2, tint: ST.shadow, a: 0.95, blend: 'normal', depth: 11.12 });
    this.apex.front.size(KX.seam, o.x, o.y, slit * 0.8, 1.6, { rot: ang + Math.PI / 2, tint: ST.core, a: 1, depth: 11.13 });
    const R = (13 - 2 * tier) * k;
    for (let i = 0; i < 2; i++) {
      const a = this.apex.clock * (6 + 2 * tier) + i * Math.PI;
      this.apex.front.size(KX.crescent, o.x + Math.cos(a) * R, o.y + Math.sin(a) * R * 0.8, 16 * k, 7 * k, {
        rot: a + Math.PI / 2,
        tint: ST.hot,
        a: 0.9,
        depth: 11.12,
      });
    }
    if (this.apex.snap > 0) {
      const r = (10 + 26 * this.apex.snap) * k;
      this.apex.front.size(KX.rimS, o.x, o.y, r * 2, r * 2, { tint: ST.core, a: 0.8 * this.apex.snap, depth: 11.14 });
    }
  }
  /** A rift beam (Target C3): a full-bodied incision exactly the sim's half width along the real ray. A dark shell holds the volume, a lavender-steel body with lit
   *  shoulders fills ~70-90% of the width, two rolling plasma filaments with a dark split run in a ~50% core, edge lines and flow bands roll at their own rates.
   *  Ignition opens a dark seam into the body; the end point gets a pressure cap; on close the body collapses to a thin incision from the tail. Nothing bright lies
   *  outside the true width; the only exterior light is a faint non-damaging floor glow. Returns false once it has faded. */
  drawBeam(b: Beam, c: ApexCtx, dt: number, offY: number, reduced: boolean) {
    b.age += dt;
    const tail = 0.18;
    if (b.age > b.close + tail) return false;
    const open = smooth(b.age / 0.08),
      closing = b.age > b.close,
      shut = closing ? 1 - (b.age - b.close) / tail : 1,
      env = Math.min(open, shut),
      ang = Math.atan2(b.dy, b.dx),
      front = 10.6;
    const cur = c.state.cast,
      live = cur?.kind === 'rift' && cur.id === b.cast && b === this.apex.beams[this.apex.beams.length - 1];
    const h = live && c.hand ? c.hand.m : { x: b.ox, y: b.oy + offY },
      ex = b.ox + b.dx * b.len,
      ey = b.oy + offY + b.dy * b.len,
      len = Math.max(6, (ex - h.x) * b.dx + (ey - h.y) * b.dy);
    const hw = b.hw * (0.55 + 0.45 * open) * (closing ? 0.18 + 0.82 * smooth(shut) : 1),
      w = hw * 2;
    const cut = closing ? (1 - shut) * 0.9 * len : 0,
      sx = h.x + b.dx * cut,
      sy = h.y + b.dy * cut,
      L = len - cut,
      nx = -b.dy,
      ny = b.dx,
      ck = this.apex.clock;
    const ignite = clamp01(1 - b.age / 0.09); // the first instants: the dark seam is wider than the light, then the light takes the body
    // exterior: faint floor light only (never a hard edge, never on the hit width's outside as a bright line)
    this.apex.floor.size(KX.glow, h.x + (b.dx * len) / 2, h.y + (b.dy * len) / 2 + 26, len * 1.05, hw * 3, {
      rot: ang,
      tint: ST.deep,
      a: 0.3 * env,
    });
    // volume
    this.apex.front.tile(KX.riftShell, sx, sy, L, w, 0, { rot: ang, tint: ST.shadow, a: 0.9 * env, blend: 'normal', depth: front });
    this.apex.front.tile(KX.riftBody, sx, sy, L, w * (1 - 0.35 * ignite), -ck * 420, {
      rot: ang,
      tint: ST.mid,
      a: 0.95 * env * (1 - 0.5 * ignite),
      depth: front + 0.005,
    });
    if (!reduced) {
      this.apex.front.tile(KX.flow, sx, sy, L, w * 0.86, -ck * 1300, { rot: ang, tint: ST.hot, a: 0.38 * env, depth: front + 0.006 });
      this.apex.front.tile(KX.flow, sx, sy, L, w * 0.56, -ck * 760, {
        rot: ang + 0.0001,
        tint: ST.core,
        a: 0.22 * env,
        depth: front + 0.007,
      });
    }
    const cw = w * (0.5 + 0.06 * Math.sin(ck * 9 + b.id));
    this.apex.front.tile(KX.riftCore, sx, sy, L, cw, -ck * 980, { rot: ang, tint: ST.core, a: env, depth: front + 0.008 });
    this.apex.front.tile(KX.riftSplit, sx, sy, L, cw, -ck * 980, {
      rot: ang,
      tint: ST.deep,
      a: 0.85 * env,
      blend: 'normal',
      depth: front + 0.0085,
    });
    // shoulders: two fine lit lines just inside the true edge, rolling forward
    for (const sg of [1, -1]) {
      const o = sg * (hw - Math.max(1.5, hw * 0.12));
      this.apex.front.tile(KX.edge, sx + nx * o, sy + ny * o, L, Math.max(4, hw * 0.3), -ck * (sg > 0 ? 520 : 610), {
        rot: ang,
        tint: ST.hot,
        a: 0.75 * env,
        depth: front + 0.009,
      });
    }
    // ignition seam: ink-violet slit that the light opens around
    if (ignite > 0.02 || b.age < 0.2) {
      const seamA = clamp01(1 - b.age / 0.2) * env;
      this.apex.front.tile(KX.film, sx, sy, L, Math.max(2, hw * (0.18 + 0.5 * ignite)), 0, {
        rot: ang,
        tint: ST.shadow,
        a: 0.9 * seamA,
        blend: 'normal',
        depth: front + 0.0095,
      });
    }
    // crawling arcs stay inside the width
    if (!reduced) {
      const n = 2 + Math.min(3, b.hop);
      for (let i = 0; i < n; i++) {
        const q = Math.floor(ck * 22) + i * 977 + b.id,
          u0 = hash(q) * 0.7,
          u1 = Math.min(1, u0 + 0.18 + hash(q + 3) * 0.25),
          off = (hash(q + 7) - 0.5) * hw * 0.9;
        bolt(
          this.apex.front,
          sx + b.dx * L * u0 + nx * off,
          sy + b.dy * L * u0 + ny * off,
          sx + b.dx * L * u1 + nx * off * 0.4,
          sy + b.dy * L * u1 + ny * off * 0.4,
          q,
          5,
          hw * 0.25,
          1.6,
          ST.core,
          0.7 * env,
          front + 0.01,
          ST.hot,
        );
      }
    }
    // the palm: a compact bright root, no bigger than the body
    this.apex.front.size(KX.glow, sx, sy, w * 1.7, w * 1.5, { tint: ST.hot, a: 0.75 * env, depth: front + 0.05 });
    this.apex.front.size(KX.gate, sx + b.dx * hw * 0.35, sy + b.dy * hw * 0.35, hw * 0.9, w * 1.1, {
      rot: ang,
      tint: ST.core,
      a: 0.7 * env,
      depth: front + 0.05,
    });
    // the end point: a pressure cap facing back along the ray at the real (wall-clipped) end, with short split fragments while the body is full
    this.apex.front.size(KX.gate, ex - b.dx * hw * 0.5, ey - b.dy * hw * 0.5, hw * 1.1, w * 1.15, {
      rot: ang + Math.PI,
      tint: ST.core,
      a: 0.85 * env,
      depth: front + 0.05,
    });
    this.apex.front.size(KX.glow, ex, ey, w * 1.2, w * 1.2, { tint: ST.core, a: 0.45 * env, depth: front + 0.05 });
    if (!reduced && env > 0.5)
      for (let i = 0; i < 3; i++) {
        const q = Math.floor(ck * 14) + i * 31 + b.id,
          ra = ang + Math.PI + (hash(q) - 0.5) * 2.2;
        this.apex.front.size(KX.shard, ex + Math.cos(ra) * hw * 0.3, ey + Math.sin(ra) * hw * 0.3, hw * (0.5 + hash(q + 1) * 0.5), 3, {
          rot: ra,
          ox: 0,
          tint: ST.hot,
          a: 0.8 * env,
          depth: front + 0.06,
        });
      }
    return true;
  }
}
