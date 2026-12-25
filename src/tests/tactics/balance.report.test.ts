import { it } from 'vitest';
import { writeFileSync, mkdirSync } from 'node:fs';
import { ABILITY_LIST, ENCOUNTERS, ENCOUNTER_IDS, HERO_IDS } from '../../tactics/content';
import { CONTRACTS, type Difficulty } from '../../tactics/content/contracts';
import { basicOnly, measure, smart, winRate } from './bots';
import { contractSetup, routeProfiles } from './progressionSim';

const SOLO = HERO_IDS.map(h => [h]);
const PAIRS = HERO_IDS.flatMap((a, i) => HERO_IDS.slice(i + 1).map(b => [a, b]));
const TRIOS = HERO_IDS.map(out => HERO_IDS.filter(h => h !== out));
const PARTIES = [...SOLO, ...PAIRS, ...TRIOS];
const POLICIES = {
  basic: basicOnly,
  balanced: smart('best'),
  resource: smart('best', { ultimate: true, items: true }),
  combo: smart('best', { ultimate: true, items: true, link: true }),
} as const;
const pct = (x: number) => `${Math.round(x * 100)}`.padStart(3);

/** Contract route at the recommended pace, every party, four policies (TX_BALANCE=1; TX_DIFFICULTY, TX_SEEDS optional). Tuning evidence, not an assertion. */
it.runIf(process.env.TX_BALANCE === '1')(
  'contract balance report',
  () => {
    const rows: string[] = [
      'contract        | tier   | lv | n | policy   | win% | decisions/hero | dmg/action | healed | form% | od% | links | ults | items | downs',
    ];
    const profiles = new Map(PARTIES.map(p => [p.join('+'), routeProfiles(p)]));
    const difficulty = (process.env.TX_DIFFICULTY ?? 'normal') as Difficulty,
      n = Number(process.env.TX_SEEDS ?? 20),
      used = new Set<string>(),
      byParty: Record<string, number[]> = {};
    for (const c of CONTRACTS)
      for (const [size, list] of [
        [1, SOLO],
        [2, PAIRS],
        [3, TRIOS],
      ] as const)
        for (const [name, policy] of Object.entries(POLICIES)) {
          const sum = {
            wins: 0,
            decisions: 0,
            perAction: 0,
            healed: 0,
            formShare: 0,
            odShare: 0,
            links: 0,
            ultimates: 0,
            items: 0,
            downs: 0,
          };
          for (const party of list) {
            const m = measure(c.id, contractSetup(profiles.get(party.join('+'))!.get(c.id)!, c.id, party, difficulty), policy, n);
            for (const k of Object.keys(sum) as (keyof typeof sum)[]) sum[k] += m[k] / list.length;
            m.used.forEach(x => used.add(x));
            if (name === 'combo') (byParty[party.join('+')] ??= []).push(m.wins);
          }
          rows.push(
            `${c.id.padEnd(15)} | ${ENCOUNTERS[c.id].tier.padEnd(6)} | ${String(c.level).padStart(2)} | ${size} | ${name.padEnd(8)} | ${pct(sum.wins)} | ${sum.decisions.toFixed(1).padStart(5)} | ${sum.perAction.toFixed(0).padStart(4)} | ${sum.healed.toFixed(0).padStart(4)} | ${pct(sum.formShare)} | ${pct(sum.odShare)} | ${sum.links.toFixed(1)} | ${sum.ultimates.toFixed(1)} | ${sum.items.toFixed(1)} | ${sum.downs.toFixed(1)}`,
          );
        }
    rows.push(
      '',
      'combo policy, mean win% over the route by party:',
      ...Object.entries(byParty).map(
        ([k, v]) =>
          `${k.padEnd(16)} ${pct(v.reduce((a, b) => a + b, 0) / v.length)}  worst ${pct(Math.min(...v))} (${CONTRACTS[v.indexOf(Math.min(...v))].id})`,
      ),
    );
    rows.push(
      '',
      `never chosen by any policy: ${
        ABILITY_LIST.filter(a => a.kind !== 'enemy' && a.kind !== 'revert' && !used.has(a.id))
          .map(a => a.id)
          .join(', ') || 'none'
      }`,
    );
    mkdirSync('test-results/tx', { recursive: true });
    writeFileSync(`test-results/tx/balance-contracts-${difficulty}.txt`, rows.join('\n'));
  },
  580_000,
);

/** The practice encounters at level 1 with everything open, for comparison with B41 (TX_BALANCE=practice). */
it.runIf(process.env.TX_BALANCE === 'practice')(
  'practice balance report',
  () => {
    const rows: string[] = [];
    for (const enc of ENCOUNTER_IDS)
      for (const party of [['kai'], ['sora', 'vex'], ['kai', 'sora', 'vex']]) {
        const f = (r: ReturnType<typeof winRate>) => `${Math.round(r.wins * 100)}% (${Math.round(r.turns)}t)`;
        rows.push(
          `${enc.padEnd(16)} ${party.join('+').padEnd(15)} basic ${f(winRate(enc, { party }, basicOnly))} | F1 ${f(winRate(enc, { party }, smart(1)))} | F2@full ${f(winRate(enc, { party, training: true }, smart(2)))}`,
        );
      }
    mkdirSync('test-results/tx', { recursive: true });
    writeFileSync('test-results/tx/balance.txt', rows.join('\n'));
  },
  500_000,
);
