import { it } from 'vitest';
import { withCore } from '../../legends/adventure/data';
import { ENCOUNTERS } from '../../legends/adventure/encounters';
import { DECKS, deckCards } from '../../legends/content/decks';
import { fight } from './advbench';
/** LG_CAL=<fights per hero> LG_ONLY=ids: finds, for each encounter, the Core that gives a starter deck (Adept skill) the target win rate. */
const TARGET: Record<string, number> = { 1: 0.88, 2: 0.8, 3: 0.72, 4: 0.65, 5: 0.58 },
  BOSS_TARGET: Record<string, number> = { 1: 0.5, 2: 0.45, 3: 0.4, 4: 0.35, 5: 0.3 };
it.runIf(process.env.LG_CAL)(
  'calibrate',
  () => {
    const per = Number(process.env.LG_CAL) || 6,
      only = process.env.LG_ONLY?.split(',') ?? [],
      out: string[] = [];
    for (const e of ENCOUNTERS.filter(x => !only.length || only.includes(x.id))) {
      const goal = (e.kind === 'duel' ? TARGET : BOSS_TARGET)[e.chapter],
        rows: [number, number][] = [];
      for (let core = 6; core <= 24; core += 2) {
        const x = withCore(e, core);
        let w = 0,
          n = 0;
        for (const [h, d] of DECKS.entries())
          for (let k = 0; k < per; k++) {
            const f = fight(x, deckCards(d), 'adept', 7000 + 50 * h + k);
            n++;
            if (f.won) w++;
          }
        rows.push([core, w / n]);
      }
      const best = rows.reduce((a, b) => (Math.abs(b[1] - goal) < Math.abs(a[1] - goal) ? b : a));
      out.push(
        `${e.id.padEnd(16)} now ${String(e.core).padStart(2)} goal ${goal} best ${best[0]} (${(best[1] * 100).toFixed(0)}%) curve ${rows.map(([c, r]) => `${c}:${(r * 100).toFixed(0)}`).join(' ')}`,
      );
      console.log(out[out.length - 1]);
    }
  },
  7200000,
);
