import { it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { CONTRACTS } from '../../tactics/content/contracts';
import { ENCOUNTERS, HUNT_IDS } from '../../tactics/content/encounters';
import { smart, basicOnly, winRate } from './bots';
import { contractSetup, routeProfiles } from './progressionSim';

/** The hunts against their neighbours on the route, at the pace a player reaches them (TX_BALANCE=hunts). Tuning evidence, not an assertion. */
it.runIf(process.env.TX_BALANCE === 'hunts')(
  'hunt balance report',
  () => {
    const parties = [['kai'], ['vex'], ['kai', 'sora'], ['ren', 'vex'], ['kai', 'sora', 'vex'], ['ren', 'sora', 'astra']],
      held = new Map(parties.map(p => [p.join('+'), routeProfiles(p)])),
      route = CONTRACTS.filter(c => !HUNT_IDS.includes(c.id)),
      rows: string[] = [];
    const pct = (x: number) => `${Math.round(x * 100)}`.padStart(4);
    for (const c of CONTRACTS.filter(x => HUNT_IDS.includes(x.id) || ENCOUNTERS[x.id].tier !== 'boss')) {
      const after = route.findIndex(r => r.id === c.after),
        at = HUNT_IDS.includes(c.id) ? (route[after + 1]?.id ?? 'void_sovereign') : c.id;
      const run = (policy: Parameters<typeof winRate>[2]) =>
        parties.map(p => {
          const r = winRate(c.id, contractSetup(held.get(p.join('+'))!.get(at)!, c.id, p), policy, 24);
          return `${pct(r.wins)}/${Math.round(r.turns)}`;
        });
      rows.push(
        `${c.id.padEnd(15)} lv${String(c.level).padStart(2)} ${(c.level < 0 ? '' : ENCOUNTERS[c.id].tier).padEnd(6)} basic ${run(basicOnly).join(' ')}  smart ${run(smart('best', { ultimate: true, items: true, link: true })).join(' ')}`,
      );
    }
    writeFileSync('test-results/hunts.txt', rows.join('\n'));
  },
  300_000,
);
