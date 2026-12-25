import { describe, expect, it } from 'vitest';
import { applyB22Result, blankB22, migrateB22, ODYSSEY_MARKS, type B22RunResult } from '../b22/save';
import { COSMETICS } from '../b22/cosmetics';
import { odysseyFacts } from '../odyssey/facts';
import { finish, leave, mk } from './b55util';

const base = (id: string, over: Partial<B22RunResult> = {}): B22RunResult => ({
  runId: id,
  mode: 'odyssey',
  hero: 'kai',
  arena: 'seam',
  party: 1,
  won: true,
  seconds: 2400,
  kills: 300,
  level: 20,
  score: 12345,
  cycle: 0,
  counters: {},
  relics: [],
  branches: [],
  legends: [],
  bosses: [],
  odyssey: {
    route: 'gloam>aetherfall>paradox>relay_pulses',
    mod: 'relay_pulses',
    archive: false,
    guardians: ['warden', 'castellan', 'regent', 'sovereign'],
    lore: ['fragment:gloam'],
  },
  ...over,
});

describe('B55 Odyssey save block', () => {
  it('is additive: an old save without it migrates to a blank block, and migrating twice changes nothing', () => {
    const old = { ...blankB22() } as Record<string, unknown>;
    delete old.odyssey;
    const m = migrateB22(old);
    expect(m.odyssey.runs).toBe(0);
    expect(m.odyssey.v).toBe(1);
    expect(migrateB22(m)).toEqual(m);
    expect(migrateB22(null).odyssey.wins).toBe(0);
  });
  it('sanitises a corrupt block field by field', () => {
    const bad = migrateB22({
      odyssey: {
        runs: -5,
        wins: 'many',
        bestSeconds: 1e99,
        routes: ['gloam>x', 5, 'a>b>c>d', '<script>'],
        mods: ['relay_pulses', 'BAD MOD!', 'x'],
        archive: 'yes',
        guardians: ['warden', 7],
        lore: ['fragment:gloam', 'nonsense'],
        marksGranted: 1,
      },
    }).odyssey;
    expect(bad.runs).toBe(0);
    expect(bad.wins).toBe(0);
    expect(bad.bestSeconds).toBeLessThanOrEqual(1e6);
    expect(bad.routes).toEqual(['a>b>c>d']);
    expect(bad.mods).toEqual(['relay_pulses']);
    expect(bad.archive).toBe(false);
    expect(bad.guardians).toEqual(['warden']);
    expect(bad.lore).toEqual(['fragment:gloam']);
    expect(bad.marksGranted).toBe(false);
  });
  it('is unranked: no mode record, never counts as a Classic or Chronicle result', () => {
    const r = applyB22Result(blankB22(), base('r1'));
    expect(Object.keys(r.save.records).filter(k => k.startsWith('odyssey|'))).toEqual([]);
    expect(r.save.chronicles.done).toEqual([]);
    expect(r.save.story.done).toEqual([]);
    expect(r.save.odyssey.wins).toBe(1);
    expect(r.save.odyssey.runs).toBe(1);
  });
  it('grants the single Marks reward once, and the run ledger makes a repeat a no-op', () => {
    const r1 = applyB22Result(blankB22(), base('r1'));
    expect(r1.grant.odysseyMarks).toBe(ODYSSEY_MARKS);
    expect(r1.save.ledger).toContain('r1');
    const again = applyB22Result(r1.save, base('r1'));
    expect(again.save).toBe(r1.save);
    expect(again.grant.odysseyMarks).toBeUndefined();
    const r2 = applyB22Result(r1.save, base('r2'));
    expect(r2.grant.odysseyMarks).toBeUndefined();
    expect(r2.save.odyssey.wins).toBe(2);
  });
  it('a defeat records the run and the discoveries, but grants no Marks and no victory crest', () => {
    const r = applyB22Result(blankB22(), base('d1', { won: false }));
    expect(r.grant.odysseyMarks).toBeUndefined();
    expect(r.save.owned).not.toContain('crest_odyssey');
    expect(r.save.odyssey.runs).toBe(1);
    expect(r.save.odyssey.wins).toBe(0);
    expect(r.save.odyssey.guardians).toContain('warden');
  });
  it('earns the four crests from real facts and never twice', () => {
    let sv = blankB22();
    const routes = [
        'gloam>aetherfall>paradox>relay_pulses',
        'gloam>paradox>aetherfall>ash_eruptions',
        'ashen>aetherfall>paradox>celestial_pressure',
        'ashen>paradox>aetherfall>paradox_lanes',
      ],
      mods = ['relay_pulses', 'ash_eruptions', 'celestial_pressure', 'paradox_lanes'];
    routes.forEach((route, i) => {
      const r = applyB22Result(sv, base(`w${i}`, { odyssey: { route, mod: mods[i], archive: i === 1, guardians: ['warden'], lore: [] } }));
      sv = r.save;
    });
    for (const id of ['crest_odyssey', 'crest_odyssey_seam', 'crest_odyssey_archive', 'crest_odyssey_grand']) {
      expect(sv.owned.filter(x => x === id).length).toBe(1);
      expect(COSMETICS.some(c => c.id === id && c.kind === 'crest_mode')).toBe(true);
    }
    expect(sv.odyssey.routes.length).toBe(4);
    expect(sv.odyssey.archive).toBe(true);
  });
  it('the facts of a live journey have the shape the save accepts', () => {
    const { sim, s } = mk(81);
    finish(sim, s);
    leave(sim, s, 'aetherfall');
    const f = odysseyFacts(s);
    const out = applyB22Result(blankB22(), base('live', { won: false, odyssey: f }));
    expect(out.save.odyssey.guardians.length).toBeGreaterThan(0);
    expect(f.route.split('>').length).toBeGreaterThanOrEqual(3); // a defeat mid-journey has fewer realms; only a victory (four parts) is stored as a route
  });
  it('the bounded history never grows without limit', () => {
    let sv = blankB22();
    for (let i = 0; i < 200; i++)
      sv = applyB22Result(
        sv,
        base(`b${i}`, {
          odyssey: { route: `gloam>aetherfall>paradox>mod${i % 5}x`, mod: null, archive: false, guardians: [], lore: [`pick:x${i}`] },
        }),
      ).save;
    expect(sv.ledger.length).toBeLessThanOrEqual(80);
    expect(sv.odyssey.routes.length).toBeLessThanOrEqual(40);
    expect(sv.odyssey.lore.length).toBeLessThanOrEqual(60);
  });
});
