import { it } from 'vitest';
import { writeFileSync, mkdirSync } from 'node:fs';
import { ENCOUNTER_IDS } from '../../tactics/content';
import { basicOnly, smart, winRate } from './bots';

/** Prints win rates per party and form (set TX_BALANCE=1). Not an assertion: tuning evidence for the status report. */
it.runIf(!!process.env.TX_BALANCE)('balance report', () => {
  const rows: string[] = [];
  const parties = [['kai'], ['ren'], ['sora'], ['vex'], ['kai', 'ren'], ['sora', 'vex'], ['kai', 'sora', 'vex'], ['kai', 'ren', 'sora'], ['ren', 'vex', 'sora'], ['kai', 'ren', 'vex']];
  for (const enc of ['patrol', 'warden']) for (const party of parties) {
    const f = (r: ReturnType<typeof winRate>) => `${Math.round(r.wins * 100)}% (${Math.round(r.turns)}t)`;
    const cols = [`basic ${f(winRate(enc, { party }, basicOnly))}`, `no-form ${f(winRate(enc, { party }, smart(0)))}`, `F1 ${f(winRate(enc, { party }, smart(1)))}`, `F1@full ${f(winRate(enc, { party, training: true }, smart(1)))}`, `F2@full ${f(winRate(enc, { party, training: true }, smart(2)))}`];
    if (party.length === 1 && party[0] === 'kai') cols.push(`F3@full ${f(winRate(enc, { party, training: true }, smart(3)))}`);
    rows.push(`${enc.padEnd(7)} ${party.join('+').padEnd(15)} ${cols.join(' | ')}`);
  }
  // every encounter at each party size, for one representative party per size
  rows.push('');
  for (const enc of ENCOUNTER_IDS) for (const party of [['kai'], ['sora', 'vex'], ['kai', 'sora', 'vex']]) {
    const f = (r: ReturnType<typeof winRate>) => `${Math.round(r.wins * 100)}% (${Math.round(r.turns)}t)`;
    rows.push(`${enc.padEnd(16)} ${party.join('+').padEnd(15)} basic ${f(winRate(enc, { party }, basicOnly))} | F1 ${f(winRate(enc, { party }, smart(1)))} | F2@full ${f(winRate(enc, { party, training: true }, smart(2)))}`);
  }
  mkdirSync('test-results/tx', { recursive: true }); writeFileSync('test-results/tx/balance.txt', rows.join('\n')); console.log(`\n${rows.join('\n')}`);
}, 500_000);
