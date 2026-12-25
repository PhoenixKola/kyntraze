/** B68 Bond Arts: the ten optional companion techniques, registered as companion styles. Each REPLACES the ordinary assist cycle (never adds a concurrent
 * attack), uses the same `fx` / `noOd` damage (no Overdrive, Ultimate, mastery or relic credit), has hard caps on targets, reach and displacement, and
 * keeps its pending hits on the familiar so a merge, death or stage change cancels them. Tuning lives in src/bonds/arts.ts. */
import type { Enemy, Familiar, GameState } from './GameState';
import { damageEnemy } from './CombatSystem';
import { emit, push } from './HeroSystem';
import { FAM_HELPERS, registerArtStyle, bondArtOf } from './Familiar';
import { BOND_ARTS, type BondArtDef } from '../bonds/arts';
import type { FamiliarDef } from '../content/familiars';
import { isBoss } from '../content/enemies';
import { noteAssist } from './Familiar';

const { chase, baseDamage, alive, addFx, HIT } = FAM_HELPERS;
const MAX_PEND = 6;
const byId = (s: GameState, id: number) => {
  for (const e of s.enemies) if (e.id === id) return e;
  return null;
};
const A = (id: string) => BOND_ARTS.find(a => a.id === id)!;
const tgt = (s: GameState, f: Familiar) => {
  const e = byId(s, f.tid);
  return e && alive(e) ? e : null;
};
/** foes in reach of the hero (not the beast), nearest first with a stable id tie-break */
const near = (s: GameState, from: { x: number; y: number }, within: number, skip?: Set<number>): Enemy[] =>
  s.enemies
    .filter(e => alive(e) && !skip?.has(e.id) && Math.hypot(e.x - from.x, e.y - from.y) <= within + e.radius)
    .sort((a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y) || a.id - b.id);
const art = (def: FamiliarDef): BondArtDef => bondArtOf(def)!;
const hitFx = (s: GameState, f: Familiar, e: Enemy, dmg: number, k: number) => {
  damageEnemy(s, e, dmg, HIT);
  noteAssist(s);
  addFx(f, s.time, e.x, e.y, k);
  emit(s, 'fam_hit', e.x, e.y, k);
};
const pend = (s: GameState, f: Familiar, e: Enemy, dmg: number, delay: number) => {
  if (f.pend.length >= MAX_PEND) return;
  f.pend.push({ at: s.time + delay, t0: s.time, id: e.id, dmg, sx: f.x, sy: f.y, tx: e.x, ty: e.y });
};
let done = false;
export function registerBondArts() {
  if (done) return;
  done = true;
  // ---- Dragon -------------------------------------------------------------------------------------------------------------------------------
  registerArtStyle(A('dragon_intercept'), {
    len: 0.2,
    approach: (f, _p, ux, uy, _d, dt) => chase(f, f.tx - ux * 30, f.ty - uy * 30, 16, 1100, dt),
    strike(s, f, def) {
      const a = art(def),
        base = baseDamage(s) * a.mul,
        e = tgt(s, f) ?? near(s, s.player, def.range)[0];
      if (!e) return;
      f.tid = e.id;
      hitFx(s, f, e, base, 1);
      f.x = e.x - Math.sign(e.x - s.player.x || 1) * (e.radius + 12);
      f.y = e.y;
      addFx(f, s.time, e.x, e.y, 3);
      const o = near(s, e, a.radius, new Set([e.id]))[0];
      if (o && a.cap > 1) hitFx(s, f, o, base * a.extra, 0);
    },
  });
  registerArtStyle(A('dragon_ring'), {
    len: 0.2,
    approach: (f, p, _ux, _uy, _d, dt) => chase(f, p.x, p.y - 30, 8, 700, dt),
    strike(s, f, def) {
      const a = art(def),
        base = baseDamage(s) * a.mul;
      let n = 0;
      for (const e of near(s, f, a.radius)) {
        if (n >= a.cap) break;
        hitFx(s, f, e, base, 0);
        n++;
      }
      addFx(f, s.time, f.x, f.y, 4);
    },
  });
  // ---- Fox ----------------------------------------------------------------------------------------------------------------------------------
  registerArtStyle(A('fox_pounce'), {
    len: 0.2,
    score: (e, d) => e.hp / e.maxHp + d / 20000,
    approach: (f, _p, ux, uy, _d, dt) => chase(f, f.tx - ux * 26, f.ty - uy * 26, 14, 1000, dt),
    strike(s, f, def) {
      const a = art(def),
        e = tgt(s, f) ?? near(s, s.player, def.range).sort((x, y) => x.hp / x.maxHp - y.hp / y.maxHp || x.id - y.id)[0];
      if (!e) return;
      f.tid = e.id;
      hitFx(s, f, e, baseDamage(s) * a.mul, 3);
      f.x = e.x - Math.sign(e.x - s.player.x || 1) * (e.radius + 14);
      f.y = e.y;
    },
  });
  const relayHit = new WeakMap<Familiar, Set<number>>();
  registerArtStyle(A('fox_relay'), {
    len: 0.46,
    approach: (f, p, ux, uy, _d, dt) => chase(f, p.x + ux * 28, p.y + uy * 28, 12, 900, dt),
    beats(s, f, def) {
      const beat = Math.floor(f.t / 0.14);
      if (beat > f.hop && beat <= 2) {
        f.hop = beat;
        relayStep(s, f, def);
      }
    },
    strike(s, f, def) {
      relayHit.set(f, new Set());
      relayStep(s, f, def);
    },
  });
  function relayStep(s: GameState, f: Familiar, def: FamiliarDef) {
    const a = art(def),
      seen = relayHit.get(f) ?? new Set<number>();
    relayHit.set(f, seen);
    if (seen.size >= a.cap) return;
    const e = near(s, s.player, def.range, seen)[0];
    if (!e) return;
    seen.add(e.id);
    f.tid = e.id;
    const ang = f.hop * 2.1,
      r = e.radius + 22;
    f.x = e.x + Math.cos(ang) * r;
    f.y = e.y + Math.sin(ang) * r * 0.7;
    f.face = e.x >= f.x ? 1 : -1;
    hitFx(s, f, e, baseDamage(s) * a.mul, f.hop === 2 ? 2 : 0);
  }
  // ---- Phoenix ------------------------------------------------------------------------------------------------------------------------------
  registerArtStyle(A('phoenix_lance'), {
    len: 0.22,
    score: (_e, d) => -d,
    approach: (f, p, ux, uy, _d, dt) => chase(f, p.x - ux * 22, p.y - uy * 22 - 10, 7, 500, dt),
    strike(s, f, def) {
      const a = art(def),
        p = s.player,
        far = near(s, p, def.range).pop();
      if (!far) return;
      f.tid = far.id;
      const dx = far.x - p.x,
        dy = far.y - p.y,
        len = Math.hypot(dx, dy) || 1,
        ux = dx / len,
        uy = dy / len,
        base = baseDamage(s) * a.mul;
      let n = 0;
      const lane = s.enemies
        .filter(
          e =>
            alive(e) &&
            (() => {
              const t = (e.x - p.x) * ux + (e.y - p.y) * uy;
              if (t < 0 || t > len + e.radius) return false;
              return Math.abs((e.x - p.x) * uy - (e.y - p.y) * ux) <= a.radius + e.radius;
            })(),
        )
        .sort((x, y) => (x.x - p.x) * ux + (x.y - p.y) * uy - ((y.x - p.x) * ux + (y.y - p.y) * uy) || x.id - y.id);
      for (const e of lane) {
        if (n >= a.cap) break;
        hitFx(s, f, e, base, 5);
        n++;
      }
    },
  });
  registerArtStyle(A('phoenix_wing'), {
    len: 0.22,
    approach: (f, p, ux, uy, _d, dt) => chase(f, p.x - ux * 22, p.y - uy * 22 - 10, 7, 500, dt),
    beats(s, f, def) {
      if (f.hop === 0 && f.t >= 0.12) {
        f.hop = 1;
        wingFlare(s, f, def, 1);
      }
    },
    strike(s, f, def) {
      wingFlare(s, f, def, 0);
    },
  });
  function wingFlare(s: GameState, f: Familiar, def: FamiliarDef, side: number) {
    const a = art(def),
      foes = near(s, s.player, def.range),
      e = foes[side] ?? foes[0];
    if (!e) return;
    f.tid = e.id;
    const d = Math.hypot(e.x - f.x, e.y - f.y);
    if (f.pend.length < MAX_PEND)
      f.pend.push({
        at: s.time + 0.1 + d / 900 + side * 0.06,
        t0: s.time,
        id: e.id,
        dmg: baseDamage(s) * a.mul,
        sx: f.x + (side ? 18 : -18),
        sy: f.y - def.hover * 0.6,
        tx: e.x,
        ty: e.y,
      });
  }
  // ---- Guardian -----------------------------------------------------------------------------------------------------------------------------
  registerArtStyle(A('guardian_guard'), {
    len: 0.22,
    approach: (f, p, _ux, _uy, _d, dt) => chase(f, p.x, p.y - 12, 10, 700, dt),
    strike(s, f) {
      f.bw = s.time + 3.2;
      addFx(f, s.time, s.player.x, s.player.y, 4);
      emit(s, 'fam_hit', s.player.x, s.player.y, 4);
    },
  });
  registerArtStyle(A('guardian_pulse'), {
    len: 0.22,
    approach: (f, p, ux, uy, d, dt) => chase(f, p.x + ux * Math.min(d * 0.55, 120), p.y + uy * Math.min(d * 0.55, 120), 8, 700, dt),
    strike(s, f, def) {
      const a = art(def),
        base = baseDamage(s) * a.mul;
      let n = 0;
      for (const e of near(s, f, a.radius)) {
        if (n >= a.cap) break;
        hitFx(s, f, e, base, 0);
        if (!isBoss(e.kind)) push(s, e, e.x - f.x, e.y - f.y, a.push, a.extra);
        n++;
      }
      addFx(f, s.time, f.x, f.y, 4);
    },
  });
  // ---- Orvath -------------------------------------------------------------------------------------------------------------------------------
  registerArtStyle(A('orvath_coil'), {
    len: 0.3,
    approach: (f, p, ux, uy, _d, dt) => chase(f, p.x + ux * 56 - uy * 20, p.y + uy * 56 + ux * 20, 9, 800, dt),
    strike(s, f, def) {
      const a = art(def),
        base = baseDamage(s) * a.mul,
        e = tgt(s, f) ?? near(s, s.player, def.range)[0];
      if (!e) return;
      f.tid = e.id;
      let n = 0;
      for (const o of near(s, e, a.radius)) {
        if (n >= a.cap) break;
        if (o !== e && !isBoss(o.kind)) push(s, o, e.x - o.x, e.y - o.y, a.push, 0.2);
        hitFx(s, f, o, base * 0.5, 0);
        n++;
      }
      pend(s, f, e, baseDamage(s) * a.extra, 0.35);
      addFx(f, s.time, e.x, e.y, 4);
    },
  });
  registerArtStyle(A('orvath_sweep'), {
    len: 0.3,
    approach: (f, p, ux, uy, _d, dt) => chase(f, p.x + ux * 56 - uy * 20, p.y + uy * 56 + ux * 20, 9, 800, dt),
    strike(s, f, def) {
      const a = art(def),
        base = baseDamage(s) * a.mul,
        e = tgt(s, f) ?? near(s, s.player, def.range)[0];
      if (!e) return;
      f.tid = e.id;
      const hit = near(s, e, a.radius).slice(0, a.cap);
      for (const o of hit) hitFx(s, f, o, base, 0);
      for (const o of hit.slice(0, 3)) pend(s, f, o, baseDamage(s) * a.mul * a.extra * 0.5, 0.45);
      addFx(f, s.time, e.x, e.y, 4);
    },
  });
}
