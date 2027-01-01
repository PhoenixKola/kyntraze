import { mkdirSync, writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { CARD } from '../../legends/content/cards';
import { ALL_DECKS, deckCards } from '../../legends/content/decks';
import { createMatch } from '../../legends/core/engine';
import { playDuel, topOf, type Player, type Tally } from './bench';

/** B51 tournament: every deck against every deck with paired seeds (each seed is played from both seats, and no two pairings share one: shared seeds once made the first seat look 9% stronger than it is), the same tier on both sides unless LG_TIERS names two. Prints and writes the report to test-results/. Gated: LG_TOURN=<seeds per pairing>. */
it.runIf(process.env.LG_TOURN)(
  'tournament matrix',
  async () => {
    const per = Number(process.env.LG_TOURN) || 10,
      tiers = (process.env.LG_TIERS ?? 'adept,adept').split(',') as [Player, Player],
      only = (process.env.LG_DECKS ?? '0,1,2,3,4,5,6,7').split(',').map(Number),
      t0 = Date.now(),
      name = process.env.LG_NAME ?? 'matrix';
    const n = only.length,
      wins = only.map(() => only.map(() => 0)),
      games = only.map(() => only.map(() => 0)),
      draws = only.map(() => only.map(() => 0)),
      rounds: number[] = [],
      per8 = only.map(() => ({ w: 0, g: 0, top: 0, fused: 0, stage: [0, 0, 0, 0] as number[] }));
    const seatWins = [0, 0];
    let firstWins = 0,
      decided = 0,
      drawN = 0,
      total = 0,
      stuck = 0,
      illegal = 0;
    const byRound = new Map<number, number>(),
      reasons = new Map<string, number>();
    for (let i = 0; i < n; i++)
      for (let j = i; j < n; j++)
        for (let k = 0; k < per; k++) {
          await new Promise(r => setTimeout(r, 0));
          const seed = Math.imul(9000 + k * 4096 + i * 64 + j, 0x9e3779b1) >>> 0,
            a = only[i],
            b = only[j];
          for (const swap of [false, true]) {
            const [da, db] = swap ? [b, a] : [a, b],
              t: Tally = playDuel(seed, da, db, tiers),
              idx = (d: number) => only.indexOf(d);
            total++;
            rounds.push(t.rounds);
            byRound.set(t.rounds, (byRound.get(t.rounds) ?? 0) + 1);
            reasons.set(t.reason || (t.over ? 'none' : 'unfinished'), (reasons.get(t.reason || 'unfinished') ?? 0) + 1);
            if (!t.over) stuck++;
            illegal += t.illegal;
            [da, db].forEach((d, side) => {
              const p = per8[idx(d)];
              p.g++;
              if (t.winner === side) p.w++;
              for (let s = 1; s <= t.forms[side]; s++) p.stage[s]++;
              if (t.forms[side] === topOf(d)) p.top++;
              if (t.fused[side]) p.fused++;
            });
            if (t.winner !== null) seatWins[t.winner]++;
            if (t.winner === null) {
              drawN++;
              draws[idx(da)][idx(db)]++;
              draws[idx(db)][idx(da)]++;
            } else {
              decided++;
              if (t.winner === t.first) firstWins++;
              const wi = idx(t.winner === 0 ? da : db),
                li = idx(t.winner === 0 ? db : da);
              wins[wi][li]++;
            }
            games[idx(da)][idx(db)]++;
            if (da !== db) games[idx(db)][idx(da)]++;
          }
        }
    // dead opening hands: no card that costs 2 or less among the four you hold (the mulligan is not counted)
    const dead = only.map(d => {
      let bad = 0;
      const N = 400;
      for (let s = 1; s <= N; s++) {
        const m = createMatch({ seed: s * 13, decks: [deckCards(ALL_DECKS[d]), deckCards(ALL_DECKS[d])] }).state;
        if (m.players[0].hand.every(c => CARD[c.card].cost > 2)) bad++;
      }
      return bad / N;
    });
    const sorted = [...rounds].sort((x, y) => x - y),
      pct = (p: number) => sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))];
    const out: string[] = [
      `TOURNAMENT ${name}: tiers ${tiers.join(' vs ')}, ${per} paired seeds per pairing, ${total} duels in ${((Date.now() - t0) / 1000).toFixed(0)}s`,
      `first-seat wins ${firstWins}/${decided} (${((100 * firstWins) / Math.max(1, decided)).toFixed(1)}%), draws ${drawN} (${((100 * drawN) / total).toFixed(1)}%), unfinished ${stuck}, illegal ${illegal}`,
      `rounds: mean ${(rounds.reduce((x, y) => x + y, 0) / total).toFixed(1)}, median ${pct(0.5)}, p10 ${pct(0.1)}, p90 ${pct(0.9)}, within 8-14: ${((100 * rounds.filter(r => r >= 8 && r <= 14).length) / total).toFixed(0)}%`,
      `by tier: ${tiers[0]} won ${seatWins[0]}, ${tiers[1]} won ${seatWins[1]} (${((100 * seatWins[0]) / Math.max(1, seatWins[0] + seatWins[1])).toFixed(0)}% for ${tiers[0]})`,
      `ends: ${[...reasons].map(([r, c]) => `${r} ${c}`).join(', ')}`,
      '',
      'per deck (all opponents, both seats):',
    ];
    only.forEach((d, i) => {
      const p = per8[i],
        top = topOf(d);
      out.push(
        `${ALL_DECKS[d].id.padEnd(13)} win ${((100 * p.w) / p.g).toFixed(0).padStart(3)}%  stage1 ${((100 * p.stage[1]) / p.g).toFixed(0).padStart(3)}%  stage2 ${((100 * p.stage[2]) / p.g).toFixed(0).padStart(3)}%  ${top === 3 ? `stage3 ${((100 * p.stage[3]) / p.g).toFixed(0).padStart(3)}%  ` : ''}top ${((100 * p.top) / p.g).toFixed(0).padStart(3)}%  fused ${((100 * p.fused) / p.g).toFixed(0).padStart(3)}%  dead-hand ${(100 * dead[i]).toFixed(0)}%`,
      );
    });
    out.push(
      '',
      'win % of row against column (draws count half):',
      `              ${only.map(d => ALL_DECKS[d].id.slice(0, 7).padStart(8)).join('')}`,
    );
    only.forEach((d, i) =>
      out.push(
        ALL_DECKS[d].id.padEnd(13) +
          ' ' +
          only
            .map((_, j) =>
              i === j ? '    -   ' : `${((100 * (wins[i][j] + draws[i][j] / 2)) / Math.max(1, games[i][j])).toFixed(0).padStart(6)}% `,
            )
            .join(''),
      ),
    );
    const text = out.join('\n');
    console.log(text);
    mkdirSync('test-results/legends/b51', { recursive: true });
    writeFileSync(`test-results/legends/b51/tournament-${name}.txt`, text);
  },
  7_200_000,
);
