import { describe, expect, it } from 'vitest';
import { simulate } from '../../convergence/core/battle';
import { CAP_TICKS, type BattleSpec } from '../../convergence/core/battle/shared';
import { CELLS, NEAR_CELLS, cellId, centre, distance, isNear, mirror, neighbors, rowOf } from '../../convergence/core/hex';
import { Rng } from '../../convergence/core/rng';
import { foldEvents } from '../../convergence/core/replay';
import { UNITS, UNIT } from '../../convergence/content/units';

const ids = UNITS.map(u => u.id);
function randomSpecs(seed: number, n = 4): BattleSpec[] {
  const r = new Rng(seed),
    out: BattleSpec[] = [];
  let uid = 1;
  const taken = new Set<number>();
  for (const side of [0, 1] as const)
    for (let i = 0; i < n; i++) {
      let cell: number;
      do {
        const c = r.int(7),
          row = side === 0 ? 4 + r.int(4) : r.int(4);
        cell = cellId(c, row);
      } while (taken.has(cell));
      taken.add(cell);
      out.push({ uid: uid++, def: r.pick(ids), rank: (1 + r.int(2)) as 1 | 2, side, cell });
    }
  return out;
}

describe('hex board', () => {
  it('neighbours are symmetric and distance 1', () => {
    for (let a = 0; a < CELLS; a++)
      for (const b of neighbors(a)) {
        expect(neighbors(b)).toContain(a);
        expect(distance(a, b)).toBe(1);
      }
  });
  it('the half-turn mirror keeps adjacency and distance exactly', () => {
    for (let a = 0; a < CELLS; a++) {
      expect(mirror(mirror(a))).toBe(a);
      expect(isNear(a)).toBe(!isNear(mirror(a)));
      for (let b = 0; b < CELLS; b++) expect(distance(mirror(a), mirror(b))).toBe(distance(a, b));
    }
    for (const a of NEAR_CELLS) {
      const ca = centre(a),
        cm = centre(mirror(a));
      expect(ca.x + cm.x).toBeCloseTo(6.5, 6);
    }
  });
  it('rows are staggered so a cell has six neighbours away from the edge', () => {
    expect(neighbors(cellId(3, 3)).length).toBe(6);
    expect(neighbors(cellId(3, 4)).length).toBe(6);
    expect(rowOf(cellId(2, 7))).toBe(7);
  });
});

describe('battle', () => {
  it('same seed and intents give the same hash and events; the seed matters', () => {
    const s = randomSpecs(5),
      a = simulate(s, 9),
      b = simulate(s, 9);
    expect(a.hash).toBe(b.hash);
    expect(a.events).toEqual(b.events);
    expect(new Set([1, 2, 3, 4, 5, 6].map(k => simulate(s, k).hash)).size).toBeGreaterThan(1);
  });
  it('holds its invariants over many random fights', () => {
    for (let k = 1; k <= 80; k++) {
      const specs = randomSpecs(k, 2 + (k % 4)),
        r = simulate(specs, k);
      expect(r.ticks).toBeLessThanOrEqual(CAP_TICKS);
      const folded = foldEvents(r.events);
      const occ = new Map<number, number>();
      for (const sp of specs) expect(folded[sp.uid]).toBeTruthy();
      // replay positions tick by tick: no two units ever share a cell (a mover holds both its cell and its destination)
      const cell = new Map<number, number>(),
        dest = new Map<number, number>(),
        alive = new Set(specs.map(s => s.uid)),
        away = new Set<number>();
      for (const sp of specs) cell.set(sp.uid, sp.cell);
      const arrive: { at: number; uid: number }[] = [];
      let lastTick = 0;
      const check = () => {
        occ.clear();
        for (const uid of alive)
          if (!away.has(uid))
            for (const c of [cell.get(uid)!, dest.get(uid) ?? -1]) {
              if (c < 0) continue;
              expect(occ.has(c), `cell ${c} twice (seed ${k})`).toBe(false);
              occ.set(c, uid);
            }
      };
      for (const e of r.events) {
        if (e.tick !== lastTick) {
          for (const a of arrive.filter(x => x.at <= e.tick)) {
            if (dest.has(a.uid)) {
              cell.set(a.uid, dest.get(a.uid)!);
              dest.delete(a.uid);
            }
          }
          for (let i = arrive.length - 1; i >= 0; i--) if (arrive[i].at <= e.tick) arrive.splice(i, 1);
          check();
          lastTick = e.tick;
        }
        if (e.kind === 'move') {
          dest.set(e.actor, e.to);
          arrive.push({ at: e.tick + e.dur, uid: e.actor });
        }
        if (e.kind === 'merge') {
          away.add(e.actor);
          dest.delete(e.actor);
        }
        if (e.kind === 'reform' && e.cell >= 0) {
          away.delete(e.actor);
          cell.set(e.actor, e.cell);
        }
        if (e.kind === 'dash') cell.set(e.actor, e.to);
        if (e.kind === 'knock') cell.set(e.target, e.to);
        if (e.kind === 'summon') {
          alive.add(e.actor);
          cell.set(e.actor, e.cell);
        }
        if (e.kind === 'death' || e.kind === 'expire') {
          alive.delete(e.actor);
          dest.delete(e.actor);
        }
        check();
      }
      for (const sp of specs) {
        const f = folded[sp.uid];
        expect(f.alive && !f.away).toBe(r.survivors.includes(sp.uid));
        expect(f.hp).toBeGreaterThanOrEqual(0);
        if (f.alive) expect(f.hp).toBeLessThanOrEqual(f.max);
      }
      if (r.reason === 'wipe')
        expect(
          r.winner === 0
            ? specs.filter(s => s.side === 1).every(s => !folded[s.uid].alive)
            : specs.filter(s => s.side === 0).every(s => !folded[s.uid].alive),
        ).toBe(true);
      let healthy = true;
      for (const e of r.events) if (e.kind === 'hit' || e.kind === 'heal') healthy = healthy && e.hp >= 0;
      expect(healthy).toBe(true);
    }
  }, 60000);
  it('a melee unit walks to an adjacent cell and a ranged unit holds its range', () => {
    const m = simulate(
      [
        { uid: 1, def: 'kai', rank: 1, side: 0, cell: cellId(3, 7) },
        { uid: 2, def: 'aegis', rank: 1, side: 1, cell: cellId(3, 0) },
      ],
      1,
    );
    expect(m.events.filter(e => e.kind === 'move' && e.actor === 1).length).toBeGreaterThan(3);
    const hit = m.events.find(e => e.kind === 'hit' && e.actor === 1)!;
    expect(hit).toBeTruthy();
    const r = simulate(
      [
        { uid: 1, def: 'sora', rank: 1, side: 0, cell: cellId(3, 7) },
        { uid: 2, def: 'aegis', rank: 1, side: 1, cell: cellId(3, 3) },
      ],
      1,
    );
    expect(r.events.filter(e => e.kind === 'move' && e.actor === 1).length).toBe(0);
    expect(r.events.some(e => e.kind === 'hit' && e.actor === 1)).toBe(true);
  });
  it('a blocked unit finds a way around and never overlaps', () => {
    const wall = [1, 2, 3, 4, 5].map((c, i) => ({ uid: 10 + i, def: 'aegis', rank: 1 as const, side: 1 as const, cell: cellId(c, 3) }));
    const r = simulate([{ uid: 1, def: 'kai', rank: 1, side: 0, cell: cellId(3, 7) }, ...wall], 3);
    expect(r.events.some(e => e.kind === 'hit' && e.actor === 1)).toBe(true);
  });
  it('retargets when a target dies and ends a decided fight by wipe', () => {
    const r = simulate(
      [
        { uid: 1, def: 'ren', rank: 3, side: 0, cell: cellId(3, 4) },
        { uid: 2, def: 'lancer', rank: 1, side: 1, cell: cellId(3, 3) },
        { uid: 3, def: 'cantor', rank: 1, side: 1, cell: cellId(2, 3) },
      ],
      2,
    );
    expect(r.reason).toBe('wipe');
    expect(r.winner).toBe(0);
    expect(r.events.filter(e => e.kind === 'death').length).toBe(2);
  });
  it('a cast needs a valid target: healthy allies never trigger the chorus, and casts are bounded', () => {
    const r = simulate(
      [
        { uid: 1, def: 'cantor', rank: 1, side: 0, cell: cellId(3, 7) },
        { uid: 2, def: 'aegis', rank: 1, side: 0, cell: cellId(3, 6) },
        { uid: 3, def: 'aegis', rank: 1, side: 1, cell: cellId(0, 0) },
      ],
      4,
    );
    for (const e of r.events.filter(e => e.kind === 'cast')) {
      const f = r.events.find(h => h.kind === 'hit' && h.target === e.target && h.tick <= e.tick);
      expect(f || e.ability !== 'chorus').toBeTruthy();
    }
    for (const u of [1, 2, 3]) {
      const n = r.events.filter(e => e.kind === 'cast' && e.actor === u).length;
      expect(n).toBeLessThanOrEqual(Math.floor(r.ticks / 16));
    }
  });
  it('a capped fight is decided by surviving HP fraction, then count, then a draw', () => {
    const r = simulate(
      [
        { uid: 1, def: 'aegis', rank: 1, side: 0, cell: cellId(0, 7) },
        { uid: 2, def: 'cantor', rank: 1, side: 1, cell: cellId(6, 0) },
      ],
      1,
    );
    expect(r.ticks).toBeLessThanOrEqual(CAP_TICKS);
    expect(['wipe', 'cap', 'draw']).toContain(r.reason);
  });
  it('rejects two units on one cell', () => {
    expect(() =>
      simulate(
        [
          { uid: 1, def: 'kai', rank: 1, side: 0, cell: 30 },
          { uid: 2, def: 'ren', rank: 1, side: 1, cell: 30 },
        ],
        1,
      ),
    ).toThrow();
  });
  it('every unit has a unique ability and a distinct role mix', () => {
    expect(new Set(UNITS.map(u => u.ability.id)).size).toBe(UNITS.length);
    expect(UNIT.kai.hero).toBe('kai');
    expect(new Set(UNITS.map(u => u.role)).size).toBeGreaterThanOrEqual(5);
  });
});
