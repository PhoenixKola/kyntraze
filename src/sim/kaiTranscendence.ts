/** Pass D3: Stillfire Transcendence, authoritative. A typed variant of Kai's earned ultimate: the same charge, cooldown and act slot
 *  (b22.ult.act with variant 'transcendence'), never a second ultimate system. Eligibility is per fighter and per run (b22.ult.tx); the
 *  timeline is fixed-step, its geometry locked at acceptance and shared with the renderer through transcendShape(). */
import type { Enemy, GameState } from './GameState';
import { TRANSCEND, type TranscendDeny, DENY_TEXT } from '../content/kaiTranscendence';
import { ULTIMATES, ULTIMATE_RULES } from '../b22/mastery';
import { b22Emit, bump, type UltAct } from '../b22/state';
import { blocked } from './CollisionSystem';
import { damageEnemy } from './CombatSystem';
import { isBoss } from '../content/enemies';
import { normalize } from '../core/Math';
import { beamLength } from './AbilitySystem';
import { freeAim } from './ApexSystem';
import { emit as heroEmit, nearest } from './HeroSystem';
import { OD } from '../content/kaiCombat';
import { FAM_MERGE } from '../content/familiars';
/** the variant runs inside the per-slot B22 step, after the party loop tags its events: each event carries its fighter's slot here, as kai_finish does */
const emit = (s: GameState, kind: Parameters<typeof heroEmit>[1], x: number, y: number, n?: number) => {
  heroEmit(s, kind, x, y, n);
  const e = s.abilityEvents.at(-1);
  if (e && s.party) e.slot = s.party.cur;
};

const live = (e: Enemy) => e.hp > 0 && !e.part?.role.includes('decoy');
/** the companion has finished merging into Kai (or there is no companion and the merge time has passed) */
export function fused(s: GameState): boolean {
  const f = s.fam;
  if (f) return f.mode === 'gone';
  return s.player.odT > 0 && s.player.odT <= OD.duration - FAM_MERGE;
}

/** Feats reset whenever the Apex session ends (left Form III, down or dead). Called every tick for Kai. */
export function updateTranscendFeats(s: GameState) {
  const tx = s.b22.ult.tx,
    p = s.player;
  if (!tx) return;
  if ((p.form !== 3 || p.hp <= 0) && (tx.evade || tx.contact)) {
    tx.evade = false;
    tx.contact = false;
  }
}
/** A genuine Perfect Evasion (the Apex mechanic refusing a real hit). */
export function featEvade(s: GameState) {
  const tx = s.b22.ult.tx;
  if (s.hero !== 'kai' || s.player.form !== 3 || !tx || tx.evade) return;
  tx.evade = true;
  emit(s, 'trans_feat', s.player.x, s.player.y, 0);
}
/** A charged Silver Rift / tier >= 2 Singularity Palm took real health off a real target (decoys never count). */
export function featContact(s: GameState, e: Enemy, hp0: number) {
  const tx = s.b22.ult.tx;
  if (s.hero !== 'kai' || s.player.form !== 3 || !tx || tx.contact) return;
  if (e.part?.role.includes('decoy') || !(e.hp < hp0)) return;
  tx.contact = true;
  emit(s, 'trans_feat', e.x, e.y, 1);
}

/** The first unmet condition, or null when G would transcend now. */
export function transcendBlock(s: GameState): TranscendDeny | null {
  const p = s.player,
    u = s.b22.ult,
    tx = u.tx;
  if (tx.spent) return 'spent';
  if (s.hero !== 'kai' || p.form !== 3) return 'form';
  if (!u.unlocked || u.charge < ULTIMATE_RULES.max - 1e-6 || u.cd > 0 || u.act) return 'ult';
  if (!tx.evade) return 'evade';
  if (!tx.contact) return 'contact';
  if (!(p.odT > 0) || !fused(s)) return 'fusing';
  if (p.odT < TRANSCEND.minOd) return 'time';
  if (p.drive < TRANSCEND.minDrive) return 'drive';
  if (s.phase !== 'running' || s.cinema || p.hp <= 0 || s.cast || s.hx.act || p.dashRemaining > 0 || s.selector.open) return 'busy';
  if (p.flyT > 0 || blocked(p.x, p.y, p.radius)) return 'ground';
  return null;
}
export const transcendReady = (s: GameState) => transcendBlock(s) === null;

/** Locked geometry (the renderer draws exactly this): the strike point and the incision lane. */
export function transcendShape(a: UltAct) {
  return {
    sx: a.tx,
    sy: a.ty,
    ox: a.ox ?? a.tx,
    oy: a.oy ?? a.ty,
    dx: a.dirX,
    dy: a.dirY,
    len: a.len ?? 0,
    hw: TRANSCEND.incision.hw,
    r: TRANSCEND.strikes.map(k => k.r),
  };
}

/** G pressed (a fresh edge) while Overdrive is already running. Accepts atomically or records why not; never spends anything on a refusal. */
export function tryTranscend(s: GameState): boolean {
  const why = transcendBlock(s),
    p = s.player,
    u = s.b22.ult;
  if (why) {
    if (p.form === 3 && s.hero === 'kai') {
      u.tx.deny = { at: s.time, why: DENY_TEXT[why] };
      emit(s, 'trans_deny', p.x, p.y);
    }
    return false;
  }
  const fa = freeAim(s),
    t = nearest(s, 600),
    d = fa ? { x: fa.x, y: fa.y } : t ? normalize(t.x - p.x, t.y - p.y) : normalize(p.aimX, p.aimY);
  const near = nearest(s, TRANSCEND.aimRange);
  let reach = near ? Math.min(TRANSCEND.aimRange, Math.hypot(near.x - p.x, near.y - p.y)) : TRANSCEND.aimRange * 0.75;
  const pd = near ? normalize(near.x - p.x, near.y - p.y) : d;
  reach = Math.min(reach, beamLength(p.x, p.y, pd.x, pd.y, reach));
  const len = beamLength(p.x, p.y, d.x, d.y, TRANSCEND.incision.len);
  u.act = {
    id: ULTIMATES.kai.id,
    t: 0,
    dur: TRANSCEND.dur,
    dirX: d.x,
    dirY: d.y,
    tx: p.x + pd.x * reach,
    ty: p.y + pd.y * reach,
    step: 0,
    hits: [],
    variant: 'transcendence',
    ox: p.x,
    oy: p.y,
    len,
    dealt: {},
  };
  u.charge = 0;
  u.cd = ULTIMATES.kai.cooldown;
  u.tx.spent = true;
  u.tx.deny = null;
  p.invulnerable = Math.max(p.invulnerable, TRANSCEND.protect);
  bump(s.b22, 'ult.cast');
  bump(s.b22, 'ult.transcend');
  emit(s, 'trans_start', p.x, p.y);
  b22Emit(s.b22, 'trans_start', p.x, p.y, { x2: u.act.tx, y2: u.act.ty, tag: 'transcendence' });
  return true;
}

/** One boss (parts count toward their core) never loses more than bossHitFrac per pulse or bossTotalFrac over the whole technique. */
function strike(s: GameState, a: UltAct, e: Enemy, dmg: number, fin = false) {
  const kill = fin ? ('trans_final' as const) : ('trans' as const);
  if (!isBoss(e.kind)) {
    const hp0 = e.hp;
    damageEnemy(s, e, dmg, { area: true, fx: true, kill });
    a.hits.push(e.id);
    return hp0 - e.hp;
  }
  const core = e.part?.of ?? e.id,
    dealt = a.dealt ?? (a.dealt = {}),
    used = dealt[core] ?? 0,
    room = e.maxHp * TRANSCEND.bossTotalFrac - used;
  if (room <= 0) return 0;
  const hp0 = e.hp;
  damageEnemy(s, e, Math.min(dmg, e.maxHp * TRANSCEND.bossHitFrac, room), { area: true, fx: true, kill });
  const got = Math.max(0, hp0 - Math.max(0, e.hp));
  dealt[core] = used + got;
  a.hits.push(e.id);
  return got;
}
function inCircle(s: GameState, x: number, y: number, r: number, cap: number) {
  return s.enemies
    .filter(e => live(e) && (e.x - x) ** 2 + (e.y - y) ** 2 <= (r + e.radius) ** 2)
    .sort((m, n) => (m.x - x) ** 2 + (m.y - y) ** 2 - ((n.x - x) ** 2 + (n.y - y) ** 2))
    .slice(0, cap);
}
function inLane(s: GameState, a: UltAct, cap: number) {
  const ox = a.ox ?? 0,
    oy = a.oy ?? 0,
    L = a.len ?? 0,
    hw = TRANSCEND.incision.hw;
  return s.enemies
    .filter(e => {
      if (!live(e)) return false;
      const ex = e.x - ox,
        ey = e.y - oy,
        al = ex * a.dirX + ey * a.dirY;
      return al >= -e.radius && al <= L + e.radius && Math.abs(-ex * a.dirY + ey * a.dirX) <= hw + e.radius;
    })
    .sort((m, n) => (m.x - ox) ** 2 + (m.y - oy) ** 2 - ((n.x - ox) ** 2 + (n.y - oy) ** 2))
    .slice(0, cap);
}

/** Per tick while the variant owns the ultimate slot. Death or a lost Apex form ends it on the spot (no ghost damage afterwards). */
export function updateTranscendence(s: GameState, a: UltAct, before: number) {
  const p = s.player,
    u = s.b22.ult,
    q = p.qDamage;
  if (p.hp <= 0 || p.form !== 3) {
    u.act = null;
    emit(s, 'trans_end', p.x, p.y, 1);
    b22Emit(s.b22, 'trans_end', p.x, p.y, { n: 1 });
    return;
  }
  const at = (x: number) => before < x && a.t >= x;
  TRANSCEND.strikes.forEach((k, i) => {
    if (!at(k.at)) return;
    let n = 0;
    for (const e of inCircle(s, a.tx, a.ty, k.r, k.cap)) {
      strike(s, a, e, q * k.mul);
      n++;
    }
    emit(s, 'trans_strike', a.tx, a.ty, i);
    b22Emit(s.b22, 'trans_strike', a.tx, a.ty, { n: i, x2: k.r, y2: n });
  });
  const inc = TRANSCEND.incision;
  if (at(inc.at)) {
    let n = 0;
    for (const e of inLane(s, a, inc.cap)) {
      strike(s, a, e, q * inc.mul, true);
      n++;
    }
    const ex = (a.ox ?? 0) + a.dirX * (a.len ?? 0),
      ey = (a.oy ?? 0) + a.dirY * (a.len ?? 0);
    emit(s, 'trans_incision', a.ox ?? p.x, a.oy ?? p.y, n);
    b22Emit(s.b22, 'trans_incision', a.ox ?? p.x, a.oy ?? p.y, { x2: ex, y2: ey, n });
  }
  if (a.t >= a.dur) {
    u.act = null;
    if (p.odT > 0) p.odT = Math.min(p.odT, 1e-4); // the rest of the Overdrive is spent: it ends once, through its own lifecycle, next tick
    emit(s, 'trans_end', p.x, p.y, 0);
    b22Emit(s.b22, 'trans_end', p.x, p.y, { n: 0 });
  }
}
