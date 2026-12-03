/** Deterministic auto-battle on the 7x8 board at 20 ticks per second. Pure: it takes unit specs and a seed, returns the full event log. Rules (policy, versioned with RULES_VERSION):
 *  - units act in ascending uid order; damage lands immediately but deaths are swept at the end of the tick, so same-tick hits are simultaneous and nobody dies twice;
 *  - movement reserves the destination cell when it starts, so units never overlap; a blocked unit steps toward the target or waits a few ticks;
 *  - basic attack = windup, impact check (target alive and still in range, else a miss), recovery; energy +10 per hit dealt, +5 per hit taken, cast at 100 when the ability has a valid target;
 *  - mitigation damage*100/(100+defence), minimum 1, shield first; shields last the fight and are capped at half of max HP;
 *  - the fight ends when a side has no living units or at 30 logical seconds (survivor HP fraction, then survivor count, else a draw). */
import { RANK_ABILITY, RANK_STAT, UNIT, type Ability, type UnitDef } from '../content/units';
import { Rng, hash32 } from './rng';
import { CELLS, distance, neighbors } from './hex';

export const TICK_HZ = 20, CAP_TICKS = 600, RULES_VERSION = 'cv-0.1';
export interface BattleSpec { uid: number; def: string; rank: 1 | 2 | 3; side: 0 | 1; cell: number }
export type EvKind = 'spawn' | 'move' | 'attack' | 'hit' | 'miss' | 'cast' | 'heal' | 'shield' | 'stun' | 'interrupt' | 'death' | 'end';
export interface BEvent { seq: number; tick: number; kind: EvKind; actor: number; target: number; from: number; to: number; cell: number; amount: number; absorbed: number; hp: number; energy: number; ability: string; dur: number }
export interface Tally { dealt: number; taken: number; healed: number; kills: number }
export interface BattleResult { winner: 0 | 1 | null; reason: 'wipe' | 'cap' | 'draw'; ticks: number; survivors: number[]; events: BEvent[]; hash: number; tally: Record<number, Tally>; hpLeft: [number, number]; hpStart: [number, number] }

interface U {
  idx: number; uid: number; d: UnitDef; rank: 1 | 2 | 3; side: 0 | 1; cell: number; dest: number; max: number; hp: number; atk: number; shield: number; energy: number; alive: boolean;
  phase: 'idle' | 'move' | 'windup' | 'cast' | 'recover'; t: number; tgt: number; castTgt: number; stun: number; ps: number;
}
const STUN_TICKS = 30, BLOCK_WAIT = 4;

export function simulate(specs: readonly BattleSpec[], seed: number): BattleResult {
  const rng = new Rng(hash32(seed, 'battle')), events: BEvent[] = [], tally: Record<number, Tally> = {}, lastHit = new Map<number, number>();
  const units: U[] = [...specs].sort((a, b) => a.uid - b.uid).map((s, idx) => {
    const d = UNIT[s.def]; if (!d) throw new Error(`unknown unit ${s.def}`);
    const m = RANK_STAT[s.rank]; tally[s.uid] = { dealt: 0, taken: 0, healed: 0, kills: 0 };
    return { idx, uid: s.uid, d, rank: s.rank, side: s.side, cell: s.cell, dest: -1, max: Math.floor(d.hp * m), hp: Math.floor(d.hp * m), atk: Math.floor(d.atk * m), shield: 0, energy: d.energy, alive: true, phase: 'idle', t: 0, tgt: -1, castTgt: -1, stun: 0, ps: RANK_ABILITY[s.rank] };
  });
  const occ = new Int16Array(CELLS).fill(-1);
  for (const u of units) { if (occ[u.cell] !== -1) throw new Error(`cell ${u.cell} occupied twice`); occ[u.cell] = u.idx; }
  const hpStart: [number, number] = [0, 0]; for (const u of units) hpStart[u.side] += u.max;
  let tick = 0;
  const ev = (kind: EvKind, p: Partial<BEvent>) => { events.push({ seq: events.length, tick, kind, actor: -1, target: -1, from: -1, to: -1, cell: -1, amount: 0, absorbed: 0, hp: 0, energy: 0, ability: '', dur: 0, ...p }); };
  for (const u of units) ev('spawn', { actor: u.uid, cell: u.cell, hp: u.hp, energy: u.energy, amount: u.max });
  const enemies = (u: U) => units.filter(o => o.alive && o.side !== u.side);
  const allies = (u: U) => units.filter(o => o.alive && o.side === u.side);
  const nearest = (u: U, list: U[], from = u.cell): U | null => {
    let best = 99, c: U[] = []; for (const o of list) { const d = distance(from, o.cell); if (d < best) { best = d; c = [o]; } else if (d === best) c.push(o); }
    return c.length ? (c.length === 1 ? c[0] : c[rng.int(c.length)]) : null;
  };
  const deal = (src: U, dst: U, raw: number, a: { ability?: string; pierce?: number; basic?: boolean }) => {
    const def = (src.d.type === 'phys' ? dst.d.armor : dst.d.resist) * (1 - (a.pierce ?? 0));
    const total = Math.max(1, Math.floor((raw * 100) / (100 + def))), soak = Math.min(dst.shield, total);
    dst.shield -= soak; dst.hp -= total - soak; lastHit.set(dst.uid, src.uid); tally[src.uid].dealt += total; tally[dst.uid].taken += total;
    if (a.basic) src.energy = Math.min(100, src.energy + 10); dst.energy = Math.min(100, dst.energy + 5);
    ev('hit', { actor: src.uid, target: dst.uid, cell: dst.cell, amount: total, absorbed: soak, hp: Math.max(0, dst.hp), energy: dst.energy, ability: a.ability ?? '' });
  };
  const heal = (src: U, dst: U, amount: number) => {
    const n = Math.max(0, Math.min(Math.floor(amount), dst.max - dst.hp)); if (n <= 0) return; dst.hp += n; tally[src.uid].healed += n;
    ev('heal', { actor: src.uid, target: dst.uid, cell: dst.cell, amount: n, hp: dst.hp, energy: dst.energy });
  };
  const shield = (src: U, dst: U, amount: number) => {
    const n = Math.max(0, Math.min(Math.floor(amount), Math.floor(dst.max / 2) - dst.shield)); if (n <= 0) return; dst.shield += n;
    ev('shield', { actor: src.uid, target: dst.uid, cell: dst.cell, amount: n, hp: dst.hp });
  };
  const stun = (src: U, dst: U) => {
    dst.stun = Math.max(dst.stun, STUN_TICKS);
    if (dst.phase === 'windup' || dst.phase === 'cast') { dst.phase = 'idle'; dst.t = 0; ev('interrupt', { actor: dst.uid, cell: dst.cell }); }
    ev('stun', { actor: src.uid, target: dst.uid, cell: dst.cell, dur: STUN_TICKS });
  };

  /** the ability's target for this decision, or null when casting now would do nothing */
  const castTarget = (u: U, tgt: U): U | null => {
    const a = u.d.ability.id;
    if (a === 'chorus') { let best: U | null = null, f = 1; for (const o of allies(u)) { const r = o.hp / o.max; if (r < f - 1e-9 && distance(u.cell, o.cell) <= 4) { f = r; best = o; } } return best; }
    if (a === 'bulwark') return distance(u.cell, tgt.cell) <= 3 ? u : null;
    return distance(u.cell, tgt.cell) <= u.d.range ? tgt : null;
  };
  const effect = (u: U, ab: Ability, tgt: U | null) => {
    const p = (ab.power * u.ps) / 100;
    switch (ab.id) {
      case 'rupture': { if (!tgt) return; deal(u, tgt, u.atk * p, { ability: ab.id }); for (const n of enemies(u)) if (n !== tgt && distance(n.cell, tgt.cell) === 1) deal(u, n, u.atk * p * 0.5, { ability: ab.id }); return; }
      case 'cyclone': { let any = false; for (const n of enemies(u)) if (distance(n.cell, u.cell) === 1) { any = true; deal(u, n, u.atk * p, { ability: ab.id }); } if (any) heal(u, u, u.max * 0.08 * u.ps); return; }
      case 'beam': { if (tgt) deal(u, tgt, u.atk * p, { ability: ab.id, pierce: 0.5 }); return; }
      case 'rift': {
        if (!tgt) return; deal(u, tgt, u.atk * p, { ability: ab.id }); stun(u, tgt);
        const other = nearest(u, enemies(u).filter(o => o !== tgt), tgt.cell); if (other) deal(u, other, u.atk * p * 0.6, { ability: ab.id }); return;
      }
      case 'volley': { const list = enemies(u).filter(o => distance(u.cell, o.cell) <= u.d.range).sort((a, b) => distance(u.cell, a.cell) - distance(u.cell, b.cell) || a.uid - b.uid).slice(0, 3); for (const o of list) deal(u, o, u.atk * p, { ability: ab.id }); return; }
      case 'nova': { if (!tgt) return; deal(u, tgt, u.atk * p, { ability: ab.id }); for (const n of enemies(u)) if (n !== tgt && distance(n.cell, tgt.cell) === 1) deal(u, n, u.atk * p * 0.6, { ability: ab.id }); return; }
      case 'bulwark': { shield(u, u, u.max * p); for (const o of allies(u)) if (o !== u && distance(o.cell, u.cell) === 1) shield(u, o, u.max * p * 0.6); return; }
      case 'chorus': { if (!tgt) return; heal(u, tgt, tgt.max * p); tgt.energy = Math.min(100, tgt.energy + 25); return; }
    }
  };

  const stepToward = (u: U, tgt: U): number => {
    const goal = (c: number) => distance(c, tgt.cell) <= u.d.range;
    const prev = new Int16Array(CELLS).fill(-2); prev[u.cell] = -1; const q = [u.cell];
    for (let h = 0; h < q.length; h++) {
      const c = q[h]; if (c !== u.cell && goal(c)) { let s = c; while (prev[s] !== u.cell) s = prev[s]; return s; }
      for (const n of neighbors(c)) if (prev[n] === -2 && occ[n] === -1) { prev[n] = c; q.push(n); }
    }
    let best = -1, bd = distance(u.cell, tgt.cell);
    for (const n of neighbors(u.cell)) if (occ[n] === -1) { const d = distance(n, tgt.cell); if (d < bd) { bd = d; best = n; } }
    return best;
  };

  const sweepDeaths = (): void => {
    for (const u of units) if (u.alive && u.hp <= 0) {
      u.alive = false; occ[u.cell] = -1; if (u.dest >= 0) { occ[u.dest] = -1; u.dest = -1; } u.phase = 'idle';
      const killer = lastHit.get(u.uid) ?? -1; if (killer >= 0) tally[killer].kills++;
      ev('death', { actor: u.uid, target: killer, cell: u.cell });
    }
  };

  let winner: 0 | 1 | null = null, reason: BattleResult['reason'] = 'cap', ended = false;
  while (tick < CAP_TICKS && !ended) {
    tick++;
    for (const u of units) {
      if (!u.alive) continue;
      if (u.stun > 0) u.stun--;
      if (u.phase === 'idle') continue;
      if (u.phase === 'move') { if (--u.t <= 0) { occ[u.cell] = -1; u.cell = u.dest; u.dest = -1; u.phase = 'idle'; } continue; }
      if (--u.t > 0) continue;
      if (u.phase === 'windup') {
        const tg = u.tgt >= 0 ? units[u.tgt] : null;
        if (tg && tg.alive && distance(u.cell, tg.cell) <= u.d.range) { deal(u, tg, u.atk, { basic: true }); } else ev('miss', { actor: u.uid, target: tg?.uid ?? -1, cell: u.cell });
        u.phase = 'recover'; u.t = u.d.recover;
      } else if (u.phase === 'cast') {
        let tg = u.castTgt >= 0 ? units[u.castTgt] : null; const ab = u.d.ability;
        if (!tg || !tg.alive) tg = ab.id === 'bulwark' ? u : ab.id === 'chorus' ? castTarget(u, u) : nearest(u, enemies(u).filter(o => distance(u.cell, o.cell) <= u.d.range));
        if (tg) effect(u, ab, tg);
        else ev('miss', { actor: u.uid, ability: ab.id, cell: u.cell });
        u.phase = 'recover'; u.t = ab.recover;
      } else if (u.phase === 'recover') u.phase = 'idle';
    }
    for (const u of units) {
      if (!u.alive || u.hp <= 0 || u.phase !== 'idle' || u.stun > 0) continue;
      let tg: U | null = u.tgt >= 0 && units[u.tgt].alive ? units[u.tgt] : null;
      if (!tg || distance(u.cell, tg.cell) > u.d.range) { tg = nearest(u, enemies(u).filter(o => o.hp > 0)); u.tgt = tg ? tg.idx : -1; }
      if (!tg) continue;
      if (u.energy >= 100) {
        const ct = castTarget(u, tg);
        if (ct) { u.energy = 0; u.castTgt = ct.idx; u.phase = 'cast'; u.t = u.d.ability.windup; ev('cast', { actor: u.uid, target: ct.uid, cell: u.cell, ability: u.d.ability.id, dur: u.t, energy: 0 }); continue; }
      }
      if (distance(u.cell, tg.cell) <= u.d.range) { u.phase = 'windup'; u.t = u.d.windup; ev('attack', { actor: u.uid, target: tg.uid, cell: u.cell, dur: u.t }); continue; }
      const step = stepToward(u, tg);
      if (step >= 0) { occ[step] = u.idx; u.dest = step; u.phase = 'move'; u.t = u.d.move; ev('move', { actor: u.uid, from: u.cell, to: step, cell: u.cell, dur: u.t }); }
      else { u.phase = 'recover'; u.t = BLOCK_WAIT; }
    }
    sweepDeaths();
    const a = units.filter(u => u.alive && u.side === 0).length, b = units.filter(u => u.alive && u.side === 1).length;
    if (a === 0 || b === 0) { ended = true; reason = a === 0 && b === 0 ? 'draw' : 'wipe'; winner = a === 0 && b === 0 ? null : a > 0 ? 0 : 1; }
  }
  const hpLeft: [number, number] = [0, 0], count: [number, number] = [0, 0];
  for (const u of units) if (u.alive) { hpLeft[u.side] += Math.max(0, u.hp); count[u.side]++; }
  if (!ended) {
    const fa = hpStart[0] ? hpLeft[0] / hpStart[0] : 0, fb = hpStart[1] ? hpLeft[1] / hpStart[1] : 0;
    winner = fa > fb + 1e-9 ? 0 : fb > fa + 1e-9 ? 1 : count[0] > count[1] ? 0 : count[1] > count[0] ? 1 : null; reason = winner === null ? 'draw' : 'cap';
  }
  ev('end', { amount: winner === null ? -1 : winner, ability: reason });
  let h = hash32(seed, specs.length);
  for (const e of events) h = hash32(h, e.tick, e.kind, e.actor, e.target, e.amount, e.hp, e.cell, e.to);
  return { winner, reason, ticks: tick, survivors: units.filter(u => u.alive).map(u => u.uid), events, hash: h, tally, hpLeft, hpStart };
}
