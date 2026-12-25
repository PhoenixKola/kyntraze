import { describe, expect, it } from 'vitest';
import { SPECIES, SPECIES_BY_ID, STARTERS } from '../../beasts/content/species';
import { GUARDIANS } from '../../beasts/content/guardians';
import { MOVE } from '../../beasts/content/moves';
import { ZONE_INFO, wildTable } from '../../beasts/content/campaign';
import { MILESTONES, QUESTS, SECRETS } from '../../beasts/content/quests';
import { OPPONENTS, opponentCreature } from '../../beasts/content/opponents';
import { defaultRules, fighterFromCreature, newBattle, replaceFainted, resolveTurn, type BattleState } from '../../beasts/core/battle';
import { chooseCommand, chooseReplacement } from '../../beasts/core/ai';
import { gainXp, makeCreature, newJournal } from '../../beasts/core/progress';

describe('beasts campaign content', () => {
  it('meets the inventory targets', () => {
    expect(OPPONENTS.length).toBeGreaterThanOrEqual(30);
    expect(GUARDIANS.length).toBeGreaterThanOrEqual(12);
    expect(QUESTS.length).toBeGreaterThanOrEqual(12);
    expect(SECRETS.length).toBeGreaterThanOrEqual(12);
    expect(MILESTONES.length).toBeGreaterThanOrEqual(16);
    expect(ZONE_INFO.length).toBe(8);
    expect(OPPONENTS.filter(o => o.kind === 'rematch').length).toBeGreaterThanOrEqual(6);
    expect(OPPONENTS.filter(o => o.kind === 'trial').length).toBe(5);
    expect(OPPONENTS.filter(o => o.seal).length).toBe(4);
  });
  it('ids are unique and every reference resolves', () => {
    expect(new Set(OPPONENTS.map(o => o.id)).size).toBe(OPPONENTS.length);
    expect(new Set(QUESTS.map(q => q.id)).size).toBe(QUESTS.length);
    expect(new Set(SECRETS.map(q => q.id)).size).toBe(SECRETS.length);
    for (const o of OPPONENTS)
      for (const t of o.team) {
        const id = t.species.startsWith('rival_starter') ? 'cinderling' : t.species;
        expect(SPECIES_BY_ID[id], `${o.id}:${t.species}`).toBeTruthy();
        expect(t.level).toBeGreaterThan(0);
        expect(t.level).toBeLessThanOrEqual(30);
      }
    for (const s of [...SPECIES, ...GUARDIANS]) for (const l of s.learn) expect(MOVE[l.move], `${s.id}:${l.move}`).toBeTruthy();
  });
  it('every required flag is set by something earlier in the story', () => {
    const sets = new Set<string>([
      ...OPPONENTS.map(o => o.sets),
      ...QUESTS.map(q => q.sets),
      ...MILESTONES.map(m => m.flag),
      'starter_chosen',
      'first_bind',
      'first_evolution',
      'first_stage3',
      'first_echo',
      'dex_20',
      'bond_max',
    ]);
    for (const o of OPPONENTS) if (o.requires) expect(sets.has(o.requires), `${o.id} needs ${o.requires}`).toBe(true);
    for (const q of QUESTS) if (q.needs) expect(sets.has(q.needs), `${q.id} needs ${q.needs}`).toBe(true);
  });
  it('every species can be obtained: wild habitat, evolution, starter, or a trial', () => {
    for (const s of SPECIES) {
      const ok = s.habitat.length > 0 || !!s.from || s.rarity === 'legend' || (STARTERS as readonly string[]).includes(s.id);
      expect(ok, s.id).toBe(true);
    }
    for (const z of ZONE_INFO.filter(x => x.id !== 'heart')) expect(wildTable(z.id).length, z.id).toBeGreaterThan(0);
  });
  it('every authored battle completes and the matching player team wins a fair share', () => {
    const j = newJournal('T', 0, 5);
    const lines = [
      ['cinderling', 'hearthmaw', 'solcrest'],
      ['dewfin', 'rillguard', 'tidemantle'],
      ['mossprig', 'briarhart', 'canopy_king'],
      ['shardmole', 'geodeback', 'geodeback'],
    ];
    const team = (lvl: number) =>
      lines.map(l => {
        const c = makeCreature(j, l[lvl < 10 ? 0 : lvl < 20 ? 1 : 2], lvl, 'starter');
        c.bond = 40;
        c.hp = 9999;
        return c;
      });
    const rows: string[] = [];
    let tooHard = 0,
      tooEasy = 0;
    for (const o of OPPONENTS.filter(x => x.kind !== 'duelist')) {
      const lvl = Math.max(...o.team.map(t => t.level));
      let wins = 0;
      const N = 12;
      for (let seed = 1; seed <= N; seed++) {
        const mine = team(lvl + 1).map(c => fighterFromCreature(c));
        const theirs = o.team.map((_, i) => fighterFromCreature(opponentCreature(o, i, 'cinderling')));
        let s: BattleState = newBattle(
          { name: 'A', fighters: mine, items: {}, kind: 'player', skill: 2 },
          { name: o.name, fighters: theirs, items: {}, kind: 'trainer', skill: o.skill },
          defaultRules(),
          seed * 101,
        );
        for (let i = 0; i < 400 && s.phase !== 'over'; i++) {
          if (s.phase === 'replace') {
            for (const sd of [0, 1] as const) if (s.need[sd]) s = replaceFainted(s, sd, chooseReplacement(s, sd)).state;
            continue;
          }
          s = resolveTurn(s, [chooseCommand(s, 0, seed + i), chooseCommand(s, 1, seed * 3 + i)]).state;
        }
        expect(s.phase).toBe('over');
        if (s.result?.winner === 0) wins++;
      }
      rows.push(`${o.id}: ${wins}/${N}`);
      if (wins < 3) tooHard++;
      if (wins === N && o.kind === 'guardian' && o.seal) tooEasy++;
    }
    console.log(rows.join('\n'));
    expect(tooHard).toBeLessThanOrEqual(2);
    expect(tooEasy).toBeLessThanOrEqual(4);
  });
  it('a starter reaches the cap through experience alone', () => {
    const j = newJournal('T');
    const c = makeCreature(j, 'cinderling', 5, 'starter');
    gainXp(c, 20000, 'haven');
    expect(c.level).toBeGreaterThanOrEqual(25);
  });
});
