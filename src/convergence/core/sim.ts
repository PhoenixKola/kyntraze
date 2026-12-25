/** B59 balance harness: plays complete 8-seat matches with bots in every seat (seat 0 is a bot too) and aggregates what the design contract asks for. Pure and deterministic; the data files in docs/project are produced by running this from a vitest entry. */
import { HERO_OF_UNIT } from '../content/forms';
import { traitStates, conservation, RULES, type Match } from './match';
import { autoHuman, finishRound, isOver, newTournament, playRound, replayFight, type Tournament } from './tournament';
import { PERSONALITIES, type BotProfile, type Difficulty, type Personality } from './ai';

export interface SeatRow {
  seat: number;
  place: number;
  difficulty: Difficulty;
  personality: Personality;
  integrity: number;
  wins: number;
  level: number;
  rank3: number;
  heroes: string[];
  topTrait: string;
  eliminatedRound: number | null;
  gold: number;
}
export interface MatchRow {
  seed: number;
  rounds: number;
  seats: SeatRow[];
  winnerSeat: number;
  invalid: number;
  exhausted: number;
  botMs: number;
  maxBotMs: number;
  forms: number;
  fusions: number;
  neutralLoss: number;
  neutralFights: number;
  caps: number;
  fights: number;
  fightTicks: number;
  maxEvents: number;
  maxFightMs: number;
  est: number;
}

const topTraitOf = (m: Match, seat: number): string => {
  const s = m.seats[seat];
  const st = traitStates(s)
    .filter(t => t.tier >= 0)
    .sort((a, b) => b.tier - a.tier || b.count - a.count || (a.id < b.id ? -1 : 1))[0];
  return st ? `${st.id}:${st.tier + 1}` : 'none';
};

export function simMatch(seed: number, diffs: Difficulty[], pers: Personality[], measureForms = true): MatchRow {
  const t: Tournament = newTournament(seed, diffs[0], 'gloam', diffs.slice(1));
  const prof: BotProfile[] = [];
  for (let i = 0; i < 8; i++) {
    prof.push({ difficulty: diffs[i % diffs.length], personality: pers[i % pers.length] });
  }
  for (let i = 1; i < 8; i++) t.ids[i].profile = prof[i];
  let guard = 0,
    forms = 0,
    fusions = 0,
    neutralLoss = 0,
    neutralFights = 0,
    caps = 0,
    fights = 0,
    fightTicks = 0,
    maxEvents = 0,
    maxFightMs = 0;
  const snap: Record<number, { rank3: number; heroes: string[]; trait: string; level: number }> = {},
    outRound: Record<number, number> = {};
  while (!isOver(t) && guard++ < 40) {
    autoHuman(t, prof[0]);
    playRound(t, null);
    for (const s of t.match.seats)
      if (!s.eliminated)
        snap[s.id] = {
          rank3: Object.values(s.pieces).filter(p => p.rank === 3).length,
          heroes: [
            ...new Set(
              Object.values(s.board)
                .map(u => s.pieces[u].def)
                .filter(d => HERO_OF_UNIT[d]),
            ),
          ],
          trait: topTraitOf(t.match, s.id),
          level: s.level,
        };
    for (const f of t.match.fights) {
      const t0 = Date.now(),
        r = replayFight(f),
        dt = Date.now() - t0;
      fights++;
      fightTicks += r.ticks;
      maxFightMs = Math.max(maxFightMs, dt);
      maxEvents = Math.max(maxEvents, r.events.length);
      if (r.reason === 'cap') caps++;
      if (f.neutral) {
        neutralFights++;
        if (r.winner !== 0) neutralLoss++;
      }
      if (measureForms)
        for (const e of r.events) {
          if (e.kind === 'form' && e.dur > 0) forms++;
          else if (e.kind === 'merge') fusions++;
        }
    }
    const before = new Set(t.match.seats.filter(s => s.eliminated).map(s => s.id)),
      round = t.match.round;
    finishRound(t);
    for (const s of t.match.seats) if (s.eliminated && !before.has(s.id)) outRound[s.id] = round;
    const bad = conservation(t.match);
    if (bad) throw new Error(`seed ${seed} round ${round}: ${bad}`);
  }
  const m = t.match,
    seats: SeatRow[] = m.placements.map((id, i) => ({
      seat: id,
      place: i + 1,
      difficulty: prof[id].difficulty,
      personality: prof[id].personality,
      integrity: m.seats[id].integrity,
      wins: m.seats[id].wins,
      level: snap[id]?.level ?? m.seats[id].level,
      rank3: snap[id]?.rank3 ?? 0,
      heroes: snap[id]?.heroes ?? [],
      topTrait: snap[id]?.trait ?? 'none',
      eliminatedRound: outRound[id] ?? null,
      gold: m.seats[id].aether,
    }));
  const ms = t.reports.reduce((a, r) => a + r.ms, 0),
    max = t.reports.reduce((a, r) => Math.max(a, r.ms), 0);
  // estimated wall time: 45 s planning per round plus the player's own fight at ~half the sim length plus 8 s of results
  const own = m.history.reduce((a, h) => a + h.ticks / 20, 0),
    est = m.history.length * (RULES.prepSeconds + 8) + own;
  return {
    seed,
    rounds: m.history.length,
    seats,
    winnerSeat: m.winner ?? -1,
    invalid: t.reports.reduce((a, r) => a + r.invalid, 0),
    exhausted: t.reports.filter(r => r.exhausted).length,
    botMs: ms,
    maxBotMs: max,
    forms,
    fusions,
    neutralLoss,
    neutralFights,
    caps,
    fights,
    fightTicks,
    maxEvents,
    maxFightMs,
    est,
  };
}
export const pickPers = (seed: number): Personality[] => {
  const o = seed % PERSONALITIES.length;
  return Array.from({ length: 8 }, (_, i) => PERSONALITIES[(i + o) % PERSONALITIES.length]);
};

export function summarize(rows: MatchRow[]) {
  const by = <K extends string>(key: (s: SeatRow) => K) => {
    const o: Record<string, { n: number; place: number; wins: number; top4: number }> = {};
    for (const r of rows)
      for (const s of r.seats) {
        const k = key(s),
          v = (o[k] ??= { n: 0, place: 0, wins: 0, top4: 0 });
        v.n++;
        v.place += s.place;
        if (s.place === 1) v.wins++;
        if (s.place <= 4) v.top4++;
      }
    return Object.fromEntries(
      Object.entries(o)
        .sort()
        .map(([k, v]) => [
          k,
          {
            n: v.n,
            avgPlace: +(v.place / v.n).toFixed(2),
            winPct: +((v.wins / v.n) * 100).toFixed(1),
            top4Pct: +((v.top4 / v.n) * 100).toFixed(1),
          },
        ]),
    );
  };
  const all = rows.flatMap(r => r.seats),
    n = rows.length,
    sum = (f: (r: MatchRow) => number) => rows.reduce((a, r) => a + f(r), 0),
    rounds = rows.map(r => r.rounds).sort((a, b) => a - b),
    ests = rows.map(r => r.est).sort((a, b) => a - b);
  const heroWin: Record<string, { n: number; wins: number; place: number }> = {};
  for (const s of all)
    for (const h of s.heroes) {
      const v = (heroWin[h] ??= { n: 0, wins: 0, place: 0 });
      v.n++;
      v.place += s.place;
      if (s.place === 1) v.wins++;
    }
  const noHero = all.filter(s => !s.heroes.length),
    trait: Record<string, { n: number; wins: number; place: number }> = {};
  for (const s of all) {
    const v = (trait[s.topTrait] ??= { n: 0, wins: 0, place: 0 });
    v.n++;
    v.place += s.place;
    if (s.place === 1) v.wins++;
  }
  const q = (a: number[], p: number) => a[Math.min(a.length - 1, Math.floor(a.length * p))];
  return {
    matches: n,
    rounds: {
      min: rounds[0],
      median: q(rounds, 0.5),
      p90: q(rounds, 0.9),
      max: rounds[n - 1],
      atCap: rows.filter(r => r.rounds >= RULES.maxRounds).length,
    },
    minutesEstimate: {
      median: +(q(ests, 0.5) / 60).toFixed(1),
      p10: +(q(ests, 0.1) / 60).toFixed(1),
      p90: +(q(ests, 0.9) / 60).toFixed(1),
    },
    byDifficulty: by(s => s.difficulty),
    byPersonality: by(s => s.personality),
    bySeat: by(s => `seat${s.seat}` as string),
    byLevel: by(s => `lvl${s.level}` as string),
    heroes: Object.fromEntries(
      Object.entries(heroWin).map(([h, v]) => [
        h,
        { held: v.n, winPct: +((v.wins / v.n) * 100).toFixed(1), avgPlace: +(v.place / v.n).toFixed(2) },
      ]),
    ),
    noHero: { n: noHero.length, winPct: +((noHero.filter(s => s.place === 1).length / Math.max(1, noHero.length)) * 100).toFixed(1) },
    traits: Object.fromEntries(
      Object.entries(trait)
        .filter(([, v]) => v.n >= 8)
        .sort()
        .map(([k, v]) => [k, { n: v.n, winPct: +((v.wins / v.n) * 100).toFixed(1), avgPlace: +(v.place / v.n).toFixed(2) }]),
    ),
    rank3PerSeat: +(all.reduce((a, s) => a + s.rank3, 0) / all.length).toFixed(2),
    winnerRank3: +(rows.reduce((a, r) => a + r.seats[0].rank3, 0) / n).toFixed(2),
    formsPerMatch: +(sum(r => r.forms) / n).toFixed(1),
    fusionsPerMatch: +(sum(r => r.fusions) / n).toFixed(2),
    fightsPerMatch: +(sum(r => r.fights) / n).toFixed(0),
    timeoutPct: +(
      (sum(r => r.caps) /
        Math.max(
          1,
          sum(r => r.fights),
        )) *
      100
    ).toFixed(2),
    neutralLossPct: +(
      (sum(r => r.neutralLoss) /
        Math.max(
          1,
          sum(r => r.neutralFights),
        )) *
      100
    ).toFixed(1),
    invalidActions: sum(r => r.invalid),
    budgetExhausted: sum(r => r.exhausted),
    botMsPerMatch: +(sum(r => r.botMs) / n).toFixed(0),
    worstBotMs: Math.max(...rows.map(r => r.maxBotMs)),
    worstFightMs: Math.max(...rows.map(r => r.maxFightMs)),
    worstFightEvents: Math.max(...rows.map(r => r.maxEvents)),
    avgFightSeconds: +(
      sum(r => r.fightTicks) /
      Math.max(
        1,
        sum(r => r.fights),
      ) /
      20
    ).toFixed(1),
  };
}
