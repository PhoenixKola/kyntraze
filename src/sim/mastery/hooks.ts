/** B69: the small, typed seam between the classic combat code and Mastery Rules. Every function returns at once when `s.mastery` is absent, so Standard runs are untouched. Results are decided here from real collision, cast and hit events; the UI and the network only ever see them. */
import type { Enemy, GameState, HeroCast, Cast } from '../GameState';
import type { Slot } from '../../b22/branches';
import { isBoss, isRival } from '../../content/enemies';
import { cancelCast } from '../AbilitySystem';
import { damageEnemy } from '../CombatSystem';
import { DEFERRED, LINKABLE, MR, NO_LAUNCH, STANCES, profileOf, tickOf, type RipKind } from './rules';
import { blankChain, makeMastery, pushEv, type MasteryState } from './state';
import { updateDojo } from './dojo';

const curCast = (s: GameState): Cast | HeroCast | null => s.cast ?? s.hx.act ?? null;
const castKey = (c: Cast | HeroCast): string => ('kind' in c ? c.kind : c.act) as string;

export function initMastery(s: GameState) {
  if (s.plan.mastery) s.mastery = makeMastery();
}
/** form change, down, revive, stage change, reveal: nothing of a half-finished opportunity may leak across */
export function clearMasteryTransient(s: GameState) {
  const m = s.mastery;
  if (!m) return;
  m.rip = null;
  const lock = m.chain.lock;
  m.chain = blankChain();
  m.chain.lock = lock;
  m.cur = null;
  m.dashTick = -1;
  m.cueUntil = 0;
}

/* ------------------------------------------------------------------ dash, perfect evade, parry */
export function masteryDash(s: GameState) {
  const m = s.mastery;
  if (m) m.dashTick = tickOf(s.time);
}
function grantRip(s: GameState, m: MasteryState, kind: RipKind, ticks: number, bonus: number) {
  const tk = tickOf(s.time);
  m.rip = { kind, until: tk + ticks, minCast: s.b22.castId ?? 0, bonus };
  pushEv(m, 'riposte', s.time, s.player.x, s.player.y, bonus, kind);
  m.cueKind = 'riposte';
  m.cueUntil = tk + ticks;
}
/** damagePlayer refused a hit because the fighter was invulnerable. A perfect evade needs a dash that began a few ticks ago, a real (non-contact) attack, no hit taken since the dash began, and the internal cooldown. */
export function masteryRefused(s: GameState, src: string, owner?: number) {
  const m = s.mastery;
  if (!m || s.phase !== 'running' || src === 'contact') return;
  const tk = tickOf(s.time),
    p = s.player;
  if (m.dashTick < 0 || tk - m.dashTick > MR.evadeWin || tk - m.dashTick < 0) return;
  if (!(p.dashRemaining > 0 || tk - m.dashTick <= MR.evadeWin) || (s.lastHit?.t ?? -9) * 60 >= m.dashTick || tk < m.evadeReady) return;
  const key = `${src}:${owner ?? 0}`;
  m.ids = m.ids.filter(i => tk - i.t < MR.evadeIdSpan);
  if (m.ids.some(i => i.k === key)) return;
  m.ids.push({ k: key, t: tk });
  if (m.ids.length > MR.evadeIds) m.ids.shift();
  m.evadeReady = tk + MR.evadeCd;
  m.stats.evades++;
  pushEv(m, 'evade', s.time, p.x, p.y, 0, src);
  m.cueKind = 'evade';
  m.cueUntil = tk + MR.cueTicks;
  const prof = profileOf(s.hero);
  grantRip(s, m, prof.rip, MR.riposteTicks, prof.ripBonus);
}
/** Vex's own Parry Halo landed in its perfect window: it opens one bounded reversal (no second parry effect is added). */
export function masteryParry(s: GameState) {
  const m = s.mastery;
  if (!m || s.hero !== 'vex') return;
  const prof = profileOf('vex');
  grantRip(s, m, prof.rip, MR.riposteTicks, prof.ripBonus);
}

/* ------------------------------------------------------------------ casts and the early recovery link */
export function masteryCast(s: GameState, slot: Slot) {
  const m = s.mastery;
  if (!m) return;
  const c = curCast(s),
    prev = m.cur?.id ?? 0,
    tk = tickOf(s.time);
  m.castOf[slot] = s.b22.castId;
  m.cur = { id: c && c.id !== prev ? c.id : 0, slot, hit: false, launched: 0 };
  m.own = c && DEFERRED.has(castKey(c)) ? { slot, until: tk + Math.round(c.dur * 60) + MR.ownTicks, at: tk } : null;
  if (STANCES.has(`${s.hero}:${s.player.form}:${slot}`)) {
    const foe = s.enemies.find(e => e.hp > 0 && !e.part && Math.hypot(e.x - s.player.x, e.y - s.player.y) <= MR.clusterRange);
    if (foe) chainStep(s, m, slot, s.b22.castId ?? 0, foe, tk, true);
  }
}
/* auto strikes never feed Mastery: the auto dispatchers and auto bolts run inside this */
let autoDepth = 0;
export function asAuto<T>(s: GameState, fn: () => T): T {
  if (!s.mastery) return fn();
  autoDepth++;
  try {
    return fn();
  } finally {
    autoDepth--;
  }
}
/** The slot a hit is credited to under Mastery Rules: an explicit tag, the live cast, or the deferred payload that owns it; never an auto strike. */
export function masterySlot(s: GameState, explicitNone: boolean, slot: Slot | null): Slot | null {
  const m = s.mastery;
  if (!m || autoDepth > 0 || explicitNone) return null;
  if (slot) return slot;
  const c = curCast(s);
  if (c && m.cur && m.cur.id && c.id === m.cur.id) return m.cur.slot; // the live cast this fighter started (acts the B22 table does not name)
  return m.own && tickOf(s.time) <= m.own.until ? m.own.slot : null;
}
/** a released cast, in its final recovery stretch, whose own hit was confirmed, of an act the table allows */
export function masteryLinkable(s: GameState): boolean {
  const m = s.mastery;
  if (!m || !m.cur || !m.cur.id || !m.cur.hit || s.phase !== 'running' || s.cinema) return false;
  const c = curCast(s);
  if (!c || c.id !== m.cur.id) return false;
  const row = LINKABLE[castKey(c)];
  if (!row || row.slot !== m.cur.slot || (row.rel && !c.released)) return false;
  const left = c.dur - c.t;
  return left > 0.02 && left <= row.recover + 1e-9;
}
function linked(s: GameState, m: MasteryState, why: 'dash' | 'ability') {
  m.stats.links++;
  m.stats.cancels++;
  pushEv(m, 'link', s.time, s.player.x, s.player.y, 0, why);
  m.cueKind = 'link';
  m.cueUntil = tickOf(s.time) + MR.cueTicks;
  const prof = profileOf(s.hero);
  if (prof.rip === 'momentum' && why === 'dash') grantRip(s, m, 'momentum', MR.momentumTicks, prof.ripBonus);
  m.cur = null;
}
/** A fresh dash edge during a legal recovery link: the cast ends now (its cost and cooldown stay paid) and the dash starts this tick. */
export function masteryLinkDash(s: GameState): boolean {
  const m = s.mastery;
  if (!m || !masteryLinkable(s)) return false;
  cancelCast(s);
  linked(s, m, 'dash');
  return true;
}
/** An ability press during a legal link: the new cast is probed with the old one set aside; only if it really starts is the old cast cleaned up and the link counted. A refused press leaves everything as it was. */
export function masteryLinkCast(s: GameState, start: () => boolean): boolean {
  const m = s.mastery;
  if (!m || !masteryLinkable(s)) return start();
  const oc = s.cast,
    oh = s.hx.act;
  s.cast = null;
  s.hx.act = null;
  const ok = start();
  if (!ok) {
    s.cast = oc;
    s.hx.act = oh;
    return false;
  }
  const nc = s.cast,
    nh = s.hx.act;
  s.cast = oc;
  s.hx.act = oh;
  cancelCast(s);
  s.cast = nc;
  s.hx.act = nh;
  linked(s, m, 'ability');
  return true;
}

/* ------------------------------------------------------------------ hits: bonus before, chain / launch after */
const traced = (s: GameState, e: Enemy) => !!s.hx.traces?.some(t => t.id === e.id && t.t > s.time);
const branded = (s: GameState, e: Enemy) => !!s.hx.brands?.some(b => b.id === e.id && b.t > s.time);
function aligned(s: GameState, e: Enemy, deg: number) {
  const p = s.player,
    dx = e.x - p.x,
    dy = e.y - p.y,
    d = Math.hypot(dx, dy),
    a = Math.hypot(p.aimX, p.aimY);
  if (d < 1 || a < 0.01) return false;
  return (dx * p.aimX + dy * p.aimY) / (d * a) >= Math.cos((deg * Math.PI) / 180);
}
/** would this confirmed hit of `slot` continue the current chain ('next'), start a new one ('new'), or add nothing (same slot / not fresh / locked)? */
function chainFit(m: MasteryState, slot: Slot, inst: number, e: Enemy, tk: number, area: boolean): 'next' | 'new' | 'none' {
  const ch = m.chain;
  if (tk < ch.lock) return 'none';
  const fresh = inst !== 0 ? m.counted[slot] !== inst : tk - (m.countedAt[slot] ?? -1e9) >= MR.repeatGap;
  if (!fresh) return 'none';
  if (ch.step === 0) return 'new';
  const from = m.own && m.own.slot === slot && inst === m.castOf[slot] && tk <= m.own.until ? Math.min(tk, m.own.at) : tk; // a deferred payload continues the chain if its cast began inside the window
  if (from - ch.at > MR.chainWin || (!area && Math.hypot(e.x - ch.tx, e.y - ch.ty) > MR.clusterRange)) return 'new';
  return ch.used.includes(slot) ? 'none' : 'next';
}
/** the multiplier for one confirmed hit (>= 1); consumes the riposte opening, and the hit that completes a three-move chain is the finisher */
export function masteryPreDamage(
  s: GameState,
  e: Enemy,
  dmg: number,
  o: { fx?: boolean; area?: boolean } | undefined,
  slot: Slot | null,
): number {
  const m = s.mastery;
  if (!m || o?.fx || !slot || dmg <= 0) return 1;
  const tk = tickOf(s.time),
    prof = profileOf(s.hero),
    inst = m.castOf[slot] ?? 0;
  let add = 0,
    rip = false,
    fin = false,
    prec = false;
  if (m.rip && tk <= m.rip.until && inst > m.rip.minCast) {
    add += m.rip.bonus;
    if (m.rip.kind === 'retaliation' && branded(s, e)) add += 0.1;
    rip = true;
  }
  if (m.chain.step === MR.chainMax - 1 && chainFit(m, slot, inst, e, tk, !!o?.area) === 'next') {
    add += MR.finisherBonus;
    fin = true;
  }
  if (prof.rip === 'precision' && slot === 'e' && traced(s, e) && aligned(s, e, 15)) {
    add += 0.12;
    prec = true;
  }
  add = Math.min(add, MR.bonusCap);
  if (rip && m.rip) {
    m.stats.counters++;
    pushEv(m, 'counter', s.time, e.x, e.y, Math.round(add * 100), m.rip.kind);
    m.rip = null;
  }
  if (fin) {
    m.counted[slot] = inst;
    m.countedAt[slot] = tk;
    m.stats.chains++;
    m.stats.finishers++;
    pushEv(m, 'chain', s.time, e.x, e.y, MR.chainMax, slot);
    pushEv(m, 'finisher', s.time, e.x, e.y, Math.round(add * 100), s.hero);
    m.cueKind = 'finisher';
    m.cueUntil = tk + MR.cueTicks;
    const lock = tk + MR.chainLock;
    m.chain = blankChain();
    m.chain.lock = lock;
  }
  if (prec) pushEv(m, 'precision', s.time, e.x, e.y, 12, 'e');
  return (1 + add) * (e.lift ? 1 + MR.airBonus : 1);
}
const launchable = (e: Enemy) => !isBoss(e.kind) && !isRival(e.kind) && !e.part && !NO_LAUNCH.has(e.kind) && e.hp > 0 && !e.lift && !e.ai;
/** one confirmed move (or a stance in reach) joins the chain. A stance completing it counts the chain but carries no finisher bonus. */
function chainStep(s: GameState, m: MasteryState, slot: Slot, inst: number, e: Enemy, tk: number, area: boolean) {
  const fit = chainFit(m, slot, inst, e, tk, area),
    ch = m.chain;
  if (fit === 'none') return;
  m.counted[slot] = inst;
  m.countedAt[slot] = tk;
  if (fit === 'new') {
    ch.step = 1;
    ch.last = slot;
    ch.used = [slot];
  } else {
    ch.step = (ch.step + 1) as 1 | 2 | 3;
    ch.last = slot;
    ch.used = [...ch.used, slot];
  }
  ch.at = tk;
  ch.tx = e.x;
  ch.ty = e.y;
  pushEv(m, 'chain', s.time, e.x, e.y, ch.step, slot);
  if (ch.step === MR.chainMax) {
    m.stats.chains++;
    const lock = tk + MR.chainLock;
    m.chain = blankChain();
    m.chain.lock = lock;
  } else if (ch.step === MR.chainMax - 1) {
    m.cueKind = 'chain';
    m.cueUntil = tk + MR.cueTicks;
  }
}
export function masteryOnHit(s: GameState, e: Enemy, dmg: number, slot: Slot | null, o?: { fx?: boolean; area?: boolean }) {
  const m = s.mastery;
  if (!m || dmg <= 0 || o?.fx || !slot || e.part?.role === 'decoy') return;
  const tk = tickOf(s.time),
    prof = profileOf(s.hero),
    inst = m.castOf[slot] ?? 0;
  if (m.cur && m.cur.slot === slot) m.cur.hit = true;
  chainStep(s, m, slot, inst, e, tk, !!o?.area);
  if (e.lift && !o?.fx) {
    if (!e.lift.air) {
      e.lift.air = true;
      m.stats.air++;
      pushEv(m, 'air', s.time, e.x, e.y, 0, slot);
    }
  } else if (
    prof.launch.includes(slot) &&
    m.cur &&
    m.cur.slot === slot &&
    m.cur.launched < MR.launchCastCap &&
    launchable(e) &&
    tk >= (e.liftImm ?? 0)
  ) {
    e.lift = { t0: tk, x: e.x, y: e.y, land: Math.max(6, Math.round(s.player.qDamage * 0.6)), air: false };
    if (e.mode === 'windup' || e.mode === 'strike') {
      e.mode = 'move';
      e.modeT = 0;
    }
    e.attackCd = Math.max(e.attackCd, 0.8);
    m.cur.launched++;
    m.stats.launches++;
    pushEv(m, 'launch', s.time, e.x, e.y, 0, slot);
  }
}

/* ------------------------------------------------------------------ per-tick upkeep */
/** World pass, once per tick: lifted foes hang in place, then land once. Bounded (36 ticks), ordinary foes only, relaunch immune. */
export function updateLifts(s: GameState) {
  if (!s.plan.mastery) return;
  const tk = tickOf(s.time);
  for (const e of s.enemies) {
    const l = e.lift;
    if (!l) continue;
    if (e.hp <= 0) {
      e.lift = undefined;
      continue;
    }
    e.x = l.x;
    e.y = l.y;
    e.stagger = Math.max(e.stagger, 0.1);
    e.attackCd = Math.max(e.attackCd, 0.2);
    if (e.mode === 'windup' || e.mode === 'strike') {
      e.mode = 'move';
      e.modeT = 0;
    }
    if (tk - l.t0 >= MR.liftTicks) {
      e.lift = undefined;
      e.liftImm = tk + MR.liftImm;
      s.impacts.push({ id: s.nextId++, kind: 'pulse', x: e.x, y: e.y, ttl: 0.25, life: 0.25 });
      damageEnemy(s, e, l.land, { fx: true, noOd: true, area: true, slot: 'none' });
    }
  }
}
export function updateMastery(s: GameState, dt: number) {
  const m = s.mastery;
  if (!m) return;
  const tk = tickOf(s.time);
  if (m.rip && tk > m.rip.until) m.rip = null;
  const ch = m.chain,
    pend =
      !!m.own &&
      m.own.at - ch.at <= MR.chainWin &&
      m.own.at >= ch.at &&
      tk <= m.own.until &&
      m.counted[m.own.slot] !== m.castOf[m.own.slot];
  if (ch.step > 0 && tk - ch.at > MR.chainWin && !pend) {
    const lock = ch.lock;
    m.chain = blankChain();
    m.chain.lock = lock;
  }
  if (m.ids.length) m.ids = m.ids.filter(i => tk - i.t < MR.evadeIdSpan);
  if (m.cueUntil && tk > m.cueUntil) {
    m.cueUntil = 0;
    m.cueKind = '';
  }
  if (s.plan.dojo) updateDojo(s, dt);
}
export interface MasteryHud {
  step: number;
  last: Slot | null;
  armed: boolean;
  ripLeft: number;
  ripKind: RipKind | '';
  ripTotal: number;
  link: boolean;
  cue: string;
  evadeCd: number;
  ev: { id: number; k: string; n: number; tag?: string }[];
  stats: MasteryState['stats'];
}
export function masteryHud(s: GameState): MasteryHud | undefined {
  const m = s.mastery;
  if (!m) return undefined;
  const tk = tickOf(s.time);
  return {
    step: m.chain.step,
    last: m.chain.last,
    armed: m.chain.step === MR.chainMax - 1,
    ripLeft: m.rip ? Math.max(0, m.rip.until - tk) / 60 : 0,
    ripKind: m.rip?.kind ?? '',
    ripTotal: m.rip ? m.rip.bonus : 0,
    link: masteryLinkable(s),
    cue: m.cueKind,
    evadeCd: Math.max(0, m.evadeReady - tk) / 60,
    ev: m.ev.slice(-8).map(({ id, k, n, tag }) => ({ id, k, n, ...(tag ? { tag } : {}) })),
    stats: { ...m.stats },
  };
}
