import { describe, expect, it } from 'vitest';
import { CARD } from '../../legends/content/cards';
import { DECKS, deckCards } from '../../legends/content/decks';
import { BOSSES, ENCOUNTERS } from '../../legends/adventure/data';
import { fight } from './advbench';

describe('adventure simulation report', () => {
  it.runIf(process.env.LG_ADV)(
    'encounters against the four starter decks',
    () => {
      const per = Number(process.env.LG_ADV) || 6,
        only = process.env.LG_ONLY?.split(',') ?? [],
        lines: string[] = [];
      for (const e of ENCOUNTERS.filter(x => !only.length || only.includes(x.id))) {
        const row: string[] = [];
        for (const [h, d] of DECKS.entries()) {
          let w = 0,
            rounds = 0,
            ph = 0;
          for (let k = 0; k < per; k++) {
            const f = fight(e, deckCards(d), 'adept', 100 * h + k + 1);
            if (!f.over) throw new Error(`${e.id} did not finish`);
            expect(f.illegal).toBe(0);
            if (f.won) w++;
            rounds += f.rounds;
            ph += f.phases;
          }
          row.push(`${d.id} ${w}/${per} r${(rounds / per).toFixed(0)} p${(ph / per).toFixed(1)}`);
        }
        lines.push(`${e.id.padEnd(16)} ${row.join(' | ')}`);
      }
      console.log(`ADVENTURE\n${lines.join('\n')}`);
    },
    3600000,
  );
  it('every encounter card and boss card exists', () => {
    for (const e of ENCOUNTERS) {
      for (const id of [
        ...e.deck,
        ...e.start.map(u => u.card),
        ...e.phases.flatMap(p => (p.units ?? []).map(u => u.card)),
        ...(e.passive ? [e.passive] : []),
        ...e.phases.map(p => p.passive),
      ])
        expect(CARD[id], `${e.id} ${id}`).toBeTruthy();
    }
    expect(BOSSES.length).toBe(9);
  });
});

import { botRun } from './advbench';
describe('run bot report', () => {
  it.runIf(process.env.LG_RUNS)(
    'whole runs by a reasonable player, per hero',
    () => {
      const n = Number(process.env.LG_RUNS) || 6,
        asc = Number(process.env.LG_ASC) || 0,
        lines: string[] = [],
        bossRow: Record<string, [number, number]> = {};
      for (const [hi, h] of (['kai', 'ren', 'sora', 'vex'] as const).entries()) {
        let wins = 0;
        const ends: number[] = [];
        for (let k = 0; k < n; k++) {
          const r = botRun(h, (k + 1) * 7919 + hi * 131, asc);
          if (r.run.result === 'victory') wins++;
          ends.push(r.run.chapter);
          for (const b of r.bosses) {
            const x = (bossRow[b.boss] ??= [0, 0]);
            x[1]++;
            if (b.won) x[0]++;
          }
        }
        lines.push(`${h}: victories ${wins}/${n}; chapters reached ${ends.join(',')}`);
      }
      console.log(
        `RUNS\n${lines.join('\n')}\nbosses: ${Object.entries(bossRow)
          .map(([b, [w, t]]) => `${b} ${w}/${t}`)
          .join(', ')}`,
      );
    },
    3600000,
  );
});
