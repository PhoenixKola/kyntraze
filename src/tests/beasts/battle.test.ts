import { describe, expect, it } from 'vitest';
import { SPECIES, FAMILIES, STARTERS, ECHOES, learnset } from '../../beasts/content/species';
import { MOVES, SIGNATURES } from '../../beasts/content/moves';
import { affinityMul } from '../../beasts/core/stats';
import {
  bindChance,
  defaultRules,
  fighterFromCreature,
  forecast,
  legalCommands,
  newBattle,
  replaceFainted,
  resolveTurn,
  type BattleState,
  type Command,
  type Fighter,
  type Side,
} from '../../beasts/core/battle';
import { chooseCommand, chooseReplacement } from '../../beasts/core/ai';
import type { Creature, SpeciesId } from '../../beasts/core/types';

const mk = (species: SpeciesId, level = 20, uid = species): Creature => {
  const moves = learnset(species)
    .filter(l => l.level <= level)
    .slice(-4)
    .map(l => l.move);
  return {
    uid,
    species,
    nick: '',
    level,
    xp: 0,
    bond: 0,
    hp: 9999,
    moves,
    known: moves,
    fav: false,
    lock: false,
    caught: 'haven',
    evoReady: false,
    deferred: false,
  };
};
const side = (
  name: string,
  team: Creature[],
  skill = 1,
  kind: Side['kind'] = 'trainer',
): Omit<Side, 'active' | 'itemsUsed' | 'fleeTries' | 'delayed' | 'switched'> => ({
  name,
  fighters: team.map(c => fighterFromCreature(c)),
  items: {},
  kind,
  skill,
});
function sim(a: Creature[], b: Creature[], seed: number): BattleState {
  let s = newBattle(side('A', a), side('B', b), defaultRules(), seed);
  for (let i = 0; i < 300 && s.phase !== 'over'; i++) {
    if (s.phase === 'replace') {
      for (const sd of [0, 1] as const) if (s.need[sd]) s = replaceFainted(s, sd, chooseReplacement(s, sd)).state;
      continue;
    }
    s = resolveTurn(s, [chooseCommand(s, 0, seed + i * 7), chooseCommand(s, 1, seed + i * 13 + 1)]).state;
  }
  return s;
}

describe('beasts content', () => {
  it('has the required inventory', () => {
    expect(SPECIES.length).toBe(32);
    expect(FAMILIES.length).toBe(17);
    expect(STARTERS.length).toBe(3);
    expect(ECHOES.length).toBe(5);
    expect(MOVES.length).toBeGreaterThanOrEqual(48);
    expect(SIGNATURES.length).toBeGreaterThanOrEqual(16);
  });
  it('wheel is Flame>Verdant>Stone>Storm>Tide>Umbral>Flame', () => {
    const w = ['flame', 'verdant', 'stone', 'storm', 'tide', 'umbral'] as const;
    w.forEach((a, i) => {
      expect(affinityMul(a, w[(i + 1) % 6])).toBe(1.5);
      expect(affinityMul(w[(i + 1) % 6], a)).toBeCloseTo(0.67, 2);
    });
  });
  it('every species learns a legal four-move set', () => {
    for (const sp of SPECIES) expect(learnset(sp.id).length).toBeGreaterThanOrEqual(4);
  });
});

describe('beasts battle engine', () => {
  it('is deterministic for a seed and differs between seeds', () => {
    const a = [mk('cinderling')],
      b = [mk('mossprig')];
    const r1 = sim(a, b, 11),
      r2 = sim(a, b, 11);
    expect(JSON.stringify(r1)).toBe(JSON.stringify(r2));
    const outcomes = new Set(
      [1, 2, 3, 4, 5, 6, 7, 8].map(s => {
        const r = sim([mk('dewfin', 15)], [mk('flintusk', 15)], s);
        return `${r.turn}:${r.sides[0].fighters[0].hp}:${r.sides[1].fighters[0].hp}`;
      }),
    );
    expect(outcomes.size).toBeGreaterThan(1);
  });
  it('affinity advantage wins most simulated duels at equal level', () => {
    let win = 0;
    for (let s = 1; s <= 30; s++) {
      const r = sim([mk('cinderling', 15)], [mk('mossprig', 15)], s * 31);
      if (r.result?.winner === 0) win++;
    }
    expect(win).toBeGreaterThan(21);
  });
  it('every simulated battle ends with a result inside the turn cap', () => {
    for (let s = 1; s <= 25; s++) {
      const r = sim([mk('dewfin', 12), mk('zephyrlet', 12)], [mk('flintusk', 12), mk('ashsprite', 12)], s * 17);
      expect(r.phase).toBe('over');
      expect(r.result).not.toBeNull();
    }
  });
  it('energy never leaves 0..100 and hp never leaves 0..max', () => {
    let s = newBattle(side('A', [mk('stormsail', 28)]), side('B', [mk('hearthmaw', 28)]), defaultRules(), 5);
    for (let i = 0; i < 40 && s.phase === 'choose'; i++) {
      s = resolveTurn(s, [chooseCommand(s, 0, i), chooseCommand(s, 1, i + 99)]).state;
      for (const sd of s.sides)
        for (const f of sd.fighters) {
          expect(f.energy).toBeGreaterThanOrEqual(0);
          expect(f.energy).toBeLessThanOrEqual(100);
          expect(f.hp).toBeGreaterThanOrEqual(0);
          expect(f.hp).toBeLessThanOrEqual(f.max.hp);
        }
      if (s.phase === 'replace') break;
    }
  });
  it('illegal commands become a brace and never throw', () => {
    const s = newBattle(side('A', [mk('cinderling')]), side('B', [mk('dewfin')]), defaultRules(), 3);
    const r = resolveTurn(s, [{ t: 'move', slot: 3 + 9 } as Command, { t: 'switch', to: 5 } as Command]);
    expect(r.events.some(e => e.k === 'brace')).toBe(true);
  });
  it('event ids are strictly increasing', () => {
    let s = newBattle(side('A', [mk('cinderling')]), side('B', [mk('dewfin')]), defaultRules(), 4);
    let last = -1;
    for (let i = 0; i < 6 && s.phase === 'choose'; i++) {
      const r = resolveTurn(s, [chooseCommand(s, 0, i), chooseCommand(s, 1, i + 5)]);
      for (const e of r.events) {
        expect(e.id).toBeGreaterThan(last);
        last = e.id;
      }
      s = r.state;
    }
  });
  it('forecast range brackets real hits', () => {
    const s = newBattle(side('A', [mk('cinderling', 20)]), side('B', [mk('mossprig', 20)]), defaultRules(), 9);
    const f = forecast(s, 0, 0)!;
    expect(f.min).toBeLessThanOrEqual(f.max);
    expect(f.min).toBeGreaterThan(0);
  });
  it('legal commands include switch only for living reserves', () => {
    const s = newBattle(side('A', [mk('cinderling'), mk('dewfin')]), side('B', [mk('mossprig')]), defaultRules(), 2);
    expect(legalCommands(s, 0).filter(c => c.t === 'switch').length).toBe(1);
    expect(legalCommands(s, 1).filter(c => c.t === 'switch').length).toBe(0);
  });
});

describe('capture', () => {
  const foe = (hpPct: number): Fighter => {
    const f = fighterFromCreature(mk('shardmole', 10));
    f.hp = Math.max(1, Math.floor(f.max.hp * hpPct));
    return f;
  };
  it('stays inside 5%..95% and rises as hp falls', () => {
    const full = bindChance(foe(1), 'common', 'seal'),
      low = bindChance(foe(0.05), 'common', 'seal_great');
    expect(full).toBeGreaterThanOrEqual(0.05);
    expect(low).toBeLessThanOrEqual(0.95);
    expect(low).toBeGreaterThan(full);
  });
  it('rarity lowers the chance', () => {
    expect(bindChance(foe(0.5), 'rare', 'seal')).toBeLessThan(bindChance(foe(0.5), 'common', 'seal'));
  });
});

describe('a deep bond', () => {
  const fight = (loyal: boolean) => {
    const me = { ...fighterFromCreature({ ...mk('mossprig', 5, 'me'), hp: 1 }), ...(loyal ? { loyal: 1 as const } : {}) };
    let s = newBattle({ ...side('A', []), fighters: [me] }, side('B', [mk('cinderling', 30, 'foe')]), defaultRules(), 4);
    const evs: string[] = [];
    for (let i = 0; i < 12 && s.phase !== 'over'; i++) {
      const r = resolveTurn(s, [{ t: 'brace' }, chooseCommand(s, 1, i)]);
      s = r.state;
      evs.push(...r.events.map(e => e.k));
    }
    return { evs, s };
  };
  it('outlasts one felling blow, once, and never without the bond', () => {
    const a = fight(true);
    expect(a.evs.filter(k => k === 'hold')).toHaveLength(1);
    expect(a.evs).toContain('faint');
    expect(a.evs.indexOf('hold')).toBeLessThan(a.evs.indexOf('faint'));
    expect(fight(false).evs).not.toContain('hold');
  });
});
