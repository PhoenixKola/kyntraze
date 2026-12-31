/** Moving, choosing a target and falling. */
import type { U, EvKind, Battlefield } from './shared';
import { CELLS, distance, neighbors } from '../hex';
import { ev, enemies, pr, nearest, freeAround } from './field';
import { spawnSummon } from './abilities';

export function stepToward(bt: Battlefield, u: U, tgt: U): number {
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
      if (prev[n] === -2 && bt.occ[n] === -1) {
        prev[n] = c;
        q.push(n);
      }
  }
  let best = -1,
    bd = distance(u.cell, tgt.cell);
  for (const n of neighbors(u.cell))
    if (bt.occ[n] === -1) {
      const d = distance(n, tgt.cell);
      if (d < bd) {
        bd = d;
        best = n;
      }
    }
  return best;
}
export function kill(bt: Battlefield, u: U, ev0: EvKind) {
  u.alive = false;
  bt.occ[u.cell] = -1;
  if (u.dest >= 0) {
    bt.occ[u.dest] = -1;
    u.dest = -1;
  }
  u.phase = 'idle';
  const killer = bt.lastHit.get(u.uid) ?? -1;
  if (ev0 === 'death') {
    if (killer >= 0 && bt.tally[killer]) bt.tally[killer].kills++;
    ev(bt, 'death', { actor: u.uid, target: killer, cell: u.cell });
  } else ev(bt, 'expire', { actor: u.uid, cell: u.cell });
}
function hatch(bt: Battlefield, u: U, h: { summon: string; n: number; ttl: number }) {
  const room = [u.cell, ...freeAround(bt, u.cell)].filter(c => bt.occ[c] === -1).slice(0, h.n);
  for (const c of room) spawnSummon(bt, u, h.summon, h.ttl, c).orphan = true;
}
export function sweepDeaths(bt: Battlefield): void {
  for (const u of [...bt.units])
    if (u.alive && u.hp <= 0) {
      kill(bt, u, 'death');
      if (u.d.hatch && u.real) hatch(bt, u, u.d.hatch);
    }
  for (const u of bt.units) if (u.alive && !u.real && ((!u.orphan && !bt.units[u.owner].alive) || u.ttl <= 0)) kill(bt, u, 'expire');
}
export function pickTarget(bt: Battlefield, u: U): U | null {
  const foes = enemies(bt, u).filter(o => o.hp > 0),
    cur = u.tgt >= 0 && pr(bt.units[u.tgt]) && bt.units[u.tgt].hp > 0 ? bt.units[u.tgt] : null,
    pol = u.d.target;
  if (pol === 'nearest') {
    if (cur && distance(u.cell, cur.cell) <= u.d.range) return cur;
    return nearest(bt, u, foes);
  }
  if (cur) return cur;
  if (!foes.length) return null;
  return [...foes].sort(
    (a, b) =>
      (pol === 'weakest' ? a.hp - b.hp : pol === 'strongest' ? b.atk - a.atk : distance(u.cell, b.cell) - distance(u.cell, a.cell)) ||
      distance(u.cell, a.cell) - distance(u.cell, b.cell) ||
      a.uid - b.uid,
  )[0];
}
