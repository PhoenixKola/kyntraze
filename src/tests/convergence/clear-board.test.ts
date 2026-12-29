import { describe, expect, it } from 'vitest';
import { RELICS } from '../../convergence/content/relics';
import { UNITS } from '../../convergence/content/units';
import { bestWearers, wouldSuit } from '../../convergence/core/fit';
import { grantRelic, traitStates } from '../../convergence/core/match';
import { newTournament } from '../../convergence/core/tournament';
import { IDLE_FRAMES, idleFrame, idleShift, type Stance } from '../../convergence/presentation/idle';
import { relicFace } from '../../convergence/ui/relicFace';

const s: Stance = { x: 64, y: 120, hover: false };
describe('standing figures', () => {
  it('bend from the feet up: the ground never moves, the chest does, and the loop closes', () => {
    for (let f = 0; f < IDLE_FRAMES; f++) {
      const foot = idleShift(64, 120, 128, s, f / IDLE_FRAMES);
      expect(Math.hypot(foot.dx, foot.dy)).toBeLessThan(0.01);
      expect(idleShift(64, 20, 128, s, f / IDLE_FRAMES).dy).toBeGreaterThanOrEqual(-0.01);
    }
    const high = [...Array(IDLE_FRAMES)].map((_, f) => idleShift(64, 20, 128, s, f / IDLE_FRAMES).dy);
    expect(Math.max(...high) - Math.min(...high)).toBeGreaterThan(2);
    const a = idleShift(90, 40, 128, s, 0),
      b = idleShift(90, 40, 128, s, 1);
    expect(a.dx).toBeCloseTo(b.dx);
    expect(a.dy).toBeCloseTo(b.dy);
  });
  it('keep their colour and never leave the frame', () => {
    const w = 32,
      h = 32,
      src = new Uint8ClampedArray(w * h * 4),
      out = new Uint8ClampedArray(w * h * 4);
    for (let y = 6; y < 30; y++) for (let x = 12; x < 20; x++) src.set([200, 40, 90, 255], (y * w + x) * 4);
    idleFrame(src, out, w, h, { x: 16, y: 30, hover: false }, 0.5);
    const mass = (d: Uint8ClampedArray) => d.reduce((n, v, i) => n + (i % 4 === 3 ? v : 0), 0);
    expect(mass(out) / mass(src)).toBeGreaterThan(0.9);
    expect([...out.slice((20 * w + 16) * 4, (20 * w + 16) * 4 + 4)]).toEqual([200, 40, 90, 255]);
  });
});
describe('relics', () => {
  it('each introduces itself with a kind, a number and what the number is', () => {
    for (const r of RELICS) {
      const f = relicFace(r.id);
      expect(f.kind, r.id).toBeTruthy();
      expect(f.value, r.id).toMatch(/\d/);
      expect(f.is, r.id).toBeTruthy();
    }
  });
  it('an offered relic names the same units as the one already in the bag', () => {
    const m = newTournament(77, 'adept', 'gloam').match,
      me = m.seats[0];
    UNITS.slice(0, 9).forEach((u, i) => {
      me.pieces[900 + i] = { uid: 900 + i, def: u.id, rank: 1, gear: [] };
    });
    for (const r of RELICS.slice(0, 8)) {
      const offered = wouldSuit(m, 0, r.id).map(p => p.uid);
      grantRelic(m, me, r.id);
      expect(
        bestWearers(m, 0, me.inventory.at(-1)!).map(p => p.uid),
        r.id,
      ).toEqual(offered);
    }
  });
});
it('looking at a unit in the shop shows its two traits one step further, and nothing for a unit already fielded', () => {
  const m = newTournament(77, 'adept', 'gloam').match,
    me = m.seats[0],
    [a, b] = [UNITS[0], UNITS.find(u => u.origin === UNITS[0].origin && u.id !== UNITS[0].id)!];
  me.pieces[900] = { uid: 900, def: a.id, rank: 1, gear: [] };
  me.board[40] = 900;
  const count = (defs: string[]) => traitStates(me, defs).find(t => t.id === a.origin)?.count;
  expect(count([a.id])).toBe(1);
  expect(count([a.id, b.id])).toBe(2);
  expect(count([a.id, a.id])).toBe(1);
});
