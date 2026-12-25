import { describe, expect, it } from 'vitest';
import { CLASSIC_PLAN, expeditionPlan } from '../b22/plan';
import type { HeroId } from '../content/heroes';
import { UPGRADE_BY_ID, UPGRADES } from '../content/upgrades';
import { toSnapshot } from '../net/snapshot';
import { startEncounter } from '../sim/BossAiSystem';
import { damageEnemy } from '../sim/CombatSystem';
import { coopGainXp, inSlot, slotPlayer } from '../sim/CoopSystem';
import type { GameState } from '../sim/GameState';
import { NO_CONFIG } from '../sim/RunConfig';
import type { Simulation } from '../sim/Simulation';
import { createOffer } from '../sim/UpgradeSystem';
import { DT, idle, quiet } from './b22util';

const duo = (a: HeroId = 'kai', b: HeroId = 'ren', plan = CLASSIC_PLAN, seed = 8) => {
  const q = quiet({ hero: a, seed, plan, arena: plan.arena ?? 'gloam', hp: 1e6 });
  q.sim.joinPartner({ ...NO_CONFIG, hero: b });
  const p0 = q.s.player,
    p1 = slotPlayer(q.s, 1);
  p1.maxHp = p1.hp = 1e6;
  p1.nextXp = p0.nextXp = 1e9;
  p1.attackClock = 1e9;
  return { ...q, p0, p1 };
};
const step = (sim: Simulation, n: number) => {
  for (let i = 0; i < n; i++) sim.step(DT, idle, idle);
};
const slay = (s: GameState, kind: 'warden' | 'seraph', by: number) => {
  startEncounter(s, kind);
  const b = s.enemies.find(e => e.kind === kind)!;
  b.ai!.invuln = false;
  b.mode = 'move';
  b.hp = 1;
  inSlot(s, by, () => damageEnemy(s, b, 1e9));
  return b;
};
const relicsOf = (s: GameState, who: number) => (toSnapshot(s, 1, who).me as { b22: { relicOffer: string[] | null } }).b22.relicOffer;
const at = <T>(s: GameState, i: number, fn: () => T) => inSlot(s, i, fn);

describe('co-op magnet', () => {
  it('a crystal in range drifts to whichever fighter is nearer, player 2 included', () => {
    for (const who of [0, 1]) {
      const { sim, s, p0, p1 } = duo();
      p0.x = 800;
      p0.y = 800;
      p1.x = 1300;
      p1.y = 800;
      const q = who ? p1 : p0;
      s.pickups.push({ id: 77, x: q.x + 100, y: q.y, xp: 1, age: 0 });
      step(sim, 6);
      expect(s.pickups[0].x).toBeLessThan(q.x + 80);
      step(sim, 30);
      expect(s.pickups).toHaveLength(0);
      expect(q.xp).toBeGreaterThan(0);
    }
  });
  it('crystals still age out while player 1 is down', () => {
    const { sim, s, p0 } = duo();
    p0.x = 300;
    s.party!.slots[0].down = { downed: true, out: true, t: 99, revives: 9, hold: 0 };
    s.pickups.push({ id: 7, x: 2400, y: 1400, xp: 1, age: 44.95 });
    step(sim, 6);
    expect(s.pickups).toHaveLength(0);
  });
});

describe('co-op boss rewards belong to both fighters', () => {
  it('whoever lands the last hit, both are healed and both open their form', () => {
    for (const by of [0, 1]) {
      const { s, p0, p1 } = duo('kai', 'ren');
      p0.hp = p0.maxHp * 0.2;
      p1.hp = p1.maxHp * 0.2;
      slay(s, 'warden', by);
      expect(p0.hp).toBeCloseTo(p0.maxHp * 0.6, 0);
      expect(p1.hp).toBeCloseTo(p1.maxHp * 0.6, 0);
      expect(s.cometUnlocked).toBe(true);
      expect(at(s, 1, () => s.heroFormUnlocked)).toBe(true);
      expect(p0.drive).toBe(100);
      expect(p1.drive).toBe(100);
      expect(s.announce!.text).toBe('COMETHEART + CRIMSON ASCENDANT UNLOCKED');
    }
  });
  it('a Seraph win earns the last form for both heroes', () => {
    const { s } = duo('kai', 'ren');
    at(s, 1, () => {
      s.heroFormUnlocked = true;
    });
    slay(s, 'seraph', 0);
    expect(s.phase).toBe('victory');
    expect(s.apexUnlockedNow).toBe(true);
    expect(at(s, 1, () => s.renF2Now)).toBe(true);
  });
  it('both reward picks hold a guaranteed Rare or better, and the ordinary level-up after them does not', () => {
    let plain = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const { sim, s } = duo('kai', 'ren', CLASSIC_PLAN, seed);
      s.player.level = 4;
      slotPlayer(s, 1).level = 4;
      s.enemies = [];
      s.bossReward = 1;
      s.rewardAt = 0;
      step(sim, 1);
      for (const who of [0, 1]) {
        expect(s.party!.chooser).toBe(who);
        expect(s.rewardPick).toBe(true);
        expect(s.upgradeOffers.some(id => UPGRADE_BY_ID[id].rarity !== 'common')).toBe(true);
        expect(toSnapshot(s, 1, who).reward).toBe(true);
        expect(toSnapshot(s, 1, 1 - who).reward).toBeUndefined();
        expect(sim.chooseUpgrade(s.upgradeOffers[0])).toBe(true);
      }
      expect(s.phase).toBe('running');
      s.player.nextXp = 5;
      coopGainXp(s, 5);
      step(sim, 1);
      expect(s.rewardPick).toBe(false);
      if (s.upgradeOffers.every(id => UPGRADE_BY_ID[id].rarity === 'common')) plain++;
    }
    expect(plain).toBeGreaterThan(0);
  });
});

describe('co-op relics', () => {
  const plan = expeditionPlan('aetherfall');
  const shrine = () => {
    const d = duo('kai', 'sora', plan);
    d.s.encounter.forced = false;
    d.s.time = 330;
    step(d.sim, 2);
    return d;
  };
  it('a shrine asks both fighters in turn and each keeps their own relic', () => {
    const { sim, s } = shrine();
    for (const who of [0, 1]) {
      expect(s.phase).toBe('upgrade');
      expect(s.party!.chooser).toBe(who);
      const offer = sim.view(() => s.b22.relicOffer!);
      expect(offer.length).toBeGreaterThan(0);
      expect(relicsOf(s, who)).toEqual(offer);
      expect(relicsOf(s, 1 - who)).toBeNull();
      expect(sim.chooseRelic(offer[0])).toBe(true);
    }
    expect(s.phase).toBe('running');
    expect(s.b22.relics).toHaveLength(1);
    expect(at(s, 1, () => s.b22.relics)).toHaveLength(1);
  });
  it('an idle fighter never holds the run: autoPick settles cards, paths, relics and legendaries', () => {
    const { sim, s } = shrine();
    expect(sim.autoPick()).toBe(true);
    expect(sim.autoPick()).toBe(true);
    expect(s.phase).toBe('running');
    s.party!.chooser = 1;
    at(s, 1, () => {
      s.b22.branchOffer = { slot: 'q', a: 'needle_spiral', b: 'stormline_array' };
    });
    s.phase = 'upgrade';
    expect(sim.autoPick()).toBe(true);
    expect(at(s, 1, () => s.b22.branches)).toEqual(['needle_spiral']);
    expect(s.phase).toBe('running');
  });
  it('a fighter who is out is not asked', () => {
    const d = duo('kai', 'sora', plan);
    d.s.party!.slots[1].down.out = true;
    d.s.encounter.forced = false;
    d.s.time = 330;
    step(d.sim, 2);
    d.sim.autoPick();
    expect(d.s.phase).toBe('running');
  });
});

describe('every kind of pick resolves the same way', () => {
  it('a legendary taken as the boss reward ends the reward: the next level-up is an ordinary one', () => {
    const { sim, s } = quiet();
    s.phase = 'upgrade';
    s.rewardPick = true;
    s.b22.legendOffer = 'nova_constellation' as never;
    s.upgradeOffers = createOffer(s, sim.rng, true);
    expect(sim.chooseLegendary('nova_constellation' as never)).toBe(true);
    expect(s.rewardPick).toBe(false);
  });
  it('XP left over after a relic opens the level it already paid for, in solo and for either co-op fighter', () => {
    const { sim, s } = quiet();
    s.player.nextXp = 5;
    s.player.xp = 9;
    s.phase = 'upgrade';
    s.b22.relicOffer = ['crownless_sigil'];
    expect(sim.chooseRelic('crownless_sigil')).toBe(true);
    expect(s.phase).toBe('upgrade');
    expect(s.upgradeOffers).toHaveLength(3);
    const d = duo();
    d.p1.nextXp = 5;
    coopGainXp(d.s, 40);
    step(d.sim, 1);
    expect(d.s.party!.chooser).toBe(1);
    let n = 0;
    while (d.s.phase === 'upgrade' && n++ < 20) d.sim.autoPick();
    expect(n).toBeGreaterThan(1);
    expect(d.p1.xp).toBeLessThan(d.p1.nextXp);
  });
  it('a build with nothing left to take levels on without a screen, and the last card cannot be banished', () => {
    const { sim, s } = quiet();
    for (const u of UPGRADES) s.upgradeStacks[u.id] = u.maxStacks;
    s.b22.legendary = ['solar_rupture', 'dragon_overture', 'nova_constellation'];
    s.player.nextXp = 5;
    sim.debugLevelUp();
    expect(s.phase).toBe('running');
    expect(s.player.level).toBe(2);
    s.phase = 'upgrade';
    s.upgradeOffers = ['pulse'];
    s.run.banishesLeft = 1;
    expect(sim.banish('pulse')).toBe(false);
    expect(s.run.banishesLeft).toBe(1);
  });
});

describe('arrival warnings', () => {
  const heard = (plan: typeof CLASSIC_PLAN, from: number, to: number, first?: GameState['announce']) => {
    const { sim, s } = quiet({ plan, arena: plan.arena ?? 'gloam' });
    s.encounter.forced = false;
    s.time = from;
    if (first) s.announce = first;
    const out = new Set<string>();
    for (const st of plan.steps) if (st.at < from) s.encounter.spawned[st.id] = true;
    while (s.time < to) {
      s.enemies = [];
      s.spawnTimer = 1e9;
      sim.step(DT, idle);
      if (s.announce) out.add(s.announce.text);
    }
    return out;
  };
  it('the finale warning still comes after an earlier banner in the same run', () => {
    expect(heard(CLASSIC_PLAN, 860, 880, { id: 'rhythm_pack_9', text: 'ELITE PACK INBOUND', sub: '', at: 850 })).toContain(
      'THE NULL SERAPH APPROACHES',
    );
  });
  it('so do the Expedition siege and final boss warnings', () => {
    const plan = expeditionPlan('aetherfall'),
      old = { id: 'step', text: 'A RELIC SHRINE STIRS', sub: '', at: 320 };
    expect(heard(plan, 580, 590, old)).toContain('SIEGE OF THE GATE');
    expect(heard(plan, 1045, 1055, old)).toContain('THE CROWNLESS CASTELLAN RISES');
  });
  it('a banner that is still on screen is left alone', () => {
    const s = heard(CLASSIC_PLAN, 869.9, 872, { id: 'ascend', text: 'RIFTBOUND UNLOCKED', sub: '', at: 870 });
    expect(s).not.toContain('THE NULL SERAPH APPROACHES');
  });
});
