/** Match result summary built only from real sim events and counters. */
import type { Match } from './sim';
import type { HeroId, MatchCfg, ModeId, PlayerStats, Team } from './types';

export interface PlayerResult {
  idx: number;
  name: string;
  hero: HeroId;
  team: Team;
  human: boolean;
  stats: PlayerStats;
  contribution: number;
  forms: number;
  tier: number;
}
export interface GoalRecord {
  team: Team;
  scorer: number;
  assist: number;
  own: boolean;
  speed: number;
  time: number;
  ot: boolean;
  points: number;
}
export interface MatchResult {
  mode: ModeId;
  cup: boolean;
  score: [number, number];
  winner: Team | -1;
  reason: string;
  overtime: boolean;
  ticks: number;
  liveSeconds: number;
  players: PlayerResult[];
  goals: GoalRecord[];
  shootout: [number[], number[]] | null;
  mvp: number;
  highlight: string;
  arena: string;
  fixture: boolean;
  practice: boolean;
  teamStats: { shots: [number, number]; saves: [number, number]; passes: [number, number]; touches: [number, number] };
}
/** Contribution: 3 per goal, 2 more for one through a sky ring, 2 per assist, 2 per save, 0.5 per shot on target, 0.5 per completed pass, steal and knockout. Own goals count -2. Taps and touches score nothing. */
export const contribution = (s: PlayerStats) =>
  s.goals * 3 + s.skyGoals * 2 + s.assists * 2 + s.saves * 2 + (s.shotsOn + s.passes + s.steals + s.kos) * 0.5 - s.ownGoals * 2;
export function summarize(m: Match, cfg: MatchCfg): MatchResult {
  const players: PlayerResult[] = m.players.map(p => ({
    idx: p.idx,
    name: p.name,
    hero: p.hero,
    team: p.team,
    human: p.human,
    stats: { ...p.stats, byTrick: [...p.stats.byTrick] },
    contribution: contribution(p.stats),
    forms: p.stats.forms,
    tier: p.tier,
  }));
  const sum = (k: Exclude<keyof PlayerStats, 'byTrick'>): [number, number] =>
    [0, 1].map(t => players.filter(p => p.team === t).reduce((n, p) => n + p.stats[k], 0)) as [number, number];
  const goals: GoalRecord[] = m.goalLog.map(g => ({
    team: g.team,
    scorer: g.scorer,
    assist: g.assist,
    own: g.own,
    speed: g.speed,
    time: g.time,
    ot: g.ot,
    points: g.points,
  }));
  const pool = m.winner >= 0 ? players.filter(p => p.team === m.winner) : players;
  const best = [...pool].sort((a, b) => b.contribution - a.contribution || b.stats.goals - a.stats.goals)[0];
  const fast = [...goals].sort((a, b) => b.speed - a.speed)[0];
  const hs = fast
    ? `${players[fast.scorer]?.name ?? 'A player'} · ${Math.round(fast.speed)} u/s ${fast.own ? 'own goal' : 'goal'}`
    : 'No goals this match';
  return {
    mode: cfg.mode,
    cup: cfg.cup,
    score: [m.score[0], m.score[1]],
    winner: m.winner,
    reason: m.endReason,
    overtime: m.ot,
    ticks: m.tick,
    liveSeconds: Math.round(m.liveTicks / 6) / 10,
    players,
    goals,
    shootout: m.so ? [[...m.so.attempts[0]], [...m.so.attempts[1]]] : null,
    mvp: best?.idx ?? -1,
    highlight: hs,
    arena: cfg.arena,
    fixture: !!cfg.fixture,
    practice: cfg.practice,
    teamStats: { shots: sum('shotsOn'), saves: sum('saves'), passes: sum('passes'), touches: sum('touches') },
  };
}
