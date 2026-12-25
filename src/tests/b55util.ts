import { expect } from 'vitest';
import { Simulation } from '../sim/Simulation';
import { NO_CONFIG } from '../sim/RunConfig';
import { odysseyPlan } from '../odyssey/data';
import { damageEnemy } from '../sim/CombatSystem';
import { DT, idle, resolvePick } from './b22util';
import type { Enemy, GameState } from '../sim/GameState';

export function mk(seed = 11, entry: 'gloam' | 'ashen' = 'gloam') {
  const sim = new Simulation(seed, entry, false, false, { ...NO_CONFIG, hero: 'kai', plan: odysseyPlan(), odyssey: { entry } });
  const s = sim.state;
  s.player.hp = s.player.maxHp = 1e6;
  s.player.nextXp = 1e9;
  s.player.attackClock = 1e9;
  return { sim, s };
}
export const tick = (sim: Simulation, n = 1) => {
  for (let i = 0; i < n; i++) sim.step(DT, idle);
};
export function killBoss(s: GameState, b: Enemy) {
  b.hp = Math.min(b.hp, 1);
  if (b.ai) {
    b.ai.invuln = false;
    b.ai.exposed = true;
  }
  b.mode = 'move';
  for (const p of s.enemies.filter(x => x.part)) p.hp = 0;
  b.ex = b.ex ?? {};
  b.ex.shield = 0;
  b.ex.open = 99;
  damageEnemy(s, b, 1e6, { area: true });
}
/** A scripted bot: walks to whatever the objective needs, kills the guardian, takes the exit, picks the first option. */
export function playStage(sim: Simulation, s: GameState, limit = 120): void {
  const od = s.odyssey!,
    start = od.ix;
  let guard = 0;
  while ((od.ix === start && od.stage === 'combat') || od.stage === 'clear_pending' || od.stage === 'exit_open') {
    if (guard++ > limit * 60) throw new Error(`stuck in stage ${start}: ${od.stage}/${od.obj.phase}/${od.obj.family} ${od.obj.note}`);
    s.player.invulnerable = 5;
    s.spawnTimer = Math.max(s.spawnTimer, 5);
    const o = od.obj;
    if (s.phase === 'upgrade') {
      resolvePick(sim);
      continue;
    }
    let tx: { x: number; y: number } | null = null;
    if (od.stage === 'exit_open' && od.exit) tx = od.exit;
    else if (o.phase === 'explore') {
      if (o.family === 'relay') tx = o.anchors[o.active];
      else if (o.family === 'seal') tx = o.anchors[o.order[o.next]];
      else if (o.family === 'escort') tx = o.beacon;
      else for (const e of s.enemies) if (o.ids.includes(e.id) && e.hp > 0) damageEnemy(s, e, 1e9);
    } else if (o.phase === 'gate') tx = o.gate;
    else if (o.phase === 'guardian') {
      const b = s.enemies.find(e => e.id === o.guardianId);
      if (b) killBoss(s, b);
    }
    if (tx) {
      s.player.x = tx.x;
      s.player.y = tx.y;
    }
    tick(sim);
  }
}
export function leave(sim: Simulation, s: GameState, pick?: string) {
  const od = s.odyssey!;
  expect(od.stage).toBe('exit_prompt');
  expect(sim.odyDepart()).toBe(true);
  expect(od.stage).toBe('sanctuary');
  expect(sim.odyPick(0, od.decision!.offers[0][0], od.ix)).toBe(true);
  expect(od.stage).toBe('route_select');
  const opt = pick ?? od.decision!.offers[0][0];
  expect(sim.odyVote(0, opt, od.ix)).toBe(true);
  expect(od.stage).toBe('transferring');
  expect(sim.odyReady(0, od.ix)).toBe(true);
  expect(od.stage).toBe('combat');
  expect(s.phase).toBe('running');
}

/** Plays the current stage to its exit prompt (guardian down, reward picks resolved, portal entered). */
export function finish(sim: Simulation, s: GameState) {
  playStage(sim, s);
  for (let i = 0; i < 900 && (s.odyssey!.stage as string) !== 'exit_prompt'; i++) {
    if ((s.phase as string) === 'upgrade') resolvePick(sim);
    else tick(sim);
    if (s.odyssey!.stage === 'exit_open') {
      s.player.x = s.odyssey!.exit!.x;
      s.player.y = s.odyssey!.exit!.y;
    }
  }
  expect(s.odyssey!.stage).toBe('exit_prompt');
}
/** Walks the journey through the listed route options (realm ids, then the finale option). */
export function walk(sim: Simulation, s: GameState, route: string[]) {
  for (const r of route) {
    finish(sim, s);
    leave(sim, s, r);
  }
}
