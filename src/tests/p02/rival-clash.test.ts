// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { Simulation } from '../../sim/Simulation';
import { NO_CONFIG } from '../../sim/RunConfig';
import { RIVAL_WARMUP, rivalHuntPlan } from '../../b22/plan';
import { RIVALS } from '../../nemesis/rivals';
import { RIVAL_IDS, coreFor, type RivalId, type Stage } from '../../nemesis/types';
import { MODE } from '../../nemesis/core';
import { isRival } from '../../content/enemies';
import { damageEnemy } from '../../sim/CombatSystem';
import { inSlot, slotPlayer } from '../../sim/CoopSystem';
import { ULTIMATE_RULES } from '../../b22/mastery';
import { toSnapshot, applySnapshot, blankClientState } from '../../net/snapshot';
import type { GameState, InputState } from '../../sim/GameState';

/* P02 B2: the telegraphed-ultimate clash through LEGAL inputs. Labelled setup only: huge fighter HP, the rival brought under 35% through the real damage
   path so its ultimates are in its planner, and the fighter's ultimate unlocked and charged. The rival's own AI chooses the ultimate; the test only
   stands the fighter where the move advertises its zone and presses R (the ultimate input) at the chosen moment. */
const DT = 1 / 60,
  idle: InputState = { x: 0, y: 0, dash: false, q: false, f: false, beam: false, sphere: false };
const R: InputState = { ...idle, sphere: true };
type NS = { mv: number; mvT: number; mode: number; stage: number; aimX: number; aimY: number; clash: number };
const rival = (s: GameState) => s.enemies.find(e => isRival(e.kind) && e.hp > 0);
function arm(s: GameState) {
  s.player.maxHp = s.player.hp = 1e6;
  s.player.attackClock = 1e9;
  s.player.nextXp = 1e9;
  s.spawnTimer = 1e9;
  s.b22.ult.unlocked = true;
  s.b22.ult.charge = ULTIMATE_RULES.max;
  s.b22.ult.cd = 0;
}
function duel(id: RivalId, coop = false) {
  const sim = new Simulation(7, 'gloam', false, false, { ...NO_CONFIG, hero: 'kai', plan: rivalHuntPlan(id, 'standard') });
  if (coop) sim.joinPartner({ ...NO_CONFIG, hero: 'sora' });
  const s = sim.state;
  if (coop) {
    inSlot(s, 0, () => arm(s));
    inSlot(s, 1, () => arm(s));
  } else arm(s);
  s.time = RIVAL_WARMUP - 0.01;
  return { sim, s };
}
/** steps the rival's own duel until it telegraphs a move with a clash zone and `when` says the moment has come; returns the zone */
function untilUltimate(sim: Simulation, id: RivalId, when: (t: number, z: { from: number; to: number }) => boolean, coop = false) {
  const s = sim.state;
  for (let i = 0; i < 60 * 240; i++) {
    const e = rival(s);
    if (e && !e.ai?.invuln && e.hp > e.maxHp * 0.3 && (e.ex as unknown as NS).mode !== MODE.phase) damageEnemy(s, e, e.hp - e.maxHp * 0.3);
    if (e?.ex) {
      const ns = e.ex as unknown as NS,
        m = ns.mv >= 0 ? RIVALS[id].moves[ns.mv] : undefined,
        z = m ? coreFor(m, ns.stage as Stage).clash : undefined;
      if (z && ns.mode === MODE.telegraph && !ns.clash && when(ns.mvT, z)) return { e, ns, z, m: m! };
    }
    if (coop) sim.step(DT, idle, idle);
    else sim.step(DT, idle);
  }
  throw new Error(`${id}: no ultimate telegraph reached`);
}
/** stands a fighter inside (or far outside) the advertised zone, facing the rival */
function stand(p: { x: number; y: number; aimX?: number; aimY?: number }, e: { x: number; y: number }, ns: NS, len: number, inside = true) {
  const k = inside ? Math.min(len * 0.4, 160) : len + 600;
  p.x = e.x + ns.aimX * k;
  p.y = e.y + ns.aimY * k;
}

describe('P02 B2: the rival ultimate clash through legal inputs', () => {
  for (const id of RIVAL_IDS)
    it(`${id}: an ultimate pressed inside the window and zone resolves exactly one clash: the rival line is dispelled, it is left open, the event is drawn once`, () => {
      const { sim, s } = duel(id),
        { e, ns, z, m } = untilUltimate(sim, id, (t, w) => t >= w.from + 0.02 && t <= w.to - 0.05);
      stand(s.player, e, ns, z.len ?? 300);
      const nr = s.nem!,
        before = nr.clashes,
        fails = nr.clashFails,
        id0 = s.nextId;
      sim.step(DT, R);
      const drawn = s.enemyEvents.filter(v => v.id >= id0 && v.tag?.startsWith('clash:'));
      expect(drawn.map(v => v.tag)).toEqual([`clash:${m.id}`]);
      expect(drawn[0].enemyId).toBe(e.id);
      for (let i = 0; i < 3; i++) sim.step(DT, idle);
      expect(s.b22.ult.act).toBeTruthy();
      expect(nr.clashes).toBe(before + 1);
      expect(nr.clashFails).toBe(fails);
      expect(ns.mode).toBe(MODE.recovery);
      expect(s.hazards.filter(h => h.owner === e.id && h.damage > 0).length).toBe(0);
      // holding R or pressing again in the same telegraph never counts a second clash
      for (let i = 0; i < 30; i++) sim.step(DT, R);
      expect(nr.clashes).toBe(before + 1);
    });

  for (const id of RIVAL_IDS)
    it(`${id}: an ultimate pressed outside the zone (or before the window opens) is a clash failure: nothing is dispelled`, () => {
      const { sim, s } = duel(id),
        { e, ns, z } = untilUltimate(sim, id, (t, w) => t >= w.from + 0.02 && t <= w.to - 0.05);
      stand(s.player, e, ns, z.len ?? 300, false);
      const nr = s.nem!,
        before = nr.clashes,
        fails = nr.clashFails;
      sim.step(DT, R);
      for (let i = 0; i < 3; i++) sim.step(DT, idle);
      expect(s.b22.ult.act).toBeTruthy();
      expect(nr.clashes).toBe(before);
      expect(nr.clashFails).toBe(fails + 1);
      expect(ns.clash).toBe(0);
    });

  it('couch co-op: both fighters answer the same ultimate on the same tick: exactly one clash is resolved', () => {
    const { sim, s } = duel('vaelor', true),
      { e, ns, z } = untilUltimate(sim, 'vaelor', (t, w) => t >= w.from + 0.02 && t <= w.to - 0.05, true);
    stand(slotPlayer(s, 0), e, ns, z.len ?? 300);
    stand(slotPlayer(s, 1), e, ns, (z.len ?? 300) * 0.8);
    const nr = s.nem!,
      before = nr.clashes;
    sim.step(DT, R, R);
    for (let i = 0; i < 3; i++) sim.step(DT, idle, idle);
    expect(inSlot(s, 0, () => s.b22.ult.act) && inSlot(s, 1, () => s.b22.ult.act)).toBeTruthy();
    expect(nr.clashes).toBe(before + 1);
    expect(ns.mode).toBe(MODE.recovery);
  });

  it('online: the duel state a client draws carries the clash count, never the observation window', () => {
    const { sim, s } = duel('ilyra', true),
      { e, ns, z } = untilUltimate(sim, 'ilyra', (t, w) => t >= w.from + 0.02 && t <= w.to - 0.05, true);
    stand(slotPlayer(s, 1), e, ns, z.len ?? 300);
    sim.step(DT, idle, R);
    for (let i = 0; i < 3; i++) sim.step(DT, idle, idle);
    const snap = toSnapshot(s, 1, 1),
      c = blankClientState(1, 'gloam');
    applySnapshot(c, snap);
    expect(c.nem!.clashes).toBe(s.nem!.clashes);
    expect(c.nem!.clashes).toBeGreaterThan(0);
    expect((snap.nem as { win?: unknown }).win).toBeUndefined();
  });
});
