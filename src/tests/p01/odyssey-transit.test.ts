import { describe, expect, it } from 'vitest';
import { Simulation } from '../../sim/Simulation';
import { NO_CONFIG, type RunConfig } from '../../sim/RunConfig';
import { odysseyPlan } from '../../b22/plan';
import { inSlot } from '../../sim/CoopSystem';
import { applySnapshot, blankClientState, toSnapshot } from '../../net/snapshot';
import type { GameState } from '../../sim/GameState';
import type { HeroId } from '../../content/heroes';
import { activateForm, formChoices } from '../../sim/FormSystem';
import { odyTransit } from './traces';

/* P01 A31: an Odyssey stage driven through its real lifecycle (labelled shortcuts in odyTransit: objective marked complete, one lethal guardian hit through damageEnemy). */
const cfg = (hero: HeroId): RunConfig => ({
  ...NO_CONFIG,
  hero,
  plan: odysseyPlan(false),
  heroForm: true,
  renF2: true,
  soraF2: true,
  vexForms: [true, true],
  heroStage: 2,
});
/** familiar fields bound to the old world (position, target, in-flight effects, animation clock), which resetFighter re-places by design */
const FAM_WORLD = new Set(['x', 'y', 'lx', 'tx', 'ty', 'tid', 'pend', 'fx', 'face', 'hop', 't', 'k', 'act', 'cd', 'hurt', 'side']);
type Carry = {
  hero: string;
  level: number;
  xp: number;
  upgrades: string;
  relics: string;
  form: number;
  formUnlocked: boolean;
  fam: string;
  ult: string;
  od: number;
};
function carry(s: GameState): Carry {
  const p = s.player;
  return {
    hero: s.hero,
    level: p.level,
    xp: p.xp,
    upgrades: JSON.stringify(s.upgradeStacks),
    relics: JSON.stringify(s.b22.relics),
    form: p.form,
    formUnlocked: s.heroFormUnlocked,
    fam: JSON.stringify(s.fam ? Object.fromEntries(Object.entries(s.fam).filter(([k]) => !FAM_WORLD.has(k))) : null),
    ult: JSON.stringify({ unlocked: s.b22.ult.unlocked, charge: s.b22.ult.charge }),
    od: p.odMeter,
  };
}
const each = (s: GameState) => (s.party ? s.party.slots.map((_, i) => inSlot(s, i, () => carry(s))) : [carry(s)]);

function journey(heroes: [HeroId] | [HeroId, HeroId], seed: number) {
  const sim = new Simulation(seed, 'gloam', true, true, { ...cfg(heroes[0]), plan: odysseyPlan(!!heroes[1]) }),
    s = sim.state;
  if (heroes[1]) sim.joinPartner({ ...cfg(heroes[1]), plan: odysseyPlan(true) }, 'local');
  const stages: string[] = [];
  let atPrompt: Carry[] | null = null,
    atCombat2: Carry[] | null = null,
    picks: string[] = [],
    snap2: ReturnType<typeof toSnapshot>[] = [];
  for (let t = 0; t < 9000 && s.phase !== 'dead' && s.phase !== 'victory'; t++) {
    if (t === 300) (s.party ? s.party.slots.map((_, i) => i) : [0]).forEach(i => (s.party ? inSlot(s, i, () => go(s)) : go(s)));
    if (s.phase === 'upgrade')
      for (let g = 0; g < 8 && s.phase === 'upgrade'; g++) {
        if (s.upgradeOffers.length) sim.chooseUpgrade(s.upgradeOffers[0]);
        else if (s.b22.relicOffer?.length) sim.chooseRelic(s.b22.relicOffer[0]);
        else if (s.b22.branchOffer) sim.chooseBranch(s.b22.branchOffer.a);
        else if (s.b22.legendOffer) sim.chooseLegendary(s.b22.legendOffer);
      }
    const od = s.odyssey!;
    const tag = `${od.ix}:${od.stage}`;
    if (stages[stages.length - 1] !== tag) stages.push(tag);
    if (od.stage === 'exit_prompt' && od.discoveries.includes('p01:stay') && !atPrompt) atPrompt = each(s);
    if (od.stage === 'sanctuary' && od.decision) picks = od.decision.offers.map(o => o[0]);
    if (t >= 300 && s.phase !== 'upgrade') odyTransit(sim, t);
    else if (s.phase === 'running') sim.step(1 / 60, idle, heroes[1] ? idle : undefined);
    {
      const now = `${od.ix}:${od.stage}`;
      if (stages[stages.length - 1] !== now) stages.push(now);
    }
    if (od.ix === 1 && od.stage === 'combat' && !atCombat2) {
      atCombat2 = each(s);
      snap2 = s.party ? [0, 1].map(i => toSnapshot(s, t, i)) : [];
      break;
    }
  }
  return { sim, stages, atPrompt, atCombat2, picks, snap2 };
}
const idle = {
  x: 0,
  y: 0,
  dash: false,
  q: false,
  f: false,
  beam: false,
  sphere: false,
  beamHeld: false,
  sig: false,
  sigHeld: false,
  od: false,
  aimX: 1,
  aimY: 0,
  aimSrc: 'stick' as const,
};
function go(s: GameState) {
  s.player.drive = 100;
  s.player.formCooldown = 0;
  const ch = formChoices(s);
  if (ch.length) activateForm(s, ch[ch.length - 1]);
}

describe.each([
  [['kai'], 511],
  [['vex', 'astra'], 611],
  [['ren', 'sora'], 612],
] as [[HeroId] | [HeroId, HeroId], number][])('P01 A31: Odyssey stage transition %j', (heroes, seed) => {
  const r = journey(heroes, seed);
  it('walks the real lifecycle: gate, guardian, clear, portal, Stay (retry), Depart, sanctuary, route, transfer, next combat', () => {
    const order = [
      '0:combat',
      '0:clear_pending',
      '0:exit_open',
      '0:exit_prompt',
      '0:exit_open',
      '0:exit_prompt',
      '0:sanctuary',
      '0:route_select',
      '1:transferring',
      '1:combat',
    ];
    let at = 0;
    for (const st of r.stages) if (st === order[at]) at++;
    expect(r.stages.filter(x => x.startsWith('0:') || x.startsWith('1:'))).toEqual(expect.arrayContaining(order));
    expect(at, r.stages.join(' > ')).toBe(order.length);
    expect(r.sim.state.odyssey!.guardians.length).toBe(1);
    expect(r.sim.state.odyssey!.resonance.length).toBe(1);
  });
  it('carries hero, build, forms, companion, ultimate and Overdrive meter into the next stage; only the sanctuary pick changes', () => {
    expect(r.atPrompt).not.toBeNull();
    expect(r.atCombat2).not.toBeNull();
    r.atPrompt!.forEach((a, i) => {
      const b = r.atCombat2![i],
        pick = r.picks[i];
      expect(b.hero).toBe(a.hero);
      expect(b.level).toBe(a.level);
      expect(b.xp).toBe(a.xp);
      expect(b.upgrades).toBe(a.upgrades);
      expect(b.form).toBe(a.form);
      expect(b.formUnlocked).toBe(a.formUnlocked);
      expect(b.fam).toBe(a.fam);
      expect(b.ult).toBe(a.ult);
      expect(b.od).toBe(a.od);
      if (pick?.startsWith('relic:')) expect(JSON.parse(b.relics)).toEqual([...JSON.parse(a.relics), pick.slice(6)]);
      else expect(b.relics).toBe(a.relics);
    });
    expect(r.atPrompt!.some(c => c.form > 0)).toBe(true);
    expect(r.atPrompt!.every(c => c.level > 1 && c.upgrades !== '{}')).toBe(true);
  });
  it('a reconnecting client rebuilds the new stage from one snapshot (co-op only: solo has no network state)', () => {
    expect(r.snap2.length).toBe(heroes.length > 1 ? 2 : 0);
    for (const [i, n] of r.snap2.entries()) {
      const c = blankClientState(1, 'gloam');
      applySnapshot(c, n);
      expect(c.odyssey!.ix).toBe(1);
      expect(c.odyssey!.stage).toBe('combat');
      expect(c.arenaId).toBe(r.sim.state.arenaId);
      expect(c.phase).toBe('running');
      expect(c.hero).toBe(r.atCombat2![i].hero);
    }
  });
});
