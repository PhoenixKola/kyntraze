/** Deterministic auto-battle on the 7x8 board at 20 ticks per second. Pure: unit specs plus a seed in, a full event log out. Policy (versioned with RULES_VERSION):
 *  - units act in ascending uid order; damage lands immediately but deaths are swept at the end of the tick, so same-tick hits are simultaneous and nobody dies twice;
 *  - movement reserves the destination cell when it starts; dashes and knockbacks only use cells that are free and unreserved;
 *  - basic attack = windup, impact check (target alive and in range, else a miss), recovery; energy +10 (+trait) per basic hit dealt, +5 per hit taken; cast at 100 when the ability has a valid target;
 *  - mitigation damage*100/(100+defence), minimum 1, shield first; shields last 8 s and are capped at half of max HP;
 *  - stun and root refresh (never stack) and grant 1 s of immunity afterwards, so nothing can be chain-locked; slow and expose refresh to the strongest value;
 *  - summons: lifetime and a cap per summoner, expire with their summoner, never count as survivors, for the HP comparison or for ending a fight;
 *  - the fight ends when a side has no living real units, or at 30 logical seconds (survivor HP fraction, then survivor count, else a draw). */
import {
  FORM_COUNT,
  FORM_TICKS,
  ARRIVE_TICKS,
  BOND,
  FAM_OF,
  HERO_FORMS,
  OD_ATK,
  OD_RECOVER,
  OD_TICKS,
  OVERDRIVE,
  REFORM_WAIT,
  RES,
  formOf,
  formUnit,
  odUnit,
} from '../content/forms';
import { RANK_ABILITY, RANK_STAT, SUMMONS, defOf, type Ability, type Status, type SummonDef, type UnitDef } from '../content/units';
import { addMods, clampMods, type Mods } from '../content/mods';
import { Rng, hash32 } from './rng';
import { CELLS, distance, neighbors } from './hex';

export const CAP_TICKS = 600,
  RULES_VERSION = 'cv-0.3';
export interface BattleSpec {
  uid: number;
  def: string;
  rank: 1 | 2 | 3;
  side: 0 | 1;
  cell: number;
  mods?: Partial<Mods>;
}
export type EvKind =
  | 'spawn'
  | 'move'
  | 'attack'
  | 'hit'
  | 'miss'
  | 'cast'
  | 'heal'
  | 'shield'
  | 'stun'
  | 'interrupt'
  | 'death'
  | 'end'
  | 'dash'
  | 'knock'
  | 'status'
  | 'zone'
  | 'summon'
  | 'expire'
  | 'energy'
  | 'form'
  | 'charge'
  | 'merge'
  | 'reform';
export interface BEvent {
  seq: number;
  tick: number;
  kind: EvKind;
  actor: number;
  target: number;
  from: number;
  to: number;
  cell: number;
  amount: number;
  absorbed: number;
  hp: number;
  energy: number;
  ability: string;
  dur: number;
}
/** fixtures only: real matches use the defaults. `form0` starts a hero in a later form, `res0` and `bond0` start its Resonance and Bond, `forms: false` turns the whole system off */
export interface BattleOpts {
  forms?: boolean;
  form0?: Record<number, number>;
  res0?: Record<number, number>;
  bond0?: Record<number, number>;
}
export interface Tally {
  dealt: number;
  taken: number;
  healed: number;
  kills: number;
  casts: number;
}
export interface BattleResult {
  winner: 0 | 1 | null;
  reason: 'wipe' | 'cap' | 'draw';
  ticks: number;
  survivors: number[];
  events: BEvent[];
  hash: number;
  tally: Record<number, Tally>;
  hpLeft: [number, number];
  hpStart: [number, number];
  stalls: number;
}

interface U {
  idx: number;
  uid: number;
  d: UnitDef;
  rank: 1 | 2 | 3;
  side: 0 | 1;
  cell: number;
  dest: number;
  max: number;
  hp: number;
  atk: number;
  armor: number;
  resist: number;
  m: Mods;
  shield: number;
  shieldT: number;
  energy: number;
  alive: boolean;
  phase: 'idle' | 'move' | 'windup' | 'cast' | 'recover' | 'transform';
  t: number;
  tgt: number;
  castTgt: number;
  ps: number;
  stun: number;
  immStun: number;
  root: number;
  immRoot: number;
  slow: number;
  slowPct: number;
  expose: number;
  exposePct: number;
  mark: [number, number];
  real: boolean;
  owner: number;
  ttl: number;
  lastUsed: boolean;
  /** B58 forms: base unit, current form def, hero id, stage, Resonance, hp/atk before the form multiplier, mods before the form, partner index, Bond (hero side), merged flag, Overdrive end tick, reform request tick, brand fuse */
  base: UnitDef;
  fdef: UnitDef;
  hero: string | null;
  form: number;
  res: number;
  hp0: number;
  atk0: number;
  m0: Mods;
  pair: number;
  bond: number;
  merged: boolean;
  fused: boolean;
  od: number;
  pend: number;
  dirty: boolean;
  brandT: number;
  brandSrc: number;
  brandRaw: number;
}
interface Zone {
  owner: number;
  side: 0 | 1;
  cell: number;
  radius: number;
  left: number;
  next: number;
  gap: number;
  raw: number;
  status?: Status;
  type: UnitDef['type'];
  ability: string;
}
/** from SURGE_FROM every blow hits harder (+SURGE_PER_100 per 100 ticks) so stalemates between tanks and healers always resolve */
const SURGE_FROM = 300,
  SURGE_PER_100 = 0.7;
const BRAND_TICKS = 30,
  STUN_IMM = 20,
  SHIELD_LIFE = 160,
  MARK_TICKS = 120,
  MARK_CAP = 2,
  BLOCK_WAIT = 4,
  SUMMON_UID = 100000;
const minTicks = (x: number) => Math.max(2, Math.round(x));

export function simulate(specs: readonly BattleSpec[], seed: number, opts: BattleOpts = {}): BattleResult {
  const FORMS = opts.forms !== false;
  const rng = new Rng(hash32(seed, 'battle')),
    events: BEvent[] = [],
    tally: Record<number, Tally> = {},
    lastHit = new Map<number, number>(),
    zones: Zone[] = [];
  let stalls = 0,
    summonSeq = 0;
  const units: U[] = [];
  const mk = (s: BattleSpec, d: UnitDef, owner: U | null): U => {
    const m = clampMods(s.mods ?? {}),
      k = RANK_STAT[s.rank];
    let hp = Math.floor(d.hp * k * (1 + m.hpPct / 100)),
      atk = Math.floor(d.atk * k * (1 + m.atkPct / 100));
    if (owner) {
      const sd = d as SummonDef;
      hp = Math.max(1, Math.floor((owner.max * sd.hpPct) / 100));
      atk = Math.max(1, Math.floor((owner.atk * sd.atkPct) / 100));
    }
    const u: U = {
      idx: units.length,
      uid: s.uid,
      d,
      rank: s.rank,
      side: s.side,
      cell: s.cell,
      dest: -1,
      max: hp,
      hp,
      atk,
      armor: d.armor + m.armor,
      resist: d.resist + m.resist,
      m,
      shield: 0,
      shieldT: 0,
      energy: Math.min(100, d.energy + m.energyStart),
      alive: true,
      phase: 'idle',
      t: 0,
      tgt: -1,
      castTgt: -1,
      ps: RANK_ABILITY[s.rank] * (1 + m.apPct / 100),
      stun: 0,
      immStun: 0,
      root: 0,
      immRoot: 0,
      slow: 0,
      slowPct: 0,
      expose: 0,
      exposePct: 0,
      mark: [0, 0],
      real: !owner,
      owner: owner ? owner.idx : -1,
      ttl: 0,
      lastUsed: false,
      base: d,
      fdef: d,
      hero: !owner && FORMS ? (d.hero ?? null) : null,
      form: 0,
      res: 0,
      hp0: hp,
      atk0: atk,
      m0: m,
      pair: -1,
      bond: 0,
      merged: false,
      fused: false,
      od: 0,
      pend: -1,
      dirty: false,
      brandT: 0,
      brandSrc: -1,
      brandRaw: 0,
    };
    units.push(u);
    tally[s.uid] = { dealt: 0, taken: 0, healed: 0, kills: 0, casts: 0 };
    return u;
  };
  for (const s of [...specs].sort((a, b) => a.uid - b.uid)) {
    const d = defOf(s.def);
    if (!d) throw new Error(`unknown unit ${s.def}`);
    mk(s, d, null);
  }
  const occ = new Int16Array(CELLS).fill(-1);
  for (const u of units) {
    if (occ[u.cell] !== -1) throw new Error(`cell ${u.cell} occupied twice`);
    occ[u.cell] = u.idx;
  }
  const markPct: [number, number] = [0, 0];
  for (const u of units) markPct[u.side] = Math.max(markPct[u.side], u.m.markPct);
  let tick = 0;
  const ev = (kind: EvKind, p: Partial<BEvent>) => {
    events.push({
      seq: events.length,
      tick,
      kind,
      actor: -1,
      target: -1,
      from: -1,
      to: -1,
      cell: -1,
      amount: 0,
      absorbed: 0,
      hp: 0,
      energy: 0,
      ability: '',
      dur: 0,
      ...p,
    });
  };
  /** on the board and targetable: a familiar riding inside its hero is alive but absent */
  const pr = (o: U) => o.alive && !o.merged;
  const enemies = (u: U) => units.filter(o => pr(o) && o.side !== u.side);
  const allies = (u: U) => units.filter(o => pr(o) && o.side === u.side);
  const credit = (u: U) => (u.real ? u.uid : units[u.owner].uid);
  const adjAllies = (u: U) =>
    neighbors(u.cell)
      .map(c => occ[c])
      .filter(i => i >= 0 && pr(units[i]) && units[i].side === u.side && i !== u.idx)
      .map(i => units[i]);
  const nearest = (u: U, list: U[], from = u.cell): U | null => {
    let best = 99,
      c: U[] = [];
    for (const o of list) {
      const d = distance(from, o.cell);
      if (d < best) {
        best = d;
        c = [o];
      } else if (d === best) c.push(o);
    }
    return c.length ? (c.length === 1 ? c[0] : c[rng.int(c.length)]) : null;
  };
  const slowMul = (u: U) => (u.slow > 0 ? 1 + u.slowPct / 100 : 1);
  const recoverFor = (u: U, base: number) => minTicks(base * (1 - u.m.recoverPct / 100 - (u.od > 0 ? OD_RECOVER : 0)) * slowMul(u));
  const stepFor = (u: U) => minTicks(u.d.move * (100 / (100 + u.m.speedPct)) * slowMul(u));

  /** Resonance (heroes) and Bond (matched pair) only ever grow from real combat events routed through here, and only while both partners are on the board */
  const gainRes = (u: U, n: number) => {
    if (!u.hero || !pr(u) || u.res >= 100 || n <= 0) return;
    u.res = Math.min(100, u.res + n);
    u.dirty = true;
  };
  const gainBond = (u: U, n: number) => {
    const h = u.hero ? u : u.pair >= 0 ? units[u.pair] : null,
      f = h && h.pair >= 0 ? units[h.pair] : null;
    if (!h || !f || h.fused || h.bond >= BOND.full || !pr(h) || !pr(f) || (u !== h && u !== f)) return;
    h.bond = Math.min(BOND.full, h.bond + n);
    h.dirty = true;
  };
  const shield = (src: U, dst: U, amount: number, sup = false) => {
    const a = Math.floor(amount * (sup ? 1 + src.m.support / 100 : 1)),
      n = Math.max(0, Math.min(a, Math.floor(dst.max / 2) - dst.shield));
    if (n <= 0) return;
    dst.shield += n;
    dst.shieldT = SHIELD_LIFE;
    ev('shield', { actor: src.uid, target: dst.uid, cell: dst.cell, amount: n, hp: dst.hp });
  };
  const heal = (src: U, dst: U, amount: number, sup = false) => {
    const a = Math.floor(amount * (sup ? 1 + src.m.support / 100 : 1)),
      n = Math.max(0, Math.min(a, dst.max - dst.hp));
    if (n <= 0) return;
    dst.hp += n;
    tally[credit(src)].healed += n;
    ev('heal', { actor: src.uid, target: dst.uid, cell: dst.cell, amount: n, hp: dst.hp, energy: dst.energy });
  };
  const giveEnergy = (src: U, dst: U, n: number) => {
    const g = Math.min(100 - dst.energy, n);
    if (g <= 0) return;
    dst.energy += g;
    ev('energy', { actor: src.uid, target: dst.uid, cell: dst.cell, amount: g, energy: dst.energy });
  };
  const deal = (src: U, dst: U, raw: number, a: { ability?: string; pierce?: number; basic?: boolean }) => {
    const pierce = Math.min(0.9, (a.pierce ?? 0) + src.m.pierce / 100),
      adj = adjAllies(dst);
    let def =
      (src.d.type === 'phys' ? dst.armor : dst.resist) +
      Math.min(
        30,
        adj.reduce((s, o) => s + o.m.auraArmor, 0),
      );
    if (dst.expose > 0) def *= 1 - dst.exposePct / 100;
    def *= 1 - pierce;
    let r =
      raw *
      (1 +
        Math.min(
          20,
          adjAllies(src).reduce((s, o) => s + o.m.auraAtk, 0),
        ) /
          100) *
      (src.od > 0 ? OD_ATK : 1);
    if (distance(src.cell, dst.cell) >= 3) r *= 1 + src.m.farPct / 100;
    if (dst.hp < dst.max / 2) r *= 1 + src.m.lowPct / 100;
    if (markPct[src.side] > 0 && dst.mark[src.side] > 0) r *= 1 + markPct[src.side] / 100;
    if (tick > SURGE_FROM) r *= 1 + ((tick - SURGE_FROM) / 100) * SURGE_PER_100;
    let total = Math.max(1, Math.floor((r * 100) / (100 + def)));
    if (dst.m.adjDR > 0 && adj.length) total = Math.max(1, Math.floor((total * (100 - dst.m.adjDR)) / 100));
    const soak = Math.min(dst.shield, total);
    dst.shield -= soak;
    dst.hp -= total - soak;
    lastHit.set(dst.uid, credit(src));
    tally[credit(src)].dealt += total;
    tally[dst.uid].taken += total;
    if (a.basic) src.energy = Math.min(100, src.energy + 10 + src.m.energyHit);
    dst.energy = Math.min(100, dst.energy + 5);
    if (a.basic) {
      gainRes(src, RES.hit);
      gainBond(src, src.hero ? BOND.heroHit : BOND.famHit);
    }
    if (dst.hero) gainRes(dst, Math.min(RES.takenCap, (total / dst.max) * 100 * RES.taken));
    ev('hit', {
      actor: src.uid,
      target: dst.uid,
      cell: dst.cell,
      amount: total,
      absorbed: soak,
      hp: Math.max(0, dst.hp),
      energy: dst.energy,
      ability: a.ability ?? '',
    });
    if (src.m.lifesteal > 0 && src.alive) heal(src, src, (total * src.m.lifesteal) / 100);
    if (src.real && src.m.markPct > 0 && dst.mark[src.side] === 0 && units.filter(o => o.alive && o.mark[src.side] > 0).length < MARK_CAP) {
      dst.mark[src.side] = MARK_TICKS;
      ev('status', { actor: src.uid, target: dst.uid, cell: dst.cell, ability: 'mark', dur: MARK_TICKS });
    }
    if (dst.m.lastStand > 0 && !dst.lastUsed && dst.hp > 0 && dst.hp < dst.max * 0.35) {
      dst.lastUsed = true;
      shield(dst, dst, (dst.max * dst.m.lastStand) / 100);
    }
  };
  const interrupt = (u: U) => {
    if (u.phase === 'windup') {
      u.phase = 'idle';
      u.t = 0;
      ev('interrupt', { actor: u.uid, cell: u.cell });
    }
  };
  const applyStatus = (src: U, dst: U, s: Status) => {
    if (s.kind === 'stun') {
      if (dst.stun > 0) dst.stun = Math.max(dst.stun, s.ticks);
      else if (dst.immStun > 0) return;
      else dst.stun = s.ticks;
      interrupt(dst);
      ev('stun', { actor: src.uid, target: dst.uid, cell: dst.cell, dur: s.ticks });
      return;
    }
    if (s.kind === 'root') {
      if (dst.root > 0) dst.root = Math.max(dst.root, s.ticks);
      else if (dst.immRoot > 0) return;
      else dst.root = s.ticks;
    } else if (s.kind === 'slow') {
      dst.slow = Math.max(dst.slow, s.ticks);
      dst.slowPct = Math.max(dst.slowPct, s.pct ?? 0);
    } else {
      dst.expose = Math.max(dst.expose, s.ticks);
      dst.exposePct = Math.max(dst.exposePct, s.pct ?? 0);
    }
    ev('status', { actor: src.uid, target: dst.uid, cell: dst.cell, ability: s.kind, dur: s.ticks, amount: s.pct ?? 0 });
  };
  const freeAround = (cell: number) => neighbors(cell).filter(c => occ[c] === -1);

  /* ---------------------------------------------------------------- abilities */
  const woundedAlly = (u: U, within: number, strict: boolean): U | null => {
    let best: U | null = null,
      f = strict ? 1 : 2;
    for (const o of allies(u)) {
      const r = o.hp / o.max;
      if (r < f - 1e-9 && distance(u.cell, o.cell) <= within) {
        f = r;
        best = o;
      }
    }
    return best;
  };
  /** where a unit is or is about to be (a step reserves its destination) */
  const spot = (o: U) => (o.dest >= 0 ? o.dest : o.cell);
  const dashTarget = (u: U, ab: Ability): U | null => {
    const p = ab.p,
      list = enemies(u).filter(
        o => distance(u.cell, spot(o)) <= (p.radius ?? 5) && (distance(u.cell, spot(o)) === 1 || freeAround(spot(o)).length > 0),
      );
    if (!list.length) return null;
    return list.sort(
      (a, b) =>
        (p.mode === 'strongest' ? b.atk - a.atk : a.hp - b.hp) || distance(u.cell, spot(a)) - distance(u.cell, spot(b)) || a.uid - b.uid,
    )[0];
  };
  /** the ability's target for this decision, or null when casting now would do nothing */
  const castTarget = (u: U, tgt: U): U | null => {
    const ab = u.d.ability,
      p = ab.p,
      inRange = distance(u.cell, tgt.cell) <= u.d.range;
    switch (ab.family) {
      case 'strike':
      case 'bolt':
      case 'knock':
        return inRange ? tgt : null;
      case 'brand':
        return inRange && tgt.brandT <= 0 ? tgt : null;
      case 'volley':
        return enemies(u).some(o => distance(u.cell, o.cell) <= u.d.range) ? tgt : null;
      case 'spin':
        return enemies(u).some(o => distance(u.cell, o.cell) === 1) ? u : null;
      case 'root':
      case 'expose':
      case 'burst':
      case 'zone':
        if (p.center === 'self') return enemies(u).some(o => distance(u.cell, o.cell) <= (p.radius ?? 1)) ? u : null;
        return inRange ? tgt : null;
      case 'dash':
        return dashTarget(u, ab);
      case 'shield':
        return p.mode === 'ally' ? woundedAlly(u, 4, false) : u;
      case 'heal':
        return p.mode === 'area'
          ? allies(u).some(o => o.hp < o.max && distance(u.cell, o.cell) <= (p.radius ?? 2))
            ? u
            : null
          : woundedAlly(u, 4, true);
      case 'energize':
        return allies(u).some(o => o !== u && o.energy < 100 && distance(u.cell, o.cell) <= (p.radius ?? 3)) ? u : null;
      case 'summon':
        return units.filter(o => o.alive && o.owner === u.idx).length < (p.cap ?? 2) && freeAround(u.cell).length > 0 ? u : null;
    }
  };
  const spawnSummon = (u: U, id: string, ttl: number, cell: number) => {
    const sd = SUMMONS[id],
      uid = SUMMON_UID + summonSeq++,
      s = mk({ uid, def: id, rank: 1, side: u.side, cell }, sd, u);
    s.ttl = ttl;
    s.energy = 0;
    occ[cell] = s.idx;
    ev('summon', { actor: uid, target: u.uid, cell, hp: s.hp, amount: s.max, ability: id, dur: ttl });
    return s;
  };
  const pushed = (u: U, tgt: U, n: number) => {
    for (let i = 0; i < n; i++) {
      if (tgt.dest >= 0 || !tgt.alive) return;
      const d0 = distance(u.cell, tgt.cell);
      const opts = neighbors(tgt.cell)
        .filter(c => occ[c] === -1 && distance(u.cell, c) > d0)
        .sort((a, b) => distance(u.cell, b) - distance(u.cell, a) || a - b);
      if (!opts.length) return;
      const to = opts[0],
        from = tgt.cell;
      occ[from] = -1;
      occ[to] = tgt.idx;
      tgt.cell = to;
      interrupt(tgt);
      ev('knock', { actor: u.uid, target: tgt.uid, from, to, cell: to });
    }
  };
  const effect = (u: U, ab: Ability, tgt: U): boolean => {
    const p = ab.p,
      pw = (ab.power * u.ps) / 100,
      raw = u.atk * pw,
      id = ab.id;
    const st = (o: U) => {
      if (p.status && o.alive) applyStatus(u, o, p.status);
    };
    switch (ab.family) {
      case 'strike': {
        for (let i = 0; i < (p.hits ?? 1); i++) deal(u, tgt, raw, { ability: id });
        if (p.splash)
          for (const n of enemies(u)) if (n !== tgt && distance(n.cell, tgt.cell) === 1) deal(u, n, raw * p.splash, { ability: id });
        return true;
      }
      case 'spin': {
        const hit = enemies(u).filter(o => distance(o.cell, u.cell) === 1);
        if (!hit.length) return false;
        for (const n of hit) {
          deal(u, n, raw, { ability: id });
          st(n);
        }
        if (p.selfHeal) heal(u, u, (u.max * p.selfHeal * RANK_ABILITY[u.rank]) / 100);
        return true;
      }
      case 'bolt':
        deal(u, tgt, raw, { ability: id, pierce: p.pierce });
        return true;
      case 'brand': {
        if (tgt.brandT > 0 || units.filter(o => o.alive && o.brandT > 0 && o.brandSrc === u.idx).length >= 2) return false;
        deal(u, tgt, raw * 0.5, { ability: id });
        if (tgt.alive && tgt.hp > 0) {
          tgt.brandT = BRAND_TICKS;
          tgt.brandSrc = u.idx;
          tgt.brandRaw = raw * 0.9;
          ev('status', { actor: u.uid, target: tgt.uid, cell: tgt.cell, ability: 'brand', dur: BRAND_TICKS });
        }
        return true;
      }
      case 'volley': {
        const list = enemies(u)
          .filter(o => distance(u.cell, o.cell) <= u.d.range)
          .sort((a, b) => distance(u.cell, a.cell) - distance(u.cell, b.cell) || a.uid - b.uid)
          .slice(0, p.n ?? 3);
        for (const o of list) deal(u, o, raw, { ability: id });
        return list.length > 0;
      }
      case 'burst': {
        const c = p.center === 'self' ? u.cell : tgt.cell,
          hit = enemies(u).filter(o => distance(o.cell, c) <= (p.radius ?? 1));
        if (!hit.length) return false;
        for (const o of hit) {
          deal(u, o, o === tgt || p.center === 'self' ? raw : raw * (p.splash ?? 0.6), { ability: id });
          st(o);
        }
        return true;
      }
      case 'shield': {
        if (p.mode === 'area') {
          for (const o of allies(u).filter(a => distance(a.cell, u.cell) <= (p.radius ?? 3)))
            shield(u, o, (o.max * pw * (o === u ? 1.4 : (p.side ?? 1))) / 1, true);
          return true;
        }
        const c = p.mode === 'ally' ? tgt : u;
        shield(u, c, c.max * pw, true);
        for (const o of adjAllies(c)) shield(u, o, o.max * pw * (p.side ?? 0.6), true);
        return true;
      }
      case 'heal': {
        if (p.mode === 'area') {
          let any = false;
          for (const o of allies(u).filter(a => a.hp < a.max && distance(a.cell, u.cell) <= (p.radius ?? 2))) {
            heal(u, o, o.max * pw, true);
            any = true;
          }
          return any;
        }
        heal(u, tgt, tgt.max * pw, true);
        if (p.energy) giveEnergy(u, tgt, Math.floor(p.energy * (1 + u.m.support / 100)));
        return true;
      }
      case 'root': {
        if (p.center === 'self') {
          const hit = enemies(u).filter(o => distance(o.cell, u.cell) <= (p.radius ?? 1));
          if (!hit.length) return false;
          for (const o of hit) {
            deal(u, o, raw, { ability: id });
            st(o);
          }
          return true;
        }
        deal(u, tgt, raw, { ability: id });
        st(tgt);
        if (p.splash) {
          const o = nearest(
            u,
            enemies(u).filter(x => x !== tgt),
            tgt.cell,
          );
          if (o) deal(u, o, raw * p.splash, { ability: id });
        }
        return true;
      }
      case 'knock':
        deal(u, tgt, raw, { ability: id });
        pushed(u, tgt, p.push ?? 1);
        return true;
      case 'expose': {
        if (p.center === 'self') {
          const hit = enemies(u).filter(o => distance(o.cell, u.cell) <= (p.radius ?? 2));
          if (!hit.length) return false;
          for (const o of hit) {
            deal(u, o, raw, { ability: id });
            st(o);
          }
          return true;
        }
        deal(u, tgt, raw, { ability: id });
        st(tgt);
        return true;
      }
      case 'zone': {
        const c = p.center === 'self' ? u.cell : tgt.cell;
        for (let i = zones.length - 1; i >= 0; i--) if (zones[i].owner === u.idx) zones.splice(i, 1);
        zones.push({
          owner: u.idx,
          side: u.side,
          cell: c,
          radius: p.radius ?? 1,
          left: p.pulses ?? 3,
          next: tick + (p.gap ?? 10),
          gap: p.gap ?? 10,
          raw,
          status: p.status,
          type: u.d.type,
          ability: id,
        });
        ev('zone', { actor: u.uid, cell: c, amount: p.radius ?? 1, dur: (p.pulses ?? 3) * (p.gap ?? 10), ability: id });
        return true;
      }
      case 'dash': {
        const t = dashTarget(u, ab);
        if (!t) return false;
        let to = u.cell;
        if (distance(u.cell, spot(t)) > 1) {
          const c = freeAround(spot(t)).sort((a, b) => distance(u.cell, a) - distance(u.cell, b) || a - b)[0];
          if (c === undefined) return false;
          to = c;
        }
        if (to !== u.cell) {
          const from = u.cell;
          occ[from] = -1;
          occ[to] = u.idx;
          u.cell = to;
          ev('dash', { actor: u.uid, target: t.uid, from, to, cell: to, ability: id });
        }
        u.tgt = t.idx;
        deal(u, t, raw, { ability: id });
        return true;
      }
      case 'summon': {
        const have = units.filter(o => o.alive && o.owner === u.idx).length;
        let n = 0;
        for (let i = 0; i < (p.count ?? 1) && have + n < (p.cap ?? 2); i++) {
          const c = freeAround(u.cell)[0];
          if (c === undefined) break;
          spawnSummon(u, p.summon!, p.ttl ?? 160, c);
          n++;
        }
        return n > 0;
      }
      case 'energize': {
        const list = allies(u)
          .filter(o => o !== u && o.energy < 100 && distance(u.cell, o.cell) <= (p.radius ?? 3))
          .sort((a, b) => a.energy - b.energy || a.uid - b.uid)
          .slice(0, p.n ?? 2);
        for (const o of list) giveEnergy(u, o, Math.floor(p.energy! * RANK_ABILITY[u.rank] * (1 + u.m.support / 100)));
        return list.length > 0;
      }
    }
  };

  /* ---------------------------------------------------------------- movement */
  const stepToward = (u: U, tgt: U): number => {
    const goal = (c: number) => distance(c, tgt.cell) <= u.d.range;
    const prev = new Int16Array(CELLS).fill(-2);
    prev[u.cell] = -1;
    const q = [u.cell];
    for (let h = 0; h < q.length; h++) {
      const c = q[h];
      if (c !== u.cell && goal(c)) {
        let s = c;
        while (prev[s] !== u.cell) s = prev[s];
        return s;
      }
      for (const n of neighbors(c))
        if (prev[n] === -2 && occ[n] === -1) {
          prev[n] = c;
          q.push(n);
        }
    }
    let best = -1,
      bd = distance(u.cell, tgt.cell);
    for (const n of neighbors(u.cell))
      if (occ[n] === -1) {
        const d = distance(n, tgt.cell);
        if (d < bd) {
          bd = d;
          best = n;
        }
      }
    return best;
  };
  const kill = (u: U, ev0: EvKind) => {
    u.alive = false;
    occ[u.cell] = -1;
    if (u.dest >= 0) {
      occ[u.dest] = -1;
      u.dest = -1;
    }
    u.phase = 'idle';
    const killer = lastHit.get(u.uid) ?? -1;
    if (ev0 === 'death') {
      if (killer >= 0 && tally[killer]) tally[killer].kills++;
      ev('death', { actor: u.uid, target: killer, cell: u.cell });
    } else ev('expire', { actor: u.uid, cell: u.cell });
  };
  const sweepDeaths = (): void => {
    for (const u of units) if (u.alive && u.hp <= 0) kill(u, 'death');
    for (const u of units) if (u.alive && !u.real && (!units[u.owner].alive || u.ttl <= 0)) kill(u, 'expire');
  };
  const pickTarget = (u: U): U | null => {
    const foes = enemies(u).filter(o => o.hp > 0),
      cur = u.tgt >= 0 && pr(units[u.tgt]) && units[u.tgt].hp > 0 ? units[u.tgt] : null,
      pol = u.d.target;
    if (pol === 'nearest') {
      if (cur && distance(u.cell, cur.cell) <= u.d.range) return cur;
      return nearest(u, foes);
    }
    if (cur) return cur;
    if (!foes.length) return null;
    return [...foes].sort(
      (a, b) =>
        (pol === 'weakest' ? a.hp - b.hp : pol === 'strongest' ? b.atk - a.atk : distance(u.cell, b.cell) - distance(u.cell, a.cell)) ||
        distance(u.cell, a.cell) - distance(u.cell, b.cell) ||
        a.uid - b.uid,
    )[0];
  };

  /* ---------------------------------------------------------------- the fight */
  /* ---------------------------------------------------------------- forms, Bond and Overdrive (B58) */
  const applyForm = (u: U, to: number) => {
    const fd = formOf(u.hero!, to),
      old = u.max;
    u.form = to;
    u.fdef = formUnit(u.base, fd);
    if (u.od <= 0) u.d = u.fdef;
    u.m = clampMods(addMods(u.m0, fd.mods ?? {}));
    u.max = Math.max(1, Math.floor(u.hp0 * fd.hpMul));
    u.atk = Math.floor(u.atk0 * fd.atkMul);
    u.hp = Math.max(1, Math.min(u.max, Math.round((u.hp * u.max) / old)));
    u.armor = u.fdef.armor + u.m.armor;
    u.resist = u.fdef.resist + u.m.resist;
  };
  const transform = (u: U) => {
    const to = u.form + 1;
    applyForm(u, to);
    u.phase = 'transform';
    u.t = FORM_TICKS;
    u.tgt = -1;
    u.castTgt = -1;
    ev('form', {
      actor: u.uid,
      cell: u.cell,
      amount: to,
      hp: u.hp,
      to: u.max,
      energy: u.energy,
      dur: FORM_TICKS,
      ability: formOf(u.hero!, to).id,
    });
  };
  if (FORMS)
    for (const side of [0, 1] as const) {
      const fams = units.filter(f => f.real && f.side === side && f.d.familiar);
      for (const h of units.filter(x => x.real && x.side === side && x.hero)) {
        const f = fams.find(x => x.pair < 0 && x.d.familiar === FAM_OF[h.hero!]);
        if (f) {
          h.pair = f.idx;
          f.pair = h.idx;
        }
      }
    }
  for (const u of units) ev('spawn', { actor: u.uid, cell: u.cell, hp: u.hp, energy: u.energy, amount: u.max });
  if (FORMS)
    for (const u of units)
      if (u.hero) {
        const f0 = Math.min(FORM_COUNT[u.hero] - 1, opts.form0?.[u.uid] ?? 0);
        if (f0 > 0) {
          applyForm(u, f0);
          u.res = Math.max(u.res, HERO_FORMS[u.hero][f0].need);
          ev('form', {
            actor: u.uid,
            cell: u.cell,
            amount: f0,
            hp: u.hp,
            to: u.max,
            energy: u.energy,
            dur: 0,
            ability: formOf(u.hero, f0).id,
          });
        }
        u.res = Math.max(u.res, opts.res0?.[u.uid] ?? 0);
        u.bond = Math.min(BOND.full, opts.bond0?.[u.uid] ?? 0);
      }
  const canFuse = (u: U) =>
    !!u.hero && u.form === FORM_COUNT[u.hero] - 1 && !u.fused && u.bond >= BOND.full && u.pair >= 0 && pr(u) && pr(units[u.pair]);
  const fuse = (u: U) => {
    const f = units[u.pair];
    f.merged = true;
    occ[f.cell] = -1;
    if (f.dest >= 0) {
      occ[f.dest] = -1;
      f.dest = -1;
    }
    f.phase = 'idle';
    f.t = 0;
    f.tgt = -1;
    f.castTgt = -1;
    f.brandT = 0;
    f.pend = -1;
    u.fused = true;
    u.od = tick + OD_TICKS;
    u.d = odUnit(u.fdef, u.hero!);
    u.energy = 100;
    u.phase = 'transform';
    u.t = ARRIVE_TICKS;
    u.tgt = -1;
    u.castTgt = -1;
    u.dirty = true;
    ev('merge', {
      actor: f.uid,
      target: u.uid,
      cell: f.cell,
      to: u.cell,
      hp: f.hp,
      energy: u.energy,
      dur: OD_TICKS,
      ability: OVERDRIVE[u.hero!].ability.id,
    });
  };
  const endOd = (u: U) => {
    u.od = 0;
    u.d = u.fdef;
    const f = u.pair >= 0 ? units[u.pair] : null;
    if (f && f.merged && f.pend === -1) f.pend = tick;
  };
  /** the familiar steps out at the nearest free cell (distance, then cell id); a blocked return retries until REFORM_WAIT, then the familiar stays out for the round */
  const processReforms = () => {
    for (const f of units) {
      if (!f.alive || !f.merged || f.pair < 0 || f.pend === -2) continue;
      const h = units[f.pair];
      if (f.pend === -1 && !h.alive) f.pend = tick;
      if (f.pend < 0) continue;
      const cands: number[] = [];
      for (let c = 0; c < CELLS; c++) if (occ[c] === -1 && distance(h.cell, c) <= 3) cands.push(c);
      cands.sort((a, b) => distance(h.cell, a) - distance(h.cell, b) || a - b);
      if (cands.length) {
        const c = cands[0];
        f.cell = c;
        occ[c] = f.idx;
        f.merged = false;
        f.phase = 'idle';
        f.t = 0;
        f.pend = -1;
        ev('reform', { actor: f.uid, target: h.uid, cell: c, hp: f.hp, energy: f.energy, ability: h.alive ? 'return' : 'eject' });
      } else if (tick - f.pend >= REFORM_WAIT) {
        f.pend = -2;
        ev('reform', { actor: f.uid, target: h.uid, cell: -1, hp: f.hp, ability: 'absent' });
      }
    }
  };
  const detonate = (u: U) => {
    const src = units[u.brandSrc];
    u.brandT = 0;
    if (!pr(u) || u.hp <= 0 || !src) return;
    ev('zone', { actor: src.uid, cell: u.cell, amount: 1, dur: 4, ability: 'ash_brand' });
    for (const o of [u, ...units.filter(x => pr(x) && x.side === u.side && x !== u && distance(x.cell, u.cell) === 1)])
      deal(src, o, u.brandRaw * (o === u ? 1 : 0.6), { ability: 'ash_brand' });
  };
  for (const u of units) if (u.m.shieldStart > 0) shield(u, u, (u.max * u.m.shieldStart) / 100);
  const realAlive = (side: 0 | 1) => units.filter(u => pr(u) && u.real && u.side === side).length;
  let winner: 0 | 1 | null = null,
    reason: BattleResult['reason'] = 'cap',
    ended = false;
  while (tick < CAP_TICKS && !ended) {
    tick++;
    for (const z of zones)
      if (z.left > 0 && tick >= z.next) {
        z.left--;
        z.next += z.gap;
        const o = units[z.owner];
        for (const f of units.filter(x => pr(x) && x.side !== z.side && distance(x.cell, z.cell) <= z.radius)) {
          if (o.alive) deal(o, f, z.raw, { ability: z.ability });
          if (z.status && f.alive) applyStatus(o, f, z.status);
        }
      }
    for (const u of units) {
      if (!u.alive || u.merged) continue;
      if (u.od > 0 && tick >= u.od) endOd(u);
      if (u.brandT > 0 && --u.brandT === 0) detonate(u);
      if (u.stun > 0 && --u.stun === 0) u.immStun = STUN_IMM;
      else if (u.immStun > 0 && u.stun === 0) u.immStun--;
      if (u.root > 0 && --u.root === 0) u.immRoot = STUN_IMM;
      else if (u.immRoot > 0 && u.root === 0) u.immRoot--;
      if (u.slow > 0) u.slow--;
      if (u.expose > 0) u.expose--;
      if (u.mark[0] > 0) u.mark[0]--;
      if (u.mark[1] > 0) u.mark[1]--;
      if (u.ttl > 0) u.ttl--;
      if (u.shield > 0 && --u.shieldT <= 0) {
        ev('shield', { actor: u.uid, target: u.uid, cell: u.cell, amount: -u.shield, hp: u.hp });
        u.shield = 0;
      }
      if (u.m.regen > 0 && tick % 20 === 0 && u.hp > 0) heal(u, u, Math.max(1, (u.max * u.m.regen) / 100));
      if (u.phase === 'idle') continue;
      if (u.phase === 'move') {
        if (--u.t <= 0) {
          occ[u.cell] = -1;
          u.cell = u.dest;
          u.dest = -1;
          u.phase = 'idle';
        }
        continue;
      }
      if (--u.t > 0) continue;
      if (u.phase === 'windup') {
        const tg = u.tgt >= 0 ? units[u.tgt] : null;
        if (tg && pr(tg) && distance(u.cell, tg.cell) <= u.d.range) deal(u, tg, u.atk, { basic: true });
        else ev('miss', { actor: u.uid, target: tg?.uid ?? -1, cell: u.cell });
        u.phase = 'recover';
        u.t = recoverFor(u, u.d.recover);
      } else if (u.phase === 'cast') {
        const ab = u.d.ability;
        let tg = u.castTgt >= 0 ? units[u.castTgt] : null;
        if (!tg || !pr(tg)) tg = castTarget(u, pickTarget(u) ?? u);
        const done = tg ? effect(u, ab, tg) : false;
        if (!done) ev('miss', { actor: u.uid, ability: ab.id, cell: u.cell });
        else {
          gainRes(u, RES.cast);
          gainBond(u, u.hero ? BOND.heroCast : BOND.famCast);
        }
        u.phase = 'recover';
        u.t = recoverFor(u, ab.recover);
      } else if (u.phase === 'recover' || u.phase === 'transform') u.phase = 'idle';
    }
    for (const u of units) {
      if (!u.alive || u.merged || u.hp <= 0 || u.phase !== 'idle' || u.stun > 0) continue;
      if (u.hero) {
        const nx = HERO_FORMS[u.hero][u.form + 1];
        if (nx && u.res >= nx.need) {
          transform(u);
          continue;
        }
        if (canFuse(u)) {
          fuse(u);
          continue;
        }
      }
      const tg = pickTarget(u);
      u.tgt = tg ? tg.idx : -1;
      if (!tg) continue;
      if (u.energy >= 100 && u.real) {
        const ct = castTarget(u, tg);
        if (ct) {
          u.energy = 0;
          u.castTgt = ct.idx;
          u.phase = 'cast';
          u.t = u.d.ability.windup;
          tally[u.uid].casts++;
          ev('cast', { actor: u.uid, target: ct.uid, cell: u.cell, ability: u.d.ability.id, dur: u.t, energy: 0 });
          continue;
        }
      }
      if (distance(u.cell, tg.cell) <= u.d.range) {
        u.phase = 'windup';
        u.t = u.d.windup;
        ev('attack', { actor: u.uid, target: tg.uid, cell: u.cell, dur: u.t });
        continue;
      }
      if (u.root > 0) {
        u.phase = 'recover';
        u.t = BLOCK_WAIT;
        continue;
      }
      const step = stepToward(u, tg);
      if (step >= 0) {
        occ[step] = u.idx;
        u.dest = step;
        u.phase = 'move';
        u.t = stepFor(u);
        ev('move', { actor: u.uid, from: u.cell, to: step, cell: u.cell, dur: u.t });
      } else {
        u.phase = 'recover';
        u.t = BLOCK_WAIT;
        stalls++;
      }
    }
    sweepDeaths();
    processReforms();
    for (const u of units)
      if (u.dirty) {
        u.dirty = false;
        ev('charge', { actor: u.uid, target: u.pair >= 0 ? units[u.pair].uid : -1, amount: u.res, dur: u.bond });
      }
    const a = realAlive(0),
      b = realAlive(1);
    if (a === 0 || b === 0) {
      ended = true;
      reason = a === 0 && b === 0 ? 'draw' : 'wipe';
      winner = a === 0 && b === 0 ? null : a > 0 ? 0 : 1;
    }
  }
  const hpLeft: [number, number] = [0, 0],
    count: [number, number] = [0, 0],
    hpReal: [number, number] = [0, 0];
  for (const u of units) if (u.real) hpReal[u.side] += u.max;
  for (const u of units)
    if (pr(u) && u.real) {
      hpLeft[u.side] += Math.max(0, u.hp);
      count[u.side]++;
    }
  if (!ended) {
    const fa = hpReal[0] ? hpLeft[0] / hpReal[0] : 0,
      fb = hpReal[1] ? hpLeft[1] / hpReal[1] : 0;
    winner = fa > fb + 1e-9 ? 0 : fb > fa + 1e-9 ? 1 : count[0] > count[1] ? 0 : count[1] > count[0] ? 1 : null;
    reason = winner === null ? 'draw' : 'cap';
  }
  ev('end', { amount: winner === null ? -1 : winner, ability: reason });
  let h = hash32(seed, specs.length);
  for (const e of events) h = hash32(h, e.tick, e.kind, e.actor, e.target, e.amount, e.hp, e.cell, e.to);
  return {
    winner,
    reason,
    ticks: tick,
    survivors: units.filter(u => pr(u) && u.real).map(u => u.uid),
    events,
    hash: h,
    tally,
    hpLeft,
    hpStart: hpReal,
    stalls,
  };
}
