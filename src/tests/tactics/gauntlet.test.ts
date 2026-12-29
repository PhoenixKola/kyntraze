import { mkdirSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ENCOUNTERS, HERO_IDS } from '../../tactics/content';
import { createBattle } from '../../tactics/core/engine';
import {
  BOSS_EVERY,
  REST,
  blankGauntlet,
  fightAt,
  gauntletOptions,
  gauntletSeed,
  maxHpOf,
  sanitiseGauntlet,
  settleFight,
  startGauntlet,
  takeOffer,
  type Gauntlet,
} from '../../tactics/progression/gauntlet';
import { blankSave, validate } from '../../tactics/save/save';
import { withEverything } from '../../tactics/save/unlockAll';
import { playOut, smart } from './bots';

const battle = (g: Gauntlet) => createBattle(fightAt(g.run!), gauntletSeed(g.run!), gauntletOptions(g.run!));
const won = (g: Gauntlet, hurt: (hp: number, i: number) => number = hp => hp) => {
  const s = battle(g);
  s.actors
    .filter(a => a.side === 'hero')
    .forEach((a, i) => {
      a.hp = hurt(a.maxHp, i);
      a.ko = a.hp <= 0;
    });
  s.outcome = 'won';
  return settleFight(g, s);
};
const begin = (party: string[], seed = 5): Gauntlet => ({ ...blankGauntlet(), run: startGauntlet(seed, party) });

/** plays runs with the test policy: rests when someone is low, else takes the first piece */
function climb(party: string[], seed: number, uses = {}) {
  let g = begin(party, seed);
  const pick = smart('best', uses);
  while (g.run && g.run.fight < 40) {
    const r = settleFight(g, playOut(battle(g), pick));
    g = r.gauntlet;
    if (g.run) g = { ...g, run: takeOffer(g.run, Math.min(...Object.values(g.run.hp)) < 0.55 ? REST : g.run.offer![0]) };
  }
  return g.best[party.length - 1];
}

describe('the gauntlet', () => {
  it('sends a boss every fifth fight and does not repeat a fight before the others of its kind were seen', () => {
    const run = startGauntlet(9, ['kai']),
      line = Array.from({ length: 20 }, (_, i) => fightAt(run, i + 1));
    line.forEach((id, i) => {
      expect(ENCOUNTERS[id].boss).toBe((i + 1) % BOSS_EVERY === 0);
    });
    expect(new Set(line.filter(id => ENCOUNTERS[id].boss)).size).toBe(4);
    expect(new Set(line.filter(id => ENCOUNTERS[id].tier === 'normal').slice(0, 4)).size).toBe(4);
    expect(line).toEqual(Array.from({ length: 20 }, (_, i) => fightAt(run, i + 1)));
    expect(line).not.toEqual(Array.from({ length: 20 }, (_, i) => fightAt(startGauntlet(10, ['kai']), i + 1)));
  });
  it('carries health over, stands the fallen up low, and gives everyone a full rest after a boss', () => {
    let g = won(begin(['kai', 'sora']), (hp, i) => (i ? 0 : hp / 2)).gauntlet;
    const [front, back] = g.run!.party;
    expect(g.run!.hp[front]).toBeCloseTo(0.5, 1);
    expect(g.run!.hp[back]).toBe(0.2);
    const s = battle(g);
    expect(s.actors.find(a => a.defId === back)!.ko).toBe(false);
    expect(s.actors.find(a => a.defId === front)!.hp).toBe(Math.round(maxHpOf(g.run!, front) * g.run!.hp[front]));
    g = won({ ...g, run: { ...g.run!, fight: BOSS_EVERY } }, hp => hp / 4).gauntlet;
    expect(Object.values(g.run!.hp)).toEqual([1, 1]);
  });
  it('offers two new pieces and a rest; a piece makes the whole party stronger and is not offered again', () => {
    let g = won(begin(['kai']), hp => hp / 2).gauntlet;
    expect(g.run!.offer).toHaveLength(3);
    expect(g.run!.offer![2]).toBe(REST);
    expect(takeOffer(g.run!, 'not_on_offer')).toBe(g.run);
    expect(takeOffer(g.run!, REST).hp.kai).toBeCloseTo(0.9, 1);
    const plate = takeOffer({ ...g.run!, offer: ['null_aegis', REST] }, 'null_aegis');
    expect(maxHpOf(plate, 'kai')).toBeGreaterThan(maxHpOf(g.run!, 'kai'));
    expect(gauntletOptions(plate).heroes!.kai.perks).toEqual(['warded']);
    g = { ...g, run: plate };
    for (let i = 0; i < 30; i++) {
      g = won(g).gauntlet;
      expect(g.run!.offer!.some(id => g.run!.gear.includes(id))).toBe(false);
      g = { ...g, run: takeOffer(g.run!, g.run!.offer![0]) };
    }
  });
  it('remembers the longest run for each party size and ends with a defeat', () => {
    let g = won(won(begin(['kai', 'ren'])).gauntlet).gauntlet;
    expect(g.best).toEqual([0, 2, 0]);
    const s = battle(g);
    s.outcome = 'lost';
    const r = settleFight(g, s);
    expect(r.fought).toEqual({ won: false, cleared: 2, best: false });
    g = r.gauntlet;
    expect(g.run).toBeNull();
    expect(won({ ...g, run: startGauntlet(3, ['kai', 'ren']) }).fought.best).toBe(false);
  });
  it('is kept in the save, reads older saves, and repairs damaged ones', () => {
    const g = won(begin(['kai', 'vex'])).gauntlet;
    expect(validate(JSON.parse(JSON.stringify({ ...blankSave(), gauntlet: g })))!.gauntlet).toEqual(g);
    const { gauntlet: _, ...old } = blankSave();
    expect(validate(old)!.gauntlet).toEqual(blankGauntlet());
    expect(withEverything({ ...blankSave(), gauntlet: g }).gauntlet).toEqual(g);
    const bad = sanitiseGauntlet({
      best: ['x', -3],
      run: { party: ['kai', 'nobody'], fight: 3, seed: 1, hp: { kai: 9 }, gear: ['nothing', 'null_aegis'], offer: [4] },
    });
    expect(bad).toEqual({
      best: [0, 0, 0],
      run: { seed: 1, party: ['kai'], fight: 3, hp: { kai: 1 }, gear: ['null_aegis'], offer: [REST] },
    });
    expect(sanitiseGauntlet({ run: { party: 'kai' } }).run).toBeNull();
  });
  it('a careful run gets past the first fights and always ends', () => {
    const runs = HERO_IDS.map((h, i) => climb([h], i + 1));
    expect(Math.max(...runs)).toBeLessThan(40);
    expect(runs.filter(n => n >= 2).length).toBeGreaterThanOrEqual(3);
  }, 60_000);
  it.runIf(process.env.TX_BALANCE === 'gauntlet')(
    'gauntlet report',
    () => {
      const all = { ultimate: true, link: true, items: true },
        mean = (p: string[], uses: object) => {
          const n = Array.from({ length: 12 }, (_, i) => climb(p, i + 1, uses));
          return `${(n.reduce((a, b) => a + b, 0) / n.length).toFixed(1)} (${Math.min(...n)}-${Math.max(...n)})`;
        },
        rows = [
          ['kai'],
          ['ren'],
          ['sora'],
          ['vex'],
          ['astra'],
          ['kai', 'sora'],
          ['ren', 'vex'],
          ['kai', 'sora', 'vex'],
          ['ren', 'sora', 'astra'],
        ].map(p => `${p.join('+').padEnd(16)} plain ${mean(p, {})} | everything ${mean(p, all)}`);
      mkdirSync('test-results/tx', { recursive: true });
      writeFileSync('test-results/tx/gauntlet.txt', rows.join('\n'));
    },
    300_000,
  );
});
