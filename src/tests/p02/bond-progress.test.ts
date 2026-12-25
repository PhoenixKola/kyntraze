// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { Simulation } from '../../sim/Simulation';
import { NO_CONFIG } from '../../sim/RunConfig';
import { RIVAL_WARMUP, rivalHuntPlan } from '../../b22/plan';
import { RIVAL_IDS, type RivalId } from '../../nemesis/types';
import { isRival } from '../../content/enemies';
import { damageEnemy } from '../../sim/CombatSystem';
import { inSlot } from '../../sim/CoopSystem';
import { ingestRun, blankStats, type BondRunStats, type SlotResult } from '../../bonds/ingest';
import { blankProfile } from '../../bonds/profile';
import { bondOfHero, TRIAL_IDS } from '../../bonds/model';
import { characters } from '../../characters/catalog';
import type { GameState } from '../../sim/GameState';
import type { HeroId } from '../../content/heroes';

/* P02 C: earned bond progression end to end. Rival kills go through the real damage path (a labelled lethal hit each tick, never a state write of the
   result), the fighter's own slot records the foe, and the pure ingest grants trials from that record. */
const DT = 1 / 60,
  idle = { x: 0, y: 0, dash: false, q: false, f: false, beam: false, sphere: false };
const HEROES = characters.published.map(c => c.id);
function arm(s: GameState) {
  s.player.maxHp = s.player.hp = 1e6;
  s.player.attackClock = 1e9;
  s.player.nextXp = 1e9;
  s.spawnTimer = 1e9;
}
/** plays a Rival Hunt to the rival's defeat and returns what each slot recorded */
function huntRecord(hero: string, rival: RivalId, partner?: string, downPartner = false): { stats: BondRunStats[]; s: GameState } {
  const sim = new Simulation(11, 'gloam', false, false, { ...NO_CONFIG, hero: hero as HeroId, plan: rivalHuntPlan(rival, 'standard') });
  if (partner) sim.joinPartner({ ...NO_CONFIG, hero: partner as HeroId });
  const s = sim.state;
  if (s.party) for (const i of [0, 1]) inSlot(s, i, () => arm(s));
  else arm(s);
  if (downPartner && s.party) s.party.slots[1].down.out = true;
  s.time = RIVAL_WARMUP - 0.01;
  for (let i = 0; i < 60 * 240 && !(s.nem && s.nem.defeatedAt >= 0); i++) {
    const e = s.enemies.find(x => isRival(x.kind) && x.hp > 0);
    if (e && !e.ai?.invuln) damageEnemy(s, e, e.hp + 1);
    if (s.party) sim.step(DT, idle, idle);
    else sim.step(DT, idle);
  }
  expect(s.nem?.defeatedAt ?? -1, `${hero} vs ${rival}: the rival must fall`).toBeGreaterThanOrEqual(0);
  const stats = s.party ? [0, 1].map(i => inSlot(s, i, () => structuredClone(s.run.bond))) : [structuredClone(s.run.bond)];
  return { stats, s };
}
const slot = (hero: string, stats: BondRunStats, i = 0, standing = true): SlotResult => ({ slot: i, hero, stats, standing });

describe('P02 C: Trial F from real rival kills', () => {
  it("a rival felled by a standing fighter lands in that fighter's own bond record, by rival kind, once", () => {
    for (const r of RIVAL_IDS) {
      const { stats } = huntRecord('kai', r);
      expect(stats[0].bosses.filter(b => isRival(b))).toEqual([r]);
    }
  });
  for (const hero of HEROES)
    it(`${hero}: two different rivals across two eligible runs open Trial F; the same rival twice does not`, () => {
      const comp = bondOfHero(hero)!.companion,
        a = huntRecord(hero, 'vaelor').stats[0],
        b = huntRecord(hero, 'ilyra').stats[0];
      let p = blankProfile();
      p = ingestRun(p, { runId: 'r1', eligible: true, won: true, seconds: 120, odyssey: false, slots: [slot(hero, a)] }).profile;
      const again = ingestRun(p, { runId: 'r1b', eligible: true, won: true, seconds: 120, odyssey: false, slots: [slot(hero, a)] });
      expect(again.profile.c[comp].trials.F).toBeFalsy();
      expect(again.awards.map(w => w.trial)).not.toContain('F');
      const second = ingestRun(again.profile, {
        runId: 'r2',
        eligible: true,
        won: true,
        seconds: 120,
        odyssey: false,
        slots: [slot(hero, b)],
      });
      expect(second.awards).toContainEqual({ companion: comp, hero, trial: 'F' });
      expect(second.profile.c[comp].foes).toEqual(expect.arrayContaining(['vaelor', 'ilyra']));
    });
  it('training, online loans and practice never count: a training duel is a practice plan and an ineligible run writes nothing', () => {
    expect(rivalHuntPlan('draeven', 'veteran', true).practice).toBe(true);
    const a = huntRecord('sora', 'vaelor').stats[0],
      b = huntRecord('sora', 'draeven').stats[0],
      p0 = blankProfile();
    let p = ingestRun(p0, { runId: 't1', eligible: false, won: true, seconds: 90, odyssey: false, slots: [slot('sora', a)] }).profile;
    p = ingestRun(p, { runId: 't2', eligible: false, won: true, seconds: 90, odyssey: false, slots: [slot('sora', b)] }).profile;
    expect(p).toBe(p0);
  });
  it('couch co-op: both standing fighters are credited in their own slots; a fighter who is out at the kill earns nothing', () => {
    const both = huntRecord('ren', 'ilyra', 'astra').stats;
    expect(both[0].bosses).toContain('ilyra');
    expect(both[1].bosses).toContain('ilyra');
    const one = huntRecord('ren', 'ilyra', 'astra', true).stats;
    expect(one[0].bosses).toContain('ilyra');
    expect(one[1].bosses).not.toContain('ilyra');
  });
});

describe('P02 C: every family can earn Stage II and Stage III through trials', () => {
  for (const hero of HEROES)
    it(`${hero}: A + B open Stage II (look follows), D + F open Stage III, each award reported once, a replay is a no-op`, () => {
      const def = bondOfHero(hero)!,
        comp = def.companion,
        st = (o: Partial<BondRunStats>): BondRunStats => ({ ...blankStats(), ...o });
      let p = blankProfile();
      const r1 = ingestRun(p, {
        runId: 'w',
        eligible: true,
        won: true,
        seconds: 400,
        odyssey: false,
        slots: [slot(hero, st({ bosses: ['warden'], assist: 999 }))],
      });
      expect(r1.awards.map(a => a.trial).sort()).toEqual(['A', 'B']);
      expect(r1.ups).toEqual([{ companion: comp, hero, stage: 2 }]);
      p = r1.profile;
      expect(p.c[comp].stage).toBe(2);
      expect(p.c[comp].look).toBe(2);
      expect(
        ingestRun(p, {
          runId: 'w',
          eligible: true,
          won: true,
          seconds: 400,
          odyssey: false,
          slots: [slot(hero, st({ bosses: ['warden'], assist: 999 }))],
        }).profile,
      ).toBe(p);
      const r2 = ingestRun(p, {
        runId: 's',
        eligible: true,
        won: true,
        seconds: 900,
        odyssey: false,
        slots: [slot(hero, st({ bosses: ['seraph', 'regent', 'chronophage'] }))],
      });
      expect(r2.awards.map(a => a.trial).sort()).toEqual(['D', 'F']);
      expect(r2.ups).toEqual([{ companion: comp, hero, stage: 3 }]);
      expect(r2.profile.c[comp].stage).toBe(3);
      expect(r2.profile.c[comp].look).toBe(3);
      expect(TRIAL_IDS.filter(t => r2.profile.c[comp].trials[t])).toEqual(['A', 'B', 'D', 'F']);
    });
});
